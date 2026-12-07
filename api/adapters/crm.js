/* ============================================================================
   CRM-ADAPTER — echte koppellogica, vervangbare dienst
   ----------------------------------------------------------------------------
   Het leadeindpunt staat op `dashboard.vibeenergy.nl` en daar is geen toegang
   toe. Dat mag de ontwikkeling niet blokkeren (§1), dus staat hier ALLE
   logica die wij zelf kunnen bouwen en toetsen:

     · de vertaling van een lead naar het verzoeklichaam dat de route verwacht;
     · de SUCCESBEPALING, en dat is het belangrijkste deel;
     · de idempotentie;
     · de statusovergangen EN de doorgifte daarvan naar buiten;
     · de foutafhandeling.

   Alleen de HTTP-aanroep is vervangbaar — in twee wegen: `verstuur` voor de
   lead en `verstuurStatus` voor de statusdoorgifte. De testadapter voert exact
   dezelfde logica uit en legt het verzoek vast in plaats van het te versturen.

   DE SUCCESBEPALING IS DE KERN. `contact.html:278` doet dit sinds september
   2026 en draagt de aantekening "bewust ongewijzigd":

       if (!res.r.ok || !res.j || res.j.ok !== true || !res.j.leadId)
         throw new Error('niet bevestigd');

   HTTP 200 is GEEN succes. Alleen een door het platform duurzaam opgeslagen
   lead telt: `ok === true` EN een `leadId`. In fase 0 is die helft van het
   contract een keer overgenomen zonder de andere helft, met als gevolg dat een
   verdwenen lead als conversie werd geteld. Daarom staat hij hier met een test
   die beide gevallen afdwingt.
   ========================================================================== */
import { createHash } from 'node:crypto';
import { LEADSTATUS, HERKOMSTKLASSE } from '../../scripts/rapport/contracten.mjs';
import { GEGEVENS, VORM } from '../../scripts/rapport/niveaus.mjs';
import { magOvergaan } from '../rapport/leadmapping.js';
import { staatAan, weigering } from '../../scripts/vlaggen.mjs';

const EINDPUNT = process.env.LEAD_EINDPUNT || 'https://dashboard.vibeenergy.nl/api/public/site/lead';
const SITE = process.env.LEAD_SITE || 'vibe';

/* ============================================================================
   HET EINDPUNT VAN DE STATUSDOORGIFTE
   ----------------------------------------------------------------------------
   Een eigen variabele en geen pad dat uit `LEAD_EINDPUNT` wordt gerekend met
   een vaste achtervoegsel: wie het leadeindpunt verzet, verzet daarmee stil
   ook dit pad, en dan wijst de statusdoorgifte naar een route die daar niet
   hoeft te bestaan. De terugval hangt WEL aan `EINDPUNT`, want zolang niemand
   iets heeft ingesteld, is de buurt van het leadeindpunt de enige plek waar
   deze route kan staan — maar dat is een terugval en geen aanname die de
   uitkomst draagt: de doorgifte meldt zelf welk eindpunt zij gebruikte.
   ========================================================================== */
const STATUS_EINDPUNT = process.env.LEAD_STATUS_EINDPUNT || `${EINDPUNT}/status`;

/** De lead_types die de route voor merk `vibe` accepteert. */
export const TOEGESTANE_SOORTEN = ['netcongestie', 'contact', 'brochure'];

/* ============================================================================
   DE VARIABELEN DIE DEZE ADAPTER WERKELIJK LEEST — ÉÉN MACHINELEESBARE BRON
   ----------------------------------------------------------------------------
   Gemeten gat (G-d2420756): `scripts/activeer.mjs` keurt de CRM-dienst op
   `INTEL_CRM_TOKEN` en `INTEL_CRM_SOORT`, en dit bestand leest die nergens.
   De variabelen die het live-pad WEL leest, stonden in geen document — gemeten
   met nul treffers in `docs/`, `intelligence/.env.voorbeeld`, `railpack.json`
   en `package.json`. Stap 2 van de uitvoeringsstappen keurde daarmee een
   dienst op de verkeerde variabelen.

   DEZE TABEL IS DE BRON EN GEEN TWEEDE LIJST. `api/adapters/test/crm-projectie.test.mjs`
   leest de CODE van dit bestand — met het commentaar eruit, want een poort die
   zijn eigen toelichting leest, meet niets — en eist dat de verzameling
   `process.env.X` hierin precies gelijk is aan de namen hieronder. Een
   variabele die erbij komt zonder regel, valt daar om.

   WAT HIER NIET WORDT GEDAAN: de activeringsprocedure of de documentatie
   aanpassen. Die bestanden horen bij een andere werkstroom; deze tabel is wat
   zij kunnen lezen in plaats van hun eigen lijst te onderhouden.
   ========================================================================== */
export const CONFIGURATIEVARIABELEN = Object.freeze([
  {
    naam: 'LEAD_EINDPUNT',
    waarvoor: 'de route waar een lead naartoe gaat in livemodus',
    verplicht: false,
    terugval: 'de leadroute van het dashboard',
  },
  {
    naam: 'LEAD_STATUS_EINDPUNT',
    waarvoor: 'de route waar een statusdoorgifte naartoe gaat; een eigen variabele, zodat wie '
      + 'het leadeindpunt verzet niet stil ook deze route verzet',
    verplicht: false,
    terugval: 'het leadeindpunt met /status erachter',
  },
  {
    naam: 'LEAD_SITE',
    waarvoor: 'het merk waaronder de lead wordt aangeboden; de route accepteert per merk andere soorten',
    verplicht: false,
    terugval: 'vibe',
  },
  {
    naam: 'LEAD_QA_HEADER',
    waarvoor: 'de kopregel X-Vibe-Qa waarmee een proefverzoek herkenbaar is voor de ontvangende kant',
    verplicht: false,
    terugval: 'geen kopregel',
  },
  {
    naam: 'PUBLIEKE_BASIS',
    waarvoor: 'de basis-URL die in page_url komt wanneer de aanroeper geen pagina meegeeft',
    verplicht: false,
    terugval: 'de publieke site',
  },
  {
    naam: 'CRM_MODUS',
    waarvoor: "de enige schakelaar tussen test en live; alles behalve 'live' blijft test",
    verplicht: false,
    terugval: 'test',
  },
]);

/* ============================================================================
   DE ZEVENTIEN SOORTEN AANVULLENDE KLANTGEGEVENS VAN §8 NIVEAU 2
   ----------------------------------------------------------------------------
   Afgeleid uit `scripts/rapport/niveaus.mjs` en hier niet opnieuw opgeschreven:
   een tweede lijst naast een bestaande wordt de zwakste, want zij erft geen
   wijziging. Wat deze projectie eraan toevoegt is de VORM, want die bepaalt of
   een waarde mee mag — zie `dossierProjectie()`.
   ========================================================================== */
export const GEGEVENSSOORTEN = Object.freeze(
  GEGEVENS.map((g) => Object.freeze({
    sleutel: g.sleutel, label: g.label, vorm: g.vorm, waarom: g.waarom,
  })),
);

/* ============================================================================
   DE PROJECTIE VAN HET NIVEAUDOSSIER NAAR HET CRM
   ----------------------------------------------------------------------------
   §50 noemt twaalf CRM-functies. Vijf ervan kwamen in het verzoeklichaam niet
   voor, en dat is hier gemeten en niet aangenomen:

     · Aanvullende klantgegevens (G-d6d382b9) — de gegevensingang bestaat
       (`POST /niveaus/:id/gegeven`) en de opvolgactie UITNODIGING_GEGEVENS
       bestaat, maar geen van de zeventien soorten stond in het verzoek.
     · Businesscase (G-11568eb7) — `in_crm: false` in intern-niveaus.js is een
       eerlijk opgeschreven keuze over het WEGSCHRIJVEN; de projectie zelf
       ontbrak.
     · Offerte (G-2638d792) — `grep -c -i offerte` gaf nul voor dit bestand.
     · Medewerkertoewijzing (G-0a547363) — `toegewezen_aan` had een schrijver
       in de opvolging en geen lezer hier.
     · Vervolgacties — `vervolgactie` idem.

   GEEN ENKEL BEDRAG REIST MEE, en dat is een grens met een reden. Elke tekst
   die deze keten naar buiten stuurt, gaat door `eisGeenLek()` in de
   opvolgsjablonen; dit verzoek niet. Een projectie die de investering, de
   besparing of het controletotaal van de offerte meestuurt, zou de enige weg
   naar buiten zijn die die poort niet passeert. Wat hier wél reist is de
   IDENTITEIT — wanneer, door wie, onder welke prijsversie, hoeveel van de
   twintig onderwerpen een waardering kregen — en dat is precies wat een
   verkoper nodig heeft om te weten of er iets te bespreken valt.

   DE INHOUD VAN EEN BESTAND REIST OOK NIET MEE. Kwartierdata en energiefacturen
   zijn de twee soorten met `vorm: BESTAND`; hun waarde draagt een bestandsnaam
   en meetgegevens van een klant. Dat het er IS, is het commerciële feit; wat
   erin staat hoort in de rapportage en niet in een leadveld.

   AFWEZIG, NUL EN ONWAAR ZIJN DRIE DINGEN. `aangeleverd` komt uit
   `Object.hasOwn()` en niet uit de waarheid van de waarde: 0 kWh teruglevering
   en een afwezig EMS zijn ANTWOORDEN. Een projectie met `|| null` maakt daar
   'niet aangeleverd' van, en dan belt een verkoper iemand na over een vraag
   die al beantwoord is.
   ========================================================================== */
