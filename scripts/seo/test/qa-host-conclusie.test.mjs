/* ============================================================================
   POORT — DE HOSTPOORT MAG GEEN BEZOEKERSCONCLUSIE UIT EEN UA-MEETING TREKKEN
   ----------------------------------------------------------------------------
   WAT HIER FOUT IS GEGAAN, EN DRIE KEER ACHTEREEN.

   `scripts/seo/qa-host.mjs` meet de apex met `fetch` en een meegegeven
   User-Agent. Vier van die UA's krijgen 403 of 400. Daaruit concludeerde de
   poort: "legitiem verkeer wordt geweigerd", EINDOORDEEL FAIL. Op die
   conclusie stond releasevoorwaarde V8 als BLOKKEREND, en de eisenmatrix
   draagt hem als SEC-05.

   OP 3 DECEMBER 2026 IS HET MET EEN ECHTE CHROME GEMETEN:

     omleiding  301  https://vibeenergy.nl/  →  https://www.vibeenergy.nl/  (nginx)
     document   200  https://www.vibeenergy.nl/                             (railway-hikari)

   De apex werkt voor een bezoeker. De 403 is een botfilter bij de hoster dat
   een volledige browser-UA zonder bijbehorend TLS-profiel weigert — oftewel
   precies wat `fetch` met een meegegeven UA is.

   DE LES IS NIET "de apex is in orde". De les is dat een meetinstrument geen
   uitspraak mag doen over iets wat het niet nabootst. Deze poort pint die les
   vast in het script zelf, zodat de conclusie niet terugkruipt:

     1 · de UA-matrix mag niet in `fouten` terechtkomen
     2 · het eindoordeel moet van een ECHTE browser komen
     3 · zonder browser is het antwoord NIET GEMETEN, nooit PASS en nooit FAIL
     4 · nul antwoorden uit de browser is een mislukte meting, geen weigering

   Punt 4 heeft zijn eigen geschiedenis: de eerste versie van de browserproef
   verbond met het BROWSERdoel in plaats van een PAGEdoel, en `Page.navigate`
   doet daar niets. Die proef zag nul documentantwoorden. Had het script dat
   als "de apex weigert" gelezen, dan had een kapotte meting de oude conclusie
   bevestigd.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { zonderCommentaar } from '../../qa/statisch.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const POORT = join(HIER, '..', 'qa-host.mjs');
const BROWSERMODULE = join(HIER, '..', 'lib', 'echte-browser.mjs');

/* De bron als TEKST lezen is hier met opzet. `qa-host.mjs` is een script dat
   bij het importeren meteen het netwerk op gaat en de productiehost aanspreekt;
   importeren zou deze toets afhankelijk maken van een externe host, en dan meet
   zij de host en niet het script.

   ZONDER COMMENTAAR, en dat is niet cosmetisch. De eerste versie van deze toets
   viel om op de regel die de regel UITLEGT: in `qa-host.mjs` staat de
   toelichting `GEEN fouten.push — zie de kop van dit bestand`, en een scan op
   de platte tekst leest die als een overtreding. Dat is in deze sessie zeven
   keer gebeurd, in zeven verschillende poorten: een poort die zijn eigen
   beschrijving meet. Een regel over CODE moet op code worden gelegd. */
const bron = zonderCommentaar(readFileSync(POORT, 'utf8'));
/* De toelichting zelf is ook iets om vast te pinnen — zie de laatste toets. */
const bronMetCommentaar = readFileSync(POORT, 'utf8');

describe('de UA-matrix draagt geen bezoekersconclusie', () => {
  test('sectie 1 schrijft niet in `fouten`', () => {
    /* Het blok van sectie 1: van de kop tot de kop van sectie 2. */
    const begin = bron.indexOf('1 · Het botfilter van de apex');
    assert.ok(begin > 0, 'sectie 1 is niet meer te vinden; is de kop veranderd?');
    const eind = bron.indexOf('2 · Pad- en queryparameterbehoud', begin);
    assert.ok(eind > begin, 'sectie 2 is niet meer te vinden');
    const blok = bron.slice(begin, eind);

    assert.ok(
      !/fouten\.push/.test(blok),
      'sectie 1 schrijft weer in `fouten`. Een 403 op een meegegeven User-Agent meet het\n'
      + 'botfilter van de hoster, niet een bezoeker: op 3 december 2026 is gemeten dat een\n'
      + 'ECHTE Chrome 301 → 200 krijgt op dezelfde apex. Zet de treffer in `filtertreffers`\n'
      + 'en laat het eindoordeel aan sectie 5.'
    );
    assert.ok(
      /filtertreffers\.push/.test(blok),
      'sectie 1 houdt de treffers niet meer bij; dan verdwijnt een verandering in het filter uit beeld'
    );
  });

  test('de tekst "legitiem verkeer wordt geweigerd" staat niet meer in een bevinding', () => {
    /* Hij mag wél in de toelichting staan — daar staat hij als weerlegde
       conclusie. In een `fouten.push` hoort hij niet. */
    for (const m of bron.matchAll(/fouten\.push\(\s*([\s\S]{0,220}?)\)\s*;/g)) {
      assert.ok(
        !/legitiem verkeer wordt geweigerd/.test(m[1]),
        'die bewering is op 3 december 2026 weerlegd met een echte browser; zie de kop van deze toets'
      );
    }
  });
});

