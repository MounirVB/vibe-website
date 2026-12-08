# De resterende externe blokkades — §26

**Status van dit document:** SAMENGESTELD uit de 33 clusters die in
`gaten/clusters.json` op `zelfstandig: false` staan, en daarna één voor één
getoetst aan §26. De onderbouwing per cluster komt uit de meting van de
analist; de CLASSIFICATIE hieronder is mijn eigen oordeel en wijkt op zes
punten van die van de analist af.

## De toets van §26, letterlijk

> *"Een omvangrijke reparatie is geen externe blokkade. Een architectuurkeuze is
> geen externe blokkade. Een ontbrekende lokale implementatie is geen externe
> blokkade. Een groot aantal gewijzigde bestanden is geen externe blokkade. Een
> langdurige testsuite is geen externe blokkade."*

Die vijf uitsluitingen maken de categorie smal, en met opzet. Een blokkade mag
alleen die naam dragen wanneer aantoonbaar een externe toegang, een juridische
toestemming, een productiebevoegdheid of een structureel onbeschikbare bron
ontbreekt — **en er geen veilige toegestane alternatieve route bestaat.**

Die laatste voorwaarde doet het meeste werk. Zij splitst bijna elke blokkade in
twee: een EXTERNE handeling die niet kan, en een LOKALE voorbereiding die wél
kan. §26 eist dat de tweede helft wordt uitgevoerd.

---

## A · Echt extern geblokkeerd — 21 clusters

Hier ontbreekt aantoonbaar een externe toegang of een bevoegd besluit, en er is
geen toegestane alternatieve route. De lokale voorbereiding is in elk geval
gedaan of hoort bij de werkstromen.

### A1 · Ontbrekende sleutel of accounttoegang (7)

| wat | de exacte afhankelijkheid |
|---|---|
| EP-Online API-sleutel | `RAPPORT_EP_ONLINE_SLEUTEL` staat in het activeringsregister; een sleutelaanvraag bij RVO is een handeling bij een externe partij, en §5 verbiedt het aanmaken van accounts |
| maildienstsleutel | `api/adapters/mail.js:111` weigert zonder `RESEND_API_KEY` met `niet_geconfigureerd`; gemeten: niet gezet |
| schrijfrecht op het echte CRM | `CRM_MODUS=live` is verboden door §5 en §50 herhaalt "maak geen live records aan" |
| leestoegang tot het leadeindpunt | staat op `dashboard.vibeenergy.nl` (`api/adapters/crm.js:33`); geen lees-, verwijder- of archiefroute beschikbaar |
| historische GSC-exports | `data/seo/historische-urls.json` → `gsc_inventaris._status = NOT_AVAILABLE` |
| GA4-propertytype | een eigenaarsbesluit; `oauth-contract.mjs:34-43` legt vast dat de repository zichzelf op dit punt tegenspreekt |
| rotatie van de productiesleutel | vraagt productiebevoegdheid; §5 sluit productiewijzigingen uit |

### A2 · Ontbrekende juridische toestemming (10)

Alle tien zijn **gemeten weigeringen in de code zelf**, niet aannames. Dat is
het verschil met een vermoeden: de poort stáát dicht en noemt zijn grond.

| wat | waar de weigering staat |
|---|---|
| openbare herpublicatie Capaciteitskaart | `capaciteit/bron.mjs:388-427` — `COMMERCIELE_HERPUBLICATIE` en `SEO_PAGINA` op GEWEIGERD, grond "GEEN TOESTEMMING GEMETEN" |
| Capacity Intelligence op een pSEO-pagina | `bron.mjs:394-402` — zelfde weigering, met de voorwaarde "geen cijfer, geen kleur" |
| historische opslag en momentopname van de Capaciteitskaart | `bron.mjs:359-373` — beide rechten ONBEVESTIGD, grond "de bron zegt niets" |
| hergebruik van energielabels in een klantrapport | `bronnen.mjs:208-211` — `ep_online.klantrapport: false`, "geen open licentie" |
| openbare publicatie van 28 subsidiebedragen | `bronnen.mjs:92-96` — `rvo_subsidies.publiek: false` |
| herpublicatie van voorwaardenteksten van zes netbeheerders | letterlijke teksten van liander, enexis, stedin, westlandinfra, coteq en rendo |
| de licentiepositie van het transportvormenregister | `licentiepoort.mjs:78-94` — geen post in `RECHTEN`, uitkomst ONBEVESTIGD |
| een `RECHTEN`-post voor dat register vaststellen | vraagt een directiebesluit over het gebruiksrecht, net als bij de Capaciteitskaart |
| het AVG-beleid definitief vaststellen | §46 verbiedt het expliciet: "neem geen definitieve juridische besluiten namens de directie" |
| juridische beoordeling van het verplichtingenregister | §20 verbiedt definitieve juridische oordelen |

