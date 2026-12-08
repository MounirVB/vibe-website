# Onafhankelijke review — gebied SEO (§21–§28)

BASE SHA = 4f36797c14d3c2f24696506b06b77ad11b599245 (`git status --porcelain` leeg bij aanvang)
Gemeten op 2026-12-03. READ-ONLY: geen bestand in de repo gewijzigd; alle hulpscripts in
`/var/folders/s6/m5yjf1fs5k5_jr3dhxkhms0r0000gn/T/tmp.oJB1U5HGrh`. Geen schrijvende generator
gedraaid, geen `scripts/toets.mjs`, geen mutatieproef, `.sync/` niet aangeraakt, geen extern verzoek.

---

## Wat ik heb gemeten

### M1 · De drie getallen uit §21 zelf nagemeten

```
$ ls *.html | wc -l
      61
$ find . -name '*.html' -not -path './node_modules/*' -not -path './.git/*' -not -path './api/*' \
    -not -path './uitvoer/*' -not -path './docs/*' -not -path './intelligence/*' \
    -not -path './beheer/*' -not -path './aanvraag/*' -not -path './scripts/*' | wc -l
     448
$ ... | awk -F/ 'NF==1{print "(wortel)"} NF>1{print $1}' | sort | uniq -c | sort -rn
 349 regios
  61 (wortel)
  17 kennis
  11 sectoren
  10 toepassingen
```

Eigen telling van de knoppen over diezelfde 448 bestanden:

```
paginas: 448
paginas met >=1 data-conversie attribuut: 395
paginas met >=1 href naar /aanvraag: 395
TOTAAL href-voorkomens met 'aanvraag': 745
```

`data/seo/paginaclassificatie.json` → `samenvatting.aantal_paginas: 448`;
`per_paginatype.gemeente: 337` + `regio: 12` = 349.
**448, 349 en 395 kloppen exact met de documenten. Geen van de drie is te hoog opgeschreven.**

### M2 · Elke uitgegeven bestemming tegen `lib/hostregels.mjs`, beide hostvarianten

Alle `href=` uit de 448 pagina's door `komtAan()` gehaald, onder `MET_DIRECTORY_INDEX` én
`ZONDER_DIRECTORY_INDEX`:

```
paginas: 448 hrefs totaal: 36813 absolute interne: 30046
AANTAL UNIEKE KAPOTTE BESTEMMINGEN: 0
```

En de 35 relatieve hrefs, opgelost t.o.v. de verwijzende pagina: **35× OK, 0× 404.**

### M3 · Wat de poort `hostregels.test.mjs` werkelijk dekt

```
conversieOverzicht() routes: 423
BESTEMMING: {"route":"aanvraag","anker":""}
route-velden: url, aan, product, rapportagetype, entiteit, kop, tekst, ctaTekst,
              ctaRoute, ctaUrl, parameters, automatisch, secundair, fallback
VELDEN MET EEN PAD: url, ctaUrl, secundair.href
met secundair: 423        met aan=true: 419
unieke ctaUrl-PADEN in het model: /aanvraag
unieke secundair-PADEN in het model: /projecten
```

Daarnaast op schijf gemeten:

```
paginas met /energieadvies...#aanvraag href: 349
paginas met /aanvraag? href: 395
energieadvies.html bevat id="aanvraag"? true
aanvraag/index.html bestaat? true
```

Uitgegeven (doel, `p`)-combinaties over alle 448 pagina's:

```
  352x  /aanvraag       p=gebiedsadvies
  349x  /energieadvies  p=gebiedsadvies
   22x  /aanvraag       p=oplossingadvies
   16x  /aanvraag       p=netcongestie
    5x  /aanvraag       p=pandadvies
```

### M4 · Capaciteitskaart — alle bronstrings, niet alleen de twee van de poort

Strings rechtstreeks uit `KLEUR` in `scripts/rapport/capaciteit/model.mjs` gehaald (5 legenda's +
5 definities) plus de gebiedsnaam uit de poort, en over dezelfde 448 openbare pagina's gelegd:

