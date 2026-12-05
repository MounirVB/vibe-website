# Eisenmatrix — Autonomous Round 3

Gemeten op 2 december 2026 in werkboom `vibe-wt-fase0`.
`PUSHED = NO` · `DEPLOYED = NO`

---

## Hoe dit document te lezen

**Wat hier staat is gemeten, niet beloofd.** Elke regel noemt waar het onderdeel
staat, wat het meet en wat de uitkomst was. Een onderdeel dat niet is gedraaid
heet **NIET GEDRAAID** met de reden erbij, en nooit PASS.

**De opdrachttekst zelf staat niet in deze repository.** De directieopdracht
"AUTONOMOUS DEVELOPMENT ROUND 3" (§1–§93) en de aanvullende Continuation Order
zijn aangeleverd als bericht en niet als bestand; gemeten met een zoekopdracht
over `docs/` en `scripts/` komen de paragraafnummers §0 tot §78 wél in de
code-koppen voor, §79 tot §93 nergens. Dit document reproduceert die nummering
daarom **niet**: het zou betekenen dat ik eisentekst uit mijn hoofd opschrijf en
als citaat presenteer. In plaats daarvan is de indeling:

| deel | waarop het aansluit |
|---|---|
| A | de **elf genummerde punten** van de Continuation Order, die letterlijk beschikbaar zijn |
| B | de **55 backlogtaken** uit `docs/autonoom/backlog.mjs`, met hun gemeten status |
| C | de **poorten** en hun gemeten uitslag |
| D | wat er **niet** is, met de reden |

Wie de volledige §-nummering naast deze matrix wil leggen, legt de
opdrachttekst in `docs/` neer; dan is zij voor een volgende ronde wél
machineleesbaar te koppelen.

---

## Deel A · De elf punten van de Continuation Order

### A1 · CTA-classificatie herstellen

> *De classificatie mag niet automatisch haar eigen implementatie als
> oorspronkelijke situatie beschouwen.*

| wat | waar | gemeten |
|---|---|---|
| Onveranderlijke nulmeting | `scripts/seo/cta-nulmeting.mjs` | leest de ongerepte boom op `1fcc9b1`; die boom draagt **nul** `data-conversie`-attributen. `uitGitBoom()` weigert hard zodra de boom er wél een draagt |
| Vier herkomstwaarden | idem, `HERKOMST` | `GIT_BOOM` · `DATA_CTA_ORIGINEEL` · `ONAANGETAST` · `ONBEKEND`. Wat niet betrouwbaar te herleiden is, heet ONBEKEND en wordt niet ingevuld |
| Negen gescheiden velden | `scripts/seo/lib/ctastatus.mjs` + `classificeer.mjs` | oorspronkelijke CTA, huidige CTA, gewenste CTA, oorspronkelijke/huidige/gewenste conversiestatus, implementatiestatus, publicatiestatus, productiestatus |
| Productiestatus wordt niet geraden | `ctastatus.mjs`, `productiestatusVan()` | geeft **altijd** `NIET_GEMETEN` met de reden; de productiestand is van hier niet te zien |
| Regressietoets: een generatorrun overschrijft de basislijn niet | `scripts/seo/test/cta-nulmeting.test.mjs` | **12/12 PASS**. Eén toets varieert *elk* veld van een basislijnregel afzonderlijk en eist dat elke variatie als GEWIJZIGD opvalt |
| De CLI weigert te overschrijven | `cta-nulmeting.mjs` | exitcode 1 op een bestaande vastlegging |

**Gemeten defect, en hij is gevonden door de nieuwe toets:** `vergelijk()`
gebruikte `JSON.stringify` en was dus **sleutelordegevoelig**. Daardoor zou een
run die niets verandert als GEWIJZIGD gelden — en dan wordt de weigering
uitgezet, en daarmee de hele bewaking. Hersteld met een stabiele serialisatie
(`stabiel()`); de toets die het vond staat erbij.

**Gemeten defect in de classificatie zelf:** `CONVERSIEBESTEMMING` kende
`aanvraag` niet, waardoor 14 pagina's als "bestaand zonder conversieweg" golden
terwijl hun knop naar `/aanvraag?…` wijst.

