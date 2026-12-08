# Eén actie voor de directie — het repository-secret `UITGIFTE_TOKEN`

§3 van `docs/strategisch-dossier/21-opdracht-directiegoedkeuring-autonoom.md`:
*"Wanneer een fine-grained PAT aantoonbaar noodzakelijk blijft, registreer dan
één concrete gebruikersactie met de exacte minimale benodigde rechten en
configuratie-instructies."*

Dit bestand is die registratie. Het beschrijft **één** actie van ongeveer twee
minuten. Alles eromheen is gebouwd, gemeten en staat klaar.

---

## Waarom dit niet zelf op te lossen is

**GitHub biedt geen API om een personal access token aan te maken.** Een PAT
komt uitsluitend uit de webinterface, onder het account van de eigenaar. Er is
dus geen opdracht, geen `gh`-commando en geen REST-aanroep die dit kan doen.

**Het token in mijn sessie is geen alternatief.** Dat is een `gho_`-token van
de GitHub CLI met de scopes `gist`, `read:org`, `repo` en `workflow` — een breed
gebruikerscredential over **alle** repositories van het account. Dat in één
repository-secret zetten is het tegenovergestelde van wat
`intelligence/docs/AUTONOME-NIEUWSPUBLICATIE.md` §5.2 eist (fine-grained, één
repository, vier smalle rechten) en zou de productiebeveiliging verzwakken.
Daarom is dat niet gedaan.

**De omweg is wél gebouwd en is niet genoeg voor deze keten.** Een push of pull
request die met de ingebouwde `GITHUB_TOKEN` wordt gemaakt, start geen
workflows; daarom dispatcht `.github/workflows/brondata.yml` de kwaliteitspoort
zelf en meet hij of er een run bijkomt. Dat werkt voor de brondatastroom. De
uitgiftestroom in `.github/workflows/uitgifte.yml` doet méér dan pushen — zij
opent een pull request, wacht op de drie verplichte checks en mergt — en voor
dat deel is een eigen credential nodig.

---

## Wat er GEMETEN is, en wat er dus al werkt

Gemeten op 8 december 2026 met een droge ronde
(`gh workflow run uitgifte.yml --ref main -f droog=true`, run 48143277493):

| onderdeel | uitslag |
|---|---|
| workflow geregistreerd op `main` | ja, `uitgifte.yml` en `poort.yml` |
| `workflow_dispatch` beschikbaar | ja, met `droog` als invoer, standaard aan |
| OIDC-authenticatie naar de productie-API | **geslaagd** — stap 1 t/m 3 draaien zonder enig secret |
| `/machine/uitgifte` antwoordt | ja, met een inhoudelijke stopreden |
| de drie verplichte checks die de keten leest | gelijk aan de branchbescherming op `main` |
| OIDC-allowlist op `vibe-intel-api` | alle drie de verplichte waarden staan er |

**De keten stopt op TWEE onafhankelijke gronden, en de token is er maar één:**

1. **Beleid (database).** De droge ronde meldt letterlijk:
   `STOP beleid_uit — beleid 'v1-propose-only': auto_publiceren_aan=false,
   auto_uitgifte_aan=false. Beide moeten AAN staan, en beide staan standaard uit
   (migratie 0058)`. Dit is een redactioneel besluit en geen defect: zolang dit
   zo staat, stelt de machine voor en publiceert zij niet.
2. **Credential.** Elke níet-droge ronde valt op stap 1 met
   `HALF geconfigureerd. Ontbrekend: UITGIFTE_TOKEN.` Van de laatste twaalf
   geplande runs is er geen enkele verder gekomen. Dat is fail-closed en dus
   correct gedrag.

Zonder actie 1 publiceert de keten niets, ook niet met het token. Zonder actie 2
komt zij niet eens tot het punt waarop beleid 1 iets betekent.

---

## DE ACTIE — exact, minimaal, en in deze volgorde

### Stap 1 · maak het token (ongeveer 90 seconden)

Ga naar **github.com → Settings → Developer settings → Personal access tokens →
Fine-grained tokens → Generate new token**.

| veld | waarde |
|---|---|
| Token name | `vibe-uitgifte` |
| Resource owner | `MounirVB` |
| Expiration | maximaal 90 dagen (korter mag; dan vaker vernieuwen) |
| Repository access | **Only select repositories** → uitsluitend `MounirVB/vibe-website` |

Repository permissions — **vier**, en geen vijfde:

| recht | stand | waarvoor |
|---|---|---|
| Contents | **Read and write** | de branch pushen en daarna verwijderen |
| Pull requests | **Read and write** | de pull request openen en mergen |
| Checks | **Read** | de conclusie van de drie verplichte checks lezen |
| Metadata | **Read** | verplicht door GitHub, wordt automatisch aangezet |

**Niet** aanzetten: Actions, Secrets, Administration, Workflows, Environments,
Deployments, Packages. Geen enkel account-recht (de kolom
"Account permissions" blijft volledig leeg).

### Stap 2 · zet het als repository-secret (ongeveer 20 seconden)

In een terminal in deze repository:

```
gh secret set UITGIFTE_TOKEN --repo MounirVB/vibe-website
```

Het commando vraagt de waarde op `stdin` en echoot haar niet. Plak het token en
sluit af met Enter. **Zet de waarde niet in een commando-argument** — dan staat
zij in de shellgeschiedenis en in de procesnamen.

Controleren (dit toont namen, nooit waarden):

```
gh secret list --repo MounirVB/vibe-website
```

Verwacht: één regel, `UITGIFTE_TOKEN`.

### Stap 3 · laat de keten het zelf bewijzen

```
gh workflow run uitgifte.yml --ref main -f droog=true
```

Verwacht: dezelfde droge ronde als hierboven, nu met
`stand van deze ronde: droog=ja, schrijven toegestaan: nee` en géén melding over
een halve configuratie. Daarmee is de token gemeten zonder dat er iets wordt
gepubliceerd.

### Stap 4 · pas als u de machine wilt laten publiceren

Dit is een **redactioneel** besluit en staat los van stap 1 tot 3. Het beleid
`v1-propose-only` moet dan `auto_publiceren_aan` én `auto_uitgifte_aan` op true
krijgen; de database weigert uitgifte-zonder-autogoedkeuring via de constraint
`publicatiebeleid_uitgifte_vereist_autogoedkeuring`. Zie
`intelligence/docs/AUTONOME-NIEUWSPUBLICATIE.md` paragraaf 6 voor de precieze
weg, en paragraaf 4 voor de vijf stopcondities die daarna nog gelden —
waaronder een dagplafond van drie publicaties en een stroomonderbreker na drie
opeenvolgende fouten.

---

## Wat er NIET bij deze actie hoort

* Geen token in een bestand, een commit, een log, een rapportage of een
  chatbericht. `gh secret set` via `stdin` is de enige weg die hier wordt
  beschreven, en met reden.
* Geen bredere rechten "voor het gemak". De vier hierboven zijn precies wat
  `uitgifte.yml` aanroept; alles erboven vergroot de schade van een lek zonder
  iets mogelijk te maken.
* Geen klassiek (classic) PAT. Die zijn niet per repository te begrenzen.
* Geen verlenging van de houdbaarheid buiten 90 dagen. Verloopt het token, dan
  valt de keten weer fail-closed terug op stap 1 — dat is zichtbaar en
  herstelbaar, en dus de juiste uitkomst.
