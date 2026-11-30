/* ============================================================================
   INTEGRATIEBEHEER EN ACTUALISATIE — TESTS
   ----------------------------------------------------------------------------
   DEZE TESTS ZIJN OVERWEGEND NEGATIEF, en dat is geen stijlkeuze. Een test die
   bewijst dat `afhankelijkeModules()` een lijst teruggeeft, bewijst niets: de
   gevaarlijke uitkomst van die functie is een LEGE lijst bij een verkeerd
   gespelde bronsleutel, want dan leest een beheerder "er hangt niets aan deze
   bron" en zet hem uit. Daar gaan de eerste tests over.

   DE HARDE EIS van DATA-04 staat in `de onderhoudslast groeit niet mee`:
   10.000 rapportages, een wijziging in een bron die er twaalf gebruiken, en
   dan moeten er twaalf geraakt worden. Die test meet het aantal BEZOCHTE
   rapportages en niet de looptijd — een tijdmeting op een machine met
   vijftig werkbomen is groen zonder iets te bewijzen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  BRONREGISTER, GEVOLG, OPSLAG, GROND, DOEL, FOUTSOORT,
  bron, bronsleutels, rechtenVan, afhankelijkeModules, bronnenVoorModule,
  gevolgVanUitschakelen, beginstaat, meldGeslaagd, meldFout, schakelUit, schakelIn,
  ouderdomDagen, isVerouderd, statusVan, overzicht, aandacht,
} from '../integratiebeheer.mjs';
import {
  inhoudshash, isGewijzigd, VLUCHTIGE_VELDEN,
  invalidatiegraaf, nieuweIndex, voegRapportageToe, verwijderRapportage,
  geraakteRapportages, actualiseer, sleutelsUitRapport,
  nieuweWachtrij, zetInWachtrij, gereedVoorPoging, meldPogingMislukt, meldPogingGelukt,
  uitzonderingen, wachttijdMs, WACHTRIJ_STANDAARD, actualiteitswaarschuwingen,
} from '../actualisatie.mjs';
import { INTEGRATIESTATUS } from '../contracten.mjs';
import { RECHTEN, ADAPTERS } from '../bronnen.mjs';
import { MODULES } from '../modules.mjs';

const DAG = 24 * 60 * 60 * 1000;
const T0 = Date.parse('2026-11-30T12:00:00Z');

/* ========================================================================== */
describe('het register zelf', () => {
  test('elke bron met een adapter staat in RECHTEN, en omgekeerd', () => {
    /* RECHTEN is de enige plek waar rechten staan. Een bron die hier wel een
       adapter heeft maar daar geen recht, publiceert iets zonder vastgelegd
       gebruiksrecht. */
    for (const s of bronsleutels()) {
      const b = BRONREGISTER[s];
      if (!b.adapter) continue;
      assert.ok(RECHTEN[s], `${s} heeft een adapter maar staat niet in RECHTEN`);
    }
    for (const s of Object.keys(RECHTEN)) {
      assert.ok(BRONREGISTER[s], `RECHTEN kent '${s}' maar BRONREGISTER niet`);
    }
  });

  test('elke genoemde module bestaat werkelijk in modules.mjs', () => {
    /* Een typefout in een modulesleutel zou nooit meer vuren: hij staat in
       geen enkele graaf en valt stil weg. `afhankelijkeModules()` gooit erop. */
    for (const s of bronsleutels()) assert.doesNotThrow(() => afhankelijkeModules(s), s);
  });

  test('BRONREGISTER dekt `verblijfsobject`, dat in ADAPTERS ontbreekt', () => {
    /* GEMETEN: `ADAPTERS` in bronnen.mjs noemt adres, pand, dak, opbrengst,
       netbeheerder, projecten en capaciteitskaart — maar niet
       `verblijfsobject`, terwijl `verzamelFeiten` die aanroept en register A
       hem "de brug" noemt. Een overzicht dat op ADAPTERS leunt, slaat de
       zwaarste adapter over. */
    assert.equal(ADAPTERS.verblijfsobject, undefined, 'ADAPTERS kent verblijfsobject nu wél — pas deze test aan');
    assert.match(BRONREGISTER.pdok_bag_wfs.adapter, /verblijfsobject/);
  });

  test('register B telt EP-Online twee keer: 22 bronnen, 23 codes', () => {
    /* Register B noemt in zijn samenvattingstabel 23 bronnen (12+2+3+2+2+2).
       EP-Online staat daar twee keer: B13 voor de sleutel en C1 voor de
       toestemming in een commercieel rapport. Het zijn twee blokkades op
       dezelfde bron, niet twee bronnen. */
    const codes = bronsleutels().flatMap((s) => BRONREGISTER[s].register_b || []);
    assert.equal(new Set(codes).size, codes.length, 'een B-code komt bij twee bronnen voor');
    assert.equal(codes.length, 23);
    const bronnenMetCode = bronsleutels().filter((s) => (BRONREGISTER[s].register_b || []).length > 0);
    assert.equal(bronnenMetCode.length, 22);
    assert.deepEqual(BRONREGISTER.ep_online.register_b, ['B13', 'C1']);
  });

  test('elke bron draagt een geldig gevolg, een geldige opslag en een geldig doel', () => {
    for (const s of bronsleutels()) {
      const b = BRONREGISTER[s];
      assert.ok(Object.hasOwn(GEVOLG, b.gevolg), `${s}.gevolg = ${b.gevolg}`);
      assert.ok(Object.hasOwn(OPSLAG, b.opslag), `${s}.opslag = ${b.opslag}`);
      assert.ok(Object.values(DOEL).includes(b.doel), `${s}.doel = ${b.doel}`);
      assert.ok(Object.hasOwn(GROND, b.actualisatie.grond), `${s}.actualisatie.grond`);
    }
  });

  test('een secretnaam is een NAAM en nergens een waarde', () => {
    /* Dit bestand mag de naam van een geheim dragen en nooit het geheim zelf.
       De vorm volgt RAPPORT_UITGIFTE_SLEUTEL uit uitgifte.mjs. */
    const met = bronsleutels().filter((s) => BRONREGISTER[s].secretnaam);
    assert.ok(met.length >= 1);
    for (const s of met) {
      assert.match(BRONREGISTER[s].secretnaam, /^RAPPORT_[A-Z0-9_]+$/, s);
      assert.equal(process.env[BRONREGISTER[s].secretnaam], undefined,
        `${s}: er staat een waarde in de omgeving van deze testrun`);
    }
  });

  test('een bron zonder klok heeft geen frequentie, en omgekeerd', () => {
    for (const s of bronsleutels()) {
      const a = BRONREGISTER[s].actualisatie;
      if (a.grond === GROND.GEEN_KLOK) assert.equal(a.dagen, null, s);
      else assert.ok(a.dagen > 0, `${s} heeft grond ${a.grond} maar geen frequentie`);
    }
  });
});

