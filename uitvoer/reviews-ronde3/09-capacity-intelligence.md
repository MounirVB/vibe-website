# Review ronde 3 — CAPACITY INTELLIGENCE (de Capaciteitskaart-laag)

Gebied: `scripts/rapport/capaciteit/`. Rol: onafhankelijk reviewer, opdracht §66
("laat reviewers actief proberen de implementatie te laten falen").
Datum van de meting: 2026-12-03. Repo READ-ONLY gelaten; alle proeven staan als
losse scripts in de scratchpad van deze sessie en raken geen bestand in de boom.

## Wat ik heb gemeten

### 1 · De toetsen van mijn eigen gebied

```
$ node --test "scripts/rapport/capaciteit/test/*.test.mjs"
...
ℹ tests 298
ℹ suites 64
ℹ pass 298
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 86.907458
```

### 2 · Welke kleurnamen de bron werkelijk kan opleveren

Proef: `kleurstatus()` uit `model.mjs` op elke gedocumenteerde celwaarde.

```
kleurcel "-1" -> kleur="GRIJS" soort=ONBEKEND
kleurcel "0" -> kleur="TRANSPARANT" soort=GEMETEN
kleurcel "1" -> kleur="GEEL" soort=GEMETEN
kleurcel "2" -> kleur="ORANJE" soort=GEMETEN
kleurcel "3" -> kleur="ROOD" soort=GEMETEN
kleurcel "" -> kleur=null soort=ONBEKEND
kleurcel "GROEN" -> kleur=null soort=ONBEKEND
```

```
$ grep -rn "GRIJS" scripts/rapport/capaciteit/
scripts/rapport/capaciteit/model.mjs:153:    naam: 'GRIJS',
```

```
$ grep -rn --include="*.mjs" "'GROEN'" scripts/ | grep capaciteit | wc -l
      14      (alle veertien in test/machineleesbare-stand.test.mjs)
```

### 3 · De volledige productieketen, vijf gevallen

Proefscript: `scratchpad/cap-probe-productiepad.mjs`. Keten:
eigen rijen → `bestandenUitRijen()` → `gebiedsstatusVoorPostcode()` →
`machineleesbareStand()` → `congestiespreiding()`, plus de twee echte afnemers
(`module-samenvatting.mjs:141` en `kansen/signalen.mjs::verzamelSignalen`).

