# Review 19 · CRM-integratie

Onafhankelijke review, ronde 3. Gebied: `api/adapters/crm.js`, `api/rapport/leadmapping.js`,
`api/rapport/wachtrij.js` en de leadketen daarachter.

Gemeten op 3 december 2026. Werkboom `/Users/mounirvanbinsbergen/projects/vibe-wt-fase0`,
HEAD `c513122`, werkboom schoon op één bestand na (`docs/strategisch-dossier/requirements.mjs`,
niet door mij gewijzigd). `CRM_MODUS` is in deze sessie NOOIT gezet; alle live-paden zijn gemeten
met een geïnjecteerde `verstuur`-functie die het ANTWOORD nabootst, zodat er geen netwerkverkeer
is geweest. Nul echte records, nul e-mails, nul externe aanroepen. De proefscripts stonden in een
eigen `mktemp -d`-map, niet in de repo.

---

## Wat ik heb gemeten

### 0 · oriëntatie

```
$ git log --oneline -3
c513122 V8 weerlegd: de apex weigert geen echte browsers — de meting was stuk
c32e50b Mutatieacceptatie 43/43 — kritiek 100 %, en het eindrapport draagt de uitslag
3765720 De bundel die niet was geregistreerd, en een toets die een script importeerde

$ git status --short
 M docs/strategisch-dossier/requirements.mjs

$ node --version
v24.14.1
```

### 1 · de toetsen van mijn eigen gebied

```
$ node --test api/test/wachtrij-herkansing.test.mjs api/test/lead-assen.test.mjs
...
▶ de assen reizen mee naar het CRM
  ✔ het CRM-verzoek draagt alle zes assen met hun uitleg (0.187667ms)
  ✔ de herkomstklasse staat NIET twee keer in het verzoek (0.111709ms)
  ✔ de honeypot blijft leeg en het e-mailadres gaat niet in de assen (0.07725ms)
✔ de assen reizen mee naar het CRM (0.433292ms)
▶ de herkansingsklok in een EENMALIG proces
  ✔ het proces blijft leven tot de herkansing is afgegaan (526.508917ms)
  ✔ MET unref sterft hetzelfde proces — de mutatieproef (20.731917ms)
  ✔ de bron draagt GEEN unref op de herkansingsklok (0.32975ms)
▶ stop() ruimt wachtende herkansingen op
  ✔ een wachtende herkansing is te tellen en te stoppen (0.926084ms)
ℹ tests 21
ℹ suites 6
ℹ pass 21
ℹ fail 0
ℹ duration_ms 582.213958
```

De volledige suite (`node scripts/toets.mjs`) en de mutatieproef heb ik met opzet NIET gedraaid.

### A · `beoordeelAntwoord()` — de succesbepaling onder druk

```
{"geval":"200 + {ok:true} ZONDER leadId","uit":{"ok":false,"waarom":"de leadroute gaf geen leadId; de lead is niet duurzaam opgeslagen"}}
{"geval":"200 + {ok:false, leadId:\"L1\"}","uit":{"ok":false,"waarom":"de leadroute antwoordde met ok !== true"}}
{"geval":"200 + {ok:true, leadId:\"\"}","uit":{"ok":false,"waarom":"de leadroute gaf geen leadId; de lead is niet duurzaam opgeslagen"}}
{"geval":"200 + {ok:true, leadId:0}","uit":{"ok":false,"waarom":"de leadroute gaf geen leadId; de lead is niet duurzaam opgeslagen"}}
{"geval":"200 + {ok:true, leadId:[]}  <-- leeg array","uit":{"ok":true,"leadId":""}}
{"geval":"200 + {ok:true, leadId:{}}  <-- object","uit":{"ok":true,"leadId":"[object Object]"}}
{"geval":"200 + {ok:true, leadId:true}","uit":{"ok":true,"leadId":"true"}}
{"geval":"200 + {ok:\"true\", leadId:\"L\"}","uit":{"ok":false,"waarom":"de leadroute antwoordde met ok !== true"}}
{"geval":"500 + {ok:true, leadId:\"L\"}","uit":{"ok":false,"waarom":"de leadroute gaf geen 2xx"}}
{"geval":"200 + null body","uit":{"ok":false,"waarom":"de leadroute gaf geen leesbaar antwoord"}}
```

### B · de standaardwaarde van `CRM_MODUS` — valt de modus DICHT?

```
{"CRM_MODUS":"(niet gezet)","modus":"test"}
{"CRM_MODUS":"","modus":"test"}
{"CRM_MODUS":"LIVE","modus":"test"}
{"CRM_MODUS":"Live","modus":"test"}
{"CRM_MODUS":"live-echt","modus":"test"}
{"CRM_MODUS":" live","modus":"test"}
{"CRM_MODUS":"live ","modus":"test"}
{"CRM_MODUS":"production","modus":"test"}
{"CRM_MODUS":"1","modus":"test"}
{"CRM_MODUS":"true","modus":"test"}
{"CRM_MODUS":"test","modus":"test"}
CRM_MODUS na de proef = undefined
```

### C · dezelfde aanvraag twee keer

```
{"modus":"test",
 "r1":{"ok":true,"leadId":"test-1","adapter":"test","id":"test-1"},
 "r2":{"ok":true,"leadId":"test-2","adapter":"test","id":"test-2"},
 "aantal_geregistreerd":2,
 "idem1":"lead-b6e7f2c5381b4e6f44750eb0",
 "idem2":"lead-b6e7f2c5381b4e6f44750eb0",
 "idem_gelijk":true}
```

### D · de fasen

```
{"sprong_0_naar_2":{"ok":false,"waarom":"overgang van RAPPORTAGE_AANGEVRAAGD naar RAPPORTAGE_GELEVERD is niet toegestaan"}}
{"een_stap":{"ok":true,"van":"RAPPORTAGE_AANGEVRAAGD","naar":"RAPPORTAGE_GEGENEREERD"}}
{"van_1_terug_naar_0":{"ok":true,"van":"RAPPORTAGE_GEGENEREERD","naar":"RAPPORTAGE_AANGEVRAAGD"}}
{"onbekend_rapport_id":{"ok":true,"van":"RAPPORTAGE_AANGEVRAAGD","naar":"RAPPORTAGE_GEGENEREERD"},"status_nu":"RAPPORTAGE_GEGENEREERD"}
{"onzin_status":{"ok":false,"waarom":"overgang van RAPPORTAGE_AANGEVRAAGD naar GEWONNEN_ZOMAAR is niet toegestaan"}}
```

### E · status na een MISLUKTE live-registratie (verzendweg geïnjecteerd, geen netwerk)

