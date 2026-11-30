/* ============================================================================
   TOETSEN — ACTUALITEIT EN CACHE-INVALIDATIE
   ----------------------------------------------------------------------------
   De eis die hier het zwaarst weegt: EEN DATASET ZONDER MEETDATUM WORDT NIET
   STIL ALS ACTUEEL BEHANDELD. Dat is geen netheid. `isVerouderd()` in
   integratiebeheer.mjs geeft met opzet `false` wanneer er nooit is
   gesynchroniseerd, en zonder een eigen oordeel valt zo'n bestand daarmee in
   een gat: niet actueel, niet verouderd, in geen enkele lijst.

   Verder: de invalidatie mag NIETS uitvoeren, en bij gelijke inhoud mag er
   NIETS worden aangeraden.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  actualiteitPerBron, actualiteitPerDataset, actualiteitSamenvatting,
  staatUitSchijf, peilmoment, ACTUALITEIT,
} from '../actualiteit.mjs';
import {
  invalidatieplan, herbouwketen, draaiboek, indexUitRapporten, datasethash, isOphaalscript, SOORT,
} from '../invalidatie.mjs';
import { herkomstVan, naarDatum, bronnamenVan, datumvelden, DATUMVELDEN } from '../datasetherkomst.mjs';
import { inhoudshash } from '../../rapport/actualisatie.mjs';
import { INTEGRATIESTATUS } from '../../rapport/contracten.mjs';
import { GEVOLG } from '../../rapport/integratiebeheer.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WORTEL } from '../codelezer.mjs';

/* Een vaste peildatum, zodat de toetsen morgen niet van kleur veranderen.
   30 november 2026 is de dag waarop deze meting is gedaan. */
const NU = Date.parse('2026-11-30T12:00:00Z');

