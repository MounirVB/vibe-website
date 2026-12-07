/* ============================================================================
   PSEO — OVERLAP EN KANNIBALISATIE, GEMETEN TEGEN ALLE BESTAANDE PAGINA'S
   ----------------------------------------------------------------------------
   Deze module meet één ding: botst een KANDIDAATPAGINA met wat er al staat?
   Zij beslist niets. `besluit.mjs` gebruikt haar uitkomsten.

   WAAR HIERONDER '448 BESTAANDE PAGINA'S' STAAT, IS DAT DE KALIBRATIESTAND VAN
   3 DECEMBER 2026 EN NIET DE HUIDIGE OMVANG. Het corpus zelf wordt bij elke run
   geteld — `bestaandePaginas()` leest data/seo/paginaclassificatie.json — en het
   is sindsdien gegroeid: op 5 december 2026 kwamen er twee onderwerppagina's
   bij. De DREMPELS hieronder zijn op die 448 gekalibreerd en dat getal hoort bij
   de kalibratie te blijven staan; een uitspraak die een lezer te zien krijgt,
   telt het corpus zelf. Dat onderscheid staat hier omdat de twee anders stil
   uiteenlopen, en dat is op 5 december precies gebeurd in de reden van P2 en P3.

   WAAROM DIT BESTAAT, EN WAAROM MET DEZE GETALLEN.

   In deze repository is al één keer een geografische SEO-as gebouwd en
   gemeten: 349 regiopagina's leverden 29 klikken op 4.014 vertoningen, en de
   hele niet-merkopbrengst van dat kwartaal was 3 klikken (GSC-export
   2026-11-29, vastgelegd in de kennislaag onder
   `vibe-seo-geografische-as-weerlegd`). Die pagina's RANKEN — 27 ervan haalden
   hun enige klik vanaf positie 1,0 tot 7,8. Het was dus geen kwaliteitsgebrek
   maar een vraagprobleem.

   Dat is de reden dat deze module geen nieuwe maatstaf bedenkt. Zij neemt de
   maatstaf die de repository al handhaaft — poort 11 in `scripts/seo/audit.mjs`
   — en zet daar een STRENGERE drempel naast voor pagina's die nog niet
   bestaan. De definitie blijft gelijk; alleen de grens verschuift, en alleen
   voor nieuw werk.

   DE DEFINITIE IS LETTERLIJK DIE VAN POORT 11
     tekst = de inhoud van <main>, zonder script/style/tags/entiteiten
     woorden = die tekst in kleine letters, op witruimte gesplitst
     shingles = elke reeks van VIJF opeenvolgende woorden
     jaccard = |A ∩ B| / |A ∪ B|
     dekking = |A ∩ B| / |de kleinste van de twee|

   Afwijken zou twee verschillende cijfers voor hetzelfde begrip opleveren, en
   dan weet niemand meer welke van de twee de release tegenhoudt. De toets
   `overlap.test.mjs` houdt de definitie vast op het getal dat poort 11 zelf
   rapporteert.

   GEMETEN OP 2026-11-30, worktree vibe-wt-fase0, HEAD 6f78f89:
     `node scripts/seo/audit.mjs` → poort 11:
     92.665 paren · drempel jaccard 0,6 · hoogste 0,5588 (marge 0,0412) ·
     hoogste dekking 72,2 %.

   DAAROM IS 0,6 DE VERKEERDE GRENS VOOR EEN NIEUWE PAGINA. De 349 pagina's
   die aantoonbaar niets opbrachten, zitten met 0,5588 netjes ONDER die
   drempel. Een nieuwe pagina die op 0,55 uitkomt, is dus precies zo'n pagina —
   groen bij poort 11 en zonder opbrengst. De drempel voor nieuw werk volgt uit
   twee gemeten populaties in dit corpus zelf; zie `PILOTDREMPEL`.
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..', '..');
export const CLASSIFICATIEPAD = join(WORTEL, 'data', 'seo', 'paginaclassificatie.json');

/* ============================================================================
   DE DREMPELS KOMEN UIT POORT 11 ZELF EN STAAN HIER NIET MEER ALS GETAL
   ----------------------------------------------------------------------------
   HIER STONDEN `5`, `0.6` EN `0.85` ALS LITERALEN, een tweede keer naast
   dezelfde drie getallen in de body van poort 11 van scripts/seo/audit.mjs. Er
   was geen koppeling: wie de drempel daar verlaagde, liet deze laag op de oude
   waarde staan en kreeg twee antwoorden op één vraag. Dat is de dubbeling die
   §1 verbiedt en die §24 bedoelt met "gebruik de bestaande poorten".

   audit.mjs exporteert nu `POORT11_DREMPELS`; deze module leest hem. De GEMETEN
   kalibratiewaarden hieronder blijven hier staan, want die horen bij het corpus
   van deze engine en niet bij de drempel zelf.
   ========================================================================== */
