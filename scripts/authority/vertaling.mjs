/* ============================================================================
   AUTHORITY ENGINE — DE VERTALING, EN DE DRIE GRENZEN DIE ERIN VASTZITTEN
   ----------------------------------------------------------------------------
   Dit is het product. Al het andere in deze map haalt op en filtert; hier staat
   wat een ondernemer werkelijk krijgt: wat er verandert, voor wie, per wanneer,
   en wat dat voor hem betekent — met de bron eronder.

   WAT EEN VERTALING IS, EN WAT ZIJ NIET IS. De titel van stcrt-2026-35262 is
   "Terinzagelegging van een ontwerpbesluit tot wijziging van de codes
   elektriciteit, ACM". Daar kan niemand iets mee. In de TEKST staat:

     "Met dit ontwerpbesluit introduceert de ACM vanaf 1 januari 2028
      tijdsafhankelijke transporttarieven voor elektriciteit voor aangeslotenen
      met een grote aansluiting."

   Dát is het bericht: wie een grote aansluiting heeft, gaat per 1 januari 2028
   een tarief betalen dat van het tijdstip afhangt. Een regel die alleen de
   titel overneemt, voegt niets toe. Een regel die zegt dat het al geldt, of
   dat het al besloten is, of dat een batterij de oplossing is, voegt iets toe
   dat de bron niet draagt — en dat is erger dan niets.

   DE DRIE GRENZEN STAAN IN CODE EN NIET IN EEN VOETNOOT:

     1. GEEN JURIDISCH ADVIES EN GEEN NALEVINGSUITSPRAAK.
        Hier staat GEEN tweede nalevingspoort. `toetsVertaling()` roept
        `scanVerbodenBeweringen()` uit `rapport/wetgeving.mjs` aan — dezelfde
        zes patronen W1–W6 die het verplichtingenregister bewaken. Wat hier WEL
        bij komt, is iets anders en geen duplicaat: poort B4 houdt tegen dat een
        vertaling een PRODUCT als antwoord noemt. Dat is geen nalevingsclaim —
        "plaats een batterij" zegt niets over de wet — en wordt door geen van de
        zes W-patronen gevangen. Het is wel precies de manier waarop een
        gezagsproduct in een verkoopblad verandert.
     2. GEEN BEWERING DIE DE BRON NIET DRAAGT.
        Poort B5 eist in ELK tekstveld een letterlijk citaat van minstens
        MINIMUM_CITAAT tekens dat in de opgehaalde besluittekst voorkomt. Niet
        alleen in `handeling` — dat doet poort A2 al — maar ook in `besluit` en
        in `voor_wie`. Poort B1 eist daarbovenop de bron-URL én de datum waarop
        de tekst is opgehaald, want een citaat uit een tekst van onbekende
        herkomst bewijst niets.
     3. EEN DATUM IN DE TOEKOMST IS GEEN GELDEND RECHT.
        `bepaalRechtskracht()` kent vier uitkomsten en `GELDT_NU` is er maar één
        van. Poort B2 houdt elke "geldt nu"-formulering tegen zodra de
        ingangsdatum na de peildatum ligt, en poort B3 houdt tegen dat een
        ontwerpbesluit als genomen besluit wordt opgeschreven. Een ontwerp is
        NOOIT geldend — ook niet als zijn datum al is verstreken.

   HOE DEZE LAAG OP acm-besluiten.mjs STAAT. Die module bezit de vorm (vier
   velden en geen vijfde) en de poorten A1–A4. Deze module bouwt daarop en
   vervangt niets: een vertaling DRAAGT een item van `maakItem()` en wordt
   getoetst met `toetsItem()`. De rechtskracht staat ERNAAST en niet erin —
   want een vijfde veld in dat item zou de vorm breken die daar met een test
   is vastgelegd.
   ========================================================================== */
import { plat, zinRond } from '../rapport/taalpoorten.mjs';
import { scanVerbodenBeweringen } from '../rapport/wetgeving.mjs';
import { OPLOSSINGEN } from '../rapport/contracten.mjs';
import { maakItem, toetsItem, GEEN_ACTIE, MINIMUM_CITAAT, BRONHOSTS } from './acm-besluiten.mjs';

export { GEEN_ACTIE, MINIMUM_CITAAT };

/**
 * De kortste tekst waaruit nog vertaald kan worden.
 *
 * STAAT HIER EN NIET IN `oogst.mjs`, al is het daar dat een tekst wordt
 * opgehaald. Poort B1 valt erop, en een grens die op twee plekken staat loopt
 * uit de pas: dan weigert de oogst een tekst van 150 tekens terwijl de poort er
 * 100 goed vindt. `oogst.mjs` haalt hem hier op.
 *
 * Gemeten: de kortste van de vier opgehaalde besluitteksten is 2.679 tekens.
 * 200 ligt ruim onder elke echte publicatie en ruim boven een foutpagina.
 */
