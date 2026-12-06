# Eindrapport — §81

**Alles in dit document is op 3 december 2026 gemeten.** Waar iets niet is
gemeten, staat dat er met de reden. §81 vraagt uitdrukkelijk: *"Maak expliciet
onderscheid tussen werkelijk gemeten resultaten en verwachtingen."* Er staat in
dit document daarom **geen enkele verwachting** — alleen metingen en expliciet
benoemde leemten.

---

## 1 · SHA's, branches en commits

| wat | waarde |
|---|---|
| **Base SHA** | `ef2c514` — de stand waarop deze ronde begon |
| **Final SHA** | zie `00-OPLEVERING.md` in de ZIP — die draagt de commit waaruit het pakket werkelijk is gebouwd |
| branch | `impl/fase1-rapportengine-20261129` (de bestaande ontwikkelbranch, §58) |
| commits deze ronde | 10 |
| werkboomstatus | **schoon**, voor én na het bouwen van het pakket |
| gepusht | **NEE** |
| gedeployed | **NEE** |

De commits, in volgorde:

```
f05bf30  Final Completion: de keten ontsloten, drie releasepoorten, vier Authority-producten
9c8fc56  Final Completion ronde 2: de attributieketen sluit, Rotterdam is gebouwd, acht §63-klassen erbij
2baff2e  Geheimenscan: het PEM-patroon meet een VORM en niet een woord
a922ef1  Pakketcontrole: ook hier meet het PEM-patroon een vorm, en drie bronhouderpostbussen mogen mee
c6f07fd  Eindoplevering: de ZIP gaat naar het bureaublad, waar pakket.mjs hem al schreef
bb73629  Eindrapport §81, en de secretaudit gesplitst zodat de mutatieproef weer kan draaien
f7c8bb7  Zes overlevende mutaties: twee verkeerd geankerd, vier echte gaten in de toetsen
3765720  De bundel die niet was geregistreerd, en een toets die een script importeerde
c513122  V8 weerlegd: de apex weigert geen echte browsers — de meting was stuk
4f36797  Twaalf onafhankelijke reviews (§66) en de eerste zes kritieke reparaties
```

> **De ZIP is twee keer gebouwd.** De eerste keer uit `c6f07fd`, en dat pakket
> droeg een mutatieuitslag van 35/35 over de oude set. Toen de nieuwe
> §63-mutaties erbij kwamen, gaf de proef eerst FAIL — en dat moest eerst
> worden opgelost. Het definitieve pakket komt uit de laatste commit; welke dat
> is, staat in `00-OPLEVERING.md` in de ZIP zelf. §80 eist precies dat: de
> oplevering komt uitsluitend uit de definitieve gecontroleerde commit.

> **Er is géén releasebranch aangemaakt.** `scripts/release/releasebranch.mjs`
> controleert wat erop zou komen te staan (9/9 GOED) en drukt het commando af
> dat de directie zelf kan geven. Een script dat op eigen initiatief
> `git switch -c` draait, verplaatst HEAD onder een andere sessie vandaan — er
> werken tientallen werkbomen van deze repository op deze machine.

---

## 2 · Build, typecheck en tests

| wat | uitkomst |
|---|---|
| **buildstatus** | **n.v.t. — er is geen buildstap.** De repositorywortel IS de webroot (railpack `staticfile` → Caddy); `railpack.json` bepaalt met zijn exclude-lijst wat er wordt uitgeleverd. Gemeten: 865 publieke en 1.220 interne bestanden. |
| **typecheckstatus** | **n.v.t. — er is geen typecheck.** Geen TypeScript, geen `tsconfig.json`, en `package.json` draagt alleen `test`, `test:serieel` en `test:lijst`. Wat ervoor in de plaats staat: `scripts/qa/statisch.mjs`, vijf controles in Node — syntaxis, gebroken invoerpaden, dubbele exports, lagen zonder afnemer, en publieke wortelbestanden zonder verwijzing. |
| **teststatus** | **`node scripts/toets.mjs` is de enige bron; het getal hiernaast is een momentopname.** Laatste eigen meting, 6 december 2026: 7782 toetsen in 1567 suites — 7777 geslaagd, 0 gefaald, 5 overgeslagen. Elke nieuwe toets maakt dit cijfer achterhaald; dat is normaal en geen fout. |

> **Dit getal is een gedateerde momentopname en geen vaste eigenschap van dit
> rapport.** Het stond hier tot 6 december 2026 op 3.676 toetsen in 656 suites
> met 2 overgeslagen, en dat was verouderd: de suite is sindsdien ruim
> verdubbeld. Er is nu één bron — `node scripts/toets.mjs` — en
> `node docs/strategisch-dossier/directiesamenvatting-poort.mjs --volledig`
> legt elk testaantal in dit dossier tegen die bron. Zonder `--volledig` blijft
> de testbron NIET GEMETEN; de poort zegt dat dan ook, in plaats van te zwijgen.

**De vijf overgeslagen toetsen zijn twee verschillende dingen, en dat verschil
hoort hier te staan.** Twee zijn de mutatieproeven hieronder: een besluit. De
andere drie slaan over omdat `uitvoer/voorbeelden-ronde3` in deze werkboom niet
bestaat; zij melden zelf met welk commando die map wordt gemaakt
(`node scripts/rapport/cli.mjs --voorbeelden --map uitvoer/voorbeelden-ronde3`).
Dat is een ontbrekende invoer en geen gebrek in de toets — maar het is ook geen
PASS, en een getal dat beide soorten optelt leest als één besluit.

De twee overgeslagen mutatieproeven zijn een **besluit** en geen gat: de twee
mutatieproeven in `scripts/release/test/releasepoorten.test.mjs` planten met
opzet een overtreding in een **gevolgd** bestand. In een parallelle suite laat
dat gelijktijdige toetsen falen — dat is één keer gebeurd en het maakte een hele
suiterun onbetrouwbaar. Zij draaien nu alleen met `VIBE_MUTATIE_IN_BOOM=1`, in
een eigen seriële meting van de opleverronde, en die meting staat op **PASS**.

---

## 3 · Mutatieacceptatie (§63)

**Gemeten in een geïsoleerde wegwerpkopie: 43 van de 43 mutaties DOOD.**

| groep | uitkomst |
|---|---|
| kritiek | **33/33 — 100 %** |
| belangrijk | **10/10 — 100 %** |
| totaal | **43/43 — 100 %** |
| eindoordeel | **PASS** |

> **Er is sindsdien een mutatie bijgekomen: 44.** `M63-09` draait de reparatie
> van de GRIJS-bevinding terug (zie §3b) en is apart nagemeten als GEVANGEN,
> samen met `M63-01` en `M63-02`, die door die reparatie moesten worden
> herankerd. De volle ronde van 44 is **NIET** opnieuw gedraaid na de laatste
> commit — die kost ruim een half uur — dus de tabel hierboven blijft staan als
> wat zij is: de laatste VOLLEDIGE meting, over 43 mutaties. De drie
> capaciteitsmutaties zijn individueel gemeten in een wegwerpkopie met de
> werkboomversie van elk gewijzigd bestand erin, met een groene basislijn
> (303/303) vooraf.

### Zes van de acht nieuwe mutaties OVERLEEFDEN eerst, en dat is het verhaal

De eerste volle ronde met de acht nieuwe §63-mutaties gaf **kritiek 27/33 —
FAIL**. Zes overleefden. Dat onderscheid moest per geval worden uitgezocht,
want een overlever stuurt de aandacht naar de toetsen — en in vier van de zes
gevallen zat de oorzaak elders:

| mutatie | wat er werkelijk aan de hand was |
|---|---|
| `M63-01` | een **no-op**: een tweede `beperkt_teruglevering` vóór de originele, en in een objectliteral wint de laatste sleutel |
| `M63-04` | **verkeerd geankerd**: het schakelde de controle op een onbekende standnaam uit, niet de overgangsvoorwaarde |
| `M63-01`, `M63-02` | ná de reparatie alsnog: de nieuwe toets was **nooit als bundel geregistreerd** |
| `M63-06`, `M63-07` | de geregistreerde bundels **lezen de gemuteerde code niet** |

En **vier waren echte gaten in de toetsdekking**, alle vier gedicht met een
toets die de mutatie aantoonbaar vangt:

- **`machineleesbareStand()` werd door geen enkele toets met een echte invoer
  aangeroepen** — en dat is de functie die §13 afdwingt. Nieuw: 14 toetsen met
  een **asymmetrische** invoer, want een samenvoeging valt alleen op als afname
  en teruglevering verschillen. Plus de grens van §11: er komt geen kW uit en
  geen uitspraak over één aansluiting.
- **De grendel uit de mountregel van `dev-server.mjs` halen bleef groen**, omdat
  de toetsen hun eigen express-app bouwen en de servers nooit lezen. Nieuw: een
  haak die van BEIDE servers de mountregel leest.
- **`herkomst_url` schrappen bleef groen** in de bundels die ik had
  geregistreerd; de toets die het werkelijk nameet is de nieuwe attributietoets.
- **De detectieproef kon niet worden weerlegd.** De enige haak erop las `d.ok`,
  en een mutatie die `ok: true` vastzette bleef groen. Dat is dezelfde fout die
  §44 bij een scan verbiedt. `detectieproef()` neemt nu een patroonlijst, en
  vier toetsen eisen dat zij faalt op een gebroken, een ontbrekend en een leeg
  patroon — en dat `ok` is **afgeleid** uit de uitkomsten en niet gezet.

**Drie nieuwe haken in het harnas** voorkomen de registratiefout: elk bundelpad
moet bestaan, elk mutatieanker moet **precies één keer** voorkomen (nul treffers
leest als overlever, twee verandert een andere plek dan bedoeld), en elke
ongedekte klasse moet een reden van betekenis dragen.

