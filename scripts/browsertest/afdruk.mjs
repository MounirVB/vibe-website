/* ============================================================================
   AFDRUKKEN UIT EEN BROWSERREIS — onderdeel 20 van §35, 'Dashboardbeelden'
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAAT. `scripts/eindoplevering.mjs` vult onderdeel 20 uit
   `uitvoer/browserreizen/` en filtert daar op `/\.(png|jpe?g|webp)$/i` ÉN op
   `/beheer|dashboard/i` in de naam. Stonden er geen, dan schreef het onderdeel
   een `ONTBREEKT.md` — en `scripts/release/paragraaf20.mjs` las die aanmelding
   als AANGEMELD en niet als GEVULD. Dat is geen boekhoudkundig gebrek: de
   directie kan §30 ("Controleer iedere pagina visueel") over het beheerscherm
   niet narekenen zonder beeld.

   DE NAAM IS DUS EEN KOPPELING EN GEEN LABEL. `bestandsnaam()` zet daarom
   altijd een voorvoegsel dat het filter van de opleverlaag haalt, en
   `naamWordtOpgepakt()` meet dat met HETZELFDE patroon — niet met een tweede
   dat ernaast kan gaan lopen. Een afdruk met een naam die het filter niet
   haalt, is een bestand op schijf en geen oplevering.

   ──────────────────────── WAT HIER GEEN TWEEDE WEG IS ───────────────────────
   `scripts/browsertest-aanvraagreis.mjs` en `scripts/browsertest-paginareis.mjs`
   dragen elk een eigen `afdruk()` van zes regels, met hun eigen nummering en
   hun eigen doelmap. Die twee zijn NIET aangeraakt: zij werken, zij zijn
   gemeten, en ze herschrijven zou een werkende reis omgooien voor een vorm.
   Wat hier staat is wat die twee NIET hebben en wat onderdeel 20 wél vraagt:
   een naamconventie die door de opleverlaag wordt opgepakt, en een KEURING van
   de uitkomst. Een derde inline kopie zou de zwakste van de drie worden.

   ───────────────────── EEN AFDRUK IS GEEN BEWIJS VAN ZICHZELF ───────────────
   `keurAfdrukken()` eist per gevraagd moment een bestand dat werkelijk een PNG
   IS. Dat is geen vormcontrole om de vorm: `Page.captureScreenshot` geeft bij
   een mislukking een leeg `data`-veld, en `Buffer.from('', 'base64')` schrijft
   een bestand van nul bytes zonder te klagen. Zo'n bestand haalt het filter van
   de opleverlaag wél — en dan staat er een onderdeel GEVULD met vier lege
   bestanden. Die vorm (een poort die groen wordt op een artefact dat niets
   bevat) staat in deze repository al zes keer op naam.

   ER WORDT GEEN AANTAL GEPIND. Niet 'vier afdrukken' en niet 'minstens 40 kB':
   wat geëist wordt, is dat ELK MOMENT dat de reis vroeg, een leesbare afdruk
   heeft opgeleverd. Komt er een moment bij, dan eist de keuring er één meer
   zonder dat hier een getal verschuift; valt er een weg, dan verdwijnt de eis
   met het moment. Een drempel in bytes zou een legitiem kleine afdruk (een
   dichte poort op een telefoon is bijna leeg) als defect melden.
   ========================================================================== */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/* ============================================================================
   HET FILTER VAN DE OPLEVERLAAG, ÉÉN KEER
   ----------------------------------------------------------------------------
   Deze twee patronen staan letterlijk zo in `scripts/eindoplevering.mjs`
   onderdeel 20. Ze hier herhalen is een risico — twee lijsten die uiteenlopen —
   en dat risico wordt gedekt door `scripts/browsertest/test/afdruk.test.mjs`,
   dat het patroon uit die bron HAALT en ertegen legt. Importeren kan niet: dat
   bestand voert bij het laden zijn hele opleverlus uit.
   ========================================================================== */
export const AFDRUKSOORTEN = /\.(png|jpe?g|webp)$/i;
export const WORDT_OPGEPAKT = /beheer|dashboard/i;

/** Haalt deze naam het filter van onderdeel 20? Drietallig is hier zinloos:
 *  een naam is een naam en er is niets aan niet te meten. */
export function naamWordtOpgepakt(naam) {
  const s = String(naam || '');
  return AFDRUKSOORTEN.test(s) && WORDT_OPGEPAKT.test(s);
}

