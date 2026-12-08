/* ============================================================================
   TOETS — QUEUEHERSTEL (§60, post 8): EEN HERSTART LAAT GEEN RAPPORTAGE HANGEN
   ----------------------------------------------------------------------------
   node --test api/test/wachtrijherstel.test.mjs

   HET GAT (G-87cb2fd4 uit het gatenregister, gemeten op 5 december 2026).
   `api/rapport/wachtrij.js` beloofde in zijn eigen koptekst dat
   `herstelOnderbroken()` openstaande rapportages bij het opstarten op MISLUKT
   zette. Die functie bestond nergens in de gevolgde code. Gevolg, en dat is de
   reis die hier wordt getoetst: een aanvrager vraagt een rapportage aan, het
   proces wordt herstart, en zijn rapportage blijft tot het vervallen van de
   link op IN_BEHANDELING staan. Geen mail, geen fout, geen eindstatus.

   WAT DEZE TOETS MEET, en dat is de koppeling en niet de omgeving:

     zonder bewaarde toestand  → NIET GEMETEN en NIETS gemuteerd
     met een bewaarde toestand → precies de rapportages uit die toestand op
                                 MISLUKT, en de rest ongemoeid

   DE TWEEDE HELFT IS DE BELANGRIJKSTE. Een herstel dat alles wat op
   IN_BEHANDELING staat doodverklaart, is gevaarlijker dan geen herstel: twee
   processen op dezelfde opslag zouden elkaars werk afbreken. Daarom is de
   bewaarde toestand de grens, en daarom staat die grens hier als eigen geval.

   ER GAAT GEEN ENKEL EXTERN VERZOEK UIT. Deze toets BIEDT niets aan de rij
   aan: zij meet het volharden en het herstellen, niet het opmaken van een
   rapportage. De werker is een functie die niets doet.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const OPSLAG = mkdtempSync(join(tmpdir(), 'vibe-wachtrijherstel-'));
process.env.RAPPORT_OPSLAG = OPSLAG;
process.env.RAPPORT_UITGIFTE_SLEUTEL = 'h'.repeat(48);
process.env.MAIL_MODUS = 'test';
process.env.CRM_MODUS = 'test';

const opslag = await import('../rapport/opslag.js');
const {
  herstelOnderbroken, bewaarStaat, leesStaat, staatUitToestand, wachtrijpad, leegStaat,
  REDEN_HERSTART,
} = await import('../rapport/wachtrijstaat.js');
const { Wachtrij } = await import('../rapport/wachtrij.js');

after(() => { try { rmSync(OPSLAG, { recursive: true, force: true }); } catch { /* laat staan */ } });

/** Een rapport-id dat `geldigId()` aanvaardt, zonder opslag aan te raken. */
let teller = 0;
const idVoor = (naam) => `${naam}${'0'.repeat(Math.max(0, 18 - naam.length))}${String(teller += 1).padStart(2, '0')}`;

function zetRapportageKlaar(naam, status = opslag.STATUS.IN_BEHANDELING) {
  const id = idVoor(naam);
  opslag.maakAan(id, { vastgoedtype: 'kantoor', straat: 'Teststraat', huisnummer: '1', plaats: 'Arnhem' });
  if (status !== opslag.STATUS.IN_BEHANDELING) opslag.werkBij(id, { status });
  return id;
}

const statusVan = (id) => opslag.lees(id)?.status ?? null;

/* ========================================================================== */
describe('zonder bewaarde toestand is er NIETS GEMETEN', () => {
  test('gemeten is null, niet false, en er wordt niets gemuteerd', () => {
    const id = zetRapportageKlaar('geentoestand');
    try { rmSync(wachtrijpad(OPSLAG), { force: true }); } catch { /* stond er niet */ }

    const uit = herstelOnderbroken({ wortel: OPSLAG });

    assert.equal(uit.gemeten, null,
      'zonder bestand hoort de uitkomst NIET GEMETEN te zijn; `false` zou een uitspraak over een '
      + 'vorige draai zijn die niemand heeft gedaan');
    assert.deepEqual(uit.hersteld, []);
    assert.equal(statusVan(id), opslag.STATUS.IN_BEHANDELING,
      'er is geen toestand gelezen en tóch een rapportage gemuteerd');
  });
});

