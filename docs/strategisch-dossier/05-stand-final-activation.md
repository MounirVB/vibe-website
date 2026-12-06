# Stand van de Final Activation Order — ÉÉN ROOD CRITERIUM

> **STATUS VAN DIT DOCUMENT:** samengesteld uit metingen van 5, 6 en 7 december
> 2026, in de werkboom `vibe-wt-fase0` op tak
> `impl/fase1-rapportengine-20261129`. Elk getal is gemeten in de sessie waarbij
> het staat; wat niet is gemeten staat als NIET GEMETEN. De hoofdstukken staan in
> OMGEKEERDE tijdsorde: **0a** is de stand van 7 december, **0** die van
> 6 december, en de hoofdstukken daarna leggen vast hoe de uitvoering op
> 5 december werd afgebroken. Een eerdere stand is hier nooit bijgewerkt — zij is
> bewaard, want een document waarin alleen de laatste meting staat, laat niet
> zien hoe het oordeel is bewogen.

§37 van de opdracht noemt vier stopvoorwaarden en schrijft bij de vierde voor:
*"Bij een uitvoeringslimiet: sla de voortgang veilig op en markeer de opdracht
als onvoltooid."*

**Dat was de reden dat dit document ontstond, en die stand is voorbij.** De
uitvoering is op 6 en 7 december hervat en afgerond tot waar zij zonder externe
bevoegdheid kon komen: de ZIP van §35 is gebouwd en **twaalf van de dertien
releasecriteria zijn GEHAALD**. Wat overblijft is één rood criterium op RPT-02 —
drie rapportages staan één blad boven hun band om een pakkingsgrens in onze
eigen bladvuller, en dat is geen inhoudelijke noodzaak en geen externe blokkade.
Daarom staat de opdracht hier niet als afgerond en ook niet meer als
onvoltooid-door-een-limiet, maar als **één rood criterium met de meting erbij**.

---

## 0a. De afronding van 7 december 2026 — de ZIP is gebouwd

> **Alles in dit hoofdstuk is op 7 december 2026 gemeten op commit `f80ca51a`,
> en de ZIP is gebouwd in een VERSE werkboom op diezelfde commit — zodat elk
> resultaat per constructie uit de commit komt en niet uit een langlevende
> werkboom (§35).**

| | stand op `f80ca51a` |
|---|---|
| zelf uitvoerbare openstaande gaten | **0** van 303 |
| aantoonbaar opgelost | **257** |
| extern geblokkeerde gaten | 24 |
| tegenstrijdige classificaties | 0 |
| releasecriteria | **12 van de 13 GEHAALD** |
| het ene rode criterium | 1 — "1 van de 7 zijn zelf uitvoerbaar: RPT-02" |
| testsuite | 8.082 toetsen, 8.080 geslaagd, 0 gefaald, 2 overgeslagen |
| typecheck | `tsc --noEmit` exitcode 0 |
| SEO-bouwketen | PASS, en **idempotent** — twee rondes, boom beide keren schoon |
| adversarial QA | **21 van 21** scenario's vingen hun defect (was 3 van 21) |
| commerciële reizen | 11 van 12 volledig tot en met offertevoorbereiding |
| rapportagekwaliteit | 42 documenten, 694 bladen, **12 van 17 binnen de band**, PASS |
| veilige releasehistorie | 11 van 11 controles GOED |
| preflight / droogloop | elk 15 GOED, 0 FOUT |
| rollbackproef | 9 van 9 hersteld, negatieve proef GOED |

**De ZIP:** `Vibe-Acquisition-Engine-Final-Activation.zip`, 31.048.592 bytes,
SHA-256 `bdb52325…`, 833 bestanden plus manifest. Werkboom vóór én ná het
bouwen schoon; 37 van de 37 onderdelen GEVULD; §35 op 16 van 16 en §20 van de
vorige ronde op 20 van 20; het manifest in **beide** richtingen nagerekend
(833 manifest→ZIP, 834 ZIP→manifest) en daarna onafhankelijk uitgepakt en
opnieuw nagerekend met 0 afwijkingen.

### Wat deze ronde aan het licht bracht, en het was niet klein

