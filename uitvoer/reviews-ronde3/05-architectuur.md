# Review 05 — ARCHITECTUUR

**Gebied:** ADR-001 (gesplitste opzet), laagscheiding, naden tussen de lagen,
afhankelijkheidsrichting, modulegrenzen, document tegen code.
**Werkboom:** `/Users/mounirvanbinsbergen/projects/vibe-wt-fase0`
**Branch:** `impl/fase1-rapportengine-20261129`
**HEAD:** `c5131223103ef2c9101e8638cb7a79bea5f4ca17`
**origin/main:** `2ff9179`
**Datum van de metingen:** 3 december 2026
**Niets in de werkboom is gewijzigd.** Alle schrijfacties van deze review staan
in de scratchpad buiten de repository; dit bestand is de enige uitzondering.

---

## Wat ik heb gemeten

### 1 · De lagen zoals ze op schijf staan

```
$ git rev-parse HEAD
c5131223103ef2c9101e8638cb7a79bea5f4ca17
$ git branch --show-current
impl/fase1-rapportengine-20261129
$ git branch -r --contains HEAD
(leeg)
```

```
$ cat railpack.json
{
  "$schema": "https://schema.railpack.com",
  "provider": "staticfile",
  "exclude": [
    ".github", ".github/**", ".gitignore",
    "api", "api/**",
    "beheer", "beheer/**",
    "data", "data/**",
    "docs", "docs/**",
    "intelligence", "intelligence/**",
    "package-lock.json", "package.json", "railpack.json",
    "scripts", "scripts/**",
    "uitvoer", "uitvoer/**"
  ]
}
```

```
$ node scripts/publiek-artefact.mjs --lijst | grep -c '^api/'
0
$ node scripts/publiek-artefact.mjs --lijst | grep -c '^aanvraag/'
3
$ node scripts/publiek-artefact.mjs --intern | head
.github/workflows/poort.yml
.github/workflows/uitgifte.yml
.gitignore
api/adapters/crm.js
api/adapters/mail.js
api/package-lock.json
api/package.json
api/rapport/aanvraag.js
...
beheer/beheer.css
```

```
$ grep -rn "VIBE_API" --include='*.html' --include='*.js' --include='*.mjs' --include='*.json' --include='*.md' . | grep -v node_modules
aanvraag/aanvraag.js:30:  var API = (window.VIBE_API || '') + '/api/public/site';
scripts/seo/audit.mjs:803:       (`var API = (window.VIBE_API || '') + '/api/public/site'` en daarna
```

```
$ grep -rn "VIBE_API" docs intelligence/docs uitvoer --include='*.md'
(leeg)
```

```
$ grep -n 'action=\|dashboard.vibeenergy\|/api/' energieadvies.html contact.html
energieadvies.html:463:  var EINDPUNT = (window.VIBE_LEAD && window.VIBE_LEAD.endpoint) || 'https://dashboard.vibeenergy.nl/api/public/site/lead';
contact.html:238:    || 'https://dashboard.vibeenergy.nl/api/public/site/lead';
```

### 2 · Live metingen tegen de drie hosts

```
$ curl -X POST -d '{"query":"Hazenweg 61 Hengelo"}' ...
https://www.vibeenergy.nl/aanvraag                             404 5855B
https://www.vibeenergy.nl/api/public/site/adres                404 5855B
https://dashboard.vibeenergy.nl/api/public/site/adres          401 26B

$ curl https://vibe-website-api-production.up.railway.app/health
200 11B {"ok":true}
$ curl -X POST .../api/public/site/adres
404 32B {"ok":false,"error":"not_found"}
$ curl .../api/public/site/kwalificatie?rapportagetype=netcongestieanalyse
404 32B {"ok":false,"error":"not_found"}
$ curl https://dashboard.vibeenergy.nl/api/public/site/kwalificatie?...
401 26B {"error":"Niet ingelogd."}

$ curl https://www.vibeenergy.nl/r/abc123
404 5855B <!DOCTYPE html> <html lang="nl"> ...
$ curl https://vibe-website-api-production.up.railway.app/r/abc123
404 32B {"ok":false,"error":"not_found"}
```

### 3 · De centrale suite in een SCHONE checkout (wat CI werkelijk uitpakt)

```
$ git archive HEAD | tar -x -C <scratchpad>/arch-ci
ARCHIVE OK
$ ls <scratchpad>/arch-ci/api
adapters  package-lock.json  package.json  rapport  server.js  test
          (geen node_modules — die is niet getrackt)

$ node scripts/toets.mjs --lijst | tail -3
scripts/test/startprocedure.test.mjs

132 toetsbestanden

$ node scripts/toets.mjs --lijst | grep '^api/'
api/test/api.test.mjs
api/test/beheer-naad.test.mjs
api/test/beheer.test.mjs
api/test/intern-niveaus.test.mjs
api/test/lead-assen.test.mjs
api/test/leadsignalen-congestie.test.mjs
api/test/niveauketen.test.mjs
api/test/opvolging.test.mjs
api/test/rapportketen.test.mjs
api/test/wachtrij-herkansing.test.mjs

$ node -e "import('./api/rapport/index.js')"
IMPORT FAALT: ERR_MODULE_NOT_FOUND Cannot find package 'express' imported from
  <scratchpad>/arch-ci/api/rapport/index.js

$ node --test "api/test/*.test.mjs"
✖ api/test/api.test.mjs (6109.825209ms)
✖ api/test/beheer-naad.test.mjs (32.513542ms)
✖ api/test/beheer.test.mjs (31.320708ms)
✖ api/test/intern-niveaus.test.mjs (32.978167ms)
✖ api/test/rapportketen.test.mjs (29.787375ms)
ℹ tests 105
ℹ pass 100
ℹ fail 5
```

