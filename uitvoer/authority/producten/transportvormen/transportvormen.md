# Monitor alternatieve transportmogelijkheden

Wat een onderneming kan aanvragen wanneer er geen gewone transportcapaciteit is — per vorm, per netbeheerder, met de voorwaarde die de netbeheerder zelf publiceert.

Peildatum 2026-12-05. Stand: INTERN. Dit product is intern. Openbaar maken is niet toegestaan zolang transportvormenregister op publiek: false staat.

> Dit is geen aanvraag en geen toezegging. Wat hier staat, is wat een netbeheerder op zijn eigen pagina publiceert, met de datum waarop wij die pagina hebben gelezen.
>
> Dit is een landelijke regeling. Landelijk is GEEN lokale beschikbaarheid: hieruit volgt niet dat er op dit adres transportcapaciteit of een vergoeding te krijgen is.
>
> Een status in dit product gaat over het aanbod van de netbeheerder. Of een vorm op een afzonderlijke aansluiting kan, beslist de netbeheerder op de aanvraag — vaak per transformatorstation, en die koppeling staat niet in dit register.

## Kerncijfers

- **Transportvormen in het register** 39 vormen
  - Bron: Transportvormenregister 1.0.0 · gemeten 2026-11-30 · eenheid is (vorm × netbeheerder); 7 netbeheerders, 11 families
- **Netbeheerders waarvan pagina's zijn gemeten** 7 netbeheerders
  - Bron: Transportvormenregister 1.0.0 · gemeten 2026-11-30 · 11 gemeten pagina's, elk met HTTP-status en bytegrootte
- **Vormen met een aanvraag- of interesseroute op de gemeten pagina** 28 vormen
  - Bron: Transportvormenregister 1.0.0 · gemeten 2026-11-30
  - Let op: Aanvraagbaar betekent dat er een route bestaat, niet dat de aanvraag wordt toegekend.
- **Landelijke regelingen en kaders** 4 posten
  - Bron: Transportvormenregister 1.0.0 · gemeten 2026-11-30
  - Let op: Dit is een landelijke regeling. Landelijk is GEEN lokale beschikbaarheid: hieruit volgt niet dat er op dit adres transportcapaciteit of een vergoeding te krijgen is.
- **Gemeenten waarover de gebiedstoets is gedraaid** 342 gemeenten
  - Bron: CBS Gebiedsindelingen (data/geo/gemeenten.json) en het netbeheerderregister · gemeten 2026-12-05 · 10 daarvan leveren geen aanwijsbare netbeheerder op · herkomst AFGELEID
  - Let op: Voor 10 van de 342 gemeenten wijst het bewijsregister geen netbeheerder aan die als DE netbeheerder genoemd mag worden (zekerheid VERDEELD). Die gemeenten tellen bij geen enkele vorm mee. Dat is een onbepaalbaarheid en geen nul.
- **Vormen waarvan de meting of de brondatum te oud is** 3 vormen
  - Bron: Eigen beoordeling van Vibe Energy op de ophaaldata in het register · gemeten 2026-12-05 · grenzen: 180 dagen sinds de laatste ophaling, 365 dagen voor de datum op de bron zelf · herkomst AFGELEID

## Actualiteit

Elke vorm draagt de datum waarop zijn pagina is opgehaald. Op 2026-12-05 zijn 3 van de 39 vormen verouderd volgens de grenzen van 180 dagen (ophaling) en 365 dagen (datum op de bron zelf). Die twee grenzen zijn een keuze van Vibe Energy: netbeheerders publiceren geen actualiteitsbelofte.

## Vormen per status

- ██ 2 vormen — BESCHIKBAAR — Vandaag te gebruiken
- ████████████████████████ 25 vormen — VOORWAARDELIJK — Aan te vragen, met een harde voorwaarde
- ██ 2 vormen — PILOT — Alleen met eerste gebruikers
- ████ 4 vormen — AANGEKONDIGD — Aangekondigd, nog niet te contracteren
- ███ 3 vormen — NIET_BESCHIKBAAR — Kan hier niet
- ███ 3 vormen — ONBEKEND — Niet gemeten

