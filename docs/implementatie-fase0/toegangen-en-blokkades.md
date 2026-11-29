# Toegangen en blokkades — wat de directie moet doen

Twee lijsten. **Deel 1** is wat ik niet kan doen omdat de toegang ontbreekt. **Deel 2** is wat
openstaat ongeacht toegang.

---

# Deel 1 — Benodigde toegangen

Gecontroleerd op wat **werkelijk** ontbreekt. Drie van de acht veronderstelde toegangen blijken
niet nodig.

| # | toegang | waarom nodig | minimale permissie | hoe te verlenen | ontsluit | blokkeert |
|---|---|---|---|---|---|---|
| **T1** | **GA4** | de zes nieuwe events meten maar er is geen property om ze in te zien. Zonder dit is **geen enkele** commerciële doelstelling verifieerbaar | **Viewer** op de GA4-property | Beheer → Toegangsbeheer → gebruiker toevoegen → Viewer | `MEAS-01`, `MEAS-02`, alle fase-doelstellingen | **MVP** |
| **T2** | **Search Console API** | de ingediende sitemaplijst, de indexeringsredenen per reden, en het beveiligingsrapport | scope **`webmasters.readonly`**, rol **Beperkt** | Search Console → Instellingen → Gebruikers en rechten → toevoegen | `SEC-04`, `POL-01`, `POL-03` | productie-uitrol |
| **T3** | **EP-Online API-sleutel** | de energielabelmodule; zonder sleutel is elke labeluitspraak over een unit onjuist | — (eigen sleutel) | `https://apikey.ep-online.nl/` — naam organisatie, type, e-mail, KvK | de labelmodule in fase 1 | **fase 1** |
| **T4** | **DNS-beheer** | zes records; zie uitrolplan categorie 2 | schrijfrecht op de zone `vibeenergy.nl` | via de registrar | `SEC-01`, `SEC-07`, `SEC-08`, `SEC-09` | productie-uitrol |
| **T5** | **Hostingbeheer legacy host** | de UA-blocklist intrekken, of vaststellen of de apex daar nog hoort | leesrecht op de configuratie volstaat voor de diagnose | MijnDomein-paneel | `SEC-07`, `SEC-06`, `POL-04` | productie-uitrol |
| **T6** | **Bevestiging Capaciteitskaart** | de netcongestiemodule | — | één brief aan het centrale dataloket; **tekst klaarzetten, niet verzenden zonder akkoord** | `DATA-04`, `REP-02` | fase 2 van het rapport, **niet** fase 1 |
| **T7** | **Licentie-uitvraag IBIS** | de bedrijventerreinmonitor; het WFS-kanaal draagt geen licentieverklaring | — | uitvraag bij IPO | `AUTH-02` | de Authority Engine |

## Drie toegangen die NIET nodig blijken

| veronderstelde toegang | waarom niet |
|---|---|
| **Brutomarge per productcluster** | niet nodig voor fase 0 of fase 1. Het prioriteringsmodel geeft brutomarge gewicht 3 van 100 en overal een schatting; de werkelijke waarde komt pas uit de CRM-verrijking in fase 5. Vraag dit niet nu op |
| **Betaalde SERP-databron** | de directie heeft hem uitgesteld, en terecht: fase 0 en fase 1 vragen hem niet |
| **Productiedatabase** | de statische laag heeft hem per ADR-001 **nooit** nodig; de motor heeft hem al |

> **T1, T2 en T3 kosten samen twintig minuten en blokkeren elkaar niet.** Dat is de enige handeling
> in dit document met die verhouding.

---

# Deel 2 — Blokkaderegister

**Gescheiden naar wat ze raken**, want dat bepaalt de urgentie.

## Blokkeert het MVP — twee

| id | blokkade | status | wie |
|---|---|---|---|
| **BL-01** | **Goedkeuring om productiecode te wijzigen.** Vijf commits staan lokaal en zijn niet gepusht. Alle tests groen | wacht op besluit | directie |
| **BL-02** | **SPRILA, 18 december 2026.** RVO bevestigt de datum: de pagina bevat letterlijk "18 december 2026". De huidige fasering landt erná, dus de kans verdwijnt zonder besluit | wacht op besluit, **tijdkritisch** | directie |

## Blokkeert productie-uitrol — vijf

| id | blokkade | bewijs | wie |
|---|---|---|---|
| **BL-03** | de apex geeft **403 aan echte Chrome** en 400 aan Firefox 124–132, terwijl Googlebot 301 krijgt | `node scripts/seo/qa-host.mjs` → 4 van 8 echte clients geweigerd | T4 of T5 |
| **BL-04** | wildcard `*.vibeenergy.nl → 213.249.67.37` | `dig +short '*.vibeenergy.nl'` | T4 |
| **BL-05** | DMARC `p=none`; SPF-mechanisme `a` machtigt de hele shared host | `dig TXT _dmarc.vibeenergy.nl` en `dig TXT vibeenergy.nl` | T4, **na** `O5` |
| **BL-06** | houder van `aanvragen.vibeenergy.nl` onbekend; een derde heeft er sinds 2024-07-03 publicatierecht | `x-ghl-serve-region`-header | directie |
| **BL-07** | **de twee onderzoeksdossiers zijn niet gecommit.** 141 bestanden, 5,3 MB, bestaan alleen in de werkboom `vibe-wt-seogeo`. Er liggen twee ZIP-exports op het bureaublad, dus het is niet verloren — maar het staat niet in git | `git status` in die werkboom | directie |

## Blokkeert latere releases — drie

| id | blokkade | raakt |
|---|---|---|
| **BL-08** | de Capaciteitskaart-bevestiging | de netcongestiemodule van het rapport, fase 2 |
| **BL-09** | de IBIS-licentie op het WFS-kanaal | het eerste PR-product; **risico `R6` heeft hierdoor geen beheersing** |
| **BL-10** | de rapportage-engine van niveau 2 en 3 (111 bladen, 87,6 % brondekking) bestaat **ongecommit in een werkboom** | hergebruik in fase 1; en het is zelf een risico |

## Geen blokkade, wel een openstaande meting

`O5` — is er een DKIM-selector en wie verstuurt de mail werkelijk? Vijftien minuten werk, en
**verplicht** vóór BL-05. Zonder deze meting gaat legitieme post weg bij `p=quarantine`.

## Wat géén blokkade is, maar wel zo stond

| eerder genoteerd als blokkade | de stand |
|---|---|
| `CRM-01` *"koppelvlak is live gemeten"* | geen blokkade — het koppelvlak **draagt** de nieuwe conversie al |
| `MEAS-05` *"gemeten in fase 2"* | **afgerond** |
| `CONV-10` *"gemeten gat uit fase 1"* | **opgelost** — de leadsoort `netcongestie` heeft weer een route |
| `GEO-03` *"bestaat al in 46 van 46"* | geen blokkade |
| `DATA-07`, `ARCH-02`, `CONV-01`, `SEO-01` | toelichtingen, geen blokkades |

**Van de 37 regels in de blokkadekolom waren er negen geen blokkade. De werkelijke stand is 28,
waarvan 2 het MVP raken.**