describe('de meetdatum uit een dataset', () => {
  test('`conversie` is GEEN datumveld — de deeltekstval', () => {
    /* Een eerste proefmeting zocht veldnamen die 'versie' bevatten en meldde
       daarmee vijftig inhoudsbestanden als gedateerd, want elk sector- en
       kennisbestand draagt een blok `conversie`. */
    assert.ok(!DATUMVELDEN.includes('versie'));
    const velden = datumvelden({ conversie: { kop: 'iets' }, _versie: '1.0.0' });
    assert.deepEqual(velden, []);
  });

  test('een CBS-jaarrecord wordt 1 januari en niet 31 december', () => {
    assert.equal(naarDatum('2026JJ00'), '2026-01-01');
    assert.equal(naarDatum('2026KW03'), '2026-07-01');
    assert.equal(naarDatum('2026-10-10'), '2026-10-10');
    assert.equal(naarDatum('geen datum'), null);
  });

  test('de OUDSTE datum stuurt het oordeel, niet de ophaaldatum', () => {
    /* vestigingen.json is op 10 oktober opgehaald maar draagt een jaarcijfer
       over 2026. Het cijfer is dus bijna een jaar oud, niet zeven weken. */
    const h = herkomstVan('data/bewijs/vestigingen.json');
    assert.ok(h.datums.some((d) => d.veld === 'bron_datum' && d.waarde === '2026-10-10'));
    assert.ok(h.datums.some((d) => d.veld === 'periode' && d.waarde === '2026JJ00'));
    assert.equal(h.oudste, '2026-01-01');
  });

  test('een afgeleide met twee bronvelden levert twee bronnamen op', () => {
    const h = herkomstVan('data/bewijs/netbeheerders.json');
    const velden = h.bronnen.map((b) => b.veld);
    assert.ok(velden.includes('bron_netbeheergebieden'));
    assert.ok(velden.includes('bron_gemeentegrenzen'));
    assert.equal(h.soort, 'GEMETEN_EXTERN');
  });

  test('een bron die één niveau diep staat wordt gevonden', () => {
    /* prijsstaffels.json draagt op het hoogste niveau geen bron; de
       SPRILA-bedragen staan onder `groepen.sprila.bron`. */
    const h = herkomstVan('data/prijzen/prijsstaffels.json');
    assert.ok(h.sleutels.includes('rvo_subsidies'),
      'zonder de diepe lezing is er geen code-afgeleide verbinding tussen de subsidiemodule en RVO');
    assert.ok(h.bronnen.some((b) => b.veld === 'groepen.sprila.bron'));
  });

  test('een redactioneel bestand heet GEEN_HERKOMST en niet "zonder meetdatum"', () => {
    const h = herkomstVan('data/inhoud/sector/retail.json');
    assert.equal(h.soort, 'GEEN_HERKOMST');
    assert.deepEqual(h.bronnen, []);
    assert.deepEqual(h.datums, []);
  });

  test('een `*_url`-veld is een vindplaats en GEEN bronnaam', () => {
    /* netbeheerders.json draagt `bron_netbeheergebieden_url` met een volledige
       WFS-aanroep erin. Die door sleutelVoor() halen levert een bevinding over
       een veld dat nooit een bronnaam was. */
    const h = herkomstVan('data/bewijs/netbeheerders.json');
    assert.ok(!h.bronnen.some((b) => b.veld.endsWith('_url')));
    const los = bronnamenVan({ bron_x_url: 'https://voorbeeld.invalid/wfs', bron_x: 'CBS' });
    assert.deepEqual(los.map((b) => b.veld), ['bron_x']);
  });

  test('een eigen gegeven is GEEN onherleidbare bron', () => {
    /* Vier van de vijf prijsgroepen noemen Vibe Energy zelf. Op een eigen
       aanname rust geen gebruiksrecht van een derde, dus zij horen niet in het
       bronregister en dus ook niet in een bevinding. */
    const h = herkomstVan('data/prijzen/prijsstaffels.json');
    const eigen = h.bronnen.filter((b) => b.eigen);
    assert.ok(eigen.length >= 3, `${eigen.length} eigen prijsgroepen gevonden`);
    for (const b of eigen) assert.equal(b.waarom, null, `${b.veld} mag geen bevinding opleveren`);
    const sprila = h.bronnen.find((b) => b.veld === 'groepen.sprila.bron');
    assert.equal(sprila.eigen, false, 'de SPRILA-bedragen komen van RVO en niet van ons');
    assert.equal(sprila.sleutel, 'rvo_subsidies');
  });

  test('bronnamenVan() verdraagt een array en een null', () => {
    assert.deepEqual(bronnamenVan(null), []);
    assert.deepEqual(bronnamenVan([1, 2, 3]), []);
  });
});