export const MINIMUM_TEKSTLENGTE = 200;

/* ------------------------------------------------------------- RECHTSKRACHT */

/**
 * De vier rechtskrachten, plus ONBEKEND.
 *
 * ONTWERP IS EEN EIGEN WAARDE EN GEEN BIJVOEGLIJK NAAMWOORD BIJ AANGEKONDIGD.
 * Gemeten reden: van de drie landelijke ACM-energiepublicaties in deze
 * meetperiode zijn er twee een terinzagelegging van een ONTWERPbesluit. De
 * voorgenomen datum (1 januari 2028) is toekomstig, maar dat is niet waar het
 * om gaat: het besluit is niet genomen, de zienswijzetermijn liep nog, en de
 * ACM kan het wijzigen of laten. Een ontwerp samenvoegen met "aangekondigd"
 * zou van een voornemen een toezegging maken.
 */
export const RECHTSKRACHT = {
  GELDT_NU: 'GELDT_NU',
  AANGEKONDIGD: 'AANGEKONDIGD',
  ONTWERP: 'ONTWERP',
  ONBEKEND: 'ONBEKEND',
};

export const RECHTSKRACHTLABEL = Object.freeze({
  GELDT_NU: 'Geldt nu',
  AANGEKONDIGD: 'Aangekondigd — gaat later in',
  ONTWERP: 'Ontwerp — nog geen besluit',
  ONBEKEND: 'Ingangsdatum staat niet in de bron',
});

/** De soorten die de oogst kan aanleveren. */
export const SOORT = {
  ONTWERPBESLUIT: 'ONTWERPBESLUIT',
  BESLUIT: 'BESLUIT',
  REGELING: 'REGELING',
  MEDEDELING: 'MEDEDELING',
};

/* GEMETEN VORMEN. Alle vier staan letterlijk in een van de vier besluitteksten
   die ik op 30 november 2026 heb opgehaald:

     "Terinzagelegging van een ontwerpbesluit"        stcrt-2026-31135/-35262/-35263
     "legt vanaf vandaag het ontwerpbesluit ... ter inzage"   idem
     "algemeen verbindend voorschrift (ministeriële regeling)" dcterms:type van -37487
     "Deze regeling treedt in werking"                stcrt-2026-37487            */
const ONTWERPWOORDEN = /\b(?:ontwerpbesluit|ontwerpregeling|terinzagelegging|ter inzage)\b/;
const REGELINGWOORDEN = /\b(?:deze regeling|ministeri[eë]le regeling|algemeen verbindend voorschrift)\b/;

/**
 * Leidt de soort uit de brontekst en de metadata af.
 *
 * ONTWERP GAAT VOOR ALLES. Een tekst die zowel "deze regeling" als
 * "ontwerpbesluit" bevat, is een ontwerp — de zwaarste lezing, want hij levert
 * de minste rechtskracht op. Dat is de kant waarop een twijfelgeval hoort te
 * vallen.
 */
export function bepaalSoort({ besluittekst = '', type = '', titel = '' } = {}) {
  const t = plat([titel, type, besluittekst].filter(Boolean).join(' '));
  if (ONTWERPWOORDEN.test(t)) return SOORT.ONTWERPBESLUIT;
  if (REGELINGWOORDEN.test(t)) return SOORT.REGELING;
  if (/\bbesluit\b/.test(t)) return SOORT.BESLUIT;
  return SOORT.MEDEDELING;
}

/* ------------------------------------------------------------------- DATUMS */

const MAANDEN = Object.freeze({
  januari: 1, februari: 2, maart: 3, april: 4, mei: 5, juni: 6,
  juli: 7, augustus: 8, september: 9, oktober: 10, november: 11, december: 12,
});
const MAANDNAAM = Object.keys(MAANDEN).join('|');

