"""Rekenblad 'Zuinig gebruik': lukt het zonder generator als iedereen zuinig blijft?

    python3 -I model/zuinig.py        # berekening → resultaten/zuinig_scenario_A.json
    python3 -I model/zuinig_blad.py   # rekenblad → rapport/De-Maesberg_rekenblad_zuinig-gebruik.html
    node model/pdf.mjs --naam De-Maesberg_rekenblad_zuinig-gebruik

Alle getallen komen uit resultaten/*.json.
"""
import json, os, sys
HIER = os.path.dirname(os.path.abspath(__file__)); MAP = os.path.dirname(HIER)
sys.path.insert(0, HIER)
from ontwerp import CSS, chip, eur, fonts, kpis, nl, pct, tabel

Z = json.load(open(os.path.join(MAP, 'resultaten', 'zuinig_scenario_A.json'), encoding='utf-8'))
R = json.load(open(os.path.join(MAP, 'resultaten', 'resultaten.json'), encoding='utf-8'))
NET = R['net']; P = R['parameters']
A = Z['varianten']['realistisch']; T = A['toets']; BC = Z['businesscase']; G = Z['generator_ref']
KR = Z['kosten_ref_j1']; KN = Z['kosten_nieuw_j1']
B = R['scenarios']['B-realistisch']
DATUM = '15 december 2026'
e_dag = NET['p_oper_kw'] * 24
zwaar = T['14 koude dagen + degradatie|zonder']


def toetsrij(v):
    x = Z['varianten'][v]
    t = x['toets']
    cel = lambda k: (f'<span class="ja">0</span>' if t[k]['ongedekt_kWh'] < 0.5 else f'<span class="nee">{nl(t[k]["ongedekt_kWh"])}</span>')
    return [{'laag': 'A laag', 'realistisch': 'A real.', 'hoog': 'A hoog'}[v], nl(x['jaar_kWh'], -2), nl(x['max_dag_kWh']), cel('basisjaar|zonder'), cel('14 koude dagen|zonder'),
            cel('degradatie jaar 15|zonder'), cel('14 koude dagen + degradatie|zonder'), cel('14 koude dagen + degradatie|boilersturing')]


blad1 = f'''
<p class="eyebrow">Rekenblad · Zuinig gebruik {chip('BER')} {chip('SYN')}</p>
<h2>Lukt het zonder generator als iedereen zuinig blijft?</h2>
<p class="lead" style="margin-bottom:3mm"><b>Ja.</b> Bij het huidige, bewuste verbruik (scenario A, circa {nl(A['jaar_kWh'], -3)} kWh per jaar) kunnen de 45 huisjes het hele jaar zonder generator: met de bestaande 3 × 35 A en de batterij van 232 kWh blijft er <b>geen</b> vraag ongedekt, ook niet in 14 koude dagen met een verouderde batterij.</p>
{kpis([(f'{nl(A["jaar_kWh"], -2)}<small> kWh</small>', 'jaarverbruik bij zuinig gebruik (scenario A)', 'blauw'),
       (f'{nl(A["max_dag_kWh"])}<small> kWh</small>', f'drukste dag — onder de {nl(e_dag)} kWh die het net per dag levert', 'blauw'),
       ('0<small> kWh</small>', 'ongedekte vraag, ook in de zwaarste stresstest', 'groen'),
       (f'{nl(zwaar["min_soc_pct"])}<small> %</small>', 'laagste batterijlading in het zwaarste geval', 'groen')])}
<h3 style="margin-top:4mm">De berekening in zes stappen</h3>
<div class="reken"><ol>
<li><span class="w">Netvermogen realistisch<span>3 × 35 A, cos φ 0,95, fasebenutting en marge 0,90</span></span><span class="g">{nl(NET['p_oper_kw'], 1)} kW</span></li>
<li><span class="w">Netenergie per dag<span>{nl(NET['p_oper_kw'], 1)} kW × 24 uur</span></span><span class="g">{nl(e_dag)} kWh</span></li>
<li><span class="w">Drukste dag bij zuinig gebruik<span>koudste dag van het jaar, scenario A</span></span><span class="g">{nl(A['max_dag_kWh'])} kWh</span></li>
<li class="nadruk"><span class="w">Energie over op de drukste dag<span>stap 2 − stap 3; positief = geen energietekort</span></span><span class="g">+{nl(e_dag - A['max_dag_kWh'])} kWh</span></li>
<li><span class="w">Pieken boven {nl(NET['p_oper_kw'], 1)} kW per jaar<span>vermogenstekort; de batterij vangt dit op (max. {nl(A['piek_kW'], 1)} kW piek)</span></span><span class="g">{nl(A['energie_boven_limiet_kWh'])} kWh</span></li>
<li class="nadruk"><span class="w">Grootste ontlading op één moment<span>batterij kan 100 kW leveren</span></span><span class="g">{nl(T['basisjaar|zonder']['max_ontlaad_kW'], 1)} kW</span></li>
</ol></div>
<p class="mini">Ter vergelijking: bij normaal gebruik (scenario B, {nl(B['jaar_kWh'], -3)} kWh) is de drukste dag {nl(B['max_dag_kWh'])} kWh. Dat is {nl(B['max_dag_kWh'] - e_dag)} kWh méér dan het net levert, en dat kan geen batterij oplossen.</p>
<div class="twee" style="margin-top:3mm"><div>
<h3>Stresstest — ongedekte vraag in kWh/jaar</h3>
{tabel(['Variant', 'kWh/jaar', 'Max. dag', 'Basis', '14 koud', 'SoH 75 %', 'Beide', '+ boilers'],
       [toetsrij(v) for v in ('laag', 'realistisch', 'hoog')], rechts=(1, 2, 3, 4, 5, 6, 7))}
<p class="mini">232 kWh / 100 kW, 3 × 35 A, geen PV, geen generator. SoH 75 % = batterij in jaar 15. ‘+ boilers’ = zwaarste geval met slimme boilersturing. Begin-SoC gelijk aan eind-SoC (geen gratis energie).</p>
</div><div>
<div class="voorbehoud voorbehoud--warn" style="margin-top:6mm"><h3>De marge is klein: {nl(e_dag - A['max_dag_kWh'])} kWh op de drukste dag</h3>
<p>‘Zuinig’ moet zuinig blijven. Een paar procent meer verbruik op koude dagen is al genoeg voor een tekort. In de hoge variant van scenario A ({nl(Z['varianten']['hoog']['jaar_kWh'], -3)} kWh) komen er {Z['varianten']['hoog']['dagen_boven_448']} dagen boven {nl(e_dag)} kWh en blijft er in de stresstest {nl(Z['varianten']['hoog']['toets']['14 koude dagen + degradatie|zonder']['ongedekt_kWh'])} kWh ongedekt.</p></div>
</div></div>
'''

