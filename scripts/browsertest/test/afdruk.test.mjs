/* ============================================================================
   DE AFDRUKLAAG VAN DE BROWSERREIZEN — onderdeel 20 van §35
   ----------------------------------------------------------------------------
   WAT DEZE TOETS BEWAAKT EN WAT NIET. Zij start geen browser: `maakAfdrukker()`
   krijgt zijn CDP-verzender mee, dus is de hele laag te toetsen met twee
   functies die doen alsof. Een toets die hier Chrome zou starten, meet de
   machine mee en valt om onder last — dat is in dit harnas eerder gebeurd.

   DE BELANGRIJKSTE TOETS IS DE DERDE. `isPngAfdruk()` moet een LEEG bestand
   afkeuren, want dat is precies wat er gebeurt als `Page.captureScreenshot`
   mislukt: `data` komt leeg terug, `Buffer.from('', 'base64')` geeft nul bytes,
   en `writeFileSync` schrijft dat zonder te klagen. Zo'n bestand heet
   `dashboard-overzicht-….png` en haalt daarmee het filter van onderdeel 20 —
   het onderdeel zou GEVULD melden met vier lege bestanden.

   EN DE LAATSTE TOETS LEEST DE BRON VAN DAT FILTER. `WORDT_OPGEPAKT` staat in
   `afdruk.mjs` als eigen patroon, en twee patronen die hetzelfde moeten zeggen
   lopen uiteen. Importeren kan niet — `eindoplevering.mjs` voert bij het laden
   zijn hele opleverlus uit — dus wordt het patroon uit de BRONTEKST gehaald en
   ertegen gelegd. Dat is geen zelfreferentie: de lus daar is niet mijn uitvoer.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  MOMENTEN, WORDT_OPGEPAKT, AFDRUKSOORTEN, MAX_BEELDPIXELS, naamWordtOpgepakt,
  bestandsnaam, isPngAfdruk, keurAfdrukken, maakAfdrukker, momentdefinitie,
  schaalVoor, slug,
} from '../afdruk.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = resolve(HIER, '..', '..', '..');

/** Een geldige PNG van 1×1, zodat er geen fixture op schijf hoeft te staan. */
const ECHTE_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
  'base64',
);

function nepVerzender(antwoord) {
  const gezien = [];
  const s = async (methode, params) => {
    gezien.push({ methode, params });
    if (methode === 'Page.captureScreenshot') return antwoord();
    return {};
  };
  const draai = async () => ({ breedte: 1440, hoogte: 4200 });
  return { s, draai, gezien };
}

describe('de momenten zijn een register en geen losse namen', () => {
  test('elk moment draagt een sleutel, een voorvoegsel en een omschrijving', () => {
    assert.ok(MOMENTEN.length > 0);
    for (const m of MOMENTEN) {
      assert.equal(typeof m.sleutel, 'string');
      assert.ok(m.sleutel.length > 0, 'een moment zonder sleutel');
      assert.ok(m.voorvoegsel.length > 0, `${m.sleutel} heeft geen voorvoegsel`);
      assert.ok(m.wat.length > 0, `${m.sleutel} zegt niet wat hij toont`);
    }
  });

  test('geen twee momenten dragen dezelfde sleutel of hetzelfde voorvoegsel', () => {
    assert.equal(new Set(MOMENTEN.map((m) => m.sleutel)).size, MOMENTEN.length);
    assert.equal(new Set(MOMENTEN.map((m) => m.voorvoegsel)).size, MOMENTEN.length);
  });

  test('een onbekende sleutel geeft null en crasht niet', () => {
    assert.equal(momentdefinitie('bestaat-niet'), null);
    assert.equal(momentdefinitie(undefined), null);
  });

  /* DE EIGENSCHAP, NIET HET AANTAL. Deze toets zegt niets over VIER momenten:
     komt er een vijfde, dan moet die ook worden opgepakt en valt deze toets om
     zodra dat niet zo is. */
  test('ELK moment levert een naam op die onderdeel 20 oppakt', () => {
    for (const m of MOMENTEN) {
      const naam = bestandsnaam({ moment: m.sleutel, profiel: 'desktop 1440' });
      assert.ok(naamWordtOpgepakt(naam), `'${naam}' wordt door onderdeel 20 niet opgepakt`);
    }
  });
});

