# Requirements Traceability Matrix — status na fase 0

De volledige matrix van 96 requirements staat in het onderzoeksdossier
(`docs/seo-geo-strategy-fase2/registers/requirements-traceability-matrix.md`, machineleesbaar in
`datasets/requirements.csv`). **Alle oorspronkelijke ID's zijn behouden. Geen enkele requirement
heeft de status `VERVALLEN`.**

Dit document bevat uitsluitend **wat er in deze fase is veranderd**, met implementatieverwijzing,
testverwijzing en bewijs.

## 1. Gereed in deze fase

| id | requirement | implementatie | test | bewijs |
|---|---|---|---|---|
| **`FIX-01`** | Projectclaims uit de projectbron | `scripts/seo/genereer.mjs` — `gemeentenMetProject()`, `projectenVanProvincie()` | poort 17 + 2 mutatiescenario's | `/regios`: 16 projecten, 11 gemeenten, 4 provincies. 326 onwaar genoemde gemeenten weg |
| **`FIX-02`** | Poort op samengestelde claims | `scripts/seo/audit.mjs` poort 17 | `qa-vijandig.mjs` scenario's 18 en 19 | beide krijgen poort 17 rood (rij FAIL, eindoordeel FAIL, exit 1) |
| **`FIX-04`** | Mutatietest voor de provinciezin | `qa-vijandig.mjs` | zichzelf | **VIJANDIGE QA = PASS (20/20)** |
| **`SEO-03`** | Semantische duplicaatcontrole naast string-identiteit | `audit.mjs` poort 18 | `qa-vijandig.mjs` scenario 20 | 92 titelskeletten op 431 pagina's; grootste groep 339; ratel op 339/343 |
| **`CONV-03`** | Geen misleidende CTA | `scripts/seo/lib/conversiepropositie.mjs` + poort 13 | poort 13 blokkeert bij `automatisch=false` met "rapport" in het label | **0** resterende energiescan-beloftes op 698 knoppen |
| **`CONV-10`** | Leadsoort `netcongestie` opgelost | propositie `netcongestie` → `lead_type: 'netcongestie'` | poort 13 toetst de toegestane soorten | de soort heeft weer een route |
| **`MEAS-03`** | Analytics-implementatie gemeten en gaten gedicht | meetlaag in `vibe/chrome.js` | 6 tests in `scripts/seo/test/meting-privacy.test.mjs` | 2 events → **6 events** plus attributie |
| **`DATA-06`** | Ontbrekend is niet negatief | `scripts/seo/lib/adresmatch.mjs` | 14 tests | een onzinadres geeft `GEEN`, niet een gokje |
| **`RTM-01`** | Matrix bijgehouden | dit document | — | — |

## 2. In ontwikkeling

| id | requirement | wat er staat | wat ontbreekt |
|---|---|---|---|
| `DATA-05` | Vastgoedketen reproduceren en breken | `adresmatch.mjs` dekt de adres- en gemeentekant met 14 tests | de pand-, dak- en labelkant zit in het dashboard, niet hier |
| `CONV-01` | CRO-audit per URL | de conversiepropositie per paginasoort staat; poort 13 dwingt een pad af | de volledige matrix van 448 URL's × 17 attributen |
| `CONV-02` | Conversiepropositie per categorie | 4 van de ~20 paginasoorten | 16 soorten, met name vastgoed, VvE en portefeuille |
| `SEO-02` | Publicatiepoort met 13 criteria | 18 poorten; 2 nieuwe criteria gedekt | 4 criteria onbewaakt (doorway, thin content, actualiseerbaarheid, commerciële relevantie) |
| `ARCH-05` | Runtimelaag expliciet | ADR-001 | de monitoring- en loggingkant (`ARCH-04`) |

## 3. Direct uitvoerbaar — geen blokkade

| id | requirement | omvang |
|---|---|---|
| `DATA-00` | De 32 entiteiten, 9 gebiedstypen en 19 vastgoedtypen enumereren | 0,5 week, documentwerk op bestaande bronnen |
| `CONV-02` (rest) | De overige conversieproposities | 1 week in de bestaande tabel |
| `SEO-01` | Voorstel per bestaande URL | 1 week; de inventaris van 448 URL's bestaat |
| `SEO-05` | Cannibalisatie laadcluster | 0,5 week |
| `SEO-06` | Interne linkstrategie | 1,5 week |
| `AREA-03` | Netbeheerder Intelligence | 2 weken; `netbeheerders.json` (148 kB) bestaat |

