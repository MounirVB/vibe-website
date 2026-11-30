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

Zie `docs/autonoom/ronde2-componenten.md` voor de volledige, uit de code
afgeleide lijst. In het kort, per laag:

*(wordt ingevuld uit `node scripts/inventaris.mjs --md`)*

---

## 4. De rapportagematrix

*(wordt ingevuld)*

---

## 5. Mutatieacceptatie

*(wordt ingevuld)*

---

## 6. Wat NIET is gedaan, en waarom

*(wordt ingevuld)*

---

## 7. Bronnen die niet zijn aangesloten

*(wordt ingevuld)*
