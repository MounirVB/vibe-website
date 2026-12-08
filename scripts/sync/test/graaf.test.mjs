/* ============================================================================
   TOETSEN — DE AFHANKELIJKHEIDSGRAAF
   ----------------------------------------------------------------------------
   De vier eisen uit de opdracht staan hier als vier `describe`-blokken:

     1. de graaf noemt geen module die niet bestaat
     2. een bron die niemand gebruikt wordt als zodanig gemeld — dat is
        waardevolle informatie en geen fout
     3. de dataset-naar-bronherleiding meldt een dubbelzinnige bronnaam in
        plaats van er stil één te kiezen
     4. de graaf meet GEEN gevolgen; dat hoort in omgekeerd.mjs

   En bij elke eis staat ook het negatieve geval: wat er NIET mag staan.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  bouwGraaf, drift, samenvatting, bronAdapters, moduleFeiten, moduleDatasets,
  moduleBestanden, datasetgebruik, datasetBronnen, feitvocabulaire, paginalaag,
  isScript, uitvoerpaden, schrijfpaden, lokaalpad,
} from '../graaf.mjs';
import { MODULES } from '../../rapport/modules.mjs';
import { BRONREGISTER, bronsleutels } from '../../rapport/integratiebeheer.mjs';
import { RECHTEN } from '../../rapport/bronnen.mjs';
import { sleutelVoor } from '../../rapport/licentiepoort.mjs';
import { WORTEL } from '../codelezer.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const GRAAF = bouwGraaf();

describe('1 · de graaf noemt geen onbestaande module', () => {
  const bekend = new Set(MODULES.map((m) => m.sleutel));

  test('elke module in elke bronknoop staat in modules.mjs', () => {
    for (const [sleutel, info] of GRAAF.bronnen) {
      for (const m of info.modules) {
        assert.ok(bekend.has(m.module), `${sleutel} → '${m.module}' bestaat niet in modules.mjs`);
      }
    }
  });

  test('elke modulesleutel in de modulelijst van de graaf bestaat', () => {
    for (const sleutel of GRAAF.modules.keys()) assert.ok(bekend.has(sleutel));
    assert.equal(GRAAF.modules.size, MODULES.length);
  });

  test('de graaf meldt het als een lezing onbetrouwbaar is (G0) en is dat vandaag niet', () => {
    const g0 = GRAAF.bevindingen.filter((b) => b.code === 'G0');
    assert.deepEqual(g0, [], `onbetrouwbare lezing in: ${g0.map((b) => b.wat).join(', ')}`);
  });

  test('elke bronsleutel in de graaf staat in BRONREGISTER', () => {
    for (const sleutel of GRAAF.bronnen.keys()) {
      assert.ok(BRONREGISTER[sleutel], `'${sleutel}' staat niet in het register`);
    }
    assert.equal(GRAAF.bronnen.size, bronsleutels().length);
  });
});

describe('2 · een bron die niemand gebruikt wordt gemeld', () => {
  test('TenneT hangt nergens en dat staat er als MELDING, niet als fout', () => {
    const tennet = GRAAF.bronnen.get('tennet');
    assert.equal(tennet.ongebruikt, true);
    assert.deepEqual(tennet.modules, []);
    const melding = GRAAF.bevindingen.find((b) => b.code === 'G2' && b.wat === 'tennet');
    assert.ok(melding, 'een ongebruikte bron moet gemeld worden');
    assert.equal(melding.ernst, 'MELDING', 'ongebruikt is geen fout');
    assert.match(melding.waarom, /geen enkele adapter, module of dataset/);
  });

  test('IBIS mag wél en hangt tóch nergens — openstaand werk, geen weigering', () => {
    /* `RECHTEN.ibis` staat op klantrapport: true (CC-0 volgens het
       registerrecord van het IPO) en er is geen module die hem gebruikt. Dat
       onderscheid is commercieel relevant: dit is beschikbaar bewijs dat niet
       wordt benut. */
    assert.equal(RECHTEN.ibis.klantrapport, true);
    assert.equal(GRAAF.bronnen.get('ibis').modules.length, 0);
  });

  test('een bron MET een module wordt NIET als ongebruikt gemeld', () => {
    for (const sleutel of ['drie_d_bag', 'pvgis', 'netbeheerder_register', 'cbs']) {
      assert.equal(GRAAF.bronnen.get(sleutel).ongebruikt, false, `${sleutel} hangt wel ergens`);
      assert.ok(!GRAAF.bevindingen.some((b) => b.code === 'G2' && b.wat === sleutel));
    }
  });

  test('het aantal ongebruikte bronnen volgt uit de knopen zelf en uit de G2-meldingen', () => {
    /* HIER STOND EEN VAST GETAL (15) EN DAT WAS EEN VAL. Tussen de oplevering
       en deze ronde heeft de hoofdsessie in licentiepoort.mjs het patroon
       `gebiedsindelingen` VÓÓR `\bcbs\b` gezet (regel 44-47). Daardoor rekent
       sleutelVoor() de gemeentegrenzen van data/bewijs/netbeheerders.json aan
       `cbs_gebiedsindelingen` toe, kreeg die bron een module via dat bestand,
       en zakte het aantal ongebruikte bronnen van 15 naar 14 — zonder dat de
       graaf iets fout deed. Een toets die één getal vastpint, wordt dan rood op
       een CORRECTE wijziging in een andere laag.

       Wat hier nu getoetst wordt, is de EIGENSCHAP: het getal, de vlag en de
       G2-meldingen zeggen alle drie hetzelfde, en elke zogenoemd ongebruikte
       bron heeft werkelijk geen adapter, dataset of module.
       Gemeten op 30 november 2026 met `node scripts/sync/cli.mjs graaf`:
       14 van de 25 ongebruikt, waarvan 12 hard. */
    const s = samenvatting(GRAAF);
    const ongebruikt = [...GRAAF.bronnen.values()].filter((b) => b.ongebruikt);
    assert.equal(s.bronnen, bronsleutels().length);
    assert.equal(s.bronnen_ongebruikt, ongebruikt.length);

    const g2 = GRAAF.bevindingen.filter((b) => b.code === 'G2').map((b) => b.wat).sort();
    assert.deepEqual(g2, ongebruikt.map((b) => b.bron).sort(),
      'elke ongebruikte bron hoort precies één G2 te hebben, en niets anders');

    for (const b of ongebruikt) {
      assert.equal(b.adapters.length, 0, `${b.bron} heeft wél een adapter`);
      assert.equal(b.datasets.length, 0, `${b.bron} levert wél een dataset`);
      assert.equal(b.modules.length, 0, `${b.bron} raakt wél een module`);
    }
    assert.equal(s.bronnen_ongebruikt_hard + s.bronnen_ongebruikt_met_voorbehoud.length,
      s.bronnen_ongebruikt, 'hard + met voorbehoud moet het totaal zijn');
  });

  test('"ongebruikt" mag NIET als "verversen is zinloos" worden gelezen bij wetten_overheid', () => {
    /* DE BEVINDING DIE DIT VASTHOUDT. De eerste versie van G2 zette onder élke
       ongebruikte bron "verversen is zinloos zolang dat zo is". Voor
       wetten_overheid is dat verkeerd advies: de handlijst hangt module
       `wetgeving` aan die bron, en die module leest
       data/wetgeving/verplichtingen.json via haar eigen loader. Dat bestand
       noemt zelf geen bron, dus de graaf kan die lijn niet zien — en wat je
       niet ziet, mag je niet zinloos verklaren. */
    const info = GRAAF.bronnen.get('wetten_overheid');
    assert.deepEqual(info.register_modules, ['wetgeving'],
      'de handlijst in integratiebeheer.mjs hangt wetgeving aan deze bron');
    assert.deepEqual(moduleDatasets().get('wetgeving'), ['data/wetgeving/verplichtingen.json']);

    const g2 = GRAAF.bevindingen.find((b) => b.code === 'G2' && b.wat === 'wetten_overheid');
    assert.ok(g2);
    assert.equal(g2.ernst, 'AANDACHT', 'dit is geen kale melding maar een voorbehoud');
    assert.ok(!/zinloos zolang/.test(g2.waarom),
      `G2 mag hier niet adviseren om niet te verversen: ${g2.waarom}`);
    assert.match(g2.waarom, /geldt hier dus NIET/);
    assert.match(g2.waarom, /wetgeving/);
    assert.match(g2.waarom, /verplichtingen\.json/);
    assert.ok(samenvatting(GRAAF).bronnen_ongebruikt_met_voorbehoud.includes('wetten_overheid'));
  });

  test('ibis is van ONGEBRUIKT naar GEBRUIKT gegaan en valt daarmee uit G2', () => {
    /* ========================================================================
       DEZE TOETS IS OMGEDRAAID OP 3 DECEMBER 2026, en de reden is precies wat
       hij vasthield.

       WAT HIJ EERST PINDE. `ibis` heette ONGEBRUIKT, en de bevinding G2 droeg
       daarbij het voorbehoud dat hij die stand niet aan een meting te danken
       had maar aan een PATROONORDE: `rvo_subsidies` staat in
       licentiepoort.mjs eerder dan `ibis` en kreeg daarmee
       `data/bewijs/bedrijventerreinen.json` toegerekend. Zonder dat
       voorbehoud absorbeerde de koptelling een stille aanname.

       WAT ER IS VERANDERD. De bedrijventerreinenlaag
       (`scripts/rapport/bedrijventerreinen/`) is gebouwd en leest
       `data/bedrijventerreinen/ibis-kenmerken.json`. Dat bestand draagt als
       `bron` de BRONHOUDER — 'IBIS Bedrijventerreinen (Interprovinciaal
       Overleg)' — en de hoster staat apart in `kanaal` ('WFS op
       warmteatlas.nl (GeoServer, gehost door RVO)'). `sleutelVoor()` geeft op
       die naam één treffer: `ibis`, `dubbelzinnig: false`. Gemeten in deze
       sessie: `gelezen_door: ['scripts/rapport/bedrijventerreinen/haal.mjs']`.

       GEVOLG, en dat is wat hier nu wordt gepind: `ibis` heeft een afnemer en
       is dus niet langer ongebruikt. Hij valt uit G2 en uit de lijst met
       voorbehoud. De telling ging van 14 ongebruikte bronnen naar 13.

       DE DUBBELZINNIGHEID IS NIET WEG, en daarom staat zij hier nog. Hetzelfde
       register wordt in twee bestanden anders benoemd, en de graaf volgt
       BEIDE — per bestand, niet per bron:

         data/bewijs/bedrijventerreinen.json      → rvo_subsidies, dubbelzinnig
           (`bron` noemt de HOSTER: "… via WFS op warmteatlas.nl (GeoServer,
            aanbieder RVO)"; `alle_passend` is ['rvo_subsidies', 'ibis'] en
            de patroonorde kiest de eerste)
         data/bedrijventerreinen/ibis-kenmerken.json → ibis, niet dubbelzinnig
           (`bron` noemt de BRONHOUDER; de hoster staat in `kanaal`)

       Dat verschil is geen defect van de graaf maar een afwijking tussen twee
       provenancevelden, en zolang hij bestaat hoort hij meetbaar te zijn.
       ===================================================================== */
    const info = GRAAF.bronnen.get('ibis');
    assert.equal(info.ongebruikt, false,
      'ibis heeft sinds de bedrijventerreinenlaag een afnemer; hij hoort niet meer ongebruikt te heten');
    /* TWEE DATASETS SINDS 8 DECEMBER 2026. `terreingrenzen.json` is erbij
       gekomen — de geometrie uit dezelfde IBIS-laag, afgeleid naar oppervlakte,
       omtrek, vorm en ligging per terrein (§3 van de elfde opdracht). Hij
       noemt in `bron` net als de kenmerkenlaag de BRONHOUDER en de hoster
       staat in `kanaal`, dus hangt hij ondubbelzinnig aan `ibis`. */
    assert.deepEqual([...info.datasets].sort(), [
      'data/bedrijventerreinen/ibis-kenmerken.json',
      'data/bedrijventerreinen/terreingrenzen.json',
    ], 'de datasets die hem gebruiken, horen aan de bron te hangen');
    assert.equal(GRAAF.datasets.get('data/bedrijventerreinen/ibis-kenmerken.json').gelezen_door
      .includes('scripts/rapport/bedrijventerreinen/haal.mjs'), true,
      'de afnemer is `scripts/rapport/bedrijventerreinen/haal.mjs`; leest niemand dat bestand meer, dan '
      + 'is ibis opnieuw ongebruikt en hoort deze toets terug te worden gedraaid');

    const g2 = GRAAF.bevindingen.find((b) => b.code === 'G2' && b.wat === 'ibis');
    assert.equal(g2, undefined, 'een gebruikte bron hoort geen G2-bevinding over ongebruik te krijgen');
    assert.ok(!samenvatting(GRAAF).bronnen_ongebruikt_met_voorbehoud.includes('ibis'));

    /* DE DUBBELZINNIGHEID BLIJFT GEMETEN. `ambigu_toegerekend` staat er nog, en
       dat is nu het énige wat van de oude stand overblijft. */
    assert.deepEqual(info.ambigu_toegerekend, ['data/bewijs/bedrijventerreinen.json'],
      'het andere bedrijventerreinenbestand noemt de hoster en gaat daarom naar rvo_subsidies; die '
      + 'dubbelzinnigheid is niet opgelost en hoort zichtbaar te blijven');
    const hoster = datasetBronnen().get('data/bewijs/bedrijventerreinen.json').bronnen[0];
    assert.equal(hoster.sleutel, 'rvo_subsidies');
    assert.equal(hoster.dubbelzinnig, true);
    assert.deepEqual(hoster.alle_passend, ['rvo_subsidies', 'ibis'],
      'beide sleutels passen op die bronnaam; de patroonorde kiest, en dat is geen meting');
    const houder = datasetBronnen().get('data/bedrijventerreinen/ibis-kenmerken.json').bronnen[0];
    assert.equal(houder.sleutel, 'ibis');
    assert.equal(houder.dubbelzinnig, false,
      'het nieuwe bestand noemt de bronhouder en de hoster apart; daar is niets te kiezen');
  });

  test('twee bronnen zijn ongebruikt MET een vastgelegd voorbehoud', () => {
    /* ======================================================================
       DEZE PIN IS TWEE KEER VERSCHOVEN, EN BEIDE KEREN NAAR DE GOEDE KANT.

       Eerst stonden er twee bronnen (`ibis` en `wetten_overheid`); `ibis`
       kreeg een afnemer en viel eruit, dus bleef er één. Op 4 december 2026
       kwam `koop_sru` erbij — niet omdat hij ongebruikt WERD, maar omdat hij
       een inhoudelijke `voorwaarde` kreeg: *"altijd met het publicatiekenmerk
       en de publicatiedatum erbij, en met een directe link naar de
       publicatie"* (`scripts/rapport/bronnen.mjs:175`).

       DAT IS EEN VERBETERING EN GEEN VERSLECHTERING, en daarom verschuift de
       pin in plaats van dat de reparatie wordt teruggedraaid. Een bron die
       ongebruikt is ZONDER voorbehoud is stil ongebruikt: wie hem morgen
       aansluit, ziet geen verplichting. Een bron die ongebruikt is MET
       voorbehoud draagt zijn verplichting al voordat er een afnemer is — en
       dat is precies het moment waarop hij nog te lezen valt.

       `bronnen_ongebruikt_hard` ging daardoor van 12 naar 11: één bron is van
       'stil' naar 'met reden' gegaan. Het TOTAAL bleef 13, en dat hoort ook:
       er is geen bron aangesloten, alleen een verplichting vastgelegd.

       DE DERDE VERSCHUIVING, 5 DECEMBER 2026 (SUB-01), EN OOK DIE IS GOED
       NIEUWS. `koop_sru` is nu WERKELIJK AANGESLOTEN en valt daarom uit deze
       lijst: data/subsidies/regelingen.json noemt hem in `_bron_lokaal`, want
       de lokale laag van dat register rust op bekendmakingen die via KOOP SRU
       zijn opgehaald (HTTP 200, 30 november 2026). Een ongebruikte bron die
       een afnemer krijgt, is precies de richting die deze pin hoort te
       bewaken: `bronnen_ongebruikt` ging van 13 naar 12 en `..._hard` bleef
       11 — er is een bron AANGESLOTEN en niet een voorbehoud weggevallen.
       ====================================================================== */
    const s = samenvatting(GRAAF);
    assert.deepEqual(s.bronnen_ongebruikt_met_voorbehoud, ['wetten_overheid'],
      `gemeten: ${JSON.stringify(s.bronnen_ongebruikt_met_voorbehoud)}. Was ['wetten_overheid'] tot `
      + 'koop_sru een voorwaarde kreeg, daarna [\'koop_sru\', \'wetten_overheid\'], en weer '
      + '[\'wetten_overheid\'] toen koop_sru een afnemer kreeg. Komt er een bij of valt er een weg, '
      + 'dan is dat een verschuiving die iemand hoort te zien — en de richting zegt of het goed of '
      + 'slecht nieuws is.');
    /* ======================================================================
       DE VIERDE VERSCHUIVING, 6 DECEMBER 2026 (G-13e0d5a5), EN ZIJ IS DE
       VOLGENDE STAP IN DEZELFDE RICHTING. `ep_online` is uit de HARDE lijst
       gevallen omdat hij een ADAPTER heeft gekregen:
       `scripts/rapport/adapters/ep-online.mjs`, met de licentiepoort vóór de
       opvraging. De bron is daarmee niet geOPEND — de sleutel en de
       RVO-toestemming ontbreken nog, en `energielabel()` geeft GEWEIGERD
       zonder één verzoek te doen — maar hij hangt niet langer NERGENS, en dat
       is precies wat deze lijst meet.

       `bronnen_ongebruikt` ging van 12 naar 11 en `..._hard` van 11 naar 10.

       DE PIN STAAT NU OP DE NAMEN EN NIET OP EEN GETAL, en dat is in deze
       ronde geleerd. Met `=== 11` vertelde de rode toets alleen DAT er iets was
       verschoven; met de lijst erbij vertelt zij WELKE bron is bewogen, en dat
       is het verschil tussen een getal bijstellen en een verschuiving lezen.
       De richting blijft dezelfde: een bron die uit deze lijst valt omdat hij
       een afnemer of een adapter krijgt, is goed nieuws; een bron die erbij
       komt, is een afnemer die is weggevallen.
       ====================================================================== */
    const hard = [...GRAAF.bronnen.values()]
      .filter((b) => b.ongebruikt && !(b.register_modules.length || b.ambigu_toegerekend.length))
      .map((b) => b.bron)
      .sort();
    assert.deepEqual(hard, [
      'ahn', 'dso_ozon', 'enexis_opendata', 'esri_featureservers', 'gsc', 'kvk', 'ndw',
      'tenderned', 'tennet', 'verrijkte_bag_utiliteit',
    ], `gemeten: ${JSON.stringify(hard)}. Valt er een naam weg, dan heeft die bron een afnemer of `
      + 'een adapter gekregen — goed nieuws, verschuif de lijst. Komt er een naam bij, dan is een '
      + 'afnemer weggevallen en is dat een bevinding. `ep_online` stond hier tot 6 december 2026 '
      + 'en viel eruit toen adapters/ep-online.mjs er kwam.');
    /* De telling leest de lijst terug en pint dus niets apart; zonder deze
       regel zou `samenvatting()` een ander getal kunnen geven dan de lijst
       hierboven, en dan meten twee plekken hetzelfde verschillend. */
    assert.equal(s.bronnen_ongebruikt_hard, hard.length);
    assert.equal(s.bronnen_ongebruikt, hard.length + s.bronnen_ongebruikt_met_voorbehoud.length);
  });

  test('een bron zonder voorbehoud houdt de kale MELDING — anders zegt AANDACHT niets', () => {
    const g2 = GRAAF.bevindingen.find((b) => b.code === 'G2' && b.wat === 'kvk');
    assert.equal(g2.ernst, 'MELDING');
    assert.deepEqual(GRAAF.bronnen.get('kvk').register_modules, []);
    assert.deepEqual(GRAAF.bronnen.get('kvk').ambigu_toegerekend, []);
  });
});