## 4. Geblokkeerd voor MVP — twee, en beide zijn één goedkeuring

| id | blokkade | wat het ontsluit |
|---|---|---|
| **`POL-05`** | **SPRILA, 18 december 2026.** RVO bevestigt de datum (gemeten: de pagina bevat letterlijk "18 december 2026"). De huidige fasering landt erná | een transactie met een datum, en het budget is overtekend voor Vibe's twee categorieën — dat weet vrijwel geen concurrent |
| **`MEAS-01`** | **GA4-toegang.** De zes events meten, maar er is geen property om ze in te zien | elke commerciële doelstelling in elke fase |

## 5. Geblokkeerd voor productie-uitrol

| id | blokkade | wie lost het op |
|---|---|---|
| `SEC-07` | de apex geeft **403 aan echte Chrome** en 400 aan Firefox 124–132, terwijl Googlebot 301 krijgt | hostingbeheerder |
| `SEC-08` | wildcard `*.vibeenergy.nl → 213.249.67.37` | DNS-beheerder |
| `SEC-09` | DMARC `p=none`; SPF-mechanisme `a` machtigt de hele shared host | DNS-beheerder, **na** `O5` |
| `SEC-01` | houder van `aanvragen.vibeenergy.nl` onbekend | directie → dienstverlener |
| `POL-02` | twaalf historische URL's redirecten | hostingbeheerder |
| `POL-03` | sitemaps opschonen in Search Console | `V1` |
| `POL-04` | afsluitende slash canonicaliseren | hostingconfiguratie |

## 6. Afhankelijk van een directiebesluit

| id | besluit |
|---|---|
| `DATA-04` / `REP-02` | brief over de Capaciteitskaart verzenden |
| `AUTH-02` | eerste PR-product kiezen — **niet** de bedrijventerreinmonitor, want het WFS-kanaal draagt geen licentieverklaring |
| `POL-05` | SPRILA: naar voren halen of afschrijven |

## 7. Afhankelijk van externe toegang

`SEC-04`, `POL-01`, `POL-03` → `V1` (OAuth-grant) · `MEAS-01`, `MEAS-03` (rapportage) → `V2` (GA4) ·
`SEC-06` → `V3` (hostingbeheerder) · `DATA-04` → `D1` (dataloket) · EP-Online → `B1` (sleutel).

## 8. Zes nieuwe requirements

Toegevoegd in fase 2 en in deze fase deels afgehandeld. **Geen bestaande requirement verwijderd.**

| id | requirement | status |
|---|---|---|
| `DATA-00` | de drie enumeraties | direct uitvoerbaar |
| `SEC-07` | apex geeft geen foutstatus aan courante browsers | **gemeten en reproduceerbaar**; herstel extern |
| `SEC-08` | wildcard verwijderen | geblokkeerd voor productie |
| `SEC-09` | DMARC handhaaft, SPF beperkt | geblokkeerd voor productie |
| `POL-05` | SPRILA-pagina of afschrijfbesluit | geblokkeerd voor MVP, tijdkritisch |
| `ARCH-05` | runtimelaag expliciet | **vastgelegd in ADR-001** |

## 9. Ten onrechte als geblokkeerd geregistreerd

Het fase-2-register telde 37 requirements met een aantekening in de blokkadekolom. **Negen daarvan
waren geen blokkade** maar een toelichting — bijvoorbeeld `CRM-01` *"koppelvlak is live gemeten"*
en `DATA-07` *"`intel.brondocument_versies` bestaat al"*. Dat zijn redenen waarom iets
**makkelijker** is.

Vier daarvan zijn in deze fase afgerond zonder dat er iets te deblokkeren viel: `CRM-01` (het
koppelvlak draagt de nieuwe conversie), `MEAS-05` (de nulmeting staat), `CONV-10` (de leadsoort
heeft weer een route) en `GEO-03` (`direct_antwoord` bestond al in 46 van 46 inhoudsbestanden).

**De werkelijke blokkadestand: 28, waarvan 2 het MVP raken.**

## 10. Dekking in cijfers

| | n |
|---|---|
| requirements totaal | **102** (96 + 6 nieuw) |
| gereed | **9** |
| in ontwikkeling | 5 |
| direct uitvoerbaar | 6 benoemd, meer beschikbaar |
| geblokkeerd voor MVP | **2** |
| geblokkeerd voor productie-uitrol | **7** |
| afhankelijk van directiebesluit | 3 |
| afhankelijk van externe toegang | 5 |
| **`VERVALLEN`** | **0** |