_Bron: Transportvormenregister 1.0.0 · gemeten 2026-11-30_

## Vormen per familie

- ████████████████████████ 7 vormen — blokstroom
- ████████████████████████ 7 vormen — csc
- █████████████████████ 6 vormen — redispatch
- █████████████████ 5 vormen — reststroom
- ██████████████ 4 vormen — cbc
- ██████████ 3 vormen — congestiemanagement
- ██████████ 3 vormen — gto
- ███ 1 vormen — ato
- ███ 1 vormen — maatschappelijk_prioriteren
- ███ 1 vormen — opslag
- ███ 1 vormen — zonbalans

_Bron: Transportvormenregister 1.0.0 · gemeten 2026-11-30_

## Vormen per netbeheerder

- ████████████████████████ 13 vormen — Liander N.V
- ████████████████████ 11 vormen — Enexis Netbeheer B.V.
- ███████████████ 8 vormen — Stedin
- █████████ 5 vormen — Westland Infra Netbeheer B.V.
- ███████ 4 vormen — Coteq Netbeheer B.V.
- ██ 1 vormen — N.V. Rendo
- █ 0 vormen — TenneT TSO B.V.

_Bron: Transportvormenregister 1.0.0 · gemeten 2026-11-30_

## Welke familie bij welke netbeheerder

| | Liander N.V | Enexis Netbeheer B.V. | Stedin | Westland Infra Netbeheer B.V. | Coteq Netbeheer B.V. | N.V. Rendo | TenneT TSO B.V. |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ato | VOORWAARDELIJK (1) | VOORWAARDELIJK (1) | VOORWAARDELIJK (1) | VOORWAARDELIJK (1) | VOORWAARDELIJK (1) | niet gemeten | niet gemeten |
| blokstroom | VOORWAARDELIJK (1), PILOT (1) | VOORWAARDELIJK (1), NIET_BESCHIKBAAR (1) | VOORWAARDELIJK (1) | VOORWAARDELIJK (1) | ONBEKEND (1) | niet gemeten | niet gemeten |
| cbc | VOORWAARDELIJK (3) | VOORWAARDELIJK (1) | niet gemeten | niet gemeten | niet gemeten | niet gemeten | niet gemeten |
| congestiemanagement | niet gemeten | niet gemeten | niet gemeten | niet gemeten | niet gemeten | niet gemeten | niet gemeten |
| csc | VOORWAARDELIJK (2) | VOORWAARDELIJK (1) | VOORWAARDELIJK (3) | VOORWAARDELIJK (1) | niet gemeten | niet gemeten | niet gemeten |
| gto | VOORWAARDELIJK (1) | PILOT (1) | niet gemeten | niet gemeten | AANGEKONDIGD (1) | niet gemeten | niet gemeten |
| maatschappelijk_prioriteren | VOORWAARDELIJK (1) | VOORWAARDELIJK (1) | VOORWAARDELIJK (1) | niet gemeten | niet gemeten | VOORWAARDELIJK (1) | niet gemeten |
| opslag | niet gemeten | VOORWAARDELIJK (1) | niet gemeten | niet gemeten | niet gemeten | niet gemeten | niet gemeten |
| redispatch | VOORWAARDELIJK (2) | VOORWAARDELIJK (1) | VOORWAARDELIJK (1) | VOORWAARDELIJK (1) | niet gemeten | niet gemeten | niet gemeten |
| reststroom | AANGEKONDIGD (1) | AANGEKONDIGD (1) | AANGEKONDIGD (1) | NIET_BESCHIKBAAR (1) | ONBEKEND (1) | niet gemeten | niet gemeten |
| zonbalans | niet gemeten | NIET_BESCHIKBAAR (1) | niet gemeten | niet gemeten | niet gemeten | niet gemeten | niet gemeten |

