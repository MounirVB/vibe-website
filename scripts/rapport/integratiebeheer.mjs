/* ============================================================================
   INTEGRATIEBEHEER — ÉÉN REGISTER VAN ALLE BRONNEN EN EXTERNE DIENSTEN
   ----------------------------------------------------------------------------
   DATA-03. Dit bestand bestaat voor één lezer: de beheerder die op het punt
   staat een bron uit te zetten, een sleutel te vervangen of een storing te
   beoordelen. Hij moet vóór die handeling zien WAT er omvalt.

   Dat is geen theoretische vraag. Gemeten in deze sessie, met `verzamelFeiten`
   en een haperende Locatieserver (HTTP 503):

     - mét `gemeente` in de aanvraag  → rapport GEREED, maar gebouwkenmerken
       LEEG en dak LEEG. De keten adres → verblijfsobject → pand → dak valt in
       zijn geheel weg, want elke stap leeft van de identificatie van de vorige.
     - zónder `gemeente` in de aanvraag → ONVOLDOENDE_DATA.

   Eén bron, twee totaal verschillende uitkomsten, afhankelijk van één veld in
   de aanvraag. Dat is precies het soort kennis dat niet in iemands hoofd mag
   zitten. `afhankelijkeModules()` en `gevolgVanUitschakelen()` geven het terug.

   WAT HIER NIET STAAT. Geen rechten. `RECHTEN` in `bronnen.mjs` is de enige
   plek waar die horen, en dit register VERWIJST ernaar in plaats van ze te
   herhalen — een tweede lijst rechten loopt binnen een maand uit de pas. Waar
   een bron niet in `RECHTEN` staat, is dat met opzet: zij heeft geen adapter,
   dus er is nog niets om een recht op te hangen.

   DE NEGEN STATUSSEN komen uit `INTEGRATIESTATUS` in `contracten.mjs`. Dit
   bestand voegt er geen tiende aan toe; het leidt er één van af uit de
   vastgelegde eigenschappen van de bron plus de gemeten looptijdstaat.
   ========================================================================== */
import { INTEGRATIESTATUS } from './contracten.mjs';
import { RECHTEN } from './bronnen.mjs';
import { MODULES } from './modules.mjs';

/** Waar de gegevens van deze bron staan tussen twee rapportages. */
export const OPSLAG = {
  LEVEND: 'LEVEND',                 // per rapportage opgehaald, geen eigen kopie
  IN_REPOSITORY: 'IN_REPOSITORY',   // een gecommit bewijsbestand
  GEEN: 'GEEN',                     // niet aangesloten, dus er is niets opgeslagen
  /* WERKKOPIE is er bij gekomen voor de capaciteitskaart, en de drie waarden
     erboven dekten haar geen van drieën. Zij is niet LEVEND (de rapportage
     haalt niets op), niet IN_REPOSITORY (`.sync/` staat in .gitignore) en
     zeker niet GEEN (er staat ruim 100 MB op schijf).

     Het onderscheid is niet cosmetisch: bij WERKKOPIE kan de data VEROUDEREN
     zonder dat de bron onbereikbaar is, en dat is de enige van de vier
     waarden waarbij "de bron doet het" en "het document is actueel" twee
     verschillende vragen zijn. Wie dat niet weet, zoekt een verouderde status
     bij de bron in plaats van bij de scheduler. */
  WERKKOPIE: 'WERKKOPIE',           // een niet-gecommitte kopie die een scheduler ververst
};

/** Wat er met het rapport gebeurt als deze bron wegvalt. Van zwaar naar licht. */
export const GEVOLG = {
  RAPPORT_VALT_OM: 'RAPPORT_VALT_OM',       // de engine geeft ONVOLDOENDE_DATA
  POORT_VALT_OM: 'POORT_VALT_OM',           // het document rendert, de licentiepoort wordt rood
  MODULE_LEEG: 'MODULE_LEEG',               // een module wordt een eerlijke lege staat
  DEGRADEERT: 'DEGRADEERT',                 // de module blijft GEREED en verliest inhoud
  GEEN: 'GEEN',                             // geen module gebruikt deze bron
};

/** Van zwaar naar licht. Hiermee sorteert `aandacht()` zijn lijst. */
export const GEVOLGZWAARTE = [
  GEVOLG.RAPPORT_VALT_OM, GEVOLG.POORT_VALT_OM, GEVOLG.MODULE_LEEG,
  GEVOLG.DEGRADEERT, GEVOLG.GEEN,
];

/** Waar de actualisatiefrequentie op rust. Een beleidskeuze is geen meting. */
export const GROND = {
  GEMETEN_IN_REGISTER: 'GEMETEN_IN_REGISTER',  // de bron zegt zelf hoe vaak hij verandert
  BELEID: 'BELEID',                            // wij kiezen de horizon, met een reden
  GEEN_KLOK: 'GEEN_KLOK',                      // nooit gesynchroniseerd, dus niets te verouderen
};

/* ============================================================================
   DRIE KLOKKEN, EN ZIJ MOETEN APART BLIJVEN — §20 ("actualiteitscontrole")
   ----------------------------------------------------------------------------
   `actualisatie` kende tot 4 december 2026 één veld: `dagen`, geteld vanaf de
   LAATSTE GESLAAGDE SYNCHRONISATIE. Dat dekt een levende bron en dekt een
   bron die uit een BESTAND levert niet — die wordt niet gesynchroniseerd, dus
   `laatste_ok` blijft null, dus `isVerouderd()` gaf altijd false. Twee bronnen
   in dit register leveren zo:

     rvo_subsidies  data/prijzen/prijsstaffels.json — 16 SPRILA-posten, alle
                    met `geldig_tot: 2026-12-18`, de bij de bron gemeten
                    sluitingsdatum.
     koop_sru       data/initiatieven/initiatieven.json — tien regels, alle
                    met `bron.opgehaald: 2026-11-30`.

   DE DRIE VELDEN, en het verschil tussen de eerste twee is het hele punt:

     dagen       een HORIZON vanaf een moment. Hoe lang een momentopname mag
                 worden hergebruikt.
     geldig_tot  een uitspraak over de INHOUD, gemeten bij de bron. Opnieuw
                 ophalen helpt hier niet: een pagina met verlopen bedragen
                 levert na een verse opvraging dezelfde verlopen bedragen.
     gemeten_op  het moment waarop het BESTAND is opgehaald, als er geen
                 synchronisatie is. Zodra er een geslaagde synchronisatie is,
                 geldt die en niet dit veld — anders zou een net bijgewerkte
                 bron alsnog op de oude meting verouderen.

   ELKE DATUM HIER STAAT OOK IN HET BESTAND WAAR HIJ OVER GAAT, en
   `test/actualiteit-bestandsbronnen.test.mjs` leest beide en legt ze naast
   elkaar. Een horizon op een datum die in het bestand niet voorkomt, meet een
   verzinsel.
   ========================================================================== */

/** Een mislukte synchronisatie is tijdelijk of permanent. Dat bepaalt de retry. */
export const FOUTSOORT = {
  TIJDELIJK: 'TIJDELIJK',    // timeout, 5xx, DNS — opnieuw proberen heeft zin
  PERMANENT: 'PERMANENT',    // 401, 403, een weigering, een gewijzigd contract
};

/** Waarvoor wij deze bron gebruiken. Bepaalt WELK recht blokkerend is. */
export const DOEL = {
  KLANTRAPPORT: 'KLANTRAPPORT',  // een veld van deze bron komt in het document
  RESOLVER: 'RESOLVER',          // alleen identiteit; geen veld haalt het document
  INTERN: 'INTERN',              // verwerking, nooit publicatie
};

/* De secretnamen hieronder zijn een KEUZE en geen meting: vandaag leest geen
   enkele adapter er een. Ze staan hier omdat de beheerder moet weten welke
   naam hij in de omgeving moet zetten, en omdat `statusVan()` op die naam
   WACHT_OP_SLEUTEL kan geven in plaats van op een gevoel. De vorm volgt
   `RAPPORT_UITGIFTE_SLEUTEL` uit `uitgifte.mjs`. Er staat nergens in deze
   repository een waarde bij, en die komt er ook niet. */

/* ============================================================================
   HET REGISTER
   ----------------------------------------------------------------------------
   Register A (`docs/implementatie-fase1/register-a-fase1.md`) levert de negen
   bronnen die vandaag worden aangeroepen; register B
   (`register-b-volledige-engine.md`) de bronnen die op toegang wachten. Elke
   `endpoint`, `licentie_onbevestigd` en `kosten` hieronder komt uit een van die
   twee of uit `bronnen.mjs`. Waar een register geen URL geeft, staat `null` en
   niet een gereconstrueerde URL — een verzonnen endpoint is erger dan geen,
   want iemand gaat hem aanroepen.

   `register_b` draagt het nummer uit register B. EP-Online draagt er TWEE
   (`B13` voor de sleutel, `C1` voor de toestemming), en daarmee is het totaal
   van 23 in register B een telling van 22 bronnen plus één dubbel geteld
   blokkade-record. Zie de test `register B telt EP-Online twee keer`.
   ========================================================================== */
