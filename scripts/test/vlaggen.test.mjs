/* ============================================================================
   TOETS — DE CENTRALE FEATURE FLAGS VAN §57 (PROD-02)
   ----------------------------------------------------------------------------
   WAT DEZE TOETS MEET EN WAT ZIJ MET OPZET NIET MEET.

   ZIJ MEET DE KOPPELING EN NIET DE OMGEVING. Elke meting geeft een eigen
   `omgeving`-object mee of zet de variabele en draait hem terug. Een toets die
   zijn eigen `process.env` vastpint, breekt in een verse werkboom en meet
   alleen zichzelf; dat is deze week vaker de oorzaak geweest dan welke andere
   fout.

   ZIJ MEET DAT ELKE VLAG EEN AANGRIJPPUNT HEEFT DAT HEM WERKELIJK LEEST, en
   doet dat COMMENTAARVRIJ en TEKENREEKSVRIJ met de helpers uit
   scripts/qa/statisch.mjs. Een vlagnaam in een opmerking of in een
   gegevensveld is geen koppeling. Een poort die zijn eigen beschrijving leest,
   meet niets — twaalf keer de oorzaak geweest.

   ZIJ MEET GEEN STOPWATCH. Nergens staat een tijdsgrens; wat er wordt gemeten
   is het MECHANISME.

   DRIE EIGENSCHAPPEN KRIJGEN ELK EEN EIGEN BLOK, omdat elk van de drie een
   gemeten fout uit deze repository afdekt:

     1 · een onleesbare waarde zet niets aan  (api/rapport/omgeving.js, vier
         keer stil misgegaan met `||`)
     2 · een publiek werkende vlag staat standaard uit  (de acceptatie van
         PROD-02: "onbedoelde publieke activering is niet mogelijk")
     3 · de stand draagt haar HERKOMST, drietallig: omgeving / standaard /
         standaard_na_afwijzing. `aantal: 0` is niet hetzelfde als afwezig, en
         een inrichtingsfout is niet hetzelfde als een besluit.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = join(HIER, '..', '..');

const {
  VLAGGEN, SLEUTELS, AAN, UIT, valideerRegister, vlagdefinitie,
  standVan, staatAan, weigering, alleStanden, _vergeetMeldingen,
} = await import('../vlaggen.mjs');
const { zonderCommentaar, zonderTekenreeksen } = await import('../qa/statisch.mjs');

/** De bullets onder "## 57." in de opdracht. */
function onderdelenUitOpdracht() {
  const pad = join(WORTEL, 'docs', 'strategisch-dossier', '01-opdracht-final-completion.md');
  const tekst = readFileSync(pad, 'utf8');
  const begin = tekst.indexOf('## 57.');
  assert.ok(begin > 0, 'de opdracht hoort een paragraaf 57 te hebben');
  const eind = tekst.indexOf('## 58.', begin);
  assert.ok(eind > begin, 'de opdracht hoort een paragraaf 58 te hebben');
  return tekst.slice(begin, eind)
    .split('\n')
    .filter((r) => r.startsWith('- '))
    .map((r) => r.slice(2).replace(/\.$/, '').trim());
}

/* Alleen de CODE van een bestand: geen commentaar, geen tekenreeksen. */
function code(pad) {
  return zonderTekenreeksen(zonderCommentaar(readFileSync(join(WORTEL, pad), 'utf8')));
}

describe('het register telt precies de twaalf onderdelen van §57', () => {
  test('de twaalf komen LETTERLIJK uit de opdracht en niet uit een eigen lijst', () => {
    /* Zou ik ze hier overtypen, dan is deze toets groen te maken door de lijst
       aan te passen in plaats van de laag. Dat is wat §5 verbiedt. */
    const uitOpdracht = onderdelenUitOpdracht();
    assert.equal(uitOpdracht.length, 12, `§57 noemt ${uitOpdracht.length} onderdelen`);
    assert.deepEqual(VLAGGEN.map((v) => v.onderdeel), uitOpdracht);
  });

  test('elke sleutel is uniek en elke definitie is op te vragen', () => {
    assert.equal(new Set(SLEUTELS).size, 12);
    for (const s of SLEUTELS) assert.ok(vlagdefinitie(s), `'${s}' is niet op te vragen`);
  });

  test('het register valideert, en de validatie draait al bij het laden', () => {
    const u = valideerRegister();
    assert.deepEqual(u.bezwaren, []);
    assert.equal(u.ok, true);
    /* DE VALIDATIE MOET BIJ HET LADEN DRAAIEN en niet alleen hier. Een laag die
       zichzelf pas in een toets afkeurt, draait tot die toets een keer wordt
       gedraaid. Gemeten op de CODE en niet op het commentaar. */
    const bron = code('scripts/vlaggen.mjs');
    assert.match(bron, /valideerRegister\(\)/,
      'vlaggen.mjs roept zijn eigen validatie niet aan');
    assert.match(bron, /throw new Error/,
      'een ongeldig register hoort niet te laden, en dus te gooien');
  });
});

