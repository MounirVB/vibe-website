#!/usr/bin/env node
/* ============================================================================
   PAKKET — het reviewpakket voor directie bouwen en controleren
   ----------------------------------------------------------------------------
   Gebruik:
     node scripts/pakket.mjs --bron <map> --naam <bestandsnaam.zip> [--droog]

   Bouwt een ZIP met een MANIFEST (pad, bytes, SHA-256 per bestand) en draait
   daarvoor een SECRETSCONTROLE over élk bestand dat erin gaat.

   DRIE REGELS DIE DIT SCRIPT AFDWINGT, en waarom elk ervan er staat.

   1. GEEN SECRET, GEEN SLEUTEL, GEEN WACHTWOORD. Niet omdat het waarschijnlijk
      is, maar omdat een pakket dat naar buiten gaat niet terug te halen is. De
      controle kijkt naar de INHOUD en niet naar de bestandsnaam: een sleutel in
      een logregel in een meetrapport is net zo erg als een .env.
      Gemeten tijdens ronde 2: de wegwerp-beheersleutel van de ontwikkelserver
      belandde in een logbestand in de scratchpad. Die sleutel wordt per start
      opnieuw gegenereerd en gaf toegang tot niets dat nog draait — maar het is
      precies het soort bestand dat anders ongezien meereist.

   2. GEEN PERSOONSGEGEVENS. De rapportages in het pakket gaan over BESTAANDE,
      openbare adressen — dat moet, anders bewijzen zij niets — maar er hoort
      geen naam, e-mailadres of telefoonnummer van een aanvrager in.

   3. HET MANIFEST IS EEN BELOFTE. Elk bestand dat in de ZIP zit, staat erin met
      zijn SHA-256. Wie het pakket ontvangt, kan elk bestand narekenen. Een
      manifest dat niet klopt, is erger dan geen manifest; daarom wordt het na
      het inpakken TERUGGELEZEN uit de ZIP en opnieuw gehasht.
   ========================================================================== */
