# Privacy- en bewaartermijnvoorstel

**Status van dit document:** samengesteld door het pakket `crm-email-avg` op
5 december 2026. De **huidige technische stand** per regel is GEMETEN met de
commando's in §6 van dit document; de **voorstellen** zijn door dit pakket
opgeschreven en door niemand vastgesteld. Er is geen oorspronkelijke
directietekst waarvan dit een reconstructie zou zijn — §22 van de Final
Activation Order vraagt dit document, en dit is het.

> **DIT IS EEN VOORSTEL EN GEEN BESLUIT.** §22 van de Final Activation Order
> zegt: *"Bereid een compact privacy- en bewaartermijnvoorstel voor"* en
> *"Neem geen onbevoegde juridische besluiten namens de directie."* Een termijn
> voorstellen mag; hem vaststellen niet. Elke regel hieronder draagt daarom een
> **huidige technische stand** (gemeten) en een **voorstel** (te besluiten).
> Zolang er geen besluit is, blijft de technische stand gelden — er is niets
> gewijzigd op grond van dit document.
>
> Gemeten op 5 december 2026, pakket `crm-email-avg`. Reproduceerbaar met de
> commando's onderaan; er staat hier geen getal dat niet uit de code komt.

---

## 1 · Wat dit systeem over een persoon vastlegt

De contactvelden zijn `naam`, `email`, `telefoon`, `organisatie`, `ip` —
machineleesbaar in `CONTACTVELDEN` (`scripts/qa/privacy/bewaarbeleid.mjs`). Het
pandadres hoort daar formeel niet bij, maar is bij een woonadres wel een
persoonsgegeven; het register noemt dat per bewaarplek.

**Dataminimalisatie die al werkt en niet hoeft te worden besloten:**

- `opslag.schoonAanvraag()` haalt het e-mailadres uit de aanvraag bij het
  aanmaken van de rapportage. De productiestand van het dossier draagt daarom
  géén contact — dat is de reden dat de commerciële opvolging op het
  *afleverfeit* vaart en niet op het adres.
- De rapportagemail draagt **geen PDF-bijlage**; de rapportage staat achter een
  ondertekende, verlopende verwijzing. Een PDF met een pandadres blijft jaren in
  een mailbox staan.
- Het **opvolggrootboek** (`dossier.opvolging`) draagt geen naam, e-mailadres of
  telefoonnummer; `bestemming` is de soort en niet het adres.
- De **CRM-projectie** stuurt geen enkel bedrag mee en nooit de inhoud van een
  geüpload bestand — alleen dát er een bestand is.
- Het **afleverboek** van de mailadapter laat de ontvanger en het bericht vallen
  zodra er geen poging meer mogelijk is. Meetbaar via `met_persoonsgegeven` in
  `afleverstand()`.
- **Doelbinding is een functie en geen afspraak.** Het doelregister in
  `api/server.js` zegt per veld waarvoor het mag worden gebruikt, en
  `voorDoel()` laat weg wat buiten dat doel valt én meldt wat het weglaat. Het
  telefoonnummer mag bijvoorbeeld wél voor opvolging en níet voor levering.
  Gemeten in `api/test/privacy-doelbinding-en-inzage.test.mjs`.

---

## 2 · De bewaartermijn

| | huidige technische stand | voorstel aan de directie |
|---|---|---|
| Rapportagedata op schijf | 7 dagen, instelbaar via `RAPPORT_BEWAARTERMIJN_MS` | **7 dagen handhaven** |
| Ondertekende verwijzing | volgt dezelfde variabele (besluit V11.2) | ongewijzigd — koppeling houden |
| Afleverboek mailadapter | begrensd op `MAIL_AFLEVERBOEK` regels; adres valt weg bij afhandeling | **adresloze regel mag blijven**, want zij draagt geen persoon |
| Opvolggrootboek in het dossier | onbeperkt, want het dossier zelf vervalt | ongewijzigd |
| Lead bij het externe CRM | buiten dit systeem | **termijn vaststellen bij de verwerker** — zie §4 |

**Waarom 7 dagen en niet langer:** de aanvrager leest in de rapportagemail dat
de verwijzing vervalt, en de klanttekst noemt die termijn. Verlengen vraagt dus
een wijziging in twee teksten; `toetsTermijnen()` meldt dat als bevinding `BT3`
in plaats van het stil te laten gebeuren.

**Waarom niet korter:** een herinneringsmail gaat vijf dagen na de uitnodiging
uit (`HERINNERING_GEGEVENS`). Een bewaartermijn onder vijf dagen stuurt die
herinnering naar een verlooppagina.

**De termijn is één variabele en geen beleid op vier plekken.** Wie hem verzet,
verzet data én verwijzing mee. Dat is het enige punt waarop dit voorstel een
technische eis stelt in plaats van een keuze aan te bieden.

---

## 3 · Verwijdering op verzoek — wat vandaag werkelijk lukt

`verwijderAanvrager()` verwijdert op e-mailadres plus naalden, en **meet
achteraf opnieuw** of er iets achterbleef. De uitkomst is `VOLLEDIG` of
`ONVOLLEDIG`; een verwijdering zonder nameting is een belofte.

Gemeten dekking per bewaarplek, met de adapters erbij (`dekking({adapters})`):

