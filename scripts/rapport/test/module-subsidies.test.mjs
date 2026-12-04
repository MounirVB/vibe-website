/* ============================================================================
   TOETS — HET SUBSIDIEBLAD ZELF
   ----------------------------------------------------------------------------
     node --test scripts/rapport/test/module-subsidies.test.mjs

   HET GAT, GEMETEN. Geen enkel testbestand importeerde `subsidiesModule`; de
   geëxporteerde hulpfunctie `alineas()` werd nergens getoetst, en de rolpoort
   die overheidsinstellingen uitsluit ook niet.
   `scripts/rapport/test/wetgeving.test.mjs` — het enige testbewijs onder
   SUB-01 — bevat nul treffers op "subsid". De SPRILA-REKENKERN is wél gedekt
   (financieel.test.mjs), maar onder een ander requirement: dat bewijs raakt
   het BLAD niet.

   WAT EEN BLAD ANDERS MAAKT DAN EEN REKENKERN. Drie dingen die alleen hier
   fout kunnen gaan, en zij staan hieronder elk met hun eigen groep:

     1 DE ROLPOORT. SPRILA sluit overheidsinstellingen uit. Een
       gemeenteambtenaar een blad voorhouden met bedragen waarop zijn
       organisatie geen recht heeft, is geen service maar ruis. Deze poort is
       een WEIGERING MET REDEN en geen leeg blad.
     2 DE ALINEA-SAMENVOEGING. Het prijsregister bewaart lange teksten als
       hard afgebroken regels met een lege regel op elke alineagrens. Wie die
       lijst één-op-één rendert, krijgt veertien omkaderde blokjes van één
       regel in plaats van vier alinea's.
     3 DE STILLE WEGLATING. `post()` laat een post weg die niet GOEDGEKEURD is
       of niet PUBLIEK. Dat is juist — maar als ALLE posten wegvallen, hoort
       het blad LEEG te zijn met een reden en niet een tabel zonder rijen.

   DE BEDRAGEN WORDEN HIER NIET NAGEREKEND. Dat doet financieel.test.mjs. Deze
   bundel meet dat elk bedrag dat op het blad komt uit het register komt en
   zijn herkomst draagt, en nooit dat een specifiek bedrag juist is: een toets
   die bedragen vastpint, gaat rood zodra RVO zijn staffel wijzigt en dat is
   geen defect.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import { subsidiesModule, alineas } from '../module-subsidies.mjs';
import { laadPrijzen } from '../financieel.mjs';
import { MODULESTATUS, PRIJSSTATUS, ROLLEN } from '../contracten.mjs';

const FEITEN = {
  _aanvraag: { vastgoedtype: 'bedrijfspand', rol: 'eigenaar' },
  gemeente: { gemeentecode: '0202', naam: 'Arnhem', provincie: 'Gelderland' },
};

const blok = (m, patroon) => m.blokken.find((b) => patroon.test(String(b.kop || '')));

/* ========================================================================== */
describe('het blad komt er, en elk bedrag draagt zijn herkomst', () => {
  test('met het echte register staat het blad op GEREED', () => {
    const m = subsidiesModule(FEITEN, { rol: 'eigenaar' });
    assert.equal(m.status, MODULESTATUS.GEREED, m.waarom || '');
    assert.ok(m.blokken.length >= 2, `${m.blokken.length} blokken; verwacht minstens twee`);
    assert.ok(m.bronnen.length >= 1, 'het blad noemt geen bron');
  });

  test('de tabel draagt drie kolommen en minstens één rij', () => {
    const m = subsidiesModule(FEITEN, { rol: 'eigenaar' });
    const t = blok(m, /SPRILA/);
    assert.ok(t, 'er staat geen SPRILA-tabel op het blad');
    assert.deepEqual(t.kolommen, ['Waarvoor', 'Mkb', 'Groot bedrijf']);
    assert.ok(t.rijen.length >= 1, 'de tabel staat er zonder rijen');
    for (const rij of t.rijen) {
      assert.equal(rij.length, 3, `rij met ${rij.length} cellen bij drie kolommen`);
      assert.ok(rij[0], 'een rij zonder omschrijving');
      assert.ok(rij[1] !== '—' || rij[2] !== '—',
        `de rij '${rij[0]}' draagt twee streepjes; dan hoort zij er niet te staan`);
    }
  });

  test('de voet noemt de meetdatum uit het register en niet die van vandaag', () => {
    /* DEZE TOETS IS AANGESCHERPT EN NIET VERZWAKT (gat G-fb7b0dda). Hij las
       eerder de HELE voet en weigerde elke voorkomst van de datum van vandaag.
       Sinds de voet ook de PEILDATUM noemt — nodig omdat een afgedrukt blad
       zijn geldigheidsvenster overleeft — kan die ruwe vorm het verschil niet
       meer maken tussen 'vandaag staat er als meetdatum' (het defect) en
       'vandaag staat er als peildatum' (de reparatie).

       DE BEWAAKTE EIGENSCHAP IS DEZELFDE: de MEETZIN noemt de meetdatum uit
       het register, en niet de klok. Daarom wordt nu de meetzin gelezen en
       niet de hele voet. Nagemeten dat de scherpere vorm het defect nog
       steeds vangt: met `gemeten op ${vandaag}` in plaats van
       `gemeten op ${groep.gemeten_op}` is deze toets rood. */
    const reg = laadPrijzen();
    const gemeten = reg.groepen?.sprila?.gemeten_op;
    assert.ok(gemeten, 'de groep sprila draagt geen gemeten_op; dan meet deze toets niets');
    const t = blok(subsidiesModule(FEITEN, { rol: 'eigenaar' }), /SPRILA/);

    const meetzin = (t.voet.match(/gemeten op[^.]*\./i) || [''])[0];
    assert.ok(meetzin, `de voet draagt geen meetzin: ${t.voet.slice(0, 160)}`);
    assert.ok(meetzin.includes(gemeten),
      `de meetzin noemt ${gemeten} niet: ${meetzin}`);
    const vandaag = new Date().toISOString().slice(0, 10);
    assert.ok(!meetzin.includes(vandaag) || gemeten === vandaag,
      `de meetzin draagt de datum van vandaag in plaats van de meetdatum: ${meetzin}`);

    /* EN DE PEILDATUM STAAT ER APART EN GELABELD, zodat de twee datums niet
       voor elkaar kunnen worden gelezen. */
    assert.match(t.voet, /peildatum \d{4}-\d{2}-\d{2}/,
      'de voet noemt geen peildatum; dan is van een afgedrukt blad niet te zien tegen welke datum '
      + 'de geldigheid is beoordeeld');
  });

  test('elke drempelregel draagt een bron, een URL en een ophaaldatum', () => {
    /* Acceptatiecriterium A1.3: een bedrag zonder herkomst mag in dit
       document niet staan. */
    const m = subsidiesModule(FEITEN, { rol: 'eigenaar' });
    const k = blok(m, /Drempels/);
    assert.ok(k, 'er staat geen drempelblok; dan meet deze toets niets');
    for (const r of k.regels) {
      assert.ok(r.herkomst, `drempel '${r.label}' zonder herkomst`);
      assert.ok(r.bron, `drempel '${r.label}' zonder bron`);
      assert.ok(r.opgehaald, `drempel '${r.label}' zonder ophaaldatum`);
    }
  });

  test('het blad belooft GEEN bedrag voor de eigen situatie', () => {
    const m = subsidiesModule(FEITEN, { rol: 'eigenaar' });
    const v = blok(m, /geen bedrag voor úw situatie/i);
    assert.ok(v, 'het voorbehoud over het ontbrekende eigen bedrag staat er niet');
    assert.match(v.tekst, /hebben wij niet gevraagd/,
      'het voorbehoud zegt niet waarom er geen eigen bedrag staat');
  });

  test('het voorbehoud uit het register staat er LETTERLIJK en in één kader', () => {
    const reg = laadPrijzen();
    const stukken = alineas(reg.groepen?.sprila?.voorbehoud);
    assert.ok(stukken.length >= 1, 'de groep sprila draagt geen voorbehoud; dan meet deze toets niets');
    const m = subsidiesModule(FEITEN, { rol: 'eigenaar' });
    const kaders = m.blokken.filter((b) => b.soort === 'voorbehoud' && /voordat u erop rekent/i.test(b.kop || ''));
    assert.equal(kaders.length, 1,
      `${kaders.length} kaders voor één voorbehoud; vier kaders onder elkaar lezen als vier waarschuwingen`);
    for (const stuk of stukken) {
      assert.ok(kaders[0].tekst.includes(stuk),
        `een alinea van het registervoorbehoud is verkort of weggelaten: ${stuk.slice(0, 60)}…`);
    }
  });
});

