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
`railpack.json` sluit ze niet uit (de exclude-lijst noemt `api`, `data`,
`docs`, `intelligence`, `scripts`, en niet `aanvraag`).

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

## V5 · De gebiedsprofielen zijn niet landelijk compleet — OPERATIONEEL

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
andere jaargang, opgeheven gemeente, of te weinig velden. Een dagelijkse klok
zou 342 gemeenten voor niets herbouwen.

### Terugval

Geen. De map is additief; een ontbrekend profiel is een geldige toestand met
een gemeten gevolg.

---

## Wat er NIET in dit document staat

Alles wat met code is opgelost, staat in de commitberichten en in de koppen van
de betrokken bestanden, met de meting erbij. Dit document is uitsluitend voor
wat een mens moet doen of besluiten.
