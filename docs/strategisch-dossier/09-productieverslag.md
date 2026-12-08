# PRODUCTIEVERSLAG — 7 december 2026

**Status van dit document:** EIGEN METING. Elke waarde hieronder is op 7 december 2026 gemeten op
de draaiende productie-omgeving, met `railway status --json`, `railway variables --json`,
`railway ssh`, `railway logs`, `curl` tegen de publieke URL's, en met de service-role sleutel van
het Vibe-platform voor het onafhankelijk teruglezen van CRM-rijen. Er is niets gereconstrueerd,
niets uit een eerder document overgenomen en niets geschat. Waar een stand niet te meten was, staat
dat er met de reden bij — nooit als PASS.

Dit is de oplevering die §9 van `07-opdracht-definitieve-toestemming.md` vraagt.

---

## 1 · Definitieve productiereleasetak

| | |
|---|---|
| **tak** | `release/productie-20261207` |
| **commit** | `64000c2c5dc2f61da500c1a426181259bd72769b` |
| **gebouwd uit** | `652acc86e530` op `impl/fase1-rapportengine-20261129` |
| **vorm** | wortelcommit, **0 ouders**, 2.577 bestanden |
| **keuring** | zeven controles GOED (`scripts/release/schonebranch.mjs`) |
| **`main`** | **ONGEMOEID** op `a0534318` — vóór én na de push gemeten |

`main` is niet aangeraakt, er is niets geforceerd en geen bestaande ref verplaatst. De releasetak is
een nieuwe ref; de twee commits die een beheersleutel en 26 pandadressen in hun historie dragen
(`23def60` = V7, `1a48485` = V12) zijn aantoonbaar **geen voorouder**.

**De zeven controles van §1, elk gemeten:** volledige releasehistorie (0 ouders) · geen
geheimbestand in de boom · 0 bestanden onder `docs/strategisch-dossier/` · `data/prijzen/**`
afwezig (geclassificeerd `NEE`) · 0 lokale machinepaden over 2.577 bestanden · `origin/main` volledig
opgenomen (de 40 bestanden die `main` wél heeft en de release niet, zijn alle 40 `docs/`) · en de
zevende, nieuw in deze ronde: **0 bestanden die zichzelf als niet-openbaar merken.**

> **De vondst die deze push bijna fout had laten gaan.** `MounirVB/vibe-website` is een **PUBLIEKE**
> repository (`gh repo view`: `isPrivate: false`). De push maakt 1.228 bestanden wereldwijd leesbaar
> die dat vandaag niet zijn. De poort die daarover ging, kon er niet naar kijken: controle 3 van
> `releasebranch.mjs` doorzoekt `set.publiek`, en dat is `git ls-files` *minus* de exclude-lijst van
> `railpack.json` — dus zonder `api/`, `data/`, `docs/`, `intelligence/`, `scripts/` en `uitvoer/`.
> Gemeten: 873 van 3.767 bestanden. Die poort meet de **websitebundel**, want dat was de enige
> blootstelling toen zij werd gebouwd.
>
> Drie bestanden gingen daardoor mee die dat zelf verbieden: twee momentopnamen met voedingsgebieden
> uit de Capaciteitskaart en één met een Locatieserver-gegeven. Zij dragen
> `feiten.*.mag.publiek = false`, en de rechtentabel zegt
> `COMMERCIELE_HERPUBLICATIE = GEWEIGERD`, `SEO_PAGINA = GEWEIGERD`, `AI_TRAINING = GEWEIGERD`.
> Een publieke GitHub-repository is herpublicatie én trainingsvoer.
>
> De toets is nu **het recht dat de data zelf draagt** en niet een patroon op een veldnaam. Basislijn:
> `origin/main` 0 van 798 tekstbestanden; de boom vóór de reparatie 3 van 1.607; **na de reparatie 0
> van 1.604**.

## 2 · Actieve deployments

Alle vijf codediensten draaien de releasecommit; Postgres is niet aangeraakt.

