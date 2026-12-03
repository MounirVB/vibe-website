/* ============================================================================
   AUTHORITY-PRODUCT 3 — SUBSIDIE- EN WETGEVINGSMONITOR
   ----------------------------------------------------------------------------
   TWEE REGISTERS, EN ZE HEBBEN EEN VERSCHILLENDE RECHTSPOSITIE. Dat is de reden
   dat dit één product is en niet twee: een ondernemer die vraagt "wat moet ik"
   vraagt in dezelfde beweging "en wat krijg ik ervoor". Maar de twee halve
   antwoorden mogen niet op dezelfde plek belanden zonder dat het verschil in
   rechten erbij staat.

   WAT ER GEMETEN IS, op 3 december 2026 in deze repository:

     data/wetgeving/verplichtingen.json — versie wetgeving-2026-11-30
       13 verplichtingen, elk met een grondslag: regeling, BWB-id, artikel,
       toestandsdatum, de XML-URL bij de KOOP-repository, HTTP-status en
       bytegrootte. Zes soorten. Elke verplichting draagt een lijst
       `niet_vastgesteld` — en die is bij alle 13 niet leeg.
       `RECHTEN.wetten_overheid` staat op `publiek: true` op grond van artikel
       11 Auteurswet.
       TWEE VERPLICHTINGEN GAAN NOG IN: het energiebeheersysteem uit de
       herziene EED op 2027-10-11 en de CO2-grenswaarde op 2050-01-01. De
       andere elf gelden op de peildatum.

     data/prijzen/prijsstaffels.json — versie prijsregister-0.1.0
       16 SPRILA-posten, alle op status GOEDGEKEURD en zichtbaarheid PUBLIEK,
       gemeten bij RVO op 2026-11-29, geldig_van 2026-11-29 en geldig_tot
       2026-12-18. Twee van die posten zijn staffels van elk zeven banden.
       `RECHTEN.rvo_subsidies` staat op `publiek: FALSE`.

   DAARUIT VOLGT DE STAND VAN DIT PRODUCT: intern. Niet omdat de wetteksten dat
   vragen — die mogen openbaar — maar omdat de subsidiebedragen dat niet mogen.
   `poortVoor()` rekent dat uit in plaats van het hier te beweren; één bron met
   `publiek: false` sluit het hele product, want een lezer scheidt velden niet.

   ──────────────────── WAT DIT PRODUCT NIET DOET, EN WAAROM ─────────────────
   Het beoordeelt NIETS over een adres of een onderneming. `beoordeelVerplichtingen()`
   in scripts/rapport/wetgeving.mjs doet dat werk, met feiten van één object;
   zonder feiten zou elke uitkomst daar ONVOLDOENDE_GEGEVENS zijn. Dit product
   is de andere kant: het REGISTER zelf als informatieproduct — wat eist een
   regeling, welke drempel staat er, op welke datum gaat zij in, welke gegevens
   zijn nodig voordat de vraag "raakt dit mij" te beantwoorden is.

   Daarom gebruikt het de statussen van die module NIET. VASTGESTELD, MOGELIJK
   en NIET_VAN_TOEPASSING zijn uitspraken over een adres. Hier staat alleen
   GELDT_OP_DE_PEILDATUM of GAAT_LATER_IN, en dat is een uitspraak over de
   REGELING. `GEEN_PRODUCTBELOFTE` en `weigerComplianceClaim()` reizen mee,
   en poort Q4 draait `scanVerbodenBeweringen()` over de gerenderde tekst.
   ========================================================================== */
import { witteLijst } from '../../witte-lijst.mjs';
import { HERKOMST, RECHTEN } from '../../rapport/bronnen.mjs';
import {
  laadVerplichtingen, weigerComplianceClaim, GEEN_PRODUCTBELOFTE, SOORTEN,
  actualiteitVan, ACTUALITEIT,
} from '../../rapport/wetgeving.mjs';
import { laadPrijzen } from '../../rapport/financieel.mjs';
import { PRIJSSTATUS, PRIJSZICHTBAARHEID } from '../../rapport/contracten.mjs';
import { cijfer, ontbreekt } from './getal.mjs';
import { poortVoor } from './licentiepoort.mjs';

export const SLEUTEL = 'subsidie-en-wetgevingsmonitor';
export const TITEL = 'Subsidie- en wetgevingsmonitor';

