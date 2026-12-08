/* ============================================================================
   POORT — OAUTH IS VOORBEREID EN NIET UITGEVOERD, EN DE ZES NAMEN ZIJN GEMETEN
   ----------------------------------------------------------------------------
   WAAROM DEZE TOETSEN BESTAAN.

   §54 vraagt om OAuth-VOORBEREIDING, en §5 van de opdracht zet een
   sleutelaanvraag en een externe aanroep bij de handelingen die niet
   ongeautoriseerd mogen worden uitgevoerd. Een belofte in een codecommentaar
   dat er niets wordt aangeroepen, is geen afdwinging: de eerste keer dat
   iemand "even een tokentje halen om te kijken of het werkt" inbouwt, is die
   belofte weg en staat het commentaar er nog.

   DRIE DINGEN DIE HIER ONVERANDERLIJK MOETEN BLIJVEN:

     1. GEEN NETWERKAANROEP IN DIT BESTAND. Geen fetch, geen http, geen
        Google-bibliotheek. Deze toets leest de broncode en controleert dat.

     2. ELK VAN DE ZES VARIABELEN WORDT BIJ NAAM GENOEMD, en de naam moet
        LETTERLIJK overeenkomen met wat er in `intelligence/.env.voorbeeld` en
        in `scripts/activeer.mjs` staat. Een afwijkende naam betekent dat de
        activeringsprocedure op een andere variabele kijkt dan de code leest,
        en dan staat de koppeling op 'niet geconfigureerd' terwijl de sleutel
        er is.

     3. ER WORDT NOOIT EEN WAARDE AFGEDRUKT. `scripts/dev-server.mjs` legt in
        zijn kop uit hoeveel logbestanden op deze machine al een geldig geheim
        droegen doordat een waarde op stdout kwam. Deze laag drukt namen af en
        GEZET of ONTBREEKT, nooit meer.
   ========================================================================== */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CONTRACT, VARIABELEN, SCOPES, SLEUTELSOORT, PROPERTY_BESLUIT, STAPPEN,
  GENOEMDE_API_METHODEN, standVanVariabelen,
} from '../oauth-contract.mjs';
import { DIENSTEN } from '../../../activeringsdiensten.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = join(HIER, '..', '..', '..', '..');
const BRON = readFileSync(join(HIER, '..', 'oauth-contract.mjs'), 'utf8');

/* DE ZES NAMEN ZOALS ZE ERGENS ANDERS STAAN. Deze toets leest de twee echte
   bestanden; hij vergelijkt het contract dus met de BRON en niet met een
   tweede lijst in deze toets. Een lijst hier zou samen met het contract
   kunnen verouderen zonder dat iemand het merkt. */
const ENV_VOORBEELD = readFileSync(join(WORTEL, 'intelligence', '.env.voorbeeld'), 'utf8');
const ACTIVEER = readFileSync(join(WORTEL, 'scripts', 'activeer.mjs'), 'utf8');

describe('er wordt geen enkele OAuth-aanroep gedaan', () => {
  test('het contractbestand bevat geen netwerkaanroep', () => {
    /* Op IMPORTS en AANROEPEN, niet op het woord googleapis: de scopes ZIJN
       googleapis.com-URL's en die horen hier juist te staan. Een test die op
       het woord zoekt, dwingt de scope-URL eruit en daarmee precies de
       informatie die de directie nodig heeft. */
    const verboden = [
      'fetch(', 'XMLHttpRequest', "from 'node:http", "require('http", 'got(', 'axios',
      "from 'googleapis'", "require('googleapis')", "from 'google-auth", 'new google.auth',
      'oauth2.googleapis.com', 'accounts.google.com/o/oauth2',
    ];
    for (const v of verboden) {
      assert.ok(!BRON.includes(v),
        `oauth-contract.mjs bevat "${v}". Dit bestand is DATA en geen client: §5 van de opdracht `
        + 'zet een externe aanroep bij de handelingen die niet ongeautoriseerd mogen worden '
        + `uitgevoerd. Doen: haal "${v}" eruit en laat het contract beschrijven wat de directie moet `
        + 'zetten, zonder het zelf te doen.');
    }
  });

  test('het contract zegt zelf dat er geen aanroep is gedaan', () => {
    assert.equal(CONTRACT.er_is_geen_aanroep_gedaan, true,
      'Doen: zet dit veld in de uitkomst, niet alleen in een commentaar. Wie het rapport leest, '
      + 'leest de code niet, en "voorbereid" en "geactiveerd" zijn in een stand-overzicht twee '
      + 'regels van elkaar.');
    assert.match(CONTRACT.stand, /VOORBEREID/,
      'De stand moet VOORBEREID zeggen en niet iets dat als actief te lezen is.');
  });

  test('er wordt geen sleutel gegenereerd of aangevraagd', () => {
    for (const v of ['randomBytes', 'generateKeyPair', 'createPrivateKey', 'createSign']) {
      assert.ok(!BRON.includes(v),
        `oauth-contract.mjs bevat ${v}. Een sleutel maken is geen voorbereiding maar een handeling. `
        + 'Doen: beschrijf welk soort sleutel nodig is en wie hem kan aanmaken.');
    }
  });
});

