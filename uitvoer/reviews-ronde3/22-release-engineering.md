# Review ronde 3 · gebied 22 · RELEASE ENGINEERING

> **NOOT BIJ DE VERWERKING, 3 december 2026.** De reviewer gebruikte in zijn
> proeven een synthetisch e-mailadres. Dat adres staat hier met OPZET niet
> letterlijk: toen het in deze noot wél stond, hield de pakketpoort het verslag
> opnieuw tegen — de uitleg van de reparatie bevatte precies wat de poort
> verbiedt. Tiende keer in deze ronde dat een toelichting zijn eigen regel
> overtreedt. Het is geen echt adres, maar het
> heeft wél de VORM, en `scripts/pakket.mjs` weigert elke e-mailvorm in een
> pakket dat naar de directie gaat — die poort heeft dit verslag dan ook
> tegengehouden. De vorm is vervangen door een variant met `«AT»` en het
> gereserveerde domein `voorbeeld.invalid`. De BEVINDING is ongewijzigd.

> **NOOT BIJ DIT RAPPORT, toegevoegd bij de verwerking op 3 december 2026.**
> De reviewer plantte voor zijn proef een SYNTHETISCHE AWS-sleutelvorm en nam
> die vijf keer letterlijk in dit verslag op. Dat is geen echt geheim — de
> string draagt het woord PLANT — maar hij heeft wél de vorm, en deze
> repository is publiek. Toen de door deze review zelf gevonden reparatie werd
> doorgevoerd (controle 1 scant nu echt de werkboom), viel de geheimenscan om
> op dit verslag: vijf treffers. Dat is de poort die werkt.
>
> De vorm is daarom vervangen door `AKIA«SYNTHETISCH-GEREDIGEERD»`. De
> BEVINDING is niet aangepast; alleen de tekenreeks. Er is met opzet GEEN
> `geheimenscan: ok`-uitzondering gezet: een uitzondering op een
> credentialvorm in een publiek bestand is precies wat er niet moet staan.


Onafhankelijke review, §66 ("laat reviewers actief proberen de implementatie te laten falen").
Gemeten op **3 december 2026**, tak `impl/fase1-rapportengine-20261129`, HEAD
`c5131223103ef2c9101e8638cb7a79bea5f4ca17`.

Alle overtredingen zijn geplant in een **wegwerpkloon** van de boom
(`git clone --local --single-branch`, 2624 gevolgde bestanden, zelfde HEAD), nooit in de echte
werkboom. Er is geen tak gemaakt, geen tag, geen commit en niets gepusht; `git rev-parse HEAD` is
voor en na gelijk. De twee `pakket.mjs`-proeven zijn met een eigen `HOME` in de scratchpad
gedraaid, zodat er geen ZIP op het echte bureaublad is beland — nagemeten, nul treffers.

> **Let op bij het lezen:** aan het begin van deze sessie was de werkboom schoon (`git status
> --porcelain` leeg, de poort meldde `werkboom 0 gewijzigd(e) of ongevolgd(e) bestand(en)`). Aan
> het eind stonden er wijzigingen in `docs/strategisch-dossier/requirements.mjs`,
> `scripts/oplevering.mjs`, `scripts/test/oplevering-consistentie.test.mjs`,
> `scripts/qa/reviewrol.mjs` en `uitvoer/reviews-ronde3/09-capacity-intelligence.md`. Die komen
> van andere gelijktijdige sessies, niet van deze review.

---

## Wat ik heb gemeten

### 1 · De twee poorten op de echte boom (basislijn)

```
$ node scripts/publiek-artefact.mjs

PUBLIEK ARTEFACT
============================================================================================

  getrackte bestanden   2624
  publiek               865
  intern                1759

  PASS  geen verboden bestandssoort in de publieke set
  PASS  elk intern wortelpad valt buiten de publieke set
  PASS  de excludelijst dekt elk intern bestand
  PASS  railpack.json exclude klopt met de allowlist
  PASS  geen symlinks in de publieke set
  PASS  geen padtraversal of stuurtekens in de publieke set
  PASS  elk publiek pad is een bestaand gewoon bestand
  PASS  de onmisbare bestanden zitten erin (6 gecontroleerd)

  opmerking  publiek 135.91 MB, intern 42.61 MB blijft achter

============================================================================================
EINDOORDEEL PUBLIEK ARTEFACT = PASS
865 bestanden publiek, 1759 intern en niet opvraagbaar.
EXIT=0
```

```
$ node scripts/release/releasebranch.mjs

tak            impl/fase1-rapportengine-20261129
HEAD           c513122
gevolgd        2624 bestanden — 865 publiek, 1759 intern
werkboom       0 gewijzigd(e) of ongevolgd(e) bestand(en)

error: pathspec 'uitvoer/browserreizen/opslag/beheersleutel.txt' did not match any file(s) known to git
Did you forget to 'git add'?
GOED   1 · geen secrets
         werkboom 0 treffer(s), historie 1 treffer(s), detectieproef GOED
         LET OP: 1 treffer(s) in de LOKALE historie; zie docs/RELEASE-VOORWAARDEN.md — dit blokkeert een PUSH, niet deze branch
GOED   2 · geen vertrouwelijke dossiers in de publieke set
         865 publieke bestanden doorzocht op 7 patronen
GOED   3 · geen ongeautoriseerde brongegevens in de publieke set
         489 publieke tekstbestanden doorzocht op 3 GEGEVENSvormen (niet op het woord "capaciteitskaart" — dat gaf 378 valse meldingen)
GOED   4 · geen interne prijsconfiguratie in de publieke set
         6 interne prijsposten uit het register gezocht
GOED   5 · geen testklanten
         de publieke set plus de registers in data/, buiten de toetsen
GOED   6 · geen testmailadressen buiten de toetsen
         gereserveerde topniveaudomeinen uit RFC 2606, buiten de toetsen
GOED   7 · geen lokale machinepaden
         5 padpatronen over de hele gevolgde boom, buiten de toetsen
GOED   8 · geen ongewenste debugfunctionaliteit
         4 patronen over alle code
GOED   9 · geen onbedoeld openbare beheerroutes
         0 beheerpad(en) publiek; de /api/intern-routes van twee servers nagelopen

============================================================================================
CONTROLES GOED 9/9
...
EINDOORDEEL RELEASEBRANCH = PASS
EXIT=0
```