### A3 · Structureel onbeschikbare externe bron (2)

| wat | de meting |
|---|---|
| TenneT als bron | 0 van de 39 transportvormen noemt tennet; het enige informatierecord gaf **HTTP 403** |
| de leesbare wetsartikel-URL | WAF of JS-challenge; het register zet zelf `leesbare_url_gemeten: false` |

### A4 · Een besluit dat alleen de directie kan nemen (2)

| wat | waarom het geen implementatie is |
|---|---|
| de prijsstaffel vaststellen | 16 van de 32 posten op ONTBREEKT; een bedrag kan niet worden gemeten, alleen vastgesteld. Vier verplichte velden wachten op een besluit |
| de 349 hero-CTA's van de regio-as verleggen naar `/aanvraag` | `conversiepropositie.mjs:96-105` legt dit vast als een commercieel besluit over de conversieroute van een hele as |

---

## B · Gedeeltelijk extern — de lokale helft MOET gebeuren (6)

Dit is de categorie waar §26 om vraagt. De analist noemde deze zes extern; de
externe handeling kan inderdaad niet, maar er ligt een **toegestane
alternatieve route** die wel kan. Zij gaan daarom terug naar de werkstromen.

| wat | wat er LOKAAL wél kan, en dus moet |
|---|---|
| **back-up naar een externe bestemming** — `herstelproef.mjs:457` zegt dat dit "een bestemming en een sleutel" vraagt | Een back-up naar een TWEEDE LOKALE bestemming, met de volledige herstelproef erop. §60 vraagt een werkende back-up-en-herstelketen; de EXTERNE bestemming is de laatste schakel, niet de hele keten. De analist markeerde dit zelf met "LET OP, en dit is de §26-toets". **Belegd bij `automatisering`.** |
| **de browserreis 'Portefeuillerapportage'** bestaat niet | Een reis SCHRIJVEN is lokaal werk. De gegeven reden is een uitgeschakelde vlag — en een vlag lokaal aanzetten is zelfstandig uitvoerbaar. **Belegd bij `acceptatie`.** |
| **browseracceptatie van de niveauovergangen** — "er is geen scherm om te bereizen" | Het beheerscherm BESTAAT (`beheer/`), en de niveauroutes zitten erachter. Dat de reis er niet is, is een ontbrekende lokale implementatie — expliciet géén externe blokkade. **Belegd bij `acceptatie`.** |
| **de visuele controle van elke PDF-pagina** (§33 slotregel) | Een mens moet kijken, dat is waar. Maar een VISUEEL ARTEFACT van elke bladzijde is lokaal te maken, en zonder dat artefact kan die mens niet kijken. Het maken ervan is de zelfstandig uitvoerbare helft. **Belegd bij `rapportage-engine`.** |
| **een objectlijst wordt niet bewaard**, dus geen portefeuillehistorie | Het bewaren vraagt een bewaartermijn en een verwerkersgrondslag — dat is juridisch. Maar de CODE die een versie bewaart, de termijn afdwingt en bij verval verwijdert, is lokaal te bouwen en lokaal te toetsen, met de grondslag als configuratie. **Belegd bij `rapportniveaus`.** |
| **het beheerscherm in productie bereikbaar maken** | Een hostingbesluit. Maar `railpack.json` sluit `beheer/**` uit, en de drie voorbereide varianten staan al in V6 — wat ontbreekt is een POORT die meet dat de gekozen variant klopt vóór een uitrol. Dat is lokaal. **Belegd bij `security-productie`.** |

