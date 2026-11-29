# Acceptatie — bestaande bedrijfsprocessen, geen regressies

Onafhankelijke review van `impl/fase0-20261129` (zes commits boven `origin/main` = `b72e50c`).
Perspectief: website, CRM-leadketen, offerte/rapportage, authenticatie, e-mail, klant-, project- en
financiële gegevens mogen geen nieuwe regressie vertonen.

Alles hieronder is in deze sessie zelf gedraaid of zelf gemeten. Wat niet gemeten is, staat als
**NIET GEMETEN**. Werkkopie voor de tegenvoorbeelden:
`/private/tmp/claude-501/-Users-mounirvanbinsbergen/b00e6044-13ed-4c57-b727-b808ca20e5c5/scratchpad/kopie-r1`
(rsync van de werkboom, zonder `.git`). In de werkboom zelf is niets gewijzigd behalve dit bestand.

## 0 · Wat zelf gedraaid is

| commando | uitkomst |
|---|---|
| `npm run seo:bouw` | KETEN VOLLEDIG GEDRAAID · EINDOORDEEL POORT = PASS · `git status --porcelain` daarna **leeg** (byte-idempotent) |
| `npm run seo:poort` | 18 poorten PASS, exit 0 |
| `npm run test:seo` | 20/20 PASS |
| `npm run seo:vijandig` | VIJANDIGE QA = PASS (20/20) · poortinventaris 18, alle verplicht |
| `cd api && npm ci && npm test` | 24 PASS, 0 FAIL · `git status --porcelain api/` leeg |
| `node scripts/seo/qa-host.mjs` | EINDOORDEEL HOST = FAIL (4 bevindingen) — apex 403 aan echte Chrome, 400 aan Firefox 124/130, 301 aan Googlebot. **Reproduceert de doclaim; bestaat al vóór deze branch** |
| Headless Chrome via CDP, eigen harnas (3 rondes) | zie bevinding 1, 3, 6, 10 |
| Eigen tegenvoorbeelden 4–8 tegen poort 13, 17, 18 en `adresmatch.mjs` | zie bevinding 4, 5, 7, 8 |

## 0a · Scope van de diff (gemeten)

`git diff --name-only origin/main..HEAD | awk -F/ '{print $1}' | sort | uniq -c`
→ 349 `regios/`, 11 `scripts/`, 10 `docs/`, 3 `data/`, 1 `vibe/`, plus `regios.html`,
`energieadvies.html`, `package.json`, 3 sitemaps. **380 bestanden, 5522+/2603−.**

Buiten de beoogde scope: **niets**. `api/`, `intelligence/`, `data/bewijs/`, `data/geo/`,
`data/seo/routes.json` en de 50 overige handgeschreven wortelpagina's zijn niet aangeraakt.
`energieadvies.html` is géén handwerk: het wordt uit `data/inhoud/oplossing/energieadvies.json` +
`scripts/seo/lib/sjabloon.mjs` gegenereerd (de bouw is byte-idempotent, dus bewezen).

## 1 · BLOKKEREND — het nieuwe leadformulier houdt HTTP 200 voor succes

**Bestand** `scripts/seo/lib/sjabloon.mjs` regels **1161–1171** (gegenereerd naar
`energieadvies.html` regels **519–528**).

```js
.then(function (r) {
  if (!r.ok) throw new Error('status ' + r.status);
  return r.json().catch(function () { return {}; });
})
.then(function () {            // <-- het antwoord wordt WEGGEGOOID
  form.hidden = true;
  meld('Dank u wel. Uw aanvraag is ontvangen; …', 'goed');
  window.dataLayer.push({ event: 'vibe_lead', … });
})
```

`contact.html` regel **226–234** waarschuwt hier letterlijk voor, als *bewust ongewijzigd*
overgenomen regel: *"succes is NIET 'HTTP 200'. Alleen een door het platform duurzaam opgeslagen
lead telt: `ok === true` én een `leadId`. Zonder die controle kan een aanvraag verdwijnen terwijl de
bezoeker een bevestiging leest."* `contact.html` regel 278 handhaaft dat. Het nieuwe formulier niet.

