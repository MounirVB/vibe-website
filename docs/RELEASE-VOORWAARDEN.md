# Releasevoorwaarden — Autonomous Round 3

Dit document bevat uitsluitend voorwaarden die **niet met code zijn op te
lossen**: zij vragen een handeling of een besluit buiten deze repository. Elke
voorwaarde noemt wat er is gemeten, wat er moet gebeuren, hoe je controleert
dat het is gelukt, en hoe je terugvalt als het niet lukt.

Niets in deze ronde is gepusht of uitgerold. `PUSHED = NO`, `DEPLOYED = NO`.

---

## V1 · `/aanvraag` bestaat niet in productie — BLOKKEREND

### Wat er is gemeten

Read-only op `www.vibeenergy.nl`, 1 december 2026:

| URL | uitkomst |
|---|---|
| `/netcongestie` | 200, 29.150 B |
| `/sectoren` | 200, 42.956 B |
| `/aanvraag` | **404**, 5.909 B |
| `/aanvraag/` | **404**, 5.909 B |
| `/aanvraag?van=netcongestie&rapportagetype=netcongestieanalyse` | **404**, 5.909 B |

En de oorzaak:

```
git ls-tree -r --name-only origin/main | grep -c '^aanvraag/'
0
```

De aanvraagreis staat alleen op deze branch. Zij is nooit uitgerold.

### Waarom dit blokkerend is

395 van de 448 pagina's dragen een knop naar `/aanvraag?…`. Zou alleen de
websitewijziging worden uitgerold zonder `aanvraag/`, dan krijgt **elke
bezoeker die op een conversieknop klikt een 404**. Dat is slechter dan de
situatie vóór deze ronde, waarin die knoppen naar `/contact` wezen.

### Wat er moet gebeuren

De uitrol is één push naar `main` van de hele repowortel — gemeten en
vastgelegd in `intelligence/docs/PRODUCTIE.md`: *"de repowortel is de webroot"*
en *"elke push naar `main` is een productiedeploy van de hele repowortel. Er is
geen filter op paden."*

De drie bestanden onder `aanvraag/` zitten daar automatisch bij, want
`railpack.json` sluit ze niet uit. Dat was op 1 december nog impliciet — de map
stond op geen van beide lijsten. Sinds 2 december staat `aanvraag` **expliciet**
in `PUBLIEKE_MAPPEN` van `scripts/publiek-artefact.mjs`, en die poort stond tot
dat moment op FAIL met precies deze melding:

```
ONGEDEKT  aanvraag/  <- voeg toe aan INTERNE_WORTELPADEN
ONGEDEKT  beheer/    <- voeg toe aan INTERNE_WORTELPADEN
ONGEDEKT  uitvoer/   <- voeg toe aan INTERNE_WORTELPADEN
FAIL  de excludelijst dekt elk intern bestand
```

De poort stelde dus voor om de aanvraagreis INTERN te maken — de uitkomst die
V1 tot een permanente 404 zou maken. Na de keuze (`aanvraag` publiek, `beheer`
en `uitvoer` intern, `railpack.json` bijgewerkt) staat zij op PASS met 865
bestanden publiek en 941 intern.

**Er is dus geen aparte handeling nodig — alleen de voorwaarde dat de
websitewijziging en `aanvraag/` in DEZELFDE push zitten.** Een gefaseerde
uitrol waarin eerst de pagina's en later de reis gaat, is de enige manier om
dit fout te doen.

### Controle na uitrol

```
curl -s -o /dev/null -w '%{http_code}\n' https://www.vibeenergy.nl/aanvraag
curl -s -o /dev/null -w '%{http_code}\n' https://www.vibeenergy.nl/aanvraag/
curl -s -o /dev/null -w '%{http_code} %{url_effective}\n' -L \
  'https://www.vibeenergy.nl/aanvraag?van=netcongestie&rapportagetype=netcongestieanalyse'
```

Verwacht: 200, 200, en 200 met de querystring intact in `url_effective`.

### Terugval

`git revert` van de uitrolcommit en opnieuw pushen. De conversie-integratie is
bovendien zelf terugdraaibaar:

```
node scripts/seo/integreer-conversie.mjs --terug --schrijf
node scripts/seo/classificeer.mjs --stil
```

Gemeten in deze sessie: 395 → 0 → 395, en de 393 pagina's die al waren
aangesloten kwamen **byte-identiek** terug. Let op: `--terug` zonder
`--schrijf` is een droogloop en raakt geen bestand.

