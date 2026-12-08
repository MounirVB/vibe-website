#!/usr/bin/env node
/* ============================================================================
   DE TWAALF PAGINAREIZEN — §62 en §63, per zoekintentie en per paginafamilie
   ----------------------------------------------------------------------------
   Gebruik:
     node scripts/browsertest-twaalf.mjs [--snel] [--alleen <pagina>] [--basis <url>]

   WAAROM TWAALF, EN WELKE TWAALF. De opdracht vraagt de volledige keten per
   ZOEKINTENTIE te toetsen, en niet op een voorbeeld. Gemeten over de 395
   aangesloten pagina's zijn er elf verschillende rapportagetypen en zeven
   paginatypen in omloop. Deze twaalf dekken ALLE elf intenties en ALLE zeven
   families; de verdeling staat per reis in de tabel hieronder, met het aantal
   pagina's dat die reis vertegenwoordigt.

   TWEE REIZEN STAAN OP EEN UITGESCHAKELDE VLAG, en dat is met opzet:
   bedrijventerreinrapportage en portefeuillescan staan op `aan: false`, dus
   daar hoort de knop terug te vallen op een propositie die wél geleverd kan
   worden. Een harnas dat alleen actieve vlaggen toetst, mist precies de weg
   waarlangs een belofte kan lekken.

   DE TEMPOGRENS MOET OMHOOG, en dat is geen omzeiling. `api/rapport/aanvraag.js`
   staat op 8 aanvragen per IP en 4 per e-mailadres per 10 minuten. Vierentwintig
   reizen vanaf 127.0.0.1 lopen daar tegenaan; de grens is er voor een publieke
   host en niet voor een harnas. Dit script zet daarom
   RAPPORT_MAX_PER_IP en RAPPORT_MAX_PER_EMAIL op zijn eigen server, en geeft
   elke reis een EIGEN e-mailadres — want met een vast adres hergebruikt de
   keten het bestaande rapport en zijn de reizen niet onafhankelijk.
   ========================================================================== */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

import { REIZEN as TWAALF } from './browsertest/twaalf.mjs';
import { profielVoor } from './browsertest/profielen.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = resolve(HIER, '..');

const argv = process.argv.slice(2);
const vlag = (n, d = null) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };
const heeft = (n) => argv.includes(`--${n}`);
const SNEL = heeft('snel');
const ALLEEN = vlag('alleen');
/* HET VERSLAG MAG IN DE WERKBOOM, DE RAPPORTOPSLAG NIET.

   GEMETEN FOUT, en zij was de mijne. Dit script zette `RAPPORT_OPSLAG` op
   `uitvoer/browserreizen/opslag`, en de ontwikkelserver schrijft daar zijn
   BEHEERSLEUTEL in — met rechten 0600, maar wel in de werkboom. Een `git add
   -A` sleepte vervolgens 243 bestanden mee in commit 23def60: de sleutel, plus
   48 reisrapporten met hun PDF, HTML en JSON.

   Dat is precies waar de kop van scripts/dev-server.mjs voor waarschuwt: "een
   sleutel in een repository is geen sleutel meer: hij staat in elke kloon, in
   elke back-up en in elk opleveringspakket."

   De opslag gaat daarom naar een wegwerpmap buiten de werkboom. Het VERSLAG
   (twaalf-reizen.json) blijft in `uitvoer/`, want dat is een opleveringsartefact
   zonder geheim en zonder persoonsgegevens — alleen paginanamen, families en
   tellingen. */
const UIT = vlag('uit', join(WORTEL, 'uitvoer', 'browserreizen'));
const OPSLAGMAP = vlag('opslag', mkdtempSync(join(tmpdir(), 'vibe-reizen-opslag-')));

/**
 * De twaalf. `dekt` is het aantal aangesloten pagina's met dezelfde
 * (paginatype, rapportagetype) — gemeten uit de classificatie, zodat een reis
 * niet als representatief wordt opgevoerd zonder dat te zijn.
 *
 * DE LIJST STAAT IN `browsertest/twaalf.mjs` en niet hier. Dit script start bij
 * het importeren een server; daardoor was de lijst voor geen enkele andere
 * poort te lezen. `browsertest/veertien.mjs` MEET nu welke van de veertien
 * uitbreidingen van §64 door deze twaalf worden gedekt, in plaats van die
 * dekking te beweren.
 */
const REIZEN = TWAALF.map((r) => ({ ...r }));

/* ---- de dekking per reis, uit de classificatie en niet uit een aanname ---- */
const klas = JSON.parse(readFileSync(join(WORTEL, 'data', 'seo', 'paginaclassificatie.json'), 'utf8'));
const aangesloten = klas.paginas.filter((p) => p.implementatiestatus === 'AANGESLOTEN');
const perUrl = new Map(klas.paginas.map((p) => [p.url, p]));

