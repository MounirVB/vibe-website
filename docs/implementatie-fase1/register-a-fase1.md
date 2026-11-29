# Register A — de bronnen die fase 1 vandaag gebruikt

Dit register beschrijft uitsluitend wat de werkende Report Engine in
`scripts/rapport/` **op dit moment aanroept**. Niets hier is een voornemen. Elke regel is
gemeten op 29 november 2026, en waar een meting ontbreekt staat **NIET GEMETEN**.

Register B beschrijft de bronnen die de *volledige* Vibe Acquisition Engine nodig heeft. Dat is
een ander document met een ander doel: B is een inkooplijst, A is een inventaris.

**Kosten van register A samen: € 0.** Geen abonnement, geen sleutel, geen overeenkomst.

---

## Het drierechtenmodel

Elke bron draagt in `scripts/rapport/bronnen.mjs` drie rechten als veld, niet als afspraak:

| recht | betekent |
|---|---|
| `intern` | wij mogen het ophalen en intern verwerken |
| `klantrapport` | het mag in een document dat een klant ontvangt |
| `publiek` | het mag op een openbare pagina |

Een bron met `klantrapport: false` kan technisch perfect werken en wordt dan alsnog geweigerd. De
verantwoording in elk rapport toont die weigering mét de reden — zie
`feiten._geweigerd` en het blad "Wat wij bewust NIET hebben gebruikt".

---

## A1 · PDOK Locatieserver — **resolver, geen bron**

| | |
|---|---|
| endpoint | `https://api.pdok.nl/bzk/locatieserver/search/v3_1/free` |
| auth / kosten | geen / **€ 0** |
| gemeten 29-11 | HTTP 200. `Utrechtseweg 310 Arnhem` → 20 docs, `adresseerbaarobject_id=0202010000838007` |
| **rechten** | `intern: true`, **`klantrapport: false`**, `publiek: false` |
| **waarom beperkt** | geen licentieveld in de `openapi.json`, geen datasetrecord op data.overheid.nl. Gemeten in fase 2 |
| **nieuw gemeten 29-11** | **de Locatieserver geeft GEEN pand-identificatie.** Niet op `/free`, niet op `/lookup?fl=*`. En een onbekend veld in `fl` wordt **stil genegeerd** in plaats van afgewezen — je krijgt HTTP 200 met de standaardvelden en merkt niets |
| val | fuzzy: zegt nooit "niet gevonden". `numFound` 635.227 op een onzinvraag. Afgedekt door `adresmatch.mjs`, 19 tests |
| gebruikt voor | het vbo-id en het coördinaat opzoeken. Meer niet |

De architectuurregel staat als test in `rapport.test.mjs`: geen Locatieserver-veld mag het
klantdocument halen, en de Locatieserver mag niet als zelfstandige bron in de verantwoording staan.

## A2 · PDOK BAG WFS — `bag:verblijfsobject`

| | |
|---|---|
| endpoint | `https://service.pdok.nl/lv/bag/wfs/v2_0`, `typeNames=bag:verblijfsobject` |
| auth / kosten | geen / **€ 0** |
| licentie | **CC0 1.0** (`ows:AccessConstraints`), `ows:Fees = none` |
| rechten | intern ✓ · klantrapport ✓ · publiek ✓ |
| bronvermelding | Basisregistratie Adressen en Gebouwen (BAG), Kadaster |
| gemeten 29-11 | 1 feature op `identificatie=0202010000838007`: `pandidentificatie`, `oppervlakte=1741`, `gebruiksdoel="kantoorfunctie"`, `bouwjaar=1996`, `postcode`, `woonplaats`, `huisletter`, `toevoeging` |
| **de brug** | dit is de **enige** gemeten route van een adres naar een pand-id. Zie A1 |
| val | gebruik `fes:Filter`, nooit `cql_filter` |
| gebruikt voor | pand-id, oppervlakte, gebruiksdoel, en de **adresregel in het rapport** |

## A3 · PDOK BAG WFS — `bag:pand`

| | |
|---|---|
| gemeten 29-11 | `identificatie=0202100000238191` → `bouwjaar=1996`, `status`, `gebruiksdoel`, `oppervlakte_min/max=1741`, **`aantal_verblijfsobjecten=1`** |
| rechten | identiek aan A2 |
| **kritiek veld** | `aantal_verblijfsobjecten` is de **enige** bron voor de complexvraag. De zoektreffers van A1 zijn dat NIET: dezelfde vraag gaf er twintig terwijl het pand er één heeft |
| gebruikt voor | bouwjaar, gebruiksdoel, oppervlakteband, en de toeschrijving van het dak |

