/* ============================================================================
   TOETS — ELKE RELEASEVOORWAARDE HEEFT ÉÉN NUMMER, EN ELK NUMMER ÉÉN VOORWAARDE
   ----------------------------------------------------------------------------
   Op 4 december 2026 droegen twee voorwaarden in `docs/RELEASE-VOORWAARDEN.md`
   de aanduiding V11: het conceptbeleid privacy (§46) en zesentwintig
   pandadressen in de lokale historie. Zij landden dezelfde dag uit twee
   verschillende rondes.

   DAT IS DEZELFDE FOUT die §6 van de order voor de eisenmatrix laat afdekken.
   Daar droegen 21 van de 63 requirementblokken twee `status:`-sleutels, en in
   een objectliteral wint de LAATSTE — twintig keer de gunstigere. Hier is het
   een document, en dan wint wie het eerst leest. In beide gevallen weet de
   lezer niet dat er een tweede is.

   En het verschil is hier niet academisch: `api/server.js` verwijst op drie
   plekken naar "docs/RELEASE-VOORWAARDEN.md V11" als grondslag voor zijn
   privacyantwoord. Wie dat nummer volgde en bij de pandadressen uitkwam, las
   een andere voorwaarde dan de code bedoelt.

   WAT DEZE TOETS MEET, en wat niet. Zij meet de STRUCTUUR van het document:
   unieke nummers, een aanduiding per kop, een leesbare stand, en dat elke
   verwijzing uit de code op een bestaande voorwaarde uitkomt. Of de INHOUD van
   een voorwaarde klopt, meet zij niet — dat doet de voorwaarde zelf.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const PAD = 'docs/RELEASE-VOORWAARDEN.md';
const DOC = readFileSync(resolve(WORTEL, PAD), 'utf8');

/**
 * De voorwaarden, uit de koppen van het document.
 *
 * `## V<n> · <titel> — <stand>`. De scheiding is de en-streep met spaties
 * eromheen; een titel mag zelf streepjes dragen (`read-only`), dus wordt op de
 * LAATSTE gesplitst. Zonder dat liep `V8 · ~~De apex weigert echte browsers~~ —
 * WEERLEGD` mis.
 */
function voorwaarden() {
  const uit = [];
  for (const regel of DOC.split('\n')) {
    const m = /^##\s+V(\d+)\s+·\s+(.+)$/.exec(regel);
    if (!m) continue;
    const rest = m[2];
    const i = rest.lastIndexOf(' — ');
    uit.push({
      nummer: Number(m[1]),
      aanduiding: `V${m[1]}`,
      titel: (i === -1 ? rest : rest.slice(0, i)).trim(),
      stand: i === -1 ? null : rest.slice(i + 3).trim(),
      regel,
    });
  }
  return uit;
}

const LIJST = voorwaarden();

describe('het document is leesbaar', () => {
  test('er staan voorwaarden in', () => {
    assert.ok(LIJST.length >= 10,
      `${LIJST.length} voorwaarden gevonden in ${PAD}. Te weinig om iets te meten — is de koptekst `
      + 'van vorm veranderd? Verwacht: `## V<nummer> · <titel> — <stand>`.');
  });

  test('elke voorwaarde draagt een titel en een stand', () => {
    for (const v of LIJST) {
      assert.ok(v.titel.length > 10, `${v.aanduiding} heeft geen leesbare titel: ${v.regel}`);
      assert.ok(v.stand && v.stand.length > 3,
        `${v.aanduiding} noemt geen stand. Een voorwaarde zonder stand is niet te wegen: `
        + 'BLOKKEREND, WEERLEGD, OPERATIONEEL, DIRECTIEBESLUIT of iets wat net zo duidelijk is.');
    }
  });
});

