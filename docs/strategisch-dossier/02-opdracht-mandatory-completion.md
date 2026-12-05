# VIBE ACQUISITION ENGINE — MANDATORY COMPLETION ORDER

> **LETTERLIJK.** Dit is de directieopdracht zoals aangeleverd op 4 december 2026,
> woord voor woord overgenomen uit het sessietranscript. Niets is samengevat,
> geparafraseerd of weggelaten. De paragraafnummering is die van de opdracht
> zelf.
>
> Deze opdracht volgt op `01-opdracht-final-completion.md` en vervangt die niet:
> de eisen zijn cumulatief en de strengste geldt.

---

## 1. Directiebesluit

De laatste oplevering is beoordeeld.

De onafhankelijke reviewronde en de gevonden defecten zijn waardevol. De huidige oplevering wordt echter niet geaccepteerd als definitieve afronding.

De oorspronkelijke Final Autonomous Completion & Production Readiness-opdracht blijft volledig van kracht.

De opdracht was om alle redelijkerwijs uitvoerbare werkzaamheden zelfstandig af te ronden.

Niet om resterende werkzaamheden te inventariseren en opnieuw aan de directie voor te leggen.

De directie geeft hierbij expliciet toestemming om alle negentien openstaande reviewbevindingen en alle gedeeltelijk afgeronde requirements binnen de bestaande veilige ontwikkelbevoegdheden zelfstandig af te handelen.

Er is geen aanvullende directiegoedkeuring nodig voor iedere afzonderlijke bevinding.

## 2. Uitgangssituatie

Gebruik de actuele repository en verifieer minimaal:

- Final SHA: 26a447c.
- Werkboomstatus.
- Centrale requirementsmatrix.
- Alle negentien reviewverslagen.
- docs/strategisch-dossier/reviewbevindingen.md.
- Alle eerdere ontwikkelopdrachten.
- De volledige oorspronkelijke Strategic Baseline.
- De Final Autonomous Completion-opdracht.

De laatste gerapporteerde stand:

- 3678 uitgevoerde tests, waarvan 3676 geslaagd en twee overgeslagen.
- 657 suites.
- 19 onafhankelijke reviewers.
- 30 kritieke bevindingen.
- 14 herstelde bevindingen.
- 19 openstaande bevindingen.
- 36 lokaal operationele requirements.
- 22 gedeeltelijk afgeronde requirements.
- 3 requirements met testadapter.
- 1 extern geblokkeerde requirement.
- 1 requirement wachtend op activering.
- 326 gemeentepagina's niet opnieuw gegenereerd.
- 21 requirements niet opnieuw vanaf nul gemeten.
- Volledige mutatieronde van 44 mutaties niet uitgevoerd.

Dit is een tussentijdse stand en geen definitieve eindacceptatie.

## 3. Geen nieuwe algemene ontwikkelingsronde

Maak geen nieuwe strategische architectuur.

Start geen nieuwe algemene onderzoeksfase.

Introduceer geen nieuwe productcategorieën.

Breid de scope niet onnodig uit.

De opdracht is uitsluitend:

- Bestaande defecten oplossen.
- Gedeeltelijk afgeronde functionaliteit afmaken.
- Ontbrekende integraties realiseren.
- Bestaande functionaliteit daadwerkelijk accepteren.
- Productievoorbereiding afronden.
- De volledige oorspronkelijke strategische scope behouden.

## 4. Alle negentien openstaande reviewbevindingen afhandelen

Lees iedere openstaande bevinding volledig.

Maak per bevinding een uitvoerbare herstelopdracht.

Leg vast:

- Bevinding-ID.
- Oorspronkelijk faalscenario.
- Betrokken component.
- Oorzaak.
- Ernst.
- Afhankelijkheden.
- Voorgestelde reparatie.
- Regressietest.
- Onafhankelijke hertest.
- Eindstatus.

Reproduceer eerst het oorspronkelijke defect.

Repareer vervolgens de onderliggende oorzaak.