export const BRONREGISTER = {
  /* ---------------------------------------------------------------- REGISTER A */
  pdok_locatieserver: {
    naam: 'PDOK Locatieserver',
    register: 'A', register_b: ['B2'], klasse: 'A',
    endpoint: 'https://api.pdok.nl/bzk/locatieserver/search/v3_1/free',
    adapter: 'adres',
    doel: DOEL.RESOLVER,
    opslag: OPSLAG.LEVEND,
    kosten: '€ 0',
    secretnaam: null,
    actualisatie: { dagen: 30, grond: GROND.BELEID },
    /* 30 dagen voor elke levende bron. Niet omdat de bron zo vaak verandert —
       dat is NIET GEMETEN — maar omdat hij gratis is (register A: € 0 per
       aanroep) en er dus geen reden is om een momentopname langer te
       hergebruiken dan een maand. */
    modules: { locatieprofiel: GEVOLG.DEGRADEERT, gebouwkenmerken: GEVOLG.MODULE_LEEG, dak: GEVOLG.MODULE_LEEG, vervolgstappen: GEVOLG.DEGRADEERT },
    gevolg: GEVOLG.RAPPORT_VALT_OM,
    /* GEMETEN in deze sessie met een stub die alleen de Locatieserver op 503
       zet: adres FOUT → verblijfsobject ONBEKEND ("geen verblijfsobject-id uit
       de adresstap") → pand ONBEKEND → dak ONBEKEND. Mét `gemeente` in de
       aanvraag blijft het rapport GEREED; zonder gemeente geeft `verzamelFeiten`
       de blokkade "er is geen gemeente vastgesteld en geen gemeente opgegeven"
       en is het rapport ONVOLDOENDE_DATA. */
    cascade: ['verblijfsobject', 'pand', 'dak', 'opbrengst'],
    fallback: {
      gebouwd: true,
      wat: '`gemeente`, `gemeentecode`, `vbo_id` of `pand_id` in de aanvraag; dan slaat de engine de geocoder over',
      gevolg: 'het rapport blijft GEREED, maar zonder vbo_id blijven gebouwkenmerken en dak leeg',
    },
    val: 'fuzzy: zegt nooit "niet gevonden". Afgedekt door adresmatch.mjs. Geeft GEEN pand-identificatie, op geen enkel endpoint.',
  },

  pdok_bag_wfs: {
    naam: 'PDOK BAG WFS (bag:verblijfsobject en bag:pand)',
    register: 'A', register_b: ['B1'], klasse: 'A',
    endpoint: 'https://service.pdok.nl/lv/bag/wfs/v2_0',
    /* `ADAPTERS` in bronnen.mjs noemt `pand` maar NIET `verblijfsobject`,
       terwijl `verzamelFeiten` die wel aanroept en register A hem "de brug"
       noemt: de enige gemeten route van een adres naar een pand-id. Dit
       register noemt beide, zodat een bronoverzicht dat hierop leunt de
       zwaarste adapter niet overslaat. */
    adapter: 'verblijfsobject, pand',
    doel: DOEL.KLANTRAPPORT,
    opslag: OPSLAG.LEVEND,
    kosten: '€ 0',
    secretnaam: null,
    actualisatie: { dagen: 30, grond: GROND.BELEID },
    modules: { locatieprofiel: GEVOLG.DEGRADEERT, gebouwkenmerken: GEVOLG.MODULE_LEEG, dak: GEVOLG.MODULE_LEEG },
    gevolg: GEVOLG.MODULE_LEEG,
    cascade: ['pand', 'dak'],
    fallback: {
      gebouwd: true,
      wat: 'de adresregel valt terug op wat de aanvrager zelf intypte ("Adres (zoals u het opgaf)")',
      gevolg: 'dat is een eigen gegeven van de aanvrager en geen herpublicatie, maar oppervlakte, ' +
        'gebruiksdoel, bouwjaar en het aantal verblijfsobjecten zijn er niet',
    },
    val: 'fes:Filter en nooit cql_filter — cql_filter wordt stil genegeerd en geeft de eerste rijen van de hele laag met HTTP 200. ' +
      'Zonder `aantal_verblijfsobjecten` weigert de dakmodule bij een appartement, want "niet weten" is daar een reden om te weigeren.',
  },

  drie_d_bag: {
    naam: '3DBAG',
    register: 'A', register_b: ['B3'], klasse: 'A',
    endpoint: 'https://api.3dbag.nl/collections/pand/items',
    adapter: 'dak',
    doel: DOEL.KLANTRAPPORT,
    opslag: OPSLAG.LEVEND,
    kosten: '€ 0',
    secretnaam: null,
    actualisatie: { dagen: 30, grond: GROND.BELEID },
    modules: { gebouwkenmerken: GEVOLG.DEGRADEERT, dak: GEVOLG.MODULE_LEEG },
    gevolg: GEVOLG.MODULE_LEEG,
    cascade: [],
    fallback: {
      gebouwd: false,
      wat: 'geen. Register B noemt AHN (B4) als mogelijke route naar een eigen hoogtemodel; die is niet gebouwd',
      gevolg: 'de dakmodule wordt LEEG met de reden erbij — geen dakoppervlak uit een vuistregel',
    },
    val: 'de sleutel moet NL.IMBAG.Pand.<id> zijn; de kale identificatie geeft 404 en dat las als een lege staat. ' +
      'b3_h_dak_50p is NAP-hoogte, niet hoogte boven de grond.',
  },

  pvgis: {
    naam: 'PVGIS (JRC, Europese Commissie)',
    register: 'A', register_b: ['B7'], klasse: 'A',
    endpoint: 'https://re.jrc.ec.europa.eu/api/v5_3/PVcalc',
    adapter: 'opbrengst',
    doel: DOEL.KLANTRAPPORT,
    opslag: OPSLAG.LEVEND,
    kosten: '€ 0',
    secretnaam: null,
    actualisatie: { dagen: 30, grond: GROND.BELEID },
    modules: { dak: GEVOLG.DEGRADEERT },
    gevolg: GEVOLG.DEGRADEERT,
    cascade: [],
    fallback: {
      gebouwd: true,
      wat: 'geen vervangende bron; de dakmodule drukt "Geen opbrengstindicatie" af met de reden',
      gevolg: 'oppervlakken blijven staan, het kWh-getal verdwijnt. Wij vullen dat niet met een vuistregel',
    },
    val: 'v5_2 rekent met SARAH2 en v5_3 met SARAH3 + ERA5. De open juridische vraag (eigen afgeleide of herpublicatie) ' +
      'staat nog; tot die beantwoord is geen kale PVGIS-opbrengst in een offerte.',
  },

  cbs: {
    /* data/bewijs/vestigingen.json en bedrijfstakken.json — door de engine ingelezen */
    levert_uit_bestand: true,
    naam: 'CBS OData',
    register: 'A', register_b: ['B5'], klasse: 'A',
    endpoint: 'https://datasets.cbs.nl/odata/v1/CBS/81575NED',
    adapter: null,   // de engine leest de gecommitte bewijsbestanden, niet de API
    doel: DOEL.KLANTRAPPORT,
    opslag: OPSLAG.IN_REPOSITORY,
    kosten: '€ 0',
    secretnaam: null,
    actualisatie: { dagen: 365, grond: GROND.GEMETEN_IN_REGISTER },
    /* De peilperiode in de bewijsbestanden is `2026JJ00` — een jaarrecord. Een
       jaarcijfer elke dag verversen levert elke dag hetzelfde getal en
       invalideert ondertussen elke gebiedsrapportage. */
    modules: { locatieprofiel: GEVOLG.DEGRADEERT },
    gevolg: GEVOLG.DEGRADEERT,
    cascade: [],
    fallback: {
      gebouwd: true,
      wat: 'de bedrijvigheidscijfers verdwijnen uit het locatieprofiel; de module blijft GEREED op gemeente en provincie',
      gevolg: 'alleen een gebiedsrapportage verliest inhoud — in een pandrapportage staat dit cijfer er toch niet',
    },
    val: 'odata4.cbs.nl resolveert niet. Een locatiequotiënt op een kleine teller zegt niets; alleen takken met lq_publiceerbaar worden getoond.',
  },

  bestuurlijke_gebieden: {
    /* data/geo/bestuurlijke-gebieden.json — levert de formele gemeentenaam onder CC BY 4.0 */
    levert_uit_bestand: true,
    naam: 'PDOK Bestuurlijke Gebieden',
    register: 'A', register_b: [], klasse: 'A',
    endpoint: 'https://api.pdok.nl/kadaster/bestuurlijkegebieden/ogc/v1/collections/gemeentegebied/items',
    adapter: null,   // `haal-bestuurlijke-gebieden.mjs` schrijft het bestand; de engine leest het
    doel: DOEL.KLANTRAPPORT,
    opslag: OPSLAG.IN_REPOSITORY,
    kosten: '€ 0',
    secretnaam: null,
    actualisatie: { dagen: 365, grond: GROND.GEMETEN_IN_REGISTER },
    /* Register A, A7: "het register verandert bij herindelingen, doorgaans per
       1 januari. Vóór elke release opnieuw ophalen." */
    modules: { locatieprofiel: GEVOLG.DEGRADEERT },
    /* DIT IS DE BRON DIE STIL OMVALT. GEMETEN in deze sessie: zonder
       `bestuurlijke-gebieden.json` valt `engine.mjs` terug op
       `data/geo/bron.json`, en `gebiedsbron()` maakt daarvan
       "BZK Bestuurlijke Grenzen (geleverd via PDOK Locatieserver v3_1)".
       `sleutelVoor()` van de licentiepoort leest die regel als
       `pdok_locatieserver` — en die staat op `klantrapport: false`. Het
       rapport rendert dus volledig en de licentiepoort geeft L2 BLOKKEREND.
       Een beheerder die dit bestand weghaalt om ruimte te maken, breekt geen
       module maar de uitgifte. */
    gevolg: GEVOLG.POORT_VALT_OM,
    cascade: [],
    fallback: {
      gebouwd: true,
      wat: '`data/geo/gemeenten.json` + `data/geo/bron.json`; `feiten.gemeenteNaamGelicentieerd` wordt false',
      gevolg: 'de naam staat er nog, maar onder een bron zonder licentie — de licentiepoort geeft L2 BLOKKEREND',
    },
    val: 'het script WEIGERT te draaien als de licentieverwijzing op de collectiewortel ontbreekt. ' +
      "Gemeten afwijkingen met het oude register: Hengelo tegen Hengelo (O), Den Haag tegen 's-Gravenhage.",
  },

  netbeheerder_register: {
    naam: 'Netbeheerderregister (eigen afgeleide)',
    register: 'A', register_b: [], klasse: 'A',
    endpoint: 'data/bewijs/netbeheerders.json',
    adapter: 'netbeheerder',
    doel: DOEL.KLANTRAPPORT,
    opslag: OPSLAG.IN_REPOSITORY,
    kosten: '€ 0',
    secretnaam: null,
    actualisatie: { dagen: 365, grond: GROND.BELEID },
    /* Netbeheergebieden verschuiven zelden, maar de gemeentegrenzen eronder
       veranderen bij herindelingen. Hoe vaak de afgeleide zelf verandert is
       NIET GEMETEN; 365 dagen is een keuze die bij de gemeentegrenzen past. */
    modules: { netbeheerder: GEVOLG.MODULE_LEEG },
    /* GEMETEN met `stelSamen`: netbeheerder LEEG → de minimumset is niet
       compleet → ONVOLDOENDE_DATA. Dit is de enige lokale bron die het hele
       rapport tegenhoudt. */
    gevolg: GEVOLG.RAPPORT_VALT_OM,
    cascade: [],
    fallback: { gebouwd: false, wat: 'geen', gevolg: 'het rapport wordt ONVOLDOENDE_DATA; de netbeheerdermodule zit in de minimumset' },
    val: 'drie zekerheidsklassen in de data: EENDUIDIG, OVERWEGEND, VERDEELD. Bij alles behalve EENDUIDIG noemt het rapport ' +
      'beide netbeheerders en maakt geen keuze.',
  },

  projecten_eigen: {
    naam: 'Eigen projectregister',
    register: 'A', register_b: [], klasse: 'A',
    endpoint: 'scripts/projecten.json + data/bewijs/projecten-geo.json',
    adapter: 'projecten',
    doel: DOEL.KLANTRAPPORT,
    opslag: OPSLAG.IN_REPOSITORY,
    kosten: '€ 0',
    secretnaam: null,
    actualisatie: { dagen: 30, grond: GROND.BELEID },
    /* Onze eigen gegevens: zij veranderen wanneer wij een project opleveren,
       en niemand buiten dit huis bepaalt dat ritme. */
    modules: { praktijkcases: GEVOLG.MODULE_LEEG },
    gevolg: GEVOLG.MODULE_LEEG,
    cascade: [],
    fallback: {
      gebouwd: true,
      wat: 'gemeente → provincie → een eerlijke lege staat, in de adapter zelf',
      gevolg: 'nooit een project uit een andere regio als lokale ervaring; de module wordt dan LEEG',
    },
    val: 'poort 15 van de SEO-keten kruist beide bestanden in beide richtingen.',
  },

  /* --------------------------------------------- WACHT OP TOEGANG (register B) */
  ep_online: {
    naam: 'EP-Online (RVO) — energielabels',
    register: 'B', register_b: ['B13', 'C1'], klasse: 'B+C',
    /* DE HOST IS GECORRIGEERD OP 6 DECEMBER 2026. Hier stond
       `https://apikey.ep-online.nl/` als endpoint; dat is de AANVRAAGPAGINA voor
       een sleutel en niet de API. De API staat op `public.ep-online.nl` en is
       in deze sessie gemeten:

         GET /swagger/v5/swagger.json        HTTP 200, 27.451 B, OpenAPI 3.0.4,
                                             "EP-Online Public REST API" v5
         GET /api/v5/Ping                    HTTP 200, text/plain, "Pong" (4 B)
         GET /api/v5/PandEnergielabel/
             AdresseerbaarObject/<16 cijfers> HTTP 401, problem+json,
                                             "Valid API key required to access
                                             this resource."

       Dat de Ping ZONDER sleutel 200 geeft, is het verschil dat een preflight
       nodig heeft: "de dienst is down" en "wij hebben geen sleutel" vragen twee
       verschillende handelingen. De aanvraagpagina blijft als `activeren_op`
       staan — daar moet een mens heen. */
    endpoint: 'https://public.ep-online.nl/api/v5/PandEnergielabel/AdresseerbaarObject/{adresseerbaarObjectId}',
    activeren_op: 'https://apikey.ep-online.nl/',
    /* DE LOKALE ADAPTER BESTAAT SINDS DEZE RONDE (G-13e0d5a5). Hier stond
       `adapter: null`, en dat was de hele grond van dat gat: van de tien punten
       van §52 bestonden alleen de licentiepoort en het voorbehoudblok.
       `scripts/rapport/adapters/ep-online.mjs` draagt nu alle tien, met
       `DEKKING_52` als meetpunt erbij. Wat extern blijft, is uitsluitend de
       sleutel en de RVO-toestemming; de adapter doet zonder sleutel geen enkel
       verzoek — de licentiepoort staat vóór de opvraging en niet erna. */
    adapter: 'energielabel',
    adapterbestand: 'scripts/rapport/adapters/ep-online.mjs',
    doel: DOEL.KLANTRAPPORT,
    opslag: OPSLAG.GEEN,
    kosten: '€ 0 voor de sleutel; de toestemming kost een brief',
    secretnaam: 'RAPPORT_EP_ONLINE_SLEUTEL',
    actualisatie: { dagen: null, grond: GROND.GEEN_KLOK },
    modules: {},
    gevolg: GEVOLG.GEEN,
    cascade: [],
    /* TWEE BLOKKADES, en de sleutel is de lichtste. `RECHTEN.ep_online` staat
       op `klantrapport: false` met license_title "Geen open licentie": een
       sleutel ontsluit het label INTERN, en voor een klantrapport is losse
       toestemming van RVO nodig. Daarom geeft `statusVan()` hier
       WACHT_OP_LICENTIE ook als de sleutel in de omgeving staat. */
    bij_activering: 'gebouwkenmerken krijgt het energielabel in plaats van het voorbehoud dat het ontbreekt',
    fallback: {
      gebouwd: true,
      wat: 'gebouwkenmerken draagt een voorbehoudblok met een verwijzing naar ep-online.nl',
      gevolg: 'een ontbrekend label is geen slecht label, en het rapport zegt dat hardop',
    },
    val: 'zonder sleutel 401, en de Ping geeft zonder sleutel 200 — de dienst doet het dus. '
      + 'Het swaggerdocument draagt GEEN `servers`-blok, dus de basis-URL volgt uit de plaats van '
      + 'het document en staat als configuratie in de adapter. `Energieklasse` is in het schema '
      + 'VRIJE TEKST (nullable string), geen enum: een waarde die geen labelklasse is, kan er in '
      + 'staan en wordt door `labelUitRij()` geweigerd. En `Op_basis_van_referentiegebouw` is de '
      + 'val die §52 bedoelt met "geen onbevestigde energielabels": zo\'n registratie is een label '
      + 'volgens de regels en geen opname van dít gebouw.',
  },

  capaciteitskaart: {
    naam: 'Capaciteitskaart Netbeheer Nederland',
    register: 'B', register_b: ['C2'], klasse: 'C',
    endpoint: 'https://capaciteitskaart.netbeheernederland.nl/',
    adapter: 'capaciteitskaart',
    /* DE BRON IS VRIJGEGEVEN EN LEVERT. Hier stond tot 30 november 2026: "de
       adapter BESTAAT en geeft met opzet GEWEIGERD … gaat later aan door één
       veld in RECHTEN te wijzigen". Dat is gebeurd. De directie heeft de kaart
       vrijgegeven, `RECHTEN.capaciteitskaart.klantrapport` staat op true, en
       de netbeheerdermodule draagt de gemeten status.

       DE AANVOER LOOPT NIET MEER PER RAPPORTAGE. De zes bronbestanden zijn
       samen ruim 100 MB en één ervan is 47 MB; ze worden door de scheduler
       opgehaald in een voorraad (`.sync/capaciteit/voorraad.json`) en de
       rapportage leest die. Daarom staat `opslag` hieronder niet meer op GEEN:
       er staat wel iets op schijf, en wie dat niet weet, zoekt de oorzaak van
       een verouderde status op de verkeerde plek. */
    doel: DOEL.KLANTRAPPORT,
    opslag: OPSLAG.WERKKOPIE,
    kosten: '€ 0; de brondata-export is openbaar. Een brief naar het centrale dataloket is nog nodig '
      + 'voor OPENBAAR gebruik — zie `val` en PER_GEBRUIKSVORM in scripts/rapport/capaciteit/bron.mjs.',
    secretnaam: null,
    /* WEL EEN KLOK, en zij hangt aan de bron en niet aan ons: de
       brondata-export draagt per bestand een vernieuwingsdatum. De scheduler
       ververst dagelijks; de voorraad draagt `gemeten_op` en de modules
       drukken die datum af. */
    actualisatie: { dagen: 1, grond: GROND.GEMETEN_IN_REGISTER },
    modules: { netbeheerder: GEVOLG.DEGRADEERT },
    gevolg: GEVOLG.GEEN,
    cascade: [],
    bij_activering: 'niets meer — de module draagt de congestiestatus sinds 30 november 2026. '
      + 'Wat nog ACHTER een besluit staat, is openbaar gebruik op een SEO-pagina.',
    fallback: {
      gebouwd: true,
      wat: 'zonder voorraad valt de module terug op ONBEKEND met de opdracht om '
        + '`node scripts/sync/cli.mjs capaciteit-vernieuwen` te draaien',
      gevolg: 'geen congestiestatus in het document, en expliciet GEEN uitspraak dat er geen '
        + 'congestie is. Met voorraad staat de status er met cijfers in.',
    },
    val: 'het Esri-distributieverbod is KANAALGEBONDEN — nooit van de Esri-FeatureServer halen; '
      + 'de brondata-export wél. En de vrijgave geldt voor het KLANTRAPPORT: '
      + 'PER_GEBRUIKSVORM.SEO_PAGINA staat op GEWEIGERD, want de bron draagt geen licentieverklaring '
      + 'en robots.txt zet Content-Signal use=reference.',
  },

  ibis: {
    /* data/bedrijventerreinen/ibis-kenmerken.json — door `module-terrein.mjs`
       ingelezen via de feitenstap `vulTerrein()` in engine.mjs. */
    levert_uit_bestand: true,
    naam: 'IBIS Bedrijventerreinen',
    register: 'B', register_b: ['B11'], klasse: 'A',
    endpoint: null,   // register B noemt ArcGIS REST en WFS, zonder volledige URL
    adapter: null,    // het haalscript schrijft het bestand; de engine leest het
    doel: DOEL.KLANTRAPPORT,
    opslag: OPSLAG.IN_REPOSITORY,
    kosten: '€ 0',
    secretnaam: null,
    /* PEILJAAR EN GEEN KLOK IS HIER NIET HETZELFDE. Elke IBIS-rij draagt zijn
       eigen `jaar`, en de module drukt dat peiljaar af bij elk getal dat eruit
       komt. De bron wordt één keer per peiljaar vernieuwd — vaker ophalen
       levert hetzelfde bestand en zou wél elke terreinrapportage
       invalideren. */
    actualisatie: { dagen: 365, grond: GROND.GEMETEN_IN_REGISTER },
    /* DE BRON ZIT NU IN ÉÉN MODULE, en tot 8 december 2026 in geen enkele.
       Hier stond: "IBIS MAG WEL — CC-0 volgens het registerrecord van het
       Interprovinciaal Overleg — en zit in geen enkele module. Dat is
       openstaand werk en geen weigering." Dat werk is gedaan: §3 van de
       dertiende opdracht vroeg het rapportagetype `bedrijventerrein` werkelijk
       onderscheidend te maken, en `terrein` is de module die dat doet.

       EN DIT VELD IS DE GROND VAN ÉÉN VLAG. De blokkadepost van
       `bedrijventerreinrapportage` in data/seo/vlaggen.json meet LETTERLIJK
       `BRONREGISTER.ibis.adapter === null` met een lege modulelijst ernaast.
       Dat `adapter` blijft null — er is geen adapterfunctie, de engine leest
       het bestand — en dus moet die post op zijn eigen meting worden
       herwogen in plaats van op dit commentaar. Zie
       `scripts/release/productieconfiguratie.mjs --blokkades`. */
    modules: { terrein: GEVOLG.MODULE_LEEG },
    gevolg: GEVOLG.MODULE_LEEG,
    cascade: [],
    fallback: {
      gebouwd: true,
      wat: 'zonder dit bestand is er geen terrein om te kiezen en wordt de terreinmodule LEEG '
        + 'met de reden erbij; `minimumset: false`, dus het rapport blijft staan',
      gevolg: 'een bedrijventerreinrapportage valt terug op precies de gebiedsrapportage die zij '
        + 'tot 8 december 2026 al was — dat is de staat die de vlag uit hield',
    },
    val: 'de bulkbestanden lopen achter op de dienst; het peiljaar hoort bij elk getal. IBIS mist '
      + 'banencijfers. En `ha_netto: 0` betekent in dit register ONBEKEND en niet nul — '
      + 'val V6 in module-terrein.mjs.',
  },

  ahn: {
    naam: 'AHN (Actueel Hoogtebestand Nederland)',
    register: 'B', register_b: ['B4'], klasse: 'A',
    endpoint: null,   // WMS 1.3.0 + WCS 2.0.1; register B noemt geen volledige URL
    adapter: null,
    doel: DOEL.KLANTRAPPORT,
    opslag: OPSLAG.GEEN,
    kosten: '€ 0',
    secretnaam: null,
    actualisatie: { dagen: null, grond: GROND.GEEN_KLOK },
    modules: {},
    gevolg: GEVOLG.GEEN,
    cascade: [],
    bij_activering: 'schaduwberekening, en een eigen hoogtemodel als alternatief voor de 3DBAG',
    fallback: null,
    val: 'GetCoverage gaf 200, image/tiff, 20×20 px float32. De numerieke juistheid tegen een onafhankelijke referentie is NIET GEMETEN.',
  },

  cbs_gebiedsindelingen: {
    naam: 'CBS Gebiedsindelingen (PDOK OGC)',
    register: 'B', register_b: ['B6'], klasse: 'A',
    endpoint: null,
    adapter: null,
    doel: DOEL.KLANTRAPPORT,
    opslag: OPSLAG.GEEN,
    kosten: '€ 0',
    secretnaam: null,
    actualisatie: { dagen: null, grond: GROND.GEEN_KLOK },
    modules: {},
    gevolg: GEVOLG.GEEN,
    cascade: [],
    bij_activering: 'geometrie onder elk gebiedsproduct, waaronder de RES-regio’s',
    fallback: null,
    val: '63 collections. De RES-documenten zelf hebben geen licentie; deze dienst maakt de RES-as publiceerbaar zonder die documenten aan te raken.',
  },

  /* ==========================================================================
     KOOP LEVERT WEL, EN DIT REGISTER ZEI VAN NIET
     --------------------------------------------------------------------------
     Hier stond `adapter: null`, `modules: {}`, `opslag: GEEN` en
     `gevolg: GEEN` — vier keer "er hangt niets aan deze bron". Gemeten klopt
     geen van de vier:

       scripts/rapport/adapters/koop-sru.mjs    bestaat, en `initiatieven.mjs`
                                                importeert er `zoekBesluiten()` uit
       data/initiatieven/initiatieven.json      tien regels, elk met
                                                `bron.naam` "KOOP SRU", een
                                                `bron.url` op
                                                zoek.officielebekendmakingen.nl
                                                en `bron.opgehaald: 2026-11-30`
       module `initiatieven`                    leest dat register en wordt
                                                zonder register LEEG

     `modules: {}` is in dit bestand het gevaarlijkste antwoord dat er is: het
     staat in het scherm van iemand die op het punt staat een bron uit te
     zetten, en het leest daar als "uitschakelen is administratie".

     EN HET REGISTER IS EEN MOMENTOPNAME. De statussen in dat bestand zijn uit
     de TEKST van een bekendmaking afgeleid (`initiatieven.mjs`, STATUSWOORDEN).
     Een ingetrokken of geweigerde vergunning krijgt dan BEEINDIGD — maar
     alleen bij een nieuwe meting. Zonder horizon blijft hij onbeperkt als
     IN_VOORBEREIDING in een rapportage staan.

     DE HORIZON IS BELEID EN GEEN METING. De bron zegt niet hoe vaak een
     bekendmaking wordt ingetrokken; wat wij weten is dat het op elk moment kan.
     Dertig dagen is dezelfde keuze als bij elke gratis bron hierboven — zie
     de toelichting bij `pdok_locatieserver` — en `grond` zegt dat ook.

     EN DE BRONGRAAF ZIET DEZE LIJN NIET, EN DAT IS GEMETEN — 4 december 2026.
     `modules: { initiatieven }` maakt deze bron in `scripts/sync/graaf.mjs`
     "ongebruikt MET VOORBEHOUD" in plaats van "ongebruikt HARD", met bevinding
     G2 op ernst AANDACHT en de tekst «"Verversen is zinloos" geldt hier dus
     NIET». Dat is precies de categorie die die graaf voor dit geval heeft
     gebouwd — `wetten_overheid` staat er sinds 30 november in, om dezelfde
     reden. TWEE oorzaken, beide buiten dit bestand:

       bronnen.mjs                  draagt geen post `RECHTEN.koop_sru`; de
                                    adapter houdt zijn recht in zijn eigen
                                    constante `RECHTEN_KOOP_SRU`
                                    (adapters/koop-sru.mjs:55, met de opdracht
                                    erbij om hem te laten verhuizen). De graaf
                                    vindt een adapter via RECHTEN en dus niet.
       sync/datasetherkomst.mjs     `bronnamenVan()` loopt het hoogste niveau
                                    en één niveau dieper af en SLAAT LIJSTEN
                                    OVER. De bronnamen van dit register staan
                                    per regel, in de lijst `initiatieven`, dus
                                    worden ze niet gezien.

     GEMETEN TELLING: ongebruikt 13 (ongewijzigd), hard 12 → 11, met
     voorbehoud ['wetten_overheid'] → ['koop_sru', 'wetten_overheid'].
     `scripts/sync/test/graaf.test.mjs:214-227` pint die drie getallen en gaat
     hierop rood; die toets is met opzet een struikeldraad ("Komt er een derde
     bij, of valt deze weg, dan is dat een verschuiving die iemand hoort te
     zien"). De handlijst wordt hier NIET teruggedraaid om dat getal groen te
     houden: de koppeling is gemeten waar — `initiatieven.mjs:72` leest
     `data/initiatieven/initiatieven.json`, en alle tien regels daarin dragen
     `bron.naam` "KOOP SRU …" met `bron.opgehaald: 2026-11-30`. */
  koop_sru: {
    naam: 'KOOP — officiële bekendmakingen (SRU)',
    register: 'B', register_b: ['B8'], klasse: 'A',
    endpoint: 'https://repository.overheid.nl/sru',
    adapter: null,
    /* data/initiatieven/initiatieven.json — het register dat `initiatieven.mjs`
       leest; de bekendmakingen zelf komen van KOOP SRU. */
    levert_uit_bestand: true,
    doel: DOEL.KLANTRAPPORT,
    opslag: OPSLAG.IN_REPOSITORY,
    kosten: '€ 0',
    secretnaam: null,
    actualisatie: { dagen: 30, gemeten_op: '2026-11-30', grond: GROND.BELEID },
    modules: { initiatieven: GEVOLG.MODULE_LEEG },
    gevolg: GEVOLG.MODULE_LEEG,
    cascade: [],
    bij_activering: 'de Authority Engine, lokale initiatieven en gemeentelijk beleid per gemeente',
    fallback: null,
    val: 'repository.officiele-bekendmakingen.nl resolveert niet. Of w.gebiedsmarkering werkelijk een geometrie bevat is NIET GEMETEN.',
  },

  /* DE SPRILA-BEDRAGEN KOMEN HIERVANDAAN. Zij staan in
     `data/prijzen/prijsstaffels.json`, met de meting in
     docs/implementatie-fase1/sprila-herverificatie.md. Geen adapter en geen
     scraper: een subsidieregeling verandert bij besluit en niet bij de
     minuut, en een scraper op een voorlichtingspagina zou elke
     tekstwijziging als gegevenswijziging lezen. Opnieuw meten is mensenwerk
     en gebeurt uiterlijk bij de gemeten sluitingsdatum. */
  rvo_subsidies: {
    /* data/prijzen/prijsstaffels.json — de SPRILA-bedragen, met de meting in docs/implementatie-fase1/sprila-herverificatie.md */
    levert_uit_bestand: true,
    naam: 'RVO — subsidiepagina’s',
    register: 'B', register_b: ['B9'], klasse: 'A',
    endpoint: null,   // register B noteert paden, geen volledige URL met host
    adapter: null,
    doel: DOEL.KLANTRAPPORT,
    opslag: OPSLAG.GEEN,
    kosten: '€ 0',
    secretnaam: null,
    /* DE SLUITINGSDATUM IS GEMETEN EN GEEN BELEID. Alle 16 SPRILA-posten in
       `data/prijzen/prijsstaffels.json` dragen `geldig_tot: 2026-12-18`, met
       `goedgekeurd_door` "RVO — openbaar gepubliceerd bedrag, gemeten bij de
       bron op 2026-11-29". Hier stond GEEN_KLOK, en dat betekent volgens de
       lijst hierboven "nooit gesynchroniseerd, dus niets te verouderen" — een
       bron met een gemeten einddatum verouderd juist wél, en opnieuw ophalen
       helpt daar niet tegen.

       ALLE DRIE DE GETALLEN KOMEN UIT HET BESTAND. `geldig_van` is 2026-11-29,
       `geldig_tot` 2026-12-18, en dat is precies 19 dagen — dus de horizon en
       de einddatum vallen hier op dezelfde grens samen. Dat is geen dubbeling:
       `dagen` zegt hoe lang de momentopname mag worden hergebruikt na een
       verse opvraging, `geldig_tot` zegt tot wanneer de bedragen zelf gelden.
       Bij de volgende SPRILA-ronde kunnen die twee uiteenlopen. */
    actualisatie: {
      dagen: 19, gemeten_op: '2026-11-29', geldig_tot: '2026-12-18',
      grond: GROND.GEMETEN_IN_REGISTER,
    },
    modules: { subsidies: GEVOLG.MODULE_LEEG },
    gevolg: GEVOLG.GEEN,
    cascade: [],
    bij_activering: 'een subsidiemodule; de inhoud vraagt menselijke verificatie, want statussen veranderen per week',
    fallback: null,
    val: 'het pad /subsidies-financiering/sprila geeft 404; het werkende pad is /laadinfrastructuur/sprila-aanschaf.',
  },

  enexis_opendata: {
    naam: 'Enexis open data',
    register: 'B', register_b: ['B10'], klasse: 'A',
    endpoint: 'https://opendata.enexis.nl/geoserver/wfs',
    adapter: null,
    doel: DOEL.KLANTRAPPORT,
    opslag: OPSLAG.GEEN,
    kosten: '€ 0',
    secretnaam: null,
    actualisatie: { dagen: null, grond: GROND.GEEN_KLOK },
    modules: {},
    gevolg: GEVOLG.GEEN,
    cascade: [],
    bij_activering: 'netgegevens in het Enexis-gebied; voor Liander, Stedin en de kleinere beheerders is dit NIET GEMETEN',
    fallback: null,
    val: 'gemeten 200, capabilities leesbaar. Het "Enexis-gat" uit fase 1 bestaat niet.',
  },

  tenderned: {
    naam: 'TenderNed (papi v2)',
    register: 'B', register_b: ['B12'], klasse: 'A',
    endpoint: null,
    adapter: null,
    doel: DOEL.INTERN,
    opslag: OPSLAG.GEEN,
    kosten: '€ 0',
    secretnaam: null,
    actualisatie: { dagen: null, grond: GROND.GEEN_KLOK },
    modules: {},
    gevolg: GEVOLG.GEEN,
    cascade: [],
    bij_activering: 'aanbestedingssignalen; een pagina per gemeente is hiermee tekstmatching en geen geosleutel',
    fallback: null,
    val: '/publicaties geeft 301 naar /v2/publicaties. Het record heeft GEEN gemeente, postcode of coördinaat, alleen opdrachtgeverNaam.',
  },

  gsc: {
    naam: 'Google Search Console API',
    register: 'B', register_b: ['B14'], klasse: 'B',
    endpoint: null,
    adapter: null,
    doel: DOEL.INTERN,
    opslag: OPSLAG.GEEN,
    kosten: '€ 0; een toegangsverlening van circa 5 minuten',
    secretnaam: 'RAPPORT_GSC_SLEUTEL',
    actualisatie: { dagen: null, grond: GROND.GEEN_KLOK },
    modules: {},
    gevolg: GEVOLG.GEEN,
    cascade: [],
    bij_activering: 'indexeringsredenen en ingediende sitemaps; zonder dit blijft de SEO-kant blind voor waaróm een pagina niet indexeert',
    fallback: null,
    val: 'een grant op een bestaande property, geen licentievraag.',
  },

  verrijkte_bag_utiliteit: {
    naam: 'Verrijkte BAG utiliteit (TNO/RVO)',
    register: 'B', register_b: ['C3'], klasse: 'C',
    endpoint: null,
    adapter: null,
    doel: DOEL.KLANTRAPPORT,
    opslag: OPSLAG.GEEN,
    kosten: 'onbekend; er is een besluit nodig of wij het aanvragen',
    secretnaam: null,
    actualisatie: { dagen: null, grond: GROND.GEEN_KLOK },
    modules: {},
    gevolg: GEVOLG.GEEN,
    cascade: [],
    licentie_onbevestigd: 'license_id = owms/terms/licentieonbekend, authority TNO. Niet publiceren, niet in een rapport, en ' +
      'liever ook niet intern joinen: een licentieloze databank kan databankenrecht dragen.',
    bij_activering: 'de rijkste utiliteitsbron van het register — ná een besluit van de directie, niet ervoor',
    fallback: null,
    val: '562 MB. Het besluit of wij hem aanvragen staat open.',
  },

  kvk: {
    naam: 'KvK Handelsregister',
    register: 'B', register_b: ['D1'], klasse: 'D',
    endpoint: 'https://api.kvk.nl',
    adapter: null,
    doel: DOEL.INTERN,
    opslag: OPSLAG.GEEN,
    kosten: '€ 6,40 per maand + € 0,02 per bevraging',
    secretnaam: 'RAPPORT_KVK_SLEUTEL',
    actualisatie: { dagen: null, grond: GROND.GEEN_KLOK },
    modules: {},
    gevolg: GEVOLG.GEEN,
    cascade: [],
    bij_activering: 'de leadketen, binnen art. 5.3 (non-mailing) en 5.6 (databankenrecht). Fase 2 adviseert KvK uit de website-architectuur te schrappen',
    fallback: null,
    val: 'api.kvk.nl gaf HTTP 000 — geen verbinding, dus NIET GETOETST en niet "niet beschikbaar". De open variant gaf 429 vanaf deze machine. ' +
      'Het databankenrecht van het Handelsregister is OPGESCHORT, niet ingetrokken; bouw geen architectuur die op die opschorting leunt.',
  },

  dso_ozon: {
    naam: 'DSO / Ozon (omgevingsplannen)',
    register: 'B', register_b: ['D2'], klasse: 'D',
    endpoint: null,
    adapter: null,
    doel: DOEL.INTERN,
    opslag: OPSLAG.GEEN,
    kosten: 'NIET GEMETEN — op de gelezen pagina’s stond geen bedrag',
    secretnaam: 'RAPPORT_DSO_SLEUTEL',
    actualisatie: { dagen: null, grond: GROND.GEEN_KLOK },
    modules: {},
    gevolg: GEVOLG.GEEN,
    cascade: [],
    bij_activering: 'planologische ruimte per locatie. Voor fase 1 niet nodig',
    fallback: null,
    val: '401 zonder sleutel.',
  },

  ndw: {
    naam: 'NDW (laadinfrastructuur)',
    register: 'B', register_b: ['E1'], klasse: 'E',
    endpoint: null,
    adapter: null,
    doel: DOEL.KLANTRAPPORT,
    opslag: OPSLAG.GEEN,
    kosten: '€ 0',
    secretnaam: null,
    actualisatie: { dagen: null, grond: GROND.GEEN_KLOK },
    modules: {},
    gevolg: GEVOLG.GEEN,
    cascade: [],
    licentie_onbevestigd: 'CC0, maar van de verkeerde partij: "NDW is … niet noodzakelijkerwijs eigenaar van de onderliggende brondata". ' +
      'Besluit nodig over welke velden publiek mogen.',
    bij_activering: 'aantallen, vermogensklassen en dekkingsgraden wel; met naam genoemde exploitanten en live beschikbaarheid niet',
    fallback: null,
    val: 'een CC0-verklaring van een doorgeefluik is geen licentie van de rechthebbende.',
  },

  esri_featureservers: {
    naam: 'Esri-gehoste FeatureServers (diverse provincies)',
    register: 'B', register_b: ['E2'], klasse: 'E',
    endpoint: null,
    adapter: null,
    doel: DOEL.KLANTRAPPORT,
    opslag: OPSLAG.GEEN,
    kosten: '€ 0',
    secretnaam: null,
    actualisatie: { dagen: null, grond: GROND.GEEN_KLOK },
    modules: {},
    gevolg: GEVOLG.GEEN,
    cascade: [],
    licentie_onbevestigd: 'technisch open, distributieverbod PER KANAAL. Nooit rechtstreeks van de FeatureServer halen; zoek het bronkanaal.',
    bij_activering: 'niets — de route zelf is verboden, ook wanneer het dataproblem erachter vrij is',
    fallback: null,
    val: 'dat een endpoint antwoordt, is geen gebruiksrecht. Dit is de bron waar die regel vandaan komt.',
  },

  tennet: {
    naam: 'TenneT',
    register: 'B', register_b: ['F1'], klasse: 'F',
    endpoint: null,
    adapter: null,
    doel: DOEL.KLANTRAPPORT,
    opslag: OPSLAG.GEEN,
    kosten: 'niet van toepassing',
    secretnaam: null,
    actualisatie: { dagen: null, grond: GROND.GEEN_KLOK },
    modules: {},
    gevolg: GEVOLG.GEEN,
    cascade: [],
    /* "Alle rechten zijn voorbehouden." Een HARDE grens, en dus niet een
       status die uit looptijdstaat volgt. `statusVan()` geeft hier altijd
       UITGESCHAKELD, en `meldGeslaagd()` WEIGERT: een geslaagde
       synchronisatie met TenneT vastleggen betekent dat wij data hebben
       opgehaald die wij niet mogen hebben. Dan is het logboek het bewijs. */
    vaste_status: INTEGRATIESTATUS.UITGESCHAKELD,
    vaste_reden: 'TenneT: "Alle rechten zijn voorbehouden". Harde grens — uit elke publicatielaag, elk rapport ' +
      'en elke interne join die naar buiten kan lekken.',
    fallback: null,
    val: 'hier is geen sleutel, geen brief en geen toestemmingsroute. Hij blijft dicht.',
  },

  wetten_overheid: {
    naam: 'wetten.overheid.nl',
    register: 'B', register_b: ['F2'], klasse: 'F',
    endpoint: 'https://wetten.overheid.nl/',
    adapter: null,
    doel: DOEL.KLANTRAPPORT,
    opslag: OPSLAG.GEEN,
    kosten: '€ 0',
    secretnaam: null,
    actualisatie: { dagen: null, grond: GROND.GEEN_KLOK },
    /* De wetgevingsmodule LEEST de tekst niet live; zij leunt op
       data/wetgeving/verplichtingen.json, dat met de hand uit KOOP is
       gevuld. Daarom levert deze bron wél uit een bestand. */
    levert_uit_bestand: true,
    modules: { wetgeving: GEVOLG.MODULE_LEEG },
    gevolg: GEVOLG.GEEN,
    cascade: [],
    bij_activering: 'niets machinaal. VERWIJZEN mag wel, en dat doet de gebouwkenmerkenmodule al voor Bbl art. 3.87',
    fallback: {
      gebouwd: true,
      wat: 'KOOP SRU (B8) en officielebekendmakingen.nl',
      gevolg: 'de wettekst zelf halen wij niet op; wij verwijzen ernaar',
    },
    val: 'HTTP 200 met uitsluitend een JS-challenge ("Even geduld, wij controleren uw browser"). Niet machinaal bruikbaar.',
  },
};