---

## V2 · Het URL-gedrag van `/aanvraag` — BEANTWOORD, geen voorwaarde meer

Deze stond in de vorige oplevering als open vraag. Hij is nu gemeten.

### De host

Er staat **geen hostingconfiguratie in deze repository**: geen `_redirects`,
geen `_headers`, geen `nginx.conf`, geen `Caddyfile`. Alleen `railpack.json`
met `{"provider":"staticfile"}`, dat volgens
`intelligence/docs/PRODUCTIE.md` Caddy oplevert met de repowortel als webroot.

### De reproductie

Caddy 2.11.7 lokaal, met de webroot zoals `railpack.json` hem oplevert (de
repowortel minus de exclude-lijst). De exacte `try_files` van de provider staat
niet in de repo, dus zijn twee configuraties getoetst:

| | `try_files` |
|---|---|
| A | `{path}` `{path}.html` `{path}/index.html` |
| B | `{path}` `{path}.html` |

Beide reproduceren **alle** bekende productiefeiten:

| URL | productie | variant A | variant B |
|---|---|---|---|
| `/contact` | 200 | 200 | 200 |
| `/contact/` | 404 | 404 | 404 |
| onbekend pad | 404, 5.909 B | 404, 5.909 B | 404, 5.909 B |

De 404 is in alle drie de gevallen **exact 5.909 bytes**. De varianten zijn op
de productiemetingen dus niet te onderscheiden.

### Het enige verschil, en waarom het niets uitmaakt

| URL | variant A | variant B |
|---|---|---|
| `/aanvraag` | 200 | **308** naar `/aanvraag/` → 200 |

Een 308 behoudt methode én querystring. Gemeten onder variant B:

```
GET /aanvraag?van=netcongestie&p=netcongestie&intentie=netcongestie
    &rapportagetype=netcongestieanalyse
  -> 308  Location: /aanvraag/?van=netcongestie&p=netcongestie
                     &intentie=netcongestie&rapportagetype=netcongestieanalyse
  -> 200, 10.483 B
```

**De herkomst en het rapportagetype overleven de doorverwijzing volledig.**
Onder beide varianten komt de bezoeker met zijn context aan.

### Blijvende bewaking

`scripts/seo/test/hostregels.test.mjs` legt elke uitgegeven `ctaUrl` tegen de
werkelijke bestandsboom, onder **beide** varianten. Een bestemming die 404 zou
geven, valt daar om vóór de uitrol. De regels zelf staan als zuivere functie in
`scripts/seo/lib/hostregels.mjs`, met de metingen in de kop.

---

## V3 · De Capaciteitskaart op een openbare pagina — DIRECTIEBESLUIT

### Wat er is vastgelegd

`PER_GEBRUIKSVORM` in `scripts/rapport/capaciteit/bron.mjs` scheidt vier
toepassingen:

| | toepassing | uitkomst |
|---|---|---|
| A | het **aanbieden** van een netcongestieanalyse | TOEGESTAAN |
| B | het **verwerken** van de gegevens | TOEGESTAAN |
| C | **openbaar herpubliceren** | GEWEIGERD |
| D | verwerken in een **klantrapport** | TOEGESTAAN |

A vraagt geen toestemming van de bronhouder: de voorwaarden van de bron gaan
over de gegevens, niet over het recht een dienst te verkopen. De vlag
`netcongestieanalyse` staat daarom aan en zestien pagina's dragen de dienstnaam
op hun knop.

### De voorwaarde die blijft

Op een openbare pagina komt **geen cijfer, geen kleur, geen gebiedsnaam en geen
wachtrij** uit deze bron. Gemeten op 1 december 2026 over alle openbare HTML:
nul pagina's dragen een legendastring van de bron, nul een gebiedsnaam, en nul
van de 423 knopteksten bevat een verboden woord.
`scripts/seo/test/bronwaarden-openbaar.test.mjs` bewaakt dat.

### Wat directie kan besluiten

Wil Vibe de congestiestatus **wél** op een openbare regiopagina zetten — en dat
is wat een datagedreven geografische SEO-as commercieel waard zou maken — dan
is daarvoor een schriftelijke bevestiging van de rechthebbende nodig. Die is
niet gemeten en wordt hier niet aangenomen.

### Terugval

