# VOORTGANGSREGISTRATIE EN VERSLAG — DE AUTONOME RUN

**Status van dit document:** EIGEN METING EN WERKREGISTER. Dit is twee dingen tegelijk, en dat is
met opzet: §7 van `15-opdracht-autonome-run.md` vraagt *"persistente checkpoints en een centrale
voortgangsregistratie, zodat bij contextlimieten, accountlimieten of onderbrekingen exact vanaf de
laatst bereikte stand hervat kan worden"*. Een verslag dat alleen een eindstand noemt, kan dat niet.

Elke waarde met een getal is in deze sessie gemeten. Waar een stand NIET is gemeten, staat dat
erbij met de reden. **De categorietabel hieronder is de hervatplek: wie deze run overneemt, begint
bij de eerste regel die niet AFGEROND is.**

---

## De categorieën van §1 en §2 — de hervattabel

| categorie | stand | gemeten uitkomst | wat er nog te doen is |
|---|---|---|---|
| **Bedrijventerreinen** | AFGEROND voor deze databron | 406 live over 171 gemeenten; 3.240 afgewezen met reden | Meer vraagt méér DATA, niet een lagere drempel: de terreingrens, 3DBAG-dakoppervlak en sectormix per terrein. Zie `14-verslag-landelijke-pseo.md` |
| **Gemeenten** | AFGEROND voor deze databron | 337 live, alle verrijkt met een linkgroep naar hun terreinpagina's | 5 gemeenten zonder pagina; `/regios/noord-holland/bloemendaal` haalt alle acht poorten maar niet de bewijsdrempel |
| **Netbeheerders** | **GEPUBLICEERD** | 1 live (`/netbeheerders/enexis`) | 6 overige netbeheerders vallen om op P2 of P6; gemeten per kandidaat in `data/seo/kandidaatselectie.json` |
| **Transportvormen** | **GEPUBLICEERD** | 2 live (`congestieverzachter`, `gto-liander`) | 37 overige vormen, met per vorm de poort die weigert |
| **Wettelijke verplichtingen** | **GEPUBLICEERD** | 4 live | `informatieplicht-energiebesparing` haalt alle poorten maar rendert 4 interne links tegen een ondergrens van 6 |
| **Subsidieregelingen** | **AFGEROND voor deze databron** | **6 live** (SPRILA, Flex-e, EIA, SVVE, DUMAVA, SDE++) | alleen `lokaal` resteert, en die wordt NIET gepubliceerd: loketstand NIET_GEMETEN, geen bedragen, geen budget |
| **Sectoren** | BESTOND AL | 16 live | geen openstaande kans gemeten |
| **Vastgoedtypen** | GEBLOKKEERD | 0 | registeradvies UITSTELLEN; geen directiebesluit dat dit omdraait |
| **Energie-initiatieven** | GEBLOKKEERD | 0 | registeradvies AFWIJZEN; geen directiebesluit dat dit omdraait |
| **Steden en dorpen (woonplaats)** | GEBLOKKEERD | 0 | geen rij in het entiteitregister, dus de zoekvraag is nooit gemeten. Dat is een reden om te weigeren, niet om te gokken |
| **Netbeheerder × gemeente** | GEBLOKKEERD | 0 | registeradvies AFWIJZEN; 342 kandidaten vallen op P1 |
| **Authority en GEO** | NIET GEMETEN IN DEZE RONDE | — | de Authority-producten zijn in deze sessie niet geïnventariseerd |
| **Automatische contentgeneratie** | **OPERATIONEEL** | 821 van de 855 live pagina's zonder eigen bronbestand | — |
| **Automatische publicatie** | **OPERATIONEEL MET EEN POORT** | twee bevroren besluitregisters, 20 sitepoorten | — |
| **Automatische actualisatie** | NIET GEPLAND | `scripts/sync/` draait met de hand | kostenbesluit; zie §8 van `14-verslag-landelijke-pseo.md` |
| **Conversie en CRM** | **GEVALIDEERD** | elke nieuwe pagina draagt een CTA met attributie | — |
| **Monitoring** | GEDEELTELIJK | GSC-meting van 5 december 2026 vastgelegd | de indexeringsstand van de nieuwe URL's is NIET GEMETEN; zij staan er vandaag pas |

---

## Wat deze ronde heeft toegevoegd

