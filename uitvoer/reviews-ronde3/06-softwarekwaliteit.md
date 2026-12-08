# Review 06 — SOFTWAREKWALITEIT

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

Onafhankelijke reviewer, gebied softwarekwaliteit. Opdracht uit §66: actief proberen de
implementatie te laten falen. READ-ONLY op de repo; alles wat ik heb gedraaid staat hieronder.

BASE SHA = `c513122` ("V8 weerlegd: de apex weigert geen echte browsers — de meting was stuk").
`git status --short` was bij aanvang van deze sessie LEEG. Bij afsluiting staan er zes gewijzigde
en acht ongevolgde bestanden — die komen van de andere reviewers die gelijktijdig in deze werkboom
draaien. Ik heb zelf **één** bestand geschreven: dit rapport
(`uitvoer/reviews-ronde3/06-softwarekwaliteit.md`). Alle hulpscripts van deze review staan in de
scratchpad buiten de repo. Niets gecommit, niets gepusht, niets gedeployed.

---

## Wat ik heb gemeten

### 1 · Statische poort (toegestaan)

```
$ node scripts/qa/statisch.mjs
STATISCHE ANALYSE — de wortel, met alleen Node-ingebouwde middelen
  bestanden gemeten          370
1 · SYNTAXIS (node --check) — 0
2 · IMPORT NAAR EEN NIET-BESTAAND PAD — 0
3 · DUBBELE EXPORTNAAM IN ÉÉN BESTAND — 0
4 · MODULE ZONDER AFNEMER EN ZONDER EIGEN INGANG — 41  (meldt, blokkeert niet)
5 · PUBLIEK BESTAND IN DE WEBROOT ZONDER VERWIJZING — 5  (meldt, blokkeert niet)
EINDOORDEEL STATISCH = PASS — met 41 laag zonder afnemer en 5 publiek bestand zonder verwijzing (134 kB)
```

### 2 · Toetsen van mijn gebied (alleen losse bestanden, nooit de volledige suite)

```
$ node --test api/test/beheer-naad.test.mjs api/test/beheer.test.mjs api/test/lead-assen.test.mjs
ℹ tests 50
ℹ suites 11
ℹ pass 50
ℹ fail 0
ℹ duration_ms 100.263167

$ node --test scripts/rapport/test/toerekening.test.mjs scripts/qa/test/statisch.test.mjs
ℹ tests 75
ℹ suites 15
ℹ pass 75
ℹ fail 0
ℹ duration_ms 15051.099208
```

### 3 · Mechanische jacht op `'x' in ARRAY`

Eigen scanner (scratchpad, buiten de repo) over 657 gevolgde bronbestanden: alle declaraties
`const X = [...]` / `Object.keys(...)` / `.map(...)` per bestand, daarna elk gebruik
`'sleutel' in X` waarbij X in HETZELFDE bestand of via een relatieve import als array is
gedeclareerd.

```
[EIGEN-ARRAY] intelligence/test/eenheid/meldmail.test.ts:141  'back-upmap' in een
    test("5. 'back-upmap' in een backupmeting wordt GEEN bronbundel", () => {
treffers: 1
```
Die ene treffer is Nederlands proza in een toetsnaam, geen `in`-operator. **Nul nieuwe gevallen
van de `in`-op-een-array-vorm.** Die bugklasse is in deze boom uitgeput.

### 4 · Witte lijsten via bracket-index (de `in`-bug in een andere vorm)

```
$ node -e 'leesType / valideer over prototypesleutels'
VASTGOEDTYPEN is array? false | type: object
sleutels: gebied, bedrijventerrein, bedrijfspand, kantoorpand, industrie, logistiek,
          supermarkt, winkelcentrum, appartement, complex, vve, corporatiebezit, portefeuille
leesType("constructor") = "constructor" | leesRol = "constructor"
leesType("toString")    = null          | leesRol = undefined
leesType("__proto__")   = "__proto__"   | leesRol = "__proto__"
--- valideer met vastgoedtype constructor ---
{"ok":true,"type":"constructor"}
```

```
$ node -e 'bepaalToerekening op een pand met 69 verblijfsobjecten'
normaliseerType("constructor") = "constructor"
normaliseerType("__proto__")   = "__proto__"
VASTGOEDTYPEN["constructor"] = function Object() { [native code] } | .label = undefined
onbekendtype   magToerekenen: false aan: null   entiteit: null            | 'onbekendtype' is geen vastgoedtype uit het contract
constructor    magToerekenen: true  aan: pand   entiteit: null            | het dak hoort bij het pand, en deze rapportage gaat over d
__proto__      magToerekenen: true  aan: pand   entiteit: null            | het dak hoort bij het pand, en deze rapportage gaat over d
appartement    magToerekenen: false aan: pand   entiteit: verblijfsobject | dit pand telt 69 verblijfsobjecten. Het dak hoort bij het
bedrijfspand   magToerekenen: true  aan: pand   entiteit: pand            | het dak hoort bij het pand, en deze rapportage gaat over d
```

