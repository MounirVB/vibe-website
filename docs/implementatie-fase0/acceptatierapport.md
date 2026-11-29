# Acceptatierapport fase 0

Vijf onafhankelijke reviewers met de opdracht de implementatie te **laten falen**: softwarekwaliteit,
beveiliging en privacy, SEO en CRO, data-integriteit, bestaande bedrijfsprocessen. 5 van 5
afgerond, 1.004.015 tokens, 366 tool-aanroepen, 21 minuten. De volledige reviews staan in
`acceptatie/`.

**Uitkomst: zeven blokkerende bevindingen, alle zeven echt, alle zeven gerepareerd.** Zes ervan
waren defecten die ik in deze fase zelf heb geïntroduceerd.

---

## BL-A · Het formulier hield HTTP 200 voor succes — **GEREPAREERD**

**De ernstigste bevinding, en volledig mijn fout.**

`contact.html:278` doet dit sinds september 2026:

```js
if (!res.r.ok || !res.j || res.j.ok !== true || !res.j.leadId) throw new Error('niet bevestigd');
```

en zegt er in regel 231–234 letterlijk bij: *"succes is NIET HTTP 200. Alleen een door het platform
duurzaam opgeslagen lead telt: ok === true én een leadId. Zonder die controle kan een aanvraag
verdwijnen terwijl de bezoeker een bevestiging leest."* Met de toevoeging **"bewust ongewijzigd"**.

Ik nam de **verzoekhelft** van dat contract over en liet de **antwoordhelft** weg. Gemeten:
`grep -c leadId` gaf **2** in `contact.html` en **0** in mijn formulier. Bij HTTP 200 met
`{ok:false}` las de bezoeker *"Dank u wel. Uw aanvraag is ontvangen"*, werd het formulier verborgen
zodat hij niet opnieuw kon versturen, en werd `vibe_lead` geteld. **De lead was weg en de conversie
werd gevierd.**

En het raakte niet één pagina: de 698 nieuwe CTA's leidden het hele regiocluster van
**fail-closed** (`/contact`, dat het goed doet) naar **fail-open**.

De eigen brochure-API bewijst in haar eigen groene tests dat 200 hier niet "opgeslagen" betekent:
`PASS honeypot -> 200 zonder mail`.

**Gerepareerd.** De controle staat erin, `form.reset()` in plaats van `form.hidden = true`, en drie
tests dwingen het af. En de hergebruiksmatrix claimde *"hetzelfde contract"* — die claim was onjuist
en is gecorrigeerd.

## BL-B · `/regios` ruilde de claimfout om — **GEREPAREERD**

De reparatie van commit `c350216` leverde dit op:

> *"Er zijn 16 opgeleverde projecten in 11 gemeenten, verdeeld over 4 provincies: Hengelo, Arnhem,
> Duiven, Nijmegen, Renkum, Rheden, Alkmaar, Amsterdam, Medemblik, Purmerend, Tilburg."*

Elf **gemeente**namen achter *"4 provincies:"*. **Precies de klasse fout die ik zei te hebben
verwijderd, in spiegelvorm**, en in hetzelfde `direct_antwoord`.

Poort 17 zag het niet. Zijn patroon eiste de eenheid direct voor de dubbele punt en vond daarom
**4 claims op 431 pagina's**; een eigen scan van de reviewer vond er **13**.

**Twee reparaties, want de zin herschrijven zonder de poort te verbreden is een afspraak:**

1. De opsomming staat nu direct achter zijn eigen eenheid, en de provincies krijgen een eigen zin
   met hun eigen namen.
2. **Poort 17 heeft een tweede patroon en een nieuwe invariant: de onduidelijke binding.** Staat er
   tussen de eenheid en de dubbele punt nóg een getal met eenheid, dan kan een lezer niet zien bij
   welke van de twee de opsomming hoort — en dat is onjuist, ook als de telling klopt. De poort
   toetst nu **10 claims** in plaats van 4, en een mutatiescenario zet de ontsnapte vorm terug.

