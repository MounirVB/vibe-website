/* ============================================================================
   TOETS — DE DEMONSTRATIE IS REPRODUCEERBAAR EN EERLIJK
   ----------------------------------------------------------------------------
   §76 vraagt een REPRODUCEERBARE demonstratie. Dat woord doet het werk: een
   demonstratie die één keer is gelukt en daarna nooit meer is gedraaid, is een
   verhaal. Deze toets draait haar opnieuw en controleert drie soorten dingen.

   1. DAT ZIJ DE ACHT STAPPEN VAN §76 DOORLOOPT, en dat ten minste één
      klanttype tot en met de offertevoorbereiding komt.
   2. DAT ZIJ NIETS VOORWENDT. Elke synthetische invoer draagt dat woord, de
      prijzen heten projectprijzen, en de uitvoer zegt uitdrukkelijk dat er
      niets is verzonden en geen deal is aangemaakt.
   3. DAT ZIJ NIETS NAAR BUITEN STUURT. De e-mailadressen staan op een
      gereserveerd domein (RFC 2606), de adapters staan in testmodus, en de
      offerteroute draagt `verstuurd: false`.

   WAAROM ÉÉN KLANTTYPE EN NIET ALLE VIER. Vier klanttypen betekenen vier
   rapportages met elk een PDF uit een browser: tientallen seconden. Voor de
   vraag "is deze demonstratie reproduceerbaar" is één volledige keten genoeg,
   en de andere drie worden op hun VORM getoetst in plaats van gedraaid. Dat is
   een bewuste grens en zij staat hier zodat niemand denkt dat alle vier zijn
   nagemeten.
   ========================================================================== */
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BRON = readFileSync(join(WORTEL, 'scripts', 'demonstratie.mjs'), 'utf8');
const CODE = BRON.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const POORT = 4298;
let uitkomst;

before(() => {
  const r = spawnSync('node', ['scripts/demonstratie.mjs', '--klant', 'ondernemer', '--poort', String(POORT)], {
    cwd: WORTEL, encoding: 'utf8', timeout: 600000,
  });
  uitkomst = { code: r.status, uit: r.stdout || '', fout: (r.stderr || '').slice(0, 800) };
}, { timeout: 600000 });

/* ========================================================================== */
describe('de acht stappen van §76', () => {
  /* De namen staan als LITERAL en in de volgorde van §76. Zou de lijst uit het
     script worden gelezen, dan keurt deze toets elke keten goed — inclusief een
     keten die stappen overslaat. */
  const STAPPEN = [
    'organische landingspagina',
    'rapportageaanvraag',
    'niveau 1 rapportage',
    'commerciële lead',
    'aanvullende gegevens',
    'niveau 2 analyse',
    'niveau 3 businesscase',
    'offertevoorbereiding',
  ];

  test('de demonstratie draait zonder fout', () => {
    assert.equal(uitkomst.code, 0, `exitcode ${uitkomst.code}; stderr: ${uitkomst.fout}`);
    assert.ok(uitkomst.uit.length > 1000, `slechts ${uitkomst.uit.length} tekens uitvoer`);
  });

  test('alle acht stappen komen voor, en in deze volgorde', () => {
    let vorige = -1;
    for (const [i, naam] of STAPPEN.entries()) {
      const positie = uitkomst.uit.indexOf(naam);
      assert.ok(positie > 0, `stap ${i + 1} '${naam}' staat niet in de uitvoer`);
      assert.ok(positie > vorige,
        `stap ${i + 1} '${naam}' staat VOOR de vorige stap; de keten van §76 heeft een volgorde`);
      vorige = positie;
    }
  });

  test('de ondernemer komt tot en met de offerte-overdracht', () => {
    assert.match(uitkomst.uit, /offertevoorbereiding\s+OVERDRACHT GEREED/,
      'de offerte-overdracht kwam niet rond; §76 vraagt de keten tot en met de offertevoorbereiding');
    assert.match(uitkomst.uit, /offerteregels, controletotaal/,
      'de overdracht draagt geen regels met een controletotaal');
  });

  test('de vier intelligencelagen staan er met hun modulestand', () => {
    /* §76: "Toon hoe Capacity Intelligence, Area Intelligence, Property
       Intelligence en Opportunity Intelligence gezamenlijk bijdragen." Niet de
       NAMEN noemen maar per laag zeggen welke module gereed is. */
    for (const laag of ['Area Intelligence', 'Property Intelligence', 'Capacity Intelligence', 'Opportunity Intelligence']) {
      const regel = uitkomst.uit.split('\n').find((r) => r.includes(laag));
      assert.ok(regel, `${laag} staat niet in de uitvoer`);
      assert.match(regel, /=(GEREED|LEEG|MISLUKT)/,
        `${laag} staat er zonder modulestand: "${regel.trim()}"`);
    }
  });

  test('de congestiestand draagt het voorbehoud van §11', () => {
    assert.match(uitkomst.uit, /GEBIEDSstand en geen uitspraak over deze aansluiting/,
      'de congestiestand staat er zonder het voorbehoud dat een gebiedsstand geen aansluiting is');
  });
});

