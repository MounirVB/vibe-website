# Review ronde 3 — gebied PRIVACY / AVG

Onafhankelijke review op §66 van `docs/strategisch-dossier/01-opdracht-final-completion.md`.
Opdracht: proberen de implementatie te laten falen, niet samenvatten.

Gemeten op werkboom `/Users/mounirvanbinsbergen/projects/vibe-wt-fase0`,
tak `impl/fase1-rapportengine-20261129`, HEAD `c5131223103ef2c9101e8638cb7a79bea5f4ca17`.
Werkboom bij aanvang: 1 gewijzigd en 2 ongevolgde bestanden van andere sessies
(`docs/strategisch-dossier/requirements.mjs`, `scripts/qa/reviewrol.mjs`,
`scripts/qa/test/reviewrol.test.mjs`) — niet van mij. Ik heb in de repository
niets gewijzigd behalve dit bestand.

**In dit rapport staat geen enkele persoonsgegevenswaarde.** Waar ik er een vond,
noem ik het bestand, de regel en de soort. De waarden in mijn eigen proeven zijn
door mij verzonnen.

---

## Wat ik heb gemeten

### 1 · De toetsen van mijn eigen gebied

```
$ node --test "scripts/qa/privacy/test/*.test.mjs"
...
▶ de keten levert een volledige rapportage zonder één extern verzoek
  ✔ er is geen enkele externe bron aangeroepen (0.491917ms)
  ✔ de vijf artefacten staan op schijf en de meta draagt geen contactveld (0.560833ms)
  ✔ GEEN contactgegeven van de aanvrager staat in de bytes op schijf (6.169708ms)
  ✔ de testadapters hebben de contactgegevens WEL — in het geheugen (0.207875ms)
  ✔ de PDF is bereikbaar via de ondertekende verwijzing (2.259917ms)
✔ de keten levert een volledige rapportage zonder één extern verzoek (2025.656875ms)
▶ verwijdering op verzoek, over de hele keten
  ✔ opzoeken op e-mailadres kan VANDAAG niet: geen meta draagt een sleutel (1.636042ms)
  ✔ alles van aanvrager A gaat weg, van B blijft alles staan (20.437042ms)
  ✔ er staat daarna NIETS van A meer op schijf of in het geheugen (2.096125ms)
  ✔ en WEL alles van B — anders meet deze controle niets (1.609542ms)
  ✔ de statusopvraging van een verwijderde rapportage geeft 404, niet een leeg 200 (1.225042ms)
  ✔ een nog geldige ondertekende verwijzing geeft na verwijdering 410 VERLOPEN (0.775583ms)
  ✔ NAAD · dezelfde aanvraag binnen het venster levert na verwijdering GEEN nieuwe rapportage op (1.009166ms)
✔ verwijdering op verzoek, over de hele keten (3813.056875ms)
▶ een geweigerde aanvraag laat toch een rapportage op schijf achter
  ✔ bij een volle wachtrij leveren de weigeringen MISLUKT-mappen op (2547.243125ms)
ℹ tests 93
ℹ suites 20
ℹ pass 93
ℹ fail 0
ℹ duration_ms 8548.187417
```

93/93 groen. De suite meet wat zij zegt te meten — alle bevindingen hieronder
liggen BUITEN het bereik van deze 93 toetsen, en dat is de kern van deze review.

### 2 · Waar de opslagwortel werkelijk ligt, en of git hem negeert

```
$ node -e "import('./api/rapport/opslag.js').then(...)"
WORTEL (zonder RAPPORT_OPSLAG) = /Users/mounirvanbinsbergen/projects/vibe-wt-fase0/.rapporten
ligt binnen de repo? true
git check-ignore .rapporten -> NIET GENEGEERD (exit 1)
```

```
$ grep -n "rapporten" .gitignore
14:# commit 23def60 — de sleutel plus 48 reisrapporten met PDF, HTML en JSON.
```

De enige opslagregel in `.gitignore` is `uitvoer/browserreizen/opslag/`.
`ls .rapporten` → `No such file or directory` (in deze checkout nog niet gevuld).

### 3 · Overleeft een gegeven de bewaartermijn? (eigen proef, buiten de repo)

Proef: twee rapportages, beide 30 dagen oud (verlopen). Bij B is `meta.json`
afgekapt op 120 bytes — de staat die ontstaat als een proces tijdens
`writeFileSync` wordt gedood.

```
$ node <scratchpad>/probe-verval.mjs
wortel = /var/folders/.../privprobe-M2wTJg

meta.json van B is nu afgekapt; lees(B) = null

voor het opruimen: [ '5Kklay90uTs8SE5ETZ5VXg', 'l16Wiqvb2juJHY5IATsdQg' ]
ruimVerlopenOp() -> { bekeken: 2, verwijderd: 1 }
na het opruimen : [ 'l16Wiqvb2juJHY5IATsdQg' ]
  A (nette meta): map bestaat = false
  B (kapotte meta): map bestaat = true · bestanden: meta.json, rapport.html, rapport.json, rapport.pdf

  B/rapport.pdf staat er NOG en bevat het adres: true

lijst() voor het beheerscherm: rapportages = 0 · overgeslagen = 1 · totaal = 0
```

### 4 · De bewaartermijnen als de instelknop verschuift

```
$ RAPPORT_BEWAARTERMIJN_MS=2592000000 node -e "...toetsTermijnen()..."
RAPPORT_BEWAARTERMIJN_MS=30 dagen -> ok = false
   BT1: de data vervalt na 30 dagen en de ondertekende verwijzing na 7 dagen. ...
   BT2: de bewaartermijn van de data is instelbaar (RAPPORT_BEWAARTERMIJN_MS) en die van de verwijzing niet. ...
   BT3: de bewaartermijn staat op 30 dagen, terwijl de mailtekst en de verlooppagina "zeven dagen" afdrukken. ...
ONBEREIKBAAR (plekken buiten het bewaarbeleid): 9 van 10
   - cli_momentopnamen | scripts/rapport/cli.mjs · uitvoer/rapporten/momentopnamen/
   - wachtrij_uitzonderingen | api/rapport/wachtrij.js · this.uitzonderingen (max 200)
   - mailadapter | api/adapters/mail.js · verzonden[] (testmodus)
   - crmadapter_lijst | api/adapters/crm.js · geregistreerd[] (testmodus)
   - crmadapter_statussen | api/adapters/crm.js · statussen (Map in een closure)
   - idempotentiekaart | api/rapport/index.js · idempotent (Map in een closure)
   - externe_crm | LEAD_EINDPUNT (dashboard.vibeenergy.nl)
   - maildienst | Resend (api.resend.com)
   - serverlog | api/server.js (schrapt email, naam en link) en scripts/dev-server.mjs (schrapt NIETS)
```