**Reproductie** (`harnas2.mjs`, headless Chrome, `window.fetch` vervangen door een antwoord
`200 {"ok":false,"error":"lead_type_niet_toegestaan"}`):

| pagina | status die de bezoeker leest | formulier | `vibe_lead` geteld |
|---|---|---|---|
| `/energieadvies` | **"Dank u wel. Uw aanvraag is ontvangen; u hoort binnen twee werkdagen van ons."** (`ct-status--goed`) | **hidden = true** | **1** |
| `/energieadvies`, `200` met **lege body** | zelfde valse bevestiging | hidden = true | 1 |
| `/contact`, exact hetzelfde antwoord | "Het versturen is niet gelukt. Mail uw vraag naar info@vibeenergy.nl…" (`ct-status--fout`) | blijft staan | **0** |

Drie gevolgen tegelijk: de lead is weg, de bezoeker kan niet opnieuw proberen (`form.hidden`), en
GA4 krijgt een conversie die niet bestaat. Dat laatste vervuilt precies de meetlaag die commit
`2c35100` zegt te repareren.

Dit raakt **het hele regiocluster**: de 698 primaire CTA's op 349 regiopagina's wijzen nu naar
`/energieadvies` in plaats van naar `/contact`. Het conversiepad is dus van *fail-closed* naar
*fail-open* verplaatst. En de kans dat het platform 200+`ok:false` teruggeeft is niet theoretisch:
`lead_type: 'netcongestie'` is in deze repo niet te verifiëren (zie bevinding 9).

**Moet gebeuren:** het succescriterium van `contact.html` regel 278 letterlijk overnemen
(`!res.r.ok || !res.j || res.j.ok !== true || !res.j.leadId` → `throw`), en `form.hidden` pas zetten
nadat het platform heeft bevestigd.

## 2 · BLOKKEREND — de misleidende CTA staat nog op de conversiebestemming zelf

**Bestand** `energieadvies.html` regel **77**:

```html
<a class="ve-btn ve-btn--primair ve-btn--lg" href="/contact">Vraag een energiescan aan…</a>
```

Dit is de eerste, primaire knop boven de vouw op `/energieadvies`. `requirements-status.md`
regel 19 meldt `CONV-03` als gereed met *"**0** resterende energiescan-beloftes op 698 knoppen"*, en
`conversiepropositie.mjs` regel 10 beschrijft het defect als *"`/energieadvies` had zelf geen
formulier maar twee knoppen met hetzelfde label"*. Eén van die twee is verwijderd, de andere niet.

**Reproductie:** `grep -n "energiescan" energieadvies.html` → regel 77 draagt het label;
`grep -rlo "energiescan" --include='*.html' .` → 1 bestand (`energieadvies.html`).

De knop leidt bovendien langs het nieuwe formulier heen naar `/contact`, dus de propositie, de
herkomstparameter en `metadata.propositie` gaan verloren.

**Moet gebeuren:** de heroknop uit `data/inhoud/oplossing/energieadvies.json` naar `#aanvraag`
laten wijzen met het propositielabel, of hem verwijderen. Daarna `CONV-03` opnieuw meten.

## 3 · BLOKKEREND — het foutbericht geeft een telefoonnummer dat nergens anders op de site staat

**Bestand** `scripts/seo/lib/sjabloon.mjs` regel **1176** → `energieadvies.html` regel **534**:
*"Mail uw vraag naar info@vibeenergy.nl of bel **+31 85 060 2600**."*

Gemeten over de hele site:

```
grep -rho 'tel:+[0-9]*' --include='*.html' .        ->  2× tel:+31850600489
grep -rho '"telephone":"[^"]*"' --include='*.html' .-> 431× "+31850600489"
grep -rl "060 2600" --include='*.html' .            ->  energieadvies.html   (alleen daar)
git grep -l "060 2600" origin/main -- '*.html'      ->  (geen treffers)
```

