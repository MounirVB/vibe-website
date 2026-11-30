/* ============================================================================
   SYNC — DE CODELEZER
   ----------------------------------------------------------------------------
   SYNC-01 vraagt een afhankelijkheidsgraaf die UIT DE CODE wordt afgeleid en
   niet met de hand wordt bijgehouden. Dit bestand is de onderste laag daarvan:
   het leest .mjs-bestanden en geeft terug wat er werkelijk in staat —
   importregels, verwijzingen naar RECHTEN, datapaden en functiegrenzen.

   WAAROM DIT GEEN GREP IS. Een `grep` op een pad vindt ook het pad in een
   commentaarregel, en dit project staat vol toelichtingen die paden en
   bronnamen noemen. Een voorbeeld uit `integratiebeheer.mjs`, regel 247:

       `data/geo/bron.json`, en `gebiedsbron()` maakt daarvan …

   Dat is commentaar en GEEN afhankelijkheid. Wie die regel als edge opneemt,
   krijgt een graaf waarin integratiebeheer van het gemeenteregister afhangt,
   en gaat het register verversen omdat "de graaf dat zegt".

   WAAROM DIT OOK GEEN REGEX OP `//` IS. Commentaar wegstrippen met een regex
   op `//` sloopt elke URL in een string (`'https://api.3dbag.nl/…'`) en elke
   regex die een schuine streep draagt. Daarom staat hieronder een echte
   tekenscanner die drie toestanden bijhoudt: tekst, string en commentaar.

   DE DERDE VAL, EN DE ENIGE DIE DEZE REPOSITORY WERKELIJK BREEKT.
   `bronnen.mjs` regel 280 bevat:

       .replace(/['’`]/g, '')

   Een scanner die regexliteralen niet kent, ziet daar een apostrof, denkt dat
   er een string begint, en loopt vanaf dat punt uit de pas — alle volgende
   functiegrenzen in het grootste bronbestand van de engine zijn dan onjuist.
   De scanner herkent daarom regexliteralen aan het voorgaande token, en
   `scanBestand()` geeft `diepte_einde` terug zodat een aanroeper kan zien dat
   hij op nul eindigde. Doet hij dat niet, dan is de lezing onbetrouwbaar en
   moet dat een BEVINDING zijn en geen stille edge — zie `scanIsBetrouwbaar()`.
   ========================================================================== */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..');

/* ========================================================== de tekenscanner */

/* Na deze tekens is een `/` het begin van een REGEX en niet een deling: na een
   operator, een komma, een haakje of een puntkomma staat niets om te delen. */
const VOOR_REGEX_TEKEN = '(,=:[!&|?{};+-*%~^<>';

/* En na deze WOORDEN net zo. Dit lijstje is geen netheid: `historische-urls.mjs`
   regel 748 bevat

       return /[",\n]/.test(s) ? … : s;

   Een lezing die alleen naar het laatste TEKEN kijkt, ziet daar de `n` van
   `return`, besluit dat de `/` een deling is, en leest `[",` als het begin van
   een string. Vanaf dat punt lag het halve bestand verkeerd. */
const VOOR_REGEX_WOORD = new Set([
  'return', 'typeof', 'case', 'in', 'of', 'do', 'else', 'void', 'delete',
  'instanceof', 'new', 'yield', 'await', 'throw',
]);

/**
 * Staat op positie `i` een regexliteraal of een deling?
 *
 * De terugblik loopt over het SKELET en niet over een meelopende variabele.
 * Commentaar is daar al spatie, dus het wordt vanzelf overgeslagen; de
 * aanhalingstekens van een string staan er nog wél in, zodat `'x' / 2` als
 * deling leest en niet als regex.
 */
function regexpositie(skelet, i) {
  let j = i - 1;
  while (j >= 0 && (skelet[j] === undefined || /\s/.test(skelet[j]))) j -= 1;
  if (j < 0) return true;
  const ch = skelet[j];
  if (VOOR_REGEX_TEKEN.includes(ch)) return true;
  if (/[\w$]/.test(ch)) {
    let k = j;
    while (k >= 0 && /[\w$]/.test(skelet[k] || '')) k -= 1;
    return VOOR_REGEX_WOORD.has(skelet.slice(k + 1, j + 1).join(''));
  }
  return false;
}

