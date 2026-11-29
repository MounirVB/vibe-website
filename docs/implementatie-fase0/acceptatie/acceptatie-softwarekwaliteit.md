# Acceptatie — softwarekwaliteit

Onafhankelijke review van `impl/fase0-20261129` op **34fe45f** (zes commits boven `origin/main`).
Perspectief: softwarekwaliteit. Doel: de implementatie laten falen.

Alles hieronder is in deze sessie zelf gedraaid. Metingen die ik niet heb gedaan staan als
**NIET GEMETEN** met de reden erbij. De werkboom is niet gewijzigd (`git status --porcelain` geeft
alleen deze nieuwe map). Mutatieproeven staan in een kopie:
`/private/tmp/claude-501/-Users-mounirvanbinsbergen/b00e6044-13ed-4c57-b727-b808ca20e5c5/scratchpad/kopie`,
na elke proef teruggezet met `rsync -a --delete` en opnieuw gelijk bevonden aan de werkboom.

## Wat goed is (vijf regels)

1. De keten is **byte-reproduceerbaar**: na een volledige `npm run seo:bouw` in de kopie geeft
   `diff -rq` tegen de werkboom nul verschillen — de gecommitte HTML is precies wat de generator maakt.
2. `npm run seo:vijandig` = **PASS (20/20)**, `npm run test:seo` = **20/20**, `cd api && npm test` =
   **24 PASS, 0 FAIL**, `npm run seo:poort` = **PASS (18 poorten)**. Alle vier zelf gedraaid.
3. `node scripts/seo/qa-host.mjs` reproduceert de apexbevinding **exact** zoals gedocumenteerd
   (Chrome 131/120 → 403, Firefox 124/130 → 400, Googlebot/Bingbot → 301, pad én query behouden).
4. Poort 18's getallen zijn correct afgeleid: een onafhankelijke herbouw van `skelet()` geeft
   **92 titelskeletten / 88 H1-skeletten / grootste groep 339 en 343** — gelijk aan de poort.
5. De projectclaim-herleiding (`gemeentenMetProject`, `projectenVanProvincie`) is op zichzelf juist:
   `/regios` noemt nu 16 projecten in 11 gemeenten in plaats van 337 gemeenten.

---

# BLOKKEREND

## BL-1 · Het nieuwe aanvraagformulier meldt succes terwijl het platform de lead weigert

**Bestand** `scripts/seo/lib/sjabloon.mjs:1161-1171` (gegenereerd in `energieadvies.html:~520`).

`contact.html:230-234` draagt het contract letterlijk, mét de reden:

> *"succes is NIET 'HTTP 200'. Alleen een door het platform duurzaam opgeslagen lead telt:
> ok === true én een leadId. Zonder die controle kan een aanvraag verdwijnen terwijl de bezoeker
> een bevestiging leest."* — en `contact.html:278`:
> `if (!res.r.ok || !res.j || res.j.ok !== true || !res.j.leadId) throw new Error('niet bevestigd');`

Het nieuwe formulier laat die controle weg. Het gooit alleen op een niet-2xx status, negeert de body
(`r.json().catch(() => ({}))` en de volgende `then` neemt geen argument aan), verbergt het formulier
(`form.hidden = true`, dus de ingetypte tekst is weg) en duwt `vibe_lead` naar de dataLayer.

De hergebruiksmatrix zegt *"het nieuwe formulier gebruikt hetzelfde contract"*. De **request**-vorm
is gelijk; de **succes**-vorm niet.

Dat 200 ≠ opgeslagen is in deze repo geen hypothese: de eigen brochure-API heeft er twee tests voor,
die ik heb gedraaid — `PASS honeypot -> 200 zonder mail` en
`PASS Resend-fout -> 502 mail_failed (geen vals succes)`.

**Reproductie**

```
node /private/tmp/.../scratchpad/harnas-formulier.mjs
```
(het harnas voert het scriptblok uit `energieadvies.html` letterlijk uit, met een gestubde `fetch`
die HTTP 200 + `{ok:false, error:"validatie: e-mail geweigerd"}` teruggeeft)

