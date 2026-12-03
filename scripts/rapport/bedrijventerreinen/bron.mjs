/* ============================================================================
   BEDRIJVENTERREINEN · DE BRON EN HET IBIS-IMPORTCONTRACT
   ----------------------------------------------------------------------------
   §15 eist: "Behoud een volledig voorbereid IBIS-importcontract." §53 eist van
   dat contract negen onderdelen: importcontract, geografische koppeling,
   identificaties, duplicaatcontrole, actualisatie, versiebeheer,
   bedrijventerreinprofielen, rapportages, SEO en Commercial Intelligence.

   Dit bestand is dat contract, en het is GEEN document maar een datastructuur:
   `IMPORTCONTRACT` wordt door `index.mjs` gebruikt om een levering te
   beoordelen, en door `test/contract.test.mjs` om vast te stellen dat hij
   compleet is. Een contract dat alleen in een alinea staat, veroudert zonder
   dat iets rood wordt.

   ══════════════════ DE TOEGANGSSTAND, GEMETEN EN NIET AANGENOMEN ════════════
   De opdrachtformulering van §15 gaat uit van "wanneer IBIS-toegang ontbreekt".
   DAT IS NIET DE GEMETEN STAND, en die correctie hoort hier bovenaan te staan
   in plaats van in een eindrapport.

   GEMETEN OP 3 DECEMBER 2026, met twee read-only verzoeken en geen enkele
   aanvraag:

     1 · `DescribeFeatureType` op WarmteAtlas:IBISbedrijventerreinen
         → HTTP 200, application/gml+xml, 6.697 B.
         De laag draagt 56 attributen, waaronder `the_geom`
         (gml:MultiSurfacePropertyType) en `KERN_NAAM`.
     2 · `GetFeature&count=1` met geometrie
         → HTTP 200, 1.871 B voor één feature. `numberMatched` = 3.744,
         `crs` = urn:ogc:def:crs:EPSG::28992 (RD). De geometrie van de eerste
         feature is een MultiPolygon met één ring van 10 punten.

   De ATTRIBUUTkant is daarna één keer in bulk opgehaald en staat in
   `data/bedrijventerreinen/ibis-kenmerken.json`: 37 attributen over 3.646
   terreinen in 338 gemeenten, antwoord 3.165.493 B. Die telling is gelijk aan
   het bestaande `data/bewijs/bedrijventerreinen.json` (3.646 terreinen, 338
   gemeenten, 88 overgeslagen zonder gemeentesleutel, 10 buiten het register),
   en dat is de kruiscontrole: twee onafhankelijke ophalingen van dezelfde laag
   geven hetzelfde aantal.

   WAT DUS WÉL ONTBREEKT, en daar gaat dit contract over:
     · DE GEOMETRIE. `the_geom` is in de bron aanwezig en is niet geïmporteerd.
       Ondergrens van de omvang: 3.744 × 1.871 B ≈ 7,0 MB, en de gemeten
       feature is met tien punten een van de eenvoudigste vormen in de laag.
       Zonder geometrie bestaat er geen pandtelling, geen dakoppervlak en geen
       bouwjaarverdeling BINNEN een terrein — zie `velden.mjs`.
     · EEN RECHTSTREEKSE LEVERING VAN IBIS/IPO. Er is geen afspraak, geen
       account en geen sleutel. ER IS OOK GEEN AANVRAAG GEDAAN: §5 van de
       opdracht verbiedt externe aanvraagmails, en dit contract is de
       voorbereiding daarvan en niet de uitvoering.
     · DE BETEKENIS VAN DE CODELIJSTEN. `WLOC_TYPE` draagt gemeten 20
       verschillende waarden (B, B1…B8, C, C1…C5, A, X, 'B/C1', 'ONBEKEND',
       leeg), `OORZ_OUD` acht, `EXT_BEREIK` vijf. In deze repository staat
       GEEN codeboek dat zegt wat die letters betekenen. De waarde is dus een
       feit en de betekenis ontbreekt; dit contract vraagt het codeboek op als
       onderdeel van een levering.
   ========================================================================== */
import { RECHTEN, HERKOMST, STATUS } from '../bronnen.mjs';

