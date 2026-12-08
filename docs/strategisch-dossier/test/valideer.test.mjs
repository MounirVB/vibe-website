/* ============================================================================
   POORT — DE STRUCTURELE VALIDATIE VAN DE EISENMATRIX WEIGERT ECHT (§6)
   ----------------------------------------------------------------------------
   §6 van de Final Acceptance Order vraagt letterlijk:

     "Gebruik een parser of validatiemechanisme dat dubbele sleutels expliciet
      weigert. Een parser waarbij de laatste sleutel stilzwijgend wint, is niet
      voldoende. Voeg negatieve tests toe met dubbele statusvelden en andere
      dubbele sleutels. De validatie moet falen voordat de inhoudelijke matrix
      wordt verwerkt."

   Dit bestand is die negatieve testverzameling. Elke toets voert een DEFECTE
   matrix in en eist dat de validatie hem AFWIJST. Een validator die alleen op
   de echte, gezonde matrix wordt gedraaid, bewijst niets: hij kan ook een
   functie zijn die altijd `ok: true` teruggeeft.

   DIE FOUT IS IN DIT PROJECT AL EEN KEER GEMAAKT. De detectieproef van de
   secretaudit kon niet worden weerlegd: de enige haak erop las `d.ok`, en een
   mutatie die `ok: true` vastzette bleef groen. Sindsdien geldt hier: een
   poort moet aantoonbaar ROOD worden wanneer het defect wordt ingevoerd.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  valideerMatrix, eisGeldigeMatrix, scanObjectsleutels, grensVanArray, VELDEISEN, BRONPAD,
} from '../valideer.mjs';
import { REQUIREMENTS, STATUS, PRIORITEIT } from '../requirements.mjs';

/** Een geldig requirementblok om defecten in te planten. */
const GOED = () => ({
  id: 'PROEF-01',
  herkomst: 'toets',
  prioriteit: PRIORITEIT.P0,
  beschrijving: 'een proefrequirement',
  acceptatie: 'niets',
  implementatie: ['docs/strategisch-dossier/valideer.mjs'],
  test: ['docs/strategisch-dossier/test/valideer.test.mjs'],
  review: null,
  afhankelijk: [],
  status: STATUS.LOKAAL_OPERATIONEEL,
  bewijs: 'dit bewijsveld is lang genoeg om een meting te kunnen beschrijven en bestaat alleen voor deze toets',
});

/** Een minimale bron met één array, om de SCANNER te voeden. */
const bronMet = (blokken) => `export const REQUIREMENTS = [\n${blokken}\n];\n`;

/* ========================================================================== */
describe('de echte matrix is structureel geldig', () => {
  test('valideerMatrix() geeft PASS op de huidige bron', () => {
    const uit = valideerMatrix({ requirements: REQUIREMENTS, statussen: STATUS, prioriteiten: PRIORITEIT });
    assert.equal(
      uit.ok, true,
      `de eisenmatrix is structureel ongeldig:\n${uit.fouten.map((f) => `  ${f.soort} ${f.waar}: ${f.waarom}`).join('\n')}`,
    );
    assert.equal(uit.gemeten.dubbele_sleutels, 0);
    assert.equal(uit.gemeten.requirements, REQUIREMENTS.length);
  });

  test('de scanner ziet precies zoveel objecten als er requirements zijn', () => {
    /* Dit is de haak die zegt dat de scanner de JUISTE dingen telt. Zou hij
       ook geneste objecten of modulecode meetellen, dan staat hier een ander
       getal en is elke uitspraak van de scanner verdacht. */
    const uit = valideerMatrix({ requirements: REQUIREMENTS, statussen: STATUS, prioriteiten: PRIORITEIT });
    assert.equal(uit.gemeten.objecten, REQUIREMENTS.length,
      'de scanner telt een ander aantal objecten dan er requirements zijn. Telt hij te veel, dan\n'
      + 'leest hij modulecode of geneste objecten mee; telt hij te weinig, dan slaat hij blokken over\n'
      + 'en kan hij een dubbele sleutel missen.');
  });
});