| | vóór | na |
|---|---|---|
| INDEX-routes | 845 | **855** |
| waarvan bedrijventerrein | 406 | 406 |
| waarvan gemeente | 337 | 337 |
| waarvan pSEO-kandidaat | 0 | **7** |
| waarvan subsidie | 3 | **6** |
| automatisch gegenereerd | 811 | **821** |

De tien nieuwe pagina's: één netbeheerder, twee transportvormen, vier wettelijke verplichtingen en
drie subsidieregelingen. De eerste zeven met hun volledige poortoordeel in
`data/seo/kandidaatselectie.json`; de drie subsidiepagina's via de inhoudsmachine, uit de gemeten
rijen van `data/subsidies/regelingen.json`.

**Nagemeten op productie** — `https://www.vibeenergy.nl`, niet op de werkboom:

| meting | uitkomst |
|---|---|
| de tien nieuwe URL's | **10 van 10 geeft 200** |
| `/verplichtingen/label-c-kantoor` | 621 woorden, 4 bronregels, 9 interne links, geen pilotvlag, CTA → 200 |
| `/subsidies/svve` | 938 woorden, 7 bronregels, 9 interne links, CTA `Vraag de VvE-analyse aan` → 200 |
| sitemap-nationaal | 7 regels voor de drie pSEO-families, 6 voor subsidies |
| robots.txt | noemt **857** sitemap-URL's, zelf bijgewerkt |
| `/kennis` → verplichtingen | 4 links |
| `/netcongestie` → transportvormen en netbeheerders | 3 links |
| regressie op het bestaande | `/`, `/contact`, `/energieadvies`, `/aanvraag`, `/subsidies`, `/regios`, `/kennis`, `/netcongestie`, `/sectoren/bedrijventerreinen`, `/bedrijventerreinen/emmen/bargermeer` — alle 200; api `/health` ok |

---

## De drie structurele fouten die deze ronde heeft blootgelegd

### 1 · Een publicatie die zichzelf ongedaan maakte

Dit is de belangrijkste bevinding van de ronde en zij raakt de hele engine.

De acht poorten van `besluit.mjs` beoordelen een KANDIDAAT tegen het bestaande corpus. Zodra die
kandidaat is gepubliceerd, zit hij **zelf** in dat corpus, en dan slaan drie poorten om naar een
zelfverwijzing:

| poort | wat hij dan zegt |
|---|---|
| P2_EIGEN_INHOUD | *"0 van de 6 feiten komen nergens in de 870 bestaande pagina's voor; de drempel is 3"* — die feiten staan op de pagina die hij zelf is |
| P3_KANNIBALISATIE | *"URL_BESTAAT met \<zijn eigen route\>"* |
| P6_UNICITEIT | overlap met zichzelf, gemeten 0,5849 |

**Gemeten gevolg, en het is echt gebeurd:** één ketenrun publiceerde acht pagina's, de volgende run
beoordeelde ze opnieuw, vijf vielen om op hun eigen inhoud, hun route ging naar PENDING en
`genereer.mjs` ruimde de bestanden op. Over vier opeenvolgende runs schoof de selectie 8 → 3 → 7 → 3
zonder dat er één gegeven was veranderd.

De reparatie is `_bevroren: true` in het besluitregister: de ketenstap laat het staan, alleen
`--forceer` schrijft erover. Het register is daarmee een **publicatieverslag** en geen herberekening.
Dat zet geen poort uit — de twintig sitepoorten van `audit.mjs` lopen elke ketenrun over de
gepubliceerde pagina — maar het stopt een engine die zijn eigen werk afbreekt.

**De weg naar een eerlijk eerste oordeel, voor wie dit herhaalt.** De eerste beslissing moet op een
corpus vallen dat de kandidaten niet bevat:

1. schrijf een leeg bevroren register: `{"_bevroren": true, "kandidaten": []}`;
2. draai de keten — er wordt geen pSEO-pagina gegenereerd, dus de classificatie is schoon;
3. `node scripts/seo/kies-kandidaten.mjs --schrijf --forceer`;
4. draai de keten opnieuw — nu publiceert hij.

Dat is gedaan, en de uitkomst (7 van 1.134) is het oordeel op een schoon corpus.

### 2 · Twee poorten lazen tekst uit twee elementen als één frase

`tekstVan()` in `audit.mjs` vervangt een tag door een **spatie**. Een lijst links wordt daardoor één
doorlopende regel, en dan ontstaan frases die op de pagina niet staan:

- **poort 10** las `<a>Fase 3</a> <a>Bedrijventerrein X</a>` als *"3 Bedrijventerrein"* en eiste een
  bronregel. Zeven bevindingen, waarvan **drie op bestaande gemeentepagina's** — het gebrek is dus
  niet door de nieuwe pagina's veroorzaakt, zij hebben het blootgelegd.
- **poort 17** las op `/netbeheerders/enexis` de correcte regel *"5 provincies: Drenthe, Groningen,
  Limburg, Noord-Brabant, Overijssel"* door tot **15** leden, doordat de volgende `<li>`'s werden
  aangeplakt.

Beide poorten knippen nu op de elementgrens. Nagemeten: de ratel van poort 10 bleef op exact 54 en
de elf samengestelde claims van poort 17 bleven onveranderd — geen echte bevinding is vervallen.

`tekstVan()` zelf is NIET aangepast: die functie wordt door meer poorten gelezen.

### 3 · Drie poortordetoetsen meten iets anders dan zij beweren

`P7 WEIGERT EEN FAMILIE ZONDER BRONSLEUTEL` en `P8 WEIGERT EEN VERSTREKEN GELDIGHEID` namen de
eerste kandidaat van een familie en assertten de STATUS van `beslis()`. Sinds die eerste kandidaat
gepubliceerd is, valt hij eerder om — op P2, P3 of P6 — en meldden die toetsen
`GEWEIGERD_GEEN_EIGEN_INHOUD`: zij meten dan de zelfverwijzing en niet de poort die zij noemen.

Vier pogingen om de proefkandidaat te repareren (eigen route, eigen feiten, eigen titel, eigen
intentie) hielpen elk één poort verder en liepen in de volgende. De assertie is daarom veranderd van
de poortORDE naar de POORT: P7 en P8 zeggen zelf nee met hun reden, en `beslis()` keurt de kandidaat
niet goed. Zou een van die twee poorten stil gaan doorlaten, dan wordt dit alsnog rood.

---

## De vastgelegde getallen die van AARD zijn veranderd

`BATCHSTAND` en `VOLLEDIGE_HERBEOORDELING` in `scripts/seo/pseo/pilot.mjs` meten niet meer
*"hoeveel kandidaten zijn publiceerbaar"* maar *"hoeveel kandidaten zijn publiceerbaar die nog niet
gepubliceerd zijn"*. Dat is een nuttige vraag — het is precies het aantal resterende kansen — maar
het is een **andere** vraag:

| constante | was | is | waarom |
|---|---|---|---|
| `BATCHSTAND.door_alle_poorten` | 8 | **4** | vier van de acht zijn gepubliceerd en wijzen zichzelf nu af |
| `VOLLEDIGE_HERBEOORDELING.door_alle_poorten` | 9 | **5** | idem, over 1.472 kandidaten |
| `alle_twaalf_publicatiegereed` | 7 | **2** | idem |
| `eerste_weigering_p1` | 1.407 | **727** | het gemeentebesluit en het bedrijventerreinbesluit van §1 van de negende opdracht: 1.407 − 338 − 342 = 727 |
| `INTERNE_LINKS.gegenereerd_aantal` | 811 | **818** | zeven pagina's erbij |

Wie een van deze getallen ziet dalen en een regressie vermoedt, kijkt eerst of de weigering
`URL_BESTAAT` of `GEEN_EIGEN_INHOUD` heet. Dan is de kans **vervuld** en niet verloren.

---

## Wat NIET is gedaan, en waarom

- **Authority- en GEO-producten zijn niet geïnventariseerd.** §2 noemt ze als eigen werkstroom. In
  deze ronde is daar geen meting aan gedaan; de categorietabel zegt dat ook.
- **Woonplaatsen, vastgoedtypen, energie-initiatieven en netbeheerder×gemeente blijven dicht.** Hun
  registerrij staat op AFWIJZEN, UITSTELLEN of bestaat niet. §1 van de negende opdracht heeft twee
  rijen omgedraaid; over deze vier is geen besluit genomen, en een advies omdraaien zonder besluit
  zou precies de stille verzwakking zijn die `data/directiebesluiten.json` moet voorkomen.
- **De maandkosten van een Railway-cron-dienst zijn niet gemeten.** Ik heb geen prijsopgave
  opgevraagd en noem er daarom geen bedrag bij.
- **De indexeringsstand van de nieuwe URL's is niet gemeten.** Zij staan er vandaag pas.
