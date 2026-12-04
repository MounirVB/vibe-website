/* ============================================================================
   HET WETGEVINGSBLAD DAT WERKELIJK IN HET RAPPORT STAAT
   ----------------------------------------------------------------------------
   TOT 4 DECEMBER 2026 WAREN ER TWEE. `wetgeving.mjs` droeg een eigen
   `wetgevingModule` met dezelfde sleutel 'wetgeving' en een afwijkende vorm,
   zonder enige productieaanroeper; `modules.mjs` haalt de module uit
   `module-wetgeving.mjs`. Het blad dat de klant leest, had daardoor geen
   eigen toets, en drie takken erin waren onbewezen — de inklapregel bij meer
   dan drie NIET_VAN_TOEPASSING, de bijlageblokken, en de beweringscan die
   deze module op zijn eigen uitvoer legt. Die dode vorm is verwijderd;
   `scripts/rapport/test/wetgeving.test.mjs` meet nu hetzelfde blad als deze
   bundel, en de toets hieronder bewaakt dat er geen tweede terugkomt.

   WAAROM ER HIER EEN REGISTER WORDT MEEGEGEVEN. Met het productieregister
   staan vandaag nul verplichtingen op NIET_VAN_TOEPASSING en nul op MOGELIJK.
   Een toets die alleen dat register gebruikt, raakt die twee takken nul keer —
   en een toets die nul keer treft, meet niets. De registers hieronder zijn
   daarom met de hand gebouwd, met uitsluitend waarden die de echte
   beoordelingsfunctie ook werkelijk kan opleveren: elke status hieronder is
   eerst gemeten en daarna vastgelegd.

   EN DAT IS OOK HET GAT DAT DEZE BUNDEL VINDT. `beoordeelVerplichtingen()`
   neemt `opties.register` ONGEVALIDEERD aan — de beweringscan uit
   `valideerVerplichtingenregister()` loopt alleen bij het LADEN van schijf.
   Komt er langs die weg een nalevingsbewering binnen, dan is de eigen scan van
   deze module het enige wat ertussen staat. Die scan las de blokken en niet de
   bijlage.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { wetgevingModule } from '../module-wetgeving.mjs';
import {
  VERPLICHTINGSTATUS, VERPLICHTINGSTATUSLABEL, beoordeelVerplichtingen,
  actualiteitVan, dagenTussen, ACTUALITEIT, HOUDBAARHEID, laadVerplichtingen,
} from '../wetgeving.mjs';
import { MODULESTATUS } from '../contracten.mjs';
import { MODULES } from '../modules.mjs';
import { STATUS, HERKOMST } from '../bronnen.mjs';

const VANDAAG = '2026-12-03';

/* --------------------------------------------------------------- bouwstenen */

function bagPand(waarde) {
  return {
    status: STATUS.GEMETEN, waarde, opgehaald: '2026-11-30',
    bron: 'PDOK BAG WFS (bag:pand)', bron_url: 'https://api.pdok.nl/lv/bag/ogc/v1',
    herkomst: HERKOMST.VASTGESTELD_FEIT,
  };
}

function bagVbo(waarde) {
  return {
    status: STATUS.GEMETEN, waarde, opgehaald: '2026-11-30',
    bron: 'PDOK BAG WFS (bag:verblijfsobject)', bron_url: 'https://api.pdok.nl/lv/bag/ogc/v1',
    herkomst: HERKOMST.VASTGESTELD_FEIT,
  };
}

/** Een kantoorpand van 400 m2 met één verblijfsobject — alles gemeten. */
const KANTOOR = {
  pand: bagPand({
    identificatie: '0363100012345678', bouwjaar: 1998, status: 'Pand in gebruik',
    gebruiksdoel: 'kantoorfunctie', oppervlakte_min: 400, oppervlakte_max: 400,
    aantal_verblijfsobjecten: 1,
  }),
  verblijfsobject: bagVbo({
    identificatie: '0363010000000001', pand_id: '0363100012345678',
    oppervlakte_m2: 400, gebruiksdoel: 'kantoorfunctie', bouwjaar: 1998,
  }),
};

