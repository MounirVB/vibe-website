# DIRECTIEBESLUIT — BLOKKADES OPLOSSEN EN AUTONOOM DOORWERKEN

> **HERKOMSTMERK — LETTERLIJK.** Dit is de dertiende directieopdracht, woord
> voor woord zoals aangeleverd op 8 december 2026. Er is niets samengevat,
> geïnterpreteerd of weggelaten.
>
> **Status van dit document:** LETTERLIJKE OPDRACHTTEKST. De tekst hieronder is
> de opdracht zelf en geen meting; alles wat ik erover meet, staat in een eigen
> document met zijn eigen statusverklaring.
>
> Zij is hier vastgelegd omdat zij drie dingen doet die geen eerdere opdracht
> deed:
>
> 1. Zij **neemt drie blokkades weg die ik als extern had vastgelegd** en geeft
>    in dít bericht de toestemming die daarvoor ontbrak. §1 kiest variant 2 van
>    V9 (docs/RELEASE-VOORWAARDEN.md); §2 draagt op het ontbrekende
>    `UITGIFTE_TOKEN` zelf te maken en te configureren; §3 draagt op de
>    terreinrapportage werkelijk onderscheidend te maken. Alle drie stonden in
>    `data/uitvoering/uitvoeringslijst.json` als *Extern geblokkeerd* of als
>    een post die de repository bewust aan de directie liet.
> 2. Zij geeft in §8 **expliciete toestemming voor configuratiewijzigingen en
>    gecontroleerde productiedeployments** binnen de bestaande infrastructuur —
>    en de staande regel is dat zulke toestemming alleen geldt in het bericht
>    waarin zij staat.
> 3. Zij **verbiedt het onderbreken van de lopende dakanalyse**, die op het
>    moment van aanlevering op 608 van de 3.641 terreinen stond en in de
>    achtergrond doorliep.
>
> De twaalf eerdere opdrachten staan in `01-` tot en met
> `19-opdracht-hervatten-volledige-uitvoering.md`.

De publicatie van 1.261 indexeerbare pagina's is geaccepteerd als tussenstand.

De volledige eerdere opdracht, alle directiebesluiten en de centrale
uitvoeringslijst blijven van kracht.

Onderbreek de lopende dakanalyse en overige parallelle werkzaamheden niet.

## 1. V9 — Intake onmiddellijk herstellen

De directie geeft toestemming voor variant 2: gebruik de bestaande werkende
API-origin, mits deze veilig aansluit op de bestaande productiearchitectuur.

Geen nieuwe reverse-proxyarchitectuur bouwen wanneer de bestaande API-origin
betrouwbaar kan worden gebruikt.

Herstel de productieconfiguratie van www.vibeenergy.nl.

Valideer daadwerkelijk vanuit de publieke website:

- Adresselectie.
- Dynamische kwalificatievragen.
- Rapportageaanvraag.
- Rapportagegeneratie.
- Beveiligde rapportagelink.
- CRM-registratie.
- E-mail.
- Commerciële attributie.

Gebruik veilige, geïsoleerde testleads.

Een werkend API-endpoint is onvoldoende bewijs. De volledige gebruikersreis
vanuit de browser moet functioneren.

Controleer desktop en mobiel.

Behandel dit als P0.

## 2. UITGIFTE_TOKEN

Los de ontbrekende UITGIFTE_TOKEN-configuratie zelfstandig op.

Gebruik de bestaande secretmanagementvoorzieningen.

Genereer indien noodzakelijk een cryptografisch veilige token en configureer
deze uitsluitend op de daarvoor bedoelde services.

Geen tokens in Git, logs, rapportages of publieke bestanden.

Controleer de geplande uitgifte daadwerkelijk end-to-end.

Twaalf mislukte geplande runs betekenen dat de automatisering niet operationeel
is.

Meet meerdere succesvolle runs en controleer foutafhandeling, monitoring en
idempotentie.

## 3. Terreinspecifieke rapportages

Maak het rapportagetype bedrijventerrein daadwerkelijk onderscheidend van een
algemene gebiedsrapportage.

Gebruik de bestaande rapportagearchitectuur en beschikbare databronnen.

