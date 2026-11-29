# Acceptatie — beveiliging en privacy

**Reviewer:** onafhankelijk · **Perspectief:** beveiliging en privacy · **Datum:** 2026-11-29
**Werkboom:** `/Users/mounirvanbinsbergen/projects/vibe-wt-fase0` · **Branch:** `impl/fase0-20261129`
**HEAD:** `34fe45f` · **Basis:** `origin/main`

Opdracht was deze implementatie te laten falen. Dat is op drie punten gelukt met mutaties die de
auteur niet heeft geplant, en op één punt zonder enige mutatie.

## 0. Basislijn — eerst zelf gemeten, ongewijzigde boom

| commando | uitkomst |
|---|---|
| `npm run seo:bouw` | exit 0 |
| `npm run seo:poort` | `EINDOORDEEL POORT = PASS` (18 poorten) |
| `npm run test:seo` | `pass 20 · fail 0` |
| `npm run seo:vijandig` | `VIJANDIGE QA = PASS (20/20 scenario's vingen hun defect)` |
| `cd api && npm ci && npm test` | `24 PASS, 0 FAIL` |
| `git status --short` na de bouw | leeg — de bouw is reproduceerbaar |

De opgegeven meetwaarden in de commitberichten kloppen. Dat is niet het probleem.

## 1. Wat goed is — vijf regels

1. **Geen XSS-pad gevonden.** Alle sjablooninterpolatie loopt door `esc()`; `prop.kop` en de status
   gaan via `textContent`; `van` en `p` worden nérgens in de DOM geschreven.
2. **De foutmelding lekt niets.** `throw new Error('status ' + r.status)` wordt opgeslokt; de
   bezoeker krijgt een mailbox en een telefoonnummer, geen status, geen stacktrace.
3. **De drempel is echt verlaagd**: twee velden, geen kwartierdata of aansluitwaarde. Dat is
   dataminimalisatie en geen cosmetica.
4. `conversieVoor()` **gooit** bij een onbekende propositie (`conversiepropositie.mjs:103`) in
   plaats van te gokken.
5. **De apex- en DNS-karakterisering houdt stand** onder mijn eigen hermeting (zie §6).

---

## BLOKKEREND-1 · Het nieuwe formulier laat de responscontrole vallen die `contact.html` expliciet "bewust ongewijzigd" noemt

**Bestand en regel:** `scripts/seo/lib/sjabloon.mjs:1161-1170` (gegenereerd in
`energieadvies.html:520-528`), tegenover `contact.html:231-234` en `contact.html:278`.

`contact.html` draagt een letterlijke waarschuwing boven zijn verzendblok:

> *"LET OP — overgenomen uit de vorige versie en bewust ongewijzigd: succes is NIET 'HTTP 200'.
> Alleen een door het platform duurzaam opgeslagen lead telt: `ok === true` én een `leadId`. Zonder
> die controle kan een aanvraag verdwijnen terwijl de bezoeker een bevestiging leest."*

En handhaaft dat op regel 278:

```js
if (!res.r.ok || !res.j || res.j.ok !== true || !res.j.leadId) throw new Error('niet bevestigd');
```

Het nieuwe formulier doet precies wat die tekst verbiedt:

```js
.then(function (r) { if (!r.ok) throw new Error('status ' + r.status); return r.json().catch(…); })
.then(function () {
  form.hidden = true;
  meld('Dank u wel. Uw aanvraag is ontvangen; u hoort binnen twee werkdagen van ons.', 'goed');
```

`r.json()` wordt opgehaald en **weggegooid**. Een HTTP 200 met `{"ok":false}` of zonder `leadId`
levert "Dank u wel. Uw aanvraag is ontvangen" op, waarna het formulier wordt verborgen. De
hergebruiksmatrix claimt *"het nieuwe formulier gebruikt hetzelfde contract"* — het hergebruikt de
**verzoek**vorm en laat de **antwoord**helft vallen, en dat is juist de helft die de bezoeker
beschermt. Privacyrelevant: aan een betrokkene wordt verklaard dat zijn persoonsgegevens zijn
ontvangen terwijl dat niet is vastgesteld.

