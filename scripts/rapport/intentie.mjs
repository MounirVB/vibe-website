/* ============================================================================
   ZOEKINTENTIE — waarvoor iemand kwam, en wat dat met de rapportage doet
   ----------------------------------------------------------------------------
   HET GEMETEN GAT. De aanvraagpagina stuurt `intentie` mee, de engine zet hem
   in `feiten._intentie` en `ctx.intentie`, en de conversiecomponent bouwt er
   448 links mee. En dan gebeurde er niets. Gemeten op dezelfde kantoorpand-
   rapportage, drie keer gedraaid met drie verschillende intenties:

     zonpotentieel       23.662 tekens
     laadpleinanalyse    23.662 tekens
     netcongestieanalyse 23.662 tekens
     zonder intentie     23.662 tekens

   Letterlijk hetzelfde document. Iemand die op een pagina over laadpleinen
   klikt en daar een rapportage aanvraagt, kreeg een stuk waarin laden op plek
   zeven stond tussen elf andere oplossingen.

   WAT DEZE LAAG WEL EN NIET DOET. Zij verandert GEEN ENKEL GETAL en GEEN
   ENKELE BEOORDELING. De kansenmatrix bepaalt wat relevant is op bewijs, en
   dat blijft zo: wie voor zon komt terwijl het dak 68 m² is, hoort te lezen
   dat zon hier niet uitkomt. Wat de intentie wél doet, is de VOLGORDE en de
   AANSPRAAK: waar het antwoord op de vraag staat waarmee iemand binnenkwam.

   DE BELANGRIJKSTE REGEL STAAT IN `antwoordOpDeVraag()`: komt iemand voor
   oplossing X en is X hier NIET relevant, dan moet dat met zoveel woorden in
   het document staan. Dat is commercieel de waardevolste zin die dit product
   kan schrijven — een leverancier die zegt "dit is hier niet uw beste stap"
   wordt teruggebeld — en inhoudelijk de eerlijkste.

   GEEN NIEUWE SLEUTELS. De intenties hieronder zijn exact de rapportagetypen
   die `data/seo/vlaggen.json` kent en die in `INTENTIEVOORKEUR` staan; de
   oplossingen zijn exact de sleutels uit `REGELS`. `keurIntenties()` rekent
   dat na en werpt bij een afwijking, zodat een hernoemde oplossing hier
   zichtbaar stukgaat in plaats van stil niets meer te doen.
   ========================================================================== */
import { REGELS } from './kansen/regels.mjs';
import { KLASSE } from './kansen/assen.mjs';

/* ==========================================================================
   WELKE OPLOSSINGEN BIJ WELKE VRAAG HOREN
   --------------------------------------------------------------------------
   `aanhef` is hoe de intentie in een zin past. Zonder dat veld stond er
   "U kwam voor een zonpotentieel" — label plus lidwoord levert bij het ene
   woord een nette zin op en bij het andere niet. Een zin bouwen uit een
   sleutelnaam gaat altijd ergens mis; daarom staat de zin hier zelf.

   `kern` is waar de bezoeker letterlijk voor kwam. `rand` zijn de oplossingen
   die in hetzelfde gesprek thuishoren: wie over laden begint, komt vanzelf op
   de piek en op de aansluiting uit. De rand staat er zodat de rapportage niet
   in één onderwerp blijft hangen — maar hij komt ná de kern.
   ========================================================================== */