> **En de eerste versie van die eerste haak deed meteen iets wat zij niet
> mocht.** Hij las de bundeltabel met `import('../mutatieproef.mjs')` in de
> veronderstelling dat een script zou weigeren te laden. Het laadde, en startte
> een volledige ronde van 43 mutaties **vanuit een toets**. De tabel wordt nu
> uit de bron gelezen, als tekst.

Twee mutaties staan met reden op **overgeslagen** en §63 eist dat zij
afzonderlijk worden genoemd:

- **K23** — *een INTERNE prijs komt in een publieke uitkomst terecht*
- **B01** — *een verboden gevolgtrekking komt in een klantdocument*

Beide noemen een **export** om, en dat breekt de import van elke module die hem
gebruikt: de bundel wordt rood omdat het bestand niet meer laadt, niet omdat de
regel is gedekt. Hun invarianten zijn overgenomen door Q01, Q02 en Q03, die
dezelfde poorten BINNEN de functie uitzetten — en alle drie zijn gevangen.

### De achttien klassen van §63

De bestaande set dekte er **drie**: licentiepoorten, financiële berekeningen en
dashboardautorisatie. Deze ronde zijn er **acht** bijgekomen in
`scripts/qa/mutatie-klassen-63.mjs`, elk met een nagemeten anker en een
nagemeten toetsbundel:

| klasse | mutatie |
|---|---|
| afname en teruglevering | de twee richtingen tot één stand samenvoegen |
| netvlakken | de twee netvlakken onder één sleutel platten |
| rapportageniveaus | de niveaupoort van de businesscase uitzetten |
| rapportageniveaus | elke gesprekovergang toestaan |
| opportunity-classificatie | vier van de zes assen niet tellen |
| dashboardautorisatie | de niveauroutes zonder sleutelgrendel mounten |
| attributie / CRM-identificatie | `herkomst_url` en `campagne` schrappen |
| secrets | de detectieproef altijd laten slagen |
| CTA-nulmeting | de onveranderlijkheid van de nulmeting uitzetten |
| conversie-integratie | de droogloopmelding van de terugdraai weghalen |

**Dertien van de achttien klassen zijn gedekt. De vijf die dat niet zijn, staan
in de code met per klasse de reden**, en de mutatieproef drukt ze zelf af —
want een telling zonder noemer is precies het soort cijfer waar dit project
zich van onderscheidt. De telling staat nergens als getal: `mutatieproef.mjs`
rekent `18 - KLASSEN_63_ONGEDEKT.length` uit de lijst zelf.

CTA-nulmeting en conversie-integratie zijn op 4 december 2026 ERBIJ GEKOMEN.
Hun grond was dat er gelijktijdig in de SEO-laag werd gewerkt — een
planningsgrond, geen technische. Beide mutanten zijn in een eigen werkboom
geplaatst, op hun bundel gedraaid en gedood: de CTA-mutant maakt 5 van de 12
toetsen in `scripts/seo/test/cta-nulmeting.test.mjs` rood, de
conversie-mutant 1 van de 10 in
`scripts/seo/test/integratie-duurzaamheid.test.mjs`.

Van de vijf die overblijven: één (zoekintentie) ligt in dezelfde SEO-laag maar
wacht op een nagemeten bundel; twee (scheduler, dependency graph) hebben hun
eigen mutantcontrole in `scripts/sync/` maar buiten deze centrale set; en twee
(geografische koppelingen, publicatiepoorten) vragen eerst een nagemeten
bundel respectievelijk een aanpassing van de kopieerstap van het harnas.

---

## 3a · De Mandatory Completion Order — wat er sinds de tussenstand is gedaan

**Status van deze paragraaf:** gemeten op 3 en 4 december 2026. De tussenstand
waarop de directie deze opdracht gaf, was `26a447c`.

### De bewijsketen is de hele opgave geweest

Vier eisen van de order bepalen alles wat hier staat, en zij lijken op elkaar
maar zijn verschillend:

| de eis | wat zij uitsluit |
|---|---|
| §4 · een bevinding sluit pas als de fout *aantoonbaar niet meer reproduceerbaar* is | een beschrijving van een toekomstige reparatie |
| §4 · een regressietoets moet *vóór de reparatie aantoonbaar falen* | een extra toets die het defect niet kan detecteren |
| §5 · geen status omhoog *zonder aantoonbaar bewijs* | een gunstiger woord in een bewijsveld |
| §24 · een groene poort moet *aantoonbaar rood worden* bij het defect | een poort die altijd groen is |

Elke reparatie hieronder draagt daarom twee ruwe uitslagen: rood op de oude
code, groen op de nieuwe.

### De cijfers

| | |
|---|---|
| reviewbevindingen afgehandeld (§4) | **44** — 34 opgelost, 9 deels, 1 extern |
| gatenclusters uit de scopeanalyse | 303 ruw → **289** na ontdubbelen op betekenis |
| zelfstandig uitvoerbaar | 256, na de §26-herclassificatie **262** |
| clusters afgemaakt in ronde 1 en 2 | **118** |
| werkelijk extern geblokkeerd (§26) | **21** van de 33 — 6 half, 6 geen gat |
| suite | **4151 → 5736** toetsen, 1103 suites |

### Drie dingen die deze ronde heeft blootgelegd

**1 · Drie requirements waren nooit gemeten.** PROD-01, ACC-07 en OPL-04
noemden alle drie `matrix.test.mjs` als hun toets — het bestand dat de
STRUCTUUR van het register meet en hen nergens noemt. Alle drie stonden op
LOKAAL_OPERATIONEEL. Hun toetsverwijzing was decoratief, en de matrixcontrole
keek alleen of het pad bestond. Dat is §24 in zijn zuiverste vorm: een
requirement dat naar de toets van het register wijst, laat het register
zichzelf goedkeuren.

De meting is gebouwd in plaats van de status verlaagd, en zij bracht twee echte
documentgaten aan het licht: het releaseplan noemde het woord *gradatie* nul
keer terwijl het bewijsveld de gradatie per fase claimde, en het
acceptatiedocument noemde een andere derde beperkende voorwaarde dan het
register — het ontbrekende CRM-schrijfrecht stond alleen in het register.

**2 · Mijn eigen indeling kostte 171 clusters een ronde.** In ronde 1 strandden
171 van de 189 niet-gedane clusters op "buiten eigendom": ik had op
requirement*familie* gegroepeerd, maar de bestanden die een cluster nodig heeft
liggen vaak in het gebied van een andere familie. §26 is daar expliciet over —
een ontbrekende lokale implementatie is geen blokkade. Opnieuw ingedeeld op
bestand leverde ronde 2 nog 50 clusters op.

**3 · Zes clusters bleken al gerepareerd.** Het gatenregister is gebouwd vóór
de §4-reparaties landden, dus zes clusters kwamen terug als AL_AANWEZIG. Dat is
geen verspilde moeite: het is zes keer onafhankelijk bevestigd dat een
reparatie werkelijk is doorgevoerd, door een agent die er niet van wist.

### Wat de integratie elke keer kostte

Elk pakket was in zijn eigen worktree groen; samengevoegd faalden er zeven
(ronde 1) en vier (ronde 2). Geen enkele is opgelost door een verwachting te
verlagen. Twee oorzaken kwamen herhaald terug, en zij zijn leerzamer dan de
losse naden:

**Een toets die zijn OMGEVING vastpint in plaats van een koppeling.** Vier keer.
`.sync/` is genegeerd, dus een verse worktree heeft **geen**
capaciteitsvoorraad. Een agent mat daar correct "geen te weren gegeven"; in de
hoofdwerkboom staat die voorraad wél en zijn er twee. Beide toetsen meten nu de
koppeling — zonder voorraad leeg, met voorraad precies de twee niet-publieke
kenmerken — en dat is scherper dan de oude pin: het bewijst dat de weigering
*werkt* in plaats van dat er niets te weigeren was.

**Een stopwatch als eis.** Twee keer, en de tweede keer omdat ik de eis had
aangepast en de toets die hetzelfde beweerde had laten staan. De begrensde
opruimronde moest een kleiner gat in de gebeurtenislus geven dan de
onbegrensde; gemeten direct na tien gelijktijdige agents gaf zij 261 ms tegen
234 ms. Eén scheduling-hik maakt één stopwatchwaarde groter dan een hele ronde
op een rustige machine. Beide meten nu het mechanisme — minder ingangen
bekeken, onder de eigen grens — en de tijden blijven als bewijsmateriaal staan.

### Een poort die voor het eerst echt iets ving

De API-bouwpoort, twee dagen eerder gebouwd met de grond *"zodat een nieuwe
import die buiten de lijst valt, opvalt voordat een herbouw omvalt"*, viel om
op twee nieuw gelezen datapaden. Nagemeten binnen de importsluiting van
`api/server.js` (85 modules): beide worden écht in code gelezen. Het contract
is uitgebreid en de poort niet verzwakt.

---

## 3a-bis · §15 tot §18 — de vier rondes van de Mandatory Completion Order

**Status van deze paragraaf:** gemeten op 4 december 2026, na het samenvoegen van
ronde 3.

### §7 · De eenentwintig opnieuw gemeten, buiten hun bewijsveld om

De order verbiedt een hermeting uit het bewijsveld, en met reden: dat veld is
proza dat ik zelf heb getypt. Een requirement dat zijn eigen bewijs levert, meet
zichzelf.

Gemeten is daarom iets wat niet in het register staat: **raakt de toets die een
requirement noemt de implementatie die datzelfde requirement noemt?** Uitslag
21 van 21 gekoppeld, en de 19 genoemde toetsbestanden samen 456 van 458 groen
met 2 skipped.