**Reproductie:**

```
$ grep -n "leadId" contact.html scripts/seo/lib/sjabloon.mjs energieadvies.html
contact.html:233:   lead telt: ok === true én een leadId. Zonder die controle kan een aanvraag
contact.html:278:        if (!res.r.ok || !res.j || res.j.ok !== true || !res.j.leadId) throw new Error('niet bevestigd');
# geen enkele treffer in sjabloon.mjs of energieadvies.html
```

Dezelfde leer staat als groene test in deze repo zelf:

```
$ cd api && npm test
  PASS  Resend-fout -> 502 mail_failed (geen vals succes)
24 PASS, 0 FAIL
```

**Wat er moet gebeuren:** de controle uit `contact.html:278` letterlijk overnemen, en bij een
niet-bevestigde lead het formulier **niet** verbergen zodat de bezoeker opnieuw kan verzenden.

---

## BLOKKEREND-2 · De honeypot is zichtbaar op `/energieadvies`, want de CSS staat alleen in `contact.html`

**Bestand en regel:** `scripts/seo/lib/sjabloon.mjs:1070-1073` (gegenereerd in
`energieadvies.html:428-431`), tegenover `contact.html:35-47`.

Het honeypotveld is gekopieerd, de CSS die het onzichtbaar maakt niet. `.ct-honing` bestaat
uitsluitend in de inline `<style>` van `contact.html`:

```
contact.html:37:  .ct-honing{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
```

`energieadvies.html` heeft **geen** `<style>`-blok en laadt alleen `tokens.css` en `vibe.css`, en
daar staat geen enkele `.ct-*`-regel. Gevolg: op de nieuwe conversiebestemming staat een gewoon,
zichtbaar tekstveld met het zichtbare label **"Laat dit veld leeg"**, binnen een
`aria-hidden="true"`-container met `tabindex="-1"`. Het hele formulier is daar bovendien ongestyled
(`ct-form`, `ct-veld`, `ct-veld--breed`, `ct-status`, `ct-status--fout/goed` bestaan alle niet).

Een bezoeker die dat veld tóch invult vult `metadata.company`. Of het koppelvlak daarop afwijst is
**NIET GEMETEN** — de leadroute staat in een andere repo (`dashboard.vibeenergy.nl`). Maar het
patroon dat `contact.html` vestigde en dat `api/server.js` als groene test draagt
(`PASS  honeypot -> 200 zonder mail`) is: een gevulde honeypot geeft 200 **zonder** verwerking.
In combinatie met BLOKKEREND-1 betekent dat: de aanvraag verdwijnt en de bezoeker leest "Dank u wel".

**Reproductie:**

```
$ grep -c "ct-honing" vibe/vibe.css vibe/tokens.css
vibe/tokens.css:0
vibe/vibe.css:0
$ grep -o "\.ct-[a-z-]*" vibe/vibe.css | sort -u
(geen uitvoer)
$ grep -n "<style" energieadvies.html
(geen uitvoer)
$ grep -o 'class="ct-[^"]*"' energieadvies.html | sort | uniq -c
   1 class="ct-form"
   1 class="ct-honing"
   1 class="ct-status"
   2 class="ct-veld ct-veld--breed"
   6 class="ct-veld"
```

**Wat er moet gebeuren:** de `.ct-*`-regels naar `vibe/vibe.css` verplaatsen (één plek, zoals de
rest van deze fase terecht betoogt) en een poort toevoegen die faalt zodra een gegenereerde pagina
een klasse gebruikt die in geen stylesheet voorkomt. `aria-hidden` van een focusbaar veld halen.

---