/* ========================================================================== */
describe('de demonstratie wendt niets voor', () => {
  test('de synthetische invoer heet synthetisch', () => {
    assert.match(uitkomst.uit, /SYNTHETISCH/,
      'de aangeleverde gegevens van niveau 2 staan er zonder de markering SYNTHETISCH');
    assert.match(uitkomst.uit, /5\/5 aangeleverd \(SYNTHETISCH\)/);
  });

  test('de prijzen heten PROJECTPRIJZEN en geen prijzen van Vibe Energy', () => {
    assert.match(uitkomst.uit, /prijsbron: projectprijzen voor/,
      'de bedragen staan er zonder prijsbron; dan leest een lezer ze als prijzen van Vibe Energy');
    assert.match(uitkomst.uit, /geen prijsopgave van Vibe Energy/,
      'de afsluiting zegt niet dat dit geen prijsopgave is');
  });

  test('de stand ZONDER prijzen wordt óók getoond', () => {
    /* DIT IS DE EERLIJKSTE REGEL VAN DE DEMONSTRATIE. Zonder vastgestelde
       staffel weigert de rekenkern elk bedrag; dat tonen vóór de projectprijzen
       is het verschil tussen een demonstratie en een verkooppraatje. */
    assert.match(uitkomst.uit, /businesscase ZONDER prijzen.*financieel toonbaar: NEE/s,
      'de stand zonder prijzen staat er niet; dan lijkt het alsof de rekenkern uit zichzelf bedragen geeft');
    assert.match(uitkomst.uit, /prijsstaffel van Vibe Energy is nog niet vastgesteld/);
  });

  test('het dakvoorbehoud reist mee', () => {
    assert.match(uitkomst.uit, /voorbehoud dakconstructie/,
      'het voorbehoud dat het dakoppervlak niet uit een constructieve keuring komt, staat er niet');
  });

  test('wat NIET is opgenomen staat erbij', () => {
    assert.match(uitkomst.uit, /niet opgenomen:.*vermogensbesparing/s,
      'de vermogensbesparing die niet gewaardeerd kan worden, staat niet als uitzondering vermeld');
  });
});

/* ========================================================================== */
describe('er gaat niets naar buiten', () => {
  test('de uitvoer zegt dat er niets is verzonden en geen deal is aangemaakt', () => {
    assert.match(uitkomst.uit, /VERSTUURD: nee · IN CRM: nee/,
      'de overdracht meldt niet dat zij niet is verstuurd en niet in een CRM staat');
    assert.match(uitkomst.uit, /NUL verzonden/, 'de mailadapter meldt niet dat er nul is verzonden');
  });

  test('de e-mailadressen staan op een gereserveerd domein', () => {
    assert.match(CODE, /@voorbeeld\.invalid/,
      'de demonstratie gebruikt geen gereserveerd e-maildomein; RFC 2606 reserveert .invalid');
    /* En er staat geen ECHT adres in de bron. Een adres op een bestaand domein
       in een demonstratiescript wordt op een dag werkelijk gebruikt. */
    const adressen = [...CODE.matchAll(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi)].map((m) => m[0]);
    for (const a of adressen) {
      assert.match(a, /\.(?:invalid|test|example|localhost)$/,
        `'${a}' staat op een domein dat kan bestaan; dat hoort niet in een demonstratiescript`);
    }
  });

  test('de adapters staan in testmodus', () => {
    assert.match(CODE, /MAIL_MODUS:\s*'test'/);
    assert.match(CODE, /CRM_MODUS:\s*'test'/);
  });

  test('de demonstratie doodt geen processen op patroon', () => {
    for (const verboden of ['pkill', 'killall', 'kill -9']) {
      assert.ok(!CODE.includes(verboden), `de demonstratie gebruikt '${verboden}'`);
    }
    assert.match(CODE, /server\.kill\('SIGTERM'\)/, 'de eigen server wordt niet netjes gestopt');
  });
});

