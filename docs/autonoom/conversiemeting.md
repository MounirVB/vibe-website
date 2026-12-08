# Conversiewegen op de publieke site — gemeten 30 november 2026

Deze meting is gedaan bij het aansluiten van de nieuwe aanvraagreis, en zij
corrigeert een eerdere eigen meting die fout was.

## Wat ik eerst mat, en waarom dat fout was

Ik zocht op `id="aanvraag"` en vond **1 van 448 pagina's**. Daaruit zou volgen
dat de site vrijwel geen conversieweg heeft. Dat klopt niet: `id="aanvraag"`
staat alleen op `energieadvies.html`, de pagina die het FORMULIER draagt. De
andere pagina's linken ernaartoe met
`/energieadvies?van=<pad>&p=<soort>#aanvraag`.

Een patroon dat het doel meet in plaats van de verwijzing, telt de verwijzingen
niet. Dit staat hier omdat het bijna in een directiestuk belandde.

## De juiste stand

| | pagina's |
|---|---|
| publieke HTML-pagina's in deze repository | 448 |
| leiden naar `/energieadvies#aanvraag` | 350 |
| verwijzen alleen naar `/contact` | 82 |
| hebben geen van beide | 16 |
| verwijzen naar de nieuwe aanvraagreis `/aanvraag/` | **0** |

Het commando:

```sh
PUB=$(find . -name "*.html" -not -path "./node_modules/*" -not -path "./api/*" \
  -not -path "./uitvoer/*" -not -path "./docs/*" -not -path "./intelligence/*" \
  -not -path "./beheer/*" -not -path "./aanvraag/*")
echo "$PUB" | xargs grep -l "#aanvraag" | wc -l
```

## De zestien zonder conversieweg

`oplossing-subsidies`, `netcongestie-check`, `oplossing-exploitatie`,
`waarom-vibe`, `netcongestie-oplossen`, `laadplein-zonder-verzwaring`,
`oplossing-energielabel`, `energielabel-verhogen` en acht andere.

Daar zitten hoog-intentionele pagina's tussen. Ook `index.html` heeft geen
directe leadknop — alleen `/contact` en "Bekijk projecten".

## Waarom de nieuwe reis nergens is aangesloten

Niet uit onzorgvuldigheid. De bestaande trechter belooft *"u hoort binnen twee
werkdagen van ons"*; de nieuwe levert binnen seconden een rapportage van
vijftien bladen. Die belofte omzetten verandert wat de bezoeker verwacht, wat
sales krijgt en wat er in het CRM landt. Dat is een propositiewijziging en geen
koppeling, en hij hoort bij de directie.
