/* ============================================================================
   CAPACITEIT — NETUITBREIDINGEN ALS EIGEN STRUCTUUR
   ----------------------------------------------------------------------------
   Een netuitbreiding is geen congestiestatus. Zij heeft een eigen sleutel, een
   eigen bron, een eigen fase en een eigen onzekerheid, en zij hangt aan een
   ANDER gebiedsbegrip dan de kleurcode. Daarom een eigen bestand.

   ────────────── VIJF TOESTANDEN, EN DE OPDRACHT NOEMT ER VIER ──────────────
   §12 vraagt het onderscheid tussen GEPLAND, VERWACHT, BEVESTIGD en
   AANTOONBAAR OPGELOST. De bron levert de ingrediënten voor alle vier, maar in
   twee verschillende bestanden en onder andere namen:

     projecten.csv → `project_fase`, gemeten waarden en aantallen:
         approved    247   investeringsbesluit genomen        → BEVESTIGD
         scheduled   319   ingepland, nog geen besluit        → GEPLAND
         inProgress  224   schop in de grond                  → IN_UITVOERING
         (leeg)      147   geen fase gepubliceerd             → ONBEKEND
       De definities komen van /info/definities/, waar de bron de fases van
       TenneT en van de RNB's naast elkaar zet: Studie/Initiatiefase,
       Basisontwerp/Definitie- en ontwerpfase, Realisatie/Uitvoeringsfase.

     voedingsgebieden_year_granularity.csv → `jaartal_opgelost_afname` en
       `jaartal_opgelost_invoeding`. Dat is het jaar waarin de netbeheerder
       VERWACHT dat de congestie is opgelost, per richting apart. Gemeten: 533
       van 1.701 rijen hebben geen jaartal voor afname, 914 niet voor
       invoeding.

   DE VIJFDE TOESTAND IS AANTOONBAAR OPGELOST, EN DIE HEEFT DE BRON NIET.
   Nergens in de export staat dat een knelpunt wérkelijk is verholpen. Het
   enige wat erop lijkt is een verstreken opleverjaar, en de bron zegt met
   zoveel woorden dat dat niets bewijst: "Is het zo dat als de netuitbreidingen
   in een gebied zijn uitgevoerd, dat er dan geen congestie meer is? … er is
   geen garantie dat dit in de praktijk altijd zo gaat zijn." Daarom is
   AANTOONBAAR_OPGELOST een status die deze laag alleen kan geven wanneer de
   KLEURCODE is omgeslagen naar transparant of geel ÉN het opleverjaar voorbij
   is. Anders is zij ONBEWEZEN, en dat is een eigen waarde.

   ──────────────────────── VIER GEMETEN VALLEN ──────────────────────────────
   1 · TWEE SLEUTELRUIMTES IN ÉÉN KOLOM. `gebied_id` verwijst óf naar een
       RNB-voedingsgebied ('CM22', 'KP', 'AMLM') óf naar een TENNET-
       CONGESTIEGEBIED ('Limburg', 'Noord-Holland',
       'Flevopolder, Utrecht en Gelderland'). Gemeten: 21 van de gebruikte
       gebied_id's komen in geen enkel voedingsgebied voor en zijn alle 21 een
       TenneT-congestiegebied; zij dragen samen de 159 TenneT-projecten. Een
       join op voedingsgebied_id alleen laat die 159 vallen — en dan staat er in
       een rapport "geen netuitbreidingen gepland" voor een gebied waar TenneT
       een station verzwaart.

   2 · LIANDER TELT ANDERS DAN DE REST. De bron, letterlijk: "Op dit moment
       geeft Liander alleen de netuitbreidingen weer die bedoeld zijn om
       bestaande knelpunten op te lossen. De andere netbeheerders geven naast
       de netuitbreidingen van huidige knelpunten, ook de netuitbreidingen weer
       die nodig zijn om toekomstige knelpunten aan te pakken." Een leeg
       resultaat in Liander-gebied betekent dus iets anders dan een leeg
       resultaat in Enexis-gebied. `dekkingsvoorbehoud()` draagt dat mee.

   3 · WESTLAND EN COTEQ HEBBEN NUL PROJECTEN. Gemeten over alle 937 rijen:
       Stedin 368, Liander 302, TenneT 159, Enexis 107, Rendo 1 — en Westland
       Infra en Coteq nul. Dat is geen gemeten nul maar een ontbrekende
       aanlevering.

   4 · EEN OPLEVERJAAR IN HET VERLEDEN. GEMETEN OP 2026-11-30 over alle 937
       rijen: negen projecten dragen een jaar vóór 2026 (2018, 2020, vier keer
       2022, drie keer 2024) en de reeks loopt door tot 2099 — 2039 (3 ×),
       2041 (3 ×) en 2099 (2 ×) liggen voorbij de 2038 die een eerdere ronde
       hier als eindpunt noemde. Vier cellen zijn geen jaar: drie leeg en één
       met de tekst '2028-afname 2030-opwek'. Een verstreken jaar betekent niet
       dat het project klaar is; het betekent dat de kaart dat niet heeft
       bijgewerkt. De bron: "Door diverse redenen kan de geplande
       netuitbreiding helaas vertraging oplopen."
   ========================================================================== */
