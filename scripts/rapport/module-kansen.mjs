/* ============================================================================
   MODULE — DE KANSENMATRIX
   ----------------------------------------------------------------------------
   De rapportagekant van `kansen/`. Vervangt de oude oplossingenmodule.

   WAAROM HIJ KORTER IS DAN ZIJN VOORGANGER.
   De oude module drukte twaalf oplossingen af met per oplossing een alinea
   van circa 150 tekens. Gemeten: vier bladen, waarvan drie met rijen die
   'nader te onderzoeken' zeiden in twaalf varianten. Een lezer die drie
   bladen lang hetzelfde antwoord krijgt, leest het vierde niet meer.

   Nu staat in het KERNRAPPORT alleen wat er te doen is: de concrete kansen,
   de kansrijke, en de collectieve — elk met de reden en de vervolgstap. De
   oplossingen die op aanvullende gegevens wachten, staan samengevat in één
   blok: welke het zijn en welk gegeven ze alle tegelijk zou ontsluiten. De
   volledige matrix met alle acht assen gaat naar de TECHNISCHE BIJLAGE.

   DAT IS GEEN WEGLATEN. Elke oplossing komt voor, elke reden staat er, en de
   bijlage draagt de volledige onderbouwing. Wat verdwijnt is de herhaling.
   ========================================================================== */
import { MODULESTATUS } from './contracten.mjs';
import { kansenmatrix } from './kansen/matrix.mjs';
import { sorteerNaarIntentie, antwoordOpDeVraag } from './intentie.mjs';
import { gegevenTekst } from './kansen/regels.mjs';
import {
  KLASSE, KLASSELABEL, KLASSEUITLEG, COMMERCIEEL, TECHNISCH, FINANCIEEL, BEWIJS, URGENTIE,
} from './kansen/assen.mjs';

const NAAM = 'Waar hier energiekansen liggen';
const SLEUTEL = 'kansen';

const BEWIJSLABEL = {
  GEMETEN: 'gemeten in een openbaar register',
  BEREKEND: 'berekend uit gemeten gegevens',
  AANGELEVERD: 'door u opgegeven',
  AFGELEID: 'afgeleid',
  SECTORHYPOTHESE: 'wat in deze sector gebruikelijk is',
  GEEN: 'geen',
};

const TECHNISCHLABEL = {
  AANGETOOND: 'aangetoond', WAARSCHIJNLIJK: 'waarschijnlijk',
  BELEMMERD: 'belemmerd', ONMOGELIJK: 'niet mogelijk', ONBEKEND: 'nog niet vastgesteld',
};

const FINANCIEELLABEL = {
  RENDABEL: 'rendabel', WAARSCHIJNLIJK: 'waarschijnlijk rendabel', MARGINAAL: 'marginaal',
  NIET_RENDABEL: 'niet rendabel',
  GEEN_PRIJS: 'geen vastgestelde prijs beschikbaar',
  GEEN_VERBRUIK: 'niet te bepalen zonder uw verbruik',
  ONBEKEND: 'nog niet doorgerekend',
};

const COMMERCIEELLABEL = {
  AANGETOOND: 'aangetoond', PLAUSIBEL: 'plausibel', AFHANKELIJK: 'hangt af van een gegeven',
  GEEN: 'geen aanleiding', ONBEKEND: 'onbekend',
};

/* ==========================================================================
   HET KERNBLOK — wat er te doen is
   ========================================================================== */
function handelingsblok(kansen) {
  const teDoen = kansen.filter((k) => [KLASSE.CONCREET, KLASSE.KANSRIJK, KLASSE.COLLECTIEF].includes(k.klasse));
  if (!teDoen.length) return null;

  return {
    soort: 'tabel',
    kop: 'Wat hier te onderzoeken valt',
    kolommen: ['Oplossing', 'Beoordeling', 'Waarop dit rust'],
    rijen: teDoen.map((k) => [
      k.naam,
      KLASSELABEL[k.klasse],
      k.waarom,
    ]),
    voet:
      'Een CONCRETE KANS rust op een gegeven dat wij in een openbaar register hebben gemeten of dat '
      + 'u zelf heeft opgegeven. KANSRIJK betekent dat er een uitlegbare reden is maar geen gemeten '
      + 'gegeven; die reden staat erbij, zodat u zelf kunt beoordelen of zij voor uw situatie opgaat. '
      + 'COLLECTIEF betekent dat de kans bestaat maar dat het besluit niet bij u alleen ligt.',
  };
}

