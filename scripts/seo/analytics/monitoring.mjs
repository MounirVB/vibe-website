#!/usr/bin/env node
/* ============================================================================
   DE COMMERCIËLE MONITORING VAN §28 — ZEVENTIEN METINGEN, GEEN ENKELE GEVULD
   ----------------------------------------------------------------------------
     node scripts/seo/analytics/monitoring.mjs [--opslag <pad>] [--json]

     --opslag <pad>   de rapportopslag (standaard RAPPORT_OPSLAG)
     --gsc <pad>      een GSC-meting (standaard data/seo/analytics/gsc-meting.json)
     --json           de volledige uitkomst als JSON

   §28 noemt zeventien metingen en zet er twee eisen bij:

     "Maak de volledige commerciële attributie reproduceerbaar."
     "Verzin geen verkeersgegevens of conversieresultaten."

   DIE TWEEDE EIS BEPAALT DE HELE VORM VAN DIT BESTAND. Een monitoringlaag die
   een plausibel getal invult waar geen meting is, is erger dan een lege kolom:
   een nul in een trechter leest als 'dit werkt niet' en een nul in een
   omzetkolom leest als 'er is niets verkocht'. Daarom draagt elke meting hier
   OF een getal met een bron, OF het woord ONTBREEKT met een reden. Een derde
   vorm bestaat niet, en `keurMonitoring()` wordt rood zodra zij toch opduikt.

   HET WOORD ONTBREEKT IS GELEEND EN NIET BEDACHT. `verzinselpoort.mjs` draagt
   het al, met de meting waar het op rust: een pagina die niet in een
   GSC-export staat, heeft geen nul vertoningen. Dezelfde regel, hetzelfde
   woord, één poortdoctrine.

   ER WORDT NIETS OPNIEUW OPGEHAALD. De verkeerskant komt uit de vastgelegde
   GSC-meting (`gsc-api.mjs --meet --schrijf`), de trechter uit de rapportopslag
   via `meetKeten()`. Dit bestand doet geen enkel netwerkverzoek — dat is wat
   'reproduceerbaar' betekent: dezelfde twee invoeren geven dezelfde zeventien
   uitkomsten, zonder dat er iets buiten verandert.

   WAT DIT BESTAND NIET DOET: het bouwt geen tweede trechter. `meetKeten()`
   leest de opslag, `voegSamen()` koppelt verkeer aan pagina's, en deze laag
   TELT die uitkomsten op naar de zeventien namen van §28. Een eigen lezer over
   dezelfde opslag zou de parallelle component zijn die §1 verbiedt.
   ========================================================================== */
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

import { meetKeten, PROJECTWORTEL } from './keten.mjs';
import { ONTBREEKT } from './verzinselpoort.mjs';
import { leesMeting } from './gsc-api.mjs';
import { standVanGa4, DE_ENE_HANDELING } from './ga4.mjs';
import { GESPREK } from '../../../api/rapport/niveaus.js';
import { STATUS } from '../../../api/rapport/opslag.js';

export { ONTBREEKT, PROJECTWORTEL };

/* ============================================================================
   DE BRONNEN — VIER, EN ELKE METING NOEMT DE ZIJNE
   ========================================================================== */
export const BRON = Object.freeze({
  GSC: 'SEARCH_CONSOLE_API',
  GA4: 'GA4_DATA_API',
  OPSLAG: 'RAPPORTOPSLAG',
  GEEN: 'GEEN_BRON_IN_DIT_PLATFORM',
});

/* ============================================================================
   WANNEER IS EEN GESPREK 'GEKWALIFICEERD', EN WAAROM NIET OP DE CRM-LADDER
   ----------------------------------------------------------------------------
   Er zijn in dit platform TWEE registers die 'gekwalificeerd' kunnen zeggen:

     1. de gesprekstoestand van het dossier (`GESPREK` in api/rapport/niveaus.js)
     2. de achtfasenladder van de lead (`LEADSTATUS` in scripts/rapport/contracten.mjs,
        met fase 6 letterlijk GEKWALIFICEERDE_LEAD)

   DEZE LAAG MEET OP DE EERSTE, en dat is een keuze met een grond. De tweede
   ladder leeft in het CRM en beweegt alleen wanneer de opvolgingsmotor met een
   werkende adapter heeft gedraaid; `api/rapport/opvolging.js` draagt in zijn
   kop de gemeten bevinding dat een lead in de productieweg op fase 0 kon
   blijven staan. Een telling op fase 6 zou dan nul geven, en die nul zou als
   'geen gekwalificeerde leads' worden gelezen terwijl zij 'de ladder heeft niet
   bewogen' betekent. Dat is precies het soort nul dat §28 verbiedt.

   DE DREMPEL IS GEGEVENS_ONTVANGEN EN NIET UITGENODIGD_VOOR_GEGEVENS. Een
   uitnodiging is iets wat WIJ doen; aangeleverde gegevens zijn iets wat de
   KLANT doet. Kwalificatie die al afgaat op onze eigen handeling, meet de
   verkoper en niet de markt.
   ========================================================================== */