```
$ node -e 'leesType zonder vastgoedtype'
leesType(undefined) = "bedrijfspand"
leesType("")        = "bedrijfspand"
valideer ZONDER vastgoedtype -> ok: true | aanvraag.vastgoedtype: "bedrijfspand"
```

```
$ node -e 'rechtenVan / poortVoor over prototypesleutels'
onbekende_bron   in_rechten: false onbekend: true      publiek: false     | licentie: null
constructor      in_rechten: true  onbekend: undefined publiek: undefined | licentie: undefined
__proto__        in_rechten: true  onbekend: undefined publiek: undefined | licentie: undefined
valueOf          in_rechten: true  onbekend: undefined publiek: undefined | licentie: undefined
--- poortVoor met een prototype-sleutel als bron ---
{"stand":"INTERN","publicatie_mogelijk":false,"ok":true,"posten":[{"sleutel":"constructor",
"waarvoor":"de proef","in_rechten":true,...,"onbekend":false,"waarom":null}],
"weigeringen":[],"waarom":"Dit product is intern. ..."}
```

### 5 · Reproductie van POST /herkans (eigen script in de scratchpad, opslag in een tempmap)

```
$ node scratchpad/herkans-proef.mjs
dossier v-aZL59vsaOylF7P4F73gQ status MISLUKT
verwerkOpnieuw GOOIDE: TypeError | Cannot read properties of null (reading 'email')
stack-top:     at maakEnBewaar (file:///…/api/rapport/index.js:116:18)
    at async Object.verwerkOpnieuw (file:///…/api/rapport/index.js:342:17)
status NA de herkansing: GEREED | geleverd: (niet gezet)
```

### 6 · Getalvalidatie van niveau 2

```
$ node -e 'valideer("jaarverbruik_kwh", …)'
48000          -> {"ok":true,"waarde":48000}
"48000"        -> {"ok":true,"waarde":48000}
"48.000"       -> {"ok":true,"waarde":48,"buiten":true}
"48,000"       -> {"ok":true,"waarde":48,"buiten":true}
"48 000"       -> {"ok":true,"waarde":48000}
"1.234.567"    -> {"ok":false,"waarom":"'1.234.567' is geen getal"}
"4.8e4"        -> {"ok":true,"waarde":48000}
bandbreedte: [500,50000000] eenheid: kWh/jaar

$ node -e 'stand({aangeleverd:{jaarverbruik_kwh:"48.000"}})'
fouten: []
markeringen: [{"sleutel":"jaarverbruik_kwh","markering":"48 kWh/jaar valt buiten de gebruikelijke
  bandbreedte 500–50000000 kWh/jaar. Wij rekenen ermee, en de uitkomst draagt dit voorbehoud."}]
geldig.jaarverbruik_kwh.waarde: 48
```

### 7 · De reviewpoort naar OFFERTE_IN_VOORBEREIDING

```
$ node -e 'twee reviews met akkoord:false'
technisch.akkoord = false | financieel.akkoord = false
mag -> OFFERTE_IN_VOORBEREIDING: {"ok":true}
verzet ok: true | nieuwe stand: OFFERTE_IN_VOORBEREIDING
```

### 8 · De lekpoort, differentieel gemeten

```
$ node -e 'toetsLek met en zonder serialiseerbaar object'
object met BigInt  -> ok: true  | volledig: true | niet_gescand: [] |
                      getoetst: {"zones":0,"tekens":0,"objecten":1} | bevindingen: 0
object serialiseerb.-> ok: false | bevindingen: 2 | codes: F1,F2
string kapotte JSON -> ok: true  | volledig: false | niet_gescand: [{"zone":"json","positie":null,
   "waarom":"de JSON-bijlage is niet te ontleden (SyntaxError); alleen als tekst getoetst"}]

$ node -e 'toetsLek zoals de API hem aanroept vs. zoals het contract voorschrijft'
API-vorm  (alleen json)      -> ok: true  | codes: (geen)
contractvorm (rapport+html)  -> ok: false | codes: F5
```

### 9 · Stuurbytes in bronbestanden, en wat grep daarmee doet

```
$ file scripts/rapport/niveaus.mjs
scripts/rapport/niveaus.mjs: data

$ node -e 'scan op bytes < 0x20 buiten \t\n\r over 649 bronbestanden'
intelligence/src/kern/tekst.ts: 3 stuurbyte(s)         regel 266, 482 (0x00 als hashscheider)
intelligence/test/eenheid/bescherming.test.ts: 1        regel 70 (fixture)
intelligence/test/eenheid/nieuwsregister.test.ts: 1     regel 87 (fixture)
intelligence/test/integratie/weerbaarheid.test.ts: 3    regel 153 (fixture)
scripts/aanvalsproef.mjs: 1                             regel 116 (fixture)
scripts/rapport/niveaus.mjs: 2                          regel 474 (0x00 en 0x1f in een regexbereik)
scripts/seo/pseo/overlap.mjs: 1                         regel 276 (0x01 als scheider)
scripts/seo/qa-lastmod.mjs: 1                           regel 131 (0x00 als scheider)
bestanden met stuurbytes: 8
```

