#!/usr/bin/env node
/* ============================================================================
   DE VEERTIEN UITBREIDINGEN VAN §64 — GEMETEN, NIET BEWEERD
   ----------------------------------------------------------------------------
   Gebruik:
     node scripts/browsertest/veertien.mjs

   WAT HIER HET PROBLEEM WAS. De dekking van de veertien uitbreidingen die §64
   noemt stond als PROZA in het eindrapport en in het bewijsveld van ACC-04:
   "drie zijn gemeten in de demonstratie", "vier zijn gedekt door de
   ketentoetsen". Zulke tekst veroudert zonder dat iemand het merkt. Gemeten op
   5 december 2026: het bewijsveld noemde bronuitval nog als NIET gemeten,
   terwijl `browsertest/bronuitvalreis.mjs` al in commit 6bd9139d was geland.
   Een register dat zijn eigen dekking opschrijft, meet niets.

   ════════════════════ WAT DEZE MODULE WEL DOET ═══════════════════════════

   1 · ZIJ LEEST DE VEERTIEN UIT DE ORDER ZELF. `uitbreidingenUitDeOrder()`
       haalt de opsomming onder "## 64." uit
       docs/strategisch-dossier/01-opdracht-final-completion.md. Het AANTAL is
       daarmee geen getal in deze bron maar een meting: komt er een vijftiende
       bij, of verschuift een formulering, dan valt dat hier om en niet pas bij
       de oplevering. Daarom staat er in dit bestand nergens `14`.

   2 · ZIJ LEGT HET REGISTER DAARTEGEN AAN. Elke post in `REGISTER` moet een
       uitbreiding uit de order treffen, en elke uitbreiding uit de order moet
       een post hebben. Beide kanten, want een post die nergens op slaat is net
       zo erg als een uitbreiding zonder post.

   3 · ZIJ MEET HET MEETPUNT. Een post die zegt dat zij in
       `scripts/browsertest-paginareis.mjs` wordt gemeten, is pas geldig als
       dat bestand BESTAAT. Een pad dat na een verplaatsing niet meer bestaat,
       is een stille valse dekking — dat is de duurste vorm.

   4 · ZIJ JOINT OP DE TWAALF. De posten die door de twaalf paginareizen
       worden gelopen, noemen de ZOEKINTENTIE waarop zij meeliften, en die
       wordt tegen `browsertest/twaalf.mjs` gelegd. Zo is "de gebiedsrapportage
       zit in de twaalf" een meting en geen bewering.

   ════════════════════ WAT DEZE MODULE NIET DOET ══════════════════════════

   ZIJ DRAAIT GEEN REIS EN START NIETS. Dit is een dekkingsregister, geen
   harnas: het zegt WAAR een uitbreiding wordt gemeten en of die plek bestaat,
   niet of de meting vandaag groen was. Dat laatste staat in de verslagen van
   de reizen zelf, en een register dat beide zou doen, zou bij elke import een
   browser starten.

   ZIJ PINT GEEN AANTAL EN GEEN REGEL. Er staat hier geen `assert aantal ===`
   en geen regelnummer: dat zijn precies de pinnen die de reparatie tegenhouden
   die zij moesten bewaken. Wat zij wél eist, is dat elke kant van de join
   sluit.

   ════════════════════ DE DRIE SOORTEN, EN WAAROM DRIE ════════════════════

   §64 eindigt met twee regels die samen de maatstaf zijn: *"Test daadwerkelijk
   de volledige keten"* en *"Geen uitsluitend geïsoleerde frontendtests"*. Dat
   is geen eis om alles door een browser te duwen — het is een eis om de KETEN
   te meten. Daarom zijn er drie soorten, en draagt elke post de reden waarom
   zij in haar soort valt:

     BROWSERREIS           een echte browser loopt de weg, van pagina tot
                           uitkomst, met het profiel uit `profielen.mjs`.
     KETENMETING           de volledige keten is over HTTP gemeten, zonder
                           browser. Voor een weg die geen eigen scherm heeft
                           is dat niet minder maar MEER: er zit geen
                           frontendlaag tussen de meting en de keten.
     NIET_VAN_TOEPASSING   er is geen klantreis om te lopen, en dat is
                           GEMETEN en geen keuze. Een post van deze soort
                           draagt verplicht de meting die het vaststelt.

   Een vierde soort — "nog niet gemeten" — bestaat hier met opzet NIET. Zo'n
   soort zou een gat als een geldige stand laten lezen. Een uitbreiding zonder
   post is een GAT, en dan geeft dit register exitcode 1.
   ========================================================================== */
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { intentiesVanDeTwaalf } from './twaalf.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '..', '..');