---

## C · Geen blokkade maar een permanente uitkomst (6)

Deze zes zijn als gat opgeschreven, maar zij zijn geen onafgemaakt werk. Zij
zijn het **juiste** antwoord, en zij verdwijnen niet door er werk in te
stoppen.

| wat | waarom dit geen gat is |
|---|---|
| "het §18-kanaal SEO-pagina's is uitsluitend voorbereid: 0 gepubliceerd" | §24 zegt letterlijk "publiceer niet zelfstandig". Nul gepubliceerd IS de naleving. |
| "8 kandidaten staan op WACHT_OP_VRIJGAVE; publiceren vraagt een menselijk vrijgavemoment" | Zelfde grond. `bouw.mjs:64-77` houdt het vrijgavescript bewust buiten de keten. |
| "geen vastgelegd menselijk besluit over welke lezing van het aantal geldt" | `pilot.mjs:47-56` legt die keuze expliciet bij een mens. Het register toont beide lezingen; dat is het ontwerp. |
| "het monitoringsplan DRAAIEN tegen echte antwoordmachines" | Verzoeken aan externe antwoordmachines zijn verboden. Het PLAN als artefact is wel zelfstandig te maken en staat bij `geo`. |
| "geen schrijfbevoegdheid op een echt CRM" | Zie A1, maar het hoort hier óók: de testadapter is niet een tijdelijke noodgreep maar de voorgeschreven werkwijze. |
| "de prijsconfiguratie draagt geen goedkeuring" | Dubbel met A4; dezelfde ontbrekende beslissing, hier vanuit §10 gezien. |

---

## Wat dit betekent voor de telling

| categorie | clusters |
|---|---|
| A · echt extern geblokkeerd | 21 |
| B · gedeeltelijk extern, lokale helft BELEGD | 6 |
| C · geen gat maar een permanente uitkomst | 6 |
| **totaal** | **33** |

De zes van categorie B zijn **toegevoegd aan de werkstromen** en tellen dus mee
in de zelfstandig uitvoerbare werkzaamheden. Het aantal zelfstandig
uitvoerbare clusters gaat daarmee van 256 naar **262**; het aantal werkelijk
externe blokkades van 33 naar **21**, met zes die als permanente uitkomst
blijven staan.

Dat de analist zes keer te ruim classificeerde, is geen verwijt: elk van de zes
heeft een echte externe component. Maar §26 vraagt precies deze splitsing, en
zonder haar zou zes keer lokaal werk zijn blijven liggen onder de naam
"extern".

---

# De hercontrole van 7 december 2026 — punt 5 van de afrondingsopdracht

Punt 5 vraagt *"opnieuw te controleren of alle 25 extern geblokkeerde gaten
daadwerkelijk externe afhankelijkheden zijn"* en *"onderscheid te maken tussen
lokaal operationeel, extern gevalideerd en daadwerkelijk
productie-operationeel"*.

**De stand waarop deze ronde begon — een momentopname van 7 december 2026 en
inmiddels de oude stand**, gemeten met
`node docs/strategisch-dossier/verantwoording.mjs --json` op ce1512b0:
256 AANTOONBAAR_OPGELOST · 18 DUBBEL · 0 ZELF_UITVOERBAAR_OPEN ·
**25 EXTERN_GEBLOKKEERD** · 4 NIET_VAN_TOEPASSING · 0 BELEGD · 0 tegenstrijdig.
De stand na deze hercontrole staat in §6 onderaan dit document.

## 1 · Het register dekte zijn eigen hercontrole niet

`gaten/reconciliatie.mjs` draagt `EXTERN_HERCONTROLE`: de 22 gaten die §11 bij
naam noemt, elk met een van vier grondsoorten (SLEUTEL, JURIDISCH, STRUCTUREEL,
BESLUIT) en per regel BLOKKADE_STAAT of NIET_GEMETEN_LANGS_DEZE_WEG. De enige
controle op die tabel was `assert.equal(ids.length, 22)` — **een aantal, geen
eigenschap**.