`contact.html` regel 284 gebruikt in hetzelfde foutbericht `+31 85 060 0489`. Of `+31 85 060 2600`
een werkend Vibe-nummer is: **NIET GEMETEN** — er is in deze sessie niet gebeld en er is geen bron
in de repo. Dat is precies het probleem: het staat in het bericht dat een bezoeker ziet op het
moment dat zijn aanvraag is mislukt, en het spreekt de enige bron op de site (431 JSON-LD-blokken)
tegen.

**Moet gebeuren:** één nummer uit één bron. Zolang `+31850600489` de organisatiebron is, hoort dat
nummer in het foutbericht; is 2600 het nieuwe salesnummer, dan hoort het óók in de JSON-LD en in een
`tel:`-link (en dan meet de nieuwe meetlaag hem ook).

## 4 · HOOG — poort 17 keurt de claim goed waarvoor hij is gebouwd

**Bestand** `scripts/seo/audit.mjs` regels **1089–1105**. Het patroon eist een **getal direct vóór**
de gedragen eenheid én een **dubbele punt direct ná** de drager:

```js
String.raw`(\d[\d.]*)\s+${GEDRAGEN.source}\b[^.]{0,80}?\bin\s+(\d[\d.]*)\s+${DRAGER.source}\s*:\s*([^.]{1,4000}?)\.`
```

**Tegenvoorbeeld 4 — de oorspronkelijke live zin, verbatim terug op `/regios`:**

```bash
cd <kopie> && node -e "…vervang de gerepareerde zin door
 'Er zijn op dit moment gerealiseerde projecten in 12 provincies en 337 gemeenten: Groningen, …, Limburg.'"
node scripts/seo/audit.mjs | grep -E "^17 |EINDOORDEEL"
```
```
17 Samengestelde claims: telling tegen opsomming  PASS  4 samengestelde claim(s) getoetst op 431 pagina's · 0 bevindingen
EINDOORDEEL POORT = PASS            exitcode 0
```

Oorzaak: "gerealiseerde projecten" draagt geen getal, dus het patroon matcht niet. De zin die
maanden live stond en de hele poort motiveert, komt er ongezien door.

**Tegenvoorbeeld 5 — dezelfde onware claim in de HUIDIGE generatorformulering:**

```bash
# 'in 11 gemeenten, verdeeld over 4 provincies:'  ->  'in 337 gemeenten, verdeeld over 12 provincies:'
node scripts/seo/audit.mjs | grep -E "^17 |EINDOORDEEL"
```
```
17 …  PASS  4 samengestelde claim(s) getoetst op 431 pagina's · 0 bevindingen
EINDOORDEEL POORT = PASS            exitcode 0
```

Oorzaak: tussen "337 gemeenten" en de dubbele punt staat ", verdeeld over 12 provincies". De
nationale zin op `/regios` ligt dus volledig buiten het bereik van poort 17 — vóór én na de
reparatie. De poort toetst in de praktijk alleen de vier provinciezinnen die de generator zelf uit
`projecten-geo.json` rekent; dat is de generator tegen zijn eigen bron.

**Moet gebeuren:** het patroon losmaken van de dubbele punt (de opsomming zoeken binnen dezelfde
zin, niet direct erna) en de telling optioneel maken, zodat `nDrager > nGedragen` ook vuurt zonder
getal vóór de gedragen eenheid. En `FIX-02` niet als gereed laten staan zolang
`qa-vijandig.mjs` alleen de twee formuleringen dekt die de generator nu toevallig produceert.

## 5 · HOOG — poort 13 meet de aanwezigheid van tekst, niet of er iets converteert

**Bestand** `scripts/seo/audit.mjs` regels **714–715**: `if (!/<form/.test(h))` en
`if (!/api\/public\/site\/lead/.test(h))`. Commit `f0caf5a` heet *"Een conversiebestemming die
werkelijk converteert"*.