describe('de zes variabelen worden bij naam genoemd en komen uit een gemeten bron', () => {
  test('het contract noemt precies zes variabelen', () => {
    assert.equal(VARIABELEN.length, 6,
      'Drie voor Search Console en drie voor GA4; dat is wat scripts/activeer.mjs bij de '
      + 'koppelingen gsc en ga4 opsomt, beide met eis INT-05. Doen: houd het bij zes; een zevende '
      + 'naam die nergens anders staat, is een verzonnen variabele.');
  });

  test('elk van de zes staat LETTERLIJK in intelligence/.env.voorbeeld', () => {
    for (const v of VARIABELEN) {
      assert.ok(ENV_VOORBEELD.includes(`${v.naam}=`),
        `${v.naam} staat niet in intelligence/.env.voorbeeld. Doen: gebruik de naam die daar staat. `
        + 'Een afwijkende naam betekent dat niemand ooit de juiste variabele zet, en de koppeling '
        + "blijft op 'niet geconfigureerd' staan terwijl de sleutel er is.");
    }
  });

  test('elk van de zes wordt door de ACTIVERINGSPROCEDURE nagekeken', () => {
    /* ─────── DEZE TOETS LAS EEN BESTAND EN VRAAGT NU DE PROCEDURE ───────────
       Hij eiste dat elke naam LETTERLIJK in `scripts/activeer.mjs` stond. Op 4
       december 2026 is de dienstentabel daaruit naar
       `scripts/activeringsdiensten.mjs` verplaatst — `activeer.mjs` importeert
       hem nu — en de toets viel om op een verplaatsing die niets kapot maakte.

       Wat hij wil weten is of de procedure de variabele NAKIJKT, niet in welk
       bestand de naam staat. Dat is nu rechtstreeks gevraagd: de tabel die de
       procedure gebruikt, wordt geïmporteerd en afgezocht. Een naam die uit die
       tabel verdwijnt, maakt deze toets rood; een naam die naar een derde
       bestand verhuist, niet — en dat is het verschil tussen een koppeling
       meten en een vindplaats vastpinnen. */
    const namen = new Set();
    for (const d of Object.values(DIENSTEN)) {
      for (const v of (d.variabelen || [])) namen.add(typeof v === 'string' ? v : v.naam);
    }
    assert.ok(namen.size >= 6,
      `de dienstentabel noemt ${namen.size} variabelen; te weinig om iets te meten`);
    for (const v of VARIABELEN) {
      assert.ok(namen.has(v.naam),
        `${v.naam} wordt door de activeringsprocedure niet nagekeken. De tabel staat in `
        + 'scripts/activeringsdiensten.mjs en wordt door scripts/activeer.mjs gebruikt; een variabele '
        + 'die het contract noemt en de procedure niet, blijft bij activering onopgemerkt leeg.');
    }
  });

  test('activeer.mjs gebruikt die tabel werkelijk', () => {
    /* De schakel ertussen. Zonder deze regel zou de tabel kunnen kloppen
       terwijl de procedure hem niet meer importeert — dan meet de toets
       hierboven een lijst die niemand leest. */
    assert.match(ACTIVEER, /from '\.\/activeringsdiensten\.mjs'/,
      'scripts/activeer.mjs importeert de dienstentabel niet meer; dan keurt de procedure iets anders');
    assert.match(ACTIVEER, /\bDIENSTEN\b/,
      'scripts/activeer.mjs gebruikt DIENSTEN niet; de import alleen keurt niets');
  });

  test('de drie GSC-namen en de drie GA4-namen staan bij de juiste dienst', () => {
    const gsc = VARIABELEN.filter((v) => v.dienst === 'SEARCH_CONSOLE').map((v) => v.naam);
    const ga4 = VARIABELEN.filter((v) => v.dienst === 'GA4').map((v) => v.naam);
    assert.deepEqual(gsc, ['INTEL_GSC_CLIENT_EMAIL', 'INTEL_GSC_PRIVATE_KEY', 'INTEL_GSC_SITE_URL']);
    assert.deepEqual(ga4, ['INTEL_GA4_PROPERTY_ID', 'INTEL_GA4_CLIENT_EMAIL', 'INTEL_GA4_PRIVATE_KEY']);
  });

  test('elke variabele noemt waar hij GEMETEN is, met bestand en regel', () => {
    for (const v of VARIABELEN) {
      assert.ok(v.gemeten_in?.length >= 2,
        `${v.naam} noemt minder dan twee bronnen. Doen: noem beide: .env.voorbeeld en activeer.mjs. `
        + 'Eén bron is genoeg om een naam te kopiëren en te weinig om te zien dat de twee lagen het '
        + 'eens zijn.');
      for (const b of v.gemeten_in) {
        assert.match(b, /:\d+$/,
          `"${b}" bij ${v.naam} noemt geen regelnummer. Doen: zet het regelnummer erbij; een `
          + 'verwijzing zonder regel kost de lezer een zoektocht door een bestand van honderden '
          + 'regels.');
      }
    }
  });

  test('de twee private keys staan als GEHEIM gemarkeerd', () => {
    const geheim = VARIABELEN.filter((v) => v.geheim).map((v) => v.naam);
    assert.deepEqual(geheim, ['INTEL_GSC_PRIVATE_KEY', 'INTEL_GA4_PRIVATE_KEY'],
      'Doen: markeer precies de twee private keys als geheim. Een e-mailadres van een dienstaccount '
      + 'is geen geheim en een property-id ook niet; alles als geheim markeren maakt de markering '
      + 'nutteloos, en niets markeren maakt hem gevaarlijk.');
  });
});

