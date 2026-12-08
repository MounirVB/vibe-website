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

### AANVULLING 5 DECEMBER 2026 — de lokale helft is nu BEWEZEN en niet alleen gebouwd

§8 vraagt bij een voorwaarde die op juridische toestemming wacht: *bereid alle
onafhankelijke functionaliteit volledig voor en isoleer uitsluitend de
daadwerkelijke externe activering.* Voor V3 was het eerste deel gebouwd en het
BEWIJS ervan ontbrak, en dat verschil is groter dan het lijkt.

**Wat niet te meten was.** De weigering is fail-closed en de poort
`scripts/seo/test/bronwaarden-openbaar.test.mjs` meet dat nul openbare pagina's
een waarde van de bron dragen. Maar in een werkboom zonder de capaciteitsvoorraad
van 123.563.169 B is er niets te weren: de velden 10 en 11 vervallen, en de poort
bewijst dan dat een LEGE bron niet lekt. Of een **gevulde** bron wordt
tegengehouden, stond nergens gemeten — en dat is precies de vraag die telt zodra
er een licentie komt.

**Wat er nu is gemeten,** op de productieroute `cli.mjs --seo-uitvoer` met de
nieuwe vlag `--werkmap` en een gemarkeerde acceptatievoorraad
(`scripts/rapport/capaciteit/acceptatievoorraad.mjs`, opgebouwd uit de gemeten
fixtures van 30 november):

| | velden | kenmerken | geweerd |
|---|---|---|---|
| zonder voorraad | 4 | 7, 9 | 0 |
| met voorraad | 4 | 7, 9 | **2** — netcongestie, netuitbreidingen |

Dezelfde vier velden, dezelfde twee overige kenmerken, en de twee gevulde
capaciteitskenmerken vallen eruit met een grond erbij. In de bytes van die
openbare uitvoer staat geen van dertien bronnaalden: de twee legendateksten, zes
interne kolom- en kanaalnamen en de vijf kleurnamen.
`scripts/rapport/gebiedsprofielen/test/cap01-publieke-scheiding.test.mjs`, 5/5.

**Wat er daarmee overblijft als externe handeling.** Precies één: een
schriftelijke bevestiging van de rechthebbende dat herpublicatie op een openbare
pagina is toegestaan. Niets anders — geen code, geen keuze, geen integratie. Komt
die bevestiging, dan verandert `PER_GEBRUIKSVORM.SEO_PAGINA` in
`scripts/rapport/capaciteit/bron.mjs` en verandert de hele keten mee; dat de keten
dan werkelijk anders beslist, is nu aantoonbaar in plaats van aangenomen.

**Wat er met opzet NIET is gebouwd,** en dat is een keuze met een grond: een
register waarmee een toestemming de poort opent. `licentiepoort.mjs` zegt
daarover *"GEEN VLAG DIE DIT OPENT. Een parameter waarmee de poort opengaat, is
een parameter die iemand in een haast meegeeft"*, en `netcongestiemonitor.mjs`
gooit een fout zodra de poort open blijkt te staan zonder dat er een vulling is
geschreven. Die twee samen zijn een bewuste constructie: de licentiepositie
verandert in één bestand, met de licentie ernaast, en niet via een schakelaar.
Daar is niets aan toegevoegd.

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

## V6 · Het dashboard is in productie niet bereikbaar — BESLOTEN EN GEPOORT

> **DEZE KOP STOND OP DIRECTIEBESLUIT EN DAT WAS VEROUDERD.** Nagemeten op
> 5 december 2026: de keuze is op **4 december** al vastgelegd, niet als stand
> van twee lijsten maar als configuratie, en er staat een poort op.
>
> `docs/strategisch-dossier/beheervariant.json` draagt
> `"variant": "intern-houden"` met `"vastgelegd_op": "2026-12-04"` en de grond
> erbij. Dat is **weg 1** van de drie hieronder: laten staan, lokaal of via een
> tunnel gebruiken. `scripts/release/beheerpoort.mjs` gedraaid op 5 december
> geeft `UITSLAG PASS` op zes eisen van die keuze:
>
> ```
> PASS  'beheer' staat in INTERNE_WORTELPADEN
> PASS  'beheer' staat niet in PUBLIEKE_MAPPEN
> PASS  'beheer' staat in de uitsluitlijst
> PASS  de maprecursie van 'beheer' staat in de uitsluitlijst
> PASS  geen enkel bestand onder 'beheer' zit in de publieke set
> PASS  geen publieke verwijzing naar 'beheer'
> ```
>
> met als gemeten cijfers: 866 publieke bestanden waarvan 0 onder `beheer`, en
> 49.490 verwijzingen uit 490 publieke tekstbestanden waarvan 0 naar `beheer`.
>
> **De keuze blokkeert niets.** Weg 1 veronderstelt dat het dashboard lokaal
> wordt gebruikt, en dat kan: `scripts/dev-server.mjs` serveert de schil op
> `http://127.0.0.1:<poort>/beheer/` naast de API, en drukt dat adres bij het
> starten af. Er is dus geen ontbrekende functionaliteit — alleen een bewust
> gesloten productieroute.
>
> **Wat er een besluit blijft** is het WIJZIGEN van dat veld naar weg 2 of 3.
> Dan is het veld zelf het besluit en meet de poort meteen of de configuratie
> bij de nieuwe keuze klopt. Weg 3 blijft buiten de toegestane handelingen: dat
> is een hostingwijziging.
>
> De drie wegen hieronder blijven staan omdat zij het besluit beschrijven dat
> openstaat; wat eronder staat als "de huidige stand" is sinds 4 december een
> vastgelegde keuze en geen stand bij gebrek aan keuze.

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

> **NAGEMETEN OP 5 DECEMBER 2026, en de stand is ongewijzigd BLOKKEREND voor
> een push.** Wat er wél is veranderd: er is nu een schone releasebranch die
> deze voorwaarde omzeilt zonder iets te vernietigen, en de twee
> inhoudstreffers die hieronder bij "wat dit runbook met opzet NIET doet"
> stonden, zijn beoordeeld. Zie *De meting van 5 december* onderaan deze
> voorwaarde.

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

