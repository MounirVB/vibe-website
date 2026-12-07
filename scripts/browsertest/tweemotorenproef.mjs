#!/usr/bin/env node
/* ============================================================================
   DE TWEEMOTORENPROEF — §13, dezelfde URL's door Blink EN Gecko
   ----------------------------------------------------------------------------
     node scripts/browsertest/tweemotorenproef.mjs [--url <u> ...] [--json]
     FIREFOX_PAD=/pad/naar/firefox node scripts/browsertest/tweemotorenproef.mjs

   WAT DEZE PROEF TOEVOEGT AAN `scripts/seo/qa-host.mjs`. Die meet de apex met
   één ECHTE browser, en die meting weerlegde op 3 december 2026 een
   blokkerende releasevoorwaarde (V8): niet de site was stuk, de UA-meting was
   stuk. Maar één motor is één motor. Als Blink 200 geeft en Gecko 403, dan
   weigert de hoster een deel van de bezoekers en zou geen enkele poort hier
   dat zien.

   DRIE UITSPRAKEN, en de derde is waar het om gaat:

     per motor   wat een bezoeker in DIE motor krijgt
     verschil    waar de twee motoren uiteenlopen — per URL, op eindstatus en
                 eindbestemming
     grens       welke motor NIET is gemeten, en waarom precies

   EEN AFWEZIGE MOTOR IS GEEN GESLAAGDE PROEF. Staat Gecko niet op deze
   machine, dan is de uitkomst `GEDEELTELIJK` met de reden erbij en niet
   `PASS`. Dat onderscheid is de hele reden dat deze proef bestaat: de vorige
   stand van zaken was een regel in `qa-host.mjs` die Firefox op drie paden
   zocht, niets vond, en dat als NIET GEMETEN meldde — correct, maar zonder weg
   vooruit.

   EN NOOIT OP EEN USER-AGENT. Elke uitkomst draagt de motornaam die het
   PROTOCOL van de browser zelf gaf (`Browser.getVersion → product` voor CDP,
   `session.new → capabilities.browserName` voor BiDi). Een uitkomst zonder
   zelfverklaring telt niet mee, ook niet als de User-Agent het juiste woord
   bevat. Zie `motoren.mjs`.
   ========================================================================== */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { motorenstandHier, STAND } from './motoren.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const { meetMetMotor, MOBIEL } = await import(join(HIER, '..', 'seo', 'lib', 'echte-browser.mjs'));

const argv = process.argv.slice(2);
const ALS_JSON = argv.includes('--json');
const MOBIELE_RONDE = argv.includes('--mobiel');
const urlsUitArgv = argv.reduce((uit, a, i) => (a === '--url' && argv[i + 1] ? [...uit, argv[i + 1]] : uit), []);
const URLS = urlsUitArgv.length ? urlsUitArgv : ['https://vibeenergy.nl/', 'https://www.vibeenergy.nl/'];

const uit = (s = '') => { if (!ALS_JSON) console.log(s); };

uit('='.repeat(96));
uit('DE TWEEMOTORENPROEF — §13');
uit('='.repeat(96));
uit('');
for (const u of URLS) uit(`  doel  ${u}`);
uit('');

/* ------------------------------------------------------------- 1 · de stand */
const stand = motorenstandHier();
uit('MOTOREN OP DEZE MACHINE');
for (const m of stand) {
  uit(`  ${m.naam.padEnd(9)} ${m.stand.padEnd(13)} ${String(m.protocol).padEnd(15)} ${m.pad || '—'}`);
  uit(`  ${' '.repeat(9)} ${m.waarom}`);
}
uit('');

/* -------------------------------------------------------- 2 · de metingen */
const metingen = [];
for (const m of stand) {
  if (m.stand !== STAND.AANWEZIG) {
    metingen.push({
      motor: m.naam, stand: m.stand, gemeten: false, waarom: m.waarom,
      zelfverklaring: null, urls: [],
    });
    continue;
  }
  try {
    const r = await meetMetMotor(URLS, {
      motor: m.naam,
      browser: m.pad,
      perPagina: 6000,
      ...(MOBIELE_RONDE ? { profiel: MOBIEL } : {}),
    });
    metingen.push({
      motor: m.naam,
      stand: m.stand,
      /* GEMETEN BETEKENT: de browser heeft zich genoemd EN er is geantwoord.
         Een draaiende browser die zich niet noemt, is geen meting van die
         motor — dan weet deze proef niet wie er heeft gemeten. */
      gemeten: Boolean(r.motor?.motor) && r.uitkomsten.some((u) => u.document || u.hops.length),
      waarom: r.motor?.waarom || null,
      zelfverklaring: r.motor,
      urls: r.uitkomsten,
    });
  } catch (e) {
    metingen.push({
      motor: m.naam, stand: m.stand, gemeten: false,
      waarom: `de meting viel om: ${e.message}`, zelfverklaring: null, urls: [],
    });
  }
}