Voeg een regressietest toe die vóór de reparatie aantoonbaar faalt en na de reparatie slaagt.

Laat de oorspronkelijke reviewer of een onafhankelijke vervangende reviewer de reparatie opnieuw beoordelen.

Sluit een bevinding uitsluitend wanneer de oorspronkelijke fout aantoonbaar niet meer reproduceerbaar is.

Een beschrijving van een toekomstige reparatie telt niet als oplossing.

Een documentatiewijziging telt niet als oplossing voor een softwaredefect.

Een extra test die het oorspronkelijke defect niet kan detecteren telt niet als regressietest.

## 5. Alle 22 gedeeltelijk afgeronde requirements voltooien

Controleer iedere gedeeltelijk afgeronde requirement.

Bepaal welke functionaliteit ontbreekt.

Implementeer alle ontbrekende onderdelen die zelfstandig uitvoerbaar zijn.

Maak onderscheid tussen:

- Ontbrekende implementatie.
- Ontbrekende integratie.
- Ontbrekende acceptatie.
- Ontbrekende testdekking.
- Ontbrekende externe toegang.
- Ontbrekende juridische toestemming.

Verplaats geen requirement naar een gunstigere status zonder aantoonbaar bewijs.

Verander acceptatiecriteria niet om een bestaande implementatie alsnog te laten slagen.

Verwijder geen oorspronkelijke functionaliteit om een requirement eenvoudiger af te ronden.

Het doel is nul zelfstandig oplosbare gedeeltelijk afgeronde requirements.

## 6. Requirementsmatrix onafhankelijk valideren

De eerdere dubbele status-sleutels zijn een fundamenteel defect in de voortgangsadministratie.

Voer daarom een volledige structurele controle uit.

Controleer:

- Unieke requirement-ID's.
- Unieke sleutels binnen ieder requirementobject.
- Geldige statuswaarden.
- Verplichte bewijsvelden.
- Geldige implementatielocaties.
- Geldige testverwijzingen.
- Geldige reviewverwijzingen.
- Afhankelijkheden.
- Herkomst.
- Acceptatiecriteria.

Gebruik een parser of validatiemechanisme dat dubbele sleutels expliciet weigert.

Een parser waarbij de laatste sleutel stilzwijgend wint, is niet voldoende.

Voeg negatieve tests toe met dubbele statusvelden en andere dubbele sleutels.

De validatie moet falen voordat de inhoudelijke matrix wordt verwerkt.

## 7. De 21 betrokken requirements opnieuw meten

Meet alle 21 requirements die eerder dubbele statusvelden bevatten volledig opnieuw.

Gebruik niet uitsluitend de bestaande bewijsvelden.

Controleer de actuele implementatie.

Voer de relevante tests opnieuw uit.

Controleer de daadwerkelijke gebruikersreis waar van toepassing.

Leg nieuw testbewijs vast.

Laat de uitkomst onafhankelijk controleren.

Pas de status uitsluitend aan op basis van de nieuwe metingen.

Controleer tevens de overige requirements op vergelijkbare administratieve of inhoudelijke afwijkingen.

## 8. Eén centrale rekenkern voor zonneopbrengst

Los de verschillende rekenpaden voor zonneopbrengst structureel op.

Gebruik één centrale, gevalideerde berekening voor:

- Managementsamenvatting.
- Technische rapportagemodules.
- Opportunity Intelligence.
- Financiële calculaties.
- Gebiedsprofielen waar relevant.
- Businesscases.
- Offertevoorbereiding.

Alle afgeleide resultaten moeten dezelfde bronwaarden, aannames en berekeningsversie gebruiken.

Voorkom dat twee pagina's binnen dezelfde rapportage verschillende resultaten tonen voor dezelfde configuratie.

Test:

- Platte daken.
- Hellende daken.
- Meerdere dakvlakken.
- Verschillende oriëntaties.
- Verschillende hellingshoeken.
- Ontbrekende dakgegevens.
- Afrondingsverschillen.
- Individuele appartementen.
- Appartementencomplexen.
- Portefeuilles.
- Gebiedsaggregaties.