describe('een dataset zonder meetdatum wordt NIET stil als actueel behandeld', () => {
  const datasets = actualiteitPerDataset({ nu: NU });
  const vind = (pad) => datasets.find((d) => d.dataset === pad);

  test('scripts/projecten.json draagt geen meetdatum en krijgt GEEN_MEETDATUM', () => {
    /* GEMETEN: dit bestand heeft alleen `_toelichting` en `projecten`. Het is
       de bron `projecten_eigen`, het wordt door zeven scripts gelezen, en het
       draagt het bewijs onder elf geïndexeerde regiopagina's. */
    const r = vind('scripts/projecten.json');
    assert.ok(r, 'het projectregister hoort in de lijst');
    assert.equal(r.oordeel, ACTUALITEIT.GEEN_MEETDATUM);
    assert.notEqual(r.oordeel, ACTUALITEIT.ACTUEEL);
    assert.equal(r.meetdatum, null);
    assert.equal(r.bron, 'projecten_eigen');
    assert.ok(r.gelezen_door.length >= 5, `${r.gelezen_door.length} lezers`);
    assert.match(r.bij_verval, /zonder meetdatum is er geen moment/);
  });

  test('de samenvatting noemt dat bestand met naam', () => {
    const s = actualiteitSamenvatting({ nu: NU });
    assert.ok(s.datasets_zonder_meetdatum.some((d) => d.dataset === 'scripts/projecten.json'));
    assert.ok(s.datasets.geen_meetdatum >= 1);
  });

  test('een redactioneel bestand komt NIET in de lijst zonder meetdatum', () => {
    /* Als de vijftig inhoudsbestanden hier ook in stonden, wordt de lijst niet
       meer gelezen. Zij hebben geen meetmoment omdat zij geen meting zijn. */
    const r = vind('data/inhoud/sector/retail.json');
    assert.equal(r.oordeel, ACTUALITEIT.GEEN_HERKOMST);
    const s = actualiteitSamenvatting({ nu: NU });
    assert.ok(!s.datasets_zonder_meetdatum.some((d) => d.dataset.startsWith('data/inhoud/')));
  });

  test('een dataset mét datum en buiten zijn houdbaarheid heet VEROUDERD', () => {
    const r = vind('data/geo/gemeenten.json');
    assert.equal(r.meetdatum, '2026-10-10');
    assert.equal(r.houdbaarheid_dagen, 30);
    assert.ok(r.ouderdom_dagen > 30);
    assert.equal(r.oordeel, ACTUALITEIT.VEROUDERD);
    assert.equal(r.gevolg_van_wegvallen, GEVOLG.RAPPORT_VALT_OM);
  });

  test('een dataset mét datum en binnen zijn houdbaarheid heet ACTUEEL', () => {
    const r = vind('data/geo/bestuurlijke-gebieden.json');
    assert.equal(r.oordeel, ACTUALITEIT.ACTUEEL);
    assert.ok(r.ouderdom_dagen < 30);
  });

  test('binnen één peildag geeft elke klok hetzelfde getal', () => {
    /* HET GETAL SCHOOF BINNEN DE DAG. De uitvoer zette "peildatum 2026-11-30"
       boven een ouderdom die met de KLOK werd gerekend: dezelfde bron stond
       vanmorgen 21,6 dagen te laat en vanmiddag 21,7, terwijl de meetdatums in
       de datasets dagen zijn (`…T00:00:00Z`). Een lezer die dat nameet, vindt
       het mis. `peilmoment()` maakt de peildag de eenheid; het verschil tussen
       twee dagen is dan een heel aantal dagen. */
    const vroeg = Date.parse('2026-11-30T00:30:00Z');
    const laat = Date.parse('2026-11-30T23:45:00Z');
    assert.equal(peilmoment(vroeg), peilmoment(laat));
    assert.equal(new Date(peilmoment(laat)).toISOString(), '2026-11-30T00:00:00.000Z');

    const a = actualiteitPerBron({ nu: vroeg });
    const b = actualiteitPerBron({ nu: laat });
    assert.equal(a.nu, b.nu, 'dezelfde peildatum');
    assert.equal(a.nu, '2026-11-30');
    for (const [i, r] of a.rijen.entries()) {
      assert.equal(r.ouderdom_dagen, b.rijen[i].ouderdom_dagen, `${r.bron}: ouderdom schuift binnen de dag`);
      assert.equal(r.te_laat_dagen, b.rijen[i].te_laat_dagen, `${r.bron}: te_laat schuift binnen de dag`);
      assert.equal(r.oordeel, b.rijen[i].oordeel);
      if (r.ouderdom_dagen !== null) {
        assert.equal(r.ouderdom_dagen, Math.round(r.ouderdom_dagen),
          `${r.bron}: een ouderdom in hele dagen, anders is hij niet na te meten`);
      }
    }
    const ls = a.rijen.find((r) => r.bron === 'pdok_locatieserver');
    assert.equal(ls.meetdatum, '2026-10-10');
    assert.equal(ls.ouderdom_dagen, 51, '10 oktober → 30 november is 51 dagen');
    assert.equal(ls.te_laat_dagen, 21, '51 dagen bij een houdbaarheid van 30');
    assert.match(ls.wat_nu, /21 dagen te laat/);

    /* en per dataset net zo, want daar staat hetzelfde getal in een andere kolom */
    const d1 = actualiteitPerDataset({ nu: vroeg });
    const d2 = actualiteitPerDataset({ nu: laat });
    assert.deepEqual(d1.map((x) => x.ouderdom_dagen), d2.map((x) => x.ouderdom_dagen));
  });

  test('verval is iets ANDERS dan wegvallen, en dat staat erbij', () => {
    const r = vind('data/bewijs/netbeheerders.json');
    assert.match(r.bij_verval, /blijft werken/);
    assert.match(r.bij_verval, /zonder dat het document dat zegt/);
    assert.equal(r.gevolg_van_wegvallen, GEVOLG.RAPPORT_VALT_OM);
  });
});