- **Zeventien van de achttien gefaalde adversarial-QA-scenario's waren ONWARE
  bevindingen.** Eén regel — `resolve(process.argv[1]) === fileURLToPath(
  import.meta.url)` — kon op macOS binnen een `mkdtempSync(tmpdir())`-map nooit
  waar zijn, want `/var` is een symlink en `resolve()` volgt die niet. Daardoor
  draaide in elke scenariokopie **geen enkele poort**, kwam er geen tabel, en
  gaf het script exit 0. Ik had die 3 van 21 een dag eerder zelf als
  "pre-existent, geen releasecriterium, buiten scope" gerapporteerd; de
  afrondingsopdracht noemde dat uitdrukkelijk irrelevant, en dat was de juiste
  lezing.
- **De "1 van de 17 binnen de band" die ik meldde, was een artefact van mijn
  eigen werkboom.** Dezelfde commit geeft daar 748 bladen; een verse checkout
  geeft 694 en 12 van de 17. De oorzaak is `.sync/` — 118 MB gesynchroniseerde
  capaciteitsvoorraad die in `.gitignore` staat en **niet in de commit mag**,
  om een licentiereden die in `capaciteit/voorraad.mjs` staat: de bron geeft
  geen verklaring over opslag, dus is alleen interne verwerking toegestaan.
- **Met die capaciteitslaag gevuld verlaten elf documenten hun band** — in
  productie vult de scheduler haar wél. Per sectie toegeschreven: in de kern
  groeien `kansen`, `infrastructuur` en `samenvatting` samen ruim vier duizend
  tekens, precies één blad. Alle drie staan ÓP §8's lijst van tien kernposten,
  dus is dat een redactionele vraag en geen opnamefout. **Niet gedaan**, met de
  meting als risico vastgelegd.
- **Vier meetinstrumenten van mijzelf bleken het defect te zijn**: een sonde die
  niet onwaar kon worden (`BESTAAT` zonder patroon, de vierde van die vorm), een
  uitweg die op de aanwezigheid van een tekenreeks van 80 tekens werd gekeurd,
  een §12-poort die alleen de hoofdletterschrijfwijze van een status zag, en een
  §35-postenlijst die de opdracht van de vórige ronde las.

### Wat open blijft

**RPT-02 is het enige rode criterium.** Zijn acceptatiecriterium — "geen
essentiële informatie verwijderd om een limiet te halen" — is gehaald: er is
geen regel geschrapt en geen tabel afgekapt. Van de vijf documenten buiten hun
band zijn er **twee** waar §8's eigen kernlijst de band overschrijdt (nagerekend:
1.630 mm nodig tegen 1.482 mm beschikbaar bij een band van zes bladen) — dat is
de aantoonbare inhoudelijke noodzaak die de opdracht als uitzondering toestaat.
De **drie** andere staan op VERSNIPPERING: hun inhoud PAST, de bladvuller krijgt
haar niet gepakt, en het instrument dat dat zou oplossen is gebouwd, op nul
winst gemeten en bewust weggelaten. Dat is geen inhoudelijke noodzaak en geen
externe blokkade, en daarom blijft dit requirement GEDEELTELIJK in plaats van
dat ik het op de acceptatie alleen omzet.

---

## 0. De hervatting van 6 december 2026

> **Alles in dit hoofdstuk is op 6 december 2026 gemeten op de integratietak,
> na het samenvoegen van de drie laatste pakketten. De hoofdstukken hierna
> dragen de stand van 5 december en zijn NIET bijgewerkt — zij zijn bewaard
> omdat zij vastleggen hoe de uitvoering werd afgebroken.**

De dertien prioriteiten van de hervattingsopdracht zijn langsgelopen. Wat er
veranderde, in gemeten getallen:

| | 5 december | 6 december |
|---|---|---|
| zelf uitvoerbare openstaande gaten | 39 | **0** |
| verantwoorde gaten | 303 | 303 |
| aantoonbaar opgelost | 219 | **256** |
| `BELEGD_BIJ_ANDER_PAKKET` | 0 | 0 |
| tegenstrijdige classificaties | 0 | 0 |
| gedeeltelijke requirements | 8 | **7** |
| waarvan zelf uitvoerbaar | 2 | **1** (RPT-02) |
| rode releasecriteria | 1 en 3 | **alleen 1** |

**Criterium 3 — "Nul zelfstandig uitvoerbare openstaande gaten" — is GEHAALD**,
en langs dezelfde poort die hem op 5 december rood meldde. Geen poort is
gewijzigd om dat te bereiken.

