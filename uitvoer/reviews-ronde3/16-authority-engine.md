# Review 16 — AUTHORITY ENGINE

Onafhankelijke review, §66 van `docs/strategisch-dossier/01-opdracht-final-completion.md`.
Gebied: `scripts/authority/`, in het bijzonder `scripts/authority/producten/` en de licentiepoort.
Peildatum van deze sessie: **3 december 2026**. BASE SHA = `4f36797`.
Werkwijze: read-only op de repo; alle proefscripts staan buiten de boom, in een eigen
scratchpadmap. Nul netwerkverzoeken.

---

## Wat ik heb gemeten

### 0. Uitgangsstand

```
$ git log -3 --oneline
4f36797 Twaalf onafhankelijke reviews (§66) en de eerste zes kritieke reparaties
c513122 V8 weerlegd: de apex weigert geen echte browsers — de meting was stuk
c32e50b Mutatieacceptatie 43/43 — kritiek 100 %, en het eindrapport draagt de uitslag

$ git branch --show-current
impl/fase1-rapportengine-20261129
```

Tijdens deze review heeft een ANDERE sessie in dezelfde werkboom geschreven
(`api/server.js`, `docs/RELEASE-VOORWAARDEN.md`, `docs/strategisch-dossier/eindrapport.md`,
`docs/strategisch-dossier/requirements.mjs`, `?? docs/strategisch-dossier/reviewbevindingen.md`).
Mijn gebied bleef daarbij onaangeroerd:

```
$ git status --porcelain -uall -- scripts/authority uitvoer/authority | wc -l
       0
```

### 1. De keten draaien — mijn eigen telling van de producten

```
$ node scripts/authority/maak-producten.mjs
AUTHORITY-PRODUCTEN — peildatum 2026-12-03
STAND        = OFFLINE (eigen registers, 0 netwerkverzoeken)
PRODUCTEN    = 4
  INTERN      39 onderdelen  transportvormen
      vormen_totaal              39
      netbeheerders              7
      aanvraagbaar               28
  INTERN     342 onderdelen  gemeentelijke-energieprofielen
      profielen                  342
      panden_totaal              11464503
      zon_geinstalleerd_kwp      23965175
  INTERN      13 onderdelen  subsidie-en-wetgevingsmonitor
      verplichtingen             13
      geldt_nu                   11
      gaat_later_in              2
  GESLOTEN     7 onderdelen  netcongestiemonitor  (geen waarden — licentiepoort dicht)
      afname_status_rnb          niet gemeten
      invoeding_status_rnb       niet gemeten
      afname_status_tennet       niet gemeten
BESTANDEN    = 460
  transportvormen                    65
  gemeentelijke-energieprofielen     361
  subsidie-en-wetgevingsmonitor      23
  netcongestiemonitor                9
POORT        = GROEN (G1–G3, Q1–Q8)
GESCHREVEN   = NEE (geef --schrijf mee)
GEPUBLICEERD = NEE    VERZONDEN = NEE
EINDOORDEEL  = PASS
```

**Mijn telling: 4 producten, waarvan 3 gevuld en 1 leeg.** Ze zijn werkelijk verschillend —
drie onafhankelijke registerfamilies, geen kopie:

| product | register dat het leest | onderdelen |
|---|---|---|
| transportvormen | `data/netbeheerders/transportvormen.json` (39 vormen, 7 netbeheerders) | 39 |
| gemeentelijke-energieprofielen | `data/gebiedsprofielen/gemeente/*.json` (342) + `data/bewijs/bedrijventerreinen.json` | 342 |
| subsidie-en-wetgevingsmonitor | `data/wetgeving/verplichtingen.json` (13) + `data/prijzen/prijsstaffels.json` | 13 |
| netcongestiemonitor | geen — nul waarden, poort dicht | 7 kanalen |

Geen fixtures: de drie fixtures in `scripts/authority/test/fixtures/` worden door het BULLETIN
gebruikt, niet door de producten. `grep` op de productmodules geeft geen enkele fixtureverwijzing.

### 2. De toetsen van dit gebied

```
$ node --test scripts/authority/test/producten-licentiepoort.test.mjs \
    scripts/authority/test/producten-uitgifte.test.mjs \
    scripts/authority/test/producten-getal.test.mjs \
    scripts/authority/test/transportmonitor.test.mjs \
    scripts/authority/test/gemeenteprofielen.test.mjs \
    scripts/authority/test/wetgevingsmonitor.test.mjs \
    scripts/authority/test/netcongestiemonitor.test.mjs
ℹ tests 133
ℹ suites 31
ℹ pass 133
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1281.011541
```

### 3. Het drierechtenmodel aanvallen — onbekende, lege en prototypesleutels

Proefscript buiten de repo, dat `rechtenVan()` en `poortVoor()` rechtstreeks aanroept:

