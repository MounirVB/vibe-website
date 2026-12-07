/* ============================================================================
   DE CENTRALE ACTIVERINGSPROCEDURE — §24: VIJFTIEN STAPPEN, VIER MODI,
   IDEMPOTENT, EN NIETS HALF
   ----------------------------------------------------------------------------
   WAT DEZE TOETSEN MOETEN KUNNEN VINDEN:

     1. een VERANDERENDE stap die in een leesmodus toch wordt aangeroepen. Dat
        is niet te meten door te kijken of hij "niets deed": de toets geeft hem
        een `meet()` die GOOIT, en de draai moet gewoon slagen. Wordt hij
        aangeroepen, dan komt de uitzondering eruit;
     2. een eindstand die per draai verandert — dan betekent "idempotent"
        niets;
     3. een stap die bij de tweede draai opnieuw wordt uitgevoerd terwijl zij
        al GEREED staat, én het omgekeerde: een stap die NIET opnieuw draait
        terwijl zijn invoer wél is veranderd. Allebei zijn fout, en de tweede
        is de gevaarlijkere;
     4. een onderbroken draai die half werk laat staan: een stand BEZIG die
        stilzwijgend wordt overschreven in plaats van eerst teruggedraaid;
     5. een handeling die een ref weghaalt die inmiddels ergens anders naar
        wijst;
     6. een handeling die een ref zet op een NIET-goedgekeurde releasebron.

   GEEN ENKELE TOETS RAAKT DE ECHTE REPOSITORY OF ZET EEN REF. De git-aanroep
   en de takmaker zijn injecteerbaar, en het journaal staat in een
   wegwerpmap.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { BEVOEGDHEIDSVARIABELE, BEVOEGDHEIDSWOORD, MODI } from '../activeringsgrenzen.mjs';
import {
  HANDELINGEN,
  SMOKESET,
  STAND,
  STAPPEN,
  binnenDeRepository,
  draai,
  eindstandVan,
  herstelOnderbreking,
  nieuwJournaal,
  rollback,
  vingerafdrukVan,
} from '../activeringsstappen.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const werkmap = () => mkdtempSync(join(tmpdir(), 'vibe-activeringsjournaal-'));

/** Een releasebron zoals `bepaalReleasebron()` hem teruggeeft, zonder git. */
const BRON = Object.freeze({
  bron: 'GEBOUWD',
  sha: 'a'.repeat(40),
  boom: 'b'.repeat(40),
  goedgekeurd: true,
  controles: [{ naam: 'iets', uitslag: true, meting: 'goed' }],
  drift: { gemeten: true, gelijk: true, paden: 0, voorbeelden: [] },
  grond: 'nagebootst',
  takvoorstel: 'release/schoon-proef',
});

/* ============================================================================
   DE VIJFTIEN ONDERDELEN DIE §24 BIJ NAAM NOEMT
   ----------------------------------------------------------------------------
   HIER STAAT GEEN AANTAL ALS EIS, maar een DEKKING: elk onderdeel dat §24
   opsomt moet een stap hebben. Een zestiende stap mag erbij komen zonder dat
   deze toets omvalt — dat is met opzet, want een toets die een aantal pint,
   heeft in deze boom acht keer de reparatie tegengehouden die hij moest
   bewaken. Wat wél een eis is: geen van de vijftien mag WEGvallen.
   ========================================================================== */
const ONDERDELEN_24 = Object.freeze([
  'preflight', 'toegang', 'configuratie', 'releasecommit', 'secrets', 'licentie',
  'database', 'migratie', 'backup', 'integratie', 'vlaggen', 'deployment',
  'gezondheid', 'smoke', 'rollbackvoorbereiding',
]);

