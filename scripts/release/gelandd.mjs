#!/usr/bin/env node
/* ============================================================================
   GELANDD — staat DEZE build live, en niet de vorige?
   ----------------------------------------------------------------------------
   Gebruik (stap 6 van .github/workflows/uitrol.yml):
     node scripts/release/gelandd.mjs --oud <tip> --nieuw <releasecommit>
          --basis https://www.vibeenergy.nl [--pogingen 40] [--interval 30]

   WAT HIER MIS WAS, GEMETEN OP 16 DECEMBER 2026. Stap 6 telde de <url>-regels
   van de twee live sitemaps en vergeleek die met de gebouwde boom. Na de
   merge van #126 meldde zij "gelandd na 0s: 109 + 2205" terwijl de site nog
   de build van 15 december serveerde (etag dnlde2fulh4w-ypt); de nieuwe build
   stond pas ruim een minuut later live. De productievalidatie van stap 7
   draaide daardoor op de OUDE build en werd groen. Een telling van routes
   onderscheidt twee builds alleen als er routes bij of af komen — bij de
   meeste uitrollen dus niet, en een deploy die nooit landt, zou zo net zo
   goed "gelandd" heten.

   WAT DEZE STAP NU BEWIJST. De releasecommit is een fast-forward op de vorige
   tip, dus `git diff oud nieuw` noemt precies de bestanden waarin de twee
   builds verschillen. Uit die lijst kiest dit script een vaste steekproef en
   wacht tot de live site voor ELK van die bestanden byte voor byte de
   NIEUWE inhoud serveert (sha256 van de respons tegen die van het blob in de
   releasecommit). Pas dan heet de build gelandd.

     - Vaste keuze, geen toeval: de sitemaps eerst als zij veranderd zijn, en
       verder bestanden op gelijk verdeelde posities in de gesorteerde lijst.
       Een steekproef die elke ronde anders is, maakt een rode ronde
       onreproduceerbaar.
     - Het pad wordt letterlijk opgevraagd (/contact.html, /index.html):
       de statische host serveert het bestand onder zijn eigen naam, dus de
       vergelijking hangt niet af van de route-afleiding.
     - Verschillen de twee commits in GEEN enkel bestand, dan is er niets dat
       kan landen of niet landen; dat wordt zo gemeld en geldt als gelandd.
       Dat is geen gat: dezelfde bytes zijn dezelfde site.

   Uitvoer: `gelandd=ja|nee` naar $GITHUB_OUTPUT als die bestaat; exitcode 0
   bij gelandd, 1 bij niet gelandd, 2 bij een onbruikbare invoer.
   ========================================================================== */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const STEEKPROEF = 6;

/* WAT DE HOST NIET SERVEERT, TELT NIET MEE. railpack.json sluit mappen als
   .github, data en scripts uit; die staan wél in de releaseboom maar geven
   live 404. Gemeten bij de eerste proef op productie (16 december 2026):
   `.github/workflows/uitrol.yml` belandde in de steekproef en hield de
   landing eeuwig op 5/6. De lijst wordt gelezen uit de NIEUWE releasecommit,
   dus zij is altijd die van de build die moet landen. */
export function uitgesloten(commit, cwd = process.cwd()) {
  try {
    const j = JSON.parse(execFileSync('git', ['show', `${commit}:railpack.json`], { cwd, encoding: 'utf8' }));
    return (Array.isArray(j.exclude) ? j.exclude : []).map((e) => String(e).replace(/\/\*\*$/, '').replace(/\/+$/, ''));
  } catch {
    return [];
  }
}

export function wordtGeserveerd(pad, uitsluiting) {
  return !uitsluiting.some((e) => pad === e || pad.startsWith(`${e}/`));
}