```
TE TOETSEN STRINGS (11): [legenda code 0] [definitie code 0] [legenda code 1] [definitie code 1]
  [legenda code 2] [definitie code 2] [legenda code 3] [definitie code 3] [legenda code -1]
  [definitie code -1] [gebiedsnaam fixture]
openbare paginas gescand: 448
TOTAAL TREFFERS: 0

--- welke van deze strings staan NIET in BRONWAARDEN van de poort ---
ONBEWAAKT [definitie code 0]  "De netbeheerder heeft (nog) geen tekort aan transportcapaciteit."
ONBEWAAKT [legenda code 1]    "Transportcapaciteit beperkt beschikbaar zonder wachtrij"
ONBEWAAKT [definitie code 1]  "De netbeheerder verwacht (nog) geen tekort ..."
ONBEWAAKT [legenda code 2]    "Gebied is in onderzoek met wachtrij"
ONBEWAAKT [definitie code 2]  "Er is een tekort aan transportcapaciteit. De netbeheerder onderzoekt ..."
ONBEWAAKT [definitie code 3]  "Er is een tekort aan transportcapaciteit. Geen (extra) congestiemanagement ..."
ONBEWAAKT [legenda code -1]   "Kleur wordt later toegevoegd"
ONBEWAAKT [definitie code -1] "Er is onvoldoende of onvoldoende kwalitatieve data over dit gebied ..."
```

Patroonsweep op dezelfde 448, naar gebiedsnamen, kleuren en wachtrijen:

```
congestiestatus: 347 paginas   bv. kennis/netcongestie-uitgelegd.html
Station X nnn kV: 0 paginas
kleur-als-status: 0 paginas
wachtrij met getal: 0 paginas
kleurcode: 1 paginas
capaciteitskaart: 378 paginas  bv. energieadvies.html
netvlak: 0 paginas
MVA/MW capaciteit: 0 paginas
```

Context nagelezen: de 347 dragen *"Wij kennen Assen daarom geen congestiestatus toe"* en de 378
dragen *"Bron: Capaciteitskaart elektriciteitsnet, Netbeheer Nederland (2026-10-10)"* plus een link.
**Eigen proza en een bronvermelding, geen bronwaarde.** De poort matcht niet op zijn eigen
patroontabel: `scripts` staat in `UITGESLOTEN_MAPPEN` (`classificeer.mjs:72-84`), dus het
testbestand zelf wordt niet gescand. Dat is hier goed gedaan.

### M5 · Canonicals, titels, descriptions, noindex, noscript

```
paginas: 448
ZONDER canonical: 1   404.html
MEERDERE canonicals: 0
CANONICAL != eigen URL: 16
CANONICAL door >1 pagina geclaimd: 7
DUBBELE <title>: 4        DUBBELE description: 4        ZONDER description: 0
NOINDEX: 17
NOSCRIPT met <a>: 432
```

```
MISMATCH-paginas (16): alle 16 met "noindex "
INDEXEERBARE paginas met vreemde canonical: 0
```

Sitemaps:

```
sitemap-nationaal.xml:  81 <loc>,  81 <lastmod>   2026-11-10 x37 · 2026-10-28 x31 · 2026-12-03 x11 · 2026-11-09 x1 · 2026-11-29 x1
sitemap-regios.xml:    350 <loc>, 350 <lastmod>   2026-11-29 x350
sitemap.xml:             2 <loc>,   2 <lastmod>
```

81 + 350 = 431 = 448 − 17 noindex. Klopt.

Noscript-navigatie vs. de echte navigatie:

```
[index.html] noscript-links:21  UITSLUITEND in noscript:21
   <nav> buiten noscript: 0, links daarin: 0
```

Maar in `vibe/chrome.js`:

```
aanwezig@5028 netcongestie   ctx: "... var OPLOSSINGEN = [\n    ['netcongestie', 'net', 'Netcongestie', ..."
aanwezig@5159 systeem-energieopslag        aanwezig@5285 systeem-zonnepanelen
aanwezig@5407 systeem-laadpalen            aanwezig@5521 laadplein
aanwezig@5659 vibe-control                 aanwezig@5779 microgrids
aanwezig@5900 energy-hubs                  aanwezig@6629 sectoren
... kolom('Oplossingen', OPLOSSINGEN, true) ...
```

**Alle 21 noscript-links worden door `chrome.js` uit slug-arrays opgebouwd. Geen cloaking.**

### M6 · Lastmod volgt de inhoud — grootboek tegen de schijf

`datumVoorInhoud()` (`lib/vingerafdruk.mjs:147-165`) hasht met `sha256(...).slice(0,16)`; voor een
handgeschreven pagina is dat het kale bestand. Over alle 432 grootboekroutes, minus de 397 in
`data/seo/gegenereerd.json`:

```
gegenereerde bestanden in gegenereerd.json: 397
routes in grootboek: 432
HANDGESCHREVEN routes getoetst: 35  hash klopt: 33  WIJKT AF: 1  geen bestand: 1
   nieuws/qa-fixture-testbericht  GEEN BESTAND  lastmod-in-grootboek=2026-11-10
   systeem-zonnepanelen  HASH WIJKT AF (grootboek 848f4a5ce9d4abf5 vs schijf 70b60a6664738151)  lastmod-in-grootboek=2026-12-03
```

Gecommit, niet werkboomruis:

```
$ git status --porcelain systeem-zonnepanelen.html data/seo/vingerafdrukken.json
(leeg)
hash van HEAD-versie: 70b60a6664738151
hash van schijf     : 70b60a6664738151
grootboek in HEAD   : {"hash":"848f4a5ce9d4abf5","gewijzigd":"2026-12-03"}
treffers in routes.json: 0   (voor qa-fixture-testbericht)
```

### M7 · Verlopen inhoud — vandaag 2026-12-03

Alle NL-datums uit de platte tekst van de 448 pagina's, gefilterd op een open/sluit/loket-context:
54 treffers, nagelezen. De meeste zijn publicatiedatums of "Gecontroleerd op". Wat overblijft, uit
`subsidies.html` (bron `data/inhoud/hub/subsidies.json`):

```
[46] Flex-e  "... is per 4 oktober 2026 overtekend en het loket sluit 15 oktober 2026 om 17:00."
[48] SDE++   "Gesloten; opent 27 oktober 2026 en sluit 26 november 2026 om 17:00."
[49] DUMAVA  "Loket open tot 16 oktober 2026 om 17:00, en bijlage 3 bevat de maatregel H.3 Energieopslag."
[47] SPRILA  "Loket open tot 18 december 2026 om 12:00."            <- nog geldig
[122]        "Blijven over: EIA, Flex-e en SPRILA."
[137]        "Alle standen, loketdata en voorwaarden hierboven zijn gecontroleerd op 10 oktober 2026 ..."
```

Geen vervalmechanisme aanwezig:

```
$ grep -rn "geldig_tot|vervalt|verloopt|verloopdatum|sluit_op|loket_sluit" scripts/seo data/inhoud
(geen treffer die een vervalveld definieert)
$ grep -n "actualiteit|peildatum|gewijzigd|gecontroleerd" data/inhoud/SCHEMA.md
28: | `claims` | ... `[{tekst, bron, bron_url, bron_datum}]` |
29: | `gewijzigd` | ja | ISO-datum van de laatste inhoudelijke wijziging |
```

### M8 · Een lege uitkomst mag geen nul zijn

```
### OPENBARE PAGINA'S (448 bestanden)
  nul als getalwaarde: 0 bestanden        0 met eenheid: 0 bestanden
  euro nul: 0 bestanden                   nul van nul: 0 bestanden
  'geen gegevens': 5 bestanden, 5 voorkomens  (alle 5 "geen meting", eigen proza)

### AUTHORITY-PRODUCTEN (455 bestanden)
  0 met eenheid: 160 bestanden, 160 voorkomens   bv. ".../gm0014.html" -> "0 ha"
```

Nagetrokken naar de bron (`data/bewijs/bedrijventerreinen.json`):

```
terreinen totaal: 3646
ha_uitgeefbaar numeriek: 3646  (==0: 3098 , >0: 548 )   NIET-numeriek: 0
gemeenten: 338
gemeenten waar som(ha_uitgeefbaar)==0: 129
gemeenten waar GEEN ENKEL terrein een numerieke ha_uitgeefbaar heeft: 0
Groningen (0014): [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]
```

**De "0 ha" is een gemeten nul, geen lege meting.** De code eronder is wel kwetsbaar — zie B6.

### M9 · §23 plaatsnaamvervanging — de beslissende proef

Van elke regiopagina de gemeentenaam, de provincienaam en alle cijfers verwijderd, dan gehasht:

```
regiopaginas: 349
UNIEKE romp-vingerafdrukken na verwijdering van naam+provincie+alle getallen: 349
rompen die door MEERDERE paginas worden gedeeld: 0
paginas in zo'n groep: 0
```

Overlapmeting op 8-woordshingles, steekproef 60 pagina's, 1770 paren:

```
gemiddeld aantal woorden: 944
GEMIDDELDE Jaccard-overlap: 0.3011
MAXIMALE overlap: 0.4598   (regios/gelderland/epe.html vs regios/gelderland/ermelo.html)
shingles die in ALLE 60 paginas voorkomen: 94 van gem. 917  -> 10.3%
```

**Geen plaatsnaamvervanging. §23 is op dit punt gehaald.**

