/* ============================================================================
   DE ACTUALITEITSCONTROLE OP BRONNEN DIE UIT EEN BESTAND LEVEREN
   ----------------------------------------------------------------------------
   WAT ER STUK WAS, en het is twee keer dezelfde fout.

   `isVerouderd()` rekende uitsluitend vanaf het LAATSTE GESLAAGDE
   SYNCHRONISATIEMOMENT. Een bron die niet wordt gesynchroniseerd maar uit een
   gecommit bestand levert, heeft dat moment nooit — `laatste_ok` blijft null —
   en viel daarmee door de regel `if (oud === null) return false` heen. Zij was
   dus per definitie nooit VEROUDERD, ook niet nadat haar inhoud bij de bron was
   verlopen.

   GEMETEN OP TWEE BRONNEN IN HET REGISTER:

     rvo_subsidies  levert `data/prijzen/prijsstaffels.json`. Alle 16
                    SPRILA-posten daarin dragen `geldig_tot: 2026-12-18` — de
                    sluitingsdatum zoals bij de bron gemeten. Vanaf 19 december
                    2026 toont het subsidieblad dezelfde bedragen en meldt geen
                    enkele poort iets.
     koop_sru       levert `data/initiatieven/initiatieven.json`. Dat register
                    is een momentopname: alle tien regels dragen
                    `bron.opgehaald: 2026-11-30`. Een ingetrokken of geweigerde
                    vergunning blijft daardoor onbeperkt als IN_VOORBEREIDING in
                    een rapportage staan, terwijl BEEINDIGD juist een gevraagde
                    statuswaarde is (initiatieven.mjs kent hem).

   WAT HIER WORDT GEMETEN IS DE KOPPELING EN NIET DE KLOK. Elke toets geeft
   `nu` expliciet mee. Er staat dus nergens een vergelijking met de echte tijd,
   en de uitslag verandert niet door de dag waarop de toets draait.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BRONREGISTER, GROND, GEVOLG, OPSLAG, bron, isVerouderd, bestandVerlopen,
  statusVan, overzicht, afhankelijkeModules, bronnenVoorModule,
} from '../integratiebeheer.mjs';
import { INTEGRATIESTATUS } from '../contracten.mjs';
import { WORTEL } from '../engine.mjs';

const DAG = 24 * 60 * 60 * 1000;
const op = (iso) => Date.parse(`${iso}T12:00:00Z`);

/* ==========================================================================
   DEEL 1 · de twee bestanden bestaan en dragen de datums waarop het register
   zich beroept. Zonder deze toets zou het register een datum kunnen noemen die
   in het bestand niet voorkomt, en dan meet de horizon een verzinsel.
   ========================================================================== */
describe('de datums in het register komen uit de bestanden zelf', () => {
  test('alle SPRILA-posten dragen dezelfde geldig_van en geldig_tot, en het register noemt beide', () => {
    const prijzen = JSON.parse(readFileSync(join(WORTEL, 'data/prijzen/prijsstaffels.json'), 'utf8'));
    const posten = Array.isArray(prijzen.posten) ? prijzen.posten : Object.values(prijzen.posten || prijzen);
    const sprila = posten.filter((p) => p.groep === 'sprila');
    assert.ok(sprila.length > 0, 'zonder SPRILA-posten toetst deze regel niets');
    const tot = [...new Set(sprila.map((p) => p.geldig_tot))];
    const van = [...new Set(sprila.map((p) => p.geldig_van))];
    assert.equal(tot.length, 1, `de SPRILA-posten dragen ${tot.length} verschillende einddatums: ${tot.join(', ')}`);
    assert.equal(van.length, 1, `de SPRILA-posten dragen ${van.length} verschillende begindatums: ${van.join(', ')}`);

    const a = bron('rvo_subsidies').actualisatie;
    assert.equal(a.geldig_tot, tot[0], 'het register noemt een andere einddatum dan het bestand');
    assert.equal(a.gemeten_op, van[0], 'het register noemt een ander meetmoment dan het bestand');
    /* En de horizon is niet los gekozen: zij is het gemeten venster zelf. */
    const venster = Math.round((Date.parse(`${tot[0]}T00:00:00Z`) - Date.parse(`${van[0]}T00:00:00Z`)) / DAG);
    assert.equal(a.dagen, venster,
      `het register zet ${a.dagen} dagen terwijl het gemeten venster ${venster} dagen is`);
  });

  test('alle initiatieven dragen dezelfde ophaaldatum, en het register noemt die', () => {
    const reg = JSON.parse(readFileSync(join(WORTEL, 'data/initiatieven/initiatieven.json'), 'utf8'));
    const lijst = reg.initiatieven || [];
    assert.ok(lijst.length > 0, 'zonder initiatieven toetst deze regel niets');
    const opgehaald = [...new Set(lijst.map((i) => i.bron?.opgehaald))];
    assert.equal(opgehaald.length, 1, `de initiatieven dragen ${opgehaald.length} ophaaldatums: ${opgehaald.join(', ')}`);
    assert.equal(bron('koop_sru').actualisatie.gemeten_op, opgehaald[0],
      'het register noemt een andere ophaaldatum dan het bestand');
  });
});

