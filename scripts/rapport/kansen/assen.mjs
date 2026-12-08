/* ============================================================================
   OPPORTUNITY INTELLIGENCE — DE ACHT ASSEN
   ----------------------------------------------------------------------------
   Tot hier droeg elke oplossing ÉÉN oordeel: relevant, mogelijk relevant,
   nader te onderzoeken, niet van toepassing, onvoldoende informatie. Dat is
   één as waarop vier verschillende vragen samengeperst werden, en het gevolg
   was meetbaar: over 144 beoordelingen kwam 8 % op 'aantoonbaar relevant' en
   71 % op 'nader te onderzoeken' of 'onvoldoende informatie'.

   Die 71 % was niet onjuist. Hij was ONSPECIFIEK. 'Nader te onderzoeken' zei
   zowel "wij weten niet of dit pand een wagenpark heeft" als "een batterij is
   hier commercieel kansrijk maar de dimensionering vraagt kwartierdata". Dat
   zijn commercieel twee totaal verschillende situaties: de eerste is een
   vraag, de tweede is een kans.

   DAAROM ACHT ASSEN, EN NOOIT EEN SAMENGESTELDE SCORE.
   Een getal dat acht assen samenvat, maakt precies het verschil onzichtbaar
   waarvoor de assen zijn gemaakt. Wie wil sorteren, sorteert op één as en
   zegt erbij op welke.

     1. COMMERCIEEL      is er een reden om hierover een gesprek te voeren?
     2. TECHNISCH        kan het hier, bouwkundig en elektrisch?
     3. FINANCIEEL       rekent het rond?
     4. BEWIJS           waarop rust het oordeel — meting, afleiding, aanname?
     5. DATAVOLLEDIGHEID hoeveel van wat wij nodig hebben, hebben wij?
     6. VERVOLGGEGEVENS  wat moet er binnenkomen om verder te komen?
     7. URGENTIE         waarom nu en niet volgend jaar?
     8. COLLECTIEF       is dit een besluit van één partij of van meer?

   DE AS 'COMMERCIEEL' IS LOSGEKOPPELD VAN 'TECHNISCH' EN 'FINANCIEEL'.
   Dat is de kern van de opdracht. Een batterij op een bedrijventerrein met
   congestie is commercieel AANGETOOND relevant — er is een aanleiding, een
   budget en een beslisser — terwijl de technische haalbaarheid ONBEKEND is
   (geen kwartierdata) en de financiële haalbaarheid ONBEKEND (geen prijzen).
   In het oude model werd dat 'nader te onderzoeken' en verdween de kans.
   ========================================================================== */

/* ------------------------------------------------------------------ as 1 */
/**
 * COMMERCIËLE RELEVANTIE — is er een reden voor een gesprek?
 *
 * Let op de volgorde van het bewijs: AANGETOOND vraagt een VASTGESTELD FEIT
 * dat deze oplossing aanwijst. Een sectorhypothese ("logistiek heeft vaak een
 * wagenpark") komt nooit verder dan PLAUSIBEL — zie `signalen.mjs`.
 */
export const COMMERCIEEL = {
  AANGETOOND: 'AANGETOOND',   // een gemeten gegeven wijst deze oplossing aan
  PLAUSIBEL: 'PLAUSIBEL',     // een uitlegbare keten van signalen wijst die kant op
  AFHANKELIJK: 'AFHANKELIJK', // de regel is bekend, het gegeven dat hem aanzet niet
  GEEN: 'GEEN',               // aantoonbaar geen aanleiding
  ONBEKEND: 'ONBEKEND',       // wij weten het niet en zeggen dat
};

/* ------------------------------------------------------------------ as 2 */
export const TECHNISCH = {
  AANGETOOND: 'AANGETOOND',   // de gemeten gegevens laten het toe
  WAARSCHIJNLIJK: 'WAARSCHIJNLIJK',
  BELEMMERD: 'BELEMMERD',     // een gemeten gegeven staat het in de weg
  ONMOGELIJK: 'ONMOGELIJK',   // aantoonbaar niet
  ONBEKEND: 'ONBEKEND',
};

/* ------------------------------------------------------------------ as 3 */
/**
 * FINANCIËLE HAALBAARHEID. Zolang de prijsstaffel ontbreekt, staat deze as
 * voor vrijwel alles op GEEN_PRIJS. Dat is geen tekortkoming van de analyse
 * maar een vastgelegde externe blokkade, en het is iets ANDERS dan 'niet
 * rendabel'. Het verschil hoort zichtbaar te zijn.
 */