describe('§24 · het stappenregister dekt de vijftien onderdelen', () => {
  test('elk onderdeel dat §24 noemt heeft een stap', () => {
    const ids = new Set(STAPPEN.map((s) => s.id));
    for (const o of ONDERDELEN_24) {
      assert.ok(ids.has(o), `§24 noemt '${o}' en het stappenregister heeft er geen stap voor`);
    }
    assert.ok(STAPPEN.length >= ONDERDELEN_24.length,
      `het register draagt ${STAPPEN.length} stappen en §24 noemt ${ONDERDELEN_24.length} onderdelen`);
  });

  test('elke stap draagt een unieke sleutel, een naam en een meting', () => {
    const gezien = new Set();
    for (const s of STAPPEN) {
      assert.equal(typeof s.id, 'string');
      assert.ok(s.id.length > 0);
      assert.ok(!gezien.has(s.id), `twee stappen met sleutel ${s.id}`);
      gezien.add(s.id);
      assert.equal(typeof s.naam, 'string');
      assert.equal(typeof s.meet, 'function', `${s.id} draagt geen meet()`);
    }
  });

  test('geen van de vijftien controles verandert iets', () => {
    /* §24 NOEMT VIJFTIEN CONTROLES, geen handelingen. Zou er één op
       `verandert: true` komen te staan, dan zou zij in modus activering
       werkelijk iets doen zonder dat er een terugdraaiweg bij hoort — en
       precies dat is wat stap 15 bewaakt. */
    for (const s of STAPPEN) {
      assert.notEqual(s.verandert, true, `stap ${s.id} verandert iets en staat tussen de controles`);
    }
  });

  test('elke VERANDERENDE handeling draagt een terugdraaiweg', () => {
    const veranderend = HANDELINGEN.filter((h) => h.verandert === true);
    assert.ok(veranderend.length > 0,
      'er is geen enkele veranderende handeling; dan meten de idempotentie- en '
      + 'terugdraaitoetsen hieronder niets over de echte procedure');
    for (const h of veranderend) {
      assert.equal(typeof h.terugdraai, 'function', `${h.id} verandert iets zonder terugdraaiweg`);
    }
  });

  test('de smokeset noemt bestaande scripts en zegt per stuk of zij in droogloop draait', () => {
    assert.ok(SMOKESET.length > 0);
    for (const s of SMOKESET) {
      assert.equal(typeof s.pad, 'string');
      assert.equal(typeof s.wat, 'string');
      assert.equal(typeof s.draai_in_droogloop, 'boolean');
    }
    assert.ok(SMOKESET.some((s) => s.draai_in_droogloop),
      'geen enkele smoke draait in droogloop; dan is stap 14 in die modus een presentielijst');
  });

  /* ══════════════════════════════════════════════════════════════════════════
     WAT MET OPZET NIET DRAAIT, HOORT IN DE REGEL DIE IEMAND LEEST
     --------------------------------------------------------------------------
     GEMETEN OP 6 DECEMBER 2026. Stap 14 meldde in droogloop "1 smoke(s)
     gedraaid, 0 gezakt, 0 niet gemeten" terwijl de set er drie telt. De twee
     uitsluitingen zijn juist — `releasebranch.mjs` legt de releasevoorwaarden
     op de boom, `herstelproef.mjs` zet werkelijk terug — maar de lezer zag
     GOED met nul niet-gemeten en kon daar alleen uit opmaken dat de hele
     smokeset slaagde. Dat is precies de vorm die hier verboden is: een stap
     die niet is gedraaid heet NIET GEDRAAID mét reden, nooit GOED.

     Deze toets pint GEEN aantal — zij leidt het verwachte aantal uit SMOKESET
     zelf af, zodat een smoke erbij of eraf haar niet rood maakt.
     ======================================================================== */
  test('de droogloopmelding noemt de smokes die met opzet niet draaien', async () => {
    /* GEEN ECHTE DRAAI: de smokes zelf duren minuten en deze toets gaat over de
       FORMULERING. `smokeMelding()` is daarom zuiver, en stap 14 gebruikt haar. */
    const { smokeMelding } = await import('../activeringsstappen.mjs');
    const buiten = SMOKESET.filter((s) => !s.draai_in_droogloop);
    assert.ok(buiten.length > 0,
      'elke smoke draait in droogloop; dan is er niets uit te sluiten en meet deze toets niets');

    const m = smokeMelding({
      gedraaid: SMOKESET.filter((s) => s.draai_in_droogloop).map((s) => ({ pad: s.pad, gemeten: true, code: 0 })),
      gezakt: [],
      afgebroken: [],
      buitenDroogloop: buiten,
      totaal: SMOKESET.length,
    });
    const regel = `${m.meting} ${m.grond}`;
    for (const s of buiten) {
      assert.ok(regel.includes(s.pad),
        `de droogloopmelding noemt '${s.pad}' niet, terwijl die met opzet niet draait`);
      assert.ok(regel.includes(s.wat),
        `de melding noemt '${s.pad}' wel, maar niet waarom die smoke bestaat`);
    }
    assert.match(regel, /NIET GEDRAAID/,
      'de melding zegt nergens dat er iets niet is gedraaid; dan leest zij als een volledige set');
    assert.ok(!/0 niet gemeten/.test(m.meting),
      'de melding zegt "0 niet gemeten" terwijl er smokes buiten de droogloop vallen');
  });

  test('en draait alles in droogloop, dan staat er geen uitsluiting bij', async () => {
    /* De tegenproef. Zonder dit geval zou de regel hierboven ook groen staan
       als `smokeMelding()` die woorden ALTIJD toevoegt — en dan zou elke
       volledige droogloop onterecht als onvolledig lezen. */
    const { smokeMelding } = await import('../activeringsstappen.mjs');
    const m = smokeMelding({
      gedraaid: [{ pad: 'a.mjs', gemeten: true, code: 0 }],
      buitenDroogloop: [],
      totaal: 1,
    });
    assert.ok(!/NIET GEDRAAID/.test(`${m.meting} ${m.grond}`),
      'de melding zegt dat er iets niet is gedraaid terwijl de hele set draaide');
    assert.ok(!/met opzet niet/.test(m.meting));
  });
});

/* ============================================================================
   DE GRENS TUSSEN DE MODI
   ========================================================================== */
