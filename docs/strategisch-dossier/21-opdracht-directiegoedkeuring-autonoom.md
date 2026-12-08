<!-- ===========================================================================
     OPDRACHT 14 — DIRECTIEGOEDKEURING, AUTONOOM DOORWERKEN
     ---------------------------------------------------------------------------
     WAT DEZE OPDRACHT VERANDERT TEN OPZICHTE VAN DE DERTIENDE. Opdracht 13 gaf
     toestemming voor "configuratiewijzigingen en gecontroleerde
     productiedeployments"; deze maakt die bevoegdheid PERMANENT en voegt het
     mergen en het daadwerkelijk deployen er expliciet aan toe. §1 zegt
     letterlijk: "Vraag niet opnieuw toestemming."

     WAT ZIJ NIET VERANDERT, en dat staat er even expliciet: de veilige
     releaseprocedure, de bronrechten, de privacyvoorwaarden en de
     productiebeveiliging. Geen force-pushes, geen destructieve wijzigingen,
     geen ongeautoriseerde kosten. En per merge moet worden gecontroleerd welke
     branch werkelijk productie aanstuurt — zie data/seo/productiebranch.json,
     dat bestand bestaat precies omdat die controle één keer bijna is
     overgeslagen.

     DRIE GRENZEN DIE HIER NIEUW ZIJN BENOEMD:
       · geen vertrouwelijke onderzoeksbestanden, secrets of niet-publiceerbare
         datasets naar de PUBLIEKE repository (§1);
       · wachten op de landelijke dakanalyse mag geen andere werkstroom
         ophouden (§4, §5);
       · een compacte commerciële hoofdrapportage met een technische bijlage,
         en dat is GEEN reden om de publicatie uit te stellen (§6).

     DE TEKST HIERONDER IS ONGEWIJZIGD OVERGENOMEN.
     ======================================================================= -->

# DIRECTIEGOEDKEURING — AUTONOOM DOORWERKEN

De directie geeft toestemming om de huidige wijzigingen na succesvolle acceptatie te committen, pushen, mergen waar noodzakelijk en daadwerkelijk te deployen via de bestaande veilige productieprocedure.

Alle eerdere opdrachten en directiebesluiten blijven volledig van kracht.

## 1. Permanente uitvoeringsbevoegdheid

Vraag niet opnieuw toestemming voor reguliere commits, pushes, noodzakelijke merges en gecontroleerde productiedeployments binnen de bestaande opdracht.

Behoud de veilige releaseprocedure, bronrechten, privacyvoorwaarden en productiebeveiliging.

Controleer per merge welke branch daadwerkelijk productie aanstuurt. Merge geen vertrouwelijke onderzoeksbestanden, secrets of niet-publiceerbare datasets naar de publieke repository.

Geen force-pushes, destructieve wijzigingen of ongeautoriseerde kosten.

## 2. Publiceer de huidige verbeteringen

Laat de volledige testsuite afronden.

Herstel eventuele bevindingen en publiceer vervolgens alle goedgekeurde verbeteringen.

Valideer de terreinspecifieke rapportage daadwerkelijk in productie, inclusief de 804 aangepaste conversieroutes.

Controleer expliciet of V9, de intake op www.vibeenergy.nl, daadwerkelijk is opgelost.

Valideer de volledige commerciële gebruikersreis inclusief rapportage, CRM, e-mail en attributie.

## 3. Automatische uitgifte

Gebruik waar mogelijk de bestaande GitHub Actions-token en workflow_dispatch-oplossing.

Valideer de noodzakelijke rechten, branchbeveiliging, workflowtriggers en daadwerkelijke productie-uitgifte.

Wanneer een fine-grained PAT aantoonbaar noodzakelijk blijft, registreer dan één concrete gebruikersactie met de exacte minimale benodigde rechten en configuratie-instructies.

Laat alle overige werkzaamheden ondertussen doorgaan.

## 4. Dakanalyse

Laat de bestaande dakanalyse ononderbroken doorlopen.

Gebruik persistente checkpoints en hervat automatisch bij tijdelijke fouten.

Wacht niet op afronding van de landelijke dakanalyse voordat andere werkstromen worden uitgevoerd.

Verwerk nieuwe gevalideerde gegevens doorlopend in de bestaande architectuur.

Herbeoordeel en publiceer geschikte pagina's na relevante dataverrijking.

## 5. Authority en GEO

Start onmiddellijk met alle Authority- en GEO-producten waarvoor de reeds complete gegevenslagen voldoende zijn.

Wacht niet op de volledige 3DBAG-dataset.

Publiceer geschikte analyses op basis van:

- Gemeentelijke energieprofielen.
- Bedrijventerreinen.
- BAG-vastgoedvoorraad.
- Gebouwfuncties.
- Terreingrenzen.
- Regionale energieproblematiek.
- Netbeheerderinformatie.
- Energie-initiatieven.
- Overige beschikbare toegestane gegevens.

Voeg de dakgegevens toe zodra deze voldoende gevalideerd en representatief zijn.

## 6. Rapportagekwaliteit

Behoud de inhoudelijke volledigheid van de terreinspecifieke rapportage, maar voorkom onnodig lange commerciële documenten.

Gebruik een compacte commerciële hoofdrapportage met een technische bijlage waar noodzakelijk.

Dit is geen reden om de huidige publicatie uit te stellen.

## 7. Volledige autonome voortzetting

Gebruik de centrale uitvoeringslijst en behandel alle resterende onderdelen van de oorspronkelijke opdracht.

Werk parallel aan:

- Dataverrijking.
- Landelijke SEO-publicatie.
- Gemeentelijke verrijking.
- Alle overige paginafamilies.
- Authority en GEO.
- Automatische synchronisatie.
- Automatische publicatie.
- Commerciële conversie.
- Monitoring.
- Productieacceptatie.

Stop niet na de volgende succesvolle deployment.

Stop niet wanneer de dakanalyse is afgerond.

Stop niet wanneer één werkstroom extern geblokkeerd raakt.

Werk zelfstandig verder totdat alle zelfstandig uitvoerbare onderdelen daadwerkelijk operationeel zijn.

De directie gaat slapen en is niet beschikbaar voor tussentijdse goedkeuringen.

Gebruik de reeds verleende bevoegdheden, persistente checkpoints en de bestaande uitvoeringslijst.

Hervat onmiddellijk.