describe('er wordt nooit een waarde afgedrukt', () => {
  test('standVanVariabelen() geeft namen en standen, geen waarden', () => {
    const stand = standVanVariabelen({
      INTEL_GSC_CLIENT_EMAIL: 'dienst@voorbeeld.invalid',
      INTEL_GSC_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----GEHEIM-----END PRIVATE KEY-----',
    });

    assert.equal(stand.gezet, 2);
    assert.equal(stand.ontbreekt, 4);
    assert.equal(stand.volledig, false);
    const alsTekst = JSON.stringify(stand);
    assert.ok(!alsTekst.includes('GEHEIM'),
      'De uitkomst bevat de WAARDE van een private key. Doen: geef alleen `gezet: true/false` '
      + 'terug. scripts/dev-server.mjs legt in zijn kop uit hoeveel logbestanden op deze machine al '
      + 'een geldig geheim droegen doordat een waarde op stdout kwam; dat is geen hypothetisch '
      + 'risico.');
    assert.ok(!alsTekst.includes('voorbeeld.invalid'),
      'Ook een niet-geheime waarde hoort er niet in. Doen: geef geen enkele waarde terug; dan is er '
      + 'geen regel die later per ongeluk de verkeerde doorlaat.');
    assert.equal(stand.waarden_afgedrukt, false);
  });

  test('een leegstring geldt als ONTBREEKT en niet als gezet', () => {
    const stand = standVanVariabelen({ INTEL_GSC_SITE_URL: '   ' });
    assert.equal(stand.gezet, 0,
      'Een variabele met alleen witruimte is niet gezet. Doen: trim voordat je gezet bepaalt. '
      + "intelligence/.env.voorbeeld zet alle zes op leeg, en 'leeg = NIET AANGESLOTEN' staat daar "
      + 'letterlijk bij.');
  });

  test('zonder omgeving staan alle zes op ONTBREEKT en is dat geen fout', () => {
    const stand = standVanVariabelen({});
    assert.equal(stand.ontbreekt, 6);
    assert.equal(stand.volledig, false,
      'Doen: meld dit als een stand en niet als een fout. Dat de zes niet gezet zijn, is de '
      + 'verwachte situatie: de koppeling is voorbereid en niet geactiveerd.');
  });
});

