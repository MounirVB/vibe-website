# Vibe Acquisition Engine — autonome ontwikkelronde 2

**Beginstand:** `90bcc74` · **Eindstand:** zie `01-eindverslag.md`
**Gewerkt:** lokaal, in één werkboom, zonder directiebeslissingen

---

## In één alinea

Deze ronde heeft de rapportage leren reageren op wie hem aanvraagt en waarom.
De rol van de aanvrager en de zoekintentie waarmee hij binnenkomt veranderen nu
werkelijk de inhoud — in ronde 1 deden zij letterlijk niets, en dat is gemeten
en niet vermoed. Er is een gebiedsrapportage met echte cijfers bijgekomen
(93.276 panden in Arnhem, bouwjaarverdeling over 99,9 %), een optionele
kwalificatielaag die je mag overslaan, een module die laat zien wat er in een
gebied speelt, en een bladkeuring die elke pagina van elke PDF nameet. Daarnaast
zijn zeven werkstromen parallel gebouwd — geografische entiteiten, programmatic
SEO, een Authority-product, een afhankelijkheidsgraaf, een financiële rekenkern
met lekpoort, mutatieacceptatie en privacyvoorzieningen — en elk daarvan is
door een onafhankelijke controleur nagerekend.

**Wat er niet is gebeurd:** geen push, geen merge, geen deployment, geen
DNS-wijziging, geen productiedatabase, geen e-mail naar een echt adres, geen
betaalde dataset, geen gepubliceerde pagina, geen verzonnen prijs, geen
databron gebruikt zonder vastgelegd gebruiksrecht.

---

## Lees dit als u weinig tijd heeft

Twee stukken, in deze volgorde:

1. **`01-eindverslag.md`, paragraaf 2** — de zes fouten die deze ronde zichtbaar
   heeft gemaakt. Zij zeggen meer over de staat van het systeem dan de 13.912
   nieuwe regels code. De kortste samenvatting: *vier van de belangrijkste
   gebreken waren naden tussen twee lagen die elk hun eigen toetsen groen
   hadden.*
2. **`02-vergelijking-met-ronde-1.md`** — wat er meetbaar is veranderd, met de
   meetwijze per getal.

---

## Wat u in deze map vindt

| Map / bestand | Wat het is |
|---|---|
| `00-LEES-DIT-EERST.md` | dit blad |
| `01-eindverslag.md` | wat er is gebouwd, wat er is gemeten, wat er níét is gelukt |
| `02-vergelijking-met-ronde-1.md` | de meetbare vergelijking die §73 vraagt |
| `03-softwarecomponenten.md` | elke component, afgeleid uit de code op het moment van draaien |
| `rapportages/` | 23 rapportages: dertien vastgoedtypen, twee rollen, drie zoekintenties, drie kwalificatievarianten en twee eerlijke "nee"-gevallen — elk met zijn technische bijlage |
| `meetrapporten/` | de ruwe uitvoer van elke proef, ongefilterd |
| `schermen/` | schermafdrukken van de aanvraagreis, desktop en mobiel |
| `MANIFEST.txt` | elk bestand met zijn SHA-256 |

---

## Hoe u dit kunt narekenen

Elk getal in deze stukken draagt zijn meetwijze. De drie die het snelst te
controleren zijn:

```
node scripts/toets.mjs              # alle toetsen, met een telling per map
node scripts/inventaris.mjs         # elke component, uit de code afgeleid
node scripts/rapport/keur-bladen.mjs <map met PDFs>
```

En het manifest:

```
shasum -a 256 <bestand>             # moet overeenkomen met MANIFEST.txt
```

---

## Wat er op uw besluit wacht

Deze ronde heeft bewust niets gedaan wat onomkeerbaar is. Vier dingen liggen
klaar en vragen een besluit; zij staan uitgewerkt in `01-eindverslag.md`.

1. **De 448 publieke pagina's.** De conversiecomponent is gebouwd en gemeten —
   423 pagina's krijgen een weg, tien rapportagetypen staan AAN en vier UIT met
   reden. Geen enkele pagina is gewijzigd, want dat raakt de live site.
2. **De programmatic-SEO-pilot.** Kandidaten, publicatiepoorten en een lokale
   pilot liggen er. Publiceren is een directiebesluit, en de vorige
   geografische SEO-as is in deze repo aantoonbaar weerlegd.
3. **Automatische dataverversing.** De afhankelijkheidsgraaf en het
   invalidatieplan zijn er; er draait met opzet niets. Een proces dat uit
   zichzelf bronnen bevraagt, hoort niet te beginnen zonder dat iemand dat
   heeft besloten.
4. **De financiële rekenkern.** Prijsversies met een goedkeuringsstatus en een
   lekpoort op de uitvoer. Er is in deze sessie niets goedgekeurd, dus de
   normale uitkomst is een weigering — en dat hoort zo tot er een vastgestelde
   prijslijst ligt.