```
######## GEVAL 1 — kleurcode -1 (GRIJS) op alle vier de cellen
omhulsel.status        = GEMETEN
per_richting.AFNAME.netvlakken = [{"nv":"MIDDENSPANNING_RNB","soort":"ONBEKEND","kleur":"GRIJS"},{"nv":"HOOGSPANNING_TENNET","soort":"ONBEKEND","kleur":"GRIJS"}]
per_richting.AFNAME.afgeleid   = soort=ONBEKEND kleur=null
per_richting.TERUGLEVERING.netvlakken = [{"nv":"MIDDENSPANNING_RNB","soort":"ONBEKEND","kleur":"GRIJS"},{"nv":"HOOGSPANNING_TENNET","soort":"ONBEKEND","kleur":"GRIJS"}]
per_richting.TERUGLEVERING.afgeleid   = soort=ONBEKEND kleur=null
machineleesbareStand   = {"vorm":"PER_RICHTING","afname":{"MIDDENSPANNING_RNB":"GRIJS","HOOGSPANNING_TENNET":"GRIJS"},"teruglevering":{"MIDDENSPANNING_RNB":"GRIJS","HOOGSPANNING_TENNET":"GRIJS"},"beperkt_afname":false,"beperkt_teruglevering":false,"gebied":"TST - Testdorp","vernieuwd_op":"2026-08-01"}
congestiespreiding.per_richting = {"AFNAME":{"beperkt":0,"ruimte":1,"niet_vastgesteld":0},"TERUGLEVERING":{"beperkt":0,"ruimte":1,"niet_vastgesteld":0}}
congestiespreiding.per_netvlak  = {"AFNAME":{"MIDDENSPANNING_RNB":{"beperkt":0,"ruimte":1,"niet_vastgesteld":0},"HOOGSPANNING_TENNET":{"beperkt":0,"ruimte":1,"niet_vastgesteld":0}},"TERUGLEVERING":{"MIDDENSPANNING_RNB":{"beperkt":0,"ruimte":1,"niet_vastgesteld":0},"HOOGSPANNING_TENNET":{"beperkt":0,"ruimte":1,"niet_vastgesteld":0}}}
>>> KERNCIJFERTEGEL (module-samenvatting.mjs:141): "afname ruimte, terug ruimte"
>>> SIGNALEN: [{"sleutel":"congestie_geen_beperking","herkomst":"GEMETEN","tekst":"de netbeheerder meldt voor dit gebied geen beperking op afname en geen op teruglevering"}]

######## GEVAL 2 — lege kleurcellen op alle vier
omhulsel.status        = GEMETEN
per_richting.AFNAME.netvlakken = [{"nv":"MIDDENSPANNING_RNB","soort":"ONBEKEND","kleur":null},{"nv":"HOOGSPANNING_TENNET","soort":"ONBEKEND","kleur":null}]
per_richting.AFNAME.afgeleid   = soort=ONBEKEND kleur=null
per_richting.TERUGLEVERING.afgeleid   = soort=ONBEKEND kleur=null
machineleesbareStand   = {"vorm":"PER_RICHTING","afname":{"MIDDENSPANNING_RNB":null,"HOOGSPANNING_TENNET":null},"teruglevering":{"MIDDENSPANNING_RNB":null,"HOOGSPANNING_TENNET":null},"beperkt_afname":false,"beperkt_teruglevering":false,"gebied":"TST - Testdorp","vernieuwd_op":"2026-08-01"}
congestiespreiding.per_richting = {"AFNAME":{"beperkt":0,"ruimte":1,"niet_vastgesteld":0},"TERUGLEVERING":{"beperkt":0,"ruimte":1,"niet_vastgesteld":0}}
congestiespreiding.per_netvlak  = {"AFNAME":{"MIDDENSPANNING_RNB":{"beperkt":0,"ruimte":0,"niet_vastgesteld":1},"HOOGSPANNING_TENNET":{"beperkt":0,"ruimte":0,"niet_vastgesteld":1}},"TERUGLEVERING":{"MIDDENSPANNING_RNB":{"beperkt":0,"ruimte":0,"niet_vastgesteld":1},"HOOGSPANNING_TENNET":{"beperkt":0,"ruimte":0,"niet_vastgesteld":1}}}
>>> KERNCIJFERTEGEL (module-samenvatting.mjs:141): "afname ruimte, terug ruimte"
>>> SIGNALEN: []

######## GEVAL 3 — afname 0 (transparant), teruglevering 3 (rood)   [de ASYMMETRIE uit de opdracht]
per_richting.AFNAME.afgeleid   = soort=GEMETEN kleur="TRANSPARANT"
per_richting.TERUGLEVERING.afgeleid   = soort=GEMETEN kleur="ROOD"
machineleesbareStand   = {"vorm":"PER_RICHTING","afname":{"MIDDENSPANNING_RNB":"TRANSPARANT","HOOGSPANNING_TENNET":"TRANSPARANT"},"teruglevering":{"MIDDENSPANNING_RNB":"ROOD","HOOGSPANNING_TENNET":"ROOD"},"beperkt_afname":false,"beperkt_teruglevering":true,"gebied":"TST - Testdorp","vernieuwd_op":"2026-08-01"}
congestiespreiding.per_richting = {"AFNAME":{"beperkt":0,"ruimte":1,"niet_vastgesteld":0},"TERUGLEVERING":{"beperkt":1,"ruimte":0,"niet_vastgesteld":0}}
>>> KERNCIJFERTEGEL: "afname ruimte, terug beperkt"
>>> SIGNALEN: [{"sleutel":"congestie_teruglevering_beperkt","herkomst":"GEMETEN",...}]

######## GEVAL 4 — alleen RNB-afname bekend (3), RNB-opwek leeg, TenneT niet in tennetcongestie.csv
                    [de "maar één van de vier bekend"-invoer uit de opdracht]
machineleesbareStand   = {"vorm":"PER_RICHTING","afname":{"MIDDENSPANNING_RNB":"ROOD","HOOGSPANNING_TENNET":null},"teruglevering":{"MIDDENSPANNING_RNB":null,"HOOGSPANNING_TENNET":null},"beperkt_afname":true,"beperkt_teruglevering":false,...}
congestiespreiding.per_richting = {"AFNAME":{"beperkt":1,"ruimte":0,"niet_vastgesteld":0},"TERUGLEVERING":{"beperkt":0,"ruimte":1,"niet_vastgesteld":0}}
congestiespreiding.per_netvlak.TERUGLEVERING = {"MIDDENSPANNING_RNB":{"beperkt":0,"ruimte":0,"niet_vastgesteld":1},"HOOGSPANNING_TENNET":{"beperkt":0,"ruimte":0,"niet_vastgesteld":1}}
>>> KERNCIJFERTEGEL: "afname beperkt, terug ruimte"

######## GEVAL 5 — RNB -1 (grijs), TenneT 0 (transparant)
machineleesbareStand   = {...,"afname":{"MIDDENSPANNING_RNB":"GRIJS","HOOGSPANNING_TENNET":"TRANSPARANT"},"beperkt_afname":false,"beperkt_teruglevering":false,...}
>>> KERNCIJFERTEGEL: "afname ruimte, terug ruimte"
>>> SIGNALEN: [{"sleutel":"congestie_geen_beperking","herkomst":"GEMETEN",...}]
```