### A2 · Website-integratie accepteren en verder testen

| wat | gemeten |
|---|---|
| Pagina's totaal | **448** (`classificeer.mjs --controle`: 448 nu, 448 in het bestand, 0 bijgekomen, 0 verdwenen, 0 veranderd — `CONTROLE = GELIJK`) |
| Twaalf browserreizen | `scripts/browsertest-twaalf.mjs` dekt **alle elf zoekintenties** en **alle zeven paginafamilies**, samen 367 van de 395 pagina's met een conversieweg |
| Uitzonderingen commercieel verantwoord | de rapportage-CTA wordt **niet** geforceerd op juridische of puur functionele pagina's; `data/seo/vlaggen.json` is uitdrukkelijk **beleid** en per rapportagetype, en elke `reden` daarin wordt in `scripts/seo/test/conversie.test.mjs` opnieuw tegen de werkelijkheid gemeten |
| Terugdraaibaarheid | gemeten 395 → 0 → 395; de 393 al aangesloten pagina's kwamen **byte-identiek** terug |
| De integratie is een KETENSTAP geworden | `scripts/seo/bouw.mjs`: `genereer` → `herstel-bestaand` → `classificeer` → `integreer-conversie --schrijf` → `classificeer` → `sitemap` → `audit` |

**Gemeten defect dat dit nodig maakte:** één losse `genereer.mjs`-run wiste
**393 van de 395** aangesloten knoppen, met exitcode 0 en zonder melding.

### A3 · Capaciteitskaart en netcongestieanalyse afzonderlijk behandelen

> *Een beperking op openbare herpublicatie van brongegevens betekent niet
> automatisch dat Vibe deze dienst niet mag aanbieden.*

Vier toepassingen, vier eigen gebruiksrechten, vastgelegd in
`scripts/rapport/capaciteit/bron.mjs` (`PER_GEBRUIKSVORM`, elf waarden):

| | toepassing | uitkomst | wat er overblijft |
|---|---|---|---|
| A | het **aanbieden** van een netcongestieanalyse | **TOEGESTAAN** | geen; de voorwaarden van de bron gaan over de gegevens, niet over het recht een dienst te verkopen |
| B | **opvragen** en **intern verwerken** | **TOEGESTAAN** | de voorraad wordt door de scheduler bijgehouden, niet per rapportage opgehaald |
| C | **openbaar herpubliceren** / SEO-pagina | **GEWEIGERD** | op openbare pagina's komt geen cijfer, geen kleur, geen gebiedsnaam en geen wachtrij uit deze bron |
| D | verwerken in een **klantrapport** | **TOEGESTAAN** | gebiedsstand met gebied én meetdatum; nooit een uitspraak over de aansluiting |

De commerciële CTA is dus **losgekoppeld** van de herpublicatiebeperking: de
vlag `netcongestieanalyse` staat aan en zestien pagina's dragen de dienstnaam.
Een CTA belooft daarmee niets wat niet geleverd kan worden — en die
afhankelijkheid is expliciet getoetst: gaat `KLANTRAPPORT` ooit op GEWEIGERD,
dan moet de vlag terug naar `aan: false`
(`capaciteit/test/naden.test.mjs`).

**Bewaking van de C-grens, gemeten 1 december 2026 over alle openbare HTML:**
nul pagina's dragen een legendastring van de bron, nul een gebiedsnaam, en nul
van de 423 knopteksten bevat een verboden woord
(`scripts/seo/test/bronwaarden-openbaar.test.mjs`).

### A4 · Capacity Intelligence volledig integreren

