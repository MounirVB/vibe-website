# Acceptatie fase 0 — perspectief DATA-INTEGRITEIT

Onafhankelijke review van `impl/fase0-20261129` op `34fe45f`, zes commits boven `origin/main`.
Alles hieronder is in deze sessie zelf gedraaid. Niets in de werkboom is gewijzigd behalve dit
bestand; alle mutatieproeven liepen in losse kopieën
(`git archive HEAD | tar -x`) in de scratchpad.

Perspectief: klopt wat de site over de werkelijkheid beweert, en houdt de beoordelingslaag een
onjuiste bewering tegen.

## Wat goed is (vijf regels)

- `haal-geo.mjs` in een kopie: alle **12 plaatsresoluties OPGELOST**, uitvoer **byte-identiek** aan
  de gecommitte `data/geo/` op `ophaaldatum`/`opgehaald` na. `data/geo/` in de werkboom onaangeroerd.
- `npm run seo:bouw` is **deterministisch**: HTML, sitemaps en `vingerafdrukken.json` in een verse
  kopie zijn byte-identiek aan de gecommitte stand.
- `test:seo` 20/20, `seo:vijandig` 20/20, `api` 24 PASS, `seo:poort` 18/18 PASS.
- `qa-host.mjs` reproduceert `SEC-07` onafhankelijk: apex 403 aan echte Chrome, 400 aan Firefox
  124/130, 301 aan Googlebot. Die bevinding staat.
- De claimreparatie zelf werkt: in een kopie met een extra project schuiven telling, opsomming én
  provincierij correct mee uit `projBron`.

---

## BLOKKEREND

### B1 · `/regios` draagt opnieuw een samengestelde onwaarheid — en poort 17 ziet de pagina niet

**Bestand:** `scripts/seo/genereer.mjs:414-423` (gerenderd in `regios.html`)

De gegenereerde `direct_antwoord` luidt letterlijk:

> Er zijn 16 opgeleverde projecten in 11 gemeenten, verdeeld over **4 provincies: Hengelo, Arnhem,
> Duiven, Nijmegen, Renkum, Rheden, Alkmaar, Amsterdam, Medemblik, Purmerend, Tilburg.**

Achter de dubbele punt bij "4 provincies" staan **11 GEMEENTEnamen**. Dat is exact de klasse fout die
`c350216` zegt te hebben verholpen ("noemde achter die gemeentetelling een lijst PROVINCIEnamen"),
nu spiegelbeeldig. Het staat in het blok dat volgens het commitbericht "juist bedoeld is om
geciteerd te worden".

Poort 17 is hier blind. Het patroon eist de eenheid direct achter het getal
(`(\d[\d.]*)\s+(project|projecten|…)`) en het woord `in` direct vóór de drager met dubbele punt. De
zin schrijft "16 **opgeleverde** projecten" en "verdeeld **over** 4 provincies:", dus geen van beide
haken valt.

```
$ node -e "…PATROON van audit.mjs:1100 over regios.html…"
### regios.html -> 0 treffer(s) van poort 17
### regios/gelderland.html -> 1 treffer(s)  nGedragen=10 projecten | nDrager=5 gemeenten | leden=5
$ npm run seo:poort | grep '^17 '
17 Samengestelde claims: telling tegen opsomming  PASS  4 samengestelde claim(s) getoetst op 431 pagina's
```

Vier getoetste claims op 431 pagina's — de vier provinciepagina's met werk. De wortelpagina waar de
gemeten breuk zat, is niet een van de vier. De `getoetst === 0`-waarschuwing (audit.mjs:1144) vuurt
niet, want de provinciepagina's vullen de teller.

**Moet gebeuren:** de zin herschrijven zodat de opsomming aan de gemeentetelling hangt, én poort 17
een tweede haak geven die een dubbele punt met opsomming koppelt aan de *dichtstbijzijnde*
voorafgaande eenheid, niet aan een patroon.

### B2 · Een verzonnen project passeert alle 18 poorten

**Bestand:** `data/bewijs/projecten-geo.json` (claimbron) · `scripts/seo/audit.mjs:782-845` (poort 15)

