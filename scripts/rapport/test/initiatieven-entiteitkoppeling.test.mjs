/* ============================================================================
   INIT-01 — DE KOPPELING AAN GEOGRAFISCHE ENTITEITEN, GETOETST OP HET MECHANISME
   ----------------------------------------------------------------------------
   Het bewijsveld van INIT-01 zei: "De koppeling aan geografische entiteiten gaat
   nog via gemeentenaam en niet via de entiteitenlaag". Deze toetsen meten de
   KOPPELING en niet die zin.

   WAT HIER NIET WORDT GETOETST. Geen enkele toets hieronder leest een
   commentaarregel, een bestandsnaam of een bewijsveld. Zij vragen de laag om
   een uitkomst en vergelijken die met een GEMETEN gegeven uit
   data/geo/gemeenten.json of data/initiatieven/initiatieven.json.

   DE VOORRAAD WORDT NIET VASTGEPIND, DE KOPPELING WEL. Waar het om de
   koppeling gaat, krijgt de laag een eigen `rijen`-lijst mee: zonder voorraad X
   één uitkomst, met voorraad Y een andere. Dat blijft werken in een verse
   werkboom, ook als het gemeenteregister groeit of krimpt.
   ========================================================================== */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  gemeenteEntiteit, provincieEntiteit, provincierijen, laadGemeenterijen,
  entiteitVoorInitiatief, entiteitVoorVraag, hoortBij, platteEntiteit,
  ZEKERHEID, RICHTING, ONTDUBBELD_MET,
} from '../initiatieven-entiteiten.mjs';
import {
  initiatievenVoor, laadInitiatieven, uitSruRecord, gemeenteVoorNaam,
} from '../initiatieven.mjs';
import { initiatievenModule } from '../module-initiatieven.mjs';
import { STATUS } from '../bronnen.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = join(HIER, '..', '..', '..');

const gemeenten = JSON.parse(
  readFileSync(join(WORTEL, 'data', 'geo', 'gemeenten.json'), 'utf8'),
).gemeenten;

/* De twee gemeenten die de hele zwakke-sleutelvraag dragen. Zij worden hier op
   de CODE opgezocht en niet op de naam — anders zou de toets zijn eigen
   aanname meten. */
const BERGEN_NH = gemeenten.find((g) => g.gemeentecode === '0373');
const BERGEN_L = gemeenten.find((g) => g.gemeentecode === '0893');

/* ========================================================================== */
describe('INIT-01 · de voorwaarde: een naam is in dit register een zwakke sleutel', () => {
  test('er bestaan twee gemeenten met dezelfde kernnaam, en zij liggen in andere provincies', () => {
    /* GEEN AANNAME MAAR EEN METING op het register zelf. Verdwijnt deze
       botsing ooit uit het register, dan hoort deze toets om te vallen — en
       niet stil te blijven slagen op een voorwaarde die niet meer bestaat. */
    assert.ok(BERGEN_NH, 'gemeentecode 0373 staat niet in het register');
    assert.ok(BERGEN_L, 'gemeentecode 0893 staat niet in het register');
    const kern = (n) => String(n).replace(/\s*\([^)]*\)\s*$/, '').trim();
    assert.equal(kern(BERGEN_NH.naam), kern(BERGEN_L.naam));
    assert.notEqual(BERGEN_NH.provinciecode, BERGEN_L.provinciecode);
  });

  test('de OUDE naamroute kan die botsing niet dragen: zij geeft null', () => {
    /* `gemeenteVoorNaam()` is de Map naam→rij waarmee dit register koppelde.
       Zij blijft bestaan en wordt nog getoetst, maar op de kernnaam 'Bergen'
       geeft zij null — het gegeven dat de bron draagt, ging daarmee verloren.
       Dit is de nulmeting waartegen de rest van dit bestand afzet. */
    assert.equal(gemeenteVoorNaam('Bergen', { organisatietype: 'gemeente' }), null);
  });
});

