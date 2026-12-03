# Review 17 — AUTOMATISERING (scheduler, verversing, afhankelijkheidsgraaf)

Gebied: `scripts/sync/`, `scripts/sync/scheduler/`, `api/rapport/wachtrij.js`.
Eisen: §34 (dertien acceptatiepunten), §35 (automatische actualisatie), §36
(dependency graph), §37 (operationele betrouwbaarheid), §38 (kostenmodel).
Opdracht uit §66: actief proberen de implementatie te laten falen.

Alles hieronder is in déze sessie gemeten. **Nul verzoeken naar buiten**; elke
proef gebruikt een testadapter of een synthetische bronversie. Alle schedulerruns
staan in een eigen tijdelijke werkmap (`/tmp/rev17-KuZGDW/*`); `.sync/` is niet
aangeraakt, de repository is niet gewijzigd en er is geen proces op patroon
gedood. De probescripts staan buiten de repository.

---

## Wat ik heb gemeten

### 0 · Omgeving

```
$ git log -3 --oneline
4f36797 Twaalf onafhankelijke reviews (§66) en de eerste zes kritieke reparaties
c513122 V8 weerlegd: de apex weigert geen echte browsers — de meting was stuk
c32e50b Mutatieacceptatie 43/43 — kritiek 100 %, en het eindrapport draagt de uitslag
$ git branch --show-current
impl/fase1-rapportengine-20261129
$ git status --porcelain | head -30
(leeg)
$ node -v
v24.14.1
```

### 1 · De toetsen van dit gebied

```
$ node --test "scripts/sync/scheduler/test/*.test.mjs"
ℹ tests 125
ℹ suites 39
ℹ pass 125
ℹ fail 0
ℹ duration_ms 46010.4865

$ node --test "scripts/sync/test/*.test.mjs"
ℹ tests 153
ℹ suites 30
ℹ pass 153
ℹ fail 0
ℹ duration_ms 7834.729041
```

De mutatieproef en de volledige suite zijn **NIET GEDRAAID** — buiten opdracht.

### 2 · Een slot bestaat niet

```
$ grep -rn "slot\|lockfile\|\.lock\|grendel\|exclusief\|flock\|wx'" scripts/sync/ api/rapport/wachtrij.js
scripts/sync/scheduler/opslag.mjs:96:     tegengehouden, en dat is het bewijs van de grendel uit §37. */
scripts/sync/scheduler/scheduler.mjs:254:     dat heeft besloten. Bij de bestaande bronnen — waar sleutel en bron gelijk
scripts/sync/scheduler/test/storingen.test.mjs:27:   hash van de laag erin. Dat is precies wat een grendeltoets moet doen:
scripts/sync/scheduler/test/storingen.test.mjs:76:/* Een geslaagde geografische momentopname, als vertrekpunt voor de grendel. */
scripts/sync/scheduler/test/hergebruik.test.mjs:190:  test('de echte ophaler is alleen met --echt aangesloten', () => {

$ grep -n "tegelijk\|gelijktijd\|Promise.all\|parallel" scripts/sync/scheduler/test/*.mjs scripts/sync/test/*.mjs
scripts/sync/scheduler/test/cyclus.test.mjs:334:  test('de gelijktijdigheidsgrens van de bestaande wachtrij wordt gerespecteerd', ...)
... (alleen de gelijktijdigheid BINNEN één cyclus; geen toets op twee cycli tegelijk)
```

### 3 · Twee cycli tegelijk in dezelfde werkmap (overlappend)

`p-gelijktijdig.mjs` — twee `draaiCyclus()` in één `Promise.all`, elk met een
eigen synthetische mutatie op `bestuurlijke_gebieden` (1200 ms resp. 200 ms
ophaalduur):

```
{
 "voor": "ih1-b0dd3d39248c4b7f",
 "A": { "oordeel": "PASS", "mislukt": [], "hash": "ih1-7d260bddaa7f733a",
        "herstel": { "weesstages": [], "teruggevallen": [], "taken": [] } },
 "B": { "oordeel": "PASS", "mislukt": [], "hash": "ih1-ec30022ce7b199a1",
        "herstel": { "weesstages": [], "teruggevallen": [],
                     "taken": [ { "taak_id": "gelijkA-bestuurlijke_gebieden",
                                  "was": "AANGEBODEN", "bron": "bestuurlijke_gebieden" } ] } },
 "na": "ih1-7d260bddaa7f733a",
 "na_taak": "gelijkA-bestuurlijke_gebieden",
 "taakstaat": { "gelijkA-bestuurlijke_gebieden": "GEREED",
                "gelijkB-bestuurlijke_gebieden": "GEREED" },
 "verworpen": [], "weesstage": []
}
```

### 4 · Twee cycli tegelijk — B's `herstel()` eet A's levende stage

`p-steel.mjs` — A houdt stil in de haak `naStageren`; B start daarna:

```
 "A": { "oordeel": "FAIL", "uitkomsten": 0 },
 "B": { "oordeel": "PASS", "hash": "ih1-ec30022ce7b199a1",
   "herstel": { "weesstages": [ { "bron": "bestuurlijke_gebieden",
       "taak_id": "steelA-bestuurlijke_gebieden",
       "bewaard_als": ".../onderbroken/steelA-bestuurlijke_gebieden-1796313092605.json" } ],
     "taken": [ { "taak_id": "steelA-bestuurlijke_gebieden", "was": "UITVOEREND" } ] } },
 "verworpen": [ "steelA-bestuurlijke_gebieden: weesbestand gevonden bij het opstarten:
    de cyclus die deze versie stageerde, is afgebroken vóór de bevestiging." ],
 "dode_letters": [ "bestuurlijke_gebieden: bevestiging geweigerd: er staat geen
    gestageerde versie op .../stage/steelA-bestuurlijke_gebieden.json" ]
```

### 5 · Bronuitval in vijf vormen (testadapter, verse werkmap per geval)

`p-half.mjs`, `grenzen: { pogingen: 1, tijdslimietMs: 500 }`:

```
{"geval":"http500","oordeel":"FAIL","mislukt":["TIJDELIJK: https://api.pdok.nl/... gaf HTTP 500"],"versie_geactiveerd":false,"geo_dekkingsgraad":1,"geo_register":342,"geo_weesprofielen":0}
{"geval":"timeout","oordeel":"FAIL","mislukt":["TIJDELIJK: tijdslimiet van 500 ms overschreden"],"versie_geactiveerd":false,"geo_dekkingsgraad":1,"geo_register":342,"geo_weesprofielen":0}
{"geval":"half_consistent","oordeel":"PASS","mislukt":[],"gemeten":{"gemeenten":300,"provincies":12,"licentie":"https://creativecommons.org/licenses/by/4.0/deed.nl"},"verdwenen":42,"hash_voor":"ih1-b0dd3d39248c4b7f","hash_na":"ih1-2f74ec84e1c360b5","versie_geactiveerd":true,"geo_dekkingsgraad":1,"geo_register":300,"geo_weesprofielen":42}
{"geval":"kolomformaat","oordeel":"FAIL","mislukt":["TIJDELIJK: validatie afgekeurd: 342 gemeente(n) zonder naam of provincie (1507, 1509, 1525, 1581, 1586)"],"versie_geactiveerd":false}
{"geval":"leeg","oordeel":"FAIL","mislukt":["TIJDELIJK: validatie afgekeurd: slechts 0 gemeenten; onder 300 is dit geen volledig register"],"versie_geactiveerd":false}
```

Eerdere run van dezelfde proef op ÉÉN werkmap (zonder verse map per geval) —
na de HTTP 500 raakte de bron in de backoffladder en daarna:

```
{"geval":"timeout","oordeel":"PASS","mislukt":[],"gemeten":null,...,"versie_geactiveerd":false}
{"geval":"half_consistent","oordeel":"PASS","mislukt":[],"gemeten":null,...}
{"geval":"kolomformaat","oordeel":"PASS","mislukt":[],"gemeten":null,...}
{"geval":"leeg","oordeel":"PASS","mislukt":[],"gemeten":null,...}
```

Geen enkele drempel op massale verdwijning:

```
$ grep -n "verdwenen" scripts/sync/scheduler/*.mjs | grep -v detectie.mjs
scripts/sync/scheduler/cli.mjs:321/322:    (alleen afdrukken)
scripts/sync/scheduler/acceptatie.mjs:133/139:  (alleen de proefmutatie met 1 verdwenen)
scripts/sync/scheduler/scheduler.mjs:675:      verdwenen: v.verdwenen?.length ?? null,   (alleen journaliseren)
```

### 6 · Een cyclus waarin NIETS is gesynchroniseerd heet PASS

`retrystaat.json` in een eigen werkmap voorzien van een opgegeven-lijst met alle
vijf de bronsleutels, daarna een echte cyclus:

```
$ node scripts/sync/scheduler/cli.mjs cyclus --werkmap /tmp/rev17-KuZGDW/w-opg
  · geografie: 342/342 gemeenten met profiel
  · seo-kandidaten: 78 kandidaten
  · authority-producten: 4 producten, poort GROEN
  · dashboardstatussen: 22 bron(nen) vragen aandacht
CYCLUS c1796313363942 — PASS
  verzoeken naar buiten: 0
OVERGESLAGEN bestuurlijke_gebieden: staat in de opgegeven-lijst: 5 pogingen mislukt (HTTP 503)
OVERGESLAGEN netbeheerder_register: staat in de opgegeven-lijst: PERMANENT: licentie vervallen
...
oordeel: PASS | aangeboden: 0 | overgeslagen: 6 | mislukt: 0
lagen: geografie=OK seo=OK authority=OK dashboard=OK
```

En wat het dashboard daarvan maakt:

```
laatste_cyclus: {"cyclus":"c1796313364589","oordeel":"PASS","duur_ms":283,
                 "aangeboden":0,"mislukt":0,"verzoeken_naar_buiten":0,"profielen_herberekend":0}
dode_letters: 0
taken_per_status: {}
velden van synchronisatie: laatste_cyclus,taken_per_status,onderbroken,dode_letters
aandacht (eerste 3): [{"status":"VEROUDERD","gevolg":"RAPPORT_VALT_OM","waarom":null},
                      {"status":"GECONFIGUREERD","gevolg":"MODULE_LEEG","waarom":null},
                      {"status":"GECONFIGUREERD","gevolg":"MODULE_LEEG","waarom":null}]
```

### 7 · De vier afgeleide lagen zijn met één vlag af te schakelen zonder spoor

`p-lagen.mjs`:

```
{"vlag":"leeg object {}","oordeel":"PASS","lagen_gedraaid":[],"lagen_niet_gedraaid":null,"laagfouten":[]}
{"vlag":"alleen {authority:false}","oordeel":"PASS","lagen_gedraaid":[],"lagen_niet_gedraaid":null,"laagfouten":[]}
{"vlag":"false","oordeel":"PASS","lagen_gedraaid":null,"lagen_niet_gedraaid":"afgeleideLagen stond uit; de geografische herberekening, de SEO-kandidaten, de Authority-producten en de dashboardstatussen zijn NIET GEDRAAID","laagfouten":[]}
```

### 8 · Proces valt weg midden in een cyclus (kindproces, `process.exit(7)`)

`p-onderbreking.mjs` — taak 1 mislukt (HTTP 503), taak 2 stageert en het proces
beëindigt zichzelf in de haak `naStageren`:

```
kind exit=7
--- bestanden in de werkmap ---
bronnen  dode-letters.json  integratiestaat.json  journaal.ndjson  profielen  taakstaat.json
--- retrystaat ---
cat: /tmp/rev17-KuZGDW/w-kap/retrystaat.json: No such file or directory
--- integratiestaat (bestuurlijke_gebieden) ---
{ "laatste_ok": 1795910400000, "dataversie": "ih1-b0dd3d39248c4b7f",
  "laatste_fout": null, "uit": false }
--- dode letters ---
[ { "bron": "bestuurlijke_gebieden", "taak_id": "kap-bestuurlijke_gebieden",
    "waarom": "de bron gaf HTTP 503", "pogingen": 1, "soort": "TIJDELIJK" } ]
--- taakstaat ---
{"kap-bestuurlijke_gebieden":"MISLUKT","kap-projecten_eigen":"UITVOEREND"}
```

### 9 · Proces valt weg in een afgeleide laag — `herstel()` meldt niets

```
kind exit=9
--- weesstage onder afgeleiden ---
afg1-geografie.json
--- herstel() ---
{ "weesstages": [], "teruggevallen": [], "taken": [] }
--- staat na herstel: stage nog aanwezig? ---
afg1-geografie.json
```

### 10 · De dode letter van een mislukte taak wordt gewist door een zustertaak

`p-dodeletter.mjs` — `cbs_bedrijfstakken` faalt, `cbs_vestigingen` slaagt, beide
op bron `cbs`, `gelijktijdig: 1`:

```
{
 "oordeel": "FAIL",
 "mislukkingen": [ "cbs_bedrijfstakken (cbs): de bron gaf HTTP 503" ],
 "dode_letters_in_het_verslag": 0,
 "dode_letters_op_schijf": [],
 "journaal_DODE_LETTER": [ "cbs: de bron gaf HTTP 503" ],
 "ladder_wachtend": [ "cbs poging 1" ]
}
```