1. **De sleutel rouleren.** Dan maakt de historie niet meer uit. Dit is de
   enige weg die werkt als de commit ooit ergens anders terecht is gekomen.
   Het runbook staat onderaan deze voorwaarde.
2. ~~**De historie herschrijven** (`git rebase`/`filter-repo` over
   `23def60`).~~ **INGETROKKEN op 5 december 2026 — §17 vraagt ÉÉN
   gecontroleerde releasebron, en twee wegen zijn er één te veel.**

> **WAAROM DEZE INTREKKING HIER EEN REPARATIE IS EN GEEN OPRUIMING.**
> Op 5 december 2026 is weg 2 onder V12 al ingetrokken, met die grond. Hier
> bleef zij staan — dus bood dit document op de ene plek een route aan die het
> op de andere plek had afgesloten. §17 zegt letterlijk: *"Verwijder
> tegenstrijdige release-instructies uit de actuele operationele
> documentatie."* Dit was de laatste.
>
> Het is gemeten en niet opgemerkt: `scripts/release/herkeuring.mjs`, controle
> 17a, zoekt per sectie een **aangeboden genummerde route** naar een
> destructieve git-handeling zonder intrekking, en meldde er één —
> deze. De controle zoekt met opzet een AANGEBODEN ROUTE en geen WOORD, zodat
> een verslag als dit blok de meting niet rood maakt.
>
> De grond waarom weg 2 hier stond, blijft waar en staat daarom niet weg: het
> is onomkeerbaar, §78 verbiedt het zonder afzonderlijke goedkeuring, en op
> deze machine dragen tientallen werkbomen van deze repository dezelfde commit.
> Weg 1 heft de blokkade op zonder iets te vernietigen, en de schone
> releasecommit houdt `23def60` buiten de releasehistorie. Daarmee is dit geen
> alternatief maar een afgesloten route.

### Controle

```
git log --all --oneline | grep 23def60
git show --stat 23def60 | head
```

### Terugval

Rouleren is de terugval én de voorkeursweg. Een herschreven historie zonder
rotatie laat de sleutel geldig.

### DE METING VAN 5 DECEMBER 2026

> **DEZE SECTIE STAAT MET OPZET VÓÓR HET RUNBOOK EN NIET ERIN.**
> `scripts/release/rotatie.mjs` leest het runbookblok vanaf zijn eigen kop, en
> eist dat ELK repositorypad daarbinnen de sleutel `RAPPORT_BEHEER_SLEUTEL`
> werkelijk leest — anders zet een pad in het runbook een lezer bij een rotatie
> op een dwaalspoor. Mijn eerste versie zette deze meting ONDER het runbook; de
> poort ging daarop rood met *"overbodige paden:
> scripts/release/historieregister.mjs"*, en dat was terecht, want dat bestand
> leest die sleutel niet. De poort deed precies zijn werk, dus is de tekst
> verplaatst en niet de poort verruimd.
>
> **EN DAARNA GING ZIJ NÓG EEN KEER ROOD, op een subtielere manier.** Deze
> aantekening noemde de kop van het runbook LETTERLIJK, tussen accenten. De
> poort zoekt die kop met `indexOf`, dus begon het "runbookblok" bij mijn eigen
> aantekening — zeven regels boven de echte kop — en nam de paden daaruit mee.
> Een poort die zijn eigen beschrijving leest, meet niets; dat is in deze
> repository twaalf keer de oorzaak geweest. De kop staat hier daarom in woorden
> en niet als citaat.

**Stap 1 van het runbook is uitgevoerd.** `node scripts/release/secretaudit.mjs`,
sectie 1:

```
beheersleutelbestand
  pad            uitvoer/browserreizen/opslag/beheersleutel.txt
  toegevoegd in  23def6058d22
  nu getrackt    nee
  nu op schijf   nee
  genegeerd      ja
  op remote tak  NEE — alleen lokaal
  in origin/main nee
  lokale takken  45
  HEAD staat     230 commits voor op origin/main
```

Apart nagemeten, en met een CONTROLEPROEF erbij omdat een lege uitslag ook
"er zijn geen remote refs" kan betekenen:

```
git for-each-ref refs/remotes/ | wc -l      -> 76 remote refs aanwezig
git branch -r --contains 23def60            -> leeg
git branch -r --contains a0534318           -> origin/main   (de controleproef)
git merge-base --is-ancestor 23def60 origin/main -> geen voorouder
```

Zonder die controleproef op `a0534318` zou "leeg" niet te onderscheiden zijn
van "niet gemeten". De remote is `https://github.com/MounirVB/vibe-website.git`.

**CONCLUSIE: de sleutel is niet openbaar.** Rotatie is daarmee een
voorzorgsmaatregel en geen onmiddellijke productievoorwaarde — precies het
onderscheid dat stap 1 moet maken. Wat blokkerend blijft, is de PUSH: één push
van een tak die `23def60` bevat, maakt de sleutel onmiddellijk openbaar, en
`.github/workflows/poort.yml` zegt over deze repository dat zij publiek is.

**Het runbook is compleet.** `node scripts/release/rotatie.mjs` →
`UITSLAG = RUNBOOK COMPLEET`: 5 lezers van de sleutel in de code, alle vijf in
stap 4, plus 1 lezer buiten de lijst met zijn reden (een toets die zijn eigen
synthetische waarde zet), en alle negen stappen aanwezig.

**De twee inhoudstreffers zijn beoordeeld.** De regel hierboven noemt "de twee
verbindingsvormen in oudere intelligence-toetsfixtures". Die stonden sinds hun
ontdekking OPEN, en zij konden niet anders: de vrijgavemarkering van
`secretaudit.mjs` staat IN de regel, en een regel in de historie is
onveranderlijk. `scripts/release/historieregister.mjs` is daarom de plek
geworden waar een oordeel over een historische blob landt — per combinatie van
commit, pad en soort, met de grond en met hoe het is gemeten. Beide zijn
**SYNTHETISCH**: het zijn fixtures die bewijzen dat een wachtwoord in een
logregel wordt afgeschermd. `node scripts/release/historieoordeel.mjs` →
`ELKE HISTORIETREFFER IS BEOORDEELD — geen rotatie nodig`.