_Een cel met "niet gemeten" betekent dat deze familie voor deze netbeheerder in de ronde van 2026-11-30 niet is onderzocht. Het register zegt dat zelf: afwezigheid in `netbeheerders` betekent niet dat die netbeheerder de vorm niet heeft. Er staat daarom geen streepje en geen nul._

_De 4 landelijke posten staan niet in deze tabel: zij horen bij geen enkele netbeheerder en zouden als kolomvulling lezen als lokale beschikbaarheid._

## Filters

- **Op status**: BESCHIKBAAR — Vandaag te gebruiken (2), VOORWAARDELIJK — Aan te vragen, met een harde voorwaarde (25), PILOT — Alleen met eerste gebruikers (2), AANGEKONDIGD — Aangekondigd, nog niet te contracteren (4), NIET_BESCHIKBAAR — Kan hier niet (3), ONBEKEND — Niet gemeten (3)
- **Op familie**: ato (1), blokstroom (7), cbc (4), congestiemanagement (3), csc (7), gto (3), maatschappelijk_prioriteren (1), opslag (1), redispatch (6), reststroom (5), zonbalans (1)
- **Op netbeheerder**: Liander N.V (13), Enexis Netbeheer B.V. (11), Stedin (8), Westland Infra Netbeheer B.V. (5), Coteq Netbeheer B.V. (4), N.V. Rendo (1), TenneT TSO B.V. (0)

## Methodologie

- De eenheid van dit register is (vorm × netbeheerder) en niet (vorm). Blokstroom bij Liander is niet hetzelfde product als Blokstroom bij Enexis: de gebieden, de tijdsblokken, de looptijd en de vraag of vast vermogen inwisselbaar is, verschillen aantoonbaar.
- Elke voorwaarde in dit product is een letterlijk citaat van de gemeten pagina. Er staat geen samengevatte voorwaarde in, want een samenvatting leest als een uitspraak van de netbeheerder.
- De statussen komen uit `_statusbetekenis` in het register. ONBEKEND is geen NIET_BESCHIKBAAR: het eerste zegt dat wij het niet weten, het tweede dat de netbeheerder het uitsluit.
- De gemeentetelling per vorm is een afgeleide van Vibe Energy. Zij draait `transportvormenVoorGemeente()` over alle gemeenten en telt in welke emmer de vorm valt. AANTOONBAAR gaat over het gebied en nooit over een afzonderlijke aansluiting.
- Er staat geen tarief in dit product, op één uitzondering: waar een netbeheerder zelf een tariefregel publiceert, staat die regel in de voorwaarden met de bron erbij. Rekenvoorbeelden op netbeheerderpagina's zijn geen gepubliceerd tarief en staan er niet in.
- Welke gebieden congestiegebied zijn, staat hier NIET. Dat gegeven zit in de Capaciteitskaart en die is voor een openbaar artefact geweigerd; zie de netcongestiemonitor.

## Wat hier niet in staat, en waarom

