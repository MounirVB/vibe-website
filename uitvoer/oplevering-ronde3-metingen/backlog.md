# Implementatiebacklog

55 taken · KLAAR: 50 · BEZIG: 2 · TODO: 3

## C · acquisitieketen

| id | klasse | taak | status | afhankelijk van |
|---|---|---|---|---|
| `ACQ-01` | A | Publieke API: adres zoeken en bevestigen | **KLAAR** | — |
| `ACQ-02` | A | Publieke API: rapportage aanvragen | **KLAAR** | ACQ-01 |
| `ACQ-03` | A | Publieke API: rapportage veilig ophalen | **KLAAR** | ACQ-02 |
| `ACQ-04` | A | Publieke frontend: de volledige aanvraagreis | **KLAAR** | ACQ-01, ACQ-02 |
| `ACQ-05` | A | Matchkwaliteit B: kandidatenkeuze in de frontend | **KLAAR** | ACQ-01, ACQ-04 |
| `ACQ-06` | B | E-mailverstrekking met testadapter | **KLAAR** | ACQ-03 |
| `ACQ-07` | B | CRM-integratie met testadapter en volledige leadmapping | **KLAAR** | ACQ-02 |

## A · Report Engine

| id | klasse | taak | status | afhankelijk van |
|---|---|---|---|---|
| `RPT-01` | A | Rapportagedesignsysteem: consultancy-uitstraling | **KLAAR** | — |
| `RPT-02` | A | Datavisualisatie zonder externe bibliotheek | **KLAAR** | RPT-01 |
| `RPT-03` | A | Zestien modules met relevantiebepaling | BEZIG | RPT-01 |
| `RPT-04` | A | Twaalf Vibe-oplossingen met vijf relevantieklassen | **KLAAR** | — |
| `RPT-05` | A | Aanvragersrollen sturen de inhoud | **KLAAR** | RPT-03 |
| `RPT-06` | A | Vastgoedtypen uitbreiden naar twaalf | **KLAAR** | RPT-03, RPT-05 |
| `RPT-07` | A | Kansenmatrix en persoonlijke roadmap | **KLAAR** | RPT-04, RPT-02 |
| `RPT-08` | A | Kernrapport en technische bijlage scheiden | **KLAAR** | — |
| `RPT-09` | A | Vier ontbrekende modules: infrastructuur, potentieel, wetgeving, initiatieven | BEZIG | NET-01, INIT-01, WET-01 |
| `RPT-10` | A | Contextafhankelijke rapportage naar zoekintentie | **KLAAR** | RPT-08 |

## B · Area Intelligence

| id | klasse | taak | status | afhankelijk van |
|---|---|---|---|---|
| `AREA-01` | A | Gebiedsrapportage met werkelijke energie-inhoud | **KLAAR** | RPT-03 |
| `AREA-02` | A | Gebiedsaggregatie uit BAG: panden, bouwjaren, dakoppervlak | **KLAAR** | — |

## B · Property Intelligence

| id | klasse | taak | status | afhankelijk van |
|---|---|---|---|---|
| `PROP-01` | A | Dubbele toerekening van dak en oppervlak uitsluiten | **KLAAR** | — |
| `PROP-02` | B | Portefeuille: CSV, validatie, dedupe, aggregatie, prioritering | **KLAAR** | PROP-01 |

## D · Financial Intelligence

| id | klasse | taak | status | afhankelijk van |
|---|---|---|---|---|
| `FIN-01` | A | Centrale calculatiemodule met prijsversies en goedkeuringsstatus | **KLAAR** | — |
| `FIN-02` | A | Interne prijzen kunnen niet lekken | **KLAAR** | FIN-01 |

## E · Data Acquisition

| id | klasse | taak | status | afhankelijk van |
|---|---|---|---|---|
| `DATA-01` | A | Adapters voor de rechtmatig beschikbare bronnen aansluiten | **KLAAR** | — |
| `DATA-02` | C | Adapters voorbereiden voor bronnen die op toegang wachten | TODO | DATA-01 |
| `DATA-03` | A | Integratiebeheer: status, actualiteit, afhankelijke modules | **KLAAR** | DATA-01 |
| `DATA-04` | A | Automatische actualisatie met cache-invalidatie per bron | **KLAAR** | DATA-03 |

## F · SEO & Conversie

| id | klasse | taak | status | afhankelijk van |
|---|---|---|---|---|
| `SEO-01` | A | Centrale conversiecomponent met contextoverdracht | **KLAAR** | ACQ-04 |
| `SEO-02` | A | Programmatic SEO: publicatiecriteria en kwaliteitspoorten | **KLAAR** | DATA-03 |

