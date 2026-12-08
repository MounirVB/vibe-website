/*
  De toets op de §5-classificatie.

  Die classificatie is een DOCUMENT in codevorm, en dat is precies het soort ding
  dat in deze repository het vaakst stil is verouderd. NET-01 liet het zien: zijn
  bewijsveld zei "Opvolging en SEO nog niet" terwijl beide al gekoppeld waren.
  Veertien van de eenentwintig gronden hieronder komen uit zulke bewijsvelden.

  Daarom meet deze toets vooral de SYNCHRONISATIE met het register:

    · elk GEDEELTELIJK requirement heeft een reden — anders leest "21
      gedeeltelijk" als één hoop werk
    · elke reden hoort bij een requirement dat NOG gedeeltelijk is — een reden
      voor een gedicht gat laat de lezer werk zien dat niet bestaat
    · elke reden staat in de tabel van §5 (of is de zevende, met uitleg)
    · `gemeten_in_deze_sessie: true` draagt ook `hoe_gemeten` — anders is
      "gemeten" een woord en geen verwijzing

  En zij meet dat de classificatie GEEN status verhoogt. §5 verbiedt een
  gunstiger status zonder aantoonbaar bewijs, en een reden naast een requirement
  is geen bewijs.
*/

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REDENEN, CLASSIFICATIE, classificeer } from '../gedeeltelijk.mjs';
import { REQUIREMENTS, STATUS } from '../requirements.mjs';
import { zonderCommentaar, zonderTekenreeksen } from '../../../scripts/qa/statisch.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const UITSLAG = classificeer(REQUIREMENTS);

describe('de zes redenen van §5, plus de zevende', () => {
  test('de zes van de order staan er alle zes', () => {
    for (const k of ['IMPLEMENTATIE', 'INTEGRATIE', 'ACCEPTATIE', 'TESTDEKKING',
      'EXTERNE_TOEGANG', 'JURIDISCHE_TOESTEMMING']) {
      assert.ok(REDENEN[k], `de reden ${k} uit §5 staat niet in de tabel`);
    }
  });

  test('elke reden zegt wat zij is, wie haar kan wegnemen, en of dat wij zijn', () => {
    for (const [k, r] of Object.entries(REDENEN)) {
      assert.equal(r.sleutel, k, `${k} draagt een andere sleutel dan zijn naam`);
      assert.ok(r.wat && r.wat.length > 20, `${k} zegt niet wat zij betekent`);
      assert.ok(r.door && r.door.length > 5, `${k} zegt niet wie haar kan wegnemen`);
      assert.equal(typeof r.zelf, 'boolean', `${k} zegt niet of zij zelf uitvoerbaar is`);
      /* De koppeling tussen `door` en `zelf` mag niet uiteenlopen: een reden die
         "zelf uitvoerbaar" heet en `zelf: false` draagt, zet de hele telling om. */
      assert.equal(r.zelf, r.door === 'zelf uitvoerbaar',
        `${k}: '${r.door}' en zelf=${r.zelf} spreken elkaar tegen`);
    }
  });

  test('de zevende reden draagt uitleg waarom de zes niet volstaan', () => {
    /* ONTWERPBESLUIT is toegevoegd. Een toevoeging aan een lijst die uit de
       order komt, hoort te worden verantwoord — anders groeit die lijst stil en
       verdwijnt het verband met §5. */
    assert.ok(REDENEN.ONTWERPBESLUIT, 'de zevende reden is weg');
    assert.equal(REDENEN.ONTWERPBESLUIT.zelf, false);
    const bron = readFileSync(resolve(WORTEL, 'docs/strategisch-dossier/gedeeltelijk.mjs'), 'utf8');
    assert.match(bron, /DE ZEVENDE, en zij staat er omdat de zes van §5 haar niet dekken/,
      'de uitleg bij de zevende reden is weg; dan is het een stille uitbreiding van §5');
  });
});