/* ========================================================================== */
describe('de rolpoort sluit uit wat de regeling uitsluit', () => {
  test('een gemeente krijgt GEEN bedragen, en wel een reden', () => {
    const m = subsidiesModule(FEITEN, { rol: 'gemeente' });
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.deepEqual(m.blokken, [], 'een uitgesloten rol krijgt tóch blokken te zien');
    assert.match(m.waarom, /overheidsinstellingen/,
      'de weigering zegt niet dat de regeling overheidsinstellingen uitsluit');
    assert.ok(m.waarom.length > 80, 'een weigering zonder onderbouwing');
  });

  test('geen enkel bedrag lekt in de weigering', () => {
    /* Een weigering die de bedragen alsnog in zijn reden zet, is geen
       weigering. */
    const m = subsidiesModule(FEITEN, { rol: 'gemeente' });
    assert.ok(!/€|\d{3}/.test(m.waarom),
      `de weigering draagt een bedrag of een getal van drie cijfers: ${m.waarom}`);
  });

  test('de uitgesloten rol bestaat werkelijk in ROLLEN', () => {
    /* VALKUIL: een toets die een fictie meet. Zou 'gemeente' geen bekende rol
       zijn, dan zou deze poort nooit in productie vuren en meet de toets
       hierboven een geval dat niet kan voorkomen. */
    assert.ok(Object.hasOwn(ROLLEN, 'gemeente'),
      "'gemeente' staat niet in ROLLEN; dan kan de rolpoort nooit vuren");
  });

  test('elke ANDERE rol uit ROLLEN krijgt het blad wél', () => {
    const geweigerd = [];
    for (const rol of Object.keys(ROLLEN)) {
      if (rol === 'gemeente') continue;
      const m = subsidiesModule(FEITEN, { rol });
      if (m.status !== MODULESTATUS.GEREED) geweigerd.push(`${rol}: ${m.waarom}`);
    }
    assert.deepEqual(geweigerd, [],
      `deze rollen krijgen het blad niet: ${geweigerd.join(' | ')}`);
  });

  test('zonder rol krijgt de lezer het blad — overslaan is geen uitsluiting', () => {
    /* VALKUIL: een afwezige waarde die als waarde leest. `ctx.rol`
       undefined mag niet als 'gemeente' gelden, en ook niet als een andere
       uitsluiting. */
    for (const ctx of [{}, { rol: null }, { rol: undefined }, { rol: '' }]) {
      const m = subsidiesModule(FEITEN, ctx);
      assert.equal(m.status, MODULESTATUS.GEREED,
        `ctx ${JSON.stringify(ctx)} levert ${m.status}: ${m.waarom || ''}`);
    }
  });

  test('zonder rapportage is het blad leeg met een reden', () => {
    for (const feiten of [null, undefined, { _blokkade: 'geen gemeente vastgesteld' }]) {
      const m = subsidiesModule(feiten, { rol: 'eigenaar' });
      assert.equal(m.status, MODULESTATUS.LEEG);
      assert.deepEqual(m.blokken, []);
      assert.ok(m.waarom.length > 20, 'een lege module zonder reden');
    }
  });
});

