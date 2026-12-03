# Review 15 — GEO (Generative Engine Optimization)

Onafhankelijke review volgens §66. Gebied: §21–§28, met de nadruk op §25.
Werkboom `<repo>`, branch
`impl/fase1-rapportengine-20261129`, SHA `4f36797c14d3c2f24696506b06b77ad11b599245`,
werkboom schoon (`git status --porcelain` gaf niets).
Alle proefscripts staan in een eigen `mktemp -d`
(`/var/folders/s6/m5yjf1fs5k5_jr3dhxkhms0r0000gn/T/tmp.7ZLW1Sxt5V`); in de repo is
niets geschreven behalve dit bestand. Geen enkel verzoek naar buiten.

---

## Wat ik heb gemeten

### 1 · De JSON-LD-set van de site, geldigheid en knooptelling

Eigen validator over alle HTML buiten `uitvoer/`, `docs/`, `intelligence/`,
`scripts/`, `node_modules/`:

```
PAGINAS_MET_JSONLD=431
BLOKKEN=431
KAPOTTE_BLOKKEN=0
--- TOPNIVEAU @type-telling ---
431	Organization
431	WebSite
431	WebPage
430	BreadcrumbList
374	Service
349	AdministrativeArea
46	FAQPage
17	TechArticle
--- VERWIJZINGEN NAAR NIET-GEDEFINIEERDE @id ---
DANGLING_TOTAAL=0
```

Dekking:

```
=== site-HTML (excl uitvoer/docs/intelligence/scripts/node_modules) ===
     450
=== daarvan met ld+json ===
     431
=== ZONDER ld+json ===
./404.html
./aanvraag/index.html
./beheer/index.html
./capaciteit-als-dienst.html
./energie-als-vastgoedopbrengst.html
./energiehandel-flexmarkten.html
./energielabel-verhogen.html
./exploitatie-zonder-investering.html
./laadplein-zonder-verzwaring.html
./netcongestie-check.html
./netcongestie-oplossen.html
./oplossing-energielabel.html
./oplossing-exploitatie.html
./oplossing-laadplein.html
./oplossing-netcongestie.html
./oplossing-paris-proof.html
./oplossing-subsidies.html
./systeem-ems.html
./waarom-vibe.html
```

Register:

```
register-routes: 4701 {"INDEX":431,"NOINDEX":17,"PENDING":4253}
INDEX: 431
pagina MET JSON-LD maar NIET als INDEX in het register: 0
```

Per pagina, niet gepoold over de site:

```
WEBPAGE_ZONDER_dateModified=35
  algemene-voorwaarden.html
  contact.html
  cookiebeleid.html
  energy-hubs.html
  index.html
  industrie-logistiek.html
  industrie-recreatie.html
  industrie-residentieel.html
  industrie-vastgoed.html
  industrie-vve.html
  microgrids.html
  nieuws.html
  over-ons.html
  privacy.html
  project-arnhem-60.html
  project-bart-crumstraat.html
  project-burchtstraat.html
  project-dormio-medemblik.html
  project-formupgrade.html
  project-hazenweg-61.html
  project-hedin-alkmaar.html
  project-hedin-amsterdam.html
  project-ketsheuvel.html
  project-kwakkenbergflat.html
  project-nieuw-schoonoord.html
  project-piersonstraat.html
  project-purmerend.html
  project-ratio-16.html
  project-schouwburgring.html
  project-van-beethovenstraat.html
  projecten.html
  systeem-energieopslag.html
  systeem-laadpalen.html
  systeem-zonnepanelen.html
  vibe-control.html
PAGINA_ZONDER_BreadcrumbList=1
  index.html
DANGLING_@id_BINNEN_EEN_PAGINA=0
CANONICAL_vs_LD_URL_VERSCHIL=0
```

### 2 · Verboden knopen en FAQ-zichtbaarheid

Gezocht over de hele site op `AggregateRating`, `Review`, `Offer`, `Rating`:
nul treffers (zie de `@type`-telling hierboven, die alle voorkomende typen bevat).

FAQ-tekst tegen de gerenderde pagina, met volledige stringvergelijking na
HTML-strippen en normalisatie van typografische aanhalingstekens:

```
FAQPAGE_KNOPEN=46
VRAGEN_TOTAAL=265
VRAAG_NIET_ZICHTBAAR=0
ANTWOORD_NIET_ZICHTBAAR=0
```

### 3 · De Organization-knoop, over de hele site vergeleken

```
430 pagina's  velden=[@id,@type,address,areaServed,email,legalName,logo,name,telephone,url,vatID]
   bv. algemene-voorwaarden.html, contact.html, cookiebeleid.html, energieadvies.html
1 pagina's  velden=[@id,@type,address,email,logo,name,telephone,url,vatID]
   bv. index.html
```

`index.html` regel 34, ruw:

```
{"@type":"Organization","@id":"https://www.vibeenergy.nl/#org","name":"Vibe Energy","url":"https://www.vibeenergy.nl/","logo":"...","email":"info@vibeenergy.nl","telephone":"+31850600489","vatID":"NL865924910B01","address":{...}}
...
{"@type":"WebPage","@id":"https://www.vibeenergy.nl/#webpage","url":"https://www.vibeenergy.nl/","name":"Vibe Energy — lokale energie-infrastructuur achter de meter","isPartOf":{"@id":"https://www.vibeenergy.nl/#website"},"inLanguage":"nl-NL"}
```

Terwijl `index.html` wél een zichtbare meta description heeft:

```
<meta name="description" content="Vibe Energy ontwerpt, bouwt en beheert lokale energie-infrastructuur achter de meter. Batterijopslag, zonne-energie en laadinfrastructuur als één gestuurd systeem — binnen uw bestaande aansluiting."
```

Entiteitssleutels:

```
=== citation/isBasedOn/sameAs/subjectOf in site-JSON-LD ===
 396 dateModified
 349 identifier
```

