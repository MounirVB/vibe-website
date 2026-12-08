# Het bouwcontract van de API-dienst — §13

Dit bestand legt vast welke **bouwroot** en welk **materiaal** de API-dienst nodig heeft.
Het is normatief: `scripts/release/apibouwpoort.mjs` leest het machineleesbare blok onderaan als
DATA en legt het daarna op de code. Wat hier staat en niet uit de code volgt, wordt rood; wat uit
de code volgt en hier niet staat, wordt ook rood.

Alle getallen in dit bestand zijn op 3 december 2026 gemeten op commit `d1450bb` van de tak
`impl/fase1-rapportengine-20261129`. De poort meet ze bij elke draai opnieuw — ze staan hier als
toelichting, niet als bron.

---

## 1 · Het faalscenario dat dit bestand wegneemt

De dienst had een eis aan de **vorm van de boom** die in geen enkel bestand van deze repository
stond en door geen enkele poort werd getoetst. Gemeten in een wegwerpboom met uitsluitend `api/**`:

```
Error [ERR_MODULE_NOT_FOUND]: Cannot find module <boom>/scripts/witte-lijst.mjs
    imported from <boom>/api/server.js
  code: 'ERR_MODULE_NOT_FOUND'
EXITCODE=1
```

De regel `[brochure-api] listening on :0 (stub=true, key=MISSING)` kwam **niet**. De val zit dus
voor `listen()`: de dienst bestaat niet even half, hij start helemaal niet.

Dezelfde code in een boom met `api/`, `scripts/` en `data/` als **broers** boot wel, en dat is
onafhankelijk van de werkdirectory:

```
cwd = <wortel>/api   -> [brochure-api] listening on :0 (stub=true, key=MISSING)
cwd = <wortel>       -> [brochure-api] listening on :0 (stub=true, key=MISSING)
```

## 2 · De root, en waarom `api/` principieel niet kan

**ROOT = de repowortel.**

Niet uit smaak. De modules in de sluiting leiden hun wortel af uit hun **eigen bestandslocatie**:

| vindplaats | afleiding |
| --- | --- |
| `scripts/rapport/engine.mjs:45-46` | `const HIER = dirname(fileURLToPath(import.meta.url)); export const WORTEL = join(HIER, '..', '..')` |
| `scripts/rapport/financieel.mjs:68-70` | idem, plus `PRIJSPAD = join(WORTEL, 'data', 'prijzen', …)` |
| `scripts/rapport/wetgeving.mjs:56-58` | idem |
| `scripts/rapport/netbeheerder-intelligence.mjs:49-53` | idem, drie paden |
| `scripts/rapport/initiatieven.mjs:72-75` | `join(HIER, '..', '..', 'data', …)` — dezelfde afleiding zonder tussenconstante |
| `scripts/rapport/gebiedsprofielen/opslag.mjs:68,83` | `REPOWORTEL` uit `import.meta.url`, drie niveaus omhoog |

De harde eis is daarom **niet** "start vanuit de wortel" maar: **lever `api/`, `scripts/` en `data/`
als broers in één boom.** De werkdirectory doet niet mee.

Met `api/` als bouwroot wijst die wortel buiten het uitgeleverde materiaal. Gemeten omvang van wat
dan wegvalt: **29 importstatements** van `api/**` naar `scripts/**` (28 via `../../scripts/`, 1 via
`../scripts/` in `api/server.js:17`), **22** direct geïmporteerde modules en **61** modules in de
volledige sluiting. De poort weigert een contract met `root: "api"` op precies die grond.

## 3 · De insluitlijst, en waarom zij niet "alles" zegt

De lijst staat machineleesbaar in §7. De onderbouwing per regel:

| regel | waarom | gemeten |
| --- | --- | --- |
| `api/` | de dienst zelf plus zijn installmanifesten `api/package.json` en `api/package-lock.json` | 15 van de 29 getrackte bestanden zitten in de sluiting; de rest is `api/test/**` |
| `scripts/` | de modulesluiting én de niet-module-bouwinvoer die erin staat | 61 van de 366 getrackte bestanden in de sluiting, plus `scripts/projecten.json` en vier `.woff2` |
| de dertien losse `data/…`-bestanden | elk is een padconstante in de sluiting | zie de tabel in §4 |
| `data/gebiedsprofielen/` | leesbron én schrijfdoel van `gebiedsprofielen/opslag.mjs` | 343 getrackte profielen plus `index.json` |