### M10 · Model tegen schijf — de conversie-integratie

```
routes in model: 423   aan=true: 419
aan=true met bestand EN knop: 393
aan=true zonder bestand: 0
aan=true MET bestand maar ZONDER data-conversie: 26
   /energieadvies /energy-hubs / /industrie-logistiek /industrie-recreatie /industrie-vastgoed
   /industrie-vve /kennis/ems-energiemanagementsysteem /microgrids /project-bart-crumstraat
   /project-burchtstraat /project-dormio-medemblik /project-formupgrade /project-hazenweg-61
   /project-hedin-alkmaar /project-hedin-amsterdam /project-ketsheuvel /project-kwakkenbergflat
   /project-nieuw-schoonoord /project-piersonstraat /project-purmerend /project-ratio-16
   /project-schouwburgring /project-van-beethovenstraat /systeem-laadpalen /vibe-control
paginas MET knop die NIET in het model staan: 0
```

Die 26 zijn in `data/seo/conversie-integratie.json` alle `BEWUSTE_UITZONDERING` met reden
("de knop boekt een afspraak via Calendly; dat is een bewuste commerciële keuze"). Geen defect.

```
conversie-integratie.json telling: {"UITGEZONDERD":25,"BEWUSTE_UITZONDERING":28,"ONGEWIJZIGD":386,"AANGESLOTEN":9}
herteld uit paginas[]:             {"UITGEZONDERD":25,"BEWUSTE_UITZONDERING":28,"ONGEWIJZIGD":386,"AANGESLOTEN":9}
waarvan MET data-conversie op schijf: {"UITGEZONDERD":0,"BEWUSTE_UITZONDERING":0,"ONGEWIJZIGD":386,"AANGESLOTEN":9}
```

De vier `aan=false`-routes:

```
/industrie-residentieel          bestand=true  HEEFT KNOP=false  rapportagetype=portefeuillescan
/project-arnhem-60               bestand=true  HEEFT KNOP=false  rapportagetype=portefeuillescan
/sectoren/bedrijventerreinen     bestand=true  HEEFT KNOP=true   rapportagetype=bedrijventerreinrapportage
/toepassingen/meerdere-locaties  bestand=true  HEEFT KNOP=true   rapportagetype=portefeuillescan
```

Knoptekst en href van die twee, model tegen schijf:

```
### /sectoren/bedrijventerreinen  (vlag aan=false)
MODEL ctaTekst = "Vraag een energieadvies voor dit gebied aan"
SCHIJF tekst   = "Vraag een energieadvies voor dit gebied aan"     -> identiek, terugval werkt
SCHIJF href    = /aanvraag?...&rapportagetype=bedrijventerreinrapportage
```

Dat laatste is met opzet en wordt getoetst (`conversie.test.mjs:294-313`,
"de terugval bewaart de oorspronkelijke intentie in zijn parameters"). Geen bevinding.

### M11 · §27 — waar staan de Authority-producten

```
$ git ls-files 'uitvoer/**/*.html' | wc -l
     457
$ cat railpack.json
  "exclude": [ ..., "uitvoer", "uitvoer/**" ]
$ grep -c authority sitemap-nationaal.xml sitemap.xml sitemap-regios.xml
  sitemap-nationaal.xml:0   sitemap.xml:0   sitemap-regios.xml:0
linkt een openbare pagina naar authority/uitvoer?  TREFFERS: 0  (de ene schijntreffer was
  "monitoring" in een intentie-parameter)
bronwaarde-sweep over die 457: bestanden gescand: 457 treffers: 0
```

`robots.txt` noemt `uitvoer/` en `beheer/` niet, maar beide staan in de railpack-exclude, en
`beheer/index.html` draagt `noindex=true`. Geen bronwaardelek via die weg.

### M12 · De poorten van mijn gebied

```
$ node --test "scripts/seo/test/*.test.mjs"
ℹ tests 191
ℹ suites 17
ℹ pass 191
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 623.108
```

---

## Bevindingen

### B1 · HOOG · scripts/seo/test/bronwaarden-openbaar.test.mjs:62-66 — de poort bewaakt 2 van de 10 bronstrings die de capaciteitslaag uitgeeft · GECONFIRMEERD

