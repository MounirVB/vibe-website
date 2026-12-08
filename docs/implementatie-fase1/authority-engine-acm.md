# Authority Engine — het eerste informatieproduct, en waarom het niet op een ACM-API draait

De opdracht vraagt een eerste ACM-gebaseerd informatieproduct met geverifieerde rechten. Ik heb
eerst gemeten of er een ACM-databron is. **Die is er niet.**

---

## 1 · Wat ik heb gemeten, 29 november 2026

| wat | uitkomst |
|---|---|
| `https://www.acm.nl/nl/publicaties/open-data` | **HTTP 404** |
| `https://api.acm.nl/` | **geen verbinding** (HTTP 000) — niet "bestaat niet", maar niet bereikbaar vanaf deze machine |
| datasets op data.overheid.nl onder `organization:autoriteit-consument-en-markt` | **0** |
| vrij zoeken op `ACM energie` in het CKAN-register | **1** record: *Register voor de gasaansluitplicht*, CC-0, en dat staat op naam van **DONL Dataregister**, niet van de ACM |
| `https://www.acm.nl/nl/publicaties` | **HTTP 200**, 74 kB HTML |
| `https://www.acm.nl/robots.txt` | **HTTP 200**, standaard Drupal-robots, inhoud niet uitgesloten |
| een hergebruiksverklaring op `acm.nl/nl/copyright` | **301**, geen verklaring gelezen |

**Conclusie: de ACM heeft geen open-datakanaal, geen API en geen datasetregistratie.** Een
informatieproduct bouwen op "de ACM-API" kan niet, omdat die niet bestaat. Dat is een feit, geen
tekortkoming van de uitvoering.

## 2 · Wat wél werkt — en waarvan de rechten vaststaan

ACM-besluiten worden gepubliceerd in de Staatscourant, en die loopt via KOOP. Gemeten:

```
GET https://repository.overheid.nl/sru
  ?operation=searchRetrieve&version=2.0&maximumRecords=3
  &query=c.product-area==officielepublicaties
     AND dt.creator=="Autoriteit Consument en Markt"

HTTP 200 · application/xml · numberOfRecords = 5.207
```

Drie voorbeeldrecords uit dat antwoord:

- *Besluit van de Autoriteit Consument en Markt van 21 mei 2026 met kenmerk ACM/UIT/657322 tot
  wijziging van de v…* — 2026-05-27
- *Ontwerpbesluit bindendverklaring toezeggingen Koninklijke KPN N.V en haar groepsmaatschappijen
  en Glaspoort B.…* — 2022-04-15
- *Besluit van de Autoriteit Consument en Markt van 16 februari 2017, kenmerk ACM/DE/2017/200909,
  tot wijziging v…* — 2017-02-17

| | |
|---|---|
| **5.207 ACM-besluiten**, machinaal doorzoekbaar | met titel, datum en ACM-kenmerk |
| **licentie: CC0** | officiële publicaties; het KOOP-kanaal is in fase 2 vastgesteld als CC0 |
| **kosten: € 0** | geen sleutel, geen abonnement |
| **de val** | gebruik `repository.overheid.nl/sru`. `repository.officiele-bekendmakingen.nl` **resolveert niet** |

**Dit is de enige route naar ACM-materiaal waarvan het hergebruiksrecht vaststaat.** Scrapen van
`acm.nl` zou werken en is juridisch ongedekt: er is geen hergebruiksverklaring gelezen.

## 3 · Het product — "Wat de toezichthouder vorige maand besloot"

Een maandelijkse publicatie op `vibeenergy.nl` die ACM-besluiten over het elektriciteitsnet
ontsluit voor zakelijke afnemers. Niet een nieuwsbrief over de ACM, maar een vertaling: **wat
betekent dit besluit voor een bedrijf met een grootverbruikaansluiting?**

### Waarom dit en niet iets anders

| | |
|---|---|
| **niemand doet het** | ACM-besluiten over tariefstructuren, transportvoorwaarden en congestiemanagement verschijnen in de Staatscourant en blijven daar. Er is geen Nederlandstalige vertaling voor de zakelijke afnemer |
| **het past op de as die wél bewezen is** | fase 2 stelde vast dat netcongestie en laadinfrastructuur de vraag dragen, en dat de geografische as dat niet doet |
| **het is juridisch schoon** | CC0, met bronvermelding en een directe link naar het besluit |
| **het is niet te verzinnen** | elk item verwijst naar een besluit met een kenmerk en een datum. Dat maakt het controleerbaar — en controleerbaarheid is precies waar generatieve concurrentie het aflegt |

### De vorm

Per besluit vier velden, en geen vijfde:

| veld | regel |
|---|---|
| **wat de ACM besloot** | de kern, in één zin, zonder interpretatie |
| **voor wie dit geldt** | de doelgroep uit het besluit zelf, niet een geschatte doelgroep |
| **wat een bedrijf nu anders moet doen** | **alleen als het besluit dat zegt.** Staat het er niet, dan staat er: *"dit besluit vraagt vandaag geen actie"* |
| **bron** | kenmerk, datum, directe link naar officielebekendmakingen.nl |

### De poorten die erop horen

Dezelfde vorm als de taalpoorten van de Report Engine, want het risico is hetzelfde:

| poort | keurt af |
|---|---|
| **A1** | een item zonder kenmerk en zonder brondatum |
| **A2** | een handelingsadvies dat niet letterlijk uit het besluit volgt — dat is juridisch advies en dat geven wij niet |
| **A3** | een besluit ouder dan de genoemde periode, zonder dat die ouderdom erbij staat |
| **A4** | de woorden "moet", "verplicht" of "boete" zonder een artikelverwijzing |

## 4 · Wat dit NIET is

| | |
|---|---|
| **geen juridisch advies** | wij vertalen een besluit, wij duiden het niet. Dat onderscheid moet in de publicatie staan, niet in een disclaimer onderaan |
| **geen volledigheid** | 5.207 besluiten beslaan alle ACM-domeinen, inclusief telecom en vervoer. Een filter op het energiedomein is **nog niet gebouwd en niet gemeten** |
| **geen automatische uitgifte** | elk item vraagt een menselijke lezing van het besluit vóór publicatie. Een besluit verkeerd samenvatten is erger dan het niet samenvatten |

## 5 · Wat nog NIET is vastgesteld

| onderwerp | status |
|---|---|
| hoeveel van de 5.207 besluiten over **energie** gaan | **NIET GEMETEN.** De query filterde op auteur, niet op onderwerp |
| of de SRU-respons de **volledige besluittekst** draagt of alleen metadata | **NIET GEMETEN.** Titel, datum en kenmerk zijn gezien; het tekstveld niet uitgelezen |
| de **rate limits** van KOOP SRU | **NIET GEMETEN** — dat zou een belastingtest zijn |
| of ACM-besluiten een **geografisch veld** dragen | **NIET GEMETEN.** Vermoedelijk niet; dan is dit een landelijk product en geen gemeentelijk |

## 6 · De eerstvolgende stap

Eén query op het energiedomein, en tellen wat eruit komt. Pas als dat aantal bekend is, is te
zeggen of dit een maandelijkse publicatie draagt of een kwartaalpublicatie. **Dat getal verzin ik
niet vooruit.**