describe('§24 · een veranderende stap wordt in een leesmodus niet AANGEROEPEN', () => {
  /** Een handeling die omvalt zodra iemand haar aanroept. */
  const gooiendeHandeling = {
    id: 'proef-gooit',
    naam: 'een handeling die nooit mag draaien in een leesmodus',
    verandert: true,
    meet() { throw new Error('deze handeling is AANGEROEPEN in een leesmodus'); },
    terugdraai() { return { uitslag: true, meting: 'niets gedaan' }; },
  };

  for (const modus of [MODI.PREFLIGHT, MODI.DROOGLOOP]) {
    test(`modus ${modus} roept haar niet aan, en de draai slaagt`, async () => {
      const r = await draai({
        modus,
        stappen: [],
        handelingen: [gooiendeHandeling],
        ctx: { wortel: WORTEL, omgeving: {}, releasebron: BRON },
      });
      assert.equal(r.geweigerd, false);
      const regel = r.regels.find((x) => x.id === 'proef-gooit');
      assert.equal(regel.stand, STAND.OVERGESLAGEN_MODUS);
      assert.equal(regel.uitslag, null, 'een overgeslagen handeling kreeg een uitslag');
      assert.equal(r.samenvatting.overgeslagen, 1);
      assert.equal(r.samenvatting.fout, 0);
    });
  }

  test('in modus activering WORDT zij aangeroepen — de meethaak van deze groep', async () => {
    /* ZONDER DEZE TOETS MEET DE GRENS NIETS. Een motor die geen enkele
       handeling ooit aanroept, zou de twee toetsen hierboven groen houden. */
    let aangeroepen = 0;
    const r = await draai({
      modus: MODI.ACTIVERING,
      stappen: [],
      handelingen: [{
        id: 'proef-telt',
        naam: 'telt zijn aanroepen',
        verandert: true,
        meet() { aangeroepen += 1; return { uitslag: true, meting: `aanroep ${aangeroepen}` }; },
        terugdraai() { return { uitslag: true }; },
      }],
      ctx: { wortel: WORTEL, omgeving: {}, releasebron: BRON },
    });
    assert.equal(aangeroepen, 1);
    assert.equal(r.regels[0].stand, STAND.GEREED);
    assert.equal(r.regels[0].uitslag, true);
  });

  test('draai() weigert een modus die niet bestaat', async () => {
    await assert.rejects(
      () => draai({ modus: 'uitrollen', stappen: [], handelingen: [] }),
      /zonder geldige modus/,
    );
  });
});

/* ============================================================================
   IDEMPOTENTIE — DRIE EIGENSCHAPPEN, ELK APART GEMETEN
   ========================================================================== */
describe('§24 · idempotentie: twee keer draaien geeft dezelfde eindstand', () => {
  const stappen = [
    { id: 'a', nr: 1, naam: 'a', verandert: false, terugdraai: null, meet: () => ({ uitslag: true, meting: 'a' }) },
    { id: 'b', nr: 2, naam: 'b', verandert: false, terugdraai: null, meet: () => ({ uitslag: false, meting: 'b' }) },
    { id: 'c', nr: 3, naam: 'c', verandert: false, terugdraai: null, meet: () => ({ uitslag: null, meting: 'c' }) },
  ];

  test('dezelfde opstelling, dezelfde vingerafdruk', async () => {
    const ctx = { wortel: WORTEL, omgeving: {}, releasebron: BRON };
    const een = await draai({ modus: MODI.PREFLIGHT, stappen, handelingen: [], ctx });
    const twee = await draai({ modus: MODI.PREFLIGHT, stappen, handelingen: [], ctx });
    assert.equal(een.eindstand, twee.eindstand);
    assert.equal(een.eindstand.length, 64);
  });

  test('de eindstand draagt geen tijd en geen duur — anders zou hij altijd verschillen', () => {
    const regels = [{ id: 'a', uitslag: true }, { id: 'b', uitslag: null }];
    assert.equal(eindstandVan(regels, MODI.PREFLIGHT), eindstandVan(regels, MODI.PREFLIGHT));
    /* EN HIJ VERANDERT WEL ALS DE UITSLAG VERANDERT. Een vingerafdruk die
       altijd hetzelfde is, is net zo nutteloos als een die altijd verschilt. */
    assert.notEqual(
      eindstandVan(regels, MODI.PREFLIGHT),
      eindstandVan([{ id: 'a', uitslag: false }, { id: 'b', uitslag: null }], MODI.PREFLIGHT),
    );
    /* DE ORDE VAN DE REGELS MAG HEM NIET VERANDEREN: hij gaat over de
       eindstand, niet over de volgorde waarin er is gemeten. */
    assert.equal(
      eindstandVan(regels, MODI.PREFLIGHT),
      eindstandVan([...regels].reverse(), MODI.PREFLIGHT),
    );
    /* EN DE MODUS HOORT ER WEL IN: dezelfde uitslagen in een andere modus zijn
       een andere eindstand. */
    assert.notEqual(eindstandVan(regels, MODI.PREFLIGHT), eindstandVan(regels, MODI.DROOGLOOP));
  });

  test('NIET GEMETEN is in de eindstand iets anders dan FOUT', () => {
    assert.notEqual(
      eindstandVan([{ id: 'a', uitslag: null }], MODI.PREFLIGHT),
      eindstandVan([{ id: 'a', uitslag: false }], MODI.PREFLIGHT),
    );
  });
});