```
{"registratie":{"ok":false,"waarom":"de leadroute gaf geen leadId; de lead is niet duurzaam opgeslagen","adapter":"live"},"status_direct_na":null}
{"zetStatus_op_niet_bestaande_lead":{"ok":true,"van":"RAPPORTAGE_AANGEVRAAGD","naar":"RAPPORTAGE_GEGENEREERD"},"status_nu":"RAPPORTAGE_GEGENEREERD"}
{"geregistreerd_bevat_de_mislukking":1,"uitkomst":{"ok":false,"waarom":"de leadroute gaf geen leadId; de lead is niet duurzaam opgeslagen"}}
```

### F · de naad die de privacytoets aanwijst

```
{"sleutels":["modus","geregistreerd","leeg","registreer","zetStatus","status"],"heeft_vergeet":"undefined"}
```

### G/H · de zes assen: lead → CRM-verzoek

```
{"assen_in_lead":["commerciele_relevantie","datakwaliteit","financiele_haalbaarheid","klantintentie","technische_haalbaarheid","urgentie"],"aantal":6}
{"assen_in_verzoek":["commerciele_relevantie","datakwaliteit","financiele_haalbaarheid","klantintentie","technische_haalbaarheid","urgentie"],"aantal":6}
{"as":"klantintentie","heeft_waarde":true,"heeft_uitleg":true,"waarde_type":"string","sleutels":["waarde","uitleg"]}
{"as":"datakwaliteit","heeft_waarde":true,"heeft_uitleg":true,"waarde_type":"string","sleutels":["waarde","uitleg"]}
{"as":"commerciele_relevantie","heeft_waarde":true,"heeft_uitleg":true,"waarde_type":"object","sleutels":["waarde","uitleg"]}
{"as":"technische_haalbaarheid","heeft_waarde":true,"heeft_uitleg":true,"waarde_type":"object","sleutels":["waarde","uitleg"]}
{"as":"financiele_haalbaarheid","heeft_waarde":true,"heeft_uitleg":true,"waarde_type":"object","sleutels":["waarde","uitleg"]}
{"as":"urgentie","heeft_waarde":true,"heeft_uitleg":true,"waarde_type":"object","sleutels":["waarde","uitleg"]}
```

### I/J/K · wat het CRM-verzoek WEL en NIET draagt

```
{"herkomst_sleutels":["naam","email","telefoon","organisatie","vastgoedtype","rapportagetype","aanvragersrol","doelstelling","herkomst_url","campagne","rapportnummer","adres","gemeente","provincie","bag_pand","bouwjaar","gebruiksdoel","oppervlakte","netbeheerder","dakoppervlak","opbrengstindicatie","matchkwaliteit","correlatie"],"aantal":23}
{"velden_in_lead":23}
{"metadata_sleutels":["form_id","propositie","herkomst_route","elapsed_ms","company","rapport_id","rapportnummer","signalen","assen","herkomst"],"top":["lead_type","site","page_url","referrer","naam","email","telefoon","metadata"]}
{"heeft_businesscase":false,"heeft_offerte":false,"heeft_toegewezen_aan":false,"heeft_vervolgacties":false,
 "heeft_status":false,"heeft_organisatie":false,"heeft_vastgoedtype":false,"heeft_adres":false,
 "heeft_herkomst_url_waarde":false,"heeft_campagne_waarde":false}
{"velden_met_waarde_die_het_verzoek_NIET_draagt":["organisatie","vastgoedtype","aanvragersrol","doelstelling","herkomst_url","campagne","adres","gemeente","provincie","bag_pand","bouwjaar","gebruiksdoel","oppervlakte","netbeheerder","dakoppervlak","opbrengstindicatie","matchkwaliteit","correlatie"]}
```

### M/N · de wachtrij: grenzen

```
--- M. rijlengte ---
{"uitkomsten":[{"ok":true,"positie":1},{"ok":true,"positie":2},{"ok":true,"positie":3},
 {"ok":false,"reden":"wachtrij vol","retryNa":15},{"ok":false,"reden":"wachtrij vol","retryNa":15},
 {"ok":false,"reden":"wachtrij vol","retryNa":15}],"diepte":3,"toestand":{"diepte":3,"afgewezen":3}}
--- N. gelijktijdigheid ---
{"piek_gelijktijdig":2,"grens":2,"geslaagd":20}
```

### P · `stop()` tijdens een wachtende herkansing

```
{"voor_stop":{"herkansingen_in_de_wacht":1,"diepte":0},"stop":{"gestopt":1}}
{"uitzonderingen":[{"taak":null,"fout":"1 herkansing(en) afgebroken doordat de wachtrij is gestopt","tijd":"2026-12-03T15:06:05.499Z","pogingen":null}]}
{"herkans_poging":{"ok":false,"reden":"niet in de uitzonderingenwachtrij"}}
{"taak_nog_ergens_in_het_geheugen":false}
```

### Q · de uitzonderingenlijst boven 200

```
{"mislukt":205,"uitzonderingen":200,"eerste_in_de_lijst":"U005",
 "U000_nog_aanwezig":false,"herkans_U000":{"ok":false,"reden":"niet in de uitzonderingenwachtrij"}}
```

### R/S · tijdslimiet en een synchrone worp

```
{"toestand":{"mislukt":1,"uitzonderingen":1},"fout":"tijdslimiet van 120 ms overschreden"}
{"bied":{"ok":true,"positie":1},"toestand":{"mislukt":1,"uitzonderingen":1},"fout":"synchroon stuk"}
```

### T · `herkansUitzondering()` op een VOLLE rij

```
{"in_uitzonderingen":["RAP-WEG"]}
{"diepte":2,"grens":2}
{"herkans_uitkomst":{"ok":false,"reden":"wachtrij vol","retryNa":10},
 "nog_in_uitzonderingen":false,
 "in_de_rij":false,
 "nog_ergens_vindbaar":false,
 "statistiek":{"mislukt":1,"afgewezen":1,"uitzonderingen":0}}
```

### U(probe5) · een herkansing omzeilt de rijlengtegrens

```
{"na_x1":{"diepte":0,"actief":1}}
{"x2":{"ok":true,"positie":1},"x3":{"ok":true,"positie":2},"x4_moet_afgewezen":{"ok":false,"reden":"wachtrij vol","retryNa":10}}
{"voor_de_herkansing":{"diepte":2,"grens":2}}
{"na_de_herkansing":{"diepte":3,"grens":2,"overschreden":true,"rij":["faal","x2","x3"]}}
```

### Y · een MISLUKTE registratie langs de poorten die "lead vastgelegd" meten