/* ========================================================================== */
describe('INIT-01 · de entiteitenlaag is aangesloten en levert een stabiele identificatie', () => {
  test('een gemeentecode levert een entiteit met GM-code, sleutel en provincie-ouder', () => {
    const u = gemeenteEntiteit({ code: BERGEN_L.gemeentecode });
    assert.equal(u.zekerheid, ZEKERHEID.EENDUIDIG);
    assert.equal(u.entiteit.soort, 'gemeente');
    assert.equal(u.entiteit.identificatie, `GM${BERGEN_L.gemeentecode}`);
    assert.equal(u.entiteit.sleutel, `gemeente:GM${BERGEN_L.gemeentecode}`);
    assert.equal(u.entiteit.ouder.identificatie, BERGEN_L.provinciecode);
  });

  test('de identificatie is iets anders dan de naam: hij draagt geen spelling', () => {
    const a = gemeenteEntiteit({ code: '0893' }).entiteit;
    const b = gemeenteEntiteit({ code: 'GM0893' }).entiteit;
    assert.equal(a.identificatie, b.identificatie);
    assert.equal(a.sleutel, b.sleutel);
  });

  test('een onbekende gemeentecode is GEEN met een reden en nooit een gok', () => {
    const u = gemeenteEntiteit({ code: '9999' });
    assert.equal(u.zekerheid, ZEKERHEID.GEEN);
    assert.equal(u.entiteit, null);
    assert.match(u.waarom, /9999/);
  });

  test('de licentievlag van het gemeenteregister reist mee naar de platte vorm', () => {
    /* data/geo/gemeenten.json komt van de PDOK Locatieserver, die geen
       licentieverklaring draagt. De identiteit mag uit de resolver komen, de
       weergegeven naam niet — en dat moet in de platte vorm te zien zijn. */
    const p = platteEntiteit(gemeenteEntiteit({ code: '0420' }).entiteit);
    assert.equal(p.weergave_toegestaan, false);
    assert.equal(p.identificatie, 'GM0420');
  });
});

/* ========================================================================== */
describe('INIT-01 · MEERDUIDIG wordt nooit stil gekozen', () => {
  test('een kernnaam die op twee gemeenten past, levert GEEN entiteit maar twee kandidaten', () => {
    const u = gemeenteEntiteit({ naam: 'Bergen' });
    assert.equal(u.zekerheid, ZEKERHEID.MEERDUIDIG);
    assert.equal(u.entiteit, null);
    assert.equal(u.bevestiging_nodig, true);
    const codes = u.kandidaten.map((k) => k.identificatie).sort();
    assert.deepEqual(codes, ['GM0373', 'GM0893']);
  });

  test('het GEMETEN tweede veld uit het record ontdubbelt wél — en zegt waarmee', () => {
    /* `overheidwetgeving:provincienaam` staat in hetzelfde KOOP-record als de
       gemeentenaam en wordt al door `extraVelden()` gelezen. Dat is geen
       aanname maar een gemeten veld, en dus mag er op ontdubbeld worden. */
    const u = gemeenteEntiteit({ naam: 'Bergen', provincienaam: BERGEN_L.provincie });
    assert.equal(u.zekerheid, ZEKERHEID.EENDUIDIG);
    assert.equal(u.entiteit.identificatie, 'GM0893');
    assert.equal(u.ontdubbeld_met, ONTDUBBELD_MET.PROVINCIENAAM);
  });

  test('een provincienaam die geen kandidaat uitsluit, ontdubbelt NIET', () => {
    /* Een provincie waarin geen Bergen ligt, is een tegenstrijdigheid in het
       record en geen reden om de andere kandidaat te kiezen. */
    const geenBergen = provincierijen()
      .find((p) => ![BERGEN_NH.provincie, BERGEN_L.provincie].includes(p.naam));
    const u = gemeenteEntiteit({ naam: 'Bergen', provincienaam: geenBergen.naam });
    assert.equal(u.zekerheid, ZEKERHEID.MEERDUIDIG);
    assert.equal(u.entiteit, null);
    assert.match(u.waarom, /sluit geen van de kandidaten uit/);
  });

  test('zonder voorraad X is dezelfde naam EENDUIDIG — de koppeling wordt gemeten, niet de voorraad', () => {
    /* ZONDER de tweede Bergen in de lijst: één kandidaat, dus EENDUIDIG.
       MET beide: MEERDUIDIG. Dezelfde vraag, twee voorraden, twee uitkomsten —
       dat is het mechanisme en niet de inhoud van het register. */
    const alleenL = gemeenteEntiteit({ naam: 'Bergen', rijen: [BERGEN_L] });
    assert.equal(alleenL.zekerheid, ZEKERHEID.EENDUIDIG);
    assert.equal(alleenL.entiteit.identificatie, 'GM0893');

    const beide = gemeenteEntiteit({ naam: 'Bergen', rijen: [BERGEN_NH, BERGEN_L] });
    assert.equal(beide.zekerheid, ZEKERHEID.MEERDUIDIG);
    assert.equal(beide.entiteit, null);
  });

  test('een uitgever die GEEN gemeente is, komt niet op de gemeenteroute', () => {
    /* 'Groningen' en 'Utrecht' zijn allebei een gemeente én een provincie.
       Dit was een stille null; het is nu een GEWEIGERD met de reden. */
    for (const naam of ['Groningen', 'Utrecht']) {
      const u = gemeenteEntiteit({ naam, organisatietype: 'provincie' });
      assert.equal(u.zekerheid, ZEKERHEID.GEWEIGERD, naam);
      assert.equal(u.entiteit, null);
      assert.match(u.waarom, /niet een gemeente/);
    }
    /* En mét 'gemeente' als organisatietype wél, op de code van het register. */
    const g = gemeenteEntiteit({ naam: 'Groningen', organisatietype: 'gemeente' });
    assert.equal(g.zekerheid, ZEKERHEID.EENDUIDIG);
    assert.equal(g.entiteit.identificatie, `GM${gemeenten.find((x) => x.naam === 'Groningen').gemeentecode}`);
  });
});