```
$ grep -l "Number.isFinite" scripts/rapport/niveaus.mjs ; echo "exit=$?"
exit=1
$ grep -rl "Number.isFinite" scripts/rapport/ | head -5
scripts/rapport/toerekening.mjs
scripts/rapport/module-gebied.mjs
scripts/rapport/portefeuille.mjs
scripts/rapport/actualisatie.mjs
scripts/rapport/businesscase.mjs
$ grep -arl "Number.isFinite" scripts/rapport/ | head -5
scripts/rapport/toerekening.mjs
scripts/rapport/module-gebied.mjs
scripts/rapport/niveaus.mjs          <-- alleen MET -a
scripts/rapport/portefeuille.mjs
scripts/rapport/actualisatie.mjs
$ grep -c "sha256hex" intelligence/src/kern/tekst.ts ; echo "exit=$?"
exit=1
$ grep -ac "sha256hex" intelligence/src/kern/tekst.ts ; echo "exit=$?"
3
exit=0
$ git grep -n "Number.isFinite" -- scripts/rapport/niveaus.mjs
scripts/rapport/niveaus.mjs:416: …
scripts/rapport/niveaus.mjs:474: …
scripts/rapport/niveaus.mjs:485: …
```

### 10 · Overige sweeps zonder treffer

```
$ lege catch-blokken in gevolgde, met de hand geschreven bronbestanden (649):
api/adapters/mail.js:125   const body = await r.json().catch(() => ({}));
api/server.js:226          const body = await r.json().catch(() => ({}));
api/test/api.test.mjs:44,59 (toetshulp)
docs/qa/desktop-governance.mjs:205,212,214 (browserwachten met timeout)
vibe/chrome.js:570,585     (frontendscript)
scripts/rapport/financieel/lekpoort.mjs:776  catch { return ''; }   <-- zie bevinding 3

$ losse == / != in productiecode: 25 treffers, ALLE van de vorm `== null` / `!= null`
  (idiomatische nullish-controle). Geen enkele typeverwarring. Geen bevinding.

$ || 0 / ?? 0 in productiecode: 45 treffers; op twee na allemaal tellers van de vorm
  `(m[k] || 0) + 1`. De twee uitzonderingen staan in bevinding 10.
```

---

## Bevindingen

### 1 · KRITIEK — `api/rapport/aanvraag.js:62` (+ `scripts/rapport/engine.mjs:139`, `scripts/rapport/toerekening.mjs:231`) · GECONFIRMEERD

```js
return VASTGOEDTYPEN[s] ? s : null;      // aanvraag.js:62 en engine.mjs:139
const type = VASTGOEDTYPEN[vastgoedtype]; // toerekening.mjs:231, daarna `if (!type)`
```

`VASTGOEDTYPEN` is een gewoon objectliteraal. Een bracket-opzoeking valt terug op de
prototypeketen, dus `VASTGOEDTYPEN['constructor']` is `function Object()` — waarheidswaardig.
De witte lijst laat precies twee sleutels door die er niet in staan: `constructor` en
`__proto__` (de rest sneuvelt op de `toLowerCase()`, zoals `toString` → `tostring`).

**Faalscenario, gemeten.** Een onbevoegde POST naar `/api/public/site/rapport` met
`{"vastgoedtype":"constructor", "email":"proef«AT»voorbeeld.invalid", "postcode":"1234AB"}`:

* `valideer()` antwoordt `{ok: true, aanvraag.vastgoedtype: "constructor"}` — de 422 valt niet;
* `normaliseerType("constructor")` geeft `"constructor"` terug in plaats van `null`;
* `bepaalToerekening()` slaat de weigering op regel 243 over, want `!type` is false, en komt uit
  op **`magToerekenen: true, aan: 'pand'`** op een pand met **69 verblijfsobjecten**, met
  `entiteit: null`.

