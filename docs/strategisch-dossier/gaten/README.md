# Het gatenregister — §5, §22 en de verduidelijking van de directie

**Status:** SAMENGESTELD uit 28 dekkingsanalyses (workflow `wf_bd1846b8-575`,
3 december 2026). `register.json` draagt elk ruw gat met zijn herkomst;
`clusters.json` draagt de ontdubbelde vorm. Beide zijn machineleesbaar, zodat
een telling niet met de hand hoeft.

**De verantwoording staat niet meer in dit document.** Zij staat in
`herkomst.mjs` en `../verantwoording.mjs`, en die draaien. Wat hieronder volgt
is de herkomst van de registers; wat de 303 gaten STAAN is een meting:

```
node docs/strategisch-dossier/gaten/herkomst.mjs     # de keten en de boekhouding
node docs/strategisch-dossier/verantwoording.mjs     # één uitkomst per gat, met sondes
node docs/strategisch-dossier/gaten/nameting.mjs     # de terugmeldketen nagemeten op de code
node docs/strategisch-dossier/gaten/reconciliatie.mjs # §11: de 47 overdrachten, definitief
```

## §11 — BELEGD_BIJ_ANDER_PAKKET is geen eindstatus meer

De vorige oplevering sloot **47 gaten** af als `BELEGD_BIJ_ANDER_PAKKET`. §11
van de activeringsopdracht noemt die stand geen eindstatus en staat er vier toe:
aantoonbaar opgelost, dubbel **met verwijzing**, niet van toepassing **met
onderbouwing**, en aantoonbaar extern geblokkeerd. De elf pakketten waarnaar die
47 waren doorgeschoven zijn samengevoegd, dus is de vraag niet meer wie het doet
maar **of het is gebeurd**.

`reconciliatie.mjs` legt elk van de 47 langs de zes stappen die §11 opsomt, en
`../verantwoording.mjs` neemt die uitkomst over als hoogste laag — boven de
nameting, om dezelfde reden waarom de nameting boven een ronde staat.

Gemeten op 5 december 2026:

| uitkomst | aantal | wat |
| --- | --- | --- |
| van klasse veranderd | 8 | zes aantoonbaar opgelost, één extern, één dubbel |
| open en zelfstandig uitvoerbaar | 39 | `ZELF_UITVOERBAAR_OPEN`, met pad en sonde per gat |
| nog op BELEGD | 0 | de uitgang is dicht |

**Twee van de acht stonden open terwijl zij gedicht waren**, en de oorzaak is
dezelfde als bij een poort die zijn eigen beschrijving leest — alleen de andere
kant op: hun sonde keek naar `scripts/browsertest-twaalf.mjs` terwijl de reis in
`scripts/browsertest/dashboardreis.mjs` is gebouwd. Een sonde die naar de oude
plaats wijst, blijft melden dat het gat openstaat.

**`verantwoording.mjs` drukt hierdoor TWEE eindoordelen af, want het zijn twee
vragen — en alleen het eerste zet de exitcode om:**

```
EINDOORDEEL VERANTWOORDING = PASS   (de classificaties zelf: sondes, bewijs, overdrachten)
§11 OPENSTAAND WERK      = 39 ZELFSTANDIG UITVOERBARE GATEN OPEN   (de stand van het werk)
```

Een BELEGD is VEROUDERING — de regel wijst naar een eigenaar die niet bestaat —
en maakt de meting rood. Een `ZELF_UITVOERBAAR_OPEN` is OPENSTAAND WERK: de
classificatie klopt, de sonde bevestigt haar, het werk is niet gedaan. Die twee
in één emmer gooien zou de exitcode van een classificatiecontrole aan de stand
van het werk hangen, en `oplevering.mjs` schrijft bij deze meting zelf op dat
zij *"niet op het AANTAL open gaten"* blokkeert.

§32 — *"Geen algemene PASS wanneer zelfstandig oplosbare essentiële
functionaliteit ontbreekt"* — wordt afgedwongen door de poort die daarvoor is.
`scripts/release/eindcriteria.mjs` is niet gewijzigd en ging op twee criteria om:

| criterium | zonder deze ronde | met deze ronde |
| --- | --- | --- |
| 3 · nul zelfstandig uitvoerbare openstaande gaten | GEHAALD (69 − 47 belegd − 22 extern = 0) | **NIET GEHAALD** — 39 van 62 |
| 1 · nul zelfstandig uitvoerbare gedeeltelijke requirements | GEHAALD (9 van 9 niet zelf uitvoerbaar) | **NIET GEHAALD** — OPL-04 |

