/* ============================================================================
   GEBIEDSPROFIELEN · HET BRONREGISTER VAN DE BULKROUTES
   ----------------------------------------------------------------------------
   AREA-20 tot AREA-25. Dit bestand bevat GEEN netwerkcode en GEEN rekenkern.
   Het is de neerslag van één meetronde: welke route kan welk veld van een
   gebiedsprofiel vullen, wat kost die route, en wat mag ermee.

   WAAROM DIT EEN APARTE LAAG IS. De opdracht van deze ronde is uitdrukkelijk
   NIET "verhoog het aantal API-aanroepen per rapportage". Dan moet de keuze
   tussen routes ook niet per aanroepplek worden gemaakt, want dan staat er
   binnen een maand op vier plekken een ander budget. Hier staat per route één
   KOSTENKLASSE, en die klasse bepaalt of een veld per rapportage mag worden
   opgehaald of alleen in een vooraf berekend profiel mag staan.

   ╔══════════════════════════════════════════════════════════════════════════╗
   ║ ALLE GETALLEN HIERONDER ZIJN OP 30 NOVEMBER 2026 GEMETEN, met curl tegen ║
   ║ de genoemde endpoints. Waar een getal een SCHATTING is, staat dat in het  ║
   ║ veld zelf (`omvang_geschat`) en niet alleen in een comment.              ║
   ╚══════════════════════════════════════════════════════════════════════════╝

   ───────────────────────── DE VIER KOSTENKLASSEN ───────────────────────────

     BULK_ALLE_GEBIEDEN   één aanroep levert het veld voor ALLE gebieden van
                          een soort tegelijk. Dit is de klasse die deze ronde
                          zoekt: de kosten per gebied zijn de totale kosten
                          gedeeld door het aantal gebieden.
     TELLING_PER_GEBIED   één aanroep per gebied (en soms per klasse binnen
                          een gebied), met een antwoord van onder een kilobyte.
                          Schaalt met het aantal gebieden, niet met het aantal
                          objecten. Dit is wat `bag-aggregatie.mjs` al doet.
     PER_OBJECT           de route moet elk object afzonderlijk aanleveren. De
                          kosten schalen met het aantal panden in het gebied en
                          dat is precies waarom de huidige aggregatie bij
                          Arnhem stopt. Nooit per rapportage; alleen in een
                          vooraf berekend profiel.
     BULK_EENMALIG        één bestand voor heel Nederland, van gigabytes. Eens
                          per uitgave van de bron, nooit per gebied en nooit
                          per rapportage.
     NIET_BEREIKBAAR      gemeten en niet bruikbaar, met de meting erbij.

   ──────────────── WAT DEZE RONDE OVER DE OUDE ROUTE HEEFT GEMETEN ──────────
   `bag-aggregatie.mjs` haalt bij de grondvlakroute alle panden op. Gemeten op
   het proefvierkant van 500 × 500 m in Arnhem (869 panden):

     volledige features                 555.463 B  →  639 B per pand
     met wfs:PropertyName bouwjaar
     + gebruiksdoel                     328.233 B  →  378 B per pand

   DE GEOMETRIE BLIJFT ERIN. Bij die tweede meting droegen 869 van de 869
   features nog steeds een `geometry`. `wfs:PropertyName` laat dus de ANDERE
   kenmerken weg en niet de contour, en de contour is het zware deel. Er is met
   deze dienst dus geen goedkope attribuutroute: wie de panden vraagt, krijgt
   de vlakken mee. Dat is een gemeten GRENS van de route en geen instelling.
   ========================================================================== */

/** De kostenklassen. Een route zonder klasse bestaat in deze laag niet. */
export const KOSTEN = {
  BULK_ALLE_GEBIEDEN: 'BULK_ALLE_GEBIEDEN',
  TELLING_PER_GEBIED: 'TELLING_PER_GEBIED',
  PER_OBJECT: 'PER_OBJECT',
  BULK_EENMALIG: 'BULK_EENMALIG',
  NIET_BEREIKBAAR: 'NIET_BEREIKBAAR',
};

/** Waar een route mag worden aangeroepen. Dit is de grendel van §20. */
export const MOMENT = {
  /* Mag tijdens het samenstellen van één rapportage. */
  PER_RAPPORTAGE: 'PER_RAPPORTAGE',
  /* Mag alleen in de profielbouw, die per gebied één keer draait. */
  PROFIELBOUW: 'PROFIELBOUW',
  /* Mag alleen bij een nieuwe uitgave van de bron. */
  PER_UITGAVE: 'PER_UITGAVE',
  NOOIT: 'NOOIT',
};

/** De objectsoorten. Een getal en zijn noemer moeten dezelfde soort dragen. */
export const OBJECTSOORT = {
  PAND: 'PAND',
  DAKVLAK: 'DAKVLAK',
  VERBLIJFSOBJECT: 'VERBLIJFSOBJECT',
  INSTALLATIE: 'INSTALLATIE',
  TERREIN: 'TERREIN',
  GEBIED: 'GEBIED',
};

/** Het zelfstandig naamwoord dat bij een objectsoort in een dekkingsregel hoort. */
export const NOEMERWOORD = {
  PAND: 'panden',
  DAKVLAK: 'dakvlakken',
  VERBLIJFSOBJECT: 'verblijfsobjecten',
  INSTALLATIE: 'installaties',
  TERREIN: 'terreinen',
  GEBIED: 'gebieden',
};

/* ============================================================== DE ROUTES */
/**
 * Elke route die in deze ronde is gemeten.
 *
 * `bronnaam` is de naam zoals `licentiepoort.mjs` hem via BRONSLEUTEL moet
 * herkennen. Die namen zijn niet vrij te herschrijven: L1 weigert een document
 * met een bron die hij niet kan plaatsen.
 */
