/* ============================================================================
   DE HERSTELWACHTRIJ — EEN LIVE URL BLIJFT STAAN, DE KANDIDAAT WACHT
   ----------------------------------------------------------------------------
   WAT DIT OPLOST, EN HET IS TWEE KEER GEMETEN.

   Ronde 48862436574 (11 december 2026) en 48935594686 (12 december) liepen
   allebei vast op poort 11:
     11 dec   1.314.631 paren · hoogste 0,6148 · marge -0,0148
     12 dec   2.445.366 paren · hoogste 0,6090 · marge -0,0090
   en de tweede noemde twee paren:
     bedrijventerreinen/haarlemmermeer/t-kabel
       <> bedrijventerreinen/haarlemmermeer/vijfhuizen-bedrijven   0,61 / 79 %
     bedrijventerreinen/heerlen/kantorenboulevard-heerlen-sd
       <> bedrijventerreinen/roermond/buitenop-sd                  0,61 / 77 %

   HET IS GEEN DRIFT TUSSEN SELECTIE EN POORT. De selectie rapporteerde zelf
   `hoogste_jaccard_in_de_selectie 0,6096` tegen poort 11's 0,6090 — verschil
   0,0006. De selectie wist het dus en koos die terreinen toch, want `alPubliek`
   houdt een AL GEPUBLICEERDE route op INDEX ook als hij de drempel niet meer
   haalt: offline halen is onomkeerbaar en §10 beschermt bestaande live URL's.

   DAARMEE BOTSEN TWEE REGELS DIE ALLEBEI KLOPPEN. De keten mag de pagina's niet
   terugtrekken en niet publiceren, dus gaat de HELE ronde verloren — inclusief
   de daklaagvoortgang van die nacht. Het directiebesluit van 12 december
   verbiedt beide uitersten: geen automatische depublicatie, en geen keten die
   op twee paren stilvalt.

   DE OPLOSSING IS VERSIEBEHEER PER PAGINA. Een route die in de wachtrij staat
   houdt haar LAATST GOEDGEKEURDE bytes; de nieuwe kandidaat wacht op betere
   brongegevens. De URL blijft live, met haar canonical, haar interne links,
   haar conversieknop en haar bronvermeldingen.

   ══ WAAROM DE BYTES IN DIT BESTAND STAAN EN NIET OP SCHIJF ══════════════════

   De voor de hand liggende vorm — "laat het bestaande bestand gewoon staan" —
   is gemeten en werkt NIET. Drie vindplaatsen:

     1 `qa-lastmod.mjs` fase A bouwt een VERSE proefrepo die de gegenereerde
       submappen NIET kopieert (regels 74-76, 120-124). Daar bestaat "het
       goedgekeurde bestand" dus niet. De generator rendert er de kandidaat,
       poort 11 valt in diezelfde ketenrun, en poort 1 staat rood op main zelf.
     2 Een overgeslagen route valt uit `data/seo/gegenereerd.json`
       (genereer.mjs:261-267, 1748-1761). Daarmee is git status niet leeg, valt
       de route buiten de opruimlus (genereer.mjs:273-285) en ziet
       `herstel-bestaand.mjs:210-225` haar als handgeschreven.
     3 `sitemap.mjs:120-137` breekt met "FATAAL — INDEX-routes zonder bestand".

   Daarom draagt de wachtrij de GOEDGEKEURDE HTML zelf. Dit bestand staat onder
   `data/`, en `qa-lastmod` kopieert `data/` wél — dus de proefrepo reproduceert
   precies dezelfde bytes, en elke clone ook. Dat maakt de uitkomst een PURE
   FUNCTIE van gecommitte invoer, en dat is wat de reproduceerbaarheidspoort
   eist.

   ══ DRIE DINGEN DIE DEZE WACHTRIJ MET OPZET NIET DOET ═══════════════════════

   1 ZIJ RAAKT DE STAAT NIET AAN. De route blijft INDEX en houdt haar regel in
     het manifest. Zou zij naar PENDING gaan, dan wist genereer.mjs:281 de live
     pagina en blokkeert publicatiecontract.mjs ("geen route die LIVE op INDEX
     staat verdwijnt"). Alleen de KANDIDAAT wacht.
   2 ZIJ WERKT HET GROOTBOEK NIET BIJ. `vingers.verwerk()` wordt voor een
     vastgehouden route niet aangeroepen, zodat haar rij in
     `vingerafdrukken.json` blijft staan (vingerafdruk.mjs:178 voegt samen) en
     haar lastmod niet verschuift op bytes die niet zijn veranderd.
   3 ZIJ HOUDT GEEN GEMEENTEHUB VAST. De interne links van een terreinpagina
     volgen uit routes.json op generatiemoment (genereer-terreinen.mjs:944), en
     de ENIGE inkomende link naar een terreinpagina is haar gemeentehub. Een
     vastgehouden hub maakt elk NIEUW terrein in die gemeente tot weespagina en
     poort 8 rood. Een vastgehouden TERREINpagina is wel veilig: haar links
     wijzen naar routes die live zijn, en die blijven live door `alPubliek`.
     Raakt een conflict een hub, dan houdt deze module niets vast en MELDT zij
     dat — liever een eerlijke blokkade dan een stille weespagina.
   ========================================================================== */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '..', '..', '..');