/* ========================================================================== */
describe('alineas() voegt hard afgebroken registerregels samen', () => {
  test('een lijst met een lege regel ertussen levert twee alinea\'s', () => {
    assert.deepEqual(
      alineas(['eerste regel', 'tweede regel', '', 'derde regel']),
      ['eerste regel tweede regel', 'derde regel'],
    );
  });

  test('een enkele string blijft één alinea', () => {
    assert.deepEqual(alineas('  één tekst  '), ['één tekst']);
  });

  test('een lege waarde levert een LEGE lijst en geen alinea met niets erin', () => {
    /* VALKUIL: een afwezige waarde die als waarde leest. Eén lege alinea zou
       een omkaderd blok zonder tekst op het blad zetten. */
    for (const leeg of [null, undefined, '', '   ', [], ['', '', ''], 42, {}]) {
      assert.deepEqual(alineas(leeg), [], `${JSON.stringify(leeg)} levert een alinea op`);
    }
  });

  test('meerdere lege regels achter elkaar leveren geen lege alinea', () => {
    assert.deepEqual(alineas(['a', '', '', '', 'b']), ['a', 'b']);
  });

  test('witruimte aan de randen van een regel verdwijnt, binnen de regel niet', () => {
    assert.deepEqual(alineas(['  a  ', ' b ']), ['a b']);
  });

  test('het echte registervoorbehoud levert meer dan één alinea', () => {
    /* VALKUIL: een toets die nul keer treft. Zou het register één regel
       dragen, dan zou de samenvoeging hierboven nooit op productiedata
       werken. */
    const ruw = laadPrijzen().groepen?.sprila?.voorbehoud;
    assert.ok(Array.isArray(ruw) && ruw.length > 1,
      'het registervoorbehoud is geen meerregelige lijst; dan meet deze bundel de samenvoeging niet');
    assert.ok(alineas(ruw).length >= 2,
      `de samenvoeging levert ${alineas(ruw).length} alinea('s) op het echte register`);
    assert.ok(alineas(ruw).length < ruw.length,
      'er wordt niets samengevoegd; dan staat er een blokje per regel op het blad');
  });
});

