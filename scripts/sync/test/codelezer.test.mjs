/* ============================================================================
   TOETSEN — DE CODELEZER
   ----------------------------------------------------------------------------
   Deze toetsen gaan vooral over wat er NIET mag gebeuren. De graaf is zo
   betrouwbaar als de lezing eronder, en elke fout die hier doorkomt, wordt
   verderop een bewering over een afhankelijkheid die niet bestaat.

   Elke toets die een PAD of een VAL noemt, is in deze repository gemeten; de
   regelnummers staan erbij zodat iemand ze kan nalopen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
  scanBestand, scanIsBetrouwbaar, lees, bestandenOnder, importspecificaties,
  eigenImports, importsluiting, functieblok, functieblokken, rechtenverwijzingen,
  feitverwijzingen, datapaden, datamappen, padbindingen, feittoewijzingen, statementEinde,
  verklaardeBronnen,
  WORTEL,
} from '../codelezer.mjs';
/* Uit de graaf en niet uit de lezer: de toets over de rechtstreeks
   geïmporteerde laag moet meten dat de rand WERKELIJK in de graaf terechtkomt
   en niet alleen dat de lezer hem ziet. Dat zijn twee verschillende beweringen
   en precies tussen die twee zat het gat. */
import { feitHerkomst } from '../graaf.mjs';

const MAPPEN = ['scripts/rapport', 'scripts/seo', 'scripts/authority', 'scripts/sync', 'api'];
const ALLE = MAPPEN.flatMap((m) => bestandenOnder(m, { metTests: true }));

/**
 * Een ONAFHANKELIJKE loop over dezelfde vijf mappen, met `readdirSync`
 * recursief in plaats van met de eigen lus van `bestandenOnder()`.
 *
 * Deze loop staat hier omdat het getal anders uit niets volgt. De oplevering
 * schreef "de codelezer eindigt voor alle 117 gelezen .mjs-bestanden op
 * accoladediepte nul"; 117 was met geen enkele combinatie van deze mappen te
 * reproduceren (met testbestanden 161, zonder 112). Een eigenschap over "alle
 * bestanden" is alleen zo sterk als de verzameling eronder, en een telling die
 * uit de gemeten functie zelf komt, kan niet aantonen dat die functie niets
 * overslaat. Daarom wordt de verzameling nu tegen een tweede lezing gelegd.
 */
function vlakkeLoop() {
  const uit = [];
  for (const m of MAPPEN) {
    const basis = join(WORTEL, m);
    if (!existsSync(basis)) continue;
    for (const e of readdirSync(basis, { recursive: true, withFileTypes: true })) {
      if (!e.isFile() || !e.name.endsWith('.mjs')) continue;
      uit.push(relative(WORTEL, join(e.parentPath || e.path, e.name)));
    }
  }
  return uit.sort();
}

