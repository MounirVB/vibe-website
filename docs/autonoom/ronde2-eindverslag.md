# Vibe Acquisition Engine — autonome ontwikkelronde 2

Verslag van wat er is gebouwd, wat er is gemeten en wat er níét is gelukt.
Alles hieronder is in deze ronde gemeten; waar dat niet zo is, staat het erbij.

**Niets is gepusht. Niets is gedeployed. Er is uitsluitend lokaal gewerkt.**

---

## 1. Wat directie aanwees, en wat ermee is gebeurd

Directie noemde tien tekortkomingen na ronde 1. Per punt: wat eraan is gedaan
en wat er open blijft.

| # | Verwijt | Stand |
|---|---|---|
| 1 | De nieuwe rapportageflow is niet verbonden met de 448 publieke pagina's | **Deels.** De conversiecomponent is gebouwd en gemeten (10 rapportagetypen AAN, 4 UIT met reden, 423 van 448 pagina's krijgen een weg). De pagina's zelf zijn **niet** gewijzigd — zie §6. |
| 2 | Gebiedsrapportages bevatten onvoldoende concrete energie-informatie | **Gedaan.** De BAG-aggregatie is aangesloten: 93.276 panden in Arnhem, bouwjaarverdeling over 99,9 %, grondvlak en een bovengrens voor zonpotentieel. |
| 3 | Commerciële relevantie onvoldoende | **Gedaan.** De rol en de zoekintentie veranderen de rapportage nu werkelijk; het eerlijke "nee" is er een eigen blok van geworden. |
| 4 | Vrijwel alleen zon wordt aantoonbaar relevant | **Deels.** Alle twaalf oplossingen worden beoordeeld langs acht assen; hoeveel er concreet worden, hangt aan gegevens die wij met opzet niet vragen. Zie §4. |
| 5 | Meerdere gebouwde adapters zijn niet aangesloten | **Deels.** CBS Gebiedsindelingen en KOOP zijn aangesloten en hun licentie is vastgelegd. AHN, IBIS, EP-Online en negen andere blijven ongebruikt — met reden, zie §7. |
| 6 | Rapportages zijn te lang geworden | **Gedaan.** Kernrapport en technische bijlage zijn gescheiden. Kern: 9–13 bladen (mediaan 12). |
| 7 | De SEO/GEO-strategie is onvoldoende geïmplementeerd | **Deels.** Een entity-to-page engine met publicatiepoorten en een lokale pilot. Niets gepubliceerd. |
| 8 | De Authority Engine is onderontwikkeld | **Deels.** Een lokaal product uit officiële bekendmakingen, met een poort op nalevingsbeweringen. |
| 9 | De mutatieacceptatie is niet afgerond | Zie §5. |
| 10 | De automatische dataverversing is onvolledig | **Deels.** Een afhankelijkheidsgraaf afgeleid uit de code, actualiteit per dataset en een invalidatieplan. Niets draait automatisch — dat is een directiebesluit. |

---

## 2. De vondsten die ertoe doen

Dit zijn de fouten die deze ronde zichtbaar heeft gemaakt. Zij staan vooraan
omdat zij meer zeggen over de staat van het systeem dan de nieuwe regels code.

**Vijf van de zeven hebben dezelfde vorm: een naad tussen twee lagen die elk
hun eigen toetsen groen hadden.** De rol werd berekend maar niet gerenderd. De
intentie werd doorgegeven maar niet gelezen. De initiatievenlaag gaf een object
terug waar de module een lijst las. De conversielink vulde een ander veld dan
de motor leest. De bronnen stonden in een eigen constante in plaats van in het
register. Geen van deze vijf is een fout BINNEN een laag; alle vijf zitten
ertussen, en daar keek niemand.

### De rol deed niets voor een huurder

`bepaalToerekening()` rekende netjes uit dat een ondernemer het pand huurt en
niet over het dak beslist, zette dat in `potentieel.besluit` — en **geen enkele
module rendeerde dat veld**. Gemeten op Westblaak 100 Rotterdam, een kantoorpand
met 23 eenheden: de rapportage voor `rol=ondernemer` was teken voor teken gelijk
aan die voor `rol=eigenaar`. 23.662 tekens, alleen het rapportnummer verschilde.

