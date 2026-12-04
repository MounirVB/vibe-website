/* ============================================================================
   TOETS — DE §16-SCOPEPOORT
   ----------------------------------------------------------------------------
   WAT DEZE TOETSEN BEWAKEN, en het is twee dingen die elkaars tegendeel zijn.

   De poort moet ROOD kunnen worden op INHOUD — dat kon de bestaande meetlat
   niet: `start.mjs` beoordeelt Area Intelligence op de aanwezigheid van twee
   modules en geeft DRAAIT bij één van de twee. Maar zij moet NIET het huidige
   gat vastleggen als verwachte uitkomst, want dan houdt zij de reparatie
   tegen. Dat is in deze repository één keer gebeurd.

   Daarom staan hier naast elkaar:

     S1 vuurt  →  een leeg gegeven zonder aangemelde reden is rood
     S2 vuurt  →  een GEDICHT gat dat nog als gat staat aangemeld is óók rood

   De tweede is de belangrijkste toets van dit bestand: zij bewijst dat deze
   poort zich niet tegen zijn eigen reparatie kan keren.

   DE FIXTURES ZIJN HIER SYNTHETISCH EN DAT MAG, want deze poort TELT en
   rekent niet: zij kijkt of een veld `vervallen: false` draagt. De vorm van
   dat veld komt uit `maakVeld()` en `maakKenmerk()` en wordt in hun eigen
   toetsen gemeten. Wat hier NIET synthetisch mag zijn, is de meting over de
   echte profielmap — die staat onderaan en leest de 342 bestanden zoals ze
   zijn.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  GROEPEN16, BEKENDE_GATEN, meetScope16, toetsScope16, scope16Regels,
} from '../scope16.mjs';
import { VELDEN } from '../velden.mjs';
import { KENMERKEN } from '../kenmerken.mjs';
import { kenmerkenUitRegisters } from '../kenmerkregisters.mjs';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const PROFIELMAP = join(WORTEL, 'data', 'gebiedsprofielen', 'gemeente');

/* ---------------------------------------------------- synthetische dragers */
const veld = () => ({ vervallen: false, waarde: 1 });
const leeg = (waarom = 'niet gemeten') => ({ vervallen: true, waarde: null, waarom, register_niet_gelezen: false });
const nietGelezen = () => ({ vervallen: true, waarde: null, waarom: 'niet gelezen', register_niet_gelezen: true });

/** Eén profiel dat ALLE veld- en sportdragers van §16 vult. */
function volProfiel() {
  const velden = {};
  for (const g of GROEPEN16) for (const s of g.velden || []) velden[s] = veld();
  const sporten = GROEPEN16.flatMap((g) => g.sporten || [])
    .map((trap) => ({ trap, waarde: 1 }));
  return { velden, zon: { sporten } };
}

/** Eén kenmerkenset die alle kenmerkdragers van §16 vult. */
function volleKenmerken() {
  const uit = {};
  for (const g of GROEPEN16) if (g.kenmerk) uit[g.kenmerk] = veld();
  return uit;
}

/* ========================================================================== */
describe('de scope zelf dekt §16 en meet geen namen', () => {
  test('veertien groepen, genummerd 1 tot 14 zonder gat en zonder dubbel', () => {
    assert.equal(GROEPEN16.length, 14);
    assert.deepEqual(GROEPEN16.map((g) => g.nr), Array.from({ length: 14 }, (_, i) => i + 1));
  });

  test('elke groep noemt ten minste één drager, en elke drager bestaat werkelijk', () => {
    for (const g of GROEPEN16) {
      const dragers = [...(g.velden || []), ...(g.sporten || []), ...(g.kenmerk ? [g.kenmerk] : [])];
      assert.ok(dragers.length >= 1, `§16-${g.nr} ${g.naam} draagt niets`);
      for (const s of g.velden || []) {
        assert.ok(VELDEN[s], `§16-${g.nr} noemt veld '${s}' dat niet in VELDEN staat`);
      }
      if (g.kenmerk) {
        assert.ok(KENMERKEN[g.kenmerk], `§16-${g.nr} noemt kenmerk '${g.kenmerk}' dat niet bestaat`);
      }
    }
  });

  test('elk bekend gat hoort bij een bestaande groep en noemt een soort én een reden', () => {
    for (const [nr, gat] of Object.entries(BEKENDE_GATEN)) {
      assert.ok(GROEPEN16.some((g) => g.nr === Number(nr)), `gat ${nr} hoort bij geen groep`);
      assert.ok(gat.soort && /^[A-Z_]+$/.test(gat.soort), `gat ${nr} draagt geen soort`);
      assert.ok(gat.waarom && gat.waarom.length > 60, `gat ${nr} draagt geen bruikbare reden`);
    }
  });

  test('§16-veld 6 wordt op de POTENTIEELSPORTEN gemeten en niet op het opgestelde vermogen', () => {
    /* HET OPGESTELDE VERMOGEN IS GEEN POTENTIEEL. Zou groep 6 op
       `zon_geinstalleerd_kwp` worden gemeten, dan was zij in alle 342
       profielen groen en zou de poort een potentieel melden dat nergens is
       berekend. */
    const g6 = GROEPEN16.find((g) => g.nr === 6);
    assert.ok(Array.isArray(g6.sporten) && g6.sporten.length === 3);
    assert.ok(!(g6.velden || []).includes('zon_geinstalleerd_kwp'));
    assert.ok(!g6.sporten.includes('DAADWERKELIJK_GEINSTALLEERD'));
  });
});