**OPL-04 staat weer op `LOKAAL_OPERATIONEEL`**, en zijn drie
acceptatie-onderdelen zijn elk nagemeten: nul zelf uitvoerbare taken, acht
gecombineerde acties met elk de elf velden van §77, en één centrale
activeringsprocedure met 15 GOED / 0 FOUT in preflight én droogloop.

### De vier laatste gaten lagen op eigendomsgrenzen

Geen van de vier was extern of zwaar; alle vier lagen buiten het eigendom van
het pakket dat ze vond.

- **G-13b4726d** — de sonde was `BESTAAT` op een bestand dat altijd bestaat,
  zonder patroon. Zij kon dus niet onwaar worden. De objectlijst wordt bewaard,
  met een versie per levering en onder de bestaande bewaartermijn.
- **G-e5e7a550** — `corporatiebezit` is contractgebonden vastgelegd in plaats
  van aan een toevalligheid te hangen.
- **G-0f9bad77** — twee poorten van `bedrijventerreinrapportage` zijn
  gerepareerd. **De vlag blijft UIT**, en dat is de bedoeling: een vlag
  aanzetten is een publicatiebesluit. Wat verandert is de grond — die was "onze
  eigen aanvraagketen kan het terrein niet aanduiden" en is nu één externe
  levering (IBIS, INT-04).
- **G-daef74dd** — de hero-CTA is op 369 pagina's aangesloten. De oorzaak was
  één regel: de aansluitpas pakte `alle[alle.length - 1]`.

### Wat nog open staat, en waarom

**RPT-02 is het enige zelf uitvoerbare gedeeltelijke requirement.** Zijn
*acceptatiecriterium* — "geen essentiële informatie verwijderd om een limiet te
halen" — is gehaald: er is geen regel geschrapt en geen tabel afgekapt. Zijn
*beschrijving* — lengtes binnen de band — is dat niet: **1 van de 17** op deze
boom. Het omzetten op het criterium alleen zou de administratieve acceptatie
zijn die §32 verbiedt.

De bladvullerronde vond een echte rekenfout (`voegDelenSamen()` telde de vaste
prijs van een gesplitst blok k keer) en verving een aangenomen reserve van 18 mm
door een gemeten 10 mm. In de werkboom van dat pakket: 738 → 694 bladen, 9 → 12
van de 17 binnen de band. **Op de samengevoegde boom meet het anders**, en die
uitslag geldt: 748 bladen, 1 van de 17. Toegeschreven: 40 van de 42 documenten
dragen een andere `dataversie` dan de pakketbasislijn, dus zit het verschil in
de INVOERDATA en niet in de vuller — die is nagemeten aanwezig
(`BLADVULLER_BUDGET_MM` = 247) en de bladen die er al waren zijn visueel
identiek. Welke sectie de 54 extra bladen draagt, is **niet gemeten**.

### Eén poort kwam onder een andere vandaan

`scripts/seo/qa-vijandig.mjs` stond rood op zijn poortinventaris (19 verwacht,
20 gevonden) en deed daarbij `process.exit(1)` **vóór** zijn scenario's. Met de
inventaris gecorrigeerd — poort 20 is Actualiteit van tijdgebonden inhoud, met
de reden vastgelegd — draait hij voor het eerst door en meldt: **3 van 21
scenario's vingen hun defect**. Of die achttien ooit groen waren, is **niet
gemeten**. Gemeten is dat niets hem draait: hij komt niet voor in
`scripts/release/**`, `scripts/oplevering.mjs` of `scripts/toets.mjs`, en hangt
dus aan geen enkel releasecriterium.

### Eén post is aan de directielijst TOEGEVOEGD

**V10** — veertig interne documenten staan al op `origin/main`. Alle veertig
vallen in de categorie *Interne onderzoeksdossiers* en staan onder `docs/`. Per
categorie nagemeten: van *Vertrouwelijke prijsconfiguratie*, *Persoonsgegevens*
en *CRM-configuratie* staat er **nul** op `origin/main`, en de geheimenscan
vindt geen credentialvorm. Het is dus geen sleutel- of
persoonsgegevenslek maar openbaarmaking van intern ontwerp- en SEO-materiaal.
Weghalen uit de historie van een publieke repository is destructief en vraagt
een expliciete opdracht; een actielijst die alleen maar korter wordt, is geen
meting.