describe('§24 · idempotentie: een stap die al GEREED is, draait niet opnieuw', () => {
  test('met een journaal op schijf draait de handeling precies één keer', async () => {
    const pad = join(werkmap(), 'journaal.json');
    let aanroepen = 0;
    const handeling = {
      id: 'eenmalig',
      naam: 'mag precies één keer draaien',
      verandert: true,
      meet() { aanroepen += 1; return { uitslag: true, meting: `aanroep ${aanroepen}` }; },
      terugdraai() { return { uitslag: true }; },
    };
    const ctx = { wortel: WORTEL, omgeving: {}, releasebron: BRON };

    const een = await draai({
      modus: MODI.ACTIVERING, stappen: [], handelingen: [handeling], ctx,
      journaal: nieuwJournaal({ pad }),
    });
    assert.equal(aanroepen, 1);
    assert.equal(een.regels[0].stand, STAND.GEREED);

    /* EEN NIEUW JOURNAALOBJECT OP HETZELFDE PAD. Dat is wat er gebeurt als de
       procedure een tweede keer wordt gestart: een ander proces leest hetzelfde
       bestand. Zou de overslag alleen in het geheugen bestaan, dan zou deze
       toets de tweede aanroep meten. */
    const twee = await draai({
      modus: MODI.ACTIVERING, stappen: [], handelingen: [handeling], ctx,
      journaal: nieuwJournaal({ pad }),
    });
    assert.equal(aanroepen, 1, 'de handeling is bij de tweede draai opnieuw uitgevoerd');
    assert.equal(twee.regels[0].stand, STAND.AL_GEREED);
    assert.equal(twee.regels[0].uitslag, true, 'de eerder gemeten uitslag is niet overgenomen');
  });

  test('maar bij een GEWIJZIGDE invoer draait zij WEL opnieuw', async () => {
    /* DIT IS DE GEVAARLIJKE KANT. Idempotent mag niet "nooit meer" gaan
       betekenen: verandert de releasebron, dan is de eerdere uitkomst over een
       andere bron gemeten en hoort de stap opnieuw te lopen. Zonder deze toets
       zou een motor die alles één keer doet en daarna nooit meer, groen zijn. */
    const pad = join(werkmap(), 'journaal.json');
    let aanroepen = 0;
    const handeling = {
      id: 'opnieuw-bij-nieuwe-bron',
      naam: 'hangt aan de releasebron',
      verandert: true,
      meet() { aanroepen += 1; return { uitslag: true, meting: `aanroep ${aanroepen}` }; },
      terugdraai() { return { uitslag: true }; },
    };
    await draai({
      modus: MODI.ACTIVERING, stappen: [], handelingen: [handeling],
      ctx: { wortel: WORTEL, omgeving: {}, releasebron: BRON },
      journaal: nieuwJournaal({ pad }),
    });
    assert.equal(aanroepen, 1);
    const twee = await draai({
      modus: MODI.ACTIVERING, stappen: [], handelingen: [handeling],
      ctx: { wortel: WORTEL, omgeving: {}, releasebron: { ...BRON, boom: 'z'.repeat(40) } },
      journaal: nieuwJournaal({ pad }),
    });
    assert.equal(aanroepen, 2, 'de handeling is niet opnieuw gedraaid na een gewijzigde releasebron');
    assert.equal(twee.regels[0].stand, STAND.GEREED);
  });

  test('de vingerafdruk hangt aan de BOOM en niet aan de commit van de bron', () => {
    /* GEMETEN OP 5 DECEMBER 2026 OP DE ECHTE BOOM: twee bouwen van dezelfde
       werkboom geven dezelfde boom (70051918…) en een ANDERE commit, omdat
       commit-tree de klok meeneemt. Zou de vingerafdruk aan de commit hangen,
       dan zou elke draai alles opnieuw uitvoeren — het tegendeel van
       idempotent. */
    const stap = { id: 'x', naam: 'x', verandert: false, meet: () => ({ uitslag: true }) };
    const een = vingerafdrukVan(stap, { modus: MODI.PREFLIGHT, releasebron: BRON });
    const andereCommit = vingerafdrukVan(stap, {
      modus: MODI.PREFLIGHT, releasebron: { ...BRON, sha: 'f'.repeat(40) },
    });
    assert.equal(een, andereCommit, 'de vingerafdruk verandert mee met de commit-SHA');
    const andereBoom = vingerafdrukVan(stap, {
      modus: MODI.PREFLIGHT, releasebron: { ...BRON, boom: 'f'.repeat(40) },
    });
    assert.notEqual(een, andereBoom, 'de vingerafdruk verandert niet mee met de BOOM');
  });
});

/* ============================================================================
   NIETS HALF — DE ONDERBROKEN DRAAI
   ========================================================================== */