describe('de scopes zijn read-only en benoemen wat zij NIET zijn', () => {
  test('Search Console krijgt webmasters.readonly en uitdrukkelijk niet de schrijfscope', () => {
    assert.equal(SCOPES.SEARCH_CONSOLE.scope, 'https://www.googleapis.com/auth/webmasters.readonly');
    assert.equal(SCOPES.SEARCH_CONSOLE.niet, 'https://www.googleapis.com/auth/webmasters',
      'Doen: noem de scope die NIET gevraagd wordt. De schrijfscope staat sitemap-inzending en het '
      + 'verwijderen van property-eigenaren toe, en dit platform doet geen van beide.');
    assert.ok(SCOPES.SEARCH_CONSOLE.waarom_niet);
    assert.match(SCOPES.SEARCH_CONSOLE.herkomst, /R2-GSC-TOEGANG\.md/,
      'Doen: noem het document waar de scope uit komt, zodat hij na te lopen is.');
  });

  test('GA4 krijgt analytics.readonly', () => {
    assert.equal(SCOPES.GA4.scope, 'https://www.googleapis.com/auth/analytics.readonly');
    assert.ok(SCOPES.GA4.niet && SCOPES.GA4.waarom_niet);
  });

  test('geen enkele scope is een schrijfscope', () => {
    for (const [dienst, s] of Object.entries(SCOPES)) {
      assert.match(s.scope, /readonly$/,
        `De scope voor ${dienst} eindigt niet op readonly. Doen: vraag alleen leesrechten. §54 `
        + 'vraagt om LEZEN; een schrijfscope aanvragen zou bovendien de bestaande poort tegen '
        + 'sitemap-inzending en de Indexing API zinloos maken.');
    }
  });
});

describe('het soort sleutel: dienstaccount zonder domeindelegatie', () => {
  test('domeindelegatie staat uitdrukkelijk op false, met de reden', () => {
    assert.equal(SLEUTELSOORT.domeindelegatie, false,
      'Search Console-toegang wordt BINNEN Search Console per property verleend, niet via IAM en '
      + 'niet via een domeinbrede delegatie. Doen: houd dit false. Domeindelegatie zou het account '
      + 'toegang kunnen geven tot elke property van elke gebruiker in het domein, terwijl er '
      + 'leesinzage in één property nodig is.');
    assert.match(SLEUTELSOORT.waarom_geen_domeindelegatie, /binnen Search Console/i);
  });

  test('de machtiging in Search Console is Beperkt en niet Volledig', () => {
    assert.match(SLEUTELSOORT.machtiging_in_search_console, /Beperkt/,
      'Doen: Beperkt (Restricted). Volledig en Eigenaar kunnen gebruikers verwijderen en de '
      + 'property ontverifiëren, en dat is een bevoegdheid die een leesintegratie niet nodig heeft.');
  });

  test('beide paden staan erin, met hun variabelen en hun nadeel', () => {
    assert.equal(SLEUTELSOORT.twee_paden.length, 2,
      'Doen: houd beide paden. Alleen workload identity opschrijven zou verzwijgen dat Railway dat '
      + 'niet kan; alleen de private key opschrijven zou het veiligere pad onzichtbaar maken.');
    const wi = SLEUTELSOORT.twee_paden.find((p) => /WORKLOAD/i.test(p.naam));
    assert.deepEqual(wi.variabelen_nodig, [],
      'Bij workload identity zijn er GEEN variabelen nodig; dat is precies het voordeel. Doen: laat '
      + 'de lijst leeg.');
    const key = SLEUTELSOORT.twee_paden.find((p) => /PRIVATE KEY/i.test(p.naam));
    assert.equal(key.variabelen_nodig.length, 6,
      'Het sleutelpad vraagt alle zes variabelen. Doen: noem ze alle zes, zodat de operator weet wat '
      + 'hij moet zetten.');
    assert.ok(key.nadeel, 'het sleutelpad moet zijn nadeel noemen en niet als gelijkwaardig lezen');
  });
});