| laag | waar | gemeten |
|---|---|---|
| Opportunity Intelligence | `kansen/signalen.mjs` | zes congestiesignalen: afname beperkt, teruglevering beperkt, beide, geen beperking, meerduidig in gebied, niet vastgesteld |
| Productregels | `kansen/regels.mjs` | `CONGESTIERICHTING` verklaart per oplossing welke richting hem raakt: **vijf** raken beide richtingen, **zes** één, **één** (noodstroom) geen |
| Urgentie-as | `kansen/matrix.mjs` | gemeten congestiebranche, gegrond op `CONGESTIERICHTING`, onder de eigen netbeperking van de bezoeker |
| Report Engine | `modules.mjs` | `congestieBlokken()` dispatcht over postcoderoute en gemeenteroute; machineleesbaar veld met afname/teruglevering **per netvlak** |
| Netbeheerder Intelligence | `netbeheerder-intelligence.mjs` + `data/netbeheerders/transportvormen.json` | **39** transportvormen met familie, aanvraagbaarheid, geografische beschikbaarheid en 53 verwijzingen naar flexibiliteit |
| Managementsamenvatting | `module-samenvatting.mjs` | kerncijfer *Transportcapaciteit* met gebied en meetdatum; kernzin die **per richting** verschilt |
| Portefeuille Intelligence | `capaciteit/index.mjs` (`congestiespreiding`) + `module-portefeuille.mjs` | gemeten op de voorbeeldportefeuille Rotterdam, 121 panden, 14 gebieden, 5 postcodes opgevraagd: **afname 55 knellen / 0 ruimte / 66 niet vastgesteld**, **teruglevering 31 / 24 / 66** |
| Commercial Intelligence | `api/rapport/leadmapping.js` | vijf congestielead­signalen, gelezen uit het machineleesbare veld; geen cijfer in de lead |
| Collectieve verkenningen | `kansen/regels.mjs`, grond `collectief` | congestie is een grond voor een collectieve oplossing; `congestiespreiding()` is bruikbaar als invoer |
| Dashboard | — | **NIET GEDRAAID.** Zie deel D |
| SEO-publicatiekandidaten | `pseo/` | 78 kandidaten over negen families; de transportvormfamilie (39) draagt de netzijde. Publicatie van brongegevens blijft GEWEIGERD (A3/C) |

**Drie dingen blijven gescheiden** en dat is in deze laag de hoofdregel:
commerciële relevantie, technische haalbaarheid en financiële haalbaarheid staan
als afzonderlijke assen in `kansen/assen.mjs`; er is **geen** samengestelde
score.

**§13 wordt afgedwongen en niet beschreven.** De twee netvlakken
(middenspanning RNB en hoogspanning TenneT) worden nergens samengevoegd. Gemeten
defect dat dit nodig maakte: het leadveld nam per richting de zwaarste kleur
over beide netvlakken en gaf voor 7532CC `teruglevering: ROOD`, terwijl de
regionale netbeheerder daar TRANSPARANT geeft.

### A5 · Compactere rapportages

| wat | gemeten |
|---|---|
| Bladgrenzen per type | `BLADGRENZEN`: gebied 5–8, bedrijfspand 6–9, appartement 4–6, complex 6–9 — de vier typen waar §30 een getal bij geeft. `BLADSOORT` verbindt kantoorpand, industrie, logistiek, supermarkt en winkelcentrum aan 'bedrijfspand' en bedrijventerrein aan 'gebied'; dat zijn verwijzingen en geen nieuwe bereiken |
| Wie de grens tegen een document legt | `bladkeuring.mjs`, op het échte bladaantal van de PDF. Gemeten dekking: **16 van de 19** commerciële documenten; de drie zonder band zijn vve, portefeuille en corporatiebezit, en §30 geeft die geen getal |
| De gemeten lengtes | **16 van de 16 staan BOVEN_STREEF.** Dat is de stand van 5 december 2026 en wordt hier niet gunstiger opgeschreven: 01 gebied 10/8, 02 bedrijventerrein 10/8, 05–07 kantoorpand 10–11/9, 08 appartement 9/6, 09 complex 10/9, 10 appartement 10/6, 12 winkelcentrum 10/9, 13 bedrijfspand 11/9, 15 gebied 10/8, 16 industrie 10/9, 17 logistiek 11/9, 18 supermarkt 11/9, 20 complex 10/9, 21 industrie 10/9 |
| Waar die bladen zitten | `bandhaalbaarheid()`, met de inhoudsmaat uit de PDF zelf (`bezetteHoogte()`): **14 VERSNIPPERING, 2 TE_VEEL_INHOUD.** Veertien documenten passen bij volle bladvulling binnen hun band — die bladen zijn wit en geen inhoud. Twee niet: de appartementsrapportage moet 105 respectievelijk 268 mm naar de technische bijlage |
| Paginavulling | `BLADHOOGTE_MM = 296 − 17 − 22 = 257`, `BUDGET_MM = 257 − 18 = 239`; hoogten gemeten via CDP. De haalbaarheidsmaat rekent met het geometrische tekstvlak van 258 mm en niet met die 239: de 18 mm is een reserve van de bladvuller en geen inhoud |
| Vier blokken naar de technische bijlage | `module-gebied.mjs`, `module-infrastructuur.mjs`, `render.mjs`; sinds 5 december ook de dakgrafiek van blad 1 (`module-samenvatting.mjs`) — drie documenten een blad korter, geen document langer |
| De regel die daarbij geldt | `render.mjs`: *"wat er NOOIT naar de bijlage mag: een bronvermelding, een voorbehoud of een beperking"* |
| Managementsamenvatting | vier kerncijfers met herkomst per cijfer; de transportcapaciteit staat **vóór** de netbeheerdersnaam, en sinds 5 december draagt **12 van de 12** commerciële voorbeelden minstens één niet-administratief kerncijfer (was 7 van de 12) |
| Marge | 18 mm; op 12 mm getest en **teruggedraaid** — vier van de veertien voorbeelden liepen over |

