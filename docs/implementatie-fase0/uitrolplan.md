# Productie-uitrolplan fase 0

**Niets in dit plan is uitgevoerd.** Alles staat op `impl/fase0-20261129`, lokaal, niet gepusht.

De vijf wijzigingscategorieën zijn **afzonderlijk goed te keuren** en hebben verschillende
eigenaren en risico's. Categorie 1 kan vandaag; de rest hangt op externe toegang.

---

## Categorie 1 — Applicatiecode en websitepublicatie

**Eigenaar:** ontwikkeling. **Goedkeuring:** directie, één keer.
**Omvang:** 5 commits, 362 gewijzigde bestanden waarvan 350 gegenereerde HTML.

| commit | inhoud | bestanden |
|---|---|---|
| `c350216` | projectclaims uit de projectbron | 10 |
| `ccb8fcf` | poort 17 en 18 + 3 mutatiescenario's | 2 |
| `f0caf5a` | conversiepropositie, formulier, poort 13 strenger | 362 |
| `1be5242` | `adresmatch.mjs` + 14 tests | 5 |
| `2c35100` | conversiemeting + 6 tests + documentatie | 8 |

### Pre-deploy

| # | controle | verwacht |
|---|---|---|
| 1 | `npm run seo:bouw` | `EINDOORDEEL POORT = PASS`, `KETEN VOLLEDIG GEDRAAID` |
| 2 | `npm run seo:vijandig` | `VIJANDIGE QA = PASS (20/20)`, `poortinventaris: 18 poorten, alle verplicht` |
| 3 | `npm run test:seo` | 20/20 |
| 4 | `cd api && npm ci && npm test` | 24/24 |
| 5 | `node scripts/seo/qa-host.mjs` | bevindingen **verwacht** — extern, zie categorie 3 |
| 6 | `git diff --stat origin/main..HEAD -- '*.html' \| tail -1` | 350 HTML-bestanden; **géén** andere dan `regios/` en `energieadvies.html` |
| 7 | sitemap-pariteit | **431 URL's**, ongewijzigd |
| 8 | `lastmod`-controle | **ten hoogste de gewijzigde pagina's** krijgen een nieuwe datum |

### Post-deploy

| # | controle | drempel |
|---|---|---|
| 1 | `GET /regios` | bevat "16 opgeleverde projecten in 11 gemeenten"; bevat **niet** "337 gemeenten" |
| 2 | `GET /energieadvies` | bevat `id="ea-formulier"` en `api/public/site/lead` |
| 3 | één testaanvraag met een gemarkeerd testrecord | landt in het CRM met `lead_type` en `metadata.propositie` |
| 4 | `dataLayer` in de browser | `vibe_cta_klik` bij een klik op een regioknop |
| 5 | GSC-dekking na 7 dagen | **431** geïndexeerde-kandidaten, ongewijzigd |
| 6 | GSC-dekking na 30 dagen | geen daling in vertoningen op de regiolaag buiten de normale spreiding |

### Rollbackcriteria en -procedure

| criterium | actie |
|---|---|
| een poort valt om in productie | `git revert` van de betreffende commit; de commits zijn per onderwerp gescheiden |
| het formulier levert geen leads binnen 24 uur terwijl er aanvragen zijn | `window.VIBE_LEAD.endpoint` is overschrijfbaar; eerst het endpoint toetsen, dan reverten |
| vertoningen op de regiolaag zakken meer dan 20 % in 14 dagen | `git revert c350216`; de oude teksten komen terug, inclusief de onjuiste claim — **dat is een afweging voor de directie, geen automatische rollback** |
| de meetlaag veroorzaakt JS-fouten | `git revert 2c35100`; de site functioneert zonder de meetlaag |

**Risico van deze categorie: laag.** Geen URL verdwijnt, geen canonical verandert, geen redirect
verandert, de sitemap blijft 431 URL's. De zichtbare wijziging is tekst en een formulier.

---

## Categorie 2 — DNS

**Eigenaar:** DNS-beheerder. **Goedkeuring:** directie, per record.
**Niets hiervan is uitgevoerd of voorbereid in de zone.**