### 11 · Het dashboard mist de helft van de bronversies

Na `grondleg` + één volle cyclus in `/tmp/rev17-KuZGDW/w1`:

```
bronversies keys: ["bestuurlijke_gebieden","netbeheerder_register","projecten_eigen"]
bronnen.totaal: 25 aandacht: 20
geografie: {"gemeenten_in_register":342,"profielen":342,"dekkingsgraad":1,
            "zonder_profiel":0,"weesprofielen":0,"naamafwijkingen":8}
taken_per_status: {"GEREED":6}
```

Zes taken gesynchroniseerd, drie sleutels in het dashboard.

### 12 · §34-acceptatie — één keer vers, één keer op dezelfde werkmap

```
$ node scripts/sync/scheduler/cli.mjs acceptatie --werkmap /tmp/rev17-KuZGDW/acc --json   (1e keer)
exit=0
oordeel: PASS per_uitkomst: {"DRAAIT":13}
cycli: [{"cyclus":"acc-1","oordeel":"PASS","aangeboden":6,"mislukt":0},
        {"cyclus":"acc-2","oordeel":"PASS","aangeboden":6,"mislukt":0},
        {"cyclus":"acc-3","oordeel":"FAIL","aangeboden":1,"mislukt":1}]
punt13: { "uitkomst": "DRAAIT",
  "bewijs": { "herstelstap_gedraaid": true, "weesstages_in_deze_run": 0,
              "taken_hersteld_in_deze_run": 0, "terugvallen_in_deze_run": 0,
              "onderbroken_taken_in_de_staat": 0, "journaalregels_over_herstel": 0 } }

$ (zelfde commando, zelfde werkmap)                                                        (2e keer)
exit=0
oordeel: FAIL per_uitkomst: {"DRAAIT":10,"DRAAIT_NIET":3}
cycli: [{"cyclus":"acc-1","oordeel":"PASS","aangeboden":0,"mislukt":0},
        {"cyclus":"acc-2","oordeel":"PASS","aangeboden":0,"mislukt":0},
        {"cyclus":"acc-3","oordeel":"PASS","aangeboden":0,"mislukt":0}]
punt1 bewijs: {"aangeboden_in_cyclus_1":0,"journaal_TAAK_AANGEBODEN":13,"journaal_TAAK_GESTART":14,...}
punt2 bewijs.ophaalrondes: 12   verzoeken: 0
punt4: DRAAIT 12
```

Journaalsoorten: 18 gezien van 30 gedefinieerd.

```
journaalsoorten in mijn run: 18 = AFGELEIDE_BIJGEWERKT, AFHANKELIJKEN, CYCLUS_EINDE,
CYCLUS_START, DODE_LETTER, ONGEWIJZIGD, OPHAAL_GEDAAN, PROFIEL_HERBEREKEND,
PROFIEL_OVERGESLAGEN, TAAK_AANGEBODEN, TAAK_GEREED, TAAK_GESTART, TAAK_HERKANSING,
TAAK_MISLUKT, VALIDATIE_GOED, VERSIE_BEVESTIGD, VERSIE_GESTAGEERD, WIJZIGING
REGEL-soorten totaal: 30 soorten
```

Niet geproduceerd door de acceptatie: `TAAK_DUBBEL`, `TAAK_AFGEWEZEN`,
`TAAK_ONDERBROKEN`, `TEMPO_GEWACHT`, `VALIDATIE_FOUT`, `VERSIE_VERWORPEN`,
`UITGIFTE_BESCHERMD`, `AFGELEIDE_MISLUKT`, `AFGELEIDE_VERWORPEN`,
`HERSTEL_WEESSTAGE`, `HERSTEL_TAAK`, `HERSTEL_TERUGVAL`.

### 13 · §36-ketenproef — gereproduceerd

```
$ node scripts/sync/scheduler/cli.mjs ketenproef --werkmap /tmp/rev17-KuZGDW/w-keten --json
exit=0
oordeel: PASS {"PASS":9,"NAAD":1} verzoeken: 0
  PASS  bronwijziging
  PASS  validatie
  PASS  nieuwe dataversie
  PASS  geografische herberekening
  PASS  Area / Property Intelligence
  PASS  Opportunity Intelligence
  PASS  Report Engine
  NAAD  SEO-kandidaten
  PASS  Authority Engine
  PASS  Dashboard
```

### 14 · De afhankelijkheidsgraaf kent de scheduler niet

```
$ grep -n "CODEMAPPEN" scripts/sync/graaf.mjs
63:const CODEMAPPEN = ['scripts/rapport', 'scripts/seo', 'scripts/authority', 'api'];
298:  for (const map of CODEMAPPEN) {
363:  for (const map of CODEMAPPEN) {
540:  const gelezen = CODEMAPPEN.flatMap((m) => bestandenOnder(m));
```

```
$ node -e '... bouwGraaf() ...'
is Map? true size 423
netbeheerders velden: dataset,gelezen_door,geschreven_door,bestaat,via_map
{ "gelezen": [ "scripts/rapport/engine.mjs", "scripts/rapport/gebiedsprofielen/meet.mjs",
  "scripts/rapport/netbeheerder-intelligence.mjs", "scripts/seo/bouw-routes.mjs",
  "scripts/seo/genereer.mjs", "scripts/seo/haal-bedrijfstakken.mjs",
  "scripts/seo/haal-bewijs.mjs", "scripts/seo/haal-netbeheerder.mjs",
  "scripts/seo/pseo/entiteiten.mjs" ],
  "geschreven": [ "scripts/seo/haal-netbeheerder.mjs" ] }

bestuurlijke-gebieden: {"gelezen":["scripts/rapport/engine.mjs","scripts/seo/haal-geo.mjs"],
                        "geschreven":["scripts/rapport/haal-bestuurlijke-gebieden.mjs"]}
gebiedsprofielen/index.json: {"gelezen":["scripts/rapport/gebiedsprofielen/opslag.mjs",
                                         "scripts/authority/producten/gemeenteprofielen.mjs"]}

verwijzingen naar scripts/sync in de hele graaf: GEEN
```

### 15 · De tweede ingang voor de operator

