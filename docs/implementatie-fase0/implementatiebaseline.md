# Implementatiebaseline — één actuele uitvoeringsversie

De twee onderzoeksdossiers blijven **ongewijzigd** als historische versie. Dit document is de
enige versie die als implementatie-instructie geldt. Waar het van het onderzoek afwijkt, staat
waarom.

Historie: `docs/seo-geo-strategy/` (fase 1, 71 bestanden) en `docs/seo-geo-strategy-fase2/`
(fase 2, 70 bestanden). **Beide staan in de onderzoeksbranch `onderzoek/seo-geo-20261129` en zijn
daar niet gecommit** — zie de blokkade `BL-07`.

## 1. De twaalf tegenstrijdigheden uit §7, opgelost

| # | de tegenstrijdigheid | de stand nu | hoe vastgesteld |
|---|---|---|---|
| 1 | Licentie bedrijventerreinmonitor | **ONBEVESTIGD.** `data/bewijs/bedrijventerreinen.json` zegt zelf: *"De registratie op data.overheid.nl … vermeldt CC-0 1.0. Op het WFS-endpoint staat geen licentieverklaring."* De eigen regel is "het kanaal is de licentie", dus dit product mag **niet** als eerste PR-product | gelezen in het repobestand |
| 2 | Licentie Capaciteitskaart | **OPEN, niet geblokkeerd.** Het dataproduct staat in de open omgeving met `restricted: false`; de bevestiging is één brief. Niet nodig voor fase 0 | fase-2-bevinding, niet hermeten |
| 3 | DNS-prioriteitsvolgorde | **apex → wildcard → mail → subdomein.** De apex is het dringendst omdat echte bezoekers worden geweigerd en Googlebot niet | zelf gemeten, zie §2 |
| 4 | Het NXDOMAIN-criterium | **VERVALLEN.** Er bestaat een wildcard `*.vibeenergy.nl → 213.249.67.37`; verwijderen van een CNAME levert nooit NXDOMAIN. Het juiste criterium is: dezelfde respons als een willekeurige niet-bestaande naam, en geen `x-ghl-*`-headers meer | `dig +short '*.vibeenergy.nl'` |
| 5 | Non-branded nulmeting | **66,0 niet-merkklikken per kwartaal** (114 over 159 dagen, paginakant). Het eerdere doel van ≥25 lag **onder** de nulstand en is naar ≥85 bijgesteld | fase-2-correctie `BV-1`, niet hermeten |
| 6 | Herberekende prioriteiten | rang 1 is **de twee formulieren terugzetten** (77,8), niet de vastgoed-as (van 79,0 naar 66,0) | fase-2-correctie `BV-2` |
| 7 | Zeven afwijkingen van de baseline | `AF-1` t/m `AF-7`; **`AF-2`, `AF-3`, `AF-5` en `AF-6` zijn in deze fase afgehandeld** — zie §3 | dit document |
| 8 | Acht overgenomen reviewbevindingen | het fase-2-register noemt zeven; bij natellen zijn het **acht** (`BV-1` t/m `BV-8`) | nageteld |
| 9 | De twee fatale ketenbreuken | **B2 is gedicht** met `adresmatch.mjs` en 14 tests. **B1 kan hier niet optreden** (`haal-netbeheerder.mjs` gebruikt geen `cql_filter`). **B6 bestaat hier niet** (`eancodeboek` alleen als link in content) | gemeten, zie de hergebruiksmatrix |
| 10 | Positie van de Report Engine | **naar voren**, per directiebesluit. Fase 0 legt de interfaces vast; fase 1 bouwt | §24 van de opdracht |
| 11 | De sitemap-screenshot | **NIET AANGELEVERD.** Opnieuw gezocht: hele home tot vier niveaus, alle afbeeldingen sinds 2026-11-28, alle exports met `sitemap` of `index` in de naam. Niets. De **live** sitemap is wel gemeten en is sluitend: 431 URL's = 431 INDEX-routes, nul gaten | `find` over de home |
| 12 | De werkelijke MVP-afhankelijkheden | **twee**, en beide zijn één goedkeuring: productiecode mogen wijzigen (§52) en GA4-toegang om de events te rapporteren | zie het blokkaderegister |