describe('3 · de keten bron → adapter → feit → module', () => {
  test('elke adapter is aan zijn bron gekoppeld via RECHTEN en niet via een naamveld', () => {
    const ad = bronAdapters();
    assert.deepEqual(ad.get('drie_d_bag').map((a) => a.functie), ['dak']);
    assert.deepEqual(ad.get('pvgis').map((a) => a.functie), ['opbrengst']);
    const bag = ad.get('pdok_bag_wfs').map((a) => a.functie);
    assert.ok(bag.includes('verblijfsobject') && bag.includes('pand'),
      'ADAPTERS in bronnen.mjs noemt `verblijfsobject` niet; de graaf vindt hem via RECHTEN');
  });

  test('de dakmodule leest het dak, de opbrengst EN de toerekening', () => {
    /* ======================================================================
       `toerekening` IS ERBIJ GEKOMEN OP 3 DECEMBER 2026, en dat is de graaf die
       zijn werk doet.

       De verwachting stond op `['dak', 'opbrengst', 'pand', 'verblijfsobject']`.
       Met de centrale rekenkern van §8 (`scripts/rapport/zon/kern.mjs`) leest de
       dakmodule nu ook `feiten.toerekening`: `rekenZon()` neemt het mee en
       WEIGERT wanneer `toerekening.dak.magToerekenen !== true`.

       Dat is geen bijvangst maar precies de regel waar dit project een incident
       aan heeft gehad — het dak van een complex toegerekend aan één appartement.
       Vóór de centralisatie rekende elke laag zelf, en geen van die paden keek
       naar de toerekening; nu kan de opbrengst niet meer worden berekend zonder
       dat de vraag "wie beschikt over dit dak" is gesteld.

       EN DE GRAAF ZIET HET, zonder dat iemand hem heeft bijgewerkt. Dat is
       waarvoor hij bestaat: een eerdere bevinding was juist het omgekeerde — een
       laag die RECHTSTREEKS werd geïmporteerd verdween stil uit de graaf. Een
       rand die erbij komt omdat de code hem heeft gekregen, is het bewijs dat de
       graaf de werkelijke afhankelijkheden volgt en niet een lijst.
       ====================================================================== */
    const mf = moduleFeiten();
    assert.deepEqual(mf.get('dak').feiten, ['dak', 'opbrengst', 'pand', 'toerekening', 'verblijfsobject'],
      'de feitenverzameling van de dakmodule is veranderd. Komt er een feit BIJ, ga dan na of de\n'
      + 'module dat feit werkelijk leest; verdwijnt er een, dan is een laag mogelijk rechtstreeks\n'
      + 'geïmporteerd en uit de graaf gevallen — dat is hier al een keer gebeurd.');
    assert.deepEqual(mf.get('vervolgstappen').feiten, ['adres']);
  });

  test('een module uit een eigen bestand krijgt de feiten van haar importsluiting', () => {
    const mf = moduleFeiten();
    /* module-kansen.mjs leest zelf geen feit; kansen/signalen.mjs leest er
       tien. Zonder de sluiting zou de kansenmodule bronloos lijken. */
    assert.ok(mf.get('kansen').feiten.length >= 8, `de kansenmodule leest ${mf.get('kansen').feiten.length} feiten`);
    assert.ok(mf.get('kansen').feiten.includes('dak'));
    assert.ok(mf.get('kansen').feiten.includes('congestie'));
  });

  test('de subsidiemodule hangt via een BESTAND aan RVO en niet via een feit', () => {
    /* BIJGEWERKT OP 5 DECEMBER 2026 (SUB-01). De module las één dataset; sinds
       data/subsidies/regelingen.json bestaat, leest zij er twee. De bewaakte
       eigenschap is onveranderd: de band met RVO loopt via een BESTAND en niet
       via een feit. De lijst wordt daarom niet meer vastgepind op één pad —
       dat zou bij elke nieuwe regeling rood worden zonder dat er iets stuk is
       — maar er wordt gemeten dat beide registers erin zitten en dat er geen
       feit bij komt kijken. */
    const md = moduleDatasets();
    const datasets = md.get('subsidies');
    assert.ok(datasets.includes('data/prijzen/prijsstaffels.json'), JSON.stringify(datasets));
    assert.ok(datasets.includes('data/subsidies/regelingen.json'), JSON.stringify(datasets));
    const rvo = GRAAF.bronnen.get('rvo_subsidies');
    const subsidies = rvo.modules.find((m) => m.module === 'subsidies');
    assert.ok(subsidies, 'rvo_subsidies moet de subsidiemodule raken');
    assert.deepEqual(subsidies.via_feiten, [], 'niet via een feit');
    assert.ok(subsidies.via_datasets.includes('data/prijzen/prijsstaffels.json'));
    assert.ok(subsidies.via_datasets.includes('data/subsidies/regelingen.json'),
      'het nieuwe subsidieregister wordt niet aan RVO toegerekend');
  });

  test('het subsidieregister is GEMETEN_EXTERN en geen configuratiebestand', () => {
    /* GEMETEN VAL, en de reden dat dit bestand twee bronvelden op het hoogste
       niveau draagt. `bronnamenVan()` leest een bronnaam alleen als STRING en
       loopt niet door een LIJST; de bron per regeling is een object in een
       lijst. Zonder die twee velden las de graaf dit meetregister als
       DATUM_ZONDER_BRON — 'redactie of configuratie en geen meting' — en dan
       hangt de subsidiemodule aan een bestand dat niemand kan verversen. */
    const d = datasetBronnen().get('data/subsidies/regelingen.json');
    assert.ok(d, 'het subsidieregister staat niet in de datasetlijst van de graaf');
    assert.equal(d.soort, 'GEMETEN_EXTERN');
    assert.ok(d.sleutels.includes('rvo_subsidies'));
    assert.ok(d.sleutels.includes('koop_sru'),
      'de lokale laag komt via KOOP; één samengesteld bronveld zou die missen');
  });

  test('het feitvocabulaire komt uit de engine en bevat de gebiedsaggregatie', () => {
    const vocab = feitvocabulaire();
    for (const f of ['adres', 'pand', 'dak', 'opbrengst', 'netbeheerder', 'vestigingen', 'bedrijfstakken']) {
      assert.ok(vocab.has(f), `${f} hoort in het vocabulaire`);
    }
    assert.ok([...vocab].some((v) => /gebied/i.test(v)), 'de gebiedsaggregatie hoort erbij');
  });

  test('modulebestanden verwijzen naar bestanden die bestaan', () => {
    for (const [sleutel, info] of moduleBestanden()) {
      assert.ok(info.bestand.startsWith('scripts/rapport/'), `${sleutel}: ${info.bestand}`);
      assert.ok(info.functie, `${sleutel} heeft geen functienaam`);
    }
  });
});