(0× `citation`, 0× `sameAs`, 0× `isBasedOn`, 0× `subjectOf` op 431 pagina's.)

```
pagina met KvK 92191487 in de JSON-LD: 0
pagina met KvK 92191487 ergens in de HTML: 3
```

### 4 · `Service.areaServed` tegen het bewezen lokale werk

```
SERVICE_AREASERVED_LOKAAL=349
SERVICE_AREASERVED_NEDERLAND=25
PAGINA_ZONDER_SERVICE=57
```

Bewijsbestand:

```
projecten_totaal: 16 gemeenten_met_project: 11
per_gemeente sleutels: 11
0226, 0363, 0361, 0420, 0439, 0268, 0202, 0274, 0275, 0855, 0164
gemeenten in geo: 342
```

Kruising van de JSON-LD-claim met dat bewijs, plus de zichtbare zin op dezelfde
pagina:

```
gemeentepagina's bestaand=337  zonder pagina=5
Service.areaServed = de GEMEENTE, MET bewezen project daar : 11
Service.areaServed = de GEMEENTE, ZONDER bewezen project daar: 326
  regios/groningen/groningen  areaServed="Groningen"
     zichtbaar: Werk van Vibe Energy in Groningen In Groningen heeft Vibe Energy nog geen project opgeleverd .
  regios/flevoland/almere  areaServed="Almere"
     zichtbaar: Werk van Vibe Energy in Almere In Almere heeft Vibe Energy nog geen project opgeleverd .
  regios/groningen/stadskanaal  areaServed="Stadskanaal"
     zichtbaar: Werk van Vibe Energy in Stadskanaal In Stadskanaal heeft Vibe Energy nog geen project opgeleverd .
```

### 5 · Capaciteitskaart: staat er een geweigerd gegeven in de JSON-LD?

Met de gegevensvormen uit `scripts/release/releasebranch.mjs:221-234`
(`MIDDENSPANNING_RNB` / `HOOGSPANNING_TENNET`, en een postcode binnen 80 tekens
van `BEPERKT|VOL|GEEN_RUIMTE`), uitsluitend op de JSON-LD-blokken:

```
=== 1. congestie-/capaciteitstermen IN de JSON-LD van de site ===
JSON-LD-blokken doorzocht: 431
treffers: 27
  kennis/batterij-dimensioneren.html :: vol
  kennis/batterijdegradatie.html :: vol
  kennis/energiehandel-en-flexibiliteit.html :: congestiegebied
  kennis/energieprestatie-meten.html :: vol
  kennis/load-balancing.html :: vol
  kennis/netaansluiting-aanvragen.html :: congestiegebied
  kennis/netcongestie-uitgelegd.html :: congestiegebied
  kennis/terugleverbeperking.html :: beperkt
  kennis/transportvermogen-versus-aansluitwaarde.html :: congestiegebied
  netcongestie.html :: congestiegebied

=== 2. postcode+stand in JSON-LD ===
treffers: 0
```

Alle 27 treffers zijn Nederlandse woorden in lopende tekst (`vol`, `beperkt`,
`congestiegebied`), geen netvlak en geen gebiedsstand. **Geen bevinding.**

### 6 · Citeerbaarheid van de directe antwoorden

```
DIRECT_ANTWOORD_BLOKKEN=396
MET_EEN_GETAL=353
MET_GETAL_ZONDER_BRONREGEL=4
MET_GETAL_ZONDER_JAARTAL=2
--- voorbeelden zonder bronregel ---
  kennis/netaansluiting-aanvragen.html
  regios.html
  subsidies.html
  toepassingen/geen-extra-transportvermogen.html
```

### 7 · Getallen in de JSON-LD zelf

```
WEBPAGE_DESCRIPTION_MET_GETAL=344
DAARVAN_ZONDER_JAARTAL=343
FAQ_ANTWOORDEN_MET_GETAL=14
DAARVAN_ZONDER_JAAR_EN_ZONDER_BRON=6
  verduurzaming-bedrijfspanden.html
    V: Bij verhuur: is de eigenaar of de huurder aan zet?
    A: ... vanaf 50.000 kWh elektriciteit of 25.000 m³ aardgas of equivalent per jaar moeten maatregelen met een terugverdientijd van vijf jaar of minder worden genomen ...
  verduurzaming-bedrijfspanden.html
    V: Is Paris Proof hetzelfde als een goed energielabel?
    A: ... voor een kantoor is dat niveau 70 kWh per m² per jaar ...
```

Het inhoudsbestand van diezelfde pagina:

```
sleutels: route, type, titel, beschrijving, og_titel, h1, lead, data_pagina, kruimels, kruimel_label, gewijzigd, dienst_naam, acties, direct_antwoord, secties, faq_kop, faq, verwant, conversie, claims
FAQ-item sleutels: vraag, antwoord
aantal claims: 7  aantal faq: 6
=== claims (eerste 3) ===
{ "tekst": "...", "bron": "Energielabel C kantoren, Rijksdienst voor Ondernemend Nederland",
  "bron_url": "https://www.rvo.nl/onderwerpen/energielabel-c-kantoren", "bron_datum": "2026-10-10" }
```

### 8 · De poort van mijn gebied, volledig gedraaid (read-only; `audit.mjs` bevat geen `writeFileSync`/`mkdirSync`)

```
6  Structured data                                   PASS     431 van 431 pagina's met JSON-LD
10 Ongedekte en verboden claims                      PASS     1 bevindingen, waarvan 0 nieuw en blokkerend
...
EINDOORDEEL POORT = PASS

### 10 Ongedekte en verboden claims — PASS met opmerkingen
  · project-hedin-alkmaar: verboden claim "645 kWh" [stond er al vóór deze release]
```

Alle 19 poorten PASS.

### 9 · Proef: wat poort 6 en poort 10 níét zien

Letterlijke replica van `scripts/seo/audit.mjs:441-449` op een eigen proefpagina
in mijn tijdelijke map (zichtbare vraag, antwoord uitsluitend in de JSON-LD):

```
POORT 6 op de proefpagina -> PASS
Het JSON-LD-antwoord dat poort 6 NIET heeft gezien:
   "Gemiddeld 42% op de energierekening, met een terugverdientijd van 3,1 jaar."
Zichtbare pagina zegt alleen: "Dat hangt af van uw profiel. Wij rekenen het per pand door."
```

Letterlijke replica van poort 10 (`audit.mjs:622-633`) met verboden claims in de
JSON-LD:

```
poort 10 leest alleen <main>; gevonden verboden claims: GEEN -> PASS
terwijl de JSON-LD draagt: "98% uptime, Tier-1 cellen, 645 kWh standaardunit."
```

Reden, gemeten in de bron: `mainVan()` op regel 100-102 pakt alleen `<main>` (de
JSON-LD staat in `<head>`), en `tekstVan()` op regel 104-110 begint met
`.replace(/<script[\s\S]*?<\/script>/gi, ' ')`. Poort 17 (regel 1299-1307) doet
hetzelfde. Geen poort leest de inhoud van de JSON-LD.

### 10 · Het bronregel-gat van poort 10, met de eigen regex van de poort

`audit.mjs:650` beperkt de lus tot `soort === 'regio' || subsoort === 'nieuws'`.
Ik heb dezelfde sectielus met `CIJFER_NIEUWS` over de nationale pagina's gedraaid:

```
INDEX totaal=431  nationaal=81  regio=350
NATIONALE pagina met een sectie: getal met eenheid, GEEN data-bron (buiten poort 10): 54 pagina's
REGIO-pagina: getal met eenheid dat CIJFER_REGIO niet ziet, GEEN data-bron: 0 pagina's
```

Strenger gemeten — geen énkele bronregel in heel `<main>`:

```
nationale INDEX-pagina's met een getal-met-eenheid: 57
  daarvan ZONDER ENIGE data-bron in <main>: 30
    (home)
    energy-hubs
    industrie-logistiek
    industrie-recreatie
    industrie-vastgoed
    kennis/batterij-dimensioneren
    kennis/batterijdegradatie
    kennis/ems-energiemanagementsysteem
    kennis/energiehandel-en-flexibiliteit
    kennis/energieprestatie-meten
    kennis/kw-versus-kwh
    kennis/laadinfrastructuur-dimensioneren
    microgrids
    project-bart-crumstraat
    project-dormio-medemblik
    project-formupgrade
    project-hazenweg-61
    project-hedin-alkmaar
    project-hedin-amsterdam
    project-kwakkenbergflat
    project-purmerend
    project-ratio-16
    projecten
    systeem-energieopslag
    systeem-laadpalen
    systeem-zonnepanelen
    toepassingen/batterij-slim-inzetten
    toepassingen/processen-sturen-met-ems
    toepassingen/terugleverbeperking
    vibe-control
  met minstens één data-bron elders op de pagina: 27
```

### 11 · `robots.txt`, gemeten, niet overgenomen uit een document

```
=== robots.txt: regels en bytes ===
      18     687 robots.txt
=== user-agentgroepen in robots.txt ===
1
User-agent: *
=== Content-Signal in robots.txt? ===
0
=== llms.txt / ai.txt / .well-known ergens in de uitgeleverde set? ===
(einde)
```

Volledige inhoud (`robots.txt:1-18`): `User-agent: *` / `Allow: /` /
`Disallow: /data/ /scripts/ /docs/ /api/ /intelligence/` /
`Sitemap: https://www.vibeenergy.nl/sitemap.xml`.

Sitemap tegen de Disallow-regels:

```
=== sitemap-URLs die onder een Disallow vallen ===
(einde)
```

De hostingconfiguratie (`railpack.json`):

```
"exclude": [".github", ".github/**", ".gitignore", "api", "api/**", "beheer",
 "beheer/**", "data", "data/**", "docs", "docs/**", "intelligence",
 "intelligence/**", "package-lock.json", "package.json", "railpack.json",
 "scripts", "scripts/**", "uitvoer", "uitvoer/**"]
```

```
uitvoer in git?  COUNT: 503
docs in git?     81
```

### 12 · De authority-producten (§26–§28) en hun JSON-LD

```
=== authority html-telling ===
     456
=== met ld+json ===
     455
BLOKKEN=455 KAPOT=0
--- velden ---
455	Dataset.@context
455	Dataset.@type
455	Dataset.citation
455	Dataset.creator
455	Dataset.dateModified
455	Dataset.description
455	Dataset.inLanguage
455	Dataset.name
455	Dataset.temporalCoverage
--- license-waarden ---
(leeg)
--- url-vormen ---
(leeg)
```

Een volledig blok:

```json
{"@context":"https://schema.org","@type":"Dataset",
 "name":"Enexis — Op netbeheerder — Gemeentelijke energieprofielen",
 "description":"130 onderdelen van Gemeentelijke energieprofielen met netbeheerder = Enexis.",
 "inLanguage":"nl","dateModified":"2026-12-03","temporalCoverage":"2026-12-03",
 "creator":{"@type":"Organization","name":"Vibe Energy"},
 "citation":["pdok_bag_wfs","cbs","ibis","cbs_gebiedsindelingen","netbeheerder_register"]}
```

De zichtbare bronregel op diezelfde pagina:

```
Basisregistratie Adressen en Gebouwen (BAG), Kadaster · CBS, CC BY 4.0 ·
IBIS Bedrijventerreinen, Interprovinciaal Overleg · CBS Gebiedsindelingen — CC BY 4.0 ·
Netbeheergebieden: Stichting Mijnaansluiting.nl. Gemeentegrenzen: CBS Gebiedsindelingen, CC BY 4.0.
```

Natelling van de bewering "130 onderdelen":

```
ul#0: 130 li
ul#1: 2 li
```

Klopt. Robots-meta op die pagina's:

```
<meta name="robots" content="noindex, nofollow, noarchive">
```

### 13 · Toetsdekking van de structured-datalaag

```
=== toetsen die schema.mjs of JSON-LD raken ===
scripts/seo/test/commerciele-intentie.test.mjs
scripts/rapport/test/integratiebeheer.test.mjs
```

De enige treffer in `commerciele-intentie.test.mjs` is regel 56, waar een
JSON-LD-blok als dragertje voor een `dateModified` in een fixture wordt gebruikt.
Er is geen toetsbestand voor `scripts/seo/lib/schema.mjs`.

De toets die het requirementsregister aan GEO-01 hangt:

```
=== naspeurbaarheid ===
✔ elke gebruikte sleutel van een drempelconstante bestaat werkelijk
✔ geen enkele poortreden van geen enkele kandidaat bevat undefined of NaN
✔ de weigering van P6 noemt de LEGE BAND en niet meer de factor twee
✔ alle zes bandwaarden van PILOTDREMPEL worden door kalibratie.mjs nagerekend
✔ de dekkingsdrempel blijft onder de dekkingsband van de weerlegde as
ℹ tests 5 ℹ pass 5 ℹ fail 0
```

### 14 · De ontsnapping in `graaf()`, want niets toetst haar

```
bevat letterlijk "</script>":  false
bevat "<\/script>"           :  true
bevat letterlijk U+2028      :  false
bevat " "               :  true
terug-parsebaar              :  true
naam na parse gelijk aan invoer: true
```

De ontsnapping werkt. **Geen bevinding** — alleen ongetoetst (zie B11).

### 15 · Statusvelden in het requirementsregister

```
AUTH-01: 2 status-sleutels -> r334 STATUS.GEDEELTELIJK | r336 'LOKAAL_OPERATIONEEL'
AUTH-02: 2 status-sleutels -> r345 STATUS.NIET_AFGEROND | r346 'LOKAAL_OPERATIONEEL'
AUTH-03: 2 status-sleutels -> r356 STATUS.NIET_AFGEROND | r357 'EXTERN_GEBLOKKEERD'
(en zo nog 18 requirements)

=== effectieve status na JS-evaluatie (dubbele sleutel: laatste wint) ===
SEO-01 => LOKAAL_OPERATIONEEL
SEO-02 => LOKAAL_OPERATIONEEL
SEO-03 => GEDEELTELIJK
SEO-04 => GEDEELTELIJK
GEO-01 => GEDEELTELIJK
AUTH-01 => LOKAAL_OPERATIONEEL
AUTH-02 => LOKAAL_OPERATIONEEL
AUTH-03 => EXTERN_GEBLOKKEERD
```

---

## Bevindingen

### B1 · KRITIEK · `scripts/seo/genereer.mjs:1148-1152` (en `:705-709`) — 326 gemeentepagina's laten de JSON-LD een dienstgebied claimen dat de zichtbare pagina ontkent · GECONFIRMEERD

`dienst(paginaUrl, { …, gebied: { '@type': 'AdministrativeArea', name: g.naam } })`
wordt onvoorwaardelijk meegegeven. De beschrijving van die pagina staat wél onder
een `heeftWerk`-voorwaarde (regel 1125-1131), het dienstgebied niet.

Gemeten: 349 van de 374 `Service`-knopen dragen een gemeente of provincie als
`areaServed`; van de 337 gemeentepagina's heeft **11** een opgeleverd project in
die gemeente en **326** niet. Op die 326 pagina's staat zichtbaar *"In
Stadskanaal heeft Vibe Energy nog geen project opgeleverd."* terwijl de JSON-LD
van dezelfde pagina een `Service` met `provider: #org` en
`areaServed: {AdministrativeArea, name: "Stadskanaal"}` draagt, naast een
`AdministrativeArea` met `GeoCoordinates` van die gemeente.

`scripts/seo/lib/schema.mjs:9-11` schrijft letterlijk de regel die hier wordt
gebroken: *"geen areaServed met 342 gemeenten — Vibe bedient niet aantoonbaar elke
gemeente. areaServed staat op Nederland, en alleen een regionale pagina met
bewezen lokaal werk noemt het gebied."* De code doet precies wat die kop afwijst.

Poort 3 (`audit.mjs:233-294`) dekt dit niet: zij laat een gemeentehub toe op
CBS-vestigingen, een IBIS-bedrijventerrein en een bedrijfstakprofiel. Dat is
bewijs dat er *bedrijvigheid* is, niet dat Vibe daar *levert*. Poort 6
(`audit.mjs:420-459`) kijkt alleen naar knooptypen en FAQ-zichtbaarheid en raakt
`areaServed` nergens.

**Faalscenario.** Een antwoordmachine krijgt "wie levert batterijopslag in
Stadskanaal?". Zij leest de `Service`-knoop met `areaServed: Stadskanaal`, de
`GeoCoordinates` en `provider: Vibe Energy` en antwoordt: "Vibe Energy levert
batterijopslag in Stadskanaal." De pagina waarop die bewering staat ontkent haar
in de eerste alinea. 326 keer dezelfde tegenspraak tussen de machineleesbare en
de zichtbare laag, in één patroon over één gemeenteraster — dat is de vorm die
een zoeksysteem als misleidende structured data en als doorway-raster aanmerkt,
en één handhavingsactie raakt dan niet 326 pagina's maar de hele host.

### B2 · KRITIEK · `scripts/seo/audit.mjs:100-110`, `:444`, `:626`, `:1299-1307` — geen enkele claimpoort leest de JSON-LD; poort 6 toetst alleen de FAQ-vraag en nooit het antwoord · GECONFIRMEERD (met proef)

Drie gemeten feiten die samen één gat vormen:

1. `mainVan()` (regel 100-102) levert alleen `<main>`; de JSON-LD staat in
   `<head>`.
2. `tekstVan()` (regel 104-110) begint met
   `.replace(/<script[\s\S]*?<\/script>/gi, ' ')` — zelfs JSON-LD *binnen*
   `<main>` zou onzichtbaar zijn.
3. Poort 6 is de enige poort die de JSON-LD parseert, en haar FAQ-controle
   (regel 441-449) itereert `faq.mainEntity` en toetst uitsluitend `q.name`, op
   de eerste 30 tekens. `q.acceptedAnswer.text` wordt nooit aangeraakt.

Mijn proef met de letterlijke poortcode gaf `PASS` op een pagina waarvan het
JSON-LD-antwoord luidt *"Gemiddeld 42% op de energierekening, met een
terugverdientijd van 3,1 jaar"* terwijl de zichtbare pagina alleen zegt *"Dat
hangt af van uw profiel."* Een tweede proef met poort 10's eigen
`VERBODEN`-lijst gaf `PASS` op een JSON-LD met *"98% uptime, Tier-1 cellen, 645
kWh standaardunit"* — drie items die op die lijst staan (`audit.mjs:600-602`,
`:613`).

