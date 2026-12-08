# Review 11 — FINANCIËLE BEREKENINGEN

Onafhankelijke review van de rekenkern. Gebied: `scripts/rapport/financieel.mjs`,
`scripts/rapport/financieel/`, `scripts/rapport/businesscase.mjs`.
Opdracht §66: actief proberen de implementatie te laten falen.

BASE SHA = `c5131223103ef2c9101e8638cb7a79bea5f4ca17` (`git status --porcelain` leeg bij aanvang)
Peildatum van alle metingen: **2026-12-03**. Alles READ-ONLY; elke mutatie is op een
in-memory kopie van het register gedaan, nooit op schijf.

---

## Wat ik heb gemeten

### 1 · De eigen toetsen van het gebied

```
$ node --test "scripts/rapport/financieel/test/*.test.mjs"
ℹ tests 200
ℹ suites 33
ℹ pass 200
ℹ fail 0
ℹ duration_ms 165.870125

$ node --test scripts/rapport/test/financieel.test.mjs scripts/rapport/test/businesscase.test.mjs
ℹ tests 114
ℹ suites 14
ℹ pass 114
ℹ fail 0
ℹ duration_ms 78.293542
```

314 toetsen groen. Elke bevinding hieronder is dus een gat in de toetsing, niet een rode poort.

### 2 · De prijslaag, geïnventariseerd

```
$ node -e "… data/prijzen/prijsstaffels.json …"
versie: prijsregister-0.1.0
wortelvelden: [ 'versie', 'opgesteld', 'toelichting', 'groepen', 'posten' ]
aantal posten: 32
{ 'ONTBREEKT/PUBLIEK': 10, 'ONTBREEKT/INTERN': 6, 'GOEDGEKEURD/PUBLIEK': 16 }
```

De 16 GOEDGEKEURDE posten zijn alle SPRILA, alle met `geldig_van 2026-11-29` en
`geldig_tot 2026-12-18`, versie `sprila-2026-11`. Alle 10 publieke ONTBREEKT-posten
dragen `waarde: null` — er is géén post waar een bedrag naast ONTBREEKT staat.
Er is geen wortelveld `goedkeuring`, dus `beoordeelPrijsversie()` geeft CONCEPT en
`rekenMetGoedkeuring()` levert nul bedragen. Dat is juist en blijft staan.

### 3 · Handmatige narekening van de basisketen (proef A)

Eigen proefregister in het geheugen, prijzen door mij gekozen (géén registerbedragen):
pv €620/kWp, onderhoud €8/kWp/jr, verzekering 0,004 van de investering,
afname €0,24/kWh, teruglevering €0,06/kWh. Invoer: 100 kWp, 95.000 kWh/jr,
eigengebruiksdeel 0,35.

| stap | met de hand | `bereken()` |
|---|---|---|
| investering | 100 × 620 = **62.000** | 62.000 |
| opbrengstwaarde | 95.000 × (0,35×0,24 + 0,65×0,06) = 95.000 × 0,123 = **11.685** | 11.685 |
| exploitatie | 100×8 + 62.000×0,004 = 800 + 248 = **1.048** | 1.048 |
| besparing | 11.685 − 1.048 = **10.637** | 10.637 |
| terugverdientijd | 62.000 ÷ 10.637 = **5,829** → 5,8 | 5,8 |

Intervalrekenen gecontroleerd met een bandbreedte (kwp 100–120, kWh 95.000–114.000):
besparing onder = 11.685 − 1.098 = 10.587 ✓, boven = 14.022 − 1.048 = 12.974 ✓
(laagste opbrengst minus HOOGSTE kosten — de richting is correct).
Terugverdientijd onder = 62.000 ÷ 12.974 = 4,78 → 4,8 ✓, boven = 74.400 ÷ 10.587 = 7,03 → 7,0 ✓.

### 4 · Handmatige narekening van de netto contante waarde