/* ------------------------------------------------------------------- lezen */

/**
 * Eén bron uit het register, of een WEIGERING.
 *
 * Een onbekende sleutel is met opzet een fout en geen `undefined`. Deze
 * functies worden gelezen door iemand die iets gaat uitschakelen; een lege
 * uitkomst leest daar als "er hangt niets aan deze bron", en dat is het
 * gevaarlijkste antwoord dat dit bestand kan geven.
 */
export function bron(sleutel) {
  const b = BRONREGISTER[sleutel];
  if (!b) {
    throw new Error(
      `'${sleutel}' staat niet in BRONREGISTER. Bekend zijn: ${Object.keys(BRONREGISTER).join(', ')}.`
    );
  }
  return { sleutel, ...b };
}

/** Alle sleutels, in registervolgorde. */
export function bronsleutels() {
  return Object.keys(BRONREGISTER);
}

/** De rechten van een bron, uit RECHTEN — de enige plek waar ze staan. */
export function rechtenVan(sleutel) {
  bron(sleutel);
  return RECHTEN[sleutel] || null;
}

/**
 * Welke rapportagemodules vallen om als deze bron wegvalt, en wat er in de
 * plaats komt. Dit is het antwoord dat een beheerder nodig heeft VOORDAT hij
 * iets uitschakelt.
 */
