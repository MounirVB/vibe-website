# Commerciële eindacceptatie — §67

**Status van dit document:** GERECONSTRUEERD uit metingen van 3 december 2026.
Elke uitspraak hieronder is op die dag gemeten op de draaiende lokale opstelling
met `node scripts/demonstratie.mjs` en `node scripts/start.mjs --controleer`.
Wat niet is gemeten, staat er als NIET GEMETEN met de reden.

**Wat dit document niet is:** geen marktonderzoek, geen conversievoorspelling en
geen omzetprognose. §67 vraagt of de commerciële keten *aantoonbaar bruikbaar*
is. Dat is een vraag over de keten, niet over de markt.

---

## De meetopstelling

| wat | waarde |
|---|---|
| gemeten op | 3 december 2026 |
| opstelling | `scripts/dev-server.mjs` — website, API, uitgifteroute, beheerscherm op één poort |
| mail en CRM | testmodus; nul berichten verzonden, nul CRM-records aangemaakt |
| rapportages gemaakt | 4, elk op een echt adres uit de BAG |
| onderdelen van §73 die draaien | 19 van 19 (`scripts/start.mjs --controleer`) |
| suite | 3.320 toetsen in 567 suites, 0 fouten — **momentopname, inmiddels achterhaald**; de suite is sinds 6 december 2026 ruim verdubbeld. Bron: `node scripts/toets.mjs` |

De vier klanttypen van de demonstratie en hoe ver zij komen:

| klanttype | landingspagina | tot | uitkomst |
|---|---|---|---|
| Ondernemer, één kantoorpand | `/netcongestie` | stap 8 | offerte-overdracht, 2 regels, controletotaal € 113.336 |
| Vastgoedbeheerder, portefeuille | `/energie-als-vastgoedopbrengst` | stap 7 | GEWEIGERD op niveau 1 → de vraaglijst is de vervolgstap |
| Parkmanager, bedrijventerrein | `/sectoren/bedrijventerreinen` | stap 4 | gebiedsrapportage + lead; geen businesscase, met reden |
| VvE-bestuurder, complex | `/industrie-vve` | stap 8 | offerte-overdracht, 2 regels, controletotaal € 45.260 |

> De bedragen rusten op **projectprijzen van de demonstratie** en niet op een
> prijsstaffel van Vibe Energy. Die staffel is niet vastgesteld; de rekenkern
> weigert daarom uit zichzelf elk bedrag. Zie het slot van dit document.

---

## De acht perspectieven van §67

### 1 · De ondernemer

**Wat hij ziet.** Een rapportage van twaalf modules over zijn eigen pand:
locatieprofiel, gebouwkenmerken, dak met opbrengstindicatie, kansen, subsidies,
wat de netbeheerder hier aanbiedt, wat de wet van hem vraagt, wat er in het
gebied speelt, netbeheerder en transportcapaciteit, praktijkcases in de buurt,
en vervolgstappen. Gemeten op Utrechtseweg 310-B01: elf modules GEREED, één
LEEG (geen gepubliceerd energie-initiatief in dat gebied), PDF van 155.189 bytes
in 3.472 ms.

**Wat hij eraan heeft.** Vier getallen die hij nergens anders in één document
bij elkaar krijgt: 800,3 m² dakoppervlak uit het 3D-model van de BAG, 938 kWh
per kWp per jaar uit het stralingsmodel PVGIS-SARAH3, de stand van de
netbeheerder op afname én teruglevering, en de subsidieregelingen die op zijn
situatie van toepassing zijn met het artikel erbij.

**Waar het eerlijk stopt.** Er staat geen bedrag in, en de rapportage zegt
waarom: zonder zijn verbruiksgegevens bestaat er geen terugverdientijd. Dat is
de brug naar niveau 2 en niet een gemis.

### 2 · De vastgoedeigenaar

