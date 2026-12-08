# Uitvoeringsdocument — externe wijzigingen die nog GEEN toestemming hebben

> **Niets in dit document is uitgevoerd.** De opdracht geeft uitdrukkelijk geen toestemming voor
> DNS-, wildcard-, SPF-, DKIM- of DMARC-wijzigingen, verwijdering van subdomeinen, externe
> hostingwijzigingen of verwijdering van Search Console-sitemaps. Dit is de uitvoeringsvolgorde,
> klaar om af te werken zodra de directie akkoord geeft.
>
> De volgorde is **apex → wildcard → mail → subdomeinen**, en die volgorde is niet willekeurig:
> elke stap verkleint de verrassingsruimte van de volgende.

Alle metingen zijn van 29 november 2026 en komen uit
`docs/seo-geo-strategy-fase2/registers/beveiligingsrisicoregister.md`.

---

## Vooraf — twee dingen die eerst moeten

### V1 · Vaststellen welke partij feitelijk de mail verstuurt

**NIET GEMETEN:** of er een DKIM-selector is geconfigureerd, en welke partij de uitgaande post
verzorgt. Zonder dat antwoord mag DMARC niet op `quarantine`: dan verdwijnt legitieme post.

Dit is geen DNS-wijziging maar een inventarisatie, en hij hoort vóór stap 3.

### V2 · Een terugrolpad dat werkelijk werkt

Noteer vóór elke wijziging de **huidige** recordwaarde en de TTL. Houd de TTL tijdens de operatie
laag (300 s) zodat terugrollen in minuten werkt in plaats van in uren.

> **De val die ik zelf ben ingelopen.** Een eerdere versie van het beveiligingsregister stelde
> voor om een subdomeinrecord te verwijderen en daarna op NXDOMAIN te controleren. Dat zou
> **altijd** hebben gefaald: er bestaat een wildcard, dus verwijdering valt terug op de wildcard en
> nooit op NXDOMAIN. Een controle die niet kán slagen, is geen controle.

---

## Stap 1 · De apex weghalen bij de oude hosting — **P1, het dringendst**

### Wat er aan de hand is

| user-agent op `https://vibeenergy.nl/` | respons |
|---|---|
| **Firefox/130** | **HTTP 400** |
| Firefox/120 | 301 |
| Chrome/131 | 301 |
| **Googlebot** | **301** |

`dig A vibeenergy.nl` → **213.249.67.37** = `server027.mijndomeinhosting.nl`. De apex van het
hoofddomein wordt vandaag door de **oude** hosting beantwoord, en die geeft moderne Firefox een
foutmelding.

**Waarom dit boven alles staat.** De non-www-host draagt **136 van de 472 klikken (28,8 %)** in de
gemeten historie. Googlebot komt er wél doorheen, dus er is **geen SEO-schade en geen enkel
SEO-instrument ziet dit**. Het is puur verlies van echte bezoekers, onzichtbaar voor elke meting
die op Googlebot leunt.

### De wijziging

Laat de apex beantwoorden door dezelfde laag die `www` al bedient, in plaats van door de oude
shared hosting. Dat is één A-record (of ALIAS/ANAME, afhankelijk van wat de DNS-provider
ondersteunt).

### Controle achteraf — en deze moet kunnen falen

| # | controle | geslaagd als |
|---|---|---|
| 1.1 | `curl -A "Mozilla/5.0 … Firefox/130.0" -I https://vibeenergy.nl/` | **301**, niet 400 |
| 1.2 | dezelfde aanroep met Chrome/131, Firefox/120, Safari, Edge, Googlebot | alle **301** |
| 1.3 | de doorverwijzing komt uit op `https://www.vibeenergy.nl/` | één hop, geen keten |
| 1.4 | `curl -I https://vibeenergy.nl/contact` | pad **en** query blijven behouden |
| 1.5 | `scripts/seo/qa-host.mjs --streng` | PASS op de volledige UA-matrix |

> Dat harnas bestaat al sinds fase 0 en faalt vandaag met vier bevindingen. **Na deze stap hoort
> het groen te worden.** Wordt het dat niet, dan is de wijziging niet af.

### Terugrollen