export function afhankelijkeModules(sleutel) {
  const b = bron(sleutel);
  const perModule = Object.entries(b.modules || {});
  const bekend = new Set(MODULES.map((m) => m.sleutel));
  /* Een modulesleutel die niet in `MODULES` staat, is een typefout die nooit
     meer vuurt. Dat moet hier knallen en niet in productie stil blijven. */
  for (const [m] of perModule) {
    if (!bekend.has(m)) {
      throw new Error(`BRONREGISTER.${sleutel} noemt module '${m}', maar modules.mjs kent die niet`);
    }
  }
  const minimumset = new Set(MODULES.filter((m) => m.minimumset).map((m) => m.sleutel));
  const omvallend = perModule.filter(([, g]) => g === GEVOLG.MODULE_LEEG).map(([m]) => m);
  return {
    sleutel,
    naam: b.naam,
    modules: perModule.map(([m, g]) => ({
      sleutel: m, gevolg: g, minimumset: minimumset.has(m),
    })),
    /* Een module uit de minimumset die LEEG wordt, maakt het hele rapport
       ONVOLDOENDE_DATA. Die regel staat in `stelSamen()` en wordt hier
       uitgerekend in plaats van overgeschreven. */
    rapport_valt_om: omvallend.some((m) => minimumset.has(m)) || b.gevolg === GEVOLG.RAPPORT_VALT_OM,
    poort_valt_om: b.gevolg === GEVOLG.POORT_VALT_OM,
    cascade: b.cascade || [],
    fallback: b.fallback || null,
    gevolg: b.gevolg,
  };
}

