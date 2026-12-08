# VERSLAG — PROGRAMMATIC SEO OP LANDELIJKE SCHAAL

**Status van dit document:** EIGEN METING, 7 december 2026. Elke waarde is in deze sessie gemeten
met `curl` op `https://www.vibeenergy.nl`, met `node scripts/seo/audit.mjs`, met
`node scripts/toets.mjs`, of door `data/seo/routes.json` en `data/seo/terreinselectie.json` te lezen.
Niets is overgenomen uit een eerder document en niets is geschat. Waar een meting niet is gedaan,
staat NIET GEMETEN met de reden erbij.

## §11 — de twaalf gevraagde metingen

| § | wat | uitkomst |
|---|---|---|
| 1 | verrijkte gemeentelijke pagina's | **337** — alle gemeentepagina's dragen nu een linkgroep "Bedrijventerreinen in X" naar hun eigen terreinpagina's |
| 2 | gepubliceerde bedrijventerreinpagina's | **406**, over **171 gemeenten** |
| 3 | overige nieuwe SEO-pagina's | **0** in deze ronde (de 3 subsidiepagina's zijn van de vorige) |
| 4 | totaal live indexeerbaar | **845** INDEX-routes; 17 NOINDEX |
| 5 | automatisch gegenereerd | **811 van de 845** (96 %) — geen enkele pagina heeft een eigen bestand |
| 6 | afgekeurd, met reden | **3.240** terreinen — zie de tabel hieronder |
| 7 | resterende publicatiekansen | **9** pSEO-kandidaten door alle acht poorten; 3.240 terreinen met een benoemde reden; 148 terreinen die met rijkere data in beeld komen |
| 8 | status automatische contentgeneratie | **WERKT** — `genereer-terreinen.mjs`, geen bestand per pagina |
| 9 | status automatische publicatie | **WERKT, MET EEN POORT ERVOOR** — `kies-terreinen.mjs` beslist, 20 poorten keuren |
| 10 | status automatische actualisatie | **NIET GEPLAND** — zie §8 hieronder |
| 11 | werkende commerciële gebruikersreizen | **406 van 406** terreinpagina's dragen een CTA met attributie; bestemming nagemeten 200 |
| 12 | aanvullende infrastructuurkosten | **GEEN** in deze ronde; het kostenbesluit staat hieronder |

## Wat er op productie staat

Nagemeten op `https://www.vibeenergy.nl`, niet op de werkboom.

| meting | uitkomst |
|---|---|
| steekproef van 12 willekeurige terreinpagina's (seed 11) | **12 van 12 geeft 200** |
| `sitemap-regios.xml` | **406** terreinregels |
| `robots.txt` | noemt **847** sitemap-URL's, zelf bijgewerkt |
| `/regios/drenthe/emmen` | **8** links naar terreinpagina's in Emmen |

Eén pagina volledig nagemeten op productie — `/bedrijventerreinen/emmen/bargermeer`:

| | |
|---|---|
| canonical | `https://www.vibeenergy.nl/bedrijventerreinen/emmen/bargermeer` |
| titel | `Bargermeer, Emmen: bedrijventerrein \| Vibe Energy` |
| h1 | `Energie op Bargermeer in Emmen` |
| woorden in `<main>` | **1.126** |
| zichtbare bronregels | **10** |
| interne INDEX-links in `<main>` | **17** |
| secties | **13**, met koppen die uit de data volgen |
| noindex | nee |
| CTA | `Vraag de gebiedsrapportage aan` → `/aanvraag?van=bedrijventerreinen%2Femmen%2Fbargermeer&p=gebiedsadvies&type=gebied&intentie=zakelijke%20energie` → **200** |
| IBIS-credit op de pagina | ja |
| peiljaar op de pagina | ja |

