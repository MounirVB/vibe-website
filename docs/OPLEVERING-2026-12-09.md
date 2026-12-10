# Oplevering 9 december 2026 — 1.596 pagina's live, autonome uitgifte operationeel

Dit verslag scheidt vier dingen die vaak door elkaar lopen: **gepubliceerd**,
**indexeerbaar**, **geïndexeerd** en **commercieel presterend**. Alleen de
eerste twee zijn vandaag gehaald. Dat is geen voorbehoud maar de uitkomst.

Elk getal hieronder is in deze sessie gemeten. Waar iets niet is gemeten, staat
dat er met de reden.

---

## 1 · Gepubliceerd — GEHAALD

| | |
|---|---|
| Live url's | **1.596** (107 nationaal + 1.489 regio's) |
| Vóór deze oplevering | 1.261 |
| Erbij | **+335** |
| Releasecommit | `ee886713`, fast-forward op `4b356ca9` |
| Schone boom | 3.782 toegelaten, 1.208 geweigerd, 0 onbeoordeeld |

Steekproef van vier live pagina's: alle vier status 200 met echte inhoud,
waaronder de laagste en de hoogste interne-linkroute en
`/kennis/dakvlak-op-bedrijventerreinen`. Van de tien eerder **ingetrokken**
vrijgaveregels staat **0 van de 10** live — die zijn met reden teruggenomen en
zijn nooit publiek geweest.

## 2 · Indexeerbaar — GEHAALD

Op een nieuwe terreinpagina gemeten:

- `<meta name="robots" content="index, follow">`
- zelfverwijzende canonical
- echte `<title>`
- geen `X-Robots-Tag`-kop
- `robots.txt` blokkeert alleen interne paden (`/data/`, `/scripts/`, `/docs/`,
  `/api/`, `/intelligence/`, `/beheer/`) en raakt geen enkele paginafamilie
- precies één `Sitemap:`-regel, naar de index, status 200

Routestand over alle 9.047 bekende routes: **INDEX 1.596 · NOINDEX 17 ·
PENDING 7.434**.

## 3 · Geïndexeerd — NIET GEHAALD, EN NIET MEETBAAR LANGS DEZE WEG

Dit is het belangrijkste punt van dit verslag.

- De laatste indexatieobservatie is **35 geïndexeerd** met ~**15.300 niet
  geïndexeerd** en **7.728 niet gevonden**. Die cijfers staan in
  `data/seo/historische-urls.json` onder `rapportcijfers_eigenaar` met
  `_herkomst: SCHERMAFBEELDING` en `_vertrouwen: UNVERIFIED`, waargenomen op
  **13 oktober 2026**. Het bestand zegt er zelf bij: *"Deze getallen zijn GEEN
  meting."* Ik neem ze hier over mét dat label en niet als resultaat.
- De **GSC-API kent geen dekkingsrapportage**. `searchAnalytics.query` levert
  de pagina's waarvoor Google zoekdata heeft; een niet-gevonden URL zonder
  vertoningen staat daar niet in. Indexatie is dus niet via de API te meten.
- Een export per reden uit de interface kapt af op **1.000** voorbeeld-URL's.
  Elke telling die daaruit komt is een **ondergrens**, nooit een totaal.
- Wat wél is gemeten, op **6 december 2026** via `API_PRESTATIES`: **392
  url's** met zoekdata over de periode 2025-08-11 tot 2026-12-03, label
  `VOLLEDIG`, niet afgekapt.

**Wat dit betekent voor de strategie.** De flessenhals is niet het aantal
pagina's maar de indexatie. Er stonden 1.261 pagina's live en 392 daarvan
hadden zoekdata; de onverifieerde observatie van oktober suggereert dat het
geïndexeerde deel een orde kleiner is. 335 pagina's toevoegen vergroot het
indexeerbare aanbod en verandert niets aan dat knelpunt. Een volgende ronde
hoort over indexatie te gaan, niet over volume.

De pagina's van vandaag zijn enkele uren oud. Indexatie meten heeft op deze
termijn geen betekenis.

## 4 · Commercieel presterend — NIET VASTGESTELD

Er is **geen** commerciële prestatie te melden. De enige twee leads in de
keten zijn mijn eigen acceptatietests. Wat wél is bewezen, is dat de keten
werkt:

| Schakel | Gemeentepagina | Nieuwe terreinpagina |
|---|---|---|
| rapport_id | `4aHcs-L6s8vUx4qjZVYiDA` | `xpuAqHXt1ClhxdiScCj3xg` |
| intake | 202 | 202 |
| modules GEREED | 11 van 11 | **12 van 12** |
| ondertekende PDF | 200, 8 p., 207.638 B | 200, 8 p., 227.821 B |
| mail | `{ok:true, adapter:"live"}` | `{ok:true, adapter:"live"}` |
| CRM | `{ok:true, id:"ab20565d…"}` | `{ok:true, id:"0cf0d7b2…"}` |

De terreinvariant draagt één module méér, en dat is precies de eigen sectie
*"Dit bedrijventerrein: BAARLESEWEG NOORD"*. Attributie blijft onderweg
behouden: `vastgoedtype`, `gemeente`, `bedrijventerrein`, `intentie`,
`herkomst_url` en `campagne`.