`BRONWAARDEN` bevat twee legendastrings en één gebiedsnaam. `KLEUR` in
`scripts/rapport/capaciteit/model.mjs:150-203` geeft **vijf** legendastrings uit (codes −1, 0, 1, 2,
3) en **vijf** definitiestrings. Onbewaakt blijven de legenda's van code 1
(`Transportcapaciteit beperkt beschikbaar zonder wachtrij`), code 2
(`Gebied is in onderzoek met wachtrij`) en code −1 (`Kleur wordt later toegevoegd`), plus alle vijf
definities. De legenda van code 1 is géén substring van de bewaakte code-0-legenda — het woord
`beperkt` zit ertussen — dus hij glipt er volledig langs.

De zelfcontrole op regel 86-96 toetst alleen `BRONWAARDEN.slice(0, 2)` tegen `model.mjs`. De derde
waarde, `Station Rotterdam Centrum 150 kV`, wordt tegen niets geverifieerd; zou de bron die naam
anders spellen, dan zoekt de poort naar tekst die nergens voorkomt en is hij stil groen voor de hele
categorie gebiedsnamen.

**Faalscenario.** Een volgende generatorronde rendert per voedingsgebied de legendatekst bij de
status — precies wat `PER_GEBRUIKSVORM.SEO_PAGINA = GEWEIGERD` verbiedt. Valt een gebied in code 1
of 2 (geel of oranje), dan staat de legendastring van Netbeheer Nederland op een openbare pagina en
blijft `node --test scripts/seo/test/bronwaarden-openbaar.test.mjs` groen. Gemeten: 0 treffers
vandaag over 11 strings en 448 pagina's, dus het lek is latent en niet actueel — maar de poort zou
het niet melden.

### B2 · HOOG · scripts/seo/test/hostregels.test.mjs:95-125 — de poort meet een model en nooit de uitgeleverde HTML; een nieuwe bestemmingsvorm valt er automatisch buiten · GECONFIRMEERD

De poort loopt `conversieOverzicht()` af en kijkt naar `r.ctaUrl` en `r.secundair?.href`. Gemeten
levert dat model **twee** unieke paden: `/aanvraag` en `/projecten`. De assertie
`assert.ok(alle.length > 400, ...)` op regel 97 leest als brede dekking ("423 routes"), maar de poort
legt feitelijk twee paden vast, 423 respectievelijk 423 keer.

De uitgeleverde HTML draagt een **derde** bestemmingsvorm die het model niet voortbrengt:
`/energieadvies?van=…&p=gebiedsadvies#aanvraag`, op **349 regiopagina's**. Omdat die vorm nergens in
`conversieOverzicht()` voorkomt, komt hij in de poort niet voor. De poort opent zijn eigen kop met
"DEZE POORT LEGT ELKE ctaUrl TEGEN DE WERKELIJKE BESTANDSBOOM"; dat is waar voor de ctaUrl's van het
model en onwaar voor de bestemmingen op schijf.

**Faalscenario.** Hernoem `energieadvies.html`, verplaats hem onder een map, of verwijder het anker
`id="aanvraag"` eruit, en 349 regiopagina's hebben een secundaire conversieknop die op 404 landt
(bij hernoemen) of op de bovenkant van een lange pagina zonder formulier (bij het anker). De poort
blijft groen, want het pad `/energieadvies` komt in geen enkele `ctaUrl` of `secundair.href` voor.
Eigen controle van de uitgeleverde HTML: 30.046 absolute interne hrefs + 35 relatieve, onder beide
hostvarianten, **0 kapotte bestemmingen vandaag** — het gat zit in de poort, niet in de huidige site.

Bijkomend, zelfde poort, regel 113-125: de secundaire-knoptoets draait alleen onder
`HOSTVARIANT.ZONDER_DIRECTORY_INDEX`, terwijl de primaire toets beide varianten afgaat. Een
secundaire bestemming die alleen onder variant A breekt, wordt niet gezien.

### B3 · HOOG · data/inhoud/hub/subsidies.json:46,48,49 (en 79, 107, 109, 184) → subsidies.html — drie loketten uit het verleden staan in de tegenwoordige tijd als open of aanstaand · GECONFIRMEERD

Vandaag is 2026-12-03. Op de indexeerbare pagina `/subsidies`, opgenomen in
`sitemap-nationaal.xml`, staat:

- **Flex-e** — "het loket sluit 15 oktober 2026 om 17:00" (regels 46, 79, 184). Tegenwoordige tijd;
  49 dagen verstreken. Regel 122 van de gerenderde pagina leidt de lezer er bovendien naartoe:
  *"Blijven over: EIA, Flex-e en SPRILA."*
