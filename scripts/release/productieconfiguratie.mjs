#!/usr/bin/env node
/* ============================================================================
   §23 ÉÉN CENTRALE GECONTROLEERDE PRODUCTIECONFIGURATIE, MET HAAR VALIDATIE
   ----------------------------------------------------------------------------
     node scripts/release/productieconfiguratie.mjs            de stand
     node scripts/release/productieconfiguratie.mjs --json     machineleesbaar
     node scripts/release/productieconfiguratie.mjs --invullen  wat er ontbreekt
     node scripts/release/productieconfiguratie.mjs --capaciteit  de §9-grenzen

   §23 vraagt één centrale gecontroleerde productieconfiguratie voor zeventien
   posten, en stelt daarbij vier eisen die hier alle vier toetsbaar zijn:

     1. "Gebruik bestaande configuratie waar mogelijk."
     2. "Valideer de configuratie vóór activering."
     3. "Ontbrekende waarden moeten exact worden benoemd."
     4. "Geen stille fallbacks naar testconfiguraties.
         Geen testprijzen, testklanten of testmailadressen in productie."

   DE VIERDE IS DE BELANGRIJKSTE EN DE ENIGE DIE ÉCHT IETS KAN TEGENHOUDEN. Een
   validatie die een testwaarde in een productieveld OVERNEEMT, is geen
   validatie; zij is een doorgeefluik met een vinkje. Daarom weigert
   `valideer()` een testwaarde in plaats van hem te melden, en daarom staat de
   detectie hieronder uitgeschreven met de gevallen waarop zij NIET mag vallen.

   ───────────────────────── WAT ER AL STAAT, GEMETEN ─────────────────────────
   De configuratie is niet leeg en dit register verzint niets. Op 5 december
   2026 is de bestaande infrastructuur read-only gemeten
   (`node scripts/release/infrastructuur.mjs`, momentopname in
   `data/infrastructuur/railway-productie.json`). Wat die meting opleverde en
   wat deze configuratie daarmee doet:

     · HET RAILWAY-PROJECT DRAAGT ZES DIENSTEN, niet nul. vibe-website
       (www.vibeenergy.nl), vibe-website-api, vibe-intel-api, vibe-intel-worker,
       een CRON-dienst vibe-intel-planner met schema `0 * * * *`, en een
       Postgres met een volume van 5 GB waarvan 372 MB in gebruik. Vijf ervan
       rollen uit dezelfde repository uit, van tak `main`.
     · DE PUBLIEKE API DRAAGT TWEE EIGEN VARIABELEN: APP_ORIGIN en
       RESEND_API_KEY. De acquisitiemotor leest er 27. Van de 25 andere is er
       geen enkele gezet.
     · EN DE ACQUISITIEMOTOR ZIT NIET IN DE UITGEROLDE COMMIT. `GET /health`
       geeft 200, `GET /api/public/site/kwalificatie` geeft 404, en de
       uitgerolde commit draagt onder `api/` vier bestanden. De aanvraagroute —
       de eerste commerciële prioriteit van §25 — bestaat in productie niet.

   Die laatste meting is de reden dat dit bestand bestaat in deze vorm: het
   probleem is niet dat er configuratie moet worden BEDACHT, maar dat precies
   moet worden benoemd wat er per post nog ontbreekt voordat de motor live mag.

   ──────────────────────── DE CAPACITEITEN ZIJN EEN BESLUIT ──────────────────
   §9: *"Kies zelfstandig conservatieve startcapaciteiten en schaalgrenzen.
   Maak deze configureerbaar. Voorkom onnodige vaste infrastructuurkosten."*
   Dat besluit staat in `CAPACITEIT`, per grens met de reden waarom die waarde,
   en elke grens is een omgevingsvariabele — geen enkele waarde staat vast in
   code zonder dat zij te verzetten is. De lezer is `grensUitOmgeving()` uit
   `api/rapport/omgeving.js`, die al bestond en al een boven- EN ondergrens
   draagt; er komt geen tweede lezer bij.
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

import { OPDRACHTEN, lijstUitParagraaf } from './lib/opdrachtlijsten.mjs';

const DIT_BESTAND = fileURLToPath(import.meta.url);
export const WORTEL = resolve(dirname(DIT_BESTAND), '..', '..');
export const PRIJSREGISTER = join(WORTEL, 'data', 'prijzen', 'prijsstaffels.json');
export const MOMENTOPNAME = join(WORTEL, 'data', 'infrastructuur', 'railway-productie.json');

/** De zeventien posten van §23, uit de opdracht zelf. */
export function postenUitOpdracht(pad = OPDRACHTEN.FA) {
  const l = lijstUitParagraaf(pad, 23);
  if (!l.ok) return { ok: false, waarom: l.waarom, namen: [] };
  return { ok: true, waarom: null, namen: l.namen };
}

/** De elf diensten van §9, uit de opdracht zelf. */
export function dienstenUitOpdracht(pad = OPDRACHTEN.FA) {
  const l = lijstUitParagraaf(pad, 9);
  if (!l.ok) return { ok: false, waarom: l.waarom, namen: [] };
  return { ok: true, waarom: null, namen: l.namen };
}

/* ============================================================================
   DE TESTWAARDEDETECTIE
   ----------------------------------------------------------------------------
   EEN VALSE BEVINDING IS HIER DUURDER DAN EEN GEMISTE. Een poort die rood
   wordt op een toevallige woordtreffer maakt elke andere uitslag
   onbetrouwbaar — en een configuratiepoort die een geldige productiewaarde
   weigert, wordt binnen een week met een vlag uitgezet.

   DAAROM MATCHT DEZE DETECTIE OP LABELS EN NIET OP SUBSTRINGS. Een hostnaam
   wordt op punten gesplitst en elk label wordt APART vergeleken. Dat is het
   verschil tussen `test.vibeenergy.nl` (geweigerd) en `attest.nl`,
   `latest.example-free.nl` of `protest.nl` (toegelaten). Een substringtoets op
   het woord "test" zou alle vier weigeren, en dat is precies de valse
   bevinding die hier niet mag ontstaan. Die vier gevallen staan als toets in
   `scripts/release/test/productieconfiguratie.test.mjs`.

   DRIETALLIG. `test: true` is geweigerd, `false` is goedgekeurd en `null`
   betekent NIET BEOORDEELD, met de reden erbij. Een soort waarvoor geen regel
   bestaat, krijgt `null` — nooit stil `false`.
   ========================================================================== */

/** Labels die in een hostnaam een niet-productieomgeving aanwijzen. */
export const VERBODEN_LABELS = Object.freeze([
  'test', 'tests', 'testing', 'staging', 'stage', 'acc', 'acceptatie', 'qa',
  'stub', 'dummy', 'mock', 'voorbeeld', 'example', 'sandbox', 'preview',
  'localhost', 'local', 'invalid',
]);

/* VOORVOEGSELS MET EEN STREEPJE. `test-vibe.nl` is net zo goed een
   testomgeving als `test.vibe.nl`. Alleen de drie onmiskenbare voorvoegsels
   staan hier: `dev-`, `acc-` en `qa-` zijn te kort en komen te vaak in echte
   namen voor om op een streepje te mogen afgaan. */
export const VERBODEN_VOORVOEGSELS = Object.freeze(['test-', 'staging-', 'acceptatie-', 'voorbeeld-']);

/** Lokale delen van een e-mailadres die een testontvanger aanwijzen. */
export const VERBODEN_LOKAAL_DEEL = Object.freeze([
  'test', 'testklant', 'testgebruiker', 'dummy', 'voorbeeld', 'example', 'qa', 'stub', 'mock',
]);

/** Waarden die een sleutel NIET is: een plaatshouder uit een voorbeeldbestand. */
export const PLAATSHOUDERS = Object.freeze([
  'changeme', 'change-me', 'wijzigmij', 'your-key', 'your_key', 'yourkey', 'api-key', 'apikey',
  'placeholder', 'plaatshouder', 'secret', 'geheim', 'password', 'wachtwoord', 'test', 'dummy',
  'voorbeeld', 'example', 'xxx', 'xxxx', 'todo', 'tbd', 'n/a',
]);

