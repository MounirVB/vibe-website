# Register B — alle bronnen voor de volledige Vibe Acquisition Engine

Register A beschrijft wat de werkende engine **vandaag aanroept**. Dit register beschrijft wat de
**volledige** Vibe Acquisition Engine nodig heeft: 23 bronnen, met per bron de toegangsroute, de
licentiepositie, wat erop vastzit en wat het kost.

Dit is geen nieuwe onderzoeksronde. Alles hieronder komt uit het fase-1- en fase-2-dossier of uit
de metingen van 29 november 2026. **Waar niets is gemeten staat NIET GEMETEN**, en dat is een
opdracht voor later — geen schatting.

---

## Samenvatting in één tabel

| klasse | wat het betekent | n |
|---|---|---|
| **A** | direct bruikbaar, gratis, geen toestemming | **12** |
| **B** | werkt na een sleutel die wij zelf kunnen aanvragen | **2** |
| **C** | vraagt schriftelijke toestemming van de rechthebbende | **3** |
| **D** | betaald | **2** |
| **E** | technisch bereikbaar, recht onbevestigd | **2** |
| **F** | niet machinaal beschikbaar, of verboden | **2** |

**Twaalf van de drieëntwintig bronnen zijn vandaag bruikbaar.** De flessenhals van dit register is
niet de techniek en niet het geld — het is de licentiekant en de vulgraad.

---

## Klasse A — direct bruikbaar

### B1 · BAG (Basisregistratie Adressen en Gebouwen)
Pand, verblijfsobject, bouwjaar, oppervlakte, gebruiksdoel, status.
`service.pdok.nl/lv/bag/wfs/v2_0` · **CC0 1.0**, `ows:Fees = none` · **€ 0** · in gebruik (register A).
Val: `fes:Filter`, nooit `cql_filter`. Voorloopnullen in gemeentecodes.
**Ontsluit:** elke pandmodule, de hele vastgoed-as.

### B2 · PDOK Locatieserver
Adresresolutie. **Resolver, geen bron** — geen licentieveld, geen datasetrecord.
`intern: true`, `klantrapport: false`. In gebruik, uitsluitend voor identiteit.
Gemeten 29-11: **geeft geen pand-id**, op geen enkel endpoint; onbekende `fl`-velden worden stil genegeerd.

### B3 · 3DBAG
Dakgeometrie, bouwlagen, hoogte. `api.3dbag.nl` · **CC BY 4.0 met drie harde crediteisen** · **€ 0** · in gebruik.
Val: sleutel moet `NL.IMBAG.Pand.<id>` zijn; `b3_h_dak_50p` is NAP-hoogte; `b3_bouwlagen` null boven vijf lagen.
**Ontsluit:** dakoppervlak, opbrengstindicatie, de dakscanvisual.

### B4 · AHN (Actueel Hoogtebestand Nederland)
Maaiveld- en objecthoogte als raster. WMS 1.3.0 + **WCS 2.0.1**.
Gemeten in fase 2: `GetCoverage` **200, image/tiff, 20×20 px float32**. `ows:AccessConstraints` = **CC0 1.0**, `Fees NONE`.
**€ 0** · **nog niet in gebruik.**
**NIET GEMETEN:** de numerieke juistheid van de hoogtes tegen een onafhankelijke referentie. Alleen de ophaalbaarheid staat vast.
**Ontsluit:** schaduwberekening, een eigen hoogtemodel als alternatief voor de 3DBAG, en daarmee een route rond de PVGIS-vraag (B7).

### B5 · CBS OData
Bedrijvigheid, energieverbruik, woningvoorraad, RES-cijfers. `datasets.cbs.nl/odata/v1/CBS/<tabel>` · **CC BY 4.0** · **€ 0** · deels in gebruik.
Catalogus: **4.930 datasets** (fase 2). Val: `odata4.cbs.nl` resolveert niet; de `Unit` uit `MeasureCodes` hoort bij elk getal.
**Ontsluit:** de hele gebiedsrapportage, de vastgoed-as (86098NED/82211NED/83672NED), de RES-as (85004NED).