De poortuitdrukkingen zijn letterlijk overgenomen uit `scripts/start.mjs:658`,
`scripts/browsertest-aanvraagreis.mjs:341-344`, `scripts/browsertest-paginareis.mjs:395-397` en
`scripts/dev-server.mjs:107`, en toegepast op de projectie die
`/api/intern/rapportage/testadapters` teruggeeft.

```
{
 "geval": "HTTP 200 + {ok:true} zonder leadId",
 "registratie_uitkomst": {"ok": false, "waarom": "de leadroute gaf geen leadId; de lead is niet duurzaam opgeslagen", "adapter": "live"},
 "start.mjs: N lead(s) vastgelegd": 1,
 "dev-server /toestand geregistreerd": 1,
 "aanvraagreis: de CRM-adapter legde een lead vast met herkomst per veld": true,
 "paginareis: de lead hoort bij DEZE reis": true,
 "paginareis: de herkomst staat in de lead": true,
 "werd uitkomst.ok ooit gelezen door een poort": false,
 "status_in_de_adapter": null
}
{
 "geval": "HTTP 200 + {ok:false, leadId}",
 "registratie_uitkomst": {"ok": false, "waarom": "de leadroute antwoordde met ok !== true", "adapter": "live"},
 "start.mjs: N lead(s) vastgelegd": 1,
 "dev-server /toestand geregistreerd": 1,
 "aanvraagreis: de CRM-adapter legde een lead vast met herkomst per veld": true,
 "paginareis: de lead hoort bij DEZE reis": true,
 "paginareis: de herkomst staat in de lead": true,
 "werd uitkomst.ok ooit gelezen door een poort": false,
 "status_in_de_adapter": null
}
```

### U/V/W/X · de commerciële status in de productieweg

```
--- U. RAPPORTAGE_VERSTREKKING: de ENIGE actie die fase 1 en 2 in het CRM zet ---
{"geleverd":"GEZET (normale productieweg: maakEnBewaar zette hem na een geslaagde mail)",
 "staat":"geblokkeerd",
 "waarom":"de rapportage is op 2026-12-03T10:00:00.000Z al geleverd door api/rapport/index.js · maakEnBewaar(); een tweede levering is dezelfde mail twee keer"}
{"geleverd":"null","staat":"open","waarom":null}

--- V. voerUit met ALLEEN mail (adapters.crm = undefined) op een actie MET crmstatussen ---
{"ok":false,"waarom":"RAPPORTAGE_VERSTREKKING is niet uitgevoerd, want deze adapters zijn niet meegegeven: crm. Er is niets uitgegaan, dus de actie staat nog open.","crm":null}

--- W. voerUit MET crm, lead NOOIT geregistreerd ---
{"ok":true,
 "crm_stappen":[{"naar":"RAPPORTAGE_GEGENEREERD","ok":true,"waarom":null,"van":"RAPPORTAGE_AANGEVRAAGD"},
                {"naar":"RAPPORTAGE_GELEVERD","ok":true,"waarom":null,"van":"RAPPORTAGE_GEGENEREERD"}],
 "aantal_geregistreerde_leads":0,"status_nu":"RAPPORTAGE_GELEVERD"}

--- X. de volgende schakels vanaf fase 0 ---
{"fasen":["RAPPORTAGE_AANGEVRAAGD","RAPPORTAGE_GEGENEREERD","RAPPORTAGE_GELEVERD","ADVIES_AANGEVRAAGD","TECHNISCHE_VERDIEPING","GEKWALIFICEERDE_LEAD","OFFERTE","GEWONNEN"],
 "vanaf_fase0_naar_ADVIES_AANGEVRAAGD":{"ok":false,"waarom":"overgang van RAPPORTAGE_AANGEVRAAGD naar ADVIES_AANGEVRAAGD is niet toegestaan"},
 "vanaf_fase0_naar_TECHNISCHE_VERDIEPING":{"ok":false,"waarom":"overgang van RAPPORTAGE_AANGEVRAAGD naar TECHNISCHE_VERDIEPING is niet toegestaan"},
 "vanaf_fase0_naar_GEKWALIFICEERDE_LEAD":{"ok":false,"waarom":"overgang van RAPPORTAGE_AANGEVRAAGD naar GEKWALIFICEERDE_LEAD is niet toegestaan"}}
```

### Z · statische controles

```
$ grep -rn "herstelOnderbroken" --include="*.js" --include="*.mjs" .   (zonder node_modules)
scripts/sync/scheduler/opslag.mjs:458: *      `wachtrij.js::herstelOnderbroken()` voor rapportages.
api/rapport/wachtrij.js:28:      deze fase; `herstelOnderbroken()` zet ze bij het opstarten op MISLUKT,

$ grep -rn "herkansUitzondering" --include="*.js" --include="*.mjs" .
api/rapport/wachtrij.js:150:  herkansUitzondering(rapportId) {

$ grep -n "id: 'CRM" docs/strategisch-dossier/requirements.mjs
(leeg)

$ grep -rn "CRM-02\|CRM-03\|CRM-04" --include="*.mjs" --include="*.js" --include="*.md" .
docs/autonoom/backlog.mjs:139:    req: ['CRM-01', 'CRM-02', 'CRM-03'], afh: ['ACQ-02'],
api/rapport/leadmapping.js:4,13,101

$ grep -rn "verwerkOpnieuw" ...
api/rapport/index.js:336   (definitie)
api/rapport/beheer.js:236  (de enige aanroeper, route POST /herkans)
api/test/beheer-naad.test.mjs:62  (alleen de AANWEZIGHEID van het veld)
```

---

## Bevindingen

### B-01 · KRITIEK · `api/adapters/crm.js:148` + `scripts/start.mjs:658`, `scripts/browsertest-aanvraagreis.mjs:341-344`, `scripts/browsertest-paginareis.mjs:395-397`, `scripts/dev-server.mjs:107` — een mislukte registratie telt overal als een vastgelegde lead · GECONFIRMEERD

`beoordeelAntwoord()` doet zijn werk goed: HTTP 200 zonder `leadId` en `ok:false` geven beide
`{ok:false}` met een reden (meting A). Daarna gaat het mis. In `registreer()` staat de push naar
`geregistreerd` VÓÓR de ok-controle:

```js
const uit = await versturen(verzoek, idem);
geregistreerd.push({ lead, verzoek, idempotentie: idem, uitkomst: uit, tijd: ... });
if (uit.ok) statussen.set(lead.rapport_id, LEADSTATUS[0]);
```

