/* ============================================================================
   TOETSEN OP HET BEWAARBELEID (QA-02)
   ----------------------------------------------------------------------------
   node --test "scripts/qa/privacy/test/*.test.mjs"

   Deze toetsen meten de NEGATIEVE gevallen, want daar gaat een
   privacyvoorziening stuk:

     · een verwijdering die de rapportage van een ANDER meeneemt;
     · een verwijdering die zegt dat zij klaar is terwijl er iets achterbleef;
     · een restcontrole die niets vindt omdat zij niets kan vinden;
     · een id uit een verzoek dat een pad wordt;
     · een opruimer die iets verwijdert wat nog niet verlopen is;
     · een opruimer die een map aanraakt die niet van deze engine is.

   GEEN NETWERK en GEEN BROWSER. De opslag is een eigen wegwerpmap per toets.
   ========================================================================== */
import { test, describe, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync, rmSync, readdirSync, statSync,
} from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

/* De wortel van de werkboom, uit de plek van DIT bestand en niet uit cwd —
   `node --test` draait met een andere cwd dan de map van de toets. */
const WORTEL_REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');

/** Elk .js/.mjs-bestand onder een map, zonder node_modules en zonder uitvoer. */
function alleBronnen(map, diep = 0) {
  if (diep > 8 || !existsSync(map)) return [];
  const uit = [];
  for (const naam of readdirSync(map)) {
    if (naam === 'node_modules' || naam.startsWith('.')) continue;
    const pad = join(map, naam);
    const st = statSync(pad);
    if (st.isDirectory()) uit.push(...alleBronnen(pad, diep + 1));
    else if (/\.(mjs|js)$/.test(naam)) uit.push(pad);
  }
  return uit;
}

/* De opslagwortel MOET voor de import vaststaan: `opslag.js` legt hem bij
   import vast in een const, en `bewaarbeleid.mjs` importeert `opslag.js`. */
const WORTEL = mkdtempSync(join(tmpdir(), 'vibe-qa02-toets-'));
process.env.RAPPORT_OPSLAG = WORTEL;

const bewaar = await import('../bewaarbeleid.mjs');
const opslag = await import('../../../../api/rapport/opslag.js');
const { maakVerwijzing, toetsVerwijzing, REDEN } = await import('../../../rapport/uitgifte.mjs');

after(() => { try { rmSync(WORTEL, { recursive: true, force: true }); } catch { /* laat staan */ } });

