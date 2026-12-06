#!/usr/bin/env node
/* ============================================================================
   DE ATTRIBUTIEKETEN — PER SCHAKEL HET VELD, EN OF HIJ WERKELIJK SLUIT
   ----------------------------------------------------------------------------
     node scripts/seo/analytics/keten.mjs --opslag <pad> [--json]

   §54 vraagt één ding van deze laag: een volledige attributieketen van
   organisch bezoek tot gewonnen opdracht. Dit bestand MEET die keten op
   opgeslagen rapportages in plaats van hem te beschrijven. Per schakel staat
   er welk VELD de verbinding draagt, uit welk bestand dat veld komt, en of het
   veld de schakel werkelijk overleeft.

   DE ZES SCHAKELS, EN HET VELD DAT ELK VAN HEN DRAAGT

     1 landingspagina  -> aanvraag        `aanvraag.herkomst_url`
     2 aanvraag        -> rapportage      `meta.rapport_id`
     3 rapportage      -> lead            `lead.velden.herkomst_url`
     4 rapportage      -> dossier         `meta.dossier.rapport_id`
     5 dossier         -> businesscase    `meta.dossier.businesscase`
     6 dossier         -> offerte-overdracht  `meta.dossier.offerte_overdracht`

   SCHAKEL 6 SLUIT NU WEL, EN DEZE KOP IS DAAROP HERZIEN

   DE OUDE STAND, die in dit bestand als vaste uitkomst stond: schakel 6 droeg
   `veld: null` met `sluit_niet: true`, en de bewijstekst zei dat
   `POST /api/intern/beheer/niveaus/:id/offerte` de overdracht bouwt en
   `bewaarDossier()` niet aanroept.

   DIE BEWERING IS ONWAAR GEWORDEN, en dat is in deze sessie nagemeten in de
   bron: `api/rapport/intern-niveaus.js:987-991` roept `bewaarDossier()` aan met
   twee nieuwe sleutels in het dossier —

       offerte_overdracht    de SAMENVATTING van de laatste overdracht: op,
                             door, deal, regels, controletotaal_excl,
                             prijsbron, goedkeuring, generatie,
                             nieuwe_generatie, offerte_regelhash,
                             offerte_status, offerte_referentie, herkomst_url,
                             campagne, intentie, verstuurd, in_crm
       offerte_overdrachten  de HISTORIE per generatie, met regelhash

   De samenvatting draagt `herkomst_url` zelf (:963), dus de vraag "hoeveel
   offertes komen uit /netcongestie" is nu uit de opslag te beantwoorden. Deze
   laag LEEST dat veld daarom, in plaats van een literal te dragen. Een laag die
   een gerepareerde route blijft melden als gebroken, kost het vertrouwen in de
   rest van de meting — en dat was precies de bevinding op dit bestand.

   WANNEER HET ONTBREKEN VAN EEN OVERDRACHT TOCH EEN BREUK IS, staat in de
   voorwaarde op schakel 6 en niet in deze kop. Kort: pas zodra het gesprek op
   of na `OFFERTE_IN_VOORBEREIDING` staat, heeft iemand beweerd dat er een
   offerte is — ervoor is er niets om te bewaren.

   EN DIE VOORWAARDE MAG EEN AANWEZIGE OVERDRACHT NIET WEGSTREPEN. Dat deed zij
   wel, en daarom sprak deze meting zichzelf in één uitvoer tegen: schakel 6
   meldde `NIET GEMETEN — geen rapportage waarop deze schakel van toepassing is`
   terwijl `acquisitiebron_per_eindpunt.offerte` twee vastgelegde overdrachten
   met herkomst telde. De oorzaak staat bij de meetlus: `POST
   /niveaus/:id/offerte` bouwt de overdracht en verzet het gesprek NIET, dus
   ligt de overdracht er terwijl het gesprek nog op `BUSINESSCASE_GEREED`
   staat. De lus leest nu EERST het veld; de voorwaarde beslist alleen nog of
   een ONTBREKEND veld verschoonbaar is.

   HET TWEEDE FEIT BLIJFT APART. De gesprekstoestand
   `OFFERTE_IN_VOORBEREIDING` wordt door een ANDERE route bewaard
   (`/niveaus/:id/verzet`) en meet iets anders: dat IEMAND het gesprek heeft
   verzet, niet dat er een overdracht is gebouwd. Beide staan in de uitkomst, in
   twee kolommen, en worden nooit opgeteld.

   `dossier.niveau` IS NOG EEN DOOD VELD — MAAR HET WORDT NIET MEER GEMELD

   `nieuwDossier()` zet `niveau: NIVEAU.EERSTE_ANALYSE` (api/rapport/niveaus.js:135)
   en geen enkele functie werkt dat veld bij: `niveaus.js` REKENT het niveau
   bewust af uit de aangeleverde gegevens (`metAfgeleidNiveau`), juist omdat een
   veld dat de aanroeper moet onderhouden op een dag stil verkeerd staat.

   DE OUDE BREUKMELDING hier zei: "GET /api/intern/beheer/niveaus meldt per
   dossier niveau 1". Dat is in deze sessie WEERLEGD in de bron:
   `api/rapport/intern-niveaus.js:462-465` leidt het niveau af met
   `dossierstand()` en meldt `stand?.niveau ?? 1`. Het overzicht leest het dode
   veld dus niet meer. Wat overblijft is kleiner en nog steeds waar: het veld
   STAAT er, het is nooit bijgewerkt, en elke nieuwe lezer die het leest krijgt
   stil het verkeerde niveau. Die bevinding staat daarom als WAARSCHUWING in de
   uitkomst en niet meer als breuk.

   Deze laag leest `dossier.niveau` zelf precies één keer, en alleen om het
   verschil met het gerekende niveau zichtbaar te maken (`dossier_niveau_veld`).

   WAT DEZE LAAG NIET DOET: zij schrijft nergens. Geen enkele functie hier
   opent een bestand om te schrijven.
   ============================================================================ */
import { pathToFileURL } from 'node:url';
import { resolve, dirname, join } from 'node:path';

import { naarLead } from '../../../api/rapport/leadmapping.js';
import { stand, NIVEAU, NIVEAULABEL } from '../../rapport/niveaus.mjs';
import { GESPREK } from '../../../api/rapport/niveaus.js';
import { normaliseerUrl } from '../gsc-import.mjs';

const HIER = dirname(new URL(import.meta.url).pathname);
export const PROJECTWORTEL = resolve(HIER, '..', '..', '..');

/* ============================================================================
   DE OPSLAG LEZEN ZONDER EEN TWEEDE LEZER TE BOUWEN
   ----------------------------------------------------------------------------
   `api/rapport/opslag.js` is het enige bestand dat weet waar een rapportage
   staat; dat zegt zijn eigen kop. Zijn `WORTEL` wordt echter op importmoment
   uit `RAPPORT_OPSLAG` vastgelegd, en deze laag moet meerdere wortels kunnen
   bekijken (een proefopstelling, een demonstratiemap).

   Zelf `meta.json` openen zou een TWEEDE lezer zijn — precies wat §7 verbiedt.
   Daarom wordt dezelfde module opnieuw geladen met een cache-brekende query in
   de modulespecificatie: ESM beschouwt `opslag.js?w=<pad>` als een andere
   module, dus hij leest `RAPPORT_OPSLAG` opnieuw. GEMETEN: twee imports met
   verschillende wortels geven twee verschillende `WORTEL`-waarden en twee
   verschillende tellingen (3 en 0).

   DE PRIJS, en die staat hier zodat niemand erin loopt: elke andere wortel
   kost een nieuwe module-instantie in het geheugen van dit proces. Dat is voor
   een CLI en een toetsbestand niets; voor een langlopende server zou het een
   lek zijn. Deze laag hoort daarom niet in een server te worden aangeroepen.
   ========================================================================== */
const opslagCache = new Map();

