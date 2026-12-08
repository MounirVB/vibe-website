# Strategisch dossier — Vibe Acquisition Engine

**Dit dossier bestaat omdat de opdracht één keer uit de actieve context is
verdwenen.** In Autonomous Round 3 was de oorspronkelijke opdracht van 93
onderdelen halverwege niet meer beschikbaar, en de eisenmatrix van die ronde
moest daarom vaststellen dat zij de §-nummering niet kon reproduceren zonder
eisentekst te verzinnen. De directieopdracht van de Final Completion-ronde
noemt dat expliciet: *"Dat mag niet opnieuw gebeuren."*

Alles wat een volgende sessie nodig heeft om de opdracht voort te zetten
zonder opnieuw te onderzoeken, staat hier op schijf.

---

## De bestanden in dit dossier

| bestand | wat erin staat | herkomst |
|---|---|---|
| `01-opdracht-final-completion.md` | de volledige Final Completion-opdracht, **letterlijk** | aangeleverd als bericht, hier integraal overgenomen |
| `02-opdracht-ronde3-gereconstrueerd.md` | de Round 3-opdracht, **gereconstrueerd** | niet meer beschikbaar als tekst; functioneel herleid uit code, commits en dossiers |
| `03-strategic-baseline.md` | de Strategic Baseline en de architectuurbesluiten | samengesteld uit ADR's, code-koppen en bestaande dossiers |
| `04-directiebesluiten.md` | alle genomen en vastgelegde directiebesluiten | commits, releasevoorwaarden, vlaggenbestanden |
| `05-externe-afhankelijkheden.md` | elke ontbrekende toegang, met wat erachter wacht | gemeten |
| `REQUIREMENTS.md` | **de centrale requirementsmatrix** — één matrix, geen concurrerende backlogs | samengesteld |
| `VOORTGANG.md` | de persistente voortgangsadministratie (§69) | bijgehouden per werkstroom |

---

## De harde regel van dit dossier

**Wat gereconstrueerd is, heet gereconstrueerd.** De Final
Completion-opdracht zegt letterlijk: *"Claim niet dat een gereconstrueerde tekst
de letterlijke oorspronkelijke opdracht is."* Elk bestand hierboven draagt
daarom in zijn kop één van twee merken:

- **LETTERLIJK** — de tekst zoals zij is aangeleverd, woord voor woord.
- **GERECONSTRUEERD** — functioneel herleid uit wat er in de repository staat.
  Niet de oorspronkelijke formulering, en nooit als citaat te gebruiken.

Een derde categorie bestaat niet. Wat niet te herleiden was, staat als
**NIET BESCHIKBAAR** met de reden erbij.

---

## Waar de waarheid staat

| vraag | waar het antwoord staat | niet hier |
|---|---|---|
| wat moet er gebeuren | `REQUIREMENTS.md` | — |
| wat is er al gedaan | `REQUIREMENTS.md`, kolom status + bewijs | `VOORTGANG.md` is een logboek, geen statusregister |
| waar sta ik nu | `VOORTGANG.md`, de laatste regel | — |
| wat mag ik niet doen | `01-opdracht-final-completion.md` §5 | — |
| wat kan ik niet doen | `05-externe-afhankelijkheden.md` | — |
| wat blokkeert productie | `../RELEASE-VOORWAARDEN.md` | dit dossier |

`docs/autonoom/backlog.mjs` blijft bestaan als **historisch** register van de
55 taken uit ronde 1 en 2, met hun gemeten status. Het is géén tweede backlog:
`REQUIREMENTS.md` verwijst ernaar met de taak-id's en is de enige plek waar een
eindstatus wordt vastgesteld.