/* ==========================================================================
   TWEE VARIANTEN UIT ÉÉN BOUWER — EN WAAROM DAT NODIG WAS
   --------------------------------------------------------------------------
   GEMETEN PROBLEEM: de wetgevingshelft van dit product blijft ongepubliceerd
   omdat zij in één product zit met RVO-subsidiebedragen. `RECHTEN.wetten_overheid`
   staat op `publiek: true` (artikel 11 Auteurswet), `RECHTEN.rvo_subsidies` op
   `publiek: false`, en één bron met publiek:false sluit het hele product. Het
   gevolg is dat de enige inhoud die volgens de EIGEN rechtenmeting openbaar
   mag, niet openbaar KAN — niet door een licentie van buiten, maar door een
   bundeling van twee rechtsregimes in één product.

   DAAROM BESTAAT ER NU EEN TWEEDE VARIANT: `wetgevingsmonitor`, met uitsluitend
   `wetten_overheid` als bron. Hij draagt geen subsidiebedrag, geen SPRILA-datum
   en geen RVO-credit, en `poortVoor()` rekent daar zelf uit dat hij openbaar
   MAG. Het publicatiebesluit zelf blijft voorbehouden; deze code publiceert
   niets en heeft daar geen vlag voor.

   HET IS ÉÉN BOUWER EN GEEN TWEEDE IMPLEMENTATIE. Een gekopieerde variant
   erft geen verbetering — dat is in deze repository al drie keer misgegaan.
   `bouwMonitor()` hieronder is de enige plek waar een verplichting een item
   wordt; de variant bepaalt alleen WELKE bronnen en WELKE helft meegaan.
   ========================================================================== */
export const VARIANT = Object.freeze({
  VOLLEDIG: 'VOLLEDIG',
  ALLEEN_WETGEVING: 'ALLEEN_WETGEVING',
});

export const WETGEVING_SLEUTEL = 'wetgevingsmonitor';
export const WETGEVING_TITEL = 'Wetgevingsmonitor';

/** De twee standen die dit product over een REGELING kan zeggen. */
export const REGELINGSTAND = Object.freeze({
  GELDT_OP_DE_PEILDATUM: 'GELDT_OP_DE_PEILDATUM',
  GAAT_LATER_IN: 'GAAT_LATER_IN',
  INGANGSDATUM_ONBEKEND: 'INGANGSDATUM_ONBEKEND',
});

export const REGELINGSTANDLABEL = witteLijst({
  GELDT_OP_DE_PEILDATUM: 'Geldt op de peildatum',
  GAAT_LATER_IN: 'Gaat later in',
  INGANGSDATUM_ONBEKEND: 'Ingangsdatum niet gemeten',
});

/** De groep in het prijsregister waar de subsidiebedragen staan. */
export const SUBSIDIEGROEP = 'sprila';

export const WETGEVINGSBRON = Object.freeze({
  sleutel: 'wetten_overheid',
  waarvoor: 'de regelingstekst, de artikelnummers en de drempels',
});

export const BRONNEN = Object.freeze([
  WETGEVINGSBRON,
  Object.freeze({ sleutel: 'rvo_subsidies', waarvoor: 'de subsidiebedragen en de drempels van SPRILA' }),
]);

/** De bronnen van de variant die alleen wetgeving draagt. */
export const BRONNEN_ALLEEN_WETGEVING = Object.freeze([WETGEVINGSBRON]);

function vandaag() {
  return new Date().toISOString().slice(0, 10);
}

