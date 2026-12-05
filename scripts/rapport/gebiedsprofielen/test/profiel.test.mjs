/* ============================================================================
   TOETSEN · HET PROFIEL EN ZIJN DRIE PROJECTIES
   ----------------------------------------------------------------------------
   De metingen in deze toetsen zijn de getallen die op 30 november 2026 werkelijk
   zijn gemeten: Arnhem 93.276 panden, 93.812 verblijfsobjecten in de woonplaats
   Arnhem, en het zonvermogen uit CBS 85005NED periode 2025JJ00.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  maakGebiedsprofiel, voorRapportage, voorSeo, voorAuthority, voegProfielenSamen, rechtenVoor,
} from '../profiel.mjs';
import { maakGebied } from '../../gebieden/entiteiten.mjs';
import { STATUS } from '../../bronnen.mjs';
import { gebiedModule } from '../../module-gebied.mjs';
import { MODULESTATUS } from '../../contracten.mjs';

const ARNHEM = maakGebied({
  soort: 'gemeente', identificatie: 'GM0202', naam: 'Arnhem', jaargang: 2026,
  ouder: { soort: 'provincie', identificatie: 'PV25', naam: 'Gelderland' },
}).gebied;

const METINGEN = {
  panden_totaal: { waarde: 93276, route: 'bag_wfs_telling', methode: 'fes:Intersects op bag:pand, resultType=hits', peildatum: '2026-11-30' },
  verblijfsobjecten_totaal: { waarde: 93812, route: 'bag_wfs_telling', methode: "bag:verblijfsobject met woonplaats = 'Arnhem'" },
  zon: { totaal_kwp: 122408, veld_kwp: 12898, installaties: 21847, periode: '2025JJ00' },
};

function profielVan(extra = {}, zon = {}) {
  const uit = maakGebiedsprofiel({ gebied: ARNHEM, metingen: { ...METINGEN, ...extra }, peildatum: '2026-11-30', zon });
  assert.equal(uit.ok, true, uit.waarom);
  return uit.profiel;
}

test('een profiel hangt aan een entiteit en niet aan een naam', () => {
  assert.equal(maakGebiedsprofiel({ gebied: null }).ok, false);
  assert.match(maakGebiedsprofiel({ gebied: { naam: 'Arnhem' } }).waarom, /stabiele identificatie/);
});

test('het profiel draagt gebied, peildatum, dataversie en dekking', () => {
  const p = profielVan();
  assert.equal(p.gebied.identificatie, 'GM0202');
  assert.equal(p.gebied.identificatie_jaargang, '2026GM0202');
  assert.equal(p.peildatum, '2026-11-30');
  assert.match(p.dataversie, /^ih1-[0-9a-f]{16}$/);
  assert.equal(p.dekking.noemer_panden, 93276);
  assert.equal(p.dekking.zonder_noemer, false);
});

test('dezelfde metingen geven dezelfde dataversie, andere metingen niet', () => {
  const a = profielVan();
  const b = profielVan();
  assert.equal(a.dataversie, b.dataversie);
  const c = profielVan({ panden_totaal: { ...METINGEN.panden_totaal, waarde: 93277 } });
  assert.notEqual(a.dataversie, c.dataversie);
});

test('zonder pandtelling is er geen noemer en vervalt alles', () => {
  const uit = maakGebiedsprofiel({ gebied: ARNHEM, metingen: { zon: METINGEN.zon } });
  assert.equal(uit.ok, true);
  assert.equal(uit.profiel.dekking.zonder_noemer, true);
  assert.match(uit.profiel.velden.panden_totaal.waarom, /vervalt het hele profiel mee/);
});

test('het dakoppervlak vervalt met de gemeten reden en niet met stilte', () => {
  const p = profielVan();
  const d = p.velden.dakoppervlak_som_m2;
  assert.equal(d.vervallen, true);
  assert.match(d.waarom, /de BAG draagt geen dakoppervlak/);
  assert.match(d.waarom, /4\.905 B per pand/);
  assert.match(d.waarom, /1\.061 B per pand/);
});

test('met een dakmeting staan de drie dakvelden en de zonladder erin', () => {
  const p = profielVan({
    dak: { plat_m2: 1200000, schuin_m2: 1800000, panden_met_dakmeting: 91000, dakvlakken: 190000, route: 'drie_d_bag_tegels' },
  }, { drempel_m2: 250, panden_boven_drempel: 3100 });
  assert.equal(p.velden.dakoppervlak_som_m2.waarde, 3000000);
  assert.equal(p.velden.dakoppervlak_plat_m2.waarde, 1200000);
  assert.equal(p.velden.dakoppervlak_schuin_m2.waarde, 1800000);
  assert.match(p.velden.dakoppervlak_som_m2.dekking, /over 91\.000 van de 93\.276 panden/);
  assert.equal(p.velden.dakvlakken_aantal.noemer.soort, 'DAKVLAK');
  assert.equal(p.zon.gevuld, 3, 'theoretisch, te onderzoeken en geïnstalleerd');
  assert.ok(p.zon.benutting.waarde > 0);
});

test('het zonvermogen trekt het veldvermogen af', () => {
  const p = profielVan();
  assert.equal(p.velden.zon_geinstalleerd_kwp.waarde, 109510);
  assert.equal(p.velden.zon_geinstalleerd_kwp.noemer.soort, 'INSTALLATIE');
  assert.match(p.velden.zon_geinstalleerd_kwp.methode, /minus A050178/);
});

test('een bouwjaarverdeling die niet sluit, vervalt', () => {
  const p = profielVan({
    bouwjaar: {
      klassen: [{ sleutel: 'tot_1945', label: 'tot 1945', panden: 1000 }],
      na_peiljaar: 0, onbekend: 0, route: 'bag_wfs_telling', methode: 'hits per klasse',
    },
  });
  assert.equal(p.velden.bouwjaar_klassen.vervallen, true);
  assert.match(p.velden.bouwjaar_klassen.waarom, /geen restpost/);
});

test('een sluitende bouwjaarverdeling draagt haar posten', () => {
  const p = profielVan({
    bouwjaar: {
      klassen: [{ sleutel: 'tot_1945', label: 'tot 1945', panden: 90000 }],
      na_peiljaar: 0, onbekend: 3276, peiljaar: 2026, route: 'bag_wfs_telling', methode: 'hits per klasse',
    },
  });
  const b = p.velden.bouwjaar_klassen;
  assert.equal(b.vervallen, false);
  assert.equal(b.waarde, 90000);
  assert.equal(b.sluit, true);
  assert.equal(b.posten.length, 3);
});

test('de gebruiksfunctie mag overlappen en zegt dat dan', () => {
  const p = profielVan({
    gebruiksdoel: {
      posten: [{ label: 'woonfunctie', panden: 80000 }, { label: 'overige gebruiksfunctie', panden: 30000 }],
      panden_met_functie: 90000, route: 'bag_wfs_panden', methode: 'uit de opgehaalde panden',
    },
  });
  const g = p.velden.gebruiksdoel_posten;
  assert.equal(g.vervallen, false);
  assert.equal(g.waarde, 90000, 'de waarde is het aantal panden met een functie, niet de som van de posten');
  assert.equal(g.som_posten, 110000);
  assert.match(g.let_op, /tel ze niet op/);
  assert.match(g.let_op, /437 van 869 panden/);
});

test('alleen de gevulde velden leveren bronnen, en de rechten kloppen', () => {
  const p = profielVan();
  assert.deepEqual(p.licentiebevindingen, []);
  assert.ok(p.bronnen.includes('PDOK BAG WFS (bag:pand)'));
  assert.ok(p.bronnen.includes('CBS (tabel 85005NED)'));
  assert.ok(!p.bronnen.includes('3DBAG (data.3dbag.nl, tegeluitgave v20250903)'), 'zonder dakmeting hoort de 3DBAG er niet bij');
});

test('rechtenVoor meldt een bronnaam die L1 niet kan plaatsen', () => {
  const uit = rechtenVoor('Een Of Andere Nieuwe Bron');
  assert.equal(uit.ok, false);
  assert.match(uit.waarom, /BRONSLEUTEL kent er geen patroon voor/);
  assert.equal(rechtenVoor('PDOK BAG WFS (bag:pand)').klantrapport, true);
  assert.equal(rechtenVoor('aanname van Vibe Energy').eigen, true);
});

/* --------------------------------------------------------- DE PROJECTIES */
test('voorRapportage levert de WAARDE-vorm die het bestaande blad rendert', () => {
  const p = profielVan({
    bouwjaar: {
      klassen: [{ sleutel: 'tot_1945', label: 'tot 1945', panden: 90000 }],
      na_peiljaar: 0, onbekend: 3276, peiljaar: 2026, route: 'bag_wfs_telling', methode: 'hits per klasse',
    },
  });
  const feit = voorRapportage(p);
  assert.equal(feit.status, STATUS.GEMETEN);
  assert.equal(feit.waarde.panden_totaal, 93276);
  assert.equal(feit.waarde.gebied.methode, 'POLYGOON_INTERSECTS');
  assert.equal(feit.waarde.gebied.uit_profiel, true);

  /* DE ECHTE TOETS: de bestaande module maakt hier een blad van. Gaat dat
     stuk, dan is de aansluiting geen aansluiting. */
  const module = gebiedModule({ gebiedsaggregatie: feit }, { entiteit: 'gebied' });
  assert.equal(module.status, MODULESTATUS.GEREED, module.waarom);
  /* GEEN VAST AANTAL BLOKKEN MEER. Hier stond `blokken.length >= 5`, en dat
     getal hield sinds §8 de reparatie tegen die het moest bewaken: de
     oppervlaktabel verhuist naar de bijlage zodra zij geen gemeten som
     draagt, en dan zakt de kern onder de vijf zonder dat er iets mis is.
     Wat deze toets wil weten is of het BLAD er komt, en dat is te zien aan de
     onderdelen waaruit het bestaat: een kerncijferblok met de telling erin, en
     de oppervlaktabel in een van de twee documenten. */
  assert.ok((module.blokken || []).length > 0, 'de module levert geen enkel kernblok');
  const alleBlokken = [...(module.blokken || []), ...(module.bijlage?.blokken || [])];
  assert.ok(alleBlokken.some((b) => b.kop && b.kop.startsWith('Oppervlak')),
    'de oppervlaktabel ontbreekt in zowel de kern als de bijlage');
  const kpi = module.blokken.find((b) => b.soort === 'kpi');
  assert.equal(kpi.kpis[0].waarde, '93.276');
});