De eerste uitslag van dat meetscript was zelf fout, en op de vorm die deze
sessie elf keer de oorzaak was. `requirements.mjs` bevat álle implementatiepaden
als gegeven, dus kreeg elke toets die het register importeert via de tekstroute
een treffer op elk willekeurig pad: `matrix.test.mjs` "raakte" `kostenmodel.mjs`,
een module waar zij niets mee doet. Het register keurde zijn eigen verwijzingen
goed. De tekstroute slaat de registerbestanden nu over; de importroute loopt er
nog wel over, want dát het register wordt geïmporteerd is een echt feit.

Negen geplante fouten bewijzen dat de meting rood wordt, met twee
spiegelgevallen tegen te streng zijn.

### §16 · De 397 pagina's opnieuw gegenereerd, en een poort per pagina

De gecommitte HTML liep ruim achter op de generator: 8.696 regels erbij, 5.363
eraf over 398 bestanden. De verbeteringen uit de reviewrondes zaten in de
generator en waren nooit uitgerold.

Daaronder zat de reparatie van de GEO-review van 3 december, en die is het
vermelden waard: op **326 van de 337** gemeentepagina's stond `areaServed` op die
gemeente, terwijl de zichtbare tekst op diezelfde pagina zegt dat Vibe daar nog
geen project heeft opgeleverd. Gestructureerde data die de pagina tegenspreekt is
het ergste soort — een generatief zoeksysteem antwoordt dan "Vibe levert in
Stadskanaal" op een pagina die dat ontkent.

**De §16-poort** meet dertien aspecten PER PAGINA in vier gradaties. Dat is de
andere as dan `audit.mjs`, die per onderwerp over de hele site meet; een pagina
met twaalf goede aspecten en één fout aspect is nu als geheel zichtbaar in plaats
van als een regel in poort 4 en een regel in poort 7.

| | |
|---|---|
| gemeentepagina's | **337** — 326 zonder eigen project, 11 met |
| PUBLICATIEKLAAR | **337** |
| GEBLOKKEERD | **0** |
| toetsen op de poort | 33, waarvan dertien geplante defecten |

De poort publiceert niets, en dat staat niet alleen in haar kop: een toets leest
de CODE en weigert elke schrijfactie. Een poort die zijn eigen oordeel mag
doorvoeren, is geen poort.

**Drie van de dertien aspecten zaten in de eerste versie fout, en alle drie gaven
een VALSE bevinding.** `areaserved` vroeg precies de claim terug die de GEO-review
als ongegrond had geschrapt — een checklijstpunt letterlijk toepassen vroeg de
onwaarheid terug. `metadata` leidde de gemeentenaam uit de slug af, dus "Aa En
Hunze" tegen "Aa en Hunze": 56 pagina's rood, alle meerwoordig. En
`licentiepoort` vergeleek het DOMEIN van de bron, terwijl een register het
API-endpoint vastlegt en een pagina de mensleesbare vindplaats aanhaalt — twee
domeinen, één bron, 337 van 337 rood.

En toen vond die poort een echt gat: `data/bewijs/bedrijventerreinen.json` noemde
de IBIS-licentie in proza maar niet het kenmerk dat de pagina's aanhalen. Het
kenmerk stond hardgecodeerd in de generator. Nu staat het in het register en
leest de generator het daar.

### §17 · De bestaande pagina's heraccepteerd

De CTA-nulmeting is **ongemoeid** gebleven — die mag alleen veranderen wanneer er
pagina's bij komen, en dat gebeurde niet. De classificatie meldde 393 pagina's
VERANDERD en **0 HERGECLASSIFICEERD**: de vingerafdrukken liepen achter, de
betekenis is niet verschoven.

Twee dingen gingen hier mis en beide waren de moeite:

**Ik draaide de generator los in plaats van de keten** en sloeg daarmee drie
stappen over: `herstel-bestaand`, de conversie-integratie en de tweede
classificatie. Poort 19 werd rood met 16 blokkerende bevindingen. Dat is geen
regressie maar precies waarvoor die poort op 30 november is gebouwd — zijn eigen
kop zegt: *"Eén ketenrun zonder integratiestap haalde 393 aangesloten knoppen
weg, gaf exit 0 en meldde er niets over. Dit is de poort die dat wel meldt."* Hij
meldde het, op mij.

**De integratiepas kende zijn eigen bestemming niet** als aansluitbare herkomst.
De generator levert sinds de ronde zelf een knop naar `/aanvraag`; dat pad stond
niet in zijn eigen tabel, dus zette de pas 349 regiopagina's op "bewuste
uitzondering". Pagina's met `data-conversie` liepen van 395 terug naar 46, en op
Assen ging de knop van acht parameters naar twee — `type`, `gebied`, `intentie`,
`paginatype`, `product` en `rapportagetype` vielen weg, en daarmee de attributie
van die lead. **Een pas die een bestemming schrijft, moet die bestemming ook als
herkomst kunnen lezen.**

### §18 · De commerciële keten per oplossing

§67 stelt acht vragen over de gebruikersreis. `demonstratie.mjs` beantwoordt ze
voor vier klanttypen over de draaiende opstelling; de §18-poort doet het voor
**elke oplossingspagina uit de classificatie**, want een keten die voor vier
klanttypen rond komt, kan op één van die ingangen nog stuk zijn. Het aantal komt
uit `data/seo/paginaclassificatie.json` en staat niet in de poort: op
5 december 2026 zijn dat **twaalf** pagina's, en niet langer negen.

**Waarom twaalf.** §13 van de Final Activation-opdracht stelde vast dat de
acceptatiepoort negen geaccepteerde oplossingen meldde terwijl het
gebruikersreizenrapport voor Klimaat, Solar carports en Vastgoedportefeuilles
geen zelfstandige ingang vond. Dat verschil is eerst gemeten en daarna gebouwd:
`/klimaat-en-koeling` (ems-verkenning), `/solar-carports` (zonpotentieel) en
`/vastgoedportefeuille` (portefeuillescan, `type=corporatiebezit`).

| stand | aantal | wat het betekent |
|---|---|---|
| DEFECT | **0** | een schakel die er hoort te zijn en er niet is — blokkeert |
| DEKKINGSGAT | **0** | de ingang is nooit end-to-end doorlopen — blokkeert niet |
| BEWUSTE UITZONDERING | **0** | een vastgelegd directiebesluit |
| volledig op alle acht | **12** | alle oplossingspagina's |

Die drie standen zijn met opzet gescheiden. Een dekkingsgat laten blokkeren zou
de uitgifte ophouden tot de demonstratie evenveel klanttypen heeft als er
ingangen zijn, en dat is een besluit over de demonstratie en niet over de code.

**De §18-bevinding die hier open stond, is gesloten en op twee manieren.** Zij
was: van de distincte rapportagetypen over de negen ingangen was er één gedekt
(`netcongestieanalyse`, via het klanttype ondernemer), en de andere zes waren
nooit end-to-end doorlopen. (1) `scripts/qa/negen-ingangen.mjs` doorloopt sinds
deze ronde ALLE ingangen over de draaiende opstelling en schrijft zijn ledger,
die de §18-poort leest; uitslag 5 december 2026: **10 van de 12** tot en met de
offertevoorbereiding, **2** gestopt met een vastgelegde reden en **0** gestrand.
(2) De vier Calendly-pagina's — `/energy-hubs`, `/microgrids`,
`/systeem-laadpalen`, `/vibe-control` — dragen naast de afspraakknop een
NEVENROUTE naar `/aanvraag` met de volledige context, zodat hun reis werkelijk
bestaat. De afspraakknop is onaangeroerd en draagt nog steeds geen
herkomstparameter; dat staat per ingang in de uitvoer van het harnas als
bevinding `HERKOMST_NIET_DOOR_DE_PAGINA`, **en niet op groen**.

**De twee die stoppen, met de reden erbij.** `/energy-hubs` komt op niveau 2 en
niet op 3: bij entiteit `gebied` draait de dakmodule niet, en
`NIVEAUVEREISTEN[3]` vraagt die. `/vastgoedportefeuille` komt op niveau 1,
omdat de eerste rapportage daar geen document is maar een vraag — "een
rapportage over corporatiebezit vraagt een objectlijst" — met in hetzelfde
antwoord een ondertekende aanleverroute die wél werkt (gemeten: HTTP 201,
6.102 bytes, 97 regels) en een CRM-lead met zes assen en de herkomst van de
pagina. Wat daar ontbreekt is de publieke aanvraagroute voor die lijst, met drie
gemeten vindplaatsen: de publieke JSON-grens van 8 kb, `valideer()` in
`api/rapport/aanvraag.js` dat `portefeuille_csv` niet overneemt, en het
ontbrekende bestandsveld in `aanvraag/aanvraag.js`.

Deze poort vergiste zich drie keer tijdens het bouwen, en alle drie de keren met
een valse bevinding. Zij vroeg of het *rapportagetype* een businesscase kon
dragen — maar niveau 2 vraagt klantdata en een offerte vraagt twee menselijke
goedkeuringen; ik vroeg de pagina iets wat alleen de draaiende keten weet. De
drie registersleutels waarop ik dat baseerde had ik **verzonnen**. En zij noemde
een directiebesluit een defect. Een poort die dat doet, is net zo onbruikbaar als
een poort die een defect verzwijgt.

### §15 · De mutatieronde — 46 van 46

| groep | gevangen | |
|---|---|---|
| kritiek | **36 / 36** | 100 % |
| belangrijk | **10 / 10** | 100 % |
| totaal | **46 / 46** | 100 % |

§15 vraagt 100 % op kritiek en ten minste 90 % overall. Beide gehaald, en er is
**geen enkele overlever**.

De sprong van 43/46 naar 46/46 komt niet doordat er toetsen bij kwamen, maar
doordat drie mutaties eindelijk LANDDEN — zie hieronder.