**Tegenvoorbeeld 6 — verzending gesloopt, `<form>` en het endpoint blijven staan:**
```js
// vóór fetch(EINDPUNT, { … }) ingevoegd:
if (true) { meld('', ''); return; }
```
```
13 Conversiepaden  PASS  … 2 conversiebestemming(en) (contact, energieadvies) met formulier en lead-endpoint …
EINDOORDEEL POORT = PASS            exitcode 0
```

**Tegenvoorbeeld 7 — het formulier in een `<template>`, dus het rendert niet:**
```
13 Conversiepaden  PASS  … met formulier en lead-endpoint …
EINDOORDEEL POORT = PASS            exitcode 0
```

Bevinding 1 en 2 komen beide ongezien door poort 13. **Moet gebeuren:** minstens toetsen dat er een
`<form>` met een `submit`-handler bestaat die `EINDPUNT` werkelijk aanroept, en dat het
succescriterium `res.j.ok === true && res.j.leadId` in de pagina staat — dat is een grep die de
regressie in bevinding 1 wél had gezien.

## 6 · HOOG — de attributie legt niet de landingspagina vast maar de pagina van de eerste klik

**Bestand** `vibe/chrome.js` regel **566** (`attributie()`) en regel **590** (`duw()`).
`attributie()` wordt uitsluitend binnen `duw()` aangeroepen; er is geen aanroep bij paginalading.
Het commitbericht stelt: *"de landingspagina en de referrer worden **bij het eerste bezoek** in
sessionStorage vastgelegd"*. Gemeten is: bij het eerste **event**.

**Reproductie** (`harnas3`/`harnas2 F3`): landen op `/regios/drenthe/assen.html`, `sessionStorage`
leeg, dán intern doorklikken naar `/energieadvies.html`, dán het eerste veld aanraken:

```json
{"url":"/energieadvies.html",
 "referrer":"http://127.0.0.1:61768/regios/drenthe/assen.html",
 "opslag":"{\"landingspagina\":\"/energieadvies.html\",\"referrer_host\":\"127.0.0.1:61768\"}"}
```

