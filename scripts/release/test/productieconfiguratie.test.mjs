/* ============================================================================
   TOETS — §23 PRODUCTIECONFIGURATIE EN HAAR VALIDATIE
   ----------------------------------------------------------------------------
     node --test scripts/release/test/productieconfiguratie.test.mjs

   §23 stelt vier eisen. Drie zijn administratief te halen en één niet:

       "Geen stille fallbacks naar testconfiguraties.
        Geen testprijzen, testklanten of testmailadressen in productie."

   EEN VALIDATIE DIE EEN TESTWAARDE OVERNEEMT, IS GEEN VALIDATIE. Daarom gaat
   het grootste deel van deze toets over twee dingen die elkaar in de weg zitten:

     1. ZIJ MOET WEIGEREN. Een testmailadres, een stagingdomein, een stubvlag,
        een plaatshouder als sleutel, een opslagpad in /tmp en een testprijs
        moeten `valideer()` rood maken — niet "melden", maar rood.

     2. ZIJ MAG NIET VALS WEIGEREN. Een poort die rood wordt op een toevallige
        woordtreffer maakt elke andere uitslag onbetrouwbaar; dat is in deze
        repository vijf keer gebeurd in poorten die waren goedgekeurd. Daarom
        staan hieronder de gevallen die MOETEN DOORKOMEN: `attest.nl`,
        `latest.vibeenergy.nl`, `protest.nl` en `contest@vibeenergy.nl` dragen
        alle vier de letters t-e-s-t, en geen van de vier is een testomgeving.
        Een substringtoets zou ze alle vier weigeren.

   DE WAARDE WORDT NOOIT AFGEDRUKT VOOR EEN SLEUTEL. Dat is de tweede harde
   grens van §18 — "Toon geen secrets in logs of rapportages" — en zij geldt ook
   voor de reden van een weigering. De toets eist dat de reden bij soort
   `sleutel` de waarde niet bevat.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  testwaarde, valideer, postenUitOpdracht, dienstenUitOpdracht, testprijzen,
  omgevingUitMomentopname, CONFIGURATIE, CAPACITEIT, VERBODEN_LABELS,
  blokkadestand, meetBlokkade, terugvalAfgedekt,
} from '../productieconfiguratie.mjs';
import { OPDRACHTEN } from '../lib/opdrachtlijsten.mjs';

/* ========================================================================== */
describe('de noemer komt uit §23 en §9 van de opdracht', () => {
  test('§23 levert de posten en §9 de diensten', () => {
    const p = postenUitOpdracht();
    assert.equal(p.ok, true, p.waarom);
    assert.ok(p.namen.length >= 10, `§23 leverde ${p.namen.length} posten`);
    const d = dienstenUitOpdracht();
    assert.equal(d.ok, true, d.waarom);
    assert.ok(d.namen.length >= 8, `§9 leverde ${d.namen.length} diensten`);
  });

  test('elke §23-post heeft een registerregel en het register verzint geen post', () => {
    const r = valideer({ omgeving: {} });
    assert.deepEqual(r.post_buiten_het_register, [],
      `posten uit §23 zonder regel: ${r.post_buiten_het_register.join(', ')}`);
    assert.deepEqual(r.register_noemt_onbekende_post, [],
      `verzonnen posten: ${r.register_noemt_onbekende_post.join(', ')}`);
  });

  test('elke §9-dienst draagt een capaciteitsgrens MET een reden en een plafond', () => {
    const d = dienstenUitOpdracht();
    assert.equal(d.ok, true, d.waarom);
    for (const naam of d.namen) {
      const c = CAPACITEIT[naam];
      assert.ok(c, `§9 noemt '${naam}' en CAPACITEIT niet`);
      assert.ok(String(c.grens).length > 0, `${naam} draagt geen grens`);
      assert.ok(String(c.variabele).length > 0, `${naam} is niet configureerbaar gemaakt`);
      assert.ok(String(c.plafond).length > 0, `${naam} draagt geen plafond`);
      assert.ok(String(c.waarom).length > 40, `${naam} draagt een te korte reden voor die waarde`);
      assert.ok(String(c.gemeten).length > 10, `${naam} zegt niet waar de waarde op is gemeten`);
    }
  });

  test('CAPACITEIT noemt geen dienst die §9 niet heeft', () => {
    const d = dienstenUitOpdracht();
    const vreemd = Object.keys(CAPACITEIT).filter((n) => !d.namen.includes(n));
    assert.deepEqual(vreemd, [], `verzonnen diensten: ${vreemd.join(', ')}`);
  });
});

/* ==========================================================================
   DE WEIGERINGEN — WAT §23 LETTERLIJK VERBIEDT
   ====================================================================== */