Het oude A-record terugzetten. Impact van terugrollen: terug naar de huidige situatie, dus
Firefox-gebruikers krijgen weer 400. Geen dataverlies.

---

## Stap 2 · De wildcard `*.vibeenergy.nl` opruimen — **P2**

### Wat er aan de hand is

`willekeurig-niet-bestaand-12345.vibeenergy.nl` → **213.249.67.37**.

Elke verzonnen subdomeinnaam leidt naar de oude shared hosting. Dat betekent drie dingen:

1. Er is geen enkele manier om vast te stellen welke subdomeinen *echt* bestaan.
2. Een verwijderd subdomein verdwijnt niet — het valt terug op de wildcard.
3. Wat de oude hosting op die namen serveert, is **NIET GEMETEN** per naam.

### De wijziging

De wildcard verwijderen en de subdomeinen die werkelijk in gebruik zijn, expliciet vastleggen.

**Dit moet ná stap 1**, want zolang de apex op diezelfde host staat, raken de twee wijzigingen
verstrengeld en is bij een storing niet te zien welke het veroorzaakte.

### Vóór de wijziging — en dit is de kern van deze stap

**Inventariseer welke subdomeinen in gebruik zijn.** De wildcard verbergt dat vandaag volledig.
Bronnen voor die inventaris: het DNS-beheerpaneel, de Search Console-properties, certificaatlogs,
en de verwijzingen in de repository.

**Zonder die inventaris mag deze stap niet.** Een wildcard weghalen zonder te weten wat erachter
leefde, zet werkende diensten uit.

### Controle achteraf

| # | controle | geslaagd als |
|---|---|---|
| 2.1 | `dig A willekeurig-niet-bestaand-12345.vibeenergy.nl` | **NXDOMAIN** |
| 2.2 | elk geïnventariseerd subdomein | resolveert nog, en naar de juiste bestemming |
| 2.3 | `dig A www.vibeenergy.nl` en `dig A dashboard.vibeenergy.nl` | ongewijzigd |

---

## Stap 3 · Het mailbeleid — **P2, en goedkoper op te lossen dan het lijkt**

### Wat er aan de hand is

| record | huidige waarde |
|---|---|
| DMARC | `_dmarc.vibeenergy.nl` → `dmarc-none.mijndomein.nl.` — een **providerrecord** met **`p=none`** |
| SPF | `v=spf1 a mx include:spf.mijndomeinhosting.nl ~all` |

Twee problemen:

1. **`p=none` handhaaft niets.** Een bericht dat SPF en DKIM niet haalt, wordt niet geweigerd en
   niet in quarantaine gezet. En omdat het een providerrecord is, staat er ook geen `sp=` voor
   subdomeinen.
2. **Het mechanisme `a` machtigt het A-record van het domein** — en dat is `213.249.67.37`, de
   shared-hostingserver. **Elke klant op diezelfde server is daarmee gemachtigd om namens
   `vibeenergy.nl` te mailen.**

Het tweede is concreter dan het eerste: het vraagt geen DNS-overname en geen account bij een
derde, alleen een plek op dezelfde shared hosting.

### Waarom dit ná stap 1 en 2 komt

Het SPF-mechanisme `a` verwijst naar het A-record van de apex. **Stap 1 verandert dat A-record.**
Wie het mailbeleid eerst aanpakt, past het aan op een adres dat daarna verandert — en moet het
twee keer doen.

### De wijziging, in deze volgorde

| # | wat | waarom in deze volgorde |
|---|---|---|
| 3.1 | een eigen DMARC-record met **`p=none` en een `rua=`-rapportadres** | eerst **meten** wie er namens het domein mailt. `p=none` verandert niets aan de bezorging; het rapportadres maakt zichtbaar wat er is |
| 3.2 | twee tot vier weken rapporten lezen | pas dan is bekend welke verzenders legitiem zijn |
| 3.3 | SPF: `a` vervangen door een expliciete `include:` of `ip4:` van de werkelijke mailuitgang | nu pas is bekend wat die uitgang is |
| 3.4 | DKIM controleren en zo nodig inrichten | zonder DKIM breekt doorgestuurde post onder een strenger beleid |
| 3.5 | DMARC naar **`p=quarantine` met `sp=quarantine`** | pas als 3.2 t/m 3.4 klaar zijn |

