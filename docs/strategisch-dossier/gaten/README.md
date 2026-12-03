# Het gatenregister — §5, §22 en de verduidelijking van de directie

**Status:** SAMENGESTELD uit 28 dekkingsanalyses (workflow `wf_bd1846b8-575`,
3 december 2026). `register.json` draagt elk ruw gat met zijn herkomst;
`clusters.json` draagt de ontdubbelde vorm. Beide zijn machineleesbaar, zodat
een telling niet met de hand hoeft.

## De ontdubbeling, met traceerbaarheid

| | aantal |
|---|---|
| ruwe gaten uit de 28 analyses | 303 |
| na clusteren op betekenis | 289 |
| ontdubbeld | 14 |
| zelfstandig uitvoerbaar | 256 |
| niet zelfstandig | 33 |

**Ontdubbeld op BETEKENIS en niet op tekst.** Een eerste poging op
genormaliseerde tekst leverde nul dubbelingen: elke agent schreef zijn eigen
formulering, dus letterlijk gelijke gaten bestaan niet. De clustering gebruikt
daarom een tokenoverlap (Jaccard ≥ 0,20) over `wat` plus `toelichting`. De
MEDIANE overlap tussen willekeurige gatenparen is 0,032 — de 289 clusters zijn
dus echt verschillende items en geen herformuleringen van elkaar.

**De traceerbaarheid blijft volledig.** Elk cluster draagt de id's van zijn
leden (`leden`), en elk lid staat met zijn eigen onderdeel, requirement-lijst,
soort en toelichting in `register.json`. Niets is samengevoegd zonder spoor.

## Elf clusters waarin de lezers elkaar TEGENSPREKEN

Dit is de belangrijkste uitkomst van de ontdubbeling, en zij is geen
boekhouding. In elf clusters noemen twee lezers een ANDER GETAL voor hetzelfde
onderwerp:

- §8 niveau 3: *"tien van de twintig onderwerpen"* tegenover *"negen van de
  twintig"*
- §24 publicatiecontroles: *"vijf van de twaalf ontbreken"* tegenover *"zeven
  van de twaalf ontbreken"*
- §40/§41 dashboard: *"twaalf van de negentien"* tegenover *"zes van de
  twaalf"* — twee verschillende noemers voor twee verschillende paragrafen

**Een tegenspraak wordt niet opgelost door het gunstigste getal te kiezen.** Zij
wordt gemeten. Elk van de elf is daarom belegd bij de werkstroom die het
onderwerp uitvoert, met de opdracht het aantal zelf na te meten en de
afwijking te benoemen. Dat de twee lezers onafhankelijk van elkaar een ander
getal kregen, is precies de reden dat §14 om onafhankelijke hertests vraagt.

## De 33 niet-zelfstandige clusters

Zij staan apart in `clusters.json` met `zelfstandig: false`. §26 stelt de eis
scherp: een omvangrijke reparatie, een architectuurkeuze en een ontbrekende
lokale implementatie zijn **geen** externe blokkade. Alleen aantoonbaar
ontbrekende externe toegang (12 clusters) of juridische
toestemming (13 clusters) mag die naam dragen, en elk van hen moet
de exacte afhankelijkheid noemen. Dat wordt per cluster onderbouwd in
`docs/strategisch-dossier/externe-blokkades.md`.

## Hoe dit wordt uitgevoerd

De clusters zijn naar requirementfamilie gegroepeerd in werkstromen, zodat elke
werkstroom een samenhangend gebied met een disjuncte bestandsverzameling heeft.
Dat is dezelfde opzet als de reparatieronde van §4, waar nagemeten nul overlap
tussen tien gelijktijdige worktrees bleek.