describe('4 · datasets, producenten en dubbelzinnige bronnen', () => {
  const gebruik = datasetgebruik();
  const bronnen = datasetBronnen();

  test('geen enkele dataset is "ongelezen" zonder reden — de mapleesval', () => {
    /* `data/inhoud/**` wordt met een readdirSync over de map gelezen. Een
       lezing per pad meldde die vijftig bestanden als dode kopie. */
    const retail = gebruik.get('data/inhoud/sector/retail.json');
    assert.ok(retail.gelezen_door.length > 0, 'retail.json wordt via de map gelezen');
    assert.ok(retail.via_map?.includes('data/inhoud'));
  });

  test('een afgeleide dataset LEVERT zijn eigen bron en is niet die van zijn ingrediënt', () => {
    /* netbeheerders.json draagt `bron_gemeentegrenzen` met CBS erin. Dat maakt
       hem geen CBS-dataset: het register noemt dit bestand als het endpoint
       van `netbeheerder_register`.

       DE VASTE SLEUTEL IS HIER WEG. Deze toets stond op
       `bovenstrooms.includes('cbs')` en werd rood toen de hoofdsessie in
       licentiepoort.mjs het patroon `gebiedsindelingen` vóór `\bcbs\b` zette:
       sindsdien heet diezelfde bovenstroomse bron `cbs_gebiedsindelingen`, en
       dat is de JUISTE sleutel — "CBS Gebiedsindelingen" is een kaartlaag en
       geen OData-statistiektabel. Daarom wordt de verwachting nu met
       `sleutelVoor()` uit het bestand zelf gehaald: de eigenschap die telt is
       dat de bovenstroomse bron van het gemeentegrenzenveld in `bovenstrooms`
       staat en niet in `sleutels`. */
    const nb = bronnen.get('data/bewijs/netbeheerders.json');
    const ruw = JSON.parse(readFileSync(join(WORTEL, 'data', 'bewijs', 'netbeheerders.json'), 'utf8'));
    const grenzenbron = sleutelVoor(ruw.bron_gemeentegrenzen);
    assert.ok(grenzenbron, `bron_gemeentegrenzen ("${ruw.bron_gemeentegrenzen}") is niet herleidbaar`);
    assert.equal(nb.levert_bron, 'netbeheerder_register');
    assert.ok(nb.bovenstrooms.includes(grenzenbron),
      `de bovenstroomse bron ${grenzenbron} hoort in bovenstrooms te staan`);
    assert.deepEqual(nb.sleutels, ['netbeheerder_register']);
    assert.ok(!nb.sleutels.includes(grenzenbron), 'een ingrediënt mag de dataset niet opeisen');
  });

  test('een bronnaam waar twee patronen op passen wordt GEMELD en niet stil gekozen', () => {
    const terr = bronnen.get('data/bewijs/bedrijventerreinen.json');
    assert.equal(terr.dubbelzinnig, true);
    const g4 = GRAAF.bevindingen.find((b) => b.code === 'G4' && b.wat === 'data/bewijs/bedrijventerreinen.json');
    assert.ok(g4, 'de dubbelzinnigheid moet een bevinding zijn');
    assert.match(g4.waarom, /rvo_subsidies/);
    assert.match(g4.waarom, /ibis/);
  });

  test('elke bewijs- en geodataset heeft een producent', () => {
    for (const pad of [
      'data/bewijs/vestigingen.json', 'data/bewijs/bedrijfstakken.json',
      'data/bewijs/netbeheerders.json', 'data/geo/gemeenten.json',
      'data/geo/bestuurlijke-gebieden.json',
    ]) {
      const info = gebruik.get(pad);
      assert.ok(info.geschreven_door.length > 0, `${pad} heeft geen schrijver; dan is er niets te verversen`);
    }
  });

  test('schrijfpaden vinden de onrechtstreekse vormen', () => {
    assert.ok(schrijfpaden('scripts/seo/classificeer.mjs').includes('data/seo/paginaclassificatie.json'),
      'writeFileSync(UITVOERPAD, …) — een pad in een constante');
    assert.ok(schrijfpaden('scripts/seo/haal-bedrijfstakken.mjs').includes('data/bewijs/bedrijfstakken.json'),
      "writeFileSync(resolve(uit, 'bedrijfstakken.json'), …) — een map in een constante");
  });

  test('een bibliotheek is geen script', () => {
    assert.equal(isScript('scripts/rapport/engine.mjs'), false, 'engine.mjs wordt geïmporteerd');
    assert.equal(isScript('scripts/rapport/modules.mjs'), false);
    assert.equal(isScript('scripts/seo/bouw-routes.mjs'), true, 'bouw-routes.mjs wordt door niemand geïmporteerd');
  });

  test('sitemap.mjs schrijft uitvoer die geen dataset is, en is dus geen keuring', () => {
    const uit = uitvoerpaden('scripts/seo/sitemap.mjs');
    assert.ok(uit.includes('sitemap.xml'));
    assert.ok(uit.includes('robots.txt'));
    /* en GEEN kale datasetnaam, want die hoort bij het volledige pad */
    assert.ok(!uit.includes('routes.json'));
  });

  test('de padtabel van lokaleBronnen() wordt uit de engine gelezen', () => {
    assert.equal(lokaalpad('netbeheerders'), 'data/bewijs/netbeheerders.json');
    assert.equal(lokaalpad('bestuurlijk'), 'data/geo/bestuurlijke-gebieden.json');
    assert.equal(lokaalpad('bestaatniet'), null);
  });
});

