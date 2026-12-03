# Review ronde 3 — ENERGIE-INHOUD

Reviewer: onafhankelijk, gebied ENERGIE-INHOUD (vakinhoudelijke juistheid).
Repo: `/Users/mounirvanbinsbergen/projects/vibe-wt-fase0` · SHA bij aanvang `c5131223103ef2c9101e8638cb7a79bea5f4ca17`
Werkwijze: read-only. Narekeningen zijn gedraaid uit een eigen tijdelijke map (`mktemp -d`), nooit uit de repowortel.
Niet gedraaid: `scripts/toets.mjs`, de mutatieproef, `.sync/`.

---

## Wat ik heb gemeten

### 1 · De aannames, zoals ze in de code staan

`scripts/rapport/businesscase.mjs:61-93` — `AANNAMES`, gemeten door de module te importeren:

```
bruikbaarDeel 0,60 · kwpPerM2 0,21 · eigengebruikZonderData 0,35
batterijUrenPiek 2 · afbouwPiekDeel 0,20 · levensduurJaar 15 · disconteringsvoet 0,06
```

`scripts/rapport/modules.mjs:617-618` — `BENUTTING = 0.6`, `KWP_PER_M2 = 0.21` ("vlakke opstelling, modules van circa 430 Wp").
`scripts/rapport/module-samenvatting.mjs:45-48` — dezelfde twee getallen, los gedeclareerd.
`scripts/rapport/module-gebied.mjs:83-89` — `M2_PER_KWP = 5` (= 0,20 kWp/m²), mét de juiste fysische kanttekening: *"Op een plat dak staan panelen in opgestelde rijen met tussenruimte, dus de ruimte die een kWp op een DAK kost is groter dan dit."*
`scripts/rapport/modules.mjs:648-652` — plausibiliteitsgrenzen 600–1.400 kWh/kWp, 200.000 m².
`scripts/rapport/modules.mjs:634-640` — PVGIS-metingen uit de code zelf: zuid 1.083, oost 833, west 864, noord 554 kWh/kWp bij 35°; `OOST_WEST_FACTOR = 0.8`.
`scripts/rapport/engine.mjs:110-121` — `hellingVoorDak()`: ≥60 % plat → 12°, ≤20 % plat → 35°, anders 20°.
`scripts/rapport/bronnen.mjs:684` — PVGIS v5_3, `angle`/`aspect`/`loss` gaan als parameter mee; azimut altijd 0 (zuid).

**Opbrengst per kWp — die is in orde.** In de uitgeleverde voorbeeldrapportages (`uitvoer/voorbeelden-ronde3/*.json`) staat 938, 942, 943, 951 kWh/kWp bij 12° en 1.044 kWh/kWp bij 35°. Dat is realistisch voor Nederland en de hellingscorrectie plat/schuin is dus wél gewired. Dit punt uit mijn opdracht levert geen bevinding.

### 2 · Narekening PV: dakmodule tegenover blad 1 tegenover de businesscase

Gemeten op de uitgeleverde JSON van `uitvoer/voorbeelden-ronde3/`, met `dimensioneerPv()` opnieuw aangeroepen op diezelfde JSON:

| rapportage | dakmodule (`modules.mjs`) | blad 1 (`module-samenvatting.mjs`) | `dimensioneerPv()` |
|---|---|---|---|
| 05 Utrechtseweg 310 Arnhem | **91,8 kWp** · 86.108–92.862 kWh | **101 kWp · 95 MWh** | **100,8 kWp · 94.586 kWh** |
| 07 Vijzelstraat 68 Amsterdam | **555,4 kWp** · 523.187–548.885 kWh | **590 kWp · 555 MWh** | **589,5 kWp · 555.324 kWh** |
| 13 Kerkstraat 1 Cuijk | **7,5 kWp** · 7.830–13.175 kWh | **14 kWp · 15 MWh** | **13,9 kWp · 14.522 kWh** |
| 09 Appartementencomplex Nijmegen | 95,6 kWp · 90.151 kWh | 96 kWp · 90 MWh | **ok:false** — "de dakmodule draagt geen leesbaar dakoppervlak" |
| 12 Winkelcentrum Rotterdam | 29,5 kWp · 28.055 kWh | — | **ok:false** — idem |

Tussenstappen van de afwijking (synthetisch zadeldak, 0 m² plat / 400 m² schuin, 1.083 kWh/kWp):

```
dakmodule      bruikbaar plat 0 + schuin 240/2 = 120 m² → 25,2 kWp → 27.292 … 49.125 kWh
samenvatting   400 × 0,60 × 0,21                        → 50,4 kWp → 54.583 kWh  (= 55 MWh)
dimensioneerPv ok:false   (geen regel 'Dakoppervlak totaal' bij één dakdeel)
```

De oorzaak van de twee eerste kolommen: `modules.mjs:629-633` halveert het schuine deel (één dakschild) en waardeert het tweede schild op 80 % (`modules.mjs:676-678`). `module-samenvatting.mjs:54-58` en `businesscase.mjs:132-133` doen géén van beide; zij rekenen `opp_dak_totaal_m2 × 0,60 × 0,21` en vermenigvuldigen met de volle zuidopbrengst.