function hostLabels(waarde) {
  let host = String(waarde).trim();
  try {
    const u = new URL(host);
    host = u.hostname;
  } catch {
    /* geen URL: dan is de waarde zelf misschien al een host */
  }
  host = host.replace(/^\[|\]$/g, '').toLowerCase();
  return { host, labels: host.split('.').filter(Boolean) };
}

function hostIsTest(waarde) {
  const { host, labels } = hostLabels(waarde);
  if (!host) return { test: null, waarom: 'er is geen hostnaam uit de waarde te lezen' };
  if (host === '::1' || /^127\./.test(host) || host === '0.0.0.0') {
    return { test: true, waarom: `de host is een loopback- of wildcardadres (${host})` };
  }
  if (/^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host)) {
    return { test: true, waarom: `de host is een privaat IP-adres (${host})` };
  }
  for (const l of labels) {
    if (VERBODEN_LABELS.includes(l)) {
      return { test: true, waarom: `het hostlabel '${l}' wijst een niet-productieomgeving aan` };
    }
    for (const v of VERBODEN_VOORVOEGSELS) {
      if (l.startsWith(v)) {
        return { test: true, waarom: `het hostlabel '${l}' begint met '${v}' en wijst een niet-productieomgeving aan` };
      }
    }
  }
  return { test: false, waarom: null };
}

/**
 * Is deze waarde een testwaarde in een productieveld?
 *
 * DRUKT DE WAARDE NOOIT AF VOOR EEN SLEUTEL. De reden noemt wát er mis is, en
 * bij een sleutel uitsluitend de REGEL die overtreden wordt. Bij een host of
 * een e-maildomein staat het label in de reden, want zonder dat label is de
 * melding niet op te volgen — en een hostlabel is geen geheim.
 *
 * @param {string} soort  url · email · modus · sleutel · getal · pad · merk · vlag · cron
 * @param {string} waarde
 * @param {object} regel  de regel uit CONFIGURATIE (productiewaarde, minimaal, toegestaan)
 * @returns {{test: boolean|null, waarom: string|null}}
 */
export function testwaarde(soort, waarde, regel = {}) {
  const w = String(waarde ?? '').trim();
  if (!w) return { test: null, waarom: 'er is geen waarde om te beoordelen' };

  switch (soort) {
    case 'url': {
      let u;
      try { u = new URL(w); } catch {
        return { test: true, waarom: 'dit is geen absolute URL; een relatieve basis-URL valt in productie terug op de host van het moment' };
      }
      if (!/^https?:$/.test(u.protocol)) {
        return { test: true, waarom: `het schema '${u.protocol}' is geen http of https` };
      }
      if (u.protocol === 'http:' && !/^(localhost|127\.)/.test(u.hostname)) {
        return { test: true, waarom: 'een productie-URL zonder TLS stuurt leadgegevens onversleuteld' };
      }
      if (/\/__stub|\/stub\//.test(u.pathname)) {
        return { test: true, waarom: `het pad '${u.pathname}' is een stubroute` };
      }
      return hostIsTest(w);
    }
    case 'email': {
      const m = /^(?:.*<)?([^<>@\s]+)@([^<>@\s]+?)>?$/.exec(w);
      if (!m) return { test: null, waarom: 'hier is geen e-mailadres uit te lezen' };
      const [, lokaal, domein] = m;
      const l = lokaal.toLowerCase();
      if (VERBODEN_LOKAAL_DEEL.includes(l)) {
        return { test: true, waarom: `het lokale deel '${l}' is een testontvanger` };
      }
      for (const v of VERBODEN_LOKAAL_DEEL) {
        if (new RegExp(`^${v}[+._-]`).test(l)) {
          return { test: true, waarom: `het lokale deel begint met '${v}' en een scheidingsteken, en is een testontvanger` };
        }
      }
      return hostIsTest(domein);
    }
    case 'modus': {
      const doel = regel.productiewaarde;
      if (doel === undefined) return { test: null, waarom: 'deze regel legt geen productiewaarde vast' };
      /* NIET DE GETRIMDE WAARDE. `api/adapters/mail.js` vergelijkt letterlijk
         `process.env.MAIL_MODUS === 'live'` en trimt niet. `MAIL_MODUS='live '`
         met één spies erachter valt in productie dus terug op TEST, en een
         poort die hier wél trimt zou die configuratie goedkeuren. Dat is de
         stille terugval van §23 in zijn onzichtbaarste vorm. */
      const ruw = String(waarde);
      if (ruw === doel) return { test: false, waarom: null };
      if (ruw.trim() === doel) {
        return {
          test: true,
          waarom: `de waarde is '${doel}' met onzichtbare witruimte eromheen; de code vergelijkt `
            + `letterlijk op '${doel}' en valt hierop terug naar testmodus`,
        };
      }
      return { test: true, waarom: `de productiewaarde is '${doel}' en hier staat '${ruw}'` };
    }
    case 'vlag': {
      /* EEN VLAG DIE IN PRODUCTIE NIET MAG BESTAAN. RESEND_STUB=1 vangt elke
         e-mail af; LEAD_QA_HEADER merkt elke lead als proefverzoek. Dat zijn
         de "testklanten" en "testmailadressen" van §23 in hun echte vorm. */
      if (regel.mag_niet_bestaan) {
        return { test: true, waarom: `${regel.waarvoor ?? 'deze vlag'} hoort in productie niet gezet te zijn` };
      }
      return { test: false, waarom: null };
    }
    case 'sleutel': {
      const kaal = w.toLowerCase();
      if (PLAATSHOUDERS.includes(kaal)) {
        return { test: true, waarom: 'de waarde is een plaatshouder uit een voorbeeldbestand, geen sleutel' };
      }
      if (new Set(w).size <= 2) {
        return { test: true, waarom: 'de waarde bestaat uit ten hoogste twee verschillende tekens' };
      }
      const min = regel.minimaal ?? 0;
      if (min && w.length < min) {
        return { test: true, waarom: `de waarde is korter dan de ${min} tekens die de code zelf eist` };
      }
      return { test: false, waarom: null };
    }
    case 'pad': {
      const t = resolve(w);
      const tijdelijk = [resolve(tmpdir()), '/tmp', '/var/folders', '/private/var/folders'];
      if (tijdelijk.some((p) => t === p || t.startsWith(`${p}/`))) {
        return { test: true, waarom: 'het pad staat in een tijdelijke map; rapportages zouden daar bij een herstart verdwijnen' };
      }
      if (/(^|\/)(test|tests|wegwerp|tmp|proef)(\/|$)/.test(t)) {
        return { test: true, waarom: 'het pad draagt een map die een wegwerplocatie aanwijst' };
      }
      return { test: false, waarom: null };
    }
    case 'merk': {
      const toegestaan = regel.toegestaan ?? [];
      if (!toegestaan.length) return { test: null, waarom: 'deze regel legt geen toegestane merken vast' };
      if (toegestaan.includes(w)) return { test: false, waarom: null };
      return { test: true, waarom: `'${w}' staat niet in de toegestane merken ${toegestaan.join(', ')}` };
    }
    case 'getal': {
      const n = Number(w);
      if (!Number.isFinite(n) || n <= 0) {
        return { test: true, waarom: `'${w}' is geen leesbaar getal groter dan nul; de code valt dan stil terug op zijn standaard` };
      }
      if (regel.plafond !== undefined && n > regel.plafond) {
        return { test: true, waarom: `${n} ligt boven het plafond ${regel.plafond} en zou de grens effectief uitzetten` };
      }
      return { test: false, waarom: null };
    }
    case 'cron': {
      if (!/^(\S+\s+){4}\S+$/.test(w)) return { test: true, waarom: 'dit is geen cron-uitdrukking met vijf velden' };
      return { test: false, waarom: null };
    }
    default:
      return { test: null, waarom: `voor de soort '${soort}' bestaat geen regel in deze poort` };
  }
}

