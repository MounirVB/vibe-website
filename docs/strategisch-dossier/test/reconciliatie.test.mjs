/*
  DE TOETS OP DE §11-RECONCILIATIE VAN DE 47 OVERGEDRAGEN GATEN

  `verantwoording.test.mjs` meet al dat BELEGD geen eindstand meer is, dat alle
  47 verantwoord zijn en dat de poort een openstaande overdracht werkelijk
  VINDT. Dit bestand meet wat daar niet in past en wat stil fout kan gaan:

    1. DE ZES STAPPEN VAN §11, en vooral stap 4. `functionaliteit` leest
       dezelfde sonde-uitslag twee kanten op — voor een gedicht gat is `true`
       het bewijs van de reparatie, voor een open gat het bewijs van het
       gebrek. Eén van die twee lezingen omdraaien zou 39 regels van "werkt
       niet" naar "werkt" laten kantelen zonder dat er iets aan de code
       verandert. Daar is geen andere toets die dat ziet.

    2. ELK PAD DAT EEN HERCLASSIFICATIE NOEMT, BESTAAT EN STAAT IN GIT. Twee van
       de acht zijn gevonden doordat hun oude sonde naar het bestand van vóór
       de reparatie keek; dezelfde fout de andere kant op — een nieuwe sonde die
       naar een ongevolgd of gegenereerd bestand wijst — zou in een verse
       worktree als veroudering lezen.

    3. DE EIGEN FOUTLIJSTEN VINDEN IETS. Op zelfgebouwde invoer, want een groene
       uitslag op de echte tabel bewijst alleen dat er niets wordt gemeten.
*/

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  EINDSTANDEN_11, HERCLASSIFICATIE, SONDE_ERBIJ, BELEGD_BIJ_OPLEVERING,
  UIT_DE_TERUGMELDKETEN, BLOKKADESOORTEN, EXTERN_HERCONTROLE, SONDESOORTEN_EXTRA_11,
  isEindstand, grondVanOpheffing, stappen, reconcilieer, verouderd, FOUTLIJSTEN,
} from '../gaten/reconciliatie.mjs';
import { REGISTER } from '../gaten/herkomst.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const U = reconcilieer();

describe('de zes stappen van §11, per gat', () => {
  const regel = {
    gat: BELEGD_BIJ_OPLEVERING[0],
    klasse: 'ZELF_UITVOERBAAR_OPEN',
    pakket: 'rapportkwaliteit',
    sonde: { soort: 'CODE', pad: 'docs/strategisch-dossier/verantwoording.mjs', patroon: 'x' },
    toets: null,
    dubbel_met: null,
  };

  test('alle zes stappen komen eruit, en geen ervan ontbreekt stil', () => {
    const s = stappen({ ...regel, sonde_uitslag: true });
    for (const veld of ['requirement', 'pakket', 'geintegreerd', 'functionaliteit',
      'acceptatiebewijs', 'acceptatiebewijs_bestaat', 'hersteld_in_dit_pakket']) {
      assert.ok(veld in s, `stap ${veld} komt niet uit de afleiding`);
    }
    /* Stap 1 komt uit het register en niet uit een tabel hier. */
    assert.ok(Array.isArray(s.requirement) && s.requirement.length > 0,
      'de oorspronkelijke requirement van dit gat komt niet uit het gatenregister');
  });

  test('stap 4 leest de sonde TWEE KANTEN OP, en dat is het hele punt', () => {
    /* De sondeconventie is "true = de regel staat nog". Voor een gedicht gat
       meet zij de reparatie, voor een open gat het gebrek. Zou stap 4 alleen de
       sonde lezen, dan zouden de 39 openstaande gaten als WERKT uit deze
       afleiding komen — en dan meet §11 stap 4 het tegenovergestelde van wat
       zij vraagt. */
    assert.equal(stappen({ ...regel, sonde_uitslag: true }).functionaliteit, 'WERKT_NIET');
    assert.equal(stappen({ ...regel, sonde_uitslag: false }).functionaliteit, 'WERKT');

    const gedicht = { ...regel, klasse: 'AANTOONBAAR_OPGELOST' };
    assert.equal(stappen({ ...gedicht, sonde_uitslag: true }).functionaliteit, 'WERKT');
    assert.equal(stappen({ ...gedicht, sonde_uitslag: false }).functionaliteit, 'WERKT_NIET');
  });

  test('NIET GEMETEN is een eigen stand en nooit WERKT_NIET', () => {
    /* "Ik kon het niet lezen" is geen bewijs dat het er niet is. Zou `null` als
       WERKT_NIET lezen, dan zou een sonde die niet kon draaien een gat
       doodverklaren. */
    assert.equal(stappen({ ...regel, sonde_uitslag: null }).functionaliteit, 'NIET_GEMETEN');
    assert.equal(stappen({ ...regel, sonde: null, sonde_uitslag: null }).geintegreerd, null,
      'een regel zonder sondepad meldt NIET GEMETEN voor stap 3 en geen onwaar');
  });

  test('stap 3 en stap 5 melden een onbestaand bestand als onwaar, niet als uitzondering', () => {
    const s = stappen({
      ...regel,
      sonde: { soort: 'CODE', pad: 'bestaat/echt/niet.mjs', patroon: 'x' },
      toets: 'bestaat/echt/niet.test.mjs',
      sonde_uitslag: null,
    });
    assert.equal(s.geintegreerd, false);
    assert.equal(s.acceptatiebewijs_bestaat, false);
  });

  test('stap 6 zegt eerlijk dat dit pakket geen implementatiebestand heeft gerepareerd', () => {
    /* Zou hier `true` staan, dan zou deze module werk claimen dat zij niet
       heeft gedaan — en dat is precies de administratieve afsluiting die §11
       verbiedt. Wat open bleef, hoort als bevinding met zijn pad te worden
       gemeld en niet als hersteld te worden opgeschreven. */
    assert.equal(stappen({ ...regel, sonde_uitslag: true }).hersteld_in_dit_pakket, false);
  });
});