De oorzaak van `ok:false`: `modules.mjs:468` drukt de regel `Dakoppervlak totaal` alleen af wanneer er twee dakdelen zijn. Bij één dakdeel heten de regels `Plat dakdeel` en `Daktype`. `dakUit()` in `businesscase.mjs:113-121` zoekt uitsluitend in `b.regels` op `/dakoppervlak/i` — het getal staat dan wél in het `rekenstap`-blok (`b.stappen`), waar niet wordt gekeken.

### 3 · Narekening batterij en piekafvlakking

Gemeten door `piek()`, `dimensioneerBatterij()` en `dimensioneerPeakshaving()` aan te roepen (piek 310 kW, contract 250 kW):

```
piek()                 piek_kw 310 · transportvermogen_kw 250 · boven_contract_kw 60
dimensioneerBatterij() 310 × 0,20 = 62,0 kW · 62 × 2 h = 124,0 kWh · grondslag PIEKAFTOPPING
dimensioneerPeakshaving() piek_na 248 kW · onder_contract true
narekening             310 − 62 = 248 · 248 ≤ 250 → JA
```

**Het gemeten geval uit mijn opdracht klopt rekenkundig.** 310 − 62 = 248 en 248 < 250. De doccommentaar op `businesscase.mjs:528-530` is juist.

Maar het klopt bij toeval. Tegenvoorbeeld, zelfde piek, contract 200 kW:

```
boven_contract_kw 110 · aftopping blijft 62,0 kW · kwh blijft 124,0 · piek_na 248 · onder_contract FALSE
```

`boven_contract_kw` wordt op `businesscase.mjs:216` berekend en daarna nergens gebruikt. De batterij wordt op 20 % van de piek gedimensioneerd (`businesscase.mjs:236-237`), niet op de gemeten overschrijding.

Tweede grondslag, teruglevering (80.000 kWh/jaar):

```
80.000 / 365 = 219 kWh per dag gemiddeld → × 0,5 = 109,6 kWh   (businesscase.mjs:258-261)
```

### 4 · Narekening eigengebruik

```
verbruik  20.000 · opwek 100.000 → bovengrens 0,20 → deel 0,20   ← het plafond wordt de waarde
verbruik  50.000 · opwek 100.000 → bovengrens 0,50 → deel 0,35
verbruik 100.000 · opwek  80.000 → bovengrens 1,00 → deel 0,35
```

`businesscase.mjs:336-337`: `deel = Math.min(bovengrens, 0,35)`. Geen enkele ingang van `eigengebruik()` (`businesscase.mjs:320`) kent `batterij` of `ems`.

### 5 · Narekening NCW

`businesscase.mjs:486`: `factor = (1 − 1,06^−15) / 0,06 = 9,712`. Correct als annuïteitenfactor. Beschouwingsperiode 15 jaar, grond: *"de gangbare beschouwingsperiode voor een zonnestroominstallatie"* (`businesscase.mjs:85-87`), toegepast op een investering waarin `invoer.batterij` zit (`businesscase.mjs:388`).

### 6 · Eenhedenscan

Doorlopen: `prijsstaffels.json` (32 posten, eenheid per post gelezen), `modules.mjs`, `module-samenvatting.mjs`, `businesscase.mjs`, `financieel.mjs`, `offerte/contract.mjs`, `capaciteit/model.mjs`.

- `module-samenvatting.mjs:91` en `:315` — kWh → MWh via `/1000`. Correct.
- `capaciteit/model.mjs:261-273` — `getalUitCel()` haalt de punt alleen weg als er óók een komma staat, met de gemeten reden erbij. Correct en zorgvuldig.
- `offerte/contract.mjs:69-73` — eenheid per oplossing: zon kWp, batterij kWh, peakshaving kW. Correct.
- `businesscase.mjs:237` + `offerte/contract.mjs:175` — `kw × uren = kwh`, en de offerteregel draagt beide. Correct.
- `prijsstaffels.json` — `batterij_investering_per_kwh` = "per kWh **bruikbare** capaciteit"; `laadstation_dc_investering_per_kw` = per kW stationvermogen; `sprila_batterij_max_kwh` in kWh. Geen enkele post verwart kW met kWh.

**Ik heb geen kW/kWh-, kWp/kW- of MW/MWh-verwisseling gevonden.** Dat punt uit mijn opdracht levert geen bevinding.

### 7 · Netcongestie

- `capaciteit/model.mjs:104-110` — `NIVEAU` kent POSTCODE, VOEDINGSGEBIED, CONGESTIEGEBIED, GEMEENTE; `AANSLUITING` staat er met opzet niet in.
- `capaciteit/model.mjs:115-134` — afname en teruglevering apart, 'opwek'/'invoeding' → TERUGLEVERING op één plek.
- `capaciteit/index.mjs:629-659` — vier waarden: twee richtingen × twee netvlakken (MIDDENSPANNING_RNB / HOOGSPANNING_TENNET), nooit samengevoegd, met de gemeten reden erbij (7532CC).
- `capaciteit/index.mjs:672-675` — de gebiedstelling blijft een gebiedstelling; blad 1 van rapportage 05 draagt letterlijk `gebiedsstand 2026-10-30`.
- `oplossingen.mjs:824-825` — *"Dat een gebied als congestiegebied is aangewezen, betekent overigens niet dat er op een bestaande aansluiting geen ruimte is."* Vakinhoudelijk juist.
- `data/inhoud/sector/bedrijventerreinen.json` — *"Wat een hub niet doet: hij creëert geen extra gecontracteerd transportvermogen en verhoogt geen enkele aansluitwaarde."* Juist. De zes regionale netbeheerders worden correct genoemd.