**De keuze die §30 vroeg, is gemaakt.** Reviewbevinding 26 liet open of de BAND
of het RAPPORT verkeerd is. De band is niet verkeerd: §30 geeft die getallen
zelf, en hem ruimer maken zou een eis herschrijven om haar te halen. De
rapporten zijn te lang, en de meting zegt per document op welke manier. Wat
openstaat is de bladvuller van `render.mjs`: een module die drie millimeter over
het bladbudget gaat, schuift in zijn geheel door. Dat is een eigen meetronde met
een eigen faalmodus — een blad zonder voetregel en een bladnummering die niet
meer klopt.

**Twee gemeten correcties op mijn eigen werk:** "Gebruikte bronnen" was naar de
bijlage verhuisd — dat overtreedt de regel van `render.mjs` zelf, en de
Locatieserver-privacytoets ving het. En het bouwjaar*voorbehoud* verhuisde mee
met zijn tabel; een voorbehoud mag nooit verhuizen, dus is het gesplitst.

### A6 · Alle overige P0- en P1-onderdelen

Gemeten over de 55 backlogtaken: **50 KLAAR · 2 BEZIG · 3 TODO**. Zie deel B
voor de regel-voor-regel stand en deel D voor wat open blijft.

**Gemeten val in de backlog zelf, en zij raakt §39.** Dertien taken wezen naar
een pad dat niet bestaat, terwijl het onderdeel wél gebouwd was onder een andere
naam (`scripts/rapport/kansen.mjs` → `scripts/rapport/kansen/`;
`scripts/geo/entiteiten.mjs` → `scripts/rapport/gebieden/entiteiten.mjs`; en elf
meer). Wie op die paden zou afgaan, concludeert dat de Opportunity
Intelligence, de gebiedenlaag en de afhankelijkheidsgraaf niet bestaan. De paden
zijn nagemeten en gecorrigeerd.

**En een correctie op mijn eigen meting daarbij:** bij NET-01 stond `+-` in mijn
uitvoer — het eerste pad bestond, het tweede niet. Ik las dat als "het register
bestaat niet" en schreef dat ook op. Nagemeten: `transportvormen.json` bestaat
wél, met 39 vormen.

### A7 · Statische hosting en URL-gedrag

| wat | gemeten |
|---|---|
| De host | er staat **geen** hostingconfiguratie in de repo: geen `_redirects`, `_headers`, `nginx.conf` of `Caddyfile`. Alleen `railpack.json` met `{"provider":"staticfile"}` |
| Reproductie | Caddy 2.11.7 lokaal, webroot zoals railpack hem oplevert; twee `try_files`-varianten getoetst |
| Alle bekende productiefeiten gereproduceerd | `/contact` 200, `/contact/` 404, onbekend pad 404 — en de 404 is in alle gevallen **exact 5.909 bytes** |
| Het enige verschil | `/aanvraag` geeft onder variant A 200, onder variant B een **308** naar `/aanvraag/` |
| Querystring overleeft | gemeten onder variant B: `van`, `p`, `intentie` en `rapportagetype` komen volledig door de 308 heen |
| Als zuivere functie vastgelegd | `scripts/seo/lib/hostregels.mjs`, **11/11** gelijk aan het echte Caddy-gedrag |
| Blijvende bewaking | `scripts/seo/test/hostregels.test.mjs` legt elke uitgegeven `ctaUrl` tegen de werkelijke bestandsboom, onder **beide** varianten |
| Productie | uitsluitend read-only gemeten; **geen enkele productiewijziging** |

