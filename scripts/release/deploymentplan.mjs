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

const DIT_BESTAND = fileURLToPath(import.meta.url);
export const WORTEL = resolve(dirname(DIT_BESTAND), '..', '..');
export const OPDRACHTPAD = join(WORTEL, 'docs', 'strategisch-dossier', '01-opdracht-final-completion.md');

/** De zestien onderdelen van §59, uit de opdracht zelf. */
export function onderdelenUitOpdracht(pad = OPDRACHTPAD) {
  if (!existsSync(pad)) return { ok: false, waarom: 'de opdracht staat niet op zijn plek', namen: [] };
  const regels = readFileSync(pad, 'utf8').split('\n');
  const start = regels.findIndex((r) => /^##\s*59\./.test(r));
  if (start === -1) return { ok: false, waarom: 'paragraaf 59 staat niet in de opdracht', namen: [] };
  const rest = regels.slice(start + 1);
  const einde = rest.findIndex((r) => /^##\s/.test(r));
  const namen = (einde === -1 ? rest : rest.slice(0, einde))
    .filter((r) => /^-\s+\S/.test(r))
    .map((r) => r.replace(/^-\s+/, '').replace(/\.\s*$/, '').trim());
  if (!namen.length) return { ok: false, waarom: 'paragraaf 59 draagt geen opsomming', namen: [] };
  return { ok: true, namen };
}

/* ----------------------------------------------------------------------------
   HET PLAN — per §59-onderdeel
   ----------------------------------------------------------------------------
   `voorbereid: true` betekent: de configuratie bestaat en is te zien met het
   commando in `bewijs`. `voorbereid: false` betekent NIET GEDAAN, met de reden
   erbij — en dat is nadrukkelijk geen vinkje.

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
  Scheduler: {
    voorbereid: false,
    waar: ['scripts/sync/scheduler'],
    wat: 'de scheduler draait als CLI en is lokaal operationeel',
    reden: 'er is GEEN servicedefinitie die hem als eigen proces uitrolt. Welke host hem draait '
      + 'en met welk interval, is een uitrolbesluit; en bevinding 21 van de review (de scheduler '
      + 'heeft geen slot) staat nog open — twee cycli naast elkaar beschadigden elkaars stage. '
      + 'Een scheduler zonder slot als dienst uitrollen zou dat defect vermenigvuldigen.',
  },
  Workers: {
    voorbereid: false,
    waar: ['intelligence/src/cli/worker.ts'],
    wat: 'er IS een worker-CLI in de intelligence-laag',
    reden: 'geen servicedefinitie en geen schaalbesluit; hoeveel workers en op welke host is '
      + 'een uitrolbesluit',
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
  Monitoring: {
    voorbereid: false,
    waar: ['api/server.js', 'api/rapport/integratiestaat.js'],
    wat: 'er IS een /health-route en een interne toestandsroute achter de sleutelgrendel',
    reden: 'er is geen externe monitor en geen alarmbestemming. Een alarm vraagt een '
      + 'bestemming (een postbus of een webhook) en die bestaat buiten deze repository; '
      + '§49 verbiedt daarop te wachten, maar het blijft een onderdeel dat NIET is voorbereid.',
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

/* ========================================================================== */
export function meet({ wortel = WORTEL, opdracht = OPDRACHTPAD, plan = PLAN } = {}) {
  const o = onderdelenUitOpdracht(opdracht);
  if (!o.ok) return { ok: false, waarom: o.waarom, onderdelen: [] };

  const onderdelen = o.namen.map((naam) => {
    if (!Object.hasOwn(plan, naam)) {
      return { naam, in_plan: false, voorbereid: null, waar: [], ontbrekende_paden: [] };
    }
    const p = plan[naam];
    const ontbrekend = (p.waar || []).filter((pad) => !existsSync(join(wortel, pad)));
    return {
      naam,
      in_plan: true,
      voorbereid: p.voorbereid === true,
      wat: p.wat || null,
      waar: p.waar || [],
      bewijs: p.bewijs || null,
      reden: p.reden || null,
      ontbrekende_paden: ontbrekend,
    };
  });

  const buitenHetPlan = onderdelen.filter((x) => !x.in_plan).map((x) => x.naam);
  const vreemd = Object.keys(plan).filter((n) => !o.namen.includes(n));
  const zonderPad = onderdelen.filter((x) => x.ontbrekende_paden.length);
  const zonderReden = onderdelen.filter((x) => x.in_plan && !x.voorbereid && !x.reden).map((x) => x.naam);
  const zonderBewijs = onderdelen.filter((x) => x.in_plan && x.voorbereid && !x.bewijs).map((x) => x.naam);

  return {
    /* DE POORT GAAT NIET OVER "ALLES VOORBEREID". §59 vraagt voorbereiding
       waar dat kan, en drie onderdelen kunnen aantoonbaar niet zonder een
       uitrolbesluit. Wat zij WEL eist: elk onderdeel heeft een toestand, elke
       toestand heeft een reden of een bewijs, en elk genoemd pad bestaat. */
    ok: buitenHetPlan.length === 0 && vreemd.length === 0 && zonderPad.length === 0
      && zonderReden.length === 0 && zonderBewijs.length === 0,
    totaal: onderdelen.length,
    voorbereid: onderdelen.filter((x) => x.voorbereid === true).length,
    niet_voorbereid: onderdelen.filter((x) => x.voorbereid === false).length,
    onderdelen,
    buiten_het_plan: buitenHetPlan,
    plan_noemt_onbekend_onderdeel: vreemd,
    ontbrekende_paden: zonderPad.map((x) => `${x.naam}: ${x.ontbrekende_paden.join(', ')}`),
    zonder_reden: zonderReden,
    zonder_bewijs: zonderBewijs,
    service: serviceDefinitie({ wortel }),
  };
}

/* ---------------------------------------------------------------------- CLI */
const IS_HOOFDMODULE = Boolean(process.argv[1])
  && resolve(process.argv[1]) === resolve(DIT_BESTAND);

if (IS_HOOFDMODULE) {
  if (process.argv.includes('--manifest')) {
    console.log(JSON.stringify(serviceDefinitie(), null, 2));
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
  console.log('');
  for (const x of r.onderdelen) {
    if (!x.in_plan) { console.log(`  BUITEN HET PLAN  ${x.naam}`); continue; }
    console.log(`  ${x.voorbereid ? 'VOORBEREID     ' : 'NIET VOORBEREID'} ${x.naam}`);
    console.log(`        ${x.voorbereid ? x.wat : x.reden}`);
    console.log(`        waar: ${x.waar.join(', ')}`);
    if (x.voorbereid) console.log(`        bewijs: ${x.bewijs}`);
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
  console.log('      (volledig manifest: node scripts/release/deploymentplan.mjs --manifest)');
  console.log('');
  for (const [kop, lijst] of [
    ['ONDERDEEL BUITEN HET PLAN', r.buiten_het_plan],
    ['PLAN NOEMT EEN ONBEKEND ONDERDEEL', r.plan_noemt_onbekend_onderdeel],
    ['PAD IN HET PLAN DAT NIET BESTAAT', r.ontbrekende_paden],
    ['NIET VOORBEREID ZONDER REDEN', r.zonder_reden],
    ['VOORBEREID ZONDER BEWIJS', r.zonder_bewijs],
  ]) {
    if (lijst.length) console.log(`  ${kop}: ${lijst.join(' | ')}`);
  }
  console.log('='.repeat(92));
  console.log(r.ok
    ? `UITSLAG = PLAN VOLLEDIG — ${r.voorbereid} van de ${r.totaal} onderdelen voorbereid, `
      + `${r.niet_voorbereid} met een reden, elk pad bestaat`
    : 'UITSLAG = PLAN ONVOLLEDIG — zie hierboven');
  console.log('');
  console.log('ER IS NIETS UITGEROLD. §59 vraagt VOORBEREIDEN; de uitrol valt onder §5 en');
  console.log('vraagt een expliciete opdracht. railpack.json is niet gewijzigd.');
  console.log('');
  process.exit(r.ok ? 0 : 1);
}