describe('elk nummer hoort bij één voorwaarde', () => {
  test('geen enkel V-nummer komt dubbel voor', () => {
    /* DE KERNTOETS. Zij zou op 4 december 2026 rood zijn geweest: V11 stond er
       twee keer. */
    const perNummer = new Map();
    for (const v of LIJST) {
      if (!perNummer.has(v.nummer)) perNummer.set(v.nummer, []);
      perNummer.get(v.nummer).push(v.titel);
    }
    const dubbel = [...perNummer.entries()]
      .filter(([, t]) => t.length > 1)
      .map(([n, t]) => `V${n}: ${t.join('  ||  ')}`);
    assert.deepEqual(dubbel, [],
      'twee voorwaarden dragen hetzelfde nummer. Wie dat nummer uit de code volgt, komt bij een '
      + 'andere voorwaarde uit dan bedoeld. Geef de jongste een vrij nummer en zet erbij waarom.');
  });

  test('de nummers lopen zonder gat door', () => {
    /* Een gat is geen fout maar wel een signaal: een voorwaarde die uit het
       document is verwijderd, laat verwijzingen uit de code in de lucht hangen.
       Dan hoort er een regel te staan die zegt dat zij is vervallen. */
    const nummers = [...new Set(LIJST.map((v) => v.nummer))].sort((a, b) => a - b);
    const gaten = [];
    for (let n = nummers[0]; n < nummers[nummers.length - 1]; n += 1) {
      if (!nummers.includes(n)) gaten.push(`V${n}`);
    }
    assert.deepEqual(gaten, [],
      `deze nummers ontbreken: ${gaten.join(', ')}. Is een voorwaarde vervallen, zet dan een regel `
      + 'in het document die dat zegt — anders wijst een verwijzing uit de code naar niets.');
  });
});

describe('elke verwijzing uit de code komt uit op een bestaande voorwaarde', () => {
  /* De codebestanden die naar dit document verwijzen. De zoektocht is breed
     maar leest alleen tekst; `node_modules` en de uitvoer blijven erbuiten. */
  function codebestanden(map, uit = []) {
    for (const naam of readdirSync(map)) {
      if (['node_modules', '.git', 'uitvoer', '.sync', '.rapporten', 'assets'].includes(naam)) continue;
      const pad = join(map, naam);
      let st;
      try { st = statSync(pad); } catch { continue; }
      if (st.isDirectory()) codebestanden(pad, uit);
      else if (/\.(mjs|js|md)$/.test(naam)) uit.push(pad);
    }
    return uit;
  }

  const verwijzingen = [];
  for (const pad of codebestanden(resolve(WORTEL, 'api'))
    .concat(codebestanden(resolve(WORTEL, 'scripts')))
    .concat(codebestanden(resolve(WORTEL, 'docs')))) {
    const rel = relative(WORTEL, pad);
    if (rel === PAD) continue;
    let tekst;
    try { tekst = readFileSync(pad, 'utf8'); } catch { continue; }
    /* Alleen een verwijzing die het DOCUMENT noemt. `code === 'V11'` in de
       verzinselpoort van de analyticslaag is een bevindingscode in een andere
       naamruimte en hoort hier niet mee te tellen; zonder deze afbakening zou
       deze toets een onschuldige naamgelijkheid als fout melden. */
    for (const m of tekst.matchAll(/RELEASE-VOORWAARDEN\.md[^\n]{0,40}?\bV(\d+)\b/g)) {
      verwijzingen.push({ bestand: rel, nummer: Number(m[1]) });
    }
  }

  test('er zijn verwijzingen gevonden — anders meet deze toets niets', () => {
    assert.ok(verwijzingen.length >= 1,
      'geen enkele verwijzing naar een V-nummer gevonden in api/, scripts/ of docs/. '
      + 'Dan kan deze toets niet zien of een verwijzing doodloopt.');
  });

  test('geen enkele verwijzing loopt dood', () => {
    const bestaand = new Set(LIJST.map((v) => v.nummer));
    const dood = verwijzingen
      .filter((v) => !bestaand.has(v.nummer))
      .map((v) => `${v.bestand} → V${v.nummer}`);
    assert.deepEqual([...new Set(dood)], [],
      'een verwijzing wijst naar een voorwaarde die niet in het document staat');
  });

  test('V11 betekent nog steeds het privacybeleid, want api/server.js rekent daarop', () => {
    /* Het concrete geval. Zou V11 ooit iets anders gaan betekenen, dan moet dat
       een bewuste wijziging zijn mét de drie plekken in api/server.js erbij. */
    const v11 = LIJST.find((v) => v.nummer === 11);
    assert.ok(v11, 'V11 staat niet meer in het document, terwijl api/server.js ernaar verwijst');
    assert.match(v11.titel, /privacy/i,
      `V11 heet nu "${v11.titel}". api/server.js noemt V11 op drie plekken als grondslag voor zijn `
      + 'privacyantwoord; verandert de betekenis, werk dan die drie plekken in dezelfde beweging bij.');
  });
});