describe('§24 · een onderbroken draai laat niets half staan', () => {
  const handelingMetWeg = (gelogd) => ({
    id: 'onderbroken',
    naam: 'een handeling die halverwege is afgebroken',
    verandert: true,
    meet() { gelogd.push('meet'); return { uitslag: true, meting: 'gedaan' }; },
    terugdraai() { gelogd.push('terugdraai'); return { uitslag: true, meting: 'teruggedraaid' }; },
  });

  test('een BEZIG VERANDERENDE handeling wordt eerst teruggedraaid', async () => {
    const pad = join(werkmap(), 'journaal.json');
    const journaal = nieuwJournaal({ pad });
    journaal.schrijf('onderbroken', { stand: STAND.BEZIG, vingerafdruk: 'oud' });
    const gelogd = [];
    const r = await draai({
      modus: MODI.ACTIVERING,
      stappen: [],
      handelingen: [handelingMetWeg(gelogd)],
      ctx: { wortel: WORTEL, omgeving: {}, releasebron: BRON },
      journaal: nieuwJournaal({ pad }),
    });
    assert.equal(r.geweigerd, false);
    assert.deepEqual(r.herstel.teruggedraaid, ['onderbroken']);
    /* DE ORDE IS DE EIS: eerst terugdraaien, daarna opnieuw doen. Omgekeerd
       zou de tweede uitvoering bovenop een halve eerste komen. */
    assert.deepEqual(gelogd, ['terugdraai', 'meet']);
  });

  test('een BEZIG handeling ZONDER terugdraaiweg laat de procedure WEIGEREN te beginnen', async () => {
    const pad = join(werkmap(), 'journaal.json');
    const journaal = nieuwJournaal({ pad });
    journaal.schrijf('zonder-weg', { stand: STAND.BEZIG, vingerafdruk: 'oud' });
    let gedraaid = 0;
    const r = await draai({
      modus: MODI.ACTIVERING,
      stappen: [{ id: 'later', nr: 1, naam: 'later', verandert: false, meet() { gedraaid += 1; return { uitslag: true }; } }],
      handelingen: [{
        id: 'zonder-weg', naam: 'geen terugdraaiweg', verandert: true,
        meet() { gedraaid += 1; return { uitslag: true }; },
        terugdraai: null,
      }],
      ctx: { wortel: WORTEL, omgeving: {}, releasebron: BRON },
      journaal: nieuwJournaal({ pad }),
    });
    assert.equal(r.geweigerd, true);
    assert.deepEqual(r.regels, []);
    assert.equal(gedraaid, 0, 'er is een stap gedraaid terwijl de procedure had moeten weigeren');
    assert.equal(r.herstel.vastgelopen.length, 1);
    assert.match(r.herstel.vastgelopen[0].waarom, /terugdraaiweg/);
  });

  test('een BEZIG LEZENDE stap blokkeert niets — zij kan niets hebben achtergelaten', async () => {
    const pad = join(werkmap(), 'journaal.json');
    const journaal = nieuwJournaal({ pad });
    journaal.schrijf('leest', { stand: STAND.BEZIG, vingerafdruk: 'oud' });
    const r = await draai({
      modus: MODI.PREFLIGHT,
      stappen: [{ id: 'leest', nr: 1, naam: 'leest', verandert: false, meet: () => ({ uitslag: true, meting: 'ok' }) }],
      handelingen: [],
      ctx: { wortel: WORTEL, omgeving: {}, releasebron: BRON },
      journaal: nieuwJournaal({ pad }),
    });
    assert.equal(r.geweigerd, false);
    assert.deepEqual(r.herstel.opgeruimd, ['leest']);
    assert.equal(r.regels[0].stand, STAND.GEREED);
  });

  test('een BEZIG regel voor een ONBEKENDE stap laat de procedure weigeren', async () => {
    /* EEN JOURNAAL VAN EEN ANDERE VERSIE van deze procedure. Hem stil
       weggooien zou een afgebroken handeling kunnen verbergen. */
    const pad = join(werkmap(), 'journaal.json');
    const journaal = nieuwJournaal({ pad });
    journaal.schrijf('bestaat-niet-meer', { stand: STAND.BEZIG });
    const r = await draai({
      modus: MODI.PREFLIGHT, stappen: [], handelingen: [],
      ctx: { wortel: WORTEL, omgeving: {}, releasebron: BRON },
      journaal: nieuwJournaal({ pad }),
    });
    assert.equal(r.geweigerd, true);
    assert.match(r.herstel.vastgelopen[0].waarom, /niet kent/);
  });

  test('een stap die OMVALT komt op MISLUKT en laat de rest doorlopen', async () => {
    const r = await draai({
      modus: MODI.PREFLIGHT,
      stappen: [
        { id: 'valt', nr: 1, naam: 'valt om', verandert: false, meet() { throw new Error('kapot'); } },
        { id: 'daarna', nr: 2, naam: 'daarna', verandert: false, meet: () => ({ uitslag: true }) },
      ],
      handelingen: [],
      ctx: { wortel: WORTEL, omgeving: {}, releasebron: BRON },
    });
    const valt = r.regels.find((x) => x.id === 'valt');
    assert.equal(valt.stand, STAND.MISLUKT);
    assert.equal(valt.uitslag, false);
    assert.match(valt.grond, /kapot/);
    assert.equal(r.regels.find((x) => x.id === 'daarna').uitslag, true);
  });

  test('herstelOnderbreking() raakt een GEREED regel niet aan', async () => {
    const journaal = nieuwJournaal();
    journaal.schrijf('klaar', { stand: STAND.GEREED, vingerafdruk: 'x', uitslag: true });
    const h = await herstelOnderbreking({
      journaal,
      stappen: [{ id: 'klaar', verandert: true, terugdraai: () => ({ uitslag: true }) }],
      ctx: {},
    });
    assert.equal(h.ok, true);
    assert.deepEqual(h.teruggedraaid, []);
    assert.equal(journaal.lees('klaar').stand, STAND.GEREED);
  });
});

/* ============================================================================
   HET JOURNAAL
   ========================================================================== */
describe('§24 · het journaal ligt buiten de repository en liegt niet over zichzelf', () => {
  test('een pad IN de repository wordt geweigerd', () => {
    assert.throws(
      () => nieuwJournaal({ pad: join(WORTEL, 'uitvoer', 'journaal.json') }),
      /niet in de repository/,
    );
    assert.throws(() => nieuwJournaal({ pad: WORTEL }), /niet in de repository/);
  });

  test('binnenDeRepository() laat zich niet foppen door een naam die ermee begint', () => {
    assert.equal(binnenDeRepository(join(WORTEL, 'data', 'x.json'), WORTEL), true);
    assert.equal(binnenDeRepository(WORTEL, WORTEL), true);
    /* `…/vibe-website-elders` LIGT NIET IN `…/vibe-website`. Een vergelijking
       met alleen `startsWith` op de kale naam zou hem binnen rekenen. */
    assert.equal(binnenDeRepository(`${WORTEL}-elders/x.json`, WORTEL), false);
    assert.equal(binnenDeRepository(join(tmpdir(), 'x.json'), WORTEL), false);
  });

  test('een ONLEESBAAR journaal wordt niet als leeg behandeld', () => {
    /* STIL ALS LEEG BEHANDELEN zou een afgebroken activering onzichtbaar
       maken, en dat is precies de toestand waartegen §24 waarschuwt. */
    const pad = join(werkmap(), 'journaal.json');
    writeFileSync(pad, '{dit is geen json');
    assert.throws(() => nieuwJournaal({ pad }), /onleesbaar/);
  });

  test('wat er op schijf staat is te lezen door een ander proces', () => {
    const pad = join(werkmap(), 'journaal.json');
    const j = nieuwJournaal({ pad });
    j.schrijf('x', { stand: STAND.GEREED, uitslag: true });
    const gelezen = JSON.parse(readFileSync(pad, 'utf8'));
    assert.equal(gelezen.regels.x.stand, STAND.GEREED);
    assert.equal(nieuwJournaal({ pad }).lees('x').uitslag, true);
  });

  test('zonder pad bewaart het journaal niets', () => {
    const j = nieuwJournaal();
    j.schrijf('x', { stand: STAND.GEREED });
    assert.equal(j.pad, null);
    assert.equal(j.lees('x').stand, STAND.GEREED);
  });
});