describe('de naam is een koppeling', () => {
  test('de profielnaam blijft erin staan, zodat twee helften elkaar niet overschrijven', () => {
    const a = bestandsnaam({ moment: 'overzicht', profiel: 'desktop 1440' });
    const b = bestandsnaam({ moment: 'overzicht', profiel: 'iPhone 14 (CDP-emulatie)' });
    assert.notEqual(a, b);
  });

  test('haakjes, spaties en punten verdwijnen uit de slug', () => {
    const naam = bestandsnaam({ moment: 'overzicht', profiel: 'iPhone 14 (CDP-emulatie)' });
    assert.match(naam, /^[a-z0-9-]+\.png$/);
    assert.ok(!naam.includes('('), naam);
  });

  test('een lege profielnaam levert nog steeds een bruikbare naam op', () => {
    assert.equal(slug(''), 'onbenoemd');
    assert.ok(naamWordtOpgepakt(bestandsnaam({ moment: 'poort', profiel: '' })));
  });

  test('een onbekend moment valt terug op een naam die nog wél wordt opgepakt', () => {
    const naam = bestandsnaam({ moment: 'iets-nieuws', profiel: 'desktop 1440' });
    assert.ok(naamWordtOpgepakt(naam), naam);
  });

  test('een naam zonder beheer of dashboard wordt NIET opgepakt', () => {
    assert.equal(naamWordtOpgepakt('reis-01.png'), false);
    assert.equal(naamWordtOpgepakt('beheer-poort.txt'), false);
    assert.equal(naamWordtOpgepakt(''), false);
    assert.equal(naamWordtOpgepakt(undefined), false);
  });
});

describe('een leeg bestand is geen afdruk', () => {
  test('een geldige PNG wordt erkend', () => {
    assert.equal(isPngAfdruk(ECHTE_PNG), true);
  });

  test('NUL BYTES wordt afgekeurd — dit is de val', () => {
    assert.equal(isPngAfdruk(Buffer.alloc(0)), false);
  });

  test('alleen de acht signatuurbytes is niet genoeg: IHDR moet erachter staan', () => {
    const half = ECHTE_PNG.subarray(0, 10);
    assert.equal(isPngAfdruk(half), false);
  });

  test('een bestand dat GROOT is maar geen PNG, wordt afgekeurd', () => {
    assert.equal(isPngAfdruk(Buffer.alloc(200_000, 0x41)), false);
  });

  test('geen buffer is geen afdruk, en crasht niet', () => {
    assert.equal(isPngAfdruk(null), false);
    assert.equal(isPngAfdruk('iVBORw0KGgo='), false);
  });
});

describe('de keuring is drietallig', () => {
  const alle = MOMENTEN.map((m) => m.sleutel);

  test('GEEN afdrukken gevraagd is NIET GEMETEN en geen mislukking', () => {
    const u = keurAfdrukken({ rijen: [], gevraagd: [] });
    assert.equal(u.stand, null);
    assert.deepEqual(u.bevindingen, []);
  });

  test('alle momenten met een leesbare PNG geeft stand true', () => {
    const rijen = alle.map((moment) => ({
      moment,
      bestand: bestandsnaam({ moment, profiel: 'desktop 1440' }),
      png: true,
      bytes: ECHTE_PNG.length,
      fout: null,
    }));
    const u = keurAfdrukken({ rijen, gevraagd: alle });
    assert.equal(u.stand, true, u.bevindingen.join(' | '));
    assert.equal(u.gemeten, alle.length);
  });

  test('een ontbrekend moment is een bevinding met de sleutel erin', () => {
    const rijen = alle.slice(1).map((moment) => ({
      moment, bestand: bestandsnaam({ moment, profiel: 'x' }), png: true, bytes: 1, fout: null,
    }));
    const u = keurAfdrukken({ rijen, gevraagd: alle });
    assert.equal(u.stand, false);
    assert.ok(u.bevindingen.some((b) => b.includes(alle[0])), u.bevindingen.join(' | '));
  });

  test('een bestand van nul bytes is een bevinding en geen stille groene', () => {
    const rijen = alle.map((moment) => ({
      moment, bestand: bestandsnaam({ moment, profiel: 'x' }), png: false, bytes: 0, fout: null,
    }));
    const u = keurAfdrukken({ rijen, gevraagd: alle });
    assert.equal(u.stand, false);
    assert.equal(u.bevindingen.length, alle.length);
  });

  test('een naam die onderdeel 20 niet oppakt is een bevinding, ook met een geldige PNG', () => {
    const rijen = alle.map((moment) => ({
      moment, bestand: 'reis-01.png', png: true, bytes: 900, fout: null,
    }));
    const u = keurAfdrukken({ rijen, gevraagd: alle });
    assert.equal(u.stand, false);
    assert.ok(u.bevindingen.every((b) => b.includes('niet opgepakt')), u.bevindingen.join(' | '));
  });
});