/** Een industriepand: hierop is een kantoorverplichting aantoonbaar niet van toepassing. */
const INDUSTRIE = {
  pand: bagPand({
    identificatie: '0363100099999999', bouwjaar: 1980, status: 'Pand in gebruik',
    gebruiksdoel: 'industriefunctie', oppervlakte_min: 9000, oppervlakte_max: 9000,
    aantal_verblijfsobjecten: 1,
  }),
  verblijfsobject: bagVbo({
    identificatie: '0363010000000002', pand_id: '0363100099999999',
    oppervlakte_m2: 9000, gebruiksdoel: 'industriefunctie', bouwjaar: 1980,
  }),
};

const VOCABULAIRE = {
  gebruiksdoel: { feit: 'gebruiksdoel_bag', vergelijking: 'een_van', omschrijving: 'BAG-gebruiksdoel' },
  oppervlakte_min_m2: { feit: 'gebruiksoppervlakte_m2', vergelijking: 'minimaal', omschrijving: 'gebruiksoppervlakte' },
  energieverbruik_min_kwh: { feit: 'jaarverbruik_elektriciteit_kwh', vergelijking: 'minimaal', omschrijving: 'jaarverbruik' },
};

function verplichting(nummer, over = {}) {
  return {
    sleutel: `proef-${nummer}`,
    naam: `Proefverplichting ${nummer}`,
    korte_omschrijving: 'Een verplichting die alleen in deze toets bestaat.',
    soort: 'energielabel',
    grondslag: {
      regeling: 'Proefregeling', artikel: `artikel ${nummer}`,
      url: 'https://repository.officiele-overheidspublicaties.nl/proef',
      opgehaald: '2026-11-30', http_status: 200,
    },
    toepassingscriteria: { gebruiksdoel: ['kantoorfunctie'] },
    niet_vastgesteld: [],
    ingangsdatum: '2020-01-01',
    einddatum: null,
    relevante_oplossingen: ['zon'],
    benodigde_gegevens: ['het gebruiksdoel uit de BAG'],
    ...over,
  };
}

const register = (verplichtingen) => ({
  versie: 'proef-1', opgesteld: '2026-11-30',
  criteriavocabulaire: VOCABULAIRE,
  verplichtingen,
});

/** Een verplichting die op MOGELIJK uitkomt: voldaan, met een open punt erbij. */
const metOpenPunten = (nummer, punten) => verplichting(nummer, { niet_vastgesteld: punten });

const blad = (feiten, verplichtingen) =>
  wetgevingModule(feiten, { generatiedatum: VANDAAG }, { register: register(verplichtingen) });

const kop = (b) => String(b.kop || '');

/* ================================================== HET JUISTE BLAD ======= */

describe('de engine rendert DIT blad, en er is geen tweede vorm meer', () => {
  test('modules.mjs voert onder de sleutel wetgeving de module uit module-wetgeving.mjs', () => {
    /* Twee functies met dezelfde naam en dezelfde sleutel is de val waar deze
       repo al drie keer op is gestruikeld: de tweede implementatie erft geen
       verbetering en wordt de zwakste. Deze toets pint vast WELKE er rendert,
       zodat niemand de andere er stilletjes voor kan zetten. */
    const regel = MODULES.find((m) => m.sleutel === 'wetgeving');
    assert.ok(regel, 'er staat geen wetgevingsmodule in MODULES');
    assert.equal(regel.fn, wetgevingModule);
  });

  test('wetgeving.mjs draagt GEEN wetgevingModule meer', async () => {
    /* HIER STOND EEN VERGELIJKING TUSSEN DE TWEE VORMEN. Zij bestond om
       zichtbaar te maken WELKE de engine rendert, en dat was nodig zolang er
       twee waren. Sinds 4 december 2026 is de dode vorm uit wetgeving.mjs
       verwijderd; de toets draait daarom om en bewaakt dat er geen tweede
       terugkomt.

       DE IMPORT GAAT VIA EEN NAMESPACE, zodat een teruggekeerde export hier
       een duidelijke faalboodschap geeft in plaats van een linkfout die de
       hele bundel neerhaalt. */
    const mod = await import('../wetgeving.mjs');
    assert.equal(mod.wetgevingModule, undefined,
      'wetgeving.mjs exporteert opnieuw een wetgevingModule. Twee exports met dezelfde naam en '
      + "dezelfde sleutel 'wetgeving' maken onzichtbaar welke de engine rendert.");
    /* EN DE EXPORT DIE ER WEL HOORT TE ZIJN, BESTAAT NOG. Zonder deze regel
       zou de toets ook groen staan als álles was verdwenen. */
    assert.equal(typeof wetgevingModule, 'function');
    assert.equal(wetgevingModule(KANTOOR, { generatiedatum: VANDAAG }).naam, 'Wat de wet van u vraagt');
  });
});

