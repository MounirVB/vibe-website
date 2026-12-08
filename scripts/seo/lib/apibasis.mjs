/* ============================================================================
   API-BASIS — de ENE configuratie van de publieke API, en haar keuring
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAAT. GEMETEN DEFECT, 3 december 2026.

   `aanvraag/aanvraag.js` bepaalde zijn eigen API-adres met een TERUGVAL OP DE
   LEGE TEKENREEKS. Een lege terugval is geen configuratie: zij kiest stil de
   origin van de pagina zelf, en dat is volgens ADR-001 de STATISCHE host. Daar
   staat geen API — `railpack.json` sluit `api` en `api/**` uit de bouwcontext
   uit, en de publieke set van `scripts/publiek-artefact.mjs` bevat nul
   bestanden onder `api/`. Read-only nagemeten op productie gaf
   `/api/public/site/adres` een 404 met `text/html`.

   Het gevolg was erger dan een storing. De voorkant las elk niet-JSON-antwoord
   als "geen treffer" en vertelde de bezoeker daarop dat zijn adres niet
   bestaat. Een technische inrichtingsfout werd dus als een fout van de
   bezoeker gepresenteerd.

   DRIE DINGEN DIE HIER MET OPZET ZO ZIJN:

   1. ER IS GEEN STILLE TERUGVAL MEER. `''`, `null`, `undefined` en witruimte
      zijn hier geen WAARDE maar een ONTBREKENDE waarde, en dat is een harde
      fout. Wie de API achter dezelfde origin zet (variant 1 van de
      reverse proxy), zegt dat met zoveel woorden: `'zelfde-origin'`. Een
      keuze die je moet uitspreken, kan niemand per ongeluk maken.

   2. DE TABEL STAAT IN DE PAGINA, NIET HIER. Eén declaratief blok in
      `aanvraag/index.html` (`<script type="application/json">`) draagt de
      afbeelding van hostnaam naar API-basis. Dat blok reist mee in het
      UITGELEVERDE artefact, en precies die bytes leest zowel de browser als
      de releasepoort. Zou de tabel hier staan, dan moest zij naar de pagina
      worden gekopieerd en konden de twee uiteenlopen.

   3. DE PAGINA DRAAGT EEN TWEEDE EXEMPLAAR VAN DEZE KEURING, en dat is geen
      vergissing maar een gevolg: de site is statisch en heeft geen bouwstap,
      dus de browser kan deze module niet importeren — `scripts/` is intern en
      staat niet in het artefact. Twee exemplaren lopen uiteen, tenzij iemand
      ze tegen elkaar meet. Dat doet `scripts/release/apipoort.mjs`: die roept
      de keuring van de PAGINA in een echte browser aan op dezelfde
      gevallenlijst (`KEURGEVALLEN` hieronder) en eist hetzelfde oordeel.

   EEN PUBLIEKE API-BASIS-URL IS CONFIGURATIE EN GEEN GEHEIM. Hij mag in de
   paginabron staan; de geheimenscan hoort er niet op af te gaan en dit
   bestand draagt dus ook geen sleutelachtig patroon.
   ========================================================================== */
import { HOST, HOST_APEX } from './paden.mjs';

/** De ENE naam van de configuratie. Staat ook in `aanvraag/index.html`. */
export const CONFIGURATIE_ID = 'vibe-api-configuratie';

/** Het pad dat de pagina achter de basis zet. Eén plek, ook voor de poort. */
export const API_PAD = '/api/public/site';

/**
 * De EXPLICIETE keuze voor variant 1: de API komt via een reverse proxy op
 * dezelfde origin als de pagina uit. Dit is de enige variant zonder CORS.
 */
export const ZELFDE_ORIGIN = 'zelfde-origin';

/** De soorten uitkomst van een keuring. Vijf, en geen van de vijf is 'leeg'. */
export const SOORT = Object.freeze({
  ZELFDE_ORIGIN: 'zelfde-origin',
  ABSOLUTE_ORIGIN: 'absolute-origin',
  ONTBREEKT: 'ontbreekt',
  ONGELDIG: 'ongeldig',
  ONBEKENDE_HOST: 'onbekende-host',
});