Gaat `KLANTRAPPORT` ooit op GEWEIGERD, dan valt de **belofte** weg en moet de
vlag terug naar `aan: false`. Het aanbieden blijft dan toegestaan, maar er is
niets te leveren. `capaciteit/test/naden.test.mjs` bewaakt die afhankelijkheid
expliciet.

---

## V4 · De capaciteitsvoorraad staat niet in de repository — OPERATIONEEL

De zes bronbestanden van de Capaciteitskaart zijn samen ruim 100 MB; gemeten
`.sync/capaciteit/voorraad.json` is 123.563.169 B. Die map staat in
`.gitignore` en gaat dus **niet** mee in een uitrol.

Een productieomgeving die rapportages uitgeeft, moet de voorraad zelf
onderhouden:

```
node scripts/sync/cli.mjs capaciteit-vernieuwen
```

Zonder voorraad is de congestiestatus `ONBEKEND` **met de reden**, en
uitdrukkelijk niet "geen congestie". Dat is gebouwd en getoetst; een rapportage
valt dus niet om, zij levert minder.

### Terugval

Geen. Dit is een vooruitgang ten opzichte van per rapportage ophalen, wat §20
verbiedt en wat de privacy-ketentoets (nul externe verzoeken) rood maakte.

---

## V5 · De gebiedsprofielen: 342 van de 342 — OPERATIONEEL

`data/gebiedsprofielen/` wordt opgebouwd met

```
node scripts/rapport/gebiedsprofielen/cli.mjs --alles
node scripts/rapport/gebiedsprofielen/cli.mjs --verouderd            # wat moet opnieuw
node scripts/rapport/gebiedsprofielen/cli.mjs --verouderd --vernieuwen
```

Gemeten kosten, sequentieel: Groningen (119.223 panden) 218 s, Heerenveen
(38.188) 104 s, Zeewolde (20.272) 69 s, Veendam (19.644) 10 s. De grenzen
kosten één verzoek voor alle 342 gemeenten, de zonbulk één voor alle 361.

Zonder profiel valt de engine terug op de telling per rapportage — gemeten voor
Groningen 218 s tegen 719 ms met profiel. Een rapportage werkt dus wel, maar
langzaam.

**De verouderingsregel hangt aan de INVOER en niet aan een klok**: ontbreekt,
andere jaargang, opgeheven gemeente, te weinig velden, of een profielVORM die
niet meer de huidige is. Een dagelijkse klok zou 342 gemeenten voor niets
herbouwen.

### De tijdslimiet is de beperkende factor — gemeten 2 december 2026

`RAPPORT_GEBIED_TIMEOUT_MS` staat standaard op **30.000 ms** met twee pogingen,
dus 60 s per gemeente. Dat is te kort voor de grootste, en dat is zichtbaar
gemeten:

| gemeente | panden | met 30 s | met 120 s | met 600 s |
|---|---|---|---|---|
| Súdwest-Fryslân | 69.426 | timeout | **bewaard** in 298.579 ms | — |
| Hollands Kroon | 46.213 | timeout | **bewaard** in 136.480 ms | — |
| Leidschendam-Voorburg | 34.257 | timeout | **bewaard** in 39.635 ms | — |
| **Rotterdam** | — | timeout | timeout, 240.010 ms | **bewaard** in 1.245.618 ms |

Een productieomgeving die de voorraad opbouwt, zet dus:

```
RAPPORT_GEBIED_TIMEOUT_MS=120000   node scripts/rapport/gebiedsprofielen/cli.mjs --verouderd --vernieuwen --aantal 25
```

Een ruimere limiet is voor de bron **minder** belastend dan herhaald opnieuw
proberen: één verzoek dat 298 s mag duren vervangt vier verzoeken die alle vier
na 60 s worden afgebroken.

### ROTTERDAM IS GEBOUWD — deze paragraaf is op 3 december 2026 HERZIEN

Hier stond: *"Rotterdam haalt het ook met 240 s niet. Dat is geen afregeling
maar een grens van de telroute."* **Die conclusie was te snel getrokken.**

Gemeten op 3 december 2026 met `RAPPORT_GEBIED_TIMEOUT_MS=600000`:

```
1/1  GM0599 Rotterdam     1.245.618 ms  bewaard
```

Daarna geeft `--verouderd` **0 van 342**. De voorraad is dus VOLLEDIG: 342 van
de 342 gemeenten dragen een profiel.