export const WACHTRIJPAD = resolve(WORTEL, 'data', 'seo', 'herstelwachtrij.json');

/* EEN BOVENGRENS, ZODAT EEN STILLE RAMP NIET STIL BLIJFT. Zou een wijziging in
   de generator honderden paren over de drempel duwen, dan zou deze wachtrij
   honderden pagina's bevriezen en zou de site maandenlang op oude inhoud
   blijven staan zonder dat iets rood werd. Boven deze grens weigert de module
   en laat zij de poort zijn werk doen. Het getal is een KEUZE en geen meting:
   de twee gemeten rondes droegen 2 respectievelijk 2 paren. */
export const MAX_VASTGEHOUDEN = 25;

/** Het bestandspad van een route, zoals de generator het schrijft. */
export function bestandVan(route) {
  return route === '' ? 'index.html' : `${route}.html`;
}

/** Is dit een terreinpagina? Alleen die mogen worden vastgehouden. */
export function isTerreinroute(route) {
  return String(route).startsWith('bedrijventerreinen/')
    && String(route).split('/').length === 3;
}

export function lees({ pad = WACHTRIJPAD } = {}) {
  if (!existsSync(pad)) return null;
  return JSON.parse(readFileSync(pad, 'utf8'));
}

/** De routes die nu worden vastgehouden, met hun goedgekeurde bytes. */
export function vastgehoudenRoutes({ pad = WACHTRIJPAD } = {}) {
  const j = lees({ pad });
  const uit = new Map();
  for (const [route, rij] of Object.entries(j?.routes || {})) {
    if (typeof rij?.html === 'string') uit.set(route, rij.html);
  }
  return uit;
}

/**
 * De LAATST GOEDGEKEURDE bytes van een route: wat er in de huidige commit staat.
 *
 * Uit git en niet van schijf, en dat is het hele punt. Op schijf staat op dit
 * moment de KANDIDAAT — de keten heeft net gebouwd. De goedgekeurde versie is
 * die van de commit waarop deze ronde begon.
 */