### 4 · §13 — leest de scheiding de DATA of de SLEUTEL?

Proef: alle vier de cellen dragen `richting: 'TERUGLEVERING'`, maar liggen in de
`AFNAME`-bak van `per_richting`.

```
--- alle vier de cellen dragen richting=TERUGLEVERING, maar liggen in de AFNAME-bak
{"vorm":"PER_RICHTING","afname":{"MIDDENSPANNING_RNB":"ROOD","HOOGSPANNING_TENNET":"ROOD"},"teruglevering":{"MIDDENSPANNING_RNB":"TRANSPARANT","HOOGSPANNING_TENNET":"TRANSPARANT"},"beperkt_afname":true,"beperkt_teruglevering":false,"gebied":null,"vernieuwd_op":null}
```

### 5 · Twee cellen met hetzelfde netvlak in één richting

```
--- twee MIDDENSPANNING_RNB-cellen: ROOD (gebied A) en TRANSPARANT (gebied B)
{"vorm":"PER_RICHTING","afname":{"MIDDENSPANNING_RNB":"TRANSPARANT"},"teruglevering":{},"beperkt_afname":false,"beperkt_teruglevering":null,"gebied":"A","vernieuwd_op":null}
```

### 6 · De structuurtoets van §11 (`toetsGeenAansluituitspraak`)

`ok=true` betekent: dit veld komt erdoor.

```
sleutel aansluitwaarde               -> ok=false
sleutel aansluiting_kw               -> ok=true
sleutel beschikbaar_kw               -> ok=true
sleutel max_kw                       -> ok=true
sleutel kw_beschikbaar               -> ok=true
sleutel transportvermogen            -> ok=true
sleutel uw_aansluiting               -> ok=true
sleutel ean                          -> ok=true
sleutel capaciteit_voor_dit_pand_kw  -> ok=true
sleutel u_kunt_afnemen_kw            -> ok=true
waarde in plaats van sleutel: {"ok":true,"bevindingen":[]}
  (invoer: {advies: 'u kunt op deze aansluiting 250 kW afnemen'})
```

### 7 · De elf GEBRUIKSVORM-waarden en de poort erboven

```
mag("SEO_PAGINA").uitkomst = "GEWEIGERD"   geweigerd? true
mag("seo_pagina").uitkomst = "ONBEVESTIGD"   geweigerd? false
mag("Seo_Pagina").uitkomst = "ONBEVESTIGD"   geweigerd? false
mag("SEO_PAGINA ").uitkomst = "ONBEVESTIGD"   geweigerd? false
mag("").uitkomst = "ONBEVESTIGD"   geweigerd? false
mag(null).uitkomst = "ONBEVESTIGD"   geweigerd? false
mag(undefined).uitkomst = "ONBEVESTIGD"   geweigerd? false
mag("PUBLICEER_ALLES").uitkomst = "ONBEVESTIGD"   geweigerd? false
mag("constructor").uitkomst = undefined   geweigerd? false
mag("toString").uitkomst = undefined   geweigerd? false
mag("valueOf").uitkomst = undefined   geweigerd? false
mag("__proto__").uitkomst = undefined   geweigerd? false
mag("hasOwnProperty").uitkomst = undefined   geweigerd? false
```

```
######## netcongestiepoort() zoals hij nu in de boom staat
stand = GESLOTEN | mag_vullen = false
NETCONGESTIE_VORMEN = ["SEO_PAGINA","COMMERCIELE_HERPUBLICATIE"]

-- dezelfde poortlogica (licentiepoort.mjs:213-215), met een niet-exacte sleutel:
vormen ["seo_pagina","commerciele_herpublicatie"] -> geweigerd=0 -> stand=INTERN (OPEN) mag_vullen=true
vormen ["SEO_PAGINA ","COMMERCIELE_HERPUBLICATIE"] -> geweigerd=1 -> stand=GESLOTEN mag_vullen=false
vormen ["SEO_PAGE","COMMERCIAL_REPUBLICATION"] -> geweigerd=0 -> stand=INTERN (OPEN) mag_vullen=true
vormen ["constructor","toString"] -> geweigerd=0 -> stand=INTERN (OPEN) mag_vullen=true
```

