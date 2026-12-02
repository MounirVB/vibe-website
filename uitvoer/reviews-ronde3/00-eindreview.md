# Onafhankelijke eindreview — Autonomous Round 3

Gemeten op 2 december 2026. Bij elke bevinding staat de ruwe meting in het
bestand ernaast, zodat zij na te rekenen is zonder dit verslag te vertrouwen.

**Opzet.** Vier doorgangen met elk een eigen invalshoek, en elke doorgang meet
iets wat de andere drie niet kunnen zien. Geen van de vier is een oordeel over
smaak: alle vier leveren een getal of een lijst.

| | invalshoek | wat zij kan vinden wat de poorten niet vinden |
|---|---|---|
| 1 | **de naden** | een laag die bestaat, getoetst is en door niemand wordt aangeroepen |
| 2 | **de poort** | een toets die bestaat en nergens meedraait |
| 3 | **de belofte** | een knop die iets belooft wat de keten niet kan leveren |
| 4 | **de reden** | een ontbrekend gegeven dat zonder uitleg in een klantdocument staat |

---

## Review 1 · De naden — EEN KRITIEKE BEVINDING, HERSTELD

**Meting** (`01-naadreview.mjs`, uitvoer in `01-naadreview-ruwe-meting.txt`):
elke `import` in `scripts/` en `api/` opgelost tot een absoluut pad, daarna de
modules zonder enkele importeur buiten de toetsen. Een CLI met een eigen ingang
(shebang of een `ALS_SCRIPT`-wacht) is uitgesloten, want die hóórt geen
importeurs te hebben.

Uitkomst: **31 van de 173 modules** zonder importeur. Daarvan zijn de meeste
legitieme ingangen die via een npm-script of een CI-stap worden gedraaid —
gemeten: `audit.mjs` staat 1× in `package.json`/CI, `bouw.mjs` 7×, `qa-host.mjs`
1×. Vier gevallen bleven over en zijn afzonderlijk nagemeten:

### BEVINDING 1.1 · `api/rapport/beheer.js` werd nergens gemount — KRITIEK

`maakBeheerRoutes()` werd **uitsluitend** in `api/test/beheer.test.mjs`
aangeroepen. `api/server.js` mount `rapportage.routes` en
`rapportage.uitgifteRoutes` plus enkele losse handlers — de beheerroutes niet.
De naam `api/rapport/beheer.js` stond er wel twee keer in, **in een
toelichting**.

Gevolg, gemeten: het dashboard onder `beheer/` had geen enkele route om mee te
praten. De laag draagt een sleutelgrendel, een eigen toetsbestand van ruim 280
regels — inclusief een haak die de brón van het bestand leest — en deed niets.

**Hersteld.** De routes zijn gemount onder `/api/intern/beheer`, met de
dependencies uit dezelfde fabriek die de publieke routes maakt. Gemeten op een
echte server:

| situatie | uitkomst |
|---|---|
| zonder `RAPPORT_BEHEER_SLEUTEL` | **503** met de reden erbij |
| met sleutel, zonder kop | **401** |
| met sleutel en kop | **200** met de volledige toestand |

Aansluiten heeft dus niets geopend: de grendel zat er al, alleen de deur
ontbrak. Nieuwe poort: `api/test/beheer-naad.test.mjs`, tien haken, waaronder
één die controleert dat de dependencies uit dezelfde fabriek komen — twee keer
een wachtrij aanmaken geeft een dashboard dat een ándere toestand laat zien dan
de keten die de rapportages maakt, en dat is erger dan geen dashboard.

### BEVINDING 1.2 · `scripts/rapport/adapters/ahn.mjs` heeft geen afnemer

Gemeten: geen enkele module importeert deze adapter. De AHN-gegevens die de
rapportage gebruikt komen uit de 3DBAG-respons (`bronnen.mjs` leest
`b3_nodata_fractie_ahn4/5`), en `integratiebeheer.mjs` kent een bronsleutel
`ahn`. De adapter zelf is dus dood.