/* ========================================================================== */
describe('een onbekende bron is een fout, nooit een lege lijst', () => {
  test('bron() weigert en noemt de bekende sleutels', () => {
    assert.throws(() => bron('pdok_locatiesrever'), /staat niet in BRONREGISTER/);
    assert.throws(() => bron('pdok_locatiesrever'), /pdok_locatieserver/);
  });

  test('afhankelijkeModules() geeft bij een typefout GEEN leeg antwoord', () => {
    /* Dit is de gevaarlijkste uitkomst die dit bestand kan geven: een lege
       lijst leest als "er hangt niets aan deze bron". */
    assert.throws(() => afhankelijkeModules('3dbag'), /staat niet in BRONREGISTER/);
    assert.throws(() => gevolgVanUitschakelen('drie-d-bag'), /staat niet in BRONREGISTER/);
  });

  test('bronnenVoorModule() weigert een module die niet bestaat', () => {
    assert.throws(() => bronnenVoorModule('daken'), /is geen module/);
    assert.deepEqual(bronnenVoorModule('praktijkcases'), ['projecten_eigen']);
  });

  test('rechtenVan() weigert een onbekende bron, en geeft null bij een bron zonder adapter', () => {
    assert.throws(() => rechtenVan('niets'), /staat niet in BRONREGISTER/);
    assert.equal(rechtenVan('ahn'), null);
    assert.equal(rechtenVan('drie_d_bag').klantrapport, true);
  });
});

/* ========================================================================== */
describe('afhankelijkeModules — wat valt om als deze bron wegvalt', () => {
  test('het netbeheerderregister laat het hele rapport omvallen', () => {
    /* GEMETEN met stelSamen: netbeheerder LEEG → minimumset niet compleet →
       ONVOLDOENDE_DATA. */
    const a = afhankelijkeModules('netbeheerder_register');
    assert.equal(a.rapport_valt_om, true);
    const m = a.modules.find((x) => x.sleutel === 'netbeheerder');
    assert.equal(m.minimumset, true);
    assert.equal(m.gevolg, GEVOLG.MODULE_LEEG);
    assert.equal(a.fallback.gebouwd, false);
  });

  test('de 3DBAG laat de dakmodule leeglopen maar het rapport staan', () => {
    const a = afhankelijkeModules('drie_d_bag');
    assert.equal(a.rapport_valt_om, false);
    assert.equal(a.modules.find((x) => x.sleutel === 'dak').gevolg, GEVOLG.MODULE_LEEG);
    assert.equal(a.modules.find((x) => x.sleutel === 'gebouwkenmerken').gevolg, GEVOLG.DEGRADEERT);
    assert.equal(a.fallback.gebouwd, false, 'er is geen gebouwde terugval voor dakgeometrie');
  });

  test('PVGIS degradeert alleen: de dakmodule blijft GEREED', () => {
    /* GEMETEN met stelSamen: opbrengst FOUT → dak GEREED met het blok
       "Geen opbrengstindicatie". Geen vuistregel. */
    const a = afhankelijkeModules('pvgis');
    assert.equal(a.rapport_valt_om, false);
    assert.equal(a.gevolg, GEVOLG.DEGRADEERT);
    assert.equal(a.modules.length, 1);
  });

  test('Bestuurlijke Gebieden breekt de licentiepoort en niet de module', () => {
    /* GEMETEN in deze sessie: zonder bestuurlijke-gebieden.json valt de engine
       terug op data/geo/bron.json, en sleutelVoor() leest die bronregel als
       `pdok_locatieserver` — klantrapport: false. Het rapport rendert, de
       licentiepoort geeft L2 BLOKKEREND. */
    const a = afhankelijkeModules('bestuurlijke_gebieden');
    assert.equal(a.poort_valt_om, true);
    assert.equal(a.rapport_valt_om, false);
    assert.equal(a.fallback.gebouwd, true);
    assert.match(a.fallback.gevolg, /L2 BLOKKEREND/);
  });

  test('de Locatieserver sleept de hele pandketen mee', () => {
    const a = afhankelijkeModules('pdok_locatieserver');
    assert.deepEqual(a.cascade, ['verblijfsobject', 'pand', 'dak', 'opbrengst']);
    assert.equal(a.rapport_valt_om, true);
    assert.match(a.fallback.wat, /vbo_id|gemeente/);
  });

  test('gevolgVanUitschakelen zegt wanneer uitzetten veilig is', () => {
    assert.equal(gevolgVanUitschakelen('netbeheerder_register').veilig_uit, false);
    assert.equal(gevolgVanUitschakelen('drie_d_bag').veilig_uit, false);
    /* AHN hangt vandaag aan geen enkele module. Dat is een eerlijk "ja". */
    assert.equal(gevolgVanUitschakelen('ahn').veilig_uit, true);
  });

  test('TenneT draagt een waarschuwing en geen uitnodiging', () => {
    const g = gevolgVanUitschakelen('tennet');
    assert.match(g.waarschuwing, /Alle rechten zijn voorbehouden/);
  });

  test('bronnenVoorModule is het omgekeerde van het register', () => {
    for (const m of MODULES.map((x) => x.sleutel)) {
      for (const s of bronnenVoorModule(m)) {
        assert.ok(Object.hasOwn(BRONREGISTER[s].modules, m), `${s} ↔ ${m} loopt niet rond`);
      }
    }
    assert.deepEqual(bronnenVoorModule('dak').sort(), ['drie_d_bag', 'pdok_bag_wfs', 'pdok_locatieserver', 'pvgis']);
  });
});

