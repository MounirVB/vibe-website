#!/usr/bin/env node
/* ============================================================================
   §59 DEPLOYMENTVOORBEREIDING — PER ONDERDEEL VOORBEREID OF NIET, MET BEWIJS
   ----------------------------------------------------------------------------
     node scripts/release/deploymentplan.mjs [--json] [--manifest]

   §59 letterlijk: "Bereid alle noodzakelijke deploymentconfiguratie voor."
   Daarna een opsomming van zestien onderdelen, en: "Gebruik bestaande
   infrastructuur waar mogelijk. Geen onnodige nieuwe hostingarchitectuur."

   WAT ER ONTBRAK. §59 had geen requirement, geen acceptatiecriterium en geen
   enkele controle — dat meet `scripts/release/paragraafdekking.mjs`. En de
   configuratie zelf was er maar voor één van de zestien: `railpack.json` in de
   wortel gebruikt provider `staticfile` en sluit `api`, `api/**`, `scripts`,
   `scripts/**`, `beheer`, `data` en `uitvoer` uit. Het uitrolbare artefact is
   dus ALLEEN statieke HTML. `api/server.js` heeft wel een startscript maar
   geen servicedefinitie: gemeten over de hele boom zijn de enige
   hostingconfiguraties `railpack.json`, `intelligence/railpack.json` en twee
   kopieën onder `uitvoer/` — geen Procfile, geen Dockerfile, geen
   `railway.json`.

   WAT DIT SCRIPT IS, EN WAT HET NIET IS.

   HET IS EEN REGISTER MET EEN POORT. Per §59-onderdeel staat er wat er is
   voorbereid, WAAR dat staat, en met welk commando dat te zien is. Een
   onderdeel dat niet is voorbereid, draagt een reden — en dat is een andere
   uitkomst dan "voorbereid". Elk genoemd pad moet bestaan; een plan dat naar
   een bestand verwijst dat er niet is, is een belofte.

   DE SERVICEDEFINITIE WORDT AFGELEID EN NIET VERZONNEN. Root, installeer- en
   startcommando komen uit het machineleesbare blok van
   `docs/strategisch-dossier/api-bouwcontract.md`; de omgevingsvariabelen
   komen uit de MODULESLUITING van `api/server.js` zoals
   `apibouwpoort.mjs` die afleidt. Twee lijsten die hetzelfde bedoelen, lopen
   uiteen — daarom is er één bron en wordt de andere eruit gelezen.

   HET ROLT NIETS UIT. §59 vraagt VOORBEREIDEN; het woord uitrollen staat er
   niet. Een servicedefinitie schrijven is lokaal en omkeerbaar, de uitrol
   ervan niet — die valt onder §5 en vraagt een expliciete opdracht. Dit
   script schrijft daarom niets buiten `--manifest` naar stdout, en wijzigt
   `railpack.json` niet: die configuratie is van de STATISCHE dienst, haar
   `exclude` wordt al door `scripts/publiek-artefact.mjs` tegen de publieke
   allowlist gehouden, en een tweede poort op hetzelfde bestand wordt
   onvermijdelijk de zwakste van de twee.
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { leesContract, moduleSluiting } from './apibouwpoort.mjs';
import { lijstUitParagraaf } from './lib/opdrachtlijsten.mjs';
import { zonderCommentaar } from '../qa/statisch.mjs';

const DIT_BESTAND = fileURLToPath(import.meta.url);
export const WORTEL = resolve(dirname(DIT_BESTAND), '..', '..');
export const OPDRACHTPAD = join(WORTEL, 'docs', 'strategisch-dossier', '01-opdracht-final-completion.md');

/**
 * De zestien onderdelen van §59, uit de opdracht zelf.
 *
 * DE LEZER STAAT IN `lib/opdrachtlijsten.mjs` EN NIET MEER HIER. Deze functie
 * had haar eigen scanner, en §18 van de vierde opdracht liet zien waar die
 * tekortkomt: een paragraaf met TWEE opsommingen (negen controles én zes
 * standen) krijgt daar stil de eerste van de twee terug. Twee scanners naast
 * elkaar worden onvermijdelijk de zwakste van de twee — dat staat in dit
 * pakket drie keer als gemeten les. De uitkomst van déze functie is
 * onveranderd en haar toetsen bewijzen dat.
 */
export function onderdelenUitOpdracht(pad = OPDRACHTPAD) {
  const l = lijstUitParagraaf(pad, 59);
  if (!l.ok) return { ok: false, waarom: l.waarom, namen: [] };
  return { ok: true, namen: l.namen };
}