### De zoekintentie deed helemaal niets

De aanvraagpagina stuurt hem mee, de engine zet hem in de context, 448 links
dragen hem — en geen regel code las hem. Drie intenties, drie keer exact 23.662
tekens, gelijk aan de rapportage zonder intentie.

### De initiatievenmodule vuurde nooit

De datalaag gaf `waarde` terug als object `{aantal_publicaties, treffers}`, de
module las het als lijst. Op élke rapportage stond `initiatieven=LEEG` — ook op
Twenterand, waar het register twee energy hubs draagt. Datalaag 110 groene
toetsen, module ook; alleen de naad ertussen was door niemand gemeten.

### Nul van de 423 conversielinks droeg een bruikbare zoekintentie

Toen de intentielaag er eenmaal was, bleek de link ernaartoe het verkeerde veld
te vullen. De conversiecomponent zet in `intentie=` de zoekintentie van de
PAGINA als vrije tekst — "energieadvies en energiescan voor bedrijven" — en de
rapportagemotor kent alleen de tien sleutels uit `INTENTIES`. Die staan in
`rapportagetype=`.

Gemeten over de werkelijke uitvoer van de component: **423 links, nul met een
bruikbare `intentie=`, 65 met een bruikbaar `rapportagetype=`.** De zojuist
gebouwde laag zou voor een echte bezoeker dus niets hebben gedaan — en een
toets in de conversiesuite hield de verkeerde kant vast, waardoor het gat werd
afgedekt in plaats van gevonden.

### Elf bron-URL's liepen van het blad af

Op blad 8 en 9 van de technische bijlage stond de kolom BRON half buiten het
papier en de kolom GEMETEN OP helemaal erbuiten; `overflow:hidden` knipte ze af.
Een bijlage die bestaat om herkomst te tonen, leverde die herkomst onleesbaar
uit. Alle poorten stonden op PASS.

### Er was geen commando dat de hele suite draaide

`package.json` kende alleen `test:seo`. Gevolg: een nieuwe laag leverde 114
groene toetsen die in **geen enkele poort** meeliepen. Niemand merkte dat, want
het getal in het eindrapport klopte — alleen niet met wat er werd gedraaid.

### Twee bronnen draaiden zonder licentiepositie

CBS Gebiedsindelingen bepaalt WELKE panden in een gebiedsrapportage zijn
geteld, en stond niet in de bronnenlijst. De licentie (CC BY 4.0, gemeten bij
de dienst zelf) verplicht tot naamsvermelding. KOOP stond niet in `BRONSLEUTEL`,
waardoor licentiepoort L1 elk document met een initiatief zou hebben geweigerd.

---

## 3. Wat er is gebouwd

De volledige, uit de code afgeleide lijst staat in
`docs/autonoom/ronde2-componenten.md` (`node scripts/inventaris.mjs --md`).
Gemeten: **211 bestanden, 88.297 regels**, verdeeld over zestien lagen.

Nieuw in deze ronde, per werkstroom:

| Werkstroom | Wat het is | Toetsen |
|---|---|---:|
| Opportunity Intelligence | acht gescheiden assen, een signaalbibliotheek, declaratieve productregels voor twaalf oplossingen en een beslisboom naar zes klantgerichte klassen | — |
| Kwalificatie | tot vier contextafhankelijke vragen, overslaan als gelijkwaardige uitgang, drie rapportageniveaus | 24 |
| Zoekintentie | tien intenties die de volgorde en de aanhef bepalen, en ronduit nee zeggen als de oplossing hier niet speelt | 17 |
| Gebied | BAG-aggregatie met dekkingspercentage per getal; zonpotentieel uitsluitend als bovengrens | 33 |
| Geografische entiteiten | vijf stelsels, entiteitsmodel met ouderketen, resolutie met MEERDUIDIG als eigen uitkomst, historie | 114 |
| Infrastructuur, wetgeving, initiatieven | drie modules op drie nieuwe registers | 258 |
| Conversie | centrale component, tien rapportagetypen AAN en vier UIT met reden | 41 |
| Programmatic SEO | entity-to-page met publicatiepoorten en een lokale pilot | 107 |
| Authority | officiële bekendmakingen ophalen, filteren, vertalen, met een poort op nalevingsbeweringen | 121 |
| Afhankelijkheden | graaf uit de code, actualiteit per dataset, invalidatieplan | 105 |
| Financieel | prijsversies met goedkeuringsstatus, lekpoort op de uitvoer | 175 |
| Privacy en schaal | bewaartermijn, verwijdering, scheiding, doorzetmeting | 75 |
| Bladkeuring | elke pagina van elke PDF meetbaar nagekeken | 14 |