export async function laadOpslag(wortel) {
  const pad = resolve(wortel);
  if (opslagCache.has(pad)) return opslagCache.get(pad);
  const eerder = process.env.RAPPORT_OPSLAG;
  process.env.RAPPORT_OPSLAG = pad;
  try {
    const bestand = pathToFileURL(join(PROJECTWORTEL, 'api', 'rapport', 'opslag.js')).href;
    const mod = await import(`${bestand}?w=${encodeURIComponent(pad)}`);
    opslagCache.set(pad, mod);
    return mod;
  } finally {
    if (eerder === undefined) delete process.env.RAPPORT_OPSLAG;
    else process.env.RAPPORT_OPSLAG = eerder;
  }
}

/* ============================================================================
   DE SCHAKELS — ALS TABEL, ZODAT ELKE SCHAKEL ZIJN VELD BIJ ZICH DRAAGT
   ----------------------------------------------------------------------------
   Een tabel en niet een reeks ifs, om dezelfde reden als in `niveaus.js`: een
   tabel is te lezen en een reeks ifs is te vergeten. `veld` is het pad in de
   opgeslagen meta waar de verbinding werkelijk zit; `bewijs` noemt het bestand
   en de regel waar dat veld wordt gezet of bewaard.
   ========================================================================== */
/* De toestanden waarin de overgangstabel een vastgelegde businesscase EIST.
   Afgeleid uit `OVERGANGEN` in api/rapport/niveaus.js en niet uit het hoofd
   opgeschreven: AFGEWEZEN staat er met opzet NIET bij, want een gesprek kan
   vanuit elke stand worden afgewezen zonder ooit een businesscase te hebben. */
export const NA_BUSINESSCASE = Object.freeze(new Set([
  GESPREK.BUSINESSCASE_GEREED,
  GESPREK.OFFERTE_IN_VOORBEREIDING,
  GESPREK.AFGEROND,
]));

/* De toestanden waarin IEMAND heeft beweerd dat er een offerte is. Afgeleid uit
   `OVERGANGEN` in api/rapport/niveaus.js: AFGEROND is daar uitsluitend vanuit
   OFFERTE_IN_VOORBEREIDING bereikbaar (regel 118-122), dus een afgerond gesprek
   is per definitie langs de offertevoorbereiding gegaan. AFGEWEZEN staat er met
   opzet NIET bij: afwijzen mag vanuit elke stand, ook zonder ooit een offerte. */
export const NA_OFFERTE = Object.freeze(new Set([
  GESPREK.OFFERTE_IN_VOORBEREIDING,
  GESPREK.AFGEROND,
  /* GEWONNEN EN VERLOREN ZIJN ERBIJ GEKOMEN (G-231c2ac1) en horen hier om
     exact dezelfde reden als AFGEROND: `OVERGANGEN` maakt beide uitsluitend
     vanuit OFFERTE_IN_VOORBEREIDING bereikbaar. Zou deze verzameling niet
     meegroeien, dan verdwijnt een gewonnen dossier zonder vastgelegde
     overdracht stil uit de breukenlijst — valkuil 13, een contract dat niet
     meegroeit. */
  GESPREK.GEWONNEN,
  GESPREK.VERLOREN,
]));

export const SCHAKELS = Object.freeze([
  {
    nr: 1,
    van: 'landingspagina',
    naar: 'aanvraag',
    veld: 'aanvraag.herkomst_url',
    bewijs: 'api/rapport/aanvraag.js:147-148 leest hem in; api/rapport/opslag.js:94 houdt hem over',
    toelichting:
      'De aanvraagroute aanvaardt alleen een PAD: de controle is /^\\/[\\w\\-./?=&%]{0,299}$/, dus '
      + 'een volledige URL wordt niet overgenomen. `schoonAanvraag()` houdt het veld met opzet over, '
      + 'met de reden dat een pad op de eigen site geen persoonsgegeven is.',
    lees: ({ meta }) => meta?.aanvraag?.herkomst_url ?? null,
  },
  {
    nr: 2,
    van: 'aanvraag',
    naar: 'rapportage',
    veld: 'meta.rapport_id',
    bewijs: 'api/rapport/opslag.js:66-75 schrijft hem in meta.json bij maakAan()',
    toelichting:
      'Het rapport-id is 128 bits uit randomBytes en met opzet NIET de dataversie; twee aanvragen '
      + 'voor hetzelfde pand leveren dezelfde dataversie en moeten toch twee rapportages zijn.',
    lees: ({ meta }) => meta?.rapport_id ?? null,
  },
  {
    nr: 3,
    van: 'rapportage',
    naar: 'lead',
    veld: 'lead.velden.herkomst_url',
    bewijs: 'api/rapport/leadmapping.js:76 — naarLead() zet herkomst_url (en campagne op 77) op de lead',
    toelichting:
      'De lead draagt per veld de waarde, de herkomstklasse en de bron. GEMETEN op een echte '
      + 'rapportage: herkomst_url komt door als DOOR_GEBRUIKER_VERSTREKT.',
    lees: ({ lead }) => lead?.velden?.herkomst_url?.waarde ?? null,
    /* ZONDER SCHAKEL 1 IS SCHAKEL 3 NIET VAN TOEPASSING. Dat onderscheid is
       nodig, want anders meldt deze meting twee breuken waar er één is: een
       aanvraag zonder herkomst_url levert vanzelf een lead zonder
       herkomst_url, en dat is geen defect van de leadmapping. */
    voorwaarde: ({ meta }) => (meta?.aanvraag?.herkomst_url
      ? null
      : 'de aanvraag draagt geen herkomst_url; er is niets om door te geven (zie schakel 1)'),
  },
  {
    nr: 4,
    van: 'rapportage',
    naar: 'dossier',
    veld: 'meta.dossier.rapport_id',
    bewijs: 'api/rapport/niveaus.js:131-151 (nieuwDossier) en api/rapport/intern-niveaus.js:82-85 (bewaarDossier)',
    toelichting:
      'Het dossier woont IN de meta van de rapportage en niet in een eigen opslag, zodat het de '
      + 'bewaartermijn van de rapportage erft. Het wordt LUI aangelegd: zolang niemand een gegeven '
      + 'aanlevert of een toestand verzet, is de verstrekte rapportage het hele dossier.',
    lees: ({ meta }) => meta?.dossier?.rapport_id ?? null,
    /* EEN RAPPORTAGE ZONDER DOSSIER IS GEEN BREUK. Het dossier wordt lui
       aangelegd: zolang niemand een gegeven aanlevert of een toestand verzet,
       is er niets om te bewaren. `/niveaus` zegt dat zelf in zijn toelichting.
       Een meting die dit als breuk telt, maakt van een ontwerpkeuze een
       storing. */
    voorwaarde: ({ meta }) => (meta?.dossier
      ? null
      : 'er is nog geen dossier vastgelegd; het dossier wordt lui aangelegd bij het eerste gegeven of de eerste overgang'),
  },
  {
    nr: 5,
    van: 'dossier',
    naar: 'businesscase',
    veld: 'meta.dossier.businesscase',
    bewijs: 'api/rapport/intern-niveaus.js:562 bewaart hem via bewaarDossier()',
    toelichting:
      'De businesscase draagt zelf `niveau`, en dat getal is wel bijgewerkt — in tegenstelling tot '
      + '`dossier.niveau`.',
    lees: ({ meta }) => (meta?.dossier?.businesscase ? `niveau ${meta.dossier.businesscase.niveau}` : null),
    /* WANNEER IS HET ONTBREKEN VAN EEN BUSINESSCASE EEN BREUK, EN WANNEER NIET.
       De grens komt niet uit een aanname maar uit de overgangstabel zelf: de
       overgang naar BUSINESSCASE_GEREED heeft als voorwaarde
       `d.businesscase ? null : 'er is nog geen businesscase vastgelegd'`
       (api/rapport/niveaus.js:101). Staat het gesprek dus OP of NA
       BUSINESSCASE_GEREED, dan MOET er een businesscase zijn — ontbreekt hij
       daar, dan is dat een echte breuk. Staat het gesprek ervoor, dan heeft
       niemand beweerd dat er een businesscase is, en dan is deze schakel niet
       van toepassing.

       GEMETEN WAAROM DIT NODIG WAS: een dossier op GEGEVENS_ONTVANGEN haalde
       afgeleid niveau 3 (kwartierdata aangeleverd) maar had geen businesscase.
       Een niveaugrens alleen zou dat als breuk hebben gemeld, terwijl er
       simpelweg nog niemand op de knop had gedrukt. */
    voorwaarde: ({ meta, niveau }) => {
      if (!meta?.dossier) return 'er is nog geen dossier vastgelegd';
      if ((niveau?.niveau ?? 1) < NIVEAU.BUSINESSCASE) {
        return `het dossier staat op niveau ${niveau?.niveau ?? 1}; een businesscase vraagt niveau ${NIVEAU.BUSINESSCASE}`;
      }
      if (!NA_BUSINESSCASE.has(meta.dossier.gesprek)) {
        return `het gesprek staat op ${meta.dossier.gesprek}; niemand heeft een businesscase vastgelegd en de overgangstabel eist er pas een bij BUSINESSCASE_GEREED`;
      }
      return null;
    },
  },
  {
    nr: 6,
    van: 'dossier',
    naar: 'offerte-overdracht',
    veld: 'meta.dossier.offerte_overdracht',
    bewijs:
      'api/rapport/intern-niveaus.js:987-991 — de route POST /niveaus/:id/offerte roept '
      + 'bewaarDossier() aan met offerte_overdracht (de samenvatting van de laatste overdracht) en '
      + 'offerte_overdrachten (de historie per generatie); de samenvatting draagt op :963 de '
      + 'herkomst_url van de aanvraag, zodat de overdracht aan een landingspagina toerekenbaar is',
    toelichting:
      'Wat er wordt bewaard is de SAMENVATTING en niet de hele overdracht: dat er een overdracht is '
      + 'gebouwd, door wie, voor welke deal, met welk controletotaal en onder welke prijsbron. De '
      + 'route verzet het gesprek NIET — dat blijft een eigen handeling met verzet() — dus de '
      + 'gesprekstoestand OFFERTE_IN_VOORBEREIDING is een TWEEDE feit en geen vervanging.',
    lees: ({ meta }) => {
      const o = meta?.dossier?.offerte_overdracht;
      if (!o) return null;
      return `generatie ${o.generatie ?? '?'} · ${o.regels ?? '?'} regel(s) · door ${o.door ?? 'onbekend'}`;
    },
    /* WANNEER IS HET ONTBREKEN VAN EEN OVERDRACHT EEN BREUK, EN WANNEER NIET.
       Dezelfde grens als op schakel 5, en net als daar uit de overgangstabel en
       niet uit het hoofd: zolang het gesprek VOOR OFFERTE_IN_VOORBEREIDING
       staat, heeft niemand beweerd dat er een offerte is, en dan is er niets om
       te bewaren. Staat het gesprek OP of NA die stand, dan is het ontbreken
       van een overdracht wél een echte breuk: er is een offerte in behandeling
       die aan geen enkele landingspagina toerekenbaar is.

       EN AFGEWEZEN IS GEEN BREUK. Afwijzen mag vanuit elke stand; een gesprek
       dat op RAPPORTAGE_VERSTREKT is afgewezen, heeft nooit een offerte gehad. */
    voorwaarde: ({ meta }) => {
      if (!meta?.dossier) return 'er is nog geen dossier vastgelegd';
      const g = meta.dossier.gesprek;
      if (!NA_OFFERTE.has(g)) {
        return `het gesprek staat op ${g}; niemand heeft een offerte-overdracht gebouwd en de `
          + 'overgangstabel verwacht er pas een vanaf OFFERTE_IN_VOORBEREIDING';
      }
      return null;
    },
  },
]);

