/* ============================================================================
   TOETS — DE AANVRAAGREIS BELOOFT GEEN PAND BIJ EEN GEBIEDSRAPPORTAGE (FA §15)
   ----------------------------------------------------------------------------
   WAAROM DEZE TOETS NAAST DE BROWSERREIS STAAT, en om dezelfde reden als
   `aanleverblok.test.mjs`: de reis in `scripts/browsertest-aanvraagreis.mjs`
   loopt over een ADRES. Zij typt een straat, kiest een kandidaat en komt op de
   pandroute uit. De gebiedsroute is daar niet in te dwingen zonder een gemeente
   te verzinnen waarvan de gebiedsrapportage gegarandeerd lukt — en zo'n
   gemeente is een pin die bij de eerste databron-update omvalt.

   WAT ER OP 5 DECEMBER 2026 IS GEMETEN, en wat elke toets hieronder afdwingt.
   Wie op /energy-hubs op 'Vraag de collectieve verkenning aan' drukte, kwam op
   /aanvraag met `type=gebied` en zag:

     stap 2 in de voortgangsbalk   "Uw pand"
     tijdens het wachten           "Uw pand opzoeken in de Basisregistratie…"
                                   "Het gebouw en het dak ophalen…"

   Drie beloftes over een PAND in een reis die een GEBIEDSrapportage oplevert.
   `MODULES` in scripts/rapport/modules.mjs sluit de dak- en de gebouwmodule
   voor `entiteit: 'gebied'` uit, dus die twee stappen gebeuren niet eens.

   WAT HIER DAN WEL WORDT GEMETEN, en het is structuur en geen tekst:

   1 · Er zijn TWEE statuslijsten en de gebiedslijst noemt geen pand, geen dak
       en geen gebouw. Eén lijst is geen halve dekking maar een onjuiste belofte.
   2 · `volgStatus()` KIEST tussen die twee. Een tweede lijst die niemand
       gebruikt, is precies het patroon dat deze boom drie keer heeft gehad.
   3 · De omschakeling hangt aan de GEKOZEN SOORT en niet aan de URL. Wie het
       gebied hier kiest in plaats van via een conversieknop, hoort dezelfde
       reis te zien — dat is dezelfde grond als bij het terreinveld.
   4 · Het vervolgblok draagt GEEN tweede lijst met collectieve gegevens. Die
       zou achter `collectief.mjs` aan gaan lopen, en dan vraagt de pagina een
       collectief om individuele pandgegevens zodra de serverset verandert. Dat
       is letterlijk het gat van §15.

   DE BRON WORDT ZONDER COMMENTAAR GELEZEN. De toelichtingen in `aanvraag.js`
   en `index.html` leggen uit waarom dit zo staat — met die woorden erin. Een
   poort die zijn eigen beschrijving leest, meet niets.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { zonderCommentaar } from '../../qa/statisch.mjs';
import { COLLECTIEVE_GEGEVENS } from '../../rapport/collectief.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const lees = (p) => readFileSync(join(WORTEL, p), 'utf8');

const zonderHtmlCommentaar = (bron) => bron.replace(/<!--[\s\S]*?-->/g, ' ');

const HTML = zonderHtmlCommentaar(lees('aanvraag/index.html'));
const JS = zonderCommentaar(lees('aanvraag/aanvraag.js'));

/**
 * De inhoud van één element met een id, zonder genest element met die id.
 * Dezelfde functie als in `aanleverblok.test.mjs`, en met opzet: twee
 * verschillende ontleders voor dezelfde HTML geven op een dag een ander
 * antwoord, en dan is niet te zeggen welke de echte is.
 */
