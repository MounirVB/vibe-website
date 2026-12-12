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
let _corpusteksten = null;

/* DE SCHEIDING TUSSEN TWEE PAGINA'S IN DE CORPUSSTRING, en zij is met opzet een
   stuurcode en geen spatie. `feitenNietElders()` vraagt of een feit LETTERLIJK
   ergens staat; met een spatie als scheiding kan een feit over de grens van
   twee pagina's heen matchen, en dan is het 'niet nieuw' om een reden die geen
   enkele pagina draagt. Deze byte komt in geen paginatekst voor.

   ZIJ STOND HIER AL, maar als onzichtbare byte midden in een stringliteral:
   `' \u0001 '` zag eruit als twee spaties. Drie wijzigingen op dat blok
   mislukten op een tekst die identiek leek. Dezelfde bytes, nu leesbaar. */
const CORPUSSCHEIDING = ' \u0001 ';
let _eigenRoutes = null;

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
  _corpusteksten = null;
  _eigenRoutes = null;
}

/* ============================================================================
   DE EIGEN PAGINA — WAT DEZE MOTOR ZELF HEEFT GEPUBLICEERD
   ----------------------------------------------------------------------------
   HET DEFECT DAT HIERMEE WORDT GEREPAREERD, en het is gemeten. Zodra een
   pSEO-kandidaat is gepubliceerd, staat zijn pagina in het corpus. De volgende
   selectieronde vergelijkt hem dan met ZICHZELF, en drie poorten weigeren hem
   om precies dat:

     P2_EIGEN_INHOUD   "0 van de 6 feiten komen nergens in de 870 bestaande
                        pagina's voor" — zijn feiten staan op zijn eigen pagina.
     P3_KANNIBALISATIE  URL_BESTAAT met zijn eigen route.
     P6_UNICITEIT       jaccard 0,5849 met zichzelf.

   Gemeten gevolg op 7 december 2026: acht gepubliceerde pagina's, waarvan vijf
   zichzelf de ronde erna afkeurden, met verwijdering van de bestanden. De
   selectie verschoof over vier runs 8 → 3 → 7 → 3 zonder dat er één gegeven
   was veranderd. Dat is geen kwaliteitscontrole; dat is een motor die zijn
   eigen uitvoer niet kan vasthouden.

   §6 van docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md draagt
   de definitieve reparatie op: "Een gepubliceerde pagina mag niet worden
   afgekeurd uitsluitend omdat haar eigen URL al bestaat, haar eigen feiten in
   het corpus voorkomen, haar eigen tekst onderdeel is van de overlapmeting" en
   "Sluit de eigen canonieke entiteit en URL uit bij relevante vergelijkingen."

   WAT 'EIGEN' PRECIES BETEKENT, en waarom het niet 'dezelfde url' is. Zou de
   uitsluiting op URL-gelijkheid alleen werken, dan zou een kandidaat die
   botst met een BESTAANDE pagina van een andere generator (de 337
   gemeentepagina's van genereer.mjs) zichzelf ook uitsluiten — en juist die
   weigering is gewenst: §4 van de opdracht zegt "Behoud bestaande URL's waar
   mogelijk", en P3 die daar URL_BESTAAT geeft, bewijst dat dat gebeurt.

   Daarom komt de identiteit uit de registers die DEZE MOTOR ZELF schrijft:
   `data/seo/kandidaatselectie.json` en `data/seo/terreinselectie.json`, beide
   met `staat: 'INDEX'`. Een route die daar staat, is door deze poorten
   gekomen en door deze motor gepubliceerd. Een route die daar NIET staat, is
   van iemand anders en blijft een botsing.

   DIT ZET GEEN POORT UIT. Wat overblijft is de vergelijking met alle ANDERE
   pagina's, en die is onverkort streng: verandert de brondata, veroudert de
   tekst, of ontstaat er een tweede pagina over hetzelfde gebied, dan weigeren
   P2, P3 en P6 nog precies zo. §6 eist die herbeoordeling ook met zoveel
   woorden, en noemt `_bevroren` expliciet géén permanente vrijstelling.
   ========================================================================== */

/** De selectieregisters die deze motor zelf schrijft. */
export const EIGEN_SELECTIEREGISTERS = Object.freeze([
  { pad: 'data/seo/kandidaatselectie.json', lijst: 'kandidaten' },
  { pad: 'data/seo/terreinselectie.json', lijst: 'terreinen' },
]);

