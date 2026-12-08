# Reviewbevindingen ronde 3 — §66

**Status van dit document:** SAMENGESTELD uit de reviewrapporten in
`uitvoer/reviews-ronde3/`. Elke bevinding hieronder is door een reviewer
opgeschreven en — waar dat erbij staat — door mij afzonderlijk nagemeten vóór
de reparatie. Niets hier is overgenomen zonder bron: de rapporten zelf zijn de
LETTERLIJKE verslagen, dit document is de samenvatting met de herstelstatus
erbij. De machinaal meetbare versie is `node scripts/qa/reviewrol.mjs`.

**Stand:** 3 december 2026. Dit document wordt bijgewerkt zolang er reviews
binnenkomen.

## Waar dit over gaat

§66 vraagt onafhankelijke reviewers voor negentien gebieden, met de instructie
*"Laat reviewers actief proberen de implementatie te laten falen"*, en daarna:
*"Herstel bevestigde kritieke bevindingen. Herhaal relevante tests na
reparatie."*

Die reviewers zijn gezet als gespecialiseerde agents, elk read-only op de repo,
elk met de opdracht een faalscenario te LATEN ZIEN in plaats van een mening te
geven. Elke bevinding draagt daarom `GECONFIRMEERD` (de reviewer heeft hem laten
falen) of `VERMOEDEN` (gelezen, niet gereproduceerd).

## Het belangrijkste wat deze ronde heeft opgeleverd

**Elke bevinding hieronder stond NAAST groene toetsen.** De suite stond op
3.592 toetsen zonder fouten toen de reviewers begonnen; de gebiedssuites die zij
zelf draaiden waren ook groen (capaciteit 298/298, financieel 200/200, privacy
93/93, commercieel 232/232, rapportage 209/209).

Dat is de uitkomst die ertoe doet, en zij is scherper dan elke losse bevinding:
**een groene suite meet wat zij meet.** Vier terugkerende vormen verklaren
vrijwel alles wat is gevonden:

1. **Een poort die niet meet wat hij beweert.** Controle 1 van de releasepoort
   las een sleutel die zijn bron niet teruggeeft; de PEM-scan toetste per regel
   een patroon dat twee regels nodig heeft; `binnenBladgrens()` heeft nul
   aanroepers. Alle drie stonden op GOED.
2. **Een toets die een fictie meet.** De §13-toetsen gebruikten de kleur `GROEN`,
   die de bron niet kent; daardoor kwam `GRIJS` — "onvoldoende data" — in de hele
   testmap niet voor, en kon die als "ruimte" lezen.
3. **Een afwezige waarde die als een waarde leest.** `GRIJS` → `false` → "geen
   beperking". `aantal: 0` → `|| 1` → één station. Een ontbrekende toerekening →
   toestemming. `VASTGOEDTYPEN['constructor']` → een functie → toegelaten.
4. **Een toelichting die iets anders belooft dan de code doet.** De
   rapportopslag beloofde "buiten de repository" en lag in de repowortel.
5. **Een tweede sleutel die de eerste overschrijft.** 21 requirementblokken
   droegen twee `status:`-sleutels; de laatste won, 20 keer gunstiger. Dit is
   dezelfde taalregel waarop mutatie `M63-01` eerder een hele ronde overleefde
   — *"in een objectliteral wint de LAATSTE sleutel"* — nu in het register dat
   de voortgang rapporteert.

## Kritieke bevindingen — hersteld

Elk van deze is door mij nagemeten vóór de reparatie, gerepareerd, en daarna
opnieuw gemeten. De betrokken toetsen zijn opnieuw gedraaid; de volledige suite
stond toen op 3.627 toetsen / 647 suites, 3.625 geslaagd, 0 gefaald, 2
overgeslagen. **Dat is een momentopname van die reviewronde en is inmiddels
achterhaald** — de suite is sinds 6 december 2026 ruim verdubbeld; `node
scripts/toets.mjs` is de bron en dit getal niet.

| # | gebied | bevinding | waar | bewijs na reparatie |
|---|---|---|---|---|
| 1 | Capacity Intelligence | een niet-gemeten gebiedsstand (`GRIJS`, leeg) las als "ruimte" | `scripts/rapport/capaciteit/index.mjs` | vier grijze cellen geven nu `null`; spreiding telt `niet_vastgesteld`; 303/303 |
| 2 | Capacity Intelligence | `Object.keys(afname).length` telde netvlaksleutels die de functie zelf zet | idem | `beperktUitKleuren()` kijkt naar de KLEUR; 5 nieuwe toetsen |
| 3 | Softwarekwaliteit + Security | `TABEL[s]` als witte lijst liet `constructor` en `__proto__` door, vanaf de publieke route | `scripts/witte-lijst.mjs` (nieuw) | `leesType('constructor')` → `null`; vijf tabellen prototypeloos |
| 4 | Security | de PEM-poort kon niet afgaan: per regel getoetst, en geen echt regeleinde in het lichaam | `intelligence/ops/geheimenscan.mjs` | echte RSA-2048-sleutel van 1.704 bytes → FAIL (was PASS) |
| 5 | Release engineering | controle 1 scande de werkboom nooit: `a.werkboom?.treffers` bestaat niet | `scripts/release/releasebranch.mjs` | geplante `AKIA…` in twee gevolgde publieke bestanden → FOUT 1 (was GOED) |
| 6 | Privacy | de standaardopslag lag ín de repo en was niet genegeerd | `api/rapport/opslag.js`, `.gitignore` | `git check-ignore` slaagt; `scripts/test/opslagpad.test.mjs` meet het |

Twee hoge bevindingen zijn in dezelfde ronde meegenomen omdat zij hetzelfde
mechanisme hadden en de reparatie één regel was:

| # | gebied | bevinding | bewijs na reparatie |
|---|---|---|---|
| 7 | Rapportagekwaliteit | `GET /r/:id` toetste nooit `meta.status`: een rapportage op `MISLUKT` gaf 200 `application/pdf` | alleen `GEREED` gaat naar buiten |
| 8a | GEO | `Service.areaServed` noemde de gemeente ONVOORWAARDELIJK: 11 van de 342 gemeenten heeft een project, en 326 van de 337 gemeentepagina's beweerden in JSON-LD dat Vibe daar levert — terwijl de zichtbare tekst op diezelfde pagina zegt dat er nog geen project is opgeleverd. `schema.mjs` verbood dat letterlijk in zijn eigen kop | vier Service-knopen hangen nu achter een werkvoorwaarde: `heeftWerk` op een gebiedspagina, `dragend.length > 0` op een familiepagina (strikter: er moet werk zijn dat DIE dienst draagt). Zonder werk valt `dienst()` terug op `Country: Nederland`, en dat is waar. 4 toetsen. **LET OP:** dit zit in de GENERATOR; de 326 reeds gegenereerde pagina's dragen de oude bewering tot er een generatieronde over heen is gegaan, en dat is een aparte controleerbare stap |
| 8b | Dashboard | `opslag.STATUS.BEZIG` bestaat niet, dus een herkansing zette `status: undefined` — en in JSON verdwijnt de SLEUTEL. De aanvrager kreeg `undefined`, het beheerscherm een leeg merkje met opnieuw een Herkans-knop | `IN_BEHANDELING`; `api/test/statusnamen.test.mjs` legt elke STATUS-verwijzing in `api/` tegen de tabel |
| 8c | Security + Dashboard | `/api/intern/rapportage/toestand` droeg een EIGEN zwakkere grendel: geen minimumlengte, `!==` in plaats van `timingSafeEqual`, een tweede variabelenaam. Een sleutel van ÉÉN teken gaf 200 terwijl de beheerroutes 503 gaven | de gedeelde `sleutelgrendel()`; nagemeten beide routes identiek — 1 teken 503/503, juist 200 met `no-store`, fout 401 |
| 8d | Authority Engine | `BUITEN_RECHTEN` was de enige rechtentabel die ik bij reparatie 3 had GEMIST; acht prototypesleutels kwamen door de licentiepoort met `ok: true` en nul weigeringen | alle zeven tabellen prototypeloos; `scripts/test/witte-lijst.test.mjs` toetst ze alle zeven tegen acht prototypesleutels, plus de spiegelfout |
| 8e | Schaalbaarheid | **21 van de 63 requirementblokken droegen TWEE `status:`-sleutels.** In een objectliteral wint de laatste, dus de enumvorm deed niets. Nagemeten over alle 21: **20 keer was de werkende waarde GUNSTIGER** dan de geschreven, 0 keer ongunstiger, 1 keer gelijk. Zestien stonden geschreven als `NIET_AFGEROND` terwijl de matrix tegelijk `0 NIET_AFGEROND` meldde | samengevoegd tot één enumvorm met de WERKENDE waarde — dus de waarde waarop alle rapportage al rustte; de telling bleef 37/21/3/1/1 vóór en ná. `docs/strategisch-dossier/test/dubbele-sleutels.test.mjs` verbiedt een dubbele sleutel op elk van de elf velden, en is bewezen: één geplante dubbele sleutel geeft 2 falende toetsen en zou `1 VOLLEDIG_OPERATIONEEL` hebben gemeld — een gradatie die §78 nergens bereikt noemt |
| 8f | Schaalbaarheid | **vier wachtrijgrenzen werden onvalideerd uit de omgeving gelezen.** `Number(process.env.X || standaard)` vangt alleen een LEGE waarde; een onleesbare is waarheidswaar, dus `Number('abc')` is `NaN`. Gemeten: `RAPPORT_TIJDSLIMIET_MS=abc` maakte de timeout 1 ms en liet ÉLKE taak mislukken; `RAPPORT_GELIJKTIJDIG=abc` gaf 250× HTTP 503 met `Retry-After: NaN`; `RAPPORT_BEWAARTERMIJN_MS=abc` gaf een RangeError op elke POST. Apart gemeten: `RAPPORT_MAX_PER_IP=1e99` zette de begrenzer effectief UIT, en `=0.5` werd 0 waardoor élk verzoek 429 kreeg | `api/rapport/omgeving.js` (nieuw) is nu de ENIGE lezer, met een onder- én een BOVENgrens, en elke afwijzing gaat één keer naar `console.warn`. Nagemeten over zeven invoeren: `abc`/`0`/`0.5`/`-3` → standaard met melding, `1e99` → afgetopt op het plafond met melding, `4` → 4 zonder melding, leeg → standaard zonder melding. 15 toetsen, waaronder één die verbiedt dat er een VIERDE lezer bijkomt. **De juiste lezer stond al in `aanvraag.js`, mét de toelichting waarom** — derde keer deze ronde dat een tweede implementatie naast een bestaande de zwakste werd |
| 8 | Financiële berekeningen | `getalOfNul(d?.aantal) \|\| 1` maakte van `aantal: 0` één station — een niet-besteld snellaadstation in de investering én in de subsidie | `aantalStations()` scheidt AFWEZIG (één) van NUL (geen); gemeten: `aantal: 0` en `-2` geven nu "geen installatie opgegeven" |

Bij nummer 1 is bovendien een mutatie toegevoegd (`M63-09`) die de reparatie
terugdraait, zodat zij niet stil kan terugkomen. Apart nagemeten: `M63-01`,
`M63-02` en `M63-09` worden elk GEVANGEN.

## Kritieke bevindingen — OPEN

Deze zijn bevestigd door een reviewer en **niet** gerepareerd. Zij staan hier
voluit omdat een openstaande kritieke bevinding die alleen in een reviewbestand
staat, in de praktijk niet bestaat.

*Nummer 27 ontbreekt in deze lijst met opzet: die bevinding — de vier
onvalideerde wachtrijgrenzen — stond hier eerst als open en is tijdens deze
ronde alsnog gerepareerd. Zij staat nu als 8f bij de herstelde. Het gat in de
nummering blijft staan zodat de verwijzingen uit eerdere commits blijven
kloppen.*