Annuïteitenfactor n = 15, i = 0,06: `(1 − 1,06⁻¹⁵) ÷ 0,06` = **9,712248987740992**.
Gemeten geval (dak 800 m², 100,8 kWp, 124 kWh batterij, EMS):
investering 121.836, besparing 7.605.
Met de hand: 7.605 × 9,712248988 = 73.862,0; 73.862,0 − 121.836 = **−47.974**.
Module: `NCW: -47974`. ✓ De NCW-formule zelf is rekenkundig juist.

Tweede geval (gegevens leeg, 302,4 kWp): besparing 32.166, investering 187.488.
32.166 × 9,712248988 = 312.404,2 − 187.488 = **124.916**. Module: `124916` ✓.

### 5 · Het geldigheidsvenster

```
op 2026-12-18 (laatste dag): true
op 2026-12-19 (dag erna)  : {"bruikbaar":false,"status":"VERLOPEN","waarom":"deze prijs gold
  tot en met 2026-12-18 en is op 2026-12-19 verlopen", …}
op 2026-11-28 (dag ervoor): false
```

Beide richtingen weigeren correct. Een projectprijs met `op: 2027-06-01`, doorgerekend
op 2026-12-03, weigert eveneens: `"deze prijs geldt pas vanaf …"`. **GEEN BEVINDING.**

### 6 · Pogingen om een INTERNE prijs in een klantuitkomst te krijgen

```
projectprijs op interne post → false | 'pv_inkoop_per_kwp' is een interne post; …
prijsVoor(intern, publiek)   → {"bruikbaar":false,"intern_geweigerd":true, …}  (noemt de sleutel NIET)
bereken() met een GOEDGEKEURDE interne post in het register → toonbaar true, controleerLek().ok = true
publieke post met 'brutomarge_doel_deel' in zijn bron → GOOIDE:
  "een publieke financiele uitkomst draagt interne of synthetische gegevens:
   INTERNE_POST op $.investeringsindicatie.stappen[0].bron — …"
```

Vier aanvalsroutes, vier weigeringen. De INTERN-muur houdt. **GEEN BEVINDING.**

### 7 · Alle overige ruwe uitvoer

De vijf proefscripts staan in mijn scratchpad (`probe1`–`probe6.mjs`); hun uitvoer is
per bevinding hieronder letterlijk overgenomen.

---

## Bevindingen

### B1 · KRITIEK — een pand met ÉÉN dakdeel krijgt een businesscase met alleen kosten en géén opbrengst
`scripts/rapport/businesscase.mjs:113-121` (`dakUit`) ⇄ `scripts/rapport/modules.mjs:467-470`
· **GECONFIRMEERD**

`modules.mjs:467` schrijft de regel `Dakoppervlak totaal` alleen weg wanneer er NUL of
TWEE dakdelen worden getoond: `if (opp != null && (toonPlat?1:0)+(toonSchuin?1:0) !== 1)`.
Bij precies één dakdeel staat er alleen `Plat dakdeel` of `Schuin dakdeel`.
`dakUit()` zoekt op `/dakoppervlak/i` in het LABEL en vindt dan niets.

Gemeten, met de regels exact zoals `modules.mjs` ze bouwt:

```
alleen plat 1.250 m²            labels=[Plat dakdeel]
  → dimensioneerPv ok=false WEIGERING: de dakmodule draagt geen leesbaar dakoppervlak
alleen plat, schuin 0,4 m² ruis  labels=[Plat dakdeel]
  → dimensioneerPv ok=false WEIGERING: de dakmodule draagt geen leesbaar dakoppervlak
alleen schuin 800 m²             labels=[Schuin dakdeel]
  → dimensioneerPv ok=false WEIGERING: de dakmodule draagt geen leesbaar dakoppervlak
plat 657,6 + schuin 142,8        labels=[Plat dakdeel | Schuin dakdeel | Dakoppervlak totaal]
  → dimensioneerPv ok=true kwp=100.9
```

Faalscenario met getallen — een loods met een plat dak van 1.250 m², verder een
volledig niveau-3-dossier (310 kW gemeten piek, 480.000 kWh, kwartierdata):