/** Een rapportage neerzetten zoals de keten dat doet, met de echte opslaglaag. */
function zetNeer(wortel, { nu = Date.now(), aanvraag = {}, extra = {}, metArtefacten = true } = {}) {
  const id = opslag.nieuwId();
  const map = join(wortel, id);
  mkdirSync(map, { recursive: true });
  const meta = {
    rapport_id: id,
    status: 'GEREED',
    aangemaakt: new Date(nu).toISOString(),
    vervalt: new Date(nu + opslag.BEWAARTERMIJN_MS).toISOString(),
    aanvraag,
    modules: [],
    dataversie: `dv1-${createHash('sha256').update(id).digest('hex').slice(0, 16)}`,
    generatiedatum: '2026-11-30',
    ...extra,
  };
  writeFileSync(join(map, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`);
  if (metArtefacten) {
    writeFileSync(join(map, 'rapport.html'), `<html>rapport ${id}</html>`);
    writeFileSync(join(map, 'rapport.json'), JSON.stringify({ dataversie: meta.dataversie }));
    writeFileSync(join(map, 'momentopname.json'), JSON.stringify({ feiten: { _aanvraag: aanvraag } }));
  }
  return { id, meta, map };
}

/* ===================================================================== 1 */
describe('de twee termijnen', () => {
  test('de standaardtermijn is zeven dagen en hoort bij de link', () => {
    const t = bewaar.termijnen({ omgeving: {} });
    assert.equal(t.data.dagen, 7);
    assert.equal(t.link.dagen, 7);
    assert.equal(t.data.instelbaar, 'RAPPORT_BEWAARTERMIJN_MS');
    /* HIER STOND `assert.equal(t.link.instelbaar, null)` MET DE TOELICHTING
       "DE ASYMMETRIE IS DE BEVINDING". Die toets legde het defect vast als
       gemeten gedrag, en hij hoorde dus om te draaien toen besluit V11.2 de
       koppeling legde — anders had hij de reparatie tegengehouden. Nu is de
       EIS: beide termijnen hebben dezelfde instelbare bron. */
    assert.equal(t.link.instelbaar, 'RAPPORT_BEWAARTERMIJN_MS');
  });

  /* DE KOPPELING, GEMETEN ALS KOPPELING EN NIET ALS WAARDE. Zonder instelling
     geeft de link de standaard; MET een instelling schuift hij mee. Een toets
     die alleen 7 dagen vastpint, zou ook groen zijn op een link die de
     instelling negeert. */
  test('verzet je de bewaartermijn, dan verzet de link mee', () => {
    const drie = bewaar.termijnen({ omgeving: { RAPPORT_BEWAARTERMIJN_MS: String(3 * 24 * 3600 * 1000) } });
    assert.equal(drie.data.dagen, 3);
    assert.equal(drie.link.dagen, 3, 'de verwijzing mag niet langer geldig blijven dan de data bestaat');

    const uur = bewaar.termijnen({ omgeving: { RAPPORT_BEWAARTERMIJN_MS: String(3600_000) } });
    assert.equal(uur.link.seconden, 3600);

    /* En een onleesbare waarde verkort NIETS: een configuratiefout die elke
       link direct laat verlopen, is erger dan geen koppeling. */
    for (const slecht of ['abc', '0', '-5']) {
      const t = bewaar.termijnen({ omgeving: { RAPPORT_BEWAARTERMIJN_MS: slecht } });
      assert.equal(t.link.dagen, 7, `'${slecht}' hoort op zeven dagen terug te vallen`);
    }
  });

  /* DEZE TOETS STOND ER EERDER MET TWEE `includes`, EN DAT WAS DE FOUT. Met
     `includes('BT1')` en `includes('BT3')` was de toets groen terwijl er drie
     bevindingen uit kwamen, en de onvolledige opsomming 'bij 1 uur BT1 en BT3'
     kwam rechtstreeks uit deze toets in het verslag terecht. Een opsomming
     houd je alleen vast met een VOLLEDIGE vergelijking: wie BT2 er later uit
     haalt of een BT4 toevoegt, krijgt hier een rode toets en niet een stille
     groene. */
  test('bij één uur blijft alleen BT3 over, en dat zijn de statische teksten', () => {
    const u = bewaar.toetsTermijnen({ omgeving: { RAPPORT_BEWAARTERMIJN_MS: String(3600_000) } });
    /* DEZE TOETS EISTE ['BT1','BT2','BT3'] en dat was de stand VOOR besluit
       V11.2. Hij hoorde om te draaien toen de koppeling landde: BT1 (de
       termijnen lopen uiteen) en BT2 (de asymmetrie) kunnen niet meer
       voorkomen, want de link leest nu dezelfde variabele. De volledige
       vergelijking blijft — wie de koppeling weghaalt, krijgt hier rood. */
    const codes = u.bevindingen.map((b) => b.code);
    assert.deepEqual(codes, ['BT3'],
      'BT1 en BT2 horen weg te zijn door de koppeling; BT3 blijft, want '
      + 'aanvraag/index.html en de mailadapter kunnen geen termijn afleiden');
    assert.equal(u.ok, false, 'met een statische tekst die zeven dagen noemt is dit niet in orde');
    /* Elke bevinding moet ook zeggen WAAROM; een code zonder reden is geen
       bevinding maar een label. */
    for (const b of u.bevindingen) {
      assert.ok(b.waarom && b.waarom.length > 20, `${b.code} hoort een reden te dragen`);
    }
  });

  test('een onleesbare waarde valt terug op zeven dagen en zet de termijn NIET uit', () => {
    for (const slecht of ['', 'veel', 'nee', undefined]) {
      const t = bewaar.termijnen({ omgeving: slecht === undefined ? {} : { RAPPORT_BEWAARTERMIJN_MS: slecht } });
      assert.equal(t.data.dagen, 7, `'${slecht}' hoort op de standaard terug te vallen`);
    }
  });

  test('op de standaardwaarden is er geen bevinding meer', () => {
    /* HIER STOND ['BT2'] — "alleen de asymmetrie blijft over". Besluit V11.2
       nam die asymmetrie weg, dus hoort deze toets de LEGE verzameling te
       eisen. Een toets die BT2 blijft verwachten, zou de reparatie als
       regressie melden. */
    const u = bewaar.toetsTermijnen({ omgeving: {} });
    assert.deepEqual(u.bevindingen.map((b) => b.code), []);
    assert.equal(u.ok, true);
  });
});

/* ===================================================================== 2 */
describe('inventariseren — lezen wat er ligt, niet wat de code belooft', () => {
  let eigen;
  beforeEach(() => { eigen = mkdtempSync(join(tmpdir(), 'vibe-qa02-inv-')); });

  test('telt de rapportages, de bestanden en de bytes', () => {
    zetNeer(eigen, { aanvraag: { vastgoedtype: 'kantoorpand', plaats: 'Arnhem' } });
    zetNeer(eigen, { aanvraag: { vastgoedtype: 'logistiek', plaats: 'Arnhem' } });
    const inv = bewaar.inventariseer({ wortel: eigen });
    assert.equal(inv.rapportages.length, 2);
    assert.ok(inv.totaalBytes > 0);
    for (const r of inv.rapportages) {
      assert.ok(r.bestanden.some((b) => b.naam === 'meta.json'));
      assert.equal(r.leesbaar, true);
    }
  });

  test('een map zonder geldig id wordt NIET als rapportage geteld', () => {
    mkdirSync(join(eigen, 'niet van ons'), { recursive: true });
    writeFileSync(join(eigen, 'niet van ons', 'meta.json'), '{}');
    const inv = bewaar.inventariseer({ wortel: eigen });
    assert.equal(inv.rapportages.length, 0);
    assert.deepEqual(inv.onbekend, ['niet van ons']);
  });

  test('een losbestand naast de rapportages wordt apart gemeld', () => {
    zetNeer(eigen);
    writeFileSync(join(eigen, 'integratiestaat.json'), '{}');
    writeFileSync(join(eigen, 'iets-nieuws.json'), '{}');
    const inv = bewaar.inventariseer({ wortel: eigen });
    const namen = inv.los.map((l) => `${l.naam}:${l.bekend}`).sort();
    assert.deepEqual(namen, ['iets-nieuws.json:false', 'integratiestaat.json:true']);
  });

  test('een niet-bestaande map geeft een leeg antwoord en geen fout', () => {
    const inv = bewaar.inventariseer({ wortel: join(eigen, 'bestaat-niet') });
    assert.equal(inv.bestaat, false);
    assert.equal(inv.rapportages.length, 0);
  });

  test('leesMeta weigert elk id dat een pad zou kunnen worden', () => {
    for (const stuk of ['../../etc/passwd', '..', '.', 'a/b', 'a\\b', '', null, 'kort']) {
      assert.equal(bewaar.leesMeta(eigen, stuk), null, `'${String(stuk)}' hoort geweigerd te worden`);
    }
  });
});

/* ===================================================================== 3 */
describe('het verval van de data tegenover het verval van de link', () => {
  let eigen;
  beforeEach(() => { eigen = mkdtempSync(join(tmpdir(), 'vibe-qa02-verval-')); });

  test('een rapportage van acht dagen oud is verlopen en staat er nog', () => {
    const achtDagen = Date.now() - 8 * 86_400_000;
    zetNeer(eigen, { nu: achtDagen });
    const va = bewaar.vervalanalyse({ wortel: eigen });
    assert.equal(va.rijen.length, 1);
    assert.equal(va.rijen[0].dataVerlopen, true);
    assert.equal(va.rijen[0].linkVerlopen, true);
    assert.equal(va.verlopenMaarAanwezig, 1, 'verlopen data staat er nog tot een opruimer draait');
    assert.ok(va.bytesVerlopen > 0);
  });

  test('de opruimer verwijdert wat verlopen is en laat de rest staan', () => {
    /* Hier wordt de ECHTE opruimer uit opslag.js gedraaid, op de wortel die
       bij import is vastgelegd. */
    const oud = zetNeer(WORTEL, { nu: Date.now() - 8 * 86_400_000 });
    const nieuw = zetNeer(WORTEL, { nu: Date.now() });
    const uit = opslag.ruimVerlopenOp();
    assert.ok(uit.verwijderd >= 1);
    assert.equal(existsSync(oud.map), false, 'de verlopen rapportage staat er nog');
    assert.equal(existsSync(nieuw.map), true, 'een geldige rapportage is verwijderd — dat mag niet');
  });

  test('de opruimer laat een map die hij niet herkent met rust', () => {
    const vreemd = join(WORTEL, 'map-van-iets-anders');
    mkdirSync(vreemd, { recursive: true });
    writeFileSync(join(vreemd, 'belangrijk.txt'), 'niet van de engine');
    opslag.ruimVerlopenOp();
    assert.equal(existsSync(join(vreemd, 'belangrijk.txt')), true);
  });

  test('een geldige handtekening werkt NIET meer zodra de data weg is', () => {
    /* Dit is het verschil tussen de twee termijnen, in één toets. De
       handtekening is nog geldig — de uitgiftelaag weet niets van de opslag —
       maar er is niets meer om uit te geven. De ROUTE moet dat afvangen, en
       dat doet hij met `opslag.lees()`; zie keten-privacy.test.mjs. */
    process.env.RAPPORT_UITGIFTE_SLEUTEL = 'z'.repeat(48);
    const r = zetNeer(WORTEL);
    const v = maakVerwijzing(r.id);
    const t = Number(new URL(`http://x${v.pad}`).searchParams.get('t'));
    const s = new URL(`http://x${v.pad}`).searchParams.get('s');
    assert.equal(toetsVerwijzing({ rapportId: r.id, t, s }).reden, REDEN.GELDIG);
    bewaar.verwijderRapportage(WORTEL, r.id);
    assert.equal(toetsVerwijzing({ rapportId: r.id, t, s }).reden, REDEN.GELDIG,
      'de handtekening blijft geldig; alleen de opslag weet dat er niets meer is');
    assert.equal(opslag.lees(r.id), null);
  });
});

