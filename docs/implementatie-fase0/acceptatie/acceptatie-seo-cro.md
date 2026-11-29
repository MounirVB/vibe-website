# Acceptatie SEO en CRO — impl/fase0-20261129 op 34fe45f

Onafhankelijke review van de **implementatie**, niet van het plan. Alles hieronder is in deze
sessie zelf gedraaid in `/Users/mounirvanbinsbergen/projects/vibe-wt-fase0`. Wat ik niet heb
gemeten, staat als NIET GEMETEN.

## 0. Wat ik zelf heb gedraaid

| commando | uitkomst |
|---|---|
| `npm run seo:bouw` | KETEN VOLLEDIG GEDRAAID · daarna `git status --short` leeg → de bouw is reproduceerbaar |
| `npm run seo:poort` | EINDOORDEEL POORT = PASS, 18 poorten |
| `npm run test:seo` | 20/20 pass |
| `npm run seo:vijandig` | VIJANDIGE QA = PASS (20/20), exit 0 |
| `node scripts/seo/qa-host.mjs` | EINDOORDEEL HOST = FAIL (4 bevindingen, extern), exit 0 |
| `cd api && npm ci && npm test` | 24 PASS, 0 FAIL |
| 4 eigen tegenvoorbeelden (§7) | 4 van de 4 slaagden — de keten bleef groen, of werd juist ten onrechte rood |

Werkboom bij afsluiten schoon (alleen deze acceptatiemap is nieuw); geen commit, geen push,
geen deploy, geen DNS-wijziging.

## 1. Wat goed is (vijf regels)

De bouw is deterministisch: `seo:bouw` laat de werkboom schoon achter. Canonicals, `<title>`,
descriptions, interne linkstructuur en de sitemap-URL-set zijn ongemoeid gebleven — alleen
`dateModified`/`lastmod` en de CTA-blokken veranderden. `/energieadvies` is `INDEX`, staat in
`sitemap-nationaal.xml` en draagt een zelfverwijzende canonical `https://www.vibeenergy.nl/energieadvies`.
De rolafhankelijke verberging van het organisatieveld werkt aantoonbaar (gemeten in Chromium:
`hidden=true`, `display:none` bij *particulier*, hersteld bij *zakelijk*). `qa-host.mjs` reproduceert
`SEC-07` exact zoals beschreven: apex 403 aan echte Chrome, 301 aan Googlebot.

---

## 2. BLOKKEREND

### B1 · `/regios` ruilt de claimfout om in plaats van hem op te heffen — en poort 17 ziet het niet

**Bestand:** `scripts/seo/genereer.mjs:419-421` → `regios.html:87`

De oude fout was *"gerealiseerde projecten in 12 provincies en 337 gemeenten"* gevolgd door een
lijst **provincienamen**. Wat er nu staat is dezelfde fout in spiegelbeeld: de telling vlak vóór
de dubbele punt is **4 provincies**, de opsomming erachter bevat **11 gemeentenamen**.

> Er zijn 16 opgeleverde projecten in 11 gemeenten, verdeeld over **4 provincies: Hengelo, Arnhem,
> Duiven, Nijmegen, Renkum, Rheden, Alkmaar, Amsterdam, Medemblik, Purmerend, Tilburg.**

Dit staat in het `direct_antwoord` — precies het blok dat bedoeld is om door een zoekmachine of
een taalmodel geciteerd te worden. Een citerende machine leest hier elf gemeenten als provincies.

Poort 17 is gebouwd voor deze klasse en **toetst `/regios` niet**. Zijn patroon eist
`… in <getal> <drager> : <opsomming>` (`audit.mjs:1100-1103`); de zin zegt
`… in 11 gemeenten, verdeeld over 4 provincies: …` en matcht dus niet. De poort meet 4 claims op
431 pagina's en dat zijn uitsluitend de vier provinciepagina's.

**Reproductie**

```
$ npm run seo:poort | grep '^17'
17 Samengestelde claims: telling tegen opsomming  PASS  4 samengestelde claim(s) getoetst op 431 pagina's · 0 bevindingen
```