**En er is nu een weg om deze voorwaarde te omzeilen zonder iets te
vernietigen.** `node scripts/release/schonebranch.mjs` bouwt een WORTELCOMMIT
zonder ouder uit de §45-classificatie. Geen ouder betekent geen voorouders, dus
`23def60` is daar geen voorouder — gemeten, controle 4 en 5. De
ontwikkelhistorie blijft volledig intact op de ontwikkelbranch.

**Voor de RELEASE is dat niet een derde optie maar de enige.** §17 van de Final
Activation Order vraagt één gecontroleerde releasebron, en die is deze
wortelcommit; `scripts/activeer.mjs` stelt hem vast, keurt hem en meet of alle
definitieve wijzigingen erin zitten. De twee wegen hieronder gaan over de
SLEUTEL en niet over de releasebron: rouleren blijft nodig zodra de commit ooit
buiten deze machine is geweest, en dat is een andere vraag dan waar de release
vandaan komt.

### ROTATIE-RUNBOOK — zeven stappen, met per stap de controle

§43 vraagt: *"Bereid de daadwerkelijke productiesleutelrotatie volledig voor."*
De twee wegen hierboven zeggen WAT er moet gebeuren en niet HOE. Dit runbook
is dat hoe. Het is **voorbereiding**: geen enkele stap hieronder is uitgevoerd,
want rotatie raakt een draaiende productiedienst en valt onder §5.

`scripts/release/rotatie.mjs` meet dit runbook tegen de code. Komt er een
nieuwe lezer van de sleutel bij die hier niet staat, dan gaat die poort rood —
anders zou dit document stil verouderen en zou stap 4 een dienst overslaan.

**WELKE SLEUTEL.** `RAPPORT_BEHEER_SLEUTEL`. Hij staat in commit `23def60` in
het bestand `uitvoer/browserreizen/opslag/beheersleutel.txt` (gemeten: één
regel, één bestand van de 285 in die commit). Dat pad staat sinds die ronde in
`.gitignore`; de WAARDE staat nog in de historie van die commit.

**WAT HIJ OPENT.** De interne routes van de rapportagedienst. Hij gaat van de
browser naar de server in de kopregel `x-beheer-sleutel`
(`api/rapport/beheer.js:60`) en wordt daar vergeleken met de omgevingswaarde
(`api/rapport/beheer.js:38`, minimaal 24 tekens). Zonder geldige sleutel
antwoordt elke interne route 401, en zonder gezette sleutel 503.

---

**STAP 1 · Stel vast of de commit ooit buiten deze machine is geweest.**

```
node scripts/release/secretaudit.mjs
```

De audit meldt per treffer `op remote tak` en `in origin/main`. Staat de commit
op GEEN remote, dan is de sleutel niet openbaar en is rotatie een
voorzorgsmaatregel. Staat hij er wél, dan is hij openbaar en is rotatie
onmiddellijk nodig — ook als dit runbook pas later wordt afgerond.

**STAP 2 · Maak een nieuwe waarde, buiten de repository.**

```
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Minimaal 24 tekens; `api/rapport/beheer.js` weigert korter. Schrijf de waarde
nergens in de werkboom op. Het ontwikkelserverscript schrijft hem met
`mode 0o600` naar een bestand BUITEN de boom (`scripts/dev-server.mjs:212`);
dat is de enige plek waar hij op schijf hoort te staan.

**STAP 3 · Zet de nieuwe waarde bij de hostingpartij.**

De omgeving van de API-dienst is de bron. Dit is de enige stap die buiten deze
repository gebeurt en dus de enige die niet lokaal te controleren is. Zet hem
daar en herstart de dienst; een variabele wijzigen zonder herdeploy laat het
oude proces met de oude waarde doorlopen.

**STAP 4 · Werk ELKE lezer bij.** Gemeten in deze boom (de lijst wordt door
`scripts/release/rotatie.mjs` tegen de code gehouden):

| waar | regel | wat er moet gebeuren |
|---|---|---|
| `api/rapport/beheer.js` | 38 | niets in de code; de dienst leest de omgeving |
| `scripts/dev-server.mjs` | 61, 212 | lokale omgeving bijwerken, of hem weglaten — dan maakt het script per start een eigen wegwerpsleutel |
| `scripts/belastingproef.mjs` | 31 | `--sleutel` of de omgeving bijwerken |
| `scripts/browsertest-aanvraagreis.mjs` | 53 | idem |
| `scripts/browsertest-paginareis.mjs` | 62 | idem |
| `scripts/browsertest-twaalf.mjs` | 137 | idem |

En het beheerscherm: de sleutel wordt daar met de hand ingevoerd en per
verzoek in `x-beheer-sleutel` meegestuurd (`beheer/index.html` legt dat uit).
Na rotatie moet iedere beheerder hem opnieuw invoeren; er is geen sessie en
dus niets te ongeldig verklaren.

**STAP 5 · Controleer dat de NIEUWE waarde werkt.**

```
curl -s -o /dev/null -w '%{http_code}\n' \
  -H "x-beheer-sleutel: ${NIEUWE_SLEUTEL}" <api-origin>/api/intern/rapportage/toestand
```

Verwacht: `200`. Komt er `503`, dan is de variabele niet gezet of te kort;
komt er `401`, dan draait de dienst nog met de oude waarde — zie stap 3.

**STAP 6 · Controleer dat de OUDE waarde nergens meer geldig is.** Dit is de
stap die in een rotatie het vaakst overblijft, en zonder haar is er niets
bewezen.

```
curl -s -o /dev/null -w '%{http_code}\n' \
  -H "x-beheer-sleutel: ${OUDE_SLEUTEL}" <api-origin>/api/intern/rapportage/toestand
