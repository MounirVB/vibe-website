/* ============================================================================
   GELANDD — de landingscontrole van de uitrol moet OUD van NIEUW onderscheiden
   ----------------------------------------------------------------------------
   Gemeten aanleiding (16 december 2026): de oude stap 6 telde sitemapregels
   en meldde "gelandd na 0s" terwijl de vorige build nog live stond. Deze
   toetsen spelen dat na met een echte git-repo (twee releasecommits) en een
   lokale HTTP-server die eerst de oude en daarna de nieuwe bytes serveert.
   ========================================================================== */
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { gewijzigd, kies, wachtOpLanding, urlVan } from '../gelandd.mjs';

const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim();

function repo() {
  const map = mkdtempSync(join(tmpdir(), 'vibe-gelandd-'));
  git(map, 'init', '-q');
  git(map, 'config', 'user.email', 'toets@example.invalid');
  git(map, 'config', 'user.name', 'toets');
  const schrijf = (pad, inhoud) => { mkdirSync(dirname(join(map, pad)), { recursive: true }); writeFileSync(join(map, pad), inhoud); };
  const commit = (bericht) => { git(map, 'add', '-A'); git(map, 'commit', '-q', '--allow-empty', '-m', bericht); return git(map, 'rev-parse', 'HEAD'); };
  return { map, schrijf, commit, op: () => rmSync(map, { recursive: true, force: true }) };
}

/* Dezelfde vorm als de incidentnacht: de sitemaps hebben evenveel <url>-regels
   in oud en nieuw; alleen titels en een lastmod verschillen. */
const OUD = {
  'sitemap-nationaal.xml': '<urlset><url><loc>/a</loc><lastmod>2026-12-14</lastmod></url></urlset>',
  'index.html': '<title>Oud | Vibe Energy</title>',
  'verplichtingen/eed.html': '<title>EED: 3 criteria uit de regeling z</title>',
  'robots.txt': 'User-agent: *',
};
const NIEUW = {
  ...OUD,
  'sitemap-nationaal.xml': '<urlset><url><loc>/a</loc><lastmod>2026-12-16</lastmod></url></urlset>',
  'index.html': '<title>Nieuw | Vibe Energy</title>',
  'verplichtingen/eed.html': '<title>EED-auditplicht | Vibe Energy</title>',
};

let r; let oud; let nieuw; let gelijk;
let serveer = OUD; let verzoeken = 0;
let server; let basis;