describe('een testwaarde in een productieveld wordt GEWEIGERD', () => {
  const geweigerd = [
    ['url', 'https://staging.vibeenergy.nl/api', 'een stagingdomein'],
    ['url', 'https://test.vibeenergy.nl/api', 'een testdomein'],
    ['url', 'https://acc.vibeenergy.nl/api', 'een acceptatiedomein'],
    ['url', 'https://test-vibe.nl/api', 'een testvoorvoegsel met streepje'],
    ['url', 'https://example.com/api', 'het voorbeelddomein van de RFC'],
    ['url', 'http://localhost:4000/api', 'een lokale ontwikkelserver'],
    ['url', 'https://127.0.0.1/api', 'een loopbackadres'],
    ['url', 'https://10.0.0.5/api', 'een privaat IP-adres'],
    ['url', 'http://www.vibeenergy.nl/api', 'productie zonder TLS'],
    ['url', '/api/public/site/lead', 'een relatieve basis-URL'],
    ['url', 'https://www.vibeenergy.nl/__stub/sent', 'een stubroute'],
    ['email', 'test@vibeenergy.nl', 'een testontvanger'],
    ['email', 'testklant@vibeenergy.nl', 'een testklant'],
    ['email', 'test+lead@vibeenergy.nl', 'een testontvanger met een plusadres'],
    ['email', 'Vibe <no-reply@test.vibeenergy.nl>', 'een testdomein in een volledige afzender'],
    ['email', 'iemand@example.org', 'het voorbeelddomein'],
  ];
  for (const [soort, waarde, waarom] of geweigerd) {
    test(`${soort}: ${waarde} — ${waarom}`, () => {
      const t = testwaarde(soort, waarde);
      assert.equal(t.test, true, `deze waarde kwam erdoor; reden: ${t.waarom}`);
      assert.ok(String(t.waarom).length > 10, 'de weigering draagt geen bruikbare reden');
    });
  }

  test('modus: alles behalve de productiewaarde wordt geweigerd', () => {
    const regel = { productiewaarde: 'live' };
    assert.equal(testwaarde('modus', 'live', regel).test, false);
    for (const w of ['test', 'uit', 'LIVE', 'live ', 'true', '1']) {
      const t = testwaarde('modus', w, regel);
      assert.equal(t.test, true, `'${w}' kwam erdoor`);
      assert.match(t.waarom, /live/, 'de reden noemt de verwachte waarde niet');
    }
  });

  test('vlag: een stubstand die in productie niet mag bestaan, wordt geweigerd zodra zij er staat', () => {
    const regel = { mag_niet_bestaan: true, waarvoor: 'de stubstand' };
    assert.equal(testwaarde('vlag', '1', regel).test, true);
    assert.equal(testwaarde('vlag', '0', regel).test, true, 'ook een nulwaarde IS gezet');
    assert.equal(testwaarde('vlag', '1', { mag_niet_bestaan: false }).test, false);
  });

  test('sleutel: een plaatshouder is geen sleutel, en de reden verklapt de waarde niet', () => {
    for (const w of ['changeme', 'CHANGEME', 'your-key', 'xxx', 'test', 'aaaaaaaaaaaaaaaaaaaa']) {
      const t = testwaarde('sleutel', w, { minimaal: 32 });
      assert.equal(t.test, true, `'${w}' kwam erdoor`);
      assert.ok(!t.waarom.includes(w), `de reden bevat de waarde zelf: ${t.waarom}`);
    }
  });

  test('sleutel: te kort volgens de eis van de code zelf', () => {
    const t = testwaarde('sleutel', 'k7Qp2mZ', { minimaal: 32 });
    assert.equal(t.test, true);
    assert.match(t.waarom, /32/);
    assert.ok(!t.waarom.includes('k7Qp2mZ'), 'de reden verklapt de sleutel');
  });

  test('pad: een opslagpad in een tijdelijke map wordt geweigerd', () => {
    assert.equal(testwaarde('pad', join(tmpdir(), 'rapporten')).test, true);
    assert.equal(testwaarde('pad', '/tmp/rapporten').test, true);
    assert.equal(testwaarde('pad', '/data/test/rapporten').test, true);
    assert.equal(testwaarde('pad', '/data/rapporten').test, false);
  });

  test('getal: een onleesbare of ontgrensde waarde wordt geweigerd', () => {
    assert.equal(testwaarde('getal', 'abc', { plafond: 64 }).test, true);
    assert.equal(testwaarde('getal', '0', { plafond: 64 }).test, true);
    assert.equal(testwaarde('getal', '1e99', { plafond: 64 }).test, true);
    assert.equal(testwaarde('getal', '2', { plafond: 64 }).test, false);
  });
});

/* ==========================================================================
   DE VALSE WEIGERINGEN — WAT ER NIET MAG GEBEUREN
   ====================================================================== */
describe('een geldige productiewaarde komt erdoor, ook als zij de letters test bevat', () => {
  const doorgelaten = [
    ['url', 'https://www.vibeenergy.nl/aanvraag'],
    ['url', 'https://dashboard.vibeenergy.nl/api/public/site/lead'],
    ['url', 'https://vibe-website-api-production.up.railway.app'],
    ['url', 'https://attest.nl/api', 'attest bevat test maar is geen testomgeving'],
    ['url', 'https://latest.vibeenergy.nl/api', 'latest bevat test'],
    ['url', 'https://protest.nl/api', 'protest bevat test'],
    ['url', 'https://contest.vibeenergy.nl/api', 'contest bevat test'],
    ['url', 'https://teststraat-advies.nl/api', 'een echt bedrijf met test in zijn naam'],
    ['email', 'no-reply@vibeenergy.nl'],
    ['email', 'Vibe Energy <no-reply@vibeenergy.nl>'],
    ['email', 'contest@vibeenergy.nl', 'contest bevat test als lokaal deel'],
    ['email', 'protest@attest.nl', 'beide helften bevatten test'],
    ['email', 'latest@vibeenergy.nl'],
  ];
  for (const [soort, waarde, waarom] of doorgelaten) {
    test(`${soort}: ${waarde}${waarom ? ` — ${waarom}` : ''}`, () => {
      const t = testwaarde(soort, waarde);
      assert.equal(t.test, false, `deze geldige waarde werd geweigerd: ${t.waarom}`);
    });
  }

  test('geen enkel verboden label is een substring-regel', () => {
    /* DE VORM VAN DE REGEL, NIET DE LIJST. Elk verboden label moet als HEEL
       label worden vergeleken; `${label}straat.nl` hoort door te komen. */
    for (const l of VERBODEN_LABELS) {
      if (l === 'localhost' || l === 'local') continue; // die zijn ook als heel label al fout
      const t = testwaarde('url', `https://${l}straat-bv.nl/api`);
      assert.equal(t.test, false, `'${l}straat-bv.nl' werd geweigerd op label '${l}': ${t.waarom}`);
    }
  });
});

/* ==========================================================================
   DRIETALLIG — NULL IS NIET GEMETEN
   ====================================================================== */