describe('EIGENSCHAP 2 · een publiek werkende vlag staat standaard UIT', () => {
  test('geen enkele publieke vlag staat standaard aan', () => {
    const fout = VLAGGEN.filter((v) => v.publiek && v.standaard);
    assert.deepEqual(fout.map((v) => v.sleutel), [],
      'dit is de acceptatie van PROD-02: onbedoelde publieke activering is niet mogelijk');
  });

  test('er ZIJN publieke vlaggen, anders meet de regel hierboven niets', () => {
    const publiek = VLAGGEN.filter((v) => v.publiek).map((v) => v.sleutel);
    assert.ok(publiek.length >= 3,
      `slechts ${publiek.length} vlag(gen) heet publiek; dan is de invariant leeg`);
    /* DE DRIE DIE IETS NAAR BUITEN BRENGEN. Een uitgifte van
       Authority-materiaal, een pagina op INDEX, en verkeer naar bronnen van
       derden. */
    assert.deepEqual(publiek.sort(),
      ['authority_producten', 'automatische_synchronisatie', 'seo_publicatiebatches']);
  });

  test('de validatie WEIGERT een publieke vlag die standaard aan staat', () => {
    /* DE NEGATIEVE PROEF. Zonder haar is niet te zien of de invariant werkelijk
       bijt of alleen toevallig waar is op het huidige register. */
    const u = valideerRegister([{
      sleutel: 'proef', onderdeel: 'Proef', omgeving: 'VLAG_PROEF',
      standaard: true, publiek: true,
      aangrijppunt: 'nergens.mjs · nergens()', wat_uit_doet: 'niets',
    }]);
    assert.equal(u.ok, false);
    assert.equal(u.bezwaren.length, 1);
    assert.match(u.bezwaren[0], /publiek/);
  });

  test('de validatie weigert ook een vlag zonder aangrijppunt of zonder uit-gevolg', () => {
    const zonderAangrijppunt = valideerRegister([{
      sleutel: 'p', onderdeel: 'P', omgeving: 'VLAG_P', standaard: false, publiek: false,
      aangrijppunt: 'alleen een bestandsnaam', wat_uit_doet: 'iets',
    }]);
    assert.equal(zonderAangrijppunt.ok, false);
    assert.match(zonderAangrijppunt.bezwaren.join(' '), /aangrijppunt/);

    const zonderGevolg = valideerRegister([{
      sleutel: 'p', onderdeel: 'P', omgeving: 'VLAG_P', standaard: false, publiek: false,
      aangrijppunt: 'iets.mjs · iets()', wat_uit_doet: '',
    }]);
    assert.equal(zonderGevolg.ok, false);
    assert.match(zonderGevolg.bezwaren.join(' '), /UIT meetbaar verandert/);
  });
});