/* ============================================================================
   DE CONFIGURATIE — ZEVENTIEN POSTEN, ÉÉN BRON
   ----------------------------------------------------------------------------
   Per post:
     dienst       de Railway-dienst waar de waarden horen, of null
     bestaand     wat er op 5 december 2026 GEMETEN al stond
     variabelen   wat er in productie moet staan, met soort en of hij verplicht is
     terugval     waar de code stil op een TESTconfiguratie uitkomt als de
                  variabele niet staat — dat is wat §23 verbiedt
     activering   de exacte handeling, zonder die uit te voeren
   ========================================================================== */
const V = (naam, soort, waarvoor, extra = {}) => ({ naam, soort, waarvoor, verplicht: true, ...extra });

export const CONFIGURATIE = Object.freeze({
  Website: {
    dienst: 'vibe-website',
    bestaand: 'Online op www.vibeenergy.nl en vibe-website-production.up.railway.app, beide poort 8080, '
      + 'uitgerold vanuit MounirVB/vibe-website tak main. railpack.json draagt provider staticfile.',
    variabelen: [
      { naam: 'RAILPACK_PROVIDERS', soort: 'merk', waarvoor: 'de bouwprovider van de statische dienst', verplicht: true, toegestaan: ['staticfile', 'static'] },
    ],
    terugval: null,
    activering: 'geen; deze post is operationeel',
  },
  Aanvraagroute: {
    dienst: 'vibe-website-api',
    bestaand: 'NIET UITGEROLD. GEMETEN: GET /api/public/site/kwalificatie geeft HTTP 404 en de '
      + 'uitgerolde commit draagt onder api/ vier bestanden. De route bestaat alleen in de '
      + 'ontwikkeltak.',
    variabelen: [
      V('APP_ORIGIN', 'url', 'de herkomst die de API in CORS toelaat; staat gezet'),
      V('PUBLIEKE_BASIS', 'url', 'de basis-URL in page_url en in de rapportagelink', { voorstel: 'https://www.vibeenergy.nl' }),
    ],
    terugval: {
      variabele: 'PUBLIEKE_BASIS',
      naar: 'https://www.vibeenergy.nl',
      waar: 'api/adapters/mail.js en api/adapters/crm.js',
      is_testconfiguratie: false,
      waarom: 'de terugval is de echte publieke site en geen testwaarde; hij staat hier omdat een '
        + 'terugval die niemand kent, bij een domeinwijziging stil de verkeerde link mailt',
    },
    activering: 'de acquisitiemotor uitrollen op vibe-website-api en daarna de 404-proef herhalen',
  },
  'Publieke API-basis-URL': {
    dienst: 'vibe-website-api',
    bestaand: 'vibe-website-api-production.up.railway.app, HTTP 200 op /health. Geen eigen domein.',
    variabelen: [V('PORT', 'getal', 'de poort waarop de dienst luistert; door het platform gezet', { plafond: 65535, door_platform: true })],
    terugval: null,
    activering: 'geen; de dienst antwoordt',
  },
  Database: {
    dienst: 'Postgres',
    bestaand: 'Online, image ghcr.io/railwayapp-templates/postgres-ssl:17, volume postgres-volume '
      + '372MB/5000MB, status Ready. INTEL_DB_URL staat op de drie intelligence-diensten.',
    variabelen: [
      { naam: 'INTEL_DB_URL', soort: 'sleutel', waarvoor: 'de verbinding van de intelligence-laag', verplicht: true, minimaal: 20 },
    ],
    terugval: null,
    activering: 'geen voor de intelligence-laag. De acquisitiemotor gebruikt GEEN database — '
      + 'de wortel-package.json draagt nul afhankelijkheden en api/package.json alleen express',
  },
  Scheduler: {
    dienst: 'vibe-intel-planner',
    bestaand: 'CRON-dienst met schema `0 * * * *`, start `npm run planner`, 1 replica, laatste '
      + 'uitrol SUCCESS. Host en interval zijn dus GEEN open besluit.',
    variabelen: [
      { naam: 'INTEL_OMGEVING', soort: 'merk', waarvoor: 'de omgevingsnaam van de planner', verplicht: true, toegestaan: ['productie', 'production'] },
    ],
    terugval: null,
    activering: 'voor de ACQUISITIEscheduler (scripts/sync/scheduler) een tweede CRON-dienst naar '
      + 'hetzelfde patroon; het slot bestaat al (scripts/sync/scheduler/test/slot.test.mjs)',
  },
  Workers: {
    dienst: 'vibe-intel-worker',
    bestaand: 'Eigen dienst, start `npm run worker`, 1 replica, laatste uitrol SUCCESS.',
    variabelen: [
      { naam: 'INTEL_LOG_NIVEAU', soort: 'merk', waarvoor: 'het logniveau van de worker', verplicht: false, toegestaan: ['info', 'warn', 'error', 'debug'] },
    ],
    terugval: null,
    activering: 'geen; de worker draait',
  },
  Queue: {
    dienst: 'vibe-website-api',
    bestaand: 'De rapportagewachtrij zit IN het API-proces (api/rapport/wachtrij.js). Er is met '
      + 'opzet geen externe queue — dat voorkomt vaste infrastructuurkosten (§9).',
    variabelen: [
      V('RAPPORT_GELIJKTIJDIG', 'getal', 'hoeveel rapportages gelijktijdig draaien', { plafond: 64, voorstel: '2' }),
      V('RAPPORT_RIJLENGTE', 'getal', 'hoeveel aanvragen mogen wachten', { plafond: 10000, voorstel: '50' }),
      V('RAPPORT_POGINGEN', 'getal', 'hoeveel keer een mislukte taak opnieuw gaat', { plafond: 10, voorstel: '2' }),
      V('RAPPORT_TIJDSLIMIET_MS', 'getal', 'de tijdslimiet per rapportage', { plafond: 3600000, voorstel: '120000' }),
    ],
    terugval: {
      variabele: 'RAPPORT_GELIJKTIJDIG',
      naar: '2',
      waar: 'api/rapport/wachtrij.js via grensUitOmgeving()',
      is_testconfiguratie: false,
      waarom: 'de terugval is de conservatieve startwaarde van §9 en geen testwaarde; een '
        + 'ONLEESBARE waarde valt ook op die standaard terug en meldt dat één keer luid',
    },
    activering: 'de vier waarden zetten op de dienst; zonder hen draait de wachtrij op de '
      + 'codestandaarden en dat is verantwoord maar niet vastgelegd',
  },
  Rapportageopslag: {
    dienst: 'vibe-website-api',
    bestaand: 'NIET GEZET. api/rapport/opslag.js valt zonder RAPPORT_OPSLAG terug op een pad '
      + 'binnen de repository; op Railway is dat een container die bij elke uitrol verdwijnt.',
    variabelen: [
      V('RAPPORT_OPSLAG', 'pad', 'de map waar rapportages en uploads staan, BUITEN de repository'),
      V('RAPPORT_BEWAARTERMIJN_MS', 'getal', 'na hoeveel tijd een rapportage vervalt', { plafond: 365 * 24 * 3600 * 1000, voorstel: String(7 * 24 * 3600 * 1000) }),
    ],
    terugval: {
      variabele: 'RAPPORT_OPSLAG',
      naar: 'een map binnen de repository',
      waar: 'api/rapport/opslag.js',
      is_testconfiguratie: true,
      waarom: 'een rapportage die in de container staat, is na de volgende uitrol weg; de klant '
        + 'heeft dan een link naar een bestand dat niet meer bestaat. Dit is de stille terugval '
        + 'die §23 verbiedt en zij is in productie nog niet weggenomen',
    },
    activering: 'een Railway-volume aan vibe-website-api hangen en RAPPORT_OPSLAG op het mountpad '
      + 'zetten; een volume op een bestaande dienst is geen nieuw betaald abonnement',
  },
  CRM: {
    dienst: 'vibe-website-api',
    bestaand: 'De leadroute van het dashboard BESTAAT en is bereikbaar: GET '
      + 'https://dashboard.vibeenergy.nl/api/public/site/lead geeft HTTP 405 (alleen POST). Er is '
      + 'GEEN sleutel nodig — de adapter stuurt geen credential mee. CRM_MODUS is nergens gezet, '
      + 'dus de adapter staat in TESTMODUS.',
    variabelen: [
      V('CRM_MODUS', 'modus', 'de enige schakelaar tussen test en live', { productiewaarde: 'live', voorstel: 'live' }),
      V('LEAD_EINDPUNT', 'url', 'de route waar een lead naartoe gaat', { voorstel: 'https://dashboard.vibeenergy.nl/api/public/site/lead' }),
      { naam: 'LEAD_SITE', soort: 'merk', waarvoor: 'het merk waaronder de lead wordt aangeboden', verplicht: true, toegestaan: ['vibe', 'vibehome'] },
      {
        naam: 'LEAD_QA_HEADER', soort: 'vlag', verplicht: false, mag_niet_bestaan: true,
        waarvoor: 'de kopregel X-Vibe-Qa die een lead als proefverzoek merkt — dat is een TESTKLANT',
      },
    ],
    terugval: {
      variabele: 'CRM_MODUS',
      naar: 'test',
      waar: 'api/adapters/crm.js:602',
      is_testconfiguratie: true,
      waarom: 'ALLES behalve de letterlijke waarde `live` blijft test. Een productie-uitrol zonder '
        + 'deze variabele legt dus geen enkele lead vast en meldt dat niet als fout. Dit is de '
        + 'stille terugval naar een testconfiguratie die §23 verbiedt',
    },
    activering: 'CRM_MODUS=live zetten op vibe-website-api NA de gecontroleerde integratietest van §20',
  },
  'E-mail': {
    dienst: 'vibe-website-api',
    bestaand: 'RESEND_API_KEY staat GEZET op vibe-website-api en op vibe-intel-worker — de '
      + 'e-mailprovider is Resend en de toegang bestaat al. MAIL_MODUS staat nergens, dus de '
      + 'mailadapter staat in TESTMODUS en verstuurt niets.',
    variabelen: [
      V('MAIL_MODUS', 'modus', 'de enige schakelaar tussen test en live', { productiewaarde: 'live', voorstel: 'live' }),
      V('MAIL_VAN', 'email', 'de afzender van een rapportagemail', { voorstel: 'Vibe Energy <no-reply@vibeenergy.nl>' }),
      V('RESEND_API_KEY', 'sleutel', 'de sleutel van de e-mailprovider', { minimaal: 20 }),
      { naam: 'RESEND_STUB', soort: 'vlag', verplicht: false, mag_niet_bestaan: true, waarvoor: 'de stubstand die elke e-mail afvangt' },
      { naam: 'RESEND_STUB_FAIL', soort: 'vlag', verplicht: false, mag_niet_bestaan: true, waarvoor: 'de stubstand die elke e-mail laat mislukken' },
    ],
    terugval: {
      variabele: 'MAIL_MODUS',
      naar: 'test',
      waar: 'api/adapters/mail.js:158',
      is_testconfiguratie: true,
      waarom: 'ALLES behalve `live` blijft test. Een uitrol zonder deze variabele verstuurt geen '
        + 'enkele rapportagemail en meldt dat niet als fout — de aanvrager krijgt nooit iets',
    },
    activering: 'MAIL_MODUS=live en MAIL_VAN zetten op vibe-website-api; de sleutel staat er al',
  },
  Dashboard: {
    dienst: 'vibe-intel-api',
    bestaand: 'Online achter een sessie-inlog: GET / geeft HTTP 302. INTEL_SESSIE_GEHEIM en '
      + 'INTEL_OIDC_AUDIENCE staan gezet. Het beheerscherm van de acquisitiemotor zit in '
      + 'api/rapport/beheer.js achter RAPPORT_BEHEER_SLEUTEL en is niet uitgerold.',
    /* DE DRIE SLEUTELS HOREN OP vibe-website-api EN NIET OP vibe-intel-api.
       `api/rapport/beheer.js` is het beheerscherm van de ACQUISITIEMOTOR en dat
       draait in het API-proces; het intelligence-dashboard is een andere dienst
       met zijn eigen sessiegrendel. Daarom draagt elke variabele hier haar
       eigen dienst: een post kan twee kanten hebben, en wie de sleutel op de
       verkeerde dienst zet, krijgt een beheerscherm dat 503 blijft geven. */
    variabelen: [
      V('RAPPORT_BEHEER_SLEUTEL', 'sleutel', 'de grendel op elke interne beheerroute van de acquisitiemotor', { minimaal: 32, dienst: 'vibe-website-api' }),
      V('RAPPORT_UITGIFTE_SLEUTEL', 'sleutel', 'de sleutel waarmee een rapportagelink wordt ondertekend', { minimaal: 32, dienst: 'vibe-website-api' }),
      V('RAPPORT_PERSOONSSLEUTEL', 'sleutel', 'de sleutel waarmee de aanvrager wordt gepseudonimiseerd', { minimaal: 32, dienst: 'vibe-website-api' }),
      { naam: 'INTEL_SESSIE_GEHEIM', soort: 'sleutel', waarvoor: 'de sessiegrendel van het intelligence-dashboard; staat gezet', verplicht: true, minimaal: 20, dienst: 'vibe-intel-api' },
    ],
    terugval: {
      variabele: 'RAPPORT_BEHEER_SLEUTEL',
      naar: 'geen sleutel — elke beheerroute geeft HTTP 503',
      waar: 'api/rapport/beheer.js:49',
      is_testconfiguratie: false,
      waarom: 'dit is de JUISTE terugval: zonder sleutel gaat het beheerscherm dicht in plaats van '
        + 'open. Hij staat hier omdat een dienst die zonder deze variabele uitrolt, een dashboard '
        + 'heeft dat in zijn geheel 503 geeft zonder dat iets dat als fout meldt',
    },
    activering: 'drie sleutels van minstens 32 tekens zetten; het rotatierunbook staat in '
      + 'docs/RELEASE-VOORWAARDEN.md en wordt door scripts/release/rotatie.mjs tegen de code gemeten',
  },
  'Feature flags': {
    dienst: 'vibe-website-api',
    bestaand: 'scripts/vlaggen.mjs draagt de twaalf vlaggen van §57 met hun variabele en hun '
      + 'standaard; valideerRegister() weigert een vlag die publiek werkt EN standaard aan staat. '
      + 'Geen van de twaalf variabelen staat in productie gezet.',
    variabelen: [
      { naam: 'VIBE_VLAG_CRM', soort: 'vlag', waarvoor: 'de CRM-vlag; de volledige lijst komt uit scripts/vlaggen.mjs', verplicht: false },
    ],
    terugval: {
      variabele: '(alle twaalf)',
      naar: 'de standaard uit het register',
      waar: 'scripts/vlaggen.mjs',
      is_testconfiguratie: false,
      waarom: 'drie vlaggen staan door de invariant standaard UIT; een onleesbare waarde valt terug '
        + 'op de standaard met een waarschuwing en nooit op aan',
    },
    activering: 'geen verplichte waarde; de vlaggen die aan moeten, per fase van §25 tot §27 zetten',
  },
  Databronnen: {
    dienst: 'vibe-intel-worker',
    bestaand: 'INTEL_GCS_BUCKET, INTEL_GCS_SLEUTEL, INTEL_GSC_SITE_URL en INTEL_SITE_BASIS_URL '
      + 'staan gezet. GEMETEN 5 december 2026 met de bestaande sleutel: Search Console geeft '
      + 'HTTP 200 met property sc-domain:vibeenergy.nl (siteFullUser); de GA4 Admin API geeft '
      + 'HTTP 403 omdat analyticsadmin.googleapis.com in het GCP-project uit staat.',
    variabelen: [
      { naam: 'INTEL_GSC_SITE_URL', soort: 'merk', waarvoor: 'de Search Console-property', verplicht: true, toegestaan: ['sc-domain:vibeenergy.nl', 'https://www.vibeenergy.nl/'] },
      { naam: 'INTEL_GCS_SLEUTEL', soort: 'sleutel', waarvoor: 'de dienstaccountsleutel van het GCP-project', verplicht: true, minimaal: 100 },
    ],
    terugval: null,
    activering: 'analyticsadmin.googleapis.com aanzetten in GCP-project vibe-energy-509410; dat is '
      + 'één schakelaar in een BESTAAND Vibe-account en geen nieuwe sleutel',
  },
  Secrets: {
    dienst: '(alle diensten)',
    bestaand: 'Elke sleutel komt uit de omgeving zonder terugval op een vaste waarde; de '
      + 'secretaudit en het rotatierunbook meten dat. In de momentopname staan uitsluitend '
      + 'variabeleNAMEN en geen enkele waarde.',
    variabelen: [],
    terugval: null,
    activering: 'geen; zie node scripts/release/secretaudit.mjs en node scripts/release/rotatie.mjs',
  },
  Monitoring: {
    dienst: '(alle diensten)',
    /* ========================================================================
       HET ALARMPAD BESTAAT SINDS 5 DECEMBER 2026, en dit veld zei het
       tegendeel. Het stond hier als *"de acquisitiemotor heeft nog geen
       alarmpad naar deze bestemming"* — dezelfde grond waarop
       `scripts/release/deploymentplan.mjs` deze post NIET VOORBEREID meldde.
       Die grond is vervallen: `api/rapport/alarm.js` meet de wachtrij en de
       bronnen, `startAlarmwacht()` wordt in api/server.js aangeroepen, en
       GET /api/intern/beheer/alarm toont de stand op het beheerscherm. 22
       toetsen in api/test/alarm.test.mjs meten dat, waaronder dat er zonder
       bestemming NIETS uitgaat.

       DE VARIABELEN ZIJN DAARMEE ANDERE GEWORDEN. INTEL_MAIL_* hoort bij de
       intelligence-worker en niet bij de acquisitiemotor; die motor gebruikt
       zijn EIGEN mailadapter, en die vraagt MAIL_MODUS en RESEND_API_KEY.
       Wat erbij komt is één bestemming: ALARM_ONTVANGER. Zonder die
       variabele is de melding voorbereid en niet verstuurd — met die reden
       in de uitkomst, en dat is wat §19 stap 6 vraagt.
       ====================================================================== */
    bestaand: 'Railway levert logs en metrics per dienst. GEMETEN: tracingEnabled en '
      + 'autoInstrumentationEnabled staan op ALLE zes diensten uit. Een alarmBESTEMMING bestaat '
      + 'wél in de bestaande infrastructuur: RESEND_API_KEY staat gezet op vibe-website-api en op '
      + 'vibe-intel-worker. Het alarmPAD in de acquisitiemotor bestaat sinds 5 december 2026: '
      + 'api/rapport/alarm.js bewaakt de wachtrijdiepte, de uitzonderingenrij en bronnen met gevolg '
      + 'RAPPORT_VALT_OM, met vier instelbare grenzen en demping per aanleiding; startAlarmwacht() '
      + 'draait in api/server.js en GET /api/intern/beheer/alarm toont de stand op het beheerscherm.',
    variabelen: [
      V('ALARM_ONTVANGER', 'email', 'de interne bestemming van een alarm uit de acquisitiemotor'),
    ],
    terugval: null,
    activering: 'ALARM_ONTVANGER zetten op vibe-website-api, plus MAIL_MODUS=live op diezelfde '
      + 'dienst. Zonder die twee meet de alarmwacht wél en verstuurt zij niet — de melding is dan '
      + 'voorbereid met de reden erbij. Beide zijn dienstinstellingen op een BESTAANDE Railway-dienst '
      + 'en geen nieuwe toegang; het aanzetten van tracing is een budgetbesluit en blijft uit (§9).',
  },
  'Back-ups': {
    dienst: 'Postgres',
    bestaand: 'GEMETEN: point-in-time recovery staat OFF, archiefbucket not connected, HA no. De '
      + 'repository draagt wél een herstelproef die per onderdeel een back-up werkelijk terugzet.',
    variabelen: [],
    terugval: null,
    activering: 'PITR aanzetten vraagt een archiefbucket en dus een betaalde opslagbestemming; §6 '
      + 'sluit nieuwe betaalde abonnementen uit, dus dit is een directiehandeling',
  },
  Rollback: {
    dienst: '(alle diensten)',
    bestaand: 'Railway bewaart per dienst de vorige uitrol; `railway deployment` toont ze. In de '
      + 'repository zet de herstelproef de boomtoestand op een KOPIE terug zonder git-handeling.',
    variabelen: [],
    terugval: null,
    activering: 'geen; de terugvalweg per releasevoorwaarde staat in docs/RELEASE-VOORWAARDEN.md',
  },
});