/* ============================================================================
   DE PEILDATUM — EEN VERLOPEN BEDRAG MAG NIET ALS ACTUEEL OP HET BLAD STAAN
   ----------------------------------------------------------------------------
   GEMETEN GAT (G-fb7b0dda, §20/SUB-01). `post()` toetste alleen
   `status === GOEDGEKEURD` en `zichtbaarheid === 'PUBLIEK'` en keek NIET naar
   `geldig_van`/`geldig_tot`. Alle zestien SPRILA-posten staan op
   `geldig_tot: 2026-12-18`; vanaf 19 december 2026 bleef het blad diezelfde
   bedragen tonen zolang niemand met de hand de status op VERLOPEN zette.

   DE DATUMGRENDEL BESTOND AL, maar alleen in de rekenkern
   (`financieel.mjs`, status VERLOPEN). `bouwContext()` in `engine.mjs` draagt
   de peildatum al; wat ontbrak was dat de MODULEkant hem gebruikte.

   TWEE RICHTINGEN, want beide zijn fout: een bedrag van volgend jaar is
   vandaag net zo onbruikbaar als een bedrag van vorig jaar. Dat is dezelfde
   regel als in `financieel.mjs` en hij staat hier niet een tweede keer
   opgeschreven maar wordt in dezelfde vorm toegepast.

   DE PEILDATUM IS NOOIT EEN LEGE WAARDE. `null > '2026-12-18'` is `false`, en
   dan is elke verlopen post weer geldig — de vierde van de dertien valkuilen
   van deze boom. Zonder peildatum valt de module daarom terug op de
   generatiedatum van vandaag en niet op 'geen grens'.
   ========================================================================== */