- **DUMAVA** — "Loket open tot 16 oktober 2026 om 17:00" en "Het loket is open tot 16 oktober 2026"
  (regels 49, 109). 48 dagen verstreken, geformuleerd als huidige stand.
- **SDE++** — "Gesloten; opent 27 oktober 2026 en sluit 26 november 2026 om 17:00" (regels 48, 107).
  Het hele venster ligt in het verleden; de formulering presenteert het als aanstaand.

Alleen SPRILA ("open tot 18 december 2026 om 12:00") is nog geldig. Er is géén vervalmechanisme:
`data/inhoud/SCHEMA.md` kent `gewijzigd` en `bron_datum`, maar geen `geldig_tot`, en geen enkele
poort in `scripts/seo/test/` toetst of een datum in de tekst nog in de toekomst ligt.

Verzachtend en eerlijk te noemen: de pagina draagt een eigen blok "Deze pagina is een momentopname,
gecontroleerd op 10 oktober 2026" en per regel een "Gecontroleerd op"-stempel.

**Faalscenario.** Een bezoeker leest in december dat Flex-e een van de drie overblijvende routes is
en dat het loket "sluit 15 oktober 2026", begrijpt dat als een nog komende datum of leest er
overheen, en plant een batterijproject op een financieringsbron die al zeven weken dicht is. §22 en
§24 eisen "Actualiteit" met zoveel woorden, en er is geen poort die dit ooit rood maakt: de datum
schuift nooit, alleen de klok.

### B4 · HOOG · railpack.json:exclude + uitvoer/authority/ (457 bestanden) — de Authority-informatieproducten staan buiten de uitgeleverde website · GECONFIRMEERD

§27 eist: "Integreer de informatieproducten daadwerkelijk in de lokale website", met
overzichtspagina's, productpagina's, filters, interne links, contextspecifieke CTA's en
SEO-metadata. Gemeten:

- `git ls-files 'uitvoer/**/*.html'` → **457** gecommitte Authority-pagina's.
- `railpack.json` sluit `"uitvoer"` en `"uitvoer/**"` uit de statische uitlevering uit.
- **0** voorkomens van `authority` in alle drie de sitemaps.
- **0** openbare pagina's van de 448 linken ernaartoe.

De producten bestaan dus als bestand, maar niet als website: ze worden niet geserveerd, niet
gelinkt, en niet aangemeld. Dat is het omgekeerde van wat §27 vraagt.

**Faalscenario.** Push naar `main` en roep een willekeurige productpagina op — de host levert hem
niet uit en de bezoeker krijgt `404.html`. Een zoekmachine vindt ze nooit, want ze staan in geen
sitemap en er is geen enkele interne link. §27's "De producten moeten zelfstandig bruikbaar zijn"
is daarmee niet gehaald op de enige plek die telt: de uitgeleverde site.

### B5 · MIDDEL · data/seo/vingerafdrukken.json (route `systeem-zonnepanelen`) vs. systeem-zonnepanelen.html — gecommitte vingerafdruk hoort niet bij de gecommitte inhoud · GECONFIRMEERD

Op HEAD 4f36797 noteert het grootboek `{"hash":"848f4a5ce9d4abf5","gewijzigd":"2026-12-03"}` voor
route `systeem-zonnepanelen`, terwijl het gecommitte bestand met dezelfde functie
(`sha256(inhoud).slice(0,16)`, `lib/vingerafdruk.mjs:148`) `70b60a6664738151` geeft. `git status` is
leeg voor beide bestanden en de hash van de HEAD-versie is gelijk aan die van de schijf: de
tegenspraak zit in de commit, niet in de werkboom. De 33 andere handgeschreven routes kloppen exact,
dus de meetmethode is juist.

**Faalscenario.** De eigen kop van `lib/vingerafdruk.mjs:38-40` zegt: "De CI-poort controleert dat
het grootboek na een ketenrun niet verandert; dat is precies de toets die bewijst dat de bouw niet
aan de klok hangt." De volgende ketenrun ziet voor deze route een afwijkende hash, zet `gewijzigd`
op de bouwdatum en schrijft het grootboek bij — waarmee die poort op `main` rood wordt, zonder dat
iemand inhoud heeft gewijzigd. Tot die run zegt `sitemap-nationaal.xml` voor
`/systeem-zonnepanelen` een `lastmod` die niet uit de huidige inhoud volgt.

### B6 · LAAG · scripts/authority/producten/gemeenteprofielen.mjs:207 — `som()` rekent een ontbrekend veld als 0 en presenteert dat als BEREKEND cijfer · GECONFIRMEERD (code) / VERMOEDEN (impact)

