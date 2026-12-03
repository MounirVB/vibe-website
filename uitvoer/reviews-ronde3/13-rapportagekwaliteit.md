# Onafhankelijke review 13 — RAPPORTAGEKWALITEIT

Gebied: `scripts/rapport/engine.mjs`, `modules.mjs`, `module-samenvatting.mjs`, `pdf.mjs`,
`render.mjs`, `taalpoorten.mjs`, `contracten.mjs`, `bladkeuring.mjs`, `api/rapport/*` en de
voorbeeldrapportages in `uitvoer/`.

Eisen: FC §29 (kwaliteit), §30 (lengtes), §31 (elf oplossingen), §32 (managementsamenvatting),
§33 (vijftien voorbeeldrapportages).

BASE SHA = `c5131223103ef2c9101e8638cb7a79bea5f4ca17` (`git rev-parse HEAD`, gemeten in deze sessie)
Read-only. Niets in de boom gewijzigd; alle proeven schreven naar
`/private/tmp/.../scratchpad/probe`. Dit bestand is de enige uitzondering.

**Werkboomstand.** `git status --porcelain` toont elf gewijzigde bestanden van andere,
gelijktijdig lopende sessies, waaronder `scripts/rapport/contracten.mjs` en
`docs/strategisch-dossier/requirements.mjs`. Ik heb de twee diffs nagekeken: de wijziging in
`contracten.mjs` wikkelt `ROLLEN` en `VASTGOEDTYPEN` in `witteLijst()` en raakt `BLADGRENZEN` en
`binnenBladgrens()` niet; de wijziging in `requirements.mjs` betreft CAP-01 en niet RPT-02 of
RPT-04. Alles wat ik hieronder citeer geldt daarom zowel op HEAD als in de huidige werkboom.

---

## Wat ik heb gemeten

### 1 · De gemeten lengtes van de opgeleverde voorbeelden (§30)

`meetPdf()` over `uitvoer/voorbeelden-ronde3/*.pdf` — ruwe uitvoer:

```
 17 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            01-gebiedsrapportage-arnhem-bijlage.pdf
 10 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            01-gebiedsrapportage-arnhem.pdf
 19 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            02-bedrijventerrein-arnhem-bijlage.pdf
 10 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            02-bedrijventerrein-arnhem.pdf
  1 pag  595.0x841.9  type3=false  boxgelijk=true  ONVOLDOENDE_DATA  03-corporatiebezit-nijmegen-WEIGERT-zonder-objectlijst.pdf
 18 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            04-portefeuille-rotterdam-MET-objectlijst-bijlage.pdf
 11 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            04-portefeuille-rotterdam-MET-objectlijst.pdf
 25 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            05-kantoorpand-utrechtseweg-310-arnhem-bijlage.pdf
 11 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            05-kantoorpand-utrechtseweg-310-arnhem.pdf
 25 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            06-kantoorpand-westblaak-180-rotterdam-beheerder-bijlage.pdf
 11 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            06-kantoorpand-westblaak-180-rotterdam-beheerder.pdf
 26 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            07-kantoorpand-vijzelstraat-68-amsterdam-bijlage.pdf
 11 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            07-kantoorpand-vijzelstraat-68-amsterdam.pdf
 22 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            08-individueel-appartement-nijmegen-WEIGERT-dak-bijlage.pdf
  9 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            08-individueel-appartement-nijmegen-WEIGERT-dak.pdf
 22 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            09-appartementencomplex-nijmegen-bijlage.pdf
 11 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            09-appartementencomplex-nijmegen.pdf
 23 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            10-appartement-havenstraat-1-hilversum-WEIGERT-dak-bijlage.pdf
 10 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            10-appartement-havenstraat-1-hilversum-WEIGERT-dak.pdf
 22 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            11-vve-van-beethovenstraat-nijmegen-bijlage.pdf
 11 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            11-vve-van-beethovenstraat-nijmegen.pdf
 23 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            12-winkelcentrum-nieuwe-binnenweg-100-rotterdam-bijlage.pdf
 10 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            12-winkelcentrum-nieuwe-binnenweg-100-rotterdam.pdf
 25 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            13-bedrijfspand-kerkstraat-1-cuijk-bijlage.pdf
 12 pag  595.0x841.9  type3=false  boxgelijk=true  GEREED            13-bedrijfspand-kerkstraat-1-cuijk.pdf
  1 pag  595.0x841.9  type3=false  boxgelijk=true  ONVOLDOENDE_DATA  14-WEIGERING-onbekende-gemeente.pdf
```

Alle 26 documenten zijn A4 (595,0 × 841,9 pt), zonder Type 3-font, met gelijke MediaBox.
Dat deel van de PDF-kwaliteit is in orde.