**Twee eerlijke grenzen.** `mail.ok` betekent dat Resend het *accepteerde*,
niet dat het bezorgd is. En er staan nu **twee echte leads** in het
dashboard-CRM met echte mail erachter; verwijderbaar op campagne
`acceptatie-20261209` en `acceptatie-terrein-20261209`.

## 5 · Autonome publicatie — OPERATIONEEL, PUBLICEERT NIETS

Migratie `0061` is op **2026-12-09T12:40:15Z** in productie toegepast. Beleid
**v2** is actief:

| Veld | Waarde | Veranderd? |
|---|---|---|
| `auto_publiceren_aan` | `true` | **ja** |
| `auto_uitgifte_aan` | `true` | **ja** |
| `auto_toegestane_soorten` | `{nieuw_artikel}` | **ja** |
| `auto_max_risico` | `laag` | nee |
| `auto_min_bronnen` | `2` | nee |
| `auto_min_bewijskwaliteit` | `4` | nee |
| `linkedin_machtiging` / `nieuwsbrief_machtiging` | `false` | nee |

De echte (niet-droge) uitgifteronde `48304521410` is **SUCCESS**; de stopreden
`beleid_uit` is verdwenen. De goedkeuringsronde leest v2 correct en komt uit op
**0 kandidaten, 0 gepubliceerd, 0 geweigerd**.

**Waarom er niets uitgaat.** Van de acht versies op `ter_review` haalt er geen
enkele `poorten_geslaagd` zonder blokkades: drie zijn **hoog risico** (op vier
niveaus dicht, en dat hoort zo) en vijf vallen op `kernclaim_heeft_bewijs`
— *"geen enkele uitspraak is als kernclaim gebonden"*. De keten kan vandaag
niets publiceren, en er is geen drempel verlaagd om dat te veranderen. Een
publicatie demonstreren zou vragen dat ik een artikel fabriceer of een poort
verlaag; dat is niet gedaan.

Alleen `nieuw_artikel` staat toe. `pagina_update`, `regio_patch` en
`kennis_update` herschrijven bestaande live pagina's — ander gewicht, eigen
besluit.

**Monitoring** staat er (`toezicht.yml`, dagelijks 06:10 UTC): tokeneinddatum
met waarschuwing op 14 dagen en alarm op 3, mislukte ronden sinds de laatste
geslaagde, en een stilgevallen cadans. Meldt via één zelf-bijwerkend issue dat
zichzelf sluit zodra de meting weer goed is.

### Draait het zonder actieve sessie? JA, en dat is gemeten

Dit was de openstaande vraag van §6 van het definitieve besluit, en zij is op
**10 december 2026** beantwoord met twee GEPLANDE ronden die zijn geslaagd
zonder dat er iemand meekeek:

| ronde | gestart | event | uitkomst |
|---|---|---|---|
| `48423367311` | 2026-12-09T22:44:16Z | `schedule` | **success** |
| `48472453568` | 2026-12-10T04:30:24Z | `schedule` | **success** |

Daarvóór stonden er 41 geplande ronden op `failure`, alle 41 vóór het moment
dat `UITGIFTE_TOKEN` bestond. De keten draait dus op haar eigen cadans.

En het toezicht werkt, gemeten in ronde `48483367017`:

```
api-status: 200
einddatum: 2027-03-09 05:41:19 UTC — resterend: 88 dagen
```

Het token heeft dus een echte einddatum binnen de opdracht van maximaal 90
dagen, en de waarschuwing op 14 dagen valt rond **23 februari 2027**. De
tokenwaarde zelf staat als `***` in het joblog; er lekt niets.

## 6 · Authority — 502 producten geschreven

361 gemeentelijke energieprofielen, 65 transportvormen, 23
subsidie-en-wetgevingsmonitor, 23 wetgevingsmonitor, 19
collectieve-energieprojecten, 9 netcongestiemonitor. POORT GROEN (G1–G3,
Q1–Q10), EINDOORDEEL PASS.

**338 van de 342** gemeente-items dragen alle tien terreincijfers. De vier
zonder — Bloemendaal, Laren (NH.), Rozendaal, Voorne aan Zee — staan niet in
het IBIS-register; ook de drie voorgangers van Voorne aan Zee niet, dus het is
geen artefact van de herindeling van 2023. `terreinen_aantal` blijft `null` en
wordt geen verzonnen nul.

**Deze 502 bestanden komen niet op vibeenergy.nl.** `railpack.json` sluit
`uitvoer/**` en `beheer/**` uit en §28 verbiedt elke verzendweg in deze laag.
Ontwerp, geen omissie.

---

## 7 · Defecten gevonden en gerepareerd

1. **Lekpoort miste twee gegenereerde registers.** De publicatieketen brak af
   op `data/seo/terreinselectie.json`. Ook `kandidaatselectie.json` toegevoegd:
   die zou de vólgende publicatie breken, en de poort meldt maar vijf paden.