## A4 · 3DBAG — dakgeometrie

| | |
|---|---|
| endpoint | `https://api.3dbag.nl/collections/pand/items/NL.IMBAG.Pand.<id>` |
| auth / kosten | geen / **€ 0** |
| licentie | **CC BY 4.0** |
| **verplichte credit** | letterlijk `© 3DBAG door tudelft3d en 3DGI`; in gedrukte media de uitgebreide variant met verwijzing naar `3dbag.nl`; bij een dakvisual rechtsonder in de kaart |
| rechten | intern ✓ · klantrapport ✓ · publiek ✓ — **mits de credit meegaat** |
| **nieuw gemeten 29-11** | **de kale pand-identificatie geeft HTTP 404.** Alleen `NL.IMBAG.Pand.<id>` geeft 200. Dit kostte mij een valse lege staat: elk dak werd "zit niet in de collectie" |
| gemeten velden | `b3_opp_dak_plat=657,64`, `b3_opp_dak_schuin=142,74`, `b3_opp_grond=788,4`, `b3_dak_type="slanted"`, `b3_h_dak_50p=45,15`, **`b3_h_maaiveld=25,36`**, `b3_bouwlagen=null`, `b3_is_glas_dak=false` |
| **nieuw gemeten 29-11** | **`b3_h_dak_50p` is hoogte boven NAP, niet boven de grond.** Zonder `b3_h_maaiveld` eraf stond een pand van 19,8 m als 45,2 m in het rapport |
| val (fase 2) | `b3_bouwlagen` is `null` boven vijf verdiepingen. `b3_opp_dak_plat` kan tot +99,6 % afwijken van de LoD2.2-geometrie — daarom tonen wij plat en schuin **apart**, met het voorbehoud erbij |
| val | 404 betekent ook "recente nieuwbouw, nog niet in deze collectie". Dat is iets anders dan "geen dak", en het rapport zegt dat met zoveel woorden |

## A5 · PVGIS — opbrengstindicatie

| | |
|---|---|
| endpoint | `https://re.jrc.ec.europa.eu/api/v5_2/PVcalc` |
| auth / kosten | geen / **€ 0** |
| licentie | EC-hergebruiksbesluit 2011/833/EU, CC BY 4.0 — **met voorbehoud**: er staat geen licentietekst op de bron zelf, en de EC-kennisgeving scopet zich op *"this website"* |
| rechten | intern ✓ · klantrapport ✓ — **uitsluitend als eigen berekening** |
| **de voorwaarde** | het rapport presenteert een **eigen berekening** met PVGIS-SARAH3 als invoerstap, niet een herpublicatie van de stralingsreeks. De vijf rekenstappen staan afzonderlijk in het document, met per stap de bron |
| gemeten | `E_y` aanwezig; alle vier de aannames (hoek, azimut, verlies, modelversie) reizen mee in `waarde.aannames` |
| open vraag | de juridische bevestiging staat nog uit. Zolang die uitblijft: geen PVGIS-getal als kale opbrengstbelofte in een offerte |
| noot | `re.jrc.ec.europa.eu/robots.txt` = `Disallow: /`. Dat gaat over crawlen, niet over de API, maar het hoort hier genoteerd |

## A6 · CBS OData — bedrijvigheid

| | |
|---|---|
| host | `https://datasets.cbs.nl/odata/v1/CBS/81575NED` — **niet** `odata4.cbs.nl`, die resolveert niet |
| auth / kosten | geen / **€ 0** |
| licentie | **CC BY 4.0** (`Properties.License`) |
| bronvermelding | `CBS, CC BY 4.0` + de tabel-id + de `Unit` uit `MeasureCodes` |
| in de repo | `data/bewijs/vestigingen.json` en `data/bewijs/bedrijfstakken.json`, peilperiode `2026JJ00`, opgehaald 10 resp. 12 oktober 2026 |
| gebruikt voor | **alleen de gebiedsrapportage.** In een pandrapportage is het aantal vestigingen in de gemeente ruis |
| val | een locatiequotiënt op een kleine teller zegt niets. Het bewijsbestand markeert zelf welke takken publiceerbaar zijn (`lq_publiceerbaar`); de module toont alleen die |

## A7 · BZK Bestuurlijke Grenzen — gemeente en provincie