/* ============================================================================
   ROLLBACK
   ========================================================================== */
describe('§24 · rollback draait de genoteerde handelingen terug, in omgekeerde orde', () => {
  test('alleen wat GEREED staat wordt teruggedraaid, en in omgekeerde orde', async () => {
    const orde = [];
    const maak = (id) => ({
      id,
      naam: id,
      verandert: true,
      meet: () => ({ uitslag: true }),
      terugdraai() { orde.push(id); return { uitslag: true, meting: `${id} terug` }; },
    });
    const journaal = nieuwJournaal();
    journaal.schrijf('een', { stand: STAND.GEREED });
    journaal.schrijf('twee', { stand: STAND.GEREED });
    const r = await rollback({ handelingen: [maak('een'), maak('twee')], ctx: {}, journaal });
    assert.deepEqual(orde, ['twee', 'een']);
    assert.equal(r.samenvatting.goed, 2);
    assert.equal(journaal.lees('een').stand, STAND.TERUGGEDRAAID);
  });

  test('een handeling die niet in het journaal staat wordt niet teruggedraaid', async () => {
    let geraakt = 0;
    const r = await rollback({
      handelingen: [{
        id: 'nooit-gedaan', naam: 'nooit gedaan', verandert: true,
        meet: () => ({ uitslag: true }),
        terugdraai() { geraakt += 1; return { uitslag: true }; },
      }],
      ctx: {},
      journaal: nieuwJournaal(),
    });
    assert.equal(geraakt, 0);
    assert.equal(r.regels[0].stand, 'NIETS_TE_DOEN');
    assert.equal(r.regels[0].uitslag, null);
  });

  test('draai() in modus rollback draait geen enkele CONTROLE', async () => {
    let gemeten = 0;
    const r = await draai({
      modus: MODI.ROLLBACK,
      stappen: [{ id: 'controle', nr: 1, naam: 'controle', verandert: false, meet() { gemeten += 1; return { uitslag: true }; } }],
      handelingen: [],
      ctx: { wortel: WORTEL, omgeving: {}, releasebron: BRON },
    });
    assert.equal(gemeten, 0, 'een rollback heeft een controle uitgevoerd');
    assert.equal(r.modus, MODI.ROLLBACK);
  });
});

/* ============================================================================
   DE ECHTE HANDELING — §17: DE ENE BRON VASTZETTEN
   ========================================================================== */