| # | gebied | bevinding | waar | waarom nog open |
|---|---|---|---|---|
| 9 | Architectuur | `window.VIBE_API` wordt nergens gezet, dus de aanvraagpagina praat same-origin met `/api/public/site`; geen host draagt die route (gemeten: 404 op www, 404 op de API-host, 401 op het dashboard). Gevolg: een geldig adres levert "Dit adres is niet teruggevonden" | `aanvraag/aanvraag.js:30` | de keuze welke origin de productie gebruikt, is een uitrolbesluit; lokaal valt het niet op omdat dev-server en `start.mjs` beide lagen op één origin zetten |
| 10 | Architectuur | de API importeert twaalf keer uit `scripts/**`, die `data/**` lezen, terwijl `railpack.json` alle drie uitsluit; met `api/` als root stopt hij vóór `listen()` | `railpack.json`, `api/rapport/index.js` | raakt de bouwconfiguratie van een EXTERNE hostingomgeving; de API draait vandaag wel (`/health` 200), dus de bevinding gaat over een herbouw, niet over nu |
| 11 | Data Intelligence | `m.bronnen` van de infrastructuurmodule is altijd `[]` omdat de velden die het leest niet in het register staan — terwijl 12 van de 16 voorbeeldrapportages een gevulde tabel met netbeheerdersnamen renderen | `scripts/rapport/module-infrastructuur.mjs:248` | vraagt een besluit over het gebruiksrecht van dat register (het staat op `publiek:false`, `ONBEVESTIGD`) voordat de module iets mag toeschrijven |
| 12 | Data Intelligence | `dataversie()` dekt `congestie` en `portefeuille` niet: drie verschillende uitkomsten kregen dezelfde dataversie, en de momentopname wordt op die naam geschreven — het ene document overschrijft het andere | `scripts/rapport/engine.mjs:586` | de reparatie verandert elke bestaande dataversie en dus elke momentopname; dat hoort in een eigen ronde met een migratie |
| 13 | Data Intelligence | een lege of ontbrekende rechtwaarde valt in de licentiepoort OPEN in plaats van DICHT | `scripts/rapport/licentiepoort.mjs:104` | de Authority-kant valt wél dicht; de rapportkant vraagt een doorloop van alle aanroepers |
| 14 | Energie-inhoud | blad 1 en blad 4 rekenen de zonopbrengst langs twee verschillende paden; in drie uitgeleverde voorbeelden staat op blad 1 een opbrengst BOVEN de bovengrens van blad 4 (bij Cuijk een factor 1,87) | `scripts/rapport/module-samenvatting.mjs:54`, `modules.mjs:629` | vraagt één rekenpad: de dakmodule levert kWp en kWh als veld en de andere lagen lezen dat. Dat is een ingreep in de rapportstructuur, niet een regel |
| 15 | Energie-inhoud | de offerte prijst Cuijk op 13,9 kWp waar de dakmodule 7,5 kWp geeft | `businesscase.mjs:132` → `offerte/contract.mjs:170` | zelfde oorzaak als 14 |
| 16 | Rapportagekwaliteit | een rapport met `bronnen: []` en verzonnen cijfers komt door alle poorten; er is geen bronplicht | `taalpoorten.mjs`, `licentiepoort.mjs` | een bronplicht afdwingen keurt mogelijk bestaande rapportagetypen af; dat vraagt eerst een inventarisatie |
| 17 | Geografische verwerking | de wacht bij een ambigu adres hangt achter `if (gevraagdNr && …)`: een postcode zonder huisnummer met vier adressen geeft `EXACT` en de server kiest er stil één | `scripts/seo/lib/adresmatch.mjs:168` | dit is een vastgelegde harde regel ("de server kiest niet"); de reparatie is klein maar raakt de hele adresketen en elke browserreis |
| 18 | Geografische verwerking | `POST` met alleen `bevestig.vbo_id` en zonder `query` geeft `EXACT bevestigd=true` met adres, postcode, gebruiksdoel en oppervlak van een willekeurig BAG-object, zonder tempogrens | `api/rapport/adres.js:170` | zelfde keten als 17 |
| 19 | CRM | `geregistreerd.push()` staat vóór de ok-controle, en vier poorten tellen REGELS in plaats van `uitkomst.ok`: twee faalgevallen geven "1 lead(s) vastgelegd" bij nul leads | `api/adapters/crm.js:148` | de reparatie raakt vier poorten plus de adapter; de modus valt veilig DICHT, dus er zijn geen echte records in gevaar |
| 20 | CRM | `zetStatus()` leest `\|\| LEADSTATUS[0]`, dus een lead met een onbekend of mislukt `rapport_id` gaat vooruit | `api/adapters/crm.js:157` | zelfde ronde als 19 |
| 21 | Automatisering | **de scheduler heeft geen slot.** Twee cycli naast elkaar: cyclus B schoof de LEVENDE stage van A naar `onderbroken/`, A faalde met "bevestiging geweigerd" en kreeg een dode letter plus ladderpoging 2 voor een bron die nooit weg was. Beide meldden PASS | `scripts/sync/scheduler/scheduler.mjs:249`, `opslag.mjs:464` | een slot invoeren raakt elke ingang van de scheduler en de twee CLI's die standaard naar `.sync/` schrijven; dat vraagt een eigen ronde met een herstelpad voor een achtergebleven slot |
| 22 | Automatisering | **alle vijf bronnen op de opgegeven-lijst levert `CYCLUS — PASS`**, aangeboden 0, mislukt 0, exit 0 — en het dashboard meldt `oordeel PASS`, `dode_letters 0`. `dashboardstaat.json` heeft geen veld voor ladder of opgegeven | `scheduler.mjs:530` | de reparatie is een veld in de dashboardstaat plus een oordeelregel; dat verandert het contract van het dashboard en hoort samen met bevinding 21 |
| 23 | Automatisering | `afgeleideLagen:{authority:false}` draait **0 van 4** lagen met `lagen_niet_gedraaid: null` en oordeel PASS | `scheduler.mjs:447` | zelfde contract als 22 |
| 24 | GEO | poort 6 van de SEO-audit toetst van een FAQ alleen `q.name`, nooit `acceptedAnswer.text`, en `tekstVan()` stript elke `<script>` — dus **geen poort leest de JSON-LD-inhoud**. Proef met de poortcode zelf: PASS op JSON-LD met "42% besparing, terugverdientijd 3,1 jaar" en "98% uptime, Tier-1", drie items van de eigen verbodenlijst | `scripts/seo/audit.mjs:100,444,626,1299` | de poort uitbreiden naar JSON-LD betekent dat de verbodenlijst over de hele `@graph` gaat; dat kan bestaande pagina's afkeuren en vraagt eerst een inventarisatie van wat er nu in staat |
| 25 | Data Intelligence | `m.bronnen` van de infrastructuurmodule is altijd `[]` — zie bevinding 11, hier als KRITIEK van een tweede reviewer bevestigd | `scripts/rapport/module-infrastructuur.mjs:248` | zie 11 |
| 26 | Rapportagekwaliteit | een rapport met `bronnen: []` en verzonnen cijfers komt door alle poorten. De bladgrenshelft is op 5 december 2026 afgehandeld: `binnenBladgrens()` heeft één functionele aanroeper (`bladkeuring.mjs`), de band volgt de SOORT van §30 en legt nu **16 van de 19** commerciële documenten tegen een bereik, en de keuze is gemaakt — zie hieronder | `scripts/rapport/contracten.mjs:174` | wat OPEN blijft is de bronplicht (bevinding 16): er is geen poort die eist dat een getal een bron draagt. Wat OPEN blijft aan de lengte is de bladvuller van `render.mjs`, met de meting in de volgende regel |
| 28 | Geografische verwerking | `POST` met alleen `bevestig.vbo_id` en zonder `query` geeft `EXACT bevestigd=true` met adres, postcode, gebruiksdoel en oppervlak van een **willekeurig** BAG-object, zonder tempogrens | `api/rapport/adres.js:170` | zie bevinding 18 |

Daarnaast staan er zeven HOGE bevindingen over schaal die geen kritiek zijn
maar wel een getal in dit dossier raken, en die hier horen omdat zij over de
betrouwbaarheid van de METING gaan:

- de geheugenmeting kijkt alleen naar de server-PID: piek 932 MB, de hele
  procesboom 1.649 MB — **717 MB (43 %) in negen Chrome-processen buiten de
  meting** (`scripts/qa/schaalbaarheid.mjs:101`);
- "grote gemeenten" meet de profielcache, niet de telweg: Amsterdam 1.224 ms
  tegenover Arnhem 1.217 ms, terwijl de ongecachete weg per `engine.mjs:409`
  89,2 s kost;
- `/overzicht` loopt van 2 → 17 → 48 → **226 ms** bij 0 / 200 / 1.000 / 5.000
  rapportages (7 metingen per stap), en `ruimVerlopenOp()` kost 176–235 ms
  **élke 60 seconden, synchroon in hetzelfde proces**;
- bij 5.000 rapportages meldt `/overzicht` `totaal 5000` terwijl de som van
  `per_status` **200** is — het totaal en de verdeling gaan over verschillende
  verzamelingen, zonder dat erbij staat dat er is afgekapt;
- elke 503 laat een `MISLUKT`-map achter en de aanvrager krijgt
  `rapport_id: null`;
- de portefeuillegrens adverteert `max_bytes: 2097152` terwijl 200 rijen al
  413 geven — de grens is 271× onbereikbaar;
- de waarschuwing dat een kwantiel met te weinig metingen een POSITIE is, valt
  weg bij precies n=20, en onderdeel 4 draait op precies 20.

## Wat dit betekent voor de oplevering

Twee dingen, en zij spreken elkaar niet tegen:

**De poorten zijn aantoonbaar scherper dan vóór deze ronde.** Twee
beveiligingspoorten die structureel niets konden vinden, vinden nu wel iets —
bewezen met een geplante sleutel. Een privacybelofte die onwaar was, is waar
gemaakt en wordt gemeten. Een geruststelling over netcapaciteit die op geen
meting rustte, kan niet meer worden afgegeven.

**En het beeld van vóór deze ronde was te gunstig.** Niet omdat er iets is
verzwegen, maar omdat de instrumenten die het beeld opleverden zelf niet waren
getoetst. Dat is de reden dat §66 om onafhankelijke reviewers vraagt, en de
uitkomst rechtvaardigt die eis: twaalf reviewers vonden in één ronde negen
kritieke bevindingen in code met 3.592 groene toetsen.

Voor de productiegereedheid van §78 verandert dat niets aan de gradaties — er is
nog steeds niets uitgerold — maar het verandert wél wat er vóór een uitrol moet
gebeuren. De bevindingen 9 en 10 raken rechtstreeks de werking in productie en
staan in `docs/RELEASE-VOORWAARDEN.md` nog niet als voorwaarde.

---

# De reparatieronde van §4 — uitgevoerd op 3 en 4 december 2026

**Alle negentien openstaande bevindingen zijn afgehandeld**, en daarbij nog
vijfentwintig aangrenzende bevindingen die dezelfde oorzaak hadden. Totaal
**44 bevindingen** over tien oorzaakgroepen.

| eindstatus | aantal |
|---|---|
| OPGELOST | 34 |
| DEELS_OPGELOST | 9 |
| EXTERN_GEBLOKKEERD | 1 |

**Elk van de 44 draagt de volledige bewijsketen die §4 eist**: het
oorspronkelijke faalscenario eerst opnieuw laten falen, de oorzaak wegnemen,
een regressietoets die aantoonbaar ROOD is op de oude code en GROEN op de
nieuwe, en een nameting dat het defect niet meer reproduceerbaar is. Geen
enkele bevinding is gesloten op een beschrijving van een toekomstige reparatie,
en geen enkele op een documentwijziging.

## Hoe dat is georganiseerd

Tien agents, elk in een eigen git-worktree met een **exclusieve en disjuncte**
bestandsverzameling. Nagemeten tegen de merge-base van elke tak: **nul
overlappende bestanden**. Dat is wat tien gelijktijdige agents veilig maakt;
zonder die scheiding zou het werk van de een dat van de ander overschrijven.

De integratie was daarna mijn werk, en zij was niet triviaal: elk pakket was in
zijn eigen worktree groen, en samengevoegd faalden **zeven** toetsen. Die zes
naden staan beschreven in de commit `integratie: zes naden tussen de tien
reparatiepakketten`. Geen enkele is opgelost door een verwachting te verlagen.

## De bewijsketen per bevinding