import { POORT11_DREMPELS } from '../audit.mjs';

/** De shinglelengte van poort 11. Niet instelbaar: een andere lengte geeft een
    ander cijfer voor hetzelfde begrip. */
export const SHINGLELENGTE = POORT11_DREMPELS.shingelengte;

/** De drempels van poort 11, met de meting waaruit zij komen. */
export const POORT11 = Object.freeze({
  jaccard: POORT11_DREMPELS.jaccard,
  dekking: POORT11_DREMPELS.dekking,
  gemeten_hoogste_jaccard: 0.5588,
  gemeten_hoogste_dekking: 0.722,
  gemeten_paren: 92665,
  gemeten_op: '2026-11-30',
  gemeten_met: 'node scripts/seo/audit.mjs, poort 11, worktree vibe-wt-fase0 HEAD 6f78f89, '
    + 'op 2026-11-30 opnieuw bevestigd met node scripts/seo/pseo/kalibratie.mjs stap 1 op de '
    + 'HEADs 623ea9d en 0e336ea: 92.665 paren, hoogste jaccard 0,5588, hoogste dekking 72,2 %',
});

/* ============================================================================
   DE DREMPEL VOOR EEN NIEUWE PAGINA — DRIE POPULATIES EN EEN LEGE BAND ERTUSSEN
   ----------------------------------------------------------------------------
   Alle ZES bandwaarden hieronder worden door `kalibratie.mjs` stap 5 uit het
   corpus zelf nagerekend — het script noemt het aantal en elke afwijking bij
   naam — en `overlap.test.mjs` vergelijkt daarnaast elke grens met zijn band.
   Verander geen getal zonder die twee opnieuw te draaien.

   (Tot 2026-11-30 werden er vijf nagerekend: `weerlegde_as_min_dekking` had
   geen grendel en was dus vrij te verzinnen zonder dat iets rood werd.)

   Gemeten met `kalibratie.mjs` op 2026-11-30, per pagina de HOOGSTE overlap met
   een andere pagina in dezelfde groep:

     A · EIGEN ONDERWERP, 67 van de 83 pagina's (alles behalve gemeente, regio,
         de zestien doorverwijsstubs en de zestien projectpagina's)
           hoogste jaccard 0,0780 · hoogste dekking 0,1679
     B · DE ENE SJABLOONFAMILIE DIE DEZE SITE HEEFT, de 16 projectpagina's
           laagste jaccard 0,2594 · laagste dekking 0,4908
     C · DE WEERLEGDE GEOGRAFISCHE AS, 337 gemeentepagina's
           laagste jaccard 0,3539 · laagste dekking 0,5375

   De scheiding is exact: boven 0,16 staan PRECIES 16 van de 83 pagina's met een
   eigen onderwerp, en dat zijn precies de zestien projectpagina's. Tussen
   0,0780 en 0,2594 ligt geen enkele bestaande pagina. `kalibratie.mjs` toetst
   die zuiverheid elke keer opnieuw: komt er een tweede sjabloonfamilie bij, dan
   staat er een ander paginatype boven de grens en faalt de kalibratie.

   DE DREMPEL IS HET MIDDEN VAN DIE LEGE BAND, naar beneden afgerond op twee
   decimalen. Dat is geen factor en geen voorkeur: hij classificeert alle 83
   bestaande pagina's precies zoals de repository ze zelf indeelt — 67 met een
   eigen onderwerp, 16 als familie — en hij zit ruim onder de laag die
   aantoonbaar 29 klikken opbracht.

     jaccard  (0,0780 + 0,2594) / 2 = 0,1687  → 0,16
     dekking  (0,1679 + 0,4908) / 2 = 0,3294  → 0,32

   Eerst stond hier 0,22 met als grond "de helft van de ondergrens van de
   weerlegde band". Dat getal werkte, maar de FACTOR TWEE was van mij en niet
   gemeten. Deze versie rust volledig op de twee populaties.
   -------------------------------------------------------------------------- */