De werkelijke landingspagina (`/regios/drenthe/assen`) en de externe referrer zijn verdwenen;
`referrer_host` is de **eigen host**. Elke sessie die op een regiopagina binnenkomt en pas op
`/energieadvies` iets aanraakt — precies het pad dat deze release bouwt — schrijft de conversie toe
aan `/energieadvies` zelf. De eigen onderbouwing van de meetlaag (*"zonder die capture is een
conversie niet aan een landingspagina of cluster toe te wijzen"*) wordt daarmee niet waargemaakt.
`MEAS-03` staat in `requirements-status.md` regel 21 als gereed.

**Moet gebeuren:** `attributie()` onvoorwaardelijk bij paginalading aanroepen (het blok draait al op
elke pagina), en `referrer_host` leeg laten wanneer de referrerhost gelijk is aan `location.host`.

## 7 · HOOG — `adresmatch` geeft stil een verkeerde gemeente terug

**Bestand** `scripts/seo/lib/adresmatch.mjs` regels **99–113**. `plaatsKlopt` accepteert een
**substring** in beide richtingen (`naam.includes(gevraagdePlaats)` en
`gevraagdePlaats.includes(gemeente)`), zonder woordgrens. De eigen testset sluit af met
*"EINDREGEL: geen enkel geval levert stil een verkeerde gemeente op"*.

**Reproductie** (`node scratchpad/tegen-adresmatch.mjs`, import van de module in de werkboom):

| vraag | treffer | uitkomst |
|---|---|---|
| plaats `Assen`, straat `Assendorperstraat`, nr `12` | `Assendorperstraat 12, 8012 CM Zwolle` (GM0193) | **EXACT · gemeente Zwolle** |
| plaats `Amsterdam`, straat `Damstraat`, nr **`1012`** | `Damstraat 5, 1012 AB Amsterdam` | **EXACT** — het huisnummer wordt door de **postcode** waargemaakt (`huisnummers(…) = ["5","1012"]`) |
| plaats `Hengelo`, straat `Kerkstraat`, nr `1` | `Kerkstraat 1, 7255 CB Hengelo` (GM1876) | **EXACT · gemeente Bronckhorst** — terwijl `plaatshints.json` zelf vastlegt dat Hengelo dubbel is |
| plaats `Ede` (zonder hint) | `Nedereindseweg 1, 3439 LC Nieuwegein` | **EXACT · Nieuwegein** |
| `Urk` / `Epe` / `Best` | straat in Eindhoven / Amsterdam / Amsterdam | **EXACT · verkeerde gemeente** |

**Eerlijk over het bereik:** in `scripts/seo/haal-geo.mjs` regel **110** staat de oude
`exacteNaam()`-filter nog vóór de nieuwe beoordeling, en die vangt het plaats-zonder-hint-pad
(dus Ede/Urk/Epe/Best kunnen via `haal-geo` nu niet optreden). Het **hint-pad** — waar het om een
pand gaat en waar de module de énige bescherming is — heeft die filter niet (`if (!hint)`). En de
module is in zijn eigen kop (regel 30–32) expliciet bedoeld voor hergebruik *"in de Report Engine,
waar één verkeerde pandmatch een onjuist klantrapport oplevert"*. Daar is dit een
klantrapportrisico, niet een bouwrisico.

**Moet gebeuren:** vergelijken op tokens met woordgrens in plaats van `includes`, de
`gevraagdePlaats.includes(gemeente)`-richting laten vallen of beperken tot een haakjesachtervoegsel
(`Hengelo (O)`), het huisnummer alleen uit het deel vóór de postcode lezen, en bij een dubbele
plaatsnaam zonder provincie `AMBIGU` teruggeven. `DATA-06` niet als gereed laten staan.

## 8 · HOOG — poort 18 ziet alleen sjablonen met een plaatsnaam of een getal in het slot

**Bestand** `scripts/seo/audit.mjs` regel **1183** (`skelet()`): genormaliseerd worden
plaats- en provincienamen uit de geodatabase, plus getallen. Niets anders.

**Tegenvoorbeeld 8 —** 21 pagina's in `sectoren/` en `toepassingen/` krijgen één titelsjabloon met
een **niet-geografisch** slot (`Vibe Energy regelt uw «sector» zonder verzwaring van de
aansluiting`). De strings blijven uniek, dus poort 12 is blind; het slot is geen plaats, dus de
normalisatie van poort 18 is ook blind:

```
12 Kannibalisatie: dubbele titels en koppen  PASS  431 unieke titels en 431 unieke H1's op 431 pagina's
18 Sjabloonuniciteit …                       PASS  92 titelskeletten en 88 H1-skeletten … grootste groep 339 … ratel 339/343
EINDOORDEEL POORT = PASS                     exitcode 0
```

Het skelettenaantal bleef **92**: de 21 nieuwe skeletten vervingen 21 oude, één op één. `SEO-03`
heet *"semantische duplicaatcontrole"*; gemeten is het een geografische. Bijkomend: de
toelichting bij poort 18 (`audit.mjs` regel 1164) noemt *90 titelskeletten, 87 H1-skeletten,
341 pagina's*, terwijl de poort zelf 92 / 88 / 339 meet en de ratel op 339/343 staat. De ratel kijkt
bovendien alleen naar de **grootste** groep (`audit.mjs` regel 1228, `MAX_TITEL_SKELETTEN = 339`):
een tweede groep van 338 identieke skeletten komt erdoor.

**Moet gebeuren:** het slot niet uit een plaatsenlijst halen maar uit de variatie zelf (bijv. de
langste gemeenschappelijke deelreeks per paar), of de ratel op de **som** van groepen > n leggen in
plaats van op het maximum. En de toelichting gelijktrekken met de gemeten getallen.

## 9 · HOOG — `CONV-10` heet gereed, maar de leadsoort is niet bereikbaar

`requirements-status.md` regel 20: *"`CONV-10` Leadsoort `netcongestie` opgelost … de soort heeft
weer een route"*.

```
grep -rho 'p=[a-z]*' --include='*.html' .  ->  361× p=gebiedsadvies   337× p=pandadvies
grep -rho 'p=netcongestie' --include='*.html' .  ->  0
```

Geen enkele gegenereerde of handgeschreven pagina linkt naar `?p=netcongestie`. De propositie
bestaat alleen in de tabel; `lead_type: 'netcongestie'` is uitsluitend bereikbaar door de URL met de
hand te typen. De voormalige ingang `netcongestie-check.html` is een `meta refresh`-stub naar
`/energieadvies` (regel 16, 21), dus de netcongestie-intentie landt nu op de algemene propositie
`contact`.

Daarbij: de bewering waarop poort 13 rust — `audit.mjs` regel 720,
`const TOEGESTAAN = new Set(['netcongestie','contact','brochure'])`, met in
`conversiepropositie.mjs` regel 41 *"Gemeten: dat zijn `netcongestie`, `contact` en `brochure`"* —
is in deze repo **NIET VERIFIEERBAAR**. Het platform staat elders; de enige in-repo aanwijzing is
`git show 1db91b0:netcongestie-check.html` regel 442 (een pagina die sindsdien is vervangen door een
stub). De poort vergelijkt een hardgecodeerde set met een tabel in hetzelfde commit: hij kan een
weigering door het platform per definitie niet zien. Samen met bevinding 1 is dat de concrete
verliesroute.

**Moet gebeuren:** of de netcongestie-propositie werkelijk aan een pagina hangen (bijv. de
`netcongestie`-oplossingspagina), of `CONV-10` terugzetten naar *in ontwikkeling*. En de toegestane
leadsoorten uit een bron halen die het platform bevestigt, niet uit een constante.

## 10 · MIDDEN — de nieuwe meetlaag telt dubbel en telt te weinig

Alle vier gemeten met het CDP-harnas op de gegenereerde pagina's.

1. **De verzendknop is zelf een `.ve-btn`** (`energieadvies.html` regel 433). Elke formulierinzending
   vuurt dus óók `vibe_cta_klik`, met `bestemming` = de pagina zelf:
   ```json
   {"event":"vibe_cta_klik","bestemming":"/energieadvies.html?van=regios/drenthe/assen&p=gebiedsadvies","label":"Vraag het advies aan"}
   ```
   De CTA-klikratio van `/energieadvies` is daarmee structureel te hoog.
2. **De dedupe werkt per eventnaam, niet per doel** (`vibe/chrome.js` regel 591:
   `naam + '|' + JSON.stringify(extra || {})`, en `tel:`/`mailto:` geven géén tweede argument). Vier
   links aangeklikt — twee verschillende telefoonnummers en twee verschillende mailadressen — leverde
   `["vibe_telefoon","vibe_mail"]`: **twee** events in plaats van vier. Het commitbericht belooft
   *"drie klikken op hetzelfde telefoonnummer één conversie"*; gemeten is *alle klikken op alle
   nummers één conversie*.
3. **De privacytests zijn statische regexen op de bronkode**, geen gedragstests
   (`meting-privacy.test.mjs` regel 1–23 zegt dat ook). Ze kunnen niet zien dat `veiligPad()`
   (`chrome.js` regel 564–576) de **waarden** van `van`, `p` en `utm_*` wél doorgeeft — `v` in
   `searchParams.forEach` is een veldwaarde die de `.value`-test per constructie mist. Dat is hier
   geen lek (het zijn eigen parameters), maar de test bewijst minder dan hij suggereert.
   (`veiligPad()` staat op `chrome.js` regel 552, de dedupe-sleutel op regel 591.)
4. De test heet *"de meetlaag duwt de **zes** verwachte events"* en controleert **vijf**
   (`meting-privacy.test.mjs` regel 45). Het zesde (`vibe_lead`) staat niet in `chrome.js`.

**Wat wél goed werkt en gemeten is:** `veiligPad()` verwijdert `email=jan@klant.nl` zowel uit een
CTA-href als uit de pagina-URL; bij `tel:` en `mailto:` gaat geen doelgegeven mee; Consent Mode v2
zet `analytics_storage: 'denied'` als default vóór enig event (`_consent.js` regel 19).

## 11 · MIDDEN — 351 URL's krijgen in één release dezelfde `lastmod`

```
hash gewijzigd  : 351   (van 432 routes in data/seo/vingerafdrukken.json)
gewijzigd-datum : 351   2026-11-10 -> 2026-11-29
git diff origin/main..HEAD -- sitemap-regios.xml | grep "^+.*lastmod" | sort | uniq -c
  350 +    <lastmod>2026-11-29</lastmod>
```

Inhoudelijk terecht — de CTA en de omliggende tekst zijn op al die pagina's veranderd. Maar
`implementatiebaseline.md` regel 60 meldt alleen *"6 van 350 regio-URL's kregen een nieuwe
lastmod"* (dat is `c350216`); dat `f0caf5a` er 350 bijzet, staat er niet. Voor de indexatieketen is
een gelijktijdige `lastmod`-sprong op 350 URL's een signaal dat benoemd hoort te zijn.

## 12 · LAAG

- **686 crawlbare parametervarianten** van `/energieadvies` (`grep -rho 'href="/energieadvies?[^"]*"'
  | sort -u | wc -l` → 686). `rel=canonical` wijst correct naar `https://www.vibeenergy.nl/energieadvies`
  en `robots` staat op `index, follow`; consolidatie hoort te werken, maar het is crawlbudget dat er
  eerder niet was.
- **Honeypot:** een gevuld `company`-veld levert nog steeds een POST naar het platform, met
  `metadata.company: "SPAMBOT"` (gemeten). Identiek aan `contact.html` regel 262–268, dus
  **geërfd gedrag, geen nieuwe regressie** — maar het betekent dat de filtering bij het platform
  ligt, en dat is hier NIET GEMETEN.
- `/energieadvies` verloor zijn link naar `/kennis` (secundaire CTA verwijderd). Poort 8
  (weespagina's) blijft PASS, dus `/kennis` houdt inkomende links.

## 13 · Wat goed is (vijf regels)

1. De keten is **byte-idempotent**: `npm run seo:bouw` laat `git status` leeg; `api/` blijft na
   `npm ci` schoon en de 24 bestaande API-tests blijven 24/24 PASS.
2. Niets buiten de beoogde scope is aangeraakt — `intelligence/`, `data/bewijs/`, `data/geo/`,
   `routes.json` en 50 van de 51 handgeschreven pagina's zijn ongewijzigd.
3. **Alle 17 oorspronkelijke vijandige scenario's staan er nog** (`comm` op de scenarionamen van
   `origin/main` vs `HEAD`: 0 weggevallen, 3 erbij); de omnummering van de proefpoort naar 99 heeft
   niets stilgezet — dat scenario meldt nog steeds GOED, en 20/20 PASS.
4. De gedelegeerde `capture`-listener **breekt de bestaande functionaliteit niet**: header en footer
   monteren, 19 navigatielinks, mobiel menu `aria-expanded false → true`, geen JS-fout, en de
   hamburger genereert geen vals `vibe_cta_klik`.
5. `qa-host.mjs` reproduceert de apexbevinding onafhankelijk (403 aan echte Chrome, 301 aan
   Googlebot) — een echt en zelf-gemeten defect, dat al vóór deze branch bestond.

## 14 · Niet gemeten

- Of het platform `lead_type: 'netcongestie'` voor merk `vibe` accepteert, en in welke vorm het
  weigert — het dashboard staat buiten deze repo; er is in deze sessie geen lead verstuurd.
- Of `+31 85 060 2600` een werkend Vibe-nummer is.
- Of de GTM-container de nieuwe `vibe_*`-events werkelijk achter `analytics_storage` houdt; de
  container staat niet in de repo.
- `npm run seo:bouw:online` (het netwerkpad met `haal-geo`) — niet gedraaid; dat zou PDOK bevragen en
  `data/geo/` herschrijven.
- Dashboard, CRM, offertegenerator, rapportages, authenticatie en financiële gegevens: niet
  benaderd. De diff raakt er geen bestand van, wat zelf de meting is.