export const GEKWALIFICEERD_VANAF = Object.freeze([
  GESPREK.GEGEVENS_ONTVANGEN,
  GESPREK.ANALYSE_GEREED,
  GESPREK.BUSINESSCASE_GEREED,
  GESPREK.OFFERTE_IN_VOORBEREIDING,
  GESPREK.GEWONNEN,
  GESPREK.VERLOREN,
]);

export const GEKWALIFICEERD_WAAROM =
  'de drempel is GEGEVENS_ONTVANGEN: dan heeft de KLANT gegevens aangeleverd. '
  + 'UITGENODIGD_VOOR_GEGEVENS is onze eigen handeling en meet de verkoper, niet de markt. '
  + 'AFGEROND en AFGEWEZEN staan er niet in: een dichtgezet of afgewezen gesprek is geen '
  + 'kwalificatie, en een dossier dat via AFGEWEZEN is weggegaan heeft nooit gegevens geleverd.';

/* ============================================================================
   DE ZEVENTIEN METINGEN, IN DE VOLGORDE VAN §28
   ----------------------------------------------------------------------------
   De volgorde is die van de opdracht en niet een logische hergroepering: wie
   de lijst naast §28 legt, moet hem regel voor regel kunnen aflopen. Elke
   regel draagt:

     bron      waar het getal vandaan komt, of waarom er geen bron is
     hoe       de exacte berekening, in woorden die in de code terug te vinden
               zijn — dat is wat 'reproduceerbaar' praktisch betekent
     soort     VERKEER of TRECHTER of GELD; het bepaalt of een nul een meting
               kan zijn (zie de poortdoctrine in verzinselpoort.mjs)
   ========================================================================== */