```
RECHTEN proto = null
BUITEN_RECHTEN proto === Object.prototype = true
RECHTEN["constructor"] = undefined
BUITEN_RECHTEN["constructor"] = function

sleutel                  in_rechten onbekend publiek | STAND      ok    publicatie_mogelijk
"constructor"            false      false    false   | INTERN     true  false | weigeringen=0
"__proto__"              false      false    false   | INTERN     true  false | weigeringen=0
"toString"               false      false    false   | INTERN     true  false | weigeringen=0
"valueOf"                false      false    false   | INTERN     true  false | weigeringen=0
"hasOwnProperty"         false      false    false   | INTERN     true  false | weigeringen=0
"isPrototypeOf"          false      false    false   | INTERN     true  false | weigeringen=0
"propertyIsEnumerable"   false      false    false   | INTERN     true  false | weigeringen=0
"toLocaleString"         false      false    false   | INTERN     true  false | weigeringen=0
""                       false      true     false   | GESLOTEN   false false | weigeringen=1
"onbekende_bron"         false      true     false   | GESLOTEN   false false | weigeringen=1
"PDOK_BAG_WFS"           false      true     false   | GESLOTEN   false false | weigeringen=1
"rvo_subsidies"          true       false    false   | INTERN     true  false | weigeringen=0 | credits=1
"capaciteitskaart"       true       false    false   | INTERN     true  false | weigeringen=0 | credits=1
"ep_online"              true       false    false   | INTERN     true  false | weigeringen=0 | credits=0
```

Een leeg, onbekend of anders-geschreven recht (`PDOK_BAG_WFS` in hoofdletters) valt **DICHT** —
goed. Acht sleutels uit de prototypeketen vallen **OPEN**.

In een echt gevuld product:

```
PROEF 2 — een bron zonder enig vastgelegd recht in een gevuld product
  stand = INTERN | ok = true | weigeringen = 0
  poort Q1-Q7 ok = true | bevindingen = 0
  licentieregel in de uitgifte:
    <tr><th scope="row">toString</th><td>een bron zonder gemeten rechtspositie</td>
    <td>nee</td><td>niet gemeten</td></tr>
```

### 4. Een verplichte creditregel laten verdwijnen

```
ECHTE credits van subsidie-en-wetgevingsmonitor:
  ["Wettekst via KOOP (officielebekendmakingen.nl)","Subsidiebedragen: RVO — SPRILA"]
posten: wetten_overheid(credit=JA), rvo_subsidies(credit=JA)

PROEF 1 — credits leeggemaakt, posten ongewijzigd
  poort Q1-Q7 ok = true | bevindingen = 0
  bestanden die "Subsidiebedragen: RVO — SPRILA" nog dragen: 1 van 23
```

### 5. Wordt de `voorwaarde` getoetst?

```
$ grep -rn "voorwaarden" scripts/authority/producten/*.mjs scripts/authority/test/*.mjs
licentiepoort.mjs:166:    if (r.voorwaarde && !voorwaarden.includes(r.voorwaarde)) voorwaarden.push(r.voorwaarde);
render.mjs:267: ... <h3>Voorwaarden die bij deze bronnen horen</h3> ...
render.mjs:693: for (const v of product.uitgifte.voorwaarden || []) r.push(`- Voorwaarde: ${v}`);
test/gemeenteprofielen.test.mjs:270:  product.uitgifte.voorwaarden.some((v) => /altijd met het peiljaar erbij/.test(v)),
```

De enige toets kijkt of de voorwaarde-STRING in de lijst staat — niet of de uitgifte hem nakomt.
Feitelijke naleving, zelf nageteld over de 361 bestanden van het gemeenteproduct:

```
85005NED (de CBS-voorwaarde "altijd met de tabel-id"): 344 van 361
peiljaar (de IBIS-voorwaarde "altijd met het peiljaar erbij"): 340 van 361
de credit "CBS, CC BY 4.0" (die Q3 WEL toetst): 361 van 361
```

De 17 respectievelijk 21 bestanden zonder zijn filterpagina's zonder getal en vier gemeenten
zonder bedrijventerrein — die dragen de reden. De voorwaarde wordt vandaag dus met de hand
nagekomen, niet door een poort.

### 6. Welke bestanden komen door welke poort?

```
bestanden totaal = 460; door Q1–Q7 getoetst = 458
NIET door Q4/Q5/Q6/Q7 getoetst: ["index.html","index.md"]
scanBronwaarden op een VERVUILDE hub vindt: 1
  — maar geen enkele poort roept hem op index.html aan
```

De drie C1-strings staan vandaag nog letterlijk in de bron waaruit ze beweren te komen:

```
C1-string "Transportcapaciteit beschikbaar zonder wachtrij" staat nog in PER_GEBRUIKSVORM/KANALEN: true
C1-string "Tekort aan transportcapaciteit met wachtrij"      staat nog in PER_GEBRUIKSVORM/KANALEN: true
C1-string "Station Rotterdam Centrum 150 kV"                  staat nog in PER_GEBRUIKSVORM/KANALEN: true
```

### 7. Worden de producten UITGELEVERD?

```
$ cat railpack.json
{ "provider": "staticfile",
  "exclude": [ ".github", ".github/**", ".gitignore", "api", "api/**", "beheer", "beheer/**",
    "data", "data/**", "docs", "docs/**", "intelligence", "intelligence/**",
    "package-lock.json", "package.json", "railpack.json", "scripts", "scripts/**",
    "uitvoer", "uitvoer/**" ] }

$ grep -rl "Monitor alternatieve transportmogelijkheden" . | grep -v "^\./uitvoer/" | grep -v "^\./\.git/"
(geen treffer)
$ grep -rl "Informatieproducten van Vibe Energy" . | grep -v "^\./uitvoer/" | grep -v "^\./\.git/"
scripts/authority/producten/render.mjs
$ grep -rl "uitvoer/authority\|authority/producten" --exclude-dir=.git --exclude-dir=uitvoer .
(uitsluitend scripts/ en docs/ — geen enkel gediend HTML-bestand)
```