### 8 · Poort C1 (`scanBronwaarden`) tegen de legenda die de laag zelf draagt

Proefscript: `scratchpad/cap-probe-poorten.mjs`. Elke string komt uit `KLEUR`
in `scripts/rapport/capaciteit/model.mjs`.

```
=== C1 · VERBODEN_BRONWAARDEN, de lijst zelf
[
 "Transportcapaciteit beschikbaar zonder wachtrij",
 "Tekort aan transportcapaciteit met wachtrij",
 "Station Rotterdam Centrum 150 kV"
]

VUURT   "Transportcapaciteit beschikbaar zonder wachtrij"
GLIPT   "De netbeheerder heeft (nog) geen tekort aan transportcapaciteit."
GLIPT   "Transportcapaciteit beperkt beschikbaar zonder wachtrij"
GLIPT   "De netbeheerder verwacht (nog) geen tekort aan transportcapaciteit maar "
GLIPT   "Gebied is in onderzoek met wachtrij"
GLIPT   "Er is een tekort aan transportcapaciteit. De netbeheerder onderzoekt de "
VUURT   "Tekort aan transportcapaciteit met wachtrij"
GLIPT   "Er is een tekort aan transportcapaciteit. Geen (extra) congestiemanageme"
GLIPT   "Kleur wordt later toegevoegd"
GLIPT   "Er is onvoldoende of onvoldoende kwalitatieve data over dit gebied besch"

VUURT   "Station Rotterdam Centrum 150 kV"
GLIPT   "Station Goor 110 kV"
GLIPT   "GO - Goor"
GLIPT   "de kleurcode is 3 (rood)"
GLIPT   "wachtrij_afname 78,49 MW"
```

### 9 · De kolomdetectie van de adapter

```
=== nieuwe_kolommen: draagt KANALEN een kolommenlijst?
brondata_documentatie                  kolommen=undefined
congestie_pc6                          kolommen=undefined
tennetcongestie                        kolommen=undefined
projecten                              kolommen=undefined
voedingsgebieden_year_granularity      kolommen=undefined
voedingsgebieden                       kolommen=undefined
tennetgebieden                         kolommen=undefined
```

### 10 · Wat de bestaande toetsen over -1 wél zeggen

```
$ grep -rn -- "'-1'" scripts/rapport/capaciteit/test/*.test.mjs
scripts/rapport/capaciteit/test/integratie.test.mjs:138:    const grijs = { ...pc6[0], postcode: '9999ZZ', afname: '-1', opwek: '-1' };
```

`integratie.test.mjs:132-147` toetst -1 uitsluitend op CELNIVEAU
(`c.status.soort === ONBEKEND`, `c.status.congestie === null`). Geen enkele
toets voert -1 door `machineleesbareStand()` of `congestiespreiding()`.

---

## Bevindingen

### B1 · KRITIEK — `GECONFIRMEERD` — kleurcode -1 ("onvoldoende data") wordt "ruimte"

`scripts/rapport/capaciteit/index.mjs:646-647` (`beperkend`) en `:709` (`knelt`).

`kleurstatus('-1')` geeft `soort: ONBEKEND, kleur: 'GRIJS'` — de bron zegt
letterlijk "Er is onvoldoende of onvoldoende kwalitatieve data over dit gebied
beschikbaar" (`model.mjs:151-159`). `beperkend()` test alleen op `ROOD`,
`ORANJE`, `GEEL`; `'GRIJS'` valt daar niet onder en wordt dus `false`. `false`
betekent in deze keten "er is ruimte" en niet "niet gemeten".

**Faalscenario, gemeten (geval 1).** Vier grijze cellen leveren op:
`beperkt_afname: false`, `beperkt_teruglevering: false`;
`congestiespreiding` zet `ruimte: 1` op beide richtingen én op alle vier de
netvlakcellen; `module-samenvatting.mjs:141` drukt in de kerncijfertegel
`"afname ruimte, terug ruimte"` af; `kansen/signalen.mjs` geeft het signaal
`congestie_geen_beperking` met `herkomst: GEMETEN` en de tekst "de netbeheerder
meldt voor dit gebied geen beperking op afname en geen op teruglevering".
De netbeheerder heeft dat nooit gemeld — hij heeft gezegd dat hij het niet weet.

Dat de laag het goede antwoord bezit, maakt het scherper: in hetzelfde object
staat `per_richting.AFNAME.afgeleid.soort = ONBEKEND`. `strengsteNetvlak()`
weigert hier correct een uitspraak; de machineleesbare afleiding één functie
later gooit die weigering weg en maakt er een positieve bewering van.