**Twee mutaties draaiden niet mee, en "overgeslagen" was daarvoor de verkeerde
categorie.** K23 en B01 hernoemen een geëxporteerde functie; dat breekt de import
van elke afnemer, de bundel faalt op een modulefout en niet op het defect, en de
mutatie leest als gevangen terwijl het beschreven gedrag zich nooit heeft
voorgedaan. Dat is NIET UITVOERBAAR. En zij zijn EQUIVALENT aan mutaties die wél
zijn gedraaid: K23 aan Q02, B01 aan Q01, beide gevangen. Een equivalente mutatie
herschrijven tot een derde variant van hetzelfde levert geen dekking op; haar als
equivalent melden wel. Er staat nu een controle op dat een equivalentie niet mag
wijzen naar een mutatie die buiten de ronde viel — een equivalentie naar iets wat
niet is gemeten, is geen dekking.

De eerste ronde gaf **43 gevangen (93 %)**, kritiek 34 van 36, en **3 ONGELDIG**:
hun doeltekst bestond niet meer.

Die drie zijn geen overlevers, en als overlever tellen zou erger zijn dan niets
meten: dan leest een VERHUIZING als een gat in de toetsen. Alle drie zijn
herschreven tegen de huidige code, met dezelfde eigenschap:

| | wat er was gebeurd |
|---|---|
| K09 | de tempogrens verhuisde naar `omgeving.js::grensUitOmgeving()` en draagt daar nu ook een plafond |
| K10 | de toelatingslijst van negen feitnamen in `dataversie()` is wéggehaald — dát was de reparatie die K10 beschreef |
| B04 | `if (!body.leadId)` was een waarheidstoets (bevinding B-10: `leadId` 0 viel weg als afwezig) en is een vormtoets geworden |

En de wegwerpkopie van de proef nam geen HTML mee, terwijl twee §63-klassen op
SEO-bundels leunen die de gegenereerde pagina's lezen. De proef weigerde daardoor
te draaien met *"de suite is al rood voordat er iets gemuteerd is"* — een juiste
weigering op een oorzaak die in de kopie zat, niet in de code.

### §5 · Waarom elk gedeeltelijk requirement gedeeltelijk is

§5 vraagt de gedeeltelijke requirements af te maken en te onderscheiden tussen
zes redenen. Zonder dat onderscheid leest "21 gedeeltelijk" als één hoop werk.

**Twee requirements gingen omhoog, en in beide gevallen omdat hun bewijsveld
achterliep op hun eigen reparatie:**

| | wat het bewijsveld zei | wat er gemeten is |
|---|---|---|
| NET-01 | *"Opvolging en SEO nog niet"* | alle drie de afnemers lezen de laag; vijf acceptatievelden 39/39 |
| GEO-01 | *"een monitoringsplan bestaat niet"* | het plan geeft CONTROLE = PASS met afdruk `2293eba283691518` |

Beide zijn nu met een eigen TOETS vastgelegd en niet met een zin. Dat is de les
van §7: een bewering in een bewijsveld is geen status.

Bij NET-01 maakte dat verschil op een onverwachte plek. `grep` gaf vier treffers
op "transportvorm" in `pseo/pagina.mjs`; precies één stond in CODE, en dat was
een URL in een toetsfixture. De echte SEO-koppeling zit in `entiteiten.mjs`. Wie
op het woord was afgegaan, had de verkeerde module als bewijs genoemd — en die
spiegel staat nu als eigen geval in de toets.

**De stand na die twee:**

| | |
|---|---|
| gedeeltelijk | **20**, alle 20 geclassificeerd |
| zelf uitvoerbaar | **15** |
| buiten eigen bereik | **5** — directie of de houder van een bron |
| grond in deze sessie nagemeten | **6** |
| grond uit het bewijsveld van het register | **14** |

Dat laatste onderscheid staat per requirement in het veld
`gemeten_in_deze_sessie`, en het staat er omdat een bewijsveld kan verouderen —
twee keer op één dag bewezen. Een classificatie die daarop rust, erft die
veroudering, en dan hoort de lezer te weten dat dat de bron is. Een grond die
niet is nagemeten mag geen meetverwijzing dragen; daar staat een eigen toets op.

Er is een **zevende reden** toegevoegd, ONTWERPBESLUIT, want de zes van §5 dekken
CAP-01 niet: dat wacht op de keuze of de gebruiksrechten per toepassing
gescheiden moeten worden, en de implementatie hangt van die keuze af. Hem onder
"ontbrekende implementatie" schuiven zou de lezer laten denken dat er code te
schrijven is.

**En daaronder zat een echte bevinding.** De toets op die classificatie werd
eerst rood op zijn eigen bewijsmateriaal: de grond van SUB-01 bevat de tekst
"nul writeFileSync" — als bewijs dát de audit niets wegschrijft — en de controle
las dat als een schrijfactie. Nagemeten waarom: de docstring van
`zonderCommentaar()` beloofde *"Commentaar en tekenreeksen eruit; een naam in een
string is geen code"* en haalde alleen commentaar weg. **Zesenveertig bestanden
gebruiken die functie**, achtentwintig importeren haar daar. De belofte is
hersteld en er staat nu `zonderTekenreeksen()` naast; het gedrag van de oude
functie is met opzet niet veranderd, want strenger maken zou achtentwintig
poorten in één keer anders laten meten.

### §19 · De releaseëenheid, met de CTA-grendel

V1 is blokkerend om één getal: **395 van de 448 pagina's** dragen een knop naar
`/aanvraag`, en die route gaf op productie 404. Er was geen grendel die een
uitrol zonder die map tegenhield.

Die is er nu, en hij meet vier dingen: welke bestemmingen de knoppen aanwijzen,
of die in de eenheid worden meegeleverd, of zij werkelijk een bestand hebben, en
of de uitsluitlijst van de host ze niet alsnog wegfiltert. Die vierde is er niet
voor de sier — bestanden die gecommit zijn en door de host worden uitgesloten,
geven dezelfde 404 langs een andere weg.

Uitslag: `aanvraag` 395 knoppen IN_DE_EENHEID, `projecten` 394, `energieadvies`
352, `contact` 23, `calendly.com` 28 EXTERN. Nul blokkerend.

De grendel **deployt niet en pusht niet**. Dat staat niet alleen in zijn kop: een
toets leest de code, weigert elke schrijfactie en elk netwerkverzoek, en eist dat
elke git-aanroep een LEESopdracht is.

---

## 3b · De onafhankelijke reviews (§66) — en wat zij over de rest van dit rapport zeggen

**Dit is de belangrijkste paragraaf van dit rapport**, en zij relativeert de
twee hierboven.

§66 vraagt onafhankelijke reviewers voor negentien gebieden, met de opdracht
*"actief te proberen de implementatie te laten falen"*. Die zijn gezet als
gespecialiseerde agents, elk read-only, elk verplicht een faalscenario te
LATEN ZIEN in plaats van een mening te geven, en elk verplicht op te schrijven
wat zij NIET hebben kunnen meten.

**Alle negentien zijn binnen. Zij vonden dertig kritieke bevindingen over
zeventien gebieden.** Machinaal meetbaar met `node scripts/qa/reviewrol.mjs`;
voluit in `docs/strategisch-dossier/reviewbevindingen.md`.

### Wat dit zegt over een groene suite

Elke bevinding stond **naast groene toetsen**. De suite stond op 3.592 toetsen
zonder fouten toen de reviewers begonnen, en de gebiedssuites die zij zelf
draaiden waren het ook: capaciteit 298/298, financieel 200/200, privacy 93/93,
commercieel 232/232, rapportage 209/209.

Vier vormen verklaren vrijwel alles wat is gevonden, en zij gaan alle vier over
het MEETINSTRUMENT en niet over de code eronder:

1. **Een poort die niet meet wat hij beweert.** Controle 1 van de releasepoort
   las `a.werkboom?.treffers` — een sleutel die zijn bron niet teruggeeft — dus
   de werkboom werd nooit op inhoud gescand. De PEM-scan toetste per regel een
   patroon dat twee regels nodig heeft, dus een echte sleutel van 1.704 bytes
   gaf PASS. `binnenBladgrens()` heeft repobreed nul aanroepers.
2. **Een toets die een fictie meet.** De §13-toetsen gebruikten de kleur
   `GROEN`, die de bron niet kent. Daardoor kwam `GRIJS` — de code voor
   "onvoldoende data" — in de hele testmap niet voor, en kon die als "ruimte"
   lezen.
3. **Een afwezige waarde die als een waarde leest.** `GRIJS` → `false` → geen
   beperking. `aantal: 0` → `|| 1` → één station. `VASTGOEDTYPEN['constructor']`
   → een functie → toegelaten.
4. **Een toelichting die iets anders belooft dan de code doet.** De
   rapportopslag beloofde "buiten de repository" en lag in de repowortel.
5. **Een tweede sleutel die de eerste overschrijft.** En dit is de bevinding
   die het RAPPORTERENDE instrument raakt, dus ook dit document: **21 van de
   63 requirementblokken droegen twee `status:`-sleutels.** In een
   objectliteral wint de laatste, dus de enumvorm deed niets. Nagemeten over
   alle 21: **twintig keer was de werkende waarde gunstiger** dan de
   geschreven, nul keer ongunstiger. Zestien blokken stonden geschreven als
   `NIET_AFGEROND` terwijl de matrix tegelijk `0 NIET_AFGEROND` meldde.

   Dit is dezelfde taalregel waarop mutatie `M63-01` eerder een hele ronde
   overleefde — in §3 hierboven staat zij als *"in een objectliteral wint de
   LAATSTE sleutel"* — nu één bestand verderop, in het register dat de
   voortgang rapporteert. Dat de les al was opgeschreven, heeft hem niet
   voorkomen.

   **Wat dit NIET verandert:** de telling. Zij was 37 / 21 / 3 / 1 / 1 vóór en
   ná het opruimen, want de werkende waarde is de waarde waarop alle
   rapportage al rustte. **Wat het WEL verandert:** het register zegt nu wat
   het doet, en de dubbele sleutel kan niet terugkomen —
   `docs/strategisch-dossier/test/dubbele-sleutels.test.mjs` verbiedt hem op
   elk van de elf velden en is bewezen met een geplante dubbele sleutel, die
   twee toetsen omver haalt en zonder poort `1 VOLLEDIG_OPERATIONEEL` zou
   hebben gemeld — een gradatie die §78 nergens bereikt noemt.

   **Wat ik NIET heb gedaan:** alle 21 requirements vandaag opnieuw van nul
   nameten. De grond onder hun status is het `bewijs`-veld, en dat beschrijft
   in alle gevallen gemeten gedrag — maar "substantieel bewijs" is niet
   hetzelfde als "vandaag nagemeten", en dat onderscheid hoort hier te staan.