describe('de peildatum houdt verlopen bedragen van het blad', () => {
  const reg = laadPrijzen();
  const sprila = (reg.posten || []).filter((p) => String(p.sleutel).startsWith('sprila_'));
  const RIJLABEL = 'AC-laadstation vanaf 11 kW, één laadpunt';
  const mkbCel = (m) => {
    const t = (m.blokken || []).find((b) => /SPRILA/.test(String(b.kop || '')));
    return (t?.rijen || []).find((r) => r[0] === RIJLABEL)?.[1] ?? null;
  };

  test('de aanname klopt: elke sprila-post draagt een geldigheidsvenster', () => {
    assert.ok(sprila.length >= 1, 'het register draagt geen sprila-posten; dan meet deze groep niets');
    for (const p of sprila) {
      assert.ok(p.geldig_tot, `post ${p.sleutel} draagt geen geldig_tot; dan is er niets om op te sluiten`);
    }
  });

  test('op een peildatum BINNEN het venster staan de bedragen er', () => {
    const binnen = sprila[0].geldig_van;
    const m = subsidiesModule(FEITEN, { rol: 'eigenaar', peildatum: binnen });
    assert.equal(m.status, MODULESTATUS.GEREED, m.waarom || '');
    assert.ok(mkbCel(m) && mkbCel(m) !== '—',
      `de mkb-cel is ${JSON.stringify(mkbCel(m))} op een peildatum binnen het venster`);
  });

  test('op een peildatum NA geldig_tot is het blad LEEG met een reden', () => {
    /* De dag ná de laatste geldige dag van de post met het verste venster. */
    const laatste = sprila.map((p) => p.geldig_tot).sort().at(-1);
    const na = new Date(`${laatste}T00:00:00Z`);
    na.setUTCDate(na.getUTCDate() + 1);
    const peildatum = na.toISOString().slice(0, 10);

    const m = subsidiesModule(FEITEN, { rol: 'eigenaar', peildatum });
    assert.equal(m.status, MODULESTATUS.LEEG,
      `het blad staat op ${m.status} met peildatum ${peildatum}, na geldig_tot ${laatste}`);
    assert.deepEqual(m.blokken, [], 'een verlopen regeling levert tóch blokken op');
    assert.match(m.waarom, /verlopen|geldig/i,
      'de lege staat zegt niet dat de bedragen buiten hun geldigheidsvenster liggen');
    assert.ok(!/€/.test(m.waarom), `de reden draagt een bedrag: ${m.waarom}`);
  });

  test('op een peildatum VÓÓR geldig_van is het blad eveneens leeg', () => {
    const eerste = sprila.map((p) => p.geldig_van).filter(Boolean).sort()[0];
    assert.ok(eerste, 'geen enkele post draagt geldig_van; dan meet deze toets niets');
    const voor = new Date(`${eerste}T00:00:00Z`);
    voor.setUTCDate(voor.getUTCDate() - 1);
    const m = subsidiesModule(FEITEN, { rol: 'eigenaar', peildatum: voor.toISOString().slice(0, 10) });
    assert.equal(m.status, MODULESTATUS.LEEG,
      'een bedrag dat pas volgende week geldt, hoort vandaag niet op het blad te staan');
  });

  test('ZONDER peildatum valt de module terug op vandaag en niet op "geen grens"', () => {
    /* DE VAL. `undefined > '2026-12-18'` is false; zou de module geen
       terugval hebben, dan is elke verlopen post weer geldig zodra de
       aanroeper de datum vergeet. */
    const m = subsidiesModule(FEITEN, { rol: 'eigenaar' });
    const vandaag = new Date().toISOString().slice(0, 10);
    const laatste = sprila.map((p) => p.geldig_tot).sort().at(-1);
    if (vandaag > laatste) {
      assert.equal(m.status, MODULESTATUS.LEEG,
        `vandaag (${vandaag}) ligt na ${laatste}; zonder peildatum hoort de module op de klok terug `
        + 'te vallen en het blad leeg te laten');
    } else {
      assert.equal(m.status, MODULESTATUS.GEREED, m.waarom || '');
    }
    assert.equal(typeof m.peildatum, 'string',
      'de module hoort te zeggen WELKE datum zij heeft gebruikt; anders is haar uitkomst niet na te lopen');
  });

  test('het blad noemt de peildatum die het heeft gebruikt', () => {
    const binnen = sprila[0].geldig_van;
    const m = subsidiesModule(FEITEN, { rol: 'eigenaar', peildatum: binnen });
    assert.equal(m.peildatum, binnen,
      'een blad dat zijn eigen peildatum niet noemt, is niet na te rekenen');
  });
});

