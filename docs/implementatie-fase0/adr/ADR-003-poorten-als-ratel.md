# ADR-003 — Een nieuwe poort is een ratel op de gemeten stand, geen absolute eis

**Status:** doorgevoerd (commit `ccb8fcf`)
**Datum:** 29 november 2026

## Waarom dit een besluit is en geen detail

De zestien bestaande poorten keurden **vorm**: is het uniek, is er een bron, is de link geldig.
Geen enkele keurde of een zin iets zegt dat **waar** is. Daardoor stond `/regios` maanden live met
een onjuiste bewering onder een groene keten.

Bij het dichten van dat gat deed zich meteen de vraag voor hoe streng een nieuwe poort mag zijn.
Twee gemeten standen maken dat concreet:

| grootheid | gemeten stand |
|---|---|
| pagina's die één titelskelet delen, na normalisatie van plaatsnaam en getal | **339 van 431** |
| mediaan eigen materiaal op een regiopagina | **7,6 %** |

Een poort die eist dat titels ná normalisatie uniek zijn, keurt bij invoering **339 bestaande
pagina's af**. Zo'n poort wordt uitgezet. Dan is er niets.

## Het besluit

**Een nieuwe poort wordt ingevoerd als ratel op de gemeten nulstand: de drempel is de huidige
waarde, en die mag alleen beter worden.**

Concreet in `audit.mjs`, poort 18:

```js
const MAX_TITEL_SKELETTEN = 339;
const MAX_H1_SKELETTEN = 343;
```

Die twee getallen zijn de meting van 29 november 2026 ná de claimreparatie. Een pagina erbij in
de dominante groep laat de poort falen. Verhogen mag, maar vraagt een expliciete reden in de
commit — want het betekent dat de site méér op zichzelf gaat lijken.

## Twee regels die hierbij horen

**1 · Een poort die nul gevallen vindt, MELDT dat.**

Poort 17 geeft `advies` wanneer `getoetst === 0`:

> *"geen enkele samengestelde claim matchte het patroon — controleer of het patroon de huidige
> formuleringen nog dekt"*

Zonder die regel is een gebroken patroon niet te onderscheiden van een schone site, en meet een
groene poort niets.

**2 · Een poort is pas bewezen wanneer hij een bekende fout afkeurt.**

Drie mutatiescenario's in `qa-vijandig.mjs`, elk met de gemeten fout als bron:

| scenario | verwacht |
|---|---|
| de provinciezin claimt meer gemeenten dan er projecten zijn | poort 17 rood |
| een opsomming heeft minder leden dan de telling zegt | poort 17 rood |
| nog een pagina krijgt hetzelfde titelskelet | poort 18 rood |

Gemeten: **VIJANDIGE QA = PASS (20/20 scenario's vingen hun defect).**

Het derde scenario viel bij de eerste poging om op *"de `<title>` is niet gevonden"*: de
provinciepagina's **dragen het dominante skelet al**, dus de mutatie veranderde niets. Het mikt nu
op een kennis-, toepassing- of sectorpagina en gebruikt de naam van een **niet-gepubliceerde**
gemeente — anders wordt de string een exacte duplicaat en vuurt poort 12 in plaats van 18, en dan
bewijst het scenario niets over de nieuwe poort.

## Gevolg voor de poortinventaris

`POORTINVENTARIS` ging van 16 naar 18, met de reden in het bestand — zoals de controle daar zelf om
vraagt. De proefpoort die het harnas gebruikt om zichzelf te toetsen heette ook `17` en is
omgenummerd naar **99**: twee rijen die met hetzelfde getal beginnen maken de regex die ze
onderscheidt onbetrouwbaar.