/* ==========================================================================
   HET WACHTBLOK — wat één gegeven tegelijk zou ontsluiten
   --------------------------------------------------------------------------
   Commercieel het belangrijkste blok van de hele rapportage. In plaats van
   zes rijen die elk 'wij hebben uw verbruik nodig' zeggen, staat er één zin:
   deze zes oplossingen wachten op hetzelfde gegeven.
   ========================================================================== */
/**
 * Een zinsdeel wordt een zin: hoofdletter voorop, afsluitend leesteken achter.
 * Laat bestaande interpunctie staan en raakt een lege tekst niet aan.
 */
function alsZin(tekst) {
  const t = String(tekst || '').trim();
  if (!t) return '';
  const met = t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?…]$/.test(met) ? met : `${met}.`;
}

function wachtblok(kansen) {
  const wachtend = kansen.filter((k) => k.klasse === KLASSE.AFHANKELIJK);
  if (!wachtend.length) return null;

  /* Groeperen op de SLEUTEL van het eerste benodigde gegeven, niet op de
     tekst. Twee regels die beide kwartierdata nodig hebben, schreven dat net
     anders op en groepeerden daardoor niet; de kop meldde dan '6 oplossingen
     wachten op één gegeven' met drie regels eronder. */
  const perGegeven = new Map();
  for (const k of wachtend) {
    const sleutel = k.vervolggegevens[0];
    if (!sleutel) continue;
    if (!perGegeven.has(sleutel)) perGegeven.set(sleutel, []);
    perGegeven.get(sleutel).push(k.naam);
  }
  if (!perGegeven.size) return null;

  const stappen = [...perGegeven.entries()]
    .sort((a, b) => b[1].length - a[1].length)
    .map(([sleutel, namen]) => {
      const tekst = gegevenTekst(sleutel);
      return {
        /* GEEN `wie`: in dit blok is dat altijd 'u' en de renderer laat de
           kolom dan weg. Zie de toelichting bij `soort: 'stappen'`. */
        wat: tekst.charAt(0).toUpperCase() + tekst.slice(1),
        waarom: namen.length === 1
          ? `Hiermee kunnen wij ${namen[0].toLowerCase()} beoordelen.`
          : `Hiermee kunnen wij ${namen.length} oplossingen tegelijk beoordelen: ${namen.join(', ').toLowerCase()}.`,
      };
    });

  /* DE KOP TELT WAT ER ONDER STAAT. Hij noemde het aantal OPLOSSINGEN en
     suggereerde daarmee één gegeven, terwijl er meer regels onder stonden. */
  const n = perGegeven.size;
  return {
    soort: 'stappen',
    kop: n === 1
      ? `${wachtend.length} oplossingen wachten op één gegeven`
      : `${wachtend.length} oplossingen wachten op ${n} gegevens`,
    stappen,
  };
}

/* ==========================================================================
   HET UITSLUITBLOK — wat hier niet hoeft
   ========================================================================== */
function uitsluitblok(kansen) {
  const niet = kansen.filter((k) => k.klasse === KLASSE.NIET_RELEVANT);
  if (!niet.length) return null;
  return {
    soort: 'kenmerken',
    kop: 'Wat hier niet aan de orde is',
    regels: niet.map((k) => ({
      label: k.naam,
      waarde: k.uitsluitingen[0] || k.waarom,
      herkomst: 'AFGELEID',
      bron: 'eigen beoordeling van Vibe Energy',
    })),
  };
}

/* ==========================================================================
   HET ONVOLDOENDE-BLOK
   ========================================================================== */