/* ========================================================================== */
describe('een post die niet is goedgekeurd komt niet op het blad', () => {
  /* WAAROM HIER EEN WEGWERPREGISTER WORDT GELEZEN. Gemeten op het echte
     register: ALLE sprila-posten staan op GOEDGEKEURD. Een toets die daarop
     controleert dat niet-goedgekeurde bedragen wegblijven, loopt dus nul keer
     door zijn lus — en een toets die nul keer treft, meet niets. Dat is met
     een mutant bewezen: het weghalen van de statusregel in `post()` liet
     19/19 groen staan. `opties.pad` is daarvoor aan de module toegevoegd,
     dezelfde oplossing die `wetgevingModule()` met `opties.register` al had. */
  const reg = laadPrijzen();
  const sprila = (reg.posten || []).filter((p) => String(p.sleutel).startsWith('sprila_'));

  function wegwerpregister(wijzig) {
    const kopie = structuredClone(reg);
    kopie.posten = kopie.posten.map((p) => wijzig(p) || p);
    const map = mkdtempSync(join(tmpdir(), 'subsidieblad-'));
    const pad = join(map, 'prijsstaffels.json');
    writeFileSync(pad, JSON.stringify(kopie));
    return { pad, op: () => rmSync(map, { recursive: true, force: true }) };
  }

  test('elke sprila-post draagt een status om op te filteren', () => {
    assert.ok(sprila.length >= 1, 'het register draagt geen sprila-posten; dan meet deze groep niets');
    for (const p of sprila) {
      assert.ok(Object.hasOwn(p, 'status'), `post ${p.sleutel} draagt geen status`);
    }
    assert.equal(sprila.every((p) => p.status === PRIJSSTATUS.GOEDGEKEURD), true,
      'er staat al een niet-goedgekeurde sprila-post in het echte register; werk deze groep bij');
  });

  /* DE MKB-CEL VAN ÉÉN RIJ, en niet een tekstzoektocht over het hele blad.
     Gemeten: het bedrag van `sprila_ac_11kw_enkel_mkb` is 800, en '800' komt
     ook voor in '1.800' en in een drempelbedrag. Een `includes('800')` over
     de hele uitvoer vuurt daar dus op en meet de weglating niet. De CEL is
     het enige dat eenduidig is. */
  const DOEL = 'sprila_ac_11kw_enkel_mkb';
  const RIJLABEL = 'AC-laadstation vanaf 11 kW, één laadpunt';
  const mkbCel = (m) => {
    const t = (m.blokken || []).find((b) => /SPRILA/.test(String(b.kop || '')));
    return (t?.rijen || []).find((r) => r[0] === RIJLABEL)?.[1] ?? null;
  };

  test('de aanname onder deze groep klopt: de rij en de post bestaan', () => {
    assert.ok(sprila.some((p) => p.sleutel === DOEL), `${DOEL} staat niet in het register`);
    const cel = mkbCel(subsidiesModule(FEITEN, { rol: 'eigenaar' }));
    assert.ok(cel && cel !== '—',
      `de mkb-cel van '${RIJLABEL}' is ${JSON.stringify(cel)}; dan meet deze groep geen weglating`);
  });

  test('een post op CONCEPT verdwijnt uit zijn cel', () => {
    const { pad, op } = wegwerpregister(
      (p) => (p.sleutel === DOEL ? { ...p, status: PRIJSSTATUS.CONCEPT } : null),
    );
    try {
      const m = subsidiesModule(FEITEN, { rol: 'eigenaar' }, { pad });
      assert.equal(m.status, MODULESTATUS.GEREED, m.waarom || '');
      assert.equal(mkbCel(m), '—',
        `de mkb-cel draagt ${JSON.stringify(mkbCel(m))} terwijl de post op CONCEPT staat`);
    } finally { op(); }
  });

  test('een post die niet PUBLIEK is, verdwijnt ook uit zijn cel', () => {
    const { pad, op } = wegwerpregister(
      (p) => (p.sleutel === DOEL ? { ...p, zichtbaarheid: 'INTERN' } : null),
    );
    try {
      const m = subsidiesModule(FEITEN, { rol: 'eigenaar' }, { pad });
      assert.equal(mkbCel(m), '—',
        `de mkb-cel draagt ${JSON.stringify(mkbCel(m))} terwijl de post op zichtbaarheid INTERN staat`);
    } finally { op(); }
  });

  test('een ONGEWIJZIGD wegwerpregister laat de cel staan — de proef zelf vervuilt niets', () => {
    /* ZONDER DEZE REGEL MEET DE GROEP NIETS: zou het schrijven van een
       wegwerpregister de cel al legen, dan bewijzen de twee toetsen hierboven
       alleen dat de kopie stuk is. */
    const { pad, op } = wegwerpregister(() => null);
    try {
      const m = subsidiesModule(FEITEN, { rol: 'eigenaar' }, { pad });
      assert.ok(mkbCel(m) && mkbCel(m) !== '—',
        `de kopie van het register levert al een lege cel: ${JSON.stringify(mkbCel(m))}`);
    } finally { op(); }
  });

  test('vallen ALLE posten weg, dan is het blad LEEG met een reden', () => {
    /* VALKUIL: een tabel zonder rijen leest als 'geen subsidie' terwijl het
       'geen vastgesteld bedrag' is. */
    const { pad, op } = wegwerpregister((p) => (String(p.sleutel).startsWith('sprila_')
      ? { ...p, status: PRIJSSTATUS.CONCEPT } : null));
    try {
      const m = subsidiesModule(FEITEN, { rol: 'eigenaar' }, { pad });
      assert.equal(m.status, MODULESTATUS.LEEG);
      assert.deepEqual(m.blokken, []);
      assert.match(m.waarom, /lege staat met een reden en geen nul/,
        'de lege staat zegt niet dat het een lege staat is en geen nul');
    } finally { op(); }
  });

  test('een onleesbaar registerpad maakt het blad leeg en niet stil', () => {
    const m = subsidiesModule(FEITEN, { rol: 'eigenaar' }, { pad: '/bestaat/niet/prijsstaffels.json' });
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.match(m.waarom, /niet te lezen/);
    assert.match(m.waarom, /\/bestaat\/niet\/prijsstaffels\.json/,
      'de melding noemt het pad niet; dan is een leesfout niet na te trekken');
  });
});
