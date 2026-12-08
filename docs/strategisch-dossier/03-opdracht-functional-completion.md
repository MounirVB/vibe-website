# VIBE ACQUISITION ENGINE — FUNCTIONAL COMPLETION ORDER

> **LETTERLIJK.** Dit is de directieopdracht zoals aangeleverd op 5 december 2026,
> woord voor woord overgenomen uit het sessietranscript. Niets is samengevat,
> geparafraseerd of weggelaten. De paragraafnummering is die van de opdracht
> zelf.
>
> Deze opdracht volgt op `01-opdracht-final-completion.md` en vervangt die niet:
> de eisen zijn cumulatief en de strengste geldt. Deze opdracht stelt
> functionele afronding BOVEN classificatie.

---

## 1. Directiebesluit

De laatste oplevering vanuit commit 82560059 is beoordeeld.

De technische vooruitgang wordt erkend. De volledige functionele afronding wordt nog niet geaccepteerd.

De Mandatory Completion Order en alle oorspronkelijke strategische requirements blijven bindend.

De prioriteit verschuift vanaf nu nadrukkelijk naar functionele afronding.

Geen nieuwe algemene onderzoeksronde.

Geen nieuwe fundamentele architectuur.

Geen algemene uitbreiding van de testsuite zonder concrete relatie met ontbrekende functionaliteit of bevestigde defecten.

Maak het bestaande platform af.

## 2. Uitgangssituatie

- Final SHA: 82560059ab9071371389cfa0f85e3a7d2b4f08fe.
- 5969 geslaagde tests.
- 0 gefaalde tests.
- 2 overgeslagen tests.
- 1173 suites.
- 46/46 mutaties gedetecteerd volgens de gerapporteerde mutatieset.
- 337 gemeentepagina's publicatieklaar.
- 395 geïntegreerde conversieknoppen.
- 38 lokaal operationele requirements.
- 20 gedeeltelijk afgeronde requirements.
- 3 requirements met testadapter.
- 1 extern geblokkeerde requirement.
- 1 requirement wachtend op activering.
- 8 commerciële dekkingsgaten.
- 4 directiebesluiten.
- 8 van de 9 commerciële ingangen niet end-to-end getest.
- 6 ongedekte mutatieklassen.
- V7 en V12 blokkeren een push.

Verifieer deze uitgangssituatie tegen de actuele repository.

## 3. Functionele afronding heeft prioriteit

De vorige rondes hebben voldoende aangetoond dat groene tests geen bewijs zijn van volledige functionaliteit.

De opdracht is vanaf nu primair:

1. Ontbrekende functionaliteit implementeren.
2. Bestaande functionaliteit integreren.
3. Commerciële gebruikersreizen voltooien.
4. Zelfstandig uitvoerbare requirements afsluiten.
5. Productievoorbereiding voltooien.

Testen, reviews en documentatie ondersteunen deze werkzaamheden.

Zij zijn geen vervanging voor de werkzaamheden.

## 4. Alle 20 gedeeltelijke requirements

Behandel alle twintig gedeeltelijk afgeronde requirements.

De laatste classificatie geeft aan dat vijftien zelfstandig uitvoerbaar zijn.

Implementeer deze vijftien volledig.

Onderzoek de overige vijf op daadwerkelijke externe afhankelijkheden.

Per requirement:

- Ontbrekende functionaliteit.
- Concrete implementatie.
- Integratie.
- Gebruikersreis.
- Acceptatiecriteria.
- Onafhankelijk bewijs.
- Eindstatus.

Een nieuwe classificatie zonder implementatie is geen afronding.

Een nieuw bewijsveld zonder werkende functionaliteit is geen afronding.

Streef naar nul zelfstandig uitvoerbare gedeeltelijke requirements.

## 5. De 267 eerder geïdentificeerde gaten

Tijdens de eerdere strategische tegenlezing zijn 303 gaten geïdentificeerd, waarvan 267 zelfstandig uitvoerbaar.

Lever de volledige traceerbaarheid van deze gaten.

Classificeer ieder gat als:

- Aantoonbaar opgelost.
- Dubbel met een andere requirement.
- Zelfstandig uitvoerbaar en nog open.
- Extern geblokkeerd.
- Niet van toepassing met onderbouwing.