/* HET TWEEDE FEIT NAAST SCHAKEL 6 — en uitdrukkelijk GEEN vervanging meer.
   Deze constante heette `SCHAKEL6_VERVANGING` toen schakel 6 geen veld had.
   Nu schakel 6 wél een veld leest, zou dat woord beloven dat de historie in de
   plaats van de overdracht komt, en dat is precies de verwisseling die hier
   nooit mag gebeuren: een verzet gesprek is geen gebouwde offerte. */
export const SCHAKEL6_TWEEDE_FEIT = Object.freeze({
  veld: 'meta.dossier.historie[].naar === OFFERTE_IN_VOORBEREIDING',
  bewijs: 'api/rapport/niveaus.js:217-225 (verzet) schrijft elke overgang in historie',
  meet: 'dat het gesprek op offertevoorbereiding is gezet, met de naam van wie dat deed en wanneer',
  meet_niet: 'dat er een offerte-overdracht is gebouwd of uitgegeven',
  verhouding_tot_schakel6:
    'twee aparte kolommen die nooit worden opgeteld: schakel 6 meet de gebouwde overdracht uit '
    + 'meta.dossier.offerte_overdracht, deze meet de handeling van een mens in de historie',
});

/* ============================================================================
   HET NIVEAU WORDT GEREKEND EN NIET GELEZEN
   ----------------------------------------------------------------------------
   Zie de kop: `dossier.niveau` staat na een volledige keten nog op 1. Deze
   functie roept daarom `stand()` aan, dezelfde bron die `niveaus.js` gebruikt.
   ========================================================================== */
export function afgeleidNiveau({ meta, rapport }) {
  const dossier = meta?.dossier;
  if (!dossier) return { niveau: NIVEAU.EERSTE_ANALYSE, label: NIVEAULABEL[NIVEAU.EERSTE_ANALYSE], bron: 'geen dossier; de verstrekte rapportage is het dossier' };
  const s = stand({
    aangeleverd: dossier.gegevens || {},
    rapport,
    kwalificatie: meta?.aanvraag?.kwalificatie ?? null,
    doelniveau: NIVEAU.BUSINESSCASE,
  });
  return {
    niveau: s.hoogste_niveau,
    label: NIVEAULABEL[s.hoogste_niveau],
    bron: 'scripts/rapport/niveaus.mjs stand().hoogste_niveau — NIET dossier.niveau, dat veld wordt nooit bijgewerkt',
    dossier_niveau_veld: dossier.niveau ?? null,
  };
}

/* ============================================================================
   DE DRIE STANDEN VAN EEN SCHAKEL
   ----------------------------------------------------------------------------
   Drie en niet twee, want "gebroken" en "niet van toepassing" zijn twee
   verschillende dingen en een rapport dat ze samenvoegt, meldt storingen die
   er niet zijn.

   ER WAS EEN VIERDE STAND, `SLUIT NIET — er is geen veld`, voor een schakel die
   door ONTWERP geen veld had. Die is weg omdat de toestand niet meer kan
   voorkomen: alle zes schakels noemen nu een veldpad (zie SCHAKELS). Een stand
   die geen enkele schakel kan bereiken, is een stand die over het model liegt —
   de lezer houdt hem voor een mogelijkheid die er niet is.
   ========================================================================== */
export const SCHAKELSTAND = Object.freeze({
  SLUIT: 'SLUIT',
  GEBROKEN: 'GEBROKEN',
  NIET_GEMETEN: 'NIET GEMETEN — geen rapportage waarop deze schakel van toepassing is',
});

export function standVanSchakel(s) {
  if (s.niet_gedragen > 0) return `${SCHAKELSTAND.GEBROKEN} op ${s.niet_gedragen} van ${s.gedragen + s.niet_gedragen}`;
  if (s.gedragen > 0) return SCHAKELSTAND.SLUIT;
  return SCHAKELSTAND.NIET_GEMETEN;
}