```
ok: true | niveau: 3
pv: {"ok":false,"waarom":"de dakmodule draagt geen leesbaar dakoppervlak", …}
invoer: {"batterij":{"kwh":124},"ems":true,"verbruik":{"eigengebruiksdeel":0.35}}
financieel.toonbaar: true | investering: 59340
tvt: GEEN
NCW: een netto contante waarde vraagt een investering EN een jaarlijkse besparing …
ontbreekt: ["dakoppervlak uit niveau 1","jaaropbrengst"]
```

Een goedgekeurde niveau-3-businesscase met **€ 59.340 investering (batterij + EMS),
geen terugverdientijd, geen NCW en geen opbrengst**: een document dat uitsluitend
kosten toont. Het plat dak van 1.250 m² — ruim 157 kWp — valt er stil uit.
Erger nog: `ontbreekt` zegt `"dakoppervlak uit niveau 1"` en legt de schuld bij de
klant voor een gegeven dat de dakmodule wél heeft gemeten.
Een plat dak is de meest voorkomende vorm in dit segment, dus dit is niet een hoekgeval.

### B2 · KRITIEK — een DC-laadstation met `aantal: 0` levert een volledige investering én subsidie
`scripts/rapport/financieel.mjs:572` en `scripts/rapport/financieel.mjs:922` · **GECONFIRMEERD**

Beide plekken doen `getalOfNul(d?.aantal) || 1`. `getalOfNul(0)` is `0`, en `0 || 1` is `1`.
Een expliciet opgegeven aantal van nul wordt dus één station.

```
invoer: {pv:{kwp:10,kwh_per_jaar:9500}, laden:{dc:[{vermogen_kw:150, aantal:0}]},
         bedrijfsgrootte:'mkb', verbruik:{eigengebruiksdeel:0.35}}
investering: 141200 | stappen: ['Zonnestroom, 10,0 kWp bij € 620 per kWp',
                                'DC-laden, 150 kW bij € 900 per kW']
subsidie   : 24400
```

Met de hand: pv 10 × 620 = 6.200; het station 150 × 900 = **135.000** die er niet hoort
te staan. Met `aantal: -2` dezelfde uitkomst (141.200 / 24.400). Een nul-telling en een
negatieve telling worden beide stil één station — in de investering én in de
SPRILA-aanvraag. `getalOfNul` degradeert waar hij hoort te weigeren.

### B3 · HOOG — `businesscase()` geeft bedragen op een AANGENOMEN eigengebruiksdeel en omzeilt daarmee regel 5 van de rekenkern
`scripts/rapport/businesscase.mjs:397` ⇄ `scripts/rapport/financieel.mjs:819` · **GECONFIRMEERD**

`financieel.mjs:819` is expliciet: *"een terugverdientijd zonder verbruiksgegevens
bestaat niet"*. `businesscase.mjs:397` doet `if (eg.deel !== null) invoer.verbruik =
{ eigengebruiksdeel: eg.deel }`, en `eigengebruik()` geeft bij ontbrekend jaarverbruik
`deel: 0.35` terug — de ONTWERPAANNAME. `eg.deel` is dus NOOIT `null`, waardoor regel 5
vanuit de enige productie-aanroeper onbereikbaar is.

Faalscenario — `gegevens: {}` (de klant heeft letterlijk niets aangeleverd):

```
eigengebruik() zonder jaarverbruik → {"deel":0.35,"gemeten":false,"ontbreekt":["jaarverbruik"]}
bc.ok: true | niveau: 1 | ontbreekt: ["kwartierdata","jaarverbruik"]
bc.invoer: {"pv":{"kwp":302.4,"kwh_per_jaar":287280},"verbruik":{"eigengebruiksdeel":0.35}}
financieel.toonbaar: true
terugverdientijd: true 5.8
investering: 187488
NCW: 124916
```

Een terugverdientijd van **5,8 jaar** en een NCW van **€ 124.916** op nul aangeleverde
gegevens, op niveau 1. De uitkomst van de kern draagt geen enkele markering dat het
deel is aangenomen; `grondslag` van de terugverdientijd zwijgt erover. Dit is exact het
degradatiepatroon van mutatie `M63-03`: `businesscase()` weigert niet, hij degradeert,
en het enige wat dit van een klant scheidt is de niveaupoort op
`api/rapport/intern-niveaus.js:264`. Elke aanroeper die alleen `bc.ok === false` toetst,
krijgt bedragen.

### B4 · HOOG — de SPRILA-subsidie is structureel onbereikbaar, waardoor élke terugverdientijd te lang is
`scripts/rapport/businesscase.mjs:383-397` · **GECONFIRMEERD**

`businesscase()` bouwt `invoer` met `pv`, `batterij`, `ems`, `laden` en `verbruik`, maar
nooit `bedrijfsgrootte`. `grep -rn "bedrijfsgrootte" scripts/ api/` (buiten toetsen)
geeft uitsluitend treffers in `financieel.mjs` zelf. Gevolg:
`subsidiebedrag()` weigert altijd met *"zonder die opgaaf is er geen bedrag"*.

```
invoer  : {"pv":{"kwp":100.9,"kwh_per_jaar":95808},"batterij":{"kwh":124},"ems":true,
           "verbruik":{"eigengebruiksdeel":0.35}}   → GEEN bedrijfsgrootte