test('voorRapportage weigert een profiel zonder pandtelling', () => {
  const uit = maakGebiedsprofiel({ gebied: ARNHEM, metingen: {} });
  const feit = voorRapportage(uit.profiel);
  assert.equal(feit.status, STATUS.ONBEKEND);
  const module = gebiedModule({ gebiedsaggregatie: feit }, { entiteit: 'gebied' });
  assert.equal(module.status, MODULESTATUS.LEEG);
});

test('NAAD 1 IS GELEGD: de module toont het dakoppervlak uit het profiel', () => {
  /* DEZE TOETS IS OMGEZET, en dat is waarvoor hij bestond.

     Hij pinde vast dat `oppervlakBlok()` in module-gebied.mjs het
     dakoppervlak ONVOORWAARDELIJK op een streep zette, met de tekst "de BAG
     draagt dit gegeven niet". Dat is waar over de BAG en niet over dit
     rapport: een vooraf berekend profiel draagt het getal wel, uit de 3DBAG.

     De push is nu voorwaardelijk. Met een som EN een noemer komt het getal op
     het blad; zonder blijft de streep staan met de reden die deze laag zelf
     meegeeft. Die tweede helft staat in de toets eronder. */
  const p = profielVan({
    dak: { plat_m2: 1200000, schuin_m2: 1800000, panden_met_dakmeting: 91000, route: 'drie_d_bag_tegels' },
  });
  const feit = voorRapportage(p);
  assert.equal(feit.waarde.dakoppervlak.som_m2, 3000000, 'het profiel draagt het getal');

  const module = gebiedModule({ gebiedsaggregatie: feit }, { entiteit: 'gebied' });
  /* IN BEIDE DOCUMENTEN GEZOCHT. Sinds §8 volgt deze tabel haar eigen inhoud:
     mét een gemeten som draagt zij kerncijfers en staat zij in de kern, zonder
     som draagt zij alleen de reden en staat zij in de bijlage. Dit geval heeft
     een som, dus hij hoort in de kern te staan — maar wat deze toets MEET is
     de som zelf, en dan is zoeken in allebei eerlijker dan de vindplaats
     meebewijzen. */
  const tabel = [...(module.blokken || []), ...(module.bijlage?.blokken || [])]
    .find((b) => b.kop && b.kop.startsWith('Oppervlak'));
  assert.ok(tabel, 'de oppervlaktabel ontbreekt in zowel de kern als de bijlage');
  const rij = tabel.rijen.find((r) => r[0] === 'Dakoppervlak');
  assert.notEqual(rij[1], '—', 'het profiel draagt een som; dan hoort er geen streep te staan');
  assert.match(rij[1], /3\.000\.000 m²/, `de som hoort op het blad te staan, kreeg "${rij[1]}"`);

  /* DE NOEMER HOORT ERBIJ. Een som over een onbekend aantal panden is geen
     meting, en dat is precies de regel die het grondvlak hierboven al volgt. */
  assert.match(rij[2], /91\.000 panden/, `de verantwoording noemt de noemer niet: "${rij[2]}"`);
});

