/* ============================================================================
   TOETSEN — DE RAPPORTAGEDEKKING IS GEMETEN EN NA TE REKENEN
   ----------------------------------------------------------------------------
   De poort P4 rust volledig op `data/dekking.json`. Een bestand met getallen
   die niemand meer kan narekenen, is geen meting maar een bewering. Daarom
   bouwt `verifieer()` elke gemeten rapportage opnieuw op uit haar momentopname
   — zonder netwerk — en legt de uitkomst naast wat er in het bestand staat.

   Deze toets raakt het netwerk NIET.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import {
  WORTEL, DEKKINGSPAD, MEETGEVALLEN, dekking, dekkingVoor, moduleIsGereed, verifieer,
} from '../dekking.mjs';
import { MODULES, MODULESTATUS } from '../../../rapport/modules.mjs';

test('de dekkingsmeting bestaat en noemt waarmee zij is gemeten', () => {
  const d = dekking();
  assert.ok(d._gemeten_op, 'geen meetdatum');
  assert.match(d._gemeten_met, /scripts\/rapport\/engine\.mjs/);
  assert.equal(typeof d._externe_verzoeken_totaal, 'number');
  assert.ok(Array.isArray(d._hosts) && d._hosts.length > 0, 'geen hosts vastgelegd');
});

test('elk meetgeval staat in het bestand, en elke regel hoort bij een meetgeval', () => {
  const d = dekking();
  const sleutels = new Set(MEETGEVALLEN.map((g) => g.sleutel));
  for (const g of MEETGEVALLEN) {
    assert.ok(d.per_entiteit[g.entiteit], `entiteit ${g.entiteit} is niet gemeten`);
  }
  for (const [entiteit, rij] of Object.entries(d.per_entiteit)) {
    assert.ok(sleutels.has(rij.meetgeval), `${entiteit} verwijst naar een onbekend meetgeval`);
    assert.ok(rij.waarom_dit_geval && rij.waarom_dit_geval.length > 30,
      `${entiteit} legt niet uit waarom dit geval is gekozen`);
  }
});

test('elke regel draagt het bereikvoorbehoud: één geval is geen garantie per adres', () => {
  for (const [entiteit, rij] of Object.entries(dekking().per_entiteit)) {
    assert.match(rij.bereik, /niet dat elk adres of elke gemeente een rapport oplevert/,
      `${entiteit} draagt het voorbehoud niet`);
  }
});

test('DE WEIGERING IS GEMETEN: portefeuille levert ONVOLDOENDE_DATA met een reden', () => {
  const d = dekkingVoor('portefeuille');
  assert.equal(d.status, 'ONVOLDOENDE_DATA');
  assert.match(d.waarom, /objectlijst/);
  assert.deepEqual(d.gereed, []);
  assert.equal(d.externe_verzoeken, 0, 'deze weigering hoort geen netwerkverkeer te kosten');
});

test('pand en gebied leveren GEREED met de minimumset erin', () => {
  const minimum = MODULES.filter((m) => m.minimumset).map((m) => m.sleutel);
  assert.ok(minimum.length >= 2, 'de minimumset is leeg; dan meet deze toets niets');
  for (const e of ['pand', 'gebied']) {
    const d = dekkingVoor(e);
    assert.equal(d.status, 'GEREED', `${e} is niet GEREED`);
    for (const m of minimum) {
      assert.ok(d.gereed.includes(m), `${e}: de minimummodule ${m} werd niet GEREED`);
    }
  }
});

test('een niet-gemeten entiteit levert null en geen standaardwaarde', () => {
  assert.equal(dekkingVoor('verblijfsobject'), null);
  assert.equal(dekkingVoor('bestaat-niet'), null);
  assert.equal(moduleIsGereed('verblijfsobject', 'netbeheerder'), false);
});

test('moduleIsGereed antwoordt alleen ja op een module die werkelijk GEREED werd', () => {
  assert.equal(moduleIsGereed('pand', 'netbeheerder'), true);
  assert.equal(moduleIsGereed('pand', 'portefeuille'), false);
  assert.equal(moduleIsGereed('gebied', 'gebied'), true);
  assert.equal(moduleIsGereed('gebied', 'dak'), false, 'een gebied heeft geen dak');
});

test('elke genoemde modulesleutel bestaat werkelijk in modules.mjs', () => {
  const sleutels = new Set(MODULES.map((m) => m.sleutel));
  for (const [entiteit, rij] of Object.entries(dekking().per_entiteit)) {
    for (const lijst of ['gereed', 'leeg', 'geweigerd', 'niet_relevant']) {
      for (const m of rij[lijst] || []) {
        assert.ok(sleutels.has(m), `${entiteit}.${lijst}: '${m}' is geen module`);
      }
    }
  }
});

test('de statussen in het bestand zijn de statussen die de motor kent', () => {
  const geldig = new Set(Object.values(MODULESTATUS));
  assert.ok(geldig.has('GEREED') && geldig.has('LEEG'));
  for (const rij of Object.values(dekking().per_entiteit)) {
    assert.ok(['GEREED', 'ONVOLDOENDE_DATA'].includes(rij.status), `onbekende status ${rij.status}`);
  }
});

test('elke momentopname staat op schijf en hoort bij haar dataversie', () => {
  for (const [entiteit, rij] of Object.entries(dekking().per_entiteit)) {
    assert.ok(rij.momentopname, `${entiteit} heeft geen momentopname`);
    assert.ok(existsSync(join(WORTEL, rij.momentopname)), `${rij.momentopname} ontbreekt`);
    assert.ok(rij.momentopname.endsWith(`${rij.dataversie}.json`),
      `${entiteit}: de momentopname heet niet naar haar dataversie`);
  }
});

test('ELKE GEMETEN RAPPORTAGE IS ZONDER NETWERK TE HERBOUWEN EN KLOPT MET HET BESTAND', () => {
  const v = verifieer();
  for (const r of v.regels) {
    assert.equal(r.uitslag, 'PASS', `${r.entiteit}: ${r.waarom}`);
  }
  assert.equal(v.ok, true);
  assert.equal(v.regels.length, Object.keys(dekking().per_entiteit).length);
});

test('het dekkingsbestand staat in het eigen pad en niet in een gedeelde map', () => {
  assert.match(DEKKINGSPAD.replace(WORTEL, ''), /^\/scripts\/seo\/pseo\/data\/dekking\.json$/);
});
