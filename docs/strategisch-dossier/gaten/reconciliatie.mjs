/* ============================================================================
   §11 — DE 47 OVERGEDRAGEN GATEN DEFINITIEF RECONCILIËREN
   ----------------------------------------------------------------------------
   De oplevering van 5 december 2026 sloot 303 gaten af als 213 opgelost, 17
   dubbel, 4 niet van toepassing, 22 extern geblokkeerd en 47
   BELEGD_BIJ_ANDER_PAKKET. §11 is over die laatste 47 onomwonden:

     *"De status BELEGD_BIJ_ANDER_PAKKET is geen definitieve eindstatus."*

   DE VRAAG IS NIET MEER WIE HET DOET MAAR OF HET IS GEBEURD. De elf pakketten
   waarnaar die 47 zijn doorgeschoven, zijn samengevoegd. Een gat dat als
   'belegd' is afgevoerd en waarvan het pakket is gemerged, is daarmee nog geen
   werkende functionaliteit — en §11 noemt stap 4 apart: *"Controleer of de
   functionaliteit daadwerkelijk werkt."*

   ──────────────────── WAT DEZE MODULE IS, EN WAT ZIJ NIET IS ────────────────
   Zij is de HOOGSTE LAAG boven `verantwoording.mjs`: haar regels gaan voor op
   de nameting, op de §26-tabel en op de ronde-3-set, om dezelfde reden waarom
   de nameting voorgaat op een ronde — een meting van vandaag verslaat een
   verwijzing van gisteren.

   Zij REPAREERT GEEN IMPLEMENTATIEBESTAND. Van de 47 is er geen enkele in deze
   ronde door dít pakket gedicht; wat hier gebeurt is meten, herclassificeren en
   de poort zo zetten dat een overdracht niet meer als eindstand kan wegvallen.
   Wat open bleef, staat als bevinding in het verslag met zijn pad erbij.

   ───────────────────── DE VIER EINDSTANDEN, EN DE VIJFDE ────────────────────
   §11 geeft precies vier eindstanden: aantoonbaar opgelost, dubbel MET
   VERWIJZING, niet van toepassing MET ONDERBOUWING, en aantoonbaar extern
   geblokkeerd. BELEGD is er geen van, en ZELF_UITVOERBAAR_OPEN ook niet.

   DAT LAATSTE IS GEEN GEBREK IN DEZE MODULE MAAR HAAR UITKOMST. 39 van de 47
   zijn in deze sessie opnieuw op de code gemeten en hun gebrek staat er nog —
   gemeten door de sonde die bij elke regel hoort, niet uit een document
   gelezen. Die 39 als 'opgelost' of 'niet van toepassing' wegschrijven zou de
   administratieve afsluiting zijn die §1 verbiedt, en §32 zegt het nog een keer:
   *"Geen algemene PASS wanneer zelfstandig oplosbare essentiële functionaliteit
   ontbreekt."* Zij gaan daarom naar ZELF_UITVOERBAAR_OPEN — een klasse die
   `verantwoording.mjs` al had, dus geen nieuwe component. De overdracht is
   opgeheven, het werk is niet gedaan, en dat staat er als zodanig.

   WAAR DAT ROOD WORDT, is een vraag apart en zij hoort niet hier. BELEGD is
   VEROUDERING — de regel wijst naar een eigenaar die niet meer bestaat — en
   maakt `verantwoording.mjs` rood. ZELF_UITVOERBAAR_OPEN is OPENSTAAND WERK: de
   classificatie klopt en de sonde bevestigt haar. Dat afdwingen is het werk van
   criterium 1 en criterium 3 van `scripts/release/eindcriteria.mjs`, die deze
   stand lezen en er beide op NIET GEHAALD staan. Zie de uitleg bij
   `controleer()` in `verantwoording.mjs` voor waarom die twee signalen apart
   blijven.

   ──────────────────────── DE SONDECONVENTIE IS DEZELFDE ─────────────────────
   `true` betekent DE REGEL STAAT NOG. Voor een gedicht gat meet de sonde de
   reparatie; voor een open gat het nog aanwezige gebrek. `null` is NIET GEMETEN
   en nooit een tegenspraak — "ik kon het niet lezen" is geen bewijs dat het er
   niet is.

   Draaien: node docs/strategisch-dossier/gaten/reconciliatie.mjs [--json]
   ========================================================================== */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { REGISTER } from './herkomst.mjs';
/* De matrix wordt hier UITSLUITEND GELEZEN, en alleen voor de statusnamen. Zij
   draagt de enige statuslijst van dit dossier; de drie gradaties van §5 worden
   daar hieronder TEGENAAN gelegd en niet als vierde lijst nagebouwd. */
import { STATUS, REQUIREMENTS } from '../requirements.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/* ============================================================================
   DE VIER EINDSTANDEN VAN §11 — ALS EIGENSCHAP, NIET ALS AANTAL
   ----------------------------------------------------------------------------
   `eindstand_11` is de vlag waar de poort op draait. Zij staat hier en niet in
   `verantwoording.mjs` als lijst van namen, zodat een klasse die er later bij
   komt niet stil als eindstand meeglijdt: een nieuwe klasse heeft de vlag niet
   en is dus geen eindstand totdat iemand haar expliciet geeft.
   ========================================================================== */

export const EINDSTANDEN_11 = Object.freeze({
  AANTOONBAAR_OPGELOST: 'het gat is gedicht en er is een meting die dat in elke run herhaalt',
  DUBBEL: 'hetzelfde gat staat onder een ander id — MET verwijzing naar dat id',
  NIET_VAN_TOEPASSING: 'de uitkomst is het juiste antwoord — MET onderbouwing',
  EXTERN_GEBLOKKEERD: 'een externe toegang, een juridische toestemming of een bevoegd besluit '
    + 'ontbreekt aantoonbaar',
});

/** Is deze klasse een eindstand die §11 toestaat? Een eigenschap, geen telling. */
export function isEindstand(klasse) {
  return Object.prototype.hasOwnProperty.call(EINDSTANDEN_11, klasse);
}

/* ============================================================================
   DE SONDESOORT DIE §11 VRAAGT — EEN SLEUTEL IN DE OMGEVING
   ----------------------------------------------------------------------------
   §11 vraagt de 22 externe gaten opnieuw te controleren *"op toegestane
   alternatieven en bestaande toegang"*, en §6 zegt waarom: *"Vraag niet opnieuw
   om toegang wanneer een bestaande toegestane configuratie beschikbaar is."*
   Een gat dat extern heette omdat een sleutel ontbrak, is geen extern gat meer
   als die sleutel al in de omgeving staat.

   DEZE SONDE DRUKT GEEN WAARDE AF, en dat is geen nette bijkomstigheid maar de
   eis van §18 ("Toon geen secrets in logs of rapportages"). Zij kijkt naar
   AANWEZIGHEID en naar niets anders: de naam gaat erin, een booleaanse stand
   komt eruit. Een lege waarde telt als afwezig — een variabele die bestaat met
   een lege inhoud geeft geen toegang.

   DRIETALLIG, met de derde stand expliciet: een lege variabelenlijst is NIET
   GEMETEN en geen "alles ontbreekt". Dat verschil is hier het hele punt — een
   juridische blokkade heeft geen sleutel, en daar een sleutelmeting op leggen
   zou een categoriefout als meting laten lezen.
   ========================================================================== */

export const SONDESOORTEN_EXTRA_11 = {
  SLEUTEL_ONTBREEKT: ({ variabelen, omgeving = process.env }) => {
    if (!Array.isArray(variabelen) || variabelen.length === 0) return null;
    const gezet = variabelen.filter((n) => String(omgeving[n] ?? '').length > 0);
    return gezet.length === 0;
  },
};

/* ============================================================================
   §6 VRAAGT DE BESTAANDE CONFIGURATIE, EN DIE IS NIET DEZE SHELL
   ----------------------------------------------------------------------------
   §19 zet het in twee aparte stappen: *"1. Controleer bestaande toegestane
   toegang. 2. Controleer bestaande Vibe-configuratie."* `SLEUTEL_ONTBREEKT`
   hierboven doet stap 1 en leest `process.env` — de shell van de werkboom
   waarin de poort draait. Stap 2 stond nergens, en dat is geen detail: een
   blokkade die zegt *"er is geen maildienstsleutel"* doet een uitspraak over
   HET PLATFORM, terwijl de meting eronder alleen deze shell heeft gezien. Een
   oordeel over een andere laag dan je hebt gemeten is de duurste vorm in deze
   boom; zij stuurt het werk de verkeerde kant op.

   DEZE FUNCTIE IS STAP 2, en zij meet een GECOMMITTE METING en geen live
   platform: `data/infrastructuur/railway-productie.json` is weggeschreven door
   `scripts/release/infrastructuur.mjs --meet` en draagt per dienst
   `variabelen.gemeten` plus de NAMEN van de gezette variabelen. Geen waarden —
   §18 verbiedt een secret in een rapportage, en voor de vraag "is deze toegang
   al geconfigureerd" is de naam genoeg.

   DRIETALLIG, en de derde stand doet hier echt werk:
     · een naam die in de inventaris STAAT, is aanwezig — dat is te bewijzen.
     · een naam die er NIET staat, is alleen afwezig als ELKE dienst gemeten is.
       Is er één dienst met `gemeten: false`, dan is afwezigheid niet bewezen en
       geeft `volledig_gemeten` false.
     · bestaat het bestand niet of is het onleesbaar, dan is de uitkomst `null`
       = NIET GEMETEN. Nooit een stille terugval op "dan ontbreekt hij wel".
   ========================================================================== */

export const PRODUCTIECONFIGURATIE = 'data/infrastructuur/railway-productie.json';

/**
 * De namen van de variabelen die in de gemeten productieconfiguratie staan.
 *
 * @returns {{gemeten_op: string, namen: Set<string>, diensten: number,
 *            volledig_gemeten: boolean, bron: string}|null} `null` = NIET GEMETEN
 */
export function productievariabelen() {
  const pad = resolve(WORTEL, PRODUCTIECONFIGURATIE);
  if (!existsSync(pad)) return null;
  let j;
  try { j = JSON.parse(readFileSync(pad, 'utf8')); } catch { return null; }
  if (!Array.isArray(j?.diensten)) return null;
  const namen = new Set();
  let volledig = true;
  for (const d of j.diensten) {
    const v = d?.variabelen ?? null;
    if (!v || v.gemeten !== true || !Array.isArray(v.namen)) { volledig = false; continue; }
    for (const n of v.namen) namen.add(n);
  }
  return {
    gemeten_op: typeof j.gemeten_op === 'string' ? j.gemeten_op : null,
    namen,
    diensten: j.diensten.length,
    volledig_gemeten: volledig,
    bron: PRODUCTIECONFIGURATIE,
  };
}

/* ============================================================================
   DE DRIE GRADATIES VAN §5 — TEGEN DE BESTAANDE STATUSLIJST GELEGD
   ----------------------------------------------------------------------------
   De afrondingsopdracht vraagt onderscheid tussen LOKAAL OPERATIONEEL, EXTERN
   GEVALIDEERD en PRODUCTIE-OPERATIONEEL. Er bestaat al één statuslijst in
   `requirements.mjs`, en een tweede ernaast zou precies de parallelle component
   zijn die §7 verbiedt. Dit is daarom een MAPPING en geen nieuwe lijst: elke
   status van die ene lijst wijst naar één gradatie, of naar `null` wanneer hij
   geen van de drie waarmaakt.

   WAT DE MAPPING MEETBAAR MAAKT, en het is een gemeten uitkomst en geen mening:
   geen enkele status van de zeven betekent "een externe partij of bron heeft
   het bevestigd". MET_TESTADAPTER zegt juist het tegendeel (de echte partij is
   vervangen), WACHT_OP_ACTIVERING zegt dat de bevestiging nog moet komen, en
   VOLLEDIG_OPERATIONEEL slaat de validatiestap over naar productie. De middelste
   gradatie heeft dus geen drager, en dat is wat hier hoort te staan in plaats
   van een achtste status erbij.
   ========================================================================== */

export const GRADATIES = Object.freeze({
  LOKAAL_OPERATIONEEL: 'draait in deze boom, met een toets als bewijs',
  EXTERN_GEVALIDEERD: 'een externe partij of bron heeft het bevestigd',
  PRODUCTIE_OPERATIONEEL: 'het draait werkelijk in productie',
});

/** Status (uit de ENE lijst) → gradatie, of `null` als hij er geen waarmaakt. */
export const GRADATIE_PER_STATUS = Object.freeze({
  [STATUS.VOLLEDIG_OPERATIONEEL]: 'PRODUCTIE_OPERATIONEEL',
  [STATUS.LOKAAL_OPERATIONEEL]: 'LOKAAL_OPERATIONEEL',
  /* De adapter draait lokaal en de echte partij is er juist NIET bij geweest. */
  [STATUS.MET_TESTADAPTER]: 'LOKAAL_OPERATIONEEL',
  /* Voorbereid, en de bevestiging moet nog komen: geen van de drie. */
  [STATUS.WACHT_OP_ACTIVERING]: null,
  [STATUS.GEDEELTELIJK]: null,
  [STATUS.EXTERN_GEBLOKKEERD]: null,
  [STATUS.NIET_AFGEROND]: null,
});

/**
 * De gradatie van een gat, AFGELEID uit de statussen van zijn requirements.
 *
 * De hoogste gradatie die alle requirements van het gat halen; haalt één van
 * hen er geen, dan is de uitkomst `null` — NIET GEMETEN, en nooit stil de
 * hoogste van de rest.
 */
export function gradatieVanGat(gat) {
  const g = REGISTER.gaten.find((x) => x.id === gat) ?? null;
  const ids = g ? (g.requirements ?? []) : [];
  if (!ids.length) return null;
  const statussen = ids.map((id) => REQUIREMENTS.find((r) => r.id === id)?.status ?? null);
  if (statussen.some((s) => s === null)) return null;
  const gradaties = statussen.map((s) => GRADATIE_PER_STATUS[s] ?? null);
  if (gradaties.some((x) => x === null)) return null;
  return gradaties.includes('LOKAAL_OPERATIONEEL') ? 'LOKAAL_OPERATIONEEL' : 'PRODUCTIE_OPERATIONEEL';
}

/* ============================================================================
   DE ACHT DIE VAN KLASSE VERANDEREN
   ----------------------------------------------------------------------------
   Elk van de acht is in deze sessie gemeten, en bij elk staat WAT er is gedraaid
   of gelezen. Zij zijn niet gevonden door de 47 toelichtingen te herlezen maar
   door per gat te zoeken naar de laag die hem zou moeten dichten — en twee van
   de acht laten precies zien waarom dat nodig was:

   G-8585b073 EN G-302df785 WAREN GEDICHT EN HUN SONDE KEEK NAAR HET VERKEERDE
   BESTAND. Beide sondes stonden op `AFWEZIG_IN_CODE` in
   `scripts/browsertest-twaalf.mjs`, en beide stonden daar terecht op `true`: de
   reis is niet in dát bestand gebouwd maar in `scripts/browsertest/
   dashboardreis.mjs`. Een sonde die naar de oude plaats wijst, blijft groen
   mélden dat het gat openstaat — dezelfde valse uitslag als een poort die zijn
   eigen beschrijving leest, alleen de andere kant op. Het bewijs stond
   intussen al in de matrix: `requirements.mjs` noemt beide gat-id's bij naam in
   het bewijsveld van RPT-04, en `gedeeltelijk.mjs` herhaalt het.
   ========================================================================== */

const OPGELOST_11 = (grond, sonde, toets = null) => ({
  klasse: 'AANTOONBAAR_OPGELOST',
  grondsoort: 'CODEMETING',
  commit: null,
  ...(toets ? { toets } : {}),
  grond,
  sonde,
});