Dezelfde vijf bestanden in de ECHTE werkboom, waar `api/node_modules` wél staat:

```
$ node --test api/test/api.test.mjs api/test/beheer-naad.test.mjs \
    api/test/beheer.test.mjs api/test/intern-niveaus.test.mjs \
    api/test/rapportketen.test.mjs
✔ api/test/api.test.mjs (957.837792ms)
ℹ tests 121
ℹ pass 121
ℹ fail 0
ℹ duration_ms 135419.048459
```

```
$ git show origin/main:.github/workflows/poort.yml | grep -n "toets.mjs"
(leeg — de wortelsuite-job is nieuw op deze branch)
```

### 4 · Kan `api/server.js` draaien met `api/` als deployroot?

```
$ cp -R <repo>/api/. <scratchpad>/solo-api/    (inclusief node_modules)
$ cd <scratchpad>/solo-api && PORT=45317 RESEND_STUB=1 node server.js
Error [ERR_MODULE_NOT_FOUND]: Cannot find module
  '<scratchpad>/scripts/rapport/engine.mjs'
  imported from '<scratchpad>/solo-api/rapport/index.js'
    at finalizeResolution (node:internal/modules/esm/resolve:275:11)
```

Vanuit de REPOWORTEL (schone archive + `api/node_modules` erbij gezet) start hij wél:

```
$ PORT=45317 RESEND_STUB=1 node api/server.js &   (PID 75445)
[brochure-api] listening on :45317 (stub=true, key=MISSING)
health: {"ok":true} [200]
adres (leeg body): {"ok":false,"uitkomst":"GEEN","waarom":"er is geen adres opgegeven","kandidaten":[]} [200]
$ kill 75445
PID 75445 gestopt
```

### 5 · Afhankelijkheidsrichting en modulegrenzen

```
$ grep -rn "from ['\"]\.\./\.\." api --include='*.js' | grep -v test
api/rapport/adres.js:23:import { adres as zoekAdres, verblijfsobject, STATUS } from '../../scripts/rapport/bronnen.mjs';
api/rapport/adres.js:24:import { ontleedAdres } from '../../scripts/rapport/cli.mjs';
api/rapport/adres.js:25:import { normaliseer, heelWoord } from '../../scripts/seo/lib/adresmatch.mjs';
api/rapport/index.js:23:import { maakRapport } from '../../scripts/rapport/engine.mjs';
api/rapport/index.js:24:import { renderHtml, meetHtml } from '../../scripts/rapport/render.mjs';
api/rapport/index.js:25:import { meetSectiehoogtes } from '../../scripts/rapport/meet.mjs';
api/rapport/index.js:26:import { naarPdf, vindBrowser } from '../../scripts/rapport/pdf.mjs';
api/rapport/index.js:27:import { toets } from '../../scripts/rapport/taalpoorten.mjs';
api/rapport/index.js:28:import { toetsLicenties } from '../../scripts/rapport/licentiepoort.mjs';
api/rapport/index.js:29:import { maakVerwijzing, ... } from '../../scripts/rapport/uitgifte.mjs';
api/rapport/index.js:41:import { vragenVoor } from '../../scripts/rapport/kwalificatie.mjs';
api/rapport/beheer.js:31: ... from '../../scripts/rapport/integratiebeheer.mjs';
api/rapport/integratiestaat.js:29: ... from '../../scripts/rapport/integratiebeheer.mjs';

$ grep -rn "join(WORTEL, 'data'" scripts/rapport --include='*.mjs'
scripts/rapport/netbeheerder-intelligence.mjs:51: data/netbeheerders/transportvormen.json
scripts/rapport/netbeheerder-intelligence.mjs:52: data/bewijs/netbeheerders.json
scripts/rapport/netbeheerder-intelligence.mjs:53: data/geo/gemeenten.json
scripts/rapport/financieel.mjs:70:       data/prijzen/prijsstaffels.json
scripts/rapport/wetgeving.mjs:58:        data/wetgeving/verplichtingen.json
```

### 6 · De uitgiftesleutel en de linkbasis

```
$ grep -rn "PUBLIEKE_BASIS" --include='*.js' --include='*.mjs' --include='*.md' \
    --include='*.json' --include='*.yml' . | grep -v node_modules
api/adapters/mail.js:30:const BASIS = process.env.PUBLIEKE_BASIS || 'https://www.vibeenergy.nl';
api/adapters/crm.js:51:    page_url: pagina || `${process.env.PUBLIEKE_BASIS || 'https://www.vibeenergy.nl'}/aanvraag`,

$ grep -rn "RAPPORT_UITGIFTE_SLEUTEL" ... | grep -v node_modules
scripts/dev-server.mjs:57:process.env.RAPPORT_UITGIFTE_SLEUTEL = process.env.RAPPORT_UITGIFTE_SLEUTEL || nieuweSleutel();
scripts/qa/privacy/doorzet.mjs:269: (zet hem)
scripts/qa/privacy/test/keten-privacy.test.mjs:30: = 'k'.repeat(48)
scripts/qa/privacy/test/bewaarbeleid.test.mjs:219: = 'z'.repeat(48)
scripts/rapport/uitgifte.mjs:53,78: (leest hem / foutmelding)
scripts/rapport/test/uitgifte.test.mjs:17,18,136-153: (zet hem)
api/test/rapportketen.test.mjs:27: = 'x'.repeat(48)
  -> api/server.js zet hem NIET en controleert hem NIET

$ grep -rn "RAPPORT_UITGIFTE_SLEUTEL\|PUBLIEKE_BASIS" docs --include='*.md'
(leeg)
```

