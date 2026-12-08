/* ============================================================================
   DE GEBIEDSBEWERING VAN HET INITIATIEVENBLAD
   ----------------------------------------------------------------------------
   Deze bundel toetst de NAAD tussen `initiatieven.mjs` (de datalaag) en
   `module-initiatieven.mjs` (het blad dat de klant leest). Die naad had geen
   eigen toets: geen enkel toetsbestand importeerde `initiatievenModule`, en de
   enige indirecte dekking reed op een fixturegemeente waar het register niets
   draagt — dus uitsluitend op het LEEG-pad.

   WAT HIER FOUT GING, EN HET IS GEMETEN EN NIET BEDACHT. De module vraagt
   `initiatievenVoor({ gemeentecode, provincie })`. De datalaag las die twee als
   OF-vraag en gaf bij een Rotterdamse vraag het Goudse warmteprogramma terug
   als treffer. Op het blad belandde dat onder de kop "Openbaar aangekondigde
   initiatieven in de omgeving", en omdat de titel op 70 tekens wordt ingekort,
   viel het woord Gouda er ook nog af. De datalaag gaf de correctie wel mee in
   `waarom`, maar `waarom` is geen kolom: een veld dat alleen de datalaag leest,
   houdt geen enkele bewering tegen.

   WAAROM DE VERBODEN LIJST UIT HET REGISTER KOMT EN NIET UIT EEN CONSTANTE.
   Een toets die op het woord 'Gouda' let, vervalt zodra iemand dat ene record
   verwijdert — en meet dan nul keer iets. De verboden verzameling wordt hier
   per vraag UIT HET REGISTER afgeleid: elke GEMEENTE-dekkende bekendmaking van
   een ANDERE gemeente in dezelfde provincie. Groeit het register, dan groeit de
   toets mee.
   ========================================================================== */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  initiatievenVoor, laadInitiatieven, statusLabel,
  INITIATIEFTERMEN, TERMMETING, SOORTWOORDEN, SOORTEN, leidSoortAf,
} from '../initiatieven.mjs';
import { initiatievenModule } from '../module-initiatieven.mjs';
import { MODULESTATUS } from '../contracten.mjs';

/* Rotterdam, en de provincie die de rapportagemodule er zelf bij geeft. Gouda
   ligt in dezelfde provincie en is een andere gemeente — precies de vorm
   waarin de fout in een opgeleverd artefact is aangetroffen. */
const ROTTERDAM = { gemeentecode: '0599', provincie: 'Zuid-Holland' };
/* Veendam draagt twee eigen bekendmakingen in het register. Dit is het
   GEREED-pad, dat nooit eerder was getoetst. */
const VEENDAM = { gemeentecode: '0047', provincie: 'Groningen' };

const feitenVoor = ({ gemeentecode, provincie }) => ({
  gemeente: { gemeentecode, provincie, naam: null },
});

/**
 * Elke GEMEENTE-dekkende bekendmaking van een ANDERE gemeente dan de gevraagde.
 * Dit is wat bij een gemeentevraag NOOIT op het kernblad of in de bijlage mag
 * staan, want het is een bewering over een plek waar de lezer niet zit.
 */
function verbodenBijGemeentevraag(gemeentecode) {
  return laadInitiatieven().initiatieven.filter(
    (i) => i.geografische_dekking?.niveau === 'GEMEENTE'
      && i.locatie?.gemeentecode
      && i.locatie.gemeentecode !== String(gemeentecode),
  );
}

/** Alle tekst die het blad werkelijk uitgeeft, kernblad én bijlage. */
function bladtekst(mod) {
  return JSON.stringify([mod.blokken || [], mod.bijlage || null]);
}