```
server antwoordde: HTTP 200 met body {ok:false, error:"validatie: e-mail geweigerd"}
statusmelding       : "Dank u wel. Uw aanvraag is ontvangen; u hoort binnen twee werkdagen van ons."
statusklasse        : ct-status ct-status--goed
formulier verborgen : true
dataLayer           : [{"event":"vibe_lead","lead_type":"contact",...}]
```

**Gevolg** Elke geweigerde, ontdubbelde of gelimiteerde inzending verdwijnt stil, de bezoeker leest
een bevestiging en kan niet opnieuw proberen, en GA4 telt een conversie die niet bestaat. Dit is de
conversiebestemming van alle 698 nieuwe knoppen.

**Wat er moet gebeuren** De controle van `contact.html` overnemen (`ok === true && leadId`), bij
falen de foutmelding tonen en het formulier **niet** verbergen, en `vibe_lead` pas duwen na
bevestiging. Plus een regressietest in `scripts/seo/test/` die het 200-met-`{ok:false}`-pad dekt;
poort 13 toetst nu alleen dat de endpointstring op de pagina staat.

## BL-2 · De nieuwe hoofdclaim op /regios hangt de lijst achter het verkeerde getal

**Bestand** `scripts/seo/genereer.mjs:417-423`, uitkomst in `regios.html` (`direct_antwoord`).

Gegenereerde tekst, gemeten in de gecommitte HTML:

> "Er zijn 16 opgeleverde projecten in 11 gemeenten, verdeeld over **4 provincies: Hengelo, Arnhem,
> Duiven, Nijmegen, Renkum, Rheden, Alkmaar, Amsterdam, Medemblik, Purmerend, Tilburg**."

Achter "4 provincies:" staan elf **gemeente**namen. Dat is dezelfde fout die commit `c350216` zegt
te hebben verwijderd — het commitbericht noemt als defect: *"noemde achter die gemeentetelling een
lijst PROVINCIEnamen"* — nu in spiegelvorm, in het blok dat juist bedoeld is om geciteerd te worden.
ADR-002's eigen norm ("de opsomming hoort bij de telling ervoor") wordt hier geschonden.

Poort 17 ziet het niet, want hij eist `in <getal> <drager>:` aaneengesloten; hier staat
"verdeeld over 4 provincies:".

**Reproductie**

```
node -e "…regios.html → tekst…"     # geeft de zin hierboven
npm run seo:poort | grep '^17 '
17 Samengestelde claims ... PASS   4 samengestelde claim(s) getoetst op 431 pagina's · 0 bevindingen
```

De vier getoetste claims zijn de vier provinciepagina's met werk. De wortelclaim en de acht
provinciepagina's zonder werk zitten niet in die vier.

**Bewijs dat de poort hier blind is** — in de kopie "4" vervangen door "40" (Nederland heeft 12
provincies):

```
# kopie: genereer.mjs regel 420 -> `40 provincies: `
node scripts/seo/genereer.mjs && node scripts/seo/audit.mjs | grep -E '^1[078] |EINDOORDEEL'
10 Ongedekte en verboden claims  PASS
17 Samengestelde claims          PASS   4 samengestelde claim(s) getoetst · 0 bevindingen
EINDOORDEEL POORT = PASS
```

**Wat er moet gebeuren** De zin herschrijven zodat de opsomming direct achter het getal staat waar
ze bij hoort ("…in 11 gemeenten: A, B, C — verdeeld over 4 provincies"), en poort 17 niet laten
afhangen van het woordje `in`.

---

# HOOG

## H-1 · De energiescan-belofte staat nog op de bestemming; CONV-03 heet gereed

`data/inhoud/oplossing/energieadvies.json` → `.acties[0].label` en `.conversie.primair.label` =
**"Vraag een energiescan aan"**, en `.titel` = "Energieadvies en energiescan bedrijven".