> **Stap 3.5 niet overslaan naar `p=reject`.** Quarantaine is terugdraaibaar in de perceptie van
> de ontvanger; een geweigerde zakelijke e-mail is dat niet.

### Controle achteraf

| # | controle | geslaagd als |
|---|---|---|
| 3.a | `dig TXT _dmarc.vibeenergy.nl` | een **eigen** record, met `rua=` |
| 3.b | `dig TXT vibeenergy.nl` | geen `a`-mechanisme meer in het SPF-record |
| 3.c | een testbericht vanaf elke bekende legitieme verzender | komt aan, en haalt SPF én DKIM |
| 3.d | DMARC-rapporten na twee weken | geen legitieme verzender die faalt |

---

## Stap 4 · `aanvragen.vibeenergy.nl` — **P2, en anders dan eerst gedacht**

### Wat er aan de hand is

Dit is **geen klassieke dangling CNAME.** De hostnaam is bij de dienst van de derde partij
**geregistreerd** — de edge weigert onbekende namen, dus de naam is niet vrij op te eisen. De
houder is onbekend. De naam staat geregistreerd sinds **2024-07-03**.

Het risico is dus niet "iemand kan dit overnemen", maar "een derde partij publiceert onder onze
domeinnaam en wij weten niet wie".

### Waarom dit als laatste komt

Pas na stap 2 is zichtbaar of deze naam een **eigen** record heeft of alleen via de wildcard
bestond. Dat verschil bepaalt de hele aanpak, en het is vandaag niet vast te stellen.

### De wijziging — en de voorwaarde eraan

**Eerst uitzoeken wie de houder is.** Pas als dat bekend is, is een besluit mogelijk:

| situatie | handeling |
|---|---|
| de houder is een bekende leverancier van Vibe Energy | niets; vastleggen in het register |
| de houder is onbekend of onbereikbaar | het CNAME verwijderen |
| de naam blijkt alleen via de wildcard te bestaan | stap 2 heeft hem al opgelost |

> **Niet doen:** de hostnaam bij de dienst claimen om te bewijzen dat het kan. Dat is een
> opeisingshandeling op een naam waarvan de houder onbekend is, en de opdracht verbiedt het
> uitdrukkelijk.

### Controle achteraf

`dig CNAME aanvragen.vibeenergy.nl` → **NXDOMAIN** na verwijdering, en dat is pas een geldige
controle **nadat de wildcard weg is** (stap 2).

---

## Wat bewust NIET in dit document staat

| | |
|---|---|
| **sitemapverwijdering in Search Console** | de opdracht verbiedt het, en er is geen gemeten reden voor. B4 (de beveiligingsmelding in Search Console) is **ONBEKEND** — niet te lezen zonder toegang. Zie actie A3 in de actielijst |
| **verwijdering van bestaande URL's** | `/waarom-vibe.html` geeft **HTTP 200** met een canonical naar `/over-ons` en is een **opzettelijk gebouwde doorverwijsstub**. Een eerdere versie van het register noemde hem een 410 zonder eigen onderwerp; dat voorstel zou werkend werk hebben gesloopt |
| **migratie weg bij de oude hosting in zijn geheel** | dat is een project, geen DNS-wijziging. Stap 1 haalt de apex weg; de rest van de migratie is een afzonderlijk besluit |

## Samenvatting voor de directie

| stap | ernst | duur | risico bij uitvoeren | risico bij niets doen |
|---|---|---|---|---|
| **1 · apex** | **P1** | minuten | laag, terugrolbaar | **28,8 % van de historische klikken loopt op een foutmelding voor moderne Firefox**, en geen instrument ziet het |
| 2 · wildcard | P2 | uren, door de inventaris | **middel** — zonder inventaris gaan diensten uit | elk verzonnen subdomein wijst naar de oude hosting |
| 3 · mail | P2 | weken, door de meetperiode | laag als de volgorde wordt aangehouden | iedereen op dezelfde shared hosting mag namens het domein mailen |
| 4 · subdomein | P2 | afhankelijk van het uitzoekwerk | laag | een onbekende derde publiceert onder de domeinnaam |

**Stap 1 is de enige met directe commerciële schade vandaag, en de goedkoopste van de vier.**
