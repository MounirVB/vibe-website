# Hergebruiksmatrix

Alles hieronder is in deze fase **zelf gemeten** in `impl/fase0-20261129` op `b72e50c`. Waar het
onderzoeksdossier een getal noemde dat ik niet kon reproduceren, staat dat erbij.

**Verdict per component:** `HERGEBRUIKT` (in deze fase daadwerkelijk gebruikt) · `HERGEBRUIKEN`
(geschikt, nog niet aangeraakt) · `UITGEBREID` (bestaand, in deze fase uitgebreid) · `NIEUW` ·
`ELDERS` (bestaat, maar niet in deze repo) · `UITSTELLEN`.

## Wat er in deze repo staat en werkt

| component | locatie | omvang | testdekking | verdict |
|---|---|---|---|---|
| Brochure-API | `api/server.js` | 9,8 kB | **24 tests, 24 PASS** | `HERGEBRUIKEN` |
| Regiogenerator | `scripts/seo/genereer.mjs` | 63 kB | via de keten + 20 mutatiescenario's | **`UITGEBREID`** |
| Nationale generator | `scripts/seo/genereer-nationaal.mjs` | 27 kB | idem | **`UITGEBREID`** |
| Sjabloonlaag | `scripts/seo/lib/sjabloon.mjs` | 54 kB | idem | **`UITGEBREID`** |
| Kwaliteitspoorten | `scripts/seo/audit.mjs` | 64 kB | 20 mutatiescenario's | **`UITGEBREID`** (16 → 18 poorten) |
| Vijandige QA | `scripts/seo/qa-vijandig.mjs` | 38 kB | zichzelf | **`UITGEBREID`** (17 → 20 scenario's) |
| Routeregister | `data/seo/routes.json` | 2,4 MB | poort 1 | `HERGEBRUIKT` |
| Geo-database | `data/geo/gemeenten.json` + `provincies.json` | 130 kB | poort 2 | `HERGEBRUIKT` |
| Projectdatabase | `data/bewijs/projecten-geo.json` | 14 kB | poort 15 | **`HERGEBRUIKT`** — nu de enige bron voor projectclaims |
| Netbeheerderdatabase | `data/bewijs/netbeheerders.json` | 148 kB | poort 2 | `HERGEBRUIKEN` |
| Bedrijventerreinen | `data/bewijs/bedrijventerreinen.json` | 735 kB | poort 3 | `UITSTELLEN` — licentie op het WFS-kanaal onbevestigd |
| Oplossingenregister | `data/seo/oplossingen.json` | 15 kB | poort 7 | `HERGEBRUIKEN` |
| Inhoudscontract | `data/inhoud/SCHEMA.md` | 8,2 kB | poort 4, 10 | **`UITGEBREID`** (veld `aanvraagformulier`) |
| Sitechrome | `vibe/chrome.js` | 28 kB → 33 kB | 6 nieuwe tests | **`UITGEBREID`** (meetlaag) |
| Consent Mode v2 | `_consent.js` | 18 kB | niet geautomatiseerd | `HERGEBRUIKT` — de meetlaag leunt erop |
| Intelligenceplatform | `intelligence/` | 160 bronbestanden | **117 testbestanden** | `HERGEBRUIKEN` |

## Wat in deze fase daadwerkelijk is hergebruikt

| wat | hoe | in plaats van |
|---|---|---|
| Het **leadcontract** van `contact.html` | het nieuwe formulier op `/energieadvies` gebruikt hetzelfde contract: `POST /api/public/site/lead` met `lead_type`, `site`, `page_url`, `referrer`, `metadata` | een tweede leadroute bouwen |
| De **poortvorm** `poort(naam, verplicht, fn)` | poort 17 en 18 volgen hem exact | een apart validatieraamwerk |
| Het **mutatieharnas** | drie nieuwe scenario's in de bestaande vorm | een eigen testopstelling |
| De **generator als enige plek** | 698 CTA's gewijzigd met één wijziging in vier call-sites | 349 pagina's handmatig |
| `herstel-bestaand.mjs` | ontdekt dat `energieadvies.html` gegenereerd is, dus het formulier in de sjabloonlaag gezet | de HTML bewerken, wat werd overschreven |
| De bestaande **zekerheidsklassen** in `haal-netbeheerder.mjs` (`EENDUIDIG`/`OVERWEGEND`/`VERDEELD`) | model voor de vier uitkomsten van `adresmatch.mjs` | een nieuw vocabulaire |
| Consent Mode v2 | de meetlaag duwt naar `dataLayer`; GTM filtert op `analytics_storage` | een eigen toestemmingslaag |

## Wat echt nieuw is — en waarom het niet hergebruikt kon worden

| component | omvang | waarom nieuw |
|---|---|---|
| `scripts/seo/lib/conversiepropositie.mjs` | 125 regels | er was geen tabel; de propositie stond vier keer hardgecodeerd in de generator |
| `scripts/seo/lib/adresmatch.mjs` | 165 regels | de bestaande bescherming in `haal-geo.mjs` was **toevallig** — ze leunde erop dat fuzzy-treffers over gemeenten spreiden. Niets controleerde of een treffer bij de vraag hoorde |
| `scripts/seo/qa-host.mjs` | 207 regels | er was geen hostcanonicalisatietest; het apexdefect is daardoor nooit gezien |
| De meetlaag in `chrome.js` | +5,3 kB | er bestonden twee dataLayer-events op de hele site: `gtm.js` en `vibe_lead` |
| `scripts/seo/test/` | 20 tests | er was geen testmap voor `scripts/seo/` |

**Vijf nieuwe componenten op zestien bestaande.** Dat ligt in de orde van wat het onderzoek
voorspelde, maar met een andere verdeling: de generator en de poorten waren **uitbreidbaar**, en dat
scheelde het meeste werk.

## Wat niet in deze repo staat

| component | waar het volgens het onderzoek is | status hier |
|---|---|---|
| Offertemotor (98 bestanden) | achter de inlog, dashboard | `ELDERS` — alleen 4 bestanden noemen het woord |
| Rapportageniveau 2 en 3 (111 bladen) | **ongecommit, in een werkboom** | `ELDERS` — en dat is zelf een risico, zie het blokkaderegister |
| Vastgoedketen / `lib/roof-scan/` | dashboard | `ELDERS` — `3dbag`, `cql_filter` en `verblijfsobject` komen in **0** bestanden hier voor |
| `intel.brondocument_versies` / `uitspraak_bronnen` | Postgres, privé | `ELDERS` |
| EAN-lookup | — | **niet aanwezig**: `eancodeboek` komt alleen voor als *link in content*, niet als API-aanroep |

> **Twee correcties op het onderzoeksdossier.** Breuk **B1** (`cql_filter` wordt stil genegeerd)
> kan in deze repo niet optreden: `haal-netbeheerder.mjs` haalt de hele laag op met `GetFeature`
> zonder filter en matcht lokaal. Breuk **B6** (de EAN-lookup) bestaat hier niet als code. Van de
> zes gemeten ketenbreuken raken er dus **twee** deze repo, en de ernstigste daarvan (B2) is nu
> gedicht.

## Wat bewust niet is gebouwd

| niet gebouwd | waarom |
|---|---|
| Een tweede CRM of leadroute | het bestaande koppelvlak draagt de nieuwe conversie |
| Een authenticatielaag | niet nodig voor een publiek formulier; de tenancy komt server-authoritatief uit de Origin |
| Een rapportageframework | dat is fase 1, en niveau 2 en 3 bestaan al elders |
| Een eigen toestemmingslaag | Consent Mode v2 staat er en werkt |
| Een PDF-generator | fase 1; eerst moet het rapport bestaan |
| Een semantisch taalmodel voor duplicaatdetectie | een regelgebaseerde normalisatie van plaatsnaam en getal haalt het gat (339 van 431 pagina's) zonder kosten per pagina. Pas als die maat niet meer onderscheidt, is een model de moeite |