De resterende onzekerheid staat als **releasevoorwaarde** in
`docs/RELEASE-VOORWAARDEN.md` (V1 en V2), met controleprocedure en terugval.

### A8 · Mutatieacceptatie

De eerdere 35/35 is **niet** overgenomen. Dertien mutatieklassen opnieuw
gedraaid na de integratie, op geïsoleerde wegwerpkopieën:

| uitkomst | aantal | wat dat betekent |
|---|---|---|
| direct gevangen | 4 | een bestaande poort werd rood |
| TOCH_GEVANGEN bij hermeting | 2 | eerst te smal gemeten |
| MUTATIE_WAS_ONGELDIG | 2 | equivalente mutant; de mutatie verandert het gedrag niet |
| **TERECHT_ONGEVANGEN** | **5** | echte gaten — alle vijf gedicht |

De vijf gaten, met hun oorzaak:

1. **Verkeerde CTA-classificatie / overschreven basislijn** — gedicht met de
   veldvariatietoets; daarbij kwam de sleutelordegevoeligheid boven.
2. **Onjuiste dry-runstand** — gedicht door `integreer-conversie.mjs --terug` en
   zonder `--schrijf` werkelijk uit te voeren en op `DROOGLOOP`, `NIETS
   geschreven` en de tellingen te meten.
3. **Verkeerde Capacity-Intelligence-structuur** — de richtingstabel mat
   **zichzelf**: de verwachting kwam uit de tabel die zij toetste. Er staat nu
   een onafhankelijk opgeschreven verwachting als literal.
4. **Verwisselde afname en teruglevering** — de bestaande toets gebruikte
   7532CC, en gemeten over de hele fixture staat TenneT in alle vier genoemde
   gebieden op ROOD of GEEL; beide booleans waren er dus altijd waar. Er is nu
   een haak op de twee gespiegelde postcodes **7532CC en 5151ZN** plus één
   geconstrueerde asymmetrische stand, uitdrukkelijk als proefstand gemerkt.
5. **CRM-registratie van een andere aanvraag / verloren attributie** — het
   browserharnas was zijn **eigen enige bewaking**, en de mutatie maakte de
   attributiestap juist GROEN op de lead van een andere reis. De keuze staat nu
   als zuivere functie in `scripts/browsertest/leadkeuze.mjs`, met negen toetsen
   in de centrale suite en een haak die controleert dat het harnas haar
   werkelijk importeert.

De overige in de opdracht genoemde mutatievormen — gebroken relatieve links,
ontbrekende afhankelijkheidsrelaties, onterechte licentieactivering, verloren
zoekintentie, onjuiste geografische koppeling, verkeerde commerciële
kansclassificatie — vielen in de vier direct gevangen en twee hermeten groepen.

### A9 · Onafhankelijke eindacceptatie

| niveau | stand |
|---|---|
| per component | **PASS** — zie deel C |
| één lokale gebruikersreis | **PASS** — de paginareis met attributiecontrole |
| geïntegreerde werkstroom | **PASS** — 24 van 24 browserreizen na alle wijzigingen van 2 december, met 11/11 zoekintenties en 7/7 paginafamilies |
| volledige lokale oplevering | **DEELS** — zie deel D |
| productiegereedheid | **NEE** — V1 en V7 in `RELEASE-VOORWAARDEN.md` zijn blokkerend |

**De centrale suite draaide in geen enkele CI-job**, en dat is deze ronde
gemeten en hersteld. `release1` draait de SEO- en generatorpoorten, `release2`
de suite van `intelligence/` met een eigen `working-directory` en een eigen
`package.json`, `beveiliging` de geheimenscan. De rapportketen, de rekenkern,
de licentiepoorten, de gebiedsprofielen, de capaciteitslaag en de Authority
Engine stonden daarmee volledig buiten de poort. Nieuwe job `wortelsuite`, vier
stappen, alle vier zonder netwerkverzoek.

