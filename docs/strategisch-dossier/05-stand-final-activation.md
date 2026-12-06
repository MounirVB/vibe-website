# Stand van de Final Activation Order — ONVOLTOOID

> **STATUS VAN DIT DOCUMENT:** samengesteld uit metingen van 5 en 6 december
> 2026, in de werkboom `vibe-wt-fase0` op tak
> `impl/fase1-rapportengine-20261129`. Elk getal hieronder is in die sessie
> gemeten; wat niet is gemeten staat als NIET GEMETEN.

§37 van de opdracht noemt vier stopvoorwaarden en schrijft bij de vierde voor:
*"Bij een uitvoeringslimiet: sla de voortgang veilig op en markeer de opdracht
als onvoltooid."*

Dat is de reden dat dit document bestaat. De opdracht is **niet** afgerond.

---

## 1. De uitvoeringslimiet

Ronde 2 van de uitvoering is afgebroken door een **accountlimiet** en niet door
de code. Acht parallelle pakketten draaiden 55 minuten en bijna tweeduizend
gereedschapsaanroepen; alle acht vielen om op dezelfde melding:

```
You've hit your weekly limit · resets Dec 10 at 4pm (Europe/Amsterdam)
```

Dat is een harde uitvoeringslimiet in de zin van §37D. Zij is niet met een
andere aanpak te omzeilen: het is geen tijdslimiet per stap en geen
geheugengrens, maar een plafond op het aantal bewerkingen per week.

**Er is niets verloren gegaan.** Zes werkbomen droegen 99 ongecommitte
bestanden. Die staan vastgelegd op hun eigen tak, met een commitboodschap die
uitdrukkelijk zegt dat de toetsen niet zijn gedraaid en dat de tak niet mag
worden samengevoegd voordat dat is gebeurd.

---

## 2. Wat er WEL is afgerond

### Ronde 1 — deel A en B, acht pakketten, nul merge-conflicten

Volle suite na samenvoeging: **7444 toetsen, 7442 geslaagd, 0 gefaald,
2 overgeslagen.**

| pakket | uitkomst |
|---|---|
| attributie | afspraakknoppen met herkomst van **0 van 40 naar 40 van 40** over 30 pagina's, plus 868 door JavaScript gerenderde knoppen op 434 pagina's die §14 niet noemde |
| collectief | de collectieve reis bereikt **niveau 3**; was dood op niveau 2 met `mist: ["dakconstructie"]` — een dakeis op een bedrijventerrein, op een ingang die 352 pagina's bedient |
| sync-a8 | §35 op **13 van 13**, AUT-05 gesloten |
| activeer | vijftien onderdelen van §24 in vier modi, 15 GOED in preflight én droogloop |
| gaten-47 | `BELEGD_BIJ_ANDER_PAKKET` afgeschaft als eindstand — **0 van 303** draagt hem nog |
| a6-rapport | 7 van 17 voorbeelden binnen hun band (was 1), set van 205 naar 187 bladen, bladkeuring van FAIL met 20 FOUT naar PASS met 0 FOUT |
| ingangen-drie | de drie ontbrekende ingangen (klimaat, solar carports, vastgoedportefeuilles) op `eigen_ingang: true`; 12 reizen waarvan 10 tot de offertevoorbereiding |
| infra-config | de bestaande infrastructuur read-only in kaart, met één weerlegging (zie §4) |

### Ronde 2 — vier van de acht pakketten, voor zover gecommit

Volle suite na samenvoeging: **7542 toetsen, 7540 geslaagd, 0 gefaald,
2 overgeslagen** — gemeten na het dichten van vier naden (zie §5).

- `/vastgoedportefeuille` levert nu een **portefeuillescan als document**, met
  een eigen plafond dat zijn weigering een weg wijst. De 8 kB-grens van de
  publieke JSON-route is **niet verhoogd**: twintig panden kosten 2.076 van de
  8.192 bytes en de kantelrand ligt bij 109 panden.
- De schone releasecommit `0219f2c2` heeft een **onafhankelijke tweede
  keuring** gekregen, zoals §4 letterlijk vraagt, en die vond drie dingen.
- De **Search Console-export is echt geworden**; §28 meet zeventien dingen of
  zegt dat het niet gemeten is.

### De gaten van §11

| | voor ronde 1 | nu |
|---|---|---|
| aantoonbaar opgelost | 213 | **229** |
| dubbel met verwijzing | 17 | 18 |
| niet van toepassing | 4 | 4 |
| aantoonbaar extern geblokkeerd | 22 | 22 |
| belegd bij een ander pakket | **47** | **0** |
| zelf uitvoerbaar en open | 0 (onzichtbaar) | **30** |