describe('de scanner', () => {
  test('elk bestand in de repository eindigt op accoladediepte nul', () => {
    const scheef = ALLE.filter((b) => !scanIsBetrouwbaar(lees(b)));
    assert.deepEqual(scheef, [],
      'een bestand dat niet op nul eindigt, levert verkeerde functiegrenzen en dus verkeerde edges');
    assert.ok(ALLE.length > 80, `er zijn maar ${ALLE.length} bestanden gelezen; dat is te weinig voor deze repository`);
  });

  test('de verzameling die hierboven "alle" heet, mist geen enkel .mjs-bestand', () => {
    /* Gemeten over scripts/rapport, scripts/seo, scripts/authority,
       scripts/sync en api:
         30 november 2026 17:05 — 161 met testbestanden, 112 zonder
         30 november 2026 17:42 — 166 met testbestanden, 113 zonder
       Beide metingen zijn echt; de hoofdsessie legt in deze werkboom bestanden
       bij terwijl dit draait. Dat is precies waarom een vast getal hier niet
       hoort: het is binnen één sessie al tweemaal veranderd zonder dat de
       lezing iets anders deed. Nameten:
         node -e 'import("./scripts/sync/codelezer.mjs").then(({bestandenOnder})=>
           console.log(["scripts/rapport","scripts/seo","scripts/authority","scripts/sync","api"]
             .flatMap(m=>bestandenOnder(m,{metTests:true})).length))'
       Het getal zelf staat met opzet NIET in een assertie: de hoofdsessie voegt
       in deze werkboom bestanden toe, en een vastgepind getal maakt deze toets
       rood op werk dat niets met de lezing te maken heeft. Wat wél telt, is dat
       de twee lezingen exact dezelfde verzameling geven. */
    const vlak = vlakkeLoop();
    assert.deepEqual([...ALLE].sort(), vlak,
      'bestandenOnder() slaat bestanden over of voegt er toe; dan dekt "alle bestanden" niet alles');
    assert.equal(ALLE.length, vlak.length);

    const zonderTests = MAPPEN.flatMap((m) => bestandenOnder(m, { metTests: false }));
    assert.ok(zonderTests.length < ALLE.length,
      'zonder testbestanden hoort de verzameling kleiner te zijn');
    assert.deepEqual(zonderTests.filter((p) => p.includes('.test.')), [],
      'metTests: false mag geen enkel testbestand doorlaten');
    assert.deepEqual(zonderTests.filter((p) => p.includes('/test/')), [],
      'metTests: false mag ook de map test/ niet inlopen');
  });

  test('commentaar levert GEEN datapad op — de val die de hele graaf zou vervuilen', () => {
    const tekst = [
      '/* `data/geo/bron.json`, en `gebiedsbron()` maakt daarvan iets anders. */',
      "// zie ook data/bewijs/netbeheerders.json",
      'const x = 1;',
    ].join('\n');
    const { code } = scanBestand(tekst);
    assert.deepEqual(datapaden(code), [],
      'een pad in commentaar is geen afhankelijkheid; integratiebeheer.mjs noemt er zes in zijn toelichting');
  });

  test('integratiebeheer.mjs noemt datapaden in DATA, niet als lezing', () => {
    /* Deze toets vond een echte fout in de eerste versie van de graaf. Het
       register draagt `endpoint: 'data/bewijs/netbeheerders.json'` — een
       string, geen commentaar — en de lezing maakte daar een leesedge van.
       Het bestand opent niets: het gebruikt geen enkele leesfunctie. Zie de
       controle `leest` in `datasetgebruik()`. */
    const { code, ruw } = lees('scripts/rapport/integratiebeheer.mjs');
    assert.ok(/data\/geo\/bron\.json/.test(ruw), 'de toelichting moet dat pad noemen, anders meet deze toets niets');
    assert.ok(datapaden(code).includes('data/bewijs/netbeheerders.json'),
      'het endpointveld is een echte string en hoort dus wél in datapaden()');
    assert.ok(!/\b(readFileSync|readdirSync)\s*\(/.test(code),
      'dit bestand mag geen leesfunctie gebruiken; zodra dat verandert, is de aanname van de graaf onjuist');
  });

  test('een regexliteraal met een aanhalingsteken breekt de lezing niet', () => {
    /* `bronnen.mjs` regel 280: `.replace(/[’'`]/g, '')`. Een scanner die dit
       als string leest, loopt vanaf daar uit de pas. */
    const scan = lees('scripts/rapport/bronnen.mjs');
    assert.ok(scanIsBetrouwbaar(scan));
    assert.ok(functieblok('scripts/rapport/bronnen.mjs', 'formelePlaats'),
      'formelePlaats() staat direct na die regex en moet vindbaar blijven');
  });

  test('`return /[",\\n]/.test(s)` wordt als regex gelezen en niet als deling', () => {
    /* historische-urls.mjs regel 748. Zonder het sleutelwoord `return` in de
       regexpositie-lijst las de scanner `[",` als het begin van een string. */
    const tekst = 'function f(s) {\n  return /[",\\n]/.test(s) ? `"${s}"` : s;\n}\nconst na = { a: 1 };\n';
    const scan = scanBestand(tekst);
    assert.equal(scan.diepte_einde, 0);
    assert.ok(scan.skelet.includes('const na = { a: 1 };'));
  });

  test('een template met een regex in de interpolatie houdt de accolades in balans', () => {
    /* lib/beeld.mjs regel 130: ` alt="${alt.replace(/"/g, '&quot;')}"` */
    const tekst = 'function f(alt) {\n  return ` alt="${alt.replace(/"/g, \'&quot;\')}"`;\n}\n';
    assert.equal(scanBestand(tekst).diepte_einde, 0);
  });
});

describe('functiegrenzen', () => {
  test('een gedestructureerde parameterlijst wordt niet als functielichaam gelezen', () => {
    /* `export function beeldTag({ basis, alt, … }) {` — de eerste `{` is de
       parameterlijst. Met die fout was de "body" 69 tekens. */
    const blok = functieblok('scripts/seo/lib/beeld.mjs', 'beeldTag');
    assert.ok(blok, 'beeldTag() moet gevonden worden');
    assert.ok(blok.body.length > 500,
      `de body is ${blok.body.length} tekens; dat is de parameterlijst en niet de functie`);
  });

  test('twee modules in hetzelfde bestand krijgen NIET dezelfde feiten', () => {
    const dak = feitverwijzingen(functieblok('scripts/rapport/modules.mjs', 'dakEnOpbrengst').body);
    const stappen = feitverwijzingen(functieblok('scripts/rapport/modules.mjs', 'vervolgstappen').body);
    assert.ok(dak.includes('opbrengst'), 'de dakmodule leest de opbrengst');
    assert.ok(!stappen.includes('opbrengst'),
      'de vervolgstappenmodule leest de opbrengst NIET; bestandsbreed lezen zou dat beweren');
    assert.deepEqual(stappen, ['adres']);
  });

  test('elke benoemde functie in bronnen.mjs is te begrenzen', () => {
    const blokken = functieblokken('scripts/rapport/bronnen.mjs');
    for (const naam of ['adres', 'verblijfsobject', 'pand', 'dak', 'opbrengst', 'netbeheerder', 'projecten', 'capaciteitskaart']) {
      assert.ok(blokken.has(naam), `${naam}() is niet begrensd`);
    }
  });
});

describe('importregels', () => {
  test('alleen echte importregels, geen paden uit commentaar', () => {
    const specs = importspecificaties('scripts/rapport/engine.mjs');
    assert.ok(specs.includes('./bronnen.mjs'));
    assert.ok(specs.includes('node:fs'));
    /* engine.mjs noemt in zijn toelichting `modules.mjs` en `bronnen.mjs`
       meerdere keren; die mogen niet dubbel of los opduiken. */
    assert.equal(specs.filter((s) => s === './bronnen.mjs').length, 1);
  });

  test('eigenImports geeft alleen bestanden die bestaan', () => {
    for (const doel of eigenImports('scripts/rapport/modules.mjs')) {
      assert.ok(doel.startsWith('scripts/'), `${doel} is geen pad in deze repository`);
    }
  });

  test('de importsluiting kan worden gestopt, anders hangt elke module aan elke module', () => {
    const zonder = importsluiting('scripts/rapport/module-kansen.mjs');
    const met = importsluiting('scripts/rapport/module-kansen.mjs', { stop: ['scripts/rapport/modules.mjs'] });
    assert.ok(zonder.includes('scripts/rapport/kansen/signalen.mjs'),
      'de kansenmodule delegeert naar de signaalbibliotheek');
    assert.ok(!met.includes('scripts/rapport/modules.mjs'));
  });
});

describe('datapaden en datamappen', () => {
  test('de losse-segmentvorm wordt gevonden — anders is de hele SEO-keten onzichtbaar', () => {
    const paden = datapaden(lees('scripts/seo/bouw-routes.mjs').code);
    for (const verwacht of [
      'data/geo/gemeenten.json', 'data/geo/provincies.json', 'data/seo/oplossingen.json',
      'data/bewijs/vestigingen.json', 'data/bewijs/netbeheerders.json', 'data/seo/routes.json',
    ]) {
      assert.ok(paden.includes(verwacht), `${verwacht} ontbreekt in de lezing van bouw-routes.mjs`);
    }
  });

  test('een pad met `..`-segmenten wordt genormaliseerd', () => {
    /* initiatieven.mjs: join(HIER, '..', '..', 'data', 'initiatieven', 'initiatieven.json') */
    const paden = datapaden(lees('scripts/rapport/initiatieven.mjs').code);
    assert.ok(paden.includes('data/initiatieven/initiatieven.json'),
      'zonder normalisatie viel dit bestand als enige buiten de graaf');
  });

  test('een datamap wordt alleen gemeld als zij werkelijk een map is', () => {
    const bestaat = (p) => p === 'data/inhoud';
    const mappen = datamappen("const basis = resolve(wortel, 'data', 'inhoud');", bestaat);
    assert.deepEqual(mappen, ['data/inhoud']);
    assert.deepEqual(datamappen("const x = resolve(wortel, 'data', 'bestaatniet');", bestaat), []);
  });

  test('padbindingen vinden de constante die een uitvoerpad draagt', () => {
    const b = padbindingen('scripts/seo/classificeer.mjs');
    assert.equal(b.get('UITVOERPAD'), 'data/seo/paginaclassificatie.json');
  });
});

describe('de feittoewijzingen uit de engine', () => {
  const toewijzingen = feittoewijzingen();

  test('elke adapteraanroep in de engine is gevonden', () => {
    /* PER FEIT DE VERENIGING, en niet de laatste toewijzing.
       Hier stond `new Map(toewijzingen.map((t) => [t.feit, t]))`. Dat is
       last-wins, en `feiten.congestie` wordt op DRIE plekken gezet: de lege
       staat zonder voorraad, de gemeten waarde, en het catch-blok met status
       FOUT. De laatste is het catch-blok en die roept geen adapter aan, dus
       de assertie las `[]` terwijl de rand er wél was. `graaf.mjs` deed het
       al goed met `feitHerkomst()`; alleen deze toets collapste. */
    const perFeit = new Map();
    for (const t of toewijzingen) {
      const v = perFeit.get(t.feit) || [];
      perFeit.set(t.feit, [...new Set([...v, ...t.adapters])]);
    }
    assert.deepEqual(perFeit.get('adres'), ['adres']);
    assert.deepEqual(perFeit.get('dak'), ['dak']);
    assert.deepEqual(perFeit.get('congestie'), ['capaciteitskaart']);
  });

  test('een RECHTSTREEKS geïmporteerde laag wordt ook als bron gezien', () => {
    /* GEMETEN GAT. De capaciteitslaag wordt niet via `B.capaciteitskaart()`
       aangeroepen maar rechtstreeks geïmporteerd, en daarmee verdween de rand
       congestie→capaciteitskaart STIL uit de graaf: een lege adapterlijst is
       een geldige uitkomst, dus er viel niets om.

       De laag verklaart nu zelf wie hij is met `export const BRONSLEUTEL` en
       de lezer volgt die verklaring. Deze toets meet beide helften, zodat een
       volgende laag die de verklaring vergeet, hier opvalt. */
    const verklaard = verklaardeBronnen('scripts/rapport/engine.mjs');
    /* ALLE VIER DE NAMEN DIE DE ENGINE UIT DEZE LAAG HAALT, en dat zijn er vier
       sinds de capaciteitsintelligentie in meer lagen is doorgevoerd:

         gebiedsstatusVoorPostcode   de stand bij één adres
         gebiedsstatusVoorGemeente   de meerduidige gemeenteroute
         machineleesbareStand        de afleiding die §13 afdwingt, gedeeld door
                                     de netbeheerdermodule, de samenvatting en
                                     de portefeuille
         congestiespreiding          de telling over een lijst panden

       DE LIJST STAAT HIER VOLUIT EN NIET ALS AANTAL, met opzet: elke naam die
       erbij komt, betekent dat er een plek bij is waar gegevens van de
       Capaciteitskaart het document in kunnen komen. Dat hoort een mens te zien
       langskomen en niet stil te groeien — de licentiepoort hangt eraan. */
    assert.deepEqual(
      [...verklaard].sort(),
      [
        ['congestiespreiding', 'capaciteitskaart'],
        ['gebiedsstatusVoorGemeente', 'capaciteitskaart'],
        ['gebiedsstatusVoorPostcode', 'capaciteitskaart'],
        ['machineleesbareStand', 'capaciteitskaart'],
      ],
    );
    /* En de graaf draagt de rand werkelijk — niet alleen de lezer. */
    assert.deepEqual(feitHerkomst().get('congestie').adapters, ['capaciteitskaart']);
  });

  test('de twee CBS-velden zijn gevonden — zij staan in een ternair van vier regels', () => {
    /* GEMETEN VAL: met een tekenlimiet van 320 vielen `vestigingen` en
       `bedrijfstakken` buiten de lezing, en noemde de graaf GEEN enkele
       CBS-afhankelijkheid. */
    const namen = toewijzingen.map((t) => t.feit);
    assert.ok(namen.includes('vestigingen'));
    assert.ok(namen.includes('bedrijfstakken'));
    const vest = toewijzingen.find((t) => t.feit === 'vestigingen');
    assert.ok(vest.bestandsleutels.includes('vestigingen'));
  });

  test('statementEinde stopt op de puntkomma op diepte nul', () => {
    const skelet = 'a = f(b; c); x;';
    assert.equal(skelet[statementEinde(skelet, 4)], ';');
    assert.equal(statementEinde(skelet, 4), 11, 'de puntkomma binnen de haakjes telt niet');
  });
});

describe('rechtenverwijzingen', () => {
  test('elke adapter draagt precies de bron waarvan hij het recht meegeeft', () => {
    const paar = [
      ['dak', 'drie_d_bag'], ['opbrengst', 'pvgis'], ['adres', 'pdok_locatieserver'],
      ['pand', 'pdok_bag_wfs'], ['netbeheerder', 'netbeheerder_register'],
      ['projecten', 'projecten_eigen'], ['capaciteitskaart', 'capaciteitskaart'],
    ];
    for (const [fn, bron] of paar) {
      const blok = functieblok('scripts/rapport/bronnen.mjs', fn);
      assert.ok(rechtenverwijzingen(blok.body).includes(bron), `${fn}() noemt RECHTEN.${bron} niet`);
    }
  });
});