export const FINANCIEEL = {
  RENDABEL: 'RENDABEL',
  WAARSCHIJNLIJK: 'WAARSCHIJNLIJK',
  MARGINAAL: 'MARGINAAL',
  NIET_RENDABEL: 'NIET_RENDABEL',
  GEEN_PRIJS: 'GEEN_PRIJS',   // de prijsstaffel ontbreekt; dit is geen oordeel
  GEEN_VERBRUIK: 'GEEN_VERBRUIK', // zonder verbruik bestaat er geen besparing
  ONBEKEND: 'ONBEKEND',
};

/* ------------------------------------------------------------------ as 4 */
/**
 * BEWIJSBESCHIKBAARHEID — waarop rust dit oordeel?
 * Deze as bepaalt wat een oordeel MAG zijn. De regel staat in `matrix.mjs`:
 * zonder GEMETEN bewijs kan een oplossing nooit een concrete kans worden.
 */
export const BEWIJS = {
  GEMETEN: 'GEMETEN',             // een openbaar register levert het gegeven
  BEREKEND: 'BEREKEND',           // afgeleid uit gemeten gegevens, navolgbaar
  AANGELEVERD: 'AANGELEVERD',     // de aanvrager heeft het gezegd
  AFGELEID: 'AFGELEID',           // uit andere gegevens beredeneerd
  SECTORHYPOTHESE: 'SECTORHYPOTHESE', // op grond van wat in deze sector gebruikelijk is
  GEEN: 'GEEN',
};

/* ------------------------------------------------------------------ as 5 */
/**
 * DATAVOLLEDIGHEID als BREUK en niet als percentage: `{heeft, nodig}`.
 * Een percentage nodigt uit tot optellen en middelen over oplossingen heen,
 * en dan is 60 % van de ene oplossing ineens vergelijkbaar met 60 % van de
 * andere terwijl de noemers verschillen.
 */
export function datavolledigheid(heeft, nodig) {
  const h = Array.isArray(heeft) ? heeft.length : Number(heeft) || 0;
  const n = Array.isArray(nodig) ? nodig.length : Number(nodig) || 0;
  return {
    heeft: h,
    nodig: n,
    volledig: n > 0 && h >= n,
    /* Alleen voor weergave, nooit om op te sorteren of te middelen. */
    tekst: n === 0 ? 'geen gegevens vereist' : `${h} van de ${n} benodigde gegevens`,
  };
}

/* ------------------------------------------------------------------ as 7 */
/**
 * URGENTIE met een REDEN. Een urgentieniveau zonder reden is een verkooptruc;
 * daarom draagt de as geen losse waarde maar altijd een paar.
 */
export const URGENTIE = {
  TERMIJN: 'TERMIJN',       // een datum dwingt: een sluitende regeling, een verplichting
  KNELPUNT: 'KNELPUNT',     // er is nu een probleem: congestie, een aflopend contract
  KANS: 'KANS',             // er is nu een gelegenheid: een lopend programma
  GEEN: 'GEEN',             // niets dwingt; dat mag ook
  ONBEKEND: 'ONBEKEND',
};

/* ------------------------------------------------------------------ as 8 */
export const COLLECTIEF = {
  ALLEEN: 'ALLEEN',           // deze partij beslist zelf
  GEDEELD: 'GEDEELD',         // meerdere eigenaren binnen één object
  GEBIED: 'GEBIED',           // meerdere objecten in een gebied
  NIET_COLLECTIEF: 'NIET_COLLECTIEF',
  ONBEKEND: 'ONBEKEND',
};

/* ==========================================================================
   DE ZES KLANTGERICHTE KLASSEN (§8)
   --------------------------------------------------------------------------
   Dit is wat er in het document staat. De acht assen staan eronder, in de
   onderbouwing; een lezer die wil weten waaróm iets een concrete kans is,
   vindt daar per as het antwoord.
   ========================================================================== */
export const KLASSE = {
  CONCREET: 'CONCREET',
  KANSRIJK: 'KANSRIJK',
  AFHANKELIJK: 'AFHANKELIJK',
  COLLECTIEF: 'COLLECTIEF',
  NIET_RELEVANT: 'NIET_RELEVANT',
  ONVOLDOENDE: 'ONVOLDOENDE',
};