```

Verwacht: `401`. Komt er `200`, dan is de rotatie niet doorgevoerd of draait er
nog een tweede proces met de oude omgeving. Herhaal dit tegen **elke** origin
die de interne routes draagt; `api/server.js` en `scripts/dev-server.mjs` zijn
twee verschillende processen en ze lezen dezelfde variabelenaam.

**STAP 7 · Leg de uitkomst vast en verwijder de oude waarde van schijf.**

Noteer datum, de twee statuscodes van stap 5 en 6, en of de commit op een
remote stond. De oude waarde hoeft daarna nergens meer te bestaan; het bestand
dat `dev-server.mjs` buiten de boom schrijft, mag weg.

### Wat dit runbook met opzet NIET doet

- **Het herschrijft de historie niet.** Dat is destructief, §78 verbiedt het
  zonder afzonderlijke goedkeuring, en na rotatie is het niet meer nodig.
- **Het roteert de andere sleutels niet mee.** `RAPPORT_UITGIFTE_SLEUTEL`,
  `RESEND_API_KEY` en de `INTEL_*`-sleutels staan niet in commit `23def60`;
  gemeten in deze boom zijn de enige treffers in de historie de twee
  verbindingsvormen in oudere intelligence-toetsfixtures die
  `secretaudit.mjs` apart meldt. Een rotatie van alles tegelijk maakt stap 6
  onmeetbaar, want dan is niet te zien welke sleutel een 401 veroorzaakte.
- **Het voert niets uit.** Elke stap vraagt een expliciete opdracht.

---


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

## V11 · CONCEPTBELEID PRIVACY (§46) — TER VASTSTELLING DOOR DE DIRECTIE

> **Dit is een CONCEPT en geen vastgesteld beleid.** §46 vraagt letterlijk
> *"Bereid conceptbeleid en configureerbare bewaartermijnen voor"* en daarna
> *"Neem geen definitieve juridische besluiten namens de directie"*. Elke
> termijn en elke grondslag hieronder is daarom een VOORSTEL met de meting
> eronder waarop het rust. Vaststellen is een directiehandeling.

### Waarom dit hier staat en niet in een eigen document

De termijnen zijn configureerbaar en gemeten; wat ontbrak was de
opgeschreven kant. `privacy.html` is de publieke privacyverklaring en noemt
één fiscale bewaartermijn van zeven jaar; dat is een mededeling aan bezoekers
en geen intern beleid. Dit document is de plek voor wat een mens moet
besluiten, en vaststelling van een bewaartermijn is precies dat.

### 1 · Welke gegevens dit platform verwerkt — gemeten, niet aangenomen

| wat | waar | hoe lang | instelbaar met |
|---|---|---|---|
| rapportagegegevens (adres, pand, kwalificatie) | de rapportopslag buiten de repository | standaard 7 dagen | `RAPPORT_BEWAARTERMIJN_MS` |
| de ondertekende verwijzing naar een rapportage | niets op schijf; de geldigheid zit in de handtekening | volgt de data; standaard 7 dagen | `RAPPORT_BEWAARTERMIJN_MS` — sinds besluit V11.2 dezelfde bron als de data: `scripts/rapport/uitgifte.mjs · geldigSecondenVoor()` |
| contactgegevens van een aanvrager (naam, e-mail, telefoon) | gaan naar het CRM, niet naar de rapportopslag | buiten dit systeem | — |
| brochureaanvragen | alleen in de verstuurde mail en in het CRM | buiten dit systeem | — |

De eerste grens is in code getrokken: `api/rapport/opslag.js · schoonAanvraag()`
laat uitsluitend vastgoed- en herkomstvelden door en laat contactgegevens
vallen. `scripts/qa/privacy/bewaarbeleid.mjs · termijnen()` leest beide
termijnen en meldt het verschil ertussen als bevinding `BT1`/`BT2`.

### 2 · Doelbinding — het voorstel

Per gegeven één doel, en een gebruik buiten dat doel is een wijziging die
opnieuw moet worden besloten. Het technische register staat in
`api/server.js · DOELREGISTER`; dit is de beleidsmatige kant ervan.

- **adres- en pandgegevens** — uitsluitend om de rapportage te maken en
  opnieuw te kunnen maken. Niet voor profilering, niet voor een
  adressenbestand.
- **contactgegevens** — uitsluitend om de aangevraagde rapportage of brochure
  te leveren en de aanvraag op te volgen. Het telefoonnummer gaat met opzet
  NIET mee in de mail aan de bezoeker: dat is een ander doel dan levering.
- **herkomst en campagne** — uitsluitend om te weten welke pagina een
  aanvraag opleverde. Dat is een uitspraak over een PAGINA en niet over een
  persoon.

### 3 · Bewaartermijnen — het voorstel, met de keuze die erin zit

1. **Rapportagegegevens: 7 dagen**, de huidige standaard. Een rapportage is
   een momentopname; na een week is de onderliggende netcapaciteit mogelijk
   veranderd en is herberekenen beter dan bewaren.
2. **De verwijzing even lang als de data — UITGEVOERD op 5 december 2026.**
   Hier stond dat die twee uit elkaar lopen zodra iemand
   `RAPPORT_BEWAARTERMIJN_MS` verzet, en dat de directie kon besluiten de
   verwijzing dezelfde instelbare bron te geven. Dat is een veilige, omkeerbare
   technische keuze en zij is zelf genomen; zie BESLUIT V11.2 hieronder voor de
   meting vóór en na.
3. **Contactgegevens: de termijn van het CRM.** Die staat buiten dit systeem;
   een verwijderingsverzoek moet daar apart worden uitgevoerd.
4. **Een fiscale uitzondering blijft gelden.** `privacy.html` noemt zeven jaar
   voor administratie; dat is een andere categorie dan een rapportage en
   verandert hierdoor niet.

### 4 · Rechten van de aanvrager — wat er technisch is, en wat niet

- **Inzage** — `GET /r/:id/inzage` met de ondertekende verwijzing geeft de
  aanvrager wat er over zijn rapportage is opgeslagen, met per veld het doel.
  Dezelfde handtekening als de PDF; een aparte inlog zou een nieuw
  persoonsgegeven vragen.
- **Verwijdering op rapport_id** — `scripts/qa/privacy/bewaarbeleid.mjs ·
  verwijderAanvrager()` voert dat uit en meldt elk onderdeel apart.
- **Verwijdering op e-mailadres** — ~~NOG NIET UITVOERBAAR~~ **UITVOERBAAR**,
  nagemeten op 5 december 2026. Deze regel zei dat geen opslag- of API-laag
  `aanvrager_sleutel` in de meta schrijft en dat `vindVoorSleutel()` daarom
  `vindbaar: false` geeft. Dat is niet meer zo, en het bewijsveld was dus
  verouderd. `api/rapport/index.js · noteerAanvragerSleutel()` schrijft
  `aanvrager_sleutel` **én** `sleutel` in de meta, direct na `opslag.maakAan()`,
  en zonder peper gebeurt er niets en loopt de aanvraag door.
  `api/test/aanvragersleutel-bij-aanmaken.test.mjs` meet 15/15: de sleutel staat
  in de meta, het e-mailadres staat NIET in de bytes van `meta.json`, twee
  panden van dezelfde persoon krijgen dezelfde sleutel, `vindVoorSleutel()`
  vindt beide en `verwijderVoorSleutel()` ruimt ze op en laat de ander staan.
  De "ontbrekende schakel van één veld" is gelegd.

### Wat directie moet besluiten

1. De vier termijnen in paragraaf 3 vaststellen of wijzigen. **Dit is het enige
   openstaande punt van V11**, en het blijft staan: §46 verbiedt uitdrukkelijk
   *"neem geen definitieve juridische besluiten namens de directie"*.
2. ~~Of `GELDIG_SECONDEN` dezelfde instelbare bron krijgt als de data.~~
   **ZELF BESLOTEN EN GEBOUWD op 5 december 2026 — zie hieronder.**
3. ~~Of verwijdering op e-mailadres uitvoerbaar moet worden.~~ **AL
   UITVOERBAAR**; zie de correctie in paragraaf 4 hierboven.

### BESLUIT V11.2 — de verwijzing vervalt met de data mee

§8 van de opdracht zegt dat een **veilige, omkeerbare technische keuze** zelf
hoort te worden genomen in plaats van te blijven liggen, en deze is dat: zij
voegt geen bron toe, zij koppelt een bestaande constante aan een bestaande
instelling, en zij maakt de verwijzing nooit LANGER geldig dan de gegevens
waarnaar hij wijst. Besluit: **gekoppeld.**

**Wat er zonder de koppeling gebeurde,** gemeten op 5 december 2026 met
`toetsTermijnen()` uit `scripts/qa/privacy/bewaarbeleid.mjs`:

| `RAPPORT_BEWAARTERMIJN_MS` | data | link | bevindingen |
|---|---|---|---|
| niet gezet | 7 dagen | 7 dagen | BT2 |
| 3 dagen | 3 dagen | **7 dagen** | BT1, BT2, BT3 |

Vier dagen lang bleef de handtekening dus geldig op een rapportage die al was
opgeruimd, en kreeg de bezoeker VERLOPEN van de **opslaglaag** in plaats van van
de uitgifte: dezelfde tekst, een andere oorzaak, en dus een verkeerde diagnose
bij elke klacht erover.

**Wat er is gebouwd.** `geldigSecondenVoor(omgeving)` in
`scripts/rapport/uitgifte.mjs` leest dezelfde variabele als
`api/rapport/opslag.js`, met hetzelfde plafond van een jaar en dezelfde terugval
op zeven dagen bij een onleesbare waarde (`abc`, `0`, `-5`).
`maakVerwijzing()` gebruikt dat als standaard; een aanroeper die zelf een duur
meegeeft, houdt die duur. `termijnInWoorden()` laat `meldingBij(VERLOPEN)` het
werkelijke aantal dagen noemen, dus de verlooppagina drukt geen "zeven dagen"
meer af bij een andere instelling. De constante `GELDIG_SECONDEN` blijft bestaan
en is nu de terugval.

**Na de koppeling, gemeten:** standaard géén bevinding meer (BT1 en BT2 zijn
weg), en bij drie dagen alleen nog BT3 — en die gaat over `aanvraag/index.html`
en `api/adapters/mail.js`, twee **statische** teksten die geen termijn kunnen
afleiden. Wie de termijn verzet, moet die twee met de hand meenemen; dat staat nu
bij naam in de bevinding.

**Terugdraaien** is één regel: geef `maakVerwijzing()` zijn oude standaard
`GELDIG_SECONDEN` terug.

### Wat hier NIET is gedaan

**Geen enkele termijn is vastgesteld en geen enkele standaardwaarde is
gewijzigd.** Zonder `RAPPORT_BEWAARTERMIJN_MS` is de uitkomst exact dezelfde
zeven dagen als voorheen — dat is in de toets vastgelegd. Wat er is veranderd is
dat de twee termijnen niet meer uiteen kunnen lopen. Het vaststellen van de vier
termijnen van paragraaf 3 blijft een directiehandeling.

---

> **AANVULLING 5 DECEMBER 2026 — §21, de read-only controles.** De weerlegging
> hierboven rustte op één echte Chrome op het bureaublad. §21 vraagt de
> controles over Chrome, Firefox, mobiel, www en non-www, omleidingen en
> canonicals. Sectie 6 van `scripts/seo/qa-host.mjs` meet nu wat er ontbrak:
>
> | dimensie | uitkomst |
> |---|---|
> | echte Chrome, bureaublad | apex 301 → `www` 200 |
> | echte Chrome, **mobiel** (iPhone 14 via CDP-emulatie) | apex 301 → `www` 200 |
> | bureaublad tegenover mobiel | **dezelfde eindpagina** |
> | `www` direct | 200 |
> | canonical op de eindpagina | `https://www.vibeenergy.nl/` — eigen host |
> | **echte Firefox** | **NIET GEMETEN** — niet op deze machine aanwezig |
>
> Mobiel is GEEN meegegeven User-Agent. Dat is precies de meetfout die deze
> voorwaarde drie keer de verkeerde kant op heeft gestuurd: dezelfde echte
> Chrome draait met `Emulation.setDeviceMetricsOverride` en een aanraakscherm,
> dus blijft de verbinding die van een browser en verandert alleen het apparaat.
>
> Firefox staat als NIET GEMETEN en niet als groen. Gemeten op 5 december:
> `/Applications/` draagt Chrome en Safari, er is geen Firefox en geen
> `geckodriver` of `chromedriver` in PATH. De UA-matrix meet wél Firefox-koppen
> — 400 op Firefox 124 tot 132 — maar dat meet het BOTFILTER en niet een
> bezoeker, en juist dat onderscheid is het leerstuk van deze voorwaarde. Een
> Firefox-UA laten doorgaan voor een Firefox-meting zou de oude fout opnieuw
> maken.