export const HERCLASSIFICATIE = {
  /* ══════════════════════════════════════════════════════════════════════════
     TWEE EXTERNE BLOKKADES DIE OP 7 DECEMBER 2026 ZIJN WEGGEVALLEN
     --------------------------------------------------------------------------
     Zij stonden in EXTERN_HERCONTROLE en de reconciliatie meldde ze zelf als
     `toegang_bestaat_al`: "Een blokkade die bij meting is VERVALLEN hoort niet
     stil extern te blijven heten." Daarom staan zij hier en niet daar.

     DE SONDE LEEST DE GECOMMITTE INVENTARIS en niet deze shell. Dat is stap 2
     van §19: `data/infrastructuur/railway-productie.json` is weggeschreven met
     `scripts/release/infrastructuur.mjs --meet` en draagt per dienst de NAMEN
     van de gezette variabelen — geen waarden, want §18 verbiedt een secret in
     een rapportage, en voor de vraag "is deze toegang geconfigureerd" is de
     naam genoeg. Verdwijnt de naam uit de configuratie, dan wordt de sonde
     onwaar en komt het gat terug: hij valt om in beide richtingen.
     ════════════════════════════════════════════════════════════════════════ */
  'G-af4edfb2': OPGELOST_11(
    'de maildienstsleutel en het leadeindpunt zijn beide geconfigureerd, en de keten is in '
    + 'PRODUCTIE gedraaid. RESEND_API_KEY stond al op vibe-website-api en vibe-intel-worker; '
    + 'LEAD_EINDPUNT is op 7 december 2026 gezet op vibe-website-api met de waarde die de '
    + 'releasepoort voorstelde. Daarna is een synthetische aanvraag door de hele keten gegaan: '
    + 'rapportage GEREED, CRM-rij met de service-role sleutel onafhankelijk teruggelezen, en de '
    + 'maildienst gaf HTTP 200 met een bericht-id op een verzending vanaf het gemeten actieve '
    + 'kanaal noreply@vibeenergy.nl. Daarmee is ook de GELDIGHEID van de sleutel bewezen, wat de '
    + 'oude grond expliciet niet gemeten had. WAT NOG NIET IS GEMETEN is de BEZORGING: de '
    + 'maildienst meldt bezorging via een webhook en die bestaat in deze repository niet, dus '
    + 'staat die stand op NIET GEMETEN en niet op onbekend-maar-waarschijnlijk-goed',
    { soort: 'TEKST', pad: 'data/infrastructuur/railway-productie.json', patroon: 'LEAD_EINDPUNT' },
    /* HET ACCEPTATIEBEWIJS IS EEN PAD EN GEEN VERHAAL, want de toets eist een
       bestand dat bestaat en in git staat. Deze bundel draagt 22
       eigenschappen van het verzoeklichaam dat de ontvangende leadroute
       werkelijk aanneemt — waaronder het `bericht` waarop zij anders 422 geeft. */
    'api/test/crm-leadcontract.test.mjs',
  ),

  'G-482ef1a1': OPGELOST_11(
    'de omgekeerde meting op CRM_MODUS is vervallen. Zij hing aan de eis dat deze vlag NIET op '
    + 'live mocht staan zolang de CRM-integratie niet was gevalideerd, en die eis was juist: met '
    + 'het oude verzoeklichaam gaf de productieroute HTTP 422 op elke aanvraag, dus had een '
    + 'livevlag nul leads en een lijst afgekeurde pogingen opgeleverd. Het lichaam is gerepareerd, '
    + 'een synthetische lead is in productie geregistreerd en onafhankelijk teruggelezen, en de '
    + 'directie heeft de activering expliciet toegestaan (07-opdracht-definitieve-toestemming.md). '
    + 'CRM_MODUS=live is daarmee de beoogde eindstand; zijn AFWEZIGHEID zou nu de blokkade zijn',
    { soort: 'TEKST', pad: 'data/infrastructuur/railway-productie.json', patroon: 'CRM_MODUS' },
    /* Deze bundel toont dat de aanvraagroute SLUIT zodra CRM_MODUS ontbreekt
       terwijl de opstelling zich als productie verklaart — de andere kant van
       dezelfde vlag, en daarmee het bewijs dat live zetten iets betekent. */
    'api/test/productiegrendel.test.mjs',
  ),

  /* ══════════════════════════════════════════════════════════════════════════
     G-bb39b86f — HET LAATSTE ZELF UITVOERBARE GAT VAN DE 303
     --------------------------------------------------------------------------
     Dit gat stond tot 7 december 2026 als EXTERN_GEBLOKKEERD en is bij de
     hercontrole van de 25 externe blokkades herclassificeerd: §26 noemt een
     omvangrijke reparatie en een architectuurkeuze uitdrukkelijk GEEN externe
     blokkade zolang er een veilige toegestane route bestaat. Daarna stond het
     als ZELF_UITVOERBAAR_OPEN, en dat is het nu niet meer.

     WAT HET GAT VROEG, letterlijk: "één implementatie van de GSC-client waar
     beide lagen uit lezen". Een gedeelde CONSTANTE was eerder geprobeerd en
     niet genoeg — die maakte de naad zichtbaar, niet dicht.

     DAT IS ER NU. De drie aanroepen — tokenwissel, sites.list en
     searchAnalytics.query — stonden tweemaal, met elk een eigen
     JWT-ondertekenaar, eigen URL-opbouw, eigen host en eigen tijdslimieten.
     Zij staan nu één keer in `intelligence/src/analytics/gsc-client.ts`, en
     beide lagen importeren hem: de TS-laag met een relatieve import, de
     mjs-laag met `../../../intelligence/src/analytics/gsc-client.ts`.

     DE RICHTING IS GEMETEN EN NIET GEKOZEN, langs vier onafhankelijke wegen die
     alle dezelfde kant op wijzen: `intelligence/railpack.json` bestaat met
     provider `node` (een railpack in een submap wordt alleen gelezen als dat de
     bouwwortel is); `deploymentplan.mjs` legt voor de al draaiende
     vibe-intel-worker root `intelligence` vast; de gemeten inventaris noemt
     startcommando `npm run worker`, en dat script staat UITSLUITEND in
     `intelligence/package.json` — vanuit de wortel zou het falen op "Missing
     script"; en de wortel-railpack is `staticfile` en sluit beide mappen uit.
     Dus zit `scripts/` niet in de uitrolboom van de intelligence-diensten, en
     moet de client daar leven en niet in `scripts/`.

     EN ER IS NIETS OMGEZET WAT VANDAAG WERKT. De twee lagen riepen de API via
     twee verschillende hosts aan, en die horen bij twee standen van een
     EXTERNE configuratie: `searchconsole.googleapis.com` geeft HTTP 403 tenzij
     die API in het GCP-project is ingeschakeld, en `www.googleapis.com` is hier
     gemeten werkend. Welke in productie geldt, is NIET GEMETEN. De hostkeuze is
     daarom configureerbaar geworden met per laag de HUIDIGE waarde als
     standaard, inclusief de tijdslimieten die uiteenliepen — en een niet-https
     waarde valt terug op de standaard MET reden, dus geen stille hostwissel.

     DE OUDE SONDE WAS `{ soort: 'BESTAAT', pad: 'intelligence/src/analytics/
     gsc.ts' }` ZONDER patroon: dat bestand bestaat en blijft bestaan, dus kon
     zij nooit onwaar worden. Dat is de vierde van die vorm in deze boom. En de
     oude TOETS was erger dan de sonde: zij las `BASIS.tweede_host_waar` en
     eiste dat `gsc.ts` de tweede host nog LETTERLIJK droeg — rood op precies de
     reparatie die zij had moeten verzilveren, en groen zolang er twee
     implementaties naast elkaar stonden. Na de reparatie viel zij als enige van
     de 175 om. Zij is vervangen door vijf eigenschapstoetsen.
     ======================================================================== */
  'G-bb39b86f': OPGELOST_11(
    'de twee parallelle analyticslagen lezen sinds 7 december 2026 uit ÉÉN GSC-client. De drie '
    + 'aanroepen (tokenwissel, sites.list, searchAnalytics.query) stonden tweemaal met elk een eigen '
    + 'JWT-ondertekenaar, URL-opbouw, host en tijdslimieten; zij staan nu één keer in '
    + 'intelligence/src/analytics/gsc-client.ts en beide lagen importeren hem. GEMETEN DAT DE '
    + 'DUBBELING WEG IS: na het wegstrippen van commentaar draagt geen van beide afnemers nog '
    + '`createSign(`, `oauth2.googleapis.com` of `encodeURIComponent`. '
    + 'DE RICHTING IS GEMETEN langs vier onafhankelijke wegen — intelligence/railpack.json met '
    + 'provider node, deploymentplan.mjs met root `intelligence` voor de al draaiende worker, het '
    + 'startcommando `npm run worker` dat uitsluitend in intelligence/package.json staat, en de '
    + 'wortel-railpack die beide mappen uitsluit. scripts/ zit dus niet in de uitrolboom van die '
    + 'diensten, en daarom leeft de client onder intelligence/. '
    + 'EN ER IS NIETS OMGEZET WAT WERKT: de twee hosts horen bij twee standen van een externe GCP-'
    + 'configuratie, en welke in productie geldt is NIET GEMETEN. De hostkeuze is configureerbaar '
    + 'met per laag de huidige waarde als standaard; een niet-https waarde valt terug op de '
    + 'standaard MÉT reden. De vier searchAnalytics-lichamen worden per laag samengesteld en zijn '
    + 'byte voor byte vergeleken, zodat de bytes naar Google identiek blijven. '
    + 'DE OUDE SONDE KON DIT NIET ZIEN — `BESTAAT` op een bestand dat altijd bestaat — en de oude '
    + 'TOETS hield de reparatie actief tegen: zij eiste dat gsc.ts de tweede host nog LETTERLIJK '
    + 'droeg, en viel na de reparatie als enige van 175 om. Vijf eigenschapstoetsen in haar plaats, '
    + 'waarvan drie aantoonbaar omslaan zonder de reparatie; de twee andere slaan niet om en dat is '
    + 'zelf een meting: de twee ondertekenaars maakten byte-identieke tokens, dus zet de '
    + 'samenvoeging niets om.',
    { soort: 'CODE', pad: 'scripts/seo/analytics/gsc-api.mjs', patroon: 'intelligence/src/analytics/gsc-client' },
    'scripts/seo/analytics/test/int05-gsc-monitoring.test.mjs',
  ),

  /* ══════════════════════════════════════════════════════════════════════════
     G-13b4726d — DE OUDE SONDE KON DE REPARATIE NIET ZIEN
     --------------------------------------------------------------------------
     Zijn sonde was `{ soort: 'BESTAAT', pad: 'scripts/rapport/portefeuille.mjs' }`
     — zonder patroon. Dat bestand bestaat en blijft bestaan, dus gaf die sonde
     altijd `true` en bleef dit gat open ongeacht wat er werd gebouwd. Een sonde
     die niet onwaar KAN worden, meet niets.

     De nieuwe sonde kijkt naar de reparatie zelf en kan wél omslaan: haalt
     iemand `portefeuille_csv` uit de witte lijst van `schoonAanvraag()`, dan is
     het gat terug en zegt de sonde dat.
     ======================================================================== */
  'G-13b4726d': OPGELOST_11(
    'een aangeleverde objectlijst wordt bewaard, met een versie per levering en onder de bestaande '
    + 'bewaartermijn. Het gat vroeg drie dingen en alle drie zijn op 6 december 2026 gemeten. '
    + 'BEWAARD: `schoonAanvraag()` in api/rapport/opslag.js droeg `portefeuille_csv` niet in haar '
    + 'witte lijst, terwijl haar eigen kop zegt "wat hier staat is wat nodig is om het rapport te '
    + 'kunnen herbouwen" — en een portefeuillerapportage is zonder lijst NIET te herbouwen; zij '
    + 'komt uit op ONVOLDOENDE_DATA. Beide velden staan er nu in, en de privacygrens is onveranderd: '
    + 'gemeten dat e-mail, naam en organisatie er nog steeds niet door komen. '
    + 'VERSIE PER LEVERING: gemeten dat een ANDERE lijst een ANDERE idempotentiesleutel geeft '
    + '(74e1d55f… tegen d83c4968…), dus krijgt een gecorrigeerde levering haar eigen record in '
    + 'plaats van het vorige te overschrijven. Dat is wat §9 versiebeheer noemt, langs de weg die er '
    + 'al lag. '
    + 'TERMIJN EN VERVAL: de bewaarde aanvraag draagt een veld `vervalt` op basis van '
    + '`BEWAARTERMIJN_MS` (standaard zeven dagen, maximaal een jaar, uit de omgeving met een '
    + 'gemeten weigering van onzinwaarden), en scripts/qa/privacy/bewaarbeleid.mjs dwingt termijn, '
    + 'verwijdering op verzoek en scheiding af. De lijst valt daar nu onder omdat zij IN de '
    + 'bewaarde aanvraag zit — er is dus geen tweede bewaarlaag gebouwd, en §1 verbiedt die ook. '
    + 'DE OUDE SONDE KON DIT NIET ZIEN: `BESTAAT` op een bestand dat altijd bestaat, zonder '
    + 'patroon. Zij is vervangen door een sonde op de reparatie, die omslaat zodra iemand het veld '
    + 'uit de witte lijst haalt.',
    { soort: 'CODE', pad: 'api/rapport/opslag.js', patroon: "'portefeuille_csv', 'portefeuille_naam'" },
    'api/test/portefeuille-aanvraag.test.mjs',
  ),

  /* ── gedicht, en de sonde wees naar het bestand van vóór de reparatie ──── */
  'G-8585b073': OPGELOST_11(
    'de browserreis voor het Dashboard bestaat, en niet in het bestand waar de oude sonde keek: '
    + '`scripts/browsertest/dashboardreis.mjs` noemt /beheer/ zestien keer, probeert eerst een '
    + 'VERKEERDE beheersleutel, opent daarna met de juiste, doet een echte gebiedsaanvraag buiten '
    + 'de browser om en eist dat de rapportagetelling op het scherm MEEBEWEEGT. Gedraaid op '
    + '5 december 2026: scripts/browsertest/test/dashboardreis.test.mjs 27/27 groen. De oude sonde '
    + 'stond op AFWEZIG_IN_CODE in scripts/browsertest-twaalf.mjs en gaf daar terecht `true` — de '
    + 'reis staat in een ander bestand, dus meette zij de afwezigheid van een verplaatsing',
    { soort: 'CODE', pad: 'scripts/browsertest/dashboardreis.mjs', patroon: '/beheer/' },
    'scripts/browsertest/test/dashboardreis.test.mjs',
  ),

  'G-302df785': OPGELOST_11(
    'de browseracceptatie van de niveauovergang 1 → 2 bestaat, in dezelfde reis: zij opent het '
    + 'dossier van DIE rapportage op het veld dossier-telling en niet op "de eerste in de lijst", '
    + 'verzet naar UITGENODIGD_VOOR_GEGEVENS, probeert GEGEVENS_ONTVANGEN zonder gegeven en krijgt '
    + 'de weigering MET de voorwaarde uit de overgangstabel, legt dan een gegeven vast en haalt '
    + 'dezelfde overgang wel. Die laatste stap is de tegenproef: een route die altijd weigert, '
    + 'weigert ook terecht. Gedraaid op 5 december 2026: 27/27 groen, elk veld drietallig',
    { soort: 'CODE', pad: 'scripts/browsertest/dashboardreis.mjs', patroon: 'dossier' },
    'scripts/browsertest/test/dashboardreis.test.mjs',
  ),

  'G-9a4d5554': OPGELOST_11(
    'de reis "Portefeuillerapportage" bestaat op BEIDE helften. Gedraaid op 5 december 2026: '
    + '`node scripts/browsertest/veertien.mjs` geeft die post BROWSERREIS met desktop true en '
    + 'mobiel true, met scripts/browsertest-twaalf.mjs en scripts/browsertest-paginareis.mjs als '
    + 'meetpunten, en het register komt uit op EINDOORDEEL VEERTIEN = DEKKING VOLLEDIG — 14 van de '
    + '14 posten van §64 gedekt, 0 gaten, 0 verdwaalde posten. Het dossier belegde de lokale helft '
    + 'bij de browserstroom; die helft is geleverd',
    { soort: 'CODE_STRIKT', pad: 'scripts/browsertest/veertien.mjs', patroon: 'portefeuillerapportage' },
    'scripts/browsertest/test/veertien.test.mjs',
  ),

  'G-acb771cd': OPGELOST_11(
    'de POORT die het dossier als de lokale helft benoemde — meten of de gekozen uitrolvariant '
    + 'klopt vóór een uitrol — bestaat: `scripts/release/beheerpoort.mjs` draagt de drie wegen van '
    + 'V6 in VARIANTEN, `leesVariant()` die een onbekende variant met grond weigert, '
    + '`excludeDekking()` tegen railpack.json, `verwijzingenNaarSchil()` en `grendelMeting()`. '
    + 'Gedraaid op 5 december 2026 samen met de back-uptoetsen: 57/57 groen. Het hostingbesluit '
    + 'zelf blijft bij de directie en is geen gat',
    { soort: 'CODE_STRIKT', pad: 'scripts/release/beheerpoort.mjs', patroon: 'export function grendelMeting' },
    'scripts/release/test/beheerpoort.test.mjs',
  ),

  'G-ed3998b7': OPGELOST_11(
    'het visuele artefact per bladzijde bestaat, en dat was de lokale helft: '
    + '`scripts/rapport/bladbeeld.mjs` zet elke PDF-pagina met pdftoppm om naar `blad-NN.png` — '
    + '`bladnaam()` met voorloopnullen, `rasterDocument()` met een vingerafdruk per vlak zodat een '
    + 'veranderde bladzijde te benoemen is — en `scripts/rapport/bladkeuring.mjs` keurt elke '
    + 'bladzijde met `keurPdf()` en `keurAlles()`. Die laag heeft productie-aanroepers: render.mjs, '
    + 'cli.mjs, pakket.mjs en keur-bladen.mjs. De mens die kijkt, kan nu kijken; dat kijken zelf is '
    + 'een §30-handeling en geen gat',
    { soort: 'CODE_STRIKT', pad: 'scripts/rapport/bladbeeld.mjs', patroon: 'export function rasterDocument' },
    'scripts/rapport/test/bladkeuring.test.mjs',
  ),

  /* ── de centrale vlaggenlaag bestond, en de sonde las het verkeerde bestand ── */
  'G-9bb11325': OPGELOST_11(
    'de centrale feature-flaglaag van §57 bestaat, en niet in het bestand waar de oude sonde keek: '
    + '`scripts/vlaggen.mjs` draagt TWAALF vlaggen, waaronder `conversieflow` '
    + '(VLAG_CONVERSIEFLOW) en `financiele_berekeningen` (VLAG_FINANCIELE_BEREKENINGEN) — precies de '
    + 'twee die dit gat met zoveel woorden noemt. Elke vlag noemt het bestand EN de functie waar '
    + 'zij wordt gelezen, en scripts/test/vlaggen.test.mjs leest die bestanden commentaarvrij na: '
    + 'gedraaid op 5 december 2026 20/20 groen, waaronder de suite "het genoemde bestand LEEST de '
    + 'vlag werkelijk, in zijn code". Zelf nagemeten in deze sessie: '
    + 'scripts/rapport/financieel.mjs:328 doet `staatAan(\'financiele_berekeningen\')` in prijsVoor() '
    + 'en geeft bij UIT elke prijsopvraging terug als ONTBREEKT, en '
    + 'scripts/seo/lib/conversiepropositie.mjs:207 doet `staatAan(\'conversieflow\')` in '
    + 'conversieVoor(). De oude sonde stond op AFWEZIG_IN_TEKST in data/seo/vlaggen.json met '
    + 'patroon `financ` en gaf daar TERECHT `true`: dat bestand draagt uitsluitend vlaggen per '
    + 'rapportagetype en is niet het register van §57. Dezelfde vorm als bij G-8585b073 — een sonde '
    + 'die naar de oude plaats wijst, blijft melden dat het gat openstaat. Om die mis-meting niet '
    + 'te laten terugkomen draagt data/seo/vlaggen.json nu het veld '
    + '`_dit_is_niet_het_vlaggenregister_van_57`, dat naar scripts/vlaggen.mjs verwijst',
    { soort: 'CODE', pad: 'scripts/rapport/financieel.mjs', patroon: "staatAan\\('financiele_berekeningen'\\)" },
    'scripts/test/vlaggen.test.mjs',
  ),

  /* ── §42 'Beveiligingsstatus': in deze ronde gebouwd, niet gevonden ────── */
  'G-980d850b': OPGELOST_11(
    'beide grootheden bestaan nu als GEMETEN grootheid op het operationele dashboard. '
    + '"Volgende geplande synchronisatie" stond er al: beheer/beheer.js leest '
    + '`volgende_synchronisatie.eerstvolgende.moment` uit /synchronisaties, met het aantal bronnen '
    + 'zonder moment ernaast. "Beveiligingsstatus" is in DEZE ronde gebouwd: '
    + '`beveiligingsstatus()` in api/rapport/beheer.js brengt zeven posten samen die elk uit een '
    + 'BESTAANDE meting komen — de beheersleutel (sleutelUitOmgeving), de ondertekening van de '
    + 'rapportagelink (uitgifte.sleutel), de twee verzendmodi (adapterstand), de publieke en de '
    + 'onleesbare vlaggen (alleStanden) en de bewaartermijnen (toetsTermijnen) — met een eigen '
    + 'route GET /api/intern/beheer/beveiliging achter dezelfde grendel en een paneel op het '
    + 'scherm. Elke post is DRIETALLIG: een server zonder CRM-adapter staat op NIET GEMETEN en '
    + 'niet op "nee". Er staat geen sleutelWAARDE in het antwoord, alleen aanwezigheid (§18). '
    + 'Gedraaid op 5 december 2026: api/test/beheer-vlaggen-en-synchronisaties.test.mjs 27/27 '
    + 'groen, waarvan blok F de zeven nieuwe toetsen. De regressieproef is gedaan: met de '
    + 'basisversies van api/rapport/beheer.js, beheer/beheer.js en beheer/index.html uit 818ef707 '
    + 'faalden alle ZEVEN F-toetsen (20/27 groen), en met de reparatie erin 27/27',
    { soort: 'CODE', pad: 'api/rapport/beheer.js', patroon: 'beveilig' },
    'api/test/beheer-vlaggen-en-synchronisaties.test.mjs',
  ),

  /* ==========================================================================
     HET PAKKET `rapport-acht`, 6 DECEMBER 2026 — VIJF GATEN GEDICHT
     --------------------------------------------------------------------------
     Vier van de vijf waren dezelfde soort gat: een laag die BESTAAT en niet is
     AANGESLOTEN. §1 verbiedt een nieuw component waar een bestaand hergebruikt
     kan worden, dus is er geen tweede renderer gebouwd — `render.mjs` kent nu
     vier documentsoorten in plaats van twee.

     DE SONDES ZIJN NIET VERLAAGD en bij vier van de vijf ONGEWIJZIGD gebleven:
     dezelfde soort, hetzelfde bestand, hetzelfde patroon als in
     `verantwoording.mjs`, en zij staan nu op `false` omdat het gebrek weg is.
     Alleen G-45e6ee0e krijgt een andere sonde, en SCHERPER — zie de toelichting
     daar.
     ====================================================================== */

  'G-1259d19d': OPGELOST_11(
    'er is een rapportagedocument voor niveau 2 en niveau 3. `scripts/rapport/niveaudocument.mjs` '
    + 'stelt ze samen als rapportOBJECT in de vorm van `stelSamen()`, en `render.mjs` maakt er '
    + 'dezelfde PDF van als van een rapportage: DOCUMENTSOORT draagt vier omslagen en vier '
    + 'leadalinea\'s, en de bloksoort `klantregel` zet een bedrag op het blad. Geen tweede '
    + 'renderer — de bladvuller, de printstijl, de fonts, de voetregel, de bladkeuring, de '
    + 'taalpoort, de licentiepoort, de lekpoort en de PDF-poort zijn dezelfde. '
    + 'GEMETEN MET ARTEFACTEN, en niet alleen met toetsen: `node scripts/rapport/cli.mjs '
    + '--niveaudocumenten` levert 26-niveau2-individuele-energieanalyse (6 bladen) en '
    + '27-niveau3-businesscase (8 bladen), beide met taalpoorten PASS, licentiepoort PASS, '
    + 'lekpoort PASS en bladkeuring 0 fouten en 0 na te kijken. Elke bladzijde is als afbeelding '
    + 'bekeken (§30), en dat vond drie defecten die alle drie zijn gerepareerd: zes identieke '
    + 'weigeringsalinea\'s, veldnamen uit een configuratiebestand in klantproza, en een kop met '
    + 'een kleine letter. '
    + 'DE LEADALINEA WAS EEN ONWAARHEID GEWORDEN: "opgemaakt zonder dat u verbruiksgegevens hoefde '
    + 'aan te leveren" is voor niveau 2 en 3 het tegenovergestelde van waar, want die documenten '
    + 'bestaan juist omdat de aanvrager zijn gegevens heeft aangeleverd',
    { soort: 'CODE', pad: 'scripts/rapport/render.mjs', patroon: 'DOCUMENTSOORT.BUSINESSCASE' },
    'scripts/rapport/test/niveaudocument.test.mjs',
  ),

  'G-2a00ccd8': OPGELOST_11(
    'de documentgeneratie wordt hergebruikt voor een offertedocument. `offertedocument()` in '
    + 'scripts/rapport/niveaudocument.mjs maakt van een aangenomen offerte-overdracht hetzelfde '
    + 'soort rapportobject, met de offerteregels, de twee menselijke goedkeuringen OP HET BLAD en '
    + 'de posten die er NIET in zitten met hun reden. '
    + 'EN DE UITGIFTE IS MEEGEGAAN, want met een tweede documentsoort op dezelfde route komen er '
    + 'twee eisen bij. (1) DE SOORT ZIT IN DE HANDTEKENING: zonder dat opent een rapportagelink de '
    + 'offerte van hetzelfde dossier. Achterwaarts compatibel en gemeten: de ondertekende tekst '
    + 'voor RAPPORT is letterlijk dezelfde als eerst, nagerekend in de toets met de hand in plaats '
    + 'van uit de module gehaald. (2) EEN OFFERTE GAAT NIET UIT ZONDER TWEE MENSEN — §3 vraagt '
    + 'menselijke goedkeuring, een halve goedkeuring is er geen en een vinkje is geen naam; de '
    + 'weigering krijgt 409 en geen 404. '
    + 'DRIE POORTEN VOOR HET BEDRAG. `offertedocument()` weigert zonder goedgekeurde prijsversie, '
    + 'weigert wanneer de regels onder een ANDERE versie zijn geprijsd, en weigert wanneer de '
    + 'klantroute geen investeringsindicatie afgeeft terwijl de motorroute wel regels leverde — '
    + 'dat laatste was gemeten: met een testregister leverde de overdracht twee regels van samen '
    + 'EUR 934.000 die de klantroute niet afgeeft. '
    + 'TEGENPROEF: met de soort uit de handtekening gehaald faalt 7 van de 9 toetsen in '
    + 'uitgifte-offerte.test.mjs, met de soort erin 9 van de 9',
    { soort: 'CODE', pad: 'scripts/rapport/uitgifte.mjs', patroon: 'DOCUMENTSOORT.OFFERTE' },
    'scripts/rapport/test/uitgifte-offerte.test.mjs',
  ),

  'G-577352c5': OPGELOST_11(
    'de financiële buitendeur EN de klantregel-witte-lijst hebben een productieaanroeper, en het '
    + 'zijn de twee juiste. `render.mjs · klantregelHtml()` roept `maakKlantregel()` aan VOOR het '
    + 'eerste teken HTML van een blok met een bedrag — de witte lijst staat dus op wat er werkelijk '
    + 'uitgaat, en niet op het antwoord van een route. `niveaudocument.mjs` roept '
    + '`rekenMetGoedkeuring()` aan in plaats van `bereken()`: dat is naad 3 uit de koptekst van '
    + 'financieel/index.mjs, en die naad is daarmee gesloten. '
    + 'DE WITTE LIJST HEEFT METEEN GEWERKT. Bij de eerste businesscase die erlangs kwam weigerde '
    + 'zij het veld `per_onderwerp`. Dat is niet omzeild: gemeten wat erin staat — drie publieke '
    + 'bedragen per onderwerp van §8, samen het totaal — en het veld is met een toets op de lijst '
    + 'gezet, zoals klantregel.mjs dat van zijn eigen lezers eist. '
    + 'EN DE POORT OP DE POORT IS MEEGEGAAN: `financieel/test/naden.test.mjs` viel om op twee '
    + 'nieuwe invoerders. Er is een DERDE categorie bijgekomen (MET_EIGEN_POORT) die net zo streng '
    + 'is als de bestaande: invoeren is niet genoeg, de poort moet worden AANGEROEPEN, en zij mag '
    + 'de documentpoort juist NIET invoeren',
    { soort: 'CODE', pad: 'scripts/rapport/render.mjs', patroon: 'maakKlantregel\\(' },
    'scripts/rapport/test/niveaudocument.test.mjs',
  ),

  'G-bba68675': OPGELOST_11(
    '`somPotentieel()` heeft een productieaanroeper, en het is de aanroeper waarvoor zij is '
    + 'geschreven: het zonpotentieel van een objectlijst. `portefeuille.mjs · zonpotentieel()` '
    + 'rekent per pand met dezelfde zonkern als de pandroute en telt op met `somPotentieel()` — elk '
    + 'pand één keer. De aanroep staat in `bouwUitkomst()`, waar BEIDE ingangen van die module op '
    + 'uitkomen, dus is er geen weg naar een portefeuille-uitkomst die de toerekeningsregel '
    + 'overslaat. De portefeuillemodule drukt het getal af met zijn noemer. '
    + 'DE DUBBELING IS DAARMEE NIET VERDUBBELD MAAR OPGEHEVEN: de deduplicatie blijft waar zij was '
    + '(`voegSamen()` maximeert het dakoppervlak op BAG-pandidentificatie) en de OPTELLING gaat nu '
    + 'door de functie die "elk pand één keer" als eigenschap van haar uitkomst afgeeft. '
    + 'EN HET AANSLUITEN VOND EEN GEBREK DAT ALLEEN ZO ZICHTBAAR WERD: `somPotentieel()` gaf '
    + '`kwh: 0` over panden zonder opgehaalde opbrengst — nul waar NIET GEMETEN hoorde te staan, op '
    + 'daken van samen 1.828 kWp. Twee tellers in plaats van één; het getal zelf is niet veranderd. '
    + 'TEGENPROEF: met de aanroep uit `bouwUitkomst()` gehaald faalt 5 van de 7 toetsen, met de '
    + 'aanroep erin 7 van de 7',
    { soort: 'CODE', pad: 'scripts/rapport/portefeuille.mjs', patroon: 'somPotentieel\\(' },
    'scripts/rapport/test/portefeuille-potentieel.test.mjs',
  ),

  /* ==========================================================================
     G-45e6ee0e — DE SONDE MAT DE GENOEMDE OORZAAK EN NIET HET GAT
     --------------------------------------------------------------------------
     DE OUDE SONDE: `CODE` op scripts/rapport/modules.mjs met patroon
     `nietBijEntiteit[^\n]*portefeuille`. Zij stond op `true` zolang de
     uitsluiting van de gebouw- en dakmodule bij entiteit portefeuille er staat.

     DIE UITSLUITING IS JUIST EN BLIJFT STAAN, en dat is gemeten en geen
     mening. De dakmodule meet het dak van ÉÉN pand uit de 3DBAG; een
     portefeuille heeft geen één pand. Haar aanzetten zou een dakmeting over één
     willekeurig pand als dakmeting van de hele portefeuille laten lezen. De
     oude sonde eiste dus de verwijdering van een regel die hoort te blijven —
     en zou groen worden van een VERSLECHTERING.

     HET GAT ZELF IS WAT DE EERSTE ZIN ERVAN ZEGT: *"Er is geen niveau 2, geen
     niveau 3 en geen offertevoorbereiding over een portefeuille."* Dat is nu
     gedicht, en niet door de uitsluiting weg te halen maar door de tak toe te
     voegen die ontbrak: `businesscase.mjs · zonUit()` leest het dak dat de
     EIGENAAR ZELF heeft aangeleverd — per pand, in zijn objectlijst, opgeteld
     met `somPotentieel()`.

     DE NIEUWE SONDE IS SCHERPER EN NIET ZWAKKER. Zij meet of de businesscase-
     laag de portefeuilleweg KENT, en dat is precies waar het gat over gaat;
     de oude mat een regel in een moduleregister die het gat niet veroorzaakte.

     EN DE EERSTE POGING STOND OP `CODE_STRIKT` EN GAF `false` — terecht, en het
     is de val die punt A van de werkafspraken beschrijft. `zonderTekenreeksen()`
     haalt tekenreeksen weg, en de modulesleutel IS een tekenreeks: na het
     strippen staat er `sleutel === ''` en vindt geen enkel patroon met
     `portefeuille` erin nog iets. Een sonde die daarop groen of rood staat,
     meet de stripfunctie en niet de code.

     ZIJ STAAT DAAROM OP `CODE`, met een patroon dat ALLEEN in echte code kan
     voorkomen: de vergelijking én het veld `x.zon` erachter. `zonderCommentaar()`
     draait er nog steeds overheen, dus deze toelichting kan haar eigen bewijs
     niet worden.

     EN HET VERSCHIL MET EEN GEBIED IS BEWAARD. Een gebiedsrapportage blijft
     weigeren — daar zijn de daken die van derden en is er niets gemeten — en er
     staat een toets op dat verschil.
     ====================================================================== */
  'G-45e6ee0e': OPGELOST_11(
    'een portefeuille levert een PV-dimensionering, een niveau-2-document, een niveau-3-document '
    + 'en daarmee een offertevoorbereiding. De portefeuillemodule draagt hetzelfde machineleesbare '
    + 'veld `zon` als de dakmodule, gevuld uit het dakoppervlak dat de eigenaar zelf per pand heeft '
    + 'aangeleverd en opgeteld met `somPotentieel()` — elk pand één keer. '
    + 'DE DAKMODULE IS NIET AANGEZET en haar uitsluiting in modules.mjs blijft staan: die module '
    + 'meet het dak van één pand uit de 3DBAG en een portefeuille heeft geen één pand. Wat ontbrak '
    + 'was niet die module maar de tak in `zonUit()`. '
    + 'GEMETEN op een objectlijst van vijf regels waarvan twee adressen in hetzelfde pand: 16.311 '
    + 'm² over drie panden, 2.055,2 kWp, en exact dezelfde uitkomst met en zonder de dubbele regel. '
    + 'De herkomst staat in de grond van de dimensionering en noemt de objectlijst — niet "de '
    + 'rekenkern van uw eerste rapportage", wat een meting zou suggereren die er niet is. '
    + 'HET VERSCHIL MET EEN GEBIED IS BEWAARD en er staat een toets op: een gebiedsrapportage '
    + 'weigert nog steeds, want daar zijn de daken die van derden. '
    + 'TEGENPROEF: met de tak uit `zonUit()` gehaald faalt 2 van de 8 toetsen, met de tak erin 8 '
    + 'van de 8. Die tegenproef vond bovendien een VALSE GROENE — een toets die twee keer '
    + '`undefined` vergeleek — en die eist nu eerst dat er een vermogen IS',
    { soort: 'CODE', pad: 'scripts/rapport/businesscase.mjs', patroon: "x\\.sleutel === 'portefeuille' && x\\.zon" },
    'scripts/rapport/test/portefeuille-niveaus.test.mjs',
  ),

  'G-9630a74b': OPGELOST_11(
    'er is een corporatiespecifieke invulling, en het is precies de invulling die het gat bij name '
    + 'noemt: `scripts/rapport/module-labelverdeling.mjs` geeft de verdeling over de labelladder '
    + 'als EIGEN uitkomst, met de onderkant van de ladder apart geteld. Zij staat in `MODULES` op '
    + '`alleenBijEntiteit: [portefeuille]` en op `kern: true` — voor een corporatie is dit het '
    + 'kerncijfer en geen bijlage. De TEKST is corporatiespecifiek zodra het vastgoedtype '
    + '`corporatiebezit` is of de rol `corporatie`, en dat wordt uit het CONTRACT gelezen en niet '
    + 'uit een naam in een adres. '
    + 'WAT DIE MODULE MET OPZET NIET DOET: een wettelijke verplichting beweren. Er staat geen '
    + 'datum, geen uitfasering en geen norm op dat blad; de wettelijke kant staat in wetgeving.mjs '
    + 'met haar eigen bronnen. Wat er staat is rekenwerk op het bestand van de aanvrager. Deze '
    + 'repository heeft die val al een keer gehad met een uitfaseringsplicht die niet bleek te '
    + 'bestaan. Een pand zonder leesbaar label telt niet mee en staat apart, en het aandeel is '
    + '`null` in plaats van nul wanneer er geen enkel label is gemeten',
    { soort: 'CODE', pad: 'scripts/rapport/modules.mjs', patroon: "sleutel: 'labelverdeling'" },
    'scripts/rapport/test/portefeuille-niveaus.test.mjs',
  ),

  'G-49693421': OPGELOST_11(
    'de voorbeelden van de overgang tussen de drie rapportageniveaus bestaan: '
    + '`scripts/rapport/cli.mjs` draagt de opdracht `--niveauovergangen` (§33, één object op drie '
    + 'niveaus) met drie taken die `22-niveauovergang-1-eerste-energieanalyse`, '
    + '`23-niveauovergang-2-individuele-verdieping` en `24-niveauovergang-3-businesscase` '
    + 'opleveren. De §33-toets schrijft de kentering zelf op: waar eerder '
    + '"voorbeelddocumenten van een niveauovergang: 0" stond, is de dekking nu vijftien van de '
    + 'vijftien posten. Gedraaid op 5 december 2026: scripts/rapport/test/paragraaf33.test.mjs '
    + '30/30 groen',
    { soort: 'CODE', pad: 'scripts/rapport/cli.mjs', patroon: 'niveauovergangen' },
    'scripts/rapport/test/paragraaf33.test.mjs',
  ),

  /* ── GEDICHT OP 5 DECEMBER 2026, EN DE SONDE MOEST MEE ───────────────────
     De oude sonde stond op `BESTAAT_NIET` voor scripts/seo/analytics/ga4.mjs
     en dat was de juiste meting zolang dat bestand er niet was. Nu het er is,
     zou dezelfde sonde `false` geven en als TEGENSPRAAK worden geteld — de
     poort meet immers "true betekent: de regel staat nog". Zij meet daarom nu
     de REPARATIE: de client zelf, op de code met commentaar en tekenreeksen
     eruit, zodat de naam in deze toelichting niet zijn eigen bewijs wordt. */
  'G-1940069e': OPGELOST_11(
    'het GA4-integratiecontract draagt alle drie de onderdelen die dit gat miste. '
    + '`scripts/seo/analytics/ga4.mjs` heeft (1) een Data API-client: `vraagRapport()` doet de '
    + 'POST, `keurAntwoordvorm()` WEIGERT een antwoord waarvan de vorm afwijkt, en de kolomnamen '
    + 'komen uit `dimensionHeaders`/`metricHeaders` van het antwoord zelf — zodat de GA4-namen '
    + 'gemeten worden zodra de schakelaar om is en niet aangenomen blijven; (2) de methodenaam '
    + '`properties.runReport`, MET de herkomst erbij dat zij uit de documentatie komt en in deze '
    + 'sessie niet tegen de API is gemeten; (3) een testadapter `maakGa4Adapter()` die zijn vorm '
    + 'uit VERWACHTE_VORM bouwt, zodat een toets niet groen kan worden op een vorm die de API niet '
    + 'geeft. De JWT-ondertekening en het dienstaccount worden uit gsc-api.mjs HERGEBRUIKT; er '
    + 'staat geen tweede ondertekenaar. Gedraaid op 5 december 2026: '
    + 'scripts/seo/analytics/test/ 172/172 groen, waarvan 38 nieuw. Wat extern blijft is de ENE '
    + 'handeling die `DE_ENE_HANDELING` isoleert — de Analytics-API\'s aanzetten in een bestaand '
    + 'GCP-project — en die is een schakelaar en geen contract',
    { soort: 'CODE_STRIKT', pad: 'scripts/seo/analytics/ga4.mjs', patroon: 'export async function vraagRapport' },
    'scripts/seo/analytics/test/int05-gsc-monitoring.test.mjs',
  ),

  /* ── de lokale helft is geleverd, wat overblijft is aantoonbaar extern ─── */
  'G-f8e45687': {
    klasse: 'EXTERN_GEBLOKKEERD',
    grondsoort: 'CODEMETING',
    toets: 'scripts/release/test/opslagbackup.test.mjs',
    grond: 'de LOKALE helft die het dossier bij de automatiseringsstroom belegde, is geleverd en '
      + 'getoetst: `scripts/release/opslagbackup.mjs` maakt, controleert, herstelt en ruimt een '
      + 'back-up naar een tweede lokale bestemming, met `keurBestemming()` die een bestemming '
      + 'BINNEN de bron of binnen de repository weigert, een manifest, en VOLLEDIG naast '
      + 'INCREMENTEEL. Gedraaid op 5 december 2026 met herstel-opslaglaag.test.mjs erbij: 57/57 '
      + 'groen, waaronder de suite "de externe bestemming is voorbereid, niet uitgevoerd". Wat '
      + 'overblijft is de EXTERNE bestemming, en die is aantoonbaar geblokkeerd: '
      + '`externeBestemming()` weigert zonder zijn drie omgevingsvariabelen, dit bestand draagt met '
      + 'opzet geen netwerkcliënt, en geen van de drie staat in deze omgeving of in enige gecommitte '
      + 'configuratie — gemeten met `node scripts/activeer.mjs`: 0 diensten met volledige '
      + 'configuratie, 6 met een ontbrekende sleutel',
    sonde: { soort: 'CODE_STRIKT', pad: 'scripts/release/opslagbackup.mjs', patroon: 'export function externeBestemming' },
  },

  /* ==========================================================================
     PAKKET `ingangen` — drie gaten uit 'negen-commerciele-ingangen', gebouwd op
     5 december 2026 in commit ac08b0c0
     --------------------------------------------------------------------------
     DE SONDES WIJZEN NAAR DE REPARATIE EN NIET NAAR EEN AANTAL. Geen van de
     drie noemt een telling of een regelnummer: wat gemeten wordt is de
     EIGENSCHAP (het veld reist mee, de weging staat in de juiste orde, de
     acceptatie voert de actie uit). De aantallen staan in de grond, waar zij
     mogen verouderen zonder een poort tegen te houden.
     ======================================================================== */

  'G-a1e5df68': OPGELOST_11(
    'de publieke conversieflow kan een portefeuillerapportage aanvragen, en zij levert een '
    + 'DOCUMENT. Drie lagen moesten samenkomen en alleen de bovenste ontbrak: '
    + '`scripts/rapport/engine.mjs` las `portefeuille_csv` al bij stap 1c en '
    + '`scripts/rapport/cli.mjs` maakte er al een rapport mee, maar `valideer()` in '
    + 'api/rapport/aanvraag.js nam het veld niet over en `aanvraag/aanvraag.js` had geen plek om '
    + 'de lijst in te doen. Gemeten over de ECHTE publieke route met twintig objecten: status '
    + 'GEREED, elf modules, `portefeuille=GEREED`, rapportage-HTML in de opslag — waar diezelfde '
    + 'aanvraag eerder op ONVOLDOENDE_DATA uitkwam met "vraagt een objectlijst". '
    + 'DE 8 kB-GRENS IS GEMETEN EN NIET VERHOOGD: twintig panden kosten 2.076 van de 8.192 bytes '
    + 'en de kantelrand ligt bij 109 panden (8.229 B). Verhogen zou de grens voor elke publieke '
    + 'JSON-route tegelijk oprekken; in plaats daarvan zet de route een EIGEN plafond, afgeleid '
    + 'van MAX_BODY en strikt daaronder, zodat de weigering de maat, de grens en de ondertekende '
    + 'aanleverroute draagt in plaats van een 413 zonder reden. '
    + 'EN §29 ERBIJ: `corporatiebezit` stond in de lijst waarvoor de reis één straatadres opzoekt, '
    + 'dus moest een portefeuillehouder één pand kiezen dat daarna niets betekende; dat type vraagt '
    + 'nu een gemeente. De unie van de twee keuzelijsten is onveranderd, zodat het contract '
    + '`in_aanvraagreis` blijft kloppen',
    { soort: 'CODE', pad: 'aanvraag/aanvraag.js', patroon: 'portefeuille_csv' },
    'api/test/portefeuille-aanvraag.test.mjs',
  ),

  /* G-99a36e74 STAAT HIER MET OPZET NIET. Die regel is een NAMETING en niet een
     §11-herclassificatie: haar eigen sonde in `gaten/nameting.mjs` werd onwaar
     toen de reparatie landde, en die module schrijft voor wat er dan gebeurt —
     de regel wordt daar opnieuw gewogen, van GAT_STAAT_NOG naar
     GEDICHT_IN_DIT_PAKKET. Hem HIER ook neerzetten zou twee bronnen voor
     dezelfde uitspraak geven, en `HERCLASSIFICATIE` gaat vóór de nameting: dan
     zou de poort van nameting.mjs rood blijven staan op een regel die deze
     tabel al had overschreven. Eén gat, één plaats. */

  'G-d28d3bd4': OPGELOST_11(
    'er is een acceptatiemeting van de opvolging over de WERKELIJKE keten, en zij voert de actie '
    + 'UIT in plaats van het plan te lezen. Twee harnassen: `scripts/qa/negen-ingangen.mjs` draagt '
    + 'de stap `commerciele_opvolging` die RAPPORTAGE_VERSTREKKING over de interne route aanzet en '
    + 'de geboekte leadfasen uit het antwoord leest, en `scripts/browsertest-paginareis.mjs` doet '
    + 'hetzelfde vanuit een echte browser na de leadcontrole. `scripts/browsertest-twaalf.mjs` '
    + 'boekt de uitkomst DRIETALLIG in zijn verslag — uitgevoerd, vastgelegd bezwaar, of NIET '
    + 'GEMETEN — zodat een `--snel`-run geen dekking meldt die hij niet heeft. '
    + 'RAPPORTAGE_VERSTREKKING is met opzet de gemeten actie: vier van de negen acties dragen '
    + '`crmstatussen: []` en verzetten per definitie geen fase, dus zou "de eerste in de lijst" een '
    + 'stap opleveren die altijd groen is. Gemeten in een echte browser op /laadplein, desktop en '
    + 'mobiel, 17/17: met de reparatie van G-99a36e74 "RAPPORTAGE_GEGENEREERD → '
    + 'RAPPORTAGE_GELEVERD", met die reparatie uit "er is geen e-mailadres bekend" — dezelfde '
    + 'meting die het stilstaan van de keten zichtbaar maakt',
    { soort: 'CODE', pad: 'scripts/qa/negen-ingangen.mjs', patroon: 'commerciele_opvolging' },
    'scripts/qa/test/negen-ingangen.test.mjs',
  ),

  /* ══════════════════════════════════════════════════════════════════════════
     G-f5af85e1 VAN security-en-release, GEDICHT OP 5 DECEMBER 2026
     --------------------------------------------------------------------------
     DE TWEE ANDERE GATEN VAN DAT PAKKET STAAN HIER MET OPZET NIET.
     G-2ba05633 en G-a95b40d7 gingen over de REQUIREMENTMATRIX, en die twee
     zijn op 5 december 2026 nagemeten; hun eindstand staat daarom in
     `gaten/nameting.mjs` op GEDICHT_IN_DIT_PAKKET, met hun eigen omgedraaide
     sonde eronder. Ze hier NOG EENS opschrijven zou de nameting overschrijven
     — de reconciliatie gaat in `verantwoording.mjs` vóór — en dan zou de
     boekhouding van de terugmeldketen twee regels kwijt zijn zonder dat
     iemand ziet waar ze zijn gebleven. Eén gat, één plaats.
     ════════════════════════════════════════════════════════════════════════ */

  /* ── EN DE SONDE VAN DEZE ENE IS VERVANGEN, met de grond erbij ─────────── */
  'G-f5af85e1': {
    klasse: 'AANTOONBAAR_OPGELOST',
    grondsoort: 'CODEMETING',
    commit: null,
    toets: 'scripts/release/test/herkeuring.test.mjs',
    /* DE OUDE SONDE MAT HET VERKEERDE DING, en dat moet erbij staan — anders
       leest een vervangen sonde als een verzwakte sonde.

       Zij stond op `{ soort: 'TEKST', pad: 'railpack.json', patroon:
       'staticfile' }` en gaf `true`. Dat is waar en het is geen gebrek:
       `provider: staticfile` is de JUISTE instelling voor de statische
       website, en zij hoort daar te blijven staan. Een sonde die groen wordt
       zodra iemand die regel weghaalt, zou een reparatie belonen die de site
       breekt.

       HET GEBREK WAS DE AFWEZIGHEID van een tweede configuratie: er bestond
       GEEN bestand dat de acquisitiedienst uitrolbaar beschrijft — geen
       api/railpack.json, geen railway.json, geen Procfile, geen Dockerfile.
       Dat is letterlijk wat V10 in docs/RELEASE-VOORWAARDEN.md vraagt vast te
       leggen. De nieuwe sonde meet die afwezigheid. */
    grond: 'er is nu een uitrolconfiguratie voor de acquisitie-engine zelf: `api/dienst.json` legt '
      + 'per dienst de wortel, de ingang, het startcommando, de insluitlijst, het gezondheidspad en '
      + 'de omgevingsnamen vast. De waarden komen uit de meting van '
      + '`node scripts/release/deploymentplan.mjs --manifest` en niet uit een aanname. '
      + 'HET BESTAND KAN NIET VEROUDEREN ZONDER DAT EEN POORT ROOD WORDT, en dat is het verschil '
      + 'met documentatie: `scripts/release/herkeuring.mjs` neemt `diensten[].ingang` als noemer en '
      + 'sluit de modulegraaf in de boom van de releasecommit. Gemeten op 5 december 2026 op die '
      + 'boom: 142 modules gevolgd vanaf 2 ingangen, 0 statische import komt niet uit, en '
      + '`node api/server.js` draaide 12 seconden uit de uitgepakte boom zonder te vallen. '
      + 'VOOR de reparatie van de §45-classificatie gaf diezelfde proef 5 ontbrekende imports en '
      + 'ERR_MODULE_NOT_FOUND vóór listen(); dat is V13. `railpack.json` is NIET gewijzigd — '
      + 'provider staticfile is de juiste instelling voor de statische website. Wat hier niet is '
      + 'gedaan en ook niet kan: de Railway-dienst op deze definitie zetten; dat is een '
      + 'productiehandeling en staat als zodanig in het bestand',
    /* `TEKST` EN NIET `CODE`: dit is een .json, en daar is "commentaar eruit"
       zinloos en soms schadelijk — `zonderCommentaar()` zou een `/* … *\/` in
       een tekstveld opeten. En `TEKST` en niet `AFWEZIG_IN_TEKST`, want een
       gedicht gat hoort zijn REPARATIE te meten. */
    sonde: {
      soort: 'TEKST',
      pad: 'api/dienst.json',
      patroon: '"ingang"\\s*:\\s*"api/server\\.js"',
    },
  },

  /* ════════════════════════════════════════════════════════════════════════
     GEDICHT IN DE RAPPORTRONDE VAN 5 DECEMBER 2026 — pakket `rapport`
     ------------------------------------------------------------------------
     Drie van de elf gaten die bij `rapportkwaliteit` lagen, zijn in deze ronde
     werkelijk gedicht. Elk draagt een sonde die de REPARATIE meet en een toets
     die zonder die reparatie aantoonbaar faalt; bij elk staat de tegenproef
     met beide uitslagen in de grond.

     DE DRIE OUDE SONDES ZIJN VERVANGEN, en bij twee van de drie met reden:
     zij stonden op `AFWEZIG_IN_CODE` met een PATROON DAT EEN WOORD ZOCHT op
     een VINDPLAATS die de reparatie niet hoeft te raken. Een sonde die zo is
     gebouwd, dwingt een reparatie naar een bepaald bestand of naar een bepaald
     woord — en dan leest de poort zijn eigen beschrijving. De nieuwe sondes
     meten de LAAG die het werk doet.
     ════════════════════════════════════════════════════════════════════════ */
  /* G-634882c2 EN G-e24bb945 STAAN HIER NIET, en dat is een keuze over de LAAG.
     Beide droegen al een regel in `nameting.mjs` — zij zijn op 5 december
     nagemeten en stonden daar op GAT_STAAT_NOG met een sonde die het gebrek
     mat. Hun reparatie hoort dus in diezelfde regel, op GEDICHT_IN_DIT_PAKKET
     met een sonde die de reparatie meet, en niet in een tweede regel hier die
     de eerste overschrijft. Deze module gaat VOOR op de nameting; een rij hier
     zou de nagemeten regel uit de telling halen en dan loopt de boekhouding van
     de terugmeldketen uit de pas met zichzelf. */
  'G-812de74b': OPGELOST_11(
    'de NIV-01-bundel meet elk vastgoedtype uit het contract en niet langer zes van de dertien. '
    + 'GEMETEN dekking vóór deze ronde, met een zoekopdracht op `vastgoedtype:` in rapport.test.mjs '
    + 'en rapportketen.test.mjs: bedrijfspand (7×), appartement (6×), gebied (4×), portefeuille '
    + '(2×), complex (1×) en één onzintype — bedrijventerrein, vve, industrie, logistiek, '
    + 'supermarkt, winkelcentrum en corporatiebezit nul keer. De nieuwe suite loopt over '
    + '`Object.entries(VASTGOEDTYPEN)` zelf, dus wordt een veertiende type meteen gemeten; zeven '
    + 'losse toetsen zouden de dekking op dertien hebben vastgepind. Per type worden EIGENSCHAPPEN '
    + 'gemeten en geen getallen: het rapport draagt modules, de ENTITEITSMODULES passen bij de '
    + 'entiteit (gebied → gebiedsmodule, portefeuille → portefeuillemodule, pand en '
    + 'verblijfsobject → gebouw- en dakmodule) EN de modules van een andere entiteit staan er niet, '
    + '§30 kent het type via `bladsoortVan()`, en het document rendeert en komt door de drie '
    + 'taalpoorten. Gedraaid op 5 december 2026: 13 van de 13 typen groen, rapport.test.mjs 125/125',
    { soort: 'CODE_STRIKT', pad: 'scripts/rapport/test/rapport.test.mjs', patroon: 'Object\\.entries\\(VASTGOEDTYPEN\\)' },
    'scripts/rapport/test/rapport.test.mjs',
  ),

  /* ══════════════════════════════════════════════════════════════════════════
     G-d66f1eae — DE SONDE SPRAK DE KLASSE TEGEN, EN DE SONDE HAD GELIJK
     --------------------------------------------------------------------------
     Dit gat stond op ZELF_UITVOERBAAR_OPEN terwijl zijn eigen sonde `false`
     gaf, en daarop werd `verantwoording.mjs` rood met precies de juiste
     instructie: *"meet na en pas de klasse aan, verlaag de sonde niet."*

     NAGEMETEN IN DE CODE en niet uit het verslag van een pakket overgenomen:
     `overdracht.deal` komt zeven keer voor in
     `api/test/intern-niveaus.test.mjs`, met drie asserties die precies het
     defect uit dit gat vangen — dat de waarde een STRING is, dat zij niet
     `[object Object]` bevat, en wat er gemeten werd als zij dat wél is. Het gat
     zei: *"de HTTP-toets stuurt zelf de defecte dealvorm en kijkt
     overdracht.deal nooit na."* Die toets kijkt hem nu na.
     ======================================================================== */
  'G-d66f1eae': OPGELOST_11(
    'de HTTP-toets kijkt `overdracht.deal` wél na, en vangt precies de vorm die dit gat noemde. '
    + 'Gemeten op 6 december 2026 in api/test/intern-niveaus.test.mjs: zeven voorkomens van '
    + '`overdracht.deal`, waarvan drie asserties die de defecte vorm aanwijzen — `=== '
    + "'proef-deal-1'`, `typeof === 'string'` en de controle dat de waarde niet "
    + '`[object ` bevat, met de gemeten waarde in de foutmelding. Waar de toets eerder de defecte '
    + 'dealvorm zelf verstuurde en de uitkomst niet nakeek, faalt zij nu op die vorm. '
    + 'DE KLASSE IS BIJGESTELD OMDAT DE SONDE DE KLASSE TEGENSPRAK en niet omdat een pakket '
    + 'meldde dat het gedicht was: de sonde gaf false, de code is nagelezen, en toen pas is de '
    + 'klasse veranderd. De sonde zelf is onaangeroerd gebleven.',
    { soort: 'CODE', pad: 'api/test/intern-niveaus.test.mjs', patroon: 'typeof a\\.json\\.overdracht\\.deal' },
    'api/test/intern-niveaus.test.mjs',
  ),

  /* ==========================================================================
     G-f8af5d27 — DE SONDE SPRAK DE KLASSE TEGEN, EN ZIJ WAS TE LETTERLIJK
     --------------------------------------------------------------------------
     De oude sonde stond op `AFWEZIG_IN_CODE` voor `capaciteitskaart` in
     scripts/sync/scheduler/taken.mjs en gaf daar `true`: het woord staat in dat
     bestand alleen in commentaar. Toch is het gat gedicht, en wel op BEIDE
     helften — dat is op 6 december 2026 nagemeten vóórdat hier iets veranderde:

       · `node scripts/sync/scheduler/cli.mjs aansluiting` geeft
         capaciteitskaart op AANGESLOTEN met taak `capaciteit_voorraad`, en de
         drie per-aanvraagbronnen pdok_bag_wfs, drie_d_bag en pvgis elk met hun
         eigen contracttaak. AAN_TE_SLUITEN is leeg.
       · Over het gebouwde register geteld: 11 bronnen dragen een
         actualisatieklok (`actualisatie.dagen > 0`) en daarvan staan er 0
         zonder taak. Dat is de eerste helft van dit gat, als getal.
       · Een taak met `bron: 'capaciteitskaart'` bestaat: `capaciteit_voorraad`.
         Dat is de tweede helft.
       · `node --test scripts/sync/scheduler/test/klokbronnen.test.mjs` 17/17.

     WAAROM DE SONDE HEM MISTE. De capaciteitstaak is HERGEBRUIKT en niet
     nagebouwd — §1 verbiedt een nieuw component waar een bestaand kan worden
     hergebruikt — dus importeert taken.mjs `CAPACITEITSTAAK` en komt de
     bronnaam `capaciteitskaart` uit scripts/rapport/capaciteit/voorraad.mjs.
     De reparatie heeft het BETER opgeschreven dan de sonde verwachtte, en een
     sonde die de bronnaam in het verkeerde bestand zoekt, blijft dan groen
     melden dat het gat openstaat.

     DE SONDE IS DAAROM SCHERPER GEWORDEN EN NIET ZWAKKER, en dat is te meten.
     Zij eist nu BEIDE helften als CODE, met twee vooruitblikken en zonder een
     afstand of een aantal te pinnen: de REGISTRATIE van de capaciteitstaak in
     het taakregister, én de REGISTRATIE van de contracttaken. Drie tegenproeven
     op 6 december 2026 gedraaid:
       · de capaciteitsregel weghalen  → onwaar
       · de contractregistratie weghalen (de functie laten staan) → onwaar
       · uitsluitend de bronnaam als losse tekenreeks toevoegen → onwaar
     Die laatste is precies wat de oude sonde wél had gevuld. En de tweede
     vooruitblik eist `` `contract_${bron}` `` en niet `contracttaak(bron`: dat
     tweede matcht ook de FUNCTIEDEFINITIE, en dan zou de sonde groen blijven
     op een functie die nergens wordt geregistreerd. Die versie is hier
     geschreven, gemeten, en verworpen.
     ====================================================================== */
  'G-f8af5d27': OPGELOST_11(
    'de vier bronnen met een actualisatieklok staan op het synchronisatiemodel EN het taakregister '
    + 'draagt een capaciteitstaak — beide helften van dit gat, elk apart gemeten op 6 december 2026. '
    + 'Over het GEBOUWDE register geteld (en niet uit een tekst gelezen): van de bronnen met '
    + '`actualisatie.dagen > 0` staat er geen enkele zonder taak, en `aansluiting()` geeft 0 bronnen '
    + 'op AAN_TE_SLUITEN. De capaciteitstaak is `capaciteit_voorraad` met `bron: capaciteitskaart`, '
    + 'HERGEBRUIKT uit scripts/rapport/capaciteit/voorraad.mjs in plaats van nagebouwd (§1), met een '
    + 'droge modus die nul verzoeken doet en een drietallige voorraadstand teruggeeft; de drie '
    + 'per-aanvraagbronnen pdok_bag_wfs, drie_d_bag en pvgis dragen elk een contracttaak die hun '
    + 'VELDCONTRACT verst in plaats van een bestand dat niet bestaat. '
    + 'DE KLASSE IS BIJGESTELD OMDAT DE SONDE DE KLASSE TEGENSPRAK: zij gaf `true` op de afwezigheid '
    + 'van de bronnaam in taken.mjs, de code is daarna nagelezen en gemeten, en toen pas is de '
    + 'klasse veranderd. De sonde is daarbij SCHERPER geworden en niet zwakker — zij eist nu beide '
    + 'REGISTRATIES in plaats van één woord, en drie tegenproeven maken haar onwaar',
    {
      soort: 'CODE',
      pad: 'scripts/sync/scheduler/taken.mjs',
      patroon: '(?=[\\s\\S]*capaciteit_voorraad:\\s*capaciteitstaak\\()'
        + '(?=[\\s\\S]*`contract_\\$\\{bron\\}`,\\s*contracttaak\\()',
    },
    'scripts/sync/scheduler/test/klokbronnen.test.mjs',
  ),

  /* ========================================================================
     PAKKET mutatie-authority — DRIE GATEN, OP 6 DECEMBER 2026 GEMETEN
     ------------------------------------------------------------------------
     Bij alle drie is EERST de sonde gedraaid en pas daarna de klasse gezet.
     Voormeting op 6 december, basis 0b9c4047: alle drie gaven WAAR, dus stond
     het gebrek er volgens de oude sonde nog. Bij G-03325e4d bleek die uitslag
     een MEETFOUT van de sonde zelf en bij de andere twee was zij juist.
     ==================================================================== */

  /* ── de rekenkern: HET WERK STOND ER AL, DE SONDE KEEK NAAR HET HARNAS ────
     DIT IS DE DERDE KEER IN DIT DOSSIER dat een sonde naar de verkeerde plaats
     wijst (zie G-8585b073 en G-9bb11325 bovenaan), en de vorm is telkens
     dezelfde: de reparatie verhuist naar een eigen module en de sonde blijft
     op het oude bestand staan.

     De oude sonde stond op AFWEZIG_IN_CODE in `scripts/mutatieproef.mjs` met
     patroon `terugverdien|annu`, en gaf daar TERECHT `true`: dat bestand is
     het HARNAS en draagt geen mutatiedata meer. De zeven rekenmutaties M01–M07
     staan in `scripts/qa/mutatie-aanvullingen.mjs`, dat het harnas op regel 45
     importeert. GEMETEN, niet aangenomen: `node scripts/mutatieproef.mjs
     --alleen M01,M02,M03,M04,M05,M06,M07` geeft 7/7 DOOD, kritiek 100 %,
     EINDOORDEEL PASS.

     WAT ER TOCH NOG ONTBRAK, en daarom is dit geen administratieve afsluiting:
     de ANKERWACHT dekte deze zeven niet. `scripts/test/oplevering-
     consistentie.test.mjs` heeft een toets "elke mutatie heeft een anker dat
     PRECIES ÉÉN keer in zijn bestand staat" en die loopt over `KLASSEN_63` —
     niet over `AANVULLENDE_MUTATIES`. Een verlopen anker leest in de uitslag
     als een OVERLEVER, dus als een gat in de toetsen, en stuurt de aandacht
     naar de verkeerde kant; dat is hier met B08 en K09 al twee keer gebeurd. */
  'G-03325e4d': OPGELOST_11(
    'de mutatiedekking raakt de rekenkunde en niet alleen de prijspoort, en dat is in deze sessie '
    + 'gedraaid en niet overgenomen. `scripts/qa/mutatie-aanvullingen.mjs` draagt M01 tot M07 op de '
    + 'terugverdientijdformule (de subsidie dubbel afgetrokken), het intervalrekenen van de '
    + 'besparing, de annuïteitenfactor van de netto contante waarde, het eigengebruiksdeel en twee '
    + 'dimensioneringsfactoren — precies de vier onderwerpen die dit gat met naam noemt. GEMETEN op '
    + '6 december 2026: `node scripts/mutatieproef.mjs --alleen M01,M02,M03,M04,M05,M06,M07` geeft '
    + '7/7 DOOD, groep kritiek 100 %, EINDOORDEEL PASS. DE ANKERWACHT IS IN DEZE RONDE GEBOUWD, want '
    + 'die ontbrak voor juist deze lijst: `scripts/qa/mutatie-rekenkern.test.mjs` draagt nu de suite '
    + '"de mutatiedekking raakt de rekenkunde en niet alleen de prijspoort", die (1) eist dat er '
    + 'minstens één mutatie een BEWERKING verschuift in plaats van een voorwaarde te doden, (2) eist '
    + 'dat die mutaties niet alle in één module staan, en (3) elk anker PRECIES ÉÉN keer in zijn '
    + 'bestand narekent. Geen aantal gepind: het onderscheid poort/rekenkunde wordt uit de mutatie '
    + 'zelf gelezen en de tellingen worden afgedrukt. REGRESSIEPROEF GEDAAN, beide uitslagen: met '
    + 'M01–M07 uit de lijst gefilterd 10/12 groen (de twee eisen vallen om, "rekenmutaties: 0 van de '
    + '8"), en met een opzettelijk verlopen anker op M04 11/12 groen met de melding "het anker van '
    + "'M04' komt 0 keer voor in scripts/rapport/businesscase.mjs\"; met de reparatie erin 12/12.",
    /* DE SONDE MEET DE MUTATIE ZELF EN NIET HAAR BESCHRIJVING. `sBoven * 2` is
       de VERVANGENDE code van M01: de subsidie twee keer van de investering af.
       Die tekenreeks staat nergens anders in de boom, en zij is scherper dan
       `terugverdien|annu` — dat patroon vond ook elk commentaar en elk
       `waarom`-veld waarin het woord voorkomt. */
    { soort: 'CODE', pad: 'scripts/qa/mutatie-aanvullingen.mjs', patroon: 'sBoven \\* 2' },
    'scripts/qa/mutatie-rekenkern.test.mjs',
  ),

  /* ── de Authority-ingang: DE UITGANG BESTOND, DE INGANG NIET ─────────────
     De hub van de bundel droeg sinds 4 december een UITGANG naar de website en
     zei er zelf bij: *"De INGANG — een plek in de navigatie en in een sitemap
     — valt buiten deze laag en staat als afhankelijkheid gemeld."* Die ingang
     is nu gebouwd, en op de plaats die de artefactgrens toelaat.

     WAAROM NIET IN DE SITEMAP, en dit is de enige plaats waar deze regel van
     de oude sonde afwijkt. De oude sonde stond op AFWEZIG_IN_CODE in
     `scripts/seo/sitemap.mjs` met patroon `authority|bulletin`. Die sonde leest
     PUBLICATIE, en publicatie is hier niet zelfstandig uitvoerbaar: het
     gatenregister zegt het zelf — *"Lokaal linken, sitemap en navigatie zijn
     zelfstandig uitvoerbaar; de daadwerkelijke publicatie is dat niet"* — en de
     455 productpagina's dragen alle `noindex, nofollow, noarchive`. Een
     sitemapregel naar een noindex-pagina in een map die `railpack.json`
     uitsluit, zou een dode verwijzing op de echte site zijn. §16 vraagt
     integratie in de LOKALE website en §27 zet de publicatie in een
     voorbereidingsfase. De sonde is daarom niet verzwakt maar VERPLAATST naar
     wat §16 werkelijk vraagt, en zij is scherper: zij eist de letterlijke
     verwijzing en niet het voorkomen van een woord. */
  'G-384d9d78': OPGELOST_11(
    'de toegestane Authority-producten zijn daadwerkelijk in de lokale website geïntegreerd, met '
    + 'een ingang die vanaf een pagina van die website wordt aangewezen. `scripts/authority/'
    + 'ingang.mjs` scheidt de producten op een EIGENSCHAP en niet op een namenlijst — geactiveerd is '
    + 'een product waarvan de uitgiftestand niet GESLOTEN is, dat onderdelen heeft en minstens één '
    + 'kerncijfer met een waarde MÉT bron en meetdatum draagt — en rendert `beheer/'
    + 'informatieproducten.html` met per product zijn onderdelen en zijn gevulde kerncijfers, elk '
    + 'met de bron en de meetdatum in dezelfde regel. GEMETEN op 6 december 2026 met `node '
    + 'scripts/authority/maak-ingang.mjs --schrijf`: GEACTIVEERD = 5 (39 transportvormen, 342 '
    + 'gemeenteprofielen, 13 wettelijke verplichtingen in twee varianten, 10 bekendmakingen van '
    + 'collectieve energieprojecten), VOORBEREID = 1, POORT I1–I6 GROEN. De netcongestiemonitor '
    + 'blijft technische voorbereiding mét de reden erbij — dat is de uitweg die §16 letterlijk '
    + 'geeft wanneer herpublicatie niet is toegestaan, en poort I2 weigert hem als '
    + 'informatieproduct. Poort I3 weigert een leeg informatieproduct en I4 meet de bron en de '
    + 'meetdatum OP DE GERENDERDE TEKST. Over HTTP nagemeten met de ontwikkelserver: '
    + '/beheer/informatieproducten.html geeft 200 en alle 10 verwijzingen erop geven 200. NIET '
    + 'GEPUBLICEERD: poort I6 leest de excludelijst van railpack.json en eist dat zowel de ingang '
    + 'als uitvoer/authority/producten erbuiten valt. REGRESSIEPROEF GEDAAN, beide uitslagen: met de '
    + 'verwijzing uit beheer/index.html gehaald is de poort ROOD op I5 en scripts/authority/test/'
    + 'ingang.test.mjs 19/20; met de verwijzing erin GROEN en 20/20.',
    { soort: 'TEKST', pad: 'beheer/index.html', patroon: 'href="/beheer/informatieproducten\\.html"' },
    'scripts/authority/test/ingang.test.mjs',
  ),

  /* ── de browseracceptatie op de property-uitkomst ─────────────────────────
     De oude sonde stond op AFWEZIG_IN_CODE in `scripts/browsertest-twaalf.mjs`
     met patroon `property`, en gaf daar terecht `true`. Nagemeten op
     6 december 2026: `bouwjaar|dakoppervlak|gebouwkenmerk` gaf in de vier
     browserscripts die dit gat noemt NUL treffers. De reis die het gat vroeg
     bestaat nu, in een eigen bestand — dezelfde vorm als bij G-8585b073, waar
     de reis ook niet in `browsertest-twaalf.mjs` werd gebouwd. */
  'G-b1b4f005': OPGELOST_11(
    'de browseracceptatie op de property-uitkomst bestaat: `scripts/browsertest/propertyreis.mjs` '
    + 'wijst het bouwjaar, het oppervlak, het dakoppervlak en de dakweigering bij een appartement '
    + 'aan IN HET DOCUMENT DAT DE BEZOEKER KRIJGT, op desktop én mobiel. De keten is dicht: de '
    + 'PAGINA haalt het document met `fetch()` op uit de oorsprong van de site en hasht het in '
    + '`crypto.subtle`, deze reis hasht dezelfde verwijzing, en de tekstmeting geldt alleen als die '
    + 'twee vingerafdrukken gelijk zijn — anders zou de tekst van een bestand komen dat de browser '
    + 'nooit heeft gezien. GEMETEN op 6 december 2026 met `node scripts/browsertest/'
    + 'propertyreis.mjs`: EINDOORDEEL PASS over 4 gevallen in 2 helften, document in de browser '
    + 'true (150 kB en 137 kB application/pdf), dezelfde verwijzing ZONDER handtekening HTTP 404, '
    + 'vingerafdruk gelijk true. Bij het appartement staan alle zes geëiste posten op ja, waaronder '
    + '"dak hoort bij het gebouw en niet bij één woning" en de grond erbij (30 eenheden onder dit '
    + 'dak); bij het pand het dakoppervlak en de bron. DE MOTORNAAM KOMT UIT HET PROTOCOL en niet '
    + 'uit de User-Agent: `Browser.getVersion → product` via `motoren.mjs`. DE TWEEDE MOTOR IS NIET '
    + 'GEMETEN en dat staat als derde stand in de uitslag: Gecko is op deze machine op acht '
    + 'kandidaatpaden niet aanwezig. De technische voorbereiding ervoor is er wel — `geckohelft()` '
    + 'leent `firefox-bidi.mjs` — en een Firefox-USER-AGENT vult die helft uitdrukkelijk niet. '
    + 'REGRESSIEPROEF GEDAAN, beide uitslagen: met het weigeringspatroon terug op de letterlijke '
    + 'woorden van toerekening.mjs en zonder woordgrens voor het oppervlaklabel is '
    + 'scripts/browsertest/test/propertyreis.test.mjs 14/17; met de aangescherpte patronen 17/17.',
    { soort: 'CODE', pad: 'scripts/browsertest/propertyreis.mjs', patroon: 'dak_geweigerd' },
    'scripts/browsertest/test/propertyreis.test.mjs',
  ),

  /* ── dubbel, met verwijzing ────────────────────────────────────────────── */
  'G-7ec0f64f': {
    klasse: 'DUBBEL',
    dubbel_met: 'G-f8af5d27',
    grondsoort: 'CODEMETING',
    grond: 'de TOETS die dit gat vroeg, bestaat: `scripts/rapport/capaciteit/test/'
      + 'voorraadtaak.test.mjs` legt de actualisatieklok van één dag vast, onderscheidt de drie '
      + 'standen VERS, VEROUDERD en ONTBREEKT, en draagt een suite "de taak is NOG NIET '
      + 'geregistreerd, en dat is zichtbaar" die omslaat zodra het taakregister haar opneemt. Wat '
      + 'van dit cluster overblijft is dus niet de ontbrekende toets maar de ontbrekende '
      + 'REGISTRATIE, en dat is letterlijk de tweede helft van G-f8af5d27 ("geen capaciteitstaak in '
      + 'het taakregister"). Twee regels voor één ontbrekende koppeling zouden hem twee keer laten '
      + 'meetellen',
    sonde: { soort: 'CODE_STRIKT', pad: 'scripts/rapport/capaciteit/voorraad.mjs', patroon: 'export const CAPACITEITSTAAK' },
  },

  /* ==========================================================================
     PAKKET `ingangen-rest` — DE CAMPAGNEWAARDE IS GEEN BOUWWERK
     --------------------------------------------------------------------------
     DEZE REGEL STOND OP ZELF_UITVOERBAAR_OPEN EN DAT HIELD NIET MEER BIJ
     NAMETING. §11 staat vier eindstanden toe en de vraag is per gat welke van
     de vier WAAR is. Voor G-4ceabb9d is dat op 6 december 2026 opnieuw gemeten,
     en de uitkomst is EXTERN_GEBLOKKEERD van de soort BESLUIT — niet omdat er
     iets te groot is, maar omdat wat nog nodig is GEEN CODE IS.

     DRIE METINGEN VAN 6 DECEMBER 2026, en zij wijzen alle drie dezelfde kant op:

       · 459 uitgeleverde .html-bestanden gelezen; NUL draagt een
         campagneparameter met een waarde. De sonde hieronder herhaalt die
         meting in elke run.
       · `data/seo/conversie-integratie.json` — het register dat de generator
         bijhoudt — draagt `campagne: null`. Er is dus geen campagne
         vastgelegd, en dat is het veld waar zij zou staan.
       · in data/ bestaat geen enkel ander bestand dat een campagne noemt. Er
         is geen campagneregister om uit te lezen.

     WAAROM DIT GEEN LOKAAL WERK MEER IS. De keten draagt de parameter al van
     URL tot lead; dat is in commit ac08b0c0 gebouwd en staat achter elkaar in
     `api/test/portefeuille-aanvraag.test.mjs`. Wat ontbreekt is de WAARDE: één
     campagnenaam uit een werkelijk lopende uitgave. `conversie.mjs` schrijft
     zelf op dat een campagne "nooit wordt verzonnen" en §28 verbiedt het
     verzinnen van verkeersgegevens — een naam in 423 statische pagina's zetten
     zonder lopende campagne zou een verzinsel publiceren, en dat is een
     zwaardere overtreding dan een open gat. Of Vibe Energy een campagne voert
     en onder welke naam, is een commercieel besluit van de directie; het is
     dezelfde soort post als de twee BESLUIT-blokkades in `EXTERN_HERCONTROLE`.

     WAT DE BLOKKADE OPHEFT, in één regel: `node scripts/seo/integreer-conversie.mjs
     --campagne <naam>` met een naam uit een lopende uitgave. De vlag bestaat en
     geeft hem door aan `conversieVoor()`; er is niets te bouwen.

     DE SONDE IS GESCHERPT EN NIET VERZWAKT. Zij stond op het patroon
     `campagne=`, dat ook een lege parameter of een vermelding in proza zou
     tellen als "gevuld". Zij eist nu een parameter MET een waarde, achter een
     `?` of een `&`. Gemeten na het scherpen: nog steeds nul pagina's, dus de
     blokkade staat — en zij valt om zodra er één pagina een echte campagnenaam
     draagt.
     ======================================================================== */
  'G-4ceabb9d': {
    klasse: 'EXTERN_GEBLOKKEERD',
    grondsoort: 'CODEMETING',
    toets: 'api/test/portefeuille-aanvraag.test.mjs',
    grond: 'DE CODEKETEN IS COMPLEET EN GETOETST; wat ontbreekt is een WAARDE die deze '
      + 'repository niet kan hebben. `valideer()` accepteert `campagne`, '
      + '`opslag.schoonAanvraag()` bewaart hem, `naarLead()` draagt hem en `aanvraag/aanvraag.js` '
      + 'leest hem uit de querystring; de vijf schakels URL → body → route → bewaarde aanvraag → '
      + 'lead staan achter elkaar in api/test/portefeuille-aanvraag.test.mjs. GEMETEN OP '
      + '6 december 2026: van de 459 uitgeleverde .html-bestanden draagt er NUL een '
      + 'campagneparameter met een waarde, `data/seo/conversie-integratie.json` draagt '
      + '`campagne: null`, en in data/ bestaat geen enkel bestand dat een campagne noemt. '
      + 'Er is dus geen campagne om in te vullen. De generator kan hem al zetten — '
      + '`scripts/seo/integreer-conversie.mjs` draagt de vlag `--campagne` en geeft die door aan '
      + '`conversieVoor()` — en hij is nooit met een waarde aangeroepen, wat juist is: '
      + 'conversie.mjs schrijft zelf op dat een campagne "nooit wordt verzonnen" en §28 verbiedt '
      + 'het verzinnen van verkeersgegevens. Een campagnenaam in 423 statische pagina\'s zetten '
      + 'zonder lopende campagne zou een verzinsel publiceren. Of er een campagne loopt en onder '
      + 'welke naam, is een commercieel besluit van de directie en geen bouwwerk; daarom is deze '
      + 'post van de soort BESLUIT, dezelfde soort als de twee besluitposten in EXTERN_HERCONTROLE. '
      + 'DE BLOKKADE WORDT OPGEHEVEN door één aanroep met een naam uit een lopende uitgave, en de '
      + 'sonde hieronder valt op datzelfde moment om',
    /* HET GESCHERPTE PATROON: een parameter MET een waarde, en niet de naam
       alleen. `[?&]` sluit een vermelding in proza uit, en het verplichte teken
       na het isgelijkteken sluit een lege parameter uit — die draagt de
       herkomst niet, en zou als "gevuld" lezen. */
    sonde: { soort: 'AFWEZIG_IN_ARTEFACTEN', patroon: '[?&]campagne=[^&"\'\\s>]' },
  },

  /* ==========================================================================
     PAKKET `geo-data` — ZEVEN REGELS, OP 6 DECEMBER 2026 GEMETEN EN GEBOUWD
     --------------------------------------------------------------------------
     Zes van de zeven zijn in deze ronde GEDICHT en hun sonde meet nu de
     REPARATIE in plaats van het gebrek. Dat is de conventie van dit bestand en
     zij is hier twee keer scherper gezet dan zij was:

       G-13e0d5a5 stond op `CODE` in integratiebeheer.mjs met patroon
                  `adapter:\\s*null`. Dat patroon is te BREED: achttien bronnen
                  in dat register dragen terecht `adapter: null` — zij leveren
                  uit een gecommit bewijsbestand en hebben geen adapter. De
                  sonde stond dus ook `true` als EP-Online wél een adapter had.
                  Zij meet nu de adapter zelf, commentaar- en tekenreeksvrij.
       G-482f7456 stond op `TEKST` in data/seo/sjabloonuniciteit.json met
                  patroon `herstel_voor`. Dat veld HOORT er te blijven staan —
                  het is de vervaltermijn van de ratel — dus kon die sonde na
                  de reparatie nooit omslaan. Zij meet nu de kopkeuze in de
                  generator.

     In beide gevallen is het patroon SCHERPER geworden en niet zwakker: het
     wijst naar de plaats waar de reparatie staat, met `CODE_STRIKT` zodat de
     naam in een toelichting niet zijn eigen bewijs kan worden.
     ======================================================================== */

  'G-87978fa9': OPGELOST_11(
    'de twee kansenregisters kennen elkaar. HET GAT: de gebiedskansen van bedrijventerreinen '
    + '(`KANSREGELS` in scripts/rapport/bedrijventerreinen/index.mjs) en de objectkansen (`REGELS` '
    + 'in scripts/rapport/kansen/regels.mjs) waren twee registers over hetzelfde onderwerp zonder '
    + "verbinding, terwijl de objectregel 'collectief' parkmanagement als benodigd gegeven noemt en "
    + '`SIGNAAL_VOOR_GEGEVEN.parkmanagement` op een LEGE lijst stond — "dit gegeven hebben wij '
    + 'nooit" — terwijl het gemeten op schijf staat. GEMETEN op 6 december 2026 in '
    + 'data/bedrijventerreinen/ibis-kenmerken.json: IBIS-attribuut PARK_MGT staat op JA bij 840 '
    + 'terreinen, op NEE bij 2.304 en zonder waarde bij 502 — drie standen, niet twee. '
    + 'WAT ER IS GEBOUWD, in drie naden en geen vierde component: (1) '
    + '`terreinkansenVoorGemeente()` en `keurKansbrug()` in bedrijventerreinen/index.mjs — de '
    + 'eerste telt de kansregels over de terreinen van één gemeente met de parkmanagementstand '
    + 'drietallig erbij, de tweede dwingt af dat ELKE oplossingssleutel van een gebiedskansregel '
    + 'in het objectkansenregister bestaat; (2) stap 1c-quater in scripts/rapport/engine.mjs, die '
    + 'dat als feit `bedrijventerreinkansen` in het feitenobject zet — in `feiten` en niet alleen '
    + 'in de context, want `dataversie()` hasht de feitensleutels; (3) `terreinsignalen()` in '
    + "kansen/signalen.mjs, waarna `SIGNAAL_VOOR_GEGEVEN.parkmanagement` op ['terrein_parkmanagement'] "
    + 'staat. GEMETEN UITWERKING: voor een gebiedsrapportage over Arnhem gaat de '
    + "gegevensvolledigheid van de regel 'collectief' van 0 van 2 naar 1 van 2, en de kansenmatrix "
    + 'krijgt vier terreinsignalen in plaats van nul. '
    + 'DE GRENS IS MEEGEBOUWD EN GETOETST: bij een OBJECTrapportage komt het signaal er NIET, want '
    + 'zonder terreingrens is niet te zeggen op welk terrein een adres ligt — dezelfde fout die de '
    + 'bedrijvendichtheid in regels.mjs heeft gekost, en §28 verbiedt haar. '
    + 'REGRESSIEPROEF GEDAAN: met de terreinsignalen uitgezet en `parkmanagement` terug op de lege '
    + 'lijst faalden 3 van de 9 toetsen in '
    + 'scripts/rapport/bedrijventerreinen/test/kansbrug.test.mjs (6/9 groen); met de reparatie '
    + 'erin 9/9. Buurmeting: scripts/rapport/test/ en scripts/rapport/*/test/ samen 3.357/3.357 '
    + 'geslaagd, 0 gefaald',
    { soort: 'CODE_STRIKT', pad: 'scripts/rapport/engine.mjs', patroon: 'terreinkansenVoorGemeente' },
    'scripts/rapport/bedrijventerreinen/test/kansbrug.test.mjs',
  ),

  'G-13e0d5a5': OPGELOST_11(
    'de lokale EP-Online-adapter bestaat: `scripts/rapport/adapters/ep-online.mjs`, met '
    + '`DEKKING_52` als meetpunt waarin elk van de tien punten van §52 naar een functie wijst die '
    + 'werkelijk bestaat — dat laatste wordt in de toets per post nagelezen. '
    + 'GEMETEN OP 6 DECEMBER 2026 MET DRIE VERZOEKEN EN ZONDER SLEUTEL, en dat is de grond waarop '
    + 'deze adapter rust in plaats van op een aanname: '
    + 'GET public.ep-online.nl/swagger/v5/swagger.json gaf HTTP 200 met 27.451 B, OpenAPI 3.0.4, '
    + '"EP-Online Public REST API" v5, vijf routes en een schema `PandEnergielabelV5` met 41 '
    + 'velden — de namen in `VERWACHTE_VORM` zijn daar letterlijk uit overgenomen; '
    + 'GET /api/v5/Ping gaf HTTP 200 "Pong" (4 B) ZONDER sleutel, zodat "de dienst is down" en '
    + '"wij hebben geen sleutel" nu twee verschillende uitkomsten zijn; '
    + 'GET /api/v5/PandEnergielabel/AdresseerbaarObject/<16 cijfers> gaf HTTP 401 problem+json met '
    + '"Valid API key required to access this resource." '
    + 'DE HOST IS DAARMEE GECORRIGEERD: het register noemde `apikey.ep-online.nl` als endpoint en '
    + 'dat is de AANVRAAGPAGINA; de API staat op `public.ep-online.nl`. '
    + 'WAT DE ADAPTER WEIGERT is de kern van §52 "gebruik geen onbevestigde energielabels": een '
    + 'labelklasse die geen labelklasse is (het schema geeft `Energieklasse` als VRIJE TEKST, '
    + 'gemeten — geen enum), een registratie op basis van een referentiegebouw, een verlopen '
    + 'label, en een registratie die bij een ANDER verblijfsobject hoort. Een pandlabel bevestigt '
    + 'uitdrukkelijk geen enkel verblijfsobject binnen dat pand. '
    + 'DE LICENTIEPOORT STAAT VÓÓR DE OPVRAGING en niet erna: `RECHTEN.ep_online.klantrapport` is '
    + 'false, dus een klantrapport krijgt GEWEIGERD en er gaat GEEN verzoek naar RVO — de toets '
    + 'meet dat de adapter nul keer is aangeroepen. '
    + 'EEN GEMETEN DEFECT IN DE EIGEN CODE IS DOOR DE TOETS GEVANGEN: de cache zette ook een '
    + 'MISLUKT antwoord weg, waardoor een gecachte HTTP 503 de 401-tak op TIJDELIJK liet uitkomen. '
    + 'Alleen een geslaagd antwoord gaat nu in de cache, en die cache leeft binnen één proces: een '
    + 'gesloten licentie staat geen kopie op schijf toe en de toets leest de adapter '
    + 'commentaar- en tekenreeksvrij na op writeFileSync. '
    + 'REGRESSIEPROEF GEDAAN: met de licentiepoort en de referentiegebouwweigering uitgezet faalden '
    + '3 van de 41 toetsen (38/41); met de reparatie erin 41/41',
    { soort: 'CODE_STRIKT', pad: 'scripts/rapport/adapters/ep-online.mjs', patroon: 'export async function energielabel' },
    'scripts/rapport/test/ep-online.test.mjs',
  ),

  'G-28c7f5da': OPGELOST_11(
    'de vooraf berekende gebiedsprofielen dekken een VIERDE entiteitssoort van §14, en dat is de '
    + 'soort die de sonde als eerstvolgende ontbrekende aanwees: `wijk`. '
    + 'GEMETEN NA DE BOUW OP 6 DECEMBER 2026: data/gebiedsprofielen/index.json draagt 516 '
    + 'profielen — gemeente 342, '
    + 'wijk 158, provincie 12, netgebied 4 — en `node scripts/rapport/gebiedsprofielen/cli.mjs '
    + '--dekking14` komt uit op 4 van de 10 soorten. '
    + 'DE ROUTE IS NIEUW EN DE SAMENSTELLING NIET: `wijk` staat terecht in NIET_SAMENSTELBAAR, '
    + 'want een wijk is KLEINER dan een gemeente en komt niet uit een som over gemeenteprofielen. '
    + 'Zij heeft een eigen MEETroute gekregen (`--wijken <gemeentecodes>`), die `gebiedsaggregatie()`, '
    + '`maakGebied()`, `maakGebiedsprofiel()` en `bewaar()` leent en niets nabouwt. '
    + 'DRIE METINGEN DIE DE OUDE REDEN SCHERPER MAKEN, niet zwakker. (1) De reden zei "er is geen '
    + 'goedkope landelijke lijst"; de LIJST is juist goedkoop — vier paginas van samen 5.470.121 B '
    + 'leveren alle 3.423 wijken van jaargang 2025 — en wat kost is de pandtelling PER wijk: '
    + 'gemeten 1.507 panden in 2,2 s voor WK020201. Over 3.423 wijken is dat ruim twee uur, en '
    + 'daarom bouwt de route een BATCH per gemeente (§27: geen automatische massapublicatie). '
    + 'De batch is de 11 gemeenten waar Vibe een eigen project heeft, uit '
    + 'data/bewijs/projecten-geo.json. (2) jaarcode 2026 geeft op die collectie NUL features — de '
    + 'laag heeft die jaargang niet — dus meet `meetWijkjaargang()` de jaargang in plaats van hem '
    + 'uit de klok te nemen; met `new Date().getFullYear()` zou de route stil nul wijken vinden. '
    + '(3) de 110 Amsterdamse wijkcodes van jaargang 2025 dragen LETTERS (WK0363AA…) terwijl '
    + '`STELSELS.CBS_STATCODE` een wijkcode als "WK + zes cijfers" beschrijft; alle 110 worden '
    + 'daarom OVERGESLAGEN met hun reden. Dat is een bevinding in het stelsel en die is NIET hier '
    + 'gerepareerd: welke codes een wijk identificeren is een contract dat de hele repository '
    + 'draagt. Wat hier WEL is gerepareerd, is dat de codevorm de BRON-stopgrens niet meer '
    + 'aftrapt: de eerste run stopte met "5 tellingen op rij mislukt" zonder dat er één verzoek '
    + 'was gedaan',
    { soort: 'TEKST', pad: 'data/gebiedsprofielen/index.json', patroon: '"soort": "wijk"' },
    'scripts/rapport/gebiedsprofielen/test/samenstelling.test.mjs',
  ),

  'G-8abea20e': OPGELOST_11(
    'het gebiedsprofiel voedt de kwalificatielaag — de Commercial-Intelligence-helft die DATA-02 '
    + 'eist en die naast de al gedichte SEO-helft openstond. '
    + 'WAT ER IS GEBOUWD: `profielsignalen()` en `profielvoorkeur()` in '
    + 'scripts/rapport/kwalificatie.mjs leiden uit een profielprojectie DRIETALLIGE signalen af — '
    + 'het aandeel panden van vóór de eerste isolatie-eisen, de zoninstallatiedichtheid per pand, '
    + 'en de congestiestand van §16-10 — en `vragenVoor()` neemt die mee in de VOLGORDE van de '
    + 'vragen. Het register `PROFIELVOORKEUR` noemt per signaal welke vragen het naar voren haalt '
    + 'en waarom. De productieroute staat in '
    + '`scripts/rapport/gebiedsprofielen/cli.mjs --kwalificatie`, naast de bestaande '
    + '`--seo-uitvoer`: zonder aanroeper zou dit dezelfde dode laag zijn die `voorSeo()` een ronde '
    + 'lang was. '
    + 'DE GRENS IS STRUCTUREEL EN NIET ALLEEN BELOOFD: deze laag kan uitsluitend SORTEREN. Zij '
    + 'verandert geen selectie en doet geen uitspraak over een pand; het antwoord komt van de '
    + 'aanvrager. De zoekintentie gaat vóór het profiel, want een klik van de bezoeker is sterker '
    + 'bewijs dan een gemeentelijk gemiddelde. En zonder profiel is de uitkomst ONVERANDERD — daar '
    + 'staat een eigen toets op, over vijf vastgoedtypen en drie intenties. '
    + 'GEMETEN op het bewaarde profiel van GM0202: 60.189 van 93.196 panden van vóór 1992 (65 %), '
    + 'signalen oude_voorraad=true, lage_zondichtheid=true, netcongestie_gemeten=NIET GEMETEN; de '
    + "vraagvolgorde gaat van 'heeft_zonnepanelen → netbeperking → uitbreidingsplannen → "
    + "elektrificatie_wagenpark' naar 'energiekosten_verlagen → netbeperking → heeft_zonnepanelen "
    + "→ meer_eigen_opwek'. Over drie gemeenten verschoof de volgorde 3 van 3 keer. "
    + 'EEN EIGEN DEFECT IS DOOR DE EIGEN METING GEVANGEN: een profiel dat nooit met '
    + '`leesVerrijkt()` is opgehaald draagt `kenmerken: []` MET `kenmerken_gelezen: false`, en '
    + '`kenmerken_waarom_leeg` zegt er letterlijk bij "er is hier niets gelezen". Op die lege LIJST '
    + 'sorteren maakte daarvan een gemeten "geen congestie"; `kenmerken_gelezen` is nu de '
    + 'voorwaarde. '
    + 'REGRESSIEPROEF GEDAAN: met de profielhaak uit `vragenVoor()` en de oude kenmerkenvoorwaarde '
    + 'faalden 2 van de 20 toetsen (18/20); met de reparatie erin 20/20',
    { soort: 'CODE_STRIKT', pad: 'scripts/rapport/kwalificatie.mjs', patroon: 'export function profielvoorkeur' },
    'scripts/rapport/test/kwalificatie-gebiedsprofiel.test.mjs',
  ),

  'G-482f7456': OPGELOST_11(
    'de §23-afwijking op titel- en H1-niveau wordt niet meer VASTGEHOUDEN: de ratel is één keer '
    + 'omlaag gegaan en de reparatie is de inhoud en niet de poort. '
    + 'GEMETEN VOOR EN NA OP 6 DECEMBER 2026, met dezelfde skeletnormalisatie die poort 18 '
    + 'gebruikt, over de 436 '
    + "INDEX-routes: de grootste titelgroep ging van 339 naar 54 en de grootste H1-groep van 343 "
    + 'naar 12. '
    + 'WAARDOOR: de kop van een gemeentepagina rust niet meer op een plaatsnaamslot in een '
    + 'generieke tekst maar op een GEMETEN lokaal feit. Het register staat in '
    + '`scripts/seo/lib/gemeentekop.mjs` — per vorm het feit waarop zij rust — en `genereer.mjs` '
    + 'leest het. Drie feiten, elk met zijn bron: de bedrijfstak met het hoogste locatiequotient '
    + 'uit data/bewijs/bedrijfstakken.json, alleen boven LQ_STERK = 1,25 (gemeten 282 van de 342 '
    + 'gemeenten, verdeeld over zeven takken: industrie 101, bouwnijverheid 41, vastgoed 32, '
    + 'horeca 30, vervoer en opslag 28, zorg 27, handel 23); de netbeheerder uit '
    + 'data/bewijs/netbeheerders.json, alleen bij zekerheid EENDUIDIG (gemeten 311 van 342, tegen '
    + '21 OVERWEGEND en 10 VERDEELD); en het bedrijventerrein met het grootste NETTO oppervlak uit '
    + 'data/bewijs/bedrijventerreinen.json, dat per gemeente vrijwel altijd een eigen naam is. '
    + 'DE POORT HEEFT ZIJN EIGEN TWEEDE REGEL AANGETOOND: hij BLOKKEERDE op de verbetering met '
    + '"de grootste titel-groep is 54 en de erkende stand staat nog op 339. Doen: zet 54 in '
    + 'data/seo/sjabloonuniciteit.json". Die nieuwe stand is daar verwerkt en niet omzeild, met de '
    + 'oude waarden ernaast in `_de_ratel_is_een_keer_omlaag_gegaan`. '
    + 'HET MERKACHTERVOEGSEL IS VOORWAARDELIJK GEWORDEN: een onderscheidend feit kost tekens en '
    + 'Google kapt boven circa 60 af, dus wijkt " | Vibe Energy" waar de titel anders te lang '
    + 'wordt. Gemeten: 1 van de 342 titels komt nog boven 60, en dat is de gemeente "Nuenen, '
    + 'Gerwen en Nederwetten". '
    + 'WAT ER OVERBLIJFT, met zijn grond in het register: 101 gemeenten hebben werkelijk industrie '
    + 'als sterkste tak en delen dus een titelVORM met hun eigen plaatsnaam erin. Een vierde '
    + 'woordas erbij verzinnen om dat getal te verlagen zou de poort dienen en niet de lezer; de '
    + 'volgende echte stap is het commerciële besluit over de regio-as, en dat is van de directie. '
    + 'KETEN EN POORTEN: `node scripts/seo/bouw.mjs --offline` volledig gedraaid met EINDOORDEEL '
    + 'POORT = PASS, en scripts/seo/test/ 453/453 geslaagd',
    { soort: 'CODE_STRIKT', pad: 'scripts/seo/genereer.mjs', patroon: 'kopVoorGemeente' },
    'scripts/seo/test/gemeentekop.test.mjs',
  ),

  'G-2ba3e154': OPGELOST_11(
    'er IS een Search Console-export, en zij is langs de API gehaald met de toegang die al in de '
    + 'bestaande infrastructuur staat. '
    + 'GEMETEN OP 6 DECEMBER 2026: `railway run --service vibe-intel-worker -- node '
    + 'scripts/seo/gsc-import.mjs --api` gaf searchAnalytics.query met dimensions=[page] 414 rijen '
    + 'in ÉÉN vraag, waarvan 392 unieke genormaliseerde URL\'s, over 2025-08-11 tot 2026-12-03 — '
    + 'bladering afgerond, dus VOLLEDIG en geen ONDERGRENS. `gsc_inventaris` in '
    + 'data/seo/historische-urls.json staat daarmee op GEIMPORTEERD met bron API_PRESTATIES in '
    + 'plaats van op NOT_AVAILABLE met 0 URL\'s, en `node scripts/seo/historische-urls.mjs` '
    + "classificeert 633 URL's met hun gemeten zoekprestatie erbij. "
    + 'DE OUDE GROND IS IN HET DATACONTRACT ZELF WEERLEGD en niet alleen hier: `dekking.gsc_api` '
    + 'stond op NOT_AVAILABLE met de reden "geen GSC-credentials lokaal, geen op de vier '
    + 'Railway-services, en geen GSC-API-client in de code". Beide helften zijn onwaar: de client '
    + 'is scripts/seo/analytics/gsc-api.mjs en de sleutel staat als INTEL_GCS_SLEUTEL in de '
    + 'bestaande servicevariabelen. '
    + 'DE CLIENT IS GELEEND EN NIET NAGEBOUWD (§1): de JWT-ondertekening, de bladering en de '
    + 'vormcontrole komen uit die module; `haalViaApi()` zet de rijen in dezelfde rijvorm die '
    + '`leesExport()` levert, zodat er ÉÉN weg naar het datacontract blijft en geen tweede '
    + 'schrijver. De CSV-weg staat onveranderd en blijft de enige weg naar de '
    + 'INDEXERINGSredenen — dat staat als `wat_dit_niet_is` IN de inventaris, want '
    + 'searchAnalytics.query levert zoekdata en geen dekkingsrapportage, en de 7.728 komen hier '
    + 'dus niet uit. '
    + 'TWEE VORMFOUTEN ZIJN GEMETEN EN NIET AANGENOMEN, en beide staan als eigen toets vast: '
    + '`vraagToken()` geeft `{status, token, heeft_token, fout}` en GEEN `ok`, waardoor de eerste '
    + 'versie "de token-uitgifte weigerde: HTTP 200" meldde op een GESLAAGDE uitgifte; en '
    + '`periode()` geeft `startDate`/`endDate` en niet `start`/`eind`, waarop de API antwoordde met '
    + '"startDate field is required." '
    + 'ER STAAT GEEN SLEUTELWAARDE EN GEEN TOKEN in de uitvoer, in het datacontract of in de '
    + 'toets — daar staat een eigen assertie op (§18), en de toets ondertekent met een '
    + 'WEGWERPsleutelpaar dat hij zelf genereert. '
    + 'Gedraaid: scripts/seo/test/ 453/453 geslaagd, waarvan 14 nieuw',
    { soort: 'CODE_STRIKT', pad: 'scripts/seo/gsc-import.mjs', patroon: 'export async function haalViaApi' },
    'scripts/seo/test/gsc-import-api.test.mjs',
  ),

  /* ══════════ DE POST VAN G-bb39b86f IS INGETROKKEN, OP EEN METING ═════════
     Hier stond een post die dit gat op EXTERN_GEBLOKKEERD zette met de grond
     "een bevoegd besluit ontbreekt aantoonbaar". Die grond is op 7 december
     2026 nagemeten en zij houdt niet: twee van de drie wegen die zij zelf
     opsomt zijn LOKAAL, en §26 noemt een omvangrijke reparatie en een
     architectuurkeuze uitdrukkelijk GEEN externe blokkade.

     De intrekking staat met de volledige meting in
     `HERCLASSIFICATIE_INGETROKKEN` hierboven. Zonder post valt het gat terug
     op zijn regel in verantwoording.mjs — BELEGD bij `geo-seo-datalaag` — en
     die wordt daar automatisch ZELF_UITVOERBAAR_OPEN. Dat is de juiste
     uitkomst: het gat is open, zelfstandig uitvoerbaar, en in deze ronde niet
     gedicht. Dat criterium 3 van eindcriteria.mjs daarmee op NIET GEHAALD komt,
     is de stand van het werk en geen reden om de classificatie te buigen. */

  /* ==========================================================================
     PAKKET `vlag-corporatie` — TWEE REGELS, 6 DECEMBER 2026
     --------------------------------------------------------------------------
     DEZE TWEE STONDEN OPEN OMDAT ZIJ BUITEN HET EIGENDOM VAN HUN PAKKET LAGEN
     en niet omdat zij extern of zwaar waren. De meting was al gedaan; wat
     ontbrak was de reparatie.

     EEN VLAG AANZETTEN IS GEEN REPARATIE, en dat onderscheid draagt deze hele
     regel. §5 vraagt gefaseerde publicatie waarbij iedere pagina zelfstandige
     informatiewaarde en een contextspecifieke vervolgstap heeft; dat weegt een
     publicatiebatch en niet een geslaagde toets. Wat hier dus is gebeurd, is
     iets anders: per vlag is gemeten WAAROM zij uit staat, en elke grond die
     een GEBREK IN ONZE EIGEN KETEN was, is weggenomen. Wat overblijft is per
     vlag een besluit of een externe levering.

     DRIE KEER ANDERS, en dat is de uitkomst en geen voorbehoud:
       bedrijventerreinrapportage  G2_CONTRACT en G3_REIS — de twee poorten die
         het gat bij naam noemt — HALEN nu. G3_REIS haalde al en stond nog op
         FAIL; G2_CONTRACT is gerepareerd. Wat die vlag nog dicht houdt is
         G5_BELOFTE op BRONREGISTER.ibis.adapter = null: de IBIS-levering, en
         die is extern (INT-04).
       portefeuillescan  stond al op PUBLICATIEBESLUIT. Hier is bijgeschreven
         dat het PRODUCT wél aan te vragen is — langs `corporatiebezit`, zie
         G-e5e7a550 hieronder — zodat de laatste staande post niet leest als
         "de conversieweg is dicht".
       appartementenrapportage  G7_BEREIK faalt: geen pagina vraagt dit type.
         Een pagina toevoegen enkel om een vlag aan te kunnen zetten is de
         dunne publicatie die §5 verbiedt. Dat is een besluit.

     EN G6_LEVERING IS NAGEMETEN OVER ALLE VEERTIEN VLAGGEN. Die sleutel komt
     in geen enkel script van deze repository voor, dus is het veld een
     opgeschreven oordeel en geen berekende poort. GEMETEN: geen enkele vlag
     draagt hem op FAIL — portefeuillescan was op 6 december al op NIET_GEMETEN
     gezet. Wat er wél stond was een TWEEDE SPELLING voor diezelfde stand
     ("NIET GEDRAAID" bij appartementenrapportage); die is gelijkgetrokken, met
     de grond ernaast in een eigen `_poorten_toelichting`. Twee namen voor één
     stand zijn twee waarheden.
     ======================================================================== */

  'G-0f9bad77': OPGELOST_11(
    'DE DRIE VLAGGEN STAAN NOG UIT, EN GEEN ENKELE MEER OP EEN GEBREK IN ONZE EIGEN '
    + 'AANVRAAGKETEN — dat laatste is wat dit gat vroeg. Het gat noemt bij '
    + '`bedrijventerreinrapportage` twee falende poorten, G2_CONTRACT en G3_REIS, en noemt ze '
    + 'terecht: een contract dat niet klopt en een reis die een veld niet verzamelt zijn code en '
    + 'geen besluit. BEIDE HALEN NU. '
    + 'G3_REIS HAALDE AL EN STOND NOG OP FAIL. Gemeten op 2026-12-06: aanvraag/aanvraag.js verzamelt het terrein '
    + 'onder de naam `bedrijventerrein`, api/rapport/aanvraag.js neemt het over bij precies dit '
    + 'vastgoedtype, api/rapport/opslag.js bewaart het als gebiedsaanduiding en '
    + 'api/rapport/leadmapping.js zet het in de lead MET een eigen signaal. De oude grond pinde de '
    + 'spelling `terreinnaam`, die nergens bestaat — letterlijk waar en inhoudelijk onjuist. '
    + 'G2_CONTRACT IS GEREPAREERD, en dat is de enige implementatiewijziging van deze regel. Die '
    + 'poort legt de datavereisten van een rapportagetype tegen AANVRAAGVELDEN in '
    + 'scripts/rapport/contracten.mjs, en die lijst kende het veld niet: vier schakels droegen een '
    + 'veld dat het contract niet verklaarde. `bedrijventerrein` staat nu in AANVRAAGVELDEN, de '
    + 'datavereiste van het type heet in scripts/seo/classificeer.mjs en in '
    + 'data/seo/vlaggen.json zo, en de markering `(niet in AANVRAAGVELDEN)` is daarmee vervallen. '
    + 'DE RICHTING IS MET OPZET DEZE KANT OP: de route is de gemeten werkelijkheid en de lijst liep '
    + 'achter; het veld uit de route halen zou vier werkende schakels slopen om een lijst gelijk te '
    + 'krijgen. '
    + 'WAT DE DRIE VLAGGEN NU DICHT HOUDT, per vlag gemeten met '
    + '`node scripts/release/productieconfiguratie.mjs --blokkades`: bij bedrijventerrein één '
    + 'EXTERNE levering (BRONREGISTER.ibis draagt adapter null — INT-04), bij portefeuillescan een '
    + 'PUBLICATIEBESLUIT van §5, en bij appartementen G7_BEREIK, waar een pagina toevoegen enkel om '
    + 'een vlag te kunnen aanzetten de dunne publicatie is die §5 verbiedt. Die poort staat op '
    + 'UITSLAG = ELKE UITSTAANDE VLAG STAAT OP EEN GROND DIE NOG MEET, met nul vervallen posten. '
    + 'EN DRIE GEPINDE LITERALEN ZIJN ERUIT, elk een meting die zichzelf had overleefd: de '
    + 'veldenlijst onder `_poorten.G3_REIS` sloot af met "en niets anders" en miste er inmiddels '
    + 'vier; de reden van appartementenrapportage noemde 448 pagina\'s terwijl de classificatie er '
    + 'meer draagt; en de reden van portefeuillescan pinde "23 van 23" toetsen terwijl die suite er '
    + 'meer draait. Elk is vervangen door de laag die het getal zelf bijhoudt. '
    + 'DE SONDE MEET NU DE REPARATIE EN NIET DE UITSTAND, zoals de conventie van dit bestand voor '
    + 'een gedicht gat vraagt. Zij is bovendien ANKERVAST gemaakt: `[^\\]]*` kan het sluitende haakje '
    + 'van de array niet oversteken, dus moet de treffer BINNEN AANVRAAGVELDEN liggen. Dat was nodig: '
    + 'een eerste poging zocht `\'bedrijventerrein\'` in het hele bestand en gaf TWEE treffers — de '
    + 'tweede is een regel in een ander register op regel 538 — en bleef daardoor ook groen ZONDER '
    + 'de reparatie. Beide richtingen zijn nagemeten: met de contractregel waar, zonder haar onwaar',
    { soort: 'CODE', pad: 'scripts/rapport/contracten.mjs', patroon: "AANVRAAGVELDEN\\s*=\\s*\\[[^\\]]*'bedrijventerrein'" },
    'api/test/bedrijventerrein-in-de-keten.test.mjs',
  ),

  'G-e5e7a550': OPGELOST_11(
    'DE ROUTE KENT HET TYPE UIT HET CONTRACT, EN DAT IS GEMETEN IN PLAATS VAN AANGENOMEN. Het gat '
    + 'zei: *"het type corporatiebezit staat wel in de publieke keuzelijst maar draagt dezelfde '
    + 'entiteit portefeuille en dus dezelfde objectlijsteis; elke publieke aanvraag van dat type '
    + 'eindigt onvermijdelijk op ONVOLDOENDE_DATA"*, met als sonde dat het woord `corporatiebezit` '
    + 'nul keer in api/rapport/aanvraag.js voorkomt. '
    + 'DE EERSTE HELFT IS WEERLEGD. Gedraaid op 6 december 2026: '
    + 'api/test/portefeuille-aanvraag.test.mjs doet een ECHTE aanvraag van type `corporatiebezit` '
    + 'met twintig objecten over POST /api/public/site/rapport en komt uit op GEREED MET de '
    + 'portefeuillemodule in de uitkomst; een aanvraag ZONDER lijst geeft de vastgelegde vraag plus '
    + 'een ondertekende aanleverroute. Volledige suite groen. '
    + 'DE TWEEDE HELFT — DE SONDE — WAS DE GOEDE UITKOMST EN LAS ALS HET GEBREK. Dat is nagemeten en '
    + 'het antwoord is eenduidig: `isPortefeuilletype()` beslist op '
    + '`VASTGOEDTYPEN[type]?.entiteit`, dus via HET CONTRACT en niet via een eigen lijst met '
    + 'typenamen. Er is geen tweede lijst: VASTGOEDTYPEN draagt `corporatiebezit` met entiteit '
    + '`portefeuille`, `scripts/rapport/engine.mjs` beslist bij stap 1c-bis op dezelfde uitdrukking, '
    + 'en de route VERGELIJKT het type met geen enkele letterlijke portefeuilletypenaam. Juist '
    + 'DAAROM komt `corporatiebezit` er nul keer in voor, en juist daarom geldt de objectlijsteis '
    + 'ook voor een portefeuilletype dat er morgen bij komt. PRECIES OPGESCHREVEN, want ruimer zou '
    + 'onwaar zijn: het WOORD `portefeuille` staat er wél, en drie keer in drie betekenissen — als '
    + 'entiteitnaam in de afleiding zelf, en als voorvoegsel van `portefeuille_csv` en '
    + '`portefeuille_naam`. Wat er niet staat is een beslissing OP een typenaam. De keuzelijst van '
    + 'de reis en `in_aanvraagreis` in het contract zeggen hetzelfde, en dat wordt in dezelfde '
    + 'suite gekruist. '
    + 'WAT ER IS GEBOUWD is de grendel op de andere richting, want die ontbrak: niets hield tegen '
    + 'dat iemand die beslissing met een typenaam gaat NAMAKEN, en een tweede lijst die hetzelfde '
    + 'bedoelt loopt uiteen — in deze boom gemeten gebeurd bij `terreinnaam` tegen '
    + '`bedrijventerrein`. De toets weigert nu een vergelijking van `type` met een letterlijke '
    + 'portefeuilletypenaam, in beide richtingen, en eist daarnaast dat de afleiding uit het '
    + 'contract er WERKELIJK staat — zonder die keerzijde zou de regel ook groen blijven in een '
    + 'route die de beslissing helemaal niet meer neemt. De typenamen komen uit VASTGOEDTYPEN en '
    + 'staan niet in de toets, dus dekt zij een type dat er later bij komt mee. '
    + 'MIJN EERSTE PATROON WAS TE RUIM EN DAT STAAT ERBIJ: het zocht de typenaam ERGENS in de route '
    + 'en gaf een treffer op `portefeuille` — terecht, want dat woord is daar drie dingen tegelijk: '
    + 'een typenaam, de ENTITEITNAAM waarop de route juist wél hoort te beslissen, en het '
    + 'voorvoegsel van `portefeuille_csv` en `portefeuille_naam`. Een patroon dat die drie niet '
    + 'scheidt, verbiedt de reparatie die het moest bewaken. '
    + 'ÉÉN GEBREK IS GEMETEN EN NIET GEREPAREERD, en het valt buiten deze regel: `schoonAanvraag()` '
    + 'in api/rapport/opslag.js draagt een EIGEN veldenlijst naast AANVRAAGVELDEN, en die twee lopen '
    + 'al uiteen — `pv`, `gebiedsoort` en `gebiedscode` staan in het contract en niet in de opslag. '
    + 'Dat is dezelfde vorm van twee waarheden, maar ze samenvoegen verlegt de privacygrens tussen '
    + 'CRM en rapportopslag die daar met zoveel woorden staat, en dat is een besluit en geen '
    + 'reparatie. Het staat hier gemeld zodat het niet opnieuw hoeft te worden gevonden. '
    + 'DE SONDE IS SCHERPER EN NIET ZWAKKER. Zij stond op de AFWEZIGHEID van een woord, en die kon '
    + 'ook waar zijn in een route die de beslissing nergens neemt. Zij meet nu de AFLEIDING zelf, '
    + 'met CODE_STRIKT — commentaar én tekenreeksen eruit — zodat geen enkele toelichting in dat '
    + 'bestand zijn eigen bewijs kan worden. Beide richtingen nagemeten: met de afleiding waar, en '
    + 'met de afleiding vervangen door een opsomming van typenamen onwaar',
    { soort: 'CODE_STRIKT', pad: 'api/rapport/aanvraag.js', patroon: 'VASTGOEDTYPEN\\[type\\]\\??\\.entiteit' },
    'api/test/portefeuille-aanvraag.test.mjs',
  ),

  /* ==========================================================================
     HET PAKKET `heroknop`, 6 DECEMBER 2026 — DE HERO-CTA IS AANGESLOTEN
     --------------------------------------------------------------------------
     DIT GAT STOND OP ZELF_UITVOERBAAR_OPEN OM EEN EIGENDOMSGRENS EN NIET OM EEN
     BLOKKADE. De regel in `SONDE_ERBIJ` hieronder schreef dat zelf op: "de
     reparatie is de aansluitpas in `scripts/seo/integreer-conversie.mjs`, en dat
     pad staat uitdrukkelijk buiten dit pakket". Die grens is opgeheven en het
     werk is gedaan; de bijstelling daar is daarop bijgewerkt, want twee regels
     met een andere waarheid over hetzelfde gat zijn erger dan één verouderde.

     GEEN NIEUW COMPONENT (§1). Er is geen tweede pas gebouwd: dezelfde pas gaat
     nu alle primaire knoppen langs in plaats van alleen de laatste, met dezelfde
     bescherming (`magAansluiten()`), dezelfde chirurgie en dezelfde
     terugdraaiweg. Er zijn twee hulpfuncties bijgekomen die de bestaande
     chirurgie per knop aanroepen, en één die een REEKS knoppen in één doorloop
     vervangt.
     ====================================================================== */
  'G-daef74dd': OPGELOST_11(
    'DE HERO-CTA IS AANGESLOTEN, en de oorzaak was de ene regel die het gat aanwees: '
    + '`laatsteKnop(html)` in scripts/seo/integreer-conversie.mjs gaf `alle[alle.length - 1]` terug, '
    + 'dus werkte de aansluitpas per definitie op precies ÉÉN knop per pagina. Die functie is weg; '
    + 'de pas weegt nu ELKE primaire knop met `magAansluiten()` en schrijft ze alle. '
    + 'GEMETEN OP 6 DECEMBER 2026, driemaal en op drie lagen. (1) DE PAS: over dezelfde boom meldde '
    + 'de versie van vóór de reparatie 399 ONGEWIJZIGD en 1 BIJGEWERKT — niets meer te doen — en de '
    + 'nieuwe 369 AANGESLOTEN, 30 ONGEWIJZIGD en 1 BIJGEWERKT. (2) DE ARTEFACTEN: "twee primaire '
    + 'knoppen die BEIDE de conversieweg dragen" ging van 0 pagina\'s naar 369, en "de laatste draagt '
    + 'hem terwijl een eerdere dat niet doet" van 383 naar 14 — en die 14 zijn precies de pagina\'s '
    + 'waar de eerdere knop een ANKER op de eigen pagina is. (3) DE NEGEN COMMERCIËLE INGANGEN STAAN '
    + 'NIET IN DE DIFF: `magAansluiten()` keurt een anker en een Calendly-bestemming niet goed, dus '
    + 'bleven de acht met `#aanvragen` en de vier met een afspraakknop byte-identiek. '
    + 'DE DRIE EIGENSCHAPPEN VAN DE PAS ZIJN GEMETEN EN NIET AANGENOMEN. CHIRURGISCH: de diff van '
    + 'een regiopagina raakt één regel en zet daarin alleen de href, drie data-attributen en de '
    + 'knoptekst; witruimte, klassen en de pijl-SVG staan er onveranderd. OMKEERBAAR: een echte '
    + 'ronde over de hele boom — alles terug, alles aan, alles terug — gaf een BYTE-IDENTIEKE boom '
    + '(sha256 over 460 bestanden, 2606013e…), en een tweede aansluitronde liet geen enkel byte '
    + 'veranderen (547489…). DE NEVENROUTE houdt haar eigen merk `data-conversie-neven` en wordt niet '
    + 'als primair werk gelezen. '
    + 'DE TEGENPROEF OP DE TERUGDRAAI, en die was nodig: met de terugdraai van vóór deze ronde op een '
    + 'volledig aangesloten boom meldde de pas 400 teruggedraaide pagina\'s en liet hij op 369 van hen '
    + 'de hero aangesloten staan — de boom week af van de teruggedraaide stand. Daarom draait de '
    + 'terugdraai nu ook over alle knoppen. '
    + 'DE REGRESSIETOETS FAALT ZONDER DE REPARATIE, in beide richtingen gedraaid: '
    + 'scripts/seo/test/integratie-duurzaamheid.test.mjs geeft 12/12 met de reparatie en 10/12 '
    + 'zonder haar, met als meldingen "geen enkele pagina draagt de conversieweg op meer dan één '
    + 'primaire knop" en "400 pagina(\'s) laten knoppen staan bij een terugdraai". '
    + 'EN ÉÉN POORT PINDE EEN BESTEMMING IN PLAATS VAN EEN EIGENSCHAP, wat de reparatie eerst '
    + 'tegenhield: aspect 7 en 8 van scripts/seo/gemeentepoort.mjs zochten `href="/energieadvies?…"` '
    + 'met `#aanvraag` en werden op 337 gemeentepagina\'s onwaar zodra de hero naar `/aanvraag?…` met '
    + 'acht parameters wees — de reis die deze repository zelf als de gemeten reis opschrijft. Die '
    + 'meetregel is SCHERPER geworden en niet zwakker: zij weegt nu alleen een PRIMAIRE knop (eerst '
    + 'telde elke `<a href>` op de pagina mee) en meet of de knop op het FORMULIER uitkomt, waarbij '
    + 'een primaire knop naar `/energieadvies?…` ZONDER anker nog net zo rood is als voorheen. '
    + 'De mutatietoets erbij plantte zijn defect niet meer — `#aanvraag` weghalen raakte na de '
    + 'reparatie alleen de bewaarde herkomst — en plant het nu wel. '
    + 'DE SEO-KETEN BLIJFT GROEN EN IDEMPOTENT: `node scripts/seo/bouw.mjs --offline` geeft '
    + 'EINDOORDEEL POORT = PASS, en een tweede ronde laat geen enkel bestand veranderen',
    /* DE SONDE MEET DE REPARATIE POSITIEF, en de NEGATIEVE helft — de afwezigheid
       van de aanroep `laatsteKnop(` — staat met HETZELFDE patroon als voorheen in
       `gaten/nameting.mjs`. Twee richtingen van één eigenschap, zodat een
       herbenoeming niet volstaat: `vervangKnoppen()` is de functie die een REEKS
       knoppen in één doorloop herschrijft, en een pas die één knop per pagina
       pakt heeft haar niet nodig.

       `CODE` EN NIET `CODE_STRIKT`, EN DAT IS GEMETEN EN NIET GEKOZEN. De
       strikte variant haalt ook TEKENREEKSEN weg, en `zonderTekenreeksen()`
       leest het aanhalingsteken in een regexliteral als het begin van een
       string: dit bestand doet `.replace(/href="[^"]*"/, …)`, en vanaf dat punt
       slikt de stripper de rest van de regel én de eerstvolgende declaraties
       op. Gemeten op 6 december 2026 over deze module: na `zonderTekenreeksen()`
       zijn `function teruggedraaideKnop`, `function vervangKnoppen` en zelfs de
       al jaren bestaande `function paginas` verdwenen, terwijl `function
       knopstand` en `function splitsInhoud` er nog staan. CODE_STRIKT zou hier
       dus `false` geven op een reparatie die er wél staat — een valse bevinding.
       Het patroon zelf verliest er niets bij: het woord `function` staat in dit
       bestand in geen enkele tekenreeks, en het commentaar is er met `CODE` al
       uit, dus telt deze grond zelf niet mee. */
    { soort: 'CODE', pad: 'scripts/seo/integreer-conversie.mjs', patroon: 'function vervangKnoppen' },
    'scripts/seo/test/integratie-duurzaamheid.test.mjs',
  ),
};

