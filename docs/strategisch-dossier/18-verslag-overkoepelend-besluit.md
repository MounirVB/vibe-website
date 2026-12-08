# VERSLAG — HET OVERKOEPELENDE DIRECTIEBESLUIT IN UITVOERING

**Status van dit document:** EIGEN METING. Elke waarde met een getal is in deze sessie gemeten, op
8 december 2026, in de werkboom `vibe-wt-fase0`. Waar een stand NIET is gemeten, staat dat erbij met
de reden. Dit document is geen opdracht; de opdracht staat woord voor woord in
`17-opdracht-overkoepelend-besluit.md`.

**De hervatplek is niet dit document.** §12 van de opdracht vraagt één persistente uitvoeringslijst
die zelf de volgende werkzaamheden selecteert, en die staat in
`data/uitvoering/uitvoeringslijst.json` met `scripts/uitvoering/lijst.mjs` als lezer:

```
node scripts/uitvoering/lijst.mjs
```

Dat commando drukt de stand per stand af, de openstaande onderdelen in de volgorde waarin ze zijn
op te pakken, en de eerstvolgende werkzaamheid. Dit verslag legt uit wat er in déze ronde is
veranderd en waarom; de lijst zegt waar het werk staat.

---

## 1 · Wat er inhoudelijk is gerepareerd, en wat dat opleverde

### 1.1 Het overkoepelende besluit werkt door (§1)

`scripts/seo/pseo/data/directiebesluiten.json` draagt nu een `_overkoepelend`-blok met
`van_kracht: true`, de opdracht, de regel eruit en de datum. `adviesVoor()` in
`scripts/seo/pseo/entiteiten.mjs` honoreert het, en `p1Vraagbewijs()` in `besluit.mjs` laat ook een
soort door die GEEN rij in het entiteitregister heeft — §1: *"Een ontbrekende registerrij is geen
reden om een relevante categorie niet te onderzoeken of ontwikkelen."*

| meting | vóór | na |
|---|---|---|
| P1_VRAAGBEWIJS weigert als eerste | 727 van 1.472 | **0 van 1.471** |
| kandidaten door alle acht poorten (volle populatie) | 4 | **13** |
| kandidaten door alle acht poorten (steekproef) | 3 | **13** |

**De meting is niet weggepoetst.** `adviesVoor()` geeft nog altijd `rij` terug met het
oorspronkelijke advies, `zoekvraag_oordeel` en `commercieel`; P1 rapporteert de METING en het
BESLUIT apart. En dat de poort werkelijk nog kan grendelen, is aangetoond in
`test/directiebesluiten.test.mjs`: met een besluitenbestand ZONDER dat blok levert elke rij weer
haar eigen advies en een onbekende rij weer ONGEMETEN. Zonder die tegenproef zou "P1 weigert
niemand" niet te onderscheiden zijn van "P1 is uitgezet".

### 1.2 De zelfvergelijking is definitief weg (§6)

Het defect, gemeten op 7 december: zodra een pSEO-pagina was gepubliceerd stond zij in het corpus,
en dan weigerden drie poorten haar om precies dat — P2 met *"0 van de 6 feiten komen nergens in de
870 bestaande pagina's voor"*, P3 met `URL_BESTAAT` op haar eigen route, P6 met jaccard 0,5849 tegen
zichzelf. Acht pagina's gepubliceerd, vijf keurden zichzelf de ronde erna af, bestanden verwijderd.

De noodgreep van 7 december was `_bevroren: true` op het selectieregister. §6 verbiedt die met
zoveel woorden: *"Gebruik _bevroren niet als permanente vrijstelling van inhoudelijke
kwaliteitscontrole."*

**Wat er nu staat.** `eigenPaginas()` in `scripts/seo/pseo/overlap.mjs` sluit de eigen canonieke url
uit bij P2, P3 en P6 — en alleen voor routes die in de registers staan die DEZE motor zelf schrijft
(`kandidaatselectie.json`, `terreinselectie.json`). Een pagina van een andere generator op dezelfde
url staat daar niet in en blijft dus een botsing; dat is de weigering die de 337 bestaande
gemeente-URL's beschermt. `_bevroren` staat op `false`, en een gepubliceerde pagina die tóch omvalt
krijgt `HERBEOORDELING_VEREIST` met de poort en de reden erbij — zij blijft op INDEX, want offline
halen is een onomkeerbare stap die een mens neemt.