subsidie: GEWEIGERD
zelfde invoer MET bedrijfsgrootte mkb → subsidie: 10540
  tvt zonder subsidie: 16 jaar | tvt MET subsidie: 14.6 jaar
ontbreekt: []
```

De 16 SPRILA-posten zijn de ENIGE goedgekeurde bedragen in het register, en ze komen
via de businesscase nooit tot een uitkomst. De terugverdientijd is daardoor
systematisch **1,4 jaar te lang** in dit geval, en `bc.ontbreekt` is LEEG — het
document meldt niet dat de subsidie is weggevallen, en noemt `bedrijfsgrootte`
nergens als op te vragen gegeven.

Bijkomend, in dezelfde constructie gemeten: `invoer.laden = { bestaand: n }`
(`businesscase.mjs:395`) draagt een sleutel `bestaand` die noch `telAcStations()` noch
`subsidiebedrag()` leest. Met 4 bestaande AC-laadpunten in het dossier blijft de
investering exact gelijk (121.836 vs 121.836) — het veld doet niets dan `invoer.laden`
truthy maken.

### B5 · HOOG — `opbrengstPerKwpUit()` leest een getal uit tekst en zit er bij vier van de zes notaties naast
`api/rapport/intern-niveaus.js:160-163` · **GECONFIRMEERD**

De functie vervangt alleen ` ` door een gewone spatie, en `\s*` in de reguliere
expressie staat tussen het getal en `kWh` — niet BINNEN het getal. Elke
duizendscheiding die geen punt is, knipt het getal af. Daarna worden ALLE punten
verwijderd, zodat een puntdecimaal het getal vertienvoudigt.

```
punt (nl-NL, wat Node levert)    "1.013"  → 1013   OK
U+00A0 harde spatie              "1 013"  → 13     AFWIJKING
U+0020 gewone spatie             "1 013"  → 13     AFWIJKING
U+2009 dunne spatie              "1 013"  → 13     AFWIJKING
U+202F smalle harde spatie       "1 013"  → 13     AFWIJKING
komma (en-US)                    "1,013"  → 1.013  AFWIJKING
apostrof (de-CH)                 "1'013"  → 13     AFWIJKING
geen scheiding                   "1013"   → 1013   OK