import { HERKOMST } from '../bronnen.mjs';
import { WAARDESOORT, RICHTING, KOLOM_PER_RICHTING, jaarUitCel, kleurstatus } from './model.mjs';
import { gebiedsnaam, netbeheerdersleutel } from './koppeling.mjs';

/** De toestanden van een netuitbreiding. Vijf, en 'onbewezen' is er één. */
export const UITBREIDINGSSTAND = Object.freeze({
  BEVESTIGD: 'BEVESTIGD',
  IN_UITVOERING: 'IN_UITVOERING',
  GEPLAND: 'GEPLAND',
  VERWACHT: 'VERWACHT',
  ONBEKEND: 'ONBEKEND',
});

/** De fasewaarden die de bron gebruikt, met hun gemeten aantal en definitie. */
export const FASE_UIT_BRON = Object.freeze({
  approved: Object.freeze({
    stand: UITBREIDINGSSTAND.BEVESTIGD,
    gemeten_aantal: 247,
    definitie:
      'Basisontwerp (TenneT) of definitie- en ontwerpfase (RNB): "In deze fase komt men tot een '
      + 'investeringsbesluit." Het besluit is genomen; de uitvoering is nog niet begonnen.',
  }),
  inProgress: Object.freeze({
    stand: UITBREIDINGSSTAND.IN_UITVOERING,
    gemeten_aantal: 224,
    definitie:
      'Realisatie (TenneT) of uitvoeringsfase (RNB): "In deze fase gaat de \'schop in de grond\'."',
  }),
  scheduled: Object.freeze({
    stand: UITBREIDINGSSTAND.GEPLAND,
    gemeten_aantal: 319,
    definitie:
      'Studie (TenneT) of initiatiefase (RNB): "in deze fase voert de netbeheerder een studie uit '
      + 'naar mogelijke oplossingen voor het knelpunt". Er is nog geen investeringsbesluit.',
  }),
});

/** De bronsoorten die de kolom `bron` gebruikt, genormaliseerd.
 *
 *  GEMETEN VAL: de kolom draagt zowel 'Laatste Inzichten' (302) als
 *  'Laatste inzichten' (107) — hetzelfde begrip met een andere hoofdletter.
 *  Een telling per bron zonder normalisatie geeft drie categorieën waar er
 *  twee zijn.
 *
 *  EN DE VIERDE CATEGORIE IS LEEG, precies één rij. Zie `BRON_TELLING`: de
 *  drie gevulde waarden tellen op tot 936 en niet tot 937. Wie die ene rij
 *  vergeet, presenteert een bronverdeling die het bestand niet dekt. */
/**
 * De gemeten verdeling van de kolom `bron` over alle 937 rijen van
 * projecten.csv, inclusief de lege. GEMETEN OP 2026-11-30 met
 * `collections.Counter` op de verse export (124.406 B, 937 datarijen).
 *
 * DEZE TELLING STAAT HIER OMDAT ZIJ MOET KLOPPEN MET HET BESTAND. De toets
 * `bron.test.mjs` controleert dat de vier getallen optellen tot
 * `KANALEN.projecten.rijen`. Een verdeling die één rij laat vallen, valt
 * daarmee om in plaats van in een rapport te belanden.
 */
