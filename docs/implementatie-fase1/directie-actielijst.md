# Actielijst directie — wat alleen u kunt doen

Negen handelingen. Zeven kosten samen **minder dan een uur** en nul euro. Twee zijn een besluit.

Ik kan deze niet zelf uitvoeren: ze vragen een account op naam van Vibe Energy, een handtekening,
of een beslissing die niet van mij is. Alles wat ik wél kon voorbereiden, is voorbereid — de
aanvraagteksten staan klaar in `aanvraagmails.md` en zijn **niet verzonden**.

---

## Prioriteit 1 — deze week, samen ~25 minuten

### A1 · EP-Online-sleutel aanvragen

| | |
|---|---|
| **link** | **https://apikey.ep-online.nl/** |
| wat u invult | naam organisatie, type organisatie, e-mailadres, **KvK-nummer** |
| kosten | **€ 0** |
| duur | circa 10 minuten |
| rechten nodig | geen; een bedrijfsmailadres volstaat |
| waar de sleutel heen moet | **de omgevingsconfiguratie van het dashboard op Railway**, als `EP_ONLINE_KEY`. **Niet** in Git, niet in een document, niet in een chatbericht |
| wat het ontsluit | het energielabel **intern**: labelmodule, labelverdeling per complex, labelbenchmark |
| **wat het NIET ontsluit** | het label in een klantrapport. Het registerrecord zegt *"Geen open licentie"* — daarvoor is A2 nodig |

> **Let op bij deze aanvraag.** De werkende host is `apikey.ep-online.nl`. `api.ep-online.nl`
> resolveert niet; dat is de reden dat een eerdere onderzoekslijn concludeerde dat de deur niet
> bestaat.

### A2 · Toestemming EP-Online voor commercieel hergebruik

| | |
|---|---|
| **aan** | `beheer-eponline@rvo.nl` |
| tekst | **klaar in `aanvraagmails.md` §1 — niet verzonden** |
| kosten | **€ 0** |
| duur | 2 minuten verzenden; doorlooptijd onbekend |
| wat het ontsluit | het energielabel **in het klantrapport**. Dat is vandaag de grootste inhoudelijke leemte: de labelsectie van elk rapport zegt nu dat wij het niet mogen tonen |

### A3 · Search Console — leestoegang verlenen

| | |
|---|---|
| **link** | **https://search.google.com/search-console/users** → Instellingen → Gebruikers en machtigingen |
| wat u doet | de ontwikkelomgeving toevoegen met leesrechten, of een OAuth-grant `webmasters.readonly` verlenen |
| kosten | **€ 0** · duur circa 5 minuten |
| wat het ontsluit | indexeringsredenen per URL, ingediende sitemaps, het beveiligingsrapport. Zonder dit zien wij wél dat een pagina niet indexeert, maar niet waarom |

### A4 · GA4 — property delen

| | |
|---|---|
| **link** | **https://analytics.google.com/** → Beheer → Property-toegangsbeheer |
| kosten | **€ 0** · duur circa 5 minuten |
| wat het ontsluit | de vijf conversie-events die sinds fase 0 in `vibe/chrome.js` worden verstuurd, worden rapporteerbaar. **Zij meten nu al; wij zien de uitkomst niet** |

---

## Prioriteit 2 — deze maand

### A5 · Brief Capaciteitskaart

| | |
|---|---|
| **aan** | `centraaldataloket@partnersinenergie.nl`, cc `beterbenuttennet@netbeheernederland.nl` |
| tekst | **klaar in `aanvraagmails.md` §2 — niet verzonden** |
| kosten | **€ 0** |
| wat het ontsluit | de netcongestiemodule van het rapport. Vandaag staat daar: *"wij hebben voor het gebruik ervan in een klantrapport nog geen schriftelijke bevestiging van de rechthebbende"* |
| **niet doen** | niets van de Esri-FeatureServer halen. Het distributieverbod is kanaalgebonden; via dat kanaal is het verboden, via het open dataportaal niet |

### A6 · Besluit Verrijkte BAG utiliteit (TNO)

| | |
|---|---|
| **aan** | `wpm@rvo.nl` (en/of TNO, zie de tekst) |
| tekst | **klaar in `aanvraagmails.md` §3 — niet verzonden** |
| wat het is | 562 MB verrijkte utiliteitsdata, `license_id = licentieonbekend` |
| **het besluit** | wel of niet aanvragen. Tot er een licentie is: niet publiceren, niet in een rapport, **en liever ook niet intern joinen** — een licentieloze databank kan databankenrecht dragen |

### A7 · Besluit SPRILA-campagne

Zie `sprila-herverificatie.md`. In het kort: de deadline van **18 december 2026, 12:00 uur** is
echt, maar het budget voor de twee hoofdcategorieën is **overtekend** (€ 2.263.602 en € 817.810,
peildatum 20 november 2026). De eerlijke campagne richt zich daarom op de ronde die **eind januari
2027** opent, met de 13-wekenregel als urgentie. Een "haal de 18-decemberdeadline"-campagne zou
klanten een budget in sturen dat er niet is.

**Het besluit:** landingspagina nu bouwen voor de januarironde, of 18 december alsnog pakken voor
de smalle groep met installaties die vóór 1 november 2026 zijn uitgevoerd.

---

## Prioriteit 3 — besluiten zonder tijdsdruk, maar ze blokkeren wel

### A8 · Twee juridische toetsen

| toets | de vraag | wat het blokkeert |
|---|---|---|
| **PVGIS** | is een PVGIS-opbrengst een eigen afgeleide of een herpublicatie van EU-data? | een opbrengstgetal in een **offerte**. In het rapport staat het nu als eigen berekening met vijf benoemde stappen, en dat is verdedigbaar |
| **AVG, label per woonadres** | publiceren wij labels alleen geaggregeerd, of ook per pand? | de labelmodule voor woningen. **Advies:** per pand uitsluitend voor niet-woonfuncties (BAG `gebruiksdoel`), geaggregeerd voor de rest |

### A9 · Besluit bestemming onderzoeksdossiers

Beide dossiers staan **lokaal gecommit en niet gepusht**. `MounirVB/vibe-website` is **publiek**
(gemeten met `gh repo view`), en de dossiers bevatten een onopgeloste beveiligingskaart.
Zie `docs/seo-geo-strategy-fase2/registers/privacycontrole-voor-commit.md`.

| optie | wat het vraagt |
|---|---|
| **A (advies)** | een **private** repository voor de onderzoeksdossiers, los van de publieke sitecode |
| **B** | pushen naar de publieke repo **nadat** de DNS- en mailherstelmaatregelen zijn doorgevoerd |

---

## Wat ik bewust NIET heb gedaan

| | |
|---|---|
| geen account aangemaakt namens de directie | een account op naam van Vibe Energy is een handeling van Vibe Energy |
| **geen enkele aanvraagmail verzonden** | de opdracht staat dat uitdrukkelijk niet toe zonder toestemming |
| geen dataset gekocht, geen overeenkomst aangegaan | — |
| geen sleutel in Git, logs of documentatie | er **zijn** nog geen sleutels; zodra ze er zijn horen ze in de omgevingsconfiguratie |
| geen DNS-, SPF-, DKIM- of DMARC-wijziging | zie `uitvoeringsdocument-externe-wijzigingen.md` — voorbereid, niet uitgevoerd |
| geen testlead naar de productie-CRM | zie het acceptatierapport: die test is **niet veilig uitvoerbaar** en de productie-uitrol staat daarom stil |
