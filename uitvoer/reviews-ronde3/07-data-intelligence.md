# Review ronde 3 — gebied DATA INTELLIGENCE

Reviewer: onafhankelijk, read-only. BASE SHA `c5131223103ef2c9101e8638cb7a79bea5f4ca17`.
Peildatum van elke meting hieronder: **2026-12-03**.
Werkboom niet schoon bij aanvang: `M docs/strategisch-dossier/requirements.mjs` (niet door mij
gewijzigd; ik heb dat bestand niet als bewijs gebruikt).
Alle probescripts stonden in `mktemp -d`; in de repo is niets gewijzigd behalve dit rapport.

---

## Wat ik heb gemeten

### 1 · Omvang van de registers

```
$ ls data/gebiedsprofielen/gemeente | wc -l
     342

$ node -e "const j=require('./data/gebiedsprofielen/index.json'); ..."
_toelichting, opgebouwd, aantal, profielen, onleesbaar
"opgebouwd": "2026-12-03T11:31:44.804Z"
"aantal": 342
onleesbaar: []
profielen type array 342
```

### 2 · Dekking per profiel, over alle 342

```
$ node $TMP/dek.mjs
bestanden               : 342
velden_gevuld verdeling : {"4":342}
profielen met 0 velden  : 0
zonder_noemer=true      : 0
noemer_panden == null   : 0
met licentiebevindingen : 0
unieke dataversies      : 342 van 342
dataversies met >1 gemeente: 0
alle veldsleutels       : bouwjaar_klassen, dakoppervlak_plat_m2, dakoppervlak_schuin_m2,
                          dakoppervlak_som_m2, gebruiksdoel_posten, grondvlak_som_m2,
                          panden_totaal, zon_geinstalleerd_kwp, zon_installaties
```

Rotterdam (het gat uit §13) bestaat en draagt een echte noemer:

```
$ node -e "... GM0599@2026.json ..."
"dekking": { "velden_gevuld": 4, "velden_vervallen": 5, "noemer_panden": 223062,
             "zonder_noemer": false }
"dataversie": "ih1-e93903f70ee005e1"
"licentiebevindingen": []
```

Elk vervallen veld draagt een reden; geen enkel veld leest als 0:

```
$ node $TMP/leeg.mjs
zon_geinstalleerd_kwp ontbreekt: 0
zon = 0 of null                : 0
 grondvlak_som_m2: {"vervallen":true,"waarde":null,"waarom":"dit gebied heeft 119.223 panden …"}
 gebruiksdoel_posten: {"vervallen":true,"waarde":null,"waarom":"de gebruiksfunctie is voor dit
   gebied niet geteld. …"}
 panden_totaal: {"vervallen":false,…,"waarde":119223,"dekking":"over 119.223 van de 119.223
   panden (100 %)"}
--- GM0014 zon ---  "leesbaarheid": "GEEN", "waarde": null, "waarom": "…niet gemeten…"
```

### 3 · De catalogus (§31)

```
$ node -e "import('./scripts/rapport/contracten.mjs')…"
aantal OPLOSSINGEN: 12
  zon, batterij, laden, ems, carport, klimaat, warmtepomp, noodstroom,
  peakshaving, flexibiliteit, aansluiting, collectief
```

### 4 · Het drierechtenmodel — de inhoud van RECHTEN

```
$ node $TMP/vw.mjs
posten in RECHTEN: 15
 pdok_locatieserver       intern=true klant=false publiek=false credit=NEE voorwaarde=nee
 rvo_subsidies            intern=true klant=true  publiek=false credit=ja  voorwaarde=nee
 wetten_overheid          intern=true klant=true  publiek=true  credit=ja  voorwaarde=nee
 pdok_bag_wfs             intern=true klant=true  publiek=true  credit=ja  voorwaarde=nee
 drie_d_bag               intern=true klant=true  publiek=true  credit=ja  voorwaarde=nee
 pvgis                    intern=true klant=true  publiek=true  credit=ja  voorwaarde=ja
 cbs                      intern=true klant=true  publiek=true  credit=ja  voorwaarde=ja
 koop_sru                 intern=true klant=true  publiek=true  credit=ja  voorwaarde=ja
 cbs_gebiedsindelingen    intern=true klant=true  publiek=true  credit=ja  voorwaarde=nee
 bestuurlijke_gebieden    intern=true klant=true  publiek=true  credit=ja  voorwaarde=nee
 netbeheerder_register    intern=true klant=true  publiek=true  credit=ja  voorwaarde=nee
 projecten_eigen          intern=true klant=true  publiek=true  credit=NEE voorwaarde=nee
 ep_online                intern=true klant=false publiek=false credit=NEE voorwaarde=nee
 capaciteitskaart         intern=true klant=true  publiek=false credit=ja  voorwaarde=ja
 ibis                     intern=true klant=true  publiek=true  credit=ja  voorwaarde=ja
```

### 5 · Aanvallen op de klantpoort `toetsLicenties()`

