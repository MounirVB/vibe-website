"""Marge-analyse bij netverzwaring (3 x 63 A en 3 x 80 A).

Toetst per scenario de ongedekte vraag (kWh/jaar) voor 100/150/232 kWh, met en
zonder 14 koude dagen, bij een nieuwe batterij (SoH 1,0) en aan het einde van de
levensduur (SoH 0,755). Uitvoer: resultaten/marge_3x63_3x80.json, gebruikt door
rapport.py. Draai na simulatie.py:  python3 -I model/marge.py
"""
import json, os, sys
HIER = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HIER)
import simulatie as S

park = S.Park()
uit = {}
i_jan = (S.date(S.JAAR, 1, 13) - S.date(S.JAAR, 1, 1)).days
for skey in [('B', 'realistisch'), ('B', 'hoog'), ('C', 'realistisch'), ('C', 'hoog'), ('D', 'laag'), ('D', 'realistisch')]:
    for koud in (False, True):
        pr = S.bouw_profiel(park, S.SCENARIOS[skey[0]], skey[1], temp=S.koudeblok(park, i_jan, 14) if koud else None)
        fx = pr['cats']['Elektrisch warm water']
        for net in ('3x63', '3x80'):
            pl = S.plim_van(S.NETV['opties'][net]['A'])
            for E in (100, 150, 232):
                for soh in (1.0, 0.755):
                    R = S.sim_bat(pr['load'], E=E, Pb=S.VERMOGEN_BIJ[E], plim=pl, soh=soh, flex=fx)
                    uit[f'{skey[0]}-{skey[1]}|{"koud14" if koud else "basis"}|{net}|{E}|{soh}'] = round(R['uns'], 1)
with open(os.path.join(HIER, '..', 'resultaten', 'marge_3x63_3x80.json'), 'w') as f:
    json.dump(uit, f, indent=1)
print(len(uit), 'combinaties geschreven')