| plek | stand |
|---|---|
| rapportageopslag | **gedekt** — vervaltijdstempel en opruimer |
| mailadapter (`verzonden` + afleverboek) | **gedekt** — `mail.vergeetOntvanger()` |
| CRM-adapter (lead, status, leadId, idempotentiegrendel) | **gedekt** — `crm.vergeetAanvrager()` |
| wachtrij (rij en uitzonderingen) | gedekt *wanneer de rij wordt meegegeven*; geen eigen termijn |
| idempotentiekaart in `api/rapport/index.js` | **deels** — vervalt na het venster, van buiten niet te wissen |
| momentopnamen van `scripts/rapport/cli.mjs` | **open** — geen vervaltijd, en de map wordt door git gevolgd |
| serverlog | **open** — `api/server.js` schrapt e-mail, naam en link; `scripts/dev-server.mjs` schrapt niets |
| extern CRM en Resend | **buiten dit systeem** |

De drie plekken die deze ronde van *open* naar *gedekt* zijn gegaan, zijn de
drie adapterplekken. De rest staat hier onverkort, want een verwijderingsverzoek
dat als volledig wordt afgedaan terwijl er iets ligt, is een onjuiste
mededeling aan een betrokkene.

**Te besluiten, want het raakt een werkwijze en niet alleen code:**

1. **De momentopnamen van de opdrachtregel niet door git laten volgen.** De map
   `uitvoer/rapporten/momentopnamen/` heeft geen vervaltijd en geen opruimer, en
   wordt door git gevolgd. **Gemeten, en dit corrigeert het bewaarplekregister:**
   er staan vandaag 2 momentopnamen in de index, en hun `aanvraag` draagt
   uitsluitend `vastgoedtype` en `synthetisch` — geen adres, geen vbo-id. Het
   register noemt "het volledige BAG-adres en het vbo-id"; dat is wat de CLI
   KAN wegschrijven en niet wat er nu in de historie staat. Het risico is dus
   reëel en de schade is het niet. Technisch is de reparatie één regel in
   `.gitignore` plus een opruimer; het is een voorstel en geen handeling omdat
   een bestaande momentopname uit de historie halen onomkeerbaar is.
2. **De ontwikkelserver niet op een machine met echte aanvragen gebruiken**, of
   hem dezelfde schrapregel geven als `api/server.js`. Gemeten: `grep -niE
   'schrap|redact|maskeer' scripts/dev-server.mjs` geeft nul treffers, en het
   woord `email` komt daar nul keer voor — er lekt vandaag dus niets, maar de
   eerste logregel met een e-mailadres erin lekt daar wél.

---

## 4 · Wat een mens moet doen, en waarom het niet zelfstandig kan

| handeling | waarom | wat ontbreekt |
|---|---|---|
| Bewaartermijn vaststellen | een termijn is een juridisch besluit over een grondslag | een directiebesluit |
| Verwerkersafspraak met de CRM-ontvanger (`LEAD_EINDPUNT`) en met Resend | hun termijn is niet de onze en niet van buiten te meten | toegang tot die accounts of een schriftelijke afspraak |
| `RAPPORT_PERSOONSSLEUTEL` zetten (≥ 32 tekens) | zonder peper is opzoeken op e-mailadres onmogelijk, dus is een verwijderingsverzoek alleen op rapportnummer uit te voeren | een geheim in de productieomgeving |
| Afleverbevestiging van Resend aansluiten | deze adapter meet **acceptatie** en geen bezorging; `bezorging.gemeten` is `null` | een webhook-eindpunt met de svix-ondertekening |

De sleutelvariabelen die dit systeem kent, staan machineleesbaar in
`SLEUTELVARIABELEN`; `toetsSleutelAfdruk()` meet dat geen ervan zijn WAARDE in
een logregel zet. Die poort stond op 5 december 2026 **rood op een valse
bevinding**: zij las regel 225 van `scripts/dev-server.mjs` — een regel in het
blokcommentaar dat de oude fout beschrijft — als een afdrukregel. Dat is
gerepareerd: de poort slaat commentaar over en houdt het regelnummer gelijk.
Gemeten stand nu: `ok: true`, en zij heeft nog steeds iets gekeurd —
`api/server.js` drukt de *aanwezigheid* van `RESEND_API_KEY` af en niet de
waarde, en dat is goed gedrag. Het aantal gekeurde en overgeslagen regels staat
hier met opzet niet: een getal in een document verjaart bij de eerstvolgende
commit. De eigenschap wordt gemeten in
`scripts/qa/privacy/test/sleutelafdruk-leest-code.test.mjs`.

---

## 5 · Toegangscontrole en scheiding, kort

- Elke interne route zit achter de beheersleutel; volgens het bewijsveld van
  PROD-03 in de eisenmatrix weigert controle 9 van `releasebranch.mjs` een
  interne route zonder grendel en heeft zij daar een echt gat gevonden. Dat is
  hier OVERGENOMEN uit het dossier en niet door dit pakket nagemeten.
- Publieke en interne gegevens zijn gescheiden op route (`/api/public/...` tegen
  `/api/intern/...`) en gemeten met `scheidingsanalyse()`.
- Inzage in de eigen gegevens loopt langs **dezelfde ondertekende verwijzing** als
  de PDF, met dezelfde vervaltijd — geen tweede, zwakkere deur.
- Uploads: `api/rapport/uploads.js`, afgedekt door `api/test/sec46-uploads.test.mjs`.

---

## 6 · Reproduceren

```
node --test "scripts/qa/privacy/test/*.test.mjs"      # bewaarbeleid en de keten
node --test "api/adapters/test/*.test.mjs"            # afleverstatus en verwijdering per persoon
node --test api/test/privacy-doelbinding-en-inzage.test.mjs
node scripts/qa/privacy/inspecteer.mjs                # de stand van de opslag
```

De tabellen in §2 en §3 zijn uitvoer van `termijnen()` en `dekking({adapters})`
en zijn hier met de hand overgenomen; wijkt de code af, dan is de code de
waarheid. Dat is met opzet geen gegenereerd document: een voorstel aan de
directie hoort niet bij elke commit van tekst te veranderen.