/* ============================================ HET MEEGEGEVEN REGISTER ===== */

describe('het blad beoordeelt het register dat het meekrijgt', () => {
  test('een meegegeven register bepaalt wat er op het blad staat', () => {
    const m = blad(KANTOOR, [verplichting(1)]);
    assert.equal(m.status, MODULESTATUS.GEREED, m.waarom || '');
    const tabel = m.blokken.find((b) => b.soort === 'tabel');
    assert.ok(tabel, 'geen tabel op het blad');
    assert.equal(tabel.rijen.length, 1, 'het blad las een ander register dan het meegekregen register');
    assert.equal(tabel.rijen[0][0], 'Proefverplichting 1');
  });

  test('een onbruikbaar registerpad maakt het blad leeg en niet stil', () => {
    const m = wetgevingModule(KANTOOR, { generatiedatum: VANDAAG }, { pad: '/bestaat/niet/verplichtingen.json' });
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.match(m.waarom, /niet te lezen/);
    assert.deepEqual(m.blokken, []);
  });

  test('zonder vastgesteld object is het blad leeg met een reden', () => {
    for (const feiten of [null, { _blokkade: 'geen gemeente vastgesteld' }]) {
      const m = wetgevingModule(feiten, { generatiedatum: VANDAAG });
      assert.equal(m.status, MODULESTATUS.LEEG);
      assert.match(m.waarom, /geen object vastgesteld|niet te lezen/);
      assert.deepEqual(m.blokken, []);
    }
  });
});

/* ====================================================== DE INKLAPREGEL ==== */

describe('de inklapregel bij NIET_VAN_TOEPASSING', () => {
  /* Vier kantoorverplichtingen op een industriepand komen alle vier op
     NIET_VAN_TOEPASSING; de vijfde heeft een open punt en komt op MOGELIJK.
     Beide statussen zijn gemeten en niet aangenomen. */
  const vier = [1, 2, 3, 4].map((n) => verplichting(n));
  const drie = [1, 2, 3].map((n) => verplichting(n));

  test('de aannames onder deze suite kloppen: vier maal NIET_VAN_TOEPASSING', () => {
    const b = beoordeelVerplichtingen(INDUSTRIE, { generatiedatum: VANDAAG }, { register: register(vier) });
    const nvt = b.uitkomsten.filter((u) => u.status === VERPLICHTINGSTATUS.NIET_VAN_TOEPASSING);
    assert.equal(nvt.length, 4, `statussen: ${b.uitkomsten.map((u) => u.status).join(', ')}`);
  });

  test('meer dan drie klappen samen in één voorbehoud en verdwijnen uit de tabel', () => {
    const m = blad(INDUSTRIE, vier);
    assert.equal(m.status, MODULESTATUS.GEREED, m.waarom || '');
    const tabel = m.blokken.find((b) => b.soort === 'tabel');
    assert.equal(tabel, undefined, 'de vier niet-toepasselijke verplichtingen staan nog in de tabel');
    const samenvatting = m.blokken.find((b) => /gelden hier aantoonbaar niet/.test(kop(b)));
    assert.ok(samenvatting, 'er is geen samenvattend voorbehoud');
    assert.match(kop(samenvatting), /^4 verplichtingen/);
    for (const n of [1, 2, 3, 4]) {
      assert.ok(samenvatting.tekst.includes(`Proefverplichting ${n}`), `nummer ${n} ontbreekt in de samenvatting`);
    }
  });

  test('precies drie blijven voluit in de tabel staan', () => {
    /* De grens zelf toetsen en niet alleen een getal erboven: hier zit het
       verschil tussen <= en <. */
    const m = blad(INDUSTRIE, drie);
    const tabel = m.blokken.find((b) => b.soort === 'tabel');
    assert.ok(tabel, 'de drie niet-toepasselijke verplichtingen staan niet in de tabel');
    assert.equal(tabel.rijen.length, 3);
    assert.equal(m.blokken.find((b) => /gelden hier aantoonbaar niet/.test(kop(b))), undefined);
  });

  test('de bijlage telt ALLE verplichtingen, ook de ingeklapte', () => {
    const m = blad(INDUSTRIE, vier);
    const tabel = m.bijlage.blokken.find((b) => b.soort === 'tabel');
    assert.equal(tabel.rijen.length, 4, 'de bijlage mag niets inklappen; zij is de onderbouwing');
  });

  test('de statuskolom draagt het klantlabel en nooit de ruwe sleutel', () => {
    const m = blad(INDUSTRIE, drie);
    const tabel = m.blokken.find((b) => b.soort === 'tabel');
    for (const rij of tabel.rijen) {
      assert.equal(rij[1], VERPLICHTINGSTATUSLABEL[VERPLICHTINGSTATUS.NIET_VAN_TOEPASSING]);
      assert.ok(!/^[A-Z_]+$/.test(rij[1]), `ruwe statussleutel op het blad: ${rij[1]}`);
    }
  });
});