export const PILOTDREMPEL = Object.freeze({
  /* populatie A — pagina's met een eigen onderwerp, zonder de sjabloonfamilie */
  eigen_onderwerp_max_jaccard: 0.0780,
  eigen_onderwerp_max_dekking: 0.1679,
  /* populatie B — de zestien projectpagina's */
  sjabloonfamilie_min_jaccard: 0.2594,
  sjabloonfamilie_min_dekking: 0.4908,
  /* populatie C — de weerlegde geografische as */
  /* HERMETEN OP 30 NOVEMBER 2026, nadat de conversiebelofte veranderde.
     Het gedeelde conversieblok beloofde "u hoort binnen twee werkdagen van
     ons"; sinds de automatische uitgifte is gemeten, belooft het "u krijgt de
     rapportage direct, achter een persoonlijke link". Dat is ruim twintig
     tekens korter en bevat andere woorden, dus verschuift de overlap tussen
     twee pagina's die het blok delen.

     De verschuiving is klein en in de goede richting: minder gedeelde tekst
     is minder overlap. `kalibratie.mjs` wees beide waarden aan met de nieuwe
     meting erbij; dit zijn die metingen. Was 0.3539 en 0.5375. */
  weerlegde_as_min_jaccard: 0.3523,
  weerlegde_as_min_dekking: 0.5359,

  /* de grenzen: het midden van de lege band tussen A en B */
  jaccard: 0.16,
  dekking: 0.32,

  /* Hoeveel feiten moet een pagina dragen die NERGENS in de 448 bestaande
     pagina's letterlijk voorkomen. Drie, omdat twee feiten ook een bijvangst
     van één bron kunnen zijn; bij drie is er een onderwerp. Dit getal is een
     KEUZE en geen meting, en staat hier zo benoemd. */
  min_eigen_feiten: 3,

  gemeten_op: '2026-11-30',
  gemeten_met: 'node scripts/seo/pseo/kalibratie.mjs. Op 2026-11-30 driemaal gedraaid, op de '
    + 'opeenvolgende HEADs 6f78f89, 623ea9d en 0e336ea, met dezelfde uitkomst. Die sha\'s zijn een '
    + 'datering en geen voorwaarde: kalibratie.mjs rekent elk getal hier bij elke run opnieuw na '
    + 'en faalt bij afwijking.',
});

/* ------------------------------------------------------------------ inlezen */

let _classificatie = null;
let _paginas = null;
let _shingles = null;
let _corpustekst = null;

export function classificatie(pad = CLASSIFICATIEPAD) {
  if (!_classificatie) _classificatie = JSON.parse(readFileSync(pad, 'utf8'));
  return _classificatie;
}

/** Alleen voor toetsen die een ander corpus willen laten lezen. */
export function herlaad() {
  _classificatie = null;
  _paginas = null;
  _shingles = null;
  _corpustekst = null;
}

/** De bestaande pagina's uit de classificatie, met hun bestand op schijf. */
export function bestaandePaginas() {
  if (!_paginas) {
    _paginas = classificatie().paginas.filter((p) => p.bestand);
  }
  return _paginas;
}

/* ----------------------------------------------------------------- meetlat */

export function mainVan(html) {
  const m = String(html).match(/<main\b[^>]*>([\s\S]*)<\/main>/i);
  return m ? m[1] : '';
}

export function tekstVan(html) {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;|&#\d+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function woorden(tekst) {
  return String(tekst).toLowerCase().split(' ').filter(Boolean);
}

