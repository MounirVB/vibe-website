/* ============================================================================
   TOETSEN — DE HERKOMST VAN HET ENTITEITREGISTER IS NA TE METEN
   ----------------------------------------------------------------------------
   Het register is een KOPIE van `docs/seo-geo-strategy/datasets/entiteiten.csv`,
   een bestand dat niet in deze werkboom op schijf staat. Het `_herkomst`-blok
   beweert daar dingen over, en op 2026-11-30 was één van die beweringen onwaar:
   "gecommit: NEE" terwijl de CSV in commit bde1b2a zat, een voorouder van de in
   datzelfde blok genoemde HEAD. Dat draaide de sturing voor de hoofdsessie om.

   Deze toetsen meten het na. Zij draaien read-only en veranderen niets.

   ZIJ ZIJN VOORWAARDELIJK, EN DAT STAAT HIER BENOEMD. De branch is ongepusht;
   op een andere machine of na het opruimen van die branch is het git-object
   onbereikbaar. Dan wordt deze toets OVERGESLAGEN met de reden erbij, en niet
   groen gemeld — een overslag die zich als PASS voordoet is erger dan geen
   toets. Wat ALTIJD wordt getoetst, is de interne samenhang van het blok zelf.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

import { entiteitregister, ENTITEITREGISTERPAD, ADVIES, WORTEL } from '../entiteiten.mjs';

const reg = entiteitregister();
const H = reg._herkomst;

/** git read-only in deze werkboom; `null` als het commando niet lukt. */
function git(...args) {
  try {
    return execFileSync('git', ['-C', WORTEL, ...args], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

/** De sha die `_herkomst.gecommit` bij naam noemt. */
const COMMIT = (H.gecommit.match(/\b[0-9a-f]{40}\b/) || [])[0];
const BLOBPAD = `${H.head}:${H.bestand}`;

/* ------------------------------------------- 1 · het blok is intern samenhangend */

test('het herkomstblok noemt alle velden die een lezer nodig heeft', () => {
  for (const veld of [
    'bestand', 'worktree', 'branch', 'head', 'gecommit', 'gepusht',
    'in_deze_werkboom', 'bereikbaar_vanuit_fase0', 'naad', 'gelezen_op',
    'meetwijze', 'commitstaat_gemeten_met',
  ]) {
    assert.ok(H[veld], `_herkomst.${veld} ontbreekt`);
  }
  assert.match(H.head, /^[0-9a-f]{40}$/, 'head is geen volledige sha');
  assert.ok(COMMIT, 'gecommit noemt geen volledige commit-sha, dus is de bewering niet na te meten');
});

test('elke rij draagt een advies dat de poort kent, en de telling sluit', () => {
  const geldig = new Set([ADVIES.BOUWEN, ADVIES.PROEF, ADVIES.UITSTELLEN, ADVIES.AFWIJZEN]);
  const tel = {};
  for (const a of reg.adviezen) {
    assert.ok(a.naam, 'een rij zonder naam');
    assert.ok(geldig.has(a.advies), `${a.naam}: onbekend advies ${a.advies}`);
    tel[a.advies] = (tel[a.advies] || 0) + 1;
  }
  assert.deepEqual(tel, reg._telling, '_telling klopt niet met de rijen');
  assert.equal(new Set(reg.adviezen.map((a) => a.naam)).size, reg.adviezen.length,
    'een naam komt twee keer voor; adviesVoor() pakt dan stil de eerste');
});

/* ------------------------------------ 2 · de commitbewering tegen de werkelijkheid */

test('de bewering over de commitstaat klopt met wat git nu zegt', (t) => {
  const type = git('cat-file', '-t', COMMIT);
  if (type !== 'commit') {
    t.skip(`OVERGESLAGEN, NIET GROEN: commit ${COMMIT?.slice(0, 7)} is in deze objectdatabase `
      + 'onbereikbaar (git cat-file -t gaf geen "commit"). De branch is ongepusht, dus dit is op '
      + 'een andere machine of na opruimen van die branch te verwachten. De bewering in '
      + '_herkomst.gecommit is hiermee NIET nagemeten.');
    return;
  }

  /* gecommit: JA — en de genoemde commit is een voorouder van de genoemde HEAD. */
  assert.match(H.gecommit, /^JA\b/, '_herkomst.gecommit zegt niet JA terwijl de commit bestaat');
  const voorouder = (() => {
    try {
      execFileSync('git', ['-C', WORTEL, 'merge-base', '--is-ancestor', COMMIT, H.head],
        { stdio: 'ignore' });
      return true;
    } catch { return false; }
  })();
  assert.ok(voorouder, `${COMMIT.slice(0, 7)} is geen voorouder van ${H.head.slice(0, 7)}`);

  /* gepusht: NEE — geen remote branch bevat die HEAD. */
  const remotes = git('branch', '-r', '--contains', H.head);
  if (remotes === null) {
    assert.match(H.gepusht, /^NEE\b/);
  } else if (remotes === '') {
    assert.match(H.gepusht, /^NEE\b/, 'geen remote bevat deze HEAD, maar het blok zegt niet NEE');
  } else {
    assert.doesNotMatch(H.gepusht, /^NEE\b/,
      `_herkomst.gepusht zegt NEE maar deze remotes bevatten de HEAD: ${remotes}`);
  }

  /* in_deze_werkboom: NEE — en dat is te zien aan de branch van deze werkboom. */
  const hier = git('rev-parse', '--abbrev-ref', 'HEAD');
  assert.notEqual(hier, H.branch,
    'deze werkboom staat op de onderzoeksbranch; dan is de hele omweg onnodig en hoort '
    + '_herkomst.in_deze_werkboom te worden bijgewerkt');
});

/* --------------------------- 3 · de rijen zijn werkelijk die van de CSV */

/** Minimale RFC4180-lezer: komma als scheiding, dubbele aanhalingstekens. */
function csvRijen(tekst) {
  const rijen = [];
  let veld = '';
  let rij = [];
  let inQuote = false;
  for (let i = 0; i < tekst.length; i++) {
    const c = tekst[i];
    if (inQuote) {
      if (c === '"') {
        if (tekst[i + 1] === '"') { veld += '"'; i += 1; } else inQuote = false;
      } else veld += c;
      continue;
    }
    if (c === '"') { inQuote = true; continue; }
    if (c === ',') { rij.push(veld); veld = ''; continue; }
    if (c === '\n') { rij.push(veld); rijen.push(rij); rij = []; veld = ''; continue; }
    if (c === '\r') continue;
    veld += c;
  }
  if (veld !== '' || rij.length) { rij.push(veld); rijen.push(rij); }
  return rijen;
}

test('elke rij in het register staat met hetzelfde advies in de bron-CSV', (t) => {
  let csv;
  try {
    csv = execFileSync('git', ['-C', WORTEL, 'show', BLOBPAD], {
      encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    t.skip(`OVERGESLAGEN, NIET GROEN: \`git show ${BLOBPAD}\` lukt niet, dus de CSV is hier niet `
      + 'bereikbaar. De rijen zijn daarmee NIET tegen de bron gelegd. Zie _herkomst.naad.');
    return;
  }

  const rijen = csvRijen(csv);
  const kop = rijen[0];
  const iNaam = kop.indexOf('naam');
  const iAdvies = kop.indexOf('advies');
  assert.ok(iNaam >= 0 && iAdvies >= 0, 'de CSV heeft geen kolom naam of advies meer');

  const uitCsv = new Map(rijen.slice(1).map((r) => [r[iNaam], r[iAdvies]]));
  assert.equal(uitCsv.size, reg.adviezen.length,
    `de CSV heeft ${uitCsv.size} rijen en het register ${reg.adviezen.length}`);

  const afwijkend = [];
  for (const a of reg.adviezen) {
    if (!uitCsv.has(a.naam)) { afwijkend.push(`${a.naam}: staat niet in de CSV`); continue; }
    if (uitCsv.get(a.naam) !== a.advies) {
      afwijkend.push(`${a.naam}: register ${a.advies}, CSV ${uitCsv.get(a.naam)}`);
    }
  }
  assert.deepEqual(afwijkend, [], 'de kopie wijkt af van de bron');
});

test('het register op schijf is geldige JSON met precies de vijf overgenomen velden', () => {
  const ruw = JSON.parse(readFileSync(ENTITEITREGISTERPAD, 'utf8'));
  for (const a of ruw.adviezen) {
    assert.deepEqual(
      Object.keys(a).sort(),
      ['advies', 'klasse', 'commercieel', 'naam', 'zoekvraag_oordeel'].sort(),
      `${a.naam}: andere velden dan de vijf die _toelichting belooft`
    );
  }
});