/* ========================================================================== */
describe('statusVan — de negen statussen', () => {
  test('elke uitkomst komt uit INTEGRATIESTATUS', () => {
    const staat = beginstaat();
    const geldig = new Set(Object.values(INTEGRATIESTATUS));
    for (const s of bronsleutels()) {
      assert.ok(geldig.has(statusVan(s, staat, { nu: T0, omgeving: {} })), s);
    }
  });

  test('klaar maar nooit gesynchroniseerd is GECONFIGUREERD, niet VEROUDERD', () => {
    const staat = beginstaat();
    assert.equal(statusVan('pdok_bag_wfs', staat, { nu: T0, omgeving: {} }), INTEGRATIESTATUS.GECONFIGUREERD);
    assert.equal(isVerouderd('pdok_bag_wfs', staat, T0 + 1000 * DAG), false);
  });

  test('na een geslaagde synchronisatie is hij ACTIEF', () => {
    const staat = beginstaat();
    meldGeslaagd(staat, 'pdok_bag_wfs', { dataversie: 'ih1-aaa', nu: T0 });
    assert.equal(statusVan('pdok_bag_wfs', staat, { nu: T0, omgeving: {} }), INTEGRATIESTATUS.ACTIEF);
  });

  test('EP-Online blijft WACHT_OP_LICENTIE mét sleutel in de omgeving', () => {
    /* DE KERN VAN DE VOLGORDE. RECHTEN.ep_online staat op klantrapport: false
       met license_title "Geen open licentie". Een sleutel ontsluit het label
       intern en verandert daar niets aan. Wie de sleutelcontrole eerst zet,
       ziet een groen vinkje boven een bron die niet in een klantrapport mag. */
    const staat = beginstaat();
    const omgeving = { RAPPORT_EP_ONLINE_SLEUTEL: 'x'.repeat(40) };
    assert.equal(statusVan('ep_online', staat, { nu: T0, omgeving }), INTEGRATIESTATUS.WACHT_OP_LICENTIE);
    assert.equal(statusVan('ep_online', staat, { nu: T0, omgeving: {} }), INTEGRATIESTATUS.WACHT_OP_LICENTIE);
  });

  test('een geslaagde synchronisatie maakt een licentieblokkade niet groen', () => {
    /* De capaciteitskaart stond hier als voorbeeld, en is dat niet meer: haar
       recht voor een klantrapport is gemeten en toegestaan. `ep_online` draagt
       de blokkade nu: `klantrapport: false` met een licentie die niet is
       bevestigd. De REGEL is onveranderd — een werkende synchronisatie maakt
       een rechtenvraag niet groen — alleen het voorbeeld is verhuisd. */
    const staat = beginstaat();
    meldGeslaagd(staat, 'ep_online', { dataversie: 'ih1-bbb', nu: T0 });
    assert.equal(statusVan('ep_online', staat, { nu: T0, omgeving: {} }), INTEGRATIESTATUS.WACHT_OP_LICENTIE);
  });

  test('de capaciteitskaart is NIET meer door licentie geblokkeerd', () => {
    const staat = beginstaat();
    meldGeslaagd(staat, 'capaciteitskaart', { dataversie: 'ih1-ccc', nu: T0 });
    assert.notEqual(statusVan('capaciteitskaart', staat, { nu: T0, omgeving: {} }),
      INTEGRATIESTATUS.WACHT_OP_LICENTIE);
  });

  test('een onbevestigd recht weegt zwaarder dan een werkend endpoint', () => {
    const staat = beginstaat();
    for (const s of ['ndw', 'esri_featureservers', 'verrijkte_bag_utiliteit']) {
      assert.equal(statusVan(s, staat, { nu: T0, omgeving: {} }), INTEGRATIESTATUS.WACHT_OP_LICENTIE, s);
    }
  });

  test('een ontbrekende sleutel geeft WACHT_OP_SLEUTEL; met sleutel blijft hij onaangesloten', () => {
    const staat = beginstaat();
    assert.equal(statusVan('gsc', staat, { nu: T0, omgeving: {} }), INTEGRATIESTATUS.WACHT_OP_SLEUTEL);
    /* Met sleutel is hij nog steeds niet aangesloten: er is geen adapter. Dat
       is iets anders dan werkend, en het mag niet als ACTIEF lezen. */
    assert.equal(statusVan('gsc', staat, { nu: T0, omgeving: { RAPPORT_GSC_SLEUTEL: 'x' } }),
      INTEGRATIESTATUS.NIET_GECONFIGUREERD);
  });

  test('een tijdelijke fout is niet hetzelfde als FOUT', () => {
    const staat = beginstaat();
    meldFout(staat, 'pvgis', { waarom: 'timeout', soort: FOUTSOORT.TIJDELIJK, nu: T0 });
    assert.equal(statusVan('pvgis', staat, { nu: T0, omgeving: {} }), INTEGRATIESTATUS.TIJDELIJK_ONBEREIKBAAR);
    meldFout(staat, 'pvgis', { waarom: 'HTTP 403 na een contractwijziging', soort: FOUTSOORT.PERMANENT, nu: T0 });
    assert.equal(statusVan('pvgis', staat, { nu: T0, omgeving: {} }), INTEGRATIESTATUS.FOUT);
  });

  test('een succes NA een fout wist de fout; een fout NA een succes wint', () => {
    const staat = beginstaat();
    meldFout(staat, 'drie_d_bag', { waarom: 'HTTP 503', nu: T0 });
    meldGeslaagd(staat, 'drie_d_bag', { dataversie: 'ih1-ccc', nu: T0 + 1000 });
    assert.equal(statusVan('drie_d_bag', staat, { nu: T0 + 2000, omgeving: {} }), INTEGRATIESTATUS.ACTIEF);
    assert.equal(staat.drie_d_bag.laatste_fout, null);

    meldFout(staat, 'drie_d_bag', { waarom: 'HTTP 503', nu: T0 + 3000 });
    assert.equal(statusVan('drie_d_bag', staat, { nu: T0 + 4000, omgeving: {} }),
      INTEGRATIESTATUS.TIJDELIJK_ONBEREIKBAAR);
  });

  test('VEROUDERD vuurt NA de frequentie en niet precies erop', () => {
    /* Een poort die één dag te vroeg vuurt, wordt weggeklikt en daarna
       genegeerd. De frequentie van de levende bronnen is 30 dagen. */
    const staat = beginstaat();
    meldGeslaagd(staat, 'drie_d_bag', { dataversie: 'ih1-d', nu: T0 });
    assert.equal(isVerouderd('drie_d_bag', staat, T0 + 30 * DAG), false, 'op dag 30 is op tijd');
    assert.equal(isVerouderd('drie_d_bag', staat, T0 + 30 * DAG + 1), true);
    assert.equal(statusVan('drie_d_bag', staat, { nu: T0 + 31 * DAG, omgeving: {} }), INTEGRATIESTATUS.VEROUDERD);
    assert.equal(Math.round(ouderdomDagen('drie_d_bag', staat, T0 + 31 * DAG)), 31);
  });

  test('bewust uitgezet wint van alles behalve een juridische grens', () => {
    const staat = beginstaat();
    meldGeslaagd(staat, 'pvgis', { dataversie: 'ih1-e', nu: T0 });
    schakelUit(staat, 'pvgis', { waarom: 'de juridische toets op de opbrengstvraag loopt nog' });
    assert.equal(statusVan('pvgis', staat, { nu: T0, omgeving: {} }), INTEGRATIESTATUS.UITGESCHAKELD);
    assert.match(staat.pvgis.uit_waarom, /juridische toets/);
    schakelIn(staat, 'pvgis');
    assert.equal(statusVan('pvgis', staat, { nu: T0, omgeving: {} }), INTEGRATIESTATUS.ACTIEF);
    assert.equal(staat.pvgis.uit_waarom, undefined);
  });

  test('TenneT kan niet aangezet worden, ook niet per ongeluk', () => {
    const staat = beginstaat();
    schakelIn(staat, 'tennet');
    assert.equal(statusVan('tennet', staat, { nu: T0, omgeving: {} }), INTEGRATIESTATUS.UITGESCHAKELD);
    /* Een geslaagde synchronisatie vastleggen zou betekenen dat wij data
       hebben opgehaald die wij niet mogen hebben; dan is het logboek het
       bewijs. Daarom weigert de melding zelf. */
    assert.throws(() => meldGeslaagd(staat, 'tennet', { dataversie: 'ih1-x', nu: T0 }),
      /vast op UITGESCHAKELD/);
  });

  test('de meldingen weigeren onvolledige invoer', () => {
    const staat = beginstaat();
    assert.throws(() => meldGeslaagd(staat, 'pvgis', { nu: T0 }), /zonder dataversie/);
    assert.throws(() => meldGeslaagd(staat, 'pvgis', { dataversie: '', nu: T0 }), /zonder dataversie/);
    assert.throws(() => meldFout(staat, 'pvgis', { nu: T0 }), /zonder reden/);
    assert.throws(() => meldFout(staat, 'pvgis', { waarom: 'x', soort: 'SOMS' }), /geen FOUTSOORT/);
    assert.throws(() => schakelUit(staat, 'pvgis', {}), /zonder reden/);
    assert.throws(() => meldGeslaagd(staat, 'onbekend', { dataversie: 'a' }), /staat niet in BRONREGISTER/);
  });
});