export const INTENTIES = {
  zonpotentieel: {
    label: 'zonpotentieel',
    aanhef: 'een analyse van het zonpotentieel',
    vraag: 'of er op dit dak zonnepanelen kunnen',
    kern: ['zon'],
    rand: ['batterij', 'aansluiting', 'carport'],
  },
  laadpleinanalyse: {
    label: 'laadpleinanalyse',
    aanhef: 'een laadpleinanalyse',
    vraag: 'of hier laadinfrastructuur kan',
    kern: ['laden'],
    rand: ['peakshaving', 'aansluiting', 'batterij', 'carport'],
  },
  netcongestieanalyse: {
    label: 'netcongestieanalyse',
    aanhef: 'een netcongestieanalyse',
    vraag: 'wat netcongestie hier betekent',
    kern: ['aansluiting', 'peakshaving'],
    rand: ['batterij', 'flexibiliteit', 'ems'],
  },
  batterijverkenning: {
    label: 'batterijverkenning',
    aanhef: 'een batterijverkenning',
    vraag: 'of batterijopslag hier iets oplevert',
    kern: ['batterij'],
    rand: ['peakshaving', 'flexibiliteit', 'zon', 'aansluiting'],
  },
  'ems-verkenning': {
    label: 'verkenning energiemanagement',
    aanhef: 'een verkenning van energiemanagement',
    vraag: 'wat energiemanagement hier kan doen',
    kern: ['ems'],
    rand: ['peakshaving', 'klimaat', 'batterij'],
  },
  elektrificatieanalyse: {
    label: 'elektrificatieanalyse',
    aanhef: 'een elektrificatieanalyse',
    vraag: 'wat elektrificatie hier vraagt',
    kern: ['laden', 'warmtepomp'],
    rand: ['aansluiting', 'peakshaving', 'ems'],
  },
  'vve-analyse': {
    label: 'VvE-analyse',
    aanhef: 'een VvE-analyse',
    vraag: 'wat er voor deze vereniging mogelijk is',
    kern: ['collectief', 'zon'],
    rand: ['warmtepomp', 'laden', 'batterij'],
  },
  'collectieve-verkenning': {
    label: 'collectieve verkenning',
    aanhef: 'een collectieve verkenning',
    vraag: 'wat er samen met anderen kan',
    kern: ['collectief'],
    rand: ['zon', 'batterij', 'flexibiliteit', 'aansluiting'],
  },
  portefeuillescan: {
    label: 'portefeuillescan',
    aanhef: 'een portefeuillescan',
    vraag: 'waar in dit bezit de meeste winst zit',
    kern: ['zon', 'aansluiting'],
    rand: ['batterij', 'ems', 'warmtepomp'],
  },
  bedrijventerreinrapportage: {
    label: 'bedrijventerreinrapportage',
    aanhef: 'een rapportage over dit bedrijventerrein',
    vraag: 'wat er op dit terrein samen kan',
    kern: ['collectief'],
    rand: ['zon', 'aansluiting', 'batterij', 'flexibiliteit'],
  },
};

/* VIJF RAPPORTAGETYPEN UIT `data/seo/vlaggen.json` STAAN HIER BEWUST NIET.
   Gemeten: van de veertien typen die de conversielaag kent, hebben er vier
   geen vertaling hierboven, en dat is een keuze en geen omissie.

     gebiedsrapportage        gaat over een gebied en niet over één oplossing
     vastgoedenergieanalyse   is de brede vraag; alles staat op tafel
     appartementenrapportage  idem, voor een woning
     subsidieverkenning       vraagt naar de SUBSIDIEMODULE en niet naar een
                              oplossing uit REGELS; er is geen kernoplossing
                              om vooraan te zetten, en er een verzinnen zou
                              een advies maken van een inventarisatie

   Een rapportage zonder kernvraag draait zoals zij zonder intentie draait:
   `intentieVan()` geeft null en de volgorde blijft die van de matrix. Dat is
   de goede uitkomst — niet elk bezoek heeft een smalle vraag. */

/* De klassen waarin een oplossing 'hier speelt'. Komt de oplossing waarvoor
   iemand kwam hier NIET in voor, dan hoort daar een zin over te staan. */
const SPEELT = new Set([KLASSE.CONCREET, KLASSE.KANSRIJK, KLASSE.COLLECTIEF]);

/**
 * De intentie van een aanvraag, of null.
 * Een onbekende intentie is GEEN fout maar ook geen intentie: de rapportage
 * draait dan zoals zij zonder intentie zou draaien.
 */
export function intentieVan(sleutel) {
  if (!sleutel || typeof sleutel !== 'string') return null;
  const i = INTENTIES[sleutel];
  return i ? { sleutel, ...i } : null;
}