**Het onderscheid regionaal/landelijk en afname/teruglevering is inhoudelijk juist gebruikt.** Eén randgeval blijft over (bevinding 12).

### 8 · Warmtepomp, airco, klimaat

Gezocht op `cop`, `scop`, `seer`, `rendement`, `rondgang`, `cyclus`, `DoD`, `ontlaaddiepte` over `scripts/`, `api/`, `data/`.

**Er bestaat geen enkele COP-, SCOP- of SEER-aanname in deze codebase, en geen vermogen per m² of per woning.** `oplossingen.mjs:693-718` (warmtepomp) en `:656-690` (klimaat) weigeren expliciet: *"Wij zeggen daarom niets over vermogen, opbrengst of terugverdientijd."* Dat is de juiste uitkomst bij de gegevens die de engine heeft. Er is dus geen onjuiste COP-aanname te vinden — er is er geen.

In de kennislaag heb ik de twee normatieve getallen nagekeken: `data/inhoud/oplossing/verduurzaming-bedrijfspanden.json` regels 47-49 en 209/233 scheiden **primair fossiel energiegebruik** (225 kWh/m²/jaar, labelplicht kantoren) correct van **werkelijk energiegebruik** (70 kWh/m²/jaar, Paris Proof/WEii), inclusief de waarschuwing dat een goed label die grens kan overschrijden. Dat is de verwarring die hier vaak fout gaat en die is hier juist. De energiebesparingsplichtdrempels (50.000 kWh / 25.000 m³) en de 3×80 A-grens voor kleinverbruik (`data/inhoud/kennis/netaansluiting-aanvragen.json`) zijn ook juist.

### 9 · De elf oplossingen van §31

`docs/strategisch-dossier/01-opdracht-final-completion.md:911-927` noemt er elf. `oplossingen.mjs:903-916` kent twaalf beoordelaars; de twaalfde is `warmtepomp`. De inhoudelijke claims per oplossing zijn gecontroleerd tegen `VIBE_LEVERING` (`oplossingen.mjs:71-164`) en `CONGESTIERICHTING` (`kansen/regels.mjs:248-261`).

---

## Bevindingen

### KRITIEK 1 — blad 1 noemt een opbrengst boven de bovengrens van de dakmodule in hetzelfde rapport

`scripts/rapport/module-samenvatting.mjs:54-67` tegenover `scripts/rapport/modules.mjs:629-641` en `:676-678`.
Grond: **METING** (uitgeleverde rapportages 05, 07 en 13).

Blad 1 rekent `opp_dak_totaal_m2 × 0,60 × 0,21` en waardeert dat op de volle zuidopbrengst. De dakmodule halveert het schuine deel — want een zadeldak heeft twee schilden en die kunnen niet allebei op het zuiden liggen — en waardeert het tweede schild op 80 %. In drie van de vier uitgeleverde rapportages met een schuin dakdeel staat op blad 1 een getal **boven de eigen bovengrens** van blad 4:

- 05: blad 1 **95 MWh**, dakmodule bovengrens 92.862 kWh. Vermogen 101 tegen 91,8 kWp (+10 %).
- 07: blad 1 **555 MWh**, dakmodule bovengrens 548.885 kWh. Vermogen 590 tegen 555,4 kWp (+6 %).
- 13: blad 1 **14 kWp / 15 MWh**, dakmodule **7,5 kWp / 7.830–13.175 kWh**. Factor **1,87** op het vermogen.

Beide bestanden dragen in hun koptekst de belofte dit te voorkomen (`module-samenvatting.mjs:41-44`, `businesscase.mjs:56-59`: *"twee verschillende kWp voor hetzelfde dak in één document is het duurste wat dit rapport kan doen"*). Er is één plek gelijkgetrokken — de twee constanten — en niet de regel die ertussen zit.

**Wat het zou moeten zijn:** blad 1 en de businesscase horen het kWp van de dakmodule over te nemen in plaats van opnieuw uit te rekenen. Technisch: de dakmodule hoort `kwp_onder`, `kwp_boven`, `kwh_onder` en `kwh_boven` als veld terug te geven, en de twee andere lagen horen die te lezen. Een tweede rekenpad voor dezelfde grootheid is hier de fout zelf, niet het verschil. Dat `modules.mjs:620-628` de halvering invoerde met de notitie *"Een factor twee, op elk zadeldak in Nederland"* maakt dit een regressie van een al eens gevonden fout, één verdieping hoger.

### KRITIEK 2 — de offerte prijst een systeem dat volgens de dakmodule niet op het dak past

`scripts/rapport/businesscase.mjs:132-134` → `scripts/rapport/offerte/contract.mjs:170`.
Grond: **METING**.

`dimensioneerPv()` maakt dezelfde ongecorrigeerde rekenstap als bevinding 1, en `kwp_nieuw` gaat ongewijzigd naar de offerteregel *"Zonnestroominstallatie, X kWp opgesteld vermogen"* en naar `pv_investering_per_kwp` in `financieel.mjs:589`. Gemeten op rapportage 13: de offerte wordt opgesteld op **13,9 kWp** terwijl de dakmodule van hetzelfde pand **7,5 kWp** op het gunstig georiënteerde vlak zegt.