/** Omgekeerd: welke bronnen voeden deze module? */
export function bronnenVoorModule(modulesleutel) {
  if (!MODULES.some((m) => m.sleutel === modulesleutel)) {
    throw new Error(`'${modulesleutel}' is geen module in modules.mjs`);
  }
  return bronsleutels().filter((s) => Object.hasOwn(BRONREGISTER[s].modules || {}, modulesleutel));
}

/**
 * Het hele verhaal in één object, bedoeld om aan een beheerder te tonen vóór
 * hij uitschakelt. Het zegt ook wanneer uitschakelen géén gevolg heeft, want
 * dat is net zo bruikbaar: een bron die nergens hangt, hoeft niemand te sparen.
 */
export function gevolgVanUitschakelen(sleutel) {
  const a = afhankelijkeModules(sleutel);
  const b = bron(sleutel);
  return {
    ...a,
    zwaarste_gevolg: b.gevolg,
    /* Geen enkel gevolg én geen enkele module: dan is de bron vandaag niet
       verwerkt. Uitschakelen is dan administratie, geen ingreep. */
    veilig_uit: b.gevolg === GEVOLG.GEEN && a.modules.length === 0,
    rechten: RECHTEN[sleutel] || null,
    waarschuwing: b.vaste_status === INTEGRATIESTATUS.UITGESCHAKELD ? b.vaste_reden : null,
  };
}