## BLOKKEREND-3 · Geen enkele poort dekt het bestand waar de persoonsgegevens langs analytics komen

**Bestand en regel:** `scripts/seo/test/meting-privacy.test.mjs:35-41` (`meetblok()`) tegenover
`scripts/seo/lib/sjabloon.mjs:1168-1170`.

De privacytest leest **alleen** `vibe/chrome.js`, en daarbinnen alleen het deel vanaf de string
`CONVERSIEMETING`. De dataLayer-push die werkelijk naast persoonsgegevens staat — regel 1169 van
`sjabloon.mjs`, in dezelfde scope als `data.naam`, `data.email`, `data.tel`, `data.locatie` en
`data.bericht` — wordt door **geen** test en door **geen** poort gelezen.

**Mijn eigen tegenvoorbeeld (M2), op een tijdelijke kopie:** één regel gewijzigd in `sjabloon.mjs`:

```js
window.dataLayer.push({ event: 'vibe_lead', lead_type: data.lead_type,
  propositie: data.metadata.propositie, herkomst_route: van,
  email: data.email, adres: data.locatie, telefoon: data.tel, volledige_url: location.href });
```

Alle vier poorten blijven groen, en het e-mailadres staat in de gecommitteerde HTML:

```
$ git archive HEAD | tar -x -C $SP   # $SP = tijdelijke kopie
$ # (bovenstaande regel in $SP/scripts/seo/lib/sjabloon.mjs gezet)
$ cd $SP && node scripts/seo/bouw.mjs --offline   ; echo exit=$?
exit=0
$ grep -c "email: data.email" $SP/energieadvies.html
1
$ node --test $SP/scripts/seo/test/*.test.mjs | tail -3
ℹ pass 20
ℹ fail 0
$ cd $SP && node scripts/seo/audit.mjs | tail -1
EINDOORDEEL POORT = PASS
$ cd $SP && git init -q . && git add -A && git commit -qm mut2
$ cd $SP && node scripts/seo/qa-vijandig.mjs | tail -1
VIJANDIGE QA = PASS  (20/20 scenario's vingen hun defect)
```

`requirements-status.md:21` voert `MEAS-03` op als **gereed** met deze zes tests als bewijs. Het
bewijs dekt het bestand niet waar het risico zit.

**Wat er moet gebeuren:** de privacycontrole over de **gegenereerde HTML** laten lopen (alle
`dataLayer.push(...)` in elke publieke pagina), niet over één blok in één bronbestand, en als poort
in `audit.mjs` zetten zodat `seo:poort` hem draagt.

---

## HOOG-4 · De `.value`-test is een stringtest en in één regel te omzeilen

**Bestand en regel:** `scripts/seo/test/meting-privacy.test.mjs:50-60`.

De test eist `[...s.matchAll(/\.value\b/g)].length === 0`. Dat is één van minstens vier manieren om
een veldwaarde te lezen. **Mijn eigen tegenvoorbeeld (M1)**, in de `focusin`-handler van het
meetblok zelf, dus binnen het bereik van de test:

```js
duw('vibe_formulier_start', { formulier: f.getAttribute('id') || 'onbenoemd',
  ingevuld: new FormData(f).get('email'), adres: new FormData(f).get('locatie') });
```

Geen `.value`, geen `location.href`, geen `document.referrer`, de `tel:`/`mailto:`-regels onaangeroerd:

```
$ cd $SP_M1 && node --test scripts/seo/test/*.test.mjs | tail -4
ℹ pass 20
ℹ fail 0
$ cd $SP_M1 && node scripts/seo/audit.mjs | tail -1
EINDOORDEEL POORT = PASS
```

Het e-mailadres en het straatadres van de bezoeker gaan nu bij de eerste veldaanraking naar
`dataLayer`, en elke poort is groen.