/* ============================================================================
   DE DRIE DIE GEEN SONDE HADDEN, EN NU WEL
   ----------------------------------------------------------------------------
   Vijf van de 47 droegen helemaal geen sonde: hun grond kwam uit de terugmelding
   van ronde 3 en was door niemand nagemeten. Dat is een classificatie in proza,
   en precies wat `verantwoording.mjs` in zijn eigen koptekst verbiedt.

   Twee van die vijf bleken bij meting van klasse te veranderen (G-7ec0f64f en
   G-49693421, hierboven). De drie andere staan nog open — en krijgen hier de
   meting die eronder hoorde, zodat een volgende ronde niet opnieuw een tekst
   hoeft te vertrouwen.

   GEEN VAN DE DRIE SONDES PINT EEN AANTAL, en bij één is dat met reden:
   G-482f7456 gaat over een ratel die op 339 staat. De sonde meet dat de RATEL
   BESTAAT en niet dat hij op 339 staat — zodra iemand de titels werkelijk
   ontdubbelt zakt dat getal, en een sonde op `= 339` zou dan rood worden op de
   reparatie die zij moet bewaken. Dat is in deze repository acht keer gebeurd.
   ========================================================================== */

/**
 * De vijf gaten van de 47 die hun grond uit de TERUGMELDKETEN hadden.
 *
 * Zij zijn te herkennen aan het ontbreken van een sonde: `BELEGD()` in
 * `verantwoording.mjs` zet `grondsoort` op TERUGMELDKETEN zodra er geen sonde
 * is, juist omdat die twee gronden niet dezelfde stevigheid hebben.
 *
 * ALLE VIJF VERLATEN DIE KETEN IN DEZE RONDE: twee bleken bij meting van klasse
 * te veranderen en drie krijgen een sonde. Deze lijst staat er omdat
 * `test/nameting.test.mjs` de boekhouding van de terugmeldketen bijhoudt — 209
 * regels vóór de nameting — en die som alleen klopt als te zien is WIE haar
 * heeft verlaten en waarom. Een getal bijstellen zou de controle zinloos maken;
 * de regels noemen is de meting.
 */