**`scripts/` staat als map en de data-bestanden staan als bestand, en dat verschil is met opzet.**
`scripts/` IS de boom waaruit de wortelafleiding van §2 volgt; een lijst van 61 losse `.mjs`-paden
zou bij elke refactor breken en legt niets vast wat een map niet al vastlegt. De data-bestanden
zijn daarentegen individueel benoemde constanten in de code, en de mappen eromheen dragen
materiaal dat de dienst niet leest — `data/geo/` draagt vijf getrackte bestanden waarvan de
sluiting er drie noemt.

De grofheid van de twee maptregels is daarom **zichtbaar en niet verborgen**: de poort drukt per
insluitregel af hoeveel afgeleide paden zij dekt tegenover hoeveel getrackte bestanden zij draagt.
De harde controle staat in de richting die een herbouw breekt — er mag niets nodig zijn dat buiten
de lijst valt.

**GEEN `scripts/**/*.mjs`-filter.** Een extensiefilter laat `scripts/projecten.json` (44.499 B) en
de vier printfonts vallen. Bij de fonts is dat de stilste van de twee faalwijzen:
`scripts/rapport/render.mjs:69` leest ze in een `try` en `:75` vangt het ontbreken op met een lege
`catch`. De PDF komt er dan uit met een systeemfont — een document dat er goed uitziet en niet
doorzoekbaar is.

**Wat NIET nodig is**, en dus niet in de lijst staat: de statische HTML, CSS, JS en media in de
repowortel, `docs/**`, `intelligence/**`, `uitvoer/**`, `aanvraag/**`, `beheer/**`, en de
data-mappen `data/bedrijventerreinen/`, `data/inhoud/` en `data/seo/`. De poort weigert een regel
die nul afgeleide paden dekt, dus dode vracht in deze lijst wordt rood.

## 4 · De paden die de sluiting werkelijk leest

Negentien wortelrelatieve paden, afgeleid uit de commentaarvrije bron van de 76 modules in de
sluiting.

| pad | eerste vindplaats | boot of runtime |
| --- | --- | --- |
| `data/voorbeeld/portefeuille-voorbeeld.csv` | `scripts/rapport/cli.mjs:80` | **BOOT** |
| `data/voorbeeld/corporatiebezit-voorbeeld.csv` | `scripts/rapport/cli.mjs:236` | **BOOT** |
| `data/geo/gemeenten.json` | `scripts/rapport/engine.mjs:67` | runtime |
| `data/geo/bron.json` | `scripts/rapport/engine.mjs:68` | runtime |
| `data/bewijs/netbeheerders.json` | `scripts/rapport/engine.mjs:69` | runtime |
| `data/bewijs/projecten-geo.json` | `scripts/rapport/engine.mjs:70` | runtime |
| `data/bewijs/vestigingen.json` | `scripts/rapport/engine.mjs:71` | runtime |
| `data/bewijs/bedrijfstakken.json` | `scripts/rapport/engine.mjs:72` | runtime |
| `data/geo/bestuurlijke-gebieden.json` | `scripts/rapport/engine.mjs:73` | runtime |
| `scripts/projecten.json` | `scripts/rapport/engine.mjs:74` | runtime |
| `data/prijzen/prijsstaffels.json` | `scripts/rapport/financieel.mjs:70` | runtime |
| `data/wetgeving/verplichtingen.json` | `scripts/rapport/wetgeving.mjs:58` | runtime |
| `data/subsidies/regelingen.json` | `scripts/rapport/subsidieregelingen.mjs:66` | runtime |
| `data/netbeheerders/transportvormen.json` | `scripts/rapport/netbeheerder-intelligence.mjs:51` | runtime |
| `data/initiatieven/initiatieven.json` | `scripts/rapport/initiatieven.mjs:72` | runtime |
| `data/gebiedsprofielen` | `scripts/rapport/gebiedsprofielen/opslag.mjs:40` | runtime, en schrijfdoel |
| `scripts/rapport/fonts/space-grotesk-latin-400.woff2` | `scripts/rapport/render.mjs:55` | runtime |
| `scripts/rapport/fonts/space-grotesk-latin-700.woff2` | `scripts/rapport/render.mjs:56` | runtime |
| `scripts/rapport/fonts/space-grotesk-latin-ext-400.woff2` | `scripts/rapport/render.mjs:57` | runtime |
| `scripts/rapport/fonts/space-grotesk-latin-ext-700.woff2` | `scripts/rapport/render.mjs:58` | runtime |
| `data/bewijs/bedrijventerreinen.json` | `scripts/rapport/gebiedsprofielen/bronmeting.mjs:475` | **niet gemeten** |