/* ============================================================================
   §9 · DE CONSERVATIEVE STARTCAPACITEITEN EN SCHAALGRENZEN
   ----------------------------------------------------------------------------
   DIT IS HET BESLUIT DAT ALS A7 OPENSTOND. §9 geeft het expliciet: *"Kies
   zelfstandig conservatieve startcapaciteiten en schaalgrenzen. Maak deze
   configureerbaar. Voorkom onnodige vaste infrastructuurkosten."*

   ELKE GRENS DRAAGT ZIJN REDEN, en die reden is in elk geval een GEMETEN feit
   en niet een voorkeur. Twee redenen komen steeds terug en zijn beide gemeten:

     · DE WACHTRIJ EN DE TEMPOBEGRENZER ZITTEN IN HET PROCES. `new Map()` op
       api/rapport/aanvraag.js:260 houdt de tellers per IP in geheugen, en
       api/rapport/wachtrij.js draait in hetzelfde proces. Een TWEEDE replica
       verdubbelt daarmee stil de effectieve tempolimiet en de gelijktijdigheid,
       zonder dat er iets in de instellingen verandert. Daarom is de
       startcapaciteit van de publieke API ÉÉN replica, en is opschalen een
       besluit dat eerst een gedeelde teller vraagt.
     · DE PDF-STAP START EEN BROWSER. scripts/rapport/pdf.mjs start Chrome in
       een eigen tijdelijk profiel per rapportage. De schaalbaarheidsmeting van
       ACC-05 mat een piek van 1.210,8 MB over de procesboom tegen 203,3 MB
       voor het serverproces alleen. Gelijktijdigheid is daar de knop die het
       geheugen bepaalt, niet de rijlengte.
   ========================================================================== */