/* ==========================================================================
   DEEL 2 · de horizon zelf — de koppeling vóór en ná de grens
   ========================================================================== */
describe('een bron met een GEMETEN einddatum veroudert zonder synchronisatie', () => {
  test('rvo_subsidies draagt niet langer GEEN_KLOK', () => {
    const a = bron('rvo_subsidies').actualisatie;
    assert.notEqual(a.grond, GROND.GEEN_KLOK,
      'GEEN_KLOK betekent "nooit gesynchroniseerd, dus niets te verouderen"; dat is onwaar voor '
      + 'een bron die een gemeten sluitingsdatum draagt');
    assert.equal(a.grond, GROND.GEMETEN_IN_REGISTER);
  });

  test('op de einddatum nog niet verlopen, de dag erna wel', () => {
    /* De lege staat: nooit gesynchroniseerd. Dat is precies het geval dat
       hiervoor door de regel heen viel. */
    const staat = {};
    assert.equal(bestandVerlopen('rvo_subsidies', staat, op('2026-12-18')), false,
      'op de laatste geldige dag is de inhoud geldig en niet verlopen');
    assert.equal(bestandVerlopen('rvo_subsidies', staat, op('2026-12-19')), true,
      'na de gemeten sluitingsdatum hoort de inhoud verlopen te zijn');
    /* En de oude klok blijft stil: er is nooit gesynchroniseerd. Zonder dit
       onderscheid zou `actualiteitswaarschuwingen()` "0 dagen oud" melden over
       een bron die nooit is opgehaald. */
    assert.equal(isVerouderd('rvo_subsidies', staat, op('2026-12-19')), false);
  });

  test('een verse synchronisatie maakt een verlopen einddatum NIET goed', () => {
    /* Dit is de kern van het verschil tussen de twee mechanismen. Opnieuw
       ophalen van een pagina met verlopen bedragen levert verlopen bedragen.
       De einddatum is een uitspraak over de INHOUD, niet over het ophaalmoment. */
    const staat = { rvo_subsidies: { laatste_ok: op('2026-12-20'), dataversie: 'x', laatste_fout: null, uit: false } };
    assert.equal(bestandVerlopen('rvo_subsidies', staat, op('2026-12-20')), true);
  });

  test('de status volgt de horizon, en VEROUDERD komt vóór GECONFIGUREERD', () => {
    assert.equal(statusVan('rvo_subsidies', {}, { nu: op('2026-12-01'), omgeving: {} }),
      INTEGRATIESTATUS.GECONFIGUREERD);
    assert.equal(statusVan('rvo_subsidies', {}, { nu: op('2026-12-19'), omgeving: {} }),
      INTEGRATIESTATUS.VEROUDERD);
  });

  test('het overzicht meldt de horizon en de stand erbij', () => {
    const r = overzicht({}, { nu: op('2026-12-19'), omgeving: {} })
      .find((x) => x.sleutel === 'rvo_subsidies');
    assert.equal(r.actualiteit.verouderd, true);
    assert.equal(r.actualiteit.inhoud_verlopen, true);
    assert.equal(r.actualiteit.geldig_tot, '2026-12-18');
    assert.equal(r.actualiteit.gemeten_op, '2026-11-29');
    assert.equal(r.actualiteit.grond, GROND.GEMETEN_IN_REGISTER);
    /* En vóór de grens staat alles stil. Zonder deze helft zou de toets ook
       slagen op een implementatie die altijd `true` meldt. */
    const voor = overzicht({}, { nu: op('2026-12-01'), omgeving: {} })
      .find((x) => x.sleutel === 'rvo_subsidies');
    assert.equal(voor.actualiteit.verouderd, false);
    assert.equal(voor.actualiteit.inhoud_verlopen, false);
  });
});

