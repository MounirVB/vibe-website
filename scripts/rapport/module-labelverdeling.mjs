/* ============================================================================
   MODULE — DE LABELVERDELING OVER HET BEZIT
   ----------------------------------------------------------------------------
   G-9630a74b: *"Het perspectief Woningcorporatie van §67 is niet gemeten en er
   is geen corporatiespecifieke invulling (bijvoorbeeld labelverdeling over het
   bezit als eigen uitkomst)."*

   DE EERSTE HELFT WAS AL GEDAAN — `commerciele-acceptatie.md` draagt een eigen
   paragraaf "De woningcorporatie". Wat ontbrak is deze tweede helft: een
   uitkomst die voor een corporatie IETS ZEGT in plaats van een portefeuille met
   een ander woord op de omslag.

   ──────────────── WAAROM HET LABEL EN NIET IETS ANDERS ──────────────────────
   De portefeuillemodule rangschikt op dak, label, vloer, bouwjaar en adressen —
   vijf eigenschappen, elk met een gewicht. Dat is de juiste volgorde voor een
   belegger die op opwek stuurt. Een corporatie stuurt op iets anders: haar
   opgave zit aan de ONDERKANT van de ladder, en die vraag is "hoeveel woningen
   staan op E, F of G, en waar staan ze". Dat getal zit wél in dezelfde
   objectlijst, en het stond nergens als eigen uitkomst.

   ──────────────── WAT HIER NIET GEBEURT, EN DAT IS DE KERN ──────────────────
   1. GEEN WETTELIJKE VERPLICHTING BEWEREN. Er staat hier geen enkele datum,
      geen uitfasering en geen norm. Deze repository heeft die val al een keer
      gehad — een "EU-refurbishplicht 2030" die niet bestaat. Wat er staat is
      REKENWERK op het bestand van de aanvrager: zoveel panden op zoveel treden.
      De wettelijke kant staat in `wetgeving.mjs`, met haar eigen bronnen, en
      wordt hier niet overgeschreven.
   2. GEEN LABEL SCHATTEN. Een pand zonder leesbaar label telt niet mee in de
      verdeling en staat apart — met zijn aantal, zodat een lezer ziet over
      hoeveel van zijn bezit deze uitkomst gaat.
   3. GEEN TWEEDE LADDER. `LABELLADDER` komt uit `portefeuille.mjs`, dezelfde
      die de score gebruikt. Twee ladders lopen uit elkaar en dan scoort
      hetzelfde label op twee bladen anders.

   ──────────────────── VOOR WIE DEZE MODULE DRAAIT ───────────────────────────
   Voor elke PORTEFEUILLE-entiteit, want een labelverdeling is voor elke
   bezitter van meerdere panden bruikbaar. De TEKST is corporatiespecifiek
   zodra het vastgoedtype `corporatiebezit` is of de rol `corporatie`: dan gaat
   zij over woningen en over bewoners, en anders over panden en over huurders.
   Dat onderscheid is gemeten uit het contract (`VASTGOEDTYPEN.corporatiebezit`
   en `ROLLEN.corporatie`) en niet uit een naam in een adres.
   ========================================================================== */
import { MODULESTATUS, HERKOMSTKLASSE } from './contracten.mjs';
import { LABELLADDER, PORTEFEUILLESTATUS } from './portefeuille.mjs';

const NAAM = 'Labelverdeling over uw bezit';
const SLEUTEL = 'labelverdeling';
/* Dezelfde bronnaam als de portefeuillemodule: het gegeven komt uit hetzelfde
   bestand. Hij moet op het `_gebruiker`-patroon van BRONSLEUTEL passen, anders
   weigert licentiepoort L1 het hele document. */
const BRON = 'objectlijst van de aanvrager, door u opgegeven';

const getal = (n) => new Intl.NumberFormat('nl-NL').format(n);

/* DE ONDERKANT VAN DE LADDER. Drie treden, en zij zijn niet gekozen maar
   afgeleid: `LABELLADDER` loopt van A++++ tot G, en E, F en G zijn de laatste
   drie. Zou er ooit een trede bijkomen, dan verschuift deze verzameling mee. */
const ONDERKANT = LABELLADDER.slice(-3);

/** Is dit een rapportage over corporatiebezit? Uit het contract, niet uit een naam. */
export function isCorporatie(feiten) {
  const type = feiten?._aanvraag?.vastgoedtype;
  const rol = feiten?._aanvraag?.rol;
  return type === 'corporatiebezit' || rol === 'corporatie';
}

/**
 * De verdeling over de ladder, met de panden zonder label apart.
 *
 * @param {object[]} panden  de ONTDUBBELDE panden uit portefeuille.mjs
 */
export function labelverdeling(panden) {
  const lijst = Array.isArray(panden) ? panden : [];
  const perLabel = new Map(LABELLADDER.map((l) => [l, 0]));
  let zonder = 0;
  let onbekend = 0;
  for (const p of lijst) {
    const l = p?.kenmerken?.energielabel;
    if (!l) { zonder += 1; continue; }
    if (!perLabel.has(l)) { onbekend += 1; continue; }
    perLabel.set(l, perLabel.get(l) + 1);
  }
  const metLabel = lijst.length - zonder - onbekend;
  const onderkant = ONDERKANT.reduce((n, l) => n + perLabel.get(l), 0);
  return {
    van: lijst.length,
    met_label: metLabel,
    zonder_label: zonder,
    onleesbaar_label: onbekend,
    per_label: LABELLADDER.map((l) => ({ label: l, panden: perLabel.get(l) })),
    onderkant_treden: [...ONDERKANT],
    onderkant_panden: onderkant,
    /* DRIETALLIG: zonder één gemeten label is er geen aandeel, en dat is NIET
       nul procent. Een nul hier zou lezen als "geen enkel pand op E, F of G". */
    onderkant_deel: metLabel > 0 ? Number((onderkant / metLabel).toFixed(3)) : null,
    herkomst: HERKOMSTKLASSE.DOOR_GEBRUIKER_VERSTREKT,
  };
}

