/* ============================================================================
   PROBLEEMKIEZER — plaatsing en markup
   ----------------------------------------------------------------------------
   Toetst de regels uit scripts/seo/plaats-kiezer.mjs: na de hero op gewone
   pagina's, na de tweede sectie op plekpagina's, nergens op /contact, en
   idempotent. Plus de keten: de stap staat na de integratie en vóór de
   sitemap, anders haalt elke ketenrun de kiezer weer weg.
   ============================================================================ */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { plaatsKiezer, verwijderKiezer, eindVanSectie, isPlekpagina, isRedactioneel, isDerdeSectie } from '../plaats-kiezer.mjs';
import { probleemkiezer, PROBLEMEN, KIEZER_MARKER_BEGIN } from '../lib/kiezer.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

const pagina = (secties) => `<!doctype html><html><head><script src="/vibe/chrome.js" defer></script></head><body>
<main id="hoofdinhoud">
${secties.map((s) => `  <section id="${s}"><h2>${s}</h2></section>`).join('\n')}
</main></body></html>`;

const kiezerNa = (html) => {
  const i = html.indexOf(KIEZER_MARKER_BEGIN);
  assert.ok(i > -1, 'de kiezer is niet geplaatst');
  return [...html.slice(0, i).matchAll(/<section id="([^"]+)"/g)].map((m) => m[1]);
};

test('gewone pagina: de kiezer staat direct na de hero', () => {
  for (const rel of ['over-ons.html', 'index.html', 'oplossing-netcongestie.html']) {
    const uit = plaatsKiezer(pagina(['hero', 'een', 'twee']), rel);
    assert.deepEqual(kiezerNa(uit), ['hero'], rel);
  }
});

test('oplossingen, doelgroepen, de kennisbank en kennisartikelen: de kiezer is de derde sectie', () => {
  for (const rel of ['netcongestie.html', 'systeem-energieopslag.html', 'energy-hubs.html', 'industrie-logistiek.html',
    'industrie-residentieel.html', 'sectoren.html', 'kennis.html', 'kennis/peak-shaving.html']) {
    assert.ok(isDerdeSectie(rel), rel);
    const uit = plaatsKiezer(pagina(['hero', 'een', 'twee', 'verwant', 'slot']), rel);
    assert.deepEqual(kiezerNa(uit), ['hero', 'een'], rel);
    assert.equal(plaatsKiezer(uit, rel), uit, `${rel}: idempotent`);
  }
});

test('projecten: onder het overzicht; projectpagina: onder voor en na', () => {
  const lijst = `<!doctype html><html><head><script src="/vibe/chrome.js" defer></script></head><body>
<main id="hoofdinhoud">
  <section id="hero"><h2>hero</h2></section>
  <section id="intro"><h2>intro</h2></section>
  <section id="alle"><h2>Alle</h2><div><section id="x"></section></div><article><h2 class="ve-proj__t">A</h2></article></section>
  <section id="slot"><h2>slot</h2></section>
</main></body></html>`;
  assert.deepEqual(kiezerNa(plaatsKiezer(lijst, 'projecten.html')), ['hero', 'intro', 'alle', 'x']);
  const project = lijst.replace('class="ve-proj__t"', 'class="ve-vn"');
  assert.deepEqual(kiezerNa(plaatsKiezer(project, 'project-hedin-alkmaar.html')), ['hero', 'intro', 'alle', 'x']);
  // zonder het kenmerk valt hij terug op direct na de hero
  assert.deepEqual(kiezerNa(plaatsKiezer(pagina(['hero', 'een']), 'project-x.html')), ['hero']);
});

