# Review 12 — Commerciële functionaliteit (§8 t/m §12)

Onafhankelijke review, ronde 3. Gebied: de drie rapportniveaus, de overgangen, de
offerte-integratie, de commerciële kwalificatie met zes assen, en de automatische opvolging.

**Basis:** `c513122` (`git rev-parse --short HEAD`). De werkboom is tijdens deze review door
parallelle sessies gewijzigd (`git status --porcelain` toonde bij aanvang alleen
`docs/strategisch-dossier/requirements.mjs`, bij afsluiting tien gewijzigde en drie
onbekende bestanden, waaronder `api/server.js` en `scripts/rapport/contracten.mjs`). Alle
metingen hieronder zijn gedaan op de inhoud zoals die op het moment van meten op schijf stond.
**Ik heb niets in de repository gewijzigd**; het enige bestand dat ik heb geschreven is dit rapport.
De probescripts staan buiten de repo, in een eigen tijdelijke map.

---

## Wat ik heb gemeten

### 0 · De toetsen van dit gebied (bestaande suite, niet de volledige suite)

```
$ node --test "api/test/intern-niveaus.test.mjs"
ℹ tests 49
ℹ pass 49
ℹ fail 0
ℹ duration_ms 233.824167

=== api/test/niveauketen.test.mjs            ℹ tests 20  ℹ pass 20  ℹ fail 0
=== api/test/lead-assen.test.mjs             ℹ tests 17  ℹ pass 17  ℹ fail 0
=== scripts/rapport/offerte/test/contract.test.mjs   ℹ tests 21  ℹ pass 21  ℹ fail 0
=== scripts/rapport/test/businesscase.test.mjs       ℹ tests 25  ℹ pass 25  ℹ fail 0
=== scripts/rapport/test/niveaus.test.mjs            ℹ tests 23  ℹ pass 23  ℹ fail 0
=== scripts/rapport/test/kansen.test.mjs             ℹ tests 36  ℹ pass 36  ℹ fail 0
=== scripts/rapport/kansen/test/congestie-signalen.test.mjs  ℹ tests 17  ℹ pass 17  ℹ fail 0
=== api/test/opvolging.test.mjs              ℹ tests 44  ℹ pass 44  ℹ fail 0
```

Alle 232 toetsen van dit gebied zijn groen. Alles wat hieronder staat, is dus gevonden **naast**
een groene suite.

### 1 · De vijandige probes

Vier probescripts in `$(mktemp -d)` buiten de repo, elk met een eigen express-app op
127.0.0.1 (poorten 45311, 45313, 45317, 45319, 45321 — alle boven 45000, alle door mijzelf
gestart en met `server.close()` beëindigd), met `RAPPORT_OPSLAG` naar een eigen tijdelijke map
en met `maakGeisoleerdeOmgeving()` uit `api/rapport/opvolging.js` als adapterbron. Fixture: één
rapportage met vijf GEREED-modules en een `rapport.json` met een dakmodule (kenmerk
`Dakoppervlak totaal = 1.200 m²`, rekenstap `938 kWh per kWp per jaar`). De projectprijzen zijn de
toetswaarden uit `scripts/rapport/offerte/test/contract.test.mjs`; het zijn geen prijzen van Vibe
Energy en ik noem hier geen enkel registerbedrag.

#### De niveaupoort: overslaan, injecteren, direct naar de offerte

```
[P1] POST /offerte op een VERS dossier → 409 {"ok":false,"waarom":"van 'RAPPORTAGE_VERSTREKT' kan het gesprek naar UITGENODIGD_VOOR_GEGEVENS of AFGEWEZEN, niet naar 'OFFERTE_IN_VOORBEREIDING'"}

[P2] POST /businesscase op niveau 1 → 409
[P2] lichaam: {"ok":false,"waarom":"dit dossier staat op niveau 1 (Eerste energieanalyse); een businesscase vraagt niveau 3","nog_nodig":[{"sleutel":"aansluiting", … }]}

[P3] POST /gegeven met geïnjecteerde velden → 200
[P3] dossiersleutels na opslag: rapport_id,gesprek,niveau,gegevens,versies,uploads,businesscase,technische_review,financiele_review,toegewezen_aan,vervolgactie,historie
[P3] gesprek: RAPPORTAGE_VERSTREKT | niveau-veld: 1 | businesscase: null | technische_review: null
[P3] afgeleid niveau uit de route: 1
[P3] en direct verzetten naar OFFERTE_IN_VOORBEREIDING → 409 {"ok":false,"waarom":"van 'RAPPORTAGE_VERSTREKT' kan … niet naar 'OFFERTE_IN_VOORBEREIDING'"}
```

Het meegestuurde `niveau: 3`, `gesprek: 'BUSINESSCASE_GEREED'`, `businesscase`,
`technische_review` en `financiele_review` landen **niet** in het dossier. De poort houdt hier.

#### De niveauladder is niet monotoon (`stand()` rechtstreeks)

```
[A] alleen kwartierdata + aansluiting, kwalificatie heeft_zonnepanelen:false
    vervulde_vereisten: ["kwartierdata","transportvermogen","installaties","bestaande_opwek","dakconstructie"]
    haalbaar: [{"n":1,"ok":true,"mist":[]},{"n":2,"ok":false,"mist":["jaarnota"]},{"n":3,"ok":true,"mist":[]}]
    hoogste_niveau: 3

[A] alle vijf kerngegevens
    vervulde_vereisten: ["jaarnota","kwartierdata","transportvermogen","installaties","bestaande_opwek","dakconstructie"]
    haalbaar: [{"n":1,"ok":true,"mist":[]},{"n":2,"ok":true,"mist":[]},{"n":3,"ok":true,"mist":[]}]
    hoogste_niveau: 3
```

En via de routes, met de volledige keten erbij:

```
[F2] verzet→UITGENODIGD_VOOR_GEGEVENS: 200 "UITGENODIGD_VOOR_GEGEVENS"
[F2] gegeven kwartierdata: 200 | aansluiting: 200
[F2] gesprek: UITGENODIGD_VOOR_GEGEVENS | niveau: 3 | voortgang: "3 van de 15 gegevens die een individuele analyse nodig heeft"
[F2] verzet→GEGEVENS_ONTVANGEN: 200
[F2] verzet→ANALYSE_GEREED: 200 "ANALYSE_GEREED"
[F2] POST /businesscase → 200 | investering: 144584 | tvt: 11.9 | niveau: 3
[F2] gesprek in de opslag NA de businesscase: ANALYSE_GEREED | businesscase vastgelegd: true
```

#### A/B: verandert de niveau-2-gegevensverzameling de bedragen?

```
[AB] ALLEEN kwartierdata + aansluiting (niveau 2 NIET haalbaar): niveau 3 · 3 van de 15 gegevens
     vastgelegde businesscase: {"investering":144584,"besparing_per_jaar":12102,"terugverdientijd_jaar":11.9,"netto_contante_waarde":-27046}
     eigengebruik: {"deel":0.35,"gemeten":false,"waarom":"een gangbaar eigengebruiksdeel voor een bedrijfspand zonder opslag en zonder sturing. MET kwartierdata wordt dit gerekend in plaats van aangenomen","ontbreekt":["jaarverbruik"]}
     voorbehouden: [{"vereiste":"dakconstructie","uit_module":"dak","voorbehoud":"Het bruikbare dakoppervlak komt uit de dakmodule …"}]

[AB] alle vijf kerngegevens (niveau 2 haalbaar): niveau 3 · 6 van de 15 gegevens
     vastgelegde businesscase: {"investering":144584,"besparing_per_jaar":12102,"terugverdientijd_jaar":11.9,"netto_contante_waarde":-27046}
     eigengebruik: {"deel":0.35,"gemeten":false,"bovengrens_uit_jaartotalen":1,"waarom":"uw jaarverbruik (480000 kWh) tegen de opwek (141826 kWh) geeft een bovengrens van 100 %; zonder kwartierdata rekenen wij met de lagere van die bovengrens en de ontwerpaanname van 35 %", …}
     voorbehouden: [{"vereiste":"dakconstructie", …}]
```

Dezelfde vier bedragen, met twee en met vijf aangeleverde gegevens.

#### De reviews: twee keer AFGEKEURD

```
[P4] keten met twee AFGEKEURDE reviews
  verzet→ANALYSE_GEREED: 200 | niveau nu: 3
  POST /businesscase: 200 | vastgelegd investering (type): number
  verzet→BUSINESSCASE_GEREED: 200
  review technisch akkoord=false: 200 | financieel akkoord=false: 200
  >>> verzet→OFFERTE_IN_VOORBEREIDING met twee AFGEKEURDE reviews: 200 | gesprek: OFFERTE_IN_VOORBEREIDING
  >>> POST /offerte vanuit OFFERTE_IN_VOORBEREIDING: 409 {"ok":false,"waarom":"van 'OFFERTE_IN_VOORBEREIDING' kan het gesprek naar AFGEROND of BUSINESSCASE_GEREED of AFGEWEZEN, niet naar 'OFFERTE_IN_VOORBEREIDING'"}
  verzet terug→BUSINESSCASE_GEREED: 200
  POST /offerte met twee AFGEKEURDE reviews (vanuit BUSINESSCASE_GEREED): 422 {"ok":false,"waarom":"een offerte vraagt een technische EN een financiële goedkeuring, elk met de naam van wie hem gaf. Nu: technisch ONTBREEKT, financieel ONTBREEKT"}
  POST /offerte met twee GOEDGEKEURDE reviews: 200 | regels: 2
```

En de opvolging op datzelfde dossier:

```
[H2] aanleidingen voor OFFERTEVOORBEREIDING: [{"index":4,"op":"2026-12-03T15:13:18.077Z","beschrijving":"BUSINESSCASE_GEREED","aanleiding":"OFFERTEVOORBEREIDING@4:BUSINESSCASE_GEREED","geldigNu":true}]
[H2] plan.open: ["OFFERTEVOORBEREIDING"]
[H2] plan.geblokkeerd: ["ONTVANGSTBEVESTIGING: er is geen e-mailadres bekend …","UITNODIGING_ADVIESGESPREK: er is geen e-mailadres bekend …"]
[H2] POST /opvolging OFFERTEVOORBEREIDING → 200 {"ok":true,"actie":"OFFERTEVOORBEREIDING", …}

[T] POST /opvolging OFFERTEVOORBEREIDING bij twee AFGEKEURDE reviews → 200 | ok: true
[T] taak: "Offerte voorbereiden — Probestraat 1"
[T] toelichting (volledig):
-----
Dossier -y4Lf4b9uaeXd4U6711o4A heeft een businesscase en twee vastgelegde reviews:
technisch door T. Techneut, financieel door F. Financieel.
Daarmee mag de offertevoorbereiding beginnen.

DEZE TAAK ZET DE STAND NIET VERDER. §10 houdt menselijke goedkeuring voor een
definitieve commerciële offerte, en de overgang naar OFFERTE_IN_VOORBEREIDING
draagt in de historie de naam van wie hem zette. …
-----
[T] komt het woord AFGEKEURD of akkoord in de taak voor? false
[T] verzet→OFFERTE_IN_VOORBEREIDING met twee AFGEKEURDE reviews: 200 | gesprek: OFFERTE_IN_VOORBEREIDING
[T] het overzicht toont dit dossier als: {"rapport_id":"-y4Lf4b9uaeXd4U6711o4A","gesprek":"OFFERTE_IN_VOORBEREIDING","niveau":3,"niveaulabel":"Technische en financiële businesscase","aangelegd":true,"toegewezen_aan":null,"gegevens_gereed":5,"offerte_overdracht":null}
```

De bevindingen van beide reviews waren letterlijk `"AFGEKEURD: de dakconstructie draagt dit niet"`
en `"AFGEKEURD: dit rendeert niet"`.