Hetzelfde pad als de ondernemer, met één verschil dat in de meting zichtbaar is:
de rol `eigenaar` levert achttien leadvelden met herkomst per veld en tien
signalen, waar de rol `gemeente` op tien velden en zes signalen uitkomt. De
eigenaar krijgt dus een vollediger profiel, omdat er meer over een pand bekend
is dan over een gemeente.

### 3 · De vastgoedbeheerder

**Wat hij extra krijgt.** Een objectlijst in CSV gaat door
`POST /api/intern/beheer/portefeuille`: gemeten op vier rijen met één dubbele →
drie unieke panden na ontdubbeling op adres. De lijst wordt **verwerkt en niet
opgeslagen**; dat staat ook in het antwoord (`bewaard: false`), omdat opslag van
een klantlijst een bewaartermijn en een verwerkersgrondslag meebrengt.

**Waar hij vastloopt, en waarom dat goed is.** Een beheerder heeft vaak geen
kwartierdata van een pand dat hij niet zelf gebruikt. Gemeten: zonder
kwartierdata blijft het dossier op niveau 1 — `NIVEAUVEREISTEN[2]` eist dat
gegeven — en de businesscase wordt geweigerd met de vraaglijst erbij:
`kwartierdata, elektrificatieplannen, wagenpark, processen, teruglevering_kwh,
bestaande_batterij_kwh`. Dat is een gesprek met de huurder of de netbeheerder,
en dus een vervolgstap.

### 4 · De VvE-bestuurder

Gemeten op Kerkstraat 1 in Cuijk: twaalf modules, alle twaalf GEREED, PDF van
171.696 bytes. Met één kleine collectieve aansluiting (3x35A, 24 kW, 42.000 kWh)
komt de keten rond op een investering van € 45.260, een besparing van € 5.661
per jaar, een terugverdientijd van 8,0 jaar en een positieve netto contante
waarde van € 9.721.

Dat de kleine casus een **betere** terugverdientijd geeft dan de grote (8,0
tegen 14,2 jaar) is geen fout: bij de grote casus weegt de batterij van 124 kWh
zwaar, en de vermogensbesparing die zij oplevert kan niet worden gewaardeerd —
zie het laatste punt van dit document.

### 5 · De woningcorporatie

**NIET GEMETEN in de demonstratie.** Het type `corporatiebezit` bestaat in het
contract en valt onder entiteit `portefeuille`; het pad is dus hetzelfde als dat
van de vastgoedbeheerder. Wat er niet is: een corporatiespecifieke module
(bijvoorbeeld energielabelverdeling over het bezit) en een afnemer voor
`PORTEFEUILLESTATUS` buiten de rapportagemodule. Dat is geen aanname maar het
antwoord op de vraag "wat is hier gemeten": niets, en dit is waarom.

### 6 · De bedrijventerreinmanager

**Wat hij krijgt.** Een gebiedsrapportage van elf modules; gemeten op Arnhem:
tien GEREED, één LEEG, PDF van 132.843 bytes in 1.292 ms. Plus — sinds deze
ronde — een bedrijventerreinenregister van 3.646 terreinen in 338 gemeenten,
met per terrein naam, gemeente, woonplaats, netbeheerder en vijf collectieve
kansregels op gemeten IBIS-feiten (parkmanagement 840, verouderd 712,
herstructurering 323, uitgeefbaar 548, vol 2.532).

**Waar het stopt, en waarom.** Bij entiteit `gebied` draaien de gebouw- en
dakmodule niet (`nietBijEntiteit: ['gebied','portefeuille']`). Zonder
dakoppervlak is er geen bovengrens voor zonnestroom en dus geen businesscase.
Een gebiedsrapportage is de **ingang naar de panden** in dat gebied, niet zelf
een businesscase. De congestiestand van Arnhem kwam uit op `MEERDUIDIG`: de
gemeente valt onder meer dan één stand, en dat wordt niet platgeslagen.

### 7 · De Vibe-salesmedewerker