/** Van '/a/b' en 'a/b' naar 'a/b'. */
export function routeVan(url) {
  return String(url || '').replace(/^\/+/, '').replace(/\/+$/, '');
}

/**
 * De routes die deze motor zelf op INDEX heeft gezet, met de bron erbij.
 *
 * @returns {Map<string, {familie: string|null, register: string}>}
 */
export function eigenGepubliceerdeRoutes({ wortel = WORTEL } = {}) {
  if (_eigenRoutes) return _eigenRoutes;
  _eigenRoutes = new Map();
  for (const r of EIGEN_SELECTIEREGISTERS) {
    const pad = join(wortel, r.pad);
    if (!existsSync(pad)) continue;
    let json;
    try {
      json = JSON.parse(readFileSync(pad, 'utf8'));
    } catch (e) {
      /* EEN ONLEESBAAR REGISTER WORDT NIET STIL OVERGESLAGEN. Zou dat gebeuren,
         dan valt de uitsluiting weg en keuren alle gepubliceerde pagina's
         zichzelf weer af — precies het defect dat hier wordt gerepareerd,
         terug als stille regressie. */
      throw new Error(`${r.pad} is niet te lezen: ${e.message}`);
    }
    for (const k of json[r.lijst] || []) {
      if (k.staat !== 'INDEX') continue;
      _eigenRoutes.set(routeVan(k.route), { familie: k.familie || null, register: r.pad });
    }
  }
  return _eigenRoutes;
}

/**
 * De pagina's in het corpus die DEZE KANDIDAAT ZELF zijn.
 *
 * Levert een Set van corpus-url's. Leeg wanneer deze kandidaat nog niet door
 * deze motor is gepubliceerd — en dan verandert er niets aan de meting.
 */
