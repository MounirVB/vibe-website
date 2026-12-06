# Releaseplan — §56 de vier fasen, §57 de vlaggen, §78 de gereedheid

**Status van dit document:** GERECONSTRUEERD uit metingen van 3 december 2026.
De fase-indeling komt LETTERLIJK uit §56 van
`docs/strategisch-dossier/01-opdracht-final-completion.md`; wat er per fase over
de stand staat, is op die dag gemeten.

**Dit document vervangt `docs/RELEASE-VOORWAARDEN.md` niet.** Dat bestand draagt
de acht genummerde voorwaarden V1 tot V8 met hun bewijs en hun terugval; dit
document zet ze in de fase-indeling van §56 en voegt de gereedheidsgradaties van
§78 toe.

---

## De meetinstrumenten

Drie poorten, en alle drie zijn te draaien zonder iets te veranderen:

| poort | wat zij meet | laatste uitkomst |
|---|---|---|
| `node scripts/start.mjs --controleer` | de negentien onderdelen van §73 op de DRAAIENDE opstelling | DRAAIT 19/19 |
| `node scripts/release/releasebranch.mjs` | de negen voorwaarden van §58 op de boom | GOED 9/9 |
| `node scripts/release/herstelproef.mjs` | back-up én werkelijke terugzetting, negen onderdelen | HERSTELD 9/9, negatieve proef GOED |
| `node scripts/release/opslagbackup.mjs --proef` | de back-upVOORZIENING zelf: manifest, incrementele ronde, integriteitscontrole, bewaartermijn | PASS |
| `node scripts/activeer.mjs` | de vijftien onderdelen van §24 in één procedure, read-only | 15 GOED, 0 FOUT; de handeling die iets verandert is OVERGESLAGEN omdat preflight read-only is |
| `node scripts/activeer.mjs --modus droogloop` | dezelfde vijftien, nu werkelijk uitgevoerd: de API op een vrije poort, de smoke gedraaid | 15 GOED, 0 FOUT; `GET /health` 200 en de interne route 503 zonder sleutel |

Plus de suite: `node scripts/toets.mjs` → 3.320 toetsen in 567 suites, 0 fouten.
**Dat is een momentopname en inmiddels achterhaald**: de suite is sinds
6 december 2026 ruim verdubbeld. Het commando is de bron; dit getal niet.

---

## §78 · De vijf gereedheidsgradaties

§78 eist dit onderscheid, en het is de kern van dit document: **een lokaal PASS
is geen productie-PASS.**

| gradatie | betekenis | wat het bewijs is |
|---|---|---|
| **A · technisch lokaal gereed** | draait op deze machine, met toetsen | de suite plus `start.mjs --controleer` |
| **B · gereed voor echte externe integratietests** | de adapter bestaat en is op een testadapter bewezen; er is nog nooit met de echte dienst gesproken | een testadapter met een toets die de isolatie meet |
| **C · gereed voor gecontroleerde deployment** | de configuratie staat klaar, de releasepoorten zijn groen, de herstelproef is gedraaid | `releasebranch.mjs` 9/9 + `herstelproef.mjs` 9/9 |
| **D · gereed voor publieke activering** | de vlag kan aan zonder dat er iets onbedoeld openbaar wordt | de vlag bestaat, de poort kent haar, en er is een activeringstest |
| **E · volledig operationeel in productie** | draait in productie en is daar gemeten | **nergens bereikt — er is niets gedeployed** |

**Gradatie E is in dit document nul keer van toepassing.** Er is deze ronde niets
gepusht en niets uitgerold. Elke regel hieronder die A, B, C of D zegt, zegt
daarmee ook: niet E.

---

## Fase A — technische websiteverbeteringen, veilige aanvraagroutes, conversie, bestaande SEO

**Gradatie: C — gereed voor gecontroleerde deployment, met één blokkerende voorwaarde.**

| onderdeel | stand | gemeten |
|---|---|---|
| website | DRAAIT | `GET /` → 200, 38.688 bytes |
| SEO-pagina's | DRAAIT | 4.701 routes in het register; een proefpagina → 200 |
| conversieflow | DRAAIT | `/aanvraag/` → 200; `POST /adres` → 200 |
| dashboard | DRAAIT | `/beheer/` → 200; de interne route 200 mét sleutel, 401 zónder |
| productieconfiguratie | DRAAIT | 4 van 4 configuratiebestanden aanwezig |