describe('de classificatie loopt gelijk op met het register', () => {
  test('elk GEDEELTELIJK requirement heeft een reden', () => {
    assert.deepEqual(UITSLAG.zonder_classificatie, [],
      '§5 vraagt per gedeeltelijk requirement een reden. Deze hebben er geen, en dan leest hun '
      + 'aantal als onbepaald werk.');
  });

  test('geen enkele reden hoort bij een requirement dat niet meer gedeeltelijk is', () => {
    assert.deepEqual(UITSLAG.verouderde_classificaties, [],
      'deze requirements zijn niet meer GEDEELTELIJK en dragen nog een reden. Een reden voor een '
      + 'gedicht gat laat de lezer werk zien dat niet bestaat — haal hem weg of zet erbij dat hij '
      + 'is vervallen, zoals bij NET-01.');
  });

  test('de aantallen kloppen met het register zelf', () => {
    const uitRegister = REQUIREMENTS.filter((r) => r.status === STATUS.GEDEELTELIJK).length;
    assert.equal(UITSLAG.gedeeltelijk, uitRegister);
    assert.equal(UITSLAG.geclassificeerd, uitRegister,
      `${UITSLAG.geclassificeerd} geclassificeerd tegen ${uitRegister} gedeeltelijk in het register`);
    assert.equal(UITSLAG.zelf_uitvoerbaar + UITSLAG.buiten_eigen_bereik, uitRegister,
      'zelf uitvoerbaar en buiten bereik tellen niet op tot het totaal');
  });

  test('NET-01 is vervallen verklaard en niet stil weggehaald', () => {
    /* Het enige requirement dat deze ronde van GEDEELTELIJK af is gekomen. Zijn
       classificatie staat er nog, met `reden: null` en de uitleg — zodat de
       lezer ziet DAT het gat is gedicht in plaats van dat het nooit bestond. */
    const c = CLASSIFICATIE['NET-01'];
    assert.ok(c, 'de classificatie van NET-01 is weg; dan is niet te zien dat zijn gat is gedicht');
    assert.equal(c.reden, null, 'NET-01 draagt weer een reden');
    assert.match(c.grond, /VERVALLEN op 4 december 2026/);
    const r = REQUIREMENTS.find((x) => x.id === 'NET-01');
    assert.equal(r.status, STATUS.LOKAAL_OPERATIONEEL,
      `NET-01 staat op ${r.status}; de classificatie zegt dat hij vervallen is en die twee lopen uiteen`);
  });
});

/* ============================================================================
   §4 · DE LOKALE HELFT VAN ELKE BUITEN-EIGEN-BEREIK-POST
   ----------------------------------------------------------------------------
   Deze eis is op 5 december 2026 toegevoegd omdat drie van de vier posten hun
   lokale helft NIET noemden, en één van de drie daardoor een verkeerd beeld
   gaf: DATA-04 schreef "energielabel wacht op een EP-Online-sleutel; congestie
   staat nog niet in de profielen" onder één reden EXTERNE_TOEGANG. De
   congestiekant komt uit een LOKALE werkkopie en heeft met die sleutel niets te
   maken; zij liftte mee op de moeilijkste helft.
   ========================================================================== */
describe('§4 · elke buiten-eigen-bereik-post noemt zijn lokale helft', () => {
  test('alle vier noemen WAT er lokaal kan en hoe dat ervoor staat', () => {
    const r = classificeer(REQUIREMENTS);
    const ander = r.regels.filter((u) => !u.zelf_uitvoerbaar);
    assert.ok(ander.length > 0, 'er is geen enkele buiten-eigen-bereik-post; dan meet deze toets niets');
    for (const u of ander) {
      assert.ok(u.lokale_helft?.wat && u.lokale_helft.wat.length > 20,
        `${u.id} zegt niet wat er lokaal wél kan. Zonder dat veld leest '${u.reden}' als "hier valt `
        + 'niets te doen", en §26 verbiedt juist die lezing');
      assert.ok(u.lokale_helft?.stand && u.lokale_helft.stand.length > 5,
        `${u.id} zegt niet hoe zijn lokale helft ervoor staat`);
    }
  });

  test('de module meldt de ontbrekende helften apart, en nu zijn dat er nul', () => {
    const r = classificeer(REQUIREMENTS);
    assert.ok(Array.isArray(r.zonder_lokale_helft), 'het veld `zonder_lokale_helft` ontbreekt');
    assert.deepEqual(r.zonder_lokale_helft, [],
      'een buiten-eigen-bereik-post zonder lokale helft hoort de module rood te maken');
    /* En de teller die zegt hoeveel van die helften AF zijn, want "benoemd" en
       "gedaan" zijn twee verschillende dingen. */
    assert.equal(typeof r.lokale_helft_gedaan, 'number');
    assert.ok(r.lokale_helft_gedaan >= 3,
      `${r.lokale_helft_gedaan} van de lokale helften staat op GEDAAN; verwacht minstens drie `
      + '(DATA-03, INT-04, INT-05)');
  });
});

