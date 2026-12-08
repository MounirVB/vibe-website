/*
  DE TOETS OP DE §5-VERANTWOORDING VAN DE 303 GATEN

  De verantwoording is het soort ding dat in deze repository het vaakst stil is
  verouderd: een tabel met een oordeel per regel, waar de werkelijkheid onder
  wegbeweegt. NET-01 en GEO-01 stonden op GEDEELTELIJK terwijl hun werk al
  gedaan was. Dertien van de 53 clusters die ronde 3 openliet, bleken bij
  nameting gedicht.

  Deze toets meet daarom twee dingen, en het tweede is het belangrijkste:

    1. de tabel is VOLLEDIG en CONSISTENT — 303 regels, precies één klasse per
       gat, elk bewijs bestaat, elke pakketnaam bestaat, geen dubbele kring
    2. de CONTROLE die veroudering vindt, VINDT WERKELIJK IETS. Zij wordt op
       zelfgebouwde regels gedraaid waarin elk defect één keer voorkomt. Zonder
       die spiegel bewijst een groene tabel alleen dat er niets wordt gemeten.
*/

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  KLASSEN, PAKKETTEN, UITSLUITINGEN_26, SONDESOORTEN, RONDECOMMITS,
  NIET_ZELFSTANDIG, RONDE3_SET, FOUTLIJSTEN, WERKLIJSTEN, REQUIREMENT_ZONDER_GAT,
  VERVALLEN_ZONDER_GAT,
  verantwoord, controleer, verouderd, openstaandWerk, draaiSonde,
} from '../verantwoording.mjs';
import {
  HERCLASSIFICATIE, SONDE_ERBIJ, BELEGD_BIJ_OPLEVERING, EINDSTANDEN_11,
  isEindstand, reconcilieer,
} from '../gaten/reconciliatie.mjs';
import { REGISTER, CLUSTERS, boekhouding } from '../gaten/herkomst.mjs';
import { REQUIREMENTS } from '../requirements.mjs';
import { zonderCommentaar, zonderTekenreeksen } from '../../../scripts/qa/statisch.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const V = verantwoord();

describe('de zes klassen', () => {
  test('de vijf van §5 staan er, met de zesde erbij en verantwoord', () => {
    for (const k of ['AANTOONBAAR_OPGELOST', 'DUBBEL', 'ZELF_UITVOERBAAR_OPEN',
      'EXTERN_GEBLOKKEERD', 'NIET_VAN_TOEPASSING']) {
      assert.ok(KLASSEN[k], `de klasse ${k} uit §5 staat niet in de tabel`);
    }
    assert.ok(KLASSEN.BELEGD_BIJ_ANDER_PAKKET, 'de zesde klasse is weg');
    const bron = readFileSync(resolve(WORTEL, 'docs/strategisch-dossier/verantwoording.mjs'), 'utf8');
    assert.match(bron, /DE ZESDE, en zij staat er omdat de vijf van §5 haar niet dekken/,
      'de uitleg bij de zesde klasse is weg; dan groeit de lijst van §5 stil');
  });

  test('elke klasse zegt wat zij is, en of zij open staat', () => {
    for (const [k, v] of Object.entries(KLASSEN)) {
      assert.equal(v.sleutel, k, `${k} draagt een andere sleutel dan zijn naam`);
      assert.ok(v.wat && v.wat.length > 20, `${k} zegt niet wat zij betekent`);
      assert.equal(typeof v.open, 'boolean', `${k} zegt niet of het gat openstaat`);
      assert.equal(typeof v.vraagt_bewijs, 'boolean');
    }
  });

  test('de dertien pakketten van deze ronde staan er, met dit pakket erbij', () => {
    assert.equal(PAKKETTEN.length, 13);
    assert.ok(PAKKETTEN.includes('gaten-303'), 'dit pakket staat niet in zijn eigen lijst');
    assert.equal(new Set(PAKKETTEN).size, 13, 'een pakketnaam staat er twee keer in');
  });
});

describe('de tabel dekt alle 303 gaten', () => {
  test('303 regels, één per gat, en geen gat twee keer', () => {
    assert.equal(V.gaten, 303);
    assert.equal(V.verantwoord, 303,
      `${V.verantwoord} van de ${V.gaten} gaten zijn verantwoord. §5 vraagt er 303.`);
  });

  test('elk gat uit het register heeft precies één regel', () => {
    const perGat = new Map();
    for (const r of V.regels) perGat.set(r.gat, (perGat.get(r.gat) || 0) + 1);
    const dubbel = [...perGat.entries()].filter(([, n]) => n > 1).map(([g]) => g);
    assert.deepEqual(dubbel, [], 'een gat draagt twee classificaties');
    const ontbrekend = REGISTER.gaten.map((g) => g.id).filter((id) => !perGat.has(id));
    assert.deepEqual(ontbrekend, [], 'deze gaten zijn niet verantwoord');
  });

  test('geen cluster is zonder regel gebleven', () => {
    assert.deepEqual(V.zonder_regel, [],
      'deze clusters hebben geen classificatie. Dan valt een gat buiten de verantwoording en is §5 '
      + 'niet gehaald voor dat gat.');
  });

  test('de klassen tellen op tot 303', () => {
    assert.equal(Object.values(V.per_klasse).reduce((a, b) => a + b, 0), 303);
  });

  test('elke klasse is een bekende klasse', () => {
    for (const r of V.regels) assert.ok(KLASSEN[r.klasse], `${r.gat} draagt onbekende klasse ${r.klasse}`);
  });

  test('elke grond zegt iets concreets', () => {
    for (const r of V.regels) {
      assert.ok(r.grond && r.grond.length > 40, `${r.gat} draagt geen bruikbare grond`);
      assert.ok(!/^(nog niet|onvolledig|deels|open)\.?$/i.test(r.grond.trim()),
        `${r.gat} draagt een grond zonder inhoud`);
    }
  });

  test('elke regel draagt de acceptatiecriteria van zijn gat', () => {
    /* §5: ontdubbel zonder de oorspronkelijke acceptatiecriteria te verliezen.
       De requirements van het gat moeten dus in zijn regel staan — ook bij een
       gat dat als DUBBEL is weggeschreven. */
    const byId = new Map(REGISTER.gaten.map((g) => [g.id, g]));
    for (const r of V.regels) {
      const g = byId.get(r.gat);
      for (const req of g.requirements) {
        assert.ok(r.requirements.includes(req),
          `${r.gat} verliest requirement ${req} in de verantwoording`);
      }
      for (const o of g.onderdelen) {
        assert.ok(r.onderdelen.includes(o), `${r.gat} verliest onderdeel ${o}`);
      }
    }
  });
});

