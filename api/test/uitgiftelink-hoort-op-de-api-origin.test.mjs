/* ============================================================================
   DE RAPPORTAGELINK IN DE MAIL WEES NAAR EEN DODE HOST
   ----------------------------------------------------------------------------
   GEMETEN DEFECT, 8 december 2026, en het stond al in productie — het is geen
   gevolg van een wijziging maar iets wat nooit was nagemeten.

   `rapportageBericht()` in api/adapters/mail.js bouwde zijn knop als
   `PUBLIEKE_BASIS + link`, en `link` is het pad uit `maakVerwijzing()`:
   `/r/<id>?t=<vervalt>&s=<handtekening>`. Op de productiedienst staat
   PUBLIEKE_BASIS op https://www.vibeenergy.nl — de STATISCHE host. De
   uitgifteroute hangt daar niet; zij staat in api/server.js onder
   `app.use("/", uitgifteRoutes)`, dus op de API-dienst. Read-only nagemeten:

     https://www.vibeenergy.nl/r/proef                           404, text/html
     https://vibe-website-api-production.up.railway.app/r/proef  404, maar MET
       het eigen antwoord van de route ("Deze verwijzing klopt niet")

   De eerste 404 komt van de statische host — `railpack.json` sluit `api/**`
   uit de bouwcontext en `scripts/publiek-artefact.mjs` levert nul bestanden
   onder api/ uit. De tweede bewijst dat de route op de API-origin leeft.
   Iedere verstuurde rapportagemail wees dus naar een dode link, en de
   ontvanger kreeg de 404-pagina van de website in plaats van zijn rapportage.

   WAT DEZE SUITE MEET, en waarom in vier gevallen en niet in één:

     1 MET UITGIFTE_BASIS wint die waarde — de link staat op de API-origin.
     2 ZONDER UITGIFTE_BASIS valt hij terug op PUBLIEKE_BASIS. Dat is het oude
       gedrag, en de terugval hoort zichtbaar hetzelfde te zijn: een omgeving
       die de nieuwe variabele nog niet kent, mag niet stil van gedrag
       veranderen.
     3 EEN AFSLUITENDE SLASH WORDT AFGEKNIPT. Het pad begint zelf met een
       slash; `https://api.example/` plus `/r/x` zou `//r/x` geven, en dat is
       een ander pad. De handtekening is over het id gezet en niet over het
       pad, dus de route zou weigeren met een melding over de verwijzing en
       niemand zou zien dat het de slash was.
     4 PUBLIEKE_BASIS BLIJFT DE WEBSITE voor alles wat er WEL hoort. Deze
       suite leest dat niet uit mail.js maar uit crm.js, waar `page_url` van de
       lead eruit komt: als iemand later besluit PUBLIEKE_BASIS "maar gewoon"
       op de API-origin te zetten, hoort die lead niet mee te verhuizen.
   ========================================================================== */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
const API = resolve(HIER, '..');

/** Het ondertekende pad zoals `maakVerwijzing()` het teruggeeft. */
const PAD = '/r/proefid?t=1799999999&s=abcdef0123456789';

/**
 * Laadt de mailadapter met een VERSE modulecache, zodat de constanten die hij
 * bij het importeren uit de omgeving leest, de hier gezette waarden krijgen.
 *
 * `import()` met een cache-brekende zoekreeks en niet `require`: dit is een
 * ES-module. Zonder die zoekreeks zou de tweede aanroep de eerste constanten
 * hergebruiken en zou deze hele suite één omgeving meten in plaats van vier.
 */
async function metOmgeving(omgeving) {
  const vorig = {};
  for (const naam of ['UITGIFTE_BASIS', 'PUBLIEKE_BASIS']) {
    vorig[naam] = process.env[naam];
    if (omgeving[naam] === undefined) delete process.env[naam];
    else process.env[naam] = omgeving[naam];
  }
  try {
    const mod = await import(`${join(API, 'adapters', 'mail.js')}?t=${Math.random().toString(36).slice(2)}`);
    return mod;
  } finally {
    for (const naam of ['UITGIFTE_BASIS', 'PUBLIEKE_BASIS']) {
      if (vorig[naam] === undefined) delete process.env[naam];
      else process.env[naam] = vorig[naam];
    }
  }
}