### B6 · CBS Gebiedsindelingen (PDOK OGC)
63 collections, waaronder **RES-regio's**, wijk, buurt, ressort. **CC BY 4.0** · **€ 0** · niet in gebruik.
**Ontsluit:** geometrie onder elk gebiedsproduct; de RES-as is hiermee publiceerbaar zonder de RES-documenten zelf aan te raken (die hebben geen licentie).

### B7 · PVGIS
Zonopbrengst. `re.jrc.ec.europa.eu/api/v5_3/PVcalc` · EC 2011/833/EU, **CC BY 4.0 met voorbehoud** · **€ 0** · in gebruik als **eigen berekening**.
Gemeten 29-11: v5_2 geeft PVGIS-SARAH2, **v5_3 geeft SARAH3 + ERA5 (2005–2023)** en rekent met de horizon uit het hoogtemodel.
**Open juridische vraag:** is een PVGIS-opbrengst een eigen afgeleide of een herpublicatie van EU-data? Tot die vraag beantwoord is, geen kale PVGIS-opbrengst in een offerte.

### B8 · KOOP — officiële bekendmakingen (SRU)
Gemeentelijke en provinciale besluiten, warmteprogramma's, **en ACM-besluiten**.
`repository.overheid.nl/sru` — **niet** `repository.officiele-bekendmakingen.nl`, die resolveert niet.
**CC0** · **€ 0** · niet in gebruik.
Gemeten 29-11: `dt.creator=="Autoriteit Consument en Markt"` → **5.207 records**, met titel, datum en ACM-kenmerk.
Gemeten in fase 2: **423 CC0-warmteprogramma's** per gemeente, met datum en geometrieveld.
**NIET GEMETEN:** of `w.gebiedsmarkering` werkelijk een geometrie bevat — het veld bestaat, de inhoud is niet uitgelezen.
**Ontsluit:** de Authority Engine, lokale initiatieven, gemeentelijk beleid per gemeente.

### B9 · RVO — subsidiepagina's
SPRILA, EIA, SDE++, ISDE. HTML, machinaal leesbaar · **€ 0** · in gebruik voor verwijzing.
Val: `rvo.nl/subsidies-financiering/sprila` geeft **404**; het werkende pad is `/laadinfrastructuur/sprila-aanschaf`.
De **inhoud** vraagt menselijke verificatie: statussen veranderen per week. Zie `sprila-herverificatie.md`.

### B10 · Enexis open data
`opendata.enexis.nl/geoserver/wfs` — gemeten **200**, capabilities leesbaar · **€ 0** · niet in gebruik.
Het "Enexis-gat" uit fase 1 bestaat niet.

### B11 · IBIS bedrijventerreinen
3.713 terreinen, 61 velden, peiljaar 2023 (ArcGIS REST) of 3.335 features peiljaar 2024 (WFS, in `data/bewijs/`).
**CC-0 1.0** volgens het registerrecord van het **Interprovinciaal Overleg** · **€ 0** · niet in gebruik.
**Gecorrigeerd op 29-11:** stond eerder op `klantrapport: false` omdat het WFS-endpoint geen licentieverklaring draagt. Dat maakt het dataproduct niet rechteloos. **Voorwaarde: altijd met het peiljaar erbij.**
Beperking (fase 2): IBIS mist banencijfers; de rijke bedrijventerreinendata is Zuid-Hollands.

### B12 · TenderNed (papi v2)
147.546 publicaties, Atom-feed actueel tot op de dag · **CC-0 1.0** · **€ 0** · niet in gebruik.
Val: `/publicaties` geeft **301** naar `/v2/publicaties`; data.overheid.nl verwijst nog naar het v1-pad.
**Harde beperking:** het record heeft **geen gemeente, postcode of coördinaat**, alleen `opdrachtgeverNaam`. Een pagina per gemeente is dus tekstmatching, geen geosleutel.

---

## Klasse B — werkt na een sleutel die wij zelf aanvragen