De sectiekoppen van die pagina laten zien wat "voorwaardelijke secties" betekent: *Er is nog
uitgeefbare grond*, *Wat milieucategorie 6 toelaat*, *Er is al parkmanagement*, *Ontsluiting, en
waarom die de laadvraag bepaalt*. Een terrein zonder uitgeefbare grond krijgt in plaats daarvan
*Dit terrein is vol*; een terrein zonder parkmanagement krijgt de omgekeerde vraag.

## §6 — waarom 3.240 terreinen zijn afgekeurd

| reden | aantal | wat het betekent |
|---|---|---|
| overlap boven de drempel | **3.010** | de pagina lijkt te veel op een al gekozen terreinpagina. Gemeten op de werkelijk gerenderde tekst met de functies van `overlap.mjs` |
| te weinig eigen feiten | **148** | minder dan 11 onderscheidende registervelden; dan is de pagina een plaatsnaam in een sjabloon |
| te weinig interne links | **80** | minder dan 6 interne INDEX-links in `<main>`; het register draagt voor dit terrein geen kans en er is geen ander gekozen terrein in de gemeente |
| geen INDEX-gemeentepagina | **2** | de gemeente heeft zelf geen pagina, dus het terrein zou geen ouder hebben |

De 3.010 op overlap zijn de echte grens, en zij is niet met een drempelverlaging te verhelpen. §5
van de opdracht zegt *"Behoud de kwaliteitscriteria"*, en dat is gedaan: de gebruikte drempel is
`POORT11` uit `scripts/seo/pseo/overlap.mjs` — jaccard 0,60 en dekking 0,85 — en dat is de poort
die in `audit.mjs` gepubliceerde pagina's bewaakt. Hij is gekalibreerd op het bestaande corpus:
92.665 paren, hoogste jaccard 0,5588.

**WAT DE OVERLAP WÉL ZOU VERLAGEN, en dat is het antwoord op "hoe komen er meer".** De grens zit
niet in te weinig datavariatie — 3.640 van de 3.646 terreinen dragen een unieke attribuutsignatuur —
maar in de verhouding tussen gedeelde en eigen tekst. Gemeten in deze sessie: het weghalen van
ongeveer 210 woorden sjabloon per pagina bracht de toelaatbare set van 242 naar 601. Meer eigen
tekst per terrein vraagt meer eigen DATA per terrein, en daarvoor liggen drie bronnen klaar die
vandaag niet zijn opgehaald:

1. **de terreingrens** (`the_geom` in de IBIS-laag, gml:MultiSurfacePropertyType, EPSG:28992).
   Gemeten kosten: 1.871 B per feature, dus ongeveer 7,0 MB over 3.744 features. Met de grens kan
   een pagina zeggen welke panden, welk dakoppervlak en welke bedrijvigheid er werkelijk op dít
   terrein staan — en dan vervalt ook de voornaamste beperking van de gebiedsprofielen.
2. **het dakoppervlak uit de 3DBAG**, per pand. Gemeten: 4.905 B per pand via de API,
   ongeveer 1.061 B per pand gezipt via de bulktegels.
3. **de sectormix per terrein** in plaats van per gemeente. Die hangt aan dezelfde terreingrens.

Met die drie zou een terreinpagina honderden eigen woorden erbij krijgen, en dan schuift de
overlapgrens mee. Dat is een datavraag en geen drempelvraag.

## §1 — wat het registerbesluit feitelijk heeft gedaan

§1 van de opdracht geeft `Bedrijventerrein (IBIS)` en `Gemeente` vrij. Het besluit staat in
`scripts/seo/pseo/data/directiebesluiten.json`, met per besluit de opdracht, de regel eruit, de
datum en het oorspronkelijke advies. **Het advies in `entiteitregister.json` is NIET gewijzigd**: dat
bestand is een kopie van een meting uit een andere werkboom en twee toetsen leggen elke rij naast de
bron-CSV. `adviesVoor()` geeft nu `{advies, rij, besluit}` terug, dus de oorspronkelijke meting
blijft altijd leesbaar — precies wat §1 bedoelt met *"Behoud deze resultaten als historische
nulmeting"*. Die nulmeting staat uitgeschreven in `13-nulmeting-geografische-as.md`.