/* ========================================================================== */
describe('NEGATIEF — een dubbel statusveld wordt geweigerd', () => {
  test('twee `status:`-sleutels in één blok', () => {
    /* Exact het defect van 3 december 2026, in zijn oorspronkelijke vorm. */
    const bron = bronMet(`  {
    id: 'X-01', herkomst: 'a', prioriteit: 'P0', beschrijving: 'b', acceptatie: 'c',
    implementatie: ['x'], test: ['y'], review: null,
    afhankelijk: [], status: STATUS.NIET_AFGEROND,
    status: 'LOKAAL_OPERATIONEEL',
    bewijs: 'd',
  },`);
    const uit = valideerMatrix({ bron });
    const dubbel = uit.fouten.filter((f) => f.soort === 'DUBBELE_SLEUTEL');
    assert.equal(uit.ok, false, 'een blok met twee status-sleutels moet worden GEWEIGERD');
    assert.equal(dubbel.length, 1, 'er hoort precies één DUBBELE_SLEUTEL-fout te zijn');
    assert.match(dubbel[0].waarom, /status/, 'de melding noemt de sleutel niet');
    assert.match(dubbel[0].waarom, /LAATSTE/, 'de melding legt niet uit waarom dit gevaarlijk is');
  });

  test('de tekstvorm van een status wordt apart geweigerd', () => {
    /* `status: 'X'` omzeilt de enum: een typefout maakt dan stil een nieuwe
       categorie aan in plaats van een fout. Dat was de helft van het defect. */
    const bron = bronMet(`  {
    id: 'X-01', status: 'LOKAAL_OPERATIONEEL',
  },`);
    const uit = valideerMatrix({ bron });
    assert.ok(uit.fouten.some((f) => f.soort === 'STATUS_ALS_STRING'),
      'een status als losse string hoort te worden geweigerd, ook zonder dubbele sleutel');
  });
});

/* ========================================================================== */
describe('NEGATIEF — ELKE andere dubbele sleutel wordt ook geweigerd', () => {
  /* §6 vraagt expliciet "en andere dubbele sleutels". Een validator die alleen
     `status` kent, laat een dubbele `bewijs:` of `test:` door — en die zijn
     even stil: de laatste wint, de eerste verdwijnt. */
  for (const veld of Object.keys(VELDEISEN)) {
    test(`twee \`${veld}:\`-sleutels in één blok`, () => {
      const waarde = VELDEISEN[veld].vorm === 'array' ? "['a']" : "'a'";
      const bron = bronMet(`  {
    id: 'X-01',
    ${veld}: ${waarde},
    ${veld}: ${waarde},
  },`);
      const uit = valideerMatrix({ bron });
      const dubbel = uit.fouten.filter((f) => f.soort === 'DUBBELE_SLEUTEL');
      assert.ok(dubbel.length >= 1,
        `een dubbele \`${veld}:\` wordt niet geweigerd. In een objectliteral wint de LAATSTE sleutel, `
        + 'dus de eerste verdwijnt stil bij het inlezen — ongeacht welk veld het is.');
    });
  }

  test('een dubbele sleutel in een GENEST object wordt ook gezien', () => {
    const bron = bronMet(`  {
    id: 'X-01',
    extra: { a: 1, a: 2 },
  },`);
    const uit = valideerMatrix({ bron });
    assert.ok(uit.fouten.some((f) => f.soort === 'DUBBELE_SLEUTEL'),
      'een dubbele sleutel één niveau dieper verdwijnt net zo stil');
  });
});