export function goedgekeurdeBytes(route, { wortel = WORTEL, ref = 'HEAD' } = {}) {
  try {
    return execFileSync('git', ['show', `${ref}:${bestandVan(route)}`], {
      cwd: wortel,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      /* DE FOUTUITVOER VAN GIT WORDT OPGEVANGEN EN NIET DOORGELATEN. Zonder
         deze regel schrijft git zijn eigen `fatal: path '...' exists on disk,
         but not in 'HEAD'` naar de stderr van de KETEN, terwijl de aanroeper
         die afwezigheid afhandelt. In CI-ronde 49084636709 stonden daardoor
         vier fatals in een log waarin de werkelijke oorzaak één regel lager
         stond. `null` is hier het antwoord, niet een fout. */
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch {
    return null;
  }
}

/**
 * Welke routes moeten worden vastgehouden om de overtredende paren op te
 * lossen, en welke conflicten kan deze module NIET oplossen?
 *
 * BEIDE HELFTEN VAN EEN PAAR WORDEN VASTGEHOUDEN wanneer beide al live waren.
 * Dat herstelt exact de stand die de vorige ronde GROEN noemde; één helft
 * vasthouden laat de andere met haar nieuwe tekst achter en dan is niet te
 * voorspellen of het paar onder de drempel komt.
 *
 * @param {Array<{a: string, b: string, jaccard: number, dekking: number}>} paren
 * @param {Set<string>} live routes die op de UITGEROLDE branch op INDEX staan
 * @returns {{houden: string[], onoplosbaar: Array<{paar: string[], waarom: string}>}}
 */
export function besluit(paren, live) {
  const houden = new Set();
  const onoplosbaar = [];
  for (const p of paren) {
    const beide = [p.a, p.b];
    const nietTerrein = beide.filter((r) => !isTerreinroute(r));
    if (nietTerrein.length) {
      onoplosbaar.push({
        paar: beide,
        waarom: `${nietTerrein.join(' en ')} is geen terreinpagina. Een gemeentehub of `
          + 'regiopagina vasthouden maakt elk nieuw terrein in die gemeente tot weespagina '
          + '(poort 8), want de hub is de enige inkomende link. Deze module houdt daarom niets '
          + 'vast en laat de poort zijn werk doen.',
      });
      continue;
    }
    const nietLive = beide.filter((r) => !live.has(r));
    if (nietLive.length === beide.length) {
      onoplosbaar.push({
        paar: beide,
        waarom: 'geen van beide staat live; dit is een botsing tussen twee NIEUWE kandidaten en '
          + 'die hoort de selectie zelf af te wijzen, niet de wachtrij vast te houden.',
      });
      continue;
    }
    /* Is er één nieuw, dan is die kandidaat simpelweg niet publiceerbaar; de
       live helft houdt haar goedgekeurde bytes. */
    for (const r of beide) if (live.has(r)) houden.add(r);
  }
  return { houden: [...houden].sort(), onoplosbaar };
}

/** Het bestand zoals het wordt weggeschreven. */
export function maakBestand({ routes, gemeten }) {
  return {
    _wat: 'Per route de LAATST GOEDGEKEURDE HTML van een live URL waarvan de nieuwe kandidaat '
      + 'poort 11 niet haalt. De URL blijft live met deze bytes; de kandidaat wacht op betere '
      + 'brongegevens. Zie scripts/seo/lib/herstelwachtrij.mjs voor de drie gemeten redenen '
      + 'waarom de bytes hier staan en niet op schijf.',
    _geschreven_door: 'scripts/seo/herstelwachtrij.mjs',
    _gelezen_door: 'scripts/seo/genereer.mjs (schrijft deze bytes in plaats van de kandidaat)',
    _geen_klok: 'Dit bestand draagt met opzet GEEN datum en GEEN teller. De poort "De bouw mag '
      + 'NIET aan de klok hangen" draait de keten met ROUTES_DATUM=2028-04-12 en eist '
      + 'byte-identieke uitvoer; een datum of een oplopende teller maakt dat onmogelijk. De '
      + 'ouderdom van een regel staat in de git-historie van dit bestand.',
    _gemeten: gemeten,
    routes,
  };
}

/** Voor de toets: hoeveel routes staan er vast en hoe oud is de oudste? */
export function samenvatting({ pad = WACHTRIJPAD } = {}) {
  const j = lees({ pad });
  const rijen = Object.entries(j?.routes || {});
  return {
    aantal: rijen.length,
    routes: rijen.map(([r]) => r).sort(),
  };
}

export const PADEN = Object.freeze({ WACHTRIJPAD, join });