`requirements-status.md:19` meldt `CONV-03` als gereed met bewijs *"**0** resterende
energiescan-beloftes op 698 knoppen"*. Dat is waar voor de 349 regiopagina's en onwaar voor de
pagina waar die 698 knoppen nu naartoe wijzen.

```
grep -rli "energiescan" --include="*.html" .        -> energieadvies.html  (1 bestand)
grep -o -i "energiescan" energieadvies.html | wc -l -> 19
grep -o '<title>[^<]*</title>' energieadvies.html   -> Energieadvies en energiescan bedrijven | Vibe Energy
```

De knop staat in de hero: `class="ve-btn ve-btn--primair ve-btn--lg" href="/contact">Vraag een
energiescan aan` — alle drie de gemeten fouten tegelijk (label belooft een product dat volgens deze
branch niet bestaat, bestemming is het generieke formulier, en het is een pad **weg** van het
nieuwe formulier op diezelfde pagina). Poort 13 toetst geen enkel CTA-label.

**Wat er moet gebeuren** Of het label en de titel aanpassen, of `CONV-03` terugzetten naar "in
ontwikkeling". Daarnaast: poort 13 uitbreiden met een labelcontrole (het verboden woord staat al in
poort 10's vocabulaire-aanpak) en het dode `.conversie`-blok uit het inhoudsbestand halen — de
nationale generator geeft sinds `f0caf5a` de voorkeur aan `aanvraagformulier`, dus die data is
ongebruikt én onjuist.

## H-2 · Poort 17 blokkeert een JUISTE claim zodra een project in een gemeente met " en " landt

**Bestand** `scripts/seo/audit.mjs:1124` — `m[5].split(/,\s*|\s+en\s+/)`.

Tien Nederlandse gemeenten hebben " en " in hun naam (Aa en Hunze, Berg en Dal, Dijk en Waard,
Gilze en Rijen, Kaag en Braassem, Mook en Middelaar, Peel en Maas, Son en Breugel,
West Maas en Waal, en *Nuenen, Gerwen en Nederwetten* — die splitst in **drie**). De opsomming in
de provinciezin komt uit `projectGemeenten`, dus de eerstvolgende oplevering in zo'n gemeente zet de
keten rood met een onjuiste diagnose.

**Reproductie** (kopie: één project onder gemeentecode 1945 = Berg en Dal, Gelderland)

```
node -e "…projecten-geo.json: per_gemeente['1945'] = [kopie van een bestaand project]…"
node scripts/seo/genereer.mjs && node scripts/seo/audit.mjs
```

Gegenereerde, **correcte** zin: "…11 projecten opgeleverd, in 6 gemeenten: Arnhem, Duiven, Nijmegen,
Renkum, Rheden, Berg en Dal."

```
17 Samengestelde claims   FAIL   4 claim(s) getoetst · 1 bevindingen
 · regios/gelderland: zegt '6 gemeenten' maar somt 7 namen op [NIEUW — blokkeert]
EINDOORDEEL POORT = FAIL (1 verplichte poorten)
```

Twee verdere valse alarmen op hetzelfde patroon, gemeten op het exacte regexpatroon uit
`audit.mjs:1100-1103`:

| zin | uitkomst |
|---|---|
| `in 2 gemeenten: Bergen (L.), Venlo.` | FOUT GEMELD — `([^.]{1,4000}?)\.` stopt bij de punt in "(L.)", 1 lid tegen 2 |
| `in 3 gemeenten: Venlo; Weert; Roermond.` | FOUT GEMELD — puntkomma is geen scheidingsteken, 1 lid tegen 3 |

ADR-003 schrijft zelf dat een poort die bestaande, juiste pagina's afkeurt wordt uitgezet. Dit is
precies die situatie, met een trigger die het bedrijf nastreeft: een nieuw project.

**Wat er moet gebeuren** De opsomming niet uit proza terugsplitsen. De generator weet de leden al;
zet ze als machineleesbaar gegeven op de pagina (`data-leden="6"` of een `<li>` per lid) en laat de
poort dat tellen. Als tussenoplossing: splitsen op `,` en `;` en alleen op ` en ` wanneer het laatste
lid geen bekende gemeentenaam is.

