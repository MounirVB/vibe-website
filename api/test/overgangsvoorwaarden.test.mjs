/* ============================================================================
   TOETS — DE OVERGANGSTABEL NOEMT DE VOORWAARDE DIE ZIJ STELT
   ----------------------------------------------------------------------------
   HET GEMETEN GAT (G-1d702c1d). `GET /api/intern/beheer/niveaus` serialiseerde
   `o.waarom || o.voorwaarde || null`. De sleutel `waarom` bestaat in
   `OVERGANGEN` niet, en `voorwaarde` is voor vier overgangen een FUNCTIE —
   die laat `res.json()` stil vallen. Gemeten op de oude code: zestien
   overgangen, vier met een voorwaardefunctie in de bron, NUL met een
   voorwaarde na serialisatie. `beheer/beheer.js:291` rendert daardoor zestien
   maal 'geen voorwaarde', terwijl `beheer/index.html` die tabel aanprijst als
   de uitleg bij een knop die grijs blijft.

   WAAROM DE TEKST NIET EEN TWEEDE BESCHRIJVING IS. Een losse `eis:`-string
   naast de functie zou binnen één wijziging gaan afwijken van wat de functie
   werkelijk weigert — dat is de val 'een toelichting die iets anders belooft
   dan de code doet'. `voorwaardeTekst()` laat de VOORWAARDE ZELF spreken: zij
   wordt op een leeg dossier geëvalueerd en haar eigen bezwaartekst is de
   tekst. Daarom toetst dit bestand ook dat de tekst van de overgang naar
   GEGEVENS_ONTVANGEN gelijk is aan het bezwaar dat `mag()` op datzelfde lege
   dossier geeft.

   ER GAAT NIETS NAAR BUITEN: geen mail, geen CRM, geen netwerk buiten
   127.0.0.1 op een door het besturingssysteem gekozen poort.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

const SLEUTEL = randomBytes(36).toString('base64url');

/* De opslagmap staat vast VOOR de import van `opslag.js`: die leest
   `RAPPORT_OPSLAG` bij het laden van de module. */
const WERKMAP = mkdtempSync(join(tmpdir(), 'vibe-overgangen-'));
process.env.RAPPORT_OPSLAG = WERKMAP;

const express = (await import('express')).default;
const { maakNiveauRoutes } = await import('../rapport/intern-niveaus.js');
const { sleutelgrendel } = await import('../rapport/beheer.js');
const niveaus = await import('../rapport/niveaus.js');

const { GESPREK, OVERGANGEN, mag } = niveaus;

let server;
let basis;

before(async () => {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use('/api/intern/beheer', sleutelgrendel(SLEUTEL), maakNiveauRoutes({}));
  await new Promise((klaar) => {
    server = app.listen(0, '127.0.0.1', () => {
      basis = `http://127.0.0.1:${server.address().port}`;
      klaar();
    });
  });
});

after(() => {
  server?.close();
  rmSync(WERKMAP, { recursive: true, force: true });
});

function haal(pad) {
  return fetch(basis + pad, { headers: { 'X-Beheer-Sleutel': SLEUTEL } });
}

/** Elke overgang uit de BRON, als platte lijst. */
function uitDeBron() {
  const uit = [];
  for (const [van, naar] of Object.entries(OVERGANGEN)) {
    for (const o of naar) uit.push({ van, naar: o.naar, voorwaarde: o.voorwaarde });
  }
  return uit;
}

describe('de bron: hoeveel overgangen hebben een voorwaarde', () => {
  test('achttien overgangen, waarvan zes met een voorwaardefunctie', () => {
    /* ER WAREN ZESTIEN OVERGANGEN MET VIER VOORWAARDEFUNCTIES. Bij G-231c2ac1
       zijn OFFERTE_IN_VOORBEREIDING → GEWONNEN en → VERLOREN erbij gekomen, en
       beide dragen een voorwaarde: GEWONNEN eist een vastgelegde
       opdrachtwaarde, VERLOREN een reden. Deze toets pinde het oude aantal
       vast en is daarom OMGEGAAN — het mechanisme dat zij bewaakt (een
       voorwaardefunctie moet NA serialisatie nog zichtbaar zijn) is niet
       verzwakt maar strekt zich nu over zes overgangen uit. */
    const alle = uitDeBron();
    assert.equal(alle.length, 18, 'het aantal overgangen in OVERGANGEN');
    const metFunctie = alle.filter((o) => typeof o.voorwaarde === 'function');
    assert.equal(metFunctie.length, 6, 'overgangen met een voorwaardefunctie in de bron');
    /* GEEN ENKELE OVERGANG DRAAGT EEN `waarom`-SLEUTEL. De serialisatie las die
       als eerste keus; dat kon dus nooit iets opleveren. */
    const metWaarom = alle.filter((o) => o.waarom !== undefined);
    assert.equal(metWaarom.length, 0, 'overgangen met een `waarom`-sleutel');
  });
});