De laatste twee rijen horen samen gelezen te worden. §11 zegt: *"De status
BELEGD_BIJ_ANDER_PAKKET is geen definitieve eindstatus."* Die 47 waren
doorgeschoven naar pakketten die inmiddels alle elf zijn samengevoegd, dus was
er geen eigenaar meer om naar te verwijzen. Met die categorie afgeschaft werden
39 gaten zichtbaar die zelf uitvoerbaar en open zijn; daarvan zijn er nu 9
gedicht en staan er 30 open.

**Twee releasecriteria zijn daardoor van GEHAALD naar NIET GEHAALD gegaan**, en
geen van beide poorten is gewijzigd. Criterium 3 rekent
`zelf_uitvoerbaar = open − belegd − extern`; met 47 gaten onder BELEGD kwam dat
op nul uit. Alleen de categorie die ervan aftrok is verdwenen.

---

## 3. Wat er NIET is afgerond, en waarom

### Vier pakketten staan ongeverifieerd op een tak

| tak | bestanden | onderwerp |
|---|---|---|
| `crm-email-avg-fa2` | 17 | §20 CRM, §21 e-mail, §22 AVG |
| `flags-dashboard-fa2` | 25 | eigen vlag voor de conversieflow, PROD-06, dashboardafdrukken |
| `sync-mutatie-fa2` | 18 | mutatiedekking van de rekenkern, Authority-integratie, Firefox |
| `seo-data-fa2` | 18 | geo-datalaag, gemeentepagina's, subsidies |

Alle 81 gewijzigde `.js`/`.mjs`-bestanden over deze en de samengevoegde takken
zijn **syntactisch heel** gemeten. De agents zijn dus tussen coherente
bewerkingen afgebroken en niet middenin één.

`crm-email-avg-fa2` is **niet samengevoegd en de merge is afgebroken**, met een
reden: vijf conflicten, waarvan twee in `api/rapport/opvolging.js` en zijn
toets — echte opvolglogica die twee pakketten elk hebben gewijzigd. Dat is geen
tekstuele samenloop maar een inhoudelijke botsing, en zij is niet te beslechten
zonder de commerciële keten te kunnen draaien. §1 verbiedt administratieve
afsluiting van ontbrekende functionaliteit; een integratie claimen die niet is
nagemeten valt daar ook onder.

### Drie requirements zijn zelf uitvoerbaar en niet af

- **RPT-02** — tien van de zeventien voorbeelden staan nog boven hun band: acht
  op VERSNIPPERING (+1 of +2 blad, de inhoud past bij volle bezetting wél) en
  twee appartementen op TE_VEEL_INHOUD met 96 mm en 230 mm. §8 heeft de keuze
  genomen die dit werk mogelijk maakt; het werk zelf ligt op `rapport-fa2`.