describe('de datalaag verbreedt een gemeentevraag niet naar de provincie', () => {
  test('een gemeentevraag MET provincie levert geen bekendmaking van een andere gemeente', () => {
    const u = initiatievenVoor(ROTTERDAM);
    const verboden = verbodenBijGemeentevraag(ROTTERDAM.gemeentecode).map((i) => i.sleutel);
    assert.ok(verboden.length > 0, 'de verboden verzameling is leeg; dan meet deze toets niets');
    const treffers = (u.waarde?.treffers || []).map((t) => t.sleutel);
    const lek = treffers.filter((s) => verboden.includes(s));
    assert.deepEqual(lek, [], `deze bekendmakingen zijn van een andere gemeente: ${lek.join(', ')}`);
  });

  test('het gegeven gaat niet verloren maar staat in elders_in_provincie, met de reden', () => {
    const u = initiatievenVoor(ROTTERDAM);
    const elders = u.waarde?.elders_in_provincie ?? u.elders_in_provincie;
    assert.ok(Array.isArray(elders), 'elders_in_provincie is geen lijst');
    const gouds = elders.find((e) => e.sleutel === 'gmb-2026-340779');
    assert.ok(gouds, 'de Goudse bekendmaking is nergens meer te vinden; dat is weggooien en geen scheiden');
    assert.match(gouds.waarom, /gemeente Gouda binnen Zuid-Holland/);
  });

  test('een provincievraag ZONDER gemeentecode pakt de gemeenten erin nog steeds mee', () => {
    /* De grens is de gemeentecode en niet de provincie. Dit is het bewijs dat
       de reparatie geen functionaliteit heeft weggehaald. */
    const u = initiatievenVoor({ provincie: 'Noord-Holland' });
    const sleutels = (u.waarde?.treffers || []).map((t) => t.sleutel);
    assert.ok(sleutels.includes('gmb-2026-70926'), 'Medemblik ligt in Noord-Holland');
    assert.ok(sleutels.includes('prb-2025-11430'), 'de provinciale regeling hoort er ook bij');
  });

  test('een provinciale regeling blijft bij een gemeentevraag WEL een treffer', () => {
    /* Niveau PROVINCIE geldt werkelijk ter plaatse; die hoort de lezer te zien,
       met de reden erbij. Alleen een ANDERE GEMEENTE valt af. */
    const u = initiatievenVoor({ gemeentecode: '0420', provincie: 'Noord-Holland' });
    const prov = (u.waarde?.treffers || []).find((t) => t.sleutel === 'prb-2025-11430');
    assert.ok(prov, 'de Noord-Hollandse regeling viel weg bij een Noord-Hollandse gemeente');
    assert.match(prov.waarom, /hele provincie Noord-Holland en niet voor deze plek/);
  });
});

describe('het blad beweert niets over een gebied waar de lezer niet zit', () => {
  test('het Rotterdamse blad draagt geen bekendmaking van een andere gemeente', () => {
    const mod = initiatievenModule(feitenVoor(ROTTERDAM));
    const tekst = bladtekst(mod);
    const verboden = verbodenBijGemeentevraag(ROTTERDAM.gemeentecode);
    assert.ok(verboden.length > 0, 'de verboden verzameling is leeg; dan meet deze toets niets');
    for (const i of verboden) {
      assert.ok(
        !tekst.includes(i.bron.identificatie),
        `publicatie ${i.bron.identificatie} van gemeente ${i.locatie.gemeentenaam} `
        + 'staat in een Rotterdams rapport',
      );
      /* Ook op de ingekorte vorm, want juist die verbergt de plaatsnaam: de
         eerste vijf woorden van de titel blijven na inkorting altijd staan. */
      const begin = String(i.naam).split(/\s+/).slice(0, 5).join(' ');
      assert.ok(
        !tekst.includes(begin),
        `de ingekorte titel van ${i.bron.identificatie} (${i.locatie.gemeentenaam}) staat in een Rotterdams rapport`,
      );
    }
  });
});

