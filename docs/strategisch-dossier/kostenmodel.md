# Operationeel kostenmodel — §38

Gemeten op 3 december 2026. Elke regel hieronder draagt zijn herkomst: een pad met een regelnummer, of
de opdracht waarmee het getal in deze sessie is gemeten. Het model is herrekenbaar met
`node scripts/sync/kostenmodel.mjs`; de rekenregels en de markeringen staan vastgepind in
`scripts/sync/test/kostenmodel.test.mjs` (23 toetsen).

---

## 0. De uitkomst die de vorm van dit document bepaalt

**In deze repository staat geen enkele externe prijs.** Niet voor hosting, niet voor e-mailverzending,
niet voor een CRM, niet voor monitoring, niet voor een API, niet voor opslag. Gezocht is op `€`, `EUR`,
`USD`, `$`, `tarief`, `abonnement`, `prijs`, `per maand`, `per jaar`, `Railway`, `Vercel`, `Cloudflare`,
`Netlify`, `Resend`, `Postmark`, `hosting` en `monitoring`, over alle `.md`, `.mjs`, `.js`, `.ts`, `.json`
en `.yml` buiten `node_modules`.

Wat er wél staat, is het omgekeerde, en het staat er letterlijk:

| bron | regel |
|---|---|
| `docs/implementatie-fase1/register-a-fase1.md` r178-185 | `externe API-aanroepen \| € 0 \| vijf aanroepen — adres, verblijfsobject, pand, dak, opbrengst — alle gratis en zonder abonnement` |
| idem r10 | `Kosten van register A samen: € 0. Geen abonnement, geen sleutel, geen overeenkomst.` |
| `docs/implementatie-fase1/acceptatierapport-fase1.md` r17-18 | `externe bronnen \| 5 aanroepen, alle gratis, geen sleutel, geen abonnement` · `kosten per rapportage \| € 0` |
| `docs/implementatie-fase0/fase1-specificatie.md` r145 | `menselijke verificatie \| de dominante post` |

De enige bedragen in de repository zijn (a) de interne verkoopstaffels van Vibe Energy in
`data/prijzen/prijsstaffels.json`, die **alle zestien op `ONTBREEKT`** staan en waarvan zes
`zichtbaarheid: INTERN` dragen, en (b) de SPRILA-subsidiebedragen van RVO. Het eerste mag van §5 niet
worden gepubliceerd; het tweede is een subsidie en geen kostenpost. **Beide blijven buiten dit model.**

**Daarom rekent dit model in eenheden en niet in euro's:** rekenseconden, bytes en verzoeken. Dat zijn
de drie grootheden waarin elke aanbieder van rekenkracht, opslag en verkeer factureert. Wie een tarief
heeft, vermenigvuldigt. Wie er geen heeft — en in deze sessie is er geen gemeten — vult geen getal in.
Een model dat "circa € 40 per maand" zegt zonder gemeten tarief, is precies de fictieve nauwkeurigheid
die §38 verbiedt.

Telling over de 34 invoerwaarden: **27 GEMETEN · 0 SCHATTING · 7 NIET_GEMETEN**. De enige schatting in
het hele model zit in een *afgeleide* waarde — de opschaling van de gebiedsaggregatie van 30 naar 342
gemeenten — en is als zodanig gemarkeerd met de richting van de afwijking erbij.

---

## 1. Per rapportage — de gemeten eenheidsprijs