**Wat het zou moeten zijn:** de offerte hoort op de ondergrens van de dakmodule te staan, niet boven haar bovengrens. Een offerte die 85 % meer vermogen prijst dan er op het gunstige dakvlak past, kan alleen worden uitgevoerd door de helft op een noordvlak te leggen — en dat levert volgens de eigen meting in `modules.mjs:637` 554 in plaats van 1.083 kWh/kWp, oftewel de helft van de geoffreerde opbrengst. Dit is de bevinding met het directste klantgevolg van deze review.

### KRITIEK 3 — de businesscase weigert op élk dak van één soort, en dat is juist het Vibe-dak

`scripts/rapport/businesscase.mjs:113-121` tegenover `scripts/rapport/modules.mjs:468`.
Grond: **METING**.

`dakUit()` zoekt het dakoppervlak op het label `/dakoppervlak/i` en kijkt alleen in `b.regels`. `modules.mjs:468` drukt `Dakoppervlak totaal` alleen af wanneer er twee dakdelen boven 1 m² zijn — bij één dakdeel heten de regels `Plat dakdeel` en `Daktype`. Het getal staat dan in het `rekenstap`-blok onder `Dakoppervlak uit het 3D-model`, in `b.stappen`, waar niet wordt gezocht.

Gemeten op de uitgeleverde set: rapportage **09** (appartementencomplex, 759 m² plat) en **12** (winkelcentrum, 234 m² plat) geven `ok:false — "de dakmodule draagt geen leesbaar dakoppervlak"`, terwijl de dakmodule van diezelfde rapportages 95,6 respectievelijk 29,5 kWp afdrukt. Gevolg: geen PV-invoer, dus geen `invoer.pv`, dus geen opbrengstwaarde, geen besparing, geen terugverdientijd, geen NCW en geen offerteregel — op een volledig plat dak, de archetypische Vibe-locatie (distributiehal, winkelcentrum, VvE-complex).

**Wat het zou moeten zijn:** het dakoppervlak hoort niet uit een gerenderd label te worden teruggelezen. De dakmodule hoort het als veld te leveren (zie bevinding 1); zolang dat niet zo is, moet `dakUit()` óók `b.stappen` lezen en moet `Plat dakdeel` + `Schuin dakdeel` als som gelden. Dat de weigering een nette reden geeft, maakt het niet minder een stille uitval: de weigering is onwaar — het dak ís gemeten.

### HOOG 4 — de batterij wordt niet op de overschrijding gedimensioneerd maar op een vast deel van de piek

`scripts/rapport/businesscase.mjs:236-237`, tegenover `:216`.
Grond: **METING** + **VAKKENNIS**.

`boven_contract_kw` (piek − gecontracteerd transportvermogen) wordt berekend en daarna niet gebruikt. De aftopping is `piek × 0,20`. In het gemeten geval valt dat goed uit: 62 ≥ 60, dus 248 < 250. Bij contract 200 kW is de benodigde aftopping 110 kW, topt het model nog steeds 62 kW af en komt `onder_contract` op `false` — zonder dat er ergens staat dat de maat te klein is om het doel te halen.

**Wat het zou moeten zijn (VAKKENNIS):** peakshaving wordt gedimensioneerd op de **overschrijding** en niet op de piek. Vermogen = (hoogste kwartierpiek − gecontracteerd transportvermogen) + marge; energie = de oppervlakte boven die grens over het langste overschrijdingsinterval, af te lezen uit dezelfde kwartierreeks waaruit de piek al komt. De 2 uur is dan geen ontwerpkeuze meer maar een meting. Zolang 20 % wordt aangehouden, hoort er bij `onder_contract: false` expliciet te staan welk vermogen en welke capaciteit nodig zouden zijn om wél onder het contract te komen — nu leest de uitkomst als een dimensionering terwijl zij het doel niet haalt.

### HOOG 5 — de aansluiting en de teruglevercongestie stellen geen bovengrens aan de PV-maat

`scripts/rapport/businesscase.mjs:125-161`.
Grond: **METING** + **VAKKENNIS**.

`dimensioneerPv()` kent precies één bovengrens: het dak. `gegevens.transportvermogen_kw` is in niveau 2 beschikbaar en wordt uitsluitend door `piek()` gebruikt; de gemeten congestiestand (`beperkt_teruglevering`) wordt in de dimensionering niet gelezen. Gemeten: rapportage 05 draagt op blad 1 `afname beperkt, terug beperkt` en de businesscase dimensioneert op datzelfde pand 100,8 kWp zonder enige vermogensbegrenzing. Er is nergens een omvormervermogen, een AC-vermogen of een DC/AC-verhouding: `kwp` wordt direct als vermogen doorgegeven aan prijs en offerte.

**Wat het zou moeten zijn (VAKKENNIS):** het terugleververmogen van een PV-installatie moet binnen het gecontracteerde transportvermogen voor invoeding blijven; daarboven is een nieuwe of gewijzigde transportovereenkomst nodig, en in een gebied met een beperking op teruglevering is die er juist niet. De dimensionering hoort daarom `min(dakgrens, aansluitgrens)` te zijn, met de bindende grens benoemd. Praktisch: een AC-vermogen (kWp ÷ DC/AC-verhouding, in de zakelijke praktijk 1,1–1,3) hoort in de uitkomst én in de offerte te staan, want dát is het getal dat de netbeheerder bij een capaciteitstoets nodig heeft. Nu kan er een systeem worden geoffreerd dat niet mag leveren.