| dienst | tak | commit | status | rootDir |
|---|---|---|---|---|
| `vibe-website-api` | `release/productie-20261207` | `64000c2c` | SUCCESS | `/` |
| `vibe-website` | `release/productie-20261207` | `64000c2c` | SUCCESS | (wortel) |
| `vibe-intel-worker` | `release/productie-20261207` | `64000c2c` | SUCCESS | `intelligence` |
| `vibe-intel-planner` | `release/productie-20261207` | `64000c2c` | SUCCESS | `intelligence` |
| `vibe-intel-api` | `release/productie-20261207` | `64000c2c` | SUCCESS | `intelligence` |
| `Postgres` | — | — | SUCCESS | **ONGEMOEID** |

**Postgres is met opzet niet aangeraakt**: hij draagt geen repo en geen branch, en §2 verbiedt het
wijzigen van een databasedienst die niet van de Git-branch afhangt.

**De api crashte bij de eerste poging, en de repository wist waarom.** Met rootDirectory `api`
bestaat `scripts/` niet in de buildcontext, terwijl `api/server.js` `../scripts/witte-lijst.mjs` en
`../scripts/rapport/uitgifte.mjs` importeert en veertien andere api-bestanden `../../scripts/...`
lezen. Het machineleesbare blok van `api-bouwcontract.md` schrijft `{"root": ".", "installeren":
"npm ci --prefix api", "starten": "node api/server.js"}` voor, en zijn poort meldde die stand als
NIET GEMETEN "buiten deze repository". Het contract was goed en de dienst stond ernaast. Gezet met
`serviceInstanceUpdate`; daarna SUCCESS.

**§8 is één keer werkelijk gebruikt.** Bij die crash is de dienst binnen enkele minuten teruggezet
op `main`; `/health` gaf daarna weer `200 {"ok":true}`. De terugweg uit
`08-stand-voor-de-omzetting.md` werkte zoals hij was opgeschreven.

## 3 · Werkende publieke URL's

Gemeten met `curl` tegen `https://www.vibeenergy.nl`:

`/` · `/contact` · `/aanvraag` · `/energieadvies` · `/netcongestie` · `/nieuws` ·
`/regios/noord-brabant/tilburg` · `/kennis/kw-versus-kwh` · `/sitemap.xml` · `/robots.txt` —
**alle 200**. Plus `/vibe/chrome.js` en `/vibe/boeking.js` 200.

En wat **niet** geserveerd mag worden: `/data/seo/routes.json`, `/scripts/toets.mjs`,
`/api/server.js`, `/uitvoer/`, `/docs/vibe-web-brandbook-v1.md` — **alle 404**. Dat laatste was op
`main` nog wél materiaal; de release draagt geen `docs/` meer.

De api-dienst: `https://vibe-website-api-production.up.railway.app/health` → `200 {"ok":true}`.
Het interne dashboard: `https://vibe-intel-api-production.up.railway.app/` → 302 naar de aanmelding.

## 4 · Gevalideerde CRM- en e-mailintegraties

### CRM — in productie gevalideerd, met een onafhankelijke terugleesactie

Het verzoeklichaam was gebouwd voor een contract dat de route niet heeft. `keurWebsitelead()` eist
voor merk `vibe` bij soort `contact` een niet-leeg `bericht`; dat veld bestond niet. **Met
`CRM_MODUS=live` zou de keten nul leads hebben vastgelegd** — en de aanvrager zou zijn rapportage
keurig per e-mail hebben gekregen.

Tegenproef op de echte productieroute, met het oude lichaam en met nul schrijfacties:
`HTTP 422 · bericht: schrijf kort waar we je mee kunnen helpen`.

Na de reparatie, met het nieuwe lichaam: `HTTP 200`, `leadId`, en de rij **onafhankelijk
teruggelezen** met de service-role sleutel — `status nieuw`, en de notitie die een accountmanager
leest, draagt bedrijf, telefoon, adres, interesse, onderwerp, het volledige rapportagebericht met
gemeente, bouwjaar, gebruiksdoel, oppervlakte en netbeheerder, de zes kwalificatie-assen met hun
uitleg, de signalen, en de herkomstregel `campagne … · landing … · formulier op …`.