Alle negentien bestaan op schijf en zijn git-getrackt; `git check-ignore` antwoordt voor geen van
hen met exitcode 0.

**BOOT of RUNTIME is gemeten, niet beredeneerd.** Methode: in een drie-broers-wegwerpboom is elk
pad één keer weggehaald en is de dienst gestart. Eén keer viel de start om:

```
Error: ENOENT: no such file or directory, open '<boom>/data/voorbeeld/portefeuille-voorbeeld.csv'
    at readFileSync (node:fs:440:20)
    at file://<boom>/scripts/rapport/cli.mjs:80:25
    at ModuleJob.run (node:internal/modules/esm/module_job:430:25)
```

De zeventien andere lezingen gebeuren na `listen()`. Een insluitlijst van alleen
`api/** + scripts/**` valt dus al om voordat de dienst een poort opent — en dat is scherper dan
"dan werken sommige rapportages niet".

**De laatste regel is eerlijk gemarkeerd.** `data/bewijs/bedrijventerreinen.json` wordt in de
sluiting op twee plaatsen *genoemd* — `bronmeting.mjs:475` als `endpoint` van een brondescriptor en
`entiteiten.mjs:292` in een foutmelding — maar er is in deze sessie **geen lezing van dat bestand
gemeten**. Het staat toch in de lijst, omdat een te smalle lijst bij de volgende herbouw breekt en
een te brede alleen 735.134 B kost.

## 5 · Installeren en starten

```
installeren :  npm ci --prefix api
starten     :  node api/server.js      (gelijkwaardig: npm start --prefix api)
```

`api/package.json` draagt het juiste `"start": "node server.js"`; beide werkdirectories zijn
gemeten. De poort leidt de dependency-eis uit de **code** af: elke niet-relatieve, niet-`node:`
import van de ingang moet in `api/package.json` → `dependencies` staan. Vandaag is dat er precies
één, `express`.

**NIET GEMETEN: `npm ci --prefix api` zelf.** Die stap vraagt de npm-registry en externe verzoeken
zijn in deze ronde niet toegestaan. Alle bootmetingen hierboven zijn gedaan met een bestaande
`api/node_modules`, wat het resultaat van die install nabootst maar niet bewijst dat de install
slaagt. De regel hierboven is dus een **voorschrift** en geen meting.

## 6 · Schrijfdoelen — wat een vluchtig bestandssysteem niet mag dragen

| pad | vindplaats | override |
| --- | --- | --- |
| `.rapporten` | `api/rapport/opslag.js:66` | `RAPPORT_OPSLAG` |
| `.sync` | `scripts/rapport/capaciteit/voorraad.mjs:44` | de `werkmap`-parameter |
| `data/gebiedsprofielen` | `scripts/rapport/gebiedsprofielen/opslag.mjs:40,83` | `STANDAARDMAP` |

De eerste twee staan in `.gitignore` en horen daar: `.rapporten` kan een adres van een pand dragen,
en bij een woonadres is dat een persoonsgegeven. De derde is getrackt en dat is met opzet — het
zijn vooraf berekende profielen die ook leesbron zijn.

De poort toetst dat elk schrijfdoel dat hier wordt genoemd, **letterlijk in de commentaarvrije bron
van de sluiting staat**. Een contract dat een schrijfdoel noemt dat de code niet kent, wordt rood;
dat is de enige manier om te voorkomen dat dit bestand iets anders belooft dan de code doet.

## 7 · Het machineleesbare contract

Dit is het enige blok dat de poort leest. De tekst erboven is toelichting.