**Wat hij op zijn scherm heeft.** Het beheerscherm op `/beheer/` achter de
beheersleutel, met: de wachtrij, de doorlooptijden (p50/p90), de bronnen die
aandacht vragen met hun gevolg (RAPPORT_VALT_OM / MODULE_LEEG / DEGRADEERT), een
congestietelling over alle aangevraagde rapportages, en per dossier de
gesprekstoestand met de reden waarom een volgende stap wél of niet mag.

**Wat hij kan doen.** Gegevens aanleveren, een toestand verzetten, een
technische en een financiële review vastleggen (elk met naam — zonder naam
weigert de route), een businesscase vastleggen, en een offerte-overdracht
bouwen. De overdracht komt met offerteregels en een controletotaal dat exact
gelijk is aan de investeringsindicatie van de rekenkern.

**Wat hij niet kan, en dat is met opzet.** Verzenden. De overdracht draagt
`verstuurd: false` en `in_crm: false` met de reden erbij: het aanmaken van een
echte deal is een handeling met gevolgen buiten dit platform.

### 8 · Het Vibe-management

**Wat er meetbaar is.** 19 van de 19 onderdelen van §73 draaien in de lokale
opstelling. De keten levert per rapportage een dataversie, een generatiedatum en
een doorlooptijd; het beheerscherm telt per status en per bron. De opvolglaag
kent negen acties met per actie de toestand die hem aanzet en de voorwaarde
waaronder hij niet afgaat.

**Wat er niet meetbaar is.** Conversie. Er is geen enkele echte aanvraag
geweest; alle vier de rapportages van deze demonstratie zijn door de
demonstratie zelf aangevraagd. Een conversiecijfer zou dus verzonnen zijn.

---

## De acht vragen van §67, aantoonbaar beantwoord

### Waarom zou iemand de rapportage aanvragen?

Omdat zij vier dingen bij elkaar zet die een ondernemer anders bij vier partijen
moet ophalen: wat zijn dak kan (3DBAG + PVGIS), wat het net hier toestaat
(netbeheerder, per richting), welke regelingen op hem van toepassing zijn (met
artikel en toestandsdatum), en wat de wet van hem vraagt. Gemeten: twaalf
modules, waarvan elf met een uitkomst en één met de reden waarom zij leeg is.

**En waarom hij haar niet zou aanvragen, want dat hoort erbij:** er staat geen
bedrag in. Wie een prijs verwacht, krijgt hem niet — en de rapportage zegt dat op
de plek waar het bedrag zou staan.

### Welke waarde krijgt de aanvrager?

Een document waarin **elk getal zijn bron, zijn meetdatum en zijn
herkomstklasse draagt** — vastgesteld feit, afgeleid, indicatief, of ontbrekend
met de reden. Gemeten op de dakmodule: `Dakoppervlak totaal 800,3 m²`,
herkomst `VASTGESTELD_FEIT`, bron `3DBAG`, met de URL van het pandobject en de
ophaaldatum erbij. Plus een expliciete lijst van wat er **niet** is gemeten.

### Welke commerciële kans ontstaat?

Per rapportage een lead met achttien velden met herkomst per veld en tot elf
signalen. De signalen zijn de kansen: de kansenmodule bepaalt per oplossing of
zij hier kans maakt, en met welke grond. Gemeten op Utrechtseweg 310: tien
signalen bij een kantoorpand, zes bij een gemeente.

### Hoe wordt de lead gekwalificeerd?

Op twee manieren, en zij vullen elkaar aan:

1. **Bij de aanvraag**, met vier optionele kwalificatievragen
   (`GET /api/public/site/kwalificatie`). Een antwoord daar vinkt een gegeven
   van niveau 2 af: wie 'geen zonnepanelen' aankruist, hoeft
   `bestaande_zonnepanelen` niet meer aan te leveren.