/* ------------------------------------------------------------- looptijdstaat */

/**
 * Een verse staat: per bron niets gesynchroniseerd, niets mislukt.
 * De staat is apart van het register omdat het register vastligt in code en de
 * staat van uur tot uur verandert.
 */
export function beginstaat(sleutels = bronsleutels()) {
  const staat = {};
  for (const s of sleutels) {
    bron(s);
    staat[s] = { laatste_ok: null, dataversie: null, laatste_fout: null, uit: false };
  }
  return staat;
}

function regelVan(staat, sleutel) {
  bron(sleutel);
  if (!staat[sleutel]) staat[sleutel] = { laatste_ok: null, dataversie: null, laatste_fout: null, uit: false };
  return staat[sleutel];
}

/**
 * Een geslaagde synchronisatie.
 *
 * `dataversie` is VERPLICHT: de invalidatie in `actualisatie.mjs` vergelijkt
 * inhoudshashes, en een synchronisatie zonder hash kan nooit met de vorige
 * worden vergeleken. Stilletjes `null` opslaan zou elke volgende vergelijking
 * als "ongewijzigd" laten lezen, en dan actualiseert het systeem nooit meer.
 */
export function meldGeslaagd(staat, sleutel, { dataversie, nu = Date.now() } = {}) {
  const b = bron(sleutel);
  if (b.vaste_status === INTEGRATIESTATUS.UITGESCHAKELD) {
    throw new Error(
      `${sleutel} staat vast op UITGESCHAKELD (${b.vaste_reden}). Een geslaagde synchronisatie ` +
      'vastleggen zou betekenen dat wij deze bron hebben opgehaald.'
    );
  }
  if (!dataversie) {
    throw new Error(`meldGeslaagd(${sleutel}) zonder dataversie: zonder inhoudshash is wijziging niet vast te stellen`);
  }
  const r = regelVan(staat, sleutel);
  r.laatste_ok = nu;
  r.dataversie = String(dataversie);
  /* De fout blijft NIET staan. Een bron die het weer doet, is geen bron met
     een fout — anders blijft een storing van vorige week de status bepalen. */
  r.laatste_fout = null;
  return staat;
}