### B13 · EP-Online (RVO) — energielabels
Aanvraagroute: **`https://apikey.ep-online.nl/`** (gemeten 200). **Niet** `api.ep-online.nl`, die resolveert niet.
Nodig: naam organisatie, type organisatie, e-mailadres, KvK-nummer. **€ 0**, circa 10 minuten.
**Licentie: `license_title = "Geen open licentie"`.** De sleutel ontsluit het label **intern**; voor een klantrapport is **losse toestemming van RVO** nodig. Dat is klasse C, zie C1.
Gemeten in fase 2: zonder sleutel **401**; de swagger is wel leesbaar (27.451 B).
**Ontsluit:** labelmodule, labelverdeling per complex, labelbenchmark — intern.

### B14 · Google Search Console API
`webmasters.readonly`-grant op de bestaande property. **€ 0**, circa 5 minuten.
**Ontsluit:** indexeringsredenen, ingediende sitemaps, beveiligingsrapport. Zonder dit blijft de SEO-kant blind voor waaróm een pagina niet indexeert.

---

## Klasse C — vraagt schriftelijke toestemming

### C1 · EP-Online in een commercieel rapport
Zie B13. Een brief aan `beheer-eponline@rvo.nl`. Voorbereid, **niet verzonden**.
**Ontsluit:** het energielabel in het klantrapport — vandaag de grootste inhoudelijke leemte.

### C2 · Capaciteitskaart Netbeheer Nederland
Portaal gemeten **200**. Het dataproduct staat in de **open omgeving** van het Energie Dataportaal met `restricted: false`; het Esri-distributieverbod is **kanaalgebonden** — haal nooit van de Esri-FeatureServer.
Wat ontbreekt is de schriftelijke bevestiging. Eén brief naar het centrale dataloket. Voorbereid, **niet verzonden**.
**Ontsluit:** de netcongestiemodule, en daarmee het onderwerp waar Vibe Energy het sterkst op staat.

### C3 · Verrijkte BAG utiliteit (TNO/RVO)
562 MB, `license_id = owms/terms/licentieonbekend`, authority TNO.
**De rijkste utiliteitsbron van het hele register**, en zonder licentie. Niet publiceren, niet in een rapport, en liever ook niet intern joinen: een licentieloze databank kan databankenrecht dragen.
**Besluit nodig:** wel of niet aanvragen bij TNO/RVO.

---

## Klasse D — betaald

### D1 · KvK Handelsregister
**€ 6,40 per maand + € 0,02 per bevraging.**
Gemeten in fase 2: de open variant levert **alleen BV/NV, geen naam, geen KVK-nummer, adres op PC2-niveau, 1 bevraging per minuut per IP**, en gaf **429 vanaf deze machine**. `api.kvk.nl` gaf **HTTP 000** — geen verbinding, dus niet getoetst, niet "niet beschikbaar".
**Advies uit fase 2: schrap KvK uit de website-architectuur.** Voor de leadketen wel bruikbaar, mits binnen art. 5.3 (non-mailing) en 5.6 (databankenrecht).
**Let op:** het databankenrecht van het Handelsregister is **opgeschort, niet ingetrokken** (voetnoot 14 juli 2021, hangende de bodemprocedure). Bouw geen architectuur die op die opschorting leunt.

### D2 · DSO / Ozon (omgevingsplannen)
401 zonder sleutel. **Prijs NIET GEMETEN** — geen bedrag op de gelezen pagina's.
**Ontsluit:** planologische ruimte per locatie. Voor fase 1 niet nodig.

---

## Klasse E — technisch bereikbaar, recht onbevestigd

### E1 · NDW (laadinfrastructuur)
CC0, maar van de verkeerde partij: *"NDW is … niet noodzakelijkerwijs eigenaar van de onderliggende brondata."*
**Besluit nodig:** welke velden mogen publiek? Advies uit fase 2: aantallen, vermogensklassen en dekkingsgraden wel; met naam genoemde exploitanten en live beschikbaarheid niet.

### E2 · Esri-gehoste FeatureServers (diverse provincies)
Technisch open, distributieverbod per kanaal. **Nooit rechtstreeks van de FeatureServer halen**; zoek het bronkanaal.

---

## Klasse F — niet machinaal, of verboden

### F1 · TenneT
*"Alle rechten zijn voorbehouden."* **Harde grens.** Uit elke publicatielaag, elk rapport, elke interne join die naar buiten kan lekken.