/* ========================================================================== */
describe('de scanner trapt niet in de val van zijn voorganger', () => {
  test('het woord `status` in een BEWIJSTEKST is geen sleutel', () => {
    /* Dit is de valkuil waarop dit project al 378 valse meldingen heeft
       verspeeld: een regex op `status:` treft de eerste bewijstekst die het
       woord bevat, en de bewijsvelden hier zijn lange volzinnen. */
    const bron = bronMet(`  {
    id: 'X-01', status: STATUS.GEDEELTELIJK,
    bewijs: 'de status: LOKAAL_OPERATIONEEL stond eerder in dit veld beschreven, met een status: erbij',
  },`);
    const uit = valideerMatrix({ bron });
    assert.deepEqual(uit.fouten.filter((f) => f.soort === 'DUBBELE_SLEUTEL'), [],
      'het woord "status:" in een bewijstekst wordt als SLEUTEL geteld. Dat levert een valse\n'
      + 'bevinding op, en een valse bevinding is hier erger dan geen: zij leert de lezer wegklikken.');
    assert.deepEqual(uit.fouten.filter((f) => f.soort === 'STATUS_ALS_STRING'), [],
      'zelfde grond voor de tekstvormcontrole');
  });

  test('een accolade in een bewijstekst verstoort de nestdiepte niet', () => {
    const bron = bronMet(`  {
    id: 'X-01', status: STATUS.GEDEELTELIJK,
    bewijs: 'gemeten {"MISLUKT":4,"IN_BEHANDELING":2} bij zes aanvragen, en { waarde, uitleg } per as',
  },
  {
    id: 'X-02', status: STATUS.GEDEELTELIJK,
    bewijs: 'een tweede blok dat alleen bestaat om te zien of de diepte nog klopt na dat eerste blok',
  },`);
    const uit = valideerMatrix({ bron });
    assert.deepEqual(uit.fouten.filter((f) => f.soort === 'SYNTAXIS'), [],
      'een accolade in een string verstoort de nestdiepte; dan sluit een object te vroeg of te laat');
    assert.equal(uit.gemeten.objecten, 2, 'er horen precies twee objecten te zijn gezien');
  });

  test('commentaar met een sleutelnaam erin telt niet mee', () => {
    const bron = bronMet(`  {
    id: 'X-01',
    /* status: NIET_AFGEROND — dit stond hier eerder en is een TOELICHTING */
    status: STATUS.GEDEELTELIJK,
  },`);
    const uit = valideerMatrix({ bron });
    assert.deepEqual(uit.fouten.filter((f) => f.soort === 'DUBBELE_SLEUTEL'), [],
      'een sleutelnaam in COMMENTAAR wordt meegeteld. Dat is de negende keer dat een poort zijn\n'
      + 'eigen toelichting meet, en het maakt elke uitleg bij een reparatie gevaarlijk.');
  });

  test('de modulecode BUITEN de array wordt niet gescand', () => {
    /* De eerste versie van de scanner liep het hele bestand af en meldde twee
       niet-gesloten objectliterals op de CLI van requirements.mjs, terwijl de
       accolades in de ruwe tekst balanceerden (145 tegenover 145). */
    const echte = readFileSync(BRONPAD, 'utf8');
    const arr = grensVanArray(echte);
    assert.ok(arr.tekst.startsWith('['), 'grensVanArray geeft niet de array terug');
    assert.ok(arr.tekst.endsWith(']'), 'de array is niet op zijn sluitende haak afgesneden');
    assert.ok(!arr.tekst.includes('import.meta.url'),
      'de CLI valt binnen de gescande grens; dan moet de scanner modulecode begrijpen en dat hoeft hij niet');
    const { objecten } = scanObjectsleutels(arr.tekst);
    assert.deepEqual(objecten.filter((o) => o.nietGesloten), [],
      'er is een niet-gesloten object binnen de array');
  });
});

