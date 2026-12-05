/* ============================================================================
   SYNC-01 — DE AFHANKELIJKHEIDSGRAAF, AFGELEID UIT DE CODE
   ----------------------------------------------------------------------------
   Directie stelt de vraag zo: welke modules vallen om als één bron wegvalt, en
   is een dataset nog actueel? Het eerste deel van het antwoord is een graaf, en
   de enige graaf die iets waard is, is een graaf die uit de code komt.

   WAAROM NIET UIT HET REGISTER. `integratiebeheer.mjs` draagt al een
   `modules`-tabel per bron, met de hand onderhouden. Die tabel is goed —
   gemeten: op de zes bronnen waar deze graaf hem tegen kan houden, klopt hij —
   maar hij is MET DE HAND, en een handlijst veroudert stil. Hij noemt vandaag
   acht van de veertien modules; de zes die hij niet noemt (samenvatting,
   portefeuille, gebied, kansen, infrastructuur, initiatieven) zijn er later
   bijgekomen en hangen wél aan bronnen. Zie `drift()`: die zet beide lijsten
   naast elkaar in plaats van te kiezen.

   DE KETEN DIE DEZE GRAAF LEEST, en waar elke schakel uit komt:

     bron        RECHTEN + BRONREGISTER                       (code, runtime)
      ↓ draagt   `mag: RECHTEN.<sleutel>` in de adapterfunctie (code, gelezen)
     adapter     exportfunctie in bronnen.mjs / adapters/      (code, gelezen)
      ↓ vult     `feiten.<x> = await B.<adapter>(…)`           (engine, gelezen)
     feit        een sleutel in het feitenobject
      ↓ gelezen  `f.<x>` / `feiten.<x>` in de modulefunctie    (code, gelezen)
     module      MODULES uit modules.mjs                       (code, runtime)
      ↓
     kans        REGELS uit kansen/regels.mjs                  (code, runtime)

   En de tweede keten, die de pagina's draagt:

     dataset     een bestand onder data/                       (schijf)
      ↓ gelezen  datapad in een generatiescript                (code, gelezen)
     generator   scripts/seo/*.mjs
      ↓ schrijft datapad in een `writeFileSync`                (code, gelezen)
     dataset/pagina

   WAT DEZE GRAAF NIET DOET. Hij meet geen gevolgen. Dat een module een feit
   LEEST, zegt niet dat zij omvalt als het feit wegvalt — PVGIS wegnemen laat
   de dakmodule GEREED en haalt alleen de opbrengststap eruit. Het gevolg is
   gemeten en staat in `omgekeerd.mjs`; hier staat uitsluitend wie wat
   aanraakt. Een graaf die gevolgen verzint is erger dan geen graaf.
   ========================================================================== */