describe('het propertytype is een open directiebesluit', () => {
  test('de stand is OPEN en er wordt geen keuze gemaakt', () => {
    assert.match(PROPERTY_BESLUIT.status, /OPEN/,
      'Twee documenten in deze repository spreken elkaar tegen en geen van beide is uit de code te '
      + 'beslissen. Doen: laat het OPEN. Een keuze maken zou een besluit verzinnen, en een verkeerd '
      + 'propertytype geeft 403 of 404 op een property die wél bestaat — dat leest als "geen data" '
      + 'in plaats van als "verkeerde identiteit".');
    assert.equal(PROPERTY_BESLUIT.kandidaten.length, 2);
    for (const k of PROPERTY_BESLUIT.kandidaten) {
      assert.ok(k.bron, `kandidaat ${k.waarde} noemt geen bron`);
      assert.ok(k.let_op, `kandidaat ${k.waarde} noemt geen waarschuwing`);
    }
  });

  test('de domeinvorm wordt letterlijk als sc-domain: genoemd', () => {
    const dom = PROPERTY_BESLUIT.kandidaten.find((k) => k.soort === 'domeinproperty');
    assert.equal(dom.waarde, 'sc-domain:vibeenergy.nl',
      'Een domeinproperty bestaat in de Search Console-API NIET onder een https-URL. Doen: noem de '
      + 'vorm letterlijk, want dit is precies het soort detail waar een koppeling op 404 loopt.');
  });
});

describe('de stappen die de directie moet zetten', () => {
  test('elke stap noemt WIE hem kan zetten en WAT hij blokkeert', () => {
    assert.ok(STAPPEN.length >= 5, 'Doen: schrijf de hele volgorde op, niet alleen de eerste stap.');
    for (const s of STAPPEN) {
      assert.ok(s.wie,
        `stap ${s.nr} noemt niet wie hem kan zetten. Doen: zet het erbij. Dit is precies waar de `
        + 'bestaande documentatie op vastloopt: de GCP-stappen kan een operator met roles/owner '
        + 'zelf, en de Search Console-stap vraagt eigenaarsrechten op de property — twee '
        + 'verschillende bevoegdheden die vaak worden verward.');
      assert.ok(s.blokkeert,
        `stap ${s.nr} zegt niet wat hij blokkeert. Doen: zet het erbij, anders is de volgorde niet `
        + 'te prioriteren.');
    }
  });

  test('precies één stap is de autorisatiegrens: het dienstaccount in Search Console', () => {
    const grens = STAPPEN.filter((s) => s.is_de_autorisatiegrens);
    assert.equal(grens.length, 1,
      'Doen: markeer precies één stap als de autorisatiegrens. Zonder die markering leest de lijst '
      + 'als zeven gelijkwaardige handelingen, terwijl er één is die een andere persoon vraagt.');
    assert.match(grens[0].wat, /search console/i,
      'De grens ligt bij de toevoeging in SEARCH CONSOLE zelf: zonder die stap geeft de API 403 '
      + 'ongeacht de IAM-rollen.');
    assert.match(grens[0].wie, /eigenaarsrecht/i);
  });

  test('het propertybesluit staat vóór de technische stappen', () => {
    assert.equal(STAPPEN[0].nr, 1);
    assert.match(STAPPEN[0].wat, /propertytype/,
      'Doen: zet het propertybesluit als eerste. Zonder die keuze is INTEL_GSC_SITE_URL niet te '
      + 'vullen, en elke technische stap ervoor kan voor de verkeerde property worden gedaan.');
  });

  test('elke stap is omkeerbaar — er staat geen onomkeerbare handeling in de lijst', () => {
    for (const s of STAPPEN) {
      assert.equal(s.omkeerbaar, true,
        `stap ${s.nr} is niet als omkeerbaar gemarkeerd. Doen: als een stap werkelijk onomkeerbaar `
        + 'is, hoort daar een eigen waarschuwing bij; staat hij er per ongeluk, haal hem dan uit '
        + 'deze lijst. Een voorbereidingslijst met een onomkeerbare stap erin wordt afgewerkt alsof '
        + 'alles terug te draaien is.');
    }
  });
});

