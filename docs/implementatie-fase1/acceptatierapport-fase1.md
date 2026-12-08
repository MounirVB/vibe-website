# Acceptatierapport fase 1 — de Report Engine

Peildatum 29 november 2026. Branch `impl/fase1-rapportengine-20261129`, **niet gepusht**.

> **Eindoordeel: de engine werkt en levert vier beoordeelbare rapportages. De keten is NIET af.**
> Van de keten bezoeker → adres → data → rapport → **PDF → e-mail → CRM → opvolging** zijn de
> eerste vier schakels gebouwd en getoetst. De laatste drie niet: die hangen aan het dashboard,
> en daar is geen toegang toe. Dat staat in §5, met wat er precies ontbreekt.

---

## 1 · Wat er is

| | |
|---|---|
| keten | adres → verblijfsobject → pand → dak → opbrengst → zes modules → HTML → PDF |
| externe bronnen | **5 aanroepen**, alle gratis, geen sleutel, geen abonnement |
| kosten per rapportage | **€ 0** |
| doorlooptijd | circa 2 seconden per rapport, inclusief de hoogtemeting en de PDF |
| vastgoedtypen | gebied, bedrijfspand, kantoorpand, appartement, appartementencomplex |
| tests | **207**, alle groen |
| poorten per rapport | taalpoorten (4 regels), licentiepoort (3 controles), PDF-keuring (4 controles) |
| regressie fase 0 | **18 SEO-poorten PASS**, 37 bestaande tests groen |

De vier voorbeeldrapportages staan op het bureaublad in `Vibe-Rapportages-Fase1/`.

---

## 2 · Drie onafhankelijke beoordelaars, met de opdracht het te laten falen

| beoordelaar | oordeel | bevindingen |
|---|---|---|
| **commercieel en redactioneel** | *"dit is nog geen klantdocument"* | 9, waarvan 5 blokkerend |
| **licentie en juridisch** | **FAIL** | 11, waarvan 5 blokkerend |
| **softwarekwaliteit (mutatieharnas)** | **blokkerend** | 16, plus een mutatiescore van **31 %** |
| **data-integriteit (echte adressen)** | **blokkeren** | 9, waarvan 3 blokkerend |

**Alle blokkerende bevindingen zijn gerepareerd.** De lijst hieronder is niet volledig; de
volledige verantwoording staat in de commitboodschap van `4862d53`.

### De vijf die het zwaarst wogen

**1 · De opbrengst was een factor twee te hoog op elk zadeldak.** Beide dakschilden werden op het
zuiden gewaardeerd. En op een plat dak werd met 35° gerekend — de gunstigste hoek die bestaat — op
een pagina die juist eerlijk belooft te zijn over haar aannames. Nu volgt de hoek uit de gemeten
verhouding plat/schuin, en waar de oriëntatie onbekend is staat er een **bandbreedte** met de reden
erbij.

**2 · `--type Appartement` met een hoofdletter werd stil een bedrijfspand** — het enige type dat
het dak wél toeschrijft. Op een echt adres gaf dat het dak van een complex van 69 woningen aan één
appartement van 60 m²: 133.008 kWh. Een typefout in één veld schakelde het acceptatiecriterium
A1.7 uit.

**3 · De netbeheerder las een veld dat niet bestaat.** In 31 gemeenten stond één naam onder het
label *"Netbeheerders"*, pal naast de zin *"wij kiezen er geen voor"* — en op twee gecontroleerde
adressen was die ene naam ook nog de verkeerde.

**4 · Alle poorten stonden groen terwijl er vijf licentiefouten in zaten.** De taalpoorten toetsen
claims; er was niets dat een ontbrekende bronvermelding tegenhield. Daarom is er nu een
**licentiepoort**, en die reproduceerde onafhankelijk alle vijf.

**5 · A1.4 beweerde reproduceerbaarheid die er niet was.** De dataversie dekte het verblijfsobject
en de netbeheerder niet, dus een ander adres met een tienvoudige oppervlakte kreeg hetzelfde
nummer — terwijl het rapport zelf afdrukte dat hetzelfde nummer hetzelfde document oplevert.