export function shingles(tekst, n = SHINGLELENGTE) {
  const w = Array.isArray(tekst) ? tekst : woorden(tekst);
  const set = new Set();
  for (let i = 0; i + n <= w.length; i++) set.add(w.slice(i, i + n).join(' '));
  return set;
}

/** De shingles van de inhoud van <main>, zoals poort 11 ze maakt. */
export function shinglesVanHtml(html, n = SHINGLELENGTE) {
  return shingles(tekstVan(mainVan(html)), n);
}

export function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  const klein = a.size < b.size ? a : b;
  const groot = a.size < b.size ? b : a;
  let gedeeld = 0;
  for (const s of klein) if (groot.has(s)) gedeeld += 1;
  return gedeeld / (a.size + b.size - gedeeld);
}

export function dekking(a, b) {
  if (!a.size || !b.size) return 0;
  const klein = a.size < b.size ? a : b;
  const groot = a.size < b.size ? b : a;
  let gedeeld = 0;
  for (const s of klein) if (groot.has(s)) gedeeld += 1;
  return gedeeld / klein.size;
}

/* -------------------------------------------------------------- het corpus */

/**
 * De shingleverzameling van elke bestaande pagina, één keer gebouwd.
 *
 * Poort 11 slaat paren over waarvan één kant minder dan 40 shingles heeft; die
 * ondergrens hoort bij een PAARVERGELIJKING tussen twee gepubliceerde
 * pagina's. Hier wordt een kandidaat tegen het hele corpus gezet, en dan is
 * een korte bestaande pagina juist gevaarlijk: een doorverwijsstub van veertig
 * woorden kan volledig in een kandidaat zitten. Daarom bewaart deze functie
 * alles en laat `hoogsteOverlap()` de keuze aan de aanroeper.
 */
export function corpusShingles({ wortel = WORTEL } = {}) {
  if (!_shingles) {
    _shingles = new Map();
    for (const p of bestaandePaginas()) {
      const pad = join(wortel, p.bestand);
      if (!existsSync(pad)) continue;
      _shingles.set(p.url, shinglesVanHtml(readFileSync(pad, 'utf8')));
    }
  }
  return _shingles;
}

/**
 * Alle zichtbare tekst van alle bestaande pagina's, in kleine letters, als één
 * string. Hiermee is te meten of een FEIT ergens al staat.
 *
 * Dit is bewust de hele <main> en niet alleen de metavelden: een feit dat in
 * een alinea op een bestaande pagina staat, is niet nieuw, ook al staat het
 * niet in de titel. De classificatie leest met opzet alleen de metavelden —
 * daar gaat het om SIGNALEN, hier om HERHALING, en dat is een andere vraag.
 */
export function corpusTekst({ wortel = WORTEL } = {}) {
  if (_corpustekst === null) {
    const delen = [];
    for (const p of bestaandePaginas()) {
      const pad = join(wortel, p.bestand);
      if (!existsSync(pad)) continue;
      delen.push(tekstVan(mainVan(readFileSync(pad, 'utf8'))).toLowerCase());
    }
    _corpustekst = delen.join('  ');
  }
  return _corpustekst;
}

/**
 * De bestaande pagina waarmee deze kandidaat het meest overlapt.
 *
 * @param {Set<string>} kandidaatShingles
 * @param {object} [opties]
 * @param {number} [opties.minShingles] bestaande pagina's met minder shingles
 *        worden overgeslagen. 0 = alles meenemen.
 * @param {Map<string,Set<string>>} [opties.extra] shingleverzamelingen die niet
 *        in de classificatie staan maar wel meetellen. Hiermee worden
 *        KANDIDATEN ONDERLING vergeleken: zonder dat zou een familie van
 *        negenendertig pagina's met dezelfde opbouw er allemaal doorkomen,
 *        want geen van hen lijkt op een BESTAANDE pagina.
 * @returns {{url: string|null, jaccard: number, dekking: number, paren: number}}
 */