**Wat er is weerlegd, en wat niet.** Weerlegd is dat de telroute een harde
grens heeft die Rotterdam onbereikbaar maakt; het was een afregeling, en met
twee pogingen van 600 s haalt hij het. **Niet** weerlegd is dat Rotterdam duur
is: 1.245.618 ms is ruim twintig minuten, tegen 298 s voor de eerstvolgende
zwaarste gemeente. Dat is een factor vier op de duurste gemeente van het land.

**De les voor een productieomgeving.** Zet de limiet ruim en bouw de voorraad
sequentieel op; een uurlijkse herbouw van Rotterdam is zinloos, want de
verouderingsregel hangt aan de INVOER en niet aan een klok. Zie het kostenmodel
(`docs/strategisch-dossier/kostenmodel.md`) voor de verwerkingstijden.

### Een vormwijziging kost GEEN bronbelasting

Krijgt het profiel een nieuw veld, dan verouderen alle bestanden op reden
`VORM`. Dat vraagt geen herbouw:

```
node scripts/rapport/gebiedsprofielen/cli.mjs --migreer       # nul verzoeken
node scripts/rapport/gebiedsprofielen/cli.mjs --migreer --droog  # eerst kijken
```

De migratie mag ALLEEN afleiden wat al in het bestand staat en weigert anders —
een migratie die iets verzint, maakt van een gemeten bestand een geschat
bestand zonder dat iemand dat ziet.

### Terugval

Geen. De map is additief; een ontbrekend profiel is een geldige toestand met
een gemeten gevolg.

---

## V6 · Het dashboard is in productie niet bereikbaar — DIRECTIEBESLUIT

### Wat er is gemeten

`beheer/` draagt drie getrackte bestanden: `index.html`, `beheer.css`,
`beheer.js`. Tot 2 december viel de map buiten beide lijsten van
`scripts/publiek-artefact.mjs`, waardoor die poort op FAIL stond.

### De keuze die is gemaakt, en waarom zij omkeerbaar is

`beheer` staat nu in `INTERNE_WORTELPADEN` en in de excludelijst van
`railpack.json`. **Gevolg: na een uitrol geeft `/beheer` een 404.** Dat is de
voorzichtige stand en met opzet: de gegevens achter het dashboard zitten achter
de beveiligde API, maar de schil zelf staat dan op een voorspelbaar adres en
verraadt de inrichting. Of dat acceptabel is, is geen technische afweging.

### Wat directie kan besluiten

Drie wegen, in toenemende kosten:

1. **Laten staan.** Het dashboard wordt lokaal of via een tunnel gebruikt. Nul
   werk, en de huidige stand.
2. **Publiek maken.** Eén regel: `beheer` van `INTERNE_WORTELPADEN` naar
   `PUBLIEKE_MAPPEN`, daarna `railpack.json` bijwerken tot de poort weer PASS
   geeft. De schil is dan openbaar; de API blijft de enige toegangspoort tot
   gegevens.
3. **Eigen beschermde dienst.** De schil krijgt zijn eigen Railway-service met
   authenticatie aan de rand. Dat is een hostingwijziging en valt buiten de
   toegestane handelingen van deze ronde.

### Controle na uitrol

```
curl -s -o /dev/null -w '%{http_code}\n' https://www.vibeenergy.nl/beheer/
```

Verwacht onder de huidige keuze: 404. Geeft dit 200, dan is de excludelijst uit
de pas gelopen en meldt `node scripts/publiek-artefact.mjs` dat ook.

### Terugval

De keuze is één lijstregel plus `railpack.json`; de poort dwingt af dat die
twee niet uiteenlopen.

---

## V7 · Een beheersleutel staat in de historie van commit `23def60` — BLOKKEREND

### Wat er is gemeten

Een `git add -A` in deze ronde heeft een beheersleutel en 243 andere bestanden
in commit `23def60` gezet. De sleutel is daarna uit de index gehaald, de opslag
is naar buiten de werkboom verplaatst en er staat een `.gitignore`-regel. **De
sleutel staat nog in de historie van die commit.**

`.github/workflows/poort.yml` zegt over deze repository, letterlijk: *"Deze
repository is PUBLIEK. Een gecommit geheim is dus onmiddellijk openbaar, en
rouleren is de enige herstelactie."*

### Waarom dit blokkerend is

