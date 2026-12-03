# Review 18 · DASHBOARD (beheerschil)

Onafhankelijke review, ronde 3, §66 van `docs/strategisch-dossier/01-opdracht-final-completion.md`.
Gebied: `beheer/index.html`, `beheer/beheer.js`, `beheer/beheer.css`, `api/rapport/beheer.js`,
`api/rapport/intern-niveaus.js`, en de aansluiting in `api/server.js` én `scripts/dev-server.mjs`.

Basis: `git log --oneline -1` = `4f36797 Twaalf onafhankelijke reviews (§66) en de eerste zes
kritieke reparaties`. Niets in de repository gewijzigd. Alle probescripts stonden in een eigen
`mktemp -d`. Twee servers zelf gestart (poort 45417 en 45418) en alleen de eigen PID's (9597,
10798) gestopt. Geen enkel verzoek naar een externe host. Geen sleutelwaarde afgedrukt; de
gebruikte ontwikkelsleutel was 48 tekens lang en lokaal gegenereerd.

---

## Wat ik heb gemeten

### 1 · De twee servers gestart

```
$ RAPPORT_OPSLAG=<tmp>/opslag RAPPORT_BEHEER_SLEUTEL=<48 tekens, lokaal gegenereerd> \
    node scripts/dev-server.mjs --poort 45417
ontwikkelserver op http://127.0.0.1:45417
  aanvraagreis   http://127.0.0.1:45417/aanvraag/
  beheer         http://127.0.0.1:45417/beheer/
  beheersleutel  <tmp>/opslag/beheersleutel.txt (rechten 0600; staat met opzet NIET in dit log)
  toestand       http://127.0.0.1:45417/api/intern/rapportage/toestand
  mail en CRM staan in TESTMODUS — er gaat niets naar buiten
```

```
$ env -u RAPPORT_BEHEER_SLEUTEL RESEND_STUB=1 BEHEER_SLEUTEL=a PORT=45418 node api/server.js
[brochure-api] listening on :45418 (stub=true, key=MISSING)
```

### 2 · Staat het scherm achter een sleutel? — ontwikkelserver (45417)

```
/beheer/                   200 text/html; charset=utf-8
/beheer/beheer.js          200 text/javascript; charset=utf-8
/beheer/beheer.css         200 text/css; charset=utf-8
/vibe/tokens.css           200 text/css; charset=utf-8
/vibe/vibe.css             200 text/css; charset=utf-8
=== ZONDER SLEUTEL ===
/api/intern/beheer/overzicht               401
/api/intern/beheer/bronnen                 401
/api/intern/beheer/niveaus                 401
/api/intern/rapportage/toestand            401
/api/intern/rapportage/testadapters        401
POST /ruim-op zonder: 401
POST /herkans zonder: 401
=== MET SLEUTEL (Bearer) ===
alle vijf                                  200
=== MET SLEUTEL via x-beheer-sleutel ===
toestand: 200
```

Elke route die `beheer.js` aanroept zit in de ontwikkelserver aantoonbaar achter
`sleutelgrendel()`. Verkeerde sleutel → `{"ok":false,"waarom":"geen geldige beheersleutel"} [401]`.

### 3 · Dezelfde routes in `api/server.js` (45418), met de ZWAKKERE grendel

```
== api/server.js, RAPPORT_BEHEER_SLEUTEL ONTBREEKT, BEHEER_SLEUTEL=a (1 teken) ==
/beheer/                                 -> 404
/api/intern/beheer/overzicht             -> 503
/api/intern/beheer/niveaus               -> 503
--- /api/intern/rapportage/toestand zonder kop:
  status=404
--- /api/intern/rapportage/toestand MET X-Beheer-Sleutel: a
{"ok":true,"wachtrij":{"diepte":0,"actief":0,"herkansingen_in_de_wacht":0,"uitzonderingen":0,
 "aangeboden":0,"geslaagd":0,"mislukt":0,"afgewezen":0,"herkansingen":0,
 "grenzen":{"gelijktijdig":2,"rijlengte":50,"pogingen":2,"tijdslimietMs":120000}},
 "mail":{"modus":"test"},"crm":{"modus":"test"}}
  status=200
```

### 4 · Controle 9 van de releasepoort over diezelfde route

```
$ node scripts/release/releasebranch.mjs
GOED   9 · geen onbedoeld openbare beheerroutes
         0 beheerpad(en) publiek; de /api/intern-routes van twee servers nagelopen
CONTROLES GOED 7/9
```

### 4b · NAMETING — `api/server.js` is tijdens mijn sessie door een ANDERE sessie gerepareerd

Tijdens het schrijven van dit verslag veranderde `api/server.js` in de werkboom (`git status` meldt
`M api/server.js`, ongecommit). De eigen grendel uit meting 3 is vervangen door
`app.get("/api/intern/rapportage/toestand", sleutelgrendel(), …)` op regel 200. Opnieuw gestart op
poort 45419 met dezelfde omgeving als meting 3:

```
NA DE REPARATIE, RAPPORT_BEHEER_SLEUTEL ontbreekt, BEHEER_SLEUTEL=a:
  toestand zonder kop        : {"ok":false,"waarom":"het beheerscherm is niet ingeschakeld:
                                RAPPORT_BEHEER_SLEUTEL ontbreekt of is korter dan 24 tekens"} [503]
  toestand met X-Beheer: a   : {"ok":false,"waarom":"het beheerscherm is niet ingeschakeld:
                                RAPPORT_BEHEER_SLEUTEL ontbreekt of is korter dan 24 tekens"} [503]
  beheer/overzicht           : 503
```

`scripts/release/releasebranch.mjs` is NIET gewijzigd (`git status` schoon voor dat bestand); regel
434 draagt nog steeds `|| /RAPPORT_BEHEER_SLEUTEL/.test(rest)`.