/**
 * De hostnamen die een geldige waarde MOETEN hebben voordat er mag worden
 * uitgerold. Afgeleid van de canonieke host in `paden.mjs` en niet nog eens
 * opgeschreven: één plek waar staat waar deze site woont.
 *
 * De apex staat er NIET bij. Gemeten (V8 in docs/RELEASE-VOORWAARDEN.md): de
 * apex leidt met een 301 door naar www, dus de aanvraagpagina wordt nooit van
 * de apex geserveerd en een API-basis voor die host zou een dode regel zijn.
 */
export const VEREISTE_HOSTS = Object.freeze([new URL(HOST).hostname]);

/** De apex, puur om hem in een toelichting bij de hand te hebben. */
export const APEX_HOST = new URL(HOST_APEX).hostname;

const LOOPBACK = Object.freeze(['localhost', '127.0.0.1', '::1', '[::1]']);

/** Is dit een loopbackhost? Alleen daar mag `http:` nog. */
export function isLoopback(hostnaam) {
  if (typeof hostnaam !== 'string') return false;
  const h = hostnaam.toLowerCase();
  return LOOPBACK.includes(h) || /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h);
}

/**
 * Keurt EEN waarde uit de configuratietabel.
 *
 * @param {unknown} waarde
 * @returns {{geldig: boolean, soort: string, reden: string, origin: string|null}}
 *
 * Het onderscheid tussen ONTBREEKT en ONGELDIG is met opzet gemaakt en wordt
 * afzonderlijk getoetst. Een ontbrekende waarde is een inrichting die nog moet
 * gebeuren; een ongeldige waarde is een typefout die al gemaakt is. Die twee
 * vragen een ander antwoord van de poort en een andere tekst voor de bezoeker.
 */
export function keurApiBasis(waarde) {
  if (waarde === undefined || waarde === null) {
    return mis(SOORT.ONTBREEKT, 'er is geen waarde ingevuld');
  }
  if (typeof waarde !== 'string') {
    return mis(SOORT.ONGELDIG, `de waarde is geen tekst maar ${typeof waarde}`);
  }
  const t = waarde.trim();
  if (t === '') {
    /* DE LEGE TEKENREEKS IS HET OORSPRONKELIJKE DEFECT. Zij leest als een
       waarde en betekent "de origin van de pagina". Daarom: ontbreekt. */
    return mis(SOORT.ONTBREEKT, 'de waarde is leeg; een lege waarde is geen keuze voor dezelfde origin');
  }
  if (t === ZELFDE_ORIGIN) {
    return { geldig: true, soort: SOORT.ZELFDE_ORIGIN, reden: 'de API komt op dezelfde origin uit (variant 1, zonder CORS)', origin: null };
  }

  let u;
  try {
    u = new URL(t);
  } catch {
    return mis(SOORT.ONGELDIG, 'dit is geen absolute URL en niet de tekst zelfde-origin');
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    return mis(SOORT.ONGELDIG, `het schema ${u.protocol} is geen http of https`);
  }
  if (!u.hostname) return mis(SOORT.ONGELDIG, 'de URL draagt geen hostnaam');
  if (u.username || u.password) {
    return mis(SOORT.ONGELDIG, 'een API-basis draagt geen inloggegevens');
  }
  if (u.search || u.hash) {
    return mis(SOORT.ONGELDIG, 'een API-basis draagt geen zoekreeks en geen anker');
  }
  if (u.pathname !== '/' && u.pathname !== '') {
    /* Het pad komt uit de pagina (API_PAD). Stond het ook in de configuratie,
       dan zou het er twee keer staan en één keer verkeerd. */
    return mis(SOORT.ONGELDIG, `een API-basis is een ORIGIN zonder pad; ${u.pathname} hoort hier niet (het pad ${API_PAD} zet de pagina er zelf achter)`);
  }
  if (u.protocol === 'http:' && !isLoopback(u.hostname)) {
    /* Een https-pagina mag geen http-verzoek doen; de browser blokkeert dat
       als gemengde inhoud, en dan ziet de bezoeker een storing zonder reden. */
    return mis(SOORT.ONGELDIG, 'http mag alleen naar een loopbackhost; een https-pagina kan geen http-API bereiken');
  }
  return { geldig: true, soort: SOORT.ABSOLUTE_ORIGIN, reden: 'een eigen API-origin (variant 2, met CORS op de API)', origin: u.origin };
}