Het hele waarheidsapparaat van dit project — poort 10 (verboden en ongedekte
claims), poort 17 (telling tegen opsomming), poort 19 (belofte tegen
productregister) — werkt op `<main>`. De laag die een generatief systeem als
eerste en soms als enige leest, is de enige laag zonder claimpoort.

**Faalscenario.** Eén redactionele of generatorwijziging zet een verzonnen
percentage of een terugverdientijd in een `acceptedAnswer`, een
`WebPage.description` of een `Service.description`. Alle 19 poorten blijven
groen, de release gaat door, en een antwoordmachine citeert "Vibe Energy:
gemiddeld 42% besparing, terugverdientijd 3,1 jaar" zonder dat die tekst ooit op
een pagina heeft gestaan. Dit is óók de enige route waarlangs een
Capaciteitskaart-gebiedsstand ongemerkt in een openbaar artefact kan komen:
`releasebranch.mjs` controle 3 zoekt op gegevensvormen in tekstbestanden, maar
niets kruist de JSON-LD tegen `PER_GEBRUIKSVORM.SEO_PAGINA`.

### B3 · HOOG · `scripts/seo/audit.mjs:650` — de bronregel-eis slaat 81 nationale pagina's over; 30 daarvan dragen een getal met eenheid zonder énige bronregel · GECONFIRMEERD