/** Is het gesprek ooit op offertevoorbereiding gezet, en wanneer? */
export function offertevoorbereiding(meta) {
  const historie = meta?.dossier?.historie || [];
  const treffers = historie.filter((h) => h.naar === GESPREK.OFFERTE_IN_VOORBEREIDING);
  if (!treffers.length) return null;
  const eerste = treffers[0];
  return { op: eerste.op || null, door: eerste.door || null, waarom: eerste.waarom || null, aantal: treffers.length };
}

/* ============================================================================
   IS HET GESPREK AFGEROND?
   ----------------------------------------------------------------------------
   DEZE FUNCTIE MEET AFGEROND EN NIETS ANDERS MEER. Zij droeg eerder de
   toelichting "de dichtstbijzijnde stand bij 'gewonnen opdracht'", en dat was
   eerlijk benoemd en toch het verkeerde getal: een gesprek dat netjes is
   dichtgezet zonder dat er iets is verkocht, is óók afgerond. §54 vraagt de
   GEWONNEN OPDRACHT, en die heeft sinds G-231c2ac1 een eigen stand en een
   eigen meting — zie `gewonnenOpdracht()` hieronder. Deze functie blijft
   bestaan omdat §5 het weghalen van bestaande functionaliteit verbiedt en
   opgeslagen dossiers op AFGEROND staan.
   ========================================================================== */
export function afgerond(meta) {
  const historie = meta?.dossier?.historie || [];
  const t = historie.find((h) => h.naar === GESPREK.AFGEROND);
  if (!t) return null;
  return { op: t.op || null, door: t.door || null, waarom: t.waarom || null };
}

/* ============================================================================
   DE GEWONNEN OPDRACHT — HET LAATSTE FEIT VAN §54
   ----------------------------------------------------------------------------
   TWEE BRONNEN, EN DAT IS MET OPZET. De HISTORIE zegt DAT het gesprek is
   gewonnen; de vastgelegde UITKOMST zegt voor hoeveel. Een dossier dat op
   GEWONNEN is gezet voordat `legUitkomstVast()` bestond, draagt het tweede
   niet — en dan is de opdrachtwaarde `null` en niet nul. Een nul in een
   omzetkolom leest als een meting; dat is de vierde van de dertien valkuilen
   van deze boom.
   ========================================================================== */
export function gewonnenOpdracht(meta) {
  const historie = meta?.dossier?.historie || [];
  const t = historie.find((h) => h.naar === GESPREK.GEWONNEN);
  if (!t) return null;
  const u = meta?.dossier?.uitkomst;
  const bedrag = (u && u.soort === GESPREK.GEWONNEN && Number.isFinite(u.opdrachtwaarde_excl))
    ? u.opdrachtwaarde_excl
    : null;
  return {
    op: t.op || null,
    door: t.door || null,
    waarom: t.waarom || null,
    opdrachtwaarde_excl: bedrag,
    valuta: bedrag === null ? null : (u?.valuta || 'EUR'),
    /* WAAROM HET BEDRAG ONTBREEKT, als het ontbreekt. Een lege kolom zonder
       reden laat de lezer denken dat de meting mislukte. */
    waarom_geen_bedrag: bedrag === null
      ? 'het dossier draagt geen vastgelegde uitkomst met een opdrachtwaarde; de stand is gezet '
        + 'zonder dat legUitkomstVast() er een bedrag bij legde'
      : null,
  };
}

/** Is het gesprek VERLOREN, en met welke reden? */
export function verlorenOpdracht(meta) {
  const historie = meta?.dossier?.historie || [];
  const t = historie.find((h) => h.naar === GESPREK.VERLOREN);
  if (!t) return null;
  const u = meta?.dossier?.uitkomst;
  return {
    op: t.op || null,
    door: t.door || null,
    reden: (u && u.soort === GESPREK.VERLOREN) ? (u.reden || null) : null,
  };
}

/* ============================================================================
   DE OFFERTE-OVERDRACHT UIT HET DOSSIER
   ----------------------------------------------------------------------------
   Alleen de velden die een ATTRIBUTIEvraag nodig heeft, en niet de hele
   samenvatting: de deal, de naam van wie hem opstelde, het aantal regels, het
   controletotaal en de generatie. `goedkeuring` en `prijsbron` blijven in de
   opslag staan en worden hier niet overgenomen — zij horen bij de offerte en
   niet bij de herkomst.

   HET CONTROLETOTAAL KAN NULL ZIJN en wordt dan ook null. `?? null` en niet
   `|| 0`: een overdracht zonder controletotaal is niet een overdracht van nul
   euro, en een nul in een omzetkolom leest als een meting.
   ========================================================================== */
export function offerteOverdracht(meta) {
  const o = meta?.dossier?.offerte_overdracht;
  if (!o) return null;
  const historie = Array.isArray(meta?.dossier?.offerte_overdrachten)
    ? meta.dossier.offerte_overdrachten
    : [];
  return {
    op: o.op || null,
    door: o.door || null,
    deal: o.deal || null,
    regels: typeof o.regels === 'number' ? o.regels : null,
    controletotaal_excl: o.controletotaal_excl ?? null,
    generatie: o.generatie ?? null,
    offerte_status: o.offerte_status || null,
    herkomst_url: o.herkomst_url || null,
    /* WAT DE ROUTE UITDRUKKELIJK NIET DOET, en dat reist mee zodat een scherm
       'overdracht gereed' niet als 'de offerte staat in het CRM' leest. */
    verstuurd: o.verstuurd === true,
    in_crm: o.in_crm === true,
    generaties: historie.length,
  };
}

/* ============================================================================
   DE ACQUISITIEBRON BIJ DE DRIE — DE SLOTEIS VAN §14
   ----------------------------------------------------------------------------
   §14 vraagt letterlijk: *"Bewijs dat de oorspronkelijke acquisitiebron
   teruggevonden kan worden bij de lead, businesscase en offerte."* Dat is een
   ANDERE vraag dan die van de zes schakels hierboven, en het onderscheid is
   precies waar deze laag eerder tekortschoot.

   De schakels meten of een VERBINDING bestaat: is er een lead, is er een
   businesscase, is er een overdracht. Schakel 5 leest `meta.dossier
   .businesscase` en meldt `niveau 3`; dat is waar en het zegt niets over de
   herkomst. GEMETEN OP 5 DECEMBER 2026 op de vastlegging van een volledige
   keten: de businesscase droeg TWAALF velden en geen enkele over herkomst,
   terwijl de lead en de offerte-overdracht hem beide wél dragen. Schakel 5
   stond op SLUIT en de acquisitiebron viel er stil uit.

   DEZE FUNCTIE MEET DE EIGENSCHAP en niet de verbinding: staat de bron er bij
   alle drie de eindpunten nog in?

   DRIETALLIG PER EINDPUNT, en de derde stand doet het werk.
     true   het eindpunt draagt de herkomst
     false  het eindpunt bestaat en draagt hem NIET — dat is het defect
     null   NIET VAN TOEPASSING: er is geen businesscase of geen overdracht
            vastgelegd, of de aanvraag bracht zelf geen herkomst mee. Dan is
            er niets om door te geven en is een `false` een verzonnen gat.

   WAAROM `herkomst_url` DE EIS IS EN `campagne` NIET. Een aanvraag zonder
   campagne is normaal — deze repository heeft geen campagneregister en
   organisch bezoek draagt er geen. Een aanvraag zonder BRONPAGINA is wat §14
   het gat noemt. De campagne reist mee en wordt gemeld; hij maakt de bron
   rijker, niet aanwezig.
   ========================================================================== */
export const EINDPUNTEN = Object.freeze(['lead', 'businesscase', 'offerte']);

/**
 * Is de oorspronkelijke acquisitiebron bij de lead, de businesscase en de
 * offerte terug te vinden?
 *
 * @param {object} meta  de opgeslagen meta van één rapportage
 * @param {object} lead  de lead zoals `naarLead()` hem bouwt
 */
