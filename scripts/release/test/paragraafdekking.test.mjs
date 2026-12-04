/* ============================================================================
   TOETS — DE DEKKINGSCONTROLE HEEFT DE OPDRACHT ALS NOEMER, EN KAN ROOD
   ----------------------------------------------------------------------------
     node --test scripts/release/test/paragraafdekking.test.mjs

   HET GAT, EN HET IS DE STRUCTURELE OORZAAK VAN EEN ANDER GAT. Er was geen
   enkele controle van de requirementmatrix tegen de paragraaflijst van de
   opdracht. `valideer.mjs` valideert de VORM van de elf velden van §6;
   `matrix.test.mjs` valideert de interne consistentie. Beide nemen de matrix
   als noemer. Daardoor kon §59 Deploymentvoorbereiding volledig wegvallen —
   geen id, geen acceptatiecriterium, geen status, geen testbewijs — zonder
   dat één toets rood werd.

   DEZE TOETS DOET TWEE DINGEN, EN HET TWEEDE IS HET BELANGRIJKSTE.

   1 · Zij meet of de POORT werkt, op een wegwerpopdracht en een
       wegwerpmatrix. Een paragraaf die in geen van de drie toestanden valt,
       moet ONTBREEKT opleveren; een uitzondering voor een paragraaf die niet
       bestaat, moet een bevinding zijn; een document dat wordt belooft maar
       niet bestaat, ook.

   2 · Zij legt de ECHTE uitkomst vast als RATCHET en niet als anker. De
       verzameling ongedekte paragrafen mag KRIMPEN en niet GROEIEN. Dat is
       met opzet een andere vorm dan een vast getal: een vast getal zou rood
       worden zodra iemand de matrix REPAREERT, en dan is de toets van
       vangnet een anker geworden — dat is in deze ronde al één keer gebeurd.
       `requirements.mjs` valt buiten het eigendom van deze werkstroom, dus de
       reparatie zelf hoort elders; het getal mag hier alleen niet stil
       groter worden.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  meet, paragrafenUitOpdracht, paragrafenUitMatrix,
  UITVOERINGSREGELS, BUITEN_DE_MATRIX, TOESTAND,
} from '../paragraafdekking.mjs';

/* ----------------------------------------------------------------------------
   DE BASISLIJN — gemeten in deze werkboom, met de reden per paragraaf
   ----------------------------------------------------------------------------
   Deze drie paragrafen hebben GEEN requirement in `requirements.mjs` en geen
   document dat hen afdekt. Dat is een bevinding en geen toestemming; zij
   staan hier zodat een VIERDE niet stil kan bijkomen.
-------------------------------------------------------------------------- */
export const BASISLIJN_ONGEDEKT = Object.freeze({
  35: 'Automatische actualisatie — AUT-01 dekt §34 en AUT-02 dekt §36; §35 valt ertussenuit',
  45: 'Repositorybeveiliging — de classificatie bestaat nu als code '
    + '(scripts/release/classificatie.mjs, releasebranch-controle 10), maar nog niet als requirement',
  59: 'Deploymentvoorbereiding — het onderdeel bestaat als document (releaseplan.md) '
    + 'maar niet als eis met een acceptatiecriterium',
});

/* ========================================================================== */
describe('de noemer komt uit de opdracht en niet uit de matrix', () => {
  test('de opdracht levert een paragraaflijst — anders meet deze poort niets', () => {
    const o = paragrafenUitOpdracht();
    assert.equal(o.ok, true, o.waarom);
    assert.ok(o.paragrafen.length > 50,
      `${o.paragrafen.length} paragrafen gelezen; dat is te weinig voor deze opdracht`);
  });

  test('de paragraafnummers zijn uniek — een dubbele halveert de noemer stil', () => {
    const o = paragrafenUitOpdracht();
    const nrs = o.paragrafen.map((p) => p.nr);
    assert.equal(new Set(nrs).size, nrs.length);
  });

  test('de matrix levert requirementblokken met een herkomst', () => {
    const m = paragrafenUitMatrix();
    assert.equal(m.ok, true, m.waarom);
    assert.ok(m.blokken > 20, `${m.blokken} blokken gelezen; dan is de vergelijking leeg`);
    assert.ok(m.perParagraaf.size > 20, `${m.perParagraaf.size} paragrafen genoemd`);
  });

  test('een ontbrekende opdracht is NIET GEMETEN en geen volledige dekking', () => {
    const r = meet({ opdracht: join(tmpdir(), 'een-opdracht-die-niet-bestaat.md') });
    assert.equal(r.ok, false);
    assert.ok(r.waarom.length > 0);
  });

  test('een ontbrekende matrix is NIET GEMETEN', () => {
    const r = meet({ matrix: join(tmpdir(), 'een-matrix-die-niet-bestaat.mjs') });
    assert.equal(r.ok, false);
    assert.ok(r.waarom.length > 0);
  });
});