**De blokkerende voorwaarde: V1 — `/aanvraag` bestaat niet in productie.** De
map `aanvraag/` staat niet op `origin/main`; de conversieweg is dus wel gebouwd
en niet uitgerold. Zie V1 in `docs/RELEASE-VOORWAARDEN.md` voor de stappen en de
terugval.

**Zelfstandig activeerbaar:** ja. Fase A heeft geen enkele databron nodig die er
niet is, en zij hangt niet aan fase B, C of D.

---

## Fase B — niveau 1 Report Engine, Capacity Intelligence binnen de toegestane gebruiksvormen

**Gradatie: C voor de rapportage, B voor de capaciteitsvoorraad.**

| onderdeel | stand | gemeten |
|---|---|---|
| niveau 1 Report Engine | DRAAIT | 4 rapportages; 11–12 modules; PDF 132–172 kB in 1,3–4,7 s |
| Area Intelligence | DRAAIT | `locatieprofiel` en `initiatieven` in de uitkomst |
| Property Intelligence | DRAAIT | `gebouwkenmerken` en `dak` in de uitkomst |
| Capacity Intelligence | DRAAIT | `infrastructuur` en `netbeheerder` in de uitkomst |
| Opportunity Intelligence | DRAAIT | `kansen` in de uitkomst |

**De grenzen die blijven, en zij zijn geen openstaand werk maar beleid:**

1. **De Capaciteitskaart kent vier gescheiden gebruiksvormen.** Gemeten:
   `COMMERCIELE_DIENSTAANBIEDING` TOEGESTAAN, `OPVRAGING` en
   `INTERNE_VERWERKING` TOEGESTAAN, `KLANTRAPPORT` TOEGESTAAN, en
   `COMMERCIELE_HERPUBLICATIE` en `SEO_PAGINA` **GEWEIGERD**. Dat laatste paar
   is de reden dat er geen netcongestiemonitor als openbaar product bestaat.
2. **Een gebiedsstand wordt nooit een uitspraak over een aansluiting** (§11).
   Dat staat in elke rapportage als voorbehoud en in het beheerscherm bij de
   congestietelling.
3. **Regionaal en landelijk netvlak worden nooit samengevoegd** (§13): twee
   richtingen × twee netvlakken, afgedwongen door `machineleesbareStand()`.
4. **De capaciteitsvoorraad staat niet in de repository** — V4. Dat is een
   operationele voorwaarde: zonder voorraad is er geen stand, en dat is niet
   hetzelfde als geen beperking.

**Zelfstandig activeerbaar:** ja, en met een belangrijke eigenschap — één
ontbrekende databron blokkeert niet de hele fase. Gemeten op een echte
rapportage: de initiatievenmodule kwam uit op LEEG met de reden erbij, en de
andere elf modules kwamen gewoon gereed. Dat is §56 letterlijk: *"Eén ontbrekende
databron mag niet alle productiewaarde blokkeren."*

---

## Fase C — niveau 2, niveau 3, offerte-integratie, Commercial Intelligence

**Gradatie: A voor de keten, B voor CRM en e-mail.**

| onderdeel | stand | gemeten |
|---|---|---|
| niveau 2 individuele analyse | DRAAIT | `/api/intern/beheer/niveaus` → 200; 17 gegevenssoorten |
| niveau 3 businesscase | DRAAIT | businesscase vastgelegd; tvt 14,2 jaar (ondernemer), 8,0 jaar (VvE) |
| offertevoorbereiding | DRAAIT | 2 offerteregels, controletotaal € 113.336 = de investeringsindicatie |
| Portfolio Intelligence | DRAAIT | 4 CSV-rijen → 3 unieke panden; niet opgeslagen |
| Commercial Intelligence | DRAAIT | `GET /kwalificatie` → 200, 4 vragen |
| CRM-testintegratie | **B** | modus `test`; 4 leads vastgelegd, **nul verstuurd** |
| E-mailtestintegratie | **B** | modus `test`; 4 berichten vastgelegd, **nul verzonden** |
| automatische opvolging (§12) | **B** | 9 acties; `naarBuiten()` = 0 in de geïsoleerde omgeving |

**Waarom CRM en e-mail op B staan en niet op C.** Er is nog nooit met de echte
dienst gesproken. De adapter bestaat, de testmodus is op een toets bewezen, en
de verzendweg van de geïsoleerde omgeving **gooit** in plaats van te slagen —
dat is de enige manier om `naarBuiten() === 0` te onderscheiden van een barrière
die stil zou slagen. Maar een adapter die alleen tegen zichzelf heeft gepraat,
is niet gereed voor deployment.