### De ZIP van §35 is NIET gebouwd

§35 schrijft voor dat de ZIP **na functionele afronding** wordt gemaakt. Met
RPT-02 open en releasecriterium 1 rood is die voorwaarde niet vervuld. De
opleverketen is wel gedraaid en de reproduceerbaarheid staat op GEHAALD.

---

## 1. De uitvoeringslimiet

Ronde 2 van de uitvoering is afgebroken door een **accountlimiet** en niet door
de code. Acht parallelle pakketten draaiden 55 minuten en bijna tweeduizend
gereedschapsaanroepen; alle acht vielen om op dezelfde melding:

```
You've hit your weekly limit · resets Dec 10 at 4pm (Europe/Amsterdam)
```

Dat is een harde uitvoeringslimiet in de zin van §37D. Zij is niet met een
andere aanpak te omzeilen: het is geen tijdslimiet per stap en geen
geheugengrens, maar een plafond op het aantal bewerkingen per week.

**Er is niets verloren gegaan.** Zes werkbomen droegen 99 ongecommitte
bestanden. Die staan vastgelegd op hun eigen tak, met een commitboodschap die
uitdrukkelijk zegt dat de toetsen niet zijn gedraaid en dat de tak niet mag
worden samengevoegd voordat dat is gebeurd.

---

## 2. Wat er WEL is afgerond

### Ronde 1 — deel A en B, acht pakketten, nul merge-conflicten

Volle suite na samenvoeging: **7444 toetsen, 7442 geslaagd, 0 gefaald,
2 overgeslagen.**

| pakket | uitkomst |
|---|---|
| attributie | afspraakknoppen met herkomst van **0 van 40 naar 40 van 40** over 30 pagina's, plus 868 door JavaScript gerenderde knoppen op 434 pagina's die §14 niet noemde |
| collectief | de collectieve reis bereikt **niveau 3**; was dood op niveau 2 met `mist: ["dakconstructie"]` — een dakeis op een bedrijventerrein, op een ingang die 352 pagina's bedient |
| sync-a8 | §35 op **13 van 13**, AUT-05 gesloten |
| activeer | vijftien onderdelen van §24 in vier modi, 15 GOED in preflight én droogloop |
| gaten-47 | `BELEGD_BIJ_ANDER_PAKKET` afgeschaft als eindstand — **0 van 303** draagt hem nog |
| a6-rapport | 7 van 17 voorbeelden binnen hun band (was 1), set van 205 naar 187 bladen, bladkeuring van FAIL met 20 FOUT naar PASS met 0 FOUT |
| ingangen-drie | de drie ontbrekende ingangen (klimaat, solar carports, vastgoedportefeuilles) op `eigen_ingang: true`; 12 reizen waarvan 10 tot de offertevoorbereiding |
| infra-config | de bestaande infrastructuur read-only in kaart, met één weerlegging (zie §4) |

### Ronde 2 — vier van de acht pakketten, voor zover gecommit

Volle suite na samenvoeging: **7542 toetsen, 7540 geslaagd, 0 gefaald,
2 overgeslagen** — gemeten na het dichten van vier naden (zie §5).

- `/vastgoedportefeuille` levert nu een **portefeuillescan als document**, met
  een eigen plafond dat zijn weigering een weg wijst. De 8 kB-grens van de
  publieke JSON-route is **niet verhoogd**: twintig panden kosten 2.076 van de
  8.192 bytes en de kantelrand ligt bij 109 panden.
- De schone releasecommit `0219f2c2` heeft een **onafhankelijke tweede
  keuring** gekregen, zoals §4 letterlijk vraagt, en die vond drie dingen.
- De **Search Console-export is echt geworden**; §28 meet zeventien dingen of
  zegt dat het niet gemeten is.

### De gaten van §11

| | voor ronde 1 | nu |
|---|---|---|
| aantoonbaar opgelost | 213 | **229** |
| dubbel met verwijzing | 17 | 18 |
| niet van toepassing | 4 | 4 |
| aantoonbaar extern geblokkeerd | 22 | 22 |
| belegd bij een ander pakket | **47** | **0** |
| zelf uitvoerbaar en open | 0 (onzichtbaar) | **30** |

