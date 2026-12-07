# DE TOESTAND VÓÓR DE OMZETTING — 7 december 2026

**Status van dit document:** EIGEN METING, geschreven op 7 december 2026. Elke waarde hieronder is
in die sessie gemeten met `railway status --json`, `railway variables --json`, `curl` en
`git diff --stat`; er is niets gereconstrueerd, niets uit een eerder document overgenomen en niets
geschat. Waar een stand niet te meten was, staat dat erbij. Het document is geschreven VOORDAT er
één dienst was omgezet, zodat de terugweg narekenbaar is en niet uit het geheugen moet komen.

> §2 van `07-opdracht-definitieve-toestemming.md`: *"Leg vóór iedere wijziging
> vast: huidige branch, huidige deployment, huidige configuratie, healthstatus,
> afhankelijkheden, rollbackmogelijkheid."*
>
> Dit bestand is die vastlegging. Hij is geschreven VOORDAT er één dienst is
> omgezet, zodat de terugweg narekenbaar is en niet uit het geheugen moet komen.
> Alle waarden hieronder zijn gemeten met `railway status --json` en met
> `curl`, niet overgenomen uit een eerder document.

## De releasetak

| | |
|---|---|
| **tak** | `release/productie-20261207` |
| **commit** | `64000c2c5dc2f61da500c1a426181259bd72769b` |
| **gebouwd uit** | `652acc86e530` op `impl/fase1-rapportengine-20261129` |
| **vorm** | wortelcommit, 0 ouders, 2.577 bestanden |
| **keuring** | zeven controles GOED (`scripts/release/schonebranch.mjs`) |
| **main** | ONGEMOEID op `a0534318`, vóór en na de push gemeten |

## De zes diensten, zoals zij er nu staan

Alle vijf codediensten draaien uit repo `MounirVB/vibe-website`, tak **`main`**,
commit **`a0534318`**, deploymentstatus **SUCCESS**. Geen enkele dienst draagt
een healthcheckpad in zijn Railway-configuratie.

| dienst | rootDir | startcommando | deployment | replicas |
|---|---|---|---|---|
| `vibe-website-api` | `api` | (default → `node server.js`) | `cef0cfb2` | — |
| `vibe-website` | (wortel) | (default) | `1684ccd6` | — |
| `vibe-intel-worker` | `intelligence` | `npm run worker` | `c6c438ea` | 1 |
| `vibe-intel-planner` | `intelligence` | `npm run planner` (CRON `0 * * * *`) | `089152ee` | 1 |
| `vibe-intel-api` | `intelligence` | `npm run dashboard` | `efa40f4f` | 1 |
| `Postgres` | — | image `postgres-ssl:17` | `2ccd3a0f` | 1 |

**Postgres draagt geen repo en geen branch.** §2 zegt met zoveel woorden geen
databasedienst te wijzigen die niet van de Git-branch afhangt; deze dienst wordt
dus niet aangeraakt en staat hier alleen om vast te leggen dat dat een BESLUIT
is en geen vergetelheid.

## Healthstatus vóór de omzetting

| meting | uitkomst |
|---|---|
| `vibe-website-api` `/health` | **200** `{"ok":true}` in 0,57 s |
| `vibe-website-api` `/` | 404 — die route bestaat op `main` niet |
| `vibe-intel-api` `/` | 302 — doorverwijzing naar de aanmelding |
| `www.vibeenergy.nl/` | **200** in 0,73 s |
| `www.vibeenergy.nl/contact` | **200** in 0,70 s |

De drie 404's en de 302 zijn de normale toestand van `main` en geen storing:
`main`'s `api/server.js` biedt precies drie routes aan (`/health`,
`/api/brochure`, `/__stub/sent`).

## Wat de release per dienst verandert

Gemeten met `git diff --stat origin/main release/productie-20261207` per
buildwortel.

| dienst | wijziging in zijn buildwortel | omzetten? |
|---|---|---|
| `vibe-website-api` | **70 bestanden**, +31.680 regels. `api/server.js` gaat van 3 naar 9 routehouders; de hele rapportagemotor, de faalgesloten productiegrendel en het gerepareerde CRM-contract komen erbij. | **JA — noodzakelijk** |
| `vibe-website` | **444 bestanden**, waaronder `vibe/chrome.js` (+268 regels) en de herstelde afspraakknoppen op 26 pagina's. | **JA — noodzakelijk, maar LAATST** |
| `vibe-intel-worker` | 7 bestanden in `intelligence/`, alle GSC. `src/kern/taken.ts` draagt een dagelijkse taak `gsc` (prioriteit 94) die `analytics/gsc.ts` dynamisch importeert, en `cli/worker.ts` gebruikt `kern/taken.ts`. De wijziging is dus code die deze dienst DRAAIT. | **JA** |
| `vibe-intel-planner` | zelfde zeven bestanden; `cli/planner.ts` gebruikt `kern/taken.ts` en plant die GSC-taak in. | **JA** |
| `vibe-intel-api` | zelfde zeven bestanden, maar `cli/dashboard.ts` importeert `kern/taken.ts` NIET en noemt `ops/gezondheid.ts` nul keer. Deze dienst raakt de gewijzigde code niet aan. Hij gaat toch mee, met één reden: vijf diensten uit één bron houden is te overzien, vijf diensten uit twee bronnen niet. | **JA — niet noodzakelijk, wel verstandig** |
| `Postgres` | geen buildwortel | **NEE** |

## De afhankelijkheidsvolgorde

§2: *"Voorkom dat de publieke website nieuwe functionaliteit aanbiedt voordat de
achterliggende services operationeel zijn."*

1. **Postgres** — blijft staan. Alles hangt eraan; er verandert niets.
2. **`vibe-website-api`** — eerst, want de nieuwe publieke functionaliteit van
   de website praat hiermee. Vóór de omzetting wordt `VIBE_OMGEVING=productie`
   gezet, zodat de faalgesloten grendel actief is op het moment dat de nieuwe
   code voor het eerst draait. Zonder die verklaring zou de nieuwe
   aanvraagroute een bevestiging kunnen geven terwijl CRM en e-mail nog uit
   staan — precies wat §7 van de vorige opdracht verbiedt.
3. **`vibe-intel-worker`**, **`vibe-intel-planner`**, **`vibe-intel-api`** — de
   achterliggende verwerking.
4. **`vibe-website`** — als laatste. Pas dan biedt de publieke site de nieuwe
   knoppen en paginareizen aan.

## Rollback

Per dienst zijn er twee wegen, en beide zijn gemeten als bestaand:

1. **De vorige deployment terugzetten.** Railway bewaart hem per dienst; de
   id's staan in de tabel hierboven. Dat herstelt de code zonder de
   branchinstelling aan te raken.
2. **De branchinstelling terugzetten naar `main` en opnieuw uitrollen.** Dat is
   nodig wanneer de branchwissel zelf het probleem is.

`main` blijft gedurende de hele operatie op `a0534318` staan en wordt niet
aangeraakt, dus weg 2 is altijd beschikbaar. Er wordt niets geforceerd en geen
bestaande ref verplaatst.

**Wat GEEN rollback is:** de releasetak terugdraaien. Die tak is een
wortelcommit; hem verplaatsen zou een force-push vragen, en dat verbiedt §1.
Een correctie gaat dus altijd als NIEUWE releasecommit, met
`schonebranch.mjs --vervolg=<sha>`.