**De twee voorwaarden die de commerciële uitkomst beperken** staan in
`docs/strategisch-dossier/commerciele-acceptatie.md`: er is geen vastgestelde
prijsstaffel, en de vermogensbesparing kan niet worden gewaardeerd.

**Zelfstandig activeerbaar:** ja, maar niet zinvol zonder fase B — niveau 2 bouwt
op de rapportage van niveau 1.

---

## Fase D — datagedreven SEO-publicatiebatches, Authority-producten, geografische intelligence

**Gradatie: A, en voor de publicatiekant bewust niet verder.**

| onderdeel | stand | gemeten |
|---|---|---|
| Authority Engine | DRAAIT | 4 producten, 459 bestanden in `uitvoer/authority/producten/` |
| automatische actualisatie | DRAAIT | één synthetische cyclus, oordeel PASS, **0 verzoeken naar buiten** |
| bedrijventerreinintelligence | DRAAIT | 3.646 terreinen in 338 gemeenten, uit 37 van 56 gemeten WFS-attributen |
| geografische SEO | A | 4.701 routes in het register |

**Waarom de publicatiekant niet verder komt dan A, en dat is een besluit:**

1. **Massale SEO-publicatie is niet toegestaan** zonder aantoonbare bevoegdheid
   (§5). De pagina's bestaan; publiceren is een handeling met gevolgen.
2. **Eén van de vier Authority-producten mag openbaar.** Gemeten: alleen de
   gemeentelijke energieprofielen hebben vijf bronnen die alle vijf
   `publiek: true` zijn. De transportmonitor valt af omdat het
   transportvormenregister geen post in `RECHTEN` heeft; de
   subsidie-/wetgevingsmonitor omdat `rvo_subsidies` op `publiek: false` staat.
   Eén bron met `publiek: false` sluit het hele product.
3. **De netcongestiemonitor blijft dicht.** Hij is technisch voorbereid —
   velden, kanalen en poort — en draagt **nul waarden**, omdat de
   Capaciteitskaart `SEO_PAGINA` en `COMMERCIELE_HERPUBLICATIE` weigert.
4. **De producten worden niet uitgeleverd.** `railpack.json` sluit `uitvoer` en
   `uitvoer/**` uit, en `publiek-artefact.mjs` rekent de map tot de interne set.
   Beide gemeten.

**Zelfstandig activeerbaar:** ja. Fase D hangt niet aan C.

---

## De gradatie per fase — §56 gelegd tegen §78

Deze tabel stond nergens, en dat was een gat: het bewijsveld van **PROD-01**
droeg de gradatie per fase, maar het plan dat de directie leest noemde het
woord *gradatie* nul keer. Een lezer kon dus niet zien hoe ver een fase is
zonder het register erbij te pakken.

De vijf gradaties staan hierboven in §78; dit is hun toepassing per fase.

| fase | gradatie | wat die gradatie hier betekent |
|---|---|---|
| **Fase A** — websiteverbeteringen, aanvraagroute, conversie, bestaande SEO | **gradatie C** | gereed voor gecontroleerde deployment. De conversieweg is gebouwd en getoetst; wat ontbreekt is de uitrol zelf (V1) en de API-origin (V9) |
| **Fase B** — niveau 1 Report Engine, Capacity Intelligence binnen de toegestane gebruiksvormen | **gradatie C** | gereed voor gecontroleerde deployment. De rapportageketen levert documenten en de poorten blokkeren uitgifte bij een bevinding |
| **Fase C** — niveau 2, niveau 3, offerte-integratie, Commercial Intelligence | **gradatie A**, met e-mail en CRM op **gradatie B** | technisch lokaal gereed. De keten loopt op testadapters; e-mail en CRM staan op B omdat de adapters bestaan en bewezen zijn, maar er nooit met de echte dienst is gesproken |
| **Fase D** — SEO-publicatiebatches, Authority-producten, geografische intelligence | **gradatie A** | technisch lokaal gereed. Publicatie vraagt een menselijk vrijgavemoment (§24), dus D komt niet verder dan A zonder besluit |

**Gradatie E komt in dit plan nergens voor, en dat is geen omissie.** E is
*volledig operationeel in productie*; met `PUSHED = NO` en `DEPLOYED = NO` kan
die nergens gelden. Zou hij hier staan, dan ware dat de ernstigste soort
onwaarheid in dit dossier: een claim dat iets in productie werkt terwijl er
niets is uitgerold. `docs/strategisch-dossier/test/drie-requirements-zonder-meting.test.mjs`
toetst dat na, en hij maakt onderscheid tussen een VERMELDING dat E niet geldt
en een TOEKENNING van E.