`PUSHED = NO`. Zolang er niet is gepusht, is de sleutel niet openbaar. Eén push
van de huidige branchhistorie maakt hem dat wél, onmiddellijk en onherstelbaar.

### Wat er moet gebeuren — en wat ik niet heb gedaan

Twee wegen, en beide vragen een expliciete opdracht:

1. **De sleutel rouleren.** Dan maakt de historie niet meer uit. Dit is de
   enige weg die werkt als de commit ooit ergens anders terecht is gekomen.
2. **De historie herschrijven** (`git rebase`/`filter-repo` over `23def60`).
   Dat is een destructieve Git-operatie; §78 verbiedt die zonder afzonderlijke
   goedkeuring, en ik heb hem dus niet uitgevoerd.

### Controle

```
git log --all --oneline | grep 23def60
git show --stat 23def60 | head
```

### Terugval

Rouleren is de terugval én de voorkeursweg. Een herschreven historie zonder
rotatie laat de sleutel geldig.

---

## V8 · ~~De apex weigert echte browsers~~ — WEERLEGD, NIET BLOKKEREND

> **Deze voorwaarde is op 3 december 2026 gemeten en weerlegd.** Zij stond hier
> als BLOKKEREND. De oorspronkelijke tekst stelde: *"Iemand die `vibeenergy.nl`
> in zijn adresbalk typt — zonder `www` — krijgt een 403 of een 400."* Dat is
> met een echte browser nagemeten en het is **niet waar**. De weerlegging staat
> hieronder, en de hele redenering erbij, want zij is drie keer achter elkaar
> fout gegaan en dat is zelf het leerstuk.

### De meting die hem weerlegt

Een echte Chrome (`/Applications/Google Chrome.app`), headless maar met een
volledig browserprofiel, via het debugprotocol op deze machine:

```
https://vibeenergy.nl/
   omleiding  301  https://vibeenergy.nl/  →  https://www.vibeenergy.nl/   (server=nginx)
   document   200  https://www.vibeenergy.nl/                              (server=railway-hikari)
```

Een bezoeker die `vibeenergy.nl` intypt, komt dus met **200** op de site. De
nginx van de oude hosting leidt hem netjes door naar Railway.

### Waar de 403 dan wel vandaan kwam

De oorspronkelijke bevinding kwam uit `fetch` met een **meegegeven**
User-Agent. Die metingen zijn juist — ze zijn alleen over iets anders:

| client | uitkomst op de apex |
|---|---|
| `curl/8` | **301** → `https://www.vibeenergy.nl/` |
| Chrome 131 UA, volledig (macOS, Linux, Windows) | **403**, nginx-pagina van 548 bytes |
| Firefox 124 / 130 UA | **400** |
| Chrome 131 UA, afgekort of tweedelig | **301** |
| onschuldige UA van 117 tekens | **301** |
| Googlebot, Bingbot, Safari, iOS, Android | **301** |
| **echte Chrome via CDP** | **301 → 200** |

Het is geen versiegrens, geen lengtegrens en geen WAF-regel tegen browsers.
Volledige browserkoppen meesturen (`sec-ch-ua`, `Sec-Fetch-*`,
`Accept-Language`, `Upgrade-Insecure-Requests`) hielp **niet**. Wat het filter
weigert is een *volledige browser-User-Agent zonder bijbehorend TLS- en
HTTP/2-profiel* — oftewel precies wat een HTTP-client met een gespoofde UA is.
Dat is een botfilter dat doet waarvoor het bestaat.

### Wie wat antwoordt — read-only gemeten

```
vibeenergy.nl        A 213.249.67.37   AAAA 2a01:448:2001::37
                     NS nsn1/nsn2.mijndomein.nl
                     reverse server027.mijndomeinhosting.nl
                     cert CN=vibeenergy.nl (Let's Encrypt, SAN alleen die naam, notAfter 24 jan 2027)
                     server: nginx
www.vibeenergy.nl    CNAME 5x4susef.up.railway.app
                     cert CN=www.vibeenergy.nl
                     server: railway-hikari   x-railway-edge: ams1
```

De apex staat dus nog bij de oude hoster en `www` op Railway. Dat is een feit
over de infrastructuur, geen defect: de omleiding werkt.

### Wat de echte bevinding is

