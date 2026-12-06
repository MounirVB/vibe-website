/* ============================================================================
   TOETSEN · HET GEBIEDSPROFIEL VOEDT DE KWALIFICATIE (DATA-02, G-8abea20e)
   ----------------------------------------------------------------------------
   HET GAT. *"De gebiedsprofielen voeden SEO noch Commercial Intelligence,
   hoewel §14 en de acceptatie van DATA-02 dat eisen. voorSeo() heeft inmiddels
   wél een SEO-aanroeper, maar de kwalificatielaag kent het gebiedsprofiel
   niet."*

   WAT HIER WORDT BEWAAKT, EN WAAROM JUIST DIT.

   1. REGEL 1 VAN `kwalificatie.mjs` BLIJFT STAAN: zonder profiel is de
      uitkomst ONVERANDERD. Een nieuwe laag die de bestaande weg verschuift, is
      een regressie en geen verrijking.
   2. HET PROFIEL VERSCHUIFT ALLEEN DE VOLGORDE en nooit de SELECTIE. Dat is de
      structurele grens die voorkomt dat een gemeentelijk gemiddelde een
      uitspraak over één pand wordt — dezelfde fout die de bedrijvendichtheid
      in kansen/regels.mjs heeft gekost.
   3. DRIETALLIG. Een veld dat niet gemeten is, geeft `null` en sorteert niet.
      Zonder die regel zou een ontbrekende congestiestand als "geen congestie"
      lezen.
   4. DE ZOEKINTENTIE GAAT VOOR HET PROFIEL. Wat de bezoeker zelf aanklikte, is
      sterker bewijs dan een gemiddelde over 93.277 panden.

   GEEN AANTAL EN GEEN VINDPLAATS GEPIND. De getallen komen uit de profielen op
   schijf en worden AFGEDRUKT; er staat geen enkel verwacht aantal in een
   assertie. Waar een vast getal nodig is om een drempel te toetsen, wordt het
   profiel in deze toets GEBOUWD en niet gelezen.

   NUL NETWERKVERZOEKEN.
   ========================================================================== */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  vragenVoor, profielsignalen, profielvoorkeur, PROFIELVOORKEUR, VRAGEN,
  BOUWJAARGRENS_SLECHT_GEISOLEERD, AANDEEL_OUDE_VOORRAAD, ZON_PER_PAND_LAAG,
} from '../kwalificatie.mjs';
import { VASTGOEDTYPEN } from '../contracten.mjs';
import { lees as leesProfiel } from '../gebiedsprofielen/opslag.mjs';
import { voorRapportage } from '../gebiedsprofielen/profiel.mjs';
import { maakGebied } from '../gebieden/entiteiten.mjs';

/** De vragen die `wanneer()` bij dit vastgoedtype TOELAAT — alle, niet de top vier. */
function toegelaten(vastgoedtype, rol = null) {
  const t = VASTGOEDTYPEN[vastgoedtype] || null;
  const ctx = {
    vastgoedtype,
    entiteit: t?.entiteit ?? null,
    collectief: t?.collectief ?? null,
    rol,
  };
  return new Set(VRAGEN.filter((v) => {
    try { return Boolean(v.wanneer(ctx)); } catch { return false; }
  }).map((v) => v.sleutel));
}

/* Een profielprojectie zoals `voorRapportage()` haar oplevert, met alleen de
   velden die deze laag leest. De VORM komt uit een echt profiel op schijf —
   zie de laatste suite, die de twee naast elkaar legt. */
const projectie = ({
  panden = 100000, oud = 0, nieuw = 0, installaties = null, kenmerken = null,
  nietGemeten = null, gelezen = undefined, waaromLeeg = undefined,
} = {}) => ({
  panden_totaal: panden,
  bouwjaar: {
    klassen: [
      { sleutel: 'tot 1945', label: 'tot 1945', panden: oud },
      { sleutel: '1992–2005', label: '1992–2005', panden: nieuw },
    ],
  },
  zon: installaties === null ? {} : {
    sporten: [{
      trap: 'DAADWERKELIJK_GEINSTALLEERD',
      noemer: { geteld: installaties, van: installaties, soort: 'INSTALLATIE' },
      let_op: 'de noemer is een INSTALLATIE en geen pand',
    }],
  },
  ...(kenmerken ? { kenmerken } : {}),
  ...(nietGemeten ? { kenmerken_niet_gemeten: nietGemeten } : {}),
  ...(gelezen === undefined ? {} : { kenmerken_gelezen: gelezen }),
  ...(waaromLeeg === undefined ? {} : { kenmerken_waarom_leeg: waaromLeeg }),
});