Een registratie die aantoonbaar NIET is opgeslagen, krijgt dus een regel in `geregistreerd`
(meting E: `geregistreerd_bevat_de_mislukking: 1`). En alle vier de plekken die "er is een lead
vastgelegd" meten, tellen REGELS en lezen `uitkomst.ok` nergens (meting Y).

**Faalscenario.** Het dashboard op `dashboard.vibeenergy.nl` gaat live; `CRM_MODUS=live` wordt
gezet. De leadroute antwoordt HTTP 200 met `{ok:true}` maar zonder `leadId` — precies de storing
die de koptekst van `crm.js` als historische oorzaak noemt. Gemeten uitkomst: `start.mjs` meldt
stap 17 "CRM-testintegratie" met "N lead(s) vastgelegd", de aanvraagreis meldt groen "de
CRM-adapter legde een lead vast met herkomst per veld", de paginareis meldt groen "de lead hoort
bij DEZE reis" en "de herkomst staat in de lead". Vier groene poorten, nul leads in het CRM. Dit
is dezelfde fout die `crm.js:17-27` als hersteld beschrijft, één laag verder naar buiten geschoven:
de SUCCESBEPALING is goed, de SUCCESTELLING niet.

### B-02 · KRITIEK · `api/adapters/crm.js:157-164` + `api/rapport/opvolging.js:903-920` — de commerciële status beweegt voor een lead die niet bestaat · GECONFIRMEERD

`zetStatus()` leest de huidige fase met `statussen.get(rapport_id) || LEADSTATUS[0]`. Een onbekend
`rapport_id` krijgt daardoor stilzwijgend fase 0 toegekend en de overgang slaagt (meting D:
`onbekend_rapport_id → ok:true`). Combineer dat met B-01: bij een mislukte live-registratie wordt
`statussen` niet gezet (meting E: `status_direct_na: null`), waarna `zetStatus` alsnog `ok:true`
geeft.

**Faalscenario.** Gemeten in W: `voerUit('RAPPORTAGE_VERSTREKKING')` met een CRM-adapter waarin
NUL leads zijn geregistreerd, geeft `ok:true` met twee geslaagde CRM-stappen
(`RAPPORTAGE_AANGEVRAAGD → RAPPORTAGE_GEGENEREERD → RAPPORTAGE_GELEVERD`), terwijl
`aantal_geregistreerde_leads: 0`. Het beheerscherm toont dan "het CRM staat op RAPPORTAGE_GELEVERD"
voor een lead die nooit is aangemaakt, en het opvolgingsgrootboek legt die onwaarheid vast met
tijd en naam. `zetStatus` hoort te weigeren met een reden zodra er voor dit `rapport_id` geen
geslaagde registratie bestaat.

### B-03 · HOOG · `api/rapport/opvolging.js:429` + `:443-446` en `api/rapport/index.js:120-124` — de commerciële status komt in de productieweg nooit voorbij fase 0 · GECONFIRMEERD

`RAPPORTAGE_VERSTREKKING` is de ENIGE actie die `RAPPORTAGE_GEGENEREERD` en `RAPPORTAGE_GELEVERD`
naar het CRM schrijft. Haar `nietAls` blokkeert haar zodra `ctx.geleverd` is gezet — en
`maakEnBewaar()` zet `geleverd` juist bij elke GESLAAGDE levering (`index.js:121`). Gemeten in U:
met `geleverd` gezet staat de actie op `geblokkeerd`; met `geleverd: null` staat zij open. De
volgende CRM-schrijvende acties vragen `ADVIES_AANGEVRAAGD` (fase 3), `TECHNISCHE_VERDIEPING`
(fase 4) en `GEKWALIFICEERDE_LEAD` (fase 5), en die worden vanaf fase 0 alle drie door de
fasenpoort geweigerd (meting X).

**Faalscenario.** Een bezoeker vraagt een rapportage aan, de mail gaat uit, `geleverd` wordt gezet.
Daarmee is de enige brug van fase 0 naar fase 1 en 2 permanent dicht voor exact die leads die het
goed hebben gedaan. Elke verder opvolgactie die een CRM-status zet, botst daarna op de
fasenpoort en breekt de reeks af (`doeCrm` stopt bij de eerste weigering). Uitkomst: iedere
succesvol geleverde rapportage levert een lead op die eeuwig op `RAPPORTAGE_AANGEVRAAGD` blijft
staan. §50 "Commerciële status" is daarmee aanwezig als mechaniek en onbereikbaar in gebruik. Dat
de keten alleen loopt als de levering MISLUKT, is het omgekeerde van de bedoeling.

### B-04 · HOOG · `api/rapport/wachtrij.js:150-155` — `herkansUitzondering()` verliest de taak bij een volle rij · GECONFIRMEERD

```js
const [u] = this.uitzonderingen.splice(i, 1);
return this.bied({ ...u.taak, poging: 0 });
```

De splice gaat VOOR de aanbieding. Geeft `bied()` daarna `{ok:false, reden:'wachtrij vol'}`, dan
staat de taak in geen van beide lijsten meer.

**Faalscenario.** Gemeten in T: een beheerder biedt `RAP-WEG` opnieuw aan op het moment dat de rij
vol staat. Uitkomst: `herkans_uitkomst: {ok:false, reden:'wachtrij vol'}`,
`nog_in_uitzonderingen: false`, `in_de_rij: false`, `nog_ergens_vindbaar: false`, en
`uitzonderingen` is van 1 naar 0 gegaan. De rapportage is uit de uitzonderingenwachtrij
verdwenen, is niet opnieuw ingepland, en er is geen tweede kans meer: hij staat nergens. De
beheerder ziet een nette 503-achtige melding en de taak is weg. Dit is de "taak zonder spoor" die
de koptekst van het bestand uitdrukkelijk zegt te hebben hersteld.

Verzachtend: `herkansUitzondering()` heeft geen enkele aanroeper (meting Z) — de §47-weg loopt via
`beheer.js:236 → verwerkOpnieuw`, niet hierlangs. De fout is daarmee latent, niet onbereikbaar.

### B-05 · HOOG · `api/rapport/wachtrij.js:184-197` — de docstring belooft dat een afgebroken herkansing herkansbaar blijft; de taak wordt weggegooid · GECONFIRMEERD

De docstring zegt letterlijk: "De taken die nog in de wacht stonden, worden NIET stil weggegooid:
zij komen in de uitzonderingenlijst, zodat een beheerder ze opnieuw kan aanbieden (§47). Stil
verdwijnen is precies de fout die hierboven is hersteld." `stop()` zet echter ÉÉN regel met
`taak: null` neer, ongeacht hoeveel herkansingen er stonden. De taakgegevens zaten alleen in de
closure van de timer en gaan met `clearTimeout()` verloren.