describe('EIGENSCHAP 1 · een onleesbare waarde zet niets aan', () => {
  test('alleen de woorden in AAN zetten aan, en alleen die in UIT zetten uit', () => {
    for (const w of AAN) {
      assert.equal(standVan('seo_publicatiebatches', { omgeving: { VLAG_SEO_PUBLICATIEBATCHES: w } }).aan,
        true, `'${w}' hoort aan te zetten`);
    }
    for (const w of UIT) {
      assert.equal(standVan('conversieflow', { omgeving: { VLAG_CONVERSIEFLOW: w } }).aan,
        false, `'${w}' hoort uit te zetten`);
    }
  });

  test('hoofdletters en witruimte doen niet ter zake', () => {
    assert.equal(staatAan('seo_publicatiebatches', { omgeving: { VLAG_SEO_PUBLICATIEBATCHES: '  AAN ' } }), true);
    assert.equal(staatAan('conversieflow', { omgeving: { VLAG_CONVERSIEFLOW: 'UIT' } }), false);
  });

  test('een onleesbare waarde valt terug op de standaard — en NOOIT op aan', () => {
    /* DIT IS DE GEMETEN FOUT UIT api/rapport/omgeving.js, in de vorm van een
       schakelaar: `||` vangt alleen leeg of ontbrekend, en een onleesbare
       waarde is WAARHEIDSWAAR. `VLAG_X=veel` mag nooit 'aan' betekenen. */
    for (const rommel of ['misschien', 'veel', 'AAN?', '2', '-1', 'yes please', 'null', 'undefined']) {
      const publiek = standVan('seo_publicatiebatches', { omgeving: { VLAG_SEO_PUBLICATIEBATCHES: rommel } });
      assert.equal(publiek.aan, false, `'${rommel}' opende een publieke vlag`);
      assert.equal(publiek.bron, 'standaard_na_afwijzing');
      const niet = standVan('conversieflow', { omgeving: { VLAG_CONVERSIEFLOW: rommel } });
      assert.equal(niet.aan, true, `'${rommel}' hoort terug te vallen op de standaard aan`);
      assert.equal(niet.bron, 'standaard_na_afwijzing');
    }
  });

  test('een lege waarde is geen onleesbare waarde maar afwezigheid', () => {
    for (const leeg of ['', '   ', undefined, null]) {
      const s = standVan('conversieflow', { omgeving: { VLAG_CONVERSIEFLOW: leeg } });
      assert.equal(s.bron, 'standaard', `'${JSON.stringify(leeg)}' hoort als afwezig te lezen`);
      assert.equal(s.ruw, null);
    }
  });

  test('een onleesbare waarde valt OP: één waarschuwing per variabele, niet per aanroep', () => {
    _vergeetMeldingen();
    const meldingen = [];
    const echte = console.warn;
    console.warn = (...a) => meldingen.push(a.join(' '));
    try {
      /* `standVan()` leest uit het meegegeven object, maar de melding gaat over
         de NAAM van de variabele en wordt dus ook dan gedaan. Drie aanroepen,
         één melding — een stille terugval is hoe vier omgevingsfouten maanden
         konden bestaan, en een lus die een logboek volschrijft is het andere
         uiterste. */
      for (let i = 0; i < 3; i += 1) {
        standVan('conversieflow', { omgeving: { VLAG_CONVERSIEFLOW: 'misschien' } });
      }
    } finally {
      console.warn = echte;
    }
    assert.equal(meldingen.length, 1, `er zijn ${meldingen.length} meldingen gedaan`);
    assert.match(meldingen[0], /VLAG_CONVERSIEFLOW/);
    assert.match(meldingen[0], /misschien/);
    _vergeetMeldingen();
  });

  test('een onbekende sleutel geeft GEEN toestemming en crasht niet', () => {
    /* Dezelfde regel als `mag()` in scripts/rapport/capaciteit/bron.mjs: een
       typefout in een sleutel mag nooit als 'aan' lezen, en een aanroeper die
       `.aan` uitleest op undefined crasht. */
    const s = standVan('bestaat-niet');
    assert.equal(s.aan, false);
    assert.equal(s.publiek, true, 'een onbekende vlag hoort als publiek te gelden, dus dicht');
    assert.match(s.waarom, /is geen bekende vlag/);
    assert.equal(staatAan('bestaat-niet'), false);
    assert.match(weigering('bestaat-niet'), /bestaat niet/);
  });
});