### 5 · `opslag.STATUS.BEZIG` bestaat niet — de regel die `Herkans` uitvoert

```
$ node <tmp>/bezig.mjs <tmp>/opslag3
STATUS-sleutels         : IN_BEHANDELING, GEREED, ONVOLDOENDE_DATA, MISLUKT
opslag.STATUS.BEZIG     : undefined
voor werkBij  status    : "IN_BEHANDELING"
na  werkBij  status     : undefined | sleutel aanwezig: false
lijst()-rij status      : undefined
per_status              : {"undefined":1}
publiekeStatus().status : undefined
```

### 6 · `/overzicht` met 207 rapportages (de 200-grens van `opslag.lijst`)

```
totaal            = 207
rijen (gecapt)    = 200
overgeslagen      = 0
per_status        = {"GEREED":198,"ONVOLDOENDE_DATA":1,"GEANNULEERD":1}
doorlooptijd_ms   = {"n":198,"p50":1105,"p90":1184,"hoogste":4000}
congestie.over    = 200
```

Werkelijk GEREED in de opslag: 204. Het scherm zou "207 Rapportages / 198 gereed" tonen.

### 7 · `/overzicht` met vier gerichte probes

```
totaal = 4 per_status = {"GEREED":1,"ONVOLDOENDE_DATA":1,"GEANNULEERD":1,"undefined":1}
--- probe_zonder_status0
   status in JSON   : undefined  (sleutel aanwezig: false)
   scherm status-cel: <LEGE SPAN, geen — en geen tekst>
   Herkans-knop     : JA
--- probe_onvoldoende000
   status: ONVOLDOENDE_DATA | waarom: null | poortbevindingen: []
   waarom-cel       : <niets gerenderd>
congestie = afname{"beperkt":0,"ruimte":0,"niet_vastgesteld":4}
            teruglevering{"beperkt":1,"ruimte":0,"niet_vastgesteld":3} over: 4
```

### 8 · De "Reden"-kolom van *Bronnen die aandacht vragen*

```
aandachtsrijen            = 25
rijen met Reden = "—"     = 25
sleutels van een rij      = sleutel, naam, register, klasse, status, gevolg, endpoint,
                            laatste_synchronisatie, laatste_fout, dataversie, actualiteit,
                            rechten, afhankelijke_modules, rapport_valt_om, poort_valt_om,
                            fallback, secretnaam, secret_aanwezig, kosten, opslag
heeft top-level .waarom?  = false
actualiteit sleutels      = ouderdom_dagen, frequentie_dagen, grond, verouderd
statussen                 = ["GECONFIGUREERD","WACHT_OP_LICENTIE","NIET_GECONFIGUREERD",
                             "WACHT_OP_SLEUTEL","UITGESCHAKELD"]
```

### 9 · De overgangstabel, veld voor veld uit het echte antwoord

```
RAPPORTAGE_VERSTREKT -> UITGENODIGD_VOOR_GEGEVENS | sleutel aanwezig: true  | null      | SCHERM: "geen voorwaarde"
UITGENODIGD_VOOR_GEGEVENS -> GEGEVENS_ONTVANGEN   | sleutel aanwezig: FALSE | undefined | SCHERM: "geen voorwaarde"
GEGEVENS_ONTVANGEN -> ANALYSE_GEREED              | sleutel aanwezig: FALSE | undefined | SCHERM: "geen voorwaarde"
ANALYSE_GEREED -> BUSINESSCASE_GEREED             | sleutel aanwezig: FALSE | undefined | SCHERM: "geen voorwaarde"
BUSINESSCASE_GEREED -> OFFERTE_IN_VOORBEREIDING   | sleutel aanwezig: FALSE | undefined | SCHERM: "geen voorwaarde"
(12 overige overgangen: voorwaarde werkelijk null)
```

### 10 · Het scherm in een echte headless Chrome (CDP, poort 45417)

```
== 1. poort zichtbaar, scherm verborgen ==
{"poort":true,"scherm_verborgen":true,"localStorage_len":0,"sessionStorage_len":0}
{"html_bevat_sleutel":false}
== 2. na openen ==
{"scherm_verborgen":false,"poort_melding":"","gemeten":"bijgewerkt 3 dec, 16:53"}
KPI: 4Rapportages1 gereed | 0In de rij0 nu in bewerking | 0Mislukt0 in de uitzonderingenrij
     | 4,0 sDoorlooptijd p90over 1 gereed | 25Bronnen met aandachtvan 25
KETEN-KPI getalklasse: [{"klasse":"bh-kpi-waarde","fontSize":"15px","display":"inline"}, ...]
KPI getalklasse      : [{"klasse":"bh-kpi-getal","fontSize":"26px","display":"block"}, ...]
AANDACHT eerste 3 rijen:
   PDOK Locatieserver | GECONFIGUREERD | RAPPORT_VALT_OM | — | —
   Netbeheerderregister (eigen afgeleide) | GECONFIGUREERD | RAPPORT_VALT_OM | — | —
   PDOK Bestuurlijke Gebieden | GECONFIGUREERD | POORT_VALT_OM | — | —
RAPPORTAGE-rijen:
   3 dec, 16:49 | bedrijfspand | eigenaar | Nijmegen | GEREED | 4,0 s | 100 kB | <leeg>
   3 dec, 16:49 | bedrijfspand | eigenaar | Nijmegen | ONVOLDOENDE_DATA | — | — | Herkans
   3 dec, 16:49 | bedrijfspand | eigenaar | Nijmegen | GEANNULEERD | — | — | Herkans
   3 dec, 16:49 | bedrijfspand | eigenaar | Nijmegen | <leeg> | — | — | Herkans
OVERGANGEN: alle 16 rijen "geen voorwaarde"; 2 eindstanden
== 3. OFFLINE en dan op Ververs klikken ==
gemeten-label na fout : Failed to fetch
KPI ONVERANDERD       : true
scherm nog open       : true
poort terug           : false
```

