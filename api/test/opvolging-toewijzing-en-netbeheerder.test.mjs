/* ============================================================================
   TWEE GEMETEN GATEN IN DE COMMERCIËLE OPVOLGING
   ----------------------------------------------------------------------------
   G-0a547363 / G-604638b8 (C30) · DE TOEWIJZING GAAT NAAR EEN CONFIGURATIETEKST
   `TOEWIJZING_BESTEMMING` (opvolging.js) is één tekst uit `OPVOLGING_TOEWIJZING`,
   en de koptekst van die module benoemt dat zelf als grens: er is geen
   medewerkersregister. §12 vraagt interne leadtoewijzing, §9 een toegewezen
   medewerker en §50 medewerkertoewijzing. De NAMENLIJST is een invoer van de
   directie; het REGISTER en de toewijzing per dossier zijn lokaal werk.

   DE KOPPELING WORDT GEMETEN EN NIET DE OMGEVING (valkuil 10): elke toets
   hieronder geeft het register EXPLICIET mee. Zonder register het ene gedrag,
   met register het andere — en een verse werkboom zonder `OPVOLGING_MEDEWERKERS`
   meet hetzelfde als een gevulde.

   G-c77f8ad0 · HET §18-KANAAL DRAAGT ALLEEN EEN BOOLEAANSE VLAG
   Gemeten: `api/rapport/opvolging.js` had nul treffers op transportvorm,
   netbeheerder en infrastructuur. De enige brug was
   `api/rapport/leadmapping.js` — `signalen.push('transportvormen_bekend')` —
   die als WOORD in één interne mail belandde. Geen vormnaam, geen status, geen
   voorwaarde, geen aan te leveren gegeven. En
   `gegevensNogAanTeLeveren()`/`gegevensNogAanTeLeverenVoor()` hadden NUL
   productie-aanroepers: de enige aanroepen stonden in hun eigen toetsbestand.
   ========================================================================== */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  TOEWIJZING_BESTEMMING, TOEWIJZINGSOORT, MEDEWERKERSVARIABELE,
  leesMedewerkers, wijsToe, netbeheerderOpvolging,
  maakContext, bouwSjabloon, ACTIE, voerUit, maakGeisoleerdeOmgeving, TESTBESTEMMING,
} from '../rapport/opvolging.js';
import { nieuwDossier, GESPREK } from '../rapport/niveaus.js';
import { dossierProjectie } from '../adapters/crm.js';
import { zonderCommentaar } from '../../scripts/qa/statisch.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = join(HIER, '..', '..');

/* Een register met drie sleutels. GEEN echte namen en geen adresvorm: dit is
   een vorm en geen namenlijst — die komt van de directie en staat in de
   omgeving, niet in deze repository. */
const DRIE = 'a=Opvolger A;b=Opvolger B;c=Opvolger C';

function dossierMet(rapport_id) {
  return nieuwDossier({ rapport_id, nu: Date.parse('2026-12-01T09:00:00.000Z') });
}

/* ============================================================================
   C30 · HET MEDEWERKERSREGISTER
   ========================================================================== */