### HOOG 6 — geen rondgangsrendement en geen ontlaaddiepte: 124 kWh aan de meter wordt geprijsd als 124 kWh bruikbare capaciteit

`scripts/rapport/businesscase.mjs:237` tegenover post `batterij_investering_per_kwh` in `data/prijzen/prijsstaffels.json`.
Grond: **METING** (geen van `rondgang|rendement|DoD|ontlaaddiepte|cyclus` komt in `scripts/rapport/` voor) + **VAKKENNIS**.

`kwh = afTeToppen × 2` is de energie die de batterij áán de meter moet afgeven. De prijspost heet letterlijk "per kWh **bruikbare** capaciteit". Tussen die twee zit het rondgangsrendement en de ontlaaddiepte, en die staan nergens in deze codebase.

**Wat het zou moeten zijn (VAKKENNIS):** een commerciële Li-ion-batterij haalt AC-AC, inclusief omvormer, een rondgangsrendement van circa 85–90 %, en de bruikbare ontlaaddiepte is circa 90–95 % van het nameplate-vermogen. Om 124 kWh áf te geven is dus circa 145–160 kWh nameplate nodig: de maat én de investering zijn hier circa 15–25 % te laag. Er is bovendien geen cycli-aanname en geen capaciteitsverlies over de tijd, dus de maat van jaar 1 geldt impliciet vijftien jaar (zie bevinding 7).

### HOOG 7 — de beschouwingsperiode van een zonnestroominstallatie wordt op een investering inclusief batterij toegepast

`scripts/rapport/businesscase.mjs:85-87` en `:481-506`, met `:388`.
Grond: **METING** + **VAKKENNIS**.

`levensduurJaar: 15` draagt als grond letterlijk *"de gangbare beschouwingsperiode voor een **zonnestroominstallatie**"*. De NCW rekent met die 15 jaar over de hele besparing, terwijl `invoer.batterij` (en `invoer.ems`) in dezelfde investering zitten. De grondslag (`:502-505`) noemt vier weggelaten posten en stelt dat drie ervan de uitkomst gunstiger zouden maken — dat is juist — maar vervanging binnen de beschouwingsperiode staat er niet bij, en `financieel.mjs:774` noemt alleen de omvormer.

**Wat het zou moeten zijn (VAKKENNIS):** een stationaire Li-ion-batterij heeft een technische levensduur in de orde van 10–15 jaar of circa 6.000 cycli, waarna de bruikbare capaciteit typisch rond 60–70 % ligt. Vijftien jaar besparing afzetten tegen één batterijaankoop is daarmee te gunstig. Of de beschouwingsperiode wordt per component gezet, of er komt een vervangingspost in jaar 10–12 in de kasstroom, of de NCW wordt op de PV-investering alleen gerekend en de batterij apart. Dat de kern geen degradatie kent is netjes benoemd; dat de batterij vijftien jaar meegaat is een stille aanname.

### HOOG 8 — de ondergrens van de dakbandbreedte is het gunstigste geval, niet de ondergrens

`scripts/rapport/modules.mjs:629-641` en `:685-699`.
Grond: **METING** (de PVGIS-waarden staan in de code) + **VAKKENNIS**.

De bandbreedte heeft als ondergrens "één dakschild" en als bovengrens "beide schilden bij 80 %". Beide worden gewaardeerd op de **zuidopbrengst**. De 3DBAG geeft geen oriëntatie, dus dat ene schild hoeft niet op het zuiden te liggen.

**Wat het zou moeten zijn (VAKKENNIS, met de eigen metingen uit `modules.mjs:634-637`):** bij een oost-west gericht zadeldak levert het beste schild 833–864 in plaats van 1.083 kWh/kWp. Voor het synthetische zadeldak hierboven: 25,2 kWp × circa 850 = circa 21.400 kWh, oftewel **onder de afgedrukte ondergrens van 27.292 kWh**. Een band waarvan de ongunstige helft van de mogelijkheden buiten valt, is geen band. De ondergrens hoort de ongunstige oriëntatie te dragen (één schild × oost/west-opbrengst) en de bovengrens het huidige getal; dan omvat de band wat er werkelijk kan gebeuren. Nu leest een lezer de ondergrens als "slechtste geval" terwijl het het beste geval is.

### MIDDEL 9 — bij een ruim bemeten dak wordt een onbereikbaar plafond als waarde gebruikt

`scripts/rapport/businesscase.mjs:332-337`.
Grond: **METING** + **VAKKENNIS**.

`deel = min(bovengrens, 0,35)`. Gemeten: verbruik 20.000 kWh tegen opwek 100.000 kWh geeft `deel = 0,20`, exact de bovengrens. De commentaarregel direct erboven zegt zelf waarom dat niet kan: *"maar alleen als opwek en verbruik op hetzelfde moment vallen, en dat doen zij niet"*. In dit regime — PV ruim groter dan het verbruik, precies waar de businesscase het zwakst is — wordt dus 100 % gelijktijdigheid aangenomen.