Geval 5 laat zien dat het ook bij één grijs netvlak misgaat: `GRIJS` + `ROOD`
zou nog goed gaan (ROOD wint), maar `GRIJS` + `TRANSPARANT` geeft "ruimte" voor
een adres waarvan het regionale netvlak ongemeten is.

### B2 · KRITIEK — `GECONFIRMEERD` — vier ONBEKENDE cellen geven `beperkt_* = false` in plaats van `null`

`scripts/rapport/capaciteit/index.mjs:654-655`.

```js
beperkt_afname: Object.keys(afname).length ? beperkend(afname) : null,
```

De test is of de SLEUTELS bestaan, niet of er een gemeten WAARDE in staat.
`perNetvlak()` zet op regel 642 een sleutel neer voor elk netvlak dat een naam
heeft — ook als `status.kleur` `null` is. Daarmee is `Object.keys(...).length`
altijd ≥ 1 zodra er een netvlak gekoppeld is, en komt de `null`-tak nooit aan
de orde. **Dit is precies de valkuilvorm die de opdracht noemt: de poort meet
zijn eigen legenda — de netvlaksleutels die hij zelf net heeft geschreven — in
plaats van de data.** De kopregel boven de functie (index.mjs:626-627) belooft
het omgekeerde: "`null` BETEKENT NIET GEMETEN en nooit 'geen beperking'".

**Faalscenario, gemeten (geval 2).** Vier lege kleurcellen → `beperkt_afname:
false`, `beperkt_teruglevering: false` → tegel `"afname ruimte, terug ruimte"`.
Eén en hetzelfde `congestiespreiding`-object spreekt zichzelf tegen:
`per_richting.AFNAME.ruimte = 1` naast
`per_netvlak.AFNAME.MIDDENSPANNING_RNB.niet_vastgesteld = 1`.

**Faalscenario 2, gemeten (geval 4) — dit is de "maar één van de vier bekend"-
invoer uit de opdracht.** Alleen RNB-afname is bekend (ROOD). De teruglevering
is op beide netvlakken ongemeten en komt er uit als "terug ruimte". Een
ondernemer leest: afname knelt, teruglevering kan. Over teruglevering is niets
gemeten. Bereikbaar zonder bedacht geval: `koppeling.mjs:300-303` zet beide
TenneT-cellen op `kleurstatus('')` zodra een `tennet_id` niet in
`tennetcongestie.csv` staat — en `integratie.test.mjs:506` toetst dat dat
voorkomt.

De bestaande toets dekt dit niet: `machineleesbare-stand.test.mjs:205-222`
toetst `beperkt_teruglevering === null` alleen voor een LEGE `netvlakken`-lijst,
niet voor netvlakken met een onbekende kleur.

### B3 · HOOG — `GECONFIRMEERD` — de §13-scheiding leest de richting uit de SLEUTEL, niet uit de data

`scripts/rapport/capaciteit/index.mjs:639-645` en `:802-814` (`rapportblok`).

```js
for (const v of w.per_richting[richting]?.netvlakken || []) {
  if (v.netvlak) uit[v.netvlak] = v.status?.kleur || null;
}
```

Elke cel draagt een eigen `richting`-veld (`model.mjs:498-500`), en geen van
beide afleidingen leest het. De scheiding wordt dus niet afgedwongen maar
vertrouwd. `rapportblok()` doet hetzelfde: het label komt uit `labelRichting[r]`
en niet uit `c.richting`.

**Faalscenario, gemeten (§4 hierboven).** Vier cellen die alle vier
`richting: 'TERUGLEVERING'` dragen en in de `AFNAME`-bak staan, komen eruit als
`afname: {RNB: 'ROOD', TENNET: 'ROOD'}, beperkt_afname: true` en
`teruglevering: {... 'TRANSPARANT'}, beperkt_teruglevering: false` — de twee
richtingen zijn omgeklapt en geen enkele controle merkt het. Een mutatie of
refactor op het filter in `index.mjs:357`
(`cellen.filter((c) => c.richting === r)`) die de twee bakken verwisselt, is met
de huidige toetsen onzichtbaar voor `machineleesbareStand()` en
`rapportblok()`, want hun fixture legt de cellen altijd in de passende bak.
`strengsteNetvlak()` is de enige functie in de laag die `c.richting` wél leest
(`model.mjs:544-549`) en bij gemengde richtingen gooit — dat is de enige echte
afdwinging die ik heb gevonden.