### Wat de beoordelaars NIET konden breken

De complextoeschrijving (twee mutaties betrapt), de minimumsetgrendel, de regel dat nooit een
project uit een andere regio als lokale ervaring wordt opgevoerd, de bladtelling in de voetregel,
de kern van de ondertekende verwijzing, en de PDF-poort. Op 60.000 zoekdocumenten, emoji in
gemeentenamen, lege strings en een gemeentenaam van 100.000 tekens kwam geen enkele uitzondering
en geen enkele verzonnen waarde.

---

## 3 · Acceptatiecriteria — eerlijk per stuk

| # | criterium | status |
|---|---|---|
| **A1.1** | geen verplichte technische invoer | **GEHAALD.** Vijf velden, alle adresgegevens. De test was eerst een tautologie en is vervangen |
| **A1.2** | elke module heeft een eerlijke lege staat | **GEHAALD**, en uitgebreid: een bron die 200-met-HTML geeft wordt nu een storing en geen uitspraak over het register |
| **A1.3** | elk gegeven draagt bron, dataversie en herkomst | **GEHAALD** voor kenmerkregels en rekenstappen |
| **A1.4** | reproduceerbaar uit de dataversie | **GEHAALD NA REPARATIE.** Vier van vier byte-identiek met het netwerk dicht |
| **A1.5** | de drie verboden gevolgtrekkingen afgedwongen | **GEHAALD NA REPARATIE.** De vrijwaring keek over een hele alinea; nu binnen de zin. Vijf gemeten doorglippers worden alle vijf afgekeurd, drie echte waarschuwingen blijven door |
| **A1.6** | de adresketen weigert wat hij niet zeker weet | **GEDEELTELIJK.** De weigering werkt; de adresparser is gerepareerd. **Maar: matchkwaliteit B blokkeert niets.** Zie §4 |
| **A1.7** | een complex levert geen pandsdak per adres | **GEHAALD**, en bewezen: hetzelfde adres geeft `dak=GEWEIGERD` als appartement en `dak=GEREED` als complex |
| **A1.8** | end-to-end met een gemarkeerd testrecord | **NIET GEHAALD — NIET GEÏMPLEMENTEERD.** Zie §5 |
| **A1.9** | de PDF niet op een voorspelbaar pad | **BIBLIOTHEEK GEREED, NIET AANGESLOTEN.** 19 tests, waarvan 13 negatief. Maar de PDF staat nog op `<map>/<naam>.pdf` |
| **A1.10** | geen persoonsgegevens in analytics | **GEHAALD.** De negen privacytests uit fase 0 zijn onaangetast; de engine raakt geen analytics |

**Zeven van de tien gehaald, één gedeeltelijk, twee niet.**

---

## 4 · Wat ik WEET dat er nog niet goed is

Dit zijn geen vermoedens maar gemeten tekortkomingen die ik bewust niet heb gerepareerd, met de
reden.

### 4.1 · Matchkwaliteit B blokkeert niets — en dat hoort wel

De specificatie zegt bij A1.7: *"matchkwaliteit B blokkeert die toeschrijving"*. Dat doet de code
niet. Een adres als `Kerkstraat 1 Land van Cuijk` geeft tien kandidaten in dezelfde gemeente, en
het rapport kiest er stil één — met klasse B op het titelblad als enige signaal.

**Waarom niet gerepareerd:** dit vraagt een KEUZE die niet van mij is. Bij `AMBIGU` hoort de
voorkant de kandidaten te tonen, en die voorkant bestaat nog niet. Hard blokkeren op klasse B zou
vandaag een groot deel van de bedrijfspanden met unitnummers afwijzen, en dat is net zo fout.

**Wat er nu wél gebeurt:** klasse B staat op het verantwoordingsblad uitgelegd, met de uitnodiging
het te melden als het adres niet klopt.

### 4.2 · De gebiedsrapportage is geen product