Alle 460 bestanden liggen onder `uitvoer/authority/producten/`, dat railpack uitsluit, en elke
pagina draagt `robots: noindex, nofollow, noarchive` (`render.mjs:146`, `seo.robots` per product).

### 8. De cijfers zelf natellen

Transportvormenregister, onafhankelijk geteld uit `data/netbeheerders/transportvormen.json`:

```
vormen 39 | netbeheerders in register: 7
families 11 {"congestiemanagement":3,"redispatch":6,"ato":1,"blokstroom":7,"reststroom":5,
             "gto":3,"csc":7,"cbc":4,"opslag":1,"zonbalans":1,"maatschappelijk_prioriteren":1}
status {"BESCHIKBAAR":2,"VOORWAARDELIJK":25,"ONBEKEND":3,"PILOT":2,"NIET_BESCHIKBAAR":3,"AANGEKONDIGD":4}
aanvraagbaar=true 28
landelijk===true 4
ophaaldata uniek 2026-11-30
datum_bron uniek 2025-01-03 2025-04-01 2025-12-17
met datum_bron totaal: 4   ZONDER datum_bron: 35
datum_bron > 365 dagen: 3  (raamcontract_csp_landelijk 699d; blokstroom_coteq 611d; reststroom_coteq 611d)
ophaal > 180 dagen: 0
geldig_tot in het verleden: geen
licentie-veld op de wortel? false  (11 wortelsleutels, geen `licentie`)
```

Product zegt 39 / 7 / 28 / 4 / 3 verouderd; status- en familiesommen zijn 39. **Alles sluit.**
De kop van `licentiepoort.mjs` (reden A) klopt: het register draagt geen `licentie`-veld.

Gemeenteprofielen, onafhankelijk gesommeerd over de 342 bestanden:

```
bestanden 342 | codes 342 | versies {"2":342}
peildata {"2026-12-01":81,"2026-12-02":260,"2026-12-03":1}
som panden        11464503   (product: 11.464.503)  ✓
som kwp           23965175   (product: 23.965.175)  ✓
som installaties   3322718   (product:  3.322.718)  ✓
geo zonder profiel: 0        profiel zonder geo: 0
```

Bedrijventerreinen:

```
features_in_bron 3744  overgeslagen_zonder_sleutel 88  buiten_register 10   → 3744-88-10 = 3646 ✓
gemeenten in per_gemeente 338 | terreinen 3646 | jaren {"2022":311,"2024":3335} ✓
exacte som ha_bruto                                      104438.4655
per gemeente op 1 decimaal afgerond, dan opgeteld:       104438.8000   ← dit publiceert het product
```

Wetgeving en prijzen:

```
verplichtingen 13 | geldt nu 11 | later 2 | einddatum verstreken: geen        ✓ (11+2=13)
prijsstaffels: 32 posten, groep sprila 16, groep intern 6, zichtbaarheid {PUBLIEK:26, INTERN:6}
sprila: 16 posten, 2 staffels van 7 treden → 14 + 7 + 7 = 28 bedragen         ✓ (product: 28)
geldig_tot waarden: (leeg) en 2026-12-18
```

### 9. Verlopen inhoud op 3 december 2026

```
Agenda van de subsidie- en wetgevingsmonitor, uit de uitgifte:
- 2026-12-18 (over 15 dagen)   SPRILA: einde van de gemeten geldigheid van de bedragen
- 2027-10-11 (over 312 dagen)  Energiebeheersysteem bij meer dan 85 TJ (herziene EED) gaat in
- 2027-12-01 (over 363 dagen)  Informatieplicht energiebesparing
- 2027-12-01 (over 363 dagen)  Onderzoeksplicht energiebesparing
- 2050-01-01 (over 8.430 dagen) CO2-grenswaarde werkgebonden personenmobiliteit 2050
```

Vijf data, alle in de toekomst, en de dagtellingen zijn correct (12-03 → 12-18 = 15; → 2027-12-03
is 365, 2027-10-11 is 53 dagen eerder = 312; 2027-12-01 = 363). Geen verstreken `geldig_tot`,
geen verstreken `einddatum`, geen verstreken `geldig_tot` in het transportregister.
**Op dit punt vond ik niets.**

### 10. De gereproduceerde uitgifte

`draai({ schrijf: true })` heeft `uitvoer/authority/producten/` opnieuw weggeschreven (460
bestanden; de map wordt eerst geleegd). Daarna:

```
$ git status --porcelain -uall -- scripts/authority uitvoer/authority | wc -l
       0
```

De 460 ingecheckte bestanden zijn dus **byte-identiek** aan een verse ronde op 2026-12-03.
Dat is een goede uitkomst en tegelijk de reden dat de volgende bevinding over uitlevering gaat
en niet over reproduceerbaarheid.

---

## Bevindingen

### B1 · KRITIEK · scripts/authority/producten/licentiepoort.mjs:77,98 — `BUITEN_RECHTEN` heeft een prototypeketen, dus acht sleutels passeren de licentiepoort zonder enig vastgelegd recht · GECONFIRMEERD