export function dossierProjectie(dossier) {
  if (!dossier || typeof dossier !== 'object') return null;
  const aangeleverd = dossier.gegevens || {};

  const soorten = GEGEVENSSOORTEN.map((g) => {
    const heeft = Object.hasOwn(aangeleverd, g.sleutel);
    const bestand = g.vorm === VORM.BESTAND;
    return {
      sleutel: g.sleutel,
      label: g.label,
      vorm: g.vorm,
      aangeleverd: heeft,
      /* `?? null` EN NIET `|| null`: zie de toelichting hierboven. */
      waarde: heeft && !bestand ? (aangeleverd[g.sleutel] ?? null) : null,
      /* Waarom dit gegeven nodig is. Voor een openstaand gegeven is dat het
         argument waarmee een verkoper erom kan vragen. */
      waarom: g.waarom,
      versies: Array.isArray(dossier.versies?.[g.sleutel]) ? dossier.versies[g.sleutel].length : 0,
    };
  });
  const binnen = soorten.filter((s) => s.aangeleverd);

  /* DE SOORT VAN DE TOEWIJZING, met het verschil tussen drie standen expliciet.
     Een dossier van vóór het medewerkersregister draagt alleen
     `toegewezen_aan`; die naam MEDEWERKER noemen zou een persoon beweren waar
     een configuratiebestemming staat. */
  const t = dossier.toewijzing || null;
  const toewijzing = t && t.aan
    ? { aan: t.aan, soort: t.soort || 'ONBEKEND', sleutel: t.sleutel ?? null, op: t.op ?? null }
    : (dossier.toegewezen_aan
      ? {
        aan: dossier.toegewezen_aan,
        soort: 'ONBEKEND',
        sleutel: null,
        op: null,
        waarom: 'dit dossier draagt alleen `toegewezen_aan` en geen `toewijzing`; of dit een persoon '
          + 'is of een configuratiebestemming, is uit het dossier niet vast te stellen',
      }
      : { aan: null, soort: 'GEEN', sleutel: null, op: null });

  const bc = dossier.businesscase || null;
  const ov = dossier.offerte_overdracht || null;

  return {
    rapport_id: dossier.rapport_id ?? null,
    gesprek: dossier.gesprek ?? null,
    klantgegevens: {
      van: GEGEVENSSOORTEN.length,
      aangeleverd: binnen.length,
      open: GEGEVENSSOORTEN.length - binnen.length,
      soorten,
    },
    toewijzing,
    /* DE VERVOLGACTIE ZONDER HAAR VOLLEDIGE TEKST. `toelichting` draagt de hele
       interne taakomschrijving; die hoort in het dossier en niet als leadveld. */
    vervolgactie: dossier.vervolgactie
      ? {
        actie: dossier.vervolgactie.actie ?? null,
        wat: dossier.vervolgactie.wat ?? null,
        voor: dossier.vervolgactie.voor ?? null,
        op: dossier.vervolgactie.op ?? null,
      }
      : null,
    businesscase: bc
      ? {
        aanwezig: true,
        op: bc.op ?? null,
        door: bc.door ?? null,
        niveau: bc.niveau ?? null,
        prijsbron: bc.prijsbron ?? null,
        markering: bc.markering ?? null,
        prijsversie: bc.prijsversie ?? null,
        voorbehouden: Array.isArray(bc.voorbehouden) ? bc.voorbehouden.length : 0,
        onderwerpen: bc.onderwerpen ?? null,
        bedragen_meegestuurd: false,
        waarom_geen_bedragen:
          'De bedragen van een businesscase gaan langs `eisGeenLek()` zodra zij in een bericht '
          + 'belanden; dit verzoek passeert die poort niet. Daarom reist de identiteit mee en niet '
          + 'de uitkomst. De bedragen staan in de vastgelegde businesscase bij het rapport_id.',
      }
      : { aanwezig: false, waarom: 'voor dit dossier is geen businesscase vastgelegd' },
    offerte: ov
      ? {
        aanwezig: true,
        op: ov.op ?? null,
        door: ov.door ?? null,
        deal: ov.deal ?? null,
        generatie: ov.generatie ?? null,
        generaties: Array.isArray(dossier.offerte_overdrachten) ? dossier.offerte_overdrachten.length : 0,
        nieuwe_generatie: ov.nieuwe_generatie === true,
        regels: ov.regels ?? null,
        regelhash: ov.offerte_regelhash ?? null,
        status: ov.offerte_status ?? null,
        referentie: ov.offerte_referentie ?? null,
        prijsbron: ov.prijsbron ?? null,
        goedkeuring: ov.goedkeuring ?? null,
        verstuurd: ov.verstuurd === true,
        /* WAT DEZE KETEN ZELF NIET DOET, en dat staat in het verzoek en niet
           alleen in een commentaar: een scherm dat 'overdracht gereed' toont
           wordt anders gelezen als 'de offerte staat in het CRM'. */
        in_crm: ov.in_crm === true,
        bedragen_meegestuurd: false,
      }
      : { aanwezig: false, waarom: 'voor dit dossier is geen offerteoverdracht vastgelegd' },
    reviews: {
      technisch: dossier.technische_review?.door ?? null,
      financieel: dossier.financiele_review?.door ?? null,
    },
  };
}

/* ============================================================================
   WAT DE ONTVANGENDE ROUTE WERKELIJK BEWAART — GEMETEN, NIET AANGENOMEN
   ----------------------------------------------------------------------------
   Tot 7 december 2026 stond in dit bestand vijf keer dat de leadroute
   ONGEMETEN was: "er is geen toegang tot dashboard.vibeenergy.nl". Die toegang
   is er wel — de route staat in de broncode van het dashboard — en zodra je
   hem leest, blijkt dit lichaam voor een contract gebouwd dat de route niet
   heeft. Gemeten op `origin/main` van costa-select-dashboard, bestanden
   `app/api/public/site/lead/route.ts` en `lib/site-lead/contract.ts`:

   1 · DE AANVRAAG WERD VOLLEDIG AFGEWEZEN. `keurWebsitelead()` eist voor merk
       `vibe` bij soort `contact` een NIET-LEEG `bericht` (contract.ts r282:
       "bericht: schrijf kort waar we je mee kunnen helpen"). Dit lichaam droeg
       geen enkel `bericht`-veld, dus gaf de route HTTP 422 en belandde ELKE
       lead in `afgekeurd`. Met `CRM_MODUS=live` zou de keten dus nul leads
       hebben vastgelegd en wel een lijst mislukte pogingen — het ergste geval,
       want de aanvrager kreeg zijn rapportage en de verkoop zag niets.

   2 · ALLES IN `metadata` BEHALVE TWEE VELDEN WORDT GENEGEERD. De route leest
       uit `metadata` uitsluitend `company` (de honeypot) en `elapsed_ms` (de
       tijdsdrempel) — die twee stonden goed — plus `form_id`. De projecties
       `velden`, `herkomst`, `assen`, `signalen` en `dossier` worden door
       `keurWebsitelead()` niet gelezen en komen niet in `maak_website_lead()`
       terecht. Zij reizen dus mee zonder ergens aan te komen. Wat de opvolger
       WEL leest, is `notitieVan(lead)`, en die is opgebouwd uit `bedrijf`,
       `telefoon`, `postcode`/`huisnummer`, `product`, `onderwerp`, `bericht`
       en `antwoorden`. Daarom gaat de inhoud die een verkoper nodig heeft nu
       naar `bericht` — de enige plek waar vrije tekst de opvolger bereikt.

   3 · DE ATTRIBUTIE KWAM NIET AAN. De route leest de herkomst uit `attributie`
       (de canonieke bag, snake_case), uit `utm`, en uit `referrer`,
       `landing_page` en `page_url` op het HOOGSTE niveau. Campagne en
       herkomst-URL stonden alleen in `metadata.velden`, dus bewaarde §7c van
       de route nul marketingherkomst. §29 van de opdracht eist juist dat de
       campagneattributie tot in de CRM-lead komt.

   4 · HET LICHAAM HEEFT EEN HARDE GRENS: `MAX_BODY_BYTES = 20000`, en daarboven
       geeft de route HTTP 400 zonder iets te schrijven. Gemeten op een
       realistische lead: 3.836 bytes zonder dossier en 8.358 met een LEEG
       dossier — een gevuld dossier kan daar ruim over. Zie `pastBinnenGrens()`.

   5 · WAT DE ROUTE WEL TERUGGEEFT, is `{ ok, requestId, leadId, hergebruikt,
       bevestiging }` op het CRM-pad en `aanvraagId` op het scaninbox-pad. Merk
       VIBE gaat NIET naar de scaninbox (`INBOX_ENTITEITCODES = ['VIBEHOME']`),
       dus `leadId` is voor ons de juiste sleutel — wat `leesLeadId()` al las.
   ========================================================================== */

/** De grens van de ontvangende route, gemeten in contract.ts (MAX_BODY_BYTES). */
export const LICHAAMSGRENS_BYTES = 20000;

/** De grens die `schoon(body.bericht, 2000)` aan de vrije tekst stelt. */
export const BERICHTGRENS = 2000;

/* ============================================================================
   DE TEKST DIE DE OPVOLGER WERKELIJK LEEST
   ----------------------------------------------------------------------------
   DRIE EISEN DIE ELKAAR BIJTEN, EN HOE ZE HIER ZIJN OPGELOST.

   EEN · HIJ MOET DETERMINISTISCH ZIJN. De route rekent zijn
   idempotentiesleutel over e-mailadres, soort, product, onderwerp EN dit
   bericht (met witruimte genormaliseerd). Twee gevolgen, allebei gewenst:
   dezelfde rapportage twee keer aanbieden levert één lead op, en twee
   verschillende rapportages van dezelfde persoon leveren er twee. Daarom mag
   hier NIETS in staan dat per poging verschilt — geen tijdstip, geen
   correlatie-id. Zou de correlatie meereizen, dan maakte elke herkansing een
   NIEUWE lead aan, precies de dubbeling die §7 verbiedt.

   TWEE · HIJ WORDT STIL AFGEKAPT OP 2000 TEKENS. Daarom kapt deze functie
   zelf, per sectie, en zet er een regel onder die zegt wat is weggelaten. Een
   halve zin die eindigt in niets leest als een storing; een genoemde grens
   leest als een grens.

   DRIE · `schoon()` VERWIJDERT ALLES TUSSEN `<` EN `>`. Een regel als
   "oppervlakte < 500 m2" zou de rest van die regel opeten tot het volgende
   `>`. De twee tekens worden daarom vervangen voordat zij de route bereiken,
   en niet erna — erna is er niets meer te vervangen.
   ========================================================================== */

/** Haalt de twee tekens weg die `schoon()` als HTML-tag zou wegvreten. */
const zonderPuntbrackets = (s) => String(s).replace(/</g, '(').replace(/>/g, ')');

/**
 * Stelt de begeleidende tekst van de lead samen uit de lead zelf.
 *
 * APART EXPORTEERBAAR, zodat een toets de TEKST kan keuren zonder een verzoek
 * te bouwen en zonder een route te bellen — en zodat de determinismeregel
 * hierboven toetsbaar is in plaats van toegezegd.
 */
export function berichtVoorLead(lead, { grens = BERICHTGRENS } = {}) {
  const v = lead?.velden || {};
  const w = (naam) => {
    const x = v[naam]?.waarde;
    return x === null || x === undefined || x === '' ? null : x;
  };
  const regel = (label, waarde) => (waarde === null ? null : `${label}: ${waarde}`);

  /* DE SECTIES IN VASTE VOLGORDE, van onmisbaar naar toelichtend. Wat niet
     meer past, valt aan de ACHTERKANT weg; de eerste sectie past altijd. */
  const secties = [
    {
      naam: 'de aanvraag',
      regels: [
        'Rapportage-aanvraag via de Vibe Report Engine.',
        regel('Rapportagetype', w('rapportagetype')),
        regel('Vastgoedtype', w('vastgoedtype')),
        regel('Rol van de aanvrager', w('aanvragersrol')),
        regel('Doelstelling', w('doelstelling')),
        regel('Bedrijventerrein', w('bedrijventerrein')),
      ],
    },
    {
      naam: 'het object',
      regels: [
        regel('Adres', w('adres')),
        regel('Gemeente', [w('gemeente'), w('provincie')].filter(Boolean).join(', ') || null),
        regel('Bouwjaar', w('bouwjaar')),
        regel('Gebruiksdoel', w('gebruiksdoel')),
        regel('Oppervlakte', w('oppervlakte')),
        regel('Netbeheerder', w('netbeheerder')),
        regel('Dakoppervlak', w('dakoppervlak')),
      ],
    },
    {
      naam: 'de rapportagesleutels',
      regels: [
        regel('Rapportnummer', w('rapportnummer')),
        /* HET RAPPORT-ID IS STABIEL PER RAPPORTAGE en hoort daarom WEL in deze
           tekst: hij maakt twee aanvragen van dezelfde persoon over twee
           panden tot twee leads in plaats van één. De correlatie staat er met
           opzet niet bij; zie de determinismeregel hierboven. */
        regel('Rapport-id', lead?.rapport_id ?? null),
      ],
    },
    {
      naam: 'de kwalificatie',
      regels: Object.entries(lead?.assen || {}).map(([naam, as]) => {
        const label = naam.replace(/_/g, ' ');
        const uitleg = as?.uitleg ? ` — ${as.uitleg}` : '';
        return `- ${label}: ${as?.waarde ?? 'onbekend'}${uitleg}`;
      }),
      kop: 'Kwalificatie:',
    },
    {
      naam: 'de signalen',
      regels: (lead?.signalen || []).map((s) => `- ${typeof s === 'string' ? s : (s?.tekst || s?.signaal || JSON.stringify(s))}`),
      kop: 'Signalen:',
    },
  ];

  const stukken = [];
  const weggelaten = [];
  let lengte = 0;
  for (const s of secties) {
    const regels = s.regels.filter(Boolean);
    if (regels.length === 0) continue;
    const blok = [s.kop, ...regels].filter(Boolean).join('\n');
    /* +2 voor de lege regel tussen twee blokken, en 120 gereserveerd voor de
       slotregel die de weglating benoemt. Zonder die reservering zou de
       mededeling over de afkapping zelf worden afgekapt. */
    const kost = blok.length + (stukken.length > 0 ? 2 : 0);
    if (lengte + kost > grens - 120) { weggelaten.push(s.naam); continue; }
    stukken.push(blok);
    lengte += kost;
  }
  if (weggelaten.length > 0) {
    stukken.push(`(Niet meegestuurd wegens de tekstgrens van ${grens} tekens: `
      + `${weggelaten.join(', ')}. De volledige rapportage staat onder het rapportnummer hierboven.)`);
  }
  return zonderPuntbrackets(stukken.join('\n\n')).slice(0, grens);
}