Gemeten op 7 december: de registerstand is geen 22. Eenentwintig van de 22 staan
nog op EXTERN_GEBLOKKEERD, één (`G-2ba3e154`) is gedicht, en **vier gaten zijn
tijdens deze ronde op die klasse terechtgekomen zonder ooit door de vier
grondsoorten te zijn gehaald**: `G-c37d9474`, `G-bb39b86f`, `G-4ceabb9d` en
`G-f8e45687`. Drie van die vier zijn in reconciliatie.mjs **zelf** naar
EXTERN_GEBLOKKEERD gezet — in hetzelfde bestand als de hercontrole, en toch
zonder post. Niets meette dat.

Daarom staat er nu een `dekking()`-poort die de **eigenschap** meet: elke regel
op EXTERN_GEBLOKKEERD draagt een blokkadesoort, en elke blokkadesoort hoort bij
een regel die die klasse werkelijk draagt. Zij is drietallig — zonder de
klassen (die uit `verantwoording.mjs` komen, dat dit bestand importeert) is de
uitkomst **NIET GEMETEN** en nooit PASS.

Beide uitslagen, zoals §-F vraagt: **zonder** de reparatie meldt de poort
4 blokkades zonder grondsoort en is de uitslag VEROUDERD; **met** de reparatie
zijn beide lijsten leeg.

## 2 · Stap 2 van §19 bestond niet — en één grond was daardoor vervallen

§19 zet twee aparte stappen: *"1. Controleer bestaande toegestane toegang.
2. Controleer bestaande Vibe-configuratie."* De sleutelmeting deed alleen stap 1
en las `process.env` van de werkboom. Een blokkade die zegt *"er is geen
maildienstsleutel"* doet echter een uitspraak over **het platform**.

`data/infrastructuur/railway-productie.json` is de gemeten Vibe-configuratie
(weggeschreven op 2026-12-05 met `scripts/release/infrastructuur.mjs --meet`,
zes diensten, 53 variabelenamen, alle zes `variabelen.gemeten: true`). Daaruit
gemeten, namen en geen waarden (§18):

| variabele | staat in de configuratie | gevolg |
|---|---|---|
| `RESEND_API_KEY` | **ja** — `vibe-website-api` en `vibe-intel-worker` | de grond van `G-af4edfb2` was half vervallen |
| `INTEL_GSC_SITE_URL`, `INTEL_GCS_SLEUTEL` | **ja** — `vibe-intel-worker` | `G-2ba3e154` was al langs die weg gedicht |
| `RAPPORT_EP_ONLINE_SLEUTEL` | nee | blokkade staat |
| `LEAD_EINDPUNT`, `LEAD_STATUS_EINDPUNT` | nee | blokkade staat |
| `INTEL_GA4_PROPERTY_ID` / `_CLIENT_EMAIL` / `_PRIVATE_KEY` | nee | blokkade staat |
| `CRM_MODUS` | nee | **juist**: deze mag niet gezet zijn |
| `RAPPORT_BACKUP_EXTERN_URI` / `_SLEUTELNAAM` / `_AAN` | nee | blokkade staat langs beide wegen |

`vibe-website-api` is de dienst die `api/**` draait, en dat is de laag waar
`api/adapters/mail.js` staat. **De maildienstsleutel ontbreekt dus niet in de
Vibe-configuratie; hij ontbreekt in deze werkboom.** Wat niet is gemeten en
hier ook niet te meten valt: of die sleutel GELDIG is. De inventaris draagt
geen waarden en een echte verzending is tijdens acceptatie verboden.
"Geconfigureerd" is het maximum dat te bewijzen valt.

`G-af4edfb2` blijft extern geblokkeerd op zijn **tweede** helft — het
leadeindpunt staat in geen enkele dienst — en zijn post meet nu die helft. De
vervallen helft staat als `vervallen_grond` in de post en niet weggepoetst.

De meting is ook strenger geworden: staat een sleutel niet in deze shell **en**
is de bestaande configuratie niet leesbaar, dan is de stand
NIET_GEMETEN_LANGS_DEZE_WEG en niet "de blokkade staat". Een oordeel over een
laag die je niet hebt gemeten, hoort niet in een poort.