Behoud het onderscheid tussen theoretisch, indicatief en technisch realiseerbaar potentieel.

## 9. Bronplicht en datakwaliteit

Los de bevinding rond bronplicht op.

Iedere feitelijke claim moet voldoen aan het bestaande bron- en bewijscontract.

Controleer alle bestaande rapportagetypen.

Wanneer een rapportage een noodzakelijke bron mist:

- Gebruik een rechtmatig beschikbare alternatieve bron.
- Toon een expliciete onzekerheid.
- Laat de betreffende onbewezen claim weg.
- Weiger uitsluitend de specifieke berekening wanneer dit noodzakelijk is.

Verzin geen bronnen.

Versoepel de bronplicht niet om bestaande rapportages groen te krijgen.

Test alle relevante rapportagetypen opnieuw.

## 10. Volledige adresketen herstellen

Behandel de volledige adresketen als één kritieke gebruikersreis.

Controleer:

- Adresinvoer.
- Zoeksuggesties.
- Postcode.
- Huisnummer.
- Huisletter.
- Toevoeging.
- Exacte objectmatching.
- Meerdere kandidaten.
- Gebruikersselectie.
- BAG-identificatie.
- Verblijfsobject.
- Pandidentificatie.
- Vastgoedtype.
- Geografische koppeling.
- Capacity Intelligence.
- Property Intelligence.
- Rapportagegeneratie.
- CRM-attributie.

Een geldig adres mag niet als onbekend worden afgewezen vanwege een technische configuratiefout.

Een onjuist adres mag niet stilzwijgend aan een ander object worden gekoppeld.

Maak onderscheid tussen:

- Geen zoekresultaat.
- Meerdere zoekresultaten.
- Ongeldig adres.
- Onbereikbare bron.
- Ontbrekende API-configuratie.
- Interne serverfout.
- Tijdelijke netwerkfout.

Test de volledige keten vanaf de daadwerkelijke website.

## 11. V9 — API-configuratie daadwerkelijk oplossen

window.VIBE_API wordt volgens de laatste review nergens gezet.

Dit is een technisch integratieprobleem en wordt volledig in scope getrokken.

Onderzoek de bestaande website-, API- en hostingarchitectuur.

Implementeer één centrale, betrouwbare configuratiemethode voor de publieke API.

Ondersteun:

- Lokale omgeving.
- Testomgeving.
- Staging indien beschikbaar.
- Productieconfiguratie.

Voorkom hardcoded secrets.

Publieke API-basis-URL's zijn configuratie, geen geheime authenticatiegegevens.

Valideer de configuratie bij initialisatie.

Een ontbrekende API-configuratie moet een duidelijke technische fout geven.

Deze situatie mag niet worden weergegeven als "Dit adres is niet teruggevonden".

Voeg een releasepoort toe die controleert dat de vereiste API-configuratie daadwerkelijk aanwezig is in het uiteindelijke websiteartefact.

Test de browserreis met de daadwerkelijke gegenereerde website.

Test tevens ontbrekende, ongeldige en onbereikbare API-configuraties.

Bereid de productieconfiguratie volledig voor.

Wanneer een exacte productiewaarde aantoonbaar ontbreekt, is uitsluitend die waarde een externe activeringsvoorwaarde.

De implementatie zelf mag niet open blijven.

## 12. Scheduler zonder slot herstellen

Los het concurrencyprobleem in de scheduler structureel op.

Gebruik passende locking en idempotency binnen de bestaande architectuur.

Ondersteun:

- Gelijktijdige schedulerprocessen.
- Overlappende taken.
- Dubbele triggers.
- Procesonderbreking.
- Verlopen locks.
- Herstart.
- Retries.
- Herstel na mislukte taken.

Voorkom dubbele gegevensverwerking, dubbele commerciële acties en inconsistente dataversies.

Test minimaal twee gelijktijdige workers.

Test procesbeëindiging tijdens een actieve taak.