De lus die eist dat elke sectie met een cijfer een zichtbare bronregel heeft,
loopt over `indexRoutes.filter((x) => x.soort === 'regio' || x.subsoort ===
'nieuws')`. De 81 nationale INDEX-pagina's — `kennis/*`, `toepassingen/*`,
`systeem-*`, de projectpagina's, de home — vallen erbuiten.

Met de eigen `CIJFER_NIEUWS`-regex van de poort: 54 van 81 nationale pagina's
hebben minstens één sectie met een getal-met-eenheid en geen `data-bron`. Strenger
gemeten, zonder énige bronregel in heel `<main>`: **30** pagina's, waaronder de
homepage, `kennis/batterij-dimensioneren`, `kennis/energieprestatie-meten`,
`kennis/kw-versus-kwh`, `toepassingen/terugleverbeperking` en negen
projectpagina's.

Het commentaar van de poort zelf (regel 638-646) noemt de grond: *"een
nieuwsbericht is juist de plek waar een los getal het meeste schade doet, want
het reist als citaat verder"*. Die grond geldt onverkort voor een kennispagina,
en een kennispagina is bovendien wat een antwoordmachine aanhaalt bij een
hoe-werkt-het-vraag.

**Faalscenario.** Een AI-overzicht haalt uit
`toepassingen/terugleverbeperking.html` het fragment *"ligt de grens op 50 kW …
dan is er 60 kW aan vermogen nodig en 180 kWh aan bruikbare capaciteit"*. In de
pagina staat ervoor "Een rekenvoorbeeld, geen uitkomst van een bestaande
locatie"; in het citaat staat dat niet, en geen bronregel in de sectie dwingt het
voorbehoud mee te reizen. Het getal wordt dan een technische norm die Vibe heet
te hebben gesteld. §25 vraagt expliciet "bronvermeldingen" en
"actualiteitsdatums"; op die 30 pagina's is geen van beide aanwezig.