export const BRON_TELLING = Object.freeze({
  Investeringsplan: 527,
  'Laatste Inzichten': 302,
  'Laatste inzichten': 107,
  /* DE ENE RIJ ZONDER BRON, met naam en al zodat zij na te zoeken is:
     'Nieuw HS/MS-station stichten Opwek en Afname', gebied_id 'HGV',
     netbeheerder Rendo — de enige Rendo-rij in het bestand. Zij draagt ook
     geen project_fase en haar `jaar` is de tekst '2028-afname 2030-opwek'. */
  '': 1,
});

export function bronsoort(ruw) {
  const t = String(ruw ?? '').trim().toLowerCase();
  if (!t) return { soort: null, hard: null, waarom: 'het project draagt geen bron' };
  if (t === 'investeringsplan') {
    return {
      soort: 'INVESTERINGSPLAN',
      hard: true,
      waarom:
        'het project staat in een gepubliceerd investeringsplan en is daar met zijn code terug te '
        + 'vinden. Dat is de hardste verwijzing die deze bron geeft.',
    };
  }
  if (t === 'laatste inzichten') {
    return {
      soort: 'LAATSTE_INZICHTEN',
      hard: false,
      waarom:
        'het project komt uit actuelere inzichten van de netbeheerder en niet uit een gepubliceerd '
        + 'plan. Actueler, maar niet na te zoeken.',
    };
  }
  return { soort: 'ANDERS', hard: false, waarom: `'${ruw}' is geen bronsoort die wij hebben gemeten` };
}

/**
 * Eén netuitbreiding uit een rij van `projecten.csv`.
 *
 * @param {object} rij
 * @param {object} [opties]
 * @param {number} [opties.nu_jaar] voor de toets op een verstreken opleverjaar
 */
export function netuitbreiding(rij, { nu_jaar = new Date().getFullYear() } = {}) {
  const r = rij || {};
  const fase = String(r.project_fase ?? '').trim();
  const f = FASE_UIT_BRON[fase] || null;
  const jaar = jaarUitCel(r.jaar);
  const kwartaal = String(r.kwartaal ?? '').trim() || null;
  const bron = bronsoort(r.bron);
  const beheerder = gebiedsnaam(r.netbeheerder);

  return Object.freeze({
    naam: gebiedsnaam(r.projectnaam),
    gebied_id: gebiedsnaam(r.gebied_id),
    /* WELKE SLEUTELRUIMTE dit gebied_id is, beslist deze functie NIET. Dat
       hangt af van de andere bestanden en staat in `koppelAanGebied()`. */
    gebied_sleutelruimte: 'ONBEPAALD',
    stand: f ? f.stand : UITBREIDINGSSTAND.ONBEKEND,
    stand_waarom: f
      ? f.definitie
      : 'de bron publiceert voor dit project geen projectfase. Gemeten: 147 van de 937 rijen. Dat is '
        + 'geen fase "nog niet begonnen" maar een ontbrekend gegeven.',
    fase_uit_bron: fase || null,
    opleverjaar: jaar,
    opleverkwartaal: kwartaal,
    einddatum_tekst: gebiedsnaam(r.einddatum_string),
    verstreken: jaar !== null ? jaar < nu_jaar : null,
    verstreken_waarom: jaar !== null && jaar < nu_jaar
      ? `het opleverjaar ${jaar} is voorbij en de kaart meldt geen oplevering. De bron: "Door diverse `
        + 'redenen kan de geplande netuitbreiding helaas vertraging oplopen." Een verstreken jaar is '
        + 'geen bewijs van oplevering.'
      : null,
    netbeheerder: beheerder,
    netbeheerder_sleutel: netbeheerdersleutel(beheerder),
    bron_soort: bron.soort,
    bron_naspeurbaar: bron.hard,
    bron_waarom: bron.waarom,
    /* DE BELOFTE DIE DE BRON ZELF NIET DOET, en die dus meereist. */
    voorbehoud:
      'De beoogde inbedrijfname is een indicatie en geen garantie; er kunnen geen rechten aan worden '
      + 'ontleend. Eén verzwaring lost niet altijd de volledige congestie op, en een netuitbreiding '
      + 'kan alleen capaciteit voor afname óf alleen voor teruglevering opleveren.',
    herkomst: HERKOMST.VASTGESTELD_FEIT,
  });
}