export const CAPACITEIT = Object.freeze({
  'Publieke API': {
    grens: '1 replica', variabele: 'RAILWAY_REPLICAS (dienstinstelling)', plafond: '1 tot er een gedeelde teller is',
    waarom: 'de tempobegrenzer houdt zijn tellers in procesgeheugen (api/rapport/aanvraag.js:260). '
      + 'Een tweede replica verdubbelt RAPPORT_MAX_PER_IP stil van 8 naar 16 per venster.',
    gemeten: 'vibe-website-api draait vandaag met numReplicas null, wat op Railway één instantie is',
  },
  'Report Engine': {
    grens: 'RAPPORT_GELIJKTIJDIG=2', variabele: 'RAPPORT_GELIJKTIJDIG', plafond: 64,
    waarom: 'elke rapportage start een eigen Chrome voor de PDF-stap; de gemeten piek over de '
      + 'procesboom was 1.210,8 MB tegen 203,3 MB voor het serverproces alleen. Twee gelijktijdig '
      + 'is de waarde die op een container van 1 GB nog past; opschalen vraagt eerst een meting op '
      + 'de echte containergrootte.',
    gemeten: 'de codestandaard is al 2 (api/rapport/wachtrij.js:78) en de piek komt uit '
      + 'node scripts/qa/schaalbaarheid.mjs',
  },
  Scheduler: {
    grens: '1 instantie, interval `0 * * * *`', variabele: 'de cron-instelling van de dienst', plafond: '1 instantie',
    waarom: 'de scheduler heeft een slot, maar twee instanties met hetzelfde slot leveren vooral '
      + 'wachttijd op. Een uurinterval volgt het patroon dat in dit project al draait en is voor '
      + 'bronnen met een dag- of weekcadans ruim genoeg — §10 zegt zelf dat niet iedere databron '
      + 'dagelijks hoeft te worden opgehaald.',
    gemeten: 'vibe-intel-planner draait als CRON-dienst met `0 * * * *` en 1 replica',
  },
  Workers: {
    grens: '1 replica', variabele: 'RAILWAY_REPLICAS (dienstinstelling)', plafond: 4,
    waarom: 'een worker zonder gedeelde wachtrij kan werk dubbel doen; de huidige laag claimt werk '
      + 'in de database en dat is bij één instantie aantoonbaar veilig. Vier is het plafond omdat '
      + 'daarboven de Postgres-verbindingen de knellende grens worden.',
    gemeten: 'vibe-intel-worker draait met numReplicas 1',
  },
  Queue: {
    grens: 'RAPPORT_RIJLENGTE=50, RAPPORT_POGINGEN=2, RAPPORT_TIJDSLIMIET_MS=120000',
    variabele: 'RAPPORT_RIJLENGTE · RAPPORT_POGINGEN · RAPPORT_TIJDSLIMIET_MS', plafond: '10000 · 10 · 3600000',
    waarom: 'vijftig wachtende aanvragen is bij twee gelijktijdig ongeveer een half uur werk; wie '
      + 'daarna aanklopt hoort een eerlijke 503 te krijgen in plaats van een rij die in geheugen '
      + 'blijft groeien. Twee pogingen dekt een bronuitval, tien zou een kapotte bron tien keer '
      + 'bellen.',
    gemeten: 'dit zijn de codestandaarden van api/rapport/wachtrij.js, gelezen via grensUitOmgeving()',
  },
  Database: {
    grens: '1 instantie, volume 5 GB, geen HA', variabele: 'de volume- en plan-instelling van de dienst', plafond: '5 GB tot er een meting op groei is',
    waarom: 'het volume staat op 372 MB van 5.000 MB in gebruik. Opschalen heeft geen gemeten grond '
      + 'en zou vaste kosten toevoegen die §9 juist wil voorkomen. HA aanzetten verdubbelt de '
      + 'instanties en is een betaalde keuze.',
    gemeten: 'railway volume list: 372MB/5000MB, status Ready',
  },
  Rapportageopslag: {
    grens: 'RAPPORT_BEWAARTERMIJN_MS=7 dagen, opruiming begrensd per ronde',
    variabele: 'RAPPORT_BEWAARTERMIJN_MS · RAPPORT_RUIM_MAX_PER_RONDE', plafond: '365 dagen',
    waarom: 'zeven dagen is de kortste termijn waarbinnen een lead zijn rapportage in de praktijk '
      + 'opent, en de kortste bewaartermijn is tegelijk de beste privacymaatregel (§22 '
      + 'dataminimalisatie). Een jaar is het plafond omdat daarboven de bewaartermijn geen grens meer is.',
    gemeten: 'de codestandaard is al 7 dagen (api/rapport/opslag.js:75)',
  },
  'CRM-integratie': {
    grens: 'geen eigen capaciteit; één POST per lead met idempotentie',
    variabele: 'CRM_MODUS', plafond: 'niet van toepassing',
    waarom: 'de leadroute is van het dashboard en niet van deze dienst; een eigen snelheidsgrens '
      + 'hier zou een tweede grens naast die van de ontvanger zetten. De begrenzing zit in de '
      + 'tempobegrenzer op de aanvraagroute.',
    gemeten: 'GET op de leadroute geeft HTTP 405 — de route bestaat en neemt alleen POST aan',
  },
  'E-mailintegratie': {
    grens: 'één mail per rapportage, retries via de wachtrijpogingen',
    variabele: 'MAIL_MODUS · RAPPORT_POGINGEN', plafond: 'niet van toepassing',
    waarom: 'Resend kent zijn eigen snelheidsgrens; een tweede grens hier zou de twee laten '
      + 'uiteenlopen. De beperking die wél nodig is, is dat er zonder MAIL_MODUS=live niets uitgaat.',
    gemeten: 'RESEND_API_KEY staat gezet op twee diensten; MAIL_MODUS staat nergens',
  },
  Dashboard: {
    grens: '1 replica', variabele: 'RAILWAY_REPLICAS (dienstinstelling)', plafond: 2,
    waarom: 'het dashboard hangt aan een sessiekoekje; zonder gedeelde sessieopslag verliest een '
      + 'tweede replica elke inlog die op de eerste is gemaakt.',
    gemeten: 'vibe-intel-api draait met numReplicas 1',
  },
  Monitoring: {
    grens: 'een alarmmeting per 5 minuten, demping 1 uur per aanleiding; tracing UIT',
    variabele: 'ALARM_WACHT_MS en ALARM_DEMPING_MS (plus de tracinginstelling van de dienst)',
    plafond: 'ALARM_WACHT_MS max 24 uur, ALARM_DEMPING_MS max 7 dagen; tracing aan vraagt een budgetbesluit',
    /* §9 VRAAGT CONSERVATIEVE STARTCAPACITEITEN EN CONFIGUREERBAARHEID, en
       bij een alarmlaag is 'conservatief' RUIM en niet scherp: een alarm dat
       bij de eerste vertraging afgaat, wordt binnen een week weggefilterd en
       meldt daarna niets meer. De grond per grens staat in api/rapport/alarm.js
       bij GRENZEN, en die lijst is de bron van deze regel. */
    waarom: 'logs en metrics zitten in het bestaande plan en kosten niets extra. Auto-instrumentatie '
      + 'en tracing zijn een betaalde laag en §9 wil onnodige vaste kosten voorkomen; zij staan '
      + 'daarom uit tot er een gemeten noodzaak is. Het alarmpad kost niets extra: het meet in het '
      + 'API-proces dat er toch al draait en verstuurt langs de bestaande mailadapter, met demping '
      + 'per aanleiding zodat een bron die uren uitligt niet uren meldt.',
    gemeten: 'tracingEnabled en autoInstrumentationEnabled false op alle zes diensten; de vier '
      + 'alarmgrenzen staan in api/rapport/alarm.js met hun grond en zijn alle vier instelbaar',
  },
});

