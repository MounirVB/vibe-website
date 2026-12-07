# DE HISTORISCHE NULMETING VAN DE GEOGRAFISCHE AS

**Status van dit document:** EIGEN METING, vastgelegd op 7 december 2026. Elke waarde hieronder is
overgenomen uit `data/seo/analytics/gsc-meting.json` — een echte Search Console-meting van
5 december 2026 — of uit het entiteitregister en de prozatekst die de afwijzing droeg. Er is niets
geschat en niets gereconstrueerd. Waar een uitsplitsing niet bestaat, staat dat erbij.

§1 van `12-opdracht-strategische-correctie.md` zegt:

> De historische resultaten van de 349 oude regionale pagina's worden niet langer gebruikt als
> categorische afwijzingsgrond voor de nieuwe datagedreven strategie.
>
> Behoud deze resultaten als historische nulmeting.

Dit document is die bewaarplaats. Het bestaat omdat een getal dat van rol verandert, zijn rol
ergens moet krijgen — anders verdwijnt het of blijft het stil doorwerken.

## Wat er precies is gemeten

Bron: `data/seo/analytics/gsc-meting.json`, property `sc-domain:vibeenergy.nl`, machtiging
`siteFullUser`, token 200. Periode 5 november tot 2 december 2026, 28 dagen, met een gekozen marge
van 3 dagen omdat Search Console de laatste dagen onvolledig aanlevert.

| grootheid | waarde | aggregatie |
|---|---|---|
| klikken, hele property | **127** | `byProperty` — de API telt deze rij zelf op |
| vertoningen, hele property | **14.548** | `byProperty` |
| CTR | **0,87 %** | `byProperty` |
| gemiddelde positie | **22,6** | `byProperty` |
| pagina's met data | **333** | `byPage` |
| klikken over die pagina's | 129 | `byPage` |
| vertoningen over die pagina's | 15.349 | `byPage` |
| zoekvragen | **821** | `byProperty` |

Het verschil tussen de twee aggregaties (−2 klikken, −801 vertoningen) is geen fout: één
zoekresultaatpagina kan meer dan één URL van deze site tonen, en `byPage` telt die vertoningen dan
dubbel waar `byProperty` ze één keer telt.

## De uitsplitsing die het verhaal verandert

| segment | zoekvragen | vertoningen | klikken | CTR |
|---|---|---|---|---|
| BRANDED | 2 | 114 | **45** | 39,5 % |
| NON_BRANDED | **819** | **9.219** | **2** | **0,02 %** |
| ONBEKEND | 0 | 0 | 0 | — |

**Dit is de belangrijkste regel van dit document.** Niet-merkgebonden zoekvragen leveren 9.219
vertoningen op en 2 klikken. De site wordt dus wél gevonden en wél getoond — 819 verschillende
zoekvragen raken hem — maar bij een gemiddelde positie van 22,6 staat hij op de derde
resultaatpagina, en daar wordt niet geklikt.

De som over de zoekvragen is een ONDERGRENS: Search Console laat zeldzame zoekvragen uit de
zoekvraaglijst weg, ook bij volledig bladeren. Het echte aantal niet-merkgebonden vertoningen is
dus hoger dan 9.219, niet lager.

## Wat de afwijzing zei, en wat er feitelijk staat

De grond onder `bedrijventerrein = AFWIJZEN` en `gemeente = UITSTELLEN` werd in de code steeds
samengevat als: *"349 pagina's, 29 klikken"*. Die formulering staat onder meer in
`scripts/seo/pseo/entiteiten.mjs` bij `adviesVoor()`, in `scripts/sync/scheduler/lagen.mjs` en in
`scripts/seo/pseo/pilot.mjs`.

Drie dingen zijn aan die samenvatting op te merken, en elk is nagemeten:

1. **Het getal 29 is niet het getal uit de meting van 5 december 2026.** Die meting geeft 127
   klikken over de hele property en 2 niet-merkgebonden klikken. Waar de 29 uit komt, is een
   eerdere GSC-export (het entiteitregister noemt als meetwijze "GSC-export 2026-08-28 t/m
   2026-11-27"). Die export zit niet in deze werkboom, dus de 29 is hier NIET na te rekenen. Dat
   is geen verwijt aan het getal — het is de reden dat dit document de wél narekenbare meting van
   5 december als nulmeting vastlegt.
2. **De meting zegt niet dat er geen vraag is.** 819 niet-merkgebonden zoekvragen raken deze site.
   Het entiteitregister zegt dat zelf ook: `Bedrijventerrein (IBIS)` draagt
   `zoekvraag_oordeel: AANGETOOND_STERK`. Het bezwaar stond in het veld ernaast,
   `commercieel: LAAG`, en dat is een waardering en geen meting van zoekvraag.
3. **De 349 pagina's waren geen bedrijventerreinpagina's.** Zij zijn de regiopagina's onder
   `regios/` — 337 gemeentepagina's en 12 provinciepagina's. Een meting over gemeentepagina's is
   bewijs over gemeentepagina's. Zij sloot 3.646 terreinpagina's uit die zij nooit heeft gemeten.

## Wat deze nulmeting voortaan WEL is

De rol van dit getal verandert van afwijzingsgrond naar ijkpunt. §10 van de opdracht vraagt precies
dat: *"Gebruik de oude 349 regionale pagina's als historische nulmeting. Meet de prestaties van de
nieuwe datagedreven pagina's afzonderlijk."*

Daarmee zijn de drempels waartegen de nieuwe pagina's zich moeten bewijzen, hier vastgelegd en
narekenbaar:

| wat de nieuwe pagina's moeten verslaan | nulmeting 2026-12-05 |
|---|---|
| gemiddelde positie | 22,6 |
| niet-merkgebonden CTR | 0,02 % |
| niet-merkgebonden klikken per 28 dagen | 2 |
| niet-merkgebonden vertoningen per 28 dagen | 9.219 (ondergrens) |
| pagina's met enige data in GSC | 333 van 439 INDEX-routes |

Dat laatste getal is een eigen bevinding: 333 van de 439 indexeerbare routes dragen data in Search
Console. De overige 106 hebben in deze 28 dagen geen enkele vertoning gehad, of vallen onder de
drempel waaronder Search Console niets rapporteert. Welke van de twee het is, is NIET GEMETEN —
`rijen_vastgelegd: false` in de bron, en met reden: de statische host serveert deze repository
vanaf de wortel, dus een volledige pagina- en zoekvraaglijst in `data/` zou op het publieke web
staan.

## Wat hier bewust niet staat

Geen uitsplitsing van de 127 klikken over `regios/` tegen de rest. Die uitsplitsing vraagt de
pagina-rijen, en die staan met reden niet in deze repository (zie hierboven). Wie haar nodig heeft,
haalt haar met `--csv` naar een pad buiten de gepubliceerde boom.

Geen voorspelling van wat de nieuwe pagina's gaan doen. Dit document is een nulmeting en geen
prognose; §10 vraagt de nieuwe pagina's AFZONDERLIJK te meten, en dat kan pas als zij er staan en
geïndexeerd zijn.
