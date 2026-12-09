/* ============================================================================
   TOETS — HET AANLEVERBLOK STAAT NAAST BEIDE UITKOMSTEN (§46, §64, ACC-04)
   ----------------------------------------------------------------------------
   WAAROM DEZE TOETS NAAST DE BROWSERREIS STAAT. De gegevensupload is in
   `scripts/browsertest-paginareis.mjs` als echte reis gemeten: een bestand in
   het bestandsveld, HTTP 201 van de route, en de lijst die de route daarna
   TERUGGEEFT. Maar die reis loopt over de uitkomst GEREED, en `MAG_AANLEVEREN`
   in api/rapport/index.js is `{GEREED, ONVOLDOENDE_DATA}`.

   DE TWEEDE UITKOMST IS JUIST DE BELANGRIJKSTE. "Zonder verbruik is er geen
   terugverdientijd" is precies de reden waarom een rapportage leeg blijft; een
   aanleverknop die dan niet verschijnt, ontbreekt in het enige geval waarin
   hij het meest doet. Die uitkomst is in een browserreis niet af te dwingen
   zonder een adres te verzinnen dat gegarandeerd te weinig oplevert — en zo'n
   adres is een pin die bij de eerste databron-update omvalt.

   WAT HIER DAN WEL WORDT GEMETEN, en het is structuur en geen tekst:

   1 · `#uploadblok` staat NIET binnen `#status-klaar`. Stond hij daar — en dat
       was de eerste opzet — dan is hij bij ONVOLDOENDE_DATA onzichtbaar,
       ongeacht wat de JavaScript doet.
   2 · BEIDE uitkomstfuncties starten de aanlevering. Eén van de twee is geen
       halve dekking maar een dichte deur.
   3 · De pagina draagt GEEN tweede lijst met toegestane soorten of een eigen
       bytegrens. Die zou achter de route aan gaan lopen en de bezoeker iets
       toestaan wat daarna wordt geweigerd.

   DE BRON WORDT ZONDER COMMENTAAR GELEZEN. De toelichting boven het blok legt
   uit waarom het naast beide uitkomsten staat — met die woorden erin. Een
   poort die zijn eigen beschrijving leest, meet niets.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { zonderCommentaar } from '../../qa/statisch.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const lees = (p) => readFileSync(join(WORTEL, p), 'utf8');

/* HTML-commentaar kent `zonderCommentaar()` niet — die functie is voor
   JavaScript. Hier staat de HTML-variant, met dezelfde reden: de toelichting
   boven het blok mag de meting niet vullen. */
const zonderHtmlCommentaar = (bron) => bron.replace(/<!--[\s\S]*?-->/g, ' ');

const HTML = zonderHtmlCommentaar(lees('aanvraag/index.html'));
const JS = zonderCommentaar(lees('aanvraag/aanvraag.js'));

/** De inhoud van één element met een id, zonder genest element met die id. */
function blokVan(bron, id) {
  const start = bron.indexOf(`id="${id}"`);
  if (start === -1) return null;
  const open = bron.lastIndexOf('<', start);
  let i = bron.indexOf('>', start) + 1;
  let diepte = 1;
  const soort = /<\s*([a-z0-9]+)/i.exec(bron.slice(open))?.[1];
  if (!soort) return null;
  const tag = new RegExp(`<\\s*(/?)${soort}\\b`, 'gi');
  tag.lastIndex = i;
  for (;;) {
    const m = tag.exec(bron);
    if (!m) return bron.slice(open);
    diepte += m[1] ? -1 : 1;
    if (diepte === 0) return bron.slice(open, m.index);
    i = tag.lastIndex;
  }
}

describe('het aanleverblok staat naast BEIDE uitkomsten', () => {
  test('het blok bestaat', () => {
    assert.ok(HTML.includes('id="uploadblok"'), 'er is geen aanleverblok in het formulier');
  });

  test('het staat NIET binnen de GEREED-uitkomst', () => {
    const klaar = blokVan(HTML, 'status-klaar');
    assert.ok(klaar, 'de GEREED-uitkomst is niet te vinden');
    assert.equal(klaar.includes('id="uploadblok"'), false,
      'het aanleverblok staat binnen #status-klaar en is dan onzichtbaar bij ONVOLDOENDE_DATA');
  });

  test('het staat ook niet binnen de lege uitkomst', () => {
    const leeg = blokVan(HTML, 'status-leeg');
    assert.ok(leeg, 'de lege uitkomst is niet te vinden');
    assert.equal(leeg.includes('id="uploadblok"'), false);
  });

  test('het staat wél binnen dezelfde stap als beide uitkomsten', () => {
    /* Anders zou het blok ergens anders op de pagina hangen en zou het ook
       zichtbaar zijn vóór er een rapportage is. */
    /* DE SECTIE EN NIET DE STAPTELLER. `data-stap="klaar"` staat twee keer in
       deze pagina: op het bolletje in de stapteller bovenaan én op de sectie
       zelf. De eerste treffer is de teller, en die draagt niets. */
    const stap = HTML.slice(HTML.indexOf('<section class="aa-stap" data-stap="klaar"'));
    const eind = stap.indexOf('</section>');
    const inhoud = stap.slice(0, eind === -1 ? undefined : eind);
    assert.ok(inhoud.includes('id="uploadblok"'));
    assert.ok(inhoud.includes('id="status-klaar"'));
    assert.ok(inhoud.includes('id="status-leeg"'));
  });
});