Dat is dezelfde vorm die in deze ronde al vaker is tegengekomen — een poort die
zijn eigen beschrijving of patroontabel leest — en de teller staat nu op **acht
keer**, inclusief twee keer in code die ik deze ronde zelf heb geschreven om
dit soort fouten te vangen.

### Veertien bevindingen hersteld, met het bewijs erbij

Dertien tabelrijen plus de wachtrijgrenzen; twaalf ervan zijn door hun reviewer
als KRITIEK geclassificeerd. De volledige lijst met bewijs per stuk staat in
`docs/strategisch-dossier/reviewbevindingen.md`; hieronder de zes die het
scherpst laten zien wat er mis was.

| wat | bewijs na reparatie |
|---|---|
| een niet-gemeten gebiedsstand las als "ruimte" | vier grijze cellen geven nu `null`; de spreiding telt `niet_vastgesteld`; 303/303 |
| `Object.keys()` telde sleutels die de functie zelf zet | `beperktUitKleuren()` kijkt naar de kleur; mutatie `M63-09` vangt een terugval |
| `constructor` en `__proto__` passeerden een witte lijst, vanaf de publieke route | `leesType('constructor')` → `null`; vijf tabellen prototypeloos |
| de PEM-poort kon structureel niet afgaan | echte RSA-2048-sleutel → **FAIL** (was PASS) |
| de releasepoort scande de werkboom nooit | geplante `AKIA…` in twee gevolgde publieke bestanden → **FOUT 1** (was GOED) |
| de standaardopslag lag ín de repo, niet genegeerd | `git check-ignore` slaagt; een toets meet het |

Plus twee hoge bevindingen met hetzelfde mechanisme: `GET /r/:id` leverde een
rapportage op `MISLUKT` uit met 200 `application/pdf` (nu alleen `GEREED`), en
een niet-besteld snellaadstation kwam voor € 135.000 in de investering én in de
subsidieaanvraag.

### Negentien bevindingen staan OPEN

Zij staan voluit in `reviewbevindingen.md`, met per bevinding de reden dat zij
niet in deze ronde is gerepareerd. Twee ervan zijn als releasevoorwaarde
vastgelegd omdat zij de werking in productie raken: **V9** (de aanvraagpagina
weet niet waar de API staat — een gevolg van V1 dat V1 niet noemde) en **V10**
(de API is niet uit zijn eigen map te bouwen).

De overige zeventien zijn niet gerepareerd omdat elk van hen een ingreep vraagt
die groter is dan een regel: één rekenpad voor de zonopbrengst over twee bladen, een
bronplicht die bestaande rapportagetypen kan afkeuren, een dataversie die elke
bestaande momentopname verandert, of een doorloop van de hele adresketen. Dat
zijn keuzes met gevolgen, en zij horen niet in een ronde te worden
doorgedrukt die er geen tijd meer voor heeft om ze na te meten.

### De negentien zijn compleet

`EINDOORDEEL REVIEWROL = BEVINDINGEN — 30 kritiek over 17 gebied(en)`, 19 van
de 19 gereviewd. Twee gebieden kwamen zonder kritieke bevinding door:
commerciële functionaliteit en SEO.

`reviewrol.mjs` meldt een ongereviewd gebied als **gat** en niet als nul — dat
is met opzet: de vorige oplevering droeg vier reviews als bewijs onder een eis
die er negentien vraagt, en dat las als voortgang. Hij meldt ook waar zijn
eigen telling afwijkt van het eindoordeel van de reviewer (rapportagekwaliteit
zegt 19, de rol telt 4 ernstregels), met de reviewer als voorrang: hij vond ze,
de rol telde ze alleen.

---

## 4 · Browseracceptatie (§64)

**24 van de 24 reizen groen** — twaalf pagina's × desktop 1440 en mobiel 390,
gemeten met `scripts/browsertest-twaalf.mjs` op een eigen server met mail en CRM
in testmodus.

**De veertien uitbreidingen die §64 noemt, zijn NIET alle veertien als
BROWSERreis gebouwd.** Wat er wel is, en dat is meer dan een frontendtest:

- **Niveau 1 → 2, niveau 2 → 3 en businesscase → offertevoorbereiding** zijn
  volledig gemeten in `scripts/demonstratie.mjs`, over HTTP, op de draaiende
  opstelling, voor vier klanttypen. §64 eist juist *"Test daadwerkelijk de
  volledige keten. Geen uitsluitend geïsoleerde frontendtests"* — en een
  HTTP-ketenmeting dekt die eis beter dan een klik in een browser.
- **Gebiedsrapportage, netcongestieanalyse, portefeuillerapportage en
  dashboard** zijn gemeten in de demonstratie en in
  `scripts/start.mjs --controleer`.
- **Verlopen rapportagelink, ongeldige adresselectie en onvolledige
  klantgegevens** zijn gedekt door de bestaande ketentoetsen en de
  aanvalsproef.

**Niet gemeten als reis:** bedrijventerreinrapportage (de aanvraagreis kent geen
veld om een terrein aan te duiden — dat staat als gemeten reden in
`data/seo/vlaggen.json`), Authority-product (die bestanden worden niet
uitgeleverd), gegevensupload (uploads bestaan nog niet als route), en
bronuitval in de browser.

---

## 5 · Requirementsdekking (§75)

**Elk requirement draagt één eindstatus, en `requirements.mjs` is de enige
bron van die telling.** De stand van dit moment staat niet in dit document maar
in het commando:

```
node docs/strategisch-dossier/requirements.mjs --json
node docs/strategisch-dossier/directiesamenvatting-poort.mjs
```

De tweede regel is de poort die dit hoofdstuk tegen de eerste legt. Zij maakt
dit rapport rood zodra er hier een aantal staat dat de matrix niet meer meet en
dat niet uitdrukkelijk als voorbije stand is neergezet.

> **De onderstaande tabel is een gedateerde momentopname van 6 december 2026 en
> niet de stand van vandaag.** Zo stond de matrix op het moment van deze
> meting: 72 requirements, 58 lokaal operationeel, 3 operationeel met
> testadapter, 2 technisch gereed en wachtend op externe activering, 9
> gedeeltelijk afgerond, 0 volledig operationeel, 0 extern geblokkeerd en 0
> niet afgerond. Lees deze regel NOOIT als de huidige stand: draai het
> commando hierboven. Dat deze tabel binnen één etmaal twee keer veranderde —
> van 66 naar 71 naar 72 — is geen slordigheid maar de reden dat zij hier als
> momentopname staat.
>
> | eindstatus | aantal op 6 december 2026 |
> |---|---|
> | volledig operationeel | 0 |
> | lokaal operationeel | 58 |
> | operationeel met testadapter | 3 |
> | technisch gereed, wacht op externe activering | 2 |
> | gedeeltelijk afgerond | 9 |
> | extern geblokkeerd | 0 |
> | niet afgerond | 0 |

> **DE VOORGESCHIEDENIS VAN DEZE TABEL, want zij verklaart waarom zij nu zo
> staat.** Tot 5 december 2026 was zij verouderd, en niet door een afronding
> van die dag alleen: zij droeg 36 lokaal operationeel, 22 gedeeltelijk en 1
> extern geblokkeerd over 63 requirements, terwijl de matrix op de basis van
> die dag 53 / 6 / 0 over 63 mat. Op 5 december kwamen AUT-05 (§35), SEC-06
> (§45) en PROD-06 (§59) erbij, alle drie `GEDEELTELIJK`, en werd de tabel
> bijgewerkt tot 66 requirements met 53 / 3 / 1 / 9. Een dag later was zij
> alweer achterhaald — vijf requirements erbij — en dat is het bewijs van de
> diagnose die er toen bij stond: *deze tabel wordt door geen enkele poort
> tegen `requirements.mjs` gelegd.* Die poort bestaat nu, en de getallen staan
> daarom in een gedateerd blok in plaats van als bewering.

**Nul requirements staan op VOLLEDIG OPERATIONEEL, en dat is de enige eerlijke
stand:** er is deze ronde niets gepusht en niets uitgerold. §78 zegt het zo —
een lokaal PASS is geen productie-PASS.

De controlestand van de matrix staat **groen**. Die stand weigert bij een
status die iets operationeels claimt zonder bewijs, bij een implementatie- of
toetspad dat niet bestaat, bij een onbekende afhankelijkheid, bij een dubbele id
en bij een status buiten de zeven van §75. Zij is deze ronde drie keer rood
geworden en heeft drie keer een echte fout gevonden: twee toetspaden die ik had
genoemd en nog niet had geschreven.

De drie met **testadapter**: CRM, e-mail en de opvolglaag. De één op **wacht op
externe activering**: EP-Online — en dat is een licentievraag, geen sleutelvraag.
De één **extern geblokkeerd**: de openbare Authority-publicatie, omdat van de
vier producten er precies één bronnen heeft die alle `publiek: true` dragen.

---