/* ========================================================================== */
describe('het beheerdersoverzicht', () => {
  test('elke regel draagt alles wat DATA-03 vraagt', () => {
    const staat = beginstaat();
    meldGeslaagd(staat, 'drie_d_bag', { dataversie: 'ih1-abc', nu: T0 - 40 * DAG });
    meldFout(staat, 'pvgis', { waarom: 'timeout na 15 s', nu: T0 });
    const regels = overzicht(staat, { nu: T0, omgeving: {} });
    assert.equal(regels.length, bronsleutels().length);
    for (const r of regels) {
      for (const veld of ['status', 'laatste_synchronisatie', 'laatste_fout', 'dataversie',
        'actualiteit', 'rechten', 'afhankelijke_modules', 'fallback', 'secretnaam', 'kosten']) {
        assert.ok(Object.hasOwn(r, veld), `${r.sleutel} mist ${veld}`);
      }
    }
    const dak = regels.find((r) => r.sleutel === 'drie_d_bag');
    assert.equal(dak.dataversie, 'ih1-abc');
    assert.equal(dak.actualiteit.verouderd, true);
    assert.equal(dak.actualiteit.ouderdom_dagen, 40);
    assert.equal(dak.status, INTEGRATIESTATUS.VEROUDERD);
    assert.match(dak.rechten.credit, /3DBAG door tudelft3d en 3DGI/);

    const pv = regels.find((r) => r.sleutel === 'pvgis');
    assert.match(pv.laatste_fout.waarom, /timeout/);
    assert.equal(pv.laatste_fout.soort, FOUTSOORT.TIJDELIJK);
  });

  test('een bron zonder vastgelegd recht zegt dat, in plaats van niets', () => {
    const r = overzicht(beginstaat(), { nu: T0, omgeving: {} }).find((x) => x.sleutel === 'ndw');
    assert.equal(r.rechten.vastgelegd, false);
    assert.match(r.rechten.waarom, /niet noodzakelijkerwijs eigenaar/);
  });

  test('aandacht() laat alleen de bronnen zien die iets vragen', () => {
    const staat = beginstaat();
    for (const s of bronsleutels()) {
      if (BRONREGISTER[s].vaste_status) continue;
      try { meldGeslaagd(staat, s, { dataversie: 'ih1-z', nu: T0 }); } catch { /* licentie of sleutel */ }
    }
    const lijst = aandacht(staat, { nu: T0, omgeving: {} });
    assert.ok(lijst.every((r) => r.status !== INTEGRATIESTATUS.ACTIEF));
    assert.ok(lijst.some((r) => r.sleutel === 'tennet'));
    assert.ok(lijst.some((r) => r.sleutel === 'ep_online'));
    /* De negen bronnen van register A met een adapter horen hier NIET in. */
    assert.ok(!lijst.some((r) => r.sleutel === 'drie_d_bag'), JSON.stringify(lijst.map((r) => r.sleutel)));
  });

  test('aandacht() zet het zwaarste gevolg bovenaan', () => {
    /* Een lijst van zeventien bronnen die "iets" vragen, wordt niet gelezen.
       Een lijst die opent met de bron die een rapport laat omvallen, wel. */
    const staat = beginstaat();
    schakelUit(staat, 'netbeheerder_register', { waarom: 'proef' });   // RAPPORT_VALT_OM
    schakelUit(staat, 'bestuurlijke_gebieden', { waarom: 'proef' });   // POORT_VALT_OM
    schakelUit(staat, 'pvgis', { waarom: 'proef' });                   // DEGRADEERT
    const lijst = aandacht(staat, { nu: T0, omgeving: {} });
    const posities = ['netbeheerder_register', 'bestuurlijke_gebieden', 'pvgis']
      .map((s) => lijst.findIndex((r) => r.sleutel === s));
    assert.deepEqual(posities, [...posities].sort((a, b) => a - b), JSON.stringify(lijst.map((r) => r.sleutel)));
    assert.equal(lijst[0].gevolg, GEVOLG.RAPPORT_VALT_OM, JSON.stringify(lijst.map((r) => r.sleutel)));
    assert.equal(lijst.at(-1).gevolg, GEVOLG.GEEN);
  });
});