describe('§17 · de handeling die de releasebron vastzet, en haar terugdraaiweg', () => {
  const handeling = HANDELINGEN.find((h) => h.id === 'releasetak-vastzetten');

  function nagebootsteGit({ refs = {} } = {}) {
    const gezien = [];
    function g(args) {
      gezien.push(args.join(' '));
      if (args[0] === 'rev-parse') {
        const naam = args[args.length - 1].replace('refs/heads/', '');
        return refs[naam]
          ? { ok: true, uit: refs[naam], fout: '' }
          : { ok: false, uit: '', fout: '' };
      }
      if (args[0] === 'branch' && args[1] === '-D') {
        delete refs[args[2]];
        return { ok: true, uit: '', fout: '' };
      }
      return { ok: false, uit: '', fout: `onbekend: ${args.join(' ')}` };
    }
    g.gezien = gezien;
    return g;
  }

  test('zij bestaat, verandert iets en draagt een terugdraaiweg', () => {
    assert.ok(handeling, 'de handeling releasetak-vastzetten bestaat niet');
    assert.equal(handeling.verandert, true);
    assert.equal(typeof handeling.terugdraai, 'function');
  });

  test('zonder GOEDGEKEURDE bron wordt er geen ref gezet — de takmaker wordt niet aangeroepen', async () => {
    for (const bron of [null, { ...BRON, goedgekeurd: false }, { ...BRON, goedgekeurd: null }, { ...BRON, sha: null }]) {
      let aangeroepen = 0;
      const r = await handeling.meet({
        releasebron: bron,
        maakTakFn: () => { aangeroepen += 1; return { ok: true }; },
      });
      assert.equal(r.uitslag, false, `bron ${JSON.stringify(bron)} leverde uitslag ${r.uitslag} op`);
      assert.equal(aangeroepen, 0, 'er is een ref gezet op een niet-goedgekeurde bron');
    }
  });

  test('met een goedgekeurde bron zet zij precies één ref op precies die commit', async () => {
    const gezet = [];
    const r = await handeling.meet({
      releasebron: BRON,
      maakTakFn: (naam, commit) => { gezet.push({ naam, commit }); return { ok: true, naam }; },
    });
    assert.equal(r.uitslag, true, r.meting);
    assert.deepEqual(gezet, [{ naam: BRON.takvoorstel, commit: BRON.sha }]);
    assert.match(r.meting, /NIET gepusht/);
  });

  test('een weigering van de takmaker komt als FOUT terug en wordt niet weggepoetst', async () => {
    const r = await handeling.meet({
      releasebron: BRON,
      maakTakFn: () => ({ ok: false, waarom: 'de tak bestaat al' }),
    });
    assert.equal(r.uitslag, false);
    assert.match(r.meting, /bestaat al/);
  });

  test('terugdraaien verwijdert NIETS als de ref ergens anders naar wijst', async () => {
    /* DE GEVAARLIJKE KANT VAN EEN TERUGDRAAIWEG. Wijst de ref inmiddels naar
       een andere commit, dan heeft iemand anders hem verplaatst; hem dan
       weghalen is geen terugdraaien maar iets kapotmaken. */
    const git = nagebootsteGit({ refs: { [BRON.takvoorstel]: 'd'.repeat(40) } });
    const r = await handeling.terugdraai({ releasebron: BRON, gitFn: git });
    assert.equal(r.uitslag, false);
    assert.ok(!git.gezien.some((a) => a.includes('branch -D')),
      'er is een ref verwijderd die naar een andere commit wees');
  });

  test('terugdraaien verwijdert de ref die nog precies op onze commit staat', async () => {
    const git = nagebootsteGit({ refs: { [BRON.takvoorstel]: BRON.sha } });
    const r = await handeling.terugdraai({ releasebron: BRON, gitFn: git });
    assert.equal(r.uitslag, true, r.meting);
    assert.ok(git.gezien.some((a) => a === `branch -D ${BRON.takvoorstel}`),
      `de ref is niet verwijderd; gezien: ${git.gezien.join(' | ')}`);
  });

  test('terugdraaien op een ref die niet bestaat is GOED en geen fout', async () => {
    const git = nagebootsteGit({ refs: {} });
    const r = await handeling.terugdraai({ releasebron: BRON, gitFn: git });
    assert.equal(r.uitslag, true);
    assert.match(r.meting, /niets terug te draaien/);
  });

  test('de terugdraaiweg gebruikt NOOIT een vernietigend commando buiten branch -D', async () => {
    /* EEN TERUGDRAAIWEG DIE MEER DOET DAN ZIJ MOET, is zelf het gevaar. Deze
       toets legt vast welke git-acties zij mag gebruiken. */
    const git = nagebootsteGit({ refs: { [BRON.takvoorstel]: BRON.sha } });
    await handeling.terugdraai({ releasebron: BRON, gitFn: git });
    for (const aanroep of git.gezien) {
      assert.ok(/^rev-parse |^branch -D /.test(aanroep), `onverwachte git-actie: ${aanroep}`);
      assert.ok(!/push|reset|clean|filter-branch|update-ref/.test(aanroep), `gevaarlijke actie: ${aanroep}`);
    }
  });
});

/* ============================================================================
   DE NAAD TUSSEN DE PROCEDURE EN HAAR DOCUMENT
   ----------------------------------------------------------------------------
   De bron is de CODE en niet het document. Alles wat hieronder wordt
   vergeleken, wordt uit het stappenregister en de modi afgeleid — zodat een
   stap die erbij komt en niet wordt opgeschreven, hier omvalt in plaats van
   stil te verouderen.
   ========================================================================== */
describe('§24 · het document blijft gelijk aan de procedure', () => {
  const DOCPAD = join(WORTEL, 'docs', 'strategisch-dossier', 'activeringsprocedure.md');
  const doc = () => readFileSync(DOCPAD, 'utf8');

  test('het document noemt alle vier de modi bij naam', () => {
    const tekst = doc();
    for (const m of Object.values(MODI)) {
      assert.ok(tekst.includes(m), `het document noemt modus '${m}' niet`);
    }
  });

  test('het document noemt elke stap van het register bij naam', () => {
    const tekst = doc();
    for (const s of STAPPEN) {
      assert.ok(tekst.includes(s.naam),
        `stap '${s.naam}' staat in het register en niet in het document; dan moet een mens de `
        + 'broncode lezen om te weten wat de procedure controleert');
    }
  });

  test('het document noemt de bevoegdheidsvariabele en beide woorden', () => {
    const tekst = doc();
    assert.ok(tekst.includes(BEVOEGDHEIDSVARIABELE));
    for (const woord of Object.values(BEVOEGDHEIDSWOORD)) {
      assert.ok(tekst.includes(woord),
        `het woord voor een van de twee handelingen staat niet in het document: ${woord}`);
    }
  });

  test('het document draagt geen variabele MET een waarde erachter', () => {
    /* DE POORTEN HEBBEN DAT DEZE RONDE VIER KEER GEWEIGERD. Een naam met een
       `=` en iets erachter leest als een waarde, ook als het er geen is. */
    const metWaarde = [...doc().matchAll(/\b([A-Z][A-Z0-9_]{5,})\s*=\s*([^\s|`]+)/g)]
      .filter(([, , waarde]) => !['test', 'live'].includes(waarde.replace(/[`.,;)]+$/, '')));
    assert.deepEqual(metWaarde.map((m) => m[0]), [],
      'activeringsprocedure.md draagt een variabele MET een waarde erachter');
  });
});