function blokVan(bron, id) {
  const start = bron.indexOf(`id="${id}"`);
  if (start === -1) return null;
  const open = bron.lastIndexOf('<', start);
  const soort = /<\s*([a-z0-9]+)/i.exec(bron.slice(open))?.[1];
  if (!soort) return null;
  let diepte = 1;
  const tag = new RegExp(`<\\s*(/?)${soort}\\b`, 'gi');
  tag.lastIndex = bron.indexOf('>', start) + 1;
  for (;;) {
    const m = tag.exec(bron);
    if (!m) return bron.slice(open);
    diepte += m[1] ? -1 : 1;
    if (diepte === 0) return bron.slice(open, m.index);
  }
}

/** De inhoud van één JS-array-literal met deze naam. */
function lijstVan(bron, naam) {
  const start = bron.indexOf(`var ${naam} = [`);
  if (start === -1) return null;
  const open = bron.indexOf('[', start);
  let diepte = 0;
  for (let i = open; i < bron.length; i += 1) {
    if (bron[i] === '[') diepte += 1;
    if (bron[i] === ']') {
      diepte -= 1;
      if (diepte === 0) return bron.slice(open, i + 1);
    }
  }
  return null;
}

describe('de statusteksten van een gebiedsreis beloven geen pand', () => {
  test('er zijn twee statuslijsten en beide bestaan', () => {
    for (const naam of ['TEKSTEN_PAND', 'TEKSTEN_GEBIED']) {
      assert.ok(lijstVan(JS, naam), `'${naam}' staat niet in aanvraag.js`);
    }
  });

  test('de gebiedslijst noemt geen pand, geen dak en geen gebouw', () => {
    const lijst = lijstVan(JS, 'TEKSTEN_GEBIED');
    for (const woord of [/\bpand\b/i, /\bdak\b/i, /\bgebouw/i, /basisregistratie/i]) {
      assert.ok(!woord.test(lijst),
        `de statusteksten van een gebiedsrapportage noemen ${woord} — die modules draaien daar niet`);
    }
    /* EN ZIJ IS NIET LEEG OF EEN KOPIE. Een lijst die alleen 'De rapportage
       opmaken…' bevat, haalt de woordtoets hierboven ook en meet niets. */
    assert.ok(lijst.split('\n').filter((r) => /'.+'/.test(r)).length >= 3,
      'de gebiedslijst draagt minder dan drie stappen');
    assert.notEqual(lijst, lijstVan(JS, 'TEKSTEN_PAND'),
      'de twee statuslijsten zijn identiek');
  });

  test('de pandlijst is ONVERANDERD gebleven: die reis deugde al', () => {
    const lijst = lijstVan(JS, 'TEKSTEN_PAND');
    assert.match(lijst, /Basisregistratie/);
    assert.match(lijst, /dak/);
  });

  test('volgStatus kiest tussen de twee lijsten', () => {
    /* EEN TWEEDE LIJST DIE NIEMAND GEBRUIKT, is het patroon dat deze boom drie
       keer heeft gehad: een laag die bestaat, getoetst is en nul afnemers heeft. */
    const body = JS.slice(JS.indexOf('async function volgStatus'));
    const einde = body.indexOf('function pauze');
    const kern = body.slice(0, einde === -1 ? body.length : einde);
    assert.match(kern, /TEKSTEN_GEBIED/, 'volgStatus() gebruikt de gebiedslijst niet');
    assert.match(kern, /TEKSTEN_PAND/, 'volgStatus() gebruikt de pandlijst niet');
    assert.match(kern, /isGebiedsreis\s*\(/, 'volgStatus() kiest niet op de soort reis');
  });
});

describe('de omschakeling hangt aan de gekozen soort, niet aan de URL', () => {
  test('`isGebiedsreis()` leest de GEKOZEN soort', () => {
    const def = JS.slice(JS.indexOf('function isGebiedsreis'));
    const regel = def.slice(0, def.indexOf('}') + 1);
    assert.match(regel, /staat\.soort/,
      'isGebiedsreis() leest de soort niet uit de staat; dan hangt de reis aan de URL');
    assert.ok(!/voorgesteldType/.test(regel),
      'isGebiedsreis() leest het URL-voorstel; wie de soort HIER kiest, krijgt dan de pandtaal');
  });

  test('de keuzekaart zet de reistaal, en het starten ook', () => {
    /* TWEE WEGEN NAAR DEZELFDE STAND. Een bezoeker die met `type=gebied`
       binnenkomt, loopt langs `g.click()`; een bezoeker die rechtstreeks op
       /aanvraag begint en de kaart aanklikt, langs de luisteraar. Beide moeten
       de taal zetten, en bij het starten moet de pandtaal vaststaan. */
    const kaart = JS.slice(JS.indexOf(".aa-kaart').forEach"));
    const blok = kaart.slice(0, kaart.indexOf('function huidigeVraag'));
    assert.match(blok, /zetReistaal\s*\(\s*\)/,
      'een klik op de keuzekaart zet de reistaal niet');
    const naStart = JS.slice(JS.indexOf("toon('locatie');"));
    assert.ok(/zetReistaal\s*\(\s*\)/.test(JS.slice(0, JS.indexOf("toon('locatie');")))
      || /zetReistaal\s*\(\s*\)/.test(naStart.slice(0, 400)),
      'de reistaal staat bij het starten van de pagina niet vast');
  });

  test('het staplabel heeft twee waarden en de HTML draagt de pandwaarde', () => {
    assert.match(JS, /STAPLABEL\s*=\s*\{[^}]*gebied\s*:/,
      'er is geen gebiedslabel voor stap 2');
    assert.match(HTML, /class="aa-staplabel"/,
      'het staplabel is geen eigen element; dan is het niet te vervangen zonder de teller te raken');
  });
});

describe('het vervolgblok draagt geen tweede lijst', () => {
  test('het blok bestaat in de HTML en staat NIET binnen #status-klaar', () => {
    assert.match(HTML, /id="vervolgblok"/, 'het vervolgblok ontbreekt');
    /* DEZELFDE GROND ALS BIJ HET UPLOADBLOK: `MAG_AANLEVEREN` in
       api/rapport/index.js is `{GEREED, ONVOLDOENDE_DATA}`, en het vervolgpad
       komt bij BEIDE mee. Stond dit blok in `#status-klaar`, dan was het
       onzichtbaar bij de uitkomst waarin de vervolgstap het meest doet.

       DEZE TOETS VOND EEN DEFECT IN MIJN EIGEN EERSTE PLAATSING: het blok stond
       tussen `#status-klaar` en `#status-leeg`, dus wél buiten beide maar vóór
       de lege uitkomst — en dan staat de vervolgstap in beeld boven de melding
       dat er geen rapportage is. Het hoort naast het uploadblok. */
    const klaar = blokVan(HTML, 'status-klaar');
    assert.ok(klaar, '#status-klaar is niet te vinden');
    assert.ok(!klaar.includes('id="vervolgblok"'),
      'het vervolgblok staat binnen #status-klaar en is dan onzichtbaar bij ONVOLDOENDE_DATA');
    const leeg = blokVan(HTML, 'status-leeg');
    assert.ok(leeg && !leeg.includes('id="vervolgblok"'),
      'het vervolgblok staat binnen #status-leeg');
    assert.ok(HTML.indexOf('id="vervolgblok"') > HTML.indexOf('id="status-leeg"'),
      'het vervolgblok staat vóór de lege uitkomst en komt dan boven die melding in beeld');
    assert.ok(HTML.indexOf('id="vervolgblok"') < HTML.indexOf('id="uploadblok"'),
      'het vervolgblok hoort vóór het uploadblok: eerst wat er nodig is, dan de weg om het te sturen');
  });

  test('de pagina draagt geen enkel label uit de collectieve gegevensset', () => {
    /* DE SCHERPE GRENDEL. Zou iemand de vraaglijst in deze pagina overschrijven
       — en dat is de makkelijkste manier om het blok te vullen — dan loopt zij
       achter `collectief.mjs` aan. Elk label hieronder komt van de server. */
    for (const g of COLLECTIEVE_GEGEVENS) {
      assert.ok(!JS.includes(g.label),
        `aanvraag.js draagt het label '${g.label}' zelf; dat hoort van de server te komen`);
      assert.ok(!HTML.includes(g.label),
        `index.html draagt het label '${g.label}' zelf; dat hoort van de server te komen`);
    }
  });

  test('het blok wordt gevuld uit het ondertekende vervolgpad van de server', () => {
    const def = JS.slice(JS.indexOf('async function startVervolg'));
    const kern = def.slice(0, def.indexOf('\n  }\n') + 4);
    assert.match(kern, /fetch\(\s*pad/, 'startVervolg() haalt niets op');
    assert.match(kern, /nog_nodig/, 'startVervolg() leest de vraaglijst van de server niet');
    assert.match(kern, /niveaulabel/, 'startVervolg() leest het niveaulabel niet');
    /* HET PAD KOMT UIT HET ANTWOORD EN WORDT NIET OPGEBOUWD: het is
       ONDERTEKEND (`?t=&s=`). Een pad dat deze pagina zelf samenstelt, krijgt
       403 — en dan ziet de bezoeker een weigering voor zijn eigen rapportage.

       DE EIS WAS EEN LETTERLIJKE REGEL EN IS NU HET INVARIANT. Hier stond
       `/if\s*\(j\.vervolg\)\s*startVervolg\(j\.vervolg\)/`. Sinds de
       uitgiftelink naar de API-origin is verlegd, gaat `j.vervolg` eerst door
       `uitgifteUrl()` — `j.vervolg` is origin-relatief en de statische host
       bedient dat pad niet. De keten werkt, de regel luidt anders, en de poort
       werd rood op de spelling. Wat zij moet bewaken is: de waarde komt uit
       `j.vervolg` en wordt niet door deze pagina samengesteld. */
    /* `(?<!function )` HOUDT DE DEFINITIE ERBUITEN. Zonder die uitsluiting las
       deze poort `async function startVervolg(pad)` als een aanroep en eiste
       zij dat de PARAMETERNAAM uit `j.vervolg` kwam — een eis die per definitie
       niet te vervullen is. */
    const aanroep = JS.match(/(?<!function )startVervolg\(\s*([^)]*?)\s*\)/g) ?? [];
    assert.ok(aanroep.length > 0, 'startVervolg() wordt nergens aangeroepen');
    assert.match(JS, /\bj\.vervolg\b/, 'het vervolgpad wordt niet uit het statusantwoord gelezen');
    assert.equal(/startVervolg\(\s*['"`]/.test(JS), false,
      'er wordt een letterlijk pad aan startVervolg() meegegeven');
    /* Draagt de aanroep een variabele, dan moet die uit `j.vervolg` komen. */
    for (const a of aanroep) {
      const naam = a.match(/startVervolg\(\s*([A-Za-z_$][\w$]*)\s*\)/)?.[1];
      if (!naam || naam === 'j' || /j\.vervolg/.test(a)) continue;
      assert.match(JS, new RegExp(`\\b${naam}\\s*=\\s*[^;]*j\\.vervolg`),
        `startVervolg() krijgt '${naam}' mee, en die komt niet uit j.vervolg`);
    }
  });

  test('een mislukte vervolgroute blokkeert de geleverde rapportage niet', () => {
    const def = JS.slice(JS.indexOf('async function startVervolg'));
    const kern = def.slice(0, def.indexOf('\n  }\n') + 4);
    assert.match(kern, /try\s*\{/, 'startVervolg() vangt geen fout af');
    assert.ok(!/technisch\(|melding\(/.test(kern),
      'startVervolg() meldt een storing; een leesblok mag een geleverde rapportage niet in de weg staan');
  });
});