function onvoldoendeblok(kansen) {
  const geen = kansen.filter((k) => k.klasse === KLASSE.ONVOLDOENDE);
  if (!geen.length) return null;
  return {
    soort: 'voorbehoud',
    kop: `Over ${geen.length === 1 ? 'één oplossing' : `${geen.length} oplossingen`} kunnen wij niets zeggen`,
    tekst:
      `${geen.map((k) => k.naam).join(', ')}. Over deze hebben wij geen enkel gegeven waarop een `
      + 'beoordeling kan rusten. Dat is geen afwijzing: het betekent dat wij niet gokken.',
  };
}

/* ==========================================================================
   DE TECHNISCHE BIJLAGE — de volledige matrix
   --------------------------------------------------------------------------
   Acht assen per oplossing. Hoort niet in het kernrapport: wie dit leest, is
   een adviseur of een technisch inkoper, en die heeft de tabel in deze vorm
   juist wel nodig.
   ========================================================================== */
/**
 * De urgentieredenen voor het blok "Waarom dit niet kan wachten", ontdubbeld.
 *
 * ══════════ EEN REDEN DIE IN EEN ANDERE STAAT, VOEGT NIETS TOE ══════════════
 * GEZIEN OP BLAD 6 VAN DE PRODUCTIERAPPORTAGE, 7 december 2026, bij de visuele
 * controle die §1 van de activeringsopdracht voorschrijft. Dat blok droeg vier
 * zinnen die alle vier begonnen met "de netbeheerder meldt in dit gebied een
 * beperking op…". In een document dat commercieel overtuigend moet zijn, leest
 * dat als machinewerk.
 *
 * `new Set` ving ze niet, want zij zijn niet IDENTIEK: het gebied heeft één
 * congestiestand, maar verschillende kansregels benoemen hem elk met een eigen
 * staart. Twee ervan verhielden zich als deeltekst tot elkaar — de korte
 * variant uit kansen/matrix.mjs staat letterlijk in de langere uit
 * kansen/regels.mjs.
 *
 * DEZE ONTDUBBELING KENT GEEN NEDERLANDS. Zij laat een reden vallen die ALS
 * TEKST in een andere voorkomt en houdt de langste. Geen woordpatroon, geen
 * lijst van zinnen — die zouden verouderen zodra iemand een reden
 * herformuleert, en dat is in deze boom drieëntwintig keer de oorzaak geweest.
 *
 * WAT ZIJ NIET OPLOST, en dat staat zo in het activeringsverslag: een gebied
 * met een beperking in BEIDE richtingen levert daarnaast de twee enkelzijdige
 * redenen op ("op afname" en "op teruglevering"). Die zijn geen deeltekst van
 * de gecombineerde en blijven dus staan — vier zinnen worden er drie en geen
 * twee. Dat laatste vraagt een signaalsleutel per reden in kansen/regels.mjs
 * én kansen/matrix.mjs, en dat is een wijziging over twee regelmodules: geen
 * "eenvoudig af te werken pakkingsprobleem" in de zin van §1.
 */
export function ontdubbelRedenen(redenen) {
  const uniek = [...new Set((redenen || []).filter(Boolean))]
    /* De langste eerst, zodat een deeltekst altijd ná zijn omhulsel staat en
       de informatieve variant degene is die blijft. */
    .sort((a, b) => b.length - a.length);
  return uniek.filter((r, i) => !uniek.some((ander, j) => j < i && ander.includes(r)));
}

export function kansenBijlage(kansen) {
  return {
    soort: 'tabel',
    kop: 'De volledige beoordeling per oplossing',
    kolommen: ['Oplossing', 'Commercieel', 'Technisch', 'Financieel', 'Bewijs', 'Gegevens'],
    rijen: kansen.map((k) => [
      k.naam,
      COMMERCIEELLABEL[k.commercieel],
      TECHNISCHLABEL[k.technisch],
      FINANCIEELLABEL[k.financieel],
      BEWIJSLABEL[k.bewijs],
      k.data.tekst,
    ]),
    voet:
      'Deze zes kolommen zijn afzonderlijke beoordelingen en geen onderdelen van één cijfer. Een '
      + 'oplossing kan commercieel aangetoond relevant zijn terwijl de techniek nog niet is '
      + 'vastgesteld — dat is de normale volgorde en geen tegenspraak. De kolom BEWIJS zegt waarop '
      + 'de commerciële beoordeling rust; alleen een meting, een berekening of uw eigen opgave kan '
      + 'een concrete kans dragen.',
  };
}