/** Een mislukte synchronisatie. `soort` bepaalt of opnieuw proberen zin heeft. */
export function meldFout(staat, sleutel, { waarom, soort = FOUTSOORT.TIJDELIJK, nu = Date.now() } = {}) {
  bron(sleutel);
  if (!waarom) throw new Error(`meldFout(${sleutel}) zonder reden: een fout zonder reden is niet te beoordelen`);
  if (!Object.hasOwn(FOUTSOORT, soort)) {
    throw new Error(`'${soort}' is geen FOUTSOORT; bekend zijn ${Object.keys(FOUTSOORT).join(' en ')}`);
  }
  const r = regelVan(staat, sleutel);
  r.laatste_fout = { wanneer: nu, waarom: String(waarom), soort };
  return staat;
}

/** Met opzet uitzetten, met de reden erbij. */
export function schakelUit(staat, sleutel, { waarom } = {}) {
  bron(sleutel);
  if (!waarom) throw new Error(`schakelUit(${sleutel}) zonder reden: een uitgezette bron zonder reden gaat nooit meer aan`);
  const r = regelVan(staat, sleutel);
  r.uit = true;
  r.uit_waarom = String(waarom);
  return staat;
}

export function schakelIn(staat, sleutel) {
  const r = regelVan(staat, sleutel);
  r.uit = false;
  delete r.uit_waarom;
  return staat;
}

const DAG_MS = 24 * 60 * 60 * 1000;

/** Hoe oud is de laatste geslaagde synchronisatie, in dagen? null = nooit. */
export function ouderdomDagen(sleutel, staat, nu = Date.now()) {
  bron(sleutel);
  const ok = staat?.[sleutel]?.laatste_ok;
  if (!ok) return null;
  return (nu - ok) / DAG_MS;
}

/**
 * Een bron die ouder is dan zijn EIGEN actualisatiefrequentie is VEROUDERD.
 *
 * Precies op de grens nog niet. Een frequentie van 30 dagen betekent "ververs
 * elke 30 dagen"; op dag 30 is dat op tijd en niet te laat. Een poort die één
 * dag te vroeg vuurt, wordt weggeklikt en daarna genegeerd.
 *
 * DEZE FUNCTIE MEET UITSLUITEND DE SYNCHRONISATIEKLOK, en dat is met opzet
 * ongewijzigd gebleven. Haar uitkomst voedt `actualiteitswaarschuwingen()` in
 * actualisatie.mjs, en die rekent met `ouderdomDagen()` en
 * `te_laat_dagen` — twee getallen die zonder synchronisatiemoment niet
 * bestaan. Zou deze functie ook de inhoudsklok dragen, dan meldde die
 * waarschuwing "0 dagen oud" en `te_laat_dagen: NaN` over een bron die nooit
 * is opgehaald. De inhoudsklok staat daarom in `bestandVerlopen()`.
 */
export function isVerouderd(sleutel, staat, nu = Date.now()) {
  const b = bron(sleutel);
  const dagen = b.actualisatie?.dagen;
  if (!dagen) return false;             // geen klok: niets te verouderen
  const oud = ouderdomDagen(sleutel, staat, nu);
  if (oud === null) return false;       // nooit gesynchroniseerd is GECONFIGUREERD, niet VEROUDERD
  return oud > dagen;
}

/**
 * Is de INHOUD van een bron die uit een BESTAND levert buiten zijn horizon?
 *
 * DIT IS DE KLOK DIE ONTBRAK — §20 vraagt een actualiteitscontrole, en
 * `isVerouderd()` kon die voor een bestandsbron per definitie niet geven: zo'n
 * bron wordt niet gesynchroniseerd, dus `laatste_ok` blijft null en de regel
 * `if (oud === null) return false` gaf altijd false. Twee bronnen in dit
 * register leveren zo (`rvo_subsidies` en `koop_sru`); zie de toelichting bij
 * `GROND`.
 *
 * TWEE GRONDEN, in deze volgorde:
 *
 *   1. `geldig_tot` — een uitspraak over de INHOUD, gemeten bij de bron.
 *      Opnieuw ophalen helpt hier niet: een pagina met verlopen bedragen
 *      levert na een verse opvraging dezelfde verlopen bedragen. Daarom kijkt
 *      deze tak NIET naar de staat.
 *   2. `dagen` vanaf `gemeten_op` — hoe lang de momentopname in de repository
 *      mag worden hergebruikt. Deze tak vervalt zodra er wél een geslaagde
 *      synchronisatie is: dan geldt dat verse moment, en `isVerouderd()`
 *      rekent er al mee.
 *
 * `geldig_tot` is de laatste GELDIGE dag en niet het eerste verlopen moment;
 * daarom het einde van die dag. Een poort die een dag te vroeg vuurt, wordt
 * weggeklikt en daarna genegeerd.
 *
 * @param {string} sleutel
 * @param {object} [staat]  de looptijdstaat; alleen tak 2 leest hem
 * @param {number} [nu]
 */