/* ========================================================================== */
describe('wijzigingsdetectie op inhoud, niet op een tijdstempel', () => {
  test('een andere sleutelorde is geen wijziging', () => {
    const a = { bouwjaar: 1996, oppervlakte: 1741, dak: { plat: 657.6, schuin: 142.7 } };
    const b = { dak: { schuin: 142.7, plat: 657.6 }, oppervlakte: 1741, bouwjaar: 1996 };
    assert.equal(inhoudshash(a), inhoudshash(b));
  });

  test('een nieuwe ophaaldatum met dezelfde inhoud is GEEN wijziging', () => {
    /* Dit is de val die de lineaire groei via de achterdeur binnenlaat: elke
       adapter zet `opgehaald` op de dag van ophalen, dus zonder deze regel is
       elke bron elke dag "gewijzigd" en invalideert elke nacht alles. */
    const maandag = { status: 'GEMETEN', opgehaald: '2026-11-30', waarde: { bouwjaar: 1996 } };
    const dinsdag = { status: 'GEMETEN', opgehaald: '2026-12-01', waarde: { bouwjaar: 1996 } };
    assert.equal(inhoudshash(maandag), inhoudshash(dinsdag));
    assert.equal(isGewijzigd(inhoudshash(maandag), dinsdag).gewijzigd, false);
  });

  test('ook een genest vluchtig veld gaat eruit', () => {
    const a = { waarde: { x: 1, bron: { ophaaldatum: '2026-10-10' } } };
    const b = { waarde: { x: 1, bron: { ophaaldatum: '2026-11-11' } } };
    assert.equal(inhoudshash(a), inhoudshash(b));
    assert.ok(VLUCHTIGE_VELDEN.includes('ophaaldatum'));
  });

  test('een echte inhoudswijziging is WEL een wijziging', () => {
    const vorige = inhoudshash({ bouwjaar: 1996 });
    assert.equal(isGewijzigd(vorige, { bouwjaar: 1997 }).gewijzigd, true);
  });

  test('een getal is niet hetzelfde als die tekst', () => {
    /* Een bron die plotseling "1741" in plaats van 1741 teruggeeft, heeft zijn
       contract gewijzigd. Dat moet een wijziging zijn en geen stilte. */
    assert.notEqual(inhoudshash({ opp: 1741 }), inhoudshash({ opp: '1741' }));
  });

  test('de orde binnen een lijst IS inhoud', () => {
    /* `verdeling` in het netbeheerderregister is op aandeel gesorteerd; de
       eerste is de grootste. Een andere orde is een andere bewering. */
    assert.notEqual(inhoudshash([{ label: 'Liander' }, { label: 'Enexis' }]),
      inhoudshash([{ label: 'Enexis' }, { label: 'Liander' }]));
  });

  test('NaN is geen null, en een leeg veld is geen ontbrekend veld', () => {
    /* JSON.stringify maakt van NaN een null, en dan is een rekenfout niet meer
       te onderscheiden van een eerlijke lege staat. */
    assert.notEqual(inhoudshash({ kwp: Number.NaN }), inhoudshash({ kwp: null }));
    assert.notEqual(inhoudshash({ label: null }), inhoudshash({}));
  });

  test('een onbekende vorige hash geldt als gewijzigd', () => {
    /* De voorzichtige kant: een rapportage die nog nooit tegen deze bron is
       gebouwd, moet gebouwd worden. */
    assert.equal(isGewijzigd(null, { x: 1 }).gewijzigd, true);
  });
});