Ruimere eigen scan over alle 430 gegenereerde INDEX-pagina's (`<getal> <woord>: <opsomming>.`):

```
AFWIJKING regios | zegt 4 provincies | somt 11 op | 4 provincies: Hengelo, Arnhem, Duiven, ...
claims met patroon: 13 afwijkend: 1
```

Eén pagina wijkt af, en het is de pagina waarvoor de reparatie is gemaakt.

**Wat er moet gebeuren:** de opsomming direct achter de telling zetten waar hij bij hoort
(`… in 11 gemeenten: <namen>, verdeeld over 4 provincies.`), én het patroon van poort 17 uitbreiden
zodat het getal dat de dubbele punt voorafgaat altijd wordt getoetst, ongeacht de tussenzin.

### B2 · De bestemming van alle 698 nieuwe knoppen belooft bovenaan nog steeds de energiescan en stuurt door naar `/contact`

**Bestanden:** `data/inhoud/oplossing/energieadvies.json:18` → `energieadvies.html:77`

De hele onderbouwing van `f0caf5a` is dat er **geen energiescan bestaat**, niet als product en niet
als formulier. De eerste knop boven de vouw op de nieuwe conversiebestemming is nog altijd:

```html
<a class="ve-btn ve-btn--primair ve-btn--lg" href="/contact">Vraag een energiescan aan…</a>
```

Daarbij: `<title>Energieadvies en energiescan bedrijven | Vibe Energy</title>`, dezelfde belofte in
de meta-description, de og- en twitter-description, de FAQ (*"Wat kost een energiescan?"*) en in
het routeregister (`routes.json`, `bezit: "energieadvies en energiescan voor bedrijven"`).

**Reproductie**

```
$ grep -c -i energiescan energieadvies.html
14
$ grep -rli energiescan --include="*.html" . | wc -l
1
```

De bewering in `requirements-status.md:19` — *"**0** resterende energiescan-beloftes op 698 knoppen"* —
is letterlijk waar voor de 698 regio-knoppen en misleidend als uitspraak over de site: de belofte is
niet verwijderd maar **verplaatst naar de landingspagina**, inclusief de `<title>`, het sterkste
SEO-signaal dat de pagina heeft.

**Wat er moet gebeuren:** de hero-CTA op `/energieadvies` naar `#aanvraag` laten wijzen met een
label dat de propositietabel dekt, en besluiten of "energiescan" als zoekterm blijft (dan moet de
pagina hem waarmaken) of verdwijnt (dan ook uit `<title>`, description en `routes.json`).

### B3 · Het nieuwe formulier is ongestyled en de honeypot staat zichtbaar in beeld

**Bestanden:** `scripts/seo/lib/sjabloon.mjs:1033` en `:1070` → `energieadvies.html:428`

De markup is overgenomen van `contact.html`, maar de bijbehorende CSS niet. De regels
`.ct-honing`, `.ct-status--fout` en `.ct-status--goed` staan **alleen in het inline `<style>`-blok
van `contact.html` (regels 37-40)**. `energieadvies.html` heeft geen enkel `<style>`-blok, en
`vibe/vibe.css` bevat geen enkele `.ct-`-regel.

Gemeten in Chromium (playwright-core 1.62.1 uit `~/projects/vibehome`, lokale leesserver op
127.0.0.1:18993, viewport 1280×900):

| element | `/energieadvies` | `/contact` |
|---|---|---|
| `.ct-honing` | **768×24 px, `display:block`, `visibility:visible`** | 1×1 px, offscreen |
| honeypot-input `#ea-company` | **153×21 px zichtbaar**, label *"Laat dit veld leeg"* | onzichtbaar |
| eerste tekstveld | 153×21 px (browserstandaard) | 250×50 px (huisstijl) |
| statuskleur bij fout/succes | geen regel → onopvallende platte tekst | `--ve-error` / groen |