Neem waar betrouwbaar beschikbaar mee:

- Terreingrenzen.
- Terreinoppervlakte.
- Aantal panden.
- Gebouwfuncties.
- Vastgoedkenmerken.
- Dakoppervlakte.
- Datadekking.
- Indicatieve zonne-energiepotentie.
- Netbeheerder.
- Energie-infrastructuur.
- Netcongestie.
- Lokale energie-initiatieven.
- Collectieve energieoplossingen.
- Energy hubs.
- Batterijopslag.
- Zonnepanelen.
- Laadinfrastructuur.
- EMS.
- Klimaatoplossingen.
- Relevante vervolgstappen.

Maak onderscheid tussen vastgestelde feiten, indicatieve berekeningen en
ontbrekende gegevens.

Gebruik de exacte terreinidentificatie vanuit de landingspagina en niet
uitsluitend de gemeentenaam.

De bezoeker moet niet opnieuw informatie hoeven invoeren die vanuit de
landingspagina al bekend is.

## 4. Volledige landelijke dakanalyse

Laat de lopende 3DBAG-analyse doorlopen totdat alle 3.641 beschikbare terreinen
zijn behandeld.

Behoud de vastgestelde correcties voor paginering, ontdubbeling en brondekking.

Maak onderscheid tussen:

- BAG-pandoppervlakte.
- Horizontale dakprojectie.
- Werkelijke dakoppervlakte.
- Indicatief bruikbaar PV-oppervlak.
- Indicatief opwekpotentieel.

Extrapoleer ontbrekende gegevens niet stilzwijgend.

Verwerk de datadekking in alle relevante berekeningen, pagina's en rapportages.

Herbeoordeel na iedere relevante dataverrijking alle publicatiekandidaten.

Publiceer alle geschikte pagina's via de bestaande veilige productieprocedure.

## 5. Conversiedekking

Controleer alle 1.261 huidige indexeerbare routes.

Iedere commerciële pagina moet een passende conversieroute hebben.

Voor pagina's zonder directe commerciële intentie moet een logisch relevant
vervolg beschikbaar zijn.

Controleer expliciet:

- Rapportagetype.
- Gebiedsidentificatie.
- Entiteit-ID.
- Productintentie.
- CTA.
- Kwalificatievragen.
- Bronpagina.
- CRM-attributie.

Voorkom dat nieuwe pagina's buiten de conversielaag worden gepubliceerd.

## 6. Permanente automatisering

Maak de nieuwe brondataworkflow daadwerkelijk operationeel.

Controleer succesvolle uitvoering, bronactualisatie, validatie, generatie,
publicatie en monitoring.

Gebruik de productiereleasetak die daadwerkelijk aan Railway gekoppeld is.

Bescherm deze tak tegen ongecontroleerde publicaties.

Behoud de bestaande veilige releaseprocedure.

Een workflowbestand zonder succesvolle uitvoering geldt niet als operationele
automatisering.

## 7. Authority en GEO

Voer de eerder opgedragen Authority- en GEO-werkzaamheden volledig uit.

Gebruik de nieuwe landelijke gegevens voor originele, citeerbare analyses.

Publiceer geschikte informatieproducten met transparante bronvermeldingen,
datadekking en methodologie.

Integreer deze met de bestaande geografische pagina's en commerciële
rapportages.

## 8. Autonome voortzetting

Blijf de centrale uitvoeringslijst gebruiken.

Werk alle resterende onderdelen af.

Los zelfstandig alle technisch oplosbare blokkades op.

De directie geeft toestemming voor bovenstaande configuratiewijzigingen en
gecontroleerde productiedeployments binnen de bestaande infrastructuur.

Geen ongeautoriseerde extra kosten.

Geen verzwakking van bronrechten, kwaliteitscriteria of productiebeveiliging.

Stop niet na het oplossen van deze drie blokkades.

Stop niet na de volgende publicatiebatch.

Stop niet na de volgende groene testsuite.

Ga door totdat de volledige oorspronkelijke opdracht is uitgevoerd en
uitsluitend aantoonbaar externe afhankelijkheden resteren.

Hervat onmiddellijk.