/* ========================================================================== */
describe('de invalidatiegraaf bron → modules → rapportages', () => {
  function pandrapport(i) {
    return {
      modules: ['locatieprofiel', 'gebouwkenmerken', 'dak', 'netbeheerder', 'praktijkcases', 'vervolgstappen'],
      bronnen: ['pdok_locatieserver', 'pdok_bag_wfs', 'drie_d_bag', 'pvgis', 'bestuurlijke_gebieden',
        'netbeheerder_register', 'projecten_eigen'],
      dataversie: `dv1-pand${i}`,
    };
  }
  function gebiedsrapport(i) {
    /* Een gebiedsrapportage heeft geen gebouwkenmerken en geen dak — die staan
       in modules.mjs op `nietBij: ['gebied']` — en haalt dus geen BAG, geen
       3DBAG en geen PVGIS op. */
    return {
      modules: ['locatieprofiel', 'netbeheerder', 'praktijkcases', 'vervolgstappen'],
      bronnen: ['bestuurlijke_gebieden', 'cbs', 'netbeheerder_register', 'projecten_eigen'],
      dataversie: `dv1-gebied${i}`,
    };
  }

  function voorraad(aantalGebied, aantalPand) {
    const index = nieuweIndex();
    for (let i = 0; i < aantalGebied; i += 1) voegRapportageToe(index, `g${i}`, gebiedsrapport(i));
    for (let i = 0; i < aantalPand; i += 1) voegRapportageToe(index, `p${i}`, pandrapport(i));
    return index;
  }

  test('DE HARDE EIS — 10.000 rapportages, 12 gebruiken de bron, 12 geraakt', () => {
    const index = voorraad(9988, 12);
    assert.equal(index.perRapport.size, 10000);

    const u = geraakteRapportages(index, 'drie_d_bag');
    assert.equal(u.ids.length, 12, 'er worden niet precies twaalf rapportages geraakt');
    /* HET BEWIJS DAT DE LAST NIET MEEGROEIT: het aantal rapportages dat de
       functie heeft aangeraakt. Zonder de omgekeerde index zou dit 10.000
       zijn, want dan moet elke rapportage gevraagd worden of zij de bron
       gebruikt. */
    assert.equal(u.bezocht, 12);
    assert.equal(u.overgeslagen, 9988);
    assert.equal(u.voorraad, 10000);
    assert.deepEqual(u.ids.sort(), Array.from({ length: 12 }, (_, i) => `p${i}`).sort());
  });

  test('de last groeit niet mee: tien keer zo veel voorraad, hetzelfde werk', () => {
    const klein = geraakteRapportages(voorraad(988, 12), 'drie_d_bag');
    const groot = geraakteRapportages(voorraad(99988, 12), 'drie_d_bag');
    assert.equal(klein.bezocht, groot.bezocht);
    assert.equal(klein.ids.length, groot.ids.length);
    assert.equal(groot.voorraad, 100000);
  });

  test('een bron die ALLES voedt, raakt ook alles — de index filtert niet weg', () => {
    /* Zonder deze test zou een kapotte index ook twaalf teruggeven en de eis
       hierboven halen door simpelweg bijna niets te doen. */
    const index = voorraad(9988, 12);
    const u = geraakteRapportages(index, 'netbeheerder_register');
    assert.equal(u.ids.length, 10000);
    assert.equal(u.bezocht, 10000);
    assert.equal(u.overgeslagen, 0);
  });

  test('een ongewijzigde bron raakt NIETS en bezoekt niemand', () => {
    /* Vers is niet hetzelfde als gewijzigd. Een nachtelijke ronde die
       vaststelt dat de 3DBAG hetzelfde zegt, mag geen tienduizend rapportages
       hergenereren — en mag de actualiteitsklok wél verzetten. */
    const index = voorraad(9988, 12);
    const staat = beginstaat();
    const waarde = { opp_dak_plat_m2: 657.6, opgehaald: '2026-11-30' };

    const eerste = actualiseer(index, staat, 'drie_d_bag', waarde, { nu: T0 });
    assert.equal(eerste.gewijzigd, true, 'de eerste ronde is altijd een wijziging');
    assert.equal(eerste.ids.length, 12);

    const tweede = actualiseer(index, staat, 'drie_d_bag',
      { opp_dak_plat_m2: 657.6, opgehaald: '2026-12-07' }, { nu: T0 + 7 * DAG });
    assert.equal(tweede.gewijzigd, false);
    assert.equal(tweede.bezocht, 0, 'bij gelijke inhoud mag de index niet eens aangeraakt worden');
    assert.deepEqual(tweede.ids, []);
    assert.equal(staat.drie_d_bag.laatste_ok, T0 + 7 * DAG, 'de actualiteitsklok hoort wel verzet');
    assert.equal(statusVan('drie_d_bag', staat, { nu: T0 + 7 * DAG, omgeving: {} }), INTEGRATIESTATUS.ACTIEF);

    const derde = actualiseer(index, staat, 'drie_d_bag',
      { opp_dak_plat_m2: 700.1, opgehaald: '2026-12-07' }, { nu: T0 + 8 * DAG });
    assert.equal(derde.gewijzigd, true);
    assert.equal(derde.ids.length, 12);
  });

  test('een gebiedsrapportage wordt niet geraakt door een dakbron', () => {
    /* Ook niet wanneer iemand de bron te breed heeft aangemeld: de tweede trap
       van de graaf toetst de MODULES, en een gebiedsrapportage heeft geen dak
       en geen gebouwkenmerken. */
    const index = nieuweIndex();
    voegRapportageToe(index, 'g1', { ...gebiedsrapport(1), bronnen: ['drie_d_bag', 'netbeheerder_register'] });
    const u = geraakteRapportages(index, 'drie_d_bag');
    assert.equal(u.bezocht, 1, 'hij staat in de bronlijst, dus hij wordt wel bekeken');
    assert.deepEqual(u.ids, [], 'maar geen van zijn modules hangt aan deze bron');
  });

  test('de graaf noemt de modules van de bron', () => {
    const g = invalidatiegraaf('drie_d_bag');
    assert.deepEqual(g.modules.sort(), ['dak', 'gebouwkenmerken']);
    assert.equal(g.per_module.dak, GEVOLG.MODULE_LEEG);
    assert.equal(invalidatiegraaf('netbeheerder_register').rapport_valt_om, true);
  });

  test('een typefout in een modulesleutel of bronsleutel wordt geweigerd', () => {
    const index = nieuweIndex();
    assert.throws(() => voegRapportageToe(index, 'x', { modules: ['daken'] }), /kent die niet/);
    assert.throws(() => voegRapportageToe(index, 'x', { modules: ['dak'], bronnen: ['3dbag'] }),
      /staat niet in BRONREGISTER/);
    assert.throws(() => voegRapportageToe(index, '', { modules: [] }), /zonder id/);
    assert.throws(() => geraakteRapportages(index, 'drieDBag'), /staat niet in BRONREGISTER/);
    assert.equal(index.perRapport.size, 0, 'een geweigerde rapportage mag niet half in de index staan');
    /* Zonder staat is er geen vorige hash, en dan zou alles altijd gewijzigd
       zijn. Dat moet een duidelijke weigering zijn en geen TypeError. */
    assert.throws(() => actualiseer(index, null, 'pvgis', { x: 1 }), /heeft een staat nodig/);
  });

  test('afmelden haalt de rapportage ook uit de bronlijsten', () => {
    /* Anders blijft de index groeien met rapportages die niet meer bestaan, en
       dan loopt `bezocht` alsnog op met de historie. */
    const index = voorraad(10, 3);
    assert.equal(geraakteRapportages(index, 'drie_d_bag').bezocht, 3);
    verwijderRapportage(index, 'p0');
    assert.equal(geraakteRapportages(index, 'drie_d_bag').bezocht, 2);
    assert.equal(index.perRapport.size, 12);
    /* Een onbekend id afmelden is geen fout: het resultaat is al bereikt. */
    assert.doesNotThrow(() => verwijderRapportage(index, 'bestaat-niet'));
  });

  test('zonder bronnen volgt de brede kant uit de modules — een overschatting', () => {
    const index = nieuweIndex();
    voegRapportageToe(index, 'breed', { modules: ['locatieprofiel', 'netbeheerder'] });
    const r = index.perRapport.get('breed');
    assert.ok(r.bronnen.has('pdok_bag_wfs'), 'de brede kant neemt de BAG mee via locatieprofiel');
    assert.ok(r.bronnen.has('capaciteitskaart'), 'en de capaciteitskaart via netbeheerder');
    /* De brede kant invalideert dus te veel en nooit te weinig. Dat is de
       juiste richting om in te falen. */
    assert.ok(!r.bronnen.has('drie_d_bag'), 'zonder dakmodule geen dakbron');
  });

  test('sleutelsUitRapport leest de bronnamen van een echt rapportobject', () => {
    const rapport = {
      modules: [{ sleutel: 'dak' }, { sleutel: 'netbeheerder' }, { sleutel: 'verzonnen' }],
      bronnen: ['3DBAG', 'PVGIS (JRC, Europese Commissie)', 'aanname van Vibe Energy',
        'Netbeheerderregister (eigen afgeleide)', 'Kadaster Koopsommenregister'],
      dataversie: 'dv1-abc',
    };
    const u = sleutelsUitRapport(rapport);
    assert.deepEqual(u.bronnen, ['drie_d_bag', 'pvgis', 'netbeheerder_register']);
    assert.deepEqual(u.modules, ['dak', 'netbeheerder'], 'een onbekende modulesleutel gaat eruit');
    /* Een onbekende bronnaam wordt NIET stil weggelaten: wat niet in de index
       staat, invalideert nooit, en dan staat er maanden een oud getal. */
    assert.deepEqual(u.onbekend, ['Kadaster Koopsommenregister']);
  });
});