describe('de staat uit de bestanden op schijf', () => {
  test('de staat wordt gevuld met de echte inhoudshash, niet met een plaatshouder', () => {
    const { staat, gebruikt } = staatUitSchijf({ nu: NU });
    assert.ok(gebruikt.length >= 5, `${gebruikt.length} bronnen hebben een meetdatum`);
    const nb = staat.netbeheerder_register;
    assert.ok(nb.laatste_ok, 'het netbeheerderregister heeft een meetdatum');
    assert.match(nb.dataversie, /^ih1-/, 'de dataversie moet de inhoudshash van actualisatie.mjs zijn');
  });

  test('TenneT wordt GEWEIGERD en niet stil overgeslagen', () => {
    /* `meldGeslaagd()` weigert voor TenneT: een geslaagde synchronisatie
       vastleggen zou betekenen dat wij data hebben opgehaald die wij niet
       mogen hebben. TenneT levert vandaag geen bestand, dus hij komt niet
       eens langs — maar de weigeringslijst moet bestaan. */
    const { geweigerd } = staatUitSchijf({ nu: NU });
    assert.ok(Array.isArray(geweigerd));
  });

  test('de bestaande waarschuwingslaag werkt pas MET deze staat', () => {
    const met = actualiteitPerBron({ nu: NU });
    assert.ok(met.waarschuwingen.length >= 2,
      'zonder staatUitSchijf() is deze lijst altijd leeg en lijkt elke bron in orde');
    const ls = met.waarschuwingen.find((w) => w.bron === 'pdok_locatieserver');
    assert.ok(ls, 'de Locatieserver is 51 dagen oud bij een houdbaarheid van 30');
    assert.ok(ls.te_laat_dagen > 20);
    assert.equal(ls.rapport_valt_om, true);
  });

  test('de status van een bron met een verse kopie is ACTIEF en niet GECONFIGUREERD', () => {
    const rijen = actualiteitPerBron({ nu: NU }).rijen;
    const bg = rijen.find((r) => r.bron === 'bestuurlijke_gebieden');
    assert.equal(bg.status, INTEGRATIESTATUS.ACTIEF,
      'met een lege staat gaf statusVan() hier GECONFIGUREERD — naast een rapportage die zijn waarde toont');
  });

  test('EP-Online blijft WACHT_OP_LICENTIE, ook met een gevulde staat', () => {
    const rijen = actualiteitPerBron({ nu: NU, omgeving: { RAPPORT_EP_ONLINE_SLEUTEL: 'x' } }).rijen;
    const ep = rijen.find((r) => r.bron === 'ep_online');
    assert.equal(ep.status, INTEGRATIESTATUS.WACHT_OP_LICENTIE,
      'een sleutel verandert niets aan een ontbrekend gebruiksrecht');
  });
});