/* ======================================================= DE BIJLAGE ======= */

describe('de bijlage van het wetgevingsblad', () => {
  test('de bijlagetabel draagt vijf kolommen en één rij per verplichting', () => {
    const m = blad(KANTOOR, [verplichting(1), metOpenPunten(2, ['een eerste open punt'])]);
    const tabel = m.bijlage.blokken.find((b) => b.soort === 'tabel');
    assert.deepEqual(tabel.kolommen, ['Verplichting', 'Grondslag', 'Status', 'Getoetst', 'Open']);
    assert.equal(tabel.rijen.length, 2);
    for (const rij of tabel.rijen) {
      assert.equal(rij.length, 5);
      /* De tellingen zijn TEKST en geen getal, want de renderer zet getallen
         met duizendscheiding. En "0" moet "0" blijven: een telling van nul is
         een uitkomst en geen ontbrekende waarde. */
      for (const cel of rij) assert.equal(typeof cel, 'string', JSON.stringify(rij));
    }
    assert.equal(tabel.rijen[0][4], '0', 'een verplichting zonder open punten telt 0 en niet leeg');
    assert.equal(tabel.rijen[1][4], '1');
  });

  test('alleen een verplichting op MOGELIJK krijgt zijn open punten voluit', () => {
    const m = blad(KANTOOR, [verplichting(1), metOpenPunten(2, ['een eerste open punt'])]);
    const open = m.bijlage.blokken.filter((b) => /^Open punten bij/.test(kop(b)));
    assert.equal(open.length, 1, 'er hoort precies één blok met open punten te staan');
    assert.match(kop(open[0]), /Proefverplichting 2/);
    assert.equal(open[0].regels.length, 1);
    assert.equal(open[0].regels[0].label, 'Punt 1');
    assert.equal(open[0].regels[0].waarde, 'een eerste open punt');
    assert.equal(open[0].regels[0].bron, 'Proefregeling artikel 2');
  });

  test('elke kenmerkregel in de bijlage draagt een herkomst', () => {
    const m = blad(KANTOOR, [metOpenPunten(1, ['punt een', 'punt twee'])]);
    for (const b of m.bijlage.blokken.filter((x) => x.soort === 'kenmerken')) {
      for (const r of b.regels) assert.ok(r.herkomst, `regel '${r.label}' zonder herkomst`);
    }
  });

  test('een afkapping boven zes punten zegt hoeveel er zijn', () => {
    /* ZONDER DIT GETAL IS DE AFKAPPING EEN STILLE BEWERING. De bijlagetabel
       telt in de kolom OPEN alle negen punten; wie daaronder zes regels ziet
       en nergens leest dat er is afgekapt, denkt dat dit alles is. */
    const negen = Array.from({ length: 9 }, (_, i) => `open punt ${i + 1}`);
    const m = blad(KANTOOR, [metOpenPunten(1, negen)]);
    const tabel = m.bijlage.blokken.find((b) => b.soort === 'tabel');
    assert.equal(tabel.rijen[0][4], '9', 'de telling in de tabel hoort alle punten te dekken');
    const open = m.bijlage.blokken.find((b) => /^Open punten bij/.test(kop(b)));
    assert.equal(open.regels.length, 6, 'zes voluit is de leesbaarheidsgrens');
    assert.match(kop(open), /de eerste 6 van 9/);
  });

  test('zes of minder punten krijgen GEEN telling in de kop', () => {
    const zes = Array.from({ length: 6 }, (_, i) => `open punt ${i + 1}`);
    const m = blad(KANTOOR, [metOpenPunten(1, zes)]);
    const open = m.bijlage.blokken.find((b) => /^Open punten bij/.test(kop(b)));
    assert.equal(open.regels.length, 6);
    assert.equal(kop(open), 'Open punten bij Proefverplichting 1');
  });
});