De **22 externe** gaten zijn op dezelfde dag hercontroleerd tegen `process.env`
en de bestaande configuratie, zoals §11 en §6 vragen. Niet alle 22 langs
dezelfde weg: alleen een SLEUTEL-blokkade is tegen de omgeving te meten, en een
juridische toestemming, een onbereikbare bron of een directiebesluit niet — daar
staat `NIET_GEMETEN_LANGS_DEZE_WEG` en geen nul. Geen enkele blokkade bleek
vervallen; de sleutelsonde drukt nooit een waarde af.

## De zwakste grond in de verantwoording, en hoe zwak

Voor **203 van de 289 clusters** rust de uitkomst op de TERUGMELDKETEN: de
werkstroom die het cluster bezat heeft het in ronde 1 of 2 niet teruggemeld, en
de integratiecommit van die ronde staat in de historie. De sonde eronder meet of
`56f12613` of `63144c97` een voorouder van HEAD is — **één feit voor
tweehonderd regels**, waar voor alle 203 tegelijk, en over een individueel gat
zegt het niets.

`nameting.mjs` legt dertien van die regels tegen de code. Gemeten op 5 december
2026:

| | aantal |
|---|---|
| nagemeten | 13 |
| weerspreken de keten | **8** |
| bevestigen de keten | 5 |
| niet nagemeten | 190 |

De dertien zijn GESELECTEERD en geen steekproef: een machinale zoektocht koos de
gaten waarvan de eigen toelichting een naam of term noemt die in de gevolgde
code niet voorkomt, en daarnaast is de hele laag **Back-up en herstel** (negen
clusters) van begin tot eind nagelopen. Acht van dertien is dus geen schatting
voor de 203.

Zeven van de acht staan nog open en zijn bij het pakket belegd dat het onderwerp
bezit (security-en-release tweemaal, scheduler-en-actualisatie,
negen-commerciele-ingangen tweemaal, rapportkwaliteit tweemaal). De achtste —
**G-87cb2fd4, queueherstel (§60 post 8)** — viel bij geen enkel pakket en is in
dit pakket gebouwd: `api/rapport/wachtrijstaat.js`, met
`api/test/wachtrijherstel.test.mjs` eronder.

Van die negen Back-up-en-herstelclusters bleken er **zeven gedicht**: de
ondergrens per onderdeel bestaat, de Capacity-momentopname wordt op de vorm uit
het product geproefd, de geografische dataversies gaan niet meer over vijf van de
342 profielen, de §60-telling in de toets is dynamisch geworden,
`opslagbackup.mjs` bestaat, en `test/herstel-opslaglaag.test.mjs` en
`test/rollback-git.test.mjs` bestaan beide. De achtste was queueherstel. De
negende — **G-a95b40d7** — staat nog: PROD-04 wijst geen van die bestanden aan
en zijn bewijsveld zegt nog "zeven onderdelen op HERSTELD 7/7" terwijl de proef
negen onderdelen draait. Dat is een wijziging in de CENTRALE matrix en daarom
belegd, niet hier doorgevoerd.

En de module heeft in dezelfde run één van haar EIGEN regels weerlegd:
G-fc15bbb3 (§28 Digitale PR) stond er eerst als open, op grond van de tekst van
het register. De sonde zei nee — het PR-proces staat sinds `5328519e` in
`scripts/authority/pr/` met 33 groene toetsen.

**Daarnaast meet zij per terugmeldcluster of de grond nog NA TE METEN is**: 157
clusters noemen in hun eigen toelichting een bestand dat in deze boom bestaat, 5
noemen uitsluitend bestanden die hier niet bestaan (elk met de reden in
`ZONDER_ANKER`), en 41 noemen geen enkel bestand. Dat laatste is NIET GEMETEN en
geen nul.

## De ontdubbeling, met traceerbaarheid

| | aantal |
|---|---|
| ruwe gaten uit de 28 analyses | 303 |
| na clusteren op betekenis | 289 |
| ontdubbeld | 14 |
| zelfstandig uitvoerbaar (ruwe gaten) | 267 |
| zelfstandig uitvoerbaar (clusters) | 256 |
| niet zelfstandig (clusters) | 33 |