**Faalscenario.** Gemeten in P: één wachtende herkansing, `stop()` geeft `{gestopt:1}`, en
`uitzonderingen` bevat `{"taak":null,"fout":"1 herkansing(en) afgebroken ..."}`.
`herkansUitzondering('RAP-VERDWENEN')` antwoordt `niet in de uitzonderingenwachtrij`, en het
`rapport_id` is niet meer in de rij of de uitzonderingen te vinden. Bij een herstart met drie
wachtende herkansingen staat er dus één regel met het getal 3 en zijn drie rapportages
onherstelbaar kwijt — de aanvrager wacht op een PDF die nooit komt, en niemand kan hem opnieuw
aanbieden. De belofte in de docstring is de omgekeerde van het gedrag.

### B-06 · HOOG · `api/rapport/wachtrij.js:26-29` — `herstelOnderbroken()` bestaat niet · GECONFIRMEERD

Punt 4 van de koptekst: "Bij een herstart is de rij leeg en staan de openstaande rapportages op
IN_BEHANDELING. Dat is een bewuste grens van deze fase; `herstelOnderbroken()` zet ze bij het
opstarten op MISLUKT, zodat niemand eeuwig op een rapportage wacht die nooit komt."

Die functie bestaat nergens. `grep` over de hele repository (meting Z) vindt alleen deze
koptekstregel en een VERWIJZING ernaar in `scripts/sync/scheduler/opslag.mjs:458`, die hem als
bestaand precedent aanhaalt. `api/rapport/opslag.js` heeft geen enkele functie die bij het
opstarten `IN_BEHANDELING` opruimt (alleen `markeerMislukt(id, waarom)` per id, en die heeft geen
opstartaanroeper).

**Faalscenario.** De server wordt herstart terwijl er twee rapportages in behandeling zijn. Beide
blijven voor altijd op `IN_BEHANDELING`. `GET /rapport/:id` geeft tot de vervaldatum
`IN_BEHANDELING` terug, de aanvrager blijft verversen, en op het beheerscherm staan ze niet bij
"mislukt" en dus niet bij de rapportages die een herkansing nodig hebben. Exact de uitkomst die
de koptekst als afgedekt opvoert. Een tweede, kleinere fout: de verwijzing in
`scripts/sync/scheduler/opslag.mjs:458` is daarmee een onjuiste onderbouwing van een andere laag.

### B-07 · HOOG · `api/adapters/crm.js:46-94` tegenover `api/rapport/leadmapping.js:52-97` — achttien verrijkte velden reizen als herkomstklasse ZONDER hun waarde · GECONFIRMEERD

Dit is dezelfde soort fout als de twee die het bestand zelf beschrijft (eerst de signalen, toen de
assen), en hij staat er nog. De lead draagt 23 velden met waarde, herkomst en bron (meting I:
`velden_in_lead: 23`). `metadata.herkomst` stuurt de herkomstklasse van alle 23 mee. Het verzoek
draagt daarentegen maar VIJF waarden: `naam`, `email`, `telefoon` bovenaan, plus
`metadata.propositie` (het rapportagetype) en `metadata.rapportnummer`.

De achttien velden waarvan alleen de herkomst aankomt en niet de waarde (meting K):
`organisatie, vastgoedtype, aanvragersrol, doelstelling, herkomst_url, campagne, adres, gemeente,
provincie, bag_pand, bouwjaar, gebruiksdoel, oppervlakte, netbeheerder, dakoppervlak,
opbrengstindicatie, matchkwaliteit, correlatie`.

**Faalscenario.** `leadmapping.js:67-71` beschrijft de eerdere fout dat `rapportagetype` het
vastgoedtype droeg, en sluit af: "Zonder die drie is er geen attributie: de campagneattributie
moet tot in de CRM-leadmapping komen, en zij kwam tot de API en niet verder." Gemeten: zij komt
nog steeds niet verder. Een verkoper opent de lead in het CRM en ziet
`herkomst: {campagne: "DOOR_GEBRUIKER_VERSTREKT", herkomst_url: "DOOR_GEBRUIKER_VERSTREKT",
adres: "VASTGESTELD_FEIT", ...}` — achttien keer een KLASSE zonder het bijbehorende FEIT. Geen
adres, geen gemeente, geen BAG-pand, geen bouwjaar, geen netbeheerder, geen campagne. Hij moet
voor ieder gesprek terug naar de PDF. De `herkomst`-kaart is daarmee niet alleen incompleet maar
misleidend: zij suggereert dat er achttien verrijkte velden in het CRM staan.

Wat WEL goed is en ik expliciet heb nagerekend: de zes assen komen compleet aan, elk met `waarde`
en `uitleg`, en de herkomstklasse staat niet dubbel (metingen G en H: 6 van 6). De honeypot
`metadata.company` blijft `''`.

### B-08 · MIDDEL · `api/rapport/index.js:336-352` — `verwerkOpnieuw()` maakt een TWEEDE lead en belooft in zijn antwoord het tegendeel · GECONFIRMEERD (statisch; zie "niet kunnen meten")

De functie retourneert `crm: 'geen lead aangemaakt, om dezelfde reden'`. Maar zij roept
`maakEnBewaar()` aan met `contact: null`, en dáárin staat `crm.registreer(lead)` op regel 113 —
VOOR de mail op regel 115. De registratie gebeurt dus wel. Daarna leest regel 116
`aan: contact.email` op `null` en gooit JavaScript onvermijdelijk een TypeError, zodat de
`return` met die tekst nooit wordt bereikt.

**Faalscenario.** Een beheerder klikt "herkansen" op een mislukte rapportage
(`beheer.js:222 POST /herkans`). Gemeten pad: er komt een TWEEDE CRM-lead voor hetzelfde
`rapport_id`, met `naam/email/telefoon` op `null` (want de contactgegevens zijn bij het aanmaken
gewist) en met dezelfde `Idempotency-Key`; vervolgens faalt de aanroep op de mailstap en antwoordt
de route `500 { waarom: "de herkansing mislukte: Cannot read properties of null (reading
'email')" }`. Commercieel is dat een dubbele, lege lead in het CRM naast de echte. De belofte
"geen lead aangemaakt" in de code is onwaar, en geen enkele toets raakt deze functie
(`beheer-naad.test.mjs:62` controleert alleen of het VELD bestaat).

### B-09 · MIDDEL · `api/adapters/crm.js:131-144` — de adapter ontdubbelt zelf niet · GECONFIRMEERD