describe('niet beoordeeld is een eigen uitkomst en nooit stil goedgekeurd', () => {
  test('een onbekende soort geeft null met een reden', () => {
    const t = testwaarde('ietsanders', 'waarde');
    assert.equal(t.test, null);
    assert.match(t.waarom, /ietsanders/);
  });

  test('een lege waarde geeft null en niet false', () => {
    assert.equal(testwaarde('url', '').test, null);
    assert.equal(testwaarde('url', '   ').test, null);
    assert.equal(testwaarde('url', undefined).test, null);
  });

  test('modus zonder productiewaarde in de regel is NIET BEOORDEELD', () => {
    const t = testwaarde('modus', 'live', {});
    assert.equal(t.test, null);
  });

  test('merk zonder toegestane lijst is NIET BEOORDEELD', () => {
    assert.equal(testwaarde('merk', 'vibe', {}).test, null);
    assert.equal(testwaarde('merk', 'vibe', { toegestaan: ['vibe'] }).test, false);
    assert.equal(testwaarde('merk', 'proef', { toegestaan: ['vibe'] }).test, true);
  });

  test('een niet beoordeelde waarde maakt de poort ROOD en niet groen', () => {
    const configuratie = {
      Website: {
        dienst: 'd', bestaand: 'x', terugval: null, activering: 'y',
        variabelen: [{ naam: 'IETS', soort: 'onbekendesoort', waarvoor: 'z', verplicht: true }],
      },
    };
    const r = valideer({
      omgeving: { IETS: 'wat dan ook' }, configuratie,
      opdracht: eenPostOpdracht(),
    });
    assert.equal(r.ok, false);
    assert.equal(r.niet_beoordeeld.length, 1);
    assert.equal(r.testwaarde_in_productie.length, 0);
  });
});

/* Een opdrachtbestand met precies één §23-post, zodat een registerproef niet
   over alle zeventien hoeft te gaan. */
let tijdelijk = null;
function eenPostOpdracht() {
  if (tijdelijk) return tijdelijk;
  const map = mkdtempSync(join(tmpdir(), 'vibe-prodconf-'));
  tijdelijk = join(map, 'opdracht.md');
  writeFileSync(tijdelijk, '## 23. Productieconfiguratie\n\nMinimaal:\n\n- Website\n');
  return tijdelijk;
}
test.after(() => { if (tijdelijk) rmSync(join(tijdelijk, '..'), { recursive: true, force: true }); });

/* ==========================================================================
   DE VALIDATIE ALS GEHEEL
   ====================================================================== */
describe('valideer() benoemt ontbrekende waarden EXACT', () => {
  test('elke ontbrekende waarde draagt post, dienst, soort en waarvoor', () => {
    const r = valideer({ omgeving: {} });
    assert.ok(r.ontbrekend.length > 0, 'met een lege omgeving ontbreekt er niets — dan meet de poort niets');
    for (const o of r.ontbrekend) {
      assert.ok(o.variabele, 'een ontbrekende waarde zonder naam');
      assert.ok(o.post, `${o.variabele} zonder post`);
      assert.ok(o.soort, `${o.variabele} zonder soort`);
      assert.ok(String(o.waarvoor).length > 5, `${o.variabele} zonder waarvoor`);
    }
  });

  test('een variabele die niet verplicht is, ontbreekt niet', () => {
    const r = valideer({ omgeving: {} });
    const namen = r.ontbrekend.map((o) => o.variabele);
    assert.ok(!namen.includes('RESEND_STUB'),
      'een stubvlag die in productie niet mag bestaan, wordt als ONTBREKEND gemeld — dat zou vragen hem te zetten');
    assert.ok(!namen.includes('LEAD_QA_HEADER'), 'de QA-kopregel wordt als ontbrekend gemeld');
  });

  test('de poort is rood zolang er iets ontbreekt', () => {
    assert.equal(valideer({ omgeving: {} }).ok, false);
  });

  test('een variabele wijst naar de dienst waar haar CODE draait, niet naar de post', () => {
    /* DEZE TOETS STAAT ER OMDAT DE EERSTE OPZET HET MIS HAD. De post Dashboard
       noemde vibe-intel-api, en de drie RAPPORT_*-sleutels zijn van
       api/rapport/beheer.js — dat draait in het API-proces op
       vibe-website-api. Wie de sleutel op de verkeerde dienst zet, krijgt een
       beheerscherm dat 503 blijft geven en geen enkele foutmelding die dat
       verklaart. */
    const r = valideer({ omgeving: {} });
    for (const o of r.ontbrekend.filter((x) => /^RAPPORT_/.test(x.variabele))) {
      assert.equal(o.dienst, 'vibe-website-api',
        `${o.variabele} wijst naar ${o.dienst}; de acquisitiemotor draait op vibe-website-api`);
    }
    for (const o of r.ontbrekend.filter((x) => /^INTEL_(SESSIE|DASHBOARD|OIDC)/.test(x.variabele))) {
      assert.equal(o.dienst, 'vibe-intel-api', `${o.variabele} wijst naar ${o.dienst}`);
    }
  });

  test('een ontbrekende waarde draagt een BESLOTEN waarde waar §9 de keuze geeft', () => {
    /* §19 STAP 6: "Bereid de exacte activering voor." Een lijst met
       vraagtekens is geen voorbereiding. Waar de waarde een capaciteitskeuze
       of een gemeten productiewaarde is, hoort zij erbij te staan. */
    const r = valideer({ omgeving: {} });
    const metVoorstel = r.ontbrekend.filter((o) => o.voorstel);
    assert.ok(metVoorstel.length >= 5,
      `maar ${metVoorstel.length} ontbrekende waarden dragen een besluit; dan is dit een vragenlijst`);
    for (const o of metVoorstel) {
      const t = testwaarde(o.soort, o.voorstel, { productiewaarde: 'live', plafond: Number.MAX_SAFE_INTEGER });
      assert.notEqual(t.test, true,
        `het eigen voorstel voor ${o.variabele} wordt door de eigen poort geweigerd: ${t.waarom}`);
    }
  });

  test('voor een SLEUTEL staat er nooit een voorstel en nooit een commandoregel met de waarde', () => {
    /* EEN GEHEIM IN ARGV IS EEN LEK. Dat is in dit huis gemeten. */
    const r = valideer({ omgeving: {} });
    for (const o of r.ontbrekend.filter((x) => x.soort === 'sleutel')) {
      assert.equal(o.voorstel, null, `${o.variabele} draagt een voorgestelde sleutelwaarde`);
    }
  });
});

