# Review ronde 3 — SECURITY

Gebied: `api/server.js`, `scripts/dev-server.mjs`, `api/rapport/beheer.js`,
`api/rapport/intern-niveaus.js`, `scripts/release/secretaudit.mjs`,
`intelligence/ops/geheimenscan.mjs`.

BASE SHA = `c5131223103ef2c9101e8638cb7a79bea5f4ca17` (tak `impl/fase1-rapportengine-20261129`)
De repository is niet gewijzigd. Alle mutatieproeven zijn op een KOPIE in een eigen
tijdelijke map gedaan. Alle verzoeken gingen naar `127.0.0.1` op poorten 45731–45740;
elk servеrproces is met zijn eigen PID gedood. Geen enkele sleutelwaarde staat in dit
rapport; waar een sleutel is gebruikt staat alleen zijn lengte.

---

## Wat ik heb gemeten

### 1 · Elke `/api/intern`-route in BEIDE servers, uit de bron

```
$ grep -n "^app\.\(use\|get\|post\|put\|delete\|all\)" api/server.js
72:app.use((req, res, next) => {
85:app.use(express.json({ limit: "8kb" }));
86:app.use((err, _req, res, next) => {
91:app.get("/health", (_req, res) => res.json({ ok: true }));
108:app.use("/api/public/site", rapportage.routes);
109:app.use("/", rapportage.uitgifteRoutes);
135:app.use("/api/intern/beheer", maakBeheerRoutes({
155:app.use("/api/intern/beheer", sleutelgrendel(), maakNiveauRoutes({
163:app.get("/api/intern/rapportage/toestand", (req, res) => {
269:app.post("/api/brochure", async (req, res) => {
333:app.use((_req, res) => res.status(404).json({ ok: false, error: "not_found" }));

$ grep -n "^app\.\(use\|get\|post\|put\|delete\|all\)" scripts/dev-server.mjs
69:app.use(express.json({ limit: '8kb' }));
74:app.use('/api/public/site', keten.routes);
75:app.use('/', keten.uitgifteRoutes);
77:app.use('/api/intern/beheer', maakBeheerRoutes({
87:app.use('/api/intern/beheer', sleutelgrendel(), maakNiveauRoutes({
96:app.get('/api/intern/rapportage/toestand', sleutelgrendel(), (_req, res) => {
129:app.get('/api/intern/rapportage/testadapters', sleutelgrendel(), (_req, res) => res.json({
155:app.use((req, res, next) => {
175:app.use((_req, res) => res.status(404).type('html').send('<h1>404</h1>'));
181:app.use((fout, _req, res, _next) => {
```

Er zijn vier `/api/intern`-montages in de ontwikkelserver en drie in de productieserver.
Drie van de vier dragen `sleutelgrendel()`, één `maakBeheerRoutes()` (die de grendel
binnenin zet). **Eén route draagt een EIGEN grendel: `api/server.js:163`.** Dat is de
enige afwijking, en zij is de bron van bevinding 4.

### 2 · Scenario A — geen sleutel in de omgeving (valt de grendel open of dicht?)

```
--- SCENARIO A: GEEN SLEUTEL IN DE OMGEVING ---
/api/intern/beheer/overzicht               (curl normaliseerde; zie D2)
/api/intern/beheer/bronnen                 503
/api/intern/beheer/niveaus                 503
/api/intern/rapportage/toestand            503
/api/intern/rapportage/testadapters        404
--- POST zonder sleutel ---
/api/intern/beheer/herkans                 503
/api/intern/beheer/ruim-op                 503
/api/intern/beheer/portefeuille            503
--- lichaam ---
{"ok":false,"waarom":"het beheerscherm is niet ingeschakeld: RAPPORT_BEHEER_SLEUTEL ontbreekt of is korter dan 24 tekens"}
{"ok":false,"error":"niet_ingericht","waarom":"deze route is afgeschermd; zet RAPPORT_BEHEER_SLEUTEL om hem te gebruiken"}
```

De grendel valt bij een ontbrekende sleutel **DICHT**. Geen kritieke bevinding hier.

### 3 · Scenario B — `RAPPORT_BEHEER_SLEUTEL` van 6 tekens

```
lengte van de gezette sleutel: 6 tekens
a) /api/intern/beheer/* met de korte sleutel in de kop:
   /api/intern/beheer/overzicht             503
   /api/intern/beheer/niveaus               503
b) /api/intern/rapportage/toestand met de korte sleutel:
   /api/intern/rapportage/toestand          200
   {"ok":true,"wachtrij":{"diepte":0,...},"mail":{"modus":"test"},"crm":{"modus":"test"}}
c) dezelfde route ZONDER kop:                404
d) met Authorization: Bearer <korte sleutel>: 404
```

### 4 · Scenario C — alleen de OUDE naam `BEHEER_SLEUTEL`, 1 teken lang

```
BEHEER_SLEUTEL lengte: 1 teken(s); RAPPORT_BEHEER_SLEUTEL is NIET gezet
   /api/intern/beheer/overzicht (met kop)     503
   /api/intern/rapportage/toestand (met kop)  200
   {"ok":true,"wachtrij":{...},"mail":{"modus":"test"},"crm":{"modus":"test"}}
   brute force van 1 teken: alle 94 printbare tekens langs de route
   aantal tekens dat 200 gaf: 1 van 94 pogingen (geen tempogrens, geen vertraging)
```

### 5 · Scenario D — padtraversal met een GELDIGE sleutel van 48 tekens

