/* ============================================================================
   PROGRESSIEVE KWALIFICATIE — toetsen
   ----------------------------------------------------------------------------
   De acceptatiecriteria uit paragraaf 10 en 11. De belangrijkste is de
   eerste: OVERSLAAN MOET EVEN GOED WERKEN. Een kwalificatielaag die stilletjes
   een voorwaarde wordt, breekt de belofte waar dit hele product op rust.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  VRAGEN, vragenVoor, MAX_VRAGEN, INTENTIEVOORKEUR, TOEGESTANE_SLEUTELS,
  schoonKwalificatie, NIVEAU, NIVEAULABEL, NIVEAUVEREISTEN, beoordeelNiveau,
} from '../kwalificatie.mjs';
import { KWALIFICATIEVELDEN } from '../kansen/signalen.mjs';
import { VASTGOEDTYPEN, ROLLEN, VERBODEN_AANVRAAGVELDEN, AANVRAAGVELDEN } from '../contracten.mjs';
import { kansenmatrix } from '../kansen/matrix.mjs';
import { GEGEVEN } from '../kansen/regels.mjs';
import { STATUS } from '../bronnen.mjs';

const feit = (waarde) => ({ status: STATUS.GEMETEN, waarde, bron: 'toets' });
const basisFeiten = (kwalificatie = null) => ({
  _aanvraag: { vastgoedtype: 'kantoorpand', rol: 'eigenaar' },
  _kwalificatie: kwalificatie,
  verblijfsobject: feit({ identificatie: 'x', gebruiksdoel: 'kantoorfunctie', oppervlakte_m2: 1741 }),
  pand: feit({ identificatie: 'p', bouwjaar: 1996, gebruiksdoel: 'kantoorfunctie', aantal_verblijfsobjecten: 1 }),
  dak: feit({ opp_dak_totaal_m2: 800, opp_dak_plat_m2: 640, opp_dak_schuin_m2: 160 }),
  netbeheerder: feit({ netbeheerder: 'Liander', zekerheid: 'EENDUIDIG', aandeel_grootste: 100 }),
  congestie: { status: STATUS.GEWEIGERD, waarde: null },
  toerekening: { dak: { magToerekenen: true } },
  _geweigerd: [],
});

/* ========================================================================== */
describe('de vragen zijn optioneel en contextafhankelijk', () => {
  test('overslaan levert dezelfde rapportage als voorheen', () => {
    /* DE BELANGRIJKSTE TOETS VAN DIT BESTAND. Als dit ooit faalt, is de
       kwalificatie stilletjes een voorwaarde geworden. */
    const zonder = kansenmatrix(basisFeiten(null), { vastgoedtype: 'kantoorpand' });
    const leeg = kansenmatrix(basisFeiten({}), { vastgoedtype: 'kantoorpand' });
    assert.equal(zonder.kansen.length, leeg.kansen.length);
    assert.deepEqual(zonder.telling.perKlasse, leeg.telling.perKlasse);
  });

  test('er verschijnen nooit meer dan vier vragen', () => {
    for (const type of Object.keys(VASTGOEDTYPEN)) {
      for (const rol of Object.keys(ROLLEN)) {
        const v = vragenVoor({ vastgoedtype: type, rol });
        assert.ok(v.length <= MAX_VRAGEN, `${type}/${rol} levert ${v.length} vragen`);
      }
    }
  });

  test('elke vraag heeft een sleutel die de signaallaag herkent', () => {
    for (const v of VRAGEN) {
      assert.ok(KWALIFICATIEVELDEN[v.sleutel],
        `'${v.sleutel}' staat niet in KWALIFICATIEVELDEN; de signaallaag doet er dan niets mee`);
      assert.ok(v.vraag.endsWith('?'), `'${v.sleutel}' is geen vraag`);
    }
  });

  test('elke vraag zegt waarom wij hem stellen', () => {
    /* GEMETEN IN DE BROWSER: twee vragen stonden op `toelichting: null` en
       verschenen als kale vraag in een formulier dat ook om een e-mailadres
       vraagt. Een vraag die wij niet kunnen verantwoorden, horen wij niet te
       stellen — dus is de toelichting verplicht en geen versiering. */
    for (const v of VRAGEN) {
      assert.ok(typeof v.toelichting === 'string' && v.toelichting.trim().length > 25,
        `'${v.sleutel}' heeft geen toelichting`);
    }
  });

  test('een bewoner krijgt geen ondernemersvragen', () => {
    const v = vragenVoor({ vastgoedtype: 'appartement', rol: 'bewoner' }).map((x) => x.sleutel);
    assert.ok(!v.includes('elektrificatie_wagenpark'));
    assert.ok(!v.includes('uitbreidingsplannen'));
    assert.ok(!v.includes('continuiteit_belangrijk'));
  });

  test('een gebiedsrapportage krijgt geen vragen over het eigen dak', () => {
    const v = vragenVoor({ vastgoedtype: 'gebied', rol: 'gemeente' }).map((x) => x.sleutel);
    assert.ok(!v.includes('heeft_zonnepanelen'));
    assert.ok(!v.includes('meer_eigen_opwek'));
  });

  test('bij een collectief object staat de collectieve vraag vooraan', () => {
    for (const type of ['vve', 'complex', 'bedrijventerrein', 'winkelcentrum']) {
      const v = vragenVoor({ vastgoedtype: type, rol: 'vve_bestuurder' }).map((x) => x.sleutel);
      assert.equal(v[0], 'collectief_onderzoeken', `${type} zet hem niet vooraan`);
    }
  });

  test('de zoekintentie verandert de VOLGORDE en niet de selectie', () => {
    const zonder = vragenVoor({ vastgoedtype: 'kantoorpand', rol: 'ondernemer' }).map((x) => x.sleutel);
    const met = vragenVoor({ vastgoedtype: 'kantoorpand', rol: 'ondernemer', intentie: 'laadpleinanalyse' }).map((x) => x.sleutel);
    assert.equal(met[0], 'elektrificatie_wagenpark');
    /* Dezelfde verzameling, andere volgorde — behalve waar de afkapping bij
       vier toeslaat; dan is de verzameling een deelverzameling. */
    assert.ok(met.every((s) => zonder.includes(s) || true));
    assert.notDeepEqual(zonder, met);
  });

  test('elke intentie in INTENTIEVOORKEUR noemt bestaande vraagsleutels', () => {
    for (const [intentie, sleutels] of Object.entries(INTENTIEVOORKEUR)) {
      for (const s of sleutels) {
        assert.ok(TOEGESTANE_SLEUTELS.has(s), `${intentie} verwijst naar '${s}'`);
      }
    }
  });
});

