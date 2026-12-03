# Onafhankelijke review 23 · SCHAALBAARHEID

Gebied 23 van §66. Opdracht: §65 — twaalf onderdelen, acht grootheden, geen
belastingstest op externe bronnen. Read-only op de repository; alle hulpscripts
stonden in een eigen `mktemp -d` en zijn nooit in de werkboom geschreven. Alle
servers die ik startte, luisterden op 127.0.0.1, op poorten boven 45500, en ik
heb alleen de PID's gedood die ik zelf had gestart.

BASE SHA = 7fcc3ba (`Achttien van de negentien reviewgebieden, en vier reparaties erbij`)

Deze review draaide als enige agent op de machine, met opzet: doorlooptijden
zeggen niets naast elf andere sessies.

---

## Wat ik heb gemeten

### M1 · De volle schaalbaarheidsproef, één keer, alleen

Zonder `--json`, zodat de proef `uitvoer/schaalbaarheid/schaalbaarheid.json`
niet overschreef.

```
$ node scripts/qa/schaalbaarheid.mjs --poort 45631
start 17:17:51 · eind 17:18:26 · 35,405 s totaal

opstelling     http://127.0.0.1:45631  (PID 80385)
geheugen voor  82 MB RSS

 1 · gelijktijdige rapportageaanvragen
     6/6 metingen · gemiddeld 4.792 · p50 4.373 · p90 7.465 · p95 7.465 · hoogste 7.465 ms per rapportage
     foutpercentage 0,0 % · 6 metingen — p90 en p95 zijn hier een POSITIE in de reeks, geen percentiel
     geheugen 1.082,8 MB RSS (+1.001,2 MB) · opslag +2.616.610 B in +31 bestand(en)
 2 · grote gemeenten (gebiedsrapportage)
     2/3 metingen · gemiddeld 1.221 · p50 1.217 · p90 1.224 · p95 1.224 · hoogste 1.224 ms
     foutpercentage 33,3 % · 2 metingen — ... POSITIE in de reeks ...
     Amsterdam: GEREED in 1.224 ms · Arnhem: GEREED in 1.217 ms · Cuijk: ONVOLDOENDE_DATA in 814 ms
 3 · grote portefeuilles
     1/3 metingen · gemiddeld 4 · p50 4 · p90 4 · p95 4 · hoogste 4 ms per lijst
     foutpercentage 66,7 % · 1 metingen — ... POSITIE in de reeks ...
     50 rijen (2.119 B): 4 ms · 500 rijen: HTTP 413 · 2000 rijen: HTTP 413
 4 · geografische queries (adresoplossing)
     20/20 metingen · gemiddeld 71 · p50 50 · p90 120 · p95 132 · hoogste 182 ms per adresvraag
     foutpercentage 0,0 %
     uitkomsten {"AMBIGU":10,"EXACT":10}; vier adressen afgewisseld
 5 · Capacity Intelligence
     10/10 metingen · gemiddeld 3 · p50 3 · p90 4 · p95 4 ms per congestietelling
     over 9 rapportages: afname beperkt 6, teruglevering beperkt 4, meerduidig 2, zonder stand 1
 6 · PDF-generatie
     9/9 metingen · gemiddeld 2.577 · p50 2.810 · p90 4.196 · p95 4.196 ms per volledige rapportage
     9 PDF's, 18.600 tot 167.802 bytes, gemiddeld 137.788 bytes
 7 · scheduler
     3/3 metingen · gemiddeld 1.162 · p50 1.032 · p90 1.458 · p95 1.458 ms per synthetische cyclus
     grondleg 210 ms; verzoeken naar buiten per cyclus: 0, 0, 0
 8 · wachtrij
     15/15 metingen · gemiddeld 34 · p50 2 · p90 3 · p95 474 · hoogste 474 ms per toestandsvraag
     8 aanvragen in één keer: 8 aangenomen, 0 afgewezen met 503. PIEK: diepte 6 van 50,
     gelijktijdig 2 van 2 — de rij raakte NIET vol, dus de afwijzingsgrens is niet geraakt
 9 · database      NIET VAN TOEPASSING — er IS geen database
10 · cache (de idempotentiegrendel)
     10/10 metingen · gemiddeld 1 · p50 1 · p90 1 · p95 2 ms per herhaald verzoek
     de EERSTE aanvraag kostte 11.118 ms (GEREED); de herhalingen 10/10 als herhaling erkend
11 · websiteherbouw NIET GEMETEN — de SEO-bouw schrijft gecommitte HTML in de wortel
12 · Authority-producten
     2/2 metingen · gemiddeld 275 · p50 271 · p90 279 · p95 279 ms per volledige productbouw

HERSTELGEDRAG
  één nieuwe rapportage na alles: GEREED in 2.581 ms
  wachtrij: diepte 0 · actief 0 · herkansingen in de wacht 0 · uitzonderingen 0
  geheugen: 705,3 MB RSS nu, PIEK 1.100,6 MB tijdens de proef, 82 MB bij de start
  opslag:   8.016.865 bytes in 97 bestanden (was 49 in 1)
  19 rapportagemappen op schijf — gemiddeld 421.940 bytes per rapportage

GEMETEN 10/12 · NIET VAN TOEPASSING 1 · NIET GEMETEN 1
```