## V9 · De aanvraagpagina weet in productie niet waar de API staat — BESLIST EN GEZET (8 december 2026)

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

### BESLIST OP 8 DECEMBER 2026 — VARIANT 2, EN UITGEVOERD

> Deze paragraaf heette *"Wat er moet gebeuren — niet door mij uitgevoerd"* en
> droeg twee open varianten. §1 van
> `docs/strategisch-dossier/20-opdracht-blokkades-oplossen.md` heeft die keuze
> gemaakt: **variant 2, de bestaande werkende API-origin**, met de uitdrukkelijke
> toevoeging *"Geen nieuwe reverse-proxyarchitectuur bouwen wanneer de bestaande
> API-origin betrouwbaar kan worden gebruikt."* De oude tekst blijft hieronder
> staan als wat er destijds te kiezen viel.

De twee varianten die er lagen:

1. **De API achter dezelfde origin zetten** met een reverse proxy, zodat
   `/api/public/site/*` op `www.vibeenergy.nl` bij de API-service uitkomt. Dan
   blijft de lege terugval juist en verandert er niets in de pagina. Dit is de
   enige variant zonder CORS.
2. **De API-origin in de pagina zetten**. Dan is CORS nodig op de API voor de
   website-origin, en de API-origin staat vanaf dat moment in de publieke
   paginabron.