describe('5 · de paginalaag en de handlijst', () => {
  test('het routeregister en de classificatie zijn gemeten, niet geschat', () => {
    const p = paginalaag();
    assert.equal(p.bevindingen.length, 0);
    assert.ok(p.routes > 4000, `${p.routes} routes`);
    assert.ok(p.per_staat.INDEX > 400, `${p.per_staat.INDEX} op INDEX`);
    assert.ok(p.geclassificeerd > 400, `${p.geclassificeerd} geclassificeerde pagina's`);
    for (const sleutel of ['vestigingen', 'bedrijventerreinen', 'netbeheerder', 'eigen_projecten']) {
      assert.ok(p.bewijssleutels[sleutel] > 0, `bewijssleutel ${sleutel} ontbreekt`);
    }
  });

  test('drift zet de handlijst naast de code zonder er een te kiezen', () => {
    const d = drift(GRAAF);
    const bag = d.find((x) => x.bron === 'pdok_bag_wfs');
    assert.ok(bag, 'de BAG hoort in de driftlijst: de code leest meer modules dan het register noemt');
    assert.ok(bag.alleen_in_code.includes('kansen'),
      'de kansenmodule leest BAG-feiten en staat niet in de registerlijst');
    const ls = d.find((x) => x.bron === 'pdok_locatieserver');
    assert.ok(ls.alleen_in_register.includes('dak'),
      'het register kent de cascade adres → vbo → pand → dak; statisch is die niet te zien');
  });

  test('drift meldt NIETS voor een bron waar beide lijsten gelijk zijn', () => {
    const d = drift(GRAAF);
    for (const rij of d) {
      assert.ok(rij.alleen_in_code.length || rij.alleen_in_register.length,
        `${rij.bron} staat in de driftlijst zonder verschil`);
    }
  });
});