```
--- D1 · PADTRAVERSAL, MET geldige sleutel ---
/api/intern/beheer/rapportage/../../../etc/passwd         404  {"ok":false,"error":"not_found"}
/api/intern/beheer/rapportage/..%2f..%2f..%2fetc%2fpasswd 400  {"ok":false,"waarom":"geen geldige rapportage-identificatie"}
/api/intern/beheer/rapportage/%2Fetc%2Fpasswd             400  idem
/api/intern/beheer/rapportage/..%252f..%252fetc           400  idem
/api/intern/beheer/rapportage/aaaaaaaaaaaaaaaa%00         400  idem
/api/intern/beheer/rapportage/aaaaaaaaaaaaaaaa..%00.json  400  idem
/api/intern/beheer/niveaus/..%2f..%2f..%2fetc%2fpasswd    400  idem
/api/intern/beheer/niveaus/%2Fetc%2Fpasswd                400  idem
/api/intern/beheer/niveaus/aaaaaaaaaaaaaaaa%00/businesscase 400 idem
/api/intern/beheer/niveaus/....%2f....%2f%2fetc           400  idem

--- D2 · zonder sleutel ---
/api/intern/beheer/rapportage/../../../etc/passwd         404   (curl normaliseert de `..` weg)
/api/intern/beheer/niveaus/..%2f..%2fetc                  401   (grendel komt eerst)

--- D3 · POST /herkans met een pad als rapport_id ---
rapport_id=../../../etc/passwd        400  geen geldige rapportage-identificatie
rapport_id=/etc/passwd                400  idem
rapport_id=aaaaaaaaaaaaaaaa/../../x   400  idem
rapport_id=(leeg)                     400  idem
rapport_id=null                       400  idem

--- D4 · grendelgedrag ---
fout van juiste lengte (48 tekens)  401  {"ok":false,"waarom":"geen geldige beheersleutel"}
1 teken                             401  idem
200 pogingen met foute sleutel -> codes:  200× 401
```

### 6 · Scenario E/F — een worp uit een interne route, en de 60-secondenteller

```
--- E1 · POST /api/intern/beheer/ruim-op, met een hangende symlink in de opslagmap ---
HTTP 500  type=text/html; charset=utf-8
<!DOCTYPE html><html lang="en">...<pre>Error: ENOENT: no such file or directory, stat
'…/scratchpad/opslag-E/aaaaaaaaaaaaaaaaaa'<br>    at statSync (node:fs:1725:25)<br>
    at Module.ruimVerlopenOp (file:///Users/…/api/rapport/opslag.js:239:10)<br>
    at file:///Users/…/api/rapport/beheer.js:245:24<br>    at Layer.han…

--- F1 · zelfde worp, met NODE_ENV=production ---
HTTP 500  type=text/html; charset=utf-8
<!DOCTYPE html>…<pre>Internal Server Error</pre>…

--- F2 · leeft het proces nog na 70 s? ---
   proces IS GESTOPT
   /health na 70 s: 000
serveruitvoer:
Error: ENOENT: no such file or directory, stat '…/opslag-F/aaaaaaaaaaaaaaaaaa'
    at statSync (node:fs:1725:25)
    at Module.ruimVerlopenOp (file:///Users/…/api/rapport/opslag.js:239:10)
    at Timeout._onTimeout (file:///Users/…/api/rapport/index.js:157:12)

--- E2 · kapotte JSON ---
/api/brochure             HTTP 400 application/json  {"ok":false,"error":"bad_request"}
/api/public/site/rapport  HTTP 400 application/json  {"ok":false,"error":"bad_request"}
--- E3 · lichaam van 9 kB ---
/api/brochure             HTTP 400  {"ok":false,"error":"bad_request"}
/api/public/site/rapport  HTTP 400  {"ok":false,"error":"bad_request"}
```

`railpack.json` zet geen `NODE_ENV`; de productieomgeving bepaalt dus zelf welke van
de twee antwoorden uit E1/F1 een bezoeker krijgt.

### 7 · Scenario G — de ontwikkelserver

```
beheersleutel uit het bestand gelezen: 48 tekens (niet afgedrukt)
--- G1 · zonder sleutel ---
/api/intern/beheer/overzicht               401
/api/intern/beheer/bronnen                 401
/api/intern/beheer/niveaus                 401
/api/intern/rapportage/toestand            401
/api/intern/rapportage/testadapters        401
--- G2 · met de sleutel ---
/api/intern/beheer/overzicht               200
/api/intern/beheer/niveaus                 200
/api/intern/rapportage/toestand            200
/api/intern/rapportage/testadapters        200
--- G3 · statische laag: bestanden die railpack.json uit productie WEERT ---
/package.json                              200 1985b
/api/rapport/beheer.js                     200 11471b
/api/server.js                             200 15600b
/scripts/dev-server.mjs                    200 11148b
/.gitignore                                200 2813b
/data/seo/paginaclassificatie.json         200 2730813b
/docs/RELEASE-VOORWAARDEN.md               200 20710b
/beheer/index.html                         200 4551b
--- G4 · padtraversal op de statische laag ---
/%2e%2e/%2e%2e/etc/passwd                  404 <h1>404</h1>
/..%2f..%2f..%2fetc%2fpasswd               404 <h1>404</h1>
/%2e%2e%2f.ssh                             404 <h1>404</h1>
/%                                         500 {"ok":false,"fout":"onverwacht",…}
/%zz                                       500 {"ok":false,"fout":"onverwacht",…}
/%2e%2e/                                   200 (de eigen index.html; join() normaliseert)
```

De wortelcontrole van `dev-server.mjs:166`, los nagerekend met de echte `WORTEL`:

```
vraagPad="/../"                            -> /Users/…/projects/                      binnenWortel=false
vraagPad="/../index.html"                  -> /Users/…/projects/index.html            binnenWortel=false
vraagPad="/../vibe-wt-fase0-geheim/x.html" -> /Users/…/projects/vibe-wt-fase0-geheim/x.html  binnenWortel=TRUE
vraagPad="/../../etc/passwd"               -> /Users/…/etc/passwd                     binnenWortel=false
$ ls -d /Users/mounirvanbinsbergen/projects/vibe-wt-fase0*
/Users/mounirvanbinsbergen/projects/vibe-wt-fase0        (geen zustermap met deze prefix)
```

### 8 · De geheimenscan over de GEVOLGDE bestanden van deze repo

```
GEHEIMENSCAN
  gescand        2232 gevolgde tekstbestanden
  overgeslagen   392 (binair, te groot of uitgezonderd)
  patronen       9
  UITSLAG        PASS — geen credentialvormen in de gevolgde bestanden
exit 0
```

### 9 · De geheimenscan over een KOPIE met 16 synthetische geheimen