/* ============================================== DE EIGEN BEWERINGSCAN ===== */

describe('de beweringscan van deze module dekt alles wat zij uitgeeft', () => {
  test('een nalevingsbewering in een blok houdt het blad tegen', () => {
    /* Het pad dat al werkte, als ijkpunt: zonder dit zou de toets hieronder
       niet kunnen bewijzen dat het verschil in de BIJLAGE zit. */
    const m = blad(KANTOOR, [verplichting(1, { naam: 'Proef: het systeem is gecertificeerd' })]);
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.match(m.waarom, /eigen controle op nalevingsbeweringen/);
  });

  test('een nalevingsbewering die ALLEEN in de bijlage belandt, houdt het blad ook tegen', () => {
    /* `niet_vastgesteld` komt op het kernblad alleen als TELLING voor; de tekst
       zelf staat uitsluitend in de bijlage. Scant de module alleen zijn
       blokken, dan gaat deze bewering mee naar de klant. */
    const m = blad(KANTOOR, [metOpenPunten(1, ['of de installatie is gecertificeerd volgens de regeling'])]);
    assert.equal(
      m.status, MODULESTATUS.LEEG,
      'de bewering stond in de bijlage en het blad kwam toch op GEREED',
    );
    assert.match(m.waarom, /eigen controle op nalevingsbeweringen/);
  });

  test('het echte register komt ongehinderd door de scan, bijlage en al', () => {
    /* De poort mag niet op zijn eigen schone uitvoer vuren. Dit is de toets die
       rood wordt zodra iemand een patroon te ruim maakt. */
    const m = wetgevingModule(KANTOOR, { generatiedatum: VANDAAG });
    assert.equal(m.status, MODULESTATUS.GEREED, m.waarom || '');
    assert.ok(m.bijlage.blokken.length >= 1);
    assert.ok(m.bronnen.length >= 1);
  });

  test('het blad gebruikt alleen bloksoorten die de renderer kent', () => {
    const m = wetgevingModule(KANTOOR, { generatiedatum: VANDAAG });
    const soorten = ['kenmerken', 'voorbehoud', 'tabel', 'stappen'];
    for (const b of m.blokken) assert.ok(soorten.includes(b.soort), `onbekende bloksoort ${b.soort}`);
    for (const b of m.bijlage.blokken) assert.ok(soorten.includes(b.soort), `onbekende bloksoort ${b.soort}`);
  });
});

/* ================================================ DE ACTUALITEITSCONTROLE == */