export const METINGEN = Object.freeze([
  {
    nr: 1, sleutel: 'organische_impressies', naam: 'Organische impressies',
    soort: 'VERKEER', bron: BRON.GSC,
    hoe: 'het gezaghebbende propertytotaal van de Search Console-API (vraag zonder dimensies, '
      + 'aggregatie byProperty) over de gemeten periode. Search Console rapporteert uitsluitend '
      + 'verkeer uit Google Zoeken, dus is dit per constructie organisch.',
  },
  {
    nr: 2, sleutel: 'organische_bezoekers', naam: 'Organische bezoekers',
    soort: 'VERKEER', bron: BRON.GA4,
    hoe: 'GA4, maat sessions of totalUsers met de kanaalgroep organisch. GEEN klikken uit Search '
      + 'Console: een klik is geen bezoeker — dezelfde bezoeker kan twee keer klikken, en een klik '
      + 'die niet aankomt is geen bezoek. Die twee gelijkstellen is de makkelijkste manier om een '
      + 'bezoekerscijfer te verzinnen dat er geloofwaardig uitziet.',
  },
  {
    nr: 3, sleutel: 'non_branded_zoekverkeer', naam: 'Non-branded zoekverkeer',
    soort: 'VERKEER', bron: BRON.GSC,
    hoe: 'de som van de vertoningen over de zoekvragen die GEEN merkvorm dragen '
      + '(MERKVORMEN in gsc-api.mjs). Altijd een ONDERGRENS: Search Console laat zeldzame '
      + 'zoekvragen uit de lijst weg.',
  },
  {
    nr: 4, sleutel: 'cta_klikken', naam: 'CTA-klikken',
    soort: 'VERKEER', bron: BRON.GA4,
    hoe: 'een gebeurtenis per aangeklikte call-to-action. Er is in deze repository geen '
      + 'gebeurtenissenlaag die dat vastlegt en geen eindpunt dat zulke klikken ontvangt; GA4 kan het '
      + 'als key event leveren zodra de Data API aan staat.',
  },
  {
    nr: 5, sleutel: 'gestarte_rapportageaanvragen', naam: 'Gestarte rapportageaanvragen',
    soort: 'TRECHTER', bron: BRON.OPSLAG,
    hoe: 'elke aanvraag die als record is aangemaakt, ongeacht uitkomst. ONDERGRENS voor de vraag '
      + 'van §28: een bezoeker die het formulier opent en wegklikt laat geen record achter, dus '
      + '"gestart" in de zin van "begonnen met invullen" is hiermee niet gemeten.',
  },
  {
    nr: 6, sleutel: 'afgeronde_aanvragen', naam: 'Afgeronde aanvragen',
    soort: 'TRECHTER', bron: BRON.OPSLAG,
    hoe: `elke aanvraag met een eindtoestand: status ongelijk aan ${STATUS.IN_BEHANDELING}. `
      + 'Een mislukte generatie hoort hier WEL bij: de aanvraag is afgerond, de rapportage niet.',
  },
  {
    nr: 7, sleutel: 'succesvolle_rapportagegeneratie', naam: 'Succesvolle rapportagegeneratie',
    soort: 'TRECHTER', bron: BRON.OPSLAG,
    hoe: `aanvragen met status ${STATUS.GEREED}. ${STATUS.ONVOLDOENDE_DATA} telt NIET mee: dat is `
      + 'een eerlijk antwoord aan de klant en geen opgemaakte rapportage.',
  },
  {
    nr: 8, sleutel: 'rapportageverstrekking', naam: 'Rapportageverstrekking',
    soort: 'TRECHTER', bron: BRON.OPSLAG,
    hoe: 'aanvragen waarvan het veld `geleverd` is gezet. api/rapport/index.js zet dat veld alleen '
      + 'wanneer de mail WERKELIJK is uitgegaan; het is dus levering en niet generatie.',
  },
  {
    nr: 9, sleutel: 'crm_leads', naam: 'CRM-leads',
    soort: 'TRECHTER', bron: BRON.OPSLAG,
    hoe: 'aanvragen waarvan `crm.ok` waar is, UITGESPLITST per adapter. De uitsplitsing is geen '
      + 'sieraad: adapter `test` betekent dat er geen echt CRM is geraakt, en een totaal dat dat '
      + 'verzwijgt leest als een pijplijn die niet bestaat.',
  },
  {
    nr: 10, sleutel: 'gekwalificeerde_leads', naam: 'Gekwalificeerde leads',
    soort: 'TRECHTER', bron: BRON.OPSLAG,
    hoe: `dossiers waarvan de gesprekstoestand ${GESPREK.GEGEVENS_ONTVANGEN} of verder is. `
      + GEKWALIFICEERD_WAAROM,
  },
  {
    nr: 11, sleutel: 'adviesgesprekken', naam: 'Adviesgesprekken',
    soort: 'TRECHTER', bron: BRON.GEEN,
    hoe: 'een gevoerd gesprek of een geboekte afspraak. Dit platform legt geen afspraak vast: '
      + 'GEMETEN op 5 december 2026 geeft `grep -rl calendly api/` nul bestanden, en er is geen '
      + 'afsprakenroute en geen webhook die een boeking binnenhaalt. De gesprekstoestanden van het '
      + 'dossier meten iets anders — een uitnodiging is geen gesprek.',
  },
  {
    nr: 12, sleutel: 'niveau_2_analyses', naam: 'Niveau 2 analyses',
    soort: 'TRECHTER', bron: BRON.OPSLAG,
    hoe: 'dossiers waarvan het GEREKENDE niveau 2 is (stand() in scripts/rapport/niveaus.mjs). '
      + 'Het veld dossier.niveau wordt niet gebruikt: dat wordt nergens bijgewerkt.',
  },
  {
    nr: 13, sleutel: 'businesscases', naam: 'Businesscases',
    soort: 'TRECHTER', bron: BRON.OPSLAG,
    hoe: 'dossiers met een vastgelegde businesscase (meta.dossier.businesscase), schakel 5 van de '
      + 'attributieketen.',
  },
  {
    nr: 14, sleutel: 'offertes', naam: 'Offertes',
    soort: 'TRECHTER', bron: BRON.OPSLAG,
    hoe: 'dossiers met een gebouwde offerte-overdracht (meta.dossier.offerte_overdracht), schakel '
      + '6. NIET het aantal gesprekken op OFFERTE_IN_VOORBEREIDING: dat zegt dat iemand het gesprek '
      + 'heeft verzet, niet dat er een offerte is.',
  },
  {
    nr: 15, sleutel: 'gewonnen_opdrachten', naam: 'Gewonnen opdrachten',
    soort: 'TRECHTER', bron: BRON.OPSLAG,
    hoe: `dossiers met gesprekstoestand ${GESPREK.GEWONNEN}. NIET ${GESPREK.AFGEROND}: een gesprek `
      + 'dat netjes is dichtgezet zonder verkoop is óók afgerond.',
  },
  {
    nr: 16, sleutel: 'omzet', naam: 'Omzet',
    soort: 'GELD', bron: BRON.OPSLAG,
    hoe: 'de som van opdrachtwaarde_excl over de gewonnen dossiers. ONTBREEKT zodra geen enkel '
      + 'gewonnen dossier een vastgelegd bedrag draagt — een nul in een omzetkolom leest als '
      + '"niets verkocht" en niet als "geen bedrag vastgelegd".',
  },
  {
    nr: 17, sleutel: 'brutomarge', naam: 'Brutomarge',
    soort: 'GELD', bron: BRON.GEEN,
    hoe: 'omzet minus inkoopwaarde. GEMETEN op 5 december 2026: er is in dit platform geen '
      + 'inkoopprijs of kostprijs per gewonnen opdracht. data/prijzen/prijsstaffels.json draagt '
      + 'verkoopprijzen; het woord kostprijs komt in de financiële laag alleen voor in een '
      + 'toelichting die zegt dat er geen kostprijs aan hangt. Zonder inkoopwaarde is elke marge '
      + 'een aanname, en een aangenomen marge is de duurste van alle verzinsels.',
  },
]);