/** `true` wanneer de string een echte kalenderdatum in ISO-vorm is. */
export function isIsoDatum(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/**
 * `1 januari 2028` → `2028-01-01`.
 *
 * Geeft null bij een maand die niet bestaat of een dag die niet in die maand
 * past. `31 februari 2028` is geen datum, en een stille 2028-02-31 zou verder
 * in de keten als geldige datum worden behandeld.
 */
export function nlDatumNaarIso(dag, maandnaam, jaar) {
  const m = MAANDEN[String(maandnaam || '').toLowerCase()];
  if (!m) return null;
  const d = Number(dag);
  const j = Number(jaar);
  if (!Number.isInteger(d) || !Number.isInteger(j)) return null;
  const iso = `${String(j).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return isIsoDatum(iso) ? iso : null;
}

/** Eén dag erbij, in UTC. Voor de vorm "de dag na de datum van uitgifte". */
function dagErbij(iso) {
  if (!isIsoDatum(iso)) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/* DE VIER GEMETEN INGANGSVORMEN, in de volgorde waarin ze voorgaan.

   `treedt in werking` GAAT VOOR `vanaf`, en dat is geen willekeur. In
   stcrt-2026-37487 staat beide soorten taal: "treedt in werking met ingang van
   de dag na de datum van uitgifte" is de werkingsbepaling, terwijl elders in
   dezelfde tekst "van 22 april 2026 tot en met 28 mei 2026" een
   openstellingsperiode beschrijft. Wie de eerste `vanaf`-achtige datum pakt,
   leest een aanvraagtermijn als ingangsdatum.

   TERUGWERKENDE KRACHT IS GEEN INGANGSDATUM en staat daarom niet in deze
   lijst. stcrt-2026-37487 "werkt ten aanzien van artikel I, onderdeel A, terug
   tot en met 22 april 2026"; de regeling treedt in werking na publicatie en
   werkt daarna terug. Die 22 april als ingangsdatum opschrijven zou een
   regeling in het verleden laten beginnen. `leesIngangsdatum()` meldt
   terugwerkende kracht apart. */
const INGANGSVORMEN = [
  {
    vorm: 'TREEDT_IN_WERKING_OP',
    patroon: new RegExp(`treedt\\s+in\\s+werking\\s+(?:met\\s+ingang\\s+van\\s+|op\\s+|per\\s+)(\\d{1,2})\\s+(${MAANDNAAM})\\s+(\\d{4})`, 'i'),
    lees: (m) => nlDatumNaarIso(m[1], m[2], m[3]),
  },
  {
    vorm: 'DAG_NA_UITGIFTE',
    patroon: /treedt\s+in\s+werking\s+met\s+ingang\s+van\s+de\s+dag\s+na\s+de\s+datum\s+van\s+uitgifte/i,
    /* De enige vorm die de publicatiedatum nodig heeft. Zonder die datum is er
       geen ingangsdatum af te leiden, en dan is het antwoord null en geen gok. */
    lees: (_m, ctx) => dagErbij(ctx?.publicatiedatum),
  },
  {
    vorm: 'MET_INGANG_VAN',
    patroon: new RegExp(`met\\s+ingang\\s+van\\s+(\\d{1,2})\\s+(${MAANDNAAM})\\s+(\\d{4})`, 'i'),
    lees: (m) => nlDatumNaarIso(m[1], m[2], m[3]),
  },
  {
    vorm: 'VANAF',
    patroon: new RegExp(`\\bvanaf\\s+(\\d{1,2})\\s+(${MAANDNAAM})\\s+(\\d{4})`, 'i'),
    lees: (m) => nlDatumNaarIso(m[1], m[2], m[3]),
  },
];

const TERUGWERKEND = new RegExp(`werkt\\s+(?:[^.]{0,80}?)\\bterug\\s+tot\\s+en\\s+met\\s+(\\d{1,2})\\s+(${MAANDNAAM})\\s+(\\d{4})`, 'i');
const REACTIETERMIJN = new RegExp(`laatste\\s+dag\\s+waarop\\s+dit\\s+kan\\s+is\\s+(\\d{1,2})\\s+(${MAANDNAAM})\\s+(\\d{4})`, 'i');

/**
 * Leest de ingangsdatum uit de besluittekst.
 *
 * @returns {{datum: string|null, vorm: string, citaat: string|null,
 *            terugwerkend: string|null, waarom: string|null}}
 */
export function leesIngangsdatum(besluittekst, { publicatiedatum = null } = {}) {
  const tekst = String(besluittekst || '');
  if (!tekst.trim()) {
    return { datum: null, vorm: 'GEEN_TEKST', citaat: null, terugwerkend: null,
      waarom: 'er is geen besluittekst waarin een ingangsdatum kan staan' };
  }

  const tw = tekst.match(TERUGWERKEND);
  const terugwerkend = tw ? nlDatumNaarIso(tw[1], tw[2], tw[3]) : null;

  for (const v of INGANGSVORMEN) {
    const m = tekst.match(v.patroon);
    if (!m) continue;

    /* TWEE VERSCHILLENDE DATA IN DEZELFDE VORM IS GEEN KEUZE MAAR EEN STOP.
       Wie bij meerdere data de eerste pakt, kiest in het donker. Gemeten
       aanleiding: in stcrt-2026-35262 staat zowel "vanaf 1 januari 2028" als
       de zienswijzedatum "18 november 2026" — twee data in één tekst, waarvan
       er maar één de ingangsdatum is. Deze toets kijkt per vorm, dus die twee
       botsen niet; maar zodra ze dat in een andere tekst wél doen, moet het
       hier stoppen en niet verderop raden. */
    const alle = [...tekst.matchAll(new RegExp(v.patroon.source, 'gi'))]
      .map((x) => v.lees(x, { publicatiedatum }))
      .filter(Boolean);
    const uniek = [...new Set(alle)];
    if (uniek.length > 1) {
      return {
        datum: null, vorm: v.vorm, citaat: zinRond(tekst, m.index, m[0].length).trim(),
        terugwerkend,
        waarom: `de tekst noemt meer dan één ingangsdatum in de vorm ${v.vorm}: ${uniek.join(', ')}`,
      };
    }

    const datum = v.lees(m, { publicatiedatum });
    if (!datum) {
      return {
        datum: null, vorm: v.vorm, citaat: zinRond(tekst, m.index, m[0].length).trim(),
        terugwerkend,
        waarom: v.vorm === 'DAG_NA_UITGIFTE'
          ? 'de tekst verwijst naar de dag na de uitgifte van de Staatscourant, maar de publicatiedatum is niet meegegeven'
          : 'de gevonden datum is geen kalenderdatum',
      };
    }
    return {
      datum, vorm: v.vorm, citaat: zinRond(tekst, m.index, m[0].length).trim(),
      terugwerkend, waarom: null,
    };
  }

  return {
    datum: null, vorm: 'NIET_GEVONDEN', citaat: null, terugwerkend,
    waarom: 'geen van de vier gemeten ingangsvormen staat in de tekst',
  };
}

/** De laatste dag van een zienswijzetermijn, als de tekst die noemt. */
export function leesReactietermijn(besluittekst, { peildatum } = {}) {
  const m = String(besluittekst || '').match(REACTIETERMIJN);
  if (!m) return null;
  const datum = nlDatumNaarIso(m[1], m[2], m[3]);
  if (!datum) return null;
  const peil = peildatum || new Date().toISOString().slice(0, 10);
  return {
    laatste_dag: datum,
    verstreken: datum < peil,
    citaat: zinRond(String(besluittekst), m.index, m[0].length).trim(),
  };
}

/**
 * Bepaalt de rechtskracht.
 *
 * DE VOLGORDE IS DE REGEL. Ontwerp gaat voor de datum; een ontwerp waarvan de
 * voorgenomen ingangsdatum al verstreken is, is nog steeds een ontwerp en niet
 * plotseling geldend recht.
 */
export function bepaalRechtskracht({ soort, ingangsdatum = null, peildatum = null } = {}) {
  const peil = peildatum || new Date().toISOString().slice(0, 10);
  if (soort === SOORT.ONTWERPBESLUIT) {
    return {
      soort: RECHTSKRACHT.ONTWERP,
      label: RECHTSKRACHTLABEL.ONTWERP,
      ingangsdatum,
      peildatum: peil,
      waarom: 'dit is een ontwerp. De toezichthouder heeft nog niet besloten en kan het wijzigen of laten.',
    };
  }
  if (!ingangsdatum || !isIsoDatum(ingangsdatum)) {
    return {
      soort: RECHTSKRACHT.ONBEKEND,
      label: RECHTSKRACHTLABEL.ONBEKEND,
      ingangsdatum: null,
      peildatum: peil,
      waarom: 'in de bron staat geen ingangsdatum die wij kunnen lezen, dus zeggen wij er geen.',
    };
  }
  if (ingangsdatum > peil) {
    return {
      soort: RECHTSKRACHT.AANGEKONDIGD,
      label: RECHTSKRACHTLABEL.AANGEKONDIGD,
      ingangsdatum,
      peildatum: peil,
      waarom: `de ingangsdatum ${ingangsdatum} ligt na ${peil}; dit is aangekondigd en geldt nog niet.`,
    };
  }
  return {
    soort: RECHTSKRACHT.GELDT_NU,
    label: RECHTSKRACHTLABEL.GELDT_NU,
    ingangsdatum,
    peildatum: peil,
    waarom: `de ingangsdatum ${ingangsdatum} ligt op of voor ${peil}.`,
  };
}

/* --------------------------------------------------------------- DE VERTALING */

/**
 * Bouwt een vertaling.
 *
 * `item` gaat ONGEWIJZIGD door `maakItem()`; deze functie voegt er geen veld
 * aan toe en haalt er geen veld uit. Alles wat deze laag toevoegt, staat
 * ernaast: de rechtskracht, de reactietermijn en de ophaalverantwoording.
 *
 * @returns {{ok: true, vertaling: object} | {ok: false, waarom: string}}
 */
export function maakVertaling({
  sleutel = null, item = null, besluittekst = '', type = '', titel = '',
  bron_url = null, opgehaald = null, publicatiedatum = null, peildatum = null,
} = {}) {
  const vorm = maakItem(item);
  if (!vorm.ok) return { ok: false, waarom: `de vorm van het item klopt niet: ${vorm.waarom}` };
  if (!sleutel || !String(sleutel).trim()) {
    return { ok: false, waarom: 'een vertaling zonder sleutel is niet bij te werken en niet te ontdubbelen' };
  }

  const soort = bepaalSoort({ besluittekst, type, titel });
  const ingang = leesIngangsdatum(besluittekst, { publicatiedatum });
  const peil = peildatum || new Date().toISOString().slice(0, 10);

  return {
    ok: true,
    vertaling: {
      sleutel: String(sleutel).trim(),
      soort,
      item: vorm.item,
      rechtskracht: bepaalRechtskracht({ soort, ingangsdatum: ingang.datum, peildatum: peil }),
      ingang,
      reactietermijn: leesReactietermijn(besluittekst, { peildatum: peil }),
      bron_ophaal: {
        url: bron_url || null,
        opgehaald: opgehaald || null,
        publicatiedatum: publicatiedatum || null,
        tekstlengte: String(besluittekst || '').length,
      },
    },
  };
}

/* --------------------------------------------------------------- DE POORTEN
   B1 tot en met B5. A1–A4 staan in acm-besluiten.mjs; W1–W6 staan in
   rapport/wetgeving.mjs. Deze vijf zijn wat daar NIET staat. */

/* Dezelfde aanhalingsvormen als poort A2 in acm-besluiten.mjs. Die module
   houdt zijn eigen exemplaar omdat zijn vorm met een test is vastgelegd; bij
   de integratie horen de twee één te worden. Zolang dat niet is gebeurd, staat
   hier een letterlijke kopie met deze aantekening erboven — want een stille
   tweede kopie is hoe twee poorten uit elkaar gaan lopen.

   DE NAAD, MET COÖRDINATEN, zodat niemand hem hoeft te reconstrueren. De
   richting is NAAR DIT BESTAND toe en niet ervandaan: `citatenIn()` hieronder
   is de geëxporteerde vorm, met toetsen in test/vertaling.test.mjs. In
   acm-besluiten.mjs staat de kopie op twee plekken — `const CITAATPATROON` op
   regel 69 en de lus die hem gebruikt op regel 222-226, inline in een functie
   zonder eigen naam. De integratiestap is dus: in acm-besluiten.mjs
   `citatenIn` importeren uit dit bestand, die lus erdoor vervangen en regel 69
   weghalen. Er hoeft hier NIETS te worden losgetrokken of geëxporteerd; dat
   stond verkeerd in de oplevering van deze laag. */
const CITAATPATROON = /[„"”']([^„"”']{3,})[”"']/g;

/** De citaten in een tekst, van minstens `MINIMUM_CITAAT` tekens. */
export function citatenIn(tekst) {
  const uit = [];
  CITAATPATROON.lastIndex = 0;
  let m;
  while ((m = CITAATPATROON.exec(String(tekst || ''))) !== null) uit.push(m[1]);
  return uit;
}

/* GELDT-NU-TAAL. De formuleringen die een lezer vertellen dat iets nú van
   kracht is. `geldt vanaf` staat er met opzet NIET bij: "geldt vanaf 1 januari
   2028" is juist de goede formulering voor iets aangekondigds. */
const GELDT_NU_TAAL = /\b(?:geldt\s+(?:nu|al|vandaag|per\s+direct|reeds)|geldt\s+met\s+onmiddellijke\s+ingang|is\s+(?:nu\s+|al\s+|reeds\s+)?van\s+kracht|nu\s+van\s+toepassing|per\s+direct\s+van\s+kracht|vanaf\s+nu|sinds\s+vandaag|inmiddels\s+van\s+kracht)\b/;

/* BESLUITTAAL. Een ontwerp mag niet als genomen besluit worden opgeschreven. */
const BESLUITTAAL = /\b(?:heeft\s+besloten|is\s+besloten|besloot|heeft\s+vastgesteld|is\s+vastgesteld|stelde\s+vast|definitief\s+besloten)\b/g;

/* PRODUCTWOORDEN. Komen uit `OPLOSSINGEN` in rapport/contracten.mjs — de twaalf
   oplossingen van Vibe Energy — en zijn hier niet opnieuw opgeschreven. `vibe`
   staat erbij als merknaam; `vibe.control` staat al in OPLOSSINGEN maar een
   losse merkvermelding hoort er ook onder.

   WAAROM DIT GEEN TWEEDE NALEVINGSPOORT IS. De zes W-patronen in
   wetgeving.mjs vangen uitspraken OVER DE WET ("u voldoet", "compliant",
   "gecertificeerd"). "Met een batterij lost u dit op" is geen uitspraak over
   de wet en glipt daar dus langs, terwijl het precies de regel is die een
   bulletin over officiële publicaties in een verkoopbericht verandert. */
const PRODUCTWOORDEN = Object.freeze([...new Set([
  ...OPLOSSINGEN.map((o) => plat(o.naam).replace(/\s*\(.*\)\s*/, '').trim()),
  ...OPLOSSINGEN.map((o) => plat(o.sleutel)),
  'vibe energy', 'vibe.control', 'vibe home',
].filter((w) => w.length >= 4))]);

/* OP WOORDGRENS EN NIET OP DEELSTRING. `laden` is de oplossingsleutel voor
   laadinfrastructuur, en het staat als deelstring in `geladen`, `beladen` en
   `overladen` — alle drie gewone woorden in een tekst over elektriciteit. Een
   deelstringtoets zou daar vuren en een juiste vertaling afkeuren. Dezelfde
   keuze als bij filter F5, en om dezelfde reden. */
const PRODUCTPATRONEN = Object.freeze(PRODUCTWOORDEN.map((w) => ({
  woord: w,
  patroon: new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`),
})));