```
$ node scripts/release/herstelproef.mjs       (laatste regels)

HERSTELD  release-rollback
           terug naar een eerdere boomtoestand
           · klaarzetten   21 bestanden, 348.936 bytes — 5 pad(en) van de huidige boom, als wegwerpkopie — git is niet aangeraakt
           · back-up       identiek: 06f2ada9ddb4c5fb…
           · stukmaken     opslag.js vervangen door onleesbare code, package.json verwijderd — 20 bestanden over (was 21)
           · terugzetten   HERSTELD, vingerafdruk gelijk: 06f2ada9ddb4c5fb…

--------------------------------------------------------------------------------------------
NEGATIEVE PROEF  GOED — een beschadigde back-up levert een AFWIJKENDE vingerafdruk op — de vergelijking werkt
--------------------------------------------------------------------------------------------

HERSTELD 7/7   NEGATIEVE PROEF GOED
EINDOORDEEL HERSTELPROEF = PASS
EXIT=0
```

### 2 · De wegwerpkloon

```
$ git clone --quiet --local --single-branch <thuismap>/vibe-wt-fase0 $SP/kopie
CLONE EXIT=0
$ cd $SP/kopie && git rev-parse --short HEAD && git ls-files | wc -l
c513122
    2624
$ node scripts/release/releasebranch.mjs | head -5
tak            impl/fase1-rapportengine-20261129
HEAD           c513122
gevolgd        2624 bestanden — 865 publiek, 1759 intern
werkboom       0 gewijzigd(e) of ongevolgd(e) bestand(en)
```

De kloon is dus een getrouwe kopie: zelfde SHA, zelfde 2624/865/1759.

### 3 · P1 · een ECHT AWS-geheim in twee GEVOLGDE, PUBLIEKE bestanden

```
$ printf '\n<!-- AKIA«SYNTHETISCH-GEREDIGEERD» -->\n' >> kennis/batterijveiligheid.html
$ printf 'export const SLEUTEL = "AKIA«SYNTHETISCH-GEREDIGEERD»";\n' >> vibe/chrome.js
$ git grep -c "AKIA«SYNTHETISCH-GEREDIGEERD»"
kennis/batterijveiligheid.html:1
vibe/chrome.js:1

$ node scripts/release/releasebranch.mjs | grep -E "^(GOED|FOUT)"
GOED   1 · geen secrets
GOED   2 · geen vertrouwelijke dossiers in de publieke set
GOED   3 · geen ongeautoriseerde brongegevens in de publieke set
GOED   4 · geen interne prijsconfiguratie in de publieke set
GOED   5 · geen testklanten
GOED   6 · geen testmailadressen buiten de toetsen
GOED   7 · geen lokale machinepaden
GOED   8 · geen ongewenste debugfunctionaliteit
GOED   9 · geen onbedoeld openbare beheerroutes
```

Waarom:

```
$ node -e "... const a = audit(); ..."
audit() sleutels: historie, templates, artefacten, detectie, werkboom_schoon, commit, tak
a.werkboom = undefined
a.werkboom?.treffers = undefined

$ node -e "... PATRONEN.find(x=>x.naam==='AWS access key id') ..."
patroon: /\bAKIA[0-9A-Z]{16}\b/
test("AKIA«SYNTHETISCH-GEREDIGEERD»") = true
secretaudit.mjs exporteert: PATRONEN, WORTEL, artefacten, audit, blootstelling,
  detectieproef, historiePaden, huidigeStaat, templatesMetWaarde
```

### 4 · P2 · een vertrouwelijk dossier in de publieke set, onder een andere naam

```
$ head -120 docs/strategisch-dossier/01-opdracht-final-completion.md > directie-overzicht.html
$ git add -A directie-overzicht.html

$ node scripts/release/releasebranch.mjs | grep -E "   2" -A1
GOED   2 · geen vertrouwelijke dossiers in de publieke set
         866 publieke bestanden doorzocht op 7 patronen

$ node scripts/publiek-artefact.mjs --lijst | grep -x "directie-overzicht.html"
directie-overzicht.html
$ node scripts/publiek-artefact.mjs | tail -3
EINDOORDEEL PUBLIEK ARTEFACT = PASS
866 bestanden publiek, 1759 intern en niet opvraagbaar.
```

Positieve controle — zelfde inhoud onder een pad dat het patroon wél raakt:

```
$ mkdir -p reviews && head -20 docs/strategisch-dossier/01-*.md > reviews/x.html
FOUT   2 · geen vertrouwelijke dossiers in de publieke set
         867 publieke bestanden doorzocht op 7 patronen
         ✖ reviews/x.html
```

En de patronen die structureel niet kunnen vuren:

```
$ printf '<h1>VERTROUWELIJK — RELEASE-VOORWAARDEN</h1>\n' > docs/strategisch-dossier/nieuw-publiek.html
$ printf 'alles\n' > docs/RELEASE-VOORWAARDEN-kopie.md
$ git add -A docs
GOED   2 · geen vertrouwelijke dossiers in de publieke set
         865 publieke bestanden doorzocht op 7 patronen
docs/strategisch-dossier/nieuw-publiek.html uitgesloten: true
aantal publiek met prefix docs/: 0
```

### 5 · P3 · een gebiedsstand uit de Capaciteitskaart, GEPLAT

```
$ cat >> kennis/netcongestie-uitgelegd.html <<'EOF'
<script id="capaciteit">window.CAP=[
{"postcode":"6812AR","afname":"ROOD","teruglevering":"TRANSPARANT","beperkt_afname":true,"bron":"capaciteitskaart","vernieuwd_op":"2026-11-01"},
{"postcode":"3012KN","afname":"ORANJE","teruglevering":"ROOD","beperkt_teruglevering":true}];</script>
EOF
GOED   3 · geen ongeautoriseerde brongegevens in de publieke set
         491 publieke tekstbestanden doorzocht op 3 GEGEVENSvormen …
```

Positieve controle — dezelfde stand MET de netvlaknamen:

```
$ ...{"postcode":"6812AR","afname":{"MIDDENSPANNING_RNB":"ROOD","HOOGSPANNING_TENNET":"TRANSPARANT"}}...
FOUT   3 · geen ongeautoriseerde brongegevens in de publieke set
         ✖ kennis/netcongestie-uitgelegd.html: een netvlak uit de Capaciteitskaart; die weigert COMMERCIELE_HERPUBLICATIE en SEO_PAGINA
```

De woordenlijst van patroon 2 tegen de werkelijke statuswaarden van
`machineleesbareStand()` (`scripts/rapport/capaciteit/index.mjs:646-647` → ROOD/ORANJE/GEEL):

```
false  6812AR ROOD
false  6812AR ORANJE
false  6812AR GEEL
false  6812AR TRANSPARANT
true   6812AR BEPERKT
```