/**
 * De netuitbreidingen voor een gebied, over BEIDE sleutelruimtes.
 *
 * @param {object} opties
 * @param {string[]} [opties.voedingsgebieden]     id's uit congestie_pc6
 * @param {string[]} [opties.congestiegebieden]    TenneT-congestiegebieden
 * @param {object[]} opties.projectrijen           rijen uit projecten.csv
 * @param {number} [opties.nu_jaar]
 */
export function uitbreidingenVoorGebied({
  voedingsgebieden = [], congestiegebieden = [], projectrijen = [], nu_jaar = new Date().getFullYear(),
}) {
  const vg = new Set(voedingsgebieden.map(gebiedsnaam).filter(Boolean));
  const cg = new Set(congestiegebieden.map(gebiedsnaam).filter(Boolean));

  const perRuimte = { VOEDINGSGEBIED: [], TENNET_CONGESTIEGEBIED: [] };
  for (const r of projectrijen) {
    const id = gebiedsnaam(r.gebied_id);
    if (!id) continue;
    /* DE TWEE SLEUTELRUIMTES, en de volgorde doet niets ter zake omdat de
       verzamelingen gemeten elkaar niet overlappen: geen enkel gebied_id is
       zowel een voedingsgebied-id als een TenneT-congestiegebied. */
    if (vg.has(id)) {
      perRuimte.VOEDINGSGEBIED.push({ ...netuitbreiding(r, { nu_jaar }), gebied_sleutelruimte: 'VOEDINGSGEBIED' });
    } else if (cg.has(id)) {
      perRuimte.TENNET_CONGESTIEGEBIED.push({ ...netuitbreiding(r, { nu_jaar }), gebied_sleutelruimte: 'TENNET_CONGESTIEGEBIED' });
    }
  }

  const alle = [...perRuimte.VOEDINGSGEBIED, ...perRuimte.TENNET_CONGESTIEGEBIED];
  const perStand = {};
  for (const u of alle) perStand[u.stand] = (perStand[u.stand] || 0) + 1;

  return {
    aantal: alle.length,
    per_sleutelruimte: {
      VOEDINGSGEBIED: perRuimte.VOEDINGSGEBIED.length,
      TENNET_CONGESTIEGEBIED: perRuimte.TENNET_CONGESTIEGEBIED.length,
    },
    per_stand: perStand,
    /* GESORTEERD OP HARDHEID EN DAN OP JAAR. Een bevestigd project in 2029 is
       voor een ondernemer meer waard dan een gepland project in 2027, en een
       lijst op jaar alleen zet die verkeerd om. */
    uitbreidingen: alle.sort((a, b) => {
      const rang = { BEVESTIGD: 0, IN_UITVOERING: 0, GEPLAND: 1, VERWACHT: 2, ONBEKEND: 3 };
      const d = (rang[a.stand] ?? 9) - (rang[b.stand] ?? 9);
      if (d !== 0) return d;
      return (a.opleverjaar ?? 9999) - (b.opleverjaar ?? 9999);
    }),
    eerstvolgende: alle
      .filter((u) => u.opleverjaar !== null && u.opleverjaar >= nu_jaar)
      .sort((a, b) => a.opleverjaar - b.opleverjaar)[0] || null,
    leeg_waarom: alle.length === 0
      ? 'in de brondata staat voor dit gebied geen netuitbreiding. Dat is niet hetzelfde als "er '
        + 'wordt niets gebouwd": zie het dekkingsvoorbehoud per netbeheerder.'
      : null,
  };
}