export function eigenPaginas(kandidaat, { wortel = WORTEL, tegen = null } = {}) {
  const route = routeVan(kandidaat.url || kandidaat.route);
  if (!route) return new Set();
  if (!eigenGepubliceerdeRoutes({ wortel }).has(route)) return new Set();

  const uit = new Set();
  for (const p of tegen || bestaandePaginas()) {
    if (routeVan(p.url) === route) uit.add(p.url);
  }
  return uit;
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

/* ============================================================================
   DE KLOONGRENDEL — GENORMALISEERDE TEKST NAAST VERIFIEERBARE GEGEVENS
   ----------------------------------------------------------------------------
   WAAROM DIT ERBIJ KOMT, EN HET IS EEN GEMETEN GAT IN DE HUIDIGE POORT.

   Gemeten op 2026-12-11, op bedrijventerreinen/groningen/noorderhoogebrug
   (1.313 shingles), met de ONGEWIJZIGDE maat en de ongewijzigde drempels
   0,58 / 0,82 van de selectie:

     alleen de NAAM gewisseld        jaccard 0,8647 · dekking 0,9345  AFGEWEZEN
     alleen de CIJFERS +1            jaccard 0,6505 · dekking 0,7883  AFGEWEZEN
     naam gewisseld EN cijfers +1    jaccard 0,5694 · dekking 0,7312  TOEGELATEN

   Die laatste regel is het defect. Een pagina die van een andere ALLEEN een
   plaatsnaam en wat getallen verschilt, komt er nu door — want elke shingle
   waarin de naam of een getal voorkomt, telt als eigen tekst, en in deze
   paginafamilie staat in bijna elke shingle een naam of een getal. Precies dat
   verbiedt §1 van de twaalfde opdracht: "Voorkom dat pagina's uitsluitend door
   het vervangen van een plaatsnaam of enkele cijfers worden goedgekeurd."

   DE GRENDEL MEET TWEE DINGEN APART, zoals §1 vraagt:

     DUPLICATIE      jaccard op GENORMALISEERDE tekst — terreinnaam, gemeente
                     en alle getallen eerst naar een plaatshouder. Een
                     naamwisselkloon springt daardoor van 0,5694 naar 0,8647:
                     zichtbaar wat hij is.
     EIGEN GEGEVENS  `gegevensafstand()` over de VERIFIEERBARE bronvelden.
                     Een kloon heeft afstand 0,000 (dezelfde registerrij);
                     twee echte terreinen hebben er aantoonbaar meer.

   EN ZIJ BESLIST ALLEEN SAMEN. Afwijzen gebeurt uitsluitend als de
   genormaliseerde tekst sterk lijkt ÉN de gegevens dicht bij elkaar liggen. Dat
   is nodig, want op genormaliseerde tekst lijkt deze hele familie op zichzelf:
   gemeten over 216 zusterparen is de mediane gegevensafstand 0,464 (laagste
   0,157, hoogste 0,812) en zouden 87 van de 216 paren op tekst alleen sneuvelen
   terwijl 77 daarvan aantoonbaar andere gegevens dragen. Een gedeelde
   tekststructuur is in een registergedreven familie geen duplicaat.

   DEZE GRENDEL VERVANGT DE RUWE MAAT NIET; HIJ KOMT ERNAAST. Dat is met een
   meting besloten en niet met een voorkeur: toen de gegevensafstand de ruwe
   maat MOCHT OVERRULEN, liet zij 142 terreinen extra toe maar leverde zij 632
   paren boven de drempel van poort 11 op — met als ergste
   `aviko-terrein-uitbreiding` tegen `aviko-terrein` (ruwe jaccard 0,7391) en
   `haven-viii-oost-fase-2` tegen `haven-viii-oost` (dekking 0,8614). Dat zijn
   fasen en uitbreidingen van HETZELFDE terrein: andere hectares, dus een hoge
   gegevensafstand, maar inhoudelijk één plek. De ruwe maat houdt die tegen en
   blijft daarom onverkort gelden.
   ========================================================================== */

/** Tekst met geografische namen en alle getallen naar een plaatshouder. */
export function normaliseerTekst(tekst, naamwoorden = []) {
  let t = String(tekst).toLowerCase();
  for (const w of naamwoorden) {
    if (String(w).length < 3) continue;
    const veilig = String(w).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    t = t.replace(new RegExp(`\\b${veilig}\\b`, 'g'), '«naam»');
  }
  return t.replace(/\b\d[\d.,]*\b/g, '«n»');
}

/** De shingles van genormaliseerde tekst, met de shinglelengte van poort 11. */
export function genormaliseerdeShingles(tekst, naamwoorden = [], n = SHINGLELENGTE) {
  return shingles(normaliseerTekst(tekst, naamwoorden), n);
}

/* De drempels van de kloongrendel, met de meting waaruit zij komen. */
export const KLOONGRENDEL = Object.freeze({
  /* Dezelfde tekstdrempel als de selectie gebruikt; niet verlaagd en niet
     verhoogd, zodat er één getal voor 'te veel dezelfde tekst' blijft. */
  jaccard: 0.58,
  /* Onder deze gegevensafstand is er geen aantoonbaar eigen object.
     HIER STOND EERST 0,25, EN DAT WAS EEN GEMETEN MISREKENING. Die waarde kwam
     uit 216 ZUSTERparen (mediaan 0,464) en leek ruim. Maar de gretige lus
     vergelijkt elke kandidaat met ALLE al gekozen pagina's — ruim 1.100 — en
     dan is er bijna altijd ergens in het land een terrein van vergelijkbare
     omvang. Gemeten gevolg: 60 afwijzingen, waarvan er 3 in dezelfde gemeente
     lagen en 0 een gedeelde naamstam hadden. `arnhem/het-broek` sneuvelde tegen
     `nijmegen/winkelsteeg-nxp` en `boxtel/vorst-ii` tegen een terrein in een
     andere provincie. Dat zijn geen klonen maar andere plaatsen, en §1 van de
     twaalfde opdracht verbiedt juist die afwijzing.

     DE GRENS HOORT BIJ WAT EEN KLOON IS, en een kloon draagt DEZELFDE
     registerrij: afstand 0,000. Het laagste ECHTE zusterpaar dat gemeten is,
     zit op 0,157. 0,05 ligt tussen die twee en is dus aan beide kanten door een
     meting begrensd in plaats van gekozen. */
  gegevensafstand: 0.05,
  /* Onder dit aantal vergelijkbare velden is de afstand geen bewijs. Gemeten
     bij toelating: laagste 6, mediaan 14, hoogste 14 velden. Bij minder dan
     vier blijft de tekstafwijzing staan — conservatief, want een afstand over
     twee velden kan toeval zijn. */
  min_velden: 4,
  /* DE GRENDEL GELDT ALLEEN BINNEN DEZELFDE GEMEENTE, en dat is de derde eis.
     §1 vraagt de zelfstandige GEOGRAFISCHE zoekwaarde apart te wegen van de
     inhoudelijke duplicatie. Twee terreinen in verschillende gemeenten dragen
     per definitie een andere geografische zoekintentie: wie 'bedrijventerrein
     Arnhem' zoekt, is niet geholpen met Nijmegen. Daar kan de tekststructuur
     dus nooit de reden zijn om af te wijzen, en de ruwe maat houdt echte
     duplicatie daar al tegen.
     Binnen één gemeente valt dat onderscheid weg, en dan moeten de GEGEVENS
     het verschil maken. Daar grijpt deze grendel. */
  alleen_zelfde_gemeente: true,
  gemeten_op: '2026-12-11',
  gemeten_met: 'node scripts/seo/kies-terreinen.mjs op 3.496 gerenderde kandidaten; de kloontest '
    + 'op bedrijventerreinen/groningen/noorderhoogebrug in drie varianten (naam, cijfers, beide).',
});

/**
 * De relatieve afstand tussen de verifieerbare brongegevens van twee objecten.
 *
 * Per numeriek veld |x−y| / max(|x|,|y|,1), afgekapt op 1; per categorisch veld
 * 0 bij gelijk en 1 bij verschil; daarna het gemiddelde over de velden die
 * BEIDE objecten dragen. Velden die één kant mist doen niet mee — een ontbrekend
 * veld is geen verschil maar een ontbrekende meting.
 *
 * @param {object} a
 * @param {object} b
 * @param {{getal: Array<Function>, categorie: Array<Function>}} lezers
 * @returns {{afstand: number|null, velden: number}}
 */
export function gegevensafstand(a, b, { getal = [], categorie = [] } = {}) {
  const deel = [];
  const isGetal = (v) => typeof v === 'number' && Number.isFinite(v);
  for (const lees of getal) {
    const x = lees(a);
    const y = lees(b);
    if (!isGetal(x) || !isGetal(y)) continue;
    deel.push(Math.min(1, Math.abs(x - y) / Math.max(Math.abs(x), Math.abs(y), 1)));
  }
  for (const lees of categorie) {
    const x = lees(a);
    const y = lees(b);
    if (x === null || y === null || x === undefined || y === undefined) continue;
    deel.push(String(x) === String(y) ? 0 : 1);
  }
  if (!deel.length) return { afstand: null, velden: 0 };
  return {
    afstand: deel.reduce((p, q) => p + q, 0) / deel.length,
    velden: deel.length,
  };
}

export function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  const klein = a.size < b.size ? a : b;
  const groot = a.size < b.size ? b : a;
  let gedeeld = 0;
  for (const s of klein) if (groot.has(s)) gedeeld += 1;
  return gedeeld / (a.size + b.size - gedeeld);
}