Gemeten gevolg over de volledige herbeoordeling van 1.472 kandidaten:

| poort | eerste weigering vóór | na |
|---|---|---|
| P1_VRAAGBEWIJS | 1.407 | **727** |
| P3_KANNIBALISATIE | 15 | **359** |
| P5_CONVERSIEWEG | 9 | **324** |
| door alle acht | 8 | **9** |

1.407 − 338 (bedrijventerrein) − 342 (gemeente) = 727. **Geen van die 680 is door een open poort
geglipt**: 359 vallen om op kannibalisatie met pagina's die al bestaan, 324 op de conversieweg omdat
de vlag `bedrijventerreinrapportage` UIT staat op G5_BELOFTE. Alleen de categorische uitsluiting is
weg; dat is wat §5 vraagt.

De negende kandidaat die er bij komt is `/regios/noord-holland/bloemendaal` — een van de vijf
gemeenten zonder pagina. Hij wordt NIET gepubliceerd, en dat is geen tegenspraak maar twee registers
met twee vragen: de pSEO-poorten zeggen "deze pagina zou kwalitatief kunnen", en de bewijsdrempel in
`bouw-routes.mjs` zegt "er is hier geen aantoonbaar lokaal verhaal". Dat laatste is een inhoudelijk
oordeel en het blijft staan.

## §4 — geen bestand per pagina, en dat is gemeten

De constatering uit het vorige verslag — elke pagina een handgeschreven bestand van ~10 KB — is
weerlegd en vervangen. **811 van de 845 live pagina's hebben geen eigen bronbestand.** De schakel
die ontbrak was één import: `scripts/rapport/bedrijventerreinen/index.mjs` leest
`ibis-kenmerken.json` al — 3.646 terreinen, 37 attributen, vijf `KANSREGELS` met per kans de velden
waaruit zij volgt — en `scripts/seo/` importeerde die module **nul keer**. De SEO-laag las het dunne
bestand met zeven velden en gebruikte er vijf.

De keten is nu: `kies-terreinen` → `bouw-routes` → `genereer-terreinen` → classificatie → conversie
→ sitemap → audit. Twaalf stappen, één nieuwe, geen nieuwe architectuur.

## §10 — status automatische actualisatie, en de kosten

| onderdeel | stand |
|---|---|
| detectie van nieuwe publicatiekansen | **WERKT** — `kies-terreinen.mjs` beoordeelt alle 3.646 terreinen in 98 s |
| generatie | **WERKT** |
| kwaliteitscontrole | **WERKT** — 20 poorten, blokkerend |
| publicatie na acceptatie | **WERKT** |
| interne linkstructuren | **WERKT** — ondergrens 6, bewaakt als publicatievoorwaarde |
| sitemapactualisatie | **WERKT** |
| actualisatie van bestaande pagina's | **WERKT** — elke ketenrun rendert alles opnieuw |
| **automatische databronactualisatie** | **NIET GEPLAND** |
| monitoring van indexering | **GEDEELTELIJK** — GSC-taak bestaat; de indexeringsstand van de 406 nieuwe URL's is NIET GEMETEN, want zij staan er vandaag pas |

**De databronactualisatie, met de gemeten feiten en de kosten.** §8 vraagt hergebruik van de
bestaande planner te onderzoeken. Dat is gedaan en het antwoord is nee, om een harde reden:

- `vibe-intel-planner` draait wél elk uur (`cron 0 * * * *`) en plant 19 taaksoorten. Maar die
  container rolt uit met `rootDirectory: intelligence` en kan `../../scripts` en `../../data` niet
  lezen. Bestandswerk aan IBIS of de SEO-laag kan daar dus niet.
- `scripts/sync/` draagt 14 taken met versiebeheer, wijzigingsdetectie en een dashboard, en
  **niets start dat**. Drie plaatsen in de code zeggen dat expliciet.