2. **In het dossier**, met het afgeleide NIVEAU. Dat wordt gerekend en niet
   bewaard: `beoordeelNiveau()` leest wat er is aangeleverd en wat de
   rapportage al heeft gemeten, en bepaalt daarmee welk niveau haalbaar is.
   Gemeten: met vijf kerngegevens plus een kwalificatie gaat een dossier van
   niveau 1 naar niveau 3; zonder kwartierdata blijft het op 1.

### Hoe wordt de individuele analyse gestart?

Met een overgang in de gesprekstoestand:
`RAPPORTAGE_VERSTREKT → UITGENODIGD_VOOR_GEGEVENS → GEGEVENS_ONTVANGEN →
ANALYSE_GEREED`. Elke overgang gaat door `verzet()`, die de voorwaarde uit de
overgangstabel toetst en de reden teruggeeft bij een weigering. Gemeten: een
poging om direct naar `AFGEROND` te gaan geeft HTTP 409 met
*"van 'RAPPORTAGE_VERSTREKT' kan het gesprek naar UITGENODIGD_VOOR_GEGEVENS of
AFGEWEZEN"*.

Een aangeleverd gegeven wordt **nooit overschreven**: een correctie van 480.000
naar 520.000 kWh levert twee versies op, met datum en naam, zodat navraagbaar
blijft welke versie onder welk bedrag lag.

### Hoe ontstaat een businesscase?

Uit de gegevens van niveau 2 plus wat de rapportage van niveau 1 al heeft
gemeten. De dimensionering is zelfstandig te volgen: 800,3 m² dak × 60 %
bruikbaar × 0,21 kWp/m² = 100,8 kWp, en elke stap draagt zijn grond.

De businesscase **weigert onder niveau 3**, met de vraaglijst erbij. En zij
draagt haar voorbehouden mee: dat het dakoppervlak uit de dakmodule komt en niet
uit een constructieve keuring, staat in de uitkomst en niet alleen in de laag
waar het is vastgesteld.

### Hoe ontstaat een offerte?

`POST /api/intern/beheer/niveaus/<id>/offerte`. Vier voorwaarden, en alle vier
zijn gemeten:

1. het dossier staat op een toestand waarvan de overgang naar
   `OFFERTE_IN_VOORBEREIDING` mag;
2. er is een **technische én een financiële review**, elk met een naam — en de
   namen op de offerte komen uit het dossier, niet uit het verzoek;
3. er is een dealaanduiding (zonder: HTTP 422);
4. elke regel draagt een prijs per eenheid boven nul. Een offerteregel van nul
   euro gaat als korting de deur uit.

Gemeten: twee regels, controletotaal € 113.336, exact gelijk aan de
investeringsindicatie van de rekenkern. En `verstuurd: false`, `in_crm: false`.

### Hoe kan Vibe de omzet herleiden naar de acquisitiebron?

**Gedeeltelijk, en hier is wat er wel en niet is.**

Wat er WEL is: de aanvraag bewaart `herkomst_url` en `campagne`
(`schoonAanvraag()` houdt die met opzet over, omdat het geen contactgegevens
zijn). De lead draagt die velden naar het CRM. Het dossier houdt het
`rapport_id` vast van de aanvraag tot de offerte-overdracht, en de overdracht
draagt de dealaanduiding. De keten van landingspagina → rapportage → dossier →
offerteregels is dus sluitend binnen dit platform.

Wat er NIET is: een terugkoppeling van een gewonnen deal naar het rapport_id.
Dat vraagt een schrijfrecht in het CRM van Vibe, en dat is een directiebesluit;
`crm.zetStatus()` bestaat en heeft in de hele boom één aanroeper, en die staat
in een toets. De omzet is dus herleidbaar **tot aan de offerte**, en daarna niet
automatisch.

---

## De vier voorwaarden die de keten commercieel beperken

Deze vier zijn geen openstaande ontwikkeltaken maar besluiten of ontbrekende
bevoegdheden.

