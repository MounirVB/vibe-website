# Directie-actielijst — §77

**Status van dit document:** GERECONSTRUEERD uit metingen van 3 december 2026.

**Wat hier wél in staat.** Uitsluitend werkzaamheden die **aantoonbaar niet**
zonder menselijke toegang, bevoegdheid of juridische besluitvorming kunnen
worden uitgevoerd. §77 vraagt dat letterlijk, met de toevoeging: *"Verwijder
alle taken die zelfstandig uitgevoerd konden worden."*

**Wat er daarom uit is gehaald.** Alles wat deze ronde zelf kon worden gedaan,
is gedaan en staat hier niet meer. Daaronder: de interne routes voor niveau 2,
niveau 3, de offertevoorbereiding en de portefeuille (die bestonden als module
met toetsen en nul aanroepers); de negen releasecontroles; de herstelproef; de
secretaudit; de startprocedure; de commerciële demonstratie; de vier
Authority-producten; het bedrijventerreinenregister; de opvolgarchitectuur; en
het dichten van `/api/intern/rapportage/testadapters`, dat de volledige HTML van
elk bericht en de velden van elke lead teruggaf zonder sleutelcontrole.

**Acht acties.** Gerelateerde zaken zijn gecombineerd, zoals §77 vraagt. Elke
actie draagt de elf velden die §77 opsomt.

**A6 en A7 zijn op 5 december 2026 toegevoegd.** A7 kwam erbij toen §59
Deploymentvoorbereiding als requirement PROD-06 werd geregistreerd: dertien van
de zestien onderdelen zijn voorbereid, en de drie andere vragen een host, een
schaalbesluit en een alarmbestemming.

Bij A6 hoort de reden dat zij er niet eerder stond: tot die dag was de
rapportlengte een openstaande reparatie en niet een besluit. De bladvullerronde van RPT-02 heeft met een tegenproef
aangetoond dat er geen instelling van de bladvuller bestaat die het gat dicht —
wat aan wit wordt gewonnen komt terug als modulekoppen. Pas daarmee werd het een
vraag die alleen de directie kan beantwoorden. §77 verbiedt een taak op deze
lijst die zelfstandig kon worden uitgevoerd, en dat verbod gold hier tot
commit `584bf88e`.

---

## A1 · Prijsbeleid vaststellen

**Exacte reden.** De rekenkern weigert uit zichzelf elk bedrag, met de tekst:
*"De prijsstaffel van Vibe Energy is nog niet vastgesteld, en een
investeringsbedrag verzinnen is het enige wat deze rapportage nergens doet."*
Gemeten: 32 prijsposten in `data/prijzen/`, waarvan 6 op INTERN; de posten die
een businesscase nodig heeft staan op ONTBREEKT. Dit is geen ontbrekende code
maar een ontbrekend besluit — een bedrag kan niet worden gemeten, alleen
vastgesteld.

Gecombineerd hiermee: **de vermogensbesparing kan niet worden gewaardeerd.** De
dimensionering levert haar wel — bij Utrechtseweg 310 tipt de batterij 62 kW van
de piek af en brengt 310 kW terug onder het gecontracteerde vermogen van 250 kW
— maar geen van de 32 posten waardeert een kW gecontracteerd transportvermogen.
Gevolg, gemeten: een batterij leest in dit model **ongunstiger** dan zij is, en
de kleine VvE-casus geeft daardoor een betere terugverdientijd (8,0 jaar) dan de
grote ondernemerscasus (14,2 jaar).

**Betrokken systeem.** `data/prijzen/prijsstaffels.json`;
`scripts/rapport/financieel.mjs`; `scripts/rapport/financieel/projectprijzen.mjs`.

**Benodigde toegang.** Geen technische toegang. Dit is een
commercieel-inhoudelijk besluit.

**Benodigde beslissing.** Drie vragen:
1. Stelt de directie een landelijke staffel vast, of blijft prijzen een
   handeling per project? Beide werken: `projectregister()` is precies voor het
   tweede gebouwd, met de naam van wie de prijs vaststelt en uitsluitend in een
   offertecontext.
2. Wordt er een post `netbeheerkosten_per_kw_per_jaar` toegevoegd, of wordt de
   werkelijke tariefstructuur van de netbeheerder per locatie opgehaald?
3. Welke posten mogen in een KLANTRAPPORT zichtbaar zijn en welke blijven
   INTERN? De lekpoort dwingt die scheiding af; zij kan haar niet verzinnen.

**Directe URL.** n.v.t. — geen externe dienst.

**Voorbereide configuratie.** `projectregister({prijzen, project, door, op})`
staat klaar en is getoetst: hij vult uitsluitend posten die op ONTBREEKT staan,
weigert elke INTERNE post, weigert een post die al een vastgestelde prijs draagt,
en weigert zonder de naam van wie de prijs invoert. Elke uitkomst die erop rust
draagt `MARKERING_PROJECTPRIJS`.

**Exacte uitvoeringsstappen.**
1. Vul in `data/prijzen/prijsstaffels.json` per post `bedrag`, `eenheid`,
   `status: 'GOEDGEKEURD'`, `zichtbaarheid`, `vastgesteld_op` en
   `vastgesteld_door`.
2. `node scripts/toets.mjs` — de prijsregistertoetsen meten de vorm.
3. `node scripts/demonstratie.mjs` ZONDER `projectprijzen` in het verzoek: de
   bedragen horen er dan uit zichzelf te komen.

**Verwachte benodigde tijd.** Het besluit: onbekend. De invoer en de controle
daarna: ongeveer een half uur.

**Afhankelijke functionaliteit.** De investeringsindicatie, de besparing, de
terugverdientijd, de netto contante waarde, de scenario's, de
gevoeligheidsanalyse, en elke offerteregel. Zonder dit besluit is de hele
financiële kant alleen per project te doen.