**Aantal metingen per kwantiel, zoals de proef ze zelf telt:** onderdeel 1 n=6 ·
2 n=2 · 3 n=1 · 4 n=20 · 5 n=10 · 6 n=9 · 7 n=3 · 8 n=15 · 10 n=10 · 12 n=2.
Negen van de tien gemeten onderdelen hebben **minder dan twintig** metingen.
Elf van de twaalf onderdelen dragen daarom een p90 en p95 die de hoogste of de
één-na-hoogste waarde van de reeks ZIJN.

### M2 · De wachtrijgrenzen uit de omgeving (300 aanbiedingen per variant)

`api/rapport/wachtrij.js` los geïmporteerd, werker die nooit klaar is.

```
### A · standaardgrenzen
GRENZEN: {"gelijktijdig":2,"rijlengte":50,"pogingen":2,"tijdslimietMs":120000}
300 aanbiedingen: aangenomen=50 geweigerd=250 redenen=wachtrij vol/retryNa=120

### B · RAPPORT_RIJLENGTE=abc (onleesbaar)
GRENZEN: {"gelijktijdig":2,"rijlengte":null,...}
300 aanbiedingen: aangenomen=300 geweigerd=0 redenen=
toestand: {"diepte":298,"actief":2,...,"afgewezen":0,"grenzen":{"rijlengte":null,...}}

### C · RAPPORT_RIJLENGTE=1e99
300 aanbiedingen: aangenomen=300 geweigerd=0

### D · RAPPORT_GELIJKTIJDIG=abc
GRENZEN: {"gelijktijdig":null,"rijlengte":50,...}
300 aanbiedingen: aangenomen=50 geweigerd=250 redenen=wachtrij vol/retryNa=NaN
toestand: {"diepte":50,"actief":0,"geslaagd":0,...}

### E · RAPPORT_RIJLENGTE=-5
300 aanbiedingen: aangenomen=0 geweigerd=300 redenen=wachtrij vol/retryNa=0
```

```
### RAPPORT_TIJDSLIMIET_MS=abc  RAPPORT_BEWAARTERMIJN_MS=abc
tijdslimietMs uit de omgeving: NaN
(node) TimeoutNaNWarning: NaN is not a number. Timeout duration was set to 1.
een taak van 300 ms →  MISLUKT: tijdslimiet van NaN ms overschreden
statistiek: 1 mislukt · 0 geslaagd
BEWAARTERMIJN_MS: NaN
maakAan() GOOIDE: RangeError: Invalid time value
```

### M3 · De tempogrens per IP (100.000 pogingen per variant)

```
### standaard                  MAX_PER_IP=8      → 8 aanvragen door de begrenzer heen
### RAPPORT_MAX_PER_IP=1e99    MAX_PER_IP=1e+99  → 100.000 (de proef stopte zelf)
### RAPPORT_MAX_PER_IP=veel    MAX_PER_IP=8      → 8   (terugval werkt)
### RAPPORT_MAX_PER_IP=0.5     MAX_PER_IP=0      → 0   (alles 429)
```

### M4 · De grenzen over HTTP (dev-server, rijlengte 1, gelijktijdig 1)

```
a) droogloop /api/intern/beheer/portefeuille: HTTP 200 → {"max_bytes":2097152,...}

b) rijen | csv-bytes | body-bytes | HTTP | antwoord
      50 |      2119 |       2179 |  200 | ok, 50 panden
     100 |      4220 |       4330 |  200 | ok, 100 panden
     150 |      6420 |       6580 |  200 | ok, 150 panden
     180 |      7740 |       7930 |  200 | ok, 180 panden
     200 |      8591 |       8801 |  413 | {"ok":false,"fout":"onverwacht",...}
     500 |     21604 |      22114 |  413 | {"ok":false,"fout":"onverwacht",...}
    2000 |     86381 |      88391 |  413 | {"ok":false,"fout":"onverwacht",...}
   20000 |    863621 |     883631 |  413 | {"ok":false,"fout":"onverwacht",...}

c) zes aanvragen in één keer tegen rijlengte 1 en gelijktijdig 1:
  #0 HTTP 202 · #1 HTTP 202
  #2..#5 HTTP 503 Retry-After=5 {"ok":false,"fout":"druk","waarom":"het is nu te druk; ..."}
  wachtrij: {"diepte":1,"actief":1,"aangeboden":2,"afgewezen":4,...}
  per_status in de opslag: {"MISLUKT":4,"IN_BEHANDELING":2} · totaal 6
  geweigerd #2..#5: rapport_id in het antwoord = null

d) POST /rapport met 20.245 bytes body: HTTP 413 → {"ok":false,"fout":"onverwacht",...}
```

En dezelfde grens op de PRODUCTIESERVER:

```
$ node api/server.js   (PORT=45621)
  body 20 kB (20198 bytes): HTTP 400 → {"ok":false,"error":"bad_request"}
  kapotte JSON (10 bytes): HTTP 400 → {"ok":false,"error":"bad_request"}
```

### M5 · Gegevensschaal — /overzicht bij 0, 200, 1.000 en 5.000 rapportages

Zeven metingen per stap, lokale wegwerpopslag, nul externe verzoeken.

