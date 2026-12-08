# PUBLICATIEVERSLAG — §6 van de achtste opdracht, 7 december 2026

**Status van dit document:** EIGEN METING. Elke waarde hieronder is in deze sessie gemeten met
`curl` op `https://www.vibeenergy.nl`, met `node scripts/seo/audit.mjs`, met `node scripts/toets.mjs`
of door `data/seo/routes.json` te lezen. Niets is overgenomen uit een eerder document, niets is
geschat. Waar een meting niet is gedaan, staat NIET GEMETEN met de reden erbij.

§6 van `10-opdracht-seo-geo-publicatie.md` vraagt tien getallen en zegt: *"Verifieer de gepubliceerde
URL's op de daadwerkelijke productieomgeving."* Dat is hier gedaan — alle paginametingen in dit
document komen van wat de productiehost teruggeeft, niet van de werkboom.

## De tien gevraagde metingen

| § | wat | uitkomst |
|---|---|---|
| 1 | live pagina's vóór aanvang | **436** INDEX-routes |
| 2 | nieuw gepubliceerd | **3** — /subsidies/sprila, /subsidies/flex-e, /subsidies/eia |
| 3 | totaal live indexeerbaar | **439** INDEX-routes; 17 NOINDEX |
| 4 | per categorie | gemeente 337 · kennis 22 · overig 18 · sector 16 · project 16 · regio 12 · oplossing 12 · toepassing 10 · overzicht 6 · juridisch 3 · home/contact/dienst/nieuws elk 1 |
| 5 | per gemeente en bedrijventerrein | **349** routes onder `regios/` (337 gemeente + 12 provincie). Bedrijventerreinen: **0** |
| 6 | afgekeurd met reden | **4.253** PENDING-routes, alle met een vastgelegde reden; **83** van de 91 pseo-kandidaten |
| 7 | resterende publicatiekansen | **8** door alle acht poorten, bij naam hieronder |
| 8 | sitemapstatus | 439 pagina-URL's in `sitemap-nationaal.xml` (89) en `sitemap-regios.xml` (350); index + delen = 441 `<loc>`-regels; robots.txt noemt 441, zelf bijgewerkt |
| 9 | werkende rapportageaanvragen vanaf de nieuwe pagina's | 3 van 3 — zie hieronder |
| 10 | automatische publicatiemachine | gedeeltelijk — zie hieronder |

## §1 — de 337 stonden niet op een wachtlijst

De opdracht vraagt *"de eerder als publicatiegereed aangemerkte 337 SEO-pagina's"* te publiceren.
Die 337 zijn al live en waren dat vóór deze sessie: zij zijn de `paginatype: gemeente`-pagina's,
alle met `staat: INDEX` in `data/seo/routes.json`.

Nagemeten op productie, acht willekeurig gekozen routes (seed 7):

| route | status |
|---|---|
| `/regios/noord-brabant/maashorst` | 200 |
| `/regios/gelderland/scherpenzeel` | 200 |
| `/regios/noord-holland/edam-volendam` | 200 |
| `/regios/zuid-holland/pijnacker-nootdorp` | 200 |
| `/regios/fryslan/de-fryske-marren` | 200 |
| `/regios/fryslan/weststellingwerf` | 200 |
| `/regios/utrecht/rhenen` | 200 |
| `/regios/gelderland/buren` | 200 |

Er was dus geen voorraad van 337 om vrij te geven. Wat er wél te publiceren was, waren de pagina's
die de acht poorten goedkeuren maar die nog geen redactionele inhoud hadden.

## De drie nieuwe pagina's, gemeten op productie

| | /subsidies/sprila | /subsidies/flex-e | /subsidies/eia |
|---|---|---|---|
| status | 200 | 200 | 200 |
| canonical | correct | correct | correct |
| noindex | nee | nee | nee |
| woorden in `<main>` | 938 | 985 | 1.084 |
| ondergrens schema | 700 | 700 | 700 |
| zichtbare bronregels | 7 | 8 | 7 |
| interne INDEX-links in `<main>` | 8 | 11 | 11 |
| ondergrens interne links | 6 | 6 | 6 |
| in `sitemap-nationaal.xml` | ja | ja | ja |

Alle cijfers op deze pagina's komen uit `data/subsidies/regelingen.json`, dat als bron RVO noemt met
raadpleegdatum 5 december 2026. Elke pagina benoemt ook wat NIET in de bron staat: bij SPRILA de
bedragen per eenheid en de uitkomst van de overtekening, bij Flex-e of het loket opnieuw opengaat,
bij de EIA vijf velden waarvoor drie subpaden van de bron HTTP 404 gaven.

## §9 — de rapportageaanvraag werkt vanaf alle drie

Elke pagina draagt de knop die de conversielaag zelf samenstelt, niet een handgeschreven href.
Gemeten op productie:

| pagina | knoptekst | bestemming | status |
|---|---|---|---|
| sprila | Vraag de subsidieverkenning aan | `/aanvraag?van=subsidies%2Fsprila&p=oplossingadvies&intentie=…&rapportagetype=subsidieverkenning` | 200 |
| flex-e | Vraag de subsidieverkenning aan | `/aanvraag?van=subsidies%2Fflex-e&…` | 200 |
| eia | Vraag de subsidieverkenning aan | `/aanvraag?van=subsidies%2Feia&…` | 200 |