### B4 · HOOG · `scripts/seo/lib/schema.mjs:96-108` — `faq()` kan geen bron en geen datum dragen; 265 FAQ-antwoorden reizen bronloos in de machinelaag · GECONFIRMEERD

`faq()` accepteert `[{vraag, antwoord}]` en emitteert `Question` +
`acceptedAnswer`. Er is geen parameter voor een bron, en het inhoudsschema
bevestigt dat: de FAQ-items in `data/inhoud/oplossing/verduurzaming-bedrijfspanden.json`
hebben precies twee sleutels, `vraag` en `antwoord`, terwijl datzelfde bestand een
`claims`-register draagt met `bron`, `bron_url` en `bron_datum` per bewering.

`directAntwoord()` in `scripts/seo/lib/sjabloon.mjs:777-800` doet het wél goed en
legt de reden erbij vast: *"Het directe antwoord is de alinea die een
antwoordmachine letterlijk overneemt. Staat er een cijfer in, dan moet de bron
MEE — anders reist het getal los van zijn herkomst de wereld in."* Precies die
regel wordt in de JSON-LD-laag niet toegepast.

Gemeten: 265 FAQ-vragen over 46 `FAQPage`-knopen; 14 antwoorden dragen een
getal, 6 daarvan zonder jaartal én zonder bronwoord. Daaronder normatieve
drempels: *"vanaf 50.000 kWh elektriciteit of 25.000 m³ aardgas … maatregelen met
een terugverdientijd van vijf jaar of minder"* en *"voor een kantoor is dat niveau
70 kWh per m² per jaar"*. Op 431 pagina's komt `citation` nul keer voor.

**Faalscenario.** Een antwoordmachine pakt de `FAQPage` — het rijkste, best
gestructureerde brok op de pagina — en citeert: *"Volgens Vibe Energy geldt de
energiebesparingsplicht vanaf 50.000 kWh."* Zonder jaartal en zonder de
RVO-verwijzing die in `claims` wél naast dezelfde bewering staat. Verandert de
drempel of de regeling, dan staat er een onjuiste wettelijke bewering op naam van
Vibe, met Vibe als enige herkomst in de keten.

### B5 · HOOG · `scripts/authority/producten/render.mjs:139` — `citation` draagt interne registersleutels en spreekt daarmee de zichtbare bronregel tegen · GECONFIRMEERD

`citation: (product?.uitgifte?.posten || []).map((p) => p.sleutel)` levert op alle
455 productpagina's `["pdok_bag_wfs","cbs","ibis","cbs_gebiedsindelingen","netbeheerder_register"]`.
De zichtbare bronregel op dezelfde pagina noemt de uitgevers en hun licenties:
*"Basisregistratie Adressen en Gebouwen (BAG), Kadaster · CBS, CC BY 4.0 · IBIS
Bedrijventerreinen, Interprovinciaal Overleg · CBS Gebiedsindelingen — CC BY 4.0
· Netbeheergebieden: Stichting Mijnaansluiting.nl."*

Het project kan dit wél: `nieuwsartikel()` in `schema.mjs:168-175` bouwt
`citation` als `{'@type':'CreativeWork', name, url, dateAccessed}` en legt in
regel 144-147 uit waarom — *"een antwoordmachine die de JSON-LD leest en de HTML
overslaat, ziet zo nog steeds waar het feit vandaan komt."* De
authority-renderer, de laag die §28 "citeerbare onderzoeksresultaten" moet
leveren, is daar onder gezakt. Daarnaast dragen de `Dataset`-knopen geen `url`,
geen `@id` en geen `identifier`, en is de `creator` een losse `Organization`
zonder `@id` naar `#org` — de entiteitsrelatie die §25 vraagt, ontbreekt.

Verzachtend en gemeten: de pagina's dragen
`<meta name="robots" content="noindex, nofollow, noarchive">` en `railpack.json`
sluit `uitvoer` en `uitvoer/**` uit, dus dit is nu niet openbaar.

**Faalscenario.** Op het moment dat §27/§28 publiceert — de enige reden dat deze
455 pagina's bestaan — citeert een antwoordmachine: *"Volgens Vibe Energy
(bron: pdok_bag_wfs) heeft gemeente X 11.241.441 panden."* De bronattributie is
dan een interne sleutel die buiten deze repo niets betekent, de CC BY 4.0-plicht
tot naamsvermelding is in de machineleesbare laag niet nagekomen, en het product
is onciteerbaar in precies de omgeving waarvoor het is gemaakt.

### B6 · MIDDEL · `scripts/authority/producten/render.mjs:137` — `temporalCoverage` is de renderdatum, niet de periode die de gegevens dekken · GECONFIRMEERD

`temporalCoverage: peildatum` naast `dateModified: peildatum`, beide
`"2026-12-03"` op alle 455 pagina's. `temporalCoverage` betekent de periode
waarover de dataset uitspraken doet; hier is het de dag waarop het bestand is
weggeschreven. De zichtbare pagina noemt het wél correct: "Peildatum 2026-12-03".

**Faalscenario.** Een antwoordmachine of datacatalogus leest
`temporalCoverage: 2026-12-03` en presenteert de BAG-, CBS- en IBIS-afgeleiden
als een momentopname van 3 december 2026. De onderliggende registraties hebben
hun eigen peiljaren; het product belooft een actualiteit die het niet heeft, en
een lezer die op die datum vertrouwt vergelijkt appels met peren.

### B7 · MIDDEL · `index.html:34` — de homepage draagt een bevroren, afwijkende `Organization` onder hetzelfde `@id`, en een `WebPage` zonder `description` en zonder kruimelpad · GECONFIRMEERD