export const UIT_DE_TERUGMELDKETEN = Object.freeze([
  'G-7ec0f64f', 'G-28c7f5da', 'G-49693421', 'G-482f7456', 'G-fe1d023f',
]);

export const SONDE_ERBIJ = {
  'G-28c7f5da': {
    sonde: { soort: 'AFWEZIG_IN_TEKST', pad: 'data/gebiedsprofielen/index.json', patroon: '"soort": "wijk"' },
    bijstelling: 'de grond noemt "1 van de 10 entiteitssoorten" en dat is op 5 december 2026 '
      + 'onjuist geworden, in twee richtingen. De SOORTENtabel dekt er inmiddels tien van de tien: '
      + '`scripts/rapport/gebieden/stelsels.mjs` draagt elf soorten en `SOORTEN_FC14` laat er geen '
      + 'enkele van de tien ongedekt. De vooraf berekende PROFIELEN bestaan voor drie soorten, niet '
      + 'voor één: data/gebiedsprofielen draagt gemeente (342), provincie (12) en netgebied (4), '
      + 'samen 358 in de index. Het gat staat dus nog, met een kleinere rest dan zijn tekst zegt — '
      + 'en de sonde meet de eerstvolgende ontbrekende soort in plaats van een telling',
  },
  'G-482f7456': {
    sonde: { soort: 'CODE', pad: 'scripts/seo/audit.mjs', patroon: 'MAX_TITEL_SKELETTEN' },
    bijstelling: 'de ratel staat er nog: `scripts/seo/audit.mjs` draagt MAX_TITEL_SKELETTEN en '
      + 'MAX_H1_SKELETTEN als TOLERANTIE in plaats van als eis, en blokkeert alleen wat er '
      + 'bovenuit komt. Daarmee blijft de §23-afwijking gehouden en niet opgelost',
  },
  'G-fe1d023f': {
    sonde: { soort: 'AFWEZIG_IN_CODE', pad: 'scripts/seo/pseo/pilot.mjs', patroon: "from '[^']*audit\\.mjs'" },
    bijstelling: 'gemeten op 5 december 2026: `scripts/seo/pseo/pilot.mjs` importeert '
      + 'scripts/seo/audit.mjs niet en haalt zijn POORTEN uit het eigen ./besluit.mjs. De eigen '
      + 'poorten staan dus nog NAAST de bestaande publicatiepoorten in plaats van erop, en §24 '
      + 'vraagt letterlijk de bestaande poorten te gebruiken',
  },

  /* ==========================================================================
     PAKKET `ingangen-rest` — DE ENE DIE OPEN BLIJFT, MET DE GEMETEN OMVANG
     --------------------------------------------------------------------------
     G-4ceabb9d IS OP 6 DECEMBER 2026 NAAR EEN EINDSTAND GEGAAN en staat sinds
     die meting in `HERCLASSIFICATIE` hierboven, als EXTERN_GEBLOKKEERD van de
     soort BESLUIT. Zijn regel staat daar en niet hier; twee tabellen met een
     grond voor hetzelfde gat zouden twee waarheden zijn.

     G-daef74dd IS OP 6 DECEMBER 2026 GEDICHT en staat sinds die meting in
     `HERCLASSIFICATIE` hierboven, als AANTOONBAAR_OPGELOST met een eigen sonde
     en een eigen toets. Zijn regel hieronder draagt daarom niet meer de GEMETEN
     OMVANG van een openstaand gebrek maar de uitkomst van de reparatie; de
     eigendomsgrens die hem openhield — `scripts/seo/**` lag buiten het pakket
     dat hem vond — is opgeheven door het pakket `heroknop`.

     WAT HIER NIET GEBEURT, is de regel weghalen. `verantwoording.mjs` zet de
     sonde van deze tabel uitsluitend bij een BELEGD-regel, dus heeft zij op een
     gedichte regel geen werking meer — maar de toets ernaast eist van elke
     SONDE_ERBIJ-regel dat haar grond een MEETDATUM draagt zodra zij niet meer
     open staat, en die eis hoort gehaald te worden en niet omzeild.
     ======================================================================== */

  'G-4ceabb9d': {
    /* DE SONDE BLIJFT OP DE ARTEFACTEN STAAN, en dat is met opzet. De
       CODEketen is compleet, maar het gat zoals het is opgeschreven gaat over
       de uitgeleverde pagina's; die sonde vervangen door een codemeting zou
       de regel groen maken op werk dat de meting niet dekt. */
    sonde: { soort: 'AFWEZIG_IN_ARTEFACTEN', patroon: 'campagne=' },
    bijstelling: 'DE CODEKETEN IS IN DIT PAKKET AFGEMAAKT EN GEMETEN, de artefacten niet. '
      + 'Gemeten gebrek: `valideer()` accepteerde `campagne`, `opslag.schoonAanvraag()` bewaarde '
      + 'hem en `naarLead()` droeg hem — maar `aanvraag/aanvraag.js` las de sleutel niet uit de '
      + 'querystring en stuurde hem dus nooit mee. Wie uit een advertentie of een nieuwsbrief kwam, '
      + 'verloor zijn herkomst bij het formulier. De reis leest hem nu, keurt hem op dezelfde vorm '
      + 'als de route (zodat een waarde die daar stil zou wegvallen hier al afvalt) en stuurt hem '
      + 'mee; de vijf schakels URL → body → route → bewaarde aanvraag → lead staan achter elkaar in '
      + 'api/test/portefeuille-aanvraag.test.mjs. '
      + 'WAT ER OVERBLIJFT IS GEEN CODE MAAR EEN WAARDE. De generator kan `campagne=` al in elke '
      + 'conversielink zetten: `scripts/seo/integreer-conversie.mjs` draagt de vlag `--campagne` en '
      + 'geeft die door aan `conversieVoor()`. Hij is nooit met een waarde aangeroepen, en dat is '
      + 'juist: er is geen campagneregister, conversie.mjs schrijft zelf op dat een campagne "nooit '
      + 'wordt verzonnen", en §28 verbiedt het verzinnen van verkeersgegevens. Een campagnenaam in '
      + '423 statische pagina\'s zetten zonder lopende campagne zou dus een verzinsel publiceren. '
      + 'NODIG OM DE SONDE TE SLUITEN: één campagnenaam uit een werkelijk lopende uitgave, en dan '
      + '`node scripts/seo/integreer-conversie.mjs --campagne <naam>`. Dat bestand valt onder '
      + 'scripts/seo/** en daarmee buiten dit pakket',
  },

  /* ==========================================================================
     G-0f9bad77 — DEZE REGEL IS GESCHIEDENIS EN NIET MEER DE EINDSTAND
     --------------------------------------------------------------------------
     G-0f9bad77 IS OP 6 DECEMBER 2026 NAAR EEN EINDSTAND GEGAAN en staat sinds
     die meting in `HERCLASSIFICATIE` hierboven, als AANTOONBAAR_OPGELOST van
     de grondsoort CODEMETING. Zijn eindstand staat DAAR en niet hier; twee
     tabellen met een grond voor hetzelfde gat zouden twee waarheden zijn, en
     `verantwoording.mjs` leest `HERCLASSIFICATIE` bovendien vóór deze tabel —
     deze sonde draait dus niet meer.

     WAT ER BEWAARD BLIJFT is wat de ronde van die ochtend heeft gemeten: dat
     de GROND onder elke vlag wordt hermeten in plaats van eenmalig
     opgeschreven, en dat twee van de zeven gronden vervallen waren zonder dat
     iemand het zag. Die meting is de aanleiding van de reparatie die daarna is
     gebouwd, en het zou de verkeerde kant op zijn om haar weg te halen omdat
     zij heeft gewerkt. Lees de regel hieronder dus als de stand van 6 december
     vóór de reparatie — niet als de huidige.

     WAT ER VAN DEZE TEKST ACHTERHAALD IS, met zoveel woorden: de twee
     belemmeringen bij bedrijventerrein zijn er één geworden. De post over
     AANVRAAGVELDEN is niet vervallen maar GEREPAREERD — het veld
     `bedrijventerrein` is aan dat contract toegevoegd — en wat overblijft is
     de IBIS-levering, die extern is. G2_CONTRACT en G3_REIS staan daarmee op
     PASS.
     --------------------------------------------------------------------------
     DE STAND VAN 6 DECEMBER 2026, 'S OCHTENDS. De drie
     niveau-1-producten bedrijventerrein, portefeuille en appartementen staan op
     6 december 2026 nog steeds op `aan: false` in data/seo/vlaggen.json. Ze alle
     drie aanzetten zou drie beloftes op de publieke site zetten die geen van
     drieën is gemeten, en dat is precies de administratieve afsluiting die §1
     verbiedt.

     WAT ER WEL IS GEBEURD, is dat de GROND onder elke vlag nu wordt HERMETEN in
     plaats van eenmalig opgeschreven — en dat was nodig, want twee van de zeven
     gronden waren vervallen zonder dat iemand het zag:

       · de bedrijventerrein-post zei dat `terreinnaam` in de aanvraagreis alleen
         in commentaar voorkomt. Letterlijk waar; de reparatie noemde het veld
         `bedrijventerrein` en verzamelt het wél, zes keer in code buiten
         commentaar.
       · de portefeuille-post zei dat de aanvraagbody geen portefeuillevelden
         draagt, terwijl het `reden`-veld van DIEZELFDE vlag twee alinea's hoger
         al "G3_REIS is daarmee gehaald" schreef. Twee velden in één bestand die
         elkaar tegenspraken.

     Een vlag die uit blijft staan op een vervallen grond is een conversieweg die
     dicht blijft zonder dat iemand het besluit, en §34 noemt organische
     leadgeneratie en omzetpotentieel als maatstaf. Daarom draagt elke post nu
     een machineleesbare `meting` en staat er een poort over:
     `node scripts/release/productieconfiguratie.mjs --blokkades`. Zij is rood
     zodra een post niet meer meet, en ook zodra een vlag met grondsoort
     TECHNISCH geen enkele staande belemmering meer heeft.

     DE GEMETEN STAND PER VLAG OP 6 DECEMBER 2026, en zij is drie keer anders:
       bedrijventerrein — TWEE belemmeringen meten nog: AANVRAAGVELDEN draagt
         geen veld waarmee een terrein is aan te duiden, en BRONREGISTER.ibis
         draagt `adapter: null`. Er is dus geen afbakening, en de naam van dit
         type belooft er één. Beide liggen in scripts/rapport/** en daarmee
         BUITEN dit pakket; de IBIS-levering zelf is extern (zie INT-04).
       portefeuille — ÉÉN belemmering meet nog (VASTGOEDTYPEN.portefeuille draagt
         `in_aanvraagreis: false`), en de uitstand is verder een
         PUBLICATIEBESLUIT: §5 vraagt gefaseerde publicatie waarbij iedere pagina
         zelfstandige informatiewaarde en een contextspecifieke vervolgstap
         heeft. Dat weegt een publicatiebatch, niet een geslaagde toets.
       appartementen — G7_BEREIK meet nog: geen van de 453 pagina's draagt dit
         rapportagetype. Een pagina toevoegen enkel om een vlag te kunnen
         aanzetten, is de dunne publicatie die §5 verbiedt.

     DE SONDE IS SCHERPER GEWORDEN EN NIET ZWAKKER. Zij stond op het patroon
     `"aan": false` over het hele bestand, en dat is te RUIM voor dit gat: zij
     wordt ook waar als een VIERDE, ongenoemd rapportagetype uit gaat — gemeten
     op 6 december met `zonpotentieel` op false, en de oude sonde gaf daar `true`
     over een type dat dit gat niet noemt. Zij noemt nu de drie types die het gat
     bij naam opsomt. Drie tegenproeven: alle drie aan → onwaar; een vierde type
     uit → onwaar; alleen portefeuille uit → waar. Strikt nauwer dan ervoor.
     ====================================================================== */
  'G-0f9bad77': {
    sonde: {
      soort: 'TEKST',
      pad: 'data/seo/vlaggen.json',
      patroon: '"(bedrijventerreinrapportage|portefeuillescan|appartementenrapportage)":\\s*\\{\\s*"aan":\\s*false',
    },
    bijstelling: 'HET GAT STAAT NOG EN DE GROND WORDT NU HERMETEN. De drie niveau-1-producten staan '
      + 'nog op aan:false; wat op 6 december 2026 is gebouwd, is de MEETHAAK eronder. Elke '
      + 'blokkadepost in data/seo/vlaggen.json draagt een machineleesbare `meting` '
      + '(AFWEZIG_IN_CODE, AFWEZIG_IN_TEKST, LIJST_ZONDER_TREFFER, UITVOER_MIST of UITVOER_VELD) en '
      + '`blokkadestand()` in scripts/release/productieconfiguratie.mjs voert ze bij elke run '
      + 'opnieuw uit. Gemeten bij het aanzetten van die poort: TWEE van de zeven gronden waren '
      + 'vervallen — de terreinstap in de aanvraagreis bestaat (onder de naam `bedrijventerrein` in '
      + 'plaats van `terreinnaam`) en de aanvraagbody draagt portefeuille_csv wél. Beide stonden als '
      + 'belemmering in het bestand terwijl zij weg waren; zij staan nu onder `vervallen_posten` met '
      + 'de datum erbij. WAT ER NOG MEET: twee belemmeringen bij bedrijventerrein (geen terreinveld '
      + 'in AANVRAAGVELDEN, BRONREGISTER.ibis.adapter is null — beide in scripts/rapport/** en dus '
      + 'buiten dit pakket, en de IBIS-levering is extern), één bij portefeuille '
      + '(VASTGOEDTYPEN.portefeuille.in_aanvraagreis is false) en één bij appartementen (geen van de '
      + '453 pagina\'s draagt dit rapportagetype). DE POORT MAAKT GEEN COMMERCIEEL BESLUIT: een '
      + 'vervallen blokkade zet geen vlag aan. Of een belofte op de publieke site verschijnt, is een '
      + 'publicatiebesluit van §5 en hoort in een publicatiebatch; wat de poort eist, is dat de '
      + 'grond actueel is. Daarom draagt elke vlag een `grondsoort`: bij TECHNISCH moet er een '
      + 'belemmering METEN, bij PUBLICATIEBESLUIT niet. EN ER IS ÉÉN VALSE BEVINDING GEVONDEN IN '
      + 'MIJN EIGEN EERSTE POGING, die hier staat omdat zij de duurste soort is: de appartementenpost '
      + 'gemeten met een tekstpatroon over het hele classificatiebestand meldde VERVALLEN, want de '
      + 'naam staat één keer in de LEGENDA van dat bestand en op geen enkele pagina. De soort '
      + 'LIJST_ZONDER_TREFFER meet daarom over de pagina\'s; en het veld heet `rapportagetype` en '
      + 'niet `cta_gewenst`, wat pas bleek door de vorm op te vragen',
  },

  'G-daef74dd': {
    /* ══════════ HIER STAAT GEEN SONDE, EN DAT IS DE REGEL VAN DEZE TABEL ════
       `verantwoording.mjs` zet de sonde van SONDE_ERBIJ uitsluitend wanneer de
       regel er zelf GEEN heeft: *"een sonde die erbij komt, vervangt er geen"*.
       G-daef74dd heeft er twee — de positieve in `HERCLASSIFICATIE` hierboven en
       de negatieve in `gaten/nameting.mjs` — dus zou een sonde hier NOOIT
       draaien en alleen maar lezen als een actieve meting. */
    bijstelling: 'DE OMVANG IS OP 6 DECEMBER 2026 GEMETEN, EN DAARNA IS HET GAT OP DIEZELFDE DAG '
      + 'GEDICHT. DE OMVANG EERST, want zij was scherper dan de grondtekst. Over de uitgeleverde '
      + 'pagina\'s: 451 dragen een primaire knop, 394 dragen er meer dan één, en op 383 droeg de '
      + 'LAATSTE primaire knop de conversieweg terwijl een EERDERE die niet droeg. Waar die eerdere '
      + 'knop naartoe wees, is apart geteld: 349 keer naar /energieadvies, 20 keer naar /contact en '
      + '14 keer naar een ANKER op dezelfde pagina. '
      + 'DIE LAATSTE 14 ZIJN GEEN GEBREK, en dat is een correctie op de grondtekst: een anker '
      + 'houdt de bezoeker op de pagina en voert hem naar het aanvraagblok eronder. Het gebrek '
      + 'ging dus over 369 pagina\'s en niet over alle 383. '
      + 'EN DE NEGEN COMMERCIËLE INGANGEN HOORDEN NIET BIJ DIE 369. Per ingang nagemeten: elke '
      + 'oplossingspagina draagt twee primaire knoppen, en bij de acht met een aanvraagformulier '
      + 'wijst de eerste naar `#aanvragen` — een anker. Bij de vier Calendly-pagina\'s draagt geen '
      + 'enkele primaire knop een conversieweg; dat is de bewuste uitzondering die het harnas al '
      + 'als HERKOMST_NIET_DOOR_DE_PAGINA meldt. Een tweede bevinding in '
      + 'scripts/qa/negen-ingangen.mjs is daarom NIET toegevoegd: zij zou op acht pagina\'s een '
      + 'anker als gebrek melden en op vier een bestaande bevinding verdubbelen. De 369 staan op '
      + 'regio-, sector- en kennispagina\'s, en die dragen geen reisharnas. '
      + 'WAAROM HET TOEN NIET WAS GEDICHT: de aansluitpas staat in '
      + '`scripts/seo/integreer-conversie.mjs`, en `scripts/seo/**` viel buiten het pakket dat de '
      + 'meting deed. Dat was een eigendomsgrens en geen externe blokkade, en daarom bleef de regel '
      + 'ZELF_UITVOERBAAR_OPEN in plaats van EXTERN_GEBLOKKEERD. '
      + 'OP 6 DECEMBER 2026 IS DIE GRENS OPGEHEVEN EN IS HET WERK GEDAAN, in het pakket `heroknop`: '
      + '`laatsteKnop()` is weg, de pas weegt elke primaire knop met `magAansluiten()`, en de '
      + 'nameting over dezelfde boom geeft nu 369 AANGESLOTEN waar de oude pas 399 ONGEWIJZIGD gaf. '
      + 'Op de artefacten ging "beide primaire knoppen dragen de conversieweg" van 0 naar 369 '
      + 'pagina\'s en bleven de 14 ankerpagina\'s en de negen ingangen byte-identiek. De volledige '
      + 'grond, met de omkeerbaarheidsproef over de hele boom en de tegenproef op de regressietoets, '
      + 'staat in `HERCLASSIFICATIE` hierboven; deze regel verwijst ernaar in plaats van haar te '
      + 'herhalen. '
      + 'DAT DE BROWSERACCEPTATIE DE EIS AL DROEG, maakte de reparatie meteen meetbaar: '
      + '`scripts/browsertest-paginareis.mjs` meldt per reis "de gevolgde knop is de EERSTE in '
      + 'documentorde, niet de laatste" en keurt daarnaast ELKE conversieknop op de '
      + 'contextparameters',
  },
};

