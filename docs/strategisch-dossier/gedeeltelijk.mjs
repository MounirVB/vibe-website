/* ============================================================================
   §5 — WAAROM ELK GEDEELTELIJK REQUIREMENT GEDEELTELIJK IS
   ----------------------------------------------------------------------------
   §5 van de Mandatory Completion Order vraagt de gedeeltelijke requirements af
   te maken, en onderscheid te maken tussen zes redenen waarom er iets ontbreekt:

     ontbrekende implementatie · ontbrekende integratie · ontbrekende acceptatie
     ontbrekende testdekking · ontbrekende externe toegang · ontbrekende
     juridische toestemming

   Dat onderscheid is de hele opdracht van deze module. Zonder hem leest
   "21 gedeeltelijk" als één hoop werk, terwijl de helft wacht op iets wat hier
   niet te maken is — een sleutel, een dataset, een besluit — en de andere helft
   een avond werk is.

   ──────────────────── TWEE DINGEN DIE DEZE MODULE NIET DOET ──────────────────
   1. ZIJ VERHOOGT GEEN ENKELE STATUS. §5 verbiedt een gunstiger status zonder
      aantoonbaar bewijs, en een classificatie is geen bewijs. Een requirement
      gaat omhoog door de reparatie en de meting die erbij hoort — zoals NET-01
      op 4 december, met een eigen toets erbij — en niet doordat hier een reden
      naast komt te staan.

   2. ZIJ VERZINT GEEN GROND. Per requirement staat `gemeten_in_deze_sessie`:
      `true` als ik de grond op 4 december 2026 zelf heb nagemeten, `false` als
      hij uit het bewijsveld van het register komt. Dat onderscheid staat er
      omdat NET-01 liet zien dat een bewijsveld kan verouderen: het zei
      "Opvolging en SEO nog niet" terwijl beide al gekoppeld waren. Een
      classificatie die op zo'n veld rust, erft die veroudering — en dan hoort
      de lezer te weten dat dat de bron is.

   Draaien: node docs/strategisch-dossier/gedeeltelijk.mjs [--json]
   ========================================================================== */

import { fileURLToPath } from 'node:url';

/** De zes redenen van §5, elk met wie hem kan wegnemen. */
export const REDENEN = {
  IMPLEMENTATIE: {
    sleutel: 'IMPLEMENTATIE',
    wat: 'de code bestaat nog niet',
    door: 'zelf uitvoerbaar',
    zelf: true,
  },
  INTEGRATIE: {
    sleutel: 'INTEGRATIE',
    wat: 'de code bestaat en is nog niet op zijn afnemer aangesloten',
    door: 'zelf uitvoerbaar',
    zelf: true,
  },
  ACCEPTATIE: {
    sleutel: 'ACCEPTATIE',
    wat: 'de code werkt en is nog niet aantoonbaar geaccepteerd',
    door: 'zelf uitvoerbaar',
    zelf: true,
  },
  TESTDEKKING: {
    sleutel: 'TESTDEKKING',
    wat: 'de code werkt en niets meet het',
    door: 'zelf uitvoerbaar',
    zelf: true,
  },
  EXTERNE_TOEGANG: {
    sleutel: 'EXTERNE_TOEGANG',
    wat: 'er is een sleutel, dataset of dienst nodig die hier niet is',
    door: 'directie of houder van de bron',
    zelf: false,
  },
  JURIDISCHE_TOESTEMMING: {
    sleutel: 'JURIDISCHE_TOESTEMMING',
    wat: 'het gebruiksrecht of de grondslag ontbreekt',
    door: 'directie',
    zelf: false,
  },
  ONTWERPBESLUIT: {
    /* DE ZEVENDE, en zij staat er omdat de zes van §5 haar niet dekken. Zij is
       ingevoerd voor een keuze waarvan de IMPLEMENTATIE afhangt: niet een
       ontbrekende implementatie, niet een ontbrekende externe toegang. Hem
       onder een van de zes schuiven zou de lezer laten denken dat er code te
       schrijven is.

       HET VOORBEELD WAARVOOR ZIJ IS GEMAAKT, IS VERVALLEN. Dat was CAP-01: "of
       de gebruiksrechten per toepassing gescheiden moeten worden". Nagemeten op
       5 december 2026 — die scheiding bestond al en werkt — dus droeg dit vak
       een keuze die niemand te maken had. CAP-01 staat sinds die dag op
       LOKAAL_OPERATIONEEL. De reden blijft hier staan omdat het onderscheid
       zelf nog nodig is zodra er wél een keuze onder een gat ligt.

       EN DAT IS GEBEURD, dus de slotzin "zij staat nu op nul posten" die hier
       stond, was al onjuist op het moment dat zij werd geschreven: RPT-02 droeg
       haar toen al. Op 5 december 2026 kwam PROD-06 erbij, en op 6 december is
       die weer vervallen: §59 miste drie onderdelen die alle drie een
       uitrolbesluit heetten te vragen, en van alle drie is die grond nagemeten
       onjuist gebleken — twee waren draaiende instellingen, de derde was een
       literal in de poort zelf. Het AANTAL hoort niet in dit commentaar: het
       staat in `per_reden` en verandert met elke ronde. Wat hier hoort te staan
       is waaróm de zevende reden bestaat. */
    sleutel: 'ONTWERPBESLUIT',
    wat: 'er is een keuze te maken waarvan de implementatie afhangt',
    door: 'directie',
    zelf: false,
  },
};

/**
 * De classificatie per gedeeltelijk requirement.
 *
 * `grond` is wat er feitelijk ontbreekt, in de scherpste vorm die ik heb.
 * `gemeten_in_deze_sessie` zegt of ik dat op 4 december 2026 zelf heb nagemeten.
 */