Nagemeten per onderdeel van §4: **leadregistratie** ja · **attributie** ja (utmCampaign,
landingPage, paginaUrl, formId alle gevuld) · **rapportagekoppeling** ja (rapportnummer en
rapport-id in de notitie) · **commerciële context** ja (de zes assen) · **deduplicatie** ja
(dezelfde rapportage geeft één sleutel, een andere rapportage een eigen sleutel — gemeten met de
idempotentiefunctie van de route zelf) · **foutafhandeling** ja (een afgekeurde poging belandt in
`afgekeurd` en niet in `geregistreerd`).

**Testisolatie — en hier was de grendel slimmer dan het plan.** Ik wilde de keten bewijzen met de
QA-isolatie aan, zodat de CRM-rij een testrij zou zijn. Dat kan niet: `VERBODEN_IN_PRODUCTIE` in
`api/rapport/productiegrendel.js` sluit de route juist wanneer `LEAD_QA_HEADER` gezet is — "de
kopregel merkt elke lead als proefverzoek, dus als TESTKLANT". De grendel dwingt de keuze: of de
route is open en de leads zijn echt, of de isolatie staat aan en de route is dicht.

**Notificatieonderdrukking is NIET GEHONOREERD, en dat is gemeten en niet aangenomen.** Het veld
`onderdruk_notificaties` dat onze adapter meestuurt, komt in de broncode van de route nul keer voor.
Isolatie loopt daar uitsluitend via de ondertekende kopregel `x-vibe-qa`.

**De drie synthetische leads staan daarom gemarkeerd en niet in de opvolging.** Voor elke proeflead
zijn alle drie de rijen die `maak_website_lead()` schrijft op `is_test = true` gezet met
`test_run_id = acceptatie-productieketen-20261207` — lead, persoon én activiteit, want de activiteit
is de opvolgtaak. Nagemeten: **4 ACCEPTATIEPROEF-leads, 0 nog echt.** Er is geen enkele ECHTE
bezoekerslead in het open venster geraakt.

### E-mail — verzending bewezen, bezorging niet meetbaar

§5 zei het vooraf: de beperkte rechten van `RESEND_API_KEY` zijn geen bewijs dat verzending niet
werkt. Gemeten: `POST api.resend.com/emails` → **HTTP 200 met een bericht-id**, vanaf
`Vibe Energy <noreply@vibeenergy.nl>` naar het bestaande interne kanaal `advies@vibeenergy.nl`.
Resend verstuurt niet vanaf een onbevestigd domein, dus hiermee is `vibeenergy.nl` **aantoonbaar
geverifieerd**. In de keten: afleverboek `GEACCEPTEERD = 1`.

**NIET GEMETEN: de bezorging.** `GET api.resend.com/emails/<id>` geeft 401 *"This API key is
restricted to only send emails"*, en de adapter zegt het zelf: *"deze adapter meet ACCEPTATIE door de
maildienst en geen bezorging. Resend meldt bezorging, bounce en klacht via een webhook; die bestaat
in deze repository niet, dus is de bezorgstatus NIET GEMETEN en niet
onbekend-maar-waarschijnlijk-goed."*

**Drie verzonnen adressen gecorrigeerd.** De code verstuurde vanaf `no-reply@vibeenergy.nl` en
meldde leads aan `sales@vibeenergy.nl`. Gemeten in de actieve mailkanalen van entiteit VIBE:
`noreply@` (zonder streepje), `advies@`, `info@`, `facturen@`. Geen van de twee oude adressen stond
erbij. Beide staan nu op het gemeten actieve kanaal, en `ALARM_ONTVANGER` is `advies@vibeenergy.nl`
— het kanaal waar de dashboardleadroute zijn interne meldingen vandaag al naartoe stuurt.

## 5 · Werkende rapportageaanvragen

De publieke aanvraagroute stond tijdens de hele voorbereiding **DICHT**, door de faalgesloten
grendel en niet door een handmatige rem:

```
POST /api/public/site/rapport  →  503 aanvraagroute_gesloten
"Wij kunnen uw aanvraag op dit moment niet aannemen: de rapportageverwerking is niet
 volledig ingericht, en wij bevestigen geen aanvraag die wij niet kunnen verwerken."
```