## 4. De rapportagematrix

Drieëntwintig rapportages, elk met zijn technische bijlage. **23 van 23 GEREED**,
46 documenten, 698 bladen. Bladkeuring: **0 fouten, 0 punten om na te kijken**.

- Kernrapport: 9–13 bladen, mediaan 12
- Technische bijlage: 16–21 bladen, mediaan 19

### Hoe "elke pagina nagekeken" is gelezen

De opdracht vraagt een visuele controle van elke PDF-pagina. Dat is op 698
bladen niet met het oog te doen, en doen alsof het wel is gebeurd zou precies
de soort bewering zijn die dit product weigert te maken. Het is daarom in
tweeën gesplitst:

- **Alle 698 bladen zijn MEETBAAR nagekeken** door `bladkeuring.mjs`: tekst
  buiten het tekstvlak (uit de werkelijke woordrechthoeken in de PDF, niet uit
  de CSS), een blad dat alleen een voetregel draagt, bijna lege bladen, een
  losse kop onderaan, afgekapte woorden, onopgeloste waarden, getallen zonder
  duizendscheiding. Uitkomst: **0 fouten, 0 punten om na te kijken.**
- **Achttien bladen zijn met het oog bekeken**, verdeeld over acht van de
  dertien typen, plus vijf schermafdrukken van de aanvraagreis. Dat is een
  steekproef en geen volledige telling, en het staat hier als steekproef.

De verhouding is met opzet zo: elke opmaakfout van dit project is met het oog
gevonden, dus is er een meetbare controle gebouwd die dezelfde soort fout
vangt zonder te hoeven kijken. Drie fouten die alle poorten passeerden, zijn
er in de eerste run mee gevonden.

### De matrix zelf

Dertien vastgoedtypen op werkelijk gemeten adressen — elk adres is in deze
sessie gecontroleerd op gebruiksdoel, bouwjaar en dakoppervlak, zodat er geen
pand "supermarkt" heet omdat de straatnaam goed klonk. De twee
portefeuillerapportages draaien op een synthetisch voorbeeldbestand dat dat
zelf vermeldt.

Daarnaast tien vergelijkingen op hetzelfde pand (Westblaak 100 Rotterdam):

| Variant | Tekens | Verschil |
|---|---:|---|
| eigenaar, geen intentie | 25.119 | basis |
| ondernemer | 25.197 | besluitblok: u beslist niet over het dak |
| beheerder | 25.137 | idem, met de eigen formulering voor een beheerder |
| intentie zonpotentieel | 25.329 | zon vooraan, met aanhef |
| intentie laadplein | 25.322 | laden vooraan |
| intentie netcongestie | 25.364 | aansluiting en peak shaving vooraan |
| kwalificatie: niets | 25.119 | gelijk aan de basis — zoals het hoort |
| kwalificatie: drie keer ja | 25.500 | twee oplossingen worden CONCREET |
| kwalificatie: drie keer nee | 25.399 | twee oplossingen worden NIET_RELEVANT |

Alle negen verschillen nu van elkaar. In ronde 1 waren de eerste vier
teken-voor-teken identiek.

De kwalificatie verschuift de klassen, gemeten op hetzelfde pand:

| | CONCREET | KANSRIJK | COLLECTIEF | AFHANKELIJK | NIET_RELEVANT |
|---|---:|---:|---:|---:|---:|
| niets ingevuld | 0 | 5 | 4 | 3 | 0 |
| drie keer ja | **2** | 3 | 5 | 2 | 0 |
| drie keer nee | 0 | 5 | 3 | 2 | **2** |

Welke oplossingen dat zijn, is nagerekend en niet aangenomen:

- **drie keer ja** maakt *peak shaving* en *optimalisatie van de bestaande
  aansluiting* CONCREET. Wie bevestigt dat hij tegen netbeperkingen aanloopt,
  krijgt daarmee de twee oplossingen voorop die over de aansluiting gaan.