**Gradatie D (gereed voor publieke activering) ook niet**, en om dezelfde
grond: D vraagt de besluiten uit de directie-actielijst.

## §57 · De centrale feature flags

**Wat er is.** `data/seo/vlaggen.json` draagt per rapportagetype het besluit of
de conversieweg dat type bij naam mag beloven, met per besluit een `reden` die
een meting is. Dat bestand is **beleid** en geen uitvoer: `aan` is een besluit.
`scripts/seo/test/conversie.test.mjs` toetst iedere reden opnieuw tegen de laag
waar zij over gaat.

**Wat er per §57-onderdeel is, gemeten:**

| §57 vraagt een vlag voor | hoe het nu wordt geschakeld |
|---|---|
| conversieflow | `data/seo/vlaggen.json`, per rapportagetype |
| rapportageproducten | de modulekeuze hangt aan de ENTITEIT, niet aan een vlag |
| Capacity Intelligence | de **rechten** schakelen, niet een vlag: `mag(GEBRUIKSVORM)` |
| CRM | `CRM_MODUS` (`test` / anders) |
| e-mail | `MAIL_MODUS` (`test` / anders) |
| financiële berekeningen | de **prijsstatus** schakelt: zonder GOEDGEKEURDE post geen bedrag |
| niveau 2 en 3 | het afgeleide NIVEAU schakelt, uit de aangeleverde gegevens |
| Authority-producten | `--schrijf` op `maak-producten.mjs`; zonder vlag wordt niets weggeschreven |
| SEO-publicatiebatches | `data/seo/publicatiebesluit.json` |
| automatische synchronisatie | de scheduler heeft **geen cron en geen daemon**: hij draait per cyclus |
| dashboardfunctionaliteit | `RAPPORT_BEHEER_SLEUTEL` — zonder sleutel 503, met verkeerde sleutel 401 |

**De eerlijke conclusie hierover:** er is geen één centraal vlaggenbestand dat
alle twaalf onderdelen schakelt, en dat is **met opzet niet gebouwd**. Vier van
de twaalf worden geschakeld door iets dat sterker is dan een vlag: een
licentierecht, een prijsstatus, een afgeleid niveau, of de aanwezigheid van een
sleutel. Een vlag die daar bovenop komt, kan afwijken van de werkelijkheid die
hij beweert te schakelen — en dan staat er een vlag op `aan` terwijl de
onderliggende poort weigert.

**Wat §57 wél eist en wat is afgedwongen:** *"Voorkom onbedoelde publieke
activering."* Gemeten door `releasebranch.mjs` controle 9: elke
`/api/intern`-route in beide servers hangt aantoonbaar achter een sleutelgrendel.
Die controle vond er meteen één die dat niet deed —
`/api/intern/rapportage/testadapters` gaf de volledige HTML van elk bericht en
de velden van elke lead terug zonder enige controle. Dat gat is gedicht.

---

## §59 · Deploymentvoorbereiding — wat er per onderdeel klaarstaat

| §59 noemt | stand | wat er is |
|---|---|---|
| websitebuild | C | geen buildstap; de repositorywortel IS de webroot (railpack `staticfile` → Caddy) |
| API | C | `api/server.js`, één afhankelijkheid (express) |
| database | **n.v.t.** | er IS geen database — de persistentie is het bestandssysteem plus JSON-registers |
| migraties | C | de profielversie; `profielen:migreer`, met een droogloop |
| scheduler | A | geen cron, geen daemon: per cyclus aan te roepen |
| workers / queue | A | `api/rapport/wachtrij.js` met `GRENZEN`, in het geheugen |
| opslag | C | `RAPPORT_OPSLAG`, buiten de repository, met bewaartermijn van 7 dagen |
| e-mail / CRM | B | testadapters; zie fase C |
| secrets | C | `intelligence/.env.voorbeeld` met uitsluitend LEGE sleutels, gemeten |
| monitoring / logging | A | `/api/intern/rapportage/toestand` en het beheerscherm; geen externe monitor |
| back-ups / herstel / rollback | C | `opslagbackup.mjs --proef` PASS — de voorziening zelf: manifest, incrementele ronde, integriteitscontrole, bewaartermijn — plus `herstelproef.mjs` 9/9 teruggezet met negatieve proef GOED |

**Geen nieuwe hostingarchitectuur.** §59 vraagt dat uitdrukkelijk, en er is er
geen bijgekomen: de bestaande railpack-/Caddy-opstelling blijft, met de
exclude-lijst als enige scheiding tussen publiek en intern.