/* De woorden die van een vermelding een AANBEVELING maken. Een vertaling mag
   een technische term gebruiken wanneer de BRON hem gebruikt — de ACM-tekst
   gaat zelf over transporttarieven. Wat niet mag, is het noemen van een
   oplossing als antwoord. Daarom kijkt B4 naar de combinatie, per zin. */
const AANBEVELINGSTAAL = /\b(?:oploss\w*|advies|adviseren|adviseert|overweeg\w*|aanrad\w*|raden\s+(?:wij\s+)?aan|kies\s+voor|neem\s+contact|vraag\s+(?:een\s+)?(?:advies|offerte|scan)|laat\s+(?:een\s+)?scan|plaats\s+(?:een|uw)|investeer\w*|bespaar\w*|profiteer\w*|antwoord\s+(?:hier)?op|helpt\s+(?:u|hierbij)|lost\s+\w+\s+op)\b/;

/** De tekstvelden van een vertaling, met hun pad. */
function tekstvelden(v) {
  return [
    { veld: 'besluit', tekst: v?.item?.besluit },
    { veld: 'voor_wie', tekst: v?.item?.voor_wie },
    { veld: 'handeling', tekst: v?.item?.handeling },
  ].filter((x) => typeof x.tekst === 'string' && x.tekst.trim());
}