- **drie keer nee** maakt *zonnepanelen* en *noodstroom* NIET_RELEVANT.
  Zonnepanelen omdat de aanvrager zegt dat ze er al liggen; noodstroom omdat
  hij zegt dat continuïteit geen doelstelling is. Beide met de reden erbij —
  en beide zijn oplossingen die dit product zou kunnen verkopen.

## 5. Mutatieacceptatie

**Volledige set: 35 van 35 gevangen — 100 %. EINDOORDEEL PASS.**

| Groep | Gevangen | |
|---|---:|---:|
| kritiek | 25 / 25 | 100 % |
| belangrijk | 10 / 10 | 100 % |
| **totaal** | **35 / 35** | **100 %** |

De eis uit de opdracht is dat de kritieke groep op 100 % staat en de volledige
set op minstens 90 %. Beide zijn gehaald.

Elke mutatie zet met opzet een regel om waarvan dit product afhangt: de
toerekening van een dak, de weigering van jaarverbruik, de beheerpoort, een
prijs buiten zijn geldigheidsvenster, een identificatie die een pad kan worden.
De proef draait in een wegwerpkopie in `/tmp` en nooit in de werkboom — die
regel staat er sinds een eerdere ronde de honeypot uitgezet in de broncode
achterliet.

**Twee mutaties staan op overslaan**, en dat staat hier omdat een overgeslagen
mutatie een gat is als niemand hem noemt:

| | Waarom overgeslagen | Gedekt door |
|---|---|---|
| K23 | hernoemt `controleerLek` en breekt daarmee de import; dat meet niets over de toetsen | Q02 — de lekpoort volgt het prijsregister niet meer |
| B01 | hernoemt `toets` in de taalpoorten; idem | Q01 — elke treffer wordt vrijgewaard |

Q01 en Q02 zijn in deze ronde toegevoegd omdat zij hetzelfde onderwerp raken
en het GEDRAG muteren in plaats van de import. Beide worden gevangen.

**Eén dood anker gevonden en hersteld.** B08 verwees naar
`if (vast + (itemH[0] || 0) > ruimteMm)`; die variabele heet sinds de
tabelmargeronde `ruimte`. Een mutatie waarvan het anker niet meer past, muteert
niets en telt in de uitslag als overlever — hij stuurt de aandacht dus naar een
toetsgat dat er niet is.

**Eén kanttekening bij de meetwijze, en zij is nagerekend.** De proef muteert
een wegwerpkopie die bij de START wordt gemaakt; de uitslag beschrijft dus de
code op dat moment en niet de eindstand. De run begon op `9f29201` en er zijn
daarna vier commits bijgekomen.

Nagerekend met `git diff --name-only 9f29201..HEAD`: van de zestien bestanden
die de set muteert, is er GEEN ENKELE gewijzigd, en van de vijf toetsbundels
die de proef draait ook niet. Wat wel veranderde, is `cli.mjs` (de aansluiting
van de lekpoort), `financieel/index.mjs`, twee toetsbestanden buiten de bundels
en dit verslag. De uitslag geldt daarmee onverkort voor de eindstand.

## 6. Wat NIET is gedaan, en waarom

**De 448 publieke pagina's zijn niet gewijzigd.** De conversiecomponent is
gebouwd en gemeten — 423 van 448 pagina's krijgen een conversieweg — maar geen
enkele `.html` is aangeraakt. Dat raakt de live site en is een directiebesluit.

**Er is niets gepubliceerd.** De programmatic-SEO-pilot is lokaal gedraaid en
zelf nagerekend: **78 kandidaten, 9 door alle zes poorten, 0 gepubliceerd.**

| Poort | Wijst af |
|---|---:|
| P1 · is er bewijs dat iemand dit vraagt | 26 |
| P6 · is de inhoud uniek genoeg | 39 |
| P2 · heeft de pagina eigen inhoud | 25 |
| P3 · kannibaliseert hij een bestaande pagina | 19 |
| P4 · draagt de rapportage hier inhoud | 3 |
| P5 · is er een conversieweg | 3 |