/**
 * Past dit verzoeklichaam binnen de grens van de route?
 *
 * EEN EIGEN FUNCTIE EN GEEN REGEL IN `registreer()`, omdat het antwoord
 * MEETBAAR hoort te zijn zonder iets te versturen. Hij geeft de gemeten
 * grootte terug en niet alleen een oordeel: 'te groot' zonder getal laat de
 * volgende lezer opnieuw meten.
 */
export function pastBinnenGrens(verzoek, { grens = LICHAAMSGRENS_BYTES } = {}) {
  const bytes = Buffer.byteLength(JSON.stringify(verzoek), 'utf8');
  return { ok: bytes <= grens, bytes, grens };
}

/** De projecties die de ontvangende route aantoonbaar NIET leest. */
const NIET_GELEZEN_PROJECTIES = Object.freeze(['velden', 'herkomst', 'assen', 'signalen', 'dossier']);

/**
 * Brengt een te groot lichaam binnen de grens, zonder iets te verliezen wat
 * aankomt.
 *
 * DIT IS GEEN WILLEKEURIGE VERKLEINING. Precies de vijf projecties die
 * `keurWebsitelead()` niet leest gaan eruit; wat de route WEL leest — naam,
 * e-mail, telefoon, bedrijf, postcode, product, onderwerp, bericht, de
 * attributie, de honeypot, de tijdsdrempel en het form_id — blijft volledig
 * staan. Er verdwijnt dus niets uit de lead die de opvolger ziet.
 *
 * WAT ERVOOR IN DE PLAATS KOMT, is de mededeling DAT het is gebeurd, in het
 * lichaam zelf. Een verkleining die zichzelf niet opschrijft, laat de volgende
 * lezer denken dat de keten deze velden nooit heeft gestuurd.
 */
export function verkleinVerzoek(verzoek, { grens = LICHAAMSGRENS_BYTES } = {}) {
  const eerst = pastBinnenGrens(verzoek, { grens });
  if (eerst.ok) return { verzoek, verkleind: false, ...eerst };
  const uit = { ...verzoek, metadata: { ...verzoek.metadata } };
  const weg = [];
  for (const sleutel of NIET_GELEZEN_PROJECTIES) {
    if (Object.hasOwn(uit.metadata, sleutel)) { delete uit.metadata[sleutel]; weg.push(sleutel); }
  }
  uit.metadata.ingekort = {
    waarom: `het lichaam was ${eerst.bytes} bytes en de route neemt er ${grens}`,
    weggelaten: weg,
  };
  const daarna = pastBinnenGrens(uit, { grens });
  return { verzoek: uit, verkleind: true, weggelaten: weg, bytes: daarna.bytes, grens, ok: daarna.ok };
}

/* ============================================================================
   DE VELDEN DIE AL EEN EIGEN PLEK IN HET VERZOEK HEBBEN
   ----------------------------------------------------------------------------
   Gemeten gat (B-07): de lead draagt 23 velden, `metadata.herkomst` droeg alle
   23 KLASSEN, en het verzoek droeg maar VIJF WAARDEN. Achttien velden —
   waaronder campagne, herkomst_url, adres, bouwjaar en netbeheerder — reisden
   dus mee als klasse zonder feit: een verkoper zag dat er een GEMETEN campagne
   was en niet WELKE.

   Die achttien gaan nu mee in `metadata.velden`, met waarde, klasse en bron
   bij elkaar. Deze vijf staan daar met opzet NIET in: zij hebben hun eigen
   plek al, en een veld twee keer als waarde meesturen levert twee waarheden op
   die uiteen kunnen lopen. Dat argument stond al in dit bestand, en het gold
   altijd alleen voor een veld dat ÉRGENS ANDERS zijn waarde heeft.
   ========================================================================== */
export const VELDEN_MET_EIGEN_PLEK = Object.freeze({
  naam: 'verzoek.naam',
  email: 'verzoek.email',
  telefoon: 'verzoek.telefoon',
  rapportagetype: 'verzoek.metadata.propositie',
  rapportnummer: 'verzoek.metadata.rapportnummer',
  /* DRIE VELDEN DIE ER PER 7 DECEMBER BIJ KOMEN, omdat de route ze op hun
     eigen plek WEL bewaart en in `metadata.velden` niet. `organisatie` heet
     aan de ontvangende kant `bedrijf` — `notitieVan()` zet hem als eerste
     regel boven de notitie. `postcode` gaat via `bewaarIntakevelden()` naar
     het planbare leadveld waar de slotmotor zijn werkgebied uit haalt; zonder
     postcode geen werkgebied, dus geen adviseurs en geen tijden. */
  organisatie: 'verzoek.bedrijf',
  postcode: 'verzoek.postcode',
  huisnummer: 'verzoek.huisnummer',
  huisnummertoevoeging: 'verzoek.toevoeging',
});

/**
 * Bouwt het verzoeklichaam dat de leadroute verwacht.
 *
 * De volgorde van de velden volgt de gedocumenteerde routevolgorde:
 * herkomst, testcontext, bodygrens, honeypot (`metadata.company`),
 * tijdsdrempel (`elapsed_ms`), snelheidslimiet, validatie, opslag, melding.
 */
