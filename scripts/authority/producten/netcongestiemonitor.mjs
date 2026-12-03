/* ============================================================================
   AUTHORITY-PRODUCT 4 — NETCONGESTIEMONITOR, TECHNISCH VOORBEREID EN DICHT
   ----------------------------------------------------------------------------
   §26 vraagt dit letterlijk: "Wanneer openbare herpublicatie van
   Capaciteitskaart-gegevens niet is toegestaan, ontwikkel de andere
   informatieproducten volledig. Bereid de netcongestiemonitor technisch voor
   met passende licentiepoorten."

   DIT BESTAND IS DIE VOORBEREIDING. Het bouwt het hele product behalve de
   waarden: de productvorm, de velden die het zou dragen, de kanalen waaruit
   die velden zouden komen, de poort die hem dicht houdt en de reden waarom.
   Er staat GEEN cijfer, GEEN kleur, GEEN status en GEEN wachtrij uit de
   Capaciteitskaart in.

   WAAROM NIET — GEMETEN EN NIET AANGENOMEN. `netcongestiepoort()` in
   licentiepoort.mjs vraagt het aan de bron van die meting:
   `mag(GEBRUIKSVORM.SEO_PAGINA)` en `mag(GEBRUIKSVORM.COMMERCIELE_HERPUBLICATIE)`
   in scripts/rapport/capaciteit/bron.mjs geven beide GEWEIGERD, met als grond
   dat er geen licentieverklaring is gemeten en dat een openbare pagina per
   regio de dataset in stukken opnieuw uitgeven is.

   DRIE DINGEN DIE HIER NIET UIT VOLGEN, want dat onderscheid is in deze
   repository al een keer fout gegaan (zie de kop van capaciteit/bron.mjs):

     · het betekent NIET dat Vibe Energy geen netcongestieanalyse mag
       aanbieden. Dat is een DIENST en geen gebruik van de bron;
       `COMMERCIELE_DIENSTAANBIEDING` staat op TOEGESTAAN.
     · het betekent NIET dat de gegevens niet in een klantrapport mogen.
       `KLANTRAPPORT` staat op TOEGESTAAN, met bronvermelding, meetdatum en de
       disclaimer van de bron.
     · het betekent NIET dat de kanalen onbekend zijn. Zij zijn gemeten en
       staan hieronder met hun pad en meetdatum — dat een kanaal bestaat is een
       eigenschap van het kanaal en geen brongegeven.

   WAT ER GEBEURT ALS DE POORT OOIT OPENGAAT. Dan verandert
   `PER_GEBRUIKSVORM` in capaciteit/bron.mjs, geeft `netcongestiepoort()`
   `mag_vullen: true`, en dan — en alleen dan — is `VELDEN` hieronder het
   contract waarmee dit product gevuld wordt. Er is in dit bestand geen vlag en
   geen parameter waarmee dat eerder kan.
   ========================================================================== */
import { HERKOMST } from '../../rapport/bronnen.mjs';
import { VERNIEUWD_OP, VERNIEUWINGSBELOFTE } from '../../rapport/capaciteit/bron.mjs';
import { ontbreekt } from './getal.mjs';
import { netcongestiepoort, UITGIFTE } from './licentiepoort.mjs';

export const SLEUTEL = 'netcongestiemonitor';
export const TITEL = 'Netcongestiemonitor (technisch voorbereid, niet gevuld)';

/**
 * De velden die dit product zou dragen, met het kanaal waaruit zij komen.
 *
 * DIT IS EEN CONTRACT EN GEEN WENSLIJST. Elk veld noemt het kanaal uit
 * `KANALEN` in capaciteit/bron.mjs waar het vandaan zou komen; een veld
 * waarvoor geen gemeten kanaal bestaat, hoort hier niet.
 */