/* ========================================================================== */
describe('de uitzonderingenwachtrij met exponentiële backoff', () => {
  test('de wachttijden lopen op en worden afgetopt', () => {
    const o = { ...WACHTRIJ_STANDAARD };
    assert.deepEqual([1, 2, 3, 4, 5, 6].map((p) => wachttijdMs(p, o)),
      [60000, 120000, 240000, 480000, 960000, 1920000]);
    /* Zonder plafond staat poging 20 op elf dagen en is de wachtrij in de
       praktijk een prullenbak. */
    assert.equal(wachttijdMs(40, o), o.max_ms);
  });

  test('een permanente fout wordt NIET opnieuw geprobeerd', () => {
    /* Exponentiële backoff op een 401 is zes nutteloze verzoeken en een
       storing die daarna nog steeds niemand heeft gezien. */
    const w = nieuweWachtrij();
    const item = zetInWachtrij(w, {
      bron: 'ep_online', waarom: 'HTTP 401 zonder sleutel',
      soort: FOUTSOORT.PERMANENT, nu: T0,
    });
    assert.match(item.opgegeven_waarom, /vraagt een mens/);
    assert.deepEqual(gereedVoorPoging(w, T0 + 365 * DAG), []);
    assert.equal(uitzonderingen(w, T0).opgegeven.length, 1);
    assert.equal(uitzonderingen(w, T0).wachtend.length, 0);
  });

  test('gereedVoorPoging wacht tot de tijd om is — en dan ook echt', () => {
    const w = nieuweWachtrij();
    zetInWachtrij(w, { bron: 'pvgis', waarom: 'timeout', nu: T0 });
    assert.deepEqual(gereedVoorPoging(w, T0 + 59999), []);
    assert.equal(gereedVoorPoging(w, T0 + 60000).length, 1);
  });

  test('opnieuw melden zet de poging niet terug naar één', () => {
    /* Dat zou de backoff uitschakelen en de bron voor altijd op de basistijd
       laten hameren. */
    const w = nieuweWachtrij();
    zetInWachtrij(w, { bron: 'pvgis', waarom: 'timeout', nu: T0 });
    zetInWachtrij(w, { bron: 'pvgis', waarom: 'timeout', nu: T0 + 60000 });
    const item = w.rij.get('pvgis');
    assert.equal(item.poging, 2);
    assert.equal(item.volgende, T0 + 60000 + 120000);
  });

  test('boven het maximum wordt hij opgegeven, met zijn reden', () => {
    const w = nieuweWachtrij({ max_pogingen: 3 });
    zetInWachtrij(w, { bron: 'drie_d_bag', waarom: 'HTTP 503', nu: T0 });
    meldPogingMislukt(w, 'drie_d_bag', { nu: T0 + 1 });
    meldPogingMislukt(w, 'drie_d_bag', { nu: T0 + 2 });
    assert.equal(w.rij.get('drie_d_bag').poging, 3);
    const op = meldPogingMislukt(w, 'drie_d_bag', { nu: T0 + 3 });
    assert.equal(w.rij.has('drie_d_bag'), false);
    assert.equal(op.pogingen, 3);
    assert.match(op.opgegeven_waarom, /na 3 pogingen/);
    assert.deepEqual(gereedVoorPoging(w, T0 + 365 * DAG), [], 'een opgegeven bron komt nooit meer terug');
  });

  test('een geslaagde poging haalt hem uit beide lijsten', () => {
    const w = nieuweWachtrij({ max_pogingen: 1 });
    zetInWachtrij(w, { bron: 'pvgis', waarom: 'timeout', nu: T0 });
    meldPogingMislukt(w, 'pvgis', { nu: T0 + 1 });
    assert.equal(uitzonderingen(w, T0).opgegeven.length, 1);
    meldPogingGelukt(w, 'pvgis');
    assert.deepEqual(uitzonderingen(w, T0), { wachtend: [], opgegeven: [] });
  });

  test('de wachtrij weigert onzin', () => {
    const w = nieuweWachtrij();
    assert.throws(() => zetInWachtrij(w, { bron: 'pvgis', nu: T0 }), /zonder reden/);
    assert.throws(() => zetInWachtrij(w, { bron: 'pvgisje', waarom: 'x' }), /staat niet in BRONREGISTER/);
    assert.throws(() => zetInWachtrij(w, { bron: 'pvgis', waarom: 'x', soort: 'MISSCHIEN' }), /geen FOUTSOORT/);
    assert.throws(() => meldPogingMislukt(w, 'pvgis', { nu: T0 }), /staat niet in de wachtrij/);
    /* Een backoff die niet oploopt, is geen backoff. */
    assert.throws(() => nieuweWachtrij({ factor: 1 }), /loopt niet op/);
    assert.throws(() => nieuweWachtrij({ basis_ms: 0 }), /groter dan nul/);
    assert.throws(() => nieuweWachtrij({ max_pogingen: 0 }), /minstens 1/);
  });

  test('de spreiding is deterministisch en verschilt per bron', () => {
    /* Een toevallige backoff is niet te toetsen, en een niet-getoetste retry
       is een retry waarvan niemand weet of hij ooit stopt. Zonder spreiding
       proberen alle bronnen na een storing in dezelfde seconde opnieuw. */
    const o = { ...WACHTRIJ_STANDAARD, spreiding: 0.2 };
    const a1 = wachttijdMs(1, o, 'pvgis');
    const a2 = wachttijdMs(1, o, 'pvgis');
    const b1 = wachttijdMs(1, o, 'drie_d_bag');
    assert.equal(a1, a2, 'tweemaal dezelfde sleutel moet dezelfde wachttijd geven');
    assert.notEqual(a1, b1, 'twee bronnen moeten niet in dezelfde seconde terugkomen');
    for (const v of [a1, b1]) {
      assert.ok(v >= 60000 && v <= 72000, `${v} valt buiten de basistijd plus 20 %`);
    }
  });
});