Poort 15 toetst of een projectlink op een gemeentepagina *volgens `projGeo`* in die gemeente ligt.
`projGeo` wordt nergens tegen de werkelijkheid getoetst — niet tegen `scripts/projecten.json`, niet
tegen de 16 projectpagina's. De poort print in dezelfde run "16 echte projecten" naast een pagina
die er 17 claimt, zonder tegenspraak.

```
# kopie4: één regel toegevoegd aan projecten-geo.json, gemeente 0796, bestaande projectroute
$ node -e "d.per_gemeente['0796']=[{...d.per_gemeente['0202'][0], titel:'Spookproject, s-Hertogenbosch'}]"
$ npm run seo:bouw   # exit=0
15 Projectverwijzingen   PASS  16 echte projecten · 17 projectlink(s) op lokaliteit beoordeeld
17 Samengestelde claims  PASS  4 samengestelde claim(s) getoetst
18 Sjabloonuniciteit     PASS
EINDOORDEEL POORT = PASS
```

Uitkomst op de pagina:

```
$ node -e "sectie id=bewijs uit kopie4/regios/noord-brabant/s-hertogenbosch.html"
Opgeleverd in 's-Hertogenbosch · Dit is wat hier daadwerkelijk is gerealiseerd. …
LINK: href="/project-arnhem-60"
```

`/regios` claimt "17 opgeleverde projecten in 12 gemeenten … 's-Hertogenbosch", en de
bewijssectie van 's-Hertogenbosch zegt "dit is wat hier daadwerkelijk is gerealiseerd" met een link
naar een projectpagina die **Woningportefeuille Arnhem** heet. Geen enkele poort protesteert.
`projecten_totaal` en `gemeenten_met_project` in het bestand zelf worden door geen enkele poort
gelezen (`grep -rn projecten_totaal scripts/` → alleen de schrijver, `haal-bewijs.mjs:299`).

De thesis van `c350216` is "claims uit de bron". Het vertrouwen is verplaatst naar één bestand dat
niemand verifieert, en `npm run seo:bouw` (hard `--offline`) leidt dat bestand niet opnieuw af.

**Moet gebeuren:** poort 15 uitbreiden met een kruisverband
`projGeo` ↔ `scripts/projecten.json`: gelijke slugs, gelijk totaal, en de plaats op de projectpagina
moet de gemeente in `projGeo` opleveren via `plaatsresolutie.json`.

### B3 · `beoordeelTreffer()` geeft EXACT op de verkeerde gemeente — 48 echte gemeenteparen

**Bestand:** `scripts/seo/lib/adresmatch.mjs:99-103`

De plaatstoets is een substringtoets zonder woordgrens en zonder minimumlengte (de straattoets op
regel 109 heeft wél `>= 3`):

```js
naam.includes(gevraagdePlaats) || gemeente.includes(gevraagdePlaats) || gevraagdePlaats.includes(gemeente)
```

Twee live reproducties tegen de echte PDOK Locatieserver, uit de werkboomwortel:

```
$ node --input-type=module -e "
import {beoordeelTreffer} from './scripts/seo/lib/adresmatch.mjs';
… q='Zandvoortselaan 1 Ede' …
console.log(b.uitkomst,'->',b.treffer.weergavenaam,b.treffer.gemeentecode,b.treffer.gemeentenaam);"
EXACT -> Zandvoortselaan 84A-1, 2106CS Heemstede 0397 Heemstede

$ … q='Gronausestraat 1 Oss' …
EXACT -> Gronausestraat 1, 7581CC Losser 0168 Losser
```

Een vraag over **Ede** (0228, Gelderland, Liander) levert `EXACT` op een pand in **Heemstede**
(0397, Noord-Holland, **Stedin**), omdat `"heemstede".includes("ede")`. Een vraag over **Oss**
levert `EXACT` in **Losser**, omdat `"losser".includes("oss")`. Precies de schade die de kopregel
van het bestand benoemt: "de verkeerde gemeente en daarmee de verkeerde netbeheerder".

De omvang is meetbaar, niet hypothetisch:

```
$ node … # alle 342 registernamen tegen elkaar
paren totaal: 48 | andere provincie: 30 | ANDERE NETBEHEERDER: 18
   vraag Ede (0228,Liander) accepteert treffer in Heemstede (0397,Stedin)
   vraag Assen (0106,Enexis) accepteert treffer in Wassenaar (0629,Liander)
   vraag Stein (0971,Enexis) accepteert treffer in IJsselstein (0353,Stedin)
   vraag Waterland (0852,Liander) accepteert treffer in Zwartewaterland (1896,Enexis)
   … (18 in totaal)
```

