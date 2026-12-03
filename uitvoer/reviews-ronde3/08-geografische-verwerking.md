# Review ronde 3 — GEOGRAFISCHE VERWERKING

Onafhankelijke review, opdracht §66 ("laat reviewers actief proberen de implementatie te laten
falen"). Gebied: adresoplossing, geometrie, gebiedsprofielen, gemeente → netbeheerder,
bedrijventerreinen, de tien geografische entiteitstypen uit §14.

BASE SHA = c5131223103ef2c9101e8638cb7a79bea5f4ca17 (branch `impl/fase1-rapportengine-20261129`)
Repo is READ-ONLY behandeld. Alle proefscripts stonden in `mktemp -d`; niets in de repo gewijzigd
behalve dit bestand. De volledige suite en de mutatieproef zijn NIET gedraaid.

LET OP BIJ DE REGELNUMMERS. Tijdens deze review hebben andere sessies in dezelfde werkboom
`scripts/rapport/bronnen.mjs` gewijzigd (een `witteLijst()`-omhulsel om `RECHTEN`, regels 34 en
56-234), waardoor alles vanaf regel 32 één regel is opgeschoven. Alle `bronnen.mjs`-verwijzingen
hieronder zijn naar de WERKBOOMSTAND op het moment van schrijven; op de commit c513122 liggen zij
één regel lager. De aangehaalde code zelf is ongewijzigd — de wijziging van die sessie raakt geen
van mijn bevindingen. De overige aangehaalde bestanden stonden bij het meten op c513122 en waren
ongewijzigd.

---

## Wat ik heb gemeten

### 0 · Uitgangspunt

```
$ git rev-parse HEAD
c5131223103ef2c9101e8638cb7a79bea5f4ca17
$ git branch --show-current
impl/fase1-rapportengine-20261129
$ git status --porcelain
 M docs/strategisch-dossier/requirements.mjs     (niet door mij)
```

### 1 · Aantal gebiedsprofielen zelf nageteld

```
$ ls data/gebiedsprofielen/gemeente | wc -l
     342
$ node <tmp>/profielen.mjs
bestanden op schijf: 342
index.aantal: 342 index.profielen.length: 342 onleesbaar: []
in index niet op schijf: []
op schijf niet in index: []
SLEUTELSET x342: bewaard,bronnen,credits,dataversie,dekking,gebied,licentiebevindingen,peildatum,profielversie,routes,velden,voorbehoud,zon
velden_gevuld verdeling: [ [ 4, 342 ] ]
velden_vervallen verdeling: [ [ 5, 342 ] ]
```

Alle 342 dragen dezelfde dertien sleutels. Geen profiel met een afwijkende of ontbrekende
sleutelset, geen onleesbaar profiel, geen profiel in de index dat niet op schijf staat (en
omgekeerd). Elk profiel draagt 4 gevulde en 5 vervallen velden — en de vervallen velden dragen een
reden mee:

```
$ node -e "... GM0014@2026.json ..."
--- dekking ---
{ "velden_gevuld": 4, "velden_vervallen": 5,
  "vervallen": [
   { "sleutel": "grondvlak_som_m2",      "waarom": "dit gebied heeft 119.223 panden en het budget staat op 0. …" },
   { "sleutel": "dakoppervlak_som_m2",   "waarom": "de BAG draagt geen dakoppervlak. Het staat in de 3DBAG …" },
   { "sleutel": "dakoppervlak_plat_m2",  "waarom": "… Voor dit gebied is die route niet gedraaid." },
   { "sleutel": "dakoppervlak_schuin_m2","waarom": "… Voor dit gebied is die route niet gedraaid." },
   { "sleutel": "gebruiksdoel_posten",   "waarom": "de gebruiksfunctie is voor dit gebied niet geteld. …" } ],
  "noemer_panden": 119223, "zonder_noemer": false }
--- velden ---
  panden_totaal          => {"vervallen":false,"waarde":119223,…,"dekking":"over 119.223 van de 119.223 panden (100 %)"
  grondvlak_som_m2       => {"vervallen":true,"waarde":null,"waarom":"…"}
  dakoppervlak_som_m2    => {"vervallen":true,"waarde":null,"waarom":"…"}
  dakoppervlak_plat_m2   => {"vervallen":true,"waarde":null,"waarom":"…"}
  dakoppervlak_schuin_m2 => {"vervallen":true,"waarde":null,"waarom":"…"}
  bouwjaar_klassen       => {"vervallen":false,"waarde":119223,…}
  gebruiksdoel_posten    => {"vervallen":true,"waarde":null,"waarom":"…"}
  zon_geinstalleerd_kwp  => {"vervallen":false,"waarde":211333,…}
  zon_installaties       => {"vervallen":false,"waarde":45610,…}
```

### 2 · De tien entiteitstypen uit §14

```
$ ls data/gebiedsprofielen
gemeente   index.json
$ node <tmp>/s14.mjs
--- gebiedsprofielen op schijf, per soort ---
  gemeente map met 342 bestanden
  index.json bestand
data/geo/bestuurlijke-gebieden.json -> …, aantal_gemeenten, aantal_provincies, …, per_gemeente
  bestuurlijke-gebieden.aantal_gemeenten 342
  bestuurlijke-gebieden.aantal_provincies 12
  bestuurlijke-gebieden.per_gemeente object(342)
$ ls data/geo/
bestuurlijke-gebieden.json  bron.json  gemeenten.json  plaatsresolutie.json  provincies.json
```

### 3 · Gemeente → netbeheerder: dekking van het register

```
$ node <tmp>/nb.mjs
per_gemeente aantal: 342
eerste 5 sleutels: [ '1507', '1509', '1525', '1581', '1586' ]
gemeenten.json aantal: 342
gemeenten ZONDER netbeheerder in register: 0 []
registersleutels die geen bestaande gemeente zijn: 0 []
zekerheid verdeling: [ [ 'EENDUIDIG', 311 ], [ 'VERDEELD', 10 ], [ 'OVERWEGEND', 21 ] ]
VERDEELD gemeenten: 10
alle labels in bewijsregister: [ 'Enexis','Liander','Stedin','Rendo','Coteq','Westland Infra' ]
```

### 4 · netbeheerderVoor(): valt een onbekende gemeente OPEN of DICHT?

```
$ node <tmp>/nbvoor.mjs
"0014"       | norm= 0014   | status= GEMETEN  | sleutel= enexis | mag= true  | zek= EENDUIDIG
"14"         | norm= 0014   | status= GEMETEN  | sleutel= enexis | mag= true  | zek= EENDUIDIG
"GM0014"     | norm= GM0014 | status= ONBEKEND | sleutel= null   | mag= false | waarom= geen netbeheerder vastgelegd voor gemeentecode GM0014
"9999"       | norm= 9999   | status= ONBEKEND | sleutel= null   | mag= false | waarom= geen netbeheerder vastgelegd voor gemeentecode 9999
"0063"       | norm= 0063   | status= ONBEKEND | sleutel= null   | mag= false | waarom= geen netbeheerder vastgelegd voor gemeentecode 0063
"0196"       | norm= 0196   | status= ONBEKEND | sleutel= null   | mag= false | waarom= geen netbeheerder vastgelegd voor gemeentecode 0196
""           | norm= null   | status= ONBEKEND | sleutel= null   | mag= false
"  0014  "   | norm= 0014   | status= GEMETEN  | sleutel= enexis | mag= true  | zek= EENDUIDIG
"0014.0"     | norm= 0014.0 | status= ONBEKEND | sleutel= null   | mag= false
"1696"       | norm= 1696   | status= GEMETEN  | sleutel= null   | mag= false | zek= VERDEELD
"abcd"       | norm= abcd   | status= ONBEKEND | sleutel= null   | mag= false
"00014"      | norm= 00014  | status= ONBEKEND | sleutel= null   | mag= false
--- labels naar sleutel ---
Enexis -> enexis   Liander -> liander   Stedin -> stedin   Rendo -> rendo
Coteq -> coteq     Westland Infra -> westland_infra       TenneT -> null
```

`0063` (Rijnwaarden, opgegaan in Zevenaar) en `0196` (Rijnwoude) zijn vervallen gemeentecodes.
Een herindeling en een onbekende code vallen DICHT, met reden. Geen verzonnen netbeheerder.

### 5 · De steekproefbasis onder de zekerheidsklassen

```
$ node <tmp>/raster.mjs
raster-verdeling over 342 gemeenten: 12x12: 337  24x24: 5
Laren (0417): {"netbeheerder":"Liander","zeker":false,"zekerheid":"OVERWEGEND",
  "aandeel_grootste":90,"verdeling":[{"label":"Liander","aandeel":90},{"label":"Stedin","aandeel":10}],
  "steekproefpunten":70,"punten_buiten_elk_gebied":0,"raster":12}

punten buiten elk netbeheergebied:
  0183 Tubbergen        buiten=1  (noemer=70) zekerheid=EENDUIDIG aandeel=100
  0394 Haarlemmermeer   buiten=7  (noemer=67) zekerheid=EENDUIDIG aandeel=100

$ node <tmp>/steek.mjs
minimum punten: 43   maximum: 147   gemeenten met < 40 punten: 0
niet-EENDUIDIG, gesorteerd op afstand tot de 90%-grens:
  0417 Laren             OVERWEGEND  grootste=90    % punten=70  1 punt=1.4%  <-- binnen 2 rasterpunten van de grens
  0345 Veenendaal        VERDEELD    grootste=89.4  % punten=94  1 punt=1.1%  <-- binnen 2 rasterpunten van de grens
  1842 Midden-Delfland   VERDEELD    grootste=89.3  % punten=56  1 punt=1.8%  <-- binnen 2 rasterpunten van de grens
  0503 Delft             OVERWEGEND  grootste=93.5  % punten=77
  …
  1892 Zuidplas          VERDEELD    grootste=50.8  % punten=65

$ node <tmp>/laren.mjs
0417 -> {"netbeheerder":"Liander","zekerheid":"OVERWEGEND","aandeel":90,"sleutel":"liander","mag":true,
         "draagt_punten_buiten_elk_gebied":false,"draagt_steekproefpunten":false,
         "velden_in_waarde":["netbeheerder","zekerheid","aandeel_grootste","verdeling","alternatieven"]}
0394 -> {"netbeheerder":"Liander","zekerheid":"EENDUIDIG","aandeel":100,"sleutel":"liander","mag":true,
         "draagt_punten_buiten_elk_gebied":false,"draagt_steekproefpunten":false, …}
0345 -> {"netbeheerder":"Stedin","zekerheid":"VERDEELD","aandeel":89.4,"sleutel":null,"mag":false, …}
1842 -> {"netbeheerder":"Westland Infra","zekerheid":"VERDEELD","aandeel":89.3,"sleutel":null,"mag":false, …}
```

### 6 · Adresmatch — losse module, synthetische treffers

```
$ node <tmp>/adres.mjs
===== A · huisnummers() leest ook postcodecijfers =====
"Hazenweg 61, 1098 AA Amsterdam"  -> ["61","1098"]
"Damstraat 5, 1012AB Amsterdam"   -> ["5","1012"]
"Spui 70, 2511BT 's-Gravenhage"   -> ["70","2511"]
"Kerkstraat 14-T001 Utrecht"      -> ["14"]

===== B · huisnummer dat gelijk is aan de postcodecijfers =====
vraag huisnr 1012 op Damstraat: EXACT -> Damstraat 5, 1012AB Amsterdam | één passende treffer in gemeente Amsterdam
vraag huisnr 2511 op Spui:      EXACT -> Spui 70, 2511BT Amsterdam     | één passende treffer in gemeente Amsterdam

===== C · huisnummertoevoeging wordt niet beoordeeld =====
ontleed "Hazenweg 61A Amsterdam":      {"straat":"Hazenweg","huisnummer":"61","toevoeging":"A","plaats":"Amsterdam"}
ontleed "Kerkstraat 14-T001 Utrecht":  {"straat":"Kerkstraat","huisnummer":"14","toevoeging":"T001","plaats":"Utrecht"}
beoordeel 61A-vraag tegen doc "Hazenweg 61": EXACT -> Hazenweg 61, 1098AA Amsterdam

===== D · postcode zonder huisnummer: kiest de server stil? =====
ontleed "1012AB": {"postcode":"1012AB"}
beoordeel {plaats:Amsterdam} op 4 adressen: EXACT -> Damstraat 1, 1012AB Amsterdam

===== E · postcode met kleine letters / zonder spatie / niet-bestaand =====
"Damstraat 5 1012ab Amsterdam"   -> {"straat":"Damstraat","huisnummer":"5","postcode":"1012AB","plaats":"Amsterdam"}
"Damstraat 5 1012 AB Amsterdam"  -> {"straat":"Damstraat","huisnummer":"5","postcode":"1012AB","plaats":"Amsterdam"}
"Damstraat 5 9999ZZ Amsterdam"   -> {"straat":"Damstraat","huisnummer":"5","postcode":"9999ZZ","plaats":"Amsterdam"}
"Damstraat 5, 1012-AB Amsterdam" -> {"straat":"Damstraat 5","huisnummer":"1012","toevoeging":"AB","plaats":"Amsterdam"}

===== F · Belgisch adres =====
"Grote Markt 1 2000 Antwerpen"  -> {"straat":"Grote Markt 1","huisnummer":"2000","plaats":"Antwerpen"}
"Rue Neuve 123 1000 Brussel"    -> {"straat":"Rue Neuve 123","huisnummer":"1000","plaats":"Brussel"}
"Meir 50, B-2000 Antwerpen"     -> {"straat":"Meir","huisnummer":"50","plaats":"B-2000 Antwerpen"}
beoordeel Antwerpen tegen NL-treffers: GEEN | … geen enkele past bij de vraag

===== H · straatdeel()-afleiding als straat ontbreekt =====
beoordeel {plaats:"Bergen"} tegen Bergen op Zoom: EXACT -> Dorpsstraat 1, 4611 Bergen op Zoom
heelWoord("bergen op zoom","bergen"): true
```

### 7 · heelWoord-leks geënumereerd over alle 342 registernamen

```
$ node <tmp>/paren.mjs
heelWoord-paren (vraagnaam is heel woord in treffernaam): 1
  "Groningen" (0014, Groningen, Enexis) matcht "Midden-Groningen" (1952, Groningen, Enexis)
--- einde-tot-einde bewijs ---
  vraag plaats="Groningen" -> EXACT op Midden-Groningen 1952
$ node <tmp>/bergen.mjs
Bergen -> Haaksbergen[0158] Tubbergen[0183] Bergen (NH)[0373] Bergen op Zoom[0748] Steenbergen[0851] Bergen (L)[0893]
```

### 8 · De ECHTE keten, offline, via `_zetHaalVoorTests()`

`POST /api/public/site/adres` → `zoek()` → `bronnen.adres()` → `beoordeelTreffer()`, met een
gestubde Locatieserver. Docvorm conform de `fl=`-lijst in bronnen.mjs:341.

```
$ node <tmp>/keten.mjs

### 1 · postcode zonder huisnummer
  query        : "1012AB Amsterdam"          (4 adressen op die postcode in de bron)
  UITKOMST     : EXACT
  TREFFER      : Damstraat 1, 1012AB Amsterdam  (vbo 0363010000000001)
  waarom       : één passende treffer in gemeente Amsterdam (de geocoder meldde 4 treffers in totaal; 4 beoordeeld)

### 2 · toevoeging 61A bestaat niet, bron kent alleen 61
  query        : "Hazenweg 61A Amsterdam"
  bron-URL     : q=Hazenweg 61 A Amsterdam
  UITKOMST     : EXACT
  TREFFER      : Hazenweg 61, 1098AA Amsterdam  (vbo 0363010000000061)

### 2b · toevoeging T001 bestaat niet
  query        : "Kerkstraat 14-T001 Amsterdam"
  UITKOMST     : EXACT
  TREFFER      : Kerkstraat 14, 1017GB Amsterdam  (vbo 0363010000000014)

### 3 · huisnummer 1012 bestaat niet; postcode is 1012AB
  query        : "Damstraat 1012 Amsterdam"
  UITKOMST     : EXACT
  TREFFER      : Damstraat 5, 1012AB Amsterdam  (vbo 0363010000000005)

### 4 · niet-bestaande postcode 9999ZZ
  query        : "Damstraat 5 9999ZZ Amsterdam"
  UITKOMST     : EXACT
  TREFFER      : Damstraat 5, 1012AB Amsterdam  (vbo 0363010000000005)

### 5 · Belgisch adres
  query        : "Grote Markt 1 2000 Antwerpen"
  UITKOMST     : GEEN
  waarom       : de geocoder gaf 1 treffer(s), maar geen enkele past bij de vraag (beste: 'Grote Markt 1, 6511KK Nijmegen')

### 5b · Belgisch adres in Bergen (Mons)
  query        : "Grand Place 22 7000 Bergen"
  UITKOMST     : GEEN

### 6 · Hazenweg 61 in twee gemeenten (Amsterdam gevraagd)
  UITKOMST     : EXACT  -> Hazenweg 61, 1098AA Amsterdam    (correct: Bleiswijk valt af op plaats)

### 7 · onzinadres "Dit Adres Bestaat Niet 999 Nergenshuizen"
  UITKOMST     : GEEN

### 8 · alleen een postcode, niets anders
  query        : "1012AB"
  UITKOMST     : EXACT  -> Damstraat 1, 1012AB Amsterdam
```

### 9 · De bevestigingsstap (`bevestig()`), echte adapter, gestubde BAG-WFS

Veldnamen conform `adresUitBag()` (bronnen.mjs:476) en `verblijfsobject()` (bronnen.mjs:491).

```
$ node <tmp>/bevestig2.mjs

### A · eerlijk geval
  vraag     : {"vbo_id":"0363010000000005","query":"Damstraat 5 Amsterdam"}
  adresregel: Damstraat 5, 1012AB Amsterdam
  UITKOMST  : EXACT  bevestigd=true

### B · ANDER huisnummer, zelfde straat+plaats
  vraag     : {"vbo_id":"0363010000000999","query":"Damstraat 5 Amsterdam"}
  adresregel: Damstraat 999, 1012ZZ Amsterdam
  UITKOMST  : EXACT  bevestigd=true
  treffer   : straat="Damstraat" nr="999" pc=1012ZZ plaats=Amsterdam doel=woonfunctie m2=85

### C · andere STRAAT
  vraag     : {"vbo_id":"0363010000001234","query":"Damstraat 5 Amsterdam"}
  adresregel: Prinsengracht 263, 1016GV Amsterdam
  UITKOMST  : GEEN  bevestigd=false
  waarom    : deze keuze past niet bij uw vraag: de gekozen woning staat aan de prinsengracht, u zocht aan de Damstraat

### D · GEEN query meegestuurd (vbo uit een andere stad)
  vraag     : {"vbo_id":"0518010000009999"}
  adresregel: Catsheuvel 52, 2517KA 's-Gravenhage
  UITKOMST  : EXACT  bevestigd=true
  treffer   : straat="Catsheuvel" nr="52" pc=2517KA plaats='s-Gravenhage doel=woonfunctie m2=4000
  waarom    : de keuze is bij de Basisregistratie geverifieerd

### E · query is onzin zonder plaatsnaam ("5")
  UITKOMST  : GEEN  bevestigd=false
  waarom    : … de gekozen woning staat in 's-Gravenhage, u zocht in 5

### F · LEGE query
  vraag     : {"vbo_id":"0518010000009999","query":""}
  UITKOMST  : EXACT  bevestigd=true

### G · andere postcode dan gevraagd, zelfde straat+nr
  vraag     : {"vbo_id":"0363010000000055","query":"Damstraat 5 1012AB Amsterdam"}
  adresregel: Damstraat 5, 9999ZZ Amsterdam
  UITKOMST  : EXACT  bevestigd=true

### H · toevoeging genegeerd: vraag 61A, object is 61
  UITKOMST  : EXACT  bevestigd=true
```

De route is van buiten bereikbaar: `api/rapport/index.js:167-169` doet
`if (b.bevestig) { const uit = await bevestig(b.bevestig); … }` zonder enige extra eis.

### 10 · Toerekening — proberen te breken

```
$ node <tmp>/toer.mjs
VASTGOEDTYPEN: gebied(gebied/collectief) bedrijventerrein(gebied/collectief) bedrijfspand(pand)
  kantoorpand(pand) industrie(pand) logistiek(pand) supermarkt(pand) winkelcentrum(pand/collectief)
  appartement(verblijfsobject) complex(pand/collectief) vve(pand/collectief)
  corporatiebezit(portefeuille/collectief) portefeuille(portefeuille/collectief)

appartement in pand met 48 vbo            | dak.mag= false | aan= pand | aantal= 48   | pot.mag= true
appartement, aantal ONBEKEND (null)       | dak.mag= false | aan= pand | aantal= null | pot.mag= true
appartement, aantal lege string           | dak.mag= false | aan= pand | aantal= null | pot.mag= true
appartement, aantal 0                     | dak.mag= false | aan= pand | aantal= 0    | pot.mag= true
appartement, aantal "48" string           | dak.mag= false | aan= pand | aantal= 48   | pot.mag= true
appartement, aantal 1.9 (fractie)         | dak.mag= false | aan= pand | aantal= 1.9  | pot.mag= true
appartement, aantal true                  | dak.mag= TRUE  | aan= pand | aantal= 1    | pot.mag= true
appartement, aantal "48 vbo"              | dak.mag= false | aan= pand | aantal= null | pot.mag= true
appartement, GEEN pand                    | dak.mag= false | aan= pand | aantal= null | pot.mag= false
appartement, pand status NIET gemeten     | dak.mag= false | aan= pand | aantal= null | pot.mag= false
appartement, vbo wijst ANDER pand aan     | dak.mag= false | aan= null | aantal= null | pot.mag= false
GEEN vastgoedtype                         | dak.mag= false | aan= null | aantal= null | pot.mag= false
onbekend vastgoedtype ('penthouse')       | dak.mag= false | aan= null | aantal= null | pot.mag= false
VvE met 48 vbo                            | dak.mag= true  | aan= pand | aantal= 48   | pot.mag= true
niets meegegeven                          | dak.mag= false | aan= null | aantal= null | pot.mag= false
```

De lezers van die uitkomst, met hun nullgedrag:

```
$ grep -rn "toerekening" --include="*.mjs" scripts/ api/ | grep -v "/test/" | grep -E "toerekening && |!toerekening|toerekening\.dak"
scripts/rapport/engine.mjs:159:            if (!toerekening || !toerekening.dak) return true;        <- DICHT
scripts/rapport/engine.mjs:160:            return !toerekening.dak.magToerekenen;
scripts/rapport/module-samenvatting.mjs:53:  if (feiten.toerekening && !feiten.toerekening.dak.magToerekenen) return null;         <- OPEN
scripts/rapport/module-samenvatting.mjs:229: if (!d && feiten.toerekening && !feiten.toerekening.dak.magToerekenen) {            <- OPEN
scripts/rapport/kansen/signalen.mjs:132:     const mag = feiten.toerekening ? feiten.toerekening.dak.magToerekenen : true;      <- OPEN
```

### 11 · Geometrie

```
$ node <tmp>/geo.mjs
=== 1 · punt PRECIES op een grens (vierkant 0..10) ===
  linkerrand   (0,5)  -> true     rechterrand (10,5)  -> false
  onderrand    (5,0)  -> true     bovenrand   (5,10)  -> false
  hoek LO      (0,0)  -> true     hoek RB     (10,10) -> false
  midden       (5,5)  -> true

=== 2 · ZELFSNIJDENDE polygoon (vlinder [[0,0],[10,10],[10,0],[0,10],[0,0]]) ===
  (5,2) -> false   (5,8) -> false   (2,5) -> true   (8,5) -> true   (5,5) -> true
  bbox: [ 0, 0, 10, 10 ]
  -> geen enkele melding dat de ring zichzelf snijdt

=== 3 · GAT in een polygoon ===
  midden van het gat (5,5) -> false      buiten het gat (1,1) -> true
  op de gatrand      (3,5) -> false      andere gatrand (7,5) -> true
=== 3b · MULTIpolygon waarvan het tweede vlak het gat vult ===
  (5,5) -> true   (correct)

=== 4 · RD (EPSG:28992) tegen WGS84 (EPSG:4326) ===
  Amsterdam WGS84 (4.90,52.37) in WGS84-vlak  : true
  Amsterdam RD (121000,487000) in WGS84-vlak  : false   <- valt eruit, zonder melding
  Amsterdam WGS84 (4.90,52.37) in RD-vlak     : false
  Amsterdam RD (121000,487000) in RD-vlak     : true    <- zelfde code, ander stelsel, OK bevonden
  ASSENOMKERING (52.37,4.90) in WGS84-vlak    : false

=== 5 · ontaarde invoer ===
  ring niet gesloten         -> vlakken=1 bbox=[0,0,10,10]          inVlak(5,5)=true
  ring met 2 punten          -> vlakken=1 bbox=[0,0,10,10]          inVlak(5,5)=false
  lege ring                  -> vlakken=1 bbox=[null,null,null,null] inVlak(5,5)=false
  lege coordinates           -> THROW ring is not iterable
  coordinaat met NaN         -> vlakken=1 bbox=[0,0,10,10]          inVlak(5,5)=FALSE
  coordinaat met null        -> vlakken=1 bbox=[0,0,10,10]          inVlak(5,5)=FALSE
  coordinaat als string      -> vlakken=1 bbox=["0","0","10","10"]  inVlak(5,5)=true
  3D-coordinaten (x,y,z)     -> vlakken=1 bbox=[0,0,10,10]          inVlak(5,5)=true
  GeometryCollection         -> THROW Cannot read properties of undefined (reading '0')
  LineString                 -> THROW .for is not iterable
  Point                      -> THROW ring is not iterable
```

Geen CRS- of bereikcontrole te vinden:

```
$ grep -rn "EPSG|28992|4326|srsName" scripts/seo/lib/geometrie.mjs scripts/seo/haal-netbeheerder.mjs
scripts/seo/haal-netbeheerder.mjs:48:  '&outputFormat=application/json&srsName=EPSG:4326';
scripts/seo/haal-netbeheerder.mjs:53:  '&outputFormat=application/json&srsName=EPSG:4326';
scripts/seo/lib/geometrie.mjs:6:   MultiPolygon in graden (EPSG:4326).
```

Geen enkele toets raakt de module:

```
$ grep -rln "geometrie.mjs|inVlak|rasterpunten|bereidVoor" --include="*.mjs" scripts/
scripts/seo/haal-netbeheerder.mjs
scripts/seo/lib/geometrie.mjs
$ ls scripts/seo/test/ scripts/*/test/ | grep -i "geo|vlak|raster"
GEEN enkel toetsbestand met geo/vlak/raster in de naam onder scripts/*/test/
```

### 12 · Bedrijventerreinen

```
$ node -e "… ibis-kenmerken.json …"
features_in_bron 3744   features_ontvangen 3744
overgeslagen_zonder_rin 0
overgeslagen_zonder_gemeentesleutel 88
overgeslagen_buiten_register 10
terreinen_in_register 3646     gemeenten_met_terrein 338
peiljaren {"2022":311,"2024":3335}
attributen_in_de_bron 56   attributen_opgevraagd 37
geometrie null
geometrie_waarom "niet opgevraagd. Het attribuut heet `the_geom` … gemeten met DescribeFeatureType
  op 3 december 2026: gml:MultiSurfacePropertyType, EPSG:28992 … over 3.744 features minstens
  ongeveer 7,0 MB."

$ node <tmp>/ibis.mjs
gemeenten zonder entry: [ '0277 Rozendaal','0377 Bloemendaal','0417 Laren','1992 Voorne aan Zee' ]
totaal rijen in per_gemeente: 3646 (bestand meldt terreinen_in_register = 3646)
unieke RIN-nummers: 3646     RIN dat meer dan een rij heeft: 0
rijen met meer dan een gem_code in het veld gem_codes: 0
som ha_bruto per peiljaar: 2024: 95094 ha  2022: 9344 ha
som ha_bruto over ALLE rijen: 104438 ha

$ node <tmp>/bt.mjs
samenvatting: {"ok":true,"soort":"KENMERKEN","terreinen":3646,"gemeenten":338,
  "peiljaren":{"2022":311,"2024":3335},"rin_botsingen":0,"mist_attributen":[], …}

--- gemeentecode "0014" ---  terreinen 31, ok=true
--- gemeentecode "0417" ---  terreinen 0
  waarom: "het register draagt geen bedrijventerrein voor dit gebied. Gemeten staan 4 van de 342
           gemeenten in data/geo/gemeenten.json zonder terrein in IBIS; dat is geen ontbrekende
           meting maar een gemeente zonder terrein."
--- gemeentecode "9999" ---  ok=true, aantal=0, ZELFDE waarom
--- gemeentecode "GM0014" -- ok=true, aantal=0, ZELFDE waarom
--- gemeentecode null ----- gemeentecode wordt "0000", ok=true, aantal=0, ZELFDE waarom
```

### 13 · De toetsen van mijn gebied (volledige suite NIET gedraaid)

```
$ node --test scripts/seo/test/adresmatch.test.mjs
ℹ tests 19  ℹ pass 19  ℹ fail 0

$ node --test scripts/rapport/test/netbeheerder-intelligence.test.mjs
ℹ tests 70  ℹ pass 70  ℹ fail 0

$ node --test scripts/rapport/test/toerekening.test.mjs
ℹ tests 62  ℹ pass 62  ℹ fail 0

$ for f in scripts/rapport/bedrijventerreinen/test/*.test.mjs; do node --test "$f"; done
scripts/rapport/bedrijventerreinen/test/contract.test.mjs       pass 22  fail 0
scripts/rapport/bedrijventerreinen/test/gebiedsprofiel.test.mjs pass 12  fail 0
scripts/rapport/bedrijventerreinen/test/index.test.mjs          pass 40  fail 0
```

Wat de adresmatch-poort WEL dekt, letterlijk uit het bestand
(`scripts/seo/test/adresmatch.test.mjs:208-236`): de klasse "plaats komt niet in de treffer voor".
Zes gevallen, alle over een GEMEENTEGRENS. Geen enkel geval over postcode, ontbrekend huisnummer of
huisnummertoevoeging binnen één gemeente.

---

## Bevindingen

### G-01 · KRITIEK · `scripts/seo/lib/adresmatch.mjs:168` (+ `scripts/rapport/bronnen.mjs:390-393`, `api/rapport/adres.js:81`) — GECONFIRMEERD

Een postcode zonder huisnummer levert EXACT op één stil gekozen verblijfsobject.

De bescherming tegen "één gemeente, meerdere adressen" staat achter een hek dat alleen opengaat als
er een huisnummer is gevraagd:

```js
if (gevraagdNr && passend.length > 1) {   // adresmatch.mjs:168
```

Zonder huisnummer vallen vier verschillende adressen door naar de EXACT-tak op regel 180 en wordt
`passend[0]` als `treffer` teruggegeven. In `bronnen.adres()` telt `zelfdeNummer` (regel 390) alleen
docs met hetzélfde huisnummer — dat is er precies één — dus `kwaliteit` wordt `'A'` (regel 393), en
`api/rapport/adres.js:81` zet `'A'` om in `UITKOMST.EXACT` zonder kandidatenlijst.

**Faalscenario, gemeten.** `POST /api/public/site/adres` met `{"query":"1012AB Amsterdam"}`, waar de
Locatieserver vier adressen op die postcode teruggeeft (Damstraat 1, 3, 5 en 7):

```
UITKOMST : EXACT
TREFFER  : Damstraat 1, 1012AB Amsterdam  (vbo 0363010000000001)
waarom   : één passende treffer in gemeente Amsterdam (de geocoder meldde 4 treffers in totaal; 4 beoordeeld)
```

Identiek met alleen `{"query":"1012AB"}`. De voorkant krijgt geen kandidaten en geen voorbehoud; het
rapport gaat over het pand van Damstraat 1. Dit is precies de regel die de kop van adres.js belooft
("bij AMBIGU kiest de SERVER niet", regel 16-18) en de regel die adresmatch.mjs:34-36 als DE REGEL
opschrijft.

### G-02 · KRITIEK · `api/rapport/adres.js:170-186` (bereikbaar via `api/rapport/index.js:167`) — GECONFIRMEERD

De bevestigingsstap bevestigt élk 16-cijferig BAG-id zodra `query` ontbreekt of leeg is.

```js
const gevraagd = query ? ontleedAdres(…) : { straat, plaats: plaats || gemeente };  // :170
const gevraagdePlaats = normaliseer(gevraagd.plaats || gevraagd.gemeente || '');    // :172
const gevraagdeStraat = normaliseer(gevraagd.straat || '');                         // :173
if (gevraagdePlaats && objectPlaats && …)                                           // :179
if (gevraagdeStraat && objectStraat && …)                                           // :182
```

Beide bezwaren hangen aan `gevraagdePlaats &&` respectievelijk `gevraagdeStraat &&`. Zonder vraag
zijn die leeg, `bezwaren` blijft leeg, en de functie valt door naar `uitkomst: EXACT,
bevestigd: true`. Het commentaar twee regels hoger zegt het omgekeerde: *"Zonder vraag is er niets
om tegen te toetsen, en dan is de bevestiging geen bevestiging maar een aanname."*

**Faalscenario, gemeten.** `POST /api/public/site/adres` met
`{"bevestig":{"vbo_id":"0518010000009999"}}` — geen `query`, geen `straat`, geen `plaats`:

```
UITKOMST : EXACT  bevestigd=true
treffer  : straat="Catsheuvel" nr="52" pc=2517KA plaats='s-Gravenhage doel=woonfunctie m2=4000
waarom   : de keuze is bij de Basisregistratie geverifieerd
```

Hetzelfde met `"query":""`. De aanroeper krijgt adresregel, postcode, woonplaats, pand_id,
gebruiksdoel en oppervlakte van een willekeurig verblijfsobject in Nederland, mét het label
"geverifieerd". De route in `api/rapport/index.js:164-172` legt geen tempogrens en geen extra eis op,
dus dit is ook een enumeratie-ingang over de hele BAG.

### G-03 · HOOG · `scripts/rapport/bronnen.mjs:353-357` en `api/rapport/adres.js:179-184` — GECONFIRMEERD

De huisnummertoevoeging wordt wél in de zoekvraag gezet en nooit tegen de treffer getoetst.

`bronnen.adres()` bouwt de vraag met toevoeging (`const delen = [straat, huisnummer, toevoeging,
postcode, plaats || gemeente]`, regel 330) maar geeft hem niet mee aan de beoordeling:

```js
const oordeel = beoordeelTreffer(
  { plaats: plaats || gemeente || '', straat, huisnummer },   // bronnen.mjs:354 — geen toevoeging
  docs, { numFound: … });
```

`beoordeelTreffer()` heeft geen toevoegingsparameter (adresmatch.mjs:101). `bevestig()` toetst alleen
plaats en straat.

**Faalscenario, gemeten.** `{"query":"Kerkstraat 14-T001 Amsterdam"}` terwijl de bron alleen
Kerkstraat 14 kent:

```
bron-URL : q=Kerkstraat 14 T001 Amsterdam
UITKOMST : EXACT
TREFFER  : Kerkstraat 14, 1017GB Amsterdam  (vbo 0363010000000014)
```

Idem `{"query":"Hazenweg 61A Amsterdam"}` → EXACT op Hazenweg 61. `-T001` is juist de BAG-vorm voor
een eenheid in een complex: iemand die naar unit T001 vraagt krijgt de rapportage op het
basisobject, met klasse A en zonder voorbehoud. Dezelfde gang keert terug in `bevestig()` (proef H:
vraag 61A, object 61 → `bevestigd=true`).

### G-04 · HOOG · `scripts/rapport/bronnen.mjs:353-357`, `api/rapport/adres.js:179-184` — GECONFIRMEERD

De postcode wordt nergens tegen de treffer getoetst — in de hele keten niet.

De postcode gaat mee in de zoekreeks (bronnen.mjs:331) en staat in `fl=` (regel 341), maar komt in
geen enkele vergelijking voor: niet in `beoordeelTreffer()`, niet in `zelfdeNummer` als
discriminator tegenover de vraag, niet in `bevestig()`. De postcode is het betrouwbaarste
onderscheidende veld in een Nederlands adres en wordt genegeerd.

**Faalscenario, gemeten.** `{"query":"Damstraat 5 9999ZZ Amsterdam"}` (9999ZZ bestaat niet):

```
UITKOMST : EXACT
TREFFER  : Damstraat 5, 1012AB Amsterdam  (vbo 0363010000000005)
```

En in de bevestigingsstap (proef G): gevraagd `Damstraat 5 1012AB Amsterdam`, het BAG-object is
`Damstraat 5, 9999ZZ Amsterdam` → `EXACT bevestigd=true`. Een verkeerd ingetypte postcode wordt
stil weggegooid in plaats van de vraag te laten mislukken; op een straat die in twee gemeenten of
twee postcodegebieden voorkomt levert dat het verkeerde pand zonder waarschuwing.

### G-05 · HOOG · `scripts/rapport/bedrijventerreinen/index.mjs:942-951` — GECONFIRMEERD

Een niet-bestaande gemeentecode krijgt een POSITIEVE uitspraak: "geen ontbrekende meting maar een
gemeente zonder terrein".

```js
export function terreinmetingen(rijen, { peildatum = null } = {}) {
  const lijst = Array.isArray(rijen) ? rijen : [];
  if (!lijst.length) {
    return { aantal: 0,
      waarom: 'het register draagt geen bedrijventerrein voor dit gebied. Gemeten staan 4 van de 342 '
        + 'gemeenten in data/geo/gemeenten.json zonder terrein in IBIS; dat is geen ontbrekende '
        + 'meting maar een gemeente zonder terrein.' };
```

Er staat geen controle of de meegegeven code een bestaande gemeente is. De lege lijst van een
onbekende code is niet te onderscheiden van de lege lijst van Rozendaal.

**Faalscenario, gemeten.** `verrijkGemeente('9999', {register, netbeheerder})` →
`{ok: true, aantal: 0, waarom: "… dat is geen ontbrekende meting maar een gemeente zonder
terrein."}`. Idem voor `'GM0014'` (de BAG-vorm van Groningen, dat 31 terreinen heeft) en voor `null`
(wordt stil `'0000'`). Een typefout of een verkeerd formaat levert dus een bewering over een gemeente
die niet bestaat, mét `ok: true`.

Daar komt bij dat die bewering ook voor de 4 echte gemeenten niet uit het register te verifiëren is:
`overgeslagen_zonder_gemeentesleutel = 88` van 3.744 features zijn uit de bron verwijderd en niet
bewaard, dus of een van die 88 in Rozendaal, Bloemendaal, Laren of Voorne aan Zee ligt is uit dit
bestand niet vast te stellen. Dat deel is VERMOEDEN.

### G-06 · HOOG · `scripts/seo/lib/geometrie.mjs` (heel bestand) — GECONFIRMEERD

De module die de netbeheerder van alle 342 gemeenten bepaalt heeft geen eigen toets en geen
coördinaatstelselcontrole.

`grep -rln` over `scripts/` geeft twee treffers op `inVlak|rasterpunten|bereidVoor`: het bestand
zelf en `haal-netbeheerder.mjs`. Er bestaat geen `geometrie.test.mjs`. De enige aanroeper is een
netwerkscript dat in een poort niet meedraait. Via `netbeheerderVoor()` →
`mag_als_de_netbeheerder_worden_genoemd` hangt elke uitspraak "uw netbeheerder is X" in elke
rapportage aan ongetoetste code.

Daar bovenop: noch `geometrie.mjs` noch `haal-netbeheerder.mjs` controleert dat de binnengekomen
coördinaten in graden staan. Beide WFS-aanroepen vragen `srsName=EPSG:4326` (regels 48 en 53) en
daar stopt het.

**Faalscenario, gemeten.** `inVlak(121000, 487000, <NL-vlak in graden>)` geeft `false` zonder enige
melding — RD-coördinaten voor Amsterdam in een WGS84-vlak. Omgekeerd geeft
`inVlak(121000, 487000, <NL-vlak in RD>)` `true`: identieke code, ander stelsel, geen klacht. Ook
een assenomkering (`inVlak(52.37, 4.90, <WGS84-vlak>)`) geeft stil `false`. Levert één van de twee
lagen ooit RD of lat/lon-omgekeerd, dan valt elk steekproefpunt buiten elk netbeheergebied en gaat
de gemeente via `if (totaal === 0) { zonderPunten += 1; continue; }`
(haal-netbeheerder.mjs:108) stil uit het register — zie G-07.

### G-07 · MIDDEL · `scripts/seo/haal-netbeheerder.mjs:93, 97, 108, 179-180` — GECONFIRMEERD

De generator van het netbeheerderregister heeft geen poort: alles wat wegvalt, valt weg met een
`console.log` en exitcode 0.

```js
if (!codes.has(code)) { buitenRegister.push(statcode); continue; }   // :93
if (!punten.length)   { zonderPunten  += 1;            continue; }   // :97
if (totaal === 0)     { zonderPunten  += 1;            continue; }   // :108
…
if (zonderPunten)        console.log(`zonder steekproef: ${zonderPunten}`);   // :179
if (buitenRegister.length) console.log(`buiten register : …`);                // :180
```

Daarna wordt `netbeheerders.json` onvoorwaardelijk geschreven met `gemeenten_bepaald:
Object.keys(perGemeente).length`. Er is geen assertie dat dat getal 342 is.

**Faalscenario.** Levert de CBS-laag na een herindeling per 1 januari codes die niet in
`data/geo/gemeenten.json` staan, of levert één van de twee lagen een ander stelsel (G-06), dan
schrijft het script een register met bijvoorbeeld `gemeenten_bepaald: 180` en eindigt het met
exitcode 0. Downstream valt dat DICHT (`netbeheerder()` geeft ONBEKEND met reden — gemeten in
meting 4), dus er wordt niets verzonnen, maar het gat wordt pas zichtbaar als iemand het getal
leest. VERMOEDEN voor het herindelingsdeel: ik heb het niet met een gewijzigde bron gedraaid, want
dat vraagt netwerk.

### G-08 · MIDDEL · `scripts/seo/haal-netbeheerder.mjs:103, 107` en `scripts/rapport/bronnen.mjs:752-757` — GECONFIRMEERD

Steekproefpunten die in GEEN netbeheergebied vallen worden uit de noemer gehaald, waarna een gebied
met een gat als EENDUIDIG 100 % wordt gepresenteerd.

```js
if (!hit) { buitenAlles += 1; continue; }                       // :103 — niet in de telling
…
const totaal = [...telling.values()].reduce((a, b) => a + b, 0); // :107 — noemer zonder buitenAlles
```

`buitenAlles` landt wel in het bestand (`punten_buiten_elk_gebied`) maar speelt geen rol in
`zekerheid` (regel 125), en `netbeheerder()` in bronnen.mjs:752 geeft het veld niet door.

**Faalscenario, gemeten.** Haarlemmermeer (0394): `punten_buiten_elk_gebied: 7`, noemer 67, dus
7 van de 74 bemonsterde punten (9,5 %) liggen in geen enkel netbeheergebied. Het register noteert
`zekerheid: "EENDUIDIG", aandeel_grootste: 100`. `netbeheerderVoor('0394')` geeft:

```
{"netbeheerder":"Liander","zekerheid":"EENDUIDIG","aandeel":100,"mag":true,
 "draagt_punten_buiten_elk_gebied":false,"draagt_steekproefpunten":false,
 "velden_in_waarde":["netbeheerder","zekerheid","aandeel_grootste","verdeling","alternatieven"]}
```

Een rapport over een pand in Haarlemmermeer zegt dus "uw netbeheerder is Liander — alle
steekproefpunten bij één netbeheerder", terwijl bijna een tiende van het bemonsterde gebied niet
gemeten is. Tubbergen (0183) heeft hetzelfde met 1 punt.

### G-09 · MIDDEL · `scripts/seo/haal-netbeheerder.mjs:125` — GECONFIRMEERD

De drempel die beslist of een netbeheerder genoemd mag worden, valt binnen één rasterpunt van een
12×12-raster.

```js
const zekerheid = zeker ? 'EENDUIDIG' : gesorteerd[0].aandeel >= 90 ? 'OVERWEGEND' : 'VERDEELD';
```

`rasterpunten()` (geometrie.mjs:63-85) stopt zodra er 40 punten binnen liggen, dus de lus
`for (let n = 12; …; n *= 2)` draait voor 337 van de 342 gemeenten precies één keer. Gemeten:
`raster-verdeling over 342 gemeenten: 12x12: 337  24x24: 5`, met 43 tot 147 punten per gemeente.

**Faalscenario, gemeten.** Laren (0417): `aandeel_grootste: 90`, `steekproefpunten: 70`. Eén
rasterpunt is 1,43 %. 63/70 = 90,0 % → OVERWEGEND → `mag_als_de_netbeheerder_worden_genoemd: true`.
62/70 = 88,6 % → VERDEELD → `mag: false, sleutel: null`. De zin "uw netbeheerder is Liander" voor
Laren hangt dus aan één punt van een 12×12-raster. Ter vergelijking, gemeten in hetzelfde register:
Veenendaal (0345) 89,4 % → VERDEELD, `mag: false`; Midden-Delfland (1842) 89,3 % → VERDEELD. Het
verschil tussen "wij noemen uw netbeheerder" en "wij noemen er geen" is 0,6 procentpunt, minder dan
één steekproefpunt.

### G-10 · MIDDEL · `scripts/rapport/kansen/signalen.mjs:132` — GECONFIRMEERD

Een ONTBREKENDE toerekening leest hier als toestemming.

```js
const mag = feiten.toerekening ? feiten.toerekening.dak.magToerekenen : true;
```

De poort in `engine.mjs:159` doet het omgekeerde en is daar expliciet als regel opgeschreven
(*"Geen toerekening is geen toestemming. Een ontbrekend object mag nooit …"*). Dezelfde vorm staat
in `module-samenvatting.mjs:53` (`if (feiten.toerekening && !…magToerekenen) return null;`) en
`:229` — ontbreekt `feiten.toerekening`, dan is de voorwaarde onwaar en wordt er gewoon
dóórgerekend.

**Faalscenario.** `signalenVoor(feiten)` met een `feiten` zonder `toerekening` zet het daksignaal op
sleutel `'dakoppervlak'` met de tekst `"<n> m² dakoppervlak"` in plaats van op
`'dakoppervlak_gebouw'` met `"… op het GEBOUW, niet toe te rekenen aan dit object"` — dus het dak
van een complex als dak van de aanvrager. In de huidige productiegang zet `stelSamen()`
(engine.mjs:610) `feiten.toerekening` altijd, dus de tak is daar niet bereikbaar; dat deel is
VERMOEDEN. Het punt is dat de regel in drie van de vier lezers de verkeerde kant op faalt, en dat
elke nieuwe aanroeper van `signalen`/`module-samenvatting` buiten `stelSamen()` hem meteen raakt.

### G-11 · MIDDEL · `scripts/seo/lib/geometrie.mjs:35-43` — GECONFIRMEERD

Een zelfsnijdende ring geeft stil een halve uitkomst. Er is geen geldigheidscontrole en geen melding.

**Faalscenario, gemeten.** Ring `[[0,0],[10,10],[10,0],[0,10],[0,0]]` (een vlinder over het hele
vierkant):

```
(5,2) -> false   (5,8) -> false   (2,5) -> true   (8,5) -> true   (5,5) -> true
bbox: [0,0,10,10]
```

Twee van de vijf proefpunten in de bbox vallen "buiten" een vlak dat die punten visueel dekt. Een
gepubliceerd MultiPolygon van een netbeheergebied met een zelfsnijding verliest zo stil een deel van
zijn oppervlak; het resultaat is een plausibel percentage dat te laag is, en dat kan een gemeente
over de 90 %-grens van G-09 duwen. Dat de echte mijnaansluiting-laag zelfsnijdingen bevat heb ik
niet gemeten (geen netwerk) — dat deel is VERMOEDEN.

### G-12 · MIDDEL · `scripts/seo/lib/geometrie.mjs:23-32, 35-43` — GECONFIRMEERD

Eén kapotte coördinaat zet een punt stil buiten het vlak; stringcoördinaten geven een lexicografisch
vergeleken bbox.

**Faalscenario, gemeten.**
- `{type:'Polygon',coordinates:[[[0,0],[NaN,0],[10,10],[0,10],[0,0]]]}` → `bbox=[0,0,10,10]`
  (NaN valt uit alle vergelijkingen weg) en `inVlak(5,5)` = **false**, terwijl het onbeschadigde
  vierkant `true` geeft. Idem met `null` in plaats van `NaN`. Geen melding.
- Stringcoördinaten → `bbox=["0","0","10","10"]`. `bbox()` vergelijkt met `<` en `>` op strings, dus
  bijvoorbeeld `"10" < "9"` is waar; bij een ring met meercijferige stringwaarden levert dat een
  verkeerde bbox en daarmee een verkeerd voorfilter in `inVlak` (regel 49).
- `GeometryCollection`, `LineString` en `Point` werpen een kale TypeError
  (`"Cannot read properties of undefined (reading '0')"`, `".for is not iterable"`,
  `"ring is not iterable"`) in plaats van een uitspraak over de invoer. Dat faalt luid en is daarmee
  het minst erge, maar de melding helpt niemand.

### G-13 · MIDDEL · `scripts/seo/lib/adresmatch.mjs:50-52` — GECONFIRMEERD

`huisnummers()` leest de cijfers van een postcode als huisnummer.

```js
return [...String(s || '').matchAll(/\b(\d{1,5})(?:\s*[-\/]?\s*[a-zA-Z]{0,2}\d{0,4})?\b/g)].map((m) => m[1]);
```

De optionele staart `[a-zA-Z]{0,2}\d{0,4}` slikt de twee letters van een postcode, dus `"1012AB"`
matcht als huisnummer `1012`. Gemeten:

```
"Hazenweg 61, 1098 AA Amsterdam" -> ["61","1098"]
"Damstraat 5, 1012AB Amsterdam"  -> ["5","1012"]
"Spui 70, 2511BT 's-Gravenhage"  -> ["70","2511"]
```

Dat is precies de val die `ontleedAdres()` in `scripts/rapport/cli.mjs:427-435` wél afdekt ("Doe je
dat niet eerst, dan leest de huisnummerregex de vier cijfers van de postcode als huisnummer") en
die hier open staat.

**Faalscenario, gemeten.** `{"query":"Damstraat 1012 Amsterdam"}`, bron kent alleen Damstraat 5 op
postcode 1012AB:

```
UITKOMST : EXACT
TREFFER  : Damstraat 5, 1012AB Amsterdam  (vbo 0363010000000005)
```

De huisnummercontrole op adresmatch.mjs:137 — de controle die er juist is om te voorkomen dat
nummer 61 een treffer op nummer 3 oplevert — wordt door de postcode van de treffer tevredengesteld.
Ook relevant voor samengestelde toevoegingen: `huisnummers("Kerkstraat 14-T001 Utrecht")` geeft
`["14"]`, dus `-T001` verdwijnt uit de controle (zie G-03).

### G-14 · LAAG · `scripts/rapport/toerekening.mjs:80-84` — GECONFIRMEERD

`getalOf()` laat een boolean door als het getal 1, waarmee het dak van een complex aan één eenheid
wordt toegerekend.

```js
function getalOf(x) {
  if (x === null || x === undefined || x === '') return null;
  const n = Number(x);
  return Number.isFinite(n) ? n : null;     // Number(true) === 1
}
```

Het commentaar erboven zegt uitdrukkelijk *"alleen een eindig getal vertrouwen"* omdat een leeg veld
anders "één verblijfsobject" zou betekenen. `Number(true)` is 1 en `Number([1])` is 1.

**Faalscenario, gemeten.** `bepaalToerekening({pand: {status:'GEMETEN', waarde:{identificatie:'…',
aantal_verblijfsobjecten: true}}, verblijfsobject: …, vastgoedtype:'appartement',
rol:'eigenaar_bewoner'})` → `dak.magToerekenen = TRUE`, `aantal_verblijfsobjecten = 1`. Alle andere
afwijkende vormen die ik heb geprobeerd (null, `''`, `0`, `1.9`, `'48 vbo'`, ontbrekend pand, pand
met status ≠ GEMETEN, vbo dat een ander pand aanwijst, onbekend vastgoedtype, leeg argument) vallen
correct DICHT. Of de BAG-WFS ooit een boolean in dit veld levert heb ik niet gemeten — kans op
voorkomen in productie: VERMOEDEN laag. De regel staat er wel verkeerd.

### G-15 · LAAG · `scripts/rapport/cli.mjs:432-445` — GECONFIRMEERD

`ontleedAdres()` vernietigt stil het huisnummer van een buitenlands adres en van een postcode met
afwijkende schrijfwijze. Er is nergens een landcontrole.

**Faalscenario's, gemeten.**

```
"Grote Markt 1 2000 Antwerpen"   -> {"straat":"Grote Markt 1","huisnummer":"2000","plaats":"Antwerpen"}
"Rue Neuve 123 1000 Brussel"     -> {"straat":"Rue Neuve 123","huisnummer":"1000","plaats":"Brussel"}
"Meir 50, B-2000 Antwerpen"      -> {"straat":"Meir","huisnummer":"50","plaats":"B-2000 Antwerpen"}
"Damstraat 5, 1012-AB Amsterdam" -> {"straat":"Damstraat 5","huisnummer":"1012","toevoeging":"AB","plaats":"Amsterdam"}
```

De gulzige regex maakt van de Belgische viercijferige postcode het huisnummer en schuift het echte
huisnummer in de straatnaam. In de keten viel dit DICHT — `"Grote Markt 1 2000 Antwerpen"` en
`"Grand Place 22 7000 Bergen"` gaven beide GEEN — maar niet door een landcontrole: de straatcontrole
op adresmatch.mjs:133 weigert omdat `"grote markt 1"` niet als heel woord in een Nederlandse
weergavenaam staat. De weigering is dus een bijproduct. Bij `"1012-AB"` leidt dezelfde vernietiging
in combinatie met G-13 tot een EXACT op het verkeerde huisnummer.

### G-16 · LAAG · `scripts/seo/lib/adresmatch.mjs:74-79, 123-127` — GECONFIRMEERD

`heelWoord()` lekt nog over samengestelde gemeentenamen.

De docstring boven `heelWoord()` beschrijft hoe de substringfout (Ede/Heemstede, Oss/Losser) is
opgelost. Een woordgrens helpt niet als de ene naam als heel woord in de andere zit. Ik heb alle
342 × 341 paren uit `data/geo/gemeenten.json` geënumereerd:

```
heelWoord-paren (vraagnaam is heel woord in treffernaam): 1
  "Groningen" (0014, Groningen, Enexis) matcht "Midden-Groningen" (1952, Groningen, Enexis)
--- einde-tot-einde bewijs ---
  vraag plaats="Groningen" -> EXACT op Midden-Groningen 1952
```

**Faalscenario, gemeten.** `beoordeelTreffer({plaats:'Groningen'}, [{weergavenaam:'Dorpsstraat 1,
1234AB Midden-Groningen', gemeentecode:'1952', gemeentenaam:'Midden-Groningen'}])` → `EXACT` op
gemeentecode 1952, terwijl 0014 is gevraagd. Andere gemeente, ander gebiedsprofiel, andere
initiatieven. Beide gemeenten hebben hier Enexis, dus de netbeheerder blijft toevallig goed; dat is
geen bescherming. In de praktijk levert de Locatieserver op "Groningen" vermoedelijk ook treffers in
0014, waarmee de uitkomst AMBIGU wordt — dat deel is VERMOEDEN, want ik heb geen netwerk gebruikt.
De plaatscontrole leunt verder op `straatdeel()` als er geen straat is gegeven
(adresmatch.mjs:107), waardoor `gevraagdeStraat` bij een postcodevraag gelijk wordt aan de
plaatsnaam en de straatcontrole op regel 133 de plaatscontrole dubbel uitvoert in plaats van iets
nieuws te toetsen.

### G-17 · LAAG · `scripts/seo/test/adresmatch.test.mjs:208-236` — GECONFIRMEERD

De poort die "EINDREGEL: geen enkel geval levert stil een verkeerde gemeente op" heet, dekt
uitsluitend de gemeentegrens.

De zes gevallen in die test gaan alle over een plaats die niet in de treffer voorkomt. De klasse die
in G-01, G-03, G-04 en G-13 faalt — een verkeerd ADRES binnen de JUISTE gemeente — komt in de
19 tests niet voor. Er is geen enkele test met een vraag zonder huisnummer, geen enkele met een
huisnummertoevoeging en geen enkele met een postcode. De titel van de test is daardoor letterlijk
waar en de module-docstring (adresmatch.mjs:34-36, *"Een vraag die niet eenduidig op te lossen is,
krijgt geen antwoord"*) niet.

### Wat ik heb geprobeerd te breken en NIET heb kunnen breken

Deze staan hier omdat ze gemeten zijn en standhielden:

- **Onbekende, vervallen en verkeerd geformatteerde gemeentecodes vallen DICHT.** `9999`, `0063`
  (Rijnwaarden, vervallen), `0196` (Rijnwoude, vervallen), `GM0014`, `abcd`, `00014`, `0014.0`,
  `''`, `null` en `undefined` geven allemaal `status: ONBEKEND`, `sleutel: null`,
  `mag_als_de_netbeheerder_worden_genoemd: false` met de reden erbij. Geen verzonnen netbeheerder.
- **Gemeente met twee netbeheerders.** De 10 VERDEELD-gemeenten geven `sleutel: null`, `mag: false`
  en een `waarom_niet_genoemd`. Gemeten op 1696 Wijdemeren (53,5 %), 0345 Veenendaal (89,4 %),
  1842 Midden-Delfland (89,3 %). De drempel zelf is wel broos — zie G-09.
- **Registerdekking.** 342 van 342 gemeenten hebben een netbeheerder; geen registersleutel zonder
  bestaande gemeente; alle zes labels uit het bewijsregister hebben een sleutel in
  `transportvormen.json` (`TenneT` met opzet niet).
- **De toerekening van een dak.** Een appartement in een pand met 48 verblijfsobjecten, met
  `aantal = null`, `''`, `0`, `1.9` of `'48 vbo'`, zonder pand, met een pand met status ≠ GEMETEN,
  of met een vbo dat een ánder pand aanwijst: in alle gevallen `dak.magToerekenen: false` met een
  reden. Een onbekend vastgoedtype en een leeg argument idem. Alleen de booleanvorm faalt (G-14).
- **Een onzinadres.** `"Dit Adres Bestaat Niet 999 Nergenshuizen"` → `GEEN`, met de afgewezen
  treffer erbij.
- **Een adres in België.** `GEEN` in de hele keten (maar om de verkeerde reden — zie G-15).
- **Een postcode met kleine letters of zonder spatie.** `1012ab`, `1012 AB` en `1012AB` leveren alle
  drie `postcode: "1012AB"`. Correct.
- **Een punt precies op een grens.** De linker- en onderrand horen erbij, de rechter- en bovenrand
  niet. Dat is een consistente half-open regel; twee aangrenzende vlakken claimen een grenspunt dus
  niet samen en niet geen van beide. Zelfde gedrag op de rand van een gat.
- **Een gat in een MultiPolygon.** Correct afgetrokken, en een tweede vlak dat het gat vult geeft
  weer `true`.
- **De 342 gebiedsprofielen.** Zelf nageteld: 342 bestanden, 342 index-regels, nul onleesbaar, nul
  verschil tussen index en schijf, één identieke sleutelset over alle 342. Geen profiel met een lege
  of ontbrekende kern: alle 342 dragen `panden_totaal`, `bouwjaar_klassen`, `zon_geinstalleerd_kwp`
  en `zon_installaties` gevuld, en de 5 vervallen velden dragen elk een gemeten reden en
  `waarde: null`. De index publiceert `velden_gevuld`/`velden_vervallen` per profiel, dus het
  dekkingsgetal 342 is niet los van de veldendekking te lezen. Dit is de netste laag van het gebied.
- **Dubbeltelling in de bedrijventerreinen.** 3.646 rijen, 3.646 unieke RIN-nummers, nul RIN onder
  twee gemeenten, nul rij met meer dan één `gem_code`. De sommen kloppen:
  3.744 − 88 − 10 = 3.646.

---

## Wat ik niet heb kunnen meten

1. **Het echte gedrag van de PDOK Locatieserver en de BAG-WFS.** De opdracht verbiedt verzoeken aan
   externe geodiensten. Alle ketenproeven (meting 8 en 9) lopen via de testhaak
   `_zetHaalVoorTests()` met trefferlijsten die ik zelf heb gevormd naar de `fl=`-lijst in
   bronnen.mjs:341 en de veldnamen in `adresUitBag()`. De codepaden en hun uitkomsten zijn daarmee
   GECONFIRMEERD; of de echte bron voor `"1012AB Amsterdam"` precies vier adressen van één straat
   teruggeeft, is niet gemeten. Geeft hij adressen uit twee gemeenten, dan wordt G-01 AMBIGU in
   plaats van EXACT; geeft hij meerdere straten uit één gemeente, dan blijft G-01 EXACT.
2. **Of de gepubliceerde netbeheergebieden werkelijk zelfsnijdingen of gaten bevatten.** Dat vraagt
   het ophalen van de mijnaansluiting-WFS (G-11, G-08). Het gat in Haarlemmermeer is wél gemeten,
   maar uit het register (`punten_buiten_elk_gebied: 7`), niet uit de geometrie zelf.
3. **Of een stelselverwisseling of assenomkering in de echte bron voorkomt.** Het ontbreken van de
   controle is gemeten; het optreden van de fout niet (G-06, G-07). Idem voor een herindeling: ik heb
   `haal-netbeheerder.mjs` niet met een gewijzigde CBS-indeling gedraaid, want dat vraagt netwerk.
4. **Of `signalen`/`module-samenvatting` in productie ooit `feiten` zonder `toerekening` zien.**
   `stelSamen()` (engine.mjs:610) zet het veld altijd, dus de fail-open tak in G-10 is langs die weg
   niet bereikbaar. Of er een andere ingang bestaat heb ik niet uitgeput; ik heb alleen de aanroepers
   binnen `scripts/` en `api/` bekeken.
5. **Waar de 88 IBIS-terreinen zonder gemeentesleutel liggen.** `ibis-kenmerken.json` bewaart alleen
   het aantal, niet de records. De bewering "4 van de 342 gemeenten hebben geen terrein" is daarom
   uit het register zelf niet te verifiëren (G-05).
6. **De negen andere §14-entiteitstypen in bedrijf.** Op schijf staat alleen
   `data/gebiedsprofielen/gemeente/` (342). Provincies (12) en bestuurlijke gebieden (342) zitten in
   `data/geo/`, bedrijventerreinen (3.646) in `data/bedrijventerreinen/`. Voor woonplaats, wijk,
   buurt, postcodegebied, netgebied, congestiegebied en vastgoedobject bestaan geen vooraf berekende
   profielen; of de profielcode die soorten aanneemt heb ik niet met echte invoer gedraaid, en of dat
   binnen scope van deze fase valt is een vraag voor de opdrachtgever, niet voor mij.
7. **De volledige suite, de mutatieproef en `.sync/`.** Per opdracht niet aangeraakt. Ik heb de
   vier toetsbestanden van mijn eigen gebied gedraaid (193 tests, 0 fail). De 13 toetsbestanden onder
   `scripts/rapport/gebiedsprofielen/test/` heb ik NIET per bestand gedraaid — `node --test <map>`
   recurseert hier niet en per-bestand draaien van 13 suites viel buiten de tijd die ik aan dit
   gebied kon besteden.
8. **Of G-02 ook via de live route te triggeren is.** Ik heb de express-router gelezen
   (`api/rapport/index.js:164-172`) en zie geen extra eis, maar ik heb geen server gestart.

---

## Eindoordeel

De defensieve kant van dit gebied is op twee plekken echt goed en op één plek alleen op papier. Het
netbeheerderregister is volledig (342/342), een onbekende, vervallen of verkeerd geformatteerde
gemeentecode valt aantoonbaar DICHT met een reden in plaats van OPEN met een verzonnen netbeheerder,
de tien VERDEELD-gemeenten weigeren correct een naam te noemen, en de 342 gebiedsprofielen zijn de
netste laag die ik heb gezien: één identieke sleutelset, nul onleesbare bestanden, nul verschil
tussen index en schijf, en vijf vervallen velden die elk met `waarde: null` plus een gemeten reden in
het profiel staan in plaats van stil in een dekkingsgetal mee te tellen. De toerekening van een dak
houdt elke vorm die ik erop afvuurde tegen, op één booleanvorm na. Daar staat tegenover dat de
belofte waar dit gebied om draait — *"een adres met meerdere treffers wordt NOOIT stil door de
server gekozen"* — in de echte keten vier keer te breken is, en dat de poort die die belofte heet te
bewaken alleen de gemeentegrens afdekt en geen van de vier gevallen aanraakt: een postcode zonder
huisnummer levert één stil gekozen verblijfsobject met klasse A, een huisnummertoevoeging wordt in de
zoekvraag gezet en nooit tegen de treffer getoetst, de postcode wordt in de hele keten met niets
vergeleken, en de bevestigingsstap die zichzelf "DE BEVEILIGINGSSTAP" noemt bevestigt elk
zestiencijferig BAG-id zodra `query` ontbreekt — precies het geval dat het commentaar twee regels
hoger "geen bevestiging maar een aanname" noemt. Daarbij hangt de uitspraak "uw netbeheerder is X"
voor Laren aan één punt van een 12×12-raster en presenteert Haarlemmermeer zich als EENDUIDIG 100 %
terwijl 9,5 % van het bemonsterde gebied in geen enkel netbeheergebied viel, en heeft de
geometriemodule onder dat alles geen eigen toets en geen enkele controle op het coördinatenstelsel.
Geen van deze zeventien bevindingen vraagt een architectuurwijziging — ze vragen dat de velden die al
in de keten zitten (postcode, toevoeging) ook in de vergelijking worden gezet, dat `gevraagdNr &&`
van regel 168 verdwijnt, dat `bevestig()` een vraag EIST in plaats van haar optioneel te laten, en
dat `geometrie.mjs` een toetsbestand krijgt.

EINDOORDEEL GEOGRAFISCHE VERWERKING = BEVINDINGEN (17)
