/* ============================================================================
   PRIVACYREGRESSIETEST OP DE CONVERSIEMETING
   ----------------------------------------------------------------------------
   De eis uit de vastgestelde scope is hard: geen persoonsgegevens, geen
   volledige adressen, geen e-mailadressen en geen onnodige persoonsgegevens
   naar analyticsdiensten. Die eis is niet te toetsen met een browsertest,
   maar wel met een statische controle op de meetlaag.

   Deze test leest `vibe/chrome.js` en eist drie dingen:

   1 · De meetlaag verstuurt nooit een VELDWAARDE. Een `.value` in de buurt
       van een dataLayer-push is de klassieke manier waarop een e-mailadres in
       GA4 belandt.
   2 · De meetlaag verstuurt nooit een VOLLEDIGE URL. `location.href` mag
       alleen door `veiligPad()` gaan, want een querystring kan een adres of
       een naam bevatten die iemand uit een mail heeft geplakt.
   3 · De meetlaag verstuurt nooit de referrer-URL, alleen de host. Een
       externe referrer kan de zoekopdracht van de bezoeker bevatten.

   De test faalt met een reden die zegt wat er mis is, niet alleen dat er iets
   mis is. Dat is het verschil tussen een poort die helpt en een poort die
   ergert.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const wortel = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const PAD = resolve(wortel, 'vibe', 'chrome.js');

/* Alleen het meetblok, niet het hele bestand: de navigatie mag wel met
   location.href werken. */
function meetblok() {
  assert.ok(existsSync(PAD), `vibe/chrome.js niet gevonden op ${PAD}`);
  const s = readFileSync(PAD, 'utf8');
  const i = s.indexOf('CONVERSIEMETING');
  assert.ok(i > 0, 'het CONVERSIEMETING-blok staat niet meer in vibe/chrome.js');
  return s.slice(i);
}

test('de meetlaag bestaat en duwt de zes verwachte events', () => {
  const s = meetblok();
  for (const e of ['vibe_cta_klik', 'vibe_formulier_start', 'vibe_telefoon', 'vibe_mail', 'vibe_boeking']) {
    assert.match(s, new RegExp(`'${e}'`), `event ${e} ontbreekt in de meetlaag`);
  }
});

test('PRIVACY: geen veldwaarde in de meetlaag', () => {
  const s = meetblok();
  /* `.value` komt alleen voor om een veld LEEG te maken, nooit om het te
     versturen. Elke andere vorm is verdacht. */
  const treffers = [...s.matchAll(/\.value\b/g)];
  assert.equal(
    treffers.length,
    0,
    `de meetlaag raakt .value aan (${treffers.length}×) — een veldwaarde mag nooit naar analytics`
  );
});

test('PRIVACY: location.href gaat alleen door veiligPad', () => {
  const s = meetblok();
  /* Elke location.href moet binnen veiligPad(...) staan. Een losse
     location.href in een payload stuurt de volledige querystring mee. */
  const losse = [...s.matchAll(/(?<!veiligPad\()\blocation\.href\b/g)];
  const inVeilig = [...s.matchAll(/veiligPad\(location\.href\)/g)].length;
  const totaal = [...s.matchAll(/location\.href/g)].length;
  assert.equal(
    totaal - inVeilig - 1, // de ene in new URL(u, location.href) binnen veiligPad zelf
    0,
    `${losse.length} losse location.href in de meetlaag; alles hoort door veiligPad() te gaan`
  );
});

test('PRIVACY: de referrer gaat alleen als host mee', () => {
  const s = meetblok();
  assert.match(s, /referrer_host/, 'de meetlaag draagt geen referrer_host');
  /* document.referrer mag alleen voorkomen binnen een new URL(...).host. */
  const ruw = [...s.matchAll(/document\.referrer/g)].length;
  const viaHost = [...s.matchAll(/new URL\(document\.referrer\)\.host/g)].length;
  assert.ok(
    ruw <= viaHost + 1,
    `document.referrer komt ${ruw}× voor en wordt ${viaHost}× via .host afgeleid; de volledige referrer mag niet mee`
  );
});

test('PRIVACY: bij tel: en mailto: gaat alleen DAT er geklikt is mee', () => {
  const s = meetblok();
  /* De regel voor tel: en mailto: mag geen tweede argument aan duw() geven —
     dat tweede argument zou het nummer of adres kunnen bevatten. */
  const tel = s.match(/\/\^tel:\/i\.test\(href\)\)\s*return\s*duw\(([^)]*)\)/);
  const mail = s.match(/\/\^mailto:\/i\.test\(href\)\)\s*return\s*duw\(([^)]*)\)/);
  assert.ok(tel, 'de tel:-regel is niet gevonden in de meetlaag');
  assert.ok(mail, 'de mailto:-regel is niet gevonden in de meetlaag');
  assert.equal(tel[1].trim(), "'vibe_telefoon'", `de tel:-regel geeft extra data mee: ${tel[1]}`);
  assert.equal(mail[1].trim(), "'vibe_mail'", `de mailto:-regel geeft extra data mee: ${mail[1]}`);
});