/* ============================================================================
   DE KANSEN VOOR ÉÉN RAPPORT — ÉÉN AANROEP, TWEE BLADEN
   ----------------------------------------------------------------------------
   §32 eist de commerciële kansen op het EERSTE inhoudelijke blad, en dat blad
   wordt door een andere module gemaakt. De engine geeft elke module alleen
   `(feiten, ctx)` mee — een module ziet de uitkomst van een andere module
   nooit — dus de managementsamenvatting moet de matrix zelf bevragen.

   DAAROM STAAT DE AANROEP HIER EN NIET TWEE KEER. Zou de samenvatting
   `kansenmatrix()` met eigen opties aanroepen, dan is er een TWEEDE
   ingangspunt naar dezelfde laag, en dat wordt de zwakste: `prijzenBeschikbaar`
   of de intentiesortering gaat daar één keer niet mee, en dan noemt blad 1 een
   andere kans dan het kansenblad. Deze functie is het enige punt waar die
   opties worden gezet; beide bladen lezen dezelfde uitkomst.

   DE SORTERING HOORT ERBIJ. `sorteerNaarIntentie` verandert de BEOORDELING
   niet — die staat al vast op bewijs — maar wel de volgorde, en blad 1 noemt de
   eerste kansen. Zonder de sortering hier zou blad 1 een andere kans bovenaan
   zetten dan het kansenblad.
   ========================================================================== */
/**
 * @param {object} feiten
 * @param {object} ctx
 * @returns {{kansen: object[], telling: object, intentie: string|null}}
 */
export function kansenVoorRapport(feiten, ctx = {}) {
  const uitkomst = kansenmatrix(feiten, ctx, {
    prijzenBeschikbaar: Boolean(ctx.prijzenBeschikbaar),
  });
  const intentie = ctx.intentie || feiten?._intentie || null;
  return {
    ...uitkomst,
    kansen: sorteerNaarIntentie(uitkomst.kansen, intentie),
    intentie,
  };
}

/* ==========================================================================
   DE MODULE
   ========================================================================== */