- De bron `ibis` heeft **geen houdbaarheid** (`dagen: null`) en verloopt dus nooit. De IBIS-laag
  wordt één tot twee keer per jaar bijgewerkt; de huidige stand is `bron_datum 2026-12-03` met
  peiljaren 2022 (311 terreinen) en 2024 (3.335).

Daaruit volgt een nuchtere conclusie: **voor de terreinlaag is een uurlijkse planner onnodig.** Een
jaarlijkse of halfjaarlijkse herimport volstaat, en die kan met de hand. De kortste klok die de
SEO-laag wél voedt is `rvo_subsidies` met 19 dagen houdbaarheid (`geldig_tot 2026-12-18` — dezelfde
datum als de SPRILA-uitspraken).

**De kosten, voor zover gemeten:** een extra Railway-cron-dienst is de enige weg naar een
geautomatiseerde sync, en het exacte maandtarief daarvan is in deze sessie **NIET GEMETEN** — ik heb
geen prijsopgave van Railway opgevraagd en noem er daarom geen. Wat wél vaststaat: §3 van de zevende
opdracht verbiedt nieuwe betaalde voorzieningen zonder toestemming, en gezien de houdbaarheid van de
IBIS-bron is er geen aanleiding om die toestemming nu te vragen.

## Wat deze ronde over de eigen poorten heeft blootgelegd

Vier meetfouten, elk door een poort of een toets gevonden, elk gerepareerd op zijn oorzaak:

1. **`X` en `Y` zijn IBIS-plaatshouders, geen waarden.** Mijn eerste publicatieoordeel telde ze als
   feit, waardoor alle 3.646 terreinen elke ondergrens haalden — een poort die alles doorlaat meet
   niets. Uitgesloten; de verdeling werd min 7 / mediaan 16 / max 19.
2. **Drie administratieve velden onderscheiden niets.** Gemeten over de 324 gemeenten die méér dan
   één bedrijventerrein hebben — niet over alle 342 gemeenten van Nederland, en de dossierpoort
   betrapte die formulering hier terecht: `status` varieert in 5 van die 324, `gegevensbeheer` in 13,
   `terreinbeheer` in 19. Zij tellen niet mee in het oordeel; zij mogen wel op de pagina staan.
3. **Een kringverwijzing maakte de hele publicatie onreproduceerbaar.** `conversieVoor()` leest
   `paginaclassificatie.json`, dat de keten uit de pagina's zelf bouwt: paginatekst → classificatie
   → CTA → paginatekst. Twee opeenvolgende ketenruns gaven overlap 0,5932 en 0,7070 zonder dat er
   iets aan de data was veranderd. De CTA komt nu uit `PROPOSITIES.gebied`, net als op de 337
   gemeentepagina's, en de keten is idempotent: identieke `git status` na twee runs.
4. **Poort 10 had een meetgebrek dat ook drie bestaande gemeentepagina's raakte.** `tekstVan()`
   vervangt een tag door een spatie, dus `<a>Fase 3</a> <a>Bedrijventerrein X</a>` werd de frase
   "3 Bedrijventerrein" en de cijferregel vuurde. `losseElementen()` zet nu een puntscheiding op elke
   elementgrens; de ratel bleef op exact 54, nagemeten vóór en na.

En twee keer heb ik een verdeling opgeschreven voordat ik haar had gemeten. Beide staan nu met de
gemeten waarden in de code, met de fout erbij — zie `ONDERGRENS_EIGEN_FEITEN` in
`scripts/seo/lib/terreinen.mjs`.

## Releasecoördinatie

| | |
|---|---|
| tak | `release/productie-20261207` |
| commits | `64000c2c` → `77710640` → `259a86a4` → **`93010967`** |
| bestanden in de boom | 2.577 → 2.580 → 2.584 → **2.996** |
| keuring | zeven controles GOED |
| `main` | **ONGEMOEID op `a0534318`**, vóór en na de push gemeten |
| suite | **8.165 / 8.167 PASS, 0 FAIL, 2 skipped** |
| keten | **EINDOORDEEL POORT = PASS** over twintig poorten |
