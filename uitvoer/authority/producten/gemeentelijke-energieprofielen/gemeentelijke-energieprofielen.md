# Gemeentelijke energieprofielen

Per gemeente: hoeveel panden er staan, uit welke bouwjaren, hoeveel zonvermogen er al op de daken ligt, hoeveel bedrijventerrein er is — en wat er níet is gemeten, met de reden.

Peildatum 2026-12-08. Stand: INTERN. Elke bron van dit product staat in RECHTEN op publiek: true. Het product wordt tóch uitsluitend naar uitvoer/authority/ geschreven: die map wordt niet geserveerd (railpack.json sluit `uitvoer` en `uitvoer/**` uit) en publiceren is in deze ronde niet toegestaan.

> Dit product gaat over GEBIEDEN. Het zegt niets over een afzonderlijk pand, een afzonderlijke aansluiting of een afzonderlijke eigenaar.
>
> Een landelijke som in dit product loopt over de gemeenten met een profiel en niet over Nederland: over 342 van de 342 gemeenten.
>
> Waar een getal ontbreekt, staat de reden. Er staat nergens een nul die "niets gemeten" betekent.

## Kerncijfers

- **Gemeenten met een profiel** 342 gemeenten
  - Bron: data/gebiedsprofielen/index.json · gemeten 2026-12-08 · over 342 van de 342 gemeenten · herkomst AFGELEID
- **Panden in de gemeenten met een profiel** 11.464.503 panden
  - Bron: PDOK BAG WFS (bag:pand), opgeteld over de gemeenteprofielen · gemeten 2026-12-03 · over 342 van de 342 gemeenten · herkomst BEREKEND
  - Let op: De profielen dragen twee peildata (2026-12-01 en 2026-12-02 en 2026-12-03); een som loopt dus over twee dagen.
- **Opgesteld zonvermogen** 23.965.175 kWp
  - Bron: CBS (tabel 85005NED), opgeteld over de gemeenteprofielen · gemeten 2026-12-03 · over 342 van de 342 gemeenten; 342 profielen dragen dit veld · herkomst BEREKEND
  - Let op: De CBS-post is het vermogen MINUS de installaties groot op veld (A050178); dit gaat dus over daken en niet over zonneparken.
- **Zonne-installaties** 3.322.718 installaties
  - Bron: CBS (tabel 85005NED), opgeteld over de gemeenteprofielen · gemeten 2026-12-03 · over 342 van de 342 gemeenten · herkomst BEREKEND
- **Bedrijventerreinen** 3.646 terreinen
  - Bron: IBIS Bedrijventerreinen via WFS op warmteatlas.nl (GeoServer, aanbieder RVO) · gemeten 2026-10-10 · over 338 van de 338 gemeenten die in IBIS een terrein hebben; peiljaren 2022 (311), 2024 (3335). Deze som loopt alleen over gemeenten met een profiel, dus over 342 van de 342 gemeenten · herkomst BEREKEND
  - Let op: 88 van de 3.744 features in de bron droegen geen gemeentesleutel en zijn overgeslagen; 10 vielen buiten het gemeenteregister.
- **Bruto oppervlakte bedrijventerrein** 104.438,8 ha
  - Bron: IBIS Bedrijventerreinen via WFS op warmteatlas.nl (GeoServer, aanbieder RVO) · gemeten 2026-10-10 · over 338 van de 338 gemeenten die in IBIS een terrein hebben; over 342 van de 342 gemeenten · herkomst BEREKEND

## Actualiteit

342 van de 342 gemeenten hebben een profiel. De peildatum staat per profiel; in deze ronde is dat 2026-12-01 of 2026-12-02 of 2026-12-03. De terreinenlaag draagt een eigen datum (2026-10-10) en een eigen peiljaar per terrein.

## Panden per bouwjaarklasse