/** De GESERVEERDE bestanden die in `nieuw` bestaan en verschillen van `oud`. */
export function gewijzigd(oud, nieuw, cwd = process.cwd()) {
  const uit = execFileSync('git', ['diff', '--name-only', '--no-renames', '--diff-filter=d', '-z', oud, nieuw],
    { cwd, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const uitsluiting = uitgesloten(nieuw, cwd);
  return uit.split('\0').filter(Boolean).filter((p) => wordtGeserveerd(p, uitsluiting)).sort();
}

/** Vaste steekproef: eerst de sitemaps, dan gelijk verdeelde posities. */
export function kies(paden, n = STEEKPROEF) {
  const voorkeur = paden.filter((p) => /^sitemap[^/]*\.xml$/.test(p));
  const rest = paden.filter((p) => !voorkeur.includes(p));
  const plekken = Math.max(0, n - voorkeur.length);
  const gekozen = [];
  if (plekken > 0 && rest.length) {
    if (rest.length <= plekken) gekozen.push(...rest);
    else {
      for (let i = 0; i < plekken; i += 1) {
        const p = rest[Math.round((i * (rest.length - 1)) / Math.max(1, plekken - 1))];
        if (!gekozen.includes(p)) gekozen.push(p);
      }
    }
  }
  return [...voorkeur.slice(0, n), ...gekozen];
}

export function sha(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

export function verwachteHash(commit, pad, cwd = process.cwd()) {
  return sha(execFileSync('git', ['cat-file', 'blob', `${commit}:${pad}`], { cwd, maxBuffer: 256 * 1024 * 1024 }));
}

export function urlVan(basis, pad) {
  return `${basis.replace(/\/+$/, '')}/${pad.split('/').map(encodeURIComponent).join('/')}`;
}

async function liveHash(url) {
  try {
    const r = await fetch(url, {
      cache: 'no-store',
      headers: { 'cache-control': 'no-cache', pragma: 'no-cache' },
      signal: AbortSignal.timeout(30_000),
    });
    if (!r.ok) return { status: r.status, hash: null };
    return { status: r.status, hash: sha(Buffer.from(await r.arrayBuffer())) };
  } catch (e) {
    return { status: 0, hash: null, fout: e.message };
  }
}

/**
 * Wacht tot elke gekozen url de nieuwe bytes serveert.
 * @returns {Promise<{gelandd: boolean, na: number, steekproef: string[], reden: string}>}
 */
export async function wachtOpLanding({ oud, nieuw, basis, pogingen = 40, interval = 30, cwd = process.cwd(), log = console.log, slaap }) {
  const wacht = slaap || ((s) => new Promise((r) => setTimeout(r, s * 1000)));
  const paden = gewijzigd(oud, nieuw, cwd);
  if (!paden.length) {
    const reden = `${oud.slice(0, 12)} en ${nieuw.slice(0, 12)} verschillen in geen enkel geserveerd bestand; er is niets dat kan landen.`;
    log(reden);
    return { gelandd: true, na: 0, steekproef: [], reden };
  }
  const steekproef = kies(paden);
  const verwacht = new Map(steekproef.map((p) => [p, verwachteHash(nieuw, p, cwd)]));
  log(`${paden.length} gewijzigde geserveerde bestanden tussen ${oud.slice(0, 12)} en ${nieuw.slice(0, 12)}; steekproef van ${steekproef.length}:`);
  for (const p of steekproef) log(`  ${p}  verwacht ${verwacht.get(p).slice(0, 12)}`);

  for (let i = 0; i < pogingen; i += 1) {
    const uitslag = await Promise.all(steekproef.map(async (p) => ({ p, ...(await liveHash(urlVan(basis, p))) })));
    const mis = uitslag.filter((u) => u.hash !== verwacht.get(u.p));
    if (!mis.length) {
      const reden = `gelandd na ${i * interval}s: ${steekproef.length}/${steekproef.length} bestanden serveren de nieuwe bytes`;
      log(reden);
      return { gelandd: true, na: i * interval, steekproef, reden };
    }
    log(`poging ${i + 1}/${pogingen}: ${steekproef.length - mis.length}/${steekproef.length} nieuw · nog oud of onbereikbaar: `
      + mis.map((u) => `${u.p} (${u.status}${u.hash ? ` ${u.hash.slice(0, 12)}` : ''})`).join(', '));
    if (i < pogingen - 1) await wacht(interval);
  }
  const reden = `de nieuwe build staat na ${pogingen * interval}s niet live`;
  return { gelandd: false, na: pogingen * interval, steekproef, reden };
}

function arg(naam, standaard = null) {
  const i = process.argv.indexOf(`--${naam}`);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : standaard;
}

const isCli = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isCli) {
  const oud = arg('oud');
  const nieuw = arg('nieuw');
  const basis = arg('basis');
  const pogingen = Number(arg('pogingen', '40'));
  const interval = Number(arg('interval', '30'));
  if (!oud || !nieuw || !basis || !(pogingen > 0) || !(interval >= 0)) {
    console.error('gebruik: gelandd.mjs --oud <sha> --nieuw <sha> --basis <url> [--pogingen n] [--interval s]');
    process.exit(2);
  }
  const u = await wachtOpLanding({ oud, nieuw, basis, pogingen, interval });
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `gelandd=${u.gelandd ? 'ja' : 'nee'}\n`);
  if (!u.gelandd) console.log(`::error::${u.reden}.`);
  process.exit(u.gelandd ? 0 : 1);
}