**Het meetinstrument deed een uitspraak over iets wat het niet nabootste.**
`scripts/seo/qa-host.mjs` stond op `EINDOORDEEL HOST = FAIL` met vier
bevindingen van de vorm *"legitiem verkeer wordt geweigerd"*, en op die vier
bevindingen stond deze releasevoorwaarde. De poort had met `fetch` gemeten en
over bezoekers geconcludeerd.

Dat is hier **drie keer** misgegaan, en elke correctie maakte de bewering
scherper in plaats van zwakker:

1. eerst *"de apex geeft 400 aan moderne Firefox"* — Chrome kreeg zogenaamd 301;
2. toen bleek die Chrome-meting een tweedelige versiestring te gebruiken die
   geen echte browser verstuurt, en werd het *"grofweg alle Chrome-bezoekers"*;
3. nu blijkt dat geen van die metingen een bezoeker nabootste.

De poort is daarop verbouwd (3 december 2026):

- de UA-matrix blijft, maar schrijft in `filtertreffers` en niet in `fouten`;
- een nieuwe sectie 5 meet de apex met een **echte browser** en die draagt het
  eindoordeel;
- zonder browser is het antwoord **NIET GEMETEN** — niet PASS en niet FAIL;
- nul antwoorden uit de browser is een *mislukte meting*, geen weigering. Die
  tak staat er omdat de eerste versie van de browserproef met het BROWSERdoel
  verbond in plaats van met een PAGEdoel; `Page.navigate` doet daar niets, en
  die proef zag nul documentantwoorden. Had het script dat als weigering
  gelezen, dan had een kapotte meting de oude conclusie bevestigd.

`scripts/seo/test/qa-host-conclusie.test.mjs` pint alle vier vast, met de
weerlegging in de faalboodschap.

Gemeten na de verbouwing: `EINDOORDEEL HOST = PASS`.

### Wat hiervan overblijft als aanbeveling — niet blokkerend

De apex naar Railway laten wijzen blijft **netter**: één host, één certificaat,
geen extra hop en geen filter van een derde partij in de weg. Twee redenen om
het te doen, en geen van beide blokkeert een release:

1. de omleiding kost een extra TLS-handshake bij een hoster die de site
   verder niet meer bedient;
2. het filter is niet van ons en kan veranderen zonder dat iemand het merkt.

Dat is een **DNS-wijziging** en die staat onder "niet toegestaan zonder
aantoonbaar bestaande bevoegdheid". Niet uitgevoerd; alleen read-only gemeten.

### Controle — met een echte browser, niet met curl

```
node scripts/seo/qa-host.mjs
```

Verwacht: sectie 5 geeft `301 → 200` naar `www.vibeenergy.nl` en
`EINDOORDEEL HOST = PASS`. Draait er geen Chrome op de machine, dan meldt de
poort `[NIET GEMETEN]`; dat is géén PASS en de UA-matrix vult het niet in.

Met `curl -A "<volledige Chrome-UA>"` een 403 krijgen is **verwacht gedrag** en
geen regressie. Wie dat wil toetsen, draait de poort.

---

## Wat er NIET in dit document staat

Alles wat met code is opgelost, staat in de commitberichten en in de koppen van
de betrokken bestanden, met de meting erbij. Dit document is uitsluitend voor
wat een mens moet doen of besluiten.

---

## V9 · De aanvraagpagina weet in productie niet waar de API staat — BLOKKEREND

### Wat er is gemeten

`aanvraag/aanvraag.js:30` bepaalt zijn eigen API-adres zo:

```js
var API = (window.VIBE_API || '') + '/api/public/site';
```

`window.VIBE_API` wordt **nergens in deze repository gezet** — gemeten met een
grep over alle `.js`, `.html` en `.mjs`: twee treffers, en dat zijn de regel
hierboven en een commentaar in `scripts/seo/audit.mjs` dat hem aanhaalt. De
terugval is dus de lege string, en dat betekent: dezelfde origin als de pagina.

Read-only op productie, 3 december 2026:

```
POST https://www.vibeenergy.nl/api/public/site/adres   404  text/html
POST https://www.vibeenergy.nl/aanvraag                404  text/html
```

De tweede 404 is V1 — de aanvraagreis staat niet op `origin/main`. De eerste is
deze voorwaarde: de origin die de pagina na een uitrol zou krijgen, is de
STATISCHE host, en daar staat geen API. Dat volgt uit ADR-001 en uit
`railpack.json`, dat `api/**` uitsluit.