test('en zonder dakmeting blijft de streep staan MET de reden van deze laag', () => {
  /* De keerzijde. Zou de push onvoorwaardelijk de som gaan afdrukken, dan zou
     een profiel zonder 3DBAG-tegels een leeg of verzonnen getal krijgen. */
  const feit = voorRapportage(profielVan());
  const module = gebiedModule({ gebiedsaggregatie: feit }, { entiteit: 'gebied' });
  /* IN BEIDE DOCUMENTEN GEZOCHT: zonder gemeten som staat deze tabel sinds §8
     in de technische bijlage — zij draagt dan uitsluitend de reden waarom er
     niets staat. Wat deze toets meet is die streep MET de reden, en dat
     verandert niet met het blad waarop zij belandt. */
  const tabel = [...(module.blokken || []), ...(module.bijlage?.blokken || [])]
    .find((b) => b.kop && b.kop.startsWith('Oppervlak'));
  assert.ok(tabel, 'de oppervlaktabel ontbreekt in zowel de kern als de bijlage');
  const rij = tabel.rijen.find((r) => r[0] === 'Dakoppervlak');
  assert.equal(rij[1], '—', 'zonder dakmeting hoort hier een streep te staan en geen schatting');
  assert.ok(rij[2] && rij[2].length > 20, 'en een streep zonder reden is onbruikbaar');
});