/**
 * Een rangordesleutel per oplossing: lager komt eerder.
 *
 *   0  de kern van de vraag
 *   1  de rand eromheen
 *   2  al het andere
 *
 * Dit is NAAST de klasse-rangorde en niet in plaats daarvan. Een oplossing uit
 * de kern die hier niet relevant is, schuift niet voor een concrete kans: de
 * matrix beslist wat relevant is, de intentie beslist de volgorde binnen een
 * klasse. Een rapportage die laden bovenaan zet omdat de bezoeker daarvoor
 * kwam terwijl het hier nergens op slaat, is een folder.
 */
export function rangorde(intentie) {
  const i = intentieVan(intentie?.sleutel ?? intentie);
  if (!i) return () => 2;
  const kern = new Set(i.kern);
  const rand = new Set(i.rand);
  return (sleutel) => (kern.has(sleutel) ? 0 : rand.has(sleutel) ? 1 : 2);
}

/**
 * Sorteert kansen binnen hun klasse naar de intentie. De klasse-volgorde die
 * de aanroeper al heeft aangebracht, blijft intact.
 *
 * @param {Array} kansen     uit de kansenmatrix, al op klasse gesorteerd
 * @param {string} intentie  sleutel of null
 */
export function sorteerNaarIntentie(kansen, intentie) {
  const i = intentieVan(intentie);
  if (!i || !Array.isArray(kansen)) return kansen;
  const rang = rangorde(i);
  /* Een stabiele sortering binnen gelijke klasse: Array.prototype.sort is in
     Node stabiel, dus gelijke rangen houden hun onderlinge volgorde. */
  return [...kansen].sort((a, b) => {
    if (a.klasse !== b.klasse) return 0;
    return rang(a.sleutel) - rang(b.sleutel);
  });
}

/**
 * HET ANTWOORD OP DE VRAAG WAARMEE IEMAND BINNENKWAM.
 *
 * Geeft een blok terug dat bovenaan de kansenmodule hoort, of null wanneer er
 * geen intentie is. Drie uitkomsten, en zij verschillen wezenlijk:
 *
 *   SPEELT       de oplossing komt hier voor; zeg in welke klasse en waar.
 *   SPEELT_NIET  de oplossing komt hier NIET voor; zeg dat ronduit, met de
 *                reden, en wijs naar wat hier wél speelt.
 *   ONBEKEND     de oplossing is niet beoordeeld — dat hoort niet te kunnen,
 *                en dan zeggen wij dat in plaats van te zwijgen.
 *
 * @param {Array} kansen     uit de kansenmatrix
 * @param {string} intentie  sleutel of null
 */