**Activeringstest.** `node scripts/demonstratie.mjs --klant ondernemer` zonder
projectprijzen; de regel *"businesscase ZONDER prijzen → financieel toonbaar"*
moet dan `ja` zeggen in plaats van `NEE`.

**Rollback.** Zet `status` van de posten terug op `ONTBREEKT`. De keten valt dan
terug op de weigering met reden; er gaat niets stuk. Geen enkele eerder
afgegeven uitkomst verandert, want elke uitkomst draagt zijn `prijsversie`.

---

## A2 · Uitrolbevoegdheid

**Exacte reden.** Drie dingen die alleen met bevoegdheid kunnen, en zij hangen
samen omdat zij over dezelfde uitrol en dezelfde publieke repository gaan.

1. **V1 · `/aanvraag` staat niet op `origin/main`.** De conversieweg is gebouwd
   en getoetst en is niet uitgerold. Zonder uitrol is er geen enkele echte
   aanvraag mogelijk.
2. **V7 · een beheersleutel staat in de historie van commit `23def60`.**
   Gemeten: dat bestand staat op **geen enkele remote tak**, is **geen
   voorouder** van `origin/main`, en HEAD loopt er ruim tachtig commits op voor.
   Het blokkeert dus een **push**, niet de branch. Historie herschrijven is
   onomkeerbaar en vraagt een expliciete opdracht.

3. **V10 · veertig interne documenten staan al op `origin/main`.** Gemeten op
   6 december 2026 met `node scripts/release/classificatie.mjs`: van de 3.494
   gevolgde bestanden horen er volgens §45 **928 niet in een publieke
   repository**, en daarvan staan er **40 al op `origin/main`**. Alle veertig
   vallen in de categorie **Interne onderzoeksdossiers** (`geschikt: NEE`) en
   staan alle onder `docs/`: het ontwerpsysteem (`vibe-design-tokens-v1.md`,
   `vibe-component-library-v1.md`, `vibe-web-brandbook-v1.md` en twaalf
   verwante), de negen `docs/compositions/*.json`, vijf `docs/qa/*.mjs` en de
   vier SEO-architectuurdocumenten.

   **Wat er NIET bij zit, en dat is apart gemeten per categorie:** van
   *Vertrouwelijke prijsconfiguratie* (11 bestanden), *Persoonsgegevens* (14) en
   *CRM-configuratie* (2) staat er **nul** op `origin/main`. De geheimenscan
   over alle gevolgde bestanden vindt bovendien geen credentialvorm
   (releasecriterium 11). Dit is dus **geen sleutel- of
   persoonsgegevenslek**; het is openbaarmaking van intern ontwerp- en
   SEO-materiaal, en de waarde daarvan is concurrentieel en niet juridisch.

   **Waarom dit niet zelf op te lossen is.** Weghalen uit de historie van een
   publieke repository is een destructieve historiewijziging, en die staat op de
   lijst van handelingen die een expliciete opdracht vragen. Wat zij ook niet
   doet: iets dat al publiek is, wordt er niet onpubliek van. De keuze is dus
   **aanvaarden** — en de classificatieregel voor deze veertig bijstellen zodat
   de poort niet elke ronde hetzelfde meldt — **of** verwijderen mét
   historieherschrijving, met de 888 nog niet gepushte bestanden in één keer
   mee. De tweede weg vraagt pushrecht en een expliciete opdracht; de eerste
   vraagt alleen een besluit.

   **Terugdraaiweg.** Bij aanvaarden: geen. Bij verwijderen: de volledige
   repository staat vóór de ingreep in de kluisback-up, en
   `node scripts/release/herstelproef.mjs` zet een back-up werkelijk terug —
   die smoke draait met opzet niet in droogloop omdat hij dat echt doet.

**V8 stond hier als derde punt en is geschrapt.** Hij luidde: *"de apex weigert
echte browsers. Gemeten: de apex geeft 403 aan Chrome, 400 aan Firefox en 301
aan curl."* Dat is op 3 december 2026 met een echte Chrome nagemeten en
weerlegd — `https://vibeenergy.nl/` geeft **301** (nginx) naar
`https://www.vibeenergy.nl/` en daar **200** (railway-hikari). De 403 trof
alleen `fetch` met een gespoofde browser-UA, dus het botfilter van de hoster.
Er is hier dus **geen directiebesluit nodig** en geen DNS-wijziging vereist.

Wat eventueel nog kan, als **aanbeveling** en niet als voorwaarde: de apex naar
Railway laten wijzen. Dat scheelt een hop en een filter van een derde partij.
Het is een DNS-wijziging en dus niet uitgevoerd; de grond staat onder V8 in
`docs/RELEASE-VOORWAARDEN.md`.

**En er is één punt BIJGEKOMEN, uit de onafhankelijke architectuurreview:**

4. **V9 · de aanvraagpagina weet in productie niet waar de API staat.**
   `window.VIBE_API` wordt nergens gezet, dus het formulier doet zijn verzoeken
   same-origin naar `/api/public/site` — en dat is de STATISCHE host. Gemeten:
   404 `text/html`. Dit is geen losse voorwaarde maar een **gevolg van V1 dat
   V1 niet noemde**: zolang `/aanvraag` 404 geeft komt niemand bij het
   formulier, en op het moment dat V1 is opgelost krijgt elke bezoeker met een
   geldig adres te zien *"Dit adres is niet teruggevonden"*.

   De keuze is van de directie omdat zij over hosting gaat: óf de API achter
   dezelfde origin zetten met een reverse proxy (te prefereren — geen CORS, de
   API-origin blijft uit de paginabron), óf `window.VIBE_API` vullen en CORS
   openzetten. Welke van de twee het wordt, bepaalt of er nog een wijziging in
   deze repository nodig is. Zie V9 in `docs/RELEASE-VOORWAARDEN.md`.