## F · Authority Engine

| id | klasse | taak | status | afhankelijk van |
|---|---|---|---|---|
| `AUTH-01` | A | ACM/KOOP-informatieproduct: ophalen, filteren, vertalen | **KLAAR** | DATA-01 |

## G · Kwaliteit

| id | klasse | taak | status | afhankelijk van |
|---|---|---|---|---|
| `QA-01` | A | De dertien overlevende mutaties dichten | **KLAAR** | — |
| `QA-02` | A | Privacyvoorzieningen: bewaartermijn, verwijdering, scheiding | **KLAAR** | ACQ-03 |
| `QA-03` | A | Adversarial testing op de publieke keten | **KLAAR** | ACQ-03, ACQ-04 |
| `QA-04` | A | Schaalbaarheid: gelijktijdige aanvragen, wachtrij, kosten per rapport | **KLAAR** | ACQ-02 |

## B · Opportunity Intelligence

| id | klasse | taak | status | afhankelijk van |
|---|---|---|---|---|
| `OPP-01` | A | Acht assen gescheiden: relevantie, haalbaarheid, bewijs, urgentie | **KLAAR** | — |
| `OPP-02` | A | Signaalbibliotheek: vastgoed, gebied, commercieel | **KLAAR** | OPP-01 |
| `OPP-03` | A | Productregels per Vibe-oplossing | **KLAAR** | OPP-02 |
| `OPP-04` | A | Kansenmatrix 2.0 met zes klantgerichte klassen | **KLAAR** | OPP-03 |
| `OPP-05` | A | Herhaalde nulmeting tegen de 144 beoordelingen | **KLAAR** | OPP-04 |

## C · kwalificatie

| id | klasse | taak | status | afhankelijk van |
|---|---|---|---|---|
| `KWAL-01` | A | Optionele contextafhankelijke kwalificatievragen | **KLAAR** | OPP-02 |
| `KWAL-02` | A | Drie rapportageniveaus met een werkende overgang | TODO | KWAL-01 |

## D · Area Intelligence

| id | klasse | taak | status | afhankelijk van |
|---|---|---|---|---|
| `AREA-03` | A | BAG-aggregatie daadwerkelijk aangesloten op de gebiedsrapportage | **KLAAR** | — |
| `AREA-04` | A | Geografische entiteitsstructuur met stabiele identificaties | **KLAAR** | — |
| `AREA-05` | A | Gebiedsvergelijking met dekking en onzekerheid | TODO | AREA-04 |

## E · Netbeheerder Intelligence

| id | klasse | taak | status | afhankelijk van |
|---|---|---|---|---|
| `NET-01` | A | Netbeheerderdatabase met transportcontracten en flexibiliteit | **KLAAR** | — |

## F · Lokale initiatieven

| id | klasse | taak | status | afhankelijk van |
|---|---|---|---|---|
| `INIT-01` | A | Initiatievendatabase met status en herkomst | **KLAAR** | — |

## G · Wetgeving

| id | klasse | taak | status | afhankelijk van |
|---|---|---|---|---|
| `WET-01` | A | Wetgevings- en verplichtingenmodule | **KLAAR** | — |

## I · conversie

| id | klasse | taak | status | afhankelijk van |
|---|---|---|---|---|
| `CONV-01` | A | Alle publieke paginas classificeren | **KLAAR** | — |
| `CONV-02` | A | Centrale contextafhankelijke conversiecomponent | **KLAAR** | CONV-01 |
| `CONV-03` | A | Conversiefallback met feature flags | **KLAAR** | CONV-02 |

## J · programmatic SEO

| id | klasse | taak | status | afhankelijk van |
|---|---|---|---|---|
| `PSEO-01` | A | Entity-to-Page engine met publicatiebeslissingen | **KLAAR** | AREA-04 |
| `PSEO-02` | A | Lokale pilot met minstens dertig kandidaatpaginas | **KLAAR** | PSEO-01 |

## K · Authority

| id | klasse | taak | status | afhankelijk van |
|---|---|---|---|---|
| `AUTH-02` | A | Een werkend lokaal Authority-product | **KLAAR** | AREA-04 |

## M · actualisatie

| id | klasse | taak | status | afhankelijk van |
|---|---|---|---|---|
| `SYNC-01` | A | Dependency Graph tussen bronnen, modules, paginas en kansen | **KLAAR** | — |

## O · acceptatie

| id | klasse | taak | status | afhankelijk van |
|---|---|---|---|---|
| `QA-05` | A | De volledige mutatieset afronden, inclusief de groep belangrijk | **KLAAR** | — |