/* ============================================================================
   DE MOMENTEN VAN DE DASHBOARDREIS
   ----------------------------------------------------------------------------
   Elk moment draagt zijn VOORVOEGSEL mee, en elk voorvoegsel haalt het filter
   hierboven. Dat is geen opmaak: `beheer-poort` en `dashboard-overzicht` zijn
   twee verschillende mededelingen aan een lezer van het opleverpakket — de
   eerste laat zien dat het scherm DICHT staat, de tweede wat er achter zit. Een
   onderdeel 20 met vier keer hetzelfde open scherm bewijst de helft.
   ========================================================================== */
export const MOMENTEN = Object.freeze([
  {
    sleutel: 'poort',
    voorvoegsel: 'beheer-poort-dicht',
    wat: 'het beheerscherm zonder sleutel: de poort staat open, het scherm is verborgen',
  },
  {
    sleutel: 'weigering',
    voorvoegsel: 'beheer-verkeerde-sleutel',
    wat: 'de melding na een VERKEERDE sleutel, met het scherm nog dicht',
  },
  {
    sleutel: 'overzicht',
    voorvoegsel: 'dashboard-overzicht',
    wat: 'het geopende dashboard na een echte rapportageaanvraag, met de gevulde panelen',
  },
  {
    sleutel: 'dossier',
    voorvoegsel: 'dashboard-dossier',
    wat: 'het geopende dossier na de niveauovergang 1 → 2, met de stand die het scherm toont',
  },
]);

const PER_SLEUTEL = new Map(MOMENTEN.map((m) => [m.sleutel, m]));

export function momentdefinitie(sleutel) {
  return PER_SLEUTEL.get(String(sleutel)) || null;
}

/* ============================================================================
   DE INVARIANT — ELK MOMENT WORDT OPGEPAKT
   ----------------------------------------------------------------------------
   Zou iemand een moment met voorvoegsel `poortbeeld` toevoegen, dan schrijft de
   reis een bestand dat onderdeel 20 niet oppakt: een afdruk die nergens
   aankomt. Die fout is bij het LEZEN van dit bestand te zien en niet pas in een
   opleverbouw van veertig minuten, dus wordt hij hier gegooid.
   ========================================================================== */
{
  const mis = MOMENTEN.filter((m) => !naamWordtOpgepakt(`${m.voorvoegsel}.png`));
  if (mis.length) {
    throw new Error(
      `deze momenten dragen een voorvoegsel dat onderdeel 20 niet oppakt: ${mis.map((m) => m.sleutel).join(', ')}`,
    );
  }
}

/* ============================================================================
   DE NAAM
   ----------------------------------------------------------------------------
   `desktop 1440` en `iPhone 14 (CDP-emulatie)` komen uit `profielen.mjs` en
   dragen spaties en haakjes. Een bestandsnaam met een haakje erin breekt elk
   script dat hem onaangehaald doorgeeft, en dat is in deze boom eerder gebeurd;
   de slug houdt daarom alleen letters, cijfers en koppeltekens over.

   DE PROFIELNAAM BLIJFT ERIN STAAN. §64 vraagt desktop ÉN mobiel, en twee
   afdrukken die `dashboard-overzicht.png` heten, overschrijven elkaar — dan
   levert een reis over twee helften één beeld op en is niet te zien welke.
   ========================================================================== */