before(async () => {
  r = repo();
  for (const [p, i] of Object.entries(OUD)) r.schrijf(p, i);
  oud = r.commit('release: oud');
  for (const [p, i] of Object.entries(NIEUW)) r.schrijf(p, i);
  nieuw = r.commit('release: nieuw');
  gelijk = r.commit('release: zonder verschil');
  server = createServer((req, res) => {
    verzoeken += 1;
    const pad = decodeURIComponent(new URL(req.url, 'http://x').pathname.slice(1));
    if (!(pad in serveer)) { res.writeHead(404); res.end('niet gevonden'); return; }
    res.writeHead(200); res.end(serveer[pad]);
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  basis = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server?.close(); r?.op(); });

const stil = () => {};
const geenSlaap = async () => {};

describe('de landingscontrole', () => {
  test('de oude telling had hier "gelandd" gezegd: evenveel <url>-regels in oud en nieuw', () => {
    const tel = (s) => (s.match(/<url>/g) || []).length;
    assert.equal(tel(OUD['sitemap-nationaal.xml']), tel(NIEUW['sitemap-nationaal.xml']));
  });

  test('zolang de host de OUDE build serveert, is de nieuwe NIET gelandd', async () => {
    serveer = OUD;
    const u = await wachtOpLanding({ oud, nieuw, basis, pogingen: 3, interval: 0, cwd: r.map, log: stil, slaap: geenSlaap });
    assert.equal(u.gelandd, false, u.reden);
    assert.ok(u.steekproef.includes('sitemap-nationaal.xml'), 'de sitemap hoort vooraan in de steekproef');
  });

  test('zodra de host de NIEUWE build serveert, is hij gelandd — ook halverwege het wachten', async () => {
    serveer = OUD;
    let ronde = 0;
    const omslag = async () => { ronde += 1; if (ronde === 2) serveer = NIEUW; };
    const u = await wachtOpLanding({ oud, nieuw, basis, pogingen: 5, interval: 30, cwd: r.map, log: stil, slaap: omslag });
    assert.equal(u.gelandd, true, u.reden);
    assert.equal(u.na, 60, 'pas in de derde poging serveert de host de nieuwe bytes');
  });

  test('een half uitgerolde build (één bestand nog oud) is NIET gelandd', async () => {
    serveer = { ...NIEUW, 'index.html': OUD['index.html'] };
    const u = await wachtOpLanding({ oud, nieuw, basis, pogingen: 2, interval: 0, cwd: r.map, log: stil, slaap: geenSlaap });
    assert.equal(u.gelandd, false);
  });

  test('een host die niets serveert (404 overal) is NIET gelandd', async () => {
    serveer = {};
    const u = await wachtOpLanding({ oud, nieuw, basis, pogingen: 2, interval: 0, cwd: r.map, log: stil, slaap: geenSlaap });
    assert.equal(u.gelandd, false);
  });

  test('twee commits zonder enig verschil: niets te landen, en dat wordt zo gezegd', async () => {
    verzoeken = 0;
    const u = await wachtOpLanding({ oud: nieuw, nieuw: gelijk, basis, pogingen: 2, interval: 0, cwd: r.map, log: stil, slaap: geenSlaap });
    assert.equal(u.gelandd, true);
    assert.equal(verzoeken, 0, 'zonder verschil valt er niets op te vragen');
    assert.match(u.reden, /verschillen in geen enkel geserveerd bestand/);
  });

  test('wat railpack.json uitsluit, komt niet in de steekproef (de host geeft daar 404)', () => {
    const r2 = repo();
    try {
      r2.schrijf('railpack.json', JSON.stringify({ exclude: ['.github', '.github/**', 'data', 'data/**'] }));
      r2.schrijf('a.html', '1'); r2.schrijf('.github/workflows/x.yml', '1'); r2.schrijf('data/d.json', '1');
      const a = r2.commit('a');
      r2.schrijf('a.html', '2'); r2.schrijf('.github/workflows/x.yml', '2'); r2.schrijf('data/d.json', '2'); r2.schrijf('dataset.html', '2');
      const b = r2.commit('b');
      assert.deepEqual(gewijzigd(a, b, r2.map), ['a.html', 'dataset.html'],
        'alleen de map data/ valt weg, niet een bestand dat toevallig met "data" begint');
    } finally { r2.op(); }
  });

  test('alleen bestaande bestanden: een verwijderd bestand komt niet in de steekproef', () => {
    const r2 = repo();
    try {
      r2.schrijf('weg.html', 'x'); r2.schrijf('blijft.html', 'a');
      const a = r2.commit('a');
      rmSync(join(r2.map, 'weg.html')); r2.schrijf('blijft.html', 'b');
      const b = r2.commit('b');
      assert.deepEqual(gewijzigd(a, b, r2.map), ['blijft.html']);
    } finally { r2.op(); }
  });
});

describe('de steekproef', () => {
  test('is vast: dezelfde invoer geeft dezelfde keuze, sitemaps eerst', () => {
    const paden = ['sitemap-regios.xml', ...Array.from({ length: 100 }, (_, i) => `p${String(i).padStart(3, '0')}.html`), 'sitemap.xml'].sort();
    const k1 = kies(paden);
    assert.deepEqual(k1, kies(paden));
    assert.deepEqual(k1.slice(0, 2), ['sitemap-regios.xml', 'sitemap.xml']);
    assert.equal(k1.length, 6);
    assert.ok(k1.includes('p000.html') && k1.includes('p099.html'), 'eerste en laatste positie horen erbij');
  });

  test('een korte lijst wordt helemaal genomen', () => {
    assert.deepEqual(kies(['a.html', 'b.css']), ['a.html', 'b.css']);
  });

  test('het pad wordt letterlijk en veilig opgevraagd', () => {
    assert.equal(urlVan('https://www.vibeenergy.nl/', 'kennis/kw versus kwh.html'),
      'https://www.vibeenergy.nl/kennis/kw%20versus%20kwh.html');
  });
});