export const VELDEN = Object.freeze([
  Object.freeze({
    sleutel: 'afname_status_rnb',
    titel: 'Status afname op het regionale net',
    kanaal: 'congestie_pc6',
    eenheid: 'kleurcode van de bron',
  }),
  Object.freeze({
    sleutel: 'invoeding_status_rnb',
    titel: 'Status teruglevering op het regionale net',
    kanaal: 'congestie_pc6',
    eenheid: 'kleurcode van de bron',
  }),
  Object.freeze({
    sleutel: 'afname_status_tennet',
    titel: 'Status afname op het hoogspanningsnet',
    kanaal: 'tennetcongestie',
    eenheid: 'kleurcode van de bron',
  }),
  Object.freeze({
    sleutel: 'wachtrij',
    titel: 'Wachtrij in het voedingsgebied',
    kanaal: 'voedingsgebieden',
    eenheid: 'MW en aantal unieke verzoeken',
  }),
  Object.freeze({
    sleutel: 'capaciteit_per_jaar',
    titel: 'Aanwezige en benodigde capaciteit per jaar',
    kanaal: 'voedingsgebieden_year_granularity',
    eenheid: 'MW per jaar 2026–2036',
  }),
  Object.freeze({
    sleutel: 'netuitbreidingen',
    titel: 'Geplande netuitbreidingen',
    kanaal: 'projecten',
    eenheid: 'project met jaar, kwartaal en fase',
  }),
]);

/**
 * Het product. Altijd zonder waarden zolang de poort dicht staat.
 *
 * @param {{peildatum?: string}} [opties]
 */