/* ========================================================================== */
describe('INIT-01 · het SRU-record levert nu een code waar het eerder niets opleverde', () => {
  const record = (over = {}) => ({
    publicatie_id: 'gmb-2026-999001',
    titel: 'Ontwerpbesluit energiehub bedrijventerrein',
    organisatietype: 'gemeente',
    ligt_in_gemeente: 'Bergen',
    provincienaam: BERGEN_L.provincie,
    creator: 'Bergen',
    datum: '2026-05-01',
    link: 'https://zoek.officielebekendmakingen.nl/gmb-2026-999001.html',
    publicatienaam: 'Gemeenteblad',
    ...over,
  });

  test('met de provincienaam erbij krijgt het initiatief de juiste gemeentecode', () => {
    const i = uitSruRecord(record(), { opgehaald: '2026-12-05' });
    assert.equal(i.locatie.gemeentecode, '0893');
    assert.equal(i.locatie.gemeentenaam, BERGEN_L.naam);
    /* En de oude route gaf op precies deze naam null — zie de nulmeting boven. */
    assert.equal(gemeenteVoorNaam('Bergen', { organisatietype: 'gemeente' }), null);
  });

  test('zonder provincienaam blijft de code leeg, maar de redactieregel NOEMT de kandidaten', () => {
    const i = uitSruRecord(record({ provincienaam: null }), { opgehaald: '2026-12-05' });
    assert.equal(i.locatie.gemeentecode, null);
    const regel = i.redactie.find((r) => /past op 2 gemeenten/.test(r));
    assert.ok(regel, `geen redactieregel over de meerduidigheid: ${JSON.stringify(i.redactie)}`);
    assert.match(regel, /GM0373/);
    assert.match(regel, /GM0893/);
    /* 'deze naam bestaat niet' en 'deze naam bestaat twee keer' sturen een
       redacteur naar een ANDERE handeling; de oude tekst kende dat verschil
       niet. */
    assert.ok(!/staat niet in data\/geo\/gemeenten\.json/.test(regel));
  });

  test('een naam die werkelijk niet bestaat, houdt de oude en juiste reden', () => {
    const i = uitSruRecord(record({ ligt_in_gemeente: 'Bovenonder', provincienaam: null }), {});
    assert.equal(i.locatie.gemeentecode, null);
    assert.ok(i.redactie.some((r) => /staat niet in data\/geo\/gemeenten\.json/.test(r)));
  });
});