export function acquisitiebron(meta, lead) {
  const bron = meta?.aanvraag?.herkomst_url ?? null;
  const d = meta?.dossier || null;
  const bc = d?.businesscase || null;
  const oo = d?.offerte_overdracht || null;

  const nvt = (grond) => ({ draagt: null, herkomst_url: null, campagne: null, intentie: null, grond });
  const wel = (o, waar) => ({
    draagt: true,
    herkomst_url: o.herkomst_url,
    campagne: o.campagne ?? null,
    intentie: o.intentie ?? null,
    grond: `${waar} draagt herkomst_url=${o.herkomst_url}`,
  });

  if (!bron) {
    const g = 'de aanvraag bracht zelf geen herkomst_url mee; er is niets om door te geven. '
      + 'Dat gebeurt bij een directe aanvraag zonder landingspagina en is geen defect van een '
      + 'volgende schakel (zie de voorwaarde op schakel 3)';
    return {
      bron: null,
      lead: nvt(g), businesscase: nvt(g), offerte: nvt(g),
      sluit: null,
      grond: g,
    };
  }

  /* DE LEAD. `naarLead()` zet `velden.herkomst_url` en `velden.campagne`; het
     veld draagt waarde, herkomstklasse en bron, dus de waarde zit een laag
     diep. `intentie` heet op de lead `rapportagetype` — dat is daar met opzet
     zo genoemd, en die naamkeuze staat in leadmapping.js toegelicht. */
  const lv = lead?.velden || {};
  const leadUit = lv.herkomst_url?.waarde
    ? {
      draagt: true,
      herkomst_url: lv.herkomst_url.waarde,
      campagne: lv.campagne?.waarde ?? null,
      intentie: lv.rapportagetype?.waarde ?? null,
      grond: `lead.velden.herkomst_url=${lv.herkomst_url.waarde}`,
    }
    : {
      draagt: false,
      herkomst_url: null,
      campagne: null,
      intentie: null,
      grond: `de aanvraag draagt herkomst_url=${bron} en de lead draagt hem niet; `
        + 'naarLead() laat het veld vallen',
    };

  const bcUit = !bc
    ? nvt('er is geen businesscase vastgelegd; zolang niemand op de knop heeft gedrukt, is er '
      + 'niets om de bron in te bewaren')
    : (bc.herkomst_url
      ? wel(bc, 'de vastgelegde businesscase')
      : {
        draagt: false,
        herkomst_url: null,
        campagne: null,
        intentie: null,
        grond: `de aanvraag draagt herkomst_url=${bron} en de vastgelegde businesscase draagt hem `
          + 'niet; de vraag "welke landingspagina levert businesscases op" is uit de opslag niet '
          + 'te beantwoorden',
      });

  const ooUit = !oo
    ? nvt('er is geen offerte-overdracht vastgelegd; de overgangstabel verwacht er pas een vanaf '
      + 'OFFERTE_IN_VOORBEREIDING (zie de voorwaarde op schakel 6)')
    : (oo.herkomst_url
      ? wel(oo, 'de vastgelegde offerte-overdracht')
      : {
        draagt: false,
        herkomst_url: null,
        campagne: null,
        intentie: null,
        grond: `de aanvraag draagt herkomst_url=${bron} en de vastgelegde overdracht draagt hem niet`,
      });

  const standen = [leadUit.draagt, bcUit.draagt, ooUit.draagt];
  /* `sluit` is OOK drietallig, en dat is geen symmetrie om de symmetrie: een
     dossier waar nog geen businesscase ligt, heeft geen gesloten en ook geen
     gebroken keten — het is te vroeg. Een `false` daar zou een gat melden dat
     de ontwerpkeuze zelf is. */
  const sluit = standen.includes(false)
    ? false
    : (standen.some((s) => s === true) ? true : null);

  return {
    bron,
    lead: leadUit,
    businesscase: bcUit,
    offerte: ooUit,
    sluit,
    grond: sluit === false
      ? `de bron valt uit bij: ${EINDPUNTEN.filter((e, i) => standen[i] === false).join(', ')}`
      : (sluit === true
        ? `de bron ${bron} is terug te vinden bij `
          + `${EINDPUNTEN.filter((e, i) => standen[i] === true).join(', ')}`
        : 'geen van de drie eindpunten is van toepassing op dit dossier'),
  };
}

/* ============================================================================
   DE METING
   ----------------------------------------------------------------------------
   Loopt elke opgeslagen rapportage langs en vult per schakel in of hij op DEZE
   rapportage sluit. De uitkomst bevat per schakel een telling EN de lijst
   rapportages waar hij breekt; een telling zonder de id's erbij is niet na te
   lopen.
   ========================================================================== */