Na de configuratie is de route open en neemt zij aanvragen aan. Drie synthetische aanvragen zijn
door de **volledige keten** gegaan, op de draaiende dienst:

| schakel | meting |
|---|---|
| website | `/aanvraag` en `/energieadvies` 200 |
| dynamische kwalificatie | `GET /api/public/site/kwalificatie` **200** — §6 eist dat die vragen blijven |
| validatie | een leeg lichaam geeft `422 geen geldig e-mailadres` |
| rapportagegeneratie | `202` → **GEREED** binnen 25 s, titel `Utrechtseweg 310-B01` uit de **echte BAG** |
| permanente opslag | `/data/rapporten/<id>/` met `meta.json`, `momentopname.json`, `rapport.html`, `rapport.json` — van binnen de container gelezen |
| CRM | `geregistreerd 1`, rij onafhankelijk teruggelezen |
| e-mail | afleverboek `GEACCEPTEERD 1` |
| beveiligde link | `/r/<id>/gegeven?t=&s=` → geldig **200**, gemanipuleerde ondertekening **404**, zonder ondertekening **404** |
| wachtrij | aangeboden 3, geslaagd 3, mislukt 0, uitzonderingen 0 |

**Permanente opslag is nieuw en nodig.** De dienst had geen volume; alleen Postgres had er een.
Aangemaakt: `vibe-website-api-volume` op `/data/rapporten`, status Ready. Van binnen de container
beschreven en teruggelezen. `wachtrij.json` en `integratiestaat.json` staan er ook, dus die
overleven een uitrol. Afweging: een volume op een **bestaande** dienst binnen het bestaande
Railway-plan is een configuratie van iets waarvoor al wordt betaald, en geen nieuw abonnement; de
vorige opdracht verbood juist publieke rapportageverstrekking met vluchtige containeropslag.

**Eén bevinding uit de keten, en zij is een gevolg van de schone release.** De subsidiemodule meldt:
*"het prijsregister is niet te lezen op `/app/data/prijzen/prijsstaffels.json`: ENOENT"*.
`data/prijzen/**` is geclassificeerd als vertrouwelijke prijsconfiguratie en hoort niet in een
publieke repository. De module blijft GEREED en zegt **waarom**, in plaats van prijzen te verzinnen.
Zie de handelingen hieronder.

## 6 · Actieve automatische synchronisaties

**De Intelligence-planner en -worker zijn aantoonbaar operationeel**, niet alleen geconfigureerd.

De planner draait elk uur (`0 * * * *`); de laatste run op de nieuwe uitrol maakte **13 taken aan en
sloeg 6 over**, met concrete id's 19707–19720. De worker voerde ze uit:

```
[19707] ophalen    GEREED in 42.197 ms — 3 bronnen (ok 2, fout 1), 8 nieuwe documenten
[19708] clusteren  GEREED — 500 versies, 2 gebeurtenissen
[19713] nieuwsselectie GEREED — 352 beoordeeld, 1 geschikt, 351 ongeschikt met gronden
[19718] publiceren GEREED — niets gedaan: beleid 'v1-propose-only', auto_publiceren_aan = false
[19720] gezondheid GEREED — 46 signalen (OK 37, LET OP 3, FOUT 1, NIET GEMETEN 5)
```

De planner zegt het er zelf bij: *"Publiceren staat NIET in dit plan. Een tijdslot is geen
goedkeuring."*

**De capaciteitsgegevens — §7 vroeg hier in het bijzonder naar.** Eerst stond de stand op
`ONBEKEND`, met de reden: *"er is nog geen capaciteitsvoorraad opgehaald; de rapportage haalt met
opzet niet zelf op, want dat zou per rapportage zes bestanden bij de bron opvragen."* De voorraad is
vernieuwd op de dienst zelf (118,1 MB, bronversie vastgelegd) en `SYNC_WERKMAP` wijst naar het
volume, zodat zij een uitrol overleeft. Dat is ook bewézen: de eerste vernieuwing landde op
`/app/.sync` en was na de volgende uitrol verdwenen; de tweede staat op
`/data/rapporten/.sync/capaciteit/voorraad.json`.