Reproductie van de ontbrekende sleutel (vanuit de werkboom, niets geschreven):

```
$ node -e "...delete process.env.RAPPORT_UITGIFTE_SLEUTEL..."
sleutel()            = null
maakVerwijzing       = {"fout":"GEEN_SLEUTEL","waarom":"RAPPORT_UITGIFTE_SLEUTEL ontbreekt
                        of is korter dan 32 tekens. Zet hem in de omgevingsconfiguratie
                        van het dashboard, niet in de repository."}
mailadapter modus    = test
stuurRapportage.ok   = true | adapter = test
mail bevat /r/-link  = false
mail html bevat www  = false

$ grep -rn "GEEN_SLEUTEL\|verwijzing.fout" api --include='*.js' | grep -v node_modules
(leeg)
```

### 7 · De foutmiddleware van het productie-entrypoint

```
$ grep -n "^app.use\|^app.get\|^app.post" api/server.js
72:app.use((req, res, next) => {              # CORS
85:app.use(express.json({ limit: "8kb" }));
86:app.use((err, _req, res, next) => {        # DE ENIGE foutmiddleware
91:app.get("/health", ...)
108:app.use("/api/public/site", rapportage.routes);
109:app.use("/", rapportage.uitgifteRoutes);
135:app.use("/api/intern/beheer", maakBeheerRoutes({...}));
155:app.use("/api/intern/beheer", sleutelgrendel(), maakNiveauRoutes({...}));
163:app.get("/api/intern/rapportage/toestand", ...)
269:app.post("/api/brochure", ...)
333:app.use((_req, res) => res.status(404).json({ ok: false, error: "not_found" }));

$ grep -rn "NODE_ENV" . | grep -v node_modules
(leeg)
```

Demonstratie van de gevolgen van die ordening, met een app die EXACT dezelfde
volgorde aanhoudt (`express.json` → foutmiddleware → router → 404):

```
$ node ordening.mjs
app.get("env") = development
status         = 500 | content-type: text/html; charset=utf-8
body (300)     = <!DOCTYPE html> | <html lang="en"> | ... | <pre>Error:
                 GEHEIM_PAD /app/api/rapport/index.js<br> at file://...
                 at Layer.handle [as handle_request] (.../express/lib/router/layer.js:95:5)
```

### 8 · Poortinventaris en de ADR-getallen

```
$ grep -n "MAX_TITEL_SKELETTEN\|MAX_H1_SKELETTEN" scripts/seo/audit.mjs
1461:  const MAX_TITEL_SKELETTEN = 339;
1462:  const MAX_H1_SKELETTEN = 343;

$ grep -rn "POORTINVENTARIS" scripts --include='*.mjs'
scripts/seo/qa-vijandig.mjs:153:const POORTINVENTARIS = 19;
scripts/seo/qa-vijandig.mjs:745:  if (decl.length !== POORTINVENTARIS || nietVerplicht.length) {

$ grep -c "^\s*poort(" scripts/seo/audit.mjs      # 19 aanroepen
19
$ grep -c "^poort('" scripts/seo/audit.mjs        # alle 19 op kolom 0, alle true
19
```

ADR-003 schrijft: *"`POORTINVENTARIS` ging van 16 naar 18"*;
`docs/implementatie-fase0/uitrolplan.md:28` verwacht
*"poortinventaris: 18 poorten, alle verplicht"*. De code staat op **19**.

### 9 · Overige leesmetingen

```
$ grep -c "vibeenergy" scripts/start.mjs       # de nameting noemt de productie-origin nooit
0
$ grep -n "BASIS" scripts/start.mjs
63:const BASIS = `http://127.0.0.1:${POORT}`;
741:  uit(`  GOED  website en API        ${BASIS}`);

$ grep -c "noscript" aanvraag/index.html
0