<!-- BOUWCONTRACT-BEGIN -->
```json
{
  "root": ".",
  "ingang": "api/server.js",
  "installeren": "npm ci --prefix api",
  "starten": "node api/server.js",
  "insluiten": [
    "api/",
    "scripts/",
    "data/bedrijventerreinen/ibis-kenmerken.json",
    "data/bewijs/bedrijfstakken.json",
    "data/bewijs/bedrijventerreinen.json",
    "data/bewijs/netbeheerders.json",
    "data/bewijs/projecten-geo.json",
    "data/bewijs/vestigingen.json",
    "data/gebiedsprofielen/",
    "data/geo/bestuurlijke-gebieden.json",
    "data/geo/bron.json",
    "data/geo/gemeenten.json",
    "data/initiatieven/initiatieven.json",
    "data/netbeheerders/transportvormen.json",
    "data/prijzen/prijsstaffels.json",
    "data/seo/publicatiebesluit.json",
    "data/subsidies/regelingen.json",
    "data/voorbeeld/corporatiebezit-voorbeeld.csv",
    "data/voorbeeld/portefeuille-voorbeeld.csv",
    "data/wetgeving/verplichtingen.json"
  ],
  "bootkritiek": [
    "data/voorbeeld/corporatiebezit-voorbeeld.csv",
    "data/voorbeeld/portefeuille-voorbeeld.csv"
  ],
  "schrijfdoelen": [
    ".rapporten",
    ".sync",
    "data/gebiedsprofielen"
  ],
  "niet_gemeten": [
    "npm ci --prefix api in een verse boom — vraagt de npm-registry",
    "de rootDirectory en de uitgerolde SHA van de draaiende dienst — buiten deze repository",
    "of data/bewijs/bedrijventerreinen.json op verzoektijd werkelijk wordt gelezen"
  ]
}
```
<!-- BOUWCONTRACT-EINDE -->

## 8 · Wat is af, en wat ontbreekt nog van buiten

**AF, en lokaal te draaien:**

- de root- en materiaalkeuze staat als bestand in de repository, niet als instelling in een dienst;
- `scripts/release/apibouwpoort.mjs` legt het contract op de code: de sluiting en de datapaden
  worden uit `api/server.js` afgeleid, een nieuwe import of een nieuw datapad buiten de lijst wordt
  rood, en een lijst die "alles" zegt of dode regels draagt wordt geweigerd;
- `scripts/release/test/apibouwpoort.test.mjs` houdt het faalscenario vast, inclusief de
  wegwerpboom met alleen `api/**`.

**ONTBREEKT, en is een handeling buiten deze repository.** Het activeren van deze configuratie bij
de hostingpartij. Concreet, en in deze volgorde:

1. de **`rootDirectory` van de dienst** moet de repowortel zijn (leeg, niet `api`);
2. het **buildcommando** moet `npm ci --prefix api` zijn;
3. het **startcommando** moet `node api/server.js` zijn;
4. de dienst moet een **repoTrigger** hebben, anders herbouwt zij nooit en zegt een antwoordende
   `/health` niets over of de huidige code bouwt.

**Geen van die vier waarden is in deze sessie gemeten** — zij staan bij de hostingpartij en niet in
deze repository. Zodra de werkelijke waarden bekend zijn, horen zij bij de andere servicegegevens in
`intelligence/docs/PRODUCTIE.md` te staan; dit bestand legt de **vereiste** waarde vast, niet de
huidige.

## 9 · De wortelconfiguratie bouwt deze dienst niet, en dat blijft zo

`railpack.json` in de wortel heeft `provider: "staticfile"` en sluit `api`, `api/**`, `data`,
`data/**`, `scripts` en `scripts/**` expliciet uit. Dat is **juist** voor die dienst: zij serveert
de statische site, en `scripts/publiek-artefact.mjs:264-282` eist dat haar `exclude` exact gelijk is
aan de publieke allowlist.

De API-dienst kan dus nooit door die configuratie worden gebouwd. De poort raakt `railpack.json`
niet aan; zij leest hem en meldt in één regel hoeveel insluitregels hij uitsluit.

**Een `api/railpack.json` is met opzet NIET aangemaakt.** Railpack leest zijn configuratie op de
service-root, dus een bestand in `api/` wordt alleen gelezen wanneer de root `api` is — en dat is
precies de root die volgens §2 niet kan. Zo'n bestand zou een tweede, zwakkere bouwconfiguratie
naast de bestaande zijn die in de enige werkende opstelling nooit wordt gelezen. Of railpack een
configuratiepad buiten de service-root ondersteunt, is **niet gemeten**: dat staat in externe
documentatie. Dat is de enige onzekerheid die deze keuze kan omdraaien, en zij hoort bij de eigenaar
van de wortelconfiguratie.