/** De href uit de knop "Open uw rapportage". */
function linkUit(html) {
  const m = html.match(/<a href="([^"]+)"/);
  return m ? m[1].replace(/&amp;/g, '&') : null;
}

test('1 · met UITGIFTE_BASIS staat de link op de API-origin', async () => {
  const { rapportageBericht } = await metOmgeving({
    UITGIFTE_BASIS: 'https://vibe-website-api-production.up.railway.app',
    PUBLIEKE_BASIS: 'https://www.vibeenergy.nl',
  });
  const b = rapportageBericht({ naam: 'Proef', titel: 'Proefpand', link: PAD, status: 'GEREED' });
  assert.equal(
    linkUit(b.html),
    `https://vibe-website-api-production.up.railway.app${PAD}`,
    'de rapportagelink hoort op de origin te staan waar /r/ werkelijk wordt geserveerd'
  );
  assert.ok(
    !b.html.includes('https://www.vibeenergy.nl/r/'),
    'de website-origin hoort NIET meer voor een uitgiftepad te staan'
  );
});

test('2 · zonder UITGIFTE_BASIS valt hij terug op PUBLIEKE_BASIS', async () => {
  const { rapportageBericht } = await metOmgeving({
    UITGIFTE_BASIS: undefined,
    PUBLIEKE_BASIS: 'https://www.vibeenergy.nl',
  });
  const b = rapportageBericht({ naam: 'Proef', titel: 'Proefpand', link: PAD, status: 'GEREED' });
  assert.equal(
    linkUit(b.html),
    `https://www.vibeenergy.nl${PAD}`,
    'de terugval hoort het oude gedrag te zijn, zodat een omgeving zonder de nieuwe variabele '
    + 'niet stil verandert'
  );
});

test('3 · een afsluitende slash wordt afgeknipt, want het pad begint er zelf met een', async () => {
  const { rapportageBericht } = await metOmgeving({
    UITGIFTE_BASIS: 'https://api.voorbeeld.test/',
    PUBLIEKE_BASIS: 'https://www.vibeenergy.nl',
  });
  const b = rapportageBericht({ naam: 'Proef', titel: 'Proefpand', link: PAD, status: 'GEREED' });
  assert.equal(linkUit(b.html), `https://api.voorbeeld.test${PAD}`);
  assert.ok(
    !linkUit(b.html).includes('//r/'),
    'een dubbele slash maakt van /r/<id> een ander pad, en de handtekening staat op het id'
  );
});

test('4 · zonder link staat er geen knop, en geen kale host', async () => {
  const { rapportageBericht } = await metOmgeving({
    UITGIFTE_BASIS: 'https://api.voorbeeld.test',
    PUBLIEKE_BASIS: 'https://www.vibeenergy.nl',
  });
  const b = rapportageBericht({ naam: 'Proef', titel: 'Proefpand', link: null, status: 'GEREED' });
  assert.equal(linkUit(b.html), null, 'zonder pad hoort er geen knop te staan');
  assert.ok(
    !b.html.includes('https://api.voorbeeld.test'),
    'een link zonder pad zou een knop naar de kale API-host opleveren'
  );
});

test('5 · PUBLIEKE_BASIS blijft de WEBSITE voor de bronpagina van de lead', () => {
  /* GEEN IMPORT MAAR DE BRON, en met opzet: api/adapters/crm.js bouwt
     `page_url` uit PUBLIEKE_BASIS, en deze toets hoort te breken zodra iemand
     die regel naar UITGIFTE_BASIS verlegt. De bronpagina van een lead is de
     pagina waar de bezoeker stond, en dat is de website — niet de API. */
  const crm = readFileSync(join(API, 'adapters', 'crm.js'), 'utf8');
  assert.ok(
    /page_url:\s*pagina\s*\|\|\s*`\$\{process\.env\.PUBLIEKE_BASIS[^`]*`/.test(crm),
    'page_url hoort uit PUBLIEKE_BASIS te komen; een lead verwijst naar de website en niet naar '
    + 'de API-origin'
  );
  assert.ok(
    !crm.includes('UITGIFTE_BASIS'),
    'de CRM-adapter hoort de uitgiftebasis niet te kennen; die hoort alleen bij de ondertekende '
    + '/r/-paden'
  );
});