/** De naam waaronder `licentiepoort.mjs` deze bron moet herkennen. */
export const BRONNAAM = 'IBIS Bedrijventerreinen (Interprovinciaal Overleg)';

/** De route in `gebiedsprofielen/bronmeting.mjs` die deze bron al draagt. */
export const ROUTE = 'ibis_register';

/** De twee bestanden die deze laag leest. Padliteralen: zie `codelezer.mjs`. */
export const KENMERKENPAD = 'data/bedrijventerreinen/ibis-kenmerken.json';
export const BEWIJSPAD = 'data/bewijs/bedrijventerreinen.json';

/* ============================================================================
   DE ZESENVIJFTIG ATTRIBUTEN, EN WAT WIJ ERMEE DOEN
   ----------------------------------------------------------------------------
   Gemeten met DescribeFeatureType. `naar` is de registerveldnaam waaronder het
   attribuut in `ibis-kenmerken.json` terechtkomt; `null` betekent: gemeten,
   bewust niet overgenomen, met de reden erbij.

   DIT IS DE AFBEELDING DIE §53 'IMPORTCONTRACT' NOEMT. Een levering die een
   attribuut anders spelt, botst hier zichtbaar in plaats van stil een leeg
   veld op te leveren.
   ========================================================================== */
export const ATTRIBUTEN = Object.freeze([
  Object.freeze({ bron: 'the_geom', type: 'gml:MultiSurfacePropertyType', naar: null, waarom: 'de terreingrens. NIET geïmporteerd: ondergrens 3.744 × 1.871 B ≈ 7,0 MB. Dit is het enige attribuut dat een pandtelling binnen een terrein mogelijk maakt.' }),
  Object.freeze({ bron: 'PK_UID', type: 'xsd:int', naar: null, waarom: 'interne tabelsleutel van de GeoServer-uitgave, geen identiteit van het terrein' }),
  Object.freeze({ bron: 'RIN_NUMMER', type: 'xsd:string', naar: 'rin', sleutel: true }),
  Object.freeze({ bron: 'JAAR', type: 'xsd:int', naar: 'jaar', verplicht: true }),
  Object.freeze({ bron: 'PLAN_NAAM', type: 'xsd:string', naar: 'naam', verplicht: true }),
  Object.freeze({ bron: 'KERN_NAAM', type: 'xsd:string', naar: 'kern_naam' }),
  Object.freeze({ bron: 'PLAN_FASE', type: 'xsd:string', naar: 'plan_fase' }),
  Object.freeze({ bron: 'STATUS', type: 'xsd:string', naar: 'status' }),
  Object.freeze({ bron: 'TER_BEHEER', type: 'xsd:string', naar: 'terreinbeheer' }),
  Object.freeze({ bron: 'GEG_BEHEER', type: 'xsd:string', naar: 'gegevensbeheer' }),
  Object.freeze({ bron: 'VOL', type: 'xsd:string', naar: 'vol' }),
  Object.freeze({ bron: 'HA_BRUTO', type: 'xsd:double', naar: 'ha_bruto' }),
  Object.freeze({ bron: 'HA_NETTO', type: 'xsd:double', naar: 'ha_netto' }),
  Object.freeze({ bron: 'HA_UITGEG', type: 'xsd:double', naar: 'ha_uitgegeven' }),
  Object.freeze({ bron: 'HA_UIT_HJR', type: 'xsd:double', naar: null, waarom: 'uitgifte in het huidige jaar; een jaarmutatie en geen voorraad' }),
  Object.freeze({ bron: 'HA_TKPGEM', type: 'xsd:double', naar: null, waarom: 'teruggekocht door de gemeente; niet nodig voor §15' }),
  Object.freeze({ bron: 'HA_UITGEM', type: 'xsd:double', naar: null, waarom: 'uitgegeven door de gemeente; de totalen staan in HA_UITGEG' }),
  Object.freeze({ bron: 'HA_UITPAR', type: 'xsd:double', naar: null, waarom: 'uitgegeven door particulieren; idem' }),
  Object.freeze({ bron: 'HA_TUITGEM', type: 'xsd:double', naar: null, waarom: 'terstond uitgeefbaar bij de gemeente; het totaal staat in HA_TOTTUIT' }),
  Object.freeze({ bron: 'HA_TUITPAR', type: 'xsd:double', naar: null, waarom: 'terstond uitgeefbaar bij particulieren; idem' }),
  Object.freeze({ bron: 'HA_TOTTUIT', type: 'xsd:double', naar: 'ha_uitgeefbaar' }),
  Object.freeze({ bron: 'HA_NTUITGM', type: 'xsd:double', naar: null, waarom: 'niet terstond uitgeefbaar bij de gemeente; een planvoorraad en geen huidige voorraad' }),
  Object.freeze({ bron: 'HA_NTUITPR', type: 'xsd:double', naar: null, waarom: 'idem, particulier' }),
  Object.freeze({ bron: 'JR_NTUITGB', type: 'xsd:double', naar: null, waarom: 'jaar waarin niet-terstond uitgeefbaar vrijkomt; planinformatie' }),
  Object.freeze({ bron: 'beoogdJaar', type: 'xsd:int', naar: null, waarom: 'beoogd jaar van uitgifte; planinformatie' }),
  Object.freeze({ bron: 'HA_GRUITDL', type: 'xsd:double', naar: null, waarom: 'grootste uitgeefbare deel; een vormkenmerk zonder §15-veld' }),
  Object.freeze({ bron: 'OPMER_JAAR', type: 'xsd:string', naar: 'opmerking_jaar', waarom: 'vrije tekst waarin de bron zelf zijn peildatum noemt — 560 van 3.646 terreinen dragen hem' }),
  Object.freeze({ bron: 'MN_VPRIJS', type: 'xsd:double', naar: null, waarom: 'grondprijs. NIET overnemen: een prijs uit een derde bron in een Vibe-document is een prijsuitspraak die wij niet kunnen onderbouwen (§55).' }),
  Object.freeze({ bron: 'MX_VPRIJS', type: 'xsd:double', naar: null, waarom: 'idem' }),
  Object.freeze({ bron: 'MN_EPRIJS', type: 'xsd:double', naar: null, waarom: 'idem' }),
  Object.freeze({ bron: 'MX_EPRIJS', type: 'xsd:string', naar: null, waarom: 'idem. LET OP: dit veld is in de bron een string terwijl de drie andere prijsvelden double zijn.' }),
  Object.freeze({ bron: 'START_JAAR', type: 'xsd:string', naar: 'start_jaar', waarom: 'het startjaar van het TERREIN, niet het bouwjaar van de panden erop' }),
  Object.freeze({ bron: 'MILIEUZONE', type: 'xsd:string', naar: 'milieuzone' }),
  Object.freeze({ bron: 'WLOC_TYPE', type: 'xsd:string', naar: 'type' }),
  Object.freeze({ bron: 'MAX_MILIEU', type: 'xsd:string', naar: 'max_milieucategorie' }),
  Object.freeze({ bron: 'EXT_BEREIK', type: 'xsd:string', naar: 'externe_bereikbaarheid' }),
  Object.freeze({ bron: 'PARKEER', type: 'xsd:string', naar: 'parkeren' }),
  Object.freeze({ bron: 'PARK_MGT', type: 'xsd:string', naar: 'parkmanagement' }),
  Object.freeze({ bron: 'SPOOR_ONTS', type: 'xsd:string', naar: 'spoorontsluiting' }),
  Object.freeze({ bron: 'WATER_ONTS', type: 'xsd:string', naar: 'waterontsluiting' }),
  Object.freeze({ bron: 'VEROUDERD', type: 'xsd:string', naar: 'verouderd' }),
  Object.freeze({ bron: 'OORZ_OUD', type: 'xsd:string', naar: 'oorzaak_veroudering' }),
  Object.freeze({ bron: 'HA_BRTOUD', type: 'xsd:double', naar: 'ha_bruto_verouderd' }),
  Object.freeze({ bron: 'HSTRC_PLAN', type: 'xsd:string', naar: null, waarom: 'historisch herstructureringsplan; de hectares per vorm staan al in HA_FACELFT en volgende' }),
  Object.freeze({ bron: 'HSTRC_FASE', type: 'xsd:string', naar: null, waarom: 'idem' }),
  Object.freeze({ bron: 'HA_FACELFT', type: 'xsd:double', naar: 'ha_facelift' }),
  Object.freeze({ bron: 'HA_REVITAL', type: 'xsd:double', naar: 'ha_revitalisering' }),
  Object.freeze({ bron: 'HA_ZREVIT', type: 'xsd:double', naar: 'ha_zware_revitalisering' }),
  Object.freeze({ bron: 'HA_HERPROF', type: 'xsd:double', naar: 'ha_herprofilering' }),
  Object.freeze({ bron: 'HA_TRANSF', type: 'xsd:double', naar: 'ha_transformatie' }),
  Object.freeze({ bron: 'GEM_CODES', type: 'xsd:string', naar: 'gem_codes', sleutel: true, verplicht: true }),
  Object.freeze({ bron: 'GEM_NAMEN', type: 'xsd:string', naar: 'gem_namen' }),
  Object.freeze({ bron: 'PROV_CODES', type: 'xsd:string', naar: 'prov_codes' }),
  Object.freeze({ bron: 'PROV_NAMEN', type: 'xsd:string', naar: 'prov_namen', waarom: "gemeten inconsistent gespeld; `haal-bewijs.mjs` leidt de provincie daarom af uit het eigen register. Deze laag doet dat ook — zie `gemeente()` in index.mjs." }),
  Object.freeze({ bron: 'COROPCODES', type: 'xsd:string', naar: 'coropcodes' }),
  Object.freeze({ bron: 'COROPNAMEN', type: 'xsd:string', naar: 'coropnamen' }),
]);