```
$ node $TMP/lic.mjs

### A1 EP-Online in blok.rijen (tabel)                     ok: true | getoetst: 0
### A2 EP-Online op stap met getal:null                    ok: true | getoetst: 0
### A3 EP-Online in module met status LEEG                 ok: true | getoetst: 0
### A4 Capaciteitskaart vermomd als "door u opgegeven"     ok: true | getoetst: 1 | bronnen: []
### A5 derde bron vermomd als "eigen berekening"           ok: true | getoetst: 1 | bronnen: []
### A6 3DBAG-credit uitsluitend in <script> en display:none ok: true | bronnen: ["drie_d_bag"]
### A7 3DBAG zonder de print-variant (geen 3dbag.nl)       ok: true | bronnen: ["drie_d_bag"]
### A8 regel met waarde maar ZONDER bronveld               ok: true | getoetst: 0
### A9 regel met bron: ""                                  ok: true | getoetst: 0
### C0 EP-Online op een gewone regel (controle)            ok: false
  - L2 ep_online | deze bron staat op klantrapport: false — Geen open licentie …

### sleutelVoor() op de vermommingen
 "Netcongestiestatus, door u opgegeven"   -> _gebruiker
 "eigen berekening (ENTSO-E dagprijzen)"  -> _eigen
 "EP-Online"                              -> ep_online
 "Kadaster Koopsommenregister"            -> null
 ""                                       -> null
 "Transportvormenregister van de netbeheerders" -> netbeheerder_register
```

Vier bronnen MET credit en ZONDER enige `voorwaarde` in het document:

```
  ok: true | bevindingen: 0 | bronnen: capaciteitskaart,cbs,ibis,koop_sru
  (ontbreekt in het document: tabel-id, peiljaar, publicatiekenmerk+datum, meetdatum,
   bron-disclaimer)

$ grep -n "voorwaarde" scripts/rapport/licentiepoort.mjs
GEEN TREFFER in rapport/licentiepoort.mjs
```

### 6 · Wat de poort ziet in de ZESTIEN echte voorbeeldrapportages

```
$ node $TMP/echt.mjs
01-gebiedsrapportage-arnhem.json        poort ok=true getoetst=20 bronnen=8
   kpi-tegels / zonder bronveld : 3 / 3
05-kantoorpand-utrechtseweg-310-arnhem  poort ok=true getoetst=49 bronnen=10
   kpi-tegels / zonder bronveld : 4 / 4
04-portefeuille-rotterdam-MET-objectlijst  poort ok=true getoetst=21 bronnen=7
   regels MET waarde ZONDER bron : 8 ; tabellen zonder voet : 3
(… idem voor 07, 08, 09, 10, 11, 12, 13: elk 3–4 kpi-tegels, elk 0 met bronveld)
```

```
$ node $TMP/tv3.mjs
01-gebiedsrapportage-arnhem.json                        status=GEREED m.bronnen=[] tabelrijen=2 poort_ziet=0
02-bedrijventerrein-arnhem.json                         status=GEREED m.bronnen=[] tabelrijen=2 poort_ziet=0
04-portefeuille-rotterdam-MET-objectlijst.json          status=GEREED m.bronnen=[] tabelrijen=2 poort_ziet=0
05-kantoorpand-utrechtseweg-310-arnhem.json             status=GEREED m.bronnen=[] tabelrijen=2 poort_ziet=0
06-kantoorpand-westblaak-180-rotterdam-beheerder.json   status=GEREED m.bronnen=[] tabelrijen=2 poort_ziet=0
07-kantoorpand-vijzelstraat-68-amsterdam.json           status=GEREED m.bronnen=[] tabelrijen=2 poort_ziet=0
08-individueel-appartement-nijmegen-WEIGERT-dak.json    status=GEREED m.bronnen=[] tabelrijen=2 poort_ziet=0
09-appartementencomplex-nijmegen.json                   status=GEREED m.bronnen=[] tabelrijen=2 poort_ziet=0
10-appartement-havenstraat-1-hilversum-WEIGERT-dak.json status=GEREED m.bronnen=[] tabelrijen=2 poort_ziet=0
11-vve-van-beethovenstraat-nijmegen.json                status=GEREED m.bronnen=[] tabelrijen=2 poort_ziet=0
12-winkelcentrum-nieuwe-binnenweg-100-rotterdam.json    status=GEREED m.bronnen=[] tabelrijen=2 poort_ziet=0
13-bedrijfspand-kerkstraat-1-cuijk.json                 status=GEREED m.bronnen=[] tabelrijen=2 poort_ziet=0

rapportages met een GEVULDE transportvormentabel: 12
"Blokstroom": op 86290 — …valt volgens het netbeheerderregister in dat gebied. Blokstroom —
   Stedin voorwaardelijk beschikbaar De netbeheerder noemt de provincie Zuid-Holland.…
"transportvormen":          NIET in het document
"Transportvormenregister":  NIET in het document
"stedin.net":               NIET in het document
```

```
$ node $TMP/tv2.mjs
module infrastructuur: status = GEREED
m.bronnen = []
blok0 soort=tabel kop="Aantoonbaar van toepassing in dit gebied"
   rij: ["Aansluit- en transportovereenkomst (ATO) met vast transportvermogen",
         "voorwaardelijk beschikbaar","De netbeheerder noemt geen gebiedsbeperking …"]
   rij: ["Blokstroom — Stedin","voorwaardelijk beschikbaar",
         "De netbeheerder noemt de provincie Zuid-Holland."]
--- wat de poort van deze module ziet ---
(leeg)
```

De oorzaak, gemeten in het register zelf:

```
$ node -e "… data/netbeheerders/transportvormen.json …"
transportvormen: 39
sleutels van één vorm: sleutel,naam,familie,soort,landelijk,netbeheerders,aanvraagbaar,
  geografische_beschikbaarheid,doelgroep,voorwaarden,status,status_reden,bron,geldig_tot,
  geldig_tot_reden,benodigde_gegevens,let_op
bron: {"url":"https://www.netbeheernederland.nl/…/congestiemanagement","opgehaald":"2026-11-30",
       "http_status":200,"bytes":134180,"datum_bron":null}
netbeheerder_naam: undefined
hoeveel vormen dragen bron.naam?   0
hoeveel dragen netbeheerder_naam?  0
 bevat "licentie": false   bevat "license": false   bevat "gebruiksrecht": false
```

### 7 · Dataversie forceren

```
$ node $TMP/dv.mjs
A congestie KNELPUNT : dv1-a6f772072b1aeca5
B congestie VRIJ     : dv1-a6f772072b1aeca5
C congestie FOUT     : dv1-a6f772072b1aeca5
A === B ? true
A === C ? true
P1 (1 object)  : dv1-a6f772072b1aeca5
P2 (3 objecten): dv1-a6f772072b1aeca5
P1 === P2 ? true
```

### 8 · Lege uitkomst versus nul, op de congestielaag

```
$ node $TMP/nul.mjs
FOUT (bron onbereikbaar)     -> machineleesbareStand = null -> GEEN kerncijfertegel
ONBEKEND                     -> null -> GEEN tegel
GEWEIGERD                    -> null -> GEEN tegel
undefined (await vergeten)   -> null -> GEEN tegel
leeg object                  -> null -> GEEN tegel
```

### 9 · Actualiteit van de registers

```
$ node scripts/sync/cli.mjs actualiteit
ACTUALITEIT — peildatum 2026-12-03

bronnen   actueel 3 · verouderd 2 · geen meetdatum 1 · geen houdbaarheid 2 · levert niets 17
datasets  actueel 4 · verouderd 5 · geen meetdatum 344 · geen houdbaarheid 8 · redactie 58

BRON                   OORDEEL            STATUS               GEMETEN     OUD  HOUDB.  GEVOLG
pdok_locatieserver     VEROUDERD          VEROUDERD            2026-10-10  54   30      RAPPORT_VALT_OM
pdok_bag_wfs           GEEN_MEETDATUM     GECONFIGUREERD       -           -    30      MODULE_LEEG
cbs                    ACTUEEL            ACTIEF               2026-01-01  336  365     DEGRADEERT
bestuurlijke_gebieden  ACTUEEL            ACTIEF               2026-11-29  4    365     POORT_VALT_OM
netbeheerder_register  ACTUEEL            ACTIEF               2026-10-10  54   365     RAPPORT_VALT_OM
projecten_eigen        VEROUDERD          VEROUDERD            2026-10-10  54   30      MODULE_LEEG
ibis                   GEEN_HOUDBAARHEID  NIET_GECONFIGUREERD  2026-12-03  0    -       GEEN
rvo_subsidies          GEEN_HOUDBAARHEID  ACTIEF               2026-10-10  54   -       GEEN

DATASETS ZONDER MEETDATUM — niemand kan zien of deze nog kloppen:
  data/gebiedsprofielen/gemeente/GM0014@2026.json  (bron: pdok_bag_wfs, gelezen door 1 script)
  … (342 regels, alle gebiedsprofielen)

WAT NU · pdok_bag_wfs: een meetdatum aan dit bestand toevoegen (`ophaaldatum` of `bron_datum`).
```

Terwijl het profiel die datum WEL draagt:

```
$ node -e "… GM0014@2026.json …"
peildatum: 2026-12-01 | bewaard: "2026-12-01T07:53:43.777Z"
  ophaaldatum : false   bron_datum : false   opgehaald : false
  gemeten_op  : false   _gemeten_op: false   peildatum : true

$ sed -n '47,50p' scripts/sync/datasetherkomst.mjs
export const DATUMVELDEN = [
  'ophaaldatum', 'bron_datum', 'opgehaald', 'gemeten_op', '_gemeten_op',
  'actualiteitsdatum', 'opgesteld', '_gegenereerd', 'generatiedatum',
  'peiljaar', 'periode',
];
```

Eén verouderde dataset, voluit:

```
$ node -e "… actualiteit --json …"
{ "dataset": "data/bewijs/projecten-geo.json", "oordeel": "VEROUDERD",
  "meetdatum": "2026-10-10", "ouderdom_dagen": 54, "houdbaarheid_dagen": 30,
  "gevolg_van_wegvallen": "MODULE_LEEG",
  "bij_verval": "het bestand blijft werken en de rapportage blijft GEREED; de getallen zijn
                 dan oud zonder dat het document dat zegt" }
```

### 10 · §20 op de publieke pagina