for (const r of REIZEN) {
  const p = perUrl.get(r.pagina);
  r.bestaat = Boolean(p);
  r.werkelijk_type = p?.rapportagetype ?? null;
  r.werkelijke_familie = p?.paginatype ?? null;
  r.implementatie = p?.implementatiestatus ?? null;
  r.dekt = aangesloten.filter(
    (x) => x.paginatype === r.werkelijke_familie && x.rapportagetype === r.werkelijk_type,
  ).length;
}

/* ---- dekkingscontrole VOORAF: deze twaalf moeten alles dekken ---- */
const alleIntenties = new Set(aangesloten.map((p) => p.rapportagetype));
const alleFamilies = new Set(aangesloten.map((p) => p.paginatype));
const gedekteIntenties = new Set(REIZEN.map((r) => r.werkelijk_type));
const gedekteFamilies = new Set(REIZEN.map((r) => r.werkelijke_familie));
const gemisteIntenties = [...alleIntenties].filter((x) => !gedekteIntenties.has(x));
const gemisteFamilies = [...alleFamilies].filter((x) => !gedekteFamilies.has(x));

console.log('DEKKING VOORAF');
console.log(`  zoekintenties  ${gedekteIntenties.size} van ${alleIntenties.size}`
  + `${gemisteIntenties.length ? ` — GEMIST: ${gemisteIntenties.join(', ')}` : ''}`);
console.log(`  paginafamilies ${gedekteFamilies.size} van ${alleFamilies.size}`
  + `${gemisteFamilies.length ? ` — GEMIST: ${gemisteFamilies.join(', ')}` : ''}`);
console.log(`  samen dekken deze twaalf ${REIZEN.reduce((a, r) => a + r.dekt, 0)} van de ${aangesloten.length} aangesloten pagina's`);
console.log('');

/* ======================================================= de eigen server */
const BEHEERSLEUTEL = randomBytes(36).toString('base64url');
const opslag = OPSLAGMAP;
mkdirSync(opslag, { recursive: true });