| post | waarde | zekerheid | herkomst |
|---|---|---|---|
| verwerkingstijd incl. PDF | **2 s** | GEMETEN | `acceptatierapport-fase1.md` r19: "circa 2 seconden per rapport, inclusief de hoogtemeting en de PDF" |
| externe aanroepen | **5** (bovengrens 10) | GEMETEN | `acceptatierapport-fase1.md` r17; `register-a-fase1.md` r182 noemt één herhaling per bron bij een storing |
| kosten externe aanroepen | **€ 0** | GEMETEN | `register-a-fase1.md` r178-185 — de enige bevestigde bedragspost in dit model |
| klantrapport-PDF | **152.201 B** mediaan | GEMETEN | 14 PDF's in `uitvoer/voorbeelden-ronde3/`, nagemeten: laagste 18.786 B (een weigering), hoogste 183.475 B |
| bijlage-PDF | **368.451 B** mediaan | GEMETEN | 12 bijlagen in dezelfde map: laagste 302.401 B, hoogste 408.243 B |
| `rapport.html` | **77.259 B** | GEMETEN | `uitvoer/rapporten/rapport.html` |
| momentopname | **16.620 B** | GEMETEN | `uitvoer/rapporten/momentopnamen/`, 2 stuks, 33.239 B samen |
| **totaal op schijf per rapportage** | **614.531 B** | GEMETEN (som) | PDF + bijlage + HTML + momentopname |
| bewaartermijn | **7 dagen** | GEMETEN | `api/rapport/opslag.js` r36-37, instelbaar met `RAPPORT_BEWAARTERMIJN_MS` |
| gelijktijdigheidsgrens | **2** | GEMETEN | `api/rapport/wachtrij.js` r34, met de reden op r14-18: "Chrome start per PDF een proces" |

Twee kanttekeningen die bij de getallen hoort te staan.

**Niet elke rapportage heeft een bijlage.** Gemeten zijn 14 klantrapporten en 12 bijlagen in dezelfde
map. De som van 614.531 B rekent met één bijlage per rapportage en is dus de bovengrens.

**De 2 seconden is geen doorzetgetal.** `scripts/belastingproef.mjs` r36-39 waarschuwt zelf dat de
daar gemeten 14–28 ms de snelheid van de *idempotentiegrendel* was en niet van de keten, en
`scripts/qa/privacy/doorzet.mjs` r39-42 zegt dat zijn doorzet een **bovengrens** is omdat de wachttijd
van de echte registers daar op nul staat. Geen van beide getallen is hier gebruikt.

### 1a. De drie volumes die §38 noemt

| rapportages/maand | rekenseconden | rekenuren | wandklok bij grens 2 | externe verzoeken | schrijft per maand | staat op schijf (7 dgn) |
|---|---|---|---|---|---|---|
| **100** | 200 | 0,06 | 0,03 uur | 500 | 58,6 MB | **13,7 MB** |
| **1.000** | 2.000 | 0,56 | 0,28 uur | 5.000 | 586,1 MB | **136,7 MB** |
| **10.000** | 20.000 | 5,56 | 2,78 uur | 50.000 | 5.860,6 MB | **1.367,5 MB** |

**Twee opslaggetallen en niet één**, want zij antwoorden op twee verschillende vragen. Wat er in een
maand *wordt geschreven* is bij een bewaartermijn van zeven dagen ruim vier keer meer dan wat er op een
willekeurig moment *staat*. Alleen het tweede is de schijfbehoefte. Wie het eerste getal als
schijfbehoefte leest, koopt vier keer te veel. `scripts/sync/test/kostenmodel.test.mjs` pint dat
verschil en de doorwerking van de termijn vast.

**Bij 10.000 per maand is de techniek nog geen knelpunt en de externe bronnen wél.** 20.000
rekenseconden is 5,6 uur per maand — verwaarloosbaar. 50.000 verzoeken naar PDOK, de 3DBAG en PVGIS is
dat niet: die diensten hebben snelheidsgrenzen die niet in deze repository staan. `belastingproef.mjs`
r12-16 zegt dat met zoveel woorden: een uitkomst van veertig rapportages per minuut zegt niets over
veertig echte klanten per minuut. **De schaalgrens bij 10.000 ligt buiten dit platform en is NIET
GEMETEN.**

---

## 2. Landelijke gebiedsaggregatie

| post | waarde | zekerheid |
|---|---|---|
| gemeten reeks | **3.546,4 s** voor 30 gemeenten, waarvan 29 gebouwd | GEMETEN — `uitvoer/oplevering-ronde3-metingen/profielbouw-laatste-dertig.log` r39 |
| per gemeente | 118,2 s | afgeleid |
| landelijk (342 gemeenten) | **40.429 s ≈ 11,2 uur** | **SCHATTING** |
| opslag 341 profielen | **3,5 MB** (gem. 10.635 B, som 3.626.393 B) | GEMETEN — nagemeten in deze sessie |
| index | 111.690 B | GEMETEN |
| dekking | **341 van 342 gemeenten** | GEMETEN |