export function maakProduct(opties = {}) {
  const nu = opties.peildatum || new Date().toISOString().slice(0, 10);
  const poort = netcongestiepoort();

  /* ÉÉN TAK, EN DE ANDERE BESTAAT NIET. Zou hier een `if (poort.mag_vullen)`
     met een vulling staan, dan stond er code die waarden ophaalt in een
     bestand dat ze niet mag dragen. De vulling komt er pas wanneer de
     rechtspositie verandert, en dan hoort zij hier te worden geschreven met
     de licentie ernaast. */
  if (poort.mag_vullen) {
    throw new Error(
      'de licentiepoort van de Capaciteitskaart staat open volgens capaciteit/bron.mjs, maar dit '
      + 'product heeft geen vulling. Schrijf die vulling pas wanneer de licentiepositie van de '
      + 'bronhouder schriftelijk is vastgesteld, en zet de bronvermelding, de meetdatum en de '
      + 'disclaimer van de bron erbij.',
    );
  }

  const velden = VELDEN.map((v) => ontbreekt({
    sleutel: v.sleutel,
    titel: v.titel,
    waarom:
      `dit veld komt uit het kanaal '${v.kanaal}' van de Capaciteitskaart. ${poort.waarom} Daarom `
      + 'staat hier geen waarde, geen nul en geen streepje.',
  }));

  return {
    sleutel: SLEUTEL,
    titel: TITEL,
    ondertitel:
      'De vorm, de velden, de kanalen en de poort — zonder één waarde uit de bron. Dit product '
      + 'bestaat om te laten zien wat er klaarstaat en waarom het dicht blijft.',
    peildatum: nu,
    /* ZET POORT C2 AAN VOOR DIT PRODUCT. Dit is het enige product dat
       capaciteit/bron.mjs importeert, en dus het enige waar een rijtelling of
       een bytegrootte van een kanaal werkelijk in kan belanden. Zie de kop van
       licentiepoort.mjs voor de gemeten botsing die deze scoping afdwong. */
    scan_kanaalgetallen: true,
    uitgifte: {
      stand: UITGIFTE.GESLOTEN,
      publicatie_mogelijk: false,
      ok: false,
      posten: poort.uitspraken.map((u) => ({
        sleutel: `capaciteitskaart:${u.vorm}`,
        waarvoor: 'de gebruiksvorm die een gevulde monitor nodig zou hebben',
        in_rechten: true,
        publiek: false,
        licentie: u.grond,
        credit: null,
        /* DE VOORWAARDETEKST ZELF KAN HIER NIET STAAN, en dat is gemeten.
           `PER_GEBRUIKSVORM[SEO_PAGINA].voorwaarde` in capaciteit/bron.mjs
           citeert twee legendateksten van de bron letterlijk, als voorbeeld
           van wat op nul pagina's mag staan. Die tekst in dit artefact zetten
           zou precies de waarden binnenbrengen die hier niet mogen — poort C1
           vuurt daarop, en terecht. Daarom een verwijzing in plaats van een
           citaat. */
        voorwaarde: 'zie PER_GEBRUIKSVORM in scripts/rapport/capaciteit/bron.mjs; de voorwaardetekst '
          + 'citeert zelf waarden van de bron en hoort daarom niet in een artefact',
        onbekend: false,
        waarom: u.grond,
      })),
      /* GEEN CREDIT. Een creditregel hoort bij GEBRUIKTE gegevens, en dit
         product gebruikt er geen. Een credit voor ongebruikte gegevens zou
         suggereren dat ze er wel in zitten. */
      credits: [],
      voorwaarden: [
        'Op een openbaar artefact komt geen cijfer, geen kleur, geen status en geen wachtrij uit deze '
        + 'bron. De voorwaardetekst bij de gebruiksvorm staat in '
        + 'scripts/rapport/capaciteit/bron.mjs en wordt hier niet geciteerd: zij draagt zelf '
        + 'voorbeelden van waarden uit de bron.',
      ],
      weigeringen: poort.uitspraken
        .filter((u) => u.uitkomst === 'GEWEIGERD')
        .map((u) => ({ bron: `capaciteitskaart:${u.vorm}`, waarom: u.grond })),
      waarom: poort.waarom,
    },
    actualiteit: {
      waarom:
        'Dit product draagt geen gegevens en dus geen actualiteit van gegevens. Wat er wel staat, is '
        + 'wat de bron over zijn eigen vernieuwing zegt — en dat zijn twee verschillende beloften op '
        + 'dezelfde pagina.',
      vernieuwingsbelofte: VERNIEUWINGSBELOFTE,
      vernieuwd_op: VERNIEUWD_OP,
      let_op:
        'Drie netbeheerders ontbreken op de vernieuwingspagina van de bron: Westland Infra, Coteq en '
        + 'Rendo. Voor die drie is de vernieuwingsdatum ONBEKEND, en dat is niet hetzelfde als vers.',
    },
    kerncijfers: velden,
    grafieken: [
      {
        sleutel: 'geen',
        titel: 'Geen grafiek',
        eenheid: null,
        bron: null,
        gemeten: null,
        posten: [],
        waarom_leeg:
          'Een grafiek van deze gegevens is een weergave van de gegevens. '
          + `${poort.waarom} Er staat hier dus geen grafiek, ook geen lege as.`,
      },
    ],
    filters: [],
    vergelijking: null,
    /* DE ITEMS ZIJN DE KANALEN EN NIET DE GEBIEDEN. Een lijst gebieden zou de
       dataset in stukken zijn, en dat is precies wat geweigerd is. */
    items: poort.kanalen.map((k) => ({
      sleutel: k.naam,
      titel: `Kanaal ${k.naam}`,
      ok: true,
      pad: k.pad,
      responsvorm: k.responsvorm,
      gemeten: k.gemeten,
      cijfers: [ontbreekt({
        sleutel: `${k.naam}_waarden`,
        titel: 'Waarden uit dit kanaal',
        waarom:
          `${poort.waarom} De omvang en de rijtelling van dit kanaal staan hier met opzet ook niet: `
          + 'die zijn gemeten aan de dataset zelf en horen niet in een artefact dat de dataset niet '
          + 'mag dragen.',
        gemeten: k.gemeten,
      })],
      gaten: [{
        wat: 'Inhoud',
        waarom: poort.waarom,
      }],
    })),
    gaten: [
      {
        wat: 'Alle waarden',
        waarom: poort.waarom,
      },
      {
        wat: 'De koppeling adres naar transformatorstation',
        waarom:
          'die koppeling is niet gemeten en is niet uit een gemeentecode af te leiden. Verschillende '
          + 'transportvormen worden per station beoordeeld; zie de monitor alternatieve '
          + 'transportmogelijkheden.',
      },
      {
        wat: 'Historische standen',
        waarom:
          'de bron publiceert uitsluitend de huidige stand en zegt zelf "De kaart wordt dus niet '
          + 'altijd volledig ge-update." Een momentopname mag daarom nooit naar buiten als "de '
          + 'situatie in maand X".',
      },
    ],
    methodologie: [
      'Dit product is technisch voorbereid en niet gevuld. De velden hieronder zijn het contract: '
      + 'elk veld noemt het gemeten kanaal waaruit het zou komen.',
      'De poort haalt haar uitkomst op bij de rechtenmeting zelf en herhaalt die niet. Verandert de '
      + 'rechtspositie bij de bronhouder, dan verandert de meting in capaciteit/bron.mjs en verandert '
      + 'dit product mee.',
      'Een weigering op openbare herpublicatie is geen weigering op het aanbieden van een dienst en '
      + 'geen weigering op een individueel klantrapport. Die drie zijn in deze repository '
      + 'uitdrukkelijk gescheiden.',
      'De disclaimer en de afrading van de bron staan hieronder letterlijk. Zij horen bij elk getal '
      + 'dat ooit uit deze bron wordt afgedrukt — ook in een klantrapport, waar dat wél mag.',
    ],
    bronmeting: {
      kanalen: poort.kanalen,
      disclaimer_bron: poort.disclaimer_bron,
      afrading_bron: poort.afrading_bron,
    },
    voorbehoud: [
      'Dit product bevat geen enkele waarde uit de Capaciteitskaart. Dat is geen storing en geen '
      + 'lege staat: het is de uitkomst van een rechtenmeting.',
      poort.disclaimer_bron,
      poort.afrading_bron,
    ],
    cta: {
      kop: 'Wat Vibe Energy hiermee wel doet',
      tekst:
        'Vibe Energy biedt een netcongestieanalyse per locatie aan. Die analyse is een dienst van '
        + 'Vibe Energy: het opzoeken van de netbeheerder, het aanwijzen van het voedingsgebied, het '
        + 'scheiden van afname en teruglevering, en het uitleggen van de wachtrij.',
      /* DE HANDELING BIJ EEN GESLOTEN PRODUCT. Dit product draagt zes velden
         op null; de route mag dus geen uitkomst beloven. netcongestie-check
         is de pagina die om een locatie vraagt en niets voorspelt, en de
         aanvraagreis is de route waar de vraag binnenkomt. */
      handelingen: [
        {
          pad: '/netcongestie-check.html',
          label: 'Netcongestie op één locatie laten uitzoeken',
          waarom: 'een analyse per locatie, met bronvermelding en meetdatum en zonder uitspraak namens de netbeheerder',
          conversie: false,
        },
        {
          pad: '/aanvraag/index.html',
          label: 'Een rapportage aanvragen',
          waarom: 'de aanvraagreis van Vibe Energy',
          conversie: true,
        },
      ],
      waarmaakbaar_omdat:
        'Die belofte rust op de gebruiksvorm KLANTRAPPORT, die op TOEGESTAAN staat — met '
        + 'bronvermelding, meetdatum en de disclaimer van de bron, en altijd als analyse van ons en '
        + 'niet als uitspraak van de netbeheerder. De belofte noemt geen uitkomst: geen cijfer, geen '
        + 'status, geen kleur.',
    },
    seo: {
      titel: TITEL,
      omschrijving:
        'Welke velden een netcongestiemonitor zou dragen, uit welke gemeten kanalen zij zouden komen, '
        + 'en waarom er geen waarde in staat.',
      robots: 'noindex, nofollow, noarchive',
      taal: 'nl',
    },
    herkomst_van_de_lege_staat: HERKOMST.AFGELEID,
  };
}