/* ============================================================================
   DE GATEN BUITEN DE 47 DIE HIER TOCH EEN EINDSTAND KRIJGEN — MET REDEN
   ----------------------------------------------------------------------------
   WAAROM DEZE LIJST ER IS. De controle `buiten_de_overdracht` eiste dat elke
   regel in `HERCLASSIFICATIE` op de overdracht van 47 stond. Die eis was juist
   zolang deze module uitsluitend over die 47 ging. Zij is dat niet meer: §11
   staat ZELF_UITVOERBAAR_OPEN als eindstand niet toe, en die klasse is BREDER
   dan de 47 — `verantwoording.mjs` meldt zelf dat twee clusters eerder bij geen
   pakket vielen en in een eerdere ronde alsnog zijn gebouwd (G-88b54e9d en
   G-87cb2fd4). Een gat dat nooit is overgedragen maar wél op
   ZELF_UITVOERBAAR_OPEN staat, moet dus ook ergens op een van de vier landen —
   anders verplaatst het probleem zich van de 47 naar de rest.

   DE CONTROLE BLIJFT STAAN EN WORDT NIET VERZWAKT. Zij blijft rood op een
   herclassificatie die NIET is aangemeld; wat hier staat, is per id aangemeld
   MET de reden waarom het buiten de overdracht viel. Een id hier zetten is dus
   een uitspraak die iemand heeft opgeschreven, en geen uitzondering die stil
   door de controle glipt. ER STAAT GEEN AANTAL: de lijst noemt namen, en de
   telling komt uit de lijst.
   ========================================================================== */