describe('cache-invalidatie: wat moet er opnieuw', () => {
  test('bij een GELIJKE inhoudshash hoeft er NIETS opnieuw', () => {
    /* De short-circuit van actualisatie.mjs. Zonder deze regel invalideert een
       herhaalde ophaalronde met dezelfde gegevens alles. */
    const { staat } = staatUitSchijf({ nu: NU });
    const json = JSON.parse(datasetJson('data/bewijs/netbeheerders.json'));
    const p = invalidatieplan('netbeheerder_register', { nieuweWaarde: json, staat, nu: NU });
    assert.equal(p.gewijzigd, false);
    assert.match(p.conclusie, /NIETS opnieuw/);
    assert.deepEqual(p.stappen, []);
  });

  test('bij een GEWIJZIGDE inhoud komt de keten in draaiorde terug', () => {
    const { staat } = staatUitSchijf({ nu: NU });
    const p = invalidatieplan('netbeheerder_register', {
      nieuweWaarde: { per_gemeente: { '0202': { netbeheerder: 'Anders' } } }, staat, nu: NU,
    });
    assert.equal(p.gewijzigd, true);
    assert.ok(p.stappen.length >= 2);
    assert.equal(p.stappen[0].ronde, 0, 'eerst ophalen');
    assert.match(p.stappen[0].opdracht, /haal-netbeheerder/);
    const namen = p.stappen.map((s) => s.script);
    assert.ok(namen.includes('scripts/seo/bouw-routes.mjs'));
    assert.ok(namen.includes('scripts/seo/genereer.mjs'));
    assert.ok(namen.indexOf('scripts/seo/bouw-routes.mjs') < namen.indexOf('scripts/seo/genereer.mjs'),
      'het routeregister moet vóór de generatie draaien');
  });

  test('een ophaalscript komt NIET in de benedenstroom terecht', () => {
    /* haal-netbeheerder.mjs leest gemeenten.json. Hem bij elke
       gemeenteregisterwijziging opnieuw laten draaien is een ronde externe
       verzoeken, geen herbouw. */
    const p = invalidatieplan('pdok_locatieserver');
    const benedenstrooms = p.stappen.filter((s) => s.ronde > 0).map((s) => s.script);
    for (const s of benedenstrooms) {
      assert.equal(isOphaalscript(s), false, `${s} doet een fetch en hoort niet in de benedenstroom`);
    }
    assert.ok(p.overgeslagen.some((o) => o.script === 'scripts/seo/haal-netbeheerder.mjs'));
    assert.match(p.overgeslagen[0].waarom, /fetch-aanroep/);
  });

  test('een bibliotheek komt NIET als opdracht in het plan', () => {
    const p = invalidatieplan('netbeheerder_register');
    for (const s of p.stappen) {
      assert.ok(!s.script.endsWith('engine.mjs'), '`node engine.mjs` doet niets; het bestand wordt geïmporteerd');
    }
    assert.ok(p.bibliotheken.some((b) => b.bestand === 'scripts/rapport/engine.mjs'));
  });

  test('sitemap.mjs is een STAP en geen keuring — hij schrijft sitemap.xml', () => {
    const p = invalidatieplan('cbs');
    const sitemap = p.stappen.find((s) => s.script === 'scripts/seo/sitemap.mjs');
    assert.ok(sitemap, 'een sitemap die naar verdwenen pagina\'s wijst, is een stille fout');
    assert.ok(sitemap.overige_uitvoer.includes('sitemap.xml'));
  });

  test('het plan voert NIETS uit en zegt dat', () => {
    const p = invalidatieplan('cbs');
    assert.equal(p.uitgevoerd, false);
    assert.match(p.uitvoering, /NIET UITGEVOERD/);
    for (const s of p.stappen) assert.match(s.opdracht, /^node /, 'een opdracht is tekst');
  });

  test('zonder rapportage-index staat er NIET GEMETEN en niet "nul rapportages"', () => {
    const p = invalidatieplan('cbs');
    assert.equal(p.rapportages.geraakt, null);
    assert.match(p.rapportages.waarom, /NIET GEMETEN/);
  });

  test('met een index worden alleen de rapportages geraakt die de bron gebruiken', () => {
    const rapporten = [
      {
        id: 'r1',
        rapport: {
          modules: [{ sleutel: 'dak' }, { sleutel: 'locatieprofiel' }],
          bronnen: ['3DBAG', 'PDOK BAG WFS (bag:pand)'],
          dataversie: 'dv1-aaa',
        },
      },
      {
        id: 'r2',
        rapport: {
          modules: [{ sleutel: 'netbeheerder' }],
          bronnen: ['Netbeheerderregister (eigen afgeleide)'],
          dataversie: 'dv1-bbb',
        },
      },
    ];
    const { index, onbekend } = indexUitRapporten(rapporten);
    assert.deepEqual(onbekend, [], 'elke bronnaam moet door sleutelVoor() te herleiden zijn');
    const p = invalidatieplan('drie_d_bag', { index });
    assert.deepEqual(p.rapportages.ids, ['r1']);
    assert.equal(p.rapportages.bezocht, 1, 'alleen de rapportages die de bron noemen worden bezocht');
    assert.equal(p.rapportages.voorraad, 2);
  });

  test('een onbekende bronnaam in een rapport wordt GEMELD en niet weggelaten', () => {
    const { onbekend } = indexUitRapporten([
      { id: 'r9', rapport: { modules: [], bronnen: ['Een Bron Die Niemand Kent'], dataversie: 'dv1-x' } },
    ]);
    assert.deepEqual(onbekend, [{ id: 'r9', bronnen: ['Een Bron Die Niemand Kent'] }]);
  });

  test('een onbekende bron wordt geweigerd', () => {
    assert.throws(() => invalidatieplan('bestaatniet'), /staat niet in BRONREGISTER/);
  });

  test('de herbouwketen kapt af in plaats van rond te lopen', () => {
    const k = herbouwketen(['data/seo/routes.json'], { maxRondes: 2 });
    assert.ok(k.rondes <= 2);
    assert.ok(Array.isArray(k.stappen));
  });

  test('datasethash is stabiel en negeert de ophaaldatum niet zelf', () => {
    const h1 = datasethash('data/geo/gemeenten.json');
    const h2 = datasethash('data/geo/gemeenten.json');
    assert.equal(h1, h2);
    assert.match(h1, /^ih1-/);
    assert.equal(datasethash('data/bestaat-niet.json'), null);
  });
});