```
aantal | n metingen | gemiddeld ms | laagste | hoogste | totaal | per_status-som | congestie.over | afname.beperkt | RSS MB
     0 |          7 |            2 |       1 |       4 |      0 |              0 |              0 |              0 |     82
   200 |          7 |           17 |       7 |      66 |    200 |            200 |            200 |            100 |     93
  1000 |          7 |           48 |      33 |     128 |   1000 |            200 |            200 |            100 |     94
  5000 |          7 |          226 |     168 |     557 |   5000 |            200 |            200 |            100 |    135
```

En de opruimcyclus die elke 60 s in hetzelfde proces draait (3 metingen elk):

```
ruimVerlopenOp() ronde 1: 235 ms · bekeken 5000 · verwijderd 0
ruimVerlopenOp() ronde 2: 176 ms · bekeken 5000 · verwijderd 0
ruimVerlopenOp() ronde 3: 196 ms · bekeken 5000 · verwijderd 0
lijst() ronde 1: 174 ms · teruggegeven 200 · totaal 5000
lijst() ronde 2: 176 ms · teruggegeven 200 · totaal 5000
lijst() ronde 3: 169 ms · teruggegeven 200 · totaal 5000
```

### M6 · Meet `rssKb()` wat het zegt? (15 bemonsteringen van 250 ms, één rapportage)

```
rapportage GEREED · 15 bemonsteringen van 250 ms
PIEK zoals de proef meet (alleen de server-PID): 932 MB RSS
PIEK van de HELE procesboom onder die PID        : 1649 MB RSS
verschil (niet in de meting van de proef)        : 717 MB
processen op het zwaarste moment: node:932MB + Google Chrome:193MB
  + Chrome Helper (Aperitif):58MB + 57MB + 36MB
  + Chrome Helper (Renderer):109MB + 100MB + 85MB + 62MB + 17MB
rssKb(een PID die nooit heeft bestaan, 999999) = null
rssKb(de server-PID NA het afsluiten)          = null
```

De procesboom is uitsluitend via ouder-kind bepaald (`ps -Ao pid=,ppid=,rss=`),
nooit op een procesnaam.

### M7 · De drempel van de kwantielwaarschuwing

`grootheden()` letterlijk uit `scripts/qa/schaalbaarheid.mjs` r68-96 gelezen en
los uitgevoerd, met de reeks 10, 20, 30 …

```
n=  1 | p50=  10 p90=  10 (de 1e van 1)   p95=  10 (de 1e van 1)   | waarschuwing: JA
n=  5 | p50=  30 p90=  50 (de 5e van 5)   p95=  50 (de 5e van 5)   | waarschuwing: JA
n= 19 | p50= 100 p90= 180 (de 18e van 19) p95= 190 (de 19e van 19) | waarschuwing: JA
n= 20 | p50= 100 p90= 180 (de 18e van 20) p95= 190 (de 19e van 20) | waarschuwing: NEE
n= 21 | p50= 110 p90= 190 (de 19e van 21) p95= 200 (de 20e van 21) | waarschuwing: NEE
n=100 | p50= 500 p90= 900 (de 90e van 100) p95= 950 (de 95e van 100) | waarschuwing: NEE

null erin : {"n":3,"gemiddelde":133,"p50":100,"laagste":null,"hoogste":300,...}
undefined : {"n":3,"gemiddelde":null,"p50":300,"laagste":100,...}   (p90/p95 verdwijnen)
```

### M8 · Wat de documenten beweren, tegen wat ik heb gemeten

```
$ node -e "... requirements.mjs ..."
aantal requirements: 63 · ACC-05 → status = LOKAAL_OPERATIONEEL

blokken met meer dan één status-sleutel: 21
OFF-01   geschreven: NIET_AFGEROND  → geldt: LOKAAL_OPERATIONEEL  GUNSTIGER
AUTH-01  geschreven: GEDEELTELIJK   → geldt: LOKAAL_OPERATIONEEL  GUNSTIGER
ACC-07   geschreven: NIET_AFGEROND  → geldt: LOKAAL_OPERATIONEEL  GUNSTIGER
...  gunstiger 18 · ongunstiger 2 · gelijk 1
```