### B4 · HOOG — `GECONFIRMEERD` (gedrag) / `VERMOEDEN` (bereikbaarheid) — twee cellen met hetzelfde netvlak: de laatste wint, stil, en de mildere kan winnen

`scripts/rapport/capaciteit/index.mjs:642` — `uit[v.netvlak] = ...` overschrijft.

**Faalscenario, gemeten (§5 hierboven).** Twee `MIDDENSPANNING_RNB`-cellen in
één richting, ROOD (gebied A) en daarna TRANSPARANT (gebied B), leveren
`afname: {MIDDENSPANNING_RNB: 'TRANSPARANT'}`, `beperkt_afname: false` — én
`gebied: "A"`, de naam van het gebied waarvan de status is weggegooid. Het
resultaat noemt dus gebied A en draagt de kleur van gebied B.
`strengsteNetvlak()` doet in dezelfde laag het omgekeerde en neemt de STRENGSTE
(`model.mjs:562`). Twee afleidingen van dezelfde vraag die in tegengestelde
richting beslissen.

Bereikbaarheid: `gebiedenVoorPostcode()` levert vandaag ten hoogste één gebied
per netvlak, dus ik heb geen productiepad kunnen aanwijzen — `VERMOEDEN`.
Niets in `gebiedsstatusVoorPostcode()` toetst echter dat (netvlak, richting)
uniek is, en `capGebied()` accepteert een `netvlak`-override
(`koppeling.mjs:166,181-184`).

### B5 · HOOG — `GECONFIRMEERD` — de §11-structuurtoets laat kW, EAN en transportvermogen door

`scripts/rapport/capaciteit/model.mjs:397-416` (`VERBODEN_VELDEN`) en
`:433-452` (`toetsGeenAansluituitspraak`).

`index.mjs:528` noemt deze toets de plek waar de harde grens "een eigenschap van
de datastructuur" is geworden. Zij kent vier sleutelpatronen en geen van de vier
noemt een eenheid. Gemeten (§6 hierboven): `aansluiting_kw`, `beschikbaar_kw`,
`max_kw`, `kw_beschikbaar`, `capaciteit_voor_dit_pand_kw`, `u_kunt_afnemen_kw`,
`transportvermogen`, `uw_aansluiting` en `ean` passeren alle negen met
`ok: true`. Regel 2 van de opdracht noemt "geen kW" als eerste; dat is precies
wat deze toets niet kan zien. De toets kijkt ook alleen naar SLEUTELS: de waarde
`'u kunt op deze aansluiting 250 kW afnemen'` passeert.

**Faalscenario.** Een module die het resultaat verrijkt met
`capaciteit_voor_dit_pand_kw` (of een aanroeper die een aansluitwaarde uit een
andere bron in `waarde` mengt) krijgt nog steeds `STATUS.GEMETEN` terug, en
`rapportblok()` drukt af wat er in de blokken staat. De enige test die op `kw`
grept, staat in `machineleesbare-stand.test.mjs:187-203` en kijkt alleen naar de
uitvoer van `machineleesbareStand()` — niet naar de uitvoer van
`gebiedsstatusVoorPostcode()`.

**Tweede gat in dezelfde toets.** `gebiedsstatusVoorGemeente()`
(`index.mjs:566-598`) roept `toetsGeenAansluituitspraak()` helemaal niet aan, en
in de postcoderoute loopt zij alleen over `waarde` — niet over het uiteindelijke
omhulsel dat `omhulsel()` eromheen zet (`index.mjs:174-179`, `:547-557`).

### B6 · MIDDEL — `GECONFIRMEERD` (gedrag) / `VERMOEDEN` (uitbuitbaarheid) — de gebruiksvormpoort is fail-open op alles dat geen exacte sleutel is

`scripts/rapport/capaciteit/bron.mjs:504-520` (`mag`) en
`scripts/authority/producten/licentiepoort.mjs:213-215` (de enige echte afnemer).

Twee dingen tegelijk:

1. `mag()` geeft voor een onbekende, lege, lowercase of getrimde vorm
   `ONBEVESTIGD`. De poort telt uitsluitend `uitkomst === GEWEIGERD`. Daarmee is
   ONBEVESTIGD daar géén weigering maar toestemming. Gemeten (§7):
   `['seo_pagina','commerciele_herpublicatie']` geeft `geweigerd=0` →
   `stand=INTERN, mag_vullen=true`.