/* ========================================================================== */
describe('INIT-01 · de provincie wordt op een code vergeleken en niet op een spelling', () => {
  test('de twaalf provincies uit het register dragen elk een PV-code', () => {
    const rijen = provincierijen();
    assert.ok(rijen.length >= 1);
    for (const p of rijen) assert.match(p.provinciecode, /^PV\d{2}$/);
    const u = provincieEntiteit({ code: rijen[0].provinciecode });
    assert.equal(u.zekerheid, ZEKERHEID.EENDUIDIG);
    assert.equal(u.entiteit.soort, 'provincie');
    assert.equal(u.entiteit.sleutel, `provincie:${rijen[0].provinciecode}`);
  });

  test('de SPELLING uit het register resolveert, een andere spelling van dezelfde provincie niet', () => {
    /* GEMETEN: het register spelt de Friese provincie als 'Fryslân'. Op een
       naamvergelijking is 'Friesland' geen treffer en is dat verschil niet te
       zien — er komt geen fout, er komt een lege lijst. Met een code is het óf
       een treffer, óf een GEEN met de reden. */
    const fries = provincierijen().find((p) => /^frys/i.test(p.naam));
    assert.ok(fries, 'het register spelt de Friese provincie niet als Frys…');
    const goed = provincieEntiteit({ naam: fries.naam });
    assert.equal(goed.zekerheid, ZEKERHEID.EENDUIDIG);
    assert.equal(goed.entiteit.identificatie, fries.provinciecode);

    const anders = provincieEntiteit({ naam: 'Friesland' });
    assert.equal(anders.zekerheid, ZEKERHEID.GEEN);
    assert.equal(anders.entiteit, null);
    assert.ok(anders.waarom);
  });
});

/* ========================================================================== */
describe('INIT-01 · elk initiatief in het register hangt aan een entiteit', () => {
  const reg = laadInitiatieven();

  test('alle initiatieven krijgen een EENDUIDIGE entiteit met een stabiele identificatie', () => {
    for (const i of reg.initiatieven) {
      const u = entiteitVoorInitiatief(i);
      assert.equal(u.zekerheid, ZEKERHEID.EENDUIDIG, `${i.sleutel}: ${u.waarom}`);
      assert.match(u.entiteit.identificatie, /^(GM\d{4}|PV\d{2}|NL)$/, i.sleutel);
    }
  });

  test('de dekking bepaalt de SOORT van de entiteit, niet de bekendmakende organisatie', () => {
    for (const i of reg.initiatieven) {
      const u = entiteitVoorInitiatief(i);
      const verwacht = { GEMEENTE: 'gemeente', TERREIN: 'gemeente', PROVINCIE: 'provincie', LANDELIJK: 'land' };
      assert.equal(u.entiteit.soort, verwacht[i.geografische_dekking.niveau], i.sleutel);
    }
  });

  test('een provinciale regeling wordt NOOIT een gemeente-entiteit, ook niet bij dezelfde naam', () => {
    /* 'Noord-Holland' is geen gemeente, maar de val is algemener: een
       provinciale regeling van Utrecht of Groningen mag niet aan die stad
       hangen. Hier getoetst op een opgebouwd initiatief met dekking
       PROVINCIE en de naam van een gemeente-én-provincie. */
    for (const naam of ['Utrecht', 'Groningen']) {
      const u = entiteitVoorInitiatief({
        sleutel: 'prb-test', geografische_dekking: { niveau: 'PROVINCIE', gebied: naam },
        locatie: { gemeentecode: null, gemeentenaam: null, plaats: null, terrein: null },
      });
      assert.equal(u.zekerheid, ZEKERHEID.EENDUIDIG, naam);
      assert.equal(u.entiteit.soort, 'provincie', naam);
      assert.match(u.entiteit.identificatie, /^PV\d{2}$/, naam);
    }
  });

  test('REGIO levert GEEN entiteit, met de reden dat er geen regioregister is', () => {
    const u = entiteitVoorInitiatief({
      sleutel: 'wsb-test', geografische_dekking: { niveau: 'REGIO', gebied: 'Waterschap Rijn en IJssel' },
      locatie: { gemeentecode: null, gemeentenaam: null, plaats: null, terrein: null },
    });
    assert.equal(u.zekerheid, ZEKERHEID.GEEN);
    assert.equal(u.entiteit, null);
    assert.match(u.waarom, /geen register/);
  });

  test('ONBEKEND levert GEEN entiteit en geen stille leegte', () => {
    const u = entiteitVoorInitiatief({
      sleutel: 'x', geografische_dekking: { niveau: 'ONBEKEND', gebied: null },
      locatie: { gemeentecode: null, gemeentenaam: null, plaats: null, terrein: null },
    });
    assert.equal(u.zekerheid, ZEKERHEID.GEEN);
    assert.ok(u.waarom);
  });
});