export function naarVerzoek(lead, {
  lead_type = 'contact', pagina, elapsedMs = 4200,
  /* HET NIVEAUDOSSIER, OPTIONEEL. Zonder dossier staat er `dossier: null` in
     het verzoek en geen half gevulde projectie: 'niet meegegeven' en 'leeg
     dossier' zijn twee verschillende antwoorden. */
  dossier = null,
  /* §50: "onderdrukking van echte notificaties". Dit veld VRAAGT die
     onderdrukking en legt vast dat wij het hebben gevraagd.
     ------------------------------------------------------------------------
     GEMETEN OP 7 DECEMBER 2026: DE ROUTE HONOREERT HEM NIET. Het woord
     `onderdruk_notificaties` komt in `route.ts` en in `contract.ts` NUL keer
     voor. De route bepaalt de uitvoeringsmodus SERVER-AUTORITATIEF uit de
     ondertekende kopregel `x-vibe-qa` (`bepaalContext()`), en leest met opzet
     niets uit het lichaam — `body.isTest` heeft daar geen enkel gezag. Een
     verzoek zonder geldige kopregel is dus PRODUCTIE: de lead wordt als echte
     lead vastgelegd en `meldWebsitelead()` stuurt de interne melding.

     DAT VERANDERT WAT EEN GECONTROLEERDE INTEGRATIETEST IS. Een synthetische
     testlead die met dit veld wordt aangeboden, is NIET geïsoleerd. Isolatie
     vereist een geldig, vers HMAC-token uit `QA_HARNESS_SECRET`, en dat
     geheim staat aan de dashboardkant. Dit veld blijft staan omdat het
     vastlegt wat wij hebben gevraagd, maar het is geen isolatiemiddel en mag
     nooit als zodanig worden gelezen. */
  onderdrukMeldingen = false,
  /* Staat deze registratie in een acceptatieproef? Dan hoort de ontvangende
     kant dat te kunnen zien zonder onze kopregels te hoeven kennen.
     Ook dit veld leest de route niet — zie hierboven. Het blijft in het
     lichaam staan als vastlegging aan ONZE kant en niet als afspraak. */
  acceptatie = false,
} = {}) {
  const v = lead.velden || {};
  /* ÉÉN BRON VOOR BEIDE PROJECTIES. `metadata.velden` en `metadata.herkomst`
     worden hieronder uit DEZELFDE invoer gemaakt, zodat de klasse in de ene
     niet iets anders kan zeggen dan de klasse in de andere. */
  const perVeld = Object.entries(v).map(([k, x]) => [k, {
    waarde: x?.waarde ?? null,
    herkomst: x?.herkomst ?? null,
    bron: x?.bron ?? null,
  }]);
  /* DE DRIE VRIJE TEKSTVELDEN, op de lengte die de route ze geeft. Zelf kappen
     en niet door `schoon()` laten kappen: dan staat de grens hier zichtbaar in
     plaats van onzichtbaar aan de andere kant van het netwerk. */
  const kap = (x, max) => (x === null || x === undefined || x === ''
    ? null : zonderPuntbrackets(x).slice(0, max));
  const rapportagetype = v.rapportagetype?.waarde || null;
  const herkomstUrl = v.herkomst_url?.waarde || null;

  return {
    lead_type: TOEGESTANE_SOORTEN.includes(lead_type) ? lead_type : 'contact',
    site: SITE,
    page_url: pagina || `${process.env.PUBLIEKE_BASIS || 'https://www.vibeenergy.nl'}/aanvraag`,
    /* `referrer` en `landing_page` LEEST DE ROUTE OP DIT NIVEAU. `referrer`
       blijft null zolang de keten hem niet kent — null is 'niet gemeten' en
       `page_url` invullen zou de pagina van het formulier als verwijzer
       opschrijven. De herkomst-URL is wél bekend en hoort bij `landing_page`. */
    referrer: null,
    landing_page: kap(herkomstUrl, 200),
    naam: v.naam?.waarde || null,
    email: v.email?.waarde || null,
    telefoon: v.telefoon?.waarde || null,
    /* `bedrijf` staat in de notitie bovenaan en in de leadtitel van soort
       `netcongestie`; de lead noemt hetzelfde veld `organisatie`. */
    bedrijf: kap(v.organisatie?.waarde, 120),
    /* HET PLANBARE ADRES — drie velden die de route via
       `bewaarIntakevelden()` als leadveld wegschrijft, en waar de slotmotor
       zijn werkgebied, zijn adviseurs en zijn tijden uit haalt. Alle drie
       komen als gemeten BAG-feit uit het rapportobject; zij worden NERGENS uit
       de adresregel terugontleed. De lengtes zijn die van de route: postcode
       8, huisnummer 12, toevoeging 12 (en die laatste houdt daar alleen
       letters, cijfers, spatie en streepje over). */
    postcode: kap(v.postcode?.waarde, 8),
    huisnummer: kap(v.huisnummer?.waarde, 12),
    toevoeging: kap(v.huisnummertoevoeging?.waarde, 12),
    /* `product` leest de route voor ELKE soort en `notitieVan()` zet hem als
       "Interesse: ..." in de notitie. Het rapportagetype is wat de aanvrager
       vroeg, dus dat is het product. */
    product: kap(rapportagetype, 60),
    /* `onderwerp` en `bericht` bestaan alleen voor soort `contact`; bij de
        andere soorten negeert de route ze. Zij gaan onvoorwaardelijk mee: een
        veld dat per soort verdwijnt zou hier een tweede soortenlijst
        betekenen, en de route heeft die al. */
    onderwerp: kap(rapportagetype ? `Rapportage-aanvraag — ${rapportagetype}` : 'Rapportage-aanvraag', 80),
    bericht: berichtVoorLead(lead),
    /* DE ATTRIBUTIEBAG, met de sleutels die `keurWebsitelead()` werkelijk
       leest. Alleen wat de keten MEET: de aanvraag kent een campagne en een
       herkomst-URL en geen utm_source, utm_medium, utm_term of utm_content.
       Die vier blijven dus weg in plaats van met een verzonnen waarde mee te
       reizen — `schoon()` maakt van een ontbrekende sleutel een lege tekst, en
       dat is precies het juiste antwoord. */
    attributie: {
      utm_campaign: kap(v.campagne?.waarde, 120),
      landing_page: kap(herkomstUrl, 200),
      last_touch_page: kap(herkomstUrl, 200),
    },
    metadata: {
      form_id: 'rapportage-aanvraag',
      propositie: v.rapportagetype?.waarde || null,
      herkomst_route: 'report-engine',
      elapsed_ms: elapsedMs,
      /* De honeypot. Leeg betekent: geen bot. Dit veld MOET meegestuurd worden
         en MOET leeg zijn; de route leest hem vóór de validatie. */
      company: '',
      rapport_id: lead.rapport_id,
      rapportnummer: v.rapportnummer?.waarde || null,
      signalen: lead.signalen || [],
      /* ======================================================================
         DE ZES ASSEN VAN §11 REIZEN MEE, en dat was een gat van dezelfde soort
         als de signalen eerder.
         ----------------------------------------------------------------------
         De lead DRAAGT de zes assen — commerciële relevantie, technische en
         financiële haalbaarheid, klantintentie, urgentie en datakwaliteit, elk
         met een eigen uitleg — en deze projectie liet ze vallen. Een verkoper
         die de lead in het CRM openslaat, zag dan de signalen wel en de
         kwalificatie niet, terwijl §11 juist die zes apart eist.

         ALLEEN DE WAARDE EN DE UITLEG GAAN MEE, niet het hele asobject: de
         herkomstklasse per as staat al in `herkomst` hieronder en een veld
         twee keer meesturen levert twee waarheden op die uiteen kunnen lopen.
         ==================================================================== */
      assen: lead.assen
        ? Object.fromEntries(Object.entries(lead.assen).map(([k, a]) => [k, {
          waarde: a.waarde,
          uitleg: a.uitleg,
        }]))
        : null,
      /* DE VELDEN MET HUN WAARDE, hun klasse EN hun bron. Zie
         VELDEN_MET_EIGEN_PLEK hierboven: de vijf die elders al hun waarde
         dragen, staan hier niet nog een keer. */
      velden: Object.fromEntries(
        perVeld.filter(([k]) => !Object.hasOwn(VELDEN_MET_EIGEN_PLEK, k))
      ),
      /* De herkomstklasse per veld reist mee. Een verkoper die niet ziet of
         een getal gemeten of afgeleid is, gaat het verkeerd gebruiken. Deze
         projectie draagt ALLE velden, ook de vijf hierboven: voor hen is dit
         de enige plek waar hun klasse staat. */
      herkomst: Object.fromEntries(perVeld.map(([k, x]) => [k, x.herkomst])),
      /* DE COMMERCIËLE STAND VAN HET DOSSIER — vijf van de twaalf CRM-functies
         van §50 die hier niet in stonden. Zie `dossierProjectie()`. */
      dossier: dossierProjectie(dossier),
      /* DEZE TWEE STAAN ER ALLEEN WANNEER ZE WAAR ZIJN. Een `false` in elk
         verzoek leest als 'wij hebben erover nagedacht'; afwezig is afwezig. */
      ...(onderdrukMeldingen ? { onderdruk_notificaties: true } : {}),
      ...(acceptatie ? { acceptatie: true } : {}),
    },
  };
}

/* ============================================================================
   WAT EEN leadId MAG ZIJN — EEN VORMTOETS EN GEEN WAARHEIDSTOETS
   ----------------------------------------------------------------------------
   Gemeten gat (B-10): `if (!body.leadId)` is een WAARHEIDSTOETS. Daardoor
   passeerde elke truthy waarde en maakte `String()` er daarna iets van dat
   geen identificatie is: `[]` werd de LEGE TEKST, `{}` werd '[object Object]',
   `true` werd 'true', `[1,2]` werd '1,2'. De lege tekst is het ergste geval,
   want precies die waarde werd geweigerd zodra de route hem zélf stuurde.

   DE VORM IS PER 7 DECEMBER 2026 GEMETEN, en hij blijft ruim toegestaan. De
   route geeft op het CRM-pad `leadId: rij.lead_id` terug, uit de
   databasefunctie `maak_website_lead()` — dus de sleutel die deze poort al
   las, staat er en heet zo. WELK FORMAAT die kolom heeft, is nog steeds
   ongemeten (dat staat in het databaseschema en niet in de route), en daarom
   weigert deze poort nog altijd alleen wat aantoonbaar geen identificatie KAN
   zijn — een lijst, een object, een booleaanse waarde, niets, een lege tekst,
   een getal dat geen getal is — en schrijft geen formaat voor dat wij niet
   kennen. Op het scaninbox-pad heet het veld `aanvraagId`, maar dat pad geldt
   alleen voor entiteit VIBEHOME (`INBOX_ENTITEITCODES`) en niet voor VIBE.

   0 EN -1 PASSEREN, en dat is een keuze met een reden. Zij werden tot nu toe
   geweigerd omdat 0 FALSY is en niet omdat hij misvormd is; dat is precies de
   verwarring tussen 'afwezig' en 'de waarde nul' die deze repository al eerder
   heeft gekost. Een eindpunt dat een numerieke sleutel teruggeeft, mag bij 0
   beginnen.
   ========================================================================== */
export function leesLeadId(ruw) {
  if (typeof ruw === 'string') {
    const tekst = ruw.trim();
    return tekst
      ? { ok: true, leadId: tekst }
      : { ok: false, soort: ruw === '' ? 'een lege tekst' : 'een tekst met alleen witruimte' };
  }
  if (typeof ruw === 'number') {
    return Number.isFinite(ruw)
      ? { ok: true, leadId: String(ruw) }
      : { ok: false, soort: `het getal ${String(ruw)}` };
  }
  if (ruw === undefined) return { ok: false, soort: 'niets' };
  if (ruw === null) return { ok: false, soort: 'null' };
  if (Array.isArray(ruw)) return { ok: false, soort: 'een lijst' };
  return { ok: false, soort: `een waarde van het soort ${typeof ruw}` };
}

/* ============================================================================
   HOE JE EEN LEADLIJST TELT — EN WAAROM DAT NIET `.length` IS
   ----------------------------------------------------------------------------
   Bevinding 19 had twee helften. De eerste is hieronder in `boek()` gedicht:
   een afgekeurde poging staat in `afgekeurd` en niet in `geregistreerd`, dus
   staat er geen rij meer in een lijst die 'geregistreerd' heet terwijl er geen
   lead was.

   DE TWEEDE HELFT ZAT BIJ DE LEZERS, en die is deze functie. Vier poorten
   telden RIJEN — `scripts/start.mjs` (controle 17), de twee browserreizen en
   `scripts/dev-server.mjs` (/toestand) — en geen van hen keek naar
   `uitkomst.ok`. Zolang de bron zelf scheidt, geeft rijen tellen hetzelfde
   antwoord; maar een poort die op die eigenschap van een ANDERE module leunt,
   meet haar niet. Zou er ooit weer een afgekeurde rij in die lijst belanden,
   dan tellen die vier hem weer mee en zegt de poort opnieuw "1 lead(s)
   vastgelegd" bij nul leads.

   ÉÉN TELLER VOOR ALLE LEZERS, en niet vier keer dezelfde filter: een tweede
   teller naast een bestaande wordt de zwakste, want hij erft geen verbetering.

   HET VERSCHIL TUSSEN 'GEEN METING' EN 'NUL' IS EXPLICIET. Een lijst die
   ontbreekt — een route die de projectie niet geeft, een server zonder deze
   route — levert `null`. Nul bevestigde leads levert `0`. Een poort die die
   twee door elkaar haalt, meldt een geslaagde nulmeting als een geslaagde
   meting van nul.
   ========================================================================== */
export function telBevestigd(rijen) {
  if (!Array.isArray(rijen)) return null;
  return rijen.filter((r) => r?.uitkomst?.ok === true).length;
}

/**
 * De succesbepaling. Dit is het hele contract.
 * @returns {{ok: boolean, leadId?: string, waarom?: string}}
 */
export function beoordeelAntwoord(httpOk, body) {
  if (!httpOk) return { ok: false, waarom: 'de leadroute gaf geen 2xx' };
  if (!body || typeof body !== 'object') return { ok: false, waarom: 'de leadroute gaf geen leesbaar antwoord' };
  if (body.ok !== true) return { ok: false, waarom: 'de leadroute antwoordde met ok !== true' };
  const id = leesLeadId(body.leadId);
  if (!id.ok) {
    return {
      ok: false,
      waarom: `de leadroute gaf als leadId ${id.soort}; dat is geen identificatie, `
        + 'dus de lead is niet duurzaam opgeslagen',
    };
  }
  return { ok: true, leadId: id.leadId };
}

/* ============================================================================
   DE STATUSDOORGIFTE — HET VERZOEKLICHAAM
   ----------------------------------------------------------------------------
   Gemeten gat (G-0524f894): `zetStatus()` muteerde uitsluitend een Map in dit
   proces, ook in livemodus. Alleen `registreer()` bouwde een verzoek en riep
   de verzendweg aan. De vier statuszettende opvolgacties legden dus een
   commerciële fase vast die geen enkel systeem buiten dit proces ooit ontving
   en die bij een herstart weg was.

   DE STATUSROUTE BESTAAT NIET, en dat is op 7 december 2026 gemeten in plaats
   van aangenomen. In de dashboardbron staat onder `app/api/public/site/lead/`
   uitsluitend `route.ts`; er is geen `status/`-route. De terugval
   `${LEAD_EINDPUNT}/status` wijst dus naar een pad dat niet bestaat, en een
   andere waarde in `LEAD_STATUS_EINDPUNT` zou naar een tweede niet-bestaand
   pad wijzen. Wat hier staat is daarmee een verzoek dat wij KUNNEN
   verantwoorden — welke lead, welke fase, waarvandaan, wanneer — en dat pas
   iets aflevert zodra die route aan de dashboardkant wordt gebouwd. De
   succesbepaling hergebruikt wat het leadcontract al afdwingt in plaats van
   een tweede waarheid te maken.

   DE lead_id GAAT MEE EN NIET ALLEEN HET rapport_id. Het rapport_id is ONZE
   sleutel; de ontvangende kant kent de lead onder het `leadId` dat zij zelf
   bij de registratie teruggaf. Een statusverzoek met alleen ons eigen nummer
   vraagt de andere kant om een vertaling die wij niet hebben gezien.
   ========================================================================== */