/* ============================================================================
   DE GEMETEN VALLEN IN DEZE BRON
   ----------------------------------------------------------------------------
   Elke val hieronder is op 3 december 2026 geteld in de 3.646 terreinen van
   `ibis-kenmerken.json`. Zij staan hier en niet in een opmerking, omdat
   `index.mjs` ze één voor één moet afvangen en `test/index.test.mjs` moet
   kunnen vaststellen dat hij dat doet.
   ========================================================================== */
export const VALLEN = Object.freeze([
  Object.freeze({
    code: 'V1',
    wat: 'de kolomverschuiving bij 277 terreinen',
    gemeten: '277 terreinen (alle peiljaar 2024) dragen STATUS leeg en PLAN_FASE = "GEACCORDEERD" — een statuswaarde in een fasekolom. In diezelfde groep staat GEG_BEHEER op "Ja" in plaats van op een provincienaam.',
    gevolg: 'status, plan_fase en gegevensbeheer zijn voor die 277 terreinen ONBETROUWBAAR en worden niet letterlijk gelezen.',
  }),
  Object.freeze({
    code: 'V2',
    wat: 'onmogelijke startjaren',
    gemeten: 'start_jaar loopt van 2 tot 2028; 24 terreinen dragen een waarde buiten 1800–2060 (gemeten waarden 0, 2 en 1700).',
    gevolg: 'een startjaar buiten 1800–2060 vervalt met die reden in plaats van als jaartal door te reizen.',
  }),
  Object.freeze({
    code: 'V3',
    wat: 'de hoofdletters in KERN_NAAM en GEM_NAMEN',
    gemeten: '2.603 van de 3.641 gevulde kern_naam-waarden staan volledig in hoofdletters (308 van peiljaar 2022, 2.295 van 2024); 2.154 gem_namen ook.',
    gevolg: 'de waarde is een feit en wordt niet stil omgezet. Nederlandse plaatsnamen verdragen geen machinale titelzetting ("\'s-Hertogenbosch", "Oud-Beijerland"), dus het veld draagt een weergavevoorbehoud.',
  }),
  Object.freeze({
    code: 'V4',
    wat: 'GM0000 als gemeentesleutel',
    gemeten: '88 features dragen GEM_CODES = "GM0000" en 10 een gemeentecode buiten data/geo/gemeenten.json. 3.646 van de 3.744 features blijven over.',
    gevolg: "dezelfde sleutelregel als `scripts/seo/haal-bewijs.mjs`, letterlijk gelijk gehouden: zonder bruikbare sleutel komt een terrein niet in het register.",
  }),
  Object.freeze({
    code: 'V5',
    wat: 'twee peiljaren in één laag',
    gemeten: '311 terreinen uit 2022 en 3.335 uit 2024.',
    gevolg: 'het peiljaar reist per terrein mee. RECHTEN.ibis draagt de voorwaarde "altijd met het peiljaar erbij".',
  }),
  Object.freeze({
    code: 'V6',
    wat: 'netto nul terwijl bruto gevuld is',
    gemeten: '14 terreinen dragen ha_netto = 0 met een gevulde ha_bruto.',
    gevolg: "sorteren en vergelijken gebruiken `ha_netto || ha_bruto`, niet `??`: IBIS schrijft onbekend als 0 en dan valt `??` niet terug. Deze val is in `haal-bewijs.mjs` gemeten (NOORDERDOKKEN EO, Terneuzen) en wordt hier niet opnieuw gemaakt.",
  }),
  Object.freeze({
    code: 'V7',
    wat: 'codelijsten zonder codeboek',
    gemeten:
      'het aantal verschillende waarden, de lege waarde niet meegerekend: WLOC_TYPE 19 (waaronder '
      + '"B/C1" en de letterlijke tekst "ONBEKEND"), SPOOR_ONTS 8, MAX_MILIEU 8, OORZ_OUD 7, '
      + 'WATER_ONTS 7, EXT_BEREIK 4, PARKEER 3. Twee velden dragen dezelfde letter in twee kasten: '
      + 'OORZ_OUD en SPOOR_ONTS hebben elk één "x" naast hun "X".',
    gevolg: 'de waarde is een feit, de BETEKENIS ontbreekt. Geen enkele letter wordt in woorden omgezet zolang er geen codeboek is; het staat als leveringseis in het importcontract.',
  }),
  Object.freeze({
    code: 'V8',
    wat: 'geen postcode en geen adres',
    gemeten: 'geen van de 56 attributen draagt een postcode, een adres of een coördinaat.',
    gevolg: 'de capaciteitskaart is per PC6 gesleuteld en kan dus NIET op een terrein worden gelegd. Een terrein krijgt uitsluitend de GEMEENTEstand, en die is per definitie meerduidig — zie `velden.mjs`, veld `congestiegebieden`.',
  }),
]);