**Ontdubbeld op BETEKENIS en niet op tekst.** Een eerste poging op
genormaliseerde tekst leverde nul dubbelingen: elke agent schreef zijn eigen
formulering, dus letterlijk gelijke gaten bestaan niet. De clustering gebruikt
daarom een tokenoverlap (Jaccard ≥ 0,20) over `wat` plus `toelichting`. De
MEDIANE overlap tussen willekeurige gatenparen is 0,032 — de 289 clusters zijn
dus echt verschillende items en geen herformuleringen van elkaar.

**De traceerbaarheid blijft volledig.** Elk cluster draagt de id's van zijn
leden (`leden`), en elk lid staat met zijn eigen onderdeel, requirement-lijst,
soort en toelichting in `register.json`. Niets is samengevoegd zonder spoor.

### Twee velden die de ontdubbeling WEL liet vallen

Nagemeten op 5 december 2026, en hersteld in `herkomst.mjs`:

- **`soort`** — de §5-reden — wordt van het eerste lid overgenomen. **Vier
  clusters** voegen leden samen met een ANDERE soort, en dan verdwijnt die
  tweede reden. Dat is geen boekhouding: de soort bepaalt WIE het gat kan
  wegnemen.
- **`onderdelen`** — de laag waar het gat zit — staat in **geen enkel** van de
  289 clusters.

`volledigCluster()` geeft beide terug uit de leden in `register.json`, en
`test/herkomst.test.mjs` wordt rood zodra een cluster een veld van een lid
verliest. De requirements gaan NIET verloren: die zijn de vereniging van de
leden, en dat is gemeten over alle 289.

## De herkomstketen van de terugmeldingen

`ronde2.json` en `ronde3.json` dragen wat een ronde met reden NIET heeft
gedaan. **54 van die 224 terugmeldingen noemen geen gat-id** — zij schrijven
`Cluster 12` of `C43`, en dat is de POSITIE in de clusterlijst van een
werkstroom. Zonder sleutel was voor die 54 niet te zeggen welk van de 303 gaten
werd teruggemeld, en dan is §5's volledige traceerbaarheid voor hen onhaalbaar.

Gemeten: `Cluster N` is de nummering van de werkstroom `seo` (22 clusters) en
`CN` die van `rapportniveaus` (50 clusters). `herkomst.mjs` lost elke
terugmelding op en draagt per oplossing de gemeten tekstoverlap mee. Uitslag:
**224 van 224 opgelost, 0 onopgelost**, waarvan 54 via de positiesleutel met een
mediane overlap van 0,43.

Vijf positieverwijzingen wijzen een ANDER cluster aan dan het id in dezelfde
regel (vier gevallen) of dan de tweede positie in dezelfde regel (één geval,
`Cluster 8 (C43)`). Het is de nummering van een eerdere ronde. Die vijf worden
verworpen; zonder die voorrangsregel zouden er clusters als teruggemeld gelden
die het niet zijn.

Zonder deze sleutel blijft de keten gebroken, en dat is gemeten door haar uit te
zetten: `NOTATIE` leeg geeft **54 onopgelost** en 10 van de 27 toetsen rood.

## De rondeboekhouding, en waar de verslagen niet sloten

| | clusters |
|---|---|
| zelfstandig uitvoerbaar | 256 |
| gesloten in ronde 1 (niet teruggemeld) | **85** |
| gesloten in ronde 2 | **118** |
| open aan het begin van ronde 3 | **53** |

Deze telling SLUIT: 85 + 118 + 53 = 256, en geen cluster valt in twee bakken.
Zij wijkt af van de getallen in de rondeverslagen, en die afwijking is gemeten
in plaats van weggewerkt:

- `56f12613` ("integratie: tien werkstromen, **68 clusters**") — de keten
  rekent 85 clusters toe aan ronde 1. Zeventien clusters zijn dus noch in dat
  verslag geteld, noch teruggemeld.
- `63144c97` ("**50** van de 171 clusters gedaan, **64** met reden niet") —
  50 + 64 dekt 114 van de 171. De keten meet 118 gesloten en 53 teruggemeld.

`herkomst.mjs` draagt dat verschil in `verslagafwijking` en de toets wordt rood
zodra het stil gelijk wordt getrokken.

## Elf clusters waarin de lezers elkaar TEGENSPREKEN