> **Dit waren er drie, en dat was onvolledig.** Het bewijsveld van ACC-07 in de
> eisenmatrix noemde als derde voorwaarde het ontbrekende schrijfrecht op een
> echt CRM; dit document noemde als derde dat er geen echte aanvraag is geweest.
> Beide zijn waar en beide beperken de uitkomst, maar zij zijn niet hetzelfde —
> en zo stond in het register een voorwaarde die de lezer van dit document
> nergens tegenkwam. Gevonden bij het opnieuw meten van de 21 requirements
> (§7), door een toets die de drie genoemde voorwaarden tegen dit document
> legt. Nu staan ze er alle vier.

### 1 · Er is geen vastgestelde prijsstaffel

De rekenkern weigert elk bedrag met de tekst: *"De prijsstaffel van Vibe Energy
is nog niet vastgesteld, en een investeringsbedrag verzinnen is het enige wat
deze rapportage nergens doet."* Gemeten: zes van de posten in het register staan
op INTERN, en de posten die een businesscase nodig heeft staan op ONTBREEKT.

Zonder staffel kan de keten **wel** een businesscase en een offerte maken, via
`projectregister()`: een overlay met projectprijzen, met de naam van wie ze heeft
vastgesteld, uitsluitend in een offertecontext. Dat is werkbaar per project en
het is geen prijslijst.

**Besluit dat nodig is:** stelt de directie een staffel vast, of blijft prijzen
een handeling per project?

### 2 · De vermogensbesparing kan niet worden gewaardeerd

De dimensionering levert haar wel: bij Utrechtseweg 310 tipt de batterij 62 kW
van de piek af, en dat brengt de piek van 310 kW terug onder het gecontracteerde
vermogen van 250 kW. Maar het register kent **geen prijs per kW gecontracteerd
transportvermogen** — gemeten over alle 32 posten waardeert geen enkele post
een vermogensbesparing. Daardoor telt die besparing niet mee in de
terugverdientijd, en **leest een batterij in dit model ongunstiger dan zij is**.

Dat verklaart ook waarom de kleine VvE-casus een betere terugverdientijd geeft
dan de grote ondernemerscasus.

**Wat ervoor nodig is:** een post `netbeheerkosten_per_kw_per_jaar`, of de
werkelijke tariefstructuur van de netbeheerder van de locatie.

### 3 · Er is geen schrijfrecht op een echt CRM

`CRM_MODUS=live` mag niet worden gezet: §5 van de opdracht verbiedt live
CRM-records en §50 herhaalt *"maak geen live records aan"*. Alle metingen in dit
document zijn daarom gedaan met de testadapter.

Wat dat WEL en NIET betekent, en dat onderscheid is hier het belangrijkste:

- **Wat is bewezen:** de adapter vertaalt een rapportage naar een lead met alle
  zes commerciële assen (elk met waarde en uitleg, geen samengestelde score),
  weigert een HTTP 200 zonder `leadId`, weigert een antwoord met `ok:false`,
  en weigert een lead vooruit te zetten waarvan het CRM geen bevestigde
  registratie kent. Dat laatste is op 3 december 2026 gerepareerd en met een
  regressietoets vastgelegd.
- **Wat niet is bewezen:** of het ECHTE eindpunt die lead accepteert zoals de
  adapter hem aanbiedt. Het eindpunt staat op een host waartoe deze omgeving
  geen toegang heeft, en het draagt geen lees-, verwijder- of archiefroute —
  gemeten, niet aangenomen.

Daarmee is de modus geen tijdelijke noodgreep maar de voorgeschreven werkwijze
voor deze fase. De keten is tot aan de buitengrens aantoonbaar; de buitengrens
zelf vraagt een bevoegdheid.

**Wat ervoor nodig is:** een CRM-API-sleutel met schrijfrecht op deals en
regels, plus een afgesproken venster waarin proefrecords mogen worden
aangemaakt en daarna opgeruimd.