decimaalteken: "938,4" → 938.4 (goed) | "938.4" → 9384 (tienvoud)
bereik:        "900-1.000" → 1000 | "900–1.000" → 1000 | "900 tot 1.000" → 1000
```

Faalscenario: een opbrengststap die `1 013 kWh per kWp per jaar` schrijft (harde
spatie — de vorm die vrijwel elke handmatige redactie en elke niet-nl-NL
`Intl.NumberFormat` oplevert) geeft **13 kWh per kWp**. Bij 100,8 kWp wordt de
jaaropbrengst 1.310 kWh in plaats van 102.112 kWh — een factor 78. De opbrengstwaarde,
de besparing, de terugverdientijd en de NCW schuiven alle vier mee, en er komt geen
weigering: 13 is een `Number.isFinite`-getal groter dan nul.
Omgekeerd geeft `938.4` (één `toFixed(1)` ergens in de keten) **9384 kWh per kWp**
en daarmee een tienvoudige opbrengst. Een bereik neemt stil de BOVENgrens.

Gemeten tegenbewijs voor de huidige stand: `Number(1013).toLocaleString('nl-NL')` is
`"1.013"` met codepoints `U+31 U+2E U+30 U+31 U+33` — dus vandaag loopt het goed. De
bevinding is dat de keten op de notatie van één locale-aanroep rust zonder enige
controle op het resultaat.

### B6 · HOOG — `dakUit()` plakt meerdere getallen aan elkaar en er is geen plausibiliteitsgrens
`scripts/rapport/businesscase.mjs:116` · **GECONFIRMEERD**

`Number(String(r.waarde).replace(/[^0-9,.]/g,'').replace(/\./g,'').replace(',','.'))`
houdt ALLE cijfers in de waarde over, uit hoeveel getallen die ook bestaat.

```
waarde="800 m²"                     → kwp_totaal 100.8    (correct)
waarde="1.250 m²"                   → kwp_totaal 157.5    (correct)
waarde="1.200–1.500 m²"             → kwp_totaal 1512189  (12.001.500 m² gelezen)
waarde="800 m² van 1.200 m² bruto"  → kwp_totaal 1008151  (8.001.200 m² gelezen)
waarde="ca. 2.400 m2"               → kwp_totaal 3024.3   (24.002 m² — de 2 van 'm2')
waarde="800.5 m²"                   → kwp_totaal 1008.6   (8.005 m² — tienvoud)
waarde="2,400 m²"                   → kwp_totaal 0.3      (2 m²)
waarde="800 m² (± 10 %)"            → kwp_totaal 10081.3  (80.010 m² — honderdvoud)
```

Faalscenario, doorgerekend tot in het geld:

```
dakoppervlak "1.200–1.500 m²" → kwp 1512189 → investering € 937.616.520
tvt 17,2 jaar | NCW € -408.606.527
```

Een rapportage van bijna **€ 938 miljoen** met een nette terugverdientijd van
17,2 jaar. Geen enkele laag — niet `dimensioneerPv`, niet `bereken()`, niet
`bewaakPubliekeUitkomst()` — toetst of een dakoppervlak of een kWp plausibel is.
De eenheid `m2` in plaats van `m²` is hier al genoeg voor een tienvoud.

Tweede deel van dezelfde bevinding: `dakUit()` neemt de EERSTE regel waarvan het label
op `/dakoppervlak/i` matcht. Met `Bruto dakoppervlak 1.200 m²` boven
`Bruikbaar dakoppervlak 800 m²` levert hij 151,2 kWp op de BRUTOregel (en past daar
vervolgens nog eens de bruikbaarheidsfactor 0,60 op toe). De kopregel van de functie
claimt dat zoeken op label beschermt tegen verschuiving; bij twee matchende labels is
het weer positioneel.

### B7 · MIDDEL — de netto contante waarde wordt `NaN` zodra een uitkomst een BANDBREEDTE is
`scripts/rapport/businesscase.mjs:474` + `:490` en `:517` · **GECONFIRMEERD** (patroon),
**latent** op de huidige productieroute

De poort is `if (!financieel.toonbaar || !inv?.toonbaar || !besp?.toonbaar)`. Hij toetst
alleen `toonbaar`. Maar `uitkomst()` (`financieel.mjs:477-478`) levert met opzet TWEE
vormen: `bedrag` bij een puntwaarde en `onder`/`boven` bij een bandbreedte — en dan
bestaat `bedrag` niet.

```
invoer: pv {kwp:100, kwp_boven:120, kwh_per_jaar:95000, kwh_per_jaar_boven:114000}
investeringsindicatie → bedrag: undefined  onder: 62000  boven: 74400
besparing             → bedrag: undefined  onder: 10587  boven: 12974
besp.toonbaar true  besp.bedrag undefined
NCW zoals businesscase.mjs:490 hem rekent = Math.round(undefined * 9.712 - undefined) = NaN
```

`Math.round(NaN)` is `NaN`, en `JSON.stringify(NaN)` is `null`. De NCW komt dus als
`toonbaar: true` met `bedrag: NaN` het document in, en de drie
disconteringsvoet-gevoeligheden op `:517` doen hetzelfde. Dit is het exacte
`ok === false`-patroon dat de opdracht noemt, één niveau dieper: de aanroeper toetst
`toonbaar` dat wél komt, en leest daarna een veld dat er niet is.
Vandaag onbereikbaar via `businesscase()` zelf, omdat die nooit `kwp_boven` of
`kwh_per_jaar_boven` zet — wie dat ooit toevoegt (een dakscanmarge, een
onzekerheidsband) zet er een `NaN` in een klantdocument mee.

### B8 · MIDDEL — een subsidie die groter is dan de investering wordt niet afgetopt en leest als "0,0 jaar terugverdientijd"
`scripts/rapport/financieel.mjs:842-847` · **GECONFIRMEERD**

`nettoOnder = Math.max(0, iOnder - sBoven)` klemt op nul en rekent dan `0 / bBoven`.

```
investering: 13400 | subsidie: 85000 | besparing: 2046
tvt: 0
tvt stappen: [["Investering","€ 13.400"],["Af: subsidie","€ 85.000"],
              ["Besparing per jaar","€ 2.046"],["Terugverdientijd","0,0 jaar"]]