export function naarStatusVerzoek({ rapport_id, leadId, van, naar, op = null }) {
  return {
    site: SITE,
    lead_id: leadId,
    rapport_id,
    /* DE VORIGE FASE REIST MEE. Zonder haar is een doorgifte niet te
       controleren: de ontvangende kant kan dan niet zien of zij een stap mist. */
    van_status: van ?? null,
    naar_status: naar,
    op: op || new Date().toISOString(),
    herkomst_route: 'report-engine',
  };
}

/* ============================================================================
   DE SUCCESBEPALING VAN EEN STATUSDOORGIFTE
   ----------------------------------------------------------------------------
   Zij bouwt OP `beoordeelAntwoord()` en herhaalt haar niet. HTTP 200 is ook
   hier geen succes: alleen `ok === true` met een leesbare lead-identificatie
   telt, en die identificatie moet DEZELFDE lead zijn als degene die wij
   doorgaven — anders heeft de andere kant een fase van iemand anders verzet.

   DE ECHO VAN DE FASE, met het verschil tussen de drie standen expliciet:
     · het veld `status` ONTBREEKT          → geen echo; dat is geen mislukking,
                                              want wij kennen de vorm van die
                                              route niet en schrijven haar niet voor;
     · het veld staat er met `null`         → de route ANTWOORDT 'geen fase', en
                                              dat is niet de fase die wij vroegen;
     · het veld staat er met iets anders    → de route zette een andere fase.
   ========================================================================== */
export function beoordeelStatusAntwoord(httpOk, body, { leadId = null, naar = null } = {}) {
  const basis = beoordeelAntwoord(httpOk, body);
  if (!basis.ok) return basis;
  if (leadId !== null && basis.leadId !== leadId) {
    return {
      ok: false,
      waarom: `de statusroute bevestigde leadId '${basis.leadId}' terwijl deze lead hier `
        + `'${leadId}' is; dat is een andere lead en dus geen doorgifte van deze`,
    };
  }
  if (!Object.hasOwn(body, 'status')) {
    return { ok: true, leadId: basis.leadId, echo: null };
  }
  if (body.status !== naar) {
    return {
      ok: false,
      waarom: `de statusroute meldt fase ${body.status === null ? 'null' : `'${String(body.status)}'`} `
        + `terug en niet '${String(naar)}'`,
    };
  }
  return { ok: true, leadId: basis.leadId, echo: naar };
}

async function verstuurEcht(verzoek, idempotentie) {
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.LEAD_QA_HEADER) headers['X-Vibe-Qa'] = process.env.LEAD_QA_HEADER;
  if (idempotentie) headers['Idempotency-Key'] = idempotentie;
  const r = await fetch(EINDPUNT, { method: 'POST', headers, body: JSON.stringify(verzoek) });
  const body = await r.json().catch(() => null);
  return beoordeelAntwoord(r.ok, body);
}

/** De echte statusdoorgifte. Alleen deze aanroep is vervangbaar. */
async function verstuurStatusEcht(verzoek, idempotentie) {
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.LEAD_QA_HEADER) headers['X-Vibe-Qa'] = process.env.LEAD_QA_HEADER;
  if (idempotentie) headers['Idempotency-Key'] = idempotentie;
  const r = await fetch(STATUS_EINDPUNT, { method: 'POST', headers, body: JSON.stringify(verzoek) });
  const body = await r.json().catch(() => null);
  return beoordeelStatusAntwoord(r.ok, body, { leadId: verzoek.lead_id, naar: verzoek.naar_status });
}

/**
 * @param {{modus?: 'test'|'live', verstuur?: Function, verstuurStatus?: Function}} opties
 *   `verstuur` vervangt de leadaanroep, `verstuurStatus` die van de
 *   statusdoorgifte. Wie alleen `verstuur` meegeeft, krijgt voor BEIDE wegen
 *   dezelfde functie: een geïsoleerde omgeving die één weigerende verzendweg
 *   meegeeft, sluit daarmee ook de statusdoorgifte af en niet alleen de helft.
 */
/* ============================================================================
   DE VLAG `crm` — §57, ONDERDEEL VIER
   ----------------------------------------------------------------------------
   Dezelfde vorm als in `api/adapters/mail.js`, en met opzet dezelfde: drie
   modi (`test`, `live`, `uit`) in plaats van twee, de vlag VÓÓR `CRM_MODUS` en
   niet in de plaats ervan, en `uit` dat ook niets VASTLEGT. Een rij in
   `geregistreerd` is bewijs dat de keten een lead heeft aangeboden; een
   uitgeschakelde adapter heeft nooit iets aangeboden gekregen.

   WAAROM DE WEIGERING LANGS `boek()` GAAT. Die functie is de enige plek die
   boekt, voor beide modi, en zij zet een afgekeurde poging in `afgekeurd` —
   zonder persoonsgegeven, met het rapport_id en de reden. Een weigering die
   dat pad overslaat zou onzichtbaar zijn: `/api/intern/beheer/overzicht` leest
   precies die lijst om te kunnen zeggen OF er een poging was en waarom zij is
   afgekeurd, in plaats van alleen 'geen'. Daarom weigert `uit` met reden
   `vlag_uit` dóór `boek()` heen.
   ========================================================================== */
export const CRM_MODUS_UIT = 'uit';