/**
 * Wat een LEEG resultaat voor deze netbeheerder betekent.
 *
 * Dit is geen tekstje maar het verschil tussen twee beweringen, en de bron
 * levert het onderscheid zelf.
 */
export function dekkingsvoorbehoud(netbeheerderSleutel) {
  const s = String(netbeheerderSleutel ?? '').trim().toLowerCase();
  if (s === 'liander') {
    return Object.freeze({
      dekking: 'ALLEEN_BESTAANDE_KNELPUNTEN',
      volledig: false,
      waarom:
        'Liander publiceert op de capaciteitskaart alleen de netuitbreidingen die een BESTAAND '
        + 'knelpunt moeten oplossen. Uitbreidingen voor verwachte toekomstige knelpunten staan er '
        + 'niet in. Een lege lijst betekent hier dus niet dat er niets gepland staat.',
    });
  }
  if (s === 'westland_infra' || s === 'coteq') {
    return Object.freeze({
      dekking: 'GEEN_AANLEVERING_GEMETEN',
      volledig: false,
      waarom:
        `voor ${s === 'coteq' ? 'Coteq' : 'Westland Infra'} staat in de 937 projectrijen van de `
        + 'export geen enkele netuitbreiding, en op /info/laatst-vernieuwd/ staat voor deze '
        + 'netbeheerder geen vernieuwingsdatum. Er is dus niets aangeleverd; er is geen nul gemeten.',
    });
  }
  if (s === 'rendo') {
    return Object.freeze({
      dekking: 'EEN_ENKELE_AANLEVERING',
      volledig: false,
      waarom:
        'voor Rendo staat één netuitbreiding in de export, en op /info/laatst-vernieuwd/ staat geen '
        + 'vernieuwingsdatum voor deze netbeheerder. Eén regel is geen dekking.',
    });
  }
  if (s === 'enexis' || s === 'stedin' || s === 'tennet') {
    return Object.freeze({
      dekking: 'BESTAANDE_EN_VERWACHTE_KNELPUNTEN',
      volledig: true,
      waarom:
        'deze netbeheerder publiceert zowel de uitbreidingen voor huidige knelpunten als die voor '
        + 'verwachte toekomstige knelpunten. Een lege lijst is hier een betekenisvol leeg resultaat.',
    });
  }
  return Object.freeze({
    dekking: 'ONBEKEND',
    volledig: null,
    waarom: `voor netbeheerder '${netbeheerderSleutel}' is de dekking van de projectlijst niet gemeten`,
  });
}

/**
 * Het jaar waarin de netbeheerder verwacht dat de congestie is opgelost, per
 * richting, uit `voedingsgebieden_year_granularity.csv`.
 *
 * DIT IS VERWACHT EN NOOIT BEVESTIGD. De bron: "De genoemde datum biedt geen
 * garanties. … Daarnaast is de genoemde datum een inschatting."
 */
export function verwachteOplossing(rij, richting, { nu_jaar = new Date().getFullYear() } = {}) {
  if (!RICHTING[richting]) throw new Error(`'${richting}' is geen bekende richting`);
  const kolom = KOLOM_PER_RICHTING[richting].opgelost;
  const jaar = jaarUitCel(rij?.[kolom]);
  if (jaar === null) {
    return Object.freeze({
      stand: UITBREIDINGSSTAND.ONBEKEND,
      soort: WAARDESOORT.ONBEKEND,
      jaar: null,
      richting,
      waarom:
        `de bron geeft voor ${richting === RICHTING.AFNAME ? 'afname' : 'teruglevering'} geen jaar `
        + `waarin de congestie is opgelost (kolom ${kolom} is leeg). Gemeten: dat geldt voor 533 van `
        + '1.701 rijen bij afname en 914 bij teruglevering.',
    });
  }
  return Object.freeze({
    stand: UITBREIDINGSSTAND.VERWACHT,
    soort: WAARDESOORT.GEMETEN,
    jaar,
    richting,
    verstreken: jaar < nu_jaar,
    waarom:
      `de netbeheerder verwacht dat het knelpunt voor `
      + `${richting === RICHTING.AFNAME ? 'afname' : 'teruglevering'} in ${jaar} is opgelost`
      + (jaar < nu_jaar
        ? `. LET OP: dat jaar is voorbij en de kaart meldt geen oplossing; dit is geen bewijs dat het `
          + 'knelpunt weg is.'
        : '.'),
    voorbehoud:
      'De genoemde datum geeft zicht op het verwachte moment waarop er weer transportcapaciteit kan '
      + 'worden aangeboden aan klanten op de wachtlijst. De bron: "De genoemde datum biedt geen '
      + 'garanties." In delen van het gebied kan eerder capaciteit vrijkomen, en er kunnen nieuwe '
      + 'knelpunten ontstaan.',
  });
}