**Waarom dit een SCHATTING is en welke kant hij op afwijkt.** De gemeten reeks liep over de 30
*grootste* resterende gemeenten; het gemiddelde daarvan ligt hoger dan dat over alle 342. De 11,2 uur
is dus een bovengrens. Wat erin zit is bovendien vooral **wachttijd** bij PDOK en het CBS en niet
rekentijd van deze machine: `scripts/rapport/gebiedsprofielen/index.mjs` r38-41 meldt twee runs van
dezelfde set met 79,7 s en 81,4 s en waarschuwt expliciet tegen het citeren van één van de twee als
*het* getal.

**Gemeten uitersten, voor wie de spreiding wil zien:** Groningen (119.223 panden) 218 s,
Súdwest-Fryslân (69.426 panden) 298.579 ms, Heerenveen (38.188) 104 s, Veendam (19.644) 10 s.
**Rotterdam liep ook met een tijdslimiet van 120 s in een timeout** (240.010 ms, niet bewaard) en is de
ene gemeente zonder gebiedsprofiel — `docs/RELEASE-VOORWAARDEN.md` r237-261.

**Wat een gebiedsprofiel oplevert, is de inverse van deze post.** Zonder profiel valt de engine terug
op de telling per rapportage: voor Groningen gemeten 218 s tegen **719 ms met profiel**
(`RELEASE-VOORWAARDEN.md` r242-243). De aggregatie is dus geen kostenpost maar een verschuiving van
kosten van de aanvraagkant naar de batchkant.

---

## 3. Capaciteitskaart-actualisatie

| post | waarde | zekerheid |
|---|---|---|
| voorraad op schijf | **123.563.169 B ≈ 117,8 MB** | GEMETEN — `docs/RELEASE-VOORWAARDEN.md` r205-207, bevestigd in `scripts/sync/test/omgekeerd.test.mjs` r346 (in 274 ms gelezen) |
| verkeerspost | **€ 0 en 0 verzoeken** | GEMETEN |

**Deze bron staat op UITGESCHAKELD in het register** en de map staat in `.gitignore`. Het volume is dus
een opslagpost en geen verkeerspost zolang die bron niet aan gaat. Gaat hij aan, dan is het volume de
ondergrens van de maandelijkse verversing en moet het opnieuw worden gemeten.

---

## 4. SEO-herbouw

| post | waarde | zekerheid |
|---|---|---|
| gegenereerde bestanden | **397** | GEMETEN — `data/seo/gegenereerd.json`, veld `aantal` |
| canonieke URL's | **431** (81 nationaal + 350 regio's) | GEMETEN — nageteld in `sitemap-nationaal.xml` en `sitemap-regios.xml` |
| publicatiekandidaten | **78** over 9 families | GEMETEN — `alleKandidaten()`, 19 ms, 0 verzoeken |
| adviesverdeling | BOUWEN 48 · ONGEMETEN 13 · AFWIJZEN 9 · PROEF 4 · UITSTELLEN 4 | GEMETEN |
| **duur van een volle herbouw** | **LEEG** | **NIET GEMETEN** |

**Waarom de duur leeg blijft.** Geen van `scripts/seo/bouw.mjs`, `genereer.mjs` en `sitemap.mjs` legt
zijn eigen duur vast, en er is geen meetartefact van een volle generatieronde in
`uitvoer/oplevering-ronde3-metingen/`. `docs/implementatie-fase0/fase1-specificatie.md` r139 zegt "de
keten doet 431 pagina's in seconden" — dat is een kwalificatie en geen getal. **In deze sessie niet
gedraaid**, en met reden: `genereer.mjs` schrijft gecommitte HTML in de repositoriewortel en daar werken
gelijktijdig andere sessies.

Wat er wél van de leveringskant is gemeten, staat in `docs/seo-release-3-2.md` r34-35: over 430
opgehaalde URL's van productie een latentie van **mediaan 398 ms, p95 434 ms, max 1.262 ms**. Dat is
bezorgtijd en geen generatietijd.