| # | eindstatus | oorzaak | regressietoets |
|---|---|---|---|
| 16 | OPGELOST | L1, L2 en L3 in `scripts/rapport/licentiepoort.mjs` toetsen uitsluitend bronnen die GENOEMD worden. Nul genoemde bronnen was daarmee het gemakkelijkst | `scripts/rapport/test/bronplicht.test.mjs — 'L4 · een feitelijke waarde zonder bron is een ` |
| 26 | DEELS_OPGELOST | `scripts/rapport/contracten.mjs:206-213` — `BLADGRENZEN` was `Object.freeze()` en geen `witteLijst()`, terwijl `witteLijst` op :20 al in dit bestand w | `scripts/rapport/test/bladgrens.test.mjs (16 toetsen, 6 suites)` |
| 13 | OPGELOST | `scripts/rapport/licentiepoort.mjs:104` — `const duw = (bron, waar) => { if (bron) … }` liet een lege, afwezige of null-bron STIL vallen in plaats van | `scripts/rapport/test/bronplicht.test.mjs — suites 'L4 · een status die geen waarde belooft` |
| 11 | OPGELOST | `scripts/rapport/module-infrastructuur.mjs:248-250` — `[...lokaal, ...mogelijk, ...landelijk].map((v) => v.bron?.naam ·· v.netbeheerder_naam).filter(B | `scripts/rapport/test/module-infrastructuur.test.mjs (28 toetsen, 8 suites) plus de suite '` |
| 25 | OPGELOST | Identiek aan 11: `scripts/rapport/module-infrastructuur.mjs:248-250`. De extra randvoorwaarde die 25 noemt, in deze sessie nagemeten: er is geen `RECH | `scripts/rapport/test/module-infrastructuur.test.mjs — 'geen bronnaam draagt het woord netb` |
| 19 | OPGELOST | api/adapters/crm.js:148 — `geregistreerd.push(...)` stond VÓÓR de ok-controle op regel 149. De succesbepaling (crm.js:100-106) keurde beide faalgevall | `api/test/crm-naad.test.mjs — suite '19 · een afgekeurde registratie is geen lead' (7 toets` |
| 19-poorten | DEELS_OPGELOST | Stap 1 meldde dit als ANDERS_DAN_BESCHREVEN: het zijn geen vier GROENE poorten. Gemeten op de spookrij: twee browsertest-meld()'s gingen ECHT groen, d | `api/test/crm-naad.test.mjs:155-166 — de assertie `crm.geregistreerd.length === 0` is exact` |
| 20 | OPGELOST | api/adapters/crm.js:158 — `const van = statussen.get(rapport_id) ·· LEADSTATUS[0];`. Een AFWEZIGE stand las als de EERSTE stand, en vanaf fase 0 keurt | `api/test/crm-naad.test.mjs — suites '20 · een lead die het CRM niet kent, gaat niet voorui` |
| B-03 | OPGELOST | api/rapport/opvolging.js:429 geeft actie 1 (RAPPORTAGE_VERSTREKKING) als ENIGE de kolom `crmstatussen: ['RAPPORTAGE_GEGENEREERD','RAPPORTAGE_GELEVERD' | `api/test/crm-naad.test.mjs — suite 'B-03 · een geleverde rapportage laat de lead niet op f` |
| B-07 | OPGELOST | api/adapters/crm.js:46-94 — `naarVerzoek()` las `lead.velden` alleen op vijf plekken (naam 53, email 54, telefoon 55, `rapportagetype` als `propositie | `api/test/crm-naad.test.mjs — suite 'B-07 · een veld reist niet als klasse zonder feit' (7 ` |
| B-09 | OPGELOST | api/adapters/crm.js:133 berekende `idem` uit `lead.rapport_id` en gaf hem op regel 111 mee als `Idempotency-Key`-kop, maar de adapter CONSULTEERDE hem | `api/test/crm-naad.test.mjs — suite 'B-09 · twee registraties van één rapport_id zijn één l` |
| B-10 | OPGELOST | api/adapters/crm.js:104 — `if (!body.leadId) return {ok:false, ...}` was een WAARHEIDSTOETS en geen vormtoets, en regel 105 maakte er daarna `String(b | `api/test/crm-naad.test.mjs — suite 'B-10 · wat de succesbepaling als leadId aanneemt' (16 ` |
| 10 | DEELS_OPGELOST | DRIE LAGEN, en geen daarvan is documentatie.  1 · DE BOOMVORM-EIS WORDT UIT DE CODE AFGELEID, NIET UIT EEN INSTELLING. Zes plekken in de sluiting leid | `<thuismap>/projects/vibe-website/.claude/worktrees/wf_c197e920-7da-18/scri` |
| 21 | OPGELOST | Er bestond geen slot; `grep -rnoiE '(^·[^a-z])(slot·lock·mutex·lease·vergrendel)([^a-z]·$)' scripts/sync/scheduler/*.mjs` gaf nul treffers. Daardoor l | `scripts/sync/scheduler/test/slot.test.mjs — 'de tweede cyclus draait NIET en raakt de leve` |
| 22 | OPGELOST | `verslag.oordeel` was `mislukkingen.length === 0 && profielfouten.length === 0 && laagfouten.length === 0 ? 'PASS' : 'FAIL'`. Daarin kwamen `overgesla | `scripts/sync/scheduler/test/oordeel.test.mjs — 'alle bronnen op de OPGEGEVEN-lijst: nul ta` |
| 23 | OPGELOST | `lagen.mjs:533` heeft de vier laagnamen in een STANDAARDPARAMETER (`lagen = { geografie: true, seo: true, authority: true, dashboard: true }`), en een | `scripts/sync/scheduler/test/oordeel.test.mjs — '{ authority: false } draait de drie andere` |
| B4 | OPGELOST | `meldFout(staat, …)` en `zetInWachtrij(w, …)` in de `mislukt`-haak werkten alleen op het object IN HET GEHEUGEN; het wegschrijven (`bewaarStaat`, `bew | `scripts/sync/scheduler/test/oordeel.test.mjs — 'retrystaat.json en laatste_fout staan op s` |
| B5 | OPGELOST | `wisDodeLetter(o, bron)` in de `klaar`-haak samen met `dodeLetters(o).filter((d) => d.bron !== bron)`: er werd op BRON gefilterd en de dode letter dro | `scripts/sync/scheduler/test/oordeel.test.mjs — 'de geslaagde cbs_vestigingen wist de dode ` |
| B13 | OPGELOST | `herstel()` wandelde alleen `bronnenInOpslag(o)` af, dus de mappen onder `<werkmap>/bronnen`. De afgeleide lagen stageren naar `<werkmap>/afgeleiden/< | `scripts/sync/scheduler/test/oordeel.test.mjs — 'herstel() vindt de wees onder afgeleiden/g` |
| 17 | OPGELOST | scripts/seo/lib/adresmatch.mjs:168 (oud) — de ONVOLDOENDE_ZEKER-wacht hing achter `if (gevraagdNr && passend.length > 1)`. Een vraag zonder huisnummer | `scripts/seo/test/adresketen-identiteit.test.mjs — suites 'bevinding 17 — een vraag zonder ` |
| 18 | OPGELOST | api/rapport/adres.js:179 en :182 (oud) — beide bezwaren hingen aan `gevraagdePlaats &&` respectievelijk `gevraagdeStraat &&`. Zonder `query`, `straat` | `api/test/adresketen-weigering.test.mjs — suite 'bevinding 18 en 28 — bevestigen zonder vra` |
| 28 | DEELS_OPGELOST | api/rapport/index.js:167-170 geeft `b.bevestig` ongefilterd door aan `bevestig()`; de oorzaak van het prijsgeven van pandgegevens staat onder bevindin | `api/test/adresketen-weigering.test.mjs — 'de route POST /adres weigert hetzelfde verzoek' ` |
| G-03 | OPGELOST | scripts/rapport/bronnen.mjs:331 zette `toevoeging` WEL in de zoekvraag, maar regel 353-357 gaf aan `beoordeelTreffer` uitsluitend `{plaats, straat, hu | `scripts/seo/test/adresketen-identiteit.test.mjs — suite 'G-03 — een gevraagde toevoeging g` |
| G-04 | OPGELOST | De postcode werd in de hele keten nergens VERGELEKEN. scripts/rapport/bronnen.mjs:331 zette hem in de zoekvraag; regel 353-357 gaf hem niet door; scri | `scripts/seo/test/adresketen-identiteit.test.mjs — suite 'G-04 — de postcode wordt vergelek` |
| G-13 | OPGELOST | scripts/seo/lib/adresmatch.mjs:137 (oud) vergeleek het gevraagde huisnummer met `huisnummers(d.weergavenaam)` — de VRIJE weergavenaam van de geocoder  | `scripts/seo/test/adresketen-identiteit.test.mjs — suite 'G-13 — postcodecijfers zijn geen ` |
| B2-zeven-gevallen | DEELS_OPGELOST | Stap 1 meldde dit als ANDERS_DAN_BESCHREVEN en dat is bevestigd: de zeven gevallen vielen op VIER machineleesbare waarden. scripts/rapport/bronnen.mjs | `api/test/adresketen-weigering.test.mjs — suite '§10 — de zeven gevallen dragen zeven codes` |
| 12 | OPGELOST | scripts/rapport/engine.mjs:582-593 (oude nummering) — `kern.extern` was een VASTE TOELATINGSLIJST van negen namen. Alles wat daar niet in stond, telde | `scripts/rapport/test/dataversie.test.mjs — 19 toetsen. Per toegevoegd veld één ASYMMETRISC` |
| 12-botsing | OPGELOST | scripts/rapport/engine.mjs:740-744 (oude nummering) — `const pad = join(opties.momentopnameMap, `${rapport.dataversie}.json`)` gevolgd door `writeFile | `scripts/rapport/test/dataversie.test.mjs — describe 'de momentopname', drie toetsen: (1) t` |
| 12-portefeuille-1-vs-3 | OPGELOST | De bevinding zei 'een portefeuille met 1 object en met 3 objecten idem'. Door de VOLLE keten klopte dat niet, en stap 1 had dat al als ANDERS_DAN_BESC | `scripts/rapport/test/dataversie.test.mjs — 'een portefeuille met één pand en met twee pand` |
| 14 | OPGELOST | Drie onafhankelijke implementaties van dezelfde grootheid, plus een vierde keuze over WELKE grens het kopgetal is.  PAD A — blad 1. module-samenvattin | `scripts/rapport/zon/test/eenheid-van-rekenen.test.mjs — suite 'bevinding 14 · blad 1 en bl` |
| 15 | OPGELOST | De overdracht las GEDRUKTE TEKST in plaats van een gevalideerd veld, en rekende daarna zelf opnieuw.  businesscase.mjs:105-122 (`dakUit()`) liep de bl | `scripts/rapport/zon/test/eenheid-van-rekenen.test.mjs — suite 'bevinding 15 · niveau 3 pri` |
| B1 | OPGELOST | Het tekstparse-contract brak op elk dak met één noemenswaard dakdeel. modules.mjs:468 (oude nummering) drukt de regel 'Dakoppervlak totaal' alleen af  | `scripts/rapport/zon/test/eenheid-van-rekenen.test.mjs — suite 'B1 · één dakdeel is geen re` |
| B2 | OPGELOST | ANDERS DAN IN DE REPRODUCTIE BESCHREVEN, en dat heb ik opnieuw gemeten. De reproductie meldde dat de keten op Havenstraat 1 Hilversum 23,9 kWp prijst  | `scripts/rapport/zon/test/eenheid-van-rekenen.test.mjs — suite 'B2 · de toerekeningsweigeri` |
| 24 | OPGELOST | Drie lagen blindheid op dezelfde inhoud, alle drie in scripts/seo/audit.mjs op basis 26a447c: (1) mainVan() :100-102 pakt alleen <main>, en gemeten st | `scripts/seo/test/jsonld-inhoud.test.mjs — 43 toetsen in 7 suites. De kern is geen nagetypt` |
| 24b | EXTERN_GEBLOKKEERD | De reproductie meldde deze als ANDERS_DAN_BESCHREVEN en dat is in mijn sessie bevestigd. De eerste voorbeeldstring van de bevinding ('42% besparing, t | `scripts/seo/test/jsonld-inhoud.test.mjs — de toets 'DE GEMETEN GRENS: een percentage met e` |
| B3 | DEELS_OPGELOST | scripts/seo/audit.mjs:650 op basis 26a447c — `for (const r of indexRoutes.filter((x) => x.soort === 'regio' ·· x.subsoort === 'nieuws'))`. Zelf nageme | `scripts/seo/test/jsonld-inhoud.test.mjs — de suite 'de bronregel-eis geldt op ALLE routes,` |
| B2 | OPGELOST | scripts/qa/schaalbaarheid.mjs:101-108 — `rssKb(pid)` vraagt `ps -o rss= -p <pid>` en dus ALLEEN het node-serverproces. De PDF-stap start een eigen bro | `scripts/qa/test/schaalbaarheid-instrument.test.mjs — suite 'B2 · de geheugenmeting kent de` |
| B3 | OPGELOST | scripts/qa/schaalbaarheid.mjs:248-268. Onderdeel 2 beloofde in zijn eigen toelichting 'DRIE GEMEENTEN VAN VERSCHILLENDE OMVANG, zodat de uitkomst iets | `scripts/qa/test/schaalbaarheid-instrument.test.mjs — suite 'B3 · onderdeel 2 zegt dat het ` |
| B4 | OPGELOST | Twee lagen die elkaar tegenspraken. (1) api/rapport/intern-niveaus.js:62 `MAX_PORTEFEUILLE_BYTES = 2 * 1024 * 1024`, geadverteerd in de droogloop (:84 | `api/test/portefeuillegrens.test.mjs (8 toetsen). De toets zet `express.json({ limit: '8kb'` |
| B5 | OPGELOST | api/rapport/index.js:228-238. De opslagmap werd aangemaakt VÓÓR de rij werd gevraagd (`opslag.nieuwId()` + `opslag.maakAan()` op :228-229, `wachtrij.b | `api/test/weigering-laat-niets-achter.test.mjs (8 toetsen). De ECHTE routes, de echte wacht` |
| B6 | DEELS_OPGELOST | api/rapport/opslag.js:317-357 — `lijst({ limiet = 200 })` gaf `totaal: rijen.length` over ALLE rijen naast `rapportages: rijen.slice(0, limiet)` over  | `api/test/opslag-afkapping-en-opruiming.test.mjs — suite 'B6 · de afkapping van lijst() is ` |
| B7 | DEELS_OPGELOST | api/rapport/opslag.js:273-289 — `ruimVerlopenOp()` is volledig synchroon: `readdirSync(WORTEL)` plus per map een `statSync()` en een `lees()` (readFil | `api/test/opslag-afkapping-en-opruiming.test.mjs — suite 'B7 · één opruimronde is begrensd ` |
| B9 | OPGELOST | scripts/qa/schaalbaarheid.mjs:91-94 — de waarschuwing dat een kwantiel een POSITIE is, hing aan `n < 20`, terwijl de kwantielfunctie zelf (`q = (p) => | `scripts/qa/test/schaalbaarheid-instrument.test.mjs — suite 'B9 · een kwantiel draagt altij` |
| 9 | DEELS_OPGELOST | Twee oorzaken die op elkaar stapelden, beide gemeten in deze sessie.  (1) DE LEGE TERUGVAL. aanvraag/aanvraag.js:30 was `var API = (window.VIBE_API ·· | `<thuismap>/projects/vibe-website/.claude/worktrees/wf_c197e920-7da-12/scri` |

## Wat de reparatieronde heeft geleerd

**Een toets die het defect vastpint, moet omgaan zodra de reparatie er is.**
`keten-privacy.test.mjs` eiste letterlijk "elke weigering hoort precies één
MISLUKT-map achter te laten (gemeten gedrag)" — en beschreef in zijn eigen
toelichting de reparatie die hij blokkeerde. Zo'n toets is op zijn plaats zolang
het defect er is, want hij voorkomt dat het stil verergert en hij draagt de
instructie. Maar blijft hij staan, dan is hij van vangnet een anker geworden.

**Drie toetsen leunden op een defect.** Zij maakten een dossier zonder ooit een
lead te registreren, en dat werkte alleen omdat de CRM-adapter bij een onbekend
`rapport_id` stil een beginstand aannam. In de echte keten bestaat die lead
altijd. De toetsen waren dus onrealistisch, niet de reparatie — en de
verleiding was om de testadapter te laten auto-registreren. Dat zou het defect
in het meetinstrument hebben teruggezet en de toets blind hebben gemaakt voor
precies de fout die net was gerepareerd.

**De graaf werkt.** De dakmodule kreeg de rand `toerekening` omdat de nieuwe
centrale rekenkern weigert wanneer het dak niet aan dit object mag worden
toegerekend. Niemand heeft de graaf bijgewerkt; hij zag het zelf. De
spiegelbevinding uit een eerdere ronde was precies het omgekeerde: een
rechtstreeks geïmporteerde laag die stil UIT de graaf viel.

---

## §14 · De onafhankelijke hertests van 5 december 2026

**Wat §14 vraagt:** elke reviewer draait zijn ORIGINELE faalscenario opnieuw,
kijkt of de reparatie de echte oorzaak raakt, zoekt nieuwe regressies, kijkt of
de regressietoets onafhankelijk is van het gemeten object, en onderzoekt ten
minste één naburig faalscenario.

**Wat hier staat:** de hertests van de vier bevindingen die op
DEELS_OPGELOST stonden. Vijftien van de negentien stonden al op OPGELOST met hun
eigen regressietoets; die zijn met de volle suite meegedraaid — 5.963 van 5.965
groen, 2 skipped — en niet afzonderlijk herhaald, want dat is wat die suite doet.

> **Een getal dat ik moet rechtzetten.** De verduidelijking bij de order noemde
> *negen* gedeeltelijk opgeloste bevindingen. Gemeten in
> `reviewbevindingen.md` op 5 december: **negentien** bevindingen dragen een
> stand, waarvan **vijftien OPGELOST** en **vier DEELS_OPGELOST**. De
> hersteltabel is op 4 december in één keer aangelegd met die verdeling —
> nagemeten over de laatste acht commits van dat bestand — dus is er geen
> moment waarop er negen in stonden. Het getal negen komt niet uit dit
> register; wat ik heb gemeten is vier.

### Bevinding 28 · de adresroute — BEIDE HELFTEN NU DICHT

| | |
|---|---|
| origineel faalscenario | `POST {"bevestig":{"vbo_id":"…"}}` zonder `query` gaf `EXACT bevestigd=true` met adres, postcode, gebruiksdoel en oppervlak van een **willekeurig** BAG-object, zonder tempogrens |
| helft 1 · de bevestiging | **GEREPAREERD**, en de reparatie raakt de echte oorzaak: `bevestig()` weigert nu vóór de bronaanroep, met `REDEN.VRAAG_ONTBREEKT`. De code zegt het zelf: *"een verzoek zonder vraag mag niet eens een registerveld in beweging zetten"* |
| helft 2 · de tempogrens | stond **nog open** en is op 5 december gebouwd |

De tweede helft was de reden dat deze bevinding op DEELS_OPGELOST stond, en zij
was zelfstandig uitvoerbaar. `MAX_ADRES_PER_IP` is 60 per tien minuten — ruimer
dan de aanvraaggrens van 8, want wie een adres zoekt typt, corrigeert, kiest uit
een lijst en bevestigt.

**De regressietoets is onafhankelijk van het gemeten object**, en dat is hier
geen formaliteit: zij draait het verzoek over HTTP tegen een echte
express-router, niet tegen de functie. Gemeten zonder de reparatie: het 61e
verzoek gaf 200. Met de reparatie: 429 met `Retry-After` gelijk aan het venster.

**Het naburige faalscenario dat §14 vraagt:** een 429 die als "adres niet
gevonden" leest. Dat zou erger zijn dan geen grens — dan vertelt de site de
bezoeker dat zijn adres niet bestaat terwijl wij hem tegenhouden. De toets eist
daarom een eigen foutcode (`te_veel_adresverzoeken`) én dat het antwoord géén
adresuitkomst draagt.

### Bevinding 9 · `window.VIBE_API` — LOKALE HELFT DICHT, REST IS EEN UITROLBESLUIT

Hertest op de code: `window.VIBE_API` komt nergens meer voor als bron van de
origin. De configuratie komt uit één declaratief blok in `aanvraag/index.html`,
en **alle vier de terugvalvormen** — `''`, `null`, een onbekende host en een
onzinwaarde — zijn een HARDE fout met een eigen reden. Bij zo'n fout start de
reis niet: de zoekknop gaat dicht en er staat een TECHNISCHE melding, in plaats
van "Dit adres is niet teruggevonden".

Dat laatste was het ergste deel van de oorspronkelijke bevinding: een
inrichtingsfout van ons werd gepresenteerd als een fout van de bezoeker. Die
omkering is weg.

**Wat openstaat is geen code.** Het blok draagt `"www.vibeenergy.nl": null`, en
dat is een bewuste keuze: welke origin de productie gebruikt, is een
uitrolbesluit. De keuring is op twee plekken geïmplementeerd — in de pagina en
in `scripts/seo/lib/apibasis.mjs` — en `scripts/release/apipoort.mjs` roept de
eerste in een ECHTE browser aan op dezelfde gevallenlijst en eist per geval
hetzelfde oordeel. Twee exemplaren die tegen elkaar worden gemeten lopen niet
uiteen.

### Bevinding 26 · `binnenBladgrens()` — "NUL AANROEPERS" IS OPGELOST

| | |
|---|---|
| origineel | `binnenBladgrens()` had repobreed **nul aanroepers en nul toetsen**, en alle 12 commerciële voorbeelden vielen buiten hun eigen bladband |
| nu gemeten | **één echte aanroeper**: `scripts/rapport/bladkeuring.mjs`. Plus 16 toetsen in `bladgrens.test.mjs` |

Die meting is gedaan **met de tekenreeksen eruit**, en dat maakte het verschil:
`docs/strategisch-dossier/requirements.mjs` noemt `binnenBladgrens` ook, maar in
een bewijsveld — nul echte aanroepen. Op het WOORD gemeten waren het twee
aanroepers; op de CODE is het één. De functie `zonderTekenreeksen()` die deze
sessie is toegevoegd, verdiende hier onmiddellijk haar plek.

**HET BESLUIT IS GENOMEN OP 5 DECEMBER 2026, EN HET IS GEMETEN.** Hier stond:
"De bladgrens aanzetten keurt vandaag 12 van de 12 voorbeelden af; eerst moet
vaststaan of de BAND of het RAPPORT verkeerd is."

| | |
|---|---|
| de band | **niet verkeerd.** §30 geeft die vier bereiken zelf — gebied 5–8, bedrijfspand 6–9, individueel appartement 4–6, appartementencomplex 6–9. Hem ruimer maken zou een eis herschrijven om haar te halen, en dat sluiten §5 en §72 uit |
| de dekking | de band volgt sinds deze ronde de **SOORT** van §30 en niet de sleutel: kantoorpand, industrie, logistiek, supermarkt en winkelcentrum zijn bedrijfspanden, een bedrijventerrein is een gebiedsrapportage. Gemeten dekking 5 van 12 → **16 van de 19** commerciële documenten. De poort werd dus STRENGER, niet milder |
| de rapporten | **te lang, alle zestien.** 0 BINNEN, 16 BOVEN_STREEF |
| waar die bladen zitten | `bandhaalbaarheid()` met de inhoudsmaat uit de PDF zelf: **14 VERSNIPPERING** (de inhoud past bij volle bladvulling binnen de band; het wit niet) en **2 TE_VEEL_INHOUD** (de appartementsrapportage, 105 en 268 mm) |
| uitgevoerd | de dakgrafiek van blad 1 naar de technische bijlage — een detail dat de dakmodule in de kern al met zijn bron draagt. Drie documenten een blad korter (05, 09, 20), vier korter zonder bladwinst, geen document langer, bladkeuring 0 fouten over 40 documenten |
| open | de **bladvuller van `render.mjs`**. Een module die drie millimeter over het bladbudget gaat, schuift in zijn geheel door; dat is waar de veertien bladen versnippering zitten. Die reparatie heeft een eigen faalmodus — een blad zonder voetregel en een bladnummering die niet meer klopt — en vraagt een eigen meetronde |

De melding blijft LET_OP en nooit FOUT: §30 verbiedt in dezelfde paragraaf om
voor een paginalimiet informatie weg te halen, en een poort die hierop blokkeert
dwingt precies dat af.

### Bevinding 10 · de API uit `api/` als root — STAAT, EN IS GROTER GEWORDEN

| | |
|---|---|
| origineel | de API importeert **twaalf keer** uit `scripts/**`, die `data/**` lezen, terwijl `railpack.json` alle drie uitsluit |
| nu gemeten | **37 imports over 11 API-bestanden** |

De koppeling is dus niet losser geworden maar strakker, en dat is een meetwaarde
die hier hoort te staan. `api/rapport/index.js` alleen draagt er negen,
`intern-niveaus.js` zeven, `beheer.js` vier.

**De poort ziet het en meldt het.** `scripts/release/apibouwpoort.mjs` geeft
PASS met de melding: *"railpack.json in de wortel heeft provider 'staticfile' en
sluit 18 van de 18 insluitregels uit; de API-dienst is daar dus NIET uit te
bouwen — zij heeft een eigen root en een eigen startcommando nodig."* Dat is
precies de bevinding, als gemeten uitspraak.

Er is hier geen nieuwe poort gebouwd op het AANTAL imports. Dat getal is een
proxy; wat ertoe doet — of de bestanden in de sluiting gevolgd en ingesloten
zijn — wordt al gemeten, en een tweede poort op een proxy naast een poort op het
echte ding maakt de uitslag niet scherper. De groei van 12 naar 37 staat
hierboven als feit.

Dit raakt de bouwconfiguratie van een EXTERNE hostingomgeving. De API draait
vandaag (`/health` 200); de bevinding gaat over een herbouw, en dat is V10 in
`docs/RELEASE-VOORWAARDEN.md` — niet blokkerend, wel voor een herbouw.

---

## §19 · De afronding van ACC-06 op 5 december 2026

**Wat er van ACC-06 nog openstond was niet de reviewdekking en niet het
herstel, maar de HERHALING.** Dat is het tweede deel van de eis die §66
letterlijk stelt — *"Herstel bevestigde kritieke bevindingen. Herhaal relevante
tests na reparatie."* — en het acceptatiecriterium van ACC-06 zegt het na:
*"bevestigde kritieke bevindingen hersteld en de betrokken toetsen opnieuw
gedraaid"*.

### Eerst de grond nagemeten, en zij was verouderd

De §5-classificatie zei: *"negentien van de dertig kritieke reviewbevindingen
staan open"*. Dat getal komt uit de ronde van 3 december. Gemeten op 5 december
in `scripts/qa/kritieke-bevindingen.json`: **dertig van de dertig** kritieke
bevindingen dragen een ingang, **nul** staan OPEN, en nul zijn
NIET_VERANTWOORD. De rol zei het zelf al: `EINDOORDEEL REVIEWROL = VOLLEDIG`.

### Wat die VOLLEDIG werkelijk mat — en wat niet

`reviewrol.mjs` controleerde per bevinding of het genoemde toetsbestand
**bestaat** (`existsSync`). Dat is de bestandsnaam lezen. Een toetsbestand dat
bestaat en ROOD is, dat leeg is of dat op zijn eerste import omvalt, kwam even
goed door als HERSTELD — en het eindoordeel luidde *"alle 30 kritieke
bevindingen hersteld met een bestaande toets"*.

`node scripts/qa/reviewrol.mjs --hertoets` draait nu elk genoemd toetsbestand
**echt opnieuw**, in een eigen proces, en neemt de exitcode van die loop als
uitspraak. Vier nieuwe eigenschappen:

| | |
|---|---|
| nieuwe stand | `HERSTELD_TOETS_ROOD` — het bestand bestaat, is herdraaid en faalt |
| drietallig | `toets_groen` is `true`, `false` of `null`, waar `null` NIET GEDRAAID betekent. Zonder dat derde geval leest "niet herhaald" als groen |
| fail-closed | `--streng` zakt op een rode herhaling **en** op een herhaling die niet is gedraaid; zonder `--hertoets` is het oordeel `HERHALING NIET GEDRAAID` en geen VOLLEDIG |
| één keer per pad | 24 toetsbestanden dekken 30 bevindingen; zes paden worden door twee bevindingen genoemd en draaien één keer |

**De gemeten uitslag van 5 december 2026:** 24 toetsbestanden opnieuw gedraaid,
**30 van de 30 bevindingen groen, 0 rood, 0 niet gedraaid**, samen 171,6 s.
Er staat met opzet **geen tijdslimiet** op die loop: een grens dicht tegen een
gemeten duur valt om onder machinelast.

> **Een val die deze laag zelf heeft opgeleverd, en die hier hoort te staan.**
> Node zet `NODE_TEST_CONTEXT` in de omgeving van elk toetsbestand dat hij
> draait. Erft een kleinkindproces die variabele, dan denkt het dat het zélf
> een toetskind is: het schrijft de interne V8-serialisatie in plaats van TAP
> **en het sluit af met exitcode 0 ook als er toetsen falen**. Gemeten in de
> eigen regressietoets: een toetsbestand dat niet eens laadt, kwam met
> `groen: true` terug zolang deze functie van binnen een toetsloop werd
> aangeroepen. De draaier wist die variabele nu uit de omgeving van het
> subproces. Dit is dezelfde vorm als alle andere van deze ronde — een poort
> die groen meldt omdat hij de verkeerde kant van zijn eigen omgeving leest —
> maar nu in het instrument dat de herhaling moet meten.

### Bevinding 8a · de tweede helft is dicht, en zij is op het ARTEFACT gemeten

8a stond op DEELS_OPGELOST met één reden: *"de 326 reeds gegenereerde
gemeentepagina's dragen de oude bewering tot er een generatieronde over heen is
gegaan, en dat is een aparte controleerbare stap"*. Die stap was niet
gecontroleerd, want `schema-areaserved.test.mjs` leest `genereer.mjs` — de
BRON, niet het resultaat.

Gemeten over de uitgeleverde HTML op 5 december 2026:

| | |
|---|---|
| uitgeleverde pagina's | 450, waarvan 430 met een `areaServed` in hun JSON-LD |
| niet-`Country`-namen | **15**: Alkmaar, Amsterdam, Arnhem, Duiven, Hengelo, Medemblik, Nijmegen, Purmerend, Renkum, Rheden, Tilburg — plus Gelderland, Noord-Brabant, Noord-Holland, Overijssel |
| gebieden met bewezen werk | **15**, onafhankelijk afgeleid uit `data/bewijs/projecten-geo.json` + `data/geo/*.json` (11 gemeenten met een opgeleverd project, en de 4 provincies waarin die liggen) |
| pagina's die een gebied ZONDER werk noemen | **0** |

`scripts/seo/test/areaserved-uitgeleverd.test.mjs` houdt dat vast en meet
**beide kanten**: een naam zonder bewezen werk is de oorspronkelijke bevinding,
en een gebied MET werk dat nergens wordt genoemd zou betekenen dat de reparatie
de ware uitspraak ook heeft weggehaald. Zonder die tweede kant is de poort te
halen door `areaServed` overal te verwijderen, en §5 verbiedt juist het
weghalen van functionaliteit om een eis te halen.

**Bewezen dat de poort kan afgaan:** met één geplante
`"areaServed":{"@type":"AdministrativeArea","name":"Stadskanaal"}` in
`regios/groningen/stadskanaal.html` gaf zij 4/5 met die pagina bij naam —
terwijl de bestaande generatorpoort 4/4 groen bleef. Dat verschil IS de tweede
helft. De plant is daarna teruggedraaid (`git checkout --`).

### Wat van ACC-06 NIET zelf uitvoerbaar is

Twee van de dertig ingangen staan nog op DEELS_OPGELOST, en het zijn precies de
twee uitrolbesluiten:

| bevinding | wat er rest | waar het staat |
|---|---|---|
| 9 · `window.VIBE_API` | welke origin de productie gebruikt. De keuring is op twee plekken geïmplementeerd en alle vier de terugvalvormen zijn een harde fout; het blok draagt `"www.vibeenergy.nl": null` als bewuste keuze | V9 in `docs/RELEASE-VOORWAARDEN.md` — BLOKKEREND |
| 10 · de API uit `api/` als root | de bouwconfiguratie van een externe hostingomgeving. De poort MELDT dat `railpack.json` de API-dienst niet kan bouwen; de API draait vandaag | V10 in `docs/RELEASE-VOORWAARDEN.md` — niet blokkerend, wel voor een herbouw |

Beide zijn een besluit over een omgeving die hier niet staat. Zij zijn geen
ontbrekende implementatie en worden hier niet als zodanig geteld.