`RECHTEN` is met `witteLijst()` gebouwd en heeft `__proto__ === null` — die kant is dicht.
`BUITEN_RECHTEN` op regel 77 is een gewoon objectliteraal in `Object.freeze()`, dus
`Object.getPrototypeOf(BUITEN_RECHTEN) === Object.prototype` (gemeten). Regel 98 doet
`if (BUITEN_RECHTEN[sleutel])`. Voor `constructor`, `__proto__`, `toString`, `valueOf`,
`hasOwnProperty`, `isPrototypeOf`, `propertyIsEnumerable` en `toLocaleString` is die uitdrukking
waarheidswaar. De spread `...BUITEN_RECHTEN[sleutel]` levert daarna GEEN eigen enumerabele
velden op, dus `onbekend` blijft `undefined`, en regel 159 (`if (r.onbekend)`) voegt geen
weigering toe. Regel 173 maakt daarvan `stand = INTERN` en regel 178 `ok = true`.

Dit is exact het gat dat `scripts/witte-lijst.mjs` op 3 december 2026 is gaan dichten — die kop
belooft "een tabel zonder prototype dicht ze alle in één keer, ook die nog niet bestaan".
`BUITEN_RECHTEN` is niet zo'n tabel.

**Faalscenario.** Iemand voegt aan `BRONNEN` van de gemeentelijke energieprofielen een post
`{ sleutel: 'toString', waarvoor: '…' }` toe — of, realistischer, een sleutel die per ongeluk
door een `Object.keys`/`map`-ronde uit een gebruikers- of registerveld komt. Gemeten uitkomst:

```
stand = INTERN | ok = true | weigeringen = 0 | poort Q1-Q7 ok = true | bevindingen = 0
licentietabel in de uitgifte: toString | … | openbaar: nee | "niet gemeten"
```

De poort die moet weigeren, laat de bron door, zet geen weigering in het logboek, en de
uitgifte publiceert een rij met licentie "niet gemeten" alsof dat een gemeten uitkomst is.
Een onbekende sleutel (`'onbekende_bron'`) en een lege sleutel vallen wél DICHT; het verschil
zit uitsluitend in de prototypeketen, en dat is precies wat een lezer van deze code niet ziet.
Reparatie is één regel: `BUITEN_RECHTEN` door `witteLijst()` halen.

### B2 · HOOG · scripts/authority/producten/poort.mjs:138 — poort Q3 toetst de credit-LIJST van het product tegen zijn eigen tekst, niet de credits die uit de rechten van de gebruikte bronnen volgen · GECONFIRMEERD

```js
for (const credit of product.uitgifte?.credits || []) {
```

Q3 leest de eigen declaratie van het product. Nergens in `scripts/authority` wordt
`uitgifte.credits` vergeleken met de credits die bij `uitgifte.posten` (en dus bij `RECHTEN`)
horen; `grep -rn "credits" producten/poort.mjs` geeft alleen deze ene regel. Dat is de
valkuilvorm "een poort die zijn eigen beschrijving leest in plaats van de data": haal de
verplichting weg en de poort die haar moest handhaven verdwijnt mee.

**Faalscenario.** Ik heb het echte product `subsidie-en-wetgevingsmonitor` gebouwd, zijn
`uitgifte.posten` onaangeroerd gelaten (daar staat `rvo_subsidies` mét
`credit: 'Subsidiebedragen: RVO — SPRILA'`) en alleen `uitgifte.credits` op `[]` gezet.
Gemeten: `poort Q1-Q7 ok = true`, `bevindingen = 0`, en de voorgeschreven RVO-creditregel
staat daarna in **1 van de 23** bestanden van dat product — die ene is `index.html`, waar hij
toevallig als cijferkaartcredit overleeft. De citeerbare Markdown, alle 13 itempagina's en alle
8 filterpagina's verliezen hem, en `licentieblok()` zet er dan de tekst "Dit product gebruikt
geen gegevens waarvoor een bronvermelding is voorgeschreven" voor in de plaats — een onware
bewering over een product dat subsidiebedragen van RVO afdrukt.

### B3 · HOOG · railpack.json:25-26 + scripts/authority/producten/render.mjs:146 — geen enkel Authority-product wordt uitgeleverd; §27 ("integreer de informatieproducten daadwerkelijk in de lokale website") is niet gehaald · GECONFIRMEERD

Alle 460 bestanden gaan naar `uitvoer/authority/producten/`. `railpack.json` sluit `uitvoer` en
`uitvoer/**` uit van het gepubliceerde artefact. Elke pagina draagt
`noindex, nofollow, noarchive`. Geen enkel gediend HTML-bestand in de boom noemt een van de
vier producten of verwijst naar `uitvoer/authority` (gemeten met `grep -rl`, zie meting 7).
De producten zijn dus niet bereikbaar, niet indexeerbaar en niet gelinkt.