## 6 · Operationele databronnen

**25 bronnen in het register.** Vier daarvan vragen een sleutel die er niet is:
`ep_online`, `gsc`, `kvk`, `dso_ozon`. De overige 21 draaien zonder sleutel.

Vijf bronnen zijn in deze ronde werkelijk bevraagd en antwoordden:

| bron | gemeten |
|---|---|
| PDOK — bestuurlijke gebieden | HTTP 200 |
| PDOK — locatieserver | HTTP 200 |
| 3DBAG | HTTP 200 |
| PVGIS | HTTP 200 |
| IBIS bedrijventerreinen (WFS) | HTTP 302 (omleiding), bereikbaar |

**De aanname van §15 is weerlegd.** §15 gaat uit van *"wanneer IBIS-toegang
ontbreekt"*; twee read-only verzoeken gaven beide HTTP 200 —
`DescribeFeatureType` 6.697 bytes met **56 attributen**, en `GetFeature&count=1`
1.871 bytes met `numberMatched` 3.744. Daarvan zijn 37 attributen geoogst:
**3.646 terreinen in 338 gemeenten**.

**14 van de 25 bronnen hebben geen afnemer** en zijn met die reden niet op de
scheduler aangesloten. Dat staat zo in de dependency graph en is geen
vergetelheid.

---

## 7 · Geografische dekking

**342 van de 342 gemeenten dragen een gebiedsprofiel.** `--verouderd` geeft
**0 van 342**.

Rotterdam is op 3 december 2026 gebouwd met
`RAPPORT_GEBIED_TIMEOUT_MS=600000`, in **1.245.618 ms**. Daarmee is een eerdere
conclusie **weerlegd**: V5 in `docs/RELEASE-VOORWAARDEN.md` stelde dat Rotterdam
het ook met 240 s niet haalde en dat dit een grens van de telroute was. Het was
een afregeling. V5 is herzien met de meting erbij.

Gevolg voor de landelijke sommen — alle zeven hermeten en opnieuw gepind:

| som | nu | was |
|---|---|---|
| panden | 11.464.503 | 11.241.441 |
| opgesteld zonvermogen | 23.965.175 kWp | 23.640.436 kWp |
| zonne-installaties | 3.322.718 | 3.281.570 |
| bedrijventerreinen | 3.646 | 3.602 |
| bruto terreinoppervlak | 104.438,8 ha | 96.206,6 ha |

Rotterdam staat nu zelf op **plek twee** van de zonranglijst (324.739 kWp), waar
het eerst als ontbrekend in de dekking stond.

**Rotterdam blijft duur:** twintig minuten tegen 298 s voor de eerstvolgende
zwaarste gemeente. Dat is een factor vier op de duurste gemeente van het land.

---

## 8 · Rapportageproducten

Drie niveaus, alle drie gemeten op de draaiende opstelling:

| niveau | gemeten |
|---|---|
| **1 — eerste energieanalyse** | 12 modules bij een pand, 11 bij een gebied; PDF 132–172 kB in 1,3–4,7 s |
| **2 — individuele verdieping** | 17 gegevenssoorten; een aangeleverd gegeven wordt nooit overschreven maar krijgt een versie |
| **3 — businesscase** | dimensionering met per stap zijn grond, scenario's, gevoeligheid en netto contante waarde |

**Elk getal draagt zijn bron, zijn meetdatum en zijn herkomstklasse.** Gemeten
op de dakmodule: `Dakoppervlak totaal 800,3 m²`, herkomst `VASTGESTELD_FEIT`,
bron `3DBAG`, met de URL van het pandobject en de ophaaldatum.

**Er staat geen bedrag in een niveau-1-rapportage**, en de rapportage zegt op de
plek waar het bedrag zou staan waarom niet.

**Een naad die deze ronde is gedicht:** `NIVEAUVEREISTEN[3]` eiste
`dakconstructie` en `VERVULT.dakconstructie` was een **lege lijst** — geen enkel
§8-gegeven vervulde die vereiste. Gevolg: niveau 3 was langs deze weg
**onbereikbaar** en de offerteroute weigerde altijd. De vereiste wordt nu
vervuld door de dakmodule van niveau 1, met het voorbehoud dat het oppervlak
geen constructieve keuring is — en dat voorbehoud reist mee in de uitkomst.

---

## 9 · SEO-publicatiebatches

| wat | gemeten |
|---|---|
| routes in het register | **4.701** |
| geclassificeerde pagina's | 448, waarvan **423 commercieel** |
| verplichte SEO-poorten | **19/19 PASS** |
| gepubliceerde batches | **0** |

**Poort 19 is nieuw en blokkeert.** Zij toetst 756 belofteknoppen tegen 15
geregistreerde productnamen (vier proposities plus elf actieve rapportagetypen).
Bij invoering stond zij op **11 blokkerende bevindingen over 11 pagina's**: negen
**verzonnen** productnamen en één pagina die een geregistreerd product beloofde
en naar een contextvrij `/contact` wees. Na de correcties: **0 blokkerend**, en
de negen verzonnen namen komen in alle 448 HTML-bestanden nul keer meer voor.

De elementenmeting over alle pagina's: nationaal gemiddeld **6,78 van de 11**
elementen, regionaal **10,02 van de 11**. Het gat zit dus volledig nationaal.
**28 nationale pagina's met 3 tot 5 van de 11 zijn NIET herschreven**: hun gat is
ontbrekende inhoud, en §22 verbiedt juist herschrijven om het herschrijven.

**Een latente regressie is gedicht.** `scripts/seo/genereer.mjs` las op twee
plekken `PROPOSITIES.gebied.bestemming`, een veld dat was weggevallen. Gemeten
in een schone `git archive HEAD`: 349 regiopagina's kregen
`href="/undefined?van=…"` en de SEO-poort ging op FAIL. De gecommitte pagina's
droegen de juiste link, want de generator was sinds de naamswijziging niet
gedraaid — **de SEO-keten was dus niet herstartbaar**. Na de reparatie wijzigen
**0 van de 349** pagina's en staat de poort op PASS.

---

## 10 · Authority-producten

**Vier producten, 460 bestanden** in `uitvoer/authority/producten/`.

| product | onderdelen | openbaar mogelijk |
|---|---|---|
| Monitor alternatieve transportmogelijkheden | 39 vormen, 7 netbeheerders | **nee** — het transportvormenregister heeft geen post in `RECHTEN` |
| Gemeentelijke energieprofielen | 342 gemeenten | **ja** — alle vijf bronnen `publiek: true` |
| Subsidie- en wetgevingsmonitor | 13 verplichtingen, 28 bedragen | **nee** — `rvo_subsidies` staat op `publiek: false` |
| Netcongestiemonitor | 7 kanalen, **0 waarden** | **nee** — de Capaciteitskaart weigert `SEO_PAGINA` en `COMMERCIELE_HERPUBLICATIE` |

**Eén bron met `publiek: false` sluit het hele product.** De netcongestiemonitor
bestaat met zijn velden, zijn kanalen en zijn poort, en draagt nul waarden — dat
is geen onvolledigheid maar de licentie die wordt nageleefd.

**Niets is gepubliceerd.** `railpack.json` sluit `uitvoer` en `uitvoer/**` uit,
en `publiek-artefact.mjs` rekent de map tot de interne set. Beide gemeten.

---

## 11 · Automatisering

| wat | gemeten |
|---|---|
| §34 scheduleracceptatie | **13 van de 13 punten DRAAIT**, 18 journaalsoorten, 0 verzoeken naar buiten |
| §35 bronnen aangesloten | 6 taken over 5 bronnen, elk met frequentie en grond |
| §36 ketenproef | **9 schakels PASS, 1 NAAD, 0 GAT** |
| verzoeken per echte cyclus | **2** bij PDOK, tegen 1.440 per maand bij een uurlijkse ronde |
| §37 storingsscenario's | 13 werkelijk uitgevoerd, waaronder een proces dat midden in een stage wegvalt |

**De NAAD:** `scripts/seo/pseo/entiteiten.mjs` leest de gecommitte kopieën
zonder padargument, dus een bronversie uit de versieopslag bereikt de
kandidatenlijst niet. Dat is één injectiepunt en het staat benoemd.

**De harde eis van §37 is afgedwongen en getoetst:** een mislukte synchronisatie
activeert nooit een onvolledige dataset als actuele versie. Drie mutanten zijn
geplaatst en teruggedraaid om dat te bewijzen.

**Er is geen cron en geen daemon.** De scheduler draait per cyclus; dat staat zo
in zijn eigen kop en het is een bewuste keuze.

---

## 12 · Commerciële keten

**Twee van de vier klanttypen lopen de volledige acht stappen van §76**, van een
organische landingspagina tot en met een offerte-overdracht met regels en een
controletotaal:

| klanttype | landingspagina | tot | uitkomst |
|---|---|---|---|
| Ondernemer, kantoorpand | `/netcongestie` | stap 8 | 2 regels, controletotaal € 113.336, tvt 14,2 jaar |
| Vastgoedbeheerder | `/energie-als-vastgoedopbrengst` | stap 7 | **GEWEIGERD** op niveau 1 → de vraaglijst is de vervolgstap |
| Parkmanager | `/sectoren/bedrijventerreinen` | stap 4 | gebiedsrapportage + lead; geen businesscase, met reden |
| VvE-bestuurder | `/industrie-vve` | stap 8 | 2 regels, controletotaal € 45.260, tvt 8,0 jaar |

**De attributieketen sluit nu tot en met de offerte.** Dat was deze ronde niet
zo: de offerteroute gaf HTTP 200 met regels en liet het dossier daarna op
`BUSINESSCASE_GEREED` staan met twaalf sleutels waarvan geen enkele een
overdracht droeg. De vraag *"hoeveel offertes komen uit /netcongestie"* was dus
niet te beantwoorden. Gemeten na de reparatie: `herkomst_url = /netcongestie`
komt van de landingspagina, via de lead en het dossier, tot in de vastgelegde
overdracht.