```
A. verkeerde sleutel  : {"melding":"geen geldige beheersleutel","scherm_verborgen":true}
B. /bronnen stuk      : {"melding":"Failed to fetch","scherm_verborgen":true,
                         "sessie_sleutel":false,"kpi_gevuld":true,"keten_gevuld":false,
                         "bronnen_paneel":""}
C. /niveaus stuk      : {"scherm_open":true,
                         "keten":"de commerciële keten is niet op te halen: Failed to fetch",
                         "keten_kpi":"","keten_telling":""}
D0. sessie open       : {"sleutel_in_sessie":true}
D1. na herladen met /overzicht geblokkeerd:
                        {"sleutel_in_sessie":false,"poort_melding":"",
                         "sleutelveld_leeg":true,"scherm_verborgen":true}
```

### 11 · Weggegooide lading en niet-aangeroepen eindpunten

```
overzicht bytes: 45648
bronnen.overzicht rijen (door het scherm NIET gelezen): 25
bytes van bronnen.overzicht: 21335
velden die §42 vraagt en in overzicht WEL zitten: laatste_synchronisatie, dataversie,
                                                  secret_aanwezig, kosten, rechten
adapters (niet gerenderd): {"mail":{"modus":"test","verzonden":0},
                            "crm":{"modus":"test","geregistreerd":0}}
--- eindpunten die beheer.js aanroept ---
/bronnen  /herkans  /niveaus  /overzicht  /ruim-op
```

### 12 · De toetsen van dit gebied

```
$ node --test api/test/beheer.test.mjs api/test/beheer-naad.test.mjs api/test/intern-niveaus.test.mjs
tests 82 · suites 19 · pass 82 · fail 0 · duration_ms 247
```

### 13 · Foutpaden van de routes

```
verkeerde sleutel  : {"ok":false,"waarom":"geen geldige beheersleutel"} [401]
onbekend subpad    : <h1>404</h1> [404] ct=text/html; charset=utf-8
herkans ongeldig id: {"ok":false,"waarom":"geen geldige rapportage-identificatie"} [400]
herkans onbekend   : {"ok":false,"waarom":"onbekende rapportage"} [404]
herkans op GEREED  : {"ok":false,"waarom":"deze rapportage is al gereed; ..."} [409]
ruim-op            : {"ok":true,"bekeken":4,"verwijderd":0} [200]
```

---

## Bevindingen

### B1 · KRITIEK · api/rapport/index.js:374 — `Herkans` wist de status van de rapportage · GECONFIRMEERD

`verwerkOpnieuw()` zet `status: opslag.STATUS.BEZIG`. `opslag.STATUS` (`api/rapport/opslag.js:70-75`)
heeft maar vier sleutels: `IN_BEHANDELING, GEREED, ONVOLDOENDE_DATA, MISLUKT`. `STATUS.BEZIG` is
dus `undefined`, en `werkBij()` schrijft `{...huidig, status: undefined}` door `JSON.stringify` —
waardoor de sleutel `status` volledig uit `meta.json` VERDWIJNT (meting 5).

Faalscenario, en het begint met een knop die een beheerder hoort te gebruiken: een beheerder ziet
een rij MISLUKT en klikt op `Herkans`. Op dat moment verliest de rapportage haar status. Loopt de
herkansing vast, valt de server om of wordt hij herstart voordat `bewaarResultaat()` of
`markeerMislukt()` klaar is, dan staat die rapportage voor altijd zonder status in de opslag. In
het scherm is dat een rij met een LEEG statusmerkje (meting 10, vierde rapportagerij) die onder
géén enkel filter nog te vinden is, met een `Herkans`-knop die hem opnieuw in dezelfde toestand
duwt. In `per_status` verschijnt een bak met de letterlijke naam `"undefined"` (meting 7), en
`publiekeStatus()` geeft de AANVRAGER `status: undefined` terug (meting 5) — dus ook de publieke
statuspagina van die klant breekt. Dit is precies de duurste fout van deze repo: een niet-gemeten
stand die als waarde wordt getoond, hier als lege cel.

### B2 · KRITIEK · api/server.js:183-195 (gemeten staat) — eigen, zwakkere grendel op `/api/intern/rapportage/toestand` · GECONFIRMEERD · TIJDENS DEZE SESSIE DOOR EEN ANDERE SESSIE GEREPAREERD

**Let op bij de verwerking:** deze bevinding is GEMETEN en vervolgens, tijdens mijn sessie, in de
werkboom gerepareerd door een andere sessie (ongecommit). De nameting staat in meting 4b: beide
routes antwoorden nu 503 bij een te korte sleutel. Ik laat de bevinding staan omdat zij de reden
van B3 is en omdat de reparatie nog niet is vastgelegd. Wat hieronder staat, beschrijft de staat
die ik heb gemeten.


Deze route draagt een EIGEN controle in plaats van de gedeelde `sleutelgrendel()`, en die wijkt op
drie punten af van de grendel die `api/rapport/beheer.js:76-92` voorschrijft:

1. **Tweede variabelenaam.** `process.env.RAPPORT_BEHEER_SLEUTEL || process.env.BEHEER_SLEUTEL`.
2. **Geen minimumlengte.** `MINIMALE_SLEUTEL = 24` (`api/rapport/beheer.js:35`) geldt hier niet.
3. **`!==` in plaats van constante tijd.** `req.get("X-Beheer-Sleutel") !== sleutel` stopt bij het
   eerste afwijkende teken. `api/rapport/beheer.js:49-55` legt uit waarom dat te raden is.

