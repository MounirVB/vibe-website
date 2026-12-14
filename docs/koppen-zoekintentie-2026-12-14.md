# Koppen op zoekintentie — onderzoek en herschrijving (14 december 2026)

## Het probleem

De H1 van de commerciële pagina's was een sfeerzin: *"Ruimte voor groei. Zonder te wachten op het net."*,
*"Het net zit vol. Uw plannen hoeven niet stil te staan."*, *"Een tweede dak, boven de auto's die er toch al staan."*
Mooi geschreven, maar een bezoeker die net binnenkomt leest er niet uit **wat Vibe levert** en **voor welk
probleem**. Google en antwoordmachines lezen het ook niet.

## Onderzoek: hoe zoekt de klant?

Er is in deze repository geen Search Console-koppeling (zie `data/seo/zoekintentie-signalen.json`), dus geen
gemeten zoektermen. Het onderzoek is daarom gedaan op de taal die de klant tegenkomt bij de partijen die hij
het eerst raadpleegt, en op hoe nieuws en leveranciers het probleem benoemen:

- **RVO / Loket Netcongestie** schrijft in klanttaal: *"een batterij kan u helpen wanneer u uw bedrijf wilt
  uitbreiden, ondanks een overbelast elektriciteitsnet"*, *"batterij achter de meter"*, *"geen grotere
  netaansluiting"*. Bron: rvo.nl/onderwerpen/netcongestie/investeren-batterij en /energieopslag.
- **KVK** en **NOS** gebruiken *"netcongestie"*, *"wachtlijst"*, *"grotere aansluiting"*, *"stroomnet vol"*.
- Praktijkvoorbeelden (RVO, Solar Magazine) beginnen bij de situatie: *"kreeg geen grotere netaansluiting"*,
  *"wilde een tweede productiehal"*, *"laadpalen, aansluiting te klein"*.
- Leveranciers en vergelijkers gebruiken de productterm voorop: *"zakelijke batterij"*, *"batterijopslag
  bedrijf"*, *"zonnepanelen bedrijf"*, *"laadpalen bedrijf"*, *"peak shaving"*.

Conclusie: de klant zoekt met **[product of probleem] + [voor bedrijf] + [beperking van de aansluiting]**.
Zijn startwoorden zijn *netcongestie*, *batterij(opslag)*, *zonnepanelen*, *laadpalen/laadplein*,
*netaansluiting te klein / geen grotere aansluiting*, *wachtlijst netbeheerder*.

## De regel voor elke kop

1. **Begin met wat de klant intypt** — het product of het probleem, in zijn woorden.
2. **Zeg voor wie** — bedrijven, of de sector.
3. **Zeg wat het oplevert** — meestal: meer stroom/vermogen zonder grotere netaansluiting.
4. Geen beeldspraak, geen tegenstelling in twee halve zinnen. De sfeer mag in de lead en de secties.

## Wat er is veranderd

| pagina | oud | nieuw |
|---|---|---|
| Home | Ruimte voor groei. Zonder te wachten op het net. | Batterijopslag, zonnepanelen en laadpalen voor bedrijven met een volle netaansluiting. |
| Netcongestie | Het net zit vol. Uw plannen hoeven niet stil te staan. | Netcongestie oplossen: meer stroom zonder grotere netaansluiting |
| Energieopslag | Batterijopslag die capaciteit vrijspeelt op uw eigen aansluiting. | Batterijopslag voor bedrijven: meer vermogen uit uw huidige netaansluiting. |
| Zonnepanelen | Een dak levert pas rendement als de opwek ook benut wordt. | Zonnepanelen voor bedrijven, met opslag zodat u de stroom zelf gebruikt. |
| Laadpalen | Meer laadpunten op het vermogen dat er al is. | Laadpalen voor bedrijven, ook als uw netaansluiting te klein is. |
| Laadplein | Meer laadpunten op uw terrein, binnen dezelfde aansluiting. | Een laadplein laten bouwen of exploiteren, zonder zwaardere netaansluiting |
| Energieadvies | Eerst meten. Daarna weten welke ingreep bij u iets doet. | Energiescan voor bedrijven: meten waar uw netaansluiting knelt en wat helpt |
| VIBE.CONTROL | Eén systeem. Volledige controle. | Energiemanagementsysteem dat zonnepanelen, batterij en laadpalen automatisch stuurt. |
| Microgrids | Losse assets naast elkaar. Of één systeem dat zichzelf in balans houdt. | Microgrid voor bedrijven: zonnepanelen, batterij en laadpalen als één systeem. |
| Energy hubs | Eén energiecentrale voor meerdere gebouwen. | Energy hub: meerdere gebouwen delen één netaansluiting, batterij en opwek. |
| Solar carports | Een tweede dak, boven de auto's die er toch al staan. | Solar carports: zonnepanelen boven uw eigen parkeerplaatsen |
| Over ons | Eén partij voor het hele energiesysteem. | Eén partij die batterijopslag, zonnepanelen en laadpalen ontwerpt, bouwt en beheert. |
| Projecten | Geen theorie. Gerealiseerd. | Opgeleverde projecten: batterijopslag, zonnepanelen en laadpalen bij bedrijven. |

Daarnaast zijn de koppen van alle sector-, toepassings- en industriepagina's en twee hubs op dezelfde regel
herschreven (zie de diff van deze ronde). Kennis- en subsidiepagina's zijn niet aangeraakt: die koppen
noemden het onderwerp al letterlijk.

De lead (eerste alinea) is herschreven op home, netcongestie en energieopslag, zodat ook de eerste zin
onder de kop direct de situatie van de klant noemt.

## Wat nog openstaat

- **Meten.** Zodra Search Console gekoppeld is: de echte zoektermen naast deze koppen leggen en waar
  nodig bijstellen. Tot die tijd is dit onderzoek op klanttaal, niet op gemeten volume.
- **Titels en meta-descriptions** zijn grotendeels al zoekwoordgericht en zijn deze ronde niet gewijzigd.