---

## 5. Authority-producten

| post | waarde | zekerheid |
|---|---|---|
| producten | **4** | GEMETEN — `bouwUitgifte()`, gedraaid in deze sessie |
| gerenderde bestanden | **459** | GEMETEN |
| onderdelen | 39 + 341 + 13 + 7 = **400** | GEMETEN |
| bouwtijd | **258 ms** (mediaan van 249 / 277 / 258) | GEMETEN — de Authority-laag van de scheduler over drie cycli |
| netwerkverzoeken | **0** | GEMETEN — alle vier de producten staan op registers in deze repository |
| bij een uurlijkse cyclus | **3,1 minuut rekentijd per maand** | afgeleid (24 × 30 × 258 ms) |
| poortuitslag | **GROEN** (Q1–Q8 plus de registerpoort), 0 bevindingen | GEMETEN |

Dit is de duurste van de vier afgeleide lagen van de scheduler en hij kost 3,1 minuut per maand. Er is
hier geen schaalprobleem.

---

## 6. Synchronisatie — het antwoord op "voorkom onnodige API-aanroepen" (§35)

| post | waarde | zekerheid |
|---|---|---|
| taken per cyclus | **6** over 5 bronnen (`cbs` draagt twee registers) | GEMETEN |
| cyclus uit bestanden | **1.030 ms** (reeks 2.338 / 1.065 / 1.030) | GEMETEN |
| verzoeken naar buiten, uit bestanden | **0** | GEMETEN — `verslag.verzoeken_naar_buiten` |
| cyclus met één echte bron | **9.161 ms**, waarvan 7.684 ms bij PDOK | GEMETEN — één keer gedraaid in deze sessie |
| verzoeken per echte cyclus | **2** | GEMETEN — licentie + gemeentegebied |
| bovengrens bij een uurlijkse cyclus | **1.440 verzoeken per maand** | afgeleid (24 × 30 × 2) |
| **volgens de houdbaarheid in het register** | **2 verzoeken per jaar** | GEMETEN — `BRONREGISTER` geeft deze bron `actualisatie: { dagen: 365 }` |
| dashboardhistorie | 3.609 B per cyclus → **30,2 MB per jaar** uurlijks | GEMETEN + afgeleid |

**Het verschil tussen 1.440 per maand en 2 per jaar is het hele antwoord op "voorkom onnodige
API-aanroepen".** De scheduler bevraagt een bron niet omdat de klok verspringt maar omdat zijn
houdbaarheid verstrijkt; `scripts/sync/cli.mjs draaiboek` leest die houdbaarheid per bron uit het
register en zegt per bron ook *waarom* die frequentie geldt (`GEMETEN_IN_REGISTER`, `BELEID` of
`GEEN_KLOK`). Vijf van de zes taken halen uit een gecommit bestand en kosten structureel nul verzoeken.

**De dashboardlaag is nooit ONGEWIJZIGD** omdat hij de cyclus-id in zijn momentopname draagt; hij
schrijft dus elke cyclus een nieuwe versie van 3.609 B. Bij een uurlijkse cyclus is dat 30,2 MB per
jaar. Dat is een kostenpost en geen defect: de alternatieven zijn de cyclus-id weglaten (en dan is niet
na te zoeken welk beeld bij welke cyclus hoorde) of een bewaartermijn invoeren, en dat laatste is een
besluit.

---

## 7. E-mail

| post | waarde | zekerheid |
|---|---|---|
| verzendweg | Resend, via `RESEND_API_KEY` | GEMETEN — `api/package.json`, `api/server.js` r8-14 |
| testmodus | `RESEND_STUB=1` stuurt niets | GEMETEN — `api/server.js` r11 |
| verzendgrenzen | 5 per IP en 3 per e-mailadres per 10 minuten | GEMETEN — `api/server.js` r44-46 |
| berichten per rapportage | 1 (uitgiftemail met een link van 7 dagen) | GEMETEN — `scripts/rapport/uitgifte.mjs` r45 `GELDIG_SECONDEN = 7 * 24 * 60 * 60` |
| **tarief per bericht** | **LEEG** | **NIET GEMETEN** — er staat geen tarief en geen factuur in de repository |