**Wat er moet gebeuren:** niet op afwezige strings toetsen maar op **aanwezige**: een allowlist van
toegestane sleutels per event, afgedwongen in `duw()` zelf (`for (k in extra)` → weigeren wat niet
op de lijst staat). Dan is de eigenschap afgedwongen in plaats van beschreven.

---

## HOOG-5 · `van` en `utm_*` gaan ongefilterd mee; de allowlist filtert sleutels, geen waarden

**Bestand en regel:** `vibe/chrome.js:552-564` (`veiligPad`), en `scripts/seo/lib/sjabloon.mjs:1169`
(`herkomst_route: van`, zonder enige filtering).

Het commitbericht stelt het dreigingsmodel zelf vast: *"een querystring kan een adres bevatten dat
iemand uit een mail heeft geplakt"*. De maatregel is een allowlist van vijf **sleutels**
(`van`, `p`, `utm_source`, `utm_medium`, `utm_campaign`). De **waarden** worden niet gevalideerd,
niet begrensd en niet geschoond. Een adres of e-mailadres in `?van=` of `?utm_campaign=` komt dus
precies zo door als de dreiging die het blok zegt te stoppen — en reist via `sessionStorage`
(`vibe_attributie_v1`) als `landingspagina` mee met **elk** later event in de sessie.

**Reproductie** (letterlijk `veiligPad()` uit `vibe/chrome.js`, zelf gedraaid):

```
$ node -e "<veiligPad() uit chrome.js>; …"
pagina  = /energieadvies?van=Dorpsstraat 12, 1234 AB Amsterdam&utm_campaign=jan.jansen@voorbeeld.nl
bestemming bij leeg href = /energieadvies?van=Dorpsstraat 12, 1234 AB Amsterdam&utm_campaign=jan.jansen@voorbeeld.nl
```

`?email=weg@weg.nl` wordt wél gestript. `?van=<volledig adres>` en
`?utm_campaign=<e-mailadres>` niet. Daarbij: `van` gaat **daarnaast** nog ongefilterd als
`herkomst_route` in de `vibe_lead`-push en als `metadata.herkomst_route` naar het CRM.

`van` hoort volgens `conversiepropositie.mjs:117` een **route** te zijn. Niets controleert dat.
Met Consent Mode op `analytics_storage: denied` blokkeert Google de cookie, niet de verzending van
de eventpayload (gedocumenteerd gedrag; hier **NIET GEMETEN** — er is geen browserharnas). De
doorlaat raakt dus vermoedelijk óók bezoekers die analytics hebben geweigerd.

**Wat er moet gebeuren:** `van` valideren tegen het routeregister (`data/seo/routes.json`) en
anders weglaten; `utm_*` begrenzen op lengte en op een tekenklasse zonder `@`, cijferreeksen en
komma's. Dezelfde validatie aan de `herkomst_route`-kant in `sjabloon.mjs`.

---

## HOOG-6 · `npm run test:seo` draait in geen enkele CI-werkstroom

**Bestand:** `.github/workflows/poort.yml`, `.github/workflows/uitgifte.yml`.

De twintig nieuwe tests — inclusief alle zes privacyregressietests en de veertien
`adresmatch`-tests — worden door geen werkstroom aangeroepen:

```
$ grep -n "test:seo\|node --test\|meting-privacy\|adresmatch" .github/workflows/*.yml
GEEN TREFFER in .github/workflows
```

Daarbij: de poort triggert op `pull_request: [main]` en op `push: feat/** fix/** seo/**`. De
implementatiebranch heet `impl/fase0-20261129` en matcht **geen** van die patronen:

```
$ git branch --show-current
impl/fase0-20261129
```

`requirements-status.md:21-22` voert deze tests op als bewijs voor `MEAS-03` en `DATA-06`. Ze zijn
vandaag adviserend, niet afdwingend.

**Wat er moet gebeuren:** `node --test "scripts/seo/test/*.test.mjs"` als stap in `release1` van
`poort.yml`, en `impl/**` aan de pushtrigger toevoegen.