export function bestandVerlopen(sleutel, staat = {}, nu = Date.now()) {
  const b = bron(sleutel);
  const { dagen, geldig_tot: geldigTot, gemeten_op: gemetenOp } = b.actualisatie || {};

  if (geldigTot) {
    const grens = Date.parse(`${geldigTot}T23:59:59.999Z`);
    if (Number.isFinite(grens) && nu > grens) return true;
  }

  if (!dagen || !gemetenOp) return false;
  /* Is er een geslaagde synchronisatie, dan is die het verse moment en meet
     `isVerouderd()` de klok. Het meetmoment uit het bestand zou een net
     bijgewerkte bron alsnog laten verouderen. */
  if (ouderdomDagen(sleutel, staat, nu) !== null) return false;
  const vanaf = Date.parse(`${gemetenOp}T00:00:00Z`);
  if (!Number.isFinite(vanaf)) return false;
  /* OP HELE DAGEN EN NIET OP MILLISECONDEN, en dat is geen afronding maar de
     enige eerlijke maat: `gemeten_op` is een DATUM en draagt geen tijdstip.
     Zou hier op milliseconden worden gerekend, dan verliep de horizon van 19
     dagen op 18 december om 00:00 — een halve dag vóór de `geldig_tot` van
     diezelfde dag, terwijl beide uit hetzelfde bestand komen. De laatste
     geldige dag is `gemeten_op + dagen`, en die dag telt helemaal mee; dat is
     dezelfde regel als bij `geldig_tot` en bij `isVerouderd()` ("op dag 30 is
     op tijd en niet te laat"). */
  return nu > vanaf + (dagen + 1) * DAG_MS - 1;
}

/**
 * De status van één bron, uit INTEGRATIESTATUS.
 *
 * DE VOLGORDE IS DE BESLISSING. Van hard naar zacht:
 *
 *   1 vaste_status        een juridische grens is geen looptijdtoestand
 *   2 uit                 een beheerder heeft hem bewust uitgezet
 *   3 WACHT_OP_LICENTIE   een sleutel helpt niet tegen een ontbrekend recht
 *   4 WACHT_OP_SLEUTEL    het recht is er, de sleutel niet
 *   5 NIET_GECONFIGUREERD er is geen adapter; er valt niets te synchroniseren
 *   6 FOUT / TIJDELIJK    de laatste poging mislukte en er is daarna geen succes
 *   7 VEROUDERD           het laatste succes is te oud voor zijn eigen frequentie
 *   8 ACTIEF              er is een recent succes
 *   9 GECONFIGUREERD      alles staat klaar, er is nog nooit gesynchroniseerd
 *
 * 3 vóór 4 is het belangrijkste punt. EP-Online krijgt met een sleutel in de
 * omgeving WACHT_OP_LICENTIE en niet ACTIEF: `RECHTEN.ep_online` staat op
 * `klantrapport: false`, en een sleutel verandert daar niets aan. Wie dat
 * omdraait, ziet een groen vinkje boven een bron die niet in een klantrapport
 * mag en zet hem aan.
 */
export function statusVan(sleutel, staat = {}, { nu = Date.now(), omgeving = process.env } = {}) {
  const b = bron(sleutel);
  const r = staat[sleutel] || {};

  if (b.vaste_status) return b.vaste_status;
  if (r.uit) return INTEGRATIESTATUS.UITGESCHAKELD;

  const recht = RECHTEN[sleutel];
  if (b.doel === DOEL.KLANTRAPPORT && recht && recht.klantrapport === false) {
    return INTEGRATIESTATUS.WACHT_OP_LICENTIE;
  }
  if (b.licentie_onbevestigd) return INTEGRATIESTATUS.WACHT_OP_LICENTIE;

  if (b.secretnaam && !omgeving?.[b.secretnaam]) return INTEGRATIESTATUS.WACHT_OP_SLEUTEL;

  /* LEVERT DEZE BRON? Een adapterfunctie is één manier; een bestand in de
     repository dat de engine inleest, is een andere.

     Hier stond alleen `if (!b.adapter)`. Gevolg op het beheerscherm: PDOK
     Bestuurlijke Gebieden en de CBS-cijfers stonden op NIET_GECONFIGUREERD
     naast een rapportage die hun waarden toonde. Een operationeel scherm dat
     'niet ingericht' zegt over een bron die zojuist geleverd heeft, is erger
     dan geen scherm — het leidt de aandacht naar de verkeerde regel.

     `levert_uit_bestand` zegt dat de bron via de repository loopt. Hij staat
     op de bron en niet op `opslag === IN_REPOSITORY`: IBIS ligt óók in de
     repository maar wordt door geen enkele module gelezen, en die hoort wél
     als niet-ingericht te lezen. */
  if (!b.adapter && !b.levert_uit_bestand) return INTEGRATIESTATUS.NIET_GECONFIGUREERD;

  const fout = r.laatste_fout;
  if (fout && (!r.laatste_ok || fout.wanneer >= r.laatste_ok)) {
    return fout.soort === FOUTSOORT.TIJDELIJK
      ? INTEGRATIESTATUS.TIJDELIJK_ONBEREIKBAAR
      : INTEGRATIESTATUS.FOUT;
  }

  /* BEIDE KLOKKEN, en `bestandVerlopen()` moet erbij. Zonder hem stond een
     bron met verlopen inhoud op GECONFIGUREERD — "alles staat klaar" — en dat
     is precies de regel die een beheerder overslaat. */
  if (isVerouderd(sleutel, staat, nu) || bestandVerlopen(sleutel, staat, nu)) {
    return INTEGRATIESTATUS.VEROUDERD;
  }
  if (r.laatste_ok) return INTEGRATIESTATUS.ACTIEF;
  return INTEGRATIESTATUS.GECONFIGUREERD;
}

/**
 * Het beheerdersoverzicht: één regel per bron, met alles wat DATA-03 vraagt —
 * status, laatste geslaagde synchronisatie, laatste fout, dataversie,
 * actualiteit, gebruiksrechten, afhankelijke modules, fallback en secretnaam.
 */
export function overzicht(staat = {}, { nu = Date.now(), omgeving = process.env } = {}) {
  return bronsleutels().map((s) => {
    const b = bron(s);
    const r = staat[s] || {};
    const afh = afhankelijkeModules(s);
    const oud = ouderdomDagen(s, staat, nu);
    return {
      sleutel: s,
      naam: b.naam,
      register: b.register,
      klasse: b.klasse,
      status: statusVan(s, staat, { nu, omgeving }),
      gevolg: b.gevolg,
      endpoint: b.endpoint,
      laatste_synchronisatie: r.laatste_ok ? new Date(r.laatste_ok).toISOString() : null,
      laatste_fout: r.laatste_fout
        ? { ...r.laatste_fout, wanneer: new Date(r.laatste_fout.wanneer).toISOString() }
        : null,
      dataversie: r.dataversie || null,
      actualiteit: {
        ouderdom_dagen: oud === null ? null : Math.round(oud * 10) / 10,
        frequentie_dagen: b.actualisatie?.dagen ?? null,
        /* De twee andere klokken horen óók in het scherm. Zonder `geldig_tot`
           ziet de beheerder VEROUDERD zonder te kunnen zien waarom, want
           `ouderdom_dagen` is dan null — er is nooit gesynchroniseerd. */
        geldig_tot: b.actualisatie?.geldig_tot ?? null,
        gemeten_op: b.actualisatie?.gemeten_op ?? null,
        grond: b.actualisatie?.grond ?? GROND.GEEN_KLOK,
        verouderd: isVerouderd(s, staat, nu) || bestandVerlopen(s, staat, nu),
        /* APART VAN `verouderd` omdat het een ander gevolg heeft: een
           verouderde synchronisatie los je op door opnieuw op te halen, een
           verlopen inhoud niet. */
        inhoud_verlopen: bestandVerlopen(s, staat, nu),
      },
      /* Niet de rechten HERHALEN maar eruit lezen. Loopt RECHTEN uit de pas met
         dit register, dan is dat hier zichtbaar en niet verstopt. */
      rechten: RECHTEN[s]
        ? {
          intern: RECHTEN[s].intern, klantrapport: RECHTEN[s].klantrapport, publiek: RECHTEN[s].publiek,
          licentie: RECHTEN[s].licentie, credit: RECHTEN[s].credit_print || RECHTEN[s].credit || null,
        }
        : { vastgelegd: false, waarom: b.licentie_onbevestigd || 'geen adapter, dus nog geen recht vastgelegd in RECHTEN' },
      afhankelijke_modules: afh.modules,
      rapport_valt_om: afh.rapport_valt_om,
      poort_valt_om: afh.poort_valt_om,
      fallback: b.fallback,
      secretnaam: b.secretnaam,
      secret_aanwezig: b.secretnaam ? Boolean(omgeving?.[b.secretnaam]) : null,
      kosten: b.kosten,
      opslag: b.opslag,
    };
  });
}

/**
 * Alles wat NIET ACTIEF is, met de zwaarste gevolgen bovenaan.
 *
 * De sortering is het halve nut. Een lijst van zeventien bronnen die "iets"
 * vragen, wordt niet gelezen; een lijst waarin bovenaan de bron staat die een
 * rapport laat omvallen, wel.
 */
export function aandacht(staat = {}, opties = {}) {
  return overzicht(staat, opties)
    .filter((r) => r.status !== INTEGRATIESTATUS.ACTIEF)
    .sort((a, b) => GEVOLGZWAARTE.indexOf(a.gevolg) - GEVOLGZWAARTE.indexOf(b.gevolg));
}