De engine kan de stand GEPUBLICEERD niet bereiken: dat vraagt een regel in
`data/seo/publicatiebesluit.json` én een INDEX-regel in `data/seo/routes.json`,
en het script schrijft geen van beide. De negen gegenereerde pagina's dragen
een rode banner "LOKALE PILOT — NIET GEPUBLICEERD", `noindex, nofollow` en geen
canonical.

De negen die doorkomen zijn inhoudelijk niet leeg. De Enexis-pagina opent met
"Enexis is in 123 gemeenten de enige gemeten netbeheerder. Dit zijn de 7 vormen
waarmee u binnen uw aansluiting kunt schuiven" — een uitspraak die uit het
transportvormenregister volgt en nergens anders op de site staat. De vorige
geografische SEO-as is in deze repo aantoonbaar weerlegd (349 regiopagina's,
29 klikken), dus een engine die pagina's maakt omdat het kan, maakt aantoonbaar
waardeloze pagina's. De publicatiebeslissing is daarom het product.

**Er draait niets automatisch.** De afhankelijkheidsgraaf en het invalidatieplan
zijn aanroepbaar; er is geen cron, geen daemon, geen watcher.

**Er is geen prijs goedgekeurd.** De financiële rekenkern weigert een bedrag
zolang de prijsversie niet op GOEDGEKEURD staat, en er is in deze sessie niets
goedgekeurd. De normale uitkomst is dus een weigering met reden.

**De bladvulling is niet opgelost.** Verschillende bladen laten 30 tot 40 % wit.
Nagerekend en verklaard — 18 mm bewuste speling, ondeelbare blokken, een
minimumstaart bij berekeningen — maar niet verbeterd.

**Drie vastgoedsoorten uit de backlog zijn niet gebouwd:** woonplaats,
postcodegebied en netgebied. Het entiteitsmodel draagt er zes van de negen.

## 7. Bronnen die een klantdocument bereiken, en bronnen die dat niet doen

Gemeten over de 23 rapportages, door te kijken welke bronnaam de licentiepoort
werkelijk oploste. Dat is een andere en eerlijkere maat dan tellen welke
bestanden `RECHTEN.<sleutel>` noemen — die laatste maat gaf de
afhankelijkheidsgraaf een "ongebruikt"-lijst waar bronnen op stonden die in elk
rapport meedraaien.

| Bron | In hoeveel rapportages |
|---|---:|
| netbeheerderregister, Bestuurlijke Gebieden, CBS OData, RVO, KOOP, eigen projectregister | 23 van 23 |
| PDOK BAG WFS | 21 van 23 |
| 3DBAG | 19 van 23 |
| PVGIS | 17 van 23 |
| eigen aannames (`_eigen`) | 17 van 23 |
| CBS Gebiedsindelingen | 2 van 23 (alleen gebiedsrapportages) |
| door de aanvrager aangeleverd (`_gebruiker`) | 2 van 23 (de portefeuilles) |

**Vijf bronnen bereiken nooit een klantdocument:**

| Bron | Waarom |
|---|---|
| `ep_online` | energielabels — WACHT_OP_LICENTIE; de wetgevingsmodule zegt met zoveel woorden dat label C daardoor niet is te toetsen |
| `capaciteitskaart` | landelijke congestiekaart — WACHT_OP_LICENTIE; de netbeheerdermodule zet er een voorbehoud over in het document |
| `ibis` | bedrijventerreinenregister — adapter is `NIET_GECONFIGUREERD`, niet aangesloten |
| `pdok_locatieserver` | wél in gebruik (het adres wordt ermee gevonden) maar **niet gecrediteerd**: de uitkomst wordt aan de BAG toegeschreven. Dit is een openstaand attributiepunt, geen storing |
| `wetten_overheid` | bereikt het document wél, maar werd door een volgordefout in `BRONSLEUTEL` korte tijd aan KOOP toegeschreven. Gerepareerd en met drie toetsen vastgelegd |

Daarnaast staan negen bronnen in het register zonder adapter of module:
AHN, KvK, TenneT, NDW, GSC, TenderNed, DSO/Ozon, Enexis open data, verrijkte
BAG utiliteit en de Esri-FeatureServers. Zij zijn niet aangesloten en verversen
heeft geen zin zolang dat zo is.