/**
 * Scant één bestand en geeft twee tekstlagen van GELIJKE LENGTE terug.
 *
 *   code    commentaar vervangen door spaties, strings intact.
 *           Hiermee zoek je naar `from '…'` en naar datapaden.
 *   skelet  commentaar EN de inhoud van strings, templates en regexen
 *           vervangen door spaties. Hiermee tel je accolades, want een `{` in
 *           een tekstregel is geen blok.
 *
 * Gelijke lengte is geen netheid maar een eis: `functieblokken()` zoekt een
 * naam in `code` en telt daarna accolades in `skelet` op dezelfde posities.
 */
export function scanBestand(tekst) {
  const n = tekst.length;
  const code = new Array(n);
  const skelet = new Array(n);
  let i = 0;

  const zet = (pos, inCode, inSkelet) => { code[pos] = inCode; skelet[pos] = inSkelet; };
  /* De INHOUD van een string wordt spatie; het aanhalingsteken zelf blijft in
     beide lagen staan. Dat laatste is wat `regexpositie()` nodig heeft om
     `'x' / 2` van `return /x/` te onderscheiden. */
  const blank = (pos, inCode) => zet(pos, inCode, tekst[pos] === '\n' ? '\n' : ' ');
  const grens = (pos, teken) => zet(pos, teken, teken);

  /* DE STAPEL IS DE HELE REDEN DAT DIT EEN MACHINE IS EN GEEN REEKS LUSSEN.
     Een template kan code dragen (`${…}`), en die code kan weer een template,
     een string of een regex dragen. Gemeten geval in `scripts/seo/lib/beeld.mjs`
     regel 130:

         ` alt="${alt.replace(/"/g, '&quot;')}"`

     Een interpolatiescanner die regexen niet kent, leest `/"/` als het begin
     van een string, slikt `, '` op, en verliest de `}` die de interpolatie
     sluit. Vanaf dat punt lagen alle functiegrenzen in dat bestand verkeerd —
     en een graaf die op verkeerde functiegrenzen leunt, schrijft gegevens toe
     aan de verkeerde module. Met één machine en één stapel kan dat niet meer
     uit elkaar lopen: in een interpolatie geldt exact dezelfde lezing als op
     het hoogste niveau. */
  const stapel = [{ soort: 'code', diepte: 0, vanTemplate: false }];
  const top = () => stapel[stapel.length - 1];

  while (i < n) {
    const kader = top();

    /* ============================================================ template */
    if (kader.soort === 'template') {
      const t = tekst[i];
      if (t === '\\') {
        blank(i, t);
        if (i + 1 < n) blank(i + 1, tekst[i + 1]);
        i += 2;
        continue;
      }
      if (t === '`') { grens(i, '`'); i += 1; stapel.pop(); continue; }
      if (t === '$' && tekst[i + 1] === '{') {
        /* De accolades van de interpolatie staan WEL in het skelet. Zij horen
           bij elkaar, dus de teller blijft in balans; wat ertussen staat is
           gewone code en wordt door dezelfde machine gelezen. */
        blank(i, '$');
        zet(i + 1, '{', '{');
        i += 2;
        stapel.push({ soort: 'code', diepte: 0, vanTemplate: true });
        continue;
      }
      blank(i, t);
      i += 1;
      continue;
    }

    /* ================================================================ code */
    const c = tekst[i];
    const d = tekst[i + 1];

    /* ---- blokcommentaar ---- */
    if (c === '/' && d === '*') {
      while (i < n && !(tekst[i] === '*' && tekst[i + 1] === '/')) { blank(i, ' '); i += 1; }
      if (i < n) { zet(i, ' ', ' '); zet(i + 1, ' ', ' '); i += 2; }
      continue;
    }

    /* ---- regelcommentaar ---- */
    if (c === '/' && d === '/') {
      while (i < n && tekst[i] !== '\n') { zet(i, ' ', ' '); i += 1; }
      continue;
    }

    /* ---- template ---- */
    if (c === '`') {
      grens(i, '`');
      i += 1;
      stapel.push({ soort: 'template' });
      continue;
    }

    /* ---- gewone string ---- */
    if (c === '"' || c === "'") {
      const sluit = c;
      grens(i, c);
      i += 1;
      while (i < n) {
        const t = tekst[i];
        if (t === '\\') {
          blank(i, t);
          if (i + 1 < n) blank(i + 1, tekst[i + 1]);
          i += 2;
          continue;
        }
        if (t === sluit) { grens(i, t); i += 1; break; }
        blank(i, t);
        i += 1;
      }
      continue;
    }

    /* ---- regexliteraal ---- */
    if (c === '/' && regexpositie(skelet, i)) {
      grens(i, '/');
      i += 1;
      let inKlasse = false;
      while (i < n) {
        const t = tekst[i];
        if (t === '\\') { zet(i, ' ', ' '); if (i + 1 < n) zet(i + 1, ' ', ' '); i += 2; continue; }
        if (t === '\n') break;                       // een regex loopt niet over een regeleinde
        if (t === '[') inKlasse = true;
        if (t === ']') inKlasse = false;
        if (t === '/' && !inKlasse) { grens(i, '/'); i += 1; break; }
        zet(i, ' ', ' ');
        i += 1;
      }
      continue;
    }

    /* ---- de accolades ---- */
    if (c === '{') {
      kader.diepte += 1;
      zet(i, c, c);
      i += 1;
      continue;
    }
    if (c === '}') {
      if (kader.vanTemplate && kader.diepte === 0) {
        /* Dit is de sluitaccolade van de interpolatie: terug naar de
           templatetekst. */
        zet(i, c, c);
        i += 1;
        stapel.pop();
        continue;
      }
      kader.diepte -= 1;
      zet(i, c, c);
      i += 1;
      continue;
    }

    /* ---- al het overige ---- */
    zet(i, c, c);
    i += 1;
  }

  const skeletTekst = skelet.join('');
  /* DE DIEPTE WORDT UIT HET SKELET GETELD EN NIET TIJDENS HET SCANNEN
     BIJGEHOUDEN. Een meelopende teller meet zijn eigen boekhouding; deze
     telling meet wat `functieblok()` werkelijk gebruikt, namelijk de
     accolades die in het skelet zijn beland. Eindigt hij niet op nul, dan is
     de lezing onbetrouwbaar en moet dat een bevinding worden. */
  let diepte = 0;
  for (const ch of skeletTekst) {
    if (ch === '{') diepte += 1;
    else if (ch === '}') diepte -= 1;
  }

  return { code: code.join(''), skelet: skeletTekst, diepte_einde: diepte };
}