Een bezoeker ziet dus, direct boven de verzendknop, een veld met het opschrift **"Laat dit veld
leeg"**. Het veld draagt `aria-hidden="true"`, dus schermlezers slaan het over terwijl zienden het
wél zien — de omgekeerde situatie van wat bedoeld is.

**Reproductie:** `grep -c "<style" energieadvies.html` → `0`; `grep -n ct-honing contact.html` →
regel 37; `grep -c "ct-" vibe/vibe.css` levert uitsluitend `aspect-ratio`-treffers.

**Wat er moet gebeuren:** de vier CSS-regels mee uitzenden vanuit de sjabloonlaag (niet uit
`contact.html`), en het formulier de huisstijlvelden geven die `contact.html` wél heeft.

### B4 · De CTA belooft een aanvraag en levert een artikel van 22 schermen

**Bestand:** `scripts/seo/lib/conversiepropositie.mjs:117` — `primair: { route: p.bestemming, … }`,
zonder fragment.

Geen van de 698 gegenereerde knoppen wijst naar `#aanvraag`, en op `/energieadvies` zelf staat
**nul** interne link naar `#aanvraag`.

Gemeten in Chromium op `/energieadvies?van=regios%2Fgelderland%2Farnhem&p=gebiedsadvies`:

| | mobiel 390×844 | desktop 1280×900 |
|---|---|---|
| paginahoogte | 22.270 px | 14.631 px |
| bovenkant `#aanvraag` | 18.886 px | 12.670 px |
| **schermen scrollen** | **22,4** | **14,1** |
| woorden boven het formulier | ± 2.590 | idem |

**Reproductie:** `grep -o 'href="#aanvraag"' energieadvies.html | wc -l` → `0`;
`grep -roh 'href="/energieadvies?[^"]*#[^"]*"' --include="*.html" . | wc -l` → `0`.

De bezoeker die klikt op *"Vraag een energieadvies voor dit gebied aan"* landt bovenaan, ziet daar
als eerste knop *"Vraag een energiescan aan"* naar `/contact` (B2), en moet 22 schermen scrollen om
het formulier te vinden waarvoor hij geklikt heeft. De commitclaim *"een conversiebestemming die
werkelijk converteert"* is op dit punt meetbaar niet waargemaakt.

**Wat er moet gebeuren:** `#aanvraag` in de `primair`-href opnemen, of het formulier boven de
inhoud zetten.

---

## 3. HOOG

### H1 · "16 opgeleverde projecten" terwijl er 15 zijn opgeleverd en 1 in uitvoering is

**Bron:** `data/bewijs/projecten-geo.json` — `project-dormio-medemblik` heeft
`"status": "In uitvoering"`. De generator telt alle rijen in `per_gemeente` en noemt ze
`opgeleverd`, zonder naar `status` te kijken (`genereer.mjs:343-353`).

Gevolgen, alle zelf gelezen in de gegenereerde HTML:

* `regios.html:87` — "16 opgeleverde projecten"
* `regios/noord-holland.html` — "4 projecten opgeleverd, in 4 gemeenten: Alkmaar, Amsterdam, **Medemblik**, Purmerend"
* `regios/noord-holland/medemblik.html` — "1 project opgeleverd … **Dit is wat hier daadwerkelijk is gerealiseerd**"
* `project-dormio-medemblik.html` — "Recreatie · Medemblik · **in uitvoering**"; "Het project is in uitvoering; de laatste onderdelen worden nog opgeleverd."

De site spreekt zichzelf dus tegen op dezelfde dataset. Poort 17 vangt dit niet: de telling en de
opsomming kloppen onderling, alleen het wérkwoord is onjuist.

**Reproductie**

```
$ node -e "const d=require('./data/bewijs/projecten-geo.json');
  let o=0,u=0; for(const a of Object.values(d.per_gemeente)) for(const p of a) p.status==='opgeleverd'?o++:u++;
  console.log('opgeleverd',o,'anders',u)"
opgeleverd 15 anders 1
```