/* ========================================================================== */
describe('INIT-01 · de vergelijking vraagt BEIDE richtingen', () => {
  const gem = (c) => gemeenteEntiteit({ code: c }).entiteit;
  const prov = (c) => provincieEntiteit({ code: c }).entiteit;

  test('hetzelfde gebied is ZELFDE', () => {
    const u = hoortBij(gem('0420'), gem('0420'));
    assert.equal(u.treffer, true);
    assert.equal(u.richting, RICHTING.ZELFDE);
  });

  test('een provinciale regeling tegenover een gemeentevraag is een treffer met de BREDE reden', () => {
    /* `relatie(provincie, gemeente)` is GEEN; alleen de andere richting
       levert LIGT_IN. Wie er maar één stelt, gooit deze treffer weg. */
    const nh = gemeenten.find((g) => g.gemeentecode === '0420').provinciecode;
    const u = hoortBij(prov(nh), gem('0420'));
    assert.equal(u.treffer, true);
    assert.equal(u.richting, RICHTING.VRAAG_IN_INITIATIEF);
    assert.match(u.waarom, /niet voor deze plek in het bijzonder/);
  });

  test('een gemeentebekendmaking tegenover een provincievraag is een treffer met de SMALLE reden', () => {
    const nh = gemeenten.find((g) => g.gemeentecode === '0420').provinciecode;
    const u = hoortBij(gem('0420'), prov(nh));
    assert.equal(u.treffer, true);
    assert.equal(u.richting, RICHTING.INITIATIEF_IN_VRAAG);
  });

  test('een provinciale regeling uit een ANDERE provincie is geen treffer', () => {
    const u = hoortBij(prov(BERGEN_NH.provinciecode), gem(BERGEN_L.gemeentecode));
    assert.equal(u.treffer, false);
    assert.equal(u.richting, RICHTING.GEEN);
  });

  test('een gebied zonder entiteit levert ONBEKEND en geen false-als-nee', () => {
    const u = hoortBij(gem('0420'), null);
    assert.equal(u.treffer, false);
    assert.equal(u.richting, RICHTING.ONBEKEND);
  });
});