### 5 · De CRM-adapter in LIVE-modus (eigen proef, geen enkel extern verzoek)

Eigen `verstuur`-functie meegegeven; er is niets de machine uit gegaan.

```
$ node <scratchpad>/probe-crm.mjs
modus = live
externe aanroepen (eigen stub) = 3
crm.geregistreerd.length = 3
bewaarde sleutels per rij  = [ 'lead', 'verzoek', 'idempotentie', 'uitkomst', 'tijd' ]
verzoek draagt             = [ 'naam', 'email', 'telefoon' ]
lead.velden draagt         = [ 'naam', 'email', 'telefoon' ]

is er een bovengrens? zoek naar een shift/slice in crm.js:
129:    leeg() { geregistreerd.length = 0; statussen.clear(); },
133:      const idem = `lead-${createHash('sha256').update(String(lead.rapport_id)).digest('hex').slice(0, 24)}`;
```

### 6 · De privacypoort van het opleverpakket, met geplante gegevens

Drie bestanden in een wegwerpmap: een leadbestand met een adres op een echt
domein plus een Nederlands mobiel nummer, een PDF met een adres, en een
bestand met een naam plus een BSN-vormige reeks van negen cijfers.
Alle waarden door mij verzonnen.

```
$ node scripts/pakket.mjs --bron <scratchpad>/pakketproef --naam proef.zip --droog
PAKKET — 3 bestanden uit <scratchpad>/pakketproef

SECRETSCONTROLE
  schoon — geen geheim, geen sleutel, geen persoonsgegeven van een aanvrager
  toegelaten adressen, met de grond:
    proefpersoon@test.nl  — synthetisch toetsadres

MANIFEST — proef.zip
...
TOEGELATEN ADRESSEN. De controle heeft deze e-mailadressen doorgelaten,
met de grond erbij. Geen ervan is van een aanvrager:
  proefpersoon@test.nl               synthetisch toetsadres

SECRETSCONTROLE: schoon. Gescand op private keys, cloudsleutels, tokens,
verbindings-URLs met wachtwoord, toegewezen geheimen en e-mailadressen van
aanvragers. Binaire bestanden zijn niet op tekst gescand; zij zijn wel
gehasht en geteld.
```

### 7 · `veiligPad()` uit `vibe/chrome.js`, letterlijk gedraaid

```
$ node -e "<veiligPad() uit vibe/chrome.js>"
in  : /energieadvies?van=Dorpsstraat 12, 1234 AB Amsterdam&utm_campaign=proefpersoon@voorbeeld.invalid&email=weg@voorbeeld.invalid
uit : /energieadvies?van=Dorpsstraat 12, 1234 AB Amsterdam&utm_campaign=proefpersoon@voorbeeld.invalid
```

```
$ git ls-files -z '*.html' | xargs -0 grep -ln "page_url = location.href"
contact.html
energieadvies.html
```

### 8 · De elf voorzieningen van §46

```
$ grep -rn "inzage" api scripts aanvraag beheer docs | grep -v node_modules
<geen enkele treffer buiten scripts/authority — daar gaat het over
 "terinzagelegging" in Staatscourantpublicaties>

$ grep -rn "pseudonim|RAPPORT_PERSOONSSLEUTEL|aanvrager_sleutel|aanvragerSleutel|verwijderVoorSleutel" api scripts
api/rapport/opslag.js:252:export function verwijderVoorSleutel(zoeksleutel) {
scripts/qa/privacy/bewaarbeleid.mjs:380:export function aanvragerSleutel(email, ...
scripts/qa/privacy/inspecteer.mjs:131:  const s = aanvragerSleutel(email);
<geen aanroeper in api/ buiten de QA-laag>

$ grep -rln "multipart|multer|busboy|formidable|enctype" api scripts aanvraag beheer
<geen treffer>
$ grep -n "uploads" api/rapport/niveaus.js
11:   commerciële status, toegewezen medewerker, vervolgacties, documentuploads,
138:    uploads: [],
<geen schrijver, geen lezer, geen route>
```

### 9 · Dataminimalisatie op de publieke aanvraagroute

```
$ grep -n "VERBODEN_AANVRAAGVELDEN" -A 10 scripts/rapport/contracten.mjs
411:export const VERBODEN_AANVRAAGVELDEN = [
412-  'jaarverbruik', 'aansluitwaarde', 'kwartierdata', 'ean', 'verbruik',
413-  'meterstand', 'contractvermogen',
419-  'portefeuille_bestand', 'bestandspad', 'pad', 'bestand',

$ grep -noE 'name="[^"]+"|jaarverbruik|kwartierdata|aansluitwaarde' aanvraag/index.html
30:kwartierdata   31:aansluitwaarde   31:jaarverbruik     <- alleen in de lopende tekst
47:name="adres"  54:name="gemeente"  83:name="vastgoedtype"  89:name="rol"
98:name="doelstelling"  140:name="naam"  144:name="organisatie"
150:name="email"  154:name="telefoon"  161:name="website"   <- honeypot
```

### 10 · Echte persoonsgegevens in gecommitte bestanden