/* ===================================================================== 4 */
describe('de restcontrole moet KUNNEN falen', () => {
  let eigen;
  beforeEach(() => { eigen = mkdtempSync(join(tmpdir(), 'vibe-qa02-rest-')); });

  test('vindt een geplante naam in een gewoon bestand', () => {
    const r = zetNeer(eigen);
    writeFileSync(join(r.map, 'rapport.html'), '<p>Beste Pietje Synthetisch</p>');
    const u = bewaar.controleerRestanten({ paden: [eigen], naalden: ['Pietje Synthetisch'] });
    assert.equal(u.schoon, false);
    assert.equal(u.treffers.length, 1);
    assert.match(u.treffers[0].waar, /rapport\.html$/);
  });

  test('vindt een naam ook in binaire bytes', () => {
    const r = zetNeer(eigen);
    writeFileSync(join(r.map, 'rapport.pdf'), Buffer.concat([
      Buffer.from('%PDF-1.7\n'), Buffer.from([0, 1, 2, 255, 254]),
      Buffer.from('Pietje Synthetisch'), Buffer.from([0, 0]),
    ]));
    const u = bewaar.controleerRestanten({ paden: [eigen], naalden: ['pietje synthetisch'] });
    assert.equal(u.schoon, false, 'een naam in een PDF is net zo goed een naam');
  });

  test('vindt een naam in een structuur in het geheugen', () => {
    const u = bewaar.controleerRestanten({
      paden: [],
      naalden: ['iemand@synthetisch.invalid'],
      inGeheugen: [{ naam: 'mail.verzonden', waarde: [{ aan: 'iemand@synthetisch.invalid' }] }],
    });
    assert.equal(u.schoon, false);
    assert.equal(u.treffers[0].soort, 'geheugen');
    assert.equal(u.treffers[0].waar, 'mail.verzonden');
  });

  test('een term van één herhaald teken wordt NIET gezocht en WEL gemeld', () => {
    /* GEMETEN: '0000000000' werd gevonden in rapport.pdf, op de vrije
       xref-regel `0000000000 65535 f` die elke PDF heeft. Een controle die
       daarop alarm slaat, wordt niet meer gelezen. */
    const r = zetNeer(eigen);
    writeFileSync(join(r.map, 'rapport.pdf'), 'xref\n0000000000 65535 f \n');
    const u = bewaar.controleerRestanten({ paden: [eigen], naalden: ['0000000000', 'aaaa'] });
    assert.equal(u.schoon, true);
    assert.deepEqual(u.ontaard, ['0000000000', 'aaaa']);
    assert.equal(u.gezocht.length, 0);
  });

  test('een term van minder dan vier tekens wordt niet gezocht', () => {
    const u = bewaar.controleerRestanten({ paden: [eigen], naalden: ['ab', 'abc'] });
    assert.deepEqual(u.teKort, ['ab', 'abc']);
    assert.equal(u.overgeslagen, 2);
  });

  test('schoon is schoon: geen treffer op een lege map', () => {
    const u = bewaar.controleerRestanten({ paden: [eigen], naalden: ['Pietje Synthetisch'] });
    assert.equal(u.schoon, true);
    assert.equal(u.treffers.length, 0);
  });
});