export const BUITEN_DE_OVERDRACHT_MET_REDEN = Object.freeze({
  'G-2ba3e154': 'dit gat stond in het register op `zelfstandig: false` en droeg soort '
    + 'EXTERNE_TOEGANG, dus is het bij de oplevering niet aan een pakket OVERGEDRAGEN maar als '
    + 'externe afhankelijkheid afgevoerd. Die grond is op 5 december 2026 weerlegd — de '
    + 'GSC-toegang bestaat en staat gemeten in data/infrastructuur/railway-productie.json — '
    + 'waarna de regel op ZELF_UITVOERBAAR_OPEN kwam. Die stand staat §11 niet toe, en de regel '
    + 'is in deze ronde gedicht met een echte export. Hem buiten deze module houden zou betekenen '
    + 'dat een gedicht gat op een verboden eindstand blijft staan',
  /* ──── TWEE ERBIJ OP 7 DECEMBER 2026, EN OM DEZELFDE REDEN ──────────────
     Beide stonden als EXTERNE_TOEGANG in het register en zijn bij de
     oplevering dus niet aan een pakket overgedragen maar als externe
     afhankelijkheid afgevoerd. Die grond is bij de productieactivering
     weerlegd: de toegang is geconfigureerd EN de keten is in productie
     gedraaid. De reconciliatie meldde ze daarop zelf als
     `toegang_bestaat_al` — "een blokkade die bij meting is VERVALLEN hoort
     niet stil extern te blijven heten" — en een geherclassificeerd gat dat
     niet op de overdracht stond, hoort hier met zijn reden te staan in plaats
     van de controle stil te laten slagen. */
  'G-af4edfb2': 'stond op EXTERNE_TOEGANG met de grond "de maildienstsleutel en het leadeindpunt '
    + 'ontbreken". Beide staan nu gezet in de gemeten productieconfiguratie, en de keten is in '
    + 'productie gedraaid: rapportage GEREED, CRM-rij onafhankelijk teruggelezen, maildienst gaf '
    + 'HTTP 200 met een bericht-id. Daarmee is ook de geldigheid van de sleutel bewezen, wat de '
    + 'oude grond expliciet niet gemeten had',
  'G-482ef1a1': 'stond op EXTERNE_TOEGANG met een OMGEKEERDE meting: CRM_MODUS mocht niet op live '
    + 'staan. Die eis was juist zolang de integratie niet was gevalideerd — met het oude '
    + 'verzoeklichaam gaf de productieroute 422 op elke aanvraag — en is vervallen nu het lichaam '
    + 'is gerepareerd, een lead in productie is geregistreerd en de directie de activering '
    + 'expliciet heeft toegestaan',
});

