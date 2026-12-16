"""Eén berekening: scenario A ('iedereen zuinig') met 232 kWh binnen 3 x 35 A, zonder generator.

Toetst leveringszekerheid (basisjaar, 14 koude dagen, degradatie, combinatie) voor de
varianten laag/realistisch/hoog, en maakt de businesscase voor A-realistisch.
Uitvoer: resultaten/zuinig_scenario_A.json.  Draai na simulatie.py: python3 -I model/zuinig.py
"""
import json, os, sys
HIER = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HIER)
import simulatie as S
import numpy as np

park = S.Park(); E, Pb = 232, 100
soh_eind = 1 - S.P['batterij']['soh_jaarlijks_verlies'] * 14
i_jan = (S.date(S.JAAR, 1, 13) - S.date(S.JAAR, 1, 1)).days
uit = {'varianten': {}}
for v in ('laag', 'realistisch', 'hoog'):
    pr = S.bouw_profiel(park, S.SCENARIOS['A'], v)
    st = S.statistiek(pr['load'])
    pk = S.bouw_profiel(park, S.SCENARIOS['A'], v, temp=S.koudeblok(park, i_jan, 14))
    toets = {}
    for naam, prof, soh in [('basisjaar', pr, 1.0), ('14 koude dagen', pk, 1.0),
                            ('degradatie jaar 15', pr, soh_eind), ('14 koude dagen + degradatie', pk, soh_eind)]:
        for flex in (False, True):
            R = S.sim_bat(prof['load'], E=E, Pb=Pb, soh=soh, reeks=True,
                          flex=prof['cats']['Elektrisch warm water'] if flex else None)
            L = S.leveringszekerheid(R, prof['load'])
            if v == 'realistisch' and not flex and naam in ('basisjaar', '14 koude dagen + degradatie'):
                uit.setdefault('reeksen', {})[f'soc_min_dag|{naam}'] = [round(float(x), 3) for x in R['_S']['soc'].reshape(S.DAGEN, S.Q).min(1)]
            toets[f'{naam}|{"boilersturing" if flex else "zonder"}'] = {
                'ongedekt_kWh': round(L['ongedekt_kWh'], 1), 'uren_tekort': L['uren_tekort'],
                'min_soc_pct': round(100 * L['min_soc'], 1), 'max_ontlaad_kW': round(L['max_ontlaadvermogen_kW'], 1),
                'geleverd_pct': round(L['geleverd_pct'], 3)}
    if v == 'realistisch':
        uit.setdefault('reeksen', {})['dag_kWh'] = [round(float(x), 1) for x in pr['load'].reshape(S.DAGEN, S.Q).sum(1) * S.DT]
        uit['reeksen']['maand_kWh'] = [round(x) for x in st['maand_kWh']]
        dmax = int(np.argmax(pr['load'].reshape(S.DAGEN, S.Q).sum(1)))
        Rb = S.sim_bat(pr['load'], E=E, Pb=Pb, reeks=True)
        sl = slice(dmax * S.Q, (dmax + 1) * S.Q)
        uit['reeksen']['drukste_dag'] = {'index': dmax, 'datum': S.DAGLIJST[dmax].isoformat(), 'vraag_kW': [round(float(x), 2) for x in pr['load'][sl]],
                                         'net_kW': [round(float(x), 2) for x in Rb['_S']['imp'][sl]],
                                         'ontlaad_kW': [round(float(x), 2) for x in Rb['_S']['dis'][sl]],
                                         'soc': [round(float(x), 3) for x in Rb['_S']['soc'][sl]]}
    uit['varianten'][v] = {'jaar_kWh': round(st['jaar_kWh']), 'piek_kW': round(st['piek_kW'], 1),
                           'max_dag_kWh': round(st['max_dag_kWh']), 'dagen_boven_448': st['dagen_boven_netenergie'],
                           'energie_boven_limiet_kWh': round(st['energie_boven_oper_kWh']), 'toets': toets}
    print(v, uit['varianten'][v]['jaar_kWh'], {k: x['ongedekt_kWh'] for k, x in toets.items()})

# businesscase A-realistisch, C1 (232 kWh, 3 x 35 A, geen PV)
pr = S.bouw_profiel(park, S.SCENARIOS['A'], 'realistisch')
R0 = S.sim_ref(pr['load'])
Rn = {j: S.sim_bat(pr['load'], E=E, Pb=Pb, soh=1 - S.P['batterij']['soh_jaarlijks_verlies'] * (j - 1)) for j in (1, 8, 15)}
TK = S.P['investering'].get('turnkey_opgave_eur')  # opgave opdrachtgever: batterij, EMS en installatie samen
B = S.businesscase(R0, Rn, E=E, Pb=Pb, capex_override=TK)
if TK:
    B['capex_detail'] = {'Turnkey: batterij 100 kW / 232 kWh, Vibe EMS en installatie': TK, 'totaal': float(TK)}
kr = S.jaarkosten_ref(R0, 1); kn = S.jaarkosten_nieuw(Rn[1], 1, E=E, kwp=0, net='3x35')
uit['generator_ref'] = {k: R0[k] for k in ('fuel', 'gen', 'runq', 'starts')}
uit['generator_ref']['uren'] = R0['runq'] / 4
uit['kosten_ref_j1'] = kr; uit['kosten_nieuw_j1'] = kn
uit['businesscase'] = {k: B[k] for k in ('capex', 'besparing_j1', 'tvt', 'dtvt', 'ncw', 'irr', 'tco_ref', 'tco_nieuw', 'cum')}
uit['businesscase']['capex_detail'] = B['capex_detail']
print('generator', uit['generator_ref']); print('ref', kr); print('nieuw', kn)
print({k: v for k, v in uit['businesscase'].items() if k not in ('cum', 'capex_detail')})
json.dump(uit, open(os.path.join(HIER, '..', 'resultaten', 'zuinig_scenario_A.json'), 'w'), indent=1, default=float)
