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

---

## De CRM-leadoverdracht — de variabelen die de adapter werkelijk leest

**Status:** LOKAAL AF en getoetst; de laatste schakel is één besluit —
`CRM_MODUS` op `live` zetten in de doelomgeving. Dat besluit is **niet** van een
werkstroom: §5 verbiedt `CRM_MODUS=live` in deze ronde, en §50 sluit af met
"maak geen live records aan".

**Waarom deze sectie bestaat.** Tot ronde 3 keurde `scripts/activeer.mjs` de
CRM-dienst op `INTEL_CRM_TOKEN` en `INTEL_CRM_SOORT`. Gemeten: `api/adapters/crm.js`
leest die twee **nergens** — nul `process.env`-treffers op beide namen in de code
met het commentaar eruit. De variabelen die het live-pad wél leest, stonden in
geen enkel document. Stap 2 van de uitvoeringsstappen in
`directie-actielijst.md` keurde daarmee een dienst op de verkeerde namen: de
procedure kon "sleutel aanwezig" zeggen terwijl het leadeindpunt niet was
ingesteld, en "ONTBREEKT" over twee namen die voor de leadoverdracht niets doen.

### Welke omgevingsvariabelen er nodig zijn

**Geen enkele is verplicht, en dat is de meetuitkomst zelf.** De leadadapter
leest geen geheim: de leadroute wordt bereikt zonder sleutel, met hoogstens een
optionele kopregel voor proefverkeer. Elke variabele hieronder heeft een
terugval, en díe terugval is wat er geldt zolang niemand iets instelt.

| variabele | waarvoor | zonder haar geldt |
|---|---|---|
| `LEAD_EINDPUNT` | de route waar een lead naartoe gaat in livemodus | de leadroute van het dashboard, **vast in de code** |
| `LEAD_STATUS_EINDPUNT` | de route van de statusdoorgifte | het leadeindpunt met `/status` erachter |
| `LEAD_SITE` | het merk waaronder de lead wordt aangeboden | `vibe` |
| `LEAD_QA_HEADER` | de kopregel `X-Vibe-Qa` waarmee proefverkeer herkenbaar is | geen kopregel |
| `PUBLIEKE_BASIS` | de basis-URL in `page_url` als de aanroeper geen pagina meegeeft | de publieke site |
| `CRM_MODUS` | de enige schakelaar tussen test en live | `test` — er gaat niets naar buiten |

**Deze tabel is geen tweede lijst.** `CONFIGURATIEVARIABELEN` in
`api/adapters/crm.js` is de bron; `api/adapters/test/crm-projectie.test.mjs`
houdt die tabel gelijk aan wat de code werkelijk uit de omgeving leest, en
`scripts/test/activeringsnaad-crm.test.mjs` houdt deze sectie én de
activeringsprocedure gelijk aan die tabel. Een variabele die erbij komt en hier
niet komt te staan, valt in die laatste toets om.

**`INTEL_CRM_SOORT` en `INTEL_CRM_TOKEN` horen niet bij deze adapter.** Zij
horen bij de statusrapporteur van de intelligencelaag
(`intelligence/src/kern/config.ts` · `KOPPELING_EIS.crm`), die voor `crm`
`routes: []` draagt en dus geen client heeft. Wat zij doen, is de funnelstappen
aanvraag, afspraak, voorstel en gewonnen op ONBEKEND zetten
(`intelligence/src/analytics/koppelingen.ts` · `funnelBeeld`). Zij blijven in de
activeringsprocedure staan — met de aantekening dat de leadadapter ze niet leest
— omdat zij daar wél iets betekenen.

### De controle NA het aanzetten — vier stappen, in deze orde

1. `node scripts/activeer.mjs --dienst crm`. Zij **leest** en verandert niets.
   Per variabele staat er of hij is gezet en welke terugval er anders geldt.
   Controleer in het bijzonder dat `LEAD_EINDPUNT` is gezet: op de terugval
   wijst de keten naar een host die vast in de code staat.
2. `acceptatieproef()` uit `api/adapters/crm.js` met een **benoemde** opdracht.
   In livemodus weigert zij zonder die opdracht, omdat een proef die daar
   zonder opdracht loopt het live record maakt dat §50 uitsluit. Zij doet vier
   stappen: registreren, leescontrole, statusdoorgifte, opruimen — en zij ruimt
   altijd op, ook na een mislukte stap.
3. Pas daarna `CRM_MODUS=live`, en uitsluitend in de doelomgeving.
4. Eén rapportage via `scripts/demonstratie.mjs` in de doelomgeving, en nameten
   dat `crm.lees()` de lead teruggeeft met de velden die zijn verstuurd.

### Wat er gebeurt als die controle faalt

`CRM_MODUS` terug naar `test`. De adapter legt dan weer alleen vast en verstuurt
niets; dat is getoetst. Let op de grens: een aangemaakt CRM-record is **niet**
terug te draaien vanaf deze kant. `vergeet()` ruimt op wat deze adapter bewaart,
en `ACCEPTATIE_VOORBEHOUD` zegt dat met zoveel woorden — of de ontvangende route
een verwijdering kent, is ONGEMETEN, want er is geen toegang tot die route.

### Wat deze sectie niet dekt

- de vorm die de ontvangende leadroute werkelijk gebruikt voor `leadId` en voor
  de statusdoorgifte. `leesLeadId()` weigert wat aantoonbaar geen identificatie
  kan zijn en schrijft geen formaat voor dat hier niet is gemeten;
- of de ontvangende route `onderdruk_notificaties` honoreert. Het verzoek staat
  in het lichaam; de honorering is ONGEMETEN;
- een leesproef op de leadroute. Die route is een POST-route, en een
  bereikbaarheidsproef die er iets naartoe stuurt, maakt een record aan.