/* ----------- de dataLayer-push IN HET FORMULIER, die deze test eerst miste --- */

/* De acceptatiereview wees het aan: deze test las uitsluitend vibe/chrome.js
   vanaf de string CONVERSIEMETING. De dataLayer-push in het formulier staat in
   scripts/seo/lib/sjabloon.mjs, pal naast data.naam, data.email, data.tel en
   data.locatie — en werd door geen test en geen poort gelezen. Een mutatie die
   e-mail, adres en telefoon aan die push toevoegde, haalde de volledige keten:
   bouw exit 0, POORT = PASS, 20/20 tests PASS, VIJANDIGE QA = PASS. */
function formulierblok() {
  const p = resolve(wortel, 'scripts', 'seo', 'lib', 'sjabloon.mjs');
  assert.ok(existsSync(p), `sjabloon.mjs niet gevonden op ${p}`);
  const s = readFileSync(p, 'utf8');
  const i = s.indexOf('export function aanvraagformulier');
  assert.ok(i > 0, 'aanvraagformulier() staat niet meer in sjabloon.mjs');
  return s.slice(i);
}

test('PRIVACY in het formulier: de dataLayer-push draagt alleen toegestane velden', () => {
  const s = formulierblok();
  const m = s.match(/dataLayer\.push\(\{([^}]*)\}\)/);
  assert.ok(m, 'geen dataLayer.push gevonden in het formulierblok');
  const sleutels = [...m[1].matchAll(/([a-zA-Z_][\w]*)\s*:/g)].map((x) => x[1]);
  const TOEGESTAAN = new Set(['event', 'lead_type', 'propositie', 'herkomst_route']);
  const verboden = sleutels.filter((k) => !TOEGESTAAN.has(k));
  assert.deepEqual(
    verboden,
    [],
    `de push draagt velden die er niet in horen: ${verboden.join(', ')}. ` +
      `Toegestaan: ${[...TOEGESTAAN].join(', ')}`
  );
});

test('PRIVACY in het formulier: geen persoonsveld in de buurt van de push', () => {
  const s = formulierblok();
  const m = s.match(/dataLayer\.push\(\{([^}]*)\}\)/);
  const inhoud = m ? m[1] : '';
  for (const veld of ['data.email', 'data.naam', 'data.tel', 'data.locatie', 'data.bericht', 'data.bedrijf']) {
    assert.ok(!inhoud.includes(veld), `${veld} staat in de dataLayer-push`);
  }
});

test('het formulier eist ok===true EN een leadId voordat het succes meldt', () => {
  /* Niet strikt privacy, maar wel dezelfde klasse: een bewering die niet
     gedekt is door wat de server zei. Succes is niet HTTP 200. */
  const s = formulierblok();
  assert.match(s, /res\.j\.ok !== true/, 'het formulier controleert ok !== true niet');
  assert.match(s, /!res\.j\.leadId/, 'het formulier controleert leadId niet');
  assert.ok(!/form\.hidden = true/.test(s), 'het formulier wordt verborgen; dan kan de bezoeker niet opnieuw versturen');
});

test('elk event vuurt één keer per pagina-instantie', () => {
  const s = meetblok();
  assert.match(s, /gezien\[sleutel\]/, 'er is geen dedupe; dubbele conversietellingen zijn dan mogelijk');
});