2. `PER_GEBRUIKSVORM[vorm]` zoekt op de prototypeketen. `mag('constructor')`,
   `mag('toString')`, `mag('valueOf')`, `mag('__proto__')` en
   `mag('hasOwnProperty')` bereiken de `if (!p)`-tak dus NOOIT en geven een
   object zonder `uitkomst`, zonder `grond` en zonder `voorwaarde` — in strijd
   met de eigen JSDoc (`bron.mjs:501-502`) en met de eigen toelichting "Liever
   een eerlijk antwoord". De toets ernaast (`bron.test.mjs:58`) gebruikt
   `'PUBLICEER_ALLES'`, een naam die niet op `Object.prototype` staat: de toets
   meet de tak die hij zelf heeft geschreven, niet de lookup.

**Faalscenario.** Één rename of typefout in `NETCONGESTIE_VORMEN`, of een
toekomstige aanroeper die de vorm uit configuratie of JSON haalt (lowercase),
en de poort staat open.

**Wat de schade vandaag beperkt, en dat heb ik gemeten:**
`netcongestiemonitor.mjs:109-116` GOOIT wanneer `mag_vullen` waar is in plaats
van te vullen, en `authority/test/producten-licentiepoort.test.mjs:103-104`
pint `stand === GESLOTEN` en `mag_vullen === false`. Een rename wordt dus rood.
Ik heb geen pad gevonden waarlangs `COMMERCIELE_HERPUBLICATIE` of `SEO_PAGINA`
vandaag werkelijk een waarde in een artefact krijgt — de drie toegestane vormen
(`COMMERCIELE_DIENSTAANBIEDING`, `OPVRAGING`, `INTERNE_VERWERKING`,
`KLANTRAPPORT`) staan correct op TOEGESTAAN en de twee geweigerde op GEWEIGERD.
De bevinding is de fail-open LOGICA en het contractbreuk van `mag()`, niet een
openstaande deur.

### B7 · MIDDEL — `GECONFIRMEERD` — poort C1 dekt 2 van de 10 legendastrings die de laag zelf draagt

`scripts/authority/producten/licentiepoort.mjs:246-250` (`VERBODEN_BRONWAARDEN`).

De lijst is met de hand uit de voorwaardetekst bij `SEO_PAGINA` overgeschreven
en bevat drie strings. `KLEUR` in `capaciteit/model.mjs:150-203` draagt vijf
legendateksten en vijf definitieteksten — tien officiële strings van de bron,
één module verderop en machinaal af te leiden. Gemeten (§8): acht van de tien
glippen, waaronder `"Gebied is in onderzoek met wachtrij"` en
`"Er is onvoldoende of onvoldoende kwalitatieve data over dit gebied
beschikbaar"`. Ook `"Station Goor 110 kV"` en `"GO - Goor"` — twee gebiedsnamen
die letterlijk in de fixture van deze laag staan — glippen.

**Faalscenario.** Een openbare pagina die `"Gebied is in onderzoek met
wachtrij"` draagt, is de legenda van de bron op onze domeinnaam. Dat is precies
wat `PER_GEBRUIKSVORM.SEO_PAGINA` verbiedt, en C1 meldt het niet. Dit is
dezelfde valkuilvorm als B2: de poort leest een handgekozen uittreksel van zijn
eigen legenda in plaats van de legendatabel die de code al heeft.

### B8 · MIDDEL — `GECONFIRMEERD` — `nieuwe_kolommen` kan nooit afgaan

`scripts/rapport/capaciteit/adapter.mjs:354-356`.

```js
nieuwe_kolommen: verwacht?.kolommen ? p.kolommen.filter(...) : null,
```

Gemeten (§9): geen van de zeven posten in `KANALEN` draagt een veld `kolommen` —
alle zeven geven `undefined`. De detectie staat dus permanent op `null`. Een
nieuwe, verdwenen of hernoemde kolom in de export wordt niet gemeld, terwijl
`bron.mjs:172-183` zelf vastlegt dat de veldbeschrijving van de bron op het
bestand achterloopt en dat tien kolommen er niet in staan. Poort met een
ontbrekende meethaak.

### B9 · MIDDEL — `GECONFIRMEERD` — de §13-toets bewijst de scheiding met een kleur die de bron niet kent

`scripts/rapport/capaciteit/test/machineleesbare-stand.test.mjs:72-157`.

De fixture gebruikt veertien keer `'GROEN'`. Gemeten (§2): `kleurstatus()` kan
`'GROEN'` niet opleveren; de vijf namen zijn `GRIJS`, `TRANSPARANT`, `GEEL`,
`ORANJE`, `ROOD`, en `'GROEN'` als celwaarde geeft `kleur: null, soort:
ONBEKEND`. `'GRIJS'` komt in de hele testmap niet voor (alleen in
`model.mjs:153`). De toets die na een ontsnapte mutatieproef is geschreven om
§13 te pinnen, toetst dus een zelfverzonnen legenda en raakt de twee waarden
waarop de afleiding werkelijk fout is (`GRIJS` en de lege cel) niet aan. Dat is
de reden dat B1 en B2 298 groene toetsen hebben overleefd.