- **PROD-06** — §9 heeft de capaciteitskeuze genomen ("conservatief en
  configureerbaar"). `railpack.json` draagt provider `staticfile` en nul
  diensten; drie van de zestien §59-onderdelen zijn daarom niet voorbereid. Het
  werk ligt op `flags-dashboard-fa2`.
- **OPL-04** — het acceptatiecriterium is "alle zelfstandig uitvoerbare taken
  verwijderd", en met 30 open zelf uitvoerbare gaten is dat gemeten onwaar.

### Niet gebouwd: de ZIP van §35

§35 vraagt *"Maak **na functionele afronding** één nieuwe ZIP"*. Die afronding
is er niet, dus is `Vibe-Acquisition-Engine-Final-Activation.zip` niet gemaakt.
Een pakket met die naam zou beweren wat §37 juist verbiedt.

De opleverketen zelf is wel gerepareerd en bruikbaar — zie §5.

---

## 4. Eén externe blokkade minder, één erbij

§19 vraagt uitdrukkelijk: *"Vraag niet opnieuw om toegang wanneer een bestaande
toegestane configuratie beschikbaar is."* Dat heeft twee dingen opgeleverd.

**WEERLEGD — Search Console is geen externe blokkade.** Met de sleutel die al in
de bestaande infrastructuur staat geeft het JWT-token HTTP 200 en
`GET /webmasters/v3/sites` HTTP 200, met property `sc-domain:vibeenergy.nl` en
machtiging `siteFullUser`. Er valt niets aan te vragen. GA4 blijft extern, maar
niet om een sleutel: dezelfde sleutel levert ook daar een token, en
`accountSummaries` geeft 403 omdat `analyticsadmin.googleapis.com` in een
bestaand GCP-project uit staat. Dat is één schakelaar.

**ERBIJ — een Calendly-boeking levert geen lead.** `grep -rl calendly api/`
geeft nul bestanden: geen webhook, geen import. De herkomst die de veertig
afspraakknoppen nu meedragen is daarom terug te vinden **in Calendly** en niet
in de eigen lead. Die laatste stap vraagt een sleutel of een webhook-URL in een
account dat hier niet is.

Dat tweede is nieuw gemeten en stond in geen enkele eerdere lijst. De eigen
keten — langs `/aanvraag` en de nevenroute — sluit wél: lead, businesscase en
offerte dragen alle drie de bron.

---

## 5. Wat de opleverketen zelf bleek te verbergen

§12 noemt vier undefined-waarden in de directiesamenvatting. De oorzaak is
gevonden en gerepareerd, en zij bleek groter dan vier lege cellen.

`perStatus()` geeft **aantallen** en geen lijsten. De generator deed
`(per[s] || []).length` — dus `(53).length`, en dat is `undefined`. Dezelfde
aanname staat in onderdeel 4, waar `for (const id of ids)` over een getal
itereert en **gooit**: dat onderdeel bestond in het opleverpakket uitsluitend
als `ONTBREEKT.md` met de tekst "ids is not iterable". Het volledige overzicht
van 66 requirements per status zat niet in de oplevering.

**En het pakket meldde toch "37 van 37 onderdelen".** De bouwlus schreef bij een
fout een `ONTBREEKT.md` en telde die daarna mee, dus kwam elk onderdeel op
minstens één bestand uit en kon de telling per definitie niet rood worden. Drie
onderdelen droegen niets dan die aanmelding.

Een onderdeel heeft nu drie standen: GEVULD, AANGEMELD (uitsluitend een
aanmelding, met een reden die het onderdeel zelf heeft opgeschreven) en MISLUKT
(de vulfunctie gooide). MISLUKT blokkeert de oplevering, AANGEMELD niet. Na de
reparatie: **35 gevuld, 2 aangemeld met een reden, 0 mislukt.**

De toets die dit had moeten vinden codeerde de fout: hij eiste dat geen
onderdeel op nul uitkomt, *"dan hoort er een ONTBREEKT.md in te staan"* — en
precies die aanmelding maakte de nul onmogelijk.

---

## 6. De eerstvolgende stappen, in deze orde

1. **`crm-email-avg-fa2` met de hand beslechten.** Twee conflicten in
   `api/rapport/opvolging.js`: twee pakketten hebben de volgorde van bezwaren
   in de opvolging gewijzigd. Dit vraagt het draaien van de commerciële keten,
   niet een tekstkeuze.
2. **De drie andere takken verifiëren en samenvoegen**
   (`flags-dashboard-fa2`, `sync-mutatie-fa2`, `seo-data-fa2`). Syntactisch
   heel; de toetsen in hun gebied zijn niet gedraaid.
3. **De 30 open gaten afmaken.** Zij staan met naam, pad, requirement en een
   eigen sonde in de uitvoer van
   `node docs/strategisch-dossier/verantwoording.mjs`.
4. **RPT-02, PROD-06 en OPL-04 sluiten.** Alle drie zelf uitvoerbaar; de eerste
   twee zijn door deel A beslisbaar geworden.
5. **Pas daarna de ZIP van §35.**

---

## 7. Wat een lezer hiervan moet meenemen

De zwaarste bevindingen van deze twee rondes zaten niet in de
functionaliteit maar in de **meetinstrumenten**:

- "37 van 37 onderdelen" was geen meting;
- een releasecriterium stond groen op een administratieve categorie die 47
  gaten van de teller aftrok;
- `keten.mjs` meldde schakel 5 als SLUITEND terwijl de vastgelegde businesscase
  de acquisitiebron in geen van zijn twaalf velden droeg;
- `G6_LEVERING` stond op FAIL terwijl die sleutel in geen enkel script
  voorkomt — een opgeschreven oordeel, geen berekende poort;
- tien keer heeft een vastgepind aantal in een toets de reparatie tegengehouden
  die hij moest bewaken, en één keer vonden twee pakketten dat onafhankelijk
  van elkaar.

Elk van die vijf is door een **meting** boven gekomen en niet door nadenken:
een pakket dat iets meldde, een bouw die een bestand achterliet, een hermeting
die een getal tegensprak.
