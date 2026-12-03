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

## V8 · De apex weigert echte browsers — BLOKKEREND, BUITEN DEZE REPOSITORY

### Wat er is gemeten

Read-only op 3 december 2026, met drie user-agents per host:

| host | user-agent | uitkomst |
|---|---|---|
| `https://vibeenergy.nl/` | `curl/8` | **301** → `https://www.vibeenergy.nl/` |
| `https://vibeenergy.nl/` | Chrome 131 | **403** |
| `https://vibeenergy.nl/` | Firefox 130 | **400** |
| `https://www.vibeenergy.nl/` | alle drie | **200** |

En wie er antwoordt, uit de responskoppen:

```
vibeenergy.nl        server: nginx
www.vibeenergy.nl    server: railway-hikari   x-railway-edge: ams1
```

De apex wordt dus door een **andere server** afgehandeld dan de site zelf, en
die server verwijst `curl` netjes door terwijl hij een echte browser weigert.

### Waarom dit blokkerend is

Iemand die `vibeenergy.nl` in zijn adresbalk typt — zonder `www` — krijgt een
403 of een 400. Dat is de meest voorkomende manier waarop iemand een
bedrijfsnaam intypt. Elke campagne, elke visitekaartje en elke mondelinge
verwijzing landt daar.

Het is bovendien **onzichtbaar voor de poorten in deze repository**: alle
interne metingen gebruiken `www.vibeenergy.nl`, en die werkt. Alleen
`scripts/seo/qa-host.mjs` meet de apex met een user-agentmatrix, en hij staat
dus op FAIL met precies deze vier bevindingen.

### Wat er moet gebeuren — en wat ik niet heb gedaan

Dit is een **DNS- of externe-hostingwijziging** en die staat in §78 onder "niet
toegestaan zonder afzonderlijke directiegoedkeuring". Ik heb hem dus niet
uitgevoerd en alleen read-only gemeten.

De keuze is tussen twee wegen:

1. **De apex naar Railway laten wijzen**, net als `www`. Dan verdwijnt de
   nginx ertussenuit en geldt het gedrag dat al voor `www` is gemeten.
2. **De nginx ervoor repareren** zodat hij elke user-agent een 301 geeft in
   plaats van alleen `curl`. Welke regel daar nu een 403 veroorzaakt, is van
   buiten niet te zien; het patroon (curl door, browsers geweigerd) past bij
   een WAF-regel of een botfilter, maar dat is een vermoeden en geen meting.

### Controle na de wijziging

```
for ua in "curl/8" "Mozilla/5.0 (… Chrome/131 …)" "Mozilla/5.0 (… Firefox/130 …)"; do
  curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" -A "$ua" https://vibeenergy.nl/
done
node scripts/seo/qa-host.mjs
```

Verwacht: drie keer `301 https://www.vibeenergy.nl/`, en `EINDOORDEEL HOST =
PASS`.

### Terugval

De oude DNS-waarde terugzetten. De site op `www` wordt door deze wijziging niet
geraakt — die is gemeten op 200 voor alle drie de user-agents.

---

## Wat er NIET in dit document staat

Alles wat met code is opgelost, staat in de commitberichten en in de koppen van
de betrokken bestanden, met de meting erbij. Dit document is uitsluitend voor
wat een mens moet doen of besluiten.