describe('het draaiboek beschrijft en start niets', () => {
  const d = draaiboek({ nu: NU });

  test('er staat met zoveel woorden dat er niets is gepland', () => {
    assert.match(d.uitvoering, /NIET GEPLAND EN NIET GESTART/);
    assert.match(d.uitvoering, /geen cron, geen daemon en geen watcher/);
  });

  test('de twee verouderde bronnen staan bovenaan, zwaarste gevolg eerst', () => {
    assert.ok(d.nu_aan_de_orde.length >= 2);
    assert.equal(d.nu_aan_de_orde[0].gevolg_van_wegvallen, GEVOLG.RAPPORT_VALT_OM);
    const bronnen = d.nu_aan_de_orde.map((r) => r.bron);
    assert.ok(bronnen.includes('pdok_locatieserver'));
    assert.ok(bronnen.includes('projecten_eigen'));
  });

  test('de grond van elke frequentie staat erbij, en wat een beheerder mag wijzigen', () => {
    const ls = d.regels.find((r) => r.bron === 'pdok_locatieserver');
    assert.equal(ls.frequentie_dagen, 30);
    assert.equal(ls.grond, 'BELEID');
    assert.equal(ls.mag_beheerder_wijzigen, true);
    const cbs = d.regels.find((r) => r.bron === 'cbs');
    assert.equal(cbs.grond, 'GEMETEN_IN_REGISTER');
    assert.equal(cbs.mag_beheerder_wijzigen, false,
      'een gemeten frequentie mag niet zonder nieuwe meting worden verzet');
  });

  test('elke bron in het draaiboek draagt een soort uit SOORT of een duidelijke reden', () => {
    for (const r of d.regels) assert.ok(typeof r.ophalen === 'string' && r.ophalen.length > 10, r.bron);
    assert.ok(Object.values(SOORT).includes('SCRIPT'));
  });
});

/* Een eigen lezertje, zodat deze toetsen geen tweede padtabel nodig hebben. */
function datasetJson(relpad) {
  return readFileSync(join(WORTEL, relpad), 'utf8');
}