## 2. De apexmeting, herzien

Mijn eigen fase-2-bevinding was op **twee** punten onjuist. De gemeten stand, met
`scripts/seo/qa-host.mjs`:

| client | apex | www |
|---|---|---|
| **Chrome/131.0.0.0** (wat echte Chrome stuurt) | **403** | 200 |
| `Chrome/131.0` (tweedelig, geen echte browser) | 301 | 200 |
| `Chrome/99.0.0.0` | 301 | 200 |
| **Chrome/120.0.0.0** | **403** | 200 |
| Firefox 118, 120, 122 | 301 | 200 |
| **Firefox 124, 126, 128, 130, 132** | **400** | 200 |
| Firefox 135 | 301 | 200 |
| Safari 17, iOS 17, Android Chrome | 301 | 200 |
| **Googlebot, Bingbot** | **301** | 200 |

**Het is geen versiegrens maar een patroontreffer op de UA-string**, vermoedelijk een verouderde
WAF- of blocklistregel op de legacy nginx-host. Twee correcties op wat ik eerder schreef:

1. Niet "moderne Firefox": Firefox 135 komt er wél door en Firefox 124 niet.
2. Mijn Chrome-meting van 301 gebruikte een **tweedelige** versiestring die geen echte browser
   verstuurt. Echte Chrome stuurt vier delen en krijgt **403**. De werkelijke impact is dus
   grofweg **alle Chrome-bezoekers**, niet een deel van de Firefox-bezoekers.

Pad en query blijven bij de 301 wél behouden, ook met querystring. De keten is twee hops
(`http` → `https` → `www`), wat acceptabel is.

## 3. Wat in deze fase is doorgevoerd

| commit | wat |
|---|---|
| `c350216` | Projectclaims uit de projectbron. 326 onwaar genoemde gemeenten weg; 6 van 350 regio-URL's kregen een nieuwe `lastmod` |
| `ccb8fcf` | Poort 17 (samengestelde claims) en 18 (sjabloonuniciteit na normalisatie), met drie mutatiescenario's die ze rood krijgen |
| `f0caf5a` | Conversiepropositietabel, een echt formulier op `/energieadvies`, poort 13 strenger. 698 misleidende CTA's weg |
| `1be5242` | `adresmatch.mjs` met 14 tests; `haal-geo.mjs` keurt de treffer in plaats van erop te vertrouwen |
| *deze* | Conversiemeting: vijf nieuwe events plus attributie, met vijf privacyregressietests |

**Afgehandelde afwijkingen:** `AF-2` (de drie beveiligingsrisico's hebben nu een criterium en een
meting), `AF-3` (de poortlijst op de vastgoedketen — voor zover die hier bestaat), `AF-5`
(onverminderd open: de enumeratie is fase-2-werk), `AF-6` (vastgelegd in ADR-001).

Correctie op dat laatste: `AF-5` is **niet** afgehandeld. De enumeratie van 32 entiteiten,
9 gebiedstypen en 19 vastgoedtypen hoort bij de datalaag en is fase-2-werk. Hij staat als
`DATA-00` in de requirementsmatrix.

## 4. Wat deze baseline NIET verandert

- De **Strategic Baseline v1.0** blijft volledig van kracht. Geen scopeonderdeel is verwijderd,
  gereduceerd of vervangen.
- De **4.104 gemeente-familieroutes** blijven in `routes.json` op `PENDING` staan. Het advies om
  ze te schrappen is **niet uitgevoerd**: de directie heeft vastgesteld dat niet-publiceren niet
  betekent dat de entiteiten uit de data- of rapportagearchitectuur verdwijnen. Een route op
  `PENDING` is precies dat: aanwezig in de architectuur, niet gepubliceerd.
- De **96 requirements** zijn alle behouden; er zijn er zes bijgekomen. Geen enkele heeft de status
  `VERVALLEN`.