/* ============================================================================
   DE VALIDATIE — VÓÓR ACTIVERING, EN ZIJ WEIGERT
   ========================================================================== */
/** Posten met status SYNTHETISCH in het prijsregister: §23 verbiedt testprijzen. */
export function testprijzen({ pad = PRIJSREGISTER } = {}) {
  if (!existsSync(pad)) return { gemeten: false, waarom: `het prijsregister staat niet op ${pad}`, posten: [] };
  let reg;
  try { reg = JSON.parse(readFileSync(pad, 'utf8')); } catch (e) {
    return { gemeten: false, waarom: `het prijsregister is onleesbaar: ${e.message}`, posten: [] };
  }
  const posten = (reg.posten ?? []).filter((p) => p.status === 'SYNTHETISCH')
    .map((p) => ({ sleutel: p.sleutel, groep: p.groep }));
  return { gemeten: true, waarom: null, posten, totaal: (reg.posten ?? []).length, versie: reg.versie ?? null };
}

/**
 * De configuratievalidatie.
 *
 * @param {{omgeving?: Record<string,string|undefined>, configuratie?: object,
 *          opdracht?: string, prijsregister?: string}} [opties]
 *
 * WAT ZIJ WEIGERT, EN DAT IS DE KERN VAN §23:
 *   · een TESTWAARDE in een productieveld        → `testwaarde_in_productie`
 *   · een ontbrekende verplichte waarde          → `ontbrekend`, EXACT benoemd
 *   · een STILLE TERUGVAL naar een testconfiguratie, dus een post waarvan de
 *     code zonder de variabele in testmodus belandt → `stille_terugval`
 *   · een testprijs in het prijsregister         → `testprijzen`
 *
 * WAT ZIJ NIET DOET: activeren. Zij leest de omgeving die zij meekrijgt en
 * raakt geen enkele dienst aan.
 */