describe('zonder profiel verandert er niets', () => {
  test('dezelfde vragen in dezelfde orde, voor elk vastgoedtype en elke intentie', () => {
    /* DE TEGENPROEF OP DE HELE LAAG. Zou `vragenVoor()` ook zonder profiel
       anders gaan sorteren, dan is regel 1 van kwalificatie.mjs gebroken. */
    for (const type of ['bedrijfspand', 'gebied', 'vve', 'woning', 'portefeuille']) {
      for (const intentie of [null, 'laadpleinanalyse', 'zonpotentieel']) {
        const a = vragenVoor({ vastgoedtype: type, intentie });
        const b = vragenVoor({ vastgoedtype: type, intentie, gebiedsprofiel: null });
        assert.deepEqual(b, a, `${type}/${intentie}: een leeg profiel mag niets verschuiven`);
      }
    }
  });

  test('een profiel zonder leesbare velden verschuift ook niets', () => {
    const a = vragenVoor({ vastgoedtype: 'bedrijfspand' });
    for (const leeg of [{}, { waarde: null }, { bouwjaar: {} }, 'geen object', 7]) {
      assert.deepEqual(
        vragenVoor({ vastgoedtype: 'bedrijfspand', gebiedsprofiel: leeg }), a,
        `${JSON.stringify(leeg)} draagt geen gemeten signaal en mag niets verschuiven`,
      );
    }
  });
});

describe('de signalen zijn drietallig', () => {
  test('zonder bouwjaarklassen is de oude voorraad NIET GEMETEN', () => {
    const { signalen } = profielsignalen({ panden_totaal: 1000 });
    assert.equal(signalen.oude_voorraad, null);
  });

  test('zonder zontrap is de zondichtheid NIET GEMETEN', () => {
    const { signalen } = profielsignalen(projectie({ oud: 10, nieuw: 10 }));
    assert.equal(signalen.lage_zondichtheid, null);
  });

  test('een niet-gelezen congestieregister is NIET GEMETEN en niet "geen congestie"', () => {
    const { signalen } = profielsignalen(projectie({
      nietGemeten: [{ sleutel: 'netcongestie', register_niet_gelezen: true, waarom: 'geen voorraad' }],
    }));
    assert.equal(signalen.netcongestie_gemeten, null);
  });

  test('een GELEZEN register zonder stand voor dit gebied is wél een gemeten "nee"', () => {
    const { signalen } = profielsignalen(projectie({ kenmerken: [], gelezen: true }));
    assert.equal(signalen.netcongestie_gemeten, false);
  });

  test('een profiel dat NOOIT verrijkt is, draagt óók een lege kenmerkenlijst — en die is NIET GEMETEN', () => {
    /* DE VAL DIE DEZE TOETS BEWAAKT, is in deze ronde gemeten op het bewaarde
       profiel van GM0202: `kenmerken []` MET `kenmerken_gelezen false`, en
       `kenmerken_waarom_leeg` zegt er letterlijk bij "er is hier niets
       gelezen". Op de lege LIJST sorteren maakte daarvan een gemeten "geen
       congestie". `kenmerken_gelezen` is het enige veld dat het verschil
       draagt. */
    const uit = profielsignalen(projectie({
      kenmerken: [], gelezen: false, waaromLeeg: 'dit profiel is niet verrijkt met de §16-kenmerken',
    }));
    assert.equal(uit.signalen.netcongestie_gemeten, null);
    assert.match(uit.gemeten.netcongestie_gemeten.waarom, /niet verrijkt/);
  });

  test('een stand op §16-10 is een gemeten "ja"', () => {
    const { signalen, gemeten } = profielsignalen(projectie({
      gelezen: true,
      kenmerken: [{ veld16: 10, sleutel: 'netcongestie', bron: 'Capaciteitskaart', waarde: { zekerheid: 'EENDUIDIG', voedingsgebieden: [{}, {}] } }],
    }));
    assert.equal(signalen.netcongestie_gemeten, true);
    assert.equal(gemeten.netcongestie_gemeten.voedingsgebieden, 2);
  });
});