export const ROUTES = Object.freeze({
  /* ------------------------------------------------------------------ 1 */
  cbs_grenzen_bulk: {
    id: 'cbs_grenzen_bulk',
    titel: 'CBS Gebiedsindelingen — alle gemeentegrenzen van één jaargang',
    bronnaam: 'CBS Gebiedsindelingen (PDOK OGC API Features, gemeente_gegeneraliseerd)',
    endpoint: 'https://api.pdok.nl/cbs/gebiedsindelingen/ogc/v1/collections/gemeente_gegeneraliseerd/items',
    vraag: '?jaarcode=2026&limit=400&f=json&crs=EPSG:28992',
    kosten: KOSTEN.BULK_ALLE_GEBIEDEN,
    moment: MOMENT.PER_UITGAVE,
    gemeten: {
      datum: '2026-11-30',
      verzoeken: 1,
      bytes: 1736236,
      seconden: 0.67,
      objecten: 342,
      bytes_per_gebied: 5077,
      let_op:
        'de collectielijst van deze dienst draagt 63 collecties en GEEN woonplaats, GEEN ' +
        'postcodegebied en GEEN netbeheergebied. Die drie gebiedssoorten komen dus niet van hier.',
    },
    licentie: {
      tekst: 'CC BY 4.0',
      url: 'https://creativecommons.org/licenses/by/4.0/deed.nl',
      waar_gemeten: 'links[rel=license] op /collections, opgehaald 2026-11-30',
    },
    actualisatie: 'per jaargang; de indeling wijzigt bij herindelingen, doorgaans per 1 januari',
    vult: [],
    vult_overig: ['gebiedsgrens'],
    kan_niet: ['woonplaats', 'postcodegebied', 'netbeheergebied'],
  },

  /* ------------------------------------------------------------------ 2 */
  bag_wfs_telling: {
    id: 'bag_wfs_telling',
    titel: 'PDOK BAG WFS — resultType=hits',
    bronnaam: 'PDOK BAG WFS (bag:pand)',
    endpoint: 'https://service.pdok.nl/lv/bag/wfs/v2_0',
    vraag: 'POST wfs:GetFeature resultType="hits"',
    kosten: KOSTEN.TELLING_PER_GEBIED,
    moment: MOMENT.PER_RAPPORTAGE,
    gemeten: {
      datum: '2026-11-30',
      verzoeken: 1,
      bytes: 751,
      seconden: 3.7,
      let_op:
        'een telling over een hele woonplaats kostte 3,7 s tegen 0,1 s voor een vierkant van ' +
        '500 m. De tijd hangt aan de GROOTTE van het gebied, de bytes niet.',
      waarnemingen: [
        { vraag: "bag:verblijfsobject woonplaats = 'Arnhem'", uitkomst: 93812, eenheid: 'verblijfsobjecten' },
        { vraag: "bag:verblijfsobject postcode LIKE '6821%'", uitkomst: 3091, eenheid: 'verblijfsobjecten' },
        { vraag: 'bag:verblijfsobject in het proefvierkant 500 × 500 m Arnhem', uitkomst: 836, eenheid: 'verblijfsobjecten' },
        { vraag: 'bag:pand in hetzelfde proefvierkant', uitkomst: 869, eenheid: 'panden' },
        { vraag: 'bag:woonplaats, hele laag', uitkomst: 2503, eenheid: 'woonplaatsen' },
      ],
    },
    licentie: {
      tekst: 'CC0 1.0 (ows:AccessConstraints), ows:Fees = none',
      waar_gemeten: 'vastgesteld in een eerdere ronde en vastgelegd in RECHTEN.pdok_bag_wfs; in deze ronde NIET opnieuw gemeten',
    },
    actualisatie: 'dagactueel register',
    vult: ['panden_totaal', 'bouwjaar_klassen', 'verblijfsobjecten_totaal'],
    vult_overig: [],
    /* DIT IS DE BELANGRIJKSTE MEETUITKOMST VOOR §24. `bag:verblijfsobject`
       draagt postcode EN woonplaats als gewoon kenmerk (gemeten met
       DescribeFeatureType: bouwjaar, gebruiksdoel, geom, huisletter,
       huisnummer, identificatie, oppervlakte, pandidentificatie, pandstatus,
       postcode, status, toevoeging, woonplaats). Een telling per woonplaats of
       per postcodegebied vraagt dus GEEN polygoon en kost één aanroep. Dat is
       de reden dat die twee gebiedssoorten in deze laag bestaan terwijl CBS
       Gebiedsindelingen ze niet heeft. */
    kan_niet: ['grondvlak_som_m2', 'dakoppervlak_som_m2'],
  },

  /* ------------------------------------------------------------------ 3 */
  bag_wfs_panden: {
    id: 'bag_wfs_panden',
    titel: 'PDOK BAG WFS — de panden zelf, gepagineerd',
    bronnaam: 'PDOK BAG WFS (bag:pand)',
    endpoint: 'https://service.pdok.nl/lv/bag/wfs/v2_0',
    vraag: 'POST wfs:GetFeature count=1000 outputFormat=application/json',
    kosten: KOSTEN.PER_OBJECT,
    moment: MOMENT.PROFIELBOUW,
    gemeten: {
      datum: '2026-11-30',
      pagina: 1000,
      bytes_per_object: 639,
      bytes_per_object_met_propertyname: 378,
      bytes: 555463,
      objecten: 869,
      seconden: 0.31,
      let_op:
        'met wfs:PropertyName voor bouwjaar en gebruiksdoel zakt het antwoord naar 378 B per pand, ' +
        'maar 869 van de 869 features dragen dan NOG STEEDS hun geometrie. De contour is niet weg ' +
        'te laten; er is met deze dienst geen goedkope attribuutroute.',
    },
    licentie: {
      tekst: 'CC0 1.0 (ows:AccessConstraints), ows:Fees = none',
      waar_gemeten: 'RECHTEN.pdok_bag_wfs; in deze ronde niet opnieuw gemeten',
    },
    actualisatie: 'dagactueel register',
    vult: ['grondvlak_som_m2', 'bouwjaar_klassen', 'gebruiksdoel_posten'],
    vult_overig: [],
    kan_niet: ['dakoppervlak_som_m2'],
  },

  /* ------------------------------------------------------------------ 4 */
  drie_d_bag_api: {
    id: 'drie_d_bag_api',
    titel: '3DBAG API — per pand, bbox-only',
    bronnaam: '3DBAG (api.3dbag.nl)',
    endpoint: 'https://api.3dbag.nl/collections/pand/items',
    vraag: '?bbox=…&limit=…&offset=…',
    kosten: KOSTEN.PER_OBJECT,
    moment: MOMENT.PROFIELBOUW,
    gemeten: {
      datum: '2026-11-30',
      bytes_per_object: 4905,
      objecten: 1,
      numberMatched: 90,
      seconden: 0.51,
      collectieversie: 'v2023.10.08',
      let_op:
        'de openapi noemt precies vijf parameters: limit, offset, bbox, crs en bbox-crs. Er is ' +
        'GEEN polygoonfilter en GEEN attribuutselectie, dus een telling op de echte gemeentegrens ' +
        'kan deze dienst niet. Bovendien is de pagina-eenheid het CityObject en niet het pand: ' +
        'limit=2 gaf één pand (een Building plus zijn BuildingPart) en de next-link stond op ' +
        'offset=3.',
    },
    licentie: {
      tekst: 'CC BY 4.0',
      url: 'https://creativecommons.org/licenses/by/4.0/',
      waar_gemeten: 'links[rel=license] op /collections van api.3dbag.nl, opgehaald 2026-11-30',
    },
    actualisatie: 'de API stond op collectieversie v2023.10.08 terwijl de bulkuitgave v20250903 is; de API loopt dus achter op de data',
    vult: ['dakoppervlak_som_m2', 'dakoppervlak_plat_m2', 'dakoppervlak_schuin_m2', 'dakvlakken_aantal'],
    vult_overig: [],
    kan_niet: ['panden_totaal'],
  },

  /* ------------------------------------------------------------------ 5 */
  drie_d_bag_tegels: {
    id: 'drie_d_bag_tegels',
    titel: '3DBAG — bulk per tegel (CityJSON, gzip)',
    bronnaam: '3DBAG (data.3dbag.nl, tegeluitgave v20250903)',
    endpoint: 'https://data.3dbag.nl/latest/tile_index.fgb',
    vraag: 'tegelindex, daarna per tegel het veld cj_download',
    kosten: KOSTEN.BULK_EENMALIG,
    moment: MOMENT.PER_UITGAVE,
    gemeten: {
      datum: '2026-11-30',
      uitgave: 'v20250903',
      index_bytes: 3330872,
      tegels: 8941,
      tegelvelden: ['cj_download', 'cj_sha256', 'tile_id'],
      steekproef_tegels: 5,
      steekproef_bytes: [468028, 83398, 6849, 391474, 425606],
      steekproef_gemiddelde_bytes: 275071,
      omvang_geschat: {
        bytes: 2459659411,
        hoe: '8.941 tegels × het gemiddelde van vijf GEMETEN tegels (275.071 B)',
        waarschuwing:
          'dit is een KOSTENSCHATTING uit een steekproef van vijf tegels, geen meting van het ' +
          'geheel. De gemeten tegels liepen van 6.849 B tot 468.028 B, dus de spreiding is groot.',
      },
      objecten_per_tegel_gemeten: [441, 147],
      bytes_per_object_gzip: 1061,
      let_op:
        'de officiële downloadhulp van 3DBAG (github 3DBAG/3dbag-scripts, tile_download.py) leest ' +
        'de tegelvelden obj_download en gpkg_download, maar de index van v20250903 draagt alleen ' +
        'cj_download, cj_sha256 en tile_id. Het script en de index lopen dus uiteen. ' +
        'De tegels zijn een quadtree en geen vast raster: de twee gemeten tegels besloegen ' +
        '966 × 905 m en 367 × 1213 m. Het aantal tegels per gemeente is dus NIET uit de ' +
        'oppervlakte af te leiden en moet uit de index komen.',
    },
    licentie: {
      tekst: 'CC BY 4.0',
      waar_gemeten: 'RECHTEN.drie_d_bag; de API-collectie van dezelfde aanbieder gaf in deze ronde CC BY 4.0',
      voorwaarde: 'de creditregel van RECHTEN.drie_d_bag is letterlijk voorgeschreven',
    },
    actualisatie: 'per uitgave; /latest verwees op 2026-11-30 naar v20250903',
    vult: ['dakoppervlak_som_m2', 'dakoppervlak_plat_m2', 'dakoppervlak_schuin_m2',
      'dakvlakken_aantal', 'grondvlak_som_m2', 'bouwjaar_klassen'],
    vult_overig: [],
    kan_niet: [],
  },

  /* ------------------------------------------------------------------ 6 */
  drie_d_bag_dump: {
    id: 'drie_d_bag_dump',
    titel: '3DBAG — de nationale GeoPackage-dump',
    bronnaam: '3DBAG (data.3dbag.nl)',
    endpoint: 'onbekend',
    vraag: null,
    kosten: KOSTEN.NIET_BEREIKBAAR,
    moment: MOMENT.NOOIT,
    gemeten: {
      datum: '2026-11-30',
      waarom_niet:
        'de documentatie noemt één bestand `nl_3dbag.gpkg.zip` voor heel Nederland, maar geeft ' +
        'er geen URL bij; de downloadpagina is een JS-toepassing zonder links in de HTML. De ' +
        'opslagwortel data.3dbag.nl geeft HTTP 403 AccessDenied op een indexverzoek, en de twee ' +
        'paden die uit de gemeten versieprefix volgen (/latest/ en /v20250903/) gaven ook 403. ' +
        'Wij raden geen verdere URL\'s en omzeilen de toegangsweigering niet. De omvang van de ' +
        'dump is dus NIET GEMETEN.',
    },
    licentie: { tekst: 'CC BY 4.0 (van de bron, niet van dit pad)', waar_gemeten: null },
    actualisatie: 'onbekend',
    vult: [],
    vult_overig: [],
    kan_niet: ['alles — deze route is niet gebruikt'],
  },

  /* ------------------------------------------------------------------ 7 */
  bag_extract: {
    id: 'bag_extract',
    titel: 'PDOK BAG — het nationale extract',
    /* DEZE NAAM IS NIET VRIJ GEKOZEN. `licentiepoort.mjs` plaatst een bron met
       BRONSLEUTEL, en daar staat voor de BAG het patroon
       /bag wfs|bag:pand|bag:verblijfsobject|basisregistratie adressen/i. Een
       naam als 'PDOK BAG (ATOM downloadservice)' matcht daar op NIETS, en dan
       weigert L1 het hele document waarin dit veld staat. Vandaar de voluit
       geschreven registernaam. */
    bronnaam: 'Basisregistratie Adressen en Gebouwen (BAG) — ATOM downloadservice',
    endpoint: 'https://service.pdok.nl/kadaster/bag/atom/bag.xml',
    vraag: 'ATOM-feed met twee bestanden',
    kosten: KOSTEN.BULK_EENMALIG,
    moment: MOMENT.PER_UITGAVE,
    gemeten: {
      datum: '2026-11-30',
      bestanden: [
        { naam: 'lvbag-extract-nl.zip', bytes: 3657771488, vorm: 'application/zip', gewijzigd: '2026-11-08T10:01:59Z', hoe: 'length in de feed, bevestigd met een HTTP HEAD (Content-Length)' },
        { naam: 'bag-light.gpkg', bytes: 7827132416, vorm: 'application/geopackage+sqlite3 (EPSG:28992)', gewijzigd: null, hoe: 'length-attribuut in de ATOM-feed; niet met HEAD bevestigd' },
      ],
      let_op:
        'wij hebben deze bestanden NIET gedownload — 3,66 GB respectievelijk 7,83 GB. Wat er ' +
        'precies in `bag-light` zit is daarom niet gemeten; de naam wijst op een selectie en ' +
        'wélke selectie weten wij niet.',
    },
    licentie: {
      tekst: 'CC0 1.0 (BAG)',
      waar_gemeten: 'RECHTEN.pdok_bag_wfs; de ATOM-feed zelf is in deze ronde niet op een licentieverwijzing gemeten',
    },
    actualisatie: 'maandelijks; het extract van 8 november 2026 stond er op 30 november 2026',
    vult: ['panden_totaal', 'grondvlak_som_m2', 'bouwjaar_klassen', 'verblijfsobjecten_totaal',
      'gebruiksdoel_posten'],
    vult_overig: [],
    kan_niet: ['dakoppervlak_som_m2'],
  },

  /* ------------------------------------------------------------------ 8 */
  cbs_zonnestroom: {
    id: 'cbs_zonnestroom',
    titel: 'CBS 85005NED — opgesteld zonvermogen per regio',
    bronnaam: 'CBS (tabel 85005NED)',
    endpoint: 'https://opendata.cbs.nl/ODataApi/odata/85005NED/TypedDataSet',
    vraag: "?$filter=Perioden eq '2025JJ00'",
    kosten: KOSTEN.BULK_ALLE_GEBIEDEN,
    moment: MOMENT.PER_UITGAVE,
    gemeten: {
      datum: '2026-11-30',
      verzoeken: 1,
      bytes: 964609,
      seconden: 0.59,
      rijen: 4068,
      gebieden: 361,
      bytes_per_gebied: 2672,
      waarnemingen_in_tabel: 89987,
      velden: [
        { sleutel: 'Installaties_1', eenheid: 'aantal', objectsoort: OBJECTSOORT.INSTALLATIE },
        { sleutel: 'OpgesteldVermogenVanZonnepanelen_2', eenheid: 'kWp', objectsoort: OBJECTSOORT.INSTALLATIE },
        { sleutel: 'OpgesteldVermogenOmvormers_3', eenheid: 'kW', objectsoort: OBJECTSOORT.INSTALLATIE },
        { sleutel: 'ProductieVanZonnestroom_4', eenheid: 'mln kWh', objectsoort: OBJECTSOORT.INSTALLATIE },
      ],
      let_op:
        'de dimensie SectorEnVermogensklasse draagt NEGEN posten waarin totalen, subtotalen en ' +
        'vermogensklassen door elkaar staan: E007161 (alles), E007037 (woningen), T001081 (alle ' +
        'economische activiteiten), 301000, 346600, en A050176 t/m A050179. Wie die negen optelt, ' +
        'telt hetzelfde vermogen drie keer. En A050178 is "groot op VELD": dat vermogen staat ' +
        'niet op een dak en hoort dus niet tegen een dakpotentieel te worden afgezet. ' +
        'De dimensie RegioS draagt 452 regio\'s, waaronder 361 gemeentecodes — dat is MEER dan ' +
        'de 342 gemeenten van jaargang 2026, want de dimensie is de vereniging over 2019-2025. ' +
        'De sleutels zijn op zes tekens opgevuld ("PV25  "), behalve de gemeentecodes.',
      arnhem_2025: {
        regio: 'GM0202',
        periode: '2025JJ00',
        alles: { installaties: 21847, kwp: 122408 },
        woningen: { installaties: 20659, kwp: 75524 },
        groot_op_dak: { installaties: 372, kwp: 32429 },
        groot_op_veld: { installaties: 4, kwp: 12898 },
        klein: { installaties: 21471, kwp: 77081 },
      },
    },
    licentie: {
      tekst: 'CC BY 4.0',
      url: 'https://creativecommons.org/licenses/by/4.0/',
      waar_gemeten:
        'het veld License op https://datasets.cbs.nl/odata/v1/CBS/85005NED/Properties. LET OP: ' +
        'de v3-ingang (ODataApi/.../TableInfos) draagt GEEN licentieveld — wie daar kijkt, ' +
        'concludeert dat er geen licentie is.',
    },
    actualisatie: 'twee keer per jaar; Modified stond op 2026-11-13 en de reeks loopt 2019-2025',
    vult: ['zon_geinstalleerd_kwp', 'zon_installaties'],
    vult_overig: [],
    kan_niet: ['dakoppervlak_som_m2'],
  },

  /* ------------------------------------------------------------------ 9 */
  cbs_zon_buurt: {
    id: 'cbs_zon_buurt',
    titel: 'CBS 86044NED — zonvermogen woningen per wijk en buurt, 2022',
    bronnaam: 'CBS (tabel 86044NED)',
    endpoint: 'https://opendata.cbs.nl/ODataApi/odata/86044NED',
    vraag: null,
    kosten: KOSTEN.BULK_ALLE_GEBIEDEN,
    moment: MOMENT.PER_UITGAVE,
    gemeten: {
      datum: '2026-11-30',
      hoe: 'alleen uit de catalogus gelezen (ODataCatalog/Tables), de tabel zelf is NIET bevraagd',
      periode: '2022',
      frequentie: 'Eenmalig',
      gewijzigd: '2024-11-15T02:00:00',
      let_op:
        'dit is de enige gemeten bron die zonvermogen op WIJK- en BUURTniveau geeft, en hij gaat ' +
        'over 2022 en alleen over WONINGEN. Een buurtprofiel van 2026 kan hem dus niet als ' +
        'actueel getal dragen, en voor bedrijfsdaken zegt hij niets. Zijn structuur is in deze ' +
        'ronde niet gemeten; wie hem aansluit, meet eerst zijn dimensies.',
    },
    licentie: {
      tekst: 'CC BY 4.0 (aangenomen op grond van 85005NED van dezelfde aanbieder)',
      waar_gemeten: 'NIET voor deze tabel gemeten',
    },
    actualisatie: 'eenmalig, geen vervolg gemeten',
    vult: [],
    vult_overig: [],
    kan_niet: ['alles — niet gemeten, dus niet aangesloten'],
  },

  /* ----------------------------------------------------------------- 10 */
  ahn: {
    id: 'ahn',
    titel: 'AHN — hoogtemodel via PDOK WCS',
    bronnaam: 'AHN (PDOK WCS)',
    endpoint: 'https://service.pdok.nl/rws/ahn/wcs/v1_0',
    vraag: 'GetCoverage dtm_05m / dsm_05m',
    kosten: KOSTEN.NIET_BEREIKBAAR,
    moment: MOMENT.NOOIT,
    gemeten: {
      datum: '2026-11-30',
      hoe: 'niet opnieuw gemeten; overgenomen uit scripts/rapport/adapters/ahn.mjs, dat 29-30 november 2026 is gemeten',
      rastermaat_m: 0.5,
      waarom_niet:
        'de bestaande adapter levert met opzet GEEN hoogtes: de pixels zijn float32 met ' +
        'TIFF-predictor 3 en die decoder is niet gebouwd. Zolang dat zo is, kan het AHN geen veld ' +
        'van een gebiedsprofiel vullen. Daar komt de omvang bij: bij 0,5 m per pixel is één ' +
        'gemeente van 101,6 km² ongeveer 406 miljoen pixels van vier byte, dus 1,6 GB per ' +
        'gemeente — dat is een REKENSOM op de gemeten rastermaat en geen gemeten download.',
    },
    licentie: { tekst: 'CC0 1.0 (ows:AccessConstraints, otherRestrictions: geen beperkingen)', waar_gemeten: 'GetCapabilities, gemeten in een eerdere ronde' },
    actualisatie: 'per AHN-uitgave',
    vult: [],
    vult_overig: [],
    kan_niet: ['alles — de decoder bestaat niet'],
  },

  /* ----------------------------------------------------------------- 11 */
  ibis_register: {
    id: 'ibis_register',
    titel: 'Eigen IBIS-register — bedrijventerreinen per gemeente',
    bronnaam: 'IBIS Bedrijventerreinen (Interprovinciaal Overleg)',
    endpoint: 'data/bewijs/bedrijventerreinen.json',
    vraag: 'lokaal bestand',
    kosten: KOSTEN.BULK_ALLE_GEBIEDEN,
    moment: MOMENT.PER_RAPPORTAGE,
    gemeten: {
      /* ALLE GETALLEN HIERONDER KOMEN UIT HET BESTAND ZELF en worden door
         `bronmeting.test.mjs` → 'de IBIS-raming komt uit het bestand zelf'
         tegen dat bestand aangehouden. Dat is nodig omdat hier een ronde lang
         twee tellingen door elkaar stonden: het bestand draagt
         `features_in_bron: 3744` — dat is wat de BRON leverde — terwijl
         `per_gemeente` 3.646 terreinen draagt. Het verschil zijn de 88 features
         zonder gemeentesleutel en de 10 buiten het gemeenteregister, die het
         bestand zelf bijhoudt. Een raming moet rekenen met wat het REGISTER
         draagt, niet met wat de bron stuurde. */
      datum: '2026-11-30',
      verzoeken: 0,
      bytes: 735754,
      bytes_hoe: 'wc -c data/bewijs/bedrijventerreinen.json, gemeten 4 december 2026. '
        + 'Was 735.134 op 30 november; het verschil is de licentie-registratie-URL die '
        + 'op 4 december in het register is vastgelegd omdat de §16-poort de aangehaalde '
        + 'bron anders niet aan een licentie kon koppelen.',
      gebieden: 338,
      objecten: 3646,
      objecten_hoe: 'som van de terreinen in per_gemeente over 338 gemeenten',
      features_in_bron: 3744,
      overgeslagen_zonder_gemeentesleutel: 88,
      overgeslagen_buiten_register: 10,
      peiljaren: { 2022: 311, 2024: 3335 },
      velden: ['rin', 'naam', 'jaar', 'ha_bruto', 'ha_netto', 'ha_uitgeefbaar', 'type'],
      let_op:
        'GEEN GEOMETRIE. Het register draagt per terrein alleen hectares en een typecode. Een ' +
        'pandtelling binnen een bedrijventerrein is hiermee NIET te maken: daarvoor is de ' +
        'terreingrens nodig en die staat er niet in. Een terreinprofiel kan dus wel oppervlakte ' +
        'in hectares dragen, met de terreinen als noemer, en geen enkel pandgetal.',
    },
    licentie: {
      tekst: 'CC-0 1.0 volgens het registerrecord van het Interprovinciaal Overleg',
      waar_gemeten: 'RECHTEN.ibis',
      voorwaarde: 'altijd met het peiljaar erbij',
    },
    actualisatie: 'per IBIS-uitgave; het bestand mengt 2022 en 2024',
    vult: ['terreinen_aantal', 'terrein_ha_bruto', 'terrein_ha_netto', 'terrein_ha_uitgeefbaar'],
    vult_overig: [],
    kan_niet: ['panden_totaal', 'grondvlak_som_m2', 'dakoppervlak_som_m2'],
  },

  /* ----------------------------------------------------------------- 12 */
  netbeheerder_register: {
    id: 'netbeheerder_register',
    titel: 'Eigen netbeheerderregister — netgebied per gemeente',
    bronnaam: 'netbeheerderregister (eigen afgeleide)',
    endpoint: 'data/bewijs/netbeheerders.json',
    vraag: 'lokaal bestand',
    kosten: KOSTEN.BULK_ALLE_GEBIEDEN,
    moment: MOMENT.PER_RAPPORTAGE,
    gemeten: {
      datum: '2026-11-30',
      verzoeken: 0,
      gebieden: 342,
      eenduidig: 311,
      overwegend: 21,
      verdeeld: 10,
      let_op:
        'EEN NETGEBIED IS GEEN GEBIED MAAR EEN VERZAMELING GEMEENTEN, en bij 31 van de 342 ' +
        'gemeenten is die toewijzing niet heel: 21 staan op OVERWEGEND en 10 op VERDEELD. ' +
        'Gemeente 1696 is gemeten op 53,5 % Liander en 46,5 % Stedin. Wie de panden van alle ' +
        '"Liander-gemeenten" optelt, telt die gemeente voluit mee bij Liander én zou haar bij ' +
        'Stedin opnieuw meetellen. Daarom weigert de profielsamenstelling een netgebiedssom ' +
        'zodra er een niet-eenduidige gemeente in zit.',
    },
    licentie: {
      tekst: 'eigen afgeleide; netbeheergebieden Public Domain Mark 1.0 (Stichting Mijnaansluiting.nl), gemeentegrenzen CC BY 4.0 (CBS)',
      waar_gemeten: 'RECHTEN.netbeheerder_register',
    },
    actualisatie: 'per uitgave van het eigen register',
    vult: [],
    vult_overig: ['netbeheerder'],
    kan_niet: ['een som over een netgebied met een verdeelde gemeente'],
  },

  /* ============================================================================
     DRIE ROUTES VOOR DE §16-KENMERKEN — ALLE DRIE LOKAAL, NUL VERZOEKEN
     ----------------------------------------------------------------------------
     §16 vraagt veertien gegevensgroepen in een gebiedsprofiel. Negen daarvan
     zijn een TELLING met een noemer en horen in `VELDEN` van velden.mjs. Vijf
     zijn dat niet: een netbeheerdersnaam, een congestiestand per netvlak en
     richting, een lijst netuitbreidingen, een sectorverdeling en een lijst
     bekendmakingen. Die staan in `KENMERKEN` van kenmerken.mjs en hebben
     dezelfde routeplicht — een kenmerk zonder route is net zo onnavolgbaar als
     een getal zonder route.

     DRIE DINGEN DIE DEZE DRIE ROUTES GEMEEN HEBBEN, en ze zijn de reden dat de
     kenmerken vandaag te vullen zijn terwijl vier TELLINGEN dat niet zijn:

       · zij lezen een bestand dat IN DEZE REPOSITORY of in de genegeerde
         werkmap staat, dus `verzoeken: 0`;
       · zij leveren ALLE gebieden tegelijk, dus de klasse is
         BULK_ALLE_GEBIEDEN en het moment PER_RAPPORTAGE — net als
         `ibis_register` en `netbeheerder_register` hierboven;
       · hun inhoud is door een ANDERE laag gemeten en vastgelegd. De getallen
         hieronder komen uit die bestanden zelf en uit de koppen van de
         modules die ze ophalen; waar een getal niet in deze ronde is gemeten,
         staat dat erbij. Dat is dezelfde vorm als `ahn` hierboven.
     ========================================================================== */

  /* ----------------------------------------------------------------- 13 */
  cbs_bedrijfstakken: {
    id: 'cbs_bedrijfstakken',
    titel: 'CBS 81575NED — vestigingen per bedrijfstak en gemeente, via het eigen register',
    bronnaam: 'CBS (tabel 81575NED, vestigingen per bedrijfstak)',
    endpoint: 'data/bewijs/bedrijfstakken.json',
    vraag: 'lokaal bestand',
    kosten: KOSTEN.BULK_ALLE_GEBIEDEN,
    moment: MOMENT.PER_RAPPORTAGE,
    gemeten: {
      datum: '2026-12-04',
      verzoeken: 0,
      bytes: 1725038,
      bytes_hoe: 'wc -c data/bewijs/bedrijfstakken.json, gemeten 4 december 2026',
      gebieden: 342,
      gebieden_hoe: 'het veld `gemeenten_met_profiel` in dat bestand, nagelezen tegen het aantal sleutels in `per_gemeente`',
      secties: 21,
      periode: '2026JJ00',
      bron_datum: '2026-10-12',
      min_vestigingen_voor_lq: 50,
      let_op:
        'DE LOCATIEQUOTIËNT IS NIET ALTIJD PUBLICEERBAAR. Het register zet per tak '
        + '`lq_publiceerbaar`, en bij minder dan 50 vestigingen staat die op false — een quotiënt '
        + 'over een handvol vestigingen is ruis. Een sectorkenmerk dat die vlag negeert, publiceert '
        + 'een getal dat het register zelf niet wil publiceren. '
        + 'EN HET TOTAAL SLUIT NIET ALTIJD: het bestand draagt per gemeente `totaal_cbs` naast '
        + '`totaal_secties` met `afronding_verschil` ertussen, omdat het CBS per sectie afrondt. '
        + 'Daarom is de noemer van een aandeel het SECTIETOTAAL en niet het CBS-totaal.',
    },
    licentie: {
      tekst: 'CBS — CC BY 4.0',
      url: 'https://creativecommons.org/licenses/by/4.0/',
      waar_gemeten: 'het veld `licentie` in data/bewijs/bedrijfstakken.json; dezelfde aanbieder als 85005NED hierboven',
    },
    actualisatie: 'per jaargang van de tabel; het register draagt bron_datum 2026-10-12 en periode 2026JJ00',
    vult: [],
    vult_overig: ['bedrijfssectoren'],
    kan_niet: ['een sectorverdeling binnen een bedrijventerrein — het register is GEMEENTELIJK'],
  },

  /* ----------------------------------------------------------------- 14 */
  capaciteitskaart_voorraad: {
    id: 'capaciteitskaart_voorraad',
    titel: 'Capaciteitskaart — de werkkopie die de scheduler bijhoudt',
    bronnaam: 'Capaciteitskaart elektriciteitsnet, Netbeheer Nederland',
    endpoint: '.sync/capaciteit/voorraad.json',
    vraag: 'lokale werkkopie; de rapportage haalt NOOIT zelf op',
    kosten: KOSTEN.BULK_ALLE_GEBIEDEN,
    moment: MOMENT.PER_RAPPORTAGE,
    gemeten: {
      datum: '2026-12-04',
      verzoeken: 0,
      /* GEEN EIGEN OMVANGMETING. De werkkopie staat in `.sync/`, die map is
         genegeerd en in deze werkboom niet aanwezig — gemeten met
         `existsSync(voorraadpad())` op 4 december 2026: false. De omvang
         hieronder is daarom NIET door deze laag gemeten maar overgenomen uit
         de kop van scripts/rapport/capaciteit/index.mjs, waar zij op
         30 november 2026 is gemeten. */
      bestanden: 7,
      bestanden_hoe: 'de sleutels van BESTANDEN in scripts/rapport/capaciteit/adapter.mjs, geteld 4 december 2026',
      grootste_bestand: 'congestie_pc6.csv',
      grootste_bestand_bytes: 47032375,
      grootste_bestand_hoe: 'overgenomen uit de kop van scripts/rapport/capaciteit/index.mjs, daar gemeten 2026-11-30; in deze ronde NIET opnieuw gemeten',
      /* `gebieden` is hier het aantal gemeenten waarvoor de koppeling een
         antwoord kan geven, en dat is er precies één per gemeentecode die in
         `congestie_pc6` voorkomt. Zonder voorraad is dat niet te meten, dus
         staat hier de GEMETEN noemer van het gemeenteregister en niet een
         getal over de bron. */
      gebieden: 342,
      gebieden_hoe: 'het aantal gemeenten van jaargang 2026 waarvoor een kenmerk kan worden gevraagd; het aantal gemeenten dat de voorraad WERKELIJK dekt is zonder voorraad niet te meten',
      let_op:
        'EEN GEMEENTE IS GEEN CAPACITEITSGEBIED. `gebiedenVoorGemeente()` geeft een LIJST '
        + 'voedingsgebieden en TenneT-stations en kiest er geen; bij meer dan één staat er geen '
        + 'enkel `gebied`-veld in de uitkomst. Een kenmerk dat daar één kleur van maakt, voegt '
        + 'netvlakken samen en dat verbiedt §17. '
        + 'EN EEN LEGE VOORRAAD IS GEEN GEBIED ZONDER CONGESTIE: zonder werkkopie is de uitkomst '
        + 'ONBEKEND met de reden, nooit "er is ruimte".',
    },
    licentie: {
      tekst: 'geen licentieverklaring bij de bron; de brondata-export wordt door de bron zelf aangeboden voor "nadere analyse"',
      waar_gemeten: 'RECHTEN.capaciteitskaart en PER_GEBRUIKSVORM in scripts/rapport/capaciteit/bron.mjs; in deze ronde niet opnieuw gemeten',
      voorwaarde: 'KLANTRAPPORT staat op TOEGESTAAN en SEO_PAGINA op GEWEIGERD. Een kenmerk uit deze route is dus NOOIT publiek.',
    },
    actualisatie: 'de scheduler hoort dagelijks te verversen; `actualisatie: {dagen: 1}` in integratiebeheer.mjs',
    vult: [],
    vult_overig: ['netcongestie', 'netuitbreidingen'],
    kan_niet: [
      'de aansluitwaarde of het gecontracteerde transportvermogen van een aansluiting',
      'een gemeentelijke congestiekleur — die zou twee netvlakken samenvoegen',
    ],
  },

  /* ----------------------------------------------------------------- 15 */
  initiatievenregister: {
    id: 'initiatievenregister',
    titel: 'Eigen initiatievenregister — bekendmakingen uit het KOOP-repository',
    bronnaam: 'KOOP SRU (officiële publicaties, Gemeenteblad)',
    endpoint: 'data/initiatieven/initiatieven.json',
    vraag: 'lokaal bestand',
    kosten: KOSTEN.BULK_ALLE_GEBIEDEN,
    moment: MOMENT.PER_RAPPORTAGE,
    gemeten: {
      datum: '2026-12-04',
      verzoeken: 0,
      bytes: 28900,
      bytes_hoe: 'wc -c data/initiatieven/initiatieven.json, gemeten 4 december 2026',
      objecten: 10,
      objecten_hoe: 'het veld `opgenomen` in dat bestand, nagelezen tegen de lengte van `initiatieven`',
      /* DIT IS HET GETAL DAT ERTOE DOET en het is met opzet geen 342. Het
         register draagt tien bekendmakingen over ZES gemeenten; voor de andere
         336 is de uitkomst ONBEKEND met de reden, en dat is geen nul. */
      gebieden: 6,
      gebieden_hoe: 'het aantal unieke `locatie.gemeentecode` over de tien opgenomen initiatieven, geteld 4 december 2026',
      geweigerd: 2,
      let_op:
        'EEN LEEG ANTWOORD IS GEEN LEEG GEBIED. `initiatievenVoor()` geeft bij een gemeente zonder '
        + 'treffer status ONBEKEND met de reden dat het register uitsluitend bekendmakingen bevat '
        + 'die wij hebben opgehaald en getoetst. Wie dat als nul leest, beweert dat er in 336 '
        + 'gemeenten niets speelt. '
        + 'EN HET REGISTER WEIGERT ZELF: twee publicaties staan in `geweigerd` omdat hun soort niet '
        + 'uit SOORTEN komt. Die horen niet in een profiel.',
    },
    licentie: {
      tekst: 'CC0 1.0 — officiële publicaties via het KOOP-repository (repository.overheid.nl)',
      waar_gemeten: 'het veld `licentie` in data/initiatieven/initiatieven.json, gelezen 4 december 2026',
      voorwaarde: 'altijd met de publicatie-identificatie en de publicatiedatum erbij, en met een directe link naar de publicatie',
    },
    actualisatie: 'per oogstronde van het eigen register; het bestand draagt versie 1.0.0',
    vult: [],
    vult_overig: ['lokale_initiatieven', 'collectieve_oplossingen'],
    kan_niet: [
      'een uitspraak dat er in een gebied géén initiatief is',
      'een telling van deelnemers of van opgesteld vermogen in een initiatief',
    ],
  },
});