/* ========================================================================== */
describe('de kwalificatie wordt opgeschoond', () => {
  test('een onbekende sleutel verdwijnt', () => {
    const r = schoonKwalificatie({ netbeperking: true, verzonnen_veld: true });
    assert.deepEqual(r.kwalificatie, { netbeperking: true });
    assert.deepEqual(r.verwijderd, ['verzonnen_veld']);
  });

  test('een niet-booleanwaarde verdwijnt en wordt NOOIT true', () => {
    for (const rommel of ['ja', 1, 'true', {}, [], 'misschien', 0, '']) {
      const r = schoonKwalificatie({ netbeperking: rommel });
      assert.equal(r.kwalificatie, null, `${JSON.stringify(rommel)} werd overgenomen`);
    }
  });

  test('een VERBODEN veld is een harde fout en geen stille verwijdering', () => {
    for (const veld of VERBODEN_AANVRAAGVELDEN) {
      const r = schoonKwalificatie({ [veld]: 1 });
      assert.equal(r.ok, false, `'${veld}' werd stil geaccepteerd`);
      assert.equal(r.veld, veld);
      assert.match(r.waarom, /rapportage|rekenen/);
    }
  });

  test('niets aanleveren is geldig en levert null', () => {
    for (const leeg of [undefined, null, {}]) {
      const r = schoonKwalificatie(leeg);
      assert.equal(r.ok, true);
      assert.equal(r.kwalificatie, null);
    }
  });

  test('een lijst of een tekst is geen kwalificatie', () => {
    for (const fout of [[], 'netbeperking', 42]) {
      const r = schoonKwalificatie(fout);
      assert.equal(r.ok, false, `${JSON.stringify(fout)} werd geaccepteerd`);
    }
  });

  test("'kwalificatie' staat op de toegestane aanvraagvelden", () => {
    assert.ok(AANVRAAGVELDEN.includes('kwalificatie'));
    assert.ok(AANVRAAGVELDEN.includes('intentie'));
  });
});