describe('elke grond is navolgbaar', () => {
  test('elke reden bestaat in de tabel', () => {
    for (const [id, c] of Object.entries(CLASSIFICATIE)) {
      if (!c.reden) continue;
      assert.ok(REDENEN[c.reden], `${id} draagt reden '${c.reden}' en die staat niet in de tabel`);
    }
  });

  test('elke grond zegt iets concreets', () => {
    for (const [id, c] of Object.entries(CLASSIFICATIE)) {
      assert.ok(c.grond && c.grond.length > 40,
        `${id} heeft geen bruikbare grond: ${JSON.stringify(c.grond)}`);
      /* Een grond die alleen "nog niet af" zegt, is geen grond. De order vraagt
         te onderscheiden WAT ontbreekt. */
      assert.ok(!/^(nog niet|onvolledig|deels)\.?$/i.test(c.grond.trim()),
        `${id} draagt een grond zonder inhoud: '${c.grond}'`);
    }
  });

  test('"gemeten in deze sessie" draagt altijd WAAR het gemeten is', () => {
    /* Zonder deze regel is `gemeten_in_deze_sessie: true` een woord. Met haar is
       het een verwijzing die iemand kan nalopen. */
    for (const [id, c] of Object.entries(CLASSIFICATIE)) {
      if (c.gemeten_in_deze_sessie !== true) continue;
      assert.ok(c.hoe_gemeten && c.hoe_gemeten.length > 30,
        `${id} zegt dat de grond is gemeten maar niet waar; dan is 'gemeten' een bewering`);
    }
  });

  test('een grond uit het register geeft GEEN hoe_gemeten', () => {
    /* De spiegel: zou een niet-nagemeten grond toch een meetverwijzing dragen,
       dan leest hij als bewijs terwijl hij uit een bewijsveld komt dat kan zijn
       verouderd — precies wat bij NET-01 gebeurde. */
    for (const [id, c] of Object.entries(CLASSIFICATIE)) {
      if (c.gemeten_in_deze_sessie === true) continue;
      assert.equal(c.hoe_gemeten ?? null, null,
        `${id} is niet in deze sessie gemeten en draagt toch een meetverwijzing`);
    }
  });

  test('elke nagemeten grond draagt een EIGEN, concrete meetverwijzing', () => {
    /* ========================================================================
       DEZE HAAK HAD EEN PLAFOND, EN DAT PLAFOND BLOKKEERDE DE EINDSTAND.

       Zij eiste `gemeten_in_deze_sessie < geclassificeerd`: niet álle gronden
       mochten zijn nagemeten, want "dan beweert zij meer te hebben gemeten dan
       er in één sessie te meten valt". Die grond was juist toen er twintig
       gedeeltelijke requirements waren.

       Op 5 december 2026 zijn het er zes, en hebben acht parallelle pakketten
       elk hun eigen grond nagemeten. Zes van zes is dus niet ongeloofwaardig
       maar precies de bedoeling — en de haak werd rood op de uitkomst die zij
       moest bewaken. Dat is in deze repository de vijfde keer dat een toets een
       AANTAL vastpinde en daarmee de reparatie tegenhield.

       WAT HET PLAFOND WERKELIJK WILDE VOORKOMEN is een BLANKETCLAIM: dat iemand
       `gemeten_in_deze_sessie: true` over de hele linie zet zonder te meten. Dat
       is scherper te meten dan met een verhouding, en zonder de eindstand te
       verbieden:

         · elke meetverwijzing is UNIEK — copy-paste over alle posten valt op;
         · elke meetverwijzing noemt een CONCREET anker: een pad, een getal of
           een datum. "gemeten in deze sessie" zonder anker is een woord.

       De ondergrens blijft, maar nu MEESCHALEND. Een vaste 5 zou onhaalbaar
       worden zodra er minder dan vijf posten over zijn — hetzelfde soort anker
       als het plafond dat hier net is weggehaald.
       ====================================================================== */
    const ondergrens = Math.ceil(UITSLAG.geclassificeerd / 2);
    assert.ok(UITSLAG.gemeten_in_deze_sessie >= ondergrens,
      `${UITSLAG.gemeten_in_deze_sessie} van ${UITSLAG.geclassificeerd} gronden zijn nagemeten, `
      + `ondergrens ${ondergrens}; dan rust de classificatie vrijwel geheel op bewijsvelden en erft `
      + 'zij hun veroudering');

    const verwijzingen = Object.entries(CLASSIFICATIE)
      .filter(([, c]) => c.gemeten_in_deze_sessie === true)
      .map(([id, c]) => [id, String(c.hoe_gemeten || '')]);

    /* UNIEK. Twee posten die woordelijk dezelfde meetverwijzing dragen, zijn
       niet twee metingen. */
    const gezien = new Map();
    for (const [id, h] of verwijzingen) {
      const sleutel = h.replace(/\s+/g, ' ').trim();
      assert.ok(!gezien.has(sleutel),
        `${id} draagt woordelijk dezelfde meetverwijzing als ${gezien.get(sleutel)}; dan is één van `
        + 'de twee niet afzonderlijk gemeten');
      gezien.set(sleutel, id);
    }

    /* CONCREET. Een pad, een getal of een datum — iets wat iemand kan nalopen. */
    for (const [id, h] of verwijzingen) {
      const heeftAnker = /[\w./-]+\.(?:mjs|json|md|js|html)/.test(h)
        || /\b\d{2,}\b/.test(h)
        || /\b\d{4}-\d{2}-\d{2}\b/.test(h)
        || /\b\d+ (?:december|november|oktober|september)\b/.test(h);
      assert.ok(heeftAnker,
        `${id} zegt gemeten te zijn maar noemt geen pad, geen getal en geen datum; dan is de `
        + `verwijzing niet na te lopen. Nu: ${JSON.stringify(h.slice(0, 120))}`);
    }
  });

  test('elk genoemd toetsbestand in hoe_gemeten bestaat', () => {
    /* Een verwijzing naar een toets die niet bestaat, is erger dan geen
       verwijzing: zij leest als bewijs. */
    const ontbrekend = [];
    for (const [id, c] of Object.entries(CLASSIFICATIE)) {
      for (const m of String(c.hoe_gemeten || '').matchAll(/[\w./-]+\.(?:test\.mjs|mjs|json)/g)) {
        const pad = m[0];
        if (!pad.includes('/')) continue;
        if (!existsSync(resolve(WORTEL, pad))) ontbrekend.push(`${id} → ${pad}`);
      }
    }
    assert.deepEqual(ontbrekend, [], 'een meetverwijzing wijst naar een bestand dat niet bestaat');
  });
});