`scripts/dev-server.mjs:96-109` heeft deze eigen grendel al VERVANGEN door `sleutelgrendel()` en
zegt dat in zijn eigen commentaar. `api/server.js` niet. De twee servers lopen hier uit elkaar —
exact de val waar de opdracht voor waarschuwt.

Faalscenario, gemeten (meting 3): met `RAPPORT_BEHEER_SLEUTEL` ONTBREKEND en `BEHEER_SLEUTEL=a`
antwoordt `/api/intern/beheer/*` correct 503, maar `/api/intern/rapportage/toestand` geeft 200 met
de volledige wachtrijtoestand en de modus van de mail- en CRM-adapter — op een sleutel van ÉÉN
teken. Een operator die een oude runbook of de §47-toelichting in dit bestand volgt en
`BEHEER_SLEUTEL` zet, publiceert daarmee bedrijfsvoering achter een geheim dat in 64 pogingen te
raden is. Zet hij alleen `RAPPORT_BEHEER_SLEUTEL`, dan werkt de route wél, maar met een
vergelijking die per teken lekt.

### B3 · HOOG · scripts/release/releasebranch.mjs:432-434 — de poort die B2 moest vinden, laat hem door · GECONFIRMEERD · NOG OPEN

Controle 9b accepteert als bewijs van een grendel: `sleutelgrendel(`, `maakBeheerRoutes(` óf
letterlijk de tekst `RAPPORT_BEHEER_SLEUTEL` ergens in de aanroep. De handler van B2 noemt
`RAPPORT_BEHEER_SLEUTEL` in zijn body, dus de reguliere expressie matcht en de controle meldt
`GOED 9 · geen onbedoeld openbare beheerroutes` (meting 4). De controle is volgens haar eigen
commentaar "de controle die het echte gat zou vinden"; zij meet of de NAAM van de variabele
voorkomt, niet of er een grendel vóór de handler hangt.

Faalscenario: elke volgende ronde die een `/api/intern`-route met een eigen zwakke controle
toevoegt, komt langs deze poort zolang de naam van de omgevingsvariabele in de buurt staat. Dat is
een poort die een groen vinkje geeft voor iets wat zij niet meet.

### B4 · HOOG · api/rapport/intern-niveaus.js:374 — de overgangstabel zegt "geen voorwaarde" bij precies de vier overgangen die een voorwaarde HEBBEN · GECONFIRMEERD

De route serialiseert `Object.values(naar).map((o) => ({ naar: o.naar, voorwaarde: o.waarom || o.voorwaarde || null }))`.
Er bestaat geen sleutel `o.waarom`, en `o.voorwaarde` is in `api/rapport/niveaus.js:73-122` óf
`null` óf een **functie**. `res.json()` laat een functie stil vallen: de sleutel `voorwaarde`
ontbreekt dan volledig in het antwoord (meting 9), en `beheer/beheer.js:291`
(`o.voorwaarde || 'geen voorwaarde'`) rendert "geen voorwaarde".

`beheer/index.html:88-89` zegt letterlijk: *"Een knop die grijs blijft, hoort te zeggen waarom;
deze tabel is die uitleg."* Gemeten in de browser (meting 10): alle 16 overgangen tonen "geen
voorwaarde", inclusief de vier met een echte voorwaarde.

Faalscenario: een dossier staat op `BUSINESSCASE_GEREED` en gaat niet naar
`OFFERTE_IN_VOORBEREIDING`. De beheerder zoekt de reden in de tabel die daarvoor is gebouwd en
leest "geen voorwaarde", dus concludeert hij dat het scherm of de keten stuk is. De echte reden
staat in `api/rapport/niveaus.js:110-113` — *"een offerte vraagt een technische EN een financiële
review, elk met de naam van wie hem deed"* (§10) — en bereikt het scherm nooit.

### B5 · HOOG · beheer/beheer.js:364-366 — `Ververs` eet de fout op en laat alle tegels op de oude waarde staan · GECONFIRMEERD

```js
$('#ververs').addEventListener('click', async () => {
  try { await laad(); } catch (e) { $('#gemeten').textContent = e.message; }
});
```

Geen enkel paneel wordt geleegd of gemarkeerd. Gemeten in de browser (meting 10, stap 3): met het
netwerk uit blijft de KPI-rij ONGEWIJZIGD (`KPI ONVERANDERD: true`), het scherm blijft open, de
poort komt niet terug, en de enige aanwijzing is de tekst `Failed to fetch` in het kleine grijze
kopje `#gemeten` — op de plek waar normaal "bijgewerkt 3 dec, 16:53" staat.

Faalscenario: de API valt om of de server wordt herstart met een andere sleutel (dan is het 401).
De beheerder klikt Ververs, ziet dezelfde getallen en concludeert dat de wachtrij leeg is en er
niets mislukt — terwijl hij naar een momentopname van minuten of uren oud kijkt. Dit is de "catch
die een fout opeet en de oude waarde laat staan" uit de opdracht, letterlijk.

### B6 · HOOG · beheer/beheer.js:391-397 — de autologin wist bij ELKE fout een GELDIGE sleutel, zonder melding · GECONFIRMEERD

```js
laad().then(...).catch(() => { sessionStorage.removeItem(SLEUTELNAAM); sleutel = ''; $('#sleutel').value = ''; });
```

De `catch` maakt geen onderscheid tussen 401 (sleutel klopt niet), 503 (server niet ingericht), 500
en een netwerkfout. Gemeten (meting 10, D0/D1): met een GELDIGE sleutel in `sessionStorage` en
alleen `/overzicht` geblokkeerd, is na herladen `sleutel_in_sessie: false`, is het sleutelveld
leeg, en is `poort_melding` LEEG — de gebruiker krijgt geen enkele melding.