/* ========================================================================== */
describe('INIT-01 · REGRESSIE — de gemeentecode weegt zwaarder dan een meegegeven provincienaam', () => {
  /* ==========================================================================
     DE GEMETEN FOUT, 5 december 2026, op het echte register:

       initiatievenVoor({ gemeentecode: '0599', provincie: 'Noord-Holland' })

     Rotterdam ligt in Zuid-Holland. De oude regel was
     `provincie || provincieVanGemeente(gemeentecode)`, dus de MEEGEGEVEN
     naam won, en `prb-2025-11430` — de Noord-Hollandse energiehubregeling —
     kwam terug als TREFFER met de tekst "dit geldt voor de hele provincie
     Noord-Holland". Eén laag hoger belandt dat onder "Openbaar aangekondigde
     initiatieven in de omgeving" van een Rotterdams rapport.

     Deze toetsen vallen om zodra die regel terugkomt.
     ======================================================================== */
  const ROTTERDAM = gemeenten.find((g) => g.gemeentecode === '0599');
  /* De provincie van een provinciale regeling IN het register, die NIET die
     van Rotterdam is. Uit het register gelezen en niet aangenomen. */
  const vreemdeRegeling = laadInitiatieven().initiatieven.find(
    (i) => i.geografische_dekking.niveau === 'PROVINCIE'
      && provincieEntiteit({ naam: i.geografische_dekking.gebied }).entiteit?.identificatie
        !== ROTTERDAM.provinciecode,
  );

  test('de voorwaarde van deze regressietoets bestaat werkelijk in het register', () => {
    assert.ok(ROTTERDAM, 'gemeentecode 0599 staat niet in het gemeenteregister');
    assert.ok(vreemdeRegeling, 'er staat geen provinciale regeling buiten Zuid-Holland in het register');
  });

  test('een gemeentevraag MET een vreemde provincienaam levert die provinciale regeling NIET', () => {
    const u = initiatievenVoor({
      gemeentecode: ROTTERDAM.gemeentecode,
      provincie: vreemdeRegeling.geografische_dekking.gebied,
    });
    const sleutels = (u.waarde?.treffers || []).map((t) => t.sleutel);
    assert.ok(
      !sleutels.includes(vreemdeRegeling.sleutel),
      `${vreemdeRegeling.sleutel} kwam terug als treffer voor ${ROTTERDAM.naam}: ${JSON.stringify(sleutels)}`,
    );
  });

  test('geen enkele treffer hangt aan een provincie waar deze gemeente niet in ligt', () => {
    const u = initiatievenVoor({
      gemeentecode: ROTTERDAM.gemeentecode,
      provincie: vreemdeRegeling.geografische_dekking.gebied,
    });
    for (const t of u.waarde?.treffers || []) {
      const e = t.gebiedsentiteit;
      if (!e) continue;
      if (e.soort === 'provincie') {
        assert.equal(e.identificatie, ROTTERDAM.provinciecode, t.sleutel);
      }
      if (e.soort === 'gemeente') {
        assert.equal(e.identificatie, `GM${ROTTERDAM.gemeentecode}`, t.sleutel);
      }
    }
  });

  test('de tegenstrijdigheid wordt GEMELD en niet weggepoetst, met beide PV-codes erbij', () => {
    const u = initiatievenVoor({
      gemeentecode: ROTTERDAM.gemeentecode,
      provincie: vreemdeRegeling.geografische_dekking.gebied,
    });
    const t = u.tegenstrijdigheid;
    assert.ok(t, 'de tegenstrijdigheid is niet gemeld');
    assert.equal(t.provincie_uit_gemeente.identificatie, ROTTERDAM.provinciecode);
    assert.notEqual(t.provincie_meegegeven.identificatie, ROTTERDAM.provinciecode);
    assert.match(t.waarom, /sterke sleutel/);
  });

  test('zonder tegenstrijdigheid staat het veld op null en niet op een leeg object', () => {
    const u = initiatievenVoor({ gemeentecode: '0420' });
    assert.equal(u.tegenstrijdigheid, null);
  });

  test('een consistente gemeentevraag houdt zijn eigen provinciale regeling wél', () => {
    /* De grens is niet "geen provinciale regelingen meer", maar "alleen die
       van de eigen provincie". Zonder deze toets zou een te brede reparatie
       — alle PROVINCIE-treffers weggooien — ook groen zijn. */
    const medemblik = gemeenten.find((g) => g.gemeentecode === '0420');
    const eigen = laadInitiatieven().initiatieven.find(
      (i) => i.geografische_dekking.niveau === 'PROVINCIE'
        && provincieEntiteit({ naam: i.geografische_dekking.gebied }).entiteit?.identificatie
          === medemblik.provinciecode,
    );
    assert.ok(eigen, 'er staat geen provinciale regeling in de provincie van Medemblik');
    const u = initiatievenVoor({ gemeentecode: '0420', provincie: medemblik.provincie });
    assert.ok((u.waarde?.treffers || []).some((t) => t.sleutel === eigen.sleutel));
  });
});