De beoordelaar was hier het hardst, en terecht: *"de titel belooft energie, en in zes pagina's
staat geen enkel energiegetal."* Wat er staat is een CBS-bedrijventabel.

**Waarom niet gerepareerd:** dit vraagt een besluit over de LEZER. Is dit een gemeente, een
gebiedsontwikkelaar, een bedrijventerreinvereniging? Zonder die lezer is er geen inhoud te kiezen.
Wat ik wél heb gerepareerd is de fout die hem als mislukking liet lezen: het eerste actiepunt was
*"Het adres bevestigen — wij hebben dit adres niet eenduidig kunnen vaststellen"*, in een rapport
waar nooit een adres is gevraagd.

**Advies:** schrappen als faalmodus, of vullen met echte gebiedsinhoud — hoeveel m² dakoppervlak
ligt er in deze gemeente op panden boven 500 m², en hoeveel daarvan is onbenut. Dat is een gesprek
waard; het aantal kappers in Arnhem niet.

### 4.3 · Er staat geen bedrag in

De beoordelaar: *"zonder bedrag is er geen gesprek."* Dat klopt, en de engine heeft alles om een
bandbreedte te geven: 91,8 kWp is bekend.

**Waarom niet gerepareerd: ik ken de prijzen van Vibe Energy niet.** Een investeringsbandbreedte
verzinnen is precies wat dit rapport nergens doet. Dit is een directiebesluit: lever de
prijsstaffel per kWp, dan staat het bedrag er binnen een uur in — met dezelfde herkomstregels als
de rest.

### 4.4 · Overige openstaande punten

| punt | status |
|---|---|
| `fesFilter()` escapet zijn waarde niet in XML | met BAG-id's onschadelijk; `aanvraag.pand_id` komt van de aanroeper |
| `collectieversie` van de 3DBAG is de CityJSON-specversie, niet de collectie | de momentopname legt dus niet vast uit welke 3DBAG-release een rapport kwam |
| geen monumentenbron | een monument krijgt dezelfde opbrengstindicatie als elk ander pand |
| een ligplaats wordt als verblijfsobject getoond | dak en gebouwkenmerken blijven dan leeg, met een interne reden |
| geen totaalbudget op de doorlooptijd | 5 bronnen × 2 pogingen × 15 s is in theorie 150 s |
| de PVGIS-host heeft `robots.txt: Disallow: /` | gaat over crawlen, niet over de API — maar het is een signaal en het staat genoteerd |

---

## 5 · Wat er NIET is gebouwd, en waarom

### 5.1 · E-mail, CRM en commerciële opvolging — A1.8

**Niet geïmplementeerd.** Er zit geen mail-, lead- of CRM-stap in `scripts/rapport/`.

**De reden is dezelfde als bij de fase-0-acceptatie, en die is niet veranderd:** het leadeindpunt
staat op `dashboard.vibeenergy.nl` en daar is geen toegang toe. De gemarkeerde end-to-end-test uit
§3 van de opdracht is daarom **niet veilig uitvoerbaar**:

| | |
|---|---|
| wij kunnen het record **niet lezen** om te controleren wat erin staat | geen dashboardtoegang |
| wij kunnen het **niet verwijderen of archiveren** | geen toegang, geen procedure |
| `X-Vibe-Qa` is **NIET GETOETST** | de header is CORS-toegestaan maar komt in deze repo nergens voor |
| de laatste stap van de route **stuurt een melding** | een testlead bereikt dus een mens |

De opdracht zegt zelf: *"Wanneer deze test niet veilig uitgevoerd kan worden, stop dan de
productie-uitrol en rapporteer de exacte blokkade."* Dat is hierbij gedaan.

**Wat er wél klaarstaat:** `scripts/seo/test/leadketen.test.mjs` draait de echte formuliercode
tegen een stubserver die de gedocumenteerde routevolgorde nabootst, 9 van 9 groen, en is met één
omgevingsvariabele op de live route te richten zodra er toegang is.

### 5.2 · De drie API-endpoints