- **Niet vastgesteld** — TENNET. De site van TenneT antwoordt met HTTP 403 op een gewone GET, zowel via curl als via de fetch-laag. Er is dus GEEN ENKELE transportvorm of voorwaarde van TenneT zelf gemeten. Wat dit register over TenneT bevat, zijn uitspraken van andere netbeheerders.
- **Niet vastgesteld** — COTEQ. Op coteqnetbeheer.nl is geen productpagina voor transportvormen gevonden; de enige bronnen zijn twee nieuwsberichten uit 2025. Blokstroom, Reststroom, CSC, CBC en redispatch bij Coteq staan daarom op ONBEKEND of AANGEKONDIGD.
- **Niet vastgesteld** — RENDO. Op rendonetwerken.nl is geen eigen productpagina voor Blokstroom, Reststroom, CSC, CBC of een GTO gevonden. Dat een CSC en een biedplichtcontract bij Rendo bestaan, blijkt alleen indirect uit de congestieverzachterpagina; de voorwaarden ervan zijn niet gemeten.
- **Niet vastgesteld** — WELKE GEBIEDEN CONGESTIEGEBIED ZIJN. Veel vormen eisen 'binnen een congestiegebied'. Welke gebieden dat zijn, staat NIET in dit register. De capaciteitskaart van Netbeheer Nederland is in bronnen.mjs bewust GEWEIGERD: het hergebruiksrecht voor een commercieel klantrapport is niet schriftelijk bevestigd.
- **Niet vastgesteld** — WELK TRANSFORMATORSTATION BIJ EEN ADRES HOORT. Verschillende vormen (Blokstroom bij Enexis en Westland Infra, een GTO bij alle netbeheerders) worden per station of per transportverdeelstation beoordeeld. Die koppeling adres-station is niet gemeten en is niet uit een gemeentecode af te leiden.
- **Niet vastgesteld** — TARIEVEN EN VERGOEDINGEN. Behalve de tariefregel voor Blokstroom (25% van het reguliere tarief, bij Liander en Enexis gelijkluidend gemeten) publiceren de netbeheerders geen bedragen voor deze vormen: de vergoeding komt per contract tot stand. De rekenvoorbeelden op hun pagina's zijn geen tarieven.
- **Niet vastgesteld** — DE WETTEKSTEN. De Energiewet, de Netcode elektriciteit en de Systeemcode elektriciteit zijn in deze ronde NIET gelezen. Verwijzingen daarnaar (artikel 9.1, 1 MW, 60 MW, de drie categorieën van maatschappelijk prioriteren) staan hier zoals de netbeheerders ze weergeven.
- **Niet vastgesteld** — HET JAARTAL VAN DE OVERGANG CBC NAAR CSC BIJ ENEXIS. De pagina zegt 'begin mei' zonder jaartal.
- **Gemeten maar niet beoordeeld: Blindvermogen (congestieproduct) (liander)** — HTTP 200, 239116 bytes, opgehaald 2026-11-30. De inhoud is niet beoordeeld, dus er staat geen transportvorm voor in het register. https://www.liander.nl/grootzakelijk/energietransitie/congestieproducten/blindvermogen
- **Gemeten maar niet beoordeeld: Flexibel vermogen beschikbaar stellen (liander)** — HTTP 200, 167744 bytes, opgehaald 2026-11-30. De inhoud is niet beoordeeld, dus er staat geen transportvorm voor in het register. https://www.liander.nl/grootzakelijk/energietransitie/congestieproducten/flexibel-vermogen-beschikbaar-stellen
- **Gemeten maar niet beoordeeld: Energiehub (liander)** — HTTP 200, 166443 bytes, opgehaald 2026-11-30. De inhoud is niet beoordeeld, dus er staat geen transportvorm voor in het register. https://www.liander.nl/grootzakelijk/energietransitie/samenwerken/energiehub
- **Gemeten maar niet beoordeeld: Cablepooling (liander)** — HTTP 200, 149044 bytes, opgehaald 2026-11-30. De inhoud is niet beoordeeld, dus er staat geen transportvorm voor in het register. https://www.liander.nl/grootzakelijk/energietransitie/samenwerken/cablepooling
- **Gemeten maar niet beoordeeld: Vermogenssturing met RTI (Realtime Interface) (enexis)** — HTTP 200, 319817 bytes, opgehaald 2026-11-30. De inhoud is niet beoordeeld, dus er staat geen transportvorm voor in het register. https://www.enexis.nl/zakelijk/netcapaciteit/flexibiliteitsoplossingen/vermogenssturing-met-rti
- **Gemeten maar niet beoordeeld: Energiehub (stedin)** — HTTP 200, 103334 bytes, opgehaald 2026-11-30. De inhoud is niet beoordeeld, dus er staat geen transportvorm voor in het register. https://www.stedin.net/zakelijk/energietransitie/beschikbare-netcapaciteit/flexoplossingen/energiehub
- **Gemeten maar niet beoordeeld: Cable pooling (stedin)** — HTTP 200, 98211 bytes, opgehaald 2026-11-30. De inhoud is niet beoordeeld, dus er staat geen transportvorm voor in het register. https://www.stedin.net/zakelijk/energietransitie/beschikbare-netcapaciteit/flexoplossingen/cable-pooling
- **Gemeten maar niet beoordeeld: Energieopslagsystemen (stedin)** — HTTP 200, 106157 bytes, opgehaald 2026-11-30. De inhoud is niet beoordeeld, dus er staat geen transportvorm voor in het register. https://www.stedin.net/zakelijk/energietransitie/beschikbare-netcapaciteit/flexoplossingen/energieopslagsystemen
- **Gemeenten zonder aanwijsbare netbeheerder** — Voor 10 van de 342 gemeenten wijst het bewijsregister geen netbeheerder aan die als DE netbeheerder genoemd mag worden (zekerheid VERDEELD). Die gemeenten tellen bij geen enkele vorm mee. Dat is een onbepaalbaarheid en geen nul.