```
  gescand        16 gevolgde tekstbestanden
  overgeslagen   1 (binair, te groot of uitgezonderd)
  UITSLAG        FAIL — 8 bevinding(en)
  src/01-openai.txt:1       OpenAI-sleutel
  src/02-github.txt:1       GitHub-token
  src/03-aws.txt:1          AWS-sleutel-ID
  src/04-google.txt:1       Google-API-sleutel
  src/05-slack.txt:1        Slack-token
  src/06-resend.txt:1       Resend-sleutel
  src/09-dsn.txt:1          databaseverbinding met wachtwoord
  src/10-toewijzing.txt:1   toewijzing van een geheim aan een letterlijke waarde
exit 1

NIET gemeld:
   07-pem-lang        PEM-privésleutel met een lichaam van 1200 base64-tekens -> GEMIST
   08-pem-kort        (correct: `AAAA` is geen sleutel)
   11-naam-alleen     (correct: een verwijzing naar process.env)
   12-gemarkeerd      echte sk-vorm + `// geheimenscan: ok — …`   -> onderdrukt
   13-jwt             JWT met handtekening                        -> geen patroon
   14-stripe          sk_live_<48 hex>                            -> geen patroon
   15-azure-sas       SharedAccessSignature sig=…                 -> geen patroon
   16-basicauth       Authorization: Basic <base64 admin:geheim>  -> geen patroon
   geheimenscan.mjs   dezelfde sk-vorm in het UITGESLOTEN bestand -> niet gescand