import { RECHTEN } from '../rapport/bronnen.mjs';
import { MODULES } from '../rapport/modules.mjs';
import { BRONREGISTER, bronsleutels, GEVOLG } from '../rapport/integratiebeheer.mjs';
import { herkomstVan } from './datasetherkomst.mjs';
import { REGELS } from '../rapport/kansen/regels.mjs';
import { FEITSLEUTEL as GEBIEDSAGGREGATIE } from '../rapport/module-gebied.mjs';
import {
  WORTEL, lees, bestandenOnder, eigenImports, importsluiting, functieblok,
  feitverwijzingen, rechtenverwijzingen, datapaden, datamappen, padbindingen, feittoewijzingen,
  scanIsBetrouwbaar, statementEinde,
} from './codelezer.mjs';
import { readdirSync, statSync, readFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const MODULESBESTAND = 'scripts/rapport/modules.mjs';
const BRONNENBESTAND = 'scripts/rapport/bronnen.mjs';
const ENGINEBESTAND = 'scripts/rapport/engine.mjs';

/* De mappen waarin code staat die data leest of schrijft. `docs/` staat er
   niet bij: daar staat een backlog en geen uitvoering. */
const CODEMAPPEN = ['scripts/rapport', 'scripts/seo', 'scripts/authority', 'api'];

/* ====================================================================== bron */

/**
 * bron → adapterfuncties, uit de code.
 *
 * De verbinding is `mag: RECHTEN.<sleutel>` in het lichaam van de
 * adapterfunctie. Dat veld staat er niet voor deze graaf: elke adapter geeft
 * zijn gebruiksrecht mee in zijn eigen omhulsel, en daarmee is het de enige
 * plek waar bron en code elkaar in de code raken.
 *
 * `BRONREGISTER[x].adapter` draagt dezelfde kennis als TEKST ('verblijfsobject,
 * pand'). Die lezen wij hier niet: een naam in een tekstveld is niet
 * controleerbaar, en als iemand een adapter omdoopt blijft de tekst staan.
 */
export function bronAdapters() {
  const perBron = new Map();
  const bestanden = [BRONNENBESTAND, ...bestandenOnder('scripts/rapport/adapters')];
  for (const bestand of bestanden) {
    const { code } = lees(bestand);
    /* elke exportfunctie van dit bestand */
    for (const m of code.matchAll(/\bexport\s+(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g)) {
      const naam = m[1];
      const blok = functieblok(bestand, naam);
      if (!blok) continue;
      for (const sleutel of rechtenverwijzingen(blok.body)) {
        if (!RECHTEN[sleutel]) continue;
        if (!perBron.has(sleutel)) perBron.set(sleutel, []);
        const rij = perBron.get(sleutel);
        if (!rij.some((a) => a.functie === naam && a.bestand === bestand)) {
          rij.push({ functie: naam, bestand, grond: `mag: RECHTEN.${sleutel} in ${naam}()` });
        }
      }
    }
  }
  return perBron;
}

/* ====================================================================== feit */

/** De sleutels die het feitenobject werkelijk draagt, uit de engine. */
export function feitvocabulaire() {
  const uit = new Set(feittoewijzingen(ENGINEBESTAND).map((t) => t.feit));
  /* `feiten[GEBIEDSAGGREGATIE]` wordt via een geïmporteerde constante gezet en
     is daarom in de tekst van de engine niet als `feiten.<naam>` te zien. De
     naam komt uit de module zelf, niet uit een eigen lijstje hier. */
  uit.add(GEBIEDSAGGREGATIE);
  return uit;
}

/** feit → {adapters, bestandsleutels}, uit de toewijzingen in de engine. */
export function feitHerkomst() {
  const uit = new Map();
  for (const t of feittoewijzingen(ENGINEBESTAND)) {
    const vorig = uit.get(t.feit) || { adapters: [], bestandsleutels: [] };
    uit.set(t.feit, {
      adapters: [...new Set([...vorig.adapters, ...t.adapters])],
      bestandsleutels: [...new Set([...vorig.bestandsleutels, ...t.bestandsleutels])],
    });
  }
  if (!uit.has(GEBIEDSAGGREGATIE)) {
    uit.set(GEBIEDSAGGREGATIE, { adapters: [], bestandsleutels: [] });
  }
  return uit;
}

/* =================================================================== module */

/**
 * module → het bestand en de functie die haar uitvoert.
 *
 * `MODULES` draagt de functie zelf, dus `fn.name` is de werkelijke naam en
 * geen afspraak. Zes van de veertien staan in `modules.mjs` zelf; de rest komt
 * uit een eigen `module-*.mjs`, en welk bestand dat is, staat in de
 * importregel van `modules.mjs`.
 */
export function moduleBestanden() {
  const { code } = lees(MODULESBESTAND);
  const bindingen = new Map();
  for (const m of code.matchAll(/\bimport\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)) {
    const doel = m[2];
    for (const stuk of m[1].split(',')) {
      const naam = stuk.trim().split(/\s+as\s+/).pop().trim();
      if (naam) bindingen.set(naam, doel);
    }
  }
  const uit = new Map();
  for (const mod of MODULES) {
    const fnNaam = mod.fn?.name || null;
    const spec = fnNaam ? bindingen.get(fnNaam) : null;
    const bestand = spec
      ? relative(WORTEL, join(WORTEL, 'scripts', 'rapport', spec.replace(/^\.\//, '')))
      : MODULESBESTAND;
    uit.set(mod.sleutel, {
      sleutel: mod.sleutel,
      functie: fnNaam,
      bestand,
      lokaal: !spec,
      minimumset: Boolean(mod.minimumset),
      kern: mod.kern !== false,
    });
  }
  return uit;
}

/**
 * module → de feiten die zij LEEST.
 *
 * Twee gevallen, en het verschil is de reden dat `functieblok()` bestaat:
 *
 *   - de module staat in `modules.mjs`: lees ALLEEN haar eigen functielichaam.
 *     Bestandsbreed lezen zou alle zes modules in dat bestand dezelfde feiten
 *     geven, en dan hangt de vervolgstappenmodule aan PVGIS.
 *   - de module staat in een eigen bestand: lees dat bestand plus zijn
 *     importsluiting, want zij delegeert. `module-kansen.mjs` leest zelf geen
 *     enkel feit; `kansen/signalen.mjs` leest er dertien.
 *
 * `modules.mjs` wordt in die sluiting GESTOPT. Hij importeert elke module, dus
 * zonder die stop krijgt elke module de feiten van alle andere.
 */
export function moduleFeiten() {
  const vocab = feitvocabulaire();
  const uit = new Map();
  for (const [sleutel, info] of moduleBestanden()) {
    const stukken = [];
    if (info.lokaal) {
      const blok = info.functie ? functieblok(info.bestand, info.functie) : null;
      if (blok) stukken.push({ bestand: info.bestand, tekst: blok.body, waar: `${info.functie}()` });
    } else {
      for (const bestand of importsluiting(info.bestand, { stop: [MODULESBESTAND] })) {
        stukken.push({ bestand, tekst: lees(bestand).code, waar: bestand });
      }
    }
    const perFeit = new Map();
    for (const s of stukken) {
      for (const feit of feitverwijzingen(s.tekst)) {
        if (!vocab.has(feit)) continue;      // een lokale variabele is geen feit
        if (!perFeit.has(feit)) perFeit.set(feit, []);
        if (!perFeit.get(feit).includes(s.waar)) perFeit.get(feit).push(s.waar);
      }
    }
    uit.set(sleutel, { ...info, feiten: [...perFeit.keys()].sort(), vindplaats: Object.fromEntries(perFeit) });
  }
  return uit;
}

/**
 * module → de datasets die zij LEEST, uit haar eigen importsluiting.
 *
 * WAAROM DIT NAAST `moduleFeiten()` MOET STAAN. Twee modules halen hun inhoud
 * niet uit het feitenobject maar rechtstreeks uit een bestand:
 * `subsidiesModule` roept `laadPrijzen()` aan en `wetgevingModule` leest het
 * verplichtingenregister. Zonder deze lezing noemt de graaf die twee modules
 * bronloos, terwijl `BRONREGISTER` ze wél aan `rvo_subsidies` en
 * `wetten_overheid` hangt — en dan lijkt het register fout te staan terwijl de
 * graaf te weinig keek.
 */
export function moduleDatasets() {
  const uit = new Map();
  for (const [sleutel, info] of moduleBestanden()) {
    const paden = new Set();
    if (info.lokaal) {
      const blok = info.functie ? functieblok(info.bestand, info.functie) : null;
      if (blok) for (const p of datapaden(blok.body)) paden.add(p);
    } else {
      for (const bestand of importsluiting(info.bestand, { stop: [MODULESBESTAND] })) {
        for (const p of datapaden(lees(bestand).code)) paden.add(p);
      }
    }
    uit.set(sleutel, [...paden].sort());
  }
  return uit;
}

/* ================================================================= datasets */

/** Alle datasets op schijf: alles onder data/ plus het projectregister. */
export function datasets() {
  const uit = [];
  const loop = (map) => {
    for (const naam of readdirSync(map).sort()) {
      const p = join(map, naam);
      if (statSync(p).isDirectory()) { loop(p); continue; }
      if (!/\.(json|csv)$/.test(naam)) continue;
      uit.push(relative(WORTEL, p));
    }
  };
  loop(join(WORTEL, 'data'));
  if (existsSync(join(WORTEL, 'scripts', 'projecten.json'))) uit.push('scripts/projecten.json');
  return uit;
}

/** De paden die een bestand in een `writeFileSync` SCHRIJFT. */
export function schrijfpaden(relpad) {
  const { code, skelet } = lees(relpad);
  const bindingen = padbindingen(relpad);
  const uit = new Set();
  for (const m of code.matchAll(/\bwriteFileSync\s*\(/g)) {
    const vanaf = m.index + m[0].length;
    const tot = statementEinde(skelet, vanaf);
    const stuk = code.slice(vanaf, tot);
    for (const p of datapaden(stuk)) uit.add(p);

    /* De twee onrechtstreekse vormen, met de constantentabel van dit bestand:
         writeFileSync(UITVOERPAD, …)                 → een pad in een constante
         writeFileSync(resolve(uit, 'x.json'), …)      → een map in een constante
       Zonder deze twee wijst de keten voor elk ophaalscript de verkeerde kant
       op; zie de toelichting bij `padbindingen()`. */
    for (const [naam, pad] of bindingen) {
      const raakt = new RegExp(`\\b${naam}\\b`).test(stuk);
      if (!raakt) continue;
      if (/\.(json|csv)$/.test(pad)) { uit.add(pad); continue; }
      for (const b of stuk.matchAll(new RegExp(`\\b${naam}\\s*,\\s*['"]([^'"]+\\.(?:json|csv))['"]`, 'g'))) {
        uit.add(`${pad}/${b[1]}`);
      }
    }
  }
  return [...uit];
}

/**
 * Elk bestand dat door een ANDER bestand in deze repository wordt
 * geïmporteerd. Zo'n bestand is een BIBLIOTHEEK en geen script.
 *
 * Waarom dat onderscheid in een herbouwplan hoort: `engine.mjs`,
 * `initiatieven.mjs` en `netbeheerder-intelligence.mjs` lezen alle drie een
 * dataset, en zonder deze scheiding komen zij in het plan te staan als
 * "opdracht: node scripts/rapport/engine.mjs". Dat commando doet niets. Een
 * plan met drie stappen die niets doen, wordt niet gevolgd.
 */
let geimporteerdCache = null;
export function geimporteerdeBestanden() {
  if (geimporteerdCache) return geimporteerdCache;
  geimporteerdCache = new Set();
  for (const map of CODEMAPPEN) {
    for (const bestand of bestandenOnder(map, { metTests: true })) {
      for (const doel of eigenImports(bestand)) geimporteerdCache.add(doel);
    }
  }
  return geimporteerdCache;
}

/** Is dit bestand als script aan te roepen, of is het een bibliotheek? */
export function isScript(relpad) {
  return !geimporteerdeBestanden().has(relpad);
}

/**
 * Alle bestanden die een script SCHRIJFT, ook de niet-datasets.
 *
 * `sitemap.mjs` schrijft `sitemap.xml` en `robots.txt` en geen enkele dataset.
 * Zonder deze functie leest hij als een keuring — iets wat je mag overslaan —
 * terwijl hij juist na elke routewijziging moet draaien. Een sitemap die naar
 * verdwenen pagina's verwijst, is precies het soort stille fout waar deze
 * laag voor bestaat.
 */
export function uitvoerpaden(relpad) {
  const { code, skelet } = lees(relpad);
  const bindingen = padbindingen(relpad);
  const uit = new Set();
  for (const m of code.matchAll(/\bwriteFileSync\s*\(/g)) {
    const vanaf = m.index + m[0].length;
    const stuk = code.slice(vanaf, statementEinde(skelet, vanaf));
    for (const b of stuk.matchAll(/['"]([A-Za-z0-9/._-]+\.(?:json|csv|xml|txt|html))['"]/g)) {
      /* Een kale bestandsnaam zonder map wordt alleen geaccepteerd als hij
         geen .json of .csv is. Reden: `writeFileSync(resolve(wortel, 'data',
         'seo', 'routes.json'), …)` levert naast het volledige pad ook de kale
         naam `routes.json` op, en die zou als tweede uitvoerbestand in het
         plan belanden. De uitvoer in de wortel die wél zo geschreven wordt —
         `sitemap.xml`, `robots.txt` — draagt een andere extensie. */
      if (!b[1].includes('/') && /\.(json|csv)$/.test(b[1])) continue;
      uit.add(b[1]);
    }
    for (const [naam, pad] of bindingen) {
      if (new RegExp(`\\b${naam}\\b`).test(stuk) && /\.(json|csv|xml|txt|html)$/.test(pad)) uit.add(pad);
    }
  }
  return [...uit];
}

/**
 * Welke van deze datasets worden door een SCRIPT geschreven?
 *
 * WAAROM DIT HIER STAAT EN NIET BIJ DE AANROEPER. `test/hergebruik.test.mjs`
 * eist dat geen enkel bestand onder `scripts/sync/scheduler/` zelf door de
 * graaf loopt — `gelezen_door` of `geschreven_door` daar aanraken betekent dat
 * er een tweede graaflezing ontstaat die uiteen kan lopen met deze. De
 * aansluitstand in `scheduler/taken.mjs` heeft dit getal nodig om een echt
 * register te onderscheiden van een dataset die de bron alleen NOEMT, en
 * gebruikt daarvoor deze functie.
 */
export function geschrevenDoorEenScript(paden, graaf) {
  return (paden || []).filter((p) => (graaf?.datasets?.get(p)?.geschreven_door || []).length);
}

/**
 * dataset → wie hem leest en wie hem schrijft.
 *
 * Dit is de laag waarop cache-invalidatie rust: wie weet dat
 * `data/bewijs/vestigingen.json` door `bouw-routes.mjs` wordt gelezen en dat
 * dat script `data/seo/routes.json` schrijft, weet ook dat een nieuw
 * CBS-cijfer de routeset raakt en niet alleen een rapportage.
 */
export function datasetgebruik() {
  const bekend = new Set(datasets());
  const uit = new Map();
  const zorg = (pad) => {
    if (!uit.has(pad)) uit.set(pad, { dataset: pad, gelezen_door: [], geschreven_door: [], bestaat: bekend.has(pad) });
    return uit.get(pad);
  };
  for (const pad of bekend) zorg(pad);

  const isMap = (p) => existsSync(join(WORTEL, p)) && statSync(join(WORTEL, p)).isDirectory();

  for (const map of CODEMAPPEN) {
    for (const bestand of bestandenOnder(map)) {
      const { code } = lees(bestand);
      const geschreven = new Set(schrijfpaden(bestand));
      /* LEEST DIT BESTAND WERKELIJK VAN SCHIJF?
         GEMETEN VAL, gevonden door de eigen toets. `integratiebeheer.mjs`
         noemt drie datapaden in ECHTE strings — niet in commentaar, maar als
         `endpoint`-waarde in het bronregister:

             endpoint: 'data/bewijs/netbeheerders.json',

         Dat is data over een bestand en geen lezing ervan; dit bestand opent
         niets. Zonder deze controle staat het register als lezer in de graaf,
         en dan komt het als stap in een herbouwplan terecht. Een bestand dat
         geen enkele leesfunctie gebruikt, kan geen lezer zijn. */
      const leest = /\b(readFileSync|readdirSync|createReadStream|readFile)\s*\(/.test(code);
      /* De schrijfpaden MOETEN in deze verzameling, ook als het letterlijke
         pad nergens anders in het bestand staat. `haal-bewijs.mjs` schrijft
         `resolve(uit, 'vestigingen.json')` en noemt dat pad nergens voluit;
         zonder deze samenvoeging kent de graaf geen enkele PRODUCENT van de
         bewijsbestanden, en dan begint elk herbouwplan bij het hergenereren
         van pagina's uit precies de data die net verouderd bleek. */
      for (const pad of new Set([...datapaden(code), ...geschreven])) {
        const rij = zorg(pad);
        if (geschreven.has(pad)) {
          if (!rij.geschreven_door.includes(bestand)) rij.geschreven_door.push(bestand);
        } else if (leest && !rij.gelezen_door.includes(bestand)) rij.gelezen_door.push(bestand);
      }
      /* Een script dat een MAP opent, leest alles wat daaronder ligt. Zonder
         deze lus meldt de graaf vijftig inhoudsbestanden als dode kopie
         terwijl zij elke sector- en kennispagina vullen. */
      for (const dir of (leest ? datamappen(code, isMap) : [])) {
        for (const pad of bekend) {
          if (!pad.startsWith(`${dir}/`)) continue;
          const rij = zorg(pad);
          if (!rij.gelezen_door.includes(bestand)) rij.gelezen_door.push(bestand);
          rij.via_map = rij.via_map || [];
          if (!rij.via_map.includes(dir)) rij.via_map.push(dir);
        }
      }
    }
  }
  return uit;
}

/**
 * dataset → bron, uit het `bron`-veld IN de dataset zelf.
 *
 * De vertaling van een leesbare bronnaam naar een registersleutel gaat door
 * `sleutelVoor()` van de licentiepoort. Dat is met opzet dezelfde tabel die
 * het rapport gebruikt: een tweede vertaaltabel zou binnen een maand anders
 * luiden dan de eerste, en dan is er geen enkele plek meer waar het klopt.
 *
 * Een dataset zonder `bron`-veld, of met een bronnaam die de tabel niet kent,
 * komt terug met `bron: null` en een reden. Dat is een BEVINDING: een dataset
 * zonder herleidbare bron kan niemand verversen.
 */
export function datasetBronnen() {
  const uit = new Map();
  for (const pad of datasets()) {
    const levert = registerEndpointVoor(pad);
    if (!pad.endsWith('.json')) {
      uit.set(pad, {
        dataset: pad, bronnen: [], sleutels: levert ? [levert] : [], levert_bron: levert,
        bovenstrooms: [], soort: 'GEEN_HERKOMST',
        waarom: 'geen JSON; dit bestand draagt geen herkomstvelden',
      });
      continue;
    }
    const h = herkomstVan(pad);
    /* TWEE VERSCHILLENDE RELATIES, EN ZE WAREN DOOR ELKAAR GELOPEN.
       `data/bewijs/netbeheerders.json` IS de bron `netbeheerder_register` —
       het register noemt dat bestand als zijn endpoint. Tegelijk draagt het
       bestand twee BOVENSTROOMSE bronnen in zijn eigen velden
       (`bron_netbeheergebieden` en `bron_gemeentegrenzen`), en die tweede noemt
       CBS Gebiedsindelingen. Een lezing die alleen de bronvelden gebruikt,
       schreef dit bestand aan `cbs` toe — en dan zegt de graaf dat een nieuw
       CBS-vestigingscijfer de netbeheerdermodule raakt, terwijl die module van
       een heel ander bestand leeft.

       Wat deze dataset LEVERT gaat dus voor; wat hij heeft GEBRUIKT staat
       ernaast in `bovenstrooms`. */
    const bovenstrooms = h.sleutels.filter((s) => s !== levert);
    uit.set(pad, {
      dataset: pad,
      soort: h.soort,
      bronnen: h.bronnen,
      levert_bron: levert,
      bovenstrooms,
      sleutels: levert ? [levert] : h.sleutels,
      dubbelzinnig: h.dubbelzinnig,
      bron: levert || h.sleutels[0] || null,
      waarom: h.bronnen.length
        ? h.bronnen.map((b) => b.waarom).filter(Boolean).join('; ') || null
        : 'dit bestand noemt geen bron; het is redactie of configuratie en geen meting',
    });
  }
  return uit;
}

/**
 * Welke bron noemt dit pad als zijn eigen vindplaats?
 *
 * `BRONREGISTER[x].endpoint` is bij een bestandsbron geen URL maar een pad
 * ('data/bewijs/netbeheerders.json', of zelfs twee paden met een plus ertussen
 * bij `projecten_eigen`). Dat veld is DATA in het register en geen commentaar,
 * dus het mag gelezen worden.
 */
function registerEndpointVoor(pad) {
  for (const sleutel of bronsleutels()) {
    const ep = BRONREGISTER[sleutel].endpoint;
    if (typeof ep !== 'string' || /^https?:/.test(ep)) continue;
    if (ep.split('+').map((s) => s.trim()).includes(pad)) return sleutel;
  }
  return null;
}

/* ================================================================= pagina's */

/**
 * De paginalaag, uit de twee bestanden die haar werkelijk beschrijven.
 *
 * `routes.json` is het REGISTER: welke route bestaat, in welke staat, en op
 * welk bewijs die staat rust. `paginaclassificatie.json` is een METING van de
 * gegenereerde pagina's en dus een uitkomst, geen invoer — dat onderscheid
 * staat hier omdat iemand anders hem zou verwarren met een bron.
 */
export function paginalaag() {
  const routesPad = 'data/seo/routes.json';
  const klassePad = 'data/seo/paginaclassificatie.json';
  const uit = {
    routeregister: routesPad, classificatie: klassePad,
    routes: 0, per_staat: {}, per_subsoort: {}, bewijssleutels: {},
    geclassificeerd: 0, per_paginatype: {},
    bevindingen: [],
  };

  if (!existsSync(join(WORTEL, routesPad))) {
    uit.bevindingen.push({ code: 'P1', wat: `${routesPad} bestaat niet; de paginalaag is niet te meten` });
  } else {
    const reg = JSON.parse(readFileSync(join(WORTEL, routesPad), 'utf8'));
    uit.routes = (reg.routes || []).length;
    for (const r of reg.routes || []) {
      uit.per_staat[r.staat] = (uit.per_staat[r.staat] || 0) + 1;
      const sub = r.subsoort || r.soort || 'onbekend';
      uit.per_subsoort[sub] = (uit.per_subsoort[sub] || 0) + 1;
      for (const k of Object.keys(r.bewijs || {})) {
        uit.bewijssleutels[k] = (uit.bewijssleutels[k] || 0) + 1;
      }
    }
  }

  if (!existsSync(join(WORTEL, klassePad))) {
    uit.bevindingen.push({ code: 'P2', wat: `${klassePad} bestaat niet` });
  } else {
    const k = JSON.parse(readFileSync(join(WORTEL, klassePad), 'utf8'));
    uit.geclassificeerd = (k.paginas || []).length;
    for (const p of k.paginas || []) {
      uit.per_paginatype[p.paginatype] = (uit.per_paginatype[p.paginatype] || 0) + 1;
    }
  }
  return uit;
}

/* =================================================================== de graaf */

/**
 * De volle graaf: knopen, verbindingen en bevindingen.
 *
 * `bevindingen` is geen bijlage. Een graaf die een module noemt die niet
 * bestaat, of een bron die nergens hangt, moet dat ZEGGEN — dat zijn precies
 * de twee dingen die directie niet weet.
 */
export function bouwGraaf() {
  const bevindingen = [];

  /* ---- 0 · is de lezing zelf betrouwbaar? ---- */
  const gelezen = CODEMAPPEN.flatMap((m) => bestandenOnder(m));
  for (const b of gelezen) {
    if (!scanIsBetrouwbaar(lees(b))) {
      bevindingen.push({
        code: 'G0', ernst: 'BLOKKEREND', wat: b,
        waarom: 'de codelezer eindigt in dit bestand niet op accoladediepte nul; ' +
          'elke functiegrens erin is onbetrouwbaar en dus ook elke edge die eruit komt',
      });
    }
  }

  const adapters = bronAdapters();
  const herkomst = feitHerkomst();
  const modules = moduleFeiten();
  const gebruik = datasetgebruik();
  const dsBronnen = datasetBronnen();
  const modDatasets = moduleDatasets();

  /* ---- 1 · adapter → feit, en de omgekeerde index ---- */
  const feitVanAdapter = new Map();
  for (const [feit, h] of herkomst) {
    for (const a of h.adapters) {
      if (!feitVanAdapter.has(a)) feitVanAdapter.set(a, []);
      feitVanAdapter.get(a).push(feit);
    }
  }

  /* ---- 2 · bron → feiten → modules ---- */
  const perBron = new Map();
  for (const sleutel of bronsleutels()) {
    const reg = BRONREGISTER[sleutel];
    const eigenAdapters = adapters.get(sleutel) || [];
    const feiten = [...new Set(eigenAdapters.flatMap((a) => feitVanAdapter.get(a.functie) || []))];

    /* De bestandsbronnen lopen niet via een adapter maar via `lokaleBronnen()`.
       Welke datasets bij deze bron horen, komt uit het `bron`-veld van de
       dataset zelf (zie `datasetBronnen()`), en welk FEIT daaruit wordt gevuld
       staat in de engine. */
    const eigenDatasets = [...dsBronnen.values()]
      .filter((d) => (d.sleutels || []).includes(sleutel)).map((d) => d.dataset);
    const bestandsleutelsVanDataset = new Set();
    for (const [feit, h] of herkomst) {
      for (const bs of h.bestandsleutels) {
        /* `lokaleBronnen()` koppelt een sleutel aan een pad; die koppeling
           staat in de engine en wordt hier gelezen in plaats van herhaald. */
        const pad = lokaalpad(bs);
        if (pad && eigenDatasets.includes(pad)) {
          bestandsleutelsVanDataset.add(bs);
          if (!feiten.includes(feit)) feiten.push(feit);
        }
      }
    }

    const geraakteModules = [];
    for (const [msleutel, m] of modules) {
      const raak = m.feiten.filter((f) => feiten.includes(f));
      /* De tweede weg naar een module: niet via het feitenobject maar via een
         bestand dat de module zelf inleest. Zonder deze regel staan de
         subsidie- en wetgevingsmodule bronloos in de graaf. */
      const viaDataset = (modDatasets.get(msleutel) || []).filter((p) => {
        const d = dsBronnen.get(p);
        if (!d) return false;
        return d.levert_bron === sleutel || (d.bovenstrooms || []).includes(sleutel);
      });
      if (!raak.length && !viaDataset.length) continue;
      geraakteModules.push({
        module: msleutel,
        via_feiten: raak,
        via_datasets: viaDataset,
        minimumset: m.minimumset,
        kern: m.kern,
      });
    }

    /* Een dataset die deze bron levert en door een generator wordt gelezen,
       raakt de paginalaag. */
    const generatoren = [...new Set(eigenDatasets.flatMap((d) => gebruik.get(d)?.gelezen_door || []))]
      .filter((b) => b.startsWith('scripts/seo/'));

    /* DE DATASETS WAAROP DEZE BRON OOK HAD KUNNEN PASSEN.
       `sleutelVoor()` geeft de EERSTE passende registersleutel, en bij
       `data/bewijs/bedrijventerreinen.json` passen er twee ("IBIS …, aanbieder
       RVO" → rvo_subsidies vóór ibis, licentiepoort.mjs:61 vóór :64). De
       verliezer van die wedstrijd heet daarna "ongebruikt", en dat is een
       conclusie die op een patroonorde rust en niet op een meting. Daarom
       staat hij hier apart, zodat de bevinding dat voorbehoud kan noemen. */
    const ambiguToegerekend = [...dsBronnen.values()]
      .filter((d) => !(d.sleutels || []).includes(sleutel)
        && (d.bronnen || []).some((b) => (b.alle_passend || []).includes(sleutel)))
      .map((d) => d.dataset);

    perBron.set(sleutel, {
      bron: sleutel,
      naam: reg.naam,
      adapters: eigenAdapters,
      feiten: feiten.sort(),
      modules: geraakteModules.sort((a, b) => a.module.localeCompare(b.module)),
      datasets: eigenDatasets,
      generatoren,
      ambigu_toegerekend: ambiguToegerekend,
      /* De modules die de HANDLIJST aan deze bron hangt. Niet hetzelfde als
         `modules`: dat is wat de code laat zien. Het verschil draagt bevinding
         G2 en de kolom `alleen_in_register` van `drift()`. */
      register_modules: Object.keys(reg.modules || {}),
      register_gevolg: reg.gevolg,
      /* GEEN MODULE, GEEN DATASET, GEEN ADAPTER → niemand gebruikt deze bron.
         Dat is waardevolle informatie en geen fout: zo'n bron kost niets om
         uit te zetten, en hoeft dus ook niet verse data te hebben. */
      ongebruikt: eigenAdapters.length === 0 && eigenDatasets.length === 0 && geraakteModules.length === 0,
    });
  }

  /* ---- 3 · bevindingen over de graaf zelf ---- */
  const moduleSleutels = new Set(MODULES.map((m) => m.sleutel));
  for (const [sleutel, info] of perBron) {
    for (const m of info.modules) {
      /* Deze lus kan per constructie geen onbekende module noemen — de
         modulelijst IS de bron van deze knopen. De controle staat er omdat de
         graaf straks ook met de hand aangevulde kanten kan krijgen, en dan
         moet hij hier knallen en niet in een rapportage. */
      if (!moduleSleutels.has(m.module)) {
        bevindingen.push({
          code: 'G1', ernst: 'BLOKKEREND', wat: `${sleutel} → ${m.module}`,
          waarom: `de graaf noemt module '${m.module}', maar modules.mjs kent die niet`,
        });
      }
    }
  }

  /* ---- G2 · een bron die de CODE niet leest ----
     DIT WAS ÉÉN REGEL EN DAT WAS VERKEERD ADVIES. De eerste versie zette onder
     elke ongebruikte bron "uitschakelen is administratie; verversen is
     zinloos". Voor `wetten_overheid` is dat aantoonbaar onjuist: de handlijst
     hangt module `wetgeving` aan die bron, en die module leest
     `data/wetgeving/verplichtingen.json` via haar eigen loader
     (`beoordeelVerplichtingen(feiten, ctx)` → `laadVerplichtingen()`, gemeten
     30 november 2026). Dat bestand noemt zelf geen bron, dus de graaf KAN die
     lijn niet zien — en een graaf die wat hij niet ziet tot "zinloos"
     verklaart, geeft advies over een bron die in elk rapport meedraait.

     Daarom wordt het oordeel nu opgebouwd uit wat er werkelijk is gemeten: de
     code leest hem niet, en daarnaast — indien van toepassing — dat de
     handlijst hem wél aan een module hangt, of dat een registerpatroon hem bij
     een dataset in de wedstrijd om `sleutelVoor()` heeft laten verliezen. */
  for (const [sleutel, info] of perBron) {
    if (!info.ongebruikt) continue;
    const handPaden = [...new Set(info.register_modules.flatMap((m) => modDatasets.get(m) || []))];
    const bronloosPad = handPaden.filter((p) => !dsBronnen.get(p)?.bron);
    const delen = [`${info.naam} wordt door geen enkele adapter, module of dataset in de `
      + 'rapportageketen gelezen; dat is gemeten met deze graaf en niet overgenomen.'];
    let ernst = 'MELDING';

    if (info.register_modules.length) {
      ernst = 'AANDACHT';
      delen.push(`De handlijst in integratiebeheer.mjs hangt hem wél aan module `
        + `${info.register_modules.join(', ')}`
        + (handPaden.length
          ? `, en die module leest ${handPaden.join(', ')} zelf in — buiten het feitenobject om`
            + (bronloosPad.length
              ? `. ${bronloosPad.join(', ')} noemt in zijn eigen velden geen bron, en daarom is die lijn `
                + 'statisch niet te zien'
              : '')
          : '')
        + '. "Verversen is zinloos" geldt hier dus NIET: wat in dat bestand staat, staat in het rapport.');
    }

    if (info.ambigu_toegerekend.length) {
      ernst = 'AANDACHT';
      delen.push(`De bronnaam in ${info.ambigu_toegerekend.join(', ')} past óók op deze bron; `
        + 'sleutelVoor() rekent dat bestand aan de eerste passende sleutel toe (zie G4). Zolang die '
        + 'dubbelzinnigheid bestaat, rust "ongebruikt" hier op een patroonorde en niet op een meting.');
    }

    if (ernst === 'MELDING') {
      delen.push('De handlijst noemt ook geen module. Uitschakelen is daarmee administratie, en '
        + 'verse data heeft vandaag geen afnemer in deze repository.');
    }

    bevindingen.push({ code: 'G2', ernst, wat: sleutel, waarom: delen.join(' ') });
  }

  /* ---- datasets: alleen de gevallen die ergens over gáán ----
     Een bestand zonder bron EN zonder meetdatum is redactie of configuratie.
     Dat is geen bevinding: `data/inhoud/**` is met de hand geschreven tekst en
     heeft geen meetmoment. Een eerste versie van deze lus meldde die vijftig
     bestanden allemaal, en dan leest niemand de drie regels die er wél over
     gaan. Gemeld wordt dus:
       G3  een bron die niet naar het register te herleiden is
       G4  een bronnaam waar twee registerpatronen op passen
       G6  een dataset die niemand leest en niemand schrijft */
  for (const d of dsBronnen.values()) {
    const g = gebruik.get(d.dataset);
    const gelezen = g?.gelezen_door?.length || 0;
    for (const b of d.bronnen) {
      if (b.dubbelzinnig) {
        bevindingen.push({
          code: 'G4', ernst: 'AANDACHT', wat: d.dataset,
          waarom: `het veld \`${b.veld}\` noemt "${b.naam}"; daar passen ${b.alle_passend.length} patronen ` +
            `uit BRONSLEUTEL op (${b.alle_passend.join(', ')}) en sleutelVoor() geeft de eerste. ` +
            'Zolang dat zo is, wordt deze dataset aan de verkeerde bron toegerekend.',
        });
      }
      if (!b.sleutel && !b.eigen) {
        bevindingen.push({
          code: 'G3', ernst: gelezen ? 'AANDACHT' : 'MELDING', wat: d.dataset,
          waarom: `${b.waarom} (veld \`${b.veld}\`: "${b.naam}")` +
            (gelezen ? `; dit bestand wordt gelezen door ${g.gelezen_door.join(', ')}` : ''),
        });
      }
    }
    if (!gelezen && !g?.geschreven_door?.length && g?.bestaat) {
      bevindingen.push({
        code: 'G6', ernst: 'MELDING', wat: d.dataset,
        waarom: 'geen enkel script leest of schrijft dit bestand',
      });
    }
  }

  for (const [msleutel, m] of modules) {
    if (m.feiten.length) continue;
    if ((modDatasets.get(msleutel) || []).some((p) => dsBronnen.get(p)?.bron)) continue;
    bevindingen.push({
      code: 'G5', ernst: 'MELDING', wat: msleutel,
      waarom: `module '${msleutel}' leest geen enkel feit uit een bron; haar inhoud komt uit ` +
        'de aanvraag, uit een eigen bestand of uit vaste tekst. Geen enkele bronwijziging raakt haar.',
    });
  }

  return {
    bronnen: perBron,
    modules,
    adapters,
    feiten: herkomst,
    kansen: REGELS.map((r) => ({ sleutel: r.sleutel, naam: r.naam })),
    datasets: gebruik,
    datasetbronnen: dsBronnen,
    paginalaag: paginalaag(),
    bevindingen,
  };
}

/**
 * De padtabel van `lokaleBronnen()`, GELEZEN uit de engine.
 *
 * Deze functie bestaat zodat hier geen tweede lijst paden staat. `lokaleBronnen()`
 * in engine.mjs draagt een object `{ sleutel: pad }`; dat lezen wij één keer en
 * onthouden wij.
 */
let padtabel = null;
export function lokaalpad(sleutel) {
  if (!padtabel) {
    padtabel = new Map();
    const blok = functieblok(ENGINEBESTAND, 'lokaleBronnen');
    if (blok) {
      for (const m of blok.body.matchAll(/([A-Za-z_$][\w$]*)\s*:\s*['"]((?:data|scripts)\/[^'"]+)['"]/g)) {
        padtabel.set(m[1], m[2]);
      }
    }
  }
  return padtabel.get(sleutel) || null;
}

/* ========================================================== register tegen code */

/**
 * De handlijst tegen de code.
 *
 * `BRONREGISTER[x].modules` is met de hand bijgehouden en draagt per module
 * ook het GEVOLG (MODULE_LEEG, DEGRADEERT, …) — kennis die uit de code niet af
 * te lezen is en die dus moet blijven. Wat hier gemeten wordt, is of de twee
 * lijsten nog over dezelfde modules praten.
 *
 * Een verschil is GEEN fout. `alleen_in_code` betekent dat de code een feit
 * van deze bron leest zonder dat het register het gevolg heeft beschreven;
 * `alleen_in_register` betekent dat het register een module noemt die het feit
 * niet meer leest. Het eerste is werk voor de beheerder, het tweede is
 * opruimen — en zonder deze vergelijking merkt niemand het verschil.
 */
export function drift(graaf = bouwGraaf()) {
  const uit = [];
  for (const [sleutel, info] of graaf.bronnen) {
    const inCode = new Set(info.modules.map((m) => m.module));
    const inRegister = new Set(Object.keys(BRONREGISTER[sleutel].modules || {}));
    const alleenCode = [...inCode].filter((m) => !inRegister.has(m)).sort();
    const alleenRegister = [...inRegister].filter((m) => !inCode.has(m)).sort();
    if (!alleenCode.length && !alleenRegister.length) continue;
    uit.push({
      bron: sleutel,
      naam: info.naam,
      in_code: [...inCode].sort(),
      in_register: [...inRegister].sort(),
      alleen_in_code: alleenCode,
      alleen_in_register: alleenRegister,
      gevolg_in_register: BRONREGISTER[sleutel].gevolg,
    });
  }
  return uit;
}

/** Hoeveel bronnen draagt het register, en hoeveel daarvan hangt ergens? */
export function samenvatting(graaf = bouwGraaf()) {
  const bronnen = [...graaf.bronnen.values()];
  /* Een module hangt aan een bron zodra ÉÉN bron haar noemt — via een feit of
     via een bestand. Deze telling leest dus de graaf terug en herhaalt de
     regel niet, anders staan subsidies en wetgeving hier als bronloos terwijl
     de graaf ze twee regels hoger wel noemt. */
  const metBron = new Set(bronnen.flatMap((b) => b.modules.map((m) => m.module)));
  return {
    bronnen: bronnen.length,
    bronnen_met_adapter: bronnen.filter((b) => b.adapters.length).length,
    bronnen_met_module: bronnen.filter((b) => b.modules.length).length,
    bronnen_ongebruikt: bronnen.filter((b) => b.ongebruikt).length,
    /* "Ongebruikt" is niet in alle gevallen hetzelfde woord waard. Een bron die
       de handlijst aan een module hangt (wetten_overheid → wetgeving), of die
       bij een dataset de patroonwedstrijd van `sleutelVoor()` heeft verloren
       (ibis bij bedrijventerreinen.json), is ongebruikt MET VOORBEHOUD. Zonder
       deze splitsing absorbeert één getal twee verschillende dingen. */
    bronnen_ongebruikt_met_voorbehoud: bronnen
      .filter((b) => b.ongebruikt && (b.register_modules.length || b.ambigu_toegerekend.length))
      .map((b) => b.bron),
    bronnen_ongebruikt_hard: bronnen
      .filter((b) => b.ongebruikt && !b.register_modules.length && !b.ambigu_toegerekend.length).length,
    modules: graaf.modules.size,
    modules_zonder_bron: [...graaf.modules.keys()].filter((m) => !metBron.has(m)),
    kansen: graaf.kansen.length,
    datasets: [...graaf.datasets.values()].filter((d) => d.bestaat).length,
    datasets_ongelezen: [...graaf.datasets.values()].filter((d) => d.bestaat && !d.gelezen_door.length && !d.geschreven_door.length).map((d) => d.dataset),
    routes: graaf.paginalaag.routes,
    routes_index: graaf.paginalaag.per_staat.INDEX || 0,
    bevindingen: graaf.bevindingen.length,
    rapport_valt_om: bronnen.filter((b) => b.register_gevolg === GEVOLG.RAPPORT_VALT_OM).map((b) => b.bron),
  };
}