---

## HOOG-7 · `qa-host.mjs` meldt FAIL en geeft exit 0

**Bestand en regel:** `scripts/seo/qa-host.mjs:194-207`.

```
$ node scripts/seo/qa-host.mjs | tail -1
EINDOORDEEL HOST = FAIL (4 bevindingen)
$ node scripts/seo/qa-host.mjs >/dev/null 2>&1; echo "exit=$?"
exit=0
```

Dit is met opzet en de reden staat erbij (externe oorzaak, geen releaseblokkade), met een
`--streng`-vlag voor later. Toch is het de val die in deze codebase al eerder geld heeft gekost:
`uitrolplan.md:79` schrijft *"Test na elke stap: `node scripts/seo/qa-host.mjs`"*, en
`qa-vijandig.mjs` heeft scenario 17 juist om **"een poort wordt op niet-verplicht gezet"** te
betrappen omdat *"de rij FAIL meldt terwijl het eindoordeel PASS is en de exitcode 0"*. Dat
criterium wordt hier door het nieuwe script zelf geschonden, en `--streng` wordt nergens gebruikt.

**Wat er moet gebeuren:** een aparte exitcode (bijv. 2 = externe bevinding) zodat automatisering
onderscheid kan maken, of `--streng` in het uitrolplan verplicht stellen per stap waarop het
herstel wél is doorgevoerd.

---

## HOOG-8 · `?p=<Object.prototype-sleutel>` zet de kop van de conversiepagina op "undefined"

**Bestand en regel:** `scripts/seo/lib/sjabloon.mjs:1095-1112` (gegenereerd in
`energieadvies.html:453-470`).

`PROPOSITIES` is een object**literal**; `PROPOSITIES[propKey]` loopt dus door naar
`Object.prototype`. Het commentaar op regel 1092-1094 claimt: *"Een onbekende of ontbrekende
propositie valt terug op de algemene tekst die al in de HTML staat — nooit op een foutmelding"*.
Dat is onwaar voor elke prototype-sleutel: `prop` is dan **truthy**, en `prop.kop` is `undefined`.

**Reproductie** (de tabel en de lookup letterlijk uit de gegenereerde HTML):

```
$ node -e "<PROPOSITIES + lookup uit energieadvies.html>"
?p=gebiedsadvies    | prop truthy: true  | H2 wordt: "Vraag een energieadvies voor dit gebied aan"
?p=onzin            | prop truthy: false | H2 wordt: "(valt terug op HTML)"
?p=constructor      | prop truthy: true  | H2 wordt: "undefined"
?p=toString         | prop truthy: true  | H2 wordt: "undefined"
?p=__proto__        | prop truthy: true  | H2 wordt: "undefined"
?p=valueOf          | prop truthy: true  | H2 wordt: "undefined"
?p=hasOwnProperty   | prop truthy: true  | H2 wordt: "undefined"
```

`https://www.vibeenergy.nl/energieadvies?p=constructor` geeft dus een H2 "undefined" en een belofte
"undefined U hoort binnen twee werkdagen van ons." op de enige echte conversiebestemming — met een
link die iedereen kan delen. Geen XSS (het gaat via `textContent`), wel een deelbare ontsiering van
de pagina waar 698 knoppen naartoe wijzen. Daarnaast gaat `?p=` ongevalideerd als
`metadata.propositie` naar het CRM en als `propositie` naar GA4.

`conversiepropositie.mjs:102-103` heeft dezelfde lookupvorm maar **gooit** bij een onbekende
sleutel, en `soort` komt daar uit de generator zelf — daar is het niet van buiten bereikbaar.

**Wat er moet gebeuren:** `Object.prototype.hasOwnProperty.call(PROPOSITIES, propKey)` of
`Object.create(null)` als tabel, in beide bestanden.

---

## MIDDEN-9 · Geen idempotentiesleutel, en na een netwerkfout staat de knop weer open