export function slug(tekst) {
  return String(tekst || '')
    .normalize('NFKD')
    .replace(/[^\p{Letter}\p{Number}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'onbenoemd';
}

export function bestandsnaam({ moment, profiel }) {
  const def = momentdefinitie(moment);
  const voor = def ? def.voorvoegsel : `dashboard-${slug(moment)}`;
  return `${voor}-${slug(profiel)}.png`;
}

/* ============================================================================
   IS DIT WERKELIJK EEN PNG?
   ----------------------------------------------------------------------------
   De acht signatuurbytes, en daarachter de IHDR-chunk. Alleen de signatuur
   toetsen zou een afgekapte overdracht doorlaten: de eerste acht bytes komen
   altijd mee, de rest niet. IHDR staat in elke geldige PNG op vaste plaats en
   is het eerste dat ontbreekt als het schrijven halverwege stopte.
   ========================================================================== */
const PNG_SIGNATUUR = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function isPngAfdruk(inhoud) {
  if (!Buffer.isBuffer(inhoud)) return false;
  if (inhoud.length < 24) return false;
  if (!inhoud.subarray(0, 8).equals(PNG_SIGNATUUR)) return false;
  return inhoud.subarray(12, 16).toString('latin1') === 'IHDR';
}

/* ============================================================================
   DE KEURING — PUUR, ZODAT ZIJ ZONDER BROWSER TE TOETSEN IS
   ----------------------------------------------------------------------------
   `rijen` is wat de reis heeft bijgehouden: per moment een bestand, een aantal
   bytes en of de inhoud een PNG was. `gevraagd` zegt welke momenten de reis
   wilde afdrukken — en dat is de noemer. Een reis die GEEN afdrukken vroeg
   (`gevraagd: []`) is NIET GEMETEN en geen mislukking; dat is de stand van
   `--geen-afdrukken` en van een omgeving zonder schrijfrecht.
   ========================================================================== */
export function keurAfdrukken({ rijen, gevraagd }) {
  if (!Array.isArray(gevraagd) || gevraagd.length === 0) {
    return { stand: null, bevindingen: [], gemeten: 0, gevraagd: 0 };
  }
  const bevindingen = [];
  const lijst = Array.isArray(rijen) ? rijen : [];
  for (const sleutel of gevraagd) {
    const r = lijst.find((x) => x?.moment === sleutel);
    if (!r) { bevindingen.push(`moment '${sleutel}' leverde geen afdruk op`); continue; }
    if (r.fout) { bevindingen.push(`moment '${sleutel}' viel om: ${r.fout}`); continue; }
    if (!naamWordtOpgepakt(r.bestand || '')) {
      bevindingen.push(`'${r.bestand}' wordt door onderdeel 20 niet opgepakt`);
      continue;
    }
    if (r.png !== true) {
      bevindingen.push(`'${r.bestand}' is geen leesbare PNG (${r.bytes ?? 0} bytes)`);
    }
  }
  return {
    stand: bevindingen.length === 0,
    bevindingen,
    gemeten: lijst.filter((r) => r?.png === true).length,
    gevraagd: gevraagd.length,
  };
}

/* ============================================================================
   DE AFDRUKKER
   ----------------------------------------------------------------------------
   Krijgt de CDP-verzender van de reis mee en start zelf geen browser. Dat is
   dezelfde grens als in `profielen.mjs`: de KEUZE is zonder Chrome te toetsen,
   het versturen niet.

   EEN MISLUKTE AFDRUK STOPT DE REIS NIET. De reis meet of het dashboard werkt;
   een beeld dat niet lukt is een bevinding en geen reden om de acceptatie te
   laten omvallen. De reden reist mee in de rij, zodat de keuring hem noemt.

   `captureBeyondViewport` MET EEN CLIP OP DE VOLLE PAGINAHOOGTE. Zonder clip
   geeft Chrome de viewport terug en staat er van een dashboard met zestien
   panelen één paneel op het beeld. De hoogte wordt in de PAGINA gemeten en niet
   uit het profiel genomen: het profiel zegt hoe groot het venster is, niet
   hoeveel er in staat.

   ───────────── EN DAN HET PIXELBUDGET, DAT GEMETEN MOEST WORDEN ─────────────
   De eerste versie van deze laag nam `scale: 1` en liet de clip op de volle
   paginahoogte staan. GEMETEN OP 5 DECEMBER 2026, in een echte reis: de
   MOBIELE helft leverde vier leesbare afdrukken op en de helft op het
   bureaublad viel om met *"Runtime.evaluate gaf geen antwoord"* — de eerstvolgende
   opdracht na de afdruk liep af. Het verschil zat in het beeldformaat: het
   beheerscherm is lang, en 1440 CSS-pixels bij een pixelratio van 2 maakt een
   beeld van bijna zeventig miljoen pixels. De renderer was daar nog mee bezig
   toen de reis verder wilde, en dan valt een reis om op zijn eigen afdruk.

   DAAROM EEN BUDGET IN BEELDPIXELS EN GEEN VASTE SCHAAL. `schaalVoor()` rekent
   de schaal terug uit de werkelijke paginamaten en de pixelratio van het
   profiel, zodat beide helften onder dezelfde grens blijven zonder dat hier een
   maat per profiel staat. Een vaste `scale: 0.5` zou op een kort scherm
   onnodig grof zijn en op een lang scherm alsnog te groot; het budget schuift
   mee met wat er werkelijk op de pagina staat.

   DE GRENS IS GEMETEN EN NIET GERADEN: 42 miljoen pixels (de mobiele helft)
   lukte, 69 miljoen niet. 20 miljoen zit daar ruim onder — ruim vijf keer
   onder de gemeten bovengrens is hier de huisregel bij een tijdgrens, en dit
   is er een.
   ========================================================================== */
/* ----------------------------------------------------------------------------
   DE HOOGTEGRENS IS GEEN BEELDGRENS MEER, EN DAT IS GEMETEN

   Zij stond op 12.000 en dat was te laag: het beheerscherm draagt zestien
   secties en BEIDE helften liepen bij die grens tegen de klem aan — desktop
   kwam uit op 12.888 beeldpixels hoog en mobiel op 24.804, dus werd de
   onderkant van de pagina afgeknipt. Een afdruk die bij sectie twaalf stopt,
   beantwoordt §30 ("Controleer iedere pagina visueel") voor vier secties niet.

   Nu het pixelBUDGET de beeldgrootte afdwingt, hoeft deze grens alleen nog een
   onzinwaarde te stoppen — een pagina met een `scrollHeight` van een miljoen
   door een lus in de opmaak. Het budget verlaagt de schaal zelf.
-------------------------------------------------------------------------- */
export const MAX_HOOGTE = 60000;
export const MAX_BEELDPIXELS = 20_000_000;

/**
 * De schaal waarmee een clip van `breedte × hoogte` CSS-pixels bij
 * pixelratio `ratio` binnen `MAX_BEELDPIXELS` blijft.
 *
 * STAAT APART EN IS PUUR, zodat de grens te toetsen is zonder Chrome. Nooit
 * groter dan 1: opschalen levert geen beeldinformatie op, alleen bytes.
 */
export function schaalVoor({ breedte, hoogte, ratio = 1, budget = MAX_BEELDPIXELS }) {
  const b = Math.max(1, Number(breedte) || 1);
  const h = Math.max(1, Number(hoogte) || 1);
  const r = Math.max(1, Number(ratio) || 1);
  const pixels = b * h * r * r;
  if (!Number.isFinite(pixels) || pixels <= budget) return 1;
  /* Afronden naar BENEDEN op drie decimalen: naar boven zou het budget net
     kunnen overschrijden, en dat is precies de grens die moest worden gehaald. */
  return Math.max(0.05, Math.floor(Math.sqrt(budget / pixels) * 1000) / 1000);
}

export function maakAfdrukker({ s, draai, map, profiel, ratio = 1, aan = true }) {
  const rijen = [];
  if (aan && map) mkdirSync(map, { recursive: true });

  return {
    rijen,
    /** @returns {Promise<{moment: string, bestand: string|null, png: boolean, bytes: number|null, fout: string|null}>} */
    async neem(moment) {
      /* STAAT DE AFDRUK UIT, dan komt er GEEN rij in de rij. Een rij met
         `fout: 'staat uit'` zou door `keurAfdrukken()` als mislukte afdruk
         lezen, en 'uitgezet' is geen mislukking maar een keuze — dezelfde
         grens als tussen `false` en `null` elders in dit harnas. De aanroeper
         krijgt de rij wél terug, zodat hij hem kan afdrukken als hij wil. */
      if (!aan || !map) {
        return { moment, bestand: null, png: false, bytes: null, fout: 'afdrukken staan uit' };
      }
      const naam = bestandsnaam({ moment, profiel });
      const bestand = join(map, naam);
      const rij = { moment, bestand, png: false, bytes: null, fout: null };
      try {
        const maten = await draai(`(() => {
          const d = document.documentElement;
          const b = document.body || d;
          return {
            breedte: Math.max(d.clientWidth || 0, b.scrollWidth || 0, d.scrollWidth || 0),
            hoogte: Math.max(d.clientHeight || 0, b.scrollHeight || 0, d.scrollHeight || 0),
          };
        })()`);
        const gemetenHoogte = Math.round(maten?.hoogte || 0) || 1;
        const breedte = Math.max(1, Math.min(Math.round(maten?.breedte || 0) || 1, MAX_HOOGTE));
        const hoogte = Math.max(1, Math.min(gemetenHoogte, MAX_HOOGTE));
        /* AFGEKNIPT STAAT ERBIJ, en wordt niet stil weggelaten. Een afdruk die
           bij de hoogtegrens stopt, mist de onderkant van de pagina — en dat
           hoort een lezer van het opleverpakket te weten. */
        const afgeknipt = gemetenHoogte > hoogte;
        const schaal = schaalVoor({ breedte, hoogte, ratio });
        const { data } = await s('Page.captureScreenshot', {
          format: 'png',
          captureBeyondViewport: true,
          clip: { x: 0, y: 0, width: breedte, height: hoogte, scale: schaal },
        });
        const inhoud = Buffer.from(String(data || ''), 'base64');
        writeFileSync(bestand, inhoud);
        rij.bytes = inhoud.length;
        rij.schaal = schaal;
        rij.maten = { breedte, hoogte, ratio, gemeten_hoogte: gemetenHoogte, afgeknipt };
        rij.png = isPngAfdruk(inhoud);
        if (!rij.png) rij.fout = 'de browser gaf geen leesbare PNG terug';
      } catch (e) {
        rij.fout = e.message;
      }
      rijen.push(rij);
      return rij;
    },
  };
}
