# Fase 1 — implementatiespecificatie voor de eerste werkende Report Engine

Doel: **één verticale keten die werkt**, van bezoeker tot commerciële opvolging, met een beperkte
set bronnen. Niet de volledige landelijke dekking, niet alle modules.

> Bezoeker → adres of gebied → gevalideerde data → rapportaanvraag → automatisch rapport →
> e-mail → CRM → opvolging

## 1. Wat er na fase 0 al staat

| onderdeel | waar | status |
|---|---|---|
| de conversie-ingang | `scripts/seo/lib/conversiepropositie.mjs` + het formulier op `/energieadvies` | **werkt**, handmatig opgevolgd |
| het leadkoppelvlak | `POST dashboard.vibeenergy.nl/api/public/site/lead` | **live**, 24 tests groen op de brochure-variant |
| herkomst en propositie reizen mee | `metadata.propositie`, `metadata.herkomst_route` | **werkt** |
| adresvalidatie | `scripts/seo/lib/adresmatch.mjs`, 14 tests | **werkt** voor adres → gemeente |
| de meetlaag | `vibe/chrome.js`, 6 events | **werkt**; rapportage vraagt GA4 |
| de gesplitste architectuur | ADR-001 | **vastgelegd** |

**Fase 1 hoeft dus geen ingang, geen leadroute, geen adresvalidatie en geen meetlaag te bouwen.**

## 2. Minimale databronnen — acht, alle gratis en zonder toestemming

| bron | levert | klasse |
|---|---|---|
| PDOK Locatieserver | adres → VBO-id, gemeentecode, coördinaat | A |
| PDOK BAG WFS | pand-id, bouwjaar, gebruiksdoel, oppervlakte | A |
| 3DBAG (CityJSON) | `b3_opp_dak_plat`, `b3_opp_dak_schuin`, `b3_bouwlagen`, dakhoogtes | A |
| PVGIS | opbrengstindicatie per kWp | A |
| `data/geo/` | gemeente, provincie, plaatsresolutie | A, in de repo |
| `data/bewijs/netbeheerders.json` | netbeheerder per gemeente, met zekerheidsklasse | A, in de repo |
| `data/bewijs/projecten-geo.json` | eigen praktijkcases per gemeente | A, in de repo |
| RVO-subsidiepagina's | regelingen met datum en status | A voor lezen, menselijke verificatie op de inhoud |

**Niet in fase 1:** de Capaciteitskaart (klasse E, wacht op `D1`), IBIS (klasse E),
EP-Online (klasse B, sleutel aanvragen — **doe dit nu, het is tien minuten en het ontsluit de
labelmodule**).

## 3. Minimale rapportagemodules — zes

| module | verplichte invoer | bron | lege staat |
|---|---|---|---|
| **Locatieprofiel** | gemeente | `data/geo/` | — (altijd beschikbaar) |
| **Gebouwkenmerken** | BAG-pand-id | BAG WFS | *"geen pandgegevens beschikbaar"*, nooit een schatting |
| **Dak en opbrengstindicatie** | pand-id + 3DBAG-treffer | 3DBAG + PVGIS | *"geen geometrie beschikbaar"* — **niet** *"geen dak"* |
| **Netbeheerder** | gemeentecode | `netbeheerders.json` | bij `VERDEELD`: beide netbeheerders noemen, geen keuze maken |
| **Praktijkcases** | gemeente of provincie | `projecten-geo.json` | *"nog geen opgeleverd project in dit gebied"* |
| **Vervolgstappen** | — | vast | — |

**Elke module moet afzonderlijk uitgeschakeld kunnen worden.** Een ontbrekende module blokkeert het
rapport niet; een ontbrekende **verplichte minimumset** wel. De minimumset is: locatieprofiel +
netbeheerder. Zonder die twee is er geen bruikbaar rapport.

## 4. Ondersteunde vastgoedtypen in fase 1 — drie

| type | waarom deze eerst |
|---|---|
| bedrijfspand | de grootste doelgroep, en de keten is erop te toetsen |
| kantoorpand | energielabel C is een geldende plicht met een artikelnummer (art. 3.87 Bbl) |
| **appartementencomplex** | **met opzet in fase 1**, niet later. Als de eerste implementatie alleen op bedrijfspanden wordt afgestemd, moet hij voor residentieel vastgoed opnieuw gebouwd worden. Het complex dwingt het onderscheid pand / verblijfsobject / eigendomsstructuur / aanvragersrol nu af |

De overige zestien typen uit de vastgestelde scope komen in fase 2. De **gegevensstructuur** moet
ze vanaf het begin kunnen dragen — dat is de eis, niet dat ze werken.

## 5. API-contracten

Drie endpoints op de bestaande publieke API, in de stijl van het bestaande leadkoppelvlak.

### `POST /api/public/site/adres`

```
in  { query: "Utrechtseweg 310 Arnhem" }
uit { uitkomst: "EXACT" | "AMBIGU" | "GEEN" | "ONVOLDOENDE_ZEKER",
      treffer?: { vbo_id, pand_id, gemeentecode, gemeentenaam, provincienaam, coord },
      kandidaten?: [...], waarom: "…" }
```