- ████████████ 1.621.807 panden — tot 1945
- ████████████████████████ 3.173.876 panden — 1945–1974
- ██████████████████ 2.416.094 panden — 1975–1991
- ████████████ 1.595.434 panden — 1992–2005
- ███████ 893.761 panden — 2006–2014
- █████████████ 1.756.310 panden — 2015 en later
- █ 0 panden — bouwjaar na 2026
- █ 7.221 panden — bouwjaar niet in de bron

_Bron: PDOK BAG WFS (bag:pand), opgeteld over de gemeenteprofielen · gemeten 2026-12-03 · over 342 van de 342 gemeenten_

## Tien gemeenten met het meeste opgestelde zonvermogen

- ████████████████████████ 332.921 kWp — Amsterdam
- ███████████████████████ 324.739 kWp — Rotterdam
- ████████████████████ 282.414 kWp — Tilburg
- ███████████████████ 267.976 kWp — Venlo
- ███████████████████ 259.290 kWp — Land van Cuijk
- █████████████████ 242.018 kWp — Almere
- █████████████████ 239.587 kWp — Utrecht
- █████████████████ 239.055 kWp — Eindhoven
- █████████████████ 237.449 kWp — Meierijstad
- ███████████████ 211.333 kWp — Groningen

_Bron: CBS (tabel 85005NED) · gemeten 2026-12-02 · 342 van de 342 gemeenten dragen dit veld_

## Tien gemeenten met de grootste gemiddelde installatie

- ████████████████████████ 26,76 kWp per installatie — Westerwolde
- ████████████████████ 22,2 kWp per installatie — Zeewolde
- ███████████████████ 21,08 kWp per installatie — Druten
- ██████████████████ 20,1 kWp per installatie — Borsele
- ██████████████████ 19,66 kWp per installatie — Winterswijk
- ███████████████ 16,21 kWp per installatie — Zwijndrecht
- ██████████████ 16,06 kWp per installatie — Reimerswaal
- ██████████████ 15,36 kWp per installatie — Noordoostpolder
- █████████████ 14,71 kWp per installatie — Baarle-Nassau
- █████████████ 14,53 kWp per installatie — Nederweert

_Bron: Eigen berekening van Vibe Energy op CBS (tabel 85005NED) · gemeten 2026-12-08 · 342 van de 342 gemeenten dragen dit veld_

## Tien gemeenten met het meeste bruto bedrijventerrein

- ████████████████████████ 8.232,2 ha — Rotterdam
- ████████ 2.865,5 ha — Amsterdam
- ██████ 2.154,4 ha — Moerdijk
- █████ 1.637,4 ha — Eemsdelta
- █████ 1.555,3 ha — Haarlemmermeer
- ████ 1.533,9 ha — Terneuzen
- ████ 1.525,4 ha — Sittard-Geleen
- ████ 1.506,9 ha — Venlo
- ████ 1.443 ha — Tilburg
- ████ 1.217,3 ha — Lelystad

_Bron: IBIS Bedrijventerreinen via WFS op warmteatlas.nl (GeoServer, aanbieder RVO) · gemeten 2026-10-10 · 338 van de 342 gemeenten dragen dit veld_

## Opgesteld zonvermogen per gemeente

De kaart staat in de HTML-vorm van dit product. 342 punten, Elk punt staat op de centroïde van de gemeente en niet op haar grens: het bronbestand draagt geen polygoon. De OPPERVLAKTE van een punt is evenredig met het vermogen (de radius is de wortel ervan), zodat het verschil niet wordt overdreven.

_Bron: CBS (tabel 85005NED) voor de waarde; CBS Gebiedsindelingen voor de centroïde · gemeten 2026-12-03_

## Filters

- **Op provincie**: Drenthe (12), Flevoland (6), Fryslân (18), Gelderland (51), Groningen (10), Limburg (31), Noord-Brabant (56), Noord-Holland (44), Overijssel (25), Utrecht (26), Zeeland (13), Zuid-Holland (50)
- **Op netbeheerder**: Enexis (130), Liander (130), Stedin (71), Westland Infra (1), Geen netbeheerder aanwijsbaar (10)