/* ============================================================================
   DE 47, ALS GEMETEN INVOER
   ----------------------------------------------------------------------------
   Deze lijst is de uitkomst van de vorige oplevering en wordt hier als DATA
   gedragen, niet uit `verantwoording.mjs` opgehaald. Dat is met opzet: die
   module importeert dit bestand, dus zou de andere richting een kring maken.
   Dat de twee lijsten gelijk zijn, is daarom een EIGENSCHAP die aan de kant van
   `verantwoording.mjs` wordt getoetst — `niet_gereconcilieerd` en
   `buiten_de_overdracht` worden rood zodra zij uit elkaar lopen.
   ========================================================================== */

export const BELEGD_BIJ_OPLEVERING = Object.freeze([
  'G-03325e4d', 'G-0f9bad77', 'G-1259d19d', 'G-13b4726d', 'G-13e0d5a5', 'G-1940069e',
  'G-28c7f5da', 'G-2a00ccd8', 'G-2ba05633', 'G-302df785', 'G-384d9d78', 'G-45e6ee0e',
  'G-482f7456', 'G-49693421', 'G-4ceabb9d', 'G-577352c5', 'G-634882c2', 'G-7ec0f64f',
  'G-812de74b', 'G-8585b073', 'G-87978fa9', 'G-8abea20e', 'G-94df4e71', 'G-980d850b',
  'G-99a36e74', 'G-9a4d5554', 'G-9630a74b', 'G-9bb11325', 'G-a1e5df68', 'G-a95b40d7',
  'G-acb771cd', 'G-b1b4f005', 'G-bb39b86f', 'G-bba68675', 'G-bcde8858', 'G-c37d9474',
  'G-d28d3bd4', 'G-d66f1eae', 'G-d9b84a50', 'G-daef74dd', 'G-e24bb945', 'G-e5e7a550',
  'G-ed3998b7', 'G-f5af85e1', 'G-f8af5d27', 'G-f8e45687', 'G-fe1d023f',
]);

/**
 * De grond waarop een overdracht WORDT OPGEHEVEN zonder dat het werk is gedaan.
 *
 * Eén afgeleide zin per gat, met de pakketnaam erin, en geen tweede tabel met
 * 39 keer hetzelfde in andere woorden. Dat is geen bezuiniging op de
 * verantwoording: de INHOUDELIJKE grond van zo'n gat staat al in zijn eigen
 * regel in `verantwoording.mjs`, met zijn eigen sonde eronder, en die blijft
 * daar staan. Wat hier bijkomt is uitsluitend waarom BELEGD niet langer de
 * uitkomst mag zijn.
 */
export function grondVanOpheffing(pakket) {
  return `het pakket ${pakket} is samengevoegd, dus is er geen pakket meer dat dit gat bezit — `
    + 'de overdracht is daarmee opgeheven zoals §11 eist. De eigen sonde van deze regel is in deze '
    + 'sessie opnieuw uitgevoerd en meet het gebrek nog, dus is de functionaliteit niet geleverd '
    + '(§11 stap 4). Het gat is zelfstandig uitvoerbaar en staat open; het als opgelost of als niet '
    + 'van toepassing wegschrijven zou de administratieve afsluiting zijn die §1 verbiedt';
}

/* ============================================================================
   DE HERCONTROLE VAN DE 22 EXTERNE GATEN — §11, LAATSTE REGEL
   ----------------------------------------------------------------------------
   §11 vraagt de 22 opnieuw te controleren *"op toegestane alternatieven en
   bestaande toegang"*. Dat is niet voor alle 22 dezelfde vraag, en ze door één
   sleutelmeting halen zou een geloofwaardig fout antwoord geven — de vorm die
   in deze repository vijf keer een valse uitslag heeft opgeleverd.

   VIER SOORTEN BLOKKADE, en alleen bij de eerste zegt `process.env` iets:

     SLEUTEL      een ontbrekende sleutel of accounttoegang. HIER is de meting
                  van §6 van toepassing: staat de sleutel al in de omgeving of
                  in een bestaande toegestane configuratie, dan is het gat niet
                  extern meer.
     JURIDISCH    een ontbrekende toestemming. Een sleutel geeft geen
                  toestemming, dus is een sleutelmeting hier een categoriefout.
                  De stand is NIET GEMETEN langs deze weg — niet "ontbreekt".
     STRUCTUREEL  de bron antwoordt niet of staat achter een WAF. Geen sleutel
                  in het spel.
     BESLUIT      een keuze die alleen de directie kan maken.

   DE UITKOMST VAN DE METING, op 5 december 2026 in deze werkboom: geen van de
   gemeten sleutelnamen staat in de omgeving, en `node scripts/activeer.mjs`
   komt uit op 0 diensten met een volledige configuratie tegen 6 met een
   ontbrekende sleutel. De zes SLEUTEL-blokkades staan dus alle zes nog. Dat is
   een gemeten uitkomst en geen aanname — en zij kan omslaan: zet iemand de
   sleutel, dan wordt de sonde van die regel onwaar en meldt de poort hem als
   tegenstrijdig.

   WAT HIER UITDRUKKELIJK NIET GEBEURT. De twee BESLUIT-gaten raken A1, en DEEL
   A van deze opdracht neemt A1. Of §3 die twee posten laat vervallen is een
   uitspraak over een directiebesluit en niet over code; zij staan daarom met
   `besluit_nu_genomen_in` gemarkeerd en ONGEWIJZIGD, zodat het pakket dat DEEL
   A bezit erover beslist. Zelf herclassificeren zou hier een gok als meting
   laten lezen.
   ========================================================================== */

export const BLOKKADESOORTEN = Object.freeze({
  SLEUTEL: { sleutel: 'SLEUTEL', meet_de_omgeving: true },
  JURIDISCH: { sleutel: 'JURIDISCH', meet_de_omgeving: false },
  STRUCTUREEL: { sleutel: 'STRUCTUREEL', meet_de_omgeving: false },
  BESLUIT: { sleutel: 'BESLUIT', meet_de_omgeving: false },
});

export const EXTERN_HERCONTROLE = {
  /* ── de zes waar §6 werkelijk iets te zeggen heeft ─────────────────────── */
  'G-6c382d4b': { soort: 'SLEUTEL', variabelen: ['RAPPORT_EP_ONLINE_SLEUTEL'] },
  'G-928e2b06': {
    /* DE NAMEN ZIJN GEMETEN EN NIET GERADEN, en de eerste poging was fout. Ik
       schreef hier `CRM_LEAD_URL` en `CRM_API_SLEUTEL` op; gemeten in
       api/adapters/crm.js staan er `LEAD_EINDPUNT`, `LEAD_STATUS_EINDPUNT`,
       `LEAD_SITE`, `LEAD_QA_HEADER`, `CRM_MODUS` en `PUBLIEKE_BASIS`. Met de
       geraden namen had deze sonde "blokkade staat" gemeld op twee variabelen
       die niemand ooit zet — een geloofwaardig fout antwoord, en precies de
       val die in deze repository vijf keer een veldnaam heeft gekost. */
    /* ──── VERSMALD OP 7 DECEMBER 2026, NA DE PRODUCTIEACTIVERING ──────────
       `LEAD_EINDPUNT` staat gezet op vibe-website-api en de keten is in
       productie gedraaid: een CRM-rij is onafhankelijk teruggelezen. Die helft
       is dus geen externe blokkade meer, en hem laten staan levert de
       bevinding `toegang_bestaat_al` op — een uitspraak over het register zelf.

       WAT WEL EEN ECHTE EXTERNE BLOKKADE BLIJFT, en zij is gemeten: de
       STATUSROUTE bestaat aan de ontvangende kant niet. GET op
       dashboard.vibeenergy.nl/api/public/site/lead/status geeft 404, tegenover
       405 op de leadroute zelf, en in de bron van costa-select-dashboard staat
       onder app/api/public/site/lead/ uitsluitend route.ts.
       `LEAD_STATUS_EINDPUNT` blijft daarom met opzet ONGEZET: een waarde zou
       naar een niet-bestaande route wijzen. Dat is geen configuratiegebrek maar
       werk aan de dashboardkant, en dus extern. */
    soort: 'SLEUTEL',
    variabelen: ['LEAD_STATUS_EINDPUNT'],
    alternatief: 'de lead wordt wel vastgelegd en is onafhankelijk teruggelezen; wat ontbreekt is '
      + 'de DOORGIFTE van de commerciele fase terug naar het CRM. Zolang de statusroute aan de '
      + 'dashboardkant niet bestaat, houdt api/adapters/crm.js die fase in zijn eigen boekhouding '
      + 'en meldt hij dat ook; dat is een toegestaan alternatief voor de keten en geen vervanging '
      + 'van de doorgifte',
  },
  'G-2ba3e154': {
    /* ──────── DE POST BLIJFT STAAN, DE UITKOMST MAG NIET BLIJVEN STAAN ──────
       Dit gat is één van de 22 die §11 bij naam noemt, dus hoort zijn post hier
       te blijven: hem weghalen zou de hercontrole van §11 korter maken dan §11
       hem heeft gevraagd. Maar het GAT is niet langer extern geblokkeerd — het
       staat sinds 6 december 2026 op AANTOONBAAR_OPGELOST, met de API-weg
       gemeten (414 rijen, 392 unieke URL's) en de client in
       scripts/seo/analytics/gsc-api.mjs.

       EN ZONDER DEZE MARKERING MELDDE DEZE POST "BLOKKADE_STAAT" OP EEN GEDICHT
       GAT. De drie namen staan niet in deze shell, dus las de sleutelmeting
       "de blokkade staat nog" — op een gat waarvan de blokkade juist was
       opgeheven. Dat is een onwaar gebrek, en die kost in deze boom meer dan
       een gemist gebrek. `INTEL_GSC_SITE_URL` staat bovendien WEL in de
       gemeten productieconfiguratie (vibe-intel-worker), en `INTEL_GCS_SLEUTEL`
       ook; de twee andere namen zijn nooit de weg geweest waarlangs dit gat is
       gedicht. De uitkomst van deze post is daarom BLOKKADE_VERVALLEN. */
    soort: 'SLEUTEL',
    variabelen: ['INTEL_GSC_CLIENT_EMAIL', 'INTEL_GSC_PRIVATE_KEY', 'INTEL_GSC_SITE_URL'],
    opgeheven: {
      naar: 'AANTOONBAAR_OPGELOST',
      gemeten_op: '2026-12-06',
      grond: 'de blokkade is opgeheven langs een andere weg dan een nieuwe sleutel: '
        + 'scripts/seo/gsc-import.mjs --api leent de bestaande client en legt 414 rijen (392 '
        + 'unieke genormaliseerde URL\'s) in data/seo/historische-urls.json, waarmee '
        + 'gsc_inventaris van NOT_AVAILABLE naar GEIMPORTEERD ging. Een sleutelmeting op deze '
        + 'shell zegt daar niets over en mag er dus geen BLOKKADE_STAAT van maken',
    },
  },
  'G-d573064f': { soort: 'SLEUTEL', variabelen: ['INTEL_GA4_PROPERTY_ID', 'INTEL_GA4_CLIENT_EMAIL', 'INTEL_GA4_PRIVATE_KEY'] },

  /* ── de rotatie: geen sleutel maar een bevoegdheid ─────────────────────── */
  'G-85313b6c': {
    soort: 'BESLUIT',
    variabelen: [],
    grond: 'de oude sleutel intrekken vraagt productiebevoegdheid; het runbook '
      + '(scripts/release/rotatie.mjs) bestaat en de handeling is uitgesloten. §37C noemt dit '
      + 'letterlijk als geldige stopgrond',
  },

  /* ── tien juridische: een sleutel geeft geen toestemming ───────────────── */
  'G-fa98f951': { soort: 'JURIDISCH', variabelen: [] },
  'G-73f10fd4': { soort: 'JURIDISCH', variabelen: [] },
  'G-e5dbf0c4': { soort: 'JURIDISCH', variabelen: [] },
  'G-83154abb': { soort: 'JURIDISCH', variabelen: [] },
  'G-916e0009': { soort: 'JURIDISCH', variabelen: [] },
  'G-88ac259d': { soort: 'JURIDISCH', variabelen: [] },
  'G-ef0cf441': { soort: 'JURIDISCH', variabelen: [] },
  'G-47eebacd': { soort: 'JURIDISCH', variabelen: [] },
  'G-a1ef9e4d': { soort: 'JURIDISCH', variabelen: [] },
  'G-b56f2cc8': { soort: 'JURIDISCH', variabelen: [] },

  /* ── drie structureel onbereikbaar ─────────────────────────────────────── */
  'G-ed41bc5e': { soort: 'STRUCTUREEL', variabelen: [] },
  'G-0a8beace': { soort: 'STRUCTUREEL', variabelen: [] },
  'G-b1341325': { soort: 'STRUCTUREEL', variabelen: [] },

  /* ── twee besluiten, en DEEL A neemt A1 ────────────────────────────────── */
  'G-fa3833fe': {
    soort: 'BESLUIT',
    variabelen: [],
    besluit_nu_genomen_in: '§3 A1',
    grond: '§3 kiest projectspecifieke prijzen en verbiedt het publiceren van interne prijsstaffels '
      + 'en het introduceren van onbevestigde landelijke standaardprijzen. Of de zestien posten op '
      + 'ONTBREEKT daarmee VERVALLEN of juist als "goedgekeurde interne calculatieparameters" van '
      + '§3 niveau 3 moeten worden vastgesteld, is een uitspraak over dat besluit. Dit pakket meet '
      + 'gaten; het pakket dat DEEL A bezit beslist dit',
  },
  'G-a31824b2': {
    soort: 'BESLUIT',
    variabelen: [],
    besluit_nu_genomen_in: '§5 A3',
    grond: 'de 349 hero-CTA\'s van de regio-as naar /aanvraag verleggen is een commercieel besluit '
      + 'over de conversieroute van een hele as. §5 vraagt per pagina "een contextspecifieke '
      + 'commerciële vervolgstap" en verbiedt massale publicatie van dunne pagina\'s, wat op die '
      + 'as raakt; de routekeuze zelf staat er niet in. Ongewijzigd, met de verwijzing erbij',
  },
};

/* ============================================================================
   DE BLOKKADES DIE NA §11 ZIJN BIJGEKOMEN — EN WAAROM ZIJ EEN EIGEN TABEL ZIJN
   ----------------------------------------------------------------------------
   `EXTERN_HERCONTROLE` hierboven is de hercontrole van de 22 die §11 BIJ NAAM
   noemt. Dat aantal is geen schatting en mag niet meebewegen: de tabel is het
   antwoord op een opdrachtregel over 22 posten.

   MAAR DE REGISTERSTAND IS INMIDDELS GEEN 22. Gemeten op 7 december 2026 met
   `node docs/strategisch-dossier/verantwoording.mjs --json`: 25 regels staan op
   EXTERN_GEBLOKKEERD. Eenentwintig van de 22 hierboven zijn er een van, één
   (G-2ba3e154) is gedicht, en VIER zijn tijdens deze ronde op die klasse
   TERECHTGEKOMEN zonder dat iemand hen door de vier grondsoorten heeft gehaald:
   G-c37d9474, G-bb39b86f, G-4ceabb9d en G-f8e45687. Drie van die vier zijn hier
   in `HERCLASSIFICATIE` naar EXTERN_GEBLOKKEERD gezet — in hetzelfde bestand
   als de hercontrole, en toch zonder post. Niets meette dat.

   DAT IS DE REDEN VOOR DEZE TWEEDE TABEL, en zij is geen tweede lijst naast een
   bestaande: de blokkadesoorten, de afleiding van de stand en de foutlijsten
   zijn ONGEDEELD en lopen over de VERENIGING van beide tabellen. Wat er twee
   van zijn, is de POPULATIE — de 22 van §11 tegen wat daarna is bijgekomen — en
   die twee door elkaar halen zou of het aantal van §11 vervalsen of de
   hercontrole stil laten verouderen.

   `dekking()` onderaan deze module meet de vereniging tegen de werkelijke
   klassen, zodat een vijfde nieuwkomer niet opnieuw ongemerkt binnenkomt.
   ========================================================================== */

export const EXTERN_NA_HERCLASSIFICATIE = {
  'G-4ceabb9d': {
    /* De regel zelf schrijft al op dat zij "van de soort BESLUIT" is en
       "dezelfde soort als de twee besluitposten in EXTERN_HERCONTROLE". Die
       soort stond in proza en nergens in een tabel; hier staat zij. */
    soort: 'BESLUIT',
    variabelen: [],
    grond: 'de codeketen draagt de campagneparameter van URL tot lead en is getoetst; wat ontbreekt '
      + 'is een campagneNAAM uit een lopende uitgave, en dat is een commercieel besluit. Gemeten op '
      + '7 december 2026 langs de eigen sonde van de regel (AFWEZIG_IN_ARTEFACTEN op '
      + '`[?&]campagne=`): nog steeds nul uitgeleverde pagina\'s met een gevulde campagne, en '
      + 'data/seo/conversie-integratie.json draagt campagne: null. §28 verbiedt het verzinnen van '
      + 'verkeersgegevens, dus is er langs deze weg geen alternatief',
  },
  'G-f8e45687': {
    /* DE DRIE NAMEN ZIJN GEMETEN EN NIET GERADEN. Zij staan in
       `externeBestemming()` in scripts/release/opslagbackup.mjs:964-975:
       RAPPORT_BACKUP_EXTERN_URI, RAPPORT_BACKUP_EXTERN_SLEUTELNAAM en
       RAPPORT_BACKUP_EXTERN_AAN. De vierde naam die die functie leest is de
       variabele WAARNAAR `..._SLEUTELNAAM` wijst, en die is er niet zolang
       `..._SLEUTELNAAM` leeg is — een naam daarvoor verzinnen zou een sonde op
       een variabele leggen die niemand ooit zet. */
    soort: 'SLEUTEL',
    variabelen: [
      'RAPPORT_BACKUP_EXTERN_URI',
      'RAPPORT_BACKUP_EXTERN_SLEUTELNAAM',
      'RAPPORT_BACKUP_EXTERN_AAN',
    ],
    grond: 'de lokale helft is geleverd en getoetst (57/57, waaronder "de externe bestemming is '
      + 'voorbereid, niet uitgevoerd"); wat overblijft is een bestemming en een sleutel bij een '
      + 'externe aanbieder. Gemeten op 7 december 2026: geen van de drie namen staat in deze '
      + 'omgeving, en geen van de drie staat in de gemeten productieconfiguratie van de zes '
      + 'Railway-diensten. De blokkade staat dus langs BEIDE wegen van §19',
  },
  'G-c37d9474': {
    /* ──────── DEZE POST DRAAGT EEN TEGENSPRAAK, EN DIE HOORT ER TE STAAN ────
       De klasse van dit gat is EXTERN_GEBLOKKEERD en die staat in
       `verantwoording.mjs` (NIET_ZELFSTANDIG), buiten het bezit van dit pakket.
       De soort is BESLUIT: een commerciële acceptatie is een oordeel van een
       mens en geen bouwwerk.

       MAAR ER IS EEN GEMETEN TEGENSPRAAK MET §26, en die mag niet onder de
       classificatie verdwijnen. Het document dat die mens zou moeten lezen
       BESTAAT NIET: de acceptatie liep op een adres in Arnhem, waar geen
       initiatief is, en een rapportagerun op een van de zes gemeten gemeenten
       (Twenterand, Veendam, Medemblik, Groningen, Tytsjerksteradiel, Gouda) is
       nooit gedaan. Gemeten op 7 december 2026: van de 42 voorbeeldrapportages
       in uitvoer/voorbeelden-na draagt er NUL een adres in een van die zes
       gemeenten (de treffers op die namen elders in uitvoer/** zijn
       Authority-gemeenteprofielen en een voorbeeld in Hilversum, geen
       klantdocument), en
       commerciele-acceptatie.md noemt die run zelf als openstaande stap met de
       grond "dat raakt scripts/rapport/** en valt buiten het pakket dat deze
       meting heeft gedaan" — een EIGENDOMSGRENS.

       §26 sluit een ontbrekende lokale implementatie uitdrukkelijk uit als
       blokkade, en het dossier past die splitsing zelf al toe op de visuele
       controle van elke PDF-pagina: *"Een mens moet kijken, dat is waar. Maar
       een VISUEEL ARTEFACT van elke bladzijde is lokaal te maken, en zonder dat
       artefact kan die mens niet kijken."* Hier geldt hetzelfde: de lokale helft
       is één rapportagerun en zij is zelfstandig uitvoerbaar. */
    soort: 'BESLUIT',
    variabelen: [],
    grond: 'wat als laatste overblijft is een menselijke commerciële beoordeling, en die kan dit '
      + 'dossier niet namens de directie geven',
    tegenspraak_26: 'de lokale helft van dit gat is NIET geleverd: er bestaat geen rapportagerun op '
      + 'een van de zes gemeenten die een initiatief dragen, dus is er geen gevuld document om te '
      + 'beoordelen. De opgegeven grond daarvoor is een pakketgrens (scripts/rapport/**), en een '
      + 'eigendomsgrens is geen externe toegang, geen juridische toestemming en geen '
      + 'productiebevoegdheid. §26 leest dit daarom als een ontbrekende lokale implementatie en '
      + 'niet als een externe blokkade. De klasse zelf staat in verantwoording.mjs en valt buiten '
      + 'het bezit van dit pakket; zij is hier gemeld en niet veranderd',
  },
};

/* ============================================================================
   EEN HERCLASSIFICATIE DIE WORDT INGETROKKEN — MET DE METING ERBIJ
   ----------------------------------------------------------------------------
   §11 staat vier eindstanden toe en ZELF_UITVOERBAAR_OPEN is er geen van. Een
   gat dat bij meting NIET extern blijkt en ook niet gedicht is, kan dus niet
   met een herclassificatie op zijn juiste klasse worden gezet: `isEindstand()`
   weigert dat, en terecht — anders zou deze tabel een vijfde uitgang openen.

   DE WEG DIE ER WEL IS: de post INTREKKEN. Dan valt het gat terug op zijn
   regel in `verantwoording.mjs`, en die zet een BELEGD automatisch om naar
   ZELF_UITVOERBAAR_OPEN met de grond van §11 erbij. Het werk komt daarmee in
   `openstaand_werk` te staan, waar het hoort.

   WAT HIER BEWAARD BLIJFT is de meting waarop de intrekking rust. Zonder deze
   tabel zou een ingetrokken post een LEGE PLEK zijn, en een lege plek leest als
   "hier is nooit over nagedacht".
   ========================================================================== */

export const HERCLASSIFICATIE_INGETROKKEN = {
  'G-bb39b86f': {
    was: 'EXTERN_GEBLOKKEERD',
    valt_terug_op: 'ZELF_UITVOERBAAR_OPEN',
    gemeten_op: '2026-12-07',
    grond:
      'DE DRIE WEGEN DIE DE INGETROKKEN GROND NOEMDE, ZIJN GEMETEN EN TWEE ERVAN ZIJN LOKAAL. '
      + 'De post zei: één implementatie waar beide GSC-lagen uit lezen vraagt (a) de afhankelijkheid '
      + 'omkeren — "een fundamentele architectuurwijziging tussen twee deployables" —, (b) de client '
      + 'als gedeeld pakket uitgeven — "een nieuwe afhankelijkheid en een bouwstap" — of (c) '
      + '`rootDirectory` op drie Railway-services wijzigen (productiebevoegdheid). '
      + 'ALLEEN (c) IS EXTERN. §26 somt vijf dingen op die GEEN externe blokkade zijn, en de eerste '
      + 'twee daarvan zijn "een omvangrijke reparatie" en "een architectuurkeuze". Weg (a) en weg '
      + '(b) zijn precies dat. §26 stelt bovendien als voorwaarde dat er GEEN veilige toegestane '
      + 'alternatieve route bestaat, en die bestaat: (a) en (b) zijn lokaal uitvoerbaar. '
      + 'GEMETEN OP 7 DECEMBER 2026 WAAROM DE RICHTING SCRIPTS→INTELLIGENCE OPEN STAAT: '
      + 'railpack.json gebruikt provider `staticfile` en sluit `scripts/**` en `intelligence/**` '
      + 'beide uit, dus `scripts/` wordt NERGENS uitgerold en kan lokaal uit `intelligence/` lezen '
      + 'zonder enige container te raken. intelligence/package.json draait zijn TypeScript '
      + 'RECHTSTREEKS (48 van zijn 54 npm-scripts zijn `node src/cli/<naam>.ts`) en kent geen '
      + 'bouwstap met uitvoer — `typecheck` is `tsc --noEmit` — dus is '
      + 'er ook geen bouwartefact nodig; de omgekeerde oversteek bestaat al in '
      + 'intelligence/test/generatorbrug.ts. De ERR_MODULE_NOT_FOUND uit de oude grond geldt alleen '
      + 'voor de richting intelligence→scripts, en dat is weg (a) noch weg (b). '
      + 'WAT ONVERANDERD BLIJFT: het gat is OPEN en in deze ronde niet gedicht — §1 van de '
      + 'afrondingsopdracht verbiedt nieuwe architecturen, en dit pakket bezit scripts/** en '
      + 'intelligence/** niet. Maar een scope-regel van de opdracht is geen externe afhankelijkheid, '
      + 'en de klasse hoort te zeggen wat waar is: zelfstandig uitvoerbaar en niet gedaan. '
      + 'DE POORT DIE DIT HAD MOETEN ZIEN, ZAG HET NIET: `UITSLUITINGEN_26` in verantwoording.mjs '
      + 'zoekt op /architectuurkeuze|architectuurbesluit/i, en de grond schreef '
      + '"architectuurwijziging". Gemeten: alle vijf uitsluitingspatronen geven false op die grond, '
      + 'terwijl de grond letterlijk op een architectuurwijziging rust',
    /* ════════ ACHTERHAALD DEZELFDE DAG, EN DAT IS DE GOEDE RICHTING ════════
       De intrekking was juist op het moment dat zij werd geschreven: het gat
       was NIET extern en ook NIET gedicht, en ZELF_UITVOERBAAR_OPEN mag geen
       eindstand van een herclassificatie zijn. Een paar uur later IS het
       gedicht — één GSC-client, beide lagen lezen hem — en dan is
       AANTOONBAAR_OPGELOST wél een toegestane eindstand.

       DE INTREKKING BLIJFT HIER STAAN, want zij draagt de §26-toets waarmee dit
       gat van EXTERN naar ZELF UITVOERBAAR ging, en dat is de meting die de
       hele beweging rechtvaardigt. Zonder deze tabel zou dat een lege plek
       zijn, en een lege plek leest als "hier is nooit over nagedacht".

       WAT NIET MAG, is dat één gat twee uitkomsten draagt zonder dat ergens
       staat welke geldt. Dit veld is die plek: zolang het er staat, is de
       herclassificatie de geldende en is de intrekking historie. De toets
       ernaast eist precies dat — en zij verbiedt óók het omgekeerde: een
       intrekking die zich achterhaald noemt terwijl er geen herclassificatie
       is. */
    achterhaald_door: 'HERCLASSIFICATIE[G-bb39b86f] van 7 december 2026 — één GSC-client in '
      + 'intelligence/src/analytics/gsc-client.ts waar beide lagen uit lezen. De intrekking '
      + 'hierboven blijft staan als de meting waarmee dit gat van EXTERN_GEBLOKKEERD naar '
      + 'zelfstandig uitvoerbaar ging; de herclassificatie is de geldende eindstand.',
  },
};