### A10 · Volledige eindoplevering

`scripts/oplevering-ronde3.mjs` stelt het pakket samen in zeven genummerde
mappen en schrijft `INHOUD.md`, `ONTBREEKT.md` en `oplevering.json`. Hij **sluit
af met exitcode 1** zolang er posten ontbreken; wat er niet is, staat met de
reden in `ONTBREEKT.md`. Stand: zie deel D.

### A11 · Autonoom verder werken

Gehouden grenzen, gemeten: `PUSHED = NO`, `DEPLOYED = NO`, geen externe mails,
geen live CRM-records, geen ongeautoriseerde bronverwerking, geen
scopevermindering. Eén destructieve handeling is **niet** uitgevoerd en wacht op
een expliciete opdracht: het herschrijven van de historie van `23def60` (V7).

---

## Deel B · De 55 backlogtaken

De tabel is **gegenereerd** uit `docs/autonoom/backlog.mjs` en niet met de hand
bijgehouden:

```
node docs/autonoom/backlog.mjs --md
```

Stand op 2 december 2026: **50 KLAAR · 2 BEZIG · 3 TODO**. De statusnotitie per
taak (met de meting) komt uit `docs/autonoom/voortgang.json` en is op te vragen
met `--json`.

---

## Deel C · De poorten en hun gemeten uitslag