## Methodologie

- Elk getal is in dít gebied geteld en draagt erbij over hoeveel objecten het gaat. Waar wij niet konden tellen, staat de reden — geen kencijfer uit een ander gebied en geen steekproef die naar dit gebied is opgerekt.
- Welke velden hier mogen staan, beslist `voorAuthority()` in scripts/rapport/gebiedsprofielen/profiel.mjs. Die projectie laat alleen velden door die in het veldenboek publiek zijn én waarvan de bron in RECHTEN op publiek: true staat, en zij levert de creditregel per veld mee.
- De pandtelling is een `fes:Intersects` op `bag:pand` binnen de gemeentegrens, geteld met resultType=hits. Het is dus geen bbox maar de echte grens.
- Het opgestelde zonvermogen is CBS-post E007161 minus A050178 (groot op veld) uit tabel 85005NED over periode 2025JJ00. De noemer is een INSTALLATIE en geen pand.
- De bedrijventerreinen komen uit IBIS via de WarmteAtlas-WFS. Het peiljaar staat per terrein, omdat de laag 2024 en 2022 mengt; daarom draagt elk terreincijfer zijn peiljaar in de dekking.
- Een gebiedstelling is nooit een uitspraak over een afzonderlijk pand.

## Wat hier niet in staat, en waarom

- **grondvlak_som_m2 — ontbreekt in 342 van de 342 profielen** — dit gebied heeft 167.830 panden en het budget staat op 0. Een volledige geometrie-ophaling is gemeten op 555 kB per 869 panden; voor dit gebied is dat tientallen megabytes. Een steekproef zou hier een extrapolatie worden en die geven wij niet.
- **dakoppervlak_som_m2 — ontbreekt in 342 van de 342 profielen** — de BAG draagt geen dakoppervlak. Het staat in de 3DBAG, en die levert het per pand: via de API bbox-only en 4.905 B per pand (gemeten), via de bulktegels ongeveer 1.061 B per pand gezipt (gemeten op twee tegels). Voor dit gebied is die route niet gedraaid.
- **dakoppervlak_plat_m2 — ontbreekt in 342 van de 342 profielen** — de BAG draagt geen dakoppervlak. Het staat in de 3DBAG, en die levert het per pand: via de API bbox-only en 4.905 B per pand (gemeten), via de bulktegels ongeveer 1.061 B per pand gezipt (gemeten op twee tegels). Voor dit gebied is die route niet gedraaid.
- **dakoppervlak_schuin_m2 — ontbreekt in 342 van de 342 profielen** — de BAG draagt geen dakoppervlak. Het staat in de 3DBAG, en die levert het per pand: via de API bbox-only en 4.905 B per pand (gemeten), via de bulktegels ongeveer 1.061 B per pand gezipt (gemeten op twee tegels). Voor dit gebied is die route niet gedraaid.
- **gebruiksdoel_posten — ontbreekt in 342 van de 342 profielen** — de gebruiksfunctie is voor dit gebied niet geteld. Het veld `gebruiksdoel` bestaat in `bag:pand`, maar op de telroute worden de panden niet opgehaald.
- **zonpotentieel: Theoretisch dakoppervlak — ontbreekt in 342 van de 342 profielen** — de som van het platte en het schuine dakvlak is niet gemeten. De BAG draagt dit gegeven niet — die levert de pandcontour, en dat is de projectie van het dak op de grond.
- **zonpotentieel: Geometrisch bruikbaar dakvlak — ontbreekt in 342 van de 342 profielen** — niet vastgesteld. Wat van een dak bruikbaar is, volgt uit dakranden, obstakels, lichtstraten, schaduw en de opstelling van de rijen, en dat is een meting PER DAKVLAK. Deze repo heeft die meting niet voor een gebied, en een aftrekpercentage zou hier een aanname als meting presenteren.
- **zonpotentieel: Panden die het onderzoeken waard zijn — ontbreekt in 342 van de 342 profielen** — niet geteld: hiervoor is per pand een dakoppervlak nodig én een drempel die expliciet is gekozen. Zonder drempel is "te onderzoeken" geen telling maar een mening.
- **zonpotentieel: Financieel haalbaar vermogen — ontbreekt in 342 van de 342 profielen** — niet berekend. Wat zich terugverdient hangt af van de opbrengst op het coördinaat, de aansluiting, het verbruikspatroon, de prijs van het moment en het contract. Dat zijn gegevens van één object en van één eigenaar; over een gebied bestaan ze niet. De financiële engine van deze repo rekent daarom per object en niet per gebied.