**HERMETEN OP 6 DECEMBER 2026 OVER DE HUIDIGE BOOM, en de keten sluit nog —
maar de METING sprak zichzelf tegen.** De opslag is gevuld door de echte routes
(`node scripts/demonstratie.mjs --poort 4391`, vijf rapportages uit vijf
klanttypen) en daarna gelezen met `node scripts/seo/analytics/keten.mjs
--opslag <die map>`. Uitkomst: alle zes schakels op SLUIT, nul breuken, nul
rapportages zonder `herkomst_url`, en de drie eindpunten van §14 dragen de bron
— lead 5 van 5, businesscase 2 van 2, offerte-overdracht 2 van 2, en nul keer
`valt_uit`.

Wat die run aan het licht bracht zat in het meetinstrument en niet in de keten.
Schakel 6 meldde *"NIET GEMETEN — geen rapportage waarop deze schakel van
toepassing is"* met nul gedragen, terwijl dezelfde uitvoer twee vastgelegde
overdrachten met herkomst telde en ze in de tabel PER RAPPORTAGE met generatie
en regelaantal afdrukte. De oorzaak was de ORDE van de meetlus:
`POST /niveaus/:id/offerte` bouwt de overdracht en verzet het gesprek NIET, dus
staat het gesprek daarna op `BUSINESSCASE_GEREED` terwijl de overdracht er al
ligt — en de voorwaarde op schakel 6 streepte hem weg. De lus leest nu eerst
het veld; de voorwaarde beslist alleen nog of een ONTBREKEND veld
verschoonbaar is. Een breuk kan er niet door verdwijnen: een gesprek dat OP
offertevoorbereiding staat zonder overdracht blijft GEBROKEN, en dat is als
eigen geval getoetst. Regressieproef, beide uitslagen:
`scripts/seo/analytics/test/keten-voorwaarde.test.mjs` geeft 3/3 met de
reparatie en 1/3 zonder haar.

**En de grens die blijft staan: een Calendly-BOEKING levert geen lead in dit
platform.** `grep -rl calendly api/` geeft nul bestanden — geen webhook, geen
import. De herkomst die de afspraakknoppen meedragen reist mee TOT IN de
boeking en is daar alleen in Calendly terug te vinden. Dat is extern, het hoort
zo te blijven staan, en de eigen keten langs `/aanvraag` en de nevenroute sluit
wél.

**De zes assen van §11 staan apart in de lead**, elk met een eigen waarde,
herkomstklasse en **uitleg** — en er is geen samengestelde score, wat met een
toets wordt afgedwongen. Twee van de zes stonden er niet: klantintentie en
datakwaliteit. En `tel()` in de kansenmatrix telde twee van de zeven assen,
waardoor de andere vier buiten die matrix onzichtbaar waren.

**Drie voorwaarden beperken de commerciële uitkomst**, en alle drie zijn
besluiten en geen openstaand werk:

1. **er is geen vastgestelde prijsstaffel** — de rekenkern weigert uit zichzelf
   elk bedrag; de bedragen hierboven rusten op projectprijzen;
2. **de vermogensbesparing kan niet worden gewaardeerd** — geen van de 32
   prijsposten waardeert een kW gecontracteerd transportvermogen, waardoor een
   batterij in dit model **ongunstiger** leest dan zij is;
3. **er is geen enkele echte aanvraag geweest** — over conversie staat hier
   daarom niets.

---

## 13 · Beveiligingsstatus

| poort | uitkomst |
|---|---|
| secretaudit (vijf vragen) | **PASS** — 0 treffers in de werkboom, detectieproef GOED |
| geheimenscan over 2.226 gevolgde bestanden | **PASS** |
| de negen releasecontroles van §58 | **GOED 9/9** |
| de geheimenscan van het opleverpakket | **schoon**, 7 toegelaten adressen elk met hun grond in het manifest |
| aanvalsproef | gedraaid, uitkomst in het pakket |

### Vier echte defecten gevonden en hersteld

1. **`/api/intern/rapportage/testadapters` stond OPEN.** De route gaf de
   volledige HTML van elk verstuurd bericht terug plus de velden van elke
   aangemaakte lead — naam, adres, e-mailadres — **zonder enige
   sleutelcontrole**, terwijl zij `/api/intern/` heet. Gevonden door
   `releasebranch.mjs` controle 9, die voor precies dit gat is gebouwd:
   `app.use(pad, router)` neemt de middleware van een ándere router op dat pad
   niet over, dus een pad kan beveiligd *lijken* en open *staan*.

2. **Twee grendels voor dezelfde sleutel, en de zwakkere stond op een route.**
   `/api/intern/rapportage/toestand` vergeleek met `!==`; die vergelijking stopt
   bij het eerste afwijkende teken en lekt hoeveel tekens er klopten. Alle
   interne routes gebruiken nu dezelfde `sleutelgrendel()` met
   `timingSafeEqual`.

3. **`Wachtrij` deed `unref()` op de herkansingsklok.** In een server valt dat
   niet op; in een eenmalig proces eindigt het proces terwijl er werk in de
   wacht staat — gemeten: exitcode 13 zonder uitvoer. Geen van de 105 toetsen
   vond dit, want de node:test-runner houdt de gebeurtenislus zelf open.

4. **Zestien gecommitte bestanden droegen een absoluut pad met een
   gebruikersnaam**, en twee scripts waren daardoor op geen andere machine te
   draaien.

### Wat blijft staan, met reden

- **Een beheersleutel staat in de LOKALE historie** (commit `23def60`, V7).
  Gemeten: dat bestand staat op **geen enkele remote tak**, is **geen
  voorouder** van `origin/main`, en HEAD loopt er ruim tachtig commits op voor.
  Het blokkeert een **push**, niet dit pakket. Historie herschrijven is
  onomkeerbaar en vraagt een expliciete opdracht.
### Wat hier stond en niet waar bleek

In de vorige versie van dit rapport stond op deze plek:

> **De apex weigert echte browsers** (V8): 403 aan Chrome, 400 aan Firefox,
> 301 aan curl.

**Dat is op 3 december 2026 nagemeten en weerlegd.** Een echte Chrome, via het
debugprotocol:

```
https://vibeenergy.nl/
   omleiding  301  →  https://www.vibeenergy.nl/   (server=nginx)
   document   200     https://www.vibeenergy.nl/   (server=railway-hikari)
```

Een bezoeker die het domein zonder `www` intypt, komt dus met 200 op de site.
De 403 en de 400 treffen alleen `fetch` met een **gespoofde** volledige
browser-UA: een botfilter bij de hoster, dat precies doet waarvoor het bestaat.
Volledige browserkoppen meesturen hielp niet, en een onschuldige UA van 117
tekens kreeg 301 — het is dus geen versie- en geen lengtegrens, maar het
herkennen van een vermomming.

De werkelijke bevinding zat in het meetinstrument: `scripts/seo/qa-host.mjs`
mat met `fetch` en concludeerde over bezoekers, stond op FAIL met vier
bevindingen, en op die vier bevindingen stond een blokkerende
releasevoorwaarde. De poort is verbouwd — de UA-matrix meet nu het filter en
draagt het oordeel niet meer, een echte browser doet dat, en zonder browser
luidt het antwoord NIET GEMETEN. Negen toetsen in
`scripts/seo/test/qa-host-conclusie.test.mjs` pinnen dat vast. `EINDOORDEEL
HOST = PASS`.

**Dit is in dit dossier de derde correctie op dezelfde meting**, en de drie
versies werden steeds scherper in plaats van voorzichtiger: eerst "400 aan
moderne Firefox", toen "grofweg alle Chrome-bezoekers", nu weerlegd. Dat is het
leerstuk dat hier blijft staan: een plausibele conclusie uit een beschikbare
meting overleeft als niemand vraagt of het instrument het gemeten geval
nabootst. Zie V8 in `docs/RELEASE-VOORWAARDEN.md`.

Wat **wel** blijft, niet blokkerend: de apex staat nog bij de oude hoster
(`A 213.249.67.37`, `server027.mijndomeinhosting.nl`, eigen Let's
Encrypt-certificaat) terwijl `www` op Railway staat. Hem naar Railway laten
wijzen is netter — één host, geen extra hop, geen filter van een derde partij
in de weg — maar het is een DNS-wijziging en die is niet uitgevoerd.

---

## 14 · Productiegereedheid (§78)

| gradatie | waar van toepassing |
|---|---|
| **A · technisch lokaal gereed** | de scheduler, de wachtrij, de monitoring, de SEO- en GEO-laag, de Authority-producten — **met de uitzonderingen die hieronder bij naam staan** |
| **B · gereed voor echte externe integratietests** | CRM, e-mail en de opvolglaag — adapters bestaan en zijn op een testadapter bewezen; er is nooit met de echte dienst gesproken |
| **C · gereed voor gecontroleerde deployment** | website, API, conversieweg, dashboard, rapportage niveau 1, configuratie, opslag, en back-up en herstel — die laatste op `opslagbackup.mjs --proef` PASS plus `herstelproef.mjs` 9/9, niet op de proef alleen |
| **D · gereed voor publieke activering** | **nergens bereikt** — dat vraagt de besluiten uit de directie-actielijst |
| **E · volledig operationeel in productie** | **nergens bereikt — er is niets uitgerold** |

#### De drie gradaties die de afrondingsopdracht uitdrukkelijk vraagt

> **Gemeten op 7 december 2026.** De afrondingsopdracht vraagt onderscheid
> tussen *lokaal operationeel*, *extern gevalideerd* en *daadwerkelijk
> productie-operationeel*. De vijf gradaties hierboven dragen dat onderscheid
> al; hieronder staat per gradatie wat er vandaag onder valt, met de aanroep
> waarmee het is gemeten. Elk aantal is op die dag gemeten en wordt **niet met
> de hand bijgewerkt** — vraag het op bij de bron.