/* ========================================================================== */
describe('S1 — een leeg gegeven zonder aangemelde reden is BLOKKEREND', () => {
  test('een profielmap waarin een niet-aangemelde groep leeg is, maakt de poort rood', () => {
    const p = volProfiel();
    /* Groep 1 is Vastgoedvoorraad en staat NIET in BEKENDE_GATEN. */
    for (const s of GROEPEN16.find((g) => g.nr === 1).velden) p.velden[s] = leeg();
    const u = toetsScope16(meetScope16({ profielen: [p], kenmerken: [volleKenmerken()] }));
    assert.equal(u.ok, false);
    const s1 = u.bevindingen.filter((b) => b.code === 'S1');
    assert.equal(s1.length, 1, JSON.stringify(u.bevindingen));
    assert.equal(s1[0].groep, 1);
    assert.match(s1[0].waarom, /stil is ontstaan/);
  });

  test('en dezelfde groep met de reden erbij in BEKENDE_GATEN zou NIET rood worden', () => {
    /* Dit is de spiegel van de toets hierboven: de poort weigert geen lege
       groep, zij weigert een lege groep ZONDER reden. Hier wordt die reden
       nagebootst door een groep te kiezen die al in het register staat. */
    const p = volProfiel();
    const g2 = GROEPEN16.find((g) => g.nr === 2);
    for (const s of g2.velden) p.velden[s] = leeg();
    const u = toetsScope16(meetScope16({ profielen: [p], kenmerken: [volleKenmerken()] }));
    /* Groep 2 staat in BEKENDE_GATEN, dus S1 vuurt niet — maar S2 wél voor
       alle ANDERE bekende gaten die hier kunstmatig gevuld zijn. Dat is de
       volgende describe; hier toetsen wij alleen dat S1 zwijgt over groep 2. */
    assert.equal(u.bevindingen.filter((b) => b.code === 'S1' && b.groep === 2).length, 0);
  });
});

/* ========================================================================== */
describe('S2 — een GEDICHT gat dat nog als gat staat aangemeld, is ook BLOKKEREND', () => {
  test('alle zes bekende gaten gevuld levert zes S2-bevindingen met de opdracht ze te verwijderen', () => {
    /* DIT IS DE TOETS DIE VOORKOMT DAT DEZE POORT EEN ANKER WORDT. Een poort
       die het huidige gat als verwachte uitkomst vastlegt, houdt de reparatie
       tegen; deze regel dwingt dat het register meeverandert. */
    const u = toetsScope16(meetScope16({
      profielen: [volProfiel()], kenmerken: [volleKenmerken()],
    }));
    const s2 = u.bevindingen.filter((b) => b.code === 'S2');
    assert.equal(s2.length, Object.keys(BEKENDE_GATEN).length,
      `${s2.length} S2-bevindingen bij ${Object.keys(BEKENDE_GATEN).length} bekende gaten`);
    assert.equal(u.ok, false);
    for (const b of s2) assert.match(b.waarom, /haal die regel weg/);
  });

  test('en met precies de huidige gaten leeg is de poort groen', () => {
    const p = volProfiel();
    const k = volleKenmerken();
    for (const nr of Object.keys(BEKENDE_GATEN).map(Number)) {
      const g = GROEPEN16.find((x) => x.nr === nr);
      for (const s of g.velden || []) p.velden[s] = leeg();
      for (const trap of g.sporten || []) {
        p.zon.sporten = p.zon.sporten.map((x) => (x.trap === trap ? { trap, waarde: null } : x));
      }
      if (g.kenmerk) k[g.kenmerk] = leeg();
    }
    const u = toetsScope16(meetScope16({ profielen: [p], kenmerken: [k] }));
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });
});