## Rechten, licentie en bronvermelding

Elke bron van dit product staat in RECHTEN op publiek: true. Het product wordt tóch uitsluitend naar uitvoer/authority/ geschreven: die map wordt niet geserveerd (railpack.json sluit `uitvoer` en `uitvoer/**` uit) en publiceren is in deze ronde niet toegestaan.

- **pdok_bag_wfs** (de pandtelling en de bouwjaarverdeling per gemeente, en sinds 8 december 2026 ook de panden BINNEN de terreingrenzen: hun aantal, hun grondvlak, hun bouwjaren en hun gebruiksmix) — openbaar: ja. CC0 1.0 (ows:AccessConstraints), ows:Fees = none
- **cbs** (het opgestelde zonvermogen en het aantal installaties (tabel 85005NED)) — openbaar: ja. CC BY 4.0 (Properties.License)
- **ibis** (de bedrijventerreinen per gemeente met hun oppervlakte en peiljaar uit het REGISTER, en sinds 8 december 2026 ook de INGETEKENDE grens per terrein — de oppervlakte die daaruit volgt, het verschil met de administratieve oppervlakte, en de grens waarbinnen de BAG-panden zijn geteld) — openbaar: ja. CC-0 1.0 volgens het registerrecord van het Interprovinciaal Overleg
- **cbs_gebiedsindelingen** (de gemeentelijst en de provincie per gemeente) — openbaar: ja. CC BY 4.0 (licentieverwijzing op de collectiewortel van de dienst)
- **netbeheerder_register** (welke netbeheerder bij de gemeente hoort) — openbaar: ja. eigen afgeleide. Netbeheergebieden: Public Domain Mark 1.0 (Stichting Mijnaansluiting.nl). Gemeentegrenzen: CC BY 4.0 (CBS Gebiedsindelingen 2026).

- Voorwaarde: altijd met de tabel-id en, waar de tabel er een draagt, de eenheid uit MeasureCodes
- Voorwaarde: altijd met het peiljaar erbij; de bulkbestanden lopen achter op de dienst

### Bronvermelding, letterlijk zoals voorgeschreven

Basisregistratie Adressen en Gebouwen (BAG), Kadaster
CBS, CC BY 4.0
IBIS Bedrijventerreinen, Interprovinciaal Overleg
CBS Gebiedsindelingen — CC BY 4.0
Netbeheergebieden: Stichting Mijnaansluiting.nl. Gemeentegrenzen: CBS Gebiedsindelingen, CC BY 4.0.

## Wat Vibe Energy hiermee doet

Vibe Energy meet per pand en per aansluiting wat een gebiedstelling niet kan zeggen: het dakvlak, de opbrengst op het coördinaat, het verbruikspatroon en de aansluiting.

- [Energieadvies voor één pand](/energieadvies.html) — wat een gebiedstelling niet kan zeggen: het dakvlak, de opbrengst en de aansluiting van dit object
- [Een rapportage aanvragen](/aanvraag/index.html) — de aanvraagreis van Vibe Energy; wij vragen geen jaarverbruik en geen meterstand

_Waarom deze belofte waargemaakt kan worden: Die belofte rust op de dakscan en de rekenkern van deze repository, die per object rekenen. Dit product noemt juist de vier sporten van de zonladder die over een gebied NIET bestaan._