**HET MECHANISME IS SINDS 3 DECEMBER 2026 ANDERS DAN HIERBOVEN BESCHREVEN, en
dat hoort hier te staan.** Variant 2 was opgeschreven als *"`window.VIBE_API`
vullen in een klein script vóór `aanvraag.js`"*. Dat is niet hoe het is gebouwd.
Er is géén script en géén globale variabele: `aanvraag/index.html` draagt één
declaratief blok `<script id="vibe-api-configuratie" type="application/json">`
met per hostnaam de API-basis, en `scripts/seo/lib/apibasis.mjs` keurt die
waarden. Het blok is DATA en wordt niet uitgevoerd, dus er kan geen logica in
sluipen; en het reist mee in het uitgeleverde artefact, zodat de browser en de
releasepoort precies dezelfde bytes lezen.

**DE GEZETTE WAARDE** — `aanvraag/index.html`, blok `vibe-api-configuratie`:

```json
"www.vibeenergy.nl": "https://vibe-website-api-production.up.railway.app"
```

**WAAROM DEZE ORIGIN VEILIG AANSLUIT.** Per punt gemeten op 8 december 2026, en
niet aangenomen:

| wat | meting |
|---|---|
| CORS is een witte lijst, geen `*` | `api/server.js:224` zet `Access-Control-Allow-Origin` alleen bij een letterlijke treffer in `ALLOWED_ORIGINS`; die staat op de dienst op `https://www.vibeenergy.nl,https://vibeenergy.nl`. Nagemeten met een `Origin`-kopregel: de dienst antwoordt met exact die origin. |
| geen cookies in het spel | `aanvraag/aanvraag.js` noemt `credentials`, `withCredentials` en `cookie` geen van drie, en de server zet `Access-Control-Allow-Credentials` niet. Het gedeelde achtervoegsel `*.up.railway.app` kan daardoor geen cookie-bereik raken. |
| de CSP staat het toe | de statische host stuurt `connect-src 'self' https: *`. |
| de API heeft eigen remmen | 5 aanvragen per IP en 3 per e-mailadres per tien minuten, lichaamsgrens 8 kB, ontdubbelsleutel, idempotentiekop (`api/server.js:194-233`). |
| de URL is geen geheim | het servicedomein is publiek adresseerbaar en de beveiliging hangt er niet van af; zie de kop van `scripts/seo/lib/apibasis.mjs`. |

**WAT DEZE KEUZE OPENLAAT.** Een eigen domein (bijvoorbeeld
`api.vibeenergy.nl`) zou het Railway-servicedomein uit de paginabron halen en is
één DNS-record plus één aangepast domein op de dienst. Dat is **geen voorwaarde
voor werking** en is niet gedaan, omdat de opdracht vraagt de bestaande origin
te gebruiken.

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

## V12 · Zesentwintig pandadressen in de lokale historie — BLOKKEREND VOOR EEN PUSH

> **DEZE VOORWAARDE HEETTE EERST V11, EN DAT WAS EEN DUBBEL NUMMER.** Op 4
> december 2026 landden twee voorwaarden op dezelfde dag met dezelfde
> aanduiding: het conceptbeleid privacy (§46) hierboven, en deze. `api/server.js`
> verwijst op drie plekken naar "docs/RELEASE-VOORWAARDEN.md V11" en bedoelt
> daar het privacybeleid, dus bezit die voorwaarde het nummer. Deze is
> hernummerd naar V12.
>
> Dit is dezelfde fout die §6 van de order voor de eisenmatrix laat afdekken —
> een dubbele sleutel waarbij in stilte één van de twee de aanduiding overneemt.
> In een objectliteral wint de laatste; in een document wint wie het eerst
> leest. Beide keren weet de lezer niet dat er een tweede is. Daarom staat er nu
> een controle op dit document: `scripts/release/test/voorwaarden-uniek.test.mjs`.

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

**Nagemeten op 5 december 2026, met de controleproef erbij.** Een lege uitslag
van `git branch -r --contains` kan ook betekenen dat er geen remote refs
bestaan; dat onderscheid is nu gemeten:

```
git for-each-ref refs/remotes/ | wc -l            -> 76 remote refs aanwezig
git branch -r --contains 1a48485                  -> leeg
git branch -r --contains a0534318                 -> origin/main  (controleproef)
git merge-base --is-ancestor 1a48485 origin/main  -> geen voorouder
git log -1 --format=%an 1a48485                   -> Claude, 4 dec 2026 00:05
git show --stat 1a48485                           -> 403 bestanden, waarvan
                                                     398 PNG's
```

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

