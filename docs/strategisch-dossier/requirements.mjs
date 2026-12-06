#!/usr/bin/env node
/* ============================================================================
   DE CENTRALE REQUIREMENTSMATRIX — DE ENIGE WAARHEID
   ----------------------------------------------------------------------------
   §4 van de Final Completion-opdracht: "Maak één centrale requirementsmatrix.
   Geen afzonderlijke concurrerende backlogs."

   Gebruik:
     node docs/strategisch-dossier/requirements.mjs            overzicht
     node docs/strategisch-dossier/requirements.mjs --md        markdown
     node docs/strategisch-dossier/requirements.mjs --json      ruwe data
     node docs/strategisch-dossier/requirements.mjs --open      wat nog open is
     node docs/strategisch-dossier/requirements.mjs --controle  valideer de matrix

   ───────────────────────────── WAAROM DIT BESTAND ───────────────────────────
   Deze ronde begon met een gemeten probleem: `docs/autonoom/backlog.mjs` noemt
   zich de bron van waarheid, en DERTIEN van zijn 55 taken wezen naar een pad
   dat niet bestond terwijl het onderdeel wél gebouwd was onder een andere
   naam. Wie op die status afgaat, concludeert dat de Opportunity Intelligence,
   de gebiedenlaag en de afhankelijkheidsgraaf niet bestaan.

   Een matrix die niet klopt, is erger dan geen matrix: zij geeft een
   meetbaar ogend antwoord dat fout is. Daarom heeft deze matrix een
   CONTROLESTAND (`--controle`) die weigert bij:

     · een status die operationeel claimt zonder bewijs;
     · een implementatiepad dat niet bestaat;
     · een testbewijs dat naar een niet-bestaand toetsbestand wijst;
     · een afhankelijkheid naar een onbekende id;
     · een dubbele id.

   `scripts/toets.mjs` draait die controle als toets mee, dus de matrix kan
   niet stil verouderen.

   ───────────────────────────── DE STATUSWAARDEN ─────────────────────────────
   §75 schrijft precies zeven eindstatussen voor. Zij staan hieronder als
   `STATUS` en de controlestand accepteert geen andere waarde. Het verschil
   tussen de eerste drie is het verschil dat deze hele ronde bewaakt:

     VOLLEDIG_OPERATIONEEL   draait in productie en is daar gemeten
     LOKAAL_OPERATIONEEL     draait hier volledig, met echte gegevens
     MET_TESTADAPTER         draait hier volledig, maar tegen een adapter
     WACHT_OP_ACTIVERING     code compleet, wacht op een externe toegang
     GEDEELTELIJK            een deel draait, een deel niet
     EXTERN_GEBLOKKEERD      kan hier niet worden afgemaakt
     NIET_AFGEROND           niet gebouwd

   ───────────────────────────── HERKOMST ─────────────────────────────────────
   §4: "Claim niet dat een gereconstrueerde tekst de letterlijke oorspronkelijke
   opdracht is." Elke requirement draagt daarom een `herkomst` met één van:

     FC §N              letterlijk uit de Final Completion-opdracht
     R3 GERECONSTRUEERD functioneel herleid; niet de oorspronkelijke tekst
     R1/R2 BACKLOG      uit docs/autonoom/backlog.mjs, met de taak-id
     GEMETEN            een eis die uit een meting van deze repository volgt
   ========================================================================== */
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..');

export const STATUS = Object.freeze({
  VOLLEDIG_OPERATIONEEL: 'VOLLEDIG_OPERATIONEEL',
  LOKAAL_OPERATIONEEL: 'LOKAAL_OPERATIONEEL',
  MET_TESTADAPTER: 'MET_TESTADAPTER',
  WACHT_OP_ACTIVERING: 'WACHT_OP_ACTIVERING',
  GEDEELTELIJK: 'GEDEELTELIJK',
  EXTERN_GEBLOKKEERD: 'EXTERN_GEBLOKKEERD',
  NIET_AFGEROND: 'NIET_AFGEROND',
});

/** De statussen die BEWIJS vereisen. Een claim zonder bewijs is geen status. */
const EIST_BEWIJS = new Set([
  STATUS.VOLLEDIG_OPERATIONEEL,
  STATUS.LOKAAL_OPERATIONEEL,
  STATUS.MET_TESTADAPTER,
]);

export const PRIORITEIT = Object.freeze({ P0: 'P0', P1: 'P1', P2: 'P2', P3: 'P3' });

/* ============================================================================
   DE MATRIX
   ----------------------------------------------------------------------------
   Velden per §4: id, herkomst, beschrijving, prioriteit, acceptatie,
   implementatie, test, review, afhankelijk, status, bewijs.

   `implementatie` en `test` zijn PADEN en worden door `--controle` nagelopen.
   Een pad dat niet bestaat is een fout in deze matrix, niet in de code.
   ========================================================================== */
export const REQUIREMENTS = [
  /* ===================================================== A · FUNDAMENT ==== */
  {
    id: 'FUND-01', herkomst: 'FC §4', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Permanent strategisch dossier met de volledige opdracht, zodat contextverlies de ronde niet meer kan breken',
    acceptatie: 'de letterlijke opdracht staat op schijf; gereconstrueerde tekst is als zodanig gemerkt; één centrale matrix',
    implementatie: ['docs/strategisch-dossier/01-opdracht-final-completion.md', 'docs/strategisch-dossier/requirements.mjs'],
    test: ['docs/strategisch-dossier/test/matrix.test.mjs'],
    review: null, review_aanduiding: 'geen apart reviewverslag: eigen controlestand --controle, als toets in de centrale suite',
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'de opdrachttekst staat integraal in 01-opdracht-final-completion.md; deze matrix draagt een controlestand die weigert bij een onbestaand pad of een claim zonder bewijs',
  },
  {
    id: 'FUND-02', herkomst: 'FC §2 + §80', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Opleverpakket en commit mogen niet uiteenlopen: één run, één commit, één meting',
    acceptatie: 'het opleverscript weigert een vuile werkboom; alle metingen komen uit dezelfde run als het pakket',
    implementatie: ['scripts/oplevering.mjs'],
    test: ['scripts/test/oplevering-consistentie.test.mjs'],
    review: null, review_aanduiding: 'geen apart reviewverslag: de drie afwijkingen van de ronde-3-ZIP zijn herleid tot één oorzaak',
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'scripts/oplevering.mjs weigert een vuile werkboom met exitcode 1 en de lijst gewijzigde bestanden (gemeten), draait alle 9 metingen IN dezelfde run in plaats van een eerder bestand te kopieren, en meet de werkboom opnieuw NA het bouwen zodat een meetstap die zelf iets wijzigt opvalt. 9 toetsen, waaronder een haak die controleert dat het script de oude metingenmap niet meer kopieert — dat kopieren was de oorzaak van de 1130-versus-1201-afwijking',
  },

  /* ============================================ B · COMMERCIËLE KETEN ==== */
  {
    id: 'NIV-01', herkomst: 'FC §8 niveau 1', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Niveau 1 acquisitierapportage uit publieke gegevens, voor alle twaalf genoemde producten',
    acceptatie: 'geen verplichte kwartierdata, geen verplichte aansluitgegevens, geen onbewezen financiële claims',
    implementatie: ['scripts/rapport/engine.mjs', 'scripts/rapport/modules.mjs', 'scripts/rapport/contracten.mjs'],
    test: ['scripts/rapport/test/rapport.test.mjs', 'api/test/rapportketen.test.mjs', 'api/test/portefeuille-aanvraag.test.mjs'],
    review: 'uitvoer/reviews-ronde3/00-eindreview.md',
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'veertien voorbeeldrapportages 14/14 PASS met PDF-keuring; dertien vastgoedtypen in VASTGOEDTYPEN. EEN VAN DE TWAALF PRODUCTEN WAS LANGS DE PUBLIEKE WEG NIET TE KRIJGEN, en dat is op 5 december 2026 gedicht (G-a1e5df68, commit ac08b0c0): de motor las portefeuille_csv al bij stap 1c en de CLI maakte er al een rapport mee, maar valideer() in api/rapport/aanvraag.js nam het veld niet over en de aanvraagreis had geen plek om de objectlijst in te doen. Elke publieke aanvraag met entiteit portefeuille eindigde daardoor op ONVOLDOENDE_DATA met "vraagt een objectlijst". Gemeten over de ECHTE publieke route met twintig objecten: status GEREED, elf modules, portefeuille=GEREED, rapportage-HTML in de opslag; zonder de reparatie 19/22 in dezelfde suite. DE 8 kB-GRENS IS GEMETEN EN NIET VERHOOGD: twintig panden kosten 2.076 van de 8.192 bytes en de kantelrand ligt bij 109 panden (8.229 B), dus is er geen gemeten grond om een grens te verzetten die voor elke publieke JSON-route tegelijk geldt. In plaats daarvan zet de route een EIGEN plafond, afgeleid van MAX_BODY en strikt daaronder, zodat een te grote lijst de maat, de grens en de ondertekende aanleverroute terugkrijgt in plaats van een 413 zonder reden. En FA paragraaf 29 erbij: corporatiebezit stond in de keuzelijst waarvoor de reis een straatadres opzoekt, dus moest een portefeuillehouder een pand kiezen dat daarna niets betekende; dat type vraagt nu een gemeente, met de unie van de twee keuzelijsten onveranderd zodat het contract in_aanvraagreis blijft kloppen',
  },
  {
    id: 'NIV-02', herkomst: 'FC §8 niveau 2', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Niveau 2 individuele energieanalyse: vervolgflow waarin de lead zeventien soorten aanvullende gegevens kan verstrekken',
    acceptatie: 'hergebruikt de bestaande lead en rapportage; vraagt niets opnieuw; veilige uploads met herkomst en voortgang; toont wat nog ontbreekt',
    implementatie: ['scripts/rapport/niveaus.mjs'],
    test: ['scripts/rapport/test/niveaus.test.mjs'],
    review: null,
    afhankelijk: ['NIV-01'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'GEGEVENS draagt alle 17 posten van §8 met vorm, validatie, bandbreedte en wat elke post ONTSLUIT; 23 toetsen. `alBekendUit()` haalt bekende gegevens uit de vraaglijst — een nee op "heeft u zonnepanelen" vinkt het af, een ja laat de vraag staan maar voorgevuld. De gebiedsstand maakt de vraag naar de AANSLUITING nooit overbodig (§11) en daar staat een eigen haak op. Buiten de bandbreedte wordt gemarkeerd, niet geweigerd; een padscheider in een uploadnaam wél geweigerd. UITGEBREID OP 5 DECEMBER 2026 VOOR FA §15: de zeventien posten van §8 zijn INDIVIDUEEL gesteld ("uw aansluiting", "uw jaarverbruik"), en een parkmanager van twintig bedrijven kan die niet beantwoorden zonder te gokken. `gegevensVoor()` levert daarom per ENTITEIT een set: voor een collectief de tien collectieve gegevens van COLL-01 plus de vier §8-posten die over een gebied kunnen gaan (kwartierdata, energiefacturen, energieproblemen, noodstroombehoefte), en voor een pand de zeventien onveranderd. Gemeten: de vraaglijst van een collectief bevat geen enkele individuele pandvraag, en geen VEREIST gegeven dat geen collectieve vereiste kan vervullen — `energiefacturen` droeg individueel vereist_voor [2,3] en stond anders voor altijd in nog_nodig zonder iets te ontsluiten. `voortgang()` leest zijn noemer uit dezelfde set: met `GEGEVENS` bleef een volledig ingevuld collectief dossier op "0 van de 15" staan DE DOCUMENTLAAG, 6 december 2026 (G-1259d19d). Tot deze ronde leverde niveau 2 JSON over een interne route en bestond er geen DOCUMENT; §3 noemt het drie RAPPORTAGEniveaus. `scripts/rapport/niveaudocument.mjs · niveau2Document()` stelt er nu een samen en `render.mjs` maakt er dezelfde PDF van als van een rapportage — geen tweede renderer, maar een vierde DOCUMENTSOORT met een eigen omslag en een eigen leadalinea. Die leadalinea was de scherpste bevinding: de vaste tekst \u0022opgemaakt zonder dat u verbruiksgegevens hoefde aan te leveren\u0022 is voor niveau 2 het tegenovergestelde van waar. Gemeten artefact: `node scripts/rapport/cli.mjs --niveaudocumenten` levert 26-niveau2-individuele-energieanalyse, 6 bladen, taalpoorten PASS (45 tekstdelen), licentiepoort PASS, lekpoort PASS (174 zones), bladkeuring 0 fouten en 0 na te kijken, elke bladzijde als afbeelding bekeken. Het document draagt GEEN bedrag en zegt waarom: dat hoort bij niveau 3.',
  },
  {
    id: 'NIV-03', herkomst: 'FC §8 niveau 3', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Niveau 3 technische en financiële businesscase op de aangeleverde gegevens',
    acceptatie: 'uitsluitend goedgekeurde parameters, of expliciet gemarkeerde project-/testprijzen; testprijzen nooit als publieke prijs',
    implementatie: ['scripts/rapport/businesscase.mjs', 'scripts/rapport/financieel/projectprijzen.mjs'],
    test: ['scripts/rapport/test/businesscase.test.mjs'],
    review: null,
    afhankelijk: ['NIV-02'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'gemeten op het kantoorpand Utrechtseweg 310: 100,8 kWp uit 800 m² dak, 310 kW piek uit kwartierdata, 62 kW/124 kWh batterij, piek 310 → 248 kW onder het contract van 250 kW. Met projectprijzen: investering 121.836 euro, besparing 7.609 euro/jaar, terugverdientijd 16,0 jaar, NCW −47.935 euro. Drie scenario\'s (zonder batterij 9,1 jaar) en zeven gevoeligheidspunten. 25 toetsen. De rekenkern is HERGEBRUIKT en niet nagebouwd (§7). AANGEVULD OP 5 DECEMBER 2026 VOOR FA §15, en opnieuw door hergebruik: `collectieveRekeninvoer()` legt een NAAMkaart neer van de collectieve gegevens op de sleutels die deze module al leest, en `piek()` kreeg één extra grondslag (OPGEGEVEN_GEZAMENLIJKE_PIEK, herkomst DOOR_GEBRUIKER_VERSTREKT met een eigen voorbehoud over de gelijktijdigheid). Geen tweede rekenkern, geen tweede prijsconfiguratie. De kaart HERNOEMT alleen: er is geen regel die een gezamenlijk getal door het aantal deelnemers deelt, want dat zou een aansluitwaarde per deelnemer verzinnen. Zij vult uitsluitend LEGE plekken en meldt een botsing in plaats van haar weg te rekenen, en zij maakt van `gezamenlijke_ems_sturing` op \'in_aanbouw\' of \'onbekend\' GEEN tweetallige `ems_aanwezig`. Eén gemeten correctie op mijn eigen eerste versie: de nieuwe grondslag stond achter `if (!kwartierdata …)` en viel toen om op precies het geval waarvoor zij bestaat — een collectief dat de piek opgaf ÉN een nog niet verwerkt kwartierbestand aanleverde, kreeg de weigering \'de piek is er nog niet uit gelezen\' met een bruikbaar getal in dezelfde opgave. De gemeten piek gaat nog steeds voor; het is een rangorde en geen voorwaarde DE DOCUMENTLAAG EN DE BUITENDEUR, 6 december 2026 (G-1259d19d en G-577352c5). `businesscaseDocument()` in scripts/rapport/niveaudocument.mjs stelt het niveau-3-document samen, en het haalt zijn bedragen NIET uit `bereken()` maar uit `rekenMetGoedkeuring()` — naad 3 uit de koptekst van financieel/index.mjs, en daarmee gesloten. Gemeten met het register zoals het op schijf staat: geen `goedkeuring` op de wortel, dus zes weigeringen en geen bedrag; het document is daarmee niet leeg maar eerlijk, met de technische dimensionering volledig erin en de prijsversie bij elke weigering. Met een testregister mét goedkeuring draagt hetzelfde document de bedragen, met de prijsversie en de goedkeurder in de TEKST (regel F5 van de lekpoort). Artefact: 27-niveau3-businesscase, 8 bladen, alle poorten PASS. EN DE PORTEFEUILLEWEG IS ERBIJ GEKOMEN (G-45e6ee0e): `zonUit()` leest sinds deze ronde ook het dak dat de eigenaar zelf per pand heeft aangeleverd, opgeteld met somPotentieel(); gemeten 16.311 m2 over drie panden en 2.055,2 kWp, met dezelfde uitkomst wanneer hetzelfde pand twee keer in het bestand staat. De dakmodule blijft bij entiteit portefeuille uitgeschakeld — die meet het dak van EEN pand.',
  },
  {
    id: 'NIV-04', herkomst: 'FC §9', prioriteit: PRIORITEIT.P0,
    beschrijving: 'De overgangen tussen de drie niveaus, met leadidentificatie, historie, versiebeheer, status en toewijzing',
    acceptatie: 'de volledige keten werkt lokaal met synthetische klanten',
    implementatie: ['api/rapport/niveaus.js'],
    test: ['api/test/niveauketen.test.mjs'],
    review: null,
    afhankelijk: ['NIV-02', 'NIV-03'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'acht gespreksstanden met een OVERGANGEN-tabel; de volledige keten doorlopen levert 7 stappen historie, elk met tijd en naam. Gemeten weigeringen: een sprong over een stand (met de alternatieven erbij), GEGEVENS_ONTVANGEN zonder gegevens, ANALYSE_GEREED zonder haalbaar niveau 2, OFFERTE zonder BEIDE reviews, elke overgang zonder naam, en een eindstand. Een tweede opgave overschrijft niet maar komt als versie 2 — 48.000 blijft naast 480.000 staan. 20 toetsen. TWEE NADEN IN DEZE LAAG ZIJN OP 5 DECEMBER 2026 GEMETEN EN GEREPAREERD, beide gevonden door de collectieve keten van COLL-01. (1) `GEGEVENSSLEUTELS` werd uit `GEGEVENS` afgeleid — de zeventien INDIVIDUELE posten — terwijl `valideer()` sinds FA §15 de unie kent: beide schrijfroutes (`POST /niveaus/:id/gegeven` en de publieke `POST /r/:id/gegeven`) weigerden elk collectief gegeven met HTTP 422 en "\'deelnemers\' is geen bekende gegevenssoort". Hij komt nu uit `ALLE_GEGEVENS`; de waarschuwing in de kop van dat blok was dus geen hypothese. (2) `dossierstand()` en `publiekeStand()` zochten het niveaulabel OPNIEUW op in `NIVEAULABEL[...]` terwijl `stand()` het entiteitsbewuste label al droeg: een collectief dossier op niveau 3 heette daarmee "Technische en financiële businesscase" in plaats van de collectieve naam. Beide lezen nu `s.hoogste_label`. Twee bronnen voor hetzelfde label, en de tweede wist niets van de entiteit',
  },
  /* ========================================================================
     FA §15 — HET COLLECTIEVE ENERGIEPROJECT ALS EIGEN ENTITEIT
     ------------------------------------------------------------------------
     Dit requirement komt uit de VIERDE opdracht (Final Activation) en staat
     daarom niet in de FC-reeks. Hij is hier ingevoegd en niet onder NIV-02 of
     NIV-03 geschoven, omdat §15 geen uitbreiding van die twee is maar een
     TWEEDE entiteit met eigen gegevens en eigen acceptatiecriteria.
     ====================================================================== */
  {
    id: 'COLL-01', herkomst: 'FA §15', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Collectieve energieprojecten als eigen entiteit: bedrijventerreinen, energy hubs, groepstransport, collectieve opslag, collectieve laadinfrastructuur en gezamenlijke EMS-sturing bereiken de collectieve technische analyse en businesscase',
    acceptatie: 'niet afhankelijk van irrelevante gebouw- of dakmodules; passende aanvullende gegevens en acceptatiecriteria; geen verzonnen individuele aansluitgegevens of collectieve contractrechten',
    implementatie: ['scripts/rapport/collectief.mjs', 'scripts/rapport/niveaus.mjs', 'scripts/rapport/kwalificatie.mjs', 'api/rapport/niveaus.js', 'api/rapport/intern-niveaus.js', 'api/rapport/index.js', 'scripts/demonstratie.mjs', 'aanvraag/aanvraag.js', 'aanvraag/index.html'],
    test: ['scripts/rapport/test/collectief.test.mjs', 'api/test/collectieve-keten.test.mjs', 'api/test/publieke-vervolgflow.test.mjs', 'scripts/qa/test/negen-ingangen.test.mjs', 'scripts/browsertest/test/collectieve-reis.test.mjs'],
    review: null, review_aanduiding: 'geen apart reviewverslag: drie mutatieproeven, elk met beide uitslagen in het bewijsveld',
    afhankelijk: ['NIV-02', 'NIV-03', 'NIV-04'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'HET DEFECT IS GEMETEN OP 5 DECEMBER 2026 EN HET WAS STRUCTUREEL. Met ALLE zeventien §8-gegevens aangeleverd kwam `stand()` voor vastgoedtype \'gebied\' uit op hoogste_niveau 2 met niveau 3 op mist ["dakconstructie"], en voor \'industrie\' op 3 met niets mist. De oorzaak lag tussen drie lagen die elk groene toetsen hadden: `NIVEAUVEREISTEN[3]` eist `dakconstructie`, `VERVULT.dakconstructie` vervult hem uitsluitend uit `uit_module: \'dak\'`, en `MODULES` draagt bij die module `nietBijEntiteit: [\'gebied\', \'portefeuille\']`. Een gebiedsrapportage heeft dus per constructie geen dakmodule, en daarmee was dit een vereiste zonder vervuller. GEVOLG OVER DE HELE KETEN, gemeten over HTTP: `POST /api/intern/beheer/niveaus/<id>/businesscase` gaf 409 met "dit dossier staat op niveau 2 (Individuele verdieping); een businesscase vraagt niveau 3", en de offerteroute had daarna niets om over te dragen. COMMERCIËLE OMVANG: 352 HTML-pagina\'s dragen een conversieknop met `type=gebied` (waaronder /energy-hubs met `rapportagetype=collectieve-verkenning`), plus /sectoren/bedrijventerreinen met `type=bedrijventerrein`. NA DE REPARATIE, gemeten in dezelfde sessie: \'gebied\' en \'bedrijventerrein\' komen beide op niveau 3 met label "Collectieve technische en financiële businesscase", de businesscaseroute geeft 200, en de offerte-overdracht levert 2 offerteregels met controletotaal 156.100 euro excl. De MAAT is niet leeg: gezamenlijke piek 900 kW (DOOR_GEBRUIKER_VERSTREKT, grondslag OPGEGEVEN_GEZAMENLIJKE_PIEK), batterij 180 kW / 360 kWh, peak shaving 900 → 720 kW onder het collectieve contract van 750 kW, eigengebruiksdeel 0,35. WAT MET OPZET BLIJFT WEIGEREN: de zonmaat. Een gebiedsrapportage draagt geen dakoppervlak, en de weigering noemt sinds deze ronde de JUISTE reden ("deze rapportage gaat over een GEBIED en heeft daarom geen dakmodule") in plaats van "de dakmodule is niet gereed" — dat laatste leest als een storing in een rapportage die niets mankeert. DE GRENS VAN §15 IS AFGEDWONGEN EN NIET BELOOFD: geen enkel collectief gegeven vraagt een aansluitCAPACITEIT per deelnemer (`deelnemers` vraagt of er een eigen aansluiting IS, niet hoe groot), de rekenkaart HERNOEMT alleen en deelt nooit een gezamenlijk getal door het aantal deelnemers, en `groepstransportovereenkomst` en `collectieve_zeggenschap` zijn DRIETALLIG met drie verschillende voorbehoudteksten — stilte leest nooit als "bestaat". Die voorbehouden reizen tot in `businesscase().voorbehouden` en tot in de vastgelegde samenvatting. GEEN TWEEDE REKENKERN: `collectieveRekeninvoer()` legt een naamkaart neer en `piek()` kreeg één extra grondslag; de rest van `businesscase.mjs` is onveranderd, en `vereist_voor` van de collectieve gegevens wordt AFGELEID uit de vervulkaart omdat de handgeschreven versie er in mijn eigen eerste opzet op vijf van de tien posten al van afweek. TOETSEN: scripts/rapport/test/collectief.test.mjs 38/38, api/test/collectieve-keten.test.mjs 5/5, scripts/browsertest/test/collectieve-reis.test.mjs 11/11. DRIE MUTATIEPROEVEN, elk met BEIDE uitslagen: met de collectieve vereisten en vervulkaart uitgezet 31/38 (7 rood) tegenover 38/38, dezelfde mutatie over HTTP 2/5 (3 rood) tegenover 5/5, en met de gebiedsstatusteksten uitgezet 10/11 (1 rood) tegenover 11/11. WAT GEMETEN IS EN BUITEN DIT REQUIREMENT VALT: `portefeuille` draagt dezelfde module-uitsluiting en heeft daarmee hetzelfde gat — ook een vastgoedportefeuille bereikt niveau 3 niet. Dat is de vastgoedportefeuille-ingang van FA §13 en niet §15; het is gemeld en niet stil meegerepareerd. DE VEREISTENNAAD IS OP 6 DECEMBER 2026 GEMETEN EN GEDICHT, en zij kostte de collectieve reis haar laatste twee stappen. De vereistentabel `COLLECTIEVE_NIVEAUVEREISTEN` noemt GROEPEN (collectieve_piek, collectief_transport, collectieve_opwek, deelnemersopgave) en de schrijfroutes nemen VELDEN aan (gezamenlijke_piek_kw, collectief_transportvermogen_kw, collectieve_opwek_kwp, deelnemers); gemeten over beide lijsten is GEEN ENKELE van de zes groepnamen ook een aanleversleutel. Wie de tabel las om te weten wat hij moest aanleveren, kreeg HTTP 422 met "is geen bekende gegevenssoort" en 27 sleutels erachter — een weigering zonder wegwijzer. GEMETEN GEVOLG IN DE DEMONSTRATIE: de parkmanagerreis van `scripts/demonstratie.mjs` leverde 8 van de 10 opgaven aangenomen, want `deelnemers` droeg per regel `aansluiting` en `collectieve_laadinfrastructuur` droeg `locatie` en `punten` — drie namen die in geen veldvorm staan. `deelnemers` vervult `deelnemersopgave` en die vereiste staat op niveau 2 ÉN 3, dus bleef het dossier op niveau 1 (Gebiedsverkenning), weigerde de businesscaseroute met HTTP 409 en kwam de reis tot stap 7. DE REPARATIE IS ÉÉN PLEK EN GEEN TWEEDE LIJST: `sleutelsVoorVereiste()`, `vereistenZonderVervuller()` en `vereistenaamAlsSleutel()` in collectief.mjs lezen uitsluitend `COLLECTIEF_VERVULT`, de kaart die er al was. Beide schrijfroutes — de interne `POST /niveaus/:id/gegeven` en de publieke `POST /r/:id/gegeven` — antwoorden op een groepnaam nu met `lever_in_plaats_daarvan`, en `GET /niveaus` draagt `collectieve_vereisten` met per vereiste de velden die haar vervullen. NA DE REPARATIE, gemeten op dezelfde opstelling: 10 van de 10 opgaven aangenomen, niveau 3, stap 7 VASTGELEGD en stap 8 OVERDRACHT GEREED met 2 offerteregels en controletotaal 156.100 euro; de demonstratie als geheel komt van 2 op 3 van de 5 klanttypen tot en met de offertevoorbereiding. DE VALIDATOR IS NIET VERZWAKT: `collectieve_opwek_kwp: 0` en `collectieve_batterij_kwh: 0` komen er door met ok=true en leeg=false, en een lijstveld dat niet in de veldvorm staat wordt nog steeds geweigerd met de naam van dat veld erbij. TOETSEN: scripts/rapport/test/collectief.test.mjs 43/43 (6 nieuw op de afbeelding, waaronder de drietallige ingang), api/test/collectieve-keten.test.mjs 9/9 (4 nieuw, waarvan één de RONDE reis maakt: de weigering noemt een veld, dat veld gaat er daarna werkelijk door, voor elke vereiste uit de tabel), api/test/publieke-vervolgflow.test.mjs 21/21, scripts/qa/test/negen-ingangen.test.mjs 54/54. DE POORT STAAT IN scripts/qa/negen-ingangen.mjs: `keurVereistennaad()` meet drie eigenschappen zonder één aantal te pinnen — geen vereiste zonder vervuller, geen groepnaam zonder wegwijzer die uitsluitend bestaande sleutels noemt, en geen opgave in de demonstratie die de route weigert. Zij leest de rijen UIT `KLANTEN` in demonstratie.mjs en niet uit een kopie; `meetAlles()` strandt met een reden zodra zij rood staat. TWEE REGRESSIEPROEVEN, elk met BEIDE uitslagen: met de oude veldvormen terug meldt de poort ok=false met 2 geweigerde opgaven tegenover ok=true met 0, en met de wegwijzer uit de interne route gehaald faalt api/test/collectieve-keten.test.mjs 8/9 tegenover 9/9',
  },
  {
    id: 'OFF-01', herkomst: 'FC §10', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Gestandaardiseerde overdracht van businesscase naar offerte, zonder dubbele invoer',
    acceptatie: 'volledig overdrachtscontract, werkende testadapter en reproduceerbare integratietest; menselijke goedkeuring blijft',
    implementatie: ['scripts/rapport/offerte/contract.mjs', 'scripts/rapport/offerte/adapter.mjs', 'api/rapport/intern-niveaus.js'],
    test: ['scripts/rapport/offerte/test/contract.test.mjs', 'api/test/intern-niveaus.test.mjs'],
    review: null,
    afhankelijk: ['NIV-03'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'de overdracht is via POST /api/intern/beheer/niveaus/<id>/offerte aan te roepen en levert 2 offerteregels met controletotaal 113.336 euro, exact gelijk aan de investeringsindicatie van de rekenkern. Zonder deal 422, zonder beide reviews 409, zonder naam 422. verstuurd=false en in_crm=false staan in het antwoord. De goedkeuringsnamen komen uit het dossier en niet uit het verzoek HET OFFERTEDOCUMENT, 6 december 2026 (G-2a00ccd8). De overdracht leverde regels; er werd geen DOCUMENT van gerenderd. `offertedocument()` in scripts/rapport/niveaudocument.mjs maakt er hetzelfde soort rapportobject van, met de offerteregels, de twee menselijke goedkeuringen OP HET BLAD en de posten die er niet in zitten met hun reden. DRIE POORTEN VOOR HET BEDRAG, alle drie gemeten: geen document zonder goedgekeurde prijsversie, geen document wanneer de regels onder een ANDERE versie zijn geprijsd, en geen document wanneer de klantroute geen investeringsindicatie afgeeft terwijl de motorroute wel regels leverde — dat laatste gemeten met een testregister dat twee regels van samen 934.000 euro opleverde die de klantroute weigert. EN DE UITGIFTE IS MEEGEGAAN: `uitgifte.mjs` kent DOCUMENTSOORT, de soort zit in de HANDTEKENING (een rapportagelink opent geen offerte van hetzelfde dossier), en een offerte zonder beide goedkeuringen krijgt REDEN.GEEN_GOEDKEURING met HTTP 409. De ondertekende tekst voor een rapportage is letterlijk onveranderd, nagerekend met de hand in de toets.',
  },
  {
    id: 'COM-01', herkomst: 'FC §11', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Commerciële kwalificatie met zes gescheiden assen en een uitlegbare classificatie per lead',
    acceptatie: 'geen willekeurige leadscore; elke classificatie uitlegbaar; commerciële relevantie, technische en financiële haalbaarheid, klantintentie, urgentie en datakwaliteit apart',
    implementatie: ['scripts/rapport/kansen/assen.mjs', 'scripts/rapport/kansen/matrix.mjs', 'scripts/rapport/intentie.mjs', 'api/rapport/leadmapping.js'],
    test: ['scripts/rapport/test/kansen.test.mjs', 'api/test/lead-assen.test.mjs'],
    review: 'uitvoer/reviews-ronde3/00-eindreview.md',
    afhankelijk: ['NIV-01'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'alle ZES assen van FC paragraaf 11 staan apart in de lead, elk met een eigen waarde, herkomstklasse en UITLEG, en zonder samengestelde score. Twee ontbraken en zijn toegevoegd: klantintentie (uit de aanvraag, een sleutel uit het register van 10 intenties) en datakwaliteit (uit de modulestanden, met een LEGE module expliciet NIET als gat geteld). En tel() in de kansenmatrix telde maar twee assen; nu telt hij alle zeven plus de urgentieredenen. Gemeten op een echte lead via de draaiende keten: commercieel CONCREET 2 KANSRIJK 6 AFHANKELIJK 3 COLLECTIEF 1, technisch WAARSCHIJNLIJK 1 ONBEKEND 11, financieel GEEN_VERBRUIK 12, urgentie KNELPUNT 11 GEEN 1, datakwaliteit 11 van de 12 modules. 14 toetsen pinnen dat er geen veld score heet en dat een onbepaalbare as ONBEKEND zegt met de reden en niet nul',
  },
  {
    id: 'COM-02', herkomst: 'FC §12', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Automatische commerciële opvolging: negen statusovergangen met templates, triggers en wachtrijen',
    acceptatie: 'alles lokaal getest in een geïsoleerde mailomgeving; geen echte klanten',
    implementatie: ['api/rapport/opvolging.js', 'api/adapters/mail.js', 'api/rapport/intern-niveaus.js'],
    test: ['api/test/opvolging.test.mjs', 'api/test/intern-niveaus.test.mjs', 'api/test/crm-naad.test.mjs'],
    review: null,
    afhankelijk: ['NIV-04'], status: STATUS.MET_TESTADAPTER,
    bewijs: 'de 9 acties van FC paragraaf 12 bestaan, elk met de toestand of overgang die hem aanzet; 44/44 toetsen groen in 9 suites. De laag is via GET en POST /api/intern/beheer/niveaus/<id>/opvolging ontsloten; naarBuiten() blijft 0 in de geisoleerde omgeving en het grootboek landt in de opslag, zodat de idempotentiegrendel een tweede keer met 409 weigert. OP 5 DECEMBER 2026 BLEEK DEZE LAAG IN DE PRODUCTIESTAND STIL TE STAAN, en de oorzaak was de VOLGORDE van twee bezwaren en niet een ontbrekend onderdeel (G-99a36e74, commit ac08b0c0). `nietAls` van RAPPORTAGE_VERSTREKKING woog eerst de ONTVANGER en dan `geleverd`; er is in die stand geen contact omdat opslag.schoonAanvraag() het e-mailadres bij het aanmaken weghaalt — wat zo hoort — dus blokkeerde geenOntvanger() de HELE actie inclusief haar twee leadfasen, terwijl `geleverd` gevuld was. De leadstand bleef daardoor op RAPPORTAGE_AANGEVRAAGD, volgendeStatussen() staat maar een fase vooruit toe, en de fasen van actie 2, 6 en 8 waren onbereikbaar: de keten van FA paragraaf 29 stond vanaf de kwalificatie stil. `geleverd` wordt nu eerst gewogen, en dat mag omdat het een feit is — api/rapport/index.js zet dat veld uitsluitend bij mailUitkomst.ok. Zonder levering EN zonder adres blokkeert de hele actie nog steeds, met een eigen toets. GEMETEN BEIDE KANTEN OP: crm-naad 50/50 met de reparatie, 49/50 met de oude volgorde terug. En de laag wordt nu ook UITGEVOERD gemeten in plaats van gelezen (G-d28d3bd4): de stap `commerciele_opvolging` in scripts/qa/negen-ingangen.mjs en een leg in scripts/browsertest-paginareis.mjs zetten de actie aan en kijken of de leadfase verzet — in een echte browser op /laadplein, desktop en mobiel 17/17, met "RAPPORTAGE_GEGENEREERD naar RAPPORTAGE_GELEVERD" waar dezelfde reis eerder afsloeg op "er is geen e-mailadres bekend"',
  },

  /* ============================================ C · DATA INTELLIGENCE ==== */
  {
    id: 'DATA-01', herkomst: 'FC §13', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Gemeentelijke dekking afronden: het ontbrekende Rotterdam-profiel',
    acceptatie: 'geen langdurige individuele API-verwerking; niets verzinnen; bij een onbereikbare bron een robuuste fallback met duidelijke status',
    implementatie: ['scripts/rapport/gebiedsprofielen/cli.mjs', 'data/gebiedsprofielen/index.json'],
    test: ['scripts/authority/test/gemeenteprofielen.test.mjs'],
    review: null,
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'de voorraad is VOLLEDIG: 342 van de 342 gemeenten dragen een profiel, en --verouderd geeft 0 van 342. Rotterdam is op 3 december 2026 gebouwd met RAPPORT_GEBIED_TIMEOUT_MS=600000 in 1.245.618 ms. Daarmee is een eerdere conclusie WEERLEGD: V5 in RELEASE-VOORWAARDEN stelde dat Rotterdam ook met 240 s niet haalbaar was en dat dit een grens van de telroute was; het was een afregeling. V5 is herzien met de meting erbij. Gevolg voor de landelijke sommen, alle hermeten: 11.464.503 panden (was 11.241.441), 23.965.175 kWp (was 23.640.436), 3.322.718 installaties (was 3.281.570), 3.646 bedrijventerreinen en 104.438,8 ha bruto. Rotterdam staat nu zelf op plek twee van de zonranglijst met 324.739 kWp',
  },
  {
    id: 'DATA-02', herkomst: 'FC §14', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Landelijke geografische structuur voor tien entiteitssoorten met officiële identificaties',
    acceptatie: 'officiële identificaties en relaties; dezelfde gegevens voor rapportages, SEO, Authority en Commercial Intelligence',
    implementatie: [
      'scripts/rapport/gebieden/stelsels.mjs', 'scripts/rapport/gebieden/entiteiten.mjs',
      'scripts/rapport/gebiedsprofielen/samenstelling.mjs',
    ],
    test: [
      'scripts/rapport/gebieden/test/stelsels.test.mjs', 'scripts/rapport/gebieden/test/entiteiten.test.mjs',
      'scripts/rapport/gebieden/test/tien-soorten.test.mjs',
      'scripts/rapport/gebiedsprofielen/test/samenstelling.test.mjs',
    ],
    review: null,
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'Gemeten 5 december 2026. ALLE TIEN entiteitssoorten van §14 staan in SOORTEN, elk met '
      + 'een officiële identificatie die in deze sessie is gemeten: BAG-woonplaatscode (2.503 '
      + 'woonplaatsen, vier cijfers, bereik 1000–3636, geen voorloopnul), Nederlandse postcode '
      + '(474.676 PC6-gebieden), Mijnaansluiting-netbeheerdercode (6 features op de WFS-laag, '
      + 'dezelfde zes codes als data/bewijs/netbeheerders.json), capaciteitskaartgebied (8 '
      + 'voedingsgebied-id\'s en 5 TenneT-stations in de meegecommitte brondatarijen) en '
      + 'BAG-objectidentificatie (16 cijfers, objecttype op positie 5-6). `SOORTEN_FC14` telt tegen '
      + 'de opdracht en niet tegen de tabel. HET VORIGE BEWIJSVELD WAS ZELF TWEE KEER ONJUIST: het '
      + 'noemde "6 van de 10" door `land` mee te tellen — §14 noemt hem niet — en het liet '
      + '`vastgoedobject` ongenoemd, dat §14 wél noemt. De dekking was dus 5 van de 10. TWEE '
      + 'WEIGERINGEN ZIJN BEWEZEN en niet aangenomen: vijf panden in Land van Cuijk (GM1982, '
      + 'gevormd 2022) dragen alle vijf een identificatie die met 0756 begint — Boxmeer, opgeheven '
      + '— dus komt er uit een BAG-identificatie geen gemeente; en 82 van de 2.503 woonplaatscodes '
      + 'zijn op vier tekens óók een geldige gemeentecode, waardoor een kale cijfercode nu op vier '
      + 'soorten past en vormbewust wordt geweigerd. VOORAF BEREKENDE PROFIELEN: 358 stuks over '
      + 'DRIE soorten in plaats van 342 over één — 342 gemeenten, 12 provincies, 4 netgebieden, '
      + 'gebouwd met NUL externe verzoeken door over de gemeenteprofielen te sommeren. De controle: '
      + 'de som over de 12 provincieprofielen is exact gelijk aan de som over de 342 gemeenten '
      + '(11.464.503 panden, 23.965.175 kWp, 3.322.718 installaties). Coteq en Rendo krijgen GEEN '
      + 'netgebiedprofiel omdat geen van hun gemeenten heel in hun gebied ligt (aandelen 1,9 % tot '
      + '71,1 %) — `mogenSamen()` weigert die som. De zeven soorten zonder profiel dragen elk een '
      + 'gemeten reden in `NIET_SAMENSTELBAAR`, en zij zijn verschillend: KLEINER_DAN_HET_LID '
      + '(woonplaats, postcodegebied, wijk, buurt), GEEN_GEBIED (vastgoedobject: voor één object is '
      + 'elke noemer 1), BRON_ONBEREIKBAAR (congestiegebied: alle vier kanalen HTTP 401) en '
      + 'ANDERE_BRON (bedrijventerrein: uit het IBIS-register en niet uit een som). '
      + '`cli.mjs --dekking14` meet dit. 138/138 en 269/269 toetsen groen. '
      + 'OP 6 DECEMBER 2026 IS ER EEN VIERDE SOORT BIJ GEKOMEN (G-28c7f5da): `wijk`. De '
      + 'profielmap draagt nu 516 profielen — gemeente 342, wijk 158, provincie 12, netgebied 4 — '
      + 'en `--dekking14` komt uit op 4 van de 10. `wijk` blijft terecht in NIET_SAMENSTELBAAR (een '
      + 'wijk is kleiner dan een gemeente) en heeft een eigen MEETroute '
      + '`cli.mjs --wijken <gemeentecodes>`, die een BATCH per gemeente bouwt omdat een '
      + 'landelijke run ruim twee uur aan tellingen is: gemeten 1.507 panden in 2,2 s voor '
      + 'WK020201, over 3.423 wijken. TWEE GEMETEN VALLEN STAAN ERBIJ: jaarcode 2026 geeft op de '
      + 'wijkcollectie NUL features, dus wordt de jaargang gemeten en niet uit de klok genomen; en '
      + 'de 110 Amsterdamse wijkcodes van jaargang 2025 dragen LETTERS (WK0363AA…) terwijl '
      + 'STELSELS.CBS_STATCODE een wijkcode als "WK + zes cijfers" beschrijft — die worden '
      + 'overgeslagen met hun reden, en dat is een OPENSTAANDE bevinding in het stelsel en geen '
      + 'bronprobleem',
  },
  {
    id: 'DATA-03', herkomst: 'FC §15', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Bedrijventerreinendatabase met veertien kenmerken, zonder op IBIS te wachten',
    acceptatie: 'IBIS-importcontract blijft voorbereid; de functionaliteit blokkeert niet op één ontbrekende dataset',
    implementatie: ['scripts/rapport/bedrijventerreinen/index.mjs', 'scripts/rapport/bedrijventerreinen/velden.mjs', 'scripts/rapport/bedrijventerreinen/bron.mjs', 'scripts/rapport/bedrijventerreinen/haal.mjs'],
    test: ['scripts/rapport/bedrijventerreinen/test/index.test.mjs', 'scripts/rapport/bedrijventerreinen/test/gebiedsprofiel.test.mjs'],
    review: null,
    afhankelijk: ['DATA-02'], status: STATUS.GEDEELTELIJK,
    bewijs: 'alle 14 velden van FC paragraaf 15 bestaan; 10 zijn te vullen en 4 wachten op de terreingrens. Register: 3.646 terreinen in 338 gemeenten, 3.646 unieke RIN, uit 37 van de 56 gemeten WFS-attributen. Woonplaats ging van ONTBREEKT naar FEIT: KERN_NAAM bij 3.641 van 3.646. Vijf kansregels op gemeten IBIS-feiten. 74/74 toetsen groen. '
      + 'OP 6 DECEMBER 2026 KENNEN DE TWEE KANSENREGISTERS ELKAAR (G-87978fa9). De vijf '
      + 'gebiedskansregels hingen aan oplossingssleutels die nergens werden nagekeken, en de '
      + "objectregel 'collectief' noemde parkmanagement als benodigd gegeven terwijl "
      + 'SIGNAAL_VOOR_GEGEVEN op een LEGE lijst stond — "dit gegeven hebben wij nooit" — terwijl '
      + 'IBIS-attribuut PARK_MGT gemeten op schijf staat: 840 terreinen JA, 2.304 NEE, 502 zonder '
      + 'waarde, dus drie standen en niet twee. `keurKansbrug()` dwingt nu af dat elke '
      + 'oplossingssleutel van een gebiedskansregel in het objectkansenregister bestaat, en '
      + '`terreinkansenVoorGemeente()` levert de kansen van een gemeente aan de engine, die ze als '
      + 'feit `bedrijventerreinkansen` in het feitenobject zet. Gemeten voor Arnhem: de '
      + "gegevensvolledigheid van 'collectief' gaat van 0 van 2 naar 1 van 2 en de kansenmatrix "
      + 'krijgt vier terreinsignalen in plaats van nul. DE GRENS IS MEEGEBOUWD: bij een '
      + 'OBJECTrapportage komt het signaal er NIET, want zonder terreingrens is niet te zeggen op '
      + 'welk terrein een adres ligt. 9/9 nieuwe toetsen groen, 6/9 met de reparatie uit',
  },
  {
    id: 'DATA-04', herkomst: 'FC §16', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Gebiedsenergieprofielen commercieel bruikbaar: veertien velden met onderscheid feit/afgeleid/indicatief/ontbrekend',
    acceptatie: 'geen fictieve gebiedsverbruiken; per veld de herkomstklasse',
    implementatie: [
      'scripts/rapport/gebiedsprofielen/velden.mjs', 'scripts/rapport/gebiedsprofielen/profiel.mjs',
      'scripts/rapport/gebiedsprofielen/kenmerkregisters.mjs',
    ],
    test: [
      'scripts/rapport/gebiedsprofielen/test/velden.test.mjs', 'scripts/rapport/gebiedsprofielen/test/profiel.test.mjs',
      'scripts/rapport/gebiedsprofielen/test/congestie-koppeling.test.mjs',
    ],
    review: null,
    afhankelijk: ['DATA-01'], status: STATUS.GEDEELTELIJK,
    bewijs: 'negen velden met dekking en herkomst per veld; vier gevuld in de landelijke bouw. '
      + 'DE CONGESTIEKOPPELING IS OP 5 DECEMBER 2026 GEBOUWD EN GEMETEN, en het openstaande punt '
      + '"congestie staat in de profielen nog niet" zat op twee plekken die het bewijsveld niet '
      + 'noemde. (1) `voorRapportage()` — de projectie die de KLANTRAPPORTAGE voedt, en de enige '
      + 'plek waar de congestiestand mag staan omdat RECHTEN.capaciteitskaart `klantrapport: true` '
      + 'en `publiek: false` draagt — las `profiel.kenmerken` helemaal niet. `voorSeo()` en '
      + '`voorAuthority()` deden dat wél; een verrijkt profiel verloor dus al zijn acht '
      + '§16-kenmerken precies daar. (2) Er was geen productieingang die een profiel MET zijn '
      + 'kenmerken las: `lees()` had buiten de toetsen twee aanroepers en beide kregen het bestand '
      + 'zonder kenmerken. `leesVerrijkt()` doet nu beide stappen. DE KOPPELING IS AAN BEIDE KANTEN '
      + 'GEMETEN, met een voorraad uit de meegecommitte brondatarijen: `--congestie` geeft zonder '
      + 'voorraad 0 met stand / 3 niet gemeten / 0 geen gebied en met voorraad 2 / 0 / 1; de '
      + '§16-poort gaat van §16-10 NIET GELEZEN (342) naar 17/342 en van 6 naar 8 gevulde groepen '
      + 'van 14. Een derde defect kwam daarbij boven: `vervallenKenmerken()` liet de vlag '
      + '`register_niet_gelezen` vallen, waardoor "de voorraad is niet gelezen" en "deze gemeente '
      + 'staat niet in de voorraad" als één uitkomst lazen. WAT NOG EXTERN IS: het energielabel '
      + 'wacht op een EP-Online-sleutel (RECHTEN.ep_online `klantrapport: false`, geen sleutel in '
      + 'de omgeving), en de LANDELIJKE congestievoorraad is niet op te halen — gemeten 5 december '
      + '2026 gaven alle vier kanalen van data.partnersinenergie.nl HTTP 401. De 17 van 342 is dus '
      + 'de dekking van de 106 meegecommitte rijen en geen landelijke dekking. WAT NIET EXTERN IS '
      + 'en openstaat: de §16-groepen 2, 4, 5 en 6 (BUDGETKEUZE en ONTBREKENDE_LEZER) en groep 12 '
      + '(ONTBREKENDE_BRON), elk met hun reden in BEKENDE_GATEN. EN ÉÉN REGEL IN EEN GEDEELD '
      + 'BESTAND: scripts/rapport/engine.mjs regel 598-601 leest het profiel nog met `leesProfiel()` '
      + 'in plaats van `await leesVerrijkt()`; de omliggende functie is al async. 282/282 toetsen '
      + 'groen. '
      + 'OP 6 DECEMBER 2026 VOEDT HET PROFIEL OOK COMMERCIAL INTELLIGENCE (G-8abea20e), en dat was '
      + 'de helft die naast de SEO-kant openstond. `profielsignalen()` en `profielvoorkeur()` in '
      + 'scripts/rapport/kwalificatie.mjs leiden DRIETALLIGE signalen af — het aandeel panden van '
      + 'vóór de eerste isolatie-eisen, de zoninstallatiedichtheid per pand en de congestiestand '
      + 'van §16-10 — en `vragenVoor()` neemt die mee in de VOLGORDE van de kwalificatievragen. De '
      + 'productieroute is `cli.mjs --kwalificatie`, naast de bestaande `--seo-uitvoer`. '
      + 'DEZE LAAG KAN UITSLUITEND SORTEREN: geen selectie verandert, geen uitspraak over een pand, '
      + 'en zonder profiel is de uitkomst ONVERANDERD — daar staat een eigen toets op over vijf '
      + 'vastgoedtypen en drie intenties. Gemeten op GM0202: 60.189 van 93.196 panden van vóór '
      + '1992 (65 %), en de vraagvolgorde verschuift. EEN EIGEN DEFECT IS DOOR DE EIGEN METING '
      + 'GEVANGEN: een profiel dat nooit met `leesVerrijkt()` is opgehaald draagt `kenmerken: []` '
      + 'MET `kenmerken_gelezen: false`; op die lege LIJST sorteren maakte daarvan een gemeten '
      + '"geen congestie". 20/20 toetsen groen, 18/20 met de reparatie uit',
  },
  {
    id: 'CAP-01', herkomst: 'FC §17', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Capacity Intelligence met afzonderlijke gebruiksrechten per toepassingsvorm, geïntegreerd in tien lagen',
    acceptatie: 'geen individuele aansluitcapaciteit uit gebiedscongestie; regionale en landelijke netvlakken nooit samengevoegd',
    implementatie: [
      'scripts/rapport/capaciteit/bron.mjs',
      'scripts/rapport/capaciteit/index.mjs',
      'scripts/rapport/capaciteit/acceptatie.mjs',
    ],
    test: [
      'scripts/rapport/capaciteit/test/naden.test.mjs',
      'scripts/rapport/capaciteit/test/spreiding.test.mjs',
      'scripts/rapport/capaciteit/test/cap01-acceptatie.test.mjs',
    ],
    review: 'uitvoer/reviews-ronde3/00-eindreview.md',
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    /* VAN GEDEELTELIJK VERHOOGD OP 5 DECEMBER 2026, en niet door een
       herformulering. Het bewijsveld noemde als openstaande grond de
       veld-voor-veld scheiding in de gebiedsprofielen; die bleek te bestaan
       (`voorSeo()`) en is op 5 december bij een GEVULDE capaciteitskant gemeten.
       Daarmee bleef over wat het acceptatiecriterium LETTERLIJK vraagt, en dat
       stond nergens als meting: de twee verboden over ELKE uitgang van de laag.
       Die meting is gebouwd, zij vond een defect, en het defect is gerepareerd.
       De scheiding per gebruiksvorm is ONGEWIJZIGD gebleven — elf vormen, met
       SEO_PAGINA nog steeds GEWEIGERD. */
    bewijs: 'VERHOOGD OP 5 DECEMBER 2026, met het acceptatiecriterium zelf als meting. '
      + 'scripts/rapport/capaciteit/acceptatie.mjs splitst de twee verboden van dit criterium in '
      + 'vijf invarianten en meet die over ELKE uitgang van de laag op de productieroute: A1 geen '
      + 'verboden sleutel (41 gemeten), A2 elke waarde met een eenheid op een GEBIEDSniveau (12), '
      + 'B1 een genoemd gebied hoort bij een netvlak dat de uitkomst draagt (12), B2 de uitkomst is '
      + 'onafhankelijk van de volgorde van de netvlakken (12), B3 de netvlakken blijven afzonderlijk '
      + 'opvraagbaar (25). EINDOORDEEL PASS, 0 gefaald, 0 invarianten die nergens zijn gemeten. '
      + 'DE POORT VOND EEN DEFECT EN DAT IS GEREPAREERD: machineleesbareStand() greep gebiedsnaam en '
      + 'meetdatum POSITIONEEL uit netvlakken[0]. Gemeten op 6441CV Brunssum — het geval dat de FAQ '
      + 'van de bron zelf noemt — stond naast beperkt_afname: true de naam TRBK Treebeek en de datum '
      + '2026-08-01 van het REGIONALE net, dat daar TRANSPARANT is, terwijl het knelpunt bij TenneT '
      + 'zit (Station Treebeek 150 kV, 2026-10-19). Drie rapportmodules drukken die zin af '
      + '(module-samenvatting blad 1, module-infrastructuur, netbeheerder-intelligence) en '
      + 'congestiespreiding telde panden onder die naam: het landelijke en het regionale netvlak '
      + 'werden daar samengevoegd. De attributie volgt nu de DRAGENDE netvlakken, is eenduidig of '
      + 'afwezig-met-reden, en draagt de oudste meetdatum van haar dragers. ZONDER DIE REPARATIE IS '
      + 'DE POORT ROOD: B2 12 van 12 gefaald, B1 2 van 12, exitcode 1; cap01-acceptatie.test.mjs '
      + 'gaat van 18/18 naar 14/18. De grens van helft A staat nu als één functie (grensOfFout) op '
      + 'BEIDE ingangen in plaats van alleen op de postcoderoute. '
      + 'WAT ONGEWIJZIGD BLIJFT, en dat is een vastgelegde eis: de AFZONDERLIJKE GEBRUIKSRECHTEN per '
      + 'toepassing. Elf gebruiksvormen met eigen uitkomst in PER_GEBRUIKSVORM; SEO_PAGINA staat nog '
      + 'steeds op GEWEIGERD en alleen een bevoegd besluit kan dat veranderen; '
      + 'RECHTEN.capaciteitskaart.publiek blijft false en capaciteitskaart() blijft GEWEIGERD geven. '
      + 'Acht aanroepers buiten de eigen map: modules.mjs, module-samenvatting.mjs, engine.mjs, '
      + 'bedrijventerreinen/index.mjs, sync/codelezer.mjs, en via de keten Opportunity, lead en '
      + 'dashboard. De veld-voor-veld scheiding in de gebiedsprofielen bestaat en is gemeten: '
      + 'cap01-publieke-scheiding.test.mjs 5/5 — zonder voorraad geweerd 0, met een gevulde '
      + 'capaciteitskant geweerd 2 (netcongestie, netuitbreidingen) en nul bronwaarden in de bytes '
      + 'van de openbare uitvoer. '
      + 'DE GRENS VAN DEZE METING: de poort draaide op de GEMARKEERDE acceptatievoorraad — 106 rijen '
      + 'die letterlijk uit de brondata-export van 30 november 2026 komen, over 18 gemeenten en niet '
      + '342 — omdat .sync/ in .gitignore staat en in deze werkboom afwezig is. De poort leest de '
      + 'echte voorraad zodra die er is en noemt zelf welke van de twee zij gebruikte. De landelijke '
      + 'dekking is geen onderdeel van dit acceptatiecriterium maar van DATA-04, waar zij extern '
      + 'geblokkeerd staat (HTTP 401 op alle vier kanalen van data.partnersinenergie.nl). '
      + 'Suite 6797 toetsen, 0 rood (basislijn 6779/0); de drie kritieke mutaties op deze laag '
      + '(M63-01, M63-02, M63-09) zijn alle drie dood',
  },
  {
    id: 'NET-01', herkomst: 'FC §18', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Netbeheerder Intelligence met tien transportvormen beschikbaar in rapportages, opvolging en SEO',
    acceptatie: 'per mogelijkheid status, voorwaarden, doelgroep, geografische beschikbaarheid en officiële bron',
    implementatie: ['data/netbeheerders/transportvormen.json', 'scripts/rapport/netbeheerder-intelligence.mjs'],
    test: [
      'scripts/rapport/test/netbeheerder-intelligence.test.mjs',
      'scripts/rapport/test/net01-drie-afnemers.test.mjs',
    ],
    review: null,
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'Gemeten 4 december 2026. De vijf acceptatievelden staan op 39 van 39 transportvormen: '
      + 'status, voorwaarden, doelgroep, geografische beschikbaarheid en bron. De drie afnemers die '
      + 'dit requirement noemt lezen de laag werkelijk — rapportage via module-infrastructuur.mjs, '
      + 'opvolging via api/rapport/opvolging.js, SEO via scripts/seo/pseo/entiteiten.mjs — en dat is '
      + 'gemeten op de CODE na zonderCommentaar(), niet op het woord. Arnhem (0202) krijgt 17 vormen: '
      + '2 lokaal, 10 mogelijk, 1 uitgesloten, 4 landelijk; een onbekende gemeentecode krijgt er nul. '
      + 'VAN GEDEELTELIJK VERHOOGD: het bewijsveld zei "Opvolging en SEO nog niet" en dat was op 4 '
      + 'december niet meer waar. De meting staat nu als toets in net01-drie-afnemers.test.mjs, want '
      + 'een zin in dit veld is een bewering en geen status — §5 verbiedt een gunstiger status zonder '
      + 'aantoonbaar bewijs. Die toets draagt ook de spiegel: pseo/pagina.mjs noemt het woord alleen '
      + 'in een toetsfixture en geldt daarom NIET als afnemer.',
  },
  {
    id: 'INIT-01', herkomst: 'FC §19', prioriteit: PRIORITEIT.P2,
    beschrijving: 'Local Initiative Intelligence operationeel, gekoppeld aan geografische entiteiten en energieoplossingen',
    acceptatie: 'zes statuswaarden van aangekondigd tot beëindigd; geen fictieve betrokkenheid van Vibe',
    implementatie: [
      'scripts/rapport/initiatieven.mjs',
      'scripts/rapport/initiatieven-entiteiten.mjs',
      'scripts/rapport/adapters/koop-sru.mjs',
    ],
    test: [
      'scripts/rapport/test/initiatieven.test.mjs',
      'scripts/rapport/test/initiatieven-entiteitkoppeling.test.mjs',
    ],
    review: null,
    afhankelijk: ['DATA-02'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'INITIATIEFSTATUS kent 8 waarden (de 6 gevraagde plus AFGEROND en ONBEKEND) en '
      + 'OPLOSSINGEN_PER_SOORT koppelt 11 oplossingen aan initiatiefsoorten; initiatieven.test.mjs '
      + 'meet de poorten. DE KOPPELING AAN DE ENTITEITENLAAG IS OP 5 DECEMBER 2026 GEMAAKT en het '
      + 'bewijsveld zei tot die dag terecht dat zij via een gemeentenaam liep. '
      + 'scripts/rapport/initiatieven-entiteiten.mjs sluit `gebieden/entiteiten.mjs` en '
      + '`gebieden/resolutie.mjs` aan: alle 10 initiatieven in het register krijgen nu een '
      + 'EENDUIDIGE gebiedsentiteit met een stabiele identificatie — 8x GM, 2x PV — in plaats van '
      + 'een naam, en `initiatievenVoor()` vergelijkt op die codes. GEMETEN GROND VOOR DE '
      + 'ZWAKKE SLEUTEL: over de 342 rijen van data/geo/gemeenten.json is er precies 1 botsing op '
      + 'de kernnaam (Bergen → GM0373 PV27 en GM0893 PV31); de oude naam-Map gaf daar null. Met '
      + 'het GEMETEN tweede recordveld `overheidwetgeving:provincienaam` wordt dat EENDUIDIG '
      + 'GM0893, zonder dat veld blijft het MEERDUIDIG en wordt er NIET gekozen — de redactieregel '
      + 'noemt dan beide kandidaten. ÉÉN ECHT DEFECT GEVONDEN EN GEREPAREERD: '
      + "initiatievenVoor({ gemeentecode: '0599', provincie: 'Noord-Holland' }) gaf prb-2025-11430 "
      + 'als TREFFER voor Rotterdam, want de meegegeven provincienaam ging vóór de provincie van de '
      + 'gemeentecode zelf. Nu is de gemeentecode de sterke sleutel en wordt de tegenstrijdigheid '
      + 'gemeld. REGRESSIEBEWIJS: met de oude vergelijking teruggezet 39/42 groen (3 rood), met de '
      + 'reparatie 42/42 groen. De koppeling bereikt het document: het blad draagt een eigen '
      + 'kenmerkblok met de identificatie per initiatief, en 1.804 van 1.804 toetsen in '
      + 'scripts/rapport/test blijven groen. '
      + 'DE GEVULDE TOESTAND IS OP 5 DECEMBER 2026 VOOR HET EERST GEMETEN, en dat was de rest die '
      + 'G-c37d9474 benoemde: de commerciële acceptatie was tot die dag uitsluitend op een LEEG vak '
      + 'gedaan. Zes van de 342 gemeenten dragen een gepubliceerd initiatief, en '
      + '`initiatievenVoor({ gemeentecode })` geeft daar status GEMETEN met treffers: Twenterand '
      + '(1700) 2 publicaties, Veendam (0047) 2, Medemblik (0420) 2, Groningen (0014) 1, '
      + 'Tytsjerksteradiel (0737) 1 en Gouda (0513) 1. Een gemeente zonder initiatief geeft ONBEKEND. '
      + 'DAARMEE IS DE LEGE METING OOK VERKLAARD: de acceptatiedemonstratie liep op Utrechtseweg '
      + '310-B01, en dat adres ligt in ARNHEM (0202) en niet in Utrecht; Arnhem draagt geen '
      + 'initiatief, dus was de lege module de juiste uitkomst voor dat adres en geen storing. '
      + 'WAT NOG OPENSTAAT IS GEEN CODE: een rapportagerun op een adres in een van die zes gemeenten '
      + 'en daarna een MENSELIJKE commerciële beoordeling van dat document. `review` blijft daarom '
      + 'null — dat veld hoort een lezer te dragen en geen toets. De tabel en de twee resterende '
      + 'stappen staan in docs/strategisch-dossier/commerciele-acceptatie.md onder beperking 5.',
  },
  {
    id: 'SUB-01', herkomst: 'FC §20', prioriteit: PRIORITEIT.P2,
    beschrijving: 'Subsidie- en wetgevingsintelligence met actualiteitscontrole',
    acceptatie: 'geen verouderde bedragen of deadlines als actueel; geen gegarandeerde subsidie of compliance geclaimd',
    implementatie: [
      'data/subsidies/regelingen.json',
      'scripts/rapport/subsidieregelingen.mjs',
      'scripts/rapport/module-subsidies.mjs',
      'scripts/rapport/module-wetgeving.mjs',
    ],
    test: [
      'scripts/rapport/test/wetgeving.test.mjs',
      'scripts/rapport/test/subsidieregelingen.test.mjs',
      'scripts/rapport/test/module-subsidies.test.mjs',
    ],
    review: null,
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'data/wetgeving/verplichtingen.json draagt 13 verplichtingen. DE ZES ONTBREKENDE '
      + 'REGISTERS ZIJN OP 5 DECEMBER 2026 GEBOUWD: data/subsidies/regelingen.json draagt 7 '
      + 'regelingen — Flex-e, EIA, SDE++, DUMAVA, SVVE, lokaal en SPRILA — en elk draagt een bron '
      + 'met URL en peildatum. Zes zijn die dag van rvo.nl gelezen; de lokale laag VERWIJST naar '
      + 'data/initiatieven/initiatieven.json (KOOP SRU, HTTP 200, 30 november 2026) in plaats van '
      + 'een tweede afschrift te maken, en SPRILA draagt hier geen bedragen maar '
      + '`bedragen_elders: data/prijzen/prijsstaffels.json`. Gemeten stand op peildatum 2026-12-05: '
      + '2 ACTUEEL_OPEN, 3 ACTUEEL_GESLOTEN, 2 NIET_TE_BEOORDELEN, 0 VERLOPEN, 0 blokkerend. '
      + 'DE ACTUALITEITSCONTROLE IS PER REGELING EN TEGEN EEN PEILDATUM: een loket dat OPEN heet '
      + 'terwijl zijn gemeten sluitingsdatum voorbij is, wordt VERLOPEN, zijn bedragen worden van '
      + 'het blad weggelaten en het aantal weggelaten bedragen staat erbij; een `erkend_verlopen` '
      + 'met `herstel_voor` neemt de blokkade weg maar niet de onjuistheid, en vervalt na die '
      + 'datum — dezelfde vorm als data/seo/vervaldata.json. Nagemeten over de tijd: SPRILA is '
      + 'ACTUEEL_OPEN op 2026-12-18 en VERLOPEN op 2026-12-19. GEEN GEGARANDEERDE SUBSIDIE: '
      + 'scanSubsidiegaranties() draagt 6 patronen (S1..S6) met per patroon een proefzin die hem '
      + 'aantoonbaar laat vuren; gemeten dat de bestaande nalevingspoort W1..W6 van wetgeving.mjs '
      + 'die zinnen NIET vangt, dus is dit geen dubbelwerk. De poort staat op het register én op '
      + 'de uitvoer van het blad. De doelgroep is DRIETALLIG: true/false/null waar null NIET '
      + 'VASTGESTELD betekent — gemeten staan er 3 beslissingen in het register (SPRILA sluit '
      + 'gemeente uit, DUMAVA noemt gemeente, SVVE noemt vve_bestuurder) en voor elke andere rol '
      + 'is het antwoord null met de reden. ÉÉN GEMETEN VERLIES VERMEDEN: de rolpoort gaf een '
      + 'gemeente eerst een LEEG blad omdat SPRILA overheidsinstellingen uitsluit; sinds het blad '
      + 'zeven regelingen draagt, verbergt dat juist DUMAVA, waarvan de gemeten doelgroep '
      + 'letterlijk gebouwen van decentrale overheden noemt. De poort is nu per regeling en vijf '
      + 'toetsen zijn omgedraaid met hun bewaakte eigenschap erbij. REGRESSIEBEWIJS: met de '
      + 'verloopgrendel in beoordeelRegeling() uitgezet 53/61 groen (8 rood), met de grendel 61/61 '
      + 'groen. Toetsen: subsidieregelingen.test.mjs 61/61 en module-subsidies.test.mjs 34/34.',
  },

  /* ================================================= D · SEO / GEO ======= */
  {
    id: 'SEO-01', herkomst: 'FC §21', prioriteit: PRIORITEIT.P0,
    beschrijving: 'De 448 bestaande pagina\'s verantwoord, de 395 aangesloten pagina\'s behouden, nulmeting onaangetast',
    acceptatie: 'geen terugval van 395 naar twee; elke websiteherbouw behoudt de conversie-integratie',
    implementatie: ['scripts/seo/classificeer.mjs', 'scripts/seo/cta-nulmeting.mjs', 'scripts/seo/bouw.mjs'],
    test: ['scripts/seo/test/classificatie.test.mjs', 'scripts/seo/test/cta-nulmeting.test.mjs', 'scripts/seo/test/integratie-duurzaamheid.test.mjs'],
    review: 'uitvoer/reviews-ronde3/00-eindreview.md', review_aanduiding: 'review 3',
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: '448 pagina\'s geclassificeerd, 395 MET_RAPPORTAGETYPE; CONTROLE = GELIJK; de integratie is een ketenstap met een eigen duurzaamheidstoets',
  },
  {
    id: 'SEO-02', herkomst: 'FC §22', prioriteit: PRIORITEIT.P2,
    beschrijving: 'Bestaande SEO-pagina\'s inhoudelijk optimaliseren op commerciële zoekintentie',
    acceptatie: 'geen herschrijving uitsluitend om woorden toe te voegen',
    implementatie: ['scripts/seo/lib/commerciele-intentie.mjs', 'scripts/seo/commercieel.mjs', 'scripts/seo/audit.mjs', 'data/seo/commerciele-intentie.json'],
    test: ['scripts/seo/test/commerciele-intentie.test.mjs'],
    review: null,
    afhankelijk: ['SEO-01'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'de elf punten van FC paragraaf 22 zijn letterlijk uit de opdracht gelezen en elk gebonden aan een vorm die de repo al voorschrijft, met het pad erbij. Poort 19 is nieuw, verplicht en blokkeert: bij invoering 11 blokkerende bevindingen over 11 paginas (10x R1, 1x R2), na de correcties 0 blokkerend bij 756 getoetste belofteknoppen tegen 15 geregistreerde productnamen. data/seo/commerciele-intentie.json (1.202.759 bytes) meet 423 van 448 paginas als commercieel: nationaal gemiddeld 6,78 van 11, regionaal 10,02 van 11. Negen VERZONNEN productnamen zijn uit de site verdwenen, gecontroleerd op 0 treffers in alle 448 HTML-bestanden. 40 toetsen groen. Wat NIET is gedaan: 28 nationale paginas met 3 tot 5 van 11 vragen nieuwe inhoud en dat is een inhoudsproject; 350 regiopaginas zijn niet aangeraakt omdat de geografische as in dit project gemeten is weerlegd',
  },
  {
    id: 'SEO-03', herkomst: 'FC §23', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Datagedreven geografische SEO met unieke lokale gegevens per pagina',
    acceptatie: 'zelfstandige informatiewaarde per pagina; contextspecifiek conversieproduct; geen plaatsnaamvervanging',
    implementatie: [
      'scripts/seo/pseo/pagina.mjs', 'scripts/seo/pseo/entiteiten.mjs',
      'scripts/seo/lib/gebiedsprofiel.mjs', 'scripts/seo/genereer.mjs',
    ],
    test: [
      'scripts/seo/pseo/test/pagina.test.mjs',
      'scripts/seo/test/gebiedsprofiel-op-de-pagina.test.mjs',
    ],
    review: null,
    afhankelijk: ['DATA-04'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'Gemeten 5 december 2026. DE GENERATOR LEEST DE GEBIEDSPROFIELEN NU WERKELIJK. Vóór '
      + 'deze ronde, gemeten met `zonderCommentaar()` en `zonderTekenreeksen()` over de CODE van '
      + 'genereer.mjs, bouw-routes.mjs, lib/regio-inhoud.mjs en genereer-nationaal.mjs: '
      + '\'gebiedsprofielen\' kwam in geen van de vier voor, en 0 van de 448 HTML-bestanden droeg '
      + 'een pandtelling, een bouwjaarverdeling of een opgesteld zonvermogen uit een profiel. NA DE '
      + 'AANSLUITING: 349 pagina\'s met een pandvoorraadsectie (337 gemeenten en 12 provincies) en '
      + '337 met de volledige bouwjaarverdeling over zes klassen. Arnhem draagt 93.277 panden, '
      + '20.152 van vóór 1945 tot 13.098 van 2015 en later, en 109.510 kWp over 21.847 '
      + 'installaties, elk met bron en ISO-peildatum. DE OVERLAP TUSSEN PAGINA\'S IS GEDAALD en '
      + 'niet gestegen — dat was het risico: poort 11 van scripts/seo/audit.mjs ging van hoogste '
      + 'jaccard 0,5714 (marge 0,0286, gemeten op een schone uitpakking van 82560059) naar 0,5673 '
      + '(marge 0,0327) bij een drempel van 0,60. DRIE DEFECTEN IN DE SEO-PROJECTIE ZIJN DAARBIJ '
      + 'BLOOTGELEGD EN GEREPAREERD: `voorSeo()` liet de POSTEN van een verdeling vallen (zonder '
      + 'die zes klassen kon een pagina niets anders dan "93.196 panden met een bouwjaar", een zin '
      + 'die op 342 pagina\'s gelijk is); zij liet de METHODE vallen, waardoor elke pagina de '
      + 'variant "er zit nog veldvermogen in" opschreef — ook de 102 van de 342 profielen waar het '
      + 'veldvermogen wél is afgetrokken; en de bronregel van een `specs()`-blok nestte een alinea '
      + 'in een alinea op 337 pagina\'s. WAT ER NIET OP KOMT: geen enkele van de 349 regiopagina\'s '
      + 'draagt een veldnaam of legendawaarde van de capaciteitskaart, en geen energielabel — die '
      + 'weigering komt uit RECHTEN en niet uit een vlag. DE VOLLEDIGE KETEN IS GEDRAAID '
      + '(`node scripts/seo/bouw.mjs --offline`): KETEN VOLLEDIG GEDRAAID, EINDOORDEEL POORT = '
      + 'PASS over 20 van 20 poorten, poort 19 met 756 belofteknoppen en 0 blokkerend. '
      + '`scripts/seo/gemeentepoort.mjs`: 337 PUBLICATIEKLAAR, 13 van 13 aspecten 337 goed en 0 '
      + 'fout. 350/350 toetsen groen in scripts/seo/test/. '
      + 'OP 6 DECEMBER 2026 RUST OOK DE KOP OP EEN LOKAAL FEIT (G-482f7456), en dat was het laatste '
      + 'niveau waarop de plaatsnaam het enige unieke was. GEMETEN VOOR EN NA met de '
      + 'skeletnormalisatie van poort 18 over de 436 INDEX-routes: de grootste titelgroep ging van '
      + '339 naar 54 en de grootste H1-groep van 343 naar 12. Het register staat in '
      + 'scripts/seo/lib/gemeentekop.mjs en noemt per vorm het feit waarop zij rust: de '
      + 'bedrijfstak met het hoogste locatiequotient boven LQ_STERK = 1,25 (282 van 342 gemeenten, '
      + 'zeven takken), de netbeheerder bij zekerheid EENDUIDIG (311 van 342) en het '
      + 'bedrijventerrein met het grootste netto oppervlak — dat laatste is per gemeente vrijwel '
      + 'uniek en draagt de H1. POORT 18 HEEFT ZIJN EIGEN RATELREGEL AANGETOOND: hij BLOKKEERDE op '
      + 'de verbetering met "zet 54 in data/seo/sjabloonuniciteit.json", en die stand is daar '
      + 'verwerkt met de oude waarden ernaast. Het merkachtervoegsel is voorwaardelijk geworden '
      + 'zodat het FEIT nooit wijkt voor de weergavegrens; gemeten komt 1 van de 342 titels nog '
      + 'boven 60 tekens, en dat is "Nuenen, Gerwen en Nederwetten". Na de volledige ketenrun: '
      + 'EINDOORDEEL POORT = PASS en 453/453 toetsen groen in scripts/seo/test/',
  },
  {
    id: 'SEO-04', herkomst: 'FC §24', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Programmatic SEO-publicatiebatches, 30-50 inhoudelijk sterke kandidaten waar de gegevens dat toelaten',
    acceptatie: 'alle bestaande publicatiepoorten doorlopen; lokaal publicatiegereed; niet zelfstandig publiceren',
    implementatie: [
      'scripts/seo/pseo/pilot.mjs', 'scripts/seo/pseo/besluit.mjs',
      'scripts/seo/pseo/batches.mjs', 'scripts/seo/pseo/entiteiten.mjs',
      'scripts/seo/pseo/publicatiegereed.mjs',
      'data/netbeheerders/transportvormen.json', 'data/subsidies/regelingen.json',
      'data/inhoud/kennis/warmtepomp-en-piekvermogen.json',
      'data/inhoud/kennis/klimaatinstallatie-en-koellast.json',
    ],
    test: [
      'scripts/seo/pseo/test/besluit.test.mjs', 'scripts/seo/pseo/test/pilot.test.mjs',
      'scripts/seo/pseo/test/herbeoordeling-profielen.test.mjs',
      'scripts/seo/pseo/test/batches-en-plafond.test.mjs',
      'scripts/seo/pseo/test/subsidiefamilie.test.mjs',
      'scripts/seo/pseo/test/interne-links-relatie.test.mjs',
      'scripts/seo/pseo/test/maatregelveld-herkomst.test.mjs',
    ],
    review: null,
    afhankelijk: ['SEO-03'], status: STATUS.GEDEELTELIJK,
    bewijs: 'Gemeten 5 december 2026, tweede ronde van die dag. DE EERSTE RONDE herbeoordeelde de '
      + 'batch op de nieuwe gebiedsprofielen: 1.465 kandidaten, 8 door alle acht poorten, 0 '
      + 'gepubliceerd, en het enige resultaat was dat twaalf provincies van eerste weigering '
      + 'P2_EIGEN_INHOUD naar P3_KANNIBALISATIE verschoven met de reden "de url /regios/drenthe is '
      + 'al een bestaande pagina" — geen gat maar het antwoord, want die gegevens staan sinds '
      + 'dezelfde dag op de BESTAANDE provinciepagina (zie SEO-03). DE TWEEDE RONDE heeft de vraag '
      + 'gesteld die daarna overbleef: WELKE POORT WEERT DE MEESTE KANDIDATEN, EN TERECHT? '
      + 'P1_VRAAGBEWIJS weigert 1.407 van de 1.472 als eerste, en die weigering is juist: zij komt '
      + 'uit het entiteitregister en treft precies de soorten van de weerlegde geografische as '
      + '(349 pagina\'s, 29 klikken). Onder de 65 kandidaten die P1 wél halen weert P6_UNICITEIT het '
      + 'meest: 30 eerste weigeringen tegen 15 voor P3 en 9 voor P2, telkens omdat twee leden van '
      + 'dezelfde familie onderling 0,17 tot 0,30 jaccard halen bij een drempel van 0,16. OOK JUIST, '
      + 'EN HET LEGT HET PLAFOND BLOOT: dertig pagina\'s vragen dertig ONDERWERPEN en niet dertig '
      + 'leden van een familie. GEEN ENKELE DREMPEL IS VERLAAGD; `registerplafond()` rekent de '
      + 'bovengrens nu per registerrij uit: 53 rijen, 22 met advies BOUWEN of PROEF, waarvan 10 op '
      + 'PROEF en dus hoogstens één pagina. DRIE REPARATIES, ELK MET EEN MUTATIEPROEF. (1) De '
      + 'TWAALFDE FAMILIE `subsidieregeling` op data/subsidies/regelingen.json neemt drie '
      + 'BOUWEN-rijen van de lijst zonder familie (dertien → tien) en brengt de telling van 8 naar '
      + '11 door alle acht poorten; de vier andere regelingen worden door P1 geweigerd op drie '
      + 'verschillende gronden (UITSTELLEN, AFWIJZEN, tweemaal ONGEMETEN) en een VERLOPEN '
      + 'loketuitspraak levert geen pagina op. (2) CONTROLE 7 VAN §24 GING VAN 2 VAN 8 NAAR 7 VAN 11 '
      + 'ZONDER DAT DE EIS BEWOOG: `INTERNE_LINKS.ondergrens` staat nog op dezelfde 6. Wat eraan '
      + 'mankeerde was dat de GEMETEN relatie de linkbouwer niet bereikte — `verplichtingen()` zette '
      + '`product: []` terwijl het wetgevingsregister per verplichting `relevante_oplossingen` '
      + 'draagt in exact de PRODUCTSLEUTELS van de classificatie; `OPLOSSINGSROUTE_PER_PRODUCT` '
      + 'noemde `peakshaving` en `flexibiliteit` niet terwijl hun kennispagina als INDEX bestaat; en '
      + 'er was geen regel voor de route waaronder een pagina hangt. (3) DE BATCH BESTAAT NU ALS '
      + 'EENHEID: `batches.mjs` groepeert op registerrij — de eenheid waarop het register zijn '
      + 'advies al geeft — en geeft per batch PUBLICATIEGEREED of NIET_PUBLICATIEGEREED mét de '
      + 'controle die tegenhoudt. Uitkomst: 10 batches, 6 volledig publicatiegereed, 6 van de 11 '
      + 'pagina\'s daarin. '
      + 'DE DERDE RONDE VAN DIEZELFDE DAG HEEFT DE VIER OPENSTAANDE PAGINA\'S AANGEPAKT EN '
      + 'ACCEPTATIECRITERIUM 2 VAN 6 NAAR 8 VAN DE 10 BATCHES GEBRACHT, met de ondergrens '
      + 'ONAANGERAAKT op 6: de laagste gemeten waarde van de ijkpopulatie is nog steeds 6 op '
      + 'kennis/kw-versus-kwh, nu over 399 gegenereerde pagina\'s in plaats van 397. (4) DE TWEE '
      + 'ONTBREKENDE ONDERWERPPAGINA\'S BESTAAN. `warmtepomp` en `klimaat` zijn productsleutels van '
      + 'de classificatie met een eigen signaal, en de propositieregisters onder data/inhoud/ '
      + 'schreven er al over — er was dus inhoud te BOUWEN en niets te verzinnen. '
      + 'kennis/warmtepomp-en-piekvermogen en kennis/klimaatinstallatie-en-koellast zijn langs de '
      + 'weg van de bestaande kennisartikelen gebouwd: 2.017 en 1.945 woorden in <main> (ondergrens '
      + '900), 15 interne INDEX-links elk, en één cijferbewering mét bronregel — de gemeten '
      + 'Liander-pagina Gepland koelen. De duplicaatpoort bewoog niet: hoogste jaccard 0,5673 bij '
      + 'drempel 0,60, gelijk aan de stand ervoor. (5) HET MAATREGELVELD BESTAAT NU IN ALLE DRIE DE '
      + 'REGISTERS, in exact de twaalf PRODUCTSLEUTELS: 39 van 39 transportvormen (18 met een '
      + 'maatregel, 21 LEEG met een reden) en 7 van 7 regelingen (4 met, 3 leeg met een reden). Elke '
      + 'post draagt een grond die een zin uit de bewijsvelden van DIEZELFDE rij citeert, en '
      + 'scripts/seo/pseo/test/maatregelveld-herkomst.test.mjs toetst dat machinaal: het citaat moet '
      + 'letterlijk in die rij staan én het productsignaal van de classificatie moet erop vuren. '
      + 'Twee echte fouten zijn daarmee gevonden vóór de commit (een citaat met \'wooncooperatie\' '
      + 'terwijl de bron \'wooncoöperatie\' zegt, en een citaat uit `doelgroep.grond` in plaats van '
      + 'uit `doelgroep.tekst`). WAT DAARMEE OPENSTAAT ZIJN TWEE BATCHES, elk met een andere gemeten '
      + 'reden. /subsidies/eia blijft op 4 interne links: de bron is op 5 december drie keer '
      + 'rechtmatig opgevraagd (de EIA-pagina, de Energielijst-pagina en de overzichtspagina van de '
      + 'lijst) en noemt geen enkel bedrijfsmiddel bij naam — alleen de hoofdcategorieën A tot en '
      + 'met G, met de inhoud in een brochure. /verplichtingen/informatieplicht-energiebesparing '
      + 'blijft op 4, en DAARMEE IS DE VORIGE GROND OP DIT PUNT WEERLEGD: die pagina wijst NIET naar '
      + '`warmtepomp` en `klimaat`. Haar rij draagt `relevante_oplossingen: ["ems"]` en niets '
      + 'anders, en dat is juist — de informatieplicht is een RAPPORTAGEplicht en daar helpt meten '
      + 'aan, geen installatie. De pagina die wél naar die twee wees is '
      + '/verplichtingen/energiebesparingsplicht-activiteit, en die haalde de ondergrens al (8 '
      + 'links). §22 verbiedt in beide gevallen een link bijzetten om aan een aantal te komen, dus '
      + 'staat daar NIET_PUBLICATIEGEREED met de reden erbij. DE 30-50 VAN §24 blijft onder de '
      + 'lezing "dertig KANDIDATEN beoordeeld" gehaald (1.472 ≥ 30) en onder "dertig PAGINA\'S door '
      + 'alle poorten" niet (11 < 30), met het registerplafond als gemeten grond. GEPUBLICEERD = 0 '
      + 'en beide grendels staan: de engine kan data/seo/publicatiebesluit.json noch de INDEX-regel '
      + 'in data/seo/routes.json schrijven. `node scripts/seo/bouw.mjs --offline`: KETEN VOLLEDIG '
      + 'GEDRAAID, EINDOORDEEL POORT = PASS over 20 poorten (433 INDEX, 450 bestanden). '
      + '`node scripts/seo/gemeentepoort.mjs`: 337 PUBLICATIEKLAAR. 218/218 toetsen groen in '
      + 'scripts/seo/pseo/test/, 406/406 in scripts/seo/test/ en 7054/7059 in de volledige suite '
      + '(0 fail, 5 skipped). '
      + 'VIERDE RONDE, 5 DECEMBER 2026 — HET ACCEPTATIECRITERIUM "ALLE BESTAANDE PUBLICATIEPOORTEN '
      + 'DOORLOPEN" IS VAN EEN BELOFTE EEN METING GEWORDEN. De oorzaak dat dat niet kon, zat in de '
      + 'poort zelf: `poort()` in scripts/seo/audit.mjs draaide elke poort bij het REGISTREREN en het '
      + 'bestand sloot af met process.exit(), dus kon geen enkele andere module hem importeren. Nu '
      + 'registreert `poort()`, draait `draaiPoorten()` en staat de uitvoer achter een argv-grendel — '
      + 'de uitvoer van `node scripts/seo/audit.mjs` is byte-identiek aan die van vóór de wijziging, '
      + 'en bouw.mjs start hem nog als subproces. DAARMEE ZIJN TWEE DUBBELINGEN OPGEHEVEN DIE §1 '
      + 'VERBIEDT: pseo/publicatiegereed.mjs droeg een KOPIE van de drie mobiele regels van poort 14 '
      + '(gekoppeld met een toets die de broncode van audit.mjs als TEKST las) en pseo/overlap.mjs '
      + 'droeg de drie drempels van poort 11 een tweede keer als 5, 0.6 en 0.85. Beide komen nu uit '
      + 'audit.mjs (`MOBIELE_REGELS`, `mobieleBevindingen`, `POORT11_DREMPELS`) en de toetsen meten '
      + 'IDENTITEIT in plaats van gelijkenis. De toets die de literaal `const DREMPEL = 0.6;` eiste, '
      + 'hield die dubbeling zelf in stand en is vervangen. EN DE BATCH VERANTWOORDT ZICH PER POORT: '
      + '`POORTDEKKING` legt elke door audit.mjs GEREGISTREERDE poort vast met een stand — 2 '
      + 'GEDEELDE_DEFINITIE, 12 EIGEN_CONTROLE, 6 PAS_NA_VRIJGAVE — en `poortverantwoording()` meet '
      + 'dat tegen `poortnamen()`; een poort zonder rij maakt de uitslag NIET OK en een toets valt '
      + 'erop om. De twaalf EIGEN_CONTROLE-rijen zijn de ECHTE rest en staan er met de reden erbij, '
      + 'niet weggeschreven. '
      + 'DE HUBVRAAG VAN DE INFORMATIEPLICHT-BATCH IS BEANTWOORD MET EEN GETAL EN VERVALT DAARMEE. De '
      + 'vorige grond zei dat de verwantschap van die pagina van de hub /verplichtingen zou moeten '
      + 'komen; §5 van de Final Activation-opdracht staat gefaseerde publicatie van die pagina\'s nu '
      + 'toe, dus is "mag die hub open" niet meer de blokkade. Gemeten of hij HELPT, met '
      + '`verplichtingen` als INDEX-regel in een proefkopie van data/seo/routes.json: '
      + '/verplichtingen/informatieplicht-energiebesparing gaat van 4 naar 5 interne INDEX-links bij '
      + 'een ondergrens van 6. DE HUB IS DUS REKENKUNDIG ONTOEREIKEND — één link, twee tekort — en de '
      + 'vier andere verplichtingenpagina\'s hebben hem niet nodig: energiebesparingsplicht-activiteit '
      + '8, laadpunt-bestaand-gebouw 9, label-c-kantoor 7 en eed-energie-audit 7, elk zonder hub. Er '
      + 'is voor deze batch dus GEEN hubbesluit nodig; wat ontbreekt zijn twee verwante INDEX-pagina\'s '
      + 'voor een RAPPORTAGEplicht, langs dezelfde weg die op 5 december voor label-c-kantoor al werkte '
      + '— een verwante pagina laten BESTAAN en de eis niet verzetten. Niet gedaan in deze ronde, '
      + 'omdat twee kennisartikelen met zelfstandige informatiewaarde eigen bronnen vragen en §5 juist '
      + 'verbiedt dunne pagina\'s bij te zetten. POORT 18 IS GEEN TOLERANTIE MEER: de twee ratelgetallen '
      + 'stonden in de poortbody en staan nu in data/seo/sjabloonuniciteit.json met een leesdatum en '
      + 'een hersteltermijn; groeien blokkeert, een niet-vastgezette verbetering blokkeert óók, en na '
      + 'herstel_voor blokkeert de erkende afwijking alsnog — alle drie met een proefregister '
      + 'aangetoond. `node scripts/seo/audit.mjs`: EINDOORDEEL POORT = PASS over 20 poorten. 220/220 '
      + 'in scripts/seo/pseo/test/ en 433/433 in scripts/seo/test/',
  },
  {
    id: 'GEO-01', herkomst: 'FC §25', prioriteit: PRIORITEIT.P1,
    beschrijving: 'GEO: citeerbare feiten, transparante methodologie, entiteitsrelaties en passende structured data',
    acceptatie: 'geen onbewezen claims over AI-rankings; een reproduceerbaar monitoringsplan',
    implementatie: [
      'scripts/seo/lib/sjabloon.mjs',
      'scripts/geo/monitoringsplan.mjs',
      'data/zichtbaarheid/monitoringsplan.json',
    ],
    test: [
      'scripts/seo/pseo/test/naspeurbaarheid.test.mjs',
      'scripts/geo/test/monitoringsplan.test.mjs',
    ],
    review: null,
    afhankelijk: ['SEO-03'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'Gemeten 4 december 2026. Beide acceptatiecriteria zijn gehaald. (1) Het '
      + 'monitoringsplan BESTAAT en is reproduceerbaar: scripts/geo/monitoringsplan.mjs geeft '
      + 'CONTROLE = PASS met afdruk 2293eba283691518, versie 1, herhaalinterval 90 dagen, 12 vragen '
      + 'over 7 omgevingen waarvan 5 antwoordmachines, 84 waarnemingen per ronde en 12 vast te '
      + 'leggen velden per waarneming; elke vraag wordt op haar eigen gepubliceerde pagina gesteld '
      + 'en beantwoord. (2) Geen onbewezen claims over AI-rankings: het plan draagt een eigen '
      + 'rubriek `niet_concluderen` met zes uitspraken, waarvan de eerste luidt dat er GEEN '
      + 'ranglijst in een antwoordmachine bestaat, en een zoektocht over alle 448 pagina\'s op '
      + 'ranking-claims in AI-omgevingen geeft nul treffers. Structured data en bronvermeldingen: '
      + 'de §16-poort meet 337/337 goed op beide, elke bronregel met een ISO-peildatum (2.348 '
      + 'bronregels nagemeten, nul zonder datum). VAN GEDEELTELIJK VERHOOGD: het bewijsveld zei '
      + '"een monitoringsplan bestaat niet", en dat was de stand van 3 december VOORDAT dat plan '
      + 'in dezelfde ronde is gebouwd. De 117 toetsen in scripts/geo/test/ zijn groen. '
      + 'LET OP de afhankelijkheid van SEO-03: de lokale gegevens per pagina komen nog uit de '
      + 'bewijsregisters en niet uit de 341 gebiedsprofielen. Dat raakt de BRON van de citeerbare '
      + 'feiten, niet hun citeerbaarheid — elk cijfer op een pagina draagt vandaag een bron met '
      + 'peildatum.',
  },
  {
    id: 'AUTH-01', herkomst: 'FC §26', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Minimaal drie zelfstandige Authority-informatieproducten op echte gegevens',
    acceptatie: 'een bulletin met drie offline fixtures is onvoldoende; geen ongeautoriseerde bronwaarden in openbare artefacten',
    implementatie: ['scripts/authority/maak-producten.mjs', 'scripts/authority/producten/'],
    test: [
      'scripts/authority/test/producten-getal.test.mjs',
      'scripts/authority/test/producten-licentiepoort.test.mjs',
      'scripts/authority/test/producten-registerkoppeling.test.mjs',
    ],
    review: null,
    afhankelijk: ['DATA-04', 'NET-01'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'Gemeten 5 december 2026 met `node scripts/authority/maak-producten.mjs '
      + '--peildatum=2026-12-05`: ZES producten, 502 bestanden, poort G1-G3 en Q1-Q10 GROEN, nul '
      + 'netwerkverzoeken. Vijf zijn gevuld uit een register in deze repository — 39 transportvormen, '
      + '342 gemeenteprofielen met 11.464.503 panden en 23.965.175 kWp, 13 wettelijke verplichtingen '
      + 'in twee varianten (met en zonder de RVO-subsidiebedragen), en 10 openbare bekendmakingen van '
      + 'collectieve energieprojecten — en de zesde is de netcongestiemonitor, technisch voorbereid '
      + 'met zeven kanalen en geen enkele waarde. Elk van de 34 kerncijfers draagt bron en meetdatum '
      + 'of staat op niet gemeten MET de reden (G1-G3). BIJGEWERKT: dit veld zei "vier producten met '
      + '459 bestanden ... 341 gemeenteprofielen"; dat was de stand van 3 december en de uitvoer gaf '
      + 'die dag al vijf producten en 483 bestanden. HERKOMST IS NU GETOETST EN NIET AANGENOMEN: '
      + 'producten-registerkoppeling.test.mjs bouwt elk gevuld product twee keer — met het echte '
      + 'register en met een kleiner register van twee regels — en toetst dat de GERENDEERDE pagina '
      + 'het grote getal niet draagt. Gemeten dat die toets nodig was: met `vormen_totaal` tijdelijk '
      + 'hardgecodeerd op 39 bleef transportmonitor.test.mjs 20/20 groen terwijl de koppelingstoets '
      + 'rood werd op 3 van 16. De 409 toetsen in scripts/authority/test/ (80 suites) zijn groen.',
  },
  {
    id: 'AUTH-02', herkomst: 'FC §27', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Authority-producten geïntegreerd in de lokale website met overzicht, filters, grafieken en CTA',
    acceptatie: 'zelfstandig bruikbaar; geen lege dashboards met placeholders',
    implementatie: [
      'scripts/authority/producten/render.mjs',
      'scripts/authority/producten/poort.mjs',
      'scripts/authority/producten/licentiepoort.mjs',
      'scripts/authority/ingang.mjs',
      'scripts/authority/maak-ingang.mjs',
      'beheer/informatieproducten.html',
    ],
    test: [
      'scripts/authority/test/producten-uitgifte.test.mjs',
      'scripts/authority/test/producten-cta-elementen.test.mjs',
      'scripts/authority/test/ingang.test.mjs',
    ],
    review: null,
    afhankelijk: ['AUTH-01'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'DE INGANG BESTAAT SINDS 6 DECEMBER 2026, en dat was de helft die ontbrak. De hub van de '
      + 'bundel droeg al een UITGANG naar de website en zei er zelf bij dat de INGANG — een plek in '
      + 'de navigatie — buiten die laag viel; G-384d9d78 zei hetzelfde: de bundel was van binnenuit '
      + 'doorloopbaar en van de website niet te bereiken. scripts/authority/ingang.mjs scheidt de '
      + 'producten nu op een EIGENSCHAP en niet op een namenlijst: geactiveerd is een product '
      + 'waarvan de uitgiftestand niet GESLOTEN is, dat onderdelen heeft en minstens een kerncijfer '
      + 'met een waarde MET bron en meetdatum draagt. GEMETEN met node '
      + 'scripts/authority/maak-ingang.mjs --schrijf: GEACTIVEERD 5 (39 transportvormen, 342 '
      + 'gemeenteprofielen, 13 wettelijke verplichtingen in twee varianten, 10 bekendmakingen van '
      + 'collectieve energieprojecten), VOORBEREID 1, POORT I1 tot I6 GROEN. De netcongestiemonitor '
      + 'blijft technische voorbereiding MET de reden erbij — dat is de uitweg die paragraaf 16 '
      + 'letterlijk geeft wanneer herpublicatie niet is toegestaan — en poort I2 weigert hem als '
      + 'informatieproduct. I3 weigert een leeg informatieproduct, I4 meet bron en meetdatum OP DE '
      + 'GERENDERDE TEKST in dezelfde regel als het getal, I5 eist dat een pagina van de lokale '
      + 'website naar de ingang wijst en I6 leest de excludelijst van railpack.json en eist dat '
      + 'zowel de ingang als uitvoer/authority/producten daarbuiten valt. Over HTTP nagemeten met de '
      + 'ontwikkelserver: /beheer/informatieproducten.html geeft 200 en alle 10 verwijzingen erop '
      + 'geven 200. WAAROM IN beheer/ EN NIET IN DE WORTEL, en dat is gemeten en geen voorkeur: een '
      + '.html in de wortel is volgens publiek-artefact.mjs PUBLIEK, en zou dan naar uitvoer/ '
      + 'wijzen, dat railpack.json uitsluit — een dode verwijzing op de echte site en een publicatie '
      + 'die niemand heeft besloten. Het gatenregister zegt het zelf: lokaal linken en navigatie '
      + 'zijn zelfstandig uitvoerbaar, de daadwerkelijke publicatie is dat niet. 20 toetsen in '
      + 'scripts/authority/test/ingang.test.mjs, waaronder vier negatieve: zonder de bundel op '
      + 'schijf vuurt I1, zonder de verwijzing vuurt I5, een met de hand in de verkeerde lijst gezet '
      + 'GESLOTEN product vuurt I2, en een boom zonder excludelijst vuurt I6 twee keer. '
      + 'Regressieproef gedaan, beide uitslagen: met de verwijzing uit beheer/index.html gehaald is '
      + 'de poort ROOD op I5 en de suite 19 van de 20; met de verwijzing erin GROEN en 20 van de 20. '
      + 'VOOR DEZE RONDE — gemeten 5 december 2026. De elementen van FC paragraaf 27 zijn alle aanwezig: een hub, '
      + '6 productpagina\'s, 424 itempagina\'s, 64 filterpagina\'s in 12 filtergroepen, 4 '
      + 'vergelijkingstabellen, 16 CSS-staafgrafieken, 2 puntenkaarten (342 en 6 centroiden), '
      + 'bronvermelding, methodologie, actualiteit, interne links, een contextspecifieke CTA en '
      + 'JSON-LD op elk van de 495 HTML-pagina\'s. Poorten Q1 tot Q10 draaien op de GERENDERDE tekst '
      + 'en niet op het model. Q9 toetst per product het DECLARATIE-paar: draagt het product het '
      + 'element in zijn model, dan moet de pagina het uitgeven — en de CTA moet op ELKE pagina van '
      + 'het product staan, niet alleen op de voorpagina (494 pagina\'s nagemeten). BIJGEWERKT: dit '
      + 'veld zei "4 productpagina s, 400 itempagina s, 50 filterpagina s" en "Poorten Q1 tot Q8"; de '
      + 'uitvoer gaf die dag al meer. NIEUW IS Q10: de gebruiksVOORWAARDE van een bron werd alleen '
      + 'gerenderd en nergens gemeten. Drie posten in RECHTEN dragen een eis over de weergave van het '
      + 'gegeven zelf; een onderdeel declareert nu de verplichte tekenreeksen en Q10a meet ze op de '
      + 'pagina van dat onderdeel, Q10b de voorwaardetekst in de productpagina en in de citeerbare '
      + 'Markdown. Gemeten dat Q10 rood wordt: met de publicatiedatum uit de weergave gaf de poort '
      + '10 bevindingen en FAIL, met het voorwaardeblok uit de HTML 6 bevindingen over vijf '
      + 'producten; hersteld GROEN. NIET GEPUBLICEERD: de uitgifte gaat naar '
      + 'uitvoer/authority/producten/ en railpack.json sluit `uitvoer` en `uitvoer/**` uit van het '
      + 'geserveerde artefact.',
  },
  {
    id: 'AUTH-03', herkomst: 'FC §28', prioriteit: PRIORITEIT.P3,
    beschrijving: 'Herhaalbaar digitale-PR-proces met concrete materialen, zonder outreach',
    acceptatie: 'geen externe outreach verstuurd',
    implementatie: [
      'scripts/authority/maak-pr.mjs',
      'scripts/authority/pr/proces.mjs',
      'scripts/authority/pr/materialen.mjs',
      'scripts/authority/pr/poort.mjs',
    ],
    test: ['scripts/authority/test/pr.test.mjs'],
    review: null,
    afhankelijk: ['AUTH-01'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'VAN EXTERN_GEBLOKKEERD AFGEHAALD, want er blokkeert niets extern, en de grond daarvoor '
      + 'stond al in het gatenregister: cluster-bevinding "De status EXTERN_GEBLOKKEERD op AUTH-03 '
      + 'dekt de verkeerde zaak: geblokkeerd is de PUBLICATIE van het ene publicabele product, niet '
      + 'het opstellen van het PR-proces." Het oude bewijsveld beschreef de licentiepoort van AUTH-02 '
      + 'en noemde geen enkel onderdeel van paragraaf 28; implementatie en test wezen naar '
      + 'producten/licentiepoort.mjs, dat over de rechten per product gaat en niet over digitale PR. '
      + 'GEMETEN 5 december 2026 met `node scripts/authority/maak-pr.mjs --peildatum=2026-12-05`: '
      + 'POORT P1-P7 GROEN, EINDOORDEEL PASS. Het proces dekt alle ACHT onderdelen van paragraaf 28, '
      + 'elk met artefact, poort en ritme; 4 zijn vandaag vulbaar en 4 niet, en die vier dragen de '
      + 'reden in plaats van een lege lijst — er is in deze repository geen gemeten publieke bron die '
      + 'zegt welke vakmedia, branchepartners, ondernemersverenigingen of '
      + 'bedrijventerreinorganisaties dit zijn, en een naam die daar zonder bron zou staan is een '
      + 'verzonnen bewering over een derde. Concrete materialen: 6, één per informatieproduct, elk '
      + 'met citeerbare feiten die bron en meetdatum in de TEKST dragen, de creditregels letterlijk, '
      + 'en een rubriek "wat dit niet zegt"; 3 daarvan staan op PUBLICEERBAAR en 3 op INTERN_ALLEEN, '
      + 'en die stand komt uit `publicatie_mogelijk` van de rechtenmeting en niet uit een keuze in '
      + 'die laag. Plus een kalender met 9 posten uit de registers. HET OUTREACHVERBOD IS '
      + 'BOUWTECHNISCH WAAR en niet alleen beleid: poort P5 weigert elk materiaal dat niet op '
      + 'verzonden:false en verzendbaar:false staat, de doellijstvorm verbiedt elk contactveld (poort '
      + 'D2), en de laag kent geen netwerkmodule en geen verzendfunctie — gemeten op de brontekst, '
      + 'want een toets die een verzoek pas ontdekt wanneer het wordt gedaan is op een machine zonder '
      + 'netwerk groen. De 33 toetsen in scripts/authority/test/pr.test.mjs (6 suites) zijn groen. '
      + 'WAT HIER NIET IS GEDAAN: de vier doellijsten zijn leeg. Vullen vraagt een gemeten publieke '
      + 'bron of een directiebesluit om namen van derden met de hand vast te leggen; paragraaf 28 '
      + 'vraagt een herhaalbaar PROCES en concrete materialen, en die zijn er.',
  },

  /* ================================================ E · REPORT ENGINE ==== */
  {
    id: 'RPT-01', herkomst: 'FC §29 + §32', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Rapportagekwaliteit: managementsamenvatting die onmiddellijk de zes gevraagde dingen duidelijk maakt',
    acceptatie: 'geen administratieve metadata als primaire commerciële inzichten',
    implementatie: ['scripts/rapport/module-samenvatting.mjs'],
    test: [
      'scripts/rapport/test/samenvatting-congestie.test.mjs',
      'scripts/rapport/test/samenvatting-paragraaf32.test.mjs',
      'scripts/rapport/test/samenvatting-kerncijfers.test.mjs',
    ],
    review: null,
    afhankelijk: ['NIV-01'], status: STATUS.LOKAAL_OPERATIONEEL,
    /* HET OUDE BEWIJSVELD WAS VEROUDERD, en dat is gemeten en geen verwijt. Er
       stond "De aanbevolen vervolgstap en de ontbrekende gegevens staan er nog
       niet expliciet"; op 5 december 2026 draagt `commercieelBlok()` beide als
       eigen rij ('Aanbevolen vervolgstap', 'Nog nodig van u') en toetst
       samenvatting-paragraaf32.test.mjs dat op alle vijf de paden — 63 toetsen,
       alle groen. Wat er WEL ontbrak was het eerste punt van §32. */
    bewijs: 'vier kerncijfers met herkomst, transportcapaciteit vóór de netbeheerdersnaam, kernzin per congestierichting; de aanbevolen vervolgstap en de nog benodigde gegevens staan als eigen rij op blad 1, op alle vijf de paden (63 toetsen). Gemeten 5 december 2026 op de twaalf commerciële voorbeelden: het kerncijferblok van de eerste inhoudspagina was in VIJF gevallen uitsluitend administratief — 01, 02 en 04 alleen Netbeheerder, 08 en 10 Netbeheerder plus Bouwjaar — en dat is precies wat de slotregel van §32 uitsluit. omgevingscijfers() haalt nu de gebiedstelling (93.277 panden), het portefeuilletotaal (121 panden, 245.741 m² dak) en de woningmaten naar blad 1, uit gebiedModule() en portefeuilleModule() zelf. Na de reparatie draagt 12 van de 12 minstens één niet-administratief kerncijfer; mutatieproef met omgevingscijfers() uit: 24 van 32 toetsen groen, 8 rood',
  },
  {
    id: 'RPT-02', herkomst: 'FC §30', prioriteit: PRIORITEIT.P2,
    beschrijving: 'Rapportagelengtes binnen de gestelde bandbreedtes per type',
    acceptatie: 'geen essentiële informatie verwijderd om een limiet te halen',
    implementatie: [
      'scripts/rapport/contracten.mjs', 'scripts/rapport/render.mjs',
      'scripts/rapport/bladkeuring.mjs', 'scripts/rapport/keur-bladen.mjs',
    ],
    test: [
      'scripts/rapport/test/bladvoorschot.test.mjs', 'scripts/rapport/test/bladkeuring.test.mjs',
      'scripts/rapport/test/bandhaalbaarheid.test.mjs',
      'scripts/rapport/test/bladvuller-gat.test.mjs',
      'scripts/rapport/test/paragraaf8-kern-en-bijlage.test.mjs',
    ],
    review: null,
    afhankelijk: ['RPT-01'], status: STATUS.GEDEELTELIJK,
    /* HET ONTWERPBESLUIT DAT HIER OPENSTOND, IS OP 5 DECEMBER 2026 GENOMEN —
       door §8 van de vierde opdracht, niet door mij. Die paragraaf geeft de
       paginadoelen per soort, noemt zes soorten inhoud die naar de technische
       bijlage MAG, en staat toe dat de leesvolgorde wordt aangepast. Daarmee
       was dit requirement weer zelfstandig uitvoerbaar en is de ronde gedraaid.

       HIJ IS NIET GEHAALD VOOR ALLE TYPEN, en dat wordt hier niet
       weggeschreven. Gemeten: 7 van de 17 documenten met een band staan er nu
       binnen tegen 1 vóór deze ronde; 10 staan er nog buiten. De status blijft
       daarom GEDEELTELIJK. Wat die tien missen staat in `bewijs` hieronder met
       het getal erbij, en in gedeeltelijk.mjs staat wat er nog voor nodig zou
       zijn. */
    bewijs: 'BLADGRENZEN per type met binnenBladgrens(), aangeroepen door bladkeuring.mjs op het echte bladaantal van de PDF. De band volgt sinds 5 december de SOORT van §30 en niet de sleutel: een kantoorpand, industrieel pand, logistiek centrum, supermarkt en winkelcentrum zijn bedrijfspanden, een bedrijventerrein is een gebiedsrapportage. Gemeten dekking 5 van 12 → 16 van 19 commerciële documenten tegen een band; de drie zonder band zijn vve, portefeuille en corporatiebezit, en §30 geeft die geen getal. KEUZE: de band is niet verkeerd — §30 geeft die getallen zelf — en de rapporten zijn te lang. Uitgevoerd in de eerste ronde: de dakgrafiek van blad 1 naar de bijlage — drie documenten een blad korter (05, 09, 20: 11 → 10 inhoudsbladen), vier korter zonder bladwinst, geen document langer. DE BLADVULLERRONDE, 5 december 2026. Twee gemeten defecten in `loontBreken` van bladenVoor(): de snipperdrempel stond op het BRUTO gat in plaats van op de ruimte na de modulekop (gemeten kop 13 mm, dus op een gat van 70 landde 57 mm inhoud — precies de snipper die de drempel moest weren), en een splitsbaar eerste blok moest HEEL in het gat passen terwijl splitsBlok() het op een rijgrens kan breken. Beide gerepareerd. GEMETEN GEVOLG over de voorbeeldenset van 21: voorbeeld 08 van 9 naar 8 inhoudsbladen, de set van 196 naar 195 inhoudsbladen, wit 7.077 → 6.866 mm, geen document langer, bladkeuring 700 bladen (was 701), en 21 van de 21 PDF-poorten PASS — de faalmodus van deze ronde (een blad zonder voetregel, een bladnummering die niet klopt) trad niet op. EN DE PLAFONDMETING, met een tegenproef: met de snipperdrempel op 0 — de vuller op zijn maximum — zakt het wit naar 5.375 mm en komt er een blad BIJ (196). Wat aan wit wordt gewonnen komt terug als modulekoppen en tabelkoprijen, dus de verspilling (wit PLUS splitsprijs) is invariant onder die drempel. Zij is 427 tot 655 mm per document en de band staat er 50 tot 310 mm van toe. Daarmee is \'de winst hoort uit de bladvuller te komen\' weerlegd voor deze set. DRIE INSTRUMENTEN DIE ONTBRAKEN. bladplanVoor() in render.mjs geeft per blad de bezetting, het wit en de splitsprijs, zonder dat er een PDF hoeft te bestaan — zonder die vindplaats was \'versnippering\' een oordeel zonder adres. sectiesVoor() en voorschotVan() maken de meetpas en de renderpas één uitdrukking in plaats van twee woordelijk gelijke kopieën. En bandhaalbaarheid() kent een vierde oordeel: BOVEN_VULBUDGET, voor een document waarvan de inhoud FYSIEK in de band past (258 mm tekstvlak) en niet in het budget waarmee de vuller rekent (239 mm, met 18 mm speling die zelf gemeten is). vullerBudgetMm is drietallig — null is NIET GEMETEN en laat elk oud oordeel onveranderd. Met het budget erbij: BOVEN_STREEF 16 van 16, oorzaken VERSNIPPERING=12 BOVEN_VULBUDGET=2 TE_VEEL_INHOUD=2, en verspildMm naast verspildToegestaanMm in de melding zodat \'de bladvuller moet winnen\' een getal is. NIET GEDAAN: de zestien documenten binnen de band brengen. Dat vraagt minder inhoud in de kern — §30\'s tweede regel, methodologie en detailtabellen naar de technische bijlage — of een andere leesorde, of een figuur die over een bladgrens mag breken. Alle drie zijn een redactionele keuze over een commercieel stuk: §28 vraagt dat de bijlage AFZONDERLIJK beschikbaar is, dus een blok dat de kern verlaat is weg uit het document dat een prospect kan krijgen. Zie gedeeltelijk.mjs, waar RPT-02 daarom op ONTWERPBESLUIT staat. ──────── DE §8-RONDE, 5 december 2026 ────────. §8 van de vierde opdracht neemt het ontwerpbesluit dat hierboven openstond: hij geeft de paginadoelen, noemt zes soorten inhoud die naar de technische bijlage MAG (uitgebreide methodologie, gedetailleerde broninformatie, technische detailtabellen, berekeningsverantwoording, aanvullende datasets, uitgebreide technische beperkingen) en staat toe dat de leesvolgorde wordt aangepast. Vier wijzigingen, elk op FUNCTIE gekozen en niet op lengte. (1) De rekenstap "Wat dit dak zou kunnen opwekken" — zes stappen van oppervlak naar jaaropbrengst, elk met bron en aanname — is BEREKENINGSVERANTWOORDING en staat nu in de bijlage; 117 tot 166 mm in elf van de twintig documenten. De kern houdt alle drie de uitkomsten op het kerncijferblok mét hun herkomst (gemeten op 05: 800 m² / 3DBAG, 91,9 kWp / aanname, 86,2 MWh / PVGIS-SARAH3), het voorbehoud met de bandbreedte, en een verwijzing naar de plaats in de bijlage. m.bronnen droeg 3DBAG én PVGIS al, dus geen credit viel weg — gemeten in de verantwoordingstabel van 05 na de verhuizing. (2) De reproductieverantwoording (wat het rapportnummer vastlegt) is methodologie en staat nu alleen in de bijlage; de zekerheidsklasse van de adrestoewijzing blijft in de kern, en vervalt daar waar er geen adres is — matchkwaliteit is null bij elke gebieds-, portefeuille- en corporatierapportage, dus daar stond 65 mm uitleg over klasse A en B bij een klasse "n.v.t.". (3) De oppervlaktabel van een gebiedsrapportage volgt haar eigen inhoud: met een gemeten som draagt zij kerncijfers en blijft zij in de kern, zonder som draagt zij uitsluitend de technische reden waarom er niets staat en gaat zij naar de bijlage. In alle vier de gebiedsvoorbeelden was dat laatste het geval, en die reden stond dan ook nog WOORDELIJK DRIE KEER op dezelfde spread — in de tabelregel, in de voet van diezelfde tabel en in het voorbehoud eronder. (4) De leesvolgorde van de staart: contact, adrestoewijzing, verantwoording, grenzen in plaats van verantwoording, grenzen, adrestoewijzing, contact. Redactioneel staat het commerciële slot — "Wat er nu nodig is" en direct daarna het telefoonnummer — daarmee bij elkaar in plaats van gescheiden door drie bladen verantwoording. GEMETEN UITKOMST over de voorbeeldenset van 20 (node scripts/rapport/cli.mjs --voorbeelden, daarna keur-bladen.mjs over 42 PDF\'s): kernbladen 205 → 187, documenten BINNEN hun band 1 → 7 van 17, BOVEN_STREEF 16 → 10, BOVEN_VULBUDGET 2 → 0, TE_VEEL_INHOUD 2 → 2, en de bladkeuring van 736 bladen ging van 20 FOUT naar 0 FOUT. EN DE TWEE HELFTEN WERKEN ALLEEN SAMEN, met een tegenproef op dezelfde meting: de verhuizingen alleen geven 198 bladen en 1 van 17 binnen, de leesorde alleen 206 bladen en 1 van 17 binnen, samen 187 en 7 van 17. Per document is de nieuwe staartorde bij 8 van de 20 een blad korter en bij 0 langer. WAT ER NIET IS GEHAALD, per type: gebied (band 5–8) staat op 9 bij Arnhem, Velp en bedrijventerrein Arnhem en op 10 bij Rozendaal; bedrijfspand (6–9) op 10 bij Vijzelstraat, Kerkstraat, Westervoortsedijk en de netcongestieanalyse; appartement (4–6) op 8 en 9. Voor de eerste acht is dat VERSNIPPERING — de PDF-meting zegt dat de inhoud bij volle bezetting in 7 tot 8 bladen past, dus er hoeft geen woord weg — en voor de twee appartementen TE_VEEL_INHOUD, met 96 mm en 230 mm die naar de bijlage zouden moeten. ──────── DE DERDE RONDE, 6 december 2026, EN ZIJ IS EEN GEMETEN NEGATIEF ────────. De stand bij aanvang, hermeten met keur-bladen.mjs over uitvoer/voorbeelden-na: 8 van 17 BINNEN, 9 BOVEN_STREEF, oorzaken VERSNIPPERING=7 en TE_VEEL_INHOUD=2 (132 mm en 230 mm te verplaatsen). Er is deze ronde GEEN blok verplaatst, en dat is een uitkomst en geen uitstel. Drie metingen, elk met de uitslag erbij. (1) DE SNIPPERDREMPEL IS OPNIEUW DOORGEMETEN op de inhoud van vandaag, via de haak opties.gatDrempelMm en over de twintig momentopnamen, voor 70/65/60/55/50/45/40/35/30/25/20/15/10/5/0 mm: 50 en 45 geven 189 bladen en 8 van 17 binnen, elke andere waarde 190 of 191 bladen en 7 van 17. De drempel staat op 50 en dat IS het optimum; de zeven VERSNIPPERING-documenten zijn dus niet met een andere drempel binnen hun band te krijgen. (2) DE BEREKENINGSVERANTWOORDING IS AL BIJLAGE-ONLY — de reproductie-alinea staat sinds de §8-ronde alleen in de bijlage, en de 54 mm die in de kern overblijft is de ZEKERHEIDSKLASSE van de adrestoewijzing: een beperking bij het onderwerp, en die hoort bij de bewering. (3) BLOK VOOR BLOK GEMETEN op het zwaarste geval (voorbeeld 10, appartement, band 4–6, inhoud 1.824 mm tegen 1.548 toegestaan, dus −276 mm): samenvatting 240 (§8-kern), dak 73 (vastgoedkenmerken + een beperking), kansen 419 waarvan grafiek 95 (Opportunity Matrix, §8-kern), tabel 126 (relevante energiekansen, §8-kern), stappen 125 (de wachtlijst — door module-kansen.mjs zelf "commercieel het belangrijkste blok van de hele rapportage" genoemd) en kenmerken 58 (een beperking), infrastructuur 194 (netcongestie, §8-kern), vervolgstappen 107 (§8-kern), _contact 65, _reproductie 54 (een beperking), _bronnen 341 waarvan credits 107 (licentievoorwaarde, licentiepoort L3 eist ze in het GERENDERDE kerndocument) en "Gebruikte bronnen" 220 (een eerdere ronde verplaatste die 169 mm en moest terug: een herkomstoverzicht IS een bronvermelding), en _grenzen 79 (essentiële onzekerheden, §8-kern). Op §8\'s kernlijst noch op §8\'s verplaatslijst staan alleen initiatieven 74 en praktijkcases 129 — samen 203 mm, en dus 73 mm TE WEINIG om dit document binnen zijn band te brengen. DE CONCLUSIE IS DAARMEE GEMETEN EN NIET GESTELD: de band 4–6 is voor dit document niet haalbaar zonder inhoud te verplaatsen die §8 in de kern wil of die een bronvermelding dan wel een beperking is, en §8 verbiedt in dezelfde paragraaf om voor een paginalimiet essentiële informatie weg te halen. Het verplaatsen van die twee ongenoemde modules zou bovendien UITSLUITEND voor de paginalimiet gebeuren — precies wat de acceptatieregel van dit requirement uitsluit. De status blijft GEDEELTELIJK; wat er nog voor nodig is, is een REDACTIONEEL besluit over de kernlijst van §8 voor het kleinste rapportagetype, en dat is een directiebesluit en geen codewijziging',
  },
  {
    id: 'RPT-03', herkomst: 'FC §31', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Alle elf Vibe-oplossingen in Opportunity Intelligence, uitsluitend bij aantoonbare relatie',
    acceptatie: 'één geïntegreerd energiesysteem; geen oplossing zonder grond',
    implementatie: ['scripts/rapport/kansen/regels.mjs', 'scripts/rapport/oplossingen.mjs'],
    test: ['scripts/rapport/test/oplossingen.test.mjs', 'scripts/rapport/kansen/test/congestie-signalen.test.mjs'],
    review: null,
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'twaalf oplossingen met CONGESTIERICHTING; elke regel noemt zijn signalen en zijn uitsluitingen; 144 beoordelingen in de nulmeting',
  },
  {
    id: 'RPT-04', herkomst: 'FC §33', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Vijftien representatieve commerciële voorbeeldrapportages plus voorbeelden van de niveauovergangen',
    acceptatie: 'weigeringsrapportages tellen niet mee; elke PDF-pagina visueel gecontroleerd',
    implementatie: [
      'scripts/rapport/cli.mjs', 'scripts/rapport/contracten.mjs',
      'data/voorbeeld/corporatiebezit-voorbeeld.csv',
      /* De vijftiende post, 5 december 2026: de woonplaats vroeg een eigen
         grensbron naast CBS Gebiedsindelingen. */
      'scripts/rapport/adapters/bag-woonplaats.mjs', 'scripts/rapport/engine.mjs',
    ],
    test: [
      'scripts/rapport/test/bladkeuring.test.mjs', 'scripts/rapport/test/paragraaf33.test.mjs',
      'scripts/rapport/test/woonplaats-grens.test.mjs',
    ],
    review: null,
    afhankelijk: ['NIV-03', 'RPT-02'], status: STATUS.LOKAAL_OPERATIONEEL,
    /* DE OUDE TELLING WAS OP DRIE PUNTEN ONJUIST, en alle drie kwamen uit een
       telling met de hand: er waren twee weigeringen en niet drie, twaalf
       commerciële en niet elf, en acht ontbrekende posten en niet vier. Daarom
       is de telling nu een contract (PARAGRAAF33 + PARAGRAAF33_DEKKING) met
       een poort die hem tegen VOORBEELDEN kruist. */
    bewijs: 'TWEEËNTWINTIG voorbeelden, 20 GEREED en 2 ONVOLDOENDE_DATA (de twee bedoelde weigeringen), EINDOORDEEL PASS; dekking van §33 gemeten via PARAGRAAF33_DEKKING: 15 van de 15 posten. DE VIJFTIENDE POST IS GELEVERD OP 5 DECEMBER 2026 — de woonplaats. Haar grond was op beide helften achterhaald: SOORTEN draagt woonplaats met stelsel BAG_WOONPLAATS, en de grensbron bestaat ook (GetCapabilities op service.pdok.nl/lv/bag/wfs/v2_0 noemt bag:woonplaats; resultType=hits geeft numberMatched 2.503; woonplaats 1500 komt terug als MultiPolygon met crs urn:ogc:def:crs:EPSG::28992 en naam Velp; 9999 en gemeentecode 0202 geven beide nul features). Wat ontbrak was de aanname in verzamelFeiten() dat elke soort zijn grens bij CBS haalt; GRENSBRON_PER_SOORT is die naad. Voorbeeld 25-woonplaats-velp-rheden: GEREED, 11 bladen plus 24 bladen bijlage, taalpoort PASS (123 tekstdelen), licentiepoort PASS (8 bronnen), lekpoort PASS (934 zones), pdfkeuring PASS. HET IS GEEN GEMEENTERAPPORTAGE ONDER EEN ANDERE NAAM, gemeten: 12.386 panden binnen de BAG-grens van Velp tegen 35.086 in de hele gemeente Rheden (gebiedsprofiel GM0275), en het document noemt PDOK BAG WFS (bag:woonplaats) zelf als bron van die grens. Mutatieproef: met woonplaats uit GEBIEDSSOORTEN 65 van 69 toetsen groen (4 rood) over woonplaats-grens + paragraaf33 + engine-gebiedsroute, met de reparatie 69/69; met de CRS-toets uit leesGrens() 18 van 20. DE VISUELE CONTROLE VAN §33 IS GEDAAN: 736 van de 736 bladen van de 42 PDF\'s met het oog nagelopen (de elf bladen van voorbeeld 25 op volle bladgrootte, de rest in contactbladen van zes respectievelijk twaalf), gerasterd met scripts/rapport/bladbeeld.mjs, dat per document zijn bladtelling tegen keurPdf() legt: 42 van 42 gelijk. Geen leeg blad, geen overlopende tabel, geen ontbrekende voetregel. WAT DE BEELDCONTROLE WEL VOND: (1) 20 bijlagen dragen het woord "null" in LOPENDE TEKST van module-subsidies.mjs ("staat in het register op null en niet op nul"); de bladkeuring leest dat als onopgeloste_waarde en meldt 20 FOUTen — een terechte regel op een onterechte treffer, afkomstig uit commit 08802856 (SUB-01) en zichtbaar op 19 documenten die deze ronde niet zijn aangeraakt, dus niet van deze reparatie; (2) "zekerheidsklasse n.v.t.." met dubbele punt op elke gebiedsrapportage (01, 15, 25); (3) de actorkolom van de vervolgstappen toont een kleine letter "u". Die drie staan in de renderlaag en vallen buiten dit requirement. Zeven voorbeelden erbij op 5 december 2026 — kleine gemeente (Rozendaal), industriebedrijf (Westervoortsedijk 73 Arnhem, BAG industriefunctie, 7.317 m² dak), logistiek centrum (Vossenbeemd 101 Helmond, industrie + kantoorfunctie, 7.194 m²), supermarkt (Nieuwe Aamsestraat 44a Elst, winkelfunctie, 2.053 m²), woningcorporatie (corporatiebezit MET objectlijst, 90 verzonnen regels), collectief energieproject (intentie collectieve-verkenning) en individuele netcongestieanalyse (intentie netcongestieanalyse). De twee intentievoorbeelden verschillen aantoonbaar van hun tegenhanger: eigen dataversie, eigen md5 en een eigen blok respectievelijk een andere rangorde. NIVEAUOVERGANGEN levert drie documenten over één object met drie dataversies: haalbaar t/m niveau 1, 2 en 3, en 0 → 1 → 2 van de 12 oplossingen met al hun benodigde gegevens; mutatieproef met de aansluiting uit: één dataversie op drie documenten en 3 toetsen rood. TWEE ZINNEN DIE HIER STONDEN ZIJN WEG OMDAT ZIJ NIET MEER WAAR ZIJN: "NIET GEDEKT: woonplaats" en "NIET GEDAAN: de visuele controle van elke PDF-pagina". Beide zijn op 5 december 2026 afgemaakt; zie hierboven voor de meting van elk. OPEN, MAAR NIET VAN DIT REQUIREMENT: de 20 bladkeuring-FOUTen op de bijlagen, met de meting hierboven',
  },

  /* ================================================ F · AUTOMATISERING == */
  {
    id: 'AUT-01', herkomst: 'FC §34', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Scheduler aantoonbaar operationeel over dertien gedragseisen, inclusief herstel na herstart',
    acceptatie: 'gemeten in een geïsoleerde omgeving, niet beschreven',
    implementatie: ['scripts/sync/scheduler/scheduler.mjs', 'scripts/sync/scheduler/lagen.mjs', 'scripts/sync/scheduler/afgeleide.mjs', 'scripts/sync/scheduler/acceptatie.mjs', 'scripts/sync/scheduler/cli.mjs'],
    test: ['scripts/sync/scheduler/test/cyclus.test.mjs', 'scripts/sync/scheduler/test/storingen.test.mjs'],
    review: null,
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'cli.mjs acceptatie geeft PASS met 13 van de 13 punten van FC paragraaf 34 op DRAAIT, 18 journaalsoorten en 0 verzoeken naar buiten. Gemeten per punt, onder andere: 341 gebiedsprofielen op 342 gemeenten (dekkingsgraad 0,9942), 78 SEO-kandidaten, 4 Authority-producten met 459 bestanden en poort GROEN, en een dode letter met HTTP 503 als reden',
  },
  {
    id: 'AUT-02', herkomst: 'FC §36', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Dependency Graph: de volledige keten van bronwijziging naar dashboard aantoonbaar',
    acceptatie: 'gemeten met synthetische én echte toegestane bronactualisaties',
    implementatie: ['scripts/sync/scheduler/taken.mjs', 'scripts/sync/cli.mjs', 'scripts/sync/scheduler/ketenproef.mjs', 'scripts/sync/scheduler/echte-keten.mjs', 'scripts/sync/scheduler/externe-ronde.mjs', 'scripts/sync/scheduler/seonaad.mjs'],
    test: ['scripts/sync/scheduler/test/cyclus.test.mjs', 'scripts/sync/scheduler/test/echte-keten.test.mjs', 'scripts/sync/scheduler/test/externe-ronde.test.mjs', 'scripts/sync/scheduler/test/seonaad.test.mjs'],
    review: null,
    afhankelijk: ['AUT-01'], status: STATUS.LOKAAL_OPERATIONEEL,
    /* DE ECHTE HELFT VAN HET ACCEPTATIECRITERIUM IS OP 5 DECEMBER 2026 OVER DE
       HELE KETEN GEDRAAID, en daarmee verviel de grond die in gedeeltelijk.mjs
       stond ("één cyclus bij PDOK en nog niet over de hele keten doorgezet").
       Twee rondes van 2 GET-verzoeken, 4 verzoeken op die dag in totaal.

       EN DE ECHTHEID VAN DIE RONDE IS NU GEMETEN IN PLAATS VAN BEWEERD. Zij was
       een echo van een parameter (`const echt = haal === null`) met een
       prozagrond erbij die zei dat twee verzoeken de deur uit waren gegaan; wie
       `globalThis.fetch` verving kreeg diezelfde zin te lezen bij nul verkeer.
       Dat raakt dit criterium in de kern: een ketenproef die zijn eigen ronde
       niet van een surrogaat kan onderscheiden, kan "gemeten met echte
       bronactualisaties" niet aantonen. */
    bewijs: 'DE ECHTE RONDE OVER DE HELE KETEN, gedraaid op 5 december 2026 met `cli.mjs echte-keten --echt`: EINDOORDEEL PASS over de twaalf schakels van §11 met 11 PASS, 1 NAAD, 0 GAT en 0 NIET_GEMETEN. 2 GET-verzoeken bij PDOK (200 op de collectiewortel in 794 ms, 200 op de gemeentelaag in 12.428 ms), 5 schakels uit de opname herhaald in plaats van opnieuw opgehaald, gemeten 342 gemeenten / 12 provincies / licentie CC BY 4.0. De bij PDOK opgehaalde versie ih1-71e67886633f390d is door de keten gevolgd tot in de rapportage (bronversie ih1-2361062fb52a8b85, afgeleid van die versie) en tot in dashboardstaat.json, waar hij overeenkomt met de bevestigde versie. DE EXTERNHEID IS GEMETEN EN NIET AANGENOMEN: beide antwoorden zijn een `Response` van de uitvoeromgeving met een gevulde `Response.url` van dezelfde oorsprong (leeg bij een plaatselijk gebouwd antwoord), over https, geen lusadres, onder de door de bron zelf aangekondigde herkomst, met de Date van de server erbij (Sat, 05 Dec 2026 12:51:03/12:51:04 GMT) en content-type application/json respectievelijk application/geo+json. In surrogaatmodus is dezelfde meting GEMETEN false met nul als telling. DE SYNTHETISCHE HELFT: `cli.mjs ketenproef` geeft PASS over tien schakels met 9 PASS, 1 NAAD, 0 GAT bij nul verzoeken naar buiten. DE ENE NAAD IS MEETBAAR GEMAAKT: schakel 8 draagt geen vaste tekst meer maar de uitkomst van seonaad.mjs — 4 aanroepen zonder padargument in scripts/seo/pseo/entiteiten.mjs (gemeten in deze run, twee van de drie eerder vastgelegde regelnummers waren onjuist), loaders die een pad WEL aannemen, doorgifte niet aangekomen bij een positieve controle van 16 gemeentenamen; drietallig, zodat een gedichte naad PASS geeft zonder dat iemand een bestand bijwerkt. Dichten vraagt vier regels in entiteiten.mjs en dat bestand valt buiten scripts/sync/. 6 taken over 5 bronnen, elk met een actualisatiefrequentie en de grond ervan; 2 verzoeken per echte cyclus tegenover 1.440 per maand bij een uurlijkse ronde; 14 van de 25 bronnen hebben geen afnemer en zijn met reden niet aangesloten. Toetsen: 455/455 over scripts/sync en scripts/sync/scheduler, waaronder echte-keten 29/29, externe-ronde 14/14 en seonaad 21/21; mutatieproef M63-15 en M63-16 beide DOOD (2/2, 100 %), §63 18/18 klassen gedekt',
  },
  {
    id: 'AUT-03', herkomst: 'FC §37', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Operationele betrouwbaarheid: twaalf eigenschappen, met echte storingsscenario\'s getest',
    acceptatie: 'een mislukte synchronisatie activeert nooit een onvolledige dataset',
    implementatie: ['scripts/sync/scheduler/ketenproef.mjs', 'scripts/sync/graaf.mjs', 'scripts/sync/omgekeerd.mjs'],
    test: ['scripts/sync/test/graaf.test.mjs', 'scripts/sync/test/omgekeerd.test.mjs'],
    review: null,
    afhankelijk: ['AUT-01'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'de ketenproef geeft PASS met 9 schakels PASS, 1 NAAD en 0 GAT. Een synthetische bronwijziging (Arnhem omgedoopt) is door 10 schakels gevolgd tot in de locatieprofielregel en de Authority-dekkingsregel (342 naar 343). De NAAD zit in scripts/seo/pseo/entiteiten.mjs, die de gecommitte kopieen zonder padargument leest',
  },
  {
    id: 'AUT-04', herkomst: 'FC §38', prioriteit: PRIORITEIT.P2,
    beschrijving: 'Operationeel kostenmodel voor drie volumes en veertien kostenposten',
    acceptatie: 'gemeten verwerkingstijden en volumes; onbevestigde kosten als schatting gemerkt; geen fictieve nauwkeurigheid',
    implementatie: ['scripts/sync/kostenmodel.mjs', 'docs/strategisch-dossier/kostenmodel.md'],
    test: ['scripts/sync/test/kostenmodel.test.mjs'],
    review: null,
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: '27 van de 34 waarden GEMETEN, 1 SCHATTING met de afleiding erbij, 7 NIET_GEMETEN met reden. Gemeten: 614.531 bytes per rapportage, 13,7 / 136,7 / 1.367,5 MB bij 100 / 1.000 / 10.000 rapportages per maand, 0 euro externe bronkosten als enige bevestigde bedragspost. Er staat geen enkele externe prijs in deze repository, dus het model rekent in rekenseconden, bytes en verzoeken',
  },
  {
    /* ========================================================================
       §35 HAD EEN IMPLEMENTATIE, EEN POORT EN GEEN REQUIREMENT.
       ------------------------------------------------------------------------
       AUT-01 dekt §34 en AUT-02 dekt §36; §35 viel daar letterlijk tussenuit.
       `scripts/release/paragraafdekking.mjs` meldde haar op ONTBREEKT — "geen
       requirement, geen document en geen uitvoeringsregel" — terwijl
       `scripts/qa/acceptatie-35.mjs` al een stand per punt gaf. Het gat zat
       dus in de REGISTRATIE en niet in de functionaliteit.

       HET ACCEPTATIECRITERIUM HIERONDER IS UIT DE OPDRACHT OVERGESCHREVEN en
       niet uit die poort afgeleid. Dat is geen vormkwestie: een criterium dat
       van de implementatie wordt afgelezen, keurt per definitie goed. §35
       noemt de tien eigenschappen bij naam, plus drie eisen eromheen — alle
       databronnen aangesloten, passende bronafhankelijke frequenties, en geen
       onnodige API-aanroepen — en dat zijn de dertien regels waartegen de
       stand hieronder is gemeten.

       DE STATUS VOLGT UIT DIE METING EN NIET UIT DE AANWEZIGHEID VAN DE
       BESTANDEN. Op 5 december 2026 stond zij eerst op 10 van de 13, daarna op
       12 van de 13, en sinds de derde ronde van die dag op 13 van de 13.

       WAT ER IN DE TWEEDE RONDE IS GEREPAREERD, en in beide gevallen was de
       GROND zelf half onjuist:
         · regel 5 (cache-invalidatie) leverde de keten als tekst. Nu voert
           `voerHerbouwUit()` hem uit, met de uitvoer voor en na gehasht, een
           verliesproef die teruglegt wat een stap wegnam, en een journaalregel
           per stap.
         · regel 6 (geografische herberekening) meldde dat de gemeten velden
           niet te herberekenen zijn omdat de metingen niet in het bewaarde
           profiel staan. Zij zijn AFLEIDBAAR uit de bewaarde velden, en dat is
           per profiel bewezen: 342 van de 342 komen op hun eigen dataversie
           uit.

       WAT ER IN DE DERDE RONDE IS GEBEURD, EN WAAROM DAT GEEN VERSOEPELING IS.
       Regel 11 eiste ALLE 25 bronnen aangesloten en stond daarmee onhaalbaar:
       vier bronnen vroegen een sleutel die niet in de omgeving staat, één stond
       vast op UITGESCHAKELD met "alle rechten voorbehouden", vier worden per
       aanvraag bevraagd zonder register om te verversen, en de rest werd door
       niemand gelezen. §10 van de opdracht van 5 december 2026 BESLIST die
       vraag: "Alle operationele databronnen MET EEN DAADWERKELIJKE AFNEMER
       moeten automatisch kunnen worden geactualiseerd", "Ongebruikte bronnen
       hoeven niet actief te synchroniseren", "Bronnen zonder toegang blijven
       volledig voorbereid en gedeactiveerd."

       REGEL 11 IS DAAROM HERLEGD OP DAT BESLUIT en op ÉÉN punt strenger
       geworden: een bron waarvan NIET GEMETEN is hoe hij zou worden opgehaald,
       is geen geldige eindstand. Die strengheid was nodig, want zonder haar
       las `cbs_gebiedsindelingen` als in orde met als grond zijn eigen tekst
       "hoe hij wordt opgehaald is in deze repository niet gemeten".

       EN ÉÉN ECHT GAT IS DICHTGEGAAN, geen herclassificatie: bron `ibis` had
       een gecommit register van 3.646 bedrijventerreinen dat door
       `laadTerreinregister()` wordt gelezen en géén taak. Hij stond op
       GEEN_AFNEMER omdat de afnemervraag op de rapportagemodules van de graaf
       rustte en die loader geen rapportagemodule is. Taak `ibis_kenmerken`
       sluit hem aan, met de bestaande validatie. */
    id: 'AUT-05', herkomst: 'FC §35', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Automatische actualisatie: alle operationele databronnen op het centrale synchronisatiemodel, met de tien genoemde eigenschappen en bronafhankelijke frequenties',
    acceptatie: 'alle operationele databronnen aangesloten op het centrale synchronisatiemodel; passende bronafhankelijke actualisatiefrequenties; incremental updates, volledige herverwerking, versiebeheer, wijzigingsdetectie, cache-invalidatie, geografische herberekening, licentiewijzigingen, bronuitval, verouderde gegevens en herstelprocedures alle tien ondersteund; onnodige API-aanroepen voorkomen',
    implementatie: [
      'scripts/sync/actualiteit.mjs',
      'scripts/sync/invalidatie.mjs',
      'scripts/sync/graaf.mjs',
      'scripts/sync/datasetherkomst.mjs',
      'scripts/sync/scheduler/detectie.mjs',
      'scripts/sync/scheduler/opslag.mjs',
      'scripts/sync/scheduler/tempo.mjs',
      'scripts/sync/scheduler/lagen.mjs',
      'scripts/sync/scheduler/taken.mjs',
      'scripts/sync/scheduler/naleving.mjs',
      'scripts/sync/scheduler/monitoring.mjs',
      'scripts/sync/scheduler/cli.mjs',
      'scripts/qa/acceptatie-35.mjs',
    ],
    test: [
      'scripts/qa/test/acceptatie-35.test.mjs',
      'scripts/sync/test/invalidatie.test.mjs',
      'scripts/sync/scheduler/test/herberekening.test.mjs',
      'scripts/sync/scheduler/test/aansluiting.test.mjs',
      'scripts/sync/scheduler/test/naleving.test.mjs',
      'scripts/sync/scheduler/test/monitoring.test.mjs',
      'scripts/sync/scheduler/test/herverwerking.test.mjs',
      'scripts/sync/scheduler/test/detectie.test.mjs',
      'scripts/sync/scheduler/test/frequentie.test.mjs',
      'scripts/sync/scheduler/test/licentiewijziging.test.mjs',
      'scripts/sync/scheduler/test/storingen.test.mjs',
      'scripts/sync/test/actualiteit.test.mjs',
    ],
    review: null,
    review_aanduiding: 'geen apart reviewverslag: `node scripts/qa/acceptatie-35.mjs` is de stand per punt, en scripts/qa/test/acceptatie-35.test.mjs bewaakt dat die meting zelf werkt',
    afhankelijk: ['AUT-01', 'AUT-02'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'GEMETEN OP 2026-12-05 met `node scripts/qa/acceptatie-35.mjs`: DRAAIT 13/13, DRAAIT NIET 0, NIET GEMETEN 0, over vier cycli in een geïsoleerde werkmap uit de gecommitte kopieën en met 0 verzoeken naar buiten per cyclus. Die stand stond eerder op die dag op 10/13 en daarna op 12/13; regel 5 en regel 6 zijn in dezelfde sessie gerepareerd en gemeten (zie hieronder). WAT DRAAIT, elk met zijn eigen getal: incremental updates (cyclus 1 herberekende 3 profielen en sloeg 21 over, cyclus 2 herberekende 0 en sloeg 24 over, cyclus 3 na een mutatie 2); volledige herverwerking (`cli.mjs herverwerk` meldt volledige_herverwerking true en herberekent 3 van de 3 geraakte profielen waar de incrementele ronde er 0 doet); versiebeheer (31 VERSIE_GESTAGEERD, 30 VERSIE_BEVESTIGD, 1 VERSIE_VERWORPEN over 6 taaksleutels); wijzigingsdetectie (dezelfde bytes ONGEWIJZIGD, andere bytes met dezelfde inhoud TECHNISCH_IRRELEVANT, een echte wijziging INHOUDELIJK met 1 nieuw / 1 gewijzigd / 1 verdwenen van 342 entiteiten); licentiewijzigingen (een gewijzigd gebruiksrecht maakt het cyclusoordeel FAIL en laat 1 wachtstand open, een afwezige licentie wordt afgekeurd); bronuitval (2 ophaalpogingen op de kapotte bron, 1 TAAK_MISLUKT, 1 TAAK_HERKANSING, 1 dode letter, oordeel FAIL); verouderde gegevens (`cli.mjs actualiteit` beoordeelt op peildatum 2026-12-05 de 9 LEVERENDE bronnen als 4 ACTUEEL, 3 VEROUDERD, 1 zonder meetdatum en 1 zonder houdbaarheid, naast 16 bronnen die niets leveren); herstelprocedures (een met opzet achtergelaten weesstage is teruggevonden, 1 van 1, journaal HERSTEL_WEESSTAGE 1); frequenties (25 bronnen, grond per bron BELEID 7 / GEMETEN_IN_REGISTER 4 / GEEN_KLOK 14, 0 bronnen zonder grond); en onnodige API-aanroepen (0 verzoeken naar buiten over alle vier cycli van de poort, en in een eigen wegwerpwerkmap een tweede ronde waarin 6 taken OVERGESLAGEN worden met per taak de frequentiegrond erbij). WAT ER OP 5 DECEMBER 2026 IS BIJGEKOMEN, met het gemeten bewijs per regel. CACHE-INVALIDATIE (regel 5) wordt uitgevoerd in plaats van gemeld: `voerHerbouwUit()` in scripts/sync/invalidatie.mjs draait de stappen met `spawnSync`, hasht elk uitvoerbestand VOOR en NA, en meldt MISLUKT wanneer een stap op exitcode 0 eindigt zonder zijn uitvoer te schrijven. Een stap mag draaien op drie eigenschappen van zijn eigen code — elk schrijfdoel bepaalbaar, alle doelen onder `data/`, en stabiel onder herhaling — en de echte keten splitst zich daar precies op: `bouw-routes.mjs` en `vrijgeven-r31.mjs` mogen, `genereer.mjs` en `sitemap.mjs` niet (de eerste schrijft honderden HTML-bestanden naar een tijdens de run berekend pad en ruimt er met `rmSync(p)` ook op; de tweede schrijft in de webwortel, en publiceren blijft een besluit van een mens onder §5). De VERLIESPROEF is gemeten en niet bedacht: de eerste echte run liet `vrijgeven-r31.mjs` de sleutel `vrijgegeven.nieuws` uit data/seo/publicatiebesluit.json verwijderen — dat bestand zegt bij die sleutel zelf dat verwijderen /nieuws terugzet op 404 — waarna de oude bytes zijn teruggezet en de keten daar stopt. GEOGRAFISCHE HERBEREKENING (regel 6): de meetinvoer van een gebiedsprofiel is niet apart bewaard maar AFLEIDBAAR uit de bewaarde velden, en dat is per profiel bewezen doordat de herberekening op de bewaarde `dataversie` uitkomt — 342 van de 342 gemeenteprofielen, in 66 ms, zonder één verzoek naar buiten. Drie van de acht naamafwijkingen worden met de registernaam herberekend; de vijf waarbij de registernaam het onderscheidende achtervoegsel weglaat (\'Laren (NH.)\' → \'Laren\') komen met besluit ACHTERVOEGSEL_BEHOUDEN terug, want een profiel drukt zijn naam af in een klantdocument. §10 BESLIST die naamvraag — \'Behoud geografische achtervoegsels wanneer deze noodzakelijk zijn om ambiguïteit te voorkomen\' — dus die vijf zijn sinds 5 december een AFGEHANDELD besluit en geen openstaande post: `herberekenProfiel()` geeft er `ok: true` met `wijzigt: false` en `naambesluit: ACHTERVOEGSEL_BEHOUDEN`, zodat de herberekening bruikbaar blijft en alleen de naam niet wordt overgenomen. DE GRENS STOND DAARBIJ OP DE INHOUD VAN DE HAAKJES EN DAT WAS EEN GAT: gemeten werden \'Bergen op Zoom\' → \'Bergen\', \'Nuenen, Gerwen en Nederwetten\' → \'Nuenen\' en \'Súdwest-Fryslân\' → \'Sudwest\' alle drie OVERGENOMEN, elk met verlies van een onderscheidend geografisch deel dat §10 juist wil behouden. De grens staat nu op de NAAMDELEN (`naamInkorting()` in lagen.mjs) en die drie worden geweigerd; de drie schrijfwijzeverschillen worden nog steeds overgenomen (besluit OFFICIELE_SCHRIJFWIJZE) en een naam met een deel ERBIJ geldt als hernoeming en wordt ook overgenomen, zodat een herindeling niet wordt tegengehouden. REGEL 11 IS OP 5 DECEMBER 2026 HERLEGD OP §10 EN KOMT DAARMEE OP DRAAIT, met één echt gat dicht en geen herclassificatie van de rest. HET GAT: bron `ibis` droeg een gecommit register van 3.646 bedrijventerreinen in 338 gemeenten (data/bedrijventerreinen/ibis-kenmerken.json, 3,8 MB) dat door `laadTerreinregister()` in scripts/rapport/bedrijventerreinen/index.mjs met `readFileSync` wordt gelezen — die loader draagt een `waarom_terugval` voor het geval het bestand er niet is, dus er valt werkelijk iets om — en had geen taak. Hij stond op GEEN_AFNEMER met de grond \'1 register, maar geen module die ze leest\', en die grond is nagemeten en ONJUIST: de afnemervraag rustte op de veertien rapportagemodules van de graaf en die loader is er geen. Taak `ibis_kenmerken` sluit hem aan met de BESTAANDE validatie `valideerTerreinen` (gemeten: 338 gemeenten, 3.646 terreinen, 2 peiljaren, CC-0, 0 fouten); §1 verbiedt een nieuwe component waar een bestaande volstaat. Daarmee 8 van de 25 bronnen met een taak, over 10 taken. DE §10-STAND PER BRON staat in `scripts/sync/scheduler/naleving.mjs::naleving()` en is drietallig — naleeft / naleeft niet / NIET GEMETEN. Gemeten met `cli.mjs naleving`: 25 van de 25 bronnen in een geldige eindstand, 0 zonder route, 0 onbeoordeeld, 0 zonder grond. Per eindstand: AUTOMATISCH 8 (eigen taak), PER_AANVRAAG 4 (een GEMETEN adapter en geen register van de bron zelf), VIA_AFGELEIDE 1 (cbs_gebiedsindelingen: zijn twee afnemers bereiken hem uitsluitend via data/bewijs/netbeheerders.json, en dat bestand heeft een taak), NIET_SYNCHRONISEREND 11 (geen module, geen adapter en geen dataset lezen ze — §10 noemt een ongebruikte bron uitdrukkelijk niet synchronisatieplichtig) en UITGESCHAKELD_RECHTEN 1 (tennet, \'alle rechten voorbehouden\'). DE AFNEMERVRAAG STAAT IN DIE LAAG VÓÓR DE SLEUTELVRAAG, en dat haalt vier posten van de externe-toegangslijst: ep_online, gsc, kvk en dso_ozon vragen een sleutel die niet in de omgeving staat én dragen volgens de graaf nul modules, nul adapters en nul datasets. Met de sleutelvraag vooraan lezen zij als vier openstaande externe toegangen; §19 wil geen toegangsvraag die niet aantoonbaar noodzakelijk is, en de bindende grond is dat niemand ze leest. De sleutel verdwijnt niet uit het dossier: hij staat per bron in `voorwaarde_bij_afnemer`, de voorwaarde die geldt zodra er wél een afnemer wordt gebouwd. EN DE LAAG IS OP ÉÉN PUNT STRENGER dan de oude regel: een bron waarvan niet gemeten is hoe hij zou worden opgehaald is géén geldige eindstand maar NIET_GEMETEN. Zonder die splitsing las cbs_gebiedsindelingen als in orde met als grond zijn eigen tekst \'hoe hij wordt opgehaald is in deze repository niet gemeten\'. MONITORING, het dertiende van de veertien onderdelen die §10 met naam noemt, had op geen enkele acceptatie een punt — §34 heeft dertien punten en §35 dertien regels, en geen daarvan gaat over monitoring. `scripts/sync/scheduler/monitoring.mjs` geeft nu één gezondheidsoordeel over zes signalen (bronactualiteit, §10-naleving, dode letters, herkansingen, onderbroken cycli, laatste cyclus), elk met ernst, vindplaats en grond, en drietallig: een signaal waarvan het bestand niet bestaat krijgt NIET_GEMETEN en niet nul, want \'0 dode letters\' op een werkboom waarin de scheduler nooit heeft gelopen is GEZOND beweren over een systeem dat nooit heeft gedraaid. Gemeten in deze werkboom: ernst KRITIEK, gezond false, 3 van de 6 signalen gelezen — en dat KRITIEK is een WERKENDE monitoring en geen defect: pdok_locatieserver staat 26 dagen voorbij zijn houdbaarheid en het bronregister zegt bij die bron RAPPORT_VALT_OM. Deze laag is met opzet geen poort; wie haar als releaseblokkade gebruikt, blokkeert op de leeftijd van een bestand. DE VEERTIEN VAN §10, gemeten met `cli.mjs veertien --met-acceptaties`: DRAAIT 14, DRAAIT NIET 0, NIET GEMETEN 0, elk met zijn vindplaats in §34, §35 of de monitoringlaag. TOETSEN op dezelfde dag in deze werkboom: 518/518 over scripts/sync en scripts/sync/scheduler (0 rood, was 489/489 en daarvoor 455/455), waaronder de bundels invalidatie 15/15 (zonder de uitvoering 8/15), herberekening 11/11 (met de OUDE haakjesproef terug 9/11), aansluiting 10/10, naleving 16/16 (met de NIET_GEMETEN-tak terug op een geldige eindstand 13/16) en monitoring 11/11; plus scripts/qa/test/acceptatie-35.test.mjs 19/19. De centrale suite `node scripts/toets.mjs` over 315 bundels: 7125 toetsen, 7120 geslaagd, 0 rood, 5 overgeslagen. GEEN GECOMMIT GEGEVENSBESTAND IS IN DIE RONDE HERSCHREVEN: zowel het schrijven van een herberekend profiel als het uitvoeren van de herbouwketen staat standaard UIT en wordt alleen door de productie-ingang `cli.mjs cyclus` aangezet, dezelfde opzet als `eerbiedigFrequentie`',
  },

  /* =================================================== G · DASHBOARD ===== */
  {
    id: 'DASH-01', herkomst: 'FC §39 + §40', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Integratie in het bestaande beveiligde Vibe-dashboard, geen afzonderlijk publiek beheerscherm',
    acceptatie: 'bestaande autorisatie hergebruikt; een lokale integratieadapter waar de echte omgeving niet toegankelijk is',
    implementatie: ['api/rapport/beheer.js', 'api/rapport/intern-niveaus.js', 'api/server.js', 'scripts/dev-server.mjs', 'beheer/beheer.js', 'beheer/index.html'],
    test: ['api/test/beheer.test.mjs', 'api/test/beheer-naad.test.mjs', 'api/test/intern-niveaus.test.mjs'],
    review: 'uitvoer/reviews-ronde3/00-eindreview.md', review_aanduiding: 'bevinding 1.1',
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'de routes zijn gemount en gemeten op 503 zonder sleutel, 401 met een verkeerde en 200 met de juiste, over TIEN interne paden. sleutelgrendel() staat een keer in beheer.js en wordt door beide servers hergebruikt; app.use(pad, router) neemt de middleware van een ANDERE router op dat pad niet over, en dat gat is gemeten en gedicht. Het SCHERM vraagt /niveaus werkelijk op: 43 toetsen pinnen dat het de velden gebruikt die de route teruggeeft en niets via innerHTML plaatst',
  },
  {
    id: 'DASH-02', herkomst: 'FC §41', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Commercial Intelligence Dashboard voor sales en management, met twaalf ingangen',
    acceptatie: 'duidelijk onderscheid tussen openbare commerciële signalen en echte klantleads',
    implementatie: ['api/rapport/intern-niveaus.js', 'api/rapport/beheer.js', 'api/server.js', 'scripts/dev-server.mjs'],
    test: ['api/test/intern-niveaus.test.mjs'],
    review: null,
    afhankelijk: ['DASH-01', 'COM-01'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'de commerciele keten na de rapportage hangt achter DEZELFDE grendel als de rest van /api/intern/beheer: sleutelgrendel() staat een keer in beheer.js en wordt door beide servers hergebruikt. Tien interne paden geven 401 zonder sleutel en 200 met; het antwoord verraadt de geldige sleutel niet. 38/38 toetsen groen',
  },
  {
    id: 'DASH-03', herkomst: 'FC §42', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Operationeel dashboard met dertien zichtbare grootheden en gecontroleerde handmatige herverwerking',
    acceptatie: 'elke grootheid komt uit een meting, niet uit een aanname',
    implementatie: [
      'api/rapport/beheer.js', 'api/rapport/intern-niveaus.js', 'beheer/beheer.js',
      'beheer/index.html', 'api/rapport/alarm.js',
    ],
    test: [
      'api/test/beheer.test.mjs', 'api/test/intern-niveaus.test.mjs',
      'api/test/beheer-vlaggen-en-synchronisaties.test.mjs',
    ],
    review: null,
    afhankelijk: ['DASH-01', 'AUT-01'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'het overzicht levert wachtrijtoestand met herkansingen-in-de-wacht, p50 en p90 doorlooptijd, rapportages per status, bronoverzicht met aandachtslijst, adapterstanden en de congestietelling per richting en netvlak. Daar is deze ronde de COMMERCIELE KETEN bij gekomen: 8 gesprekstoestanden, de verdeling per toestand en per niveau, 17 gegevenssoorten, per dossier de toestand en het aantal aangeleverde gegevens, en de volledige overgangstabel met per overgang de voorwaarde. Gemeten op de draaiende opstelling: 8 toestanden, 17 gegevenssoorten, 2 eindstanden zonder uitgang. '
      + 'ERBIJ OP 5 DECEMBER 2026 — DE TWEE GROOTHEDEN VAN §42 DIE NERGENS BESTONDEN (G-980d850b). '
      + '"Volgende geplande synchronisatie" stond er al via /synchronisaties; '
      + '"Beveiligingsstatus" bestond ALLEEN als woord in een koptekst, en een naam in een opmerking '
      + 'is geen grootheid. `beveiligingsstatus()` brengt nu zeven posten samen die elk uit een '
      + 'BESTAANDE meting komen — beheersleutel, ondertekening van de rapportagelink, de twee '
      + 'verzendmodi, de publieke en de onleesbare vlaggen, en de bewaartermijnen — achter '
      + 'GET /api/intern/beheer/beveiliging, met een paneel op het scherm. Elke post is DRIETALLIG: '
      + 'een server zonder CRM-adapter staat op NIET GEMETEN en niet op "nee". Er staat geen '
      + 'sleutelWAARDE in het antwoord (§18), alleen aanwezigheid en de naam. Daarnaast toont '
      + 'GET /api/intern/beheer/alarm de monitoringbewakingen met hun grens EN de grond van die '
      + 'grens, want een alarm dat niet afgaat is pas te beoordelen als de grens bekend is. '
      + 'Gedraaid: api/test/beheer-vlaggen-en-synchronisaties.test.mjs 27/27 groen (blok F is de '
      + 'zeven nieuwe) en api/test/alarm.test.mjs 22/22. REGRESSIEPROEF GEDAAN: met de basisversies '
      + 'van api/rapport/beheer.js, beheer/beheer.js en beheer/index.html uit 818ef707 faalden alle '
      + 'zeven F-toetsen (20/27), met de reparatie 27/27. De zwaarste van die zeven is F4: zij zet '
      + 'vier opstellingen neer waarin telkens iets anders werkelijk mis is en eist dat de stand '
      + 'MEEBEWEEGT — een grootheid die altijd GOED zegt, is geen meting',
  },

  /* ==========================================================================
     H · SECURITY — EN HET REVIEWBEWIJS DAT HIER VIJF KEER ONTBRAK
     --------------------------------------------------------------------------
     G-2ba05633: *"reviewbewijs ontbreekt in de matrix voor alle vijf
     Security-requirements."* Nagemeten op 5 december 2026 op deze matrix als
     data: SEC-01 tot en met SEC-05 droegen alle vijf `review: null` zonder
     `review_aanduiding`, terwijl §4 per requirement reviewbewijs eist en §66
     Security als eigen reviewgebied noemt.

     DE REVIEW WAS GEDRAAID. Zij stond alleen nergens aangewezen, en dat is
     erger dan het lijkt: een lezer van deze matrix concludeert dat er geen
     onafhankelijke beoordeling IS. Vijf verwijzingen zijn hieronder
     toegevoegd, en elk is tegen het verslag zelf gelegd in plaats van
     aangenomen:

       SEC-01  21-security.md noemt `scripts/release/secretaudit.mjs` in zijn
               gebiedsregel
       SEC-02  21-security.md noemt `intelligence/ops/geheimenscan.mjs` in zijn
               gebiedsregel; bevinding 4 van reviewbevindingen.md is de
               PEM-poort die niet kon afgaan
       SEC-03  21-security.md meet elke `/api/intern`-route in BEIDE servers
               uit de bron; bevinding 8c is de eigen zwakkere grendel op
               `/api/intern/rapportage/toestand`
       SEC-04  20-privacy.md is de review op §66 privacy/AVG
       SEC-05  00-eindreview.md voert de apexweigering als V8 op onder de drie
               blokkerende voorwaarden — precies de claim die SEC-05 daarna met
               een echte Chrome heeft WEERLEGD

     WAAROM HIER GEEN `review_aanduiding` IN PLAATS VAN EEN `review` STAAT. Die
     sleutel bestaat voor een requirement waar GEEN apart reviewverslag van is;
     voor deze vijf is er wel een. Een aanduiding zou de poort tevreden stellen
     zonder de lezer bij het verslag te brengen.
     ======================================================================== */
  {
    id: 'SEC-01', herkomst: 'FC §43', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Beheersleutel in commit 23def60: blootstelling verifiëren zonder de sleutel te openbaren, rotatie volledig voorbereiden',
    acceptatie: 'geen destructieve historiewijziging; een veilige releasebranch zonder secrets; rotatie als productievoorwaarde wanneer blootstelling vaststaat',
    implementatie: ['scripts/release/secretaudit.mjs', 'scripts/release/releasebranch.mjs', 'scripts/release/historieoordeel.mjs', 'scripts/release/rotatie.mjs'],
    test: ['scripts/release/test/secretaudit.test.mjs', 'scripts/release/test/releasepoorten.test.mjs', 'scripts/release/test/historieoordeel.test.mjs', 'scripts/release/test/rotatie.test.mjs'],
    review: 'uitvoer/reviews-ronde3/21-security.md',
    review_aanduiding: 'gebied 21 — de gebiedsregel noemt scripts/release/secretaudit.mjs',
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'de secretaudit draait vijf vragen en de releasepoort hergebruikt haar. Gemeten: 0 treffers in de werkboom, 1 in de LOKALE historie (commit 23def60), detectieproef GOED. Dat sleutelbestand staat op geen enkele remote tak, is geen voorouder van origin/main en HEAD loopt er ruim tachtig commits op voor: het blokkeert een PUSH en niet deze branch. Historie herschrijven is onomkeerbaar en vraagt een expliciete opdracht',
  },
  {
    id: 'SEC-02', herkomst: 'FC §44', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Secret scanning in lokale controle, CI, releasecontrole, buildartefact en ZIP-generatie, met een synthetische detectieproef',
    acceptatie: 'een synthetisch secret wordt werkelijk gedetecteerd; geen echt secret als fixture',
    implementatie: ['intelligence/ops/geheimenscan.mjs', 'scripts/pakket.mjs', 'scripts/release/secretaudit.mjs', 'scripts/release/herkeuring.mjs'],
    test: ['scripts/release/test/secretaudit.test.mjs', 'scripts/release/test/geheimenscan-detectieproef.test.mjs', 'scripts/release/test/geheimenscan-pem.test.mjs', 'scripts/release/test/herkeuring.test.mjs'],
    review: 'uitvoer/reviews-ronde3/21-security.md',
    review_aanduiding: 'gebied 21 — de gebiedsregel noemt intelligence/ops/geheimenscan.mjs; bevinding 4 van reviewbevindingen.md is de PEM-poort die niet kon afgaan',
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'de detectieproef probeert 8 synthetische vormen en vindt ze alle 8; zij draagt geen echt geheim en raakt geen bestandssysteem. Zij vond twee ECHTE defecten: het Google-patroon miste een sleutel die op een streepje eindigt (exact 35 tekens plus \\b kan niet terugvallen), en twee valse meldingen op .env.voorbeeld en op INTEL_AI_MAX_TOKENS_UIT. 14 toetsen, zes runs achter elkaar groen',
  },
  {
    id: 'SEC-03', herkomst: 'FC §47', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Publieke API-beveiliging op veertien punten, met adversariële tests',
    acceptatie: 'elk punt afzonderlijk negatief getest',
    implementatie: ['api/rapport/index.js', 'api/server.js', 'api/rapport/foutmuur.js'],
    test: ['api/test/sec47-adversarieel.test.mjs', 'api/test/sec47-foutmuur.test.mjs'],
    review: 'uitvoer/reviews-ronde3/21-security.md',
    review_aanduiding: 'gebied 21 — meet elke /api/intern-route in BEIDE servers uit de bron; bevinding 8c van reviewbevindingen.md is de eigen zwakkere grendel op /api/intern/rapportage/toestand',
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'ALLE VEERTIEN PUNTEN VAN PARAGRAAF 47 DRAGEN EEN NEGATIEVE PROEF, gemeten op 5 december 2026: api/test/sec47-adversarieel.test.mjs geeft 42/42 groen tegen een ECHT gestarte api/server.js, en zijn laatste suite leest de veertien punten uit paragraaf 47 van de opdracht zelf en eist per punt minstens één proef — een matrix met zijn eigen noemer kan niet rood worden. TWEE BEWERINGEN IN HET VORIGE BEWIJSVELD ZIJN WEERLEGD. (1) "Van de veertien punten zijn er vijf getest, de overige negen niet": nagemeten, alle veertien staan gedekt en de dekkingstoets is groen. (2) "/api/intern/rapportage/toestand draagt een EIGEN zwakkere grendel en dat is NIET gerepareerd": nagemeten op de code, die route hangt achter de gedeelde sleutelgrendel() (api/server.js) en reviewbevindingen.md noemt haar bij de HERSTELDE bevindingen, nummer 8c. Zonder sleutel 401, met een foute sleutel van de juiste lengte 401, met de juiste 200. WAT WEL OPEN STOND EN NU DICHT IS, gevonden door adversarieel te meten in plaats van het bewijsveld te lezen: GET /r/%ZZ gaf op de productieserver HTTP 400 met de HTML-foutpagina van express erin — URIError uit decode_param, met een volledige stacktrace, de gebruikersnaam van de machine en het pad naar api/node_modules/express. Zonder sleutel, zonder handtekening, zonder bestaand rapport-id. Hetzelfde op /r/%ZZ/inzage en /r/%ZZ/gegeven, en een geldig ondertekend id dat de vorm van geldigId() niet haalt gaf 500 met het pad van opslag.js. Oorzaak: de twee bestaande foutafhandelaars zitten te diep (een op de router van /api/public/site, een VOOR alle routes bij express.json()), en scripts/dev-server.mjs droeg het vangnet wel en api/server.js niet. Gerepareerd met api/rapport/foutmuur.js, één muur die beide servers inhangen. api/test/sec47-foutmuur.test.mjs: 26/26 groen met de reparatie, 15/26 zonder (11 rood). De eerste suite meet de KOPPELING — twee express-apps die alleen verschillen in de vraag of de muur is ingehangen, met per geval een andere eis.'
  },
  {
    id: 'SEC-04', herkomst: 'FC §46 + FA §22', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Privacy en AVG: elf technische voorzieningen plus conceptbeleid met configureerbare bewaartermijnen',
    acceptatie: 'geen definitieve juridische besluiten; uitsluitend synthetische klantgegevens in tests',
    implementatie: [
      'scripts/qa/privacy/', 'api/rapport/uploads.js', 'api/rapport/opslag.js', 'api/server.js',
      /* §22 VAN DE FINAL ACTIVATION ORDER — de verwijdering moest de twee
         adapters nog bereiken, en de dekkingstabel was verouderd. */
      'api/adapters/mail.js', 'api/adapters/crm.js',
      'docs/strategisch-dossier/privacy-en-bewaartermijnen.md',
    ],
    test: [
      'scripts/qa/privacy/test/bewaarbeleid.test.mjs', 'scripts/qa/privacy/test/keten-privacy.test.mjs',
      'api/test/sec46-uploads.test.mjs', 'api/test/privacy-doelbinding-en-inzage.test.mjs',
      'scripts/qa/privacy/test/sleutelafdruk-leest-code.test.mjs',
      'api/adapters/test/afleverstatus-en-vergeten.test.mjs',
    ],
    /* HET REVIEWBEWIJS IS BEHOUDEN. De andere kant van deze samenvoeging zette
       `review: null`, en dat zou een bestaand onafhankelijk verslag uit de matrix
       hebben laten vallen — precies wat matrix.test.mjs bewaakt met "een
       reviewverwijzing wijst naar een bestand dat BESTAAT". De nieuwe
       implementatie- en testpaden van §22 zijn overgenomen, de review is dat ook. */
    review: 'uitvoer/reviews-ronde3/20-privacy.md',
    review_aanduiding: 'gebied 20 — de onafhankelijke review op §66 privacy/AVG, met de opdracht de implementatie te laten falen en niet samen te vatten',
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'ELF VAN DE ELF VOORZIENINGEN VAN §46 BESTAAN, nagemeten op 5 december 2026. HET VORIGE BEWIJSVELD NOEMDE DRIE GATEN; TWEE VAN DE DRIE WAREN AL GEDICHT. (1) GEGEVENSINZAGE bestaat: GET /r/:id/inzage in api/server.js geeft per bewaard veld de waarde plus het doel, de twee termijnen en met zoveel woorden wat er NIET is bewaard, achter dezelfde ondertekende verwijzing als de PDF; api/test/privacy-doelbinding-en-inzage.test.mjs 36/36 groen. (2) PSEUDONIMISERING bestaat EN is aangesloten: api/rapport/index.js:323 roept noteerAanvragerSleutel() aan op de enige plek waar het e-mailadres nog in handen is — direct na maakAan(), want schoonAanvraag() laat het adres daarna vallen — en schrijft aanvrager_sleutel plus sleutel uit dezelfde ene HMAC-berekening, zodat opzoeken en verwijderen niet uiteen kunnen lopen; api/test/aanvragersleutel-bij-aanmaken.test.mjs is groen. (3) VEILIGE DOCUMENTUPLOADS ontbrak werkelijk, en is deze ronde gebouwd. Gemeten gat vooraf: geen multipart-ontleder, geen multer, geen req.files, en dossier.uploads werd op [] gezet met NUL schrijvers over api/ en scripts/; scripts/rapport/niveaus.mjs keurde alleen de metadata die de aanroeper MELDDE en schreef zelf op dat het inlezen "op één plek hoort te staan — in de route". Die plek bestaat nu: api/rapport/uploads.js keurt zeven grenzen (prototypeloze witte lijst van soorten, de BYTES moeten bij de beweerde soort passen met een echte UTF-8 heen-en-terugvergelijking, de clientnaam wordt nooit een pad, een byteplafond uit grensUitOmgeving(), een aantalplafond, nul bytes is geen bestand, en regels: null is NIET GEMETEN tegenover 0 is geteld), api/rapport/opslag.js bewaart in de rapportagemap met rechten 0600 zodat verwijder() en ruimVerlopenOp() de documenten MEENEMEN, en api/rapport/index.js draagt POST/GET /r/:id/upload achter de ondertekende verwijzing met een tempogrens op POGINGEN. De inzage noemt de documenten; zonder die rubriek is de inzage onvolledig zodra er uploads bestaan. BEWIJS: api/test/sec46-uploads.test.mjs 36/36 groen, met twee tegenproeven — bytecontrole uit geeft 33/36, en de uploadmap NAAST de rapportagemap geeft 31/36 met beide bewaarbeleidkoppelingen rood. Plus de bestaande 3 privacytoetsbestanden met 93 toetsen over bewaartermijn, verval en nul externe verzoeken. HET CONCEPTBELEID BLIJFT EEN DIRECTIEBESLUIT: het staat als V11 in docs/RELEASE-VOORWAARDEN.md en §46 verbiedt een definitief juridisch besluit namens de directie. '
      + 'RONDE §22 OP 5 DECEMBER 2026 (pakket crm-email-avg) — DRIE GEMETEN DEFECTEN IN DEZE LAAG ZELF, ALLE DRIE GEDICHT. '
      + '(1) DE VERWIJDERING KON DE ADAPTERS NIET BEREIKEN. `verwijderAanvrager()` spliceerde `mail.verzonden` en `crm.geregistreerd` van BUITEN — de getters geven de levende array terug — en schreef dat zelf op als naad: "mail.js en crm.js horen een eigen vergeet(email) te krijgen". Die twee bestaan nu: `mail.vergeetOntvanger({email, naalden})` raakt `verzonden` EN het afleverboek van §21, dat van buiten helemaal niet te bereiken is; `crm.vergeetAanvrager({email, naalden})` zoekt de rapportages van één PERSOON op en haalt ze via `vergeet()` uit elke plek van de adapter, dus ook uit `statussen`, `leadIds` en de idempotentiegrendel in de closure. De oude splice-weg blijft als TERUGVAL staan voor een adapter die deze functies niet kent, met `via` in de uitkomst zodat te zien is welke weg is gelopen. '
      + '(2) EEN VOLLEDIGE VERWIJDERING LAS ALS ONVOLLEDIG. Stap 7 van `verwijderAanvrager()` meldde per doel de naad "crm.js heeft geen vergeet(rapport_id); de Map zit in een closure" — en die functie bestond al. Gevolg: `uitkomst` was ONVOLLEDIG op een opslag die leeg was, en dat is een onjuiste mededeling over een AVG-verzoek, want dit veld is wat een verwerkingsregister en een antwoord aan een betrokkene eruit lezen. De bestaande toets pinde die uitkomst vast MÉT de instructie "zodra die er is, hoort hier VOLLEDIG te staan en MOET deze toets omvallen"; zij is omgevallen en omgezet. De dekking per bewaarplek is nu een MEETHAAK (`dekking({adapters})`, drietallig: true/false/null voor NIET GEMETEN) in plaats van een vaststelling die verjaart. Gemeten met de echte adapters: drie van de tien plekken gingen van OPEN naar GEDEKT; de zeven andere staan onverkort, waarvan twee extern (`LEAD_EINDPUNT`, Resend). '
      + '(3) DE SLEUTELAFDRUKPOORT LAS ZIJN EIGEN TOELICHTING. `toetsSleutelAfdruk({wortel})` stond op ok:false met één treffer: regel 225 van scripts/dev-server.mjs — een regel IN het blokcommentaar dat de oude fout beschrijft, terwijl de afdrukregel daar al de AANWEZIGHEID afdrukt. Een valse bevinding is duurder dan een gemiste: wie hem drie keer ziet, kijkt de vierde keer niet meer. De poort slaat commentaar nu over MET behoud van het regelnummer — `zonderCommentaar()` kon hier niet, want die vervangt een blok door één spatie en laat elk regelnummer erna opschuiven, en `zonderTekenreeksen()` ook niet, want het argument van een console.log IS een tekenreeks. Zij telt wat zij overslaat (`commentaarregels`), zodat een blok dat te veel wegneemt opvalt in plaats van de meting stil leeg te maken. De toets die de valse bevinding als verwachte uitkomst vastlegde, is omgezet. '
      + 'HET COMPACTE PRIVACY- EN BEWAARTERMIJNVOORSTEL dat §22 vraagt, staat in docs/strategisch-dossier/privacy-en-bewaartermijnen.md: per regel de GEMETEN technische stand en het VOORSTEL apart, met vier handelingen die een mens vragen (termijn vaststellen, verwerkersafspraken, RAPPORT_PERSOONSSLEUTEL zetten, de Resend-webhook aansluiten). Het stelt niets vast — §22 verbiedt een onbevoegd juridisch besluit. '
      + 'TOETSEN NA DEZE RONDE: scripts/qa/privacy/test 104/104 (waarvan 9 nieuw in sleutelafdruk-leest-code.test.mjs, op bronnen die die toets zelf aanlevert zodat geen haak aan een regelnummer in een echt bestand hangt), api/adapters/test 201/201. REGRESSIEBEWIJS: met de basisversie van bewaarbeleid.mjs gaan 3 van de 9 nieuwe haken rood en valt keten-privacy.test.mjs om op de VOLLEDIG/ONVOLLEDIG-uitspraak.',
  },
  {
    id: 'SEC-05', herkomst: 'FC §48 + GEMETEN', prioriteit: PRIORITEIT.P0,
    /* De beschrijving stond hier als "De productie-apex weigert echte
       browsers". Die bewering is op 3 december 2026 met een echte Chrome
       nagemeten en WEERLEGD; wat overbleef was een defect in het
       meetinstrument. De eis is daarom herschreven naar wat zij werkelijk
       moest afdekken: weten wat de apex doet, en dat met het juiste
       instrument meten. */
    beschrijving: 'Het gedrag van de productie-apex read-only vaststellen met een instrument dat een bezoeker nabootst, en de herstelconfiguratie voorbereiden',
    acceptatie: 'geen DNS- of hostingwijziging uitgevoerd; het bezoekersgedrag met een echte browser gemeten; voorgestelde wijziging met controle en terugval opgeschreven',
    implementatie: ['docs/RELEASE-VOORWAARDEN.md', 'scripts/seo/qa-host.mjs', 'scripts/seo/lib/echte-browser.mjs'],
    test: ['scripts/seo/test/hostregels.test.mjs', 'scripts/seo/test/qa-host-conclusie.test.mjs'],
    review: 'uitvoer/reviews-ronde3/00-eindreview.md',
    review_aanduiding: 'de eindreview voert de apexweigering als V8 op onder de drie blokkerende voorwaarden voor productiegereedheid — precies de claim die dit requirement daarna met een echte Chrome heeft WEERLEGD. Het reviewbewijs wijst hier dus naar een bevinding die is omgekeerd, en dat is wat er hoort te staan',
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'WEERLEGD met een echte Chrome via CDP: https://vibeenergy.nl/ geeft 301 (nginx) naar https://www.vibeenergy.nl/ en daar 200 (railway-hikari). Een bezoeker komt dus binnen. De 403/400 treft alleen fetch met een gespoofde volledige browser-UA — een botfilter bij de hoster; volledige browserkoppen hielpen niet, een UA van 117 tekens kreeg 301, dus geen versie- of lengtegrens. Read-only vastgesteld: A 213.249.67.37, NS nsn1/nsn2.mijndomein.nl, reverse server027.mijndomeinhosting.nl, eigen Lets Encrypt CN=vibeenergy.nl notAfter 24 jan 2027, tegenover CNAME 5x4susef.up.railway.app op www. qa-host.mjs is verbouwd: de UA-matrix schrijft niet meer in de bevindingen, sectie 5 meet met een echte browser en draagt het oordeel, zonder browser is het NIET GEMETEN, en nul antwoorden is een mislukte meting en geen weigering. EINDOORDEEL HOST = PASS. 9 toetsen in qa-host-conclusie.test.mjs pinnen dat vast. Overgebleven aanbeveling (niet blokkerend): apex naar Railway, DNS-wijziging dus niet uitgevoerd',
  },
  {
    /* ========================================================================
       §45 NOEMT ZICHZELF IN DE CODE EN STOND NIET IN DEZE MATRIX.
       ------------------------------------------------------------------------
       `scripts/release/classificatie.mjs` draagt §45 in zijn eigen kop en
       leest de negen categorieën UIT de opdracht in plaats van ze te
       herhalen; `scripts/release/schonebranch.mjs` bouwt de voorbereide
       scheiding. Beide poorten stonden groen, en toch meldde
       `scripts/release/paragraafdekking.mjs` §45 op ONTBREEKT: er was geen
       requirement-id, geen acceptatiecriterium en geen status.

       WAAROM DE STATUS GEDEELTELIJK IS EN NIET LOKAAL_OPERATIONEEL, en dit is
       een meting en geen voorzichtigheid. Van de vijf regels die §45 stelt
       zijn er vier gemeten en gehaald. De vijfde — *"Gebruik bestaande
       private infrastructuur wanneer beschikbaar en toegestaan"* — is in deze
       werkboom NERGENS gemeten: de zin komt in geen enkel ander bestand dan
       de opdracht voor, en of er zo'n bestemming bestaat en mag worden
       gebruikt, is geen uitkomst die hier te meten valt. Een criterium
       waarvan de vervulling niet is gemeten, mag geen groene status dragen.
       De grond staat met die meting in
       `docs/strategisch-dossier/gedeeltelijk.mjs`. */
    id: 'SEC-06', herkomst: 'FC §45', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Repositorybeveiliging: elk gevolgd bestand beoordeeld over de negen categorieën, met een voorbereide veilige scheiding',
    acceptatie: 'elk onderdeel is beoordeeld op geschiktheid voor de publieke website-repository, met onderscheid over de negen genoemde categorieën; een veilige scheiding is VOORBEREID en niet uitgevoerd; bestaande private infrastructuur gebruikt wanneer beschikbaar en toegestaan; geen vertrouwelijke gegevens gepusht',
    implementatie: ['scripts/release/classificatie.mjs', 'scripts/release/schonebranch.mjs'],
    test: ['scripts/release/test/classificatie.test.mjs', 'scripts/release/test/schonebranch.test.mjs'],
    review: null,
    review_aanduiding: 'geen apart reviewverslag: twee eigen standen — `node scripts/release/classificatie.mjs` en `node scripts/release/schonebranch.mjs` — elk met een toetsbestand ernaast',
    afhankelijk: ['SEC-01'], status: STATUS.GEDEELTELIJK,
    bewijs: 'GEMETEN OP 2026-12-05 in deze werkboom. `node scripts/release/classificatie.mjs` geeft UITSLAG = CLASSIFICATIE VOLLEDIG: 2.980 gevolgde bestanden, 9 categorieën gelezen UIT §45 van de opdracht, elk bestand in precies één categorie, 0 ongeclassificeerd en 0 dode regels. 673 bestanden zijn niet geschikt voor een publieke repository en toch gevolgd; 40 daarvan staan al op origin/main en dat zijn alle veertig ontwerp- en SEO-documenten onder docs/ (categorie Interne onderzoeksdossiers via de terugvalregel `^docs/`), geen sleutel en geen prijsconfiguratie. `node scripts/release/schonebranch.mjs` geeft EINDOORDEEL = SCHONE BOOM GEBOUWD EN GEKEURD op basis 4e435ead: 2.307 toegelaten, 673 niet meegegaan, 0 onbeoordeeld, en zes controles op GOED — elk geweigerd bestand afwezig, elk toegelaten bestand aanwezig, niets onbeoordeeld, twee eerdere commits GEEN_VOOROUDER, nul ouders (het is een WORTELcommit, dus de 40 al gepushte bestanden zitten ook niet in de historie ervan) en 0 lokale machinepaden over 2.307 bestanden. ER IS GEEN TAK GEMAAKT, niets gepusht en niets gemerged: het script drukt het commando voor de directie af. WAT NIET IS GEMETEN EN DAAROM OPENSTAAT: of er een bestaande private bestemming beschikbaar en toegestaan is — de zin uit §45 komt buiten de opdrachttekst in geen enkel bestand van deze werkboom voor. TOETSEN: scripts/release/test/classificatie.test.mjs 18/18 en scripts/release/test/schonebranch.test.mjs 10/10',
  },
  {
    id: 'SEC-07', herkomst: 'FA §17', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Eén gecontroleerde releasebron, zonder enige terugval op de ontwikkelingshistorie, en geen tegenstrijdige release-instructie in de operationele documentatie',
    acceptatie: 'de activeringsprocedure stelt de releasebron vast langs precies twee wegen en kent HEAD niet als kandidaat; een mislukte opgave levert GEEN bron op in plaats van een vervanging; per bron wordt gemeten of hij een wortelcommit is, of de verboden commits geen voorouder zijn en of alle definitieve wijzigingen erin zitten; de operationele documentatie noemt één bron',
    implementatie: [
      'scripts/activeringsgrenzen.mjs',
      'scripts/release/schonebranch.mjs',
      'docs/strategisch-dossier/releaseplan.md',
      'docs/RELEASE-VOORWAARDEN.md',
    ],
    test: ['scripts/test/activeringsgrenzen.test.mjs'],
    review: null,
    review_aanduiding: 'geen apart reviewverslag: `node scripts/activeer.mjs` drukt de vastgestelde bron, zijn keuring en zijn drift af als stap 4',
    afhankelijk: ['SEC-06'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'GEMETEN OP 2026-12-05. DE TEGENSTRIJDIGHEID IS GEMETEN EN WEGGEHAALD: scripts/release/releasebranch.mjs drukte `git switch -c release/vibe-acquisition-<datum> <HEAD-sha>` af met een `git push origin HEAD` eronder, terwijl docs/RELEASE-VOORWAARDEN.md in dezelfde boom letterlijk zegt dat een git switch -c vanaf HEAD de commits 23def60 (V7, een beheersleutel) en 1a48485 (V12, 26 pandadressen) WEL meeneemt omdat zij voorouders zijn. Die regel is vervangen door een verwijzing naar de ene bron; docs/strategisch-dossier/releaseplan.md draagt nu een paragraaf De releasebron met één bron in plaats van de oude paragraaf De branch, en weg 2 van V12 (de historie herschrijven) staat als INGETROKKEN. DE PROCEDURE KENT HEAD NIET ALS KANDIDAAT: bepaalReleasebron() heeft twee wegen — GENOEMD (gekeurd, bij afkeuring geweigerd en niet vervangen) en GEBOUWD (de wortelcommit uit schonebranch.mjs) — en levert bij elke mislukking bron null, sha null en boom null op, met de grond erbij. Gemeten over vier weigeringswegen: in geen van de vier komt er een sha uit, en de nagebootste git ziet geen enkele aanroep met HEAD erin. DRIE CONTROLES MET DRIE STANDEN: wortelcommit zonder ouder, verboden commit geen voorouder, niet-lege boom — en een verboden commit die niet in de kloon staat levert NIET GEMETEN op, wat de goedkeuring ONTHOUDT in plaats van haar te geven. DE DRIFT IS GEMETEN EN LEVERDE EEN BEVINDING: de eerder gemelde schone wortelcommit 0219f2c2 (zelf een wortelcommit, gebouwd uit basis 246e4f10 met 2283 bestanden) verschilt 103 paden van een bouw op de definitieve commit a536e1c1 — hij mist dus geaccepteerd werk, waaronder aanvraag/, api/rapport/aanvraag.js en api/rapport/opslag.js. Een procedure die hem blind had gebruikt, had een release gemaakt zonder die wijzigingen. EEN VASTGEPINDE RELEASE-SHA WERKT NIET, en dat is dezelfde meting van de andere kant: twee bouwen van dezelfde werkboom gaven dezelfde boom 70051918 en twee verschillende commits, omdat git commit-tree de klok meeneemt. De identiteit van de bron is daarom zijn boomhash. TOETSEN: scripts/test/activeringsgrenzen.test.mjs 23/23. REGRESSIEBEWIJS: met de HEAD-terugval ingebracht in bepaalReleasebron() gingen 2 van de 23 toetsen rood (21 pass, 2 fail); teruggezet weer 23/23',
  },

  /* ============================================ I · EXTERNE INTEGRATIES == */
  {
    id: 'INT-01', herkomst: 'FC §50 + FA §20', prioriteit: PRIORITEIT.P1,
    beschrijving: 'CRM-integratie maximaal gereed over dertien functies, met geïsoleerde adapter',
    acceptatie: 'geen live records; gecontroleerde echte acceptatie voorbereid met leescontrole, opruiming en onderdrukte notificaties',
    implementatie: ['api/adapters/crm.js', 'api/rapport/leadmapping.js', 'api/rapport/opvolging.js', 'api/rapport/opvolgronde.js'],
    test: [
      'api/test/rapportketen.test.mjs', 'api/test/crm-naad.test.mjs',
      'api/adapters/test/afleverstatus-en-vergeten.test.mjs', 'api/test/opvolgronde.test.mjs',
    ],
    review: null,
    afhankelijk: ['COM-01'], status: STATUS.MET_TESTADAPTER,
    bewijs: 'api/adapters/crm.js registreert leads met herkomst per veld; rapportketen.test.mjs meet dat de lead op RAPPORTAGE_AANGEVRAAGD staat en geen fasen overslaat. CRM_MODUS=live is nooit gezet, dus 0 echte records. '
      + 'HERMETEN OP 5 DECEMBER 2026 (§20, pakket crm-email-avg) EN HET OUDE BEWIJSVELD WAS VEROUDERD: er stond "Van de 12 functies van §50 ontbreken businesscase, offerte en medewerkertoewijzing". Gemeten op het verzoeklichaam van `naarVerzoek()` met een gevuld dossier dragen alle drie WEL: `businesscase`, `offerte`, `toegewezen_aan` en `vervolgactie` staan in `metadata.dossier`. De dertien functies die §20 noemt zijn daarmee alle dertien aanwijsbaar: leadcreatie en deduplicatie (`registreer()` met `bevestigdPerSleutel` als idempotentiegrendel), rapportagekoppeling (`rapport_id`, `rapportnummer`), zoekintentie (`rapportagetype` en de as `klantintentie` uit `intentieVan()`), attributie (`herkomst_url`, `campagne`, `herkomst_route`), Opportunity en Commercial Intelligence (`signalen`, `assen`), medewerkertoewijzing, aanvullende gegevens (de zeventien soorten uit `GEGEVENSSOORTEN`), businesscase, offertevoorbereiding, commerciële status (`zetStatus()` met doorgifte) en vervolgacties. '
      + 'DE GECONTROLEERDE EXTERNE INTEGRATIETEST die §20 vraagt, bestaat als `acceptatieproef()`: vier stappen (registreren, leescontrole, statusdoorgifte, opruimen), met `onderdruk_notificaties: true`, een WEIGERING in livemodus zonder benoemde opdracht, en een expliciet voorbehoud dat de ontvangende kant ONGEMETEN is. '
      + 'GEREPAREERD IN DEZE RONDE (G-99a36e74): de leadstand bewoog in de productiestand NERGENS. In actie RAPPORTAGE_VERSTREKKING woog `nietAls` eerst de ONTVANGER en dan `geleverd`, en in de productiestand is er geen contact omdat `schoonAanvraag()` het e-mailadres bij het aanmaken weghaalt — dus bleef ELKE geleverde lead op RAPPORTAGE_AANGEVRAAGD staan en waren de fasen van de acties 2, 6 en 8 onbereikbaar. Nu weegt `geleverd` eerst: het bezwaar geldt tegen de MAILPOOT en niet tegen de twee leadfasen. De keerzijde is mee gebouwd: `voerUit()` weigert vóór de boeking wanneer de CRM-poot de enige is die draait en de adapter die lead niet kent, zodat de aanleiding niet wordt opgebruikt. REGRESSIEBEWIJS: oude volgorde terug = 49/51 in crm-naad.test.mjs, teruggezet 51/51. '
      + 'EN DE OPVOLGING HEEFT EEN AANJAGER (G-d9b84a50): `api/rapport/opvolgronde.js` loopt langs de GEREDE rapportages en roept de bestaande motor aan; `maakRapportRoutes()` registreert hem op een eigen interval (OPVOLGING_RONDE_MS, standaard 15 minuten). Gemeten: één ronde brengt de lead van fase 0 naar RAPPORTAGE_GELEVERD, een tweede ronde biedt niets opnieuw aan. '
      + '§22 ERBIJ: `vergeetAanvrager({email, naalden})` haalt één PERSOON uit elke plek van de adapter — ook uit `statussen`, `leadIds` en de idempotentiegrendel, die in de closure zitten. Gemeten: beide rapportages van A weg, die van B ongemoeid. '
      + 'TOETSEN: api/test/crm-naad.test.mjs 51/51, api/adapters/test 201 haken in vier bestanden, api/test/opvolgronde.test.mjs 12/12. WAT EXTERN BLIJFT: er is geen toegang tot `dashboard.vibeenergy.nl`, dus is de ontvangende kant van elke uitspraak hier ONGEMETEN',
  },
  {
    id: 'INT-02', herkomst: 'FC §51 + FA §21', prioriteit: PRIORITEIT.P1,
    beschrijving: 'E-mailarchitectuur over tien functies in een geïsoleerde omgeving',
    acceptatie: 'geen echte e-mails; de productieprovider volledig configureerbaar',
    implementatie: ['api/adapters/mail.js', 'api/rapport/opvolging.js', 'api/rapport/opvolgronde.js', 'api/rapport/beheer.js'],
    test: [
      'api/test/api.test.mjs', 'api/test/rapportketen.test.mjs',
      'api/adapters/test/afleverstatus-en-vergeten.test.mjs', 'api/test/opvolgronde.test.mjs',
    ],
    review: null,
    afhankelijk: [], status: STATUS.MET_TESTADAPTER,
    bewijs: 'de mailadapter legt berichten vast en verstuurt niets; de ketentoets meet dat de mail een verlopende link draagt en geen bijlage. '
      + 'HERMETEN EN GEBOUWD OP 5 DECEMBER 2026 (§21, pakket crm-email-avg). ZEVEN VAN DE TIEN FUNCTIES STONDEN ER AL: rapportageverstrekking (`stuurRapportage`), beveiligde rapportagelinks (de link verloopt en de PDF gaat niet mee), ontvangstbevestiging en aanvullende gegevensaanvragen (twee van de negen sjablonen in api/rapport/opvolging.js), interne notificaties (`stuurSales`), commerciële opvolging (`stuurOpvolging`) en foutafhandeling. '
      + 'DRIE NIET, en dat is gemeten en niet aangenomen: een grep op `aflever`, `bezorg`, `herkans`, `retry` en `webhook` over api/adapters/ gaf NUL treffers, en de enige monitoring was `adapterstand()` in api/rapport/beheer.js — die de MODUS en de LENGTE van `verzonden` afdrukt. Een mislukte rapportagemail verdween in een `{ok:false}` die niemand opnieuw aanbood en nergens werd geteld: de aanvrager kreeg zijn rapportage niet en geen enkel scherm wist dat. '
      + 'AFLEVERSTATUS: elk aangeboden bericht heeft een regel in het afleverboek met zijn stand, zijn foutklasse, zijn pogingen en de identificatie van de dienst. `bezorging.gemeten` is `null` — NIET GEMETEN — en nooit `true`: Resend antwoordt bij ACCEPTATIE, en bezorging komt via een webhook die hier niet bestaat. RETRIES: `herkans()` en `herkansAlles()` bieden alleen TIJDELIJKE mislukkingen opnieuw aan, met DEZELFDE idempotentiesleutel zodat de dienst zelf ontdubbelt, niet binnen `MAIL_HERKANSWACHT_MS` en niet boven `MAIL_POGINGEN`. Een DEFINITIEVE weigering (een geweigerd adres, een 403) wordt nooit herkanst, ook niet met een benoemde opdracht; een ONBEKENDE mislukking niet automatisch, maar wel met `ondanks: <naam>`. MONITORING: `afleverstand()` geeft de verdeling per stand, de backlog, de uitgeputte regels, de oudste onopgeloste en het aantal verdrongen ONOPGELOSTE regels — een geheugengrens die stil gegevens verliest is geen grens. `adapterstand()` in beheer.js geeft hem door aan het dashboard; een adapter zonder `afleverstand()` levert `null` en dat leest als NIET GEMETEN en niet als nul problemen. '
      + 'DATAMINIMALISATIE IN DEZELFDE LAAG (§22): een GEACCEPTEERDE of DEFINITIEF MISLUKTE regel laat de ontvanger en het bericht vallen, want er komt geen poging meer. Meetbaar via `met_persoonsgegeven`, en de keerzijde is ook gemeten: een regel die nog een poging kan krijgen, HOUDT de ontvanger — anders is er niets om opnieuw aan te bieden en is "retries" een etiket. `vergeetOntvanger({email, naalden})` haalt één persoon uit `verzonden` EN uit het afleverboek; de afleverregel blijft bestaan zonder adres, zodat een AVG-verzoek de monitoring niet laat krimpen. '
      + 'DE GRENZEN KOMEN UIT DE BESTAANDE LEZER `grensUitOmgeving()` en niet uit `Number(process.env.X || n)`; een onleesbare waarde valt terug op de standaard en zet de grens niet uit. '
      + 'TOETSEN: api/adapters/test/afleverstatus-en-vergeten.test.mjs 31/31 over de drie foutklassen, de wachttijd, de pogingengrens, de verdringingsorde en de verwijdering per persoon. REGRESSIEBEWIJS: op de adapters van basis 818ef707 laadt dat bestand niet — "The requested module \'../mail.js\' does not provide an export named \'AFLEVERSTAND\'". WAT EXTERN BLIJFT: `RESEND_API_KEY` is niet gezet en er is geen webhook-eindpunt, dus is bezorging structureel NIET GEMETEN tot de directie die twee dingen regelt',
  },
  {
    id: 'INT-03', herkomst: 'FC §52', prioriteit: PRIORITEIT.P2,
    beschrijving: 'EP-Online tot aan de ontbrekende externe toegang',
    acceptatie: 'geen onbevestigde energielabels in een document',
    implementatie: [
      'scripts/rapport/bronnen.mjs',
      /* DE LOKALE ADAPTER IS ER SINDS 6 DECEMBER 2026 (G-13e0d5a5). Tot die dag
         droeg `integratiebeheer.mjs` `adapter: null` en bestonden van de tien
         punten van §52 alleen de licentiepoort en het voorbehoudblok. */
      'scripts/rapport/adapters/ep-online.mjs',
      'scripts/rapport/integratiebeheer.mjs',
      'scripts/rapport/engine.mjs',
    ],
    test: [
      'scripts/rapport/test/licentiepoort.test.mjs',
      'scripts/rapport/test/ep-online.test.mjs',
    ],
    review: null,
    /* DE STATUS GAAT VAN WACHT_OP_ACTIVERING NAAR MET_TESTADAPTER en niet naar
       LOKAAL_OPERATIONEEL. Dat onderscheid is de hele eerlijkheid van deze
       regel: de tien punten van §52 zijn gebouwd en met testantwoorden gemeten,
       maar er is geen enkel ECHT labelantwoord geweest — zonder sleutel geeft
       de labelroute HTTP 401. `maakEpOnlineAdapter()` bouwt zijn rijen uit
       `VERWACHTE_VORM`, de veldnamen die uit het swaggerdocument zijn gelezen,
       juist zodat een toets niet groen kan worden op een zelfbedachte vorm. */
    afhankelijk: [], status: STATUS.MET_TESTADAPTER,
    bewijs: 'de lokale adapter bestaat en draagt alle tien punten van §52, met DEKKING_52 als '
      + 'meetpunt waarin elke post naar een bestaande functie wijst. GEMETEN OP 6 DECEMBER 2026 '
      + 'met drie verzoeken en ZONDER sleutel: GET public.ep-online.nl/swagger/v5/swagger.json '
      + 'HTTP 200 (27.451 B, OpenAPI 3.0.4, v5, vijf routes, PandEnergielabelV5 met 41 velden), '
      + 'GET /api/v5/Ping HTTP 200 "Pong" — de dienst is dus bereikbaar zonder sleutel — en '
      + 'GET /api/v5/PandEnergielabel/AdresseerbaarObject/<16 cijfers> HTTP 401 met "Valid API key '
      + 'required to access this resource." De host in het register is daarop gecorrigeerd: '
      + 'apikey.ep-online.nl is de aanvraagpagina, public.ep-online.nl is de API. '
      + 'GEEN ONBEVESTIGDE LABELS, met vier weigeringen die elk een eigen toets hebben: een '
      + 'labelklasse die geen labelklasse is (het schema geeft Energieklasse als VRIJE TEKST, '
      + 'gemeten), een registratie op basis van een referentiegebouw, een verlopen label, en een '
      + 'registratie die bij een ander verblijfsobject hoort — een pandlabel bevestigt geen enkel '
      + 'verblijfsobject binnen dat pand. De licentiepoort staat VÓÓR de opvraging: '
      + 'RECHTEN.ep_online.klantrapport is false, dus een klantrapport krijgt GEWEIGERD en de '
      + 'adapter wordt nul keer aangeroepen — dat laatste is wat de toets meet. '
      + '41/41 toetsen groen; met de licentiepoort en de referentiegebouwweigering tijdelijk uit '
      + '38/41. WAT EXTERN BLIJFT: de sleutel RAPPORT_EP_ONLINE_SLEUTEL en de afzonderlijke '
      + 'RVO-toestemming voor hergebruik in een commercieel rapport. Gebiedsaggregatie is daarom '
      + 'NIET toegestaan en geeft dat als uitkomst met de grond erbij',
  },
  {
    id: 'INT-04', herkomst: 'FC §53', prioriteit: PRIORITEIT.P2,
    beschrijving: 'IBIS-integratiearchitectuur met importcontract en geografische koppeling',
    acceptatie: 'uitsluitend rechtmatig beschikbare gegevens',
    implementatie: ['scripts/rapport/bedrijventerreinen/bron.mjs', 'scripts/rapport/bedrijventerreinen/haal.mjs'],
    test: ['scripts/rapport/bedrijventerreinen/test/contract.test.mjs'],
    review: null,
    afhankelijk: ['DATA-03'], status: STATUS.GEDEELTELIJK,
    bewijs: 'importcontract met alle 9 onderdelen van FC paragraaf 53, 56 attributen met hun afbeelding en 8 gemeten vallen. De toegangsstand is gemeten: DescribeFeatureType HTTP 200 met 6.697 bytes en 56 attributen, GetFeature count=1 HTTP 200 met 1.871 bytes. Geometrie en rechtstreekse levering staan op ONBEKEND; het contract zegt zelf dat er GEEN aanvraag is gedaan. 22/22 toetsen groen',
  },
  {
    id: 'INT-05', herkomst: 'FC §54', prioriteit: PRIORITEIT.P2,
    beschrijving: 'GSC en GA4: volledige attributieketen van organisch bezoek tot gewonnen opdracht',
    acceptatie: 'geen fictieve actuele verkeersgegevens; historische exports lokaal bruikbaar; OAuth voorbereid',
    implementatie: [
      'scripts/seo/analytics/keten.mjs', 'scripts/seo/analytics/prestatie-export.mjs',
      'scripts/seo/analytics/samenvoeging.mjs', 'scripts/seo/analytics/oauth-contract.mjs',
      'scripts/seo/analytics/verzinselpoort.mjs',
      /* §14 VAN DE FINAL ACTIVATION ORDER — de afspraakknop en de drie
         eindpunten. De keten begon bij `herkomst_url` in de aanvraag en liet
         twee gaten open die beide aan deze requirement hangen: de veertig
         afspraakknoppen op de site droegen geen herkomst, en de vastgelegde
         businesscase droeg hem niet door. */
      'scripts/seo/lib/boekingsherkomst.mjs', 'scripts/seo/lib/boekingspas.mjs',
      'scripts/seo/integreer-conversie.mjs', 'scripts/seo/lib/ctastatus.mjs',
      'api/rapport/intern-niveaus.js', 'vibe/chrome.js',
      /* §28 VAN DE FINAL ACTIVATION ORDER — DE ECHTE EXPORT EN DE MONITORING.
         Deze drie zijn op 5 december 2026 bijgekomen en zij staan onder INT-05
         en niet onder een nieuw requirement, omdat §28 letterlijk zegt "gebruik
         bestaande analytics- en CRM-architectuur": de zeventien metingen zijn
         een optelling over de keten die dit requirement al draagt, en een eigen
         requirement ernaast zou dezelfde laag twee keer nummeren. */
      'scripts/seo/analytics/gsc-api.mjs', 'scripts/seo/analytics/ga4.mjs',
      'scripts/seo/analytics/monitoring.mjs', 'data/seo/analytics/gsc-meting.json',
    ],
    test: [
      'scripts/seo/analytics/test/keten.test.mjs', 'scripts/seo/analytics/test/prestatie-export.test.mjs',
      'scripts/seo/analytics/test/samenvoeging.test.mjs', 'scripts/seo/analytics/test/oauth-contract.test.mjs',
      'scripts/seo/test/boekingsherkomst.test.mjs', 'api/test/rapportniveaus-overdracht.test.mjs',
      'scripts/seo/analytics/test/int05-gsc-monitoring.test.mjs',
      /* DE HERMETING VAN 6 DECEMBER 2026 — de voorwaarde op een schakel mocht
         een AANWEZIG veld niet wegstrepen. Deze toets staat apart van
         keten.test.mjs omdat hij een andere eigenschap bewaakt: niet WAT een
         schakel leest, maar of de meetlus die uitkomst mag overrulen. */
      'scripts/seo/analytics/test/keten-voorwaarde.test.mjs',
    ],
    review: null,
    afhankelijk: ['SEO-01'], status: STATUS.GEDEELTELIJK,
    bewijs: 'de drie acceptatiecriteria zijn elk gehaald en gemeten: geen fictieve verkeersgegevens (de verzinselpoort staat GROEN over 4 gekeurde paginas), historische exports lokaal bruikbaar (GSC- en GA4-CSV ingelezen, Nederlandse en Engelse kopregels, afkapping als ONDERGRENS), en OAuth voorbereid zonder aanroep (zes variabelen bij naam, zeven directiestappen, read-only scopes). De attributieketen is schakel voor schakel gemeten op rapportage uMSSTjBm5rNibDiFfYQc7w: schakel 1 tot 5 sloten al, en schakel 6 — dossier naar offerte-overdracht — SLOOT NIET. Die is gedicht: de offerteroute legt een overdrachtsamenvatting in het dossier vast MET herkomst_url, campagne en intentie. '
      + 'RONDE §14 OP 5 DECEMBER 2026 — DRIE GEMETEN GATEN, ALLE DRIE GEDICHT. (1) DE AFSPRAAKKNOPPEN. Gemeten op basis a536e1c1: 30 paginas met 40 links, alle 40 letterlijk https://calendly.com/vibeenergy-sales/30min?hide_gdpr_banner=1 en NUL met een herkomstparameter — de opdracht noemt vier paginas. Verdeling: project 16, sector 5, oplossing 4, overig 2, home 1, contact 1, overzicht 1. integreer-conversie.mjs zet nu op elke afspraakknop de vijf utm-velden die Calendly aantoonbaar TERUGMELDT; dat contract is gemeten in zijn eigen OpenAPI-schema (developer.calendly.com/openapi/calendly-api.yaml, HTTP 200, 759.134 bytes, schema InviteeTracking: utm_campaign, utm_source, utm_medium, utm_content, utm_term, salesforce_uuid). De paginaclassificatie gaat daarmee van 25 EXTERN naar 25 EXTERN_MET_HERKOMST. De pas is idempotent (tweede run: 0 gewijzigd, 30 ongewijzigd) en byte-identiek omkeerbaar. '
      + '(2) DE HEADERKNOP VAN vibe/chrome.js, en die staat in §14 niet benoemd: `grep -rl vibe/chrome.js --include=*.html . | wc -l` geeft 434 paginas, elk met twee gerenderde afspraakknoppen zonder herkomst. Die dragen nu de bronpagina uit location.pathname, en bewaren bovendien de utm-parameters waarmee de bezoeker BINNENKWAM — de enige plek waar een inkomende advertentiecampagne bekend is. '
      + '(3) DE BUSINESSCASE DROEG DE BRON NIET DOOR. Gemeten op de vastlegging van een volledige keten: de lead draagt herkomst_url en campagne, de offerte-overdracht draagt ze, en de twaalf velden van de vastgelegde businesscase droegen er geen enkele — terwijl §14 de bron bij alle DRIE eist. keten.mjs meldde schakel 5 ondertussen als SLUITEND, want die schakel kijkt of er een businesscase IS. POST /niveaus/:id/businesscase legt nu herkomst_url, campagne en intentie vast, onder dezelfde namen als de overdracht, en keten.mjs draagt `acquisitiebron()`: per rapportage drietallig per eindpunt, met de nvt-redenen erbij. '
      + 'EN EEN VALSE METING WEGGEHAALD: afspraakknoppen() in scripts/qa/negen-ingangen.mjs las `van=` als herkomst — een parameter die Calendly niet terugmeldt. Dat was tegelijk vals negatief (de 40 gerepareerde knoppen) en vals positief (groen op een parameter die de dienst weggooit). Hij leest nu draagtHerkomst() uit lib/boekingsherkomst.mjs. '
      + 'TOETSEN: scripts/seo/test/boekingsherkomst.test.mjs 26/26 (18/26 met de HTML op de basiscommit, 21/26 met vibe/chrome.js op de basiscommit), api/test/rapportniveaus-overdracht.test.mjs 19/19 (16/19 zonder de drie velden in de businesscase), scripts/seo/analytics/test 134/134, scripts/qa/test/negen-ingangen.test.mjs 40/40. '
      + '──────── DE §28-RONDE, 5 DECEMBER 2026: DE EXPORT IS ECHT GEWORDEN ────────. '
      + 'DE OUDE RESTPOST IS WEERLEGD. Zij luidde: "er is geen echte GSC- of GA4-export in de repo, dus alle kolomnamen staan als INFERRED gemarkeerd". De Search Console-helft is dat niet meer. Met de sleutel die al in de bestaande infrastructuur staat (INTEL_GCS_SLEUTEL op vibe-intel-worker, GCP-project vibe-energy-509410, geen nieuwe toegang en geen afgedrukte sleutelwaarde) haalt scripts/seo/analytics/gsc-api.mjs een ECHTE export op: token HTTP 200, GET /webmasters/v3/sites HTTP 200 met precies één property (sc-domain:vibeenergy.nl, siteFullUser), en searchAnalytics.query HTTP 200 over 2026-11-05 t/m 2026-12-02 met 333 pagina\'s, 821 zoekvragen en 28 dagen in de reeks — zes verzoeken in totaal. '
      + 'WAT DAARMEE GEMETEN IS, met Object.keys() op het echte antwoord en niet met een gegokte veldnaam: rows en responseAggregationType in het antwoord; keys, clicks, impressions, ctr en position per rij; en — de minst verwachte en belangrijkste — een vraag ZONDER dimensies geeft één rij die GEEN keys draagt, en dat is juist de rij met het gezaghebbende propertytotaal. ctr is een BREUK en geen percentage (gemeten 0.1484 bij 84 klikken en 566 vertoningen). De vijf namen page/clicks/impressions/ctr/position staan nu als GEMETEN in KOLOMHERKOMST van prestatie-export.mjs, en de uit die rijen geschreven CSV is door leesPrestatieExport() zelf gelezen (profiel gsc-prestaties-paginas, vijf kolommen toegewezen, 333 rijen → 332 pagina\'s). '
      + 'DE GRENS IS SCHERP GEHOUDEN: de API is niet de interface. De Nederlandse kopregels van een handmatig gedownloade CSV zijn NIET gemeten en blijven INFERRED, en herkomstVanKolom() is drietallig — GEMETEN, INFERRED, of null voor een naam die nergens staat. Geen enkele GA4-naam draagt een gemeten stempel. '
      + 'EN DE PAGINASOM IS NIET HET PROPERTYTOTAAL: byProperty gaf 127 klikken en 14.548 vertoningen, de som over 333 pagina\'s 129 en 15.349 — de paginasom lag HOGER, want byPage telt een vertoning per URL en één zoekresultaatpagina kan meer dan één van onze URL\'s tonen. Dat verschil heet AGGREGATIEVERSCHIL en nooit "afgekapt"; de richting wordt niet beweerd. '
      + 'DE ZEVENTIEN METINGEN VAN §28 staan in scripts/seo/analytics/monitoring.mjs, en de lijst wordt uit §28 ZELF gelezen: de toets vergelijkt de bullets van die paragraaf met de metingen en wordt rood zodra er een bijkomt of afvalt. Elke meting draagt OF een getal met een bron OF het woord ONTBREEKT met een reden; een derde vorm bestaat niet en keurMonitoring() wordt rood op een getal zonder bron (M01), op ONTBREEKT zonder reden (M02), op null (M03), op een nul in een verkeerskolom (M05) en op nul euro omzet (M06). GEMETEN STAND in deze werkboom zonder rapportopslag: 2 van de 17 GEMETEN (organische impressies 14.548, non-branded zoekverkeer 9.219 als ONDERGRENS) en 15 NIET GEMETEN met reden — geen enkele op nul. Met een opslag erbij komen de trechtermetingen erbij; de drie die deze ronde meetbaar WERDEN zijn succesvolle rapportagegeneratie (status GEREED), rapportageverstrekking (het veld geleverd, dat alleen wordt gezet als de mail werkelijk uitging) en CRM-leads (crm.ok, UITGESPLITST per adapter — adapter `test` betekent dat er geen echt CRM is geraakt, en een totaal dat dat verzwijgt leest als een pijplijn die niet bestaat). '
      + 'VIER VAN DE ZEVENTIEN ZIJN AANTOONBAAR NIET TE METEN, en zij staan daarom op ONTBREEKT met wat er nodig is: organische BEZOEKERS (GA4 uit; klikken is géén bezoeker en wordt daarom niet overgenomen — het staat als naastgelegen feit met die waarschuwing erbij), CTA-klikken (geen gebeurtenissenlaag in dit platform), adviesgesprekken (geen afsprakenregister: `grep -rl calendly api/` geeft nul bestanden) en brutomarge (er is geen inkoop- of kostprijs per gewonnen opdracht; prijsstaffels.json draagt verkoopprijzen). '
      + 'DE ZOEKINTENTIE RUST NU OP ECHTE DATA, en dat was de grond onder G-2ba3e154: de echte zoekvraag-export door `prestatie-export.mjs --zoekintentie` gehaald geeft 805 termen over negen intenties — laadpleinanalyse 91 termen / 2.207 vertoningen, verkenning energiemanagement 55 / 722, netcongestieanalyse 54 / 501 — met 43,6% van de vertoningen toegewezen en 52,2% ONGECLASSIFICEERD. Dat laatste is zelf een bruikbare uitkomst: het signaalregister dekt minder dan de helft van de vraag. '
      + 'TOETSEN: scripts/seo/analytics/test 172/172 groen (was 134/134; 38 nieuw). De regressieproef is gedraaid: zonder de drie velden geleverd/crm in de ketenmeting zakt die suite naar 37/38 in het nieuwe bestand, met ze erin 38/38. En twee defecten die de eigen toetsen vonden en die zijn gerepareerd: (1) een AANGEWEZEN property die het account niet heeft, viel terug op "er is er maar één" en koos stil een ANDERE site — nu een weigering; (2) een ontsnapte apostrof in een Nederlandse tekenreeks laat zonderTekenreeksen() uit scripts/qa/statisch.mjs 24.002 tekens tot 6.040 inkorten, waardoor elke CODE_STRIKT-poort op dat bestand blind wordt. '
      + '──────── DE HERMETING VAN 6 DECEMBER 2026: DE KETEN SLUIT, EN DE METING SPRAK ZICHZELF TEGEN ────────. '
      + 'DE KETEN IS OVER DE HUIDIGE BOOM OPNIEUW GEMETEN, op een opslag die de echte routes hebben gevuld (node scripts/demonstratie.mjs --poort 4391, vijf rapportages uit vijf klanttypen, daarna node scripts/seo/analytics/keten.mjs --opslag <die map>). Uitkomst: schakel 1 tot 5 SLUITEN, 0 breuken, 0 rapportages zonder herkomst_url, en de drie eindpunten van §14 dragen de bron — lead 5 van 5, businesscase 2 van 2 met 3 n.v.t., offerte-overdracht 2 van 2 met 3 n.v.t., valt_uit 0. De reparatie van 5 december houdt dus: de vastgelegde businesscase draagt herkomst_url (nagemeten in meta.json: aanvraag.herkomst_url, businesscase.herkomst_url en offerte_overdracht.herkomst_url alle drie /industrie-vve op hetzelfde dossier). '
      + 'MAAR DEZELFDE UITVOER SPRAK ZICHZELF TEGEN, en dat is de echte bevinding van deze ronde. Schakel 6 meldde "NIET GEMETEN — geen rapportage waarop deze schakel van toepassing is" met 0 gedragen en 5 n.v.t., terwijl acquisitiebron_per_eindpunt.offerte.draagt in diezelfde JSON 2 telde en de tabel PER RAPPORTAGE die twee overdrachten met generatie en regelaantal afdrukte. De oorzaak lag niet in de opslag maar in de ORDE van de meetlus: meetKeten() rekende eerst de voorwaarde uit en liet die van de gelezen waarde winnen. POST /niveaus/:id/offerte bouwt de overdracht en verzet het gesprek NIET — dat is een eigen handeling met verzet() — dus staat het gesprek na die route op BUSINESSCASE_GEREED terwijl de overdracht er al ligt, en de voorwaarde op schakel 6 (NA_OFFERTE) streepte hem weg. De lus leest nu EERST het veld; de voorwaarde beslist alleen nog of een ONTBREKEND veld verschoonbaar is. Na de reparatie: schakel 6 SLUIT met 2 gedragen en 3 n.v.t. — hetzelfde getal als de eindpuntmeting. '
      + 'DE VERANDERING IS AANTOONBAAR SCHERPER EN NIET ZWAKKER: zij raakt uitsluitend het geval "voorwaarde zegt n.v.t." PLUS "veld is aanwezig", dat van NIET VAN TOEPASSING naar GEDRAGEN gaat. Een breuk kan er niet door verdwijnen, want breken doet een schakel juist bij een ONTBREKEND veld, en daar beslist de voorwaarde onveranderd. Dat is als eigen geval getoetst: een gesprek OP OFFERTE_IN_VOORBEREIDING zonder vastgelegde overdracht blijft GEBROKEN, en hetzelfde dossier vóór die stand blijft n.v.t. '
      + 'REGRESSIEPROEF, beide uitslagen gemeten: scripts/seo/analytics/test/keten-voorwaarde.test.mjs geeft 3/3 met de reparatie en 1/3 zonder haar (de twee gevallen die de eigenschap toetsen falen). De toets pint geen aantal en geen schakelnummer: hij telt per schakel met de EIGEN lees() van die schakel hoeveel opgeslagen rapportages het veld werkelijk dragen, en eist dat gedragen daarop uitkomt. scripts/seo/analytics/test 175/175 groen. '
      + 'EN DE GRENS BLIJFT WAAR ZIJ STOND: een Calendly-BOEKING levert geen lead in dit platform. `grep -rl calendly api/` geeft nul bestanden — geen webhook, geen import. De herkomst reist mee TOT IN de boeking en is daar alleen in Calendly terug te vinden. Dat is extern en hoort zo te blijven staan. '
      + 'RESTEERT, en dat is nu één ding en geen twee: de GA4-kant. Dezelfde sleutel levert voor analytics.readonly HTTP 200 op het token en HTTP 403 op accountSummaries, omdat analyticsadmin.googleapis.com in het GCP-project uit staat. Dat is één schakelaar in een bestaand Vibe-account, geïsoleerd in DE_ENE_HANDELING in scripts/seo/analytics/ga4.mjs, met de link uit Google\'s eigen foutmelding erbij en met de waarschuwing dat de Data API er ook bij hoort — anders volgt een tweede 403 op de volgende stap. De client, de methodenaam properties.runReport en de testadapter liggen klaar, en de kolomnamen komen dan uit het antwoord zelf. En: een Calendly-BOEKING levert nog steeds geen lead in dit platform; de herkomst op een afspraakknop is terug te vinden IN CALENDLY en niet in de eigen lead, en de eigen keten loopt langs /aanvraag en de nevenroute',
  },
  {
    id: 'FIN-01', herkomst: 'FC §55', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Financiële parameters configureerbaar met vijf prijsklassen gescheiden',
    acceptatie: 'interne prijzen komen nooit in een publiek of klantdocument',
    implementatie: ['scripts/rapport/financieel.mjs', 'scripts/rapport/financieel/lekpoort.mjs', 'scripts/rapport/financieel/projectprijzen.mjs'],
    test: ['scripts/rapport/financieel/test/lekpoort.test.mjs', 'scripts/rapport/financieel/test/goedkeuring.test.mjs', 'scripts/rapport/test/businesscase.test.mjs'],
    review: null,
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'de lekpoort F1-F6 bewaakt zes vormen van prijslek, gemeten op 550 zones. Alle vijf prijsklassen van §55 bestaan nu: publiek goedgekeurd, intern (zichtbaarheid INTERN), projectspecifiek (projectprijzen.mjs als register-overlay met versie projectprijs-<project>-<hash>), synthetisch en ontbrekend. Een projectprijs vult alleen een ONTBREKENDE post, eist de naam van wie hem invoerde, en wordt buiten een projectcontext geweigerd',
  },

  /* =========================================== J · PRODUCTIEVOORBEREIDING */
  {
    id: 'PROD-01', herkomst: 'FC §56', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Gefaseerde productiearchitectuur met vier zelfstandig activeerbare fasen',
    acceptatie: 'één ontbrekende databron blokkeert niet alle productiewaarde',
    implementatie: ['docs/strategisch-dossier/releaseplan.md'],
    test: ['docs/strategisch-dossier/test/drie-requirements-zonder-meting.test.mjs'],
    review: null,
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'de vier fasen van FC paragraaf 56 met per fase de gemeten stand en de gradatie van FC paragraaf 78; fase A en B op C, fase C op A met CRM en e-mail op B, fase D op A. Gradatie E (volledig operationeel in productie) is nul keer van toepassing omdat er niets is uitgerold. Een ontbrekende databron blokkeert de fase niet: gemeten op een echte rapportage kwam de initiatievenmodule uit op LEEG met reden terwijl de andere elf gereed kwamen HERMETEN 4 december 2026 (§7): de toetsverwijzing wees naar matrix.test.mjs, en dat bestand noemt PROD-01 nergens — er was dus GEEN enkele meting die zei dat dit requirement af was. Nu gemeten door drie-requirements-zonder-meting.test.mjs: het releaseplan draagt alle vier de fasen, elke fase draagt een gradatie uit paragraaf 78 (die tabel ontbrak en is toegevoegd; het plan noemde het woord gradatie nul keer terwijl het bewijsveld hier de gradatie per fase claimde), gradatie E komt nergens als TOEKENNING voor, en het acceptatiecriterium over een ontbrekende databron is in het plan zelf onderbouwd. 4 haken.',
  },
  {
    id: 'PROD-02', herkomst: 'FC §57', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Centrale feature flags voor twaalf onafhankelijk activeerbare onderdelen',
    acceptatie: 'onbedoelde publieke activering is niet mogelijk',
    implementatie: [
      'scripts/vlaggen.mjs',
      'data/seo/vlaggen.json',
      'scripts/seo/lib/conversiepropositie.mjs',
      'scripts/seo/conversie.mjs',
      'scripts/rapport/capaciteit/index.mjs',
      'api/adapters/crm.js',
      'api/adapters/mail.js',
      'scripts/rapport/financieel.mjs',
      'api/rapport/niveaus.js',
      'api/rapport/intern-niveaus.js',
      'scripts/authority/maak-producten.mjs',
      'scripts/seo/pseo/besluit.mjs',
      'scripts/sync/scheduler/scheduler.mjs',
      'api/rapport/beheer.js',
      'beheer/beheer.js',
    ],
    test: [
      'scripts/test/vlaggen.test.mjs',
      'api/test/beheer-vlaggen-en-synchronisaties.test.mjs',
      'scripts/seo/test/conversie.test.mjs',
      'scripts/seo/pseo/test/besluit.test.mjs',
    ],
    review: null,
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'HERMETEN EN GEBOUWD OP 5 DECEMBER 2026. Het oude bewijsveld was juist: drie van de twaalf '
      + 'onderdelen hadden een schakelaar (data/seo/vlaggen.json per rapportagetype, CRM_MODUS, '
      + 'MAIL_MODUS) en negen niet. scripts/vlaggen.mjs is nu die laag: twaalf vlaggen in de volgorde '
      + 'van §57, elk met de omgevingsvariabele, de standaard, of hij publiek werkt en het '
      + 'AANGRIJPPUNT. Elke vlag zet werkelijk iets om, per vlag gemeten door hem aan en uit te zetten '
      + 'op dezelfde invoer: conversieflow /aanvraag met van= en p= wordt /contact zonder query en 423 '
      + 'pagina\'s met conversieblok worden 0; rapportageproducten 11 van 14 typen aan wordt 0 van 14; '
      + 'capacity_intelligence zes bestanden FOUT en nul verzoeken naar buiten; crm en email van modus '
      + 'test naar modus uit met 0 vastgelegd; financiele_berekeningen 16 van 26 prijsposten bruikbaar '
      + 'wordt 0; niveau_2 de overgang naar UITGENODIGD_VOOR_GEGEVENS wordt geweigerd; niveau_3 de '
      + 'weigering draagt vlag: niveau_3 en de drie bouwwegen geven 409; authority_producten 483 '
      + 'bestanden geschreven wordt 0 met reden; seo_publicatiebatches 327 vrijgegeven routes worden 0 '
      + 'terwijl het besluitbestand onaangeroerd blijft; automatische_synchronisatie gedraaid true wordt '
      + 'false met slotreden VLAG_UIT; dashboardfunctionaliteit elke interne beheerroute 503 met de vlag '
      + 'als reden, gemeten op de draaiende opstelling over vier paden. DE ACCEPTATIE IS EEN INVARIANT '
      + 'EN GEEN AFSPRAAK: valideerRegister() weigert een vlag met publiek: true en standaard: true, en '
      + 'die validatie draait bij het laden van de module — een register dat haar schendt is niet te '
      + 'importeren. Drie vlaggen staan daardoor standaard uit. Een onleesbare waarde valt terug op de '
      + 'standaard met een waarschuwing en nooit op aan; `uit` door een besluit en `uit` door een '
      + 'typefout dragen een andere herkomst. De stand staat op het dashboard: GET '
      + '/api/intern/beheer/vlaggen, en het scherm toont de twaalf met hun variabele — gemeten in een '
      + 'echte Chrome: 12 van 12 onderdelen bij naam, 12 variabelen. 36 toetsen in twee bestanden, en '
      + 'drie negatieve proeven: de vlagcontrole uit conversiepropositie.mjs halen maakt de suite 19/1, '
      + 'de invariant schenden laat de module niet laden (0/1), en de `||`-fout terugzetten maakt hem '
      + '13/7',
  },
  {
    id: 'PROD-03', herkomst: 'FC §58', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Schone reproduceerbare lokale releasebranch, negen controlepunten',
    acceptatie: 'de ontwikkelbranch blijft; er wordt niets gepusht',
    implementatie: ['scripts/release/releasebranch.mjs'],
    test: ['scripts/release/test/releasepoorten.test.mjs'],
    review: null,
    afhankelijk: ['SEC-01'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'de negen controles van FC paragraaf 58 staan op GOED 9/9 over 865 publieke en 1.220 interne bestanden. De poort maakt GEEN branch en commit niets; zij drukt het commando af. Twee mutatieproeven bewijzen dat zij meet: een geplante interne route zonder grendel maakt controle 9 rood, en een geplant machinepad in een gevolgd bestand maakt controle 7 rood. Controle 9 vond een ECHT gat: /api/intern/rapportage/testadapters gaf de volledige HTML van elk bericht en de velden van elke lead terug zonder sleutelcontrole',
  },
  {
    /* ========================================================================
       G-a95b40d7 — DE MATRIX WEES MINDER AAN DAN ER BESTAAT.
       ------------------------------------------------------------------------
       Het gat: *"de matrix verbindt de bestaande back-upketen niet aan §60."*
       Nagemeten op 5 december 2026 op deze rij als data: `implementatie`
       noemde uitsluitend `herstelproef.mjs` en `test` uitsluitend
       `releasepoorten.test.mjs`, terwijl er vier andere lagen bestaan die
       §60 wél afdekken. Een lezer van alleen deze rij concludeert dat er
       minder is dan er is — en bij een back-upvoorziening is dat de
       gevaarlijke kant om zich te vergissen.

       EN HET BEWIJSVELD WAS VEROUDERD. Het zei "zeven onderdelen op HERSTELD
       7/7" en "voert geen enkele git-handeling uit". Gemeten op 5 december
       2026 draait de proef NEGEN onderdelen, alle PASS, en er staat een eigen
       rollback-git-toets naast die op een wegwerpkloon wél een echte
       git-handeling doet. Dat laatste is geen tegenspraak maar een
       arbeidsverdeling, en die hoort er te staan.

       WAT ER IS TOEGEVOEGD, en elk stuk is in deze sessie gemeten en niet
       overgenomen:
         · scripts/release/opslagbackup.mjs met opslagbackup.test.mjs
         · scripts/release/test/herstel-opslaglaag.test.mjs — de heen-en-
           terugweg door api/rapport/opslag.js zelf, op een wegwerpmap
         · scripts/release/test/rollback-git.test.mjs — de ECHTE git-rollback,
           op een wegwerpkloon
         · intelligence/src/ops/backup.ts en intelligence/src/cli/backup.ts,
           met intelligence/test/integratie/backup-restore.test.ts en
           intelligence/test/eenheid/backupernst.test.ts. Dat die keten in CI
           wordt getoetst is niet aangenomen: `.github/workflows/poort.yml`
           installeert in de intelligence-job een PostgreSQL 17-CLIENT met als
           reden in het bestand zelf *"De back-uptoetsen vielen daar op de
           eerste CI-run precies over"*.
         · scripts/sync/backup.mjs met scripts/sync/test/backup.test.mjs

       WAT NIET IS GEMETEN IN DEZE SESSIE: de vier intelligence-toetsen zijn
       TypeScript en vragen `npm ci` in `intelligence/`; zij staan hier als
       BESTAAND en niet als GEDRAAID.
       ====================================================================== */
    id: 'PROD-04', herkomst: 'FC §60', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Back-up en herstel met een daadwerkelijk uitgevoerde herstelproef',
    acceptatie: 'een beschreven procedure zonder testbewijs is onvoldoende',
    implementatie: [
      'scripts/release/herstelproef.mjs',
      'scripts/release/opslagbackup.mjs',
      'scripts/sync/backup.mjs',
      'intelligence/src/ops/backup.ts',
      'intelligence/src/cli/backup.ts',
    ],
    test: [
      'scripts/release/test/releasepoorten.test.mjs',
      'scripts/release/test/opslagbackup.test.mjs',
      'scripts/release/test/herstel-opslaglaag.test.mjs',
      'scripts/release/test/rollback-git.test.mjs',
      'scripts/release/test/herstelproef-dekking.test.mjs',
      'scripts/sync/test/backup.test.mjs',
      'intelligence/test/integratie/backup-restore.test.ts',
      'intelligence/test/eenheid/backupernst.test.ts',
    ],
    review: 'uitvoer/reviews-ronde3/22-release-engineering.md',
    review_aanduiding: 'gebied 22 — release engineering, het gebied waaronder de back-up- en rollbackketen valt',
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'NEGEN onderdelen op HERSTELD 9/9, gemeten op 5 december 2026 met '
      + '`node scripts/release/herstelproef.mjs`: EINDOORDEEL PASS, NIET GEDRAAID 0, MISLUKT 0, '
      + 'NEGATIEVE PROEF GOED. Elk onderdeel heeft een stukmaak-stap ertussen zodat de vergelijking '
      + 'werkelijk iets meet, en de vingerafdruk gaat over INHOUD en niet over het aantal '
      + 'bestanden; het release-rollbackonderdeel draait op 73 bestanden met een ondergrens van 5. '
      + 'De negatieve proef MISLUKT zoals zij hoort: een beschadigde back-up levert een afwijkende '
      + 'vingerafdruk. HET VORIGE BEWIJSVELD WAS OP TWEE PUNTEN VEROUDERD. (1) Het zei "zeven '
      + 'onderdelen 7/7"; er zijn er negen. (2) Het zei "voert geen enkele git-handeling uit" — dat '
      + 'geldt voor herstelproef.mjs, die de boomtoestand op een KOPIE terugzet omdat er meerdere '
      + 'sessies in deze werkboom werken, maar NIET voor de keten als geheel: '
      + 'scripts/release/test/rollback-git.test.mjs doet de echte git-rollback op een wegwerpkloon. '
      + 'De drie lokale back-uptoetsen die deze rij eerder niet noemde zijn in dezelfde sessie '
      + 'gedraaid: opslagbackup.test.mjs, herstel-opslaglaag.test.mjs en rollback-git.test.mjs '
      + 'samen 42/42 groen. De vier intelligence-toetsen bestaan en zijn in deze sessie NIET '
      + 'GEDRAAID — zij zijn TypeScript en vragen npm ci in intelligence/; de CI-job installeert er '
      + 'een PostgreSQL 17-client voor, met die reden in poort.yml zelf. WAT DE PROEF NIET DEKT, uit '
      + 'haar eigen uitvoer: de databaseproef draait op een wegwerpcluster met nagebootste rijen en '
      + 'de 60 echte migraties zijn niet toegepast, en een back-up naar een EXTERNE bestemming is '
      + 'niet geproefd omdat die bestemming en haar sleutel niet bestaan',
  },
  {
    id: 'PROD-05', herkomst: 'FC §74', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Eén centrale startprocedure voor het volledige lokale platform',
    acceptatie: 'de directie kan het platform beoordelen zonder tientallen scripts handmatig te starten',
    implementatie: ['scripts/start.mjs'],
    test: ['scripts/test/startprocedure.test.mjs'],
    review: null,
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'een procedure met vijf stappen: voorvlucht, omgeving, gegevenslaag, diensten en nameting. Zij start niets zelf opnieuw maar dirigeert dev-server.mjs, de schedulerCLI en de profielmigratie. De nameting van FC paragraaf 73 geeft DRAAIT 19/19. Er is geen database: de wortel-package.json draagt nul afhankelijkheden en api/package.json alleen express; dat staat in de uitvoer in plaats van dat het wordt overgeslagen',
  },
  {
    /* ========================================================================
       §59 IS HET GAT WAARVOOR DE DEKKINGSPOORT IS GEMAAKT.
       ------------------------------------------------------------------------
       De kop van `scripts/release/paragraafdekking.mjs` zegt het zelf: §59
       kon VOLLEDIG wegvallen — geen id, geen acceptatiecriterium, geen status,
       geen testbewijs — zonder dat één toets rood werd, omdat elke bestaande
       controle de matrix als eigen noemer nam. De implementatie bestond
       intussen wel: `scripts/release/deploymentplan.mjs`,
       `docs/strategisch-dossier/releaseplan.md` en `railpack.json`.

       HET ACCEPTATIECRITERIUM NOEMT DE ZESTIEN ONDERDELEN VAN DE PARAGRAAF en
       niet de uitslag van de poort. Die twee hebben lang uiteengelopen, en dat
       verschil WAS de status: de poort zei "PLAN VOLLEDIG" omdat elk onderdeel
       een oordeel droeg, terwijl §59 vraagt dat zij alle zestien zijn
       VOORBEREID.

       OP 6 DECEMBER 2026 LOPEN ZE NIET MEER UITEEN, EN DE LAATSTE STAP WAS
       GEEN IMPLEMENTATIE MAAR EEN METING. Van de drie onderdelen die hier als
       niet-voorbereid stonden, bleken scheduler en workers op 5 december al
       voorbereid; de derde — monitoring — vroeg code, en die code is die dag
       gebouwd (`api/rapport/alarm.js`). Wat daarna nog 15 van 16 meldde, was de
       POORT zelf: zij droeg de stand van die post als LITERAL `false` met een
       grond die haar eigen repository tegensprak. Een literal kan zijn grond
       niet tegenspreken, en daarmee hield een meetinstrument een requirement
       open dat functioneel al af was. Die post komt nu uit `monitoringStand()`.

       DIT REQUIREMENT IS DAARMEE LOKAAL_OPERATIONEEL EN NIET VOLLEDIG. §59
       vraagt VOORBEREIDEN; het woord uitrollen staat er niet. Er is niets
       uitgerold, railpack.json is niet gewijzigd, en de twee
       dienstinstellingen die de monitoring werkelijk laten VERSTUREN
       (ALARM_ONTVANGER en MAIL_MODUS=live) zijn productiebevoegdheid — net als
       bij elke andere voorbereide post hier. */
    id: 'PROD-06', herkomst: 'FC §59', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Deploymentvoorbereiding voor de zestien genoemde onderdelen, op bestaande infrastructuur en zonder nieuwe hostingarchitectuur',
    acceptatie: 'alle noodzakelijke deploymentconfiguratie is voorbereid voor websitebuild, API, database, migraties, scheduler, workers, queue, opslag, e-mail, CRM, secrets, monitoring, logging, back-ups, herstel en rollback; bestaande infrastructuur gebruikt waar mogelijk; geen onnodige nieuwe hostingarchitectuur',
    implementatie: [
      'scripts/release/deploymentplan.mjs', 'docs/strategisch-dossier/releaseplan.md', 'railpack.json',
      /* DE MONITORINGPOST VAN §59, in deze ronde gebouwd. Zij stond hier niet
         omdat zij niet bestond; `api/rapport/alarm.js` is het alarmpad dat de
         deploymentmeting bij naam miste, en `api/server.js` is de aanroeper. */
      'api/rapport/alarm.js', 'api/server.js',
    ],
    test: [
      'scripts/release/test/deploymentplan.test.mjs', 'scripts/release/test/manifestcontrole.test.mjs',
      'api/test/alarm.test.mjs',
    ],
    review: null,
    review_aanduiding: 'geen apart reviewverslag: `node scripts/release/deploymentplan.mjs` geeft de stand per onderdeel en `--manifest` de servicedefinitie, met twee toetsbestanden ernaast',
    afhankelijk: ['PROD-03', 'PROD-04'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'HERMETEN OP 2026-12-06 EN DE LAATSTE OPENSTAANDE POST BLEEK EEN MEETFOUT. '
      + '`node scripts/release/deploymentplan.mjs` komt uit op PLAN VOLLEDIG met elk §59-onderdeel '
      + 'VOORBEREID, 0 NIET VOORBEREID en 0 op NIET GEMETEN; elk genoemd pad bestaat en elk '
      + 'startcommando van de drie dienstdefinities wijst naar een bestaand bestand. HET AANTAL '
      + 'STAAT IN DIE UITVOER EN NIET IN DIT VELD — §12 verbiedt een vastgepind aantal dat per '
      + 'release met de hand moet worden bijgewerkt, en precies dat aantal heeft hier twee keer '
      + 'achter de werkelijkheid aan gelopen. '
      + 'WAT DE LAATSTE POST TEGENHIELD. De post Monitoring droeg zijn stand als LITERAL '
      + '`voorbereid: false` met de grond "er is geen alarmPAD in de acquisitiemotor: niets in api/ '
      + 'verstuurt een melding". Die grond was onwaar sinds 5 december, toen dat pad werd gebouwd — '
      + 'en `gedeeltelijk.mjs` schreef die dag zelf op dat PROD-06 alleen nog GEDEELTELIJK bleef '
      + '"omdat deploymentplan.mjs de stand als LITERAL draagt". Een literal kan zijn eigen grond '
      + 'niet tegenspreken; daarmee hield een meetinstrument een requirement open dat functioneel al '
      + 'af was. Dat is dezelfde vorm als G6_LEVERING, dat op FAIL stond terwijl die sleutel in geen '
      + 'enkel script voorkwam. '
      + 'DE REPARATIE IS EEN METING EN GEEN NIEUWE WAARDE. `monitoringStand()` leest de '
      + 'MODULESLUITING van de API — dezelfde bron waar `omgevingUitSluiting()` al uit leest — en '
      + 'meet er drie eigenschappen in: (M1) er is een module die vanuit de ingang bereikbaar is en '
      + 'een alarmfunctie uitvoert, (M2) de ingang van het bouwcontract roept die werkelijk aan, '
      + '(M3) de bestemming komt uit de omgeving en staat niet als adres in de code. Zij pint geen '
      + 'pad en geen aantal: de module wordt in de sluiting GEVONDEN en de gevonden naam staat in de '
      + 'uitvoer, niet in een assertie. Drietallig — een onleesbare sluiting of ingang geeft NIET '
      + 'GEMETEN, en die derde stand maakt de poort rood in plaats van stil als "niet voorbereid" te '
      + 'lezen. '
      + 'VIER NEGATIEVE PROEVEN TONEN AAN DAT DE METING KAN TERUGVALLEN, want anders is een literal '
      + '`false` ingeruild voor een literal `true`: zonder alarmpad in de sluiting, zonder aanroeper '
      + 'in de ingang, met een ingebakken e-mailadres in plaats van een omgevingsbestemming, en met '
      + 'een onleesbare sluiting — alle vier op een wegwerpboom, de echte boom onaangeroerd. '
      + 'TOETSEN: scripts/release/test/deploymentplan.test.mjs 35/35 en '
      + 'scripts/release/test/manifestcontrole.test.mjs 11/11. '
      + 'EN DE TOETS DIE DIT VOOR DE DERDE KEER HAD TEGENGEHOUDEN IS VERVANGEN. Zij eiste '
      + '`r.niet_voorbereid > 0` ("anders is het plan te mooi") en werd daarmee rood op de reparatie '
      + 'in plaats van op een defect — nadat zij zelf al de vervanging was van een '
      + '`deepEqual(niet, [Monitoring, Scheduler, Workers])` die om dezelfde reden was gesneuveld. '
      + 'Een eis die driemaal verschuift was nooit de eigenschap. Wat er staat is nu: geen enkele '
      + 'stand is een vinkje zonder grond (voorbereid vraagt een bewijscommando, niet-voorbereid '
      + 'een reden), minstens één post krijgt zijn stand uit een METING, en geen post staat op NIET '
      + 'GEMETEN. Hoeveel er voorbereid zijn is een UITKOMST en geen eis. '
      + 'ER IS NIETS UITGEROLD en railpack.json is niet gewijzigd. WAT ER EXTERN OVERBLIJFT is de '
      + 'ACTIVERING en niet de voorbereiding: ALARM_ONTVANGER en MAIL_MODUS=live op de BESTAANDE '
      + 'dienst vibe-website-api. Zonder die twee meet de alarmwacht wél en verstuurt zij niet — de '
      + 'melding is dan voorbereid met de reden erbij, en dat is precies wat §59 van een '
      + 'voorbereiding vraagt. Railway-tracing blijft uit: een betaalde laag, en §9 verbiedt '
      + 'onnodige vaste kosten. '
      + 'DE METING VAN 2026-12-05 DIE HIERONDER STOND, BLIJFT GELDIG EN STAAT ER DAAROM NOG: '
      + 'HERMETEN OP 2026-12-05 TEGEN DE ECHTE INFRASTRUCTUUR, en twee van de drie gronden onder '
      + 'het vorige bewijsveld bleken ONJUIST. Dat veld zei dat scheduler en workers NIET voorbereid '
      + 'waren omdat er "geen servicedefinitie bestaat die hen als eigen proces uitrolt" en omdat '
      + '"welke host hen draait en met welk interval een uitrolbesluit is". Gemeten met '
      + '`node scripts/release/infrastructuur.mjs` (read-only, momentopname in '
      + 'data/infrastructuur/railway-productie.json): het Railway-project authentic-eagerness draagt '
      + 'ZES diensten, waaronder een CRON-dienst vibe-intel-planner met schema `0 * * * *`, 1 replica '
      + 'en stand SUCCESS, en een eigen worker-dienst vibe-intel-worker met `npm run worker`, 1 '
      + 'replica en stand SUCCESS. Host en interval zijn dus geen open besluit maar een draaiende '
      + 'instelling, en §9 van de vierde opdracht geeft de resterende capaciteitskeuze expliciet weg. '
      + 'De schedulerdefinitie voor de acquisitiemotor is daarmee VOORBEREID naar datzelfde patroon '
      + '(start `node scripts/sync/scheduler/cli.mjs cyclus`, cron `0 * * * *`, 1 instantie, '
      + 'SYNC_WERKMAP op een volume) en de workerpost is gedekt door twee gemeten feiten: de '
      + 'intelligence-worker draait al als eigen dienst, en de acquisitiemotor heeft met OPZET geen '
      + 'aparte worker omdat de rapportagewachtrij in het API-proces zit. Gemeten uitslag nu: 16 '
      + 'onderdelen uit §59, 15 VOORBEREID en 1 NIET VOORBEREID, elk pad bestaat en elk startcommando '
      + 'wijst naar een bestaand bestand. HET ENE NIET-VOORBEREIDE ONDERDEEL IS MONITORING, en ook '
      + 'daar is de oude grond onjuist: die zei dat er geen alarmbestemming bestaat buiten deze '
      + 'repository. Gemeten: RESEND_API_KEY staat gezet op twee diensten en INTEL_MAIL_AFZENDER plus '
      + 'INTEL_MAIL_ONTVANGER op vibe-intel-worker — de bestemming IS er. Wat ontbreekt is een '
      + 'alarmPAD in de acquisitiemotor zelf, en dat is een ontbrekende LOKALE implementatie in api/ '
      + 'en geen uitrolbesluit. De tweede helft van de oude schedulergrond was al verjaard: bevinding '
      + '21 staat in scripts/qa/kritieke-bevindingen.json op OPGELOST. ER IS NIETS UITGEROLD en '
      + 'railpack.json is niet gewijzigd. TOETSEN: scripts/release/test/deploymentplan.test.mjs 27/27 '
      + '(twee nieuwe: elk startcommando wijst naar een bestaand bestand, en een cron-dienst draagt '
      + 'vijf velden) en scripts/release/test/manifestcontrole.test.mjs 11/11. DE OUDE TOETS DIE DE '
      + 'DRIE NAMEN VASTPINDE (`deepEqual(niet, [Monitoring, Scheduler, Workers])`) hield deze '
      + 'reparatie tegen en is vervangen door de eigenschap: minstens één onderdeel draagt een reden '
      + 'in plaats van een vinkje, en geen enkel niet-voorbereid onderdeel staat zonder reden. '
      + 'ERBIJ OP 5 DECEMBER 2026 — HET ALARMPAD BESTAAT NU, en dat was de hele grond onder de ene '
      + 'niet-voorbereide post. `api/rapport/alarm.js` bewaakt twee dingen, en precies de twee die de '
      + 'deploymentmeting bij naam noemt: loopt de wachtrij vast (diepte en uitzonderingenrij, uit '
      + 'wachtrij.toestand()) en valt er een bron uit met gevolg RAPPORT_VALT_OM (uit aandacht() over '
      + 'de integratiestaat). Vier grenzen, alle vier instelbaar via grensUitOmgeving() en elk met '
      + 'een GROND erbij zoals §9 vraagt; demping per aanleiding zodat een bron die uren uitligt niet '
      + 'uren meldt. De verzendweg is de BESTAANDE mailadapter via stuurOpvolging() — geen tweede '
      + 'adapter — en `startAlarmwacht()` is de aanroeper in api/server.js, met .unref() zoals de '
      + 'andere intervallen daar. GET /api/intern/beheer/alarm toont dezelfde uitslag op het '
      + 'beheerscherm met de grenzen en hun grond ernaast. Gedraaid: api/test/alarm.test.mjs 22/22 '
      + 'groen, waaronder dat er ZONDER ALARM_ONTVANGER niets wordt aangeboden (de melding is dan '
      + 'voorbereid met de reden erbij) en dat een mislukte verzending de demping NIET zet. Twee '
      + 'echte defecten zijn door die toetsen gevonden en hersteld: grensUitOmgeving() las altijd '
      + 'process.env en negeerde een meegegeven omgeving (nu een parameter, zoals standVan() en '
      + 'toetsTermijnen() al hadden), en meldAlarm() liet een gooiende adapter door. '
      + 'WAT ER OP 5 DECEMBER NIET VERANDERDE, EN OP 6 DECEMBER WEL: '
      + '`node scripts/release/deploymentplan.mjs` meldde die dag nog één onderdeel NIET '
      + 'VOORBEREID, want de stand van de post Monitoring stond daar als literal en dat bestand viel '
      + 'buiten dat pakket. Die literal is op 6 december vervangen door de meting die bovenaan dit '
      + 'veld staat beschreven. De oude toets die de DRIE NAMEN vastpinde '
      + '(`deepEqual(niet, [Monitoring, Scheduler, Workers])`) hield de reparatie van 5 december '
      + 'tegen en was toen vervangen door "minstens één onderdeel draagt een reden in plaats van een '
      + 'vinkje"; die vervanging hield op haar beurt de reparatie van 6 december tegen en is zelf '
      + 'vervangen. Dezelfde val, drie keer, in hetzelfde bestand',
  },
  {
    /* ========================================================================
       §23 VAN DE VIERDE OPDRACHT HAD GEEN REQUIREMENT, EN DAT IS HETZELFDE GAT
       WAARVOOR DE DEKKINGSPOORT IS GEMAAKT.
       ------------------------------------------------------------------------
       PROD-06 dekt §59 van de EERSTE opdracht: deploymentvoorbereiding per
       onderdeel. §23 van de vierde vraagt iets anders en scherper — één
       centrale GECONTROLEERDE productieconfiguratie, met validatie VÓÓR
       activering, ontbrekende waarden EXACT benoemd, en twee verboden die
       toetsbaar zijn: geen stille fallbacks naar testconfiguraties en geen
       testprijzen, testklanten of testmailadressen in productie.
       ==================================================================== */
    id: 'CFG-01', herkomst: 'FA §23 + §9', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Eén centrale gecontroleerde productieconfiguratie voor de zeventien posten van §23, met een validatie die vóór activering weigert',
    acceptatie: 'de zeventien posten komen uit de opdracht zelf; ontbrekende waarden worden exact benoemd met post, dienst, soort en waarvoor; een testwaarde in een productieveld wordt GEWEIGERD en niet gemeld; een stille terugval naar een testconfiguratie is blokkerend; geen testprijs in het prijsregister; en elke §9-dienst draagt een conservatieve startcapaciteit met een plafond, een omgevingsvariabele en de reden voor die waarde',
    implementatie: [
      'scripts/release/productieconfiguratie.mjs',
      'scripts/release/lib/opdrachtlijsten.mjs',
      'data/infrastructuur/railway-productie.json',
    ],
    test: ['scripts/release/test/productieconfiguratie.test.mjs', 'scripts/release/test/opdrachtlijsten.test.mjs'],
    review: null,
    review_aanduiding: 'geen apart reviewverslag: `node scripts/release/productieconfiguratie.mjs` geeft de stand per post, `--invullen` de exacte ontbrekende waarden en `--capaciteit` de §9-grenzen, met twee toetsbestanden ernaast',
    afhankelijk: ['PROD-02', 'PROD-06'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'GEBOUWD EN GEMETEN OP 2026-12-05. De zeventien posten worden UIT §23 gelezen en staan '
      + 'niet in de poort opgeschreven; elke post heeft een registerregel en het register noemt geen '
      + 'post die §23 niet heeft. Gemeten tegen de ECHTE productieomgeving via de momentopname: 15 '
      + 'verplichte waarden ontbreken, 0 testwaarden, 0 niet beoordeelde waarden, 3 STILLE '
      + 'TERUGVALLEN NAAR EEN TESTCONFIGURATIE en 0 testprijzen in het prijsregister (32 posten, 0 '
      + 'met status SYNTHETISCH). Die drie terugvallen zijn de kern van wat §23 verbiedt en zij zijn '
      + 'alle drie gemeten in de code: CRM_MODUS niet gezet laat api/adapters/crm.js:602 op TESTMODUS '
      + 'staan (geen enkele lead wordt vastgelegd en dat meldt niets), MAIL_MODUS niet gezet laat '
      + 'api/adapters/mail.js:158 op TESTMODUS staan (de aanvrager krijgt nooit een rapportage), en '
      + 'RAPPORT_OPSLAG niet gezet laat api/rapport/opslag.js in de container schrijven die bij de '
      + 'volgende uitrol verdwijnt. DE WAARDECONTROLE IS OOK LIVE GEDRAAID, zonder één waarde af te '
      + 'drukken: `railway run --service vibe-website-api -- node scripts/release/'
      + 'productieconfiguratie.mjs --json` geeft APP_ORIGIN GOED, RESEND_API_KEY GOED, 0 testwaarden '
      + 'en 24 ontbrekend op die ene dienst. §9 is doorgevoerd: alle elf diensten van §9 dragen een '
      + 'grens met een plafond, een variabele en de gemeten reden — onder andere één replica voor de '
      + 'publieke API omdat de tempobegrenzer zijn tellers in procesgeheugen houdt '
      + '(api/rapport/aanvraag.js:260), en RAPPORT_GELIJKTIJDIG=2 omdat elke rapportage een eigen '
      + 'Chrome start en de gemeten piek over de procesboom 1.210,8 MB was tegen 203,3 MB voor het '
      + 'serverproces alleen. TOETSEN: scripts/release/test/productieconfiguratie.test.mjs 63/63 en '
      + 'scripts/release/test/opdrachtlijsten.test.mjs 13/13. TWEE NEGATIEVE PROEVEN, beide met hun '
      + 'uitslag: met de testwaardedetectie uitgeschakeld (`testwaarde()` geeft altijd false) wordt '
      + 'de suite 34/63 met 29 falend; met de labelvergelijking vervangen door een substringtoets '
      + 'wordt zij 56/63 met 7 falend — dat laatste is precies de valse bevinding die de poort niet '
      + 'mag maken, want attest.nl, latest.vibeenergy.nl, protest.nl en contest@vibeenergy.nl dragen '
      + 'alle vier de letters test en zijn geen van vier een testomgeving',
  },
  {
    /* ========================================================================
       §18 EN §19 VAN DE VIERDE OPDRACHT: DE INVENTARISATIE EN DE ISOLATIE.
       ------------------------------------------------------------------------
       §18 vraagt read-only controles met ZES onderscheiden standen, en dat
       onderscheid is de hele eis: "werkt niet" is geen van de zes, en het
       verschil tussen 'configuratie ontbreekt' en 'bevoegdheid ontbreekt'
       bepaalt of iemand iets moet invullen of iets moet toestaan.

       §19 verbiedt een algemene lijst met sleutels die mogelijk nodig zijn, en
       vraagt per afhankelijkheid zeven stappen waarvan de eerste twee een
       METING zijn: bestaat er al toegestane toegang, en bestaat er al
       Vibe-configuratie. Dat is hier geen proza maar een opzoeking in de
       gemeten omgeving van de zes draaiende diensten.
       ==================================================================== */
    id: 'INF-01', herkomst: 'FA §18 + §19', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Read-only inventarisatie van de bestaande Vibe-infrastructuur met zes onderscheiden standen, en de zeven stappen van §19 over elke externe afhankelijkheid',
    acceptatie: 'geen wijziging aan productie en geen secret in een uitvoer of een bestand; elke §18-controle draagt minstens één bevinding; elke bevinding draagt een stand die uit §18 komt of null met een reden; de afhankelijkhedenlijst komt uit gedeeltelijk.mjs en niet uit een tweede lijst; elke stap van §19 heeft per afhankelijkheid een antwoord; en een kanaal waarvan gemeten is dat de toegang WERKT mag geen externe blokkade blijven heten zonder het resterende lokale werk te noemen',
    implementatie: [
      'scripts/release/infrastructuur.mjs',
      'scripts/release/externetoegang.mjs',
      'data/infrastructuur/railway-productie.json',
    ],
    test: ['scripts/release/test/infrastructuur.test.mjs', 'scripts/release/test/externetoegang.test.mjs'],
    review: null,
    review_aanduiding: 'geen apart reviewverslag: `node scripts/release/infrastructuur.mjs` geeft de negen controles met hun standen en `node scripts/release/externetoegang.mjs --vragen` uitsluitend de toegang die aantoonbaar ontbreekt',
    afhankelijk: ['SEC-06'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'GEMETEN OP 2026-12-05 met uitsluitend leescommando\'s en GET-verzoeken. §18: UITSLAG = '
      + 'INVENTARISATIE VOLLEDIG over de negen controles die uit §18 zelf worden gelezen, met 34 '
      + 'bevindingen en ALLE ZES standen van §18 werkelijk in gebruik (0 niet gemeten zonder reden). '
      + 'Wat de inventarisatie vond: zes Railway-diensten in project authentic-eagerness '
      + '(vibe-website op www.vibeenergy.nl, vibe-website-api, vibe-intel-api, vibe-intel-worker, '
      + 'CRON-dienst vibe-intel-planner met `0 * * * *`, en Postgres met volume 372MB/5000MB), vijf '
      + 'uitgerold vanuit MounirVB/vibe-website tak main. DE ZWAARSTE BEVINDING STOND IN GEEN ENKEL '
      + 'ANDER DOCUMENT: de publieke API is Online en geeft `GET /health` HTTP 200, maar '
      + '`GET /api/public/site/kwalificatie` geeft HTTP 404 en de uitgerolde commit draagt onder '
      + '`api/` vier bestanden — de hele acquisitiemotor zit niet in productie, dus de aanvraagroute '
      + 'van §25 bestaat daar niet. Verder gemeten: point-in-time recovery OFF met archiefbucket not '
      + 'connected (BEVOEGDHEID_ONTBREEKT, want een archiefbucket is een betaalde bestemming), '
      + 'tracing en auto-instrumentatie UIT op alle zes diensten, en de CRM-leadroute van het '
      + 'dashboard bereikbaar met HTTP 405 op GET — de route bestaat, neemt alleen POST aan en vraagt '
      + 'geen credential. §19: UITSLAG = ZEVEN STAPPEN VOLLEDIG over de zes EXTERNE_TOEGANG-posten '
      + 'die uit gedeeltelijk.mjs worden gelezen, met per kanaal een gemeten stand (6 GEEN_TOEGANG, '
      + '1 AANWEZIG_EN_WERKEND, 1 AANWEZIG_MAAR_GEWEIGERD). DE MEETOPZET VOND DIRECT IETS: de '
      + 'Search Console-kant van INT-05 is GEEN externe blokkade meer. Met de sleutel die al in de '
      + 'bestaande infrastructuur staat (INTEL_GCS_SLEUTEL op vibe-intel-worker, GCP-project '
      + 'vibe-energy-509410) geeft het JWT-token HTTP 200 en `GET /webmasters/v3/sites` HTTP 200 met '
      + 'property sc-domain:vibeenergy.nl en machtiging siteFullUser. De GA4-kant geeft HTTP 403, '
      + 'maar niet om een sleutel: analyticsadmin.googleapis.com staat uit in GCP-project '
      + '982954656950. Dat is één schakelaar in een bestaand Vibe-account en precies de isolatie die '
      + '§19 stap 7 vraagt. De meting van 1 november 2026 in de kop van '
      + 'intelligence/src/analytics/gsc.ts (HTTP 403, API uit) is daarmee verjaard. TOETSEN: '
      + 'scripts/release/test/infrastructuur.test.mjs 20/20 en '
      + 'scripts/release/test/externetoegang.test.mjs 17/17, met drie negatieve proeven in de tweede: '
      + 'het lokale vervolg bij elk werkend kanaal weghalen maakt de poort rood, het naar een '
      + 'onbestaand pad laten wijzen ook, en een momentopname zonder Google-meting zet beide '
      + 'INT-05-kanalen op NIET_GEMETEN in plaats van op geen toegang',
  },
  {
    id: 'PROD-07', herkomst: 'FA §24', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Eén centrale activeringsprocedure die de volledige productievoorbereiding controleert, in vier onderscheiden modi en idempotent',
    acceptatie: 'de vijftien onderdelen van FA paragraaf 24 zijn elk een stap met een drietallige uitslag; preflight, dry-run, geautoriseerde activering en rollback zijn onderscheiden modi; twee draaien geven dezelfde eindstand; een halverwege afgebroken draai laat niets half gedaan; de geautoriseerde activering is gebouwd en niet per ongeluk te draaien',
    implementatie: [
      'scripts/activeer.mjs',
      'scripts/activeringsstappen.mjs',
      'scripts/activeringsgrenzen.mjs',
      'docs/strategisch-dossier/activeringsprocedure.md',
    ],
    test: [
      'scripts/test/activeringsprocedure.test.mjs',
      'scripts/test/activeringsgrenzen.test.mjs',
    ],
    review: null,
    review_aanduiding: 'geen apart reviewverslag: `node scripts/activeer.mjs` geeft de stand per stap met zijn meting en grond, en `--json` dezelfde uitkomst machineleesbaar',
    afhankelijk: ['SEC-07'], status: STATUS.WACHT_OP_ACTIVERING,
    bewijs: 'GEMETEN OP 2026-12-05. `node scripts/activeer.mjs` (preflight, exitcode 0): 15 GOED, 0 FOUT, 0 NIET GEMETEN, 1 OVERGESLAGEN — de enige handeling die iets verandert wordt in een leesmodus niet AANGEROEPEN. `--modus droogloop` (exitcode 0): 15 GOED, 0 FOUT, met de API op een VRIJE poort: GET /health gaf 200 en GET /api/intern/rapportage/toestand ZONDER sleutel gaf 503, en de smoke uit de set sloot af met exitcode 0. IDEMPOTENT, gemeten en niet belooft: twee draaien gaven dezelfde EINDSTAND fa4d62d91f9b43e8. De vingerafdruk hangt aan de BOOMHASH van de releasebron en niet aan de commit, omdat twee bouwen van dezelfde werkboom dezelfde boom (70051918) en een andere commit geven — gemeten, want git commit-tree neemt de klok mee. NIETS HALF: een BEZIG regel in het journaal wordt eerst teruggedraaid, en kan dat niet, dan WEIGERT de procedure te beginnen. DE GEAUTORISEERDE ACTIVERING IS GEBOUWD EN NIET GEDRAAID: zij vraagt drie onafhankelijke factoren op drie plaatsen (exacte modusnaam, een handelingsspecifiek bevoegdheidswoord in de omgeving, en een bevestiging gelijk aan de in die draai gemeten boomhash); `--modus activering` zonder die factoren gaf GEWEIGERD met BEVOEGDHEID_ONTBREEKT en BEVESTIGING_ONTBREEKT, en `--modus Activering` gaf ONBEKENDE_MODUS zonder terugval op preflight. ELKE STAP HERGEBRUIKT EEN BESTAANDE POORT in plaats van haar oordeel na te maken: secretaudit.mjs, schonebranch.mjs, deploymentplan.mjs, opslagbackup.mjs, vlaggen.mjs, activeringsdiensten.mjs, de profielmigratie als droogloop, het rechtenregister en de API zelf. EEN DEFECT IN DE EIGEN UITVOER IS GEVONDEN EN GEREPAREERD: `--modus droogloop --json` gaf geen geldige JSON, omdat het importeren van api/server.js bij het laden een regel naar stdout schrijft die vóór het JSON-document kwam te staan. Stap 13 vangt die uitvoer nu op en zet haar in haar bewijsveld — opgevangen en niet gedempt. TOETSEN: scripts/test/activeringsprocedure.test.mjs 43/43 en scripts/test/activeringsgrenzen.test.mjs 23/23. REGRESSIEBEWIJS, drie keer: met de modusgrens uitgezet draaide de procedure een veranderende handeling in preflight en gingen 2 van de 37 toetsen rood (teruggezet 37/37); met de opvang van de uitvoer weg ging 1 van de 43 rood (teruggezet 43/43); en met de HEAD-terugval ingebracht gingen 2 van de 23 grenzentoetsen rood (teruggezet 23/23). WAT ER OVERBLIJFT en waarom deze status WACHT_OP_ACTIVERING is: de modus activering is niet gedraaid, want FA paragraaf 24 sluit af met "voer uitsluitend preflight, dry-run en toegestane geisoleerde tests uit" en de handeling erin vraagt productiebevoegdheid',
  },

  /* =================================================== K · ACCEPTATIE ==== */
  {
    id: 'ACC-01', herkomst: 'FC §61', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Volledige centrale testsuite, alle tests werkelijk in CI, zonder toetsen die hun meetlat uit het meetobject halen',
    acceptatie: 'elk toetsbestand op schijf wordt centraal ontdekt én in CI gedraaid',
    implementatie: ['scripts/toets.mjs', '.github/workflows/poort.yml'],
    test: ['scripts/rapport/financieel/test/naden.test.mjs'],
    review: 'uitvoer/reviews-ronde3/00-eindreview.md', review_aanduiding: 'review 2',
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'HERMETEN op 3 december 2026: 3.661 toetsen in 654 suites, 3.659 geslaagd, 0 gefaald, 2 overgeslagen met reden (de twee mutatieproeven die een overtreding in een GEVOLGD bestand planten; die draaien alleen met VIBE_MUTATIE_IN_BOOM=1 in een eigen seriele meting, en die staat op PASS). De job wortelsuite draait hem in CI en een haak valt om als die verdwijnt. LET OP, gemeten door de onafhankelijke architectuurreview: die job draait GEEN npm ci, en toets.mjs sluit api/ niet uit, dus in een git archive van HEAD falen 5 van de 10 api-toetsbestanden op Cannot find package express terwijl dezelfde toetsen in de werkboom 121/121 slagen. Dat staat als open bevinding in reviewbevindingen.md. De vorige waarde in dit veld was 2837/2837 in 450 suites',
  },
  {
    id: 'ACC-02', herkomst: 'FC §62', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Alle beschikbare typechecks en passende statische analyse daadwerkelijk uitvoeren',
    acceptatie: 'bestaande projectconfiguraties gebruiken; geen nieuwe tooling voor een groen vinkje; gevonden defecten oplossen',
    implementatie: ['intelligence/tsconfig.json', 'scripts/qa/statisch.mjs'],
    test: ['scripts/qa/test/statisch.test.mjs'],
    review: null,
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'de typecheck van intelligence is GEDRAAID — `npm run typecheck` (tsc --noEmit), exitcode 0, geen enkele fout; uitvoer in uitvoer/oplevering-ronde3-metingen/typecheck.txt. De wortel heeft geen lintconfiguratie en krijgt die ook niet (nul dependencies is een eigenschap, niet een gebrek); scripts/qa/statisch.mjs meet in plaats daarvan de vijf vormen die in deze repository werkelijk fout zijn gegaan, met alleen Node-ingebouwde middelen. Gemeten over 302 bestanden: 0 syntaxisfouten, 0 kapotte imports, 0 dubbele exportnamen, 40 lagen zonder afnemer en 5 publieke bestanden in de webroot waar geen van de 454 paginas naar verwijst (134 kB). 13 toetsen die elk van de vijf vormen met een synthetisch bestand aantonen',
  },
  {
    id: 'ACC-03', herkomst: 'FC §63', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Mutatieacceptatie over achttien genoemde klassen, 100% kritiek en minimaal 90% totaal',
    acceptatie: 'elke overgeslagen of niet-detecteerbare mutatie afzonderlijk gerapporteerd',
    implementatie: ['scripts/mutatieproef.mjs', 'scripts/qa/mutatie-aanvullingen.mjs', 'scripts/qa/mutatie-klassen-63.mjs'],
    test: ['scripts/test/oplevering-consistentie.test.mjs', 'scripts/rapport/capaciteit/test/machineleesbare-stand.test.mjs', 'scripts/release/test/secretaudit.test.mjs', 'scripts/qa/mutatie-rekenkern.test.mjs'],
    review: null,
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'BIJGEWERKT OP 6 DECEMBER 2026 MET DE REKENKERN, en dat was de helft die G-03325e4d noemde: de mutatiedekking raakte alleen de PRIJSPOORT van financieel.mjs — mag deze post, is hij goedgekeurd, mag hij naar buiten — en niet de rekenkunde zelf. GEMETEN met node scripts/mutatieproef.mjs --alleen M01,M02,M03,M04,M05,M06,M07: 7 van de 7 DOOD, groep kritiek 100 procent, EINDOORDEEL PASS. Die zeven raken precies de vier onderwerpen die het gat opsomt: de terugverdientijdformule (de subsidie dubbel van de investering af), het intervalrekenen van de besparing, de annuiteitenfactor van de netto contante waarde, het eigengebruiksdeel en twee dimensioneringsfactoren. DE ANKERWACHT IS IN DEZE RONDE ERBIJ GEKOMEN, want zij dekte juist deze lijst niet: de toets "elke mutatie heeft een anker dat PRECIES EEN keer in zijn bestand staat" in scripts/test/oplevering-consistentie.test.mjs loopt over KLASSEN_63 en niet over AANVULLENDE_MUTATIES, terwijl een verlopen anker in de uitslag als OVERLEVER leest en dus als een gat in de toetsen — dat is hier met B08 en K09 al twee keer gebeurd. scripts/qa/mutatie-rekenkern.test.mjs draagt nu de suite "de mutatiedekking raakt de rekenkunde en niet alleen de prijspoort", die het onderscheid POORTmutatie (een voorwaarde doden) tegenover REKENmutatie (een bewerking verschuiven) uit de mutatie ZELF leest, eist dat er minstens een rekenmutatie is, eist dat die niet alle in een module staan, en elk anker naremeet; geen aantal gepind, de tellingen worden afgedrukt. Regressieproef gedaan, beide uitslagen: met M01 tot M07 uit de lijst gefilterd 10 van de 12 groen (melding "rekenmutaties: 0 van de 8 draaiende mutaties"), met een opzettelijk verlopen anker op M04 11 van de 12, en met de reparatie erin 12 van de 12. VOOR DEZE RONDE: de volledige set draaide op 3 december 2026 in een wegwerpkopie: 43 van de 43 mutaties DOOD, kritiek 33 van 33 op 100 procent, belangrijk 10 van 10, EINDOORDEEL PASS. Twee mutaties staan met reden op overgeslagen (K23 en B01 noemen een EXPORT om en breken dan de import in plaats van de regel te meten); hun invarianten zijn door Q01 tot Q03 overgenomen. Van de ACHTTIEN klassen van paragraaf 63 zijn er nu ELF gedekt; de ZEVEN ongedekte staan in de code met per klasse de reden en de proef drukt ze zelf af. ZES van de acht nieuwe mutaties overleefden eerst: twee waren verkeerd geankerd (een no-op door een dubbele objectsleutel, en een anker op de verkeerde controle), twee overleefden door een niet-geregistreerde bundel, en VIER waren echte gaten in de toetsdekking. Alle vier zijn gedicht met een toets die de mutatie aantoonbaar vangt, waaronder 14 nieuwe toetsen op machineleesbareStand() met een asymmetrische invoer en vier die eisen dat de detectieproef KAN falen. Drie nieuwe haken in het harnas eisen dat elk bundelpad bestaat en elk anker precies een keer voorkomt',
  },
  {
    id: 'ACC-04', herkomst: 'FC §64', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Browseracceptatie: twaalf reizen op desktop en mobiel, plus veertien nieuwe ketenreizen',
    acceptatie: 'de volledige keten, niet uitsluitend frontend',
    implementatie: ['scripts/browsertest-twaalf.mjs', 'scripts/browsertest-paginareis.mjs', 'scripts/browsertest-aanvraagreis.mjs', 'scripts/demonstratie.mjs', 'scripts/browsertest/veertien.mjs', 'scripts/browsertest/twaalf.mjs', 'scripts/browsertest/profielen.mjs', 'scripts/browsertest/bronuitvalreis.mjs', 'scripts/browsertest/dashboardreis.mjs', 'scripts/browsertest/propertyreis.mjs', 'scripts/browsertest/harnas.mjs'],
    test: ['scripts/browsertest/test/leadkeuze.test.mjs', 'scripts/test/demonstratie.test.mjs', 'scripts/browsertest/test/veertien.test.mjs', 'scripts/browsertest/test/profielen.test.mjs', 'scripts/browsertest/test/bronuitval.test.mjs', 'scripts/browsertest/test/dashboardreis.test.mjs', 'scripts/browsertest/test/aanleverblok.test.mjs', 'api/test/bedrijventerrein-in-de-keten.test.mjs', 'scripts/browsertest/test/propertyreis.test.mjs'],
    review: null,
    afhankelijk: ['NIV-04'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'DE PROPERTY-UITKOMST IS ER OP 6 DECEMBER 2026 BIJ GEKOMEN, en dat was G-b1b4f005: nagemeten gaven de vier browserscripts die dat gat noemt NUL treffers op bouwjaar, dakoppervlak of gebouwkenmerk. scripts/browsertest/propertyreis.mjs wijst die uitkomst nu aan IN HET DOCUMENT DAT DE BEZOEKER KRIJGT, op desktop en mobiel, over twee gevallen: een bedrijfspand met pandidentiteit in de BAG en een individueel appartement in een pand met meer verblijfsobjecten. EINDOORDEEL PASS over 4 gevallen in 2 helften; document in de browser true (150 kB en 137 kB application/pdf), dezelfde verwijzing ZONDER handtekening HTTP 404, vingerafdruk gelijk true. DE KETEN IS DICHTGEMAAKT MET EEN VINGERAFDRUK, want een PDF is in Chrome niet uit het document te lezen: de PAGINA haalt het document met fetch() uit de oorsprong van de site en hasht het in crypto.subtle, de reis hasht dezelfde verwijzing, en de tekstmeting geldt alleen bij gelijke hashes — anders zou de tekst van een bestand komen dat de browser nooit heeft gezien, en dat is dezelfde meetfout als een Firefox-USER-AGENT. Bij het appartement staan alle zes geeiste posten op ja, waaronder de dakweigering MET haar grond ("dak hoort bij het gebouw en niet bij een woning", 30 eenheden onder dit dak) en de post die een belofte VERBIEDT: een document dat na de weigering alsnog een opbrengst voor die ene woning belooft, is rood. GEEN WAARDE GEPIND: er staat nergens een bouwjaar of een aantal vierkante meters, alleen de eigenschap dat een viercijferig jaartal of een getal met m2 in de KOLOM van zijn label staat — en die kolomlezer is een gemeten reparatie, want in dit document staat de waarde op de regel BOVEN het label en een plat patroon leest er niets. TWEEDE MOTOR NIET GEMETEN, als derde stand en niet als pass: Gecko is op deze machine op acht kandidaatpaden niet aanwezig; de technische voorbereiding staat er wel (geckohelft() leent firefox-bidi.mjs) en een Firefox-USER-AGENT vult die helft uitdrukkelijk niet. 17 toetsen op de lezer en het oordeel, zonder browser en zonder netwerk, met de echte opmaak als fixture; regressieproef gedaan: met het weigeringspatroon terug op de letterlijke woorden van toerekening.mjs en zonder woordgrens voor het oppervlaklabel 14 van de 17, met de aangescherpte patronen 17 van de 17. DE OPSTELLING IS NIET VOOR DE VIJFDE KEER UITGESCHREVEN: scripts/browsertest/harnas.mjs draagt de serverstart, de browserstart en de echte aanvraag die vier scripts inline hadden; die vier zijn niet omgebouwd omdat zij groen zijn en hun toetsen het OORDEEL meten en niet deze opstelling. BEVINDING UIT DEZE REIS, en zij is niet weggepoetst: het kerndocument van een PAND draagt het bouwjaar en het oppervlak van het object NIET. Oorzaak gemeten: MODULES in scripts/rapport/modules.mjs geeft gebouwkenmerken kern: false, dus kernSecties() laat die module weg, en de technische bijlage wordt alleen door scripts/rapport/cli.mjs gerenderd terwijl de webweg GET /r/:id alleen de kern levert. De reis EIST die posten daar niet en MELDT ze met die oorzaak, en zij wordt rood zodra zo een melding verouderd is doordat de post er wel komt te staan. VOOR DEZE RONDE — HERMETEN op 5 december 2026: 24 van de 24 reizen groen — twaalf paginas maal twee profielen, over zeven paginafamilies (gemeente 2, kennis 8, oplossing 2, overzicht 2, regio 2, sector 6, toepassing 2). DE MOBIELE HELFT IS NU WERKELIJK MOBIEL: zij stond als twee ternaries in de paginareis (breedte 390, vlag mobile, pixelratio 2) en droeg geen pixelratio van een telefoon, geen aanraakscherm en geen mobiele User-Agent; het profiel komt sinds deze ronde uit het MOBIEL-profiel van scripts/seo/lib/echte-browser.mjs via scripts/browsertest/profielen.mjs — iPhone 14 als CDP-emulatie, viewport 390x844, pixelratio 3, aanraakscherm aan en de UA via Emulation.setUserAgentOverride, met de verbinding van echte Chrome. 11 toetsen pinnen die KOPPELING en geen enkel getal; de halve meting terugzetten maakt die suite 7/4. DE VEERTIEN UITBREIDINGEN VAN PARAGRAAF 64 ZIJN NU EEN METING EN GEEN PROZA: scripts/browsertest/veertien.mjs leest de opsomming uit paragraaf 64 van de order zelf, legt het register aan beide kanten tegen die lijst aan, eist per post een grond en een BESTAAND meetpunt, en legt elke genoemde zoekintentie tegen scripts/browsertest/twaalf.mjs. Uitslag 5 december 2026: 14 van de 14 gedekt, 0 gaten, 0 verdwaalde posten, EINDOORDEEL DEKKING VOLLEDIG — 8 BROWSERREIS, 5 KETENMETING, 1 NIET VAN TOEPASSING. DRIE VAN DE VIER OPENSTAANDE REIZEN ZIJN GESLOTEN. (1) BEDRIJVENTERREINRAPPORTAGE: de grond hield en is weggenomen. Het formulier kende geen veld voor een terrein en valideer() liet een meegestuurde bedrijventerrein STIL vallen; het veld bestaat nu, verschijnt bij precies een vastgoedtype, wordt leeggemaakt zodra het verdwijnt, geldt NIET als locatie, staat in de bewaarde aanvraag en komt in de lead met herkomstklasse DOOR_GEBRUIKER_VERSTREKT plus het eigen signaal bedrijventerrein_benoemd. Gemeten op /sectoren/bedrijventerreinen: 21 van de 21 stappen op desktop 1440 en 21 van de 21 op het mobiele profiel, met de terreinnaam terug uit de lead van DIE reis. Het veld belooft niets extra: bedrijventerrein is in contracten.mjs een vastgoedtype met entiteit gebied, dus de rapportage gaat over de GEMEENTE, en dat staat letterlijk onder het veld. (2) GEGEVENSUPLOAD: de grond was verouderd. POST /r/:id/upload bestaat sinds commit 625ffb75 en het publieke statusantwoord noemt hem zelf in het veld documenten, maar geen enkele pagina bediende hem — op het statusscherm stond Een jaarnota aanleveren als tekst in een lijstje. Het aanleverblok staat er nu, naast BEIDE uitkomsten en niet alleen bij GEREED, want MAG_AANLEVEREN is {GEREED, ONVOLDOENDE_DATA} en juist bij te weinig gegevens is aanleveren het punt. De reis zet met DOM.setFileInputFiles een echt bestand in een echt bestandsveld en keurt de lijst die de route DAARNA teruggeeft: gemeten text/csv, 79 bytes, HTTP 201, op beide helften. De grenzen op het scherm komen van de server (5 MB, 10 documenten, vijf toegestane soorten) en staan niet als tweede lijst in de pagina. (3) BRONUITVAL: de grond was verouderd — de reis bestond al sinds commit 6bd9139d — en zij meet nu BEIDE helften in plaats van alleen 1440: vier ronden, tweemaal bron UIT via RAPPORT_TIMEOUT_MS=1 en tweemaal bron AAN als tegenproef, EINDOORDEEL PASS, melding van aard bron en de reis loopt niet door naar de objectstap. DE VIERDE REIS IS GEMETEN NIET VAN TOEPASSING EN GEEN GAT: een Authority-product is geen klantreis, en dat is te meten — de licentiepoort van die producten kent precies twee uitgiftestanden, INTERN en GESLOTEN, en geen publieke; de bestanden gaan naar uitvoer/authority/producten en railpack.json sluit uitvoer en uitvoer/** uit van het gepubliceerde artefact. Die drie metingen zitten IN het eindoordeel van veertien.mjs, dus een publieke uitgiftestand maakt deze post weer een gat. TWEE REIZEN DIE HET GATENREGISTER ALS ONTBREKEND NOTEERDE, BESTAAN NU OOK. (a) HET DASHBOARD, G-8585b073: "er is geen browserreis voor het Dashboard terwijl paragraaf 64 die op desktop en mobiel eist", met een sonde op /beheer/ in browsertest-twaalf.mjs. De verleiding was om het dashboard als ketenmeting te classificeren omdat het een beheerscherm achter een sleutel is, en dat zou een acceptatiecriterium bijstellen zodat een bestaande meting erin past. scripts/browsertest/dashboardreis.mjs probeert eerst een VERKEERDE sleutel — een beheerscherm dat dan opengaat is het ergste wat hier kan gebeuren en dat is alleen te zien door het te proberen — opent hem daarna met de juiste, doet een ECHTE gebiedsaanvraag BUITEN de browser om, en eist dat de rapportagetelling op het scherm MEEBEWEEGT; anders meet de reis de lege staat. Gemeten 5 december 2026: beide helften PASS, telling 0 naar 1 en 1 naar 2, 14 van de 14 panelen met inhoud, weigeringstekst "geen geldige beheersleutel". (b) DE NIVEAUOVERGANG 1 NAAR 2, G-302df785: "browseracceptatie van de niveauovergangen: het beheerscherm bestaat en de niveauroutes zitten erachter". Dezelfde reis opent het dossier van DIE rapportage — op het veld dossier-telling en niet op "de eerste in de lijst", want die val heeft dit harnas eerder een valse PASS gekost — verzet naar UITGENODIGD_VOOR_GEGEVENS, probeert dan GEGEVENS_ONTVANGEN ZONDER gegeven en krijgt de weigering MET de voorwaarde uit de overgangstabel ("er is nog geen enkel gegeven aangeleverd"), legt een gegeven vast en haalt dezelfde overgang daarna wel. Die laatste stap is de tegenproef: een route die altijd weigert, weigert ook terecht. 27 toetsen op het oordeel van die reis, elk veld drietallig, waarbij NIET GEMETEN even rood is als fout. WAT BEWUST KETENMETING BLIJFT, met de reden in het register: niveau 2 naar 3 en businesscase naar offertevoorbereiding hangen niet op de browser maar op de GEGEVENS — de overgangstabel eist hoogste_niveau groter of gelijk aan VERDIEPING respectievelijk een vastgelegde businesscase — en die sets zet scripts/demonstratie.mjs synthetisch klaar per klanttype; hun profielvelden staan daarom op false en niet op null, want het is GEMETEN niet in een browser gedaan. Verder blijven verlopen rapportagelink, ongeldige adresselectie en onvolledige klantgegevens ketenmeting, omdat een browser die invoer niet kan aanbieden: een verlopen link vraagt een verzette klok, en bevestigen ZONDER vraag of een vbo-id uit een andere vraag zit niet in wat de pagina voorzet. 21 toetsen op het register, waaronder vijf negatieve proeven: een vijftiende regel in paragraaf 64 wordt een gat, een weggelaten regel maakt een post verdwaald, een onbestaand meetpunt maakt elke post rood, een artefact dat uitvoer/ meeneemt geeft false, en producten buiten uitvoer/ geven false. 13 toetsen op de terreinketen; de drie regels van die reparatie uithalen maakt die suite 10/3 respectievelijk 9/4. 10 toetsen op het aanleverblok: zij meten de STRUCTUUR die een browserreis niet kan halen — het blok staat niet binnen status-klaar en beide uitkomstfuncties starten de aanlevering — want de uitkomst ONVOLDOENDE_DATA is in een browser niet af te dwingen zonder een adres te verzinnen dat gegarandeerd te weinig oplevert, en zulk een adres is een pin die bij de eerste databron-update omvalt. De aanleveraanroep uit toonLeeg() halen maakt die suite 9/1. DE HELE SUITE op 5 december 2026: 6861 toetsen, 0 fouten, 5 overgeslagen met reden (drie vragen een voorbeeldmap die hier niet staat, twee planten een overtreding en draaien serieel in de oplevering)',
  },
  {
    id: 'ACC-05', herkomst: 'FC §65', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Schaalbaarheid onder gecontroleerde lokale belasting, twaalf onderdelen, acht grootheden',
    acceptatie: 'geen belastingtest op externe bronnen',
    implementatie: ['scripts/qa/schaalbaarheid.mjs', 'scripts/belastingproef.mjs'],
    test: ['scripts/qa/test/schaalbaarheid.test.mjs'],
    review: 'uitvoer/reviews-ronde3/23-schaalbaarheid.md',
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'HERMETEN op 5 december 2026 met node scripts/qa/schaalbaarheid.mjs --licht --json: GEMETEN 10 van de 12 onderdelen van FC paragraaf 65, met alle acht grootheden per onderdeel en foutpercentage 0 op alle tien. 1 NIET VAN TOEPASSING: er IS geen database (gemeten: de wortel-package.json draagt nul databaseafhankelijkheden). 1 NIET GEMETEN met reden: de SEO-bouw schrijft gecommitte HTML in de repositorywortel, en die in een belastingproef draaien zou de werkboom veranderen terwijl er meerdere sessies in deze repository werken; wat van die laag WEL is gemeten is de statische uitlevering via start.mjs --controleer, en dat staat in de uitvoer. Gemeten in deze ronde onder andere: wachtrij 40 bemonsteringen, geografische queries 10 van 10 met HTTP {"200":10}, PDF-generatie 5 van 5, scheduler 2 cycli met 0 verzoeken naar buiten, idempotentiegrendel, piek procesboom 1.210,8 MB tegenover 203,3 MB voor het serverproces alleen over 45 bemonsteringen - dus 1.007,5 MB BUITEN dat proces - en 12 rapportagemappen met gemiddeld 407.823 bytes. Herstelgedrag: na alle belasting kwam een nieuwe rapportage GEREED in 2.023 ms. Elk onderdeel zegt hoeveel verzoeken naar buiten het per eenheid kost; de aantallen zijn klein en instelbaar. DE ONAFHANKELIJKE SCHAALBAARHEIDSREVIEW VAN PARAGRAAF 66 VOND 18 BEVINDINGEN OVER HET INSTRUMENT ZELF, 1 kritiek en 7 hoog, en die stonden tot nu open. NAGEMETEN OP DE CODE ZIJN ZIJ ALLE ZES HOOFDZAKEN NU DOORGEVOERD: (1) de vier onvalideerde wachtrijgrenzen lopen over één lezer, grensUitOmgeving() in api/rapport/omgeving.js, met een onder- EN een bovengrens en een console.warn per afwijzing; (2) het geheugen draagt twee namen - geheugen_piek_eigen_proces_mb met is_ondergrens true naast geheugen_piek_procesboom_mb over de hele procesboom, uit DEZELFDE bemonsteringen; (3) onderdeel 2 draagt gemeten_weg met PROFIELCACHE of TELWEG per gemeente en zegt dat de ongecachete telweg NIET is gemeten; (4) ruimVerlopenOp() is begrensd op max_per_ronde met voortgang; (5) lijst() draagt afgekapt, limiet, geteld_over en per_status_over_alles, zodat een totaal van 5.000 niet meer naast een verdeling van 200 kan staan; (6) het kwantielvoorbehoud hangt aan de VORM en niet aan n < 20 - elk kwantiel draagt zijn positie ("de 19e van 20"). DRIE DEFECTEN DIE GEEN REVIEWER HAD AANGEWEZEN, deze sessie gemeten en gerepareerd. (a) DE PROEF MAT EEN SERVER DIE ZIJ NIET HAD GESTART. Met een vreemde server op de gevraagde poort - twee van de circa 55 werkbomen op deze machine die deze proef naast elkaar draaien is genoeg - stierf onze eigen ontwikkelserver op EADDRINUSE, antwoordde de vreemde met 200 en liep de proef volledig door: exitcode 0, een dossier met GEMETEN 4/12, p50/p90/p95 over tien geografische queries van een ANDER proces, onderdeel 3, 5, 6 en 8 op geen beheersleutel en geheugen null. Die vier onderdelen zijn precies de vier die de meting van 5 december als GEEN METING meldde en die aan een race werden toegeschreven. kiesPoort() haalt de poort nu bij het besturingssysteem op - --poort blijft een verzoek dat wordt ingewilligd als de poort vrij is - en wachtTotLuistert() erkent een antwoord pas als opstelling wanneer ons EIGEN kindproces op zijn eigen stdout meldt dat het daar luistert; het dossier draagt poort, poort_gevraagd, poort_gekozen_door, poort_waarom, server_pid en eigen_server_waarom. Nagemeten op dezelfde reproductie: 4/12 wordt 10/12 op een eigen server. (b) EEN FOUT ZONDER CODE IS GEEN METING: onderdeel 4 meldde fouten 10 van 10 en foutpercentage 100 met als enige toelichting "uitkomsten {}", omdat die verdeling alleen over de GESLAAGDE antwoorden werd gemaakt; statusverdeling() gaat nu over alle pogingen, met 0 als eigen code voor "geen antwoord". (c) DE NAAD-TOETS OP DE PROCESBOOM BEWEES ZIJN EIGEN NAAM NIET: de voorwaarde boom.length >= 3 wordt ook zonder kleinkind gehaald, want spawnSync(ps) is op het moment van meten zelf een kindproces - nagemeten 10 ms na het starten van het kind: boom.length 3 met [node, ps, node]. Het kleinkind meldt nu zijn eigen PID en die PID moet in de boom staan. BEWIJS NA DE REPARATIE: scripts/qa/test/schaalbaarheid.test.mjs 19/19 en scripts/qa/test/schaalbaarheid-instrument.test.mjs 40/40, de hele map scripts/qa/test/ 193/193, docs/strategisch-dossier/test/ 216/216. En elke reparatie is rood zonder zichzelf: met de pre-reparatiebron gaat het instrument van 40/40 naar 28 PASS, 3 FAIL en 9 geannuleerd, en een boomOnder() die alleen de eerste laag kinderen telt komt door de OUDE NAAD-toets heen (1/1 PASS) en valt op de nieuwe om met "het KLEINKIND zit niet in de boom"',
  },
  {
    id: 'ACC-06', herkomst: 'FC §66', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Onafhankelijke reviews over negentien gebieden, die actief proberen de implementatie te laten falen',
    acceptatie: 'bevestigde kritieke bevindingen hersteld en de betrokken toetsen opnieuw gedraaid',
    implementatie: ['uitvoer/reviews-ronde3/', 'scripts/qa/reviewrol.mjs', 'scripts/qa/kritieke-bevindingen.json', 'docs/strategisch-dossier/reviewbevindingen.md'],
    test: ['scripts/qa/test/reviewrol.test.mjs', 'scripts/qa/test/reviewrol-hertoets.test.mjs', 'scripts/seo/test/areaserved-uitgeleverd.test.mjs'],
    review: 'uitvoer/reviews-ronde3/00-eindreview.md',
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'ALLE NEGENTIEN gebieden apart gereviewd door gespecialiseerde onafhankelijke reviewers, elk read-only en elk verplicht een faalscenario te LATEN ZIEN en op te schrijven wat hij NIET kon meten. Uitkomst: 30 kritieke bevindingen over 17 gebieden, plus tientallen hoge. Twee gebieden kwamen zonder kritieke bevinding door: commerciele functionaliteit en SEO. ELKE BEVINDING STOND NAAST GROENE TOETSEN (de suite op 3.592 zonder fouten; de gebiedssuites ook: capaciteit 298/298, financieel 200/200, privacy 93/93, commercieel 232/232, rapportage 209/209, authority 133/133, scheduler 125/125). AFGEROND OP 5 DECEMBER 2026, en de oude grond van dit veld was verouderd: hij zei NEGENTIEN bevindingen OPEN en dat was de stand van 3 december. GEMETEN: scripts/qa/kritieke-bevindingen.json draagt 30 van de 30 kritieke bevindingen met per stuk de stand en het toetsbestand, nul OPEN en nul NIET_VERANTWOORD; 28 OPGELOST en 2 DEELS_OPGELOST. node scripts/qa/reviewrol.mjs --hertoets --streng geeft exitcode 0 met EINDOORDEEL VOLLEDIG: 19/19 gereviewd en alle 24 betrokken toetsbestanden OPNIEUW GEDRAAID en groen (30 van de 30 bevindingen groen, 0 rood, 0 niet gedraaid, samen 171,6 s). DAT HERDRAAIEN IS NIEUW EN HET WAS DE ECHTE OPENSTAANDE HELFT: de rol controleerde met existsSync alleen of het genoemde toetsbestand BESTOND, zodat een bestaande maar rode, lege of niet-ladende toets even goed als HERSTELD doorkwam, terwijl §66 en het acceptatiecriterium hierboven juist de HERHALING vragen. Er is nu een vijfde stand HERSTELD_TOETS_ROOD, de uitslag is drietallig (true/false/null, waar null NIET GEDRAAID betekent) en --streng zakt zowel op een rode herhaling als op een herhaling die niet is gedraaid. Daarbij viel een val uit die het instrument zelf raakte: node zet NODE_TEST_CONTEXT in de omgeving van elk toetsbestand, en een kleinkindproces dat die variabele erft schrijft geen TAP en sluit af met exitcode 0 OOK ALS TOETSEN FALEN - gemeten met een toetsbestand dat niet eens laadt en toch groen terugkwam. De draaier wist die variabele nu. BEVINDING 8a IS DICHT: haar tweede helft (de reeds gegenereerde gemeentepaginas droegen de oude areaServed-bewering) is op het ARTEFACT gemeten in plaats van op de generator - 450 uitgeleverde paginas, 430 met een areaServed, precies 15 niet-Country-namen, en die 15 zijn exact de 11 gemeenten met een opgeleverd project uit data/bewijs/projecten-geo.json plus hun 4 provincies; 0 paginas noemen een gebied zonder bewezen werk. De nieuwe poort meet beide kanten en is bewezen: een geplante AdministrativeArea Stadskanaal gaf 4/5 met die pagina bij naam terwijl de bestaande generatorpoort 4/4 groen bleef. WAT NIET ZELF UITVOERBAAR IS, en dat zijn precies de 2 DEELS_OPGELOST: bevinding 9 (welke origin de productie gebruikt - de keuring staat op twee plekken, alle vier terugvalvormen zijn een harde fout met eigen reden, en het blok draagt www.vibeenergy.nl: null als bewuste keuze) en bevinding 10 (de API uit api/ als root - de poort MELDT dat railpack.json die dienst niet kan bouwen, de API draait vandaag). Beide zijn een uitrolbesluit over een omgeving die hier niet staat en staan als V9 en V10 in docs/RELEASE-VOORWAARDEN.md; zij zijn geen ontbrekende lokale implementatie. reviewrol.mjs meet de reviews tegen een VASTE lijst van negentien zodat een ontbrekend gebied een gat is en geen stille PASS, meldt waar zijn eigen telling afwijkt van het eindoordeel van de reviewer, en de identiteit van een bevinding komt uit de KOPREGEL van het rapport zodat een nieuwe kritieke bevinding automatisch buiten het register valt en NIET_VERANTWOORD wordt; 46 toetsen over drie bestanden pinnen dat vast (23 + 18 + 5, samen gedraaid op 5 december 2026)',
  },
  {
    id: 'ACC-07', herkomst: 'FC §67', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Commerciële eindacceptatie vanuit acht perspectieven met acht te beantwoorden vragen',
    acceptatie: 'de volledige commerciële keten is aantoonbaar bruikbaar',
    implementatie: [
      'docs/strategisch-dossier/commerciele-acceptatie.md',
      'data/inhoud/oplossing/klimaat-en-koeling.json',
      'data/inhoud/oplossing/solar-carports.json',
      'data/inhoud/oplossing/vastgoedportefeuille.json',
      'scripts/qa/negen-ingangen.mjs',
    ],
    test: [
      'docs/strategisch-dossier/test/drie-requirements-zonder-meting.test.mjs',
      'scripts/qa/test/negen-ingangen.test.mjs',
    ],
    review: null,
    afhankelijk: ['NIV-04', 'OFF-01'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'DE DRIE ONTBREKENDE COMMERCIËLE INGANGEN VAN §13 BESTAAN, GEMETEN OP 5 DECEMBER 2026. De commerciële acceptatiepoort meldde negen geaccepteerde oplossingen terwijl het gebruikersreizenrapport voor Klimaat, Solar carports en Vastgoedportefeuilles geen ZELFSTANDIGE ingang vond. Eerst gemeten welk van de drie werkelijk ontbrak: tegen data/seo/paginaclassificatie.json uit commit a536e1c1 gaven alle drie eigen_ingang FALSE — carport nul routes en nul paginas, klimaat alleen /kennis/klimaatinstallatie-en-koellast, portefeuille drie paginas van een ander paginatype (/industrie-residentieel, /toepassingen/meerdere-locaties, /project-arnhem-60). Er was dus niets te koppelen en de pagina s zijn werkelijk gemaakt, langs de bestaande weg: een inhoudsbestand onder data/inhoud/oplossing/, een route in data/seo/nationaal-doel.json en een routebesluit in scripts/seo/classificeer.mjs, zodat scripts/seo/genereer-nationaal.mjs ze bouwt en scripts/seo/integreer-conversie.mjs hun knop aansluit. Geen nieuw component en geen nieuw rapportagetype: het rapportagetype per ingang komt uit INTENTIES in scripts/rapport/intentie.mjs, dat het product van die ingang zelf al noemt — ems-verkenning draagt klimaat in rand, zonpotentieel draagt carport in rand, en portefeuillescan is het type dat /toepassingen/meerdere-locaties al droeg. Elk van de drie heeft een eigen vragenlijst in INTENTIEVOORKEUR (scripts/rapport/kwalificatie.mjs); dat is de contextspecifieke conversieflow die §13 eist. UITKOMST OVER DE DRAAIENDE OPSTELLING, node scripts/qa/negen-ingangen.mjs, website plus API plus uitgifte plus beheer op één poort, CRM en mail in TESTMODUS: 12 ingangen in plaats van 9, 10 KETEN_VOLLEDIG_DOORLOPEN tot en met de offertevoorbereiding, 2 GESTOPT_MET_REDEN en 0 GESTRAND. /solar-carports loopt volledig rond (zonpotentieel, Laan van Vollenhove 1 Zeist, controletotaal 88.504 met de projectprijzen van het harnas), /klimaat-en-koeling ook (ems-verkenning, Keulsekade 20 Utrecht). /vastgoedportefeuille STOPT MET EEN VASTGELEGDE REDEN, en die reden is gemeten en geen aanname: de eerste rapportage is daar geen document maar een VRAAG — "een rapportage over corporatiebezit vraagt een objectlijst, en die is er niet" — met in hetzelfde antwoord een ondertekende aanleverroute. Die route WERKT: de objectlijst is er over POST /r/:id/upload heen gegaan met HTTP 201, 6.102 bytes, 97 regels, en de CRM-testlead van die ingang bestaat met 10 velden, zes assen, herkomst_url /vastgoedportefeuille en klantintentie portefeuillescan. De rapportage zelf kan ook: node scripts/rapport/cli.mjs --type portefeuille --gemeente Rotterdam --portefeuille data/voorbeeld/portefeuille-voorbeeld.csv geeft GEREED met negen gerede modules en dataversie dv2-92454f8d5888fb4b. WAT ER ONTBREEKT IS DE PUBLIEKE AANVRAAGROUTE VOOR DIE LIJST, met drie gemeten vindplaatsen: de publieke JSON-grens staat op 8 kb (de inhoud van portefeuille-voorbeeld.csv in de aanvraagbody geeft HTTP 413 te_groot), valideer() in api/rapport/aanvraag.js neemt portefeuille_csv en portefeuille_naam niet over (bewijs: identieke dataversie met en zonder CSV in de body), en aanvraag/aanvraag.js biedt geen bestandsveld in de eerste stap. Die drie vallen buiten dit pakket. EN ÉÉN REGRESSIE IN HET HARNAS ZELF IS DAARBIJ GEVONDEN: het leverde vijf niveau-2-gegevens aan met als grond dat zij niveau 2 en 3 ontsluiten, maar niveau 3 eist bestaande_opwek en die werd stil vervuld door de KWALIFICATIE (heeft_zonnepanelen: false). Ingangen wiens vragenlijst die vraag niet stelt — /klimaat-en-koeling — bleven daardoor op niveau 1 met een geweigerde businesscase, terwijl /vibe-control met exact dezelfde vijf gegevens niveau 3 haalde. Het harnas levert nu bestaande_zonnepanelen mee, en de toets daarop faalt aantoonbaar zonder die zesde sleutel: stand() geeft hoogste_niveau 1 met vijf gegevens en 3 met zes, zonder enige kwalificatie. BEWIJS NA DE REPARATIE: scripts/qa/test/negen-ingangen.test.mjs 51/51, scripts/qa/negen-oplossingen.mjs 12 van 12 volledig op alle acht vragen van §18 met 0 defecten en 0 dekkingsgaten, en node scripts/seo/bouw.mjs --offline op EINDOORDEEL POORT = PASS met de claimratel ongewijzigd op 54. HIERVOOR GOLD: de acht perspectieven en de acht vragen van FC paragraaf 67, elk met een meting van 3 december 2026. Twee van de vier klanttypen lopen de volledige keten; de andere twee stoppen op een plek waar de keten zegt waarom. Drie voorwaarden beperken de uitkomst en zij zijn besluiten en geen openstaand werk: er is geen vastgestelde prijsstaffel, de vermogensbesparing kan niet worden gewaardeerd (geen van de 32 posten waardeert een kW), en er is geen enkele echte aanvraag geweest HERMETEN 4 december 2026 (§7): ook hier wees de toets naar matrix.test.mjs zonder dat die ACC-07 kent. Nu gemeten: acht genummerde perspectiefkoppen, minstens acht vragen EN minstens acht meet- of weigeringswoorden (een vraag die alleen is gesteld, is niet beantwoord), alle vier de klanttypen aanwezig, en de beperkende voorwaarden tegen het document gelegd. Daar viel een echt gat uit: het bewijsveld noemde als derde voorwaarde het ontbrekende CRM-schrijfrecht, het document noemde als derde dat er geen echte aanvraag is geweest. Beide zijn waar; er stonden dus DRIE voorwaarden in het document en een VIERDE alleen in het register. Het document draagt ze nu alle vier. 4 haken.',
  },

  /* =================================================== M · OPLEVERING ==== */
  {
    id: 'OPL-01', herkomst: 'FC §73', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Één geïntegreerd, lokaal startbaar platform met negentien onderdelen',
    acceptatie: 'geen verzameling afzonderlijke demonstraties',
    implementatie: ['scripts/start.mjs'],
    test: ['scripts/test/startprocedure.test.mjs'],
    review: null,
    afhankelijk: ['PROD-05', 'NIV-04'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'alle 19 onderdelen van FC paragraaf 73 staan op DRAAIT, gemeten op de DRAAIENDE opstelling en niet aan de broncode gevraagd. Vier onderdelen stonden bij de eerste meting op AANWEZIG_NIET_ONTSLOTEN (niveau 2, niveau 3, offertevoorbereiding, Portfolio Intelligence): modules met groene toetsen en nul aanroepers in de server. Die zijn deze ronde ontsloten',
  },
  {
    id: 'OPL-02', herkomst: 'FC §76', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Reproduceerbare commerciële demonstratie van landingspagina tot offertevoorbereiding, meerdere klanttypen',
    acceptatie: 'toont hoe Capacity, Area, Property en Opportunity Intelligence samen de uitkomst bepalen',
    implementatie: ['scripts/demonstratie.mjs'],
    test: ['scripts/test/demonstratie.test.mjs'],
    review: null,
    afhankelijk: ['OPL-01'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'de acht stappen van FC paragraaf 76 over vier klanttypen op echte BAG-adressen. Twee van de vier lopen tot en met de offertevoorbereiding: de ondernemer met controletotaal 113.336 euro en tvt 14,2 jaar, de VvE met 45.260 euro en tvt 8,0 jaar. De beheerder wordt GEWEIGERD op niveau 1 met de vraaglijst erbij, de parkmanager stopt bij de lead omdat de dakmodule niet draait bij entiteit gebied. De vier intelligencelagen staan per rapportage met hun modulestand',
  },
  {
    id: 'OPL-03', herkomst: 'FC §79 + §80', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Definitieve ZIP uit de definitieve gecontroleerde commit, met volledig manifest',
    acceptatie: 'exacte Final SHA, schone werkboom, juiste artefactaantallen, geldige checksums, onafhankelijk uitgepakt en geverifieerd',
    implementatie: ['scripts/eindoplevering.mjs', 'scripts/oplevering.mjs', 'scripts/pakket.mjs'],
    test: ['scripts/test/eindoplevering.test.mjs', 'scripts/test/oplevering-consistentie.test.mjs'],
    review: null,
    afhankelijk: ['FUND-02'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'de ZIP is gebouwd uit een SCHONE werkboom: 775 bestanden plus MANIFEST.txt, 22.249.844 bytes, alle 37 onderdelen van FC paragraaf 79 gevuld. De tien controles van paragraaf 80 zijn gedraaid: werkboom schoon voor EN na, zestien metingen waarvan dertien blokkerend alle op PASS, en de ZIP is ONAFHANKELIJK uitgepakt — 775 manifestregels nagerekend met 0 afwijkingen, beide kanten op (ook of de ZIP een bestand draagt dat niet in het manifest staat). De geheimenscan van het pakket staat schoon, met zeven toegelaten adressen die elk met hun grond in het manifest staan. Hij ligt op het bureaublad met een identieke kopie in uitvoer/',
  },
  {
    id: 'OPL-04', herkomst: 'FC §77', prioriteit: PRIORITEIT.P0,
    beschrijving: 'Minimale resterende directie-actielijst met elf velden per actie, uitsluitend wat menselijke toegang vraagt',
    acceptatie: 'alle zelfstandig uitvoerbare taken verwijderd; gerelateerde acties gecombineerd; één centrale activeringsprocedure',
    implementatie: [
      'docs/strategisch-dossier/directie-actielijst.md',
      'scripts/activeer.mjs',
      'scripts/activeringsstappen.mjs',
      'scripts/activeringsgrenzen.mjs',
      'docs/strategisch-dossier/gaten/reconciliatie.mjs',
    ],
    test: [
      'docs/strategisch-dossier/test/drie-requirements-zonder-meting.test.mjs',
      'scripts/test/activeringsprocedure.test.mjs',
      'docs/strategisch-dossier/test/reconciliatie.test.mjs',
    ],
    review: null,
    afhankelijk: ['PROD-07'], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'OP LOKAAL_OPERATIONEEL GEZET OP 6 DECEMBER 2026, en de grond is een meting en geen '
      + 'herlezing. Dit requirement heeft DRIE acceptatie-onderdelen en alle drie zijn nagemeten: '
      + '(1) ALLE ZELFSTANDIG UITVOERBARE TAKEN VERWIJDERD — node docs/strategisch-dossier/'
      + 'verantwoording.mjs --json meet 0 ZELF_UITVOERBAAR_OPEN over 303 verantwoorde gaten, met '
      + '256 AANTOONBAAR_OPGELOST, 18 DUBBEL, 25 EXTERN_GEBLOKKEERD, 4 NIET_VAN_TOEPASSING, 0 '
      + 'BELEGD_BIJ_ANDER_PAKKET en 0 tegenstrijdig. De laatste vier gaten lagen op eigendomsgrenzen '
      + 'en niet op een blokkade, en zijn in deze ronde gedicht: G-13b4726d (de objectlijst wordt '
      + 'bewaard, met een versie per levering en onder de bestaande bewaartermijn), G-e5e7a550 '
      + '(corporatiebezit is contractgebonden vastgelegd in plaats van aan een toevalligheid te '
      + 'hangen), G-0f9bad77 (twee poorten van bedrijventerreinrapportage gerepareerd; de vlag '
      + 'blijft uit op een PUBLICATIEBESLUIT en niet op een gebrek) en G-daef74dd (de hero-CTA is '
      + 'op 369 pagina\'s aangesloten). '
      + '(2) GERELATEERDE ACTIES GECOMBINEERD — acht gecombineerde acties A1 tot A8, elk met de elf '
      + 'velden van FC paragraaf 77, per actie over alle elf afzonderlijk gemeten en niet op het '
      + 'totaal: een actie zonder rollback of zonder activeringstest is niet door iemand anders uit '
      + 'te voeren dan de schrijver. '
      + '(3) ÉÉN CENTRALE ACTIVERINGSPROCEDURE — scripts/activeer.mjs, gemeten 15 GOED en 0 FOUT in '
      + 'preflight en 15 GOED en 0 FOUT in droogloop met de API op een vrije poort. '
      + 'EN ÉÉN POST IS ERBIJ GEKOMEN IN PLAATS VAN VERDWENEN: V10, veertig interne documenten die '
      + 'al op origin/main staan. Dat is GEEN zelfstandig uitvoerbare taak — weghalen uit de '
      + 'historie van een publieke repository is een destructieve historiewijziging — en het hoort '
      + 'dus juist op deze lijst. Gemeten per categorie: van Vertrouwelijke prijsconfiguratie, '
      + 'Persoonsgegevens en CRM-configuratie staat er nul op origin/main. '
      + 'WAT DE VORIGE STAND HIER ZEI, en waarom die juist was op zijn eigen dag: op 5 december '
      + 'stonden er NEGENENDERTIG zelf uitvoerbare gaten open, en de releasepoort stond groen op een '
      + 'administratieve constructie — criterium 3 rekende zelf_uitvoerbaar = open MIN belegd MIN '
      + 'extern, en met 47 gaten onder BELEGD kwam dat op 69 - 47 - 22 = 0 uit. Met BELEGD als '
      + 'eindstand afgeschaft mat diezelfde poort 39 van de 62 open gaten als zelf uitvoerbaar en '
      + 'meldde NIET GEHAALD. Die 39 zijn nu nul, en dat is langs dezelfde poort gemeten en niet '
      + 'langs een nieuwe. §11: "De status BELEGD_BIJ_ANDER_PAKKET is geen definitieve eindstatus." '
      + 'Hij staat op nul en is afgeschaft. '
      + 'EN WAT ER OP 5 DECEMBER IS BIJGEKOMEN (FA paragraaf 24): dezelfde opdracht draait de '
      + 'vijftien onderdelen van de productievoorbereiding in vier modi — gemeten 15 GOED en 0 FOUT in preflight, en 15 GOED en 0 FOUT in droogloop met de API op een vrije poort. Zie PROD-07 voor de procedure zelf. Dat bewijs staat hier omdat het is gemeten, en het verandert de status NIET: een werkende activeringsprocedure heft de 39 openstaande zelf uitvoerbare gaten niet op. TERUGGEZET NAAR GEDEELTELIJK OP 5 DECEMBER 2026, en de grond is een meting en geen herlezing. Het acceptatiecriterium van dit requirement is "alle zelfstandig uitvoerbare taken verwijderd", en de §11-reconciliatie van de 47 overgedragen gaten weerspreekt dat. Gemeten met node docs/strategisch-dossier/gaten/reconciliatie.mjs en node docs/strategisch-dossier/verantwoording.mjs: van de 47 gaten die de vorige oplevering als BELEGD_BIJ_ANDER_PAKKET afsloot, zijn er ACHT bij meting van klasse veranderd — zes aantoonbaar opgelost, een aantoonbaar extern geblokkeerd en een dubbel met verwijzing — en staan er NEGENENDERTIG open die zelfstandig uitvoerbaar zijn. De elf pakketten waarnaar zij waren doorgeschoven zijn samengevoegd, dus is er geen eigenaar meer om naar te verwijzen; de eigen sonde van elk van die 39 regels is in deze run opnieuw uitgevoerd en meet het gebrek nog. DE RELEASEPOORT STOND HIEROP GROEN OP EEN ADMINISTRATIEVE CONSTRUCTIE: criterium 3 van scripts/release/eindcriteria.mjs ("Nul zelfstandig uitvoerbare openstaande gaten") rekent zelf_uitvoerbaar = open MIN belegd MIN extern, en met 47 gaten onder BELEGD kwam dat op 69 - 47 - 22 = 0 uit, dus GEHAALD. Met BELEGD als eindstand afgeschaft meet diezelfde poort 39 van de 62 open gaten als zelf uitvoerbaar en meldt NIET GEHAALD. Die twee uitslagen zijn beide gemeten, voor en na, en zij zijn het bewijs dat dit requirement niet op LOKAAL_OPERATIONEEL hoorde te staan. Criterium 1 van dezelfde poort gaat met dit requirement mee om en meldt nu "1 van de 10 zijn zelf uitvoerbaar: OPL-04"; de negen andere gedeeltelijke requirements zijn gemeten alle negen NIET zelf uitvoerbaar. §11: "De status BELEGD_BIJ_ANDER_PAKKET is geen definitieve eindstatus. Geen openstaande overdrachten tussen pakketten. Geen administratieve afsluiting." WAT WEL STAAT, en dat blijft staan: vijf gecombineerde acties, elk met de elf velden van FC paragraaf 77. Alles wat zelfstandig kon worden gedaan is eruit gehaald en gedaan. Een centrale activeringsprocedure staat klaar: scripts/activeer.mjs leest per dienst of de sleutel er is, doet uitsluitend leesverzoeken, drukt geen sleutel af en kent gradatie E nooit toe. Gemeten: 7 diensten zonder sleutel, 5 open bronnen bereikbaar (PDOK 200, PDOK locatieserver 200, 3DBAG 200, PVGIS 200, IBIS 302) HERMETEN 4 december 2026 (§7): zelfde zelfrefererende toetsverwijzing, nu vervangen. Gemeten per actie over alle elf velden van paragraaf 77 afzonderlijk — niet op het totaal, want een actie zonder rollback of zonder activeringstest is niet door iemand anders uit te voeren dan de schrijver. Alle acties dragen alle elf. Plus: de lijst verantwoordt wat eruit is gehaald omdat het zelfstandig kon, en activeer.mjs bestaat EN drukt geen sleutelwaarde af — dat laatste is als negatieve haak gemeten, want een activeringsprocedure die een sleutel in een logboek zet is zelf een lek. 3 haken.',
  },
  {
    /* ========================================================================
       OPL-05 — §12 VAN DE FINAL ACTIVATION ORDER
       ------------------------------------------------------------------------
       WAAROM DIT EEN EIGEN ID KRIJGT EN NIET ONDER OPL-01..04 WORDT GESCHOVEN.
       §12 vraagt iets wat geen van die vier als acceptatiecriterium draagt: dat
       de VOORTGANGSRAPPORTAGE zelf uit één bron leest. OPL-01 tot OPL-04 gaan
       over de oplevering, de reproduceerbaarheid, de ZIP en de actielijst; geen
       van hen wordt rood van een verouderd getal in een dossierdocument. Dat is
       gemeten en niet beredeneerd: de statustabel van §5 stond maanden
       verkeerd terwijl alle vier die requirements groen waren.

       EN WAAROM GEEN NIEUW COMPONENT. De POORT is nieuw, de BRONNEN niet: zij
       leest requirements.mjs, verantwoording.mjs, reviewrol.mjs, toets.mjs,
       negen-oplossingen.mjs, eindcriteria.mjs en de twee geo-bestanden die er
       al waren. Zij voegt geen tweede telling toe; zij legt de documenten tegen
       de tellingen die er al zijn.
       ====================================================================== */
    id: 'OPL-05', herkomst: 'FA §12', prioriteit: PRIORITEIT.P1,
    beschrijving: 'Eén centrale bron voor de voortgangsrapportage: elk aantal in een dossierdocument komt uit een leesbare bron of staat er als gedateerde momentopname',
    acceptatie: 'geen vastgepind aantal dat per release met de hand moet worden bijgewerkt; de acht posten van §12 worden elk tegen hun bron gelegd; een verouderd aantal maakt de poort rood',
    implementatie: [
      'docs/strategisch-dossier/directiesamenvatting-poort.mjs',
      'docs/strategisch-dossier/eindrapport.md',
      'docs/strategisch-dossier/scopedekking.md',
    ],
    test: ['docs/strategisch-dossier/test/directiesamenvatting-poort.test.mjs'],
    review: null,
    afhankelijk: [], status: STATUS.LOKAAL_OPERATIONEEL,
    bewijs: 'GEMETEN OP 6 DECEMBER 2026, en de poort vond zes echte verouderingen voordat er iets was gerepareerd. '
      + 'node docs/strategisch-dossier/directiesamenvatting-poort.mjs leest de acht posten die §12 opsomt, elk uit een bron die bij elke run opnieuw wordt gelezen: requirementsaantallen en statuswaarden uit requirements.mjs, testaantallen uit scripts/toets.mjs, reviewstatus uit rol() in scripts/qa/reviewrol.mjs, geografische dekking uit data/geo/gemeenten.json en provincies.json, commerciële acceptatie uit scripts/qa/negen-oplossingen.mjs --json, releasevoorwaarden uit scripts/release/eindcriteria.mjs --json en externe afhankelijkheden uit verantwoord().per_klasse. '
      + 'DRIE UITSLAGEN PER CLAIM en niet twee: UIT_DE_BRON, GEDATEERDE_MOMENTOPNAME of VEROUDERD — plus NIET_GEMETEN voor een bron die in deze run niet is gelezen, AFDRUK voor een treffer in een codeblok en OPDRACHT voor een opdrachtdocument. Alleen VEROUDERD maakt de poort rood. De scherpste regel erin: EEN BRONVERMELDING IS GEEN MOMENTOPNAME. "Gemeten met <commando> op <datum>" beweert dat het getal de stand IS en moet dus kloppen; alleen een woord dat zegt dat het getal bij een voorbij moment hoort (momentopname, achterhaald, verouderd, ...) mag een afwijking verschonen. Zonder dat onderscheid kon deze poort nooit rood worden. '
      + 'DE EERSTE RUN GAF 6 VEROUDERD over 2 documenten, en elk van de zes is nagemeten: eindrapport.md §5 droeg "66 requirements, elk met één eindstatus" terwijl de matrix 71 mat, en de statustabel eronder droeg 53 lokaal operationeel en 1 wachtend op activering terwijl de matrix 57 en 2 mat — één dag na de reparatie die die tabel op 66 bijwerkte. scopedekking.md droeg "36 LOKAAL_OPERATIONEEL en 22 GEDEELTELIJK over 63 requirements" als lopende tekst. Beide documenten zijn gerepareerd door de getallen uit de alinea te HALEN en het commando ervoor te zetten, met de voorbije standen in een gedateerd en zelfmarkerend blok. Na de reparatie: 0 VEROUDERD, STAND = PASS. '
      + 'DRIE VALSE BEVINDINGEN UIT DIE EERSTE RUN ZIJN WEGGENOMEN DOOR DE SONDE SCHERPER TE MAKEN EN NIET ZWAKKER. (1) `1 VOLLEDIG_OPERATIONEEL` werd twee keer als statustelling gelezen; beide keren stond het TUSSEN BACKTICKS als de waarde die een geplante fout zou hebben gemeld — het bewijs onder een toets. Een getal in een code-span is een aanhaling en geen telling. (2) "24 toetsbestanden dekken 30 bevindingen" werd als het bestandsaantal van de hele suite gelezen; een telling over de suite noemt nu de suite. (3) Een adjacent citaatblok markeerde zijn buur als momentopname — en twee van die buren in dit dossier dragen beide een datum en een markeerwoord en betekenen het omgekeerde van elkaar ("de getallen hierboven zijn achterhaald" tegenover "deze tabel WAS verouderd"). Een blok markeert nu zichzelf. '
      + 'EN DE BRON ZELF IS OOK GEKEURD: de post geografische dekking vergelijkt het vastgelegde `aantal` met de eigen lijstlengte, want een aantal dat niet met zijn eigen lijst klopt is zelf een vastgepind getal. Gemeten: gemeenten 342 = 342, provincies 12 = 12, bron_in_strijd false. '
      + 'DE OMGEKEERDE PROEF IS GEDRAAID en staat als eigen geval in de toets: een wegwerpdossier met één document dat een getal draagt dat de bron zeker niet meet, maakt de poort FAIL met dat getal in de verouderdenlijst; hetzelfde getal MET een gedateerde markering geeft PASS. Zonder die twee gevallen bewijst een groene poort niets. Toets: docs/strategisch-dossier/test/directiesamenvatting-poort.test.mjs 23/23. '
      + 'WAT ZIJ NIET DOET, met de reden erbij: de vier opdrachtdocumenten (NN-opdracht-*.md) blijven buiten de meting — hun getallen zijn de woorden van de opdrachtgever en geen meting van deze repository — en de clustertelling van externe-blokkades.md blijft onaangeroerd, omdat dat document CLUSTERS telt in een eigen A/B/C-indeling en het register GATEN telt in de eindstanden van §11. Die twee eenheden tegen elkaar leggen is hoe een verkeerd getal wordt geboren. '
      + 'STATUS LOKAAL_OPERATIONEEL en niet VOLLEDIG_OPERATIONEEL: er is niets gepusht en niets uitgerold.',
  },
];

/* ============================================================================
   DE CONTROLESTAND
   ========================================================================== */
export function controleer({ wortel = WORTEL } = {}) {
  const fouten = [];
  const ids = new Set();

  for (const r of REQUIREMENTS) {
    const waar = `${r.id || '(zonder id)'}`;
    if (!r.id) { fouten.push('een requirement zonder id'); continue; }
    if (ids.has(r.id)) fouten.push(`${waar}: dubbele id`);
    ids.add(r.id);

    for (const veld of ['herkomst', 'beschrijving', 'prioriteit', 'acceptatie', 'status']) {
      if (!r[veld]) fouten.push(`${waar}: veld '${veld}' ontbreekt`);
    }
    if (r.status && !STATUS[r.status]) fouten.push(`${waar}: '${r.status}' is geen van de zeven eindstatussen van §75`);
    if (r.prioriteit && !PRIORITEIT[r.prioriteit]) fouten.push(`${waar}: '${r.prioriteit}' is geen geldige prioriteit`);

    /* EEN CLAIM ZONDER BEWIJS IS GEEN STATUS. Dit is de regel waardoor deze
       matrix niet kan worden wat de oude backlog werd. */
    if (EIST_BEWIJS.has(r.status) && !r.bewijs) {
      fouten.push(`${waar}: status ${r.status} eist BEWIJS, en dat veld is leeg`);
    }
    if (r.status === STATUS.GEDEELTELIJK && !r.bewijs) {
      fouten.push(`${waar}: GEDEELTELIJK zonder bewijs zegt niet WELK deel draait`);
    }
    if (r.status === STATUS.NIET_AFGEROND && r.bewijs) {
      fouten.push(`${waar}: NIET_AFGEROND met bewijs — dan is de status verkeerd`);
    }

    /* PADEN WORDEN NAGELOPEN. De oude backlog wees dertien keer naar een pad
       dat niet bestond, terwijl het onderdeel er wel was. */
    const paden = [...(r.implementatie || []), ...(r.test || [])];
    for (const p of paden) {
      if (r.status === STATUS.NIET_AFGEROND) continue; // een gepland pad hoeft nog niet te bestaan
      if (!existsSync(join(wortel, p))) {
        fouten.push(`${waar}: pad '${p}' bestaat niet, terwijl de status ${r.status} is`);
      }
    }
    for (const a of r.afhankelijk || []) {
      if (!REQUIREMENTS.some((x) => x.id === a)) fouten.push(`${waar}: afhankelijk van onbekende id '${a}'`);
    }
  }
  return { ok: fouten.length === 0, fouten, aantal: REQUIREMENTS.length };
}

export function perStatus() {
  const uit = {};
  for (const r of REQUIREMENTS) uit[r.status] = (uit[r.status] || 0) + 1;
  return uit;
}

/* ---------------------------------------------------------------------- CLI */
if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);

  /* ========================================================================
     EERST DE STRUCTUUR, DAN DE INHOUD — §6
     ------------------------------------------------------------------------
     §6: *"De validatie moet falen voordat de inhoudelijke matrix wordt
     verwerkt."* Dat is geen vormvereiste. Op 3 december 2026 droegen 21 van
     de 63 blokken TWEE `status:`-sleutels; de laatste won, twintig keer
     gunstiger, en de matrix meldde `0 NIET_AFGEROND` terwijl zestien blokken
     dat letterlijk als eerste sleutel droegen.

     Een telling uit een structureel defecte matrix is erger dan geen telling,
     want zij leest als een meting. Daarom draait de validatie hier VOOR het
     eerste getal, en gooit zij in plaats van te waarschuwen.

     NA `import` IS EEN DUBBELE SLEUTEL VERDWENEN — het object heeft er één.
     `valideer.mjs` leest daarom de BRONTEKST met een eigen scanner; dat is de
     enige plek waar het bewijs nog bestaat. Zie de kop van dat bestand.
     ====================================================================== */
  const { eisGeldigeMatrix } = await import('./valideer.mjs');
  try {
    eisGeldigeMatrix({ requirements: REQUIREMENTS, statussen: STATUS, prioriteiten: PRIORITEIT });
  } catch (e) {
    console.error('');
    console.error('DE EISENMATRIX IS NIET VERWERKT.');
    console.error(e.message);
    console.error('');
    process.exit(1);
  }

  if (argv.includes('--json')) {
    console.log(JSON.stringify({ requirements: REQUIREMENTS, per_status: perStatus() }, null, 2));
  } else if (argv.includes('--controle')) {
    const c = controleer();
    console.log(`MATRIXCONTROLE — ${c.aantal} requirements`);
    if (c.ok) console.log('  PASS — geen fouten');
    else { for (const f of c.fouten) console.log(`  FOUT  ${f}`); }
    process.exit(c.ok ? 0 : 1);
  } else if (argv.includes('--md')) {
    console.log('# Centrale requirementsmatrix\n');
    console.log(`Gegenereerd uit \`docs/strategisch-dossier/requirements.mjs\`. ${REQUIREMENTS.length} requirements.\n`);
    console.log('| status | aantal |');
    console.log('|---|---|');
    for (const [k, v] of Object.entries(perStatus()).sort((a, b) => b[1] - a[1])) console.log(`| ${k} | ${v} |`);
    console.log('');
    for (const r of REQUIREMENTS) {
      console.log(`## ${r.id} — ${r.beschrijving}\n`);
      console.log(`| | |`);
      console.log(`|---|---|`);
      console.log(`| **status** | **${r.status}** |`);
      console.log(`| prioriteit | ${r.prioriteit} |`);
      console.log(`| herkomst | ${r.herkomst} |`);
      console.log(`| acceptatie | ${r.acceptatie} |`);
      console.log(`| implementatie | ${(r.implementatie || []).map((p) => `\`${p}\``).join('<br>') || '—'} |`);
      console.log(`| testbewijs | ${(r.test || []).map((p) => `\`${p}\``).join('<br>') || '—'} |`);
      console.log(`| reviewbewijs | ${r.review ? `\`${r.review}\`` : '—'} |`);
      console.log(`| afhankelijk van | ${(r.afhankelijk || []).join(', ') || '—'} |`);
      console.log(`| bewijs | ${r.bewijs || '— (nog niet afgerond)'} |`);
      console.log('');
    }
  } else if (argv.includes('--open')) {
    const open = REQUIREMENTS.filter((r) => r.status !== STATUS.VOLLEDIG_OPERATIONEEL && r.status !== STATUS.LOKAAL_OPERATIONEEL);
    console.log(`OPEN — ${open.length} van ${REQUIREMENTS.length}\n`);
    for (const p of ['P0', 'P1', 'P2', 'P3']) {
      const lijst = open.filter((r) => r.prioriteit === p);
      if (!lijst.length) continue;
      console.log(`  ${p}`);
      for (const r of lijst) console.log(`    ${r.id.padEnd(9)} ${r.status.padEnd(22)} ${r.beschrijving.slice(0, 64)}`);
    }
  } else {
    console.log(`REQUIREMENTSMATRIX — ${REQUIREMENTS.length} requirements`);
    for (const [k, v] of Object.entries(perStatus()).sort((a, b) => b[1] - a[1])) console.log(`  ${String(v).padStart(3)}  ${k}`);
    console.log('');
    for (const r of REQUIREMENTS) {
      const merk = { VOLLEDIG_OPERATIONEEL: '✓✓', LOKAAL_OPERATIONEEL: '✓', MET_TESTADAPTER: '~', WACHT_OP_ACTIVERING: '·', GEDEELTELIJK: '½', EXTERN_GEBLOKKEERD: '✗', NIET_AFGEROND: ' ' }[r.status] || '?';
      console.log(`  ${merk.padEnd(2)} ${r.id.padEnd(9)} [${r.prioriteit}] ${r.beschrijving.slice(0, 70)}`);
    }
  }
}