### Waarom dit blokkerend is, en waarom het aan V1 vastzit

Deze twee voorwaarden zien er los uit en zijn één probleem. Zolang V1 niet is
opgelost geeft `/aanvraag` een 404 en komt niemand bij het formulier. Op het
moment dat V1 wél wordt opgelost, is het formulier er — en dan doet het zijn
eerste verzoek naar een pad dat 404 geeft.

Wat de bezoeker dan ziet, is niet een foutmelding over een server. `aanvraag.js`
leest een niet-JSON-antwoord als "geen treffer" en toont:

> Dit adres is niet teruggevonden. Controleert u de straat en de plaats.

Dus: **elke** bezoeker die een geldig adres intypt, krijgt te horen dat zijn
adres niet bestaat. Dat is stiller en schadelijker dan een 500, want het leest
als een fout van de bezoeker.

### Waarom geen enkele poort dit heeft gezien

Omdat lokaal beide lagen op één origin staan. `scripts/dev-server.mjs` monteert
de statische bestanden én de API op `127.0.0.1`, en `scripts/start.mjs` doet
hetzelfde. De lege terugval is daar de JUISTE waarde, en elke browserreis slaagt.
De productie-origin komt in `start.mjs` nul keer voor.

Gevonden door de onafhankelijke architectuurreview van §66; zie
`uitvoer/reviews-ronde3/05-architectuur.md` en bevinding 9 in
`docs/strategisch-dossier/reviewbevindingen.md`.

### Wat er moet gebeuren — niet door mij uitgevoerd

Er is een keuze te maken, en zij is van de directie omdat zij over hosting gaat:

1. **De API achter dezelfde origin zetten** met een reverse proxy, zodat
   `/api/public/site/*` op `www.vibeenergy.nl` bij de API-service uitkomt. Dan
   blijft de lege terugval juist en verandert er niets in de pagina. Dit is de
   enige variant zonder CORS.
2. **`window.VIBE_API` vullen** met de API-origin, in een klein script vóór
   `aanvraag.js`. Dan is CORS nodig op de API voor de website-origin, en de
   API-origin staat vanaf dat moment in de publieke paginabron.

Variant 1 is te prefereren: hij houdt de API-origin uit de paginabron en vraagt
geen CORS. Welke van de twee het wordt, bepaalt of er nog een wijziging in de
repository nodig is.

### Controle na de wijziging

```
curl -s -o /dev/null -w '%{http_code}\n' -X POST \
  -H 'Content-Type: application/json' -d '{"query":"Damstraat 1 Amsterdam"}' \
  https://www.vibeenergy.nl/api/public/site/adres
```

Verwacht: **200** met `application/json`. En daarna de aanvraagreis in een echte
browser, met een geldig adres: er hoort een adreskeuze te verschijnen en niet
"Dit adres is niet teruggevonden".

### Terugval

Geen wijziging in deze repository nodig bij variant 1; bij variant 2 is het één
regel die eruit kan. De statische site werkt in beide gevallen door — alleen de
aanvraagweg hangt hieraan.

---

## V10 · De API is niet uit zijn eigen map te bouwen — NIET BLOKKEREND, WEL VOOR EEN HERBOUW

### Wat er is gemeten

`api/server.js` importeert twaalf keer uit `../../scripts/**`, en die modules
lezen `data/**`. `railpack.json` sluit `api/**`, `scripts/**` én `data/**` uit,
en er is geen tweede bouwconfiguratie: geen `api/railpack.json`, geen
`railway.json`, geen `Procfile`, geen `Dockerfile`.

Met `api/` als root gereproduceerd door de architectuurreview:
`ERR_MODULE_NOT_FOUND …/scripts/rapport/engine.mjs`, vóór `listen()`.

### Waarom dit niet blokkerend is

De API draait vandaag: `/health` antwoordt 200. Hij is dus ergens anders
gebouwd dan uit deze mapstructuur, en die opstelling werkt. Deze bevinding gaat
over wat er gebeurt bij een HERBOUW of een nieuwe service — niet over de
huidige werking.

Daarom staat hij hier als voorwaarde voor een herbouw en niet als blokkade voor
deze oplevering. ADR-001 beweert dat alle drie de lagen er al staan; voor de
API-laag geldt dat voor de CODE en niet voor de BOUW.

### Wat er moet gebeuren