/* ================================================================== POORT B1
   Elke uitspraak draagt de bron-URL en de datum waarop hij is opgehaald.

   WAAROM DE OPHAALDATUM NAAST DE PUBLICATIEDATUM STAAT. De publicatiedatum
   zegt wanneer de Staatscourant het stuk uitgaf; de ophaaldatum zegt wanneer
   WIJ het lazen. Daartussen kan een rectificatie zitten — gemeten vorm:
   `stcrt-2025-42323-n1`, waar de `-n1` een gewijzigde versie aanduidt. Zonder
   ophaaldatum is niet te zeggen welke versie wij hebben vertaald. */
function b1(v) {
  const uit = [];
  const o = v?.bron_ophaal || {};
  if (!o.url || !String(o.url).trim()) {
    uit.push('er is geen bron-URL van de tekst waaruit is vertaald');
  } else {
    let host = null;
    try { host = new URL(String(o.url)).hostname; } catch { host = null; }
    if (!host) uit.push(`"${o.url}" is geen geldige URL`);
    else if (!BRONHOSTS.includes(host)) uit.push(`${host} is geen CC0-bronhost van deze keten`);
  }
  if (!o.opgehaald) uit.push('er is geen datum waarop de tekst is opgehaald');
  else if (!isIsoDatum(o.opgehaald)) uit.push(`"${o.opgehaald}" is geen ophaaldatum in de vorm JJJJ-MM-DD`);
  else if (o.opgehaald > (v?.rechtskracht?.peildatum || new Date().toISOString().slice(0, 10))) {
    uit.push(`de ophaaldatum ${o.opgehaald} ligt na de peildatum`);
  }
  /* GEEN TEKST IS GEEN VERTALING. Een vertaling met tekstlengte 0 is uit niets
     gemaakt, en dan bewijst elk citaat erin niets. */
  if (!Number.isInteger(o.tekstlengte) || o.tekstlengte < MINIMUM_TEKSTLENGTE) {
    uit.push(`de opgehaalde tekst is ${o.tekstlengte ?? 'onbekend'} tekens lang; te kort om uit te vertalen`);
  }
  return uit;
}