Bij 10.000 rapportages per maand gaan er 10.000 berichten uit. Dat getal is gemeten; de prijs ervan
niet.

---

## 8. CRM-integratie

| post | waarde | zekerheid |
|---|---|---|
| adapter | bestaat, valt standaard terug op modus `test` | GEMETEN — `api/adapters/crm.js` r100-107 |
| leverancier | **niet gekozen** | GEMETEN (afwezigheid) |
| **abonnement** | **LEEG** | **NIET GEMETEN** |

§5 verbiedt live CRM-records, dus er valt in deze fase ook geen verbruik te meten. De keuze zelf is een
openstaand directiebesluit.

---

## 9. Opslag

| post | waarde | zekerheid |
|---|---|---|
| per rapportage | **614.531 B** | GEMETEN (zie §1) |
| 5 artefacten per rapportage | `meta.json`, `rapport.html`, `rapport.pdf`, `rapport.json`, `momentopname.json` | GEMETEN — `scripts/qa/privacy/bewaarbeleid.mjs` r55-57 |
| gebiedsprofielen | 3,5 MB | GEMETEN |
| capaciteitskaartvoorraad | 117,8 MB | GEMETEN |
| `data/` totaal | 17 MB (grootste: `data/seo` 5,7 MB, `data/gebiedsprofielen` 4,1 MB, `data/bedrijventerreinen` 3,6 MB) | GEMETEN — nagemeten in deze sessie |
| repowortel totaal | 401 MB, waarvan 44,38 MB ongerefereerde assets | GEMETEN — `docs/vibe-legacy-inconsistencies-v1.md` r501 |
| **tarief per GB** | **LEEG** | **NIET GEMETEN** |

Schijfbehoefte bij de drie volumes staat in de tabel van §1a: 13,7 MB · 136,7 MB · 1.367,5 MB.

**Eén gat dat bij deze post hoort.** `scripts/qa/privacy/bewaarbeleid.mjs` r21-27 meldt dat de
opslagmap niet de enige plek is waar rapportagedata staat: de wachtrij bewaart in `uitzonderingen` de
volledige taak inclusief contactgegevens, en de opdrachtregel schrijft momentopnamen naar
`uitvoer/rapporten/momentopnamen/` — **buiten elke bewaartermijn en gevolgd door git**.
`acceptatierapport-fase1.md` r201 noemt dat openstaand en vóór productie te regelen. Dat is geen
kostenpost maar het raakt wel het volume dat bewaard blijft.

---

## 10. Database

**Dit platform heeft geen database.**

De persistentie is het bestandssysteem: één map per rapportage onder `RAPPORT_OPSLAG` (standaard
`.rapporten`, buiten de repository — `api/rapport/opslag.js` r32-34) met vijf artefacten, plus
JSON-registers onder `data/`. Gemeten: **nul afhankelijkheden** in de wortel-`package.json` en alleen
`express ^4.21.2` in `api/package.json`.

De enige PostgreSQL in het project hoort bij `intelligence/` en dat is een ander subsysteem met zijn
eigen Railway-service (`intelligence/railpack.json`, `"provider": "node"`, PostgreSQL 17.11). Een
databasepost voor het rapportageplatform zou een component opvoeren die niet bestaat.

| post | waarde | zekerheid |
|---|---|---|
| database van het rapportageplatform | **bestaat niet** | GEMETEN |
| **tarief** | **niet van toepassing** | — |

---

## 11. Hosting

| post | waarde | zekerheid |
|---|---|---|
| vorm | **statische hosting**, geen Node-server | GEMETEN — `railpack.json` is `{"provider":"staticfile"}` en `package.json` heeft geen `start` |
| webserver | Caddy 2.11.4, repowortel als webroot | GEMETEN — `intelligence/docs/PRODUCTIE.md` r199-210 |
| platform | Railway, project `authentic-eagerness`, omgeving `production` | GEMETEN — idem r166-182 |
| workspace-plan | **`hobby`** | GEMETEN — idem r170 |
| services | **6** (statische site, brochure-API, intel-API, intel-worker, intel-planner, Postgres) | GEMETEN — idem r176-182 |
| domein | `www.vibeenergy.nl` → poort 8080 | GEMETEN |
| **tarief per maand** | **LEEG** | **NIET GEMETEN** |