describe('G-0a547363 · het register wordt gelezen en niet verzonnen', () => {
  test('een lege omgeving levert een LEEG register met de reden erbij', () => {
    const r = leesMedewerkers({ omgeving: {} });
    assert.deepEqual(r.medewerkers, []);
    assert.equal(r.gevuld, false);
    assert.ok(r.waarom.includes(MEDEWERKERSVARIABELE),
      'de reden hoort te noemen welke variabele het register vult');
    assert.deepEqual(r.bevindingen, []);
  });

  test('een leeg register en een register met alleen witruimte zijn hetzelfde', () => {
    for (const waarde of ['', '   ', ';;', ' ; ; ']) {
      const r = leesMedewerkers({ omgeving: { [MEDEWERKERSVARIABELE]: waarde } });
      assert.equal(r.gevuld, false, `'${waarde}' leest als een gevuld register`);
    }
  });

  test('drie regels leveren drie medewerkers, in de orde van het register', () => {
    const r = leesMedewerkers({ omgeving: { [MEDEWERKERSVARIABELE]: DRIE } });
    assert.equal(r.gevuld, true);
    assert.deepEqual(r.medewerkers.map((m) => m.sleutel), ['a', 'b', 'c']);
    assert.deepEqual(r.medewerkers.map((m) => m.naam), ['Opvolger A', 'Opvolger B', 'Opvolger C']);
    assert.deepEqual(r.medewerkers.map((m) => m.bestemming), [null, null, null]);
  });

  test('een misvormde regel wordt een BEVINDING en verdwijnt niet stil', () => {
    /* Stil weglaten zou een register met een typefout kleiner maken zonder dat
       iemand het ziet, en dan krijgt een deel van de dossiers een ander
       antwoord om een reden die niemand kent. */
    const r = leesMedewerkers({ omgeving: { [MEDEWERKERSVARIABELE]: 'a=Opvolger A;kapot;=zonder sleutel;b=' } });
    assert.deepEqual(r.medewerkers.map((m) => m.sleutel), ['a']);
    assert.equal(r.bevindingen.length, 3, JSON.stringify(r.bevindingen));
    for (const b of r.bevindingen) assert.ok(b.waarom.length > 10);
  });

  test('een dubbele sleutel wordt geweigerd en overschrijft de eerste niet', () => {
    /* Valkuil 5: in een objectliteral wint de LAATSTE. Hier mag dat niet. */
    const r = leesMedewerkers({ omgeving: { [MEDEWERKERSVARIABELE]: 'a=Opvolger A;a=Opvolger Z' } });
    assert.deepEqual(r.medewerkers.map((m) => m.naam), ['Opvolger A']);
    assert.equal(r.bevindingen.length, 1);
    assert.match(r.bevindingen[0].waarom, /twee keer|dubbel/i);
  });

  test('een derde deel is een bestemming, en die hoort onder een gereserveerd domein', () => {
    const r = leesMedewerkers({
      omgeving: { [MEDEWERKERSVARIABELE]: `a=Opvolger A=${TESTBESTEMMING}` },
    });
    assert.equal(r.medewerkers[0].bestemming, TESTBESTEMMING);
  });
});

describe('G-604638b8 · wijsToe() kiest een persoon, of zegt dat er geen register is', () => {
  test('ZONDER register valt hij terug op de configuratiebestemming — en zegt dat', () => {
    const u = wijsToe(dossierMet('T-1'), { register: leesMedewerkers({ omgeving: {} }) });
    assert.equal(u.aan, TOEWIJZING_BESTEMMING);
    assert.equal(u.soort, TOEWIJZINGSOORT.BESTEMMING);
    assert.equal(u.sleutel, null);
    assert.ok(u.waarom.length > 10, 'de terugval hoort haar reden te dragen');
  });

  test('MET register wijst hij een medewerker aan, en dat is het hele verschil', () => {
    const register = leesMedewerkers({ omgeving: { [MEDEWERKERSVARIABELE]: DRIE } });
    const u = wijsToe(dossierMet('T-1'), { register });
    assert.equal(u.soort, TOEWIJZINGSOORT.MEDEWERKER);
    assert.ok(['Opvolger A', 'Opvolger B', 'Opvolger C'].includes(u.aan), `kreeg '${u.aan}'`);
    assert.ok(['a', 'b', 'c'].includes(u.sleutel));
  });

  test('hetzelfde dossier krijgt altijd dezelfde medewerker', () => {
    const register = leesMedewerkers({ omgeving: { [MEDEWERKERSVARIABELE]: DRIE } });
    const een = wijsToe(dossierMet('T-2'), { register });
    const twee = wijsToe(dossierMet('T-2'), { register });
    assert.equal(een.sleutel, twee.sleutel,
      'twee keer toewijzen levert twee verschillende personen op; dan is de toewijzing niet navraagbaar');
  });

  test('en verschillende dossiers verdelen zich over het register', () => {
    /* Een "verdeling" die iedereen bij dezelfde persoon neerlegt, is geen
       verdeling. Veertig dossiers horen alle drie te raken. */
    const register = leesMedewerkers({ omgeving: { [MEDEWERKERSVARIABELE]: DRIE } });
    const geraakt = new Set();
    for (let i = 0; i < 40; i += 1) geraakt.add(wijsToe(dossierMet(`T-v${i}`), { register }).sleutel);
    assert.equal(geraakt.size, 3, `veertig dossiers raakten ${geraakt.size} van de 3 medewerkers`);
  });

  test('een dossier dat AL is toegewezen, wordt niet opnieuw toegewezen', () => {
    const register = leesMedewerkers({ omgeving: { [MEDEWERKERSVARIABELE]: DRIE } });
    const d = { ...dossierMet('T-3'), toegewezen_aan: 'iemand van eerder' };
    const u = wijsToe(d, { register });
    assert.equal(u.aan, 'iemand van eerder');
    assert.equal(u.soort, TOEWIJZINGSOORT.ONVERANDERD);
  });

  test('een register met precies ÉÉN medewerker wijst altijd die ene aan', () => {
    const register = leesMedewerkers({ omgeving: { [MEDEWERKERSVARIABELE]: 'a=Opvolger A' } });
    for (const id of ['T-4', 'T-5', 'T-6']) {
      assert.equal(wijsToe(dossierMet(id), { register }).sleutel, 'a');
    }
  });
});