Bewijs dat herstel mogelijk is zonder corrupte gegevens of permanente blokkade.

## 13. Alle overige reviewbevindingen

De in deze opdracht afzonderlijk benoemde defecten zijn voorbeelden en geen beperking van de scope.

Alle negentien openstaande bevindingen moeten worden afgehandeld.

Gebruik de oorspronkelijke reviewdocumentatie als volledige bron.

Wanneer een bevinding meerdere onderliggende defecten bevat, los alle relevante oorzaken op.

## 14. Onafhankelijke hertest

Laat de onafhankelijke reviewers terugkomen nadat de reparaties zijn uitgevoerd.

Iedere reviewer moet:

- Het oorspronkelijke faalscenario opnieuw uitvoeren.
- Controleren of de reparatie de werkelijke oorzaak oplost.
- Controleren of geen nieuwe regressie is ontstaan.
- Controleren of de regressietest onafhankelijk is van het meetobject.
- Minimaal één aangrenzend faalscenario onderzoeken.

Herhaal de reparatiecyclus wanneer nieuwe kritieke defecten worden gevonden.

Beperk de review niet tot het lezen van de aangepaste code.

## 15. Volledige mutatieronde uitvoeren

Voer de volledige bestaande mutatieset van 44 mutaties uit.

De drie afzonderlijk uitgevoerde mutaties zijn onvoldoende voor definitieve acceptatie.

Gebruik geïsoleerde wegwerpkopieën.

Controleer per mutatie:

- De bedoelde wijziging is daadwerkelijk aangebracht.
- De gewijzigde code wordt daadwerkelijk uitgevoerd.
- De relevante tests worden daadwerkelijk gestart.
- De mutatie veroorzaakt het bedoelde defect.
- De tests detecteren het defect.
- De oorspronkelijke implementatie wordt niet gewijzigd.

Maak onderscheid tussen:

- Gedetecteerd.
- Overleefd.
- Ongeldige mutatie.
- Equivalente mutatie.
- Technisch niet uitvoerbaar.
- Overgeslagen.

Onderzoek alle overlevende kritieke mutaties.

Repareer de testdekking.

Herhaal de volledige relevante mutatieset na reparatie.

Streef naar 100% detectie van kritieke mutaties en minimaal 90% van de relevante totale set.

Verwijder geen moeilijke mutaties om de score te verbeteren.

## 16. Alle 326 gemeentepagina's opnieuw genereren

De generatorreparatie is onvoldoende zolang de uiteindelijke pagina's niet opnieuw zijn gegenereerd en gecontroleerd.

Voer de volledige lokale generatieronde uit.

Controleer minimaal:

- areaServed.
- Geografische identificatie.
- Structured data.
- Metadata.
- Canonicals.
- Interne links.
- Conversiecomponent.
- Rapportagecontext.
- Bronvermeldingen.
- Actualiteitsinformatie.
- Licentiepoorten.
- Semantische uniciteit.
- Indexeerbaarheid.

Maak onderscheid tussen:

- Gegenereerde pagina.
- Inhoudelijk geaccepteerde pagina.
- Publicatiegereed beoordeelde pagina.
- Geblokkeerde pagina.

Genereer niet automatisch 326 indexeerbare productiepagina's.

Behoud alle publicatiepoorten.

Controleer dat bestaande conversie-integraties behouden blijven na de volledige herbouw.

## 17. Alle bestaande websitepagina's opnieuw accepteren

Controleer de bestaande website opnieuw na alle reparaties.

Behoud:

- Historische CTA-nulmeting.
- 395 eerder aangesloten pagina's.
- Bewuste uitzonderingen.
- Zoekintentie.
- Attributie.
- Rapportagecontext.
- Mobiele werking.
- Bestaande commerciële functionaliteit.

Herhaal de volledige websitebuild en de centrale SEO-kwaliteitspoorten.

Een nieuwe build mag geen eerder aangesloten functionaliteit verwijderen.

## 18. Commerciële keten definitief accepteren