```
$ node scripts/sync/cli.mjs scheduler --werkmap /tmp/rev17-KuZGDW/w-sync2
SCHEDULER — cyclus c1796313308102
  werkmap      /tmp/rev17-KuZGDW/w-sync2
  modus        LOKAAL — geen netwerk
  duur         912 ms
  aangeboden   6  overgeslagen 0  afgewezen 0

  · bestuurlijke_gebieden    NIEUW — NIEUW: 342 nieuw van 342 entiteiten; 0 van 0 profielen herberekend
      0 extern verzoek(en) · hash ih1-b0dd3d39248c4b7f
  · netbeheerder_register    NIEUW — ...
  · pdok_locatieserver       NIEUW — ...
  · cbs                      NIEUW — ...
  · cbs                      NIEUW — ...
  · projecten_eigen          NIEUW — ...
exit=0

$ grep -n "oordeel" scripts/sync/cli.mjs
209:    const rijen = actualiteitPerBron().rijen.filter((r) => r.oordeel !== ACTUALITEIT.GEEN_HERKOMST);
212:      { kop: 'OORDEEL', van: (r) => r.oordeel },
225:    for (const r of rijen.filter((x) => x.oordeel === ACTUALITEIT.VEROUDERD || ...
276:      uit(`  ${r.bron} — ${r.oordeel}, laatst gemeten ...
287:      { kop: 'OORDEEL', van: (r) => r.oordeel || '-' },
```

Geen van die vijf regels staat in `case 'scheduler'` (r311-340).

### 16 · Beweerde getallen tegen de meting

```
$ node scripts/sync/cli.mjs graaf | grep -E "^bronnen|^ONGEBRUIKT"
bronnen            25 (met adapter: 7, met module: 11, ongebruikt: 13)
ONGEBRUIKT (13): ep_online, ahn, koop_sru, enexis_opendata, tenderned, gsc,
  verrijkte_bag_utiliteit, kvk, dso_ozon, ndw, esri_featureservers, tennet, wetten_overheid

$ sed -n '345p' docs/strategisch-dossier/eindrapport.md
**14 van de 25 bronnen hebben geen afnemer** en zijn met die reden niet op de scheduler aangesloten.

$ sed -n '17p' scripts/sync/scheduler/taken.mjs
   adapter, module of dataset gelezen (gemeten met `scripts/sync/cli.mjs graaf`:  "ONGEBRUIKT (14)")
```

### 17 · `herstelOnderbroken()` en IN_BEHANDELING

```
$ grep -rn "herstelOnderbroken" api/ scripts/
api/rapport/wachtrij.js:28:      deze fase; `herstelOnderbroken()` zet ze bij het opstarten op MISLUKT,
scripts/sync/scheduler/opslag.mjs:458: *      `wachtrij.js::herstelOnderbroken()` voor rapportages.

$ grep -rn "IN_BEHANDELING" api/ scripts/
api/rapport/intern-niveaus.js:100 · api/rapport/wachtrij.js:27 · api/rapport/index.js:211,242,331
api/rapport/opslag.js:71,93,99 · scripts/belastingproef.mjs:105 · scripts/qa/privacy/doorzet.mjs:392
scripts/sync/scheduler/opslag.mjs:8
```

Geen implementatie en geen enkele opruimweg.

### 18 · §38 kostenmodel

```
$ grep -rn "kostenmodel" scripts api docs uitvoer | grep -v "^scripts/sync/kostenmodel.mjs"
scripts/eindoplevering.mjs:480:onderdeel(23, 'kostenmodel', (doel) => kopieer(doel, ['docs/strategisch-dossier/kostenmodel.md'], { plat: true }));
scripts/test/eindoplevering.test.mjs:59:    [23, 'kostenmodel'],
scripts/sync/test/kostenmodel.test.mjs:…  (de enige afnemer van de module)
docs/RELEASE-VOORWAARDEN.md:295-296 · docs/strategisch-dossier/kostenmodel.md:1

$ grep -rn "kostenmodel.md" scripts
scripts/eindoplevering.mjs:480   (alleen kopiëren)