/** Een lezing is pas bruikbaar als het skelet in balans is. */
export function scanIsBetrouwbaar(scan) {
  return scan.diepte_einde === 0;
}

/* ================================================================== bestanden */

const cache = new Map();

/** Leest en scant één bestand, op pad RELATIEF aan de repositoriewortel. */
export function lees(relpad) {
  if (cache.has(relpad)) return cache.get(relpad);
  const pad = join(WORTEL, relpad);
  const ruw = readFileSync(pad, 'utf8');
  const scan = scanBestand(ruw);
  const uit = { relpad, ruw, ...scan };
  cache.set(relpad, uit);
  return uit;
}

/** Alle .mjs-bestanden onder een map, zonder `test/`. */
export function bestandenOnder(relmap, { metTests = false } = {}) {
  const basis = join(WORTEL, relmap);
  if (!existsSync(basis)) return [];
  const uit = [];
  const loop = (map) => {
    for (const naam of readdirSync(map).sort()) {
      const p = join(map, naam);
      if (statSync(p).isDirectory()) {
        if (!metTests && naam === 'test') continue;
        loop(p);
        continue;
      }
      if (!naam.endsWith('.mjs')) continue;
      if (!metTests && naam.includes('.test.')) continue;
      uit.push(relative(WORTEL, p));
    }
  };
  loop(basis);
  return uit;
}

/* ================================================================= importregels */

/**
 * De importspecificaties van één bestand — ALLEEN uit echte importregels.
 *
 * Vier vormen komen in deze repository voor, en alle vier staan hier:
 *   import x from 'y'      import * as B from 'y'
 *   import 'y'             export { x } from 'y'
 * plus de dynamische `await import('y')`, die `scripts/seo` gebruikt.
 */