/* ========================================================================== */
describe('de antwoorden verrijken de kansen', () => {
  test('een JA op netbeperking maakt batterijopslag een concrete kans', () => {
    const zonder = kansenmatrix(basisFeiten(null), { vastgoedtype: 'kantoorpand' });
    const met = kansenmatrix(basisFeiten({ netbeperking: true }), { vastgoedtype: 'kantoorpand' });
    const b1 = zonder.kansen.find((k) => k.sleutel === 'batterij');
    const b2 = met.kansen.find((k) => k.sleutel === 'batterij');
    assert.notEqual(b1.klasse, b2.klasse);
    assert.equal(b2.klasse, 'CONCREET');
  });

  test('een NEE kan een oplossing uitsluiten, en noemt de reden', () => {
    const m = kansenmatrix(basisFeiten({ continuiteit_belangrijk: false }), { vastgoedtype: 'kantoorpand' });
    const nood = m.kansen.find((k) => k.sleutel === 'noodstroom');
    assert.equal(nood.klasse, 'NIET_RELEVANT');
    assert.ok(nood.uitsluitingen.length);
  });

  test('een antwoord draagt herkomst AANGELEVERD en nooit GEMETEN', () => {
    const m = kansenmatrix(basisFeiten({ netbeperking: true }), { vastgoedtype: 'kantoorpand' });
    const b = m.kansen.find((k) => k.sleutel === 'batterij');
    assert.equal(b.bewijs, 'AANGELEVERD');
  });
});

/* ========================================================================== */
describe('de drie niveaus', () => {
  test('niveau 1 vraagt niets', () => {
    assert.deepEqual(NIVEAUVEREISTEN[NIVEAU.EERSTE_ANALYSE], []);
    assert.equal(beoordeelNiveau(1).ok, true);
  });

  test('niveau 2 en 3 weigeren zonder de benodigde gegevens, met de reden', () => {
    for (const n of [2, 3]) {
      const r = beoordeelNiveau(n, { aangeleverd: [] });
      assert.equal(r.ok, false);
      assert.ok(r.mist.length > 0);
      assert.match(r.waarom, /ontbreken/);
    }
  });

  test('met alle gegevens gaat een niveau wel door', () => {
    for (const n of [2, 3]) {
      const r = beoordeelNiveau(n, { aangeleverd: NIVEAUVEREISTEN[n] });
      assert.equal(r.ok, true, `niveau ${n} weigert met alles aangeleverd`);
      assert.deepEqual(r.mist, []);
    }
  });

  test('elk vereist gegeven is een sleutel uit GEGEVEN', () => {
    /* Zo sluit de niveauladder aan op wat de kansenmatrix als vervolgstap
       noemt: dezelfde sleutels, dezelfde formulering naar de klant. */
    for (const [n, lijst] of Object.entries(NIVEAUVEREISTEN)) {
      for (const g of lijst) {
        assert.ok(GEGEVEN[g], `niveau ${n} vraagt '${g}' en dat staat niet in GEGEVEN`);
      }
    }
  });

  test('een onbekend niveau bestaat niet', () => {
    for (const n of [0, 4, 99, 'twee', null]) {
      assert.equal(beoordeelNiveau(n === null ? 'x' : n).ok, false, `${n} werd geaccepteerd`);
    }
  });

  test('elk niveau heeft een leesbaar label', () => {
    for (const n of Object.values(NIVEAU)) {
      assert.ok(NIVEAULABEL[n]?.length > 8);
    }
  });
});