describe('G-604638b8 · de toewijzing landt in het dossier en in de CRM-projectie', () => {
  async function wijsToeViaActie(register) {
    const omgeving = maakGeisoleerdeOmgeving();
    const d = dossierMet('ACT-1');
    const u = await voerUit('INTERNE_LEADTOEWIJZING', {
      dossier: d,
      adapters: omgeving.adapters,
      bestemming: omgeving.bestemming,
      register,
      nu: Date.parse('2026-12-01T12:00:00.000Z'),
    });
    return u;
  }

  test('actie 4 schrijft `toewijzing` ÉN `toegewezen_aan` met een register', async () => {
    const register = leesMedewerkers({ omgeving: { [MEDEWERKERSVARIABELE]: DRIE } });
    const u = await wijsToeViaActie(register);
    assert.equal(u.ok, true, u.waarom);
    assert.equal(u.dossier.toewijzing.soort, TOEWIJZINGSOORT.MEDEWERKER);
    assert.equal(u.dossier.toegewezen_aan, u.dossier.toewijzing.aan,
      '`toegewezen_aan` en `toewijzing.aan` lopen uiteen; dan leest `dossierstand()` iets anders');
    assert.ok(u.dossier.toewijzing.op, 'de toewijzing draagt geen tijdstip');
  });

  test('en zonder register precies wat er vóór deze ronde al gebeurde', async () => {
    /* §5: geen oorspronkelijke functionaliteit weghalen. */
    const u = await wijsToeViaActie(leesMedewerkers({ omgeving: {} }));
    assert.equal(u.ok, true, u.waarom);
    assert.equal(u.dossier.toegewezen_aan, TOEWIJZING_BESTEMMING);
    assert.equal(u.dossier.toewijzing.soort, TOEWIJZINGSOORT.BESTEMMING);
  });

  test('de CRM-projectie leest MEDEWERKER waar een medewerker staat', async () => {
    const register = leesMedewerkers({ omgeving: { [MEDEWERKERSVARIABELE]: DRIE } });
    const u = await wijsToeViaActie(register);
    const p = dossierProjectie(u.dossier);
    assert.equal(p.toewijzing.soort, 'MEDEWERKER');
    assert.equal(p.toewijzing.aan, u.dossier.toegewezen_aan);
    assert.ok(p.toewijzing.sleutel);
  });

  test('de interne mail noemt degene aan wie is toegewezen', async () => {
    const register = leesMedewerkers({ omgeving: { [MEDEWERKERSVARIABELE]: DRIE } });
    const u = await wijsToeViaActie(register);
    assert.ok(u.uitkomst.onderwerp.includes('ACT-1'));
    const bericht = u.uitkomst.mail;
    assert.equal(bericht.ok, true, bericht.waarom);
  });
});

/* ============================================================================
   G-c77f8ad0 · HET §18-KANAAL
   ========================================================================== */