---

## Wat ik niet heb kunnen meten

- **De zes bronbestanden van de Capaciteitskaart.** Niet in de repository
  (samen >100 MB) en geen externe verzoeken toegestaan. Daardoor kon ik niet
  tellen HOEVEEL postcodes met een postcode kleurcode -1 dragen, of hoeveel
  `tennet_id`'s niet in `tennetcongestie.csv` voorkomen. De frequentie van B1
  en B2 in de praktijk is dus NIET GEMETEN; dat de waarden bestaan en door de
  keten lopen, is wel gemeten (gevallen 1, 2, 4, 5).
  `congestie_pc6.fixture.csv` regels 106-107 dragen -1, maar zonder postcode —
  die worden door `indexeerOpPostcode()` terecht overgeslagen.
- **De volledige suite** (`node scripts/toets.mjs`). Niet gedraaid: de opdracht
  verbiedt het omdat er meer reviewers tegelijk lopen. Ik heb dus niet gemeten
  of mijn gebied elders een rode poort veroorzaakt.
- **De mutatieproef.** Niet gedraaid, op opdracht. B1, B2, B3 en B9 zijn
  voorspellingen OVER mutatiedekking die ik niet met de mutantrunner heb
  bevestigd; ze zijn wel met echte invoer op de productiefunctie bevestigd.
- **Een gerenderd klantdocument.** Ik heb `rapportblok()` gelezen en de tegel-
  en signaaltekst nagerekend met de echte functies, maar geen volledig rapport
  of PDF gebouwd. De zin "afname ruimte, terug ruimte" komt uit
  `module-samenvatting.mjs:141` toegepast op de gemeten stand, niet uit een
  gerenderd blad.
- **Bereikbaarheid van B4 in productie.** Geen pad gevonden waarlangs twee
  gebieden van hetzelfde netvlak in één `per_richting`-bak terechtkomen; het
  gedrag is gemeten, de route niet.
- **Of de SEO-keten ergens anders een geweigerde gebruiksvorm doorlaat.** Ik heb
  `licentiepoort.mjs`, `netcongestiemonitor.mjs` en C1 gemeten; de bredere
  SEO-keten (`scripts/seo/conversie.mjs`, `data/seo/vlaggen.json`) valt buiten
  mijn gebied en is niet door mij getoetst.

---

## Eindoordeel

De laag is op CELNIVEAU uitzonderlijk zorgvuldig: vijf waardesoorten, twee
richtingen en twee netvlakken staan apart, `strengsteNetvlak()` weigert te
combineren wat niet gemeten is en gooit bij gemengde richtingen, de
onderdrukkingsregel van de bron wordt niet verzonnen waar zij niet geldt, en
`gebiedsstatusVoorPostcode()` geeft FOUT in plaats van een lege staat zodra de
brondata onleesbaar is. Maar de laag verliest die zorgvuldigheid precies op de
naad naar de afnemers: `machineleesbareStand()` platst vijf waardesoorten tot
een boolean door te testen of de netvlakSLEUTELS bestaan in plaats van of er een
gemeten KLEUR in staat, en daarmee wordt ONBEKEND — zowel de grijze kleurcode
-1 als de lege cel — in de kerncijfertegel, in de portefeuilletelling en in een
signaal met `herkomst: GEMETEN` tot "er is ruimte". Dat is de ene fout die dit
product niet mag maken, zij staat één veld naast het goede antwoord
(`afgeleid.soort = ONBEKEND`), en zij heeft 298 groene toetsen overleefd omdat
de §13-toets haar scheiding bewijst met een kleurnaam (`GROEN`) die de bron niet
kent en de twee foute waarden nooit aanraakt. Daarnaast dwingt geen van de twee
afleidingen §13 werkelijk af — beide lezen de richting uit de bakSLEUTEL en
nooit uit het `richting`-veld van de cel — en laat de structuurtoets van §11
elk kW-, EAN- en transportvermogenveld door, terwijl juist "geen kW" de eerste
regel van die grens is. De gebruiksvormen zelf staan goed (vier toegestaan,
twee geweigerd) en de poort erboven is vandaag dicht; haar logica is echter
fail-open op alles dat geen exacte sleutel is, en `mag()` kan via de
prototypeketen een antwoord zonder `uitkomst` geven.

EINDOORDEEL CAPACITY INTELLIGENCE = BEVINDINGEN (9)