```

Een klantblad met de regels "Investering € 13.400 / Af: subsidie € 85.000 /
Terugverdientijd 0,0 jaar". De subsidie wordt nergens tot de subsidiabele kosten
begrensd, en een terugverdientijd van nul jaar is geen uitkomst maar een
onmogelijkheid die hier als getal naar buiten gaat. De juiste uitkomst is een
weigering of een expliciete melding dat de subsidie de investering overtreft.

### B9 · MIDDEL — de goedgekeurde SPRILA-drempel "minimale subsidiabele kosten" wordt nergens toegepast
`scripts/rapport/financieel.mjs:881-987` · **GECONFIRMEERD**

Het register draagt `sprila_min_subsidiabele_kosten_mkb` en
`…_grootbedrijf` op GOEDGEKEURD. `grep -rn "min_subsidiabele_kosten"` geeft precies
vier treffers: tweemaal het register zelf en tweemaal `module-subsidies.mjs:57-58`,
waar ze als DREMPEL-rij worden afgedrukt. `subsidiebedrag()` leest alleen
`sprila_ondergrens_per_locatie`, `sprila_batterij_max_kwh`, `sprila_batterij_per_kwh_*`,
`sprila_ac_*` en `sprila_dc_per_station_*`.

De ondergrens op het SUBSIDIEBEDRAG wordt dus wel getoetst (`totaal < pOndergrens.waarde`),
de ondergrens op de SUBSIDIABELE KOSTEN niet. Faalscenario: het geval van B8 — een
project van € 13.400 investering krijgt € 85.000 subsidie toegekend zonder dat ooit is
getoetst of de subsidiabele kosten de RVO-minimumdrempel halen. Een goedgekeurde
regel die in het register staat en niet wordt toegepast, is een belofte die het
document niet nakomt.

### B10 · MIDDEL — een prijs van € 0,00 geldt als een goedgekeurde prijs
`scripts/rapport/financieel.mjs:392-404` · **GECONFIRMEERD**

De kopregel bij deze controle zegt *"Liever luid weigeren dan een gratis installatie
beloven"*, maar de twee poorten zijn `typeof waarde !== 'number'` en `waarde < 0`.
Nul is een getal en is niet negatief.

```
valideerRegister met waarde 0 op GOEDGEKEURD → GEACCEPTEERD
investering € 0 | besparing € 8505 | terugverdientijd 0 jaar
stappen: [["Zonnestroom, 100,0 kWp bij € 0 per kWp","€ 0"]]
```

Faalscenario: één `"waarde": 0` in `prijsstaffels.json` op
`pv_investering_per_kwp` — een plausibele tikfout of een half ingevuld veld —
levert een klantdocument met "Zonnestroom, 100,0 kWp bij € 0 per kWp",
een investering van € 0 en een terugverdientijd van 0,0 jaar, mét status
GOEDGEKEURD en mét prijsversie. `projectregister()` weigert `n <= 0` wel
(`projectprijzen.mjs:122`), dus alleen de route via het registerbestand zelf staat open.

### B11 · LAAG — het scenario "met EMS" varieert niets
`scripts/rapport/businesscase.mjs:409` · **GECONFIRMEERD**

`businesscase.mjs:389` zet `invoer.ems = true` zodra `ems_aanwezig === false` — dus
in elk dossier waar nog geen EMS staat, en dat is precies het dossier waarvoor het
scenario bedoeld is. Het scenario `['met EMS', (i) => ({ ...i, ems: true })]` muteert
dan niets.

```
basis  : investering 121836 | tvt 16 | invoer.ems = true
scenario zonder batterij  investering 70996 | tvt 9.1
scenario half dak         investering 90588 | tvt 26.3
scenario met EMS          investering 121836 | tvt 16     ← identiek aan de basis
```

Drie scenario's in het document, waarvan één een kopie van de basis is die als
alternatief leest.

### B12 · LAAG — de annuïteitenfactor is `NaN` bij een disconteringsvoet van 0 %
`scripts/rapport/businesscase.mjs:486` en `:514` · **GECONFIRMEERD** (formule), latent

```
n=15  i=0     → annuiteitenfactor NaN     NCW(besp=10000, inv=62000) = NaN
n=0   i=0.06  → annuiteitenfactor 0       NCW = -62000
n=1   i=0.06  → annuiteitenfactor 0.9434  NCW = -52566
n=15  i=1     → annuiteitenfactor 0.99997 NCW = -52000
n=15  i=-0.5  → annuiteitenfactor 65534   NCW = 655278000
```

`(1 − (1+i)^−n) ÷ i` is 0/0 bij i = 0; de grenswaarde is `n`. Vandaag onbereikbaar
omdat `AANNAMES` bevroren op 0,06 staat en de gevoeligheidslijst `[0.03, 0.06, 0.09]`
hard in de code staat. Zet iemand de disconteringsvoet op 0 — een volstrekt redelijke
configuratiekeuze voor een eigenvermogen-case — dan staat er `NaN` in het document.
Een voet van 100 % en 0 jaar geven geen `NaN` maar wel een stil onzinnige uitkomst;
een NEGATIEVE voet levert een NCW van € 655 miljoen zonder enige weigering.

### B13 · LAAG — `gevoeligheid` is één lijst met twee onverenigbare recordvormen
`scripts/rapport/businesscase.mjs:439-447` en `:515-519` · **GECONFIRMEERD**

De eigengebruiksdeel-records dragen `terugverdientijd_jaar` en `besparing_per_jaar`;
de disconteringsvoet-records dragen `netto_contante_waarde`. Gemeten uitvoer van één
businesscase bevat zeven records in twee vormen in dezelfde array. Een renderer die
één tabel over deze lijst legt, krijgt per rij lege cellen in de kolommen van de
andere vorm.

### B14 · LAAG — gebroken en niet-gehele aantallen stations worden doorgerekend
`scripts/rapport/financieel.mjs:641-647` en `:572` · **GECONFIRMEERD**

```
laden: {ac_11kw_enkel: 2.5} → investering 14950 (waarvan 2,5 × 3500 = 8750), subsidie geweigerd
```

Tweeënhalf laadstation is geen hoeveelheid. `getalOfNul` toetst alleen `> 0` en
`Number.isFinite`, niet `Number.isInteger`.

---

## Wat ik niet heb kunnen meten

1. **De volledige suite** (`node scripts/toets.mjs`) — niet gedraaid, op uitdrukkelijke
   instructie: er lopen meer reviewers op deze machine. Ik heb alleen de 314 toetsen van
   mijn eigen gebied gedraaid.
2. **De mutatieproef** — niet gedraaid, op instructie. Ik kan dus niet zeggen of de
   bevindingen B1–B14 door een bestaande mutant worden gedekt. Ik heb `M63-03` wel
   gelezen; die beschrijft het degradatiepatroon van B3 maar pint de poort in de
   API-route vast, niet het gedrag van `businesscase()` zelf.
3. **De gerenderde uitkomst** — ik heb `render.mjs` en `cli.mjs` niet uitgevoerd, dus ik
   heb niet gemeten HOE een `NaN` (B7, B12), een `€ 0`-investering (B10) of een
   "0,0 jaar" (B8) er in het eindblad uitziet. De bevindingen zijn op de datalaag gemeten.
4. **Of de dakmodule in productie werkelijk één dakdeel oplevert** (B1) — ik heb de
   regelopbouw van `modules.mjs:445-470` nagebouwd en daarmee de weigering
   aangetoond, maar ik heb geen echte 3DBAG-respons door de keten gehaald; dat vraagt
   netwerk. De voorwaarde `(toonPlat?1:0)+(toonSchuin?1:0) !== 1` is wél letterlijk
   gelezen, en `NOEMENSWAARD = 1` maakt een dakdeel onder 1 m² onzichtbaar — dus de
   trigger vraagt alleen een pand met één noemenswaardig dakvlak.
5. **De werkelijke notatie van de opbrengststap** (B5) — ik heb gemeten dat
   `toLocaleString('nl-NL')` vandaag een punt levert en de functie dus vandaag goed
   leest. Welke producent die stap precies schrijft, en of een van de 22 overige
   rapportagetypen een andere notatie gebruikt, heb ik niet uitgeput.
6. **Interne bedragen** — niet te meten en niet nodig: alle zes INTERN-posten staan op
   ONTBREEKT met `waarde: null`. Er is in dit register geen intern bedrag dat kan lekken.
   Mijn proefbedragen in dit verslag zijn door mij gekozen en komen uit geen enkel register.

---

## Eindoordeel

De rekenkern zelf is op zijn kernformules juist: de investeringsindicatie, de
opbrengstwaarde, de exploitatiekosten, de besparing, de terugverdientijd en de
annuïteitenfactor van de netto contante waarde heb ik met de hand nagerekend en ze
komen tot op de afronding uit. Het intervalrekenen gaat in de goede richting, het
geldigheidsvenster weigert in beide richtingen, en de INTERN-muur heeft alle vier mijn
aanvalsroutes afgeslagen — inclusief de poging om een interne postnaam via een
bronregel naar buiten te krijgen, die luid gooide. De weigeringsdiscipline van
`financieel.mjs` is werkelijk zo streng als de kopregel belooft. Het probleem zit niet
in de formules maar in de RANDEN eromheen, en daar wint bijna overal degradatie van
weigering: `getalOfNul` maakt van nul één station (B2), `eigengebruik()` maakt van een
ontbrekend gegeven een aanname en omzeilt daarmee de hardste regel van de kern (B3),
`dakUit()` maakt van twee getallen één getal zonder bovengrens (B6), de NCW-poort
toetst `toonbaar` waar zij `bedrag` moet toetsen (B7), en een prijs van nul euro telt
als een goedgekeurde prijs (B10). Twee bevindingen kosten een klant rechtstreeks geld
zonder dat er iets rood wordt: B1 levert een niveau-3-businesscase met € 59.340 aan
kosten en nul opbrengst voor het meest gewone dak dat er is, en B4 maakt de enige
goedgekeurde prijsgroep in het register structureel onbereikbaar waardoor elke
terugverdientijd te lang is — in mijn meting 16,0 in plaats van 14,6 jaar. Dat alle
314 toetsen van dit gebied groen staan terwijl B1 tot B14 openliggen, is zelf de
veertiende bevinding: de toetsen meten de gelukkige paden van de kern en niet de naden
waar de invoer vandaan komt.

EINDOORDEEL FINANCIËLE BEREKENINGEN = BEVINDINGEN (14)