describe('de houdbaarheid van de meting, zoals paragraaf 20 die eist', () => {
  const reg = (opgesteld) => ({ ...laadVerplichtingen(), opgesteld });

  test('dagenTussen rekent in hele dagen en weigert wat geen datum is', () => {
    assert.equal(dagenTussen('2026-11-30', '2026-12-04'), 4);
    assert.equal(dagenTussen('2026-11-30', '2026-11-30'), 0, 'nul dagen is een getal en geen leegte');
    assert.equal(dagenTussen('2026-12-04', '2026-11-30'), -4, 'een negatief verschil blijft negatief');
    for (const slecht of [null, undefined, '', 'gisteren', '30-11-2026']) {
      assert.equal(dagenTussen(slecht, '2026-12-04'), null, `'${slecht}' werd als datum gelezen`);
    }
  });

  test('de vier standen hangen aan de twee grenzen, en de grenzen staan op één plek', () => {
    assert.equal(HOUDBAARHEID.waarschuwing_dagen, 90);
    assert.equal(HOUDBAARHEID.verlopen_dagen, 180);
    const op = (dagen) => actualiteitVan(
      reg('2026-01-01'),
      new Date(Date.UTC(2026, 0, 1 + dagen)).toISOString().slice(0, 10),
    );
    assert.equal(op(0).stand, ACTUALITEIT.ACTUEEL);
    assert.equal(op(89).stand, ACTUALITEIT.ACTUEEL, '89 dagen is nog binnen de eerste grens');
    assert.equal(op(90).stand, ACTUALITEIT.VEROUDEREND, '90 dagen is de grens zelf');
    assert.equal(op(179).stand, ACTUALITEIT.VEROUDEREND);
    assert.equal(op(180).stand, ACTUALITEIT.VEROUDERD, '180 dagen is de tweede grens zelf');
  });

  test('een ontbrekende of onbruikbare meetdatum is NIET_VASTGESTELD en niet ACTUEEL', () => {
    /* HET VERSCHIL TUSSEN GEEN WAARDE EN EEN GOEDE WAARDE. Zou dit op ACTUEEL
       uitkomen, dan kwam een register zonder meetdatum er het best van af. */
    for (const slecht of [null, '', 'onbekend']) {
      const u = actualiteitVan({ opgesteld: slecht }, '2026-12-04');
      assert.equal(u.stand, ACTUALITEIT.NIET_VASTGESTELD, `'${slecht}' gaf ${u.stand}`);
      assert.equal(u.dagen_oud, null);
    }
  });

  test('een meetdatum NA de peildatum is geen jonge meting maar een tegenstrijdigheid', () => {
    const u = actualiteitVan(reg('2027-01-01'), '2026-12-04');
    assert.equal(u.stand, ACTUALITEIT.NIET_VASTGESTELD);
    assert.match(u.waarom, /ligt NA de peildatum/);
    assert.equal(u.dagen_oud, -28);
  });

  test('de beoordeling draagt de actualiteit mee, zodat de lezende laag hem niet kan missen', () => {
    const b = beoordeelVerplichtingen({}, { generatiedatum: '2026-12-04' });
    assert.ok(b.actualiteit, 'de beoordeling draagt geen actualiteit');
    assert.equal(b.actualiteit.peildatum, '2026-12-04');
    assert.equal(b.actualiteit.opgesteld, laadVerplichtingen().opgesteld);
  });

  test('het blad noemt ALTIJD op welke datum de wetteksten zijn opgehaald', () => {
    const m = wetgevingModule(KANTOOR, { generatiedatum: '2026-12-04' });
    const voorbehoud = m.blokken.find((b) => b.kop === 'Wat dit blad niet is');
    assert.ok(voorbehoud, 'het voorbehoud staat niet op het blad');
    assert.match(voorbehoud.tekst, /opgehaald op 2026-11-30/);
    assert.match(voorbehoud.tekst, /4 dagen vóór de datum van deze rapportage/);
  });

  test('een verouderende meting krijgt een eigen blok op het blad', () => {
    const m = wetgevingModule(KANTOOR, { generatiedatum: '2027-03-05' });
    const blok = m.blokken.find((b) => b.kop === 'De meting wordt oud');
    assert.ok(blok, `geen waarschuwingsblok; koppen: ${m.blokken.map((b) => b.kop).join(' | ')}`);
    assert.match(blok.tekst, /95 dagen geleden opgehaald/);
  });

  test('een verouderde meting zegt dat het geen stand van vandaag is', () => {
    const m = wetgevingModule(KANTOOR, { generatiedatum: '2027-06-01' });
    const blok = m.blokken.find((b) => b.kop === 'De meting is verouderd');
    assert.ok(blok, `geen waarschuwingsblok; koppen: ${m.blokken.map((b) => b.kop).join(' | ')}`);
    assert.match(blok.tekst, /niet per definitie de stand van vandaag/);
  });

  test('een actuele meting krijgt GEEN waarschuwingsblok', () => {
    /* Een waarschuwing die er altijd staat, wordt niet meer gelezen. */
    const m = wetgevingModule(KANTOOR, { generatiedatum: '2026-12-04' });
    assert.equal(m.blokken.filter((b) => /^De meting/.test(String(b.kop || ''))).length, 0);
  });

  test('de waarschuwing komt niet door de eigen beweringscan in de problemen', () => {
    for (const d of ['2026-12-04', '2027-03-05', '2027-06-01']) {
      const m = wetgevingModule(KANTOOR, { generatiedatum: d });
      assert.equal(m.status, MODULESTATUS.GEREED, `${d}: ${m.waarom || ''}`);
    }
  });
});
