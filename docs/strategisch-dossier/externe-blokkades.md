# De resterende externe blokkades — §26

**Status van dit document:** SAMENGESTELD uit de 33 clusters die in
`gaten/clusters.json` op `zelfstandig: false` staan, en daarna één voor één
getoetst aan §26. De onderbouwing per cluster komt uit de meting van de
analist; de CLASSIFICATIE hieronder is mijn eigen oordeel en wijkt op zes
punten van die van de analist af.

## De toets van §26, letterlijk

> *"Een omvangrijke reparatie is geen externe blokkade. Een architectuurkeuze is
> geen externe blokkade. Een ontbrekende lokale implementatie is geen externe
> blokkade. Een groot aantal gewijzigde bestanden is geen externe blokkade. Een
> langdurige testsuite is geen externe blokkade."*

Die vijf uitsluitingen maken de categorie smal, en met opzet. Een blokkade mag
alleen die naam dragen wanneer aantoonbaar een externe toegang, een juridische
toestemming, een productiebevoegdheid of een structureel onbeschikbare bron
ontbreekt — **en er geen veilige toegestane alternatieve route bestaat.**

Die laatste voorwaarde doet het meeste werk. Zij splitst bijna elke blokkade in
twee: een EXTERNE handeling die niet kan, en een LOKALE voorbereiding die wél
kan. §26 eist dat de tweede helft wordt uitgevoerd.

---

## A · Echt extern geblokkeerd — 21 clusters

Hier ontbreekt aantoonbaar een externe toegang of een bevoegd besluit, en er is
geen toegestane alternatieve route. De lokale voorbereiding is in elk geval
gedaan of hoort bij de werkstromen.

### A1 · Ontbrekende sleutel of accounttoegang (7)

| wat | de exacte afhankelijkheid |
|---|---|
| EP-Online API-sleutel | `RAPPORT_EP_ONLINE_SLEUTEL` staat in het activeringsregister; een sleutelaanvraag bij RVO is een handeling bij een externe partij, en §5 verbiedt het aanmaken van accounts |
| maildienstsleutel | `api/adapters/mail.js:111` weigert zonder `RESEND_API_KEY` met `niet_geconfigureerd`; gemeten: niet gezet |
| schrijfrecht op het echte CRM | `CRM_MODUS=live` is verboden door §5 en §50 herhaalt "maak geen live records aan" |
| leestoegang tot het leadeindpunt | staat op `dashboard.vibeenergy.nl` (`api/adapters/crm.js:33`); geen lees-, verwijder- of archiefroute beschikbaar |
| historische GSC-exports | `data/seo/historische-urls.json` → `gsc_inventaris._status = NOT_AVAILABLE` |
| GA4-propertytype | een eigenaarsbesluit; `oauth-contract.mjs:34-43` legt vast dat de repository zichzelf op dit punt tegenspreekt |
| rotatie van de productiesleutel | vraagt productiebevoegdheid; §5 sluit productiewijzigingen uit |

### A2 · Ontbrekende juridische toestemming (10)

Alle tien zijn **gemeten weigeringen in de code zelf**, niet aannames. Dat is
het verschil met een vermoeden: de poort stáát dicht en noemt zijn grond.

| wat | waar de weigering staat |
|---|---|
| openbare herpublicatie Capaciteitskaart | `capaciteit/bron.mjs:388-427` — `COMMERCIELE_HERPUBLICATIE` en `SEO_PAGINA` op GEWEIGERD, grond "GEEN TOESTEMMING GEMETEN" |
| Capacity Intelligence op een pSEO-pagina | `bron.mjs:394-402` — zelfde weigering, met de voorwaarde "geen cijfer, geen kleur" |
| historische opslag en momentopname van de Capaciteitskaart | `bron.mjs:359-373` — beide rechten ONBEVESTIGD, grond "de bron zegt niets" |
| hergebruik van energielabels in een klantrapport | `bronnen.mjs:208-211` — `ep_online.klantrapport: false`, "geen open licentie" |
| openbare publicatie van 28 subsidiebedragen | `bronnen.mjs:92-96` — `rvo_subsidies.publiek: false` |
| herpublicatie van voorwaardenteksten van zes netbeheerders | letterlijke teksten van liander, enexis, stedin, westlandinfra, coteq en rendo |
| de licentiepositie van het transportvormenregister | `licentiepoort.mjs:78-94` — geen post in `RECHTEN`, uitkomst ONBEVESTIGD |
| een `RECHTEN`-post voor dat register vaststellen | vraagt een directiebesluit over het gebruiksrecht, net als bij de Capaciteitskaart |
| het AVG-beleid definitief vaststellen | §46 verbiedt het expliciet: "neem geen definitieve juridische besluiten namens de directie" |
| juridische beoordeling van het verplichtingenregister | §20 verbiedt definitieve juridische oordelen |

### A3 · Structureel onbeschikbare externe bron (2)

| wat | de meting |
|---|---|
| TenneT als bron | 0 van de 39 transportvormen noemt tennet; het enige informatierecord gaf **HTTP 403** |
| de leesbare wetsartikel-URL | WAF of JS-challenge; het register zet zelf `leesbare_url_gemeten: false` |

### A4 · Een besluit dat alleen de directie kan nemen (2)