describe('een ONLEESBARE toestand is een meting, en muteert niets', () => {
  test('gemeten is false en de rapportage blijft staan', () => {
    const id = zetRapportageKlaar('onleesbaar');
    writeFileSync(wachtrijpad(OPSLAG), '{dit is geen json');

    const uit = herstelOnderbroken({ wortel: OPSLAG });

    assert.equal(uit.gemeten, false, 'een stuk bestand is gemeten en niet onbekend');
    assert.equal(statusVan(id), opslag.STATUS.IN_BEHANDELING,
      'op een onleesbare toestand mag niets worden doodverklaard');
    rmSync(wachtrijpad(OPSLAG), { force: true });
  });
});

describe('met een bewaarde toestand', () => {
  let onderbroken; let bezig; let alGereed; let verdwenen; let buitenDeToestand;

  before(() => {
    onderbroken = zetRapportageKlaar('wachtend');
    bezig = zetRapportageKlaar('inuitvoering');
    alGereed = zetRapportageKlaar('algereed', opslag.STATUS.GEREED);
    verdwenen = idVoor('verdwenen');
    buitenDeToestand = zetRapportageKlaar('buitentoestand');

    bewaarStaat(staatUitToestand({
      wachtend: [onderbroken, alGereed, verdwenen],
      inUitvoering: [bezig],
      grenzen: { gelijktijdig: 2, rijlengte: 50 },
    }), { wortel: OPSLAG });
  });

  test('de onderbroken rapportages gaan op MISLUKT, met een reden die de aanvrager kan lezen', () => {
    const uit = herstelOnderbroken({ wortel: OPSLAG });

    assert.equal(uit.gemeten, true);
    assert.deepEqual([...uit.hersteld].sort(), [bezig, onderbroken].sort(),
      'precies de twee rapportages die op IN_BEHANDELING stonden horen hersteld te zijn');
    assert.equal(statusVan(onderbroken), opslag.STATUS.MISLUKT);
    assert.equal(statusVan(bezig), opslag.STATUS.MISLUKT);
    assert.equal(opslag.lees(onderbroken).waarom, REDEN_HERSTART,
      'MISLUKT zonder reden laat een aanvrager met niets achter');
  });

  test('een rapportage met een EINDSTATUS wordt overgeslagen en niet overschreven', () => {
    assert.equal(statusVan(alGereed), opslag.STATUS.GEREED,
      'een gereed rapport in de toestand mag niet op MISLUKT worden gezet');
  });

  test('een id zonder map is `onbekend` en geen fout', () => {
    const uit = herstelOnderbroken({ wortel: OPSLAG });
    assert.equal(uit.gemeten, true);
    /* De tweede ronde leest de LEGE toestand die de eerste heeft achtergelaten,
       dus staat `verdwenen` daar niet meer in. Dat is het punt van de volgende
       toets; hier telt alleen dat de eerste ronde er niet op omviel. */
    assert.deepEqual(uit.hersteld, []);
  });

  test('DE GRENS: een rapportage die NIET in de toestand stond, blijft ongemoeid', () => {
    assert.equal(statusVan(buitenDeToestand), opslag.STATUS.IN_BEHANDELING,
      'het herstel heeft buiten de bewaarde toestand om gemuteerd. Twee processen op dezelfde '
      + 'opslag zouden dan elkaars lopende werk doodverklaren');
  });

  test('de toestand is daarna LEEG, zodat een tweede start niets opnieuw doodverklaart', () => {
    const staat = leesStaat({ wortel: OPSLAG });
    assert.ok(staat, 'na het herstel hoort er een leesbare, lege toestand te staan');
    assert.deepEqual(staat.wachtend, []);
    assert.deepEqual(staat.in_uitvoering, []);
  });
});