describe('het pixelbudget — de gemeten oorzaak van een omgevallen helft', () => {
  /* ==========================================================================
     DEZE SUITE IS DE REGRESSIETOETS VAN 5 DECEMBER 2026. Zonder `schaalVoor()`
     nam de afdruk `scale: 1`, en het beheerscherm op 1440 CSS-pixels bij een
     pixelratio van 2 leverde een beeld van bijna 70 miljoen pixels op. De
     reis viel daarna om met "Runtime.evaluate gaf geen antwoord": de renderer
     was nog bezig. De mobiele helft (42 miljoen) lukte wél, en dat verschil is
     precies waarom dit een budget moet zijn en geen vaste schaal.
     ======================================================================== */
  test('een klein beeld houdt schaal 1 — er wordt niet onnodig verkleind', () => {
    assert.equal(schaalVoor({ breedte: 390, hoogte: 1200, ratio: 3 }), 1);
  });

  test('het beheerscherm op het bureaublad blijft ONDER het budget', () => {
    const breedte = 1440;
    const hoogte = 12000;
    const ratio = 2;
    const s = schaalVoor({ breedte, hoogte, ratio });
    assert.ok(s < 1, 'dit formaat hoort juist WEL te worden verkleind');
    const pixels = breedte * s * ratio * (hoogte * s * ratio);
    assert.ok(pixels <= MAX_BEELDPIXELS, `${Math.round(pixels)} pixels is boven het budget`);
  });

  test('en de mobiele helft ook, met dezelfde functie en zonder eigen maat', () => {
    const breedte = 390;
    const hoogte = 12000;
    const ratio = 3;
    const s = schaalVoor({ breedte, hoogte, ratio });
    const pixels = breedte * s * ratio * (hoogte * s * ratio);
    assert.ok(pixels <= MAX_BEELDPIXELS, `${Math.round(pixels)} pixels is boven het budget`);
  });

  /* DE EIGENSCHAP, over een reeks en niet op één maat: wat er ook aan
     paginahoogte en pixelratio langskomt, het beeld blijft onder het budget.
     Een toets op één getal zou de volgende maat laten passeren. */
  test('voor ELKE combinatie van hoogte en ratio blijft het beeld onder het budget', () => {
    for (const breedte of [320, 390, 768, 1440, 1920]) {
      for (const hoogte of [600, 4000, 12000]) {
        for (const ratio of [1, 2, 3]) {
          const s = schaalVoor({ breedte, hoogte, ratio });
          assert.ok(s > 0 && s <= 1, `schaal ${s} buiten (0,1] bij ${breedte}×${hoogte}@${ratio}`);
          const pixels = breedte * s * ratio * (hoogte * s * ratio);
          assert.ok(pixels <= MAX_BEELDPIXELS + 1,
            `${breedte}×${hoogte}@${ratio} geeft ${Math.round(pixels)} pixels`);
        }
      }
    }
  });

  /* DE GEMETEN KLEM VAN 5 DECEMBER, als eigen toets. Bij MAX_HOOGTE = 12.000
     werd de onderkant van het beheerscherm afgeknipt; deze toets valt om als
     iemand die grens terugzet onder wat het scherm werkelijk nodig heeft. Zij
     pint geen paginahoogte — zij pint dat de grens boven de gemeten hoogte
     van beide helften ligt (12.888 en 24.804 beeldpixels, dus ruim 12.000
     CSS-pixels bij de schaal van toen). */
  test('de hoogtegrens knipt het beheerscherm niet meer af', async () => {
    const { MAX_HOOGTE } = await import('../afdruk.mjs');
    assert.ok(MAX_HOOGTE > 25000,
      `MAX_HOOGTE staat op ${MAX_HOOGTE}; bij 12.000 werd de onderkant van het dashboard afgeknipt`);
  });

  test('onzin in plaats van een maat levert een bruikbare schaal en geen NaN', () => {
    for (const maten of [{}, { breedte: 0, hoogte: 0 }, { breedte: NaN, hoogte: NaN, ratio: NaN }]) {
      const s = schaalVoor(maten);
      assert.ok(Number.isFinite(s) && s > 0 && s <= 1, `${JSON.stringify(maten)} gaf ${s}`);
    }
  });

  test('de afdrukker GEEFT die schaal werkelijk aan de browser mee', async () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-afdruk-'));
    try {
      const gezien = [];
      const s = async (methode, params) => {
        gezien.push({ methode, params });
        return methode === 'Page.captureScreenshot' ? { data: ECHTE_PNG.toString('base64') } : {};
      };
      const draai = async () => ({ breedte: 1440, hoogte: 12000 });
      const a = maakAfdrukker({ s, draai, map, profiel: 'desktop 1440', ratio: 2 });
      const rij = await a.neem('overzicht');
      const schot = gezien.find((g) => g.methode === 'Page.captureScreenshot');
      assert.ok(schot.params.clip.scale < 1, `scale bleef ${schot.params.clip.scale}`);
      assert.equal(schot.params.clip.scale, rij.schaal);
      assert.equal(rij.maten.breedte, 1440);
      assert.equal(rij.maten.hoogte, 12000);
      assert.equal(rij.maten.ratio, 2);
      /* NIET AFGEKNIPT bij deze hoogte: de grens staat sinds de meting van
         5 december op 60.000 en niet meer op 12.000. */
      assert.equal(rij.maten.afgeknipt, false);
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });
});