**Gemeten uitkomst:** 15 van de 1.134 kandidaten komen door, waaronder alle acht die al
gepubliceerd waren. De selectie is stabiel: twee opeenvolgende ketenruns laten geen enkel
gegenereerd bestand veranderen.

### 1.3 De vingerafdruk is de uitkomst geworden

Beide selectieregisters besloten tot nu toe op een PROXY of er geschreven moest worden: het aantal
kandidaten, of het aantal terreinen plus de brondatum. Verandert de INHOUD van een bron zonder dat
die getallen verschuiven, dan bleef de oude selectie staan — en §6 vraagt juist een herbeoordeling
bij gewijzigde brondata. De poorten zijn op dat punt al gedraaid, dus de uitkomst vergelijken is
gratis: er wordt geschreven zodra de SELECTIE verschilt, en anders blijft het bestand
byte-identiek.

### 1.4 Vier fouten die onderweg zijn gevonden

**Een voorfilter dat zijn eigen familie verminkte.** `genereer-kandidaten.mjs` gaf elke pagina de
EERSTE ZES zusters uit een vaste ordening. Wie op plek zeven of later stond, werd door niemand
genoemd. Poort 8 (weespagina's) meldde drie verplichtingenpagina's als wees in een familie van elf.
De groep roteert nu — ieder noemt de zes NA zichzelf, cyclisch — zodat elk lid door zes anderen
wordt genoemd, ongeacht de omvang van de familie.

**Twee pagina's over één subsidieregeling.** De pSEO-route kwam van de AFKORTING (`sde`), de
bestaande pagina van de registersleutel (`sde-plus-plus`). De poorten zagen twee verschillende
url's, lieten de kandidaat door, en de ketenrun zette `/subsidies/sde` naast het bestaande
`/subsidies/sde-plus-plus`. Poort 8 ving het op als weespagina. De route van een regeling met een
eigen inhoudsbestand valt nu samen met die pagina, dus weigert P3 hem met `URL_BESTAAT` — zichtbaar
in het poortverslag in plaats van weg uit de telling.

**Een inhoudelijk oordeel dat alleen in een document stond.** De regeling `lokaal` draagt geen
loketstand (`NIET_GEMETEN`), geen bedrag en geen budget. Dat stond als prozaoordeel in
`16-verslag-autonome-run.md`, en de poorten kenden het niet: zodra `/subsidies/sde` van de pSEO-weg
af ging, haalde `/subsidies/lokaal-en-provinciaal` alle acht poorten en zou hij zijn gepubliceerd.
Het oordeel is nu een poort met de bron als grond.

**Een melding die loog.** `kies-terreinen.mjs` drukte `GESCHREVEN: terreinselectie.json` af vóórdat
er iets was besloten; twee regels eronder stond `ONGEWIJZIGD … blijft het bestand byte-identiek
staan`. Een van die twee was onwaar. De melding komt nu ná het besluit en noemt het aantal.

**EEN ECHTE REGRESSIE: 105 GEPUBLICEERDE URL'S VIELEN UIT DE SELECTIE.** Dit is de ernstigste
bevinding van deze ronde. De terreinselectie is een GRETIGE optimalisatie: zij ordent de kandidaten
op de omvang van hun tekst en neemt er een zolang hij niet te veel op de al gekozen terreinen lijkt.
Die regel heeft geen geheugen. Toen de nieuwe secties erbij kwamen veranderde de tekst van elk
terrein, dus de ordening, dus welke terreinen elkaars plek innemen — en de uitkomst was 406 → 542
met 241 erbij en **105 eraf**, waarvan alle 105 al gepubliceerd. §10 van de opdracht zegt:
*"Bescherm bestaande rankings, URL's en productiefunctionaliteit."*

`kies-terreinen.mjs` zaait nu met de routes die al op INDEX staan; die gaan vóór in de ordening.
Nagemeten over de hele run: 406 → 804 met **0 verdwenen**. Een al gepubliceerde route die de
drempel niet meer haalt, blijft staan met `HERBEOORDELING_VEREIST` en de meting erbij — offline
halen is een onomkeerbare stap die een mens neemt. Vandaag zijn dat 0 routes.

**De conversieknop van een terreinpagina wist niet waar hij stond.** §11 vraagt de keten *Website →
CTA → dynamische kwalificatie* per familie te controleren. Gemeten op
`/bedrijventerreinen/emmen/bargermeer`: de knop droeg `intentie=zakelijke energie-infrastructuur in
NEDERLAND` en géén `gebied`-parameter, terwijl de gemeentepagina van dezelfde gemeente
`gebied=Emmen` meegeeft. De oorzaak lag in de classificatie: voor terreinroutes bestond geen
padregel, dus viel zij terug op de schema.org-`areaServed` van de pagina zelf en zag niveau `land`.
`classificeer.mjs` leidt de gemeente nu af uit de slug in het pad, net als bij `regios/`. Nagemeten
op dezelfde pagina: `gebied=Emmen`, `intentie=zakelijke energie-infrastructuur in Emmen`,
`rapportagetype=gebiedsrapportage`, 1.602 woorden, 14 bronregels.

**398 pagina's zonder nulmetingrecord.** Een pagina die niet in `data/seo/cta-nulmeting.json` staat,
krijgt `publicatiestatus: onbekend` — *"de oorspronkelijke stand is niet te reconstrueren"* —
terwijl die stand exact bekend is: zij bestond niet. Met honderden nieuwe pagina's in één ronde is
bijschrijven met de hand precies de structurele afhankelijkheid die §4 van de negende opdracht
verbiedt. `cta-nulmeting.mjs` heeft daarom `--vul`: hij voegt alleen records TOE, raakt geen bestaand
record aan, en eist de uitgepakte nulmetingsboom als bewijs dat het bestand daar niet in voorkomt.
Gedraaid: 398 records toegevoegd; nagemeten tegen de gecommitte versie: 873 bestaande records, **0
gewijzigd, 0 verdwenen**.

---

## 2 · De ontbrekende gegevenslagen van §3

### 2.1 De terreingrenzen zijn er

`scripts/seo/haal-terreingrenzen.mjs` haalt de geometrie uit dezelfde WarmteAtlas-WFS waaruit de
kenmerkenlaag komt, en bewaart de AFGELEIDE maten per terrein in
`data/bedrijventerreinen/terreingrenzen.json`.

| meting | uitkomst |
|---|---|
| antwoord | HTTP 200 · **22.336.885 B** · 2 tot 5 s |
| features in de bron | 3.744, waarvan **3.739 met geometrie** |
| opgenomen (in het register) | **3.641** van de 3.646 |
| gemeenten met minstens één grens | 338 |
| oppervlakte volgens de kaart | laagste 0,22 ha · mediaan 11,23 ha · hoogste 3.065,68 ha |
| compactheid (4·pi·A/P²) | laagste 0,017 · q1 0,3785 · mediaan 0,523 · q3 0,64 · hoogste 1,0 |

**De schatting van 3 december was drie keer te laag.** In `ibis-kenmerken.json` stond: *"Eén feature
MET geometrie kost 1.871 B (gemeten met count=1), dus over 3.744 features minstens ongeveer 7,0
MB."* Het werkelijke antwoord is ruim 22 MB. De eerste feature is een van de kleinste terreinen van
het land, en één klein veelhoekje is geen maat voor 3.744.

**De veelhoeken zelf staan niet in de repository**, en dat is een keuze met een grond: 22 MB JSON zou
bij elke `git status`, elke ketenrun en elke build meelopen terwijl geen pagina en geen rapportage
een veelhoek tekent. Het afgeleide bestand is 1,8 MB en noemt zelf hoe de geometrie opnieuw op te
halen is.

**Een onmogelijke uitkomst die een afrondingsfout verraadde.** De compactheid kwam voor vier
bijna-ronde terreinen uit op 1,0002 tot 1,0026, en boven 1,0 kan zij meetkundig niet komen — dat is
de isoperimetrische ongelijkheid. De oorzaak was de volgorde: eerst afronden, dan afleiden. Een
halve meter afronding op de omtrek tilt de breuk over de 1. `vlakMaten()` geeft nu ook de
onafgeronde maten terug en `test/terreingrenzen.test.mjs` keurt elke uitkomst boven 1,0 af.

### 2.2 Wat de twee lagen opleveren: 406 → 804 terreinpagina's

De nieuwe secties op de terreinpagina — oppervlak volgens de grens, verschil met het register,
omtrek, losse delen, gaten, vorm in woorden, aantal panden, dakvlak, bebouwingsgraad, bouwjaren,
panden van vóór 1992, gebruiksmix, en twee alinea's over wat een langgerekt of versnipperd terrein
en wat oude bebouwing voor een energieplan betekenen — zijn EIGEN tekst per terrein. Daarmee zakt de
overlap die `kies-terreinen.mjs` meet, en komen er terreinen door die eerder op overlap afvielen.

| meting | vóór | na |
|---|---|---|
| terreinpagina's op INDEX | 406 | **804** |
| waarvan met een gemeten terreingrens | 0 | **802** |
| waarvan met een gemeten pandentelling | 0 | **802** |
| gemeenten met minstens één terreinpagina | 171 | **247** |
| woorden per terreinpagina | min 569 · mediaan 994 · max 1.418 | min 664 · mediaan **1.353** · max 2.014 |
| dakvlak op de gepubliceerde terreinen | — | **6.976 ha over 75.088 panden** |
| INDEX-routes in totaal | 856 | **1.260** |

**Geen drempel is verlaagd, en één is juist verscherpt.** `ONDERGRENS_EIGEN_FEITEN` staat nog op 11
en de grensvelden tellen daar MET OPZET niet mee: dat zou elk terrein vier punten hoger zetten en de
poort van 95,9 % naar bijna 100 % laten doorlaten zonder dat één terrein inhoudelijk rijker is
geworden. En de marge tussen de selectie en poort 11 is van 0,01 naar 0,02 gegaan — strenger —
nadat die poort elf paren op jaccard 0,60 afkeurde. De winst zit in de tekst, niet in de maat.
§10: *"Geen verlaging van kwaliteitscriteria."*

**Drie tussenstanden, en het verschil is leerzaam.** Met alleen de terreingrens kwam de selectie op
542; met de pandenlaag erbij op 1.107; na de strengere marge op 804. Die laatste stap is geen
verlies maar de poort die zijn werk doet: 303 van de 1.107 pagina's zaten in de band waar poort 11
daarna duplicaat-inhoud zou melden.

### 2.3 Dakoppervlak en gebruiksmix per terrein

`scripts/seo/haal-panden.mjs` doet per terrein één BAG-bevraging bij PDOK en houdt de panden over
waarvan het ZWAARTEPUNT binnen de terreingrens ligt. Daaruit volgt per terrein: het aantal panden,
het gezamenlijke grondvlak (en daarmee het dakvlak voor een plat dak), de bebouwingsgraad, de
bouwjaren, het aantal panden van vóór 1992, de verblijfsobjecten en de gebruiksmix.

**Dat dekt twee van de drie lagen van §3 in één bron:** het dakoppervlak per terrein, en de
sectormix per terrein als mix van GEBRUIKSFUNCTIES van de panden — niet als CBS-bedrijfstakken, en
dat verschil staat op de pagina.

**Gemeten over alle 3.641 terreinen met een grens, in 1.228 seconden en zonder één fout:**

| meting | uitkomst |
|---|---|
| terreinen met panden | **3.586** · zonder panden 55 |
| panden binnen een terreingrens | **292.307** |
| dakvlak (plat gerekend) | **26.415 ha** |
| panden per terrein | min 1 · mediaan **39** · max 2.171 |
| dakvlak per terrein | min 7 m² · mediaan **30.257 m²** · max 2.373.184 m² |
| terreinen met minstens één pand van vóór 1992 | **2.937** |
| gebruiksfuncties | industrie 146.200 · **wonen 39.295** · kantoor 36.775 · winkel 16.611 · zonder gebruiksdoel 78.400 |

**39.295 panden met een woonfunctie, en dat is geen meetfout.** Een ingetekend bedrijventerrein
omsluit regelmatig aanpalende woningen, bedrijfswoningen of een stukje woonstraat. Wie deze laag als
"bedrijfspanden" leest, telt die woningen mee. Het voorbehoud staat in de laag zelf
(`_let_op_woonfunctie`) en de terreinpagina toont de mix per functie in plaats van één totaal.

**Dakvlak is hier grondvlak, en dat staat erbij.** Een plat dak heeft dezelfde oppervlakte als het
grondvlak; een schuin dak meer. De werkelijke dakvorm per pand staat in 3DBAG (`b3_dak_type`,
`b3_opp_dak_schuin`) en is NIET opgehaald: dat is een eigen bevraging per pand en staat als open
onderdeel in de uitvoeringslijst.

**Geen kWp op de terreinpagina, en die grendel blijft staan.** Met het gemeten dakvlak en de gemeten
bebouwingsgraad lijkt een kWp-getal binnen handbereik, maar de omrekening gebruikt `M2_PER_KWP = 5`
uit `module-gebied.mjs` en die noemt zichzelf *"een AANNAME over de maat van een module, geen
meting"*. Het dakvlak staat er dus als dakvlak; de omrekening gebeurt in de rapportage, mét die
aanname erbij. De bestaande grendel in `scripts/rapport/bedrijventerreinen/velden.mjs` die een
kWp-veld op terreinniveau weigert, is niet aangeraakt — maar zijn GROND is half vervallen: de
bebouwingsgraad is nu wél gemeten.

---

### 2.4 De rapportagelaag gebruikt de twee lagen werkelijk

§3 vraagt integratie in onder meer de rapportagegenerator. In het terreinprofiel stonden VIER velden
op ONTBREEKT met één en dezelfde grond — de grens was niet geïmporteerd:
`geografische_begrenzing`, `vastgoedvoorraad`, `bouwjaren` en `dakpotentieel`. Zij staan samen in de
constante `WACHT_OP_DE_TERREINGRENS`, en die grond was juist.

Alle vier worden nu een FEIT met een bron zodra de twee lagen worden meegegeven. De toets meet
sindsdien BEIDE kanten: zonder laag ontbreken ze en noemt de reden de keten waaraan zij hangen; met
laag zijn ze een feit en is `wacht_op_de_terreingrens` leeg. `terreinkansenVoorGemeente()` telt
dakvlak, panden, panden-van-vóór-1992 en grensmaten op over de terreinen van een gemeente — met de
DEKKING erbij (`terreinen_geteld` tegenover `terreinen_totaal`), want een som over 3 van 11
terreinen leest anders als een som over de gemeente. `engine.mjs` leest de lagen en geeft ze mee.

**De grendel op kWp blijft dicht, en dat is een keuze tegen het gemak in.** Met het gemeten dakvlak
en de nu gemeten bebouwingsgraad lijkt een kWp-getal binnen handbereik. De omrekening gebruikt
`M2_PER_KWP = 5` uit `module-gebied.mjs`, en die constante noemt zichzelf *"een AANNAME over de maat
van een module, geen meting"*. `toetsGeenGebiedsverbruik()` weigert een kWp-sleutel op
terreinniveau en die weigering is niet aangeraakt. Wat wél is veranderd: de oude grond onder die
weigering — *"daarvoor is een bebouwingsgraad nodig, en die is niet gemeten"* — is voor de helft
vervallen, en dat staat er nu zo bij.

**De sectormix vult `bedrijfssectoren` niet.** Eerst stond er een vijftiende veld
`gebruiksfuncties`; de toets op het veldenboek weigerde dat terecht, want §15 van een eerdere
opdracht noemt veertien kenmerken. De gebruiksmix reist nu mee als NABIJE METING bij
`bedrijfssectoren`, met het voorbehoud dat de BAG zegt waarvoor een gebouw is bestemd en niet in
welke bedrijfstak de huurder zit. Het veld zelf blijft ontbreken, met zijn eigen reden.

## 3 · De gemeentelijke verrijking van §4

De 337 gemeentepagina's droegen al links naar hun provincie, hun bedrijventerreinen, hun
buurgemeenten, hun sectoren en toepassingen. Wat ontbrak was de netbeheerder: de pagina NOEMT hem in
de bewijsregels, maar linkte niet naar zijn pagina, terwijl de netbeheerderpagina's wél naar hun
gemeenten linken. Een verband dat één kant op loopt, is voor een lezer een doodlopend eind. De
gemeentepagina draagt nu een groep `De netbeheerder van <gemeente>`, gefilterd op INDEX — vandaag
heeft één van de zeven netbeheerders een pagina, de overige zes komen er automatisch bij zodra zij
hun poorten halen.

**Wat NIET is gemeten in deze ronde:** of elke gemeentepagina ook naar haar woonplaatsen verwijst.
Er bestaan geen woonplaatspagina's, dus is er niets om naar te linken; zie §4 hieronder.

---

## 4 · De families die het besluit heeft geopend, en wat zij deden

| familie | kandidaten | door alle acht poorten | gepubliceerd | wat de poorten zeggen |
|---|---|---|---|---|
| verplichting | 13 | 11 | **11** (was 5) | de overige twee vallen om op P2 of P6 |
| netbeheerder | 7 | 1 | 1 | zes vallen om op P2 of P6 |
| transportvorm | 39 | 2 | 2 | 37 vallen om, per vorm met de poort erbij |
| subsidieregeling | 6 | 0 | 7 (via de inhoudsmachine) | P3 `URL_BESTAAT`: elke regeling heeft al een pagina |
| gemeente | 342 | 1 | 337 (eigen weg) | `/regios/noord-holland/bloemendaal` haalt de poorten maar niet de bewijsdrempel |
| woonplaats | 12 | 0 | 0 | alle twaalf botsen op P6 met `/regios/noord-holland/bloemendaal`, jaccard 0,2022 tot 0,2464 |
| bedrijventerrein | 3.646 | — (eigen weg) | **542** | 3.104 afgewezen, elk met de reden in `terreinselectie.json` |
| gemeente×product | 342 | 0 | 0 | P3: dezelfde gemeente heeft al een pagina |
| netbeheerder×gemeente | 342 | 0 | 0 | P2 of P6 |
| provincie | 12 | 0 | 12 (bestonden al) | — |
| vastgoedtype | 8 | 0 | 0 | P2 of P6 |
| initiatief | 10 | 0 | 0 | P2 of P6 |

**De woonplaatsfamilie is het scherpste voorbeeld van wat er nu nog in de weg staat, en het is geen
drempel maar een gebrek aan eigen gegevens.** Op de steekproef haalt `/plaatsen/alkmaar` sinds dit
besluit alle acht poorten. Over de volle populatie valt hij om, en de reden is gemeten: alle twaalf
woonplaatskandidaten botsen op P6 met de gemeentekandidaat van Bloemendaal, op jaccard 0,2022 tot
0,2464. Zij lijken te veel op een gemeentepagina én op elkaar. Dat vraagt gegevens die een woonplaats
van haar gemeente onderscheiden — en niet een lagere drempel.

---

## 5 · Wat deze ronde NIET heeft gedaan

| onderdeel | stand | reden |
|---|---|---|
| **Authority en GEO (§7)** | NIET GEMETEN | er is geen inventaris van de eerder ontwikkelde informatieproducten gemaakt; zonder die inventaris is elke uitspraak over "alle geschikte producten" een gok |
| **3DBAG-dakvorm per pand** | NIET OPGEHAALD | de BAG geeft het grondvlak; de dakvorm vraagt een eigen bevraging per pand (ordegrootte 100.000+ panden) |
| **Sectormix als CBS-bedrijfstak per terrein** | GEEN BRON GEVONDEN | de CBS-OData-wortel gaf HTTP 404; de bestaande bedrijfstakkenlaag is op GEMEENTEniveau en die naar terreinniveau toerekenen zou een gok zijn. Wat er nu staat is de mix van GEBRUIKSFUNCTIES uit de BAG, en dat is iets anders |
| **De Railway-planner (§8)** | NIET GEMETEN in deze sessie | de `rootDirectory`-beperking is in een eerdere sessie gemeten en staat in `14-verslag-landelijke-pseo.md` §8 |
| **Eén concreet kostenbesluit (§8)** | GEEN PRIJS OPGEHAALD | er is geen prijsopgave gemeten, en een prijs noemen die niet is gemeten is uitgesloten. Dit onderdeel vraagt eerst de uitkomst van het plannerondzoek: pas als blijkt dat het binnen de bestaande dienst NIET kan, is er een kostenvraag |
| **Commerciële acceptatie met een echte lead (§11)** | NIET GEDRAAID | `QA_HARNESS_SECRET` staat in het Railway-project `costa-select-dashboard`; deze gedeelde werkboom opnieuw linken raakt andere sessies |
| **Push en deployment** | NIET GEDAAN | niet opgedragen in deze beurt. `origin/main` is niet aangeraakt |

---

## 6 · De stand van de poorten

| poort | uitkomst |
|---|---|
| ketenpoort (`scripts/seo/bouw.mjs`, 20 sitepoorten) | **EINDOORDEEL POORT = PASS** |
| poort 8 (weespagina's) | PASS — onderweg twee keer FAIL: vier weespagina's, en de dubbele SDE-pagina |
| poort 10 (ongedekte claims) | PASS — onderweg FAIL op élke terreinpagina: de twee nieuwe tekstsecties droegen een cijfer zonder zichtbare bronregel |
| poort 11 (duplicaat-inhoud) | PASS — onderweg FAIL op elf paren op jaccard 0,60; de marge tussen selectie en poort ging daarop van 0,01 naar 0,02 |
| poort op de terreingrenzen (nieuw) | **7 van 7 PASS** |
| poort op de pandenlaag (nieuw) | **9 van 9 PASS** |
| poort op de uitvoeringslijst (nieuw) | **8 van 8 PASS** |
| toetsen van de terreinrapportlaag | **83 van 83 PASS** |
| rapportagetoetsen | **2.231 van 2.231 PASS** |
| SEO- en pSEO-toetsen | **723 van 723 PASS** |
| synchronisatietoetsen | **544 van 544 PASS** |
| **de volle suite** (`node scripts/toets.mjs`) | **8.192 toetsen · 8.190 PASS · 0 FAIL · 2 overgeslagen · 1.638 suites · 739 s** |

**Idempotentie, en zij is gemeten en niet aangenomen.** Twee opeenvolgende ketenruns op dezelfde
stand laten `git status` byte-identiek: geen gegenereerde pagina, geen register en geen sitemap
verandert. Dat is wat §6 van de opdracht vraagt met *"Controleer idempotentie"*, en het is de
eigenschap die de CI-poort eist.

**De drie nieuwe registers en hun poorten.** `terreingrenzen.json` (1,8 MB, 3.641 terreinen),
`panden.json` (2,7 MB, 3.641 terreinen) en `uitvoeringslijst.json` (43 onderdelen) hebben elk een
eigen toets die hun inhoud narekent op de kop: de tellingen sluiten op de rijen, elke rij draagt
zijn sleutel en zijn peiljaar, een compactheid boven 1,0 wordt afgekeurd, een pand telt bij precies
één terrein, en een negende stand in de uitvoeringslijst wordt geweigerd.

---

## 7 · De eindstand van de publicatie

| | vóór deze ronde | na deze ronde |
|---|---|---|
| INDEX-routes | 856 | **1.260** |
| bedrijventerreinen | 406 | **804** |
| gemeenten (`regios/`) | 350 | 350 |
| wettelijke verplichtingen | 5 | **11** |
| subsidies | 7 | 7 |
| netbeheerders | 1 | 1 |
| transportvormen | 2 | 2 |
| kennis · sectoren · toepassingen | 20 · 12 · 11 | 20 · 12 · 11 |
| pagina's met `publicatiestatus: onbekend` | 398 | **0** |
| gegenereerde pagina's met een gemeten interne-linktelling | 828 | **1.226** |

**404 nieuwe pagina's in deze ronde**, alle door dezelfde twintig sitepoorten en — voor de
pSEO-families — door dezelfde acht kandidaatpoorten. Niets is gepusht en niets is gedeployed; dat
vraagt een eigen opdracht.

---

## 8 · Twee nieuwe synchronisatietaken, gevonden door de poort zelf

§8 van de opdracht vraagt *"passende actualisatiefrequenties per bron"*. Dat is geen losse wens: de
nalevingspoort van de planner meet het, en zij vond het gat zelf. Letterlijk, uit
`scripts/sync/scheduler/test/naleving.test.mjs`:

> `pdok_bag_wfs` draagt een gemeten adapter … deze bron raakt 5 module(s) en heeft 1 gecommit
> register(s) (`data/bedrijventerreinen/panden.json`), en toch geen taak. Dat is een gat: er is iets
> te synchroniseren én iets dat omvalt als het niet gebeurt.

Er staan nu twee taken in `scripts/sync/scheduler/taken.mjs`, elk met een eigen validator:

| taak | bron | ritme van de bron | wat de validator afkeurt |
|---|---|---|---|
| `terreingrenzen` | IBIS (Interprovinciaal Overleg) | één peiljaar per jaar | een ontbrekend stelsel, een ontbrekende licentie, een terrein zonder peiljaar, een oppervlakte van nul, **een compactheid boven 1,0** |
| `terreinpanden` | BAG via PDOK | de BAG wijzigt dagelijks; de ophaalronde doet 3.641 bevragingen en duurde 1.228 s, dus is maandelijks de afweging | een ontbrekende toewijzingsregel, een dakvlak dat van het grondvlak afwijkt (deze laag rekent een plat dak), een terrein zonder panden maar mét bouwjaar, een kopveld dat niet op de rijen sluit |

**De compactheidsproef in de validator is dezelfde fout die eerder op de pagina's belandde.** Zij
staat nu op twee plekken: in de toets op de laag én in de validator van de planner, zodat zij ook
bij een toekomstige verversing strandt vóór een pagina.

**Wat dit NIET is:** een draaiende planner. De taken staan geregistreerd en worden door de
nalevingspoort gemeten; of de Railway-planner ze ook periodiek start, hangt aan de
`rootDirectory`-beperking die in `14-verslag-landelijke-pseo.md` §8 is gemeten en in deze sessie
niet opnieuw. Dat onderdeel staat in de uitvoeringslijst als `automatisering-planner`.
---

## 9 · De uitvoeringslijst van §12, en wat zij nu zegt

`data/uitvoering/uitvoeringslijst.json` draagt 43 onderdelen — werkstromen, paginafamilies,
databronnen, publicatiekansen en afhankelijkheden — elk met één van de acht standen die §12 bij naam
noemt, en elk met het BEWIJS waarop die stand rust. `scripts/uitvoering/lijst.mjs` leest haar en
kiest de volgende werkzaamheid; een eigen poort (8 toetsen) weigert een negende stand, een kring in
de afhankelijkheden, een verwijzing naar een onbestaand onderdeel en een regel zonder bewijs.

De tabel hieronder is een **momentopname van 8 december 2026, aan het eind van de run die dit
verslag beschrijft, en zij is inmiddels achterhaald** — de lijst is diezelfde dag verder gelopen.
Zij staat er omdat een verslag de stand hoort te dragen waarop zijn conclusies rusten, niet omdat
zij nog actueel is. De HUIDIGE stand komt uit `node scripts/uitvoering/lijst.mjs`; dat is de enige
plek waar hij klopt, en het is met opzet geen getal in dit document.

| stand | aantal — momentopname van 8 december 2026, inmiddels achterhaald |
|---|---|
| Nog te onderzoeken | 6 |
| In uitvoering | 6 |
| Geïmplementeerd | 5 |
| Gevalideerd | 0 |
| Gepubliceerd | 11 |
| Operationeel | 10 |
| Extern geblokkeerd | 2 |
| Inhoudelijk afgewezen met bewijs | 3 |

**De eerstvolgende werkzaamheid die de lijst zelf aanwijst:** `bron-3dbag-dakoppervlak` — de
werkelijke dakvorm per pand uit de 3DBAG, zodat het dakvlak niet langer als plat dak hoeft te worden
gelezen. Daarna `bron-sectormix` en `rapportage-leest-nieuwe-lagen`.

**De twee onderdelen die extern geblokkeerd staan**, en dus niet op deze lijst wachten:
de netcapaciteitskaart op een SEO-pagina (het gebruiksrecht `PER_GEBRUIKSVORM.SEO_PAGINA` staat op
GEWEIGERD) en het kostenbesluit voor aanvullende infrastructuur (er is geen prijs gemeten, en §2 van
de opdracht houdt betaalde voorzieningen expliciet buiten de verleende toestemming).