describe('een bron die uit een momentopname leest, veroudert vanaf de meting', () => {
  test('koop_sru draagt niet langer GEEN_KLOK en kent zijn meetmoment', () => {
    const a = bron('koop_sru').actualisatie;
    assert.notEqual(a.grond, GROND.GEEN_KLOK);
    assert.equal(typeof a.dagen, 'number');
    assert.ok(a.dagen > 0);
    assert.match(a.gemeten_op, /^\d{4}-\d{2}-\d{2}$/);
  });

  test('binnen de horizon niet verlopen, erbuiten wel — zonder enige synchronisatie', () => {
    const { dagen, gemeten_op: gemeten } = bron('koop_sru').actualisatie;
    /* Het meetmoment is een DATUM en geen tijdstip, dus de horizon loopt op
       hele dagen: de laatste geldige dag is `gemeten_op + dagen` en die dag
       telt helemaal mee. `laatsteDag` is de middag van die dag, `erna` de
       middag van de volgende. */
    const vanaf = Date.parse(`${gemeten}T00:00:00Z`);
    const laatsteDag = vanaf + dagen * DAG + DAG / 2;
    const erna = laatsteDag + DAG;
    assert.equal(bestandVerlopen('koop_sru', {}, laatsteDag), false, 'op de laatste dag is op tijd');
    assert.equal(bestandVerlopen('koop_sru', {}, erna), true);
    assert.equal(statusVan('koop_sru', {}, { nu: erna, omgeving: {} }), INTEGRATIESTATUS.VEROUDERD);
    assert.equal(statusVan('koop_sru', {}, { nu: laatsteDag, omgeving: {} }),
      INTEGRATIESTATUS.GECONFIGUREERD);
  });

  test('een geslaagde synchronisatie neemt de klok over van het meetmoment', () => {
    /* Zodra er wél wordt gesynchroniseerd, hoort het verse moment te gelden en
       niet de datum die in het bestand staat. Anders zou een bron die net is
       bijgewerkt alsnog op de oude meting verouderen. */
    const { dagen, gemeten_op: gemeten } = bron('koop_sru').actualisatie;
    const later = Date.parse(`${gemeten}T12:00:00Z`) + 1000 * DAG;
    const staat = { koop_sru: { laatste_ok: later, dataversie: 'x', laatste_fout: null, uit: false } };
    assert.equal(bestandVerlopen('koop_sru', staat, later + 1), false,
      'met een synchronisatie hoort het meetmoment uit het bestand niet meer te gelden');
    assert.equal(isVerouderd('koop_sru', staat, later + 1), false);
    assert.equal(isVerouderd('koop_sru', staat, later + dagen * DAG + 1), true,
      'en daarna geldt de gewone synchronisatieklok');
  });
});

/* ==========================================================================
   DEEL 3 · de modulekoppeling van koop_sru
   --------------------------------------------------------------------------
   `modules: {}` las als "er hangt niets aan deze bron" — het gevaarlijkste
   antwoord dat dit bestand kan geven, want het staat in het scherm van iemand
   die op het punt staat een bron uit te zetten.
   ========================================================================== */
