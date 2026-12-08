# ADR-002 — Een claim over gerealiseerd werk komt uit de bron, niet uit de paginadekking

**Status:** doorgevoerd (commit `c350216`)
**Datum:** 29 november 2026

## Het defect

`/regios` stond live met:

> *"Er zijn op dit moment gerealiseerde projecten in **12 provincies en 337 gemeenten**: Groningen,
> Fryslân, Drenthe, …"*

Werkelijk: **16 projecten in 11 gemeenten in 4 provincies.** Onjuist op beide getallen, en de
opsomming achter de gemeentetelling noemde **provincienamen**. Vier provinciepagina's hadden
dezelfde fout kleiner — Noord-Brabant zei *"1 project opgeleverd, in 56 gemeenten"* met 56
gemeentenamen erachter. Samen **326 onwaar genoemde gemeenten**, en het stond in het
`direct_antwoord`: het blok dat juist is ontworpen om door zoekmachines en AI-systemen te worden
geciteerd.

De pagina weersprak zichzelf op hetzelfde scherm: de detailregels eronder zeiden eerlijk
*"Groningen 0 gerealiseerde projecten"*.

## De oorzaak

Twee verzamelingen die vandaag toevallig overlappen werden verwisseld:

| functie | beantwoordt | waarde |
|---|---|---|
| `gemeentenMetPagina(p)` | welke gemeenten hebben een eigen INDEX-pagina | 337 landelijk |
| `projBron.per_gemeente` | welke gemeenten hebben opgeleverd werk | **11 landelijk** |

De **telling** kwam uit de tweede, de **bijstelling en de opsomming** uit de eerste. Beide getallen
waren los juist; de zin eromheen niet.

## Het besluit

**Elke uitspraak over gerealiseerd werk wordt uit `projBron` afgeleid. Altijd. Ook wanneer de twee
verzamelingen vandaag samenvallen.**

Twee hulpfuncties in `scripts/seo/genereer.mjs`:

```js
gemeentenMetProject(p)   // gemeenten in p met ≥1 project
projectenVanProvincie(p) // de projecten zelf, met gemeentenaam
```

De paginadekking blijft bestaan als **eigen, apart benoemde grootheid** met een voorbehoud dat de
twee niet hetzelfde zijn. Een provincie zonder werk krijgt een ontkennende formulering in plaats
van een nul met een gemeentelijst erachter.

## Waarom niet alleen de zin herschrijven

Omdat dan de **klasse** fout blijft bestaan. Alle 11 projectgemeenten hebben vandaag een pagina, dus
numeriek maakt de keuze nu niets uit. De fout komt terug op het moment dat er een project bijkomt
in een gemeente zonder pagina, of een pagina bijkomt zonder project — en dat is precies wat de
roadmap van plan is.

Daarom is het besluit een **herkomstregel**, niet een tekstcorrectie. En daarom is er een poort bij
gekomen die hem afdwingt: zie ADR-003.

## Gevolgen

- Een getal in een gegenereerde zin mag nooit uit een andere bron komen dan de bijstelling
  eromheen.
- Gemeten na doorvoering: 6 van de 350 regio-URL's kregen een nieuwe `lastmod`, exact de zes
  gewijzigde pagina's. Geen massasignaal naar Google.
- De structurele vorm hiervan is een **uitspraak-id per claim**, zodat een poort niet op
  tekstpatronen hoeft te werken. Dat staat als `FIX-03` en is fase-3-werk; `intel.uitspraak_bronnen`
  in Postgres bestaat al en de 46 inhoudsbestanden dragen alleen nog geen id.