const server = spawn('node', [join(WORTEL, 'scripts', 'dev-server.mjs'), '--poort', '0'], {
  cwd: WORTEL,
  env: {
    ...process.env,
    RAPPORT_MAX_PER_IP: '400',
    RAPPORT_MAX_PER_EMAIL: '40',
    RAPPORT_OPSLAG: opslag,
    /* DE BEHEERSLEUTEL WORDT HIER GEZET, en dat is nieuw sinds de interne
       routes achter één grendel hangen. `/api/intern/rapportage/testadapters`
       gaf tot 3 december 2026 de volledige HTML van elk bericht en de velden
       van elke lead terug ZONDER controle; dat gat is gedicht, en wie die
       route wil uitlezen moet nu de sleutel dragen.

       Deze reis start haar eigen server, dus zij kan de sleutel ook zelf
       bepalen. Hij is per run nieuw en bestaat alleen in dit procesgeheugen
       en in dat van het kindproces — hij komt niet op stdout en niet op
       schijf in de repository. */
    RAPPORT_BEHEER_SLEUTEL: BEHEERSLEUTEL,
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let serverUit = '';
server.stdout.on('data', (d) => { serverUit += d.toString(); });
server.stderr.on('data', (d) => { serverUit += d.toString(); });

async function wachtOpPoort() {
  const tot = Date.now() + 30000;
  for (;;) {
    const m = /127\.0\.0\.1:(\d+)/.exec(serverUit);
    if (m) return Number(m[1]);
    if (Date.now() > tot) throw new Error(`de server startte niet:\n${serverUit}`);
    await new Promise((ok) => { const t = setTimeout(ok, 200); t.unref?.(); });
  }
}

/* ============================================================================
   WAT ÉÉN REIS OVER DE COMMERCIËLE OPVOLGING HEEFT GEMETEN — G-d28d3bd4
   ----------------------------------------------------------------------------
   DRIETALLIG, en de derde waarde is de belangrijkste. `null` betekent NIET
   GEMETEN: in `--snel` draait de rapportagekant niet, en dan is er geen lead en
   dus geen opvolging om aan te raken. Zou dat als `false` lezen, dan meldt een
   snelle run een defect dat er niet is; zou het als `true` lezen, dan meldt hij
   dekking die er niet is. Beide zijn in deze boom al eens gebeurd.

   DE UITKOMST KOMT UIT HET REISVERSLAG en niet uit de stdout van het
   kindproces: `browsertest-paginareis.mjs` schrijft per reis een JSON met alle
   stappen, en dat bestand is de bron die niet verschuift als een regel wordt
   geherformuleerd.
   ========================================================================== */
function opvolgingUit(afdrukmap, pagina, mobiel) {
  const pad = join(afdrukmap, `reis${pagina.replace(/\//g, '-')}${mobiel ? '-mobiel' : ''}.json`);
  try {
    const verslag = JSON.parse(readFileSync(pad, 'utf8'));
    const stap = (verslag.stappen || []).find((s) => /opvolg/i.test(s.wat || ''));
    if (!stap) return { gemeten: null, wat: 'de reis raakte de opvolging niet' };
    return {
      /* UITGEVOERD is iets anders dan GROEN. Een vastgelegd bezwaar is een
         geldige uitkomst van de laag en geen uitvoering. */
      gemeten: true,
      uitgevoerd: /verzet de leadfase/.test(stap.wat) && stap.ok === true,
      ok: stap.ok === true,
      wat: `${stap.wat}${stap.extra ? ` — ${stap.extra}` : ''}`,
    };
  } catch {
    return { gemeten: null, wat: 'het reisverslag was niet te lezen' };
  }
}

function draaiReis({ pagina, mobiel, email, basis }) {
  return new Promise((klaar) => {
    /* DE AFDRUKKEN BEWAREN, per reis in een eigen map.

       De paginareis maakt er drie: de bestaande pagina, de aanvraagreis en de
       statusstap met de rapportage. Zonder `--map` landen die in een
       tijdelijke map en zijn zij na de run weg. Deel Q vraagt juist die
       afdrukken — van een bestaande pagina MET de aangesloten CTA, van de
       rapportageflow, en van de mobiele werking.

       Zij gaan in `uitvoer/browserreizen/afdrukken/` en NIET in de
       rapportopslag: die laatste draagt de beheersleutel en hoort buiten de
       werkboom. Zie de toelichting bij OPSLAGMAP. */
    const afdrukmap = join(UIT, 'afdrukken',
      `${pagina.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'wortel'}${mobiel ? '-mobiel' : '-desktop'}`);
    mkdirSync(afdrukmap, { recursive: true });

    const args = [
      join(WORTEL, 'scripts', 'browsertest-paginareis.mjs'),
      '--basis', basis, '--pagina', pagina, '--email', email, '--map', afdrukmap,
      /* De sleutel reist mee, want de paginareis leest de testadapters uit en
         die route hangt sinds 3 december 2026 achter de grendel. */
      '--sleutel', BEHEERSLEUTEL,
    ];
    if (mobiel) args.push('--mobiel');
    if (SNEL) args.push('--snel');
    const k = spawn('node', args, { cwd: WORTEL, stdio: ['ignore', 'pipe', 'pipe'] });
    let uit = '';
    k.stdout.on('data', (d) => { uit += d.toString(); });
    k.stderr.on('data', (d) => { uit += d.toString(); });
    k.on('exit', (code) => {
      const m = /—\s*(\d+)\/(\d+)\s*$/m.exec(uit.trim());
      klaar({
        code,
        geslaagd: m ? Number(m[1]) : 0,
        totaal: m ? Number(m[2]) : 0,
        /* De laatste regel die een stap meldt, zodat een stranding leesbaar is. */
        laatste: (uit.match(/^\s*[✓✗]\s+\d+.*$/gm) || []).slice(-1)[0]?.trim() || '(geen stap gemeld)',
        /* WAT DE REIS OVER DE OPVOLGING HEEFT GEMETEN — G-d28d3bd4.
           Een `17/17` zegt niet of de commerciële opvolging is aangeraakt, en in
           `--snel` wordt de hele rapportagekant niet gedraaid; dan is de laag
           NIET GEMETEN en dat is iets anders dan 'in orde'. Het verslag van deze
           orkestrator is het opleverartefact, dus hoort dat onderscheid hier te
           staan en niet alleen in de losse reisbestanden. */
        opvolging: opvolgingUit(afdrukmap, pagina, mobiel),
        uit,
      });
    });
  });
}

const poort = await wachtOpPoort();
const basis = `http://127.0.0.1:${poort}`;
console.log(`SERVER    ${basis}  (tempogrens op 400/IP en 40/e-mail — zie de kop)`);
console.log('');

const teDoen = ALLEEN ? REIZEN.filter((r) => r.pagina === ALLEEN) : REIZEN;
const uitkomsten = [];
let n = 0;

for (const r of teDoen) {
  for (const mobiel of [false, true]) {
    n += 1;
    const label = `${r.pagina} [${profielVoor({ mobiel }).naam}]`;
    const u = await draaiReis({
      pagina: r.pagina,
      mobiel,
      email: `reis-${n}-${Date.now()}@vibeenergy.nl`,
      basis,
    });
    uitkomsten.push({ ...r, mobiel, ...u });
    const vlagje = u.totaal > 0 && u.geslaagd === u.totaal ? '✓' : '✗';
    console.log(`${vlagje} ${String(n).padStart(2)}/${teDoen.length * 2}  ${label.padEnd(56)} `
      + `${u.geslaagd}/${u.totaal}  ${u.geslaagd === u.totaal ? '' : u.laatste}`);
  }
}

server.kill('SIGTERM');

/* ============================================================== de uitslag */
const volledig = uitkomsten.filter((u) => u.totaal > 0 && u.geslaagd === u.totaal);
console.log('');
console.log(`VOLLEDIG  ${volledig.length} van ${uitkomsten.length} reizen`);

const perFamilie = {};
for (const u of uitkomsten) {
  const k = u.werkelijke_familie || '(onbekend)';
  perFamilie[k] = perFamilie[k] || { goed: 0, totaal: 0 };
  perFamilie[k].totaal += 1;
  if (u.geslaagd === u.totaal && u.totaal > 0) perFamilie[k].goed += 1;
}
console.log('per paginafamilie:');
for (const [k, v] of Object.entries(perFamilie).sort()) {
  console.log(`  ${k.padEnd(14)} ${v.goed}/${v.totaal}`);
}

/* ---- wat deze run over de commerciële opvolging heeft gemeten (G-d28d3bd4) -- */
const opvolgGemeten = uitkomsten.filter((u) => u.opvolging?.gemeten === true);
const opvolgUitgevoerd = opvolgGemeten.filter((u) => u.opvolging.uitgevoerd === true);
console.log('');
console.log(`OPVOLGING ${opvolgUitgevoerd.length} van ${uitkomsten.length} reizen voerden een opvolgactie `
  + `UIT en zagen de leadfase verzetten; ${opvolgGemeten.length - opvolgUitgevoerd.length} kregen een `
  + `vastgelegd bezwaar; ${uitkomsten.length - opvolgGemeten.length} NIET GEMETEN`
  + `${SNEL ? ' (--snel: de rapportagekant draait niet)' : ''}`);

const gestrand = uitkomsten.filter((u) => u.geslaagd !== u.totaal || u.totaal === 0);
if (gestrand.length) {
  console.log('');
  console.log('GESTRAND:');
  for (const u of gestrand) {
    console.log(`  ${u.pagina} [${u.mobiel ? 'mobiel' : 'desktop'}] — ${u.laatste}`);
  }
}

mkdirSync(UIT, { recursive: true });
const verslagpad = join(UIT, 'twaalf-reizen.json');
writeFileSync(verslagpad, `${JSON.stringify({
  _wat: 'De twaalf voorgeschreven paginareizen (§62, §63), desktop en mobiel.',
  snel: SNEL,
  dekking: {
    zoekintenties: { gedekt: gedekteIntenties.size, totaal: alleIntenties.size, gemist: gemisteIntenties },
    paginafamilies: { gedekt: gedekteFamilies.size, totaal: alleFamilies.size, gemist: gemisteFamilies },
    paginas_vertegenwoordigd: REIZEN.reduce((a, r) => a + r.dekt, 0),
    paginas_aangesloten: aangesloten.length,
  },
  volledig: volledig.length,
  /* DE OPVOLGING ALS EIGEN POST IN HET VERSLAG — G-d28d3bd4. Tot deze ronde was
     uit dit artefact niet te lezen of de commerciële opvolging door enige reis
     was aangeraakt; zij was dat niet. */
  opvolging: {
    _wat: 'Per reis: is er een opvolgactie UITGEVOERD en verzette zij de leadfase?',
    uitgevoerd: opvolgUitgevoerd.length,
    met_vastgelegd_bezwaar: opvolgGemeten.length - opvolgUitgevoerd.length,
    niet_gemeten: uitkomsten.length - opvolgGemeten.length,
    van: uitkomsten.length,
  },
  reizen: uitkomsten.map((u) => ({
    pagina: u.pagina, familie: u.werkelijke_familie, intentie: u.werkelijk_type,
    implementatie: u.implementatie, dekt: u.dekt,
    viewport: profielVoor({ mobiel: u.mobiel }).naam,
    geslaagd: u.geslaagd, totaal: u.totaal, laatste: u.laatste,
    opvolging: u.opvolging ?? { gemeten: null, wat: 'geen uitkomst vastgelegd' },
  })),
}, null, 1)}\n`);
console.log('');
console.log(`VERSLAG   ${verslagpad}`);
console.log(`OPSLAG    ${opslag}  (buiten de werkboom; daar staat de beheersleutel)`);
console.log(`AFDRUKKEN ${join(UIT, 'afdrukken')}`);

if (volledig.length !== uitkomsten.length) process.exitCode = 1;