describe('beide uitkomstfuncties starten de aanlevering', () => {
  const lichaamVan = (naam) => {
    const i = JS.indexOf(`function ${naam}(`);
    if (i === -1) return null;
    return JS.slice(i, i + 1600);
  };

  /* ════════════════════════════════════════════════════════════════════════
     DEZE TOETS EISTE ÉÉN SPELLING, EN DE REPARATIE KOOS EEN ANDERE
     ------------------------------------------------------------------------
     Hier stond `/startUpload\(\s*j\.documenten\s*\)/`. Dat was de vorm tot de
     uitgiftelink naar de API-origin werd verlegd: `j.documenten` is een
     ORIGIN-RELATIEF pad (`/r/<id>?t=&s=`) en wordt door de statische host niet
     bediend, dus gaat het sinds die ronde door `uitgifteUrl()`. De aanroep
     heet daardoor `startUpload(documentenUrl)` met
     `var documentenUrl = uitgifteUrl(j.documenten)` erboven — dezelfde bron,
     een andere spelling, en een rode poort op een werkende keten.

     WAT DE POORT MOET BEWAKEN is het INVARIANT: het pad komt uit het
     serverantwoord en wordt hier niet opgebouwd. Dat is nu wat er staat —
     `j.documenten` moet in de functie voorkomen EN naar `startUpload()` leiden,
     rechtstreeks of via de uitgiftehulp. De tegenproef eronder ("geen
     letterlijk pad") was er al en blijft de andere helft.
     ══════════════════════════════════════════════════════════════════════ */
  for (const functie of ['toonKlaar', 'toonLeeg']) {
    test(`${functie}() roept startUpload() aan met het pad uit het antwoord`, () => {
      const lichaam = lichaamVan(functie);
      assert.ok(lichaam, `${functie}() bestaat niet`);
      assert.match(lichaam, /\bj\.documenten\b/,
        `${functie}() leest het documentenpad niet uit het serverantwoord`);
      assert.match(lichaam, /startUpload\(\s*(j\.documenten|uitgifteUrl\(\s*j\.documenten\s*\)|[A-Za-z_$][\w$]*)\s*\)/,
        `${functie}() start de aanlevering niet`);
      /* En de naad ertussen: wordt er een variabele meegegeven, dan moet die
         uit `j.documenten` komen en niet uit iets anders in de functie. */
      const naam = lichaam.match(/startUpload\(\s*([A-Za-z_$][\w$]*)\s*\)/)?.[1];
      if (naam && naam !== 'j') {
        const toekenning = new RegExp(`\\b${naam}\\s*=\\s*[^;]*j\\.documenten`);
        assert.match(lichaam, toekenning,
          `${functie}() geeft '${naam}' aan startUpload() mee, en die komt niet uit j.documenten`);
      }
    });
  }

  test('het pad wordt NIET door de pagina zelf opgebouwd', () => {
    /* Het documentenpad is ONDERTEKEND (`?t=&s=`). Een pad dat deze pagina in
       elkaar zet, mist die handtekening en krijgt 403 — en dan ziet de
       bezoeker een weigering voor zijn eigen rapportage. */
    assert.equal(/startUpload\(\s*['"`]/.test(JS), false,
      'er wordt een letterlijk pad aan startUpload() meegegeven');
  });
});

describe('de grenzen komen van de server', () => {
  test('de pagina draagt geen tweede lijst met toegestane inhoudssoorten', () => {
    /* Een eigen witte lijst gaat achter de route aan lopen. De route levert
       `grenzen.toegestane_soorten` en de pagina drukt die af. */
    const soorten = JS.match(/application\/pdf|text\/csv|image\/jpeg/g) || [];
    assert.deepEqual(soorten, [],
      `de pagina noemt zelf inhoudssoorten: ${soorten.join(', ')}`);
  });

  test('de pagina draagt geen eigen bytegrens', () => {
    const blok = JS.slice(JS.indexOf('function startUpload'));
    assert.equal(/MAX_UPLOAD|max_bytes\s*=\s*\d/.test(blok), false,
      'de pagina zet een eigen bytegrens naast die van de route');
  });

  test('de soort van het bestand komt van het bestand en is geen gok', () => {
    assert.match(JS, /bestand\.type\s*\|\|/,
      'de inhoudssoort wordt niet aan het gekozen bestand ontleend');
  });
});