/* ===================================================================== 5 */
describe('de sleutel van een aanvrager', () => {
  test('zonder peper is er geen sleutel, en dat is een weigering met een reden', () => {
    const u = bewaar.aanvragerSleutel('iemand@synthetisch.invalid', { omgeving: {} });
    assert.equal(u.ok, false);
    assert.match(u.waarom, /RAPPORT_PERSOONSSLEUTEL/);
  });

  test('een te korte peper telt als GEEN peper', () => {
    const u = bewaar.aanvragerSleutel('iemand@synthetisch.invalid', { omgeving: { RAPPORT_PERSOONSSLEUTEL: 'kort' } });
    assert.equal(u.ok, false);
  });

  test('met peper is de sleutel stabiel, hoofdletterongevoelig en per persoon anders', () => {
    const omgeving = { RAPPORT_PERSOONSSLEUTEL: 'p'.repeat(40) };
    const a = bewaar.aanvragerSleutel('Iemand@Synthetisch.Invalid', { omgeving });
    const b = bewaar.aanvragerSleutel('iemand@synthetisch.invalid', { omgeving });
    const c = bewaar.aanvragerSleutel('iemandanders@synthetisch.invalid', { omgeving });
    assert.equal(a.ok, true);
    assert.equal(a.sleutel, b.sleutel);
    assert.notEqual(a.sleutel, c.sleutel);
  });

  test('de peper doet werkelijk mee — anders is het geen pseudonym maar een vingerafdruk', () => {
    const een = bewaar.aanvragerSleutel('iemand@synthetisch.invalid', { omgeving: { RAPPORT_PERSOONSSLEUTEL: 'p'.repeat(40) } });
    const twee = bewaar.aanvragerSleutel('iemand@synthetisch.invalid', { omgeving: { RAPPORT_PERSOONSSLEUTEL: 'q'.repeat(40) } });
    assert.notEqual(een.sleutel, twee.sleutel);
    const kaal = createHash('sha256').update('iemand@synthetisch.invalid').digest('base64url').slice(0, 32);
    assert.ok(!een.sleutel.includes(kaal), 'de sleutel mag niet uit een kale hash bestaan');
  });

  test('sleutelsGelijk weigert alles wat geen tekst is', () => {
    assert.equal(bewaar.sleutelsGelijk('a', 'a'), true);
    assert.equal(bewaar.sleutelsGelijk('a', 'b'), false);
    assert.equal(bewaar.sleutelsGelijk('a', 'aa'), false);
    assert.equal(bewaar.sleutelsGelijk(null, null), false);
    assert.equal(bewaar.sleutelsGelijk(undefined, 'a'), false);
  });
});

/* ===================================================================== 6 */
describe('vindbaarheid op aanvrager — de naad, gemeten', () => {
  let eigen;
  before(() => { eigen = mkdtempSync(join(tmpdir(), 'vibe-qa02-vind-')); });

  test('VANDAAG draagt geen enkele rapportage een aanvragersleutel', () => {
    zetNeer(eigen, { aanvraag: { vastgoedtype: 'kantoorpand' } });
    zetNeer(eigen, { aanvraag: { vastgoedtype: 'logistiek' } });
    const v = bewaar.vindVoorSleutel({ wortel: eigen, sleutel: 'as1-wat-dan-ook' });
    assert.equal(v.treffers.length, 0);
    assert.equal(v.zonderSleutel, 2);
    assert.equal(v.vindbaar, false, 'zolang dit false is, is verwijderen op e-mailadres niet uitvoerbaar');
  });

  test('zodra de naad is gelegd, vindt hij hem — met het nieuwe veld én het oude', () => {
    const s = 'as1-eenvoudige-sleutel-voor-de-toets';
    const a = zetNeer(eigen, { extra: { aanvrager_sleutel: s } });
    const b = zetNeer(eigen, { extra: { sleutel: s } });
    const v = bewaar.vindVoorSleutel({ wortel: eigen, sleutel: s });
    assert.deepEqual(v.treffers.sort(), [a.id, b.id].sort());
    assert.equal(v.vindbaar, true);
  });

  test('een andere sleutel levert NIETS op — geen enkele rapportage van een ander', () => {
    const v = bewaar.vindVoorSleutel({ wortel: eigen, sleutel: 'as1-een-heel-andere-sleutel-nummer' });
    assert.equal(v.treffers.length, 0);
  });
});