### Wat er moet gebeuren — weg 1 is op 5 december 2026 GEBOUWD

Dezelfde keuze als bij V7, en om dezelfde reden gecombineerd:

1. **Een schone releasebranch** zonder `1a48485` en zonder `23def60`. Dat is de
   weg die §20 aanwijst en die geen bestaande historie herschrijft.
   **DEZE WEG BESTAAT NU ALS GEREEDSCHAP.** `scripts/release/schonebranch.mjs`
   bouwt een WORTELCOMMIT zonder ouder uit de §45-classificatie. Gemeten op
   basis `625ffb75`: 2.833 gevolgde bestanden in, 2.212 mee, **621 niet mee**
   (606 interne onderzoeksdossiers, 11 vertrouwelijke prijsconfiguratie, 3
   operationele infrastructuur, 1 beveiligingsdocumentatie), 0 onbeoordeeld.
   Zes controles op de gebouwde commit, 6/6 GOED, waaronder:

   ```
   commit 23def60 (V7) en 1a48485 (V12) zijn geen voorouder
     23def60=GEEN_VOOROUDER, 1a48485=GEEN_VOOROUDER
   de commit is een WORTELcommit — nul ouders, dus nul voorouders
     0 ouder(s)
   ```

   Een `git switch -c` vanaf HEAD zou die twee commits WEL meenemen — zij zijn
   voorouders. Dat is het hele verschil, en het is de reden dat het een
   wortelcommit is.
2. ~~**Of de historie herschrijven** op de ontwikkelbranch.~~ **INGETROKKEN op
   5 december 2026 — §17 vraagt ÉÉN gecontroleerde releasebron, en twee wegen
   zijn er één te veel.** De grond waarom zij hier stond blijft waar: het is
   onomkeerbaar, het vraagt een expliciete opdracht, en er werken op deze
   machine tientallen worktrees van deze repository die de commit óók dragen.
   Weg 1 lost dezelfde blokkade op zonder iets te vernietigen, dus is dit geen
   alternatief maar een afgesloten route. Zij staat hier alleen nog als
   verslag.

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

### NAGEMETEN OP 5 DECEMBER 2026 — HET GETAL 26 IS EEN REGELTELLING

`node scripts/release/herkeuring.mjs` leest de blob zelf in plaats van het
getal over te nemen, en komt uit op:

```
26 regel(s) met een "titel"       ← dit is het getal dat hierboven staat
24 voorkomen(s) van "titel": "…"
 9 onderscheiden waarden
 6 daarvan adresvormig (straatnaam + huisnummer)
 2 daarvan MET huisnummertoevoeging — het criterium van deze voorwaarde zelf
```

De substantie van V12 verandert daar niet door: de twee adressen die deze
voorwaarde als persoonsgegeven aanwijst — `Havenstraat 7B-1` en
`van Beethovenstraat 4A-20` — stonden werkelijk in die commit. Wat verandert is
dat "26 pandadressen" een telling van regels is en niet van adressen, en dat
hoort te kloppen in een document waarop een push wordt tegengehouden.

**En de nameting vond iets wat deze voorwaarde niet wist.** Zie **V15**: die
twee adressen staan óók nog in de huidige boom, en dus in de schone
releasecommit.

---

## V13 · ~~De schone releaseboom kon de acquisitiedienst niet starten~~ — GEREPAREERD op 5 december 2026

### Wat er is gemeten

`scripts/release/schonebranch.mjs` bouwt de schone releaseboom uit de
§45-classificatie en keurt hem met zes controles: 6/6 GOED. Geen van die zes
raakt de vraag of de boom KAN DRAAIEN — zij meten padindeling, voorouders en
machinepaden.

De onafhankelijke herkeuring van §4 stelt die vraag wel, en het antwoord was
nee. De boom van de releasecommit uitgepakt, de afhankelijkheden geleend en
gestart:

```
node api/server.js
Error [ERR_MODULE_NOT_FOUND]: Cannot find module
  <boom>/scripts/rapport/financieel/lekpoort.mjs
  imported from <boom>/scripts/rapport/cli.mjs
```

vóór `listen()`. De keten is statisch en dus onvermijdelijk:
`api/server.js` → `api/rapport/intern-niveaus.js` →
`scripts/rapport/financieel/projectprijzen.mjs` en `…/lekpoort.mjs`.
`classificatie.mjs` zette `scripts/rapport/financieel/**` op **NEE**, dus gingen
die negen bestanden niet mee.

### Waarom dit blokkerend was

§25 noemt werkende rapportageaanvragen de eerste commerciële prioriteit, en §4
vraagt *"uitsluitend een aantoonbaar veilige releasehistorie"*. Een boom die
veilig is en niet start, haalt de eerste eis niet en maakt de tweede
betekenisloos.

### Wat er is veranderd

`scripts/rapport/financieel/**` staat op **ALLEEN_ZONDER_WAARDEN** in plaats
van op NEE, met twee gemeten gronden:

1. **De modules dragen nul bedragen.** Zij rekenen met het prijsregister, en
   dat register blijft buiten de release (zie V14).
2. **De stand was ook veiligheidskundig de verkeerde.** `lekpoort.mjs` is de
   poort die interne prijzen uit een klantdocument houdt;
   `scripts/rapport/financieel.mjs` — de rekenkern waar zij op zit — stond al
   op ALLEEN_ZONDER_WAARDEN en ging dus al mee. Een boom met de rekenkern en
   zonder zijn lekpoort is niet schoner, hij is onbewaakt.

`data/prijzen/**` blijft **NEE**. §3 (A1): *"Publiceer geen interne
prijsstaffels."*

### Controle

```
node scripts/release/herkeuring.mjs
  → D · de modulegraaf van api/dienst.json sluit in deze boom
node scripts/release/herkeuring.mjs --startproef \
  --afhankelijkheden=<pad naar api/node_modules>
  → D · de dienst start werkelijk uit deze boom
```

### Terugval

De classificatieregel is één `geschikt`-waarde. Blijkt een van die vijf
modules ooit een bedrag te dragen, dan gaat zij terug naar NEE — en dan is de
startproef de meting die zegt wat er in plaats daarvan moet gebeuren.

---

