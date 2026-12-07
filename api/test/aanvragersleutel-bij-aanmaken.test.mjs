/* ============================================================================
   TOETS — DE PSEUDONIEME AANVRAGERSSLEUTEL WORDT BIJ HET AANMAKEN GEZET
   ----------------------------------------------------------------------------
   HET GEMETEN GAT (G-68fd0306). `aanvragerSleutel()` bestaat in
   `scripts/qa/privacy/bewaarbeleid.mjs`, maar `aanvrager_sleutel` werd alleen
   GELEZEN — en alleen door een toets geschreven. Geen opslag- of API-laag zette
   het veld, en de bron zegt dat zelf: "GEMETEN VANDAAG: nul, altijd". Daardoor
   gaf `vindVoorSleutel()` altijd `vindbaar: false` en was een
   verwijderingsverzoek op E-MAILADRES niet uit te voeren; dat moest op
   rapport_id.

   WAT HIER WORDT GEMETEN IS DE KOPPELING EN NIET DE OMGEVING. `aanvragerSleutel()`
   weigert zonder `RAPPORT_PERSOONSSLEUTEL`, met opzet en zonder terugval. Een
   toets die de peper gewoon zet, meet daarmee maar de helft. Hieronder staan
   dus BEIDE kanten:

     · ZONDER peper → geen sleutel in de meta, en de reden is opvraagbaar.
       Dit is óók het gedrag dat `scripts/qa/privacy/test/keten-privacy.test.mjs`
       vandaag meet, en dat blijft dus staan.
     · MET peper    → de sleutel staat in de meta, `vindVoorSleutel()` vindt de
       rapportage, en `opslag.verwijderVoorSleutel()` ruimt haar op.

   EN HET E-MAILADRES BLIJFT WEG. De sleutel is een HMAC met een peper; de toets
   leest de bytes van meta.json terug en eist dat het adres er niet in staat.

   GEEN NETWERK. Deze toets raakt de routes niet over HTTP — de aanroepplek in
   `POST /rapport` wordt met een broncontrole op `index.js` vastgepind, zodat de
   functie geen laag met nul aanroepers kan worden.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
const WERKMAP = mkdtempSync(join(tmpdir(), 'vibe-aanvragerssleutel-'));
process.env.RAPPORT_OPSLAG = WERKMAP;

/* ============================================================================
   DE PEPER GAAT ALS OMGEVINGSOBJECT MEE EN NIET VIA `process.env`
   ----------------------------------------------------------------------------
   GEMETEN, en het kostte een rode poort. Mijn eerste versie zette
   `process.env.RAPPORT_PERSOONSSLEUTEL = …` in de toetscode. De secretaudit in
   `scripts/qa/privacy/test/bewaarbeleid.test.mjs` scant de hele boom op
   `process.env.<naam met SLEUTEL/KEY/…>` in CODE en eist dat elke treffer in
   `SLEUTELVARIABELEN` staat; die lijst kent deze naam niet, dus viel die poort
   om op mijn toets.

   DE JUISTE VORM IS DE VORM DIE DE BRON ZELF GEBRUIKT. `aanvragerSleutel()`
   leest `omgeving.RAPPORT_PERSOONSSLEUTEL` met `process.env` als standaard, en
   `noteerAanvragerSleutel()` geeft dat object door. Een toets die de echte
   omgeving van het proces verbouwt, meet bovendien naast zichzelf: er draaien
   meer toetsen in hetzelfde proces.

   DAT DE POORT DEZE VARIABELE NIET KENT, IS EEN EIGEN BEVINDING. Zij is een
   geheim en hoort in `SLEUTELVARIABELEN`; de scan mist haar omdat de canonieke
   lezing via `omgeving.` gaat en niet via `process.env.`. Dat bestand valt
   buiten het eigendom van deze werkstroom en staat in het eindverslag.
   ========================================================================== */
const MET_PEPER = { RAPPORT_PERSOONSSLEUTEL: 'p'.repeat(48) };
const ZONDER_PEPER = {};