export function antwoordOpDeVraag(kansen, intentie) {
  const i = intentieVan(intentie);
  if (!i || !Array.isArray(kansen) || !kansen.length) return null;

  const kern = i.kern
    .map((s) => kansen.find((k) => k.sleutel === s))
    .filter(Boolean);

  if (!kern.length) {
    return {
      soort: 'voorbehoud',
      kop: `U kwam voor ${i.aanhef}`,
      tekst:
        `Wij hebben ${i.vraag} in deze rapportage niet beoordeeld. Dat hoort niet zo te zijn; `
        + 'meldt u het ons, dan zoeken wij uit waar het misging.',
    };
  }

  const speelt = kern.filter((k) => SPEELT.has(k.klasse));
  const nietRelevant = kern.filter((k) => k.klasse === KLASSE.NIET_RELEVANT);

  if (speelt.length) {
    const namen = speelt.map((k) => k.naam.toLowerCase());
    return {
      soort: 'voorbehoud',
      kop: `U kwam voor ${i.aanhef} — en dat speelt hier`,
      tekst:
        /* GEEN WERKWOORDSVORM DIE OP DE TELLING RUST. Eerst stond hier
           `${n === 1 ? 'staat' : 'staan'}`, en dat leverde "Zonnepanelen
           staat hieronder" op: één oplossing, maar een meervoudig woord. Een
           zin die het onderwerp vooropzet, hoeft dat onderscheid niet te
           maken. */
        `Hieronder staat als eerste: ${opsomming(namen)} — met de beoordeling erbij. `
        + 'De rest van dit blad gaat over wat er in hetzelfde gesprek thuishoort: niet omdat wij '
        + 'er iets bij willen verkopen, maar omdat deze oplossingen elkaar in de praktijk nodig '
        + 'hebben.',
    };
  }

  /* DE EERLIJKE UITKOMST, en de reden dat deze hele laag bestaat. */
  const anders = kansen
    .filter((k) => SPEELT.has(k.klasse) && !i.kern.includes(k.sleutel))
    .slice(0, 3)
    .map((k) => k.naam.toLowerCase());

  const reden = nietRelevant.length
    ? nietRelevant
      .map((k) => (k.uitsluitingen || []).map((u) => u.waarom || u).join('; '))
      .filter(Boolean)[0]
    : kern.map((k) => k.waarom).filter(Boolean)[0];

  return {
    soort: 'voorbehoud',
    kop: `U kwam voor ${i.aanhef} — en dat is hier niet uw eerste stap`,
    tekst:
      /* DE ZINSBOUW VOLGT DE VRAAG EN NIET ANDERSOM. `vraag` is een
         bijzin ('of hier laadinfrastructuur kan'); die hoort ACHTER het
         werkwoord. Eerst stond hij ervoor en dat las als "Wij hebben of hier
         laadinfrastructuur kan beoordeeld". En de reden is zelf een hele zin,
         dus komt hij achter een punt en niet achter een dubbele punt. */
      `Wij hebben beoordeeld ${i.vraag}, en komen tot de slotsom dat dit hier niet uw eerste `
      + `stap is. ${reden ? `${hoofdletter(zonderPunt(reden))}. ` : ''}`
      + (anders.length
        ? `Wat hier wél speelt, is ${opsomming(anders)}. Dat staat hieronder.`
        : 'Wat hier wél kan, hangt af van gegevens die wij niet hebben; die staan hieronder.')
      + ' Wij zetten dit er met opzet bij: een advies dat altijd ja zegt, is geen advies.',
  };
}

/* ------------------------------------------------------------------ taal */
const hoofdletter = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const zonderPunt = (s) => String(s || '').trim().replace(/\.$/, '');

function opsomming(lijst) {
  const l = (lijst || []).filter(Boolean);
  if (!l.length) return '';
  if (l.length === 1) return l[0];
  return `${l.slice(0, -1).join(', ')} en ${l[l.length - 1]}`;
}

/* ==========================================================================
   DE KEURING
   --------------------------------------------------------------------------
   Draait bij het toetsen. Hij voorkomt het stille falen dat deze laag juist
   moest oplossen: een oplossing die wordt hernoemd, of een intentie die wordt
   toegevoegd zonder dat iemand hier langskomt.
   ========================================================================== */
export function keurIntenties() {
  const bestaande = new Set(REGELS.map((r) => r.sleutel));
  const fouten = [];

  for (const [sleutel, i] of Object.entries(INTENTIES)) {
    if (!i.kern?.length) fouten.push(`'${sleutel}' heeft geen kernoplossing`);
    if (!i.vraag || !i.label || !i.aanhef) {
      fouten.push(`'${sleutel}' mist een vraag, een label of een aanhef`);
    }
    for (const s of [...(i.kern || []), ...(i.rand || [])]) {
      if (!bestaande.has(s)) {
        fouten.push(`'${sleutel}' verwijst naar oplossing '${s}' en die staat niet in REGELS`);
      }
    }
    const dubbel = (i.kern || []).filter((s) => (i.rand || []).includes(s));
    if (dubbel.length) {
      fouten.push(`'${sleutel}' heeft ${dubbel.join(', ')} in zowel kern als rand`);
    }
  }
  if (fouten.length) throw new Error(`INTENTIES deugt niet:\n  ${fouten.join('\n  ')}`);
  return true;
}