/* ========================================================================== */
describe('de vijf klanttypen — op vorm, niet gedraaid', () => {
  /* ALLEEN DE ONDERNEMER IS GEDRAAID (zie de kop). De andere vier worden hier
     op hun VORM getoetst; dat is minder, en het staat er zodat niemand denkt
     dat alle vijf zijn nagemeten. */
  test('er zijn vijf klanttypen met een eigen rol en landingspagina', () => {
    /* HET VIJFDE IS DE WONINGCORPORATIE, en dat is een gat dat is gedicht. FC
       §67 noemt acht perspectieven; bij de woningcorporatie stond in
       `docs/strategisch-dossier/commerciele-acceptatie.md` letterlijk "NIET
       GEMETEN in de demonstratie". Nu wordt het perspectief gedraaid, en de
       uitkomst is een weigering met de reden erbij. */
    const sleutels = [...CODE.matchAll(/sleutel:\s*'(ondernemer|beheerder|parkmanager|vve|corporatie)'/g)].map((m) => m[1]);
    assert.deepEqual([...new Set(sleutels)].sort(),
      ['beheerder', 'corporatie', 'ondernemer', 'parkmanager', 'vve']);
  });

  test('het corporatieperspectief draagt zijn eigen gemeten weigering', () => {
    /* NIET "er is een corporatietype" maar: het type noemt de blokkade die het
       werkelijk raakt. Gemeten op de draaiende opstelling: de rapportage komt
       uit op ONVOLDOENDE_DATA met de reden dat een rapportage over
       corporatiebezit een objectlijst vraagt. */
    assert.match(CODE, /vastgoedtype:\s*'corporatiebezit'/,
      'het corporatietype vraagt geen corporatiebezit aan; dan meet het een ander perspectief');
    assert.match(CODE, /entiteit `portefeuille`/,
      'de reden waarom dit type strandt, verwijst niet naar de gemeten regel in contracten.mjs');
    /* DE GEMEENTE MOET MEE. Zonder haar strandt de aanvraag op een ANDERE
       blokkade ("geen gemeente vastgesteld") en meet dit klanttype niet wat het
       belooft. Dat is één keer gebeurd en daarom staat het hier. */
    assert.match(CODE, /plaats: 'Rotterdam', gemeente: 'Rotterdam',\s*\n\s*vastgoedtype: 'corporatiebezit'/,
      'de corporatie-aanvraag draagt geen gemeente; dan meet zij de gemeenteblokkade in plaats van '
      + 'de objectlijstblokkade');
  });

  test('elke landingspagina bestaat in het routeregister', () => {
    /* Een demonstratie die begint bij een pagina die 404 geeft, demonstreert
       een 404. Dat is één keer gebeurd: drie van de vier landingspagina's waren
       door mij verzonnen. */
    const register = JSON.parse(readFileSync(join(WORTEL, 'data', 'seo', 'routes.json'), 'utf8'));
    const lijst = (Array.isArray(register) ? register : (register.routes || register.paginas || []))
      .map((x) => (typeof x === 'string' ? x : (x.pad || x.url || x.route)))
      .filter(Boolean)
      .map((p) => (p.startsWith('/') ? p : `/${p}`));
    const paginas = [...CODE.matchAll(/landingspagina:\s*'([^']+)'/g)].map((m) => m[1]);
    assert.equal(paginas.length, 5, `${paginas.length} landingspagina's`);
    for (const p of paginas) {
      assert.ok(lijst.includes(p),
        `'${p}' staat niet in data/seo/routes.json; een demonstratie die begint bij een 404, `
        + 'demonstreert een 404');
    }
  });

  test('de klanttypen die NIET verder komen, dragen de reden', () => {
    assert.match(CODE, /waarom_niet_verder/,
      'een klanttype dat stopt, draagt geen reden; dan leest het als een storing');
    assert.match(CODE, /nietBijEntiteit/,
      'de reden waarom een gebiedsrapportage geen businesscase oplevert, verwijst niet naar de gemeten regel');
  });
});
