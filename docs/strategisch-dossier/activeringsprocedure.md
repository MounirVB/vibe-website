# Activeringsprocedure — wat er klaarstaat en wat een mens moet aanzetten

**Status van dit document:** PER SECTIE voorbereid door de werkstroom die het
onderdeel bouwde. Elke sectie beschrijft één handeling die LOKAAL is afgemaakt
en geproefd, en waarvan alleen de laatste schakel een externe toegang of een
bevoegd besluit vraagt.

Een sectie hier is geen voorstel. Zij hoort te noemen: welke
omgevingsvariabelen er nodig zijn, welke controle er ná het aanzetten draait en
wat er gebeurt als die controle faalt. Zonder die drie is het een aankondiging.

**Geen waarden in dit document.** Een sleutel, een bucketnaam en een hostnaam
staan hier niet; alleen de NAAM van de variabele waarin zij horen. De
releasepoorten weigeren een artefact met een sleutelwaarde erin, en dat is deze
ronde drie keer gebeurd.

---

## Back-up naar een externe bestemming — de rapportageopslag

### Wat er LOKAAL af is

De back-up-en-herstelketen voor de rapportageopslag staat volledig, naar een
**tweede lokale bestemming**, en is geproefd:

| wat | waar |
|---|---|
| de voorziening | `scripts/release/opslagbackup.mjs` |
| de regressietoets | `scripts/release/test/opslagbackup.test.mjs` — 30 toetsen |
| de proef als poort | `node scripts/release/opslagbackup.mjs` → `EINDOORDEEL OPSLAGBACKUP` |

Wat de keten draagt:

- een **volledige** back-up met een manifest: per bestand een eigen SHA-256
  over de inhoud, de volledige staat van de bron, en per rapportage de
  bewaartermijn van het origineel;
- een **incrementele** back-up op een basis. Nieuw en gewijzigd worden bepaald
  op SHA-256 van de **inhoud**, niet op omvang of tijdstempel: in de proef
  wordt een PDF met gelijke omvang herschreven en die wordt gezien. Gemeten in
  de positieve ronde: 5 van de 16 bestanden gekopieerd, 11 ongewijzigd;
- een **herstel uit de keten**, vergeleken op SHA-256 van pad plus inhoud —
  dezelfde maat die `scripts/release/herstelproef.mjs` gebruikt;
- een **integriteitscontrole** op de back-up zelf (`--controleer`), die een
  afwijkende inhoud, een ontbrekend bestand én een onverwacht bestand in de
  payload meldt;
- een **bewaarbeleid** op de bestemming (`--ruim`) dat de termijn van het
  origineel aanhoudt;
- drie **weigeringsgronden** vóór de eerste byte: een bestemming binnen de
  bron, een bestemming binnen de repository, en een keten die niet bij een
  volledige back-up begint.

### De bewaartermijn is de scherpste eis, en zij is afgedwongen

Een rapportage draagt het adres van een pand; bij een woonadres is dat een
persoonsgegeven (zie de kop van `api/rapport/opslag.js`). De live opslag ruimt
zichzelf op via `ruimVerlopenOp()`. Een back-up zonder dezelfde termijn zou een
tweede verzameling persoonsgegevens zijn die het bewaarbeleid overleeft — een
omweg om de termijn heen.

Twee lagen, en de tweede is de belangrijkste:

1. **`pasBewaartermijnToe()`** verwijdert een verlopen rapportage uit elke
   schakel van de keten, schrapt haar uit het manifest, en verwijdert een
   back-up die daardoor leeg raakt — tenzij een overlevende back-up hem als
   basis noemt.
2. **`herstel()` weigert een verlopen rapportage terug te zetten**, ook uit een
   back-up die nog niet is opgeruimd. Zonder die regel zou een herstel uit een
   back-up van vorige maand persoonsgegevens terugzetten die het bewaarbeleid
   al had verwijderd. Het aantal overgeslagen rapportages staat in de uitkomst;
   een stille overslag zou als verlies lezen.

Een map zonder leesbare `meta.json` heeft **geen bepaalbare termijn**. Die
wordt niet stilzwijgend verwijderd — `ruimVerlopenOp()` laat hem om dezelfde
reden staan — maar hij komt in `zonder_termijn` van het manifest. Een
bestemming waar dat getal niet nul is, draagt materiaal zonder termijn, en dat
is een bevinding voor de directie en niet voor een script.

### Wat er NIET lokaal af is, en wat de externe schakel vraagt

De overdracht naar een bestemming op een andere machine of in objectopslag
is **niet uitgevoerd**. `scripts/release/opslagbackup.mjs` draagt met opzet
geen netwerkcliënt; een toets in `opslagbackup.test.mjs` bewaakt dat er geen
uitgaande aanroep in het bestand staat.