export async function meetKeten({ wortel, nu = Date.now() } = {}) {
  if (!wortel) throw new Error('meetKeten() vraagt een opslagwortel; zonder wortel is er niets te meten');
  const opslag = await laadOpslag(wortel);
  const lijst = opslag.lijst({ limiet: 10000, nu });

  const perSchakel = SCHAKELS.map((s) => ({
    nr: s.nr,
    van: s.van,
    naar: s.naar,
    veld: s.veld,
    bewijs: s.bewijs,
    toelichting: s.toelichting,
    gedragen: 0,
    niet_gedragen: 0,
    /* NIET VAN TOEPASSING IS GEEN BREUK, en dit derde vakje is er omdat de
       eerste versie van deze meting precies die fout maakte: zij telde een
       rapportage zonder dossier als een gebroken schakel 4 en meldde dus drie
       breuken waar er één was. Een meting die een ontwerpkeuze als storing
       rapporteert, kost het vertrouwen in de rest van de meting. */
    niet_van_toepassing: 0,
    voorbeelden: [],
    gebroken_op: [],
    nvt_redenen: [],
  }));

  const rapportages = [];
  for (const rij of lijst.rapportages) {
    const meta = opslag.lees(rij.rapport_id);
    if (!meta) continue;
    const rapport = opslag.leesRapport(rij.rapport_id) || null;

    /* De lead wordt GEBOUWD met dezelfde functie die de keten gebruikt, en
       zonder contact: `schoonAanvraag()` heeft de contactgegevens er al
       uitgehaald, dus die zijn hier eenvoudigweg niet beschikbaar. Dat is geen
       gebrek van deze meting maar de privacygrens van de opslag. */
    const lead = naarLead({
      rapport_id: meta.rapport_id,
      aanvraag: meta.aanvraag || {},
      contact: null,
      rapport: rapport || { modules: meta.modules || [], titel: meta.titel || null },
      correlatie: null,
    });

    const niveau = afgeleidNiveau({ meta, rapport });
    const ov = offertevoorbereiding(meta);
    const af = afgerond(meta);
    const gw = gewonnenOpdracht(meta);
    const vl = verlorenOpdracht(meta);
    const oo = offerteOverdracht(meta);

    const schakelstand = {};
    for (let i = 0; i < SCHAKELS.length; i += 1) {
      const s = SCHAKELS[i];
      const waarde = s.lees({ meta, lead, rapport });
      /* ====================================================================
         EERST LEZEN, DAN PAS DE VOORWAARDE — EN NOOIT ANDERSOM
         --------------------------------------------------------------------
         EEN VOORWAARDE VERSCHOONT EEN ONTBREKEND VELD; ZIJ MAG EEN AANWEZIG
         VELD NIET WEGSTREPEN. Deze lus deed het omgekeerde: `nvt` werd eerst
         gerekend en won daarna van `waarde`, dus een schakel waarvan het veld
         werkelijk in de opslag stond kwam als NIET VAN TOEPASSING door.

         GEMETEN WAAROM DIT EEN DEFECT WAS, in één run over vijf opgeslagen
         rapportages: schakel 6 meldde
         `NIET GEMETEN — geen rapportage waarop deze schakel van toepassing is`
         met 0 gedragen en 5 n.v.t., terwijl DEZELFDE uitvoer in
         `acquisitiebron_per_eindpunt.offerte.draagt` twee vastgelegde
         offerte-overdrachten telde die beide `herkomst_url` droegen — en de
         tabel PER RAPPORTAGE die twee overdrachten er met generatie en
         regelaantal bij afdrukte. De oorzaak zat niet in de opslag maar in de
         volgorde hier: `POST /niveaus/:id/offerte` bouwt de overdracht en
         verzet het gesprek NIET, dus staat het gesprek op
         BUSINESSCASE_GEREED terwijl de overdracht er al ligt. De voorwaarde
         op schakel 6 keek naar NA_OFFERTE en streepte hem weg.

         DIT IS EEN SCHERPERE METING EN GEEN ZWAKKERE. De verandering raakt
         uitsluitend het geval `voorwaarde zegt n.v.t.` + `veld is aanwezig`:
         dat werd niet-van-toepassing en wordt GEDRAGEN. Een GEBROKEN schakel
         kan er niet door verdwijnen, want breken doet een schakel juist als
         het veld ONTBREEKT, en in dat geval beslist de voorwaarde nog
         onveranderd of dat ontbreken verschoonbaar is.

         De voorwaarde zelf blijft staan zoals zij is: zij is uit de
         overgangstabel afgeleid en is het enige wat een echt ontbrekend veld
         van een echte breuk onderscheidt.
         ================================================================== */
      const aanwezig = !(waarde === null || waarde === undefined || waarde === '');
      const nvt = aanwezig
        ? null
        : (s.voorwaarde ? s.voorwaarde({ meta, lead, rapport, niveau }) : null);
      schakelstand[s.nr] = nvt ? { nvt } : waarde;
      if (nvt) {
        perSchakel[i].niet_van_toepassing += 1;
        if (!perSchakel[i].nvt_redenen.includes(nvt)) perSchakel[i].nvt_redenen.push(nvt);
      } else if (waarde === null || waarde === undefined || waarde === '') {
        perSchakel[i].niet_gedragen += 1;
        if (perSchakel[i].gebroken_op.length < 10) perSchakel[i].gebroken_op.push(meta.rapport_id);
      } else {
        perSchakel[i].gedragen += 1;
        if (perSchakel[i].voorbeelden.length < 3) perSchakel[i].voorbeelden.push(`${meta.rapport_id}: ${String(waarde).slice(0, 80)}`);
      }
    }

    /* De landingspagina als GENORMALISEERDE URL, zodat hij aan een
       prestatie-export te koppelen is. `herkomst_url` is een pad en een export
       draagt een volledige URL; `normaliseerUrl()` maakt van beide dezelfde
       sleutel — daarom wordt die functie geleend in plaats van nagebouwd. */
    const h = meta.aanvraag?.herkomst_url ?? null;
    const n = h ? normaliseerUrl(h) : { ok: false, fout: 'de aanvraag draagt geen herkomst_url' };

    rapportages.push({
      rapport_id: meta.rapport_id,
      status: meta.status,
      aangemaakt: meta.aangemaakt || null,
      herkomst_pad: h,
      herkomst_url: n.ok ? n.url : null,
      herkomst_waarom_niet: n.ok ? null : n.fout,
      campagne: meta.aanvraag?.campagne ?? null,
      intentie: meta.aanvraag?.intentie ?? null,
      lead_herkomst_url: lead?.velden?.herkomst_url?.waarde ?? null,
      lead_signalen: lead?.signalen?.length ?? 0,
      /* ====================================================================
         DRIE VELDEN DIE §28 NODIG HEEFT, EN DIE HIER AL IN HANDEN WAREN
         --------------------------------------------------------------------
         `monitoring.mjs` moet 'succesvolle rapportagegeneratie',
         'rapportageverstrekking' en 'CRM-leads' kunnen tellen. Alle drie staan
         in dezelfde `meta` die deze functie toch al leest; ze hier meenemen is
         goedkoper dan een tweede lezer over dezelfde opslag, en §1 verbiedt
         die tweede lezer ook.

         `geleverd` IS GEEN STATUS. `api/rapport/index.js:129` zet dit veld
         ALLEEN wanneer de mail werkelijk is uitgegaan; `status: GEREED` zegt
         dat de rapportage is opgemaakt. Dat zijn twee feiten en zij worden
         nooit opgeteld.

         VAN `crm` GAAT HET ID NIET MEE. Het id is een verwijzing in een
         extern systeem; de telling heeft alleen `ok` en de ADAPTER nodig —
         en die adapter is het hele punt: `test` betekent dat er geen echt
         CRM is geraakt, en een telling die dat verzwijgt leest als omzet in
         een pijplijn die niet bestaat.
         ==================================================================== */
      geleverd: meta.geleverd || null,
      crm: meta.crm
        ? { ok: meta.crm.ok === true, adapter: meta.crm.adapter ?? null }
        : null,
      heeft_dossier: Boolean(meta.dossier),
      gesprek: meta.dossier?.gesprek || GESPREK.RAPPORTAGE_VERSTREKT,
      niveau: niveau.niveau,
      niveaulabel: niveau.label,
      niveau_bron: niveau.bron,
      dossier_niveau_veld: niveau.dossier_niveau_veld ?? null,
      heeft_businesscase: Boolean(meta.dossier?.businesscase),
      /* DE SLOTEIS VAN §14, per rapportage en met de grond erbij. Zie
         `acquisitiebron()` voor waarom dit naast de schakels staat en niet
         erin: een schakel meet de verbinding, dit meet of de bron die
         verbinding overleeft. */
      acquisitiebron: acquisitiebron(meta, lead),
      offertevoorbereiding: ov,
      offerte_overdracht: oo,
      afgerond: af,
      /* HET LAATSTE FEIT VAN §54, en NAAST `afgerond` en niet eroverheen:
         de twee meten verschillende dingen en een kolom die ze samenvoegt
         overschat de gewonnen omzet. */
      gewonnen: gw,
      verloren: vl,
      schakels: schakelstand,
    });
  }

  const zonderHerkomst = rapportages.filter((r) => !r.herkomst_url);
  /* DE DOSSIERS DIE EEN OFFERTE IN BEHANDELING HEBBEN ZONDER OVERDRACHT. Dit is
     de enige vorm waarin schakel 6 nog kan breken, en hij wordt GETELD en niet
     aangenomen: de breuk hieronder staat alleen in de uitkomst als er werkelijk
     zulke dossiers zijn. */
  const offerteZonderOverdracht = rapportages.filter(
    (r) => NA_OFFERTE.has(r.gesprek) && !r.offerte_overdracht,
  );
  /* DOSSIERS WAAR HET DODE VELD AFWIJKT VAN HET GEREKENDE NIVEAU. Ook geteld en
     niet aangenomen; zonder zulke dossiers is er niets te waarschuwen. */
  const niveauveldWijktAf = rapportages.filter(
    (r) => r.dossier_niveau_veld !== null && r.dossier_niveau_veld !== r.niveau,
  );
  /* DE GEWONNEN OPDRACHTEN, en apart de gewonnen opdrachten MET een bedrag.
     Twee lijsten en niet één, want een gewonnen opdracht zonder vastgelegde
     waarde telt mee in het AANTAL maar niet in de SOM. */
  const gewonnen = rapportages.filter((r) => r.gewonnen);
  const metBedrag = gewonnen.filter((r) => Number.isFinite(r.gewonnen.opdrachtwaarde_excl));
  const gewonnenZonderWaarde = gewonnen.filter((r) => !Number.isFinite(r.gewonnen.opdrachtwaarde_excl));

  /* ========================================================================
     DE SLOTEIS VAN §14, OVER DE DRIE EINDPUNTEN GETELD
     ------------------------------------------------------------------------
     DRIE TELLINGEN PER EINDPUNT EN NIET ÉÉN PERCENTAGE. `nvt` is hier de
     grootste van de drie en dat hoort zo: de meeste dossiers hebben nog geen
     businesscase en nog geen overdracht. Zou dit één breuk zijn, dan meldde
     deze meting een gat op elk dossier dat gewoon nog jong is — precies de
     fout die de eerste versie van de schakelmeting maakte.
     ====================================================================== */
  const bronPerEindpunt = {};
  for (const eindpunt of EINDPUNTEN) {
    const rijen = rapportages.map((r) => r.acquisitiebron?.[eindpunt]?.draagt ?? null);
    const valtUit = rapportages.filter((r) => r.acquisitiebron?.[eindpunt]?.draagt === false);
    bronPerEindpunt[eindpunt] = {
      draagt: rijen.filter((x) => x === true).length,
      valt_uit: valtUit.length,
      niet_van_toepassing: rijen.filter((x) => x === null).length,
      /* DE REDENEN WAAROM HET NIET VAN TOEPASSING IS, uniek. Zonder deze
         lijst leest een hoog `nvt` als een meetfout in plaats van als de
         stand van de dossiers. */
      nvt_redenen: [...new Set(rapportages
        .filter((r) => r.acquisitiebron?.[eindpunt]?.draagt === null)
        .map((r) => r.acquisitiebron[eindpunt].grond))].slice(0, 5),
      valt_uit_op: valtUit.map((r) => ({
        rapport_id: r.rapport_id,
        waarom: r.acquisitiebron[eindpunt].grond,
      })).slice(0, 10),
    };
  }
  const bronValtUit = rapportages.filter((r) => r.acquisitiebron?.sluit === false);

  return {
    gemeten_op: new Date(nu).toISOString(),
    wortel: resolve(wortel),
    opslag_wortel: opslag.WORTEL,
    aantal_rapportages: rapportages.length,
    overgeslagen: lijst.overgeslagen,
    schakels: perSchakel.map((s) => ({ ...s, stand: standVanSchakel(s) })),
    schakel6_tweede_feit: SCHAKEL6_TWEEDE_FEIT,
    /* ========================================================================
       DE BREUKEN APART, want zij zijn de oplevering en niet een voetnoot.
       ------------------------------------------------------------------------
       EN ZE WORDEN GETELD, NIET AANGENOMEN. In de vorige versie stonden hier
       twee VASTE breuken: schakel 6 zou nooit sluiten, en het dossieroverzicht
       zou elk dossier op niveau 1 melden. Beide zijn in de bron gerepareerd
       (intern-niveaus.js:987-991 en :462-465) en deze lijst meldde ze daarna
       nog maanden. Een breukenlijst met twee onware regels maakt de derde, echte
       regel ongeloofwaardig; daarom komt elke regel hier nu uit een telling op
       de gelezen rapportages.
       ====================================================================== */
    breuken: [
      ...(offerteZonderOverdracht.length ? [{
        schakel: 6,
        naam: 'een offerte in behandeling zonder vastgelegde overdracht',
        waarom:
          'het gesprek staat op OFFERTE_IN_VOORBEREIDING of AFGEROND, maar het dossier draagt geen '
          + 'offerte_overdracht. De route POST /niveaus/:id/offerte legt die wél vast; deze dossiers '
          + 'zijn dus verzet zonder dat er ooit een overdracht langs die route is gegaan.',
        gevolg:
          `de vraag "hoeveel offertes komen uit landingspagina X" telt ${offerteZonderOverdracht.length} `
          + 'van deze dossiers niet mee; wat er voor hen wel te meten is, is dat het GESPREK op '
          + 'offertevoorbereiding is gezet',
        bewijs: 'api/rapport/intern-niveaus.js:987-991 legt offerte_overdracht vast; api/rapport/niveaus.js:118-122 laat de overgang zonder overdracht toe',
        rapportages: offerteZonderOverdracht.map((r) => r.rapport_id).slice(0, 10),
      }] : []),
      ...(bronValtUit.length ? [{
        schakel: 'de sloteis van §14',
        naam: 'de acquisitiebron valt onderweg uit de keten',
        waarom:
          'de aanvraag bracht een herkomst_url mee en minstens één van de drie eindpunten — lead, '
          + 'businesscase, offerte — draagt hem niet meer. Welk eindpunt, staat per rapportage in '
          + 'acquisitiebron.grond.',
        gevolg:
          `op ${bronValtUit.length} van de ${rapportages.length} rapportages is de oorspronkelijke `
          + 'acquisitiebron niet bij alle drie de eindpunten terug te vinden; §14 eist dat juist bij '
          + 'die drie',
        bewijs: 'api/rapport/leadmapping.js (lead), api/rapport/intern-niveaus.js POST '
          + '/niveaus/:id/businesscase (businesscase) en POST /niveaus/:id/offerte (overdracht)',
        rapportages: bronValtUit.map((r) => ({ rapport_id: r.rapport_id, waarom: r.acquisitiebron.grond })).slice(0, 10),
      }] : []),
      ...(zonderHerkomst.length ? [{
        schakel: 1,
        naam: 'aanvragen zonder herkomst_url zijn niet toerekenbaar',
        waarom:
          'herkomst_url is optioneel in de aanvraagroute; een aanvraag zonder dat veld kan aan geen '
          + 'enkele landingspagina worden toegerekend',
        gevolg: `${zonderHerkomst.length} van de ${rapportages.length} opgeslagen rapportages in deze wortel dragen geen herkomst_url`,
        bewijs: 'api/rapport/aanvraag.js:147-148 — het veld wordt alleen overgenomen als het wordt meegestuurd',
        rapportages: zonderHerkomst.map((r) => r.rapport_id).slice(0, 10),
      }] : []),
    ],
    /* ========================================================================
       DE WAARSCHUWINGEN — KLEINER DAN EEN BREUK, EN NIET NUL
       ------------------------------------------------------------------------
       `dossier.niveau` was een BREUK zolang `GET /api/intern/beheer/niveaus` dat
       veld meldde. Dat doet die route niet meer (intern-niveaus.js:462-465 rekent
       met dossierstand()). Het veld staat er echter nog, het wordt nooit
       bijgewerkt, en elke NIEUWE lezer krijgt er stil het verkeerde niveau uit.
       Dat is een waarschuwing en geen breuk, en het verschil hoort in de
       uitkomst te staan — niet in een commentaar dat de lezer van het rapport
       nooit ziet.
       ====================================================================== */
    waarschuwingen: [
      ...(niveauveldWijktAf.length ? [{
        over: 'dossier.niveau',
        naam: 'het dode veld dossier.niveau wijkt af van het gerekende niveau',
        waarom:
          'nieuwDossier() zet niveau op 1 (api/rapport/niveaus.js:135) en geen enkele functie werkt '
          + 'het bij; het niveau wordt bewust gerekend met metAfgeleidNiveau()',
        gevolg:
          `op ${niveauveldWijktAf.length} van de ${rapportages.length} rapportages staat een ander getal in het veld dan `
          + 'het gerekende niveau. Het dossieroverzicht meldt dat getal niet meer, maar elke nieuwe '
          + 'lezer van dit veld rapporteert stil een te laag niveau.',
        waarom_geen_breuk:
          'GET /api/intern/beheer/niveaus leest het veld niet meer: intern-niveaus.js:462-465 leidt '
          + 'het niveau af met dossierstand(). De eerdere breukmelding over die route is daarmee in '
          + 'deze sessie weerlegd.',
        bewijs: 'api/rapport/niveaus.js:135 (gezet) en api/rapport/intern-niveaus.js:462-465 (niet meer gelezen)',
        rapportages: niveauveldWijktAf.map((r) => ({ rapport_id: r.rapport_id, veld: r.dossier_niveau_veld, gerekend: r.niveau })).slice(0, 10),
      }] : []),
    ],
    niet_toerekenbaar: zonderHerkomst.length,
    /* ========================================================================
       §14 · DE ACQUISITIEBRON BIJ DE LEAD, DE BUSINESSCASE EN DE OFFERTE
       ------------------------------------------------------------------------
       Per eindpunt drie tellingen en de redenen erbij. Zie `acquisitiebron()`
       voor waarom dit naast de zes schakels staat: een schakel meet of de
       verbinding bestaat, dit meet of de BRON die verbinding overleeft.
       ====================================================================== */
    acquisitiebron_per_eindpunt: bronPerEindpunt,
    acquisitiebron_valt_uit: bronValtUit.length,
    /* ========================================================================
       HET LAATSTE FEIT VAN §54 — GEWONNEN OPDRACHTEN, APART GETELD
       ------------------------------------------------------------------------
       DRIE GETALLEN EN NIET ÉÉN, omdat zij verschillende dingen zeggen:

         gewonnen_opdracht        hoeveel gesprekken op GEWONNEN staan
         afgeronde_gesprekken     hoeveel op AFGEROND — en dat is iets anders
         opdrachtwaarde_excl      de som van de VASTGELEGDE bedragen

       DE SOM IS `null` ALS ER GEEN ENKEL BEDRAG IS. Dat is geen schoonheid
       maar het verschil tussen "nul euro verkocht" en "we weten het niet": een
       nul in een omzetkolom leest als een meting. `gewonnen_zonder_waarde`
       zegt hoeveel gewonnen opdrachten geen bedrag dragen, zodat een
       onvolledige som zichtbaar onvolledig is in plaats van stil te laag.
       ====================================================================== */
    gewonnen_opdrachten: gewonnen.length,
    afgeronde_gesprekken: rapportages.filter((r) => r.afgerond).length,
    verloren_opdrachten: rapportages.filter((r) => r.verloren).length,
    gewonnen_zonder_waarde: gewonnenZonderWaarde.length,
    opdrachtwaarde_excl: metBedrag.length
      ? metBedrag.reduce((s, r) => s + r.gewonnen.opdrachtwaarde_excl, 0)
      : null,
    opdrachtwaarde_bron: 'dossier.uitkomst.opdrachtwaarde_excl, vastgelegd door '
      + 'api/rapport/niveaus.js legUitkomstVast(); de stand komt uit dossier.historie[].naar === GEWONNEN',
    rapportages,
  };
}