describe('de zoekvraag dekt de categorieën van paragraaf 19', () => {
  /* §19 noemt negen categorieën. De afleidingsmachine dekt ze alle negen via
     SOORTWOORDEN; de ZOEKVRAAG dekte er drie — energy hub, warmteprogramma en
     laadinfrastructuur. Deze suite meet welke soorten een titelterm hebben, en
     pint vast welke dat NIET heeft en waarom. */
  const soortVanTerm = (term) => {
    for (const [soort, woorden] of Object.entries(SOORTWOORDEN)) {
      if (woorden.includes(term)) return soort;
    }
    return null;
  };

  test('elke zoekterm is een enkelvoudig woord dat de adapter accepteert', () => {
    for (const t of INITIATIEFTERMEN) {
      assert.match(t, /^[a-z0-9][a-z0-9-]*$/, `'${t}' haalt TERM_OK in de adapter niet`);
    }
  });

  test('elke zoekterm heeft een classificatieregel; een term zonder soort levert afval', () => {
    for (const t of INITIATIEFTERMEN) {
      assert.ok(soortVanTerm(t), `'${t}' staat in geen enkele lijst van SOORTWOORDEN`);
    }
  });

  test('elke zoekterm draagt een gemeten telling, en elke telling een zoekterm', () => {
    /* ZONDER DEZE TOETS RAAKT DE LIJST IN COMMENTAAR LOS VAN DE LIJST IN CODE.
       Dat is in deze repository al een keer gebeurd. */
    assert.deepEqual([...INITIATIEFTERMEN].sort(), Object.keys(TERMMETING.opgenomen).sort());
    for (const [t, n] of Object.entries(TERMMETING.opgenomen)) {
      assert.equal(typeof n, 'number', `'${t}' draagt geen telling`);
      assert.ok(n >= 0, `'${t}' draagt een negatieve telling`);
      assert.ok(n < TERMMETING.bovengrens_treffers, `'${t}' staat met ${n} boven de grens van ${TERMMETING.bovengrens_treffers}`);
    }
  });

  test('elke uitgesloten term staat BOVEN de grens, en niet in de zoekvraag', () => {
    for (const [t, n] of Object.entries(TERMMETING.uitgesloten)) {
      assert.ok(n >= TERMMETING.bovengrens_treffers, `'${t}' is uitgesloten met ${n}, onder de grens`);
      assert.ok(!INITIATIEFTERMEN.includes(t), `'${t}' is uitgesloten en staat tóch in de zoekvraag`);
    }
  });

  test('acht van de negen categorieën van paragraaf 19 hebben een titelterm', () => {
    /* DE NEGEN VAN §19, LETTERLIJK, met de soortsleutel die deze laag ervoor
       gebruikt. `elektrificatie` en `regionaal-programma` staan WEL in SOORTEN
       maar noemt §19 niet; zij horen dus niet in deze noemer. */
    const NEGEN = [
      'energy-hub',
      'collectief-project',
      'bedrijventerrein-verduurzaming',
      'netuitbreiding',
      'gemeentelijk-programma',
      'warmteprogramma',
      'laadinfrastructuur',
      'vastgoedontwikkeling',
      'aanbesteding',
    ];
    for (const s of NEGEN) assert.ok(SOORTEN.includes(s), `'${s}' is geen soort in deze laag`);
    const gedekt = new Set(INITIATIEFTERMEN.map(soortVanTerm).filter(Boolean));
    const zonder = NEGEN.filter((s) => !gedekt.has(s));
    assert.deepEqual(zonder, TERMMETING.soorten_zonder_term,
      `niet gedekt: ${zonder.join(', ')}; TERMMETING zegt ${TERMMETING.soorten_zonder_term.join(', ')}`);
    assert.equal(NEGEN.length - zonder.length, 8, 'de dekking van paragraaf 19 is veranderd zonder dat de meting is bijgewerkt');
    /* En geen enkele term dekt een soort die §19 niet noemt zonder dat dat
       opvalt: elektrificatie is de enige en staat hier met naam. */
    const extra = [...gedekt].filter((s) => !NEGEN.includes(s));
    assert.deepEqual(extra, ['elektrificatie']);
  });

  test('de vereniging van de termen is kleiner dan de som; dat is de dubbeltelling', () => {
    assert.ok(TERMMETING.union_alle_termen > 0);
    assert.ok(
      TERMMETING.union_alle_termen <= TERMMETING.som_losse_tellingen,
      'een vereniging kan niet groter zijn dan de som van de delen',
    );
    const som = Object.values(TERMMETING.opgenomen).reduce((a, n) => a + n, 0);
    assert.equal(som, TERMMETING.som_losse_tellingen, 'de som in TERMMETING klopt niet met de tellingen zelf');
  });

  test('de oogst heet niet gedraaid, want hij is niet gedraaid', () => {
    /* Een stap die niet is gedraaid, heet NIET GEDRAAID met de reden. Het
       register draagt nog de tien publicaties van 30 november 2026. */
    assert.equal(TERMMETING.oogst_gedraaid, false);
    assert.ok(TERMMETING.oogst_waarom.length > 40);
    assert.equal(laadInitiatieven().initiatieven.length, 10);
  });

  test('een titel met een nieuwe term wordt werkelijk geclassificeerd', () => {
    /* De zoekvraag uitbreiden zonder dat de classificatie meekomt, levert
       kandidaten die op poort I7 afvallen. Dit meet de andere helft. */
    const gevallen = [
      ['Ontwerpbesluit onderstation Noord, netuitbreiding Liander', 'netuitbreiding'],
      ['Vaststelling energieprogramma 2027', 'gemeentelijk-programma'],
      ['Kennisgeving buurtbatterij Molenwijk', 'collectief-project'],
      ['Marktconsultatie laadvoorzieningen gemeentelijk vastgoed', 'aanbesteding'],
      ['Omgevingsvergunning woningbouwontwikkeling Kanaalzone', 'vastgoedontwikkeling'],
      ['Ontwerp warmtenet Zuid', 'warmteprogramma'],
    ];
    for (const [titel, soort] of gevallen) {
      const uit = leidSoortAf(titel, { niveau: 'GEMEENTE' });
      assert.equal(uit.soort, soort, `'${titel}' gaf ${uit.soort} met woorden ${uit.woorden?.join(', ')}`);
    }
  });
});