function mis(soort, reden) {
  return { geldig: false, soort, reden, origin: null };
}

/**
 * Zoekt de API-basis voor EEN hostnaam in de tabel en keurt hem.
 *
 * `hasOwnProperty` en niet `tabel[host]`: een host die `constructor` of
 * `__proto__` heet zou anders een functie respectievelijk het prototype
 * opleveren, en `keurApiBasis` zou daar 'ongeldig' van maken in plaats van
 * 'deze host staat niet in de tabel'. Dat verschil is het verschil tussen
 * een typefout en een vergeten host.
 */
export function kiesApiBasis(hostnaam, tabel) {
  if (!tabel || typeof tabel !== 'object') {
    return { host: hostnaam, waarde: null, ...mis(SOORT.ONTBREEKT, 'er is geen configuratietabel') };
  }
  if (!Object.prototype.hasOwnProperty.call(tabel, hostnaam)) {
    return { host: hostnaam, waarde: null, ...mis(SOORT.ONBEKENDE_HOST, `de host ${hostnaam} staat niet in de configuratietabel`) };
  }
  const waarde = tabel[hostnaam];
  return { host: hostnaam, waarde, ...keurApiBasis(waarde) };
}

/**
 * Haalt de configuratietabel uit de HTML van de aanvraagpagina.
 *
 * Leest precies het blok dat de BROWSER ook leest: het `script`-element met
 * `type="application/json"` en `id="vibe-api-configuratie"`. Zo'n blok wordt
 * niet uitgevoerd, dus er kan geen logica in sluipen — het is data.
 */
export function leesConfiguratie(html) {
  if (typeof html !== 'string' || html === '') {
    return { aanwezig: false, tabel: null, ruw: null, reden: 'er is geen HTML meegegeven' };
  }
  const m = html.match(
    new RegExp(`<script[^>]*id=["']${CONFIGURATIE_ID}["'][^>]*>([\\s\\S]*?)</script>`, 'i')
  );
  if (!m) {
    return { aanwezig: false, tabel: null, ruw: null, reden: `het blok met id ${CONFIGURATIE_ID} staat niet in de pagina` };
  }
  const ruw = m[1].trim();
  let tabel;
  try {
    tabel = JSON.parse(ruw);
  } catch (e) {
    return { aanwezig: true, tabel: null, ruw, reden: `het configuratieblok is geen geldige JSON: ${e.message}` };
  }
  if (tabel === null || typeof tabel !== 'object' || Array.isArray(tabel)) {
    return { aanwezig: true, tabel: null, ruw, reden: 'het configuratieblok is geen object van hostnaam naar API-basis' };
  }
  /* TWEEMAAL DEZELFDE HOST: JSON.parse neemt stil de LAATSTE en de eerste
     verdwijnt zonder een woord. Dat is in deze repository eerder misgegaan —
     21 blokken droegen twee statussleutels, 20 keer gunstiger. Daarom wordt
     het RUWE blok geteld en tegen de ontlede tabel gelegd. */
  const dubbel = dubbeleSleutels(ruw);
  if (dubbel.length) {
    return {
      aanwezig: true, tabel: null, ruw,
      reden: `het configuratieblok draagt dezelfde host meer dan één keer (${dubbel.join(', ')}); JSON.parse neemt stil de laatste`,
    };
  }
  return { aanwezig: true, tabel, ruw, reden: null };
}

/**
 * Welke sleutels meer dan één keer in een JSON-object op het hoogste niveau
 * staan. Telt alleen op diepte 1; de tabel is plat, dus dieper hoeft niet.
 */