Faalscenario: de API is even weg. De beheerder herlaadt, krijgt een lege sleutelprompt zonder tekst
en denkt dat zijn sessie is verlopen. Hij haalt de sleutel opnieuw uit de omgeving of uit
`beheersleutel.txt` en vult hem in — en dat is precies het moment waarop een geheim opnieuw door
handen gaat voor een storing die er niets met de sleutel te maken had. Het commentaar op regel
388-390 verdedigt dit als "zonder foutmelding over iets wat de gebruiker niet deed", maar schrijft
tegelijk het enige geheim in de sessie weg.

### B7 · HOOG · beheer/beheer.js:311-320 — één gefaalde `/bronnen` blokkeert het HELE scherm bij het openen · GECONFIRMEERD

`laad()` doet `/overzicht`, tekent vier panelen, en haalt dan `/bronnen`. Faalt die tweede aanroep,
dan verwerpt `laad()` en vangt `open()` dat af als een POORTfout. Gemeten (meting 10, B): met
alleen `*/api/intern/beheer/bronnen` geblokkeerd staat er `melding: "Failed to fetch"` in de poort,
blijft `#scherm` VERBORGEN, wordt de geldige sleutel NIET opgeslagen
(`sessie_sleutel: false`) — terwijl `kpi_gevuld: true`: de operationele cijfers zijn al gerenderd en
staan in een verborgen `div`.

Faalscenario: `/bronnen` is de ENIGE route die niets over de werkelijkheid zegt — zij geeft het
statische bronregister terug. Valt juist die om (of blokkeert een proxy hem), dan kan de beheerder
de wachtrij, de mislukkingen en de doorlooptijden niet meer zien: precies de gegevens waarvoor hij
het scherm opende. Het scherm geeft hem bovendien de ruwe browsertekst "Failed to fetch" in plaats
van iets wat hij kan opvolgen. `laad()` kent al het patroon om dit goed te doen — de keten op regel
326-336 wordt wél apart afgevangen; `/bronnen` niet.

### B8 · MIDDEL · beheer/beheer.js:150 — de kolom "Reden" van *Bronnen die aandacht vragen* is structureel leeg · GECONFIRMEERD

Het scherm leest `b.waarom || b.laatste_fout?.waarom || b.actualiteit?.waarom || '—'`. Van die drie
sleutels bestaan er twee NIET in het antwoord: `overzicht()` in
`scripts/rapport/integratiebeheer.mjs:969-1012` geeft geen top-level `waarom` en `actualiteit` heeft
alleen `ouderdom_dagen, frequentie_dagen, grond, verouderd` (meting 8). Alleen
`laatste_fout.waarom` bestaat, en dat veld is pas gevuld NÁ een gemeten storing.

Gemeten op een verse opstelling: 25 van 25 aandachtsrijen met Reden `—` (meting 8 en 10). De
statussen die het betreft zijn `GECONFIGUREERD, WACHT_OP_LICENTIE, NIET_GECONFIGUREERD,
WACHT_OP_SLEUTEL, UITGESCHAKELD` — vijf standen met elk een andere reden, en geen ervan haalt het
scherm. De reden ZIT in de lading die het scherm al binnenhaalt: `secret_aanwezig`,
`rechten.waarom`, `actualiteit.verouderd`, `fallback`.

Faalscenario: een beheerder ziet "Bronnen met aandacht 25 van 25" en een tabel waarin de kolom die
hem moet vertellen wat hij eraan kan doen, voor elke regel een streepje toont. Een bron die een
collega BEWUST heeft uitgezet (`schakelUit()` eist een reden en bewaart die in `uit_waarom`, dat
`overzicht()` niet projecteert) is daarmee niet te onderscheiden van een bron die er echt uit ligt;
beide staan oranje met Reden `—`.

### B9 · MIDDEL · api/rapport/beheer.js:100-130 — het totaal komt over ALLE rapportages, de statustellingen over de eerste 200 · GECONFIRMEERD

`opslag.lijst()` kapt op `limiet = 200` maar geeft `totaal` over alles. De route spreidt `...lijst`
en berekent `per_status`, `doorlooptijd_ms` en de hele `congestie`-aggregatie over de GEKAPTE
tweehonderd. Gemeten met 207 rapportages (meting 6): `totaal = 207`, `per_status.GEREED = 198`
terwijl er 204 GEREED zijn, `doorlooptijd_ms.n = 198`, `congestie.over = 200`. Niets in het
antwoord zegt dat er is afgekapt (`overgeslagen = 0`).

Faalscenario: boven 200 rapportages toont de KPI-tegel "Rapportages 207 / 198 gereed" en de tabel
"200". Een beheerder die de aantallen optelt mist 7 rapportages en kan niet zien welke; mislukkingen
die buiten het venster vallen zijn met geen filter te vinden. De doorlooptijd-p90 en de hele
congestietelling (§11/§13) gaan over een steekproef die als totaal wordt gepresenteerd. Hetzelfde
geldt voor `/niveaus`, dat over dezelfde gekapte lijst loopt en `dossiers.length` als "n dossier(s)"
laat afdrukken.

### B10 · MIDDEL · api/rapport/opslag.js:322 + beheer/beheer.js:62,71,193 — een rapportage zonder status wordt niet overgeslagen maar als lege cel getoond · GECONFIRMEERD