```
$ node -e "… subsidies.html, platte tekst, deadlines …"
 2 | Het onderdeel flexibiliteitsmaatregelen is per 4 oktober 2026 overtekend en het loket
     sluit 15 oktober 2026 om 17:00.
 3 | Het loket is op 10 oktober 2026 gesloten, opent 27 oktober 2026 en sluit 26 november
     2026 om 17:00; die data gelden voor andere plannen, niet voor een batterij.
 5 | Het loket is open tot 16 oktober 2026 om 17:00.
17 | SPRILA — private laadinfrastructuur bij bedrijven Loket open tot 18 december 2026 om 12:00.
18 | SDE++ Gesloten; opent 27 oktober 2026 en sluit 26 november 2026 om 17:00.
19 | DUMAVA — duurzaam maatschappelijk vastgoed 2025 Loket open tot 16 oktober 2026 om 17:00 …

$ node -e "… data/inhoud/hub/subsidies.json …"
gewijzigd: 2026-10-10
 bevat geldig_tot : false    bevat verlopen : false    bevat vervalt : false
 bevat deadline   : true     bevat peildatum: false
elke claim: "bron_datum": "2026-10-10"
```

### 11 · Volgorde van de poort in de CLI

```
$ sed -n '188,223p;258p' scripts/rapport/cli.mjs
188:  bewaarMomentopname(gemeten);
…
205:  const json = JSON.stringify(rapport, null, 2);
206:  const lek = toetsLek({ rapport, html, json, naam: bestand });
210:  if ((lek.bevindingen || []).length) { … return { status: 'GEWEIGERD_LEKPOORT' … } }
223:  writeFileSync(htmlPad, html);
…
258:  const lic = toetsLicenties(rapport, html);

$ sed -n '193,197p' scripts/rapport/cli.mjs
  /* DE LEKPOORT DRAAIT VÓÓR HET SCHRIJVEN, en dat is het hele punt.
     De taalpoort en de licentiepoort draaien hieronder NA het wegschrijven, en
     voor die twee is dat onschuldig: zij rapporteren over een document dat mag bestaan. */
```

### 12 · Toetsen van mijn gebied (de volledige suite is NIET gedraaid)

```
$ node --test scripts/rapport/test/licentiepoort.test.mjs \
               scripts/rapport/test/bronnen.test.mjs \
               scripts/authority/test/producten-licentiepoort.test.mjs
ℹ tests 62  ℹ pass 62  ℹ fail 0

$ node --test scripts/rapport/gebiedsprofielen/test/*.test.mjs
ℹ tests 180  ℹ pass 180  ℹ fail 0

$ node --test scripts/sync/test/*.test.mjs
ℹ tests 153  ℹ pass 153  ℹ fail 0

$ node --test scripts/seo/test/bronwaarden-openbaar.test.mjs
ℹ tests 6  ℹ pass 6  ℹ fail 0
```

### 13 · Documentgetallen tegen de meting

```
$ grep -rn "\b34[12]\b" docs --include='*.md'
docs/RELEASE-VOORWAARDEN.md:227:## V5 · De gebiedsprofielen: 342 van de 342 — OPERATIONEEL
docs/RELEASE-VOORWAARDEN.md:284:Daarna geeft `--verouderd` **0 van 342**. De voorraad is dus VOLLEDIG: 342 van
docs/REQUIREMENTS-RONDE3.md:292:… er liggen nu 341 profielen om te vergelijken …
docs/REQUIREMENTS-RONDE3.md:308:… **341 van de 342** gebouwd … Alleen Rotterdam ontbreekt …
```

---

## Bevindingen

### B1 · KRITIEK — `scripts/rapport/module-infrastructuur.mjs:248-250` — GECONFIRMEERD

Een bron **zonder enig vastgelegd gebruiksrecht** draagt waarden in **12 van de 16**
voorbeeldrapportages, en de licentiepoort geeft PASS.

```js
const bronnen = [...new Set(
  [...lokaal, ...mogelijk, ...landelijk].map((v) => v.bron?.naam || v.netbeheerder_naam).filter(Boolean),
));
```