| # | record | huidige waarde | voorgestelde waarde | reden | risico | rollback |
|---|---|---|---|---|---|---|
| D1 | `vibeenergy.nl` A | `213.249.67.37` (MijnDomein, nginx) | de edge of Railway, zodat de apex niet meer door de legacy host wordt beantwoord | **echte Chrome krijgt 403, Firefox 124–132 krijgt 400, Googlebot krijgt 301.** 136 van 472 gemeten klikken staan op deze host | **midden** — de apex is het wortelrecord; een fout raakt alles | oud A-record terugzetten; TTL vooraf verlagen |
| D2 | `*.vibeenergy.nl` A | `213.249.67.37` | **verwijderen** | élke verzonnen subdomeinnaam komt nu bij de oude hosting uit; zonder verwijdering is geen subdomein controleerbaar opgeruimd | laag — er hangt geen dienst aan | record terugzetten |
| D3 | `aanvragen.vibeenergy.nl` CNAME | `sites.ludicrous.cloud` | **eerst de houder vaststellen**, dan verwijderen | een onbekende derde heeft sinds 2024-07-03 publicatierecht op een hostnaam met Vibe's merknaam | laag | record terugzetten |
| D4 | `vibe` / `api` / `app` A | `213.249.67.37` | verwijderen na inventarisatie | webnamen naar een host zonder werkende dienst | laag | — |
| D5 | `_dmarc` TXT | `dmarc-none.mijndomein.nl` (`p=none`) | `p=quarantine; sp=quarantine; rua=…` | spoofing wordt nu niet tegengehouden | **hoog als te vroeg** | terug naar `p=none` |
| D6 | SPF TXT | `v=spf1 a mx include:spf.mijndomeinhosting.nl ~all` | `a` vervangen door een expliciete `include:`/`ip4:` | het mechanisme `a` machtigt het apex-A-record, dus de **hele shared-hostingserver** mag namens het domein mailen | **hoog als te vroeg** | oude reeks terugzetten |

**Volgorde is bindend: D1 → D2 → D5/D6 → D3 → D4.** D1 en D2 zijn één ingreep en lossen elkaar
op. D5 en D6 mogen **niet** vóór onderzoeksvraag `O5` (is er een DKIM-selector, en wie verstuurt
de mail werkelijk) — anders gaat legitieme post weg.

**Test na elke stap:** `node scripts/seo/qa-host.mjs`. Na D1 hoort hij `EINDOORDEEL HOST = PASS`
te geven; draai hem dan met `--streng` zodat een terugval een regressie is.

---

## Categorie 3 — Hostingconfiguratie

**Eigenaar:** hostingbeheerder.

| # | wijziging | reden |
|---|---|---|
| H1 | de UA-blocklist of WAF-regel op de legacy nginx-host intrekken | gemeten: `Chrome/131.0.0.0` → 403, `Chrome/131.0` → 301; `Firefox/124…132` → 400, `118/120/122/135` → 301. Het is een patroontreffer, geen versiegrens |
| H2 | afsluitende slash canonicaliseren | `/regios/noord-holland` geeft 200, `/regios/noord-holland/` geeft 404 |
| H3 | twaalf historische URL's 301'en | ±1.185 vertoningen en 15 klikken op nu-404's. **Alléén deze twaalf**; de overige 7.082 blijven 404 |

H1 wordt overbodig als D1 doorgaat — dan beantwoordt de legacy host de apex niet meer. **Doe D1,
niet H1**, tenzij de apex om een andere reden op die host moet blijven.

---

## Categorie 4 — E-mailbeleid

Zie D5 en D6. **Gefaseerd, en niet vóór `O5`.**

| fase | actie | duur |
|---|---|---|
| 1 | `rua=` toevoegen bij ongewijzigd `p=none` | rapportage begint, niets verandert |
| 2 | twee weken rapporten lezen; alle legitieme verzendstromen in kaart | 2 weken |
| 3 | SPF-mechanisme `a` vervangen | 1 dag |
| 4 | `p=quarantine; sp=quarantine` | 1 dag |
| 5 | **nooit** `p=reject` zonder bewijs dat alle stromen authenticeren | — |

Te beschermen stromen: zakelijke e-mail, offertes, facturen, CRM-communicatie,
rapportageverstrekking, websiteformulieren, transactionele mail.

---

## Categorie 5 — Search Console

**Eigenaar:** directie. **Niets hiervan is uitgevoerd.**

| # | actie | voorwaarde |
|---|---|---|
| S1 | OAuth-grant `webmasters.readonly` | — |
| S2 | de ingediende sitemaplijst vastleggen | S1 |
| S3 | ongeldige en verdachte sitemapregistraties verwijderen, **één per week** | S2, en `sitemap.xml` moet `Succes` melden |
| S4 | het beveiligingsrapport lezen en vastleggen | S1 |

**Geen sitemap verwijderen zonder toestemming**, en nooit meer dan één per week — anders is een
daling in ontdekte pagina's niet aan één verwijdering toe te schrijven.

---

## Wat géén onderdeel van deze uitrol is

| | |
|---|---|
| Nieuwe SEO-pagina's | geen enkele. `routes.json` blijft 431 `INDEX`, 17 `NOINDEX`, 4.253 `PENDING` |
| URL-verwijderingen | geen |
| Canonical- of redirectmigraties | geen, behalve H2 en H3 na afzonderlijke goedkeuring |
| Databasemigraties | geen |
| Productiedata | niet aangeraakt |
| De 4.104 gemeente-familieroutes | blijven op `PENDING` — aanwezig in de architectuur, niet gepubliceerd |