Implementeer alle zelfstandig uitvoerbare openstaande gaten.

Ontdubbel overlappende werkzaamheden zonder oorspronkelijke acceptatiecriteria te verliezen.

Geen administratieve afsluiting.

Geen scopevermindering.

## 6. Alle commerciële ingangen daadwerkelijk testen

Acht van de negen commerciële ingangen zijn nog niet end-to-end getest.

Dit is onvoldoende.

Gebruik representatieve synthetische klanttypen.

Realiseer en test de volledige keten voor:

- Zonnepanelen.
- Batterijopslag.
- Netcongestie.
- EMS.
- Laadinfrastructuur.
- Klimaat.
- Solar carports.
- Collectieve energieoplossingen.
- Vastgoedportefeuilles.

Gebruik de daadwerkelijk gegenereerde website.

Iedere reis moet minimaal ondersteunen waar relevant:

Landingspagina → contextspecifieke CTA → adres of gebied → klanttype → rapportage → CRM-testlead → commerciële kwalificatie → aanvullende gegevens → individuele energieanalyse → businesscase → offertevoorbereiding.

Niet uitsluitend losse componenttests.

Niet uitsluitend API-tests.

Niet uitsluitend demonstratiebestanden.

Gebruik de geïntegreerde applicatie.

## 7. De acht commerciële dekkingsgaten oplossen

Lees de oorspronkelijke §18-bevindingen.

Los alle acht commerciële dekkingsgaten op voor zover zelfstandig uitvoerbaar.

Maak onderscheid tussen:

- Ontbrekende implementatie.
- Ontbrekende gegevensoverdracht.
- Ontbrekende rapportagemodule.
- Ontbrekende commerciële opvolging.
- Ontbrekende calculatie.
- Ontbrekende offerte-integratie.
- Ontbrekende testdekking.
- Werkelijke externe afhankelijkheid.

Implementeer eerst.

Meet daarna.

## 8. De vier directiebesluiten

De directie wil geen tussentijdse technische beslissingen nemen.

Beoordeel alle vier openstaande directiebesluiten.

Wanneer het gaat om een veilige, omkeerbare technische of operationele keuze:

- Kies zelfstandig.
- Documenteer de afweging.
- Implementeer de gekozen oplossing.
- Ga verder.

Wanneer het gaat om financiële parameters:

- Gebruik bestaande aantoonbaar goedgekeurde configuratie.
- Ondersteun projectspecifieke invoer.
- Gebruik gemarkeerde testwaarden voor acceptatie.
- Publiceer geen onbevestigde prijzen.

Wanneer het gaat om juridische toestemming, externe accounttoegang of onomkeerbare productiehandelingen:

- Bereid alle onafhankelijke functionaliteit volledig voor.
- Isoleer uitsluitend de daadwerkelijke externe activering.

Maak van een ontbrekend directiebesluit geen algemene ontwikkelblokkade.

## 9. Commerciële opvolging

Controleer dat alle rapportageaanvragen daadwerkelijk kunnen doorstromen naar:

- Leadkwalificatie.
- Toegewezen medewerker.
- Aanvullende gegevensverzameling.
- Individuele analyse.
- Technische businesscase.
- Financiële businesscase.
- Offertevoorbereiding.

Gebruik de bestaande CRM-, dashboard- en offertearchitectuur.

Geen parallel commercieel systeem.

Geen echte klantcommunicatie tijdens acceptatie.

## 10. Authority Engine

Controleer de volledige oorspronkelijke Authority-scope.

Lever minimaal drie daadwerkelijk geïntegreerde informatieproducten met rechtmatig beschikbare echte gegevens.

Geen uitsluitend offline fixtures.

Geen uitsluitend voorbereide adapters.

Geen uitsluitend documentatie.

Gebruik bestaande gebiedsprofielen, toegestane officiële gegevens, netbeheerderinformatie, lokale initiatieven en subsidie- of wetgevingsinformatie.

Respecteer alle gebruiksrechten.

## 11. Automatische actualisatie

Controleer dat alle bestaande operationele intelligence daadwerkelijk automatisch kan worden bijgewerkt.

Bewijs minimaal:

- Scheduler start.
- Bronactualisatie.
- Validatie.
- Versiewijziging.
- Cache-invalidatie.
- Herberekening.
- Actualisatie van rapportages.
- Actualisatie van SEO-kandidaten.
- Actualisatie van Authority-producten.
- Dashboardstatus.
- Foutafhandeling.
- Herstel na onderbreking.

Geen nieuwe schedulerarchitectuur wanneer de bestaande architectuur voldoet.

## 12. Gemeentepagina's

De 337 gemeentepagina's zijn volgens de laatste meting publicatieklaar.

Controleer waarom dit aantal afwijkt van de eerdere 326 gemeentepagina's en hoe het zich verhoudt tot de 342 gemeentelijke entiteiten.

Leg de exacte geografische dekking vast.

Controleer per publicatieklare pagina:

- Zelfstandige lokale informatiewaarde.
- Unieke gegevens.
- Bronrechten.
- Actualiteit.
- Commerciële zoekintentie.
- Contextspecifieke conversie.
- Interne links.
- Semantische uniciteit.
- Correcte structured data.

Een technische publicatiepoort alleen is onvoldoende.

337 technisch geldige pagina's zijn niet automatisch 337 inhoudelijk sterke SEO-pagina's.

Bereid gefaseerde publicatiebatches voor.

Geen ongeautoriseerde massapublicatie.

## 13. Firefox

Onderzoek zelfstandig of een geïsoleerde Firefox-testomgeving kan worden ingericht met bestaande toegestane tooling.

Gebruik bijvoorbeeld de bestaande browserautomatiseringsarchitectuur wanneer deze Firefox ondersteunt.

Installeer uitsluitend toegestane testdependencies.

Geen betaalde diensten.

Geen systeemwijzigingen waarvoor aanvullende bevoegdheden nodig zijn.

Een Firefox-user-agent geldt niet als een echte Firefox-browsermeting.

Wanneer echte Firefox-acceptatie aantoonbaar onmogelijk blijft, documenteer de exacte technische beperking.

Laat deze beperking de overige werkzaamheden niet blokkeren.

## 14. Zes ongedekte mutatieklassen

Beoordeel alle zes ongedekte mutatieklassen.

Voer de zelfstandig uitvoerbare mutaties uit.

Gebruik onafhankelijke verwachtingen.

Maak onderscheid tussen:

- Gedetecteerd.
- Overleefd.
- Equivalent.
- Technisch niet uitvoerbaar.
- Extern geblokkeerd.

Rapporteer equivalente mutaties afzonderlijk.

Presenteer niet-uitgevoerde mutaties niet als daadwerkelijk uitgevoerde en geslaagde mutaties.

Herstel relevante ontbrekende testdekking.

## 15. V7 en V12 — veilige release

De lokale historie bevat volgens de laatste meting een beheersleutel en 26 pandadressen.

Maak de veilige releasevoorbereiding definitief af.

Onderzoek de herkomst, gevoeligheid en mogelijke blootstelling van deze gegevens.

Verifieer of de betreffende commits ooit extern toegankelijk zijn geweest.

Bereid een schone lokale releasebranch voor die uitsluitend noodzakelijke en toegestane bestanden bevat.

Scan:

- Volledige releasehistorie.
- Actuele releasebestanden.
- Buildartefacten.
- Configuratie.
- Logs.
- Testfixtures.
- Opleveringspakket.

Verwijder geen oorspronkelijke ontwikkelingshistorie destructief.

Behoud de ontwikkelingshistorie veilig en privé.

Bereid noodzakelijke sleutelrotatie volledig voor.

Een bekende blootgestelde sleutel mag niet worden hergebruikt.

Geen push zolang de release niet aantoonbaar veilig is.

## 16. Definitieve dashboardintegratie

Controleer dat de volledige functionele scope vanuit de bestaande beveiligde Vibe-omgeving bruikbaar is.

Minimaal:

- Rapportages.
- Leads.
- Opportunity Intelligence.
- Commercial Intelligence.
- Geografische intelligence.
- Databronnen.
- Synchronisaties.
- Niveau 2 analyses.
- Niveau 3 businesscases.
- Offertevoorbereiding.
- SEO-publicatiebeheer.
- Authority-producten.