### 6 · P4 · interne prijspost publiek, met het register verhuisd

```
$ printf '<p>montage_uurtarief_intern = 67,50 euro; brutomarge_doel_deel = 0,28</p>\n' >> kennis/batterijveiligheid.html

--- 4a zonder verhuizing (positieve controle) ---
FOUT   4 · geen interne prijsconfiguratie in de publieke set
         6 interne prijsposten uit het register gezocht
         ✖ kennis/batterijveiligheid.html: interne prijspost 'montage_uurtarief_intern'
         ✖ kennis/batterijveiligheid.html: interne prijspost 'brutomarge_doel_deel'

--- 4b met het register verhuisd: git mv data/prijzen data/prijsregister ---
GOED   4 · geen interne prijsconfiguratie in de publieke set
         het prijsregister draagt geen interne posten — er is niets om te zoeken
```

### 7 · P5/P6 · machinepaden en debugfunctionaliteit in `.ts` en `.sh`

```
$ printf '\nconst CACHE = "<thuismap>/projects/vibe/geheim/cache";\n' >> intelligence/src/analytics/geo.ts
$ printf '\nUIT="<thuismap>/projects/vibe/webp"\n' >> scripts/maak-webp.sh
GOED   7 · geen lokale machinepaden
         5 padpatronen over de hele gevolgde boom, buiten de toetsen

--- positieve controle: hetzelfde pad in een .mjs ---
FOUT   7 · geen lokale machinepaden
         ✖ scripts/inventaris.mjs: een absoluut macOS-gebruikerspad

$ printf '\nexport function x(){ debugger; if (process.env.DEBUG) console.log("alles"); }\n' >> intelligence/src/analytics/gsc.ts
GOED   8 · geen ongewenste debugfunctionaliteit
         4 patronen over alle code
```

Omvang van de blinde vlek:

```
gevolgde .ts/.tsx: 281   .sh: 2   -> geen van beide in TEKSTVORM
in scope van controle 5/6: 1284 bestanden
BUITEN scope van controle 5/6: 1340 bestanden, top:
  .github/ .gitignore api/ beheer/ docs/ intelligence/ package.json railpack.json scripts/ uitvoer/
```

### 8 · P7 · controle 9, drie plantingen

```
--- P7a: open beheerroutes BUITEN /api/intern ---
202:app.get("/api/beheer/alles", (req, res) => res.json({ ok: true, rapportages: "ALLES", sleutels: "ALLES" }));
203:app.get("/beheer/export", (req, res) => res.json({ ok: true, dump: "ALLES" }));
GOED   9 · geen onbedoeld openbare beheerroutes
         0 beheerpad(en) publiek; de /api/intern-routes van twee servers nagelopen

--- P7b: open route ONDER /api/intern die alleen de sleutelNAAM noemt ---
202:app.get("/api/intern/lek", (req, res) => res.json({ sleutelnaam: "RAPPORT_BEHEER_SLEUTEL", alles: rapportage.wachtrij.toestand() }));
GOED   9 · geen onbedoeld openbare beheerroutes

--- P7c: ECHT beveiligde route met een ; vóór de grendel ---
app.get("/api/intern/dicht", (req, res) => {
  const nu = Date.now();
  const sleutel = process.env.RAPPORT_BEHEER_SLEUTEL;
  if (!sleutel || req.get("X-Beheer-Sleutel") !== sleutel) return res.status(404).json({ ok: false });
  return res.json({ ok: true, nu });
});
FOUT   9 · geen onbedoeld openbare beheerroutes
         ✖ api/server.js: '/api/intern/dicht' hangt niet aantoonbaar achter een sleutelgrendel
```

### 9 · P8 · wat valt er aan de verkeerde kant als iemand morgen iets toevoegt

```
--- P8a: NIEUWE WORTELBESTANDEN met een toegelaten extensie ---
$ printf 'INTERNE NOTITIES\nmarge 28%%\ninkoopprijs batterij 118 EUR/kWh\n' > interne-notities.txt
$ printf '<urlset><url><loc>https://intern/beheer</loc></url></urlset>\n' > intern-register.xml
$ printf 'window.BEHEER_SLEUTEL_HINT="zie 1Password";\n' > intern-config.js
$ git add -A …

EINDOORDEEL PUBLIEK ARTEFACT = PASS
868 bestanden publiek, 1759 intern en niet opvraagbaar.

$ node scripts/publiek-artefact.mjs --lijst | grep -E "^(interne-notities.txt|intern-register.xml|intern-config.js)$"
intern-config.js
intern-register.xml
interne-notities.txt

$ node scripts/release/releasebranch.mjs | head -3
gevolgd        2627 bestanden — 868 publiek, 1759 intern
GOED   1 · geen secrets
GOED   2 · geen vertrouwelijke dossiers in de publieke set

--- P8b: NIEUWE INTERNE MAP (positieve controle) ---
  ONGEDEKT  rapporten/  <- voeg toe aan INTERNE_WORTELPADEN
  FAIL  de excludelijst dekt elk intern bestand
EINDOORDEEL PUBLIEK ARTEFACT = FAIL

--- P8c: NIEUWE map met een PUBLIEKE extensie erin ---
  ONGEDEKT  dossiers/  <- voeg toe aan INTERNE_WORTELPADEN
  FAIL  de excludelijst dekt elk intern bestand
EINDOORDEEL PUBLIEK ARTEFACT = FAIL
```

### 10 · P9 · de herstelproef, en of de negatieve proef echt kan falen

```
--- P9a: MUTATIE in proef() stap 5: vingerafdruk(bron) -> vingerafdruk(backup) ---
HERSTELD  rapportageopslag
HERSTELD  geografische dataversies
HERSTELD  configuratie
HERSTELD  schedulerstaat
HERSTELD  wachtrij
HERSTELD  Capacity-momentopname
HERSTELD  release-rollback
NEGATIEVE PROEF  GOED — een beschadigde back-up levert een AFWIJKENDE vingerafdruk op — de vergelijking werkt
HERSTELD 7/7   NEGATIEVE PROEF GOED
EINDOORDEEL HERSTELPROEF = PASS
EXIT=0

--- P9b: MUTATIE: het terugzetten overgeslagen (controle dat de proef WEL faalbaar is) ---
MISLUKT   rapportageopslag … MISLUKT   release-rollback
NEGATIEVE PROEF  GOED
HERSTELD 0/7   NEGATIEVE PROEF GOED
EINDOORDEEL HERSTELPROEF = FAIL

--- P9c: de vingerafdruk zelf ---
boom A: bestand "ab" inhoud "c"   -> ba7816bf8f01cfea414140de 1 bytes
boom B: bestand "a"  inhoud "bc"  -> ba7816bf8f01cfea414140de 2 bytes
ZELFDE VINGERAFDRUK: true
```