function dagenTussen(vanaf, tot) {
  const a = Date.parse(`${vanaf}T00:00:00Z`);
  const b = Date.parse(`${tot}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}

/** De stand van één regeling op de peildatum. */
export function standVan(verplichting, peildatum) {
  const d = verplichting.ingangsdatum;
  if (!d) {
    return {
      stand: REGELINGSTAND.INGANGSDATUM_ONBEKEND,
      waarom: 'het register draagt voor deze verplichting geen ingangsdatum.',
    };
  }
  if (d > peildatum) {
    return {
      stand: REGELINGSTAND.GAAT_LATER_IN,
      waarom: `de ingangsdatum ${d} ligt na de peildatum ${peildatum}; dat is nog geen geldend recht.`,
      dagen: dagenTussen(peildatum, d),
    };
  }
  return {
    stand: REGELINGSTAND.GELDT_OP_DE_PEILDATUM,
    waarom: `de regeling geldt sinds ${d}. Grondslag van die datum: ${verplichting.ingangsdatum_grondslag}`,
  };
}

/* ------------------------------------------------- de criteria als getallen */

/**
 * De drempels van één verplichting, elk met het artikel als bron.
 *
 * ALLEEN GETALLEN WORDEN EEN `cijfer`. Een criterium als `gebruiksdoel` draagt
 * een lijst waarden en geen getal; dat zou als `waarde: "kantoorfunctie"` een
 * cijfer worden dat nergens op telt. Die criteria komen in `eisen` terecht, met
 * dezelfde bronregel maar zonder getalvorm.
 */
function drempelsVan(v, vocabulaire) {
  const cijfers = [];
  const eisen = [];
  const bron = `${v.grondslag.regeling} (${v.grondslag.afkorting}), ${v.grondslag.artikel}, `
    + `toestand ${v.grondslag.toestand}`;
  for (const [sleutel, eis] of Object.entries(v.toepassingscriteria || {})) {
    const def = vocabulaire[sleutel] || null;
    const toelichting = v.criteria_toelichting?.[sleutel] || def?.omschrijving || null;
    if (typeof eis === 'number') {
      cijfers.push(cijfer({
        sleutel,
        titel: sleutel,
        waarde: eis,
        eenheid: null,
        bron,
        bron_url: v.grondslag.url,
        gemeten: v.grondslag.opgehaald,
        herkomst: HERKOMST.VASTGESTELD_FEIT,
        let_op: toelichting,
        credit: RECHTEN.wetten_overheid.credit,
      }));
    } else {
      eisen.push({
        sleutel,
        eis: Array.isArray(eis) ? eis.join(', ') : String(eis),
        vergelijking: def?.vergelijking || null,
        toelichting,
        bron,
      });
    }
  }
  return { cijfers, eisen };
}

/** Het item van één verplichting. */
function verplichtingItem(v, { peildatum, vocabulaire }) {
  const stand = standVan(v, peildatum);
  const { cijfers, eisen } = drempelsVan(v, vocabulaire);
  return {
    sleutel: v.sleutel,
    titel: v.naam,
    soort: v.soort,
    stand: stand.stand,
    stand_label: REGELINGSTANDLABEL[stand.stand],
    stand_waarom: stand.waarom,
    omschrijving: v.korte_omschrijving,
    grondslag: {
      regeling: v.grondslag.regeling,
      afkorting: v.grondslag.afkorting,
      bwb_id: v.grondslag.bwb_id,
      artikel: v.grondslag.artikel,
      toestand: v.grondslag.toestand,
      url: v.grondslag.url,
      leesbare_url: v.grondslag.leesbare_url,
      /* DIT VELD MOET MEE. De leesbare URL is NIET opgehaald; het bewijs is de
         XML-URL. Een product dat alleen de leesbare link toont, suggereert dat
         die link de meting is. */
      leesbare_url_gemeten: v.grondslag.leesbare_url_gemeten === true,
      opgehaald: v.grondslag.opgehaald,
      http_status: v.grondslag.http_status,
      bytes: v.grondslag.bytes,
    },
    aanvullende_bronnen: v.aanvullende_bronnen || [],
    ingangsdatum: v.ingangsdatum,
    ingangsdatum_grondslag: v.ingangsdatum_grondslag,
    einddatum: v.einddatum,
    termijn: v.termijn,
    eerstvolgende_datum: v.eerstvolgende_datum || null,
    eerstvolgende_datum_bron: v.eerstvolgende_datum_bron || null,
    criteria_logica: v.criteria_logica?.waarom || null,
    cijfers,
    eisen,
    varianten: v.varianten || [],
    kostengrens: v.kostengrens || null,
    vrijstelling: v.vrijstelling || null,
    gevolg: v.gevolg_bij_niet_voldoen || null,
    gevolg_niet_gemeten: v.gevolg_niet_gemeten || null,
    benodigde_gegevens: v.benodigde_gegevens || [],
    relevante_oplossingen: v.relevante_oplossingen || [],
    /* DE GATEN STAAN BIJ HET ITEM EN NIET IN EEN BIJLAGE. Het register draagt
       per verplichting een lijst `niet_vastgesteld`, en gemeten op 3 december
       2026 is die bij alle 13 gevuld. Dat is de belangrijkste inhoud van dit
       product: wat er NIET vaststaat. */
    gaten: (v.niet_vastgesteld || []).map((t) => ({ wat: 'Niet vastgesteld', waarom: t })),
  };
}

/* ------------------------------------------------------- de subsidiebedragen */

/** Eén SPRILA-post als getal, of als staffel met zijn banden. */
function subsidieItem(post, groep) {
  const bron = groep.bron;
  const gemeten = groep.gemeten_op;
  const credit = RECHTEN.rvo_subsidies.credit;
  const geldig = `geldig van ${post.geldig_van} tot en met ${post.geldig_tot}`;

  if (Array.isArray(post.staffel) && post.staffel.length) {
    return {
      sleutel: post.sleutel,
      titel: post.omschrijving,
      eenheid: post.eenheid,
      staffelbasis: post.staffelbasis,
      geldig_van: post.geldig_van,
      geldig_tot: post.geldig_tot,
      cijfers: post.staffel.map((b) => cijfer({
        sleutel: `${post.sleutel}_${b.van}_${b.tot ?? 'meer'}`,
        titel: b.tot
          ? `${post.staffelbasis} van ${b.van} tot ${b.tot}`
          : `${post.staffelbasis} van ${b.van} en meer`,
        waarde: b.waarde,
        eenheid: post.eenheid,
        bron,
        bron_url: groep.bron_url,
        gemeten,
        herkomst: HERKOMST.VASTGESTELD_FEIT,
        dekking: geldig,
        credit,
      })),
    };
  }

  return {
    sleutel: post.sleutel,
    titel: post.omschrijving,
    eenheid: post.eenheid,
    geldig_van: post.geldig_van,
    geldig_tot: post.geldig_tot,
    cijfers: [cijfer({
      sleutel: post.sleutel,
      titel: post.omschrijving,
      waarde: post.waarde,
      eenheid: post.eenheid,
      bron,
      bron_url: groep.bron_url,
      gemeten,
      herkomst: HERKOMST.VASTGESTELD_FEIT,
      dekking: geldig,
      credit,
    })],
  };
}

/* ======================================================== HET HELE PRODUCT */

/**
 * @param {{peildatum?: string, verplichtingen?: object, prijzen?: object}} [opties]
 */
function bouwMonitor(opties = {}) {
  const variant = opties.variant === VARIANT.ALLEEN_WETGEVING
    ? VARIANT.ALLEEN_WETGEVING
    : VARIANT.VOLLEDIG;
  const metSubsidies = variant === VARIANT.VOLLEDIG;
  const sleutel = metSubsidies ? SLEUTEL : WETGEVING_SLEUTEL;
  const titel = metSubsidies ? TITEL : WETGEVING_TITEL;
  const bronnen = metSubsidies ? BRONNEN : BRONNEN_ALLEEN_WETGEVING;

  const reg = opties.verplichtingen || laadVerplichtingen();
  const prijzen = metSubsidies ? (opties.prijzen || laadPrijzen()) : { groepen: {}, posten: [] };
  const nu = opties.peildatum || vandaag();
  const poort = poortVoor({ sleutel, bronnen });
  const wetactualiteit = actualiteitVan(reg, nu);

  const vocabulaire = reg.criteriavocabulaire || {};
  const items = (reg.verplichtingen || [])
    .map((v) => verplichtingItem(v, { peildatum: nu, vocabulaire }))
    .sort((a, b) => {
      /* Wat geldt staat voor wat later ingaat; daarna op ingangsdatum, nieuw
         eerst. Een monitor die op naam sorteert, zet 2050 boven vandaag. */
      const orde = [REGELINGSTAND.GELDT_OP_DE_PEILDATUM, REGELINGSTAND.GAAT_LATER_IN,
        REGELINGSTAND.INGANGSDATUM_ONBEKEND];
      const d = orde.indexOf(a.stand) - orde.indexOf(b.stand);
      if (d !== 0) return d;
      return String(b.ingangsdatum || '').localeCompare(String(a.ingangsdatum || ''));
    });

  /* DE SUBSIDIEPOSTEN: ALLEEN GOEDGEKEURD EN ALLEEN PUBLIEK.
     De groep `intern` in hetzelfde register draagt inkoop en marge. Daarom
     wordt hier op GROEP gefilterd en daarna nog een keer op zichtbaarheid:
     twee grendels op een register dat ook interne posten bevat. */
  const groep = prijzen.groepen?.[SUBSIDIEGROEP] || null;
  const posten = (prijzen.posten || []).filter(
    (p) => p.groep === SUBSIDIEGROEP
      && p.status === PRIJSSTATUS.GOEDGEKEURD
      && p.zichtbaarheid === PRIJSZICHTBAARHEID.PUBLIEK,
  );
  const subsidies = groep ? posten.map((p) => subsidieItem(p, groep)) : [];
  const subsidiecijfers = subsidies.flatMap((s) => s.cijfers);

  const geldtNu = items.filter((i) => i.stand === REGELINGSTAND.GELDT_OP_DE_PEILDATUM);
  const gaatIn = items.filter((i) => i.stand === REGELINGSTAND.GAAT_LATER_IN);

  /* ------------------------------------------------------------- de agenda
     Alles met een datum in de toekomst, op één hoop en op datum. Dit is het
     stuk dat een lezer vandaag gebruikt. */
  const agenda = [
    ...gaatIn.map((i) => ({
      datum: i.ingangsdatum,
      wat: `${i.titel} gaat in`,
      bron: `${i.grondslag.regeling}, ${i.grondslag.artikel}`,
      gemeten: i.grondslag.opgehaald,
      waarom: i.ingangsdatum_grondslag,
    })),
    ...items
      .filter((i) => i.eerstvolgende_datum && i.eerstvolgende_datum > nu)
      .map((i) => ({
        datum: i.eerstvolgende_datum,
        wat: `${i.titel}: eerstvolgende uiterste datum`,
        bron: i.eerstvolgende_datum_bron,
        gemeten: i.grondslag.opgehaald,
        waarom: i.termijn,
      })),
    ...(groep
      ? [...new Set(posten.map((p) => p.geldig_tot).filter((d) => d && d > nu))].map((d) => ({
        datum: d,
        wat: 'SPRILA: einde van de gemeten geldigheid van de bedragen',
        bron: groep.bron,
        gemeten: groep.gemeten_op,
        waarom:
          'Dit is de gemeten sluiting voor aanvragen lager dan 25.000 euro. Voor grotere aanvragen '
          + 'is GEEN sluitingsdatum gemeten; het register neemt de enige gemeten datum als '
          + 'bovengrens in plaats van geldigheid te veronderstellen.',
      }))
      : []),
  ].sort((a, b) => String(a.datum).localeCompare(String(b.datum)))
    .map((a) => ({ ...a, dagen: dagenTussen(nu, a.datum) }));

  const perSoort = SOORTEN
    .map((s) => ({ label: s, waarde: items.filter((i) => i.soort === s).length }))
    .filter((p) => p.waarde > 0);

  const kerncijfers = [
    cijfer({
      sleutel: 'verplichtingen',
      titel: 'Verplichtingen in het register',
      waarde: items.length,
      eenheid: 'verplichtingen',
      bron: `Verplichtingenregister ${reg.versie}`,
      gemeten: reg.opgesteld,
      dekking: `${perSoort.length} soorten; elke verplichting draagt een regeling, een artikel en een toestandsdatum`,
      credit: RECHTEN.wetten_overheid.credit,
    }),
    cijfer({
      sleutel: 'geldt_nu',
      titel: 'Verplichtingen die op de peildatum gelden',
      waarde: geldtNu.length,
      eenheid: 'verplichtingen',
      bron: `Verplichtingenregister ${reg.versie}, ingangsdatum per verplichting`,
      gemeten: reg.opgesteld,
      herkomst: HERKOMST.AFGELEID,
      dekking: `peildatum ${nu}`,
      let_op:
        'Dit zegt dat de regeling geldt, niet dat zij een bepaald gebouw of een bepaalde '
        + 'onderneming raakt. Dat laatste hangt af van gegevens die hier niet staan.',
    }),
    cijfer({
      sleutel: 'gaat_later_in',
      titel: 'Verplichtingen die later ingaan',
      waarde: gaatIn.length,
      eenheid: 'verplichtingen',
      bron: `Verplichtingenregister ${reg.versie}, ingangsdatum per verplichting`,
      gemeten: reg.opgesteld,
      herkomst: HERKOMST.AFGELEID,
      dekking: gaatIn.length
        ? gaatIn.map((i) => `${i.titel} op ${i.ingangsdatum}`).join('; ')
        : `geen enkele verplichting heeft een ingangsdatum na ${nu}`,
    }),
    cijfer({
      sleutel: 'met_open_punt',
      titel: 'Verplichtingen met ten minste één open punt',
      waarde: items.filter((i) => i.gaten.length > 0).length,
      eenheid: 'verplichtingen',
      bron: `Verplichtingenregister ${reg.versie}, veld niet_vastgesteld`,
      gemeten: reg.opgesteld,
      herkomst: HERKOMST.AFGELEID,
      dekking: `${items.reduce((s, i) => s + i.gaten.length, 0)} open punten in totaal`,
      let_op:
        'Een open punt is een wettelijke voorwaarde die niet in machineleesbare criteria is omgezet. '
        + 'Zolang er één open staat, is de toepasselijkheid van die verplichting niet rond.',
    }),
    /* GEEN SUBSIDIEPOST IN DE VARIANT DIE ALLEEN WETGEVING DRAAGT, en ook geen
       `ontbreekt()`-regel. Die regel zou zeggen dat het prijsregister de groep
       niet draagt, en dat is niet waar: hij draagt hem wel, deze variant leest
       hem niet. Een reden die niet klopt, is erger dan een ontbrekend veld. */
    ...(!metSubsidies ? [] : [
      groep
        ? cijfer({
          sleutel: 'subsidiebedragen',
          titel: 'Gemeten subsidiebedragen en drempels',
          waarde: subsidiecijfers.length,
          eenheid: 'bedragen',
          bron: groep.bron,
          bron_url: groep.bron_url,
          gemeten: groep.gemeten_op,
          dekking: `${subsidies.length} posten, waarvan ${subsidies.filter((s) => s.cijfers.length > 1).length} `
            + `als staffel; geldig tot en met ${[...new Set(posten.map((p) => p.geldig_tot))].join(', ')}`,
          credit: RECHTEN.rvo_subsidies.credit,
        })
        : ontbreekt({
          sleutel: 'subsidiebedragen',
          titel: 'Gemeten subsidiebedragen en drempels',
          waarom: `het prijsregister draagt geen groep '${SUBSIDIEGROEP}'; er is dus geen gemeten `
            + 'subsidiebedrag om te tonen.',
        }),
    ]),
  ];

  const filters = [
    {
      naam: 'soort',
      titel: 'Op soort verplichting',
      posten: perSoort.map((p) => ({
        waarde: p.label,
        label: p.label,
        aantal: p.waarde,
        sleutels: items.filter((i) => i.soort === p.label).map((i) => i.sleutel),
      })),
    },
    {
      naam: 'stand',
      titel: 'Op stand op de peildatum',
      posten: Object.values(REGELINGSTAND)
        .map((s) => ({
          waarde: s,
          label: REGELINGSTANDLABEL[s],
          aantal: items.filter((i) => i.stand === s).length,
          sleutels: items.filter((i) => i.stand === s).map((i) => i.sleutel),
        }))
        .filter((p) => p.aantal > 0),
    },
  ];

  /* DE VERGELIJKING: welke regeling vraagt welk gegeven. Dit is de tabel die
     een ondernemer laat zien dat vier regelingen om hetzelfde cijfer vragen —
     en dat één meting dus vier vragen tegelijk beantwoordt. */
  const alleGegevens = [...new Set(items.flatMap((i) => i.benodigde_gegevens))].sort();
  const vergelijking = {
    titel: 'Welk gegeven heeft welke verplichting nodig',
    kolommen: items.map((i) => ({ sleutel: i.sleutel, label: i.titel })),
    rijen: alleGegevens.map((g) => ({
      label: g,
      cellen: items.map((i) => (i.benodigde_gegevens.includes(g)
        ? { tekst: 'nodig', titel: `${i.titel} vraagt dit gegeven`, leeg: false }
        : { tekst: '', titel: `${i.titel} vraagt dit gegeven niet`, leeg: true })),
    })),
    lege_cel_betekent:
      'Een lege cel betekent dat die verplichting dit gegeven niet in haar criteria noemt. Dat is '
      + 'een uitspraak over het register, niet over de regeling: wat wij niet in machineleesbare '
      + 'criteria hebben omgezet, staat per verplichting in haar open punten.',
    landelijk_niet_in_de_tabel: null,
  };

  return {
    sleutel,
    titel,
    ondertitel: metSubsidies
      ? 'Wat een regeling eist, met het artikel en de toestandsdatum erbij — en welke subsidiebedragen '
        + 'er op de meetdatum gepubliceerd stonden.'
      : 'Wat een wettelijke verplichting eist, met de regeling, het artikel en de toestandsdatum van '
        + 'de versie die wij hebben gelezen. Zonder subsidiebedragen, en daarom met een andere '
        + 'rechtspositie dan de gecombineerde monitor.',
    peildatum: nu,
    uitgifte: poort,
    actualiteit: {
      register_versie: reg.versie,
      opgesteld: reg.opgesteld,
      /* DE HOUDBAARHEIDSGRENS, UIT ÉÉN PLEK. §20 regel 653 eist
         actualiteitscontrole; dit product noemde wel de meetdatum maar woog
         hem nergens. `actualiteitVan()` in rapport/wetgeving.mjs doet dat, en
         dezelfde functie voedt het klantblad — twee lezers met één grens. */
      stand: wetactualiteit.stand,
      stand_label: wetactualiteit.label,
      dagen_oud: wetactualiteit.dagen_oud,
      grens_waarschuwing_dagen: wetactualiteit.grenzen.waarschuwing_dagen,
      grens_verlopen_dagen: wetactualiteit.grenzen.verlopen_dagen,
      grens_grond: wetactualiteit.grenzen.grond,
      subsidie_gemeten_op: groep?.gemeten_op || null,
      subsidie_peildatum_bron: groep?.peildatum_bron || null,
      subsidie_geldig_tot: [...new Set(posten.map((p) => p.geldig_tot))],
      waarom:
        `De wetteksten zijn opgehaald op ${reg.opgesteld} bij de KOOP-repository; per verplichting `
        + 'staat de toestandsdatum erbij, en elke toestand die als grondslag dient loopt door tot '
        + `9999-12-31. ${wetactualiteit.label}: ${wetactualiteit.waarom} `
        + `De subsidiebedragen zijn gemeten op ${groep?.gemeten_op || 'onbekend'} en `
        + `gelden volgens de bron tot en met ${[...new Set(posten.map((p) => p.geldig_tot))].join(', ') || 'onbekend'}. `
        + 'Twee verschillende meetmomenten, dus twee data in dit product.',
    },
    kerncijfers,
    grafieken: [
      {
        sleutel: 'per_soort',
        titel: 'Verplichtingen per soort',
        eenheid: 'verplichtingen',
        bron: `Verplichtingenregister ${reg.versie}`,
        gemeten: reg.opgesteld,
        posten: perSoort,
        waarom_leeg: null,
      },
      {
        sleutel: 'open_punten',
        titel: 'Open punten per verplichting',
        eenheid: 'open punten',
        bron: `Verplichtingenregister ${reg.versie}, veld niet_vastgesteld`,
        gemeten: reg.opgesteld,
        posten: items.map((i) => ({ label: i.titel, waarde: i.gaten.length }))
          .sort((a, b) => b.waarde - a.waarde),
        waarom_leeg: null,
        let_op:
          'Hoe meer open punten, hoe minder er over de toepasselijkheid vaststaat. Een lage balk is '
          + 'geen keurmerk: hij zegt alleen dat wij minder voorwaarden hebben moeten laten liggen.',
      },
    ],
    filters,
    vergelijking,
    agenda,
    items,
    subsidies,
    gaten: [
      ...items.flatMap((i) => i.gaten.map((g) => ({ wat: `${i.titel}: ${g.wat}`, waarom: g.waarom }))),
      {
        wat: 'De leesbare wetsartikel-URL is niet opgehaald',
        waarom:
          'wetten.overheid.nl antwoordde met HTTP 200 en een browsercontrole in plaats van wettekst. '
          + 'De deeplink staat er voor de lezer; het bewijs is de XML bij de KOOP-repository. Per '
          + 'verplichting staat `leesbare_url_gemeten: false`.',
      },
      ...(groep
        ? [{
          wat: 'De ingangsdatum van de subsidieregeling is niet vastgesteld',
          waarom:
            'het prijsregister zegt dat met zoveel woorden: geldig_van is onze meetdatum en niet de '
            + 'ingangsdatum van de regeling, want de regelingstekst in de Staatscourant is niet '
            + 'gelezen. Daarom claimen wij deze bedragen niet voor een eerdere datum.',
        }]
        : []),
      ...(metSubsidies ? [] : [{
        wat: 'Dit product draagt geen subsidiebedrag',
        waarom:
          'met opzet. De subsidiebedragen komen van een bron die in RECHTEN op publiek: false staat, '
          + `en één zo'n bron sluit een heel product. Zij staan in de gecombineerde monitor `
          + `'${SLEUTEL}', die daarom intern blijft. Dit product draagt uitsluitend wetgeving en mag `
          + 'volgens de eigen rechtenmeting openbaar — wat niet hetzelfde is als gepubliceerd.',
      }]),
    ],
    methodologie: [
      'Elke verplichting draagt haar grondslag: de regeling, het BWB-id, het artikelnummer en de '
      + 'toestandsdatum van de versie die wij hebben gelezen. Zonder toestandsdatum is een '
      + 'artikelverwijzing niet terug te vinden.',
      'De teksten komen van de officiële bronhouder: de FRBR-repository van KOOP, gevonden via de '
      + 'BWB-zoekdienst. Die zoekdienst koppelt in elk record de toestand-URI van wetten.overheid.nl '
      + 'aan precies dat XML-bestand; dat is de hele reden dat deze weg mag.',
      'Waar RVO als uitvoerder een datum of een drempel publiceert die de wettekst niet noemt, staat '
      + 'RVO erbij als tweede bron, met de datum waarop RVO zelf zegt de pagina te hebben '
      + 'gecontroleerd.',
      'De drempels in dit product zijn getallen uit de regelingstekst. De criteria die geen getal '
      + 'zijn — een gebruiksdoel, een monumentstatus, een gebeurtenis — staan als eis met dezelfde '
      + 'bronregel, maar niet als cijfer.',
      'Dit product beoordeelt geen enkel adres en geen enkele onderneming. Het legt vast wat een '
      + 'regeling eist en welke gegevens nodig zijn om de vraag te kunnen stellen.',
      GEEN_PRODUCTBELOFTE,
    ],
    bronmeting: {
      verplichtingen: reg.meting || null,
      subsidie: groep
        ? {
          bron: groep.bron,
          bron_url: groep.bron_url,
          gemeten_op: groep.gemeten_op,
          peildatum_bron: groep.peildatum_bron,
          meting: groep.meting,
          toelichting: groep.toelichting,
          voorbehoud: groep.voorbehoud,
        }
        : null,
    },
    weigering: weigerComplianceClaim('Levert een oplossing van Vibe Energy naleving op?'),
    voorbehoud: [
      'Dit is geen juridisch advies en geen beoordeling van naleving. Hieronder staat wat een '
      + 'officiële regeling eist, met het artikel en de datum van de versie die wij hebben gelezen. '
      + 'Of een eis een onderneming raakt en of eraan is tegemoetgekomen, beoordeelt het bevoegd '
      + 'gezag.',
      ...(metSubsidies ? [
        'Een subsidiebedrag is geen toekenning. Het bedrag is gemeten op de datum die erbij staat; '
        + 'budget, sluitingsdatum en voorwaarden kunnen daarna veranderd zijn.',
      ] : []),
      'Een datum in de toekomst is geen geldend recht. Wat later ingaat, staat hier als zodanig.',
      /* ALLEEN BIJ EEN WERKELIJK OUDE METING, en niet altijd: een voorbehoud
         dat er bij elke uitgifte staat, wordt niet meer gelezen. */
      ...(wetactualiteit.stand === ACTUALITEIT.ACTUEEL ? [] : [
        `${wetactualiteit.label}. ${wetactualiteit.waarom}`,
      ]),
      GEEN_PRODUCTBELOFTE,
    ],
    cta: {
      kop: 'Wat Vibe Energy hiermee doet',
      tekst:
        'Vibe Energy zoekt per locatie uit welke gegevens er nog nodig zijn voordat de vraag "raakt '
        + 'deze eis mij" te beantwoorden is, en wat een maatregel technisch en financieel betekent.',
      /* DE HANDELING. subsidies.html is de pagina die de regelingen op de
         website draagt; de aanvraagreis is de route waar de vraag binnenkomt.
         Geen van beide labels zegt dat een maatregel aan een eis tegemoetkomt
         — dat oordeel is aan het bevoegd gezag en poort Q4 vuurt erop. */
      handelingen: [
        metSubsidies
          ? {
            pad: '/subsidies.html',
            label: 'De regelingen op de website',
            waarom: 'per regeling wat zij vraagt en voor wie zij bedoeld is',
            conversie: false,
          }
          : {
            /* EEN ANDERE CONTEXTROUTE DAN DE GECOMBINEERDE MONITOR, en dat is
               geen smaak: poort Q9 eist dat de contextroute per product
               verschilt, anders is 'contextspecifiek' een woord zonder
               gevolg. Dit product gaat over verplichtingen aan panden. */
            pad: '/verduurzaming-bedrijfspanden.html',
            label: 'Verduurzaming van bedrijfspanden op de website',
            waarom: 'wat de eisen aan een bedrijfspand in de praktijk betekenen',
            conversie: false,
          },
        {
          pad: '/aanvraag/index.html',
          label: 'Laten uitzoeken welke eisen dit pand raken',
          waarom: 'de aanvraagreis van Vibe Energy; de uitkomst van een beoordeling door het bevoegd gezag is niet van ons',
          conversie: true,
        },
      ],
      waarmaakbaar_omdat:
        'Die belofte rust op het verplichtingenregister en op de rekenkern van deze repository. Er '
        + 'wordt geen uitkomst van een beoordeling door het bevoegd gezag beloofd — die is niet van '
        + 'ons.',
    },
    seo: {
      titel: metSubsidies
        ? `${TITEL} — ${items.length} verplichtingen en ${subsidiecijfers.length} gemeten bedragen`
        : `${WETGEVING_TITEL} — ${items.length} wettelijke verplichtingen met hun grondslag`,
      omschrijving: metSubsidies
        ? 'Per wettelijke verplichting: de regeling, het artikel, de toestandsdatum, de drempels en de '
          + `gegevens die nodig zijn. Plus de subsidiebedragen die op ${groep?.gemeten_op || 'de meetdatum'} `
          + 'bij de bron stonden.'
        : 'Per wettelijke verplichting: de regeling, het artikel, de toestandsdatum, de drempels en de '
          + 'gegevens die nodig zijn om de vraag "raakt deze eis mij" te kunnen stellen. Zonder '
          + 'subsidiebedragen.',
      /* DE ROBOTSREGEL BLIJFT OOK HIER OP NOINDEX. Dat dit product openbaar MAG
         volgens de rechtenmeting, is niet hetzelfde als dat het gepubliceerd
         IS. Het publicatiebesluit is voorbehouden en staat niet in deze code. */
      robots: 'noindex, nofollow, noarchive',
      taal: 'nl',
    },
  };
}

/** De gecombineerde monitor: wetgeving én de gemeten subsidiebedragen. */
export function maakProduct(opties = {}) {
  return bouwMonitor({ ...opties, variant: VARIANT.VOLLEDIG });
}

/**
 * De monitor met ALLEEN wetgeving — de variant die volgens de eigen
 * rechtenmeting openbaar mag. Zie de kop bij `VARIANT` voor het waarom.
 */
export function maakWetgevingsproduct(opties = {}) {
  return bouwMonitor({ ...opties, variant: VARIANT.ALLEEN_WETGEVING });
}