## 3 · Eén gat heette extern terwijl twee van zijn drie wegen lokaal zijn

`G-bb39b86f` — twee parallelle GSC-analyticslagen die elkaar niet kennen — stond
op EXTERN_GEBLOKKEERD met de grond dat één implementatie *"een bevoegd besluit"*
vraagt. Die grond somt zelf drie wegen op:

| weg | wat zij vraagt | §26 |
|---|---|---|
| de afhankelijkheid omkeren | *"een fundamentele architectuurwijziging tussen twee deployables"* | **architectuurkeuze — geen blokkade** |
| de client als gedeeld pakket | *"een nieuwe afhankelijkheid en een bouwstap"* | **omvangrijke reparatie — geen blokkade** |
| `rootDirectory` op drie Railway-services | productiebevoegdheid | wél extern |

§26 noemt een omvangrijke reparatie en een architectuurkeuze **uitdrukkelijk
geen** externe blokkade, en stelt als voorwaarde dat er *geen veilige toegestane
alternatieve route bestaat*. Die bestaat hier wel. Gemeten op 7 december:
`railpack.json` gebruikt provider `staticfile` en sluit `scripts/**` **en**
`intelligence/**` beide uit — `scripts/` wordt dus nergens uitgerold en kan
lokaal uit `intelligence/` lezen zonder één container te raken.
`intelligence/package.json` draait zijn TypeScript rechtstreeks (48 van zijn
54 npm-scripts zijn `node src/cli/<naam>.ts`) en kent geen bouwstap met uitvoer;
`typecheck` is `tsc --noEmit`. De `ERR_MODULE_NOT_FOUND` uit de oude grond geldt
alleen voor de richting intelligence→scripts, en dat is geen van beide lokale
wegen.

**De herclassificatie is daarom ingetrokken.** §11 staat ZELF_UITVOERBAAR_OPEN
niet als eindstand toe, dus kan een herclassificatie die klasse niet zetten;
zonder post valt het gat terug op zijn regel in `verantwoording.mjs` (BELEGD bij
`geo-seo-datalaag`) en wordt daar automatisch ZELF_UITVOERBAAR_OPEN. De
intrekking staat met de volledige meting in `HERCLASSIFICATIE_INGETROKKEN`.

**Gevolg, en dat wordt niet verzwegen:** criterium 3 van `eindcriteria.mjs`
("Nul zelfstandig uitvoerbare openstaande gaten") komt daarmee op NIET GEHAALD.
Dat is de stand van het werk en geen reden om de classificatie te buigen.

De poort die dit had moeten vangen, ving het niet: `UITSLUITINGEN_26` in
`verantwoording.mjs` zoekt op `/architectuurkeuze|architectuurbesluit/i`, en de
grond schreef *"architectuurwijziging"*. Gemeten: alle vijf uitsluitingspatronen
geven `false` op die grond, terwijl zij letterlijk op een architectuurwijziging
rust. Dat bestand valt buiten het bezit van dit pakket en is niet gewijzigd.

## 4 · Eén gat draagt een gemeten tegenspraak die niet is op te lossen van hier

`G-c37d9474` — geen commerciële acceptatie van INIT-01 in gevulde toestand —
staat op EXTERN_GEBLOKKEERD van de soort BESLUIT, en dat deel is waar: een
commerciële beoordeling is een oordeel van een mens.

Maar het document dat die mens zou moeten lezen **bestaat niet**. De acceptatie
liep op Utrechtseweg 310-B01 in Arnhem, waar geen initiatief is; een
rapportagerun op een van de zes gemeten gemeenten (Twenterand, Veendam,
Medemblik, Groningen, Tytsjerksteradiel, Gouda) is nooit gedaan. Gemeten op
7 december: van de 42 voorbeeldrapportages in `uitvoer/voorbeelden-na` draagt er
**nul** een adres in een van die zes gemeenten. De grond die
`commerciele-acceptatie.md` daarvoor geeft is *"dat raakt `scripts/rapport/**`
en valt buiten het pakket dat deze meting heeft gedaan"* — een **eigendomsgrens**.