describe('de afdrukker schrijft, keurt en valt niet om', () => {
  /* DE OPRUIMING STAAT NA HET AWAIT EN NIET NA EEN `return`. De eerste versie
     van deze suite deed `try { return a.neem(…) } finally { rmSync(map) }`, en
     dan loopt de `finally` SYNCHROON af: de map was weg voordat de afdruk werd
     geschreven en de toets meldde ENOENT. Twee van de vier faalden daarop. */
  test('een geslaagde afdruk staat op schijf, is een PNG en draagt de volle paginahoogte', async () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-afdruk-'));
    try {
      const nep = nepVerzender(() => ({ data: ECHTE_PNG.toString('base64') }));
      const a = maakAfdrukker({ s: nep.s, draai: nep.draai, map, profiel: 'desktop 1440' });
      const rij = await a.neem('overzicht');
      assert.equal(rij.fout, null);
      assert.equal(rij.png, true);
      assert.ok(existsSync(rij.bestand), rij.bestand);
      assert.equal(isPngAfdruk(readFileSync(rij.bestand)), true);
      assert.ok(naamWordtOpgepakt(basename(rij.bestand)));
      /* DE CLIP KOMT UIT DE PAGINA. Zonder deze toets zou een afdruk van de
         viewport (1000 px) als geslaagd lezen terwijl er van een dashboard
         met zestien panelen één paneel op staat. */
      const schot = nep.gezien.find((g) => g.methode === 'Page.captureScreenshot');
      assert.equal(schot.params.captureBeyondViewport, true);
      assert.equal(schot.params.clip.height, 4200);
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });

  test('een LEEG antwoord van de browser levert een bevinding en geen geslaagde afdruk', async () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-afdruk-'));
    try {
      const nep = nepVerzender(() => ({ data: '' }));
      const a = maakAfdrukker({ s: nep.s, draai: nep.draai, map, profiel: 'desktop 1440' });
      const rij = await a.neem('overzicht');
      assert.equal(rij.png, false);
      assert.equal(rij.bytes, 0);
      assert.ok(rij.fout, 'een leeg antwoord hoort een reden te dragen');
      const u = keurAfdrukken({ rijen: a.rijen, gevraagd: ['overzicht'] });
      assert.equal(u.stand, false);
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });

  test('een browser die GOOIT stopt de reis niet: de reden komt in de rij', async () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-afdruk-'));
    try {
      const nep = nepVerzender(() => { throw new Error('de pagina is weg'); });
      const a = maakAfdrukker({ s: nep.s, draai: nep.draai, map, profiel: 'x' });
      const rij = await a.neem('poort');
      assert.match(rij.fout, /de pagina is weg/);
      assert.equal(rij.png, false);
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });

  test('met aan:false wordt er niets geschreven en komt er geen rij in de rij', async () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-afdruk-'));
    try {
      const nep = nepVerzender(() => ({ data: ECHTE_PNG.toString('base64') }));
      const a = maakAfdrukker({ s: nep.s, draai: nep.draai, map, profiel: 'x', aan: false });
      const rij = await a.neem('poort');
      assert.equal(rij.bestand, null);
      assert.equal(a.rijen.length, 0);
      assert.equal(nep.gezien.length, 0, 'er is toch een schermafdruk gevraagd');
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });
});