describe('het eindoordeel komt van een echte browser', () => {
  test('de poort gebruikt de echte-browsermodule', () => {
    assert.ok(existsSync(BROWSERMODULE), 'scripts/seo/lib/echte-browser.mjs ontbreekt');
    assert.ok(
      /meetMetEchteBrowser/.test(bron),
      'de poort roept geen echte browser meer aan; dan kan zij niets over bezoekers zeggen'
    );
    assert.ok(/vindBrowser/.test(bron), 'de poort zoekt geen browser meer');
  });

  test('alleen een ECHT browserantwoord levert een bevinding op', () => {
    const begin = bron.indexOf('5 · De apex met een ECHTE browser');
    assert.ok(begin > 0, 'sectie 5 is niet meer te vinden');
    const eind = bron.indexOf('========================================================================', begin);
    const blok = bron.slice(begin, eind > begin ? eind : undefined);
    assert.ok(/fouten\.push/.test(blok), 'sectie 5 levert geen bevinding meer op; dan is er geen poort');
    assert.ok(
      /nietGemeten\.push/.test(blok),
      'sectie 5 kent geen NIET GEMETEN; zonder browser zou zij dan stil PASS of FAIL geven'
    );
  });

  test('nul antwoorden uit de browser leest als een mislukte meting, niet als een weigering', () => {
    const begin = bron.indexOf('if (!apexUit || (!apexUit.hops.length && !eind))');
    assert.ok(
      begin > 0,
      'de tak voor "geen enkel antwoord" is weg. Zonder die tak valt een mislukte\n'
      + 'browsermeting in de tak eronder, en dan meldt de poort een weigering die niet is gemeten.'
    );
    const blok = bron.slice(begin, begin + 700);
    assert.ok(/nietGemeten\.push/.test(blok), 'nul antwoorden moet NIET GEMETEN opleveren');
    assert.ok(!/fouten\.push/.test(blok.slice(0, blok.indexOf('} else'))), 'nul antwoorden mag geen bevinding zijn');
  });
});

describe('de browsermodule kiest een paginadoel en niet het browserdoel', () => {
  /* Ook hier zonder commentaar: de kop van die module legt de val uit en noemt
     daarbij `/json/list`. Op de platte tekst zou deze toets dus groen blijven
     terwijl de CODE weer `/json/version` gebruikt. */
  const module = zonderCommentaar(readFileSync(BROWSERMODULE, 'utf8'));

  test('het doel komt uit /json/list en wordt op type page gefilterd', () => {
    assert.ok(/\/json\/list/.test(module), 'de module haalt geen doellijst op');
    assert.ok(
      /type === 'page'/.test(module),
      "de module filtert niet meer op type === 'page'. `/json/version` geeft het BROWSERdoel,\n"
      + 'en daarop doet Page.navigate niets: de meting levert dan nul antwoorden op en dat leest\n'
      + 'als een weigering. Deze val is op 3 december 2026 al een keer dichtgelopen.'
    );
  });

  test('een omleiding wordt uit redirectResponse gelezen', () => {
    assert.ok(
      /redirectResponse/.test(module),
      'zonder redirectResponse ziet de module alleen het eindantwoord, en dan is niet te zien\n'
      + 'of de apex heeft omgeleid of dat de browser meteen op de eindbestemming uitkwam'
    );
  });
});

describe('de weerlegde conclusie blijft opgeschreven staan', () => {
  /* WAAROM DIT EEN TOETS IS. De fout van V8 was niet dat iemand niet goed keek:
     het was dat een plausibele conclusie uit een beschikbare meting kwam, drie
     keer is herhaald en nergens als weerlegd stond. Wie dit script over een jaar
     leest en alleen de UA-matrix ziet, trekt hem opnieuw. De weerlegging hoort
     dus bij het instrument te blijven staan en niet alleen in een releasenotitie
     die niemand meer opent.

     Deze toets kijkt MET commentaar, want de toelichting is hier de inhoud. */
  test('de kop noemt de echte-browsermeting en de datum', () => {
    assert.match(bronMetCommentaar, /ECHTE Chrome/,
      'de kop legt niet meer uit dat een echte Chrome er wel door komt');
    assert.match(bronMetCommentaar, /railway-hikari/,
      'de gemeten eindserver staat niet meer in de kop; dat is het bewijs dat de meting echt was');
    /* Ongevoelig voor kapitalen: de kop schrijft hem als "TOT 3 DECEMBER 2026". */
    assert.match(bronMetCommentaar, /3 december 2026/i,
      'de datum van de meting staat niet meer in de kop');
  });

  test('de kop zegt wat een UA-meting NIET kan beweren', () => {
    assert.match(
      bronMetCommentaar,
      /NIET\s*—\s*wat een bezoeker in een echte browser krijgt/,
      'de grens van het instrument staat niet meer in de kop. Juist die regel voorkomt dat de\n'
      + 'conclusie "legitiem verkeer wordt geweigerd" voor een vierde keer wordt getrokken.'
    );
  });
});