**Wat het zou moeten zijn (VAKKENNIS):** bij een jaarverbruik van 20 % van de opwek is het realistische eigengebruiksdeel zonder opslag circa 10–15 % van de productie, niet 20 %. De bovengrens hoort met een gelijktijdigheidsfactor te worden verlaagd (bij een dagprofiel zonder opslag in de orde van 0,6–0,8 van die bovengrens), of de uitkomst hoort als bovengrens te worden gelabeld in plaats van als waarde. Nu leest hij als een berekening.

### MIDDEL 10 — het eigengebruiksdeel reageert niet op de batterij en niet op het EMS, terwijl de aanname zelf zegt "zonder opslag en zonder sturing"

`scripts/rapport/businesscase.mjs:70-74`, `:320-348`, `:409`, met `financieel.mjs:681`.
Grond: **METING** + **VAKKENNIS**.

`eigengebruikZonderData` draagt als grond *"een gangbaar eigengebruiksdeel voor een bedrijfspand **zonder opslag en zonder sturing**"*. `eigengebruik()` kent geen ingang `batterij` of `ems`, en het scenario *'met EMS'* (`:409`) zet `ems: true` zonder het eigengebruiksdeel te verschuiven. `financieel.mjs:681` waardeert elke kWh als `deel × afnametarief + (1 − deel) × teruglevertarief` en noemt dat verschil zelf *"een factor drie of meer"*.

Gevolg: batterij en EMS kosten geld en leveren in dit model niets. De doccommentaar op `businesscase.mjs:538-548` schrijft die scheefheid volledig toe aan de ontbrekende prijspost per kW transportvermogen. Dat is een incomplete diagnose van de eigen bevinding: de tweede en in euro's vaak grotere batterijopbrengst voor een bedrijfspand is het verschuiven van kWh van het teruglevertarief naar het afnametarief, en die ontbreekt niet in het prijsregister maar in het model.

**Wat het zou moeten zijn:** het eigengebruiksdeel hoort een functie te zijn van de aanwezigheid en de maat van de opslag en de sturing. VAKKENNIS, orde van grootte: een bedrijfspand met werkdagvraag en PV op circa 80 % van het jaarverbruik haalt zonder opslag typisch 50–70 % eigengebruik; een batterij van circa één dagoverschot tilt dat met circa 15–25 procentpunt. Zolang dat niet is gemodelleerd, hoort bij de terugverdientijd te staan dat de batterijopbrengst om **twee** redenen ontbreekt en niet om één.

### MIDDEL 11 — de batterijmaat uit de teruglevering rust op het jaargemiddelde per dag, niet op de dag die hem bepaalt

`scripts/rapport/businesscase.mjs:256-271`.
Grond: **METING** + **VAKKENNIS**.

`perDag = terug / 365`, daarna `× 0,5`. Gemeten: 80.000 kWh/jaar → 219 kWh/dag → 109,6 kWh.

**Wat het zou moeten zijn (VAKKENNIS):** teruglevering uit PV is in Nederland sterk seizoensgebonden; circa tweederde van de jaaropbrengst valt in april–september, en een heldere junidag levert ruwweg 1,6–1,9 × het jaargemiddelde per dag. Een batterij die het overschot van de maatgevende dag moet opnemen, is dus circa 1,6–1,9 × groter dan deze maat. Dividing door 365 maakt van een maatgevende dag een gemiddelde dag. Het voorbehoud op `:268-269` is juist maar benoemt de richting niet; dat hoort er wel bij, want een te kleine batterij is hier de uitkomst en niet de veilige kant.

### MIDDEL 12 — kleurcode 1 (GEEL) telt als "beperkt" en "knelt", terwijl de bron in hetzelfde bestand `congestie: false` zet

`scripts/rapport/capaciteit/model.mjs:169-180` tegenover `capaciteit/index.mjs:646-647` en `:709`, met `kansen/signalen.mjs:248`.
Grond: **METING**.

`KLEUR[1]` draagt de officiële definitie *"De netbeheerder verwacht (nog) geen tekort aan transportcapaciteit"* en `congestie: false`. Drie afleidingen rekenen GEEL toch mee: `beperkend()` zet `beperkt_afname`/`beperkt_teruglevering` op `true`, `congestiespreiding()` telt het pand onder `beperkt`, en de kansenlaag vuurt `congestie_afname_beperkt`. Via `matrix.mjs:136-148` wordt dat `URGENTIE.KNELPUNT` met de reden *"de netbeheerder meldt in dit gebied een beperking"*.

**Wat het zou moeten zijn:** geel is geen tekort. De bron kent drie standen die commercieel verschillen — ruimte (0), verhoogd risico zonder tekort (1), en tekort (2 en 3) — en de afleiding plet er twee tot één. Ofwel geel krijgt een eigen bak ("verhoogd risico, geen tekort"), ofwel de reden gaat mee met de kleur zodat er bij geel niet "meldt een beperking" staat maar de eigen definitie van de bron. Nu wordt een pand in een geel gebied in de portefeuilletelling geteld als een pand waar het knelt, en dat is strenger dan de netbeheerder zelf zegt.

### MIDDEL 13 — de 60 % benutting draagt stilzwijgend ook de rijafstand; de opgegeven grond noemt haar niet