describe('valideer() weigert een stille terugval naar een testconfiguratie', () => {
  /* ==========================================================================
     DEZE TOETS IS VAN RICHTING VERANDERD, EN DAT IS DE REPARATIE ZELF
     --------------------------------------------------------------------------
     Zij eiste dat een niet-gezette CRM_MODUS als STILLE TERUGVAL werd gemeld.
     Dat was juist zolang er niets die terugval tegenhield: de adapter kwam in
     testmodus, de aanvraagroute gaf HTTP 202 en er werd geen lead vastgelegd.

     `api/rapport/productiegrendel.js` houdt die terugval nu tegen — de route
     SLUIT in productie zodra CRM_MODUS ontbreekt — en dan is de terugval niet
     meer STIL. Blijven eisen dat hij wordt gemeld, zou eisen dat deze poort
     rood blijft na haar eigen reparatie.

     WAT ER IN DE PLAATS MOET GELDEN, en wat hieronder wordt getoetst:
       1 · de melding verdwijnt alleen bij een GEMETEN dekking;
       2 · een terugval zonder gemeten dekking wordt WÉL gemeld;
       3 · een niet-meting geldt NOOIT als dekking.
     Punt 3 is het punt: een `gemeten: false` die als dekking zou gelden, is
     precies de niet-meting die hier eerder een sonde heeft omgeslagen.
     ======================================================================== */
  test('de melding verdwijnt ALLEEN bij een gemeten dekking door de grendel', () => {
    const r = valideer({ omgeving: {} });
    const vars = r.stille_terugval.map((s) => s.variabele);
    assert.ok(!vars.includes('CRM_MODUS'),
      'CRM_MODUS wordt nog als stille terugval gemeld terwijl de grendel haar afdekt');
    assert.ok(!vars.includes('MAIL_MODUS'));

    /* EN DE DEKKING MOET ECHT GEMETEN ZIJN, niet aangenomen. */
    for (const naam of ['CRM', 'E-mail', 'Rapportageopslag']) {
      const post = r.posten.find((p) => p.naam === naam);
      assert.ok(post, `post ${naam} staat niet in de uitkomst`);
      assert.equal(post.terugval_is_testconfiguratie, true,
        `${naam} ontkent nu dat haar terugval een testconfiguratie IS; die terugval bestaat nog in de code`);
      assert.equal(post.terugval_dekking_gemeten, true, `de dekking van ${naam} is niet GEMETEN`);
      assert.equal(post.terugval_afgedekt, true, `de terugval van ${naam} is niet afgedekt`);
      assert.ok(String(post.terugval_dekking_waarom).length > 20,
        `${naam} zegt niet waarom haar terugval is afgedekt`);
    }
  });

  test('een terugval ZONDER gemeten dekking wordt wél gemeld — en een niet-meting dekt niets', () => {
    /* DIT IS DE UITZETPROEF IN TOETSVORM. Zonder deze toets zou de regel
       hierboven groen blijven als de grendel zou verdwijnen: wie de dekking
       niet meet, meldt niets. */
    for (const kapot of [
      () => ({ gemeten: true, afgedekt: false, waarom: 'de route blijft open zonder de variabele' }),
      () => ({ gemeten: false, afgedekt: false, waarom: 'de grendel gaf geen uitspraak' }),
      /* EEN NIET-METING DIE ZICHZELF AFGEDEKT NOEMT mag nooit dekken. */
      () => ({ gemeten: false, afgedekt: true, waarom: 'beweert dekking zonder meting' }),
    ]) {
      const r = valideer({ omgeving: {}, dekkingsmeting: kapot });
      const vars = r.stille_terugval.map((s) => s.variabele);
      for (const naam of ['CRM_MODUS', 'MAIL_MODUS', 'RAPPORT_OPSLAG']) {
        assert.ok(vars.includes(naam),
          `zonder gemeten dekking hoort ${naam} als stille terugval terug te komen (${kapot().waarom})`);
      }
      for (const s of r.stille_terugval) {
        assert.ok(String(s.waar).length > 5, `${s.variabele} zegt niet WAAR de terugval zit`);
        assert.ok(String(s.waarom).length > 40, `${s.variabele} zegt niet waarom dat erg is`);
      }
    }
  });

  test('de dekkingsmeting zelf wordt ONWAAR zodra de grendel de route openlaat', () => {
    /* DE SONDE MOET KUNNEN OMVALLEN. Een grendel die altijd OPEN geeft, dekt
       niets af; een grendel die altijd DICHT geeft, zegt niets over een
       ontbrekende variabele en mag dus ook niet als dekking gelden. */
    const altijdOpen = () => ({ open: true, gebreken: [] });
    const altijdDicht = () => ({ open: false, gebreken: [] });
    for (const variabele of ['CRM_MODUS', 'MAIL_MODUS', 'RAPPORT_OPSLAG']) {
      const open = terugvalAfgedekt(variabele, { grendel: altijdOpen });
      assert.equal(open.afgedekt, false, `een altijd-open grendel dekte ${variabele} toch af`);

      const dicht = terugvalAfgedekt(variabele, { grendel: altijdDicht });
      assert.equal(dicht.afgedekt, false,
        `een altijd-dichte grendel dekte ${variabele} af zonder haar te noemen`);
      assert.equal(dicht.gemeten, false, 'een altijd-dichte grendel geeft geen bruikbare meting');

      /* EN DE ECHTE GRENDEL MOET HET WÉL DOEN. Zonder deze helft meet de
         toets alleen dat nep-grendels falen. */
      const echt = terugvalAfgedekt(variabele);
      assert.equal(echt.gemeten, true, `de echte grendel gaf geen meting voor ${variabele}`);
      assert.equal(echt.afgedekt, true, `de echte grendel dekt ${variabele} niet af`);
    }
  });

  test('de terugval verdwijnt zodra de variabele gezet is', () => {
    const r = valideer({ omgeving: { CRM_MODUS: 'live', MAIL_MODUS: 'live' } });
    const vars = r.stille_terugval.map((s) => s.variabele);
    assert.ok(!vars.includes('CRM_MODUS'));
    assert.ok(!vars.includes('MAIL_MODUS'));
  });

  test('een terugval op een conservatieve standaard is GEEN testconfiguratie', () => {
    /* ANDERS WORDT ELKE STANDAARD EEN BEVINDING, en dan betekent de lijst
       niets meer. RAPPORT_GELIJKTIJDIG valt terug op 2 — dat is de §9-waarde. */
    const r = valideer({ omgeving: {} });
    const vars = r.stille_terugval.map((s) => s.variabele);
    assert.ok(!vars.includes('RAPPORT_GELIJKTIJDIG'));
    assert.ok(!vars.includes('RAPPORT_BEHEER_SLEUTEL'),
      'de terugval van de beheersleutel sluit het scherm en opent het niet; dat is geen testconfiguratie');
  });

  test('elke post met een terugval zegt EXPLICIET of die een testconfiguratie is', () => {
    for (const [naam, c] of Object.entries(CONFIGURATIE)) {
      if (!c.terugval) continue;
      assert.equal(typeof c.terugval.is_testconfiguratie, 'boolean',
        `${naam} draagt een terugval zonder uitspraak of die een testconfiguratie is`);
      assert.ok(String(c.terugval.waarom).length > 40, `${naam} draagt een terugval zonder reden`);
    }
  });
});