describe('EIGENSCHAP 3 · de stand draagt haar herkomst, drietallig', () => {
  test('de drie herkomsten zijn niet door elkaar te halen', () => {
    assert.equal(standVan('conversieflow', { omgeving: {} }).bron, 'standaard');
    assert.equal(standVan('conversieflow', { omgeving: { VLAG_CONVERSIEFLOW: 'uit' } }).bron, 'omgeving');
    assert.equal(standVan('conversieflow', { omgeving: { VLAG_CONVERSIEFLOW: 'x' } }).bron, 'standaard_na_afwijzing');
  });

  test('`uit` door een besluit en `uit` door een typefout geven DEZELFDE stand maar een andere herkomst', () => {
    const besluit = standVan('seo_publicatiebatches', { omgeving: { VLAG_SEO_PUBLICATIEBATCHES: 'uit' } });
    const typefout = standVan('seo_publicatiebatches', { omgeving: { VLAG_SEO_PUBLICATIEBATCHES: 'uut' } });
    assert.equal(besluit.aan, typefout.aan);
    assert.notEqual(besluit.bron, typefout.bron);
  });

  test('alleStanden() scheidt afwijkend, publiek-en-aan en onleesbaar', () => {
    const u = alleStanden({
      omgeving: {
        VLAG_SEO_PUBLICATIEBATCHES: 'aan',
        VLAG_CONVERSIEFLOW: 'rommel',
        VLAG_CRM: 'uit',
      },
    });
    assert.equal(u.aantal, 12);
    assert.equal(u.aan + u.uit, 12);
    assert.deepEqual(u.publiek_en_aan, ['seo_publicatiebatches']);
    assert.deepEqual(u.onleesbaar, ['conversieflow']);
    /* `conversieflow` staat met rommel op zijn standaard AAN en wijkt dus NIET
       af; `crm` staat expliciet uit en wijkt wel af. Die twee door elkaar
       halen zou de afwijkingslijst onbruikbaar maken. */
    assert.deepEqual(u.afwijkend.sort(), ['crm', 'seo_publicatiebatches']);
  });

  test('alleStanden() draagt geen enkele waarde uit een andere variabele', () => {
    const u = alleStanden({ omgeving: { RAPPORT_BEHEER_SLEUTEL: 'geheim-geheim-geheim-geheim' } });
    assert.ok(!JSON.stringify(u).includes('geheim'),
      'de standenlijst hoort nooit een waarde uit een andere variabele te dragen');
  });
});