---

## De voorwaarden die een UITROL blokkeren

Deze twee staan in `docs/RELEASE-VOORWAARDEN.md` als BLOKKEREND en zij zijn
beide **niet** door deze ronde opgelost, omdat zij geen code zijn:

1. **V1 · `/aanvraag` staat niet op `origin/main`.** De conversieweg is gebouwd
   en niet uitgerold.
2. **V7 · een beheersleutel staat in de historie van commit `23def60`.**
   Gemeten: dat bestand staat op **geen enkele remote tak**, is geen voorouder
   van `origin/main`, en HEAD loopt er ruim tachtig commits op voor. Het blokkeert
   dus een **push**, niet deze branch. Historie herschrijven is een onomkeerbare
   handeling en vraagt een expliciete opdracht (§5).

Hier stond **V8 · de apex weigert echte browsers** als derde. Hij is op
3 december 2026 met een echte Chrome nagemeten en weerlegd: de apex geeft 301
naar `www` en daar 200. De 403 trof alleen `fetch` met een gespoofde
browser-UA. V8 blokkeert dus niets meer; zie V8 in dat bestand. Daarmee klopt
de kop van deze paragraaf ("deze twee") ook weer — er stonden drie punten
onder.

En twee directiebesluiten die geen blokkade zijn maar een keuze: V3 (de
Capaciteitskaart op een openbare pagina) en V6 (het dashboard in productie
bereikbaar maken).

---

## De releasebron — één, en niet twee

**Hier stonden tot 5 december 2026 twee bronnen, en de onveilige stond
vooraan.** Deze paragraaf zei dat `releasebranch.mjs` *"het commando afdrukt
dat de directie zelf kan geven"*, en dat commando was
`git switch -c release/vibe-acquisition-<datum> <HEAD-sha>` met een
`git push origin HEAD` eronder. Tegelijk zegt `docs/RELEASE-VOORWAARDEN.md`
letterlijk: *"Een `git switch -c` vanaf HEAD zou die twee commits WEL meenemen
— zij zijn voorouders."* Dat zijn **23def60** (V7, een beheersleutel) en
**1a48485** (V12, 26 pandadressen). Twee documenten, twee tegengestelde
instructies: §17 van de Final Activation Order vraagt dat die tegenspraak
verdwijnt, en dit is hem.

**Er is één gecontroleerde releasebron: de wortelcommit zonder ouder.**

| wat | waar |
|---|---|
| de bron bouwen en keuren | `node scripts/release/schonebranch.mjs` |
| de bron vaststellen, keuren en de drift meten | `node scripts/activeer.mjs` |
| de negen voorwaarden op de **boom** | `node scripts/release/releasebranch.mjs` |

Het verschil tussen die drie is geen smaak. `releasebranch.mjs` meet de BOOM
van de huidige commit en zegt niets over de HISTORIE. `schonebranch.mjs` bouwt
een commit **zonder ouder**: geen ouder betekent geen voorouders, en dus geen
23def60 en geen 1a48485. De boom van de ontwikkelcommit gaat daar in als
**inhoud**; de commit die eruit komt staat los van die historie.

**De bron wordt niet vastgepind op een SHA, en dat is gemeten en niet bedacht.**
Twee bouwen van dezelfde werkboom geven dezelfde **boom** en een **andere
commit**, omdat `git commit-tree` de klok meeneemt. De identiteit van de
releasebron is daarom zijn boomhash. Dat heeft een praktisch gevolg dat op
5 december 2026 is nagemeten: de eerder gemelde schone wortelcommit verschilt
**103 paden** van een bouw op de definitieve commit — zij mist dus werk dat wel
is geaccepteerd. `scripts/activeer.mjs` meet dat verschil bij elke draai als
stap 4, want §17 vraagt ook *"controleer dat alle definitieve wijzigingen zijn
opgenomen in de veilige release"*.

**Er is geen tweede weg.** Een procedure die bij een ontbrekende of onvindbare
bron terugvalt op `HEAD`, valt terug op de historie die V7 en V12 draagt.
`bepaalReleasebron()` in `scripts/activeringsgrenzen.mjs` kent `HEAD` daarom
niet als kandidaat: lukt de opgegeven bron niet, dan is de uitkomst *geen
bron*, met de grond erbij, en komt de procedure niet verder dan lezen.
`scripts/test/activeringsgrenzen.test.mjs` legt dat vast — met de
HEAD-terugval erin ingebracht valt die toets om.

De bestaande ontwikkelbranch blijft (§58). Er is deze ronde **niets gepusht**.