| wat | waarom het geen implementatie is |
|---|---|
| de prijsstaffel vaststellen | 16 van de 32 posten op ONTBREEKT; een bedrag kan niet worden gemeten, alleen vastgesteld. Vier verplichte velden wachten op een besluit |
| de 349 hero-CTA's van de regio-as verleggen naar `/aanvraag` | `conversiepropositie.mjs:96-105` legt dit vast als een commercieel besluit over de conversieroute van een hele as |

---

## B · Gedeeltelijk extern — de lokale helft MOET gebeuren (6)

Dit is de categorie waar §26 om vraagt. De analist noemde deze zes extern; de
externe handeling kan inderdaad niet, maar er ligt een **toegestane
alternatieve route** die wel kan. Zij gaan daarom terug naar de werkstromen.

| wat | wat er LOKAAL wél kan, en dus moet |
|---|---|
| **back-up naar een externe bestemming** — `herstelproef.mjs:457` zegt dat dit "een bestemming en een sleutel" vraagt | Een back-up naar een TWEEDE LOKALE bestemming, met de volledige herstelproef erop. §60 vraagt een werkende back-up-en-herstelketen; de EXTERNE bestemming is de laatste schakel, niet de hele keten. De analist markeerde dit zelf met "LET OP, en dit is de §26-toets". **Belegd bij `automatisering`.** |
| **de browserreis 'Portefeuillerapportage'** bestaat niet | Een reis SCHRIJVEN is lokaal werk. De gegeven reden is een uitgeschakelde vlag — en een vlag lokaal aanzetten is zelfstandig uitvoerbaar. **Belegd bij `acceptatie`.** |
| **browseracceptatie van de niveauovergangen** — "er is geen scherm om te bereizen" | Het beheerscherm BESTAAT (`beheer/`), en de niveauroutes zitten erachter. Dat de reis er niet is, is een ontbrekende lokale implementatie — expliciet géén externe blokkade. **Belegd bij `acceptatie`.** |
| **de visuele controle van elke PDF-pagina** (§33 slotregel) | Een mens moet kijken, dat is waar. Maar een VISUEEL ARTEFACT van elke bladzijde is lokaal te maken, en zonder dat artefact kan die mens niet kijken. Het maken ervan is de zelfstandig uitvoerbare helft. **Belegd bij `rapportage-engine`.** |
| **een objectlijst wordt niet bewaard**, dus geen portefeuillehistorie | Het bewaren vraagt een bewaartermijn en een verwerkersgrondslag — dat is juridisch. Maar de CODE die een versie bewaart, de termijn afdwingt en bij verval verwijdert, is lokaal te bouwen en lokaal te toetsen, met de grondslag als configuratie. **Belegd bij `rapportniveaus`.** |
| **het beheerscherm in productie bereikbaar maken** | Een hostingbesluit. Maar `railpack.json` sluit `beheer/**` uit, en de drie voorbereide varianten staan al in V6 — wat ontbreekt is een POORT die meet dat de gekozen variant klopt vóór een uitrol. Dat is lokaal. **Belegd bij `security-productie`.** |

---

## C · Geen blokkade maar een permanente uitkomst (6)

Deze zes zijn als gat opgeschreven, maar zij zijn geen onafgemaakt werk. Zij
zijn het **juiste** antwoord, en zij verdwijnen niet door er werk in te
stoppen.

| wat | waarom dit geen gat is |
|---|---|
| "het §18-kanaal SEO-pagina's is uitsluitend voorbereid: 0 gepubliceerd" | §24 zegt letterlijk "publiceer niet zelfstandig". Nul gepubliceerd IS de naleving. |
| "8 kandidaten staan op WACHT_OP_VRIJGAVE; publiceren vraagt een menselijk vrijgavemoment" | Zelfde grond. `bouw.mjs:64-77` houdt het vrijgavescript bewust buiten de keten. |
| "geen vastgelegd menselijk besluit over welke lezing van het aantal geldt" | `pilot.mjs:47-56` legt die keuze expliciet bij een mens. Het register toont beide lezingen; dat is het ontwerp. |
| "het monitoringsplan DRAAIEN tegen echte antwoordmachines" | Verzoeken aan externe antwoordmachines zijn verboden. Het PLAN als artefact is wel zelfstandig te maken en staat bij `geo`. |
| "geen schrijfbevoegdheid op een echt CRM" | Zie A1, maar het hoort hier óók: de testadapter is niet een tijdelijke noodgreep maar de voorgeschreven werkwijze. |
| "de prijsconfiguratie draagt geen goedkeuring" | Dubbel met A4; dezelfde ontbrekende beslissing, hier vanuit §10 gezien. |

---

## Wat dit betekent voor de telling

| categorie | clusters |
|---|---|
| A · echt extern geblokkeerd | 21 |
| B · gedeeltelijk extern, lokale helft BELEGD | 6 |
| C · geen gat maar een permanente uitkomst | 6 |
| **totaal** | **33** |

De zes van categorie B zijn **toegevoegd aan de werkstromen** en tellen dus mee
in de zelfstandig uitvoerbare werkzaamheden. Het aantal zelfstandig
uitvoerbare clusters gaat daarmee van 256 naar **262**; het aantal werkelijk
externe blokkades van 33 naar **21**, met zes die als permanente uitkomst
blijven staan.

Dat de analist zes keer te ruim classificeerde, is geen verwijt: elk van de zes
heeft een echte externe component. Maar §26 vraagt precies deze splitsing, en
zonder haar zou zes keer lokaal werk zijn blijven liggen onder de naam
"extern".