/* ========================================================== DE KOSTENRAMING */
/**
 * Wat kost deze route voor een gebied met `objecten` objecten?
 *
 * Alleen uit GEMETEN eenheden: `bytes_per_object` en `pagina` komen uit
 * ROUTES, en wanneer een route die niet heeft, komt er geen raming uit maar
 * een reden. Een raming die uit lucht komt, is erger dan geen raming: zij
 * wordt in een ontwerpbesluit overgenomen.
 *
 * @param {string} routeId
 * @param {number} objecten
 * @returns {{ok:true, verzoeken:number, bytes:number, hoe:string}|{ok:false, waarom:string}}
 */
export function kostenraming(routeId, objecten) {
  const r = ROUTES[routeId];
  if (!r) return { ok: false, waarom: `'${routeId}' is geen gemeten route` };
  const n = Number(objecten);
  if (!Number.isInteger(n) || n < 0) {
    return { ok: false, waarom: 'het aantal objecten moet een heel getal van nul of meer zijn' };
  }
  const g = r.gemeten || {};

  if (r.kosten === KOSTEN.NIET_BEREIKBAAR) {
    return { ok: false, waarom: `route ${routeId} is gemeten als onbruikbaar: ${g.waarom_niet || 'zie ROUTES'}` };
  }
  if (r.kosten === KOSTEN.TELLING_PER_GEBIED) {
    return {
      ok: true, verzoeken: 1, bytes: g.bytes || 0,
      hoe: `één telling per gebied; ${g.bytes || 0} B gemeten op ${g.datum}`,
    };
  }
  if (r.kosten === KOSTEN.BULK_ALLE_GEBIEDEN) {
    const gebieden = g.gebieden || 0;
    if (!gebieden) return { ok: false, waarom: `route ${routeId} draagt geen gemeten aantal gebieden` };
    return {
      ok: true,
      verzoeken: g.verzoeken ?? 1,
      bytes: g.bytes || 0,
      bytes_toegerekend: Math.round((g.bytes || 0) / gebieden),
      hoe: `één aanroep voor ${gebieden} gebieden; toegerekend ${Math.round((g.bytes || 0) / gebieden)} B per gebied`,
    };
  }
  if (r.kosten === KOSTEN.PER_OBJECT) {
    const perObject = g.bytes_per_object;
    const pagina = g.pagina || null;
    if (!perObject) return { ok: false, waarom: `route ${routeId} draagt geen gemeten bytes per object` };
    if (!pagina) {
      return {
        ok: false,
        waarom:
          `route ${routeId} draagt geen gemeten paginagrootte, dus het aantal verzoeken is niet ` +
          'te ramen. Alleen de bytes zijn bekend: ' + `${perObject} B per object.`,
      };
    }
    return {
      ok: true,
      verzoeken: Math.ceil(n / pagina) + 1,
      bytes: perObject * n,
      hoe:
        `${Math.ceil(n / pagina)} pagina's van ${pagina} plus één telling; ${perObject} B per ` +
        `object, gemeten op ${g.datum}`,
    };
  }
  if (r.kosten === KOSTEN.BULK_EENMALIG) {
    const bytes = g.omvang_geschat?.bytes ?? (g.bestanden || []).reduce((s, b) => s + (b.bytes || 0), 0);
    if (!bytes) return { ok: false, waarom: `route ${routeId} draagt geen gemeten of geschatte omvang` };
    return {
      ok: true,
      verzoeken: g.tegels ? g.tegels + 1 : (g.bestanden || []).length,
      bytes,
      eenmalig: true,
      hoe: g.omvang_geschat?.hoe || 'som van de bestandsgroottes uit de feed',
      waarschuwing: g.omvang_geschat?.waarschuwing || null,
    };
  }
  return { ok: false, waarom: `kostenklasse '${r.kosten}' heeft geen raming` };
}