/* ============================================================================
   DE ALARMPADMETING — WAAROM DEZE POST EEN METING IS EN GEEN LITERAL
   ----------------------------------------------------------------------------
   DE POST MONITORING STOND HIER ALS `voorbereid: false` MET EEN OPGESCHREVEN
   GROND, EN DIE GROND IS GEMETEN VEROUDERD. Zij zei: *"er is geen alarmPAD in
   de acquisitiemotor: niets in api/ verstuurt een melding wanneer de wachtrij
   vastloopt of een bron uitvalt."* Gemeten op 6 december 2026 in deze werkboom
   is dat onwaar — en het is onwaar sinds 5 december, toen dat pad is gebouwd.
   `gedeeltelijk.mjs` schreef het die dag zelf op: PROD-06 bleef GEDEELTELIJK
   *"omdat deploymentplan.mjs de stand van de post Monitoring als LITERAL
   draagt"*. Een literal is geen meting, en een requirement dat op een literal
   open blijft staan, is de administratieve afsluiting van §1 in spiegelbeeld.

   DAAROM MEET DEZE FUNCTIE DE EIGENSCHAP EN NIET DE VINDPLAATS. Zij pint geen
   pad en geen aantal: de modulelijst komt uit de MODULESLUITING van de API —
   dezelfde bron waar `omgevingUitSluiting()` al uit leest — en de alarmmodules
   worden daarin GEVONDEN. Verhuist dat pad, dan verhuist de meting mee. Het
   aantal gevonden modules staat in de uitvoer en in geen enkele assertie; dat
   is in deze repository veertien keer verkeerd gegaan.

   DRIE EIGENSCHAPPEN, EN ELK IS APART DRIETALLIG:

     M1 ALARMPAD IN DE SLUITING  een module die vanuit de ingang bereikbaar is
                                 en een alarmfunctie uitvoert. Bereikbaarheid
                                 is het punt: een alarmlaag met nul aanroepers
                                 is in deze repository drie keer voorgekomen.
     M2 DE AANROEPER             de INGANG van het bouwcontract roept een van
                                 die uitvoeren werkelijk aan. Zonder aanroeper
                                 is het een rapportje en geen monitoring.
     M3 BESTEMMING UIT DE OMGEVING  de bestemming komt uit de omgeving en staat
                                 niet in de code. §9 vraagt configureerbaar;
                                 §23 verbiedt een testmailadres in productie,
                                 en een ingebakken adres IS dat risico.

   WAT ZIJ NIET MEET, en dat staat er zodat niemand haar voor meer houdt dan
   zij is: of er in productie werkelijk iets AANKOMT. Dat hangt aan
   ALARM_ONTVANGER en MAIL_MODUS op de dienst, en die twee zijn
   productiebevoegdheid. Het GEDRAG — dat er zonder bestemming niets wordt
   aangeboden en dat een mislukte verzending de demping niet zet — staat in de
   toets die deze post als `bewijs` noemt, net als bij elke andere post hier.
   ========================================================================== */