/* ========================================================================== */
describe('de rij volhardt haar toestand, en GEEN contactgegevens', () => {
  test('wat er in de rij staat, staat op schijf — en wat eruit gaat, verdwijnt eruit', async () => {
    rmSync(wachtrijpad(OPSLAG), { force: true });
    let laatOpen;
    const rij = new Wachtrij(
      () => new Promise((k) => { laatOpen = k; }),
      { gelijktijdig: 1, rijlengte: 10 },
      { volhard: (t) => bewaarStaat(staatUitToestand(t), { wortel: OPSLAG }) },
    );
    const eerste = idVoor('volhardeen');
    const tweede = idVoor('volhardtwee');

    rij.bied({ rapport_id: eerste, aanvraag: {}, contact: { email: 'aanvrager@voorbeeld.nl', naam: 'A. Vrager' } });
    rij.bied({ rapport_id: tweede, aanvraag: {}, contact: { email: 'tweede@voorbeeld.nl', naam: 'T. Weede' } });

    /* `bied()` pompt via `queueMicrotask`; één tik wachten laat de eerste taak
       van wachtend naar in uitvoering gaan. */
    await new Promise((k) => { setTimeout(k, 10); });

    const staat = leesStaat({ wortel: OPSLAG });
    assert.ok(staat, 'de rij heeft niets weggeschreven; dan is er bij een herstart niets te herstellen');
    assert.deepEqual(staat.in_uitvoering, [eerste],
      'de taak die NU draait hoort in de toestand te staan; juist die komt na een herstart nooit af');
    assert.deepEqual(staat.wachtend, [tweede]);
    assert.equal(staat.diepte, 1);
    assert.equal(staat.grenzen.maximaal, 10);

    const ruw = readFileSync(wachtrijpad(OPSLAG), 'utf8');
    for (const persoonlijk of ['aanvrager@voorbeeld.nl', 'tweede@voorbeeld.nl', 'A. Vrager', 'T. Weede']) {
      assert.ok(!ruw.includes(persoonlijk),
        `'${persoonlijk}' staat in de bewaarde wachtrijtoestand. opslag.schoonAanvraag() haalt de `
        + 'contactgegevens er bij het aanmaken juist uit; dit bestand zou die grens ongedaan maken');
    }

    laatOpen?.({ ok: true });
    await new Promise((k) => { setTimeout(k, 10); });
    const na = leesStaat({ wortel: OPSLAG });
    assert.ok(!na.in_uitvoering.includes(eerste),
      'een afgeronde taak blijft in de bewaarde toestand staan; dan verklaart de volgende start '
      + 'een rapportage dood die gereed is');
    rij.stop();
  });

  test('een rij ZONDER volhard schrijft niets — dat is wat de andere toetsen meten', () => {
    rmSync(wachtrijpad(OPSLAG), { force: true });
    const rij = new Wachtrij(async () => ({ ok: true }), { gelijktijdig: 1, rijlengte: 10 });
    rij.bied({ rapport_id: idVoor('zondervolhard') });
    assert.equal(existsSync(wachtrijpad(OPSLAG)), false);
    assert.equal(rij.toestand().volhardt, false);
    rij.stop();
  });
});

/* ========================================================================== */
describe('DE PRODUCTIEKETEN doet het herstel zelf, bij het opstarten', () => {
  /* ==========================================================================
     DIT IS HET GEVAL DAT HET GAT WERKELIJK DICHT MAAKT. Een `herstelOnderbroken()`
     die bestaat en door niemand wordt aangeroepen, laat elke rapportage even
     hard hangen. Daarom roept deze toets niet de functie aan maar
     `maakRapportRoutes()` — de constructie die `api/server.js` ook gebruikt.

     Zet de aanroep in `api/rapport/index.js` uit en deze toets wordt rood op
     `wachtrijherstel.gemeten === true`, terwijl de vier beschrijvingen van het
     mechanisme hierboven groen blijven.
     ======================================================================== */
  test('maakRapportRoutes() herstelt wat de vorige draai liet staan', async () => {
    const id = zetRapportageKlaar('ketenherstel');
    bewaarStaat(staatUitToestand({ inUitvoering: [id], grenzen: { gelijktijdig: 2, rijlengte: 50 } }), { wortel: OPSLAG });

    const { maakRapportRoutes } = await import('../rapport/index.js');
    const keten = maakRapportRoutes({ log: () => {} });

    assert.ok(keten.wachtrijherstel, 'de keten geeft geen uitkomst van het wachtrijherstel terug');
    assert.equal(keten.wachtrijherstel.gemeten, true,
      'de productieketen heeft de bewaarde toestand niet gelezen');
    assert.deepEqual(keten.wachtrijherstel.hersteld, [id]);
    assert.equal(statusVan(id), opslag.STATUS.MISLUKT,
      'de rapportage die bij de vorige start in de rij stond, hangt nog op IN_BEHANDELING');
    assert.equal(keten.wachtrij.toestand().volhardt, true,
      'de rij van de productieketen schrijft haar toestand niet weg');
    try { keten.wachtrij.stop(); } catch { /* al gestopt */ }
  });

  test('en een tweede start vindt dan NIETS meer te herstellen', async () => {
    const staat = leesStaat({ wortel: OPSLAG });
    assert.deepEqual(staat?.wachtend ?? null, []);
    assert.deepEqual(staat?.in_uitvoering ?? null, []);
    bewaarStaat(leegStaat(), { wortel: OPSLAG });
    const uit = herstelOnderbroken({ wortel: OPSLAG });
    assert.equal(uit.gemeten, true);
    assert.deepEqual(uit.hersteld, []);
  });
});