**Bestand en regel:** `scripts/seo/lib/sjabloon.mjs:1130-1177`.

De clientzijde is wél tegen dubbelklik beschermd (`knop.dataset.bezig`, `knop.disabled`) — beter dan
`contact.html`, dat alleen `disabled` zet. Maar er is geen idempotentiesleutel, en in de
`.catch()`-tak worden `bezig` en `disabled` vrijgegeven. Een `fetch` die faalt **nadat** de server
de lead heeft opgeslagen (timeout, afgebroken verbinding, 502 van een proxy vóór het antwoord) laat
de bezoeker opnieuw verzenden en levert twee records met dezelfde persoonsgegevens, die niets
dedupliceert. `contact.html` heeft dat gat ook; het is dus geen nieuwe regressie, maar het blijft
onopgelost op een nieuw formulier.

Twee zaken die het nieuwe formulier **wel** verslechtert:

- bij succes `form.hidden = true` **zonder** `form.reset()` — `contact.html:279` doet `form.reset()`.
  De ingevulde naam, e-mail, telefoon, adres en vrije tekst blijven in de DOM staan en overleven een
  terugnavigatie of bfcache-herstel;
- `elapsed_ms` wordt verzonden maar nergens in deze repo gecontroleerd; of het koppelvlak hem
  gebruikt is **NIET GEMETEN**.

**Wat er moet gebeuren:** een `metadata.idempotentie_sleutel` (`crypto.randomUUID()`, één keer per
formulierinstantie, ongewijzigd bij een herpoging) en `form.reset()` vóór `form.hidden = true`.

---

## MIDDEN-10 · De harde eis is niet afdwingbaar gemaakt waar hij het vaakst wordt geschonden: de GTM-container

**Bestand en regel:** `scripts/seo/lib/sjabloon.mjs:25` (`GTM_ID = 'GTM-KM2V7VQ3'`), `_consent.js:19`.

De meetlaag is zorgvuldig; de container die hem leest staat buiten de repo. Eén Custom HTML-tag of
één Form-trigger met een DOM-variabele op `#ea-email` stuurt het e-mailadres naar GA4, en geen test,
geen poort en geen document in deze fase toetst de containerinhoud. De baseline leunt op
*"GTM filtert zelf op `analytics_storage`"* — dat regelt opslag, niet wat er in de payload staat.
`_consent.js:19` zet de defaults correct op `denied`, en dat is goed.