**Eén valkuil die kost en daarom hier staat.** `docs/seo-release-3-2.md` r45-50: Railway's eigen
deploymentmetadata zegt `detectedProviders = ["node"]` voor de statische service. Dat is misleidend —
de bouwlog van diezelfde deployment zegt "Using provider Staticfile from config" en resolveert alleen
Caddy. **De bouwlog is de enige betrouwbare bron.** Wie op de metadata afgaat, begroot een
Node-container waar een statische service staat.

**Twee bekende hostingbesluiten zonder bedrag.** `/beheer` staat in de excludelijst van `railpack.json`
en geeft na een uitrol een 404 (`RELEASE-VOORWAARDEN.md`, V6); één van de drie voorgestelde
oplossingen is een eigen beschermde Railway-service, en dat is een hostingwijziging met kosten die niet
zijn gemeten. En de apex van het domein wijst niet naar Railway maar naar de oude hoster (zie V8);
hem verplaatsen is een DNS-wijziging en §5 verbiedt die zonder opdracht. Dat kost nu niets en levert
niets op: de apex leidt met 301 door naar `www`, en dat is op 3 december 2026 met een echte Chrome
nagemeten. Het is dus een nettigheid en geen begrotingspost.

*Dit bestand verwees naar `RELEASE-VOORWAARDEN.md` met REGELNUMMERS: r310-314 voor `/beheer` en
r405/r425-431 voor de apex. Nagemeten op 3 december 2026 wees r310-314 al niet meer naar `/beheer`
maar naar de terugvalparagraaf van V5 — het document is sinds die verwijzing gegroeid. Alle drie zijn
vervangen door V-nummers (V6 en V8), want een regelnummer in een document dat nog verandert, veroudert
zonder dat iemand het merkt.*

---

## 12. Monitoring

| post | waarde | zekerheid |
|---|---|---|
| vorm | eigen code over **9 domeinen** (planner, publicatie, AI, beveiliging, koppelingen, back-up, …) | GEMETEN — `intelligence/docs/RUNBOOK.md` r349-361 |
| logging | regel naar stdout; Railway bewaart die als deployment-log | GEMETEN — `RUNBOOK.md` r36 |
| statusklassen | `NIET GEMETEN` staat met opzet boven `LET OP` | GEMETEN — idem |
| **externe alertbezorging** | **bestaat niet** | GEMETEN (afwezigheid) — `RUNBOOK.md` r430 |
| **abonnement** | **LEEG** | **NIET GEMETEN** — er is geen externe monitoringdienst gekozen |

De monitoring zelf kost geen abonnement omdat zij eigen code is. Wat ontbreekt, is de weg naar buiten:
de monitoring meet en rapporteert, maar bezorgt geen alert. Dat gat is een keuze met kosten die niet zijn
gemeten.

### Back-up en herstel (hoort bij deze post)

| post | waarde | zekerheid |
|---|---|---|
| bestemming | Google Cloud Storage, `gs://vibe-energy-intel-backups` | GEMETEN — `intelligence/docs/PRODUCTIE.md` r26-32 |
| dumps aanwezig | 11, nieuwste 974 kB en 1,1 uur oud | GEMETEN |
| retentie bucket | 35 dagen live, 7 dagen niet-actueel | GEMETEN (het beleid; de naleving staat als niet-verifieerbaar vermeld) |
| RPO / RTO | 24 uur / 1 uur | GEMETEN — `RUNBOOK.md` r124-131 |
| restorebewijs | **PASS, 10/10 controles**, restore in 2.979 ms op de echte productieback-up | GEMETEN |
| per maand dagelijks | **27,9 MB** | afgeleid |
| **tarief opslag/verkeer** | **LEEG** | **NIET GEMETEN** |

