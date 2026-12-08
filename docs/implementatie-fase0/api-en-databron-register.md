# API & Data Acquisition Register

Alle metingen zijn **29 november 2026, read-only** en zelf uitgevoerd. Geen account aangemaakt,
geen aanvraag verzonden, geen dataset gekocht.

**Classificatie:** **A** direct toegankelijk en rechtmatig bruikbaar · **B** toegankelijk na
registratie of sleutel · **C** na schriftelijke toestemming · **D** betaald · **E** technisch
toegankelijk, gebruiksrechten onbevestigd · **F** niet beschikbaar.

> **De regel die dit register ordent:** HTTP 200 is geen bewijs. Drie van de tien bronnen gaven
> 200 terwijl mijn eerste proef ze als onbruikbaar aanmerkte — en in alle drie de gevallen was
> **mijn aanname** fout, niet de bron. Daarom staat bij elke bron het **veld** dat is gecontroleerd
> en niet alleen de status.

## De bronnen die fase 1 minimaal nodig heeft

### A1 · PDOK Locatieserver — adres naar BAG-identiteit

| | |
|---|---|
| eigenaar | Kadaster / BZK |
| endpoint | `https://api.pdok.nl/bzk/locatieserver/search/v3_1/free` |
| documentatie | `https://api.pdok.nl/bzk/locatieserver/search/v3_1/openapi.json` |
| auth | **geen** |
| kosten | **€ 0** |
| gemeten | **HTTP 200.** `Utrechtseweg 310 Arnhem` → `adresseerbaarobject_id=0202010000838007`, `gemeentecode=0202`, `centroide_ll` aanwezig |
| bruikbaar voor | adresvalidatie, gemeente- en provinciebepaling, VBO-identiteit, coördinaat |
| **val** | **fuzzy: zegt nooit "niet gevonden".** `numFound` 635.227 op een onzinvraag. Afgedekt door `scripts/seo/lib/adresmatch.mjs` met 14 tests |
| licentie | open data, bronvermelding gebruikelijk |
| klasse | **A** |
| modules | adresselectie, gebiedsprofiel, netbeheerderbepaling |
| alternatief | BAG WFS (A2), trager en zonder fuzzy matching |

### A2 · PDOK BAG WFS — pand en verblijfsobject

| | |
|---|---|
| endpoint | `https://service.pdok.nl/lv/bag/wfs/v2_0` |
| gemeten | **HTTP 200.** Velden in `bag:pand`: `identificatie`, `bouwjaar`, `status`, `gebruiksdoel`, `oppervlakte_min`, `rdf_seealso` |
| auth / kosten | geen / **€ 0** |
| **val** | gebruik **`fes:Filter`**, niet `cql_filter`. De onderzoeksbevinding dat `cql_filter` stil wordt genegeerd is in **deze** repo niet van toepassing — `haal-netbeheerder.mjs` haalt de hele laag op en matcht lokaal — maar geldt wel voor nieuwe code die wél filtert. **Een negatieve test die eist dat een kapotte filter 400 geeft is verplicht voordat hier gefilterd wordt.** |
| klasse | **A** |

### A3 · PVGIS — opbrengstindicatie

| | |
|---|---|
| eigenaar | Europese Commissie, JRC |
| endpoint | `https://re.jrc.ec.europa.eu/api/v5_2/PVcalc` |
| gemeten | **HTTP 200.** `lat=51.98 lon=5.91 peakpower=100 loss=14` → `E_y = 85.824 kWh/jaar`, dus **858 kWh per kWp** |
| auth / kosten | geen / **€ 0** |
| **val** | een opbrengstgetal zonder hellingshoek, oriëntatie, verlies en databaseversie is onweerlegbaar. De hoekaanname alleen geeft volgens het onderzoek 19,5 % spreiding. **Elk getal moet zijn vier aannames meedragen** |
| klasse | **A** |

### A4 · 3DBAG — dakgeometrie