describe('de classificatie verhoogt geen status', () => {
  test('er staat geen schrijfactie in de module', () => {
    /* ─────── DEZE TOETS WERD ROOD OP ZIJN EIGEN BEWIJSMATERIAAL ─────────────
       Hij haalde alleen commentaar weg en zocht daarna op `writeFileSync`. De
       grond van SUB-01 in deze module bevat de TEKST "nul writeFileSync" — als
       bewijs dat de audit niets wegschrijft — en de toets las dat als een
       schrijfactie.

       Dat onthulde iets groters: de docstring van `zonderCommentaar()` in
       scripts/qa/statisch.mjs beloofde *"Commentaar en tekenreeksen eruit"* en
       haalde alleen commentaar weg. Zesenveertig bestanden gebruiken die
       functie. Die belofte is hersteld en er staat nu een
       `zonderTekenreeksen()` naast, die hier wordt gebruikt — een naam in een
       gegevensveld is geen code. */
    const bron = readFileSync(resolve(WORTEL, 'docs/strategisch-dossier/gedeeltelijk.mjs'), 'utf8');
    const code = zonderTekenreeksen(zonderCommentaar(bron));
    for (const verboden of ['writeFileSync(', 'appendFileSync(', 'rmSync(', 'STATUS.']) {
      assert.ok(!code.includes(verboden),
        `gedeeltelijk.mjs gebruikt ${verboden}; deze module classificeert en verandert niets`);
    }
  });

  test('en die controle ziet een ECHTE schrijfactie wel', () => {
    /* De spiegel. Zonder haar bewijst de toets hierboven alleen dat de stripper
       alles wegpoetst. */
    const nep = "const grond = 'nul writeFileSync';\nwriteFileSync(pad, inhoud);\n";
    const code = zonderTekenreeksen(zonderCommentaar(nep));
    assert.ok(!code.includes("'nul writeFileSync'"), 'de tekenreeks is niet weggehaald');
    assert.ok(code.includes('writeFileSync('), 'de echte schrijfactie is óók weggehaald');
  });

  test('elk geclassificeerd requirement staat nog op GEDEELTELIJK in het register', () => {
    for (const u of UITSLAG.regels) {
      const r = REQUIREMENTS.find((x) => x.id === u.id);
      assert.equal(r.status, STATUS.GEDEELTELIJK,
        `${u.id} staat op ${r.status} en wordt hier toch als gedeeltelijk geclassificeerd`);
    }
  });
});