/** Een exportnaam die een alarmfunctie aanwijst, uit de code zelf gelezen. */
const ALARMUITVOER = /^\s*export\s+(?:async\s+)?function\s+([A-Za-z0-9_$]*[Aa]larm[A-Za-z0-9_$]*)\s*\(/gm;
/** Een omgevingsnaam voor de alarmlaag: de bestemming of een grens. */
const ALARMVARIABELE = /\bALARM_[A-Z0-9_]+\b/g;
/** Een lezing uit een omgevingsobject, direct of via een naamconstante. */
const OMGEVINGSLEZING = /(?:process\.env|omgeving)\s*(?:\.[A-Z]|\[)/;
/** Een e-mailadres in de code zelf — een ingebakken bestemming. */
const INGEBAKKEN_ADRES = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

/**
 * Is er een alarmpad in de acquisitiemotor, en is het configureerbaar?
 *
 * DRIETALLIG. `voorbereid: null` betekent NIET GEMETEN en nooit stil `false`:
 * een modulesluiting die niet te lezen is, is geen bewijs dat er geen
 * alarmpad is. "Ik kon het niet lezen" is in deze repository twee keer als
 * "het bestaat niet" gelezen.
 *
 * DE SLUITING EN HET CONTRACT ZIJN INJECTEERBAAR, zoals `plan` en `opdracht`
 * in `meet()`. Dat is hier niet voor het gemak: een meting die niet kan
 * TERUGVALLEN is niet te onderscheiden van een literal, en de negatieve proef
 * in scripts/release/test/deploymentplan.test.mjs heeft een sluiting zonder
 * alarmpad nodig om dat aan te tonen. Zonder injectie zou die proef de echte
 * boom moeten beschadigen.
 *
 * @returns {{voorbereid: boolean|null, wat: string|null, reden: string|null,
 *            waar: string[], bewijs: string|null, bevindingen: object}}
 */
export function monitoringStand({ wortel = WORTEL, sluiting = null, contract = null } = {}) {
  const s = sluiting || moduleSluiting();
  if (!s || !Array.isArray(s.modules) || s.modules.length === 0) {
    return {
      voorbereid: null,
      wat: null,
      reden: 'NIET GEMETEN: de modulesluiting van de API leverde geen modules op, dus is er niets '
        + 'waarin een alarmpad gezocht kon worden. Dat is geen uitspraak over het alarmpad',
      waar: [],
      bewijs: null,
      bevindingen: { modules_in_sluiting: 0 },
    };
  }

  /* M1 — DE ALARMPADEN, GEVONDEN IN DE SLUITING EN NIET OPGESCHREVEN. */
  const paden = [];
  for (const rel of s.modules) {
    let code;
    try { code = zonderCommentaar(readFileSync(join(wortel, rel), 'utf8')); } catch { continue; }
    const uitvoeren = [...code.matchAll(ALARMUITVOER)].map((m) => m[1]);
    if (!uitvoeren.length) continue;
    const variabelen = [...new Set(code.match(ALARMVARIABELE) || [])].sort();
    paden.push({
      module: rel,
      uitvoeren,
      variabelen,
      leest_omgeving: OMGEVINGSLEZING.test(code),
      ingebakken_adres: INGEBAKKEN_ADRES.test(code) ? 'JA' : 'geen',
    });
  }

  /* M2 — DE AANROEPER. De ingang komt uit het bouwcontract en staat hier niet
     als pad; zo verhuist deze meting mee als de ingang verhuist. */
  const c = contract || leesContract();
  const ingang = (c.contract || c).ingang;
  let aangeroepen = [];
  let ingangGelezen = false;
  if (ingang) {
    try {
      const code = zonderCommentaar(readFileSync(join(wortel, ingang), 'utf8'));
      ingangGelezen = true;
      for (const p of paden) {
        for (const naam of p.uitvoeren) {
          if (new RegExp(`\\b${naam}\\s*\\(`).test(code)) aangeroepen.push(`${naam} (${p.module})`);
        }
      }
    } catch { ingangGelezen = false; }
  }
  aangeroepen = [...new Set(aangeroepen)].sort();

  /* M3 — DE BESTEMMING UIT DE OMGEVING, zonder ingebakken adres. */
  const configureerbaar = paden.filter((p) => p.leest_omgeving && p.variabelen.length
    && p.ingebakken_adres === 'geen');

  const bevindingen = {
    modules_in_sluiting: s.modules.length,
    ingang: ingang || null,
    ingang_gelezen: ingangGelezen,
    alarmpaden: paden,
    aangeroepen_uit_de_ingang: aangeroepen,
    configureerbare_paden: configureerbaar.map((p) => p.module),
  };

  if (!ingangGelezen) {
    return {
      voorbereid: null,
      wat: null,
      reden: `NIET GEMETEN: de ingang van het bouwcontract (${ingang || 'onbekend'}) is niet te lezen, `
        + 'dus is niet vast te stellen of een alarmpad wordt aangeroepen',
      waar: [],
      bewijs: null,
      bevindingen,
    };
  }

  if (!paden.length) {
    return {
      voorbereid: false,
      wat: null,
      reden: `er is geen alarmPAD in de acquisitiemotor: van de ${s.modules.length} modules in de `
        + 'modulesluiting van de API voert er geen enkele een alarmfunctie uit, dus verstuurt niets '
        + 'een melding wanneer de wachtrij vastloopt of een bron uitvalt. Dat is een ontbrekende '
        + 'lokale implementatie in een servicedefinitie en geen ontbrekende toegang: de BESTEMMING '
        + 'bestaat wél in de bestaande infrastructuur',
      waar: [],
      bewijs: null,
      bevindingen,
    };
  }

  if (!aangeroepen.length) {
    return {
      voorbereid: false,
      wat: null,
      reden: `het alarmpad bestaat (${paden.map((p) => p.module).join(', ')}) maar de ingang `
        + `${ingang} roept er geen enkele uitvoer van aan. Een alarmlaag met nul aanroepers gaat `
        + 'alleen af als iemand ernaar vraagt, en dat is een rapportje en geen monitoring — een '
        + 'ontbrekende lokale implementatie in een servicedefinitie',
      waar: [],
      bewijs: null,
      bevindingen,
    };
  }

  if (!configureerbaar.length) {
    const met = paden.filter((p) => p.ingebakken_adres !== 'geen').map((p) => p.module);
    return {
      voorbereid: false,
      wat: null,
      reden: 'het alarmpad bestaat en wordt aangeroepen, maar zijn bestemming komt niet uit de '
        + `omgeving${met.length ? `; ${met.join(', ')} draagt een adres in de code zelf` : ''}. `
        + '§9 vraagt configureerbare grenzen en §23 verbiedt een testmailadres in productie — een '
        + 'ingebakken bestemming is precies dat risico, en het wegnemen ervan is een lokale '
        + 'implementatie in een servicedefinitie',
      waar: [],
      bewijs: null,
      bevindingen,
    };
  }

  const grenzen = [...new Set(configureerbaar.flatMap((p) => p.variabelen))].sort();
  return {
    voorbereid: true,
    wat: 'er is een alarmpad in de acquisitiemotor en het wordt vanuit de ingang aangeroepen. '
      + `GEMETEN over de modulesluiting (${s.modules.length} modules): `
      + `${configureerbaar.map((p) => p.module).join(', ')} voert `
      + `${configureerbaar.flatMap((p) => p.uitvoeren).join(', ')} `
      + `uit, de ingang ${ingang} roept ${aangeroepen.join(' en ')} aan, en de bestemming plus de `
      + `grenzen komen uit de omgeving (${grenzen.join(', ')}) zonder een adres in de code. `
      + 'Daarnaast levert Railway logs en metrics per dienst en staat er een /health-route. '
      + 'WAT HIERMEE NIET IS GEMETEN: of er in productie werkelijk iets aankomt — dat vraagt '
      + 'ALARM_ONTVANGER en MAIL_MODUS=live op de bestaande dienst, en dat is productiebevoegdheid',
    reden: null,
    waar: [...configureerbaar.map((p) => p.module), ingang],
    bewijs: 'node --test api/test/alarm.test.mjs',
    bevindingen,
  };
}

/* ----------------------------------------------------------------------------
   HET PLAN — per §59-onderdeel
   ----------------------------------------------------------------------------
   `voorbereid: true` betekent: de configuratie bestaat en is te zien met het
   commando in `bewijs`. `voorbereid: false` betekent NIET GEDAAN, met de reden
   erbij — en dat is nadrukkelijk geen vinkje.

   EEN POST MAG IN PLAATS DAARVAN EEN `meting` DRAGEN. Dan is zijn stand geen
   opgeschreven waarde maar de uitkomst van een functie die in elke run opnieuw
   draait, en kan hij van VOORBEREID naar NIET VOORBEREID terugvallen zodra de
   eigenschap verdwijnt. Dat is wat een literal niet kan.

   DE PADEN WORDEN GECONTROLEERD. Een plan is pas een voorbereiding als wat
   het noemt er werkelijk staat.
-------------------------------------------------------------------------- */
export const PLAN = Object.freeze({
  Websitebuild: {
    voorbereid: true,
    waar: ['railpack.json', 'scripts/publiek-artefact.mjs'],
    wat: 'provider staticfile met de repowortel als webroot; de exclude-lijst wordt tegen de '
      + 'publieke allowlist gehouden',
    bewijs: 'node scripts/publiek-artefact.mjs',
  },
  API: {
    voorbereid: true,
    waar: ['docs/strategisch-dossier/api-bouwcontract.md', 'api/package.json', 'scripts/release/apibouwpoort.mjs'],
    wat: 'root, installeer- en startcommando, insluitlijst en schrijfdoelen staan in het '
      + 'machineleesbare bouwcontract en worden tegen de modulesluiting gelegd',
    bewijs: 'node scripts/release/apibouwpoort.mjs',
  },
  Database: {
    voorbereid: true,
    waar: ['intelligence/railpack.json', 'intelligence/db/migraties'],
    wat: 'de intelligence-Postgres: postgresql-client-17 in de deploystap, 60 SQL-migraties op '
      + 'schema intel, en INTEL_DB_URL uit de omgeving',
    bewijs: 'node scripts/release/herstelproef.mjs — onderdelen databaseback-up en gegevensherstel',
  },
  Migraties: {
    voorbereid: true,
    waar: ['intelligence/db/migraties', 'intelligence/ops/migratiepoort.mjs'],
    wat: 'genummerde migraties met een poort erover',
    bewijs: 'node intelligence/ops/migratiepoort.mjs',
  },
  /* ==========================================================================
     SCHEDULER EN WORKERS STONDEN HIER OP NIET VOORBEREID MET ALS GROND DAT DE
     HOST EN HET INTERVAL EEN UITROLBESLUIT WAREN. DIE GROND IS GEMETEN ONJUIST.
     --------------------------------------------------------------------------
     Op 5 december 2026 is de bestaande infrastructuur read-only gemeten
     (`node scripts/release/infrastructuur.mjs`, momentopname in
     data/infrastructuur/railway-productie.json). Wat daar staat:

       · vibe-intel-planner draait als CRON-DIENST met schema `0 * * * *`,
         start `npm run planner`, 1 replica, laatste uitrol SUCCESS en een
         volgende run binnen het uur. Host en interval zijn dus geen open
         besluit maar een draaiende instelling.
       · vibe-intel-worker draait als EIGEN DIENST met `npm run worker`,
         1 replica, laatste uitrol SUCCESS.

     EN §9 VAN DE VIERDE OPDRACHT NEEMT HET RESTERENDE BESLUIT WEG: *"Kies
     zelfstandig conservatieve startcapaciteiten en schaalgrenzen. Maak deze
     configureerbaar."* Daarmee is er niets meer te beslissen en alles te
     bereiden; de grenzen staan met hun reden in `CAPACITEIT` van
     scripts/release/productieconfiguratie.mjs.

     DE TWEEDE HELFT VAN DE OUDE SCHEDULERGROND WAS AL VERJAARD. Zij zei dat
     "bevinding 21 (de scheduler heeft geen slot) nog open staat".
     scripts/qa/kritieke-bevindingen.json zet bevinding 21 op OPGELOST met
     scripts/sync/scheduler/test/slot.test.mjs als bewijs. Een grond die een
     opgelost defect aanhaalt, houdt de voorbereiding tegen die hij moest
     bewaken — dat is in deze repository acht keer gebeurd.
     ====================================================================== */
  Scheduler: {
    voorbereid: true,
    waar: ['scripts/sync/scheduler/cli.mjs', 'scripts/sync/scheduler/slot.mjs'],
    wat: 'de servicedefinitie is VOORBEREID naar het patroon dat in hetzelfde Railway-project al '
      + 'draait: een CRON-dienst met `0 * * * *` en één instantie, met SYNC_WERKMAP op een volume '
      + 'in plaats van in de container. Het slot bestaat (neemSlot) zodat twee cycli elkaars stage '
      + 'niet beschadigen',
    bewijs: 'node scripts/release/deploymentplan.mjs --manifest — blok diensten, dienst '
      + 'vibe-acquisitie-scheduler',
  },
  Workers: {
    voorbereid: true,
    waar: ['intelligence/src/cli/worker.ts', 'api/rapport/wachtrij.js'],
    wat: 'twee gemeten feiten, en samen dekken zij deze post. (1) de intelligence-worker draait AL '
      + 'als eigen dienst met één replica. (2) de acquisitiemotor heeft met OPZET geen aparte '
      + 'worker: de rapportagewachtrij zit in het API-proces, met de gelijktijdigheid uit '
      + 'RAPPORT_GELIJKTIJDIG. Dat is precies wat §9 vraagt — geen onnodige vaste '
      + 'infrastructuurkosten — en niet een ontbrekende dienst',
    bewijs: 'node scripts/release/deploymentplan.mjs --manifest — blok diensten',
  },
  Queue: {
    voorbereid: true,
    waar: ['api/rapport/wachtrij.js'],
    wat: 'de rapportagewachtrij zit IN het API-proces met grenzen uit de omgeving '
      + '(RAPPORT_GELIJKTIJDIG); er is met opzet geen externe queue',
    bewijs: 'node scripts/release/herstelproef.mjs — onderdeel wachtrij (§60 Queueherstel)',
  },
  Opslag: {
    voorbereid: true,
    waar: ['api/rapport/opslag.js', '.gitignore'],
    wat: 'de rapportopslag staat BUITEN de repository via RAPPORT_OPSLAG, met .gitignore als '
      + 'derde vangnet',
    bewijs: 'node --test scripts/test/opslagpad.test.mjs',
  },
  'E-mail': {
    voorbereid: true,
    waar: ['api/adapters/mail.js'],
    wat: 'de mailadapter staat standaard in TESTMODUS; er gaat niets naar een echte ontvanger '
      + 'tenzij MAIL_MODUS op live staat',
    bewijs: 'node --test api/test/rapportketen.test.mjs',
  },
  CRM: {
    voorbereid: true,
    waar: ['api/adapters/crm.js'],
    wat: 'de CRM-adapter staat standaard in TESTMODUS (CRM_MODUS), met het eindpunt uit de omgeving',
    bewijs: 'node --test api/test/crm-naad.test.mjs',
  },
  Secrets: {
    voorbereid: true,
    waar: ['docs/RELEASE-VOORWAARDEN.md', 'scripts/release/rotatie.mjs', 'scripts/release/secretaudit.mjs'],
    wat: 'elke sleutel komt uit de omgeving zonder terugval op een vaste waarde, en de rotatie '
      + 'van de beheersleutel heeft een runbook dat tegen de code wordt gemeten',
    bewijs: 'node scripts/release/rotatie.mjs',
  },
  /* ==========================================================================
     MONITORING IS DE ENIGE POST MET EEN `meting`, EN DAT IS GEEN UITZONDERING
     MAAR DE REPARATIE VAN WAT HIER FOUT STOND.
     --------------------------------------------------------------------------
     Deze post droeg `voorbereid: false` als LITERAL, met de grond *"er is geen
     alarmPAD in de acquisitiemotor: niets in api/ verstuurt een melding"*. Die
     grond is op 6 december 2026 nagemeten en onwaar: de modulesluiting van de
     API draagt een alarmmodule, de ingang roept haar aan, en haar bestemming
     komt uit de omgeving. Zie `monitoringStand()` hierboven voor de drie
     eigenschappen en voor wat er met opzet NIET is gemeten.

     EEN LITERAL KAN ZIJN EIGEN GROND NIET TEGENSPREKEN. Dat is de hele reden
     dat deze post nu een meting draagt en geen nieuwe waarde: zou het alarmpad
     verdwijnen, uit de sluiting vallen, zijn aanroeper verliezen of zijn
     bestemming in de code krijgen, dan valt deze post van VOORBEREID terug
     naar NIET VOORBEREID met de reden erbij. Dat is in
     scripts/release/test/deploymentplan.test.mjs met vier negatieve proeven
     vastgelegd.

     WAT ER EXTERN OVERBLIJFT, en dat is geen voorbehoud bij de voorbereiding
     maar de activering zelf: ALARM_ONTVANGER en MAIL_MODUS=live op de
     BESTAANDE Railway-dienst vibe-website-api. Zonder die twee meet de
     alarmwacht wél en verstuurt zij niet — de melding is dan voorbereid met de
     reden erbij, en dat is precies wat §59 van een voorbereiding vraagt.
     Railway-tracing blijft uit: een betaalde laag, en §9 wil onnodige vaste
     kosten voorkomen. */
  Monitoring: {
    meting: monitoringStand,
    waar: ['api/server.js', 'api/rapport/integratiestaat.js'],
  },
  Logging: {
    voorbereid: true,
    waar: ['api/server.js'],
    wat: 'de logcallback verwijdert e-mail, naam en de ondertekende verwijzing voordat er iets '
      + 'wordt afgedrukt, en de doelbindingsweigeringen gaan met veldnaam en zonder waarde mee',
    bewijs: 'node --test api/test/sec47-adversarieel.test.mjs — punt Secrets in logs',
  },
  'Back-ups': {
    voorbereid: true,
    waar: ['scripts/release/herstelproef.mjs', 'intelligence/src/cli/backup.ts'],
    wat: 'per §60-onderdeel een back-up die werkelijk wordt teruggezet, inclusief een pg_dump '
      + 'op een wegwerpcluster',
    bewijs: 'node scripts/release/herstelproef.mjs',
  },
  Herstel: {
    voorbereid: true,
    waar: ['scripts/release/herstelproef.mjs'],
    wat: 'negen onderdelen, elk met een werkelijke beschadiging ertussenin en een negatieve proef',
    bewijs: 'node scripts/release/herstelproef.mjs',
  },
  Rollback: {
    voorbereid: true,
    waar: ['scripts/release/herstelproef.mjs', 'docs/RELEASE-VOORWAARDEN.md'],
    wat: 'de boomtoestand wordt op een KOPIE teruggezet (geen git-handeling, want er werken '
      + 'meerdere sessies), en elke voorwaarde in het releasedocument draagt een terugval',
    bewijs: 'node scripts/release/herstelproef.mjs — onderdeel release-rollback',
  },
});

/* ----------------------------------------------------------------------------
   DE SERVICEDEFINITIE — AFGELEID UIT HET BOUWCONTRACT EN DE SLUITING
-------------------------------------------------------------------------- */
/** De omgevingsvariabelen die de modulesluiting van de API werkelijk leest. */
export function omgevingUitSluiting({ wortel = WORTEL } = {}) {
  const s = moduleSluiting();
  const perVar = new Map();
  for (const rel of s.modules) {
    let tekst;
    try { tekst = readFileSync(join(wortel, rel), 'utf8'); } catch { continue; }
    for (const vorm of [/process\.env\.([A-Z][A-Z0-9_]{2,})/g, /(?:omgeving|env)\.([A-Z][A-Z0-9_]{2,})/g]) {
      for (const m of tekst.matchAll(vorm)) {
        if (!perVar.has(m[1])) perVar.set(m[1], new Set());
        perVar.get(m[1]).add(rel);
      }
    }
  }
  return [...perVar.entries()]
    .map(([naam, modules]) => ({ naam, modules: [...modules].sort() }))
    .sort((a, b) => a.naam.localeCompare(b.naam));
}

/**
 * De servicedefinitie van de API-dienst, als machineleesbaar manifest.
 *
 * GEEN ENKELE WAARDE WORDT HIER BEDACHT: root, installeren en starten komen
 * uit het bouwcontract, de insluitlijst ook, en de omgevingsvariabelen uit de
 * sluiting. Een tweede lijst zou uiteenlopen met de eerste.
 */
export function serviceDefinitie({ wortel = WORTEL } = {}) {
  const c = leesContract();
  const contract = c.contract || c;
  const omgeving = omgevingUitSluiting({ wortel });
  return {
    dienst: 'vibe-acquisitie-api',
    soort: 'node',
    root: contract.root,
    installeren: contract.installeren,
    starten: contract.starten,
    insluiten: contract.insluiten,
    schrijfdoelen: contract.schrijfdoelen,
    gezondheidspad: '/health',
    omgeving: omgeving.map((o) => o.naam),
    /* WAT DIT MANIFEST NIET ZEGT. Dat de hostingpartij zo staat ingesteld is
       van buiten deze repository en hier niet gemeten. */
    niet_gemeten: contract.niet_gemeten,
  };
}

/* ----------------------------------------------------------------------------
   DE VOORBEREIDE DIENSTEN — NAAR HET PATROON DAT AL DRAAIT
   ----------------------------------------------------------------------------
   GEEN ENKELE WAARDE IS HIER BEDACHT. De API-definitie komt uit het
   bouwcontract en de modulesluiting (zie `serviceDefinitie()`). De
   schedulerdefinitie volgt het GEMETEN patroon van vibe-intel-planner — een
   CRON-dienst met `0 * * * *` en één instantie — en haar startcommando is de
   CLI die er al is. De capaciteitsgrenzen komen uit `CAPACITEIT` van
   productieconfiguratie.mjs, zodat er één bron voor die getallen is.

   HET ROLT NIETS UIT. Een dienst aanmaken op Railway is een productiewijziging
   en §18 verbiedt die tijdens de inventarisatie; §5 van de eerste opdracht
   vraagt er een expliciete opdracht voor. `meet()` controleert alleen dat elk
   startcommando naar een bestaand bestand wijst — een definitie die naar een
   script verwijst dat er niet is, is een belofte.
-------------------------------------------------------------------------- */
export function voorbereideDiensten({ wortel = WORTEL } = {}) {
  const api = serviceDefinitie({ wortel });
  return [
    { ...api, soort: 'web', cron: null, instanties: 1, grens_uit: 'Publieke API' },
    {
      dienst: 'vibe-acquisitie-scheduler',
      soort: 'cron',
      root: '.',
      installeren: 'npm ci --prefix api',
      starten: 'node scripts/sync/scheduler/cli.mjs cyclus',
      cron: '0 * * * *',
      instanties: 1,
      gezondheidspad: null,
      omgeving: ['SYNC_WERKMAP', 'RAPPORT_OPSLAG'],
      grens_uit: 'Scheduler',
      waarom_zo: 'hetzelfde patroon als vibe-intel-planner, dat in dit project al als CRON-dienst '
        + 'met `0 * * * *` en één instantie draait. SYNC_WERKMAP hoort op een volume: de '
        + 'standaard is <wortel>/.sync en die verdwijnt bij elke uitrol',
    },
    {
      dienst: 'vibe-intel-worker',
      soort: 'worker',
      root: 'intelligence',
      installeren: '(intelligence/railpack.json)',
      starten: 'npm run worker',
      cron: null,
      instanties: 1,
      gezondheidspad: null,
      omgeving: ['INTEL_DB_URL', 'INTEL_LOG_NIVEAU'],
      grens_uit: 'Workers',
      waarom_zo: 'DEZE DIENST BESTAAT AL EN DRAAIT; de definitie staat hier zodat de uitrol '
        + 'reproduceerbaar is en niet alleen in de Railway-instellingen leeft',
      bestaat_al: true,
    },
  ];
}

/* ========================================================================== */
export function meet({ wortel = WORTEL, opdracht = OPDRACHTPAD, plan = PLAN } = {}) {
  const o = onderdelenUitOpdracht(opdracht);
  if (!o.ok) return { ok: false, waarom: o.waarom, onderdelen: [] };

  const onderdelen = o.namen.map((naam) => {
    if (!Object.hasOwn(plan, naam)) {
      return { naam, in_plan: false, voorbereid: null, gemeten: false, waar: [], ontbrekende_paden: [] };
    }
    const p = plan[naam];
    /* ======================================================================
       EEN POST MET EEN `meting` KRIJGT ZIJN STAND UIT DIE FUNCTIE.
       ----------------------------------------------------------------------
       De uitkomst VULT de post aan en overschrijft hem niet blind: `waar` uit
       het plan blijft staan (die paden worden gekeurd), en wat de meting
       bijdraagt — de gevonden modules, de reden, het bewijs — komt erbovenop.
       Zo kan een post niet stil zijn padcontrole kwijtraken doordat een meting
       een lege lijst teruggeeft.

       DRIETALLIG. `voorbereid: null` uit een meting betekent NIET GEMETEN en
       wordt hier NIET als `false` geteld; hij staat als eigen stand in de
       uitvoer en maakt de poort rood langs `niet_gemeten`. Een meting die
       haar invoer niet kon lezen, is geen bewijs dat de eigenschap weg is.
       ================================================================== */
    let stand = { voorbereid: p.voorbereid === true, wat: p.wat || null, reden: p.reden || null, bewijs: p.bewijs || null };
    let bevindingen = null;
    let extraPaden = [];
    if (typeof p.meting === 'function') {
      const m = p.meting({ wortel });
      stand = {
        voorbereid: m.voorbereid === true ? true : (m.voorbereid === false ? false : null),
        wat: m.wat || p.wat || null,
        reden: m.reden || p.reden || null,
        bewijs: m.bewijs || p.bewijs || null,
      };
      bevindingen = m.bevindingen ?? null;
      extraPaden = Array.isArray(m.waar) ? m.waar : [];
    }
    const paden = [...new Set([...(p.waar || []), ...extraPaden])];
    const ontbrekend = paden.filter((pad) => !existsSync(join(wortel, pad)));
    return {
      naam,
      in_plan: true,
      gemeten: typeof p.meting === 'function',
      voorbereid: stand.voorbereid,
      wat: stand.wat,
      waar: paden,
      bewijs: stand.bewijs,
      reden: stand.reden,
      bevindingen,
      ontbrekende_paden: ontbrekend,
    };
  });

  const buitenHetPlan = onderdelen.filter((x) => !x.in_plan).map((x) => x.naam);
  const vreemd = Object.keys(plan).filter((n) => !o.namen.includes(n));
  const zonderPad = onderdelen.filter((x) => x.ontbrekende_paden.length);
  const zonderReden = onderdelen.filter((x) => x.in_plan && x.voorbereid !== true && !x.reden).map((x) => x.naam);
  const zonderBewijs = onderdelen.filter((x) => x.in_plan && x.voorbereid === true && !x.bewijs).map((x) => x.naam);
  /* NIET GEMETEN IS EEN EIGEN STAND EN GEEN STILLE NUL. Een post waarvan de
     meting haar invoer niet kon lezen, hoort de poort rood te maken: anders
     leest "ik kon het niet nagaan" als "het is niet voorbereid" óf verdwijnt
     hij uit beide tellingen en klopt de som niet meer. */
  const nietGemeten = onderdelen.filter((x) => x.in_plan && x.voorbereid === null).map((x) => x.naam);

  /* ELKE VOORBEREIDE DIENST MOET NAAR EEN BESTAAND SCRIPT WIJZEN. Een
     servicedefinitie met een startcommando dat niets aanroept, is geen
     voorbereiding maar een belofte — precies waar de padcontrole hierboven
     voor is, nu ook voor de startcommando's. */
  const diensten = voorbereideDiensten({ wortel });
  const dienstZonderScript = diensten
    .map((d) => {
      const m = /(?:^|\s)((?:scripts|api|intelligence)\/[\w./-]+\.(?:mjs|js|ts))/.exec(d.starten || '');
      if (!m) return null;
      return existsSync(join(wortel, m[1])) ? null : `${d.dienst}: ${m[1]}`;
    })
    .filter(Boolean);

  return {
    /* DE POORT GAAT NIET OVER "ALLES VOORBEREID", EN NU OOK NIET OVER "NIET
       ALLES VOORBEREID". §59 vraagt voorbereiding waar dat kan; hoeveel dat
       zijn is een UITKOMST en geen eis. Wat zij WEL eist: elk onderdeel heeft
       een toestand, elke toestand heeft een reden of een bewijs, elk genoemd
       pad bestaat, en geen onderdeel staat op NIET GEMETEN. */
    ok: buitenHetPlan.length === 0 && vreemd.length === 0 && zonderPad.length === 0
      && zonderReden.length === 0 && zonderBewijs.length === 0 && dienstZonderScript.length === 0
      && nietGemeten.length === 0,
    totaal: onderdelen.length,
    voorbereid: onderdelen.filter((x) => x.voorbereid === true).length,
    niet_voorbereid: onderdelen.filter((x) => x.voorbereid === false).length,
    niet_gemeten: nietGemeten,
    gemeten_posten: onderdelen.filter((x) => x.gemeten).map((x) => x.naam),
    onderdelen,
    buiten_het_plan: buitenHetPlan,
    plan_noemt_onbekend_onderdeel: vreemd,
    ontbrekende_paden: zonderPad.map((x) => `${x.naam}: ${x.ontbrekende_paden.join(', ')}`),
    zonder_reden: zonderReden,
    zonder_bewijs: zonderBewijs,
    service: serviceDefinitie({ wortel }),
    diensten,
    dienst_zonder_script: dienstZonderScript,
  };
}

/* ---------------------------------------------------------------------- CLI */
const IS_HOOFDMODULE = Boolean(process.argv[1])
  && resolve(process.argv[1]) === resolve(DIT_BESTAND);

if (IS_HOOFDMODULE) {
  if (process.argv.includes('--manifest')) {
    console.log(JSON.stringify({ api: serviceDefinitie(), diensten: voorbereideDiensten() }, null, 2));
    process.exit(0);
  }
  const r = meet();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(r, null, 2));
    process.exit(r.ok ? 0 : 1);
  }
  console.log('');
  console.log('§59 DEPLOYMENTVOORBEREIDING — per onderdeel voorbereid of niet');
  console.log('='.repeat(92));
  console.log('');
  if (r.waarom) { console.log(`  NIET GEMETEN: ${r.waarom}`); process.exit(1); }
  console.log(`  onderdelen in §59   ${r.totaal}`);
  console.log(`  voorbereid          ${r.voorbereid}`);
  console.log(`  NIET voorbereid     ${r.niet_voorbereid}`);
  console.log(`  NIET GEMETEN        ${r.niet_gemeten.length}${r.niet_gemeten.length ? ` — ${r.niet_gemeten.join(', ')}` : ''}`);
  console.log(`  stand uit een METING, niet uit een opgeschreven waarde: ${r.gemeten_posten.join(', ') || 'geen'}`);
  console.log('');
  for (const x of r.onderdelen) {
    if (!x.in_plan) { console.log(`  BUITEN HET PLAN  ${x.naam}`); continue; }
    const stand = x.voorbereid === true ? 'VOORBEREID     '
      : (x.voorbereid === false ? 'NIET VOORBEREID' : 'NIET GEMETEN   ');
    console.log(`  ${stand} ${x.naam}${x.gemeten ? '  [GEMETEN]' : ''}`);
    console.log(`        ${x.voorbereid === true ? x.wat : x.reden}`);
    console.log(`        waar: ${x.waar.join(', ')}`);
    if (x.voorbereid === true) console.log(`        bewijs: ${x.bewijs}`);
    for (const pad of x.ontbrekende_paden) console.log(`        ✖ dit pad bestaat niet: ${pad}`);
  }
  console.log('');
  console.log('  DE SERVICEDEFINITIE, afgeleid uit het bouwcontract en de modulesluiting:');
  const s = r.service;
  console.log(`      dienst        ${s.dienst}`);
  console.log(`      root          ${s.root}`);
  console.log(`      installeren   ${s.installeren}`);
  console.log(`      starten       ${s.starten}`);
  console.log(`      gezondheid    ${s.gezondheidspad}`);
  console.log(`      insluiten     ${s.insluiten.length} regel(s)`);
  console.log(`      omgeving      ${s.omgeving.length} variabele(n)`);
  console.log('');
  console.log(`  DE VOORBEREIDE DIENSTEN (${r.diensten.length}) — niets is uitgerold:`);
  for (const d of r.diensten) {
    console.log(`      ${d.dienst.padEnd(30)} ${d.soort.padEnd(7)} ${d.cron ? `CRON ${d.cron}` : 'doorlopend'}`
      + ` · ${d.instanties} instantie(s)${d.bestaat_al ? ' · BESTAAT AL EN DRAAIT' : ''}`);
    console.log(`      ${' '.repeat(30)} start: ${d.starten}`);
  }
  console.log('      (volledig manifest: node scripts/release/deploymentplan.mjs --manifest)');
  console.log('');
  for (const [kop, lijst] of [
    ['ONDERDEEL BUITEN HET PLAN', r.buiten_het_plan],
    ['PLAN NOEMT EEN ONBEKEND ONDERDEEL', r.plan_noemt_onbekend_onderdeel],
    ['PAD IN HET PLAN DAT NIET BESTAAT', r.ontbrekende_paden],
    ['NIET VOORBEREID ZONDER REDEN', r.zonder_reden],
    ['VOORBEREID ZONDER BEWIJS', r.zonder_bewijs],
    ['ONDERDEEL OP NIET GEMETEN', r.niet_gemeten],
    ['DIENST MET EEN STARTCOMMANDO DAT NIET BESTAAT', r.dienst_zonder_script],
  ]) {
    if (lijst.length) console.log(`  ${kop}: ${lijst.join(' | ')}`);
  }
  console.log('='.repeat(92));
  console.log(r.ok
    ? `UITSLAG = PLAN VOLLEDIG — ${r.voorbereid} van de ${r.totaal} onderdelen voorbereid, `
      + `${r.niet_voorbereid} met een reden, 0 op NIET GEMETEN, elk pad bestaat`
    : 'UITSLAG = PLAN ONVOLLEDIG — zie hierboven');
  console.log('');
  console.log('ER IS NIETS UITGEROLD. §59 vraagt VOORBEREIDEN; de uitrol valt onder §5 en');
  console.log('vraagt een expliciete opdracht. railpack.json is niet gewijzigd.');
  console.log('');
  process.exit(r.ok ? 0 : 1);
}