/* ========================================================================== */
describe('INIT-01 · de koppeling reist mee tot in het document', () => {
  test('elke treffer draagt de entiteit waaraan zij is gekoppeld', () => {
    const u = initiatievenVoor({ gemeentecode: '0420' });
    assert.equal(u.status, STATUS.GEMETEN);
    for (const t of u.waarde.treffers) {
      assert.ok(t.gebiedsentiteit, `${t.sleutel} draagt geen gebiedsentiteit`);
      assert.match(t.gebiedsentiteit.sleutel, /^(gemeente|provincie|land):/);
      assert.ok(Object.values(RICHTING).includes(t.relatie), t.sleutel);
    }
  });

  test('de uitkomst noemt de entiteit van het GEVRAAGDE gebied', () => {
    const u = initiatievenVoor({ gemeentecode: '0420' });
    assert.equal(u.gebiedsentiteit.sleutel, 'gemeente:GM0420');
  });

  test('initiatieven zonder entiteit staan in zonder_entiteit en vallen niet stil weg', () => {
    /* Met een eigen register, want het productieregister draagt vandaag geen
       REGIO-initiatief — en een toets die niets raakt, meet niets. */
    const u = initiatievenVoor({ gemeentecode: '0420' }, {
      register: {
        versie: 'toets',
        initiatieven: [{
          sleutel: 'wsb-2026-1', naam: 'Programma waterschap', soort: 'regionaal-programma',
          locatie: { gemeentecode: null, gemeentenaam: null, plaats: null, terrein: null },
          geografische_dekking: { niveau: 'REGIO', gebied: 'Waterschap Rijn en IJssel' },
          status: 'ONBEKEND', bron: { naam: 'x', url: 'y', identificatie: 'z' },
        }],
      },
    });
    /* Een REGIO valt al vóór de entiteitstap af met zijn eigen reden; dat is
       de bestaande en juiste route. De lijst bestaat en is leesbaar. */
    assert.ok(Array.isArray(u.niet_vastgesteld));
    assert.ok(Array.isArray(u.zonder_entiteit));
    assert.equal(u.niet_vastgesteld.length + u.zonder_entiteit.length, 1);
  });

  test('een PROVINCIE-dekking met een onbekende gebiedsnaam komt in zonder_entiteit', () => {
    const u = initiatievenVoor({ gemeentecode: '0420' }, {
      register: {
        versie: 'toets',
        initiatieven: [{
          sleutel: 'prb-2026-x', naam: 'Regeling ergens', soort: 'regionaal-programma',
          locatie: { gemeentecode: null, gemeentenaam: null, plaats: null, terrein: null },
          geografische_dekking: { niveau: 'PROVINCIE', gebied: 'Opper-Gelre' },
          status: 'ONBEKEND', bron: { naam: 'x', url: 'y', identificatie: 'z' },
        }],
      },
    });
    assert.equal(u.zonder_entiteit.length, 1);
    assert.equal(u.zonder_entiteit[0].sleutel, 'prb-2026-x');
    assert.match(u.zonder_entiteit[0].waarom, /niet aan een gebiedsentiteit te koppelen/);
  });

  test('het blad draagt de identificatie van elke koppeling in zijn bijlage', () => {
    const mod = initiatievenModule({
      gemeente: { gemeentecode: '0420', provincie: 'Noord-Holland', naam: 'Medemblik' },
    });
    const blok = (mod.bijlage?.blokken || []).find(
      (b) => b.soort === 'kenmerken' && /geografisch zijn gekoppeld/.test(b.kop || ''),
    );
    assert.ok(blok, 'het koppelblok staat niet in de bijlage');
    const waarden = blok.regels.map((r) => r.waarde).join(' | ');
    assert.match(waarden, /gemeente GM0420/);
    assert.match(waarden, /provincie PV27/);
    /* Elke regel draagt een herkomst; zonder herkomst is een regel in dit
       document een bewering zonder bron. */
    for (const r of blok.regels) assert.ok(r.herkomst && r.bron, JSON.stringify(r));
  });

  test('het blad noemt het gevraagde gebied als entiteit en niet alleen als naam', () => {
    const mod = initiatievenModule({
      gemeente: { gemeentecode: '0420', provincie: 'Noord-Holland', naam: 'Medemblik' },
    });
    const blok = (mod.bijlage?.blokken || []).find(
      (b) => b.soort === 'kenmerken' && /geografisch zijn gekoppeld/.test(b.kop || ''),
    );
    const regel = blok.regels.find((r) => /gevraagde gebied/.test(r.label));
    assert.ok(regel);
    assert.equal(regel.waarde, 'gemeente GM0420');
  });
});

/* ========================================================================== */
describe('INIT-01 · de vraagzijde', () => {
  test('een vraag met een gemeentecode levert de gemeente-entiteit', () => {
    const u = entiteitVoorVraag({ gemeentecode: '0420' });
    assert.equal(u.zekerheid, ZEKERHEID.EENDUIDIG);
    assert.equal(u.entiteit.sleutel, 'gemeente:GM0420');
  });

  test('een vraag met alleen een provincienaam levert de provincie-entiteit', () => {
    const u = entiteitVoorVraag({ provincie: 'Noord-Holland' });
    assert.equal(u.zekerheid, ZEKERHEID.EENDUIDIG);
    assert.equal(u.entiteit.soort, 'provincie');
  });

  test('een vraag zonder gebied wordt GEWEIGERD met een reden', () => {
    const u = entiteitVoorVraag({});
    assert.equal(u.zekerheid, ZEKERHEID.GEWEIGERD);
    assert.ok(u.waarom);
  });

  test('het gemeenteregister is als LIJST te lezen en niet alleen als naam-Map', () => {
    /* De Map naam→rij kan geen twee gemeenten met dezelfde kernnaam dragen;
       de resolutielaag moet kunnen TELLEN hoeveel rijen op een naam passen. */
    const rijen = laadGemeenterijen();
    assert.ok(Array.isArray(rijen));
    assert.equal(rijen.length, gemeenten.length);
  });
});