## BL-C · De honeypot was zichtbaar en het formulier ongestyled — **GEREPAREERD**

`.ct-honing` en `.ct-status--` staan **uitsluitend** in de inline `<style>` van `contact.html`.
Gemeten: `grep -c ct-honing vibe/vibe.css` → **0**, en `grep -c '<style' energieadvies.html` → **0**.

De reviewer meette het in Chromium: de honeypot stond als **768×24 px, `display:block`,
`visibility:visible`** met het zichtbare label *"Laat dit veld leeg"* direct boven de verzendknop.
De invoervelden waren 153×21 px tegen 250×50 px op `/contact`.

> Een honeypot die de bezoeker ziet, vult de bezoeker in. En dan wordt **elke echte aanvraag als
> bot behandeld** — wat met bevinding BL-A samen betekent: de lead verdwijnt en de bezoeker leest
> *"Dank u wel"*.

**Gerepareerd.** De `.ct-*`-regels gaan mee met het gegenereerde blok, met `clip-path: inset(50%)`
in plaats van `display:none` (een deel van de bots slaat `display:none` over), een
tweekolomsrooster dat onder 40rem naar één kolom valt, en `min-height: 2.75rem` op de velden.

## BL-D · `adresmatch` matchte op substring — **GEREPAREERD**

`'heemstede'.includes('ede')` is waar. Dus:

| vraag | treffer | uitkomst **was** |
|---|---|---|
| **Ede**, Zandvoortselaan 1 | Zandvoortselaan 84A-1, 2106CS **Heemstede** | `EXACT` |
| **Oss**, Gronausestraat 1 | Gronausestraat 1, 7581CC **Losser** | `EXACT` |

Andere provincie, **andere netbeheerder**. De reviewer enumereerde over de 342 registernamen: **48
zulke paren, 30 over een provinciegrens, 18 met een andere netbeheerder.**

Dat weerlegt mijn claim dat `DATA-06` gereed was, én mijn `EINDREGEL`-test die beweerde de hele
klasse te dekken en vier gevallen opsomde.

**Gerepareerd** met een `heelWoord()`-functie die op woordgrens matcht, op **plaats én straat**
(`weg` matcht niet meer op `Hazenweg`). Woordgrens en niet een minimumlengte, want `Oss` is een
echte gemeentenaam van drie letters: `Oss → Oss` blijft `EXACT`. Vijf nieuwe regressietests, en de
eindregel is uitgebreid met de twee gemeten paren.

## BL-E · De privacytest las het verkeerde bestand — **GEREPAREERD**

`meting-privacy.test.mjs` las uitsluitend `vibe/chrome.js` vanaf de string `CONVERSIEMETING`. De
`dataLayer`-push **in het formulier** staat in `sjabloon.mjs`, pal naast `data.naam`, `data.email`,
`data.tel` en `data.locatie` — en werd door geen test en geen poort gelezen.

De reviewer voegde e-mail, adres, telefoon en de volledige URL aan die push toe op een tijdelijke
kopie. Resultaat: **bouw exit 0 · POORT = PASS · 20/20 tests PASS · VIJANDIGE QA = PASS 20/20.**
En `requirements-status.md` voerde `MEAS-03` op als **gereed** met juist die zes tests als bewijs.

**Gerepareerd** met drie tests op het formulierblok: de push mag alléén `event`, `lead_type`,
`propositie` en `herkomst_route` dragen; geen enkel `data.*`-persoonsveld mag erin staan; en het
formulier moet `ok===true` én `leadId` eisen.

## BL-F · De CTA beloofde een aanvraag en leverde een artikel — **GEREPAREERD**

Geen van de 698 knoppen wees naar `#aanvraag`, en op `/energieadvies` stond **nul** interne link
naar het aanvraagblok. De reviewer meette in Chromium: het formulier begint op **18.886 van 22.270
px** — **22,4 schermen op mobiel**, met circa 2.590 woorden ervoor.