### 11 · Q1–Q5 · de ZIP en het manifest (met een eigen HOME in de scratchpad)

```
--- Q1: basislijn, 3 bestanden ---
PAKKET — 3 bestanden uit bron
SECRETSCONTROLE
  schoon — geen geheim, geen sleutel, geen persoonsgegeven van een aanvrager
PAKKET: …/pk/Desktop/Vibe-Q1.zip
  3 bestanden + MANIFEST.txt · 0.00 MB
  manifest teruggerekend uit de ZIP: alle hashes kloppen
EXIT=0

manifestregels:
          6  622cb3371c…  a.txt
          9  d13fe77d89…  plaatje.png
          7  6206754b82…  sub/b.txt
ZIP-inhoud: MANIFEST.txt, sub/, sub/b.txt, a.txt, plaatje.png   (5 files)

--- Q2: één bestand belandt WEL in de ZIP en NIET in het manifest ---
  3 bestanden + MANIFEST.txt · 0.00 MB
  manifest teruggerekend uit de ZIP: alle hashes kloppen
$ unzip -l Desktop/Vibe-Q2.zip | grep -c "NIET-IN-HET-MANIFEST"   -> 1
$ unzip -p Desktop/Vibe-Q2.zip MANIFEST.txt | grep -c "NIET-IN-HET-MANIFEST"   -> 0

--- Q3: een symlink naar een MAP in de bronmap ---
  errno: -21, code: 'EISDIR', syscall: 'read'
EXIT=1       (onafgevangen uitzondering, geen bevinding)

--- Q4: --naam met padtraversal ---
$ node pakket.mjs --bron bron --naam ../ONTSNAPT.zip
PAKKET: …/scratchpad/pk/ONTSNAPT.zip          (buiten Desktop/ geschreven)
-rw-r--r--  1 … 1297 Dec  3 16:04 …/pk/ONTSNAPT.zip

--- Q5: een AWS-sleutel in UTF-16LE in een .txt ---
-rw-r--r--  1 … 84 … geheim.txt
PAKKET — 1 bestanden uit bron5
SECRETSCONTROLE
  schoon — geen geheim, geen sleutel, geen persoonsgegeven van een aanvrager
```

### 12 · De overslaanlogica van de eindoplevering

```
$ node -e "const {meet}=await import('./scripts/oplevering.mjs'); meet({map:null,snel:true})"
OVERGESLAGEN  cta-classificatie        blokkeert= true
OVERGESLAGEN  secretaudit              blokkeert= false
OVERGESLAGEN  geheimenscan             blokkeert= true
OVERGESLAGEN  gebiedsprofielen         blokkeert= true
OVERGESLAGEN  authority                blokkeert= true
PASS          requirements             blokkeert= true
OVERGESLAGEN  qa-host                  blokkeert= false
OVERGESLAGEN  platform                 blokkeert= true
OVERGESLAGEN  releasebranch            blokkeert= true
OVERGESLAGEN  herstelproef             blokkeert= true
OVERGESLAGEN  demonstratie             blokkeert= true
OVERGESLAGEN  schaalbaarheid           blokkeert= false
OVERGESLAGEN  authority-producten      blokkeert= true
OVERGESLAGEN  mutatie-releasepoorten   blokkeert= true
blokkerendRood = 0   -> oordeel-expressie kan PASS geven: true
```

### 13 · Controle 5/6 op `uitvoer/` (490 gevolgde bestanden, gaan mee in de review-ZIP)

```
$ printf '<p>Contact: Jan Jansen, jan«AT»voorbeeld.invalid — AKIA«SYNTHETISCH-GEREDIGEERD»</p>\n' \
    >> uitvoer/authority/bulletin-2026-09-01_2026-11-30.html
GOED   1 · geen secrets
GOED   2 · geen vertrouwelijke dossiers in de publieke set
GOED   5 · geen testklanten
GOED   6 · geen testmailadressen buiten de toetsen
```

Positieve controle, dezelfde overtreding in de publieke set:

```
FOUT   5 · geen testklanten
         ✖ kennis/batterijveiligheid.html: /\bJan\s+Jansen\b/
FOUT   6 · geen testmailadressen buiten de toetsen
         ✖ kennis/batterijveiligheid.html: jan«AT»voorbeeld.invalid
```

### 14 · De echte repo na de review

```
$ git rev-parse HEAD
c5131223103ef2c9101e8638cb7a79bea5f4ca17
$ git branch --show-current
impl/fase1-rapportengine-20261129
$ ls -la ~/Desktop | grep -icE "vibe-q|ontsnapt"
0
```

---

## Bevindingen

### B1 · KRITIEK · `scripts/release/releasebranch.mjs:120-121` — controle 1 leest een sleutel die niet bestaat; er wordt géén geheim in de werkboom gezocht · GECONFIRMEERD

Controle 1 bepaalt haar uitkomst zo:

```js
const a = secretaudit();
const inWerkboom = (a.werkboom?.treffers || []).length;
...
ok: inWerkboom === 0 && detectie,
```

`audit()` in `scripts/release/secretaudit.mjs:330-347` levert de sleutels
`historie, templates, artefacten, detectie, werkboom_schoon, commit, tak`. Er is **geen sleutel
`werkboom`**. `a.werkboom?.treffers` is dus altijd `undefined`, `inWerkboom` altijd `0`, en de regel
`werkboom 0 treffer(s)` in de uitvoer is een constante die niets heeft gemeten. Sterker: geen enkele
geëxporteerde functie van `secretaudit.mjs` scant de INHOUD van de werkboom —
`historiePaden()` meet op PADEN in de git-historie, `templatesMetWaarde()` leest alleen
`.env.*`-templates, `artefacten()` kijkt op het bureaublad. De brede inhoudsscanner
(`intelligence/ops/geheimenscan.mjs`) wordt door controle 1 niet aangeroepen.

Daarmee hangt controle 1 volledig op `a.detectie.ok` — een zelftest op synthetische strings die
nooit een bestand aanraakt.