**Betrokken systeem.** De Git-remote; Railway; de reverse proxy of de
CORS-instelling van de API-service. (De DNS-zone niet: zie de schrapping
hierboven.)

**Benodigde toegang.** Pushrecht op de publieke repository; het Railway-project.

**Benodigde beslissing.** Of de historie wordt herschreven (en zo ja: met welke
coördinatie, want er werken meerdere werkbomen op deze machine), of dat er een
nieuwe schone branch zonder die commit wordt gepusht.

**Directe URL.** De repository- en Railway-URL's staan in
`docs/RELEASE-VOORWAARDEN.md` bij V1 en V7; zij worden hier niet herhaald
omdat één bron beter is dan twee.

**Voorbereide configuratie.** `railpack.json` met de exclude-lijst; de negen
controles van §58 staan op GOED 9/9; de herstelproef op HERSTELD 9/9 met een
geldige negatieve proef. Het commando voor de releasebranch wordt door
`node scripts/release/releasebranch.mjs` afgedrukt en **niet uitgevoerd**.

**Exacte uitvoeringsstappen.**
1. `node scripts/release/releasebranch.mjs` — moet 9/9 geven.
2. `node scripts/release/herstelproef.mjs` — moet 9/9 met negatieve proef GOED
   geven.
3. `node scripts/release/opslagbackup.mjs --proef` — moet PASS geven. Dit is de
   back-upVOORZIENING (manifest, incrementele ronde, integriteitscontrole,
   bewaartermijn); de herstelproef uit stap 2 is de proef daarop.
4. `node scripts/toets.mjs` — moet 0 fouten geven.
5. Maak de branch met het commando dat stap 1 afdrukt.
6. Lees V1 en V7 in `docs/RELEASE-VOORWAARDEN.md` en volg de stappen daar.

**Verwachte benodigde tijd.** De drie poorten: ongeveer tien minuten samen. De
uitrol zelf: zie V1.

**Afhankelijke functionaliteit.** Alles wat een echte aanvrager moet kunnen:
fase A in zijn geheel, en daarmee elke meting over conversie.

**Activeringstest.** Na uitrol: `GET https://<apex>/aanvraag/` moet 200 geven in
een echte browser — via de omleiding naar `www`, die op 3 december 2026 met een
echte Chrome is nagemeten — en de controle onder V1 in
`docs/RELEASE-VOORWAARDEN.md`.

**Rollback.** Zie de terugvalparagraaf onder V1 in dat bestand. De
rollback van een boomtoestand is lokaal geproefd: `herstelproef.mjs`, het
onderdeel `release-rollback`, zet een beschadigde boom bit voor bit terug. Een
NUMMER staat hier niet meer: de lijst van §60 is sinds deze ronde gegroeid en
onderdeel 7 is nu `schedulerstaat`, niet de rollback.

---

## A3 · Zichtbaarheidsbesluiten: Capaciteitskaart, dashboard, SEO-publicatie

**Exacte reden.** Drie besluiten over wat er openbaar mag. Zij zijn
gecombineerd omdat zij alle drie dezelfde vorm hebben: de techniek staat klaar
en weigert uit zichzelf, en alleen een bevoegd besluit kan dat veranderen.

1. **De Capaciteitskaart weigert `COMMERCIELE_HERPUBLICATIE` en `SEO_PAGINA`**
   (V3). Gevolg, gemeten: de netcongestiemonitor bestaat als product met zes
   velden en zeven gemeten kanalen, en draagt **nul waarden**. Van de vier
   Authority-producten mag er precies één openbaar — de gemeentelijke
   energieprofielen, met vijf bronnen die alle vijf `publiek: true` zijn.
2. **Het dashboard is in productie niet bereikbaar** (V6). `beheer/` staat in de
   exclude-lijst van `railpack.json`. Dat is een keuze, en zij is omkeerbaar.
3. **Massale SEO-publicatie is niet toegestaan zonder aantoonbare bevoegdheid**
   (§5). Gemeten: 4.701 routes in het register, 78 kandidaten over negen
   families met een publicatiebeslissing per kandidaat, 8 pagina's geschreven,
   **0 gepubliceerd**.

**Betrokken systeem.** `scripts/rapport/capaciteit/bron.mjs` en het rechtenmodel
in `RECHTEN`; `railpack.json`; `data/seo/publicatiebesluit.json` en
`data/seo/vlaggen.json`.

**Benodigde toegang.** Voor 1: de licentievoorwaarden van de netbeheerders —
een juridische vraag, geen technische. Voor 2 en 3: bevoegdheid over wat er op
het publieke domein komt.

**Benodigde beslissing.**
1. Wordt er bij de netbeheerders een herpublicatierecht gevraagd of gekocht, of
   blijft de Capaciteitskaart uitsluitend in de toegestane vormen (dienst,
   opvraging, interne verwerking, klantrapport)?
2. Mag het beheerscherm in productie bestaan, en zo ja achter welke toegang?
3. Welke SEO-batches mogen worden gepubliceerd, en in welk tempo?

**Directe URL.** De voorwaarden per netbeheerder staan per transportvorm in
`data/netbeheerders/transportvormen.json`, met per vorm de URL, de HTTP-status
en het aantal bytes dat op 30 november 2026 is gemeten.

**Voorbereide configuratie.** De poort is er al en weigert uit zichzelf:
`mag(GEBRUIKSVORM)` geeft per vorm TOEGESTAAN of GEWEIGERD, en de licentiepoort
van de Authority-producten laat een product niet door als één bron
`publiek: false` draagt. De SEO-publicatiebatch draagt per kandidaat een
publicatiebeslissing met de grond erbij.