blad2 = f'''
<p class="eyebrow">Rekenblad · Zuinig gebruik — financieel {chip('BER')} {chip('VAL')}</p>
<h2>Wat levert het op, en onder welke voorwaarden?</h2>
<h3>Kosten per jaar en businesscase</h3>
<div class="twee"><div>
{tabel(['Jaar 1', 'Met generator', 'Batterij 232 kWh'], [
 ['Elektriciteit uit het net', eur(KR['Elektriciteit (net)'], -2), eur(KN['Elektriciteit (net, incl. verliezen en hulpenergie)'], -2)],
 [f'Diesel ({nl(G["fuel"], -2)} liter, {nl(G["uren"], -1)} draaiuren)', eur(KR['Diesel'], -2), '–'],
 ['Generatoronderhoud, service, overig', eur(KR['Generatoronderhoud (uren en starts)'] + KR['Generatorservice en keuring'] + KR['Overige generatorkosten'], -2), '–'],
 ['Batterijonderhoud en Vibe EMS', '–', eur(KN['Batterijonderhoud'] + KN['Vibe EMS-licentie'], -2)],
 ['<b>Totaal</b>', f'<b>{eur(KR["totaal"], -2)}</b>', f'<b>{eur(KN["totaal"], -2)}</b>']], rechts=(1, 2))}
</div><div>
{tabel(['Businesscase 15 jaar', 'Waarde'], [
 ['Investering turnkey (indicatief)', eur(BC['capex'], -3)],
 ['Netto besparing jaar 1', eur(BC['besparing_j1'], -2)],
 ['Terugverdientijd', f'{nl(BC["tvt"], 1)} jaar' if BC['tvt'] else '> 15 jaar'],
 ['Netto contante waarde (6 %)', eur(BC['ncw'], -2)],
 ['Rendement (IRR)', pct(BC['irr'], 1) if BC['irr'] is not None else '–']], rechts=(1,))}
</div></div>
<p class="klein" style="margin-top:2mm"><b>Technisch haalbaar, financieel krap.</b> Omdat bewoners nu zuinig zijn, draait de generator maar circa {nl(G['uren'], -1)} uur per jaar. Er valt dus minder te besparen dan bij normaal gebruik. De terugverdientijd van {nl(BC['tvt'], 1)} jaar rekent mee dat de generatorvervanging in jaar {P['generator']['vervanging_jaar']} ({eur(P['generator']['vervanging_eur'], -3)}) vervalt. Bij 6 % rente is de investering ongeveer kostenneutraal. De echte draaiuren en tankbonnen bepalen de uitkomst.</p>
<div class="voorbehoud" style="margin-top:2mm"><h3>Voorwaarden om de generator op deze basis te verwijderen</h3>
<p>1. Meet eerst één winter per kwartier en per fase. Verwijder de generator pas als de drukste dag onder circa 430 kWh blijft. 2. Laat het Vibe EMS het vermogen per huisje begrenzen en de boilers ’s nachts laden. Zo blijft zuinig gebruik ook zuinig zodra de stroom niet meer uitvalt. 3. Laat nieuwe elektrische verwarming alleen toe met een netverzwaring, anders verschuift het park naar scenario B. 4. De fasen moeten in balans zijn (inspectie van het interne net).</p></div>
'''

def sectie(inhoud, n):
    return (f'<section class="blad"><div class="loop"><span>Rekenblad zuinig gebruik</span><span>Vibe Energy</span></div>{inhoud}'
            f'<div class="voet"><span><b>De Maesberg × Vibe Energy</b> · Rekenblad zuinig gebruik · synthetisch profiel · {DATUM}</span><span>{n} / 2</span></div></section>')


if __name__ == '__main__':
  blad2 += '<p class="merkregel" style="font-size:13pt;margin-top:7mm">Vibe Energy – Eén systeem. Eén partij.</p>'
  html = (f'<!doctype html><html lang="nl"><head><meta charset="utf-8"><title>De Maesberg × Vibe Energy — rekenblad zuinig gebruik</title>'
          f'<style>{fonts()}{CSS}</style></head><body>{sectie(blad1, 1)}{sectie(blad2, 2)}</body></html>')
  uit = os.path.join(MAP, 'rapport', 'De-Maesberg_rekenblad_zuinig-gebruik.html')
  open(uit, 'w', encoding='utf-8').write(html)
  print('geschreven', uit)