```

### 10 · Een ECHTE privésleutel door de blokkerende poort

```
vorm van het gegenereerde bestand (openssl genrsa 2048, PKCS#8 PEM):
-----BEGIN PRIVATE KEY-----
  regellengte: 64
  regellengte: 64
  totaal regels: 28, bytes: 1704

=== de BLOKKERENDE poort over een boom met één ECHTE privésleutel erin ===
GEHEIMENSCAN
  gescand        1 gevolgde tekstbestanden
  patronen       9
  UITSLAG        PASS — geen credentialvormen in de gevolgde bestanden
EXIT=0

=== het patroon zelf, los ===
  per regel (geheimenscan.mjs:163+183) : false
  hele inhoud (geheimenscan-pem.test)  : false
  zelfde sleutel met \n-ontsnappingen  : true  (deze vorm vindt hij WEL)
```

De toets die het tegendeel beweert, is groen:

```
$ node --test scripts/release/test/geheimenscan-pem.test.mjs
  ✔ TREFFER op: meerdere regels, PKCS#8
  ✔ TREFFER op: meerdere regels, RSA
  ✔ TREFFER op: EC-sleutel
  ✔ TREFFER op: OPENSSH-sleutel
  ✔ TREFFER op: één regel met \n-ontsnappingen
  ✔ TREFFER op: in een JSON-veld
  ✔ de geheimenscan vindt niets in de gevolgde bestanden
ℹ tests 12  ℹ pass 12  ℹ fail 0
```

### 11 · De detectieproef van de secretaudit

```
$ node scripts/release/secretaudit.mjs --detectie
DETECTIEPROEF — synthetische geheimen, geen echte
  GEVONDEN  AWS access key id
  GEVONDEN  GitHub token
  GEVONDEN  Google API key
  GEVONDEN  Resend API key
  GEVONDEN  verbindings-URL met wachtwoord
  GEVONDEN  private key
  GEVONDEN  pad beheersleutel.txt
  GEVONDEN  pad .env
PASS — elk synthetisch geheim is gedetecteerd
EXIT=0
```

Acht uitkomsten bij negen patronen. `PATRONEN` in `secretaudit.mjs:68-110` bevat
`private key`, `AWS access key id`, `GitHub token`, **`Slack token`**, `Google API key`,
`Resend API key`, `verbindings-URL met wachtwoord` en twee padpatronen.
`Slack token` heeft geen voorbeeld in `voorbeelden` (`:298-311`) en wordt dus nooit
geprobeerd.

### 12 · Controle 9 van `releasebranch.mjs`, met de echte bron

```
   /api/intern/beheer                 ok  (bewijs: maakBeheerRoutes())
   /api/intern/beheer                 ok  (bewijs: sleutelgrendel())
   /api/intern/rapportage/toestand    ok  (bewijs: ALLEEN de LETTERLIJKE NAAM RAPPORT_BEHEER_SLEUTEL)

   en een VERZONNEN open route die de naam alleen NOEMT, zonder puntkomma ervoor:
   /api/intern/dump                   ok -> controle 9b LAAT HEM DOOR
```

De verzonnen route:
`app.use("/api/intern/dump", express.Router().get("/alles", (req, res) => res.json({ hint: "geen RAPPORT_BEHEER_SLEUTEL nodig", leads: alleLeads() })));`

### 13 · Scenario H — de portefeuillegrens en de publieke validatie

```
--- H1 · /portefeuille: de route belooft 2097152 bytes; express.json staat op 8 kB ---
   lichaam 1017 bytes (55 panden)        200  {"ok":true,"portefeuille":{"status":"GEREED",…
   lichaam 7015 bytes (373 panden)       200  {"ok":true,…
   lichaam 20009 bytes (1054 panden)     400  {"ok":false,"error":"bad_request"}
   lichaam 200001 bytes (10051 panden)   400  {"ok":false,"error":"bad_request"}

--- H2 · publieke aanvraagroute ---
   honeypot ingevuld (bot)               200  {"ok":true,"rapport_id":null,"status":"IN_BEHANDELING"}
   verboden veld jaarverbruik            422  het veld 'jaarverbruik' wordt … niet verwerkt
   verboden veld portefeuille_bestand    422  idem
   geen locatie                          422  er is geen locatie opgegeven
   e-mail met een spatie erin            422  geen geldig e-mailadres
   kwalificatie met jaarverbruik         422  'jaarverbruik' hoort niet bij de eerste rapportage
   herkomst_url javascript:              202  (veld stil laten vallen — regex eist een beginnende /)
   naam met HTML                         200  (idempotente herhaling)

--- H3 · brochureroute ---
   honeypot ingevuld                     200  {"ok":true}
   onbekende brochure-id (../../etc/passwd) 422  {"ok":false,"error":"brochure"}
   brochure-id __proto__                 200  {"ok":true,"id":"stub-…","visitorMail":true}
   brochure-id constructor               200  {"ok":true,"id":"stub-…","visitorMail":true}
   brochure-id toString                  200  {"ok":true,"id":"stub-…","visitorMail":true}

--- H4 · ondertekende verwijzing /r/:id (RAPPORT_UITGIFTE_SLEUTEL NIET gezet) ---
   geldige vorm, verzonnen handtekening  503  {"ok":false,"fout":"GEEN_SLEUTEL",…}
   zonder t en s                         503  idem
   id als pad (..%2f..%2fetc%2fpasswd)   503  idem
```

### 14 · Scenario I/J — prototypesleutels tegen de drie whitelists

```
--- I1 · de registers, los nagerekend ---
   VASTGOEDTYPEN[__proto__   ] waarheidswaarde: true   ROLLEN[..]: true
   VASTGOEDTYPEN[constructor ] waarheidswaarde: true   ROLLEN[..]: true
   VASTGOEDTYPEN[tostring    ] waarheidswaarde: false  ROLLEN[..]: false
   '__proto__' in GESPREK = true
   'constructor' in GESPREK = true
   'toString' in GESPREK = true
   Object.keys(VASTGOEDTYPEN).length = 13

--- I2 · publieke aanvraagroute ---
   vastgoedtype=__proto__      202  {"ok":true,"rapport_id":"CNSPi4xChh2DmKwukuWQkQ",…}
   vastgoedtype=constructor    202  {"ok":true,"rapport_id":"mZoO4vcFqhnI7qbpKTM_-A",…}
   vastgoedtype=onbestaandtype 422  'onbestaandtype' is geen bekend vastgoedtype
--- I3 ---
   rol=__proto__               202  {"ok":true,…}
   rol=constructor             202  {"ok":true,…}
   rol=onbestaanderol          422  'onbestaanderol' is geen bekende aanvragersrol

wat de server erover logde:
[rapportage] rapportage aangevraagd {"rapport_id":"CNSPi4xChh2DmKwukuWQkQ",…,"type":"__proto__"}
[rapportage] rapportage aangevraagd {"rapport_id":"mZoO4vcFqhnI7qbpKTM_-A",…,"type":"constructor"}

--- J · verzet naar een prototypesleutel, op een BESTAANDE rapportage ---
   naar=__proto__      409  {"ok":false,"waarom":"'__proto__' is geen bekende gesprekstatus"}
   naar=constructor    409  idem
   naar=toString       409  idem
   naar=ONBEKEND       422  'ONBEKEND' is geen bekende gesprekstoestand
--- /gegeven met een prototypesleutel (GEGEVENSSLEUTELS is een Set) ---
   sleutel=__proto__      422  'is geen bekende gegevenssoort'
   sleutel=constructor    422  idem
```

### 15 · De tempogrenzen uit de omgeving

```
   RAPPORT_MAX_PER_IP="veel"  -> MAX_PER_IP=8      VENSTER_MS=600000
   RAPPORT_MAX_PER_IP=""      -> MAX_PER_IP=8      VENSTER_MS=600000
   RAPPORT_MAX_PER_IP="0"     -> MAX_PER_IP=8      VENSTER_MS=600000
   RAPPORT_MAX_PER_IP="-5"    -> MAX_PER_IP=8      VENSTER_MS=600000
   RAPPORT_MAX_PER_IP="abc"   -> MAX_PER_IP=8      VENSTER_MS=600000
   RAPPORT_MAX_PER_IP="99"    -> MAX_PER_IP=99     VENSTER_MS=600000
   RAPPORT_MAX_PER_IP="1e99"  -> MAX_PER_IP=1e+99  VENSTER_MS=600000
   RAPPORT_TEMPO_VENSTER_MS="nonsens" -> VENSTER_MS=600000
```

### 16 · De toetsen van mijn gebied

```
$ node --test api/test/beheer.test.mjs api/test/intern-niveaus.test.mjs api/test/beheer-naad.test.mjs
ℹ tests 82  ℹ suites 19  ℹ pass 82  ℹ fail 0

$ node --test scripts/release/test/geheimenscan-pem.test.mjs
ℹ tests 12  ℹ pass 12  ℹ fail 0
```

---

## Bevindingen

### 1 · KRITIEK — `intelligence/ops/geheimenscan.mjs:163` + `:183` (patroon op `:107`) · GECONFIRMEERD

De blokkerende geheimenpoort test elk patroon tegen **één regel tegelijk**
(`const regels = inhoud.split("\n")` op `:163`, `p.re.test(regels[i])` op `:183`).
Het PEM-patroon van `:107` eist een kop én een lichaam van 100 tekens. In een echte
PEM staat de kop op regel 1 en het lichaam op de regels daarna — de kopregel heeft dus
nooit een lichaam en de lichaamsregels nooit een kop. Het patroon kan op een
meerregelige PEM **niet afgaan**.

Tweede, onafhankelijke oorzaak: `(?:[A-Za-z0-9+/=]|\\n){100,}` staat geen ECHT
regeleinde in het lichaam toe, en `openssl` breekt het lichaam op 64 kolommen af. Ook
een scan over de HELE inhoud zou hem daarom missen — gemeten: `re.test(inhoud)` is
`false`.

Faalscenario (uitgevoerd op een kopie): commit `sleutels/id_rsa.pem`, een echte
RSA-2048 PKCS#8 privésleutel van 1704 bytes, en draai de poort. Uitkomst:
`UITSLAG PASS — geen credentialvormen in de gevolgde bestanden`, exit 0. De poort die
volgens zijn eigen kop (`:6`) bestaat omdat *"deze repository PUBLIEK is"* en *"een
gecommit geheim onmiddellijk openbaar"*, laat de zwaarste vorm van geheim door.

Verzwarend: `scripts/release/test/geheimenscan-pem.test.mjs:57-60` toetst exact het
tegendeel (`TREFFER op: meerdere regels, PKCS#8`) en is GROEN, omdat hij de regex
tegen een hele string legt in plaats van per regel, en omdat zijn `LICHAAM` precies
één regel van 100 tekens is. Dit is de proef-die-niet-kan-falen uit §66: de toets
bewijst een vermogen dat de poort niet heeft.

Geen tweede net: `secretaudit.mjs` meet de historie alleen op PAD
(`historiePaden():147` filtert op `x.opPad`) en zijn padpatronen (`:95`, `:109`) dekken
`beheersleutel.txt`, `uitgiftesleutel.txt` en `.env*` — niet `.pem`, `.key` of `id_rsa`.

### 2 · HOOG — `api/server.js:288` · GECONFIRMEERD

`const brochure = BROCHURES[slug];` is een indexering op een object-literal. Een
prototypesleutel is waarheidswaarde-waar, dus de whitelist uit `:36-42` wordt omzeild.

Faalscenario, zonder enige sleutel:
`POST /api/brochure {"email":"<willekeurig>","phone":"0612345678","brochure":"__proto__"}`
→ `HTTP 200 {"ok":true,"id":"stub-…","visitorMail":true}`. Er gaan **twee mails** uit:
één naar `sales@vibeenergy.nl` met `Brochure: undefined` en één naar het door de
aanvaller gekozen adres met de link `https://www.vibeenergy.nl/undefined`. Hetzelfde
met `constructor` en `toString`. De opmerking op `:34-35` — *"De client levert alleen
het id; URL en titel komen altijd van de server"* — houdt dus niet: de client bepaalt
of de whitelist überhaupt wordt geraadpleegd.

### 3 · HOOG — `api/rapport/aanvraag.js:62` en `:68` · GECONFIRMEERD

`VASTGOEDTYPEN[s]` en `ROLLEN[s]` hebben dezelfde constructie.

Faalscenario, zonder enige sleutel:
`POST /api/public/site/rapport {"email":"…","postcode":"1234AB","vastgoedtype":"__proto__"}`
→ `HTTP 202`, en de server logt `"type":"__proto__"`. De aanvraag wordt aangemaakt,
in de wachtrij gezet en met dat vastgoedtype opgeslagen. Idem voor `"constructor"` en
voor `rol`.

De kop van dit bestand (`:9-15`) noemt *"een onbekend vastgoedtype"* als een van de
dingen die deze route **moet** tegenhouden, met een gemeten gevolg erbij: *"`--type
Appartement` gaf het dak van een complex van 69 woningen aan één appartement."* De
enige plek waar dat wordt afgedwongen, is de ingang, en de ingang is omzeilbaar.

### 4 · HOOG — `api/server.js:182` en `:190` · GECONFIRMEERD

`/api/intern/rapportage/toestand` draagt een EIGEN grendel in plaats van
`sleutelgrendel()`. Drie afwijkingen ten opzichte van `beheer.js:76-92`:

* **geen minimumlengte.** `sleutelUitOmgeving()` (`beheer.js:37-41`) weigert onder 24
  tekens; deze route neemt elke niet-lege waarde.
* **geen `timingSafeEqual`.** `req.get("X-Beheer-Sleutel") !== sleutel` is een gewone
  stringvergelijking. `scripts/dev-server.mjs:96-102` heeft diezelfde eigen grendel
  juist om deze reden al vervangen; `api/server.js` niet.
* **tweede sleutelnaam.** `process.env.BEHEER_SLEUTEL` is een terugval die geen andere
  laag kent.

Faalscenario A: zet `RAPPORT_BEHEER_SLEUTEL` op 6 tekens. Elke `/api/intern/beheer`-route
antwoordt dan 503 ("korter dan 24 tekens"), maar
`GET /api/intern/rapportage/toestand` met `X-Beheer-Sleutel: <6 tekens>` geeft
**200** met de wachtrijdiepte, de verwerkingstellingen en de mail- en CRM-modus.

Faalscenario B: zet alleen `BEHEER_SLEUTEL` op **1 teken**. Alle beheerroutes 503;
deze route 200. Gemeten: 94 verzoeken met elk printbaar teken vonden de sleutel in
één ronde, zonder tempogrens en zonder vertraging.

Faalscenario C: de twee servers lopen uiteen voor hetzelfde pad.
`Authorization: Bearer <sleutel>` werkt op de ontwikkelserver (via `sleutelgrendel`)
en geeft op de productieserver 404 — "een route waarvan niemand het gedrag kent",
precies waar `dev-server.mjs:91-95` voor waarschuwt.

### 5 · HOOG — `api/rapport/index.js:157` + `api/rapport/opslag.js:239` · GECONFIRMEERD

`setInterval(… opslag.ruimVerlopenOp() …, 60_000)` staat zonder `try`. In
`ruimVerlopenOp()` werpt `statSync(map)` op elke ingang in de opslagwortel die niet
te `stat`-en is. Het commentaar eronder (`:242-245`) vangt een onleesbare *meta* op,
maar de worp komt een regel eerder.

Faalscenario (uitgevoerd): leg één onbereikbare ingang in `RAPPORT_OPSLAG` en wacht.
Gemeten: na 70 s is het proces weg (`/health` = `000`) met
`Error: ENOENT … at Timeout._onTimeout (api/rapport/index.js:157:12)`. Een
herstartende container valt elke 60 seconden opnieuw om zolang de ingang bestaat.
Dezelfde worp is als HTTP 500 bereikbaar via `POST /api/intern/beheer/ruim-op`.

Tweede, remote variant (**VERMOEDEN**, niet gemeten): `readdirSync` en `statSync` in
`ruimVerlopenOp()` staan niet onder één slot, en de functie wordt door drie plekken
aangeroepen (de teller in `index.js:157`, de teller in `api/server.js:60` en de route
in `beheer.js:245`). Twee gelijktijdige opruimrondes waarbij de een een map verwijdert
tussen het `readdirSync` en het `statSync` van de ander, geven dezelfde ENOENT.

### 6 · MIDDEL — `api/server.js:86` · GECONFIRMEERD

De enige foutafhandelaar met vier argumenten staat op regel 86, dus **vóór** alle
routes. Express kiest foutafhandelaars op montageorde: deze vangt alleen de worpen van
`express.json()` erboven. Alles wat de beheerrouter, de niveaurouter of de
uitgifterouter werpt, komt bij de standaardafhandelaar van express uit.

Faalscenario (uitgevoerd, bevinding 5 als aanleiding): zonder `NODE_ENV` antwoordt
`POST /api/intern/beheer/ruim-op` met een HTML-pagina met de volledige stacktrace —
absolute paden (`/Users/mounirvanbinsbergen/projects/vibe-wt-fase0/api/rapport/opslag.js:239`),
de mappenstructuur en de express-versiepaden. Met `NODE_ENV=production` blijft het bij
`Internal Server Error`. `railpack.json` zet geen `NODE_ENV`, dus welk van beide een
bezoeker krijgt, hangt af van de omgeving van de container en is in deze repository
niet vastgelegd. `api/rapport/index.js:265-279` en `scripts/dev-server.mjs:177-186`
dekken dit lek allebei expliciet af; de productieserver als geheel niet.

### 7 · MIDDEL — `intelligence/ops/geheimenscan.mjs:41` · GECONFIRMEERD

`UITGEZONDERD` bevat `/(^|\/)ops\/geheimenscan\.mjs$/` — de scanner sluit zijn eigen
bestand op PAD uit. Gemeten op een kopie: een geldige `sk-`-vorm die aan
`intelligence/ops/geheimenscan.mjs` is toegevoegd, wordt niet gemeld (hij valt in de
392 respectievelijk 1 "overgeslagen"). Dat is precies de constructie waar de kop van
hetzelfde bestand (`:92-95`) tegen argumenteert: *"De oplossing is NIET een
uitzonderingslijst met die twee paden erop: dan verbergt zij op een dag een echte
sleutel in precies die bestanden."* `secretaudit.mjs:120` en `:122` sluiten beide
scanners op dezelfde manier uit.

Faalscenario: wie een sleutel in een van de twee scannerbestanden zet — en dat is waar
patroontabellen worden bijgewerkt — passeert beide poorten.

### 8 · MIDDEL — `scripts/release/secretaudit.mjs:68-110` · GECONFIRMEERD

De zeven INHOUDspatronen van `PATRONEN` worden nergens op inhoud toegepast.
`historiePaden():147` filtert op `x.opPad`; `templatesMetWaarde():213/228` draagt zijn
eigen regexen; `artefacten()` somt alleen ZIP's op; `audit():338-346` roept niets
anders. Ze bestaan dus uitsluitend om door `detectieproef()` tegen zichzelf te worden
geprobeerd.

Gevolg voor de uitslag: de kop van het script (`:8`) belooft antwoord op *"1. WERKBOOM
— staat er nu een geheim in de bestanden?"*, maar `audit()` meet daarvoor alleen
`werkboom_schoon = git status --porcelain === ''` (`:343`) — dat meet ONGECOMMITTE
WIJZIGINGEN en geen geheim. De CLI drukt die vraag ook niet als kopje af. Wie
`secretaudit` groen ziet, heeft over de inhoud van de werkboom niets gemeten; dat deed
alleen de geheimenscan, en die heeft bevinding 1.

### 9 · MIDDEL — `scripts/release/secretaudit.mjs:298-311` · GECONFIRMEERD

De detectieproef draagt zes inhoudsvoorbeelden en twee padvoorbeelden bij negen
patronen. `Slack token` (`:72`) heeft geen voorbeeld. Gemeten: de proef meldt acht
uitkomsten en `PASS — elk synthetisch geheim is gedetecteerd`.

Faalscenario: breek het Slack-patroon (bijvoorbeeld `xox[abprs]` → `xox[abprz]`) en de
proef blijft `PASS` met acht GEVONDEN-regels. De §44-eis is voor dat patroon niet
ingevuld, terwijl de uitslagregel suggereert dat zij voor alle geldt.

### 10 · MIDDEL — `scripts/release/releasebranch.mjs:392-394` · GECONFIRMEERD

Controle 9b — de controle die volgens haar eigen kop (`:375-383`) voor exact dit soort
gaten is gebouwd — accepteert als bewijs van een grendel óók de enkele aanwezigheid van
de LETTERLIJKE TEKST `RAPPORT_BEHEER_SLEUTEL` ergens vóór de eerste puntkomma na de
montage (`([^;]*)` op `:388`).

Gemeten op de echte bron: `/api/intern/rapportage/toestand` haalt de controle op
niets anders dan die naam — de controle kan dus niet zien dat die grendel geen
minimumlengte en geen constante-tijdvergelijking heeft (bevinding 4).

Faalscenario (nagerekend met dezelfde regex en dezelfde beslisregel): de volledig open
route
`app.use("/api/intern/dump", express.Router().get("/alles", (req, res) => res.json({ hint: "geen RAPPORT_BEHEER_SLEUTEL nodig", leads: alleLeads() })));`
wordt door controle 9b doorgelaten. Eén tekenreeks in een antwoordlichaam of een
logregel is genoeg om de poort te passeren.

### 11 · MIDDEL — `scripts/dev-server.mjs:166` · GECONFIRMEERD (logica) / VERMOEDEN (uitbuitbaarheid)

`if (!vol.startsWith(WORTEL)) continue;` vergelijkt zonder afsluitende
padscheiding. Elke zustermap wier naam met `vibe-wt-fase0` begint, valt daarmee
BINNEN de controle. Nagerekend met de echte `WORTEL`:
`/../vibe-wt-fase0-geheim/x.html` → `binnenWortel=TRUE`.

Faalscenario: `GET /%2e%2e/vibe-wt-fase0-<achtervoegsel>/<bestand>` levert een bestand
buiten de site. Op deze machine bestaat vandaag geen zustermap met die prefix
(`ls -d …/vibe-wt-fase0*` geeft één regel), dus de fout is nu niet uit te buiten; het
is wel precies het soort naam dat in een boom met tientallen `vibe-wt-*`-werkbomen
ontstaat. De juiste vorm is `startsWith(WORTEL + sep)`.

### 12 · LAAG — `scripts/dev-server.mjs:155-173` · GECONFIRMEERD (bestandsuitgifte) / VERMOEDEN (sleutelbestand)

De statische laag levert ELK bestand onder de wortel, zonder lijst van toegestane
mappen en zonder lijst van toegestane extensies (onbekende extensies gaan als
`application/octet-stream` de deur uit). Gemeten: `200` voor `/api/server.js`,
`/api/rapport/beheer.js`, `/scripts/dev-server.mjs`, `/package.json`, `/.gitignore`,
`/docs/RELEASE-VOORWAARDEN.md`, `/data/seo/paginaclassificatie.json` (2,7 MB) en
`/beheer/index.html` — alle acht staan in de `exclude`-lijst van `railpack.json` en
horen dus niet bij de publieke site.

Faalscenario (VERMOEDEN, niet uitgevoerd omdat het een bestand in de werkboom zou
schrijven): `dev-server.mjs:209-213` schrijft de beheersleutel naar
`RAPPORT_OPSLAG/beheersleutel.txt` met rechten `0600`. Wijst `RAPPORT_OPSLAG` naar een
pad onder de wortel — en dat heeft `scripts/browsertest-twaalf.mjs` volgens zijn eigen
commentaar (`:44-59`) eerder gedaan, met `uitvoer/browserreizen/opslag` — dan levert
`GET /<dat pad>/beheersleutel.txt` de sleutel uit zonder enige kop. Rechten 0600
helpen niet wanneer de server het bestand voor je leest. De server luistert alleen op
`127.0.0.1`.

### 13 · LAAG — `api/rapport/beheer.js:76-92` · GECONFIRMEERD

De beheergrendel kent geen tempobegrenzing en geen vertraging. Gemeten: 200 verzoeken
met telkens een andere foute sleutel gaven 200× `401`, zonder oponthoud. Met een
sleutel van 36 willekeurige bytes is raden niet het probleem; met een door een mens
gekozen wachtwoord van 24 tekens is het dat wel, en de enige rem is dan afwezig.
De publieke routes hebben wél een teller (`aanvraag.js:190-208`); de interne niet.

### 14 · LAAG — `api/rapport/aanvraag.js:45-56` · GECONFIRMEERD

`uitOmgeving()` vangt leeg, `"abc"`, `"0"` en `"-5"` correct af en valt terug op de
standaard — de grens gaat door een onleesbare waarde dus niet uit. Eén vorm komt er
wel door: `RAPPORT_MAX_PER_IP=1e99` geeft `MAX_PER_IP = 1e+99`, want
`Number.isFinite(1e99)` is waar. Dat is in de praktijk "geen grens", precies wat het
commentaar op `:49-51` verbiedt. Faalscenario: één typefout of één kopieeractie met
een exponent in de omgevingsconfiguratie zet de tempobegrenzing van de publieke
aanvraagroute uit, zonder dat er iets afwijkt in een log of een scherm. Een
bovengrens (`n > 0 && n <= 1000`) zou dat afdekken.

### 15 · LAAG — `api/rapport/intern-niveaus.js:62` en `:858-863` · GECONFIRMEERD

`MAX_PORTEFEUILLE_BYTES` is 2 MB en de route antwoordt bij overschrijding `413` met de
grens erbij. In beide servers staat `express.json({ limit: '8kb' })` ervoor
(`api/server.js:85`, `scripts/dev-server.mjs:69`), dus het 413-tak is dode code.
Gemeten: 7015 bytes (373 panden) → `200`; 20009 bytes (1054 panden) →
`400 {"ok":false,"error":"bad_request"}`. Het commentaar op `:57-61` belooft "ruim
duizend panden"; de werkelijke bovengrens ligt rond de 400. De eigen toets
(`api/test/intern-niveaus.test.mjs`, *"een lijst boven de grens wordt geweigerd met 413
en niet gelezen"*) is groen omdat hij de router zonder die lichaamsgrens monteert — ook
hier bewijst de toets gedrag dat de opstelling niet heeft. Geen beveiligingsgat (de
werkelijke grens is stRENGER), wel een onjuiste belofte en een onbereikbaar antwoord.

### 16 · LAAG — `api/rapport/intern-niveaus.js:455` · GECONFIRMEERD

`!(naar in GESPREK)` is een `in`-test op een object-literal; `'__proto__' in GESPREK`,
`'constructor' in GESPREK` en `'toString' in GESPREK` zijn alle drie waar. Gemeten:
`POST …/verzet {"naar":"__proto__"}` komt door deze controle en wordt een laag dieper
door `verzet()` geweigerd met `409 "'__proto__' is geen bekende gesprekstatus"` in
plaats van de bedoelde `422` met de lijst erbij. Geen toestandsverandering, dus geen
gat — de dieptewerking houdt. Zelfde klasse als bevinding 2 en 3; `/gegeven` doet het
goed met een `Set` (`:73`).

### 17 · LAAG — `api/rapport/index.js:343` + `:115-118` · VERMOEDEN

`verwerkOpnieuw()` geeft `contact: null` mee aan `maakEnBewaar()`, en die leest op
`:116` `contact.email`. Een herkansing via `POST /api/intern/beheer/herkans` kan
daarmee alleen op `500 {"ok":false,"waarom":"de herkansing mislukte: …"}` uitkomen, en
nooit op het vriendelijke antwoord dat `:346-351` beschrijft. Niet uitgevoerd: de
aanroep laat de engine lopen en die bevraagt externe bronnen.

### 18 · LAAG — `scripts/dev-server.mjs:157` · GECONFIRMEERD

`decodeURIComponent(req.path)` werpt op een onvolledige procentontsnapping. Gemeten:
`GET /%` en `GET /%zz` geven `500 {"ok":false,"fout":"onverwacht",…}` in plaats van
`400`. De vangnetafhandelaar op `:181` houdt de stacktrace binnen, dus er lekt niets.

### Wat ik heb geprobeerd te laten falen en NIET heb kunnen laten falen

Deze punten horen in het rapport omdat zij de aanval zijn die niet werkte:

* **Padtraversal op elke `:id`-route.** `opslag.geldigId()` (`opslag.js:52-55`,
  `/^[A-Za-z0-9_-]{16,64}$/`) houdt `..`, `..%2f`, `%2F`, dubbele codering, `%00` en
  een absoluut pad tegen, in `GET /beheer/rapportage/:id`, in alle tien
  `/beheer/niveaus/:id`-routes en in `POST /herkans` via het lichaam. Elke poging gaf
  `400` of `404`; geen enkele raakte het bestandssysteem.
* **De grendel bij een ontbrekende sleutel.** Valt DICHT, in beide servers, op elke
  route, met `503` en de reden erbij.
* **Sleutelvergelijking in `beheer.js`.** `sleutelKlopt()` (`:49-55`) gebruikt
  `timingSafeEqual` en weigert op lengteverschil vóór de vergelijking; de lengte is
  geen geheim. `MINIMALE_SLEUTEL = 24` wordt afgedwongen in `sleutelUitOmgeving()`.
* **De ondertekende verwijzing.** `toetsVerwijzing()`
  (`scripts/rapport/uitgifte.mjs:94-116`) toetst de HMAC VÓÓR de vervaltijd, met
  `timingSafeEqual`, en de vervaltijd staat in de ondertekende tekst. Een verzonnen
  handtekening, een ontbrekende `s`/`t` en een pad als `:id` geven alle drie hetzelfde
  antwoord. Zonder `RAPPORT_UITGIFTE_SLEUTEL` is de hele uitgifte dicht (`503`).
* **De ontwikkelserver.** Alle vier `/api/intern`-routes zitten achter de grendel,
  inclusief `/api/intern/rapportage/testadapters` — het gat van deze ronde is
  werkelijk gedicht: `401` zonder sleutel, `200` met.
* **Invoer op de publieke aanvraagroute.** Honeypot (`200` stil, geen rapportage),
  verboden velden (`422` met de veldnaam), verboden veld binnen `kwalificatie`
  (`422`), ontbrekende locatie (`422`), ongeldig e-mailadres (`422`),
  `herkomst_url: "javascript:alert(1)"` (stil laten vallen door
  `/^\/[\w\-./?=&%]{0,299}$/` op `:148`), HTML in `naam` (ontsnapt via `esc()` en komt
  niet in de opslag door `schoonAanvraag()`), kapotte JSON en een lichaam van 9 kB
  (`400` zonder stacktrace).
* **De geheimenscan op de echte boom.** Draait, scant 2232 gevolgde bestanden en staat
  op PASS — met de blinde vlek van bevinding 1 en 7 als voorbehoud.

---

## Wat ik niet heb kunnen meten

* **Het gedrag van de engine op `vastgoedtype: "__proto__"`** (bevinding 3) — Reden:
  de wachtrij roept `maakRapport()` aan en die bevraagt BAG/PDOK. De opdracht verbiedt
  verzoeken naar een externe host. Gemeten is dat de aanvraag de ingang passeert, dat
  er een `rapport_id` wordt uitgegeven en dat de opslag `"type":"__proto__"` draagt;
  wat de modules daar daarna mee doen, is NIET GEMETEN.
* **`POST /api/intern/beheer/herkans` met een echte rapportage** (bevinding 17) —
  Reden: dezelfde externe bronnen. Alleen uit de bron gelezen.
* **Het uitlezen van `beheersleutel.txt` via de statische laag** (bevinding 12) —
  Reden: dat vereist `RAPPORT_OPSLAG` onder de werkboom, en dan schrijft de server een
  bestand in de repository. Dit rapport is READ-ONLY op de repo, dus niet uitgevoerd.
  De twee helften zijn wel apart gemeten: de server schrijft het bestand (`:212`) en de
  statische laag levert elk bestand onder de wortel uit (G3).
* **Uitbuitbaarheid van de prefixfout in `dev-server.mjs:166`** (bevinding 11) —
  Reden: er bestaat op deze machine geen zustermap wier naam met `vibe-wt-fase0`
  begint, en een map buiten mijn tijdelijke map aanmaken valt buiten de opdracht. De
  rekenkundige fout is wel nagerekend.
* **De wedloop in `ruimVerlopenOp()`** (bevinding 5, tweede variant) — Reden:
  tijdsafhankelijk; één poging zegt niets en een betrouwbare meting vraagt een
  herhaalde proef die ik met andere reviewers op deze machine niet wil draaien.
  Uitsluitend uit de bron gelezen.
* **Of de productiecontainer `NODE_ENV=production` zet** (bevinding 6) — Reden:
  `railpack.json` zet het niet en ik meet geen productieomgeving. Beide uitkomsten
  zijn lokaal gemeten; welke geldt, is in deze repository niet vastgelegd.
* **De volledige suite en de mutatieproef** — Reden: expliciet buiten de opdracht; er
  draaien meer reviewers op deze machine. Gedraaid zijn alleen
  `api/test/beheer.test.mjs`, `api/test/intern-niveaus.test.mjs`,
  `api/test/beheer-naad.test.mjs` (82/82) en
  `scripts/release/test/geheimenscan-pem.test.mjs` (12/12).
* **De CORS-configuratie onder een echte browser** — Reden: geen browserharnas
  gedraaid. Uit de bron: `api/server.js:72-83` zet geen
  `Access-Control-Allow-Credentials` en noemt `X-Beheer-Sleutel` noch `Authorization`
  in `Access-Control-Allow-Headers`, dus een beheerverzoek uit een browser zou op de
  voorvlucht stuklopen. Niet gemeten of het beheerscherm daar last van heeft.

---

## Eindoordeel

De grendel zelf is goed gebouwd: `sleutelgrendel()` staat één keer, gebruikt
`timingSafeEqual`, eist 24 tekens, en valt bij een ontbrekende sleutel in beide servers
DICHT in plaats van OPEN — dat is de kritieke vraag van deze ronde en het antwoord is
gunstig. Padtraversal is op elke `:id`-route werkelijk gesloten door één regex op één
plek, en de ondertekende PDF-verwijzing is correct: handtekening vóór vervaltijd, in
constante tijd, zonder terugval op een ingebakken sleutel. Het gat van
`/api/intern/rapportage/testadapters` is echt gedicht. Maar de twee servers lopen voor
één pad uiteen, en juist daar zit een tweede, zwakkere grendel die een sleutel van één
teken aanvaardt die de rest van het systeem weigert; de controle die zulke gaten moest
vinden, laat hem door op niets anders dan de aanwezigheid van een tekenreeks. De
publieke API heeft drie whitelists die met een prototypesleutel te omzeilen zijn,
waaronder de brochurelijst die volgens haar eigen commentaar niet door de client te
beïnvloeden is. En het zwaarst: de blokkerende geheimenpoort laat een echte, in
standaardvorm gecommitte RSA-privésleutel ongemoeid door, in een repository die zichzelf
PUBLIEK noemt, terwijl de toets die dat vermogen bewijst twaalf keer groen afgaat —
precies de proef-die-niet-kan-falen waar §66 om vraagt dat je hem opzoekt.

```
EINDOORDEEL SECURITY = BEVINDINGEN (18)
```