**Dit is de back-up van het intelligence-subsysteem, niet van het rapportageplatform.** Dat laatste
heeft geen database en geen back-upketen — zijn artefacten vervallen na zeven dagen, en dat is het
bewaarbeleid en niet een gat. Wat wél een gat is: `RUNBOOK.md` r188-195 meldt dat Railway's eigen
back-upschema's een **Pro-workspace** vereisen (`"Manual backups and backup schedules are only available
for Pro workspaces"`) terwijl het plan op `hobby` staat. **Het prijsverschil hobby → Pro staat niet in
de repository en is hier dus niet ingevuld.** Dat is het enige concrete plan- en kostenbesluit dat uit
deze meting volgt.

---

## 13. Onderhoud

| post | waarde | zekerheid |
|---|---|---|
| regressiesuite | **2.837 tests in 133.773 ms** | GEMETEN — `uitvoer/oplevering-ronde3-metingen/suite.txt` r3784, r3791, gedraaid 2026-12-02T23:39:02Z |
| mutatieacceptatie | 44 m 34 s totaal | GEMETEN — `scripts/qa/mutatie-aanvullingen.mjs` r179-180 |
| **menselijke onderhoudslast** | **LEEG** | **NIET GEMETEN** |
| **uurtarief** | **LEEG** | **NIET GEMETEN** — `montage_uurtarief_intern` staat op `ONTBREEKT` met `zichtbaarheid: INTERN`; §5 verbiedt publicatie van interne prijzen |

**De dominante post is niet gemeten, en dat is de belangrijkste regel in dit document.**
`docs/implementatie-fase0/fase1-specificatie.md` r145 zegt het zelf: *"zolang `automatisch=false` is
elke aanvraag handwerk. Dit is de post die fase 1 moet wegnemen, niet de techniek."* En r147: *"Bij 100
aanvragen per maand is de techniek vrijwel gratis en is de mens de kostenpost."*

Alle getallen in dit document samen — 5,6 rekenuren, 1,4 GB schijf en 50.000 gratis verzoeken bij
10.000 rapportages per maand — zijn klein naast één post waarvan niemand de uren heeft gemeten.
`docs/autonoom/backlog.mjs` r375 zet taak QA-04 daarom op `TODO` met precies deze acceptatie: *"gemeten
doorlooptijd, geheugengebruik en kosten per rapportage; geen belastingtest op externe bronnen"*.

---

## 14. Samenvatting van wat leeg bleef, en waarom

| post | reden dat er geen getal staat |
|---|---|
| hosting per maand | hostingvorm en plan zijn gemeten, het tarief staat nergens in de repository |
| e-mail per bericht | verzendweg en grenzen zijn gemeten, het tarief staat nergens |
| CRM per maand | geen leverancier gekozen; §5 verbiedt live records, dus er is geen verbruik |
| monitoring per maand | eigen code, geen abonnement; externe alertbezorging is niet gekozen |
| database per maand | **de component bestaat niet** — de persistentie is het bestandssysteem |
| onderhoud per uur | interne prijs, staat op `ONTBREEKT` en mag van §5 niet worden gepubliceerd |
| SEO-herbouw in seconden | geen script legt zijn duur vast; in deze sessie niet gedraaid omdat `genereer.mjs` gecommitte HTML schrijft en andere sessies in deze werkboom werken |
| menselijke verificatie in uren | niet gemeten; staat als `TODO` in de backlog en is volgens de fasespecificatie de dominante post |
| schaalgrens bij 10.000/maand | ligt bij de externe bronnen, en hun snelheidsgrenzen staan niet in deze repository |
| hobby → Pro bij Railway | het prijsverschil staat niet in de repository |

---

## 15. Hoe dit model wordt herrekend

```
node scripts/sync/kostenmodel.mjs          # de tabellen hierboven
node scripts/sync/kostenmodel.mjs --json   # invoer, model en telling als één document
node --test scripts/sync/test/kostenmodel.test.mjs
```

De toets pint vier dingen vast die anders stil verschuiven: dat de rekenlast lineair is, dat de
schijfbehoefte met de bewaartermijn meebeweegt, dat **elke** post in euro's op `NIET_GEMETEN` staat met
een reden, en dat `invoer()` een waarde zonder herkomst weigert. Dat laatste is de poort: zonder haar
kan een verzonnen tarief er ongemerkt in.