/**
 * Jaccard EN dekking uit ÉÉN snijdingspas.
 *
 * WAAROM DIT BESTAAT, EN HET IS GEMETEN. `kies-terreinen` deed per paar:
 *
 *     const j = jaccard(s, b);
 *     const d = Math.max(dekking(s, b), dekking(b, s));
 *
 * Dat zijn DRIE volledige snijdingen over verzamelingen van ~1.300 shingles,
 * terwijl één er genoeg is: beide maten delen dezelfde teller |A ∩ B|.
 *
 * EN DE DERDE WAS ALTIJD OVERBODIG. `dekking()` kiest zelf de KLEINSTE van de
 * twee verzamelingen als noemer, dus `dekking(a, b)` en `dekking(b, a)` geven
 * per definitie hetzelfde getal. Die `Math.max` vergeleek een waarde met
 * zichzelf.
 *
 * GEMETEN OP 12 DECEMBER 2026, op 3.498 gerenderde kandidaten:
 *   gretige lus   208.816 ms over 3.208.572 vergelijkingen  (98,8 % van de
 *                 hele stap; renderen was 957 ms en shinglen 1.485 ms)
 * Release 1 in CI viel daardoor op de HARDE LIMIET van zes uur: `qa-lastmod`
 * bouwt acht verse proefrepo's en draait in elk de hele keten, dus elke
 * seconde hier telt acht keer mee. De job stopte op 6h00m15s.
 *
 * DE UITKOMST IS BIT VOOR BIT GELIJK. Deze functie rekent dezelfde twee
 * breuken uit dezelfde teller; er wordt niets benaderd, niets overgeslagen en
 * geen drempel aangeraakt. `overlap.test.mjs` houdt de definitie vast op het
 * getal dat poort 11 zelf rapporteert.
 *
 * @returns {{jaccard: number, dekking: number, gedeeld: number}}
 */