De attributie komt ook werkelijk in het CRM-verzoek terecht. Gemeten met
`naarVerzoek()` uit `api/adapters/crm.js` op een lead met `herkomst_url: '/subsidies/sprila'`:

```
product        "SPRILA aanvragen voorwaarden"
onderwerp      "Rapportage-aanvraag — SPRILA aanvragen voorwaarden"
attributie     {"utm_campaign":"acceptatieproef",
                "landing_page":"/subsidies/sprila",
                "last_touch_page":"/subsidies/sprila"}
landing_page   "/subsidies/sprila"
```

**NIET GEDRAAID: een echte testlead vanaf deze pagina's naar het productie-CRM.**
`scripts/release/leadintegratie.mjs --verstuur` moet binnen
`railway run --service costa-select-dashboard` draaien, zodat `QA_HARNESS_SECRET` uit de omgeving
komt en de lead als TEST wordt vastgelegd. Die dienst staat in het Railway-project
`costa-select-dashboard` en niet in `authentic-eagerness`; `railway run --service
costa-select-dashboard` antwoordt hier `Service not found`. De link van deze werkboom omzetten zou
andere sessies in dezelfde werkboom raken. De CRM-leadketen zelf is in de vorige sessie wél
end-to-end gevalideerd; wat hier niet is gemeten, is uitsluitend een verzending met déze drie
`van`-waarden.

## §7 — de acht resterende kansen, bij naam

`beslisAlles()` over 91 kandidaten, `nu` vast op 5 december 2026:

| route | familie |
|---|---|
| `/netbeheerders/enexis` | netbeheerder |
| `/transportvormen/congestieverzachter` | transportvorm |
| `/transportvormen/gto-liander` | transportvorm |
| `/verplichtingen/label-c-kantoor` | verplichting |
| `/verplichtingen/eed-energie-audit` | verplichting |
| `/verplichtingen/energiebesparingsplicht-activiteit` | verplichting |
| `/verplichtingen/informatieplicht-energiebesparing` | verplichting |
| `/verplichtingen/laadpunt-bestaand-gebouw` | verplichting |

Het waren er elf. Drie zijn benut: sprila, flex-e en eia. De poort weigert hun kandidaat nu met
`P3_KANNIBALISATIE: URL_BESTAAT`, en dat is de poort die doet wat hij moet doen. **Een daling van dit
getal betekent dus een VERVULDE kans en geen defect — mits de weigering `URL_BESTAAT` heet.**

Elk van de acht vraagt zijn eigen redactionele inhoudsbestand van zo'n 10 KB. De poorten keuren ze
goed; zij schrijven de tekst niet. Dat is de werkelijke kostprijs per pagina en de reden dat er drie
en geen dertig zijn gepubliceerd.

## §6 — waarom 4.253 routes zijn afgekeurd

De PENDING-routes dragen alle een reden. De zes grootste groepen, elk 342 routes — één per gemeente:

- *Familie niet gemeentelijk zinvol: een EMS is software en regelt niet per gemeente*
- *Familie niet gemeentelijk zinvol: advies is een dienst die overal hetzelfde is*
- *Familie niet gemeentelijk zinvol: de term heeft nauwelijks zoekvraag*
- *Familie niet gemeentelijk zinvol: vakterm met een informationele intentie*
- *Familie samengevoegd in 'zakelijke-batterij'; krijgt nooit een eigen route*
- *Familie samengevoegd in 'laadplein'; krijgt nooit een eigen route*

Van de 91 pseo-kandidaten weert `P1_VRAAGBEWIJS` het meest, en die poort leest
`entiteitregister.json` — de enige meting die deze repository over zoekvraag heeft.

**DIT IS HET PUNT DAT DE DIRECTIE MOET WETEN.** §2 van de opdracht noemt de 3.646
bedrijventerreinen en de 342 gemeenten als te benutten database. Het entiteitregister zet de soort
`bedrijventerrein` op **AFWIJZEN** en `gemeente` op **UITSTELLEN**. Voor bedrijventerrein staat de
zoekvraag als STERK geregistreerd maar `commercieel: LAAG`. De grond onder die afwijzing is een
eigen meting: de geografische as leverde 349 pagina's op en 29 kliks. Een poort die deze soort
tóch doorlaat, is volgens het register zelf kapot.

Er zijn dus twee mogelijkheden, en de keuze is niet aan mij:

1. Het register heeft gelijk en §2 vraagt pagina's die niet renderen. Dan is 8 het eerlijke getal.
2. §2 heeft gelijk en het register moet worden herzien. Dat is een directiebesluit over
   `data/.../entiteitregister.json`, met een nieuwe meting eronder — niet een drempel die ik verlaag.

## §10 — de automatische publicatiemachine, eerlijk