/* ===================================================================== 7 */
describe('verwijderen op verzoek', () => {
  let eigen;
  beforeEach(() => { eigen = mkdtempSync(join(tmpdir(), 'vibe-qa02-wis-')); });

  test('verwijdert alleen de opgegeven rapportages en laat die van een ander staan', () => {
    const mij = zetNeer(eigen, { aanvraag: { vastgoedtype: 'kantoorpand', plaats: 'Arnhem' } });
    const ander = zetNeer(eigen, { aanvraag: { vastgoedtype: 'logistiek', plaats: 'Arnhem' } });
    const u = bewaar.verwijderAanvrager({ wortel: eigen, rapportIds: [mij.id] });
    assert.equal(existsSync(mij.map), false);
    assert.equal(existsSync(ander.map), true, 'de rapportage van een ander is verwijderd');
    assert.equal(u.uitkomst, 'VOLLEDIG');
    assert.deepEqual(u.doelen, [mij.id]);
  });

  test('een id met de verkeerde vorm raakt het bestandssysteem niet', () => {
    const buiten = join(eigen, 'niet-aanraken.txt');
    writeFileSync(buiten, 'dit bestand mag blijven');
    const u = bewaar.verwijderAanvrager({
      wortel: eigen,
      rapportIds: ['../../../etc/passwd', '..', 'a/b', '', 'kort'],
    });
    assert.deepEqual(u.doelen, []);
    assert.equal(existsSync(buiten), true);
    assert.equal(readFileSync(buiten, 'utf8'), 'dit bestand mag blijven');
  });

  test('wist de testadapters, de wachtrij en de uitzonderingen van ÉÉN aanvrager', () => {
    const mij = zetNeer(eigen);
    const ander = zetNeer(eigen);
    const mail = { verzonden: [
      { aan: 'ik@synthetisch.invalid', html: 'Beste Ik' },
      { aan: 'ander@synthetisch.invalid', html: 'Beste Ander' },
    ] };
    const crm = {
      geregistreerd: [
        { lead: { rapport_id: mij.id, velden: { email: { waarde: 'ik@synthetisch.invalid' } } } },
        { lead: { rapport_id: ander.id, velden: { email: { waarde: 'ander@synthetisch.invalid' } } } },
      ],
      status: () => null,
    };
    const wachtrij = {
      rij: [{ rapport_id: mij.id, contact: { email: 'ik@synthetisch.invalid' } }],
      uitzonderingen: [
        { taak: { rapport_id: mij.id, contact: { email: 'ik@synthetisch.invalid', naam: 'Ik Synthetisch' } } },
        { taak: { rapport_id: ander.id, contact: { email: 'ander@synthetisch.invalid' } } },
      ],
    };
    const u = bewaar.verwijderAanvrager({
      wortel: eigen, rapportIds: [mij.id], email: 'ik@synthetisch.invalid',
      naam: 'Ik Synthetisch', adapters: { mail, crm }, wachtrij,
    });
    assert.equal(mail.verzonden.length, 1);
    assert.equal(mail.verzonden[0].aan, 'ander@synthetisch.invalid');
    assert.equal(crm.geregistreerd.length, 1);
    assert.equal(wachtrij.rij.length, 0);
    assert.equal(wachtrij.uitzonderingen.length, 1);
    assert.equal(u.uitkomst, 'VOLLEDIG');
    assert.equal(u.controle.schoon, true);
  });

  test('de uitkomst is ONVOLLEDIG zodra er iets achterblijft', () => {
    const mij = zetNeer(eigen);
    /* Een afgeleid bestand BUITEN de rapportagemap, met het e-mailadres erin.
       Dit is precies wat de cli-momentopnamen doen. */
    const afgeleid = join(eigen, 'afgeleid-overzicht.json');
    writeFileSync(afgeleid, JSON.stringify({ aanvragers: ['ik@synthetisch.invalid'] }));
    const u = bewaar.verwijderAanvrager({
      wortel: eigen, rapportIds: [mij.id], email: 'ik@synthetisch.invalid',
    });
    assert.equal(u.uitkomst, 'ONVOLLEDIG', 'een restant mag nooit als VOLLEDIG gelden');
    assert.equal(u.controle.schoon, false);
    assert.match(u.controle.treffers[0].waar, /afgeleid-overzicht\.json$/);
  });

  test('ruimt een momentopname buiten de opslag op, maar alleen in de opgegeven map', () => {
    const mij = zetNeer(eigen);
    const buitenMap = mkdtempSync(join(tmpdir(), 'vibe-qa02-moment-'));
    const raakt = join(buitenMap, 'dv1-aaa.json');
    const raaktNiet = join(buitenMap, 'dv1-bbb.json');
    writeFileSync(raakt, JSON.stringify({ aanvraag: { email: 'ik@synthetisch.invalid' } }));
    writeFileSync(raaktNiet, JSON.stringify({ aanvraag: { plaats: 'Arnhem' } }));
    const onaangeroerd = mkdtempSync(join(tmpdir(), 'vibe-qa02-elders-'));
    const elders = join(onaangeroerd, 'dv1-ccc.json');
    writeFileSync(elders, JSON.stringify({ aanvraag: { email: 'ik@synthetisch.invalid' } }));

    const u = bewaar.verwijderAanvrager({
      wortel: eigen, rapportIds: [mij.id], email: 'ik@synthetisch.invalid',
      extraPaden: [buitenMap],
    });
    assert.equal(existsSync(raakt), false);
    assert.equal(existsSync(raaktNiet), true, 'een momentopname van iemand anders is verwijderd');
    assert.equal(existsSync(elders), true, 'een map die niet is meegegeven, mag niet worden aangeraakt');
    assert.equal(u.uitkomst, 'VOLLEDIG');
  });

  test('meldt wat van buiten NIET te wissen is, in plaats van het te verzwijgen', () => {
    const mij = zetNeer(eigen);
    const crm = { geregistreerd: [], status: (id) => (id === mij.id ? 'RAPPORTAGE_AANGEVRAAGD' : null) };
    const u = bewaar.verwijderAanvrager({ wortel: eigen, rapportIds: [mij.id], adapters: { crm } });
    assert.equal(u.uitkomst, 'ONVOLLEDIG');
    assert.equal(u.resterend.length, 1);
    assert.match(u.resterend[0].waar, /crm\.js/);
    assert.ok(u.onbereikbaar.length >= 5, 'de lijst met onbereikbare plekken hoort mee te komen');
  });

  test('een verwijdering zonder doelen verwijdert niets en liegt daar niet over', () => {
    const ander = zetNeer(eigen);
    const u = bewaar.verwijderAanvrager({ wortel: eigen, rapportIds: [] });
    assert.deepEqual(u.doelen, []);
    assert.equal(existsSync(ander.map), true);
    assert.equal(u.uitkomst, 'VOLLEDIG');
  });
});

