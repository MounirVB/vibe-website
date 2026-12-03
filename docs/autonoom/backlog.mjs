#!/usr/bin/env node
/* ============================================================================
   HISTORISCH REGISTER VAN RONDE 1 EN 2 — NIET MEER DE BRON VAN WAARHEID
   ----------------------------------------------------------------------------
   LEES DIT EERST. Dit bestand was tot 3 december 2026 "de bron van waarheid"
   (§39 van de ronde-1-opdracht). Dat is het niet meer. De centrale
   requirementsmatrix staat in:

       docs/strategisch-dossier/requirements.mjs

   §4 van de Final Completion-opdracht eist ÉÉN centrale matrix en verbiedt
   concurrerende backlogs. Dit bestand blijft bestaan omdat een backlog die
   zijn geschiedenis weggooit geen backlog is: de 55 taken van ronde 1 en 2
   staan hier met hun gemeten status, en de centrale matrix verwijst ernaar.

   WAAROM HET DE WAARHEID VERLOOR, en dat is gemeten en geen principe: op
   2 december 2026 wezen DERTIEN van de 55 taken naar een pad dat niet bestond
   terwijl het onderdeel wél gebouwd was onder een andere naam. Wie daarop
   afgaat, concludeert dat de Opportunity Intelligence, de gebiedenlaag en de
   afhankelijkheidsgraaf niet bestaan. De paden zijn daarna nagemeten en
   gecorrigeerd; de les is dat een statusregister een CONTROLESTAND nodig
   heeft, en die heeft de nieuwe matrix wel (`--controle`, als toets in de
   centrale suite).
   ----------------------------------------------------------------------------
   DE OORSPRONKELIJKE KOP VAN DIT BESTAND, bewaard:

   CENTRALE IMPLEMENTATIEBACKLOG — de bron van waarheid (§39)
   ----------------------------------------------------------------------------
   Dit bestand IS de backlog. Geen apart document dat achterloopt: de status
   staat hier, de voortgangsrapportage wordt eruit gegenereerd, en §51 vraagt
   dat de uitvoering na een onderbreking hervat kan worden zonder opnieuw te
   onderzoeken. Daarom machineleesbaar.

       node docs/autonoom/backlog.mjs            overzicht
       node docs/autonoom/backlog.mjs --volgende de eerstvolgende taak
       node docs/autonoom/backlog.mjs --md       markdown voor de oplevering
       node docs/autonoom/backlog.mjs --json     ruwe data

   CLASSIFICATIE (§3)
     A  volledig uitvoerbaar zonder directieactie
     B  uitvoerbaar met lokale testdata of mocks
     C  architectonisch voorbereid, externe activering vereist
     D  volledig geblokkeerd

   STATUS
     TODO · BEZIG · KLAAR · GEBLOKKEERD
   ========================================================================== */

/* ============================================================================
   DE PADEN ZIJN OP 2 DECEMBER 2026 NAGEMETEN
   ----------------------------------------------------------------------------
   GEMETEN VAL, en zij raakte de kern van §39. Dit bestand noemt zich de bron
   van waarheid, maar dertien taken wezen naar een pad dat NIET BESTAAT, terwijl
   het onderdeel wél gebouwd was onder een andere naam:

     scripts/rapport/kansen.mjs          → scripts/rapport/kansen/ (vijf modules)
     scripts/geo/entiteiten.mjs          → scripts/rapport/gebieden/entiteiten.mjs
     scripts/rapport/rollen.mjs          → ROLLEN in contracten.mjs
     scripts/seo/lib/conversiecomponent  → scripts/seo/conversie.mjs
     scripts/rapport/afhankelijkheden    → scripts/sync/graaf.mjs + codelezer.mjs
     … en acht meer

   EN ÉÉN CORRECTIE OP DEZE METING ZELF. Bij NET-01 stond `+-` in mijn eigen
   uitvoer: het EERSTE pad bestond (data/netbeheerders/transportvormen.json, 39
   transportvormen) en het tweede niet. Ik las dat als "het register bestaat
   niet" en schreef dat ook op. Nagemeten: het bestaat wél. Een tekenreeks van
   twee tekens die je zelf hebt geprint, is nog geen meting die je begrijpt.

   WAAROM DAT ERG IS. Wie de status op die paden zou afgaan, concludeert dat
   de Opportunity Intelligence, de gebiedenlaag en de afhankelijkheidsgraaf niet
   bestaan — terwijl zij samen ruim twintig modules en honderden toetsen dragen.
   Een backlog die naar niet-bestaande paden wijst, is erger dan geen backlog:
   hij geeft een meetbaar ogend antwoord dat fout is.

   TWEE PADEN BESTAAN WERKELIJK NIET, en bij beide staat dat er nu letterlijk
   bij: `gebiedsprofielen/vergelijking.mjs` (AREA-05, gebiedsvergelijking) en
   `rapport/niveaus.mjs` (KWAL-02, drie rapportageniveaus).
   ========================================================================== */