export function kansenModule(feiten, ctx = {}) {
  if (!feiten || typeof feiten !== 'object' || feiten._blokkade) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom: feiten?._blokkade
        ? `Er is voor deze aanvraag geen rapportage opgesteld: ${String(feiten._blokkade).replace(/\.$/, '')}.`
        : 'Er zijn geen feiten aangeleverd om kansen tegen te beoordelen.',
    };
  }

  /* DE ZOEKINTENTIE BEPAALT DE VOLGORDE EN NOOIT DE BEOORDELING.
     `kansenmatrix` heeft de klassen al vastgesteld op bewijs; hier schuift
     alleen binnen een klasse de oplossing naar voren waarvoor iemand kwam.
     Een kernoplossing die hier NIET relevant is, schuift dus NIET voor een
     concrete kans — dat zou van een advies een folder maken.

     VIA `kansenVoorRapport()` EN NIET MEER MET EEN EIGEN AANROEP: de
     managementsamenvatting leest dezelfde uitkomst, en dan hoort er één plek te
     zijn waar de opties en de sortering worden gezet. Zie de toelichting daar. */
  const uitkomst = kansenVoorRapport(feiten, ctx);
  const { kansen, intentie } = uitkomst;

  /* HET ANTWOORD OP DE VRAAG WAARMEE IEMAND BINNENKWAM, bovenaan het blad.
     Juist als het antwoord NEE is, hoort het er te staan: wie van een
     laadpleinpagina komt en hier leest dat laden niet de eerste stap is,
     krijgt informatie die hij nergens anders gratis krijgt. */
  const antwoord = antwoordOpDeVraag(kansen, intentie);

  const blokken = [
    antwoord,
    handelingsblok(kansen),
    wachtblok(kansen),
    uitsluitblok(kansen),
    onvoldoendeblok(kansen),
  ].filter(Boolean);

  /* URGENTIE KRIJGT EEN EIGEN BLOK, maar alleen als er werkelijk iets dringt.
     Een urgentieblok dat bij elke rapportage verschijnt, is een
     verkoopformule en geen informatie. */
  const dringend = kansen.filter(
    (k) => k.urgentie === URGENTIE.KNELPUNT || k.urgentie === URGENTIE.TERMIJN,
  );
  if (dringend.length) {
    /* De urgentieredenen zijn ZINSDELEN. Zij worden elders midden in een zin
       gebruikt en beginnen daarom klein en eindigen zonder punt. Achter elkaar
       geplakt met een spatie leverde dat op blad 6 letterlijk op:
       "…staat achter in de rij Dat raakt optimalisatie…" — twee zinnen zonder
       punt ertussen, beginnend met een kleine letter. Een zinsdeel wordt hier
       een zin, en dat gebeurt op één plek zodat elke volgende reden het erft. */
    /* ══════════ EEN REDEN DIE IN EEN ANDERE STAAT, VOEGT NIETS TOE ══════════
       GEZIEN OP BLAD 6 VAN DE PRODUCTIERAPPORTAGE, 7 december 2026, bij de
       visuele controle die §1 van de activeringsopdracht voorschrijft. Het
       blok "Waarom dit niet kan wachten" droeg vier zinnen die alle vier
       begonnen met "de netbeheerder meldt in dit gebied een beperking op…".
       Dat leest als machinewerk in een document dat commercieel overtuigend
       moet zijn.

       `new Set` ving ze niet, want zij zijn niet IDENTIEK: het gebied heeft
       één congestiestand, maar verschillende kansregels benoemen hem elk met
       een eigen staart. Twee ervan verhielden zich als deeltekst tot elkaar —
       de korte variant uit kansen/matrix.mjs staat letterlijk in de langere
       uit kansen/regels.mjs.

       DEZE ONTDUBBELING IS STRUCTUREEL EN KENT GEEN NEDERLANDS: zij laat een
       reden vallen die ALS TEKST in een andere voorkomt, en houdt de langste.
       Geen patroon op woorden, geen lijst van zinnen — die zouden verouderen
       zodra iemand een reden herformuleert.

       WAT ZIJ NIET OPLOST, en dat staat in het activeringsverslag: een gebied
       met een beperking in BEIDE richtingen levert daarnaast nog de twee
       enkelzijdige redenen op ("op afname" en "op teruglevering"). Die zijn
       geen deeltekst van de gecombineerde en blijven dus staan. Dat vraagt een
       sleutel per signaal in kansen/regels.mjs én kansen/matrix.mjs, en dat is
       een wijziging over twee regelmodules — geen "eenvoudig af te werken
       pakkingsprobleem" in de zin van §1. */
    const redenen = ontdubbelRedenen(dringend.map((k) => k.urgentieReden)).map(alsZin);
    blokken.push({
      soort: 'voorbehoud',
      kop: 'Waarom dit niet kan wachten',
      tekst: `${redenen.join(' ')} Dat raakt ${dringend.map((k) => k.naam.toLowerCase()).join(', ')}.`,
    });
  }

  /* De bronnen: alleen wat werkelijk een signaal heeft geleverd dat in een
     beoordeling is gebruikt. */
  const gebruikt = new Set();
  for (const k of kansen) for (const s of k.signalen) if (s.bron) gebruikt.add(s.bron);

  return {
    naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.GEREED,
    blokken,
    bronnen: [...gebruikt],
    /* De volledige matrix reist mee voor de technische bijlage en voor het
       CRM. Hij wordt NIET in het kernrapport gerenderd. */
    bijlage: { blokken: [kansenBijlage(kansen)] },
    kansen,
    telling: uitkomst.telling,
  };
}

export { KLASSE, KLASSELABEL, KLASSEUITLEG };