describe('de drempels werken aan beide kanten', () => {
  test('de bouwjaargrens wordt uit de klassesleutel gelezen, op het BOVENSTE jaartal', () => {
    /* '1975–1991' valt heel onder 1992 en '1992–2005' niet. Op het EERSTE
       jaartal sorteren zou die tweede klasse er stil bij rekenen. */
    const { signalen, gemeten } = profielsignalen({
      panden_totaal: 100,
      bouwjaar: {
        klassen: [
          { sleutel: '1975–1991', panden: 60 },
          { sleutel: '1992–2005', panden: 40 },
        ],
      },
    });
    assert.equal(signalen.oude_voorraad, true);
    assert.equal(gemeten.oude_voorraad.panden_voor_grens, 60);
    assert.equal(gemeten.oude_voorraad.grens, BOUWJAARGRENS_SLECHT_GEISOLEERD);
  });

  test('onder de drempel is de uitslag false en niet null', () => {
    const { signalen } = profielsignalen(projectie({ oud: 10, nieuw: 90 }));
    assert.equal(signalen.oude_voorraad, false);
    assert.ok(AANDEEL_OUDE_VOORRAAD > 0.1 && AANDEEL_OUDE_VOORRAAD < 1);
  });

  test('een klasse zonder leesbaar jaartal valt buiten de noemer', () => {
    const { gemeten } = profielsignalen({
      panden_totaal: 100,
      bouwjaar: { klassen: [{ sleutel: 'tot 1945', panden: 60 }, { sleutel: 'onbekend', panden: 40 }] },
    });
    assert.equal(gemeten.oude_voorraad.panden_geteld, 60);
    assert.equal(gemeten.oude_voorraad.panden_zonder_leesbare_klasse, 40);
  });

  test('de zondichtheid wordt per PAND geteld en de waarschuwing over de noemer reist mee', () => {
    const laag = profielsignalen(projectie({ panden: 1000, installaties: Math.floor(ZON_PER_PAND_LAAG * 1000) - 1 }));
    const hoog = profielsignalen(projectie({ panden: 1000, installaties: Math.ceil(ZON_PER_PAND_LAAG * 1000) + 1 }));
    assert.equal(laag.signalen.lage_zondichtheid, true);
    assert.equal(hoog.signalen.lage_zondichtheid, false);
    assert.match(laag.gemeten.lage_zondichtheid.let_op, /INSTALLATIE en geen pand/);
  });

  test('nul panden geeft geen deling door nul maar NIET GEMETEN', () => {
    const { signalen } = profielsignalen(projectie({ panden: 0, installaties: 5 }));
    assert.equal(signalen.lage_zondichtheid, null);
  });
});