Dezelfde invoer met `vastgoedtype: "appartement"` of `"onbekendtype"` wordt wél geweigerd. Dit is
exact het incident dat `engine.mjs:127-135` als GEMETEN FOUT vastlegt ("het dak van een complex
van 69 woningen aan één appartement van 60 m²: 140,6 kWp, 133.008 kWh per jaar") en waarvoor
acceptatiecriterium A1.7 bestaat. De weigering die A1.7 draagt, is met twee tekenreeksen uit te
zetten — vanaf de publieke route, zonder sleutel.

Bijkomend: `VASTGOEDTYPEN[type].label` wordt op `engine.mjs:341/667/721` ONGEWAPEND gelezen.
Voor `'constructor'` is dat `undefined`; `ondertitelVoor()` zet dan `undefined` in de ondertitel
van het document. `scripts/mutatieproef.mjs:220-221` muteert precies deze regel, maar naar de
`'bedrijfspand'`-terugval — niet naar de prototypesleutel, dus de mutatieproef dekt dit gat niet.

### 2 · HOOG — `api/rapport/index.js:116` · GECONFIRMEERD

```js
async function verwerkOpnieuw(rapport_id) { … }
  const uit = await maakEnBewaar({ rapport_id, aanvraag: …, contact: null, … }, …); // :343
…
  const lead = naarLead({ …, contact, … });        // :112  — gebruikt contact?.naam, veilig
  const crmUitkomst = await crm.registreer(lead);  // :113  — draait
  const mailUitkomst = await mail.stuurRapportage({ aan: contact.email, … }); // :116 — GOOIT
```

`naarLead()` is overal optioneel geketend (`contact?.naam`), `stuurRapportage` niet. De
mailadapter heeft zelfs een nette weigering (`if (!aan) return {ok:false, fout:'geen_ontvanger'}`,
`mail.js:156`), maar die wordt nooit bereikt: het argumentobject wordt vóór de aanroep gebouwd.

**Faalscenario, gemeten.** `POST /api/intern/beheer/herkans` op een MISLUKTE rapportage:

* `verwerkOpnieuw()` gooit `TypeError: Cannot read properties of null (reading 'email')`;
* `beheer.js:239` vangt dat en antwoordt **500** `de herkansing mislukte: Cannot read properties
  of null (reading 'email')` — de beheerder leest "mislukt";
* terwijl de rapportage op dat moment **GEREED** in de opslag staat: `bewaarResultaat()` op
  `index.js:82` is al geslaagd (gemeten: `status NA de herkansing: GEREED`);
* en `crm.registreer()` op regel 113 is al gedraaid, met een lead waarvan naam, e-mail, telefoon
  en organisatie alle `null` zijn.

De hele gedocumenteerde uitkomst van `verwerkOpnieuw` — `index.js:346-351`, met
`mail: 'niet verstuurd: de contactgegevens zijn bij het aanmaken verwijderd'` en
`actie_voor_beheerder: 'benader de aanvrager zelf; de rapportage staat klaar'` — is **dode code**.
De kop op regel 332-335 schrijft zelf op waarom dat gevaarlijk is: "Een herkansing die stil geen
mail stuurt, laat een beheerder denken dat de klant bediend is." Hier is het omgekeerd: de
beheerder denkt dat er niets is gebeurd, terwijl er een rapportage en een contactloze lead zijn.
Geen enkele toets in `api/test/` raakt deze route; `beheer-naad.test.mjs:62` controleert alleen
met een regex op de brontekst van `server.js` dat het veld `verwerkOpnieuw` wordt doorgegeven.

Nevenbevinding, LAAG: `beheer.js:239` zet de ruwe `e.message` in het antwoordlichaam. Dat is
binnen een gesleutelde route, maar het is dezelfde soort binnenkant die `index.js:265-279` juist
uit het publieke antwoord heeft weggehaald.

### 3 · HOOG — `scripts/rapport/financieel/lekpoort.mjs:774-777` en `:627-631` · GECONFIRMEERD

```js
function veiligeTekst(o) {
  try { return JSON.stringify(o) ?? ''; }
  catch { return ''; }          // :776 — een catch die de fout opeet
}
```
en de objecttak van `toetsLek()`:
```js
} else {
  getoetst.objecten += 1;
  neemObjectbevindingen(controleerLek(json, { register: reg }), 'json', null, meld);
  toetsZone({ zone: 'json', tekst: veiligeTekst(json), … }, intern, meld);   // geen nietGescand
}
```

De tekenreeks-tak doet het goed: faalt `JSON.parse`, dan komt er een regel in `niet_gescand` en
wordt `volledig: false` (gemeten). De objecttak kent dat vangnet niet: faalt `JSON.stringify`,
dan toetst `toetsZone()` een lege string, vindt niets, en de poort meldt
`ok: true, volledig: true, niet_gescand: []`.

**Faalscenario, gemeten.** Hetzelfde lekkende object, één keer zonder en één keer met een
niet-serialiseerbaar zusterveld:

| invoer | uitkomst |
|---|---|
| `{blok:{tekst:"pv inkoop per kwp is 410 euro"}}` | `ok: false`, bevindingen **F1, F2** |
| `{blok:{tekst:"pv inkoop per kwp is 410 euro"}, teller: 10n}` | `ok: true`, `volledig: true`, `niet_gescand: []`, **0 bevindingen** |

De interne postnaam die in geval 1 blokkeert, passeert in geval 2 ongezien — en de poort beweert
daarbij dat zij volledig heeft gescand. Dat is precies de valse volledigheidsclaim die §2 verbiedt.

Tweede defect in dezelfde tak: `getoetst.zones` en `getoetst.tekens` worden NIET bijgewerkt
(gemeten: `{"zones":0,"tekens":0,"objecten":1}`) terwijl `toetsZone()` wél heeft gedraaid. Wie
`getoetst.tekens` leest als dekkingsbewijs, leest 0.

NIET GEMETEN: of een echte `businesscase()`-uitkomst ooit een BigInt, een kring of een gooiende
`toJSON` draagt. Vandaag lijkt dat niet zo; de bugvorm is dus latent, maar de valse
`volledig: true` is nu al waar.

### 4 · HOOG — `api/rapport/intern-niveaus.js:287` · GECONFIRMEERD

```js
eisGeenLek({ json: bc, naam: `businesscase ${meta.rapport_id}` });
```
De kop erboven (regel 278-285) zegt: "Het antwoordlichaam van deze routes IS wat er uitgaat, dus
dat is het document dat langs de poort moet." Maar `scripts/rapport/financieel/index.mjs:80`
schrijft de aanroep voor als `eisGeenLek({ rapport, html, json: JSON.stringify(rapport, …), … })`.
Zonder `rapport` én `html` kunnen twee van de zes regels structureel niet vuren:
`if (rapport !== null && html !== null)` (F5) en `if (stempelOpWortel && html !== null)` (F6).

**Faalscenario, gemeten.** Eén businesscase met een toonbaar bedrag waarvan de prijsversie niet
in het document staat:

| aanroepvorm | uitkomst |
|---|---|
| `toetsLek({json: bc})` — zoals de route hem doet | `ok: true`, geen bevinding |
| `toetsLek({rapport: bc, html: …, json: JSON.stringify(bc)})` — zoals het contract voorschrijft | `ok: false`, code **F5** |

F5 is de regel "draagt elk bedrag zijn prijsversie IN HET DOCUMENT?" — de enige die voorkomt dat
een bedrag zonder herleidbare prijsversie naar buiten gaat. Op de klantroute staat die uit.

### 5 · HOOG — `scripts/rapport/niveaus.mjs:415` · GECONFIRMEERD

```js
const n = typeof waarde === 'number' ? waarde : Number(String(waarde).replace(',', '.').replace(/\s/g, ''));
```
`.replace(',', '.')` vervangt alleen de EERSTE komma en laat punten staan. Nederlandse
duizendscheiding wordt daarmee een decimale punt.

**Faalscenario, gemeten.** Een aanvrager vult bij jaarverbruik `48.000` of `48,000` in (de
notatie die elke Nederlandse energienota gebruikt):

* `valideer('jaarverbruik_kwh', '48.000')` → `{ok: true, waarde: 48}` — een factor 1000 eraf;
* `stand()` meldt **geen enkele fout**, alleen een markering:
  *"48 kWh/jaar valt buiten de gebruikelijke bandbreedte 500–50000000 kWh/jaar. **Wij rekenen
  ermee**, en de uitkomst draagt dit voorbehoud."*;
* `businesscase()` blokkeert alleen op `ns.fouten.length` (`businesscase.mjs:367`), niet op
  markeringen, dus de hele PV-, batterij- en eigengebruiksberekening draait op 48 kWh/jaar.

De functie DEGRADEERT waar ze had moeten weigeren. De ironie staat in het commentaar ernaast
(regel 423-431): "Een tikfout van drie nullen moet wél opvallen, en dat doet deze markering." Hier
maakt de parser de tikfout van drie nullen zelf, en de markering is het enige gevolg. Merk op dat
`'1.234.567'` wél hard wordt geweigerd — de weigering hangt dus af van het aantal scheidingstekens,
niet van de notatie.

### 6 · HOOG — 8 bronbestanden dragen ruwe stuurbytes; `grep` ziet ze niet · GECONFIRMEERD

`scripts/rapport/niveaus.mjs`, `intelligence/src/kern/tekst.ts`, `scripts/seo/pseo/overlap.mjs`,
`scripts/seo/qa-lastmod.mjs` (productiecode) en vier toetsbestanden dragen `0x00`, `0x01`, `0x02`
of `0x1f` als LITERALE byte in plaats van als escape (`\x00`). Ze zijn allemaal met opzet
geschreven — hashscheiders en een regexbereik — maar niet met opzet als ruwe byte.

Gevolg, gemeten: BSD/macOS `grep` behandelt zo'n bestand als binair en levert **geen enkele
treffer**, ook niet met `-l` of `-c`:

* `grep -c "sha256hex" intelligence/src/kern/tekst.ts` → exit 1, geen uitvoer; `grep -ac` → 3.
* `grep -rl "Number.isFinite" scripts/rapport/` laat `niveaus.mjs` weg; `grep -arl` neemt hem mee.
* `git grep` vindt het wél (git's binairheuristiek kijkt alleen naar de eerste 8000 bytes, en de
  nulbyte staat op 22486) — dus het verschil is onzichtbaar zolang je git grep gebruikt.

**Faalscenario.** `intelligence/src/cli/e2e.ts:553` is een egresspoort die PASS geeft bij nul
treffers en dat meet met shell-grep:

```js
const r = draai("grep", ["-rln", "-E", "nodemailer|smtp\\.|api\\.twitter|linkedin\\.com/v2|resend\\.", join(APP, "src")], APP);
meld(15, "Distributie verstuurt niets: …", treffers.length === 0 ? "PASS" : "FAIL", …);
```
`intelligence/src/kern/tekst.ts` ligt in `APP/src` en is voor die grep onzichtbaar. Zou daar een
`resend.`-aanroep in staan, dan blijft scenario 15 op PASS. Dezelfde constructie op regel 1252
(`grep -rl -E PATROON ...blok` over de site-bestandenlijst, isolatiepoort voor `INTEL_`/poort 4320)
is blind voor vier site-bestanden. Ik heb de poorten niet gedraaid — ze vragen een database — maar
het grep-gedrag is hierboven rechtstreeks gemeten. Dit is een poort die niet meet wat zij beweert,
en de oorzaak ligt in een ander bestand dan de poort.

### 7 · MIDDEL — `api/rapport/niveaus.js:111` · GECONFIRMEERD

```js
voorwaarde: (d) => (d.technische_review?.door && d.financiele_review?.door
  ? null
  : 'een offerte vraagt een technische EN een financiële review, elk met de naam van wie hem deed'),
```
De poort leest alleen `door`. Het veld `akkoord` wordt gezet (`legReviewVast`, regel 321), als
`Boolean()` genormaliseerd, in `dossierstand().reviews` uitgeleverd en in
`intern-niveaus.js:651-654` getoond — en door geen enkele poort gelezen.

**Faalscenario, gemeten.** Een dossier op BUSINESSCASE_GEREED, technische review
`{door:'T. Afkeurder', akkoord:false, bevinding:'constructie ongeschikt'}` en financiële review
`{door:'F. Afkeurder', akkoord:false, bevinding:'onrendabel'}` → `mag(…, 'OFFERTE_IN_VOORBEREIDING')`
geeft `{ok: true}` en `verzet()` zet de stand door. Twee expliciet AFGEKEURDE reviews openen de
offertevoorbereiding. §10 vraagt menselijke goedkeuring; wat hier wordt afgedwongen is menselijke
AANWEZIGHEID. `api/test/intern-niveaus.test.mjs:500-511` legt alleen `akkoord: true` vast en meet
de afkeuring niet.

### 8 · MIDDEL — `scripts/authority/producten/licentiepoort.mjs:97-98` · GECONFIRMEERD

```js
if (RECHTEN[sleutel]) return { sleutel, in_rechten: true, ...RECHTEN[sleutel] };
if (BUITEN_RECHTEN[sleutel]) return { sleutel, in_rechten: false, ...BUITEN_RECHTEN[sleutel] };
return { sleutel, in_rechten: false, onbekend: true, publiek: false, … };
```
Dezelfde bracket-opzoeking als bevinding 1, hier zonder `toLowerCase()`, dus met meer
doorlatende sleutels.

**Faalscenario, gemeten.** `rechtenVan('constructor')` (ook `'__proto__'`, `'valueOf'`) →
`{in_rechten: true, onbekend: undefined, publiek: undefined, licentie: undefined}`. De
weigeringstak die zegt "er is geen gemeten rechtspositie en dit product blijft gesloten" wordt
overgeslagen. `poortVoor({bronnen:[{sleutel:'constructor'}]})` meldt `ok: true`, `weigeringen: []`
en per post `in_rechten: true, onbekend: false`. De poort BEWEERT een rechtspositie die zij nooit
heeft gemeten — §2. `publicatie_mogelijk` blijft wel `false`, dus hij valt dicht op publicatie;
het gat zit in de bewering, niet (vandaag) in de uitgifte.

### 9 · MIDDEL — `api/test/beheer-naad.test.mjs:122-166` · GECONFIRMEERD (structureel)

`overzichtVan()` in het toetsbestand bouwt de congestieaggregatie NA — regel 127-144 is een
woordelijke kopie van `api/rapport/beheer.js:153-171` — en de enige regel die de module raakt is:

```js
assert.ok(typeof maak === 'function');
```

**Faalscenario.** De toetsen `'de noemer klopt per richting'` en
`'de richtingen worden niet samengevoegd'` toetsen de rekenregel van het TOETSBESTAND. Verandert
`beheer.js` zijn aggregatie — bijvoorbeeld door `niet_vastgesteld` niet meer per richting te
tellen — dan blijven beide groen. Hun namen beloven dat de route klopt; wat zij meten is de kopie.
De drie haken eronder (`'de bron draagt het voorbehoud'`, `'de opslag bewaart precies drie velden'`)
compenseren dat gedeeltelijk, maar meten brontekst en niet de uitkomst. Niet gereproduceerd met een
mutatie, omdat ik de repo niet mag wijzigen; de structuur is eenduidig uit de bron te lezen.

### 10 · MIDDEL — `intelligence/src/analytics/gsc.ts:628` en `:693` · VERMOEDEN

```ts
positie: r.position ?? 0,
ctr: r.ctr ?? 0,
```
met het eigen type `{ clicks?: number; impressions?: number; ctr?: number; position?: number }` —
het veld is dus als afwezig-mogelijk gedeclareerd. GSC is 1-gebaseerd; dat staat in dit bestand
zelf ("De GSC-API documenteert `position` als 1-gebaseerd", regel 699v).

**Faalscenario.** Levert GSC een rij zonder `position`, dan wordt de gemiddelde positie **0** —
beter dan de best mogelijke rang 1. Een trendrapport leest dat als een sprong naar de top.
`ctr ?? 0` maakt van een ontbrekende CTR een gemeten 0 %. Dat is exact de nul-waar-niets-is-gemeten
die `scripts/seo/analytics/verzinselpoort.mjs` elders verbiedt; die poort dekt de
GSC-importroute niet. NIET GEREPRODUCEERD: ik heb GSC niet aangeroepen (geen netwerk, geen
geheimen) en kan dus niet aantonen dat `position` ooit werkelijk ontbreekt.

### 11 · LAAG — `api/rapport/opvolging.js:1178-1184` · GECONFIRMEERD (leesanalyse)

```js
const weigerendeVerzendweg = async (verzoek) => { pogingen.push(…); throw new Error(…); };
const mail = maakMailadapter({ modus: 'test', verstuur: weigerendeVerzendweg });
const crm  = maakCrmAdapter({ modus: 'test', verstuur: weigerendeVerzendweg });
```
Beide adapters negeren `verstuur` zodra de modus niet `'live'` is: `mail.js:139` en
`crm.js:135` keren eerder terug. De modus staat hier als letterlijke `'test'`, dus
`weigerendeVerzendweg` is in geen enkele bereikbare toestand aan te roepen en
`naarBuiten()` is structureel 0. De kop (regel 1147-1150) is daarover eerlijk ("In testmodus wordt
hij nooit bereikt"), maar `grendel 2` levert daarmee geen meetbare garantie bovenop grendel 1, en
`naarBuiten() === 0` bewijst niets over de barrière — precies het bezwaar dat regel 1195-1199 zelf
formuleert. Dezelfde opmerking geldt voor de `MAIL_MODUS === 'live'`-weigering op regel 1162: die
beschermt tegen een omgeving die door de letterlijke `modus: 'test'` toch al niet meedoet.

### 12 · LAAG — `scripts/seo/analytics/verzinselpoort.mjs:221` · GECONFIRMEERD

`eisGeenVerzinsel()` — de GOOIENDE variant — heeft geen enkele aanroeper buiten
`scripts/seo/analytics/test/samenvoeging.test.mjs`. `samenvoeging.mjs:328` gebruikt de METENDE
variant (`uit.poort = keurVerkeersgetallen(uit)`). Dit is de vorm "een functie die gooit naast een
functie die antwoordt", maar hier is de keten wél dicht: de CLI eindigt op
`process.exit(s.poort.rood ? 1 : 0)` (regel 448 en 365). De gooiende variant is dode code, geen gat.

### 13 · LAAG — `scripts/rapport/test/toerekening.test.mjs:684` · GECONFIRMEERD

`describe('alle twaalf vastgoedtypen leveren een geldige vorm')` itereert
`Object.keys(VASTGOEDTYPEN)`, en dat zijn **13** sleutels (gemeten). De meting is goed, de naam is
verouderd; een veertiende type zou de naam opnieuw onwaar maken zonder dat iets rood wordt.

### 14 · MIDDEL — `api/rapport/aanvraag.js:60` en `scripts/rapport/engine.mjs:138` · GECONFIRMEERD

```js
if (ruw === undefined || ruw === null || ruw === '') return 'bedrijfspand';
```
Een ONBEKEND vastgoedtype wordt geweigerd (dat is de reparatie die `engine.mjs:127-135`
beschrijft), maar een AFWEZIG vastgoedtype valt stil terug op `'bedrijfspand'` — juist het type
dat het dak wél aan het pand toerekent.

**Faalscenario, gemeten.** `valideer({email, postcode, naam})` zonder `vastgoedtype` →
`{ok: true, aanvraag.vastgoedtype: "bedrijfspand"}`. Een appartementseigenaar die het veld niet
invult, krijgt dezelfde uitkomst als het gedocumenteerde `--type Appartement`-incident: het dak
van het hele pand toegerekend. De weigering hangt dus af van of je het veld fout invult of
weglaat, en weglaten is de vriendelijkste uitkomst. `scripts/mutatieproef.mjs:220-221` muteert de
terugval voor de ONBEKENDE waarde; de AFWEZIGE waarde heeft die terugval nog.

---

## Wat ik niet heb kunnen meten

* **De volledige toetssuite** (`node scripts/toets.mjs`) — expliciet verboden in de opdracht
  (2,5 minuut, meerdere reviewers gelijktijdig). **NIET GEDRAAID.**
* **De mutatieproef** (`scripts/mutatieproef.mjs`) — expliciet verboden. **NIET GEDRAAID.** Ik heb
  wel gelezen dat regel 220-221 de vastgoedtypepoort muteert, en vastgesteld dat die mutatie de
  prototypesleutel van bevinding 1 en de afwezige waarde van bevinding 14 niet raakt.
* **`api/test/rapportketen.test.mjs` en `api/test/api.test.mjs`** — de eerste bevraagt PDOK over
  het netwerk ("Hij raakt het netwerk wel degelijk", kop regel 6-8), de tweede start een listener.
  Buiten mijn mandaat om netwerk te raken en om processen te starten zonder noodzaak.
  **NIET GEDRAAID.**
* **`intelligence/src/cli/e2e.ts` scenario 15 en de isolatiepoort op regel 1252** — vragen een
  Postgres en een ingerichte organisatie. Ik heb het grep-gedrag dat die poorten blind maakt
  rechtstreeks in de shell gemeten (sectie 9), maar de poortuitslag zelf is **NIET GEMETEN.**
* **Bevinding 10 (`positie: r.position ?? 0`)** — niet gereproduceerd: dat vraagt een GSC-antwoord
  zonder `position`, dus netwerk en geheimen. Blijft **VERMOEDEN.**
* **Bevinding 9 met een echte mutatie** — ik mag `api/rapport/beheer.js` niet wijzigen, dus de
  tautologie is uit de bron vastgesteld en niet door een rode toets aangetoond.
* **Reikbaarheid van bevinding 3 vanaf een echte `businesscase()`** — of een live
  businesscase-object ooit onserialiseerbaar is (BigInt, kring, gooiende `toJSON`) heb ik niet
  uitputtend nagegaan. Het poortgedrag zelf is wel gemeten.
* **Bevinding 1 end-to-end via de HTTP-route** — ik heb `valideer()` en `bepaalToerekening()`
  los gemeten en de volledige keten uit de code herleid, maar geen POST tegen een live server
  gedaan, omdat `maakRapport()` PDOK bevraagt. De drie schakels zijn elk apart gemeten; de
  samenvoeging is **beredeneerd, niet gedraaid.**
* **De 196 `catch`-blokken zonder binding** heb ik niet alle 196 gelezen; ik heb de LEGE varianten
  (9 in de met de hand geschreven boom) wel alle gelezen en één bevinding opgeleverd (nr. 3).
* **`intelligence/` als geheel** (ruim 200 modules met een eigen `node_modules`) is niet
  systematisch gereviewd; ik heb daar alleen de treffers van mijn patroonsweeps nagelopen.

---

## Eindoordeel

De codekwaliteit in deze boom is hoog waar het om DOCUMENTATIE van eerder gevonden fouten gaat —
bijna elke val die ik onderzocht, had een commentaarblok dat een vergelijkbare val beschrijft, en
de drie bekende bugvormen (`in` op een array, de startwaarde die opnieuw wordt afgeleid, de
gedegradeerde `ok === false`) zijn op de plekken die ze noemen werkelijk gerepareerd: mijn
mechanische scan over 657 bestanden vond nul nieuwe `in`-op-een-array-gevallen, en de
`niveau`-startwaarde wordt in `dossierstand()` en in `intern-niveaus.js` correct opnieuw afgeleid.
Maar diezelfde vormen leven voort op plekken die niemand heeft nagelopen, en ze zijn ernstiger dan
hun voorgangers. Het zwaarste is bevinding 1: de witte lijst die acceptatiecriterium A1.7 draagt —
"een typefout in één veld mag nooit de weigering uitschakelen" staat er letterlijk boven — laat
`constructor` en `__proto__` door, vanaf de publieke route, zonder sleutel, met het dak van een
pand met 69 verblijfsobjecten als gevolg. Daarnaast falen drie poorten stil in plaats van te
weigeren: de lekpoort meldt `volledig: true` over een object dat zij niet kon lezen (3), draait op
de klantroute zonder F5 (4), en de egresspoort van `e2e.ts` kan acht bestanden niet zien omdat die
ruwe nulbytes dragen (6). De getalvalidatie accepteert Nederlandse duizendscheiding als een factor
duizend en rekent door (5), en de reviewpoort naar de offertevoorbereiding laat twee expliciet
afgekeurde reviews passeren (7). Elk van deze acht is een laag die zich gedraagt als een
afdwinging en er geen is — niet door slordigheid, maar doordat de haak op één plek ligt en de
aanroeper op een andere.

```
EINDOORDEEL SOFTWAREKWALITEIT = BEVINDINGEN (14)
```