`scripts/rapport/modules.mjs:617` en `module-samenvatting.mjs:46`, tegenover `module-gebied.mjs:83-89`.
Grond: **METING** + **VAKKENNIS**.

De grond van `bruikbaarDeel` is drie keer *"obstakels, randen en looppaden"*. De gebiedsmodule zegt over dezelfde fysica wél het juiste: *"Op een plat dak staan panelen in opgestelde rijen met tussenruimte, dus de ruimte die een kWp op een DAK kost is groter dan dit."*

**Wat het zou moeten zijn (VAKKENNIS):** de uitkomst van 0,60 × 0,21 = 0,126 kWp per bruto m² dak komt getalsmatig redelijk uit voor een plat dak met zuidgerichte rijen bij circa 12° — een paneeldichtheid van circa 0,22 kWp per m² moduleoppervlak maal een grondbedekkingsgraad van circa 0,55–0,6 — en past dus bij de 12° die `hellingVoorDak()` kiest. Maar dat is een toevallige samenloop van twee factoren waarvan er één iets anders beweert te zijn. Bij een oost-westopstelling is de grondbedekkingsgraad circa 0,85–0,95 en past er op hetzelfde dak circa 0,17–0,19 kWp per bruto m², dus circa 40 % méér vermogen bij een circa 10 % lagere opbrengst per kWp. Eén constante kan die twee opstellingen niet beide dragen. De grond hoort de rijafstand te benoemen, en de opstelling hoort een keuze in de uitkomst te zijn — dat is ook het gesprek dat op een plat dak werkelijk wordt gevoerd.

### MIDDEL 14 — de gelijktijdigheidsclaim in het hub-rekenvoorbeeld is te gunstig

`data/inhoud/sector/bedrijventerreinen.json`, alinea "Rekenvoorbeeld".
Grond: **METING** (tekst) + **VAKKENNIS**.

*"Achter één koppelpunt is de hoogste gelijktijdige vraag geen 300 kW, maar iets boven de hoogste individuele piek."*

**Wat het zou moeten zijn (VAKKENNIS):** de gelijktijdige vraag is het maximum over de tijd van de som van de drie profielen, en die som bevat ook de basislast van de twee deelnemers die op dat moment niet pieken. Voor een handvol gemengde zakelijke aansluitingen ligt de gelijktijdigheidsfactor in de praktijk rond 0,6–0,8; 3 × 100 kW geeft dan circa 180–240 kW, niet "iets boven 100 kW". De alinea hedget correct met *"Hoeveel precies, bepaalt de overlap in de kwartiersprofielen"* en met *"geen uitkomst van een locatie"*, maar de orde van grootte die blijft hangen is onjuist. "Ruwweg twee derde tot vier vijfde van de som" is het eerlijke bereik. Dit is klantgerichte tekst, dus de verwachting die hij zet, is de verwachting waarmee het gesprek begint.

### LAAG 15 — zon raakt volgens de richtingentabel alleen teruglevering

`scripts/rapport/kansen/regels.mjs:242` en `:258`.
Grond: **METING** + **VAKKENNIS**.

`zon: ['TERUGLEVERING']`, met de grond *"opwek moet ergens heen"*. Juist, maar niet volledig: PV achter de meter verlaagt óók de afname op daguren en is daarmee in een gebied met een beperking op **afname** een deel van de oplossing. Het gevolg is onderschatting en niet overschatting: in een gebied waar alleen de afname knelt, krijgt zon geen urgentie. Dat is de veilige richting, daarom LAAG. De framing bij een beperking op teruglevering (`matrix.mjs:143-148`: *"opwek kan hier niet zonder meer het net op"*) is inhoudelijk juist en leest als een rem, niet als een verkoopargument — dat is goed gedaan.

### LAAG 16 — twaalf oplossingen waar §31 er elf noemt, en de twaalfde heeft nul referenties

`scripts/rapport/oplossingen.mjs:903-916` en `:118-125`, tegenover `docs/strategisch-dossier/01-opdracht-final-completion.md:915-925`.
Grond: **METING**.

De toegevoegde oplossing is `warmtepomp`; §31 noemt `Klimaat` maar niet de warmtepomp apart. De module is hier opvallend eerlijk over: nul projecten in het eigen register, en in de eigen oplossingspagina's komt de warmtepomp *"uitsluitend voor als verbruiker die de piek verhoogt"*. Vakinhoudelijk is dat ook de juiste rol — een warmtepomp vergroot de elektrische afname en is dus eerder een aanleiding voor opslag en sturing dan een eigen propositie. Dat hij als dertiende oplossing in de rij staat terwijl hij nooit is geleverd en altijd op ONVOLDOENDE uitkomt, is geen onjuiste uitspraak, maar het verlengt de lijst met een regel die in elk rapport leeg blijft.

### LAAG 17 — er bestaat nergens een omvormervermogen

Zie bevinding 5 voor het gevolg; ik noem het apart omdat het ook los een gat is: `grep` op `omvormer|wisselrichter|ac_vermogen` over `scripts/rapport/` levert twee treffers, beide in commentaar of in een verbodspatroon. Een zonnestroomsysteem wordt in offerte en prijs uitsluitend in kWp uitgedrukt. Het AC-vermogen is het getal dat de netbeheerder bij een capaciteitstoets vraagt en dat de teruglevergrens bepaalt; het hoort in de uitkomst te staan.