**Exacte uitvoeringsstappen.**
1. Leg het besluit per gebruiksvorm vast in het rechtenregister, met de bron van
   het recht en de datum.
2. `node scripts/toets.mjs` — de licentiepoorttoetsen meten of de nieuwe stand
   consistent is.
3. Voor de publicatiekant: `node scripts/seo/audit.mjs` en
   `npm run seo:artefact` vóór elke batch.

**Verwachte benodigde tijd.** Besluit 1 vraagt contact met zeven netbeheerders;
dat is geen schatting die hier hoort. Besluit 2 en 3: de wijziging zelf is een
regel in een configuratiebestand plus de poorten, ongeveer een uur.

**Afhankelijke functionaliteit.** Besluit 1: de netcongestiemonitor en elke
openbare pagina die een gebiedsstand zou noemen. Besluit 2: het beheerscherm in
productie. Besluit 3: fase D in zijn geheel.

**Activeringstest.** Na besluit 1: `npm run authority:producten` moet de
netcongestiemonitor van GESLOTEN naar gevuld brengen, en de licentiepoort moet
dat toelaten. Na besluit 2: de controle onder V6. Na besluit 3:
`npm run seo:poort` en `npm run seo:artefact` moeten groen zijn vóór publicatie.

**Rollback.** Elk van de drie is één waarde in een configuratiebestand terug.
Let op: een gepubliceerde SEO-pagina is **niet** met een configuratiewijziging
teruggedraaid — die staat dan in een zoekindex. Zie
`data/seo/historische-urls.json` voor de doorverwijsstructuur.

---

## A4 · Externe diensten met een sleutel

**Exacte reden.** Vier integraties staan technisch klaar en hebben nog nooit met
de echte dienst gesproken, omdat er geen sleutel is en een sleutel niet kan
worden gemeten.

| dienst | eis | stand | wat er klaarstaat |
|---|---|---|---|
| CRM | INT-01 | MET_TESTADAPTER | `api/adapters/crm.js`; leads met herkomst per veld; `crm.zetStatus()` bestaat en heeft één aanroeper, in een toets |
| e-mail | INT-02 | MET_TESTADAPTER | `api/adapters/mail.js`; berichten met een verlopende link en zonder bijlage |
| EP-Online | INT-03 | WACHT_OP_ACTIVERING | `RECHTEN.ep_online` staat op `klantrapport: false`; de licentiepoort weigert het veld mét reden, dus er komt **0** energielabel in een klantrapport |
| GSC en GA4 | INT-05 | NIET_AFGEROND | geen adapter; er is geen eigendomsverificatie en dus geen enkele meting |

**Betrokken systeem.** `api/adapters/`; `intelligence/.env.voorbeeld`;
`scripts/rapport/bronnen.mjs` (het bronregister met per bron de `secretnaam`).

**Benodigde toegang.** Per dienst een sleutel of een geverifieerd eigendom:
een CRM-API-sleutel met schrijfrecht op deals en regels; een API-sleutel van de
maildienst plus een geverifieerd afzenderdomein; een EP-Online-licentie; en
eigendomsverificatie van het domein in Search Console plus een GA4-property.

**Benodigde beslissing.** Voor EP-Online is het een **licentievraag**, niet een
sleutelvraag: mag een energielabel in een klantrapport worden opgenomen? De
poort staat nu op nee, en dat is de veilige stand.

**Directe URL.** Per bron staat de `secretnaam` in `BRONREGISTER`
(`scripts/rapport/integratiebeheer.mjs`); het beheerscherm toont die lijst op
`/api/intern/beheer/bronnen`. De aanvraag-URL's staan niet in dit document
omdat zij in deze sessie niet zijn gemeten.

**Voorbereide configuratie.** `intelligence/.env.voorbeeld` draagt elke
geheim-sleutel met een **LEGE** waarde — gemeten door
`scripts/release/secretaudit.mjs`, die ook meet dat geen enkel template een
gevulde sleutel of een externe verbindings-URL met wachtwoord draagt. De
adapters lezen hun modus uit `MAIL_MODUS` en `CRM_MODUS`; alles behalve `test`
betekent echt.

**Exacte uitvoeringsstappen.**
1. Zet de sleutels in de omgeving van de doelomgeving. **Niet** in de
   repository: `secretaudit.mjs` draait in de releasepoort en zou dat vinden.
2. `node scripts/activeer.mjs` — de centrale activeringsprocedure (zie onder).
   Zij doet per dienst een **alleen-lezen** proef en verandert niets.
   **Let op welke namen zij per dienst keurt.** Tot ronde 3 keurde zij de
   CRM-dienst op `INTEL_CRM_TOKEN` en `INTEL_CRM_SOORT`, en gemeten leest
   `api/adapters/crm.js` die twee nergens: deze stap keurde een dienst op de
   verkeerde variabelen. Zij leest nu `CONFIGURATIEVARIABELEN` uit de adapter
   zelf en drukt per variabele af of hij is gezet en welke terugval er anders
   geldt. De leadadapter vraagt **geen geheim**; wat er voor hem telt, staat in
   `activeringsprocedure.md` onder "De CRM-leadoverdracht".
3. Pas daarna `MAIL_MODUS` en `CRM_MODUS` van `test` naar echt zetten, en
   uitsluitend in de doelomgeving.

**Verwachte benodigde tijd.** Per dienst het aanvragen van de sleutel: onbekend,
het hangt van de leverancier af. De activering en de controle daarna: ongeveer
tien minuten per dienst.