$ grep -n "app.use\|express.static" scripts/dev-server.mjs | head
74:app.use('/api/public/site', keten.routes);
75:app.use('/', keten.uitgifteRoutes);
155:app.use((req, res, next) => {        # statische site vanaf de REPOWORTEL
181:app.use((fout, _req, res, _next) => { # foutvangnet NA de routers
```

---

## Bevindingen

### A01 · KRITIEK · `aanvraag/aanvraag.js:30` — de publieke API staat op geen enkele origin die de statische laag kan bereiken · GECONFIRMEERD

`var API = (window.VIBE_API || '') + '/api/public/site'`. `window.VIBE_API`
wordt in de HELE repository nergens gezet — niet in `aanvraag/index.html`
(enige script: `<script src="/aanvraag/aanvraag.js">`), niet door een
generator, en in geen enkel document. De aanvraagreis doet dus **same-origin**
verzoeken naar de statische host. Die host is `provider: staticfile` met
`api/**` in de excludelijst, en `scripts/publiek-artefact.mjs:114` merkt `api`
expliciet als INTERN (gemeten: 0 publieke bestanden onder `api/`).

Drie hosts gemeten, geen enkele draagt de route:

| host | `POST /api/public/site/adres` |
|---|---|
| `www.vibeenergy.nl` | **404**, 5.855 B (de statische 404-pagina) |
| `vibe-website-api-production.up.railway.app` | **404**, 32 B `{"ok":false,"error":"not_found"}` — dat is het JSON-vangnet van `api/server.js:333`, dus de dienst draait wél maar zonder de rapportageroutes |
| `dashboard.vibeenergy.nl` | **401**, 26 B `{"error":"Niet ingelogd."}` — die naamruimte zit achter een inlogmuur en is niet deze API |

**Faalscenario.** Een bezoeker opent `/aanvraag` nadat de map is uitgerold
(releasevoorwaarde V1 in `docs/RELEASE-VOORWAARDEN.md:12`) en typt een geldig
adres. `fetch('/api/public/site/adres')` krijgt de 5.855-byte 404-HTML.
In `aanvraag.js:98` faalt `r.json()`, dus `j = null`; `uit.status` is 404 en
niet 503, dus de 503-tak (`aanvraag.js:148`) vuurt niet; `b = {}`, dus
`b.uitkomst` is undefined. De code valt door naar `aanvraag.js:171`:

> **"Dit adres is niet teruggevonden. Controleert u de straat en de plaats."**

Een ontbrekende API wordt dus aan de bezoeker gepresenteerd als een uitspraak
over zijn adres — precies wat ontwerpregel 3 in de kop van hetzelfde bestand
(`aanvraag/aanvraag.js:19-21`) verbiedt. 395 van de 448 pagina's wijzen naar
deze bestemming (telling uit `docs/RELEASE-VOORWAARDEN.md:37`), dus de hele
conversietrechter eindigt in die ene zin. Geen enkele tak logt of meldt dat de
API onbereikbaar was; de pagina geeft 200 en de knop werkt.

**Waarom geen enkele groene toets dit ziet.** `scripts/dev-server.mjs:74-75` en
`:155` monteren de API **en** de statische wortel op ÉÉN origin
(`http://127.0.0.1:<poort>`). Elke browserreis, de startprocedure
(`scripts/start.mjs:63` → `BASIS = http://127.0.0.1:${POORT}`) en alle 121
api-toetsen draaien op die ene origin. `scripts/start.mjs` noemt de
productie-origin nul keer (gemeten). De gesplitste topologie die ADR-001 als
besluit vastlegt, wordt door geen enkele toets of poort aangeraakt.

---

### A02 · KRITIEK · `railpack.json` + `api/rapport/index.js:23-41` — de motorlaag heeft geen deployartefact en kan niet draaien met `api/` als root · GECONFIRMEERD

`api/server.js` is het entrypoint van laag 2/3 uit ADR-001. Zijn werkelijke
modulegraaf reikt buiten `api/`:

* 11 imports naar `../../scripts/rapport/*` en 1 naar `../../scripts/seo/lib/adresmatch.mjs`;
* die modules lezen op hun beurt `data/netbeheerders/`, `data/bewijs/`,
  `data/geo/`, `data/prijzen/` en `data/wetgeving/` via `join(WORTEL, 'data', …)`.

De enige deploydescriptor in de repository is `railpack.json`, en die sluit
**`api/**`, `scripts/**` én `data/**`** alle drie uit. Er is geen
`api/railpack.json`, geen `railway.json`/`.toml`, geen `Procfile`, geen
`Dockerfile`, geen `nixpacks.*` — gemeten met een `find` over de hele boom
(alleen `intelligence/deploy/railway.md` bestaat, en dat is proza over de
intelligence-service).

**Faalscenario 1 (gereproduceerd).** Wordt de dienst gedeployd met Root
Directory `api/` — de inrichting die `api/package.json` met zijn
`"main": "server.js"` en `"start": "node server.js"` suggereert — dan sterft
het proces vóór `app.listen()`:

```
Error [ERR_MODULE_NOT_FOUND]: Cannot find module '…/scripts/rapport/engine.mjs'
  imported from '…/solo-api/rapport/index.js'
```

Dat neemt de **bestaande, vandaag werkende** brochuredienst mee: `/health` op
`vibe-website-api-production.up.railway.app` geeft nu 200 `{"ok":true}`. De
eerste deploy van deze branch op die service zet die dienst dus op nul in
plaats van er routes aan toe te voegen.

**Faalscenario 2 (gemeten toestand).** De dienst draait vandaag een build
zonder de rapportageroutes: `/api/public/site/adres`, `/api/public/site/kwalificatie`
en `/r/abc123` geven alle drie 404 met het eigen JSON-vangnet van
`api/server.js`. `intelligence/docs/ARCHITECTUUR.md:251-258` verklaart dat:
hetzelfde Railway-project draagt twee services op dezelfde repository en
`vibe-website-api` *"staat sinds 19 augustus op `59535f3`"*;
`intelligence/docs/RELEASE-FULLTEXT-BEVOEGD-GEZAG.md:424` noteert
`vibe-website-api preDeploy: null (en GEEN repoTrigger)`. Een merge naar `main`
bereikt die service dus niet. In `docs/RELEASE-VOORWAARDEN.md` en in
`docs/strategisch-dossier/releaseplan.md` komt `vibe-website-api` niet voor
(grep: 0 treffers op `vibe-website-api`, `repoTrigger`, `Railway`,
`api/public/site`, `VIBE_API`). Het releaseplan kan dus volledig worden
uitgevoerd terwijl de motorlaag onaangeroerd blijft.

**Botsing met het document.** ADR-001:31 wijst de motorlaag toe aan *"het
dashboard op Railway"* en ADR-001:33 stelt: *"Dit is geen nieuwe
infrastructuur. Alle drie de lagen staan er al."* Gemeten is het tegendeel:
de motor van deze branch staat in `api/` + `scripts/rapport/` + `data/` in
DEZE repository, het dashboard serveert die naamruimte niet (401 achter login),
en voor de dienst die hem zou kunnen dragen bestaat geen descriptor.

---

### A03 · HOOG · `api/adapters/mail.js:30` + `api/rapport/index.js:109-126` — de rapportlink wijst standaard naar de host die hem niet kan serveren, en een ontbrekende ondertekensleutel is fail-open · GECONFIRMEERD

Twee gaten in dezelfde naad.

**(a) De linkbasis.** `const BASIS = process.env.PUBLIEKE_BASIS || 'https://www.vibeenergy.nl'`.
De route die de link bedient is `uitgifte.get('/r/:id')` in
`api/rapport/index.js:297`, in `api/server.js:109` gemonteerd op `/` van de
**API**-app. De klantmail bouwt dus `https://www.vibeenergy.nl/r/<id>?t=…&s=…`
terwijl `/r/` alleen op de API-host bestaat. Gemeten:
`GET https://www.vibeenergy.nl/r/abc123` → **404, 5.855 B**.
`PUBLIEKE_BASIS` komt in exact twee regels code voor en in **nul** documenten,
nul toetsen, nul poorten en nul werkstromen (grep over de hele boom).

**(b) De ondertekensleutel.** `scripts/rapport/uitgifte.mjs:52` leest
`RAPPORT_UITGIFTE_SLEUTEL` en geeft `null` bij ontbreken — met opzet geen
terugval, en dat is goed. Maar de aanroeper controleert de uitkomst niet:
`api/rapport/index.js:109-110` doet `const link = verwijzing.pad || null` en
negeert `verwijzing.fout`. `GEEN_SLEUTEL` wordt in `api/` nergens gelezen
(grep: 0 treffers). Gereproduceerd:

```
sleutel()          = null
maakVerwijzing     = {"fout":"GEEN_SLEUTEL", "waarom":"RAPPORT_UITGIFTE_SLEUTEL ontbreekt…"}
stuurRapportage.ok = true
mail bevat /r/-link = false
```

**Faalscenario.** De dienst wordt ingericht met precies wat
`docs/strategisch-dossier/releaseplan.md:184-220` noemt (`MAIL_MODUS`,
`CRM_MODUS`, `RAPPORT_BEHEER_SLEUTEL`, `RAPPORT_OPSLAG`) — geen van die
documenten noemt `RAPPORT_UITGIFTE_SLEUTEL` of `PUBLIEKE_BASIS`. Een klant
vraagt een rapportage aan. De keten komt door de taal- en licentiepoorten,
`maakVerwijzing` faalt stil, en `api/adapters/mail.js:74-82` verstuurt het
bericht **"Uw rapportage is klaar voor &lt;titel&gt;"** met het rapportnummer
en **zonder knop, zonder link en zonder uitleg** (de `${url ? … : ''}`-tak valt
weg). Daarna schrijft `api/rapport/index.js:120-124`
`geleverd: <timestamp>` en `mail: { ok: true }`, en de route antwoordt
`status: GEREED`. Het beheerscherm toont dus een afgeleverde rapportage, de
klant heeft niets, en de oorzaak staat in geen enkel log.
Is de sleutel er wél maar `PUBLIEKE_BASIS` niet, dan krijgt de klant een
knop die op een 404 uitkomt — dezelfde uitkomst, een ander mechanisme.

**Waarom geen toets dit ziet.** `scripts/dev-server.mjs:57` genereert de
sleutel zelf wanneer hij ontbreekt, en alle zeven toetsbestanden die hem
noemen zetten hem expliciet (`'x'.repeat(48)` e.d.). `api/server.js` — het
productie-entrypoint — zet hem niet en controleert hem niet. De
niet-gezette-sleutelweg is in geen enkele opstelling bereikbaar.
Opvallende asymmetrie in hetzelfde bestand: `RAPPORT_BEHEER_SLEUTEL` is
**fail-closed** (503 met reden, `api/server.js:182-189`), `RAPPORT_UITGIFTE_SLEUTEL`
is **fail-open**.

---

### A04 · HOOG · `.github/workflows/poort.yml:188-201` — de wortelsuite is rood in een schone checkout, en het commentaar erboven beweert het tegendeel · GECONFIRMEERD

De job `wortelsuite` draait `node scripts/toets.mjs` zonder enige `npm ci`, en
het commentaar op `:179-181` legt dat als besluit vast:

> *"DEZE JOB HEEFT GEEN `npm ci` NODIG en dat is met opzet: de wortel heeft nul
> dependencies — `package.json` draagt geen `dependencies` en geen
> `devDependencies`. Alles hieronder draait op kale Node."*

Gemeten weerlegging. `scripts/toets.mjs:35-37` sluit `node_modules`, `.git`,
`uitvoer`, `intelligence`, `vibe`, `aanvraag` en `beheer` uit — **`api` niet**.
De suite van 132 bestanden bevat dus alle tien `api/test/*.test.mjs`. Die
bereiken via `api/rapport/index.js` het pakket `express`, dat in
`api/package.json` als dependency staat en waarvan `api/node_modules`
**niet getrackt** is (`git ls-files api/node_modules` → 0).

In een `git archive HEAD` — bytewijs wat `actions/checkout@v4` uitpakt —
falen **5 van de 10** bestanden (105 toetsen, 100 pass, 5 fail), met als
grondoorzaak `ERR_MODULE_NOT_FOUND: Cannot find package 'express'`. Dezelfde
vijf bestanden geven in de werkboom, waar `api/node_modules` wel staat,
121/121 PASS. De job is dus niet rood door een codefout maar doordat de
poort een laag in de suite trekt die hij niet kan installeren.

**Faalscenario.** Een PR naar `main` opent de job `Release 1b`. Hij faalt op de
eerste stap met `Cannot find package 'express'`. De voor de hand liggende
reparatie — `api` toevoegen aan `NIET` in `scripts/toets.mjs` — zet de hele
API-laag (121 toetsen, inclusief de beheer-naad en de rapportketen) weer buiten
elke poort. Dat is precies de situatie die `scripts/toets.mjs:7-12` als reden
voor zijn bestaan noemt. `uitrolplan.md:30` voert `cd api && npm ci && npm test`
op als pre-deploy-controle, maar geen enkele CI-job draait dat commando (grep
over beide werkstromen: 0 treffers op `api && npm`).

Omvang: de job bestaat alleen op deze branch —
`git show origin/main:.github/workflows/poort.yml | grep toets.mjs` is leeg.

---

### A05 · MIDDEL · `scripts/seo/audit.mjs:787-818` — poort 13 keurt de naad op een tekstliteral en niet op bereikbaarheid · GECONFIRMEERD (als poortzwakte)

Poort 13 ("Conversiepaden") eist dat elke conversiebestemming *"zijn gegevens
ergens naartoe stuurt"*. De uitvoering:

```js
const samen = `${h}\n${js}`;                               // HTML + de JS ernaast
const noemtLead    = /api\/public\/site\/lead/.test(samen);
const noemtRapport = /api\/public\/site(['"]|\/rapport)/.test(samen) && /\/rapport/.test(samen);
if (!noemtLead && !noemtRapport) fouten.push(...);
```

De poort leest de brontekst van de pagina en van het bijbehorende JS-bestand.
Het eigen commentaar op `:802-804` benoemt zelfs de vorm die hij accepteert —
`var API = (window.VIBE_API || '') + '/api/public/site'` — en gebruikt dat als
argument om de eis zwakker te maken. Daarmee keurt hij het literal goed dat in
A01 aantoonbaar naar een 404 wijst. De poort draait bovendien tegen de SCHIJF
(`htmlVan(route)` leest bestanden, `audit.mjs:91`), dus er is geen enkel
HTTP-verzoek waarmee hij de naad zou kunnen weerleggen.

**Faalscenario.** Vervang in `aanvraag/aanvraag.js:30` de waarde door een
nonsens-origin (`'https://bestaat-niet.invalid'`) en laat het pad staan: de
regex blijft matchen, poort 13 blijft groen, en de aanvraagreis is dood. Omgekeerd:
schrijf het endpoint correct maar als twee geconcateneerde stukken
(`'/api/public' + '/site/rapport'`) en de poort valt om terwijl de code werkt.
De poort meet de aanwezigheid van een string, niet het bestaan van een
tegenpartij. Dit is de zevende-plus keer dat deze vorm in deze repo voorkomt.

---

### A06 · MIDDEL · `api/server.js:86` — de enige foutmiddleware staat vóór alle routers; een throw in een handler geeft 500 met stacktrace · GECONFIRMEERD (mechanisme), VERMOEDEN (dat het in productie `development` is)

`api/server.js` registreert zijn foutmiddleware op regel 86, vóór
`/api/public/site` (108), `/` (109), `/api/intern/beheer` (135, 155) en
`/api/brochure` (269). Express zoekt bij `next(err)` **vooruit** vanaf de
positie van de fout, dus die handler dekt alleen `express.json()` en nooit de
routers. Na de routers staat enkel de 404-middleware (`:333`), en die heeft
twee argumenten en is dus geen foutmiddleware. Van de vier publieke handlers
in `api/rapport/index.js` heeft alleen `/adres` (`:164`) een `try/catch`;
`/kwalificatie` (`:196`), `/rapport` (`:207`) en `/rapport/:id` (`:248`) niet.

Met een app die exact dezelfde ordening aanhoudt, gemeten:

```
app.get("env") = development
status         = 500 | content-type: text/html; charset=utf-8
body           = <pre>Error: GEHEIM_PAD /app/api/rapport/index.js<br>
                 at … /node_modules/express/lib/router/layer.js:95:5 …
```

`scripts/dev-server.mjs:181` heeft precies zo'n vangnet ná de routers staan,
met in het commentaar de reden: *"het vervangt de standaardpagina van express,
die een stacktrace met absolute paden afdrukt"*. Het productie-entrypoint mist
dat vangnet.

**Faalscenario.** Een onverwachte waarde in `/api/public/site/rapport/:id`
(bijvoorbeeld een opslagbestand dat halverwege is weggeruimd) laat een handler
gooien; de bezoeker krijgt 500 text/html met de absolute serverpaden en de
express-versie in de body, in plaats van het JSON-contract
`{ok:false,…}` dat de rest van de API hanteert.

**Wat ik hier NIET heb gemeten:** of de Railway-container `NODE_ENV=production`
meekrijgt. `NODE_ENV` komt in de hele repository niet voor (grep: 0 treffers),
dus de repo zet het niet; of de host dat doet, kan ik vanuit de boom niet
vaststellen. Met `NODE_ENV=production` blijft de 500 bestaan maar valt de
stacktrace uit de body.

---

### A07 · MIDDEL · ADR-001:42 en :46 tegenover `api/rapport/adres.js:25` en `aanvraag/` — twee van de drie gevolgen van het ADR zijn in de eigen code geschonden · GECONFIRMEERD

**(a)** ADR-001:42: *"De statische laag weet niets van het CRM; de motor weet
niets van de paginageneratie."* Gemeten: `api/rapport/adres.js:25` importeert
`normaliseer` en `heelWoord` uit `../../scripts/seo/lib/adresmatch.mjs` — een
module in de generatorboom, die `scripts/publiek-artefact.mjs:116` typeert als
*"de generator en de poorten"*. `api/rapport/adres.js:24` importeert daarnaast
`ontleedAdres` uit `scripts/rapport/cli.mjs`, een opdrachtregelmodule. De motor
hangt dus aan de generatorlaag; de richting die het ADR verbiedt.

**(b)** ADR-001:46 (gevolg 1): *"De statische laag mag nooit een
runtime-afhankelijkheid krijgen. Elke dataregel die een pagina nodig heeft,
staat als gecommit exportbestand in `data/`."* Gemeten:
`aanvraag/index.html` + `aanvraag.js` staan sinds 2 december op de publieke
allowlist (`scripts/publiek-artefact.mjs:59-60`, 3 publieke bestanden) en hun
hele functie is runtime: vijf `fetch`-aanroepen naar een API. De pagina heeft
geen `<noscript>` (gemeten: 0 treffers) en geen statische terugval. Dat is
precies de runtime-afhankelijkheid die gevolg 1 uitsluit, zonder dat het ADR is
bijgewerkt.

**(c)** ADR-001:49 (gevolg 2): *"geen interne dashboardfunctionaliteit op een
publiek pad."* Gemeten: `api/server.js` zet `/api/intern/beheer` (`:135`,
`:155`) en `/api/intern/rapportage/toestand` (`:163`) in hetzelfde proces en op
dezelfde publieke origin als `/api/public/site`. De scheiding is één
headergeheim, niet een pad of een dienst. `docs/RELEASE-VOORWAARDEN.md:345`
belooft dat de schil *"zijn eigen Railway-service"* krijgt; voor de
bijbehorende API is dat niet gepland of beschreven.

**Faalscenario voor (a).** Iemand verplaatst of herschrijft
`scripts/seo/lib/adresmatch.mjs` als onderdeel van generatoronderhoud — een map
die volgens het ADR niets met de motor te maken heeft. De adresketen van de API
verandert mee, en de enige poort die daarover gaat (de SEO-suite) toetst de
generatorkant, niet de API-kant.

---

### A08 · LAAG · ADR-003 en `uitrolplan.md:28` noemen 18 poorten; de code staat op 19 · GECONFIRMEERD

`scripts/seo/qa-vijandig.mjs:153` draagt `POORTINVENTARIS = 19` en `audit.mjs`
declareert 19 `poort(...)`-aanroepen, alle op kolom 0 en alle `verplicht: true`.
ADR-003:71 zegt *"`POORTINVENTARIS` ging van 16 naar 18"*;
`docs/implementatie-fase0/uitrolplan.md:28` verwacht als pre-deploy-uitkomst
*"poortinventaris: 18 poorten, alle verplicht"*. De ADR en het uitrolplan zijn
dus verlopen ten opzichte van poort 19 (`'19 Commerciële belofte tegen het
productregister'`, `audit.mjs:1566`). De ratelgetallen uit ADR-003
(`MAX_TITEL_SKELETTEN = 339`, `MAX_H1_SKELETTEN = 343`) kloppen wél exact met
`audit.mjs:1461-1462`.

**Faalscenario.** Wie `uitrolplan.md` als checklist afloopt, ziet "18" verwacht
en "19" gemeten en moet gokken of dat een verzwakking of een toevoeging is. De
inventariscontrole zelf is overigens solide: de regex
`/^poort\('((?:[^'\\]|\\.)+)',\s*(true|false),/gm` vindt alle 19 declaraties
(gemeten: 19 van 19) en faalt bij een afwijkend aantal.

---

### A09 · LAAG · `scripts/toets.mjs:36` — `aanvraag` en `beheer` staan in de uitsluitlijst van de centrale suite · GECONFIRMEERD

```js
const NIET = new Set(['node_modules', '.git', 'uitvoer', 'intelligence', 'vibe', 'aanvraag', 'beheer']);
```

Vandaag onschadelijk: in beide mappen staat geen `.test.mjs` (gemeten: 3
bestanden per map, geen toets). Maar `aanvraag/aanvraag.js` is 600+ regels
clientlogica die de hele naad van A01 draagt, en de uitsluiting betekent dat
een toets die daar morgen wordt neergezet stil buiten de poort valt — de
klasse fout die `scripts/toets.mjs:19-23` juist wil uitsluiten.

---

### Subgebieden waar ik NIETS heb gevonden

* **De allowlist-poort (`scripts/publiek-artefact.mjs`).** De drieslag
  allowlist → railpack-excludelijst → poort is consistent: `--lijst` geeft 0
  bestanden onder `api/`, `data/`, `scripts/`, `docs/`, `intelligence/`,
  `beheer/` en `uitvoer/`, en de excludelijst in `railpack.json` dekt exact
  dezelfde zeven paden plus de drie wortel-JSON's. De keuze om `aanvraag`
  publiek en `beheer` intern te maken staat met reden in het bestand
  (`:70-88`) en in `docs/RELEASE-VOORWAARDEN.md:330`.
* **De grendel op `/api/intern/beheer`.** `api/server.js:155` zet
  `sleutelgrendel()` expliciet vóór `maakNiveauRoutes`, met de juiste reden in
  het commentaar (`app.use(pad, router)` erft de middleware van een andere
  router op datzelfde pad niet). Beide namen van de sleutel worden gelezen
  (`:182`). Ik heb geen `/api/intern`-pad gevonden dat zonder grendel staat.
* **De afhankelijkheidsrichting scripts → api.** Buiten de QA- en
  opleverscripts (die bewust over de hele boom meten) importeert `scripts/`
  niets uit `api/` dat een cyclus zou vormen; de enige echte import is
  `scripts/qa/privacy/bewaarbeleid.mjs:48` → `api/rapport/opslag.js`, en dat is
  een meetlaag, niet de generator.
* **De poortinventariscontrole van `qa-vijandig.mjs`.** Hij vindt alle 19
  declaraties en faalt bij afwijking; de regexkeuze is onderbouwd en gemeten.

---

## Wat ik niet heb kunnen meten

| # | wat | reden |
|---|---|---|
| 1 | **De volledige suite** (`node scripts/toets.mjs`, 132 bestanden) | Door de opdracht verboden: 2,5 minuut en er lopen meer reviewers. Ik heb alleen de 10 `api/test/*.test.mjs` gedraaid, in de werkboom én in een schone `git archive`-checkout. |
| 2 | **De mutatieproef** | Door de opdracht verboden. |
| 3 | **`npm run seo:poort` / `seo:vijandig`** | Buiten mijn gebied en duur (de vijandige QA maakt per scenario een verse kopie van de werkboom, inclusief ±50 MB video). De poortinventaris en de ratelgetallen heb ik statisch tegen de code gelegd. |
| 4 | **Of de Railway-service `vibe-website-api` `NODE_ENV=production` meekrijgt** | Niet uit de boom te bepalen: `NODE_ENV` komt in de hele repository niet voor en ik heb geen Railway-toegang. Daarom is de stacktrace-helft van A06 VERMOEDEN; de ordening zelf en het 500-antwoord zijn gemeten. |
| 5 | **Welke commit de service `vibe-website-api` werkelijk draait** | Alleen van buiten gemeten: `/health` → 200, `/api/public/site/*` en `/r/*` → 404 JSON. Dat de SHA `59535f3` van 19 augustus is, staat in `intelligence/docs/ARCHITECTUUR.md:251-258` en in `PRODUCTIE.md:178`; dat heb IK niet gemeten. |
| 6 | **Of `dashboard.vibeenergy.nl/api/public/site/lead` de lead werkelijk aanneemt** | Niet geprobeerd: een POST op `/lead` zou een echt record in een productie-CRM aanmaken. Alleen `/adres` en `/kwalificatie` gemeten (401). |
| 7 | **De aanvraagreis in een echte browser tegen het gebouwde artefact** | Zou een statische server plus een headless browser vragen; de uitkomst van A01 volgt al uit de drie gemeten HTTP-statussen en de leesbare foutafhandeling in `aanvraag.js:91-178`. De getoonde zin is afgeleid uit de code, niet in een browser gezien. |
| 8 | **Het gedrag van `/aanvraag` ná een eventuele uitrol** | De map staat niet op `origin/main` (`git branch -r --contains HEAD` is leeg); ik kan alleen de huidige 404 meten. |
| 9 | **De intelligence-laag (`intelligence/`)** | Buiten mijn gebied; ik heb er alleen de twee architectuurdocumenten gelezen om de deploycoördinaten van `vibe-website-api` te vinden. |

---

## Eindoordeel

De drie lagen van ADR-001 bestaan als code en zijn ieder afzonderlijk goed
getoetst, maar de naad ertussen is in productie niet aangesloten en wordt door
geen enkele poort gemeten. De aanvraagreis doet same-origin verzoeken naar een
statische host die `api/**` per deployconfiguratie uitsluit; de rapportlink in
de klantmail wijst standaard naar diezelfde statische host terwijl de route op
de API-host leeft; de motorlaag heeft geen deployartefact en kan met `api/` als
root niet eens booten; en de ondertekensleutel die de hele uitgifte draagt, is
in geen document benoemd en faalt open in plaats van dicht. Alle vier zijn
onzichtbaar omdat de enige opstelling waarin iets wordt gemeten —
`scripts/dev-server.mjs` plus `scripts/start.mjs` — beide lagen op één origin
(`127.0.0.1`) monteert en de productie-origin nul keer noemt; dat is dezelfde
vorm als de eerder gevonden router-die-nooit-werd-gemount, nu op het niveau van
de hele architectuur in plaats van één module. Daarbovenop is de nieuwe
CI-job die de centrale suite eindelijk in de poort trekt, rood in een schone
checkout, met een commentaar erboven dat het tegendeel beweert — en de
goedkoopste reparatie zou de hele API-laag weer uit de poort halen. De
documenten zijn op drie punten aantoonbaar vooruit op of achter bij de code
(ADR-001:33 en :42-49, uitrolplan/ADR-003 over de poortinventaris).

**EINDOORDEEL ARCHITECTUUR = BEVINDINGEN (9)**