Gemeten: geen van de 39 posten in `data/netbeheerders/transportvormen.json` draagt `bron.naam`
(het object heeft `{url, opgehaald, http_status, bytes, datum_bron}`) en geen enkele draagt
`netbeheerder_naam`. `m.bronnen` is daarom **altijd `[]`**. Omdat `gebruikteBronnen()` alleen
`blok.regels[].bron`, `blok.stappen[].bron` en `m.bronnen` leest, ziet de poort **nul** bronnen
voor een module die een gevulde tabel van twee rijen rendert met productnamen en
beschikbaarheidsuitspraken van de netbeheerder ("Blokstroom — Stedin", "voorwaardelijk
beschikbaar", "De netbeheerder noemt de provincie Zuid-Holland").

Het register heeft geen post in `RECHTEN` — dat is gemeten (`"licentie": false`,
`"gebruiksrecht": false` in het bestand; `transportvormenregister in RECHTEN? false`). De
eigen Authority-poort legt die positie wél vast, als `BUITEN_RECHTEN.transportvormenregister`
met `uitkomst: ONBEVESTIGD`, `publiek: false` en de voorwaarde dat elke voorwaarde een
**letterlijk citaat met URL en ophaaldatum eronder** moet zijn
(`scripts/authority/producten/licentiepoort.mjs:77-93`). In het klantpad bestaat dat vangnet niet.

**Faalscenario.** Vibe levert `04-portefeuille-rotterdam-MET-objectlijst.pdf` aan een eigenaar
van 121 panden. Daarin staat dat Blokstroom van Stedin "voorwaardelijk beschikbaar" is, met een
uitspraak toegeschreven aan de netbeheerder. Het document noemt de bron niet: de woorden
"transportvormen", "Transportvormenregister" en "stedin.net" komen er niet in voor (gemeten op
de gerenderde HTML). Stedin betwist de weergave; Vibe kan niet aanwijzen waar en wanneer dat
is gemeten, en kan ook geen gebruiksrecht laten zien, want dat is nooit vastgesteld. §18 eist
"per mogelijkheid de status, voorwaarden, doelgroep, geografische beschikbaarheid en officiële
bron" — de officiële bron staat in het register maar valt in de rendering weg.

### B2 · KRITIEK — `scripts/rapport/engine.mjs:586` + `:740` — GECONFIRMEERD

Twee documenten met tegengestelde inhoud krijgen dezelfde dataversie, en die dataversie is de
bestandsnaam van de momentopname.

`dataversie()` hasht een vaste lijst:

```js
extern: ['adres','verblijfsobject','pand','dak','opbrengst','netbeheerder','projecten',
         'vestigingen','bedrijfstakken']
```

`feiten.congestie`, `feiten.portefeuille` en `feiten.portefeuille_congestie` staan er niet in.
`_bronhashes` dekt ze ook niet: `lokaleBronnen()` (`engine.mjs:66-75`) hasht acht bestanden en
de capaciteitsvoorraad en de aangeleverde CSV zitten er niet bij. Gemeten:
congestie KNELPUNT, congestie VRIJ en congestie FOUT geven alle drie
`dv1-a6f772072b1aeca5`; een portefeuille van 1 en van 3 objecten idem.

Het rapport belooft het omgekeerde, letterlijk, op het blad 'Reproduceerbaarheid'
(`scripts/rapport/render.mjs:1370`): *"Dat nummer legt vast welke versie van elke bron is
gebruikt, zodat wij dit document later met dezelfde uitkomsten kunnen reproduceren."*

**Faalscenario.** Op maandag krijgt een klant een rapport met "afname beperkt, terug beperkt"
en rapportnummer `dv1-…ca5`. Op dinsdag vernieuwt `capaciteit-vernieuwen` de voorraad; het
gebied is vrijgegeven. Een tweede rapport zegt "afname ruimte, terug ruimte" en draagt
**hetzelfde** rapportnummer. `bewaarMomentopname()` schrijft naar
`join(momentopnameMap, `${rapport.dataversie}.json`)` met `writeFileSync` zonder
botsingscontrole (`engine.mjs:740-744`), dus de tweede momentopname **overschrijft** de eerste.
Herbouw via `--uit` levert daarna voor het maandagnummer het dinsdagdocument. De klant belt
over een investeringsbesluit dat op "beperkt" rustte en Vibe kan dat document niet meer
terughalen — terwijl het rapport belooft dat dat juist wel kan.

### B3 · KRITIEK — `scripts/rapport/licentiepoort.mjs:104` en `:109` — GECONFIRMEERD

De gevraagde vraag "valt een onbekende of lege rechtwaarde OPEN of DICHT?" heeft twee
verschillende antwoorden, en de klantkant valt OPEN.

* `sleutelVoor('Kadaster Koopsommenregister')` → `null` → L1 BLOKKEREND. **DICHT**, goed.
* Maar een regel die een waarde rendert met `bron: ''` of **zonder bronveld** wordt nooit
  aangeboden: `const duw = (bron, waar) => { if (bron) …}` (`:104`). Gemeten: A8 en A9 geven
  `ok: true, getoetst: 0`. **OPEN.**
* Idem voor een rekenstap: `if (s.getal != null) duw(s.bron, …)` (`:109`) — een stap die een
  tekstwaarde draagt in plaats van een getal, verdwijnt met zijn bron uit de toetsing.
* Idem voor een module op `status: LEEG` met gevulde blokken (`:106`): A3 geeft `getoetst: 0`
  terwijl `legeStaatHtml()` (`render.mjs:475`) de lege staat rendeert en
  `moduleHtml()` de blokken niet onderdrukt.
* `_gebruiker` en `_eigen` zijn volledige ontsnappingen (`:146` `if (sleutel.startsWith('_')) continue`).
  Gemeten: `"Netcongestiestatus, door u opgegeven"` → `_gebruiker` en
  `"eigen berekening (ENTSO-E dagprijzen)"` → `_eigen`; beide zonder enige bevinding.

Er is geen tweede poort die dit opvangt: de taalpoorten T1–T4
(`scripts/rapport/taalpoorten.mjs`) noemen het woord `bron` niet één keer
(`grep -n "bron"` geeft nul treffers).

De Authority-kant doet het wél goed en toont dat het anders kan: `rechtenVan()` geeft voor een
onbekende sleutel `{onbekend: true, publiek: false}` en `poortVoor()` zet de stand dan op
GESLOTEN (`authority/producten/licentiepoort.mjs:99-110`, `:173`).

**Faalscenario.** Een nieuwe module haalt energielabels bij EP-Online — `klantrapport: false` —
en zet ze in een tabelrij, of op een regel waarvan de auteur `bron` vergeet, of op een
rekenstap zonder `getal`. Alle drie de vormen renderen in de PDF. De poort geeft
`licentiepoort PASS`, de CLI `EINDOORDEEL = PASS`, en een dataset onder
`owms/terms/geslotenlicentie` staat in een commercieel klantdocument.

### B4 · HOOG — `scripts/rapport/licentiepoort.mjs:102-116` — GECONFIRMEERD

`gebruikteBronnen()` leest maar twee van de tien gerenderde blokvormen. Niet gelezen worden
`blok.kpis[]` (`render.mjs:422-431`), `blok.rijen[]` (`:394-407`), `blok.cases[]` (`:433-439`)
en `blok.svg` (`:413`). Alle vier dragen waarden in het document.

Gemeten in de echte rapportages: **3 tot 4 kpi-tegels per rapport, en in álle zestien dragen
0 van die tegels een `bron`-veld** — zij dragen alleen een vrije tekst `herkomst`
(`"gebiedsstand 2026-11-30"`, `"3DBAG, landelijk hoogtebestand"`), die nergens tegen RECHTEN
wordt gehouden. De commentaarregel boven het blok zegt: *"een getal zonder herkomst is in dit
document niet toegestaan"* — maar `herkomst` is geen bronsleutel.

De dekking hangt dus volledig aan `m.bronnen`, en die is handwerk. `module-samenvatting.mjs:389-403`
reconstrueert hem met stringmatching op de weergavetekst
(`if (kpis.some((k) => k.herkomst.includes('3DBAG'))) bronnen.push('3DBAG')`). Dat werkt
vandaag, maar het is de weergavestring die de licentiepositie bepaalt.

**Faalscenario.** Iemand kort `herkomst: '3DBAG, landelijk hoogtebestand'` in tot
`'landelijk hoogtebestand'` omdat de tegel over vier regels brak (de reden die in de code zelf
als gemeten probleem staat). `kpis.some(k => k.herkomst.includes('3DBAG'))` is dan false,
`3DBAG` verdwijnt uit `m.bronnen`, L3 vraagt de CC BY-credit niet meer op, en de verplichte
regel `© 3DBAG door tudelft3d en 3DGI` valt uit het document. Geen enkele poort wordt rood —
dit is exact de fout waarvoor L3 is gebouwd, langs de kant waar L3 niet kijkt.

### B5 · HOOG — `scripts/rapport/licentiepoort.mjs` (geen enkele treffer op `voorwaarde`) — GECONFIRMEERD

Het drierechtenmodel zoals de opdracht het beschrijft is "een recht plus een `credit` en een
`voorwaarde`". De klantpoort toetst L2 (het recht) en L3 (de credit). De **`voorwaarde` wordt
nergens getoetst**. Vijf van de vijftien posten dragen er een:

| bron | voorwaarde die niemand controleert |
|---|---|
| `cbs` | altijd met de tabel-id en de eenheid uit MeasureCodes |
| `ibis` | altijd met het peiljaar erbij; de bulkbestanden lopen achter |
| `koop_sru` | altijd met publicatiekenmerk, publicatiedatum en directe link |
| `pvgis` | uitsluitend als eigen berekening, nooit als herpublicatie van de stralingsreeks |
| `capaciteitskaart` | altijd met de meetdatum, de vernieuwingsdatum **en de disclaimer van de bron** |

Gemeten: een document met alle vier de credits en **geen** van de voorwaarden geeft
`ok: true, bevindingen: 0`.

**Faalscenario.** De Capaciteitskaart staat op `klantrapport: true` uitsluitend op grond van
een eigen redenering, met als voorwaarde dat de disclaimer van de bron meegaat
(`capaciteit/bron.mjs`, KLANTRAPPORT: *"altijd met bronvermelding, met de meetdatum, met de
disclaimer van de bron"*). Een rapport dat de congestietegel afdrukt met alleen
`"gebiedsstand 2026-11-30"` en zonder de disclaimer "U kunt hier geen rechten aan ontlenen"
schendt de enige voorwaarde waarop dat recht rust — en passeert de poort. Netbeheer Nederland
wijst op het ontbreken ervan en de grondslag voor het hele gebruik valt weg, inclusief de
congestietegel in alle reeds geleverde rapportages.

### B6 · HOOG — `subsidies.html` + `data/inhoud/hub/subsidies.json:gewijzigd` — GECONFIRMEERD

§20: *"Gebruik geen verouderde bedragen of deadlines alsof deze actueel zijn."* Op de publieke
pagina staat op 3 december 2026, in de tegenwoordige tijd:

* "Flex-e … het loket sluit **15 oktober 2026** om 17:00" — 49 dagen verstreken;
* "DUMAVA … Loket **open tot 16 oktober 2026** om 17:00" — 48 dagen verstreken, gepresenteerd
  als open;
* "SDE++ Gesloten; **opent** 27 oktober 2026 en sluit 26 november 2026 om 17:00" — beide data
  liggen in het verleden, met "opent" in de toekomende tijd.

Het register draagt geen mechanisme om dit te zien: `gewijzigd: 2026-10-10`, elke claim
`bron_datum: 2026-10-10`, en de velden `geldig_tot`, `verlopen` en `vervalt` bestaan niet.
De actualiteitslaag ziet `rvo_subsidies` als `GEEN_HOUDBAARHEID / ACTIEF / GEVOLG = GEEN`:
54 dagen oud, geen houdbaarheidstermijn geconfigureerd, geen gevolg bij verval. Er is dus geen
poort en geen klok die hierop vuurt.

**Faalscenario.** Een directeur leest op `vibeenergy.nl/subsidies` dat het DUMAVA-loket open is
tot 16 oktober 2026, vraagt op 5 december een aanvraagtraject aan en krijgt te horen dat het
loket zeven weken dicht is. De pagina draagt wel een algemene hedge ("Loketdata en voorwaarden
wijzigen tussentijds") maar presenteert de data zelf als stand van zaken.

### B7 · MIDDEL — `scripts/rapport/cli.mjs:188`, `:223`, `:258` — GECONFIRMEERD

De licentiepoort draait **na** `bewaarMomentopname()`, na `writeFileSync(htmlPad, html)`, na de
JSON en na de PDF-productie. De code verklaart die volgorde expliciet onschuldig: *"De taalpoort
en de licentiepoort draaien hieronder NA het wegschrijven, en voor die twee is dat onschuldig:
zij rapporteren over een document dat mag bestaan."* Voor L2 en L3 is dat onjuist: een L2-bevinding
betekent per definitie dat het document een bron draagt die er niet in **mag** staan. De
lekpoort krijgt de behandeling die de licentiepoort ook hoort te krijgen — `return` met
`GEWEIGERD_LEKPOORT` en "er is niets weggeschreven" (`:210-217`).

**Faalscenario.** Een run met een L2-overtreding eindigt op exitcode 1, maar `uitvoer/…/x.html`,
`x.json`, `x.pdf` en `momentopnamen/dv1-….json` staan dan al op schijf. Wordt de map daarna
gezipt voor oplevering (§79) of door de API uitgeleverd, dan is de verboden bron de deur uit.
De exitcode is een melding, geen grendel.

### B8 · MIDDEL — `scripts/sync/datasetherkomst.mjs:47-50` — GECONFIRMEERD

`DATUMVELDEN` kent `peiljaar` en `periode` maar niet **`peildatum`**. Elk van de 342
gebiedsprofielen draagt `peildatum` (en `bewaard`, een ISO-tijdstempel) en geen van beide wordt
herkend. Gevolg, gemeten: 344 van 419 datasets staan in de lijst "DATASETS ZONDER MEETDATUM —
niemand kan zien of deze nog kloppen", waarvan 342 de gebiedsprofielen zijn, en de CLI adviseert
"een meetdatum aan dit bestand toevoegen" aan bestanden die er een hebben.

**Faalscenario.** §35 vraagt automatische actualisatie. Een scheduler die op de
actualiteitsuitslag afgaat, ziet voor de gebiedsprofielen geen ouderdom en dus ook geen verval:
`GEEN_MEETDATUM` is geen `VEROUDERD`. De 342 profielen worden nooit op grond van hun leeftijd
vernieuwd, en een profiel van maanden oud blijft een rapportage in 719 ms bedienen met getallen
waarvan niemand de ouderdom kan zien. Eén regel in `DATUMVELDEN` is het verschil.

### B9 · MIDDEL — `scripts/rapport/licentiepoort.mjs:174-178` — GECONFIRMEERD

```js
const credit = r?.credit_print || r?.credit;
const kern = credit.split(/\s+[—-]\s+/)[0].trim();
```

`drie_d_bag.credit_print` is `'© 3DBAG door tudelft3d en 3DGI — 3dbag.nl. Gegevens bewerkt door
Vibe Energy.'`, met de code-opmerking erbij dat de 3DBAG-voorwaarden in gedrukte media
"de uitgebreide variant met een verwijzing naar 3dbag.nl" **letterlijk** eisen. De `kern`-logica
kapt precies dat verplichte deel eraf: alleen `'© 3DBAG door tudelft3d en 3DGI'` wordt gevraagd.
Gemeten: A7 — een document met uitsluitend de korte regel — geeft `ok: true`.

Twee bijkomende gaten in dezelfde functie: `if (!credit) continue;` (`:175`) betekent dat een
post met een **lege** creditstring stilzwijgend door L3 heen valt (en `projecten_eigen` en
`ep_online` hebben helemaal geen credit), en de kern wordt gezocht in `documenttekst(html)`, die
alle tags wegstript (`:119-123`). Gemeten: A6 — de credit uitsluitend in een `<script>`-blok en
in een `<div style="display:none">` — geeft `ok: true`. L3 bewijst dus dat de regel in de
**bytes** staat, niet dat een lezer hem ziet.

**Faalscenario.** De PDF gaat naar de drukker met alleen de korte 3DBAG-regel; de
verplichte verwijzing naar 3dbag.nl ontbreekt. L3 is groen, want L3 vraagt die verwijzing niet.
Dit is woord voor woord de klasse fout waarvoor L3 volgens zijn eigen koptekst is gebouwd
(*"een ontbrekende 3DBAG-credit"*).

### B10 · LAAG — `docs/REQUIREMENTS-RONDE3.md:292` en `:308` — GECONFIRMEERD

Twee documenten spreken elkaar tegen over dezelfde dekking.
`REQUIREMENTS-RONDE3.md:308` zegt "**341 van de 342** gebouwd … Alleen Rotterdam ontbreekt" en
`:292` "er liggen nu 341 profielen om te vergelijken". Gemeten: 342 bestanden, `index.json`
`aantal: 342`, `GM0599@2026.json` bestaat met `noemer_panden: 223062`.
`RELEASE-VOORWAARDEN.md:227` en `:284` zijn wél bij: "342 van de 342".
Het getal is hier te **laag** opgeschreven, niet te hoog, maar twee registers die over dezelfde
dekking verschillen is de reden dat er later een verkeerd getal wordt geciteerd.

### B11 · LAAG — `data/bewijs/projecten-geo.json`, `data/geo/bron.json` e.a. — GECONFIRMEERD

Vijf datasets staan op VEROUDERD (54 dagen oud, houdbaarheid 30), en de actualiteitslaag
beschrijft het gevolg zelf: *"het bestand blijft werken en de rapportage blijft GEREED; de
getallen zijn dan oud zonder dat het document dat zegt"*. Dat is een correcte beschrijving en
geen poort: er is geen mechanisme dat een rapportage die op een verouderde dataset rust, dat in
het document laat zeggen. `pdok_locatieserver` en `projecten_eigen` staan op
`GEVOLG = RAPPORT_VALT_OM` respectievelijk `MODULE_LEEG`, en toch komen er rapportages uit met
`status: GEREED`.

---

## Wat ik niet heb kunnen meten

* **De volledige suite (`node scripts/toets.mjs`) en de mutatieproef** — uitdrukkelijk verboden
  in mijn opdracht omdat er meer reviewers tegelijk draaien. Mijn PASS-uitslagen gelden dus
  uitsluitend voor de vier toetsbestanden/mappen die ik hierboven heb genoemd.
* **Een verse rapportage genereren om B7 uitvoerend te bewijzen.** `scripts/rapport/cli.mjs`
  schrijft naar `uitvoer/` in de repo en vraagt netwerk (PDOK, 3DBAG, PVGIS). Read-only-regel
  en het verbod op externe verzoeken sluiten dat uit. B7 is daarom vastgesteld op de
  controleflow (regelnummers 188/223/258 met `return`-punt op 210), niet op een draai.
* **Of B1 ook in de aanvraag-API en de scheduler-uitgifte zit.** Ik heb `scripts/rapport/cli.mjs`
  en de zestien gecommitte voorbeeldrapportages gemeten; `aanvraag/` en de API-route heb ik niet
  doorlopen omdat ze buiten mijn gebied vallen. Dat B1 daar óók speelt is een VERMOEDEN: de
  module is dezelfde.
* **`.sync/`** — niet aangeraakt, zoals opgedragen. Mijn actualiteitsmeting draait dus op de
  gecommitte bestanden in `data/`, niet op de werkkopie.
* **De juridische houdbaarheid van de rechtsposities zelf** (bijvoorbeeld of de eigen redenering
  onder `rvo_subsidies` en `capaciteitskaart` standhoudt). Dat is geen meting die ik kan doen;
  ik heb uitsluitend getoetst of de vastgelegde positie ook wordt afgedwongen.
* **`docs/strategisch-dossier/requirements.mjs`** — ongecommit gewijzigd in de werkboom door een
  andere sessie. Ik heb het niet als bewijs gebruikt en de inhoud niet beoordeeld.
* **Of de 12 rapportages met de transportvormentabel ook daadwerkelijk aan klanten zijn
  verstuurd.** Ik heb vastgesteld dat ze als opleverartefact in `uitvoer/voorbeelden-ronde3/`
  staan, inclusief PDF. Verzending is buiten mijn blik.

---

## Eindoordeel

De datalaag is op twee punten aantoonbaar sterker dan het gemiddelde van dit soort werk: de 342
gebiedsprofielen zijn volledig, dragen alle een echte noemer en maken per veld onderscheid
tussen geteld, vervallen-met-reden en niet-leesbaar — geen enkel ontbrekend veld leest als 0, en
een onmeetbare congestie wordt nergens stil "ruimte" (gemeten over alle 342 profielen en over
zes vormen van een lege congestie-uitkomst). Ook de portefeuillesommen zijn goed gedaan: onder
50 % dekking wordt een som geweigerd met precies de juiste reden, en boven die grens staat
"opgeteld over n van de m panden" ernaast. Maar het centrale mechanisme waar deze review om
draait — het drierechtenmodel — houdt niet. Het is opgezet als een poort en werkt als een poort
zolang een bron op de verwachte plek staat, en het valt **open** zodra dat niet zo is: een
ontbrekend of leeg `bron`-veld, een waarde in een kpi-tegel, een tabelrij, een case, een stap
zonder getal, of een `m.bronnen` die leeg uitkomt. Dat laatste is geen hypothese: in twaalf van
de zestien opgeleverde rapportages draagt de module `infrastructuur` een gevulde tabel met
productuitspraken van netbeheerders, is `m.bronnen` leeg door twee veldnamen die in het register
niet bestaan, ziet de poort nul bronnen, noemt het document de bron nergens, en is voor die bron
nooit een gebruiksrecht vastgesteld. Daar komt bij dat de `voorwaarde` — de helft van het model
die de opdracht met naam noemt — in het klantpad dood geconfigureerd is, dat de poort pas vuurt
nadat HTML, JSON, PDF en momentopname al op schijf staan, en dat twee documenten met
tegengestelde congestie-inhoud hetzelfde rapportnummer krijgen terwijl het document letterlijk
belooft dat dat nummer reproductie garandeert — met overschrijving van de momentopname als
direct gevolg. De Authority-kant van ditzelfde model doet het wél goed en valt dicht op een
onbekende bron; dat maakt de klantkant geen ontwerpkeuze maar een gat.

EINDOORDEEL DATA INTELLIGENCE = BEVINDINGEN (11)