Gemeten in C: twee keer `registreer()` met dezelfde lead geeft TWEE regels in `geregistreerd`, met
`test-1` en `test-2` als leadId en met een IDENTIEKE idempotentiesleutel. De sleutel wordt
berekend en in live-modus als header meegestuurd (`crm.js:111`), maar lokaal nergens gebruikt om
een tweede registratie te weigeren.

**Faalscenario.** De deduplicatie leunt op twee dingen die niet dekken wat §50 vraagt. (1) De
idempotentiesleutel is `sha256(rapport_id)` — en elk verzoek krijgt een NIEUW `rapport_id`
(`index.js:228`), dus twee aanvragen van dezelfde persoon hebben verschillende sleutels en zijn
voor het CRM twee verschillende leads. (2) De enige echte ontdubbeling is de in-memory
`idempotent`-Map in `index.js:152`, die bij een herstart leeg is en bovendien per proces staat.
Draaien er twee instanties achter een loadbalancer, of wordt er herstart, dan levert dezelfde
aanvraag twee leads. En de testadapter — waarmee ALLE acceptatie is gedaan — bewijst over
deduplicatie niets, want hij vraagt er nooit naar: hij geeft gewoon een volgend nummer uit.

### B-10 · MIDDEL · `api/adapters/crm.js:104-105` — een niet-tekstueel `leadId` komt als onbruikbare identificatie door · GECONFIRMEERD

`if (!body.leadId) ... return { ok: true, leadId: String(body.leadId) }`. Gemeten in A:
`leadId: []` geeft `{ok:true, leadId:""}` — geslaagd MET een leeg id. `leadId: {}` geeft
`"[object Object]"`, `leadId: true` geeft `"true"`.

**Faalscenario.** De leadroute geeft bij een gedeeltelijke storing `{"ok":true,"leadId":[]}` terug
(een lege verzameling in plaats van één id — een gewone vorm bij een batch-achtig antwoord). De
adapter leest dat als SUCCES met een leeg `leadId`, `statussen` wordt gezet, en `index.js:122`
schrijft `crm: {ok:true, id:""}` in de opslag. Het beheerscherm toont een geslaagde lead zonder
identificatie, en niemand kan hem in het CRM terugvinden. `rapportketen.test.mjs:474-495` dekt
tien gevallen af maar uitsluitend scalairen (`''`, `null`, `0` indirect); de drie truthy
niet-tekstwaarden ontbreken.

### B-11 · MIDDEL · `api/rapport/wachtrij.js:136` — boven 200 uitzonderingen verdwijnt de oudste taak zonder spoor · GECONFIRMEERD

`if (this.uitzonderingen.length > 200) this.uitzonderingen.shift();`

**Faalscenario.** Gemeten in Q: 205 taken falen, `mislukt: 205`, `uitzonderingen: 200`, de lijst
begint bij `U005` en `U000` is weg; `herkansUitzondering('U000')` antwoordt `niet in de
uitzonderingenwachtrij`. Bij een bronstoring die een uur duurt lopen de eerste honderden
rapportages dus uit de lijst en zijn ze niet meer aan te bieden. Er blijft alleen een teller.
Dezelfde klasse als B-05: de lijst heet een uitzonderingenWACHTRIJ maar is een ringbuffer van
200 zonder overloopbestemming.

### B-12 · LAAG · `api/rapport/wachtrij.js:125` — een herkansing omzeilt de rijlengtegrens · GECONFIRMEERD

`bied()` controleert `this.rij.length >= this.grenzen.rijlengte`; de herkansing doet
`this.rij.unshift(taak)` zonder die controle. Gemeten in probe5: met `rijlengte: 2` is de diepte na
de herkansing 3, terwijl een nieuwe aanbieding op dat moment met "wachtrij vol" werd afgewezen.
De overschrijding is begrensd door het aantal gelijktijdige taken, dus de impact is klein; het
getal in `toestand().diepte` is wel aantoonbaar hoger dan de grens die het beheerscherm ernaast
toont.

### B-13 · LAAG · `api/adapters/crm.js:46` — `elapsed_ms` is een verzonnen waarde · GECONFIRMEERD

`naarVerzoek(lead, { ..., elapsedMs = 4200 })` stuurt standaard 4200 ms mee als de tijd die de
bezoeker op de pagina doorbracht, en `index.js:113` roept `crm.registreer(lead)` ZONDER opties aan,
dus die standaard geldt altijd. De koptekst noemt `elapsed_ms` zelf als de tijdsdrempel van de
route — een botcontrole. Wij voeden die controle met een vast getal dat nergens is gemeten. Dat is
geen veiligheidsgat (de waarde is ruim genoeg), maar het is een veld dat een feit voorstelt en er
geen is.

### B-14 · LAAG · `api/adapters/crm.js` heeft geen `vergeet()` · GECONFIRMEERD (bekende, benoemde naad)

Meting F: de adapter exporteert `modus, geregistreerd, leeg, registreer, zetStatus, status` en geen
`vergeet`. `scripts/qa/privacy/test/keten-privacy.test.mjs:233` benoemt dit expliciet als de naad
en legt vast dat een wisverzoek `ONVOLLEDIG` oplevert omdat `rapport_id → RAPPORTAGE_AANGEVRAAGD`
in de closure achterblijft. Eerlijk gedocumenteerd en met een toets die omvalt zodra de naad wordt
gedicht; ik noteer hem alleen omdat hij in mijn gebied valt en openstaat.

### B-15 · LAAG · traceerbaarheid: `CRM-02`, `CRM-03` en `CRM-04` bestaan niet als requirement · GECONFIRMEERD

`leadmapping.js:4-16` en `:101` onderbouwen het ontwerp met "Requirement CRM-02 vraagt zestien
verrijkingskenmerken", "CRM-03 vraagt dat ELK leadveld zijn herkomstklasse draagt" en "Leadscoring
is CRM-04". Geen van die id's staat in `docs/strategisch-dossier/requirements.mjs`
(`grep -n "id: 'CRM"` geeft niets); zij bestaan alleen als `req`-verwijzing in
`docs/autonoom/backlog.mjs:139`. De eis "zestien verrijkingskenmerken" is daarmee niet tegen een
bestaande requirementtekst te verifiëren. Verwant, ook LAAG: de veldnummering in
`leadmapping.js:53/59/80/86` loopt door elkaar (blok "5–11" en blok "9–12" overlappen op 9, 10 en
11), en `scripts/sync/kostenmodel.mjs:374` citeert voor de modusterugval "api/adapters/crm.js
r100-107", terwijl die terugval op regel 121 staat en r100-107 `beoordeelAntwoord()` is.