430 pagina's dragen `Organization#org` met `legalName` en `areaServed`;
`index.html` draagt onder hetzélfde `@id` een variant zonder beide. De
`WebPage`-knoop van de homepage heeft geen `description` (terwijl de meta
description er staat), geen `breadcrumb` en geen `dateModified`, en de homepage is
de enige van de 431 pagina's zonder `BreadcrumbList`.

Oorzaak, gemeten: `scripts/seo/herstel-bestaand.mjs:268` voegt het blok alleen toe
`if (!heeftLd)`. `index.html` had al JSON-LD uit een vorige generatie en is dus
nooit bijgewerkt.

**Faalscenario.** Een systeem dat de entiteit "Vibe Energy" opbouwt, volgt elke
`url` en elke `publisher`-verwijzing naar `https://www.vibeenergy.nl/` — de
homepage. Daar vindt het de armste versie van de knoop: geen rechtsvorm, geen
dienstgebied. De 430 rijkere kopieën en de ene arme hebben hetzelfde `@id`, dus
het systeem moet kiezen welke beschrijving van dezelfde entiteit waar is, en de
canonieke bron is de verkeerde. Het eindresultaat is dat "Vibe Energy B.V." en
"Nederland" uit het entiteitsprofiel verdwijnen.

### B8 · MIDDEL · `scripts/seo/herstel-bestaand.mjs:262` — 35 pagina's zonder `dateModified`, waaronder alle 16 projectpagina's en de homepage · GECONFIRMEERD

`webpagina({ …, gewijzigd: null })` — bewust `null` voor de hele bestaande set.
Gemeten: 35 `WebPage`-knopen zonder `dateModified`, waaronder de 16
projectpagina's, `index.html`, `projecten.html`, de drie `systeem-*`-pagina's en
de vijf `industrie-*`-pagina's. §25 vraagt expliciet "Actualiteitsdatums".

**Faalscenario.** De projectpagina's zijn de "praktijkvoorbeelden" van §25 en het
enige harde bewijs dat Vibe echt bouwt. Een antwoordmachine die moet kiezen
tussen bronnen weegt recentheid; een referentiecase zonder datum is niet te
dateren en valt af tegen een gedateerde concurrent. Bovendien draagt diezelfde
set geen `citation` en geen `Place`, dus er is geen enkel machineleesbaar signaal
dat "Parelweg 5, Alkmaar, 645 kWh" vandaag nog staat.

### B9 · MIDDEL · `robots.txt:1-18` — geen enkele regel voor antwoordmachines, geen `Content-Signal`, en nergens een `llms.txt` · GECONFIRMEERD

Gemeten: 687 bytes, 18 regels, **één** user-agentgroep (`*`), nul
`Content-Signal`, en nul bestanden `llms.txt`, `llms-full.txt`, `ai.txt` of
`.well-known/` in de hele boom. Buiten `intelligence/docs/` komt geen van
`GPTBot`, `ClaudeBot`, `anthropic-ai`, `CCBot`, `PerplexityBot`, `OAI-SearchBot`
of `Google-Extended` ergens in de repo voor.

`Allow: /` onder `*` laat die crawlers technisch binnen, dus er wordt niets
geblokkeerd dat gevonden moet worden — daarom MIDDEL en niet hoger. Maar §25
maakt GEO bindend, en het project behandelt de crawlhouding van anderen wél als
een eersteklas signaal: `intelligence/docs/ARCHITECTUUR.md:201` en
`scripts/rapport/capaciteit/bron.mjs:37-47` meten per bron welke AI-crawlers
worden uitgesloten en welk `Content-Signal` er staat. De eigen host verklaart
niets: geen expliciete toestemming, geen `ai-train`-standpunt, geen
machineleesbare samenvatting van de site.

**Faalscenario.** Een crawler of beheerder die het beleid van `vibeenergy.nl`
wil kennen vindt alleen een generieke `Allow: /`. Bij twijfel — en bij een
operator die een expliciete toestemming eist voor commerciële inhoud — valt de
host weg uit de antwoordset, zonder dat er ergens een fout is te zien. Omgekeerd
is er ook geen `ai-train=no`-voorbehoud, dus er is geen vastgelegd standpunt over
hergebruik van de eigen 431 pagina's.

### B10 · MIDDEL · `scripts/seo/sitemap.mjs:186-187` tegenover `railpack.json:5-27` — de premisse onder `robots.txt` is onwaar, en onder haar eigen premisse ontbreken twee Disallows · GECONFIRMEERD

`sitemap.mjs:186-187` schrijft: *"De staticfile-host serveert de hele repowortel,
dus data/, scripts/, docs/ en intelligence/ zijn publiek opvraagbaar."* Gemeten in
`railpack.json`: `api`, `beheer`, `data`, `docs`, `intelligence`, `scripts` en
`uitvoer` staan alle zeven met `dir` én `dir/**` in `exclude`. De premisse is
onjuist; de fout wijst de veilige kant op.

Wat er wél uit volgt: `robots.txt` dekt vijf van die zeven mappen en laat
`/beheer/` en `/uitvoer/` zonder `Disallow` — terwijl `uitvoer/` 503 door git
gevolgde bestanden draagt, waaronder de interne reviewdocumenten van deze ronde
en 1.473 HTML-bestanden. Geen enkele sitemap-URL valt onder een Disallow
(gemeten: nul treffers), dus er wordt niets geblokkeerd dat vindbaar moet zijn.

**Faalscenario.** De bescherming hangt aan één `exclude`-lijst in `railpack.json`
en aan niets anders; `robots.txt` is geschreven alsof zij de tweede laag is, maar
mist juist de twee mappen met interne inhoud. Valt die lijst om bij een
hostingwijziging of een providermigratie, dan zijn `/uitvoer/` en `/beheer/`
crawlbaar, indexeerbaar en citeerbaar: 1.473 voorbeeldpagina's als duplicaat van
de echte site, plus reviewdocumenten die intern bedoeld zijn. Een poort die dit
kruist — `exclude`-lijst tegen `robots.txt`-Disallows — bestaat niet.

### B11 · MIDDEL · `docs/strategisch-dossier/requirements.mjs:322` — GEO-01 hangt aan een toets die iets anders meet, en `schema.mjs` heeft nul toetsen · GECONFIRMEERD

GEO-01 (`:318-328`) heeft als acceptatie "citeerbare feiten, transparante
methodologie, entiteitsrelaties en passende structured data" en noemt als enige
toets `scripts/seo/pseo/test/naspeurbaarheid.test.mjs`. Die toets draait groen
(5/5) en meet de drempelconstanten van de pSEO-pilot: `PILOTDREMPEL`-banden, de
weigeringsreden van P6, de dekkingsdrempel. Geen van haar vijf gevallen raakt
JSON-LD, citeerbaarheid, bronvermelding of entiteitsrelaties.