export function importspecificaties(relpad) {
  const { code } = lees(relpad);
  const uit = [];
  const patronen = [
    /\bimport\s+[\s\S]*?\bfrom\s*['"]([^'"]+)['"]/g,
    /\bexport\s+[\s\S]*?\bfrom\s*['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /^\s*import\s*['"]([^'"]+)['"]/gm,
  ];
  for (const p of patronen) {
    for (const m of code.matchAll(p)) if (!uit.includes(m[1])) uit.push(m[1]);
  }
  return uit;
}

/** Alleen de imports die naar een bestand IN deze repository wijzen. */
export function eigenImports(relpad) {
  const uit = [];
  for (const spec of importspecificaties(relpad)) {
    if (!spec.startsWith('.')) continue;                 // node: of een pakket
    const doel = relative(WORTEL, resolve(join(WORTEL, dirname(relpad)), spec));
    if (existsSync(join(WORTEL, doel))) uit.push(doel);
  }
  return uit;
}

/**
 * De transitieve importsluiting van een bestand.
 *
 * `stop` houdt bestanden buiten de sluiting. Dat is nodig voor één geval:
 * `modules.mjs` importeert ELKE module, dus wie die in de sluiting van een
 * module toelaat, krijgt alle twaalf modules als afhankelijkheid van elk van
 * hen. De graaf zou dan zeggen dat de subsidiemodule van het dak afhangt.
 */
export function importsluiting(relpad, { stop = [] } = {}) {
  const gestopt = new Set(stop);
  const gezien = new Set([relpad]);
  const rij = [relpad];
  while (rij.length) {
    const huidig = rij.shift();
    for (const doel of eigenImports(huidig)) {
      if (gezien.has(doel) || gestopt.has(doel)) continue;
      gezien.add(doel);
      rij.push(doel);
    }
  }
  return [...gezien];
}

/* ============================================================ functiegrenzen */

/**
 * De body van één benoemde functie, met zijn begin- en eindpositie.
 *
 * Nodig omdat zes van de veertien modules in ÉÉN bestand staan
 * (`modules.mjs`). Een bestandsbrede lezing zou daar zeggen dat de
 * vervolgstappenmodule het dakoppervlak leest, en dan noemt de graaf PVGIS als
 * afhankelijkheid van een module die alleen stappen afdrukt.
 */
export function functieblok(relpad, naam) {
  const { code, skelet } = lees(relpad);
  const patroon = new RegExp(`\\bfunction\\s+${naam}\\s*\\(`, 'g');
  const m = patroon.exec(code);
  if (!m) return null;

  /* EERST DE PARAMETERLIJST UITLOPEN, DAARNA PAS DE EERSTE `{`.
     GEMETEN FOUT. Hier stond `skelet.indexOf('{', m.index)`, en dat vond bij
     een gedestructureerde parameterlijst de accolade VAN DIE LIJST:

         export function beeldTag({ basis, alt, sizes, klasse = '' }) {

     De "body" was daarmee 69 tekens lang — de parameterlijst — in plaats van
     de hele functie. Een module waarvan je alleen de parameterlijst leest,
     lijkt van niets af te hangen, en dat is de gevaarlijkste uitkomst die
     deze graaf kan geven: een bron die wegvalt zonder dat iemand ziet dat er
     iets omvalt. */
  let p = m.index + m[0].length;   // net voorbij de openingshaak
  let haken = 1;
  while (p < skelet.length && haken > 0) {
    if (skelet[p] === '(') haken += 1;
    else if (skelet[p] === ')') haken -= 1;
    p += 1;
  }
  let i = skelet.indexOf('{', p);
  if (i < 0) return null;
  let diepte = 0;
  const begin = i;
  for (; i < skelet.length; i += 1) {
    if (skelet[i] === '{') diepte += 1;
    else if (skelet[i] === '}') {
      diepte -= 1;
      if (diepte === 0) return { naam, begin, eind: i + 1, body: code.slice(begin, i + 1) };
    }
  }
  return null;
}

/** Alle benoemde functies in een bestand, met hun body. */
export function functieblokken(relpad) {
  const { code } = lees(relpad);
  const uit = new Map();
  for (const m of code.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)) {
    const blok = functieblok(relpad, m[1]);
    if (blok) uit.set(m[1], blok);
  }
  return uit;
}