/* ============================================================================
   ÉÉN METING ALS RIJ — EN DE TWEE VORMEN WAARIN ZIJ MAG BESTAAN
   ========================================================================== */
function gemeten(def, waarde, bron, extra = {}) {
  return {
    ...def, waarde, stand: 'GEMETEN', bron_bewijs: bron, waarom_ontbreekt: null, ...extra,
  };
}

function ontbreekt(def, waarom, extra = {}) {
  return {
    ...def, waarde: ONTBREEKT, stand: 'NIET GEMETEN', bron_bewijs: null, waarom_ontbreekt: waarom, ...extra,
  };
}

/* ============================================================================
   DE METING
   ----------------------------------------------------------------------------
   @param {object} opties
   @param {string|null} opties.opslag      de rapportopslag, of null
   @param {object|null} opties.gsc         een vastgelegde GSC-meting, of null
   @param {boolean} [opties.leesGsc]       de vastgelegde meting zelf inlezen
   ========================================================================== */
export async function meetMonitoring({
  opslag = null, gsc = null, gscPad = null, nu = Date.now(), ga4Pad = null,
} = {}) {
  /* ------------------------------------------------------------ DE VERKEERSKANT */
  let gscMeting = gsc;
  let gscBewijs = null;
  let gscWaarom = null;
  if (!gscMeting) {
    const g = leesMeting(gscPad ? { map: gscPad } : {});
    if (g.ok) { gscMeting = g.meting; gscBewijs = g.pad; } else gscWaarom = g.waarom;
  } else {
    gscBewijs = 'meegegeven meting';
  }
  /* EEN METING DIE NIET GELUKT IS, IS GEEN METING. `gelukt: false` betekent dat
     de API heeft geweigerd; dan staan er geen getallen in en mag er ook niets
     uit worden gelezen. Drietallig: true, false, of null voor niet gemeten. */
  if (gscMeting && gscMeting.gelukt !== true) {
    gscWaarom = `de vastgelegde GSC-meting is niet gelukt (${gscMeting.waarom ?? 'zonder reden'})`;
    gscMeting = null;
  }

  const ga4 = standVanGa4(ga4Pad ? { pad: ga4Pad } : {});
  const ga4Waarom = ga4.stand === true
    ? null
    : (ga4.stand === false
      ? 'de GA4 Data API is niet beschikbaar: de sleutel levert een token (HTTP '
        + `${ga4.token_status}) en de API weigert met HTTP ${ga4.accountsummaries_status}. Dat is `
        + `één schakelaar in een bestaand Vibe-account: ${DE_ENE_HANDELING.link_uit_de_foutmelding}`
      : `de GA4-stand is niet gemeten: ${ga4.waarom}`);

  /* ------------------------------------------------------------ DE TRECHTERKANT */
  let keten = null;
  let ketenWaarom = null;
  if (opslag) {
    try {
      keten = await meetKeten({ wortel: resolve(opslag), nu });
    } catch (e) {
      ketenWaarom = `de rapportopslag op ${opslag} is niet te lezen: ${e.message}`;
    }
  } else {
    ketenWaarom =
      'er is geen rapportopslag meegegeven. Zonder opslag is er geen aanvraag, geen lead en geen '
      + 'dossier om te tellen — en dan is de hele trechter NIET GEMETEN en niet nul. Geef '
      + '--opslag <pad> mee of zet RAPPORT_OPSLAG.';
  }
  const r = keten?.rapportages ?? null;

  /* Een trechtertelling MAG nul zijn: de opslag is volledig voor zichzelf. Maar
     alleen als er een opslag IS — zonder opslag is elke telling ONTBREEKT. */
  const tel = (def, filter, hoe) => (r
    ? gemeten(def, r.filter(filter).length, { opslag: keten.opslag_wortel, gerekend_met: hoe })
    : ontbreekt(def, ketenWaarom));

  const rijen = [];
  const def = (sleutel) => METINGEN.find((m) => m.sleutel === sleutel);

  /* 1 — organische impressies */
  rijen.push(gscMeting?.totaal
    ? gemeten(def('organische_impressies'), gscMeting.totaal.vertoningen, {
      bestand: gscBewijs, periode: gscMeting.periode, aggregatie: gscMeting.totaal.aggregatie,
      property: gscMeting.property,
    })
    : ontbreekt(def('organische_impressies'),
      gscWaarom ?? 'de vastgelegde GSC-meting draagt geen propertytotaal'));

  /* 2 — organische bezoekers. NOOIT uit klikken afgeleid. */
  rijen.push(ontbreekt(def('organische_bezoekers'), ga4Waarom ?? 'de GA4-kant is niet gemeten', {
    /* HET DICHTSTBIJZIJNDE GEMETEN FEIT, en uitdrukkelijk NIET de gevraagde
       meting. Het staat erbij omdat de lezer anders zelf gaat rekenen met het
       enige getal dat hij wel ziet. */
    naastgelegen_meting: gscMeting?.totaal
      ? {
        wat: 'organische KLIKKEN uit Search Console',
        waarde: gscMeting.totaal.klikken,
        waarom_niet_hetzelfde:
          'een klik is geen bezoeker. Dit getal staat hier als naastgelegen feit en mag niet in de '
          + 'kolom "organische bezoekers" worden overgenomen.',
      }
      : null,
  }));

  /* 3 — non-branded zoekverkeer */
  const nb = gscMeting?.zoekvragen?.per_merk?.NON_BRANDED ?? null;
  rijen.push(nb
    ? gemeten(def('non_branded_zoekverkeer'), nb.vertoningen, {
      bestand: gscBewijs, periode: gscMeting.periode, zoekvragen: nb.zoekvragen,
    }, {
      ondergrens: true,
      waarom_ondergrens: gscMeting.zoekvragen.waarom_ondergrens,
      klikken: nb.klikken,
      branded: gscMeting.zoekvragen.per_merk.BRANDED,
      onbekend: gscMeting.zoekvragen.per_merk.ONBEKEND,
    })
    : ontbreekt(def('non_branded_zoekverkeer'),
      gscWaarom ?? 'de vastgelegde GSC-meting draagt geen zoekvraagsplitsing'));

  /* 4 — CTA-klikken */
  rijen.push(ontbreekt(def('cta_klikken'),
    'er is geen gebeurtenissenlaag in dit platform die een CTA-klik vastlegt, en de GA4-kant die '
    + `het als key event zou leveren is niet beschikbaar: ${ga4Waarom ?? 'niet gemeten'}`));

  /* 5 t/m 10 — de trechter uit de opslag */
  rijen.push(r
    ? gemeten(def('gestarte_rapportageaanvragen'), r.length,
      { opslag: keten.opslag_wortel, gerekend_met: 'elk meta-record in de opslag' },
      {
        ondergrens: true,
        waarom_ondergrens:
          'een bezoeker die het formulier opent en wegklikt laat geen record achter; deze telling '
          + 'begint bij de eerste aanvraag die de server heeft aangenomen.',
      })
    : ontbreekt(def('gestarte_rapportageaanvragen'), ketenWaarom));

  rijen.push(tel(def('afgeronde_aanvragen'),
    (x) => x.status !== STATUS.IN_BEHANDELING, `status !== ${STATUS.IN_BEHANDELING}`));

  rijen.push(tel(def('succesvolle_rapportagegeneratie'),
    (x) => x.status === STATUS.GEREED, `status === ${STATUS.GEREED}`));

  rijen.push(tel(def('rapportageverstrekking'),
    (x) => Boolean(x.geleverd), 'het veld geleverd is gezet'));

  /* 9 — CRM-leads, met de adapteruitsplitsing die de telling eerlijk houdt. */
  if (r) {
    const metCrm = r.filter((x) => x.crm?.ok === true);
    const perAdapter = {};
    for (const x of metCrm) {
      const a = x.crm.adapter ?? 'ZONDER_ADAPTERNAAM';
      perAdapter[a] = (perAdapter[a] ?? 0) + 1;
    }
    const zonderVeld = r.filter((x) => x.crm === null).length;
    rijen.push(gemeten(def('crm_leads'), metCrm.length, {
      opslag: keten.opslag_wortel, gerekend_met: 'crm.ok === true',
    }, {
      per_adapter: perAdapter,
      /* GEEN ENKELE ECHTE CRM-LEAD, en dat moet in de uitkomst staan en niet in
         een voetnoot: een telling die alleen uit de testadapter komt, is geen
         commerciële pijplijn. */
      echte_crm_leads: perAdapter.live ?? 0,
      zonder_crm_veld: zonderVeld,
      waarom_uitgesplitst:
        'adapter `test` betekent dat er geen echt CRM is geraakt. Het totaal zonder deze '
        + 'uitsplitsing leest als een pijplijn die niet bestaat.',
    }));
  } else rijen.push(ontbreekt(def('crm_leads'), ketenWaarom));

  rijen.push(r
    ? gemeten(def('gekwalificeerde_leads'),
      r.filter((x) => GEKWALIFICEERD_VANAF.includes(x.gesprek)).length,
      { opslag: keten.opslag_wortel, gerekend_met: `gesprek in [${GEKWALIFICEERD_VANAF.join(', ')}]` },
      { drempel: GESPREK.GEGEVENS_ONTVANGEN, waarom_deze_drempel: GEKWALIFICEERD_WAAROM })
    : ontbreekt(def('gekwalificeerde_leads'), ketenWaarom));

  /* 11 — adviesgesprekken: geen bron in dit platform */
  rijen.push(ontbreekt(def('adviesgesprekken'),
    'er is geen afsprakenregister in dit platform. GEMETEN: `grep -rl calendly api/` geeft nul '
    + 'bestanden, dus een boeking in een extern agendasysteem landt hier niet. Een gesprek telt '
    + 'pas als er een record van is; de gesprekstoestanden van het dossier meten iets anders.',
    {
      naastgelegen_meting: r
        ? {
          wat: `dossiers die zijn UITGENODIGD voor gegevens (${GESPREK.UITGENODIGD_VOOR_GEGEVENS} of verder)`,
          waarde: r.filter((x) => x.gesprek !== GESPREK.RAPPORTAGE_VERSTREKT
            && x.gesprek !== GESPREK.AFGEWEZEN).length,
          waarom_niet_hetzelfde:
            'een uitnodiging is geen gevoerd gesprek. Dit getal staat hier als naastgelegen feit '
            + 'en mag niet in de kolom "adviesgesprekken" worden overgenomen.',
        }
        : null,
      wat_er_nodig_is:
        'één record per afspraak met een datum en een dossierverwijzing. Dat kan een eigen '
        + 'afsprakenroute zijn of een webhook van het agendasysteem; zonder een van die twee is '
        + 'deze meting niet te doen zonder haar te verzinnen.',
    }));

  /* 12 t/m 15 */
  rijen.push(tel(def('niveau_2_analyses'), (x) => x.niveau === 2, 'het gerekende niveau is 2'));
  rijen.push(tel(def('businesscases'), (x) => x.heeft_businesscase, 'meta.dossier.businesscase is gezet'));
  rijen.push(tel(def('offertes'), (x) => Boolean(x.offerte_overdracht), 'meta.dossier.offerte_overdracht is gezet'));
  rijen.push(tel(def('gewonnen_opdrachten'), (x) => Boolean(x.gewonnen), `gesprek === ${GESPREK.GEWONNEN}`));

  /* 16 — omzet. ONTBREEKT zodra geen enkel gewonnen dossier een bedrag draagt. */
  if (r) {
    const gewonnen = r.filter((x) => x.gewonnen);
    const metBedrag = gewonnen.filter((x) => Number.isFinite(x.gewonnen.opdrachtwaarde_excl));
    rijen.push(metBedrag.length
      ? gemeten(def('omzet'),
        metBedrag.reduce((s, x) => s + x.gewonnen.opdrachtwaarde_excl, 0),
        { opslag: keten.opslag_wortel, gerekend_met: 'som van dossier.uitkomst.opdrachtwaarde_excl over de GEWONNEN dossiers' },
        { eenheid: 'EUR_EXCL_BTW', gewonnen_zonder_bedrag: gewonnen.length - metBedrag.length })
      : ontbreekt(def('omzet'),
        gewonnen.length
          ? `er zijn ${gewonnen.length} gewonnen dossiers en geen enkel draagt een vastgelegde `
            + 'opdrachtwaarde. Nul zou hier "niets verkocht" betekenen en dat is onwaar.'
          : 'er is geen gewonnen dossier in deze opslag, dus er is geen omzet om te sommeren. Dit '
            + 'is NIET GEMETEN en niet nul: een nul in een omzetkolom leest als een meting.'));
  } else rijen.push(ontbreekt(def('omzet'), ketenWaarom));

  /* 17 — brutomarge */
  rijen.push(ontbreekt(def('brutomarge'),
    'er is geen inkoopwaarde of kostprijs per gewonnen opdracht in dit platform. '
    + 'data/prijzen/prijsstaffels.json draagt verkoopprijzen. Zonder inkoopwaarde is elke marge '
    + 'een aanname.',
    {
      wat_er_nodig_is:
        'een inkoop- of kostprijs per offerteregel, of één inkoopwaarde per gewonnen opdracht. '
        + 'De offerte-overdracht draagt al een controletotaal exclusief btw; daar hoort de '
        + 'inkoopkant naast te komen.',
    }));

  const gemetenAantal = rijen.filter((x) => x.stand === 'GEMETEN').length;
  const uit = {
    paragraaf: '§28 van docs/strategisch-dossier/04-opdracht-final-activation.md',
    gemeten_op: new Date(nu).toISOString(),
    /* DE REPRODUCEERBAARHEID, als invoerlijst. Wie dit wil overdoen, heeft
       precies deze twee bestanden en deze periode nodig — en geen netwerk. */
    invoer: {
      gsc_meting: gscBewijs,
      gsc_periode: gscMeting?.periode ?? null,
      gsc_property: gscMeting?.property ?? null,
      rapportopslag: keten?.opslag_wortel ?? null,
      ga4_meetstand: ga4.gemeten_op,
      netwerkverzoeken: 0,
    },
    aantal: rijen.length,
    gemeten: gemetenAantal,
    niet_gemeten: rijen.length - gemetenAantal,
    metingen: rijen,
  };
  uit.poort = keurMonitoring(uit);
  return uit;
}

