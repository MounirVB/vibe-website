# Dekking van de oorspronkelijke strategische scope — §22

**Status van dit document:** SAMENGESTELD uit 56 agentmetingen van 3 december
2026 — 28 dekkingsanalyses en 28 tegenlezingen, één paar per onderdeel. De ruwe
uitkomsten staan in het journaal van de werkstroom; dit document is de
samenvatting met de gevolgtrekking erbij.

## De vraag die §22 stelt

> *"Controleer of de requirementsmatrix de oorspronkelijke functionele scope
> daadwerkelijk volledig vertegenwoordigt. Wanneer een oorspronkelijk onderdeel
> ontbreekt in de huidige matrix, voeg het toe met de oorspronkelijke
> acceptatiecriteria."*

De 28 onderdelen die §22 opsomt zijn de NOEMER van deze meting. Die lijst komt
uit de **opdracht** en niet uit de repository, en dat is geen formaliteit: een
dekkingsanalyse die haar eigen noemer uit het meetobject haalt, komt altijd op
honderd procent. Vijf requirements zijn dan vijf van de vijf. Precies die fout
is in deze repository eerder gemaakt met de reviewdekking — vier reviews stonden
als bewijs onder een eis die er negentien vraagt, en dat las als voortgang.

## Het antwoord

**Geen enkel onderdeel ontbreekt in de matrix.** Alle 28 zijn aan minstens één
van de 63 requirements gekoppeld; de lijst "onderdelen zonder requirement" is
leeg. Er is dus **niets toe te voegen** op grond van §22's laatste zin.

Dat is een echte uitkomst en geen formaliteit: het betekent dat de 63
requirements de oorspronkelijke functionele scope structureel representeren, en
dat er in deze ronde geen nieuwe functiegebieden hoeven te worden bedacht — wat
§3 ook uitdrukkelijk verbiedt.

**Alle 28 staan op GEDEELTELIJK_GEDEKT.** Geen enkel onderdeel is volledig af,
en geen enkel onderdeel is leeg. Hoe de matrix er zelf voor staat, is géén
getal in deze alinea meer: het staat in
`node docs/strategisch-dossier/requirements.mjs --json`, en
`node docs/strategisch-dossier/directiesamenvatting-poort.mjs` legt elk aantal
in dit document tegen die bron.

> **De twee standen hieronder zijn gedateerde momentopnamen en zijn
> achterhaald; zij staan er omdat zij de NOEMER van deze dekkingsanalyse
> verklaren.** Deze alinea droeg tot 6 december 2026 de tekst "36
> LOKAAL_OPERATIONEEL en 22 GEDEELTELIJK over 63 requirements". Op 5 december
> 2026 mat de matrix 66 requirements met 53 LOKAAL_OPERATIONEEL, 3
> MET_TESTADAPTER, 1 WACHT_OP_ACTIVERING en 9 GEDEELTELIJK — het verschil in
> het totaal komt van drie requirements die op die dag zijn geregistreerd voor
> paragrafen die een implementatie en een poort hadden maar geen eis: AUT-05
> (§35), SEC-06 (§45) en PROD-06 (§59). Op 6 december 2026 mat zij 72
> requirements, en de verdeling over de statussen staat met opzet NIET meer in
> deze regel: zij veranderde binnen diezelfde dag nog twee keer. Hier stond
> "58 lokaal operationeel, 3 met testadapter, 2 wachtend op activering en 9
> gedeeltelijk", en een paar uur later mat dezelfde bron 59, 4, 1 en 8. Vier van
> die vijf getallen waren fout terwijl dit document groen stond — want de poort
> keek naar de HOOFDLETTERvorm `LOKAAL_OPERATIONEEL` en niet naar het
> prozalabel. Die blinde hoek is dichtgezet; de verdeling vraag je op met
> `node docs/strategisch-dossier/requirements.mjs --json`. Twee opeenvolgende
> dagen, twee andere getallen — en binnen één dag nog eens: dat is precies
> waarom er in de alinea hierboven geen getal meer staat.
>
> **De dekkingsclaim hierboven — alle 28 onderdelen aan minstens één
> requirement — is tegen de 63 van toen gemeten en is NIET opnieuw gemeten.**
> Zij kan door de nieuwe id's alleen ruimer zijn geworden en niet smaller, maar
> dat is een gevolgtrekking en geen meting.