describe('koop_sru hangt aan de initiatievenmodule', () => {
  test('de module staat in het register en het gevolg is niet GEEN', () => {
    const a = afhankelijkeModules('koop_sru');
    assert.deepEqual(a.modules, [{ sleutel: 'initiatieven', gevolg: GEVOLG.MODULE_LEEG, minimumset: false }]);
    assert.notEqual(bron('koop_sru').gevolg, GEVOLG.GEEN);
  });

  test('de omgekeerde richting vindt hem ook', () => {
    assert.ok(bronnenVoorModule('initiatieven').includes('koop_sru'),
      'bronnenVoorModule(initiatieven) noemt koop_sru niet');
  });

  test('uitschakelen is geen administratie meer', () => {
    assert.equal(afhankelijkeModules('koop_sru').modules.length > 0, true);
    assert.equal(bron('koop_sru').opslag, OPSLAG.IN_REPOSITORY,
      'het register ligt in de repository; OPSLAG.GEEN zou zeggen dat er niets is opgeslagen');
    assert.equal(bron('koop_sru').levert_uit_bestand, true);
  });
});

/* ==========================================================================
   DEEL 4 · de regel blijft gelden voor de bronnen die WEL GEEN_KLOK zijn
   --------------------------------------------------------------------------
   Een uitbreiding die de bestaande gevallen omgooit, is geen uitbreiding. Deze
   toets pint de andere richting vast: een bron zonder horizon en zonder
   meetmoment blijft onverouderbaar, en een bron met alleen `dagen` blijft
   precies op zijn oude gedrag.
   ========================================================================== */
describe('de bestaande gevallen veranderen niet', () => {
  test('een bron op GEEN_KLOK draagt geen dagen, geen einddatum en geen meetmoment', () => {
    const geenKlok = Object.keys(BRONREGISTER)
      .filter((s) => BRONREGISTER[s].actualisatie.grond === GROND.GEEN_KLOK);
    assert.ok(geenKlok.length > 0, 'zonder GEEN_KLOK-bronnen toetst deze lus niets');
    for (const s of geenKlok) {
      const a = BRONREGISTER[s].actualisatie;
      assert.equal(a.dagen, null, `${s}.actualisatie.dagen`);
      assert.equal(a.geldig_tot ?? null, null, `${s}.actualisatie.geldig_tot`);
      assert.equal(a.gemeten_op ?? null, null, `${s}.actualisatie.gemeten_op`);
      assert.equal(isVerouderd(s, {}, op('2099-01-01')), false, `${s} hoort onverouderbaar te zijn`);
      assert.equal(bestandVerlopen(s, {}, op('2099-01-01')), false, `${s} hoort niet te kunnen verlopen`);
    }
  });

  test('een bron met alleen `dagen` veroudert nog steeds pas na een synchronisatie', () => {
    const T0 = op('2026-01-01');
    const staat = { drie_d_bag: { laatste_ok: T0, dataversie: 'x', laatste_fout: null, uit: false } };
    assert.equal(isVerouderd('drie_d_bag', {}, T0 + 10000 * DAG), false,
      'nooit gesynchroniseerd en zonder meetmoment is GECONFIGUREERD, niet VEROUDERD');
    assert.equal(bestandVerlopen('drie_d_bag', {}, T0 + 10000 * DAG), false,
      'zonder meetmoment in het bestand is er niets om vanaf te rekenen');
    assert.equal(isVerouderd('drie_d_bag', staat, T0 + 30 * DAG), false);
    assert.equal(isVerouderd('drie_d_bag', staat, T0 + 30 * DAG + 1), true);
  });

  test('elke einddatum en elk meetmoment in het register is een echte ISO-datum', () => {
    for (const [s, b] of Object.entries(BRONREGISTER)) {
      for (const veld of ['geldig_tot', 'gemeten_op']) {
        const v = b.actualisatie[veld];
        if (v === undefined || v === null) continue;
        assert.match(v, /^\d{4}-\d{2}-\d{2}$/, `${s}.actualisatie.${veld} = ${JSON.stringify(v)}`);
        assert.ok(Number.isFinite(Date.parse(`${v}T00:00:00Z`)), `${s}.actualisatie.${veld} is geen datum`);
      }
    }
  });
});