export function dubbeleSleutels(ruw) {
  const gezien = new Map();
  let diepte = 0;
  let inTekst = false;
  let ontsnapt = false;
  let huidig = '';
  let sleutelKlaar = null;
  for (let i = 0; i < ruw.length; i += 1) {
    const c = ruw[i];
    if (inTekst) {
      if (ontsnapt) { huidig += c; ontsnapt = false; continue; }
      if (c === '\\') { ontsnapt = true; continue; }
      if (c === '"') { inTekst = false; sleutelKlaar = huidig; huidig = ''; continue; }
      huidig += c;
      continue;
    }
    if (c === '"') { inTekst = true; huidig = ''; continue; }
    if (c === '{' || c === '[') { diepte += 1; sleutelKlaar = null; continue; }
    if (c === '}' || c === ']') { diepte -= 1; sleutelKlaar = null; continue; }
    if (c === ':' && diepte === 1 && sleutelKlaar !== null) {
      gezien.set(sleutelKlaar, (gezien.get(sleutelKlaar) || 0) + 1);
      sleutelKlaar = null;
      continue;
    }
    if (c === ',') sleutelKlaar = null;
  }
  return [...gezien.entries()].filter(([, n]) => n > 1).map(([k]) => k);
}

/** Rendert een configuratieblok. Gebruikt door de poort om varianten te bouwen. */
export function configuratieblok(tabel) {
  return `<script id="${CONFIGURATIE_ID}" type="application/json">\n${JSON.stringify(tabel, null, 2)}\n</script>`;
}

/**
 * Vervangt het configuratieblok in een pagina door een ander.
 *
 * Alleen voor de poort en de toetsen: daarmee zijn de vier gevallen
 * (goed, ontbrekend, ongeldig, onbereikbaar) op het ECHTE artefact te meten
 * zonder dat de repository wordt aangeraakt.
 */
export function vervangConfiguratie(html, tabel) {
  const patroon = new RegExp(`<script[^>]*id=["']${CONFIGURATIE_ID}["'][^>]*>[\\s\\S]*?</script>`, 'i');
  if (!patroon.test(html)) return null;
  return html.replace(patroon, configuratieblok(tabel));
}

/** Verwijdert het configuratieblok. Het geval 'de pagina draagt geen configuratie'. */
export function zonderConfiguratie(html) {
  const patroon = new RegExp(`<script[^>]*id=["']${CONFIGURATIE_ID}["'][^>]*>[\\s\\S]*?</script>`, 'i');
  if (!patroon.test(html)) return null;
  return html.replace(patroon, '');
}

/**
 * DE GEVALLENLIJST waarop deze keuring en die van de PAGINA tegen elkaar
 * worden gemeten. Elke waarde is een waarde die een configuratietabel ECHT
 * kan dragen — JSON kent `null`, getallen, `false` en de lege tekenreeks, en
 * alle vier staan hier daarom met hun eigen verwachte soort.
 */
export const KEURGEVALLEN = Object.freeze([
  { waarde: undefined, soort: SOORT.ONTBREEKT },
  { waarde: null, soort: SOORT.ONTBREEKT },
  { waarde: '', soort: SOORT.ONTBREEKT },
  { waarde: '   ', soort: SOORT.ONTBREEKT },
  { waarde: false, soort: SOORT.ONGELDIG },
  { waarde: 0, soort: SOORT.ONGELDIG },
  { waarde: ZELFDE_ORIGIN, soort: SOORT.ZELFDE_ORIGIN },
  { waarde: 'https://api.voorbeeld.test', soort: SOORT.ABSOLUTE_ORIGIN },
  { waarde: 'https://api.voorbeeld.test/', soort: SOORT.ABSOLUTE_ORIGIN },
  { waarde: 'http://127.0.0.1:46011', soort: SOORT.ABSOLUTE_ORIGIN },
  { waarde: 'http://api.voorbeeld.test', soort: SOORT.ONGELDIG },
  { waarde: 'niet-een-url', soort: SOORT.ONGELDIG },
  { waarde: '//api.voorbeeld.test', soort: SOORT.ONGELDIG },
  { waarde: 'https://api.voorbeeld.test/api/public/site', soort: SOORT.ONGELDIG },
  { waarde: 'https://api.voorbeeld.test?x=1', soort: SOORT.ONGELDIG },
  { waarde: 'ftp://api.voorbeeld.test', soort: SOORT.ONGELDIG },
]);