### F2 · wetten.overheid.nl
Gemeten in fase 2: HTTP 200 met uitsluitend een JS-challenge (*"Even geduld, wij controleren uw browser"*).
Niet machinaal bruikbaar. Alternatief: **B8** (KOOP SRU) en `officielebekendmakingen.nl`.
Verwijzen in een rapport mag wel — dat doet de labelmodule voor Bbl art. 3.87.

---

## De vier bronnen uit de opdracht die GEEN eigen kanaal hebben

De opdracht noemt deze met name. Ik heb ze gemeten en ze bestaan niet als databron:

| genoemd | gemeten 29 november 2026 | wat wél werkt |
|---|---|---|
| **ACM** | `acm.nl/nl/publicaties/open-data` → **404**. `api.acm.nl` → **geen verbinding**. Datasets onder de ACM op data.overheid.nl: **0**. Vrij zoeken op "ACM energie": **1** record, en dat staat op naam van DONL Dataregister | **B8, KOOP SRU: 5.207 ACM-besluiten**, CC0, met titel, datum en kenmerk. Zie `authority-engine-acm.md` |
| **individuele netbeheerders** | alleen Enexis heeft een open WFS (B10). Liander, Stedin en de kleinere beheerders: **NIET GEMETEN** deze ronde | het eigen netbeheerderregister (A8), afgeleid uit open netbeheergebieden |
| **gemeenten en provincies** | geen landelijk uniform kanaal. Plancapaciteit is per provincie en in fase 2 gevonden bij **4 van de 12** | **B8** voor besluiten, **B6** voor geometrie, **B5** voor cijfers |
| **energiehubs** | **NIET GEMETEN.** Er is deze ronde geen landelijk register van energiehubs gevonden en er is niet naar gezocht | — |

**GA4** is geen externe bron maar een eigen property; hij vraagt een toegangsverlening, geen licentie. Zie de actielijst.

---

## De vier besluiten die vandaag echt werk blokkeren

| # | besluit | wat het blokkeert | wat het kost om te nemen |
|---|---|---|---|
| 1 | **Verrijkte BAG-licentie aanvragen bij TNO/RVO, ja of nee** | de rijkste utiliteitsbron van het register | één brief |
| 2 | **Is een PVGIS-opbrengst een eigen afgeleide?** | een opbrengstgetal in een **offerte** (niet in het rapport — daar staat het als eigen berekening) | juridische toets |
| 3 | **AVG-toets: energielabel per woonadres** | de labelmodule voor woningen. Advies: per pand alleen voor niet-woonfuncties, geaggregeerd voor de rest | juridische toets |
| 4 | **Landelijk-dun of regionaal-dik** | de gebiedslaag. Niet beide tegelijk, anders is de site rijk in Zuid-Holland en leeg in Limburg | strategische keuze |

---

## De poort die hierbij hoort

Fase 2 adviseert drie velden per bron in het register, mét een controle erop:
`licentie`, `share_alike` en `mag_in_klantrapport`.

**Twee van de drie staan er** — `RECHTEN` in `scripts/rapport/bronnen.mjs` draagt `licentie`,
`klantrapport`, `intern`, `publiek`, `credit` en `voorwaarde`.

**En sinds 29 november staat er een POORT op.** `scripts/rapport/licentiepoort.mjs` toetst elk
gerenderd document op drie dingen: elke gebruikte bron staat in `RECHTEN` (L1), een bron met
`klantrapport: false` draagt nergens een waarde (L2), en een verplichte bronvermelding staat in het
DOCUMENT (L3). Die laatste controle is er omdat een eerdere versie van dit register beweerde dat
een test dat afdwong — die test controleerde alleen of het VELD bestond, niet of het de bladzijde
haalde. De poort vond daarop vijf echte licentiefouten in rapporten die alle andere poorten
passeerden.

**`share_alike` ontbreekt nog**, en daarmee de poort die een SA- of ODbL-bron weigert in de
joingraaf. Dat is openstaand werk; vandaag draagt geen enkele gebruikte bron share-alike, dus de
poort zou groen zijn — en dat is precies het moment om hem te zetten.