| onderdeel van §4 | stand |
|---|---|
| Generatie van nieuwe pagina's | **WERKT** — `genereer-nationaal.mjs` uit `data/inhoud/<type>/<slug>.json` |
| Actualisatie van bestaande pagina's | **WERKT** — elke ketenrun rendert alles opnieuw |
| Automatische kwaliteitscontrole | **WERKT** — 19 poorten in `audit.mjs`, blokkerend |
| Publicatie van goedgekeurde pagina's | **WERKT, MET EEN MENS ERIN** — de poorten keuren; de tekst wordt geschreven |
| Interne linkstructuren | **WERKT** — `bouw-routes.mjs` + de ondergrens van 6 links |
| Sitemapactualisatie | **WERKT** — `sitemap.mjs`, en sinds vandaag ook de URL-telling in robots.txt |
| Detectie van verouderde informatie | **WERKT** — `data/seo/vervaldata.json` met `stand_nagemeten` |
| Detectie van nieuwe publicatiekansen | **WERKT** — `beslisAlles()` over 1.472 kandidaten |
| Automatische databronactualisatie | **NIET GEPLAND** — `scripts/sync/` draait met de hand. De houdbaarheid van de capaciteitsvoorraad is 1 dag. Een Railway-cron-dienst is een kostenbesluit en §3 van de zevende opdracht verbiedt nieuwe betaalde voorzieningen zonder toestemming |
| Monitoring van indexering en prestaties | **GEDEELTELIJK** — GSC-taak bestaat in `intelligence/`; de indexeringsstand van de drie nieuwe URL's is NIET GEMETEN, want zij zijn vandaag gepubliceerd |

De machine kan dus alles behalve zichzelf starten en zelf schrijven. Wat een mens per pagina
toevoegt is het inhoudsbestand; al het andere eromheen gaat automatisch.

## Wat deze drie pagina's over de machine hebben blootgelegd

Zeven meetinstrumenten hielden de publicatie tegen zonder dat er iets kapot was. Elk is gerepareerd
op zijn eigenschap in plaats van op zijn getal, en elk zou zich bij ELKE volgende pagina hebben
herhaald:

1. **De CTA-nulmeting kende geen grond voor een nieuwe pagina.** `ONAANGETAST` eist dat de pagina
   geen `data-conversie` draagt; `ONBEKEND` zegt "niet te reconstrueren" terwijl hier exact bekend is
   wat er stond, namelijk niets. Nieuwe grond `NA_DE_NULMETING`, afleidbaar uit de boom.
2. **robots.txt noemde het aantal sitemap-URL's met de hand, op twee plekken.** Eén pagina maakte die
   poort rood. `sitemap.mjs` werkt beide regels nu bij uit het aantal dat hij zelf wegschrijft.
3. **Drie toetsen herhaalden de ratelstand als literal.** Zij lezen hem nu uit `audit.mjs`; de ene
   bewuste pin blijft, want een ratel die zichzelf bijstelt is geen ratel.
4. **Het routebesluit ontbrak**, waardoor de pagina op `paginatype: overig` viel met
   `rapportagetype: null` — en dan levert `conversieVoor()` null en staat een commerciële
   landingspagina buiten de conversielaag.
5. **De §45-regel dekte de nieuwe map niet**, dus `EINDOORDEEL SCHONEBRANCH` stond op NIET SCHOON.
   De lijst blijft met opzet expliciet: een afgeleide regel zou de vertrouwelijkheidsgrens laten
   bepalen door een gegenereerd register.
6. **`INTERNE_WORTELPADEN` dekte de nieuwe map niet.** De poort stelde zelf de interne lijst voor —
   de veilige standaard voor een onbekende map — en het besluit staat nu met zijn grond vastgelegd.
7. **Vier plekken konden hun bron niet tonen.** Het afbouwpad dat poort 10 in zijn eigen
   faalboodschap noemt, is gebouwd: `lead_bronnen` in de opening, `bronnen` op het directe antwoord
   (de parameter bestond al en werd nooit doorgegeven), `bronnen` op de FAQ, en `bronnen` op de
   canvasband. Gemeten gevolg: drie pagina's erbij en de teller ging van 54 naar 54 via 57 — netto
   één LAGER, want sprila droeg haar cijfers eerst wél ongedekt. **De ratel ging omlaag, niet
   omhoog.**

Daarnaast is het leadharnas verbreed: `--van` en `--intentie` zijn argumenten geworden. Het had
`/netcongestie` als literal en kon daarmee de attributie van precies één pagina bewijzen, terwijl
§3 die van iedere nieuwe pagina eist.

## Releasecoördinatie

| | |
|---|---|
| tak | `release/productie-20261207` |
| commits | `64000c2c` → `77710640` → `259a86a4` |
| vorm | elke release een wortelcommit op zijn voorganger; geen force-push |
| `main` | **ONGEMOEID op `a0534318`**, vóór en na elke push gemeten |
| keuring | zeven controles GOED op beide nieuwe releases |
| bestanden in de boom | 2.577 → 2.580 → 2.584 |
| niet meegegaan | 1.193 bestanden, per §45-categorie verantwoord |
| uitrol | `vibe-website` en `vibe-website-api` bouwen automatisch op de push |