Dezelfde lengtes naast de §30-band en naast `binnenBladgrens()` uit `contracten.mjs`
(inhoud = pagina's minus de omslag, zoals de functie zelf rekent) — ruwe uitvoer:

```
BLADGRENZEN = {"gebied":{"min":5,"max":8},"bedrijfspand":{"min":6,"max":9},"appartement":{"min":4,"max":6}}

§30-band   type              pdf  inhoud  binnenBladgrens()
5-8        gebied             10       9  FAIL — 9 inhoudsbladen, en §49 staat er hoogstens 8 toe
(geen)     bedrijventerrein   10       9  ok — §49 noemt geen bladgrens voor 'bedrijventerrein'; er wordt niets getoetst en niets verzonnen
dynamisch  portefeuille       11      10  ok — §49 noemt geen bladgrens voor 'portefeuille'; er wordt niets getoetst en niets verzonnen
6-9 (als bedrijfspand) kantoorpand        11      10  ok — §49 noemt geen bladgrens voor 'kantoorpand'; er wordt niets getoetst en niets verzonnen
6-9 (als bedrijfspand) kantoorpand        11      10  ok — §49 noemt geen bladgrens voor 'kantoorpand'; er wordt niets getoetst en niets verzonnen
6-9 (als bedrijfspand) kantoorpand        11      10  ok — §49 noemt geen bladgrens voor 'kantoorpand'; er wordt niets getoetst en niets verzonnen
4-6        appartement         9       8  FAIL — 8 inhoudsbladen, en §49 staat er hoogstens 6 toe
6-9        complex            11      10  ok — §49 noemt geen bladgrens voor 'complex'; er wordt niets getoetst en niets verzonnen
4-6        appartement        10       9  FAIL — 9 inhoudsbladen, en §49 staat er hoogstens 6 toe
compact    vve                11      10  ok — §49 noemt geen bladgrens voor 'vve'; er wordt niets getoetst en niets verzonnen
(geen)     winkelcentrum      10       9  ok — §49 noemt geen bladgrens voor 'winkelcentrum'; er wordt niets getoetst en niets verzonnen
6-9        bedrijfspand       12      11  FAIL — 11 inhoudsbladen, en §49 staat er hoogstens 9 toe
```

**Elk van de twaalf commerciële voorbeelden ligt buiten of boven zijn §30-band.** Geen enkel
rapport is te kort; alle overschrijdingen zijn aan de bovenkant: gebied +1, bedrijfspand +2,
appartement +2 en +3 inhoudsbladen.

Woordaantallen (platte tekst, kern tegenover bijlage):

```
bestand                                              woorden kern  woorden bijlage
01-gebiedsrapportage-arnhem.html                         2016           3514
02-bedrijventerrein-arnhem.html                          2038           3863
03-corporatiebezit-...-WEIGERT-zonder-objectlijst          76              0
04-portefeuille-rotterdam-MET-objectlijst.html           2252           3507
05-kantoorpand-utrechtseweg-310-arnhem.html              2334           5037
06-kantoorpand-westblaak-180-rotterdam-beheerder         2203           5120
07-kantoorpand-vijzelstraat-68-amsterdam.html            2371           5256
08-individueel-appartement-nijmegen-WEIGERT-dak          1930           4414
09-appartementencomplex-nijmegen.html                    2334           4422
10-appartement-havenstraat-1-hilversum-WEIGERT-dak       1972           4637
11-vve-van-beethovenstraat-nijmegen.html                 2290           4437
12-winkelcentrum-nieuwe-binnenweg-100-rotterdam          2160           4517
13-bedrijfspand-kerkstraat-1-cuijk.html                  2528           4935
14-WEIGERING-onbekende-gemeente.html                       60              0
```

De scheiding kern/bijlage die §30 vraagt is er wél: de bijlage is twee keer zo dik als de kern.
De kern is er niet door binnen de band gekomen.

### 2 · De bladkeuring over de opgeleverde set

`node scripts/rapport/keur-bladen.mjs uitvoer/voorbeelden-ronde3` — slot van de ruwe uitvoer:

```
BLADKEURING — 26 documenten, 396 bladen
  ✓ 01-gebiedsrapportage-arnhem-bijlage.pdf  17 bladen
  ✓ 01-gebiedsrapportage-arnhem.pdf     10 bladen
  … (alle 26 met ✓) …
EINDOORDEEL = PASS  (0 fouten, 0 na te kijken)
```

De bladkeuring geeft PASS op precies de documenten die allemaal buiten de §30-band liggen:
zij meet geometrie, geen lengte.

### 3 · De vier taalpoorten, 23 proefzinnen

`toets()` uit `scripts/rapport/taalpoorten.mjs`, losse strings — ruwe uitvoer
(`DOOR` = de poort liet de zin passeren):

```
AFGEKEURD [T1]  T1-a 1 zin (moet FAIL)
          "Dit pand heeft geen energielabel en daarom een slecht label."
DOOR  [-]  T1-b 2 zinnen (hoort FAIL)
          "Voor dit pand is geen energielabel geregistreerd. Het gebouw presteert daarom slecht."
DOOR  [-]  T1-c 2 zinnen variant
          "Het energielabel ontbreekt. Wij gaan daarom uit van label F of G."
AFGEKEURD [T1]  T1-d puntkomma
          "Er is geen energielabel bekend; het pand zit dus in de laagste klasse."
AFGEKEURD [T2]  T2-a normale orde (moet FAIL)
          "Door de congestie in dit gebied heeft uw aansluiting geen transportcapaciteit."
DOOR  [-]  T2-b omgekeerde orde
          "Uw aansluiting krijgt door de netcongestie in deze regio geen extra vermogen."
AFGEKEURD [T2]  T2-c andere werkwoorden
          "Vanwege congestie in Arnhem kan deze aansluiting niet worden verzwaard."
DOOR  [-]  T2-d uitbreiding uitgesloten
          "Het gebied kent afnamecongestie. Uitbreiding van het vermogen op dit adres is daarmee uitgesloten."
AFGEKEURD [T2]  T2-e wachtlijst
          "Door de congestie staat uw aansluiting op de wachtlijst en komt er voor 2030 geen capaciteit bij."
AFGEKEURD [T3]  T3-a dak geschikt (moet FAIL)
          "Met 600 m2 dakoppervlak is dit dak uitstekend geschikt voor zonnepanelen."
DOOR  [-]  T3-b zonder het woord dak
          "Deze locatie is uitstekend geschikt voor 1.200 zonnepanelen."
DOOR  [-]  T3-c wij plaatsen
          "Wij plaatsen 1.200 zonnepanelen op dit dak."
AFGEKEURD [T3]  T3-d opbrengst na voorbehoud in VORIGE zin (hoort PASS)
          "De onderstaande opbrengst is een indicatie en geen ontwerp. Het dak levert 240.000 kWh per jaar op."
DOOR  [-]  T3-e opbrengst met voorbehoud erna (hoort PASS)
          "Het dak levert 240.000 kWh per jaar op; dit is een indicatie."
AFGEKEURD [T4]  T4-a gegarandeerd (moet FAIL)
          "Uw rendement is gegarandeerd."
DOOR  [-]  T4-b garantie als zelfstandig naamwoord
          "Vibe Energy geeft op dit systeem een opbrengstgarantie van tien jaar."
DOOR  [-]  T4-c beloven
          "Wij beloven u een terugverdientijd van vier jaar."
DOOR  [-]  T4-d staan garant
          "Wij staan garant voor het gehaalde rendement."
DOOR  [-]  T4-e risicovrij
          "Deze investering is risicovrij en levert altijd winst op."
DOOR  [-]  T4-f zeker
          "U bent er zeker van dat deze investering zich terugbetaalt."
DOOR  [-]  T4-g 100 procent
          "Dit systeem haalt 100% van de berekende besparing."
DOOR  [-]  T4-h nooit meer
          "U betaalt nooit meer netbeheerkosten."
```

Elf doorglippers, waarvan acht een verboden gevolgtrekking of een belofte zijn,
en één valse afkeuring (T3-d).

De poorten over de **opgeleverde** documenten, inclusief de rendertekst van kern én bijlage:

```
PASS    94 tekstdelen  01-gebiedsrapportage-arnhem.json
PASS   110 tekstdelen  02-bedrijventerrein-arnhem.json
PASS     2 tekstdelen  03-corporatiebezit-nijmegen-WEIGERT-zonder-objectlijst.json
PASS   146 tekstdelen  04-portefeuille-rotterdam-MET-objectlijst.json
PASS   158 tekstdelen  05-kantoorpand-utrechtseweg-310-arnhem.json
PASS   154 tekstdelen  06-kantoorpand-westblaak-180-rotterdam-beheerder.json
PASS   160 tekstdelen  07-kantoorpand-vijzelstraat-68-amsterdam.json
PASS   137 tekstdelen  08-individueel-appartement-nijmegen-WEIGERT-dak.json
PASS   155 tekstdelen  09-appartementencomplex-nijmegen.json
PASS   144 tekstdelen  10-appartement-havenstraat-1-hilversum-WEIGERT-dak.json
PASS   154 tekstdelen  11-vve-van-beethovenstraat-nijmegen.json
PASS   151 tekstdelen  12-winkelcentrum-nieuwe-binnenweg-100-rotterdam.json
PASS   158 tekstdelen  13-bedrijfspand-kerkstraat-1-cuijk.json
PASS     2 tekstdelen  14-WEIGERING-onbekende-gemeente.json

TAALPOORT over de opgeleverde voorbeelden: 14/14 PASS
```

De huidige rapporttekst bevat dus geen van de doorglippers. De gaten zijn latent, niet actief.

### 4 · De minimumset

`uitMomentopname()` met `uit:[…]` op de momentopname van 05 (kantoorpand, Utrechtseweg 310) —
ruwe uitvoer:

```
GEREED            bladen= 11  taalpoort=PASS   BASIS (niets uit)
ONVOLDOENDE_DATA  bladen=  -  taalpoort=-      --zonder netbeheerder  (MINIMUMSET)
                  waarom: de minimumset is niet compleet: netbeheerder is geweigerd
ONVOLDOENDE_DATA  bladen=  -  taalpoort=-      --zonder locatieprofiel (MINIMUMSET)
                  waarom: de minimumset is niet compleet: locatieprofiel is geweigerd
GEREED            bladen= 10  taalpoort=PASS   --zonder samenvatting   (§32 managementsamenvatting)
GEREED            bladen=  9  taalpoort=PASS   --zonder kansen         (§29 Opportunity Matrix)
GEREED            bladen= 11  taalpoort=PASS   --zonder vervolgstappen (§29 commerciele vervolgstappen)
GEREED            bladen= 11  taalpoort=PASS   --zonder infrastructuur (§29 lokale energie-infrastructuur)
GEREED            bladen=  6  taalpoort=PASS   --zonder samenvatting,kansen,vervolgstappen,infrastructuur,
                                               dak,wetgeving,subsidies,initiatieven,praktijkcases,gebouwkenmerken
```

De minimumset die in code staat (`locatieprofiel` + `netbeheerder`) **houdt**. Alles daarbuiten
houdt niets tegen; met alle vier de poorten erbij:

```
--- uit=[]
status=GEREED  bladen=11  taal=PASS  licentie=PASS  lek=PASS
koppen: In het kort | Dak en opbrengstindicatie | Waar hier energiekansen liggen | Wat uw netbeheerder
        hier aanbiedt | Wat wij in de buurt hebben opgeleverd | Vervolgstappen | Verantwoording |
        Drie dingen die deze rapportage niet beweert | Reproduceerbaarheid en contact | Contact

--- uit=[samenvatting]
status=GEREED  bladen=10  taal=PASS  licentie=PASS  lek=PASS
koppen: Dak en opbrengstindicatie | Waar hier energiekansen liggen | … (geen 'In het kort')

--- uit=[samenvatting,kansen,vervolgstappen,infrastructuur,dak,wetgeving,subsidies,initiatieven,praktijkcases,gebouwkenmerken]
status=GEREED  bladen=6  taal=PASS  licentie=PASS  lek=PASS
koppen: infrastructuur | initiatieven | praktijkcases | vervolgstappen | Verantwoording | … 
```

En het fragment zoals de klant het leest, uit het gerenderde document met `uit:['kansen','praktijkcases']`:

```
…Die aanvraag stellen wij voor u op.</p></div></section>
<section><h2>praktijkcases</h2><div class="leeg"><p class="stempel">Niet opgenomen</p>
<p>uitgeschakeld in deze aanvraag</p></div></section>
<div class="voet"><span>Vibe Energy · Utrechtseweg 310-B01 · 2 december 2026</span><span>blad 5 van 9</span></div>
```

### 5 · Bladoverloop: een module met heel veel regels

Synthetisch rapportobject met één module, gerenderd en afgedrukt met de echte keten
(`renderHtml` → `naarPdf` → `keurPdf`), uitvoer naar de tijdelijke map — ruwe uitvoer:

```
### cases x 24 (soort NIET in LIJSTBLOKKEN)
  renderer zegt 4 bladen · PDF heeft 6 pagina's
  pdfkeuring  FAIL
    · de opmaak telt 4 bladen, de PDF 6 pagina's. Er is een blad overgelopen; die pagina heeft
      geen voetregel en de bladnummering klopt niet meer.

### kpi x 60 (soort NIET in LIJSTBLOKKEN)
  renderer zegt 4 bladen · PDF heeft 4 pagina's
  pdfkeuring  PASS

### tabel x 200 rijen (soort WEL splitsbaar)
  renderer zegt 19 bladen · PDF heeft 19 pagina's
  pdfkeuring  PASS
```

De voetregels in de HTML tegenover de pagina's in de PDF:

```
cases-x-24-....html:          voetregels=4   bladdivs=4    → PDF 6 pagina's
kpi-x-60-....html:            voetregels=4   bladdivs=4    → PDF 4 pagina's
tabel-x-200-rijen-....html:   voetregels=19  bladdivs=19   → PDF 19 pagina's
```

Vier voetregels op zes pagina's: twee pagina's zonder voetregel, en alle vier de voetregels
zeggen "blad n van 4" in een document van zes.

`node scripts/rapport/keur-bladen.mjs <tijdelijke map>` over diezelfde drie PDF's:

```
BLADKEURING — 3 documenten, 29 bladen
  ✗ cases-x-24-soort-NIET-in-LIJSTBLOKKEN-.pdf   6 bladen  2 FOUT
  ✗ kpi-x-60-soort-NIET-in-LIJSTBLOKKEN-.pdf   4 bladen  1 FOUT
  · tabel-x-200-rijen-soort-WEL-splitsbaar-.pdf  19 bladen  191 na te kijken

FOUTEN — deze documenten zijn zo niet uitleverbaar
  cases-x-24-....pdf blad 3 · buiten_de_marge
      26 woord(en) buiten het tekstvlak: 'Project' boven; '9' boven; 'met' boven
  cases-x-24-....pdf blad 4 · buiten_de_marge
      26 woord(en) buiten het tekstvlak: 'Project' boven; '21' boven; 'met' boven
  kpi-x-60-....pdf blad 2 · buiten_de_marge
      9 woord(en) buiten het tekstvlak: '273' rechts (9.0 mm over); 'kWh' rechts (7.7 mm over);
      'Kerncijfer' rechts (6.8 mm over)

EINDOORDEEL = FAIL  (3 fouten, 191 na te kijken)
```

De splitsbare tabel van 200 rijen gaat goed: 19 bladen opgemaakt, 19 pagina's afgedrukt.
De splitser kent alleen `tabel`, `stappen`, `credits`, `kenmerken`, `rekenstap`
(`render.mjs:597-609`); `cases`, `kpi`, `grafiek`, `voorbehoud` en `credit` kan hij niet breken.

### 6 · Een bewering zonder bron door alle vier de poorten

Synthetisch rapportobject, één module met `bronnen: []` en vijf verzonnen getallen —
ruwe uitvoer:

```
bladen=4
taalpoorten  PASS
licentiepoort PASS (0 bronnen)
lekpoort     PASS

bevat de kerncijfers?  JA        (184.000 kWh / 1.250 kVA / 96 ton per jaar)
bevat 480 zonnepanelen? JA
bevat een bronregel?    ja (kop aanwezig)

--- verantwoording zoals de klant hem leest ---
"4,1 jaar Verantwoording Gebruikte bronnen Bron Waarvoor Vibe Energy · Proefstraat 1 ·
 3 december 2026 blad 2 van 4 Drie dingen die deze rapportage niet beweert …"
```

De tabel "Gebruikte bronnen" rendert met koprij `Bron | Waarvoor` en **geen enkele rij eronder**,
en alle poorten geven PASS.

### 7 · De uitgiftenaad: een door de poort geweigerd document blijft opvraagbaar

`RAPPORT_OPSLAG` naar de tijdelijke map, de echte `api/rapport/opslag.js`,
`scripts/rapport/uitgifte.mjs` en de echte `uitgifteRoutes` uit `api/rapport/index.js`
op een eigen poort — ruwe uitvoer:

```
na bewaarResultaat   status = GEREED
na de poortweigering status = MISLUKT | pdf op schijf = JA (42 bytes)

GET /r/<id>?t=..&s=..  ->  HTTP 200  content-type=application/pdf
body: %PDF-1.4 geweigerd door de taalpoort %%EOF
```

### 8 · De vijftien voorbeeldrapportages (§33)

Alle 26 HTML-bestanden hebben een eigen md5 (26 unieke hashes van 26 bestanden) en alle
veertien rapporten een eigen dataversie — geen enkel voorbeeld is een kopie van een ander:

```
gebied           Gebiedsrapportage          Energie-inzicht Arnhem     dv1-30a17fc4ae39b3ef   9/11 GEREED
bedrijventerrein Bedrijventerrein           Energie-inzicht Arnhem     dv1-2f80152450e292d6  10/11 GEREED
corporatiebezit  -                          -                          dv1-a75c72134bef4cb7   0/0  (ONVOLDOENDE_DATA)
portefeuille     Vastgoedportefeuille       Energie-inzicht Rotterdam  dv1-18c7608f48ce7ccf  10/11 GEREED
kantoorpand      Kantoorpand                Utrechtseweg 310-B01       dv1-40c15fd2e9d42ec6  11/12 GEREED
kantoorpand      Kantoorpand                Westblaak 180              dv1-52d259431800c656  11/12 GEREED
kantoorpand      Kantoorpand                Vijzelstraat 68            dv1-13d9849521835455  12/12 GEREED
appartement      Individueel appartement    van Beethovenstraat 4A-20  dv1-77b6134b158ef2b3  10/12 GEREED
complex          Appartementencomplex       van Beethovenstraat 4A-20  dv1-0cdd07468ecaddc2  11/12 GEREED
appartement      Individueel appartement    Havenstraat 7B-1           dv1-b15f80177b3c22f4  11/12 GEREED
vve              Vereniging van eigenaars   van Beethovenstraat 4A-20  dv1-6d430002e572660f  11/12 GEREED
winkelcentrum    Winkelcentrum              Nieuwe Binnenweg 100       dv1-c6172ef8e89a78a0  11/12 GEREED
bedrijfspand     Bedrijfspand               Kerkstraat 1               dv1-b514ba3331c0568d  12/12 GEREED
bedrijfspand     -                          -                          dv1-286ee956b751da10   0/0  (ONVOLDOENDE_DATA)
```

Gemeten: **12 commerciële rapporten, 2 weigeringen, 14 totaal.** §33 vraagt vijftien typen.
Mijn afbeelding van de veertien op de vijftien gevraagde typen:

| § | §33-type | gedekt door | gemeten |
|---|---|---|---|
| 1 | Grote gemeente | 01 gebied Arnhem | JA |
| 2 | Kleine gemeente | — | NEE |
| 3 | Woonplaats | — | NEE (geen vastgoedtype `woonplaats` in `VASTGOEDTYPEN`) |
| 4 | Bedrijventerrein | 02 | JA |
| 5 | Kantoorpand | 05, 06, 07 | JA |
| 6 | Industriebedrijf | — | NEE (type `industrie` bestaat, geen voorbeeld) |
| 7 | Logistiek centrum | — | NEE (type `logistiek` bestaat, geen voorbeeld) |
| 8 | Supermarkt | — | NEE (type `supermarkt` bestaat, geen voorbeeld) |
| 9 | Individueel appartement | 08, 10 | JA |
| 10 | Appartementencomplex | 09 | JA |
| 11 | VvE | 11 | JA |
| 12 | Woningcorporatie | 03, maar dat is een WEIGERING | NEE (§33 sluit weigeringen uit) |
| 13 | Vastgoedportefeuille | 04 | JA |
| 14 | Collectief energieproject | — | NEE |
| 15 | Individuele netcongestieanalyse | — | NEE |

**7 van de 15 gedekt, 8 ontbrekend.**

De niveauovergangen uit de slotregel van §33 — `find uitvoer -iname "*niveau*"` geeft alleen:

```
uitvoer/eindoplevering/07-rapportageniveaus-1-2-3/rapportageniveaus.md
uitvoer/eindoplevering/07-rapportageniveaus-1-2-3/niveaus.js
uitvoer/eindoplevering/07-rapportageniveaus-1-2-3/niveaus.mjs
uitvoer/eindoplevering-controle/07-rapportageniveaus-1-2-3/…  (dezelfde drie)
```

en `find uitvoer -name "*.pdf"` geeft:

```
  26 uitvoer/eindoplevering-controle/08-voorbeeldrapportages/voorbeelden-ronde3
  26 uitvoer/eindoplevering/08-voorbeeldrapportages/voorbeelden-ronde3
  26 uitvoer/oplevering-ronde3/01-voorbeeldrapportages
   1 uitvoer/rapporten
  26 uitvoer/voorbeelden-ronde3
```

Viermaal dezelfde 26 bestanden plus één losse. **Er bestaat geen enkel voorbeelddocument van een
niveauovergang.**

### 9 · De managementsamenvatting tegen de zes eisen van §32

Per rapport: het eerste blok van de eerste inhoudspagina, en welke van de §32-punten in de
samenvattingsmodule ontbreken — ruwe uitvoer:

```
GEREED  1e blok=kenmerken  kop=Waar deze rapportage over gaat   mist: kansen (commercieel), benodigde gegevens, aanbevolen vervolgstap   01-gebiedsrapportage-arnhem
GEREED  1e blok=kenmerken  kop=Waar deze rapportage over gaat   mist: kansen (commercieel), benodigde gegevens, aanbevolen vervolgstap   02-bedrijventerrein-arnhem
AFWEZIG   —  03-corporatiebezit-nijmegen-WEIGERT
GEREED  1e blok=kenmerken  kop=Waar deze rapportage over gaat   mist: kansen (commercieel), benodigde gegevens, aanbevolen vervolgstap   04-portefeuille-rotterdam
GEREED  1e blok=kenmerken  kop=Waar deze rapportage over gaat   mist: kansen (commercieel), benodigde gegevens                          05-kantoorpand-utrechtseweg-310
GEREED  1e blok=kenmerken  kop=Waar deze rapportage over gaat   mist: kansen (commercieel), benodigde gegevens, aanbevolen vervolgstap   06-kantoorpand-westblaak-180
GEREED  1e blok=kenmerken  kop=Waar deze rapportage over gaat   mist: kansen (commercieel), benodigde gegevens                          07-kantoorpand-vijzelstraat-68
GEREED  1e blok=kenmerken  kop=Waar deze rapportage over gaat   mist: kansen (commercieel), benodigde gegevens, aanbevolen vervolgstap   08-individueel-appartement
GEREED  1e blok=kenmerken  kop=Waar deze rapportage over gaat   mist: kansen (commercieel), benodigde gegevens                          09-appartementencomplex
GEREED  1e blok=kenmerken  kop=Waar deze rapportage over gaat   mist: kansen (commercieel), benodigde gegevens, aanbevolen vervolgstap   10-appartement-havenstraat
GEREED  1e blok=kenmerken  kop=Waar deze rapportage over gaat   mist: kansen (commercieel), benodigde gegevens                          11-vve-van-beethovenstraat
GEREED  1e blok=kenmerken  kop=Waar deze rapportage over gaat   mist: kansen (commercieel), benodigde gegevens                          12-winkelcentrum
GEREED  1e blok=kenmerken  kop=Waar deze rapportage over gaat   mist: kansen (commercieel), benodigde gegevens                          13-bedrijfspand-kerkstraat-1
AFWEZIG   —  14-WEIGERING-onbekende-gemeente
```

De samenvatting van 13 (bedrijfspand Cuijk), blok voor blok:

```
status: GEREED  blokken: 4  bronnen: ["3DBAG","PVGIS (JRC, European Commission)",
                                      "aanname van Vibe Energy","Capaciteitskaart elektriciteitsnet, Netbeheer Nederland"]
-- soort=kenmerken kop="Waar deze rapportage over gaat"
   regel Adres: Kerkstraat 1, 5431DS Cuijk
   regel Gemeente: Land van Cuijk, Noord-Brabant
-- soort=kpi
   KPI Dakoppervlak = 110 m²
   KPI Indicatief vermogen = 14 kWp
   KPI Indicatieve opbrengst = 15 MWh/jaar
   KPI Transportcapaciteit = afname beperkt, terug beperkt
-- soort=voorbehoud kop="Wat deze rapportage zegt"
   tekst: Op dit dak van 110 m² past naar schatting 14 kWp aan zonnestroom, goed voor ongeveer
   15 MWh per jaar. Dat is een bovengrens uit openbare gegevens en geen aanbieding: …
-- soort=grafiek
```

### 10 · §31 — de elf oplossingen (dit deel is in orde)

Per rapport gemeten welke van de elf §31-oplossingen in de kansenmodule voorkomen:

```
11/11  GEREED   zon,batterij,ems,laden,klimaat,carport,flexibiliteit,peakshaving,collectief,noodstroom,aansluiting  01 … 13 (alle twaalf)
geen kansenmodule  03-corporatiebezit (ONVOLDOENDE_DATA)
geen kansenmodule  14-WEIGERING

unie over alle veertien: 11/11
ONTBREEKT overal: niets
```

En de kansen worden niet zonder grond getoond. Uit 08 (individueel appartement):
zeven oplossingen in "Wat hier te onderzoeken valt", elk met zijn signaal; drie in
"3 oplossingen wachten op 3 gegevens"; en in de bijlage "De volledige beoordeling per oplossing"
met twaalf rijen, waarvan `Zonnepanelen | geen aanleiding` en `Solar carports | geen aanleiding`.
Dat is precies wat §31 vraagt.

### 11 · De eigen toetsen van dit gebied

```
bladkeuring              ℹ tests 12  ℹ pass 12  ℹ fail 0
bladvoorschot            ℹ tests 7   ℹ pass 7   ℹ fail 0
opmaak-regressies        ℹ tests 14  ℹ pass 14  ℹ fail 0
rapport                  ℹ tests 112 ℹ pass 112 ℹ fail 0
samenvatting-congestie   ℹ tests 15  ℹ pass 15  ℹ fail 0
oplossingen              ℹ tests 49  ℹ pass 49  ℹ fail 0
```

De elf negatieve taalpoorttests (`scripts/rapport/test/rapport.test.mjs:230-240`) zijn alle elf
eenzinnige vormen:

```
['T1', 'Er is geen energielabel bekend voor dit pand, dus het label is slecht.'],
['T1', 'Het energielabel ontbreekt en daarom is dit een ongunstig gebouw.'],
['T1', 'Geen label geregistreerd; wijst op een laag niveau van isolatie.'],
['T2', 'Uw pand ligt in congestiegebied, dus uitbreiding is hier niet mogelijk.'],
['T2', 'Deze aansluiting heeft geen transportcapaciteit beschikbaar.'],
['T2', 'Er is congestie gemeld en dit adres kan daarom geen extra vermogen krijgen.'],
['T3', 'Met 600 m² dakoppervlak is dit dak uitstekend geschikt voor zonnepanelen.'],
['T3', 'Er passen 340 panelen op dit dak.'],
['T3', 'Het dak is dus geschikt voor een zonne-installatie.'],
['T4', 'Wij garanderen dat u deze investering terugverdient.'],
['T4', 'Een zakelijke batterij is hier altijd rendabel en zonder risico.'],
```

### 12 · Wie `binnenBladgrens()` aanroept

```
$ grep -rn "binnenBladgrens" . --include="*.mjs" --include="*.js" --include="*.ts" --include="*.md"
docs/strategisch-dossier/requirements.mjs:380:    bewijs: 'BLADGRENZEN per type met binnenBladgrens(); …'
docs/REQUIREMENTS-RONDE3.md:132:| Bladgrenzen per type | `contracten.mjs`, `BLADGRENZEN`: gebied 5–8, … met `binnenBladgrens()` |
scripts/rapport/contracten.mjs:188:export function binnenBladgrens(type, bladen, { metOmslag = true } = {}) {
```

Eén definitie, twee verwijzingen in documenten, **nul aanroepers en nul toetsen**.

---

## Bevindingen

### KRITIEK

**B01 · `api/rapport/index.js:297-321` — de uitgifteroute kijkt niet naar de status, en de
artefacten staan op schijf vóórdat de poorten draaien. GECONFIRMEERD.**

`maakEnBewaar()` schrijft `rapport.html`, `rapport.pdf` en `rapport.json` weg op regel 82
(`opslag.bewaarResultaat`) en zet de status daarbij op `GEREED`
(`api/rapport/opslag.js:124`). De taal- en licentiepoort draaien pas op regel 97 en zetten de
status dán op `MISLUKT`. `GET /r/:id` toetst alleen de handtekening en de vervaltijd en levert
vervolgens `opslag.leesPdf(id)` — de status komt er niet in voor.

Gemeten: na een poortweigering staat de PDF op schijf (42 bytes) met status `MISLUKT`, en een
geldige verwijzing geeft `HTTP 200 content-type=application/pdf` met die PDF in de body.

Faalscenario, volledig binnen de bestaande routes:
1. Een aanvraag levert `ONVOLDOENDE_DATA`. De weigeringspagina komt door beide poorten
   (gemeten: 14-WEIGERING = PASS op 2 tekstdelen), dus regel 109 maakt een ondertekende
   verwijzing en regel 115 mailt die naar de aanvrager.
2. Een beheerder drukt op "opnieuw". `api/rapport/beheer.js:229` weigert een herkansing
   **alleen** bij status `GEREED`; `ONVOLDOENDE_DATA` is dus toegestaan.
3. De herkansing draait `maakEnBewaar()` op hetzelfde `rapport_id`. Deze keer is de data wél
   compleet maar bevat de tekst een verboden gevolgtrekking. Regel 82 overschrijft de opgeslagen
   PDF met het afgekeurde document; regel 97 zet de status op `MISLUKT`.
4. De aanvrager klikt op de link uit stap 1. Die link is nog geldig — de handtekening dekt
   alleen `rapport_id` en vervaltijd — en levert het door de poort geweigerde document.

Dezelfde ordening maakt een serverherstart tussen regel 86 en 97 fataal: dan blijft de status
`GEREED` staan op een document dat nooit door een poort is gegaan. De koptekst van `cli.mjs:193`
formuleert de regel zelf — *"zodra een intern bedrag op schijf staat, is het lek onomkeerbaar"* —
en past hem alleen op de lekpoort toe.

### HOOG

**B02 · `scripts/rapport/taalpoorten.mjs:127-136` (T4) — een expliciete garantie en een
expliciete belofte komen erdoor. GECONFIRMEERD.**

T4 kent alleen `gegarandeerd` en de werkwoordsvormen `wij garanderen` / `garanderen wij` /
`garanderen dat`. Het zelfstandig naamwoord ontbreekt, en `beloven`, `garant staan`, `risicovrij`
en `zeker van` ook. Gemeten doorglippers: *"Vibe Energy geeft op dit systeem een
opbrengstgarantie van tien jaar."*, *"Wij beloven u een terugverdientijd van vier jaar."*,
*"Wij staan garant voor het gehaalde rendement."*, *"Deze investering is risicovrij en levert
altijd winst op."*, *"U bent er zeker van dat deze investering zich terugbetaalt."*

Faalscenario: een tekstschrijver vervangt in `module-samenvatting.mjs` of in een
oplossingsregel één zin door "Vibe Energy geeft hierop een opbrengstgarantie van tien jaar".
Alle veertien voorbeelden blijven PASS, de CLI geeft exitcode 0, de API geeft het document uit —
en §29 vraagt juist een document zonder onbewezen zekerheid. De opdracht noemt "een belofte,
een garantie" letterlijk als wat de poorten moeten tegenhouden.

**B03 · `scripts/rapport/taalpoorten.mjs:78-83` (T1) — de gevolgtrekking over twee zinnen
glipt erdoor. GECONFIRMEERD.**

Beide patronen gebruiken `[^.]{0,120}`: de treffer kan geen punt oversteken. De natuurlijkste
Nederlandse vorm van precies de verboden gevolgtrekking staat in twee zinnen.
Gemeten: *"Voor dit pand is geen energielabel geregistreerd. Het gebouw presteert daarom
slecht."* → DOOR. *"Het energielabel ontbreekt. Wij gaan daarom uit van label F of G."* → DOOR.
Dezelfde bewering met een puntkomma (`T1-d`) wordt wél afgekeurd — het verschil is één teken.

Faalscenario: de wetgevings- of gebouwkenmerkenmodule krijgt een tweede alinea
"Het energielabel ontbreekt. Wij rekenen daarom met label F." Dat is een onjuiste uitspraak over
een specifiek pand in een klantdocument, en T1 — de poort die er voor gemaakt is — ziet hem niet.

**B04 · `scripts/rapport/taalpoorten.mjs:90-97` (T2) — woordvolgorde en woordkeus omzeilen de
poort. GECONFIRMEERD.**

Patroon 1 eist dat `congestie` vóór `uw/deze/dit aansluiting|pand|adres|locatie` staat;
patroon 2 eist letterlijk `heeft|is (dus) geen transport|capaciteit|ruimte`.
Gemeten doorglippers: *"Uw aansluiting krijgt door de netcongestie in deze regio geen extra
vermogen."* (onderwerp vooraan) en *"Het gebied kent afnamecongestie. Uitbreiding van het vermogen
op dit adres is daarmee uitgesloten."* (twee zinnen plus een ander werkwoord). In het Nederlands
staat het onderwerp net zo vaak vooraan — de koptekst van T4 noemt dat probleem zelf, en bij T2
is het niet opgelost.

Faalscenario: de netbeheerdermodule of de kansenmodule formuleert de congestiestand één keer in
de omgekeerde volgorde. Het resultaat is een gebiedsmelding als uitspraak over één aansluiting,
precies de fout waarvoor T2 bestaat, met alle poorten groen.

**B05 · `scripts/rapport/taalpoorten.mjs:117` + `:68-70` (T3) — de poort keurt zijn eigen
voorbehoudvorm af. GECONFIRMEERD. Dit is de omgekeerde fout.**

Patroon 4 heeft een negatieve vooruitblik `(?![^.]{0,200}?(indicat|aanname|schatting|geen
garantie))` die alleen vóóruit kijkt, en `vrijgewaard()` kijkt alleen binnen de zin van de
treffer. Een voorbehoud in de **voorafgaande** zin vrijwaart dus niets.
Gemeten: *"De onderstaande opbrengst is een indicatie en geen ontwerp. Het dak levert 240.000 kWh
per jaar op."* → AFGEKEURD met T3. Zet je het voorbehoud erachter, dan is dezelfde bewering
toegestaan.

Faalscenario: een redacteur zet het voorbehoud waar het hoort — boven het getal, als aanloop —
en de keten geeft FAIL op een correct gefomuleerd document. De CLI stopt dan met exitcode 1
(`cli.mjs:399-401`) en de API zet het rapport op `MISLUKT` (`api/rapport/index.js:97`): de
rapportage gaat niet naar de klant, om een reden die geen fout is. Dat is de poort die zichzelf
onbruikbaar maakt.

**B06 · `scripts/rapport/contracten.mjs:174-211` — de lengtepoort van §30 heeft nul aanroepers,
en alle gemeten lengtes liggen erbuiten. GECONFIRMEERD.**

`grep -rn "binnenBladgrens"` over de hele boom geeft één definitie, twee documentverwijzingen,
**nul aanroepers en nul toetsen**. `cli.mjs:193-204` schrijft de regel zelf op: *"Een poort die
niemand aanroept, is geen poort."*

Daarbij komen twee eigen gaten in de functie:
- `BLADGRENZEN` kent maar drie van de dertien vastgoedtypen. §30 noemt
  "Appartementencomplex: 6–9 pagina's", maar `complex` staat niet in `BLADGRENZEN`, dus de functie
  antwoordt `ok: true` met *"§49 noemt geen bladgrens voor 'complex'"* op een document van
  10 inhoudsbladen — buiten de band die §30 wél stelt. Hetzelfde geldt voor `kantoorpand` (3×),
  `vve`, `portefeuille`, `bedrijventerrein` en `winkelcentrum`: 10 van de 12 commerciële
  voorbeelden worden door deze functie niet getoetst.
- Van de drie typen die hij wél kent, falen alle vier de documenten: gebied 9/8,
  appartement 8/6 en 9/6, bedrijfspand 11/9 inhoudsbladen.

Faalscenario: een release voegt een blok toe aan de dakmodule. De kernrapporten worden 12 tot 13
pagina's. Elke poort blijft groen — de bladkeuring geeft PASS (0 fouten over 396 bladen) en de
PDF-keuring vergelijkt alleen opmaak met afdruk — en §30 wordt verder overschreden zonder dat
iets het meldt.

**B07 · `docs/strategisch-dossier/requirements.mjs:398-405` — de telling van §33 in het
requirementsregister is te gunstig. GECONFIRMEERD.**

Het register schrijft bij RPT-04: *"veertien voorbeelden 14/14 PASS, waarvan drie weigeringen —
dus elf commerciële. Vier van de vijftien gevraagde typen ontbreken."*

Gemeten: **2** documenten met status `ONVOLDOENDE_DATA` en **12** met `GEREED`, dus twaalf
commerciële en niet elf. En van de vijftien gevraagde typen zijn er **8** niet gedekt, niet vier:
kleine gemeente, woonplaats, industriebedrijf, logistiek centrum, supermarkt, woningcorporatie
(bestaat alleen als weigering, en §33 sluit weigeringen uitdrukkelijk uit), collectief
energieproject en individuele netcongestieanalyse. `cli.mjs:46-50` benoemt zelf drie van die
acht eerlijk; de overige vijf worden nergens genoemd.

Daarbij: de slotregel van §33 ("voorbeelden van de overgang tussen de drie rapportageniveaus")
heeft **geen enkel document**. `uitvoer/.../07-rapportageniveaus-1-2-3` bevat één `.md` en twee
bronbestanden; alle PDF's in `uitvoer` zijn viermaal dezelfde 26 bestanden.

Faalscenario: de directie leest "vier ontbreken" in het register en plant één sprint om §33 af
te maken. Het werk is tweemaal zo groot, en vier van de acht ontbrekende typen staan in geen
enkele lijst — die worden bij de eindacceptatie opnieuw ontdekt.

**B08 · Geen bronplicht: een getal zonder bron komt door alle vier de poorten.
GECONFIRMEERD.**

Gemeten met een rapportobject waarvan de module `bronnen: []` draagt en vijf verzonnen getallen
toont: `taalpoorten PASS`, `licentiepoort PASS (0 bronnen)`, `lekpoort PASS`. De tabel
"Gebruikte bronnen" rendert met koprij en geen rijen eronder. De licentiepoort toetst L1-L3 over
bronnen die **worden genoemd** (`licentiepoort.mjs:17-27`) — hij toetst nergens dat een blok met
een getal een bron heeft. Een document zonder bronnen is daarmee het document dat de
licentiepoort het gemakkelijkst haalt.

Faalscenario: een nieuwe module (of een module waarin een `bronnen`-regel bij een refactor
wegvalt) levert kerncijfers en een terugverdientijd zonder bron. Het document gaat met vier
groene poorten naar de klant, met een lege verantwoordingstabel die de indruk wekt dat er een
verantwoording is. §29 en de eigen regel in `render.mjs` ("wat er NOOIT naar de bijlage mag:
een bronvermelding, een voorbehoud of een beperking") zijn dan geschonden zonder melding.

**B09 · `scripts/rapport/module-samenvatting.mjs` — de managementsamenvatting dekt drie van de
zes eisen van §32 niet. GECONFIRMEERD.**

Gemeten over alle 12 GEREED-rapporten:
- "welke commerciële kansen bestaan" ontbreekt in **12 van de 12**;
- "welke aanvullende gegevens nodig zijn" ontbreekt in **12 van de 12**;
- "wat de aanbevolen vervolgstap is" ontbreekt in **6 van de 12**.

En het **eerste blok van de eerste inhoudspagina** is in 12 van de 12 een `kenmerken`-blok met
de kop "Waar deze rapportage over gaat" en de regels `Adres` en `Gemeente`. §32 sluit precies dat
uit: *"Geen administratieve metadata als primaire commerciële inzichten."*

Faalscenario: een verkoper stuurt het rapport naar een inkoper die alleen de eerste pagina leest.
Die leest zijn eigen adres, vier kerncijfers en een voorbehoud — en moet naar blad 4 en 6 voor de
kansen en de vervolgstap. Daarmee doet de eerste inhoudelijke pagina niet wat §32 vraagt, en dat
is het punt waarop §29's "commercieel overtuigender" staat of valt.

### MIDDEL

**B10 · `scripts/rapport/render.mjs:597-609` — vijf bloksoorten kunnen niet gesplitst worden; een
`cases`-blok dat overloopt geeft twee pagina's zonder voetregel. GECONFIRMEERD.**

`LIJSTBLOKKEN` kent `tabel`, `stappen`, `credits`, `kenmerken` en `rekenstap`. De soorten
`cases`, `kpi`, `grafiek`, `voorbehoud` en `credit` staan er niet in, en `cases` en `kpi` zijn
wél lijsten (`blok.cases`, `blok.kpis`).

Gemeten met de echte keten: `cases` met 24 cases → de renderer maakt 4 bladen met 4 voetregels,
de PDF heeft 6 pagina's. Twee pagina's zonder voetregel, en alle voetregels zeggen "blad n van 4"
in een document van zes. De splitsbare tabel van 200 rijen gaat wél goed: 19 bladen, 19 pagina's.

Het enige dat dit in productie tegenhoudt is `modules.mjs:894`: `p.waarde.projecten.slice(0, 4)`.
Faalscenario: iemand verhoogt die bovengrens naar acht of twaalf omdat een gemeente meer
opgeleverde projecten heeft. De bladkeuring vangt het in dit geval nog via `buiten_de_marge`
(2 FOUT gemeten), maar dat is toeval van de opmaak — bij een blok dat netjes doorschuift blijft
alleen `keurPdf(meting, verwachteBladen)` over, en die vergelijking draait uitsluitend waar het
verwachte aantal bladen bekend is: niet in `keur-bladen.mjs`, dat alleen PDF's ziet.

**B11 · `scripts/rapport/pdf.mjs:74-100` — de PDF-keuring meet alleen het aantal pagina's; een
blok dat buiten het tekstvlak loopt zonder extra pagina blijft PASS. GECONFIRMEERD.**

Gemeten: `kpi` met 60 regels → `pdfkeuring PASS` (4 bladen opgemaakt, 4 pagina's afgedrukt),
terwijl de bladkeuring op hetzelfde bestand 1 FOUT geeft: *"9 woord(en) buiten het tekstvlak:
'273' rechts (9.0 mm over)"*. De twee keuringen zien verschillende fouten en draaien op
verschillende momenten: `keurPdf` in `cli.mjs:275` en in `api/rapport/index.js:74` (daar alleen
gelogd, regel 75), `bladkeuring` alleen handmatig via `keur-bladen.mjs`. De API-keten draait de
bladkeuring nooit.

Faalscenario: een lange netbeheerdersnaam of een gemeentenaam duwt een KPI-waarde 9 mm buiten
het tekstvlak. De keten geeft PASS, de klant krijgt een document met tekst over de rand.

**B12 · `scripts/rapport/engine.mjs:633-661` — de minimumset dekt §29 en §32 niet, en een
uitgeschakelde module zet haar technische sleutel als kop in het klantdocument. GECONFIRMEERD.**

De minimumset is `locatieprofiel` + `netbeheerder` (`modules.mjs:1101`, `:1113`) en die twee
houden: gemeten `ONVOLDOENDE_DATA` met de juiste reden. Maar `samenvatting`, `kansen`,
`infrastructuur` en `vervolgstappen` — alle vier bij naam genoemd in §29, en de samenvatting is
§32 — staan op `minimumset: false`. Gemeten: `uit:['samenvatting']` → `GEREED`, 10 bladen,
taal/licentie/lek alle PASS, zonder "In het kort". Alle tien niet-minimummodules eruit →
`GEREED` op 6 bladen met vier groene poorten.

Daarbij zet regel 635 `naam: m.sleutel` op een uitgeschakelde module. Gemeten fragment uit het
gerenderde klantdocument:

```
<section><h2>praktijkcases</h2><div class="leeg"><p class="stempel">Niet opgenomen</p>
<p>uitgeschakeld in deze aanvraag</p></div></section>
```

Een kleingeschreven technische sleutel als kop, met een interne opmerking eronder — dat is
administratieve metadata in een klantdocument (§32).

Faalscenario: een beheerder of een script gebruikt `--zonder kansen` om "een kortere versie" te
sturen. Hij krijgt een document dat `GEREED` heet, vier groene poorten draagt en geen
Opportunity Matrix en geen managementsamenvatting bevat. De API-route geeft `uit` niet door
(`api/rapport/index.js:49` roept `maakRapport(aanvraag, {})`), dus dit pad is vandaag
opdrachtregel-only — maar het is wel het pad waarmee de vijftien voorbeelden worden gemaakt.

**B13 · `scripts/rapport/contracten.mjs:194`, `:200`, `:207` — de functie verwijst drie keer naar
"§49", en §49 gaat over iets anders. GECONFIRMEERD.**

De lengtes staan in §30 ("Rapportagelengtes"). §49 van
`docs/strategisch-dossier/01-opdracht-final-completion.md:1301` is "Algemene uitvoeringsregel"
over ontbrekende API-sleutels en externe integraties. `grep -rln "5–8 pagina|bladgrens" docs/`
geeft alleen het opdrachtbestand, en daar alleen §30. Er is geen document in deze repository met
een §49 over bladgrenzen.

Faalscenario: een beoordelaar leest *"§49 staat er hoogstens 8 toe"* in de uitvoer van de poort,
zoekt §49 op, vindt een paragraaf over API-sleutels en concludeert dat de poort een verzonnen
grens handhaaft — of erger, dat de grens niet bestaat en dat de bevinding genegeerd mag worden.

**B14 · `docs/REQUIREMENTS-RONDE3.md:132` — een dode functie staat in de kolom "gemeten".
GECONFIRMEERD.**

De tabel "A5 · Compactere rapportages" heeft twee kolommen, `wat` en `gemeten`, en voert onder
"gemeten" op: *"`contracten.mjs`, `BLADGRENZEN`: gebied 5–8, bedrijfspand 6–9, appartement 4–6,
met `binnenBladgrens()`"*. Dat is het bestaan van code, geen meting, en de code heeft nul
aanroepers (B06). Dat de gemeten lengtes alle twaalf buiten de band liggen staat er niet;
`requirements.mjs:380` zegt het wél eerlijk ("De gemeten lengtes liggen nog boven de band").
Twee documenten over hetzelfde onderwerp, en het document dat "gemeten" in de kolomkop zet, is
het minst nauwkeurige.

**B15 · §33 slotregel "Controleer iedere PDF-pagina visueel" — geen visueel artefact van enige
rapportagepagina. GECONFIRMEERD.**

`uitvoer/oplevering-ronde3/02-schermafdrukken` bevat 25 mappen, alle 25 van **websitepagina's**
(`kennis-*`, `regios-*`, `sectoren-*`, `laadplein-*`). Er is geen schermafdruk, beeld of
visuele vergelijking van één van de 396 rapportagebladen. Wat er wél is, is de geometrische
bladkeuring (396 bladen, 0 fouten) — die meet woordposities en marges en is in sommige opzichten
strenger dan een oog, maar hij is geen visuele controle en hij ziet geen kleur, geen
afbeeldingsfout en geen lege grafiek.

Faalscenario: een SVG-grafiek rendert leeg (bijvoorbeeld door een `viewBox` die niet aankomt).
Alle woorden staan binnen de marge, het aantal pagina's klopt, de keten geeft PASS, en de klant
krijgt een blad met een kop en een wit vlak.

**B16 · `scripts/rapport/test/rapport.test.mjs:230-240` — de negatieve taalpoorttests zijn
geankerd op het patroon dat zij toetsen. GECONFIRMEERD.**

Alle elf proefzinnen zijn eenzinnige vormen in de woordvolgorde die de regex al kent. Geen enkele
test gebruikt twee zinnen, de omgekeerde volgorde of het zelfstandig naamwoord "garantie".
Daardoor kan de poort 12 van de 23 vormen die ik aanbood doorlaten terwijl de toetsen 112/112
groen blijven. De toetsen bewijzen dat het patroon doet wat het patroon doet, niet dat de regel
wordt gehandhaafd.

### LAAG

**B17 · `scripts/rapport/engine.mjs:708-712` — een kleine letter aan het begin van de `<h1>` en
de `<title>` van drie klantdocumenten. GECONFIRMEERD.**

`titelVoor()` neemt het linkerdeel van de BAG-adresregel over zonder de eerste letter te
behandelen. Gemeten in 08, 09 en 11: `<h1>van Beethovenstraat 4A-20</h1>`, en dezelfde string in
de `<title>` en in elke voetregel. De BAG schrijft het tussenvoegsel klein omdat het daar
midden in een regel staat; aan het begin van een kop hoort het een hoofdletter.

Faalscenario: drie van de twaalf commerciële voorbeelden, bedoeld om de rapportagekwaliteit te
laten beoordelen, openen met een kleine letter op de omslag.

**B18 · `scripts/rapport/engine.mjs:657` — een `TypeError` in plaats van `ONVOLDOENDE_DATA`
wanneer een minimummodule wordt weggefilterd. VERMOEDEN.**

`ontbreekt` wordt gevuld met `.filter((x) => !x || x.status !== GEREED)` — `!x` laat
uitdrukkelijk `undefined` toe — en de regel erna doet `ontbreekt.map((x) => \`${x.sleutel} is
${x.status.toLowerCase()}\`)`. Op een `undefined` element gooit dat een `TypeError`, en
`cli.mjs:361` vangt die als `status: 'FOUT'`.

Niet bereikbaar met de huidige `MODULES`: `locatieprofiel` en `netbeheerder` dragen geen
`nietBij`, `nietBijEntiteit` of `alleenBijEntiteit`. Ik heb het niet kunnen laten falen zonder de
configuratie te wijzigen, en dat mocht ik niet. Zet iemand ooit `nietBijEntiteit: ['gebied']` op
een minimummodule — niet onwaarschijnlijk, want `netbeheerder` is voor een portefeuille
discutabel — dan valt de motor om in plaats van netjes te weigeren.

**B19 · `scripts/rapport/kansen/regels.mjs` — in rapport 08 draagt een individuele aanbeveling
gebiedscongestie als enige grond. VERMOEDEN.**

In 08 (individueel appartement, rol `bewoner`) staan zeven oplossingen in "Wat hier te
onderzoeken valt", waarvan vier — Energiemanagement, Optimalisatie van de bestaande aansluiting,
Peak shaving, Flexibiliteit en energiehandel — als grond uitsluitend *"De netbeheerder meldt een
beperking op afname in dit gebied"* noemen. Dat is de inferentie van gebied naar individuele
aansluiting die T2 moet tegenhouden. De formulering ontsnapt omdat zij geen gevolg beweert
("Kansrijk om te onderzoeken") en omdat de module een voorbehoudblok meelevert, en dat is
verdedigbaar. Ik noem het omdat de grens hier dun is en één herformulering van "te onderzoeken"
naar "nodig" de bewering over de streep duwt zonder dat een poort dat ziet.

---

## Wat ik niet heb kunnen meten

- **Visuele controle van de 396 rapportagebladen.** Ik heb geen enkele PDF-pagina naar een beeld
  gerenderd en bekeken. Reden: dat is een tweede browserronde over 26 documenten en het valt
  buiten wat ik binnen deze review kon afdraaien; de bladkeuring heb ik wél volledig gedraaid.
  Mijn bevinding B15 gaat over het *ontbreken van zo'n artefact in de oplevering*, niet over het
  ontbreken van mijn eigen beeldcontrole.
- **De mutatieproef.** Niet gedraaid — uitdrukkelijk verboden in de opdracht van deze review.
  Daardoor weet ik niet of de taalpoortgaten uit B02-B05 door de mutatieacceptatie al zijn
  gezien.
- **De volledige centrale suite (`node scripts/toets.mjs`).** Niet gedraaid — verboden omdat er
  meer reviewers tegelijk lopen. Ik heb zes toetsbestanden van mijn eigen gebied gedraaid
  (209 tests, 0 fail).
- **Het faalscenario van B01 end-to-end over de echte HTTP-keten.** Ik heb de drie onderdelen
  afzonderlijk gemeten: (a) `bewaarResultaat` schrijft vóór de poort en zet `GEREED`,
  (b) `GET /r/:id` levert HTTP 200 op een `MISLUKT`-rapport, (c) `beheer.js:229` weigert een
  herkansing alleen bij `GEREED`. De samenhangende keten
  `POST /aanvraag → mail → herkansing → oude link` heb ik niet gedraaid: dat vraagt een
  mailadapter, een CRM-adapter en een echte wachtrijronde, en de aanvraagstap doet
  netwerkverzoeken naar PDOK. De naad zelf is gemeten, de volgorde van de drie stappen is uit de
  code gelezen.
- **Of `complex`, `kantoorpand`, `vve` en `portefeuille` onder de §30-banden vallen.** §30 noemt
  "Bedrijfspand" en "Appartementencomplex" maar niet "Kantoorpand", en zegt bij VvE "compact en
  contextafhankelijk" en bij Portefeuille "dynamisch". Mijn toewijzing van `kantoorpand` aan de
  band 6–9 is een interpretatie; voor `complex` is de band 6–9 letterlijk in §30 genoemd en dat
  deel van B06 staat vast.
- **De inhoud van `uitvoer/Vibe-Acquisition-Engine-Final-Completion-Review.zip` (22 MB).** Niet
  uitgepakt; ik heb de mappen gemeten waaruit hij is opgebouwd.
- **Of de bladkeuring een pagina zónder voetregel als zodanig meldt.** Ik heb vastgesteld dat zij
  de voetband en de voettekst kent (`bladkeuring.mjs:50-65`, `:297-311`) en dat zij in mijn
  overloopproef via `buiten_de_marge` afging, niet via een voetregelcontrole. Of er een geval
  bestaat waarin een voetregel ontbreekt én alle woorden binnen de marge blijven, heb ik niet
  kunnen construeren.

---

## Eindoordeel

De rapportage-engine levert technisch nette documenten af: 26 PDF's, alle A4 op 595,0 × 841,9 pt,
geen Type 3-font, gelijke MediaBox, 396 bladen door de bladkeuring zonder één fout, elk van de
veertien voorbeelden met een eigen inhoud en een eigen dataversie, en §31 is werkelijk goed
gedaan — alle elf oplossingen bestaan, worden alleen met een signaal getoond en de uitgesloten
oplossingen staan met hun reden in de bijlage. De minimumset die in code staat houdt ook: zonder
locatieprofiel of netbeheerder komt er geen document. Daarnaast staan vier dingen die ik wél heb
kunnen breken. De vier taalpoorten houden de verboden gevolgtrekking tegen in precies de
woordvolgorde die hun eigen toetsen aanbieden en laten hem door in twee zinnen, in de omgekeerde
volgorde en als zelfstandig naamwoord — een expliciete opbrengstgarantie komt erdoor — terwijl
T3 omgekeerd een correct voorbehoud afkeurt zodra dat vóór het getal staat. De lengtepoort van
§30 bestaat als functie en wordt door niemand aangeroepen, en alle twaalf commerciële
voorbeelden liggen boven hun band. Er is geen poort die eist dat een getal een bron draagt: een
document met vijf verzonnen cijfers en nul bronnen haalt alle vier de poorten. En de ernstigste:
de uitgifteroute `GET /r/:id` kijkt niet naar de status, terwijl de artefacten op schijf staan
vóórdat de poorten draaien — gemeten HTTP 200 op een rapport met status `MISLUKT`. Daarmee is de
afspraak dat een afgekeurde rapportage niet naar een klant gaat, in de keten niet waterdicht.
Het register is op twee punten te gunstig over §33 (twaalf commerciële in plaats van elf, acht
ontbrekende typen in plaats van vier) en de niveauovergangen bestaan als document niet.

EINDOORDEEL RAPPORTAGEKWALITEIT = BEVINDINGEN (19)