/* ===================================================================== 8 */
describe('scheiding van persoon en rapportage', () => {
  let eigen;
  beforeEach(() => { eigen = mkdtempSync(join(tmpdir(), 'vibe-qa02-scheid-')); });

  test('schoonAanvraag haalt elk contactveld eruit — ook een veld dat wij nog niet kennen', () => {
    const schoon = opslag.schoonAanvraag({
      vastgoedtype: 'kantoorpand', plaats: 'Arnhem',
      naam: 'Ik Synthetisch', email: 'ik@synthetisch.invalid',
      telefoon: 'synthetisch-geen-nummer', organisatie: 'Synthetisch BV',
      ip: '203.0.113.9', nieuw_veld_van_morgen: 'iets',
    });
    for (const v of ['naam', 'email', 'telefoon', 'organisatie', 'ip', 'nieuw_veld_van_morgen']) {
      assert.equal(schoon[v], undefined);
    }
    assert.equal(schoon.vastgoedtype, 'kantoorpand');
  });

  test('een schone opslag heet gescheiden', () => {
    zetNeer(eigen, { aanvraag: { vastgoedtype: 'kantoorpand', plaats: 'Arnhem' } });
    const sa = bewaar.scheidingsanalyse({
      wortel: eigen,
      contact: { naam: 'Ik Synthetisch', email: 'ik@synthetisch.invalid' },
    });
    assert.equal(sa.gescheiden, true);
    assert.ok(sa.draagtWel.includes('vastgoedtype'));
  });

  test('een geplant contactveld in de meta laat de analyse falen', () => {
    /* De controle moet KUNNEN falen, anders meet zij niets. */
    zetNeer(eigen, { aanvraag: { vastgoedtype: 'kantoorpand', email: 'ik@synthetisch.invalid' } });
    const sa = bewaar.scheidingsanalyse({
      wortel: eigen, contact: { email: 'ik@synthetisch.invalid' },
    });
    assert.equal(sa.gescheiden, false);
    assert.deepEqual(sa.structuur[0].velden, ['email']);
    assert.equal(sa.bytes.schoon, false, 'de waarde staat ook in de bytes van meta.json');
  });

  test('de rapportage bestaat zonder de persoon: de meta is compleet zonder contact', () => {
    const r = zetNeer(eigen, { aanvraag: { vastgoedtype: 'kantoorpand', plaats: 'Arnhem' } });
    const meta = bewaar.leesMeta(eigen, r.id);
    assert.ok(meta.dataversie, 'zonder dataversie is een rapportage niet herbouwbaar');
    assert.ok(meta.vervalt, 'zonder vervaltijd is er geen bewaartermijn');
    assert.equal(Object.keys(meta.aanvraag).some((k) => bewaar.CONTACTVELDEN.includes(k)), false);
  });
});

/* ===================================================================== 9 */
describe('de artefactenlijst veroudert niet stil', () => {
  test('een onbekend bestand in een rapportagemap wordt gemeld', () => {
    const eigen = mkdtempSync(join(tmpdir(), 'vibe-qa02-namen-'));
    const r = zetNeer(eigen);
    writeFileSync(join(r.map, 'iets-nieuws.bin'), 'x');
    const u = bewaar.toetsBestandsnamen({ wortel: eigen });
    assert.equal(u.ok, false);
    assert.deepEqual(u.onbekend, ['iets-nieuws.bin']);
  });

  test('de bekende vijf artefacten geven geen melding', () => {
    const eigen = mkdtempSync(join(tmpdir(), 'vibe-qa02-namen2-'));
    const r = zetNeer(eigen);
    writeFileSync(join(r.map, 'rapport.pdf'), '%PDF-1.7');
    const u = bewaar.toetsBestandsnamen({ wortel: eigen });
    assert.equal(u.ok, true, `onbekend: ${u.onbekend.join(', ')}`);
    assert.equal(r.meta.status, 'GEREED');
  });
});