/* ================================================================== POORT B2
   Een datum in de toekomst is geen geldend recht.

   DRIE KANTEN, want er zijn drie manieren om dit mis te doen:
     a. de rechtskracht zegt GELDT_NU terwijl de ingangsdatum nog moet komen;
     b. de tekst zegt "geldt nu" terwijl de rechtskracht iets anders zegt;
     c. de rechtskracht zegt GELDT_NU zonder dat er een ingangsdatum is. */
function b2(v, context) {
  const uit = [];
  const r = v?.rechtskracht || {};
  const peil = r.peildatum || context?.peildatum || new Date().toISOString().slice(0, 10);
  const ingang = r.ingangsdatum;

  if (ingang && isIsoDatum(ingang) && ingang > peil && r.soort === RECHTSKRACHT.GELDT_NU) {
    uit.push(`de ingangsdatum ${ingang} ligt na ${peil}, dus de rechtskracht kan geen ${RECHTSKRACHT.GELDT_NU} zijn`);
  }
  if (r.soort === RECHTSKRACHT.GELDT_NU && (!ingang || !isIsoDatum(ingang))) {
    uit.push(`${RECHTSKRACHT.GELDT_NU} zonder leesbare ingangsdatum is een bewering zonder grond`);
  }
  if (r.soort !== RECHTSKRACHT.GELDT_NU) {
    for (const { veld, tekst } of tekstvelden(v)) {
      const p = plat(tekst);
      const m = p.match(GELDT_NU_TAAL);
      if (m) {
        uit.push(`${veld}: "${m[0]}" zegt dat het nu geldt, maar de rechtskracht is ${r.soort}`);
      }
    }
  }
  return uit;
}