**Afhankelijke functionaliteit.** CRM: de leadoverdracht en de herleidbaarheid
van omzet naar acquisitiebron. E-mail: de negen opvolgacties van §12 — zeven van
de negen zijn mailacties. EP-Online: het energielabelveld in de rapportage. GSC
en GA4: elke uitspraak over vindbaarheid en conversie.

**Activeringstest.** `node scripts/activeer.mjs` per dienst; de proef moet voor
elke geconfigureerde dienst BEREIKBAAR zeggen met een gemeten antwoord. Daarna
voor e-mail en CRM: één rapportage via `scripts/demonstratie.mjs` in de
doelomgeving, en controleren dat het bericht is aangekomen op een
**eigen** adres — nooit op dat van een klant.

**Rollback.** Zet `MAIL_MODUS=test` en `CRM_MODUS=test`. De adapters leggen dan
weer alleen vast en versturen niets; dat is getoetst. Let op: een verzonden
e-mail en een aangemaakt CRM-record zijn **niet** terug te draaien. Daarom gaat
de activeringstest naar een eigen adres.

---

## A5 · IBIS: rechtstreekse levering en het codeboek

**Exacte reden.** De aanname van §15 — *"wanneer IBIS-toegang ontbreekt"* — is
weerlegd: de WFS-laag antwoordt. Gemeten op 3 december 2026, twee read-only
verzoeken, beide HTTP 200: `DescribeFeatureType` → 6.697 bytes met **56
attributen**, en `GetFeature&count=1` → 1.871 bytes met `numberMatched` 3.744.
Er zijn 37 attributen geoogst → 3.646 terreinen in 338 gemeenten.

Wat er dan nog niet kan, en waarom dat niet zelfstandig op te lossen is:

1. **De geografische begrenzing** (`the_geom`). Technisch op te vragen; de
   kostenbasis is gemeten op ongeveer 7,0 MB (3.744 × 1.871 bytes). Dat is een
   beslissing over de omvang van de repository.
2. **Het codeboek.** `WLOC_TYPE` draagt 19 waarden en er is **geen** codeboek
   dat zegt wat zij betekenen. De waarden reizen daarom mee met
   `betekenis: null`.
3. **Een rechtstreekse levering en een licentieverklaring op het endpoint.** Het
   registerrecord draagt CC-0; het endpoint zelf draagt geen verklaring. Een
   aanvraag daarover is een **externe aanvraagmail**, en die is niet toegestaan
   zonder bevoegdheid (§5). Er is dus geen aanvraag gedaan — nul verzonden.

**Betrokken systeem.** `scripts/rapport/bedrijventerreinen/bron.mjs`
(`IMPORTCONTRACT`, 56 attributen met hun afbeelding, 8 gemeten vallen);
`data/bedrijventerreinen/ibis-kenmerken.json`.

**Benodigde toegang.** Contact met het Interprovinciaal Overleg als bronhouder.

**Benodigde beslissing.** Of de geometrie in de repository mag (ongeveer 7 MB),
en of er een licentieverklaring en een codeboek worden opgevraagd.

**Directe URL.** Het WFS-endpoint en de typenaam staan in `IMPORTCONTRACT`, met
de gemeten HTTP-statussen en bytes erbij.

**Voorbereide configuratie.** Het importcontract is volledig: kanaal, typenaam,
formaat, CRS (EPSG:28992), de sleutel `RIN_NUMMER` in stelsel `IBIS_RIN`, de
gemeentesleutel, duplicaatcontrole op RIN en **nadrukkelijk niet op naam**
(ontdubbelen op naam laat 51 terreinen verdwijnen), vier harde en 33 zachte
attributen, en zeven leveringseisen.

**Exacte uitvoeringsstappen.**
1. Besluit over de geometrie. Bij ja:
   `node scripts/rapport/bedrijventerreinen/haal.mjs` met de geometrievlag.
2. Voor codeboek en licentie: één bericht aan de bronhouder met de drie vragen
   uit de leveringseisen van `IMPORTCONTRACT`.

**Verwachte benodigde tijd.** De geometrieoogst: één verzoek, enkele minuten,
plus de repositorygroei. Het contact: onbekend.

**Afhankelijke functionaliteit.** Vier van de veertien §15-velden wachten op de
terreingrens: vastgoedvoorraad, bedrijfssectoren, bouwjaren en dakpotentieel.
Zonder grens kunnen die niet van een gemeentetelling worden afgeleid — gemeten
verschil: 3.646 terreinen tegen 338 gemeenten, een factor elf.

**Activeringstest.** `node --test scripts/rapport/bedrijventerreinen/test/` moet
groen blijven, en de vier velden moeten van ONTBREEKT naar een herkomstklasse
gaan.

**Rollback.** Verwijder het geometrieveld uit het register; de laag valt terug
op de 37 attributen die er nu zijn. Gemeten: zonder
`ibis-kenmerken.json` valt de laag terug op het zevenveldenbestand en levert
nog 1 van de 5 kansregels — dus de terugval is getoetst en niet aangenomen.

---

## A6 · Rapportsamenstelling: wat verlaat de kern naar de technische bijlage

**Requirement.** RPT-02

**Toegevoegd op 5 december 2026**, na de bladvullerronde van RPT-02
(commit `584bf88e`). Deze actie staat hier pas sinds die ronde heeft aangetoond
dat het resterende verschil **niet** met een technische reparatie te overbruggen
is. Tot dat moment was dit géén directiebesluit maar een openstaande reparatie,
en §77 verbiedt uitdrukkelijk een taak op deze lijst die zelfstandig kon worden
uitgevoerd.

**Exacte reden.** De gemeten rapportagelengtes liggen boven de bandbreedte die
RPT-02 stelt. De vorige grond schreef dat toe aan versnippering in de
bladvuller. **Die premisse is weerlegd met een tegenproef**, en dat is de kern
van deze actie: met de snipperdrempel op 0 — de vuller op zijn maximum — zakt
het wit van 6.866 naar 5.375 mm en komt er een blad **bij** (196 in plaats van
195). Wat aan wit wordt gewonnen, komt terug als modulekoppen en tabelkoprijen.