describe('voorwaardeTekst(): de voorwaarde zegt zelf wat zij eist', () => {
  test('de functie bestaat en is uit niveaus.js te gebruiken', () => {
    assert.equal(typeof niveaus.voorwaardeTekst, 'function',
      'niveaus.js hoort `voorwaardeTekst()` te exporteren: zonder die functie heeft de '
      + 'serialisatie geen manier om een functievoorwaarde in tekst te zeggen');
  });

  test('zes teksten en twaalf keer null, in dezelfde verdeling als de bron', () => {
    const teksten = uitDeBron().map((o) => niveaus.voorwaardeTekst(o));
    const metTekst = teksten.filter((t) => typeof t === 'string' && t.trim().length > 0);
    const zonder = teksten.filter((t) => t === null);
    assert.equal(metTekst.length, 6, 'overgangen met een voorwaardetekst');
    assert.equal(zonder.length, 12, 'overgangen zonder voorwaarde (null, en niet een lege tekst)');
  });

  test('de tekst IS het bezwaar van de voorwaarde zelf, niet een tweede beschrijving', () => {
    /* Een leeg dossier op UITGENODIGD_VOOR_GEGEVENS: `mag()` weigert de stap
       naar GEGEVENS_ONTVANGEN met de tekst van de voorwaarde. Die tekst hoort
       letterlijk gelijk te zijn aan wat `voorwaardeTekst()` adverteert. */
    const dossier = { ...niveaus.nieuwDossier({ rapport_id: 'x' }), gesprek: GESPREK.UITGENODIGD_VOOR_GEGEVENS };
    const weigering = mag(dossier, GESPREK.GEGEVENS_ONTVANGEN);
    assert.equal(weigering.ok, false);
    const regel = OVERGANGEN[GESPREK.UITGENODIGD_VOOR_GEGEVENS]
      .find((o) => o.naar === GESPREK.GEGEVENS_ONTVANGEN);
    assert.equal(niveaus.voorwaardeTekst(regel), weigering.waarom);
  });

  test('een voorwaarde die op een leeg dossier OMVALT geeft geen stille null', () => {
    /* VAL 4: een afwezige waarde die als waarde leest. Zou een toekomstige
       voorwaarde op `d.gegevens.aansluiting.waarde` grijpen, dan gooit zij op
       een leeg dossier. Dat mag geen `null` ('geen voorwaarde') worden, want
       dan adverteert het scherm dat er niets wordt geëist. */
    const tekst = niveaus.voorwaardeTekst({
      naar: 'ONZIN',
      voorwaarde: () => { throw new Error('valt om'); },
    });
    assert.equal(typeof tekst, 'string');
    assert.match(tekst, /niet uit te drukken|valt om/i);
  });

  test('null, undefined en een niet-functie geven null en geen tekst', () => {
    assert.equal(niveaus.voorwaardeTekst({ naar: 'A', voorwaarde: null }), null);
    assert.equal(niveaus.voorwaardeTekst({ naar: 'A' }), null);
    assert.equal(niveaus.voorwaardeTekst({ naar: 'A', voorwaarde: 'tekst' }), 'tekst');
    assert.equal(niveaus.voorwaardeTekst(null), null);
  });
});

describe('de route: de tabel die het scherm leest', () => {
  test('zes van de achttien overgangen dragen NA serialisatie een voorwaarde', async () => {
    const r = await haal('/api/intern/beheer/niveaus');
    assert.equal(r.status, 200);
    const k = await r.json();

    let totaal = 0;
    let metVoorwaarde = 0;
    for (const naar of Object.values(k.overgangen || {})) {
      for (const o of naar) {
        totaal += 1;
        if (typeof o.voorwaarde === 'string' && o.voorwaarde.trim()) metVoorwaarde += 1;
      }
    }
    assert.equal(totaal, 18, 'overgangen in het antwoord');
    assert.equal(metVoorwaarde, 6,
      `na serialisatie dragen ${metVoorwaarde} van de ${totaal} overgangen een voorwaarde; `
      + 'zes overgangen HEBBEN er een en het scherm rendert `o.voorwaarde || \'geen voorwaarde\'`');
  });

  test('de vier overgangen zijn de vier die ook in de bron een voorwaarde hebben', async () => {
    const k = await (await haal('/api/intern/beheer/niveaus')).json();
    const uitAntwoord = [];
    for (const [van, naar] of Object.entries(k.overgangen || {})) {
      for (const o of naar) if (typeof o.voorwaarde === 'string' && o.voorwaarde.trim()) uitAntwoord.push(`${van}>${o.naar}`);
    }
    const uitBron = uitDeBron()
      .filter((o) => typeof o.voorwaarde === 'function')
      .map((o) => `${o.van}>${o.naar}`);
    assert.deepEqual(uitAntwoord.sort(), uitBron.sort());
  });

  test('de overgang naar OFFERTE_IN_VOORBEREIDING noemt de twee reviews', async () => {
    const k = await (await haal('/api/intern/beheer/niveaus')).json();
    const regel = (k.overgangen?.[GESPREK.BUSINESSCASE_GEREED] || [])
      .find((o) => o.naar === GESPREK.OFFERTE_IN_VOORBEREIDING);
    assert.ok(regel, 'de overgang BUSINESSCASE_GEREED → OFFERTE_IN_VOORBEREIDING hoort in de tabel');
    assert.match(String(regel.voorwaarde), /technische EN een financi/i);
  });

  test('een eindstand blijft een lege lijst en krijgt geen verzonnen voorwaarde', async () => {
    const k = await (await haal('/api/intern/beheer/niveaus')).json();
    assert.deepEqual(k.overgangen?.[GESPREK.AFGEROND], []);
    assert.deepEqual(k.overgangen?.[GESPREK.AFGEWEZEN], []);
  });
});