| | |
|---|---|
| in de repo | `data/geo/gemeenten.json` (342), `data/geo/provincies.json` (12), `data/geo/bron.json` |
| geleverd via | de PDOK Locatieserver, ophaaldatum 10 oktober 2026 |
| licentie | PDOK/BZK open data, bronvermelding verplicht |
| **presentatie** | de **dataset** staat voorop in de verantwoording, het kanaal tussen haakjes: *"BZK Bestuurlijke Grenzen (geleverd via PDOK Locatieserver v3_1)"*. De Locatieserver draagt zelf geen licentie; Bestuurlijke Grenzen wel |
| val | het register verandert bij herindelingen, doorgaans per 1 januari. **Vóór elke release opnieuw ophalen** |

## A8 · Netbeheerderregister — eigen afgeleide

| | |
|---|---|
| in de repo | `data/bewijs/netbeheerders.json`, 342 gemeenten, bron_datum 10 oktober 2026 |
| herkomst | eigen afgeleide uit open netbeheergebieden × gemeentegrenzen, met steekproefpunten per gemeente |
| zekerheidsklassen | `EENDUIDIG`, `OVERWEGEND`, `VERDEELD`, `GESPLITST` |
| **gedragsregel** | bij alles behalve `EENDUIDIG` noemt het rapport **beide** netbeheerders en **maakt geen keuze**. Een aansluiting hangt aan een adres, niet aan een gemeente |
| rechten | intern ✓ · klantrapport ✓ · publiek ✓ |

## A9 · Eigen projectregister

| | |
|---|---|
| in de repo | `scripts/projecten.json` (16) en `data/bewijs/projecten-geo.json` |
| gedragsregel | een project uit een andere regio wordt **nooit** als lokale ervaring opgevoerd. Geen project in de gemeente → de provincie, mét het voorbehoud; geen project in de provincie → een eerlijke lege staat |
| poort | poort 15 van de SEO-keten kruist beide bestanden in beide richtingen plus `projecten_totaal` |

---

## De bronnen die fase 1 BEWUST NIET gebruikt

Deze staan in elk rapport op het verantwoordingsblad, met de reden. Ze verdwijnen niet uit het
document; ze verschijnen erin als ontbrekend.

| bron | welk gegeven | waarom niet | wat het zou kosten om het aan te zetten |
|---|---|---|---|
| **EP-Online** | energielabel | registerrecord: `license_title = "Geen open licentie"`. Een API-sleutel ontsluit het label **intern**; voor een klantrapport is losse toestemming van RVO nodig | sleutel: 10 minuten. Toestemming: een brief, zie `aanvraagmails.md` |
| **Capaciteitskaart Netbeheer Nederland** | congestiestatus | hergebruiksrecht voor een commercieel rapport niet schriftelijk bevestigd | één brief naar het centrale dataloket |
| **IBIS bedrijventerreinen** | gebiedskenmerk bedrijventerrein | **mag wél** (CC-0 volgens het IPO-registerrecord) maar is nog niet in een module verwerkt | ontwikkelwerk, geen toestemming |
| **TenneT** | hoogspanningsnet | *"Alle rechten zijn voorbehouden"* — **harde grens**, uit elke publicatielaag houden | niets; dit blijft dicht |

---

## Wat dit register NIET vaststelt

| onderwerp | waarom niet |
|---|---|
| **rate limits van PDOK, 3DBAG en PVGIS** | **NIET GEMETEN.** Een belastingtest is een destructieve test en valt buiten de opdracht. De engine doet maximaal vier externe aanroepen per rapport en heeft een timeout van 15 s met één herhaling |
| **de landelijke vulgraad van `b3_opp_dak_*`** | **NIET GEMETEN.** Vier panden gemeten, alle vier gevuld. Een landelijke telling vraagt het bulkbestand |
| **of de 3DBAG-collectie recente nieuwbouw stelselmatig mist** | de 404 is gemeten op één pand in een eerdere ronde; de omvang van het gat is **NIET GEMETEN** |
| **de juridische status van een PVGIS-getal in een offerte** | dat is een juridische vraag, geen meting. Hij staat open |

---

## Kosten per rapportage

| post | bedrag | basis |
|---|---|---|
| externe API-aanroepen | **€ 0** | vier aanroepen, alle vier gratis en zonder abonnement |
| lokale bronnen | **€ 0** | in de repository |
| generatie en PDF | verwaarloosbaar | Chrome headless, circa twee seconden per rapport inclusief de hoogtemeting |
| **totaal** | **€ 0** | |