Gemeten over `scripts/seo/test/`, `scripts/seo/pseo/test/` en `scripts/*/test/`:
geen toetsbestand voor `scripts/seo/lib/schema.mjs`. De enige treffer op
`ld+json` is regel 56 van `commerciele-intentie.test.mjs`, waar een
JSON-LD-blokje als drager van een `dateModified` in een fixture dient. Ook de
ontsnapping van `graaf()` — waarvoor `schema.mjs:194-210` twaalf regels uitleg
schrijft over `</script>`, U+2028 en U+2029 — is ongetoetst. Ik heb haar zelf
geprobeerd en zij werkt; zij werkt alleen zonder vangnet.

**Faalscenario.** GEO-01 staat op GEDEELTELIJK met een eerlijke bewijsregel, maar
er is geen meethaak die een regressie in de structured-datalaag ooit opmerkt. Wie
morgen `graaf()` vereenvoudigt of `faq()` uitbreidt, krijgt van de toetsenset
geen enkel signaal, en van poort 6 alleen een typecontrole. B1, B2 en B4 bestaan
alle drie omdat deze haak ontbreekt.

### B12 · MIDDEL · `scripts/seo/lib/schema.mjs:29` en `:34-54` — het KvK-nummer is gedefinieerd en wordt nooit uitgegeven; de `Organization` draagt geen `sameAs` en geen `identifier` · GECONFIRMEERD

`BEDRIJF.kvk = '92191487'` staat op regel 29. `organisatie()` emitteert
`vatID` (regel 44) maar leest `BEDRIJF.kvk` nergens. Gemeten: het nummer komt op
drie pagina's in de HTML voor en op nul pagina's in de JSON-LD. Geen enkele
pagina draagt `sameAs`, `identifier` of `subjectOf` op de `Organization`; `identifier`
komt 349× voor en dan uitsluitend als de gemeentecode op de `AdministrativeArea`.

**Faalscenario.** §25 vraagt "entiteitsrelaties". Het KvK-nummer is in Nederland
de sterkste sleutel om "Vibe Energy" te onderscheiden van de tientallen andere
bedrijven met "vibe" of "energy" in de naam, en het staat in de code klaar. Een
antwoordmachine die de entiteit moet vastpinnen heeft alleen een naam, een
telefoonnummer en een btw-nummer, en kan Vibe Energy niet van een naamgenoot
scheiden — met als concreet gevolg dat het werk van een ander bedrijf aan Vibe
wordt toegeschreven of omgekeerd.

### B13 · LAAG · `scripts/seo/genereer.mjs:1186-1193` — het directe antwoord zegt "Ja" zonder nulgrendel · GECONFIRMEERD in de code, pagina's bestaan nog niet

`directAntwoord({ vraag: 'Heeft Vibe Energy <familie> in <gemeente>
gerealiseerd?', antwoord: 'Ja. In <gemeente> ' + (dragend.length === 1 ? 'is' :
'zijn') + ' ' + getal(dragend.length) + ' … opgeleverd … : ' + dragend.map(…).join(', ') })`
— er is geen tak voor `dragend.length === 0`. Bij een leeg `dragend` wordt het
antwoord *"Ja. In X zijn 0 zakelijke projecten opgeleverd …: ."*

Gemeten op schijf: `find regios -name "*.html"` geeft 12 bestanden op diepte 2 en
337 op diepte 3, en **nul** op diepte 4 — de gemeente-familiepagina's zijn niet
gegenereerd, en ik heb nul pagina's met een nul-project-antwoord gevonden.
Poort 3 (`audit.mjs:281-285`) weigert een `gemeente-familie`-route op INDEX
zonder een project dat die familie aantoont, met precies hetzelfde predicaat
(`families_zakelijk`). Daarom LAAG.

**Faalscenario.** Het ontbreekt aan diepteverdediging bij de bron: de generator
schrijft het bestand vóórdat poort 3 draait. Zet iemand een
`gemeente-familie`-route op INDEX in `data/seo/routes.json`, dan staat op schijf
een pagina waarvan het meest citeerbare blok met "Ja." begint en "0 projecten"
zegt, met een zin die op een lege dubbele punt eindigt. Poort 3 vangt hem bij de
volgende run; een losse publicatie of een handmatige upload niet.

### B14 · LAAG · `scripts/seo/lib/schema.mjs:183` en `:186` — tautologische ternary en een identifier zonder `propertyID` · GECONFIRMEERD

Regel 183: `'@type': soort === 'provincie' ? 'AdministrativeArea' :
'AdministrativeArea'` — beide takken zijn gelijk; de bedoelde splitsing is
verhuisd naar `additionalType` op regel 187 en de ternary is residu. Regel 186
zet `identifier: code` als kale string (349× in de uitvoer, bijvoorbeeld
`"0202"` voor Arnhem), zonder `PropertyValue` met `propertyID`.

**Faalscenario.** `"0202"` is zonder naamruimte niet te herkennen als
CBS-gemeentecode; de officiële notatie is `GM0202`. Een systeem dat de gemeente
aan een register wil koppelen, kan dat op deze knoop niet doen, en de
entiteitsrelatie die §25 vraagt blijft een naam in plaats van een sleutel.

### B15 · LAAG · `project-hedin-alkmaar.html:109` met `scripts/seo/audit.mjs:602` — een claim die op de verbodenlijst staat blijft staan als "niet blokkerend" · GECONFIRMEERD

Poort 10 meldt bij elke run: `project-hedin-alkmaar: verboden claim "645 kWh"
[stond er al vóór deze release]`. De regexregel staat op `audit.mjs:602`, de
claim op regel 109, 149 en 216 van de pagina. De pagina heeft geen `data-bron`
in `<main>` en geen `dateModified` in de JSON-LD (zie B3 en B8).

**Faalscenario.** De pagina is een referentiecase en dus precies wat een
antwoordmachine aanhaalt bij "wie heeft grote batterijopslag gebouwd in
Noord-Holland". Zij citeert *"Vibe Energy installeerde op de Parelweg 5 in
Alkmaar een energieopslagsysteem van 645 kWh"* — een getal dat het project zelf
op zijn verbodenlijst heeft gezet, zonder bronregel, zonder datum en zonder
voorbehoud. Het blijft staan omdat het ouder is dan de release, niet omdat het is
geverifieerd.

---

### Wat ik heb geprobeerd te breken en NIET kon breken

Dit hoort hier, want §66 vraagt om een poging en niet om een lijst:

- **`graaf()`-ontsnapping.** Een titel met `</script><script>alert(1)</script>`
  en met U+2028 komt er als `<\/script>` en ` ` uit, blijft parsebaar en
  levert na parse exact de invoer terug. Niet te breken.