## V14 · De publieke release draagt geen prijsstaffel, en niveau 3 valt daarop om — BLOKKEREND VOOR NIVEAU 3

### Wat er is gemeten

`scripts/rapport/financieel.mjs` draagt het pad als constante:

```
export const PRIJSPAD = join(WORTEL, 'data', 'prijzen', 'prijsstaffels.json');
```

en `laadPrijzen()` **gooit** bij een onleesbaar bestand:

```
throw new Error(`het prijsregister is niet te lezen op ${pad}: ${e.message}`);
```

`data/prijzen/prijsstaffels.json` zit met opzet NIET in de schone releaseboom
— §3 (A1) verbiedt het publiceren van interne prijsstaffels. Gemeten op de
insluitlijst van `api/dienst.json`: achttien van de negentien posten zijn in
de releaseboom aanwezig, en deze ene niet.

### Waarom dit blokkerend is voor niveau 3 en niet voor fase 1

Fase 1 (§25) levert de niveau-1-rapportage en die rekent niet met prijzen.
Niveau 3 (§3) doet dat wel. In de huidige stand levert een niveau-3-verzoek op
de publieke releaseboom een FOUT op, en niet het antwoord dat §3 juist
voorschrijft — *"geen onbewezen investeringsbedragen"*, dus `toonbaar: false`
met de reden erbij. Een fout is geen weigering: de klant ziet een storing in
plaats van een eerlijke grens.

### Wat er moet gebeuren

Twee wegen, en de keuze tussen hen is geen lokale:

1. **Het register aanleveren buiten de repository om** — als bestand in de
   opslag van de dienst, of als pad in een omgevingsvariabele. Dan is er niets
   aan de code te doen. Dit is de weg die §3 het meest recht doet: de staffel
   is handelsbeleid en hoort in de omgeving, niet in een publieke boom.
2. **`laadPrijzen()` laten weigeren in plaats van vallen** bij een ontbrekend
   register: een leeg register met alle posten op `ONTBREEKT`, zodat de
   bestaande weigeringsweg (`toonbaar: false`) afgaat. Dat is een wijziging in
   de rekenkern en die valt buiten dit pakket; zij hoort bij wie
   `scripts/rapport/financieel.mjs` bezit.

Weg 1 en weg 2 sluiten elkaar niet uit: weg 2 is het vangnet voor het geval
weg 1 een keer niet is gezet.

### Controle

```
node -e "import('./scripts/rapport/financieel.mjs').then(m=>m.laadPrijzen())"
```

Verwacht na weg 2: geen worp, en een register waarin elke post op `ONTBREEKT`
staat. Vandaag: een worp.

### Terugval

Niveau 1 en niveau 2 raken dit niet; de aanvraagroute blijft werken. Fase 1
kan dus door terwijl deze voorwaarde open staat — dat is precies wat §25 zegt
over ontbrekende aanvullende gegevens.

---

## V15 · Twee pandadressen met huisnummertoevoeging staan nog in de huidige boom — BLOKKEREND VOOR EEN PUSH

### Wat er is gemeten

V12 zegt: *"**HEAD is schoon.** Gemeten op `8aa99d4`: nul `titel`-velden, nul
`/Users/`-paden."* Dat is waar — **voor dat ene bestand**.

De onafhankelijke herkeuring zoekt de adressen niet in een bestand maar als
letterlijke tekenreeks in de hele releaseboom, en vindt de twee die V12 zelf
als persoonsgegeven aanwijst er nog in staan:

```
van Beethovenstraat 4A-20   scripts/rapport/test/bladgrens-naad.test.mjs
                            scripts/rapport/test/samenvatting-kerncijfers.test.mjs
Havenstraat 7B-1            scripts/rapport/bladbeeld.mjs
                            scripts/rapport/test/bandhaalbaarheid.test.mjs
                            scripts/rapport/test/bladbeeld.test.mjs
```

Eén van die vijf is **geen toets**: `scripts/rapport/bladbeeld.mjs` is
productiecode.

De vier adressen met een kaal huisnummer (`Westblaak 180`, `Vijzelstraat 68`,
`Nieuwe Binnenweg 100`, `Kerkstraat 1`) staan er ook, over veertien bestanden.
Zij zijn **geteld en geen bevinding**: V12's eigen criterium is de
huisnummertoevoeging, en `Kerkstraat 1` is het kanonieke proefadres van deze
repository.

### Waarom geen enkele bestaande poort dit zag

Controle 6 van `schonebranch.mjs` is de enige controle daar die naar INHOUD
kijkt, en zij sluit elke testmap, elk `.test.mjs`, het strategisch dossier en
`scripts/release` zelf uit — plus zij zoekt machinepaden en geen adressen.
`secretaudit.mjs` zoekt credentialvormen. Een adres is geen van beide.

### Wat niet is gemeten, en dat hoort erbij te staan

**Of deze twee adressen een werkelijk bewoond pand aanwijzen, is in deze
sessie niet vastgesteld en valt hier ook niet vast te stellen.** Zij hebben de
vorm die V12 als persoonsgegeven aanmerkt; of de vorm hier een persoon raakt,
is een privacybeoordeling en geen meting. Daarom staat deze voorwaarde als
blokkerend voor een PUSH en niet als defect in de code.

### Wat er moet gebeuren

De vijf plekken vervangen door een proefadres zonder huisnummertoevoeging —
het patroon dat deze repository elders al gebruikt. Dat is **niet** in dit
pakket gedaan, en met reden: `uitvoer/bladbeeld/basislijn.json` is een
vingerafdrukbasislijn op de uitvoer van `scripts/rapport/bladbeeld.mjs`, dus
raakt deze wijziging de basislijn van een ander pakket. Een fixture van een
ander pakket ongevraagd herschrijven levert een rode poort daar op, en dat is
geen reparatie.

### Controle

```
node scripts/release/herkeuring.mjs
  → A · De 26 aangetroffen pandadressen
```

Verwacht na de wijziging: `0 met toevoeging teruggevonden`.

### Terugval

Geen wijziging nodig in de releasearchitectuur: dit is een fixturewijziging
plus één regenereerstap (`node scripts/rapport/bladbeeld.mjs`).