`lijst()` slaat een map alleen over als `!meta || !meta.rapport_id`. Een `meta.json` zonder `status`
(de blijvende uitkomst van B1) komt er dus als volwaardige rij uit, met `overgeslagen = 0`.
`merk(undefined, 'grijs')` levert via `el()` (regel 31: `if (tekst !== undefined && tekst !== null)`)
een LEEG `<span>` op — geen `—`, geen "niet vastgesteld". Gemeten in de browser (meting 10): de rij
staat er met `<leeg>` in de statuskolom en een `Herkans`-knop ernaast.

Faalscenario: zie B1. Los daarvan is dit het generieke gat: de twee vangnetten voor "geen waarde"
in dit scherm — `tabel()` (regel 62) dat `—` zet en `nl()` dat `—` zet — worden omzeild zodra de
waarde via `merk()` loopt. Elke toekomstige statusachtige waarde die ontbreekt, wordt een lege cel.

### B11 · MIDDEL · beheer/beheer.js:179 — ONVOLDOENDE_DATA zonder `waarom` rendert een actiekolom met alleen een knop · GECONFIRMEERD

`if (r.waarom) laatste.appendChild(...)` — bij `waarom: null` en een lege `poortbevindingen` komt er
niets. Gemeten (meting 7 en 10): de rij `ONVOLDOENDE_DATA` toont in de kolom "Waarom / actie"
uitsluitend `Herkans`. `api/rapport/opslag.js:159-163` claimt dit juist te hebben opgelost, maar die
reparatie dekt alleen het geval waarin de motor `rapport.waarom` meelevert; een `ONVOLDOENDE_DATA`
zonder reden (onder andere elke rij die B1 heeft geraakt) blijft zonder uitleg.

Faalscenario: een beheerder ziet een geweigerde rapportage zonder enige reden en moet alsnog de
serveruitvoer in — precies wat het commentaar in `opslag.js` als onacceptabel bestempelt. "Geen
reden" wordt hier getoond als "er is geen reden", niet als "de reden is niet vastgelegd".

### B12 · MIDDEL · beheer/index.html:67 — het filter `Bezig` kan nooit een rij vinden · GECONFIRMEERD

De knop filtert op `r.status === 'BEZIG'`. Die string wordt nergens als status weggeschreven:
`opslag.STATUS` kent geen `BEZIG` (meting 5), en de enige plek die het probeert is de kapotte regel
uit B1. Omgekeerd ontbreekt een filter voor `IN_BEHANDELING`, de status die een rapportage in
bewerking werkelijk draagt.

Faalscenario: een beheerder wil zien wat er nu loopt, klikt `Bezig`, leest "0 van n — geen
rapportages met status BEZIG", en concludeert dat de keten stilstaat. Rapportages die wél in
bewerking zijn (`IN_BEHANDELING`) zijn via de filterbalk niet te isoleren.

### B13 · MIDDEL · beheer/beheer.js:90-110 — `adapters.mail.modus` en `adapters.crm.modus` komen binnen en worden niet getoond · GECONFIRMEERD

`/overzicht` levert `"adapters":{"mail":{"modus":"test","verzonden":0},"crm":{"modus":"test","geregistreerd":0}}`
(meting 11). Geen enkele tekenfunctie in `beheer.js` leest `d.adapters`.

Faalscenario: de mail- of CRM-adapter staat in TESTMODUS (de standaard — `api/server.js:94-98`). Het
scherm meldt dan "4 Rapportages, 1 gereed" en geeft geen enkel signaal dat er NUL mails zijn
verzonden en NUL leads zijn aangemaakt. Dat is een groen scherm boven een keten die commercieel
niets doet; §42 vraagt expliciet om "Beveiligingsstatus" en "Productieconfiguratie".

### B14 · MIDDEL · beheer/beheer.js:203-218 — "Alle databronnen" toont het BELEID en niet de gemeten synchronisatie · GECONFIRMEERD

De tabel komt uit `/bronnen`, dat het statische `BRONREGISTER` teruggeeft. De kolom "Actualisatie"
toont `b.actualisatie.dagen` — een beleidsfrequentie. De werkelijk gemeten stand zit al in de lading
van `/overzicht`: `bronnen.overzicht` draagt 25 rijen met `laatste_synchronisatie`, `dataversie`,
`secret_aanwezig`, `kosten` en `rechten` (21.335 bytes van de 45.648 bytes van het antwoord, meting
11) en wordt door het scherm volledig weggegooid.

Faalscenario: §42 vraagt "Laatste succesvolle synchronisatie", "Verouderde gegevens", "Ontbrekende
toegangen", "Licentiebeperkingen" en "Verwerkingskosten". Alle vijf zitten in een antwoord dat het
scherm bij elke verversing binnenhaalt, en geen ervan staat op het scherm. Een beheerder leest "30 d"
en denkt dat de bron 30 dagen oud is, terwijl dat de afspraak is en niet de meting.

### B15 · MIDDEL · api/test/intern-niveaus.test.mjs:816-832 — de poort tegen "een veldnaam die niet bestaat" dekt de drie gevonden gevallen niet · GECONFIRMEERD

De toets heet "het scherm gebruikt velden die de route WERKELIJK teruggeeft" en doet
`code.includes(veld)` plus `Object.hasOwn(a.json, veld)` voor vijf TOP-LEVEL sleutels van
`/niveaus`. Zij toetst niet de geneste `voorwaarde` (B4), niet de velden van `/overzicht`
(`b.waarom`, `b.actualiteit.waarom`, B8), en niet of een veld een WAARDE heeft. 82/82 groen
(meting 12) naast drie live veldmismatches.

Faarscenario: de poort die voor deze foutklasse is gebouwd geeft groen, dus de volgende ronde
vertrouwt erop. Een `code.includes('voorwaarde')` zou B4 vandaag al hebben gevonden.

### B16 · LAAG · beheer/beheer.js:247 vs beheer/beheer.css — de klasse `bh-kpi-waarde` bestaat niet in het stijlblad · GECONFIRMEERD