describe('valideer() weigert testprijzen in het prijsregister', () => {
  test('het echte register draagt geen SYNTHETISCHE post', () => {
    const t = testprijzen();
    assert.equal(t.gemeten, true, t.waarom);
    assert.deepEqual(t.posten, [], `testprijzen in het register: ${t.posten.map((p) => p.sleutel).join(', ')}`);
    assert.ok(t.totaal > 0, 'het prijsregister is leeg; dan meet deze controle niets');
  });

  test('een geplante SYNTHETISCHE post maakt de poort rood', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-prijs-'));
    const pad = join(map, 'prijzen.json');
    try {
      writeFileSync(pad, JSON.stringify({
        versie: 'proef', posten: [{ sleutel: 'accu_kwh', groep: 'accu', status: 'SYNTHETISCH' }],
      }));
      const t = testprijzen({ pad });
      assert.equal(t.gemeten, true);
      assert.equal(t.posten.length, 1);
      const r = valideer({ omgeving: {}, prijsregister: pad });
      assert.equal(r.ok, false);
      assert.equal(r.testprijzen.posten.length, 1);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('een onleesbaar prijsregister is NIET GEMETEN en geen nul testprijzen', () => {
    const t = testprijzen({ pad: join(tmpdir(), 'bestaat-niet-prijzen.json') });
    assert.equal(t.gemeten, false);
    assert.ok(t.waarom.length > 0);
    const r = valideer({ omgeving: {}, prijsregister: join(tmpdir(), 'bestaat-niet-prijzen.json') });
    assert.equal(r.ok, false, 'een niet gemeten prijsregister laat de poort groen worden');
  });
});

describe('een volledig gevulde omgeving is groen — anders meet de poort niets', () => {
  test('met geldige productiewaarden voor elke verplichte variabele is valideer() ok', () => {
    const omgeving = Object.create(null);
    for (const c of Object.values(CONFIGURATIE)) {
      for (const v of c.variabelen ?? []) {
        if (v.mag_niet_bestaan) continue;
        omgeving[v.naam] = geldigeWaarde(v);
      }
      if (c.terugval?.is_testconfiguratie) omgeving[c.terugval.variabele] ??= 'live';
    }
    const r = valideer({ omgeving });
    assert.deepEqual(r.ontbrekend, [], `nog ontbrekend: ${r.ontbrekend.map((o) => o.variabele).join(', ')}`);
    assert.deepEqual(r.testwaarde_in_productie.map((t) => `${t.variabele}: ${t.waarom}`), []);
    assert.deepEqual(r.niet_beoordeeld.map((t) => t.variabele), []);
    assert.deepEqual(r.stille_terugval.map((s) => s.variabele), []);
    assert.equal(r.ok, true, 'een volledig en geldig gevulde omgeving is niet groen');
  });

  test('één testwaarde in die volledige omgeving maakt haar weer rood', () => {
    const omgeving = Object.create(null);
    for (const c of Object.values(CONFIGURATIE)) {
      for (const v of c.variabelen ?? []) {
        if (v.mag_niet_bestaan) continue;
        omgeving[v.naam] = geldigeWaarde(v);
      }
      if (c.terugval?.is_testconfiguratie) omgeving[c.terugval.variabele] ??= 'live';
    }
    omgeving.MAIL_VAN = 'test@example.com';
    const r = valideer({ omgeving });
    assert.equal(r.ok, false);
    assert.equal(r.testwaarde_in_productie.length, 1);
    assert.equal(r.testwaarde_in_productie[0].variabele, 'MAIL_VAN');
  });

  test('een stubvlag in die volledige omgeving maakt haar weer rood', () => {
    const omgeving = Object.create(null);
    for (const c of Object.values(CONFIGURATIE)) {
      for (const v of c.variabelen ?? []) {
        if (v.mag_niet_bestaan) continue;
        omgeving[v.naam] = geldigeWaarde(v);
      }
      if (c.terugval?.is_testconfiguratie) omgeving[c.terugval.variabele] ??= 'live';
    }
    omgeving.RESEND_STUB = '1';
    const r = valideer({ omgeving });
    assert.equal(r.ok, false);
    assert.ok(r.testwaarde_in_productie.some((t) => t.variabele === 'RESEND_STUB'));
  });
});

function geldigeWaarde(v) {
  switch (v.soort) {
    case 'url': return 'https://www.vibeenergy.nl/api';
    case 'email': return 'no-reply@vibeenergy.nl';
    case 'modus': return v.productiewaarde ?? 'live';
    case 'sleutel': {
      /* LANG GENOEG VOOR DE EIS VAN DE REGEL ZELF, en niet voor een vast
         getal: INTEL_GCS_SLEUTEL eist 100 tekens en RAPPORT_BEHEER_SLEUTEL 32. */
      const kern = 'Zx7Qp2mN9rT4vB8kL1cJ6hG3sD5fA0wE';
      return kern.repeat(Math.max(1, Math.ceil((v.minimaal ?? 32) / kern.length)));
    }
    case 'getal': return String(Math.min(2, v.plafond ?? 2));
    case 'pad': return '/data/rapporten';
    case 'merk': return (v.toegestaan ?? ['vibe'])[0];
    case 'cron': return '0 * * * *';
    case 'vlag': return '';
    default: return 'x';
  }
}

/* ==========================================================================
   DE MOMENTOPNAME — ALLEEN AANWEZIGHEID, NOOIT STIL GOEDGEKEURD
   ====================================================================== */
describe('uit de momentopname is de WAARDE niet te controleren, en dat staat erbij', () => {
  test('de pseudo-omgeving draagt de gemeten namen', () => {
    const m = omgevingUitMomentopname();
    assert.equal(m.ok, true, m.waarom);
    assert.ok(Object.keys(m.omgeving).length > 5, 'de momentopname draagt geen variabelenamen');
    assert.ok('RESEND_API_KEY' in m.omgeving,
      'RESEND_API_KEY staat niet in de gemeten namen; is de momentopname verouderd?');
  });

  test('alleen-aanwezigheid is NOOIT groen en zegt dat de waardecontrole niet is gedraaid', () => {
    const m = omgevingUitMomentopname();
    const r = valideer({ omgeving: m.omgeving, alleen_aanwezigheid: true });
    assert.equal(r.ok, false, 'een aanwezigheidsmeting komt als volledige validatie door');
    assert.match(r.waardecontrole, /NIET GEDRAAID/);
  });

  test('de momentopname draagt geen enkele waarde die op een geheim lijkt', () => {
    const ruw = JSON.stringify(omgevingUitMomentopname().omgeving);
    for (const vorm of [/BEGIN [A-Z ]*PRIVATE KEY/, /postgres(ql)?:\/\//, /\bre_[A-Za-z0-9]{10,}/]) {
      assert.ok(!vorm.test(ruw), `de momentopname bevat iets dat op een geheim lijkt: ${vorm}`);
    }
  });
});

/* ========================================================================== */
describe('de poort kan NIET GEMETEN zijn, en dat is geen groen', () => {
  test('zonder opdrachtbestand is valideer() niet ok en zegt waarom', () => {
    const r = valideer({ omgeving: {}, opdracht: join(tmpdir(), 'geen-opdracht-xyz.md') });
    assert.equal(r.ok, false);
    assert.ok(r.waarom.length > 0);
  });

  test('de echte opdracht levert de posten wel', () => {
    assert.equal(postenUitOpdracht(OPDRACHTEN.FA).ok, true);
  });
});

/* ============================================================================
   DE BLOKKADES VAN DE UITSTAANDE CONVERSIEVLAGGEN — HERMETEN, NIET OVERGENOMEN
   ----------------------------------------------------------------------------
   WAT HIER FOUT WAS, EN HET KOST OMZET. `data/seo/vlaggen.json` zet per
   rapportagetype of de conversieweg dat type bij naam mag beloven. Drie vlaggen
   staan uit, en elk droeg een `blokkade` met posten die zeggen wat er moet
   gebeuren voordat hij aan kan. Die posten waren TEKST — eenmalig opgeschreven,
   met een datum erboven, en door geen enkele toets hermeten. Gemeten op
   6 december 2026 waren er twee vervallen zonder dat iemand het zag, en bij één
   sprak het bestand zichzelf tegen: de ene post zei dat de aanvraagbody geen
   portefeuillevelden draagt terwijl het `reden`-veld van dezelfde vlag twee
   alinea's hoger al "G3_REIS is daarmee gehaald" schreef.

   DE DERDE POST WAS EEN VALSE BEVINDING VAN MIJN EIGEN EERSTE POGING, en die
   staat hier omdat zij de duurste soort is. Ik mat "geen pagina vraagt de
   appartementenrapportage" eerst met een tekstpatroon over het hele
   classificatiebestand, en die meldde VERVALLEN — want de naam staat één keer
   in de LEGENDA van dat bestand, in de typedefinitie, en op geen enkele van de
   453 pagina's. Een valse bevinding is hier duurder dan een gemiste: zij zou
   iemand naar een conversievlag sturen die niets bedient. De soort
   LIJST_ZONDER_TREFFER bestaat daarom, en zij meet over de PAGINA'S.

   WAT DEZE TOETSEN EISEN, en het is geen van de twee aantallen:
     1. elke post van elke uitstaande vlag MEET nog, of draagt een grond waarom
        hij niet meetbaar is;
     2. een vlag die uit staat op een TECHNISCHE grond heeft minstens één post
        die nog meet — anders is de conversieweg dicht zonder belemmering;
     3. en de meting kan AANTOONBAAR vervallen. Zonder die laatste proef is
        "hermeten" een woord: een poort die altijd STAAT NOG zegt, is niet te
        onderscheiden van de tekst die zij vervangt.
   ========================================================================== */
describe('een conversievlag staat niet uit op een vervallen grond', () => {
  /** Een wegwerpvlaggenregister met één uitstaande vlag. */
  function wegwerpregister(blokkade) {
    const map = mkdtempSync(join(tmpdir(), 'vibe-vlaggen-'));
    const pad = join(map, 'vlaggen.json');
    writeFileSync(pad, JSON.stringify({ vlaggen: { proefvlag: { aan: false, blokkade } } }));
    return { map, pad };
  }

  test('elke blokkadepost van elke uitstaande vlag meet nog', async () => {
    const b = await blokkadestand();
    assert.equal(b.gemeten, true, b.waarom);
    assert.deepEqual(b.vervallen.map((p) => `${p.vlag}: ${p.wat}`), [],
      'deze vlaggen staan uit op een grond die niet meer meet');
    assert.deepEqual(b.niet_gemeten_zonder_grond.map((p) => `${p.vlag}: ${p.wat}`), [],
      'deze posten meten niet en zeggen niet waarom niet');
  });

  test('geen vlag staat uit op een technische grond zonder staande belemmering', async () => {
    const b = await blokkadestand();
    assert.deepEqual(b.vlag_zonder_staande_grond.map((v) => v.vlag), [],
      'deze conversiewegen zijn dicht zonder dat er een belemmering meet');
    assert.deepEqual(b.vlag_zonder_grondsoort.map((v) => v.vlag), [],
      'zonder grondsoort is niet te beoordelen of de uitstand een belemmering is of een besluit');
  });

  test('er is minstens één post gemeten — anders toetst het bovenstaande niets', async () => {
    /* GEEN VASTGEPIND AANTAL, wel een ondergrens tegen een lege lus. Drie
       toetsen hierboven zijn stil groen op een register zonder uitstaande
       vlaggen, en dat is in deze repository vijf keer als bewijs gelezen. */
    const b = await blokkadestand();
    assert.ok(b.posten.length >= 1, 'er is geen enkele blokkadepost gemeten');
    assert.ok(b.staan.length >= 1,
      'geen enkele blokkade staat nog; dan zijn alle drie de vlaggen aan te zetten of is de meting stuk');
  });

  test('een VERVALLEN post maakt de poort rood — de meting kan terugvallen', async () => {
    /* DE TEGENPROEF. Zonder deze is niet te zien of `blokkadestand()` ooit iets
       anders dan STAAT NOG kan zeggen. Het patroon staat met zoveel woorden in
       dit bestand, dus meet de post zijn eigen afwezigheid ten onrechte. */
    const w = wegwerpregister({
      grondsoort: 'TECHNISCH',
      posten: [{
        wat: 'een post die aantoonbaar is vervallen',
        meting: { soort: 'AFWEZIG_IN_CODE', pad: 'scripts/release/productieconfiguratie.mjs', patroon: 'export function valideer' },
      }],
    });
    try {
      const b = await blokkadestand({ pad: w.pad });
      assert.equal(b.vervallen.length, 1, 'de meting meldt geen enkele vervallen post');
      assert.equal(b.staan.length, 0);
      const r = valideer({ omgeving: {}, blokkades: b });
      assert.equal(r.ok, false, 'een vervallen blokkade maakt de configuratiepoort niet rood');
      assert.equal(r.vervallen_blokkade.length, 1);
    } finally { rmSync(w.map, { recursive: true, force: true }); }
  });

  test('een vlag die uit staat met NUL staande technische gronden maakt de poort rood', async () => {
    const w = wegwerpregister({ grondsoort: 'TECHNISCH', posten: [] });
    try {
      const b = await blokkadestand({ pad: w.pad });
      assert.equal(b.vlag_zonder_staande_grond.length, 1);
      const r = valideer({ omgeving: {}, blokkades: b });
      assert.equal(r.ok, false);
      assert.equal(r.vlag_zonder_grond.length, 1);
    } finally { rmSync(w.map, { recursive: true, force: true }); }
  });

  test('bij grondsoort PUBLICATIEBESLUIT is nul staande belemmeringen geen bevinding', async () => {
    /* §5 WIJST DIT BESLUIT AAN EEN PUBLICATIEBATCH TOE. Een poort die een
       publicatiekeuze als defect meldt, wordt binnen een week uitgezet. */
    const w = wegwerpregister({ grondsoort: 'PUBLICATIEBESLUIT', posten: [] });
    try {
      const b = await blokkadestand({ pad: w.pad });
      assert.deepEqual(b.vlag_zonder_staande_grond, []);
      assert.deepEqual(b.vervallen, []);
    } finally { rmSync(w.map, { recursive: true, force: true }); }
  });

  test('een vlag zonder grondsoort wordt gemeld en niet stil goedgekeurd', async () => {
    const w = wegwerpregister({ posten: [] });
    try {
      const b = await blokkadestand({ pad: w.pad });
      assert.equal(b.vlag_zonder_grondsoort.length, 1);
    } finally { rmSync(w.map, { recursive: true, force: true }); }
  });

  test('een onmeetbare post is NIET GEMETEN en nooit stil VERVALLEN', async () => {
    /* "IK KON HET NIET LEZEN" IS GEEN BEWIJS DAT DE BLOKKADE WEG IS. Zou een
       onleesbaar pad als VERVALLEN lezen, dan zou een verplaatst bestand een
       vlag laten opengaan. */
    for (const meting of [
      { soort: 'AFWEZIG_IN_CODE', pad: 'bestaat/niet.js', patroon: 'x' },
      { soort: 'AFWEZIG_IN_TEKST', pad: 'bestaat/niet.json', patroon: 'x' },
      { soort: 'LIJST_ZONDER_TREFFER', pad: 'bestaat/niet.json', lijst: 'paginas', veld: 'x', waarde: 'y' },
      { soort: 'UITVOER_MIST', module: 'scripts/rapport/contracten.mjs', uitvoer: 'BESTAAT_NIET', een_van: ['x'] },
      { soort: 'UITVOER_VELD', module: 'scripts/rapport/contracten.mjs', uitvoer: 'BESTAAT_NIET', veldpad: ['a'], gelijk: null },
      { soort: 'UITVOER_VELD_LEEG', module: 'scripts/rapport/contracten.mjs', uitvoer: 'BESTAAT_NIET', veldpad: ['a'] },
      { soort: 'EEN_SOORT_DIE_NIET_BESTAAT' },
    ]) {
      const uit = await meetBlokkade(meting);
      assert.equal(uit.stand, null, `${meting.soort} gaf ${uit.stand} in plaats van NIET GEMETEN`);
      assert.ok(uit.waarom.length > 0, `${meting.soort} zegt niet waarom er niets is gemeten`);
    }
  });

  test('een ontbrekend veldpad is NIET GEMETEN en geen gelijkheid op undefined', async () => {
    /* ZONDER DEZE REGEL MEET EEN VERDWENEN POST ALS EEN STAANDE BLOKKADE:
       `undefined === undefined` zou als treffer doorgaan. */
    const uit = await meetBlokkade({
      soort: 'UITVOER_VELD',
      module: 'scripts/rapport/contracten.mjs',
      uitvoer: 'VASTGOEDTYPEN',
      veldpad: ['bestaat_niet', 'ook_niet'],
      gelijk: undefined,
    });
    assert.equal(uit.stand, null);
  });

  /* ════════════════════════════════════════════════════════════════════════
     UITVOER_VELD_LEEG — DE SOORT DIE ER KWAM OMDAT EEN POST HET VERKEERDE VELD
     MEETTE
     ------------------------------------------------------------------------
     De blokkadepost "een terreinbron met een afbakening" meette
     `BRONREGISTER.ibis.adapter === null`. Dat veld kan niet veranderen — IBIS
     loopt via een bestand in de repository en niet via een adapterfunctie —
     dus bleef de post staan terwijl de bron wél een module ging voeden. Wat
     hij BEDOELDE is `modules`: voedt deze bron een module, ja of nee. Dat is
     een leegte-vraag, en `UITVOER_VELD` kan haar niet stellen: `{} === {}` is
     in JavaScript onwaar, dus zou zij ALTIJD "vervallen" melden — een valse
     bevinding, en die is hier duurder dan een gemiste.
     ══════════════════════════════════════════════════════════════════════ */
  test('UITVOER_VELD_LEEG meet een leegte, en in beide richtingen', async () => {
    const leeg = await meetBlokkade({
      soort: 'UITVOER_VELD_LEEG',
      module: 'scripts/rapport/integratiebeheer.mjs',
      uitvoer: 'BRONREGISTER',
      veldpad: ['ahn', 'modules'],
    });
    assert.equal(leeg.stand, true, 'ahn voedt geen module; die blokkade staat dus nog');
    assert.match(leeg.waarom, /leeg/);

    const gevuld = await meetBlokkade({
      soort: 'UITVOER_VELD_LEEG',
      module: 'scripts/rapport/integratiebeheer.mjs',
      uitvoer: 'BRONREGISTER',
      veldpad: ['ibis', 'modules'],
    });
    assert.equal(gevuld.stand, false, 'ibis voedt sinds 8 december 2026 module terrein');
    assert.match(gevuld.waarom, /terrein/);
  });

  test('UITVOER_VELD_LEEG op iets dat geen lijst of object is, is NIET GEMETEN', async () => {
    /* `adapter` is `null`. Zou die als "leeg" doorgaan, dan was de oude fout
       precies terug: een veld dat niets zegt over de vraag, gelezen als
       antwoord. */
    for (const veldpad of [['ibis', 'adapter'], ['ibis', 'naam'], ['ibis', 'bestaat_niet']]) {
      const uit = await meetBlokkade({
        soort: 'UITVOER_VELD_LEEG',
        module: 'scripts/rapport/integratiebeheer.mjs',
        uitvoer: 'BRONREGISTER',
        veldpad,
      });
      assert.equal(uit.stand, null, `${veldpad.join('.')} gaf ${uit.stand} in plaats van NIET GEMETEN`);
      assert.ok(uit.waarom.length > 0);
    }
  });

  test('een lege lijst is NIET GEMETEN — nul items is geen uitspraak', async () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-lijst-'));
    try {
      writeFileSync(join(map, 'leeg.json'), JSON.stringify({ paginas: [] }));
      const uit = await meetBlokkade(
        { soort: 'LIJST_ZONDER_TREFFER', pad: 'leeg.json', lijst: 'paginas', veld: 'x', waarde: 'y' },
        { wortel: map },
      );
      assert.equal(uit.stand, null);
      assert.match(uit.waarom, /leeg/);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('zonder meegegeven blokkademeting blokkeert die categorie niet', () => {
    /* EEN POORT DIE ROOD WORDT OMDAT DE AANROEPER DE METING NIET MEEGAF, MEET
       DE AANROEPER. Drie andere scripts roepen valideer() synchroon aan. */
    const r = valideer({ omgeving: {} });
    assert.equal(r.blokkades.gemeten, false);
    assert.deepEqual(r.vervallen_blokkade, []);
    assert.deepEqual(r.vlag_zonder_grond, []);
  });

  test('een onleesbaar vlaggenregister is NIET GEMETEN en geen groen', async () => {
    const b = await blokkadestand({ pad: join(tmpdir(), 'bestaat-niet-xyz.json') });
    assert.equal(b.gemeten, false);
    assert.ok(b.waarom.length > 0);
  });
});