describe('het GEREED-pad van het initiatievenblad', () => {
  test('een gemeente met eigen bekendmakingen levert GEREED met een kerntabel', () => {
    const mod = initiatievenModule(feitenVoor(VEENDAM));
    assert.equal(mod.status, MODULESTATUS.GEREED, mod.waarom || '');
    assert.equal(mod.sleutel, 'initiatieven');
    const tabel = (mod.blokken || []).find((b) => b.soort === 'tabel');
    assert.ok(tabel, 'er is geen tabelblok');
    assert.deepEqual(tabel.kolommen, ['Initiatief', 'Soort', 'Stand van zaken', 'Gepubliceerd']);
    assert.equal(tabel.rijen.length, 2, 'Veendam draagt twee bekendmakingen in het register');
  });

  test('geen rij draagt een lege cel of een ruwe statussleutel', () => {
    /* De twee al gemeten contractbreuken op deze naad gaven precies dit:
       `null | | Stand van zaken onbekend | datum onbekend`. */
    const mod = initiatievenModule(feitenVoor(VEENDAM));
    const tabel = mod.blokken.find((b) => b.soort === 'tabel');
    for (const rij of tabel.rijen) {
      for (const cel of rij) {
        assert.equal(typeof cel, 'string', `cel is geen tekst: ${JSON.stringify(rij)}`);
        assert.ok(cel.trim().length > 0, `lege cel in rij ${JSON.stringify(rij)}`);
      }
      assert.equal(rij[2], statusLabel('IN_VOORBEREIDING'), 'de statuskolom draagt geen klantlabel');
      assert.ok(!/^[A-Z_]+$/.test(rij[2]), `ruwe statussleutel op het blad: ${rij[2]}`);
      assert.notEqual(rij[3], 'datum onbekend', 'de publicatiedatum staat in het register en hoort er te staan');
    }
  });

  test('de bijlage draagt per rij het publicatiekenmerk en de vindplaats', () => {
    /* Dit is geen netheid maar de licentievoorwaarde van RECHTEN.koop_sru. */
    const mod = initiatievenModule(feitenVoor(VEENDAM));
    assert.ok(mod.bijlage, 'er is geen bijlage');
    const tabel = mod.bijlage.blokken.find((b) => b.soort === 'tabel');
    assert.equal(tabel.rijen.length, 2);
    for (const rij of tabel.rijen) {
      assert.match(rij[3], /gmb-\d{4}-\d+/, `geen publicatiekenmerk in ${JSON.stringify(rij)}`);
      assert.match(rij[3], /https:\/\//, `geen vindplaats in ${JSON.stringify(rij)}`);
    }
  });

  test('een gebied zonder vastgesteld gebied geeft LEEG en geen uitspraak over het gebied', () => {
    const mod = initiatievenModule({ gemeente: { gemeentecode: null, provincie: null } });
    assert.equal(mod.status, MODULESTATUS.LEEG);
    assert.match(mod.waarom, /Zonder vastgestelde gemeente/);
  });
});