/** De drie soorten dekking. Zie de kop voor waarom er geen vierde is. */
export const SOORT = Object.freeze({
  BROWSERREIS: 'BROWSERREIS',
  KETENMETING: 'KETENMETING',
  NIET_VAN_TOEPASSING: 'NIET_VAN_TOEPASSING',
});

/** Het pad van de order, als gegeven en niet als aanname. */
export const ORDERPAD = join(WORTEL, 'docs', 'strategisch-dossier', '01-opdracht-final-completion.md');

/**
 * De sleutel van een uitbreiding, uit haar tekst in de order.
 *
 * ÉÉN FUNCTIE VOOR BEIDE KANTEN van de join. Zou het register zijn sleutels
 * met de hand dragen en de order ze hier laten berekenen, dan zou een
 * verschoven leesteken als een gat lezen.
 */
export function sleutelVan(regel) {
  return String(regel)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * De uitbreidingen die §64 van de order noemt, in de volgorde van de order.
 *
 * LEEST DE PARAGRAAF EN NIET HET HELE DOCUMENT. De opsomming stopt bij de
 * volgende `## `-kop; een opsommingsteken uit §65 hoort hier niet bij. Een
 * paragraaf zonder opsomming geeft een lege lijst terug en geen uitzondering —
 * dan is er niets te dekken en zegt `meetDekking()` dat zelf.
 *
 * @param {{bestand?: string}} [opties]
 * @returns {Array<{tekst: string, sleutel: string}>}
 */
export function uitbreidingenUitDeOrder({ bestand = ORDERPAD } = {}) {
  const bron = readFileSync(bestand, 'utf8');
  const regels = bron.split(/\r?\n/);
  const start = regels.findIndex((r) => /^##\s+64\./.test(r));
  if (start === -1) return [];
  const uit = [];
  for (let i = start + 1; i < regels.length; i += 1) {
    if (/^##\s/.test(regels[i])) break;
    const m = /^-\s+(.+?)\.?\s*$/.exec(regels[i]);
    if (!m) continue;
    uit.push({ tekst: m[1].trim(), sleutel: sleutelVan(m[1]) });
  }
  return uit;
}

/* ============================================================================
   HET REGISTER
   ----------------------------------------------------------------------------
   Per post:
     soort      een van SOORT
     meetpunt   de bestanden die de meting dóen. Verplicht bij BROWSERREIS en
                KETENMETING; zij moeten bestaan.
     intentie   de zoekintentie waarop deze uitbreiding in de twaalf meeligt,
                of null. Wordt tegen browsertest/twaalf.mjs gelegd.
     profielen  drietallig per helft: true gemeten, false niet gemeten terwijl
                het kon, null NIET GEMETEN omdat de soort geen browser gebruikt.
     grond      waarom deze post in deze soort valt. Verplicht, altijd.
   ========================================================================== */
export const REGISTER = Object.freeze({
  'niveau-1-niveau-2': {
    soort: SOORT.BROWSERREIS,
    meetpunt: ['scripts/browsertest/dashboardreis.mjs', 'scripts/demonstratie.mjs'],
    intentie: null,
    profielen: { desktop: true, mobiel: true },
    grond:
      'het gatenregister droeg G-302df785: "browseracceptatie van de niveauovergangen: het '
      + 'beheerscherm bestaat en de niveauroutes zitten erachter, dus is het ontbreken van de reis '
      + 'een ontbrekende lokale implementatie". Die overgang wordt nu VANAF HET SCHERM gedaan, op '
      + 'beide helften: de reis opent het dossier van DÉZE rapportage (op `#dossier-telling` en '
      + 'niet op "de eerste in de lijst"), verzet naar UITGENODIGD_VOOR_GEGEVENS, probeert dan '
      + 'GEGEVENS_ONTVANGEN ZONDER gegeven en krijgt de weigering MET de voorwaarde uit de '
      + 'overgangstabel ("er is nog geen enkel gegeven aangeleverd"), legt één gegeven vast en '
      + 'haalt dezelfde overgang daarna wél. Die laatste stap is de tegenproef: een route die '
      + 'altijd weigert, weigert ook terecht. De demonstratie meet dezelfde overgang over HTTP '
      + 'voor meerdere klanttypen en blijft ernaast staan.',
  },
  'niveau-2-niveau-3': {
    soort: SOORT.KETENMETING,
    meetpunt: ['scripts/demonstratie.mjs'],
    intentie: null,
    profielen: { desktop: false, mobiel: false },
    grond:
      'DE STAP NAAR NIVEAU 3 IS NIET VAN DE BROWSER AFHANKELIJK maar van de GEGEVENS: de '
      + 'overgangstabel eist `hoogste_niveau >= VERDIEPING`, en dat vraagt een volledige set '
      + 'niveau-2-gegevens per klanttype. De demonstratie zet die sets synthetisch klaar en meet '
      + 'de overgang over HTTP voor meerdere klanttypen, inclusief het geval waarin de poort '
      + 'WEIGERT omdat kwartierdata ontbreken. `profielen` staat hier daarom op false en niet op '
      + 'null: het is GEMETEN niet in een browser gedaan, en dat is iets anders dan niet gemeten. '
      + 'Het scherm waarmee het kan — de verzetknop in het beheerscherm — is in de dashboardreis '
      + 'aantoonbaar werkend; wat de browserreis hier mist is de gegevensopbouw en niet de knop.',
  },
  'businesscase-offertevoorbereiding': {
    soort: SOORT.KETENMETING,
    meetpunt: ['scripts/demonstratie.mjs'],
    intentie: null,
    profielen: { desktop: false, mobiel: false },
    grond:
      'zelfde grond als niveau 2 naar 3: de overgang hangt op een VASTGELEGDE businesscase '
      + '(`voorwaarde: (d) => d.businesscase ? null : …`) en die wordt gebouwd uit de '
      + 'niveau-2-gegevens. De demonstratie loopt de keten tot en met de offerte-overdracht voor '
      + 'meerdere klanttypen; een klik erbovenop zou een frontendlaag toevoegen en geen schakel.',
  },
  gebiedsrapportage: {
    soort: SOORT.BROWSERREIS,
    meetpunt: ['scripts/browsertest-twaalf.mjs', 'scripts/browsertest-paginareis.mjs'],
    intentie: 'gebiedsrapportage',
    profielen: { desktop: true, mobiel: true },
    grond:
      'twee van de twaalf reizen staan op deze zoekintentie — een gemeentepagina en een '
      + 'regiopagina — en lopen de gebiedsroute van het formulier: gemeente invullen, bevestigen, '
      + 'rapportage, en de lead die erbij hoort. Beide helften, want de twaalf draaien per reis '
      + 'desktop en mobiel.',
  },
  bedrijventerreinrapportage: {
    soort: SOORT.BROWSERREIS,
    meetpunt: ['scripts/browsertest-twaalf.mjs', 'scripts/browsertest-paginareis.mjs'],
    intentie: 'bedrijventerreinrapportage',
    profielen: { desktop: true, mobiel: true },
    grond:
      'deze reis was tot 5 december 2026 niet te lopen, om precies één reden: het aanvraagformulier '
      + 'kende geen veld om een terrein aan te duiden, en `valideer()` liet een meegestuurde '
      + 'terreinnaam stil vallen. Het veld bestaat nu (`#bedrijventerrein`, zichtbaar bij precies '
      + 'één vastgoedtype) en de reis meet het EINDE van de keten: de terreinnaam in de lead en het '
      + 'eigen signaal `bedrijventerrein_benoemd`. Gemeten 5 december 2026 op /sectoren/'
      + 'bedrijventerreinen, 21/21 op desktop 1440 en 21/21 op het mobiele profiel.',
  },
  netcongestieanalyse: {
    soort: SOORT.BROWSERREIS,
    meetpunt: ['scripts/browsertest-twaalf.mjs', 'scripts/browsertest-paginareis.mjs'],
    intentie: 'netcongestieanalyse',
    profielen: { desktop: true, mobiel: true },
    grond: 'een van de twaalf reizen staat op deze zoekintentie en loopt haar op beide helften.',
  },
  portefeuillerapportage: {
    soort: SOORT.BROWSERREIS,
    meetpunt: ['scripts/browsertest-twaalf.mjs', 'scripts/browsertest-paginareis.mjs'],
    /* DE ORDER EN DE CLASSIFICATIE NOEMEN HET ANDERS, en dat hoort hier te
       staan in plaats van te worden gelijkgetrokken: de order zegt
       "portefeuillerapportage", `data/seo/paginaclassificatie.json` zegt
       `portefeuillescan`. Het is dezelfde weg; de naam wordt hier
       OVERGEBRUGD en niet in een van de twee bestanden omgeschreven. */
    intentie: 'portefeuillescan',
    profielen: { desktop: true, mobiel: true },
    grond:
      'de reis vanaf /toepassingen/meerdere-locaties staat op de zoekintentie `portefeuillescan` — '
      + 'de naam die de paginaclassificatie eraan geeft — en loopt haar op beide helften.',
  },
  'authority-product': {
    soort: SOORT.NIET_VAN_TOEPASSING,
    meetpunt: ['scripts/authority/producten/licentiepoort.mjs', 'scripts/authority/producten/render.mjs'],
    intentie: null,
    profielen: { desktop: null, mobiel: null },
    grond:
      'EEN AUTHORITY-PRODUCT IS GEEN KLANTREIS, en dat is gemeten en niet gekozen. De licentiepoort '
      + 'van die producten kent precies twee uitgiftestanden — INTERN en GESLOTEN — en geen enkele '
      + 'publieke stand; openbaar maken vraagt per bron eerst een licentiebesluit. De bestanden '
      + 'gaan naar uitvoer/authority/producten, en railpack.json sluit `uitvoer` en `uitvoer/**` '
      + 'uit van het gepubliceerde artefact. Er is dus geen bezoeker die er langs kan komen en dus '
      + 'geen reis om te lopen. Zie `authorityIsGeenKlantreis()` hieronder: die meting draait in de '
      + 'poort mee, zodat een publieke uitgiftestand deze post omzet in een gat.',
  },
  dashboard: {
    soort: SOORT.BROWSERREIS,
    meetpunt: [
      'scripts/browsertest/dashboardreis.mjs',
      'api/test/beheer-dashboard-ontsluiting.test.mjs',
    ],
    intentie: null,
    profielen: { desktop: true, mobiel: true },
    grond:
      'het gatenregister droeg hiervoor G-8585b073: "er is geen browserreis voor het Dashboard '
      + 'terwijl §64 die op desktop én mobiel eist", met een sonde op /beheer/ in '
      + 'browsertest-twaalf.mjs. Die sonde had gelijk, en de verleiding was om het dashboard als '
      + 'KETENMETING te classificeren omdat het een beheerscherm achter een sleutel is. Dat zou '
      + 'een acceptatiecriterium bijstellen zodat een bestaande meting erin past. De reis bestaat '
      + 'nu: zij probeert eerst een VERKEERDE sleutel (een beheerscherm dat dan opengaat is het '
      + 'ergste wat hier kan gebeuren, en dat is alleen te zien door het te proberen), opent hem '
      + 'daarna met de juiste, doet een ECHTE gebiedsaanvraag buiten de browser om, en eist dat de '
      + 'rapportagetelling op het scherm MEEBEWEEGT — anders meet de reis de lege staat. Gemeten 5 '
      + 'december 2026: beide helften PASS, telling 0→1 en 1→2, 14 van de 14 panelen met inhoud.',
  },
  gegevensupload: {
    soort: SOORT.BROWSERREIS,
    meetpunt: ['scripts/browsertest-paginareis.mjs', 'api/test/sec46-uploads.test.mjs'],
    intentie: null,
    profielen: { desktop: true, mobiel: true },
    grond:
      'de route bestond (POST /r/:id/upload, §46) en het publieke statusantwoord noemde haar zelf in '
      + 'het veld `documenten`, maar geen enkele pagina bediende haar: op het statusscherm stond '
      + '"Een jaarnota aanleveren" als tekst in een lijstje. Het aanleverblok bestaat nu en staat '
      + 'naast BEIDE uitkomsten — ook bij ONVOLDOENDE_DATA, want dat is het geval waarvoor '
      + 'aanleveren bedoeld is. De reis zet met DOM.setFileInputFiles een echt bestand in een echt '
      + 'bestandsveld en keurt de lijst die de route daarna TERUGGEEFT; een bevestiging die de '
      + 'pagina zelf opschrijft zou de keten niet raken. Gemeten 5 december 2026 op beide helften.',
  },
  'verlopen-rapportagelink': {
    soort: SOORT.KETENMETING,
    meetpunt: ['api/test/rapportketen.test.mjs', 'api/test/publieke-vervolgflow.test.mjs'],
    intentie: null,
    profielen: { desktop: null, mobiel: null },
    grond:
      'een verlopen link is per definitie niet in een browsersessie te bereiken zonder de klok te '
      + 'verzetten; de keten meet haar waar zij valt — een opgerekte vervaltijd geeft geen PDF, en '
      + 'de vervolgroute weigert zonder handtekening en bij een geknoeide handtekening met hetzelfde '
      + 'antwoord als een onbekend id. Dat laatste is de eigenlijke eis: het antwoord mag niet '
      + 'verraden of het rapport bestaat.',
  },
  bronuitval: {
    soort: SOORT.BROWSERREIS,
    meetpunt: ['scripts/browsertest/bronuitvalreis.mjs'],
    intentie: null,
    profielen: { desktop: true, mobiel: true },
    grond:
      'een eigen reis met twee ronden: bron UIT via een tijdslimiet van 1 ms, en bron AAN ernaast '
      + 'als tegenproef. Wat zij meet is niet "er komt een melding" maar de OMKERING — een storing '
      + 'die als uitspraak over het adres van de bezoeker wordt gebracht. Beide helften, met het '
      + 'profiel uit profielen.mjs.',
  },
  'ongeldige-adresselectie': {
    soort: SOORT.KETENMETING,
    meetpunt: ['api/test/adresketen-weigering.test.mjs'],
    intentie: null,
    profielen: { desktop: null, mobiel: null },
    grond:
      'de zeven gevallen van §10 dragen zeven codes en worden alle zeven over de route gemeten, '
      + 'inclusief de twee die een browser niet kan aanbieden: bevestigen ZONDER vraag, en een '
      + 'vbo-id uit een heel andere vraag. Een browser kan alleen kiezen uit wat de pagina hem '
      + 'voorzet; juist de ongeldige keuze zit daar niet tussen.',
  },
  'onvolledige-klantgegevens': {
    soort: SOORT.KETENMETING,
    meetpunt: ['api/test/rapportketen.test.mjs'],
    intentie: null,
    profielen: { desktop: null, mobiel: null },
    grond:
      'de aanvraagroute weigert met 422 en het VELD erbij: geen geldig e-mailadres, geen locatie, '
      + 'een onbekende rol. Het formulier houdt die gevallen al bij de knop tegen, en dat is precies '
      + 'waarom de meting op de route hoort: §64 verbiedt een uitsluitend geïsoleerde frontendtest, '
      + 'en een browser die niet kan versturen meet de keten niet.',
  },
});

/* ============================================================================
   DE MEETFUNCTIE ACHTER 'EEN AUTHORITY-PRODUCT IS GEEN KLANTREIS'
   ----------------------------------------------------------------------------
   Dit is het verschil tussen een classificatie en een meting. 'Niet van
   toepassing' mag hier alleen staan zolang het WAAR is, en dat is te meten:
   zodra de licentiepoort een publieke uitgiftestand krijgt, of zodra de
   producten buiten `uitvoer/` worden geschreven, of zodra het gepubliceerde
   artefact `uitvoer` niet meer uitsluit, IS er een klantreis en hoort deze post
   een gat te zijn.

   DRIETALLIG. `null` betekent NIET GEMETEN — het bestand was niet te lezen —
   en dat is iets anders dan `false`.
   ========================================================================== */
export function authorityIsGeenKlantreis({ wortel = WORTEL } = {}) {
  const lees = (pad) => {
    try { return readFileSync(join(wortel, pad), 'utf8'); } catch { return null; }
  };
  const poort = lees('scripts/authority/producten/licentiepoort.mjs');
  const render = lees('scripts/authority/producten/render.mjs');
  const railpack = lees('railpack.json');
  if (poort === null || render === null || railpack === null) {
    return { ok: null, waarom: 'een van de drie bronnen was niet te lezen', metingen: {} };
  }

  /* DE UITGIFTESTANDEN ZELF WORDEN HIER NIET GEMETEN. Dat vraagt een
     dynamische import — zie `uitgiftestanden()` hieronder — want een grep op
     deze bron zou de toelichting boven de enum meelezen, en daar staat het
     woord 'publiek' met zoveel woorden in. Een poort die zijn eigen
     beschrijving leest, meet niets. */
  const metingen = {};

  const uitvoermap = /join\(\s*WORTEL\s*,\s*'uitvoer'/.test(render);
  metingen.producten_in_uitvoer = uitvoermap;

  let uitgesloten = null;
  try {
    const j = JSON.parse(railpack);
    const lijst = Array.isArray(j.exclude) ? j.exclude : [];
    uitgesloten = lijst.includes('uitvoer') && lijst.includes('uitvoer/**');
  } catch { uitgesloten = null; }
  metingen.uitvoer_uitgesloten_van_artefact = uitgesloten;

  if (uitgesloten === null) {
    return { ok: null, waarom: 'railpack.json was geen leesbare JSON', metingen };
  }
  const ok = uitvoermap === true && uitgesloten === true;
  return {
    ok,
    waarom: ok
      ? 'de producten gaan naar uitvoer/ en uitvoer/ staat niet in het gepubliceerde artefact'
      : 'er is een weg waarlangs een Authority-product een bezoeker kan bereiken',
    metingen,
  };
}

/**
 * Meet de uitgiftestanden van de licentiepoort door de module te IMPORTEREN.
 *
 * APART EN ASYNCHROON, omdat een dynamische import dat is. Het alternatief —
 * grep op de bron — zou de toelichting boven de enum meelezen, en daar staat
 * het woord 'publiek' met zoveel woorden in.
 *
 * @returns {Promise<{ok: boolean|null, standen: string[]|null, publiek: string[]|null}>}
 */
export async function uitgiftestanden({ wortel = WORTEL } = {}) {
  try {
    const mod = await import(join(wortel, 'scripts', 'authority', 'producten', 'licentiepoort.mjs'));
    const standen = Object.keys(mod.UITGIFTE || {});
    if (!standen.length) return { ok: null, standen: null, publiek: null };
    /* EEN PUBLIEKE STAND IS ER EEN DIE OPENBAAR MAAKT. De namen van de enum
       zijn het contract; een nieuwe stand die openbaar maakt, zal zo heten. */
    const publiek = standen.filter((s) => /PUBLIEK|OPENBAAR|UITGEGEVEN/i.test(s));
    return { ok: publiek.length === 0, standen, publiek };
  } catch {
    return { ok: null, standen: null, publiek: null };
  }
}

/* ============================================================================
   DE JOIN
   ========================================================================== */
/**
 * Legt de order, het register en de werkelijkheid op schijf tegen elkaar.
 *
 * @param {{wortel?: string, bestand?: string, bestaat?: (p: string) => boolean}} [opties]
 */
export function meetDekking({ wortel = WORTEL, bestand = ORDERPAD, bestaat = null } = {}) {
  const erIs = bestaat || ((pad) => existsSync(join(wortel, pad)));
  const uitbreidingen = uitbreidingenUitDeOrder({ bestand });
  const intenties = intentiesVanDeTwaalf();

  const posten = [];
  const gaten = [];
  for (const u of uitbreidingen) {
    const post = Object.prototype.hasOwnProperty.call(REGISTER, u.sleutel)
      ? REGISTER[u.sleutel]
      : null;
    if (!post) {
      gaten.push({ sleutel: u.sleutel, tekst: u.tekst, waarom: 'geen post in het register' });
      continue;
    }
    const gebreken = [];
    if (!post.grond || String(post.grond).trim() === '') gebreken.push('geen grond');
    if (!Object.values(SOORT).includes(post.soort)) gebreken.push(`onbekende soort '${post.soort}'`);
    const meetpunten = (post.meetpunt || []).map((p) => ({ pad: p, bestaat: erIs(p) }));
    if (!meetpunten.length) gebreken.push('geen meetpunt');
    const weg = meetpunten.filter((m) => !m.bestaat).map((m) => m.pad);
    if (weg.length) gebreken.push(`meetpunt bestaat niet: ${weg.join(', ')}`);
    if (post.intentie && !intenties.has(post.intentie)) {
      gebreken.push(`de zoekintentie '${post.intentie}' zit niet in de twaalf`);
    }
    if (post.soort === SOORT.BROWSERREIS
      && post.profielen?.desktop !== true && post.profielen?.mobiel !== true) {
      gebreken.push('een browserreis zonder enige gemeten helft');
    }
    posten.push({ sleutel: u.sleutel, tekst: u.tekst, ...post, meetpunten, gebreken });
    if (gebreken.length) {
      gaten.push({ sleutel: u.sleutel, tekst: u.tekst, waarom: gebreken.join('; ') });
    }
  }

  /* DE ANDERE KANT VAN DE JOIN. Een post die geen uitbreiding uit de order
     treft, is geen extra dekking maar een verdwaalde regel: hij suggereert dat
     er iets wordt bewaakt wat de order niet vraagt. */
  const uitOrder = new Set(uitbreidingen.map((u) => u.sleutel));
  const verdwaald = Object.keys(REGISTER).filter((k) => !uitOrder.has(k));

  const perSoort = {};
  for (const p of posten) perSoort[p.soort] = (perSoort[p.soort] || 0) + 1;

  const authority = authorityIsGeenKlantreis({ wortel });

  return {
    uitbreidingen,
    posten,
    gaten,
    verdwaald,
    perSoort,
    authority,
    ok: gaten.length === 0 && verdwaald.length === 0 && authority.ok === true,
  };
}

export default meetDekking;

/* ============================================================================
   UITVOER — ALLEEN ALS DIT BESTAND ZELF WORDT GEDRAAID
   ----------------------------------------------------------------------------
   Zonder deze grendel draait het blok bij het IMPORTEREN, en dan sluit de
   `process.exit` hieronder de testrunner af vóór de eerste toets. Dat is
   precies de exit-0-val waar `bronuitvalreis.mjs` op naam staat: een poort die
   afsluit voordat zij meet, meldt succes.
   ========================================================================== */
if (import.meta.url === `file://${process.argv[1]}`) {
  const uitslag = meetDekking();
  const standen = await uitgiftestanden();
  const regel = (s) => process.stdout.write(`${s}\n`);

  regel('='.repeat(96));
  regel('DE VEERTIEN UITBREIDINGEN VAN §64 — DEKKINGSREGISTER');
  regel('='.repeat(96));
  regel('');
  regel(`order      ${ORDERPAD.replace(`${WORTEL}/`, '')}`);
  regel(`gevonden   ${uitslag.uitbreidingen.length} uitbreidingen in §64`);
  regel('');

  for (const p of uitslag.posten) {
    const helften = p.soort === SOORT.BROWSERREIS
      ? `  [desktop ${p.profielen.desktop} · mobiel ${p.profielen.mobiel}]`
      : '';
    regel(`${p.gebreken.length ? '✗' : '✓'} ${p.tekst}`);
    regel(`    ${p.soort}${helften}`);
    for (const m of p.meetpunten) regel(`    ${m.bestaat ? '·' : '!'} ${m.pad}`);
    if (p.gebreken.length) regel(`    GEBREK: ${p.gebreken.join('; ')}`);
  }
  regel('');
  regel('PER SOORT');
  for (const [k, v] of Object.entries(uitslag.perSoort).sort()) regel(`  ${k.padEnd(22)} ${v}`);
  regel('');
  regel('DE MEETREGEL ONDER NIET_VAN_TOEPASSING');
  regel(`  uitgiftestanden van de licentiepoort   ${standen.standen ? standen.standen.join(', ') : 'NIET GEMETEN'}`);
  regel(`  waarvan publiek                        ${standen.publiek === null ? 'NIET GEMETEN' : (standen.publiek.length || 'geen')}`);
  for (const [k, v] of Object.entries(uitslag.authority.metingen)) {
    if (v === null || typeof v === 'boolean') regel(`  ${k.padEnd(38)} ${v === null ? 'NIET GEMETEN' : v}`);
  }
  regel(`  ${uitslag.authority.waarom}`);
  regel('');

  if (uitslag.verdwaald.length) {
    regel(`VERDWAALDE POSTEN: ${uitslag.verdwaald.join(', ')}`);
    regel('');
  }
  if (uitslag.gaten.length) {
    regel('GATEN:');
    for (const g of uitslag.gaten) regel(`  ${g.sleutel} — ${g.waarom}`);
    regel('');
  }

  /* HET EINDOORDEEL NEEMT DE IMPORTMETING MEE. `authorityIsGeenKlantreis()`
     kan de enum niet lezen zonder dynamische import; die hoort dus hier in het
     oordeel en niet stil buiten. */
  const oordeel = uitslag.ok && standen.ok === true
    ? 'DEKKING VOLLEDIG'
    : 'DEKKING NIET VOLLEDIG';
  regel(`EINDOORDEEL VEERTIEN = ${oordeel}`);
  process.exit(oordeel === 'DEKKING VOLLEDIG' ? 0 : 1);
}