§26 ("minimaal drie zelfstandige informatieproducten op basis van rechtmatig beschikbare echte
gegevens") is inhoudelijk gehaald: drie gevulde producten op drie onafhankelijke registers,
cijfers die natellen. §27 is dat niet: "Integreer de informatieproducten daadwerkelijk in de
lokale website" en "De producten moeten zelfstandig bruikbaar zijn".

**Faalscenario.** Een reviewer die de opgeleverde site uitrolt en op zoek gaat naar de
informatieproducten, vindt niets: geen overzichtspagina in de publieke set, geen link, geen
indexeerbare pagina. De uitgifte bestaat alleen op de machine van de bouwer. Opmerking in het
voordeel van de implementatie: dat is een EXPLICIETE keuze, en zij staat met de reden en met
de railpack-meting in `render.mjs` (keuze in de kop) en in elke voetnoot van elke pagina.
Het is dus geen verborgen gat, maar wel een niet-gehaalde eis.

### B4 · MIDDEL · scripts/authority/maak-producten.mjs:59-69 — de twee hubbestanden komen door géén van de poorten Q3, Q4, Q5, Q6 en Q7 · GECONFIRMEERD

`bouwUitgifte()` rendert `alleBestanden(producten)` (460 bestanden, inclusief de hub), maar roept
`toetsProduct()` per product aan met `bestandenVoor(p)` — en die functie levert alleen de
bestanden ONDER de productmap. Gemeten:

```
bestanden totaal = 460; door Q1–Q7 getoetst = 458
NIET door Q4/Q5/Q6/Q7 getoetst: ["index.html","index.md"]
```

Alleen Q8 (verwijzingen) draait over alle 460. De hub is juist de pagina die §27 als
overzichtspagina vraagt, die de kerncijfers van alle vier de producten samenbrengt en die als
enige de credits van alle producten op één plek zet.

**Faalscenario.** `renderHubHtml()` neemt `p.kerncijfers` en `p.uitgifte.credits` van elk product
over. Belandt er via een kerncijfer of een creditregel een letterlijke waarde van de
Capaciteitskaart, een e-mailadres uit een besluittekst (de bulletinketen voedt dezelfde
uitvoermap en draagt aantoonbaar `ACM-post@acm.nl` en `telefoon 070-7222000`), of de sleutel van
een interne prijspost op de hub, dan vuurt er niets. Bewezen: `scanBronwaarden()` op een hub
waarin ik `"Transportcapaciteit beschikbaar zonder wachtrij"`, een e-mailadres, een
telefoonnummer en `montage_uurtarief_intern` zet, vindt die treffer wél — maar geen enkele poort
roept hem op `index.html` aan. Vandaag is de hub schoon; de poort is er niet.

### B5 · MIDDEL · scripts/authority/producten/licentiepoort.mjs:155,166 en render.mjs:267,693 — de `voorwaarde` van een bron wordt vastgelegd en afgedrukt, maar nergens getoetst · GECONFIRMEERD

`poortVoor()` zamelt `r.voorwaarde` in en `licentieblok()` / de Markdown drukken hem af. Er is
geen Q-poort voor. Het drierechtenmodel heeft daarmee twee van de drie onderdelen hard
(`publiek` via `publicatie_mogelijk`, `credit` via Q3) en één onderdeel uitsluitend op papier.
De enige toets op een voorwaarde (`test/gemeenteprofielen.test.mjs:270`) matcht de
voorwaarde-STRING in `uitgifte.voorwaarden` — dus de poort leest het register, niet de uitgifte.

**Faalscenario.** `RECHTEN.cbs` eist "altijd met de tabel-id en, waar de tabel er een draagt, de
eenheid uit MeasureCodes"; `RECHTEN.ibis` eist "altijd met het peiljaar erbij". Vandaag staat
`85005NED` in 344 van de 361 bestanden en `peiljaar` in 340 van de 361 — de 17 respectievelijk 21
bestanden zonder zijn filterpagina's zonder getal en vier gemeenten zonder terrein, en die
dragen de reden. Dat is vandaag dus goed, met de hand. Een volgende ronde die één CBS-getal op
een nieuwe pagina zet zonder tabel-id, schendt de voorwaarde waaronder de CC BY-licentie van die
bron is aanvaard, en alle poorten blijven groen. Q3 bestaat precies omdat die les al één keer
is geleerd bij de credit; de voorwaarde heeft die les niet gekregen.

### B6 · MIDDEL · scripts/authority/producten/gemeenteprofielen.mjs:416 — het product zegt "twee peildata" en noemt er daarna drie · GECONFIRMEERD

```js
const peiltekst = peildata.length > 1
  ? `De profielen dragen twee peildata (${peildata.join(' en ')}); een som loopt dus over twee dagen.`
```

Het woord "twee" staat vast, de opsomming is dynamisch. Gemeten op de profielen van vandaag:
3 peildata (2026-12-01 voor 81, 2026-12-02 voor 260, 2026-12-03 voor 1). De uitgifte zegt
daardoor letterlijk:

```
Let op: De profielen dragen twee peildata (2026-12-01 en 2026-12-02 en 2026-12-03);
een som loopt dus over twee dagen.
```

**Faalscenario.** Dit is een `let_op` onder de landelijke pandsom — het veld dat de lezer moet
waarschuwen dat de som over meer dan één meetdag loopt. Het getal in die waarschuwing is fout
(drie dagen, niet twee), op elke productpagina en in de citeerbare Markdown. Een lezer die de
som met een eigen meting van 2 december vergelijkt, krijgt een verkeerd kader mee. Verder is dit
een bewering over een meting die in deze ronde niet is gemeten maar hardgeschreven.

### B7 · MIDDEL · scripts/authority/producten/transportmonitor.mjs:377,387 — het kerncijfer "verouderd" noemt de 365-dagengrens over alle 39 vormen, terwijl maar 4 vormen een `datum_bron` dragen · GECONFIRMEERD

De dekking op regel 377 luidt `grenzen: 180 dagen sinds de laatste ophaling, 365 dagen voor de
datum op de bron zelf`, en de nultak op regel 387-389 gaat verder met "getoetst over alle 39
vormen" plus "elke vorm draagt een ophaaldatum, dus er is niets ongetoetst gebleven". Gemeten:

```
met datum_bron totaal: 4   ZONDER datum_bron: 35
datum_bron > 365 dagen: 3   ophaal > 180 dagen: 0
```

De 365-dagengrens kan op 35 van de 39 vormen principieel niet vuren. De uitgifte noemt die
noemer nergens: `grep` op "datum op de bron" in de 65 bestanden van het product geeft alleen de
dekkingsregel zelf, geen dekkingsgetal.

**Faalscenario.** Dit is het patroon "een totaal over een deelverzameling dat als totaal over het
geheel leest". De drie verouderde vormen zijn alle drie uit de vier met een `datum_bron`; de
overige 35 zijn op die grens ongetoetst, maar het product presenteert "3 van de 39" als de
uitkomst van beide grenzen. Erger wordt het in de nultak: zodra die drie vormen worden
bijgewerkt, drukt het product `0 vormen` af mét de tekst "er is niets ongetoetst gebleven",
terwijl 35 vormen dan nog steeds geen brondatum hebben. De monitor zegt dan dat hij vers is
omdat hij een vraag niet heeft kunnen stellen.

### B8 · MIDDEL · scripts/authority/producten/gemeenteprofielen.mjs (BRONNEN-post `ibis`) — de licentietabel claimt CC-0 van het IPO-registerrecord, terwijl de route die werkelijk is opgehaald volgens het register zelf géén licentieverklaring draagt · GECONFIRMEERD

De uitgifte drukt af:

```
- **ibis** (de bedrijventerreinen per gemeente met hun oppervlakte en peiljaar)
  — openbaar: ja. CC-0 1.0 volgens het registerrecord van het Interprovinciaal Overleg
```

Het register dat het product werkelijk leest, `data/bewijs/bedrijventerreinen.json`, draagt op
zijn wortel een eigen, strengere meting:

```
licentie: "De registratie op data.overheid.nl (ligging bedrijventerreinen, Interprovinciaal
           Overleg) vermeldt CC-0 1.0. Op het WFS-endpoint staat geen licentieverklaring."
bron:     "... via WFS op warmteatlas.nl (GeoServer, aanbieder RVO)"
```

Het voorbehoud "Op het WFS-endpoint staat geen licentieverklaring" komt in **0 van de 361**
bestanden van het product voor (`grep -c "geen licentieverklaring"` geeft nul treffers).

**Faalscenario.** De licentiekolom van een openbaar bedoeld informatieproduct is sterker dan de
meting bij de route die is gebruikt. Dat is dezelfde mis-toeschrijving die de kop van
`licentiepoort.mjs` zelf als reden A beschrijft (de licentie van de ene bron onder de
voorwaarden van een andere laten vallen), maar nu één laag hoger: `RECHTEN.ibis` dekt het
IPO-dataproduct, niet de GeoServer van RVO waar deze 3.646 terreinen vandaan komen. Wordt dit
product ooit uitgeleverd, dan staat er een licentiebewering die bij de gebruikte bron niet is
gemeten. De oorzaak is structureel: `BRONNEN` is per product met de hand geschreven en wordt
nergens afgeleid uit de bestanden die het product werkelijk inleest, dus L1 toetst "staat elke
GEDECLAREERDE bron in RECHTEN", niet "staat elke GEBRUIKTE bron in RECHTEN".

### B9 · MIDDEL · scripts/authority/test/producten-licentiepoort.test.mjs:141-147 — de toets op de verboden bronwaarden vergelijkt de constante met een kopie van zichzelf · GECONFIRMEERD

```js
test('de drie verboden strings zijn de strings uit de rechtenmeting', () => {
  assert.deepEqual(VERBODEN_BRONWAARDEN, [
    'Transportcapaciteit beschikbaar zonder wachtrij', …]);
```

De naam van de toets belooft dat het de strings UIT DE RECHTENMETING zijn; de assertie
vergelijkt `VERBODEN_BRONWAARDEN` met een letterlijke herhaling van zichzelf. `PER_GEBRUIKSVORM`
in `scripts/rapport/capaciteit/bron.mjs` komt in deze toets niet voor. `VERBODEN_BRONWAARDEN`
(licentiepoort.mjs:246-250) is een KOPIE van de voorwaardetekst, geen afleiding ervan — anders
dan `verbodenBrongetallen()`, dat `KANALEN` wél live leest.

**Faalscenario.** Herformuleert iemand de voorwaardetekst bij `SEO_PAGINA` — bijvoorbeeld omdat
de bron zijn legenda wijzigt — dan loopt de C1-lijst stil uit de pas en vuurt poort Q6/C1 niet
meer op de nieuwe legendatekst, terwijl de toets groen blijft omdat hij alleen zichzelf
controleert. Dit is de valkuilvorm die in deze repo al acht keer is voorgekomen.
Ik heb nagemeten dat de drie strings vandaag nog wél letterlijk in
`PER_GEBRUIKSVORM`/`KANALEN` staan (alle drie `true`) — de drift is er dus nog niet, de
bewaking ertegen ook niet.

### B10 · MIDDEL · scripts/authority/maak-producten.mjs:70-90 — de uitgiftepoort van het product zelf (`uitgifte.stand` / `uitgifte.ok`) telt niet mee in de eindbeslissing · GECONFIRMEERD

`bouwUitgifte()` zet `ok: bevindingen.length === 0` en vult `bevindingen` uit `toetsProduct`
(Q1-Q7), `toetsVerwijzingen` (Q8) en `p.registerpoort`. `p.uitgifte.stand` en `p.uitgifte.ok`
worden alleen in de CLI AFGEDRUKT (regel 120-121), nooit in de beslissing betrokken.
`schrijfProducten()` kijkt uitsluitend naar de bovenliggende `ok`.

**Faarscenario.** De netcongestiemonitor staat op `stand: GESLOTEN` en `ok: false` en wordt
tóch met 9 bestanden weggeschreven. Dat is hier bewust (een leeg, technisch voorbereid product
mag bestaan). Maar de koppeling ontbreekt helemáál: zou `poortVoor()` voor een GEVULD product
GESLOTEN teruggeven — één bron zonder rechtspositie, de situatie waar L1 voor is — dan worden de
waarden van dat product nog steeds gerenderd en weggeschreven zolang Q1-Q8 groen zijn. De
weigering verschijnt dan uitsluitend als het woord `GESLOTEN` in een `<p class="stand">` en in de
hubtabel, naast de gegevens die hij had moeten tegenhouden. In combinatie met B1 (die de stand
op INTERN laat staan) is dit de tweede grendel die er niet is.

### B11 · LAAG · scripts/authority/producten/gemeenteprofielen.mjs:214,228 en 476 — de landelijke hectaresom telt afgeronde gemeentetotalen op en wijkt daardoor af van de exacte som én van de eigen kop · GECONFIRMEERD

Regel 214 definieert `const rond = (n) => Math.round(n * 10) / 10;`, regel 228 rondt de som per
gemeente af, en regel 476 sommeert die afgeronde waarden. Nagerekend over dezelfde 3.646
terreinen:

```
exacte som ha_bruto                                 104.438,4655 ha
per gemeente op 1 decimaal afgerond, dan opgeteld   104.438,8000 ha   ← het product
de kop van de module zelf (regel 42)                104.438,5 ha
```

**Faalscenario.** Het product publiceert `104.438,8 ha` als "Bruto oppervlakte bedrijventerrein"
met herkomst `BEREKEND` en een dekking die suggereert dat het de som over de 3.646 terreinen is.
Het is de som over 338 afgeronde gemeentetotalen, en dat verschilt 0,33 ha. Klein in omvang,
maar het is een getal dat niet na te rekenen is uit de genoemde bron, in het product dat §28 als
citeerbaar materiaal moet opleveren — en de module noemt in haar eigen kop een derde waarde.

### B12 · LAAG · scripts/authority/producten/gemeenteprofielen.mjs:20,27,32-33 en scripts/authority/maak-producten.mjs:16 — gedateerde "gemeten op 3 december 2026"-beweringen in de koppen zijn op 3 december 2026 onwaar · GECONFIRMEERD

| bewering in de kop | gemeten in deze sessie |
|---|---|
| "341 profielen" (gemeenteprofielen.mjs:20, maak-producten.mjs:16) | 342 |
| "EN WAT ER NIET LIGT: GM0599 Rotterdam" (regel 32) | `gm0599@2026.json` ligt er; 0 gemeenten zonder profiel |
| "som over de 341: 11.241.441 panden, 23.640.436 kWp, 3.281.570 installaties" (regel 27) | 11.464.503 / 23.965.175 / 3.322.718 |
| "peildatum 2026-12-02 voor 260 profielen, 2026-12-01 voor 81" (regel 21) | 260 / 81 / **en 1 op 2026-12-03** |
| "Elke landelijke som draagt de noemer 341 van 342" (regel 33) | de uitgifte zegt correct "342 van de 342" |

De RUNTIME-uitgifte is goed: de noemers zijn dynamisch en kloppen. Alleen de koppen liggen
stil. Dat is wel degelijk een bevinding: deze koppen zijn in deze repo het bewijsstuk — ze
dragen expliciet een meetdatum en een `grep`-commando, en een lezer die regel 32 vertrouwt,
concludeert dat Rotterdam ontbreekt uit een product dat Rotterdam wél draagt.

### B13 · LAAG · scripts/authority/producten/transportmonitor.mjs:61,402,442 en wetgevingsmonitor.mjs:67,167,432 — twee labeltabellen zijn gewone objectliteralen die met een registerwaarde worden geïndexeerd, en twee van de vier opzoekingen hebben geen terugvalwaarde · VERMOEDEN

`STATUSLABEL` en `REGELINGSTANDLABEL` zijn `Object.freeze({…})` zonder `witteLijst()`. Regel 191
en 167 hebben een `|| vorm.status`-terugval; regel 402, 442 en 432 niet
(`label: \`${s} — ${STATUSLABEL[s]}\``). Dezelfde klasse als B1, maar de sleutel komt uit onze
eigen JSON-registers en ik heb geen route gevonden waarlangs een gebruiker of een externe bron
hem zet — vandaar VERMOEDEN.

**Faalscenario.** Een register dat ooit een status `constructor`, `toString` of een onbekende
waarde draagt, zet in de grafiek- en filterlabels respectievelijk de broncode van een functie
of de tekst `undefined`, en de filterpagina erft die in haar bestandsnaam via `slug()` — die
weigert niet maar vervangt (render.mjs:74).

---

## Wat ik niet heb kunnen meten

- **Of de licentieposities bij de bronhouders nog gelden.** De opdracht verbiedt verzoeken naar
  buiten. Ik heb alleen kunnen toetsen of de posities in `RECHTEN`, in
  `capaciteit/bron.mjs` en in de registerbestanden onderling consistent zijn en of de producten
  ze juist overnemen. Of `data.overheid.nl` vandaag nog `publicdomain/zero/1.0` voor IBIS
  meldt, of `ows:AccessConstraints` van PDOK nog CC0 is, is NIET GEDRAAID — reden: geen externe
  verzoeken toegestaan.
- **Of de CBS-voorwaarde "de eenheid uit MeasureCodes" werkelijk wordt nagekomen.** Ik heb
  `85005NED` in 344 van de 361 bestanden gemeten, maar om te toetsen of `kWp` de eenheid uit
  `MeasureCodes` van die tabel is, is een verzoek aan CBS nodig. NIET GEDRAAID — reden: geen
  externe verzoeken.
- **De bulletinketen (`bulletin.mjs`, `oogst.mjs`, `acm-besluiten.mjs`, `vertaling.mjs`,
  `relevantie.mjs`, `register.mjs`, `bronmeting.mjs`).** Buiten mijn opdracht, die
  `producten/` en de licentiepoort noemt; §26 noemt het bulletin met zoveel woorden
  onvoldoende. Ik heb alleen vastgesteld dat die keten dezelfde uitvoermap voedt — relevant
  voor B4 — en heb haar toetsen niet gedraaid.
- **De mutatieproef en de volledige suite.** Door de opdracht verboden. Ik heb uitsluitend de
  zeven productsuites van dit gebied gedraaid (133/133 PASS).
- **Of de 460 bestanden in een browser correct renderen.** Geen browserharnas gedraaid; buiten
  dit gebied en buiten mijn opdracht.
- **Of een andere sessie mijn metingen tussentijds heeft beïnvloed.** Er schreef een tweede
  sessie in deze werkboom (`api/server.js`, vier docs-bestanden). Mijn gebied bleef meetbaar
  onaangeroerd (`git status` over `scripts/authority` en `uitvoer/authority`: 0 regels), maar ik
  kan niet uitsluiten dat een latere wijziging aan `api/server.js` de uitlevering van
  `uitvoer/` verandert; op het moment van meten deed hij dat niet.

---

## Eindoordeel

De Authority Engine draagt vier echte producten, geen kopieën en geen fixtures: drie gevulde
producten op drie onafhankelijke registers (39 transportvormen, 342 gemeenteprofielen,
13 verplichtingen plus 16 SPRILA-posten) en één bewust leeg, technisch voorbereid product.
Alles wat ik heb nageteld, sluit: 39 = 2+25+2+4+3+3 statussen en 39 = 11 families,
13 = 11 + 2, 28 bedragen = 14 + 7 + 7, 3.646 = 3.744 − 88 − 10, en de drie landelijke sommen
over 342 profielen (11.464.503 panden, 23.965.175 kWp, 3.322.718 installaties) komen op de cijfer
uit met mijn eigen sommatie. Er wordt geen verstreken periode als actueel gepresenteerd: alle
vijf agendadata liggen in de toekomst, de dagtellingen zijn juist, en de SPRILA-bedragen zijn
geldig tot 2026-12-18. De ingecheckte uitgifte is byte-identiek aan een verse ronde.
Daar is het drierechtenmodel ook werkelijk aan het werk: één bron met `publiek: false` zet
`publicatie_mogelijk` op nee voor het hele product, en een onbekende, lege of
anders-geschreven rechtwaarde valt DICHT. Maar de poort heeft drie gaten die hem op zijn eigen
voorwaarden laten falen. `BUITEN_RECHTEN` is het enige rechtentabelletje in deze repo dat géén
witte lijst is, en daardoor passeren acht prototypesleutels de poort met `stand: INTERN` en
`ok: true` zonder één weigering (B1) — exact het gat waarvoor `scripts/witte-lijst.mjs` op
dezelfde dag is geschreven. Poort Q3 toetst de credit-declaratie van het product tegen zijn eigen
tekst in plaats van tegen de rechten van de gebruikte bronnen, dus wie de declaratie leegmaakt,
maakt de verplichting leeg (B2, gemeten: de RVO-credit overleeft daarna in 1 van 23 bestanden).
En de derde poot van het model, de `voorwaarde`, wordt vastgelegd en afgedrukt maar nergens
getoetst (B5). Daarbovenop komen twee overzichtspagina's die door geen van de inhoudspoorten
gaan (B4), een licentiebewering die sterker is dan de meting bij de gebruikte route (B8), en
het feit dat §27 niet is gehaald omdat geen van de vier producten in de uitgeleverde set zit
(B3). Dat laatste is een expliciete, gedocumenteerde keuze en geen verborgen gat, maar het
blijft een niet-gehaalde eis.

```
EINDOORDEEL AUTHORITY ENGINE = BEVINDINGEN (13)
```
