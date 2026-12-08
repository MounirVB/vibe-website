# Ronde 2 tegen ronde 1 — wat er meetbaar is veranderd

§73 vraagt een meetbare vergelijking met de vorige ronde. Dit document geeft
die, met per getal de meetwijze erbij.

## De grens tussen de twee rondes

Ronde 1 eindigde bij commit **`90bcc74`** — "De mutatieproef wacht nog drie
minuten op een bundel, geen tien". De commit erna (`f5c92c0`, Opportunity
Intelligence) is de eerste van ronde 2 en volgt op de directiebrief.

Die grens is een keuze en geen feit: er staat geen markering in de repo. Zij is
zo gelegd omdat de eerste ronde-2-opdracht (acht gescheiden assen) daar begint.
Elk getal hieronder is `90bcc74..HEAD`, zodat de keuze narekenbaar is.

## Omvang

| | Ronde 1 (bij `90bcc74`) | Nu | Meetwijze |
|---|---:|---:|---|
| Commits in de ronde | — | 13 | `git rev-list --count 90bcc74..HEAD` |
| Gewijzigde bestanden | — | 82 | `git diff --shortstat` |
| Nieuwe bestanden | — | 56 | `git diff --name-status \| grep ^A` |
| Regels productiecode erbij | — | 13.912 | `git diff --numstat` op `.mjs`/`.js`, zonder toetsen |
| Regels toetsen erbij | — | 7.958 | idem, alleen toetsbestanden |
| Toetsbestanden | 18 | 37 | `git ls-tree -r --name-only` |

Verhouding toetsen : productiecode is **1 : 1,75**. Dat is geen doel op
zichzelf; het staat hier omdat de belangrijkste vondsten van deze ronde
juist in de ONGETOETSTE naden zaten — zie het eindverslag.

## Het rapportageproduct

| | Ronde 1 | Nu | Meetwijze |
|---|---:|---:|---|
| Modules in `MODULES` | 10 | 14 | geteld in `modules.mjs` op beide commits |
| Bronnen met licentiepositie in `RECHTEN` | 12 | 15 | geteld in `bronnen.mjs` op beide commits |
| Kernrapport en bijlage gescheiden | nee | ja | — |

De vier nieuwe modules zijn: infrastructuur (wat de netbeheerder hier
aanbiedt), wetgeving (welke verplichting hier kan gelden en welk gegeven dat
beslist), initiatieven (wat er in dit gebied speelt) en gebied (dit gebied in
cijfers).

De drie nieuwe bronposities zijn `cbs_gebiedsindelingen` (CC BY 4.0, gemeten
bij de collectiewortel van de dienst), `koop_sru` (CC0 1.0, vastgesteld in een
eerdere meetronde) en de correctie op het netbeheerderregister.

## Wat deze ronde aan het product toevoegt dat ronde 1 niet had

1. **De rol verandert de inhoud.** Gemeten verschil op Westblaak 100: in ronde 1
   waren de rapportages voor eigenaar en ondernemer identiek op het
   rapportnummer na; nu draagt de huurdersvariant een eigen besluitblok.
2. **De zoekintentie verandert de volgorde en de aanhef**, en zegt ronduit nee
   als de oplossing waarvoor iemand kwam hier niet speelt.
3. **De optionele kwalificatie**: tot vier contextafhankelijke vragen, met
   overslaan als gelijkwaardige uitgang.
4. **Een gebiedsrapportage met echte cijfers** in plaats van een gemeenteprofiel.
5. **Een meetbare bladkeuring** die elke pagina van elke PDF nakijkt.

## Wat er NIET beter is geworden

- **De bladvulling.** Verschillende bladen laten 30 tot 40 % wit. Dat is
  nagerekend en verklaard (18 mm bewuste speling, ondeelbare blokken, een
  minimumstaart bij berekeningen), maar niet opgelost.
- **De dekking van de twaalf oplossingen.** Hoeveel oplossingen CONCREET
  worden, hangt aan gegevens die dit product met opzet niet vraagt. Daar is
  deze ronde geen doorbraak in geweest, en dat is ook de bedoeling: de
  kwalificatielaag verschuift dat, de rapportage niet.
- **De 448 publieke pagina's.** De conversiecomponent is gebouwd en gemeten,
  maar geen enkele pagina is gewijzigd.