```
$ git ls-files -z | <binair uitgesloten> | xargs -0 grep -IhoE '<e-mailpatroon>' \
    | sort | uniq -c | sort -rn
<462 en 19 en 19 maal functionele postbussen op het eigen domein>
  16 <één adres op het echte domein test.nl>
  14 <adres op synthetisch.invalid>
  12 <één adres van een natuurlijk persoon op het eigen, LIVE domein>
   7 <adres op een echt .nl-domein van twee letters>
   4 <adres op evil.com>
   2 <twee adressen op het echte domein voorbeeld.nl>
...
$ git ls-files -z | <binair uitgesloten> | xargs -0 grep -IhoE '<telefoonpatroon>'
 473 <het eigen bedrijfsnummer>
   6 <één Nederlands 06-nummer in echt formaat>
$ git ls-files -z | <data/xml uitgesloten> | xargs -0 grep -IhoE '[0-9]{9}'
 441 <het eigen btw-nummer>    <- rechtspersoon, geen persoonsgegeven
   5 <publicatienummers uit de Staatscourant>
<geen BSN-achtige reeks die aan een persoon hangt>

$ python3 <lees de twee gevolgde momentopnamen>
uitvoer/rapporten/momentopnamen/dv1-58be9e8ad2d892c6.json
 aanvraag keys ['vastgoedtype', 'plaats', 'straat', 'huisnummer', 'synthetisch']
 synthetisch = False          <- een ECHT adres, git-gevolgd
 feiten: 21241 bytes, met verblijfsobject-, pand- en dakgegevens
$ git ls-files uitvoer/rapporten/
uitvoer/rapporten/momentopnamen/dv1-489a577fe2ab2563.json
uitvoer/rapporten/momentopnamen/dv1-58be9e8ad2d892c6.json
uitvoer/rapporten/rapport.html
uitvoer/rapporten/rapport.json
uitvoer/rapporten/rapport.pdf
$ grep -n "uitvoer/rapporten" .gitignore
<geen treffer>

$ head -1 data/voorbeeld/portefeuille-voorbeeld.csv
# VOORBEELDBESTAND — DE GEGEVENS IN DIT BESTAND ZIJN VERZONNEN.
$ grep -n "email|telefoon|naam" scripts/qa/privacy/synthetische-bronnen.mjs
290:    naam: `Synthetische Aanvrager ${merk}-${p.merker}`,
291:    email: `qa-${merk}-${p.merker}@synthetisch.invalid`,
297:    telefoon: 'synthetisch-geen-nummer',
```

### 11 · De herkansingsroute met `contact: null`

```
$ node -e "...naarLead({contact:null})..."
naarLead met contact=null -> OK, velden: vastgoedtype,correlatie
daarna: contact.email -> TypeError: Cannot read properties of null (reading 'email')
```

---

## Bevindingen

### 1 · KRITIEK · `.gitignore` dekt de STANDAARD opslagwortel niet — rapportages met adressen kunnen in git komen · GECONFIRMEERD

**`api/rapport/opslag.js:32-34`** en **`.gitignore:17`**

```js
/** Waar de rapportages staan. Buiten de repository, zodat ze niet in git komen. */
export const WORTEL = process.env.RAPPORT_OPSLAG
  || join(HIER, '..', '..', '.rapporten');
```

De commentaarregel is onwaar. `HIER` is `<repo>/api/rapport`, dus de standaard
wortel is `<repo>/.rapporten` — gemeten: `ligt binnen de repo? true`. En
`git check-ignore .rapporten` geeft exit 1: niet genegeerd. De enige
opslagregel in `.gitignore` is `uitvoer/browserreizen/opslag/`.

Dit is geen hypothetisch risico. `.gitignore:9-16` beschrijft dat het al één
keer is gebeurd: *"een `git add -A` nam 243 bestanden mee in commit 23def60 —
de sleutel plus 48 reisrapporten met PDF, HTML en JSON"*. De reparatie dekte
alleen het harnaspad, niet de standaard.

**Faalscenario.** Een ontwikkelaar of een operator start `api/server.js` of
`scripts/dev-server.mjs` zonder `RAPPORT_OPSLAG` te zetten — dat is de
gedocumenteerde standaard, dus de normale weg. De keten schrijft per
rapportage `meta.json`, `rapport.html` en `rapport.pdf` naar
`<repo>/.rapporten/<id>/`. De PDF en de HTML dragen het volledige pandadres;
bij een woonadres is dat een persoonsgegeven (de koptekst van `opslag.js:19-21`
zegt dat zelf). Eén `git add -A && git commit && git push` zet ze
onverwijderbaar in de geschiedenis van een repository die bovendien naar een
publieke host gaat. De bewaartermijn van zeven dagen geldt niet in git.

**Herstel.** `.rapporten/` in `.gitignore`, en de commentaarregel op :32
corrigeren of de standaard buiten de boom leggen (`join(tmpdir(), ...)` of een
harde eis dat `RAPPORT_OPSLAG` gezet is).

---

### 2 · HOOG · een rapportage met een onleesbare `meta.json` overleeft de bewaartermijn voor altijd · GECONFIRMEERD

**`api/rapport/opslag.js:241-246`**

```js
const meta = geldigId(naam) ? lees(naam) : null;
/* Een map zonder leesbare meta is geen rapportage van deze engine. Die
   laten wij staan: ... */
if (!meta) continue;
if (isVerlopen(meta, { nu })) { verwijder(naam); verwijderd += 1; }
```

Gemeten (proef 3): twee rapportages, beide 30 dagen oud. Bij B is `meta.json`
afgekapt. `ruimVerlopenOp()` gaf `{ bekeken: 2, verwijderd: 1 }`. De map van B
bleef volledig staan — `meta.json`, `rapport.html`, `rapport.json`,
`rapport.pdf` — en de PDF bevat nog het adres (`true`). `lijst()` gaf
`rapportages = 0 · overgeslagen = 1 · totaal = 0`: het beheerscherm toont de
rij niet, alleen een teller.

Daarmee is dit het gevraagde pad waarlangs een gegeven de bewaartermijn
overleeft: **permanent, onzichtbaar, en zonder bedieningsvlak**. `beheer.js`
heeft geen route die één rapportage op id verwijdert; `POST /ruim-op` roept
precies deze functie aan en slaat de map dus opnieuw over. Alleen handwerk op
het bestandssysteem haalt hem weg, en niemand weet dat hij er is.

**Hoe de kapotte meta ontstaat.** `werkBij()` op `opslag.js:107-113` schrijft
`meta.json` met één `writeFileSync` zonder tijdelijk bestand en zonder rename.
Wordt het proces daartussen afgebroken — een Railway-herdeploy, een OOM-kill,
een SIGTERM — dan staat er halve JSON. `lees()` vangt de parse-fout en geeft
`null` (`:104`), en vanaf dat moment is de rapportage uitgezonderd van het
bewaarbeleid. `werkBij()` wordt per rapportage vier keer aangeroepen
(`index.js:82, 98, 120, 339`), dus het venster is niet klein.