/* ================================================================== CLI === */
function main() {
  const argv = process.argv.slice(2);
  const vlag = (n, d = null) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };
  const alsJson = argv.includes('--json');
  const wortel = vlag('opslag', process.env.RAPPORT_OPSLAG);

  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(`DE ATTRIBUTIEKETEN MEETBAAR MAKEN

  node scripts/seo/analytics/keten.mjs --opslag <pad> [--json]

  --opslag <pad>  de rapportopslag (standaard: RAPPORT_OPSLAG)
  --json          de volledige meting als JSON

Zonder opslag is er niets te meten. Een opslag maken met vier rapportages:
  node scripts/demonstratie.mjs --poort 4290     (gebruikt een eigen tijdelijke opslag)
Of een eigen opstelling:
  RAPPORT_OPSLAG=/tmp/mijn-opslag node scripts/dev-server.mjs --poort 4281`);
    process.exit(0);
  }

  if (!wortel) {
    console.error('FATAAL — geen opslagwortel. Geef --opslag <pad> mee of zet RAPPORT_OPSLAG.');
    console.error('Er wordt NIETS gerapporteerd zonder opslag: een attributieketen zonder rapportages');
    console.error('is geen meting maar een beschrijving, en §54 vraagt een meting.');
    process.exit(2);
  }

  meetKeten({ wortel }).then((m) => {
    if (alsJson) { console.log(JSON.stringify(m, null, 2)); process.exit(0); }

    console.log('='.repeat(78));
    console.log('DE ATTRIBUTIEKETEN — GEMETEN, NIET BESCHREVEN');
    console.log('='.repeat(78));
    console.log(`opslag             ${m.opslag_wortel}`);
    console.log(`rapportages        ${m.aantal_rapportages}${m.overgeslagen ? ` (${m.overgeslagen} overgeslagen: geen leesbare meta)` : ''}`);
    console.log(`niet toerekenbaar  ${m.niet_toerekenbaar} (geen herkomst_url)`);

    console.log(`\n${'-'.repeat(78)}`);
    console.log('SCHAKEL VOOR SCHAKEL');
    console.log('-'.repeat(78));
    for (const s of m.schakels) {
      console.log(`\n${s.nr}  ${s.van} -> ${s.naar}`);
      console.log(`   veld            ${s.veld ?? 'GEEN — er is geen veld dat deze schakel draagt'}`);
      console.log(`   stand           ${standVanSchakel(s)}  (${s.gedragen} gedragen, ${s.niet_gedragen} gebroken, ${s.niet_van_toepassing} n.v.t.)`);
      console.log(`   bewijs          ${s.bewijs}`);
      if (s.voorbeelden.length) console.log(`   voorbeeld       ${s.voorbeelden[0]}`);
      if (s.gebroken_op.length) console.log(`   breekt op       ${s.gebroken_op.join(', ')}`);
      for (const r of s.nvt_redenen) console.log(`   n.v.t. omdat    ${r}`);
    }

    console.log(`\n${'-'.repeat(78)}`);
    console.log('HET TWEEDE FEIT NAAST SCHAKEL 6 — EN GEEN VERVANGING ERVAN');
    console.log('-'.repeat(78));
    console.log(`   veld            ${m.schakel6_tweede_feit.veld}`);
    console.log(`   meet            ${m.schakel6_tweede_feit.meet}`);
    console.log(`   meet NIET       ${m.schakel6_tweede_feit.meet_niet}`);
    console.log(`   verhouding      ${m.schakel6_tweede_feit.verhouding_tot_schakel6}`);

    console.log(`\n${'-'.repeat(78)}`);
    console.log(`DE BREUKEN — ${m.breuken.length}`);
    console.log('-'.repeat(78));
    if (!m.breuken.length) {
      console.log('   GEEN. Elke schakel die van toepassing was, draagt zijn veld op elke gelezen');
      console.log('   rapportage. Deze lijst is geteld en niet aangenomen: hij is leeg omdat er niets');
      console.log('   te melden was, niet omdat er niet gekeken is.');
    }
    for (const b of m.breuken) {
      console.log(`\n   schakel ${b.schakel}: ${b.naam}`);
      console.log(`     waarom        ${b.waarom}`);
      console.log(`     gevolg        ${b.gevolg}`);
      console.log(`     bewijs        ${b.bewijs}`);
    }

    console.log(`\n${'-'.repeat(78)}`);
    console.log(`DE WAARSCHUWINGEN — ${m.waarschuwingen.length}`);
    console.log('-'.repeat(78));
    if (!m.waarschuwingen.length) console.log('   GEEN.');
    for (const w of m.waarschuwingen) {
      console.log(`\n   ${w.over}: ${w.naam}`);
      console.log(`     gevolg        ${w.gevolg}`);
      console.log(`     geen breuk    ${w.waarom_geen_breuk}`);
      console.log(`     bewijs        ${w.bewijs}`);
    }

    console.log(`\n${'-'.repeat(78)}`);
    console.log('PER RAPPORTAGE');
    console.log('-'.repeat(78));
    console.log(`${'rapport_id'.padEnd(24)}${'herkomst'.padEnd(26)}${'gesprek'.padEnd(26)}niv  bc  offertevoorb.      overdracht`);
    for (const r of m.rapportages) {
      console.log(
        `${r.rapport_id.padEnd(24)}${String(r.herkomst_pad ?? 'ONTBREEKT').padEnd(26)}`
        + `${r.gesprek.padEnd(26)}${String(r.niveau).padEnd(5)}${(r.heeft_businesscase ? 'ja' : '-').padEnd(4)}`
        + `${(r.offertevoorbereiding ? `ja (${r.offertevoorbereiding.door})` : '-').padEnd(18)}`
        + `${r.offerte_overdracht ? `gen. ${r.offerte_overdracht.generatie} · ${r.offerte_overdracht.regels} regel(s)` : '-'}`,
      );
    }
    process.exit(0);
  }).catch((e) => {
    console.error(`FATAAL — ${e.message}`);
    process.exit(2);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