/* ========================================================================== */
describe('elke paragraaf valt in precies één toestand', () => {
  test('geen paragraaf blijft zonder toestand', () => {
    const r = meet();
    for (const p of r.paragrafen) {
      assert.ok(Object.values(TOESTAND).includes(p.toestand),
        `§${p.nr} draagt toestand '${p.toestand}'`);
    }
  });

  test('de som van de toestanden is het aantal paragrafen', () => {
    const r = meet();
    const som = Object.values(r.per_toestand).reduce((t, n) => t + n, 0);
    assert.equal(som, r.totaal, 'een paragraaf telt twee keer of nul keer mee');
  });

  test('elke uitvoeringsregel draagt een leesbare reden', () => {
    for (const [nr, reden] of Object.entries(UITVOERINGSREGELS)) {
      assert.ok(String(reden).length > 20, `§${nr} draagt geen leesbare reden`);
    }
  });

  test('elke oplevering buiten de matrix draagt een reden EN een bestaand pad', () => {
    const r = meet();
    for (const [nr, b] of Object.entries(BUITEN_DE_MATRIX)) {
      assert.ok(String(b.reden).length > 20, `§${nr} draagt geen leesbare reden`);
      assert.ok(String(b.pad).includes('/'), `§${nr} noemt geen pad`);
    }
    assert.deepEqual(r.pad_ontbreekt, [],
      `een belofte zonder bestand: ${r.pad_ontbreekt.join(' | ')}`);
  });

  test('geen uitzondering geldt voor een paragraaf die de opdracht niet heeft', () => {
    const r = meet();
    assert.deepEqual(r.uitzondering_zonder_paragraaf, [],
      `dode uitzonderingen: §${r.uitzondering_zonder_paragraaf.join(', §')}`);
  });

  test('de matrix noemt geen paragraaf die de opdracht niet heeft', () => {
    const r = meet();
    assert.deepEqual(r.matrix_noemt_onbekende_paragraaf, [],
      `de matrix verwijst naar §${r.matrix_noemt_onbekende_paragraaf.join(', §')}, `
      + 'en die paragrafen staan niet in de opdracht');
  });
});

/* ========================================================================== */
describe('de RATCHET — de ongedekte verzameling mag krimpen en niet groeien', () => {
  test('elke ongedekte paragraaf staat in de basislijn, met zijn reden', () => {
    const r = meet();
    const nieuw = r.ontbrekende_nummers.filter((n) => !Object.hasOwn(BASISLIJN_ONGEDEKT, n));
    assert.deepEqual(nieuw, [],
      `§${nieuw.join(', §')} valt buiten elke dekking en stond nog niet in de basislijn. `
      + 'Of de paragraaf krijgt een requirement, of zij krijgt hier een reden — '
      + 'maar niet stil niets.');
  });

  test('de basislijn is niet leeg — anders bewijst de ratchet niets', () => {
    /* VALKUIL 8: een toets die nul keer treft, meet niets. Zolang de drie
       paragrafen van de basislijn er zijn, is deze ratchet aantoonbaar
       werkzaam. Zijn zij alle drie gerepareerd, dan hoort de basislijn leeg
       te zijn en vangt de toets hierboven elke terugval. */
    const r = meet();
    assert.ok(Object.keys(BASISLIJN_ONGEDEKT).length > 0 || r.ok,
      'de basislijn is leeg terwijl de dekking niet volledig is');
  });

  test('elke basislijnregel draagt een reden', () => {
    for (const [nr, reden] of Object.entries(BASISLIJN_ONGEDEKT)) {
      assert.ok(String(reden).length > 30, `§${nr} staat in de basislijn zonder reden`);
    }
  });

  test('de basislijn draagt geen paragraaf die inmiddels WEL gedekt is', () => {
    /* VALKUIL 10, de omgekeerde kant: een basislijn die niet krimpt, verbergt
       dat er iets is gerepareerd. Deze assertie dwingt dat af. */
    const r = meet();
    const overbodig = Object.keys(BASISLIJN_ONGEDEKT).map(Number)
      .filter((n) => !r.ontbrekende_nummers.includes(n));
    assert.deepEqual(overbodig, [],
      `§${overbodig.join(', §')} staat in de basislijn maar is inmiddels gedekt; haal hem eruit`);
  });

  test('§59 staat erin — dat is het gat waar deze poort voor is gemaakt', () => {
    const r = meet();
    const p = r.paragrafen.find((x) => x.nr === 59);
    assert.ok(p, '§59 staat niet in de opdracht; dan is de aanleiding verdwenen');
    assert.equal(p.toestand, TOESTAND.ONTBREEKT,
      '§59 is gedekt; haal hem uit de basislijn van deze toets');
  });
});