`POST /api/public/site/adres`, `POST /api/public/site/rapport` en `GET /api/public/site/rapport/:id`
bestaan alleen in het specificatiedocument. De engine is als bibliotheek gebouwd en is klaar om
erachter te hangen; de routes zelf niet.

**Reden:** ze horen op de publieke API, en die wordt bij een push naar `main` uitgerold. Die push
vraagt afzonderlijke directiegoedkeuring, en zonder de CRM-schakel uit 5.1 zou de keten halverwege
stoppen.

### 5.3 · `uitgifte.mjs` is niet aangesloten

De ondertekende, verlopende verwijzing is gebouwd en getoetst (19 tests), maar wordt door niets
anders dan zijn eigen test aangeroepen. De PDF staat nog op een voorspelbaar pad in de uitvoermap.
**Aansluiten vraagt de route uit 5.2.**

---

## 6 · Privacy

| | |
|---|---|
| persoonsgegevens in de rapportage | **geen.** Geen energielabel per woonadres; de labelmodule zegt expliciet dat wij het niet mogen tonen |
| Locatieserver-velden in het klantdocument | **nul**, afgedwongen door de licentiepoort en twee tests |
| Locatieserver-velden in het JSON-rapportobject | **nul** sinds deze ronde — dat object gaat straks naar het CRM |
| de momentopnamen | **bevatten wél** een dossier per adres: coördinaat, vbo-id, oppervlakte, bouwjaar, gebruiksdoel. Dat is nodig voor A1.4 en het is een INTERN artefact |
| **openstaand** | er is **geen bewaartermijn** voor die momentopnamen en geen AVG-grondslag vastgelegd. Bij een woonadres is dat een echte vraag. **Dit moet geregeld zijn vóór productie** |

De vier voorbeeldrapportages gaan over bestaande, bewoonde adressen van derden, met een
synthetische aanvrager. Dat staat als testmarkering in elk document.

---

## 7 · Wat de directie moet beslissen voordat dit naar een klant kan

| # | besluit | zonder dit |
|---|---|---|
| 1 | **Toegang tot het dashboard**, of iemand die de CRM-test uitvoert | de keten stopt bij de PDF; A1.8 blijft onhaalbaar |
| 2 | **De prijsstaffel per kWp** | er staat geen bedrag in, en zonder bedrag is er geen gesprek |
| 3 | **Wie leest de gebiedsrapportage** | die blijft een restcategorie of moet weg |
| 4 | **Bewaartermijn en grondslag** voor de momentopnamen | een AVG-gat op woonadressen |
| 5 | **Blokkeert matchkwaliteit B?** | het rapport kiest stil één van tien kandidaten |
| 6 | De vier aanvraagmails uit `aanvraagmails.md` | label en congestiestatus blijven leeg |

Besluit 1 en 2 blokkeren de uitrol. De overige vier blokkeren de kwaliteit, niet de werking.

---

## 8 · Meetstand

```
BASE SHA      eb59050  (fase 0 + leadketentest)
FINAL SHA     4862d53
TYPECHECK     NIET GEDRAAID — bestaat alleen in intelligence/; mijn diff raakt daar 0 bestanden
LINT          NIET AANWEZIG — geen linter in deze repository
TESTS         node --test  : rapport 169/169 · seo 37/37 · api 1/1  = 207/207
              npm test api : 24 PASS, 0 FAIL  (eigen runner; `node --test` telt
                             dat bestand als één test, vandaar de 1 hierboven)
SEO-POORTEN   18/18 PASS (regressie fase 0 intact)
RAPPORTPOORTEN taalpoorten PASS · licentiepoort PASS (4-6 bronnen) · PDF-keuring PASS
VOORBEELDEN   4/4 GEREED, alle poorten PASS
A1.4          4/4 byte-identiek herbouwd met het netwerk dicht
NIET GEDRAAID de gemarkeerde CRM-test — niet veilig uitvoerbaar, zie §5.1
PUSHED        NO
DEPLOYED      NO
EINDOORDEEL   de engine PASS · de KETEN onvolledig, zie §5
```