describe('ELKE VLAG HEEFT EEN AANGRIJPPUNT DAT HEM WERKELIJK LEEST', () => {
  /* ==========================================================================
     DIT IS DE KERN VAN PROD-02 EN DE REDEN DAT DEZE TOETS BESTAAT. De directie
     is er letterlijk over: "Een nieuw bewijsveld zonder werkende
     functionaliteit is geen afronding." Een vlag die niets omzet, is erger dan
     geen vlag — hij wekt de indruk van een schakelaar.

     COMMENTAARVRIJ EN TEKENREEKSVRIJ GEMETEN. `zonderCommentaar()` en
     `zonderTekenreeksen()` uit scripts/qa/statisch.mjs halen alles weg wat
     geen code is. Een vlagnaam in een opmerking is geen koppeling, en een
     vlagnaam in een tekenreeks — bijvoorbeeld in dit register zelf — ook niet.
     ======================================================================== */
  test('elk aangrijppunt noemt een bestaand bestand en een functie', () => {
    for (const v of VLAGGEN) {
      for (const punt of [v.aangrijppunt, v.tweede_aangrijppunt].filter(Boolean)) {
        const [bestand, functie] = punt.split('·').map((s) => s.trim());
        assert.ok(bestand.endsWith('.mjs') || bestand.endsWith('.js'),
          `'${v.sleutel}' noemt geen codebestand: ${bestand}`);
        assert.match(functie, /\(\)$/, `'${v.sleutel}' noemt geen functie: ${functie}`);
        assert.doesNotThrow(() => readFileSync(join(WORTEL, bestand)),
          `'${v.sleutel}' wijst naar '${bestand}' en dat bestand bestaat niet`);
      }
    }
  });

  test('het genoemde bestand LEEST de vlag werkelijk, in zijn code', () => {
    /* ========================================================================
       TWEE LEZINGEN VAN DEZELFDE BRON, EN DAT IS GEEN SLORDIGHEID.

       `alleenCode` is commentaarvrij EN tekenreeksvrij. Daarop wordt gemeten
       dat er werkelijk een AANROEP staat en dat de genoemde functie bestaat —
       een naam in een opmerking is geen koppeling, en dat is in deze
       repository twaalf keer de oorzaak geweest.

       `zonderOpmerking` is alleen commentaarvrij. Daarop wordt gemeten welk
       PAD wordt geïmporteerd en welke SLEUTEL bij naam wordt gevraagd. Die
       twee ZIJN tekenreeksen — een importpad en een vlagsleutel bestaan niet
       in een andere vorm — dus ze op de tekenreeksvrije lezing zoeken zou
       altijd falen. Wat de commentaarstrip hier wegneemt, is precies het
       gevaar: een vlagnaam die alleen in een toelichting staat.
       ====================================================================== */
    const gemeten = [];
    for (const v of VLAGGEN) {
      for (const punt of [v.aangrijppunt, v.tweede_aangrijppunt].filter(Boolean)) {
        const [bestand, functie] = punt.split('·').map((s) => s.trim());
        const alleenCode = code(bestand);
        const zonderOpmerking = zonderCommentaar(readFileSync(join(WORTEL, bestand), 'utf8'));
        const naam = functie.replace(/\(\)$/, '');

        /* 1 · HET BESTAND IMPORTEERT DE LAAG. Een bestand dat de vlag niet kan
           lezen, leest hem niet. Op het PAD gemeten en niet op de naam, want
           de leesfunctie komt soms onder een alias binnen — `centraalAan` in
           conversie.mjs, omdat dat bestand zelf al een
           `staatAan(rapportagetype)` exporteert. */
        assert.match(zonderOpmerking, /from '[^']*vlaggen\.mjs'/,
          `'${bestand}' importeert scripts/vlaggen.mjs niet; dan kan '${v.sleutel}' daar niets omzetten`);

        /* 2 · ER STAAT EEN ECHTE AANROEP IN DE CODE, en niet alleen in een
           toelichting. Dit is de meting die op de tekenreeksvrije lezing moet. */
        assert.match(alleenCode, /staatAan\(|centraalAan\(/,
          `'${bestand}' doet geen vlagopvraging in zijn code`);

        /* 3 · DE FUNCTIE UIT HET AANGRIJPPUNT BESTAAT in dat bestand. */
        assert.ok(new RegExp(`function\\s+${naam}\\b|${naam}\\s*[:=]\\s*(async\\s*)?\\(`).test(alleenCode),
          `'${bestand}' draagt geen functie '${naam}'`);

        /* ====================================================================
           4 · DEZE VLAG WORDT BIJ NAAM GEVRAAGD — IN EEN VAN TWEE VORMEN.
           --------------------------------------------------------------------
           RECHTSTREEKS      `staatAan('seo_publicatiebatches')`
           VIA EEN CONSTANTE `const VLAG_NIVEAU_2 = 'niveau_2'` plus een
                             aanroep met die constante

           De tweede vorm bestaat omdat `api/rapport/niveaus.js` zijn twee
           vlaggen via een TABEL leest (`STAND_PER_NIVEAUVLAG`): welke stand bij
           welk niveau hoort, is daar data, en twee losse literale aanroepen
           zouden die tabel dupliceren. Dat is een betere koppeling en geen
           zwakkere — de tabel wordt bij het laden tegen het vlaggenregister
           gehouden en gooit op een onbekende sleutel.

           WAT GEEN VAN BEIDE VORMEN TOELAAT, is de val waar dit hele blok voor
           bestaat: een vlagnaam in een GEGEVENSVELD. `sleutel: 'niveau_2'` en
           `vlag_uit: 'financiele_berekeningen'` staan achter een dubbele punt
           en matchen daarom niet. Een naam achter `:` is een waarde; een naam
           achter `=` of in een aanroep is een koppeling.
           ================================================================== */
        const rechtstreeks = new RegExp(`(staatAan|centraalAan)\\(\\s*'${v.sleutel}'`).test(zonderOpmerking);
        const viaConstante = new RegExp(`=\\s*'${v.sleutel}'`).test(zonderOpmerking)
          && /(staatAan|centraalAan)\(\s*[A-Za-z_$]/.test(alleenCode);
        assert.ok(rechtstreeks || viaConstante,
          `'${bestand}' vraagt '${v.sleutel}' niet bij naam op — niet rechtstreeks en niet via een `
          + 'constante die aan de vlaglezer wordt doorgegeven');
        gemeten.push(`${v.sleutel} → ${bestand}`);
      }
    }
    /* VAL: een lus die nul keer iets controleert, meet niets. */
    assert.ok(gemeten.length >= 12,
      `slechts ${gemeten.length} aangrijppunten nagelopen: ${gemeten.join(', ')}`);
  });

  test('de weigering noemt de omgevingsvariabele, zodat hij een instructie is', () => {
    for (const v of VLAGGEN) {
      const w = weigering(v.sleutel);
      assert.ok(w.includes(v.omgeving), `de weigering van '${v.sleutel}' noemt ${v.omgeving} niet`);
      assert.ok(w.includes(v.onderdeel), `de weigering van '${v.sleutel}' noemt het onderdeel niet`);
    }
  });
});