/* ========================================================================== */
describe('de poort KAN rood worden, gemeten op een wegwerpopdracht', () => {
  /** Een wegwerpopdracht en wegwerpmatrix in een tijdelijke map. */
  function bouw({ paragrafen, herkomsten }) {
    const map = mkdtempSync(join(tmpdir(), 'vibe-dekking-'));
    mkdirSync(join(map, 'docs'), { recursive: true });
    const opdracht = join(map, 'docs', 'opdracht.md');
    writeFileSync(opdracht, paragrafen.map((p) => `## ${p.nr}. ${p.titel}\n\nIets.\n`).join('\n'));
    const matrix = join(map, 'docs', 'requirements.mjs');
    writeFileSync(matrix, `export const REQUIREMENTS = [\n${
      herkomsten.map((h, i) => `  { id: 'X-0${i + 1}', herkomst: '${h}' },`).join('\n')
    }\n];\n`);
    return { map, opdracht, matrix };
  }

  test('een paragraaf zonder requirement en zonder reden levert ONTBREEKT', () => {
    const b = bouw({
      paragrafen: [{ nr: 10, titel: 'Wel gedekt' }, { nr: 11, titel: 'Niet gedekt' }],
      herkomsten: ['FC §10'],
    });
    try {
      const r = meet({ opdracht: b.opdracht, matrix: b.matrix, wortel: b.map, uitvoeringsregels: {}, buitenDeMatrix: {} });
      assert.equal(r.ok, false);
      assert.deepEqual(r.ontbrekende_nummers, [11]);
      assert.equal(r.per_toestand[TOESTAND.IN_MATRIX], 1);
    } finally { rmSync(b.map, { recursive: true, force: true }); }
  });

  test('een paragraaf die de matrix WEL noemt, is gedekt — anders meet de poort niets', () => {
    const b = bouw({
      paragrafen: [{ nr: 10, titel: 'Gedekt' }],
      herkomsten: ['FC §10'],
    });
    try {
      const r = meet({ opdracht: b.opdracht, matrix: b.matrix, wortel: b.map, uitvoeringsregels: {}, buitenDeMatrix: {} });
      assert.equal(r.ok, true, `onverwacht rood: ${JSON.stringify(r.ontbreekt)}`);
      assert.deepEqual(r.paragrafen[0].requirements, ['X-01']);
    } finally { rmSync(b.map, { recursive: true, force: true }); }
  });

  test('twee requirements op één paragraaf worden beide genoemd', () => {
    const b = bouw({
      paragrafen: [{ nr: 10, titel: 'Gedekt' }],
      herkomsten: ['FC §10', 'FC §10 + §11'],
    });
    try {
      const r = meet({ opdracht: b.opdracht, matrix: b.matrix, wortel: b.map, uitvoeringsregels: {}, buitenDeMatrix: {} });
      assert.deepEqual(r.paragrafen[0].requirements, ['X-01', 'X-02']);
      /* En §11 bestaat niet in deze wegwerpopdracht, dus de matrix noemt een
         onbekende paragraaf. Dat is een eigen bevinding. */
      assert.deepEqual(r.matrix_noemt_onbekende_paragraaf, [11]);
      assert.equal(r.ok, false);
    } finally { rmSync(b.map, { recursive: true, force: true }); }
  });

  test('een dubbele paragraafkop is NIET GEMETEN en geen halve noemer', () => {
    const b = bouw({
      paragrafen: [{ nr: 10, titel: 'Een' }, { nr: 10, titel: 'Twee' }],
      herkomsten: ['FC §10'],
    });
    try {
      const r = meet({ opdracht: b.opdracht, matrix: b.matrix, wortel: b.map, uitvoeringsregels: {}, buitenDeMatrix: {} });
      assert.equal(r.ok, false);
      assert.match(r.waarom, /dubbele paragraafnummers/);
    } finally { rmSync(b.map, { recursive: true, force: true }); }
  });

  test('een matrix zonder enkel blok is NIET GEMETEN en geen nuldekking', () => {
    const b = bouw({ paragrafen: [{ nr: 10, titel: 'Een' }], herkomsten: [] });
    try {
      const r = meet({ opdracht: b.opdracht, matrix: b.matrix, wortel: b.map, uitvoeringsregels: {}, buitenDeMatrix: {} });
      assert.equal(r.ok, false);
      assert.match(r.waarom, /requirementblok/);
    } finally { rmSync(b.map, { recursive: true, force: true }); }
  });
});