---

## Wat ik niet heb kunnen meten

- **De volledige toetssuite (`node scripts/toets.mjs`).** Expliciet buiten scope gesteld in mijn opdracht: er lopen meer reviewers tegelijk op deze werkboom. NIET GEDRAAID.
- **De mutatieproef.** Idem, expliciet verboden. NIET GEDRAAID.
- **`bereken()` end-to-end met een goedgekeurde prijsversie.** Ik heb de eenheden en de sleutels van alle 32 posten van `data/prijzen/prijsstaffels.json` gelezen en de rekenpaden gevolgd, maar geen euro-uitkomst gedraaid. Reden: een businesscase draaien vraagt een prijsversie met goedkeuringsstatus en zou een euro-bedrag in deze review brengen; mijn opdracht verbiedt het publiceren van interne prijzen. De bedragen in de bevindingen hierboven zijn daarom nergens genoemd — alleen de post.
- **Een live PVGIS-aanroep.** Netwerk niet gebruikt. Ik heb de parameters in `bronnen.mjs:684` gelezen en de opgeslagen uitkomsten in de uitgeleverde rapportages (938–1.044 kWh/kWp bij 12° en 35°); die zijn realistisch. Of PVGIS vandaag dezelfde waarden geeft, is niet gemeten.
- **De HTML- en PDF-weergave van de businesscase en de offerte.** Ik heb de datastructuren gemeten, niet het gerenderde blad. Of een lezer het kWp van blad 1 en dat van de offerte naast elkaar ziet staan, heb ik dus niet visueel vastgesteld — wél dat de getallen verschillen.
- **De cycli per jaar van de batterij.** Niet te beoordelen omdat de aanname niet bestaat: `grep` op `cyclus|cycli|rondgang|rendement|DoD|ontlaaddiepte` over `scripts/rapport/` geeft nul treffers. Dat is bevinding 6, niet een meetbeperking.
- **De COP/SCOP-aannames van warmtepomp en airco.** Niet te beoordelen omdat zij niet bestaan: er is geen enkele COP-, SCOP- of SEER-waarde in deze codebase, en geen vermogen per m² of per woning. De beide oplossingen weigeren expliciet een vermogen te noemen. Dat is hier de juiste uitkomst, dus geen bevinding — maar het betekent ook dat ik over dit deel van mijn opdracht niets heb kunnen aantonen behalve de afwezigheid.
- **Of de 0,21 kWp/m² overeenkomt met het paneel dat Vibe werkelijk inkoopt.** `modules.mjs:618` noemt "circa 430 Wp"; welk paneel in de inkoop staat, is in deze repo niet te vinden. Bij een gangbaar 108-cels paneel van circa 1,95 m² en 430–450 Wp komt 0,22–0,23 kWp per m² moduleoppervlak uit, dus 0,21 is conservatief en niet onjuist.

---

## Eindoordeel

De vakinhoudelijke bodem van dit systeem is op de meeste punten beter dan gemiddeld: de opbrengst per kWp is realistisch en hellingscorrigeerd, de kleurcodes en definities van de capaciteitskaart zijn trouw overgenomen, afname en teruglevering en het regionale en landelijke net worden consequent apart gehouden, een gebiedsstand wordt nergens een uitspraak over een aansluiting, de 225 kWh/m² van de labelplicht wordt correct onderscheiden van de 70 kWh/m² van Paris Proof, en er is geen enkele kW/kWh- of MW/MWh-verwisseling te vinden. De warmtepomp- en klimaatoplossingen weigeren een vermogen te noemen in plaats van er een COP bij te verzinnen, en dat is bij deze gegevens het juiste antwoord. Het gemeten peakshaving-geval klopt rekenkundig: 310 − 62 = 248 en dat is onder 250. Daar tegenover staat één fout die drie keer voorkomt en die wel naar de klant gaat: het aantal kWp dat op een dak past, wordt op drie plekken onafhankelijk uitgerekend, en alleen de dakmodule corrigeert voor het feit dat de twee schilden van een zadeldak niet allebei op het zuiden liggen. Daardoor staat op blad 1 van drie van de vier uitgeleverde voorbeeldrapportages met een schuin dakdeel een jaaropbrengst **boven de bovengrens die blad 4 van hetzelfde rapport afdrukt** — bij Kerkstraat 1 Cuijk 14 kWp tegen 7,5 kWp, en 15 MWh tegen een band van 7,8 tot 13,2 MWh — en wordt de offerte op datzelfde ongecorrigeerde getal geprijsd. Dezelfde leesroute weigert bovendien volledig op elk dak dat uit één soort bestaat, waardoor de hele niveau-3 businesscase stil uitvalt op precies de platte daken waar deze propositie om draait. Daarnaast wordt de batterij op een vast deel van de piek gedimensioneerd in plaats van op de gemeten overschrijding die er in hetzelfde object al in staat, kent geen enkele laag een rondgangsrendement of een ontlaaddiepte, en stelt de aansluiting nergens een bovengrens aan het PV-vermogen. Dat zijn geen opmaakkwesties: het zijn getallen die een klant leest en waar een offerte op staat.

EINDOORDEEL ENERGIE-INHOUD = BEVINDINGEN (17)