/* ============================================================================
   HET IMPORTCONTRACT
   ========================================================================== */
export const IMPORTCONTRACT = Object.freeze({
  versie: '1.0.0',
  opgesteld: '2026-12-03',
  bron: BRONNAAM,
  aanbieder: 'Interprovinciaal Overleg (IPO), uitgegeven via de WarmteAtlas-WFS van RVO',
  kanaal: {
    soort: 'WFS 2.0.0 (GeoServer)',
    endpoint: 'https://www.warmteatlas.nl/geoserver/WarmteAtlas/wfs',
    typenaam: 'WarmteAtlas:IBISbedrijventerreinen',
    uitvoer: 'application/json (GeoJSON)',
    crs: 'urn:ogc:def:crs:EPSG::28992',
    paging: 'niet nodig; de dienst gaf numberMatched 3.744 in één antwoord',
  },

  /* ---------------------------------------------------------- 1 · TOEGANG */
  toegang: Object.freeze({
    /* DEZE VIER REGELS ZIJN DE KERN. Het contract mag niet beweren dat er geen
       toegang is — gemeten is er WEL toegang tot de attribuutkant — en het mag
       ook niet beweren dat de import compleet is. */
    attribuutkant: STATUS.GEMETEN,
    attribuutkant_waarom:
      'twee read-only verzoeken op 3 december 2026 gaven HTTP 200: DescribeFeatureType (6.697 B, '
      + '56 attributen) en GetFeature count=1 (1.871 B). De bulkoogst van 37 attributen over '
      + '3.646 terreinen staat in data/bedrijventerreinen/ibis-kenmerken.json.',
    geometrie: STATUS.ONBEKEND,
    geometrie_waarom:
      '`the_geom` bestaat in de bron (gml:MultiSurfacePropertyType, EPSG:28992) en is NIET '
      + 'geïmporteerd. Ondergrens van de omvang: 3.744 × 1.871 B ≈ 7,0 MB, gemeten op een feature '
      + 'met één ring van 10 punten. Een geometrieoogst is een beslissing over de repogrootte en '
      + 'hoort bij de hoofdsessie.',
    rechtstreekse_levering: STATUS.ONBEKEND,
    rechtstreekse_levering_waarom:
      'er is geen afspraak, geen account en geen sleutel bij IBIS of IPO, en er is in deze ronde '
      + 'GEEN aanvraag gedaan: §5 van de opdracht verbiedt externe aanvraagmails. Dit contract is '
      + 'de voorbereiding van zo’n aanvraag en niet de uitvoering ervan.',
    codeboek: STATUS.ONBEKEND,
    codeboek_waarom:
      'de betekenis van WLOC_TYPE, OORZ_OUD, EXT_BEREIK, SPOOR_ONTS, WATER_ONTS, PARKEER en '
      + 'MAX_MILIEU staat niet in deze repository. Zie val V7.',
  }),

  /* ------------------------------------------------------------ 2 · RECHT */
  recht: Object.freeze({
    sleutel: 'ibis',
    positie: RECHTEN.ibis,
    waar: 'RECHTEN.ibis in scripts/rapport/bronnen.mjs — de enige plek waar dit recht staat',
    credit_verplicht: true,
    voorwaarde: RECHTEN.ibis.voorwaarde,
    niet_overnemen: ['MN_VPRIJS', 'MX_VPRIJS', 'MN_EPRIJS', 'MX_EPRIJS'],
    niet_overnemen_waarom:
      'de grondprijzen uit deze bron zijn geen Vibe-prijzen. §55 scheidt vijf prijsklassen en een '
      + 'prijs van een derde hoort in geen enkele daarvan; hij komt dus in geen enkel document.',
  }),

  /* --------------------------------------------------- 3 · IDENTIFICATIES */
  identificatie: Object.freeze({
    terrein: Object.freeze({
      veld: 'RIN_NUMMER',
      stelsel: 'IBIS_RIN',
      waar: "SOORTEN.bedrijventerrein in scripts/rapport/gebieden/stelsels.mjs, stelsel IBIS_RIN",
      gemeten_uniek: 3646,
      gemeten_van: 3646,
      let_op:
        'een RIN is géén gemeentecode. `herkenCode()` in stelsels.mjs meldt dat 1.100 RIN-waarden '
        + 'vier cijfers lang zijn en 20 daarvan ook een geldige gemeentecode vormen; de soort moet '
        + 'dus worden meegegeven en kan niet uit de code worden geraden.',
    }),
    gemeente: Object.freeze({
      veld: 'GEM_CODES',
      stelsel: 'CBS_STATCODE',
      sleutelregel: "GEM_CODES zonder het voorvoegsel 'GM'; GM0000 is geen gemeente",
      gevalideerd_tegen: 'data/geo/gemeenten.json (342 gemeenten)',
    }),
  }),

  /* ------------------------------------------- 4 · GEOGRAFISCHE KOPPELING */
  geografische_koppeling: Object.freeze({
    nu: 'via de gemeentecode uit GEM_CODES. Gemeten: alle 338 gemeenten met een terrein staan in data/geo/gemeenten.json.',
    provincie:
      'NIET uit PROV_NAMEN. Dat veld is gemeten inconsistent gespeld; de provincie komt uit het '
      + 'eigen gemeenteregister, net als in scripts/seo/haal-bewijs.mjs.',
    ouderketen: 'bedrijventerrein → gemeente → provincie → land, via ouderVan() in gebieden/entiteiten.mjs. Een RIN draagt geen gemeentecode, dus de gemeente MOET worden meegegeven.',
    wat_pas_met_geometrie_kan: Object.freeze([
      'een pandtelling binnen het terrein (BAG WFS resultType=hits op de terreinpolygoon)',
      'dakoppervlak en dakvlakken binnen het terrein (3DBAG per pand)',
      'een bouwjaarverdeling van de panden binnen het terrein',
      'een terrein dat over een gemeentegrens loopt, zichtbaar maken',
      'een PC6-koppeling en daarmee de capaciteitskaart op terreinniveau',
    ]),
  }),

  /* ----------------------------------------------- 5 · DUPLICAATCONTROLE */
  duplicaatcontrole: Object.freeze({
    sleutel: 'RIN_NUMMER',
    regel: 'één RIN komt één keer in het register. Een tweede voorkomen is een botsing en geen update.',
    gemeten: 'geen botsingen: 3.646 unieke RIN-waarden over 3.646 terreinen.',
    naam_is_geen_sleutel:
      'gemeten 3.595 unieke namen over 3.646 terreinen — er zijn dus terreinen met dezelfde naam. '
      + 'Ontdubbelen op naam zou 51 terreinen laten verdwijnen.',
    peiljaar_is_geen_jaargang:
      'twee terreinen met hetzelfde RIN en een ander peiljaar zouden twee versies van één terrein '
      + 'zijn. Die komen in deze laag niet voor; zou een levering ze wel leveren, dan is dat een '
      + 'VERSIE en geen duplicaat, en dan moet `versiebeheer` hieronder beslissen welke geldt.',
  }),

  /* ---------------------------------- 6 · ACTUALISATIE EN VERSIEBEHEER */
  actualisatie: Object.freeze({
    ritme: 'per IBIS-uitgave. De huidige laag mengt peiljaar 2022 (311) en 2024 (3.335).',
    hoe_te_zien: 'het veld JAAR per terrein, en OPMER_JAAR bij 560 terreinen in vrije tekst.',
    houdbaarheid: 'niet in dagen uit te drukken: een terrein uit 2022 is geen verouderde meting maar een meting over 2022.',
  }),
  versiebeheer: Object.freeze({
    dataversie: 'de inhoudshash van het register, via inhoudshash() in scripts/rapport/actualisatie.mjs — dezelfde functie die de gebiedsprofielen gebruiken.',
    regel: 'een nieuwe levering vervangt het register alleen in zijn geheel. Een half vervangen register draagt twee peilmomenten zonder dat iets het zegt.',
    bij_een_nieuwer_peiljaar: 'het nieuwste peiljaar per RIN geldt, en het oude peiljaar blijft in de uitkomst staan als `vorig_peiljaar` zodat een verschil zichtbaar is in plaats van weg.',
  }),

  /* ------------------------------------------ 7 · GEDEELTELIJKE LEVERING */
  /* DIT IS DE VRAAG DIE §15 LETTERLIJK STELT: "Blokkeer niet de gehele
     bedrijventerreinfunctionaliteit vanwege één ontbrekende dataset." Het
     antwoord is een regel per klasse en niet een houding. */
  gedeeltelijke_levering: Object.freeze({
    regel:
      'een levering wordt per ATTRIBUUT beoordeeld en niet als geheel. Een ontbrekend attribuut '
      + 'laat zijn veld vervallen met de reden; de overige velden blijven staan.',
    harde_eis: Object.freeze(['RIN_NUMMER', 'GEM_CODES', 'PLAN_NAAM', 'JAAR']),
    harde_eis_waarom:
      'zonder RIN is er geen identiteit, zonder GEM_CODES geen gebiedskoppeling, zonder PLAN_NAAM '
      + 'geen leesbaar terrein en zonder JAAR geen peiljaar — en RECHTEN.ibis eist het peiljaar. '
      + 'Een levering zonder een van deze vier wordt in zijn geheel geweigerd, want zij levert '
      + 'rijen op die aan niets te hangen zijn.',
    zachte_eis_gevolg:
      'elk ander ontbrekend attribuut laat precies de velden vervallen die eraan hangen, met de '
      + 'naam van het attribuut in de reden. Zie VELDBRON in velden.mjs.',
    bij_minder_rijen:
      'een levering met minder terreinen dan het huidige register (3.646) wordt NIET stil '
      + 'doorgevoerd: minder rijen is óf een herindeling óf een halve levering, en dat verschil '
      + 'moet een mens zien.',
  }),

  /* ----------------------------------------------------- 8 · DE AFNEMERS */
  /* §53 eist dat het contract zegt wie eraan hangt. Elk pad hieronder is in
     deze sessie gemeten; `test/contract.test.mjs` controleert dat ze bestaan. */
  afnemers: Object.freeze([
    Object.freeze({ wat: 'bedrijventerreinprofielen', waar: 'scripts/rapport/bedrijventerreinen/index.mjs' }),
    Object.freeze({ wat: 'gebiedsprofielen', waar: 'scripts/rapport/gebiedsprofielen/profiel.mjs', hoe: 'metingen.terreinen → de vier terreinvelden in velden.mjs' }),
    Object.freeze({ wat: 'gebiedsentiteiten', waar: 'scripts/rapport/gebieden/entiteiten.mjs', hoe: 'uitIbisTerrein()' }),
    Object.freeze({ wat: 'rapportages', waar: 'scripts/rapport/gebiedsprofielen/profiel.mjs', hoe: 'voorRapportage()' }),
    Object.freeze({ wat: 'SEO', waar: 'scripts/seo/pseo/entiteiten.mjs', hoe: 'bedrijventerreinen(), familie `bedrijventerrein`' }),
    Object.freeze({ wat: 'Authority', waar: 'scripts/authority/producten/gemeenteprofielen.mjs', hoe: 'terreinen_aantal en het oppervlak per gemeente' }),
    Object.freeze({ wat: 'Commercial Intelligence', waar: 'scripts/rapport/bedrijventerreinen/index.mjs', hoe: 'collectieve_kansen en relevante_energieoplossingen' }),
  ]),

  /* ------------------------------------- 9 · WAT EEN LEVERING MOET BRENGEN */
  leveringseisen: Object.freeze([
    'de 56 attributen met hun namen en typen zoals DescribeFeatureType ze op 3 december 2026 gaf, of een verschillijst',
    'het attribuut dat de geometrie draagt, mét zijn naam en CRS — deze laag raadt geen geometrieveld',
    'het codeboek bij WLOC_TYPE, OORZ_OUD, EXT_BEREIK, SPOOR_ONTS, WATER_ONTS, PARKEER en MAX_MILIEU',
    'het peiljaar per terrein, want RECHTEN.ibis maakt daar een voorwaarde van',
    'een verklaring bij de 88 features met GEM_CODES = GM0000: ligt dat terrein in meer gemeenten, in geen, of is het een invoerfout',
    'een verklaring bij de 277 terreinen waar STATUS leeg is en PLAN_FASE een statuswaarde draagt (val V1)',
    'een licentieverklaring op het endpoint zelf; nu rust de CC-0 uitsluitend op het registerrecord op data.overheid.nl',
  ]),
});