/* ================================================================== POORT B3
   Een ontwerp is geen besluit.

   PER ZIN, met `zinRond()`, om dezelfde gemeten reden als poort A4: een
   voorbehoud in zin één dekt een bewering in zin vier niet. Het woord `ontwerp`
   in dezelfde zin vrijwaart — "de ACM heeft het ontwerpbesluit vastgesteld" is
   waar en mag. */
function b3(v) {
  if (v?.soort !== SOORT.ONTWERPBESLUIT) return [];
  const uit = [];
  for (const { veld, tekst } of tekstvelden(v)) {
    const p = plat(tekst);
    BESLUITTAAL.lastIndex = 0;
    let m;
    while ((m = BESLUITTAAL.exec(p)) !== null) {
      const zin = zinRond(p, m.index, m[0].length);
      if (/\bontwerp/.test(zin) || /\bvoornemen\b/.test(zin)) continue;
      uit.push(`${veld}: "${m[0]}" schrijft een ontwerp op als genomen besluit — ${zin.trim().slice(0, 90)}`);
    }
  }
  return uit;
}

/* ================================================================== POORT B4
   Geen product als oplossing.

   PER ZIN EN OP DE COMBINATIE van een productwoord en aanbevelingstaal. De
   losse toets op een productwoord zou te streng zijn: `aansluiting` is een
   oplossingsleutel én het woord waarmee de ACM zijn eigen doelgroep aanduidt
   ("aangeslotenen met een grote aansluiting"). Dan zou elke juiste vertaling
   van stcrt-2026-35262 afgekeurd worden. De losse toets op aanbevelingstaal
   zou te ruim zijn: "het ontwerpbesluit is de oplossing van de ACM voor
   netcongestie" is een beschrijving van de bron.

   DE COMBINATIE IS WEL HET GEVAL DAT MOET STOPPEN: een zin die een oplossing
   van Vibe Energy noemt ÉN hem aanbeveelt. Dat is de zin die van een bulletin
   een advertentie maakt, en hij is niet met een voetnoot te repareren. */
function b4(v) {
  const uit = [];
  for (const { veld, tekst } of tekstvelden(v)) {
    const p = plat(tekst);
    /* Per zin, met de zinnen zoals `zinRond` ze knipt: op zinseindes. */
    const zinnen = p.split(/(?<=[.!?])\s+/);
    for (const zin of zinnen) {
      const product = PRODUCTPATRONEN.filter((p) => p.patroon.test(zin)).map((p) => p.woord);
      if (!product.length) continue;
      const aanbeveling = zin.match(AANBEVELINGSTAAL);
      if (!aanbeveling) continue;
      uit.push(
        `${veld}: deze zin noemt ${product.join(', ')} én beveelt aan ("${aanbeveling[0]}") — `
        + `een vertaling van een officiële publicatie draagt geen aanbod. Zin: ${zin.trim().slice(0, 110)}`
      );
    }
  }
  /* DE MERKNAAM MAG NERGENS, ook niet zonder aanbevelingstaal. Vibe Energy
     noemen in een vertaling van een overheidsbesluit suggereert een verband
     dat de bron niet legt. */
  for (const { veld, tekst } of tekstvelden(v)) {
    if (/\bvibe\b/i.test(tekst)) {
      uit.push(`${veld}: de naam Vibe komt in de vertaling voor; de bron noemt hem niet`);
    }
  }
  return uit;
}

/* ================================================================== POORT B5
   Geen bewering die de bron niet draagt — in ELK tekstveld.

   WAT POORT A2 AL DOET EN WAT HIER BIJ KOMT. A2 eist een letterlijk citaat in
   `handeling`. Dat was de scherpste plek, want daar staat het advies. Maar de
   bewering die een lezer ONTHOUDT staat in `besluit` ("wat verandert er") en
   `voor_wie`, en daar eiste niets een citaat. Deze poort trekt dezelfde eis
   over die twee velden.

   DE VASTE ZIN GEEN_ACTIE IS VRIJGESTELD, net als bij A2: dat is onze eigen
   vaste formulering voor "de bron schrijft niets voor", geen bewering over de
   bron.

   ZONDER BESLUITTEKST KEURT DEZE POORT AF. Een onbeslisbare poort hoort af te
   keuren; dat is dezelfde keuze als bij A2 en om dezelfde reden. */