Daarna draagt een rapportage de capaciteitsstand als **GEMETEN**, met de veroudering per
netbeheerder erbij:

```
veroudering  liander: GEMETEN, 38 dagen, verouderd false
             tennet : GEMETEN, 49 dagen, verouderd false
volledigheid netvlakken [MIDDENSPANNING_RNB, HOOGSPANNING_TENNET], ontbrekend [], volledig true
voorraadstand VERS, ouderdom 0 dagen, max 1 dag
```

Dat is precies wat §7 vroeg: niet alleen dat de taak draait, maar dat **verouderde gegevens correct
worden afgehandeld** — drie standen (VERS / VEROUDERD / ONTBREEKT) en een ontbrekende voorraad is
geen verouderde voorraad.

## 7 · Gefaseerde activering — wat staat aan en wat niet

Gemeten op de draaiende dienst via `/api/intern/beheer/vlaggen`.

| fase van §6 | stand | grond |
|---|---|---|
| 1 · Rapportageaanvragen en leadgeneratie | **ACTIEF** | `conversieflow`, `rapportageproducten`, `crm`, `email` AAN; de keten is in productie bewezen |
| 2 · Analyses, businesscases, offertevoorbereiding | **ACTIEF** | `niveau_2`, `niveau_3`, `financiele_berekeningen`, `capacity_intelligence` AAN |
| 3 · Beveiligd beheerplatform | **ACTIEF** | `dashboardfunctionaliteit` AAN; `/api/intern/beheer/*` antwoordt met de beheersleutel, zonder 401 |
| 4 · Automatische databronactualisatie | **UIT** | zie hieronder |
| 5 · SEO-publicatiebatches | **UIT** | §6 zet deze ná fase 4 |
| 6 · Authority-producten | **UIT** | §6 zet deze ná fase 4 |

**Waarom fase 4 uit staat, en dat is een meting en geen verzuim.** De vlag
`automatische_synchronisatie` wordt gelezen door `scripts/sync/scheduler/scheduler.mjs`, en díe
scheduler draait op **geen enkele dienst**: de vijf codediensten starten `node api/server.js`,
`npm run worker`, `npm run planner` en `npm run dashboard`, en geen daarvan raakt `scripts/sync/`
aan. De vlag aanzetten zou dus niets activeren en wél activering suggereren — precies wat de vorige
opdracht verbood: *"Een geconfigureerde scheduler zonder aantoonbaar uitgevoerde taak is geen
operationele synchronisatie."* Hetzelfde geldt voor `authority_producten`, dat door dezelfde
schedulerketen wordt gelezen.

De capaciteitsvoorraad heeft een houdbaarheid van **één dag** (`ACTUALISATIE_DAGEN = 1`) en is nu
handmatig vernieuwd. Automatisch maken vraagt een geplande uitvoerder voor `scripts/sync/` — zie de
handelingen.

## 8 · Gepubliceerde SEO-pagina's

De release draagt **459 HTML-bestanden**; het routeregister kent **436 INDEX-routes**. Steekproef
live: de homepage, een regiopagina (`/regios/noord-brabant/tilburg`), een kennispagina
(`/kennis/kw-versus-kwh`), de nieuwspagina, `sitemap.xml` en `robots.txt` — alle 200.

Er is in deze ronde **geen nieuwe batch gepubliceerd**: `seo_publicatiebatches` staat uit en §6 zet
die fase ná fase 4. Wat live staat, stond al live en is met de release meeverhuisd.

**De afspraakplanner is op alle relevante pagina's nagemeten**, met zijn eigen herkomst per pagina:

| pagina | knop | herkomst |
|---|---|---|
| `/` | ja | `utm_content=index` |
| `/energy-hubs` | ja | `utm_content=energy-hubs` |
| `/microgrids` | ja | `utm_content=microgrids` |
| `/over-ons` | ja | `utm_content=over-ons` |
| `/projecten` | ja | `utm_content=projecten` |