## H-3 · Poort 17 is ontwijkbaar, verliest zijn dekking stil, en toetst consistentie in plaats van waarheid

Twaalf formuleringen tegen het exacte patroon gedraaid. **Acht** ontwijken het volledig:

| formulering | poort 17 |
|---|---|
| `In 56 gemeenten staat werk van Vibe Energy: A, B, C. Opgeleverd: 1 project.` (omgekeerde orde) | GEEN MATCH |
| `…1 project opgeleverd, o.a. in 56 gemeenten: A, B, C.` (punt in "o.a." breekt `[^.]{0,80}?`) | GEEN MATCH |
| `…in 56 gemeenten — A, B, C.` (em-dash in plaats van dubbele punt) | GEEN MATCH |
| `…in zesenvijftig gemeenten: A, B.` (getal in woorden) | GEEN MATCH |
| `Wij hebben 16 referenties in 337 gemeenten: A, B, C.` (ander zelfstandig naamwoord) | GEEN MATCH |
| tussenruimte > 80 tekens | GEEN MATCH |
| de huidige `/regios`-zin | GEEN MATCH |
| diezelfde zin met "40 provincies" | GEEN MATCH |

Erger is dat de dekking **stil** naar nul kan: één redactionele wijziging in de generator (dubbele
punt → em-dash) in de kopie:

```
17 Samengestelde claims  PASS   0 samengestelde claim(s) getoetst op 431 pagina's · 0 bevindingen
### 17 — PASS met opmerkingen
  [advies] geen enkele samengestelde claim matchte het patroon — controleer of het patroon …
EINDOORDEEL POORT = PASS
```

De poort meldt het als **advies** en laat de release door. Daarmee is "een gebroken patroon is niet
te onderscheiden van een schone site" — de reden die in de code staat voor dat advies — niet
opgelost maar alleen opgeschreven.

Ten slotte toetst poort 17 alleen interne consistentie, nooit de bron:
`In Gelderland heeft Vibe Energy 900 projecten opgeleverd, in 3 gemeenten: Arnhem, Duiven, Rheden.`
→ **POORT 17 LAAT DOOR** (3 leden = 3, en 3 ≤ 900). Het getal wordt nergens tegen
`projecten-geo.json` gehouden.

**Wat er moet gebeuren** `getoetst === 0` (of een daling ten opzichte van de vastgelegde stand van
4) moet **blokkeren**, niet adviseren — dat is de ratel die hier hoort. En de claim hoort niet uit
proza te worden teruggelezen: zet de telling als attribuut naast de lijst en vergelijk met de bron.

## H-4 · De ratel van poort 18 geeft vals alarm bij groei en is te ontwijken met één woord

De getallen 339/343 zijn correct gemeten (onafhankelijk gereproduceerd), maar de maat is
**de grootste groep, zonder marge**. Twee gevolgen, beide gemeten.

**(a) Vals alarm bij een legitieme paginatoevoeging.** `publicatiebesluit.json` zegt zelf dat
vrijgave "later een regel in dit bestand is en geen herbouw". Eén regel toegevoegd voor
`regios/fryslan/schiermonnikoog` (bewijsscore 2, de enige PENDING gemeente die het bewijsmodel al
toereikend noemt) en de keten gedraaid:

```
18 Sjabloonuniciteit  FAIL  … grootste groep 340 (titel) en 344 (H1) · ratel 339/343
 · 340 pagina's delen het titelskelet 'zakelijke energie in «plaats» | vibe energy' (ratel 339) [NIEUW — blokkeert]
 · 344 pagina's delen het H1-skelet 'energie-infrastructuur voor bedrijven in «plaats»' (ratel 343) [NIEUW — blokkeert]
KETEN GESTOPT bij audit.
```