describe('het bewijs per klasse', () => {
  test('elke klasse die bewijs vraagt, draagt het', () => {
    assert.deepEqual(V.zonder_bewijs, [],
      'deze regels dragen geen commit, geen toets, geen dubbeldoel en geen sonde. Dan is hun klasse '
      + 'een bewering.');
  });

  test('elke genoemde commit is een voorouder van HEAD', () => {
    const metCommit = V.regels.filter((r) => r.commit);
    assert.ok(metCommit.length > 100, 'er zijn vrijwel geen commitverwijzingen; controleer de afleiding');
    for (const r of metCommit) {
      const uitslag = draaiSonde({ soort: 'COMMIT', sha: r.commit });
      assert.notEqual(uitslag, false,
        `${r.gat} verwijst naar commit ${r.commit} en die is geen voorouder van HEAD`);
    }
  });

  test('elk genoemd toetsbestand bestaat', () => {
    for (const r of V.regels.filter((x) => x.toets)) {
      assert.ok(existsSync(resolve(WORTEL, r.toets)),
        `${r.gat} verwijst naar toets ${r.toets} en die bestaat niet`);
    }
  });

  test('elke DUBBEL wijst naar een bestaand gat, en niet naar zichzelf', () => {
    assert.deepEqual(V.dubbel_zonder_doel, []);
    assert.deepEqual(V.dubbel_kring, []);
    for (const r of V.regels.filter((x) => x.klasse === 'DUBBEL')) {
      assert.notEqual(r.dubbel_met, r.gat, `${r.gat} is dubbel met zichzelf`);
    }
  });

  test('elk BELEGD noemt een pakket uit de lijst', () => {
    assert.deepEqual(V.onbekend_pakket, []);
    for (const r of V.regels.filter((x) => x.klasse === 'BELEGD_BIJ_ANDER_PAKKET')) {
      assert.ok(r.pakket, `${r.gat} is belegd zonder pakketnaam`);
      assert.notEqual(r.pakket, 'gaten-303',
        `${r.gat} is bij dit pakket zelf belegd; dan hoort hij ZELF_UITVOERBAAR_OPEN te zijn of gebouwd`);
    }
  });

  test('geen enkele blokkade rust op een §26-uitsluiting', () => {
    assert.deepEqual(V.blokkade_met_26_grond, [],
      '§26 sluit vijf gronden uit: een omvangrijke reparatie, een architectuurkeuze, een ontbrekende '
      + 'lokale implementatie, veel gewijzigde bestanden en een langdurige testsuite. Deze blokkades '
      + 'noemen er een.');
    assert.equal(UITSLUITINGEN_26.length, 5);
  });

  test('en die §26-controle vindt zo\'n grond werkelijk', () => {
    /* De spiegel. Zonder haar bewijst de regel hierboven alleen dat de
       patronen nooit aanslaan. */
    const nep = controleer([{
      gat: 'G-00000000', klasse: 'EXTERN_GEBLOKKEERD', grondsoort: 'DOSSIER',
      grond: 'dit is een architectuurkeuze en daarom niet te doen', sonde: null, sonde_uitslag: null,
    }]);
    assert.deepEqual(nep.blokkade_met_26_grond, ['G-00000000']);
  });
});