**Faalscenario.** Rapportage van een woonadres wordt opgemaakt; tijdens de
laatste `werkBij()` (de `geleverd`-stempel, `index.js:120`) herstart het
proces. Zeven dagen later meldt de opruimer netjes dat hij verlopen
rapportages heeft gewist; deze niet. Een jaar later ligt het adres er nog en
staat er in geen enkel overzicht dat het er is.

---

### 3 · HOOG · de privacypoort van het opleverpakket verklaart "schoon" terwijl er persoonsgegevens in zitten · GECONFIRMEERD

**`scripts/pakket.mjs:157-160`, `:192-215`, `:221`, `:261-265`** en de belofte in
**`scripts/eindoplevering.mjs:35`** (*"`pakket.mjs` scant elk bestand erin op
persoonsgegevens"*).

Gemeten (proef 6): drie bestanden met geplante gegevens → uitslag
`schoon — geen geheim, geen sleutel, geen persoonsgegeven van een aanvrager`.
Drie oorzaken, elk zelfstandig:

a. **De witte lijst verklaart echte domeinen synthetisch.**
   `ADRESGRONDEN:157-160` beroept zich op RFC 2606 voor `.invalid`, en zet in
   hetzelfde patroon `test\.nl` en `evil\.com`:
   ```js
   patroon: /@([^@\s]*\.)?(example\.(com|org|net)|test\.nl|evil\.com)$|\.invalid$/i,
   ```
   RFC 2606 en RFC 6761 reserveren `.test`, `.example`, `.invalid`,
   `.localhost` en `example.com/net/org`. `test.nl` en `evil.com` zijn
   gewone registreerbare namen onder een levende TLD. Een aanvragersadres op
   `test.nl` wordt dus doorgelaten EN verbatim in het MANIFEST afgedrukt dat
   mee in de ZIP gaat (`:331-337`).

b. **`PERSOONSGEGEVENS` kent alleen een e-mailadres** (`:192-215`, één item).
   Geen naam, geen telefoonnummer, geen BSN-vorm. Mijn `klant.txt` met een
   naam en een negencijferige reeks, en het mobiele nummer in `lead.txt`,
   gaven nul bevindingen.

c. **`BINAIR` slaat `.pdf` over** (`:221`, `scan()` op `:233-235`). Juist het
   artefact dat per definitie een adres en een titel draagt — de rapportage —
   wordt nooit op tekst gescand. De MANIFEST-tekst zegt dit wel ("Binaire
   bestanden zijn niet op tekst gescand"), maar de regel ernaast zegt
   "SECRETSCONTROLE: schoon ... e-mailadressen van aanvragers".

**Faalscenario.** `scripts/eindoplevering.mjs` kopieert onder andere
`uitvoer/voorbeelden-ronde3` (`:288`) en `uitvoer/browserreizen` (`:465`) in de
staging. Komt daar één echte rapportage-PDF of één logbestand met een
aanvragersadres op een van de witgelijste domeinen in, dan verlaat de ZIP het
huis met het stempel "schoon" erop, en de directie leest in het MANIFEST dat
de controle is uitgevoerd.

---

### 4 · HOOG · het aanvraagformulier op de site stuurt de VOLLEDIGE URL en referrer naar het CRM, ongefilterd · GECONFIRMEERD

**`scripts/seo/lib/sjabloon.mjs:1180-1181`**

```js
data.page_url = location.href;
data.referrer = document.referrer || '';
```

Geen `veiligPad()`, geen lengtegrens, geen filtering — terwijl
`vibe/chrome.js:548-563` precies voor dit doel bestaat ("Alleen het PAD, niet de
volledige URL met querystring: daar kan een adres of een naam in staan die
iemand uit een mail heeft geplakt"). Dit script staat in twee gevolgde,
gepubliceerde pagina's: `contact.html` en `energieadvies.html` (gemeten).

`data` gaat daarna integraal als JSON naar `EINDPUNT` (`:1191-1194`) en wordt
daar opgeslagen. De rapportage-keten is hier wél schoon:
`api/adapters/crm.js:51-55` zet `page_url` uit een eigen basis en
`referrer: null`. Het gat zit uitsluitend in de websiteformulieren.

**Faalscenario.** Een bezoeker krijgt van een collega een link gemaild:
`https://www.vibeenergy.nl/energieadvies?van=<woonadres>&email=<e-mailadres van die collega>`.
Hij vult het formulier in. `page_url` draagt dan het woonadres én het
e-mailadres van een DERDE die zelf nooit iets heeft ingevuld, en dat belandt
onverkort in het CRM-record. `referrer` draagt daarnaast de volledige externe
URL van de vorige pagina, inclusief een zoekopdracht.

---

### 5 · HOOG · `veiligPad()` filtert sleutels, geen waarden — een adres of e-mailadres reist mee met elk dataLayer-event · GECONFIRMEERD (en al bekend)

**`vibe/chrome.js:552-563`**

```js
var toegestaan = ['van', 'p', 'utm_source', 'utm_medium', 'utm_campaign'];
x.searchParams.forEach(function (v, k) {
  if (toegestaan.indexOf(k) >= 0) q.push(k + '=' + v);
});
```

Gemeten (proef 7): `?email=` wordt gestript, `?van=<volledig adres>` en
`?utm_campaign=<e-mailadres>` komen er onveranderd door. Via `attributie()`
(`:565-586`) wordt de uitkomst in `sessionStorage` (`vibe_attributie_v1`)
vastgelegd en reist hij als `landingspagina` mee met **élk** later event in de
sessie (`duw()` op `:588-600`).

Dit staat al als **HOOG-5** in
`docs/implementatie-fase0/acceptatie/acceptatie-beveiliging-privacy.md:220-250`,
met hetzelfde dreigingsmodel en dezelfde reproductie. Ik heb het onafhankelijk
herhaald en de code is **onveranderd**. Het voorgestelde herstel (`van`
valideren tegen het routeregister, `utm_*` begrenzen op een tekenklasse zonder
`@`) is niet uitgevoerd.

**Faalscenario.** Dezelfde geplakte link als bij bevinding 4. Hier gaat het
adres niet naar het eigen CRM maar naar de analyticsontvanger van `dataLayer`
— een derde partij — en bij elk volgend event opnieuw. Het acceptatiedocument
noteert zelf dat Consent Mode `analytics_storage: denied` de cookie blokkeert
en niet de verzending; dat deel is ook door mij NIET gemeten (geen
browserharnas).

---

### 6 · HOOG · `api/server.js` logt het e-mailadres van de ontvanger bij een maildienstfout · GECONFIRMEERD

**`api/server.js:229`**

```js
console.error(`[brochure] resend ${r.status} for ${payload.to}: ${JSON.stringify(body).slice(0, 300)}`);
```

`payload.to` is `[email]` bij de bezoekersmail (`:324`). Een array
interpoleert naar zijn elementen, dus de regel schrijft het e-mailadres van de
bezoeker letterlijk naar stderr. Daarnaast gaat `JSON.stringify(body)` mee —
het foutantwoord van de maildienst, dat het ontvangeradres doorgaans herhaalt.

Dit is precies de fout die de rapportage-keten wél heeft dichtgezet:
`api/server.js:99-106` schrapt `email`, `naam` en `link` uit de logcontext, met
de reden erbij. Die bescherming geldt alleen voor de rapportagelogger, niet
voor deze `console.error`. Het bewaarplekkenregister in
`scripts/qa/privacy/bewaarbeleid.mjs:346-352` beschrijft `api/server.js` als
*"schrapt email, naam en link"* en noteert bij `persoonsgegeven`:
*"vandaag geen"*. Dat is onjuist voor regel 229.

**Faalscenario.** Resend geeft 422 (ongeldig adres), 429 (quotum) of 5xx — alle
drie normaal verkeer. Per voorval staat één bezoekersadres in het
platformlogboek, waar geen bewaartermijn van dit systeem op zit
(`bewaarbeleid.mjs:351`: *"logrotatie van de omgeving; geen eigen termijn"*) en
waar iedereen met logtoegang bij kan.

---

### 7 · MIDDEL · de CRM-adapter bewaart in LIVE-modus élke lead met naam, e-mail en telefoon in het geheugen, zonder bovengrens · GECONFIRMEERD

**`api/adapters/crm.js:146-150`**

```js
const uit = await versturen(verzoek, idem);
geregistreerd.push({ lead, verzoek, idempotentie: idem, uitkomst: uit, tijd: ... });
```

Gemeten (proef 5): `modus = live`, drie leads → `geregistreerd.length = 3`,
en elke rij draagt `lead.velden` én `verzoek` met `naam`, `email`, `telefoon`.
Geen `shift()`, geen `slice`, geen termijn; alleen `leeg()` (`:129`) en die
wist álles in één keer.

Vergelijk: `api/adapters/mail.js:139-141` legt alleen in TESTmodus vast, en
`api/rapport/wachtrij.js:136` begrenst de uitzonderingen op 200. De
CRM-adapter doet beide niet.

Het register in `scripts/qa/privacy/bewaarbeleid.mjs:308-312` noemt deze plek
`api/adapters/crm.js · geregistreerd[] (testmodus)`. Dat onderschat hem: hij
vult zich ook — en vooral — in productie. Het register is daarmee zelf een
bevinding: de maatregel die moet opsommen waar gegevens achterblijven, mist
de productievariant van de grootste post.

**Faalscenario.** De keten draait met `CRM_MODUS=live`. Na duizend aanvragen
staat er een volledig klantenbestand in het procesgeheugen. Een
verwijderingsverzoek verwijdert de rapportage van schijf, maar
`verwijderAanvrager()` kan hier alleen bij als de aanroeper de adapter
meegeeft (`bewaarbeleid.mjs:584-591`) — en die aanroeper bestaat niet in
`api/`. Een heap-dump, een crashrapport of een debugsessie legt het bestand
bloot.

---

### 8 · MIDDEL · gegevensinzage ontbreekt, pseudonimisering bestaat maar is op niets aangesloten, veilige uploads ontbreken · GECONFIRMEERD

De eisenmatrix (`docs/strategisch-dossier/requirements.mjs:518`) stelt dat van
de elf voorzieningen van §46 er drie ontbreken. Onafhankelijk nagemeten:

| §46-voorziening | gemeten uitkomst |
|---|---|
| Dataminimalisatie | **AANWEZIG en afgedwongen** — `contracten.mjs:411-420` + `aanvraag.js:84-91`; het publieke formulier vraagt geen verbruiksveld (proef 9) |
| Doelbinding | **AANWEZIG** — `opslag.schoonAanvraag():85-99` is een toelatingslijst, niet een verbodslijst |
| Bewaartermijnen | **AANWEZIG, met drie eigen bevindingen** — zie bevinding 15 |
| Gegevensverwijdering | **HALF** — zie bevinding 9 |
| Rapportageverval | **AANWEZIG** — `uitgifte.mjs` + `isVerlopen()`; door de eigen toetsen gedekt (410 na verwijdering) |
| **Gegevensinzage** | **ONTBREEKT VOLLEDIG** — nul treffers op `inzage` in `api`, `scripts`, `aanvraag`, `beheer`; `beheer.js` heeft vijf routes en geen daarvan |
| Toegangscontrole | **AANWEZIG** — `sleutelgrendel()` met `timingSafeEqual` (`beheer.js:49-55, 76-92`); één uitzondering: `server.js:190` vergelijkt met `!==`, dus niet in constante tijd (gebied beveiliging) |
| Logging | **AANWEZIG maar lek** — zie bevinding 6; `scripts/dev-server.mjs:72` schrapt niets |
| **Pseudonimisering** | **HALF, en effectief ONTBREKEND** — `aanvragerSleutel()` bestaat alleen in `scripts/qa/privacy/bewaarbeleid.mjs:380-397` en heeft geen enkele aanroeper in `api/`. `opslag.maakAan():63-78` schrijft geen `aanvrager_sleutel`, dus `opslag.verwijderVoorSleutel():252-261` kan per definitie nooit matchen. De eigen toets bevestigt het: *"opzoeken op e-mailadres kan VANDAAG niet: geen meta draagt een sleutel"* — groen |
| **Veilige documentuploads** | **ONTBREEKT VOLLEDIG** — geen multipart-, multer-, busboy- of `enctype`-treffer; `api/rapport/niveaus.js:138` declareert `uploads: []` in het dossiermodel en niets schrijft of leest het ooit |
| Scheiding publiek/intern | **AANWEZIG** — `schoonAanvraag()` + de eigen toets "de meta draagt geen contactveld" |

**De matrix klopt in de uitkomst, niet in de formulering.** "Ontbreekt" is
voor inzage en uploads juist. Voor pseudonimisering is het misleidend
gunstig: de code is geschreven, getoetst (27 toetsen raken hem) en
onbereikbaar. Dat is het gevaarlijkste van de drie, want een latere lezer die
`aanvragerSleutel()` ziet staan, mag denken dat er gepseudonimiseerd wordt.

**Faalscenario (inzage).** Een aanvrager doet een beroep op artikel 15 AVG.
Er is geen route, geen script en geen beheerscherm dat op e-mailadres of naam
kan opzoeken wat er van hem is vastgelegd — en door bevinding 8 kan dat ook
niet, want geen rapportage draagt een sleutel. Het antwoord moet handmatig uit
`.rapporten`, het CRM-geheugen, het logboek en de externe diensten worden
samengeraapt, en het is niet aantoonbaar volledig.

---

### 9 · MIDDEL · gegevensverwijdering heeft geen bedieningsvlak — de enige implementatie zit in de QA-laag · GECONFIRMEERD

`scripts/qa/privacy/bewaarbeleid.mjs:528-635` (`verwijderAanvrager()`) is de
enige plek die een verwijderingsverzoek over de hele keten uitvoert, inclusief
nameting. Hij staat in `scripts/qa/` en wordt door niets in `api/` aangeroepen
(gemeten: geen import van `bewaarbeleid.mjs` buiten `scripts/qa/privacy/`).

Wat er in productie wél is:
`opslag.verwijder(id)` (`:221-226`, geen route), `ruimVerlopenOp()` (alleen
verlopen, en slaat kapotte meta's over — bevinding 2), en
`POST /api/intern/beheer/ruim-op` (`beheer.js:244-247`). Er is geen route die
één rapportage op id verwijdert en geen route die alles van één persoon
verwijdert. `beheer.js:21-24` noemt dat zelfs expliciet een keuze: *"er zit geen
route bij die een rapportage verwijdert die nog geldig is"*.

**Faalscenario.** Een aanvrager trekt zijn verzoek in en wil zijn gegevens weg.
De beheerder heeft geen knop. De enige weg is een ontwikkelaar die
`verwijderAanvrager()` met de hand aanroept, en die functie vereist dat je de
levende wachtrij en de levende adapters van het draaiende serverproces
meegeeft — wat vanuit een los script niet kan. In de praktijk wordt dus alleen
de map verwijderd en blijven het CRM-geheugen, de idempotentiekaart en het
logboek staan.

---

### 10 · MIDDEL · de herkansingsroute loopt vast op `contact.null`, registreert eerst een halve lead, en levert de belofte uit haar eigen commentaar nooit · GECONFIRMEERD

**`api/rapport/index.js:336-352`** geeft `contact: null` mee;
**`api/rapport/index.js:115-118`** leest `contact.email`.

Gemeten (proef 11): `naarLead({ contact: null })` slaagt en levert een lead met
alleen `vastgoedtype` en `correlatie`. Die wordt op `:113` aan
`crm.registreer()` gegeven — en dus in LIVE-modus in `geregistreerd[]`
geduwd (bevinding 7). Pas daarna volgt
`TypeError: Cannot read properties of null (reading 'email')`.

Gevolg: `POST /api/intern/beheer/herkans` geeft 500 met de ruwe
TypeError-tekst (`beheer.js:238-240`), en het zorgvuldig opgeschreven antwoord
op `index.js:346-351` — *"mail: niet verstuurd: de contactgegevens zijn bij het
aanmaken verwijderd ... actie_voor_beheerder: benader de aanvrager zelf"* —
bereikt nooit een beheerder. Het commentaar zegt: *"Dat hardop zeggen is
belangrijker dan het oplossen."* Het wordt niet hardop gezegd.

Bijkomend: `index.js:340` zet `status: opslag.STATUS.BEZIG`, en `BEZIG` bestaat
niet in `STATUS` (`opslag.js:39-44`). `JSON.stringify` laat een `undefined`
waarde vallen, dus de rapportage verliest haar `status`-veld.

**Faalscenario (privacy).** Een beheerder probeert een mislukte rapportage
drie keer te herkansen. Elke poging voegt een stub-lead met het `rapport_id`
toe aan de ongebonden `geregistreerd[]`-lijst, zet de `status` uit de meta, en
geeft hem een 500. Wordt de rapportage daarna verwijderd, dan blijven er drie
verwijzingen naar dat `rapport_id` in het geheugen staan — de post die het
register zelf `crmadapter_statussen` noemt en `gedekt: false`.

---

### 11 · MIDDEL · een echt, niet-synthetisch adres staat git-gevolgd in een momentopname buiten elke bewaartermijn · GECONFIRMEERD

**`uitvoer/rapporten/momentopnamen/dv1-58be9e8ad2d892c6.json`** (gevolgd), plus
`dv1-489a577fe2ab2563.json`, `rapport.html`, `rapport.json`, `rapport.pdf` in
dezelfde map.

Gemeten: `aanvraag` draagt `straat`, `huisnummer`, `plaats` en
`synthetisch: false` — dus een bestaand adres, geen merkerpand uit de
synthetische bronlaag. Daarnaast 21 kB `feiten` met verblijfsobject-, pand- en
dakgegevens en vbo-/pand-identificaties. `grep -n "uitvoer/rapporten"
.gitignore` → geen treffer.

Dit is exact de bewaarplek die het register zelf opvoert als
`cli_momentopnamen`, met `gedekt: false` en *"geen vervaltijd, geen opruimer;
deze map wordt bovendien door git gevolgd"* (`bewaarbeleid.mjs:282-288`). Het
is dus een bekende, niet-gerepareerde post — en nu met echte data erin.

Het betreft hier een bedrijvenlocatie en geen woonadres, en daarmee
waarschijnlijk geen persoonsgegeven. De **voorziening** faalt wel: er is niets
dat voorkomt dat de volgende `cli.mjs`-run een woonadres op dezelfde plek zet.
`api/rapport/index.js:49` roept `maakRapport(aanvraag, {})` aan zonder
`momentopnameMap`, dus de API schrijft er niet; de opdrachtregel wel.

**Faalscenario.** Iemand draait `scripts/rapport/cli.mjs` op een adres uit een
klantvraag om een probleem te reproduceren. De momentopname landt in
`uitvoer/rapporten/momentopnamen/`, is niet genegeerd, heeft geen vervaltijd en
gaat bij de volgende commit de geschiedenis in. De bewaartermijn van zeven
dagen raakt haar nooit.

---

### 12 · LAAG · de poort die een persoonsgegeven vindt, drukt het zelf af — en de ZIP draagt de doorgelaten adressen verbatim · GECONFIRMEERD

**`scripts/pakket.mjs:261-264`** versus **`:245-252`**

```js
// GEHEIMEN — met opzet zonder waarde:
waar: `regel ${...}`,   // "NOOIT de waarde zelf loggen: dan staat het geheim in
                        //  de uitvoer van de controle die het moest tegenhouden"
// PERSOONSGEGEVENS — met de waarde:
bevindingen.push({ soort: 'PERSOONSGEGEVEN', wat: p.naam, waar: t });
```

`v.waar` wordt op `:284` naar stdout geschreven. De redenering die voor
geheimen is opgeschreven, geldt één op één voor een persoonsgegeven en is daar
niet toegepast. Daarnaast zet `:331-337` elk toegelaten adres letterlijk in
`MANIFEST.txt`, en dat bestand gaat mee IN de ZIP (`:359`).

**Faalscenario.** De poort werkt zoals bedoeld en vindt een aanvragersadres in
een bestand. De operator doet `node scripts/pakket.mjs ... | tee uitslag.txt` —
precies de gewoonte die volgens `bewaarbeleid.mjs:701-717` eerder de
beheersleutel van de ontwikkelserver naar schijf schreef. Nu staat het
persoonsgegeven in de uitvoer van de controle die hem moest tegenhouden,
buiten elke bewaartermijn.

Van dezelfde soort, LAAG: `scripts/qa/privacy/inspecteer.mjs:137` drukt de
pseudonieme sleutel voluit af. Een pseudonym blijft een persoonsgegeven; in een
logbestand maakt het latere herleiding mogelijk zodra de peper bekend is.

---

### 13 · LAAG · testidentiteiten staan op niet-gereserveerde, echte domeinen · GECONFIRMEERD

De opdracht schrijft `@voorbeeld.invalid` voor. Gemeten in gevolgde bestanden:

| vindplaats | soort | domein gereserveerd? |
|---|---|---|
| `api/test/rapportketen.test.mjs:426` | e-mailadres + Nederlands 06-nummer in echt formaat | nee (`voorbeeld.nl`) |
| `api/test/api.test.mjs:102` | drie keer een aanvallersadres | nee (`evil.com`) |
| `intelligence/test/integratie/*` (14 bestanden), `scripts/seo/test/*` | één adres 16×, meer daarnaast | nee (`test.nl`) |
| `docs/implementatie-fase0/acceptatie/acceptatie-beveiliging-privacy.md:234-238` | adres in een voorbeeld-URL | nee (`voorbeeld.nl`, `weg.nl`) |

RFC 2606 en RFC 6761 reserveren `.test`, `.example`, `.invalid`, `.localhost`
en `example.com/net/org`. Geen van de bovenstaande namen valt daaronder; het
zijn registreerbare namen onder een levende TLD.

**Verzachtend en gemeten:** `api/test/rapportketen.test.mjs:28-29` zet
`MAIL_MODUS = 'test'` en `CRM_MODUS = 'test'` bovenaan het bestand, dus de
keten verstuurt daar niets. De adressen worden er alleen als tekenreeks
gebruikt. **Verzwarend:** diezelfde domeinen staan in de witte lijst van de
pakketpoort (bevinding 3a), dus de afwijking werkt door in de poort die
persoonsgegevens moet tegenhouden.

De eigen privacysuite doet het goed: `synthetische-bronnen.mjs:290-297` gebruikt
`@synthetisch.invalid` en `telefoon: 'synthetisch-geen-nummer'`, met in
`doorzet.test.mjs` een toets die beide afdwingt. `.invalid` is gereserveerd,
dus dat is materieel in orde — alleen niet de letterlijk voorgeschreven naam.

---

### 14 · LAAG · het e-mailadres van een natuurlijk persoon staat op het eigen, levende domein in drie gevolgde documenten · GECONFIRMEERD

`docs/vibe-web-brandbook-v1.md` (3×), `docs/vibe-page-archetypes-v1.md` (3×),
`docs/vibe-legacy-inconsistencies-v1.md` (4×).

Het betreft één adres van een natuurlijk persoon op `vibeenergy.nl`. In de
documenten staat het als het SUBJECT van een vastgelegd gebrek — de tekst zelf
benoemt het als *"persoonlijk e-mailadres"* in het contactblok van zeven oude
guides. Gemeten: het staat in geen enkele gevolgde `.html` van deze repository,
dus de gepubliceerde pagina's dragen het niet.

Blijft: een persoonsgegeven in gecommitte bestanden die in de oplevering
meegaan (`eindoplevering.mjs` kopieert `docs/`-materiaal), en de pakketpoort
laat het door op de grond "eigen adres van Vibe Energy"
(`pakket.mjs:153-156`) — een grond die niet onderscheidt tussen een functionele
postbus en een persoon.

---

### 15 · MIDDEL · de twee termijnen zijn niet aan elkaar gekoppeld; één omgevingsvariabele maakt de klanttekst onwaar · GECONFIRMEERD

Gemeten (proef 4) met `RAPPORT_BEWAARTERMIJN_MS=2592000000`:

```
BT1: de data vervalt na 30 dagen en de ondertekende verwijzing na 7 dagen.
BT2: de bewaartermijn van de data is instelbaar en die van de verwijzing niet.
BT3: de bewaartermijn staat op 30 dagen, terwijl de mailtekst en de verlooppagina
     "zeven dagen" afdrukken. Een van de twee liegt tegen de aanvrager.
```

`api/rapport/opslag.js:37` leest `RAPPORT_BEWAARTERMIJN_MS`;
`scripts/rapport/uitgifte.mjs` heeft `GELDIG_SECONDEN` hard in de code.
`api/adapters/mail.js:79` drukt de vervaldatum af en voegt eraan toe dat de
link daarna vervalt; `index.js:258-260` maakt bij **elke** statusopvraging een
NIEUWE verwijzing met een nieuwe vervaltijd, dus de link verloopt in de
praktijk helemaal niet zolang het `rapport_id` bekend is en de data er is.

De toetsen vangen dit correct — dit is geen gat in de meting maar in het
ontwerp: de bewaartermijn is "configureerbaar" zoals §46 vraagt, en precies
daardoor kan hij de klanttekst onwaar maken zonder dat iets de uitgifte
blokkeert.

**Faalscenario.** Iemand zet de termijn op 30 dagen om een supportvraag te
kunnen onderzoeken. Vanaf dat moment leest elke aanvrager in zijn mail dat de
rapportage met zijn pandadres na zeven dagen vervalt, terwijl zij 30 dagen
blijft staan en via een vers ondertekende link de hele periode bereikbaar is.

---

## Wat ik niet heb kunnen meten

1. **Of `test.nl`, `voorbeeld.nl`, `evil.com`, `weg.nl` en `y.nl` werkelijk
   geregistreerd en bezorgbaar zijn.** Reden: dat vraagt een DNS- of
   WHOIS-opvraging, en de opdracht verbiedt het aanspreken van externe
   diensten. Mijn uitspraak is beperkt tot wat ik zonder netwerk kan
   vaststellen: geen van die namen staat in de reserveringen van RFC 2606 of
   RFC 6761.
2. **Wat Resend en het CRM op `dashboard.vibeenergy.nl` bewaren.** Reden: buiten
   dit systeem, geen toegang, en geen externe aanroepen toegestaan. Het
   register noemt beide `gedekt: false`; dat heb ik overgenomen, niet gemeten.
3. **Of het dataLayer-lek van bevinding 5 in een echte browser afgaat, en of
   het ook afgaat bij `analytics_storage: denied`.** Reden: ik heb geen
   browserharnas gedraaid. Ik heb `veiligPad()` uit `vibe/chrome.js` letterlijk
   in node uitgevoerd; dat bewijst de functie, niet de verzending.
4. **Of er ooit rapportages in `<repo>/.rapporten` hebben gestaan in deze
   checkout.** Reden: de map bestaat hier niet (`ls .rapporten` → No such file
   or directory). Bevinding 1 is bewezen uit het pad plus `git check-ignore`,
   niet uit aanwezige bestanden.
5. **Het gedrag van de beheer- en uitgifteroutes tegen een lopende server.**
   Reden: er draaien andere sessies en werkbomen op deze machine; ik heb geen
   server gestart. Bevindingen 2, 7, 10 zijn bewezen met directe
   moduleproeven en codeanalyse, niet met HTTP-verzoeken.
6. **De volledige suite (`node scripts/toets.mjs`) en de mutatieproef.**
   Reden: door de opdracht verboden — er lopen meer reviewers tegelijk.
7. **Of `scripts/eindoplevering.mjs` in een echte run een rapportage-PDF of een
   logbestand met een aanvragersadres in de staging zet.** Reden: dat script
   weigert bij een vuile werkboom en schrijft 744 bestanden; uitvoeren zou de
   boom van andere reviewers raken. Bevinding 3 is bewezen op de poort zelf
   (`pakket.mjs --droog` op een eigen wegwerpmap), niet op een echte staging.
8. **Of de gevolgde momentopname van bevinding 11 een woonadres betreft.**
   Reden: vaststellen of dat pand een woonfunctie heeft vraagt een
   BAG-opvraging. In de `feiten` komt `woonfunctie` niet voor en het
   vastgoedtype is `logistiek`; dat maakt een woonadres onwaarschijnlijk maar
   niet uitgesloten.

---

## Eindoordeel

De kern van de rapportageketen is op dit punt beter gebouwd dan de meeste
lagen die ik heb gezien: `schoonAanvraag()` is een toelatingslijst en niet een
verbodslijst, de verboden aanvraagvelden worden bij de ingang hard geweigerd en
het publieke formulier vraagt werkelijk geen jaarverbruik, kwartierdata of EAN,
en de 93 eigen privacytoetsen meten wat zij beweren te meten — inclusief een
toets die openlijk vastlegt dat verwijderen op e-mailadres vandaag niet kan.
Dat eerlijke zelfonderzoek is de sterkste kant van dit gebied. De zwakke kant
is dat het onderzoek vrijwel nergens is omgezet in een maatregel: negen van de
tien bewaarplekken staan in het eigen register als niet-gedekt, en dat register
is bovendien zelf onvolledig — het onderschat de CRM-adapter als "testmodus",
noemt de logregel in `api/server.js:229` die een bezoekersadres wegschrijft
niet, en kent de rapportage met kapotte `meta.json` niet die het bewaarbeleid
permanent en onzichtbaar overleeft. Daarboven staan drie dingen die ik met
geplante gegevens heb laten falen: de standaard opslagwortel ligt binnen de
repository en wordt niet door `.gitignore` gedekt terwijl de commentaarregel
het tegendeel belooft en de geschiedenis dit ongeval al één keer kent; de
privacypoort van het opleverpakket verklaarde drie bestanden met een adres, een
telefoonnummer, een naam en een negencijferige reeks "schoon"; en de twee
gepubliceerde formulierpagina's sturen de volledige URL en referrer
ongefilterd naar het CRM, terwijl er in dezelfde codebasis een functie bestaat
die precies dat moet voorkomen. Van de elf voorzieningen van §46 bevestig ik
onafhankelijk dat gegevensinzage en veilige uploads volledig ontbreken; de
matrix noemt pseudonimisering ook ontbrekend, en materieel is dat juist, maar
de code ervoor bestaat wél en is op niets aangesloten — wat erger is dan
afwezigheid, omdat het bij een latere lezer de indruk wekt dat er
gepseudonimiseerd wordt. Ook gegevensverwijdering, dat de matrix als aanwezig
rekent, heeft in productie geen bedieningsvlak: de enige volledige
implementatie staat in de QA-laag en is van buiten een lopend serverproces niet
uitvoerbaar.

EINDOORDEEL PRIVACY = BEVINDINGEN (15)

Verdeling: KRITIEK 1 · HOOG 5 · MIDDEL 6 · LAAG 3.
Alle vijftien zijn GECONFIRMEERD; er zit geen VERMOEDEN tussen.
</content>
</invoke>