De post die over bladen beslist is dus niet wit maar **wit plus splitsprijs**, en
die is invariant onder de drempel: 427 tot 655 mm per document, terwijl de band
er 50 tot 310 mm van toestaat. Er is geen instelling van de vuller die dat gat
dicht.

De technische kant is intussen wél gedaan en levert: `loontBreken` toetst nu
`ruimteNaKop` in plaats van het bruto gat, en een splitsbaar eerste blok hoeft
niet meer heel in dat gat te passen. Uitkomst: voorbeeld 08 van 9 naar 8
inhoudsbladen, de set van 196 naar 195, wit 7.077 → 6.866 mm, geen document
langer, en 21 van de 21 PDF-poorten PASS — de faalmodus waar de oude grond voor
waarschuwde, een blad zonder voetregel, trad niet op.

**Betrokken systeem.** `scripts/rapport/render.mjs` (`loontBreken`,
`bladplanVoor()`); `scripts/rapport/contracten.mjs` (`bandhaalbaarheid()`,
`BANDOORDEEL.BOVEN_VULBUDGET`, `verspildMm` naast `verspildToegestaanMm`);
`scripts/rapport/bladkeuring.mjs`.

**Benodigde toegang.** Geen technische toegang. Dit is een redactioneel besluit
over de vorm van het klantrapport.

**Benodigde beslissing.** Drie vragen, en zij sluiten elkaar niet uit:

1. **Welke blokken verlaten de kern naar de technische bijlage?** §30 noemt voor
   die bijlage methodologie en detailtabellen. Dit is de zwaarste van de drie,
   want §28 vraagt dat de bijlage **afzonderlijk** beschikbaar is: een blok dat
   de kern verlaat, is weg uit het stuk dat een prospect kan krijgen.
2. **Mag de leesorde van de modules wijzigen?** Een andere orde laat blokken
   anders tegen de bladgrenzen aanvallen en kost geen inhoud.
3. **Mag een figuur of een kaderalinea over een bladgrens breken?** Dat is
   vandaag verboden en het is de duurste enkele regel in de splitsprijs.

**Directe URL.** n.v.t. — geen externe dienst.

**Voorbereide configuratie.** `bandhaalbaarheid()` geeft per type al het vierde
oordeel `BOVEN_VULBUDGET` met `verspildMm` naast `verspildToegestaanMm`, dus de
uitkomst van elke keuze is per document te meten vóórdat zij wordt doorgevoerd.
`bladplanVoor()` geeft wit en splitsprijs **per blad**, zodat zichtbaar is welk
blok welke post veroorzaakt.

**Exacte uitvoeringsstappen.**
1. Besluit per vraag hierboven, en leg bij vraag 1 vast wélke blokken.
2. Meet met `bladplanVoor()` per voorbeeld wat de keuze oplevert, vóór de
   verplaatsing.
3. Draai de bladkeuring en de 21 PDF-poorten; een blad zonder voetregel is een
   harde weigering.

**Verwachte benodigde tijd.** Het besluit: onbekend. De uitvoering en de meting
daarna: enkele uren, want elke verplaatsing vraagt een hermeting over de hele
voorbeeldset.

**Afhankelijke functionaliteit.** RPT-02 (de bandbreedte per rapportagetype) en
daarmee elk oordeel dat `binnenBladgrens()` afgeeft.

**Activeringstest.** `node docs/strategisch-dossier/gedeeltelijk.mjs` — RPT-02
hoort dan niet meer op `ONTWERPBESLUIT` te staan.

**Rollback.** Zet de verplaatste blokken terug in de kern. Er gaat niets stuk:
de bijlage en de kern lezen dezelfde rapportstructuur.

> **EEN GEMETEN PRECEDENT, en het is de reden dat vraag 1 een besluit is en geen
> opruimklus.** Een eerdere ronde verplaatste "Gebruikte bronnen" (169 mm) naar
> de bijlage en moest dat terugdraaien: een toets wees aan dat een
> herkomstoverzicht een bronvermelding is, en §30 houdt bronvermeldingen juist
> bij de gegevens. Wie blokken op lengte kiest in plaats van op functie, haalt
> precies het verkeerde blok weg.

---

## A7 · Uitrol van de scheduler, de workers en de monitoring

**Requirement.** PROD-06

**Toegevoegd op 5 december 2026**, bij de registratie van §59
Deploymentvoorbereiding als requirement PROD-06. Dertien van de zestien
onderdelen van §59 zijn voorbereid met een bestaand pad en een eigen bewijsregel;
deze actie gaat over de drie die dat niet zijn, en alle drie vragen een besluit
in plaats van code.

**Exacte reden.** Zelf nagemeten op 5 december: `railpack.json` in de wortel
draagt precies drie sleutels — `$schema`, `provider: "staticfile"` en `exclude` —
en **nul diensten**. Er is dus geen enkele servicedefinitie die een
langlopend proces uitrolt, en een statische host levert geen proces.

1. **Scheduler.** Welke host hem draait en met welk interval, is een
   uitrolbesluit. De scheduler zelf bestaat en werkt lokaal.
2. **Workers.** Dezelfde ontbrekende servicedefinitie, plus een schaalbesluit:
   hoeveel workers en op welke host. De worker-CLI bestaat —
   `intelligence/src/cli/worker.ts`, nagemeten aanwezig.
3. **Monitoring.** Er is geen externe monitor en geen alarmbestemming. Een
   alarm vraagt een postbus of een webhook, en die bestaat buiten deze
   repository. §5 sluit betaalde aankopen, abonnementen en nieuwe
   contractuele verplichtingen uit, dus kan dit hier niet worden geregeld.