### 4 · Er is geen echte aanvraag geweest

Alle metingen in dit document komen van aanvragen die de demonstratie zelf heeft
gedaan, op een machine, met mail en CRM in testmodus. Over conversie, over wat
een echte aanvrager met de rapportage doet, en over de doorlooptijd onder echte
belasting staat hier **niets**, omdat er niets is gemeten.

### 5 · INIT-01 is alleen in zijn LEGE toestand beoordeeld

Perspectief 1 hierboven meldt "elf modules GEREED, één LEEG (geen gepubliceerd
energie-initiatief in dat gebied)". Die ene lege module is **INIT-01**, de
module Lokale energie-initiatieven, en daarmee is dit document op precies dat
onderdeel een beoordeling van een leeg vak. Er bestaat in dit dossier geen
beoordeeld klantdocument waarin INIT-01 inhoud draagt.

**Dat de module WEL gevuld uitkomt, is nu gemeten** en is dus geen aanname. Zes
van de 342 gemeenten dragen een gepubliceerd initiatief in
`data/initiatieven/initiatieven.json`; `initiatievenVoor({ gemeentecode })` uit
`scripts/rapport/initiatieven.mjs` geeft daar `status: GEMETEN` met treffers, en
voor een gemeente zonder initiatief `status: ONBEKEND`. Gemeten op
**5 december 2026**:

| gemeentecode | gemeente | status | publicaties |
| --- | --- | --- | --- |
| 1700 | Twenterand | GEMETEN | 2 |
| 0047 | Veendam | GEMETEN | 2 |
| 0420 | Medemblik | GEMETEN | 2 |
| 0014 | Groningen | GEMETEN | 1 |
| 0737 | Tytsjerksteradiel | GEMETEN | 1 |
| 0513 | Gouda | GEMETEN | 1 |
| 0202 | Arnhem | ONBEKEND | — |

De demonstratie van perspectief 1 liep op Utrechtseweg 310-B01. Dat adres ligt
in **Arnhem** (gemeentecode 0202) en niet in Utrecht — de straatnaam leest
anders dan de gemeente, en dat is precies het soort aanname dat hier niet mag
blijven staan. Arnhem is de onderste rij: geen gepubliceerd initiatief. De lege
module was dus **de juiste uitkomst voor dat adres** en geen storing; wat
ontbreekt is een meting op een van de zes bovenste rijen.

**Wat er nog nodig is, en waarom het hier stopt.** Twee dingen, en alleen het
tweede is werk:

1. *Een klantdocument op een gedekte gemeente.* Dat is een rapportagerun op een
   adres in Twenterand, Veendam, Medemblik, Groningen, Tytsjerksteradiel of
   Gouda. Dat raakt `scripts/rapport/**` en valt buiten het pakket dat deze
   meting heeft gedaan; de gegevenskant — het register en de dekking — is
   hierboven aantoonbaar gereed.
2. *Een menselijke commerciële beoordeling van dat document.* Dit is geen
   technische stap. Of de module in gevulde toestand commercieel overtuigt,
   is een oordeel, en dit dossier mag dat niet namens de directie geven. Een
   groene toets is hier geen vervanging van een lezer.

Tot die beoordeling er is, staat INIT-01 in dit document als **beoordeeld in de
lege toestand, niet beoordeeld in de gevulde toestand** — en niet als
geaccepteerd.

---

## Eindoordeel

**De commerciële keten is aantoonbaar bruikbaar**, in deze betekenis: twee van
de vier klanttypen lopen de volledige acht stappen van §76 tot en met een
offerte-overdracht met regels en een controletotaal; de twee andere stoppen op
een plek waar de keten **zegt waarom** en wat de vervolgstap is.

**Een lokaal PASS is geen productie-PASS** (§78). Wat er voor productie nog
ontbreekt, staat in `docs/strategisch-dossier/directie-actielijst.md` en in
`docs/RELEASE-VOORWAARDEN.md`.