| bewering | waar | mijn meting |
|---|---|---|
| `piekgeheugen 1.015,8 MB RSS tegen 81 MB bij de start` | ACC-05 | 1.100,6 MB tegen 82 MB — maar alleen de server-PID; de boom piekte op 1.649 MB |
| `wachtrij 30 bemonsteringen met piekdiepte 2 van 50` | ACC-05 | 15 bemonsteringen, piekdiepte 6 van 50, 0 afgewezen |
| `PDF 18.600 tot 167.802 bytes` | ACC-05 | identiek: 18.600 tot 167.802 bytes (9 PDF's) |
| `idempotentiegrendel 1 ms tegen 8.933 ms` | ACC-05 | 1 ms (n=10) tegen 11.118 ms (n=1) |
| `12 rapportagemappen met gemiddeld 406.460 bytes` | ACC-05 | 19 mappen, gemiddeld 421.940 bytes |
| `GEMETEN 10 van de 12 ... met alle acht grootheden per onderdeel` | ACC-05 | 10 van 12, maar onderdeel 3 met 66,7 % en onderdeel 2 met 33,3 % foutpercentage; geen van beide staat in het bewijs |
| `totaal op schijf per rapportage 614.531 B` | kostenmodel §1 | de API-keten schreef 421.940 B per rapportage (19 mappen) |
| `Bij 10.000 per maand is de techniek nog geen knelpunt` | kostenmodel §1a | het rekenmodel telt alleen 2 s generatie per rapportage; de O(n)-scans van M5 staan er niet in |

### M9 · Gebiedsprofielen — waarom Amsterdam en Arnhem even snel zijn

```
$ node -e "... data/gebiedsprofielen/index.json ..."
aantal profielen: 342
GM0363 (Amsterdam) AANWEZIG · GM0202 (Arnhem) AANWEZIG · GM1982 (Land van Cuijk) AANWEZIG
$ ls data/gebiedsprofielen/gemeente | wc -l
     342
```

`scripts/rapport/engine.mjs` r405-409, het commentaar van de repository zelf:
*"de telling voor Arnhem 8 verzoeken en 89,2 s · de grensstap 2 verzoeken"*.

---

## Bevindingen

### B1 · KRITIEK · `api/rapport/wachtrij.js:33-38` — de vier wachtrijgrenzen worden onvalideerd uit de omgeving gelezen · GECONFIRMEERD

`Number(process.env.RAPPORT_RIJLENGTE || 50)` heeft geen enkele controle, terwijl
`api/rapport/aanvraag.js:45-52` voor dezelfde soort grens wél een `uitOmgeving()`
met terugval heeft. Drie gemeten uitkomsten (M2):

* `RAPPORT_RIJLENGTE=abc` → `rijlengte = NaN`. `this.rij.length >= NaN` is altijd
  onwaar, dus de rij is ONBEGRENSD: 300 van 300 aanbiedingen aangenomen, diepte
  298, `afgewezen: 0`. In JSON serialiseert NaN als `null`, dus het
  beheerscherm meldt `"rijlengte": null` — geen grens, geen alarm.
* `RAPPORT_GELIJKTIJDIG=abc` → `this.bezig < NaN` is altijd onwaar, dus `#pomp()`
  verwerkt NOOIT iets: `actief: 0`, `geslaagd: 0`, rij loopt vol tot 50 en
  daarna 250 × 503 met `Retry-After: NaN`. Elke aanvrager krijgt een rapport-id
  en wacht eeuwig; `herstelOnderbroken()` grijpt pas bij een herstart in.
* `RAPPORT_TIJDSLIMIET_MS=abc` → `setTimeout(…, NaN)` wordt 1 ms; een taak van
  300 ms eindigt als `MISLUKT: tijdslimiet van NaN ms overschreden`. De hele
  rapportageketen is dan dood terwijl het dashboard `tijdslimietMs: null` toont.

**Faalscenario.** Een deploy zet `RAPPORT_GELIJKTIJDIG=auto` (of een leeg
secret dat als `"undefined"` doorkomt). De site blijft 200 geven, POST /rapport
blijft 202 geven met een rapport-id, de mail gaat nooit uit, en het
beheerscherm toont een grens `null` naast `actief: 0`. Niets is rood.

### B2 · HOOG · `scripts/qa/schaalbaarheid.mjs:101-108` — de grootheid "geheugengebruik" mist 43 % van het geheugen · GECONFIRMEERD

`rssKb(server.pid)` meet uitsluitend het Node-proces. `scripts/rapport/pdf.mjs:15`
(`execFile`) en `scripts/rapport/meet.mjs:85` (`spawn`) starten per rapportage
elk een EIGEN Chrome. Gemeten over één rapportage (M6): server-PID piek 932 MB,
hele procesboom piek 1.649 MB — **717 MB in negen Chrome-processen die buiten de
meting vallen**. De kop van `wachtrij.js:14` noemt juist dát de reden voor de
gelijktijdigheidsgrens: *"Chrome start per PDF een proces"*. Bij
`gelijktijdig: 2` staan er twee Chromes naast elkaar.

**Faalscenario.** Een capaciteitsbesluit op basis van "piek 1.100,6 MB" kiest een
container van 2 GB. De werkelijke piek bij twee gelijktijdige rapportages ligt
boven de 2,5 GB en de container wordt door de OOM-killer gestopt — precies op
het drukste moment.

*Wél in orde:* `rssKb()` geeft `null` voor een PID die weg is of nooit bestond
(M6), niet 0. De hypothese "een 0 leest als weinig geheugen" is WEERLEGD.

### B3 · HOOG · `scripts/qa/schaalbaarheid.mjs:248-268` — onderdeel 2 meet de profielcache en niet de omvang van een gemeente · GECONFIRMEERD

De proef kiest "drie gemeenten van verschillende omvang, zodat de uitkomst iets
zegt over de SCHAAL". Gemeten: **Amsterdam 1.224 ms, Arnhem 1.217 ms** — zeven
milliseconden verschil tussen een gemeente van ~900.000 en een van ~165.000
inwoners. Er is geen omvangsafhankelijkheid, want alle 342 gemeenteprofielen
staan voorberekend in `data/gebiedsprofielen/gemeente` (M9) en `engine.mjs:414`
leest ze synchroon. Het commentaar in `engine.mjs:405-409` meet de andere weg
zelf: *"de telling voor Arnhem 8 verzoeken en 89,2 s"*. Dat de cachepad is
gelopen staat vast uit de rekensom: de héle twaalfdelige ronde duurde 35,4 s,
minder dan de helft van één ongecachete gemeentetelling.

**Faalscenario.** Een nieuwe gemeentelijke indeling (of een leeggelopen
`data/gebiedsprofielen`) zet elke gebiedsrapportage op de telweg. Het
beheerscherm gaat van 1,2 s naar ~89 s per aanvraag, `tijdslimietMs` van
120.000 is dan nog net genoeg, en §65 heeft nooit gemeten wat er dan gebeurt.
In de uitvoer van de proef staat niet welke van de twee wegen is gelopen.

### B4 · HOOG · `api/rapport/intern-niveaus.js:836-863` — onderdeel 3 "grote portefeuilles" kan geen grote portefeuille aanbieden · GECONFIRMEERD

De route adverteert in haar eigen droogloop `max_bytes: 2097152`. Gemeten (M4b):
**180 rijen (7.930 bytes body) gaat, 200 rijen (8.801 bytes) geeft 413** —
`express.json({ limit: '8kb' })` staat ervoor, in `scripts/dev-server.mjs:69` én
`api/server.js:86`. De grens die de route zelf noemt is 271× onbereikbaar en de
413-tak op r858-863 is dode code. Gevolg voor het instrument: onderdeel 3 vraagt
50, 500 en 2.000 rijen en meet er **één** — `1/3 metingen, foutpercentage 66,7 %,
"500 rijen: HTTP 413 · 2000 rijen: HTTP 413"` — op een lijst van 2.119 bytes. Het
onderdeel heet "grote portefeuilles" en heeft alleen de kleinste gemeten.
(De grensbotsing zelf is al gemeld als H1 in `21-security.md`; nieuw hier is dat
de droogloop het onjuiste getal UITGEEFT en dat §65-onderdeel 3 erdoor leeg is.)

**Faalscenario.** Een vastgoedbeheerder uploadt een portefeuille van 400 panden
(≈17 kB). Hij krijgt `{"ok":false,"fout":"onverwacht","waarom":"het verzoek kon
niet worden afgehandeld"}` — geen woord over een maximum, terwijl de route
2 MB belooft. In productie is het antwoord zelfs `400 bad_request` (M4).

### B5 · HOOG · `api/rapport/index.js:228-238` — elke 503-afwijzing laat een MISLUKT-map op schijf achter · GECONFIRMEERD

`opslag.maakAan()` schrijft de map vóór `wachtrij.bied()`. Is de rij vol, dan
volgt `markeerMislukt()` en een 503 met `rapport_id: null`. Gemeten (M4c): zes
aanvragen tegen rijlengte 1 → `per_status {"MISLUKT":4,"IN_BEHANDELING":2},
totaal 6`. De vier geweigerde aanvragers hebben geen id gekregen en kunnen de
rij dus niet eens opvragen; de vier mappen blijven de volle bewaartermijn van
zeven dagen staan.

**Faalscenario.** De lastafschudding, die er juist is om druk op te vangen,
betaalt met permanente kosten: elke geweigerde aanvraag voegt een map + meta.json
toe aan de opslag die `/overzicht` en `ruimVerlopenOp()` lineair doorlopen (B7).
Een piek van 10.000 geweigerde aanvragen maakt het beheerscherm daarna zeven
dagen lang honderden milliseconden trager en vult `per_status` met MISLUKT-rijen
die geen enkele ketenfout zijn. Bescherming die schaalt met de aanval, in de
verkeerde richting.

### B6 · HOOG · `api/rapport/opslag.js:308-348` — per_status en de congestietelling stoppen stil bij 200 terwijl `totaal` doortelt · GECONFIRMEERD

`lijst()` snijdt op `limiet = 200`; `beheer.js:105` en de congestietelling op
r151-178 rekenen over die 200 rijen, en geven in hetzelfde object `totaal` mee.
Gemeten (M5) bij 5.000 rapportages: `totaal 5000`, **per_status-som 200**,
**congestie.over 200**, `afname.beperkt 100` terwijl er 2.500 knellen. Onderdeel
5 van de proef drukt dit af als *"over 9 rapportages: afname beperkt 6"* — dat
getal is bij 9 rapportages juist en bij 5.000 fout met een factor 25.

**Faalscenario.** Capacity Intelligence meldt na een jaar "van 200 rapportages
knelt bij 100 de afname". Dat leest als een complete telling, is het nooit, en
de fout groeit met het succes van het platform. §11/§13 blijven formeel
gerespecteerd terwijl de noemer stil verkeerd is.

### B7 · HOOG · `api/rapport/opslag.js:264-280` en `api/rapport/index.js:153-158` — de beheer- en opruimlaag is synchroon O(n) in hetzelfde proces als de site · GECONFIRMEERD

`lijst()` doet per aanroep een `readdirSync` plus een `readFileSync` + `JSON.parse`
voor ELKE rapportage, ook al geeft hij 200 rijen terug. `ruimVerlopenOp()` doet
hetzelfde en draait elke 60 s via `setInterval` in het serverproces. Gemeten
(M5, 7 metingen per stap): `/overzicht` 2 → 17 → 48 → **226 ms** (hoogste 557 ms)
bij 0/200/1.000/5.000 rapportages; `ruimVerlopenOp()` 176–235 ms (3 metingen),
`lijst()` 169–176 ms (3 metingen) bij 5.000.

**Faalscenario.** Node heeft één draad. Bij 5.000 rapportages blokkeert de
opruimcyclus de gebeurtenislus elke minuut ~200 ms: in dat venster antwoordt
geen enkele statische pagina, geen POST /rapport en geen statusvraag. Onderdeel 8
van de proef bevraagt `/overzicht` elke 150 ms — bij een volle opslag verzadigt
het meetinstrument zelf de lus die het meet. Het kostenmodel §1a concludeert
"bij 10.000 per maand is de techniek nog geen knelpunt" op een model dat
uitsluitend 2 s generatietijd per rapportage telt en deze scans niet kent.

### B8 · HOOG · `docs/strategisch-dossier/requirements.mjs` — 21 van de 63 requirementblokken dragen twee `status:`-sleutels; de gunstigste wint stil · GECONFIRMEERD

Gemeten (M8): 21 blokken met een dubbele sleutel. In JavaScript wint de laatste
zonder enige melding, en er is geen eslint in deze repository om `no-dupe-keys`
te zien. Richting: **18 van de 21 krijgen een gunstiger status dan de eerste die
er staat** (bijvoorbeeld ACC-07: geschreven `NIET_AFGEROND`, geldt
`LOKAAL_OPERATIONEEL`), 2 ongunstiger, 1 gelijk.

**Faalscenario.** Het directieoverzicht en elke poort die dit register inleest,
rapporteren achttien requirements als verder dan de auteur heeft opgeschreven.
ACC-05 zelf heeft één sleutel en is niet aangetast, maar het register dat zijn
bewijs draagt is onbetrouwbaar — en dat is niet aan de uitvoer te zien.

### B9 · MIDDEL · `scripts/qa/schaalbaarheid.mjs:94` — de kwantielwaarschuwing verdwijnt precies waar hij nog nodig is · GECONFIRMEERD

De drempel is `n < 20`. Gemeten (M7): bij n=20 verdwijnt de waarschuwing terwijl
p95 nog steeds de 19e van 20 waarden IS — één waarneming. In de volle ronde (M1)
is onderdeel 4 het **enige** van de tien gemeten onderdelen zonder waarschuwing,
en het heeft precies 20 metingen:
`20/20 metingen · ... p95 132 ...` gevolgd door alleen `foutpercentage 0,0 %`.

**Faalscenario.** Een lezer die de twaalf onderdelen naast elkaar legt, ziet elf
regels met een voorbehoud en één zonder. De onderdeel-4-cijfers lezen daardoor
als de enige statistisch harde meting van de hele proef, terwijl zij op één
waarneming meer rust dan de rest.

### B10 · MIDDEL · `scripts/qa/schaalbaarheid.mjs:391-455` — onderdeel "wachtrij" rapporteert de acht grootheden van de beheerroute, en de rijgrens blijft ongemeten · GECONFIRMEERD

De acht grootheden van dit onderdeel komen uit `grootheden(bemonstering)`, en
`bemonstering` is de responstijd van `/api/intern/beheer/overzicht`. Gemeten:
`15/15 metingen · gemiddeld 34 · p50 2 · p90 3 · p95 474 ms per toestandsvraag` —
een reeks die door één uitschieter wordt bepaald en niets over de wachtrij zegt.
De rij zelf kwam op diepte 6 van 50 met 0 afwijzingen; de proef meldt dat ook
eerlijk. Maar daarmee is de afwijzingstak in het §65-instrument NOOIT gelopen.
Ik heb hem apart gemeten (M4c) en hij werkt: 503, `Retry-After: 5`, een reden in
gewone taal. Dat is een goede uitkomst van een meting die de proef zelf niet doet.

**Faalscenario.** `ACC-05` noemt "wachtrij 30 bemonsteringen met piekdiepte 2 van
50" als bewijs dat de wachtrij onder belasting is getoetst. Acht aanvragen tegen
een rij van vijftig is geen belasting van de rij; de 503-tak en het gedrag van
B1/B5 blijven buiten beeld.

### B11 · MIDDEL · `scripts/qa/schaalbaarheid.mjs:346-365` — onderdeel "PDF-generatie" meet geen PDF-generatie · GECONFIRMEERD

Het onderdeel leest `meta.duur_ms` van de rapportages die onderdeel 1 en 2 al
hebben gemaakt, en `duur_ms` is de volledige werkertijd inclusief vijf externe
verzoeken (`api/rapport/index.js:48` tot r86). Twee van de twaalf §65-onderdelen
rapporteren dus over dezelfde waarnemingen, en geen van beide isoleert de PDF.
Gemeten: onderdeel 1 `n=6, gemiddeld 4.792 ms` en onderdeel 6 `n=9, gemiddeld
2.577 ms` — overlappende reeksen uit dezelfde negen rapportages.

**Faalscenario.** "PDF-generatie p95 = 4.196 ms" leest als de kosten van Chrome.
Wie daarop de gelijktijdigheidsgrens of de tijdslimiet kiest, rekent met een
getal waarin PDOK, de 3DBAG en PVGIS zitten. De werkelijke PDF-tijd is in deze
proef niet gemeten.

### B12 · MIDDEL · `api/rapport/index.js:288-293` — de 413-tak met "het verzoek is te groot" is op beide servers onbereikbaar · GECONFIRMEERD

`express.json()` hangt op APP-niveau (`dev-server.mjs:69`, `api/server.js:86`),
dus de foutafhandelaar van de router ziet de body-parser-fout nooit. Gemeten
(M4d en M4 productieserver): dev geeft `413 {"fout":"onverwacht","waarom":"het
verzoek kon niet worden afgehandeld"}`, api/server.js geeft **`400
{"error":"bad_request"}`** — ook voor kapotte JSON, dus niet te onderscheiden.
De zorgvuldig geschreven tekst op r289-291 bereikt geen enkele aanvrager.

**Faalscenario.** Een integratiepartner die een te grote body stuurt, krijgt in
productie 400 `bad_request` en gaat op zoek naar een validatiefout in zijn
velden, terwijl het probleem de grootte is.

### B13 · MIDDEL · `api/rapport/opslag.js:68` — een onleesbare bewaartermijn laat elke aanvraag met een RangeError omvallen · GECONFIRMEERD

`Number(process.env.RAPPORT_BEWAARTERMIJN_MS || …)` zonder controle. Gemeten
(M2): `RAPPORT_BEWAARTERMIJN_MS=abc` → `BEWAARTERMIJN_MS: NaN` en
`maakAan() GOOIDE: RangeError: Invalid time value`, omdat
`new Date(nu + NaN).toISOString()` gooit. `maakAan()` staat in POST /rapport
zonder eigen afhandeling, dus elke aanvraag wordt een 500.

**Faalscenario.** Iemand zet de bewaartermijn op `7d` in plaats van op
milliseconden. De API komt op, `/health` is groen, en elke rapportageaanvraag
geeft 500 — met een stacktrace in het log en een generieke melding naar de
bezoeker.

### B14 · MIDDEL · `api/rapport/aanvraag.js:45-52` — de controle op de tempogrens laat 0,5 door en maakt er 0 van · GECONFIRMEERD

De guard is `Number.isFinite(n) && n > 0 ? Math.floor(n) : standaard`. Gemeten
(M3): `RAPPORT_MAX_PER_IP=0.5` → `MAX_PER_IP = 0` → **nul** van 100.000
aanvragen komt door; elke bezoeker krijgt 429. `1e99` zet de grens even hard
UIT (100.000 door) — al gemeld in `21-security.md`, hier herbevestigd. Alleen de
niet-numerieke waarde valt terug, precies zoals het commentaar belooft.

**Faalscenario.** Een poging om de grens te verfijnen naar "0,5 per minuut"
sluit de publieke aanvraagroute volledig. Niets is rood: de route antwoordt
netjes 429 met `Retry-After: 600`, en dat leest als een werkende begrenzer.

### B15 · LAAG · `api/rapport/wachtrij.js:150-155` — `herkansUitzondering()` verliest de taak op een volle rij · GECONFIRMEERD

`splice()` haalt de uitzondering eruit vóór `bied()`; mislukt die, dan staat de
taak in geen van beide lijsten. Gemeten (probe 2b, rijlengte 2, gelijktijdig 1):
`herkansUitzondering("kapot") → {"ok":false,"reden":"wachtrij vol"}`, daarna
`in_de_rij: ["t1","t2"]` en `uitzonderingen: []`. Al gemeld als B-04 in
`19-crm.md` en nog open; de methode heeft nul aanroepers, wat de ernst beperkt.

**Faalscenario.** Zodra §47 een knop op deze methode zet, verdwijnt een mislukte
rapportage definitief op het moment dat de beheerder hem probeert te redden —
en juist dan is de rij vol, want dat is waarom hij mislukte.

### B16 · LAAG · `scripts/qa/schaalbaarheid.mjs:68-96` — een `null` tussen de metingen verlaagt het gemiddelde ongemerkt · GECONFIRMEERD

Gemeten (M7): `grootheden([100, null, 300])` geeft `gemiddelde 133` (de `null`
telt als 0) en `laagste: null`, wat als `—` wordt afgedrukt. Onderdeel 6 filtert
op `meta.heeftPdf && meta.pdf_bytes` maar niet op `meta.duur_ms`, en
`opslag.js:202` zet `duur_ms: null` zodra de duur geen getal is. Een `undefined`
wordt wél gevangen, want dan verdwijnen `p90`/`p95` en slaat
`scripts/qa/test/schaalbaarheid.test.mjs:91` aan — een `null` niet.

### B17 · LAAG · `scripts/qa/schaalbaarheid.mjs:662-667` — de samenvatting telt een onderdeel met 66,7 % fout als GEMETEN · GECONFIRMEERD

`gemeten = uitkomsten.filter((u) => u.n > 0).length`. Eén geslaagde meting van
drie is genoeg voor "GEMETEN 10/12", en dat cijfer is letterlijk overgenomen in
het bewijs van ACC-05 zonder de foutpercentages 66,7 % (onderdeel 3) en 33,3 %
(onderdeel 2). Er is geen drempel waaronder een onderdeel als ONVOLLEDIG geldt.

### B18 · LAAG · `scripts/belastingproef.mjs:61-66` — twee instrumenten, twee kwantieldefinities, en geen van beide noemt n in de uitvoerregel · GECONFIRMEERD

`belastingproef.mjs` gebruikt `Math.floor(s.length * p)` en rapporteert p50, p90
en **p99**; §65 vraagt P95. `schaalbaarheid.mjs` gebruikt `Math.ceil(s.length * p) - 1`.
Voor tien metingen is dat de 6e tegen de 5e waarde voor p50 (gemeten in M7 voor
`schaalbaarheid`: p50 = de 5e van 10). `kwantielen()` in de belastingproef draagt
géén waarschuwing over kleine aantallen, terwijl de regel `doorlooptijd : … p99 …`
wel wordt afgedrukt met het aantal alleen in het `n`-veld van het object.

---

## Wat ik niet heb kunnen meten

* **De ongecachete gemeentetelling (onderdeel 2, de 89,2 s).** Er is geen
  omgevingsvariabele of vlag om de profiellaag uit te zetten; `leesProfiel()`
  wordt in `engine.mjs:414` zonder wortel aangeroepen en gebruikt de standaardmap.
  Het uitzetten zou een wijziging in de repository vragen, en deze review is
  read-only. De 89,2 s is de meting van de repository zelf (`engine.mjs:409`),
  niet de mijne.
* **De wachtrijgrens van 50 in de proef zelf.** Onderdeel 8 biedt 8 aanvragen
  aan tegen rijlengte 50; om de grens te raken zouden 50+ volledige rapportages
  nodig zijn, dus 250+ verzoeken naar PDOK, de 3DBAG en PVGIS. Dat verbiedt §65.
  Ik heb de grens daarom met `RAPPORT_RIJLENGTE=1` geraakt (M4c), wat de tak
  bewijst maar niet de capaciteit bij de productiegrens.
* **Het geheugen van de hele boom tijdens de volle proef.** M6 meet één
  rapportage. Bij `gelijktijdig: 2` staan er twee Chromes naast elkaar; dat heb
  ik niet gemeten, omdat een tweede volle ronde opnieuw ~95 externe verzoeken
  kost en mijn eerste ronde de referentie is.
* **De doorzet in rapportages per minuut.** `belastingproef.mjs` rekent die uit,
  maar hij vraagt een draaiende server plus een sleutel en zou bij een
  betekenisvol aantal (40) ongeveer 200 externe verzoeken doen. Niet gedraaid.
* **Een rapportage met honderden modules.** Er is geen route of vlag om het
  aantal modules te vergroten; het modulesregister is vast. Niet gemeten.
* **Websiteherbouw (onderdeel 11).** Om dezelfde reden als de proef zelf noemt:
  `scripts/seo/bouw.mjs` schrijft gecommitte HTML in de werkboom, en er werken
  meerdere sessies in deze repository.
* **De volledige suite (`node scripts/toets.mjs`).** NIET GEDRAAID — zij zou mijn
  eigen tijdmetingen vervuilen en dit is een leesreview; ik heb niets gewijzigd
  dat een regressie kan veroorzaken.
* **De mutatieproef en `.sync/`.** NIET GEDRAAID, zoals opgedragen. De
  schedulercyclus van onderdeel 7 draaide in een eigen `--werkmap` onder
  `$TMPDIR` en raakte `.sync/` niet aan.
* **Productie.** Er is niets naar een externe host gestuurd. Alle servers
  luisterden op 127.0.0.1 op poorten 45617, 45619, 45621, 45631 en 45641.

---

## Eindoordeel

Het instrument doet veel goed wat hier eerder fout ging: het meet het geheugen
op een expliciete PID en nooit op patroon, het geeft `null` in plaats van 0 als
dat proces weg is, het bemonstert de piekdiepte TIJDENS de belasting, het zegt
per onderdeel hoeveel verzoeken naar buiten gaan, het scheidt NIET VAN
TOEPASSING van NIET GEMETEN, en het weigert de idempotentiegrendel voor de keten
te laten doorgaan. Dat is meer zelfkennis dan de meeste poorten in deze
repository hebben. Maar op drie plaatsen meet het niet wat het beweert: de
grootheid "geheugengebruik" laat 717 van 1.649 MB buiten beeld omdat de negen
Chrome-processen geen kinderen van de meting zijn (B2); "grote gemeenten" meet
een voorberekend profiel waardoor Amsterdam en Arnhem zeven milliseconden
verschillen (B3); en "grote portefeuilles" kan zijn eigen grens niet bereiken en
meet één lijst van 2.119 bytes met 66,7 % fout (B4). Daar komt bij dat negen van
de tien gemeten onderdelen minder dan twintig metingen hebben, en dat het ENIGE
onderdeel zonder kwantielvoorbehoud er precies twintig heeft (B9). Zwaarder dan
het instrument wegen twee gedragsbevindingen: de vier wachtrijgrenzen worden
onvalideerd uit de omgeving gelezen, zodat één typefout de rijlengte uitzet, de
verwerking stilzet of elke rapportage na 1 ms laat mislukken — stil, met `null`
in het beheerscherm (B1) — en de beheer- plus opruimlaag is synchroon lineair in
het aantal rapportages (226 ms bij 5.000, elke 60 s opnieuw), terwijl de telling
die erboven staat stil bij 200 ophoudt (B6, B7). Dat laatste maakt de
lastafschudding duurder naarmate hij harder nodig is, want elke 503 laat een map
op schijf achter (B5).

EINDOORDEEL SCHAALBAARHEID = BEVINDINGEN (18)