Dit was de belangrijkste uitkomst van de ontdubbeling, en zij is geen
boekhouding. In elf clusters zou twee lezers een ANDER GETAL voor hetzelfde
onderwerp noemen:

- §8 niveau 3: *"tien van de twintig onderwerpen"* tegenover *"negen van de
  twintig"*
- §24 publicatiecontroles: *"vijf van de twaalf ontbreken"* tegenover *"zeven
  van de twaalf ontbreken"*
- §40/§41 dashboard: *"twaalf van de negentien"* tegenover *"zes van de
  twaalf"* — twee verschillende noemers voor twee verschillende paragrafen

**HET GETAL ELF IS NIET GEREPRODUCEERD, en dat hoort hier te staan.**
`herkomst.mjs` vindt tegenspraken machinaal: dezelfde paragraaf, hetzelfde
geheel, een ander deel. Dat levert **8** tegenspraken over 41 uitspraken van de
vorm "X van de Y". Er stond bij dit document geen lijst van elf, dus is niet na
te gaan welke drie ontbreken. Van de drie voorbeelden hierboven is er één
(§40/§41) in dit document zelf al weerlegd — verschillende noemers — en één
(§24) heeft de vorm *"vijf ervan"*, zonder noemer in dezelfde zin; die vindt
geen machine.

Wat de meting WEL vindt, staat met beide lezingen en hun gat-id in de uitvoer.
Elk van hen is belegd bij de werkstroom die het onderwerp uitvoert, met de
opdracht het aantal zelf na te meten en de afwijking te benoemen. Dat de twee
lezers onafhankelijk van elkaar een ander getal kregen, is precies de reden dat
§14 om onafhankelijke hertests vraagt.

## De 33 niet-zelfstandige clusters

Zij staan apart in `clusters.json` met `zelfstandig: false`. §26 stelt de eis
scherp: een omvangrijke reparatie, een architectuurkeuze en een ontbrekende
lokale implementatie zijn **geen** externe blokkade. Alleen aantoonbaar
ontbrekende externe toegang of juridische toestemming mag die naam dragen, en
elk van hen moet de exacte afhankelijkheid noemen. Dat wordt per cluster
onderbouwd in `docs/strategisch-dossier/externe-blokkades.md`.

`verantwoording.mjs` neemt die 33 over met **één gemeten afwijking**:
`G-482ef1a1` (geen schrijfbevoegdheid op een echt CRM) staat in dat document
twee keer, in A1 én in C, en de telling 21/6/6 klopt alleen als hij in C wordt
geteld. §26 vraagt de GEMETEN blokkade en die is er — `CRM_MODUS=live` is
verboden — dus staat hij onder `EXTERN_GEBLOKKEERD`. Daarmee is A 22 en C 4, bij
een ongewijzigd totaal van 33.

## Hoe dit wordt uitgevoerd

De clusters zijn naar requirementfamilie gegroepeerd in werkstromen, zodat elke
werkstroom een samenhangend gebied met een disjuncte bestandsverzameling heeft.
Dat is dezelfde opzet als de reparatieronde van §4, waar nagemeten nul overlap
tussen tien gelijktijdige worktrees bleek.

## De bestanden

| bestand | wat erin staat |
|---|---|
| `register.json` | de 303 ruwe gaten, elk met id, soort, requirements, onderdeel en toelichting |
| `clusters.json` | de 289 clusters met hun leden |
| `stromen.json` | de tien werkstromen van ronde 1, met de 256 zelfstandige clusters |
| `ronde2.json` | de 171 terugmeldingen van ronde 1, hergroepeerd per bestand |
| `ronde3.json` | de 53 terugmeldingen van ronde 2, per codegebied |
| `eenentwintig.json` | de requirement-id's waarop de analyses zijn gericht |
| `extern-ronde2.json` | de blokkades die ronde 2 zelf heeft gemeten |
| `herkomst.mjs` | **de keten**: de brug, de boekhouding, het ontdubbelverlies, de tegenspraken |
| `nameting.mjs` | **de terugmeldketen nagemeten**: dertien gaten tegen de code, en per cluster of zijn grond na te meten is |
| `reconciliatie.mjs` | **§11**: de 47 overdrachten langs de zes stappen, de vier eindstanden als eigenschap, en de 22 externe gaten tegen de omgeving |
| `../verantwoording.mjs` | **de uitkomst per gat**, met een sonde die in elke run draait |