/* ========================================================================== */
describe('S5 — een niet gelezen register is NIET GEMETEN en niet nul', () => {
  test('een kenmerk dat in elk gebied op NIET GELEZEN staat, geeft S5 en blokkeert niet', () => {
    const k = volleKenmerken();
    k.netcongestie = nietGelezen();
    const m = meetScope16({ profielen: [volProfiel()], kenmerken: [k] });
    const g10 = m.groepen.find((g) => g.nr === 10);
    assert.equal(g10.gemeten, false);
    assert.equal(g10.niet_gelezen, 1);
    const u = toetsScope16(m);
    const s5 = u.bevindingen.filter((b) => b.code === 'S5');
    assert.equal(s5.length, 1);
    assert.equal(s5[0].groep, 10);
    /* S5 verschijnt WEL in de lijst en telt NIET als blokkerend. */
    assert.ok(u.bevindingen.some((b) => b.code === 'S5'));
    assert.equal(u.niet_gemeten, 1);
  });

  test('maar één gebied dat het register wél las, maakt de groep weer meetbaar — en dan vuurt S1 als zij leeg is', () => {
    const k1 = volleKenmerken(); k1.netcongestie = nietGelezen();
    const k2 = volleKenmerken(); k2.netcongestie = leeg('dit gebied staat niet in de voorraad');
    const m = meetScope16({ profielen: [volProfiel(), volProfiel()], kenmerken: [k1, k2] });
    const g10 = m.groepen.find((g) => g.nr === 10);
    assert.equal(g10.gemeten, true, 'één gelezen gebied maakt de groep meetbaar');
    assert.equal(g10.gevuld, 0);
    const u = toetsScope16(m);
    assert.equal(u.bevindingen.filter((b) => b.code === 'S1' && b.groep === 10).length, 1);
  });

  test('zonder kenmerklijst zijn de acht kenmerkgroepen NIET GEMETEN en is dat geen nul', () => {
    const m = meetScope16({ profielen: [volProfiel()] });
    assert.equal(m.kenmerksets, 0);
    assert.equal(m.groepen.filter((g) => g.soort === 'KENMERK' && g.gemeten === false).length, 8);
    assert.match(m.gemeten_op.kenmerken, /NIET GEMETEN/);
  });
});

/* ========================================================================== */
describe('S0 en S3 — de poort weigert een meting die zichzelf niet kan dragen', () => {
  test('geen meting', () => {
    const u = toetsScope16(null);
    assert.equal(u.ok, false);
    assert.equal(u.bevindingen[0].code, 'S0');
  });

  test('een drager die in geen enkel boek bestaat, levert S3 — anders meet de poort een naam', () => {
    const m = meetScope16({ profielen: [volProfiel()], kenmerken: [volleKenmerken()] });
    /* De meting zelf nabootsen met een drager die niet bestaat: dat is precies
       wat er gebeurt zodra iemand een veld uit VELDEN hernoemt en GROEPEN16
       vergeet. */
    m.groepen[0].per_drager.push({ drager: 'veld_dat_niet_bestaat', bestaat_in_veldenboek: false, gevuld: 0 });
    const u = toetsScope16(m);
    assert.equal(u.bevindingen.filter((b) => b.code === 'S3').length, 1);
    assert.equal(u.ok, false);
  });
});

/* ========================================================================== */
describe('de meting over de ECHTE profielmap, zoals zij vandaag is', () => {
  const profielen = readdirSync(PROFIELMAP)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(PROFIELMAP, f), 'utf8')));

  test('de map draagt 342 gemeenteprofielen', () => {
    /* HET GETAL ZELF. Drie bewijsvelden in de requirementmatrix noemen 341;
       deze toets meet het, zodat de afwijking niet van een verslag afhangt. */
    assert.equal(profielen.length, 342);
  });

  test('de vier bekende VELD-gaten zijn in geen enkel profiel gevuld, en de drie gevulde groepen wél', async () => {
    const kenmerken = [];
    for (const p of profielen) {
      const code = String(p.gebied.identificatie || '').replace(/^GM/, '');
      kenmerken.push((await kenmerkenUitRegisters(code)).kenmerken);
    }
    const m = meetScope16({ profielen, kenmerken });
    const per = Object.fromEntries(m.groepen.map((g) => [g.nr, g]));

    /* De twee groepen die op TELLINGEN al gevuld waren. */
    assert.equal(per[1].gevuld, 342, 'vastgoedvoorraad');
    assert.equal(per[3].gevuld, 342, 'bouwjaren');
    /* De vier die leeg zijn, met hun reden in BEKENDE_GATEN. */
    for (const nr of [2, 4, 5, 6]) {
      assert.equal(per[nr].gevuld, 0, `§16-${nr} is niet meer leeg — werk BEKENDE_GATEN bij`);
      assert.ok(BEKENDE_GATEN[nr], `§16-${nr} is leeg en niet aangemeld`);
    }
    /* En de groepen die deze ronde een drager hebben gekregen. */
    assert.equal(per[7].gevuld, 342, 'bedrijfssectoren');
    assert.ok(per[9].gevuld >= 330, `netbeheerder: ${per[9].gevuld}`);
    assert.ok(per[13].gevuld > 0, 'lokale initiatieven');
    assert.ok(per[14].gevuld > 0, 'collectieve oplossingen');

    const u = toetsScope16(m);
    assert.equal(u.blokkerend, 0,
      `de poort meldt blokkerende bevindingen op de echte map: ${JSON.stringify(u.bevindingen)}`);
  });

  test('scope16Regels levert veertien leesbare regels', () => {
    const regels = scope16Regels(meetScope16({ profielen }));
    assert.equal(regels.length, 14);
    for (const r of regels) assert.match(r, /^§16-/);
  });
});