**Wat er moet gebeuren:** `gemeentenMetProject()`/`projectenVanProvincie()` op
`status === 'opgeleverd'` filteren, en een tweede telling voor werk in uitvoering, óf het werkwoord
verzwakken naar "gerealiseerd of in uitvoering". Daarnaast poort 17 uitbreiden met de invariant
"het aantal dat `opgeleverd` heet, is nooit groter dan het aantal rijen met die status".

### H2 · `CONV-03` is een eenmalige bewerking, geen ratel — poort 13 toetst alleen het woord "rapport"

**Bestand:** `scripts/seo/audit.mjs:730` — `if (!p.automatisch && /\brapport\b/i.test(p.label))`

De poort blokkeert uitsluitend het woord *rapport*. "energiescan", "scan", "analyse", "doorrekening"
passeren allemaal.

**Mijn tegenvoorbeeld (zelf gedraaid, in een tijdelijke kopie):** het label van de propositie
`gebied` terugzetten op `'Vraag een energiescan aan'`, de keten herbouwen, de poort draaien.

```
MUTATIE: het gebiedslabel belooft weer een energiescan.
POORT 13 RIJ : 13 Conversiepaden  PASS  392 commerciële pagina's getoetst · 2 conversiebestemming(en)
               (contact, energieadvies) met formulier en lead-endpoint · 4 proposities
energiescan-knoppen op arnhem.html: 1
EINDOORDEEL  : EINDOORDEEL POORT = PASS | exit 0
```

349 pagina's dragen de misleidende knop weer en de keten is groen. `CONV-03` is dus **niet
bewaakt**; de 698 knoppen zijn hersteld, maar niets houdt ze hersteld.

**Wat er moet gebeuren:** poort 13 moet elk propositielabel toetsen tegen een lijst van producten
die aantoonbaar bestaan (of tegen de `belofte`-tekst), niet tegen één verboden woord.

### H3 · `CONV-10` "de soort heeft weer een route" — gemeten: nul routes

**Bestand:** `scripts/seo/lib/conversiepropositie.mjs:68-86` (proposities `netcongestie` en
`oplossing`); `scripts/seo/genereer.mjs:671` en `:1089` zijn de enige twee aanroepen van
`conversieVoor()`.

```
$ for p in gebiedsadvies pandadvies netcongestie oplossingadvies; do
    echo -n "p=$p : "; grep -roh "p=$p" --include="*.html" . | wc -l; done
p=gebiedsadvies :      361
p=pandadvies :      337
p=netcongestie :        0
p=oplossingadvies :      0
```

Geen enkele pagina genereert een knop met `lead_type: 'netcongestie'`. `netcongestie.html` draagt
nog steeds `Vraag een netcongestieanalyse aan → /contact`. De bewering in `requirements-status.md:20`
dat de leadsoort "weer een route" heeft is dus onjuist voor de gepubliceerde site: de enige manier
om die soort te bereiken is de URL met de hand samenstellen.

Breder: **81 CTA-knoppen in `<main>` van INDEX-pagina's wijzen nog naar `/contact`**, waaronder
4× *"Laat uw kwartiersprofiel doorrekenen"*, 4× *"Vraag een laadanalyse aan"*, 4× *"Laat uw
aansluiting doorrekenen"*, 3× *"Laat uw investering doorrekenen"*, 2× *"Vraag een
laadpleinontwerp aan"*. Dat is exact dezelfde klasse (een beloofd product op een generiek
formulier), inclusief de "derde en ernstigste" fout uit de commitboodschap: het kwartiersprofiel
als ingangsvoorwaarde.

**Reproductie:** zelf getelde CTA-inventaris over alle 430 bestaande INDEX-pagina's; 1.648 knoppen,
waarvan 81 naar `/contact`.

**Wat er moet gebeuren:** de nationale, sector-, toepassing- en oplossingspagina's dezelfde
propositietabel laten gebruiken, of `CONV-10` terugzetten naar "in ontwikkeling".

### H4 · De attributie legt de verkeerde landingspagina vast

**Bestand:** `vibe/chrome.js:566` (`function attributie()`) wordt uitsluitend aangeroepen vanuit
`duw()` (`:594`). Er is geen aanroep bij het laden van het script.