export function labelverdelingModule(feiten) {
  const p = feiten?.portefeuille;
  const corporatie = isCorporatie(feiten);
  const woord = corporatie
    ? { ding: 'woning', dingen: 'woningen', bezit: 'uw bezit' }
    : { ding: 'pand', dingen: 'panden', bezit: 'uw portefeuille' };

  if (!p || p.status === PORTEFEUILLESTATUS.GEWEIGERD || p.status === PORTEFEUILLESTATUS.LEEG) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom: 'Er is geen bruikbare objectlijst, dus er is geen labelverdeling. Een verdeling over '
        + 'een lijst die er niet is, zou een verdeling over niets zijn.',
    };
  }

  const v = labelverdeling(p.panden || []);

  if (!v.met_label) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [BRON],
      waarom:
        `In uw bestand staat bij geen van de ${getal(v.van)} ${woord.dingen} een leesbaar `
        + 'energielabel. Wij halen labels niet uit EP-Online: dat register mag niet in een '
        + 'klantrapportage worden overgenomen. Vult u de labelkolom aan, dan maken wij deze '
        + 'verdeling alsnog.',
    };
  }

  /* DE TABEL TOONT ALLEEN DE TREDEN DIE VOORKOMEN. Elf rijen waarvan er acht
     nul zijn, is een tabel die zijn eigen boodschap verbergt. */
  const rijen = v.per_label
    .filter((r) => r.panden > 0)
    .map((r) => [
      r.label,
      getal(r.panden),
      `${Math.round((r.panden / v.met_label) * 100)} %`,
      ONDERKANT.includes(r.label) ? 'onderkant van de ladder' : '',
    ]);

  const deelPct = Math.round(v.onderkant_deel * 100);

  const blokken = [
    {
      soort: 'kpi',
      kop: corporatie
        ? 'Waar uw bezit op de labelladder staat'
        : 'Waar uw portefeuille op de labelladder staat',
      kpis: [
        {
          label: `${woord.dingen.replace(/^./, (c) => c.toUpperCase())} met een label`,
          waarde: getal(v.met_label),
          herkomst: `van de ${getal(v.van)} in uw bestand`,
        },
        {
          label: `Op ${ONDERKANT.join(', ')}`,
          waarde: getal(v.onderkant_panden),
          herkomst: `${deelPct} % van de gelabelde ${woord.dingen}`,
        },
        {
          label: 'Zonder label in uw bestand',
          waarde: getal(v.zonder_label + v.onleesbaar_label),
          herkomst: 'tellen niet mee in deze verdeling',
        },
      ],
    },
    {
      soort: 'tabel',
      kop: 'Verdeling over de treden',
      kolommen: ['Label', woord.dingen.replace(/^./, (c) => c.toUpperCase()), 'Aandeel', ''],
      rijen,
      voet:
        `Geteld over de ${getal(v.met_label)} ${woord.dingen} waarvan uw bestand een leesbaar label `
        + `draagt. De percentages gaan over die ${getal(v.met_label)} en niet over de `
        + `${getal(v.van)} in uw lijst — ${getal(v.zonder_label + v.onleesbaar_label)} daarvan `
        + 'draagt geen leesbaar label en wordt hier niet geschat. Het label komt uit uw eigen '
        + 'bestand; wij hebben het niet aan een register getoetst.',
    },
    {
      soort: 'voorbehoud',
      kop: corporatie
        ? 'Wat deze verdeling voor een corporatie betekent'
        : 'Wat deze verdeling betekent',
      tekst: corporatie
        ? `${getal(v.onderkant_panden)} van uw ${getal(v.met_label)} gelabelde ${woord.dingen} `
          + `${v.onderkant_panden === 1 ? 'staat' : 'staan'} op ${ONDERKANT.join(', ')}. Daar zit `
          + 'bij een corporatie doorgaans de verduurzamingsopgave: de laagste treden vragen het '
          + 'meeste werk en leveren per woning de grootste stap.\n\n'
          + 'Welke verplichtingen er op dit moment voor uw bezit gelden, staat niet op dit blad en '
          + 'wordt hier ook niet beweerd — die staan in de wetgevingsmodule, met de bron erbij. '
          + 'Wat hier staat is uitsluitend de telling over uw eigen bestand.'
        : `${getal(v.onderkant_panden)} van uw ${getal(v.met_label)} gelabelde ${woord.dingen} `
          + `${v.onderkant_panden === 1 ? 'staat' : 'staan'} op ${ONDERKANT.join(', ')}. Dat is `
          + 'waar een verduurzamingsopgave doorgaans begint en waar een investering per pand het '
          + 'meeste verschil maakt.\n\n'
          + 'Welke verplichtingen er gelden, staat in de wetgevingsmodule met de bron erbij, en '
          + 'wordt op dit blad niet beweerd.',
    },
  ];

  return {
    naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.GEREED, blokken, bronnen: [BRON],
    /* DE UITKOMST REIST MEE ALS GEGEVEN en niet alleen als tekst: de
       kansenmatrix en een vervolgrapportage kunnen er dan op sturen zonder de
       tabel terug te moeten lezen. */
    verdeling: v,
  };
}
