#!/usr/bin/env python3
"""
Maakt de STATISCHE printfonts in scripts/rapport/fonts/.

WAAROM DIT BESTAAT. De site gebruikt Space Grotesk als variabel font
(`font-weight: 300 700` in vibe/vibe.css). Chrome kan een variabel font niet
als gewoon font in een PDF insluiten en maakt er een Type 3-font van. Gemeten
op hetzelfde rapport:

    met het variabele webfont   Type3, CIDFontType2, Type0   477 kB
    met statische instanties    CIDFontType2, Type0          236 kB

Type 3 betekent dat de tekst niet doorzoekbaar en niet selecteerbaar is. Voor
een rapportage die een klant moet kunnen doorzoeken, is dat geen detail.

De licentie staat dit toe: Space Grotesk valt onder de SIL Open Font License,
en die staat aanpassing en herdistributie toe. De naamtabel wordt bijgewerkt
(`updateFontNames=True`), zodat de instantie zich niet voordoet als het
origineel.

GEBRUIK (eenmalig; de uitkomst staat in de repository):

    python3 -m venv .venv-font
    .venv-font/bin/pip install "fonttools[woff]" brotli
    .venv-font/bin/python scripts/rapport/maak-printfonts.py

Draai dit opnieuw wanneer assets/fonts/ verandert, en meet daarna met
`node scripts/rapport/cli.mjs --voorbeelden` of de PDF-keuring nog PASS geeft.
"""
import os
import sys

try:
    from fontTools.ttLib import TTFont
    from fontTools.varLib import instancer
except ImportError:
    sys.exit('fontTools ontbreekt. Zie de gebruiksaanwijzing boven in dit bestand.')

BRONNEN = [
    ('latin', 'assets/fonts/space-grotesk-latin.woff2'),
    ('latin-ext', 'assets/fonts/space-grotesk-latin-ext.woff2'),
]
GEWICHTEN = (400, 700)
DOEL = 'scripts/rapport/fonts'


def main() -> int:
    # Zonder dit zet fontTools het huidige tijdstip in de `head`-tabel en geeft
    # elke uitvoering een ander bestand. Dan staat er bij iedere run een diff
    # op vier binaire bestanden die functioneel niets verandert.
    # 2026-11-29, de dag dat deze printketen is gebouwd.
    os.environ.setdefault('SOURCE_DATE_EPOCH', '1796083200')

    os.makedirs(DOEL, exist_ok=True)
    fouten = 0
    for gewicht in GEWICHTEN:
        for deel, bron in BRONNEN:
            if not os.path.exists(bron):
                print(f'OVERGESLAGEN  {bron} bestaat niet')
                fouten += 1
                continue
            f = TTFont(bron)
            if 'fvar' not in f:
                print(f'OVERGESLAGEN  {bron} is al statisch')
                continue
            statisch = instancer.instantiateVariableFont(
                f, {'wght': gewicht}, inplace=False, updateFontNames=True)
            statisch.flavor = 'woff2'
            uit = f'{DOEL}/space-grotesk-{deel}-{gewicht}.woff2'
            statisch.save(uit)

            # Nameten. Een bestand wegschrijven is geen bewijs dat het klopt.
            controle = TTFont(uit)
            variabel = 'fvar' in controle
            klasse = controle['OS/2'].usWeightClass
            goed = not variabel and klasse == gewicht
            if not goed:
                fouten += 1
            print(f'{"OK  " if goed else "FOUT"}  {uit}  '
                  f'{os.path.getsize(uit):>6} bytes  variabel={variabel}  OS/2.weight={klasse}')

    if fouten:
        print(f'\n{fouten} probleem(en). De printketen valt zonder deze bestanden '
              'terug op een systeemfont — niet op het variabele font.')
    return 1 if fouten else 0


if __name__ == '__main__':
    raise SystemExit(main())