/* =============================================================== verwijzingen */

/** Elke `RECHTEN.<sleutel>`-verwijzing in een stuk code. */
export function rechtenverwijzingen(tekst) {
  return [...new Set([...tekst.matchAll(/\bRECHTEN\.([a-z_][a-z0-9_]*)/g)].map((m) => m[1]))];
}

/**
 * Elke `feiten.<sleutel>` of `f.<sleutel>` die in een stuk code wordt GELEZEN.
 *
 * De interne velden (`_aanvraag`, `_blokkade`, `_kwalificatie`) blijven buiten
 * de uitkomst: die komen uit de aanvraag en niet uit een bron, dus zij horen
 * niet in een bronafhankelijkheid.
 */
export function feitverwijzingen(tekst) {
  const uit = new Set();
  for (const m of tekst.matchAll(/\b(?:feiten|f)\.([a-zA-Z_][a-zA-Z0-9_]*)/g)) {
    if (m[1].startsWith('_')) continue;
    uit.add(m[1]);
  }
  return [...uit];
}

/**
 * Datapaden in een stuk code, in beide vormen die deze repository gebruikt:
 *
 *   'data/bewijs/netbeheerders.json'                   — één string
 *   join(WORTEL, 'data', 'seo', 'routes.json')         — losse segmenten
 *
 * De tweede vorm staat in de hele SEO-keten en zou met een eenvoudige
 * padregex volledig onzichtbaar blijven. Dan zou de graaf beweren dat geen
 * enkele pagina van een dataset afhangt.
 */