export const KLASSELABEL = {
  CONCREET: 'Concrete kans',
  KANSRIJK: 'Kansrijk om te onderzoeken',
  AFHANKELIJK: 'Afhankelijk van aanvullende gegevens',
  COLLECTIEF: 'Collectief te onderzoeken',
  NIET_RELEVANT: 'Momenteel niet relevant',
  ONVOLDOENDE: 'Onvoldoende informatie',
};

/* De volgorde waarin zij in een tabel komen. Niet alfabetisch en niet op een
   score: op wat een lezer het eerst moet zien. */
export const KLASSEVOLGORDE = [
  'CONCREET', 'KANSRIJK', 'COLLECTIEF', 'AFHANKELIJK', 'ONVOLDOENDE', 'NIET_RELEVANT',
];

export const KLASSEUITLEG = {
  CONCREET:
    'Een gemeten gegeven over dit object wijst deze oplossing aan. Wij kunnen u laten zien welk '
    + 'gegeven dat is en uit welk register het komt.',
  KANSRIJK:
    'Er is een uitlegbare reden om dit te onderzoeken, maar geen gemeten gegeven dat het aanwijst. '
    + 'Wat die reden is, staat erbij.',
  AFHANKELIJK:
    'Wij weten wélk gegeven de doorslag geeft, en dat gegeven hebben wij niet. Zodra u het '
    + 'aanlevert, wordt dit een concrete kans of valt het af.',
  COLLECTIEF:
    'De kans bestaat, maar het besluit ligt niet bij u alleen. Daarvoor is een gezamenlijke stap '
    + 'nodig met de andere eigenaren of ondernemers.',
  NIET_RELEVANT:
    'Een gemeten gegeven sluit dit uit. Wij noemen het omdat weten wat NIET hoeft, ook geld '
    + 'bespaart.',
  ONVOLDOENDE:
    'Wij hebben geen enkel gegeven waarop wij dit kunnen beoordelen, en wij gokken niet.',
};

/* ==========================================================================
   EEN KANS — de volledige vorm
   ========================================================================== */

/**
 * Bouwt een kansobject en bewaakt dat alle acht assen gezet zijn.
 *
 * `Object.freeze` op het resultaat: een module die hierna één as bijwerkt om
 * een nettere tabel te krijgen, omzeilt de afleidingsregel in `matrix.mjs`.
 * Dat moet niet kunnen.
 */
export function kans({
  sleutel, naam,
  commercieel, technisch, financieel, bewijs,
  data, vervolggegevens = [], urgentie, urgentieReden = null, collectief,
  klasse, waarom, signalen = [], uitsluitingen = [],
}) {
  for (const [naamAs, waarde, enumeratie] of [
    ['commercieel', commercieel, COMMERCIEEL],
    ['technisch', technisch, TECHNISCH],
    ['financieel', financieel, FINANCIEEL],
    ['bewijs', bewijs, BEWIJS],
    ['urgentie', urgentie, URGENTIE],
    ['collectief', collectief, COLLECTIEF],
    ['klasse', klasse, KLASSE],
  ]) {
    if (!Object.hasOwn(enumeratie, waarde)) {
      throw new TypeError(`kans(${sleutel}): as '${naamAs}' kreeg '${waarde}', en dat is geen geldige waarde`);
    }
  }
  if (!waarom || typeof waarom !== 'string') {
    throw new TypeError(`kans(${sleutel}): een oordeel zonder reden is geen oordeel`);
  }
  /* URGENTIE ZONDER REDEN BESTAAT NIET. Zie de toelichting bij de as. */
  if (urgentie !== URGENTIE.GEEN && urgentie !== URGENTIE.ONBEKEND && !urgentieReden) {
    throw new TypeError(`kans(${sleutel}): urgentie '${urgentie}' zonder reden`);
  }
  return Object.freeze({
    sleutel, naam,
    commercieel, technisch, financieel, bewijs,
    data: data || datavolledigheid(0, 0),
    vervolggegevens: Object.freeze([...vervolggegevens]),
    urgentie, urgentieReden, collectief,
    klasse, waarom,
    signalen: Object.freeze([...signalen]),
    uitsluitingen: Object.freeze([...uitsluitingen]),
  });
}