2. **Afgekapte pijp in `publiek-artefact.mjs`.** `console.log` naar een pipe is
   asynchroon; `process.exit()` gooit de rest weg. Nagemaakt met een trage
   lezer: oude vorm **1368 van 2033** regels, nieuwe vorm **2033 van 2033**.
   Dit is de storing die eerder een hele ronde kostte en ten onrechte aan
   parallellisme is toegeschreven — waarna CI op `--serieel` ging en de toets
   opnieuw viel.
3. **`INTERNE_LINKS` was teruggevallen** naar 1227/76 bij het terugmergen van
   main; hermeten naar 1562/81. De som klopt: 1.562 + 34 = 1.596.
4. **Een diagnose die altijd hetzelfde zei.** `getrackteBestanden` kreeg de
   wortel als string terwijl hij `{wortel, pad}` verwacht; daardoor meldde de
   toets "door git gevolgd: NEE" voor élk bestand.
5. **Apostrofs in `node -e '...'`** sloopten mijn eigen monitoringwerkstroom.
   Beide scripts gaan nu via een geciteerde heredoc. Mijn `node --check` toetste
   de JS-laag en niet de shell-laag eromheen.
6. **`brondata.yml` had geen installatiestap.** De laag `opvolging` komt uit bij
   `api/rapport/intern-niveaus.js`, dat `express` importeert. Dit was twee
   ronden lang onvindbaar omdat de CLI alleen de laagnaam afdrukte en drie
   lokale ronden juist PASS gaven — `api/node_modules` bestaat lokaal wél. De
   redenafdruk heeft zich binnen één ronde terugbetaald.
7. **`historische-urls.mjs` leverde stil afgekapte data.** Dezelfde aanroep gaf
   naar een bestand 2.124.717 bytes geldige JSON met 1793 rijen, en door een
   pijp **65.536 bytes** — exact 64 KiB, de pijpbuffer — dus ongeldige JSON. De
   CSV eindigde midden in een veld. Dit brak voor iedereen die pijpt
   (`| jq`, `| head`, `| wc`) en bleef ongezien omdat de hulptekst zelf
   `--csv > ergens.csv` aanraadt, en naar een bestand gaat het goed. Een
   afgekapte CSV ziet er compleet uit: hele regels, geen melding, exitcode 0.
   Na de reparatie door een pijp: 2.129.722 bytes en 1793 rijen.

   De overige zeven plekken met ditzelfde patroon blijven staan, en nu met een
   gemeten reden: zij itereren foutenverzamelingen die naar een CI-log gaan en
   door geen programma worden geparseerd, dus een afgekapte staart kost daar
   leesbaarheid en niet correctheid — de exitcode blijft staan. `toets.mjs
   --lijst` is gemeten op 16.943 bytes over 369 regels, ruim onder de buffer.

## 8 · Open, met reden

- **§4 landelijke daklaag.** Bevroren op 1.606 terreinen; 2.035 te doen. Twee
  hervattingen gemeten op 0,16/s en 0,09/s, dus 3,5 tot 6,3 uur. Niet in één
  sessie af te maken; hervatbaar met `--hervat`, niets verloren.
- **§6 brondata.** Oorzaak gevonden en gerepareerd; dat de cyclus gróen is,
  blijkt pas uit de ronde ná de merge van PR #96.
- **Node 18 in de api-container.** `meet.mjs` is geschreven voor de ingebouwde
  `WebSocket` van Node 24; de container draait v18.20.5. Elke rapportage valt
  terug op geschátte sectiehoogtes. De fout zit in `engines: ">=18"`, dat een
  runtime toelaat die de code niet kan gebruiken. Bewust buiten deze release
  gehouden: een Node-majorbump hoort niet in een paginapublicatie.
- **Negen scripts met dezelfde printlus-met-exit.** Alleen gevaarlijk boven de
  ~64 kB pipebuffer; per script niet gemeten, dus géén uitspraak dat ze veilig
  zijn.

## 9 · Eindstand

```
BASE SHA      4b356ca9 (releasetak vóór deze ronde)
FINAL SHA     ee886713 (releasetak)  ·  bc0ae488 (main na PR #95)
LIVE URLS     1.596  (was 1.261)
TYPECHECK     PASS
POORTEN       Release 1, 1b, 2 en Geheimen: PASS op 9d8b1eca
MIGRATIE      0061 toegepast 2026-12-09T12:40:15Z — beleid v2 actief
TESTS         publicatiegereed 32/32 · publiek-artefact 4/4 · beheerpoort 23/23
              publicatie-live-verificatie 12/12 · werkstroompoort 18/18
NIET GEDRAAID §4 daklaag 2.035 van 3.641 — gemeten 0,09-0,16/s, 3,5-6,3 uur
              indexatiemeting — de GSC-API kent geen dekkingsrapportage
RODE POORTEN  brondata-cyclus (oorzaak gerepareerd, hermeting na PR #96)
PUSHED        YES      DEPLOYED  YES
EINDOORDEEL   PASS voor gepubliceerd en indexeerbaar;
              geïndexeerd en commercieel presterend zijn NIET vastgesteld
```