describe('de sondes · drietallig en werkelijk uitgevoerd', () => {
  test('er draaien er veel, en geen enkele spreekt zijn regel tegen', () => {
    assert.ok(V.sondes_gedraaid > 200, `slechts ${V.sondes_gedraaid} regels dragen een sonde`);
    assert.deepEqual(V.tegenstrijdig, [],
      'de sonde van deze regels zegt iets anders dan de regel zelf. Dat is een VEROUDERDE '
      + 'classificatie — meet na en pas de klasse aan, verlaag de sonde niet.');
  });

  test('de uitslagen tellen op, en NIET GEMETEN is een eigen bak', () => {
    assert.equal(
      V.sondes_waar + V.sondes_onwaar + V.sondes_niet_gemeten,
      V.sondes_gedraaid,
      'de drie uitkomsten tellen niet op tot het aantal sondes; dan verdwijnt er een in een vierde bak',
    );
    for (const r of V.regels) {
      assert.ok([true, false, null].includes(r.sonde_uitslag),
        `${r.gat} draagt sonde-uitslag ${JSON.stringify(r.sonde_uitslag)}; alleen true/false/null mogen`);
      if (!r.sonde) {
        assert.equal(r.sonde_uitslag, null, `${r.gat} heeft geen sonde en toch een uitslag`);
      }
    }
  });

  test('elk sondepad is een GEVOLGD bestand — anders breekt de sonde in een verse worktree', () => {
    /* ──────────── DE LES DIE DEZE REPOSITORY AL EEN KEER HEEFT BETAALD ──────
       Een toets die zijn OMGEVING vastpint in plaats van een koppeling, breekt
       in een verse worktree. `.sync/` is genegeerd, dus daar staat geen
       voorraad; vier toetsen van een eerdere ronde hebben daarop
       tegenstrijdige uitslagen gegeven.

       Een sonde die naar een GEGENEREERD bestand wijst, heeft hetzelfde
       gebrek: hier is hij waar, in een verse boom onwaar, en dan leest de
       verantwoording als verouderd terwijl er niets is veranderd. Daarom moet
       elk sondepad in git staan.

       DE UITZONDERING IS BESTAAT_NIET, en die is logisch: dat is precies de
       sonde die meet dat een bestand er NIET is. Zijn pad hoort dus ook niet
       gevolgd te zijn, en daar wordt hier op getoetst — niet overgeslagen. */
    const gevolgd = new Set(
      execFileSync('git', ['ls-files'], { cwd: WORTEL, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
        .split('\n').filter(Boolean),
    );
    assert.ok(gevolgd.size > 1000, `git ls-files gaf ${gevolgd.size} bestanden; de meting is niet gelukt`);

    const metPad = V.regels.filter((r) => r.sonde && r.sonde.pad);
    assert.ok(metPad.length > 40, 'er zijn vrijwel geen sondes met een pad; controleer de tabel');
    const ongevolgd = [];
    const tochGevolgd = [];
    for (const r of metPad) {
      const moetBestaan = r.sonde.soort !== 'BESTAAT_NIET';
      if (moetBestaan && !gevolgd.has(r.sonde.pad)) ongevolgd.push(`${r.gat} → ${r.sonde.pad}`);
      if (!moetBestaan && gevolgd.has(r.sonde.pad)) tochGevolgd.push(`${r.gat} → ${r.sonde.pad}`);
    }
    assert.deepEqual(ongevolgd, [],
      'deze sondes wijzen naar een bestand dat niet in git staat. In een verse worktree bestaat het '
      + 'niet, en dan leest de verantwoording als verouderd zonder dat er iets is veranderd.');
    assert.deepEqual(tochGevolgd, [],
      'deze BESTAAT_NIET-sonde wijst naar een bestand dat WEL in git staat; dan is het gat gedicht '
      + 'en hoort de regel te worden herzien.');
  });

  test('een sonde zonder bestand geeft onwaar, niet een uitzondering', () => {
    assert.equal(draaiSonde({ soort: 'CODE', pad: 'bestaat/echt/niet.mjs', patroon: 'x' }), false);
    assert.equal(draaiSonde({ soort: 'BESTAAT', pad: 'bestaat/echt/niet.mjs' }), false);
  });

  test('een onbekende sondesoort geeft NIET GEMETEN en geen onwaar', () => {
    /* Het verschil doet hier het werk: `false` zou een regel rood maken op een
       sonde die nooit heeft gemeten. */
    assert.equal(draaiSonde({ soort: 'BESTAAT_NIET_ALS_SOORT' }), null);
    assert.equal(draaiSonde(null), null);
  });

  test('CODE leest commentaar niet mee, en CODE_STRIKT ook geen tekenreeksen', () => {
    /* Regel 1 van deze repository: een poort die zijn eigen beschrijving leest,
       meet niets. Twaalf keer de oorzaak geweest.

       Het bewijsmateriaal is een ECHT geval uit de verantwoording zelf:
       `case 'herverwerk'` in de scheduler-CLI. Dat is gedrag, niet een naam in
       een beschrijving — dus moet CODE hem vinden en CODE_STRIKT niet, want die
       haalt de tekenreeks weg. Daarom staat de sonde van G-463a1770 op CODE. */
    const pad = 'scripts/sync/scheduler/cli.mjs';
    const b = readFileSync(resolve(WORTEL, pad), 'utf8');
    assert.ok(/case 'herverwerk'/.test(b), 'het bewijsmateriaal voor deze toets is weg');
    assert.ok(/case 'herverwerk'/.test(zonderCommentaar(b)));
    assert.ok(!/case 'herverwerk'/.test(zonderTekenreeksen(zonderCommentaar(b))));
    assert.equal(SONDESOORTEN.CODE({ pad, patroon: "case 'herverwerk'" }), true);
    assert.equal(SONDESOORTEN.CODE_STRIKT({ pad, patroon: "case 'herverwerk'" }), false);
    assert.equal(RONDE3_SET['G-463a1770'].sonde.soort, 'CODE',
      'de sonde van G-463a1770 staat niet op CODE; op CODE_STRIKT meet zij niets');
  });

  test('en CODE leest een naam in COMMENTAAR niet als code', () => {
    /* De andere helft van regel 1. `vrijgeven-r31` komt in bouw.mjs alleen in
       commentaar voor — als uitleg dat het script bewust buiten de keten
       staat — en de sonde van G-18c03096 rust op precies dat verschil. */
    const pad = 'scripts/seo/bouw.mjs';
    const b = readFileSync(resolve(WORTEL, pad), 'utf8');
    assert.ok(/vrijgeven-r31/.test(b), 'het bewijsmateriaal voor deze toets is weg');
    assert.ok(!/vrijgeven-r31/.test(zonderCommentaar(b)),
      'vrijgeven-r31 staat nu ook in de code van bouw.mjs; dan is het vrijgavescript in de keten '
      + 'getrokken en is G-18c03096 geen permanente uitkomst meer');
    assert.equal(SONDESOORTEN.AFWEZIG_IN_CODE({ pad, patroon: 'vrijgeven-r31' }), true);
  });

  test('AFWEZIG_IN_CODE is de spiegel van CODE', () => {
    const pad = 'docs/strategisch-dossier/verantwoording.mjs';
    assert.equal(SONDESOORTEN.CODE({ pad, patroon: 'SONDESOORTEN' }), true);
    assert.equal(SONDESOORTEN.AFWEZIG_IN_CODE({ pad, patroon: 'SONDESOORTEN' }), false);
    assert.equal(SONDESOORTEN.AFWEZIG_IN_CODE({ pad, patroon: 'ditStaatErNiet12345' }), true);
  });

  test('BESTAAT_NIET is de spiegel van BESTAAT, en zij is niet overbodig', () => {
    /* Een open gat van de vorm "deze module bestaat niet" heeft een sonde nodig
       die WAAR is zolang het gat er is. Met BESTAAT zou die regel altijd onwaar
       lezen en als tegenstrijdig worden gemeld — een poort die rood staat op een
       correcte stand. Gemeten: dat gebeurde bij G-1940069e. */
    assert.equal(SONDESOORTEN.BESTAAT({ pad: 'docs/strategisch-dossier/verantwoording.mjs' }), true);
    assert.equal(SONDESOORTEN.BESTAAT_NIET({ pad: 'docs/strategisch-dossier/verantwoording.mjs' }), false);
    assert.equal(SONDESOORTEN.BESTAAT_NIET({ pad: 'bestaat/echt/niet.mjs' }), true);
    assert.equal(RONDE3_SET['G-1940069e'].sonde.soort, 'BESTAAT_NIET');
  });

  test('AFWEZIG_IN_TEKST leest een document zoals het er staat', () => {
    /* Voor een .md of .json is "commentaar eruit" zinloos en soms schadelijk:
       `zonderCommentaar()` haalt een blokcommentaar weg, en in een document kan
       dat gewone tekst zijn. */
    const pad = 'docs/strategisch-dossier/gaten/README.md';
    assert.equal(SONDESOORTEN.AFWEZIG_IN_TEKST({ pad, patroon: 'gatenregister' }), false);
    assert.equal(SONDESOORTEN.AFWEZIG_IN_TEKST({ pad, patroon: 'ditStaatErNiet12345' }), true);
    assert.equal(SONDESOORTEN.AFWEZIG_IN_TEKST({ pad: 'bestaat/niet.md', patroon: 'x' }), false);
  });

  test('AFWEZIG_IN_ARTEFACTEN meet de UITGELEVERDE pagina\'s, in beide richtingen', () => {
    /* Hiermee is "de parameter bestaat maar wordt nergens gevuld" te meten. In
       de generator staat hij juist wél; de vraag is wat er in de 450 pagina's
       terechtkomt. Gemeten op 5 december: geen pagina draagt `campagne=` in een
       conversielink, en dus staat G-4ceabb9d nog open ondanks de
       parameterherstelling van ronde 3.

       De spiegel staat erbij: `data-conversie` STAAT in de pagina's, dus moet
       dezelfde sonde daar onwaar geven. Zonder die tweede meting bewijst de
       eerste alleen dat er niets wordt gelezen. */
    assert.equal(SONDESOORTEN.AFWEZIG_IN_ARTEFACTEN({ patroon: 'campagne=' }), true);
    assert.equal(SONDESOORTEN.AFWEZIG_IN_ARTEFACTEN({ patroon: 'data-conversie' }), false);
    assert.equal(RONDE3_SET['G-4ceabb9d'].sonde.soort, 'AFWEZIG_IN_ARTEFACTEN',
      'de sonde van G-4ceabb9d meet de generator in plaats van de uitgeleverde pagina\'s');
  });
});

describe('de controle vindt veroudering · op zelfgebouwde regels', () => {
  const basis = {
    gat: 'G-aaaaaaaa', klasse: 'AANTOONBAAR_OPGELOST', grondsoort: 'CODEMETING',
    grond: 'een grond die lang genoeg is om de inhoudelijke drempel te halen, met een echte reden erin',
    commit: 'HEAD', sonde: null, sonde_uitslag: null,
  };

  test('een regel die "opgelost" zegt terwijl de sonde nee zegt, valt op', () => {
    const uit = controleer([{ ...basis, sonde: { soort: 'BESTAAT', pad: 'x' }, sonde_uitslag: false }]);
    assert.equal(uit.tegenstrijdig.length, 1);
    assert.match(uit.tegenstrijdig[0], /G-aaaaaaaa \(AANTOONBAAR_OPGELOST\)/);
    assert.ok(verouderd(uit));
  });

  test('een OPEN regel waarvan het gebrek verdwenen is, valt óók op', () => {
    /* Dit is de richting die NET-01 en GEO-01 liet staan: het werk was gedaan
       en de classificatie zei van niet. */
    const uit = controleer([{
      ...basis, klasse: 'BELEGD_BIJ_ANDER_PAKKET', pakket: 'rapportkwaliteit', commit: null,
      sonde: { soort: 'AFWEZIG_IN_CODE', pad: 'x', patroon: 'y' }, sonde_uitslag: false,
    }]);
    assert.equal(uit.tegenstrijdig.length, 1);
    assert.ok(verouderd(uit));
  });

  test('en een NIET_VAN_TOEPASSING met een onwaar geworden sonde ook', () => {
    /* Deze drie liepen in de eerste versie stil door, omdat de controle alleen
       naar AANTOONBAAR_OPGELOST en de open klassen keek. */
    const uit = controleer([{
      ...basis, klasse: 'NIET_VAN_TOEPASSING', commit: null,
      sonde: { soort: 'BESTAAT', pad: 'x' }, sonde_uitslag: false,
    }]);
    assert.equal(uit.tegenstrijdig.length, 1);
  });

  test('NIET GEMETEN maakt geen enkele regel rood', () => {
    const uit = controleer([{ ...basis, sonde: { soort: 'ONBEKEND' }, sonde_uitslag: null }]);
    assert.deepEqual(uit.tegenstrijdig, []);
    assert.ok(!verouderd(uit), 'een niet-gemeten sonde maakt de verantwoording verouderd');
  });

  test('een klasse die bewijs vraagt en niets draagt, valt op', () => {
    const uit = controleer([{ ...basis, commit: null }]);
    assert.deepEqual(uit.zonder_bewijs, ['G-aaaaaaaa (AANTOONBAAR_OPGELOST)']);
  });

  test('een onbekend pakket valt op', () => {
    const uit = controleer([{
      ...basis, klasse: 'BELEGD_BIJ_ANDER_PAKKET', pakket: 'een-pakket-dat-niet-bestaat', commit: null,
    }]);
    assert.deepEqual(uit.onbekend_pakket, ['G-aaaaaaaa → een-pakket-dat-niet-bestaat']);
  });

  test('een DUBBEL naar een onbestaand gat valt op, en een kring ook', () => {
    const los = controleer([{ ...basis, klasse: 'DUBBEL', dubbel_met: 'G-99999999', commit: null }]);
    assert.deepEqual(los.dubbel_zonder_doel, ['G-aaaaaaaa → G-99999999']);

    const echt = REGISTER.gaten.slice(0, 2).map((g) => g.id);
    const kring = controleer([
      { ...basis, gat: echt[0], klasse: 'DUBBEL', dubbel_met: echt[1], commit: null },
      { ...basis, gat: echt[1], klasse: 'DUBBEL', dubbel_met: echt[0], commit: null },
    ]);
    assert.equal(kring.dubbel_kring.length, 2);
  });

  test('een schone regel maakt niets rood', () => {
    const uit = controleer([basis]);
    for (const k of FOUTLIJSTEN) assert.deepEqual(uit[k] ?? [], [], `${k} slaat aan op een schone regel`);
    assert.ok(!verouderd(uit));
  });

  test('de echte tabel is niet VEROUDERD — op de §11-lijsten na, en die zijn een uitkomst', () => {
    /* ─────────── WAAROM DEZE TOETS NIET MEER `!verouderd(V)` EIST ───────────
       Tot 5 december 2026 stond hier één assertie: de tabel mag niet verouderd
       zijn. Dat kon groen staan omdat 47 open gaten onder
       BELEGD_BIJ_ANDER_PAKKET waren geparkeerd, en §11 verbiedt juist die
       uitgang: *"Geen openstaande overdrachten tussen pakketten. Geen
       administratieve afsluiting."*

       De verantwoording is daarom nu ROOD, en dat moet zij zijn — §32: *"Geen
       algemene PASS wanneer zelfstandig oplosbare essentiële functionaliteit
       ontbreekt."* Een toets die dat wegpoetst, zou hetzelfde doen als de
       klasse die hij vervangt.

       WAT HIER WORDT GESCHEIDEN zijn twee soorten rood:

         VEROUDERING — een regel die niet meer klopt: een sonde die zijn eigen
                       regel tegenspreekt, een commit die geen voorouder is,
                       een verwijzing naar niets. Die lijsten MOETEN leeg zijn,
                       en zij worden hier stuk voor stuk nagelopen.
         OPENSTAAND   — werk dat gemeten niet is gedaan. Dat is geen
             WERK      veroudering maar de uitslag, en zij hoort niet
                       weggetoetst te worden.

       Zou iemand de §11-lijsten later leegmaken door de gaten te DICHTEN, dan
       blijft deze toets groen: hij eist niet dat zij gevuld zijn. */
    assert.ok(FOUTLIJSTEN.length >= 13, 'de lijst met verouderingscontroles is uitgedund');
    for (const k of FOUTLIJSTEN) {
      assert.deepEqual(V[k] ?? [], [],
        `${k} is niet leeg. Dat is een VEROUDERDE classificatie en geen openstaand werk: meet na `
        + 'en pas de klasse aan.');
    }
    assert.ok(!verouderd(V), 'de verantwoording is VEROUDERD');

    /* EN HET OPENSTAANDE WERK STAAT ER WEL, in zijn eigen lijst. Deze assertie
       eist NIET dat die lijst gevuld is — dicht iemand de 39 gaten, dan hoort
       dit groen te blijven. Wat zij eist is dat de twee signalen APART blijven:
       `openstaand_werk` mag nooit in `FOUTLIJSTEN` belanden, want dan hangt de
       exitcode van deze meting aan de stand van het werk en zegt rood niet meer
       wat er mis is. `oplevering.mjs` beschrijft die grens bij deze meting. */
    assert.ok(!FOUTLIJSTEN.includes('openstaand_werk'),
      'openstaand werk staat in FOUTLIJSTEN; dan blokkeert de oplevering op het aantal open gaten');
    assert.deepEqual(WERKLIJSTEN, ['openstaand_werk']);
    assert.equal(openstaandWerk(V), V.openstaand_werk.length > 0);
    assert.equal(V.openstaand_werk.length, V.per_eindstand_11.openstaand_werk);
  });
});

describe('de verantwoording loopt gelijk op met de registers', () => {
  const BOEK = boekhouding();

  test('de ronde-3-set bevat precies de clusters die ronde 3 openliet', () => {
    assert.equal(Object.keys(RONDE3_SET).length, BOEK.open_na_ronde2,
      `de tabel draagt ${Object.keys(RONDE3_SET).length} regels voor de ronde-3-set terwijl de `
      + `boekhouding er ${BOEK.open_na_ronde2} meet`);
    const hoofden = new Set(BOEK.indexen.ronde3.map((i) => CLUSTERS[i].leden[0]));
    for (const id of Object.keys(RONDE3_SET)) {
      assert.ok(hoofden.has(id), `${id} staat in de ronde-3-tabel en is geen hoofd uit die set`);
    }
  });

  test('de tabel voor de niet-zelfstandige clusters dekt alle 33', () => {
    assert.equal(Object.keys(NIET_ZELFSTANDIG).length, 33);
    const hoofden = new Set(CLUSTERS.filter((c) => !c.zelfstandig).map((c) => c.leden[0]));
    for (const id of Object.keys(NIET_ZELFSTANDIG)) {
      assert.ok(hoofden.has(id), `${id} staat in de §26-tabel en is geen niet-zelfstandig cluster`);
    }
    for (const id of hoofden) {
      assert.ok(NIET_ZELFSTANDIG[id], `${id} is niet-zelfstandig en staat niet in de §26-tabel`);
    }
  });

  test('het dossier telt 21 echte blokkades en deze tabel meer, met de afwijking benoemd', () => {
    /* `externe-blokkades.md` telt G-482ef1a1 in categorie C; §26 vraagt de
       GEMETEN blokkade en die is er. De afwijking hoort te staan, niet weg te
       vallen.

       ──────── DEZE TOETS PINDE 22 EN MEET NU DE RICHTING ────────────────────
       Hier stond `assert.equal(V.per_klasse.EXTERN_GEBLOKKEERD, 22)`. Op
       5 december 2026 werd dat 23: de §11-hercontrole wees G-f8e45687 aan als
       aantoonbaar extern — de lokale helft van die back-up is geleverd en
       getoetst, en wat overblijft is een externe bestemming met drie
       variabelen die niet gezet zijn. Een juiste reclassificatie maakte de
       toets rood, en dat is de vorm die deze repository acht keer heeft
       betaald.

       WAT HIJ WIL WETEN is dat deze tabel MEER blokkades telt dan categorie A
       van het dossier, en dat elke extra er met reden staat. Die eigenschap is
       waar bij 22, bij 23 en bij 25, en zij vuurt zodra de tabel ONDER de
       dossiertelling zakt — want dan is er een gemeten blokkade verdwenen. */
    const md = readFileSync(resolve(WORTEL, 'docs/strategisch-dossier/externe-blokkades.md'), 'utf8');
    assert.match(md, /echt extern geblokkeerd \| 21/, 'het dossier telt niet langer 21 in categorie A');
    assert.ok(V.per_klasse.EXTERN_GEBLOKKEERD > 21,
      `deze tabel telt ${V.per_klasse.EXTERN_GEBLOKKEERD} blokkades en het dossier er 21 in `
      + 'categorie A. Zakt deze telling tot op of onder die van het dossier, dan is een gemeten '
      + 'blokkade uit deze tabel verdwenen zonder dat er een reden bij staat.');
    assert.match(NIET_ZELFSTANDIG['G-482ef1a1'].grond, /telt dit cluster óók in categorie C/,
      'de afwijking van het dossier staat niet bij de regel die haar veroorzaakt');
  });

  test('elke ronde-commit uit de afleiding bestaat en is een voorouder', () => {
    for (const [ronde, c] of Object.entries(RONDECOMMITS)) {
      assert.match(c.sha, /^[0-9a-f]{8}$/, `ronde ${ronde} draagt geen leesbare sha`);
      assert.notEqual(draaiSonde({ soort: 'COMMIT', sha: c.sha }), false,
        `de integratiecommit van ronde ${ronde} (${c.sha}) is geen voorouder van HEAD`);
    }
  });

  test('twee terugmeldingen van ronde 3 bleken bij nameting ACHTERHAALD', () => {
    /* HET PUNT VAN DEZE HELE MODULE, in twee gevallen hard te maken.

       G-b6bdba8e ("geen opvolgpaneel in het beheerscherm") en G-1b74a6e4 ("de
       subsidieberekening is onbereikbaar") stonden in het ronde-3-register als
       open. Beide waren toen al gedicht: het paneel sinds 899440c4 (4 december
       09:48), het subsidieveld sinds fbb62bc5 (4 december 00:36) — en het
       register is om 10:26 geschreven. De terugmeldingen gaven een
       EIGENDOMSreden ("beheer/** staat in de verbodenlijst") en hadden de code
       niet gemeten.

       Deze toets houdt vast DAT die twee zijn omgezet, met hun commit erbij.
       Zonder hem zou een volgende ronde ze opnieuw als open werk lezen. */
    for (const [id, sha] of [['G-b6bdba8e', '899440c4'], ['G-1b74a6e4', 'fbb62bc5']]) {
      const r = V.regels.find((x) => x.gat === id);
      assert.ok(r, `${id} staat niet in de verantwoording`);
      assert.equal(r.klasse, 'AANTOONBAAR_OPGELOST',
        `${id} staat op ${r.klasse}; hij is in deze sessie op de code gemeten als gedicht`);
      assert.equal(r.commit, sha);
      assert.equal(r.grondsoort, 'CODEMETING');
      assert.equal(r.sonde_uitslag, true, `de sonde van ${id} bevestigt de reparatie niet`);
    }
  });

  test('de grondsoort scheidt een codemeting van de terugmeldketen', () => {
    const soorten = ['CODEMETING', 'TERUGMELDKETEN', 'REGISTER', 'DOSSIER'];
    for (const r of V.regels) {
      assert.ok(soorten.includes(r.grondsoort), `${r.gat} draagt onbekende grondsoort ${r.grondsoort}`);
    }
    /* De koptekst van de module noemt deze vier bij naam. Een vijfde soort die
       er stil bij komt, zou die uitleg onwaar maken. */
    const bron = readFileSync(resolve(WORTEL, 'docs/strategisch-dossier/verantwoording.mjs'), 'utf8');
    assert.match(bron, /VIER SOORTEN GROND/);
    for (const s of soorten) {
      assert.ok(V.per_grondsoort[s] > 0, `de grondsoort ${s} wordt door geen enkele regel gebruikt`);
      assert.ok(new RegExp(`${s}\\s+—`).test(bron), `${s} staat niet in de uitleg van de koptekst`);
    }
    assert.equal(Object.keys(V.per_grondsoort).length, soorten.length,
      'er is een grondsoort bijgekomen die de koptekst niet noemt');
    assert.ok(V.per_grondsoort.CODEMETING >= 20,
      `slechts ${V.per_grondsoort.CODEMETING} gronden zijn in deze sessie op code gemeten`);
    assert.ok(V.per_grondsoort.CODEMETING < V.verantwoord,
      'elke grond zou in deze sessie zijn nagemeten; dat is niet in één sessie te doen en de '
      + 'bewering zou het onderscheid zinloos maken');
    assert.ok(V.per_grondsoort.TERUGMELDKETEN > 0,
      'er is geen enkele grond uit de terugmeldketen meer; controleer de afleiding');
  });

  test('het ene geval dat bij geen pakket viel, is GEBOUWD en dat is te zien', () => {
    /* ──────── DEZE TOETS PINDE EEN NUL, EN ZIJ WERD ROOD OP §11 ─────────────
       Hier stond `assert.equal(V.per_klasse.ZELF_UITVOERBAAR_OPEN, 0)`, met
       als gedachte: deze klasse is leeg want het ene geval dat bij geen pakket
       viel, is gebouwd. Die nul was echter niet de uitkomst van een meting maar
       van een AFVOERPUT — 47 open gaten stonden onder BELEGD_BIJ_ANDER_PAKKET,
       en §11 zegt dat dat geen eindstatus is. Zodra die uitgang dichtgaat,
       staan er 39 regels in deze klasse en was de assertie rood op precies de
       reparatie die §11 vraagt.

       WAT HIJ WIL WETEN is onveranderd en staat hieronder: G-88b54e9d viel bij
       geen enkel pakket, is in de vorige ronde gebouwd, en draagt een
       BESTAANDE toets plus de poort die het gat dicht. Dat is een eigenschap
       van één regel en van geen enkele telling. */
    const r = V.regels.find((x) => x.gat === 'G-88b54e9d');
    assert.ok(r, 'G-88b54e9d staat niet in de verantwoording');
    assert.equal(r.klasse, 'AANTOONBAAR_OPGELOST');
    assert.ok(r.toets && existsSync(resolve(WORTEL, r.toets)),
      'G-88b54e9d claimt opgelost te zijn zonder een bestaande toets');
    assert.ok(existsSync(resolve(WORTEL, 'docs/strategisch-dossier/gradatiepoort.mjs')),
      'de poort die dat gat dicht, bestaat niet');
  });
});

describe('§11 · BELEGD is geen eindstand meer', () => {
  test('de zesde klasse bestaat nog en is géén eindstand van §11', () => {
    /* De klasse BLIJFT, en dat is met opzet: zij staat in de uitleg van drie
       andere modules en in het eindrapport van de vorige oplevering. Weghalen
       zou die geschiedenis onleesbaar maken. Wat verandert is haar STATUS. */
    assert.ok(KLASSEN.BELEGD_BIJ_ANDER_PAKKET, 'de zesde klasse is weg');
    assert.equal(KLASSEN.BELEGD_BIJ_ANDER_PAKKET.eindstand_11, false);
    assert.equal(KLASSEN.ZELF_UITVOERBAAR_OPEN.eindstand_11, false,
      'een gat dat openstaat en zelfstandig uitvoerbaar is, is geen afsluiting');
    for (const k of Object.keys(EINDSTANDEN_11)) {
      assert.equal(KLASSEN[k].eindstand_11, true, `${k} is een eindstand van §11 en staat niet zo`);
    }
    assert.equal(Object.keys(EINDSTANDEN_11).length, 4, '§11 noemt precies vier eindstanden');
  });

  test('geen enkele regel staat nog op BELEGD', () => {
    const belegd = V.regels.filter((r) => r.klasse === 'BELEGD_BIJ_ANDER_PAKKET');
    assert.deepEqual(belegd.map((r) => r.gat), [],
      '§11: "De status BELEGD_BIJ_ANDER_PAKKET is geen definitieve eindstatus." Deze regels dragen '
      + 'haar nog, en daarmee is er een openstaande overdracht tussen pakketten.');
  });

  test('alle 47 overgedragen gaten zijn verantwoord, en niemand anders is binnengeslopen', () => {
    assert.equal(BELEGD_BIJ_OPLEVERING.length, 47,
      'de overdracht van de vorige oplevering telde 47 gaten');
    assert.equal(new Set(BELEGD_BIJ_OPLEVERING).size, 47, 'een gat staat twee keer op de overdracht');
    assert.deepEqual(V.niet_gereconcilieerd, []);
    assert.deepEqual(V.buiten_de_overdracht, []);
    /* Elk van de 47 draagt nu een eindstand van §11 óf staat als openstaand
       werk in de ene lijst die daarvoor is. Een derde mogelijkheid is er niet,
       en dat is wat deze assertie uitsluit. */
    for (const gat of BELEGD_BIJ_OPLEVERING) {
      const r = V.regels.find((x) => x.gat === gat);
      assert.ok(r, `${gat} stond op de overdracht en is niet verantwoord`);
      const afgesloten = KLASSEN[r.klasse].eindstand_11;
      const alsOpenstaand = [...V.openstaand_werk, ...V.belegd_is_geen_eindstand]
        .some((m) => m.startsWith(gat));
      assert.ok(afgesloten !== alsOpenstaand,
        `${gat} is noch op een eindstand van §11 afgesloten, noch als openstaand werk gemeld`);
    }
  });

  test('elk gat dat van klasse veranderde, gaat naar een eindstand die §11 toestaat', () => {
    for (const [gat, r] of Object.entries(HERCLASSIFICATIE)) {
      assert.ok(isEindstand(r.klasse),
        `${gat} is geherclassificeerd naar ${r.klasse} en dat is geen eindstand van §11`);
      assert.ok(r.grond && r.grond.length > 80, `${gat} draagt geen uitgeschreven grond`);
      assert.ok(r.sonde, `${gat} is geherclassificeerd zonder sonde; dan is het een bewering`);
      const rij = V.regels.find((x) => x.gat === gat);
      assert.equal(rij.klasse, r.klasse, `${gat} komt niet met zijn herclassificatie uit de afleiding`);
      assert.equal(rij.sonde_uitslag, true,
        `de sonde van ${gat} bevestigt zijn nieuwe klasse niet`);
      /* §11 eist DUBBEL met verwijzing en NIET_VAN_TOEPASSING met onderbouwing. */
      if (r.klasse === 'DUBBEL') {
        assert.ok(REGISTER.gaten.some((g) => g.id === r.dubbel_met),
          `${gat} is dubbel zonder verwijzing naar een bestaand gat`);
      }
    }
  });

  test('en de drie die geen sonde hadden, hebben er nu een die werkelijk meet', () => {
    /* Een regel zonder sonde is een classificatie in proza — precies wat de
       koptekst van deze module verbiedt. Vijf van de 47 hadden er geen; twee
       daarvan bleken bij meting gedicht, en de drie andere krijgen er hier een. */
    /* ══════════ DE DERDE EIS GOLD MAAR ZOLANG HET GAT OPEN STOND ════════════
       Hier stond onvoorwaardelijk `rij.grond.includes(r.bijstelling)`: de
       bijstellingstekst uit SONDE_ERBIJ moest woordelijk in de grond van het
       gat staan. Dat is juist zolang het gat nog OPEN is — de bijstelling is
       dan de meting die er bij hoort.

       OP 6 DECEMBER 2026 WERD G-fe1d023f GEDICHT en opnieuw geclassificeerd
       naar AANTOONBAAR_OPGELOST, met een eigen gemeten grond. Toen eiste deze
       assertie dat de OUDE bijstelling er nog in stond — en dat is verouderd
       proza eisen van een regel die net is bijgewerkt. Zij werd rood op de
       reparatie die zij moest bewaken.

       DE EIS IS NU VOORWAARDELIJK EN DAARMEE SCHERPER: zolang het gat open
       staat, hoort de bijstelling in zijn grond; is het gedicht, dan hoort er
       een grond te staan die de MEETDATUM van dat dichten draagt. In beide
       gevallen moet de regel zeggen waarop zij rust. Wat niet mag is een
       gedicht gat met een grond die niets meet. */
    for (const [gat, r] of Object.entries(SONDE_ERBIJ)) {
      const rij = V.regels.find((x) => x.gat === gat);
      assert.ok(rij, `${gat} staat niet in de verantwoording`);
      assert.ok(rij.sonde, `${gat} draagt nog geen sonde`);
      assert.equal(rij.sonde_uitslag, true,
        `de nieuwe sonde van ${gat} meet zijn gebrek niet; dan is de regel verouderd`);
      assert.ok(r.bijstelling && r.bijstelling.length > 60,
        `${gat} krijgt een sonde zonder dat er staat wat er is gemeten`);

      if (rij.klasse === 'ZELF_UITVOERBAAR_OPEN') {
        assert.ok(rij.grond.includes(r.bijstelling),
          `${gat} staat nog OPEN en zijn grond draagt de bijstelling niet; dan is niet te zien `
          + 'waarop de sonde rust');
      } else {
        /* Gedicht of anders geclassificeerd: de bijstelling vervalt, maar de
           grond moet wél een datum dragen waarop dat is gemeten. */
        assert.match(rij.grond, /\b\d{1,2} \w+ 20\d\d\b|\b20\d\d-\d\d-\d\d\b/,
          `${gat} staat op ${rij.klasse} en zijn grond noemt geen meetdatum. Dan is de bijstelling `
          + 'vervallen zonder dat er iets in de plaats is gekomen.');
      }
    }
  });

  test('de §11-poort VINDT een BELEGD werkelijk, op een zelfgebouwde regel', () => {
    /* ─────────────── DE SPIEGEL, EN ZONDER HAAR MEET DIT NIETS ──────────────
       De drie asserties hierboven zeggen dat de echte tabel geen BELEGD meer
       draagt. Dat zou ook groen staan als de controle helemaal niets deed.
       Hier wordt hij op een regel gedraaid waarin het defect één keer
       voorkomt. */
    const nep = controleer([{
      gat: 'G-00000000', klasse: 'BELEGD_BIJ_ANDER_PAKKET', pakket: 'rapportkwaliteit',
      voormalig_pakket: null, grondsoort: 'CODEMETING',
      grond: 'een grond die lang genoeg is om de inhoudelijke drempel van deze module te halen',
      sonde: null, sonde_uitslag: null,
    }]);
    assert.deepEqual(nep.belegd_is_geen_eindstand, ['G-00000000 → rapportkwaliteit']);
    assert.ok(verouderd(nep), 'een openstaande overdracht maakt de verantwoording niet rood');
    assert.deepEqual(nep.openstaand_werk, [],
      'een BELEGD telt ook als openstaand werk; dan staat hij in twee emmers en is niet te zien '
      + 'welke van de twee is opgelost als er een leegloopt');

    /* ZELF_UITVOERBAAR_OPEN komt in de ANDERE lijst, met het voormalige pakket
       erbij zodat de herkomst niet wegvalt — en hij maakt de verantwoording
       NIET verouderd. Dat is de kern van de scheiding: de classificatie klopt,
       het werk is alleen niet gedaan. */
    const open = controleer([{
      gat: 'G-00000000', klasse: 'ZELF_UITVOERBAAR_OPEN', voormalig_pakket: 'authority',
      grondsoort: 'CODEMETING',
      grond: 'een grond die lang genoeg is om de inhoudelijke drempel van deze module te halen',
      sonde: null, sonde_uitslag: null,
    }]);
    assert.deepEqual(open.openstaand_werk, ['G-00000000 (ZELF_UITVOERBAAR_OPEN) — lag bij authority']);
    assert.deepEqual(open.belegd_is_geen_eindstand, []);
    assert.ok(!verouderd(open),
      'openstaand werk maakt de verantwoording VEROUDERD; dan blokkeert de oplevering op de stand '
      + 'van het werk in plaats van op een verouderde classificatie');
    assert.ok(openstaandWerk(open), 'openstaand werk wordt niet als zodanig gemeld');

    /* En een regel op een eindstand van §11 maakt géén van beide lijsten rood;
       zonder deze tegenproef zou de controle op alles aanslaan. */
    const schoon = controleer([{
      gat: 'G-00000000', klasse: 'NIET_VAN_TOEPASSING', grondsoort: 'DOSSIER',
      grond: 'een grond die lang genoeg is om de inhoudelijke drempel van deze module te halen',
      sonde: { soort: 'BESTAAT', pad: 'docs/strategisch-dossier/verantwoording.mjs' },
      sonde_uitslag: true,
    }]);
    assert.deepEqual(schoon.belegd_is_geen_eindstand, []);
    assert.deepEqual(schoon.openstaand_werk, []);
    assert.ok(!openstaandWerk(schoon));
  });

  test('de sleutelsonde van §11 meet AANWEZIGHEID, drietallig, en drukt geen waarde af', () => {
    /* §11 vraagt de externe gaten te meten tegen `process.env`; §18 verbiedt
       het tonen van een secret. Deze sonde doet het eerste zonder het tweede. */
    const naam = 'TOETS_SLEUTEL_DIE_NERGENS_STAAT';
    assert.equal(draaiSonde({ soort: 'SLEUTEL_ONTBREEKT', variabelen: [naam], omgeving: {} }), true);
    assert.equal(
      draaiSonde({ soort: 'SLEUTEL_ONTBREEKT', variabelen: [naam], omgeving: { [naam]: 'x' } }),
      false,
      'een sleutel die in de omgeving staat, heft de blokkade op — dat is §6',
    );
    /* Een LEGE waarde geeft geen toegang. */
    assert.equal(
      draaiSonde({ soort: 'SLEUTEL_ONTBREEKT', variabelen: [naam], omgeving: { [naam]: '' } }),
      true,
    );
    /* En een blokkade zonder sleutel is NIET GEMETEN en geen "ontbreekt". */
    assert.equal(draaiSonde({ soort: 'SLEUTEL_ONTBREEKT', variabelen: [] }), null);

    /* De uitkomst draagt de waarde niet. Dat is hier te toetsen omdat de sonde
       niets anders teruggeeft dan een booleaanse stand. */
    const uit = draaiSonde({
      soort: 'SLEUTEL_ONTBREEKT', variabelen: [naam], omgeving: { [naam]: 'geheim-abc123' },
    });
    assert.equal(typeof uit, 'boolean');
    assert.ok(!String(uit).includes('geheim'));
  });

  test('de hercontrole dekt alle 22 van §11 — ook de twee die zijn weggevallen', () => {
    /* ══════════ EEN GEPIND GETAL DAT EEN FEIT OVER DE OPLEVERING IS ════════
       Hier stond `assert.equal(u.extern_hercontroleerd, 22)`. Dat getal is een
       feit over §11 van de oplevering en blijft waar; wat NIET waar blijft, is
       dat alle 22 vandaag nog extern geblokkeerd zijn.

       Op 7 december 2026 zijn er twee weggevallen omdat hun toegang bij de
       productieactivering is geconfigureerd EN de keten in productie is
       gedraaid: G-af4edfb2 en G-482ef1a1. De reconciliatie meldde dat zelf met
       `toegang_bestaat_al` — "een blokkade die bij meting is VERVALLEN hoort
       niet stil extern te blijven heten" — dus zijn zij naar HERCLASSIFICATIE
       verhuisd, met hun grond en met een sonde op de gecommitte inventaris.

       DE SOM BLIJFT 22 EN DAAROM TOETST DEZE REGEL DE SOM. Zo blijft het feit
       over §11 overeind en mag de verzameling krimpen wanneer een blokkade
       werkelijk vervalt — maar niet stil: een gat dat uit de hercontrole
       verdwijnt zonder in HERCLASSIFICATIE op te duiken, laat de som dalen en
       maakt deze toets rood. */
    const u = reconcilieer({ omgeving: {} });
    const verhuisd = ['G-af4edfb2', 'G-482ef1a1'];
    for (const g of verhuisd) {
      assert.ok(Object.hasOwn(HERCLASSIFICATIE, g),
        `${g} is uit de externe hercontrole gehaald zonder in HERCLASSIFICATIE op te duiken`);
      assert.equal(HERCLASSIFICATIE[g].klasse, 'AANTOONBAAR_OPGELOST');
    }
    assert.equal(u.extern_hercontroleerd + verhuisd.length, 22,
      '§11 noemt 22 extern geblokkeerde gaten; de hercontrole plus de verhuisde moeten dat getal '
      + 'nog steeds opleveren');
    assert.deepEqual(u.soortdrift, [],
      'een blokkade van een soort die de omgeving niet meet, draagt toch variabelen — of omgekeerd');
    assert.deepEqual(u.onbekend_gat, [], 'een gat-id bestaat niet in het register');
    /* Met een LEGE omgeving staan alle sleutelblokkades; dat is de tegenproef
       dat de meting werkelijk naar de omgeving kijkt. */
    assert.ok(u.per_stand.BLOKKADE_STAAT > 0);
    assert.deepEqual(u.toegang_bestaat_al, []);

    /* En met de sleutels WEL gezet, valt de blokkade van de vijf gewone
       sleutelgaten om — terwijl de omgekeerde regel (CRM_MODUS mag niet gezet
       zijn) dan juist een OVERTREDING meldt. Zonder deze helft bewijst de
       bovenstaande meting alleen dat er niets wordt gelezen. */
    const alles = new Proxy({}, { get: () => 'gezet', has: () => true });
    const v2 = reconcilieer({ omgeving: alles });
    assert.ok(v2.toegang_bestaat_al.length > 0,
      'met alle sleutels gezet valt geen enkele blokkade om; dan leest de sonde de omgeving niet');
    /* ══════════ HET OMGEKEERDE MECHANISME, GETOETST OP ZICHZELF ════════════
       Hier stond `assert.ok(v2.overtreding.length > 0)` met de grond "CRM_MODUS
       gezet hoort als OVERTREDING te lezen". Die regel toetste het MECHANISME
       via de enige registerpost die het gebruikte, G-482ef1a1 — en toen die
       post op 7 december 2026 terecht naar HERCLASSIFICATIE verhuisde, was het
       mechanisme ongetoetst zonder dat iets rood werd. Dat is dezelfde vorm als
       een sonde die zijn eigen vindplaats pint.

       De omgekeerde meting wordt daarom nu met een EIGEN post getoetst, los van
       welk gat hem vandaag gebruikt. Zij blijft bestaan in de code, en als er
       morgen weer een post is die hem nodig heeft, werkt hij. */
    const proef = reconcilieer({
      omgeving: { PROEF_MAG_NIET: 'gezet' },
      hercontrole: {
        'G-proef-omgekeerd': {
          soort: 'SLEUTEL', variabelen: ['PROEF_MAG_NIET'], omgekeerd: true,
          alternatief: 'proefpost: deze variabele MAG niet gezet zijn',
        },
      },
    });
    assert.ok(proef.overtreding.length > 0,
      'een omgekeerde post met zijn variabele GEZET leest niet als OVERTREDING; dan is het '
      + 'omgekeerde mechanisme stil buiten werking');
    assert.deepEqual(proef.toegang_bestaat_al, [],
      'een omgekeerde post leest als opgeheven blokkade in plaats van als overtreding');

    /* En de andere kant: NIET gezet is bij een omgekeerde post geen overtreding. */
    const proef2 = reconcilieer({
      omgeving: {},
      hercontrole: {
        'G-proef-omgekeerd': {
          soort: 'SLEUTEL', variabelen: ['PROEF_MAG_NIET'], omgekeerd: true,
          alternatief: 'proefpost: deze variabele MAG niet gezet zijn',
        },
      },
    });
    assert.deepEqual(proef2.overtreding, [],
      'een omgekeerde post zonder zijn variabele meldt een overtreding; dan meet hij niets');
  });
});

describe('de dekking, en de andere kant op', () => {
  test('geen gat verwijst naar een requirement buiten de matrix', () => {
    assert.deepEqual(V.gat_buiten_de_matrix, [],
      'een gat noemt een requirement dat niet in de centrale matrix staat; dan hangt het buiten de scope');
  });

  /* DE NAAM VAN DEZE TOETS DROEG "54 van de 63", en die twee getallen staan er
     niet meer: de asserties zelf pinnen geen aantal en de matrix groeit. Op 5
     december 2026 kwamen er drie requirements bij en was de naam onjuist
     terwijl de toets groen stond — een naam die liegt is erger dan geen naam. */
  test('met gat en zonder gat tellen op tot het aantal requirements, en beide zijn niet leeg', () => {
    assert.equal(V.requirements, REQUIREMENTS.length);
    assert.equal(V.requirements_met_gat + V.requirements_zonder_gat.length, V.requirements,
      'met gat en zonder gat tellen niet op tot het aantal requirements');
    assert.ok(V.requirements_zonder_gat.length > 0,
      'elk requirement draagt nu een gat; dan meet deze controle niets meer');
  });

  test('elk OPEN requirement zonder gat draagt een reden waar zijn diepte dan staat', () => {
    /* Dit is de omgekeerde richting van scopedekking.md, en zij klopte niet.
       Dat document zegt dat elk gat aan een requirement hangt — waar — maar
       niet dat elk OPEN requirement een gat heeft. ACC-06 had er geen, en
       zonder reden zou "303 gaten" als de volledige diepte lezen terwijl er een
       requirement buiten valt.

       ───────── DEZE TOETS PINDE EEN AANTAL EN MEET NU DE EIGENSCHAP ─────────
       Hij eiste `open_zonder_gat.length >= 1` en droeg in zijn eigen melding de
       instructie wat er moest gebeuren zodra dat nul werd: *"dan is deze
       controle leeg en hoort de redentabel mee te bewegen"*. Op 5 december 2026
       is dat gebeurd — ACC-06 ging naar LOKAAL_OPERATIONEEL — en toen was de
       toets rood op precies de reparatie die hij moest bewaken. Dat is de vorm
       die deze repository die dag vier keer heeft gezien.

       WAT HIJ WIL WETEN is dat de twee kanten GELIJK OPLOPEN: zoveel open
       requirements zonder gat, zoveel redenen. Die eigenschap is waar bij één,
       bij vijf en bij nul, en zij vuurt zodra er een reden ontbreekt of een
       reden blijft staan voor iets wat niet meer open is. */
    assert.deepEqual(V.open_zonder_gat_en_zonder_reden, [],
      'dit requirement staat op GEDEELTELIJK en draagt geen enkel gat in het register, zonder dat er '
      + 'staat waar zijn diepte dan wél staat');
    assert.equal(
      Object.keys(REQUIREMENT_ZONDER_GAT).length, V.open_zonder_gat.length,
      `de redentabel draagt ${Object.keys(REQUIREMENT_ZONDER_GAT).length} regels terwijl er `
      + `${V.open_zonder_gat.length} open requirements zonder gat zijn; die twee horen gelijk op te `
      + 'lopen. Is de tabel leeg omdat er geen open requirement zonder gat meer is, dan hoort de '
      + 'vervallen reden in VERVALLEN_ZONDER_GAT te staan en niet verdwenen te zijn.',
    );
  });

  test('een reden bij een requirement dat NIET meer open is, valt op', () => {
    /* Dezelfde veroudering als bij de classificaties: een reden voor een
       gedicht gat laat de lezer werk zien dat niet bestaat. */
    assert.deepEqual(V.verouderde_reden, [],
      'deze requirements dragen een reden en staan niet meer op GEDEELTELIJK; haal de reden weg');
    for (const [id, grond] of Object.entries(REQUIREMENT_ZONDER_GAT)) {
      assert.ok(grond && grond.length > 40, `${id} draagt een reden zonder inhoud`);
      const r = REQUIREMENTS.find((x) => x.id === id);
      assert.ok(r, `${id} staat in de redentabel en niet in de matrix`);
    }
    assert.deepEqual(V.reden_zonder_grond, []);
  });

  test('en een VERVALLEN reden is niet stil weg: hij noemt nog zijn registers', () => {
    /* De NET-01-behandeling: een reden die vervalt wordt vervallen VERKLAARD en
       niet verwijderd, zodat te zien blijft DAT hij er was. En een reden die
       naar een ander register verwijst, is alleen een reden als dat register er
       is — ook als historie. */
    assert.ok(Object.keys(VERVALLEN_ZONDER_GAT).length >= 1,
      'er is geen enkele vervallen reden meer; dan is niet meer te zien dat de tabel ooit gevuld was');
    for (const [id, grond] of Object.entries(VERVALLEN_ZONDER_GAT)) {
      assert.match(grond, /VERVALLEN op \d{1,2} \w+ \d{4}/,
        `${id} is vervallen verklaard zonder dag`);
      const r = REQUIREMENTS.find((x) => x.id === id);
      assert.ok(r, `${id} is vervallen verklaard en staat niet in de matrix`);
      assert.notEqual(r.status, 'GEDEELTELIJK',
        `${id} is vervallen verklaard en staat nog op GEDEELTELIJK; dan hoort zijn reden te LEVEN`);
      assert.ok(!REQUIREMENT_ZONDER_GAT[id],
        `${id} staat in beide tabellen; dan is niet te zien welke de levende is`);
      /* Elk pad dat de grond noemt, bestaat. */
      for (const m of grond.matchAll(/[\w./-]+\.(?:mjs|md|json)/g)) {
        if (!m[0].includes('/')) continue;
        assert.ok(existsSync(resolve(WORTEL, m[0])), `${id} noemt ${m[0]} en dat bestaat niet`);
      }
    }
  });
});

describe('de verantwoording verandert niets', () => {
  test('er staat geen schrijfactie en geen statuswijziging in de module', () => {
    /* Dezelfde grens als bij `gedeeltelijk.mjs`: deze module classificeert en
       verhoogt geen status. De controle leest de CODE — commentaar en
       tekenreeksen eruit — want de woorden `writeFileSync` en `STATUS.` komen
       in de uitleg hierboven wél voor. */
    const bron = readFileSync(resolve(WORTEL, 'docs/strategisch-dossier/verantwoording.mjs'), 'utf8');
    const code = zonderTekenreeksen(zonderCommentaar(bron));
    for (const verboden of ['writeFileSync(', 'appendFileSync(', 'rmSync(', 'STATUS.']) {
      assert.ok(!code.includes(verboden),
        `verantwoording.mjs gebruikt ${verboden}; deze module classificeert en verandert niets`);
    }
  });

  test('en die controle ziet een ECHTE schrijfactie wel', () => {
    const nep = "const g = 'nul writeFileSync';\nwriteFileSync(pad, inhoud);\n";
    const code = zonderTekenreeksen(zonderCommentaar(nep));
    assert.ok(!code.includes("'nul writeFileSync'"));
    assert.ok(code.includes('writeFileSync('));
  });

  test('geen regel noemt een publiek wortelbestand bij naam', () => {
    /* ─────────── GEMETEN DEFECT, EN HET WAS VAN MIJ ────────────────────────
       `publiekZonderVerwijzing()` in scripts/qa/statisch.mjs sluit een publiek
       .js-bestand in de wortel uit zodra ENIG script zijn naam noemt. Deze
       module is een script. Een sonde van G-384d9d78 noemde de
       navigatiebundel bij naam, en daarmee ging die controle van vijf naar
       VIER bevindingen — een echte dode vracht in de webroot verdween stil uit
       de uitslag. `scripts/qa/test/statisch.test.mjs` ving het.

       Deze toets houdt dat tegen voor elke volgende regel. Hij leest de
       wortel, dus hij beweegt mee met wat daar werkelijk staat in plaats van
       een lijst namen vast te pinnen. */
    const wortelJs = readdirSync(WORTEL, { withFileTypes: true })
      .filter((i) => i.isFile() && i.name.endsWith('.js'))
      .map((i) => i.name);
    assert.ok(wortelJs.length > 0, 'er staat geen enkel .js-bestand in de wortel; dan meet dit niets');
    const bron = readFileSync(resolve(WORTEL, 'docs/strategisch-dossier/verantwoording.mjs'), 'utf8');
    const genoemd = wortelJs.filter((n) => bron.includes(n));
    assert.deepEqual(genoemd, [],
      'deze module noemt een publiek wortelbestand bij naam. Daardoor ziet publiekZonderVerwijzing() '
      + 'het als "ergens genoemd" en verdwijnt het uit zijn bevindingen. Kies een ander meetpunt.');
  });
});