#### De gemeten piek, ongevalideerd

```
[P7] GET /businesscase?piek_kw=abc   → 200 | piek.ok: false | piek_kw: null
[P7] GET /businesscase?piek_kw=-500  → 200 | piek.ok: true | piek_kw: -500 | bron: ["-500 kW gelezen uit uw kwartierdata (kwartier.csv)","250 kW gecontracteerd, door u opgegeven"]
[P7] GET /businesscase?piek_kw=1e9   → 200 | piek.ok: true | piek_kw: 1000000000
[P7] GET /businesscase?piek_kw=0     → 200 | piek.ok: true | piek_kw: 0

[G] piek_kw=-500 → 200 | batterij: {"ok":true,"kw":-100,"kwh":-200,"grondslag":"PIEKAFTOPPING","grond":["-500 kW gemeten piek", …]}
     peakshaving: {"ok":true,"piek_nu_kw":-500,"piek_na_kw":-400,"vermogensbesparing_kw":-100,"onder_contract":true,"grond":["-500 kW gemeten piek","-100 kW af te toppen met -200 kWh opslag"],"herkomst":"BEREKEND"}
[G] piek_kw=1000000000 → batterij {"kw":200000000,"kwh":400000000} · peakshaving {"piek_na_kw":800000000,"vermogensbesparing_kw":200000000}
[G] POST /businesscase met piek_kw=-500 → 200 | samenvatting: {"investering":93744,"besparing_per_jaar":12305,"terugverdientijd_jaar":7.6, …}

[E] piek(analyse.piek_kw=-500) → ok=true piek_kw=-500 grond=["-500 kW gelezen uit uw kwartierdata (k.csv)", …]
[E] piek(analyse.piek_kw=NaN)  → ok=false
```

Correcte piek 310 kW → investering 144.584, tvt 11,9 jaar. Piek −500 kW → investering 93.744,
tvt **7,6 jaar**: de onzinnige invoer levert een gunstiger businesscase.

#### De offerteregels en de prijsgrens

```
[Z] POST /businesscase ZONDER projectprijzen → 200 | investering: null | tvt: null | prijsbron: "het vastgestelde prijsregister"
[Z] POST /offerte ZONDER vastgestelde prijs → 422 {"ok":false,"waarom":"er staat geen bedrag in deze businesscase: … een investeringsbedrag verzinnen is het enige wat deze rapportage nergens doet …"}
[Z] POST /offerte ZONDER deal → 422 {"ok":false,"waarom":"een offerte hoort bij een CRM-deal; geef een dealaanduiding mee"}
[Z] projectprijs op een onbekende post → 422 {"ok":false,"waarom":"de projectprijzen zijn niet aanvaard: '…' is geen bekende prijspost; een projectprijs vult een BESTAANDE post en voegt er geen toe", …}

[P8] POST /businesscase met een onbekende prijspost → 422
[P8] ontbrekende_posten: {"ontbreekt":[],"volledig":true,"basisversie":"prijsregister-0.1.0","hoe":null}

[P6] eisGeenLek op overdracht: DOORGELATEN (bevindingen 0)
[P6] eisGeenLek op het HELE antwoordlichaam: DOORGELATEN (bevindingen 0)
```

#### De zes assen en de attributie

```
[B] tel() levert de assleutels: totaal, perKlasse, perCommercieel, perTechnisch, perFinancieel, perUrgentie, perCollectief, perBewijs, urgentieredenen
[B] lead.assen: 6 → klantintentie, datakwaliteit, commerciele_relevantie, technische_haalbaarheid, financiele_haalbaarheid, urgentie
    klantintentie: waarde="netcongestieanalyse" uitleg?=true
    datakwaliteit: waarde="3 van de 3 modules met een uitkomst" uitleg?=true
    commerciele_relevantie: waarde={"CONCREET":1,"KANSRIJK":1} uitleg?=true
    technische_haalbaarheid: waarde={"KAN":1,"ONBEKEND":1} uitleg?=true
    financiele_haalbaarheid: waarde={"GEEN_PRIJS":1,"GEEN_VERBRUIK":1} uitleg?=true
    urgentie: waarde={"KNELPUNT":1,"GEEN":1} uitleg?=true
[B] is er een samengestelde score in de lead? nee
[B] CRM-verzoek metadata-sleutels: form_id, propositie, herkomst_route, elapsed_ms, company, rapport_id, rapportnummer, signalen, assen, herkomst
[B] assen in het CRM-verzoek: 6 → klantintentie, datakwaliteit, commerciele_relevantie, technische_haalbaarheid, financiele_haalbaarheid, urgentie
[B] perCommercieel geprojecteerd naar de lead? NEE

[C] lead.velden.herkomst_url: {"waarde":"/netcongestie?utm_source=probe","herkomst":"DOOR_GEBRUIKER_VERSTREKT","bron":null}
[C] lead.velden.campagne   : {"waarde":"probe-campagne","herkomst":"DOOR_GEBRUIKER_VERSTREKT","bron":null}
[C] CRM-verzoek bevat de herkomst-URL   : false
[C] CRM-verzoek bevat de campagnenaam   : false
[C] CRM-verzoek page_url                : https://www.vibeenergy.nl/aanvraag
[C] CRM-verzoek metadata.propositie     : "netcongestieanalyse"
[C] registreer() → {"ok":true,"leadId":"test-1","adapter":"test","id":"test-1"}
[C] het VASTGELEGDE verzoek bevat de herkomst-URL: false
```

#### Toewijzing, uploads, grootboek

```
[P5] verzet MET toegewezen_aan → 200 | stand.toegewezen_aan: null
[P5] dossier.toegewezen_aan in de opslag: null | dossier.uploads: []
[H2] grootboek is een lijst: true | regels: 1
[H2] vervolgactie: {"actie":"OFFERTEVOORBEREIDING","wat":"Offerte voorbereiden — Probestraat 1", …}
```