export function hoogsteOverlap(kandidaatShingles, { wortel = WORTEL, minShingles = 0, extra = null } = {}) {
  let hoogste = { url: null, jaccard: 0, dekking: 0, paren: 0 };
  let hoogsteDekking = { url: null, dekking: 0 };
  const bron = extra
    ? new Map([...corpusShingles({ wortel }), ...extra])
    : corpusShingles({ wortel });
  for (const [url, set] of bron) {
    if (set.size < minShingles) continue;
    hoogste.paren += 1;
    const j = jaccard(kandidaatShingles, set);
    const d = dekking(kandidaatShingles, set);
    if (j > hoogste.jaccard) hoogste = { ...hoogste, url, jaccard: j, dekking: d };
    if (d > hoogsteDekking.dekking) hoogsteDekking = { url, dekking: d };
  }
  return {
    url: hoogste.url,
    jaccard: hoogste.jaccard,
    dekking: hoogste.dekking,
    paren: hoogste.paren,
    hoogste_dekking_url: hoogsteDekking.url,
    hoogste_dekking: hoogsteDekking.dekking,
  };
}

/**
 * Welke van deze feiten komen NERGENS in het bestaande corpus voor?
 *
 * Een feit is een korte, letterlijke tekst: een naam, een bedrag, een
 * artikelnummer, een statusregel. De vergelijking is letterlijk en in kleine
 * letters — geen synonymie, geen stemming. Dat is streng in de juiste
 * richting: wie twijfelt of een feit nieuw is, krijgt hier 'niet nieuw' te
 * horen zolang de letters al ergens staan.
 */
export function feitenNietElders(feiten, { wortel = WORTEL } = {}) {
  const corpus = corpusTekst({ wortel });
  const uit = [];
  for (const f of feiten) {
    const t = String(f).toLowerCase().replace(/\s+/g, ' ').trim();
    if (!t) continue;
    if (!corpus.includes(t)) uit.push(String(f));
  }
  return uit;
}

/* ------------------------------------------------------- kannibalisatie */

/**
 * Het KERNSIGNAAL van een pagina: de velden waarop een zoekmachine haar
 * onderwerp bepaalt. Dezelfde velden die `classificeer.mjs` gebruikt om het
 * paginatype en het product af te leiden — titel, h1, beschrijving — plus de
 * intentie die daar al uit is afgeleid. Niet de body: twee pagina's met
 * dezelfde kop botsen in de zoekresultaten, ook als hun alinea's verschillen.
 */