export function maakCrmAdapter({ modus, verstuur, verstuurStatus } = {}) {
  const gevraagd = modus || (process.env.CRM_MODUS === 'live' ? 'live' : 'test');
  const gekozen = staatAan('crm') ? gevraagd : CRM_MODUS_UIT;
  /* ==========================================================================
     TWEE LIJSTEN, EN DAT IS DE HELE BEVINDING 19
     --------------------------------------------------------------------------
     `geregistreerd` droeg tot nu toe ELKE POGING, want de push stond VÓÓR de
     ok-controle. De succesbepaling keurde een HTTP 200 zonder leadId correct
     af, en de boekhouding negeerde haar uitspraak: er stond een rij in een
     lijst die `geregistreerd` heet terwijl er geen lead was. Vijf lezers
     tellen RIJEN in die lijst — scripts/start.mjs, de twee browsertests,
     scripts/dev-server.mjs en api/rapport/beheer.js — dus gaven beide
     faalgevallen "1 lead(s) vastgelegd" bij NUL leads.

     Daarom staan de afgekeurde pogingen in een EIGEN lijst. Dat neemt de
     oorzaak weg in plaats van vijf lezers te repareren: wie rijen telt, telt
     nu bevestigde leads.

     `afgekeurd` DRAAGT MET OPZET GEEN PERSOONSGEGEVEN — geen lead, geen
     verzoek, dus geen naam, e-mailadres of telefoonnummer. `verwijderAanvrager()`
     in scripts/qa/privacy/bewaarbeleid.mjs kent precies één CRM-bewaarplek
     (`crm.geregistreerd`); een tweede lijst met contactgegevens zou een plek
     maken die dat beleid niet kent, en dan is een verwijderingsverzoek stil
     onvolledig. Wat zij wel draagt is het rapport_id — dezelfde soort
     verwijzing als de statuskaart hieronder, en die staat al in BEWAARPLEKKEN.
     ======================================================================== */
  const geregistreerd = []; // ALLEEN bevestigde leads
  const afgekeurd = []; // pogingen die de succesbepaling afkeurde, zonder persoonsgegeven
  const statussen = new Map(); // rapport_id -> status
  /* ==========================================================================
     DE LEAD-IDENTIFICATIE VAN DE ONTVANGENDE KANT, APART BEWAARD
     --------------------------------------------------------------------------
     `statussen` houdt ONZE fase; deze kaart houdt het `leadId` dat de andere
     kant bij de registratie teruggaf. Zonder die sleutel is er geen
     statusdoorgifte mogelijk: het rapport_id is onze sleutel en niet de hare.

     WAAROM NIET SAMEN IN ÉÉN KAART met een objectwaarde: `status()` geeft de
     fase als TEKST terug, en `scripts/qa/privacy/bewaarbeleid.mjs` (regel 616
     en 619) leest die uitkomst zo — gemeten met een grep op `crm.status(` over
     de hele boom buiten node_modules. Eén kaart met een objectwaarde zou die
     lezer stil iets anders geven.

     DEZE KAART DRAAGT GEEN PERSOONSGEGEVEN — een rapport_id en een externe
     sleutel, dezelfde soort verwijzing als `statussen`. */
  const leadIds = new Map(); // rapport_id -> leadId van de ontvangende kant
  /* De idempotentiesleutel die hieronder al werd BEREKEND, wordt nu ook
     GERAADPLEEGD. Zie de toelichting bij `registreer()`. */
  const bevestigdPerSleutel = new Map(); // idempotentiesleutel -> uitkomst
  /* ==========================================================================
     WAT ER WERKELIJK NAAR BUITEN IS GEGAAN OVER EEN STATUS
     --------------------------------------------------------------------------
     Dezelfde reden als bij `geregistreerd` en `afgekeurd`: een laag die een
     fase verzet, hoort te kunnen aanwijzen WAT zij daarover naar buiten gaf en
     wat daarop terugkwam. Deze lijst draagt GEEN naam, e-mailadres of
     telefoonnummer — alleen het rapport_id, de externe leadsleutel, de twee
     fasen en de uitkomst. */
  const doorgiftes = [];
  const doorgegevenPerSleutel = new Map(); // doorgiftesleutel -> uitkomst
  /* ==========================================================================
     DE TELLER VAN DE NAGEBOOTSTE LEAD-IDENTIFICATIE — MONOTOON, EN WAAROM
     --------------------------------------------------------------------------
     De testadapter maakte zijn sleutel uit `geregistreerd.length + 1`. Dat is
     een LENGTE en geen teller: zodra `vergeet()` een lead opruimt, zakt de
     lengte en geeft de volgende registratie DEZELFDE identificatie terug.
     Gemeten in de opruimtoets: na `vergeet('L-6')` leverde de herkansing weer
     'test-1' op. Een leescontrole die vergelijkt of de bevestigde sleutel bij
     DEZE registratie hoort, kan die twee dan niet onderscheiden — en dat is
     precies de controle die een acceptatieproef uitvoert.

     DEZE TELLER LOOPT ALLEEN OMHOOG. `leeg()` zet hem met opzet NIET terug: een
     verse adapter begint bij 1, en binnen één adapter is een sleutel nooit
     hergebruikt. Zo blijft `assert.equal(rij.verzoek.lead_id, 'test-1')` in
     api/adapters/test/statusdoorgifte.test.mjs staan wat het was. */
  let nagebootsteTeller = 0;
  const versturen = verstuur || verstuurEcht;
  const versturenStatus = verstuurStatus || verstuur || verstuurStatusEcht;

  /** De enige lezer van de statuskaart. Afwezig is afwezig, en niet fase 0. */
  function huidigeStand(rapport_id) {
    return statussen.has(rapport_id) ? statussen.get(rapport_id) : null;
  }

  function sleutelVoor(rapport_id) {
    return `lead-${createHash('sha256').update(String(rapport_id)).digest('hex').slice(0, 24)}`;
  }

  /* ==========================================================================
     ÉÉN PLEK DIE BOEKT, VOOR BEIDE MODI
     --------------------------------------------------------------------------
     De testtak en de livetak hadden elk hun eigen push. Daar hoort maar één
     beslissing te staan: een tweede boekhouding naast een bestaande wordt de
     zwakste, want zij erft geen verbetering. Deze functie is die ene plek, en
     zij boekt NA de uitspraak van de succesbepaling en niet ervoor.
     ======================================================================== */
  function boek(lead, verzoek, idem, uit, adapter) {
    if (!uit.ok) {
      afgekeurd.push({
        rapport_id: lead?.rapport_id ?? null,
        idempotentie: idem,
        waarom: uit.waarom || 'de succesbepaling keurde het antwoord af zonder reden',
        tijd: new Date().toISOString(),
      });
      return { ...uit, adapter };
    }
    geregistreerd.push({ lead, verzoek, idempotentie: idem, uitkomst: uit, tijd: new Date().toISOString() });
    bevestigdPerSleutel.set(idem, uit);
    statussen.set(lead?.rapport_id, LEADSTATUS[0]);
    /* DE SLEUTEL VAN DE ONTVANGENDE KANT WORDT HIER BEWAARD en nergens anders:
       dit is de enige plek waar hij ons bereikt. */
    leadIds.set(lead?.rapport_id, uit.leadId);
    return { ...uit, adapter, id: uit.leadId };
  }

  function doorgifteSleutelVoor(rapport_id, naar) {
    return `status-${createHash('sha256').update(`${String(rapport_id)}|${String(naar)}`).digest('hex').slice(0, 24)}`;
  }

  /* ==========================================================================
     ÉÉN PLEK DIE EEN STATUSDOORGIFTE BOEKT, VOOR BEIDE MODI
     --------------------------------------------------------------------------
     Zelfde keuze als `boek()` hierboven, en om dezelfde reden: twee
     boekhoudingen voor één gebeurtenis lopen uiteen. Deze functie wordt alleen
     bereikt nadat `zetStatus()` de overgang heeft TOEGESTAAN — een geweigerde
     overgang gaat niet naar buiten, want er is niets om door te geven.
     ======================================================================== */
  async function geefStatusDoor(rapport_id, van, naar) {
    const leadId = leadIds.has(rapport_id) ? leadIds.get(rapport_id) : null;
    const idem = doorgifteSleutelVoor(rapport_id, naar);

    /* DE VLAG GELDT OOK VOOR DE STATUSDOORGIFTE. Zij is de tweede weg naar
       buiten in deze adapter; een vlag die alleen `registreer()` dekt zou een
       CRM dat 'uit' heet nog steeds statusverzoeken laten versturen. */
    if (gekozen === CRM_MODUS_UIT) {
      const uit = { ok: false, adapter: CRM_MODUS_UIT, verstuurd: false, waarom: weigering('crm') };
      doorgiftes.push({
        rapport_id, leadId, van: van ?? null, naar, idempotentie: idem,
        uitkomst: uit, verzoek: null, tijd: new Date().toISOString(),
      });
      return uit;
    }

    /* DEZELFDE FASE TWEE KEER DOORGEVEN IS ÉÉN DOORGIFTE. `magOvergaan()` staat
       blijven staan toe (`j <= i + 1`), dus zonder deze grendel zou een tweede
       aanroep met dezelfde fase een tweede verzoek naar buiten sturen. */
    const eerder = doorgegevenPerSleutel.get(idem);
    if (eerder) return { ...eerder, herhaling: true };

    if (leadId === null) {
      /* ZONDER DE SLEUTEL VAN DE ANDERE KANT IS ER GEEN DOORGIFTE. Dit is geen
         mislukte verzending maar een onmogelijke: er is niets verstuurd. */
      const uit = {
        ok: false,
        adapter: gekozen,
        verstuurd: false,
        waarom: `voor rapport_id '${String(rapport_id)}' is geen leadId van de ontvangende kant bekend; `
          + 'een statusverzoek met alleen onze eigen sleutel vraagt een vertaling die wij niet hebben gezien',
      };
      doorgiftes.push({ rapport_id, leadId: null, van: van ?? null, naar, idempotentie: idem, uitkomst: uit, verzoek: null, tijd: new Date().toISOString() });
      return uit;
    }

    const verzoek = naarStatusVerzoek({ rapport_id, leadId, van, naar });
    let uit;
    if (gekozen !== 'live') {
      /* De testadapter voert DEZELFDE logica uit: hij bouwt het verzoek, hij
         beoordeelt een antwoord en hij legt beide vast — hij verstuurt alleen
         niets. Daarom raakt hij `versturenStatus` NIET aan: een geïsoleerde
         omgeving meet dat haar verzendweg nul keer is aangeboden. */
      uit = {
        ...beoordeelStatusAntwoord(true, { ok: true, leadId, status: naar }, { leadId, naar }),
        adapter: 'test',
        verstuurd: false,
        eindpunt: STATUS_EINDPUNT,
      };
    } else {
      try {
        uit = { ...(await versturenStatus(verzoek, idem)), adapter: 'live', verstuurd: true, eindpunt: STATUS_EINDPUNT };
      } catch (e) {
        uit = { ok: false, adapter: 'live', verstuurd: false, eindpunt: STATUS_EINDPUNT, waarom: String(e?.message || e) };
      }
    }
    doorgiftes.push({ rapport_id, leadId, van: van ?? null, naar, idempotentie: idem, uitkomst: uit, verzoek, tijd: new Date().toISOString() });
    /* ALLEEN EEN GESLAAGDE DOORGIFTE GRENDELT. Anders was een herkansing na een
       storing voorgoed weg — dezelfde afweging als bij `registreer()`. */
    if (uit.ok) doorgegevenPerSleutel.set(idem, uit);
    return uit;
  }

  /* ==========================================================================
     DE OPRUIMING — ÉÉN LEAD UIT ALLE PLEKKEN VAN DEZE ADAPTER
     --------------------------------------------------------------------------
     `leeg()` wist ALLES en is daarmee geen opruiming van een acceptatieproef:
     wie één proeflead weghaalt, hoort de rest van de boekhouding te houden.
     Deze functie haalt dat ene rapport_id uit elke plek die deze adapter
     heeft — en dat zijn ze allemaal, want ze staan hier bij elkaar.

     DE IDEMPOTENTIEGRENDEL GAAT MEE WEG, en dat is de helft die je vergeet.
     Bleef `bevestigdPerSleutel` staan, dan bevestigde de sleutel na het
     opruimen nog een lead die niet meer bestaat, en kreeg een herkansing
     `herhaling: true` met een leadId waar niets achter zit.

     ZIJ RAAKT GEEN ANDERE LEAD AAN. Dat staat hier omdat het de enige reden
     is dat deze functie naast `leeg()` bestaat.

     ZIJ STAAT IN DE CLOSURE EN NIET IN HET OBJECTLITERAAL, zodat
     `vergeetAanvrager()` haar kan aanroepen zonder `this` — een adapter die
     wordt gedestructureerd zou daar anders omvallen.
     ======================================================================== */
  function vergeetRapportage(rapport_id) {
    const sleutel = sleutelVoor(rapport_id);
    const telling = {
      geregistreerd: 0, afgekeurd: 0, doorgiftes: 0, status: false, leadId: false,
    };
    for (let i = geregistreerd.length - 1; i >= 0; i -= 1) {
      if (geregistreerd[i].lead?.rapport_id === rapport_id) {
        geregistreerd.splice(i, 1);
        telling.geregistreerd += 1;
      }
    }
    for (let i = afgekeurd.length - 1; i >= 0; i -= 1) {
      if (afgekeurd[i].rapport_id === rapport_id) {
        afgekeurd.splice(i, 1);
        telling.afgekeurd += 1;
      }
    }
    for (let i = doorgiftes.length - 1; i >= 0; i -= 1) {
      if (doorgiftes[i].rapport_id === rapport_id) {
        doorgegevenPerSleutel.delete(doorgiftes[i].idempotentie);
        doorgiftes.splice(i, 1);
        telling.doorgiftes += 1;
      }
    }
    telling.status = statussen.delete(rapport_id);
    telling.leadId = leadIds.delete(rapport_id);
    const sleutelWeg = bevestigdPerSleutel.delete(sleutel);
    const iets = telling.geregistreerd > 0 || telling.afgekeurd > 0 || telling.doorgiftes > 0
      || telling.status || telling.leadId || sleutelWeg;
    return {
      ...telling,
      idempotentiesleutel: sleutelWeg,
      ok: iets,
      rapport_id,
      waarom: iets ? null : `dit CRM had voor rapport_id '${String(rapport_id)}' niets om op te ruimen`,
    };
  }

  return {
    modus: gekozen,
    get geregistreerd() { return geregistreerd; },
    get afgekeurd() { return afgekeurd; },
    get doorgiftes() { return doorgiftes; },
    leeg() {
      geregistreerd.length = 0;
      afgekeurd.length = 0;
      doorgiftes.length = 0;
      statussen.clear();
      leadIds.clear();
      bevestigdPerSleutel.clear();
      doorgegevenPerSleutel.clear();
    },

    async registreer(lead, opties = {}) {
      /* DE LICHAAMSGRENS WORDT IN BEIDE MODI TOEGEPAST, en dat is de hele
         reden dat hij hier staat en niet in de livetak. De route weigert een
         lichaam boven 20.000 bytes met HTTP 400 en schrijft dan NIETS; zou de
         verkleining alleen live gebeuren, dan zag geen enkel harnas haar en
         was de eerste echte aanvraag met een gevuld dossier de ontdekking. */
      const klein = verkleinVerzoek(naarVerzoek(lead, opties));
      const verzoek = klein.verzoek;
      const idem = sleutelVoor(lead?.rapport_id);

      /* ======================================================================
         DE IDEMPOTENTIE WORDT HIER GEBRUIKT EN NIET ALLEEN MEEGESTUURD
         ----------------------------------------------------------------------
         Gemeten gat (B-09): deze sleutel ging als `Idempotency-Key` mee naar
         de route, maar de adapter raadpleegde hem nooit zelf. Twee aanroepen
         voor hetzelfde rapport_id leverden twee rijen met DEZELFDE sleutel en
         twee verschillende leadId's op — de ontdubbeling was volledig
         uitbesteed aan een eindpunt waar deze repository geen toegang tot
         heeft, en in testmodus was zij daarmee aantoonbaar afwezig.

         EN DAT UITBESTEDEN WERKTE OOK NIET, zo bleek op 7 december 2026: de
         route LEEST de kopregel `Idempotency-Key` nul keer. Zij rekent haar
         eigen sleutel over de INHOUD van de lead — e-mailadres, soort,
         product, postcode, huisnummer, toevoeging, onderwerp, bericht,
         antwoorden en interesses — en geeft `hergebruikt: true` terug bij een
         herhaling. Twee ontdubbelingen naast elkaar dus, met verschillende
         sleutels, en dat is hier geen probleem maar wel iets om te weten: de
         onze dekt 'dezelfde rapportage opnieuw aanbieden' binnen dit proces,
         die van de route dekt 'dezelfde inhoud opnieuw ontvangen' over
         processen heen. Daarom mag `bericht` niets dragen wat per poging
         verschilt; zie `berichtVoorLead()`. De kopregel blijft meegaan omdat
         hij niets kost en een volgende versie van die route hem kan gaan
         lezen — maar hij is geen werkzaam bestanddeel.

         EEN AFGEKEURDE POGING BLOKKEERT NIETS. Alleen een BEVESTIGDE lead
         wordt teruggegeven; anders was een herkansing na een storing voorgoed
         weg, en dat is geen ontdubbeling maar gegevensverlies.
         ==================================================================== */
      const eerder = bevestigdPerSleutel.get(idem);
      if (eerder) {
        return { ...eerder, adapter: gekozen, id: eerder.leadId, herhaling: true };
      }

      /* DE VLAG, NA DE IDEMPOTENTIE EN VÓÓR ELKE VERZENDWEG. Na de
         idempotentie, omdat een al bevestigde lead een FEIT is dat niet
         verdwijnt doordat iemand de vlag omzet; vóór de verzendweg, omdat
         `uit` betekent dat er niets naar buiten gaat. */
      if (gekozen === CRM_MODUS_UIT) {
        return boek(lead, verzoek, idem, { ok: false, waarom: weigering('crm') }, CRM_MODUS_UIT);
      }

      if (gekozen !== 'live') {
        /* De testadapter voert DEZELFDE logica uit. Hij bouwt het verzoek, hij
           beoordeelt een antwoord, hij houdt de status bij — hij verstuurt
           alleen niets. Dat is het verschil tussen een testadapter en een mock
           die alleen `{ok:true}` teruggeeft. En hij boekt langs DEZELFDE
           `boek()` als de livetak, dus de ok-controle staat ook hier vóór de
           push. */
        nagebootsteTeller += 1;
        const nagebootst = beoordeelAntwoord(true, { ok: true, leadId: `test-${nagebootsteTeller}` });
        return boek(lead, verzoek, idem, nagebootst, 'test');
      }

      try {
        /* DE BOEKHOUDING VOLGT DE SUCCESBEPALING EN GAAT NIET VOOR HAAR UIT.
           Dit was regel 148: de push stond vóór de ok-controle. */
        return boek(lead, verzoek, idem, await versturen(verzoek, idem), 'live');
      } catch (e) {
        return boek(lead, verzoek, idem, { ok: false, waarom: String(e?.message || e) }, 'live');
      }
    },

    /* ========================================================================
       EEN STATUSOVERGANG — EN EEN AFWEZIGE STAND IS GEEN FASE 0
       ------------------------------------------------------------------------
       Gemeten gat (bevinding 20): hier stond `statussen.get(id) || LEADSTATUS[0]`.
       Een AFWEZIGE stand las daardoor als de EERSTE stand, en vanaf fase 0
       keurt `magOvergaan()` de stap naar fase 1 goed. Gevolg: een lead die
       nooit is geregistreerd ging vooruit, en ook een lead wiens registratie
       door de succesbepaling was AFGEKEURD — want dan wordt de stand met opzet
       niet gezet, en vulde deze regel het gat weer op. Gemeten uitkomst:
       `→RAPPORTAGE_GELEVERD` met nul geregistreerde leads.

       Twee lezers van dezelfde kaart spraken elkaar tegen: `status()` antwoordde
       eerlijk `null` en `zetStatus()` verzon fase 0. Nu leest één functie de
       kaart — `huidigeStand()` — en zegt afwezig ook afwezig.

       EN SINDS G-0524f894 GAAT DE FASE OOK NAAR BUITEN
       ------------------------------------------------------------------------
       Deze functie muteerde uitsluitend de kaart hierboven, ook in livemodus.
       Nu levert zij bij een TOEGESTANE overgang een `doorgifte` mee: de belofte
       van het statusverzoek naar de ontvangende kant.

       WAAROM EEN BELOFTE EN GEEN `await`. Deze functie is SYNCHROON en wordt zo
       gebruikt — `api/test/crm-naad.test.mjs` en `api/test/rapportketen.test.mjs`
       lezen `.ok` en `.van` rechtstreeks uit de uitkomst. Haar asynchroon maken
       zou die lezers stil een belofte geven waar zij een object verwachten, en
       dan leest `.ok` als `undefined` en dus als onwaar. De lokale overgang is
       daarom nog steeds meteen klaar; wie de doorgifte wil meewegen, wacht op
       `uitkomst.doorgifte`. `api/rapport/opvolging.js · doeCrm()` doet dat.

       DE BELOFTE WEIGERT NOOIT. Een aanroeper die haar niet opwacht, mag geen
       onafgevangen afwijzing veroorzaken; de uitkomst draagt haar mislukking in
       `ok` en `waarom`, en `doorgiftes` houdt haar ook zonder opwachten vast.
       ====================================================================== */
    zetStatus(rapport_id, naar) {
      const van = huidigeStand(rapport_id);
      if (van === null) {
        const afgewezen = afgekeurd.find((a) => a.rapport_id === rapport_id);
        return {
          ok: false,
          onbekend: true,
          waarom: afgewezen
            ? `voor rapport_id '${String(rapport_id)}' is de registratie afgekeurd (${afgewezen.waarom}); `
              + 'er is geen lead om vooruit te zetten'
            : `dit CRM kent voor rapport_id '${String(rapport_id)}' geen bevestigde lead; `
              + 'een beginstand aannemen zou een lead vooruit zetten die hier niet bestaat',
        };
      }
      if (!magOvergaan(van, naar)) {
        return { ok: false, waarom: `overgang van ${van} naar ${naar} is niet toegestaan` };
      }
      statussen.set(rapport_id, naar);
      return {
        ok: true,
        van,
        naar,
        doorgifte: geefStatusDoor(rapport_id, van, naar),
      };
    },

    status(rapport_id) { return huidigeStand(rapport_id); },
    /** De externe sleutel van deze lead, of `null` als die er niet is. */
    leadIdVan(rapport_id) { return leadIds.has(rapport_id) ? leadIds.get(rapport_id) : null; },

    /* ========================================================================
       DE LEESCONTROLE — WAT STAAT ER WERKELIJK OVER DEZE LEAD
       ------------------------------------------------------------------------
       Gemeten gat (G-3f6ecb47): INT-01 belooft een acceptatie met "leescontrole,
       opruiming en onderdrukte notificaties", en het adapteroppervlak was
       `modus, geregistreerd, afgekeurd, doorgiftes, leeg, registreer, zetStatus,
       status, leadIdVan` — geen lees-, verwijder- of archieffunctie. Dat deel
       van het requirement was uitsluitend een etiket.

       EEN WEIGERING IS GEEN LEGE LEAD. Een onbekend rapport_id levert
       `ok: false` met de reden, en een AFGEKEURDE registratie levert die reden
       terug en niet 'onbekend' — dezelfde scheiding die `zetStatus()` al maakt.

       ZIJ GEEFT GEEN PERSOONSGEGEVEN TERUG, en dat is geen netheid: zou deze
       uitkomst naam, e-mailadres of telefoonnummer dragen, dan was er een
       tweede weg waarlangs die gegevens een log of een scherm bereiken dat
       `verwijderAanvrager()` in scripts/qa/privacy/bewaarbeleid.mjs niet kent.
       Wat zij wél geeft, is WELKE velden er staan — want dat is de vraag van
       een leescontrole: is de lead volledig aangekomen.
       ====================================================================== */
    lees(rapport_id) {
      const rij = geregistreerd.find((r) => r.lead?.rapport_id === rapport_id);
      if (!rij) {
        const afgewezen = afgekeurd.find((a) => a.rapport_id === rapport_id);
        return afgewezen
          ? {
            ok: false,
            afgekeurd: true,
            rapport_id,
            waarom: `voor rapport_id '${String(rapport_id)}' is de registratie afgekeurd (${afgewezen.waarom})`,
          }
          : {
            ok: false,
            afgekeurd: false,
            rapport_id,
            waarom: `dit CRM kent voor rapport_id '${String(rapport_id)}' geen bevestigde lead`,
          };
      }
      return {
        ok: true,
        rapport_id,
        leadId: rij.uitkomst?.leadId ?? null,
        status: huidigeStand(rapport_id),
        geregistreerd_op: rij.tijd,
        idempotentie: rij.idempotentie,
        adapter: gekozen,
        /* ALLEEN DE NAMEN. Zie de toelichting hierboven. */
        velden: Object.keys(rij.verzoek?.metadata?.velden || {})
          .concat(Object.keys(VELDEN_MET_EIGEN_PLEK).filter((k) => rij.verzoek?.metadata?.herkomst
            && Object.hasOwn(rij.verzoek.metadata.herkomst, k)))
          .sort(),
        signalen: rij.verzoek?.metadata?.signalen || [],
        /* De projectie van het dossier zoals zij is meegestuurd, of `null` als
           er geen dossier bij deze registratie zat. */
        dossier: rij.verzoek?.metadata?.dossier ?? null,
        doorgiftes: doorgiftes.filter((d) => d.rapport_id === rapport_id).length,
      };
    },

    /* ========================================================================
       DE OPRUIMING — ÉÉN LEAD UIT ALLE PLEKKEN VAN DEZE ADAPTER
       ------------------------------------------------------------------------
       `leeg()` wist ALLES en is daarmee geen opruiming van een acceptatieproef:
       wie één proeflead weghaalt, hoort de rest van de boekhouding te houden.
       Deze functie haalt dat ene rapport_id uit elke plek die deze adapter
       heeft — en dat zijn ze allemaal, want ze staan hier bij elkaar.

       DE IDEMPOTENTIEGRENDEL GAAT MEE WEG, en dat is de helft die je vergeet.
       Bleef `bevestigdPerSleutel` staan, dan bevestigde de sleutel na het
       opruimen nog een lead die niet meer bestaat, en kreeg een herkansing
       `herhaling: true` met een leadId waar niets achter zit.

       ZIJ RAAKT GEEN ANDERE LEAD AAN. Dat staat hier omdat het de enige reden
       is dat deze functie naast `leeg()` bestaat.
       ====================================================================== */
    /* EEN VERWIJZING NAAR DE FUNCTIE IN DE CLOSURE EN GEEN METHODE MET `this`.
       `vergeetAanvrager()` hieronder roept haar aan; met `this.vergeet()` zou
       die aanroep breken zodra iemand de adapter destructureert — en dat doet
       `verwijderAanvrager()` in bewaarbeleid.mjs met `adapters.crm`. */
    vergeet: vergeetRapportage,

    /* ========================================================================
       §22 · ÉÉN PERSOON UIT ALLE PLEKKEN VAN DEZE ADAPTER
       ------------------------------------------------------------------------
       `vergeet()` hierboven gaat over ÉÉN RAPPORTAGE en is de opruiming van een
       acceptatieproef. Een AVG-verwijderingsverzoek gaat over een PERSOON, en
       die kan twee panden hebben laten doorrekenen — zie de toelichting bij
       `aanvragerSleutel()` in scripts/qa/privacy/bewaarbeleid.mjs. Een
       verwijdering per rapport_id kent die tweede aanvraag niet, want zij vindt
       het verband niet: dat zit in de lead, en de lead zit hier.

       DEZE FUNCTIE IS DE NAAD DIE `bewaarbeleid.mjs` ZELF HEEFT OPGESCHREVEN.
       Daar stond, letterlijk: *"mail.js en crm.js horen een eigen
       vergeet(email) te krijgen"*, en zolang die er niet was, SPLICEDE die laag
       `geregistreerd` van buiten — een getter die de levende array teruggeeft.
       Dat werkte en kon niet weten wat er NOG in deze closure staat:
       `statussen`, `leadIds`, `bevestigdPerSleutel` en de twee
       doorgiftekaarten. Vandaar dat zelfs een geslaagde verwijdering daar als
       ONVOLLEDIG kon lezen.

       ZIJ ZOEKT OP RAPPORT_ID ÉN OP NAALD, en de twee vullen elkaar aan:
       `geregistreerd` draagt de lead met naam, e-mailadres, telefoonnummer en
       organisatie; `afgekeurd`, `doorgiftes` en de kaarten dragen uitsluitend
       een rapport_id. Elk rapport_id dat via een naald wordt gevonden, gaat
       daarna door `vergeet()` — dus langs de ene plek die ALLE plekken van deze
       adapter kent, in plaats van die lijst hier een tweede keer op te
       schrijven.

       EEN LEGE OPDRACHT WIST NIETS, dezelfde grens als in de mailadapter.
       ====================================================================== */
    vergeetAanvrager({ email = null, naalden = [], rapportIds = [] } = {}) {
      const zoek = [email, ...(Array.isArray(naalden) ? naalden : [naalden])]
        .filter((n) => typeof n === 'string' && n.trim().length > 0)
        .map((n) => n.trim().toLowerCase());
      const opgegeven = (Array.isArray(rapportIds) ? rapportIds : [rapportIds]).filter(Boolean);
      if (zoek.length === 0 && opgegeven.length === 0) {
        return {
          ok: false,
          waarom: 'er is geen e-mailadres, geen naald en geen rapport_id meegegeven; een verwijdering '
            + 'zonder zoekterm wist alles of niets, en beide zijn fout',
          gevonden: [], opgeruimd: [], resterend: null,
        };
      }
      const raakt = (waarde) => {
        if (zoek.length === 0) return false;
        let tekst;
        try { tekst = JSON.stringify(waarde ?? null).toLowerCase(); } catch { return false; }
        return zoek.some((n) => tekst.includes(n));
      };

      /* 1 · WELKE RAPPORTAGES HOREN BIJ DEZE PERSOON. Alleen `geregistreerd`
             draagt het verband; de andere plekken dragen een verwijzing. */
      const doelen = new Set(opgegeven);
      for (const rij of geregistreerd) {
        if (raakt(rij.lead) || raakt(rij.verzoek)) doelen.add(rij.lead?.rapport_id);
      }

      /* 2 · EN DAN LANGS `vergeet()`, de plek die alle plekken kent. */
      const opgeruimd = [];
      for (const id of [...doelen].filter((x) => x !== undefined && x !== null)) {
        opgeruimd.push(vergeetRapportage(id));
      }

      /* 3 · DE NAMETING, over elke plek van deze adapter en op de volle
             inhoud. Zonder deze stap is 'gewist' een belofte. */
      const resterend = [];
      for (const [i, rij] of geregistreerd.entries()) {
        if (raakt(rij) || doelen.has(rij.lead?.rapport_id)) {
          resterend.push({ waar: 'crm.geregistreerd', index: i });
        }
      }
      for (const [i, rij] of afgekeurd.entries()) {
        if (raakt(rij) || doelen.has(rij.rapport_id)) resterend.push({ waar: 'crm.afgekeurd', index: i });
      }
      for (const [i, rij] of doorgiftes.entries()) {
        if (raakt(rij) || doelen.has(rij.rapport_id)) resterend.push({ waar: 'crm.doorgiftes', index: i });
      }
      for (const id of doelen) {
        if (statussen.has(id)) resterend.push({ waar: 'crm.statussen', rapport_id: id });
        if (leadIds.has(id)) resterend.push({ waar: 'crm.leadIds', rapport_id: id });
        if (bevestigdPerSleutel.has(sleutelVoor(id))) {
          resterend.push({ waar: 'crm.bevestigdPerSleutel', rapport_id: id });
        }
      }
      return {
        ok: resterend.length === 0,
        naalden: zoek.length,
        gevonden: [...doelen],
        opgeruimd,
        resterend,
        waarom: resterend.length === 0 ? null
          : `${resterend.length} plek(ken) in deze adapter dragen de persoon of zijn rapportage nog`,
      };
    },
  };
}