/* ============================================================================
   DE AFLEIDING — DE ZES STAPPEN VAN §11, PER GAT
   ========================================================================== */

/** Draait een sonde van deze module. Alleen voor de eigen afdruk en toets. */
export function draaiEigenSonde(sonde, omgeving = process.env) {
  if (!sonde) return null;
  const fn = SONDESOORTEN_EXTRA_11[sonde.soort];
  if (!fn) return undefined; /* `undefined` = deze module kent de soort niet */
  try { return fn({ ...sonde, omgeving }); } catch { return null; }
}

/**
 * De zes stappen die §11 opsomt, per gat, met een drietallige uitslag per stap.
 *
 * `functionaliteit` is de stap waar dit misgaat en zij is AFGELEID uit de
 * klasse én de sonde, niet uit de sonde alleen. De sondeconventie zegt `true` =
 * de regel staat nog; voor een AANTOONBAAR_OPGELOST betekent dat WERKT en voor
 * een open regel juist WERKT_NIET. Eén van die twee lezingen weglaten zou de
 * helft van de 47 omdraaien.
 */
export function stappen({ gat, klasse, pakket, sonde, sonde_uitslag, toets, dubbel_met }) {
  const g = REGISTER.gaten.find((x) => x.id === gat) ?? null;
  const padBestaat = sonde && sonde.pad ? existsSync(resolve(WORTEL, sonde.pad)) : null;

  let functionaliteit = 'NIET_GEMETEN';
  if (sonde_uitslag !== null && sonde_uitslag !== undefined) {
    const positief = klasse === 'AANTOONBAAR_OPGELOST';
    functionaliteit = (positief ? sonde_uitslag : !sonde_uitslag) ? 'WERKT' : 'WERKT_NIET';
  }

  return {
    /* 1 · de oorspronkelijke requirement */
    requirement: g ? g.requirements : null,
    /* 2 · het implementatiepakket waaraan hij was overgedragen */
    pakket: pakket ?? null,
    /* 3 · is de wijziging geïntegreerd? Gemeten aan het bestand waarin de
       meting kijkt: bestaat het in deze boom, dan is er iets om te meten. */
    geintegreerd: padBestaat,
    /* 4 · werkt de functionaliteit? */
    functionaliteit,
    /* 5 · het acceptatiebewijs, en of het bestaat */
    acceptatiebewijs: toets ?? null,
    acceptatiebewijs_bestaat: toets ? existsSync(resolve(WORTEL, toets)) : null,
    /* 6 · is er in DIT pakket iets hersteld? Nee, en dat hoort er te staan. */
    hersteld_in_dit_pakket: false,
    verwijzing: dubbel_met ?? null,
  };
}

/**
 * @param {object} [p]
 * @param {Record<string,string>} [p.omgeving]  de omgeving voor stap 1 van §19
 * @param {Record<string,string>|null} [p.klassen]  gat → klasse, uit verantwoording.mjs
 * @param {object} [p.hercontrole]  DE TABELLEN ZIJN INGEEFBAAR, en dat is geen
 *   gemak: een poort die alleen op de echte tabel kan draaien, bewijst groen
 *   nooit dat zij iets meet. De toets voert hier de OUDE post van G-af4edfb2
 *   mee terug om te zien dat de gescherpte meting hem werkelijk afkeurt.
 * @param {object} [p.naHerclassificatie]
 */
export function reconcilieer({
  omgeving = process.env,
  klassen = null,
  hercontrole = EXTERN_HERCONTROLE,
  naHerclassificatie = EXTERN_NA_HERCLASSIFICATIE,
} = {}) {
  /* DE PRODUCTIECONFIGURATIE WORDT ÉÉN KEER GELEZEN, en haar afwezigheid is
     NIET GEMETEN en nooit "dan ontbreekt de sleutel". */
  const inventaris = productievariabelen();

  const beoordeel = ([gat, r], populatie) => {
    const soort = BLOKKADESOORTEN[r.soort] ?? null;
    const sonde = r.variabelen.length ? { soort: 'SLEUTEL_ONTBREEKT', variabelen: r.variabelen } : null;
    const gemeten = draaiEigenSonde(sonde, omgeving);
    /* STAP 2 VAN §19 — DE BESTAANDE VIBE-CONFIGURATIE. `gemeten` hierboven is
       stap 1 en kijkt naar deze shell; `inProductie` is stap 2 en kijkt naar de
       namen die in de gemeten Railway-configuratie staan. Een naam die DAAR
       staat, is al geconfigureerd, en dan is "deze toegang ontbreekt" geen
       gemeten stand meer. */
    const inProductie = inventaris && r.variabelen.length
      ? r.variabelen.filter((n) => inventaris.namen.has(n))
      : [];
    const productieStand = inventaris === null || !r.variabelen.length
      ? null
      : inProductie.length > 0;

    /* DE OMGEKEERDE LEZING STAAT APART. Bij G-482ef1a1 is "de variabele staat
       er niet" juist de blokkade die moet blijven staan; bij de andere vijf is
       het de blokkade die kan vervallen. Dezelfde meting, twee betekenissen —
       en zij door elkaar halen zou een overtreding als vooruitgang laten lezen. */
    let stand;
    if (r.opgeheven) {
      /* De post hoort bij de 22 van §11 en blijft daarom staan, maar het gat is
         langs een andere weg gedicht. Een sleutelmeting zou hier "blokkade
         staat" melden op een opgelost gat — een onwaar gebrek. */
      stand = 'BLOKKADE_VERVALLEN';
    } else if (gemeten === null || gemeten === undefined) {
      stand = 'NIET_GEMETEN_LANGS_DEZE_WEG';
    } else if (r.omgekeerd) {
      stand = (gemeten && productieStand !== true) ? 'BLOKKADE_STAAT' : 'OVERTREDING_GEMETEN';
    } else if (productieStand === true || gemeten === false) {
      stand = 'TOEGANG_BESTAAT_AL';
    } else if (productieStand === null) {
      /* De sleutel staat niet in deze shell, en de bestaande configuratie is
         NIET gelezen. Dan is er geen uitspraak over het platform te doen, en
         "de blokkade staat" zou een oordeel zijn over een laag die niet is
         gemeten. Strenger dan de oude lezing, niet zwakker. */
      stand = 'NIET_GEMETEN_LANGS_DEZE_WEG';
    } else {
      stand = 'BLOKKADE_STAAT';
    }

    return {
      gat,
      populatie,
      soort: r.soort,
      meet_de_omgeving: soort ? soort.meet_de_omgeving : null,
      aantal_variabelen: r.variabelen.length,
      in_bestaande_configuratie: inventaris ? inProductie : null,
      gradatie: gradatieVanGat(gat),
      stand,
      ...(r.alternatief ? { alternatief: r.alternatief } : {}),
      ...(r.besluit_nu_genomen_in ? { besluit_nu_genomen_in: r.besluit_nu_genomen_in } : {}),
      ...(r.vervallen_grond ? { vervallen_grond: r.vervallen_grond } : {}),
      ...(r.opgeheven ? { opgeheven: r.opgeheven } : {}),
      ...(r.tegenspraak_26 ? { tegenspraak_26: r.tegenspraak_26 } : {}),
    };
  };

  /* ÉÉN AFLEIDING OVER DE VERENIGING VAN DE TWEE POPULATIES. De tabellen zijn
     gescheiden omdat §11 over 22 posten gaat; de MEETWEG is er één, zodat een
     post die later bijkomt niet langs een tweede, zwakkere afleiding loopt. */
  const extern = [
    ...Object.entries(hercontrole).map((e) => beoordeel(e, 'DE_22_VAN_11')),
    ...Object.entries(naHerclassificatie).map((e) => beoordeel(e, 'NA_HERCLASSIFICATIE')),
  ];

  const herclassificeerd = Object.entries(HERCLASSIFICATIE).map(([gat, r]) => ({ gat, naar: r.klasse }));

  const perStand = Object.create(null);
  for (const r of extern) perStand[r.stand] = (perStand[r.stand] || 0) + 1;
  const perSoort = Object.create(null);
  for (const r of extern) perSoort[r.soort] = (perSoort[r.soort] || 0) + 1;

  /* ── de controles die DEZE module verouderd maken ──────────────────────── */

  /* Een herclassificatie naar een stand die §11 niet kent, zou het hele punt
     van deze module ongedaan maken. */
  const geen_eindstand = herclassificeerd
    .filter((r) => !isEindstand(r.naar))
    .map((r) => `${r.gat} → ${r.naar}`);

  /* Een herclassificatie van een gat dat niet was overgedragen, en NIET met
     reden is aangemeld. Zie `BUITEN_DE_OVERDRACHT_MET_REDEN` voor waarom die
     uitzondering bestaat en waarom zij geen gat in de controle maakt. */
  const magBuiten = (g) => BELEGD_BIJ_OPLEVERING.includes(g)
    || Object.hasOwn(BUITEN_DE_OVERDRACHT_MET_REDEN, g);
  const buiten_de_overdracht = [
    ...Object.keys(HERCLASSIFICATIE).filter((g) => !magBuiten(g))
      .map((g) => `${g} is geherclassificeerd en stond niet op de overdracht`),
    ...Object.keys(SONDE_ERBIJ).filter((g) => !magBuiten(g))
      .map((g) => `${g} krijgt een sonde en stond niet op de overdracht`),
  ];

  /* Een id dat in het gatenregister niet bestaat. */
  const alleIds = new Set(REGISTER.gaten.map((g) => g.id));
  const onbekend_gat = [
    ...BELEGD_BIJ_OPLEVERING, ...Object.keys(hercontrole),
    ...Object.keys(naHerclassificatie), ...Object.keys(HERCLASSIFICATIE_INGETROKKEN),
  ].filter((g) => !alleIds.has(g));

  /* Eén gat mag niet in BEIDE blokkadetabellen staan: dan zijn er twee
     grondsoorten voor één blokkade en is niet te zien welke geldt. */
  const in_twee_populaties = Object.keys(naHerclassificatie)
    .filter((g) => Object.hasOwn(hercontrole, g))
    .map((g) => `${g} staat in EXTERN_HERCONTROLE én in EXTERN_NA_HERCLASSIFICATIE`);

  /* ════════ ÉÉN GAT, ÉÉN GELDENDE UITKOMST — MAAR WEL MET HISTORIE ══════════
     Een ingetrokken herclassificatie die er nog staat, zou twee uitkomsten voor
     één gat laten lezen. Dat is de fout die deze lijst vangt.

     ER IS ÉÉN GEVAL WAARIN ZIJ SAMEN MOGEN BESTAAN, en dat is op 7 december
     2026 werkelijk gebeurd: een intrekking die juist was toen zij werd
     geschreven — het gat was niet extern en niet gedicht — en die een paar uur
     later is ACHTERHAALD doordat het gat wél werd gedicht. De meting waarop de
     intrekking rust blijft dan waardevol: zij draagt de §26-toets waarmee het
     gat van extern naar zelf uitvoerbaar ging.

     DE UITWEG IS EEN VELD EN GEEN UITZONDERING IN DEZE CODE: `achterhaald_door`
     moet zeggen welke uitkomst geldt. Staat het er niet, dan blijft het een
     fout. En de spiegel hoort erbij: een intrekking die zich achterhaald noemt
     terwijl er GEEN herclassificatie is, is net zo onleesbaar — dan verwijst
     zij naar niets. Beide richtingen staan hieronder. */
  const ingetrokken_maar_aanwezig = Object.keys(HERCLASSIFICATIE_INGETROKKEN)
    .filter((g) => Object.hasOwn(HERCLASSIFICATIE, g)
      && !HERCLASSIFICATIE_INGETROKKEN[g].achterhaald_door)
    .map((g) => `${g} is als ingetrokken opgeschreven en staat nog in HERCLASSIFICATIE, zonder `
      + 'achterhaald_door; dan zijn er twee uitkomsten en is niet te zien welke geldt');

  const achterhaald_zonder_opvolger = Object.entries(HERCLASSIFICATIE_INGETROKKEN)
    .filter(([g, t]) => t.achterhaald_door && !Object.hasOwn(HERCLASSIFICATIE, g))
    .map(([g]) => `${g} noemt zich achterhaald door een herclassificatie die er niet is`);

  /* Een DUBBEL zonder verwijzing is wat §11 uitdrukkelijk niet toestaat. */
  const dubbel_zonder_verwijzing = Object.entries(HERCLASSIFICATIE)
    .filter(([, r]) => r.klasse === 'DUBBEL' && !alleIds.has(r.dubbel_met))
    .map(([g, r]) => `${g} → ${r.dubbel_met ?? 'GEEN'}`);

  /* Een sleutelmeting op een blokkade die geen sleutel heeft, of omgekeerd. */
  const soortdrift = extern
    .filter((r) => (r.aantal_variabelen > 0) !== (BLOKKADESOORTEN[r.soort]?.meet_de_omgeving === true))
    .map((r) => `${r.gat}: soort ${r.soort} met ${r.aantal_variabelen} variabele(n)`);

  /* Een blokkade die bij meting is VERVALLEN hoort niet stil extern te blijven
     heten. Dit is de lijst die §11 wil zien, en op 5 december is zij leeg. */
  const toegang_bestaat_al = extern
    .filter((r) => r.stand === 'TOEGANG_BESTAAT_AL')
    .map((r) => `${r.gat} — de toegang bestaat al (${
      (r.in_bestaande_configuratie ?? []).length
        ? `staat in ${r.in_bestaande_configuratie.join(', ')} van de gemeten productieconfiguratie`
        : 'de sleutel staat in deze omgeving'
    }); dit gat is niet extern meer`);

  /* En de andere kant: een variabele die gezet is terwijl zij dat niet mag. */
  const overtreding = extern
    .filter((r) => r.stand === 'OVERTREDING_GEMETEN')
    .map((r) => `${r.gat} — een variabele staat gezet die niet gezet mag worden`);

  const d = dekking({ klassen, extern });

  return {
    overgedragen: BELEGD_BIJ_OPLEVERING.length,
    herclassificeerd: herclassificeerd.length,
    sonde_erbij: Object.keys(SONDE_ERBIJ).length,
    naar_eindstand: herclassificeerd.filter((r) => isEindstand(r.naar)).length,
    /* DIT GETAL BLIJFT HET AANTAL VAN §11, en met opzet: de opdrachtregel gaat
       over 22 posten. Wat daarna is bijgekomen telt in het veld ernaast. */
    extern_hercontroleerd: extern.filter((r) => r.populatie === 'DE_22_VAN_11').length,
    extern_na_herclassificatie: extern.filter((r) => r.populatie === 'NA_HERCLASSIFICATIE').length,
    extern_totaal: extern.length,
    productieconfiguratie: inventaris
      ? {
        bron: inventaris.bron,
        gemeten_op: inventaris.gemeten_op,
        diensten: inventaris.diensten,
        variabelen: inventaris.namen.size,
        volledig_gemeten: inventaris.volledig_gemeten,
      }
      : null,
    per_blokkadesoort: perSoort,
    per_stand: perStand,
    per_gradatie: (() => {
      const p = Object.create(null);
      for (const r of extern) p[r.gradatie ?? 'NIET_GEMETEN'] = (p[r.gradatie ?? 'NIET_GEMETEN'] || 0) + 1;
      return p;
    })(),
    eindstanden_11: Object.keys(EINDSTANDEN_11),
    gradaties: Object.keys(GRADATIES),
    gradatie_zonder_status: Object.keys(GRADATIES)
      .filter((g) => !Object.values(GRADATIE_PER_STATUS).includes(g)),
    ingetrokken: Object.entries(HERCLASSIFICATIE_INGETROKKEN).map(([gat, r]) => ({ gat, ...r })),
    geen_eindstand,
    buiten_de_overdracht,
    onbekend_gat,
    dubbel_zonder_verwijzing,
    soortdrift,
    toegang_bestaat_al,
    overtreding,
    in_twee_populaties,
    ingetrokken_maar_aanwezig,
    achterhaald_zonder_opvolger,
    zonder_blokkadepost: d.zonder_blokkadepost,
    blokkadepost_zonder_blokkade: d.blokkadepost_zonder_blokkade,
    dekking_gemeten: d.gemeten,
    extern,
    rijen: Object.entries(HERCLASSIFICATIE).map(([gat, r]) => ({ gat, ...r })),
  };
}

/* ============================================================================
   DE DEKKINGSPOORT — ELKE BLOKKADE HEEFT EEN GRONDSOORT, EN OMGEKEERD
   ----------------------------------------------------------------------------
   Dit is de poort die ontbrak. Drie gaten zijn in dit bestand naar
   EXTERN_GEBLOKKEERD gezet zonder dat zij ooit door de vier grondsoorten zijn
   gehaald, en niets meette dat — want de enige controle op de hercontrole was
   "staan er 22 in?", en dat is een AANTAL en geen eigenschap.

   ZIJ IS DRIETALLIG. Zonder `klassen` is er niets te vergelijken en is de
   uitkomst NIET GEMETEN; dan geeft zij geen lege lijsten, want een lege lijst
   leest als "dekking in orde". De klassen komen uit `verantwoording.mjs`, en
   die module importeert dit bestand — de afhankelijkheid mag dus niet de andere
   kant op. Daarom wordt de map INGEGEVEN, en doet de toets dat.

   @param {{klassen: Record<string,string>|null, extern: object[]}} p
   ========================================================================== */
export function dekking({ klassen = null, extern = null } = {}) {
  const posten = extern ?? [
    ...Object.keys(EXTERN_HERCONTROLE).map((gat) => ({ gat, opgeheven: EXTERN_HERCONTROLE[gat].opgeheven })),
    ...Object.keys(EXTERN_NA_HERCLASSIFICATIE).map((gat) => ({ gat })),
  ];
  if (!klassen) {
    return { gemeten: false, zonder_blokkadepost: null, blokkadepost_zonder_blokkade: null };
  }
  const metPost = new Set(posten.map((r) => r.gat));
  const zonder_blokkadepost = Object.entries(klassen)
    .filter(([gat, k]) => k === 'EXTERN_GEBLOKKEERD' && !metPost.has(gat))
    .map(([gat]) => `${gat} heet EXTERN_GEBLOKKEERD en draagt geen blokkadesoort`);
  const blokkadepost_zonder_blokkade = posten
    .filter((r) => !r.opgeheven && klassen[r.gat] !== 'EXTERN_GEBLOKKEERD')
    .map((r) => `${r.gat} draagt een blokkadepost en staat op ${klassen[r.gat] ?? 'GEEN KLASSE'}`);
  return { gemeten: true, zonder_blokkadepost, blokkadepost_zonder_blokkade };
}

export const FOUTLIJSTEN = Object.freeze([
  'geen_eindstand', 'buiten_de_overdracht', 'onbekend_gat',
  'dubbel_zonder_verwijzing', 'soortdrift', 'toegang_bestaat_al', 'overtreding',
  'in_twee_populaties', 'ingetrokken_maar_aanwezig', 'achterhaald_zonder_opvolger',
  /* DE DEKKING STAAT HIER OOK IN, en haar NIET-GEMETEN-stand is `null`.
     `verouderd()` leest `(uitslag[k] ?? []).length`, dus zou `null` als "geen
     bevindingen" lezen — een stille terugval op groen. Daarom kijkt
     `verouderd()` hieronder apart naar `dekking_gemeten`. */
  'zonder_blokkadepost', 'blokkadepost_zonder_blokkade',
]);

export function verouderd(uitslag) {
  return FOUTLIJSTEN.some((k) => (uitslag[k] ?? []).length > 0);
}

/**
 * Is de dekking werkelijk gemeten?
 *
 * DRIE UITKOMSTEN EN NIET TWEE. `verouderd()` leest lengtes, en een `null`
 * heeft er geen — zonder deze tweede vraag zou een dekking die NOOIT IS
 * GEMETEN als "geen bevindingen" meelezen en de poort groen laten staan op
 * niets. Dat is de vorm die in deze boom twee keer een sonde heeft opgeleverd
 * die niet onwaar kon worden. De afdruk hieronder zegt daarom NIET GEMETEN en
 * geen PASS, en de toets geeft de klassen wél mee.
 */
export function dekkingGemeten(uitslag) {
  return uitslag.dekking_gemeten === true;
}

/* ───────────────────────────────── stand ───────────────────────────────── */

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const u = reconcilieer();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(u, null, 2));
  } else {
    console.log(`§11 · ${u.overgedragen} overgedragen gaten, ${u.herclassificeerd} van klasse `
      + `veranderd op een meting van deze sessie\n`);
    console.log('DE VIER EINDSTANDEN DIE §11 TOESTAAT');
    for (const [k, wat] of Object.entries(EINDSTANDEN_11)) console.log(`  ${k.padEnd(22)} ${wat}`);
    console.log('\nHERCLASSIFICEERD — met de stappen die DIT bestand kan meten');
    /* STAP 4 STAAT HIER NIET, en dat is geen weglating maar een grens. De
       sondesoorten CODE, CODE_STRIKT, TEKST en de rest horen bij
       `../verantwoording.mjs`, en die module importeert deze — de andere
       richting zou een kring maken. Stap 4 wordt daar dus uitgevoerd, voor alle
       303 regels tegelijk, en niet hier half nagebouwd. Een tweede
       implementatie naast een bestaande wordt de zwakste. */
    for (const r of u.rijen) {
      const s = stappen({ ...r, sonde_uitslag: undefined });
      const bewijs = s.acceptatiebewijs
        ? `${s.acceptatiebewijs}${s.acceptatiebewijs_bestaat ? '' : '  ← BESTAAT NIET'}`
        : 'de sonde zelf';
      console.log(`  ${r.gat}  →  ${r.klasse.padEnd(22)} ${(r.sonde?.pad ?? '').padEnd(46)}`
        + `${s.geintegreerd === false ? ' PAD BESTAAT NIET' : ''}`);
      console.log(`              req ${(s.requirement ?? []).join(', ')}`);
      console.log(`              bewijs ${bewijs}`);
    }
    console.log('\n  Stap 4 ("werkt de functionaliteit?") wordt voor alle 303 regels tegelijk');
    console.log('  uitgevoerd in docs/strategisch-dossier/verantwoording.mjs, waar de sondesoorten');
    console.log('  staan. Hier nabouwen zou een tweede meting naast een bestaande zetten.');
    console.log(`\n  ${u.sonde_erbij} gaten droegen geen sonde en hebben er nu een:`);
    for (const g of Object.keys(SONDE_ERBIJ)) console.log(`   · ${g}`);
    console.log(`\nDE EXTERNE BLOKKADES, HERCONTROLEERD (§11 laatste regel, §6, §19)`);
    console.log(`  ${u.extern_hercontroleerd} van de 22 die §11 bij naam noemt, plus `
      + `${u.extern_na_herclassificatie} die daarna zijn bijgekomen = ${u.extern_totaal}`);
    for (const [k, n] of Object.entries(u.per_blokkadesoort)) console.log(`  ${String(n).padStart(3)}  ${k}`);
    console.log('  per uitkomst:');
    for (const [k, n] of Object.entries(u.per_stand)) console.log(`   ${String(n).padStart(3)}  ${k}`);
    console.log('  per gradatie (afgeleid uit de statussen van requirements.mjs):');
    for (const [k, n] of Object.entries(u.per_gradatie)) console.log(`   ${String(n).padStart(3)}  ${k}`);
    if (u.gradatie_zonder_status.length) {
      console.log(`  GEEN STATUS DRAAGT: ${u.gradatie_zonder_status.join(', ')} — die gradatie is `
        + 'met de bestaande statuslijst niet uit te drukken');
    }
    console.log(u.productieconfiguratie
      ? `  stap 2 van §19 gelezen uit ${u.productieconfiguratie.bron} (gemeten `
        + `${u.productieconfiguratie.gemeten_op}, ${u.productieconfiguratie.diensten} diensten, `
        + `${u.productieconfiguratie.variabelen} variabelenamen, volledig gemeten: `
        + `${u.productieconfiguratie.volledig_gemeten})`
      : '  stap 2 van §19 is NIET GEMETEN: de productieconfiguratie is niet leesbaar');
    for (const r of u.extern.filter((x) => x.vervallen_grond)) {
      console.log(`  ${r.gat} draagt een VERVALLEN grond (${r.vervallen_grond.variabelen.join(', ')}, `
        + `gemeten ${r.vervallen_grond.gemeten_op})`);
    }
    for (const r of u.extern.filter((x) => x.opgeheven)) {
      console.log(`  ${r.gat} is OPGEHEVEN naar ${r.opgeheven.naar} (${r.opgeheven.gemeten_op})`);
    }
    for (const r of u.extern.filter((x) => x.tegenspraak_26)) {
      console.log(`  ${r.gat} draagt een gemeten TEGENSPRAAK met §26 — zie zijn post`);
    }
    for (const r of u.ingetrokken) {
      console.log(`  ${r.gat}: herclassificatie INGETROKKEN — was ${r.was}, valt terug op `
        + `${r.valt_terug_op} (${r.gemeten_op})`);
    }
    for (const r of u.extern.filter((x) => x.besluit_nu_genomen_in)) {
      console.log(`  ${r.gat} raakt een besluit dat DEEL A nu neemt (${r.besluit_nu_genomen_in}) — ONGEWIJZIGD gelaten`);
    }
    for (const naam of FOUTLIJSTEN) {
      const lijst = u[naam] ?? [];
      if (!lijst.length) continue;
      console.log(`\n${naam.replace(/_/g, ' ').toUpperCase()} (${lijst.length}):`);
      for (const x of lijst) console.log(`   ${x}`);
    }
    console.log(`\nEINDOORDEEL RECONCILIATIE = ${verouderd(u) ? 'VEROUDERD' : 'PASS'}`);
    /* TWEE UITSPRAKEN, want het zijn twee vragen — en de tweede mag geen PASS
       heten zonder de klassen. Die komen uit verantwoording.mjs, dat dit
       bestand importeert; hier terugvragen zou een kring maken. */
    console.log(`DEKKING VAN DE BLOKKADEPOSTEN = ${dekkingGemeten(u)
      ? ((u.zonder_blokkadepost.length + u.blokkadepost_zonder_blokkade.length) ? 'ONVOLLEDIG' : 'PASS')
      : 'NIET GEMETEN'}   (de klassen komen uit verantwoording.mjs; `
      + 'docs/strategisch-dossier/test/extern-blokkades.test.mjs geeft ze mee)');
  }
  if (verouderd(u)) process.exitCode = 1;
}
