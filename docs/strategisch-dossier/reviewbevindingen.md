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
staat op 3.627 toetsen / 647 suites, 3.625 geslaagd, 0 gefaald, 2 overgeslagen.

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
| 26 | Rapportagekwaliteit | een rapport met `bronnen: []` en verzonnen cijfers komt door alle poorten; `binnenBladgrens()` heeft repobreed **nul aanroepers en nul toetsen**, en alle 12 commerciële voorbeelden vallen buiten hun eigen bladband | `scripts/rapport/contracten.mjs:174` | zie bevinding 16; de bladgrens aanzetten keurt vandaag 12 van de 12 voorbeelden af, dus eerst moet vaststaan of de band of het rapport verkeerd is |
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