Controleer opnieuw de volledige oorspronkelijke commerciële keten:

SEO/GEO → rapportageaanvraag → niveau 1 → commerciële lead → aanvullende klantgegevens → niveau 2 → niveau 3 → offertevoorbereiding.

Gebruik de bestaande Vibe-offerte- en calculatiearchitectuur waar toegankelijk.

Controleer minimaal:

- Netcongestie.
- Batterijopslag.
- Zonnepanelen.
- EMS.
- Laadinfrastructuur.
- Klimaat.
- Solar carports.
- Collectieve energieoplossingen.
- Vastgoedportefeuilles.

Test daadwerkelijke gegevensoverdracht tussen alle componenten.

Controleer dat financiële berekeningen dezelfde brongegevens gebruiken als de rapportages.

Gebruik synthetische klantgegevens en gecontroleerde testprijzen.

Geen echte klantcommunicatie.

## 19. V1 — aanvraagroute

V1 betreft de aanvraagroute die nog niet op origin/main staat.

Dit is geen reden om lokale ontwikkeling te blokkeren.

Bereid een volledig gecontroleerde release voor waarin:

- De aanvraagroute.
- De publieke API-configuratie.
- De conversiecomponent.
- De rapportageflow.
- De benodigde hostingconfiguratie.

als één consistente release-eenheid worden uitgerold.

Ontwikkel een automatische controle die voorkomt dat CTA's worden geactiveerd terwijl de aanvraagroute ontbreekt.

Bereid deployment en rollback volledig voor.

Push of deploy nog niet zonder bestaande productiebevoegdheid.

## 20. V7 — beheersleutel en releasehistorie

Voltooi de veilige releasevoorbereiding.

Verifieer of de betreffende sleutel ooit extern toegankelijk is geweest.

Scan:

- Relevante Git-historie.
- Alle relevante branches.
- Actuele werkboom.
- Buildartefacten.
- Opleveringsbestanden.
- Configuratiebestanden.

Bereid een schone releasebranch voor zonder de betreffende sleutel of vertrouwelijke historie.

Behoud de oorspronkelijke ontwikkelbranch veilig.

Gebruik geen destructieve geschiedeniswijzigingen op bestaande branches.

Controleer de releasebranch onafhankelijk op secrets.

Bereid eventuele productiesleutelrotatie volledig voor.

Een noodzakelijke daadwerkelijke intrekking of externe sleutelrotatie blijft een externe beveiligingshandeling wanneer de vereiste bevoegdheid ontbreekt.

Alle overige technische werkzaamheden moeten worden afgerond.

## 21. V8 — apex-domein

De eerdere V8-blokkade is volgens de laatste meting weerlegd.

Behoud het nieuwe bewijs.

Herhaal representatieve read-only controles voor:

- Chrome.
- Firefox.
- Mobiele browser.
- WWW.
- Non-WWW.
- Redirects.
- Canonicals.

Verklaar V8 uitsluitend definitief opgelost wanneer de relevante metingen reproduceerbaar zijn.

Voer geen ongeautoriseerde hosting- of DNS-wijzigingen uit.

## 22. Volledige strategische scope opnieuw controleren

Controleer na alle reparaties de volledige oorspronkelijke Strategic Baseline.

Niet uitsluitend de huidige 63 requirements.

Controleer of de requirementsmatrix de oorspronkelijke functionele scope daadwerkelijk volledig vertegenwoordigt.

Minimaal:

- Data Intelligence.
- Area Intelligence.
- Property Intelligence.
- Portfolio Intelligence.
- Capacity Intelligence.
- Netbeheerder Intelligence.
- Opportunity Intelligence.
- Local Initiative Intelligence.
- Subsidies.
- Wetgeving.
- SEO.
- GEO.
- Programmatic SEO.
- Conversion Engine.
- Report Engine.
- Financiële calculaties.
- Authority Engine.
- Commercial Intelligence.
- CRM.
- Commerciële opvolging.
- Drie rapportageniveaus.
- Offerte-integratie.
- Automatische actualisatie.
- Dashboard.
- Analytics.
- Productievoorbereiding.
- Security.
- Back-up en herstel.