Gevolg: `sessionStorage['vibe_attributie_v1']` wordt pas geschreven bij het **eerste gemeten event**.
Een bezoeker die op een regiopagina landt, leest, en via een gewone tekstlink doorklikt, krijgt de
tweede pagina als "landingspagina".

**Reproductie (Chromium, zelfde opstelling):**

```
A. geland op /regios/gelderland/arnhem — sessionStorage: null
B. formulier gestart op /energieadvies
   dataLayer: [{"event":"vibe_formulier_start","pagina":"/energieadvies",
                "landingspagina":"/energieadvies","referrer_host":"", ...}]
   sessionStorage: {"landingspagina":"/energieadvies","referrer_host":""}
```

De werkelijke landingspagina was `/regios/gelderland/arnhem`. Dat is precies het pad waar de hele
fase-0-release op is gebouwd (regio-organisch → formulier), en juist dat pad wordt verkeerd
toegewezen. Het commentaar in het blok zegt zelf: *"Zonder die capture is een conversie niet aan een
landingspagina of cluster toe te wijzen, en dan zijn de events waardeloos."*

Tweede gat in dezelfde laag: het échte conversie-event `vibe_lead` wordt door het inline script van
het formulier gepusht (`energieadvies.html:527`) en draagt **geen enkele attributie** — geen
`landingspagina`, geen `referrer_host`, geen `pagina`.

**Wat er moet gebeuren:** `attributie()` één keer aanroepen bij het laden van `chrome.js`, en
`vibe_lead` via `duw()` laten lopen.

### H5 · De testsuite van de meetlaag toetst tekst, geen gedrag

**Bestand:** `scripts/seo/test/meting-privacy.test.mjs`

Alle zes tests zijn reguliere expressies over de **broncode** van `chrome.js`. De test *"elk event
vuurt één keer per pagina-instantie"* (regel 100-103) controleert uitsluitend of de string
`gezien[sleutel]` in het bestand voorkomt. Geen enkele test voert de meetlaag uit. H4 is een echt
gedragsdefect in dezelfde 137 regels en wordt door 6/6 groene tests niet gezien.

**Reproductie:** `npm run test:seo` → 20/20 pass, terwijl de meting in §H4 fout is.

### H6 · Poort 18 blokkeert het eigen groeipad

**Bestand:** `scripts/seo/audit.mjs:1228` — `const MAX_TITEL_SKELETTEN = 339;` bij een gemeten
waarde van exact 339.

De ratel staat op de huidige stand, dus **één extra gepubliceerde gemeentepagina** maakt de keten
rood. Dat is geen hypothese:

**Mijn tegenvoorbeeld (tijdelijke kopie):** `regios/fryslan/schiermonnikoog` van `PENDING` naar
`INDEX` zetten — de route die het register zelf beschrijft als "vrijgave later is een regel in dit
bestand" — daarna `genereer.mjs`, `sitemap.mjs`, `audit.mjs`:

```
POORT 12 : PASS  432 unieke titels en 432 unieke H1's op 432 pagina's
POORT 18 : FAIL  … grootste groep 340 (titel) en 344 (H1) · ratel 339/343
EINDOORDEEL POORT = FAIL | exit 1
```

Een correcte, gewenste publicatie faalt de poort. De commitboodschap waarschuwt letterlijk dat een
te strenge poort "wordt uitgezet"; met de ratel op de exacte huidige waarde is dat de eerste keer
dat iemand een gemeente vrijgeeft.