/* ============================================================================
   DE ACCEPTATIEPROCEDURE — VIER CONTROLES, EN DE GRENDEL VOOR LIVEMODUS
   ----------------------------------------------------------------------------
   §50 vraagt: "Bereid gecontroleerde echte integratieacceptatie voor, inclusief
   leescontrole, verwijdering of archivering en onderdrukking van echte
   notificaties." En sluit af met: "Maak geen live records aan."

   Die twee eisen samen bepalen de vorm. De procedure is VOLLEDIG LOKAAL
   uitvoerbaar op de testadapter — dat is wat 'voorbereid' betekent — en in
   livemodus WEIGERT zij zonder een benoemde opdracht. Niet omdat livemodus
   verboden is, maar omdat een proef die daar zonder opdracht loopt, precies het
   live record maakt dat §50 uitsluit. De opdracht is een TEKST en geen vlag: er
   hoort te staan wie hem gaf.

   DE VIER STAPPEN, in deze orde, en elk met zijn eigen uitkomst:
     1. registreren     — de lead aanbieden, met het verzoek om onderdrukking
     2. leescontrole    — staat hij er, met de velden die wij stuurden
     3. statusdoorgifte — beweegt de fase, en komt dat terug
     4. opruimen        — de proeflead weer weg, uit elke plek

   WAT OP 7 DECEMBER 2026 IS GEMETEN, en het voorbehoud daarmee SCHERPER maakt
   in plaats van kleiner: de route honoreert `onderdruk_notificaties` NIET —
   het woord komt in haar broncode nul keer voor — en zij kent geen
   verwijderroute. De enige isolatie die zij kent, is de ondertekende kopregel
   `x-vibe-qa` uit `QA_HARNESS_SECRET`, en die bepaalt serverzijdig of de lead
   als test wordt weggeschreven. Stap 4 ruimt dus op wat DEZE adapter bewaart
   en kan aan de andere kant niets opruimen; de uitkomst draagt dat voorbehoud
   mee, zodat een groene proef niet als 'het record is aan de andere kant weg'
   leest.
   ========================================================================== */