function b5(v, context) {
  const bron = plat(context?.besluittekst || '');
  const velden = tekstvelden(v).filter((x) => x.tekst.trim() !== GEEN_ACTIE);
  if (!velden.length) return [];
  if (!bron) {
    return [`er is geen besluittekst om ${velden.map((x) => x.veld).join(' en ')} aan te toetsen`];
  }

  const uit = [];
  for (const { veld, tekst } of velden) {
    const citaten = citatenIn(tekst);
    if (!citaten.length) {
      uit.push(`${veld}: geen letterlijk citaat uit de bron; zonder citaat is dit onze eigen formulering`);
      continue;
    }
    const lang = citaten.filter((c) => plat(c).length >= MINIMUM_CITAAT);
    if (!lang.length) {
      uit.push(`${veld}: het langste citaat is korter dan ${MINIMUM_CITAAT} tekens en bewijst geen herkomst`);
      continue;
    }
    const ontbreekt = lang.filter((c) => !bron.includes(plat(c)));
    if (ontbreekt.length) {
      uit.push(`${veld}: dit fragment staat niet in de besluittekst — "${ontbreekt[0].slice(0, 70)}"`);
    }
  }
  return uit;
}

export const VERTAALPOORTEN = Object.freeze([
  { code: 'B1', regel: 'Elke vertaling draagt de bron-URL van de tekst en de datum waarop die is opgehaald.', toets: b1 },
  { code: 'B2', regel: 'Een ingangsdatum in de toekomst levert nooit "geldt nu".', toets: b2 },
  { code: 'B3', regel: 'Een ontwerp wordt nooit als genomen besluit opgeschreven.', toets: b3 },
  { code: 'B4', regel: 'Een vertaling noemt geen product of dienst als oplossing.', toets: b4 },
  { code: 'B5', regel: 'Elk tekstveld draagt een letterlijk citaat dat in de besluittekst voorkomt.', toets: b5 },
]);

/**
 * Toetst één vertaling op alles: de vorm, A1–A4, W1–W6 en B1–B5.
 *
 * DE DRIE LAGEN STAAN NAAST ELKAAR EN NIET IN ELKAAR, zodat een bevinding
 * zegt WELKE poort hem vond. Een rapport dat alleen "afgekeurd" zegt, is geen
 * rapport.
 *
 * @param {object} vertaling  uitkomst van `maakVertaling().vertaling`
 * @param {object} context    { besluittekst?, periode?: { vanaf, tot }, peildatum? }
 */
export function toetsVertaling(vertaling, context = {}) {
  const bevindingen = [];

  /* A1–A4 op het item binnen de vertaling. */
  const a = toetsItem(vertaling?.item || {}, context);
  for (const b of a.bevindingen) bevindingen.push({ laag: 'A', ...b });

  /* W1–W6 over de HELE vertaling, inclusief de rechtskrachtteksten en de
     citaten. Dat is bewust ruim: een nalevingsclaim in een `waarom`-veld is
     net zo erg als een in `besluit`, en een nalevingsclaim die wij uit de bron
     overnemen blijft een nalevingsclaim in ons product. */
  for (const w of scanVerbodenBeweringen(vertaling, 'vertaling')) {
    bevindingen.push({ laag: 'W', code: w.code, regel: w.waarom, waarom: `${w.pad}: "${w.tekst}"` });
  }

  /* B1–B5. */
  for (const poort of VERTAALPOORTEN) {
    for (const waarom of poort.toets(vertaling, context)) {
      bevindingen.push({ laag: 'B', code: poort.code, regel: poort.regel, waarom });
    }
  }

  return { ok: bevindingen.length === 0, sleutel: vertaling?.sleutel || null, bevindingen };
}

/**
 * Toetst een reeks vertalingen.
 *
 * Geeft per vertaling de uitkomst ÉN een totaal, en meldt een dubbele sleutel
 * als eigen bevinding: twee vertalingen van hetzelfde besluit in één bulletin
 * is een redactiefout die verderop niemand meer opmerkt.
 */
export function toetsVertalingen(vertalingen, contextPer = {}) {
  const lijst = Array.isArray(vertalingen) ? vertalingen : [];
  const per = lijst.map((v) => toetsVertaling(v, contextPer[v?.sleutel] || {}));

  const gezien = new Map();
  for (const v of lijst) {
    const s = v?.sleutel || '(geen sleutel)';
    gezien.set(s, (gezien.get(s) || 0) + 1);
  }
  const dubbel = [...gezien.entries()].filter(([, n]) => n > 1).map(([s]) => s);
  for (const s of dubbel) {
    const doel = per.find((p) => p.sleutel === s);
    const bevinding = { laag: 'B', code: 'B0', regel: 'Een sleutel komt één keer voor.', waarom: `sleutel ${s} komt ${gezien.get(s)} keer voor` };
    if (doel) { doel.bevindingen.push(bevinding); doel.ok = false; }
  }

  return {
    ok: per.every((x) => x.ok),
    getoetst: per.length,
    afgekeurd: per.filter((x) => !x.ok).length,
    per,
  };
}