/* DE NAAM NOEMDE EEN AANTAL EN DAT AANTAL IS GEGROEID — er stond "de acht
   herclassificaties", en de tabel kreeg op 5 december 2026 een negende
   (G-1940069e). Elke ronde die een gat dicht, zet er een regel bij; een getal
   in de naam van een suite veroudert dus bij precies het werk dat de suite moet
   bewaken.

   De controles eronder pinnen niets: zij lopen de tabel af en toetsen per regel
   een EIGENSCHAP. Het getal stond dus alleen in de titel, waar het onwaar wordt
   zonder dat iets omvalt — precies de stille veroudering die deze module elders
   opspoort. Het is er daarom uit.

   TWEE PAKKETTEN VONDEN DIT ONAFHANKELIJK VAN ELKAAR, in dezelfde ronde en elk
   in hun eigen werkboom. Dat is geen toeval maar een eigenschap van de vorm: een
   aantal in een naam valt op zodra iemand het aantal verandert. */
describe('de herclassificaties dragen bewijs dat bestaat', () => {
  const gevolgd = new Set(
    execFileSync('git', ['ls-files'], { cwd: WORTEL, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
      .split('\n').filter(Boolean),
  );

  test('git is gelezen; anders meet dit niets', () => {
    assert.ok(gevolgd.size > 1000, `git ls-files gaf ${gevolgd.size} bestanden`);
  });

  test('elk sondepad en elk toetspad bestaat EN staat in git', () => {
    /* De les die deze repository al heeft betaald: een sonde die naar een
       gegenereerd of ongevolgd bestand wijst, is hier waar en in een verse
       worktree onwaar — en dan leest de verantwoording als verouderd terwijl er
       niets is veranderd. */
    for (const [gat, r] of Object.entries(HERCLASSIFICATIE)) {
      if (r.sonde?.pad) {
        assert.ok(existsSync(resolve(WORTEL, r.sonde.pad)), `${gat}: sondepad ${r.sonde.pad} bestaat niet`);
        assert.ok(gevolgd.has(r.sonde.pad), `${gat}: sondepad ${r.sonde.pad} staat niet in git`);
      }
      if (r.toets) {
        assert.ok(existsSync(resolve(WORTEL, r.toets)), `${gat}: toets ${r.toets} bestaat niet`);
        assert.ok(gevolgd.has(r.toets), `${gat}: toets ${r.toets} staat niet in git`);
      }
    }
    for (const [gat, r] of Object.entries(SONDE_ERBIJ)) {
      /* DEZELFDE WACHT ALS BIJ DE LUS HIERBOVEN, en zij ontbrak hier. Niet elke
         sondesoort draagt een PAD: `AFWEZIG_IN_ARTEFACTEN` leest de hele boom
         aan .html-bestanden en heeft er met opzet geen — dat is juist waarom die
         soort bestaat, want "de parameter wordt nergens gevuld" is in één
         bestand niet te meten. Zonder deze wacht viel de toets op
         `resolve(WORTEL, undefined)` met een TypeError om, en een toets die
         omvalt op een geldige soort meet niets over de paden die er wél staan. */
      if (!r.sonde?.pad) continue;
      assert.ok(existsSync(resolve(WORTEL, r.sonde.pad)), `${gat}: sondepad ${r.sonde.pad} bestaat niet`);
      assert.ok(gevolgd.has(r.sonde.pad), `${gat}: sondepad ${r.sonde.pad} staat niet in git`);
    }
  });

  test('elke AANTOONBAAR_OPGELOST noemt een acceptatiebewijs, want §11 stap 5 vraagt dat', () => {
    const opgelost = Object.entries(HERCLASSIFICATIE).filter(([, r]) => r.klasse === 'AANTOONBAAR_OPGELOST');
    assert.ok(opgelost.length > 0, 'er is geen enkel gat als opgelost geherclassificeerd');
    for (const [gat, r] of opgelost) {
      assert.ok(r.toets, `${gat} heet opgelost zonder een acceptatiebewijs te noemen`);
    }
  });
});

describe('de hercontrole van de 22 externe gaten', () => {
  test('alle 22 staan erin, elk id bestaat, en elk gat maar één keer', () => {
    /* ══════════ 22 IS EEN FEIT OVER §11 EN NIET OVER VANDAAG ═══════════════
       Hier stond `assert.equal(ids.length, 22)`. Dat getal is een feit over de
       oplevering en blijft waar; dat alle 22 vandaag nog extern geblokkeerd
       zijn, is dat niet. Op 7 december 2026 zijn G-af4edfb2 en G-482ef1a1
       weggevallen: hun toegang is bij de productieactivering geconfigureerd en
       de keten is in productie gedraaid, en de reconciliatie meldde dat zelf
       met `toegang_bestaat_al`. De SOM wordt daarom getoetst — zo mag de
       verzameling krimpen wanneer een blokkade werkelijk vervalt, maar niet
       stil: wie een gat uit de hercontrole haalt zonder het in
       HERCLASSIFICATIE op te schrijven, laat de som dalen en maakt dit rood. */
    const ids = Object.keys(EXTERN_HERCONTROLE);
    const verhuisd = Object.entries(HERCLASSIFICATIE)
      .filter(([, r]) => r.klasse === 'AANTOONBAAR_OPGELOST' && r.grondsoort === 'CODEMETING'
        && String(r.sonde?.pad || '').startsWith('data/infrastructuur/'))
      .map(([g]) => g);
    assert.equal(ids.length + verhuisd.length, 22,
      '§11 noemt 22 extern geblokkeerde gaten; de hercontrole plus de gaten die op een '
      + 'configuratiemeting zijn weggevallen, moeten dat getal nog steeds opleveren');
    assert.equal(new Set(ids).size, ids.length);
    assert.deepEqual(U.onbekend_gat, []);
    /* En geen gat staat zowel op de overdracht als op de externe hercontrole;
       dat zouden twee uitkomsten voor één gat zijn. */
    const beide = ids.filter((g) => BELEGD_BIJ_OPLEVERING.includes(g));
    assert.deepEqual(beide, [], 'deze gaten staan op de overdracht EN op de externe hercontrole');
  });

  test('alleen een SLEUTEL-blokkade wordt tegen de omgeving gemeten', () => {
    /* §6 gaat over bestaande TOEGANG. Een juridische toestemming, een
       onbereikbare bron en een directiebesluit hebben geen sleutel, en daar een
       sleutelmeting op leggen zou een categoriefout als meting laten lezen —
       de vorm die hier vijf keer een geloofwaardig fout antwoord gaf. */
    assert.deepEqual(U.soortdrift, []);
    for (const [gat, r] of Object.entries(EXTERN_HERCONTROLE)) {
      assert.ok(BLOKKADESOORTEN[r.soort], `${gat} draagt onbekende blokkadesoort ${r.soort}`);
      const meet = BLOKKADESOORTEN[r.soort].meet_de_omgeving;
      assert.equal(r.variabelen.length > 0, meet,
        `${gat} is soort ${r.soort} en draagt ${r.variabelen.length} variabele(n)`);
      for (const n of r.variabelen) {
        assert.match(n, /^[A-Z][A-Z0-9_]+$/, `${gat} noemt ${n} en dat is geen omgevingsvariabele`);
      }
    }
  });

  test('een niet-sleutelblokkade meldt NIET GEMETEN en geen "blokkade staat"', () => {
    const zonder = U.extern.filter((r) => r.aantal_variabelen === 0);
    assert.ok(zonder.length > 0);
    for (const r of zonder) {
      assert.equal(r.stand, 'NIET_GEMETEN_LANGS_DEZE_WEG',
        `${r.gat} heeft geen sleutel en meldt toch ${r.stand}`);
    }
  });

  test('de sleutelsonde drukt geen waarde af en leest een lege waarde als afwezig', () => {
    const f = SONDESOORTEN_EXTRA_11.SLEUTEL_ONTBREEKT;
    assert.equal(f({ variabelen: ['A'], omgeving: {} }), true);
    assert.equal(f({ variabelen: ['A'], omgeving: { A: '' } }), true);
    assert.equal(f({ variabelen: ['A'], omgeving: { A: 'x' } }), false);
    /* Eén van twee is genoeg om de blokkade op te heffen? Nee — de blokkade
       staat zolang GEEN ENKELE sleutel er is; met één van twee is er iets, en
       dan is "er is geen toegang" niet meer de gemeten stand. */
    assert.equal(f({ variabelen: ['A', 'B'], omgeving: { A: 'x' } }), false);
    assert.equal(f({ variabelen: [], omgeving: { A: 'x' } }), null);
  });

  test('de twee besluiten die DEEL A nu neemt, staan gemarkeerd en ONGEWIJZIGD', () => {
    /* §11 vraagt de 22 te hercontroleren; DEEL A neemt acht besluiten die er
       twee van raken. Ze hier zelf herclassificeren zou een lezing van een
       directiebesluit als meting laten gelden — en een valse bevinding is
       duurder dan een gemiste. Ze staan daarom met een verwijzing en zonder
       nieuwe klasse. */
    const gemarkeerd = U.extern.filter((r) => r.besluit_nu_genomen_in);
    assert.ok(gemarkeerd.length >= 2, 'geen enkel extern gat verwijst naar een besluit van DEEL A');
    for (const r of gemarkeerd) {
      assert.match(r.besluit_nu_genomen_in, /^§\d+ A\d$/, `${r.gat} verwijst niet naar een paragraaf`);
      assert.ok(!HERCLASSIFICATIE[r.gat], `${r.gat} is hier herclassificeerd en dat hoort DEEL A te doen`);
    }
  });
});

describe('de eigen foutlijsten vinden iets', () => {
  test('de echte uitslag is niet VEROUDERD', () => {
    assert.ok(!verouderd(U), `EINDOORDEEL RECONCILIATIE = VEROUDERD: ${
      FOUTLIJSTEN.map((k) => `${k}=${(U[k] ?? []).length}`).join(' ')}`);
  });

  test('een herclassificatie naar een niet-eindstand zou opvallen', () => {
    /* De spiegel op de kernregel van deze module. `isEindstand` is wat de poort
       in `verantwoording.mjs` gebruikt; zou hij alles toestaan, dan is het hele
       §11-punt weg. */
    assert.ok(isEindstand('AANTOONBAAR_OPGELOST'));
    assert.ok(!isEindstand('BELEGD_BIJ_ANDER_PAKKET'));
    assert.ok(!isEindstand('ZELF_UITVOERBAAR_OPEN'));
    assert.ok(!isEindstand('EEN_KLASSE_DIE_LATER_BIJKOMT'),
      'een onbekende klasse geldt als eindstand; dan glijdt een nieuwe uitgang stil mee');
    assert.equal(Object.keys(EINDSTANDEN_11).length, 4);
  });

  test('een OVERTREDING leest niet als een opgeheven blokkade', () => {
    /* ══════════ HET MECHANISME, EN NIET DE POST DIE HET GEBRUIKTE ══════════
       Hier stond deze toets op G-482ef1a1, de enige post met `omgekeerd: true`:
       `CRM_MODUS` MAG niet gezet zijn. Op 7 december 2026 is die post terecht
       naar HERCLASSIFICATIE verhuisd — de integratie is in productie
       gevalideerd en de directie heeft de activering toegestaan — en toen
       meette deze toets niets meer, zonder dat iets rood werd. Dat is dezelfde
       vorm als een sonde die zijn eigen vindplaats pint.

       De omgekeerde meting wordt daarom met een EIGEN proefpost getoetst. Zij
       blijft werken voor elke post die hem morgen nodig heeft, en de toets
       hangt niet meer aan welk gat hem vandaag gebruikt. */
    const post = {
      'G-proef-omgekeerd': {
        soort: 'SLEUTEL', variabelen: ['PROEF_MAG_NIET'], omgekeerd: true,
        alternatief: 'proefpost: deze variabele MAG niet gezet zijn',
      },
    };
    const v = reconcilieer({ omgeving: { PROEF_MAG_NIET: 'live' }, hercontrole: post });
    assert.ok(v.overtreding.length > 0, 'een gezette omgekeerde variabele geeft geen overtreding');
    assert.ok(verouderd(v), 'een gemeten overtreding maakt deze uitslag niet rood');
    assert.deepEqual(v.toegang_bestaat_al, [],
      'een omgekeerde post leest als opgeheven blokkade; dan is een overtreding vooruitgang');

    /* En de gewone richting, met dezelfde proefpost zonder `omgekeerd`: dan is
       een gezette variabele WEL een opgeheven blokkade en geen overtreding. */
    const gewoon = {
      'G-proef-gewoon': {
        soort: 'SLEUTEL', variabelen: ['PROEF_MAG_WEL'],
        alternatief: 'proefpost: deze variabele mag gewoon gezet zijn',
      },
    };
    const w = reconcilieer({ omgeving: { PROEF_MAG_WEL: 'gezet' }, hercontrole: gewoon });
    assert.deepEqual(w.overtreding, []);
    assert.ok(w.toegang_bestaat_al.length > 0,
      'een gewone post met zijn variabele gezet meldt geen opgeheven blokkade');
  });

  test('de grond van een opgeheven overdracht noemt het pakket en §11', () => {
    const g = grondVanOpheffing('authority');
    assert.match(g, /authority/);
    assert.match(g, /samengevoegd/);
    assert.ok(g.length > 150, 'de grond van een opheffing is te kort om een reden te zijn');
  });

  test('de twee lijsten die de 47 raken, verwijzen alleen naar gaten die bestaan', () => {
    const alle = new Set(REGISTER.gaten.map((g) => g.id));
    for (const g of [...BELEGD_BIJ_OPLEVERING, ...UIT_DE_TERUGMELDKETEN,
      ...Object.keys(HERCLASSIFICATIE), ...Object.keys(SONDE_ERBIJ)]) {
      assert.ok(alle.has(g), `${g} staat op een §11-lijst en niet in het gatenregister`);
    }
    /* Elke verlater van de terugmeldketen is OF herclassificeerd OF heeft een
       sonde gekregen; een derde weg is er niet. */
    for (const g of UIT_DE_TERUGMELDKETEN) {
      assert.ok(HERCLASSIFICATIE[g] || SONDE_ERBIJ[g],
        `${g} verliet de terugmeldketen zonder herclassificatie en zonder nieuwe sonde`);
    }
  });
});