test('voorSeo laat alleen publieke velden door en noemt de credits', () => {
  const seo = voorSeo(profielVan());
  assert.equal(seo.ok, true);
  assert.ok(seo.velden.length >= 3);
  for (const v of seo.velden) assert.ok(v.dekking, `${v.sleutel} draagt geen dekking`);
  assert.ok(seo.credits.some((c) => /BAG/.test(c)));
  assert.ok(seo.credits.some((c) => /CBS/.test(c)));
});

test('voorSeo weert een veld waarvan de bron niet publiek mag', () => {
  /* De capaciteitskaart staat in RECHTEN op publiek: false en klantrapport:
     false. Een profiel dat zo'n veld zou dragen, hoort het hier kwijt te
     raken. Wij bouwen dat geval met een handgezet veld, want geen enkele
     gemeten route levert het. */
  const p = profielVan();
  const nep = {
    ...p,
    velden: {
      ...p.velden,
      panden_totaal: { ...p.velden.panden_totaal, bron: 'Capaciteitskaart Netbeheer Nederland' },
    },
  };
  const seo = voorSeo(nep);
  assert.ok(seo.geweerd.some((g) => g.veld === 'panden_totaal' && /publiek: false/.test(g.waarom)));
});

test('voorAuthority noemt wat er niet is gemeten', () => {
  const a = voorAuthority(profielVan());
  assert.ok(a.niet_gemeten.length >= 3);
  assert.ok(a.niet_gemeten.some((x) => x.sleutel === 'dakoppervlak_som_m2'));
  assert.equal(a.zon.ontbrekend.length, 4, 'vier van de vijf sporten ontbreken zonder dakmeting');
  assert.match(a.zon.aanname_paneelvlak, /paneelvlak per kWp/);
});