export function overlapMaten(a, b) {
  if (!a.size || !b.size) return { jaccard: 0, dekking: 0, gedeeld: 0 };
  const klein = a.size < b.size ? a : b;
  const groot = a.size < b.size ? b : a;
  let gedeeld = 0;
  for (const s of klein) if (groot.has(s)) gedeeld += 1;
  return {
    jaccard: gedeeld / (a.size + b.size - gedeeld),
    dekking: gedeeld / klein.size,
    gedeeld,
  };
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
export function corpusTekst({ wortel = WORTEL, uitgezonderd = null } = {}) {
  if (uitgezonderd && uitgezonderd.size) {
    /* MET EEN UITSLUITING WORDT HET CORPUS OPNIEUW SAMENGESTELD en niet uit de
       grote string geknipt. Knippen zou ook een TWEEDE pagina met dezelfde
       tekst verwijderen, en dan zou een feit dat op een ANDERE pagina staat als
       nieuw tellen. Dit kost één samenvoeging per kandidaat en gebeurt alleen
       voor kandidaten die al een eigen gepubliceerde pagina hebben. */
    const delen = [];
    for (const [url, tekst] of corpusTeksten({ wortel })) {
      if (!uitgezonderd.has(url)) delen.push(tekst);
    }
    return delen.join(CORPUSSCHEIDING);
  }
  if (_corpustekst === null) {
    _corpustekst = [...corpusTeksten({ wortel }).values()].join(CORPUSSCHEIDING);
  }
  return _corpustekst;
}

/** Dezelfde zichtbare tekst, maar PER URL, zodat één pagina eruit kan blijven. */
export function corpusTeksten({ wortel = WORTEL } = {}) {
  if (!_corpusteksten) {
    _corpusteksten = new Map();
    for (const p of bestaandePaginas()) {
      const pad = join(wortel, p.bestand);
      if (!existsSync(pad)) continue;
      _corpusteksten.set(p.url, tekstVan(mainVan(readFileSync(pad, 'utf8'))).toLowerCase());
    }
  }
  return _corpusteksten;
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
export function hoogsteOverlap(
  kandidaatShingles,
  { wortel = WORTEL, minShingles = 0, extra = null, uitgezonderd = null } = {}
) {
  let hoogste = { url: null, jaccard: 0, dekking: 0, paren: 0 };
  let hoogsteDekking = { url: null, dekking: 0 };
  const bron = extra
    ? new Map([...corpusShingles({ wortel }), ...extra])
    : corpusShingles({ wortel });
  const overgeslagen = [];
  for (const [url, set] of bron) {
    /* DE EIGEN GEPUBLICEERDE PAGINA DOET NIET MEE. Zij is de kandidaat zelf en
       levert jaccard tot 1,0 op; zie het blok DE EIGEN PAGINA hierboven en §6
       van de elfde opdracht. Wat zij overslaat wordt geteld en teruggegeven,
       want een uitsluiting die niemand ziet, is niet te controleren. */
    if (uitgezonderd && uitgezonderd.has(url)) { overgeslagen.push(url); continue; }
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
    eigen_overgeslagen: overgeslagen,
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
export function feitenNietElders(feiten, { wortel = WORTEL, uitgezonderd = null } = {}) {
  /* MET EEN EIGEN GEPUBLICEERDE PAGINA WORDT DIE PAGINA UIT HET CORPUS GELATEN.
     Anders staat elk feit van deze kandidaat 'al ergens' — namelijk op zijn
     eigen pagina — en weigert P2 hem met '0 van de 6 feiten komen nergens
     voor'. §6 van de elfde opdracht: "Een gepubliceerde pagina mag niet worden
     afgekeurd uitsluitend omdat haar eigen feiten in het corpus voorkomen." */
  const corpus = corpusTekst({ wortel, uitgezonderd });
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

export function kannibalisatie(
  kandidaat,
  { wortel = WORTEL, tegen = null, uitgezonderd = null } = {}
) {
  const bevindingen = [];
  const kandShingles = shingles(kernsignaal(kandidaat), KERNSIGNAAL_SHINGLELENGTE);

  for (const p of tegen || bestaandePaginas()) {
    /* DE EIGEN GEPUBLICEERDE PAGINA KANNIBALISEERT ZICHZELF NIET. Zij zou alle
       drie de regels tegelijk raken: gelijke url, gelijk aanbod op hetzelfde
       gebied, en een kernsignaal van jaccard 1,0. §6 van de elfde opdracht
       sluit juist dat uit. Een pagina van een ANDERE generator op dezelfde url
       staat niet in de eigen registers en blijft dus wél een botsing — dat is
       de weigering die de 337 bestaande gemeente-URL's beschermt. */
    if (uitgezonderd && uitgezonderd.has(p.url)) continue;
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