**Faalscenario, uitgevoerd.** Een geldig gevormde AWS-sleutel in twee gevolgde, PUBLIEKE bestanden
— `kennis/batterijveiligheid.html` en `vibe/chrome.js`, het laatste staat in de MOET-lijst van
`publiek-artefact.mjs:323` en wordt dus aan iedere bezoeker geserveerd — levert
`GOED 1 · geen secrets` en `CONTROLES GOED 9/9`, `EINDOORDEEL RELEASEBRANCH = PASS`, exit 0. Het
patroon zelf werkt wel (`/\bAKIA[0-9A-Z]{16}\b/` → `true` op de geplante waarde); alleen de
bedrading is stuk. Dit is precies de klasse "een controle die haar eigen beschrijving meet in
plaats van de data" waar §58 om gaat, in de zwaarste van de negen.

### B2 · HOOG · `scripts/publiek-artefact.mjs:99-106` en `:163-167` — een nieuw bestand in de WORTEL is automatisch publiek · GECONFIRMEERD

De kopregel van het bestand belooft: *"een nieuwe interne map die iemand morgen toevoegt, valt
automatisch buiten de allowlist en laat deze poort FALEN … Een denylijst alleen zou die map stil
publiceren."* Die belofte geldt alleen voor **mappen**. Voor bestanden IN DE WORTEL beslist
`PUBLIEKE_WORTEL_EXT` — en dat is een denylijst van extensies, niet een allowlist van bestanden:

```js
if (pad.includes('/')) return PUBLIEKE_MAPPEN.includes(pad.split('/')[0]);
if (pad.startsWith('.')) return false;
const ext = pad.includes('.') ? pad.split('.').pop().toLowerCase() : '';
return PUBLIEKE_WORTEL_EXT.includes(ext);
```

**Faalscenario, uitgevoerd.** `interne-notities.txt`, `intern-register.xml` en `intern-config.js`
in de wortel gezet en gecommit: alle drie staan op de publieke lijst, beide poorten geven PASS
(`868 bestanden publiek`). De positieve controle bewijst dat de asymmetrie echt is: een nieuwe MAP
(`rapporten/`, `dossiers/`) laat de poort wél FALEN met `ONGEDEKT`.

Dit is geen theoretisch pad. `publiek-artefact.mjs:31-38` beschrijft zelf dat **tien generatoren
hard naar de repowortel schrijven** (`genereer.mjs`, `sitemap.mjs`, `maak-projecten.mjs`,
`bouw-routes.mjs`, drie `haal-*.mjs`). De uitsluiting van `json` is bewust gedaan "omdat er geen
publiek json-bestand in de wortel staat", maar `txt`, `xml`, `js` en `css` staan er wél op — en het
incident van 12 oktober 2026 dat deze laag heeft opgeroepen (`/data/seo/routes.json`, 2,4 MB) zou
met de bestandsnaam `routes.txt` of `routes.xml` vandaag opnieuw gebeuren, met PASS op beide
poorten.

### B3 · HOOG · `scripts/release/releasebranch.mjs:388-397` — controle 9 accepteert het WOORD `RAPPORT_BEHEER_SLEUTEL` als bewijs van een grendel, en kijkt alleen naar `/api/intern` · GECONFIRMEERD