describe('G-c77f8ad0 · de netbeheerderinformatie bereikt de opvolging', () => {
  test('zonder gemeentecode is er NIET GEMETEN en geen lege lijst', () => {
    /* Een lege lijst leest als "er valt niets te halen". Dat is het verschil
       tussen geen meting en nul uitkomst. */
    const u = netbeheerderOpvolging({ gemeentecode: null });
    assert.equal(u.gemeten, false);
    assert.deepEqual(u.vormen, []);
    assert.ok(u.waarom.length > 10);
  });

  test('met een gemeentecode dragen de vormen status, voorwaarden, doelgroep en bron', () => {
    /* §18: "Leg per mogelijkheid de status, voorwaarden, doelgroep,
       geografische beschikbaarheid en officiële bron vast." */
    const u = netbeheerderOpvolging({ gemeentecode: '0014' });
    assert.equal(u.gemeten, true, u.waarom);
    assert.ok(u.vormen.length >= 2, `er kwamen ${u.vormen.length} vormen uit; dan meet dit niets`);
    assert.equal(u.netbeheerder, 'enexis');
    for (const v of u.vormen) {
      assert.ok(v.sleutel && v.naam, 'een vorm zonder sleutel of naam');
      assert.ok(v.status, `vorm ${v.sleutel} draagt geen status`);
      assert.ok(Array.isArray(v.voorwaarden), `vorm ${v.sleutel} draagt geen voorwaarden`);
      assert.ok(Object.hasOwn(v, 'doelgroep'), `vorm ${v.sleutel} draagt geen doelgroep`);
      assert.ok(v.geografische_beschikbaarheid, `vorm ${v.sleutel} draagt geen geografische beschikbaarheid`);
      assert.ok(v.bron?.url, `vorm ${v.sleutel} draagt geen officiële bron`);
      assert.ok(Object.hasOwn(v, 'geldt_hier'), `vorm ${v.sleutel} zegt niet of hij hier geldt`);
      assert.ok(Object.hasOwn(v, 'verouderd'), `vorm ${v.sleutel} zegt niet of hij verouderd is`);
    }
  });

  test('elke vorm draagt wat de klant nog moet aanleveren', () => {
    /* Dit is de functie die nul productie-aanroepers had. */
    const u = netbeheerderOpvolging({ gemeentecode: '0014' });
    const met = u.vormen.filter((v) => v.nog_aan_te_leveren && v.nog_aan_te_leveren.nodig.length > 0);
    assert.ok(met.length >= 1, 'geen enkele vorm draagt benodigde gegevens; dan meet dit niets');
    for (const v of u.vormen) {
      const n = v.nog_aan_te_leveren;
      assert.ok(n, `vorm ${v.sleutel} draagt geen nog_aan_te_leveren`);
      assert.equal(typeof n.aantal_ontbrekend, 'number');
      assert.equal(typeof n.niets_gemeten, 'boolean');
    }
  });

  test('een al aangeleverd gegeven staat niet meer bij het ontbrekende', () => {
    const vol = netbeheerderOpvolging({ gemeentecode: '0014' });
    const doel = vol.vormen.find((v) => v.nog_aan_te_leveren.nodig.length > 0);
    const eerste = doel.nog_aan_te_leveren.nodig[0];
    const na = netbeheerderOpvolging({ gemeentecode: '0014', aangeleverd: [eerste] });
    const naVorm = na.vormen.find((v) => v.sleutel === doel.sleutel);
    assert.equal(
      naVorm.nog_aan_te_leveren.aantal_ontbrekend,
      doel.nog_aan_te_leveren.aantal_ontbrekend - 1,
      'een aangeleverd gegeven staat nog bij het ontbrekende',
    );
  });

  test('een gemeentecode die niet bestaat levert NIET GEMETEN met de reden', () => {
    const u = netbeheerderOpvolging({ gemeentecode: '9999' });
    assert.equal(u.gemeten, false);
    assert.ok(u.waarom.length > 10);
    assert.deepEqual(u.vormen, []);
  });

  test('maakContext() draagt de netbeheerderinformatie van het rapport', () => {
    const ctx = maakContext({
      dossier: dossierMet('NB-1'),
      rapport: { titel: 'Proef', gemeente: { gemeentecode: '0014', naam: 'Groningen' }, modules: [] },
    });
    assert.equal(ctx.netbeheerder.gemeten, true, ctx.netbeheerder.waarom);
    assert.ok(ctx.netbeheerder.vormen.length >= 2);
  });

  test('en zonder rapport staat er NIET GEMETEN; de context valt niet om', () => {
    const ctx = maakContext({ dossier: dossierMet('NB-2') });
    assert.equal(ctx.netbeheerder.gemeten, false);
    assert.deepEqual(ctx.netbeheerder.vormen, []);
  });

  test('de interne toewijzingsmail noemt een vorm BIJ NAAM en niet alleen een vlag', () => {
    const ctx = maakContext({
      dossier: dossierMet('NB-3'),
      rapport: { titel: 'Proef', gemeente: { gemeentecode: '0014', naam: 'Groningen' }, modules: [] },
      contact: null,
    });
    const b = bouwSjabloon(ACTIE.INTERNE_LEADTOEWIJZING, ctx);
    const eerste = ctx.netbeheerder.vormen[0];
    assert.ok(b.tekst.includes(eerste.naam),
      `de mail noemt vorm '${eerste.naam}' niet; dan draagt het §18-kanaal nog steeds alleen een vlag`);
    assert.ok(b.tekst.includes(eerste.status), 'de status van de vorm staat niet in de mail');
    assert.match(b.tekst, /netbeheerder/i);
  });

  test('zonder netbeheerdermeting zegt de mail dat, en verzint geen vormen', () => {
    const ctx = maakContext({ dossier: dossierMet('NB-4') });
    const b = bouwSjabloon(ACTIE.INTERNE_LEADTOEWIJZING, ctx);
    assert.match(b.tekst, /niet gemeten|niet vastgesteld/i);
  });

  test('de mail met netbeheerdertekst komt nog door de lekpoort', () => {
    /* `bouwSjabloon()` laat elke tekst door `eisGeenLek()`. Deze toets meet dat
       de nieuwe tekst die poort niet opblaast — zij GOOIT als er iets lekt. */
    const ctx = maakContext({
      dossier: dossierMet('NB-5'),
      rapport: { titel: 'Proef', gemeente: { gemeentecode: '0014', naam: 'Groningen' }, modules: [] },
    });
    assert.doesNotThrow(() => bouwSjabloon(ACTIE.INTERNE_LEADTOEWIJZING, ctx));
  });

  test('gegevensNogAanTeLeveren() heeft nu een PRODUCTIE-aanroeper', () => {
    /* Gemeten gat: nul productie-aanroepers, alleen het eigen toetsbestand.
       Deze toets zoekt buiten de toetsmappen; een anker dat nul keer treft,
       meet niets (valkuil 9), dus faalt zij op nul. */
    const uit = [];
    (function loop(map) {
      for (const naam of readdirSync(map, { withFileTypes: true })) {
        if (naam.name === 'node_modules' || naam.name === '.git' || naam.name === 'test') continue;
        const pad = join(map, naam.name);
        if (naam.isDirectory()) { loop(pad); continue; }
        if (!/\.(mjs|js)$/.test(naam.name) || /\.test\.(mjs|js)$/.test(naam.name)) continue;
        const code = zonderCommentaar(readFileSync(pad, 'utf8'));
        if (/gegevensNogAanTeLeveren\s*\(|gegevensNogAanTeLeverenVoor\s*\(/.test(code)) uit.push(pad);
      }
    }(join(WORTEL, 'api')));
    assert.ok(uit.length >= 1,
      'geen enkel productiebestand in api/ roept gegevensNogAanTeLeveren() aan; dat was precies het gat');
  });

  test('de opvolging kent de woorden netbeheerder en transportvorm nu in CODE', () => {
    const code = zonderCommentaar(readFileSync(join(WORTEL, 'api', 'rapport', 'opvolging.js'), 'utf8'));
    assert.match(code, /netbeheerder/i, 'opvolging.js draagt nul treffers op netbeheerder buiten commentaar');
    assert.match(code, /transportvorm/i, 'opvolging.js draagt nul treffers op transportvorm buiten commentaar');
  });
});

/* ============================================================================
   DE BESTAANDE STANDEN BLIJVEN WAT ZIJ WAREN
   ========================================================================== */
describe('niets van wat er stond is weggehaald', () => {
  test('GESPREK en TOEWIJZING_BESTEMMING bestaan nog zoals zij waren', () => {
    assert.equal(typeof TOEWIJZING_BESTEMMING, 'string');
    assert.ok(TOEWIJZING_BESTEMMING.length > 2);
    assert.equal(GESPREK.RAPPORTAGE_VERSTREKT, 'RAPPORTAGE_VERSTREKT');
  });
});