Dit weerlegt twee dingen die als gereed staan: `DATA-06` in `requirements-status.md:22` ("een
onzinadres geeft GEEN, niet een gokje") en de "EINDREGEL" in
`scripts/seo/test/adresmatch.test.mjs:156` die beweert de hele **klasse** te dekken — hij dekt vier
met de hand gekozen gevallen en mist de klasse. Het `Bergen`-paar in de testset ontsnapt alleen
doordat het register "Bergen (NH)" → `bergen nh` schrijft; bij `Bergen op Zoom` → `bergen op zoom`
slaat de toets wél aan.

**Moet gebeuren:** vergelijk op tokens met woordgrens plus een expliciete aliastabel voor de vier
registersuffixen (`(O)`, `(Gld)`, `(NH)`, `(L)`), niet met `includes`. En de EINDREGEL-test moet de
48 paren uit het register genereren in plaats van vier gevallen op te sommen.

---

## HOOG

### H1 · `nummerUit()` laat het huisnummer stil vallen bij `61a`, `10a`, `10bis`

**Bestand:** `scripts/seo/haal-geo.mjs:97-100`

`/\s(\d{1,5})\b/` kan geen woordgrens vinden tussen `1` en `a`, dus een huisnummer met een
aangeplakte letter levert `null`. Daarmee slaat `beoordeelTreffer` de huisnummertoets (regel 113)
volledig over en wordt de eerste willekeurige fuzzy-treffer EXACT.

```
$ node --input-type=module -e "…nummerUit('Hazenweg 61a')…"
nummerUit("Hazenweg 61a") = null
EXACT -> Hazenweg 3-T01, Hengelo | één passende treffer in gemeente Hengelo (O)

$ node h7.mjs   # 'Nachtegaalstraat 10bis' in 'Utrecht'
UITKOMST= EXACT | top1 = Nachtegaalstraat 1A, 3581AA Utrecht
```

Gevraagd: Hazenweg **61a**. Geantwoord met zekerheid EXACT: Hazenweg **3**. Gevraagd:
Nachtegaalstraat **10bis**. Geantwoord: Nachtegaalstraat **1A**. `10-A` en `10 bis` gaan wél goed —
alleen de meest gangbare schrijfwijze zonder scheidingsteken faalt. Dit is de productievorm van de
eigen projectdata: de hint voor Heelsum is `Bart Crumstraat 20` terwijl het BAG-record
`Bart Crumstraat 20A` heet.

**Moet gebeuren:** huisnummer en toevoeging apart vastleggen
(`/(\d{1,5})\s*([a-zA-Z]{0,3}[\d-]*)/`) en de toevoeging als eigen veld meegeven, niet weggooien.

### H2 · `ONVOLDOENDE_ZEKER` bestaat alleen als er een huisnummer is gevraagd

**Bestand:** `scripts/seo/lib/adresmatch.mjs:144`

`if (gevraagdNr && passend.length > 1)`. Valt het nummer weg (H1) of is het er niet, dan worden
tien verschillende adressen in één gemeente stil `EXACT` op `passend[0]`, met als onderbouwing:

```
waarom = "één passende treffer in gemeente Hengelo (O) (de geocoder meldde 55848 treffers in
          totaal; 10 beoordeeld)"
```

Er passeerden tien treffers, niet één. De `waarom` is onwaar, en dit is woordelijk het scenario dat
de kopregel van het bestand als bestaansreden noemt: "Komen tien fuzzy-treffers uit één gemeente,
dan is de uitkomst OPGELOST en staat er een adres dat niemand heeft gevraagd."

**Moet gebeuren:** de uniciteitstoets op `passend` loskoppelen van `gevraagdNr`, en in de `waarom`
het werkelijke aantal passende treffers noemen.

### H3 · Valse afwijzing: een bestaand adres verdwijnt

**Bestand:** `scripts/seo/lib/adresmatch.mjs:109`

```
$ node h7.mjs   # '1e Van Swindenstraat 1' in 'Amsterdam'
top: Eerste Van Swindenstraat 1, 1093ES Amsterdam [0363] ; …
UITKOMST= GEEN | de geocoder gaf 10 treffer(s), maar geen enkele past bij de vraag
               (beste: 'Eerste Van Swindenstraat 1, 1093ES Amsterdam')
```

PDOK geeft het gevraagde adres als treffer **nummer één**; de beoordeling gooit het weg omdat het
register "Eerste" schrijft en de vraag "1e". In `haal-geo.mjs:131-141` wordt dat
`status: 'NIET_GEVONDEN'` — de locatie verliest gemeente, netbeheerder en lokaal bewijs, en niets
in de keten meldt dat er een legitieme aanvraag is weggevallen. Hetzelfde geldt voor de gangbare
afkortingen (`St.` ↔ `Sint`) en voor plaatsnamen met een registersuffix.

**Moet gebeuren:** een normalisatietabel voor ordinale straatvoorvoegsels (1e/Eerste, 2e/Tweede, …)
en `St./Sint`, plus een gelogde teller op NIET_GEVONDEN die bij >0 een poortregel oplevert.

### H4 · Poort 17 keurt ware data af in tien echte gemeenten

**Bestand:** `scripts/seo/audit.mjs:1123-1132`

`leden` splitst op `/,\s*|\s+en\s+/`. Tien registernamen dragen zelf een komma of " en ".

```
$ node -e "gemeenten met komma of ' en ' in de naam"
West Maas en Waal (0668) | Gilze en Rijen (0784) | Nuenen, Gerwen en Nederwetten (0820) |
Son en Breugel (0848) | Mook en Middelaar (0944) | Aa en Hunze (1680) | Kaag en Braassem (1884) |
Peel en Maas (1894) | Berg en Dal (1945) | Dijk en Waard (1980)

# kopie2: één echt project toegevoegd in 0820
$ npm run seo:bouw   # exit=1
17 Samengestelde claims  FAIL  4 getoetst · 1 bevindingen
  · regios/noord-brabant: zegt '2 gemeenten' maar somt 4 namen op [NIEUW — blokkeert]
EINDOORDEEL POORT = FAIL (1 verplichte poorten)
```

De zin is waar: *"In Noord-Brabant heeft Vibe Energy 2 projecten opgeleverd, in 2 gemeenten:
Nuenen, Gerwen en Nederwetten, Tilburg."* De poort valt rood en stopt de hele keten. 2,9% van
Nederland is hiermee onpubliceerbaar tot iemand de poort aanpast — en audit.mjs:1169 schrijft zelf
dat dát de manier is waarop een poort wordt uitgezet.

**Moet gebeuren:** niet op tekst splitsen. De opsomming moet uit dezelfde array komen als de
telling (een `data-leden="n"`-attribuut op het opsommingselement), zodat de poort structuur
vergelijkt in plaats van interpunctie.

### H5 · De ratel van poort 18 staat op nul marge

**Bestand:** `scripts/seo/audit.mjs:1228-1229` (`MAX_TITEL_SKELETTEN = 339`)

De ratel staat exact op de gemeten waarde. Eén legitieme toevoeging trekt hem over:

```
# kopie3: project toegevoegd in 0277 Rozendaal (pagina stond PENDING)
$ npm run seo:bouw   # exit=1
1  Routeregister  PASS  432 INDEX
18 Sjabloonuniciteit  FAIL  grootste groep 340 (titel) en 344 (H1) · ratel 339/343
EINDOORDEEL POORT = FAIL
```

Een project in een gemeente zónder pagina promoveert die gemeente naar INDEX (bewijsscore), en
precies die ene extra pagina laat de poort vallen. Elk toekomstig project vereist dus een
poortwijziging in dezelfde commit — en een poort die bij elke normale toevoeging rood wordt, wordt
verhoogd zonder lezen.

**Moet gebeuren:** de ratel op het *aandeel* zetten (grootste groep / aantal INDEX) of op de groei
sinds de vorige stand, niet op een absoluut aantal pagina's.

### H6 · Poort 18 meet 339 waar 343 staat

**Bestand:** `scripts/seo/audit.mjs:1190` (`if (n.length < 4) continue;`)

```
$ node p18.mjs
gemeentenamen korter dan 4 tekens: Urk (0184), Ede (0228), Epe (0232), Oss (0828)
met de guard n.length<4 : {"skeletten":92,"grootste":339}
zonder guard (min=1)    : {"skeletten":88,"grootste":343}
   titel Urk = Zakelijke energie in Urk | Vibe Energy
   titel Ede = Zakelijke energie in Ede | Vibe Energy
   titel Epe = Zakelijke energie in Epe | Vibe Energy
   titel Oss = Zakelijke energie in Oss | Vibe Energy
```

Vier pagina's met letterlijk hetzelfde sjabloon worden als uniek geteld. De ratel bewaakt dus een
getal dat vier te laag is, en een nieuwe pagina voor een driekletterige gemeente is voor deze poort
onzichtbaar.

**Moet gebeuren:** de guard vervangen door een woordgrensvervanging
(`\b<naam>\b`), zodat korte namen wél normaliseren zonder in andere woorden te knippen.

### H7 · Een niet-bestaand huisnummer in een straat met een getal lost gewoon op

**Bestand:** `scripts/seo/haal-geo.mjs:93-100` samen met `lib/adresmatch.mjs:51`

```
$ node h2.mjs
>>> plaats='Woudenberg' hint='Laan 1940-1945 9999'  (straat='Laan' nr="1940")
    UITKOMST= ONVOLDOENDE_ZEKER treffer= Laan 1940-1945 1, 3931CR Woudenberg
>>> plaats='Nijmegen' hint='Plein 1944 99999'  (straat='Plein' nr="1944")
    UITKOMST= ONVOLDOENDE_ZEKER treffer= Plein 1944 79, Nijmegen
```

`straatUit` knipt bij het eerste getal, dus de straatnaam wordt "Laan" en het *jaartal in de naam*
wordt het huisnummer. Dat jaartal zit in elke treffer, dus elk huisnummer "past". `haal-geo`
behandelt ONVOLDOENDE_ZEKER als opgelost (regel 152-159 werpt alleen bij meerdere gemeentecodes) en
schrijft `status: 'OPGELOST'` met `treffer: "Laan 1940-1945 1"` voor een vraag over huisnummer 9999.
Voor de gemeentevraag is dat ongevaarlijk; het veld `treffer` is onwaar en de Report Engine, waar
dit module volgens zijn eigen kopregel voor bedoeld is, krijgt een pand dat niemand vroeg.

**Moet gebeuren:** het laatste getalgroepje als huisnummer nemen, niet het eerste, en de
straatnaam uit het antwoord van de geocoder halen (`straatnaam`-veld) in plaats van uit de hint.

---

## MIDDEN

### M1 · "KETEN VOLLEDIG GEDRAAID" terwijl vier van de tien stappen zijn overgeslagen

`package.json:8` → `seo:bouw = node scripts/seo/bouw.mjs --offline`. `bouw.mjs:62-66` slaat
`haal-geo`, `haal-bewijs`, `haal-bedrijfstakken` en `haal-netbeheerder` over, en `bouw.mjs:83`
print daarna onvoorwaardelijk:

```
>>> haal-geo — OVERGESLAGEN (--offline)
>>> haal-bewijs — OVERGESLAGEN (--offline)
>>> haal-bedrijfstakken — OVERGESLAGEN (--offline)
>>> haal-netbeheerder — OVERGESLAGEN (--offline)
…
KETEN VOLLEDIG GEDRAAID.
```

Die letterlijke zin wordt in `1be5242` en in de baseline als bewijsregel aangehaald. Een
overgeslagen stap heet NIET GEDRAAID, niet VOLLEDIG.

### M2 · De postcode wordt als huisnummer gelezen

`lib/adresmatch.mjs:51`. De testset bevestigt het zelf
(`adresmatch.test.mjs:31`: `huisnummers('Hazenweg 61, 7556BM Hengelo')` → `['61','7556']`). Een
viercijferig huisnummer kan dus matchen op een postcode:

```
>>> plaats='Hengelo' hint='Hazenweg 7556'  ->  ONVOLDOENDE_ZEKER, treffer Hazenweg 2
```

Huisnummer 7556 bestaat niet aan de Hazenweg; de vraag lost toch op.

### M3 · De beoordeling hangt aan een venster van 10 rijen

`haal-geo.mjs:106` vraagt `rows=10` op een respons met `numFound` tot 635.227. EXACT, AMBIGU en GEEN
worden bepaald op wat PDOK vandaag bovenaan zet. Verandert die rangschikking, dan verandert de
gecommitte `plaatsresolutie.json` zonder dat er één regel code wijzigt. De `waarom` vermeldt het
eerlijk, maar de poort heeft geen stabiliteitstoets.

### M4 · Het commentaar bij poort 18 is niet de gemeten stand

`audit.mjs:1163-1165` zegt "90 titelskeletten en 87 H1-skeletten … 341 pagina's delen één
titelskelet". Gemeten in dezelfde run: 92, 88 en 339. `requirements-status.md:18` noemt wél 92/339.

---

## LAAG

- **L1** `haal-geo.mjs:110` filtert zelf op `exacteNaam`; is de lijst daarna leeg, dan luidt de
  uitkomst "de geocoder gaf geen enkele treffer met een gemeentecode" (`adresmatch.mjs:84`). De
  geocoder gaf ze wel — de aanroeper gooide ze weg. Dat maakt een fout in `exacteNaam` niet te
  onderscheiden van een leeg antwoord.
- **L2** `beoordeelTreffer({plaats: ''}, docs)` doet geen enkele toets: `!gevraagdePlaats` maakt
  `plaatsKlopt` waar en `gevraagdeStraat` leeg. Uitkomst: `EXACT` op `docs[0]`. Voor een
  herbruikbaar module met de Report Engine als tweede afnemer hoort een lege vraag te werpen.

---

## Wat ik zelf heb gedraaid

| commando | uitkomst |
|---|---|
| `npm run test:seo` | 20/20 pass |
| `npm run seo:poort` | 18/18 PASS, EINDOORDEEL POORT = PASS |
| `npm run seo:vijandig` (werkboom, muteert alleen een tempmap) | VIJANDIGE QA = PASS (20/20), exit 0 |
| `node scripts/seo/qa-host.mjs` | EINDOORDEEL HOST = FAIL (4 bevindingen) — SEC-07 bevestigd |
| `cd api && npm test` | 24 PASS, 0 FAIL |
| `npm run seo:bouw` in verse kopie | exit 0, uitvoer byte-identiek aan de gecommitte HTML |
| `GEO_OPHAALDATUM=2026-11-29 node scripts/seo/haal-geo.mjs` in kopie | 12/12 OPGELOST, diff alleen datumvelden |
| kopie2: project in 0820 → `npm run seo:bouw` | exit 1, poort 17 FAIL op ware data |
| kopie3: project in 0277 → `npm run seo:bouw` | exit 1, poort 18 ratel 340 > 339 |
| kopie4: fantoomproject in 0796 → `npm run seo:bouw` | **exit 0, alle 18 poorten PASS** |
| live PDOK `/free?fq=type:adres` (read-only) | 14 vragen; de twee valse EXACT's en de valse GEEN gereproduceerd |

Reproductiescripts: `/private/tmp/claude-501/-Users-mounirvanbinsbergen/b00e6044-13ed-4c57-b727-b808ca20e5c5/scratchpad/di/`
(`pdok.mjs`, `h1.mjs`, `h2.mjs`, `h5.mjs`, `h6.mjs`, `h7.mjs`, `h8.mjs`, `p17.mjs`, `p18.mjs`).

## Niet gemeten

- `haal-bewijs.mjs`, `haal-bedrijfstakken.mjs` en `haal-netbeheerder.mjs` zijn niet gedraaid —
  `npm run seo:bouw` slaat ze over (`--offline`) en ik heb de netwerkvariant niet gedraaid om de
  gecommitte bewijsbestanden niet te hoeven vergelijken met een verschoven bronstand.
- De meetlaag in `vibe/chrome.js` is alleen via de zes unit tests gezien, niet in een browser.
- `MEAS-01`/GA4 en de conversiebestemming zijn niet live getoetst; dat valt buiten
  data-integriteit en buiten de toegangen.

## Eindoordeel

**FAIL voor productie-uitrol.** Drie blokkerende bevindingen, en alle drie raken dezelfde naad: de
beoordelingslaag toetst zichzelf (pagina tegen `projGeo`, claim tegen patroon, treffer tegen
substring) in plaats van tegen de werkelijkheid. `B2` is de ernstigste, want hij maakt elke
projectclaim op de site onverifieerbaar terwijl de hele commitreeks op het tegendeel is gebouwd.
`B1` staat vandaag live in het blok dat voor citatie is bedoeld.