Geen afzonderlijke demonstraties als vervanging voor geïntegreerde functionaliteit.

## 17. Productievoorbereiding

Maak één veilige, reproduceerbare release-eenheid.

De volgende onderdelen moeten gezamenlijk functioneren:

- Website.
- Aanvraagroute.
- Publieke API-configuratie.
- Conversiecomponenten.
- Rapportageketen.
- CRM-adapter.
- E-mailadapter.
- Scheduler.
- Database.
- Dashboard.
- Feature flags.
- Monitoring.
- Back-up.
- Rollback.

Bereid een gefaseerde activering voor.

Geen ongeautoriseerde push of deployment.

## 18. Autonome uitvoering

Gebruik parallelle gespecialiseerde agents.

Verdeel de werkzaamheden op functionele afhankelijkheden.

Gebruik één centrale integratieverantwoordelijke.

Werk in gecontroleerde lokale worktrees.

Neem zelfstandig veilige, omkeerbare technische beslissingen.

Geen tussentijdse directievragen.

Geen nieuwe afzonderlijke opdrachten nodig.

Stop niet wanneer een testsuite groen is.

Stop niet wanneer een requirement opnieuw is geclassificeerd.

Stop niet wanneer een document is bijgewerkt.

Stop niet wanneer één externe afhankelijkheid ontbreekt.

## 19. Harde eindcriteria

De volgende oplevering moet aantonen:

- Nul zelfstandig uitvoerbare gedeeltelijke requirements.
- Volledige verantwoording van de 303 geïdentificeerde gaten.
- Nul zelfstandig uitvoerbare openstaande gaten.
- Alle negen commerciële ingangen end-to-end getest.
- Alle zelfstandig oplosbare commerciële dekkingsgaten gesloten.
- Alle zelfstandig beslisbare directiebesluiten afgehandeld.
- Volledige commerciële keten geïntegreerd.
- Authority Engine operationeel binnen beschikbare bronrechten.
- Automatische actualisatie operationeel.
- Veilige releasebranch.
- Geen kritieke zelfstandig oplosbare beveiligingsbevindingen.
- Volledige relevante eindacceptatie.
- Reproduceerbare oplevering vanuit de definitieve commit.

Wanneer een criterium niet kan worden gehaald, vermeld de exacte externe afhankelijkheid of harde technische uitvoeringslimiet.

Geen algemene PASS zolang zelfstandig oplosbare essentiële functionaliteit ontbreekt.

## 20. Definitieve oplevering

Maak na functionele afronding één nieuwe ZIP:

Vibe-Acquisition-Engine-Production-Ready-Review.zip

Neem minimaal op:

- Definitieve requirementsmatrix.
- Afhandeling van de 303 gaten.
- Afhandeling van de 20 gedeeltelijke requirements.
- Alle negen commerciële gebruikersreizen.
- Afhandeling van de acht commerciële dekkingsgaten.
- Afhandeling van de vier directiebesluiten.
- Werkende commerciële demonstraties.
- Rapportageniveaus 1, 2 en 3.
- Offerte-integratie.
- Authority-producten.
- Automatische actualisatie.
- SEO-publicatiebatches.
- Dashboardbeelden.
- Definitieve acceptatieresultaten.
- Security-review.
- Veilige releasevoorbereiding.
- Activeringsprocedure.
- Rollbackprocedure.
- Uitsluitend onvermijdelijke externe activeringshandelingen.
- Manifest met SHA-256-checksums.

Genereer het pakket vanuit de definitieve commit.

Verifieer de werkboom en het manifest in beide richtingen.

## 21. Definitieve instructie

De directie wil geen volgende oplevering waarin zelfstandig uitvoerbare werkzaamheden opnieuw worden doorgeschoven.

Maak de ontbrekende functionaliteit af.

Integreer haar.

Test de volledige gebruikersreis.

Laat onafhankelijk controleren.

Herstel bevestigde defecten.

Werk door.

De uiteindelijke maatstaf is niet 6000, 8000 of 10.000 groene tests.

De uiteindelijke maatstaf is een volledig geïntegreerd commercieel acquisitieplatform dat na de noodzakelijke externe activering daadwerkelijk kan worden ingezet voor leadgeneratie en omzet.

Begin onmiddellijk.