```js
const som = (veld) => lijst.reduce((s, t) => s + (typeof t[veld] === 'number' ? t[veld] : 0), 0);
```

De `ontbreekt()`-weg bestaat (regels 199-205) maar wordt uitsluitend genomen als de héle
terreinenlijst leeg is — nooit wanneer één veld voor alle terreinen afwezig is. In dat geval rendert
het profiel "Nog uitgeefbaar · 0 ha" met `herkomst BEREKEND` en dekking "over 31 terreinen", en dat
leest als een meting.

Gemeten vandaag: alle 3.646 terreinen in `data/bewijs/bedrijventerreinen.json` dragen een numerieke
`ha_uitgeefbaar` (3.098 daarvan zijn een echte 0, 548 zijn > 0); 0 niet-numeriek. De 129 gemeenten
met som 0 — waaronder Groningen met 31 nullen — zijn dus **echte** nullen. Het defect is nu niet
actief.

**Faalscenario.** Een volgende IBIS-levering laat `HA_TOTTUIT` weg of levert hem als lege string
(`haal-bewijs.mjs:108` zet dat via `getal()` om, en een lege waarde wordt daar geen getal). Dan
wordt de ontbrekende meting voor élke gemeente "0 ha · herkomst BEREKEND", en dat is precies wat de
regel "een lege uitkomst mag geen nul zijn" verbiedt. Er is geen poort die onderscheid maakt tussen
een som over nul numerieke velden en een som die 0 uitkomt.

### B7 · LAAG · data/seo/vingerafdrukken.json (route `nieuws/qa-fixture-testbericht`) — testmateriaal in een productiegrootboek · GECONFIRMEERD

Het grootboek bevat een rij `nieuws/qa-fixture-testbericht` met `gewijzigd: 2026-11-10`, terwijl
`nieuws/qa-fixture-testbericht.html` niet bestaat en de route 0 treffers geeft in
`data/seo/routes.json`. De kop van `lib/vingerafdruk.mjs:77-81` benoemt verweesde rijen als bewust
geaccepteerd ("onschadelijk ... maar het is wel een rij die niemand meer opruimt"); dat argument
geldt voor een route die uit de site verdween, niet voor een QA-fixture die er nooit in hoorde.

**Faalscenario.** Zou deze route ooit als INDEX in `routes.json` belanden, dan stopt `sitemap.mjs`
met "FATAAL — INDEX-routes zonder bestand" (regel 132-136). Nu is de schade beperkt tot een
grootboek dat een testbericht als pagina met een wijzigingsdatum administreert.

### B8 · LAAG · docs/REQUIREMENTS-RONDE3.md:68 en :72 — het getal 393 komt niet uit het bestand dat de lezer zou nakijken · GECONFIRMEERD

Het document stelt: "gemeten 395 → 0 → 395; de **393** al aangesloten pagina's kwamen byte-identiek
terug" en "één losse `genereer.mjs`-run wiste **393 van de 395** aangesloten knoppen". De uitvoer van
de ketenstap zelf, `data/seo/conversie-integratie.json`, telt echter
`ONGEWIJZIGD: 386` + `AANGESLOTEN: 9` = 395; ik heb dat uit `paginas[]` herteld en kwam op precies
dezelfde verdeling, en die 386 + 9 zijn exact de pagina's die op schijf een `data-conversie` dragen.

393 is wél een bestaand getal, maar van een andere verzameling: het model `aan: true` (419) ∩ de
pagina's met een knop op schijf. Een lezer die het document naast
`data/seo/conversie-integratie.json` legt, vindt 386 en 9 en kan 393 niet terugvinden.

**Faalscenario.** §21 eist "Geen terugval van 395 naar twee aangesloten pagina's" — een eis die
alleen te handhaven is als het getal in het document en het getal in de pipeline-uitvoer dezelfde
verzameling benoemen. Nu kan een volgende ronde de telling 386 → 393 "corrigeren" op grond van het
document en daarmee de meting kapotmaken in plaats van het getal.

---

## Wat ik niet heb kunnen meten

1. **De werkelijke HTTP-status van `/aanvraag` en van elke bestemming op `www.vibeenergy.nl`.**
   Reden: de opdracht verbiedt verzoeken naar buiten. De uitrolvoorwaarde in
   `docs/RELEASE-VOORWAARDEN.md` (aanvraag/ staat niet op `origin/main`, dus 404) heb ik gelezen,
   niet nagemeten. Mijn hostmeting is een simulatie door `lib/hostregels.mjs` over de boom in déze
   werkmap.