`dossier.opvolging` is overal een lijst; `grootboek()` leest `Array.isArray(dossier?.opvolging)`.
Een grep over `api/` en `scripts/` vindt **geen** productie-aanroeper die een
`dossier.opvolging.grootboek` aanneemt (alleen een commentaar in
`api/test/intern-niveaus.test.mjs:767-774` dat die val beschrijft).

#### Niets naar buiten

```
[P9] naarBuiten(): 0 | mailmodus: test | crmmodus: test
[P9] CRM geregistreerd: 0
[T] naarBuiten(): 0 | verzonden: 0
```

Over alle vijf de probes: nul pogingen naar een weg naar buiten, nul verzonden berichten, nul
echte CRM-aanroepen. `CRM_MODUS` en `MAIL_MODUS` zijn niet gezet; beide adapters komen standaard
op `test`.

#### Een NUL-byte in een broncode van dit gebied

```
$ file scripts/rapport/niveaus.mjs
scripts/rapport/niveaus.mjs: data
$ LC_ALL=C grep -c "export" scripts/rapport/niveaus.mjs ; echo "exit=$?"
exit=1
$ grep -a -c "export" scripts/rapport/niveaus.mjs
9
$ wc -c < scripts/rapport/niveaus.mjs ; tr -d '\000' < scripts/rapport/niveaus.mjs | wc -c
   31299
   31298
$ grep -rn "VORM.BESTAND" scripts/rapport/*.mjs    # geen enkele regel
$ grep -ran "VORM.BESTAND" scripts/rapport/niveaus.mjs | head -3
scripts/rapport/niveaus.mjs:136:    vorm: VORM.BESTAND, formaten: ['csv', 'xlsx'], max_mb: 25,
scripts/rapport/niveaus.mjs:149:    vorm: VORM.BESTAND, formaten: ['pdf', 'csv', 'xlsx'], max_mb: 25,
scripts/rapport/niveaus.mjs:459:  if (g.vorm === VORM.BESTAND) {
$ python3 -c "b=open('scripts/rapport/niveaus.mjs','rb').read(); print(repr(b[22440:22540]))"
b" ${g.formaten.join(', ')}` };\n    }\n    if (/[\x00-\x1f]/.test(m.naam) || m.naam.includes('/') || m.naam.i"
```

Repobrede scan (eigen python-probe, alle `.mjs/.js/.json/.md/.html/.css` buiten `node_modules`):

```
('./scripts/aanvalsproef.mjs', 16377, 4804, 116, 1)
('./scripts/rapport/niveaus.mjs', 31299, 22486, 470, 1)
('./scripts/seo/qa-lastmod.mjs', 19383, 5401, 128, 1)
('./uitvoer/eindoplevering-controle/07-rapportageniveaus-1-2-3/niveaus.mjs', 31299, 22486, 470, 1)
('./uitvoer/eindoplevering/07-rapportageniveaus-1-2-3/niveaus.mjs', 31299, 22486, 470, 1)
aantal bestanden met NUL: 5
```

---

## Bevindingen

### B1 · HOOG · GECONFIRMEERD — een AFGEKEURDE review opent de offertevoorbereiding

`api/rapport/niveaus.js:111-113` (voorwaarde `BUSINESSCASE_GEREED → OFFERTE_IN_VOORBEREIDING`),
versterkt door `api/rapport/opvolging.js:578-585` (`nietAls` van actie 9 delegeert naar `mag()`)
en de sjabloontekst `OFFERTEVOORBEREIDING`.

De voorwaarde luidt `d.technische_review?.door && d.financiele_review?.door`. Zij toetst dat er
een review **bestaat**, nooit wat die review heeft **besloten**: `akkoord` komt in de hele
overgangstabel niet voor. `legReviewVast()` (`niveaus.js:309-324`) legt `akkoord: false` netjes
vast, en daarna telt dat nergens meer.

**Faalscenario (gedraaid):** een dossier op `BUSINESSCASE_GEREED`, twee reviews met
`akkoord: false` en de bevindingen "AFGEKEURD: de dakconstructie draagt dit niet" en
"AFGEKEURD: dit rendeert niet".

1. `POST /api/intern/beheer/niveaus/:id/opvolging {"actie":"OFFERTEVOORBEREIDING"}` → **200**, en
   het dossier krijgt de taak *"Offerte voorbereiden — Probestraat 1"* met de tekst
   *"heeft een businesscase en twee vastgelegde reviews: technisch door T. Techneut, financieel
   door F. Financieel. **Daarmee mag de offertevoorbereiding beginnen.**"* De woorden
   `AFGEKEURD` en `akkoord` komen in die taak niet voor. De opvolgdesk leest dus het tegendeel
   van wat beide reviewers hebben besloten.
2. `POST /niveaus/:id/verzet {"naar":"OFFERTE_IN_VOORBEREIDING"}` → **200**, en
   `GET /niveaus` toont het dossier als `gesprek: OFFERTE_IN_VOORBEREIDING`, `niveau: 3`.

Wat het gat begrenst: `naarOfferteregels()` leest wél `akkoord`
(`intern-niveaus.js:650-657` → `offerte/contract.mjs:96-106`), dus de offerteREGELS worden
geweigerd met 422. Er gaat dus geen bedrag naar buiten — maar de commerciële stand, het
overzicht en de opvolgtaak zeggen alle drie dat een afgewezen dossier aan de offerte toe is.
§10 ("Behoud menselijke goedkeuring") is daarmee half afgedwongen: de aanwezigheid van de
goedkeuring, niet haar inhoud.

### B2 · HOOG · GECONFIRMEERD — niveau 3 zonder niveau 2, en de niveau-2-gegevens veranderen geen enkel bedrag

`scripts/rapport/kwalificatie.mjs:236-240` (`NIVEAUVEREISTEN`), `scripts/rapport/niveaus.mjs:602-607`
(`hoogste` = het hoogste niveau dat `ok` is, niet het hoogste aaneengesloten niveau),
`scripts/rapport/niveaus.mjs:529-536` (`VERVULT`).

Niveau 2 eist `jaarnota`; niveau 3 eist dat niet. `hoogste_niveau` is de hoogste `ok` uit de lijst
en slaat een niet-haalbaar tussenniveau over.

**Faalscenario (gedraaid):** lever uitsluitend `kwartierdata` (alleen de METADATA: een naam, een
bytegrootte en een door de aanroeper opgegeven regelaantal) en `aansluiting` aan, bij een aanvraag
met `kwalificatie.heeft_zonnepanelen: false` en een GEREED dakmodule. Uitkomst:
`haalbaar = [{1:ok},{2:NIET ok, mist jaarnota},{3:ok}]`, `hoogste_niveau: 3`,
`niveaulabel: "Technische en financiële businesscase"`, terwijl de voortgang in hetzelfde antwoord
"**3 van de 15** gegevens die een individuele analyse nodig heeft" meldt en `nog_nodig` nog twaalf
VEREISTE gegevens opsomt, waaronder `jaarverbruik_kwh` en `energiefacturen`.

Daarmee is ook de ketenpoort van §9 open: `GEGEVENS_ONTVANGEN → ANALYSE_GEREED` eist
`hoogste_niveau >= NIVEAU.VERDIEPING` (`niveaus.js:91-93`) en die 2 wordt vervuld door een 3 die
niveau 2 overslaat. De keten liep in mijn meting door tot een **vastgelegde** businesscase met
investering 144.584, besparing 12.102/jaar, tvt 11,9 jaar en NCW −27.046.

Erger is de A/B: met **twee** en met **vijf** aangeleverde gegevens komen er vier identieke
bedragen uit. De reden staat in de uitkomst zelf: `eigengebruik.deel = 0.35`, `gemeten: false` in
**beide** gevallen. Het eigengebruiksdeel — de aanname waar de hele besparing op rust — wordt in
geen van de twee gevallen uit de kwartierdata gerekend, want deze keten leest dat bestand met
opzet nooit. De belofte in de uitkomst, *"MET kwartierdata wordt dit gerekend in plaats van
aangenomen"*, wordt dus door geen enkel pad waargemaakt. Netto: **niveau 3 wordt ontsloten door
een beweerde bestandsnaam plus een beweerd regelaantal plus één aansluitkeuze plus één vinkje in
het publieke aanvraagformulier**, en de uitkomst is daarna niet rijker dan die van niveau 1 plus
een handmatige piek.

### B3 · HOOG · GECONFIRMEERD — de gemeten piek wordt niet gevalideerd, en haar herkomst wordt verkeerd opgeschreven

`api/rapport/intern-niveaus.js:530` (`req.query?.piek_kw` gaat ongevalideerd door),
`api/rapport/intern-niveaus.js:248-250` (`Number(body.analyse.piek_kw)`),
`scripts/rapport/businesscase.mjs:200` (`getal(analyse?.piek_kw)`, enige test:
`Number.isFinite`), `scripts/rapport/businesscase.mjs:218` (de grondtekst).

**Faalscenario (gedraaid):** `GET /api/intern/beheer/niveaus/:id/businesscase?piek_kw=-500` → 200
met `piek.ok: true`, `batterij {kw: -100, kwh: -200}`, `peakshaving {piek_nu_kw: -500,
piek_na_kw: -400, vermogensbesparing_kw: -100, onder_contract: true, herkomst: "BEREKEND"}`. En
`POST .../businesscase {"analyse":{"piek_kw":-500}}` legt een businesscase vast met investering
93.744 en **terugverdientijd 7,6 jaar** — gunstiger dan de 11,9 jaar van de correcte piek van
310 kW, omdat een negatieve batterij uit de investering valt maar de besparing blijft staan.
`piek_kw=1e9` levert `batterij {kwh: 400000000}` en een vermogensbesparing van 200.000.000 kW.
Alleen niet-numerieke invoer wordt geweigerd.

Daarbovenop is de grondregel onwaar: hij zegt `"-500 kW gelezen uit uw kwartierdata
(kwartier.csv)"`, terwijl de kop van `intern-niveaus.js:178-185` juist vastlegt dat dit platform
dat bestand **niet** leest en dat de piek van de technische reviewer komt. De lezer van die regel
rekent het getal toe aan de klant en aan een bestand, en dat is niet waar het vandaan komt.

### B4 · HOOG · GECONFIRMEERD — `herkomst_url` en `campagne` halen het CRM-verzoek niet

`api/adapters/crm.js:46-93` (`naarVerzoek()`), `api/adapters/crm.js:51` (`page_url` valt terug op
een vaste `/aanvraag`-URL), `api/rapport/index.js:113` (`crm.registreer(lead)` zonder opties).

De lead draagt beide velden met herkomstklasse (`leadmapping.js:76-77`), maar het verzoeklichaam
dat naar de leadroute gaat, draagt ze niet. `metadata.herkomst` bevat alleen de KLASSENAAM per
veld (`"herkomst_url": "DOOR_GEBRUIKER_VERSTREKT"`), niet de waarde, en `page_url` wordt
`https://www.vibeenergy.nl/aanvraag` omdat `index.js` geen `pagina` meegeeft.

**Faalscenario (gedraaid):** een lead uit een aanvraag met
`herkomst_url: "/netcongestie?utm_source=probe"` en `campagne: "probe-campagne"`.
`JSON.stringify(naarVerzoek(lead))` bevat die URL **niet** en die campagnenaam **niet**; het
vastgelegde verzoek in `crm.geregistreerd[0].verzoek` ook niet. In het CRM leest elke lead
daarmee als binnengekomen op `/aanvraag`. De attributievraag "hoeveel leads komen uit
/netcongestie" is dus binnen dit platform te beantwoorden (de lead en de offerte-overdracht
dragen het veld wel) en in het CRM niet — precies de grens die het commentaar in
`leadmapping.js:59-71` zegt te hebben gedicht.