**Betrokken systeem.** `railpack.json`; `scripts/sync/scheduler/`;
`intelligence/src/cli/worker.ts`; `scripts/release/deploymentplan.mjs` (de poort
die de zestien onderdelen meet).

**Benodigde toegang.** Toegang tot de hostingomgeving, en voor de monitoring een
bestemming (postbus of webhook) die buiten deze repository bestaat.

**Benodigde beslissing.** Vier vragen:
1. Welke host draait de scheduler, en met welk interval per brontaak?
2. Hoeveel workers, op welke host, en met welke schaalregel?
3. Welke alarmbestemming — een bestaande postbus, of een webhook naar een
   dienst die al in gebruik is? Een nieuwe betaalde dienst valt buiten §5.
4. Wordt `railpack.json` uitgebreid met diensten, of krijgt elke dienst een
   eigen configuratie met een eigen root? De API-bouwpoort meldt al dat de
   API-dienst niet uit de wortel te bouwen is: die `exclude`-lijst sluit alle
   insluitregels uit.

**Directe URL.** n.v.t. — welke hostingomgeving het wordt, is vraag 1.

**Voorbereide configuratie.** `node scripts/release/deploymentplan.mjs` noemt
per onderdeel de stand met zijn grond, en `node scripts/activeer.mjs` doet per
externe dienst een alleen-lezen proef zonder iets te wijzigen. De dertien
voorbereide onderdelen hoeven niet opnieuw te worden bekeken.

**Exacte uitvoeringsstappen.**
1. Besluit per vraag hierboven.
2. Leg de servicedefinities vast; `railpack.json` is nu niet gewijzigd en draagt
   nog steeds nul diensten.
3. `node scripts/release/deploymentplan.mjs` — de drie onderdelen horen dan van
   NIET VOORBEREID naar voorbereid te gaan.

**Verwachte benodigde tijd.** Het besluit: onbekend. De configuratie en de
controle daarna: enkele uren.

**Afhankelijke functionaliteit.** De automatische actualisatie (AUT-05 en §35)
draait na uitrol pas zonder dat een mens de keten start. Zolang deze actie open
staat, is actualisatie een handmatige handeling — en dat is precies wat §35
niet wil.

**Activeringstest.** `node scripts/release/deploymentplan.mjs` meldt zestien van
de zestien onderdelen voorbereid, en `node docs/strategisch-dossier/
gedeeltelijk.mjs` draagt PROD-06 niet meer.

**Rollback.** Verwijder de servicedefinities. De statische website blijft
draaien zoals nu; zij is niet van deze diensten afhankelijk.

> **EEN GROND DIE IS ACHTERHAALD, en hij hoort hier rechtgezet.**
> `scripts/release/deploymentplan.mjs` geeft bij het onderdeel Scheduler als
> tweede grond dat *"bevinding 21 van de review (de scheduler heeft geen slot)
> nog open staat"*. Zelf nagemeten op 5 december:
> `scripts/qa/kritieke-bevindingen.json` zet die bevinding op **OPGELOST** met
> `scripts/sync/scheduler/test/slot.test.mjs` als bewijs (regel 112), en dat
> bestand bestaat. Van de dertig bevindingen in dat register staan er 28 op
> OPGELOST en 2 op DEELS_OPGELOST.
>
> Het oordeel NIET VOORBEREID blijft overeind op de EERSTE grond — er is geen
> servicedefinitie — dus de poortuitslag verandert niet. De tekst van die
> tweede grond is wel verouderd en het verschil hoort te blijken: een poort die
> een juist oordeel op een achterhaalde grond geeft, is bij de volgende
> verandering niet meer te vertrouwen.

---

## A8 · Welke van de vijfentwintig databronnen moet het platform werkelijk verversen

**Requirement.** AUT-05

**Toegevoegd op 5 december 2026**, nadat twee van de drie niet-draaiende regels
van §35 wél zijn gebouwd. Cache-invalidatie draait nu werkelijk — `voerHerbouwUit()`
voert de herbouwstappen uit, hasht elk uitvoerbestand vóór en na, en zet terug
wat een stap wegnam — en de geografische herberekening draait over de volledige
gecommitte voorraad: 342 van 342 gemeenteprofielen bewezen, 0 niet te
herberekenen. Deze actie gaat over de derde regel.

**Exacte reden.** §35 vraagt *"Sluit alle operationele databronnen aan op het
centrale synchronisatiemodel."* Gemeten na deze ronde: **7 van de 25 bronnen uit
het BRONREGISTER hebben een schedulertaak** (9 taken, was 5 bronnen met 6
taken). De achttien andere dragen nu geen namenlijst meer maar een **afgeleide
grond per bron**: 4 GEEN_SLEUTEL, 1 UITGESCHAKELD, 5 GEEN_BULKROUTE,
8 GEEN_AFNEMER, 0 AAN_TE_SLUITEN, 0 zonder grond.

Die laatste twee klassen zijn de reden dat dit een besluit is en geen
reparatie, en het verschil is precies wat §35 onbeantwoord laat:

- **GEEN_BULKROUTE (5).** Deze bronnen worden **per aanvraag** bevraagd via een
  adapter en hebben geen gecommit register om te verversen. Een taak toevoegen
  betekent een bulkroute invoeren voor een bestand dat niet bestaat.
- **GEEN_AFNEMER (8).** Deze bronnen worden door **geen enkele module** in deze
  boom gelezen. Ze verversen zou gegevens actueel houden die niemand gebruikt;
  ze aansluiten betekent eerst een afnemer **bouwen**.