**Wat er moet gebeuren:** de ratel op een verhouding leggen (bijv. grootste groep ≤ 80 % van de
pagina's) of een expliciete marge, zodat hij op sjabloonverschraling reageert en niet op groei.

### H7 · `adresmatch.mjs` accepteert een treffer uit een ándere gemeente bij namen die elkaar bevatten

**Bestand:** `scripts/seo/lib/adresmatch.mjs:103` — `gevraagdePlaats.includes(gemeente)`

Deze clausule laat elke gemeente door wiens naam een **deelstring** is van de gevraagde plaats. Het
is dezelfde val die poort 18 een paar honderd regels verderop expliciet wél afvangt (*"Langste namen
eerst, anders knipt 'Bergen' in 'Bergen op Zoom'"*). In het adrespad van `haal-geo.mjs` is de
naamfilter van regel 110 overgeslagen, dus hier is `adresmatch` de enige bescherming.

**Mijn tegenvoorbeeld (zelf gedraaid tegen de echte module):**

```
vraag Haarlemmermeer -> treffer Haarlem : {"uitkomst":"EXACT","treffer":{"gemeentecode":"0392","gemeentenaam":"Haarlem"}}
vraag Beekdaelen     -> treffer Beek    : {"uitkomst":"EXACT","treffer":{"gemeentecode":"0888","gemeentenaam":"Beek"}}
vraag Nederweert     -> treffer Weert   : {"uitkomst":"EXACT","treffer":{"gemeentecode":"0988","gemeentenaam":"Weert"}}
```

Drie keer `EXACT` met de **verkeerde gemeentecode** — en dus de verkeerde netbeheerder, het
verkeerde lokale bewijs en de verkeerde regiotoewijzing. In `data/geo/gemeenten.json` zitten
minstens 20 zulke paren (Haarlem/Haarlemmermeer, Beek/Beekdaelen en Beek/Laarbeek en
Beek/Hilvarenbeek, Weert/Nederweert, Hoorn/Uithoorn, Huizen/Enkhuizen, Assen/Wassenaar,
Elburg/Middelburg, Stein/IJsselstein, Sluis/Maassluis, Utrecht/Utrechtse Heuvelrug, …).

De 14 tests dekken dit niet, en `DATA-06` ("ontbrekend is niet negatief") heet gereed. De module is
volgens zijn eigen kop bedoeld voor hergebruik in de Report Engine, *"waar één verkeerde pandmatch
een onjuist klantrapport oplevert"*.

**Wat er moet gebeuren:** de deelstringvergelijking vervangen door een tokenvergelijking
(gemeentenaam zonder haakjessuffix gelijk aan de gevraagde naam, of de gevraagde naam exact als
woordreeks in de weergavenaam), plus een test per genoemd naampaar.

---

## 4. MIDDEN

### M1 · 350 van de 350 regio-URL's krijgen één nieuwe `lastmod` op dezelfde dag

Gemeten per commit tegen `origin/main`:

| commit | regio-URL's met nieuwe lastmod | nationaal |
|---|---|---|
| `c350216` | 6 | 0 |
| `f0caf5a` | 344 | 1 |
| **totaal** | **350 van 350** | **1 van 81** |

`origin/main` had `2026-11-10` op alle 350, nu `2026-11-29` op alle 350. Op 344 daarvan is de enige
inhoudelijke wijziging het CTA-label en de bestemming (geverifieerd met
`git diff origin/main..HEAD -- regios/gelderland/arnhem.html`: `dateModified`, twee knoppen en één
leadzin; titel, description, canonical en schema-graaf ongewijzigd). Dat is een verdedigbare
wijziging, maar het is wél een signaal "alles is veranderd" op één dag over de hele regio-as, bij
een site die blijkens het dossier al op 29 klikken per kwartaal staat. Het verdient een bewuste
release-afweging, niet een bijvangst.

### M2 · 686 nieuwe crawlbare parameter-URL's naar één pagina

```
$ grep -roh 'href="/energieadvies?[^"]*"' --include="*.html" . | wc -l       # 698
$ grep -roh 'href="/energieadvies?[^"]*"' --include="*.html" . | sort -u | wc -l  # 686
```

698 interne links naar 686 unieke URL's van dezelfde pagina. `robots.txt` blokkeert ze niet
(inhoud ongewijzigd ten opzichte van `origin/main`) en de canonical is zelfverwijzend zonder
parameters, dus consolidatie zou moeten werken. Resteert crawlbudget en een interne linkgraaf
waarin de schone URL `/energieadvies` **nul** interne links krijgt en 686 varianten elk één.

**Advies:** `van`/`p` als fragment (`#aanvraag?…`) of via `data-`-attribuut meegeven, of in GSC als
parameter laten negeren.

### M3 · Geen privacyzin bij een formulier dat naam, e-mail, telefoon en adres vraagt

`contact.html` sluit af met *"Wij gebruiken uw gegevens alleen om uw vraag te beantwoorden. Zie de
privacyverklaring."* met een link naar `/privacy`. Gemeten op `/energieadvies`: het
`#aanvraag`-blok bevat **nul** links (`[...document.querySelectorAll('#aanvraag a')]` → `[]`) en
geen enkele zin over gegevensgebruik. De enige privacy-link op de pagina staat in de footer
(`energieadvies.html:59`). Ook ontbreekt de uitleg "velden met een * zijn verplicht".

---

## 5. LAAG

* **L1** — `projecten.html` toont het label "15 projecten" boven 16 projectkaarten (16 unieke
  `project-*`-links, 16 `project-*.html`-bestanden). Stond er al vóór deze branch, maar botst nu
  met de nieuwe claim "16 opgeleverde projecten" op `/regios`.
* **L2** — `conversiepropositie.mjs` definieert vier proposities; twee ervan (`netcongestie`,
  `oplossing`) worden nergens aangeroepen. Dode tabelrijen die wel door poort 13 worden geteld
  ("4 proposities") en zo dekking suggereren die er niet is.
* **L3** — Het label *"Vraag een energieadvies voor dit gebied aan"* is 42 tekens. Op 361 pagina's
  is dat de primaire knop; korter converteert doorgaans beter. Niet gemeten, alleen opgemerkt.
* **L4** — `data/inhoud/oplossing/energieadvies.json` bevat het label *"Vraag een energiescan aan"*
  twee keer (regel 18 en 345); slechts één ervan verschijnt in de gegenereerde HTML. De tweede is
  stil dood gewicht of een latent tweede knelpunt.

---

## 6. Antwoord op de gestelde toetsvragen

| vraag | antwoord | bewijs |
|---|---|---|
| Klopt de claimreparatie op `/regios`, gelderland, noord-brabant, noord-holland, overijssel? | Telling en opsomming kloppen op de **vier provinciepagina's** (10/5, 1/1, 4/4, 1/1 — nagerekend tegen `projecten-geo.json`). Op **`/regios` lopen telling en opsomming nog uiteen** (4 provincies ↔ 11 namen) | B1 |
| Provincies zonder project? | Correct: 8 kaarten met *"Nog geen opgeleverd project"*, en de provinciepagina's zonder werk hebben **geen** gerealiseerd-blok (gemeten op drenthe, zeeland, limburg, utrecht: 0 voorkomens van "opgeleverd/gerealiseerd") | zelf gegrepen |
| Is er een pagina waar telling en opsomming nog uiteenlopen? | **Ja, één: `/regios`.** Eigen bredere scan over 430 pagina's: 13 claims met het patroon, 1 afwijkend | B1 |
| Zijn alle 698 CTA's vervangen? | Ja, 698 van 698, gemeten. Maar er staan nog **81 `/contact`-CTA's** met een productbelofte op de nationale, oplossing-, sector- en toepassingspagina's, en `index.html` stuurt onveranderd naar Calendly | H3 |
| Staat er nog een energiescan-belofte elders? | **Ja, op `/energieadvies` zelf: 14 voorkomens**, waaronder de `<title>`, de description en de primaire hero-knop. Nergens anders op de site | B2 |
| Dekken de nieuwe knoplabels de belofte die `/energieadvies` doet? | Nee. De knop belooft een aanvraag; de pagina opent met een andere belofte (energiescan) en een andere bestemming (`/contact`), en het formulier staat 22 schermen lager | B2, B4 |
| Hoeveel lastmods, hoeveel pagina's? | 350/350 regio-URL's en 1/81 nationale URL; geen URL toegevoegd of verwijderd | M1 |
| Canonicals, metadata, interne links, sitemap ongewijzigd waar dat hoort? | Ja. `diff` op de `<loc>`-sets van beide sitemaps is leeg; op een steekproefpagina veranderden alleen `dateModified`, twee knoppen en één leadzin; `robots.txt` inhoudelijk ongewijzigd | §1 |
| Is `/energieadvies` indexeerbaar met de juiste canonical? | Ja: `<meta name="robots" content="index, follow">`, `canonical https://www.vibeenergy.nl/energieadvies`, `staat: INDEX`, opgenomen in `sitemap-nationaal.xml` | §1 |
| Is het formulier laagdrempelig? | In velden ja (2 verplicht: naam en e-mail, geen kwartierdata). In uitvoering nee: ongestyled, zichtbare honeypot, 22 schermen diep, geen privacyzin | B3, B4, M3 |
| Werkt de rolafhankelijke verberging? | **Ja**, aantoonbaar in Chromium gemeten | §1 |
| Belooft de pagina iets dat niet geleverd wordt? | Ja: "energiescan" in `<title>`, description en hero-CTA, terwijl de implementatie zelf vaststelt dat dat product niet bestaat | B2 |

---

## 7. Mijn eigen tegenvoorbeelden

Vier bedacht, vier geprobeerd, vier geslaagd.

1. **Claimfout op `/regios` in plaats van op een provinciepagina.** Ik heb de landelijke opsomming
   van 11 naar 8 namen teruggebracht terwijl de telling 11/4 bleef, en de poort gedraaid in een
   tijdelijke kopie.
   → `17 Samengestelde claims … PASS · 4 claims getoetst · 0 bevindingen`, `EINDOORDEEL POORT = PASS`,
   exit 0. De poort die voor deze klasse is gebouwd, dekt de pagina waar de fout vandaan kwam niet.
2. **"energiescan" terug in de propositietabel.** Label van `gebied` teruggezet, keten herbouwd.
   → 349 pagina's dragen de misleidende knop weer, `POORT 13 … PASS`, `EINDOORDEEL POORT = PASS`,
   exit 0.
3. **Eén gemeentepagina vrijgeven.** `regios/fryslan/schiermonnikoog` van `PENDING` naar `INDEX`.
   → `POORT 18 … FAIL · grootste groep 340 … ratel 339/343`, `EINDOORDEEL POORT = FAIL`, exit 1.
   De poort blokkeert correct werk.
4. **Deelstring-gemeentenamen tegen `adresmatch.mjs`.** Haarlemmermeer→Haarlem,
   Beekdaelen→Beek, Nederweert→Weert.
   → drie keer `EXACT` met de verkeerde gemeentecode.

## 8. NIET GEMETEN

* De werking van het lead-eindpunt `https://dashboard.vibeenergy.nl/api/public/site/lead` met de
  nieuwe `lead_type: 'netcongestie'` — geen verzending gedaan, want dat raakt productiedata.
* GA4/GTM-verwerking van de zes events — er is geen property, en `MEAS-01` staat terecht als
  geblokkeerd.
* De live `www`-host voorbij wat `qa-host.mjs` zelf meet; geen eigen crawl, geen GSC.
* Visuele regressie van de 349 regiopagina's buiten `/energieadvies` en `/contact`.
* `npm run seo:lastmod`, `qa-nieuws`, `qa-bronnen`, `qa-browser` — niet gedraaid; buiten de
  gevraagde set en `qa-browser` vereist een eigen server plus basis-URL.

## 9. Eindoordeel

**FAIL voor productie-uitrol.** Vier blokkerende bevindingen, waarvan drie op de conversiepagina
die deze release introduceert (B2, B3, B4) en één op de pagina waarvoor de claimreparatie is
geschreven (B1). Het werk is degelijk onderbouwd en de keten is groen, maar de poorten bewaken de
reparaties niet: twee van mijn vier tegenvoorbeelden herstellen de gerepareerde fout zonder dat
enige poort rood wordt, en een derde maakt een poort rood op correct werk.