De duplicaatgraad veranderde van 339/431 naar 340/432 — de pagina is niet méér sjabloonmatig dan de
339 ervoor. Poort 3 vuurde in dit geval óók (geen bedrijfstakprofiel), dus deze ene gemeente is
vandaag niet publiceerbaar; de ratel blokkeert echter **elke** toekomstige gemeentepagina, en dat is
de normale groeirichting van deze site (4.104 `gemeente-familie`-routes staan op PENDING).
Opvallend: het eigen vijandige scenario 20 doet exact dezelfde handeling om te bewijzen dat de poort
werkt. Poort 18 kan "één legitieme pagina erbij" en "een doorwaypagina erbij" niet onderscheiden.

**(b) Ontwijkbaar met één woord.** In de kopie het woord "de gemeente" aan het gemeentetitel-sjabloon
toegevoegd (`genereer.mjs:1114`) — zelfde sjabloon, zelfde duplicaatgraad:

```
18 Sjabloonuniciteit  PASS  93 titelskeletten … grootste groep 328 (titel) en 343 (H1) · ratel 339/343
```

De grootste groep zakt van 339 naar 328 omdat 328 pagina's naar een *nieuw* skelet verhuizen. Omdat
alleen de grootste groep wordt vergeleken, blijft een nieuwe, volledig gesjabloneerde familie tot
339 pagina's onzichtbaar.

Daar komt bij dat acht gemeentepagina's al buiten de maat vallen door hun naamvorm: `skelet()`
vervangt alleen namen van ≥ 4 tekens, dus Urk, Ede, Epe en Oss houden hun naam in het skelet, en
's-Hertogenbosch, Hengelo (Overijssel), Den Haag ('s-Gravenhage) en "gemeente Groningen/Utrecht"
vormen eigen groepjes. Gemeten met een getrouwe herbouw van `skelet()`.