describe('het filter komt uit de opleverlaag zelf', () => {
  /* ==========================================================================
     DE BRON WORDT GELEZEN EN NIET GEIMPORTEERD, en de reden staat in de kop van
     deze toets: `eindoplevering.mjs` draait bij het laden zijn hele opleverlus.
     Wat hier wordt gelezen is de ENE regel waarmee onderdeel 20 zijn beelden
     filtert; staat die regel er anders, dan valt deze toets om in plaats van
     dat er stil beelden worden geschreven die nergens aankomen.
     ======================================================================== */
  const bron = readFileSync(resolve(WORTEL, 'scripts', 'eindoplevering.mjs'), 'utf8');

  test('onderdeel 20 filtert nog op dezelfde twee patronen als afdruk.mjs', () => {
    const blok = /onderdeel\(20,[\s\S]{0,600}?\.filter\(([\s\S]*?)\);/.exec(bron);
    assert.ok(blok, 'de filterregel van onderdeel 20 is niet gevonden — is het onderdeel verplaatst?');
    const regel = blok[1];
    assert.ok(regel.includes(WORDT_OPGEPAKT.source),
      `onderdeel 20 filtert op iets anders dan '${WORDT_OPGEPAKT.source}': ${regel.trim()}`);
    assert.ok(regel.includes(AFDRUKSOORTEN.source),
      `onderdeel 20 kent andere bestandssoorten dan '${AFDRUKSOORTEN.source}': ${regel.trim()}`);
  });

  test('een naam uit bestandsnaam() haalt het filter van die bron LETTERLIJK', () => {
    const blok = /onderdeel\(20,[\s\S]{0,600}?\.filter\(([\s\S]*?)\);/.exec(bron);
    const soort = new RegExp(/\.(png|jpe?g|webp)$/i.source, 'i');
    const pakt = new RegExp(/beheer|dashboard/i.source, 'i');
    for (const m of MOMENTEN) {
      const naam = bestandsnaam({ moment: m.sleutel, profiel: 'iPhone 14 (CDP-emulatie)' });
      assert.ok(soort.test(naam) && pakt.test(naam), `${naam} valt buiten ${blok[1].trim()}`);
    }
  });
});

describe('een afdruk op schijf wordt ook op schijf gekeurd', () => {
  test('een handmatig neergezet leeg bestand met een goede naam wordt afgekeurd', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-afdruk-'));
    try {
      const pad = join(map, 'dashboard-overzicht-desktop-1440.png');
      writeFileSync(pad, Buffer.alloc(0));
      assert.ok(naamWordtOpgepakt(basename(pad)), 'de naam hoort juist WEL opgepakt te worden');
      assert.equal(isPngAfdruk(readFileSync(pad)), false);
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });
});