Hergebruikt `adresmatch.mjs` server-side. **Geeft nooit een treffer bij `GEEN`**, en bij `AMBIGU`
toont de voorkant de keuzes in plaats van er een te kiezen.

### `POST /api/public/site/rapport`

```
in  { lead_id, vbo_id?, gemeentecode, vastgoedtype, rol, doelstelling? }
uit { rapport_id, status: "IN_BEHANDELING" | "GEREED" | "ONVOLDOENDE_DATA",
      modules: [{ naam, status: "GEREED"|"LEEG"|"GEWEIGERD", waarom? }],
      dataversie, generatiedatum }
```

`ONVOLDOENDE_DATA` is een **geldige uitkomst** en geen fout: beter geen rapport dan een rapport dat
niets zegt.

### `GET /api/public/site/rapport/:id`

Status plus, bij `GEREED`, een **ondertekende, verlopende** link naar de PDF. Geen PDF op een
voorspelbaar pad.

## 6. Datacontract per gegeven

Elk gegeven in een rapport draagt:

| veld | waarom |
|---|---|
| `bron` + `bron_url` + `opgehaald` | herleidbaarheid; de repo dwingt dit al af voor paginaclaims |
| `dataversie` | reproduceerbaarheid van een historisch rapport |
| `herkomstklasse` | **vastgesteld feit / door gebruiker verstrekt / berekend / indicatieve schatting / afgeleid / onbekend** |
| `zekerheid` | bij een match: de uitkomst van `adresmatch.mjs` of de zekerheidsklasse van de netbeheerder |

**Drie regels die in de code moeten, niet in een afspraak:**

1. Een ontbrekend energielabel betekent **niet** dat een gebouw een slecht label heeft.
2. Gebiedsgebonden netcongestie betekent **niet** dat een individuele aansluiting geen
   transportcapaciteit heeft.
3. Een dakoppervlak betekent **niet** dat het dak technisch geschikt is voor zonnepanelen.

Elke regel krijgt een poort op de rapporttekst, in de vorm van poort 17: een patroon dat de
verboden formulering afkeurt, met een negatieve test die bewijst dat hij afkeurt.

## 7. Acceptatiecriteria fase 1

| # | criterium | drempel |
|---|---|---|
| A1.1 | een rapport wordt gegenereerd zonder kwartierdata, aansluitwaarde of jaarverbruik | **0** verplichte technische velden |
| A1.2 | elke module heeft een eerlijke lege staat | **0** modules die bij ontbrekende data een schatting tonen |
| A1.3 | elk gegeven draagt bron, dataversie en herkomstklasse | **100 %** |
| A1.4 | een historisch rapport is reproduceerbaar uit zijn dataversie | byte-identiek |
| A1.5 | de drie verboden gevolgtrekkingen zijn afgedwongen | **0** treffers, met een negatieve test per regel |
| A1.6 | de adresketen weigert wat hij niet zeker weet | de 14 bestaande tests blijven groen, plus pandgevallen |
| A1.7 | een complex met meerdere verblijfsobjecten levert geen pandsdak per adres | matchkwaliteit **B** blokkeert die toeschrijving |
| A1.8 | de keten werkt end-to-end met een gemarkeerd testrecord | lead → rapport → mail → CRM, aantoonbaar |
| A1.9 | de PDF is niet op een voorspelbaar pad bereikbaar | ondertekende, verlopende link |
| A1.10 | geen persoonsgegevens in analytics | de zes bestaande privacytests blijven groen |

## 8. Kosten per rapportage

| post | schatting | basis |
|---|---|---|
| API-aanroepen | **€ 0** | alle acht bronnen zijn gratis; PDOK en PVGIS hebben geen abonnement |
| generatie | verwaarloosbaar | de keten doet 431 pagina's in seconden; een rapport is minder werk |
| PDF | `NIET GESCHAT` | hangt af van de route; Chromium-print is gratis maar heeft bekende vallen |
| opslag | verwaarloosbaar bij <10.000 rapporten | — |
| **menselijke verificatie** | **de dominante post** | zolang `automatisch=false` is elke aanvraag handwerk. Dit is de post die fase 1 moet wegnemen, niet de techniek |

**Bij 100 aanvragen per maand is de techniek vrijwel gratis en is de mens de kostenpost.** Dat is
het argument om de Report Engine te bouwen, en het is meetbaar zodra de zes events in GA4 landen.

## 9. Resterende blokkades voor fase 1

| blokkade | raakt | lost op met |
|---|---|---|
| **GA4-toegang** | elke commerciële doelstelling | `V2`, 5 minuten |
| **EP-Online-sleutel** | de labelmodule | `B1`, 10 minuten |
| **Capaciteitskaart-bevestiging** | de netcongestiemodule — **fase 1 kan zonder** | `D1`, één brief |
| de ongecommitte rapportage-engine (111 bladen) | hergebruik van niveau 2 en 3 | inhoudelijk controleren en committen; **nu bestaat die alleen in een werkboom** |
| de apex | echte bezoekers | categorie 2 van het uitrolplan |

**Geen van deze vijf blokkeert de start van fase 1.** De eerste twee zijn handelingen van minuten,
de derde is niet nodig voor het eerste rapport, de vierde is een controle en de vijfde raakt de
ingang maar niet de motor.