| | |
|---|---|
| endpoint | `https://api.3dbag.nl/collections/pand/items/<BAG-pand-id>` |
| gemeten | **HTTP 200.** Collectieversie **2.0**. De respons is **CityJSON, geen GeoJSON**: de attributen staan op `feature.CityObjects[<id>].attributes`. Gemeten voor `NL.IMBAG.Pand.0202100000255424`: `b3_opp_dak_plat=0`, `b3_opp_dak_schuin=54,57`, `b3_bouwlagen=2`, `b3_dak_type`, `b3_h_dak_50p/70p/max/min`, `b3_opp_grond` |
| auth / kosten | geen / **€ 0** |
| **drie vallen** | **(a)** de responsvorm is CityJSON — mijn eerste proef zocht `features[0].properties` en concludeerde "onbruikbaar". Dat was fout. **(b)** `b3_bouwlagen` is volgens de documentatie alleen beschikbaar tot 5 verdiepingen; voor grotere panden is het `null`. **(c)** `b3_opp_dak_plat` kan afwijken van de LoD2.2-geometrie in hetzelfde antwoord — het onderzoek meet tot **+99,6 %**. Gebruik de geometrie, niet het attribuut, of noem beide |
| klasse | **A** |

### B1 · EP-Online — energielabels

| | |
|---|---|
| eigenaar | RVO |
| aanvraagroute | **`https://apikey.ep-online.nl/`** — gemeten HTTP 200, voorwaarden op `/Home/TermsOfUse` |
| **niet** | `api.ep-online.nl` **resolveert niet**. Dat was de reden dat één onderzoekslijn concludeerde dat de deur niet bestaat |
| auth | API-sleutel, aan te vragen met naam organisatie, type organisatie, e-mailadres en KvK-nummer |
| kosten | **€ 0** |
| licentie | gepubliceerde gebruiksvoorwaarden. **Individueel label in een klantrapport: toegestaan. Publieke weergave per adres: ONBEVESTIGD** |
| klasse | **B** — en de sleutel is de goedkoopste openstaande handeling in dit register |
| modules | energielabel, labelverdeling complex, labelbenchmark |

### A5 · Enexis open data

| | |
|---|---|
| endpoint | `https://opendata.enexis.nl/geoserver/wfs?request=GetCapabilities` |
| gemeten | **HTTP 200**, `WFS_Capabilities` leesbaar |
| klasse | **A** |
| opmerking | het "Enexis-gat" uit fase 1 bestaat niet |

### A6 · CBS OData — bedrijvigheid

| | |
|---|---|
| **werkende hosts** | `https://datasets.cbs.nl/odata/v1/CBS/<tabel>` (200) en `https://opendata.cbs.nl/ODataApi/odata/<tabel>` (200) |
| **niet** | `odata4.cbs.nl` **resolveert niet** |
| auth / kosten | geen / **€ 0** |
| klasse | **A** |

### A7 · Officiële bekendmakingen (KOOP SRU)

| | |
|---|---|
| **werkende host** | `https://repository.overheid.nl/sru` — gemeten HTTP 200, `application/xml` |
| **niet** | `repository.officiele-bekendmakingen.nl` **resolveert niet** |
| klasse | **A** |
| modules | lokale initiatieven, gemeentelijke warmteprogramma's |

### A8 · RVO-subsidiepagina's

| | |
|---|---|
| gemeten | `rvo.nl/subsidies-financiering/laadinfrastructuur/sprila-aanschaf` → **HTTP 200 en bevat letterlijk "18 december 2026"** |
| **val** | `rvo.nl/subsidies-financiering/sprila` geeft **404**. Wie daarnaar linkt, linkt naar een foutpagina |
| klasse | **A** voor het lezen; de *inhoud* vraagt menselijke verificatie — statussen veranderen per week |

### E1 · Capaciteitskaart Netbeheer Nederland