export function valideer({
  omgeving = process.env, configuratie = CONFIGURATIE, opdracht = OPDRACHTEN.FA,
  prijsregister = PRIJSREGISTER, alleen_aanwezigheid = false,
} = {}) {
  const p = postenUitOpdracht(opdracht);
  if (!p.ok) return { ok: false, waarom: p.waarom, posten: [] };

  const ontbrekend = [];
  const testwaardeIn = [];
  const nietBeoordeeld = [];
  const stilleTerugval = [];
  const buitenHetRegister = [];
  const posten = [];

  for (const naam of p.namen) {
    if (!Object.hasOwn(configuratie, naam)) { buitenHetRegister.push(naam); continue; }
    const c = configuratie[naam];
    const regels = [];
    for (const v of c.variabelen ?? []) {
      const ruw = omgeving[v.naam];
      const gezet = ruw !== undefined && String(ruw).trim() !== '';
      /* EEN VLAG DIE NIET MAG BESTAAN, is pas een overtreding als hij er IS. */
      if (!gezet) {
        if (v.verplicht && !v.mag_niet_bestaan) {
          /* HET VOORSTEL IS §19 STAP 6: "Bereid de exacte activering voor."
             Waar §9 de keuze aan mij geeft, staat de BESLOTEN waarde erbij in
             plaats van een vraagteken — dan is dit geen vragenlijst maar een
             voorbereide handeling. Waar de waarde een besluit van de houder
             van het systeem is (een sleutel, een opslagpad op een volume),
             staat er geen voorstel. */
          ontbrekend.push({
            post: naam, dienst: v.dienst ?? c.dienst, variabele: v.naam, soort: v.soort, waarvoor: v.waarvoor,
            door_platform: v.door_platform === true,
            voorstel: v.voorstel ?? null,
          });
        }
        regels.push({ variabele: v.naam, soort: v.soort, gezet: false, uitslag: v.verplicht && !v.mag_niet_bestaan ? 'ONTBREEKT' : 'NIET GEZET EN NIET VERPLICHT' });
        continue;
      }
      /* ALLEEN-AANWEZIGHEID. Uit de momentopname zijn uitsluitend de NAMEN
         bekend — met opzet, want een waarde hoort niet in een bestand in de
         repository. Dan is de aanwezigheid gemeten en de WAARDE niet, en dat is
         een derde uitkomst: niet GOED en niet GEWEIGERD. */
      if (alleen_aanwezigheid) {
        regels.push({ variabele: v.naam, soort: v.soort, gezet: true, uitslag: 'AANWEZIG, WAARDE NIET GELEZEN' });
        if (v.mag_niet_bestaan) {
          testwaardeIn.push({
            post: naam, dienst: v.dienst ?? c.dienst, variabele: v.naam, soort: v.soort,
            waarom: `${v.waarvoor} hoort in productie niet gezet te zijn`,
          });
        }
        continue;
      }
      const t = testwaarde(v.soort, ruw, v);
      if (t.test === true) {
        testwaardeIn.push({ post: naam, dienst: v.dienst ?? c.dienst, variabele: v.naam, soort: v.soort, waarom: t.waarom });
        regels.push({ variabele: v.naam, soort: v.soort, gezet: true, uitslag: 'GEWEIGERD', waarom: t.waarom });
      } else if (t.test === null) {
        nietBeoordeeld.push({ post: naam, variabele: v.naam, soort: v.soort, waarom: t.waarom });
        regels.push({ variabele: v.naam, soort: v.soort, gezet: true, uitslag: 'NIET BEOORDEELD', waarom: t.waarom });
      } else {
        regels.push({ variabele: v.naam, soort: v.soort, gezet: true, uitslag: 'GOED' });
      }
    }

    /* DE STILLE TERUGVAL. Een post wordt hier alleen gemeld wanneer de terugval
       WERKELIJK een testconfiguratie is EN de variabele niet gezet is. Een
       terugval op een conservatieve standaard is geen testconfiguratie, en een
       gezette variabele maakt de terugval onbereikbaar. */
    const tv = c.terugval;
    if (tv?.is_testconfiguratie) {
      const gezet = omgeving[tv.variabele] !== undefined && String(omgeving[tv.variabele]).trim() !== '';
      if (!gezet) {
        stilleTerugval.push({
          post: naam, dienst: c.dienst, variabele: tv.variabele, naar: tv.naar, waar: tv.waar, waarom: tv.waarom,
        });
      }
    }

    posten.push({
      naam, dienst: c.dienst ?? null, bestaand: c.bestaand ?? null,
      activering: c.activering ?? null, regels,
      terugval_is_testconfiguratie: tv?.is_testconfiguratie === true,
    });
  }

  const vreemd = Object.keys(configuratie).filter((n) => !p.namen.includes(n));
  const prijzen = testprijzen({ pad: prijsregister });

  return {
    /* DE POORT IS ROOD BIJ ELKE WEIGERING. §23 laat hier geen ruimte: een
       ontbrekende waarde moet EXACT worden benoemd en een stille terugval naar
       een testconfiguratie mag niet bestaan. Beide zijn dus blokkerend, en
       `niet_beoordeeld` is dat ook — een waarde waarvan niet is vastgesteld of
       zij een testwaarde is, is geen goedgekeurde waarde. */
    ok: ontbrekend.length === 0 && testwaardeIn.length === 0 && stilleTerugval.length === 0
      && nietBeoordeeld.length === 0 && buitenHetRegister.length === 0 && vreemd.length === 0
      && prijzen.gemeten === true && prijzen.posten.length === 0 && alleen_aanwezigheid === false,
    waardecontrole: alleen_aanwezigheid
      ? 'NIET GEDRAAID — alleen de variabelenamen zijn bekend; draai de poort IN de omgeving zelf '
        + 'met `railway run --service <dienst> -- node scripts/release/productieconfiguratie.mjs`'
      : 'GEDRAAID op de omgeving van dit proces',
    posten_in_paragraaf_23: p.namen.length,
    posten,
    ontbrekend,
    testwaarde_in_productie: testwaardeIn,
    niet_beoordeeld: nietBeoordeeld,
    stille_terugval: stilleTerugval,
    post_buiten_het_register: buitenHetRegister,
    register_noemt_onbekende_post: vreemd,
    testprijzen: prijzen,
  };
}

/* ----------------------------------------------------------------------------
   DE OMGEVING UIT DE MOMENTOPNAME — ALLEEN NAMEN, DUS ALLEEN AANWEZIGHEID
   ----------------------------------------------------------------------------
   De momentopname draagt met opzet geen waarden. Deze functie bouwt daaruit een
   pseudo-omgeving waarin elke gemeten naam bestaat, zodat de AANWEZIGHEID van
   de zeventien posten te meten is zonder Railway-toegang. De waardecontrole
   staat dan op NIET GEDRAAID — niet op GOED.
-------------------------------------------------------------------------- */
export function omgevingUitMomentopname({ pad = MOMENTOPNAME } = {}) {
  if (!existsSync(pad)) return { ok: false, waarom: `er is geen momentopname op ${pad}`, omgeving: {} };
  let o;
  try { o = JSON.parse(readFileSync(pad, 'utf8')); } catch (e) {
    return { ok: false, waarom: `de momentopname is onleesbaar: ${e.message}`, omgeving: {} };
  }
  const omgeving = Object.create(null);
  const perDienst = Object.create(null);
  for (const d of o.diensten ?? []) {
    const namen = d.variabelen?.namen ?? [];
    perDienst[d.naam] = namen;
    for (const n of namen) omgeving[n] = '(aanwezig; waarde niet gelezen)';
  }
  return { ok: true, waarom: null, omgeving, per_dienst: perDienst, gemeten_op: o.gemeten_op ?? null };
}