/* ========================================================================== */
describe('actualiteitswaarschuwingen', () => {
  test('op tijd geeft geen waarschuwing, één dag te laat wel', () => {
    const staat = beginstaat();
    meldGeslaagd(staat, 'drie_d_bag', { dataversie: 'ih1-a', nu: T0 });
    assert.deepEqual(actualiteitswaarschuwingen(staat, { nu: T0 + 30 * DAG, omgeving: {} }), []);
    const w = actualiteitswaarschuwingen(staat, { nu: T0 + 31 * DAG, omgeving: {} });
    assert.equal(w.length, 1);
    assert.equal(w[0].bron, 'drie_d_bag');
    assert.equal(w[0].status, INTEGRATIESTATUS.VEROUDERD);
    assert.equal(w[0].te_laat_dagen, 1);
    assert.equal(w[0].frequentie_dagen, 30);
    assert.deepEqual(w[0].modules.sort(), ['dak', 'gebouwkenmerken']);
    /* Een verouderde bron levert GEEN benadering van zijn nieuwe waarde; hij
       levert een opdracht om hem op te halen. */
    assert.match(w[0].wat_nu, /opnieuw ophalen/);
  });

  test('de waarschuwing noemt hoeveel rapportages erop staan', () => {
    const index = nieuweIndex();
    for (let i = 0; i < 7; i += 1) {
      voegRapportageToe(index, `p${i}`, { modules: ['dak'], bronnen: ['drie_d_bag'] });
    }
    const staat = beginstaat();
    meldGeslaagd(staat, 'drie_d_bag', { dataversie: 'ih1-a', nu: T0 });
    const w = actualiteitswaarschuwingen(staat, { nu: T0 + 60 * DAG, index, omgeving: {} });
    assert.equal(w[0].rapportages, 7);
    /* Zonder index weten wij het niet, en dan staat er `null` en geen nul.
       Een nul zou lezen als "er staat niets op deze bron". */
    assert.equal(actualiteitswaarschuwingen(staat, { nu: T0 + 60 * DAG, omgeving: {} })[0].rapportages, null);
  });

  test('wie een rapport laat omvallen, staat bovenaan', () => {
    const staat = beginstaat();
    meldGeslaagd(staat, 'drie_d_bag', { dataversie: 'ih1-a', nu: T0 - 400 * DAG });
    meldGeslaagd(staat, 'netbeheerder_register', { dataversie: 'ih1-b', nu: T0 - 370 * DAG });
    const w = actualiteitswaarschuwingen(staat, { nu: T0, omgeving: {} });
    assert.equal(w[0].bron, 'netbeheerder_register', 'de minimumsetbron hoort eerst');
    assert.equal(w[0].rapport_valt_om, true);
    assert.ok(w.some((x) => x.bron === 'drie_d_bag'));
  });

  test('een bron zonder klok veroudert nooit, ook niet na jaren', () => {
    /* IBIS, AHN en de andere niet-aangesloten bronnen hebben geen
       synchronisatie en dus niets om te verouderen. Een waarschuwing over een
       bron die nooit is opgehaald, is ruis die de echte waarschuwingen
       onzichtbaar maakt. */
    const staat = beginstaat();
    const w = actualiteitswaarschuwingen(staat, { nu: T0 + 10000 * DAG, omgeving: {} });
    assert.deepEqual(w, []);
    assert.equal(isVerouderd('ibis', staat, T0 + 10000 * DAG), false);
  });
});