export const ACCEPTATIE_VOORBEHOUD =
  'Deze proef meet de adapterkant. GEMETEN aan de ontvangende route: zij leest '
  + 'onderdruk_notificaties niet en kent geen verwijderroute; isolatie loopt daar uitsluitend via de '
  + 'ondertekende kopregel x-vibe-qa. Stap 4 ruimt op wat deze adapter bewaart, niet wat de andere '
  + 'kant bewaart.';

export async function acceptatieproef(adapter, {
  lead, dossier = null, opdracht = null, naar = LEADSTATUS[1],
} = {}) {
  const stappen = [];
  const basis = {
    adapter: adapter?.modus ?? null,
    opdracht,
    onderdruk_notificaties: true,
    voorbehoud: ACCEPTATIE_VOORBEHOUD,
  };
  if (!adapter || typeof adapter.registreer !== 'function') {
    return { ...basis, ok: false, stappen, waarom: 'er is geen CRM-adapter meegegeven' };
  }
  if (!lead?.rapport_id) {
    return { ...basis, ok: false, stappen, waarom: 'een acceptatieproef zonder lead met rapport_id meet niets' };
  }
  if (adapter.modus === 'live' && !(typeof opdracht === 'string' && opdracht.trim().length >= 2)) {
    return {
      ...basis,
      ok: false,
      stappen,
      waarom: 'deze adapter staat in livemodus en er is geen benoemde opdracht meegegeven. §50 sluit '
        + 'af met "Maak geen live records aan"; een proef die hier zonder opdracht loopt, maakt er een. '
        + 'Geef `opdracht` mee met de naam van wie hem gaf.',
    };
  }
  if (typeof adapter.lees !== 'function' || typeof adapter.vergeet !== 'function') {
    return {
      ...basis,
      ok: false,
      stappen,
      waarom: 'deze adapter kent geen lees() of vergeet(); zonder die twee is er geen leescontrole en '
        + 'geen opruiming, en dan is de proef een etiket',
    };
  }

  const id = lead.rapport_id;
  const opties = { dossier, onderdrukMeldingen: true, acceptatie: true };
  const verzoek = naarVerzoek(lead, opties);

  /* 1 · REGISTREREN. */
  const een = await adapter.registreer(lead, opties);
  stappen.push({
    stap: 'registreren',
    ok: een.ok === true,
    waarom: een.ok === true ? null : (een.waarom || 'de registratie is afgekeurd zonder reden'),
    leadId: een.leadId ?? null,
    verzoek,
  });

  /* 2 · LEESCONTROLE. Alleen wanneer er iets te lezen valt; een leescontrole op
     een afgekeurde registratie meet de afkeuring en niet de leesweg. */
  if (een.ok === true) {
    const gelezen = adapter.lees(id);
    const zelfdeLead = gelezen.ok === true && gelezen.leadId === (een.leadId ?? null);
    stappen.push({
      stap: 'leescontrole',
      ok: zelfdeLead,
      waarom: gelezen.ok !== true
        ? (gelezen.waarom || 'de leescontrole gaf geen reden')
        : (zelfdeLead ? null : `de leescontrole gaf leadId '${gelezen.leadId}' terug en niet '${een.leadId}'`),
      velden: gelezen.velden ?? null,
      dossier_meegestuurd: gelezen.dossier !== null && gelezen.dossier !== undefined,
    });

    /* 3 · STATUSDOORGIFTE. */
    const gezet = adapter.zetStatus(id, naar);
    const dg = gezet.ok === true && gezet.doorgifte ? await gezet.doorgifte : null;
    stappen.push({
      stap: 'statusdoorgifte',
      ok: gezet.ok === true && (dg === null || dg.ok === true),
      waarom: gezet.ok !== true
        ? (gezet.waarom || 'de overgang is geweigerd zonder reden')
        : (dg && dg.ok !== true ? (dg.waarom || 'de doorgifte mislukte zonder reden') : null),
      van: gezet.van ?? null,
      naar,
      /* `null` BETEKENT HIER 'DEZE ADAPTER KENT GEEN DOORGIFTE' en niet 'de
         doorgifte mislukte'. Zie `doeCrm()` in api/rapport/opvolging.js. */
      doorgifte: dg ? { ok: dg.ok === true, verstuurd: dg.verstuurd === true } : null,
    });
  }

  /* 4 · OPRUIMEN. Dit gebeurt ALTIJD, ook na een mislukte stap: een proef die
     bij een fout zijn eigen lead laat staan, vervuilt de volgende proef. */
  const weg = adapter.vergeet(id);
  const moestWeg = een.ok === true || weg.afgekeurd > 0;
  stappen.push({
    stap: 'opruimen',
    ok: moestWeg ? weg.ok === true : true,
    waarom: moestWeg && weg.ok !== true ? weg.waarom : null,
    weggehaald: weg,
    /* DE NAMETING, en niet de belofte van `vergeet()` zelf. */
    nog_leesbaar: adapter.lees(id).ok === true,
  });

  return {
    ...basis,
    rapport_id: id,
    ok: stappen.every((s) => s.ok === true) && stappen.length === 4,
    stappen,
    waarom: null,
  };
}