## Wat de tegenlezer ervan maakte

Elk onderdeel is door een TWEEDE agent gelezen met de opdracht de dekkingsclaim
te weerleggen — in beide richtingen, want te streng is ook fout: dan wordt werk
opnieuw gedaan dat er al is, en dat is deze ronde verboden.

| oordeel | aantal |
|---|---|
| de claim was TE GUNSTIG | 15 |
| de claim was TE STRENG | 10 |
| de claim HOUDT | 3 |

**Dat 15 van de 28 te gunstig waren, is de belangrijkste uitkomst van deze
paragraaf.** Maar dat 10 te streng waren is bijna even belangrijk, en minder
verwacht. Twee voorbeelden uit de tegenlezing van Data Intelligence, beide
nagemeten:

- de eerste lezer boekte *"geen bronplicht: een getal zonder bronnaam passeert
  elke poort"* als een ontbrekende laag. De tegenlezer mat dat de bronplicht
  **wel bestaat** — `scripts/authority/producten/licentiepoort.mjs:131` weigert
  met zoveel woorden: *"een informatieproduct zonder bronopgave is geen product
  maar een bewering."* Alleen de RAPPORTkant mist hem. De reparatie is dus het
  overzetten van een bestaande faalregel en niet het bouwen van een nieuwe laag.
- de eerste lezer boekte het bronregister van 25 bronnen als
  ongerequirementeerd. Het staat in AUT-02, met bewijs. Een nieuw requirement
  ervoor zou dubbel werk zijn.

En één waarschuwing uit die tegenlezing die de **orde van reparatie** bepaalt:
`m.bronnen` van de infrastructuurmodule vullen ZONDER eerst een `RECHTEN`-post
voor het transportvormenregister zet elke rapportage met die module op L1
BLOKKEREND — de module is `kern: true` en `licentiebevindingen` zit in de
stuk-filter van de CLI met `process.exit(1)`. Gemeten: `sleutelVoor()` geeft
`null` voor alle 33 unieke bron-URL's in dat register. De goede volgorde is dus
eerst het recht, dan de bronnen.

## Wat er WEL ontbreekt: 303 gaten, 267 zelfstandig uitvoerbaar

| soort | aantal |
|---|---|
| ontbrekende IMPLEMENTATIE | 104 |
| ontbrekende INTEGRATIE | 68 |
| ontbrekende ACCEPTATIE | 61 |
| ontbrekende TESTDEKKING | 43 |
| ontbrekende JURIDISCHE TOESTEMMING | 14 |
| ontbrekende EXTERNE TOEGANG | 13 |

### Hoe dit getal gelezen moet worden

**303 gaten is geen backlog van 303 opdrachten.** Het is de DIEPTE van de 22
gedeeltelijk afgeronde requirements, uitgedrukt in losse brokken. Elk gat is aan
een requirement-id gekoppeld (zie de tabel hieronder); er is geen enkel gat dat
buiten de bestaande matrix valt.

Dat onderscheid is wezenlijk voor wat §5 vraagt — *"Alle 22 gedeeltelijk
afgeronde requirements voltooien"* — en voor wat §3 verbiedt — *"Breid de scope
niet onnodig uit."* Deze 303 gaten zijn de invoer voor §5 en niet een nieuwe
scope.

Twee dingen die bij dit getal horen en die ik niet gunstiger maak dan ze zijn:

1. **267 "zelfstandig uitvoerbaar" is het oordeel van de EERSTE lezer**, en 15
   van die lezers bleken te gunstig te zijn geweest over de dekking. Het is dus
   een bovengrens van wat in deze ronde zinvol is, geen werklijst.
2. **Een deel van deze gaten vraagt een bouw die de oorspronkelijke
   acceptatiecriteria niet eisen.** "Vooraf berekende gebiedsprofielen voor alle
   tien entiteitssoorten van §14" is een voorbeeld: dat is een echte leemte
   tegenover de baseline, maar het is een eigen bouwronde en geen afmaakwerk.
   Zulke gaten horen met hun soort en hun omvang opgeschreven te staan — wat
   hier gebeurt — en niet stil te worden meegenomen of stil te worden
   weggelaten.

## De dekking per onderdeel

