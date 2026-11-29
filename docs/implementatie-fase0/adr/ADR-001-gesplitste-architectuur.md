# ADR-001 — Gesplitste architectuur: statische ingang, dynamische motor

**Status:** vastgesteld door de directie (besluit AF-6, optie A)
**Datum:** 29 november 2026
**Context:** de keuze was in het onderzoek benoemd maar niet verzoend; dit ADR legt hem vast.

## De botsing die opgelost moest worden

Gemeten in deze repo:

| meting | uitkomst |
|---|---|
| `railpack.json` | `provider = staticfile` — sluit `api`, `data`, `scripts`, `intelligence` uit |
| `GET /data/seo/routes.json` live | **404** |
| het enige formulier (`contact.html`) | post naar **`dashboard.vibeenergy.nl`** |
| `dashboard.vibeenergy.nl` | draait **dynamisch op Railway**, met het live leadkoppelvlak |

Twee eisen stonden naast elkaar zonder dat de botsing benoemd was: de bouw moet
reproduceerbaar zijn uit gecommitte data (geen runtime-database), en er moet een
**dynamisch** vastgoedrapport komen met uploads en deelbare links. Dat kan niet allebei op een
statische host.

## Het besluit

**De statische site blijft de ingang. Het dashboard wordt de motor.**

| laag | verantwoordelijk voor | technisch |
|---|---|---|
| `www.vibeenergy.nl` | SEO, GEO, publieke pagina's, kennisbank, productpagina's, regio- en vastgoedpagina's, conversieformulieren | statisch, gegenereerd uit `data/` + `data/inhoud/`, gecommit |
| beveiligde publieke API | adresvalidatie, gebiedsselectie, toegestane dataverzoeken, rapportaanvraag, leadregistratie, rapportagestatus, formuliervalidatie, misbruikpreventie | bestaat al: `POST dashboard.vibeenergy.nl/api/public/site/lead` |
| dynamische acquisitiemotor | centrale datalaag, bronadapters, ingestion, geo- en vastgoedmatching, rapportagemodules, PDF, dataversies, actualisatiejobs, leadverrijking, CRM | het dashboard op Railway |

**Dit is geen nieuwe infrastructuur.** Alle drie de lagen staan er al; wat ontbrak was de
vastlegging dat ze zo bedoeld zijn.

## Wat dit in deze fase heeft opgeleverd

Het eerste bewijs dat de splitsing werkt staat al in de code: het formulier op
`/energieadvies` is **statisch gegenereerd** en post naar de **dynamische** API. De
conversiepropositie wordt in de statische laag bepaald (`scripts/seo/lib/conversiepropositie.mjs`)
en als `lead_type` plus `metadata.propositie` aan de motor doorgegeven. De statische laag weet
niets van het CRM; de motor weet niets van de paginageneratie.

## Gevolgen

1. **De statische laag mag nooit een runtime-afhankelijkheid krijgen.** Elke dataregel die een
   pagina nodig heeft, staat als gecommit exportbestand in `data/`. Dat is wat de bouw
   reproduceerbaar houdt en wat `git archive` + een verse build laat werken.
2. **De publieke API is de enige brug.** Geen directe databasetoegang vanuit de site, geen
   interne dashboardfunctionaliteit op een publiek pad, geen klant- of projectdata in de
   statische laag.
3. **Monitoring, logging en back-up horen bij de motor**, niet bij de site. De site is een
   artefact en kan altijd opnieuw worden gebouwd; de motor draagt staat.
4. **`robots.txt` moet de publicatienaamruimte vrijlaten.** Nu staat er `Disallow: /data/`, en
   dat is juist zolang `data/` bouwinvoer is. Zodra er een publieke datanaamruimte komt, moet die
   **buiten** `/data/` liggen — anders kost het het product zijn citeerbaarheid, voor Google én
   voor AI-crawlers. **Nog niet opgelost; zie het blokkaderegister.**

## Afgewezen alternatieven

| optie | waarom niet |
|---|---|
| **B — alles dynamisch** | zet reproduceerbaarheid en 431 bestaande URL's op het spel voor een probleem dat de gesplitste vorm al oplost |
| **C — alles statisch** | schrapt het dynamische rapport, de portefeuille-upload en de deelbare links. Dat is scopeverlies en vraagt een `VERVALLEN`-besluit van de directie |