### B5 · MIDDEL · GECONFIRMEERD — `toegewezen_aan` in `/verzet` wordt stil genegeerd

`api/rapport/intern-niveaus.js:454` en `:463` geven `toegewezen_aan` door aan `verzet()`;
`api/rapport/niveaus.js:206-226` kent die parameter niet en het uitgaande dossier is
`{...dossier, gesprek, historie}`.

**Faalscenario (gedraaid):** `POST /niveaus/:id/verzet {"naar":"OFFERTE_IN_VOORBEREIDING",
"door":"V. Verkoper","toegewezen_aan":"K. Accountmanager"}` → **200**, en in hetzelfde antwoord
`stand.toegewezen_aan: null`; in de opslag blijft `dossier.toegewezen_aan` null. Een beheerder
wijst een dossier toe, krijgt 200, en de toewijzing bestaat niet. De enige schrijver van dat veld
is de opvolgactie `INTERNE_LEADTOEWIJZING`, en die zet een vaste waarde
(`TOEWIJZING_BESTEMMING`, `opvolging.js:133`) — een met naam toegewezen medewerker, zoals §9
vraagt, is langs geen enkel pad vast te leggen. Dit is exact de val die
`intern-niveaus.js:231-236` zelf beschrijft ("een genegeerde parameter leest als een afdwinging
en is er geen"), één bestand verderop opnieuw gemaakt.

### B6 · MIDDEL · GECONFIRMEERD — de weigering van projectprijzen meldt "volledig: true"

`api/rapport/intern-niveaus.js:226` roept `watOntbreekt()` **zonder argumenten** aan, en
`scripts/rapport/financieel/projectprijzen.mjs:198-252` leidt de lijst af uit `invoer` — leeg
betekent dus altijd een lege lijst.

**Faalscenario (gedraaid):** `POST /niveaus/:id/businesscase` met een onbekende prijspost → 422
met `ontbrekende_posten: {"ontbreekt":[],"volledig":true,"basisversie":"prijsregister-0.1.0",
"hoe":null}`. De accountmanager wiens prijzen net zijn geweigerd, leest dat er niets ontbreekt en
krijgt geen enkele post te zien die hij moet vullen — terwijl dit veld er juist voor bedoeld is
("tegelijk het formulier dat een accountmanager moet invullen", `projectprijzen.mjs:191-197`).
Het is bovendien een dood getal in een commercieel antwoord: `volledig: true` is in deze
antwoordtak per definitie onwaar.

### B7 · MIDDEL · GECONFIRMEERD — de as "commerciële relevantie" is niet de commerciële as

`api/rapport/leadmapping.js:263-268` koppelt `commerciele_relevantie` aan `perKlasse`;
`scripts/rapport/kansen/matrix.mjs:334` telt daarnaast een eigen `perCommercieel` die nergens
wordt geprojecteerd.

**Faalscenario (gedraaid):** een rapportage met een kansenmodule met een volledige telling levert
`lead.assen.commerciele_relevantie.waarde = {"CONCREET":1,"KANSRIJK":1}` — de verdeling over de
KLASSEN uit de beslisboom. Die klasse is in `matrix.mjs:176-194` zelf samengesteld uit
uitsluiting + bewijskracht + collectiviteit, dus de as die §11 als één van de zes gescheiden
assen noemt, is in de lead juist de samenvoeging van drie andere. De werkelijke commerciële as
(`COMMERCIEEL.AANGETOOND/PLAUSIBEL/AFHANKELIJK/GEEN`) wordt geteld en daarna weggegooid: de
string `PLAUSIBEL` komt in `lead.assen` niet voor. Zes assen worden geprojecteerd (bron → lead →
CRM-verzoek: 6, 6, 6) en er is nergens een samengestelde score — maar één van de zes meet iets
anders dan haar naam zegt, en de as die wél bij die naam hoort, reist niet mee.

### B8 · MIDDEL · GECONFIRMEERD — een NUL-byte maakt `scripts/rapport/niveaus.mjs` onzichtbaar voor elke tekstpoort

`scripts/rapport/niveaus.mjs:470` (byte-offset 22486): de regex is als RUWE stuurbytes
geschreven, `/[\x00-\x1f]/`, met een echte 0x00 in de broncode.

Gevolg, gemeten: `file(1)` noemt het bestand `data`; `LC_ALL=C grep -c "export"` geeft nul
treffers met exit 1 terwijl er negen staan; `grep -rn "VORM.BESTAND" scripts/rapport/*.mjs` geeft
**geen enkele regel** terug terwijl dit bestand er drie heeft (met `-a` verschijnen ze alle
drie). Node parseert het bestand wel en de regex doet functioneel wat hij moet doen.

**Faalscenario:** elke poort of audit die met `grep`/`rg` over de bronnen loopt, slaat dit bestand
stil over — en dit is het bestand waarin de niveauvereisten, de validatie en de vraaglijst van de
hele commerciële keten staan. Een verbod dat met een tekstzoekactie wordt gehandhaafd (een
verzonnen bedrag, een verboden sleutel, een `TODO`, een geheim) is in `niveaus.mjs` dus niet te
handhaven. Dezelfde byte staat in de **opgeleverde** kopieën
`uitvoer/eindoplevering/07-rapportageniveaus-1-2-3/niveaus.mjs` en
`uitvoer/eindoplevering-controle/07-rapportageniveaus-1-2-3/niveaus.mjs` (identieke omvang en
offset), dus de ZIP draagt hem mee. Twee andere bestanden buiten mijn gebied hebben hetzelfde
(`scripts/aanvalsproef.mjs:116`, `scripts/seo/qa-lastmod.mjs:128`).

### B9 · MIDDEL · GECONFIRMEERD (dekkingsgat) / VERMOEDEN (lek) — de lekpoort draait niet op de offerte-overdracht

`api/rapport/intern-niveaus.js:286-298` is de **enige** `eisGeenLek()`-aanroep in dit bestand en
hij staat op het tussenresultaat `bc`. De offerteroute (`:666-728`) levert daarna
`overdracht` (regels met `prijs_excl`, `gronden`, `herkomst.prijsversie`) en `niet_opgenomen` uit
zonder die poort. De doctrine in `scripts/rapport/financieel/lekpoort.mjs:57-59` en de
literal in `scripts/rapport/financieel/test/naden.test.mjs:152-156` claimen echter dat deze
uitgang de poort draagt voor "de businesscase **en de offerte-overdracht**". De haak die dat moet
bewaken (`naden.test.mjs:183-192`) toetst alleen of de string `eisGeenLek(` ergens in het bestand
voorkomt — één aanroep dekt dus beide beweerde documenten.

**Faalscenario:** ik heb het werkelijke antwoordlichaam van een geslaagde
`POST /niveaus/:id/offerte` door `eisGeenLek({json: …})` gehaald: **doorgelaten, nul
bevindingen** — er lekt op dit moment dus niets. Het gat is structureel: de omschrijvingen,
`_grond`-teksten en per-eenheidprijzen die `offerte/contract.mjs` nieuw opbouwt, gaan ongekeurd
de deur uit, en de poort die daarvoor is aangewezen zou een nieuwe interne postnaam in een
`bron`- of `omschrijving`-veld niet zien. Dat de toets groen blijft als iemand dat introduceert,
is gemeten.

### B10 · MIDDEL · GECONFIRMEERD — `BUSINESSCASE_GEREED` kan rusten op een businesscase zonder enig bedrag

`api/rapport/intern-niveaus.js:582-596` (de vastgelegde samenvatting) en
`api/rapport/niveaus.js:100-102` (voorwaarde `d.businesscase ? null : …`).

**Faalscenario (gedraaid):** `POST /niveaus/:id/businesscase {"door":"V. Verkoper",
"analyse":{"piek_kw":310}}` zonder projectprijzen → **200**, en vastgelegd wordt
`{investering: null, besparing_per_jaar: null, terugverdientijd_jaar: null,
netto_contante_waarde: null, prijsbron: "het vastgestelde prijsregister"}`. Dat lege object
vervult daarna de voorwaarde naar `BUSINESSCASE_GEREED`, en de opvolgtaak meldt
"Daarmee mag de offertevoorbereiding beginnen" voor een case waarin geen enkel bedrag staat. Het
weigeren van het bedrag is juist; het als "businesscase gereed" boeken is dat niet.

Verwant, en in dezelfde route: de vastgelegde samenvatting draagt `voorbehouden` uit
`businesscase.mjs:602`, en die lijst komt uitsluitend uit de niveaustand (alleen
`dakconstructie`). Dat het eigengebruiksdeel een AANNAME van 0,35 is en dat `jaarverbruik`
ontbreekt, staat alleen in `dimensies.eigengebruik` van de volledige uitkomst en **niet** in de
samenvatting die in het dossier blijft staan. Wie later de vastgelegde tvt van 11,9 jaar leest,
ziet één voorbehoud over het dak en geen woord over de aanname waar de besparing op rust.

### B11 · LAAG · GECONFIRMEERD — `dossier.uploads` is een dood veld

`api/rapport/niveaus.js:138` maakt het aan; een grep over `api/` en `scripts/` vindt geen enkele
schrijver en geen enkele lezer buiten twee toetsfixtures. `dossierstand()` neemt het niet op.
**Faalscenario:** na het aanleveren van `energiefacturen` en `kwartierdata` staat
`dossier.uploads: []` (gemeten). §9 noemt "Documentuploads" als eis; wat er werkelijk gebeurt is
dat de METADATA van een upload als gewoon gegeven in `gegevens`/`versies` landt. Het lege veld
suggereert een documentenlijst die niet bestaat.

### B12 · LAAG · GECONFIRMEERD — in `OFFERTE_IN_VOORBEREIDING` kan de offerte niet worden voorbereid

`api/rapport/intern-niveaus.js:624-629` eist `mag(dossier, OFFERTE_IN_VOORBEREIDING)`, en vanuit
die stand zelf is die overgang niet toegestaan.
**Faalscenario (gedraaid):** `POST /niveaus/:id/offerte` op een dossier dat op
`OFFERTE_IN_VOORBEREIDING` staat → **409** `"van 'OFFERTE_IN_VOORBEREIDING' kan het gesprek naar
AFGEROND of BUSINESSCASE_GEREED of AFGEWEZEN"`. De stand die de keten "offertevoorbereiding"
noemt, is precies de stand waarin een (gecorrigeerde) overdracht niet meer te bouwen is; dat kan
alleen na een stap terug naar `BUSINESSCASE_GEREED` (die mag, en gaf 200).

### B13 · LAAG · VERMOEDEN — de verzendweg van `/opvolging` kent geen domeingrens

`api/rapport/opvolging.js:879-901` (`doeMail`) en `:1005-1011`: de ontvanger is `ctx.ontvanger`
uit het `contact` in het verzoeklichaam, of `opties.bestemming || INTERNE_BESTEMMING`
(`:130`, overschrijfbaar met `OPVOLGING_INTERN`). `toetsBestemmingen()` (`:1222-1234`) meet de
gereserveerde domeinen, maar wordt in het uitvoerpad niet aangeroepen; de enige harde grens zit
in `maakGeisoleerdeOmgeving()` (`:1159-1175`), en die wordt alleen door de toetsen gebruikt — de
servers geven de adapters uit de gewone fabriek mee (`api/server.js:155-161`,
`scripts/dev-server.mjs:87-89`), die `test` zijn tenzij `MAIL_MODUS=live`.
**Faalscenario (niet uitgevoerd — ik mag geen mail versturen):** met `MAIL_MODUS=live` zou
`POST /niveaus/:id/opvolging {"actie":…,"contact":{"email":"<willekeurig adres>"}}` een
opvolgbericht naar dat adres sturen, zonder dat iets controleert of dat adres bij dit dossier
hoort. Het pad zit achter de beheersleutel en is in `intern-niveaus.js:736-742` als bewuste keuze
beschreven, dus ik noem dit een risico en geen fout — maar de grens is beleid in commentaar en
niet een poort in code.

### Wat ik probeerde te breken en NIET brak

- **Niveau 1 krijgt geen bedragen.** `POST /businesscase` op een vers dossier → 409 met
  `"dit dossier staat op niveau 1 … een businesscase vraagt niveau 3"`, zonder bedrag.
- **Veldinjectie.** `niveau`, `hoogste_niveau`, `gesprek`, `businesscase`, `technische_review` en
  `financiele_review` meesturen in `/gegeven` verandert niets in de opslag; het niveau in elk
  antwoord is afgeleid (`dossierstand()`), het dode veld `dossier.niveau` wordt nergens in
  productie gelezen (gemeten met een grep: alleen `scripts/seo/analytics/keten.mjs:284`, en daar
  uitdrukkelijk om het als dood veld te tonen).
- **Statusspringen.** `RAPPORTAGE_VERSTREKT → OFFERTE_IN_VOORBEREIDING` → 409; de offerteroute
  zelf weigert ook op de stand en niet alleen op de reviews.
- **De prijsgrens.** Geen projectprijzen → geen bedrag (`investering: null`) en de offerte
  weigert met 422; een projectprijs op een onbekende post weigert met 422; een offerte zonder
  deal weigert met 422.
- **`dossier.opvolging` als grootboek.** Overal een lijst; geen productie-aanroeper neemt een
  object aan.
- **De zes assen.** 6 in de bron (`tel()` heeft zelfs zeven per-as-tellingen), 6 in de lead, 6 in
  het CRM-verzoek, elk met een eigen uitleg, en nergens een samengestelde score of een gemiddelde
  (zie wel B7 over wélke zes).
- **Geen fictieve leads en geen berichten naar buiten.** Over vijf probes:
  `naarBuiten() = 0`, `verzonden = 0`, `crm.geregistreerd = 0` in de routeprobes en alleen de
  testadapter in de unitprobe (`leadId: "test-1"`). Beide adapters standaard `test`; ik heb
  `CRM_MODUS`/`MAIL_MODUS` niet gezet.

---

## Wat ik niet heb kunnen meten

- **De volledige suite** (`node scripts/toets.mjs`) — door de opdracht verboden zolang er meer
  reviewers draaien. Ik heb de acht toetsbestanden van dit gebied apart gedraaid.
- **De mutatieproef** — door de opdracht verboden. Of de hierboven genoemde gaten door een
  mutatie zouden zijn gevonden, is dus niet gemeten; B1, B5 en B6 zijn in elk geval gaten die
  geen enkele bestaande toets rood maakt.
- **De echte offertegenerator en het echte CRM** — `dashboard.vibeenergy.nl` is niet toegankelijk
  en `CRM_MODUS=live` mag niet. Het contract in `offerte/contract.mjs` rust op een read-only
  meting van een ander repository die ik niet heb kunnen herhalen; of de kolomnamen en de twee
  `soort`-waarden daar vandaag nog zo zijn, is in deze sessie niet vastgesteld.
- **Het beheerscherm in een browser** — ik heb `beheer/beheer.js` alleen gelezen (het leest
  `verdeling.per_niveau` en `d.niveau` uit de route, dus het afgeleide niveau). Of B1 en B5 op
  het scherm zichtbaar misleiden, is niet in een browser gemeten.
- **De echte verzendweg** (B13) — ik heb geen mail verstuurd en `MAIL_MODUS=live` niet gezet, dus
  het faalscenario daar is beredeneerd uit de code en niet uitgevoerd.
- **Of de bedragen in deze review ergens anders vandaan komen dan uit toetsprijzen** — alle
  genoemde bedragen volgen uit de projectprijzen van `contract.test.mjs` op een fixture met een
  dakoppervlak van 1.200 m². Zij zijn toetswaarden; ik heb geen uitspraak gedaan en kan geen
  uitspraak doen over een echt project of over het prijsregister van Vibe Energy.
- **De 409/422-teksten in het Engelstalige pad** — de tweetaligheid van deze routes is niet mijn
  gebied en niet gemeten.

---

## Eindoordeel

De commerciële keten staat er werkelijk en hij is op de harde grenzen ook werkelijk dicht: een
niveau-1-dossier krijgt geen bedragen, een offerte zonder vastgestelde prijs krijgt geen bedrag,
een offerte zonder deal en zonder twee goedkeuringen wordt geweigerd, veldinjectie en
statusspringen lukken niet, de zes assen reizen voltallig en zonder samengestelde score tot in het
CRM-verzoek, en er ging in alle probes niets naar buiten. Wat eronder zit, is zwakker dan de
poorten suggereren. Twee afgekeurde reviews openen de offertevoorbereiding en laten de opvolgdesk
lezen dat zij mag beginnen (B1); niveau 3 is bereikbaar terwijl niveau 2 aantoonbaar niet haalbaar
is, en de niveau-2-gegevens veranderen vervolgens geen van de vier vastgelegde bedragen, omdat het
eigengebruiksdeel in beide gevallen een aanname blijft (B2); de piek die de hele dimensionering
draagt, wordt niet gevalideerd — een piek van −500 kW levert een gunstiger terugverdientijd dan de
echte — en zij wordt in de uitkomst toegeschreven aan een klantbestand dat dit platform nooit
leest (B3); en de campagneattributie die drie lagen lang netjes meereist, verdwijnt precies in het
lichaam dat naar het CRM gaat (B4). Daarnaast staan er vijf middelzware gaten waarin een route 200
antwoordt op iets wat zij niet doet (B5, B6, B10) of een poort minder dekt dan haar eigen
doctrine beweert (B9), en één bronbestand van deze keten is door een NUL-byte onzichtbaar voor
elke tekstgebaseerde poort, ook in de opgeleverde ZIP (B8). Geen van deze dertien bevindingen
maakt een bestaande toets rood.

EINDOORDEEL COMMERCIËLE FUNCTIONALITEIT = BEVINDINGEN (13)