De laatste twee rijen horen samen gelezen te worden. §11 zegt: *"De status
BELEGD_BIJ_ANDER_PAKKET is geen definitieve eindstatus."* Die 47 waren
doorgeschoven naar pakketten die inmiddels alle elf zijn samengevoegd, dus was
er geen eigenaar meer om naar te verwijzen. Met die categorie afgeschaft werden
39 gaten zichtbaar die zelf uitvoerbaar en open zijn; daarvan zijn er nu 9
gedicht en staan er 30 open.

**Twee releasecriteria zijn daardoor van GEHAALD naar NIET GEHAALD gegaan**, en
geen van beide poorten is gewijzigd. Criterium 3 rekent
`zelf_uitvoerbaar = open − belegd − extern`; met 47 gaten onder BELEGD kwam dat
op nul uit. Alleen de categorie die ervan aftrok is verdwenen.

---

## 3. Wat er NIET is afgerond, en waarom

### Vier pakketten staan ongeverifieerd op een tak

| tak | bestanden | onderwerp |
|---|---|---|
| `crm-email-avg-fa2` | 17 | §20 CRM, §21 e-mail, §22 AVG |
| `flags-dashboard-fa2` | 25 | eigen vlag voor de conversieflow, PROD-06, dashboardafdrukken |
| `sync-mutatie-fa2` | 18 | mutatiedekking van de rekenkern, Authority-integratie, Firefox |
| `seo-data-fa2` | 18 | geo-datalaag, gemeentepagina's, subsidies |

Alle 81 gewijzigde `.js`/`.mjs`-bestanden over deze en de samengevoegde takken
zijn **syntactisch heel** gemeten. De agents zijn dus tussen coherente
bewerkingen afgebroken en niet middenin één.

`crm-email-avg-fa2` is **niet samengevoegd en de merge is afgebroken**, met een
reden: vijf conflicten, waarvan twee in `api/rapport/opvolging.js` en zijn
toets — echte opvolglogica die twee pakketten elk hebben gewijzigd. Dat is geen
tekstuele samenloop maar een inhoudelijke botsing, en zij is niet te beslechten
zonder de commerciële keten te kunnen draaien. §1 verbiedt administratieve
afsluiting van ontbrekende functionaliteit; een integratie claimen die niet is
nagemeten valt daar ook onder.

### Drie requirements zijn zelf uitvoerbaar en niet af

- **RPT-02** — tien van de zeventien voorbeelden staan nog boven hun band: acht
  op VERSNIPPERING (+1 of +2 blad, de inhoud past bij volle bezetting wél) en
  twee appartementen op TE_VEEL_INHOUD met 96 mm en 230 mm. §8 heeft de keuze
  genomen die dit werk mogelijk maakt; het werk zelf ligt op `rapport-fa2`.