`tekenKeten()` gebruikt `bh-kpi-waarde`, `tekenKpi()` gebruikt `bh-kpi-getal`. Alleen de tweede is
gedefinieerd (`beheer/beheer.css:61`). Gemeten computed style (meting 10): keten-KPI
`fontSize 15px / display inline`, bovenste KPI `fontSize 26px / display block`.

Faalscenario: de vijf tegels van de commerciële keten — Dossiers, Niveau 1/2/3, Gegevenssoorten —
tonen hun getal op bodytekstgrootte en op dezelfde regel als het label. Een cijfer dat niet als
cijfer leest, wordt overgeslagen. Het commentaar twee regels hoger (261-262) waarschuwt voor exact
dit mechanisme bij de merkjes, en de val zit in de KPI ernaast.

### B17 · LAAG · beheer/beheer.js:330-336 — een gefaalde `/niveaus` laat de keten-KPI en de telling LEEG achter · GECONFIRMEERD

De vangst vult `#keten` en `#overgangen` met een nette melding, maar raakt `#keten-kpi` en
`#keten-telling` niet aan. Gemeten (meting 10, C): `keten_kpi: ""`, `keten_telling: ""`.

Faalscenario: bij een eerste openen met een kapotte ketenroute staat er een lege witte KPI-balk
boven de melding. Bij een VERVERSING blijven daar de getallen van de vorige meting staan — dezelfde
mechaniek als B5, nu binnen een paneel dat al een foutmelding draagt.

### B18 · LAAG · api/rapport/intern-niveaus.js:342 — `niveau` valt terug op 1 voor een dossier dat nooit is berekend · GECONFIRMEERD

`const niveau = stand?.niveau ?? 1` en `perNiveau[niveau] += 1`. Gemeten (meting 10): vier
rapportages zonder dossier leveren de tegel "Niveau 1 · 4 · eerste energieanalyse". Dat is een
afgeleide aanname die als telling in een KPI staat. De route geeft wel een `toelichting` mee en het
scherm rendert die (regel 279), maar onder de tabel en niet bij de tegel.

Faalscenario: management leest "Niveau 1: 4" als vier dossiers die op niveau 1 zijn vastgesteld,
terwijl er voor nul dossiers een niveau is berekend (`aangelegd: false`, `niveaulabel: null`).

### B19 · LAAG · beheer/beheer.js:146-147 — de statuskleur van een aandachtsrij is altijd oranje · GECONFIRMEERD

`merk(b.status, b.status === 'ACTIEF' ? 'groen' : 'oranje')`, in een lijst waar `aandacht()` ACTIEF
er juist uitfiltert. Gevolg: `WACHT_OP_LICENTIE` (gevolg `POORT_VALT_OM`) en `UITGESCHAKELD` (door
een mens bewust uitgezet) krijgen dezelfde oranje kleur. De `Gevolg`-kolom ernaast draagt de kleur
wel; de statuskolom voegt niets toe en kan een licentieblokkade als "aandachtspunt" laten lezen.

### B20 · LAAG · beheer/beheer.js:297-308 — een mislukte `Herkans` stapelt foutmeldingen in de cel · GECONFIRMEERD (bron)

`knop.parentNode.appendChild(m)` voegt bij elke mislukte poging een nieuwe `<span>` toe; de vorige
blijft staan. Drie klikken geven drie identieke regels onder dezelfde knop.

### B21 · LAAG · railpack.json:10-11 + api/server.js — het scherm is in geen enkele productie-opstelling bereikbaar · GECONFIRMEERD

`railpack.json` sluit `beheer` en `beheer/**` uit van de statische uitlevering, en `api/server.js`
heeft geen `express.static`: `GET /beheer/` geeft daar 404 (meting 3). Het scherm bestaat dus alleen
achter `scripts/dev-server.mjs`. Dat is in overeenstemming met §39 ("geen afzonderlijk publiek
toegankelijk beheerscherm" en "ontwikkel waar nodig een lokale integratieadapter"), maar het hoort
expliciet in het eindrapport te staan: §40/§41/§42 zijn hiermee alleen LOKAAL geleverd. Bovendien
roept `beheer.js:75` `/api/intern/beheer…` RELATIEF aan, zodat het scherm bij elke poging om
`beheer/` tóch vanaf de statische host te serveren stil 404's zou krijgen (ADR-001 zet site en API
op twee hosts).

### B22 · LAAG · beheer/beheer.js — §40/§41/§42 zijn gedeeltelijk geleverd · GECONFIRMEERD

Het scherm roept 5 eindpunten aan (meting 11). Niet aangeroepen, hoewel aanwezig en achter dezelfde
grendel: `/api/intern/beheer/rapportage/:id`, en van `intern-niveaus.js` de tien routes
`/niveaus/:id`, `/niveaus/:id/gegeven`, `/verzet`, `/review`, `/businesscase` (GET en POST),
`/offerte`, `/opvolging` (GET en POST) en `/portefeuille`. Niet op het scherm van de §40-lijst:
Leads, Geografische entiteiten, Gebiedsprofielen, Capacity Intelligence, Netbeheerder Intelligence,
Lokale initiatieven, Opportunity Intelligence, Licenties, SEO-publicatiekandidaten,
Authority-producten, Financiële analyses, Productieconfiguratie. Van §42: Volgende geplande
synchronisatie, Retries (`wachtrij.toestand().herkansingen` komt binnen en wordt niet getoond),
Verwerkingskosten, SEO-publicatiepoorten, Beveiligingsstatus. En de `congestie`-aggregatie die
`api/rapport/beheer.js:151-178` met zorg berekent (§11/§13, met een eigen bak `niet_vastgesteld`)
wordt door het scherm niet gerenderd — het scherm toont geen enkel congestiesignaal, terwijl §41
daar expliciet om vraagt.