/* ============================================================================
   DE POORT — ROOD ZODRA EEN GETAL ZONDER BRON OF EEN ONTBREEKT ZONDER REDEN
   ----------------------------------------------------------------------------
   Dezelfde doctrine als `verzinselpoort.mjs`, en met opzet dezelfde vorm: deze
   functie GOOIT NIET. Een poort die gooit, wordt met een try/catch uitgezet;
   een poort die een uitslag teruggeeft, moet worden gelezen.

   DE REGELS, en elke regel komt uit de eis van §28 en niet uit een voorkeur:

     M00  de uitkomst draagt geen array `metingen`
     M01  een getal zonder bronbewijs — niet na te lopen
     M02  ONTBREEKT zonder reden — dan leest de lezer het als nul
     M03  null of undefined als waarde — leest in een berekening als nul
     M04  een waarde die geen getal en geen ONTBREEKT is
     M05  een nul op een VERKEERSmaat: Search Console levert geen nulrijen, dus
          een nul in een verkeerskolom kan daar niet uit komen
     M06  een nul op een GELDmaat: een omzet van nul is een uitspraak over de
          markt, en die mag alleen uit een bedrag komen
     M07  een meting die niet in §28 staat, of een van de zeventien die mist
   ========================================================================== */
export function keurMonitoring(uitkomst) {
  const bevindingen = [];
  const meld = (code, waar, waarom, doen) => bevindingen.push({ code, waar, waarom, doen });
  const rijen = uitkomst?.metingen;

  if (!Array.isArray(rijen)) {
    meld('M00', 'monitoring',
      `de uitkomst draagt geen array \`metingen\` (gevonden: ${rijen === undefined ? 'niets' : typeof rijen})`,
      'geef de uitkomst van meetMonitoring() mee, niet een deel ervan');
    return { rood: true, bevindingen, gekeurd: 0 };
  }

  for (const m of rijen) {
    const waar = m.sleutel ?? '(meting zonder sleutel)';
    const v = m.waarde;

    if (v === ONTBREEKT) {
      if (!m.waarom_ontbreekt) {
        meld('M02', waar, 'de meting staat op ONTBREEKT zonder reden',
          'zet waarom_ontbreekt op de reden waarom er geen meting is');
      }
      continue;
    }
    if (v === null || v === undefined) {
      meld('M03', waar, `de waarde is ${v === null ? 'null' : 'undefined'}; dat leest in een rapport als leeg en in een berekening als nul`,
        `gebruik '${ONTBREEKT}' met een reden, of een getal met een bron`);
      continue;
    }
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      meld('M04', waar, `de waarde is geen getal maar ${typeof v}`,
        `gebruik een getal met een bron, of '${ONTBREEKT}' met een reden`);
      continue;
    }
    if (!m.bron_bewijs) {
      meld('M01', waar, 'er staat een getal zonder bronbewijs; wat niet na te lopen is, mag geen getal zijn',
        'zet bron_bewijs op het bestand of de opslag waar dit getal uit komt');
    }
    if (v === 0 && m.soort === 'VERKEER') {
      meld('M05', waar,
        'een nul op een verkeersmaat. Search Console levert geen rijen met nul vertoningen, dus '
        + 'deze nul kan niet uit een export komen',
        `gebruik '${ONTBREEKT}' met de reden, of laat zien uit welke rij deze nul komt`);
    }
    if (v === 0 && m.soort === 'GELD') {
      meld('M06', waar,
        'een nul op een geldmaat. Nul euro is een uitspraak over de markt en mag alleen uit een '
        + 'vastgelegd bedrag komen',
        `gebruik '${ONTBREEKT}' met de reden dat er geen bedrag is vastgelegd`);
    }
  }

  /* M07 — DE ZEVENTIEN ZIJN DE ZEVENTIEN. Deze controle is er niet om een
     AANTAL vast te pinnen maar om de LIJST aan §28 te binden: elke sleutel uit
     METINGEN komt precies één keer voor, en er staat niets bij dat §28 niet
     noemt. Komt er een achttiende meting bij, dan hoort hij eerst in METINGEN
     met zijn paragraafregel. */
  const verwacht = METINGEN.map((m) => m.sleutel);
  const gevonden = rijen.map((m) => m.sleutel);
  for (const s of verwacht) {
    const n = gevonden.filter((g) => g === s).length;
    if (n !== 1) {
      meld('M07', s, `deze meting van §28 komt ${n} keer voor in de uitkomst`,
        'elke meting van §28 hoort precies één rij te dragen');
    }
  }
  for (const g of gevonden) {
    if (!verwacht.includes(g)) {
      meld('M07', g, 'deze meting staat niet in METINGEN en dus niet in §28',
        'neem hem op in METINGEN met zijn bron en berekening, of haal hem uit de uitkomst');
    }
  }

  return { rood: bevindingen.length > 0, bevindingen, gekeurd: rijen.length };
}