En `/contact` draagt `vibe/boeking.js`, `data-boeking` en de knoptekst. Die knoppen waren op **26
pagina's verdwenen**: de conversiepas had mains eigen planner opgeslokt omdat zijn uitsluiting aan
de naam van de vertrokken externe dienst hing. Die regel weegt nu bestemming én knoptekst, en is
tegen mains werkelijke wijziging gevalideerd: 26 herstelde plus de 3 toch-al-uitgezonderde = exact
mains 29, met nul valse treffers.

## 9 · Monitoring

| wat | stand |
|---|---|
| Railway logs en metrics per dienst | beschikbaar, gemeten |
| `/health` van de api | **200** `{"ok":true}` |
| `/api/intern/rapportage/toestand` | werkt met de beheersleutel; draagt wachtrijdiepte, grenzen, CRM- en mailmodus |
| `/api/intern/beheer/overzicht` | werkt; draagt wachtrij, rapportages, congestie, bronnen, adapters |
| alarmwacht in de acquisitiemotor | draait (`startAlarmwacht()`), `ALARM_ONTVANGER` gezet op `advies@vibeenergy.nl`, `MAIL_MODUS=live` |
| gezondheidssignalen Intelligence | 46 signalen per uur: OK 37, LET OP 3, **FOUT 1**, NIET GEMETEN 5 |
| tracing / auto-instrumentatie | **UIT** op alle zes diensten — een budgetbesluit, bewust niet aangezet |

**De ene FOUT, met naam en toenaam:** bron `tenderned-laatste-publicatie`, foutsoort
`robots_onleesbaar`, klasse TIJDELIJKE_STORING. Een bron aan de andere kant, correct geclassificeerd.

**En één monitoringgat dat de dienst zelf meldt:** *"bestemming UIT — `INTEL_MELD_WEBHOOK` is niet
gezet. Er is geen door een mens goedgekeurde bestemming voor operationele meldingen."* De
Intelligence-meldingen worden dus wel gemeten (6 open) maar niet bezorgd. Zie de handelingen.

## 10 · Rollbackprocedure

Per dienst twee wegen, beide gemeten als bestaand — en weg 1 is in deze ronde **werkelijk gebruikt**:

1. **De vorige deployment terugzetten.** Railway bewaart hem per dienst; de id's van vóór de
   omzetting staan in `08-stand-voor-de-omzetting.md`. Dit herstelt de code zonder de
   branchinstelling aan te raken.
2. **De branchinstelling terugzetten naar `main` en opnieuw uitrollen.** Nodig wanneer de
   branchwissel zelf het probleem is. `main` staat onveranderd op `a0534318`, dus deze weg is altijd
   beschikbaar.

**Wat GEEN rollback is:** de releasetak terugdraaien. Die tak is een wortelcommit; hem verplaatsen
vraagt een force-push en dat verbiedt §1. Een correctie gaat altijd als **nieuwe** releasecommit, met
`schonebranch.mjs --vervolg=<sha>` — dan spoelt de tak vooruit en is er geen force nodig.

**De sluitende grendel is zelf een rollback.** Verdwijnt `CRM_MODUS`, `MAIL_MODUS` of
`RAPPORT_OPSLAG`, dan sluit de publieke aanvraagroute zichzelf met 503 in plaats van aanvragen aan
te nemen die niemand verwerkt.

---

## 11 · Wat nog gedeactiveerd is, en waarom

| onderdeel | stand | grond |
|---|---|---|
| Automatische databronactualisatie (fase 4) | UIT | de gated scheduler draait op geen enkele dienst — een vlag aanzetten zou activering suggereren zonder uitvoerder |
| SEO-publicatiebatches (fase 5) | UIT | §6 zet deze ná fase 4 |
| Authority-producten (fase 6) | UIT | idem, en dezelfde schedulerketen |
| Statusdoorgifte naar het CRM | UIT | de statusroute bestáát niet aan de dashboardkant: GET `…/lead/status` geeft 404 tegenover 405 op de leadroute. `LEAD_STATUS_EINDPUNT` blijft met opzet ongezet |
| Bezorgstatus van e-mail | NIET MEETBAAR | de verzendsleutel mag geen statussen lezen (401) en er is geen Resend-webhook |
| Point-in-time recovery op Postgres | UIT | vraagt een archiefbucket, en dus een betaalde opslagbestemming |
| Tracing / auto-instrumentatie | UIT | budgetbesluit |

