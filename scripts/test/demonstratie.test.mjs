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

/* ══════════ EEN VRIJE POORT, EN NIET EEN GEKOZEN GETAL ═════════════════════
   Hier stond `const POORT = 4298`. Een vast getal werkt zolang niemand anders
   het heeft, en dat is op deze machine geen gegeven: er draaien tientallen
   werkbomen en vaak meer dan één sessie. Gemeten op 7 december 2026: deze
   bundel viel in de VOLLEDIGE suite één keer om op zes toetsen tegelijk en
   draaide daarna drie keer op rij groen in isolatie. Dat is geen regressie maar
   een poort die bezet was — en een suite die op zo'n botsing kan omvallen,
   levert een groen dat niets zegt.

   DE POORT WORDT DAAROM BIJ HET STARTEN OPGEVRAAGD: poort 0 laat het
   besturingssysteem een vrije poort kiezen, de bundel leest welke dat was en
   geeft die door. Dezelfde constructie staat in api/test/api.test.mjs. */
import { createServer } from 'node:net';

const POORT = await new Promise((klaar, mis) => {
  const s = createServer();
  s.unref();
  s.on('error', mis);
  s.listen(0, '127.0.0.1', () => {
    const { port } = s.address();
    s.close(() => klaar(port));
  });
});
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

  test('het corporatieperspectief loopt de reis die een corporatie werkelijk loopt', () => {
    /* ======================================================================
       DEZE CONTROLE PINDE DE OUDE WEIGERING VAST, EN DAARMEE DE REIS.

       Zij eiste twee dingen die op 6 december 2026 onwaar zijn geworden:
       dat de reden de tekst `entiteit \`portefeuille\`` bevat, en dat de
       aanvraag een STRAATADRES draagt (`plaats: 'Rotterdam', gemeente:
       'Rotterdam'`).

       Beide hoorden bij de stand waarin deze reis strandde op
       ONVOLDOENDE_DATA. Die stand is weg: de aanvraagreis verzamelt
       `portefeuille_csv`, `corporatiebezit` staat in `TYPEN_GEBIED`, en de
       reis komt tot stap 7 — de niveau-3-businesscase, die om gegevens vraagt
       die alleen de eigenaar heeft. Het adres is er bovendien UIT, want bij
       entiteit `portefeuille` draaien de gebouwmodules niet en betekende het
       in het document niets.

       Een controle die de oude weigering als eis vastlegt, houdt precies de
       reparatie tegen die haar opheft. Dat is in deze boom de twaalfde keer.

       WAT ER NU WORDT GEMETEN is de eigenschap die niet veroudert: het
       perspectief vraagt het juiste TYPE aan, het stuurt een objectlijst mee
       zodat de reis werkelijk loopt, en het stuurt GEEN straatadres — want dat
       zou de reis op de pandroute zetten.
       ==================================================================== */
    assert.match(CODE, /vastgoedtype:\s*'corporatiebezit'/,
      'het corporatietype vraagt geen corporatiebezit aan; dan meet het een ander perspectief');
    assert.match(CODE, /objectlijst:\s*\{/,
      'de corporatie-aanvraag stuurt geen objectlijst mee. Zonder lijst komt de rapportage uit op '
      + 'ONVOLDOENDE_DATA en meet dit perspectief een blokkade die sinds 5 december 2026 is '
      + 'opgeheven — dat is een gemeten weigering op een verlopen grond.');
    /* DE GEMEENTE MOET MEE EN HET ADRES NIET. Zonder gemeente strandt de
       aanvraag op "geen gemeente vastgesteld" — een ANDERE blokkade dan deze
       reis hoort te laten zien. Dat is één keer gebeurd en daarom staat het
       hier; alleen is het nu de gemeente ZONDER straat. */
    const blok = /sleutel: 'corporatie'[\s\S]{0,2600}?\n  \},/.exec(CODE);
    assert.ok(blok, 'het corporatieblok is niet te vinden');
    assert.match(blok[0], /gemeente: 'Rotterdam'/,
      'de corporatie-aanvraag draagt geen gemeente; dan meet zij de gemeenteblokkade');
    assert.ok(!/straat:/.test(blok[0]),
      'de corporatie-aanvraag draagt een straatadres. Bij entiteit `portefeuille` draaien de '
      + 'gebouwmodules niet, dus volgt er uit dat adres geen verblijfsobject en betekent het in het '
      + 'document niets — het zet de reis alleen op de verkeerde route.');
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
    /* ======================================================================
       DE TWEEDE ASSERTIE HIER PINDE OOK EEN VERLOPEN GROND.

       Zij eiste de tekst `nietBijEntiteit` in de code, als bewijs dat de reden
       naar de gemeten regel verwees waarom een gebiedsrapportage geen
       businesscase oplevert. Die conclusie is op 6 december 2026 WEERLEGD: de
       collectieve route levert wél een businesscase, op batterij en peak
       shaving, zonder enige zonmaat. De parkmanagerreis komt daardoor tot stap
       7 in plaats van stap 4.

       De regel `nietBijEntiteit: ['gebied','portefeuille']` bestaat nog en is
       nog steeds juist — er is geen dakmodule bij een gebied — maar zij is niet
       meer de reden dat de reis stopt. Een assertie op die tekst meet dus of
       iemand een TOELICHTING heeft laten staan, niet of de reden klopt.

       WAT ER NU WORDT GEMETEN: elk klanttype dat de keten niet afmaakt draagt
       een reden, en die reden is CONCREET — zij noemt een pad, een veld of een
       keuzelijst die iemand kan nalopen. Dat is de eigenschap die de oude
       assertie bedoelde en die niet veroudert bij de volgende reparatie.
       ==================================================================== */
    assert.match(CODE, /waarom_niet_verder/,
      'een klanttype dat stopt, draagt geen reden; dan leest het als een storing');

    /* Elke reden die er staat, moet iets noemen dat na te lopen is. */
    const redenen = [...CODE.matchAll(/waarom_niet_verder:\s*(?:'|\n\s*')([\s\S]*?)',\n/g)]
      .map((m) => m[1].replace(/'\s*\+\s*'/g, ''));
    assert.ok(redenen.length >= 1,
      'er staat geen enkele uitgeschreven reden in de code; dan meet deze controle niets');
    for (const r of redenen) {
      const concreet = /[\w./-]+\.(?:mjs|js|json)/.test(r)
        || /\bniveau \d\b/.test(r)
        || /`[a-z_]+`/.test(r)
        || /\b\d{2,}\b/.test(r);
      assert.ok(concreet,
        'een reden noemt geen pad, geen veld, geen niveau en geen getal; dan is zij niet na te '
        + `lopen. Nu: ${JSON.stringify(r.slice(0, 140))}`);
    }
  });
});