**Wat er moet gebeuren:** de eis vastleggen als containercontract (geen DOM-variabelen op
formuliervelden, geen Custom HTML op formulierpagina's) en in `toegangen-en-blokkades.md` opnemen
als blokkade naast `MEAS-01`, want zonder GA4-toegang is hij niet te verifiëren.

---

## LAAG — vier punten

| # | bestand en regel | wat |
|---|---|---|
| L-1 | `vibe/chrome.js:558` | `q.push(k + '=' + v)` encodeert de waarde niet. Een `&` in `?van=` vervalst extra sleutels in het gerapporteerde `pagina`-veld. Gemeten in dezelfde node-run als HOOG-5 |
| L-2 | `scripts/seo/test/meting-privacy.test.mjs:43-48` | de testnaam zegt *"de zes verwachte events"*, de lus asserteert **vijf**. `requirements-status.md:21` schrijft "2 events → 6 events"; vijf zijn nieuw, de zesde is de bestaande `vibe_lead` |
| L-3 | `scripts/seo/lib/sjabloon.mjs:1070` | `aria-hidden="true"` om een focusbaar veld. Nu BLOKKEREND-2 het veld zichtbaar laat, is het ook klikbaar en dus focusbaar binnen een `aria-hidden`-subtree |
| L-4 | `scripts/seo/lib/sjabloon.mjs:1085` | `EINDPUNT = (window.VIBE_LEAD && window.VIBE_LEAD.endpoint) \|\| '…'` — een overschrijfbaar verzendadres zonder allowlist. Overgenomen uit `contact.html:237`, dus bestaand; het venster is klein (de closure sluit bij parse) maar de hook heeft geen gebruiker in deze repo |

---

## 6. Hermeting van de apex-, wildcard-, DMARC- en SPF-bevindingen

Alles hieronder is in deze sessie zelf gedraaid, read-only. **Geen DNS gewijzigd.**

```
$ node scripts/seo/qa-host.mjs
  Chrome 131 (echt)    403      Firefox 124   400      Googlebot  301 -> https://www.vibeenergy.nl/
  Chrome 120 (echt)    403      Firefox 130   400      Bingbot    301
  Firefox 135          301      Safari 17     301      www: 200 voor alle 10 clients
EINDOORDEEL HOST = FAIL (4 bevindingen)

$ curl -so /dev/null -w "%{http_code}\n" -A "<echte Chrome 131 UA>" https://vibeenergy.nl/
403
$ curl -so /dev/null -w "%{http_code} %{redirect_url}\n" -A "Googlebot/2.1" https://vibeenergy.nl/
301 https://www.vibeenergy.nl/
$ curl -so /dev/null -w "%{http_code}\n" -A "" https://vibeenergy.nl/
406
$ curl -sSI -A "Googlebot/2.1" https://vibeenergy.nl/ | head -4
HTTP/2 301 · server: nginx · content-type: text/html; charset=iso-8859-1
```

**De karakterisering klopt**, met drie aanvullingen.

**(a) Er is een eenvoudiger verklaring die de baseline niet noemt.** Het is niet "een verouderde
WAF-regel op de legacy nginx-host" als losstaand gegeven — apex en www zijn **twee verschillende
machines**, en de apex is dezelfde machine als de wildcard:

```
$ dig +short vibeenergy.nl A                     -> 213.249.67.37
$ dig +short '*.vibeenergy.nl'                   -> 213.249.67.37
$ dig +short zomaarietsdatnietbestaat123.vibeenergy.nl -> 213.249.67.37
$ dig +short www.vibeenergy.nl                   -> 5x4susef.up.railway.app. / 153.52.255.127
```

De site staat op Railway; de apex wordt beantwoord door de oude shared host van MijnDomein, die óók
de wildcard beantwoordt (`server: nginx`, `charset=iso-8859-1`). **`SEC-07` en `SEC-08` zijn
daarmee één A-record-paar en geen twee losse defecten.** Wie alleen de wildcard weghaalt laat de
apex staan, en omgekeerd. Dat hoort in `uitrolplan.md` als één stap met één verificatie.

**(b) Een vierde statuscode die de tabel in §2 van de baseline niet heeft.** Een leeg
`User-Agent` geeft **406**, niet 301/400/403. Dat versterkt de conclusie ("patroontreffer op de
UA-string", geen versiegrens) en weerlegt die niet.

**(c) `SEC-08` is vandaag minder exploiteerbaar dan het register suggereert, en de echte zorg is een
andere.** Een willekeurige wildcardnaam is niet serveerbaar:

```
$ curl https://zomaarietsdatnietbestaat123.vibeenergy.nl/
curl: (35) tlsv1 unrecognized name          # geen wildcardcertificaat
$ curl http://zomaarietsdatnietbestaat123.vibeenergy.nl/
curl: (52) Empty reply from server
```

De resterende zorg is domeinvertrouwen, niet contentlevering: `aanvragen.vibeenergy.nl` wijst naar
een derde partij (`sites.ludicrous.cloud`, achter Cloudflare, HTTP 404) en `SEC-01` zegt dat de
houder onbekend is. GA4 zet zijn client-id-cookie standaard op het registreerbare domein
(`.vibeenergy.nl`) en in deze repo staat **geen** `cookie_domain`-override:

```
$ grep -rn "cookie_domain\|cookieDomain\|cookie_flags" _consent.js vibe/chrome.js scripts/seo/lib/sjabloon.mjs
(geen uitvoer)
```

Dat betekent dat de meetcookie bij elk verzoek naar elke `*.vibeenergy.nl`-host meegaat, inclusief
de host van een derde. **De live cookie is NIET GEMETEN** — daarvoor is een browser nodig en die
heb ik hier niet; dit is de gedocumenteerde standaard plus de vaststelling dat er geen override is.
`sessionStorage` (`vibe_attributie_v1`) is per origin en lekt niet.

**DMARC en SPF — gemeten, en de karakterisering in `SEC-09` klopt:**

```
$ dig +short TXT _dmarc.vibeenergy.nl
"v=DMARC1; p=none; sp=none; pct=100; adkim=r; aspf=r; rua=mailto:dmarc@reportdmarc.nl; rf=afrf; fo=0; ri=86400"
$ dig +short TXT vibeenergy.nl | grep spf
"v=spf1 a mx include:spf.mijndomeinhosting.nl ~all"
```

Scherper dan het register zegt: `p=none` **én** `sp=none` **én** `fo=0` — er wordt niets
afgedwongen, subdomeinen erven de permissieve stand, en er komen geen forensische rapporten binnen
die een aanval zouden laten zien. Het `a`-mechanisme machtigt `213.249.67.37`, de **shared** host;
met `aspf=r` (relaxed) is elke medebewoner van die host gemachtigd om als `@vibeenergy.nl` te
versturen. Combineer dat met de wildcard en `p=none` en de afzenderidentiteit is niet beschermd.

---

## 7. Wat ik NIET heb gemeten, en waarom

| wat | reden |
|---|---|
| Het gedrag van `POST /api/public/site/lead` (honeypot, `lead_type: 'netcongestie'`, `elapsed_ms`, `ok`/`leadId`) | staat in `dashboard.vibeenergy.nl`, een andere repo. Geen productiedata aangeraakt, geen lead verzonden |
| Of de GA4-payload werkelijk bij Google aankomt bij `analytics_storage: denied` | vereist een browserharnas; dat bestaat hier niet |
| De live `_ga`-cookiescope | idem; alleen vastgesteld dat er geen `cookie_domain`-override in de repo staat |
| De GTM-container `GTM-KM2V7VQ3` | `MEAS-01` — geen GA4/GTM-toegang. Dit is precies waarom MIDDEN-10 een blokkade hoort te zijn |
| Visuele weergave van het ongestylede formulier | geen browser; vastgesteld langs de CSS-kant (BLOKKEREND-2) |

## 8. Eindoordeel

**FAIL voor productie-uitrol.** Drie blokkerende bevindingen, waarvan twee een bezoeker raken die
zijn persoonsgegevens achterlaat: hij kan te horen krijgen dat zijn aanvraag is ontvangen terwijl
dat niet is vastgesteld (BLOKKEREND-1), en hij ziet een stray veld "Laat dit veld leeg" dat zijn
aanvraag mogelijk juist laat afwijzen (BLOKKEREND-2). De derde is een poortdefect: de privacyeis is
beschreven en getest in het ene bestand waar de persoonsgegevens niet langskomen, en niet afgedwongen
in het bestand waar ze dat wel doen (BLOKKEREND-3).

De vier harde eisen uit de opdracht — geen persoonsgegevens, geen volledige adressen, geen
e-mailadressen naar analytics — zijn in de **huidige** code gerespecteerd. Ze zijn niet
**afgedwongen**: twee mutaties van één regel breken ze met alle poorten groen.

PUSHED = NO · DEPLOYED = NO · niets in deze werkboom gewijzigd (`git status --short` leeg,
HEAD onveranderd op `34fe45f`); alle mutaties zijn in tijdelijke kopieën onder de scratchpad gedaan.