$ grep -n "kostenmodel.md\|readFileSync" scripts/sync/test/kostenmodel.test.mjs
(geen treffer)
```

---

## Bevindingen

### B1 · KRITIEK · scripts/sync/scheduler/scheduler.mjs:249-266 + opslag.mjs:464-498 — er is geen enkel slot op de werkmap, en de herstelstap van een tweede cyclus verwoest het werk van de eerste · GECONFIRMEERD

`grep` over `scripts/sync/` en `api/rapport/wachtrij.js` vindt geen slot, geen
lockbestand en geen `openSync(..., 'wx')` (meting 2). `draaiCyclus()` begint
onvoorwaardelijk met `herstel(o)` (r266), en `herstel()` verklaart ELK bestand
onder `bronnen/<bron>/stage/` een weesbestand (opslag.mjs:472-479) en ELKE taak
op AANGEBODEN of UITVOEREND onderbroken (opslag.mjs:500-508) — zonder te kijken
of er een levend proces bij hoort.

**Faalscenario, gemeten (meting 4).** Cyclus A stageert een nieuwe bronversie.
Cyclus B start (een tweede sessie, een handmatige run naast de planner, twee
planneringangen — `scripts/sync/cli.mjs scheduler` én
`scripts/sync/scheduler/cli.mjs cyclus` schrijven beide standaard naar `.sync/`).
B's `herstel()` schuift A's **levende** stage naar `onderbroken/`, zet A's
lopende taak op ONDERBROKEN, en A faalt daarna met `bevestiging geweigerd: er
staat geen gestageerde versie op …`. Gevolg: een **verzonnen storing** — dode
letter, backoffladder op poging 2 en `laatste_fout` in de integratiestaat voor
een bron die nooit weg was, en A's verse versie wordt weggegooid. B meldt PASS.

**Tweede faalscenario, gemeten (meting 3).** Overlappen de cycli volledig, dan
melden **beide PASS zonder enige mislukking** terwijl `actueel.json` op A's hash
staat en B's verslag B's hash als uitkomst draagt — B rapporteert een bevestigde
versie die niet de actuele is. Welke van de twee wint, hangt af van de
ophaalduur. `zetTaak()` (opslag.mjs:251-257) en `bewaarStaat()`/`bewaarLadder()`
(scheduler.mjs:479-480) herschrijven elk het hele bestand na een losse lees, dus
`taakstaat.json`, `integratiestaat.json` en `retrystaat.json` verliezen bij
overlap stil elkaars schrijfacties.

Geen toets dekt dit: er is geen enkele toets met twee cycli tegelijk (meting 2).

### B2 · KRITIEK · scripts/sync/scheduler/scheduler.mjs:530-531 — een cyclus waarin geen enkele bron is aangeraakt rapporteert PASS, en dat PASS is wat het dashboard draagt · GECONFIRMEERD

`verslag.oordeel` is PASS zodra er geen mislukking, geen profielfout en geen
laagfout is. Een taak die wordt OVERGESLAGEN (opgegeven-lijst r361-368,
backoffladder r369-377, idempotency r356-360) of AFGEWEZEN (r381-388) is geen
van die drie. Er is geen enkele regel die eist dat er iets is gesynchroniseerd.

**Faalscenario, gemeten (meting 6).** Alle vijf de bronnen in de opgegeven-lijst
— de normale eindstand van `LADDER.max_pogingen: 5` — levert:
`CYCLUS … — PASS`, `aangeboden: 0`, `mislukt: 0`, alle vier de afgeleide lagen
`OK`, exit 0. Het dashboard schrijft daarop
`laatste_cyclus: {oordeel: "PASS", aangeboden: 0, mislukt: 0}`,
`dode_letters: 0` en `taken_per_status: {}`. Er is **geen enkel veld in
`dashboardstaat.json` dat de backoffladder of de opgegeven-lijst draagt**
(`velden van synchronisatie: laatste_cyclus,taken_per_status,onderbroken,dode_letters`);
`werkDashboardstatussenBij()` leest `o.retrypad` niet. Een beheerder ziet dus een
groene laatste cyclus, nul dode letters en nul mislukkingen terwijl geen enkele
bron nog wordt ververst. Dat is de duurste vorm uit de opdracht: succes dat er
niet is.

**Tweede meting (5, eerste run).** Eén HTTP 500 zet de bron 5 minuten in de
ladder; de drie daarop volgende cycli melden **PASS** met `aangeboden: 0`.
**Derde meting (12).** Op een hergebruikte werkmap meldt `acc-3` — de cyclus die
*moet* falen — `oordeel: PASS` met `aangeboden: 0`, omdat `isAlGedaan()` de
kapotte taak overslaat.

De bestaande toets `een rijlengte van nul wijst elke taak af en de lagen draaien
nog wel` (storingen.test.mjs:487-502) pint dit gedrag vast met de reden "een
afgewezen taak is geen mislukking". Dat is verdedigbaar voor de rijlengte en het
is niet verdedigbaar als eindoordeel: PASS betekent nu "er is niets stuk
gegaan", niet "het werk is gedaan", en niets in het verslag of het dashboard
maakt dat verschil.

### B3 · KRITIEK · scripts/sync/scheduler/scheduler.mjs:447-463 + 520-521 — een gedeeltelijke `afgeleideLagen`-vlag schakelt alle vier de lagen uit en het verslag zwijgt erover · GECONFIRMEERD

r463 geeft het object ongewijzigd door aan `draaiLagen({ lagen })`, en
`draaiLagen` (lagen.mjs:533) gebruikt zijn standaardwaarde alléén wanneer
`lagen` `undefined` is. Een object waarin één laag staat, laat de drie andere
sleutels `undefined` en dus vals. `lagen_niet_gedraaid` (r520) wordt alleen
gevuld wanneer `lagen === null`.

**Faalscenario, gemeten (meting 7).** `afgeleideLagen: { authority: false }` —
de voor de hand liggende manier om één laag over te slaan — draait **nul** van
de vier lagen, levert `lagen_gedraaid: []`, `lagen_niet_gedraaid: null`,
`laagfouten: []` en `oordeel: PASS`. `cli.mjs::drukVerslag()` (r372-379) drukt
dan de kop `AFGELEIDE LAGEN` met geen enkele regel eronder. Geen geografische
verzoening, geen kandidatenlijst, geen Authority-poort, geen dashboardstatus —
en een groene cyclus. `afgeleideLagen: {}` doet hetzelfde.

### B4 · HOOG · scripts/sync/scheduler/scheduler.mjs:479-480 — de backoffladder en de integratiestaat worden pas aan het EINDE van de cyclus bewaard; een onderbreking wist de herkansing en meldt de mislukte bron als gezond · GECONFIRMEERD

`zetDodeLetter()` schrijft meteen (opslag.mjs:301), maar `meldFout()` (r343) en
`zetInWachtrij()` (r345) muteren alleen het geheugen; `bewaarStaat()` en
`bewaarLadder()` staan op r479-480, na alle taken en na alle afgeleide lagen.

**Faalscenario, gemeten (meting 8).** Een bron geeft HTTP 503, daarna valt het
proces weg (SIGTERM, herdeploy, OOM — hier een kindproces met `process.exit(7)`
in de haak `naStageren` van de volgende taak). Uitkomst:
`retrystaat.json` **bestaat niet** — de wachtstand, het pogingnummer en de
opgegeven-lijst zijn spoorloos, dus de volgende cyclus biedt de kapotte bron
**onmiddellijk opnieuw aan zonder wachttijd** en begint weer op poging 1; de
exponentiële backoff van §37 kan een bron die eruit ligt nooit bereiken wanneer
cycli worden afgebroken. En `integratiestaat.json` draagt nog
`laatste_fout: null` met een geldige `laatste_ok`, dus `overzicht()` — dezelfde
functie als `/overzicht` — meldt de bron die net 503 gaf als in orde.

### B5 · HOOG · scripts/sync/scheduler/scheduler.mjs:316 — `wisDodeLetter(o, taak.bron)` wist de dode letter van een mislukte zustertaak op dezelfde bron · GECONFIRMEERD

De auteur heeft precies dit gevaar voor de ladder onderkend en opgelost: het
slagen wordt geboekt en `meldPogingGelukt()` pas na alle taken gewist, en alleen
voor bronnen zonder mislukking (r290-301, 437-440). Voor de dead-letter-wachtrij
is diezelfde bescherming er niet: `wisDodeLetter` staat in de `klaar`-haak en
wist op BRON.

**Faalscenario, gemeten (meting 10).** `cbs_bedrijfstakken` faalt (HTTP 503) en
`cbs_vestigingen` slaagt — beide dragen bron `cbs`. Uitkomst:
`dode_letters_op_schijf: []`, `dode_letters_in_het_verslag: 0`. De
dead-letter-wachtrij van §37 is leeg terwijl er een taak is mislukt, en het
dashboard (`synchronisatie.dode_letters`) toont niets. Alleen het journaal houdt
het spoor. Hetzelfde geldt voor `projecten_eigen`, dat volgens taken.mjs r36-38
twee registers draagt.

### B6 · HOOG · scripts/sync/scheduler/taken.mjs:203 (idem 233, 266, 307, 354) — de enige volumedrempel is een absolute vloer van 300; een register dat 12 % van zijn entiteiten verliest wordt de actuele versie en leest als 100 % dekking · GECONFIRMEERD

De validaties toetsen `codes.length < 300` en het kopveld tegen de lijst. De
vorige telling is bekend (`detectie.entiteitsdetectie.totaal_voor`) en wordt
nergens als drempel gebruikt; `v.verdwenen` wordt alleen gejournaliseerd
(scheduler.mjs:675) en is nergens een poort (meting 5, `grep`).

**Faalscenario, gemeten (meting 5).** Een halve ophaalronde: 300 van de 342
gemeenten, met `aantal_gemeenten` en `aantal_provincies` consistent meegeschreven
— precies wat een afgebroken pagineringslus of een gefilterde WFS-respons
oplevert. Uitkomst: validatie GOED (`gemeten: {gemeenten: 300}`), 42 gemeenten
als VERDWENEN gedetecteerd, `versie_geactiveerd: true`, cyclus **PASS** — en
`verzoenGeografie()` meldt `dekkingsgraad: 1`, `gemeenten_zonder_profiel: 0`
over 300 gemeenten. Het dashboard krijgt dus "100 % dekking" terwijl 42
gemeenten uit het register zijn verdwenen; alleen `weesprofielen: 42` verraadt
het, en dat getal staat naast een dekkingsgraad van 1. Dit is de centrale regel
van het project omgedraaid: een halve voorraad leest als compleet.

Ter ere van de laag: HTTP 500, een tijdslimiet, een gewijzigd kolomformaat
(`naam` → `gemeentenaam`) en een volledig leeg `per_gemeente` met kloppend
kopveld werden alle vier correct geweigerd en lieten de vorige versie staan.

### B7 · HOOG · scripts/sync/graaf.mjs:63 — `CODEMAPPEN` sluit `scripts/sync` uit, dus de hele automatiseringslaag ontbreekt als rand in de afhankelijkheidsgraaf · GECONFIRMEERD

`CODEMAPPEN = ['scripts/rapport', 'scripts/seo', 'scripts/authority', 'api']`.
De scheduler leest zes gecommitte registers rechtstreeks
(`taken.mjs::uitBestand()` op `data/geo/bestuurlijke-gebieden.json`,
`data/bewijs/netbeheerders.json`, `data/geo/gemeenten.json`,
`data/bewijs/vestigingen.json`, `data/bewijs/bedrijfstakken.json`,
`scripts/projecten.json`) en `lagen.mjs::profielvoorraad()` leest
`data/gebiedsprofielen/index.json`.

**Faalscenario, gemeten (meting 14).** In `bouwGraaf()` komt de tekst
`scripts/sync` **nergens** voor. `data/geo/bestuurlijke-gebieden.json` noemt 2
lezers, `data/bewijs/netbeheerders.json` 9 en
`data/gebiedsprofielen/index.json` 2 — de scheduler in geen van de drie. Dit is
exact de fout die de opdracht noemt: een laag die rechtstreeks importeert in
plaats van via een bekende rand, verdwijnt stil uit de graaf. Gevolg: wie
`data/geo/gemeenten.json` hernoemt of van vorm verandert, krijgt uit
`invalidatieplan()`/`herbouwketen()` geen enkele aanwijzing dat de scheduler
omvalt, en het verdict "ongebruikt" per bron is berekend over een scan die de
enige automatische afnemer niet kent. §36 eist de VOLLEDIGE keten; de eerste
schakel — wie de bron ophaalt — zit er niet in.

### B8 · HOOG · scripts/sync/scheduler/lagen.mjs:461 — de aandachtslijst van het dashboard noemt geen enkele bron bij naam · GECONFIRMEERD

`vraagtAandacht.map((r) => ({ bron: r.bron, status: r.status, gevolg: r.gevolg,
waarom: r.waarom || null }))`. `integratiebeheer.mjs::overzicht()` (r975-993)
levert `sleutel`, niet `bron`, en heeft geen veld `waarom`. Beide zijn dus altijd
`undefined`/`null`, en `JSON.stringify` laat `bron` weg.

**Faalscenario, gemeten (metingen 6 en 11).** `dashboardstaat.json` draagt 20
respectievelijk 22 anonieme rijen `{"status":"VEROUDERD","gevolg":"RAPPORT_VALT_OM","waarom":null}`.
Een bron met gevolg `RAPPORT_VALT_OM` vraagt aandacht en het dashboard kan niet
zeggen welke. Precies wat de eigen kop van die laag belooft te voorkomen ("Dat
moet een beheerder zien zonder de taakstaat te openen"). §34-punt 10 en
ketenproefschakel 10 toetsen alleen het AANTAL en missen het daarom.

### B9 · HOOG · api/rapport/wachtrij.js:28 + scripts/sync/scheduler/opslag.mjs:458 — `herstelOnderbroken()` bestaat niet; een rapportage blijft na een herstart eeuwig op IN_BEHANDELING · GECONFIRMEERD

Twee kopteksten beweren de functie: wachtrij.js:28 ("`herstelOnderbroken()` zet
ze bij het opstarten op MISLUKT, zodat niemand eeuwig op een rapportage wacht
die nooit komt") en opslag.mjs:458 ("Dezelfde keuze maakt
`wachtrij.js::herstelOnderbroken()` voor rapportages"). `grep -rn
herstelOnderbroken api/ scripts/` vindt uitsluitend die twee kopteksten en geen
implementatie; `grep -rn IN_BEHANDELING` vindt geen enkele opruimweg (meting 17).

**Faalscenario.** Een herdeploy of SIGTERM tijdens het maken van een rapportage
laat `status: IN_BEHANDELING` in `opslag.js` staan. De rij is leeg, niemand pakt
hem op, en de statusroute blijft IN_BEHANDELING teruggeven — `belastingproef.mjs:105`
en `qa/privacy/doorzet.mjs:392` wachten op precies die status en zouden oneindig
pollen. §37 "Herstel na onderbreking" is voor de bronsynchronisatie wél en voor
de rapportagewachtrij niet ingelost, en de koptekst beweert het omgekeerde.

### B10 · HOOG · scripts/sync/cli.mjs:311-340 — de tweede operatoringang drukt het oordeel, de mislukkingen en de vier afgeleide lagen niet af en zet geen exitcode · GECONFIRMEERD (uitvoer) / VERMOEDEN (het beeld bij een FAIL)

De uitvoertemplate van `case 'scheduler'` noemt `aangeboden`, `overgeslagen`,
`afgewezen` en per uitkomst de korte regel. `grep -n oordeel scripts/sync/cli.mjs`
geeft vijf treffers, alle vijf in `case 'actualiteit'` (r209-287) — geen enkele
in `case 'scheduler'`. `r.mislukkingen` en `r.lagen` worden niet gelezen, en
r337 itereert `u.fouten`, een veld dat een uitkomst niet heeft: profielfouten
staan op `u.profielen.fouten` (scheduler.mjs:752). Er wordt geen
`process.exitCode` gezet.

**Faalscenario.** Een cyclus met een mislukte bron of een rode Authority-poort
krijgt `oordeel: FAIL`, en via deze ingang ziet de operator hetzelfde nette
blokje als bij een geslaagde cyclus en exit 0 (gemeten: exit 0 bij een PASS-run,
meting 15). Een planner die op de exitcode of op de uitvoer van dit commando
afgaat, mist elke storing. Dat dit ook de standaardwerkmap `.sync/` deelt met de
andere ingang, is de aanleiding voor B1. Het beeld bij een werkelijke FAIL heb
ik niet kunnen forceren via dit commando — zie "Wat ik niet heb kunnen meten".

### B11 · MIDDEL · scripts/sync/scheduler/lagen.mjs:480-484 — het dashboard mist de bronversie van drie van de zes gesynchroniseerde taken, en verbergt dat met een filter · GECONFIRMEERD

`bronversies` wordt opgebouwd uit `bronsleutels()` (BRONREGISTER) met
`actueleVersie(o, b)?.hash`, terwijl de versies per **taaksleutel** staan
(taken.mjs:34-43 stelt dat onderscheid zelf vast). `.filter(([, h]) => h !== null)`
verwijdert de missers in stilte.

**Faalscenario, gemeten (meting 11).** Na een volle cyclus met zes geslaagde
taken draagt `dashboardstaat.json`
`bronversies: ["bestuurlijke_gebieden","netbeheerder_register","projecten_eigen"]`.
De gemeentelijst (`locatieserver_gemeenten` / bron `pdok_locatieserver`),
`cbs_vestigingen` en `cbs_bedrijfstakken` staan er niet in. §34-punt 10
rapporteert `bronversies_in_het_dashboard: 3` als bewijs en ketenproefschakel 10
toetst alleen `hashes.bestuurlijke_gebieden`, dus geen van beide poorten merkt
het. Wie later een versie wil terugvoeren op een cyclus, kan dat voor de helft
van de taken niet.

### B12 · MIDDEL · scripts/sync/scheduler/acceptatie.mjs:333 — punt 13 van §34 is een tautologie en telt wel mee in "13 van de 13 punten DRAAIT" · GECONFIRMEERD

`const ok = typeof hersteld.weesstages?.length === 'number';` is waar zodra
`herstel()` een object teruggeeft, dus altijd.

**Faalscenario, gemeten (meting 12).** Punt 13 komt uit op DRAAIT met
`weesstages_in_deze_run: 0`, `taken_hersteld_in_deze_run: 0`,
`terugvallen_in_deze_run: 0` en `journaalregels_over_herstel: 0`. Het eigen
GRENS-veld zegt dat eerlijk ("in DEZE run was er niets te herstellen"), maar het
eindoordeel telt het punt vol mee en `docs/strategisch-dossier/eindrapport.md:460`
draagt daarop "**13 van de 13 punten DRAAIT**". Een acceptatiepunt dat niet kan
falen, is geen poort: breek `herstel()` volledig en punt 13 blijft DRAAIT.
Bevestigend: van de 30 journaalsoorten produceert de acceptatie er 18, en
`HERSTEL_WEESSTAGE`, `HERSTEL_TAAK`, `HERSTEL_TERUGVAL`, `AFGELEIDE_MISLUKT`,
`AFGELEIDE_VERWORPEN`, `VALIDATIE_FOUT`, `VERSIE_VERWORPEN`, `TAAK_AFGEWEZEN`,
`TAAK_ONDERBROKEN`, `TAAK_DUBBEL`, `TEMPO_GEWACHT` en `UITGIFTE_BESCHERMD` zitten
niet bij de 18.

### B13 · MIDDEL · scripts/sync/scheduler/opslag.mjs:469 — `herstel()` kijkt alleen onder `bronnen/` en meldt na een onderbreking in een afgeleide laag "niets te herstellen" · GECONFIRMEERD

De lus loopt `bronnenInOpslag(o)` af — `werkmap/bronnen/*`. De vier afgeleide
lagen stageren onder `afgeleiden/<laag>/stage/` (afgeleide.mjs:80) en worden
nooit bezocht.

**Faalscenario, gemeten (meting 9).** Een kindproces valt weg in de haak
`naGeografieStage`. Het weesbestand `afgeleiden/geografie/stage/afg1-geografie.json`
blijft staan — dat is bewuste keuze, zie storingen.test.mjs:359 — maar
`cli.mjs herstel --json` meldt `{"weesstages": [], "teruggevallen": [],
"taken": []}`. De herstelstap geeft dus een onterecht sein "alles opgeruimd" na
een werkelijke onderbreking, en er is geen enkel commando, verslagveld of
dashboardveld dat zo'n weesbestand ooit noemt. De aanwijzing zelf blijft correct
op de vorige momentopname staan; het is de MELDING die liegt.

### B14 · MIDDEL · scripts/sync/scheduler/acceptatie.mjs:122-124 — punt 2 draagt een ingebakken meting die de run die hem afdrukt niet heeft gedaan · GECONFIRMEERD

Het bewijsveld `echt_ophalen` is een vaste tekst: "apart gemeten met
`cli.mjs cyclus --echt`: 2 GET-verzoeken bij
api.pdok.nl/kadaster/bestuurlijkegebieden/ogc/v1, 7.684 ms, uitkomst INHOUDELIJK
met 0 entiteitswijzigingen en envelop `_toelichting, waarschuwing`". Die
getallen komen uit een eerdere sessie en staan in de uitvoer van een acceptatie
die zelf 0 verzoeken doet (gemeten: `verzoeken naar buiten: 0`). Hetzelfde geldt
voor `eindrapport.md:463` ("verzoeken per echte cyclus | **2** bij PDOK").
Een acceptatieverslag dat een niet-gemeten getal als bewijs afdrukt, verschilt
voor de lezer niet van een gemeten getal.

### B15 · MIDDEL · docs/strategisch-dossier/eindrapport.md:345 + scripts/sync/scheduler/taken.mjs:17 — "14 van de 25 bronnen hebben geen afnemer" en "ONGEBRUIKT (14)" tegen een gemeten 13 · GECONFIRMEERD

`node scripts/sync/cli.mjs graaf` geeft vandaag `ongebruikt: 13` en
`ONGEBRUIKT (13)` met dertien namen, waarvan twaalf hard. Twee plaatsen beweren
veertien, en taken.mjs schrijft daar expliciet "gemeten met
`scripts/sync/cli.mjs graaf`: "ONGEBRUIKT (14)"". De reden voor de verschuiving
is waarschijnlijk dat `ibis` inmiddels een eigen dataset heeft, maar het getal
in beide documenten is niet meer de meting.

### B16 · MIDDEL · scripts/sync/kostenmodel.mjs ↔ docs/strategisch-dossier/kostenmodel.md — het opgeleverde §38-kostenmodel hangt niet aan de module die het rekent · GECONFIRMEERD

`scripts/sync/kostenmodel.mjs` heeft 153 groene toetsen in `scripts/sync/test/`,
maar geen enkele CLI-ingang en geen generator: `grep -rn "kostenmodel.md" scripts`
geeft alleen `eindoplevering.mjs:480`, dat het bestand KOPIEERT, en de toets
leest `kostenmodel.md` nergens. Het opgeleverde document is dus met de hand
onderhouden naast een geteste module.

**Faalscenario.** Verandert een gemeten verwerkingstijd of opslagvolume in
`kostenmodel.mjs`, dan blijft `docs/strategisch-dossier/kostenmodel.md` — het
artefact dat §38 oplevert en dat `docs/RELEASE-VOORWAARDEN.md:295-296` als bron
aanwijst — ongewijzigd en niemand merkt het. §38 verbiedt juist fictieve
nauwkeurigheid.

### B17 · LAAG · api/rapport/wachtrij.js:141-147 — `#metTijdslimiet()` verwerpt de belofte maar breekt het werk niet af · VERMOEDEN

De tijdslimiet laat `this.werker(taak)` doorlopen. Bij een herkansing draait
poging 1 dus nog terwijl poging 2 begint, met dezelfde `taak_id` en dus hetzelfde
stagepad (`stage/<taak_id>.json`). Poging 1 kan daarna `bevestigVersie()`
aanroepen op bytes die poging 2 heeft geschreven, of `verwerpStage()` doen op de
stage van poging 2. Ik heb dit niet gereproduceerd: in deze repository zijn alle
zes de ophalers bestands- of synthetische lezers die binnen één tick klaar zijn,
zodat de tijdslimiet nooit afgaat. Met de ECHTE ophaler
(`haalBestuurlijkeGebieden`, 7,7 s gemeten in een eerdere sessie, tijdslimiet
60 s) is het pad wel bereikbaar.

### B18 · LAAG · scripts/sync/scheduler/scheduler.mjs:142-148 — `laadLadder()` keurt de wachtrij wél op bronsleutel en de opgegeven-lijst niet · GECONFIRMEERD (codelezing)

r146 vangt de weigering van `bron()` op zodat een bron die uit het register is
gehaald niet via een oud bestand terugkomt; r148 (`for (const i of ruw.opgegeven
|| []) w.opgegeven.set(i.bron, i);`) doet diezelfde controle niet. Een
willekeurige regel in `retrystaat.json` kan daarmee een taak permanent laten
overslaan — zie meting 6, waar ik dat zelf heb gebruikt om zes taken stil te
leggen.

---

## Wat ik niet heb kunnen meten

- **Een echte SIGTERM/SIGINT.** Ik heb `process.exit()` in een kindproces van
  mijzelf gebruikt (metingen 8 en 9). Reden: §4 van de huisregels verbiedt het
  doden van processen op patroon, en een signaalhandler bestaat in de scheduler
  niet, dus `process.exit()` is het dichtste gedrag dat ik veilig kan opwekken.
  Of een SIGTERM een nog niet gesynceerde `appendFileSync` in het journaal half
  achterlaat, is daarmee NIET GEMETEN.
- **`cli.mjs cyclus --echt` en `capaciteit-vernieuwen`.** Reden: dat zijn
  verzoeken naar buiten; de opdracht verbiedt die. Het echte ophaalpad
  (`haalBestuurlijkeGebieden`, de licentiepoort, de tempogrens onder werkelijke
  latentie) is dus alleen uit de code gelezen, niet gemeten — en daarmee ook
  B17.
- **Het beeld van een FAIL-cyclus via `scripts/sync/cli.mjs scheduler`.** Reden:
  dat commando bouwt zijn register zelf en neemt geen injectie aan; de twee
  omgevingsschroeven die ik had (`SYNC_TIJDSLIMIET_MS=1`, `SYNC_POGINGEN=1`)
  leverden geen mislukking omdat de bestandsophalers binnen één tick klaar zijn
  en de tijdslimietklok ge-unref'd is. B10 is daarom gemeten op de uitvoer van
  een PASS-run plus de template, niet op een FAIL-run.
- **De mutatieproef** en **de volledige centrale suite**. Reden: expliciet
  buiten opdracht.
- **Of de 42 verdwenen gemeenten uit B6 ook de rapportages bereiken.** Reden: in
  mijn werkmappen staan geen rapportageprofielen aangemeld behalve in de
  acceptatie- en ketenproefrun; de koppeling bronversie → rapport is wel door de
  ketenproef gemeten (schakel 5-7, PASS), maar niet voor een getrunceerde bron.
- **De tweede helft van §38.** Ik heb het kostenmodel alleen op zijn koppeling
  met het opgeleverde document getoetst (B16), niet op de juistheid van zijn
  bedragen; dat is het gebied van de kostenreview.

---

## Eindoordeel

De fundamenten van deze laag zijn goed en op een paar plaatsen beter dan de
opdracht vraagt: de drietrap stageren → herlezen-en-hashen → aanwijzen houdt een
halve dataset werkelijk tegen, de validaties weigeren een HTTP 500, een
tijdslimiet, een gewijzigd kolomformaat en een leeg register alle vier met de
vorige versie intact, de ketenproef reproduceert 9 PASS / 1 NAAD / 0 GAT en
278 toetsen in dit gebied staan groen. Maar het oordeel van een cyclus is geen
uitspraak over gedaan werk: een cyclus waarin alle bronnen zijn opgegeven, in de
ladder staan of al eens zijn gedaan, rapporteert PASS met nul taken en zet dat
PASS in het dashboard naast nul dode letters — en het dashboard draagt de
backoffladder en de opgegeven-lijst helemaal niet (B2). Er is geen slot, en de
herstelstap die iedere cyclus blind uitvoert, verklaart het levende werk van een
tweede cyclus tot weesbestand en verzint daarmee een storing bij een bron die
nooit weg was (B1). Een onderbreking wist de herkansing en laat de mislukte bron
als gezond in de integratiestaat staan (B4), een zustertaak wist de dode letter
van een mislukte taak (B5), een halve bronversie van 300 van 342 gemeenten wordt
actueel en leest als 100 % dekking (B6), de afhankelijkheidsgraaf kent de
scheduler niet als afnemer van één enkel bestand (B7), en de aandachtslijst van
het dashboard noemt geen enkele bron bij naam (B8). Acceptatiepunt 13 kan niet
falen en telt wel mee in "13 van de 13" (B12). Dit is geen gebied dat opnieuw
gebouwd moet worden — het is een gebied waar het SIGNAAL stuk is op de plekken
waar de opdracht er het hardst op leunt.

EINDOORDEEL AUTOMATISERING = BEVINDINGEN (18)