**LOKAAL OPERATIONEEL** — `node docs/strategisch-dossier/requirements.mjs --json`
telt de statussen. Op 7 december 2026: 60 van de 72 requirements op
`LOKAAL_OPERATIONEEL`, 4 op `MET_TESTADAPTER` (een zwakkere vorm: de laag draait,
maar tegen een testadapter en niet tegen de echte dienst), 1 op
`WACHT_OP_ACTIVERING` en 7 op `GEDEELTELIJK`.

**EXTERN GEVALIDEERD** — en dit is de gradatie die het makkelijkst wordt
overschat. Gemeten met `node scripts/activeer.mjs --diensten`, dat werkelijke
leesverzoeken doet en niets verstuurt:

| | uitslag op 7 december 2026 |
|---|---|
| open bronnen, bereikbaar met een echt verzoek | PDOK bestuurlijke gebieden **200**, PDOK locatieserver **200**, 3DBAG **200**, PVGIS **200**, IBIS WFS **302** |
| diensten met volledige configuratie | **0** |
| diensten met een ontbrekende sleutel | **6** |
| diensten op gradatie B (gereed voor externe integratietests) | **0** |

Extern gevalideerd is dus **uitsluitend** de vijf open bronnen waarop de keten
draait. Van de diensten die een sleutel vragen — CRM, e-mail, KvK, DSO/Ozon en
de analyticskant — is er **met geen enkele ooit gesproken**. Dat staat ook zo in
gradatie B hierboven: *"adapters bestaan en zijn op een testadapter bewezen; er
is nooit met de echte dienst gesproken."*

**PRODUCTIE-OPERATIONEEL** — **nul.** Er is niets gepusht en niets uitgerold.
`activeer.mjs` kan gradatie E ook niet toekennen en zegt dat zelf: *"Dat kan
alleen in productie worden gemeten, en er is deze ronde niets uitgerold (§78:
een lokaal PASS is geen productie-PASS)."* Geen enkel requirement staat op
`VOLLEDIG_OPERATIONEEL`.

Het verschil tussen de eerste en de derde gradatie is daarmee de hele
directiebeslissing: er is een systeem dat lokaal volledig meet, en er is geen
systeem dat draait.

#### De uitzonderingen op gradatie A

Gradatie A betekent in het releaseplan *"draait op deze machine, met toetsen"*,
en dat is precies wat de centrale matrix per requirement met
`LOKAAL_OPERATIONEEL` vastlegt. Twee van de drie lagen hierboven dragen een
requirement dat daaronder staat. Die laag hoort daarmee niet uit gradatie A —
de rest van de laag draait wél — maar de uitzondering hoort bij de claim te
staan en niet dertig paragrafen verderop.

**Nu uitzondering, gemeten op 5 december 2026:**

- **AUT-05** (§35 Automatische actualisatie) staat op `GEDEELTELIJK`:
  `node scripts/qa/acceptatie-35.mjs` geeft DRAAIT 10 van de 13 regels van
  §35, met cache-invalidatie, geografische herberekening en "alle operationele
  databronnen aangesloten" (5 van 25) op DRAAIT_NIET.
- **SEO-04** (§24 publicatiebatches) staat op `GEDEELTELIJK`: 6 van de 10
  batches zijn volledig publicatiegereed; de vier andere vallen om op
  controle 7.

**Vervallen als uitzondering, en niet stil weggehaald:**

- **AUT-02** (§36 Dependency Graph) stond hier op `GEDEELTELIJK` en staat
  sinds 5 december 2026 op `LOKAAL_OPERATIONEEL`.
- **SEO-03** (§23 datagedreven geografische SEO) idem — de generator leest de
  gebiedsprofielen nu werkelijk.
- **AUTH-03** (§28 digitale PR) stond hier als `EXTERN_GEBLOKKEERD` en staat
  in de matrix op `LOKAAL_OPERATIONEEL`.

`docs/strategisch-dossier/gradatiepoort.mjs` meet dit, maar in één richting.
Hij wordt rood zodra een laag in gradatie A een requirement onder
`LOKAAL_OPERATIONEEL` draagt dat hier niet bij naam staat — zo is AUT-05 hier
terechtgekomen. Hij wordt NIET rood van de omgekeerde fout: een naam die hier
blijft staan terwijl het requirement omhoog is gegaan, komt er stil door.
Gemeten op 5 december 2026 waren dat er drie van de vier, en dat is precies de
richting die in dit dossier eerder is misgegaan: NET-01 en GEO-01 stonden op
`GEDEELTELIJK` terwijl hun werk al gedaan was. Deze lijst hoort dus tegen de
matrix gelezen te worden en niet alleen tegen de poort.

### De productievoorwaarden die ontbreken

1. **V1 · `/aanvraag` staat niet op `origin/main`** — de conversieweg is gebouwd
   en getoetst en is niet uitgerold. Zonder uitrol is er geen enkele echte
   aanvraag mogelijk. **Blokkerend.**
2. **V7 · de beheersleutel in de lokale historie** — blokkeert een push.
   **Blokkerend.**
3. **V9 · de aanvraagpagina weet in productie niet waar de API staat** —
   `window.VIBE_API` wordt nergens gezet, dus het formulier doet zijn verzoeken
   same-origin naar `/api/public/site`, en daar staat de STATISCHE host.
   Gemeten: 404 `text/html`. Dit is geen losse voorwaarde maar een **gevolg van
   V1 dat V1 niet noemt**: zolang `/aanvraag` 404 geeft komt niemand bij het
   formulier, en op het moment dat V1 is opgelost krijgt elke bezoeker met een
   geldig adres te zien *"Dit adres is niet teruggevonden"*. **Blokkerend.**
4. **V3 · de Capaciteitskaart op een openbare pagina** — directiebesluit.
5. **V6 · het dashboard in productie bereikbaar** — directiebesluit.

Twee wijzigingen in deze lijst op 3 december 2026, en zij gaan tegen elkaar in:

- **V8 is geschrapt.** Hij stond hier als blokkerend; de apex leidt een echte
  browser gewoon om naar `www` met 200 (zie §13).
- **V9 is erbij gekomen**, uit de onafhankelijke architectuurreview van §66, en
  die weegt zwaarder dan V8 ooit deed: V8 ging over een omleiding die bleek te
  werken, V9 over de conversieweg die na een uitrol stilvalt.

Het aantal blokkerende voorwaarden blijft daarmee **drie**. Dat is geen
toeval-gelijkspel maar het eerlijke beeld: er is één onjuiste voorwaarde
weggehaald en één echte bijgekomen, en de tweede was alleen te vinden door
iemand die actief probeerde de implementatie te laten falen.

---

## 15 · Resterende externe afhankelijkheden

**Vijf gecombineerde acties**, elk met de elf velden die §77 vraagt, in
`docs/strategisch-dossier/directie-actielijst.md`:

| # | actie | waarom software dit niet kan |
|---|---|---|
| **A1** | prijsbeleid vaststellen | een bedrag kan niet worden gemeten, alleen vastgesteld |
| **A2** | uitrol- en hostingbevoegdheid | pushrecht, Railway, DNS |
| **A3** | zichtbaarheidsbesluiten (Capaciteitskaart, dashboard, SEO-publicatie) | licentie- en bevoegdheidsvragen |
| **A4** | externe diensten met een sleutel (CRM, e-mail, EP-Online, GSC/GA4) | een sleutel kan niet worden gemeten |
| **A5** | IBIS: geometrie, codeboek en licentieverklaring | contact met de bronhouder; §5 verbiedt een externe aanvraagmail |

**Alles wat zelfstandig kon worden gedaan, is gedaan en staat niet meer op die
lijst.** Eén centrale activeringsprocedure staat klaar:
`node scripts/activeer.mjs` leest per dienst of de sleutel er is, doet
uitsluitend **leesverzoeken**, drukt **geen sleutel af**, verandert niets, en kent
gradatie E nooit toe. Gemeten: 7 diensten zonder sleutel, 5 open bronnen
bereikbaar.

---

## 16 · Het opleverpakket

| wat | waarde |
|---|---|
| bestand | `Vibe-Acquisition-Engine-Final-Completion-Review.zip` |
| plaats | het bureaublad, met een identieke kopie in `uitvoer/` |
| omvang | **22.249.844 bytes** |
| inhoud | **775 bestanden plus `MANIFEST.txt`** |
| onderdelen van §79 | **37 van 37 gevuld** |
| gebouwd uit | `c6f07fd`, werkboom **schoon** voor én na |
| manifestverificatie | **775 regels nagerekend, 0 afwijkingen**, beide kanten op |

De tien controles van §80 zijn alle gedraaid. Het pakket is **onafhankelijk
uitgepakt** en elk bestand is opnieuw gehasht — dat is het verschil tussen een
manifest en een belofte.

---

## Wat dit rapport NIET zegt

- **Niets over productie.** Er is niets gepusht en niets uitgerold; nul van de
  66 requirements staat op volledig operationeel.
- **Niets over conversie.** Er is geen enkele echte aanvraag geweest. Alle
  rapportages in dit pakket zijn door de proeven zelf aangevraagd, met mail en
  CRM in testmodus.
- **Niets over prijzen van Vibe Energy.** De prijsstaffel is niet vastgesteld;
  elk bedrag in dit pakket rust op projectprijzen van een demonstratie en is
  geen prijsopgave.
- **Niets over de doorzet bij echte klanten.** De schaalbaarheidsproef meet
  één machine met een lokale opslag; PDOK, 3DBAG en PVGIS hebben
  snelheidsgrenzen die wij niet kennen.