/* ------------------------------------------------------- SAMENVOEGEN */
function klein(code, naam, panden) {
  return maakGebiedsprofiel({
    gebied: maakGebied({
      soort: 'gemeente', identificatie: code, naam, jaargang: 2026,
      ouder: { soort: 'provincie', identificatie: 'PV25' },
    }).gebied,
    metingen: { panden_totaal: { waarde: panden, route: 'bag_wfs_telling', methode: 'hits' } },
    peildatum: '2026-11-30',
  }).profiel;
}

test('twee losse gemeenten mogen worden opgeteld', () => {
  const uit = voegProfielenSamen([klein('GM0202', 'Arnhem', 93276), klein('GM0293', 'Westervoort', 6000)], {
    gebied: { soort: 'provincie', identificatie: 'PV25', naam: 'netgebied' },
  });
  assert.equal(uit.ok, true);
  assert.equal(uit.velden.panden_totaal.waarde, 99276);
  assert.match(uit.velden.panden_totaal.methode, /som over 2 gemeenteprofielen/);
});

test('een verdeelde gemeente blokkeert de netgebiedssom', () => {
  const uit = voegProfielenSamen([klein('GM0202', 'Arnhem', 93276), klein('GM1696', 'Zevenaar', 20000)], {
    gebied: { soort: 'provincie', identificatie: 'PV25', naam: 'netgebied Liander' },
    aandeelVan: (g) => (g.identificatie === 'GM1696' ? 53.5 : 100),
  });
  assert.equal(uit.ok, false);
  assert.match(uit.waarom, /niet heel bij deze verzameling/);
});

test('een veld dat niet in alle profielen staat, wordt niet opgeteld', () => {
  const metZon = profielVan();
  const zonder = klein('GM0293', 'Westervoort', 6000);
  const uit = voegProfielenSamen([metZon, zonder], { gebied: { soort: 'provincie', identificatie: 'PV25', naam: 'twee' } });
  assert.equal(uit.ok, true);
  assert.ok(uit.niet_samengevoegd.some((x) => x.veld === 'zon_geinstalleerd_kwp'));
  assert.ok(uit.niet_samengevoegd.some((x) => x.veld === 'bouwjaar_klassen' && /verdelingen worden niet opgeteld/.test(x.waarom)));
});

test('samenvoegen zonder doelgebied of zonder profielen weigert', () => {
  assert.equal(voegProfielenSamen([]).ok, false);
  assert.equal(voegProfielenSamen([klein('GM0202', 'Arnhem', 1)], {}).ok, false);
});