/* ========================================================================== */
describe('NEGATIEF — de inhoudelijke controles van §6', () => {
  const metDefect = (verander) => {
    const r = GOED();
    verander(r);
    return valideerMatrix({ bron: bronMet('  {},'), requirements: [r], statussen: STATUS, prioriteiten: PRIORITEIT });
  };

  test('een dubbel requirement-ID wordt geweigerd', () => {
    const a = GOED();
    const b = GOED();
    const uit = valideerMatrix({ bron: bronMet('  {},'), requirements: [a, b], statussen: STATUS });
    assert.ok(uit.fouten.some((f) => f.soort === 'DUBBEL_ID'), 'twee requirements met hetzelfde id moeten opvallen');
  });

  test('een onbekende status wordt geweigerd', () => {
    const uit = metDefect((r) => { r.status = 'BIJNA_KLAAR'; });
    assert.ok(uit.fouten.some((f) => f.soort === 'ONBEKENDE_STATUS'),
      'een status buiten de tabel hoort te worden geweigerd; anders verschijnt een typefout als eigen categorie');
  });

  test('een leeg verplicht veld wordt geweigerd', () => {
    for (const veld of ['beschrijving', 'acceptatie', 'bewijs', 'herkomst']) {
      const uit = metDefect((r) => { r[veld] = ''; });
      assert.ok(uit.fouten.some((f) => f.soort === 'LEEG_VELD' && f.waar.endsWith(veld)),
        `een leeg veld '${veld}' hoort te worden geweigerd`);
    }
  });

  test('een bewijsveld dat te kort is om een meting te beschrijven, valt op', () => {
    const uit = metDefect((r) => { r.bewijs = 'werkt'; });
    assert.ok(uit.fouten.some((f) => f.soort === 'BEWIJS_TE_KORT'),
      'een bewijsveld van vijf tekens kan geen meting beschrijven, en een requirement zonder\n'
      + 'meetbaar bewijs is een voornemen');
  });

  test('een verwijzing naar een onbestaand pad wordt geweigerd', () => {
    const uit = metDefect((r) => { r.implementatie = ['scripts/bestaat-niet-xyz.mjs']; });
    assert.ok(uit.fouten.some((f) => f.soort === 'ONBESTAAND_PAD'),
      'een implementatieverwijzing naar een onbestaand bestand hoort te worden geweigerd; anders\n'
      + 'verwijst de matrix naar code die niet bestaat');
  });

  test('een verwijzing met een jokerteken of een toelichting mag WEL', () => {
    /* De spiegelfout: te streng zijn maakt de poort onbruikbaar. `scripts/x/**`
       en `scripts/x.mjs (alleen de adresregels)` zijn geldige aanduidingen. */
    const uit = metDefect((r) => { r.implementatie = ['scripts/rapport/**', 'scripts/rapport/engine.mjs (alleen dataversie)']; });
    assert.deepEqual(uit.fouten.filter((f) => f.soort === 'ONBESTAAND_PAD'), [],
      'een pad met een jokerteken of een toelichting erachter is een geldige aanduiding en geen fout');
  });

  test('een afhankelijkheid naar een onbekend requirement wordt geweigerd', () => {
    const uit = metDefect((r) => { r.afhankelijk = ['BESTAAT-99']; });
    assert.ok(uit.fouten.some((f) => f.soort === 'ONBEKENDE_AFHANKELIJKHEID'));
  });

  test('een requirement dat van zichzelf afhangt wordt geweigerd', () => {
    const uit = metDefect((r) => { r.afhankelijk = ['PROEF-01']; });
    assert.ok(uit.fouten.some((f) => f.soort === 'AFHANKELIJK_VAN_ZICHZELF'));
  });

  test('een KRING in de afhankelijkheden wordt geweigerd', () => {
    /* Een kring maakt elke voortgangsuitspraak leeg: niets kan ooit af zijn. */
    const a = { ...GOED(), id: 'A-01', afhankelijk: ['B-01'] };
    const b = { ...GOED(), id: 'B-01', afhankelijk: ['A-01'] };
    const uit = valideerMatrix({ bron: bronMet('  {},'), requirements: [a, b], statussen: STATUS });
    assert.ok(uit.fouten.some((f) => f.soort === 'KRING'), 'een kring in de afhankelijkheden hoort op te vallen');
  });
});

/* ========================================================================== */
describe('eisGeldigeMatrix() GOOIT, en dat is wat §6 vraagt', () => {
  test('hij gooit bij een defect en noemt de fout', () => {
    const bron = bronMet(`  {
    id: 'X-01', status: STATUS.A,
    status: STATUS.B,
  },`);
    assert.throws(
      () => eisGeldigeMatrix({ bron }),
      (e) => /structureel ongeldig/.test(e.message) && /DUBBELE_SLEUTEL/.test(e.message),
      'eisGeldigeMatrix moet GOOIEN bij een structureel defect. Een functie die alleen een vlag\n'
      + 'teruggeeft, laat de aanroeper kiezen of hij hem leest — en §6 eist dat de validatie FAALT\n'
      + 'voordat de inhoud wordt verwerkt.',
    );
  });

  test('hij gooit niet op de echte matrix', () => {
    assert.doesNotThrow(() => eisGeldigeMatrix({ requirements: REQUIREMENTS, statussen: STATUS, prioriteiten: PRIORITEIT }));
  });
});

/* ========================================================================== */
describe('de matrix-CLI verwerkt niets voordat de validatie is gelukt', () => {
  const bron = readFileSync(BRONPAD, 'utf8');

  test('eisGeldigeMatrix wordt aangeroepen VOOR de eerste uitvoer', () => {
    const cli = bron.indexOf('import.meta.url === `file://');
    assert.ok(cli > 0, 'de CLI van requirements.mjs is niet te vinden');
    const eis = bron.indexOf('eisGeldigeMatrix', cli);
    const eersteUitvoer = bron.indexOf('console.log', cli);
    assert.ok(eis > 0, 'de CLI roept de validatie niet aan');
    assert.ok(eis < eersteUitvoer,
      'de validatie staat NA de eerste uitvoer. Dan is er al een getal afgedrukt uit een matrix\n'
      + 'waarvan de structuur niet is gecontroleerd, en §6 eist het omgekeerde.');
  });
});