**Niet opgeruimd, met reden.** Verwijderen is onomkeerbaar werk aan een bestand
dat niemand breekt, en de bronsleutel in `integratiebeheer.mjs` suggereert dat
hij bedoeld is voor een latere uitbreiding. Dit is een opruimbeslissing en geen
defect; hij staat hier zodat hij niet opnieuw ontdekt hoeft te worden.

### BEVINDING 1.3 · `scripts/rapport/gebiedsprofielen/index.mjs` is een ongebruikte façade

De laag draagt een index die alles doorexporteert, en `engine.mjs` importeert
`opslag.mjs` en `profiel.mjs` **rechtstreeks**. De façade wordt alleen door
`capaciteit/voorraad.mjs` gebruikt voor een ánder bestand (`./index.mjs` van de
capaciteitsmap). Zelfde categorie als 1.2: geen defect, wel een verdubbelde
ingang. Wie de façade ooit wijzigt, verandert niets.

### BEVINDING 1.4 · `scripts/seo/lib/hostregels.mjs` — GEEN bevinding

Deze module staat in `lib/` en heeft geen productie-importeur, maar dat is hier
de bedoeling: zij is de **meetlat** van `scripts/seo/test/hostregels.test.mjs`,
die elke uitgegeven `ctaUrl` tegen de werkelijke bestandsboom legt onder beide
`try_files`-varianten. De toets ís de afnemer. Vermeld omdat de ruwe meting hem
opvoert en een volgende lezer anders dezelfde vraag stelt.

---

## Review 2 · De poort — GEEN BEVINDING

**Meting** (`02-poortreview-ruwe-meting.txt`): alle `*.test.mjs` op schijf
(buiten `node_modules`, `.git`, `uitvoer`, `intelligence`, `vibe`, `aanvraag`,
`beheer`, `.sync`) naast de lijst die `scripts/toets.mjs --lijst` ontdekt.

```
toetsbestanden op schijf: 94
ontdekt door de suite:    94
NIET ontdekt: geen
```

Elke toets die deze ronde is toegevoegd, draait dus werkelijk centraal mee. Dat
was de expliciete eis, en zij is gehaald — met één aantekening die buiten deze
meting valt en in review 1 van de vorige oplevering stond: **de centrale suite
draaide tot 2 december in geen enkele CI-job**. Dat is in dezelfde ronde
hersteld met de job `wortelsuite`, en de haak die het vastlegde is meegedraaid
in plaats van verwijderd.

---

## Review 3 · De belofte — GEEN OVERTREDING, MET ÉÉN AANTEKENING

**Meting** (`03-beloftereview-ruwe-meting.txt`): elke link die de
conversiecomponent uitgeeft, uit `data/seo/paginaclassificatie.json`, naast de
vlaggen in `data/seo/vlaggen.json` en de gebruiksvormen van de Capaciteitskaart.

```
knoppen naar /aanvraag        : 395
daarvan met rapportagetype    : 395
daarvan met herkomst van=/p=  : 395
```

Per type: `gebiedsrapportage` 351, `netcongestieanalyse` 16,
`batterijverkenning` 6, `laadpleinanalyse` 6, `vastgoedenergieanalyse` 4,
`ems-verkenning` 3, `zonpotentieel` 3, `subsidieverkenning` 2,
`elektrificatieanalyse` 2, `bedrijventerreinrapportage` 1, `portefeuillescan` 1.

### De twee knoppen met een UIT-vlag — nagemeten, GEEN overtreding

Twee pagina's dragen een `rapportagetype` waarvan de vlag op UIT staat:
`/sectoren/bedrijventerreinen` (bedrijventerreinrapportage) en
`/toepassingen/meerdere-locaties` (portefeuillescan).

Dat leek een overtreding van "een CTA mag niet beloven wat niet geleverd kan
worden". Nagemeten is het dat niet, en het verschil zit in wat de vlag
betekent. `vlaggen.json` zegt letterlijk: *mag de conversieweg dit type BIJ
NAAM beloven, ja of nee.* Gemeten knopteksten op die twee pagina's:

| pagina | knoptekst |
|---|---|
| `/sectoren/bedrijventerreinen` | "Vraag een energieadvies voor dit gebied aan" |
| `/toepassingen/meerdere-locaties` | "Vraag een energieadvies voor uw pand aan" |