/**
 * Is een knelpunt AANTOONBAAR opgelost?
 *
 * Twee voorwaarden, en er is er geen één genoeg:
 *   · het verwachte jaar is voorbij, EN
 *   · de kleurcode van vandaag is transparant of geel (geen wachtrij).
 *
 * Alleen dan staat er iets in de bron dat zelf zegt dat de wachtrij weg is.
 * Een verstreken jaar bij een rode kleur is het tegendeel van bewijs, en een
 * transparante kleur zonder verstreken jaar betekent dat er nooit een knelpunt
 * was. Beide krijgen hier hun eigen antwoord.
 */
export function aantoonbaarOpgelost({ verwacht, kleurcel, nu_jaar = new Date().getFullYear() }) {
  const kleur = kleurstatus(kleurcel);
  const jaar = verwacht?.jaar ?? null;
  const verstreken = jaar !== null && jaar < nu_jaar;
  const geenWachtrij = kleur.soort === WAARDESOORT.GEMETEN && kleur.wachtrij_volgens_legenda === false;

  if (kleur.soort !== WAARDESOORT.GEMETEN) {
    return Object.freeze({
      opgelost: null,
      soort: WAARDESOORT.ONBEKEND,
      waarom: `de kleurcode van vandaag is niet gemeten (${kleur.waarom || 'onbekend'}), dus er is `
        + 'niets aan te tonen',
    });
  }
  if (jaar === null) {
    return Object.freeze({
      opgelost: null,
      soort: WAARDESOORT.ONBEKEND,
      waarom: 'de bron geeft geen verwacht oplossingsjaar voor deze richting; zonder dat jaar is een '
        + 'oplossing niet aan te tonen, ook niet bij een transparante kleur',
      kleur: kleur.kleur,
    });
  }
  if (verstreken && geenWachtrij) {
    return Object.freeze({
      opgelost: true,
      soort: WAARDESOORT.GEMETEN,
      jaar,
      kleur: kleur.kleur,
      waarom:
        `het verwachte oplossingsjaar ${jaar} is voorbij EN de bron zet dit gebied vandaag op `
        + `${kleur.kleur.toLowerCase()} ("${kleur.legenda}"). Dat is de enige combinatie waarin de `
        + 'bron zelf zegt dat er geen wachtrij meer is.',
      voorbehoud:
        'Ook zonder wachtrij geldt: "Als ik transparant ben op alle lagen, kan ik dan capaciteit '
        + 'aanvragen? Check dit altijd bij uw netbeheerder."',
    });
  }
  if (verstreken && !geenWachtrij) {
    return Object.freeze({
      opgelost: false,
      soort: WAARDESOORT.GEMETEN,
      jaar,
      kleur: kleur.kleur,
      waarom:
        `het verwachte oplossingsjaar ${jaar} is voorbij, maar de bron zet dit gebied vandaag nog op `
        + `${kleur.kleur.toLowerCase()} ("${kleur.legenda}"). Het knelpunt is dus niet opgelost; de `
        + 'verwachting is niet uitgekomen of de kaart loopt achter.',
    });
  }
  return Object.freeze({
    opgelost: false,
    soort: WAARDESOORT.GEMETEN,
    jaar,
    kleur: kleur.kleur,
    waarom: `het verwachte oplossingsjaar is ${jaar} en dat is nog niet voorbij`,
  });
}