export const TAKEN = [
  /* ====================================================== WERKSTROOM C
     De volledige lokale acquisitieketen. Prioriteit 1 uit §32. */
  {
    id: 'ACQ-01', ws: 'C · acquisitieketen', prio: 1, klasse: 'A',
    titel: 'Publieke API: adres zoeken en bevestigen',
    req: ['REP-02', 'DATA-06'], afh: [],
    bestanden: ['api/rapport/adres.js'],
    acceptatie: 'POST /api/public/site/adres geeft EXACT / AMBIGU / GEEN / ONVOLDOENDE_ZEKER; bij AMBIGU de kandidaten, nooit een stille keuze',
    test: 'contracttests op alle vier de uitkomsten + de weigering',
    status: 'TODO',
  },
  {
    id: 'ACQ-02', ws: 'C · acquisitieketen', prio: 1, klasse: 'A',
    titel: 'Publieke API: rapportage aanvragen',
    req: ['REP-02', 'REP-03'], afh: ['ACQ-01'],
    bestanden: ['api/rapport/aanvraag.js', 'api/rapport/wachtrij.js'],
    acceptatie: 'POST /api/public/site/rapport levert rapport_id + status; ONVOLDOENDE_DATA is een geldige uitkomst',
    test: 'idempotency, rate limiting, validatie, misbruikpreventie',
    status: 'TODO',
  },
  {
    id: 'ACQ-03', ws: 'C · acquisitieketen', prio: 1, klasse: 'A',
    titel: 'Publieke API: rapportage veilig ophalen',
    req: ['SEC-09'], afh: ['ACQ-02'],
    bestanden: ['api/rapport/uitgifte.js'],
    acceptatie: 'GET /r/:id met ondertekende, verlopende link; geen voorspelbaar pad; 404 verraadt geen bestaan',
    test: 'IDOR, geknoeide handtekening, opgerekte vervaltijd, verlopen link',
    status: 'TODO',
  },
  {
    id: 'ACQ-04', ws: 'C · acquisitieketen', prio: 1, klasse: 'A',
    titel: 'Publieke frontend: de volledige aanvraagreis',
    req: ['CONV-01'], afh: ['ACQ-01', 'ACQ-02'],
    bestanden: ['aanvraag/index.html', 'aanvraag/aanvraag.js', 'aanvraag/aanvraag.css'],
    acceptatie: 'gebied- of adresselectie, bevestiging, vastgoedtype, rol, contactgegevens, status, ontvangst — desktop en mobiel',
    test: 'browsertest op de volledige reis, beide viewports',
    status: 'TODO',
  },
  {
    id: 'ACQ-05', ws: 'C · acquisitieketen', prio: 1, klasse: 'A',
    titel: 'Matchkwaliteit B: kandidatenkeuze in de frontend',
    req: ['DATA-06'], afh: ['ACQ-01', 'ACQ-04'],
    bestanden: ['aanvraag/aanvraag.js', 'api/rapport/adres.js'],
    acceptatie: 'bij AMBIGU toont de voorkant de kandidaten; na keuze valideert de server opnieuw op entiteitsidentificatie',
    test: 'een bevestigde keuze met inconsistente id wordt geweigerd',
    status: 'TODO',
  },
  {
    id: 'ACQ-06', ws: 'C · acquisitieketen', prio: 1, klasse: 'B',
    titel: 'E-mailverstrekking met testadapter',
    req: ['CRM-05'], afh: ['ACQ-03'],
    bestanden: ['api/adapters/mail.js'],
    acceptatie: 'echte verzendlogica; de externe dienst is vervangbaar door een testadapter die de berichten vastlegt',
    test: 'verzending, mislukking, idempotency, geen echte ontvanger',
    status: 'TODO',
  },
  {
    id: 'ACQ-07', ws: 'C · acquisitieketen', prio: 1, klasse: 'B',
    titel: 'CRM-integratie met testadapter en volledige leadmapping',
    req: ['CRM-01', 'CRM-02', 'CRM-03'], afh: ['ACQ-02'],
    bestanden: ['api/adapters/crm.js', 'api/rapport/leadmapping.js'],
    acceptatie: 'acht leadstatussen; elk leadveld draagt zijn herkomstklasse; geen live record',
    test: 'contracttest tegen de gedocumenteerde routevolgorde; de bestaande leadketentest hergebruiken',
    status: 'TODO',
  },

  /* ====================================================== WERKSTROOM A
     Report Engine 2.0 — commerciële kwaliteit. Prioriteit 2. */
  {
    id: 'RPT-01', ws: 'A · Report Engine', prio: 2, klasse: 'A',
    titel: 'Rapportagedesignsysteem: consultancy-uitstraling',
    req: ['REP-07'], afh: [],
    bestanden: ['scripts/rapport/design/'],
    acceptatie: 'managementsamenvatting, KPI-blokken, grafieken, kansenmatrix, roadmap; geen lege pagina, geen herhaalde disclaimers',
    test: 'visuele review + de bestaande PDF-poort',
    status: 'TODO',
  },
  {
    id: 'RPT-02', ws: 'A · Report Engine', prio: 2, klasse: 'A',
    titel: 'Datavisualisatie zonder externe bibliotheek',
    req: ['REP-07'], afh: ['RPT-01'],
    bestanden: ['scripts/rapport/design/grafiek.mjs'],
    acceptatie: 'staaf, donut, gestapeld, tijdlijn en matrix als inline SVG; schaalt mee in print',
    test: 'eenheidstests op de schaalberekening + visuele controle',
    status: 'TODO',
  },
  {
    id: 'RPT-03', ws: 'A · Report Engine', prio: 2, klasse: 'A',
    titel: 'Zestien modules met relevantiebepaling',
    req: ['REP-01', 'REP-03'], afh: ['RPT-01'],
    bestanden: ['scripts/rapport/modules.mjs'],
    acceptatie: 'alleen relevante modules; bij ontbrekende informatie beperken of weglaten, nooit een lege pagina vullen',
    test: 'per module een lege-staattest en een relevantietest',
    status: 'TODO',
  },
  {
    id: 'RPT-04', ws: 'A · Report Engine', prio: 2, klasse: 'A',
    titel: 'Twaalf Vibe-oplossingen met vijf relevantieklassen',
    req: ['REP-04'], afh: [],
    bestanden: ['scripts/rapport/oplossingen.mjs'],
    acceptatie: 'aantoonbaar relevant / potentieel / nader onderzoeken / niet relevant / onvoldoende informatie — en nooit dimensioneren zonder gegevens',
    test: 'per oplossing een test op elke klasse',
    status: 'TODO',
  },
  {
    id: 'RPT-05', ws: 'A · Report Engine', prio: 2, klasse: 'A',
    titel: 'Aanvragersrollen sturen de inhoud',
    req: ['PROP-03'], afh: ['RPT-03'],
    bestanden: ['scripts/rapport/contracten.mjs'],  // gemeten: ROLLEN staat in het contract
    acceptatie: 'acht rollen; dezelfde data levert per rol andere relevante inzichten en een andere vervolgstap',
    test: 'dezelfde feiten door alle rollen, uitkomsten verschillen aantoonbaar',
    status: 'TODO',
  },
  {
    id: 'RPT-06', ws: 'A · Report Engine', prio: 2, klasse: 'A',
    titel: 'Vastgoedtypen uitbreiden naar twaalf',
    req: ['PROP-01', 'PROP-02'], afh: ['RPT-03', 'RPT-05'],
    bestanden: ['scripts/rapport/engine.mjs', 'scripts/rapport/vastgoed.mjs'],
    acceptatie: 'kantoor, industrie, logistiek, supermarkt, winkelcentrum, VvE, corporatie, portefeuille, bedrijventerrein erbij',
    test: 'per type een rapportage die draait',
    status: 'TODO',
  },
  {
    id: 'RPT-07', ws: 'A · Report Engine', prio: 2, klasse: 'A',
    titel: 'Kansenmatrix en persoonlijke roadmap',
    req: ['REP-05'], afh: ['RPT-04', 'RPT-02'],
    bestanden: ['scripts/rapport/kansen/', 'scripts/rapport/module-kansen.mjs'],
    acceptatie: 'elke classificatie onderbouwd; geen uitspraak van de vorm "uw aansluiting is voldoende"',
    test: 'taalpoort op de matrixtekst + onderbouwingstest per cel',
    status: 'TODO',
  },

  /* ====================================================== WERKSTROOM B
     Area & Property Intelligence. Prioriteit 3. */
  {
    id: 'AREA-01', ws: 'B · Area Intelligence', prio: 3, klasse: 'A',
    titel: 'Gebiedsrapportage met werkelijke energie-inhoud',
    req: ['AREA-01', 'AREA-02'], afh: ['RPT-03'],
    bestanden: ['scripts/rapport/module-gebied.mjs', 'scripts/rapport/gebiedsprofielen/'],
    acceptatie: 'vastgoedvoorraad, bouwjaren, dakoppervlak, zonnepotentieel, sectoren — uit rechtmatige bronnen; geen fictieve congestiedata',
    test: 'per gebiedsmodule een bron- en lege-staattest',
    status: 'TODO',
  },
  {
    id: 'AREA-02', ws: 'B · Area Intelligence', prio: 3, klasse: 'A',
    titel: 'Gebiedsaggregatie uit BAG: panden, bouwjaren, dakoppervlak',
    req: ['AREA-01'], afh: [],
    bestanden: ['scripts/rapport/adapters/bag-aggregatie.mjs'],
    acceptatie: 'per gemeente of gebied een telling met bron, peildatum en methode',
    test: 'contracttest met nagebootste WFS-respons',
    status: 'TODO',
  },
  {
    id: 'PROP-01', ws: 'B · Property Intelligence', prio: 3, klasse: 'A',
    titel: 'Dubbele toerekening van dak en oppervlak uitsluiten',
    req: ['PROP-02', 'DATA-06'], afh: [],
    bestanden: ['scripts/rapport/toerekening.mjs'],
    acceptatie: 'individueel versus collectief expliciet; geen dakoppervlak twee keer toegerekend',
    test: 'complexgevallen met meerdere panden en meerdere verblijfsobjecten',
    status: 'TODO',
  },
  {
    id: 'PROP-02', ws: 'B · Property Intelligence', prio: 3, klasse: 'B',
    titel: 'Portefeuille: CSV, validatie, dedupe, aggregatie, prioritering',
    req: ['PROP-08', 'PROP-09'], afh: ['PROP-01'],
    bestanden: ['scripts/rapport/portefeuille.mjs'],
    acceptatie: 'meerdere adressen, dubbeldetectie, objectrapportages, portefeuilleoverzicht, prioritering',
    test: 'synthetische portefeuilles; CSV-injectie geweigerd',
    status: 'TODO',
  },

  /* ====================================================== WERKSTROOM D
     Financial Intelligence. Prioriteit 5. */
  {
    id: 'FIN-01', ws: 'D · Financial Intelligence', prio: 5, klasse: 'A',
    titel: 'Centrale calculatiemodule met prijsversies en goedkeuringsstatus',
    req: ['FIN-01'], afh: [],
    bestanden: ['scripts/rapport/financieel.mjs', 'data/prijzen/'],
    acceptatie: 'prijsstructuren, versies, geldigheidsdatums, goedkeuringsstatus, publieke versus interne rechten',
    test: 'zonder goedgekeurde prijs blijft de uitkomst verborgen; nooit een verzonnen bedrag in een klantrapport',
    status: 'TODO',
  },
  {
    id: 'FIN-02', ws: 'D · Financial Intelligence', prio: 5, klasse: 'A',
    titel: 'Interne prijzen kunnen niet lekken',
    req: ['SEC-07'], afh: ['FIN-01'],
    bestanden: ['scripts/rapport/financieel.mjs', 'scripts/rapport/licentiepoort.mjs'],
    acceptatie: 'een poort faalt wanneer een interne prijs of marge een publiek artefact haalt',
    test: 'negatieve tests op rapport, API-respons en frontendbundel',
    status: 'TODO',
  },

  /* ====================================================== WERKSTROOM E
     Data Acquisition & automatisering. Prioriteit 4 en 7. */
  {
    id: 'DATA-01', ws: 'E · Data Acquisition', prio: 4, klasse: 'A',
    titel: 'Adapters voor de rechtmatig beschikbare bronnen aansluiten',
    req: ['DATA-01', 'DATA-03'], afh: [],
    bestanden: ['scripts/rapport/adapters/'],
    acceptatie: 'AHN, CBS Gebiedsindelingen, KOOP SRU, IBIS, Enexis WFS aangesloten met datacontract',
    test: 'contracttest per adapter met nagebootste respons',
    status: 'TODO',
  },
  {
    id: 'DATA-02', ws: 'E · Data Acquisition', prio: 4, klasse: 'C',
    titel: 'Adapters voorbereiden voor bronnen die op toegang wachten',
    req: ['DATA-04'], afh: ['DATA-01'],
    bestanden: ['scripts/rapport/adapters/'],
    acceptatie: 'EP-Online en capaciteitskaart: adapter, datacontract, authenticatielaag, contracttest, activeringsinstructie — uit gedocumenteerde specificatie, niets verzonnen',
    test: 'contracttest tegen een nagebootste respons volgens de gepubliceerde swagger',
    status: 'TODO',
  },
  {
    id: 'DATA-03', ws: 'E · Data Acquisition', prio: 7, klasse: 'A',
    titel: 'Integratiebeheer: status, actualiteit, afhankelijke modules',
    req: ['DATA-08'], afh: ['DATA-01'],
    bestanden: ['scripts/rapport/integratiebeheer.mjs'],
    acceptatie: 'negen statussen, laatste synchronisatie, laatste fout, dataversie, gebruiksrechten, fallback',
    test: 'statusovergangen en de afhankelijkheidsgraaf',
    status: 'TODO',
  },
  {
    id: 'DATA-04', ws: 'E · Data Acquisition', prio: 7, klasse: 'A',
    titel: 'Automatische actualisatie met cache-invalidatie per bron',
    req: ['DATA-08'], afh: ['DATA-03'],
    bestanden: ['scripts/rapport/actualisatie.mjs'],
    acceptatie: 'een gewijzigde bron invalideert alleen de rapportages die hem gebruiken',
    test: 'invalidatiegraaf; de onderhoudslast groeit niet lineair',
    status: 'TODO',
  },

  /* ====================================================== WERKSTROOM F
     SEO, GEO & Conversion. Prioriteit 6 en 8. */
  {
    id: 'SEO-01', ws: 'F · SEO & Conversie', prio: 6, klasse: 'A',
    titel: 'Centrale conversiecomponent met contextoverdracht',
    req: ['CONV-01', 'CONV-03'], afh: ['ACQ-04'],
    bestanden: ['scripts/seo/conversie.mjs', 'scripts/seo/lib/conversiepropositie.mjs'],
    acceptatie: 'één component op alle paginatypen; draagt URL, paginatype, productcategorie, gebied, vastgoedtype, rapportagetype en rol mee',
    test: 'poort die een pagina zonder contextoverdracht afkeurt',
    status: 'TODO',
  },
  {
    id: 'SEO-02', ws: 'F · SEO & Conversie', prio: 6, klasse: 'A',
    titel: 'Programmatic SEO: publicatiecriteria en kwaliteitspoorten',
    req: ['SEO-05'], afh: ['DATA-03'],
    bestanden: ['scripts/seo/pseo/besluit.mjs', 'scripts/seo/pseo/kandidaten.mjs'],
    acceptatie: 'datakwaliteitspoort, licentiepoort, semantische uniciteit, indexeerbaarheidsbesluit — per pagina, vóór publicatie',
    test: 'een pagina zonder voldoende eigen data wordt geweigerd',
    status: 'TODO',
  },
  {
    id: 'AUTH-01', ws: 'F · Authority Engine', prio: 8, klasse: 'A',
    titel: 'ACM/KOOP-informatieproduct: ophalen, filteren, vertalen',
    req: ['AUTH-01'], afh: ['DATA-01'],
    bestanden: ['scripts/rapport/adapters/koop-sru.mjs', 'scripts/authority/'],
    acceptatie: 'besluiten met kenmerk, datum en link; vier poorten op de vertaling; geen handelingsadvies dat niet uit het besluit volgt',
    test: 'negatieve tests op de vier poorten',
    status: 'TODO',
  },

  /* ====================================================== WERKSTROOM G
     Kwaliteit, beveiliging, privacy. Prioriteit 9 — maar doorlopend. */
  {
    id: 'QA-01', ws: 'G · Kwaliteit', prio: 9, klasse: 'A',
    titel: 'De dertien overlevende mutaties dichten',
    req: ['ARCH-03'], afh: [],
    bestanden: ['scripts/rapport/test/'],
    acceptatie: '≥ 90 % mutatiedetectie; 100 % op de kritieke veiligheids-, privacy-, licentie- en datavalidatie-invarianten',
    test: 'het mutatieharnas opnieuw, op dezelfde vastgelegde set',
    status: 'TODO',
  },
  {
    id: 'QA-02', ws: 'G · Kwaliteit', prio: 9, klasse: 'A',
    titel: 'Privacyvoorzieningen: bewaartermijn, verwijdering, scheiding',
    req: ['POL-01'], afh: ['ACQ-03'],
    bestanden: ['scripts/rapport/bewaarbeleid.mjs'],
    acceptatie: 'configureerbare bewaartermijn, automatische verwijdering, verwijderingsverzoek, scheiding openbare vastgoeddata en persoonsgegevens',
    test: 'een verlopen momentopname wordt werkelijk verwijderd',
    status: 'TODO',
  },
  {
    id: 'QA-03', ws: 'G · Kwaliteit', prio: 9, klasse: 'A',
    titel: 'Adversarial testing op de publieke keten',
    req: ['SEC-09'], afh: ['ACQ-03', 'ACQ-04'],
    bestanden: ['api/test/'],
    acceptatie: 'IDOR, voorspelbare id\'s, manipulatie van vastgoed-id\'s, CSV-injectie, blootstelling van prijzen en sleutels',
    test: 'negatieve tests per aanvalsvorm',
    status: 'TODO',
  },
  {
    id: 'QA-04', ws: 'G · Kwaliteit', prio: 9, klasse: 'A',
    titel: 'Schaalbaarheid: gelijktijdige aanvragen, wachtrij, kosten per rapport',
    req: ['ARCH-04'], afh: ['ACQ-02'],
    bestanden: ['scripts/rapport/test/belasting.test.mjs'],
    acceptatie: 'gemeten doorlooptijd, geheugengebruik en kosten per rapportage; geen belastingtest op externe bronnen',
    test: 'synthetische belasting in een geïsoleerde omgeving',
    status: 'TODO',
  },

  /* ======================================================= RONDE 2
     Toegevoegd op 30 november 2026 uit de directieopdracht
     "AUTONOMOUS DEVELOPMENT ROUND 2". De nummering begint opnieuw per
     werkstroom; de taken uit ronde 1 blijven staan met hun eigen status,
     want een backlog die zijn geschiedenis weggooit is geen backlog. */

  /* ---- DEEL B · Opportunity Intelligence (P0) ---- */
  {
    id: 'OPP-01', ws: 'B · Opportunity Intelligence', prio: 1, klasse: 'A',
    titel: 'Acht assen gescheiden: relevantie, haalbaarheid, bewijs, urgentie',
    req: ['OPP-01'], afh: [],
    bestanden: ['scripts/rapport/kansen/assen.mjs'],
    acceptatie: 'commerciele relevantie, technische haalbaarheid, financiele haalbaarheid, bewijsbeschikbaarheid, datavolledigheid, vervolggegevens, urgentie en collectieve relevantie zijn afzonderlijk uitleesbaar; GEEN samengestelde score',
    test: 'een oplossing kan commercieel relevant zijn met technische haalbaarheid ONBEKEND',
    status: 'TODO',
  },
  {
    id: 'OPP-02', ws: 'B · Opportunity Intelligence', prio: 1, klasse: 'A',
    titel: 'Signaalbibliotheek: vastgoed, gebied, commercieel',
    req: ['OPP-02'], afh: ['OPP-01'],
    bestanden: ['scripts/rapport/kansen/signalen.mjs'],
    acceptatie: 'elk signaal draagt herkomstklasse VASTGESTELD_FEIT / AFGELEID / SECTORHYPOTHESE / DOOR_GEBRUIKER / ONBEKEND',
    test: 'een sectorhypothese kan nooit een concrete kans dragen',
    status: 'TODO',
  },
  {
    id: 'OPP-03', ws: 'B · Opportunity Intelligence', prio: 1, klasse: 'A',
    titel: 'Productregels per Vibe-oplossing',
    req: ['OPP-03'], afh: ['OPP-02'],
    bestanden: ['scripts/rapport/kansen/regels.mjs'],
    acceptatie: 'per oplossing: welke signalen tellen, welke sluiten uit, welke gegevens ontbreken nog',
    test: 'elke regel noemt minstens een signaal en een vervolggegeven',
    status: 'TODO',
  },
  {
    id: 'OPP-04', ws: 'B · Opportunity Intelligence', prio: 1, klasse: 'A',
    titel: 'Kansenmatrix 2.0 met zes klantgerichte klassen',
    req: ['OPP-04'], afh: ['OPP-03'],
    bestanden: ['scripts/rapport/module-kansen.mjs'],
    acceptatie: 'concrete kans / kansrijk te onderzoeken / afhankelijk van gegevens / collectief / niet relevant / onvoldoende informatie',
    test: 'een concrete kans zonder aantoonbaar bewijs is onmogelijk te construeren',
    status: 'TODO',
  },
  {
    id: 'OPP-05', ws: 'B · Opportunity Intelligence', prio: 1, klasse: 'A',
    titel: 'Herhaalde nulmeting tegen de 144 beoordelingen',
    req: ['OPP-05'], afh: ['OPP-04'],
    bestanden: ['scripts/kansenvergelijking.mjs'],
    acceptatie: 'de verschuiving per klasse is gemeten en per oplossing herleidbaar',
    test: 'de vergelijking draait op dezelfde veertien voorbeelden',
    status: 'TODO',
  },

  /* ---- DEEL C · Progressive qualification (P0) ---- */
  {
    id: 'KWAL-01', ws: 'C · kwalificatie', prio: 1, klasse: 'A',
    titel: 'Optionele contextafhankelijke kwalificatievragen',
    req: ['KWAL-01'], afh: ['OPP-02'],
    bestanden: ['scripts/rapport/kwalificatie.mjs', 'aanvraag/aanvraag.js'],
    acceptatie: 'vragen volgen vastgoedtype en zoekintentie, zijn over te slaan, en niveau 1 blijft bereikbaar zonder enig technisch document',
    test: 'overslaan levert dezelfde rapportage als voorheen; antwoorden verrijken de kansen',
    status: 'TODO',
  },
  {
    id: 'KWAL-02', ws: 'C · kwalificatie', prio: 1, klasse: 'A',
    titel: 'Drie rapportageniveaus met een werkende overgang',
    req: ['KWAL-02'], afh: ['KWAL-01'],
    bestanden: ['scripts/rapport/niveaus.mjs'],  // BESTAAT NIET — zie status
    acceptatie: 'vanuit niveau 1 is een verdieping aan te vragen; het rapport zegt welke gegevens daarvoor nodig zijn',
    test: 'niveau 2 en 3 weigeren zonder de benodigde gegevens, met de reden',
    status: 'TODO',
  },

  /* ---- DEEL D · Area Intelligence 2.0 (P0) ---- */
  {
    id: 'AREA-03', ws: 'D · Area Intelligence', prio: 1, klasse: 'A',
    titel: 'BAG-aggregatie daadwerkelijk aangesloten op de gebiedsrapportage',
    req: ['AREA-03'], afh: [],
    bestanden: ['scripts/rapport/adapters/bag-aggregatie.mjs', 'scripts/rapport/module-gebied.mjs'],
    acceptatie: 'panden, bouwjaren, gebruiksfuncties en dakoppervlak per gebied in de rapportage, met dekking en steekproef erbij',
    test: 'geen landelijk gemiddelde gepresenteerd als lokale meting',
    status: 'TODO',
  },
  {
    id: 'AREA-04', ws: 'D · Area Intelligence', prio: 1, klasse: 'A',
    titel: 'Geografische entiteitsstructuur met stabiele identificaties',
    req: ['AREA-04'], afh: [],
    bestanden: ['scripts/rapport/gebieden/entiteiten.mjs', 'scripts/rapport/gebieden/stelsels.mjs'],
    acceptatie: 'land, provincie, gemeente, woonplaats, wijk, buurt, postcodegebied, bedrijventerrein, netgebied; stabiele bronsleutels en versiebeheer',
    test: 'overlappende gebieden tellen niet dubbel',
    status: 'TODO',
  },
  {
    id: 'AREA-05', ws: 'D · Area Intelligence', prio: 2, klasse: 'A',
    titel: 'Gebiedsvergelijking met dekking en onzekerheid',
    req: ['AREA-05'], afh: ['AREA-04'],
    bestanden: ['scripts/rapport/gebiedsprofielen/vergelijking.mjs'],  // BESTAAT NIET — zie status
    acceptatie: 'absolute aantallen en genormaliseerde indicatoren apart; dekking per indicator zichtbaar',
    test: 'een vergelijking tussen gebieden van verschillende grootte waarschuwt daarvoor',
    status: 'TODO',
  },

  /* ---- DEEL E/F/G · Netbeheerder, initiatieven, subsidies (P1) ---- */
  {
    id: 'NET-01', ws: 'E · Netbeheerder Intelligence', prio: 2, klasse: 'A',
    titel: 'Netbeheerderdatabase met transportcontracten en flexibiliteit',
    req: ['NET-01'], afh: [],
    bestanden: ['data/netbeheerders/transportvormen.json', 'scripts/rapport/netbeheerder-intelligence.mjs'],
    acceptatie: 'per mogelijkheid: netbeheerder, geografie, doelgroep, voorwaarden, status, bron, geldigheid',
    test: 'een landelijke regeling wordt niet als lokaal beschikbaar gepresenteerd',
    status: 'TODO',
  },
  {
    id: 'INIT-01', ws: 'F · Lokale initiatieven', prio: 2, klasse: 'A',
    titel: 'Initiatievendatabase met status en herkomst',
    req: ['INIT-01'], afh: [],
    bestanden: ['scripts/rapport/initiatieven.mjs'],
    acceptatie: 'aangekondigd / in onderzoek / in voorbereiding / in uitvoering / operationeel / afgerond / beeindigd / onbekend',
    test: 'een aangekondigd initiatief wordt nooit als operationeel gepresenteerd; Vibe-betrokkenheid wordt nooit gesuggereerd',
    status: 'TODO',
  },
  {
    id: 'WET-01', ws: 'G · Wetgeving', prio: 2, klasse: 'A',
    titel: 'Wetgevings- en verplichtingenmodule',
    req: ['WET-01'], afh: [],
    bestanden: ['data/wetgeving/verplichtingen.json', 'scripts/rapport/module-wetgeving.mjs'],
    acceptatie: 'vastgesteld / mogelijk van toepassing / toekomstig / onvoldoende gegevens / niet van toepassing',
    test: 'een verplichting wordt alleen gekoppeld als de toepassingscriteria bekend zijn',
    status: 'TODO',
  },

  /* ---- DEEL H · Report Engine 3.0 (P0) ---- */
  {
    id: 'RPT-08', ws: 'A · Report Engine', prio: 1, klasse: 'A',
    titel: 'Kernrapport en technische bijlage scheiden',
    req: ['RPT-08'], afh: [],
    bestanden: ['scripts/rapport/render.mjs', 'scripts/rapport/modules.mjs'],
    acceptatie: 'gebied 5-8, bedrijfspand 6-9, appartement 4-6, complex 6-9 bladen als richtlijn; de bijlage is apart op te leveren',
    test: 'geen bronvermelding of beperking verdwijnt uit het kernrapport',
    status: 'TODO',
  },
  {
    id: 'RPT-09', ws: 'A · Report Engine', prio: 1, klasse: 'A',
    titel: 'Vier ontbrekende modules: infrastructuur, potentieel, wetgeving, initiatieven',
    req: ['RPT-09'], afh: ['NET-01', 'INIT-01', 'WET-01'],
    bestanden: ['scripts/rapport/module-infrastructuur.mjs', 'scripts/rapport/module-wetgeving.mjs', 'scripts/rapport/module-initiatieven.mjs'],
    acceptatie: 'alle vier draaien in de modulelijst en respecteren de licentie- en taalpoorten',
    test: 'elk van de vier levert een lege staat met reden als de data ontbreekt',
    status: 'TODO',
  },
  {
    id: 'RPT-10', ws: 'A · Report Engine', prio: 1, klasse: 'A',
    titel: 'Contextafhankelijke rapportage naar zoekintentie',
    req: ['RPT-10'], afh: ['RPT-08'],
    bestanden: ['scripts/rapport/intentie.mjs'],
    acceptatie: 'een netcongestieanalyse verschilt aantoonbaar van een laadpleinanalyse op hetzelfde adres',
    test: 'twee intenties op een adres leveren verschillende modulesets en teksten',
    status: 'TODO',
  },

  /* ---- DEEL I/J · Conversie en programmatic SEO (P0/P1) ---- */
  {
    id: 'CONV-01', ws: 'I · conversie', prio: 1, klasse: 'A',
    titel: 'Alle publieke paginas classificeren',
    req: ['CONV-01'], afh: [],
    bestanden: ['data/seo/paginaclassificatie.json', 'scripts/seo/classificeer.mjs'],
    acceptatie: 'per pagina: URL, type, intentie, doelgroep, product, geografie, huidige CTA, gewenste CTA, rapportagetype, indexeerbaarheid',
    test: 'geen pagina zonder bewuste classificatie',
    status: 'TODO',
  },
  {
    id: 'CONV-02', ws: 'I · conversie', prio: 1, klasse: 'A',
    titel: 'Centrale contextafhankelijke conversiecomponent',
    req: ['CONV-02'], afh: ['CONV-01'],
    bestanden: ['scripts/seo/conversie.mjs', 'scripts/seo/integreer-conversie.mjs'],
    acceptatie: 'neemt URL, paginatype, product, gebied, vastgoedtype, intentie en attributie mee naar de aanvraagreis',
    test: 'de context komt aantoonbaar aan in de rapportaanvraag',
    status: 'TODO',
  },
  {
    id: 'CONV-03', ws: 'I · conversie', prio: 1, klasse: 'A',
    titel: 'Conversiefallback met feature flags',
    req: ['CONV-03'], afh: ['CONV-02'],
    bestanden: ['data/seo/vlaggen.json'],
    acceptatie: 'een niet-operationele module levert nooit een misleidende CTA maar de bestaande adviesaanvraag',
    test: 'met de vlag uit verschijnt de fallback, met de vlag aan het rapportageproduct',
    status: 'TODO',
  },
  {
    id: 'PSEO-01', ws: 'J · programmatic SEO', prio: 2, klasse: 'A',
    titel: 'Entity-to-Page engine met publicatiebeslissingen',
    req: ['PSEO-01'], afh: ['AREA-04'],
    bestanden: ['scripts/seo/pseo/pagina.mjs', 'scripts/seo/pseo/entiteiten.mjs'],
    acceptatie: 'tien statussen van alleen-database tot gepubliceerd, met de reden per kandidaat',
    test: 'een kandidaat zonder unieke waarde wordt geblokkeerd',
    status: 'TODO',
  },
  {
    id: 'PSEO-02', ws: 'J · programmatic SEO', prio: 2, klasse: 'A',
    titel: 'Lokale pilot met minstens dertig kandidaatpaginas',
    req: ['PSEO-02'], afh: ['PSEO-01'],
    bestanden: ['uitvoer/seo-pilot/'],
    acceptatie: 'uit meerdere families, door alle kwaliteitspoorten, niet gepubliceerd',
    test: 'elke pagina draagt unieke inhoud en een geldige bronvermelding',
    status: 'TODO',
  },

  /* ---- DEEL K · GEO en Authority (P1) ---- */
  {
    id: 'AUTH-02', ws: 'K · Authority', prio: 2, klasse: 'A',
    titel: 'Een werkend lokaal Authority-product',
    req: ['AUTH-02'], afh: ['AREA-04'],
    bestanden: ['uitvoer/authority/'],
    acceptatie: 'zelfstandige informatiewaarde, reproduceerbare methodologie, bronnen en beperkingen, werkende pagina',
    test: 'de methodologie is na te rekenen uit de bijgeleverde data',
    status: 'TODO',
  },

  /* ---- DEEL M/N · Actualisatie en dashboard (P1) ---- */
  {
    id: 'SYNC-01', ws: 'M · actualisatie', prio: 2, klasse: 'A',
    titel: 'Dependency Graph tussen bronnen, modules, paginas en kansen',
    req: ['SYNC-01'], afh: [],
    bestanden: ['scripts/sync/graaf.mjs', 'scripts/sync/codelezer.mjs'],
    acceptatie: 'bij een bronwijziging is zichtbaar welke rapportages en paginas geraakt worden',
    test: 'een wijziging in een bron markeert precies de afhankelijke onderdelen en niet meer',
    status: 'TODO',
  },

  /* ---- DEEL O · Acceptatie (P0) ---- */
  {
    id: 'QA-05', ws: 'O · acceptatie', prio: 1, klasse: 'A',
    titel: 'De volledige mutatieset afronden, inclusief de groep belangrijk',
    req: ['QA-05'], afh: [],
    bestanden: ['scripts/mutatieproef.mjs'],
    acceptatie: 'kritiek 100 procent, volledige set minimaal 90 procent, met uitvoeringsduur per groep',
    test: 'geen mutatie verwijderd om de score te verbeteren',
    status: 'TODO',
  }
];