Geen van de twee noemt het type. En de parameter zelf belooft niets: gemeten in
`aanvraag/aanvraag.js` wordt `rapportagetype` uitsluitend gelezen als
**zoekintentie** (`staat.intentie`), niet als documentbelofte. De degradatie
werkt dus zoals bedoeld: de vlag haalt de naam van de knop en laat de context
reizen.

### AANTEKENING 3.1 · 351 van de 395 knoppen beloven hetzelfde

89 % van de conversiewegen vraagt `gebiedsrapportage` — het breedste en minst
onderscheidende type. Dat is geen defect: de vlaggen van de smalle typen staan
UIT omdat hun aanvraagreis de benodigde velden niet verzamelt
(`bedrijventerreinrapportage` vraagt `terreinnaam`, `portefeuillescan` vraagt
een objectlijst). Commercieel is dit wél het grootste openstaande punt van de
conversielaag: de propositie per pagina is scherp, de belofte op de knop is dat
niet. Het staat in `vlaggen.json` onder `_openstaand` en hoort een eigen ronde.

---

## Review 4 · De reden — GEEN BEVINDING

**Meting** (`04-redenreview-ruwe-meting.txt`) over de veertien voorbeelden en
hun veertien momentopnamen:

```
modules op LEEG           : 10
daarvan ZONDER reden      : 0
feiten niet-gemeten       : 6
daarvan ZONDER reden      : 0
```

Elk leeg blad zegt waarom het leeg is, en elke bron die niets leverde zegt
waarom. Dat is de kernbelofte van deze rapportages en zij wordt op de
voorbeeldenset gehaald.

---

## Wat deze review NIET heeft gemeten

Eerlijk benoemd, want het zijn de plekken waar een volgende reviewer moet
beginnen:

| niet gemeten | waarom |
|---|---|
| ~~De twaalf browserreizen ná de wijzigingen van 2 december~~ | **INMIDDELS GEDRAAID** en groen: 24 van 24 reizen (twaalf pagina's × desktop 1440 en mobiel 390), 11 van 11 zoekintenties, 7 van 7 paginafamilies, 367 van de 395 aangesloten pagina's vertegenwoordigd. Uitvoer in `../oplevering-ronde3-metingen/browserreizen.log` |
| De visuele controle van elke pagina | de PDF-poort meet dat bladen en pagina's gelijk zijn en dat elke pagina een voetregel heeft; of een blad er *goed uitziet* is daarmee niet gemeten |
| Het dashboard in een browser | de routes zijn met curl gemeten (503/401/200). Of het scherm onder `beheer/` die routes correct uitleest, is niet gemeten — en het scherm is bovendien niet in het publieke artefact opgenomen (V6) |
| ~~De landelijke dekking van de gebiedsprofielen~~ | **AFGEROND**: 341 van de 342, alle 341 met een echte pandtelling. Alleen Rotterdam ontbreekt — gemeten timeout bij de bron, ook met 240 s |

---

## Eindoordeel per niveau

| niveau | oordeel | grond |
|---|---|---|
| per component | **PASS** | suite 2.827/2.827, alle structurele poorten groen |
| één lokale gebruikersreis | **PASS** | de paginareis met attributiecontrole, nu met een eigen meetlat buiten het harnas |
| geïntegreerde werkstroom | **PASS** | de voorbeeldenset 14/14 PASS én de twaalf browserreizen 24/24 na alle wijzigingen van deze dag |
| volledige lokale oplevering | **DEELS** | drie backlogtaken open en twee deels; de profielen zijn met 341 van 342 wél zo compleet als de bron toelaat |
| productiegereedheid | **NEE** | drie blokkerende voorwaarden: V1 (`aanvraag/` niet op `origin/main`), V7 (beheersleutel in de historie van `23def60`) en V8 (de apex weigert echte browsers met 403/400) |

**Er is dus geen algemene PASS voor Ronde 3**, en dat is de juiste uitkomst:
twee releasevoorwaarden zijn blokkerend en één ervan vraagt een handeling die
alleen de directie kan geven.