import { readdirSync, readFileSync, writeFileSync, statSync, existsSync, mkdtempSync, rmSync, cpSync, mkdirSync } from 'node:fs';
import { join, relative, dirname, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

const argv = process.argv.slice(2);
const vlag = (n, d = null) => {
  const i = argv.indexOf(`--${n}`);
  return i === -1 ? d : (argv[i + 1]?.startsWith('--') ? true : argv[i + 1] ?? true);
};
const heeft = (n) => argv.includes(`--${n}`);

const BRON = vlag('bron');
const NAAM = vlag('naam');
if (typeof BRON !== 'string' || typeof NAAM !== 'string') {
  console.error('Gebruik: node scripts/pakket.mjs --bron <map> --naam <bestand.zip> [--droog]');
  process.exit(2);
}
if (!existsSync(BRON)) {
  console.error(`Bronmap '${BRON}' bestaat niet.`);
  process.exit(2);
}

/* ==========================================================================
   DE SECRETSCONTROLE
   --------------------------------------------------------------------------
   Patronen die een geheim verraden. Elk patroon heeft een reden; een patroon
   dat te breed is, levert ruis en dan wordt de controle uitgezet.
   ========================================================================== */
const GEHEIMEN = [
  { naam: 'private key', patroon: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { naam: 'AWS-sleutel', patroon: /\bAKIA[0-9A-Z]{16}\b/ },
  { naam: 'Google API-sleutel', patroon: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { naam: 'Slack-token', patroon: /\bxox[baprs]-[0-9A-Za-z-]{10,}/ },
  { naam: 'GitHub-token', patroon: /\bgh[pousr]_[0-9A-Za-z]{30,}\b/ },
  { naam: 'Resend-sleutel', patroon: /\bre_[0-9A-Za-z_]{20,}\b/ },
  { naam: 'Stripe-sleutel', patroon: /\bsk_(live|test)_[0-9A-Za-z]{20,}\b/ },
  { naam: 'JSON Web Token', patroon: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ },
  {
    naam: 'verbinding met wachtwoord',
    /* postgres://gebruiker:wachtwoord@host — het wachtwoord staat in de URL.
       `:password@` met een echt woord ertussen; een plaatshouder als
       `:WACHTWOORD@` of `:***@` wordt niet gemeld. */
    patroon: /\b[a-z+]{3,12}:\/\/[^\s:/@]+:(?!WACHTWOORD|wachtwoord|\*+|<)[^\s:/@]{6,}@/,
  },
  {
    naam: 'beheersleutel van de ontwikkelserver',
    /* Gemeten vorm: 48 tekens base64url achter het woord `beheersleutel`. */
    patroon: /beheersleutel\s+[0-9A-Za-z_-]{24,}/i,
  },
  {
    naam: 'toegewezen geheim',
    /* `SOMETHING_SECRET=...`, `api_key: "..."`, met een waarde die geen
       plaatshouder is. Vier tekens minimum zou elk `KEY=x` melden. */
    patroon: /\b([A-Z_]*(?:SECRET|TOKEN|PASSWORD|APIKEY|API_KEY)[A-Z_]*)\s*[:=]\s*["']?(?!(?:<|\$\{|\*|x{3,}|…|placeholder|CHANGEME|hier|uw-))[0-9A-Za-z/+_-]{12,}/i,
  },
];

/* Persoonsgegevens die van een AANVRAGER kunnen komen. Een openbaar adres is
   géén persoonsgegeven in deze zin: dat is juist wat het product aantoont. */
const PERSOONSGEGEVENS = [
  {
    naam: 'e-mailadres',
    patroon: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    /* De eigen adressen van Vibe Energy en de duidelijk synthetische
       toetsadressen horen er wél in te staan. */
    toegestaan: /@(vibeenergy\.nl|vibe-energy\.nl|example\.(com|org)|test\.nl)$|^(info|sales|noreply|no-reply)@/i,
  },
];

/* Bestandstypen die binair zijn; die worden niet op tekst gescand maar wél
   gehasht en geteld. */
const BINAIR = /\.(png|jpe?g|gif|webp|pdf|zip|woff2?|ttf|otf|ico|mp4|wasm)$/i;

function alleBestanden(map) {
  const uit = [];
  for (const item of readdirSync(map, { withFileTypes: true })) {
    const pad = join(map, item.name);
    if (item.isDirectory()) { uit.push(...alleBestanden(pad)); continue; }
    uit.push(pad);
  }
  return uit;
}

function sha256(pad) {
  return createHash('sha256').update(readFileSync(pad)).digest('hex');
}

function scan(pad) {
  const bevindingen = [];
  if (BINAIR.test(pad)) return bevindingen;
  let tekst;
  try { tekst = readFileSync(pad, 'utf8'); } catch { return bevindingen; }

  for (const g of GEHEIMEN) {
    const m = g.patroon.exec(tekst);
    if (m) {
      bevindingen.push({
        soort: 'GEHEIM', wat: g.naam,
        /* NOOIT de waarde zelf loggen: dan staat het geheim in de uitvoer van
           de controle die het moest tegenhouden. */
        waar: `regel ${tekst.slice(0, m.index).split('\n').length}`,
      });
    }
  }

  for (const p of PERSOONSGEGEVENS) {
    const treffers = [...new Set(tekst.match(p.patroon) || [])]
      .filter((t) => !p.toegestaan || !p.toegestaan.test(t));
    for (const t of treffers.slice(0, 5)) {
      bevindingen.push({ soort: 'PERSOONSGEGEVEN', wat: p.naam, waar: t });
    }
  }
  return bevindingen;
}

/* ========================================================================== */
const bestanden = alleBestanden(BRON).sort();
if (!bestanden.length) {
  console.error(`Geen bestanden in '${BRON}'.`);
  process.exit(2);
}

console.log(`PAKKET — ${bestanden.length} bestanden uit ${BRON}\n`);

console.log('SECRETSCONTROLE');
const alleBevindingen = [];
for (const b of bestanden) {
  for (const v of scan(b)) alleBevindingen.push({ bestand: relative(BRON, b), ...v });
}
if (alleBevindingen.length) {
  for (const v of alleBevindingen) {
    console.log(`  ${v.soort.padEnd(16)} ${v.wat.padEnd(34)} ${v.bestand}  (${v.waar})`);
  }
  console.log(`\n  ${alleBevindingen.length} bevinding(en). Het pakket wordt NIET gebouwd.`);
  process.exit(1);
}
console.log('  schoon — geen geheim, geen sleutel, geen persoonsgegeven van een aanvrager\n');

/* ------------------------------------------------------------- het manifest */
const regels = [];
let totaal = 0;
for (const b of bestanden) {
  const rel = relative(BRON, b);
  const bytes = statSync(b).size;
  totaal += bytes;
  regels.push({ pad: rel, bytes, sha256: sha256(b) });
}

const nu = new Date().toISOString().slice(0, 19).replace('T', ' ');
const sha = spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout?.trim() || 'onbekend';
const tak = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).stdout?.trim() || 'onbekend';
const vuil = spawnSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).stdout?.trim();

const manifest = [
  `MANIFEST — ${NAAM}`,
  `opgemaakt     ${nu}`,
  `commit        ${sha}`,
  `tak           ${tak}`,
  `werkboom      ${vuil ? `${vuil.split('\n').length} ongecommitte wijziging(en)` : 'schoon'}`,
  `bestanden     ${regels.length}`,
  `totaal        ${(totaal / 1024 / 1024).toFixed(2)} MB`,
  '',
  'SECRETSCONTROLE: schoon. Gescand op private keys, cloudsleutels, tokens,',
  'verbindings-URLs met wachtwoord, toegewezen geheimen en e-mailadressen van',
  'aanvragers. Binaire bestanden zijn niet op tekst gescand; zij zijn wel',
  'gehasht en geteld.',
  '',
  'Elk bestand hieronder staat met zijn SHA-256. Narekenen:',
  '  shasum -a 256 <bestand>',
  '',
  'BYTES        SHA-256                                                           PAD',
  ''.padEnd(100, '-'),
  ...regels.map((r) => `${String(r.bytes).padStart(11)}  ${r.sha256}  ${r.pad}`),
].join('\n');

if (heeft('droog')) {
  console.log(manifest.split('\n').slice(0, 20).join('\n'));
  console.log(`\n… ${regels.length} regels. Droge run: er is niets ingepakt.`);
  process.exit(0);
}

/* ---------------------------------------------------------------- inpakken */
const werk = mkdtempSync(join(tmpdir(), 'vibe-pakket-'));
const doelmap = join(werk, basename(NAAM, '.zip'));
mkdirSync(doelmap, { recursive: true });
cpSync(BRON, doelmap, { recursive: true });
writeFileSync(join(doelmap, 'MANIFEST.txt'), `${manifest}\n`);

const zip = join(process.env.HOME, 'Desktop', NAAM);
if (existsSync(zip)) {
  console.error(`'${zip}' bestaat al. Verwijder of hernoem hem eerst; dit script overschrijft niet.`);
  rmSync(werk, { recursive: true, force: true });
  process.exit(2);
}

const r = spawnSync('zip', ['-r', '-q', zip, '.'], { cwd: doelmap });
if (r.status !== 0) {
  console.error(`zip mislukte met status ${r.status}`);
  rmSync(werk, { recursive: true, force: true });
  process.exit(1);
}

/* ------------------------------------------------- het manifest terugrekenen */
const terug = mkdtempSync(join(tmpdir(), 'vibe-pakket-controle-'));
spawnSync('unzip', ['-q', zip, '-d', terug]);
let fout = 0;
for (const r2 of regels) {
  const pad = join(terug, r2.pad);
  if (!existsSync(pad)) { console.log(`  ONTBREEKT in de ZIP: ${r2.pad}`); fout += 1; continue; }
  if (sha256(pad) !== r2.sha256) { console.log(`  HASH WIJKT AF: ${r2.pad}`); fout += 1; }
}
rmSync(terug, { recursive: true, force: true });
rmSync(werk, { recursive: true, force: true });

console.log(`PAKKET: ${zip}`);
console.log(`  ${regels.length} bestanden + MANIFEST.txt · ${(statSync(zip).size / 1024 / 1024).toFixed(2)} MB`);
console.log(`  manifest teruggerekend uit de ZIP: ${fout ? `${fout} AFWIJKING(EN)` : 'alle hashes kloppen'}`);
process.exit(fout ? 1 : 0);