- **Verzonnen `aggregateRating`, `Review`, `Offer`, `Rating`.** Nul voorkomens op
  431 pagina's, en poort 6 (`audit.mjs:438-440`) verbiedt ze op `@type`.
  `schema.mjs:7-8` legt de grond vast. Niets gevonden.
- **Capaciteitskaart in de JSON-LD.** Met de gegevensvormen uit
  `releasebranch.mjs:221-234`: geen netvlak, geen postcode-met-stand, geen
  gebiedsstand in enig JSON-LD-blok. De 27 treffers zijn Nederlandse woorden in
  lopende tekst. Schoon. (Het *mechanisme* dat dit zou moeten vasthouden,
  ontbreekt wel — zie B2.)
- **Onzichtbare FAQ-markup in de huidige uitvoer.** 265 vragen én 265
  antwoorden staan alle 530 letterlijk in de gerenderde pagina. De poort die het
  zou moeten afdwingen dekt het niet (B2), maar de uitvoer is vandaag correct.
- **Verkeerde host of dangling verwijzingen.** Nul `@id`-verwijzingen zonder
  definitie binnen dezelfde pagina, nul verschillen tussen `<link rel=canonical>`
  en `WebPage.url` over 431 pagina's, nul sitemap-URL's onder een Disallow.
- **Overschreven tellingen in de documenten.** `GEO-01.bewijs` zegt eerlijk *"een
  monitoringsplan bestaat niet"*. De authority-bewering "130 onderdelen"
  natgeteld: 130 `<li>`. 431 van 431 INDEX-pagina's dragen JSON-LD, zoals poort 6
  meldt. Ik heb geen GEO-getal gevonden dat te hoog is opgeschreven.

---

## Wat ik niet heb kunnen meten

1. **Of een echte antwoordmachine Vibe aanhaalt, en hoe.** Buiten de opdracht:
   geen verzoeken naar buiten, geen zoekmachine, geen AI-dienst. Alles hierboven
   is een uitspraak over de artefacten, niet over waargenomen gedrag van een
   generatief systeem. Daarmee blijft ook §25's *"reproduceerbaar monitoringsplan
   voor zichtbaarheid in relevante zoekmachines en AI-zoekomgevingen"*
   onmeetbaar — en `GEO-01.bewijs` zegt zelf dat het plan niet bestaat.
2. **De JSON-LD zoals een officiële validator haar leest.** Geen validator-API
   toegestaan. Ik heb met eigen code geparseerd, de `@id`-graaf per pagina
   gesloten en de veldnamen tegen de betekenis in schema.org gelegd die ik uit de
   code en de commentaren kon lezen. Een `Dataset` zonder `license`/`url` en een
   `identifier` zonder `propertyID` noem ik daarom "niet citeerbaar" en niet
   "ongeldig".
3. **De live `robots.txt` en de live headers op `www.vibeenergy.nl`.** Alleen het
   bestand in de werkboom is gemeten. `qa-live.mjs` en `qa-http.mjs` doen externe
   verzoeken en zijn daarom niet gedraaid. Of productie hetzelfde bestand
   serveert, weet ik niet.
4. **De gegenereerde uitvoer van `genereer.mjs`.** Een generator die in de boom
   schrijft mocht ik niet draaien, en er werken andere sessies in deze werkboom.
   B13 en de ongevoerde `heeftWerk`-tak zijn daarom uit de bron gelezen en
   tegen de bestanden op schijf gekruist, niet door een droogloop bevestigd.
5. **Of §27 van plan is `uitvoer/authority/` ooit uit te leveren.** `railpack.json`
   sluit het uit en de pagina's dragen `noindex, nofollow, noarchive`; dat is
   gemeten. Of B5 en B6 daarmee voorgoed latent blijven of bij de eerstvolgende
   publicatiebeslissing live gaan, volgt uit een besluit dat ik niet kan meten.
6. **De peiljaren van de bronregistraties achter de energieprofielen.** Nodig om
   B6 kwantitatief te maken ("de dataset dekt jaar X, zegt 2026-12-03"). Dat zit
   in de brondossiers van §13/§26 en valt buiten mijn gebied; ik heb de fout
   daarom op de vorm van `temporalCoverage` gebaseerd en niet op een afwijking in
   jaren.
7. **De volledige suite, de mutatieproef en `.sync/`.** Buiten de opdracht. Van
   mijn gebied heb ik `scripts/seo/audit.mjs` (19 poorten),
   `scripts/seo/pseo/test/naspeurbaarheid.test.mjs` (5/5) en
   `scripts/seo/test/commerciele-intentie.test.mjs` (40/40) gedraaid.

---

## Eindoordeel

De structured-datalaag is technisch in goede staat: 431 van 431 INDEX-pagina's
dragen JSON-LD, alle 431 blokken zijn geldige JSON, de `@id`-graaf is per pagina
gesloten, er is geen verzonnen `aggregateRating`, `Review` of `Offer` te vinden,
geen enkel Capaciteitskaart-gegeven lekt in de markup, en de ontsnapping in
`graaf()` houdt stand tegen een injectie die ik er bewust op heb gezet. Het
project heeft bovendien de juiste instrumenten al in huis — een `claims`-register
met bron, URL en datum per bewering, een `directAntwoord()` dat een cijfer niet
zonder bronregel toelaat, en een `nieuwsartikel()` dat `citation` correct als
`CreativeWork` met URL opbouwt. Daar zit de kern van het probleem: die
instrumenten worden consequent toegepast in de laag die een mens ziet en
consequent niet in de laag die een generatief systeem leest. Geen enkele
claimpoort leest de JSON-LD (`mainVan` pakt alleen `<main>`, `tekstVan` strips
elke `<script>`), poort 6 toetst van een FAQ alleen de vraag en nooit het
antwoord, en de bronregel-eis van poort 10 slaat alle 81 nationale pagina's over.
Daardoor kon de zwaarste bevinding ontstaan en 326 keer onopgemerkt blijven: op
326 van de 337 gemeentepagina's zegt de zichtbare tekst *"hier heeft Vibe Energy
nog geen project opgeleverd"* terwijl de JSON-LD van diezelfde pagina een
`Service` met `areaServed = die gemeente` plus coördinaten draagt — precies het
gemeentedekkende dienstgebied dat `schema.mjs` in haar eigen kop afwijst, en
precies de tegenspraak tussen machinelaag en zichtbare laag die een zoeksysteem
als misleidend aanmerkt. Alle 19 poorten staan op PASS en GEO-01 staat eerlijk op
GEDEELTELIJK; wat ontbreekt is niet eerlijkheid maar een meethaak op de laag
waar GEO zich afspeelt.

EINDOORDEEL GEO = BEVINDINGEN (15)