Vastleggen welke root en welke include-lijst de API-service werkelijk gebruikt,
en die als bestand in de repository zetten in plaats van als instelling in een
dienst. Zolang dat er niet staat, is de API-service niet reproduceerbaar.

---

## V11 · Zesentwintig pandadressen in de lokale historie — BLOKKEREND VOOR EEN PUSH

### Wat er is gemeten

Op 4 december 2026, in commit `1a48485`:

```
git show 1a48485:./uitvoer/bladbeeld/basislijn.json | grep -c '"titel"'   → 26
git show 1a48485:./uitvoer/bladbeeld/basislijn.json | grep -c '/Users/'   → 1
```

De `titel` van een rapportage **is** het pandadres. In dat bestand stonden er
zesentwintig, waaronder `Havenstraat 7B-1` en `van Beethovenstraat 4A-20` —
adressen met een huisnummertoevoeging, en bij een woonadres is dat een
persoonsgegeven. Plus één absoluut `/Users/…`-pad met een gebruikersnaam.

**HEAD is schoon.** Gemeten op `8aa99d4`: nul `titel`-velden, nul
`/Users/`-paden. De voorziening draagt nu alleen de vingerafdruk per blad.

**Niet op enige remote.** `git branch -r --contains 1a48485` is leeg; de commit
staat uitsluitend op de lokale ontwikkelbranch en op de worktrees van de
agents.

### Hoe het is ontstaan, en waarom dat hier staat

Dit is mijn eigen fout als integratieverantwoordelijke, en zij hoort opgeschreven
te staan omdat de oorzaak zich laat herhalen. Een agent kreeg opdracht zijn
afbeeldingen naar een genegeerde map te schrijven en één `.gitignore`-regel toe
te voegen. Mijn `git add -A` liep **vóór** hij die regel had geschreven, en nam
398 PNG's plus de basislijn mee.

De PNG's waren een omvangsprobleem (45 MB). De basislijn was een
privacyprobleem, en dat is het ergere van de twee — want een bestand van 340 kB
valt niet op in een diff van 398 bestanden.

### Waarom geen enkele poort dit zag

Sectie 1 van `scripts/release/secretaudit.mjs` zegt het zelf, in zijn eigen
kop: *"GEHEIMBESTANDEN IN DE HISTORIE (gemeten op PAD, nooit op waarde)"*. Die
keuze is verdedigbaar — een scan op waarde over de hele historie is duur en
levert valse treffers — maar zij betekent dat een BEKEND pad met een
ONVERWACHTE inhoud door de historie-audit heen gaat.

`intelligence/ops/geheimenscan.mjs` scant wél op inhoud, maar alleen de
**huidige** gevolgde bestanden. En daar is de basislijn nu schoon.

Er is dus een gat tussen de twee poorten: *de inhoud van een bestand zoals het
in de historie staat*. Dat gat is met deze voorwaarde benoemd en wordt gedicht
met een gerichte historiecontrole op de artefactpaden — niet met een scan over
de hele historie, want die zou hier opnieuw te duur en te luidruchtig zijn.

### Wat dit blokkeert, en wat niet

Het blokkeert een **push**, net als V7. Het blokkeert dit pakket niet: de ZIP
wordt uit de boom van de definitieve commit gebouwd en die is schoon.

### Wat er moet gebeuren — niet door mij uitgevoerd

Dezelfde keuze als bij V7, en om dezelfde reden gecombineerd:

1. **Een schone releasebranch** zonder `1a48485` en zonder `23def60`. Dat is de
   weg die §20 aanwijst en die geen bestaande historie herschrijft.
2. **Of de historie herschrijven** op de ontwikkelbranch. Dat is onomkeerbaar,
   het vraagt een expliciete opdracht, en er werken op deze machine tientallen
   worktrees van deze repository — die dragen de commit óók.

### Controle na de wijziging

```
git log --all --oneline | grep -c 1a48485          # verwacht: 0 op de releasebranch
git show <releasebranch>:./uitvoer/bladbeeld/basislijn.json | grep -c '"titel"'
```

Verwacht: de commit komt op de releasebranch niet voor, en de basislijn draagt
nul adressen.

### Terugval

Geen. De voorziening is regenereerbaar: `node scripts/rapport/bladbeeld.mjs`
maakt de 396 bladen en de basislijn opnieuw, en de huidige basislijn draagt al
geen adres meer.
