# DEFINITIEVE TOESTEMMING — PRODUCTIEACTIVERING

> **HERKOMSTMERK — LETTERLIJK.** Dit is de zevende directieopdracht, woord voor
> woord zoals aangeleverd op 7 december 2026. Er is niets samengevat,
> geïnterpreteerd of weggelaten.
>
> Zij is hier vastgelegd omdat zij de EERSTE opdracht is die expliciet
> toestemming geeft voor een push, voor het omzetten van de gevolgde Git-branch
> van bestaande Railway-diensten en voor een gecontroleerde deployment. De
> staande regel in de werkafspraken is dat onomkeerbare acties alleen op
> expliciete opdracht in dát bericht gebeuren; dit bestand is de vindplaats van
> die opdracht, zodat later narekenbaar is waarop de uitrol is gebaseerd.
>
> §9 voegt toe: "Vraag hierover geen aanvullende bevestiging."
>
> De zes eerdere opdrachten staan in `01-opdracht-final-completion.md`,
> `02-opdracht-mandatory-completion.md`,
> `03-opdracht-functional-completion.md`,
> `04-opdracht-final-activation.md` (met de stand in
> `05-stand-final-activation.md`) en
> `06-opdracht-controlled-production-activation.md`.

Akkoord met de voorgestelde veilige releasestrategie.

De directie geeft expliciet toestemming voor:

- Het aanmaken en pushen van een nieuwe schone releasetak.
- Het wijzigen van de gevolgde Git-branch van de relevante bestaande Railway-services.
- De noodzakelijke configuratiewijzigingen.
- Gecontroleerde deployment.
- Gecontroleerde productieacceptatie.
- Gefaseerde publieke activering.

Hervat vanaf ab2d4b42, met schone releasecommit 76e509a745b2 als uitgangspunt.

## 1. Veilige releasetak

Maak een afzonderlijke schone productiereleasetak aan.

Behoud main volledig intact.

Geen force-push, geen destructieve Git-operaties en geen publicatie van vertrouwelijke ontwikkelingshistorie.

Controleer vóór de push opnieuw:

- Volledige releasehistorie.
- Secrets.
- Persoonsgegevens.
- Vertrouwelijke dossiers.
- Interne prijsgegevens.
- Databronrechten.
- Alle actuele wijzigingen vanuit origin/main.

Leg de definitieve branchnaam en releasecommit vast.

## 2. Railway-services

Je hebt toestemming om de relevante bestaande Railway-services naar de nieuwe releasetak om te zetten.

Doe dit niet blindelings voor alle zes diensten.

Bepaal per dienst of een wijziging noodzakelijk is. Wijzig geen databaseservice die niet afhankelijk is van de Git-branch.

Leg vóór iedere wijziging vast:

- Huidige branch.
- Huidige deployment.
- Huidige configuratie.
- Healthstatus.
- Afhankelijkheden.
- Rollbackmogelijkheid.

Zet de diensten gecontroleerd en in de juiste afhankelijkheidsvolgorde om.

Voorkom dat de publieke website nieuwe functionaliteit aanbiedt voordat de achterliggende services operationeel zijn.

Behoud alle bestaande website-, dashboard-, CRM-, offerte- en afspraakfunctionaliteit.

## 3. Resterende configuratie

Er ontbreken nog veertien configuratiewaarden.

Handel deze zelfstandig af volgens de eerdere activeringsopdracht.

Gebruik bestaande toegangen, bestaande configuraties en veilige standaardwaarden waar toegestaan.

Genereer noodzakelijke beveiligingssleutels zelfstandig via een veilige methode.

Hergebruik de inmiddels gevalideerde CRM-route, afzender en interne notificatiebestemming.

Controleer permanente rapportageopslag.

Geen nieuwe betaalde voorzieningen zonder toestemming.

Vraag uitsluitend om werkelijk onvermijdelijke externe handelingen.

## 4. CRM

Behoud het inmiddels gevalideerde productiecontract.

Controleer na deployment opnieuw:

- Werkelijke leadregistratie.
- Attributie.
- Rapportagekoppeling.
- Commerciële context.
- Deduplicatie.
- Testisolatie.
- Notificatieonderdrukking.
- Foutafhandeling.

Controleer dat synthetische testleads niet in reguliere commerciële opvolging, omzetrapportages of klantcommunicatie terechtkomen.

## 5. E-mail

De beperkte rechten van RESEND_API_KEY zijn geen bewijs dat verzending niet werkt.

Valideer de daadwerkelijke verzendfunctionaliteit via een bestaande goedgekeurde testontvanger.

Controleer ontvangst, rapportageverstrekking, beveiligde links en foutafhandeling.

Geen echte klantcommunicatie tijdens acceptatie.

## 6. Publieke activering

Houd de nieuwe publieke aanvraagfunctionaliteit gesloten totdat de volledige productieketen aantoonbaar werkt:

Website → dynamische kwalificatie → rapportagegeneratie → permanente opslag → CRM → e-mail → beveiligde rapportagelink.

Controleer ook de bestaande afspraakplanner op alle relevante pagina's.

Activeer daarna gefaseerd:

1. Rapportageaanvragen en leadgeneratie.
2. Individuele analyses, businesscases en offertevoorbereiding.
3. Beveiligd beheerplatform.
4. Automatische databronactualisatie.
5. Toegestane SEO-publicatiebatches.
6. Toegestane Authority-producten.

Behoud de bestaande dynamische kwalificatievragen.

Geen massapublicatie en geen openbare herpublicatie van gegevens buiten de toegestane bronrechten.

## 7. Automatische synchronisatie

Activeer en valideer de bestaande planner en workers voor daadwerkelijk gebruikte en toegestane databronnen.

Controleer in het bijzonder de actualiteit van de capaciteitsgegevens.

Bewijs dat de synchronisatietaken daadwerkelijk worden uitgevoerd en dat verouderde gegevens correct worden afgehandeld.

## 8. Rollback

Wanneer een deployment bestaande productiefunctionaliteit beschadigt:

- Stop de betreffende activeringsfase.
- Herstel de vorige werkende deployment.
- Herstel indien nodig de vorige branchconfiguratie.
- Onderzoek en repareer de oorzaak.
- Hervat gecontroleerd.

Geen ongecontroleerde downtime accepteren.

## 9. Eindopdracht

De toestemming voor de nieuwe releasetak en de noodzakelijke Railway-wijzigingen is hiermee verleend.

Vraag hierover geen aanvullende bevestiging.

Start geen nieuwe algemene ontwikkelingsronde.

Werk zelfstandig door totdat alle veilig uitvoerbare productieactiveringen daadwerkelijk zijn voltooid.

Lever daarna uitsluitend een compact productieverslag op met:

- Definitieve productiereleasetak.
- Actieve deployments.
- Werkende publieke URL's.
- Gevalideerde CRM- en e-mailintegraties.
- Werkende rapportageaanvragen.
- Actieve automatische synchronisaties.
- Gepubliceerde SEO-pagina's.
- Monitoring.
- Rollback.
- Uitsluitend werkelijk onvermijdelijke menselijke handelingen.

Het einddoel is daadwerkelijke commerciële ingebruikname, niet opnieuw een lokaal gevalideerde oplevering.

Begin onmiddellijk.