const opslag = await import('../rapport/opslag.js');
const { noteerAanvragerSleutel } = await import('../rapport/index.js');
const bewaar = await import('../../scripts/qa/privacy/bewaarbeleid.mjs');
const { zonderCommentaar } = await import('../../scripts/qa/statisch.mjs');

/* HET LOKALE DEEL IS MET OPZET GEEN WOORD DAT IN DE META VOORKOMT. Mijn eerste
   versie gebruikte `aanvrager@…`, en de controle 'het adres staat niet in de
   bytes' viel om op de VELDNAAM `aanvrager_sleutel`. Dat is een toets die een
   fictie meet: hij zou ook rood staan als de pseudonimisering perfect werkt. */
const ADRES = 'toetspersoon@voorbeeld.invalid';
const ANDER = 'tweedepersoon@voorbeeld.invalid';

const AANVRAAG = {
  vastgoedtype: 'kantoorpand',
  straat: 'Utrechtseweg', huisnummer: '310', plaats: 'Arnhem',
};

function maak(email, omgeving) {
  const id = opslag.nieuwId();
  opslag.maakAan(id, AANVRAAG);
  const uit = noteerAanvragerSleutel(id, email, { omgeving });
  return { id, uit };
}

/** De pseudonieme sleutel van dit adres, met de peper van deze toets. */
function sleutelVan(email, omgeving = MET_PEPER) {
  const s = bewaar.aanvragerSleutel(email, { omgeving });
  assert.equal(s.ok, true, s.waarom);
  return s.sleutel;
}

after(() => rmSync(WERKMAP, { recursive: true, force: true }));

describe('de functie bestaat en is uit de routelaag te gebruiken', () => {
  test('index.js exporteert noteerAanvragerSleutel()', () => {
    assert.equal(typeof noteerAanvragerSleutel, 'function',
      'zonder deze functie heeft de routelaag geen plek waar de sleutel wordt gezet');
  });
});

describe('ZONDER peper: niets verandert, en de reden is te lezen', () => {
  let gemaakt;
  before(() => { gemaakt = maak(ADRES, ZONDER_PEPER); });

  test('de meta draagt geen sleutel', () => {
    const meta = opslag.lees(gemaakt.id);
    assert.equal(meta.aanvrager_sleutel, undefined);
    assert.equal(meta.sleutel, undefined);
  });

  test('de uitkomst zegt WAAROM er geen sleutel is, en noemt de variabele', () => {
    assert.equal(gemaakt.uit.ok, false);
    assert.match(gemaakt.uit.waarom, /RAPPORT_PERSOONSSLEUTEL/);
  });

  test('opzoeken op e-mailadres is dan niet uitvoerbaar', () => {
    const v = bewaar.vindVoorSleutel({ wortel: WERKMAP, sleutel: sleutelVan(ADRES) });
    assert.equal(v.treffers.length, 0);
    assert.equal(v.zonderSleutel, v.totaal);
    assert.equal(v.vindbaar, false);
  });
});