/* ============================================================================
   DE MACHINELEESBARE UITVOER MOET TE PARSEN ZIJN
   ----------------------------------------------------------------------------
   GEMETEN DEFECT, 5 december 2026: `--modus droogloop --json` gaf GEEN geldige
   JSON. Het importeren van `api/server.js` schrijft bij het laden een regel
   naar stdout, en die regel kwam vóór het JSON-document te staan.

   DEZE TOETS DRAAIT NIET DE HELE PROCEDURE, want dat kost minuten aan poorten
   voor één eigenschap. Zij draait de ENE stap die de opstelling importeert, in
   een EIGEN proces, en meet of stdout daarna precies één regel draagt: de
   regel die zij zelf afdrukt.

   WAAROM EEN EIGEN PROCES EN NIET EEN HAAK OP `process.stdout`: de
   toetsrunner schrijft zijn eigen protocol over diezelfde stroom. Een haak
   hier ving dus de regels van de andere toetsen op en maakte de meting
   onbruikbaar — dat is bij de eerste versie van deze toets werkelijk gebeurd.
   ========================================================================== */
describe('§24 · de stap die de opstelling bevraagt, schrijft niets naar stdout', () => {
  test('in een eigen proces blijft stdout op precies de eigen regel staan', () => {
    const programma = [
      "const { STAPPEN } = await import('./scripts/activeringsstappen.mjs');",
      "const stap = STAPPEN.find((s) => s.id === 'gezondheid');",
      'const uit = await stap.meet({',
      "  wortel: process.cwd(), omgeving: {}, modus: 'droogloop',",
      "  releasebron: { bron: 'GEBOUWD', sha: 'a'.repeat(40), boom: 'b'.repeat(40), goedgekeurd: true },",
      '});',
      'process.stdout.write(JSON.stringify({ SENTINEL: true, uitslag: uit.uitslag, bewijs: uit.bewijs }));',
    ].join('\n');
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', programma], {
      cwd: WORTEL, encoding: 'utf8', timeout: 180000,
    });
    assert.notEqual(r.status, null, `het proces is afgebroken: ${r.stderr}`);
    assert.equal(r.status, 0, `het proces viel om: ${r.stderr}`);

    /* DE HELE STDOUT MOET HET SENTINEL-DOCUMENT ZIJN. Eén extra regel ervoor
       of erna maakt `--json` onparseerbaar, en dat is precies wat er gebeurde. */
    let geparsed;
    try {
      geparsed = JSON.parse(r.stdout);
    } catch (e) {
      assert.fail(`stdout is niet alleen het eigen document: ${JSON.stringify(r.stdout.slice(0, 300))}`);
    }
    assert.equal(geparsed.SENTINEL, true);
    assert.equal(geparsed.uitslag, true, `de gezondheidsstap gaf ${geparsed.uitslag}`);
    assert.equal(geparsed.bewijs.health, 200);
    assert.ok(geparsed.bewijs.intern_zonder_sleutel < 200 || geparsed.bewijs.intern_zonder_sleutel >= 300,
      'de interne route antwoordde 2xx ZONDER sleutel');
    /* EN DE OPGEVANGEN UITVOER IS NIET WEGGEGOOID. Dempen zonder bewaren zou
       een waarschuwing van een net bevraagde opstelling onzichtbaar maken. */
    assert.ok(Array.isArray(geparsed.bewijs.uitvoer_van_de_opstelling),
      'de uitvoer van de opstelling staat niet in het bewijs; dan is zij gedempt in plaats van opgevangen');
  });
});

/* ============================================================================
   DE NEGATIEVE HAAK — DE PROCEDURE DRUKT GEEN SLEUTELWAARDE AF
   ----------------------------------------------------------------------------
   Een activeringsprocedure die een sleutel in een logboek zet, is zelf een
   lek. Dat is op deze machine eerder gebeurd — dertien logbestanden over
   twaalf ontwikkelsessies, waarvan er één bij een op dat moment DRAAIENDE
   server hoorde — en daarom is dit een EIS en geen nettigheid.

   ER WORDT EEN DIENST GEKOZEN ZONDER LEESPROEF. `ep_online` draagt
   `proef: null`, dus gaat er van deze toets geen enkel verzoek naar buiten.
   ========================================================================== */
describe('§24 · de procedure drukt geen sleutelwaarde af', () => {
  test('een gezette sleutel komt als "aanwezig" terug en nooit als waarde', () => {
    const waarde = 'ZkWAARDE-die-nergens-mag-staan-7f3a9c21';
    const r = spawnSync(process.execPath, [join(WORTEL, 'scripts', 'activeer.mjs'), '--dienst', 'ep_online'], {
      cwd: WORTEL,
      encoding: 'utf8',
      timeout: 120000,
      env: { ...process.env, RAPPORT_EP_ONLINE_SLEUTEL: waarde },
    });
    assert.notEqual(r.status, null, 'de procedure is afgebroken; dan meet deze toets niets');
    const uitvoer = `${r.stdout || ''}${r.stderr || ''}`;
    assert.ok(uitvoer.includes('RAPPORT_EP_ONLINE_SLEUTEL'),
      `de uitvoer noemt de variabele niet; dan meet deze toets niets. Uitvoer: ${uitvoer.slice(0, 400)}`);
    assert.ok(uitvoer.includes('aanwezig'), 'de uitvoer meldt de gezette sleutel niet als aanwezig');
    assert.ok(!uitvoer.includes(waarde), 'de procedure heeft de WAARDE van een sleutel afgedrukt');
    /* OOK NIET IN STUKKEN. Een deel van een geheim is nog steeds een deel van
       een geheim. */
    for (const stuk of [waarde.slice(0, 12), waarde.slice(-12)]) {
      assert.ok(!uitvoer.includes(stuk), `een deel van de sleutelwaarde staat in de uitvoer: ${stuk}`);
    }
  });
});