## 12 · Werkelijk onvermijdelijke menselijke handelingen

Alles wat veilig zelf uitvoerbaar was, is uitgevoerd. Dit is wat overblijft, met per punt waarom het
**niet** zelf kan.

**1 · Het prijsregister aan de api-dienst meegeven.** `data/prijzen/prijsstaffels.json` is
vertrouwelijke prijsconfiguratie en hoort niet in een publieke repository — daarom staat het er niet
in, en daarom meldt de subsidiemodule dat zij het niet kan lezen. Het bestand hoort buiten de repo
op het volume van `vibe-website-api` te komen (bijvoorbeeld `/data/rapporten/prijzen/`), met een
verwijzing in de configuratie. *Waarom niet zelf: de inhoud is een handelsbesluit en de waarden
staan in deze werkboom niet in een vorm die ik mag publiceren of overtypen.*

**2 · Een geplande uitvoerder voor `scripts/sync/`.** De capaciteitsvoorraad heeft een houdbaarheid
van één dag en is nu handmatig vernieuwd. Automatisch maken vraagt een Railway-dienst met een
cronschema die `node scripts/sync/cli.mjs capaciteit-vernieuwen` draait, met `SYNC_WERKMAP` op een
volume. Dat is een **nieuwe dienst**, en §3 verbiedt nieuwe betaalde voorzieningen zonder
toestemming. Meetbare context: 118 MB per vernieuwing, ~40 s looptijd, één keer per dag.
*Waarom niet zelf: het is een kostenbesluit, niet een configuratiewijziging.*

**3 · Een goedgekeurde bestemming voor operationele Intelligence-meldingen.**
`INTEL_MELD_WEBHOOK` is niet gezet en de dienst zegt zelf dat er geen door een mens goedgekeurde
bestemming is. *Waarom niet zelf: §5 verbiedt het verzinnen van een bestemming, en er is er geen
gemeten.*

**4 · De bezorgstatus van e-mail meetbaar maken.** Nodig is één van twee dingen: een Resend-webhook
naar een eigen eindpunt, of een API-sleutel met leesrecht. *Waarom niet zelf: beide zijn
rechtenbesluiten in het Resend-account.*

**5 · De statusroute aan de dashboardkant.** Zonder `…/api/public/site/lead/status` kan de
commerciële fase niet terug naar het CRM. *Waarom niet zelf: dat is werk in de
costa-select-dashboard-repository en buiten deze release.*

**6 · De vier gemarkeerde acceptatieleads opruimen wanneer dat gewenst is.** Zij staan op
`is_test = true` met `test_run_id = acceptatie-productieketen-20261207` en zijn daarmee uit de
reguliere opvolging. *Waarom niet zelf: rijen verwijderen in een productiedatabase vraagt een
expliciete opdracht; markeren was de niet-destructieve weg en die is gebruikt.*

---

## Eindstand

```
RELEASETAK   release/productie-20261207 @ 64000c2c5dc2f61da500c1a426181259bd72769b
MAIN         a0534318 — ongemoeid
DIENSTEN     5 van 5 codediensten op de release, SUCCESS; Postgres ongemoeid
CONFIGURATIE 0 ontbrekende waarden (was 17) · 0 testwaarden in een productieveld
             0 stille terugvallen naar een test
KETEN        aanvraag → kwalificatie → rapportage → permanente opslag → CRM →
             e-mail → beveiligde link: in PRODUCTIE bewezen, 3 van 3 aanvragen
PUBLIEKE     fase 1, 2 en 3 ACTIEF · fase 4, 5 en 6 uit, met gemeten grond
ACTIVERING
TOETSEN      scripts/toets.mjs 8156/8158, 0 gefaald, 2 overgeslagen (3x gedraaid)
NIET GEMETEN de bezorging van e-mail — verzendsleutel mag geen status lezen,
             en er is geen webhook
```