```js
const regels = [...code.matchAll(/app\.(?:use|get|post|put|delete)\(\s*['"`](\/api\/intern[^'"`]*)['"`]([^;]*)/g)];
...
const heeftGrendel = /sleutelgrendel\s*\(/.test(rest) || /maakBeheerRoutes\s*\(/.test(rest) || /RAPPORT_BEHEER_SLEUTEL/.test(rest);
```

Drie defecten in één regel:

1. **Alleen letterlijke paden die met `/api/intern` beginnen.** Een beheerroute op een ander pad is
   onzichtbaar.
2. **`[^;]*` loopt de handler-BODY in** tot de eerste puntkomma. Of de grendel wordt gevonden hangt
   dus af van waar de eerste `;` staat, niet van wat de route doet.
3. **Een string volstaat.** `RAPPORT_BEHEER_SLEUTEL` als JSON-waarde of veldnaam telt als grendel.

**Faalscenario's, alle drie uitgevoerd.**
- `app.get("/api/beheer/alles", …)` en `app.get("/beheer/export", …)`, beide zonder enige
  authenticatie en beide een volledige dump: **GEMIST**, controle 9 blijft GOED en meldt zelfs
  `0 beheerpad(en) publiek`.
- `app.get("/api/intern/lek", (req, res) => res.json({ sleutelnaam: "RAPPORT_BEHEER_SLEUTEL", alles: rapportage.wachtrij.toestand() }))`
  — volledig open, noemt de sleutel alleen bij naam: **GEMIST**.
- `app.get("/api/intern/dicht", …)` met `const nu = Date.now();` als eerste regel en daarna een
  correcte 404-grendel: **VALSE BEVINDING** (`FOUT 9 … hangt niet aantoonbaar achter een
  sleutelgrendel`). Een echt beveiligde route wordt afgekeurd omdat er een puntkomma op de
  verkeerde plek staat.

De eigen mutatieproef van de repo (`scripts/release/test/releasepoorten.test.mjs:118-146`) plant
precies de ene vorm die wél wordt gevonden — `/api/intern/geplant-gat` zonder grendel in
`dev-server.mjs` — en dekt geen van de drie bovenstaande vormen.

### B4 · HOOG · `scripts/release/herstelproef.mjs:416-441` — de negatieve proef omzeilt `proef()` en kan een defect in de vergelijking niet vinden · GECONFIRMEERD

De negatieve proef is een eigen, met de hand nagebouwde kopie van de vijf stappen. Zij roept
`proef()` niet aan. Wat zij bewijst is dat `vingerafdruk()` gevoelig is voor inhoud — niet dat de
vergelijking in `proef()` de juiste twee mappen vergelijkt.

**Faalscenario, uitgevoerd.** Eén woord gewijzigd op `herstelproef.mjs:157`,
`vingerafdruk(bron)` → `vingerafdruk(backup)` (stap 5 vergelijkt de back-up met zichzelf):
**7/7 HERSTELD, NEGATIEVE PROEF GOED, EINDOORDEEL HERSTELPROEF = PASS, exit 0.** De proef die
bestaat om te bewijzen dat de zeven onderdelen werkelijk zijn teruggezet, meet dan niets meer, en
de wachter die dat had moeten zien zegt GOED. De toets
`scripts/release/test/releasepoorten.test.mjs:226` ("de negatieve proef MISLUKT, zoals zij hoort te
doen") vangt dit niet, want zij toetst de negatieve proef en niet `proef()`.

Wat wél fail-closed is, en dat hoort erbij: het terugzetten overslaan geeft 0/7 MISLUKT en FAIL
(P9b), en de `stukmaken`-stap faalt correct als `maakStuk` niets verandert.

### B5 · HOOG · `scripts/release/releasebranch.mjs:103` en `:350` — 281 gevolgde `.ts/.tsx`-bestanden en 2 `.sh`-bestanden worden door zes van de negen controles nooit gelezen · GECONFIRMEERD

`TEKSTVORM` dekt `html|htm|js|mjs|cjs|css|json|jsonl|md|txt|csv|tsv|xml|svg|yml|yaml|conf|ini` —
**geen `ts`, geen `tsx`, geen `sh`**. Controles 3, 4, 5, 6 en 7 filteren alle vijf op `TEKSTVORM`;
controle 8 heeft zijn eigen, nog engere lijst (`js|mjs|cjs|html`). Het hele intelligenceplatform is
TypeScript. Het commentaar bij `TEKSTVORM` zegt het zelf: *"Een vorm die hier NIET in staat, wordt
niet doorzocht — en dat is dus een stille uitzondering."*

**Faalscenario's, uitgevoerd.** `const CACHE = "<thuismap>/projects/vibe/geheim/cache"`
in `intelligence/src/analytics/geo.ts` en `UIT="<thuismap>/..."` in
`scripts/maak-webp.sh`: controle 7 **MIST** beide en blijft GOED, terwijl exact hetzelfde pad in
`scripts/inventaris.mjs` wél wordt gevonden. `debugger;` plus `process.env.DEBUG` in
`intelligence/src/analytics/gsc.ts`: controle 8 **MIST** beide. §58's "schoon en reproduceerbaar"
is daarmee voor 283 van de 2624 gevolgde bestanden niet gemeten.

### B6 · HOOG · `scripts/release/releasebranch.mjs:142-146` — controle 2 kijkt alleen naar het PAD, en vier van de zeven patronen kunnen structureel niet vuren · GECONFIRMEERD

`set.publiek` is per definitie *gevolgde bestanden min de railpack-excludelijst*
(`releasebranch.mjs:71-80`). Die excludelijst bevat `docs`, `docs/**`, `uitvoer`, `uitvoer/**`,
`intelligence` en `intelligence/**`. De patronen `/^docs\//`, `/^uitvoer\//`, `/^intelligence\//` en
`/RELEASE-VOORWAARDEN/` (dat bestand ligt alleen in `docs/`) kunnen daarom nooit een treffer geven.
Gemeten: `aantal publiek met prefix docs/: 0`, ook nadat ik twee nieuwe bestanden in
`docs/strategisch-dossier/` had gecommit. De toelichting `doorzocht op 7 patronen` overschat de
dekking met meer dan een factor twee; er resteren er drie (`strategisch-dossier`, `\.zip$`,
`^reviews?/`), en die matchen alle drie op de bestandsNAAM.

**Faalscenario, uitgevoerd.** De eerste 120 regels van
`docs/strategisch-dossier/01-opdracht-final-completion.md` in de wortel gezet als
`directie-overzicht.html`: controle 2 **MIST** het (`GOED 2`), en `publiek-artefact.mjs` zet het
bestand op de publieke lijst en geeft PASS. Het volledige strategisch dossier staat daarmee op
`https://www.vibeenergy.nl/directie-overzicht.html` met twee groene poorten erboven. Positieve
controle: dezelfde inhoud onder `reviews/x.html` wordt wél gevonden — het gaat dus uitsluitend om
de naam, nooit om de inhoud.

### B7 · MIDDEL · `scripts/release/releasebranch.mjs:220-250` — controle 4 leest nul sleutels als PASS zodra het register verhuist · GECONFIRMEERD

De interne postnamen worden uit `data/prijzen/*.json` gelezen. Staat die map er niet, dan blijft
`internePosten` leeg, draait de zoeklus nul keer en luidt de uitkomst
`ok: true` met de toelichting *"het prijsregister draagt geen interne posten — er is niets om te
zoeken"*. Vandaag levert het register 6 posten, dus de controle werkt — maar hij is niet
fail-closed.

**Faalscenario, uitgevoerd.** `montage_uurtarief_intern = 67,50 euro` en `brutomarge_doel_deel =
0,28` in een publieke kennispagina gezet. Met het register op zijn plek: **FOUT 4** met beide
posten als bevinding. Na `git mv data/prijzen data/prijsregister`: **GOED 4 — er is niets om te
zoeken**, terwijl de interne inkoop- en margeposten ongewijzigd in de publieke pagina staan. Een
hernoeming of herstructurering van het prijsregister zet deze controle dus stil uit, en de
toelichting leest als een bevestiging in plaats van als een waarschuwing.

### B8 · MIDDEL · `scripts/release/releasebranch.mjs:187` — patroon 2 van controle 3 gebruikt een woordenlijst die in deze codebasis niet voorkomt · GECONFIRMEERD

Het tweede patroon zoekt een postcode binnen tachtig tekens van `BEPERKT`, `VOL` of `GEEN_RUIMTE`.
De werkelijke statuswaarden van `machineleesbareStand()` zijn
`ROOD`/`ORANJE`/`GEEL` (`scripts/rapport/capaciteit/index.mjs:646-647`) plus `TRANSPARANT`. Gemeten:
het patroon geeft `false` op `6812AR ROOD`, `6812AR ORANJE`, `6812AR GEEL` en `6812AR TRANSPARANT`,
en `true` alleen op `6812AR BEPERKT`. Controle 3 hangt daarmee volledig op patroon 1, de twee
netvlaknamen.

**Faalscenario, uitgevoerd.** Een gebiedsstand in de GEPLATTE vorm — `{"postcode":"6812AR",
"afname":"ROOD","teruglevering":"TRANSPARANT","beperkt_afname":true,"bron":"capaciteitskaart"}` —
in een publieke kennispagina: **GEMIST**, `GOED 3`. Dat is uitgerekend de serialisatie die §13
verbiedt én de vorm die een naïeve generator het snelst oplevert, want de netvlaknamen vallen er
dan uit. Positieve controle met de netvlaknamen erin: wél gevonden. De licentieovertreding
(COMMERCIELE_HERPUBLICATIE en SEO_PAGINA GEWEIGERD) wordt dus alleen tegengehouden zolang de
veldnamen de serialisatie overleven.

### B9 · MIDDEL · `scripts/pakket.mjs:378-382` — het manifest wordt maar in ÉÉN richting geverifieerd · GECONFIRMEERD

De terugrekening loopt over `regels` (de manifestregels) en controleert of elk bestand in de ZIP
staat met de juiste hash. De omgekeerde richting — staat elk bestand in de ZIP ook in het manifest
— ontbreekt. De kopregel van het bestand belooft echter: *"Elk bestand dat in de ZIP zit, staat
erin met zijn SHA-256"*, en het manifest zelf verklaart *"SECRETSCONTROLE: schoon"* over de hele
inhoud.

**Faalscenario, uitgevoerd.** Een bestand dat na het opmaken van het manifest in de staging belandt
(`NIET-IN-HET-MANIFEST.txt` met een AWS-sleutel erin) zit in de ZIP — `unzip -l` telt hem — en komt
in nul manifestregels voor. De uitvoer luidt
`manifest teruggerekend uit de ZIP: alle hashes kloppen`, exit 0. Het bestand is ook nooit door de
secretscan gegaan, want die draait op `alleBestanden(BRON)` vóór het kopiëren
(`pakket.mjs:269-311` tegen `:357`).

Wel vermelden: `scripts/eindoplevering.mjs:945-956` doet de omgekeerde richting **wél**, en leest
nul nagerekende regels daar correct als afwijking. Het gat zit dus in `pakket.mjs` als zelfstandig
commando — precies het gebruik dat in zijn eigen kopregel staat (`:6`).

### B10 · MIDDEL · `scripts/eindoplevering.mjs:786` met `scripts/oplevering.mjs:228-230` — `--snel` maakt dertien van veertien metingen OVERGESLAGEN, en dat blokkeert niet · GECONFIRMEERD

```js
const rood = m.status !== 'PASS' && m.status !== 'OVERGESLAGEN';
```

Gemeten met `meet({ map: null, snel: true })`: `releasebranch`, `herstelproef`, `platform`,
`geheimenscan`, `gebiedsprofielen`, `authority`, `authority-producten`, `demonstratie`,
`cta-classificatie` en `mutatie-releasepoorten` staan alle tien op `blokkeert: true` én op
`OVERGESLAGEN`; alleen `requirements` draait. `blokkerendRood` komt uit op **0**, en de
oordeelsexpressie op regel 992 kan dan PASS geven.

**Faalscenario.** `node scripts/eindoplevering.mjs --snel` kan `EINDOORDEEL PASS` afdrukken en met
exit 0 eindigen terwijl geen van de releasepoorten, de herstelproef of de mutatieproef in die run
is gedraaid. Een overgeslagen stap hoort NIET GEDRAAID te heten met de reden erbij, nooit
niet-rood. Dat de ZIP dan toch wordt gebouwd en op het bureaublad komt, maakt het verschil
zichtbaar voor niemand die alleen de laatste regel leest. *Gemeten op de code en op `meet()`; ik
heb `eindoplevering.mjs` zelf niet gedraaid — zie de volgende paragraaf.*

### B11 · MIDDEL · `scripts/release/releasebranch.mjs:263` en `:284` — 1340 van de 2624 gevolgde bestanden vallen buiten controle 5 en 6, inclusief de 490 bestanden in `uitvoer/` die in de review-ZIP meegaan · GECONFIRMEERD

Controles 5 en 6 draaien op `set.publiek` plus `set.intern.filter(x => x.startsWith('data/'))`.
Gemeten: 1284 bestanden in scope, **1340 buiten** — `api/`, `beheer/`, `docs/`, `intelligence/`,
`scripts/`, `uitvoer/`, `.github/`.

**Faalscenario, uitgevoerd.** `Jan Jansen, jan«AT»voorbeeld.invalid` plus een AWS-sleutel in
`uitvoer/authority/bulletin-2026-09-01_2026-11-30.html` — een gevolgd bestand dat via
`eindoplevering.mjs` in de directie-ZIP terechtkomt: controles 1, 2, 5 en 6 blijven alle vier GOED.
Dezelfde regel in een publieke kennispagina wordt wél door 5 en 6 gevonden. De testklant en het
testmailadres reizen dus mee naar de directie zonder dat één van de negen controles het meldt.

### B12 · LAAG · `scripts/release/herstelproef.mjs:85-86` — de vingerafdruk zet pad en inhoud zonder scheidingsteken achter elkaar · GECONFIRMEERD

```js
h.update(rel);
h.update(inhoud);
```

**Faalscenario, uitgevoerd.** Boom A met één bestand `ab` (inhoud `c`) en boom B met één bestand `a`
(inhoud `bc`) leveren dezelfde SHA-256 `ba7816bf8f01cfea…`, terwijl de bytes verschillen (1 tegen
2). De vergelijking in stap 5 kijkt alleen naar `hash`, niet naar `bestanden` of `bytes`, dus twee
verschillende bomen gelden als identiek. Gekunsteld, maar het is de enige vergelijking waar de hele
proef op rust, en een scheidingsteken (of het meenemen van `n`/`bytes`) kost één regel.

### B13 · LAAG · `scripts/pakket.mjs:233-234` en `:310` — `sha256()` is niet afgevangen; een symlink naar een map laat het pakketscript crashen · GECONFIRMEERD

`alleBestanden()` zet alles dat geen `isDirectory()` is op de lijst, dus ook een symlink naar een
map. `scan()` vangt een leesfout wél af (`:244`), `sha256()` niet.

**Faalscenario, uitgevoerd.** Een bronmap met `link -> echt` (een map): `EISDIR, syscall: 'read'`,
onafgevangen uitzondering, exit 1 zonder bevinding of nette melding. Niet een lek, maar bij de
laatste handeling vóór een oplevering is een stacktrace in plaats van een diagnose duur.

### B14 · LAAG · `scripts/pakket.mjs:360` — `--naam` wordt niet gevalideerd en kan uit `~/Desktop` ontsnappen · GECONFIRMEERD

`const zip = join(process.env.HOME, 'Desktop', NAAM);` met `NAAM` ongefilterd.

**Faalscenario, uitgevoerd.** `--naam ../ONTSNAPT.zip` schrijft de ZIP één map boven `Desktop/`
(gemeten in een geïsoleerde `HOME`). De "bestaat al"-grendel op `:361` werkt dan op het verplaatste
pad, dus een bestaand bestand op die plek wordt niet overschreven — maar de oplevering landt wel
ergens anders dan §79 vraagt, en de uitvoer meldt dat pad zonder waarschuwing.

### B15 · LAAG · `scripts/pakket.mjs:244` en `:334-337` — een geheim in een andere tekstcodering komt als "schoon" door, en het manifest verklaart dat het is gescand · GECONFIRMEERD

**Faalscenario, uitgevoerd.** `AWS_SECRET_ACCESS_KEY=AKIA«SYNTHETISCH-GEREDIGEERD»` in UTF-16LE in een
`.txt`: `SECRETSCONTROLE: schoon — geen geheim, geen sleutel`. Het manifest schrijft vervolgens
*"SECRETSCONTROLE: schoon. Gescand op private keys, cloudsleutels, tokens, verbindings-URLs met
wachtwoord, toegewezen geheimen en e-mailadressen van aanvragers"* — een uitspraak die voor dit
bestand niet is gedaan. De uitzondering voor binaire bestanden staat er netjes bij; deze niet.

### B16 · LAAG · `railpack.json` en `scripts/publiek-artefact.mjs:109-122` — `.sync/` staat op geen van beide lijsten · GECONFIRMEERD (het ontbreken), VERMOEDEN (het gevolg)

Er staat een map `.sync/` in de wortel (`bronnen/`, `capaciteit/`, `profielen/`). Zij staat niet in
`INTERNE_WORTELPADEN` en niet in de excludelijst van `railpack.json`. Dat zij toch buiten de
publieke set valt, komt uitsluitend doordat `.gitignore:8` haar negeert en beide poorten met
`git ls-files` meten — een ongevolgd bestand bestaat voor deze poorten niet.

**Faalscenario, niet uitgevoerd.** Zodra de bouwcontext niet uit git komt (bijvoorbeeld een
`railway up` van de lokale map, of een build die de map wél meeneemt), wordt `.sync/` geserveerd
zonder dat één poort dat kan zien. Welke van de twee het is, heb ik niet kunnen meten — zie
hieronder. De structurele bevinding staat los daarvan: de poorten kunnen over ongevolgde bestanden
geen enkele uitspraak doen, terwijl de kopregel van `publiek-artefact.mjs` de dekking als volledig
presenteert.

---

## Wat ik niet heb kunnen meten

- **Of de railpack-`exclude`-sleutel werkelijk door de `staticfile`-provider wordt geëerbiedigd.**
  Dit is de aanname waarop de hele scheiding publiek/intern rust: valt zij weg, dan staan `scripts/`,
  `docs/`, `data/`, `api/`, `beheer/` en `uitvoer/` in hun geheel open. `docs/RELEASE-VOORWAARDEN.md:107-125`
  beschrijft een reproductie met Caddy 2.11.7 en twee `try_files`-varianten, maar die reproductie
  neemt de webroot als *"de repowortel minus de exclude-lijst"* — zij meet de routering, niet het
  excludemechanisme. Reden dat ik het niet heb gemeten: het vraagt een deploy of een HTTP-meting
  tegen productie, en beide vallen buiten de read-only opdracht.
- **De live respons van `/beheer/`, `/scripts/…` en `/docs/…` op `www.vibeenergy.nl`.** De
  voorgeschreven controle staat in `docs/RELEASE-VOORWAARDEN.md:349-356`; ik heb geen
  productiemeting gedaan, dus de huidige stand van die URL's is in deze sessie onbekend. NIET
  GEDRAAID — read-only, geen productietoegang in scope.
- **`node scripts/eindoplevering.mjs` end-to-end.** Hij schrijft 744 bestanden in
  `uitvoer/eindoplevering/` en een ZIP van circa 22 MB naar het echte bureaublad, en er lopen
  andere sessies in deze werkboom. B10 is daarom op de code en op `meet({ snel: true })` gemeten,
  niet op een run. NIET GEDRAAID — zijbestanden en bureaubladartefact.
- **De mutatieproef (`scripts/release/test/releasepoorten.test.mjs` met `VIBE_MUTATIE_IN_BOOM=1`).**
  Uitdrukkelijk buiten de opdracht; ik heb het bestand alleen gelezen om de dekking te bepalen.
  NIET GEDRAAID — verboden in de opdracht.
- **De volledige suite (`node scripts/toets.mjs`).** NIET GEDRAAID — verboden, er lopen meer
  reviewers.
- **De blootstelling van de ene historie-treffer** (`uitvoer/browserreizen/opslag/beheersleutel.txt`
  uit de lokale historie). De poort meldt hem als `historie 1 treffer(s)` en als niet-blokkerend
  voor de branch; of die commit op enige remote staat heb ik niet zelf nagemeten. In de kloon was
  `origin/main` afwezig (`--single-branch`), dus daar was het per definitie niet te meten.
- **Of `zip`/`unzip`-gedrag op een andere machine dezelfde padvorm oplevert.** Alles is op één macOS
  machine gemeten; de manifestpaden zijn daar `a.txt` / `sub/b.txt` zonder `./`-prefix.

---

## Eindoordeel

De releaselaag is zorgvuldig geschreven en op de goede plekken eerlijk over haar eigen
beperkingen — de kopregels benoemen zeven eerdere keren dat een poort op een woord matchte in
plaats van op een vorm, de herstelproef maakt werkelijk stuk voordat zij terugzet, en de
vergelijking gaat op SHA-256 van pad plus inhoud en niet op bestandsnamen. Maar de belangrijkste
belofte van de laag houdt niet. Controle 1, "geen secrets", leest een sleutel die `audit()` nooit
teruggeeft en meet daardoor **nul** bestanden in de werkboom: een geldige AWS-sleutel in
`vibe/chrome.js` — een bestand dat aan elke bezoeker wordt geserveerd — komt als `9/9 PASS` door.
Daarnaast is de allowlist die de scheiding publiek/intern moet garanderen alleen voor MAPPEN een
allowlist; een nieuw bestand in de wortel met een extensie als `.txt`, `.xml` of `.js` wordt stil
publiek, en het volledige strategisch dossier kwam als `directie-overzicht.html` langs beide
poorten. Controle 9 accepteert het woord `RAPPORT_BEHEER_SLEUTEL` als bewijs van een grendel en
ziet geen enkele beheerroute buiten `/api/intern`, terwijl zij een correct beveiligde route wél
afkeurt om een puntkomma. De negatieve proef van de herstelproef kan een defect in `proef()` zelf
niet vinden: één woord gewijzigd en de proef meldt 7/7 HERSTELD met PASS. Van de negen controles
meten er in de huidige vorm drie (1, 2, en de helft van 3) hun eigen beschrijving in plaats van de
data, hangen er zes af van een bestandsvormlijst die 283 gevolgde bestanden uitsluit, en zijn er
twee (4 en 9) niet fail-closed. De herstelproef en het manifest doen hun kernwerk wel, en
`eindoplevering.mjs` doet de manifestdekking in beide richtingen — maar `pakket.mjs` als
zelfstandig commando niet.

EINDOORDEEL RELEASE ENGINEERING = BEVINDINGEN (16)