Wanneer een oorspronkelijk onderdeel ontbreekt in de huidige matrix, voeg het toe met de oorspronkelijke acceptatiecriteria.

Voer alle zelfstandig uitvoerbare ontbrekende werkzaamheden uit.

## 23. Volledige eindacceptatie

Voer na alle reparaties opnieuw uit:

- Centrale testsuite.
- Statische analyse.
- Alle relevante typechecks.
- Volledige websitebuild.
- SEO-kwaliteitspoorten.
- Browseracceptatie.
- Volledige mutatieronde.
- Rapportagegeneratie.
- Visuele PDF-controle.
- Scheduleracceptatie.
- Security-tests.
- Secret scanning.
- Releasepoorten.
- Back-up- en herstelproef.
- Onafhankelijke eindreviews.

Gebruik de definitieve geïntegreerde commit.

Geen resultaten uit eerdere commits gebruiken als bewijs voor gewijzigde functionaliteit.

Rapporteer overgeslagen tests afzonderlijk.

## 24. Geen zelfrefererende meetinstrumenten

De vorige review heeft aangetoond dat meerdere tests en poorten hun eigen meetlat uit het meetobject haalden.

Controleer daarom alle kritieke acceptatiemechanismen op:

- Zelfrefererende verwachtingen.
- Fictieve fixturewaarden.
- Onvolledige negatieve tests.
- Dubbele sleutels.
- Impliciete typeconversie.
- Prototype-eigenschappen.
- Onjuiste standaardwaarden.
- Verloren nulwaarden.
- Onbekende statussen.
- Foutieve fallbacklogica.
- Niet-uitgevoerde tests.
- Niet-gemounte routes.
- Niet-aangesloten componenten.

Gebruik onafhankelijke verwachte waarden.

Test expliciet het onderscheid tussen nul, false, null, undefined, onbekend en niet van toepassing.

Een groene poort moet aantoonbaar rood worden wanneer het betreffende defect wordt geïntroduceerd.

## 25. Autonome uitvoering

Gebruik parallelle gespecialiseerde agents waar dit verantwoord is.

Verdeel de werkzaamheden over:

- Reviewbevindingen.
- Requirementsacceptatie.
- Rekenfunctionaliteit.
- Adresketen.
- API-configuratie.
- Scheduler.
- Websitegeneratie.
- SEO en GEO.
- Commerciële keten.
- Rapportages.
- Security.
- Release engineering.
- Mutatietests.
- Onafhankelijke hertests.

Laat één centrale integratieverantwoordelijke alle wijzigingen samenbrengen.

Gebruik gecontroleerde lokale commits.

Bewaar voortgang permanent.

Geen tussentijdse directievragen.

De negentien bevindingen vereisen geen negentien afzonderlijke directieopdrachten.

Werk alle bevindingen binnen deze ene autonome afrondingsopdracht af.

## 26. Externe blokkades

Een bevinding mag uitsluitend extern geblokkeerd worden verklaard wanneer aantoonbaar:

- Een noodzakelijke externe toegang ontbreekt.
- Een juridische toestemming ontbreekt.
- Een productiebevoegdheid ontbreekt.
- Een externe bron structureel niet beschikbaar is.
- Geen veilige toegestane alternatieve route bestaat.

Documenteer de exacte afhankelijkheid.

Implementeer alle onafhankelijke functionaliteit.

Bereid de activeringsprocedure volledig voor.

Een omvangrijke reparatie is geen externe blokkade.

Een architectuurkeuze is geen externe blokkade.

Een ontbrekende lokale implementatie is geen externe blokkade.

Een groot aantal gewijzigde bestanden is geen externe blokkade.

Een langdurige testsuite is geen externe blokkade.

## 27. Definitieve oplevering

Genereer een nieuwe centrale ZIP:

Vibe-Acquisition-Engine-Final-Acceptance-Review.zip

Neem minimaal op:

- Directiesamenvatting.
- Volledige requirementsmatrix.
- Oorspronkelijke strategische scope.
- Alle negentien reviewbevindingen.
- Reparatiebewijs per bevinding.
- Onafhankelijke hertests.
- Nieuwe metingen van de 21 requirements.
- Status van alle 22 gedeeltelijk afgeronde requirements.
- Volledige mutatieresultaten.
- Websitegeneratieresultaten.
- SEO-publicatieacceptatie.
- Browseracceptatie.
- Rapportagevoorbeelden.
- Commerciële keten.
- Scheduleracceptatie.
- Security-review.
- Secret scanning.
- Releasebranch.
- Productievoorbereiding.
- Activeringsprocedure.
- Rollbackprocedure.
- Minimale resterende externe actielijst.
- Manifest met SHA-256-checksums.

Genereer het pakket vanuit de definitieve commit.

Verifieer de werkboom vóór en na generatie.

Controleer het manifest in beide richtingen.

## 28. Harde eindcriteria

De autonome afronding is pas voltooid wanneer:

- Alle zelfstandig oplosbare reviewbevindingen zijn opgelost.
- Alle zelfstandig uitvoerbare gedeeltelijke requirements zijn voltooid.
- Alle 21 betrokken requirements opnieuw zijn gemeten.
- De volledige mutatieronde is uitgevoerd.
- De 326 gemeentepagina's opnieuw zijn gegenereerd en beoordeeld.
- V9 technisch is opgelost.
- De volledige adresketen is geaccepteerd.
- De scheduler veilig werkt.
- De rekenkern consistent is.
- De bronplicht correct wordt gehandhaafd.
- De volledige commerciële keten aantoonbaar functioneert.
- Alle kritieke releasepoorten daadwerkelijk meten wat zij beweren.
- De onafhankelijke eindreviews zijn afgerond.
- De definitieve ZIP overeenkomt met de definitieve commit.

Resterende externe activeringsvoorwaarden worden afzonderlijk gerapporteerd.

Geen algemene PASS wanneer zelfstandig oplosbare kritieke bevindingen openstaan.

## 29. Stopvoorwaarden

Stop niet na de eerstvolgende succesvolle testsuite.

Stop niet na de eerstvolgende commit.

Stop niet na de eerstvolgende review.

Stop niet omdat een bevinding omvangrijk is.

Stop niet omdat een technische keuze gemaakt moet worden.

Stop niet omdat een externe activering nog ontbreekt terwijl andere werkzaamheden uitvoerbaar zijn.

Stop uitsluitend wanneer:

A. Alle zelfstandig uitvoerbare werkzaamheden zijn afgerond, geïntegreerd en geaccepteerd.

B. Alle resterende werkzaamheden aantoonbaar extern geblokkeerd zijn.

C. Een harde technische uitvoeringslimiet verdere voortgang onmogelijk maakt.

D. Verder werken bestaande gegevens, infrastructuur of beveiliging in gevaar brengt.

Bij een technische uitvoeringslimiet:

- Sla voortgang veilig op.
- Behoud een consistente werkboom.
- Leg de exacte eerstvolgende uitvoerbare taak vast.
- Markeer de oplevering als onvoltooid.

## 30. Definitieve opdracht

De huidige oplevering is een tussenstand.

De directie geeft toestemming om alle resterende zelfstandig uitvoerbare werkzaamheden af te ronden.

Geen nieuwe algemene onderzoeksronde.

Geen scopevermindering.

Geen tussentijdse vragen.

Geen afzonderlijke goedkeuring per bevinding.

Geen nieuwe actielijst met werkzaamheden die zelfstandig uitgevoerd kunnen worden.

Geen ongeautoriseerde push of deployment.

Los de problemen op.

Meet opnieuw.

Laat onafhankelijk controleren.

Herhaal waar nodig.

Maak de volledige Vibe Acquisition Engine af.

Begin onmiddellijk.