| poort | commando | uitslag |
|---|---|---|
| Centrale suite | `node scripts/toets.mjs` | **2.837 / 2.837 PASS**, 450 suites, 94 toetsbestanden |
| Publiek artefact | `node scripts/publiek-artefact.mjs` | **PASS** — 865 bestanden publiek, 941 intern |
| CTA-classificatie | `node scripts/seo/classificeer.mjs --controle` | **GELIJK** — 448 pagina's, 0 bijgekomen, 0 verdwenen, 0 veranderd |
| Authority Engine | `npm run authority:bulletin` | **PASS** — A1–A4, W1–W6, B1–B5, P1–P4 groen; 3 items; 0 netwerkverzoeken |
| Gebiedsprofielen, vorm | `npm run profielen:vorm` | **PASS** — één vorm op schijf, 0 geweigerd |
| Geheimenscan | `node intelligence/ops/geheimenscan.mjs` | **PASS** — 1.509 gevolgde tekstbestanden, 9 patronen |
| Licentiepoort L1–L3 | in de rapportketen | **PASS** — 7 bronnen op de portefeuillerapportage |
| Lekpoort F1–F6 | in de rapportketen | **PASS** — 550 zones |
| Hostcanonicalisatie | `node scripts/seo/qa-host.mjs` | **FAIL** — 4 bevindingen, alle vier op de productie-apex. Zie V8; niet met code op te lossen |
| Taalpoorten | in de rapportketen | **PASS** — 145 tekstdelen |
| Voorbeeldenset | `node scripts/rapport/cli.mjs --voorbeelden` | **14 / 14 PASS** — en dat kostte een echte reparatie, zie hieronder |
| Twaalf browserreizen | `node scripts/browsertest-twaalf.mjs` | **24 / 24 PASS** (12 pagina's × desktop en mobiel), 11/11 zoekintenties, 7/7 paginafamilies |
| Beheerroutes | `curl` op een draaiende server | **503** zonder sleutel, **401** met sleutel zonder kop, **200** met kop |

---

## Deel D · Wat er niet is, met de reden

### Niet gebouwd

| id | onderdeel | waarom |
|---|---|---|
| `AREA-05` | Gebiedsvergelijking met dekking en onzekerheid | `gebiedsprofielen/vergelijking.mjs` bestaat niet. De bouwstenen liggen er wél — elk profiel draagt dekking en veroudering per veld, en er liggen nu 341 profielen om te vergelijken. De vergelijking zelf is niet gemaakt |
| `KWAL-02` | Drie rapportageniveaus met een werkende overgang | `rapport/niveaus.mjs` bestaat niet en `contracten.mjs` kent geen niveaus. De kwalificatievragen bestaan wél |
| `DATA-02` | Adapters voor bronnen die op toegang wachten | **klasse C**: architectonisch voorbereid. `RECHTEN` draagt per bron het recht en weigert met de reden; activering is directieactie |

### Deels gebouwd

| id | onderdeel | gemeten |
|---|---|---|
| `RPT-03` | Zestien modules met relevantiebepaling | **14** modules, niet zestien. Alle veertien dragen een relevantiebepaling |
| `RPT-09` | Vier ontbrekende modules | **drie van de vier** bestaan (infrastructuur, wetgeving, initiatieven). Een eigen module *potentieel* bestaat niet; dakpotentieel zit in de dakmodule en in de zonladder van de gebiedsprofielen |

### Niet gemeten of niet gedraaid

| onderdeel | reden |
|---|---|
| Het dashboard in een browser | de routes zijn met `curl` gemeten (503/401/200) en de congestieaggregatie zit op het overzicht. Of het scherm onder `beheer/` die routes correct uitleest, is **niet** gemeten — en het scherm zit niet in het publieke artefact (V6) |
| Landelijke dekking van de gebiedsprofielen | **341 van de 342** gebouwd, alle 341 met een echte pandtelling. Alleen Rotterdam ontbreekt, met de gemeten reden erbij |
| Productiestand van elke CTA | van deze machine niet te zien; `productiestatusVan()` geeft daarom altijd `NIET_GEMETEN` met de reden |
| Voorbeeldenset en browserreizen na de integratie van vandaag | **NIET GEDRAAID** — zij stonden laatst op PASS vóór de samenvatting- en portefeuillewijziging |


### De tijdslimiet was de beperkende factor — en dat is nagemeten

`RAPPORT_GEBIED_TIMEOUT_MS` staat standaard op 30.000 ms met twee pogingen, dus
60 s per gemeente. Dat bleek te kort, en de nameting is eenduidig:

| gemeente | panden | met 30 s | met 120 s |
|---|---|---|---|
| Súdwest-Fryslân | 69.426 | timeout | **bewaard** in 298.579 ms |
| Hollands Kroon | 46.213 | timeout | **bewaard** in 136.480 ms |
| Leidschendam-Voorburg | 34.257 | timeout | **bewaard** in 39.635 ms |
| Krimpenerwaard | 40.337 | timeout | **bewaard** in 105.135 ms |
| De Fryske Marren | 41.531 | timeout | **bewaard** in 150.726 ms |
| **Rotterdam** | — | timeout | **ook timeout**, 240.010 ms |

Een ruimere limiet belast de bron **minder** dan herhaald opnieuw proberen: één
verzoek dat 298 s mag duren vervangt vier verzoeken die alle vier na 60 s worden
afgebroken. De instructie staat in `docs/RELEASE-VOORWAARDEN.md` onder V5.

**Rotterdam haalt het ook met 240 s niet**, en dat is geen afregeling maar een
grens van de telroute (`resultType=hits` over een hele gemeente). Het profiel
draagt dan een reden en nooit een nul.

### Blokkerend voor productie

| voorwaarde | wat er moet gebeuren |
|---|---|
| **V1** | `aanvraag/` staat niet op `origin/main`; 395 van de 448 pagina's dragen een knop daarheen. Uitrollen zonder die map geeft elke klikkende bezoeker een 404 |
| **V7** | een beheersleutel staat in de historie van commit `23def60`. De repository is publiek; één push maakt hem openbaar. Rouleren, of de historie herschrijven — en dat laatste is een destructieve Git-operatie die een expliciete opdracht vraagt |
| **V8** | `vibeenergy.nl` zonder `www` geeft **403** aan Chrome en **400** aan Firefox, terwijl `curl` een nette 301 krijgt. De apex wordt door een andere server (`nginx`) afgehandeld dan de site (`railway-hikari`). Iedereen die de domeinnaam intypt, wordt geweigerd. Een DNS- of hostingwijziging, en dus niet door mij uitgevoerd |

Beide staan met controleprocedure en terugval in
`docs/RELEASE-VOORWAARDEN.md`, samen met V2 tot V6.