/* ==================================================================== 10 */
describe('een sleutel hoort niet in de uitvoer van een proces', () => {
  /* WAAROM DEZE GROEP BESTAAT. Bij de doorzetproef van ronde 1 belandde de
     wegwerp-beheersleutel van de ontwikkelserver in een logbestand: de server
     drukt hem bij het opstarten af, en wie stdout naar een bestand leidt,
     schrijft hem naar schijf. Die sleutel is dood en het bestand stond nooit
     in de repo, maar de afdrukregel staat er nog — dus gebeurt het bij de
     volgende run opnieuw. Deze toetsen meten de regel in plaats van hem te
     onthouden. */

  test('een regel die de WAARDE van een sleutel afdrukt, is een bevinding', () => {
    const r = bewaar.keurAfdrukregel('console.log(`  sleutel ${process.env.RAPPORT_BEHEER_SLEUTEL}`);');
    assert.equal(r.length, 1);
    assert.equal(r[0].variabele, 'RAPPORT_BEHEER_SLEUTEL');
    assert.equal(r[0].waarde, true);
  });

  test('een regel die alleen de AANWEZIGHEID afdrukt, is géén bevinding', () => {
    /* Dit is het gedrag van api/server.js. Zou de controle hier ook roepen,
       dan went de lezer aan de melding en ziet hij de echte niet meer. */
    const r = bewaar.keurAfdrukregel(
      'console.log(`listening (key=${RESEND_API_KEY ? "present" : "MISSING"})`);',
    );
    assert.equal(r.length, 1);
    assert.equal(r[0].waarde, false);
  });

  test('een regel zonder console telt niet, ook niet met een sleutel erin', () => {
    assert.deepEqual(bewaar.keurAfdrukregel('const s = process.env.RAPPORT_BEHEER_SLEUTEL;'), []);
  });

  test('de korte naam meldt zich niet binnen de lange', () => {
    /* BEHEER_SLEUTEL staat letterlijk in RAPPORT_BEHEER_SLEUTEL; zonder
       naamgrens stond dezelfde regel er twee keer in. */
    const r = bewaar.keurAfdrukregel('console.log(`${process.env.RAPPORT_BEHEER_SLEUTEL}`);');
    assert.equal(r.length, 1);
  });

  test('de controle leest de echte boom, en de treffer in dev-server.mjs was VALS', () => {
    const u = bewaar.toetsSleutelAfdruk({ wortel: WORTEL_REPO });
    assert.deepEqual(u.ontbrekend, [], 'de te keuren bestanden moeten bestaan');
    /* ========================================================================
       HIER STOND `assert.equal(u.treffers.length, 1)` MET DE AANTEKENING:
       *"GEMETEN op 916a570 en a40fee0: precies één treffer, in dev-server.mjs.
       Gaat die regel om, dan valt deze toets om en hoort hij aangepast te
       worden — dat is de bedoeling, want dan is de bevinding verholpen."*

       DE BEVINDING IS VERHOLPEN, en niet doordat die regel omging: zij WAS
       nooit een afdrukregel. Gemeten op 5 december 2026: regel 225 van
       scripts/dev-server.mjs staat in het blokcommentaar dat de oude fout
       beschrijft, en de afdrukregel zelf drukt daar al de AANWEZIGHEID af. De
       poort las dus zijn eigen toelichting — en die valse bevinding werd hier
       als de verwachte uitkomst vastgelegd.

       `toetsSleutelAfdruk()` slaat commentaar nu over met behoud van het
       regelnummer. Deze haak meet de twee helften die daarna overblijven:
       de poort staat GROEN, en zij heeft toch iets GEKEURD. De eigenschappen
       zelf staan in scripts/qa/privacy/test/sleutelafdruk-leest-code.test.mjs,
       op bronnen die die toets zelf aanlevert — zodat geen enkele haak meer
       aan een regelnummer in een echt bestand hangt.
       ====================================================================== */
    assert.equal(u.ok, true,
      `de sleutelafdrukpoort staat rood: ${JSON.stringify(u.treffers.map((t) => `${t.bestand}:${t.regel}`))}`);
    assert.equal(u.treffers.length, 0);
    assert.ok(u.gekeurd.length > 0,
      'er is geen enkele regel gekeurd; dan is deze poort groen op een leeg resultaat');
    assert.ok(u.commentaarregels > 0,
      'er zijn nul commentaarregels overgeslagen; dan leest de poort nog steeds zijn eigen tekst');
  });

  test('een bestand zonder afdrukregel geeft ok', () => {
    const eigen = mkdtempSync(join(tmpdir(), 'vibe-qa02-sleutel-'));
    writeFileSync(join(eigen, 'schoon.mjs'), 'console.log(`klaar ${aantal}`);\n');
    const u = bewaar.toetsSleutelAfdruk({ wortel: eigen, bestanden: ['schoon.mjs'] });
    assert.equal(u.ok, true);
    assert.deepEqual(u.treffers, []);
  });

  test('een ontbrekend bestand wordt gemeld en niet stil overgeslagen', () => {
    const u = bewaar.toetsSleutelAfdruk({ wortel: WORTEL_REPO, bestanden: ['bestaat/niet.mjs'] });
    assert.deepEqual(u.ontbrekend, ['bestaat/niet.mjs']);
    /* ok=true met een ontbrekend bestand zou een blinde groene zijn: de
       aanroeper MOET `ontbrekend` lezen. Daarom staat het in de uitvoer. */
    assert.equal(u.treffers.length, 0);
  });

  /* ==========================================================================
     EEN FIXTURE IN EEN STRING IS GEEN GEBRUIK VAN EEN OMGEVINGSVARIABELE
     --------------------------------------------------------------------------
     Deze toets viel op 4 december 2026 om op `SLEUTEL`. Die variabele bestaat
     niet: de treffer stond in `scripts/release/test/secretaudit-inhoud.test.mjs`
     als de STRING

         'export const SLEUTEL = process.env.SLEUTEL;\n'

     — de inhoud van een bestand dat die toets in een WEGWERP-repo schrijft om
     te bewijzen dat de secretaudit zo'n regel vindt. De scan las dus de
     testdata van een andere toets als een echte omgevingsvariabele.

     Dat is in deze repository de ELFDE keer dat een poort zijn eigen
     meetmateriaal meet, en de oplossing is elke keer dezelfde vorm: leg de
     regel op CODE en niet op TEKST. Voor commentaar bestaat
     `zonderCommentaar()`; voor stringliteralen is er niets, dus staat die
     stap hier.

     WAAROM NIET "sla toetsbestanden over": een echte omgevingsvariabele die
     alleen in een toets wordt gelezen, is nog steeds een variabele die in de
     lijst hoort. De stringgrens is de juiste scheiding, niet de bestandsnaam.
     ======================================================================== */
  /** De bron zonder stringliteralen en zonder commentaar. */
  function alleenCode(tekst) {
    const zonderBlok = tekst.replace(/\/\*[\s\S]*?\*\//g, ' ');
    const zonderRegel = zonderBlok.split('\n').map((r) => r.replace(/(^|[^:])\/\/.*$/, '$1')).join('\n');
    /* Strings in één keer weg, met de ontsnappingen erin. Drie soorten, en de
       template moet mee: een fixture staat er even vaak in als in een gewone
       string. */
    return zonderRegel
      .replace(/'(?:\\.|[^'\\\n])*'/g, "''")
      .replace(/"(?:\\.|[^"\\\n])*"/g, '""')
      .replace(/`(?:\\.|[^`\\])*`/g, '``');
  }

  test('de lijst met sleutelvariabelen dekt elke geheime variabele in de boom', () => {
    /* Zelfde meting als het commando in de bronuitleg, maar nu als toets.
       Komt er een vijfde geheime variabele bij, dan valt deze toets om en
       wordt de lijst bijgewerkt in plaats van stil te verouderen. */
    const namen = new Set();
    for (const map of ['api', 'scripts', 'aanvraag']) {
      for (const pad of alleBronnen(join(WORTEL_REPO, map))) {
        const tekst = alleenCode(readFileSync(pad, 'utf8'));
        for (const m of tekst.matchAll(/process\.env\.([A-Z0-9_]*(?:SLEUTEL|KEY|TOKEN|SECRET|WACHTWOORD|PASS)[A-Z0-9_]*)/g)) {
          namen.add(m[1]);
        }
      }
    }
    const gemist = [...namen].filter((n) => !bewaar.SLEUTELVARIABELEN.includes(n));
    assert.deepEqual(gemist, [], `niet in SLEUTELVARIABELEN: ${gemist.join(', ')}`);
    /* En de scan moet WEL iets vinden; vond hij niets, dan meet deze toets
       alleen nog zijn eigen stringfilter. */
    assert.ok(namen.size >= 3,
      `de scan vond ${namen.size} geheime variabele(n); dat is te weinig om een meting te zijn — `
      + 'controleer of `alleenCode()` niet te veel wegfiltert');
  });

  test('een fixture in een string telt NIET als gebruik, een echte aanroep WEL', () => {
    /* De regel uit de bevinding van 4 december 2026, beide kanten op. */
    const metFixture = "writeFileSync(p, 'export const X = process.env.PROEF_SLEUTEL;');";
    const metGebruik = 'const x = process.env.PROEF_SLEUTEL;';
    const vind = (t) => [...alleenCode(t).matchAll(/process\.env\.([A-Z0-9_]*SLEUTEL[A-Z0-9_]*)/g)].map((m) => m[1]);
    assert.deepEqual(vind(metFixture), [],
      'een omgevingsvariabele binnen een STRING is testmateriaal en geen gebruik; die treffer maakte\n'
      + 'deze toets rood op een variabele die niet bestaat');
    assert.deepEqual(vind(metGebruik), ['PROEF_SLEUTEL'],
      'een ECHTE aanroep buiten een string moet wel worden gevonden; anders meet de scan niets');
  });
});

/* ==================================================================== 11 */
describe('deze module blijft goedkoop te verhuizen', () => {
  /* WAAROM. De naden van deze oplevering laten POST /rapport een functie uit
     scripts/qa/privacy/bewaarbeleid.mjs aanroepen, terwijl docs/autonoom/
     backlog.mjs voor QA-02 scripts/rapport/bewaarbeleid.mjs noemt. Welk pad
     het wordt, beslist de hoofdsessie. Wat deze toets vasthoudt, is dat die
     keuze GOEDKOOP blijft: zolang dit bestand niets uit scripts/qa/ importeert
     en niet meer dan twee plekken in de repo aanraakt, is verhuizen een `git
     mv` plus het bijwerken van de importregels.

     GEMETEN op a40fee0 — `grep -rn "bewaarbeleid.mjs" scripts api docs` geeft
     vijf plekken die bij een verhuizing mee moeten (regelnummers staan er niet
     bij, want die verschuiven):
       scripts/qa/privacy/doorzet.mjs                   dynamische import
       scripts/qa/privacy/inspecteer.mjs                importregel
       scripts/qa/privacy/test/bewaarbeleid.test.mjs    import + het pad hieronder
       scripts/qa/privacy/test/keten-privacy.test.mjs   dynamische import
       docs/autonoom/backlog.mjs                        het pad dat de backlog noemt
     De padverwijzing hieronder is MET OPZET letterlijk: verhuist het bestand
     zonder dat iemand deze lijst bijwerkt, dan wordt deze toets rood in plaats
     van stil. */

  const bron = readFileSync(join(WORTEL_REPO, 'scripts/qa/privacy/bewaarbeleid.mjs'), 'utf8');
  const imports = [...bron.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]);

  test('niets uit scripts/qa/ wordt geïmporteerd', () => {
    const uitQa = imports.filter((p) => p.includes('/qa/') || /^\.\/(?!$)/.test(p));
    assert.deepEqual(uitQa, [], `verhuizen wordt duur door: ${uitQa.join(', ')}`);
  });

  test('precies twee imports uit de repo, en dit zijn ze', () => {
    const eigenRepo = imports.filter((p) => !p.startsWith('node:'));
    assert.deepEqual(eigenRepo.sort(), [
      '../../../api/rapport/opslag.js',
      '../../rapport/uitgifte.mjs',
    ]);
  });

  test('wat uit die twee komt, is de hele koppeling', () => {
    /* Drie namen. Verhuist het bestand naar scripts/rapport/, dan worden de
       paden ../../api/rapport/opslag.js en ./uitgifte.mjs — niets anders. */
    assert.equal(typeof bewaar.aanvragerSleutel, 'function');
    assert.equal(typeof bewaar.verwijderAanvrager, 'function');
    assert.equal(typeof bewaar.STATUS, 'object');
    assert.equal(bewaar.termijnen({ omgeving: {} }).link.seconden, 7 * 24 * 3600);
  });
});