describe('MET peper: de rapportage is op e-mailadres te vinden en te verwijderen', () => {
  let een; let twee; let vanEenAnder;

  before(() => {
    /* TWEE PANDEN VAN DEZELFDE PERSOON. Een verwijderingsverzoek gaat over een
       PERSOON; wie twee panden heeft laten doorrekenen, verwacht dat beide weg
       zijn. */
    een = maak(ADRES, MET_PEPER);
    twee = maak(ADRES, MET_PEPER);
    vanEenAnder = maak(ANDER, MET_PEPER);
  });

  test('de meta draagt de sleutel, en die begint met het versiemerk', () => {
    const meta = opslag.lees(een.id);
    assert.equal(een.uit.ok, true);
    assert.match(meta.aanvrager_sleutel, /^as1-/);
  });

  test('twee panden van dezelfde persoon krijgen DEZELFDE sleutel', () => {
    assert.equal(opslag.lees(een.id).aanvrager_sleutel, opslag.lees(twee.id).aanvrager_sleutel);
    assert.notEqual(opslag.lees(een.id).aanvrager_sleutel, opslag.lees(vanEenAnder.id).aanvrager_sleutel);
  });

  test('het e-mailadres staat NIET in de bytes van meta.json', () => {
    const bytes = readFileSync(join(WERKMAP, een.id, 'meta.json'), 'utf8');
    assert.equal(bytes.includes(ADRES), false, 'het adres zelf hoort niet in de opslag te staan');
    assert.equal(bytes.includes(ADRES.split('@')[0]), false, 'ook het lokale deel niet');
  });

  test('vindVoorSleutel() vindt precies de twee rapportages van deze persoon', () => {
    const v = bewaar.vindVoorSleutel({ wortel: WERKMAP, sleutel: sleutelVan(ADRES) });
    assert.equal(v.vindbaar, true);
    assert.deepEqual(v.treffers.sort(), [een.id, twee.id].sort());
  });

  test('verwijderVoorSleutel() ruimt haar ook werkelijk op, en laat de ander staan', () => {
    const uit = opslag.verwijderVoorSleutel(sleutelVan(ADRES));
    assert.equal(uit.verwijderd, 2);
    assert.equal(existsSync(join(WERKMAP, een.id)), false);
    assert.equal(existsSync(join(WERKMAP, twee.id)), false);
    assert.equal(existsSync(join(WERKMAP, vanEenAnder.id)), true,
      'de rapportage van een andere aanvrager mag niet meegaan');
  });

  test('een andere peper geeft een andere sleutel, dus de peper doet er echt toe', () => {
    const a = sleutelVan(ADRES);
    const b = sleutelVan(ADRES, { RAPPORT_PERSOONSSLEUTEL: 'q'.repeat(48) });
    assert.notEqual(a, b);
  });
});

describe('de randgevallen van de ingang', () => {
  test('zonder e-mailadres geen sleutel, en geen uitzondering', () => {
    const id = opslag.nieuwId();
    opslag.maakAan(id, AANVRAAG);
    for (const leeg of [undefined, null, '', '   ']) {
      const uit = noteerAanvragerSleutel(id, leeg, { omgeving: MET_PEPER });
      assert.equal(uit.ok, false, `'${String(leeg)}' hoort geen sleutel op te leveren`);
    }
    assert.equal(opslag.lees(id).aanvrager_sleutel, undefined);
  });

  test('een onbekende rapportage levert geen uitzondering en geen bestand op', () => {
    const uit = noteerAanvragerSleutel(opslag.nieuwId(), ADRES, { omgeving: MET_PEPER });
    assert.equal(uit.ok, false);
  });

  test('een te korte peper is GEEN sleutel en geen terugval op een vaste waarde', () => {
    const id = opslag.nieuwId();
    opslag.maakAan(id, AANVRAAG);
    const uit = noteerAanvragerSleutel(id, ADRES, { omgeving: { RAPPORT_PERSOONSSLEUTEL: 'kort' } });
    assert.equal(uit.ok, false);
    assert.equal(opslag.lees(id).aanvrager_sleutel, undefined);
  });
});

describe('de aanroepplek: POST /rapport zet de sleutel bij het aanmaken', () => {
  /* VAL: een laag met eigen toetsen en nul aanroepers. Deze controle leest de
     BRON van `index.js` zonder commentaar, zodat een toelichting die de
     aanroep beschrijft niet voor de aanroep zelf kan doorgaan. */
  const bron = zonderCommentaar(readFileSync(join(HIER, '..', 'rapport', 'index.js'), 'utf8'));

  test('`opslag.maakAan(` staat precies één keer in de routelaag', () => {
    const treffers = bron.match(/opslag\.maakAan\(/g) || [];
    assert.equal(treffers.length, 1, 'anders is niet te zeggen welke aanmaakplek is gedekt');
  });

  test('de aanroep staat binnen tien regels NA het aanmaken', () => {
    const regels = bron.split('\n');
    const i = regels.findIndex((r) => r.includes('opslag.maakAan('));
    assert.ok(i >= 0);
    const venster = regels.slice(i, i + 10).join('\n');
    assert.match(venster, /noteerAanvragerSleutel\(/,
      'POST /rapport hoort de sleutel te zetten op de plek waar de rapportage ontstaat');
  });
});