/**
 * Mag deze route op dit moment worden aangeroepen?
 *
 * DIT IS DE GRENDEL VAN §20. Een route met MOMENT.PROFIELBOUW mag niet tijdens
 * het samenstellen van een rapportage draaien, ook niet "even voor dit ene
 * gebied". Zonder deze functie zou het budget van `bag-aggregatie.mjs` stil
 * opschuiven zodra iemand een dakoppervlak mist.
 */
export function mag(routeId, moment) {
  const r = ROUTES[routeId];
  if (!r) return { ok: false, waarom: `'${routeId}' is geen gemeten route` };
  if (!Object.values(MOMENT).includes(moment)) {
    return { ok: false, waarom: `'${moment}' is geen bekend moment; bekend zijn: ${Object.values(MOMENT).join(', ')}` };
  }
  if (r.moment === MOMENT.NOOIT) {
    return { ok: false, waarom: `route ${routeId} is gemeten als onbruikbaar en mag nergens draaien` };
  }
  const rang = { [MOMENT.PER_RAPPORTAGE]: 1, [MOMENT.PROFIELBOUW]: 2, [MOMENT.PER_UITGAVE]: 3, [MOMENT.NOOIT]: 9 };
  if (rang[moment] < rang[r.moment]) {
    return {
      ok: false,
      waarom:
        `route ${routeId} hoort bij ${r.moment} en wordt hier op ${moment} gevraagd. ` +
        (r.kosten === KOSTEN.PER_OBJECT
          ? 'Deze route schaalt met het aantal objecten in het gebied; per rapportage draaien is ' +
            'precies het budget dat deze ronde niet mag verhogen.'
          : 'Deze route levert alle gebieden tegelijk en hoort dus in de profielbouw.'),
    };
  }
  return { ok: true };
}

/** Elke route die een veld kan vullen, van goedkoop naar duur. */
export function routesVoorVeld(veld) {
  const rang = {
    [KOSTEN.BULK_ALLE_GEBIEDEN]: 1,
    [KOSTEN.TELLING_PER_GEBIED]: 2,
    [KOSTEN.BULK_EENMALIG]: 3,
    [KOSTEN.PER_OBJECT]: 4,
    [KOSTEN.NIET_BEREIKBAAR]: 9,
  };
  return Object.values(ROUTES)
    .filter((r) => (r.vult || []).includes(veld))
    .sort((a, b) => rang[a.kosten] - rang[b.kosten])
    .map((r) => r.id);
}