export function kernsignaal(p) {
  return [p.titel, p.h1, p.beschrijving, p.intentie_primair]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Kannibaliseert deze kandidaat een bestaande pagina?
 *
 * DRIE REGELS, elk afzonderlijk fataal.
 *
 * 1 · DE URL BESTAAT AL. Dan is het geen nieuwe pagina maar een herschrijving,
 *     en dat is een ander besluit met een ander risico.
 *
 * 2 · DEZELFDE DRIEHOEK rapportagetype × geografieniveau × geografienaam. Dit
 *     is de regel die de geografische as afgrendelt: een kandidaat over
 *     gemeente Arnhem met rapportagetype `gebiedsrapportage` is hetzelfde
 *     aanbod op hetzelfde gebied als /regios/gelderland/arnhem. Dat die
 *     bestaande pagina slecht presteert, is geen argument om er een tweede
 *     naast te zetten.
 *
 *     DEZE REGEL GELDT ALLEEN OP EEN ECHT GEBIEDSNIVEAU — provincie, gemeente,
 *     plaats of terrein. Op niveau `land` draagt elke nationale pagina de naam
 *     'Nederland' (gemeten: /kennis/netcongestie-uitgelegd en
 *     /systeem-energieopslag hebben beide niveau land, naam Nederland). Daar is
 *     het gebied niet het onderscheid maar de ENTITEIT, en dan zou deze regel
 *     elke nationale kandidaat weigeren om een reden die niets met zijn
 *     onderwerp te maken heeft. Voor die gevallen beslist regel 3.
 *
 * 3 · HETZELFDE KERNSIGNAAL. Jaccard over drieWOORDreeksen van titel, h1,
 *     beschrijving en intentie. Drie en niet vijf: een titel is kort, en met
 *     vijfwoordreeksen heeft een titel van zeven woorden maar drie shingles —
 *     dan bepaalt één woord verschil de uitkomst.
 */

/** De gebiedsniveaus waarop regel 2 geldt. `land` en `geen` staan er niet in. */
export const GEBIEDSNIVEAUS = new Set(['provincie', 'gemeente', 'plaats', 'terrein']);

/* ----------------------------------------------------------------------------
   DE DREMPEL VOOR REGEL 3, GEMETEN MET `kalibratie.mjs` OP 2026-11-30.

   Twee verdelingen, elk de HOOGSTE kernsignaal-jaccard per pagina binnen haar
   eigen groep — want een kandidaat wordt tegen het hele corpus gezet en de
   poort kijkt naar de hoogste treffer:

     EIGEN ONDERWERP   83 pagina's (alles behalve gemeente, regio en de zestien
                       doorverwijsstubs): min 0,0308 · mediaan 0,0508 ·
                       p95 0,1967 · max 0,4130 (/project-van-beethovenstraat ↔
                       /project-ketsheuvel, twee zonnedakprojecten op een
                       wooncomplex — die lijken ook echt op elkaar).
     ZELFDE ONDERWERP  337 gemeentepagina's: min 0,4082 · mediaan 0,5349 ·
                       max 0,5833.

   De drempel is het midden van die band: (0,1967 + 0,4082) / 2 = 0,3025,
   afgerond op 0,30. Hij ligt dus boven wat 95 % van de pagina's met een eigen
   onderwerp haalt, en onder het laagste paar van de laag waarvan gemeten is
   dat zij één onderwerp in 337 jassen is.
   -------------------------------------------------------------------------- */
export const KERNSIGNAAL_DREMPEL = 0.30;
export const KERNSIGNAAL_SHINGLELENGTE = 3;
export const KERNSIGNAAL_BAND = Object.freeze({
  eigen_onderwerp_p95: 0.1967,
  eigen_onderwerp_max: 0.4130,
  zelfde_onderwerp_min: 0.4082,
  gemeten_op: '2026-11-30',
  gemeten_met: 'node scripts/seo/pseo/kalibratie.mjs. Op 2026-11-30 driemaal gedraaid, op de '
    + 'opeenvolgende HEADs 6f78f89, 623ea9d en 0e336ea, met dezelfde uitkomst. Die sha\'s zijn een '
    + 'datering en geen voorwaarde: kalibratie.mjs rekent elk getal hier bij elke run opnieuw na '
    + 'en faalt bij afwijking.',
});

export function kannibalisatie(kandidaat, { wortel = WORTEL, tegen = null } = {}) {
  const bevindingen = [];
  const kandShingles = shingles(kernsignaal(kandidaat), KERNSIGNAAL_SHINGLELENGTE);

  for (const p of tegen || bestaandePaginas()) {
    if (p.url === kandidaat.url) {
      bevindingen.push({
        regel: 'URL_BESTAAT',
        url: p.url,
        waarom: `de url ${p.url} is al een bestaande pagina (${p.bestand})`,
      });
      continue;
    }
    if (
      kandidaat.rapportagetype
      && p.rapportagetype === kandidaat.rapportagetype
      && GEBIEDSNIVEAUS.has(kandidaat.geografie?.niveau)
      && p.geografie?.niveau === kandidaat.geografie?.niveau
      && (p.geografie?.naam || null) === (kandidaat.geografie?.naam || null)
    ) {
      bevindingen.push({
        regel: 'ZELFDE_AANBOD_ZELFDE_GEBIED',
        url: p.url,
        waarom: `${p.url} biedt al ${p.rapportagetype} aan op ${p.geografie.niveau} `
          + `${p.geografie.naam || '(zonder naam)'}`,
      });
      continue;
    }
    const j = jaccard(kandShingles, shingles(kernsignaal(p), 3));
    if (j > KERNSIGNAAL_DREMPEL) {
      bevindingen.push({
        regel: 'ZELFDE_KERNSIGNAAL',
        url: p.url,
        jaccard: Number(j.toFixed(4)),
        waarom: `titel, h1, beschrijving en intentie overlappen met ${p.url} op jaccard `
          + `${j.toFixed(4)} (drempel ${KERNSIGNAAL_DREMPEL})`,
      });
    }
  }
  return bevindingen;
}