**De vraag is dus wat "operationeel" betekent.** Een bron in het register zonder
afnemer is óf een bron die het platform hoort te gaan gebruiken — en dan is dat
nieuwe functionaliteit die de opdracht niet vraagt — óf een bron die niet
operationeel is en dat ook hoort te zeggen. Dat onderscheid kan hier niet worden
gemeten: het volgt uit wat het platform commercieel moet doen.

**Betrokken systeem.** `scripts/sync/scheduler/taken.mjs` (het taakregister en
`aansluiting()`); `scripts/sync/scheduler/cli.mjs aansluiting`; het BRONREGISTER
met `RECHTEN` per bron.

**Benodigde toegang.** Voor vier bronnen een sleutel die hier niet staat
(`ep_online`, `gsc`, `kvk`, `dso_ozon`); voor `kvk` daarnaast een abonnement van
€ 6,40 per maand, wat §5 als aankoop uitsluit. Voor `tennet` een juridische
vrijgave: het BRONREGISTER zet die bron vast op UITGESCHAKELD met als grond
*"TenneT: alle rechten zijn voorbehouden"*.

**Benodigde beslissing.** Drie vragen:
1. Welke van de acht bronnen zonder afnemer moet het platform gaan gebruiken?
   Per bron die blijft staan: hoort zij uit het BRONREGISTER, of wacht zij op
   een afnemer die later komt?
2. Voor de vijf bronnen zonder bulkroute: komt er een gecommit register, of
   blijft per-aanvraag de bedoeling? Het tweede is een geldig antwoord en dan
   hoort §35 die bronnen niet te eisen.
3. Wordt de sleutel voor `ep_online`, `gsc` en `dso_ozon` geregeld? Dat raakt
   ook DATA-04 en INT-05, die op dezelfde sleutels wachten.

**Directe URL.** n.v.t. — de vier sleutels horen bij A4, Externe diensten met
een sleutel.

**Voorbereide configuratie.** `node scripts/sync/scheduler/cli.mjs aansluiting`
geeft per bron de stand met zijn grond, afgeleid en niet opgesomd. Komt er een
afnemer of een sleutel bij, dan verschuift die bron uit zichzelf naar
AAN_TE_SLUITEN — er is geen lijst die iemand moet bijwerken.

**Exacte uitvoeringsstappen.**
1. Besluit per vraag hierboven.
2. Voor een bron die het platform gaat gebruiken: eerst de afnemer, dan de taak.
   Andersom levert een taak die data verversen die niemand leest.
3. Voor een bron die niet operationeel is: zet de status in het BRONREGISTER en
   leg de grond vast. De aansluitstand neemt dat over.
4. `node scripts/qa/acceptatie-35.mjs` — regel 11 gaat dan van DRAAIT_NIET naar
   DRAAIT.

**Verwachte benodigde tijd.** Het besluit: onbekend. Per bron die wordt
aangesloten: enkele uren, want een afnemer en een validatie horen erbij.

**Afhankelijke functionaliteit.** §35 regel 11, en daarmee requirement AUT-05.
De twee regels die nu wél draaien — cache-invalidatie en geografische
herberekening — zijn hier niet van afhankelijk.

**Activeringstest.** `node scripts/sync/scheduler/cli.mjs aansluiting` meldt nul
bronnen op AAN_TE_SLUITEN **en** nul zonder grond, en
`node docs/strategisch-dossier/gedeeltelijk.mjs` draagt AUT-05 niet meer.

**Rollback.** Haal de taak uit het taakregister. De bron valt dan terug op de
afgeleide grond; er gaat niets stuk, en de negatieve proef in
`scripts/sync/scheduler/test/aansluiting.test.mjs` meet precies dat — zij haalt
per aangesloten bron zijn taken weg en eist dat die bron als AAN_TE_SLUITEN
terugkomt.

> **TWEE DINGEN DIE HIER NIET ZIJN GEDAAN, met de reden.**
>
> **De publicatiestappen van de herbouwketen voeren niet uit.** `genereer.mjs`
> schrijft honderden HTML-bestanden naar een pad dat tijdens de run wordt
> berekend en ruimt met `rmSync` ook op; `sitemap.mjs` schrijft `sitemap.xml` en
> `robots.txt` in de webwortel. §5 verbiedt massale SEO-publicatie zonder
> besluit, dus komen beide per cyclus op GEWEIGERD met het gemeten waarom in het
> journaal. Dat is geen gat maar een grens.
>
> **De acht naamafwijkingen in de profielvoorraad zijn niet weggewerkt.** Drie
> zijn een schrijfwijzeverschil dat de herberekening zou overnemen, maar bij
> vijf laat de registernaam een onderscheidend achtervoegsel weg — `Laren (NH.)`
> wordt `Laren`. Een gebiedsprofiel drukt zijn naam af in een klantdocument, dus
> welke van de twee daar hoort te staan is een inhoudsbesluit. Het schrijven
> staat daarom standaard UIT en geen enkel gecommit profiel is herschreven.

---

## De centrale activeringsprocedure

§77 vraagt: *"Bereid waar mogelijk één centrale activeringsprocedure voor."*

`node scripts/activeer.mjs`

Die procedure:

- leest per externe dienst of de sleutel in de omgeving staat, en **drukt de
  sleutel nooit af**;
- doet per geconfigureerde dienst één **alleen-lezen** proef en meldt wat zij
  heeft gemeten;
- doet voor een dienst zonder sleutel niets en zegt welke variabele er mist;
- verandert **niets**: geen record, geen bericht, geen configuratie;
- zegt per dienst welke van de vijf gereedheidsgradaties van §78 van toepassing
  is op grond van wat zij werkelijk heeft gemeten.

Zij vervangt A1, A2, A3 en A5 niet: die zijn besluiten, en een script kan geen
besluit nemen.