- **PROD-06** — §9 heeft de capaciteitskeuze genomen ("conservatief en
  configureerbaar"). `railpack.json` draagt provider `staticfile` en nul
  diensten; drie van de zestien §59-onderdelen zijn daarom niet voorbereid. Het
  werk ligt op `flags-dashboard-fa2`.
- **OPL-04** — het acceptatiecriterium is "alle zelfstandig uitvoerbare taken
  verwijderd", en met 30 open zelf uitvoerbare gaten is dat gemeten onwaar.

### Niet gebouwd: de ZIP van §35

§35 vraagt *"Maak **na functionele afronding** één nieuwe ZIP"*. Die afronding
is er niet, dus is `Vibe-Acquisition-Engine-Final-Activation.zip` niet gemaakt.
Een pakket met die naam zou beweren wat §37 juist verbiedt.

De opleverketen zelf is wel gerepareerd en bruikbaar — zie §5.

---

## 4. Eén externe blokkade minder, één erbij

§19 vraagt uitdrukkelijk: *"Vraag niet opnieuw om toegang wanneer een bestaande
toegestane configuratie beschikbaar is."* Dat heeft twee dingen opgeleverd.

**WEERLEGD — Search Console is geen externe blokkade.** Met de sleutel die al in
de bestaande infrastructuur staat geeft het JWT-token HTTP 200 en
`GET /webmasters/v3/sites` HTTP 200, met property `sc-domain:vibeenergy.nl` en
machtiging `siteFullUser`. Er valt niets aan te vragen. GA4 blijft extern, maar
niet om een sleutel: dezelfde sleutel levert ook daar een token, en
`accountSummaries` geeft 403 omdat `analyticsadmin.googleapis.com` in een
bestaand GCP-project uit staat. Dat is één schakelaar.

**ERBIJ — een Calendly-boeking levert geen lead.** `grep -rl calendly api/`
geeft nul bestanden: geen webhook, geen import. De herkomst die de veertig
afspraakknoppen nu meedragen is daarom terug te vinden **in Calendly** en niet
in de eigen lead. Die laatste stap vraagt een sleutel of een webhook-URL in een
account dat hier niet is.

Dat tweede is nieuw gemeten en stond in geen enkele eerdere lijst. De eigen
keten — langs `/aanvraag` en de nevenroute — sluit wél: lead, businesscase en
offerte dragen alle drie de bron.

---

## 5. Wat de opleverketen zelf bleek te verbergen

§12 noemt vier undefined-waarden in de directiesamenvatting. De oorzaak is
gevonden en gerepareerd, en zij bleek groter dan vier lege cellen.

`perStatus()` geeft **aantallen** en geen lijsten. De generator deed
`(per[s] || []).length` — dus `(53).length`, en dat is `undefined`. Dezelfde
aanname staat in onderdeel 4, waar `for (const id of ids)` over een getal
itereert en **gooit**: dat onderdeel bestond in het opleverpakket uitsluitend
als `ONTBREEKT.md` met de tekst "ids is not iterable". Het volledige overzicht
van 66 requirements per status zat niet in de oplevering.

**En het pakket meldde toch "37 van 37 onderdelen".** De bouwlus schreef bij een
fout een `ONTBREEKT.md` en telde die daarna mee, dus kwam elk onderdeel op
minstens één bestand uit en kon de telling per definitie niet rood worden. Drie
onderdelen droegen niets dan die aanmelding.

Een onderdeel heeft nu drie standen: GEVULD, AANGEMELD (uitsluitend een
aanmelding, met een reden die het onderdeel zelf heeft opgeschreven) en MISLUKT
(de vulfunctie gooide). MISLUKT blokkeert de oplevering, AANGEMELD niet. Na de
reparatie: **35 gevuld, 2 aangemeld met een reden, 0 mislukt.**

De toets die dit had moeten vinden codeerde de fout: hij eiste dat geen
onderdeel op nul uitkomt, *"dan hoort er een ONTBREEKT.md in te staan"* — en
precies die aanmelding maakte de nul onmogelijk.

---

## 6. De eerstvolgende stappen, in deze orde

1. **`crm-email-avg-fa2` met de hand beslechten.** Twee conflicten in
   `api/rapport/opvolging.js`: twee pakketten hebben de volgorde van bezwaren
   in de opvolging gewijzigd. Dit vraagt het draaien van de commerciële keten,
   niet een tekstkeuze.
2. **De drie andere takken verifiëren en samenvoegen**
   (`flags-dashboard-fa2`, `sync-mutatie-fa2`, `seo-data-fa2`). Syntactisch
   heel; de toetsen in hun gebied zijn niet gedraaid.
3. **De 30 open gaten afmaken.** Zij staan met naam, pad, requirement en een
   eigen sonde in de uitvoer van
   `node docs/strategisch-dossier/verantwoording.mjs`.
4. **RPT-02, PROD-06 en OPL-04 sluiten.** Alle drie zelf uitvoerbaar; de eerste
   twee zijn door deel A beslisbaar geworden.
5. **Pas daarna de ZIP van §35.**

---

## 7. Wat een lezer hiervan moet meenemen

De zwaarste bevindingen van deze twee rondes zaten niet in de
functionaliteit maar in de **meetinstrumenten**:

- "37 van 37 onderdelen" was geen meting;
- een releasecriterium stond groen op een administratieve categorie die 47
  gaten van de teller aftrok;
- `keten.mjs` meldde schakel 5 als SLUITEND terwijl de vastgelegde businesscase
  de acquisitiebron in geen van zijn twaalf velden droeg;
- `G6_LEVERING` stond op FAIL terwijl die sleutel in geen enkel script
  voorkomt — een opgeschreven oordeel, geen berekende poort;
- tien keer heeft een vastgepind aantal in een toets de reparatie tegengehouden
  die hij moest bewaken, en één keer vonden twee pakketten dat onafhankelijk
  van elkaar.

Elk van die vijf is door een **meting** boven gekomen en niet door nadenken:
een pakket dat iets meldde, een bouw die een bestand achterliet, een hermeting
die een getal tegensprak.