/** Werpt bij rood. Voor gebruik in een toets. */
export function eisGeenVerzinsel(uitkomst, naam = 'monitoring') {
  const u = keurMonitoring(uitkomst);
  if (u.rood) {
    const r = u.bevindingen.map((b) => `  ${b.code} ${b.waar}: ${b.waarom}\n       doen: ${b.doen}`).join('\n');
    throw new Error(`${naam} is afgekeurd door de monitoringpoort:\n${r}`);
  }
  return u;
}

/* ================================================================== CLI === */
async function main() {
  const argv = process.argv.slice(2);
  const vlag = (n, d = null) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };

  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(`DE COMMERCIËLE MONITORING VAN §28 — zeventien metingen

  node scripts/seo/analytics/monitoring.mjs [--opslag <pad>] [--gsc <map>] [--json]

  --opslag <pad>   de rapportopslag (standaard RAPPORT_OPSLAG)
  --gsc <map>      de map met gsc-meting.json (standaard data/seo/analytics)
  --json           de volledige uitkomst als JSON

Zonder opslag staat de hele trechter op NIET GEMETEN — niet op nul. Dat is de
bedoeling: §28 verbiedt verzonnen conversieresultaten, en een nul is een getal.`);
    process.exit(0);
  }

  const u = await meetMonitoring({
    opslag: vlag('opslag', process.env.RAPPORT_OPSLAG),
    gscPad: vlag('gsc'),
  });

  if (argv.includes('--json')) {
    console.log(JSON.stringify(u, null, 2));
    process.exit(u.poort.rood ? 1 : 0);
  }

  console.log('='.repeat(78));
  console.log('COMMERCIËLE MONITORING — §28');
  console.log('='.repeat(78));
  console.log(`gemeten op       ${u.gemeten_op}`);
  console.log(`GSC-meting       ${u.invoer.gsc_meting ?? 'GEEN'}`);
  if (u.invoer.gsc_periode) {
    console.log(`  periode        ${u.invoer.gsc_periode.startDate} t/m ${u.invoer.gsc_periode.endDate}`);
    console.log(`  property       ${u.invoer.gsc_property}`);
  }
  console.log(`rapportopslag    ${u.invoer.rapportopslag ?? 'GEEN'}`);
  console.log(`GA4-meetstand    ${u.invoer.ga4_meetstand ?? 'NIET GEMETEN'}`);
  console.log(`netwerkverzoeken ${u.invoer.netwerkverzoeken}`);
  console.log(`\n${u.gemeten} van ${u.aantal} gemeten · ${u.niet_gemeten} NIET GEMETEN\n`);
  console.log('-'.repeat(78));
  for (const m of u.metingen) {
    const w = m.waarde === ONTBREEKT
      ? 'NIET GEMETEN'
      : `${m.waarde}${m.ondergrens ? ' (ONDERGRENS)' : ''}${m.eenheid ? ` ${m.eenheid}` : ''}`;
    console.log(`${String(m.nr).padStart(2)}. ${m.naam.padEnd(34)} ${w}`);
    if (m.waarde === ONTBREEKT) console.log(`    waarom: ${m.waarom_ontbreekt}`);
    if (m.waarom_ondergrens) console.log(`    ONDERGRENS: ${m.waarom_ondergrens}`);
    if (m.per_adapter) console.log(`    per adapter: ${JSON.stringify(m.per_adapter)} · echte CRM-leads: ${m.echte_crm_leads}`);
    if (m.naastgelegen_meting) {
      console.log(`    naastgelegen: ${m.naastgelegen_meting.wat} = ${m.naastgelegen_meting.waarde}`);
      console.log(`                  ${m.naastgelegen_meting.waarom_niet_hetzelfde}`);
    }
    if (m.wat_er_nodig_is) console.log(`    nodig: ${m.wat_er_nodig_is}`);
  }
  console.log('-'.repeat(78));
  console.log(`POORT = ${u.poort.rood ? 'ROOD' : 'GROEN'}  (${u.poort.gekeurd} metingen gekeurd)`);
  for (const b of u.poort.bevindingen) console.log(`  ${b.code} ${b.waar}: ${b.waarom}`);
  process.exit(u.poort.rood ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