| | |
|---|---|
| portaal | `https://capaciteitskaart.netbeheernederland.nl/` — gemeten HTTP 200, HTML |
| klasse | **E** — technisch toegankelijk, gebruiksrecht onbevestigd |
| wat vaststaat | het dataproduct staat in de **open omgeving** van het Energie Dataportaal met `restricted: false`; het Esri-distributieverbod is **kanaalgebonden**. Haal nooit van de Esri-FeatureServer |
| wat niet | de schriftelijke bevestiging. **Eén brief naar het centrale dataloket.** Niet verzonden — dat vraagt toestemming |
| harde grens | **TenneT valt erbuiten** (*"Alle rechten zijn voorbehouden"*) en moet uit elke publicatielaag |

### E2 · IBIS bedrijventerreinen

| | |
|---|---|
| in de repo | `data/bewijs/bedrijventerreinen.json`, 735 kB |
| licentie, letterlijk uit dat bestand | *"De registratie op data.overheid.nl (ligging bedrijventerreinen, Interprovinciaal Overleg) vermeldt CC-0 1.0. **Op het WFS-endpoint staat geen licentieverklaring.**"* |
| klasse | **E** — en daarmee **niet** geschikt als eerste PR-product, tegen wat het onderzoek adviseerde |
| handeling | licentie-uitvraag bij IPO voor het WFS-kanaal |

### F1 · wetten.overheid.nl

| | |
|---|---|
| gemeten in fase 2 | HTTP 200 met uitsluitend een JS-challenge (*"Even geduld, wij controleren uw browser"*) |
| klasse | **F** voor machinale toegang |
| alternatief | `repository.overheid.nl/sru` (A7) en `officielebekendmakingen.nl` |

## Samenvatting

| klasse | n | bronnen |
|---|---|---|
| **A** — direct bruikbaar | **8** | PDOK Locatieserver, PDOK BAG WFS, PVGIS, 3DBAG, Enexis WFS, CBS OData, KOOP SRU, RVO-pagina's |
| **B** — na sleutel | **1** | EP-Online |
| **C** — na toestemming | **0** | — |
| **D** — betaald | **0** | geen enkele bron die fase 1 nodig heeft is betaald |
| **E** — recht onbevestigd | **2** | Capaciteitskaart, IBIS |
| **F** — niet beschikbaar | **1** | wetten.overheid.nl (machinaal) |

**Acht van de elf bronnen die fase 1 nodig heeft zijn vandaag bruikbaar, gratis en zonder
toestemming.** Dat is genoeg voor een eerste gebiedsrapport zonder congestiedata.

## Wat de directie moet doen — vier handelingen

| # | handeling | hoe | ontsluit | duur |
|---|---|---|---|---|
| 1 | **EP-Online-sleutel aanvragen** | `https://apikey.ep-online.nl/` — naam organisatie, type, e-mail, KvK | energielabel, labelverdeling, labelbenchmark | ~10 min |
| 2 | **GA4-toegang verlenen** | property delen met de ontwikkelomgeving | de vijf nieuwe events worden rapporteerbaar; zonder dit meten ze wel maar zien we niets | ~5 min |
| 3 | **OAuth-grant `webmasters.readonly`** | Search Console → Instellingen → Gebruikers | indexeringsredenen, ingediende sitemaps, beveiligingsrapport | ~5 min |
| 4 | **Brief naar het centrale dataloket** over de Capaciteitskaart | tekst klaarzetten, **niet verzenden zonder akkoord** | de netcongestiemodule van het rapport | besluit |

Handeling 1 tot 3 kosten samen **twintig minuten** en blokkeren geen van hen elkaar.

## Wat bewust niet is gedaan

Geen account aangemaakt namens de directie · geen externe aanvraag verzonden · geen dataset
gekocht · geen betaalde overeenkomst aangegaan · geen sleutel in git, documentatie of logs. Er
**zijn** nog geen sleutels; zodra ze er zijn horen ze in de omgevingsconfiguratie van het
dashboard, niet in deze repo.