export const CLASSIFICATIE = {
  'DATA-02': {
    reden: null,
    grond: 'VERVALLEN op 5 december 2026: dit requirement staat sinds die dag op '
      + 'LOKAAL_OPERATIONEEL. Alle TIEN entiteitssoorten van §14 staan in SOORTEN met een in die '
      + 'sessie gemeten officiële identificatie, en de profielmap draagt 358 profielen over drie '
      + 'soorten (342 gemeenten, 12 provincies, 4 netgebieden) in plaats van 342 over één. De '
      + 'zeven soorten zonder profiel dragen elk een gemeten reden in NIET_SAMENSTELBAAR, en die '
      + 'redenen zijn verschillend: KLEINER_DAN_HET_LID, GEEN_GEBIED, BRON_ONBEREIKBAAR en '
      + 'ANDERE_BRON. De oude grond noemde "de negen andere soorten"; dat was zelf onjuist, want '
      + 'het bewijsveld telde `land` mee en liet `vastgoedobject` weg.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'scripts/rapport/gebieden/test/tien-soorten.test.mjs 23/23 en '
      + 'scripts/rapport/gebiedsprofielen/test/samenstelling.test.mjs 18/18; '
      + 'node scripts/rapport/gebiedsprofielen/cli.mjs --dekking14 geeft 3 van de 10 soorten met '
      + 'een profiel en per soort zonder profiel de reden',
  },
  'DATA-03': {
    reden: 'EXTERNE_TOEGANG',
    grond: '10 van de 14 kenmerken zijn te vullen uit de WFS; de 4 andere vragen de TERREINGRENS, '
      + 'en die levert IBIS via dit endpoint niet. Het acceptatiecriterium zegt dat de '
      + 'functionaliteit niet op één ontbrekende dataset mag blokkeren, en dat doet zij niet: het '
      + 'register draagt 3.646 terreinen in 338 gemeenten en 74 van de 74 toetsen zijn groen.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'data/bewijs/bedrijventerreinen.json gelezen op 4 december: features_in_bron 3744, '
      + 'per_gemeente 3646 over 338 gemeenten, en de geboekte omvang komt overeen met het bestand '
      + '(scripts/rapport/gebiedsprofielen/test/bronmeting.test.mjs 23/23). Hergemeten op 5 '
      + 'december: scripts/rapport/gebiedsprofielen/test/bronmeting.test.mjs en '
      + 'scripts/rapport/bedrijventerreinen/test/contract.test.mjs samen 45/45 groen in deze '
      + 'werkboom',
    lokale_helft: {
      wat: 'de tien kenmerken die wél uit de WFS te vullen zijn, het importcontract voor de vier '
        + 'die de terreingrens nodig hebben, en sinds 6 december 2026 de VERBINDING met het '
        + 'objectkansenregister',
      stand: 'GEDAAN — 3.646 terreinen in 338 gemeenten; alleen de vier grensafhankelijke '
        + 'kenmerken blijven leeg, met de reden erbij. OP 6 DECEMBER 2026 IS DE VERBINDING '
        + 'GEBOUWD (G-87978fa9): de vijf gebiedskansregels hingen aan oplossingssleutels die '
        + 'nergens werden nagekeken, en `keurKansbrug()` dwingt nu af dat elke sleutel in het '
        + 'objectkansenregister bestaat. Het IBIS-attribuut PARK_MGT — gemeten 840 JA, 2.304 NEE, '
        + '502 zonder waarde — bereikt via `terreinkansenVoorGemeente()` en de engine de '
        + "kansenmatrix, waar het vervolggegeven parkmanagement op een LEGE signaallijst stond. "
        + 'DAT DE VIER GRENSVELDEN LEEG BLIJVEN, blijft de externe helft: zonder terreingrens is '
        + 'niet te zeggen op welk terrein een adres ligt, en dáárom levert deze brug uitsluitend '
        + 'een GEBIEDSfeit en geen objectuitspraak',
    },
  },
  /* DE OUDE GROND NOEMDE TWEE DINGEN IN ÉÉN ADEM, en maar één van de twee is
     extern. "Energielabel wacht op een EP-Online-sleutel" is een echte externe
     toegang. "Congestie staat nog niet in de profielen" was dat niet: de
     congestiestand komt uit een LOKALE werkkopie en de velden 10 en 11 bestaan.
     Gemeten op 5 december: met een voorraad in de werkmap zijn zij gevuld.
     Twee gronden onder één reden laten de makkelijkste helft meeliften op de
     moeilijkste. */
  'DATA-04': {
    reden: 'EXTERNE_TOEGANG',
    /* TWEE PAKKETTEN MATEN DEZELFDE GROND en kwamen met verschillende helften
       terug. Zij spreken elkaar niet tegen: samen zijn zij scherper dan elk
       apart, dus staan beide metingen hier.

         · het ene mat dat de CONGESTIEKANT niet extern is — met een voorraad in
           de werkmap zijn §16-10 en §16-11 gevuld
         · het andere mat dat de LANDELIJKE voorraad niet op te halen is: alle
           vier de kanalen van data.partnersinenergie.nl gaven HTTP 401

       Samengenomen: de koppeling is gebouwd en gemeten, de lokale voorraad vult
       haar gedeeltelijk, en de landelijke vulling is extern geblokkeerd met een
       gemeten weigering. */
    grond: 'HET ENERGIELABEL IS EXTERN: dat wacht op een EP-Online-sleutel — RECHTEN.ep_online '
      + 'draagt `klantrapport: false` en er is geen sleutel in de omgeving — en §5 verbiedt het '
      + 'aanvragen van een account. DE CONGESTIEKOPPELING IS GEBOUWD EN GEMETEN: zonder voorraad '
      + 'staan §16-10 en §16-11 op NIET GELEZEN (342), met een voorraad uit de meegecommitte '
      + 'brondatarijen op 17/342 en 16/342, en de §16-dekking gaat van 6 naar 8 gevulde groepen '
      + 'van de 14. DE LANDELIJKE VOORRAAD IS WEL EXTERN: alle vier de kanalen van '
      + 'data.partnersinenergie.nl gaven op 5 december 2026 HTTP 401. Wat daarnaast openstaat en '
      + 'NIET extern is: dat de BEWAARDE profielen de kenmerken zelf dragen — vandaag worden zij '
      + 'bij het lezen bijgevoegd (metKenmerken) en staan zij niet in het bestand op schijf — plus '
      + 'de groepen 2, 4, 5, 6 en 12, elk met hun reden in BEKENDE_GATEN.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'scripts/rapport/gebiedsprofielen/test/cap01-publieke-scheiding.test.mjs 5/5: met '
      + 'de acceptatievoorraad draagt GM0153 de kenmerken 10 en 11 en worden zij uit de openbare '
      + 'projectie geweerd. Gelezen op 5 december: data/gebiedsprofielen/gemeente/GM0153@2026.json '
      + 'draagt 9 velden en GEEN sleutel `kenmerken`. De vier 401-antwoorden van '
      + 'data.partnersinenergie.nl zijn op dezelfde dag gemeten.',
    lokale_helft: {
      wat: 'de congestiekant: velden 10 en 11 uit de lokale werkkopie, de vraag of de BEWAARDE '
        + 'profielen die kenmerken zelf moeten dragen, en sinds 6 december 2026 de AFNEMERS van '
        + 'het profiel aan beide zijden',
      stand: 'MEETBAAR GEMAAKT op 5 december; de volledige vulling vraagt de landelijke voorraad '
        + '(HTTP 401) en de opslagkeuze staat open. OP 6 DECEMBER 2026 IS DE TWEEDE AFNEMER '
        + 'GEBOUWD (G-8abea20e): naast `voorSeo()` leest nu ook de kwalificatielaag het profiel, '
        + 'via `profielsignalen()` en `profielvoorkeur()` in scripts/rapport/kwalificatie.mjs, met '
        + '`cli.mjs --kwalificatie` als productieroute. "Commercieel bruikbaar" betekende tot die '
        + 'dag dat het profiel SEO voedde en Commercial Intelligence niet; nu beide. '
        + 'DRIETALLIG, en dat is hier geen formaliteit: een profiel dat nooit is verrijkt draagt '
        + '`kenmerken: []` MET `kenmerken_gelezen: false`, en op die lege lijst sorteren zou van '
        + 'het ontbrekende congestieregister een gemeten "geen congestie" maken — precies de '
        + 'verwarring die de 401-antwoorden hierboven veroorzaken',
    },
  },
  /* ==========================================================================
     CAP-01 WAS GECLASSIFICEERD ALS ONTWERPBESLUIT, EN DAT WAS ONJUIST.
     --------------------------------------------------------------------------
     De oude grond zei: "of de gebruiksrechten per toepassing gescheiden moeten
     worden, is een keuze die niet is gemaakt. De implementatie hangt ervan af,
     dus is dit geen ontbrekende code." Het bewijsveld van CAP-01 zelf vulde dat
     aan met "een veld-voor-veld scheiding tussen intern en publiek bestaat
     binnen een profiel niet".

     NAGEMETEN OP 5 DECEMBER 2026, en beide beweringen houden geen stand.
     `voorSeo()` in scripts/rapport/gebiedsprofielen/profiel.mjs doet precies
     die scheiding, per veld EN per kenmerk, langs twee onafhankelijke poorten:
     de vlag in het veldenboek en `RECHTEN.<bron>.publiek`. `netcongestie` en
     `netuitbreidingen` staan in het kenmerkenboek al op `publiek: false`.

     WAAROM DIT TWEE RONDES HEEFT OVERLEEFD. De gevulde kant was niet te meten.
     `.sync/` is genegeerd, dus in elke werkboom zonder de voorraad van
     123.563.169 B vervallen de velden 10 en 11 en is er niets te weren. De
     bestaande toets zei dat zelf en nam de ene of de andere tak. Dat is precies
     de val waar het register voor waarschuwt: een classificatie die op een
     onmeetbare helft rust, erft de veroudering van die helft.

     EN DAARNA IS OOK DE ACCEPTATIE WEGGENOMEN, op dezelfde dag. De reden
     ACCEPTATIE die hier stond, wees naar de VOLLE set van 342 profielen. Dat
     is een DEKKINGSvraag, en zij staat niet in het acceptatiecriterium van
     CAP-01: dat vraagt twee dingen — geen individuele aansluitcapaciteit uit
     gebiedscongestie, en regionale en landelijke netvlakken nooit
     samengevoegd. Die twee zijn nu gemeten over elke uitgang van de laag
     (`scripts/rapport/capaciteit/acceptatie.mjs`), en die meting vond een echt
     defect in de tweede helft. Zie `grond` en `hoe_gemeten` hieronder.

     DE LANDELIJKE DEKKING BLIJFT EEN OPEN PUNT, maar van een ander
     requirement: zij hoort bij DATA-04, waar zij extern geblokkeerd staat
     (HTTP 401 op alle vier kanalen). Zij hier als CAP-01-acceptatie laten
     staan zou dezelfde fout zijn als de oude ONTWERPBESLUIT-classificatie:
     een grond onder het verkeerde requirement.
     ====================================================================== */
  'CAP-01': {
    reden: null,
    grond: 'VERVALLEN op 5 december 2026: dit requirement staat sinds die dag op '
      + 'LOKAAL_OPERATIONEEL. De grond hierboven was juist en is weggenomen, maar NIET waar zij '
      + 'wees. Zij noemde als ontbrekende acceptatie de VOLLE set van 342 profielen; dat is een '
      + 'dekkingsvraag en staat niet in het acceptatiecriterium. Dat criterium vraagt twee dingen: '
      + 'geen individuele aansluitcapaciteit uit gebiedscongestie, en regionale en landelijke '
      + 'netvlakken nooit samengevoegd. Die twee zijn nu als meting gebouwd over ELKE uitgang van '
      + 'de laag (vijf invarianten, EINDOORDEEL PASS, 0 gefaald), en die meting vond een echt '
      + 'defect in de tweede helft: machineleesbareStand() greep gebiedsnaam en meetdatum '
      + 'POSITIONEEL uit netvlakken[0] en schreef zo op 6441CV het knelpunt van TenneT toe aan het '
      + 'gebied en de meetdatum van de regionale netbeheerder, die daar geen beperking meldt. Drie '
      + 'rapportmodules drukken die zin af. De attributie volgt nu de dragende netvlakken en is '
      + 'eenduidig of afwezig met de reden erbij. De afzonderlijke gebruiksrechten zijn ONGEWIJZIGD '
      + 'gebleven: elf gebruiksvormen, SEO_PAGINA nog steeds GEWEIGERD.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'node scripts/rapport/capaciteit/acceptatie.mjs geeft EINDOORDEEL PASS met 0 '
      + 'gefaald en 0 invarianten die nergens zijn gemeten; met de positionele greep tijdelijk '
      + 'teruggezet FAIL met B2 12 van 12 en B1 2 van 12 gefaald. '
      + 'scripts/rapport/capaciteit/test/cap01-acceptatie.test.mjs 18/18, en 14/18 met diezelfde '
      + 'greep terug. scripts/rapport/gebiedsprofielen/test/cap01-publieke-scheiding.test.mjs 5/5 '
      + 'voor de veld-voor-veld scheiding bij een gevulde capaciteitskant.',
  },
  'NET-01': {
    reden: null,
    grond: 'VERVALLEN op 4 december 2026: dit requirement staat sinds die dag op '
      + 'LOKAAL_OPERATIONEEL. De vijf acceptatievelden staan op 39 van 39 en alle drie de afnemers '
      + 'lezen de laag werkelijk, gemeten op de code na zonderCommentaar().',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'scripts/rapport/test/net01-drie-afnemers.test.mjs, 14/14',
  },
  'INIT-01': {
    reden: null,
    grond: 'VERVALLEN op 5 december 2026: dit requirement staat sinds die dag op '
      + 'LOKAAL_OPERATIONEEL. De aansluiting is gemaakt in '
      + 'scripts/rapport/initiatieven-entiteiten.mjs; alle 10 initiatieven in het register krijgen '
      + 'een EENDUIDIGE gebiedsentiteit (8x GM, 2x PV) en initiatievenVoor() vergelijkt op die '
      + 'codes in plaats van op een naam. Onderweg is één echt defect gevonden en gerepareerd: een '
      + 'meegegeven provincienaam ging vóór de provincie van de gemeentecode zelf, waardoor een '
      + 'Noord-Hollandse regeling als treffer voor Rotterdam terugkwam.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'scripts/rapport/test/initiatieven-entiteitkoppeling.test.mjs, 42/42; met de '
      + 'oude naamvergelijking tijdelijk teruggezet 39/42',
  },
  'SUB-01': {
    reden: null,
    grond: 'VERVALLEN op 5 december 2026: dit requirement staat sinds die dag op '
      + 'LOKAAL_OPERATIONEEL. De zes ontbrekende registers zijn gebouwd in '
      + 'data/subsidies/regelingen.json (7 regelingen, elk met bron-URL en peildatum) en '
      + 'scripts/rapport/subsidieregelingen.mjs legt er een keuring, een '
      + 'toezeggingspoort en een actualiteitscontrole per peildatum op. Het subsidieblad is de '
      + 'afnemer: zonder afnemer was het register data en geen functionaliteit.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'scripts/rapport/test/subsidieregelingen.test.mjs 61/61 en '
      + 'scripts/rapport/test/module-subsidies.test.mjs 34/34; met de verloopgrendel tijdelijk '
      + 'uitgezet 53/61. Stand op peildatum 2026-12-05: 2 open, 3 gesloten, 2 niet te beoordelen, '
      + '0 verlopen, 0 blokkerend.',
  },
  'SEO-03': {
    reden: null,
    grond: 'VERVALLEN op 5 december 2026: dit requirement staat sinds die dag op '
      + 'LOKAAL_OPERATIONEEL. De generator leest de gebiedsprofielen nu werkelijk — gemeten met '
      + 'zonderCommentaar() en zonderTekenreeksen() over de CODE, waar het woord vóór die dag in '
      + 'geen van de vier generatorbestanden voorkwam — en 349 pagina\'s dragen een '
      + 'pandvoorraadsectie met hun eigen pandtelling, bouwjaarverdeling over zes klassen en '
      + 'opgesteld zonvermogen, elk met bron en ISO-peildatum. De duplicaatpoort ging daarbij '
      + 'van hoogste jaccard 0,5714 naar 0,5673 bij een drempel van 0,60: de overlap DAALDE.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'node scripts/seo/bouw.mjs --offline (KETEN VOLLEDIG GEDRAAID, EINDOORDEEL POORT '
      + '= PASS over 20 poorten), node scripts/seo/gemeentepoort.mjs (337 PUBLICATIEKLAAR, 13/13 '
      + 'aspecten goed) en scripts/seo/test/gebiedsprofiel-op-de-pagina.test.mjs 15/15',
  },
  'SEO-04': {
    /* EXTERNE_TOEGANG EN NIET LANGER IMPLEMENTATIE, en dat is het gevolg van de
       ronde die de oude grond zelf vroeg. Die grond noemde vier dingen die
       ontbraken: twee onderwerppagina's en een maatregelveld in twee registers.
       Alle vier zijn op 5 december 2026 gebouwd, en acceptatiecriterium 2 ging
       van 6 van 10 naar 8 van 10. Wat de laatste twee batches tegenhoudt is
       GEEN code meer:
         · /subsidies/eia wacht op de inhoud van de RVO-Energielijst, en die is
           langs de drie gemeten leesroutes niet te openen. Dat is een dataset
           die hier niet is — precies de omschrijving van EXTERNE_TOEGANG.
         · /verplichtingen/informatieplicht-energiebesparing wacht op een
           ONTWERPBESLUIT over de publieke site. Beide staan in de grond, en de
           tabel laat per post maar één reden toe; die van de twee die met geen
           enkel besluit hier op te lossen is, weegt zwaarder. */
    reden: 'EXTERNE_TOEGANG',
    grond: 'DE VIER ONTBREKENDE DINGEN UIT DE VORIGE GROND ZIJN GEBOUWD, EN ACCEPTATIECRITERIUM 2 '
      + 'GING VAN 6 VAN 10 NAAR 8 VAN 10 ZONDER ÉÉN DREMPEL TE VERLAGEN — `INTERNE_LINKS.ondergrens` '
      + 'staat nog op dezelfde 6 en de laagste gemeten waarde van de ijkpopulatie is nog steeds 6 op '
      + 'kennis/kw-versus-kwh. (1) DE TWEE ONTBREKENDE ONDERWERPPAGINA\'S BESTAAN: '
      + 'kennis/warmtepomp-en-piekvermogen en kennis/klimaatinstallatie-en-koellast, gebouwd langs '
      + 'de weg van de bestaande kennisartikelen uit materiaal dat al in de propositieregisters '
      + 'stond (2.017 en 1.945 woorden in <main>, 15 interne INDEX-links elk, geen verzonnen '
      + 'specificatie: de enige cijferbewering draagt een bronregel naar de gemeten Liander-pagina '
      + 'Gepland koelen). (2) HET MAATREGELVELD BESTAAT IN BEIDE REGISTERS, in exact de twaalf '
      + 'PRODUCTSLEUTELS en met een grond die de bronzin van diezelfde rij CITEERT: 39 van 39 '
      + 'transportvormen (18 met een maatregel, 21 leeg met een reden) en 7 van 7 regelingen (4 met, '
      + '3 leeg met een reden). DAARMEE HALEN 9 VAN DE 11 PAGINA\'S ALLE TWAALF CONTROLES, tegen 7 '
      + 'ervoor. WAT NOG OPENSTAAT ZIJN TWEE BATCHES, elk met een andere gemeten reden. (a) '
      + '/subsidies/eia blijft op 4 interne links: de bron is op 5 december drie keer rechtmatig '
      + 'opgevraagd en noemt geen enkel bedrijfsmiddel — de EIA-pagina verwijst door naar de '
      + 'Energielijst, die pagina noemt alleen de hoofdcategorieën A tot en met G, en de '
      + 'overzichtspagina zet de inhoud in een brochure die langs deze route niet te openen is. Een '
      + 'maatregel invullen zou een gok zijn die een interne link de verkeerde kant op stuurt. (b) '
      + '/verplichtingen/informatieplicht-energiebesparing blijft op 4, en HIER IS DE VORIGE GROND '
      + 'WEERLEGD: die zei dat deze pagina naar `warmtepomp` en `klimaat` wijst, en dat is niet zo. '
      + 'Haar rij in data/wetgeving/verplichtingen.json draagt `relevante_oplossingen: ["ems"]` en '
      + 'niets anders, en dat is ook juist: de informatieplicht is een RAPPORTAGEplicht — "een '
      + 'overzicht van de getroffen maatregelen en het energiegebruik" — en daar helpt meten aan, '
      + 'geen installatie. De pagina die wél naar die twee wees is '
      + '/verplichtingen/energiebesparingsplicht-activiteit, en die haalde de ondergrens al. Een '
      + 'rapportageplicht met één relevante maatregel kan via regel 2 nooit zes verwante '
      + 'INDEX-routes halen; haar verwantschap zou van de hub /verplichtingen moeten komen, en die '
      + 'staat met opzet niet op INDEX. Zo\'n hub openen om aan een aantal te komen is precies wat '
      + '§22 verbiedt, en daarmee is dit een inhoudsbesluit over de publieke site en geen '
      + 'codetaak. '
      + 'NAGEMETEN OP 5 DECEMBER 2026, EN DE HUBVRAAG IS DAARMEE BEANTWOORD MET EEN GETAL — ZIJ '
      + 'VERVALT. §5 van de Final Activation-opdracht staat gefaseerde publicatie van onder meer de '
      + 'verplichtingenpagina\'s nu uitdrukkelijk toe, dus is de vraag "mag die hub open" niet meer '
      + 'de blokkade. De vraag die telt is of de hub HELPT, en dat is gemeten in plaats van '
      + 'aangenomen: met `verplichtingen` als INDEX-route in een proefregister gaat '
      + '/verplichtingen/informatieplicht-energiebesparing van 4 naar 5 interne INDEX-links, bij een '
      + 'ondergrens van 6. DE HUB IS DUS REKENKUNDIG ONTOEREIKEND: hij levert precies één link en de '
      + 'pagina komt er twee tekort. Daarmee is er voor deze batch GEEN hubbesluit nodig en zou het '
      + 'nemen ervan de blokkade niet opheffen. Dezelfde proefmeting over de vier andere '
      + 'verplichtingenpagina\'s laat zien dat zij de hub niet nodig hebben en de ondergrens al '
      + 'halen: energiebesparingsplicht-activiteit 8, laadpunt-bestaand-gebouw 9, label-c-kantoor 7 '
      + 'en eed-energie-audit 7, elk zonder hub. WAT ER WERKELIJK AAN ONTBREEKT zijn twee verwante '
      + 'INDEX-pagina\'s voor een RAPPORTAGEplicht, en de weg daarheen is in deze repository al '
      + 'bewezen en goedgekeurd: op 5 december brachten kennis/warmtepomp-en-piekvermogen en '
      + 'kennis/klimaatinstallatie-en-koellast controle 7 binnen bereik voor label-c-kantoor door een '
      + 'VERWANTE PAGINA te laten BESTAAN, niet door de eis te verzetten. Dat is dus inhoudswerk met '
      + 'een gemeten omvang (twee onderwerpen rond meten en rapporteren) en geen besluit; het is in '
      + 'deze ronde niet gedaan omdat twee kennisartikelen met zelfstandige informatiewaarde eigen '
      + 'bronnen vragen en §5 juist verbiedt om dunne pagina\'s bij te zetten. HOE NAGEMETEN: '
      + '`interneLinksVoor()` uit scripts/seo/pseo/publicatiegereed.mjs over een kopie van '
      + 'data/seo/routes.json met één extra INDEX-regel `verplichtingen`, en '
      + '`controleerArtefact(..., { publicatiegereed: true })` op het gerenderde bestand.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'node scripts/seo/pseo/pilot.mjs --map <buiten de werkboom> --publicatiegereed '
      + '--volledig, vóór en na: 7 van 11 → 9 van 11 bestanden met alle twaalf controles, 6 van 10 '
      + '→ 8 van 10 batches PUBLICATIEGEREED, GEPUBLICEERD = 0 in beide runs; '
      + 'node scripts/seo/bouw.mjs --offline geeft KETEN VOLLEDIG GEDRAAID met EINDOORDEEL POORT = '
      + 'PASS over 20 poorten (433 INDEX, hoogste jaccard 0,5673 bij drempel 0,60 — ongewijzigd); '
      + 'scripts/seo/pseo/test/maatregelveld-herkomst.test.mjs 8/8 met een mutatieproef, 218/218 in '
      + 'scripts/seo/pseo/test/, 406/406 in scripts/seo/test/ en 7054/7059 in de volledige suite '
      + '(0 fail, 5 skipped)',
    lokale_helft: {
      wat: 'de twee onderwerppagina\'s, het maatregelveld in het transportvormen- en het '
        + 'regelingenregister, en de herkomsttoets die een maatregel zonder spoor in zijn eigen '
        + 'bron weigert',
      stand: 'GEDAAN op 5 december 2026 — acceptatiecriterium 2 van 6 naar 8 van de 10 batches; '
        + 'wat overblijft is de Energielijst van RVO (extern) en één besluit over de publieke '
        + 'site',
    },
  },
  'GEO-01': {
    reden: null,
    grond: 'VERVALLEN op 4 december 2026: dit requirement staat sinds die dag op '
      + 'LOKAAL_OPERATIONEEL. De grond hier zei "een monitoringsplan bestaat niet", en dat was de '
      + 'stand van 3 december VOORDAT scripts/geo/monitoringsplan.mjs in dezelfde ronde is '
      + 'gebouwd. Het plan geeft CONTROLE = PASS met een afdruk, en de rubriek `niet_concluderen` '
      + 'dekt het tweede acceptatiecriterium af.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'scripts/geo/monitoringsplan.mjs gedraaid op 4 december (PASS, afdruk '
      + '2293eba283691518, 12 vragen over 7 omgevingen) en de 117 toetsen in scripts/geo/test/ '
      + 'zijn groen',
  },
  'RPT-01': {
    reden: null,
    grond: 'VERVALLEN op 5 december 2026: dit requirement staat sinds die dag op '
      + 'LOKAAL_OPERATIONEEL. De grond hier zei "de aanbevolen vervolgstap en de ontbrekende '
      + 'gegevens staan niet expliciet in de managementsamenvatting", en dat was VEROUDERD: '
      + '`commercieelBlok()` draagt beide als eigen rij — "Aanbevolen vervolgstap" en "Nog nodig '
      + 'van u" — op alle vijf de paden van `kernzin()`. Wat er WEL ontbrak is het EERSTE punt '
      + 'van §32: vijf van de twaalf commerciële voorbeelden openden met uitsluitend '
      + 'administratieve kerncijfers (01, 02 en 04 alleen Netbeheerder; 08 en 10 Netbeheerder '
      + 'plus Bouwjaar). Dat is in dezelfde ronde gerepareerd met `omgevingscijfers()`.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'de twaalf voorbeelden herbouwd uit hun momentopname en het kerncijferblok van '
      + 'de eerste inhoudspagina geteld: vóór 7 van 12 met een niet-administratief cijfer, na '
      + '12 van 12. samenvatting-paragraaf32.test.mjs 63/63 en '
      + 'samenvatting-kerncijfers.test.mjs 36/36; mutatieproef met omgevingscijfers() uit: 8 rood',
  },
  'RPT-02': {
    /* HET ONTWERPBESLUIT IS VERVALLEN ALS GROND, en dat is geen
       herrubricering: §8 van de vierde opdracht NEEMT de keuze die hier
       openstond. Hij geeft de paginadoelen, noemt zes soorten inhoud die naar
       de technische bijlage mag, en staat toe dat de leesvolgorde verandert.
       De ronde is daarop gedraaid en levert 6 documenten extra binnen hun
       band. Wat overblijft is geen besluit meer maar een REST, en die rest is
       gemeten; de reden staat daarom op IMPLEMENTATIE. */
    reden: 'IMPLEMENTATIE',
    grond: 'HERMETEN OP 7 DECEMBER 2026 IN EEN VERSE WERKBOOM OP DE DEFINITIEVE COMMIT, en dat '
      + 'laatste is de hele correctie. De stand is 42 documenten op 694 bladen met BINNEN=12, '
      + 'BOVEN_STREEF=5, ONDER_STREEF=0 en EINDOORDEEL = PASS (0 fouten, 5 na te kijken). '
      + 'TWAALF VAN DE ZEVENTIEN, niet één. '
      + 'DE "1 VAN DE 17" DIE IK OP 6 DECEMBER MELDDE, WAS EEN ARTEFACT VAN MIJN EIGEN WERKBOOM. '
      + 'Dezelfde commit geeft daar 748 bladen en 1 van de 17; een verse checkout van diezelfde '
      + 'commit geeft 694 en 12 van de 17. De oorzaak is gemeten en het is `.sync/` — een map die '
      + 'in .gitignore staat, in mijn werkboom 118 MB aan gesynchroniseerde capaciteits- en '
      + 'bronvoorraad draagt, en in een verse checkout niet bestaat. Drie rapportmodules lezen '
      + 'eruit (integratiebeheer, capaciteit/voorraad, capaciteit/acceptatie). '
      + 'EN DIE MAP MAG NIET IN DE COMMIT, om een licentiereden die in capaciteit/voorraad.mjs met '
      + 'zoveel woorden staat: `PER_GEBRUIKSVORM.OPSLAG` staat op ONBEVESTIGD omdat de bron geen '
      + 'licentieverklaring geeft, dus is alleen INTERNE_VERWERKING toegestaan — een werkbestand in '
      + 'een map die niet in de repository staat en nooit wordt herpubliceerd. §35 eist dat elk '
      + 'resultaat aantoonbaar uit de definitieve commit komt, en daarmee is de VERSE meting de '
      + 'geldige en die van mijn werkboom niet. '
      + 'WAT DE CAPACITEITSLAAG DOET ALS ZIJ WEL GEVULD IS, en dat is een bevinding die de directie '
      + 'nodig heeft want in productie vult de scheduler haar wél: elf documenten verlaten dan hun '
      + 'band. Per sectie toegeschreven op document 13 (bedrijfspand Cuijk, dat van BINNEN naar '
      + 'BOVEN_VULBUDGET gaat): `netbeheerder` +3.904 tekens — maar die module draagt `kern: false` '
      + 'en gaat dus naar de BIJLAGE — en in de KERN `kansen` +2.910, `infrastructuur` +1.085 en '
      + '`samenvatting` +206, samen ruim vier duizend tekens en daarmee precies één blad. Alle drie '
      + 'die groeiende kernmodules staan ÓP §8\'s lijst van tien kernposten (Opportunity Matrix, '
      + 'netcongestie, managementsamenvatting), dus is dit geen opnamefout maar een redactionele '
      + 'vraag: een capaciteitsDETAILtabel binnen die modules valt wél onder §8\'s bijlagecategorie '
      + '"technische detailtabellen". Die verhuizing is NIET gedaan — zij optimaliseert tegen data '
      + 'die niet in de commit kan en dus niet reproduceerbaar te toetsen is, en de paginadoelen '
      + 'worden voor de opgeleverde set wél gehaald. Zij staat hier als gemeten risico. '
      + 'DE STAND VAN 6 DECEMBER, die juist was op haar eigen boom: '
      + 'HERMETEN OP 6 DECEMBER 2026, NA DE BLADVULLERRONDE EN EEN VOLLEDIGE HERGENERATIE. '
      + 'Het ACCEPTATIECRITERIUM van dit requirement is "geen essentiële informatie verwijderd om '
      + 'een limiet te halen", en dat is gehaald: er is geen regel inhoud geschrapt en geen tabel '
      + 'afgekapt — de documenten dragen MEER en niet minder. De BESCHRIJVING ("lengtes binnen de '
      + 'gestelde bandbreedtes") is dat niet, en daarom blijft dit requirement GEDEELTELIJK. Het '
      + 'omzetten op het criterium alleen zou de administratieve acceptatie zijn die §32 verbiedt. '
      + 'WAT ER IS GEREPAREERD, en het bleek een REKENFOUT en geen opmaakkwestie: `voegDelenSamen()` '
      + 'in scripts/rapport/render.mjs telde de vaste prijs van een gesplitst lijstblok k keer. Een '
      + 'tabel van 201,7 mm gaf op een gat van 60 mm acht delen die samen 387,9 mm meten — 186,2 mm '
      + 'die niemand afdrukt — en de vuller zette dat als één plaatsing van 390 mm op een blad waar '
      + 'pdftotext 191 mm mat. Dat blad was voor driekwart vrij en bleef dicht. Daarbij is de '
      + 'reserve onder het bladvlak van een AANNAME een METING geworden: 18 mm werd 10 mm, afgeleid '
      + 'uit de enige post die de blokmeting structureel niet draagt (de witruimte tussen twee '
      + 'secties, gemeten op max 10,0 mm over 187 bladen, met 0 van 187 bladen te laag geschat). '
      + 'GECONTROLEERD GEMETEN, in de werkboom van dat pakket: 738 → 694 bladen en 9 → 12 van de 17 '
      + 'binnen hun band. '
      + 'MAAR OP DE SAMENGEVOEGDE BOOM MEET HET ANDERS, en die uitslag geldt: 748 bladen en 1 van '
      + 'de 17 binnen de band, met keur-bladen op EINDOORDEEL = PASS (0 fouten, 16 na te kijken). '
      + 'Drie dingen zijn als oorzaak UITGESLOTEN: niet de vuller (`BLADVULLER_BUDGET_MM` meet 247, '
      + 'dus de reparatie is meegekomen), niet de opmaak (bladbeeld meldt BASISLIJN = GELIJK, en de '
      + '54 verschillen zijn alle BIJGEKOMEN bladen en geen GEWIJZIGDE — de bestaande bladen zijn '
      + 'visueel identiek), en niet de subsidieherformulering van deze sessie (de rapportmodule '
      + 'leest data/subsidies/regelingen.json en dat bestand is vandaag niet gewijzigd). '
      + 'EN TOEN IS HET WÉL TOEGESCHREVEN, langs de dataversie: de bladbeeldbasislijn die met de '
      + 'samenvoeging binnenkwam draagt dezelfde 42 documenten op 694 bladen, en 40 van die 42 '
      + 'dragen een ANDERE `dataversie` dan mijn hergeneratie. De INVOERDATA verschilt dus tussen '
      + 'de twee bomen, en dat is geen opmaakregressie: 29 documenten winnen één of twee bladen, '
      + 'stuk voor stuk mét een andere dataversie, terwijl de bladen die er al waren visueel '
      + 'identiek zijn. WELKE SECTIE die bladen draagt, is niet nagemeten; dat de oorzaak in de '
      + 'invoer zit en niet in de vuller, is dat wel. '
      + 'EN VOOR TWEE DOCUMENTEN IS DE AFSTAND ONOPLOSBAAR BINNEN §8, nagerekend: voor voorbeeld 10 '
      + 'is de som van uitsluitend de secties die §8 in de KERN EIST 1.630 mm — zeven bladen bij '
      + 'volmaakte vulling, terwijl de band er zes toelaat — en voor voorbeeld 08 is die som 1.493 '
      + 'mm met alles wat §8 niet noemt al weg. Wat dan nog overblijft valt onder geen van de zes '
      + 'categorieën die §8 naar de technische bijlage laat verhuizen, en §28 verankert '
      + 'bronvermelding en beperkingen in de kern. Binnen de band komen vraagt daar '
      + 'informatieverlies, en dat is precies wat het acceptatiecriterium verbiedt. '
      + 'DE STAND VAN 5 DECEMBER, die juist was op haar eigen dag: '
      + 'de §8-ronde is op 5 december 2026 gedraaid en heeft de band gehaald voor 7 van de 17 '
      + 'documenten die er een hebben; vóór die ronde was dat er 1. Tien documenten staan er nog '
      + 'buiten, en per type is gemeten hoeveel zij missen. VIER WIJZIGINGEN, elk op FUNCTIE '
      + 'gekozen en niet op lengte: de rekenstap die de jaaropbrengst herleidt is '
      + 'berekeningsverantwoording en staat nu in de bijlage (117–166 mm, elf documenten); de '
      + 'reproductieverantwoording is methodologie en staat nu alleen in de bijlage, terwijl de '
      + 'zekerheidsklasse van de adrestoewijzing in de kern blijft en vervalt waar er geen adres '
      + 'is; de oppervlaktabel van een gebiedsrapportage volgt haar eigen inhoud — met een '
      + 'gemeten som in de kern, zonder som naar de bijlage; en de leesvolgorde van de staart '
      + 'zet het commerciële slot bij elkaar (contact direct achter de vervolgstappen) in plaats '
      + 'van drie bladen verantwoording ertussen. DE TWEE HELFTEN WERKEN ALLEEN SAMEN: de '
      + 'verhuizingen alleen geven 198 bladen en 1 van 17 binnen, de leesorde alleen 206 bladen '
      + 'en 1 van 17 binnen, samen 187 bladen en 7 van 17. WAT ER NOG BUITEN STAAT. Acht '
      + 'documenten staan één of twee bladen boven hun band met oordeel VERSNIPPERING: de '
      + 'PDF-meting zegt dat hun inhoud bij volle bezetting in 7 tot 8 bladen past, dus daar '
      + 'hoeft geen woord weg en is het de bladvuller die het vel laat liggen. Gemeten geval: de '
      + 'gebiedsrapportage Rozendaal eindigt op een blad dat alleen "Drie dingen die deze '
      + 'rapportage niet beweert" draagt — 79 mm op een blad van 239, en 160 mm wit. Die sectie '
      + 'is één stappenblok dat wél op een stapgrens te breken is, maar het gat op het blad '
      + 'ervoor is 34 mm en de snipperdrempel staat op 70. EN DIE DREMPEL IS GEEN KNOP: gemeten '
      + 'over de hele reeks 70, 60, 55, 50, 45, 40, 35, 30, 20, 10 en 0 mm blijft de set op 205 '
      + 'of 206 bladen staan. De vorige ronde mat dat alleen op 70 tegen 0; het geldt over het '
      + 'hele bereik. Twee documenten — de individuele appartementen — staan op TE_VEEL_INHOUD '
      + 'met 96 mm en 230 mm die naar de bijlage zouden moeten. WAT DAARVOOR NODIG ZOU ZIJN, en '
      + 'het is één beslissing en geen lijst: de enige post in de kern die groot genoeg is voor '
      + 'die 96 en 230 mm is de tabel "Gebruikte bronnen" (180–220 mm in elk document). Die is '
      + 'met opzet NIET verplaatst. De repo heeft er een gemeten precedent van — een eerdere '
      + 'ronde zette hem in de bijlage en moest terug, omdat de toets "de weergavenaam van de '
      + 'Locatieserver komt NIET in het rapport" eist dat "Bestuurlijke Grenzen (geleverd via '
      + 'PDOK Locatieserver)" in het KERNdocument staat; een herkomstoverzicht is een '
      + 'bronvermelding en §30 houdt die bij de gegevens. §28 vraagt bovendien dat de bijlage '
      + 'AFZONDERLIJK beschikbaar is, dus een blok dat de kern verlaat is weg uit het stuk dat '
      + 'een prospect kan krijgen. Dat is een licentie- en redactiebesluit over de vraag of de '
      + 'volledige herkomsttabel uitsluitend in de technische bijlage mag staan, en het is het '
      + 'enige dat de twee appartementen binnen hun band brengt. '
      + '──────── DE DERDE RONDE, 6 DECEMBER 2026: DRIE METINGEN EN NUL VERPLAATSINGEN ────────. '
      + 'Deze ronde heeft GEEN blok verplaatst, en dat is een uitkomst en geen uitstel. '
      + '(1) "EN DIE DREMPEL IS GEEN KNOP" IS AL WEERLEGD EN BLIJFT WEERLEGD, maar het optimum is '
      + 'bereikt: de reeks 70 tot 0 mm is opnieuw doorgemeten op de inhoud van vandaag, via de '
      + 'haak `opties.gatDrempelMm` en over de twintig momentopnamen. 50 en 45 mm geven 189 '
      + 'bladen en 8 van 17 binnen; elke andere waarde geeft 190 of 191 bladen en 7 van 17. De '
      + 'drempel staat op 50 en dat IS het optimum, dus de zeven VERSNIPPERING-documenten zijn '
      + 'niet met een andere drempel binnen hun band te krijgen. '
      + '(2) DE BEREKENINGSVERANTWOORDING IS AL BIJLAGE-ONLY, dus die lever is ook al gebruikt. '
      + 'Wat in de kern overblijft onder `_reproductie` is de ZEKERHEIDSKLASSE van de '
      + 'adrestoewijzing — een beperking bij het onderwerp, en die hoort bij de bewering. '
      + '(3) BLOK VOOR BLOK GEMETEN op het zwaarste geval, en dat is de meting die de rest '
      + 'beslist. Voorbeeld 10 (appartement, band 4–6) draagt 1.824 mm tegen 1.548 toegestaan, '
      + 'dus −276 mm. Op §8\'s kernlijst NOCH op §8\'s verplaatslijst staan alleen twee modules: '
      + 'initiatieven (74 mm) en praktijkcases (129 mm), samen 203 mm. Dat is 73 mm TE WEINIG. '
      + 'Al het overige is ofwel §8-kern (managementsamenvatting 240, Opportunity Matrix 95, '
      + 'relevante energiekansen 126, netcongestie 194, vervolgstappen 107, essentiële '
      + 'onzekerheden 79), ofwel een bronvermelding (credits 107 — licentiepoort L3 eist ze in '
      + 'het gerenderde kerndocument; "Gebruikte bronnen" 220 — het precedent hierboven), ofwel '
      + 'een beperking (dak 73, twee infrastructuurvoorbehouden, de uitsluitlijst van de '
      + 'kansenmodule 58, de zekerheidsklasse 54). De wachtlijst van 125 mm noemt module-kansen '
      + 'zelf "commercieel het belangrijkste blok van de hele rapportage". '
      + 'DE CONCLUSIE IS DAARMEE GEMETEN: de band 4–6 is voor dit document niet haalbaar zonder '
      + 'inhoud te verplaatsen die §8 in de kern wil of die een bronvermelding dan wel een '
      + 'beperking is. En de twee ongenoemde modules verplaatsen zou UITSLUITEND voor de '
      + 'paginalimiet gebeuren — precies wat het acceptatiecriterium van dit requirement '
      + 'uitsluit, en wat §8 in dezelfde paragraaf verbiedt. '
      + 'WAT ER DUS NOG VOOR NODIG IS, is niet een codewijziging maar een REDACTIONEEL besluit: '
      + 'ofwel de volledige herkomsttabel mag uitsluitend in de technische bijlage staan (het '
      + 'besluit dat hierboven al openstond), ofwel §8\'s kernlijst geldt voor het kleinste '
      + 'rapportagetype anders dan voor de grootste. Beide zijn een besluit van de directie. '
      + '──────── DE VIERDE RONDE, 7 DECEMBER 2026: DE UITSLAG HIERBOVEN IS NIET REPRODUCEERBAAR '
      + 'EN DE RICHTING VAN DE 54 BLADEN STOND OMGEKEERD ────────. '
      + 'OP ce1512b0 IS DE VOORBEELDENSET VOLLEDIG OPNIEUW GEGENEREERD en daarna door '
      + 'keur-bladen gehaald. Gemeten: 42 PDF\'s, 694 bladen, 0 FOUT, 5 na te kijken, EINDOORDEEL '
      + '= PASS, en §30 geeft 17 getoetste documenten met BINNEN=12 BOVEN_STREEF=5 ONDER_STREEF=0, '
      + 'oorzaken BINNEN=12 VERSNIPPERING=3 TE_VEEL_INHOUD=2 BOVEN_VULBUDGET=0. '
      + 'De regel hierboven — "op de samengevoegde boom 748 bladen en 1 van de 17 binnen de band, '
      + 'met 16 na te kijken" — komt op deze commit dus NIET terug. 12 van de 17 staat binnen, '
      + 'niet 1, en dat is dezelfde uitslag die hierboven aan "de werkboom van dat pakket" werd '
      + 'toegeschreven. '
      + 'DE 54 BLADEN BESTAAN WEL, MAAR AAN DE ANDERE KANT. `uitvoer/bladbeeld/basislijn.json` zoals '
      + 'die in deze commit staat (gemaaktOp 2026-12-06T18:11:13Z) draagt 42 documenten op 748 '
      + 'bladen; de hergeneratie draagt dezelfde 42 op 694. Het verschil is −54 en niet +54: de 54 '
      + 'bladen zitten in de BASISLIJN en niet in de hergeneratie. 29 documenten worden één tot '
      + 'drie bladen KORTER en geen enkel document wordt langer. '
      + 'EN DE HERKOMST VAN DIE 748 IS TE VOLGEN IN DE GESCHIEDENIS VAN HET BESTAND ZELF, wat de '
      + 'hele toeschrijving sluit. `git log -- uitvoer/bladbeeld/basislijn.json` geeft twee commits '
      + 'op 6 december: 5c0aadb4 ("de bladvuller rekende de splitsprijs dubbel") schreef om '
      + '17:44:21Z een basislijn van 42 documenten op 694 BLADEN — de uitkomst ná de '
      + 'bladvullerreparatie — en 01eda934 ("Hergeneratie over de samengevoegde boom") '
      + 'OVERSCHREEF die om 18:11:13Z met 42 documenten op 748 BLADEN, de uitkomst van zijn eigen '
      + 'hergeneratierun. De basislijn in deze commit is dus niet meer de gerepareerde stand maar '
      + 'die ene run. Mijn hergeneratie om 20:03:58Z komt op 694 uit — hetzelfde getal als '
      + '5c0aadb4, met opnieuw andere invoerdata ertussen. Twee van de drie runs geven 694 en één '
      + 'geeft 748; de 54 bladen zijn een eigenschap van die run en niet van de code op ce1512b0. '
      + 'WAT DIE ENE RUN 54 BLADEN LANGER MAAKTE, is hiermee NIET GEMETEN — alleen dat het niet de '
      + 'vuller en niet de opmaak is, en dat het op deze commit niet terugkomt. '
      + 'EN "BASISLIJN = GELIJK, ALLE 54 ZIJN BIJGEKOMEN EN GEEN GEWIJZIGDE" IS EVENEENS WEERLEGD. '
      + '`bladbeeld.mjs --map uitvoer/voorbeelden-ronde3` meldt BASISLIJN = VERANDERD bij een '
      + 'IDENTIEKE omgevingssleutel (zelfde pdftoppm 26.08.0, zelfde Chrome 158.0.8127.108, zelfde '
      + 'raster), en de vingerafdrukken vergeleken per blad geven: 235 bladen gelijk, 459 GEWIJZIGD, '
      + '54 VERDWENEN, 0 BIJGEKOMEN. De bewering dat de bestaande bladen visueel identiek zijn, '
      + 'gold voor 235 van de 694. '
      + 'DE TOESCHRIJVING AAN DE INVOERDATA IS WÉL BEVESTIGD, en scherper dan hierboven: 40 van de '
      + '42 documenten dragen een andere `dataversie`, en de TWEE die dezelfde dataversie dragen — '
      + '03 en 14, de twee weigeringen, die geen enkele bron ophalen — zijn precies de twee met NUL '
      + 'gewijzigde bladen. De correlatie is volledig: elk document met andere invoer heeft '
      + 'gewijzigde bladen, elk document met dezelfde invoer heeft er geen. Dit is dus geen '
      + 'opmaakregressie. Het betekent ook dat deze basislijn tussen twee runs van twee uur na '
      + 'elkaar al niet meer GELIJK kan worden: de bronhashes bewegen mee met de live data. De '
      + 'basislijn is in deze ronde NIET ververst — 459 gewijzigde bladen zijn niet stuk voor stuk '
      + 'visueel te vergelijken, want de basislijn bewaart vingerafdrukken en geen afbeeldingen, en '
      + 'een basislijn verversen die je niet hebt nagekeken is de groene uitkomst kopen. '
      + 'WELKE SECTIE DE BLADEN DRAAGT — de vraag die hierboven als niet-nagemeten openstond — is '
      + 'nu per document en per blad gemeten met `bladplanVoor(r, { gemeten })` op de twintig '
      + 'momentopnamen. Bij ALLE VIJF de documenten buiten hun band staat de staart op de laatste '
      + 'drie bladen en is die staart de COLOFON: `_contact` 65 mm, `_reproductie` 54 mm waar er '
      + 'een adrestoewijzing is, `_bronnen` 316–341 mm en `_grenzen` 79 mm, samen 459–538 mm — '
      + 'bijna twee volle bladen. Voorbeeld 01 eindigt op een blad dat ALLEEN `_grenzen` draagt: 79 '
      + 'mm bezet en 168 mm wit, visueel nagekeken op de rastering. Dat maakt de rekensom van de '
      + 'twee appartementen hierboven hard: de band 4–6 geeft 6 × 247 = 1.482 mm, waarvan de '
      + 'colofon 523 (voorbeeld 08) en 538 mm (voorbeeld 10) opeist; wat overblijft voor de tien '
      + 'kernposten van §8 is 959 respectievelijk 944 mm, en die posten meten er 1.063 en 1.236. '
      + 'De uitzondering voor die twee is daarmee rekenkundig en niet redactioneel. '
      + 'ÉÉN GEBREK IS GEVONDEN EN GEREPAREERD, in het meetinstrument zelf en niet in de '
      + 'rapportages: `bandhaalbaarheid()` toetste uitsluitend `bladen > grens.max`. Een document '
      + 'ONDER zijn ondergrens kreeg daardoor oordeel BINNEN met de melding "900 mm inhoud past in '
      + '4 bladen, binnen de 6–9 van §30" — gemeten, woordelijk. `binnenBladgrens()` zei over '
      + 'hetzelfde document ONDER_STREEF, en `bladgrensBevinding()` plakt die twee in één zin, die '
      + 'zichzelf dus tegensprak; machineleesbaar telde `keurAlles()` dat document mee als BINNEN. '
      + 'Er is een zesde oordeel TE_WEINIG_INHOUD bijgekomen dat de ondergrens wél toetst, met '
      + 'teVerplaatsenMm 0 omdat er inhoud MIST en niets hoeft te verhuizen. De poort wordt hiervan '
      + 'strenger en nooit milder: geen enkel document in de set verandert van oordeel (12 BINNEN '
      + 'vóór en na). Daarbij is de telling in `keurAlles()` uit de witte lijst afgeleid in plaats '
      + 'van met de hand bijgehouden — een zevende oordeel gaf daar `undefined + 1`, dus NaN, en '
      + 'een telling die NaN is leest als nul.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'node scripts/rapport/cli.mjs --voorbeelden tweemaal gedraaid in deze werkboom — '
      + 'eenmaal op de basis a536e1c1 en eenmaal na de wijzigingen — en daarna node '
      + 'scripts/rapport/keur-bladen.mjs over beide mappen. VOOR: 20 documenten met modules, 205 '
      + 'kernbladen, 42 PDF\'s met 20 FOUT en EINDOORDEEL FAIL, BINNEN=1 BOVEN_STREEF=16, '
      + 'oorzaken VERSNIPPERING=12 BOVEN_VULBUDGET=2 TE_VEEL_INHOUD=2. NA: 187 kernbladen, 42 '
      + 'PDF\'s met 736 bladen, 0 FOUT en EINDOORDEEL PASS, BINNEN=7 BOVEN_STREEF=10, oorzaken '
      + 'VERSNIPPERING=8 BOVEN_VULBUDGET=0 TE_VEEL_INHOUD=2. De twintig FOUTen waren alle twintig '
      + 'dezelfde valse bevinding: `onopgeloste_waarde` op de zin "staat in het register op null '
      + 'en niet op nul" uit module-subsidies.mjs. De poort had gelijk — dat is een codewoord in '
      + 'een klantdocument — en de zin is herschreven; de controle zelf is niet aangeraakt. De '
      + 'twee helften zijn los gemeten op dezelfde browsermeting met bladenVoor() over de '
      + 'opgeslagen momentopnamen. scripts/rapport/test/paragraaf8-kern-en-bijlage.test.mjs 13/13, '
      + 'en per helft teruggedraaid: zonder de staartorde 1 rood, zonder de dakverhuizing 1 rood, '
      + 'zonder de subsidiezin 1 rood, zonder de gebiedswijzigingen 2 rood. '
      + 'VIERDE RONDE, 7 december 2026, op tak rpt02-kern-c vanaf ce1512b0: '
      + 'node scripts/rapport/cli.mjs --voorbeelden --map uitvoer/voorbeelden-ronde3 (22 documenten, '
      + '42 PDF\'s, 22 momentopnamen) en daarna node scripts/rapport/keur-bladen.mjs over die map — '
      + '694 bladen, 0 FOUT, 5 na te kijken, EINDOORDEEL = PASS, standen BINNEN=12 BOVEN_STREEF=5 '
      + 'ONDER_STREEF=0 NIET_GETOETST=25, oorzaken BINNEN=12 VERSNIPPERING=3 TE_VEEL_INHOUD=2. '
      + 'Per sectie gemeten met bladplanVoor(r, { gemeten }) op de momentopname van elk document, '
      + 'waarbij `gemeten` uit uitvoer/voorbeelden-ronde3/momentopnamen/<dataversie>.json komt — '
      + 'dezelfde browsermeting waarmee de vuller rekent; zonder haar geeft bladplanVoor voor '
      + 'voorbeeld 01 veertien bladen in plaats van negen. '
      + 'node scripts/rapport/bladbeeld.mjs --map uitvoer/voorbeelden-ronde3 rasterde alle 694 '
      + 'bladen (EINDOORDEEL = PASS, BASISLIJN = VERANDERD) en de twee basislijnen zijn daarna per '
      + 'blad op hun vlakkenvingerafdruk vergeleken: 235 gelijk, 459 gewijzigd, 54 verdwenen, 0 '
      + 'bijgekomen, bij een identieke omgevingssleutel. De basislijn is daarna teruggezet met '
      + 'git checkout en dus NIET ververst. Vier bladen zijn met het oog nagekeken op de rastering '
      + '(01 blad 1, 6 en 10; 10 blad 10): de omslag is gaaf, blad 6 draagt tabel plus twee '
      + 'voorbehoudkaders zonder overloop, en de twee slotbladen dragen uitsluitend de '
      + 'colofonstaart met ruim twee derde wit — precies de versnippering die de meting noemt. '
      + 'TOETSEN NA DE REPARATIE: node --test "scripts/rapport/test/*.test.mjs" 2227/2227 groen, '
      + 'waaronder bandhaalbaarheid.test.mjs 49/49 en paragraaf8-kern-en-bijlage.test.mjs 13/13. '
      + 'DE REGRESSIETOETS IS AANTOONBAAR AFHANKELIJK VAN DE REPARATIE: met de ondergrenstak '
      + 'tijdelijk uitgeschakeld geeft bandhaalbaarheid.test.mjs 45/49 met 4 rood ("onder de '
      + 'ondergrens heet het nooit BINNEN", "het oordeel en de stand spreken elkaar nooit tegen", '
      + '"de bevinding van bladgrensBevinding spreekt zichzelf niet tegen", "elk van de zes '
      + 'oordelen is ook werkelijk BEREIKBAAR"); met de tak terug 49/49 groen en het bestand '
      + 'byte-identiek aan de bewaarde versie',
    lokale_helft: {
      wat: 'de §8-ronde: de vier verhuizingen op functie, de nieuwe staartorde, en de valse '
        + 'bevinding die de bladkeuringspoort onvoorwaardelijk rood hield',
      stand: 'GEDAAN op 5 december 2026 — 1 van 17 naar 7 van 17 binnen de band, 205 naar 187 '
        + 'kernbladen, en de bladkeuring van 20 FOUT naar 0 FOUT',
    },
  },
  'RPT-04': {
    reden: null,
    grond: 'VERVALLEN op 5 december 2026: dit requirement staat sinds die dag op '
      + 'LOKAAL_OPERATIONEEL. De oude grond noemde twee dingen, en ze zijn allebei afgemaakt.\n'
      + '  1. "§33-post 3, de woonplaats, ontbreekt, en de grond is een ontbrekende LAAG: '
      + '`gebieden/stelsels.mjs` kent voor woonplaats geen stelsel en dus geen grensbron." Die '
      + 'zin was op beide helften onjuist, en dat is NAGEMETEN en niet nagelezen. `SOORTEN` '
      + 'draagt woonplaats met het stelsel BAG_WOONPLAATS, en de grensbron bestaat ook: '
      + '`bag:woonplaats` op de PDOK BAG WFS geeft numberMatched 2.503 en levert woonplaats 1500 '
      + 'als MultiPolygon in EPSG:28992 met de naam Velp. Wat er WERKELIJK ontbrak was de aanname '
      + 'in `verzamelFeiten()` dat elke gebiedssoort zijn grens bij CBS Gebiedsindelingen haalt; '
      + '`GRENSBRON_PER_SOORT` in engine.mjs is die naad en adapters/bag-woonplaats.mjs de bron. '
      + 'Voorbeeld 25-woonplaats-velp-rheden komt GEREED op met 12.386 panden binnen de grens van '
      + 'Velp, tegen 35.086 in de hele gemeente Rheden — het is dus aantoonbaar geen '
      + 'gemeenterapportage onder een andere naam.\n'
      + '  2. "§33 vraagt een VISUELE controle van elke PDF-pagina; een beeldcontrole is niet '
      + 'gedraaid." Die is nu gedraaid, over 736 van de 736 bladen van de 42 PDF\'s.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'node scripts/rapport/cli.mjs --voorbeelden: 22 documenten, 20 GEREED, 2 '
      + 'ONVOLDOENDE_DATA, EINDOORDEEL PASS; --niveauovergangen onveranderd (3 documenten, 3 '
      + 'dataversies). paragraaf33.test.mjs 30/30, woonplaats-grens.test.mjs 20/20, '
      + 'engine-gebiedsroute.test.mjs 19/19; mutatieproef met woonplaats uit GEBIEDSSOORTEN: '
      + '65 van 69 groen. De beeldcontrole liep over scripts/rapport/bladbeeld.mjs (42 van 42 '
      + 'documenten met een bladtelling gelijk aan keurPdf()) en vond drie dingen die alle drie '
      + 'in de renderlaag staan: de 20 bladkeuring-FOUTen op het woord "null" in lopende tekst '
      + 'van module-subsidies.mjs, "n.v.t.." met dubbele punt, en een kleine letter "u" in de '
      + 'actorkolom',
  },
  /* BEIDE HELFTEN VAN DE OUDE GROND ZIJN NAGEMETEN EN WEGGENOMEN, en de tweede
     bleek al vóór deze sessie achterhaald. Dat is de derde keer vandaag dat een
     grond verouderd bleek omdat de reparatie al was geland.
       · "nog niet over de hele keten doorgezet" — `echte-keten.mjs` bestond op
         de basis al en zet de PDOK-ronde door twaalf schakels. Wat ontbrak was
         de RUN. Die is op 5 december 2026 twee keer gedaan.
       · "de §63-mutatieronde meldt de klasse Dependency Graph als NIET GEDEKT"
         — nagemeten op dezelfde dag: M63-15 en M63-16 bestaan, draaien op de
         ketenbundel en worden BEIDE GEDOOD (2/2), en de ronde meldt 18 van de
         18 klassen gedekt. */
  'AUT-02': {
    reden: null,
    grond: 'VERVALLEN op 5 december 2026: dit requirement staat sinds die dag op '
      + 'LOKAAL_OPERATIONEEL. De grond hier zei dat de meting met ECHTE toegestane '
      + 'bronactualisaties "één cyclus bij PDOK en nog niet over de hele keten doorgezet" was. Zij '
      + 'is op 5 december 2026 WEL over de hele keten gedraaid: `cli.mjs echte-keten --echt` geeft '
      + 'PASS over de twaalf schakels van §11 met 11 PASS, 1 NAAD, 0 GAT en 0 NIET_GEMETEN, op 2 '
      + 'GET-verzoeken bij PDOK, en de opgehaalde bronversie is door de keten gevolgd tot in de '
      + 'rapportage en het dashboard. WAT ERBIJ IS GEBOUWD, want de run alleen was niet genoeg: de '
      + 'echtheid van die ronde was een ECHO VAN EEN PARAMETER (`const echt = haal === null`) met '
      + 'een prozagrond erbij die beweerde dat twee verzoeken de deur uit waren gegaan. Wie '
      + '`globalThis.fetch` verving, kreeg diezelfde zin bij nul verkeer — en dan kan dit '
      + 'acceptatiecriterium niet worden aangetoond. `externe-ronde.mjs` meet de externheid nu op '
      + 'het ANTWOORD (een `Response` van de uitvoeromgeving met een gevulde `Response.url`, over '
      + 'https, geen lusadres, onder de door de bron zelf aangekondigde herkomst) en schakel 2 '
      + 'wordt een GAT zodra de gevraagde en de gemeten modus uiteenlopen. DE ENE NAAD IS MEETBAAR '
      + 'GEMAAKT en niet weggedefinieerd: schakel 8 draagt geen vaste tekst meer maar de uitkomst '
      + 'van `seonaad.mjs`, drietallig, met een positieve controle. Wat EXTERN blijft aan die naad '
      + 'is het dichten zelf: dat vraagt vier aanroepen in `scripts/seo/pseo/entiteiten.mjs`, en '
      + 'dat bestand valt buiten `scripts/sync/` en buiten het bezit van dit pakket. De 14 bronnen '
      + 'zonder afnemer zijn MET REDEN niet aangesloten en zijn dus geen gat.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: '`cli.mjs echte-keten --echt` twee keer gedraaid op 5 december 2026 (4 verzoeken '
      + 'in totaal, 2 per ronde), beide PASS met 11 PASS / 1 NAAD / 0 GAT / 0 NIET_GEMETEN; '
      + '`cli.mjs ketenproef` PASS met 9 PASS / 1 NAAD / 0 GAT bij nul verzoeken; 455/455 toetsen '
      + 'over scripts/sync en scripts/sync/scheduler, waaronder de nieuwe bundels externe-ronde '
      + '14/14 (zonder de reparatie 13/14, rood op "de GEMETEN stand hoort false te zijn") en '
      + 'seonaad 21/21 (met de oude vaste naadtekst terug 19/21); mutatieproef M63-15 en M63-16 '
      + 'beide DOOD (2/2, 100 %) en de §63-ronde meldt 18 van de 18 klassen gedekt',
  },
  /* ==========================================================================
     AUT-05 IS OP 5 DECEMBER 2026 NIEUW GEREGISTREERD EN DIEZELFDE DAG AF.
     --------------------------------------------------------------------------
     §35 had een implementatie (`scripts/sync/**`) en zelfs een eigen poort
     (`scripts/qa/acceptatie-35.mjs`), maar geen requirement: de dekkingspoort
     meldde haar op ONTBREEKT. Dat gat zat in de REGISTRATIE.

     DRIE VAN DE DERTIEN REGELS KWAMEN NIET UIT, en zij droegen hier elk hun
     eigen gemeten getal in plaats van één samenvattende zin — met opzet, want
     DATA-04 liet zien hoe twee gronden onder één reden de makkelijkste helft op
     de moeilijkste laten meeliften. Precies dat onderscheid heeft nu zijn werk
     gedaan: twee van de drie zijn gerepareerd en de derde blijkt een ANDERE
     reden te hebben dan de twee andere.

     BEIDE REPARATIES BEGONNEN MET HET WEERLEGGEN VAN DE EIGEN GROND, en dat is
     de les van deze ronde:
       · regel 5 zei "de invalidatielaag voert zelf niets uit". Dat was waar en
         het gevolg was een echt defect; er is een uitvoerende kant gebouwd met
         een grens die op de CODE van elke stap rust en op geen namenlijst.
       · regel 6 zei dat de gemeten velden niet te herberekenen zijn omdat de
         metingen niet in het bewaarde profiel staan. Die grond is nagemeten en
         HALF ONJUIST: de metingen zijn niet apart bewaard maar wel AFLEIDBAAR
         uit de bewaarde velden, en dat is per profiel bewezen met de dataversie
         — 342 van de 342.

     DE REDEN IS GEWIJZIGD VAN INTEGRATIE NAAR ONTWERPBESLUIT, en dat is geen
     verzwaring maar de uitkomst van de meting. Wat overblijft is regel 11 —
     ALLE 25 bronnen aangesloten — en van de 18 bronnen zonder taak is de
     grootste groep (13) niet door een sleutel geblokkeerd maar door een KEUZE:
     5 worden per aanvraag bevraagd en hebben geen register om te verversen, 8
     worden door geen enkele module in deze boom gelezen. Hen aansluiten vraagt
     een afnemer bouwen of een bulkroute invoeren, en dat is een scopebesluit.
     EXTERNE_TOEGANG zou hier de zwaarst klinkende reden zijn en zij dekt maar
     5 van de 18 (4 sleutels en 1 juridisch verbod); de reden die de rest
     bindt, is het besluit.
     ====================================================================== */
  'AUT-05': {
    reden: null,
    grond: 'VERVALLEN op 5 december 2026: dit requirement staat sinds die dag op '
      + 'LOKAAL_OPERATIONEEL, en §35 op DRAAIT 13/13. De grond hier zei dat regel 11 — ALLE 25 '
      + 'bronnen aangesloten — een SCOPEBESLUIT vroeg voor 13 van de 18 bronnen zonder taak, een '
      + 'sleutel voor 4 en een juridische vrijgave voor 1. Die grond is op twee manieren '
      + 'vervallen, en het verschil tussen die twee doet ertoe.\n'
      + '  1. HET SCOPEBESLUIT IS GENOMEN, en niet door deze sessie. §10 van de opdracht van 5 '
      + 'december 2026 beslist het in drie regels: alle operationele databronnen MET EEN '
      + 'DAADWERKELIJKE AFNEMER moeten automatisch kunnen worden geactualiseerd, ongebruikte '
      + 'bronnen hoeven niet actief te synchroniseren, en bronnen zonder toegang blijven '
      + 'volledig voorbereid en gedeactiveerd. Daarmee is 7 van de 25 geen gat meer maar een '
      + 'VRAAG met een antwoord per bron. `scripts/sync/scheduler/naleving.mjs` geeft dat '
      + 'antwoord drietallig: gemeten 25 van de 25 bronnen in een geldige eindstand, 0 zonder '
      + 'route, 0 onbeoordeeld, 0 zonder grond.\n'
      + '  2. EN ÉÉN VAN DIE 18 WAS GEEN BESLUIT MAAR EEN ECHT GAT, gevonden door de eigen grond '
      + 'na te meten in plaats van hem te lezen. Bron `ibis` stond op GEEN_AFNEMER met \'1 '
      + 'register, maar geen module die ze leest\'. Dat is onjuist: '
      + '`laadTerreinregister()` in scripts/rapport/bedrijventerreinen/index.mjs leest '
      + 'data/bedrijventerreinen/ibis-kenmerken.json — 3.646 bedrijventerreinen in 338 '
      + 'gemeenten — met `readFileSync`, en draagt een `waarom_terugval` voor het geval het er '
      + 'niet staat. De afnemervraag rustte op de veertien RAPPORTAGEMODULES van de graaf en een '
      + 'gewone loader is er geen. Taak `ibis_kenmerken` sluit die bron aan met de bestaande '
      + 'validatie `valideerTerreinen` (0 fouten op het echte register). Dat is 8 van de 25 '
      + 'bronnen met een taak, over 10 taken.\n'
      + 'WAT DE HERLEGGING STRENGER MAAKTE, want een herclassificatie die alleen ruimer maakt is '
      + 'een administratieve afsluiting en §1 verbiedt die. Een bron waarvan NIET GEMETEN is hoe '
      + 'hij zou worden opgehaald, is géén geldige eindstand. Zonder die splitsing las '
      + 'cbs_gebiedsindelingen als in orde met als grond zijn eigen tekst \'hoe hij wordt '
      + 'opgehaald is in deze repository niet gemeten\'; hij haalt de eis nu op een GEMETEN '
      + 'route — zijn twee afnemers bereiken hem uitsluitend via data/bewijs/netbeheerders.json, '
      + 'en dat register heeft een taak.\n'
      + 'EN VIER POSTEN ZIJN VAN DE EXTERNE-TOEGANGSLIJST GEHAALD. ep_online, gsc, kvk en '
      + 'dso_ozon vragen een sleutel die niet in de omgeving staat én worden door niets in deze '
      + 'boom gelezen (nul modules, nul adapters, nul datasets volgens de graaf). Met de '
      + 'sleutelvraag vóór de afnemervraag lazen zij als vier openstaande externe toegangen; §19 '
      + 'wil geen toegangsvraag die niet aantoonbaar noodzakelijk is. De sleutel verdwijnt niet '
      + 'uit het dossier maar staat per bron in `voorwaarde_bij_afnemer`.\n'
      + 'HET VEERTIENDE ONDERDEEL VAN §10 BESTOND NIET. §10 noemt veertien dingen; dertien '
      + 'daarvan hebben een punt in §34 of §35 en MONITORING had er geen. '
      + '`scripts/sync/scheduler/monitoring.mjs` geeft nu één gezondheidsoordeel over zes '
      + 'signalen, drietallig: een signaal waarvan het bestand niet bestaat krijgt NIET_GEMETEN '
      + 'en niet nul, want \'0 dode letters\' op een werkboom waarin de scheduler nooit '
      + 'heeft gelopen is GEZOND beweren over een systeem dat nooit heeft gedraaid.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: '`node scripts/qa/acceptatie-35.mjs` op 5 december 2026 in deze werkboom: '
      + 'DRAAIT 13/13, DRAAIT NIET 0, NIET GEMETEN 0, en die run laat de werkboom onaangeroerd. '
      + 'Eerder diezelfde dag stond dezelfde poort op 10/13 en daarna op 12/13. `cli.mjs '
      + 'naleving`: 25 van 25 in een geldige eindstand (AUTOMATISCH 8, PER_AANVRAAG 4, '
      + 'VIA_AFGELEIDE 1, NIET_SYNCHRONISEREND 11, UITGESCHAKELD_RECHTEN 1), 0 zonder route, 0 '
      + 'onbeoordeeld. `cli.mjs veertien --met-acceptaties`: DRAAIT 14 van de 14 onderdelen die '
      + '§10 met naam noemt, DRAAIT NIET 0, NIET GEMETEN 0. 518/518 toetsen over scripts/sync '
      + 'plus scripts/sync/scheduler (0 rood, was 489/489), waaronder naleving 16/16 en '
      + 'monitoring 11/11, elk met een negatieve proef per eindstand; '
      + 'scripts/qa/test/acceptatie-35.test.mjs 19/19. DE TWEE REGRESSIEPROEVEN met hun beide '
      + 'uitslagen: met de NIET_GEMETEN-tak van `naleving()` terug op een geldige eindstand '
      + 'zakt naleving naar 13/16; met de oude haakjesproef terug in `naamInkorting()` zakt '
      + 'herberekening naar 9/11. Centrale suite `node scripts/toets.mjs`: 7125 toetsen, 7120 '
      + 'geslaagd, 0 rood, 5 overgeslagen.',
  },
  'SEC-03': {
    reden: null,
    grond: 'VERVALLEN op 5 december 2026: dit requirement staat sinds die dag op '
      + 'LOKAAL_OPERATIONEEL. De grond hier zei "één van de veertien punten is niet gerepareerd en '
      + 'staat als open bevinding in reviewbevindingen.md", en die bewering is op twee manieren '
      + 'WEERLEGD. Het bedoelde punt is bevinding 8c — /api/intern/rapportage/toestand met een '
      + 'eigen zwakkere grendel — en die route hangt op de CODE gemeten achter de gedeelde '
      + 'sleutelgrendel(); reviewbevindingen.md noemt 8c zelf bij de HERSTELDE bevindingen. En de '
      + 'veertien punten dragen alle veertien een negatieve proef. Wat er WEL openstond, is door '
      + 'adversarieel meten gevonden in plaats van door het bewijsveld te lezen: de '
      + 'productieserver gaf op GET /r/%ZZ een HTML-stacktrace met absolute paden. Dat is '
      + 'gerepareerd met api/rapport/foutmuur.js.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'api/test/sec47-adversarieel.test.mjs gedraaid op 5 december (42/42 groen, '
      + 'inclusief de suite die de veertien punten uit de opdracht leest en per punt een proef '
      + 'eist); de grendel van /api/intern/rapportage/toestand gelezen in api/server.js en '
      + 'nagemeten over HTTP (geen sleutel 401, foute sleutel van juiste lengte 401, juiste '
      + 'sleutel 200); het nieuwe lek gemeten met een eigen verkenningsscript tegen de echte '
      + 'server en vastgelegd in api/test/sec47-foutmuur.test.mjs (26/26 met de reparatie, 15/26 '
      + 'zonder)',
  },
  /* TWEE VAN DE DRIE GENOEMDE VOORZIENINGEN BESTAAN WEL, en dat is nagemeten en
     niet nagelezen. De oude grond noemde gegevensinzage, pseudonimisering en
     veilige uploads als ontbrekend.
       · GEGEVENSINZAGE bestaat: `GET /r/:id/inzage` met de ondertekende
         verwijzing, en V11 §4 beschrijft hem zelf.
       · PSEUDONIMISERING bestaat: `noteerAanvragerSleutel()` in
         api/rapport/index.js schrijft `aanvrager_sleutel` én `sleutel` in de
         meta, direct na `opslag.maakAan()`, met het e-mailadres NIET in de
         bytes. Daarmee is `vindVoorSleutel()` vindbaar en werkt verwijdering op
         e-mailadres. V11 §4 zei daarover nog "NOG NIET UITVOERBAAR" — dat veld
         was verouderd.
     Wat van de drie overblijft is VEILIGE UPLOADS. */
  'SEC-04': {
    reden: null,
    /* TWEE PAKKETTEN SCHREVEN HIER TEGENGESTELD, en dat is bij de samenvoeging
       beslecht door te METEN. Het ene schreef dat er na meting nog TWEE
       voorzieningen ontbraken — veilige uploads en de vaststelling — het andere
       dat alle elf bestaan. Nagemeten op de samengevoegde boom:
       `api/rapport/uploads.js` bestaat (11.706 bytes) met
       `api/test/sec46-uploads.test.mjs` ernaast, en SEC-04 staat in het
       register op LOKAAL_OPERATIONEEL. Het pakket dat de uploads BOUWDE heeft
       dus recht; het andere schreef zijn grond voordat die bouw landde. */
    grond: 'VERVALLEN op 5 december 2026: dit requirement staat sinds die dag op '
      + 'LOKAAL_OPERATIONEEL. De grond hier noemde drie ontbrekende voorzieningen van §46 — '
      + 'gegevensinzage, pseudonimisering en veilige uploads. Nagemeten: de eerste twee waren die '
      + 'dag al AANWEZIG EN AANGESLOTEN, en de derde is die dag gebouwd. Alle elf technische '
      + 'voorzieningen van §46 bestaan dus. Wat overblijft is het CONCEPTBELEID, en dat is geen '
      + 'gedeeltelijke implementatie maar een vaststelling door de directie: het staat als V11 in '
      + 'docs/RELEASE-VOORWAARDEN.md en het acceptatiecriterium van dit requirement verbiedt '
      + 'letterlijk een definitief juridisch besluit namens de directie. Een reden in dit register '
      + 'zou werk laten zien dat hier niet hoort te gebeuren.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'gegevensinzage gemeten als route GET /r/:id/inzage in api/server.js met '
      + 'api/test/privacy-doelbinding-en-inzage.test.mjs 36/36 groen; pseudonimisering gemeten als '
      + 'de aanroep noteerAanvragerSleutel() op api/rapport/index.js:323 met '
      + 'api/test/aanvragersleutel-bij-aanmaken.test.mjs groen; veilige uploads gebouwd in '
      + 'api/rapport/uploads.js plus de opslag- en routehelft, met api/test/sec46-uploads.test.mjs '
      + '36/36 groen en twee tegenproeven (33/36 en 31/36). V11 gelezen op 5 december en nog '
      + 'steeds niet vastgesteld.',
  },
  /* ==========================================================================
     SEC-06 IS NIEUW GEREGISTREERD OP 5 DECEMBER 2026, EN ZIJN GROND IS EEN
     ONTBREKENDE METING EN GEEN ONTBREKENDE CODE.
     --------------------------------------------------------------------------
     §45 stelt vijf regels. Vier zijn gemeten en gehaald: elk gevolgd bestand
     is beoordeeld (2.980 van 2.980, 0 onbeoordeeld), het onderscheid loopt
     over de negen categorieën die UIT de opdracht worden gelezen, de veilige
     scheiding is VOORBEREID als gekeurde boom zonder dat er een tak is
     gemaakt, en er is in deze ronde niets gepusht.

     DE VIJFDE REGEL IS "Gebruik bestaande private infrastructuur wanneer
     beschikbaar en toegestaan", en die is in deze werkboom NERGENS gemeten:
     de zin komt in geen enkel bestand buiten de opdrachttekst voor. Of er zo'n
     bestemming bestaat en mag worden gebruikt, is geen uitkomst die hier te
     meten valt — het is een antwoord van de directie of van de houder van die
     infrastructuur. Daarom EXTERNE_TOEGANG en niet IMPLEMENTATIE: er valt
     zonder dat antwoord geen regel code te schrijven.

     EN ER IS EEN TWEEDE GEMETEN FEIT ONDER DEZELFDE REDEN, dat hier staat
     omdat het anders stil wegvalt: 40 van de 673 niet-geschikte bestanden
     staan AL op origin/main. Ze er afhalen is een destructieve wijziging in
     bestaande historie op een publieke remote, en §5 verbiedt dat zonder
     aantoonbare bevoegdheid. De voorbereiding dekt ze wél: de gebouwde boom is
     een WORTELcommit met nul ouders, dus die veertig zitten niet in zijn
     historie.
     ====================================================================== */
  'SEC-06': {
    reden: 'EXTERNE_TOEGANG',
    grond: 'VIER VAN DE VIJF REGELS VAN §45 ZIJN GEMETEN EN GEHAALD: elk gevolgd bestand is '
      + 'beoordeeld met 0 onbeoordeeld en 0 dode regels (gemeten op 5 december 2026: 3.025 van de '
      + '3.025), het onderscheid loopt over de negen categorieën die uit §45 zelf worden gelezen, '
      + 'de veilige scheiding is VOORBEREID als gekeurde boom (2.358 toegelaten, 667 geweigerd, '
      + 'zeven controles op GOED) zonder dat er een tak is gemaakt, en er is niets gepusht. '
      + 'DRIE DINGEN ZIJN OP 5 DECEMBER 2026 BIJ DE EERDERE STAND GEKOMEN, en de aantallen zijn '
      + 'daardoor BEWOGEN in plaats van bijgesteld. (1) De classificatie is GECORRIGEERD: '
      + '`scripts/rapport/financieel/**` stond op NEE en staat nu op ALLEEN_ZONDER_WAARDEN, omdat '
      + 'de schone boom met die map op NEE de acquisitiedienst NIET KAN STARTEN — gemeten als '
      + 'ERR_MODULE_NOT_FOUND op lekpoort.mjs vóór listen(), opgeschreven als V13 in '
      + 'docs/RELEASE-VOORWAARDEN.md. Een boom met de rekenkern en zonder zijn lekpoort is niet '
      + 'schoner maar onbewaakt; de WAARDEN blijven buiten de release, want data/prijzen/** blijft '
      + 'NEE. (2) Controle 5 van schonebranch.mjs vroeg "nul ouders" en meet nu "elke commit in de '
      + 'keten draagt een boom die §45 toelaat" — dezelfde eis, in de vorm die ook een VERVOLGrelease '
      + 'kan keuren. (3) Er is een ONAFHANKELIJKE tweede keuring bijgekomen, '
      + '`scripts/release/herkeuring.mjs`, die de boom langs een andere noemer meet dan de '
      + 'classificatie die hem heeft gebouwd; §4 (A2) vraagt die controle met zoveel woorden. '
      + 'DE VIJFDE REGEL IS NIET GEMETEN: "Gebruik '
      + 'bestaande private infrastructuur wanneer beschikbaar en toegestaan" komt buiten de '
      + 'opdrachttekst in geen enkel bestand van deze werkboom voor. DE BESCHIKBAARHEIDSHELFT IS OP '
      + '5 DECEMBER 2026 WÉL GEMETEN, en daarmee is deze regel niet langer in zijn geheel NIET '
      + 'GEMETEN: bestaande private infrastructuur IS beschikbaar — hetzelfde GitHub-account '
      + '(MounirVB) draagt 16 private repositories en het ingelogde token heeft de scope `repo`. Wat '
      + 'overblijft is drietallig en niet tweetallig: beschikbaar = JA (gemeten), toegestaan voor '
      + 'DEZE 673 bestanden = NIET TE METEN, want dat is een besluit van de directie of van de '
      + 'houder van die infrastructuur. TWEEDE GEMETEN FEIT ONDER DEZELFDE '
      + 'REDEN: 40 van de 673 geweigerde bestanden staan al op origin/main — alle veertig ontwerp- '
      + 'en SEO-documenten onder docs/, geen sleutel en geen prijsconfiguratie. Ze van de remote '
      + 'halen is een destructieve historiewijziging op een publieke repository en valt onder de '
      + 'verboden handelingen van §5.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'node scripts/release/classificatie.mjs op 5 december 2026 in deze werkboom: '
      + 'UITSLAG = CLASSIFICATIE VOLLEDIG, 3.025 gevolgd, 9 categorieën, 0 ongeclassificeerd, 667 '
      + 'niet geschikt en gevolgd, 40 daarvan al op origin/main (uit het JSON-veld '
      + '`niet_geschikt_en_gepusht`, bestand voor bestand nagelezen). node '
      + 'scripts/release/schonebranch.mjs: EINDOORDEEL SCHONE BOOM GEBOUWD EN GEKEURD, '
      + '2.358 toegelaten / 667 niet meegegaan / 0 onbeoordeeld, zeven controles GOED, '
      + 'wortelcommit met 0 ouders, geen tak gemaakt. '
      + 'EN DE ONAFHANKELIJKE TWEEDE KEURING, langs een andere noemer: node '
      + 'scripts/release/herkeuring.mjs leest de twaalf posten van §4 uit de opdracht zelf en legt '
      + 'ze op de INHOUD van de boom — 0 ongedekte posten, 0 ONEENS in de kruisloop met '
      + 'schonebranch.mjs, 1 post op NIET GEMETEN met grond (databronrechten), en 2 BEVINDINGEN die '
      + 'als V15 zijn opgeschreven: de twee pandadressen met huisnummertoevoeging die V12 zelf een '
      + 'persoonsgegeven noemt, staan nog in vijf bestanden van de boom. Met '
      + '--startproef: de modulegraaf sluit (142 modules vanaf 2 ingangen, 0 open import) en '
      + 'node api/server.js draaide 12 s uit de uitgepakte boom zonder te vallen; met de '
      + 'classificatiecorrectie TERUGGEDRAAID gaf diezelfde proef 5 open imports en '
      + 'ERR_MODULE_NOT_FOUND. De vijfde regel gezocht met git grep over de '
      + 'GEVOLGDE bestanden: vóór deze registratie 1 treffer, en dat is regel 1223 van '
      + 'docs/strategisch-dossier/01-opdracht-final-completion.md zelf. Toetsen '
      + 'scripts/release/test/classificatie.test.mjs 18/18 en '
      + 'scripts/release/test/schonebranch.test.mjs 10/10. AANVULLEND GEMETEN OP 5 DECEMBER 2026 '
      + 'voor §19 stap 1 en 2: `gh auth status` geeft ingelogd als MounirVB met de scopes gist, '
      + 'read:org, repo en workflow; `gh repo list --visibility private` geeft 16 private '
      + 'repositories. De zeven stappen staan in scripts/release/externetoegang.mjs en worden door '
      + 'scripts/release/test/externetoegang.test.mjs 17/17 gemeten. Toetsen van de keuringslaag '
      + 'op 5 december 2026: scripts/release/test/herkeuring.test.mjs 35/35 en '
      + 'scripts/release/test/schonebranch.test.mjs met de drie nieuwe vervolgproeven erbij',
    lokale_helft: {
      wat: 'de volledige classificatie van elk gevolgd bestand over de negen categorieën, de '
        + 'gebouwde en gekeurde schone boom die de geweigerde bestanden niet draagt en ook niet in '
        + 'zijn historie heeft, de ONAFHANKELIJKE herkeuring van die boom langs een andere noemer, '
        + 'en de herhaalbare weg om nieuwe geaccepteerde wijzigingen op te nemen (--vervolg) zonder '
        + 'een bestaande tak te forceren',
      stand: 'GEDAAN op 5 december 2026 — elk gevolgd bestand beoordeeld (3.025), zeven controles '
        + 'op GOED, en de boom start werkelijk; wat overblijft is de BESTEMMING voor de 667, en die '
        + 'is hier niet te kiezen',
    },
  },
  'INT-04': {
    reden: 'EXTERNE_TOEGANG',
    grond: 'geometrie en rechtstreekse levering staan op ONBEKEND omdat er GEEN aanvraag bij IBIS '
      + 'is gedaan — het contract zegt dat zelf, en een aanvraag bij een derde partij is precies '
      + 'wat §5 uitsluit. De toegangsstand is wél gemeten (DescribeFeatureType HTTP 200, 56 '
      + 'attributen). ONDERZOCHT OP 5 DECEMBER op een lokale helft: die is er, en zij is af — het '
      + 'contract draagt alle negen onderdelen van §53, de 56 attributen met hun afbeelding en 8 '
      + 'gemeten vallen. Er is geen code die zonder de aanvraag te schrijven valt.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'scripts/rapport/bedrijventerreinen/test/contract.test.mjs gedraaid op 5 december '
      + 'in deze werkboom, samen met scripts/rapport/gebiedsprofielen/test/bronmeting.test.mjs: '
      + '45/45 groen',
    lokale_helft: {
      wat: 'het importcontract, de attribuutafbeelding en de gemeten toegangsstand',
      stand: 'GEDAAN — alleen de aanvraag zelf blijft extern',
    },
  },
  /* ==========================================================================
     DE GROND VAN INT-05 IS OP 5 DECEMBER 2026 IN TWEEËN GESPLITST, EN DE
     MAKKELIJKSTE HELFT BLEEK GEEN EXTERNE BLOKKADE.
     --------------------------------------------------------------------------
     De oude grond zei: "er is geen echte GSC- of GA4-export in de repository".
     Dat is waar, maar het verzweeg de vraag die §19 stap 1 stelt — is er al
     toegestane TOEGANG? Gemeten met de sleutel die al in de bestaande
     infrastructuur staat (INTEL_GCS_SLEUTEL op vibe-intel-worker, GCP-project
     vibe-energy-509410), zonder die sleutel ooit af te drukken:

       JWT webmasters.readonly   → HTTP 200
       GET /webmasters/v3/sites  → HTTP 200, sc-domain:vibeenergy.nl,
                                   machtiging siteFullUser
       JWT analytics.readonly    → HTTP 200
       GET GA4 accountSummaries  → HTTP 403, analyticsadmin.googleapis.com
                                   staat uit in GCP-project 982954656950

     DE SEARCH CONSOLE-KANT IS DUS NIET EXTERN GEBLOKKEERD. Er valt niets aan
     te vragen: de toegang is er, zij werkt, en de property staat op volledige
     toegang. Wat daar overbleef was LOKAAL werk — een echte export ophalen en
     de kolomnamen van INFERRED naar GEMETEN brengen.

     DAT LOKALE WERK IS OP DIEZELFDE DAG GEDAAN, en deze toelichting zegt dat
     met zijn eigen meting: `scripts/seo/analytics/gsc-api.mjs` haalde 333
     pagina's en 821 zoekvragen op over 2026-11-05 t/m 2026-12-02, de vijf
     API-veldnamen staan als GEMETEN in `KOLOMHERKOMST`, en de daaruit
     geschreven CSV is door `leesPrestatieExport()` zelf gelezen. Wat NIET is
     gemeten en dus INFERRED blijft: de kopregel van een CSV die iemand in de
     interface aanklikt. De API is niet de interface, en die twee onder één
     stempel zetten zou een gemeten merk op een ongeziene naam plakken.

     DE GA4-KANT BLIJFT EXTERN, maar niet om een sleutel. Wat ontbreekt is één
     schakelaar in een BESTAAND Vibe-account. Dat is het verschil dat §18 vraagt
     tussen 'configuratie ontbreekt' en 'bevoegdheid ontbreekt', en het is wat
     §19 stap 7 bedoelt met "isoleer uitsluitend de werkelijk ontbrekende
     toegang".

     DE REDEN BLIJFT DAAROM EXTERNE_TOEGANG — het requirement dekt GSC ÉN GA4,
     en de GA4-helft vraagt een handeling die alleen de accounthouder kan doen.
     Maar de grond is nu scherper en noemt beide helften apart, zoals DATA-04
     eerder leerde: twee gronden onder één reden laten de makkelijkste helft
     meeliften op de moeilijkste.

     EN ER IS EEN VERJAARDE METING WEERLEGD. intelligence/src/analytics/gsc.ts
     draagt in zijn kop de meting van 1 november 2026: "de SLEUTEL werkt; de API
     staat UIT" met HTTP 403 op sites.list. Die is op 5 december 2026 HTTP 200.
     Een meting in een codecommentaar verjaart zonder dat iets omvalt; daarom
     staat zij nu in een meetstand (scripts/release/infrastructuur.mjs --google,
     uitslag in data/infrastructuur/railway-productie.json).
     ====================================================================== */
  'INT-05': {
    reden: 'EXTERNE_TOEGANG',
    grond: 'DE TWEE KANTEN VAN DIT REQUIREMENT STAAN ER VERSCHILLEND VOOR, en dat is op 5 december '
      + '2026 gemeten.\n'
      + '  SEARCH CONSOLE — GEEN EXTERNE BLOKKADE MEER. Met de sleutel die al in de bestaande '
      + 'infrastructuur staat (INTEL_GCS_SLEUTEL op vibe-intel-worker, GCP-project '
      + 'vibe-energy-509410) geeft het JWT-token HTTP 200 en `GET /webmasters/v3/sites` HTTP 200 '
      + 'met property sc-domain:vibeenergy.nl en machtiging siteFullUser. Er valt niets aan te '
      + 'vragen. Wat hier overblijft is LOKAAL: een echte export ophalen en de kolomnamen van '
      + 'INFERRED naar GEMETEN brengen in scripts/seo/analytics/prestatie-export.mjs.\n'
      + '  ANALYTICS 4 — WEL EXTERN, MAAR NIET OM EEN SLEUTEL. Dezelfde sleutel levert ook voor '
      + 'analytics.readonly een token (HTTP 200), maar `GET /v1beta/accountSummaries` geeft HTTP '
      + '403 met de reden dat analyticsadmin.googleapis.com in GCP-project 982954656950 uit staat. '
      + 'Dat is één schakelaar in een bestaand Vibe-account en geen nieuwe toegang.\n'
      + 'De drie acceptatiecriteria zijn elk gehaald en de keten reikt sinds ronde 3 tot de gewonnen '
      + 'opdracht met opdrachtwaarde. De oude grond — "er is geen echte GSC- of GA4-export in de '
      + 'repository, dus staan alle kolomnamen als INFERRED gemarkeerd" — is feitelijk nog juist, '
      + 'maar liet de helft die werkt meeliften op de helft die niet werkt.\n'
      + 'TWEEDE EXTERNE GROND, los van Google en op 5 december 2026 gemeten voor §14: een '
      + 'Calendly-BOEKING levert geen lead in dit platform. `grep -rl calendly api/` geeft nul '
      + 'bestanden — er is geen webhook en geen import. De herkomst die de veertig '
      + 'afspraakknoppen nu meedragen, is daarom terug te vinden IN CALENDLY (het veld '
      + '`Invitee.tracking` uit zijn eigen OpenAPI-schema) en niet in de eigen lead. Die laatste '
      + 'stap vraagt een Calendly-sleutel of een webhook-URL in een account dat hier niet is. De '
      + 'EIGEN keten loopt langs /aanvraag en de nevenroute, en die sluit wel: lead, '
      + 'businesscase en offerte dragen alle drie de bron.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'scripts/seo/analytics/test/gewonnen-opdracht-keten.test.mjs en '
      + 'api/test/gewonnen-opdracht.test.mjs op 4 december: 70/70 groen; keten.mjs draagt zes '
      + 'schakels van landingspagina tot offerte-overdracht plus gewonnenOpdracht(). Hergemeten op '
      + '5 december: de zes suites in scripts/seo/analytics/test/ samen 134/134 groen, waaronder '
      + 'scripts/seo/analytics/test/int05-herstelronde.test.mjs. DE TOEGANGSMETING IS OP DEZELFDE '
      + 'DAG GEDAAN met `railway run --service vibe-intel-worker -- node '
      + 'scripts/release/infrastructuur.mjs --google --schrijf`, read-only en zonder de sleutel af '
      + 'te drukken: GSC token 200 / sites 200 met één property op siteFullUser, GA4 token 200 / '
      + 'accountSummaries 403 met de API-uit-reden. De uitslag staat in '
      + 'data/infrastructuur/railway-productie.json onder `google_toegang` en wordt door '
      + 'scripts/release/externetoegang.mjs tot een kanaalstand verwerkt '
      + '(AANWEZIG_EN_WERKEND respectievelijk AANWEZIG_MAAR_GEWEIGERD)',
    lokale_helft: {
      wat: 'de hele attributieketen, de inleeslaag voor GSC- en GA4-exports met Nederlandse en '
        + 'Engelse kopregels, de verzinselpoort en het OAuth-contract zonder aanroep — plus, sinds '
        + 'de toegangsmeting, het ophalen van een ECHTE Search Console-export met de sleutel die er '
        + 'al is, zodat de kolomnamen van INFERRED naar GEMETEN kunnen, en de commerciële '
        + 'monitoring die §28 vraagt',
      stand: 'GEDAAN, OOK DE ECHTE EXPORT — en dat is de wijziging van 5 december 2026. '
        + 'scripts/seo/analytics/gsc-api.mjs haalt met de bestaande sleutel een werkelijke export '
        + 'op (token 200, sites 200 met één property sc-domain:vibeenergy.nl op siteFullUser, '
        + 'searchAnalytics.query 200 met 333 pagina\'s en 821 zoekvragen over 2026-11-05 t/m '
        + '2026-12-02, zes verzoeken, geen sleutelwaarde afgedrukt). De vijf namen page, clicks, '
        + 'impressions, ctr en position staan daarmee als GEMETEN in KOLOMHERKOMST van '
        + 'prestatie-export.mjs; de Nederlandse kopregels van een handmatige CSV-download blijven '
        + 'INFERRED, want de API is niet de interface. scripts/seo/analytics/monitoring.mjs draagt '
        + 'de zeventien metingen van §28, elk met een bron of met ONTBREEKT en een reden — nooit '
        + 'een nul waar niets is gemeten. scripts/seo/analytics/ga4.mjs draagt de Data '
        + 'API-client, de methodenaam en de testadapter, zodat er na de schakelaar niets meer te '
        + 'bouwen valt. Toetsen: scripts/seo/analytics/test 172/172 groen. '
        + 'EXTERN BLIJFT ALLEEN DE GA4-KANT, en daar is de ontbrekende handeling één schakelaar in '
        + 'een bestaand Vibe-GCP-project en geen nieuwe sleutel; zij staat geïsoleerd in '
        + 'DE_ENE_HANDELING in ga4.mjs. De Calendly-kant staat in de grond hierboven: die boeking '
        + 'levert geen lead in dit platform, en dat is een tweede externe grond los van Google. '
        + 'OP 6 DECEMBER 2026 IS DIE EXPORT OOK IN HET DATACONTRACT BELAND (G-2ba3e154). De '
        + 'export van 5 december was een MEETING; `gsc_inventaris` in '
        + 'data/seo/historische-urls.json stond daarna nog op NOT_AVAILABLE met 0 URL\'s, en '
        + '`dekking.gsc_api` droeg nog de grond "geen GSC-credentials en geen GSC-API-client in de '
        + 'code". `scripts/seo/gsc-import.mjs --api` leent de bestaande client en legt de rijen in '
        + 'hetzelfde datacontract: gemeten 414 rijen in één vraag, 392 unieke genormaliseerde '
        + 'URL\'s over 2025-08-11 tot 2026-12-03, bladering afgerond dus VOLLEDIG, en '
        + '`historische-urls.mjs` classificeert 633 URL\'s met hun zoekprestatie. Wat de API NIET '
        + 'levert staat als `wat_dit_niet_is` IN de inventaris: zoekdata is geen '
        + 'dekkingsrapportage, dus de 7.728 niet-gevonden URL\'s komen hier niet uit. '
        + 'EN ÉÉN NAAD BLIJFT AANTOONBAAR GEBLOKKEERD (G-bb39b86f): de twee GSC-lagen — '
        + 'intelligence/src/analytics/gsc.ts en scripts/seo/analytics/gsc-api.mjs — kunnen niet uit '
        + 'één implementatie lezen zolang `rootDirectory: intelligence` geldt '
        + '(intelligence/deploy/railway.md:49), want dan zit `scripts/` niet in die containers. '
        + 'Gemeten: nul bestanden onder intelligence/src steken die grens over. Dat is geen '
        + 'eigendomsgrens maar een bevoegd besluit over de architectuur of over drie '
        + 'servicewijzigingen',
    },
  },
  'PROD-02': {
    reden: null,
    grond: 'VERVALLEN op 5 december 2026: dit requirement staat sinds die dag op '
      + 'LOKAAL_OPERATIONEEL. De grond was juist en is weggenomen — negen van de twaalf onderdelen '
      + 'van §57 hadden geen eigen vlag, en die negen zijn gebouwd. scripts/vlaggen.mjs draagt alle '
      + 'twaalf; elke vlag is aan en uit gezet op dezelfde invoer en gaf twaalf keer een gemeten '
      + 'verschil. De acceptatie — onbedoelde publieke activering is niet mogelijk — is een '
      + 'INVARIANT geworden en geen afspraak: valideerRegister() weigert een vlag met publiek: true '
      + 'en standaard: true, en die validatie draait bij het laden van de module.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'scripts/test/vlaggen.test.mjs 20/20 en '
      + 'api/test/beheer-vlaggen-en-synchronisaties.test.mjs 16/16, plus drie negatieve proeven: '
      + 'de vlagcontrole uit conversiepropositie.mjs halen maakt de suite 19/1, de invariant '
      + 'schenden laat de module niet laden (0/1), en de `||`-fout terugzetten maakt hem 13/7',
  },
  'ACC-04': {
    reden: null,
    grond: 'VERVALLEN op 5 december 2026: dit requirement staat sinds die dag op '
      + 'LOKAAL_OPERATIONEEL. De grond is NAGEMETEN en viel in drie stukken uiteen. Eén stuk hield '
      + 'en is weggenomen: de aanvraagreis kende geen veld voor een bedrijventerrein, en '
      + '`valideer()` liet een meegestuurde naam stil vallen — het veld bestaat nu, verschijnt bij '
      + 'precies één vastgoedtype, geldt niet als locatie en komt in de lead met herkomstklasse '
      + 'DOOR_GEBRUIKER_VERSTREKT plus het signaal `bedrijventerrein_benoemd`; gemeten 21/21 op '
      + 'desktop 1440 en 21/21 op het mobiele profiel. Twee stukken waren VEROUDERD: de '
      + 'gegevensupload had sinds commit 625ffb75 wél een route (die nu ook een oppervlak heeft, '
      + 'naast BEIDE uitkomsten), en bronuitval was sinds commit 6bd9139d al een reis — zij meet nu '
      + 'beide helften in plaats van alleen 1440. Het vierde stuk is GEMETEN niet van toepassing en '
      + 'geen gat: de licentiepoort van de Authority-producten kent geen publieke uitgiftestand en '
      + 'railpack.json sluit `uitvoer` uit van het artefact, dus er is geen bezoeker die er langs '
      + 'kan. Die drie metingen zitten in het eindoordeel van scripts/browsertest/veertien.mjs, dat '
      + 'de veertien uitbreidingen uit §64 van de ORDER leest in plaats van ze op te schrijven: '
      + '14 van 14 gedekt, 0 gaten, 0 verdwaalde posten. En twee reizen die het GATENREGISTER als '
      + 'ontbrekend noteerde bestaan nu ook: het Dashboard (G-8585b073) en de niveauovergang 1 → 2 '
      + 'vanaf het beheerscherm (G-302df785), beide op desktop én mobiel, beide met hun weigering '
      + 'als eigen stap. EEN VIJFDE REIS IS OP 5 DECEMBER 2026 GEMETEN EN GEREPAREERD, uit FA §15 '
      + 'en niet uit §64: de GEBIEDSREIS beloofde een pand. Wie met `type=gebied` binnenkwam — 352 '
      + 'pagina\'s dragen zo\'n knop — zag stap 2 als "Uw pand" en tijdens het wachten "Uw pand '
      + 'opzoeken in de Basisregistratie…" en "Het gebouw en het dak ophalen…", terwijl `MODULES` '
      + 'de dak- en gebouwmodule voor `entiteit: \'gebied\'` uitsluit en die twee stappen daar dus '
      + 'niet eens gebeuren. Er zijn nu twee statuslijsten, de gebiedslijst noemt geen pand, geen '
      + 'dak en geen gebouw, en de omschakeling hangt aan de GEKOZEN soort en niet aan de URL — '
      + 'dezelfde grond als bij het terreinveld. Daarbij staat er een leesblok dat de vervolgstap '
      + 'noemt, volledig uit het ondertekende `vervolg`-pad van de server, zodat die route niet '
      + 'langer een laag met nul gebruikers is.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'ERBIJ OP 6 DECEMBER 2026 — DE PROPERTY-UITKOMST (G-b1b4f005). '
      + '`node scripts/browsertest/propertyreis.mjs` EINDOORDEEL PASS over 4 gevallen in 2 helften: '
      + 'document in de browser true (150 kB en 137 kB application/pdf), dezelfde ondertekende '
      + 'verwijzing ZONDER handtekening HTTP 404, vingerafdruk gelijk true. De bytes komen van de '
      + 'PAGINA — `fetch()` uit de oorsprong van de site, SHA-256 in `crypto.subtle` — en de '
      + 'tekstmeting geldt alleen bij gelijke vingerafdruk, want een PDF is in Chrome niet uit '
      + '`document` te lezen en een meting buiten de browser om zou dezelfde categoriefout zijn als '
      + 'een Firefox-USER-AGENT. Bij het appartement staan alle zes geëiste posten op ja, waaronder '
      + '"dak hoort bij het gebouw en niet bij één woning" met de grond erbij (30 eenheden onder dit '
      + 'dak) en de post die een belofte VERBIEDT; bij het pand het dakoppervlak en de bron. '
      + 'scripts/browsertest/test/propertyreis.test.mjs 17/17, met de echte opmaak als fixture en '
      + 'twee negatieve proeven: met het weigeringspatroon terug op de letterlijke woorden van '
      + 'toerekening.mjs en zonder woordgrens voor het oppervlaklabel 14/17. DE TWEEDE MOTOR IS NIET '
      + 'GEMETEN en dat staat als derde stand in de uitslag: Gecko is op deze machine op acht '
      + 'kandidaatpaden niet aanwezig; `geckohelft()` leent firefox-bidi.mjs en haalt de motornaam '
      + 'uit `capabilities.browserName` van het protocol, nooit uit een User-Agent. '
      + 'EN ÉÉN BEVINDING UIT DIE REIS, niet weggewerkt: het kerndocument van een PAND draagt het '
      + 'bouwjaar en het oppervlak van het object niet, omdat `MODULES` de gebouwkenmerken '
      + '`kern: false` geeft en de webweg GET /r/:id alleen het kerndocument levert; de reis meldt '
      + 'dat met die oorzaak en wordt rood zodra die melding verouderd is. '
      + 'VOOR DEZE RONDE: scripts/browsertest-twaalf.mjs volledig gedraaid op 5 december 2026 in deze '
      + 'werkboom (24/24 reizen, twaalf pagina\'s × desktop 1440 en het MOBIEL-profiel uit '
      + 'echte-browser.mjs), scripts/browsertest/veertien.mjs EINDOORDEEL DEKKING VOLLEDIG '
      + '(8 BROWSERREIS, 5 KETENMETING, 1 NIET_VAN_TOEPASSING), '
      + 'scripts/browsertest/bronuitvalreis.mjs EINDOORDEEL PASS over vier ronden, '
      + 'scripts/browsertest/dashboardreis.mjs EINDOORDEEL PASS over beide helften, plus '
      + 'scripts/browsertest/test/veertien.test.mjs 21/21, '
      + 'scripts/browsertest/test/profielen.test.mjs 11/11, '
      + 'scripts/browsertest/test/dashboardreis.test.mjs 27/27, '
      + 'scripts/browsertest/test/bronuitval.test.mjs 8/8, '
      + 'scripts/browsertest/test/aanleverblok.test.mjs 10/10 en '
      + 'api/test/bedrijventerrein-in-de-keten.test.mjs 13/13. De hele suite op 5 december: '
      + '6861 toetsen, 0 fouten, 5 overgeslagen met reden. Vier negatieve proeven: de '
      + 'terreinregel uit aanvraag.js halen maakt de ketensuite 10/3, de lead- en opslagregels '
      + 'eruit halen maakt haar 9/4, de halve mobiele meting terugzetten maakt de '
      + 'profielensuite 7/4, en de aanleveraanroep uit toonLeeg() halen maakt de '
      + 'aanleverbloksuite 9/1. VOOR DE GEBIEDSREIS VAN FA §15 '
      + '(scripts/browsertest/test/collectieve-reis.test.mjs 11/11): zij meet de STRUCTUUR die een '
      + 'browserreis hier niet kan halen, want de gebiedsroute is in '
      + 'scripts/browsertest-aanvraagreis.mjs niet af te dwingen zonder een gemeente te verzinnen '
      + 'waarvan de gebiedsrapportage gegarandeerd lukt, en zo\'n gemeente is een pin die bij de '
      + 'eerste databron-update omvalt. Negatieve proef: de statuslijstkeuze uit volgStatus() '
      + 'halen maakt die suite 10/1. En zij vond een defect in mijn eigen plaatsing: het leesblok '
      + 'stond tussen #status-klaar en #status-leeg en kwam daarmee boven de melding "wij kunnen '
      + 'hier geen rapportage van maken" in beeld; het staat nu naast het uploadblok.',
  },
  'ACC-05': {
    reden: null,
    grond: 'VERVALLEN op 5 december 2026: dit requirement staat sinds die dag op '
      + 'LOKAAL_OPERATIONEEL. De grond was juist op het moment dat hij werd geschreven en is '
      + 'weggenomen. Hij zei dat de reparaties die de schaalbaarheidsreview van §66 aanwijst niet '
      + 'waren doorgevoerd; nagemeten op de code zijn alle zes hoofdzaken uit het bewijsveld en '
      + 'alle zeven HOGE bevindingen over de betrouwbaarheid van de meting nu geimplementeerd — de '
      + 'vier onvalideerde wachtrijgrenzen (één lezer grensUitOmgeving() met boven- EN ondergrens), '
      + 'de geheugenmeting over de procesboom naast de ondergrens, de gemeten_weg van onderdeel 2, '
      + 'de begrensde opruiming, de afkapping die zichzelf meldt en het kwantielvoorbehoud dat niet '
      + 'meer aan n < 20 hangt. Daar kwamen deze sessie drie gemeten defecten bij die niemand had '
      + 'aangewezen: de proef mat een server die zij niet had gestart (bezette poort, GEMETEN 4/12 '
      + 'met exitcode 0), een mislukking droeg haar statuscode niet, en de NAAD-toets op de '
      + 'procesboom haalde zijn drempel met `ps` in plaats van met het kleinkind. Alle drie '
      + 'gerepareerd met een regressietoets die zonder de reparatie aantoonbaar faalt.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'node scripts/qa/schaalbaarheid.mjs --licht --json gedraaid op 5 december 2026: '
      + 'GEMETEN 10/12, 1 NIET VAN TOEPASSING (er is geen database), 1 NIET GEMETEN met reden '
      + '(de SEO-bouw schrijft gecommitte HTML in de wortel), foutpercentage 0 op alle tien, '
      + 'herstel GEREED in 2.023 ms, piek procesboom 1.210,8 MB tegen 203,3 MB voor het '
      + 'serverproces alleen over 45 bemonsteringen. scripts/qa/test/schaalbaarheid.test.mjs 19/19 '
      + 'en scripts/qa/test/schaalbaarheid-instrument.test.mjs 40/40; de hele map '
      + 'scripts/qa/test/ 193/193. Negatieve proeven: met de pre-reparatiebron faalt het '
      + 'instrument 28/3/9-geannuleerd, en een boomOnder() die alleen de eerste laag kinderen telt '
      + 'komt door de OUDE NAAD-toets heen (1/1 PASS) en valt op de nieuwe om',
  },
  'ACC-06': {
    reden: null,
    grond: 'VERVALLEN op 5 december 2026: dit requirement staat sinds die dag op '
      + 'LOKAAL_OPERATIONEEL. De oude grond zei "negentien van de dertig kritieke '
      + 'reviewbevindingen staan open"; dat was de stand van 3 december en hij was bij nameting '
      + 'onjuist. Gemeten: scripts/qa/kritieke-bevindingen.json draagt 30 van de 30 kritieke '
      + 'bevindingen, nul OPEN en nul NIET_VERANTWOORD — 28 OPGELOST en 2 DEELS_OPGELOST. Wat '
      + 'WEL openstond was de andere helft van §66, en die stond in geen enkele grond: "Herhaal '
      + 'relevante tests na reparatie" werd niet gemeten. De rol keek met existsSync of het '
      + 'genoemde toetsbestand BESTOND, dus een bestaande maar rode, lege of niet-ladende toets '
      + 'kwam even goed door als HERSTELD. Dat is nu een echte herhaling (--hertoets), met een '
      + 'vijfde stand HERSTELD_TOETS_ROOD en een drietallige uitslag waarin null NIET GEDRAAID '
      + 'betekent. Bevinding 8a is daarbij dicht gegaan op het ARTEFACT in plaats van op de '
      + 'generator. De 2 DEELS_OPGELOST zijn de uitrolbesluiten V9 en V10 en zijn GEEN '
      + 'ontbrekende lokale implementatie; zij staan in docs/RELEASE-VOORWAARDEN.md.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'node scripts/qa/reviewrol.mjs --hertoets --streng geeft exitcode 0 met '
      + 'EINDOORDEEL VOLLEDIG — 19/19 gereviewd, 24 betrokken toetsbestanden opnieuw gedraaid, '
      + '30 van de 30 bevindingen groen, 0 rood, 0 niet gedraaid (171,6 s). '
      + 'scripts/qa/test/reviewrol-hertoets.test.mjs 18/18 en '
      + 'scripts/seo/test/areaserved-uitgeleverd.test.mjs 5/5; de eerste is bewezen rood zonder '
      + 'de reparatie (2 van 18 falend met de standbeslissing uit, 3 van 18 met de '
      + 'NODE_TEST_CONTEXT-wis uit)',
  },
  /* ==========================================================================
     PROD-07 IS NIET GEDEELTELIJK, EN DAT IS EEN ONDERSCHEID EN GEEN GUNST
     --------------------------------------------------------------------------
     Deze post staat hier met `reden: null` omdat zij anders zou ontbreken in
     het register dat de lezer gebruikt om te zien waar nog werk ligt — en dan
     zou hij moeten gokken of §24 nu wel of niet open is.

     HET VERSCHIL MET GEDEELTELIJK is dat er geen lokale helft meer te doen is.
     Bij een gedeeltelijk requirement ontbreekt implementatie, integratie,
     acceptatie of testdekking. Hier ontbreekt alleen de HANDELING, en die is
     met opzet niet gedaan: §24 sluit af met "voer uitsluitend preflight,
     dry-run en toegestane geïsoleerde tests uit". Hem op GEDEELTELIJK zetten
     zou lezen als "er valt nog code te schrijven", en dat is onwaar; hem op
     LOKAAL_OPERATIONEEL zetten zou lezen als "er valt niets meer te doen", en
     dat is óók onwaar. WACHT_OP_ACTIVERING is precies de derde stand.
     ======================================================================== */
  'PROD-07': {
    reden: null,
    grond: 'NIET GEDEELTELIJK, en daarom staat er geen reden bij: dit requirement staat op '
      + 'WACHT_OP_ACTIVERING. De vijftien onderdelen van FA §24 zijn alle vijftien een stap met '
      + 'een gemeten uitslag, de vier modi zijn onderscheiden, de idempotentie is een eigenschap '
      + 'met een eigen toets, en een afgebroken draai laat niets half staan. Wat ontbreekt is '
      + 'uitsluitend het DRAAIEN van de geautoriseerde activering, en dat is geen ontbrekende '
      + 'implementatie maar een productiebevoegdheid: de modus vraagt drie onafhankelijke '
      + 'factoren en §24 verbiedt haar uitvoeren in deze ronde. De handeling erachter — de ene '
      + 'gecontroleerde releasebron als LOKALE ref vastzetten — is gebouwd mét terugdraaiweg en '
      + 'is niet uitgevoerd.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'node scripts/activeer.mjs geeft exitcode 0 met 15 GOED, 0 FOUT, 0 NIET GEMETEN '
      + 'en 1 OVERGESLAGEN (de veranderende handeling, die in een leesmodus niet wordt '
      + 'aangeroepen); --modus droogloop geeft exitcode 0 met 15 GOED en 0 FOUT, met GET /health '
      + '200 en de interne route 503 zonder sleutel. Twee draaien gaven dezelfde EINDSTAND. '
      + 'scripts/test/activeringsprocedure.test.mjs 43/43 en '
      + 'scripts/test/activeringsgrenzen.test.mjs 23/23; de eerste is bewezen rood zonder de '
      + 'modusgrens (2 van 37 falend) en zonder de opvang van de uitvoer van de opstelling '
      + '(1 van 43 falend), de tweede zonder de HEAD-grendel (2 van 23 falend)',
  },

  /* ══════════════════════════════════════════════════════════════════════════
     OPL-04 — ERBIJ GEKOMEN OP 5 DECEMBER 2026, DOOR §11
     --------------------------------------------------------------------------
     Dit vak gaat de andere kant op dan de meeste hier. De blokken hierboven die
     op `reden: null` staan, zijn VERVALLEN: hun requirement bleek bij nameting
     af. OPL-04 is het omgekeerde — het stond op LOKAAL_OPERATIONEEL en zakt,
     omdat een meting zijn acceptatiecriterium weerspreekt.

     Dat is dezelfde beweging als bij NET-01 en GEO-01, alleen in de richting
     die zeldzamer is en daarom makkelijker blijft staan: een claim die te hoog
     staat, verdwijnt niet door hem te herlezen.
     ══════════════════════════════════════════════════════════════════════════ */
  'OPL-04': {
    /* ══════════════════════════════════════════════════════════════════════════
       VERVALLEN OP 6 DECEMBER 2026 — EN DAT IS DE DERDE RICHTING
       --------------------------------------------------------------------------
       Dit vak is binnen één etmaal twee keer van richting veranderd, en beide
       keren op een meting. Op 5 december ZAKTE OPL-04 van LOKAAL_OPERATIONEEL
       naar GEDEELTELIJK omdat 39 gaten zijn acceptatiecriterium weerspraken; op
       6 december staat het er weer boven omdat die 39 nul zijn.

       DAT MAAKT HET VERVAL NIET GOEDKOOP. De poort die dit vak bewaakt heeft de
       omkering zelf gevonden: `verantwoording.test.mjs` meldde "deze
       requirements dragen een reden en staan niet meer op GEDEELTELIJK; haal de
       reden weg" met `['OPL-04']` erbij, binnen dezelfde ronde waarin ik de
       status omzette. Zonder die toets had hier een reden blijven staan voor
       een requirement dat er niet meer onder valt — en dat is precies de vorm
       waarmee een dossier langzaam onwaar wordt.

       DE GROND BLIJFT STAAN, want zij was juist op haar eigen dag. Wat verandert
       is `reden: null`: de classificatie is vervallen, niet de meting.
       ══════════════════════════════════════════════════════════════════════════ */
    reden: null,
    grond: 'VERVALLEN OP 6 DECEMBER 2026, en gemeten: node docs/strategisch-dossier/'
      + 'verantwoording.mjs --json komt uit op 0 ZELF_UITVOERBAAR_OPEN over 303 verantwoorde gaten '
      + '(256 opgelost · 18 dubbel · 25 extern · 4 niet van toepassing · 0 belegd · 0 '
      + 'tegenstrijdig). De laatste vier gaten lagen op EIGENDOMSGRENZEN en niet op een blokkade — '
      + 'G-13b4726d, G-e5e7a550, G-0f9bad77 en G-daef74dd — en zijn gedicht. Daarmee is het '
      + 'acceptatiecriterium "alle zelfstandig uitvoerbare taken verwijderd" waar, en de twee '
      + 'andere onderdelen ook: acht gecombineerde acties met elk de elf velden van §77, en één '
      + 'centrale activeringsprocedure met 15 GOED / 0 FOUT in preflight én droogloop. '
      + 'DE OUDE GROND HIERONDER BLIJFT STAAN, want zij was juist op haar eigen dag — en de poort '
      + 'die deze omkering vond is `verantwoording.test.mjs`, die meldde dat hier een reden stond '
      + 'voor een requirement dat niet meer GEDEELTELIJK is. '
      + 'WAT ER OP 5 DECEMBER STOND: het acceptatiecriterium van dit requirement is "alle '
      + 'zelfstandig uitvoerbare taken '
      + 'verwijderd", en dat was op 5 december 2026 gemeten onwaar. §11 van de activeringsopdracht '
      + 'noemt BELEGD_BIJ_ANDER_PAKKET geen eindstatus; de 47 gaten die de vorige oplevering zo '
      + 'afsloot, zijn hercontroleerd tegen de code. ACHT veranderden van klasse — zes aantoonbaar '
      + 'opgelost (twee daarvan stonden open omdat hun sonde naar het bestand van vóór de reparatie '
      + 'keek), een aantoonbaar extern geblokkeerd, een dubbel met verwijzing — en NEGENENDERTIG '
      + 'staan open en zijn zelfstandig uitvoerbaar. Wat hier ontbreekt is dus geen regel in de '
      + 'actielijst maar IMPLEMENTATIE: 39 gaten met elk een pad en een sonde die het gebrek nog '
      + 'meet. Zij staan bij naam in de uitvoer van docs/strategisch-dossier/verantwoording.mjs '
      + 'onder GEEN EINDSTAND VAN 11, met per regel het pakket waar het gat heeft gelegen. Dit is '
      + 'GEEN externe toegang en geen ontwerpbesluit: §26 sluit "een ontbrekende lokale '
      + 'implementatie" uitdrukkelijk uit als blokkade, en de elf pakketten die deze gaten bezaten '
      + 'zijn samengevoegd, dus is er ook geen eigenaar meer om naar te verwijzen.',
    gemeten_in_deze_sessie: true,
    hoe_gemeten: 'node docs/strategisch-dossier/gaten/reconciliatie.mjs geeft EINDOORDEEL '
      + 'RECONCILIATIE = PASS met 47 overgedragen gaten, 8 van klasse veranderd en 22 externe '
      + 'gaten hercontroleerd (6 SLEUTEL · 10 JURIDISCH · 3 STRUCTUREEL · 3 BESLUIT; 6 maal '
      + 'BLOKKADE_STAAT en 16 maal NIET_GEMETEN_LANGS_DEZE_WEG, want een sleutelmeting op een '
      + 'juridische blokkade is een categoriefout). node docs/strategisch-dossier/'
      + 'verantwoording.mjs komt uit op 219 opgelost · 18 dubbel · 39 zelf uitvoerbaar open · 23 '
      + 'extern · 4 niet van toepassing = 303, met 0 regels op BELEGD en 286 sondes waar, 0 onwaar '
      + 'en 0 niet gemeten. DIE MODULE DRUKT NU TWEE EINDOORDELEN AF, want het zijn twee vragen: '
      + 'EINDOORDEEL VERANTWOORDING = PASS (de classificaties zelf zijn niet verouderd — geen '
      + 'sonde spreekt zijn regel tegen, geen overdracht staat open) en §11 OPENSTAAND WERK = 39 '
      + 'ZELFSTANDIG UITVOERBARE GATEN OPEN (de stand van het werk). Alleen de eerste zet de '
      + 'exitcode om, en dat is de grens die scripts/oplevering.mjs bij deze meting zelf opschrijft: '
      + 'zij blokkeert "niet op het AANTAL open gaten, want dat is de stand van het werk". §32 '
      + 'wordt afgedwongen door de poort die daarvoor is. DE REGRESSIE IS AAN BEIDE KANTEN GEMETEN '
      + 'op scripts/release/eindcriteria.mjs --snel, en op TWEE criteria: criterium 3 ("Nul '
      + 'zelfstandig uitvoerbare openstaande gaten") ging van GEHAALD met "nul zelf uitvoerbaar" '
      + '(69 open - 47 belegd - 22 extern) naar NIET GEHAALD met "39 van de 62 open gaten zijn '
      + 'zelf uitvoerbaar (0 belegd, 23 extern)", en criterium 1 ("Nul zelfstandig uitvoerbare '
      + 'gedeeltelijke requirements") van GEHAALD naar NIET GEHAALD met "1 van de 10 zijn zelf '
      + 'uitvoerbaar: OPL-04" — gemeten dat de negen andere gedeeltelijke requirements alle negen '
      + 'NIET zelf uitvoerbaar zijn, dus stond dat criterium vóór deze wijziging op 9 van 9 niet '
      + 'zelf uitvoerbaar. Geen van beide poorten is gewijzigd; alleen de klasse die criterium 3 '
      + 'aftrok is verdwenen en dit requirement staat niet meer te hoog. '
      + 'Toetsen: docs/strategisch-dossier/test/reconciliatie.test.mjs 18/18 en '
      + 'docs/strategisch-dossier/test/verantwoording.test.mjs 60/60, met de spiegel die een '
      + 'openstaande overdracht op een zelfgebouwde regel werkelijk VINDT',
  },
};

export function classificeer(requirements) {
  const gedeeltelijk = requirements.filter((r) => r.status === 'GEDEELTELIJK');
  const uit = [];
  const zonderClassificatie = [];
  for (const r of gedeeltelijk) {
    const c = CLASSIFICATIE[r.id];
    if (!c || !c.reden) {
      zonderClassificatie.push(r.id);
      continue;
    }
    const reden = REDENEN[c.reden];
    uit.push({
      id: r.id,
      beschrijving: r.beschrijving,
      reden: c.reden,
      zelf_uitvoerbaar: reden.zelf,
      door: reden.door,
      grond: c.grond,
      gemeten_in_deze_sessie: c.gemeten_in_deze_sessie === true,
      hoe_gemeten: c.hoe_gemeten ?? null,
      lokale_helft: c.lokale_helft ?? null,
    });
  }

  /* ==========================================================================
     §4 · ELKE BUITEN-EIGEN-BEREIK-POST MOET ZIJN LOKALE HELFT NOEMEN
     --------------------------------------------------------------------------
     §26 van de order zegt het scherpst: *"Een omvangrijke reparatie is geen
     externe blokkade. Een architectuurkeuze is geen externe blokkade. Een
     ontbrekende lokale implementatie is geen externe blokkade."* Die regel
     splitst bijna elke blokkade in twee — een externe handeling die niet kan,
     en een lokale voorbereiding die wél kan — en §4 vraagt per stuk WELKE van
     de twee hier staat.

     Een reden met `zelf: false` is dus pas af wanneer zij zegt wat de lokale
     helft is en hoe die ervoor staat. Zonder dat veld leest "EXTERNE_TOEGANG"
     als "hier valt niets te doen", en dat is aantoonbaar onwaar geweest:
     DATA-04 liet de congestiekant meeliften op een EP-Online-sleutel die daar
     niets mee te maken heeft.

     DIT IS EEN HARDE EIS EN GEEN ADVIES: de module zet zijn exitcode op 1, net
     als bij een ontbrekende of verouderde classificatie. */
  const zonderLokaleHelft = uit
    .filter((u) => !u.zelf_uitvoerbaar && !(u.lokale_helft?.wat && u.lokale_helft?.stand))
    .map((u) => u.id);

  /* Een classificatie voor een requirement dat NIET meer gedeeltelijk is, hoort
     ook op te vallen: zij is dan verouderd en zou de lezer een gat laten zien
     dat gedicht is. */
  const verouderd = Object.entries(CLASSIFICATIE)
    .filter(([id, c]) => c.reden && !gedeeltelijk.some((r) => r.id === id))
    .map(([id]) => id);

  const perReden = Object.create(null);
  for (const k of Object.keys(REDENEN)) perReden[k] = 0;
  for (const u of uit) perReden[u.reden] += 1;

  return {
    gedeeltelijk: gedeeltelijk.length,
    geclassificeerd: uit.length,
    zonder_classificatie: zonderClassificatie,
    verouderde_classificaties: verouderd,
    zonder_lokale_helft: zonderLokaleHelft,
    zelf_uitvoerbaar: uit.filter((u) => u.zelf_uitvoerbaar).length,
    buiten_eigen_bereik: uit.filter((u) => !u.zelf_uitvoerbaar).length,
    gemeten_in_deze_sessie: uit.filter((u) => u.gemeten_in_deze_sessie).length,
    lokale_helft_gedaan: uit.filter((u) => /^GEDAAN/.test(u.lokale_helft?.stand || '')).length,
    per_reden: perReden,
    regels: uit,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { REQUIREMENTS } = await import('./requirements.mjs');
  const r = classificeer(REQUIREMENTS);
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(r, null, 2));
  } else {
    console.log(`§5 · ${r.gedeeltelijk} gedeeltelijke requirements, ${r.geclassificeerd} geclassificeerd\n`);
    console.log(`  ${r.zelf_uitvoerbaar} zelf uitvoerbaar`);
    console.log(`  ${r.buiten_eigen_bereik} buiten eigen bereik — directie of de houder van een bron`);
    console.log(`  ${r.gemeten_in_deze_sessie} met een grond die IN DEZE SESSIE is nagemeten`);
    console.log(`  ${r.geclassificeerd - r.gemeten_in_deze_sessie} met een grond uit het bewijsveld van het register\n`);
    for (const k of Object.keys(REDENEN)) {
      if (!r.per_reden[k]) continue;
      console.log(`  ${String(r.per_reden[k]).padStart(3)}  ${k.padEnd(24)} ${REDENEN[k].door}`);
    }
    console.log();
    for (const u of r.regels.sort((a, b) => Number(b.zelf_uitvoerbaar) - Number(a.zelf_uitvoerbaar))) {
      const merk = u.zelf_uitvoerbaar ? 'ZELF ' : 'ander';
      const bron = u.gemeten_in_deze_sessie ? 'gemeten' : 'register';
      console.log(`${merk} ${bron.padEnd(8)} ${u.id.padEnd(9)} ${u.reden}`);
      console.log(`                      ${u.grond.slice(0, 140)}`);
      /* DE LOKALE HELFT STAAT ERONDER, want zij is het antwoord op §4 en niet
         een voetnoot: zonder dat regeltje leest 'ander' als 'hier valt niets
         te doen'. */
      if (u.lokale_helft) {
        console.log(`                      lokale helft: ${u.lokale_helft.stand.slice(0, 90)}`);
        console.log(`                      ... namelijk: ${u.lokale_helft.wat.slice(0, 90)}`);
      }
    }
    if (r.zonder_classificatie.length) {
      console.log(`\nZONDER CLASSIFICATIE (${r.zonder_classificatie.length}): ${r.zonder_classificatie.join(', ')}`);
      console.log('§5 vraagt per gedeeltelijk requirement een reden; deze hebben er geen.');
    }
    if (r.verouderde_classificaties.length) {
      console.log(`\nVEROUDERDE CLASSIFICATIE (${r.verouderde_classificaties.length}): ${r.verouderde_classificaties.join(', ')}`);
      console.log('Deze requirements zijn niet meer GEDEELTELIJK; hun reden hoort te vervallen.');
    }
    if (r.zonder_lokale_helft.length) {
      console.log(`\nZONDER LOKALE HELFT (${r.zonder_lokale_helft.length}): ${r.zonder_lokale_helft.join(', ')}`);
      console.log('§4 vraagt per buiten-eigen-bereik-post wat er LOKAAL wél kan en hoe dat ervoor staat.');
    }
  }
  if (r.zonder_classificatie.length || r.verouderde_classificaties.length
    || r.zonder_lokale_helft.length) process.exitCode = 1;
}