Een eigendomsgrens is geen externe toegang, geen juridische toestemming en geen
productiebevoegdheid. §26 leest dit daarom als een ontbrekende lokale
implementatie, precies zoals dit dossier die splitsing al toepast op de visuele
controle van elke PDF-pagina in categorie B hierboven. De klasse zelf staat in
`verantwoording.mjs` en valt buiten het bezit van dit pakket; de tegenspraak
staat als `tegenspraak_26` in zijn blokkadepost en is **niet** weggelaten.

## 5 · De drie gradaties, tegen de bestaande statuslijst

De opdracht vraagt drie gradaties. `requirements.mjs` draagt al de enige
statuslijst van dit dossier, en een tweede ernaast zou de parallelle component
zijn die §7 verbiedt. Daarom is dit een **mapping** en geen vierde lijst:

| gradatie | statussen die haar waarmaken | requirements (van 72) |
|---|---|---|
| LOKAAL OPERATIONEEL | `LOKAAL_OPERATIONEEL`, `MET_TESTADAPTER` | 60 + 4 = **64** |
| EXTERN GEVALIDEERD | **geen enkele** | **0** |
| PRODUCTIE-OPERATIONEEL | `VOLLEDIG_OPERATIONEEL` | **0** |
| (geen van de drie) | `GEDEELTELIJK` 7, `WACHT_OP_ACTIVERING` 1 | 8 |

**De middelste gradatie heeft geen drager, en dat is een meting en geen
nalatigheid.** `MET_TESTADAPTER` zegt juist dat de echte partij er níet bij is
geweest, `WACHT_OP_ACTIVERING` dat de bevestiging nog moet komen, en
`VOLLEDIG_OPERATIONEEL` slaat de validatiestap over naar productie. De
bestaande lijst kan "een externe partij heeft het bevestigd" dus **niet
dragen**; dat is hier opgeschreven in plaats van met een achtste status te
worden weggewerkt.

**En de derde gradatie draagt niets:** geen van de 72 requirements staat op
`VOLLEDIG_OPERATIONEEL`. Van de 25 blokkadeposten halen er 13 de eerste
gradatie uit de tabel hierboven; 12 komen op NIET GEMETEN, omdat ten minste één
van hun requirements op `GEDEELTELIJK` of `WACHT_OP_ACTIVERING` staat. Geen enkele
blokkade is productie-operationeel. Een lokaal PASS is geen productie-PASS.

## 6 · De stand na de hercontrole

| | voor | na |
|---|---|---|
| AANTOONBAAR_OPGELOST | 256 | 256 |
| DUBBEL | 18 | 18 |
| ZELF_UITVOERBAAR_OPEN | 0 | **1** |
| EXTERN_GEBLOKKEERD | 25 | **24** |
| NIET_VAN_TOEPASSING | 4 | 4 |
| tegenstrijdig | 0 | 0 |

De hercontrole draagt nu **25 posten**: de 22 van §11 plus de drie die daarna
zijn bijgekomen. Per grondsoort: 7 SLEUTEL · 10 JURIDISCH · 3 STRUCTUREEL ·
5 BESLUIT. Eén van de zeven sleutelposten (`G-2ba3e154`) is OPGEHEVEN met de
meting erbij, zodat er **24 blokkades** overblijven — precies het aantal regels
op EXTERN_GEBLOKKEERD, en dat is wat de dekkingspoort meet. Per uitkomst:
6 BLOKKADE_STAAT · 1 BLOKKADE_VERVALLEN · 18 NIET_GEMETEN_LANGS_DEZE_WEG —
want een sleutelmeting op een juridische blokkade blijft een categoriefout.

Per gradatie, over de 24 blokkades: **13** halen de eerste gradatie van §5
("draait in deze boom, met een toets") en **11** komen op NIET GEMETEN, omdat
ten minste één requirement op `GEDEELTELIJK` of `WACHT_OP_ACTIVERING` staat.
Nul op de tweede gradatie en nul op de derde.

De toets staat in `docs/strategisch-dossier/test/extern-blokkades.test.mjs`
(17 asserties, elk met een spiegel op zelfgebouwde invoer).