describe('er wordt geen API-endpoint verzonnen', () => {
  test('de genoemde methoden dragen hun herkomst en wat DIT script wel en niet deed', () => {
    /* DEZE EIS IS BIJGESTELD EN NIET VERZWAKT. Hij luidde: de herkomst moet
       zeggen "in deze sessie niet zelf tegen een API gemeten". Dat las als "er
       is nog niets", en dat is onwaar over de repository:
       intelligence/src/analytics/gsc.ts implementeert deze endpoints en legt in
       zijn eigen kop een meting van 1 november 2026 vast. Zie de toets op die
       verwijzing in int05-herstelronde.test.mjs.

       WAT ER ONVERANDERD MOET BLIJVEN is de uitspraak over DIT script: hier
       wordt geen aanroep gedaan. Dat is precies wat hieronder wordt afgedwongen
       — nu in de vorm die ook de bestaande laag noemt, zodat de lezer niet van
       een gat uitgaat dat er niet is. */
    assert.match(GENOEMDE_API_METHODEN.herkomst, /In DIT script is geen enkele API-aanroep gedaan/,
      'Doen: zeg uitdrukkelijk dat DIT script geen aanroep doet. Een methodenaam zonder die '
      + 'markering leest als een hier gemeten feit.');
    assert.match(GENOEMDE_API_METHODEN.herkomst, /gsc\.ts|IMPLEMENTEERT/,
      'Doen: noem de laag die deze endpoints AL implementeert. Zonder die verwijzing rapporteert '
      + 'deze oplevering zwakker dan wat er in de repository staat, en kunnen de twee lagen '
      + 'ongemerkt uiteenlopen.');
    assert.ok(GENOEMDE_API_METHODEN.search_console.length > 0);
  });

  test('de GA4-methodenlijst is LEEG, met de reden erbij', () => {
    assert.deepEqual(GENOEMDE_API_METHODEN.ga4, [],
      'In deze sessie is geen GA4-methodenaam in deze repository teruggevonden. Doen: laat de lijst '
      + 'leeg. Een verzonnen methodenaam is het ergste wat hier kan staan: iemand bouwt hem in, '
      + 'krijgt 404, en gaat dan zoeken in de autorisatie in plaats van in de naam.');
    assert.match(GENOEMDE_API_METHODEN.ga4_waarom_leeg, /verzonnen|verzint/,
      'De lege lijst moet zeggen WAAROM hij leeg is; anders leest hij als een vergeten veld.');
  });

  test('er staat geen enkele volledige endpoint-URL in het bestand', () => {
    /* De scopes ZIJN googleapis.com-URL's en die mogen; een endpointpad als
       /webmasters/v3/... mag niet, want dat is in deze sessie niet gemeten. */
    const zonderScopes = BRON.replace(/https:\/\/www\.googleapis\.com\/auth\/[\w.]+/g, '');
    assert.ok(!/https:\/\/[\w.-]*googleapis\.com\/[\w/]/.test(zonderScopes),
      'Er staat een googleapis.com-pad in het bestand dat geen scope is. Doen: haal het eruit. Een '
      + 'zelf bedacht pad geeft 404, en scripts/activeer.mjs legt in zijn kop uit dat precies dat '
      + 'al eens is gebeurd: "een bereikbaarheidsproef die een dienst als onbereikbaar meldt omdat '
      + 'het pad verzonnen is, is erger dan geen proef".');
  });
});