describe('het profiel verschuift de ORDE en nooit de SELECTIE', () => {
  test('de verzameling vragen blijft gelijk, hoe het profiel ook staat', () => {
    const standen = [
      projectie({ oud: 90, nieuw: 10, installaties: 10 }),
      projectie({ oud: 10, nieuw: 90, installaties: 900 }),
      projectie({ oud: 90, nieuw: 10, installaties: 10, gelezen: true, kenmerken: [{ veld16: 10, waarde: {} }] }),
    ];
    /* DE MAATSTAF IS DE TOEGELATEN VERZAMELING EN NIET DE EERSTE VIER.
       `vragenVoor()` geeft hoogstens MAX_VRAGEN terug; dat er een VIJFDE
       toegelaten vraag door het profiel in de top vier komt, is juist het
       gedrag. Wat niet mag, is een vraag die `wanneer()` afwijst. Die
       verzameling wordt hier ZELF opgebouwd — een tweede rekenweg, zodat deze
       toets niet dezelfde sortering meet die zij moet bewaken. */
    for (const type of ['bedrijfspand', 'gebied', 'woning', 'vve']) {
      const mag = toegelaten(type);
      const basis = vragenVoor({ vastgoedtype: type });
      for (const p of standen) {
        const met = vragenVoor({ vastgoedtype: type, gebiedsprofiel: p });
        assert.equal(met.length, basis.length,
          'het profiel mag het AANTAL vragen niet veranderen');
        for (const v of met) {
          assert.ok(mag.has(v.sleutel),
            `${v.sleutel} is door het profiel BINNENGEHAALD terwijl wanneer() hem niet toelaat`);
        }
      }
    }
  });

  test('een vraag die het profiel noemt maar die niet past, komt er niet in', () => {
    /* `heeft_zonnepanelen` past alleen bij een pand of verblijfsobject, en
       `PROFIELVOORKEUR.lage_zondichtheid` noemt hem. Bij een GEBIED mag hij
       dus niet verschijnen, ook niet als het signaal waar is. */
    assert.ok(PROFIELVOORKEUR.lage_zondichtheid.vragen.includes('heeft_zonnepanelen'));
    const met = vragenVoor({
      vastgoedtype: 'gebied',
      gebiedsprofiel: projectie({ panden: 1000, installaties: 1, oud: 10, nieuw: 90 }),
    });
    assert.equal(met.some((v) => v.sleutel === 'heeft_zonnepanelen'), false);
  });

  test('het profiel verschuift werkelijk iets wanneer het signaal waar is', () => {
    const zonder = vragenVoor({ vastgoedtype: 'bedrijfspand' }).map((v) => v.sleutel);
    const met = vragenVoor({
      vastgoedtype: 'bedrijfspand',
      gebiedsprofiel: projectie({ oud: 90, nieuw: 10, installaties: 1, panden: 1000 }),
    }).map((v) => v.sleutel);
    assert.notDeepEqual(met, zonder);
    assert.equal(met[0], 'energiekosten_verlagen');
    console.log(`      zonder: ${zonder.join(' → ')}`);
    console.log(`      met:    ${met.join(' → ')}`);
  });

  test('de zoekintentie gaat VOOR het profiel', () => {
    const met = vragenVoor({
      vastgoedtype: 'bedrijfspand', intentie: 'laadpleinanalyse',
      gebiedsprofiel: projectie({ oud: 90, nieuw: 10, installaties: 1, panden: 1000 }),
    }).map((v) => v.sleutel);
    assert.equal(met[0], 'elektrificatie_wagenpark',
      'de bezoeker klikte op een laadpleinpagina; dat is sterker bewijs dan een gemeentegemiddelde');
  });

  test('elke vraag in PROFIELVOORKEUR bestaat werkelijk', () => {
    const bestaat = new Set(VRAGEN.map((v) => v.sleutel));
    const onbekend = [];
    for (const [s, post] of Object.entries(PROFIELVOORKEUR)) {
      assert.ok(post.waarom, `${s} heeft geen grond`);
      for (const v of post.vragen) if (!bestaat.has(v)) onbekend.push(`${s} → ${v}`);
    }
    assert.deepEqual(onbekend, []);
  });

  test('de voorkeur draagt haar grond en haar gemeten getallen mee', () => {
    const vk = profielvoorkeur(projectie({ oud: 90, nieuw: 10, installaties: 1, panden: 1000 }));
    assert.ok(vk.gronden.length > 0);
    for (const g of vk.gronden) {
      assert.ok(g.waarom, `${g.signaal} zonder grond`);
      assert.ok(g.gemeten, `${g.signaal} zonder gemeten getallen`);
    }
  });
});

describe('op de profielen die werkelijk op schijf staan', () => {
  test('een echt gemeenteprofiel levert leesbare signalen en de getallen erbij', () => {
    const ent = maakGebied({ soort: 'gemeente', identificatie: 'GM0202', naam: 'Arnhem', jaargang: 2026 });
    const gelezen = leesProfiel(ent.gebied);
    if (!gelezen.ok) {
      /* GEEN PROFIEL IS NIET GEMETEN. Deze toets mag niet rood staan op een
         werkboom zonder voorraad; zij meldt het en stopt. */
      console.log(`      overgeslagen: ${gelezen.waarom}`);
      return;
    }
    const proj = voorRapportage(gelezen.profiel);
    const vk = profielvoorkeur(proj);
    const standen = Object.values(vk.signalen);
    assert.equal(standen.length, Object.keys(PROFIELVOORKEUR).length,
      'elk signaal van PROFIELVOORKEUR hoort een stand te krijgen');
    for (const [s, u] of Object.entries(vk.signalen)) {
      assert.ok(u === true || u === false || u === null, `${s} is niet drietallig: ${u}`);
    }
    const g = vk.gemeten.oude_voorraad;
    assert.ok(g, 'een echt profiel draagt een bouwjaarverdeling');
    assert.equal(g.panden_voor_grens + (g.panden_geteld - g.panden_voor_grens), g.panden_geteld);
    console.log(`      GM0202: ${g.panden_voor_grens} van ${g.panden_geteld} panden voor `
      + `${g.grens} (${Math.round(g.aandeel * 100)} %) · signalen `
      + Object.entries(vk.signalen).map(([k, v]) => `${k}=${v === null ? 'NIET GEMETEN' : v}`).join(' · '));
  });
});