**Drie omgevingsvariabelen.** Alle drie moeten staan; `externeBestemming()`
meet de stand en antwoordt `GEWEIGERD` met de ontbrekende namen erbij.

| variabele | wat erin hoort |
|---|---|
| `RAPPORT_BACKUP_EXTERN_URI` | de bestemming, als URI met een schema (bijvoorbeeld een objectopslagschema plus pad). Niet de sleutel. |
| `RAPPORT_BACKUP_EXTERN_SLEUTELNAAM` | de **naam** van de variabele waarin de sleutel staat — niet de sleutel zelf |
| `RAPPORT_BACKUP_EXTERN_AAN` | `ja`, en niets anders geldt als aan |

Plus de variabele waarnaar `RAPPORT_BACKUP_EXTERN_SLEUTELNAAM` verwijst. Die
naam is vrij te kiezen en de waarde komt uitsluitend uit de omgeving van de
host. De uitkomst van `externeBestemming()` draagt de sleutelwaarde niet en
ook niet de volledige URI — alleen het schema, de naam van de sleutelvariabele
en een boolean. Een toets legt vast dat een `JSON.stringify` van die uitkomst
de sleutel niet kan lekken.

**Het pad op de bestemming.** Eén map per machine, met de hostnaam of de
omgevingsnaam erin, zodat twee hosts elkaars back-ups niet overschrijven. De
lokale namen (`volledig-<stempel>`, `incrementeel-<stempel>`) blijven zoals ze
zijn; het manifest is de index en die moet mee.

**De bestemming mag niet publiek leesbaar zijn.** Zij draagt pandadressen. Dat
is geen voorkeur: zonder die eigenschap is de overdracht een publicatie van
persoonsgegevens, en dan vervalt de grondslag van het hele bewaarbeleid.

### De controle NA het aanzetten — vier stappen, in deze orde

1. `node scripts/release/opslagbackup.mjs --extern`
   verwacht: `GEREED_VOOR_ACTIVERING` en `uitvoer NIET_UITGEVOERD`. Staat er
   nog `GEWEIGERD`, dan mist een van de drie variabelen; de uitvoer noemt
   welke.
2. Eén volledige back-up naar de externe bestemming, en daarna
   `--controleer --bestemming <de externe bestemming>`
   verwacht: `ok: true` voor elke schakel en nul afwijkingen. Een afwijking
   hier is een onvolledige overdracht en nooit "waarschijnlijk goed".
3. Een **herstel naar een lege map**, met `--herstel`, en de uitkomst
   vergelijken: `vingerafdruk.hash` moet gelijk zijn aan
   `manifest_vingerafdruk`, en `overgeslagen_verlopen` moet leeg zijn. Dit is
   de stap die niet mag worden overgeslagen. §60 is er expliciet over: een
   beschreven herstelprocedure zonder testbewijs is onvoldoende. Een externe
   back-up die nooit is teruggezet, is een aanname.
4. `--ruim --bestemming <de externe bestemming>` één keer droog laten draaien
   op een bestemming met één verlopen rapportage, en meten dat
   `geruimde_rapportages` niet nul is. Een externe bestemming waar het
   bewaarbeleid niet loopt, is precies de omweg die stap 2 van de
   bewaartermijn hierboven moet voorkomen.

### De terugval

Faalt een van die vier stappen, dan is de handeling:
`RAPPORT_BACKUP_EXTERN_AAN` weghalen en de **tweede lokale bestemming** blijven
gebruiken. Die keten is volledig geproefd en vraagt geen externe toegang. Wat
er dan ontbreekt is uitsluitend de laatste schakel — een kopie op een andere
machine — en dat is een bekende, benoemde beperking en geen stille.

Wat er bij een terugval **niet** mag gebeuren: de bestemming naar een map
binnen de werkboom verleggen. `keurBestemming()` weigert dat, en de grond staat
in `api/rapport/opslag.js`: in commit `23def60` zijn 243 bestanden met
rapportinhoud en een beheersleutel in de git-geschiedenis beland, en in git
geldt geen bewaartermijn — een verwijderde map is er nog steeds te lezen.

### Wat deze voorziening niet dekt

- de overdracht zelf, zie hierboven;
- er is geen database in dit platform, dus ook geen databaseback-up. De
  persistentie is het bestandssysteem plus de JSON-registers in `data/`;
- de proef draait op **nagebootste** rapportages. Een rapportage van een echte
  aanvrager draagt een pandadres, en dat hoort niet in een proef, niet in een
  tijdelijke map en niet in een logboek.