export function datapaden(tekst) {
  const uit = new Set();
  for (const m of tekst.matchAll(/['"`]((?:data|scripts)\/[A-Za-z0-9/._-]+\.(?:json|csv))['"`]/g)) {
    uit.add(m[1]);
  }
  /* ELKE aanroep met stringsegmenten, niet alleen `join` en `resolve`.
     `bouw-routes.mjs` en `genereer.mjs` hebben een eigen hulpje:

         const lees = (...p) => JSON.parse(readFileSync(resolve(wortel, ...p)));
         const provincies = lees('data', 'geo', 'provincies.json').provincies;

     Met alleen join/resolve blijven negen van de tien datasets onder de
     SEO-keten onzichtbaar, en dan beweert de graaf dat geen enkele pagina van
     een dataset afhangt. De eis dat de segmenten samen met `data/` of
     `scripts/` beginnen EN op .json of .csv eindigen, houdt het aantal valse
     treffers op nul in deze repository. */
  for (const m of tekst.matchAll(/\b[A-Za-z_$][\w$.]*\s*\(([^()]*)\)/g)) {
    /* `..` en `.` eruit. `initiatieven.mjs` bouwt zijn pad als
       `join(HIER, '..', '..', 'data', 'initiatieven', 'initiatieven.json')`, en
       met die segmenten erin begint het pad niet met `data/` — dan viel dat
       bestand als enige buiten de graaf en meldde de lezing hem als dode
       kopie, terwijl de initiatievenmodule erop staat. */
    const segmenten = [...m[1].matchAll(/['"]([^'"]+)['"]/g)]
      .map((s) => s[1]).filter((s) => s !== '..' && s !== '.');
    if (segmenten.length < 2) continue;
    const pad = segmenten.join('/');
    if (/^(data|scripts)\//.test(pad) && /\.(json|csv)$/.test(pad)) uit.add(pad);
  }
  return [...uit];
}

/**
 * De constanten die een DATAPAD of DATAMAP vasthouden.
 *
 * WAAROM DIT NODIG IS, en wat er zonder misging. Twee schrijfvormen in deze
 * repository noemen het pad niet op de plek van de schrijfactie:
 *
 *     export const UITVOERPAD = join(WORTEL, 'data', 'seo', 'paginaclassificatie.json');
 *     …
 *     writeFileSync(UITVOERPAD, …);
 *
 *     const uit = resolve(wortel, '..', '..', 'data', 'bewijs');
 *     …
 *     writeFileSync(resolve(uit, 'bedrijfstakken.json'), …);
 *
 * Een lezing die alleen letterlijke paden in de schrijfactie ziet, houdt
 * `haal-bedrijfstakken.mjs` en `classificeer.mjs` voor LEZERS van hun eigen
 * uitvoer. In een herbouwketen betekent dat de verkeerde kant op: een
 * ophaalscript komt dan ná de generatie in plaats van ervóór, en een
 * beheerder die die volgorde volgt, genereert pagina's uit de oude data.
 */
export function padbindingen(relpad) {
  const { code } = lees(relpad);
  const uit = new Map();
  for (const m of code.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:join|resolve)\s*\(([^()]*)\)/g)) {
    const segmenten = [...m[2].matchAll(/['"]([^'"]+)['"]/g)]
      .map((s) => s[1]).filter((s) => s !== '..' && s !== '.');
    if (!segmenten.length) continue;
    const pad = segmenten.join('/');
    if (!/^(data|scripts)\//.test(pad) && pad !== 'data') continue;
    uit.set(m[1], pad);
  }
  return uit;
}

/**
 * DATAMAPPEN die een bestand opent, bijvoorbeeld `resolve(wortel, 'data', 'inhoud')`.
 *
 * WAAROM DIT APART MOET. `bouw-routes.mjs` en `genereer-nationaal.mjs` lezen de
 * inhoudsbestanden niet per pad maar met een `readdirSync` over de hele map:
 *
 *     const basis = resolve(wortel, 'data', 'inhoud');
 *     … if (naam.name.endsWith('.json')) …
 *
 * Een lezing die alleen losse paden kent, zag die vijftig bestanden door
 * niemand gelezen worden en meldde ze als dode kopie. Dat is een onware
 * bewering in de gevaarlijkste richting: op grond daarvan gooit iemand de
 * inhoud van elke sector- en kennispagina weg.
 */
export function datamappen(tekst, bestaatMap) {
  const uit = new Set();
  for (const m of tekst.matchAll(/\b[A-Za-z_$][\w$.]*\s*\(([^()]*)\)/g)) {
    /* `..` en `.` eruit. `initiatieven.mjs` bouwt zijn pad als
       `join(HIER, '..', '..', 'data', 'initiatieven', 'initiatieven.json')`, en
       met die segmenten erin begint het pad niet met `data/` — dan viel dat
       bestand als enige buiten de graaf en meldde de lezing hem als dode
       kopie, terwijl de initiatievenmodule erop staat. */
    const segmenten = [...m[1].matchAll(/['"]([^'"]+)['"]/g)]
      .map((s) => s[1]).filter((s) => s !== '..' && s !== '.');
    if (!segmenten.length) continue;
    const pad = segmenten.join('/');
    if (!/^(data|scripts)\//.test(pad) && pad !== 'data') continue;
    if (/\.[a-z0-9]+$/i.test(pad)) continue;          // dat is een bestand, geen map
    if (bestaatMap(pad)) uit.add(pad);
  }
  for (const m of tekst.matchAll(/['"`]((?:data|scripts)\/[A-Za-z0-9/._-]*[A-Za-z0-9_-])['"`]/g)) {
    const pad = m[1];
    if (/\.[a-z0-9]+$/i.test(pad)) continue;
    if (bestaatMap(pad)) uit.add(pad);
  }
  return [...uit];
}

/**
 * De toewijzingen `feiten.<sleutel> = … <adapter>(…)` uit de engine.
 *
 * Dit is de schakel die bron en module verbindt. Zonder haar is er geen
 * code-afgeleide route van een adapter naar een module, en zou de graaf
 * moeten leunen op de met de hand bijgehouden `modules`-tabel in
 * `integratiebeheer.mjs` — precies de lijst die stil verouderd.
 */
export function feittoewijzingen(relpad = 'scripts/rapport/engine.mjs') {
  const { code, skelet } = lees(relpad);
  const verklaard = verklaardeBronnen(relpad);
  const uit = [];
  for (const m of code.matchAll(/\bfeiten\.([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*/g)) {
    const sleutel = m[1];
    if (sleutel.startsWith('_')) continue;
    const rechts = code.slice(m.index + m[0].length, statementEinde(skelet, m.index + m[0].length));
    const adapters = [...new Set([...rechts.matchAll(/\bB\.([a-z][A-Za-z0-9_]*)\s*\(/g)].map((x) => x[1]))];
    /* EN DE LAGEN DIE RECHTSTREEKS ZIJN GEÏMPORTEERD. Zie
       `verklaardeBronnen()` voor het gat dat dit dicht. */
    for (const [naam, bronsleutel] of verklaard) {
      if (new RegExp(`\\b${naam}\\s*\\(`).test(rechts) && !adapters.includes(bronsleutel)) {
        adapters.push(bronsleutel);
      }
    }
    const bestanden = [...new Set([...rechts.matchAll(/\bbronnen\.([a-zA-Z_][A-Za-z0-9_]*)/g)].map((x) => x[1]))];
    uit.push({ feit: sleutel, adapters, bestandsleutels: bestanden });
  }
  return uit;
}

/**
 * Welke geïmporteerde NAMEN bij welke bronsleutel horen.
 *
 * GEMETEN GAT, en het kostte de graaf een rand zonder dat iets rood werd.
 * `feittoewijzingen()` zocht uitsluitend naar `B.adapter(` op de rechterkant
 * van een feittoewijzing. Zo lang congestie via `B.capaciteitskaart()` liep,
 * werkte dat. Toen de capaciteitslaag een eigen map kreeg en RECHTSTREEKS
 * werd geïmporteerd (`gebiedsstatusVoorPostcode` uit capaciteit/index.mjs),
 * verdween de rand congestie→capaciteitskaart uit de graaf — en een LEGE
 * adapterlijst is een geldige uitkomst, dus er viel geen toets om.
 *
 * De oplossing is géén tabel van modulepad naar bronsleutel in dit bestand:
 * die veroudert even stil. In plaats daarvan VERKLAART een laag zelf welke
 * bron hij is, met `export const BRONSLEUTEL = '…'`, en leest deze functie
 * die verklaring uit de geïmporteerde bestanden. Een nieuwe laag die de
 * verklaring vergeet, valt op in `scripts/sync/test/codelezer.test.mjs`.
 *
 * Geeft een Map van geïmporteerde naam → bronsleutel.
 */
export function verklaardeBronnen(relpad) {
  const { code } = lees(relpad);
  const uit = new Map();
  /* Per import-statement: welke namen komen eruit, en uit welk bestand. */
  for (const m of code.matchAll(/\bimport\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)) {
    const spec = m[2];
    if (!spec.startsWith('.')) continue;
    const doel = relative(WORTEL, resolve(join(WORTEL, dirname(relpad)), spec));
    if (!existsSync(join(WORTEL, doel))) continue;
    const bron = lees(doel).code.match(/\bexport\s+const\s+BRONSLEUTEL\s*=\s*['"]([^'"]+)['"]/);
    if (!bron) continue;
    for (const stuk of m[1].split(',')) {
      /* `rapportblok as capaciteitsblok` → de LOKALE naam is wat in de code staat. */
      const naam = stuk.includes(' as ') ? stuk.split(' as ')[1] : stuk;
      const schoon = naam.trim();
      if (schoon && /^[A-Za-z_$][\w$]*$/.test(schoon)) uit.set(schoon, bron[1]);
    }
  }
  return uit;
}

/**
 * Het einde van één statement: de eerste `;` op nesting-diepte nul.
 *
 * GEMETEN VAL. Hier stond een tekenlimiet (`[\s\S]{0,320}?;`), en daarmee
 * vielen `feiten.vestigingen` en `feiten.bedrijfstakken` buiten de lezing:
 * hun toewijzing is een ternair over vier regels van ruim 300 tekens. De
 * graaf noemde daardoor GEEN enkele CBS-afhankelijkheid, terwijl juist die
 * twee velden het hele locatieprofiel van een gebiedsrapportage vullen. Een
 * afkapgrens die van de lengte van een regel afhangt, is geen lezing.
 */
export function statementEinde(skelet, vanaf) {
  let diepte = 0;
  for (let i = vanaf; i < skelet.length; i += 1) {
    const c = skelet[i];
    if (c === '(' || c === '[' || c === '{') diepte += 1;
    else if (c === ')' || c === ']' || c === '}') {
      if (diepte === 0) return i;      // we lopen uit de omsluitende blokhaak
      diepte -= 1;
    } else if (c === ';' && diepte === 0) return i;
  }
  return skelet.length;
}