for (const meting of metingen) {
  uit('-'.repeat(96));
  const z = meting.zelfverklaring;
  uit(`MOTOR ${meting.motor}${z?.versie ? ` ${z.versie}` : ''} — ${meting.gemeten ? 'GEMETEN' : 'NIET GEMETEN'}`);
  if (z) {
    uit(`  zelfverklaring: ${z.bron} → ${z.product_uit_protocol || z.browser_naam_uit_protocol || '—'}`);
    if (z.tegenspraak) uit(`  LET OP: ${z.waarom}`);
  }
  if (!meting.gemeten) {
    uit(`  ${meting.waarom}`);
    uit('');
    continue;
  }
  for (const u of meting.urls) {
    uit(`  ${u.url}`);
    for (const h of u.hops) uit(`     omleiding  ${h.status}  →  ${h.naar}   (server=${h.server})`);
    if (u.document) uit(`     document   ${u.document.status}  ${u.document.url}   (server=${u.document.server})`);
    if (!u.hops.length && !u.document) uit(`     GEEN antwoord${u.fout ? ` — ${u.fout}` : ''}`);
  }
  uit('');
}

/* ------------------------------------------------- 3 · waar zij uiteenlopen */
const gemeten = metingen.filter((m) => m.gemeten);
const verschillen = [];
if (gemeten.length >= 2) {
  for (const url of URLS) {
    const perMotor = gemeten.map((m) => ({
      motor: m.motor,
      doc: m.urls.find((u) => u.url === url)?.document || null,
    }));
    const statussen = new Set(perMotor.map((p) => p.doc?.status ?? null));
    const bestemmingen = new Set(perMotor.map((p) => p.doc?.url ?? null));
    if (statussen.size > 1 || bestemmingen.size > 1) {
      verschillen.push({
        url,
        per_motor: perMotor.map((p) => ({ motor: p.motor, status: p.doc?.status ?? null, bestemming: p.doc?.url ?? null })),
        waarom: statussen.size > 1
          ? 'de twee motoren krijgen een ANDERE eindstatus'
          : 'de twee motoren komen op een ANDERE eindbestemming uit',
      });
    }
  }
}

uit('='.repeat(96));
if (gemeten.length < 2) {
  uit(`VERGELIJKING NIET GEMAAKT — ${gemeten.length} van de ${metingen.length} motoren gemeten`);
  uit('  Een vergelijking tussen twee motoren vraagt twee metingen. Met één motor is er');
  uit('  geen uitspraak over motorverschillen, en die leegte is geen bevestiging.');
} else if (!verschillen.length) {
  uit(`GEEN VERSCHIL — ${gemeten.map((m) => m.motor).join(' en ')} geven over ${URLS.length} URL(s)`);
  uit('  dezelfde eindstatus en dezelfde eindbestemming.');
} else {
  uit(`VERSCHIL OVER ${verschillen.length} URL(s)`);
  for (const v of verschillen) {
    uit(`  ${v.url} — ${v.waarom}`);
    for (const p of v.per_motor) uit(`     ${p.motor.padEnd(9)} ${p.status ?? 'geen'}  ${p.bestemming ?? ''}`);
  }
}
uit('');

const nietGemeten = metingen.filter((m) => !m.gemeten);
const oordeel = nietGemeten.length === 0 && !verschillen.length
  ? `PASS — ${gemeten.length}/${metingen.length} motoren, geen verschil`
  : verschillen.length
    ? `BEVINDING — ${verschillen.length} URL(s) waar de motoren uiteenlopen`
    : `GEDEELTELIJK — ${gemeten.length}/${metingen.length} motoren gemeten; `
      + nietGemeten.map((m) => `${m.motor}: ${m.waarom}`).join(' · ');
uit(`EINDOORDEEL TWEEMOTORENPROEF = ${oordeel}`);

if (ALS_JSON) {
  console.log(JSON.stringify({
    doelen: URLS,
    mobiel: MOBIELE_RONDE,
    motoren: stand,
    metingen: metingen.map((m) => ({
      motor: m.motor, stand: m.stand, gemeten: m.gemeten, waarom: m.waarom,
      zelfverklaring: m.zelfverklaring, urls: m.urls,
    })),
    verschillen,
    oordeel,
  }, null, 2));
}

/* `--streng` laat een ontbrekende motor en een verschil beide exitcode 1 geven.
   Zonder die vlag MEET dit script en keurt het niet af — dezelfde verdeling als
   `scripts/qa/schaalbaarheid.mjs`. */
process.exit(argv.includes('--streng') && (nietGemeten.length || verschillen.length) ? 1 : 0);