Faalscenario: de overgangstabel belooft uitleg bij een knop die grijs blijft, maar er is in het hele
scherm geen enkele knop om een dossier te verzetten, een review vast te leggen of een offerte voor
te bereiden. De commerciële keten is read-only; §41 vraagt "een bruikbare commerciële omgeving voor
sales en management".

---

## Wat ik niet heb kunnen meten

1. **Een `Herkans` die werkelijk doorloopt.** `verwerkOpnieuw()` laat de server de echte adapters
   (PDOK, 3DBAG, PVGIS) bellen. Dat is een verzoek naar een externe host en valt buiten mijn
   opdracht. Daarom is B1 gemeten op de exacte regel (`opslag.werkBij` met `opslag.STATUS.BEZIG`)
   in een eigen harnas tegen een wegwerpopslag, en niet via de route. De 400/404/409-paden van
   `/herkans` zijn wél over de route gemeten.
2. **Het gedrag ná een voltooide herkansing.** Of `bewaarResultaat()` de door B1 gewiste status
   altijd herstelt, hangt af van of de keten tot het einde komt; de faalweg (crash, herstart,
   uitzondering) heb ik niet kunnen afdwingen zonder de externe bronnen.
3. **Productie.** Geen enkel verzoek naar een externe host of naar de live apex. Of `railpack.json`
   ook werkelijk is wat Railway uitlevert, is niet gemeten — alleen wat het bestand voorschrijft.
4. **De §43-sleutel in commit 23def60.** Buiten mijn gebied en buiten mijn read-only mandaat; wel
   gezien dat `scripts/browsertest-twaalf.mjs:44-57` die gebeurtenis beschrijft.
5. **De volledige suite en de mutatieproef.** Per opdracht niet gedraaid. Alleen de drie
   toetsbestanden van dit gebied (82/82 PASS).
6. **Toegankelijkheid en mobiel gedrag van het scherm.** Niet in de opdracht; niet gemeten.
7. **Of `BEHEER_SLEUTEL` ergens in een productie-omgeving werkelijk is gezet.** Niet te meten
   zonder de productie-omgeving; B2 is gemeten als gedrag van de code, niet als live configuratie.
8. **Een stabiele werkboom.** `api/server.js` veranderde TIJDENS mijn meting door een andere
   sessie (meting 4b). Alle andere bestanden van mijn gebied — `beheer/*`, `api/rapport/beheer.js`,
   `api/rapport/intern-niveaus.js`, `api/rapport/opslag.js`, `api/rapport/index.js`,
   `scripts/dev-server.mjs`, `scripts/release/releasebranch.mjs` — waren bij afsluiting nog
   ongewijzigd ten opzichte van wat ik heb gelezen; dat heb ik met `git status --porcelain`
   nagekeken. Een bevinding op een bestand dat een andere sessie onder mij vandaan wijzigt, kan
   niettemin zijn achterhaald zonder dat ik het heb gezien.

---

## Eindoordeel

De grendel zelf is op het pad `/api/intern/beheer/*` in BEIDE servers aantoonbaar dicht — elke route
die het scherm aanroept gaf zonder sleutel 401 en zonder serverconfiguratie 503, de vergelijking
gaat via `timingSafeEqual`, de sleutel staat niet in de HTML en niet in `localStorage`, en het
scherm schrijft nergens via `innerHTML`. Dat deel is goed gebouwd. Maar ernaast stond in
`api/server.js` nog één `/api/intern`-route met een eigen, zwakkere grendel die op een sleutel van
één teken opengaat en per teken lekt (B2) — tijdens deze sessie door een andere sessie gerepareerd
en door mij nagemeten — terwijl de releasecontrole die daar voor gebouwd is dat soort route nog
steeds doorlaat omdat zij de NAAM van de omgevingsvariabele als bewijs accepteert (B3). Inhoudelijk is het
scherm op vier plaatsen onwaar: `Herkans` wist de status van de rapportage die hij moet redden en
laat een rij met een LEEG statusmerkje achter (B1, B10); de overgangstabel zegt "geen voorwaarde" bij
precies de vier overgangen die een voorwaarde hebben, omdat de route een functie serialiseert (B4);
de kolom "Reden" van de bronnentabel is structureel leeg omdat het scherm twee velden leest die niet
bestaan (B8); en boven 200 rapportages presenteert het scherm statustellingen over een steekproef
als totaal (B9). De foutbehandeling faalt stil in drie richtingen: `Ververs` laat na een fout alle
tegels op de oude waarde staan met de melding in een grijs kopje (B5), de autologin wist bij elke
fout een geldige sleutel zonder iets te zeggen (B6), en één gefaalde `/bronnen` — de enige route
zonder gemeten inhoud — blokkeert het hele scherm (B7). Daar bovenop gooit het scherm bij elke
verversing 21 kB aan gemeten bronstand weg (`laatste_synchronisatie`, `secret_aanwezig`, `kosten`)
en toont in plaats daarvan het beleid, en het laat de modus van de mail- en CRM-adapter onvermeld —
waarmee een scherm met groene cijfers boven een keten in testmodus kan staan (B13, B14). Geen
klantgegeven gevonden in enige tegel en geen dode knop: de vijf eindpunten die het scherm aanroept
bestaan alle vijf en antwoorden met de velden die het scherm ervan leest, op de drie genoemde
veldmismatches na.

22 bevindingen gemeten, waarvan B2 tijdens deze sessie door een andere sessie is gerepareerd en
door mij nagemeten. Open: 21.

EINDOORDEEL DASHBOARD = BEVINDINGEN (21)