/** De herkomstklasse die bij een rechtstreeks overgenomen IBIS-waarde hoort. */
export const HERKOMST_IBIS = HERKOMST.VASTGESTELD_FEIT;

/**
 * Beoordeelt een levering tegen het contract.
 *
 * Geeft GEEN boolean: een levering is zelden helemaal goed of helemaal fout, en
 * §15 verbiedt juist het blokkeren van alles op één ontbrekende dataset. De
 * uitkomst zegt daarom of de levering bruikbaar is ÉN welke attributen eraan
 * ontbreken, met per attribuut de velden die daardoor vervallen.
 *
 * @param {string[]} geleverdeAttributen de attribuutnamen zoals de bron ze spelt
 * @returns {{bruikbaar:boolean, waarom:string|null, ontbreekt:string[], onbekend:string[]}}
 */
export function beoordeelLevering(geleverdeAttributen) {
  const geleverd = new Set((geleverdeAttributen || []).map((a) => String(a)));
  const hard = IMPORTCONTRACT.gedeeltelijke_levering.harde_eis.filter((a) => !geleverd.has(a));
  const bekend = new Set(ATTRIBUTEN.map((a) => a.bron));
  const gewenst = ATTRIBUTEN.filter((a) => a.naar).map((a) => a.bron);
  const ontbreekt = gewenst.filter((a) => !geleverd.has(a));
  const onbekend = [...geleverd].filter((a) => !bekend.has(a));
  if (hard.length) {
    return {
      bruikbaar: false,
      waarom:
        `deze levering mist ${hard.join(', ')}. ${IMPORTCONTRACT.gedeeltelijke_levering.harde_eis_waarom}`,
      ontbreekt,
      onbekend,
    };
  }
  return { bruikbaar: true, waarom: null, ontbreekt, onbekend };
}