/* --------------------------------------------------------------------- CLI */
const BESTAND = new URL('./voortgang.json', import.meta.url);

export async function laadStatus() {
  const { readFileSync, existsSync } = await import('node:fs');
  if (!existsSync(BESTAND)) return {};
  try { return JSON.parse(readFileSync(BESTAND, 'utf8')).status || {}; } catch { return {}; }
}

export async function zetStatus(id, status, notitie = '') {
  const { readFileSync, writeFileSync, existsSync } = await import('node:fs');
  const nu = existsSync(BESTAND) ? JSON.parse(readFileSync(BESTAND, 'utf8')) : { status: {}, log: [] };
  nu.status[id] = { status, notitie, tijd: new Date().toISOString() };
  nu.log = (nu.log || []).concat([{ id, status, notitie, tijd: new Date().toISOString() }]).slice(-500);
  writeFileSync(BESTAND, `${JSON.stringify(nu, null, 2)}\n`);
  return nu.status[id];
}

export async function metStatus() {
  const s = await laadStatus();
  return TAKEN.map((t) => ({ ...t, status: s[t.id]?.status || t.status, notitie: s[t.id]?.notitie || '' }));
}

async function hoofd() {
  const argv = process.argv.slice(2);
  const taken = await metStatus();

  if (argv.includes('--json')) { console.log(JSON.stringify(taken, null, 2)); return; }

  if (argv.includes('--volgende')) {
    const klaar = new Set(taken.filter((t) => t.status === 'KLAAR').map((t) => t.id));
    const kan = taken
      .filter((t) => t.status === 'TODO' && t.klasse !== 'D')
      .filter((t) => (t.afh || []).every((a) => klaar.has(a)))
      .sort((a, b) => a.prio - b.prio || a.id.localeCompare(b.id));
    if (!kan.length) { console.log('geen uitvoerbare taak — alles klaar of geblokkeerd op een afhankelijkheid'); return; }
    const t = kan[0];
    console.log(`${t.id}  [${t.klasse}·p${t.prio}]  ${t.titel}`);
    console.log(`  werkstroom : ${t.ws}`);
    console.log(`  bestanden  : ${t.bestanden.join(', ')}`);
    console.log(`  acceptatie : ${t.acceptatie}`);
    console.log(`  test       : ${t.test}`);
    return;
  }

  const perStatus = {};
  for (const t of taken) perStatus[t.status] = (perStatus[t.status] || 0) + 1;

  if (argv.includes('--md')) {
    console.log('# Implementatiebacklog\n');
    console.log(`${taken.length} taken · ${Object.entries(perStatus).map(([k, v]) => `${k}: ${v}`).join(' · ')}\n`);
    const perWs = {};
    for (const t of taken) (perWs[t.ws] ||= []).push(t);
    for (const [ws, lijst] of Object.entries(perWs)) {
      console.log(`## ${ws}\n`);
      console.log('| id | klasse | taak | status | afhankelijk van |');
      console.log('|---|---|---|---|---|');
      for (const t of lijst.sort((a, b) => a.id.localeCompare(b.id))) {
        const merk = t.status === 'KLAAR' ? '**KLAAR**' : t.status === 'GEBLOKKEERD' ? '**GEBLOKKEERD**' : t.status;
        console.log(`| \`${t.id}\` | ${t.klasse} | ${t.titel} | ${merk} | ${(t.afh || []).join(', ') || '—'} |`);
      }
      console.log('');
    }
    return;
  }

  console.log(`BACKLOG — ${taken.length} taken`);
  console.log(Object.entries(perStatus).map(([k, v]) => `  ${k}: ${v}`).join('\n'));
  console.log('');
  for (const t of taken.sort((a, b) => a.prio - b.prio || a.id.localeCompare(b.id))) {
    const vlag = { KLAAR: '✓', BEZIG: '·', GEBLOKKEERD: '✗', TODO: ' ' }[t.status] || ' ';
    console.log(`  ${vlag} ${t.id.padEnd(9)} [${t.klasse}·p${t.prio}] ${t.titel}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) hoofd();