/* ---------------------------------------------------------------------- CLI */
const IS_HOOFDMODULE = Boolean(process.argv[1]) && resolve(process.argv[1]) === resolve(DIT_BESTAND);

if (IS_HOOFDMODULE) {
  if (process.argv.includes('--capaciteit')) {
    const d = dienstenUitOpdracht();
    console.log('');
    console.log('§9 CONSERVATIEVE STARTCAPACITEITEN EN SCHAALGRENZEN — configureerbaar');
    console.log('='.repeat(96));
    if (!d.ok) { console.log(`  NIET GEMETEN: ${d.waarom}`); process.exit(1); }
    let zonder = 0;
    for (const naam of d.namen) {
      const c = CAPACITEIT[naam];
      if (!c) { console.log(`  ZONDER GRENS   ${naam}`); zonder += 1; continue; }
      console.log(`  ${naam}`);
      console.log(`      grens      ${c.grens}`);
      console.log(`      te zetten  ${c.variabele}`);
      console.log(`      plafond    ${c.plafond}`);
      console.log(`      waarom     ${c.waarom}`);
      console.log(`      gemeten    ${c.gemeten}`);
      console.log('');
    }
    console.log('='.repeat(96));
    console.log(zonder === 0
      ? `UITSLAG = ELKE §9-DIENST DRAAGT EEN GRENS MET EEN REDEN — ${d.namen.length} diensten`
      : `UITSLAG = ${zonder} §9-dienst(en) zonder grens`);
    console.log('');
    process.exit(zonder === 0 ? 0 : 1);
  }

  /* `--momentopname` meet de AANWEZIGHEID uit het gecommitte bestand; zonder die
     vlag leest de poort de omgeving van dít proces, en dat is de stand die
     onder `railway run` de PRODUCTIEomgeving is. */
  let keuze = { omgeving: process.env, alleen_aanwezigheid: false };
  if (process.argv.includes('--momentopname')) {
    const m = omgevingUitMomentopname();
    if (!m.ok) { console.log(`NIET GEMETEN: ${m.waarom}`); process.exit(1); }
    keuze = { omgeving: m.omgeving, alleen_aanwezigheid: true };
  }
  const r = valideer(keuze);
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(r, null, 2));
    process.exit(r.ok ? 0 : 1);
  }
  if (process.argv.includes('--invullen')) {
    console.log('');
    console.log(`waardecontrole: ${r.waardecontrole}`);
    console.log('WAT ER EXACT ONTBREEKT — §23: "Ontbrekende waarden moeten exact worden benoemd"');
    console.log('='.repeat(96));
    for (const o of r.ontbrekend) {
      console.log(`  ${o.variabele}`);
      console.log(`      post      ${o.post}`);
      console.log(`      dienst    ${o.dienst ?? '(geen)'}`);
      console.log(`      soort     ${o.soort}`);
      console.log(`      waarvoor  ${o.waarvoor}`);
      if (o.door_platform) {
        console.log('      LET OP    deze variabele wordt door het platform gezet en hoort niet handmatig te worden ingevuld');
      } else if (o.voorstel) {
        console.log(`      besloten  ${o.voorstel}   (§9-keuze of de gemeten productiewaarde)`);
        console.log(`      zetten    railway variables --service ${o.dienst} --set "${o.variabele}=${o.voorstel}"`);
      } else if (o.soort === 'sleutel') {
        /* EEN SLEUTEL HOORT NIET IN ARGV. `railway variables --set` zet de
           waarde in de procesargumenten en in de shellgeschiedenis; dat is in
           dit huis eerder een gemeten lek geweest. De Railway-interface of een
           omgevingsbestand buiten de repository is daarvoor de weg. */
        console.log('      besloten  (geen voorstel: een sleutel wordt door de houder van het systeem gezet)');
        console.log(`      zetten    NIET via de opdrachtregel: ${o.variabele} is een geheim en zou in argv`);
        console.log('                en in de shellgeschiedenis belanden. Zet hem in de Railway-interface,');
        console.log(`                dienst ${o.dienst}, met minstens de lengte die de code eist.`);
      } else {
        console.log('      besloten  (geen voorstel: deze waarde is een besluit van de houder van het systeem)');
        console.log(`      zetten    railway variables --service ${o.dienst} --set "${o.variabele}=<waarde>"`);
      }
      console.log('');
    }
    const metVoorstel = r.ontbrekend.filter((o) => o.voorstel).length;
    console.log(`${r.ontbrekend.length} ontbrekende waarde(n), waarvan ${metVoorstel} met een besloten waarde erbij.`);
    console.log('ER IS NIETS GEZET: dit script drukt het commando af.');
    console.log('');
    process.exit(r.ontbrekend.length ? 1 : 0);
  }

  console.log('');
  console.log('§23 PRODUCTIECONFIGURATIE — één centrale bron, gevalideerd vóór activering');
  console.log('='.repeat(96));
  if (!r.ok && r.waarom) { console.log(`\n  NIET GEMETEN: ${r.waarom}\n`); process.exit(1); }
  console.log(`  posten in §23   ${r.posten_in_paragraaf_23}`);
  console.log(`  in het register ${r.posten.length}`);
  console.log(`  waardecontrole  ${r.waardecontrole}`);
  console.log('');
  for (const p of r.posten) {
    const rood = p.regels.filter((x) => x.uitslag === 'GEWEIGERD' || x.uitslag === 'ONTBREEKT').length;
    console.log(`  ${rood ? 'ACTIE NODIG' : 'GEREED     '} ${p.naam}  [${p.dienst ?? 'geen dienst'}]`);
    console.log(`        bestaand: ${p.bestaand}`);
    for (const x of p.regels) {
      console.log(`        ${x.uitslag.padEnd(26)} ${x.variabele}${x.waarom ? ` — ${x.waarom}` : ''}`);
    }
    if (p.activering) console.log(`        activering: ${p.activering}`);
    console.log('');
  }
  console.log('='.repeat(96));
  console.log(`  ONTBREKENDE WAARDEN                 ${r.ontbrekend.length}`);
  console.log(`  TESTWAARDEN IN EEN PRODUCTIEVELD    ${r.testwaarde_in_productie.length}`);
  console.log(`  NIET BEOORDEELDE WAARDEN            ${r.niet_beoordeeld.length}`);
  console.log(`  STILLE TERUGVALLEN NAAR EEN TEST    ${r.stille_terugval.length}`);
  console.log(`  TESTPRIJZEN IN HET PRIJSREGISTER    ${r.testprijzen.gemeten ? r.testprijzen.posten.length : 'NIET GEMETEN'}`);
  console.log('');
  for (const s of r.stille_terugval) {
    console.log(`  STILLE TERUGVAL · ${s.post} · ${s.variabele} → ${s.naar}`);
    console.log(`        ${s.waar}: ${s.waarom}`);
  }
  for (const t of r.testwaarde_in_productie) {
    console.log(`  GEWEIGERD · ${t.post} · ${t.variabele}: ${t.waarom}`);
  }
  for (const [kop, lijst] of [
    ['POST UIT §23 ZONDER REGISTERREGEL', r.post_buiten_het_register],
    ['REGISTER NOEMT EEN POST DIE §23 NIET HEEFT', r.register_noemt_onbekende_post],
  ]) if (lijst.length) console.log(`  ${kop}: ${lijst.join(' | ')}`);
  console.log('');
  console.log(r.ok
    ? 'UITSLAG = CONFIGURATIE GEREED VOOR ACTIVERING'
    : 'UITSLAG = NIET GEREED — zie hierboven; node scripts/release/productieconfiguratie.mjs --invullen');
  console.log('');
  console.log('ER IS NIETS GEACTIVEERD. Deze poort leest de omgeving die zij meekrijgt en raakt');
  console.log('geen enkele dienst aan.');
  console.log('');
  process.exit(r.ok ? 0 : 1);
}