### Veilig bevonden, expliciet nagerekend

- **De standaardwaarde van `CRM_MODUS` valt DICHT.** `crm.js:121`:
  `modus || (process.env.CRM_MODUS === 'live' ? 'live' : 'test')`. Elf varianten gemeten
  (niet gezet, leeg, `LIVE`, `Live`, `live-echt`, ` live`, `live `, `production`, `1`, `true`,
  `test`) → alle elf `test` (meting B). Een strikte gelijkheid op exact `'live'`, dus een typefout,
  een lege waarde of een onleesbare variabele leidt NOOIT tot live. `verstuurEcht()` is
  onbereikbaar zonder die exacte waarde of een expliciet `modus: 'live'`-argument, en de enige
  twee productieaanroepers zijn `index.js:141` (geen argument) en `opvolging.js:1184`
  (`modus: 'test'`). Ik heb `CRM_MODUS` niet op `live` gezet en er is geen externe aanroep gedaan.
- **Een lead slaat geen fase over.** `volgendeStatussen()` staat `j <= i + 1` toe; gemeten:
  0 → 2 geweigerd, 0 → 3/4/5 geweigerd (metingen D en X). Terugvallen mag en is gedocumenteerd.
- **De zes assen overleven de projectie.** 6 van 6, elk met `waarde` en `uitleg`, en de
  herkomstklasse niet dubbel (metingen G en H).
- **De wachtrij accepteert niet onbeperkt werk en draait niet onbeperkt veel taken.**
  Gemeten: 3 geaccepteerd / 3 afgewezen op `rijlengte: 3` met een `Retry-After`-schatting;
  piek 2 gelijktijdig op een grens van 2 bij 20 taken (metingen M en N). De tijdslimiet breekt een
  hangende taak af en een SYNCHRONE worp in de werker landt netjes in de uitzonderingen
  (metingen R en S).
- **De herkansingsklok is niet ge-unref'd** en de bijbehorende toets meet dat ook echt terug
  (meting 1).
- **WEERLEGD, een hypothese van mij.** Ik verwachtte dat `doeCrm()` (`opvolging.js:905`) een
  TypeError zou gooien wanneer alleen een mailadapter is gekoppeld, omdat de 501-poort in
  `intern-niveaus.js:776` `mail || crm` toestaat terwijl `adapters` op `:305` alleen gevulde
  adapters bevat. Gemeten in V: `benodigdeAdapters()` (`opvolging.js:872-877`) vangt dit af en
  `voerUit` antwoordt `{ok:false, waarom:"... deze adapters zijn niet meegegeven: crm. Er is niets
  uitgegaan, dus de actie staat nog open."}`. Geen bevinding.

---

## Mijn eigen telling van de twaalf functies van §50