En bovenaan die pagina stond nog `<a href="/contact">Vraag een energiescan aan</a>`: de bestemming
van alle 698 nieuwe knoppen beloofde zelf nog het product dat volgens mijn eigen commit niet
bestaat. Mijn claim *"0 resterende energiescan-beloftes"* gold alleen voor de 698 knoppen; de
belofte was **verplaatst naar de landingspagina**.

**Gerepareerd.** Alle **698** knoppen dragen `#aanvraag`, de hero-CTA van `/energieadvies` springt
naar het eigen formulier, en poort 13 faalt nu wanneer een bestemmingspagina een aanvraagblok heeft
zonder een link ernaartoe.

> **Wat ik bewust heb laten staan:** de twaalf overige voorkomens van "energiescan" op die pagina.
> De sectiekop *"Energiescan, netcongestieanalyse of businesscase: drie verschillende vragen"* en de
> FAQ *"Wat is het verschil tussen een energiescan en een businesscase?"* **leggen uit** wat een
> scan is. Dat is het onderwerp van de pagina; weghalen maakt hem slechter. Misleidend was het
> **CTA-label**, en dat is weg.

## BL-G · Een verzonnen project haalde alle poorten — **GEREPAREERD**

`audit.mjs` las `projGeo` **en** `projecten` al beide in en vergeleek ze nooit. `projecten_totaal`
werd door geen enkele poort gelezen. De reviewer voegde een verzonnen Arnhems project toe onder de
gemeentecode van 's-Hertogenbosch: **exit 0, EINDOORDEEL PASS**, en een pagina met de sectie
*"Opgeleverd in 's-Hertogenbosch — dit is wat hier daadwerkelijk is gerealiseerd"* met een link
naar `/project-arnhem-60`.

**Gerepareerd.** Poort 15 kruist nu beide bronnen in beide richtingen plus de eigen telling. Op de
proef geeft hij drie afzonderlijke bevindingen:

```
· projecten-geo.json draagt project 'project-verzonnen' dat niet in scripts/projecten.json staat
· projecten-geo.json meldt projecten_totaal=16 maar per_gemeente telt 17
· scripts/projecten.json telt 16 projecten en projecten-geo.json 17
```

De twee bronnen klopten al (16 tegen 16, nul verschil) — en dat is precies het moment om de poort te
zetten: hij kost niets zolang hij groen is.

---

## Wat de reviewers vonden en wat ik NIET heb gerepareerd

| bevinding | waarom niet |
|---|---|
| **Geen idempotentiesleutel** op het formulier | **bestaand gat, geen regressie.** `grep -c idempot` geeft **0** in `contact.html` én **0** in mijn formulier. Het hoort op de requirementslijst voor fase 1, niet in een reparatie die zich voordoet als behoud van de bestaande situatie |
| Poort 7 meldt **200 relatieve links** op wortelpagina's | stond er vóór deze fase en is een `[advies]`, geen fout: ze lossen op die pagina's correct op |
| `b3_opp_dak_plat` wijkt af van de LoD2.2-geometrie | **elders** — de vastgoedketen zit niet in deze repo. Staat in het API-register als gemeten val |

## Wat de reviewers als sterkste punt noemden

Dat de poorten de eigen fouten vonden: poort 7 betrapte mijn dode link naar `/undefined`, poort 13
viel om op `/energieadvies` zonder formulier, en poort 15 viel om op het verzonnen project zodra de
kruiscontrole erin zat. Het harnas werkt tegen zijn eigen auteur, en dat was de bedoeling.

## Meetstand na reparatie

| toets | uitkomst |
|---|---|
| Keten | **KETEN VOLLEDIG GEDRAAID** |
| SEO-poorten | **PASS — 18 poorten, alle verplicht** |
| Poort 17 | **10** samengestelde claims getoetst (was 4) |
| Poort 15 | 16 projecten, **gekruist met projecten-geo.json** |
| Eenheidstests | **28/28** (was 20) |
| Bestaande API-suite | **24/24** |
| Vijandige QA | 21 scenario's, zie het eindrapport |
| CTA's met `#aanvraag` | **698 van 698** |
| Resterende "energiescan"-CTA's | **0** |