**Wat er moet gebeuren** Meet een **aandeel** (grootste groep ÷ aantal pagina's, of het aantal
pagina's per skelet boven een drempel) in plaats van een absoluut maximum, en ratel op het aandeel.
Dan blokkeert een nieuwe doorwayfamilie en niet de volgende gemeente.

## H-5 · De privacyregressietest is te omzeilen met een andere spelling

**Bestand** `scripts/seo/test/meting-privacy.test.mjs:62-74` — de test telt letterlijk
`location.href` en `veiligPad(location.href)`.

In de kopie twee velden aan de payload van `duw()` toegevoegd:

```js
volledige_url: document.URL,
zoekstring: location.search,
```

```
npm run test:seo
✔ PRIVACY: geen veldwaarde in de meetlaag
✔ PRIVACY: location.href gaat alleen door veiligPad
✔ PRIVACY: de referrer gaat alleen als host mee
ℹ pass 20   ℹ fail 0
```

De volledige URL met iedere queryparameter gaat dan naar de dataLayer en de poort die daar expliciet
voor bestaat meldt groen. Hetzelfde geldt voor `.value`: de test telt die ene spelling, niet
`getAttribute('value')`.

**Wat er moet gebeuren** Toets de **uitvoer**, niet de broncode: voer het meetblok uit in een
gestubde omgeving (zoals het harnas bij BL-1), vang de `dataLayer.push` op en eis dat geen enkel
veld de querystring, een adres of een e-mailpatroon bevat. Een allowlist van toegestane payloadvelden
is sterker dan een blocklist van spellingen.

## H-6 · De nieuwe toetsen staan in geen enkele CI-werkstroom

```
grep -rn "run: n\(pm\|ode\)" .github/workflows/ | sort -u
```

levert vijftien stappen op; `test:seo`, de API-tests en `qa-host.mjs` staan er **niet** bij. De
stappen `test:eenheid`, `test:integratie`, `test:adversarieel` en `poort` draaien met
`working-directory: intelligence` en raken `scripts/seo/test/` niet.

Daarmee draaien de veertien adresmatch-tests en de vijf privacytests — het enige bewijs onder
`DATA-06` en `MEAS-03` — alleen wanneer een mens het commando typt. `grep -rn "test:seo" .github/`
geeft nul treffers.

Bijkomend: de triggers zijn `pull_request: [main]` en `push: feat/** fix/** seo/**`. De branchnaam
**`impl/fase0-20261129` valt buiten de push-triggers**, dus een push van deze branch draait niets;
pas een PR naar main doet dat.

**Wat er moet gebeuren** `npm run test:seo` en `cd api && npm ci && npm test` als stappen in
`poort.yml`, en `impl/**` aan de push-trigger toevoegen (of de branchnaamconventie volgen).

## H-7 · De conversiepropositietabel bestaat twee keer; de drift is ongedekt

`scripts/seo/lib/conversiepropositie.mjs` heet "één tabel, één plek". De tabel die in de browser
werkelijk bepaalt welk `lead_type` wordt verstuurd staat echter hardgecodeerd in het inline script
van `scripts/seo/lib/sjabloon.mjs:1095-1100` ("Spiegelt …"). Poort 13 leest alleen de eerste.

**Reproductie** (kopie: `lead_type: 'netcongestie'` → `'brochure'` in de lib)

```
inline tabel in energieadvies.html zegt lead_type = netcongestie
bron conversiepropositie.mjs zegt lead_type = brochure
13 Conversiepaden  PASS   … 4 proposities
EINDOORDEEL POORT = PASS
```

De bron wijzigt, de live-waarde niet, en de poort ziet het niet. Dat is exact de klasse fout die
`c350216` elders repareerde (twee verzamelingen die vandaag toevallig samenvallen).

**Wat er moet gebeuren** Het inline script uit de tabel **genereren** (JSON injecteren in plaats van
hertypen), of poort 13 de inline tabel uit de gegenereerde HTML laten parsen en vergelijken.

## H-8 · adresmatch: een ontbrekende gemeentenaam schakelt de plaatscontrole volledig uit

**Bestand** `scripts/seo/lib/adresmatch.mjs:99-104`. De derde tak is
`gevraagdePlaats.includes(gemeente)`. Is `gemeentenaam` leeg of afwezig, dan is `gemeente === ''` en
`includes('')` is **altijd waar** — de plaatscontrole valt weg. De filter op regel 82 eist alleen een
`gemeentecode`, dus deze responsvorm komt tot hier.

```
node /private/tmp/.../scratchpad/adres-probe.mjs
--- 2 · gemeentenaam ONTBREEKT of is leeg in de respons ---
EXACT   gemeentenaam leeg, verkeerde plaats
   treffer: {"g":"","n":"Hazenweg 61, 2665CZ Bleiswijk"}  | waarom: één passende treffer in gemeente
EXACT   gemeentenaam ontbreekt volledig
   treffer: {"n":"Hazenweg 61, 2665CZ Bleiswijk"}  | waarom: één passende treffer in gemeente undefined
```

Vraag: Amsterdam. Antwoord: EXACT op een adres in Bleiswijk, met "in gemeente undefined" als
toelichting. Dat is letterlijk het gemeten defect waarvoor de module is gebouwd, via een andere
ingang: de module vertrouwt een veld dat ze niet verifieert.

De EINDREGEL-test (`adresmatch.test.mjs:156-174`) dekt deze vorm niet, omdat de `doc()`-helper
`gemeentenaam` altijd zet. Eén extra geval in diezelfde lijst — `doc('Hazenweg 61, 2665CZ Bleiswijk',
'1621', undefined)` — laat de test vallen.

Zelfde klasse, ook gemeten: `plaats: null` of `plaats: undefined` zonder straat geeft **EXACT** op
willekeurig welke treffer met een gemeentecode, zonder enige controle.

**Wat er moet gebeuren** `d.gemeentenaam` verplicht stellen in de filter op regel 82 (geen naam =
onbruikbare treffer), de `includes('')`-tak schrappen, en bij een lege vraag `GEEN` teruggeven in
plaats van EXACT. In `haal-geo.mjs` kan dit vandaag alleen via het hintpad optreden
(bij `type:woonplaats` filtert `exacteNaam()` er al voor), maar de module is uitdrukkelijk bedoeld
voor de Report Engine, waar één verkeerde pandmatch één onjuist klantrapport is.

---

# MIDDEN

## M-1 · adresmatch wijst een juiste gemeentevraag af (straatfallback)

`adresmatch.mjs:87`: zonder `straat` wordt `gevraagdeStraat` de **plaats**, en regel 109 eist dan dat
die plaatsnaam in de `weergavenaam` staat. Voor een vraag op gemeenteniveau — wat de JSDoc op regel
72 expliciet toestaat ("de gevraagde plaats **of gemeente**") — is dat onjuist zodra de kern anders
heet dan de gemeente:

```
GEEN   Lansingerland (kern Bleiswijk)   waarom: … geen enkele past bij de vraag
GEEN   Súdwest-Fryslân (kern Sneek)     waarom: … geen enkele past bij de vraag
```

Beide treffers hebben de **juiste** `gemeentenaam`. Ruim honderd Nederlandse gemeenten hebben een
naam die geen kernnaam is. Geen van de veertien tests dekt een gemeentevraag zonder straat.
In `haal-geo.mjs` kan dit vandaag niet vuren (het woonplaatspad geeft altijd een plaats mee en
filtert zelf); het is een defect in de gepubliceerde interface.

## M-2 · Postcodecijfers tellen als huisnummer, en de straatcontrole is een substringtest

```
huisnummers("Hazenweg 61, 2665CZ Bleiswijk") = ["61","2665"]
EXACT  gevraagd nr 2665 (= de postcode)
EXACT  gevraagd "Kerkstraat", treffer "Oude Kerkstraat 1, 6811AA Arnhem"
```

`adresmatch.mjs:51` matcht ook de vier postcodecijfers, en regel 109 is `naam.includes(straat)`.
Huisnummers tussen 1000 en 9999 bestaan; "Kerkstraat" en "Oude Kerkstraat" zijn twee straten, vaak in
dezelfde gemeente. Beide gevallen geven **EXACT** op het verkeerde pand, stil. Voor de gemeentevraag
onschadelijk, voor een pandrapport niet — en dat is de aangekondigde tweede afnemer.

**Wat er moet gebeuren** Het huisnummer uit het gestructureerde veld halen (PDOK levert `huisnummer`
apart) of de postcode eerst wegstrepen, en de straat op token-/woordgrens vergelijken in plaats van
met `includes`.

## M-3 · De meetlaag raadpleegt de bestaande toestemmingslaag niet

De hergebruiksmatrix zegt: *"Consent Mode v2 | `HERGEBRUIKT` — de meetlaag leunt erop"*.
`_consent.js:6` biedt `window.vibeConsent.on('analytics', cb)` en zet `analytics_storage` standaard
op `denied` (regel 19). In het meetblok komt `vibeConsent` **niet** voor:

```
grep -n "vibeConsent" vibe/chrome.js   -> alleen regel 529, in een commentaar
grep -n "sessionStorage" vibe/chrome.js -> 568 (getItem) en 584 (setItem), onvoorwaardelijk
```

De payload is netjes beperkt, maar `sessionStorage.setItem` gebeurt ongeacht de toestemmingsstand.
Dat is eigen opslag voor een statistiekdoel vóór toestemming, terwijl de site zelf `denied` als
uitgangspunt kiest. **NIET GEMETEN**: of de GTM-containerconfiguratie dit alsnog afvangt — daar is
geen toegang.

## M-4 · Het vijandige harnas is vastgepind op de projectdata van vandaag

`qa-vijandig.mjs:608-620` ankert op de letterlijke tekst `in 1 gemeente: Hengelo.` en regel 633-641
op `in 5 gemeenten: Arnhem, Duiven, Nijmegen, Renkum, Rheden.` In mijn proef H-2 luidt die zin
gemeten `in 6 gemeenten: … Berg en Dal.`, dus de `breek()` werpt
"de projectzin van Gelderland is niet gevonden". **Niet end-to-end gedraaid** (`qa-vijandig.mjs`
vereist een git-repo en werkt niet in mijn kopie), dus dit is een codelezing boven op een gemeten
zin. Zelfde kwetsbaarheid in scenario 20: dat heeft een **niet-gepubliceerde** gemeentenaam nodig en
wordt onuitvoerbaar zodra de laatste vijf PENDING gemeenten vrijgegeven worden.

## M-5 · Externe CTA's worden gemeten als interne paden

`vibe/chrome.js:624` — `bestemming: veiligPad(href)` geeft voor een absolute externe URL alleen het
`pathname` terug, dus een klik naar `https://www.linkedin.com/company/…` landt in de dataLayer als
`/company/…`. Attributie per cluster wordt daarmee stil vervuild in plaats van zichtbaar fout.

---

# LAAG

| # | bestand en regel | wat |
|---|---|---|
| L-1 | `audit.mjs:1163-1170` | De toelichting bij de ratel noemt "90 titelskeletten, 87 H1-skeletten, 341 pagina's", de constanten zijn 339/343 en de meting 92/88/339/343. De rechtvaardiging van een blokkerende drempel klopt niet met de drempel. |
| L-2 | `audit.mjs:1150` en `1248` | `const blokkerend = fouten.filter(f => f.includes('[NIEUW'))` is in poort 17 en 18 een no-op: alle `push`-paden dragen de markering al. Dode code die suggereert dat er een niet-blokkerende categorie bestaat. |
| L-3 | `qa-host.mjs:149-151` | Met `--staging` wordt de kop "4 · Redirectketen…" wél geprint en de inhoud niet; de uitvoer suggereert een meting die niet is gedaan. |
| L-4 | `qa-host.mjs:121` en `152` | `CLIENTS.find(([n]) => n === 'Googlebot')[1]` werpt een TypeError zodra die rij wordt omgenoemd. Een poort hoort te melden wat er ontbreekt, niet te crashen. |
| L-5 | `meting-privacy.test.mjs:43-48` | De testnaam belooft "de zes verwachte events" en toetst er vijf. |
| L-6 | `conversiepropositie.mjs:87` | Vier van de ~20 paginasoorten zijn gedekt; `PROPOSITIES` werpt bij een onbekende soort (regel 103) — correct, maar er is geen poort die toetst dat elke paginasoort een propositie heeft. |

---

# Wat ik zelf heb gedraaid

| commando | uitkomst |
|---|---|
| `npm run seo:poort` (werkboom) | EINDOORDEEL POORT = PASS, 18 poorten; poort 17 toetst 4 claims |
| `npm run seo:bouw` (kopie) | KETEN VOLLEDIG GEDRAAID, PASS |
| `diff -rq kopie werkboom` na de bouw | nul verschillen — reproduceerbaar |
| `npm run test:seo` | 20 pass, 0 fail |
| `cd api && npm test` | 24 PASS, 0 FAIL (`npm ci` **NIET GEDRAAID** — node_modules stond er en `npm ci` zou netwerk vragen) |
| `node scripts/seo/qa-vijandig.mjs` | VIJANDIGE QA = PASS (20/20) |
| `node scripts/seo/qa-host.mjs` | EINDOORDEEL HOST = FAIL (4 bevindingen), exact zoals gedocumenteerd |
| eigen herbouw van `skelet()` | 92/88/339/343 — gelijk aan poort 18 |
| 12 formuleringen tegen het patroon van poort 17 | 8 ontwijken, 3 valse alarmen, 1 correcte treffer |
| 5 mutatieproeven in de kopie (A, B1, B4, M1–M4) | elk met de uitkomst hierboven |

**NIET GEMETEN**

- Het werkelijke gedrag van `https://dashboard.vibeenergy.nl/api/public/site/lead` — dat vraagt een
  POST naar een productie-endpoint; buiten de opdracht. De toegestane `lead_type`-waarden in
  `audit.mjs:720` zijn in deze repo dus niet verifieerbaar.
- `npm ci` in `api/` (netwerk).
- De GTM-containerconfiguratie (geen toegang), dus of de dataLayer-velden ook werkelijk naar GA4 gaan.
- Browsergedrag van het formulier en de meetlaag in een echte browser; beide zijn met een gestubde
  omgeving getoetst, niet met een DOM-implementatie.