De eisenmatrix (`docs/strategisch-dossier/requirements.mjs:550`, INT-01) beweert: "Van de 12
functies van §50 ontbreken businesscase, offerte en medewerkertoewijzing." **Die bewering is
onjuist, en in twee richtingen.** Alle drie de genoemde functies BESTAAN, met routes en toetsen.
Tegelijk komen ACHT van de twaalf niet tot in het CRM, en dat is wat §50 vraagt ("Maak de
CRM-integratie maximaal gereed. Ondersteun: ...").

| # | functie | bestaat? | bereikt het CRM? | waarop ik dat baseer |
|---|---|---|---|---|
| 1 | Leadcreatie | JA | JA | `crm.js:131` `registreer()`, aangeroepen op `index.js:113`; gemeten in C |
| 2 | Leadidentificatie | JA | JA | `crm.js:104-105` eist een `leadId`; gemeten in A (zie B-10 voor de hiaat) |
| 3 | Deduplicatie | GEDEELTELIJK | GEDEELTELIJK | `Idempotency-Key` op `crm.js:111,133`; `idempotent`-Map op `index.js:152,221-230`. De adapter ontdubbelt zelf niet — gemeten C: 2 leads, 2 leadId's, 1 sleutel. Zie B-09 |
| 4 | Attributie | JA in de lead | **NEE** | `leadmapping.js:76-77` zet `herkomst_url` en `campagne` op de lead; `naarVerzoek()` stuurt alleen hun herkomstKLASSE mee. Gemeten J: `heeft_herkomst_url_waarde: false`, `heeft_campagne_waarde: false`. Zie B-07 |
| 5 | Rapportagekoppeling | JA | JA | `crm.js:64-65` `rapport_id` + `rapportnummer`; gemeten K |
| 6 | Aanvullende klantgegevens | JA | **NEE** | `intern-niveaus.js:417` `POST /niveaus/:id/gegeven`, `leverAan()` in `niveaus.js:235`, actie `UITNODIGING_GEGEVENS`. Niets daarvan staat in het CRM-verzoek (meting J) |
| 7 | Opportunity Intelligence | JA | JA | `crm.js:66-86` de zes assen, `crm.js:66` de signalen; gemeten G en H: 6 van 6 met waarde en uitleg |
| 8 | Commerciële status | JA | **onbereikbaar voorbij fase 0** | `crm.js:157-164` `zetStatus()` + `opvolging.js:429,450,523,551`. Gemeten U en X: de enige brug van fase 0 naar 1/2 is geblokkeerd zodra de rapportage is geleverd. Zie B-03 |
| 9 | Medewerkertoewijzing | **JA — bestaat wél** | NEE | `intern-niveaus.js:454,463` leest `toegewezen_aan` uit het lichaam en geeft het aan `verzet()`; veld op `niveaus.js:142`, gelezen op `:290`; `opvolging.js:1017-1018` zet hem via `INTERNE_LEADTOEWIJZING` op `TOEWIJZING_BESTEMMING` (`opvolging.js:133`). Beperking, eerlijk benoemd op `opvolging.js:75-80`: er is geen medewerkersregister, dus de toewijzing gaat naar één benoemde bestemming uit de configuratie en niet naar een persoon |
| 10 | Vervolgacties | JA | alleen als statusovergang | negen acties in `opvolging.js:416-590`; het taakkanaal schrijft `dossier.vervolgactie` (`:1021-1038`). De taak zelf staat niet in het CRM-verzoek |
| 11 | Businesscase | **JA — bestaat wél** | NEE | `intern-niveaus.js:516` `GET /niveaus/:id/businesscase`, `:561` `POST` om hem vast te leggen, met `eisGeenLek()` en de voorwaarde onder `GESPREK.BUSINESSCASE_GEREED`; rekenlaag `scripts/rapport/businesscase.mjs` (29.753 bytes); toetsen `intern-niveaus.test.mjs:442-470` |
| 12 | Offerte | **JA — bestaat wél** | NEE | `intern-niveaus.js:609` `POST /niveaus/:id/offerte`; `scripts/rapport/offerte/contract.mjs` (`naarOfferteregels`, `nietOpgenomen`) en `scripts/rapport/offerte/adapter.mjs`; `GESPREK.OFFERTE_IN_VOORBEREIDING` en `LEADSTATUS[6] === 'OFFERTE'`; toetsen `intern-niveaus.test.mjs:651-670` |

**Samengevat:** nul van de twaalf functies ontbreken in het PRODUCT. Vier van de twaalf (1, 2, 5, 7)
komen volledig in het CRM aan, één (3) gedeeltelijk, één (8) is aanwezig maar in de productieweg
onbereikbaar, en zes (4, 6, 9, 10, 11, 12) bestaan uitsluitend in de interne dossierlaag en
bereiken de CRM-adapter niet. Het bewijsveld van INT-01 moet op twee punten worden herschreven:
de drie genoemde functies ontbreken niet, en de formulering "maximaal gereed over twaalf functies"
verhult dat tweederde van de twaalf buiten de CRM-projectie staat.

---

## Wat ik niet heb kunnen meten

1. **De echte leadroute op `dashboard.vibeenergy.nl`.** Niet aangeroepen — `CRM_MODUS=live` mocht
   en moest ik niet zetten, en §50 verbiedt live records. Alles over het live-pad is gemeten met
   een geïnjecteerde `verstuur`-functie die het ANTWOORD nabootst. Daarmee is `verstuurEcht()`
   (`crm.js:108-115`) zelf ONGETOETST: de header-opbouw, de `Idempotency-Key`-afhandeling door de
   ontvanger, en of de route de volgorde herkomst → honeypot → tijdsdrempel → snelheidslimiet →
   validatie werkelijk zo aanhoudt als de koptekst beschrijft. Of de echte route op een tweede
   verzoek met dezelfde sleutel ÉÉN lead oplevert, is daarmee niet gemeten — en dat is precies
   waar de deduplicatie van B-09 op leunt.
2. **`verwerkOpnieuw()` end-to-end (B-08).** De functie is niet geëxporteerd en de enige weg
   erheen (`beheer.js POST /herkans`) vraagt een echte rapportagegeneratie via `maakRapport()`,
   die externe bronnen (PDOK/BAG/3DBAG/PVGIS) aanroept. Dat valt buiten wat ik in deze sessie mag
   doen. De bevinding is daarom statisch onderbouwd: de aanroeporde (`index.js:112-113` vóór
   `:115-118`) en de dereferentie van `contact.email` op `null` zijn beide onvoorwaardelijk en
   onbetwistbaar in JavaScript, maar de exacte foutmelding en de dubbele lead heb ik niet lopend
   gezien.
3. **Het gedrag van de browserreizen tegen een echte server.** B-01 is gemeten door de
   poortUITDRUKKINGEN letterlijk uit `start.mjs`, `browsertest-aanvraagreis.mjs`,
   `browsertest-paginareis.mjs` en `dev-server.mjs` over te nemen en op de adapterprojectie toe te
   passen. Ik heb de reizen zelf niet gedraaid: dat vraagt een server plus een browser, en in
   testmodus is `uitkomst.ok` altijd `true`, dus de reis zou het gat per definitie niet laten zien.
4. **De volledige suite en de mutatieproef.** Op instructie niet gedraaid — er werken meer
   reviewers tegelijk in deze werkboom. Ik heb alleen
   `api/test/wachtrij-herkansing.test.mjs` en `api/test/lead-assen.test.mjs` gedraaid (21/21 PASS).
   `api/test/rapportketen.test.mjs`, `opvolging.test.mjs` en `intern-niveaus.test.mjs` heb ik
   GELEZEN maar niet gedraaid; die eerste tuigt een rapportagegeneratie op en is daarmee geen
   losse toets.
5. **Of §50 bedoelt dat businesscase, offerte en toewijzing in het CRM-RECORD moeten staan of
   alleen in het platform.** Dat is een uitlegvraag over de opdrachttekst en geen meting; ik heb
   beide kolommen in de tabel apart gezet zodat de lezer zelf kan beslissen, maar ik heb de vraag
   niet beslist.
6. **Een echte herstart van de server (B-06).** Ik heb geen server gestart. De bevinding rust op
   de afwezigheid van `herstelOnderbroken()` in de hele repository en op de afwezigheid van enige
   opstartaanroeper die `IN_BEHANDELING` opruimt in `api/rapport/opslag.js`; het blijven-hangen zelf
   heb ik niet lopend waargenomen.

---

## Eindoordeel

De CRM-laag is op de twee punten die de code zelf als eerder stukgelopen beschrijft nu aantoonbaar
goed: de succesbepaling weigert HTTP 200 zonder `leadId` en weigert `ok:false`, de zes commerciële
assen komen compleet aan met waarde en uitleg, de modus valt bij elke denkbare rommel in
`CRM_MODUS` DICHT in de testadapter, een lead slaat geen fase over, en de wachtrij respecteert
haar gelijktijdigheids- en lengtegrens. Daarboven zitten echter twee fouten van dezelfde soort als
de herstelde: de succesbepaling is goed maar de succesTELLING niet — vier poorten melden een
vastgelegde lead op grond van het BESTAAN van een regel en lezen `uitkomst.ok` nergens, zodat een
aantoonbaar niet-opgeslagen lead vier keer groen oplevert — en de herkomstkaart komt wél compleet
aan terwijl achttien van de drieëntwintig bijbehorende WAARDEN onderweg verdwijnen, inclusief de
campagneattributie die het bestand er zelf bij naam van beschuldigt niet verder te komen dan de
API. Daarnaast beweegt de commerciële status in de productieweg nooit voorbij fase 0, omdat de
enige brug daarheen juist dichtvalt bij een GESLAAGDE levering, en kan `zetStatus()` een lead
vooruitzetten die nooit is aangemaakt. In de wachtrij belooft de documentatie op twee plekken iets
dat de code niet doet: een afgebroken herkansing is niet opnieuw aan te bieden (de taak wordt
weggegooid, alleen het getal blijft), en de `herstelOnderbroken()` waarmee punt 4 van de koptekst
zijn bewuste grens afdekt, bestaat helemaal niet. De telling van §50 in de eisenmatrix is onjuist:
businesscase, offerte en medewerkertoewijzing ontbreken niet maar bestaan met routes en toetsen,
terwijl acht van de twaalf functies de CRM-adapter niet bereiken.

EINDOORDEEL CRM = BEVINDINGEN (15)