test('redactionele pagina: de kiezer staat na het artikel, vóór "verwant"', () => {
  for (const rel of ['nieuws.html', 'nieuws/x.html']) {
    assert.ok(isRedactioneel(rel), rel);
    const uit = plaatsKiezer(pagina(['hero', 'een', 'twee', 'verwant', 'slot']), rel);
    assert.deepEqual(kiezerNa(uit), ['hero', 'een', 'twee'], rel);
    assert.equal(plaatsKiezer(uit, rel), uit, `${rel}: idempotent`);
    assert.equal(verwijderKiezer(uit), pagina(['hero', 'een', 'twee', 'verwant', 'slot']), rel);
  }
  const zonder = plaatsKiezer(pagina(['hero', 'een', 'slot']), 'nieuws/x.html');
  assert.deepEqual(kiezerNa(zonder), ['hero', 'een']);
});

test('plekpagina: de kiezer staat na de tweede sectie', () => {
  for (const rel of ['regios/groningen/pekela.html', 'regios/groningen.html', 'regios.html', 'bedrijventerreinen/pekela/west.html', 'netbeheerders/enexis.html', 'transportvormen/gto-liander.html']) {
    assert.ok(isPlekpagina(rel), `${rel} hoort een plekpagina te zijn`);
    const uit = plaatsKiezer(pagina(['hero', 'antwoord', 'profiel']), rel);
    assert.deepEqual(kiezerNa(uit), ['hero', 'antwoord'], rel);
  }
});

test('geen kiezer op /contact, de juridische pagina\'s en pagina\'s zonder chrome', () => {
  for (const rel of ['contact.html', 'privacy.html', '404.html', 'algemene-voorwaarden.html', 'cookiebeleid.html']) {
    assert.ok(!plaatsKiezer(pagina(['hero', 'een']), rel).includes(KIEZER_MARKER_BEGIN), rel);
  }
  const zonderChrome = pagina(['hero', 'een']).replace('/vibe/chrome.js', '/iets-anders.js');
  assert.ok(!plaatsKiezer(zonderChrome, 'kennis/x.html').includes(KIEZER_MARKER_BEGIN));
});

test('idempotent: een tweede run verandert niets, en weghalen geeft het origineel terug', () => {
  const origineel = pagina(['hero', 'een', 'twee']);
  const een = plaatsKiezer(origineel, 'kennis/x.html');
  assert.equal(plaatsKiezer(een, 'kennis/x.html'), een);
  assert.equal(verwijderKiezer(een), origineel);
});

test('een geneste sectie telt niet als het einde van de buitenste', () => {
  const html = '<main><section id="a"><section id="b"></section></section><section id="c"></section></main>';
  assert.equal(eindVanSectie(html, 1), html.indexOf('<section id="c"'));
});

test('zonder JavaScript is elke kaart een werkende link naar de agenda', () => {
  const html = probleemkiezer();
  const links = [...html.matchAll(/<a class="kz-kaart" href="([^"]+)" data-kiezer-keuze="([a-z]+)"/g)];
  assert.equal(links.length, PROBLEMEN.length);
  for (const [, href, id] of links) assert.equal(href, `/contact?probleem=${id}#plan`);
  assert.ok(readFileSync(join(WORTEL, 'contact.html'), 'utf8').includes('id="plan"'),
    'de kaarten wijzen naar /contact#plan; dat anker moet op /contact bestaan');
});

test('de keten zet de kiezer na de integratie en vóór sitemap en audit', () => {
  const bouw = readFileSync(join(WORTEL, 'scripts', 'seo', 'bouw.mjs'), 'utf8');
  const stap = (naam) => bouw.indexOf(`naam: '${naam}'`);
  assert.ok(stap('plaats-kiezer') > stap('integreer-conversie'));
  assert.ok(stap('plaats-kiezer') < stap('sitemap'));
  assert.ok(stap('plaats-kiezer') < stap('audit'));
});

test('chrome.js laadt kiezer.js alleen waar de kiezer staat', () => {
  const chrome = readFileSync(join(WORTEL, 'vibe', 'chrome.js'), 'utf8');
  assert.match(chrome, /querySelector\('\[data-kiezer\]'\)[\s\S]{0,200}\/vibe\/kiezer\.js/);
});