## Rechten, licentie en bronvermelding

Dit product is intern. Openbaar maken is niet toegestaan zolang transportvormenregister op publiek: false staat.

- **transportvormenregister** (de transportvormen, hun statussen en de letterlijke voorwaarden van de netbeheerders) — openbaar: nee. GEEN licentieverklaring gemeten. Het register draagt per pagina de URL, de ophaaldatum, de HTTP-status en de bytegrootte; het draagt geen licentie, en bronnen.mjs heeft voor deze bron geen post in RECHTEN (gemeten met grep op 3 december 2026, nul treffers).
- **netbeheerder_register** (welke netbeheerder bij een gemeente hoort, voor de telling over alle gemeenten) — openbaar: ja. eigen afgeleide. Netbeheergebieden: Public Domain Mark 1.0 (Stichting Mijnaansluiting.nl). Gemeentegrenzen: CC BY 4.0 (CBS Gebiedsindelingen 2026).
- **cbs_gebiedsindelingen** (de gemeentelijst en de provincie per gemeente, voor de gebiedstoets) — openbaar: ja. CC BY 4.0 (licentieverwijzing op de collectiewortel van de dienst)

- Voorwaarde: intern bruikbaar. Elke voorwaarde die in dit product staat, is een LETTERLIJK citaat van de gemeten pagina met de URL en de ophaaldatum eronder, en nooit een samenvatting die als uitspraak van de netbeheerder kan lezen. Openbaar maken vraagt eerst een licentiebesluit.

### Bronvermelding, letterlijk zoals voorgeschreven

Netbeheergebieden: Stichting Mijnaansluiting.nl. Gemeentegrenzen: CBS Gebiedsindelingen, CC BY 4.0.
CBS Gebiedsindelingen — CC BY 4.0

## Wat Vibe Energy hiermee doet

Vibe Energy zoekt per locatie uit welke van deze vormen aantoonbaar van toepassing is, welke gegevens de netbeheerder daarvoor vraagt en wat er technisch nodig is om eraan te kunnen meedoen.

- [Netcongestie en de vormen die er naast bestaan](/netcongestie.html) — de pagina op de website over congestie en de routes eromheen
- [Laten uitzoeken welke vorm hier van toepassing is](/aanvraag/index.html) — de aanvraagreis van Vibe Energy; geen capaciteit en geen vergoeding wordt beloofd

_Waarom deze belofte waargemaakt kan worden: Die belofte rust op dit register: per vorm staat er wat de netbeheerder eist en welke gegevens een klant moet aanleveren. Er wordt geen capaciteit en geen vergoeding beloofd._