| onderdeel | requirements | gaten | zelfstandig | tegenlezer |
|---|---|---|---|---|
| Analytics en commerciële attributie | INT-05 | 13 | 11 | te gunstig |
| Area Intelligence | DATA-04, DATA-02, DATA-01, CAP-01, OPL-01, OPL-02 | 12 | 11 | te gunstig |
| Authority Engine | AUTH-01, AUTH-02, AUTH-03 | 9 | 8 | te gunstig |
| Automatische actualisatie | AUT-01, AUT-02, AUT-03, OPL-01, CAP-01 | 9 | 9 | te streng |
| Back-up en herstel | PROD-04, AUT-01, PROD-03 | 12 | 11 | te streng |
| CRM | INT-01, COM-01, COM-02, OFF-01, NIV-04, INT-05 | 14 | 12 | te streng |
| Capacity Intelligence | CAP-01, DATA-04, DASH-03, RPT-03, AUTH-01 | 8 | 6 | te gunstig |
| Commercial Intelligence | COM-01, DASH-02, CAP-01, DATA-02, INT-04, PROD-01, OPL-01 | 7 | 7 | te gunstig |
| Commerciële opvolging | COM-02, INT-02, INT-01, NIV-04 | 9 | 8 | houdt |
| Conversion Engine | SEO-01, SEO-03, PROD-02 | 8 | 7 | te streng |
| Dashboard | DASH-01, DASH-02, DASH-03, AUT-02, CAP-01 | 13 | 12 | te gunstig |
| Data Intelligence | DATA-01, DATA-02, DATA-03, DATA-04, INT-03 | 7 | 5 | te streng |
| Drie rapportageniveaus | NIV-01, NIV-02, NIV-03 | 12 | 10 | te gunstig |
| Financiële calculaties | FIN-01, NIV-03, OFF-01, PROD-02, ACC-03 | 12 | 11 | te gunstig |
| GEO | GEO-01 | 16 | 15 | te streng |
| Local Initiative Intelligence | INIT-01 | 10 | 10 | te gunstig |
| Netbeheerder Intelligence | NET-01, CAP-01, AUTH-01, AUTH-02, AUTH-03, SEO-03, SEO-04, COM-02, DASH-01, DASH-02, RPT-01 | 12 | 9 | te streng |
| Offerte-integratie | OFF-01, NIV-04, INT-01, INT-05, OPL-02, OPL-01, ACC-04 | 14 | 13 | te streng |
| Opportunity Intelligence | RPT-03, COM-01, CAP-01, INT-01, ACC-03, AUT-02, OPL-01, OPL-02, DASH-02, DATA-03 | 11 | 11 | te gunstig |
| Portfolio Intelligence | NIV-01, CAP-01, RPT-02, RPT-04, ACC-04, ACC-05, ACC-07, OPL-01, OPL-02 | 11 | 9 | te gunstig |
| Productievoorbereiding | PROD-01, PROD-02, PROD-03, PROD-04 | 10 | 10 | te streng |
| Programmatic SEO | SEO-04, SEO-03 | 10 | 8 | houdt |
| Property Intelligence | NIV-01, CAP-01, INT-03, OPL-01, OPL-02 | 7 | 5 | te gunstig |
| Report Engine | RPT-01, RPT-02, RPT-03, RPT-04 | 12 | 11 | te gunstig |
| SEO | SEO-01, SEO-02, SEO-03, SEO-04 | 12 | 10 | houdt |
| Security | SEC-01, SEC-02, SEC-03, SEC-04, SEC-05 | 16 | 14 | te gunstig |
| Subsidies | SUB-01, FIN-01, NIV-03, AUTH-01 | 8 | 7 | te gunstig |
| Wetgeving | SUB-01 | 9 | 7 | te streng |

## Wat hiermee gebeurt

De gaten zijn per requirement-id gegroepeerd en vormen de invoer voor §5. Waar
een gat een KRITIEK defect is, hoort het bij de reparatieronde van §4; waar het
een ontbrekende implementatie of integratie binnen een bestaand requirement is,
hoort het bij §5; en waar het een ontbrekende externe toegang of juridische
toestemming is, hoort het bij de resterende externe actielijst van §26 — met de
exacte afhankelijkheid erbij, want §26 zegt: een omvangrijke reparatie, een
architectuurkeuze en een ontbrekende lokale implementatie zijn **geen** externe
blokkade.
