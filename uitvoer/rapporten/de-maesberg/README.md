# De Maesberg — van dieselgenerator naar centrale energieopslag

Energieanalyse en businesscase voor 45 huisjes op De Maesberg. Het gaat om een
centrale batterij met Vibe EMS als volledige vervanging van de dieselgenerator.
Het rapport is een **voorlopig advies**; het is geen definitief technisch ontwerp.

## Opleveringen

| Bestand | Inhoud |
|---|---|
| `rapport/De-Maesberg_Vibe-Energy_rapportage.pdf` | Klantrapportage, 6 bladen, gebaseerd op het verwachte (zuinige) verbruik binnen 3 × 35 A, in de huisstijl van de rapportgenerator (`scripts/rapport`) |
| `rapport/De-Maesberg_Vibe-Energy_rapportage.html` | Dezelfde rapportage als HTML (fonts en logo ingebed) |
| `rapport/De-Maesberg_rekenblad_zuinig-gebruik.pdf` | Rekenblad (2 bladen): lukt het zonder generator als iedereen zuinig blijft? |
| `De-Maesberg_rekenmodel_Vibe-Energy.xlsx` | Excel-rekenmodel met 23 tabbladen en een live kwartiersimulatie van configuratie 1 |
| `resultaten/` | Simulatie-uitvoer (JSON en CSV); het kwartierprofiel is **synthetisch** |

## Pipeline

Draai de stappen vanuit de map `uitvoer/rapporten/de-maesberg`. Elke stap leest de uitvoer van de vorige.

```bash
python3 -I model/simulatie.py   # profielen, simulaties, businesscase → resultaten/
python3 -I model/marge.py       # marge bij 3 × 63 A / 3 × 80 A → resultaten/marge_3x63_3x80.json
python3 -I model/excel.py       # Excel-rekenmodel
python3 -I model/zuinig.py      # scenario A: stresstest, businesscase en grafiekreeksen (nodig voor het rapport)
python3 -I model/rapport.py     # HTML-rapportage
node model/pdf.mjs              # PDF + overloopcontrole per blad (--beelden <map> voor screenshots)
```

Rekenblad *zuinig gebruik* (scenario A, 232 kWh binnen 3 × 35 A, zonder generator):

```bash
python3 -I model/zuinig.py && python3 -I model/zuinig_blad.py
node model/pdf.mjs --naam De-Maesberg_rekenblad_zuinig-gebruik
```

- Opmaak volgt `scripts/rapport/render.mjs` (marges 17/16/22 mm, voet op 10 mm, geen kopregel, Space Grotesk 10,5 pt). Keur de PDF's met de bladkeuring van de generator:
  `node scripts/rapport/keur-bladen.mjs uitvoer/rapporten/de-maesberg/rapport` (moet PASS geven).
- Alle uitgangspunten staan in `model/parameters.json`. Elk uitgangspunt heeft een herkomstlabel: VAST, AANN, VAL of INV.
- De random seed staat vast, dus de uitkomsten zijn reproduceerbaar.
- `simulatie.py` controleert zichzelf. De resultaten staan in `resultaten.json` → `validatie`.

## Wat herberekent automatisch en wat niet

- **In Excel automatisch:** prijzen, kosten, investeringen, discontovoet, de businesscase, de cashflow en de live batterijsimulatie van 232 kWh op het tabblad *Batterijsim 232 kWh*. Daar zijn capaciteit, vermogen, netlimiet en rendement aan te passen.
- **Nieuwe Python-run nodig:** wijzigingen in het verbruiksprofiel (apparaten, scenario's, bewoning, temperatuur), de PV-reeks, de stresstests, de capaciteitsvergelijking en de maatregelenzoektocht.

## Bewonersinventarisatie

De inventarisatie was bij het opstellen niet beschikbaar. Lever haar aan als
`invoer/bewonersinventarisatie.csv`. `simulatie.py` leest dat bestand en
vervangt dan de aangenomen aandelen per scenario. De Excel-tabbladen
*Bewonersinventarisatie* en *Datakwaliteit* zijn ingericht om het bestand te
verwerken.

Dit bestand mag **niet** in de repository. Het bevat persoonsgegevens.