2. **Of `origin/main` dezelfde boom draagt als deze werkboom.** Reden: ik heb geen `git fetch`
   gedaan (netwerk) en `git ls-tree -r origin/main` zou een mogelijk verouderde referentie meten. De
   hostpoort benoemt die grens zelf (regels 14-18).
3. **Het mobiele gedrag en de browserwerking van de 395 conversieknoppen** (§21: "Mobiele werking").
   Reden: dat vraagt de browsersuite, en die valt buiten de toegestane commando's voor dit gebied.
   `docs/REQUIREMENTS-RONDE3.md:66` claimt 367 van de 395 pagina's gedekt door twaalf browserreizen;
   ik heb dat getal niet geverifieerd.
4. **Of de 349 regiopagina's werkelijk 29 kliks diep liggen** (interne-linkdiepte, §21/§24
   "Interne links"). Reden: ik heb de bestemmingen wel volledig opgelost, maar geen crawl met
   afstandsberekening vanaf `/` gedraaid; dat vraagt de navigatie zoals `chrome.js` die in een
   browser opbouwt, niet de statische HTML.
5. **Of `data/seo/paginaclassificatie.json` en `commerciele-intentie.json` per pagina kloppen.**
   Reden: `classificeer.mjs --controle` draaien is een schrijvende aanroep en dus verboden; ik heb
   alleen de samenvattingen tegen mijn eigen tellingen gelegd (448, 349, 395: alle drie gelijk).
6. **Of een zoekmachine de 16 doorverwijsstubs ook werkelijk als zodanig behandelt.** Reden: geen
   GSC, geen zoekmachine. Ik heb vastgesteld dat alle 16 `noindex` dragen én naar hun doel
   canoniseren, en dat 0 indexeerbare pagina's een andermans canonical claimen.
7. **De GEO-monitoringskant van §25** (zichtbaarheid in AI-zoekomgevingen). Reden: dat is per
   definitie een externe meting.

---

## Eindoordeel

De harde getallen van §21 houden stand: ik heb 448 pagina's, 349 regiopagina's en 395 knoppen met
een `data-conversie`-attribuut en een `/aanvraag`-href onafhankelijk nageteld en ze komen exact
overeen met de documenten en met `data/seo/`. Er is geen opgeblazen getal gevonden. Ook de
onderdelen waar deze repository eerder op stuk is gegaan, zijn nu goed gedaan: geen enkele van de
448 openbare pagina's draagt een legendastring, definitie of gebiedsnaam uit de Capaciteitskaart
(11 strings getoetst), de bewakende poort matcht níet op zijn eigen patroontabel omdat `scripts`
in `UITGESLOTEN_MAPPEN` staat, de noscript-navigatie is géén cloaking (alle 21 links worden door
`vibe/chrome.js` uit slug-arrays opgebouwd), alle 16 kruislingse canonicals horen bij `noindex`-stubs
en geen indexeerbare pagina claimt een andermans canonical, de sitemaps tellen precies 431 = 448 − 17,
de lastmod-keten hangt aantoonbaar aan een inhoudshash en niet aan de klok, en de 349 regiopagina's
blijven alle 349 uniek nadat ik naam, provincie én alle cijfers eruit heb gehaald — §23 is op dat
punt echt gehaald en niet alleen opgeschreven. 191/191 poorten van dit gebied zijn groen. Wat ik wél
heb gevonden, zit op twee plekken: de poorten bewijzen minder dan hun koppen beweren — de
bronwaardepoort dekt 2 van de 10 strings die de capaciteitslaag uitgeeft en de hostpoort toetst een
model met twee paden terwijl de uitgeleverde HTML een derde bestemmingsvorm op 349 pagina's draagt —
en de inhoud veroudert zonder dat iets dat merkt: drie subsidieloketten uit oktober en november
staan in de tegenwoordige tijd als open of aanstaand, er is geen `geldig_tot` in het schema en geen
poort die een verstreken datum rood maakt. Daarbovenop staan 457 Authority-productpagina's in een
map die `railpack.json` uitsluit van de uitlevering, in geen sitemap en zonder één interne link,
terwijl §27 juist integratie in de website eist. Geen van de bevindingen is een actueel lek of een
kapotte bestemming vandaag; het zijn een onvolledige bewaking, verlopen inhoud en een niet-uitgerold
product — alle drie dingen die stil blijven tot een bezoeker ze vindt.

EINDOORDEEL SEO = BEVINDINGEN (8)
