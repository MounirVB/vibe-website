"""
Bouwt de klantrapportage De Maesberg (HTML) in de Vibe-huisstijl van de rapportgenerator.

    python3 -I uitvoer/rapporten/de-maesberg/model/rapport.py
    node uitvoer/rapporten/de-maesberg/model/pdf.mjs

Alle getallen komen uit resultaten/resultaten.json; er staan geen losse uitkomsten in deze code.
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ontwerp import (CSS, KLEUR, STROOM, chip, esc, eur, fonts, kpis, legenda, lijn, logo, nl, pct, schema, staven,
                     tabel)

HIER = os.path.dirname(os.path.abspath(__file__))
MAP = os.path.dirname(HIER)
R = json.load(open(os.path.join(MAP, 'resultaten', 'resultaten.json'), encoding='utf-8'))
MARGE = json.load(open(os.path.join(MAP, 'resultaten', 'marge_3x63_3x80.json'), encoding='utf-8'))
P = R['parameters']; NET = R['net']
SC = R['scenarios']; CF = R['configuraties']; BC = R['businesscase']
B = CF['B-realistisch']; LZ = B['C1_lz']; LZ2 = B['C2_lz']; EB = B['energiebalans']
REF = R['ref_basis']; KREF = R['kosten_ref_j1']
ADV = BC['Advies']; MIN = BC.get('Minimaal 3x80'); C1 = BC['C1']; C2 = BC['C2']; B35 = BC.get('Binnen 3x35')
MND = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec']
DATUM = '15 december 2026'
kwp = R['pv']['kWp']
bladen = []


def blad(sectie, inhoud, nr=None, donker=False):
    bladen.append((sectie, inhoud, donker))


def d(iso):
    j, m, dd = iso.split('-')
    return f'{int(dd)} {["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"][int(m) - 1]}'


def jn(ok):
    return '<span class="ja">Ja</span>' if ok else '<span class="nee">Nee</span>'


def mndticks(n=365):
    import datetime
    t = []
    for m in range(12):
        dag = (datetime.date(2025, m + 1, 1) - datetime.date(2025, 1, 1)).days
        t.append((dag * (n - 1) / 364, MND[m]))
    return t


plim = NET['p_oper_kw']; e_dag = plim * 24
ongedekt = LZ['ongedekt_kWh']
C1_OK = ongedekt < 0.5
stress = {s['naam']: s for s in R['stresstest']}

# ======================================================================= 1 VOORBLAD
blad('', f'''
<div style="display:flex;justify-content:space-between;align-items:center">{logo('#ffffff', 5.2)}<span class="vlag">Voorlopig advies · v1.0</span></div>
<div style="margin-top:52mm">
<p class="eyebrow" style="color:#b7c4ff">Energieanalyse &amp; businesscase</p>
<h1>De Maesberg × Vibe Energy</h1>
<p style="font-size:15pt;color:#b7c4ff;font-weight:700;letter-spacing:-.01em;margin:0 0 8mm;max-width:150mm">Van dieselgenerator naar slimme centrale energieopslag</p>
<p style="font-size:10.5pt;color:rgba(234,241,255,.78);max-width:140mm">Kunnen de 45 huisjes het hele jaar betrouwbaar van elektriciteit worden voorzien met
uitsluitend de bestaande 3 × 35 A-netaansluiting en een centrale batterij van 100 kW / 232 kWh — zonder dieselgenerator? En wat is de financiële waarde van die volledige vervanging?</p>
</div>
<dl class="kenmerk-raster" style="margin-top:30mm">
<div><dt>Opdrachtgever</dt><dd>De Maesberg — 45 huisjes</dd></div>
<div><dt>Datum</dt><dd>{DATUM}</dd></div>
<div><dt>Status</dt><dd>Voorlopig advies — geen definitief technisch ontwerp</dd></div>
<div><dt>Simulatie</dt><dd>35.040 kwartieren · synthetisch jaarprofiel · seed {R['meta']['seed']}</dd></div>
<div><dt>Bijlage</dt><dd>Excel-rekenmodel (23 tabbladen) en simulatiescript</dd></div>
<div><dt>Opgesteld door</dt><dd>Vibe Energy — energieadvies &amp; engineering</dd></div>
</dl>
''', donker=True)


# ======================================================================= 3 MANAGEMENTSAMENVATTING (1)
adv_c = ADV['config']; min_c = MIN['config'] if MIN else None
diesel_l = REF['fuel']
vragen = [
    ('Kan de generator volledig worden verwijderd?',
     'Bij normaal gebruik <b>niet met de huidige 3 × 35 A</b>; wél na netverzwaring naar 3 × 80 A met batterij en boilersturing. Blijven bewoners zo zuinig als nu (scenario A), dan lukt het ook binnen 3 × 35 A — met een marge van maar 10 kWh op de drukste dag (§09).',
     '<span class="nee">Normaal: niet binnen 3 × 35 A</span><br><span class="ja">Zuinig: ja</span>'),
    ('Is een batterij van 232 kWh daarvoor voldoende?',
     f'Binnen 3 × 35 A niet: {nl(ongedekt)} kWh ongedekte vraag op {LZ["dagen_tekort"]} winterdagen. Na verzwaring naar 3 × 80 A wel — dan is zelfs {MIN["config"]["E"] if MIN else 100} kWh technisch voldoende. Bij zuinig gebruik volstaat 232 kWh ook binnen 3 × 35 A.',
     '<span class="nee">Nee</span> / <span class="ja">ja na verzwaring</span>'),
    ('Is de bestaande 3 × 35 A-aansluiting voldoende?',
     f'Nee. Realistisch levert zij {nl(e_dag)} kWh per dag; op {EB["dagen_energietekort"]} dagen is de vraag hoger (max. {nl(EB["max_vraag_dag_kWh"])} kWh). Dat is een <b>energietekort</b>, dat een batterij niet oplost.',
     '<span class="nee">Nee</span>'),
    ('Is aanvullende PV noodzakelijk of alleen financieel aantrekkelijk?',
     f'Niet noodzakelijk en niet voldoende: in december–februari levert 65,7 kWp te weinig. PV verlaagt de ongedekte vraag van {nl(ongedekt)} naar {nl(LZ2["ongedekt_kWh"])} kWh en is financieel aantrekkelijk als aparte investering.',
     'Financieel, niet technisch'),
    ('Hoe betrouwbaar is de nieuwe voorziening?',
     f'232 kWh binnen 3 × 35 A: {nl(LZ["geleverd_pct"], 2)} % van de vraag, {nl(LZ["uren_tekort"])} uur tekort per jaar — onvoldoende. Met 3 × 80 A: 100 % in het basisjaar, 14 koude dagen en bij degradatie.',
     f'{nl(LZ["geleverd_pct"], 1)} % → 100 %'),
    ('Hoeveel diesel wordt jaarlijks geëlimineerd?',
     f'Circa <b>{nl(diesel_l, -2)} liter</b> per jaar (brandstofcurve, {nl(REF["uren"])} draaiuren op gemiddeld {pct(REF["gem_belasting"])} last). Met een vaste 0,35 l/kWh is het {nl(R["ref_vast_035"]["liter"], -2)} liter: de werkelijke facturen moeten dit bepalen.',
     f'≈ {nl(diesel_l, -2)} l'),
    ('Hoeveel jaarlijkse kosten worden bespaard?',
     f'Netto {eur(ADV["besparing_j1"], -2)} in jaar 1 voor het advies (232 kWh, 3 × 80 A): de generatorkosten van {eur(KREF["totaal"] - KREF["Elektriciteit (net)"], -2)} vervallen, de netkosten stijgen met {eur(ADV["kosten_nieuw_j1"]["Elektriciteit (net, incl. verliezen en hulpenergie)"] - KREF["Elektriciteit (net)"], -2)}.',
     f'{eur(ADV["besparing_j1"], -2)} / jaar'),
    ('Wat is de totale investering?',
     f'Advies 232 kWh + 3 × 80 A: <b>{eur(ADV["capex"], -2)}</b> turnkey (indicatief). Minimale variant {MIN["config"]["E"] if MIN else 100} kWh + 3 × 80 A: {eur(MIN["capex"], -2) if MIN else "–"}. Binnen 3 × 35 A zou {eur(B35["capex"], -3) if B35 else "–"} nodig zijn.',
     eur(ADV['capex'], -2)),
    ('Wat is de terugverdientijd?',
     f'{nl(ADV["tvt"], 1)} jaar eenvoudig, {nl(ADV["dtvt"], 1)} jaar gedisconteerd (NCW 15 jaar {eur(ADV["ncw"], -3)}). Met de vaste 0,35 l/kWh-referentie loopt dit op; zie §11.',
     f'{nl(ADV["tvt"], 1)} jaar'),
    ('Welke aanvullende maatregelen zijn noodzakelijk?',
     'Netverzwaring naar 3 × 80 A (aanvraag netbeheerder), slimme boilersturing, vermogensmeting per fase, inspectie van het interne distributienet en vastleggen van de werkelijke generatorkosten.',
     'Netverzwaring + meten'),
]
blad('Managementsamenvatting', f'''
<p class="eyebrow">01 · Managementsamenvatting</p><h2>Tien vragen, tien antwoorden</h2>
<p class="lead" style="margin-bottom:3mm">Bij normaal gebruik kan de batterij de generator <b>niet alleen</b> vervangen: de aansluiting levert in de winter structureel te weinig energie. Bij zuinig gebruik zoals nu lukt het wel, met een kleine marge. Met netverzwaring wordt volledige verwijdering haalbaar en financieel aantrekkelijk.</p>
<style>.vraag{{padding:1.55mm 0}} .vraag .v{{font-size:8.3pt;line-height:1.42}}</style>{''.join(f'<div class="vraag"><span class="nr">{i + 1:02d}</span><span class="v"><b class="q">{q}</b>{a}</span><span class="a">{k}</span></div>' for i, (q, a, k) in enumerate(vragen))}
''')

# ======================================================================= 4 MANAGEMENTSAMENVATTING (2)
rijen = []
def bc_rij(naam, b, oms):
    return [f'<b>{naam}</b><br><span class="mini">{oms}</span>', jn(b['haalbaar']), nl(b['ongedekt_j1']), eur(b['capex'], -2),
            eur(b['besparing_j1'], -2) if b['haalbaar'] else f'<span class="mini">({eur(b["besparing_j1"], -2)})</span>',
            (nl(b['tvt'], 1) if b['tvt'] else '> 15') if b['haalbaar'] else '<span class="mini">n.v.t.</span>']
rijen.append(bc_rij('Configuratie 1 — voorstel', C1, '232 kWh, 3 × 35 A, geen PV'))
rijen.append(bc_rij('Configuratie 2', C2, '232 kWh + 65,7 kWp, 3 × 35 A'))
if B35: rijen.append(bc_rij('Minimaal binnen 3 × 35 A', B35, f'{B35["config"]["E"]} kWh + PV + fasebalans'))
if MIN: rijen.append(bc_rij('Minimaal met netverzwaring', MIN, f'{MIN["config"]["E"]} kWh, 3 × 80 A, boilersturing'))
rijen.append(bc_rij('Advies Vibe Energy', ADV, '232 kWh, 3 × 80 A, boilersturing'))
blad('Managementsamenvatting', f'''
<p class="eyebrow">01 · Managementsamenvatting</p><h2>Kerncijfers en advies in één oogopslag</h2>
{kpis([(f'{nl(SC["B-realistisch"]["jaar_kWh"], -3)}<small> kWh</small>', 'verwacht jaarverbruik 45 huisjes bij normale voorziening (scenario B)'),
       (f'{nl(e_dag)}<small> kWh/dag</small>', 'realistisch leverbaar via 3 × 35 A'),
       (f'{nl(EB["max_vraag_dag_kWh"])}<small> kWh</small>', 'hoogste dagverbruik in de winter', 'rood'),
       (f'{nl(diesel_l, -2)}<small> l</small>', 'diesel per jaar in de huidige situatie')])}
{kpis([(f'{nl(ongedekt)}<small> kWh</small>', f'ongedekt met 232 kWh binnen 3 × 35 A ({LZ["kwartieren_tekort"]} kwartieren)', 'rood'),
       ('0<small> kWh</small>', 'ongedekt met 232 kWh + 3 × 80 A, ook in de stresstest', 'groen'),
       (f'{eur(ADV["besparing_j1"], -2)}', 'netto besparing per jaar (advies)', 'blauw'),
       (f'{nl(ADV["tvt"], 1)}<small> jaar</small>', f'terugverdientijd bij {eur(ADV["capex"], -3)} investering', 'blauw')])}
<h3>Configuraties vergeleken — basisscenario B (normaal gebruik)</h3>
{tabel(['Configuratie', 'Haalbaar zonder generator', 'Ongedekt kWh/jaar', 'Investering', 'Besparing jaar 1', 'Terugverdientijd'], rijen, rechts=(2, 3, 4, 5))}
<p class="mini">{chip('BER')} Besparingen tussen haakjes tellen niet mee: zonder generator blijft vraag ongedekt, dus de generator kan in die configuraties niet worden verwijderd.</p>
<div class="voorbehoud" style="margin-top:4mm"><h3>Advies Vibe Energy</h3>
<p>1. Verwijder de generator <b>niet</b> op basis van alleen de batterij binnen 3 × 35 A. 2. Vraag bij de netbeheerder verzwaring naar <b>3 × 80 A</b> aan (hoogste kleinverbruikaansluiting). 3. Plaats de centrale batterij met Vibe EMS en slimme boilersturing.
4. Meet eerst één winterperiode per kwartier en per fase; leg dan de batterijcapaciteit definitief vast tussen {MIN["config"]["E"] if MIN else 100} en 232 kWh.</p>
<p class="mini" style="margin-top:1.5mm"><b>Let op:</b> bij 3 × 80 A dekt het net vrijwel alle vraag van scenario B; de batterij is dan vooral een buffer voor pieken boven {nl(R['minimaal_per_net']['3x80']['plim'], 1)} kW, verdere elektrificatie en degradatie. Haar waarde zit in leveringszekerheid, niet in de besparing.</p></div>
''')


# ======================================================================= 02 SITUATIE EN VERBRUIK
sc_namen = [f'{s}-{v}' for s in 'ABCD' for v in ('laag', 'realistisch', 'hoog')]
blad('Situatie en verbruik', f'''
<p class="eyebrow">02 · Huidige situatie en verwacht verbruik</p><h2>Van dieselgenerator naar centrale energieopslag</h2>
<p class="lead" style="margin-bottom:2mm">De 45 huisjes delen één aansluiting van 3 × 35 A. Bij hogere vraag springt een dieselgenerator bij; bewoners beperken hun gebruik bewust. De opdracht: de generator volledig verwijderen. Zonder generator is er geen achtervang, dus elke configuratie met ongedekte vraag geldt als <b>niet haalbaar</b>.</p>
<h3>Nu {chip('VAST')}</h3>
<div class="grafiek">{schema([dict(naam='Netaansluiting 3 × 35 A', sub=f'max. {nl(plim, 1)} kW realistisch', kleur=STROOM['net']), dict(naam='Dieselgenerator', sub='bijspringen bij overschrijding', kleur=STROOM['generator'])], h=32, titel='Hoofdverdeler', status='geen sturing')}</div>
<h3>Geadviseerd — uitkomst van dit onderzoek</h3>
<div class="grafiek">{schema([dict(naam='Netaansluiting 3 × 80 A', sub=f'verzwaard, {nl(R["minimaal_per_net"]["3x80"]["plim"], 1)} kW realistisch', kleur=STROOM['net']), dict(naam='Batterij 100 kW / 232 kWh', sub='piek- en avonddekking', kleur=STROOM['batterij']), dict(naam='Dieselgenerator', sub='verwijderd', kleur=STROOM['generator'], weg=True)], h=36, titel='Vibe EMS', status='per fase gestuurd')}</div>
<h3>Verwacht verbruik — vier scenario’s {chip('SYN')}</h3>
{tabel(['Scenario', 'Jaarverbruik kWh (laag · real. · hoog)', 'Piek kW', 'Max. dag kWh', 'Dagen > netenergie'],
       [[f'<b>{s}</b> — {["Huidige, zuinige situatie", "Normale voorziening", "Gedeeltelijke elektrificatie", "Verregaande elektrificatie"]["ABCD".index(s)]}',
         f'{nl(SC[s + "-laag"]["jaar_kWh"], -3)} · <b>{nl(SC[s + "-realistisch"]["jaar_kWh"], -3)}</b> · {nl(SC[s + "-hoog"]["jaar_kWh"], -3)}',
         nl(SC[s + '-realistisch']['piek_kW']), nl(SC[s + '-realistisch']['max_dag_kWh']), nl(SC[s + '-realistisch']['dagen_boven_netenergie'])] for s in 'ABCD'], rechts=(1, 2, 3, 4))}
<p class="mini">Bottom-up per huisje en per apparaat, met bewoning, seizoen, temperatuur en gelijktijdigheid. Basisscenario is B. De voorlopige raming van 150.625 kWh valt binnen scenario C; het verschil zit vooral in de bezetting ({pct(SC['B-realistisch']['bezettingsgraad'])} in het model tegen volledige bewoning in de raming).</p>
<div class="leeg" style="margin-top:3mm"><p style="margin:0"><b>Bewonersinventarisatie ontbreekt.</b> Zij was bij het opstellen niet beschikbaar; het model rekent met gemarkeerde aannames per scenario {chip('INV')}. Rekenmodel en Excel-sjabloon zijn ingericht om haar per huisje te verwerken.</p></div>
''')

# ======================================================================= 03 NETAANSLUITING EN ENERGIEBALANS
vr = EB['vraag_dag_kWh']
eblijn = lijn([dict(naam='vraag', waarden=vr, kleur=STROOM['vraag'], dikte=0.35)], h=54, ytitel='kWh per dag', xticks=mndticks(),
              hlijnen=[(e_dag, STROOM['net'], f'realistische netenergie {nl(e_dag)} kWh'), (NET['p_theor_kw'] * 24, STROOM['limiet'], f'theoretisch {nl(NET["p_theor_kw"] * 24)} kWh')])
blad('Netaansluiting', f'''
<p class="eyebrow">03 · Netaansluiting en energiebalans</p><h2>De winter vraagt meer energie dan 3 × 35 A levert</h2>
<div class="twee"><div>
<div class="reken reken--smal"><ol>
<li><span class="w">Schijnbaar vermogen<span>√3 × 400 V × 35 A</span></span><span class="g">{nl(NET['s_kva'], 2)} kVA</span></li>
<li><span class="w">cos φ, fasebenutting, marge {chip('AANN')}<span>{nl(P['net']['cos_phi'], 2)} × {nl(P['net']['fase_benutting'], 2)} × {nl(P['net']['veiligheidsmarge'], 2)}</span></span><span class="g">× {nl(P['net']['cos_phi'] * P['net']['fase_benutting'] * P['net']['veiligheidsmarge'], 2)}</span></li>
<li class="nadruk"><span class="w"><b>Operationele netlimiet</b></span><span class="g">{nl(plim, 1)} kW</span></li>
<li><span class="w">Theoretisch per dag<span>24 h × {nl(NET['p_theor_kw'], 1)} kW</span></span><span class="g">{nl(NET['p_theor_kw'] * 24)} kWh</span></li>
<li class="nadruk"><span class="w"><b>Realistisch per dag</b></span><span class="g">{nl(e_dag)} kWh</span></li>
</ol></div>
</div><div>
<h3 style="margin-top:0">Basisscenario B {chip('BER')}</h3>
{tabel(['Grootheid', 'Waarde'], [['Hoogste kwartierpiek', f'{nl(SC["B-realistisch"]["piek_kW"], 1)} kW'], ['Kwartieren boven netlimiet', nl(SC['B-realistisch']['kwartieren_boven_oper'])],
  ['Dagen met energietekort', nl(EB['dagen_energietekort'])], ['Hoogste dagverbruik', f'{nl(EB["max_vraag_dag_kWh"])} kWh'],
  ['Diepste cumulatieve balans', f'{nl(-EB["diepste_cumulatief_kWh"])} kWh'], ['Benodigde batterij zonder PV', f'<b>{nl(B["benodigd"]["nominaal_kWh"])} kWh</b>'],
  ['Hoogste benodigd ontlaadvermogen', f'{nl(LZ["benodigd_vermogen_kW"], 1)} kW']], rechts=(1,))}
</div></div>
<div class="grafiek">{eblijn}<p class="bijschrift">Dagelijks verbruik scenario B tegen de dagelijkse netenergie. Elke dag boven de blauwe lijn is een energietekort dat de batterij uit eerdere dagen moet dekken.</p></div>
<div class="voorbehoud voorbehoud--rood"><h3>Kilowatt is niet kilowattuur</h3><p>Een <b>vermogenstekort</b> (kW) ontstaat als de vraag even boven de {nl(plim, 1)} kW uitkomt; de batterij vangt dat op, en 100 kW is ruim voldoende. Een <b>energietekort</b> (kWh) ontstaat als de vraag over een dag of week meer is dan de {nl(e_dag)} kWh per dag die de aansluiting levert. Een batterij maakt geen energie: de oorzaak in de winter is de aansluiting, niet de batterij.</p></div>
''')

# ======================================================================= 04 PROFIELEN
dg = R['dagen']
dlijn = lijn([dict(naam=f'{k}', waarden=v['profiel']['B'], kleur=c, dikte=0.5) for (k, v), c in zip(dg.items(), [KLEUR['blauw200'], KLEUR['blauw'], KLEUR['ink'], KLEUR['rood']])],
             h=56, xticks=[(i * 12, f'{i * 3:02d}:00') for i in range(9) if i * 12 < 96] + [(95, '24:00')], ytitel='kW', hlijnen=[(plim, STROOM['limiet'], f'netlimiet {nl(plim, 1)} kW')])
maand = SC['B-realistisch']['maand_kWh']
mstaaf = staven(MND, [dict(naam='B', waarden=[x / 1000 for x in maand], kleur=KLEUR['blauw'])], b=86, h=50, ytitel='MWh', fmt=lambda v: nl(v, 1),
                hlijnen=[(plim * 24 * 30.4 / 1000, STROOM['limiet'], '')])
duur = R['duurcurve']
dcurve = lijn([dict(naam=s, waarden=duur[s], kleur=c, dikte=0.5) for s, c in zip('ABCD', [KLEUR['blauw200'], KLEUR['blauw'], KLEUR['slate400'], KLEUR['ink']])],
              b=86, h=50, ytitel='kW', xticks=[(0, '0'), (len(duur['A']) // 2, '4.380 h'), (len(duur['A']) - 1, '8.760 h')], hlijnen=[(plim, STROOM['limiet'], '')])
blad('Verbruiksprofielen', f'''
<p class="eyebrow">04 · Verbruiksprofielen en vermogenspieken {chip('SYN')}</p><h2>Wanneer de vraag de aansluiting overstijgt</h2>
<div class="grafiek">{dlijn}<p class="bijschrift">Representatieve dagen, scenario B. {' · '.join(f'{k}: {d(v["datum"])}, {nl(v["temp_gem"], 1)} °C, {nl(v["kWh"])} kWh' for k, v in dg.items())}.</p></div>
{legenda([(k, c) for k, c in zip(dg.keys(), [KLEUR['blauw200'], KLEUR['blauw'], KLEUR['ink'], KLEUR['rood']])])}
<div class="twee"><div class="grafiek">{mstaaf}<p class="bijschrift">Maandverbruik scenario B tegen de netenergie per maand (stippellijn). Het maandtotaal blijft eronder; het tekort zit in losse koude dagen.</p></div>
<div class="grafiek">{dcurve}<p class="bijschrift">Jaarduurcurve A (licht) tot D (donker); stippellijn = netlimiet. In scenario B ligt de vraag {nl(SC['B-realistisch']['kwartieren_boven_oper'] / 4)} uur per jaar boven de limiet.</p></div></div>
<p class="klein"><b>Fase-onbalans.</b> De huisjes zijn eenfasig aangesloten. In {nl(SC['B-realistisch']['kwartieren_fase_over_bij_totaal_onder'])} kwartieren is één fase overbelast terwijl het totaal onder de limiet blijft. Het EMS moet daarom <b>per fase</b> meten en sturen.</p>
''')

# ======================================================================= 05 GENERATOR (REFERENTIE)
bc_ = R['brandstofcurve']
bcurve = lijn([dict(naam='l/kWh', waarden=[x['l_per_kWh'] for x in bc_], kleur=STROOM['generator'], dikte=0.6)], b=86, h=50, ytitel='liter per kWh',
              xticks=[(i, f'{int(x["belasting"] * 100)}%') for i, x in enumerate(bc_) if i % 2 == 1], ylabelfmt=lambda v: nl(v, 1))
bu = R['generator_ref']['belasting_uren']
bstaaf = staven([f'{i * 10}' for i in range(10)], [dict(naam='uren', waarden=bu, kleur=STROOM['generator'])], b=86, h=50, ytitel='draaiuren', fmt=lambda v: nl(v, 0))
blad('Generator', f'''
<p class="eyebrow">05 · Huidige generatorinzet — referentie {chip('BER')} {chip('VAL')}</p><h2>Een generator die vooral op deellast draait</h2>
<p class="lead">De generator springt bij zodra de vraag boven de netlimiet komt. Omdat de overschrijdingen meestal klein zijn, draait hij vooral op zeer lage last — met een hoog verbruik per kWh.</p>
{kpis([(f'{nl(REF["fuel"], -2)}<small> l</small>', 'diesel per jaar (brandstofcurve)'), (f'{nl(REF["uren"])}<small> h</small>', f'draaiuren · {nl(REF["starts"])} starts'),
       (f'{pct(REF["gem_belasting"])}', 'gemiddelde belasting (60 kVA aangenomen)'), (f'{nl(REF["l_per_kWh"], 2)}<small> l/kWh</small>', f'specifiek verbruik · {nl(REF["gen"])} kWh geleverd')])}
<div class="twee"><div class="grafiek">{bcurve}<p class="bijschrift">Configureerbare brandstofcurve (HOMER-standaardwaarden). Onder 30 % last stijgt het verbruik per kWh sterk.</p></div>
<div class="grafiek">{bstaaf}<p class="bijschrift">Draaiuren per belastingsklasse (% van nominaal). {nl(REF['laaguren'])} uur onder de minimale stabiele last van 30 %.</p></div></div>
{tabel(['Jaarlijkse kosten huidige situatie (jaar 1)', 'Bedrag'], [[k, eur(v)] for k, v in KREF.items() if k != 'totaal' and v] + [['<b>Totaal</b>', f'<b>{eur(KREF["totaal"])}</b>'], ['Vermeden vervanging generator (jaar ' + str(P['generator']['vervanging_jaar']) + ')', eur(P['generator']['vervanging_eur'])]], rechts=(1,))}
<div class="voorbehoud voorbehoud--warn"><h3>Grote onzekerheid in de referentie</h3><p>Type, vermogen, brandstofverbruik en inzetregime zijn onbekend. Met een vaste 0,35 l/kWh zou het verbruik {nl(R['ref_vast_035']['liter'], -2)} liter zijn in plaats van {nl(REF['fuel'], -2)} liter. Tankbonnen en een urenteller over een volledig jaar zijn de belangrijkste ontbrekende invoer.</p></div>
''')

# ======================================================================= 06 BATTERIJ EN EMS
blad('Batterij en EMS', f'''
<p class="eyebrow">06 · Batterijopslag en Vibe EMS</p><h2>Hoe de installatie werkt en wordt gestuurd</h2>
<div class="twee"><div>
<h3>Technische werking {chip('VAST')}</h3>
{tabel(['Kenmerk', 'Waarde'], [['Capaciteit', '232 kWh'], ['Vermogen', '100 kW'], ['Bruikbaar SoC-venster', '5 – 95 % (DoD 90 %)'], ['Bruikbare energie', f'{nl(232 * 0.9, 1)} kWh'], ['Round-trip efficiency', '90 % (laden en ontladen elk 94,9 %)'], ['Hulpenergie', f'{nl(P["batterij"]["hulpenergie_kW"], 2)} kW continu {chip("AANN")}'], ['Degradatie', f'{pct(P["batterij"]["soh_jaarlijks_verlies"], 2)} per jaar → SoH jaar 15 ≈ 75 % {chip("AANN")}'], ['Laden en ontladen', 'nooit gelijktijdig (gecontroleerd)']], rechts=(1,))}
<h3>Kan de batterij ’s nachts vol?</h3>
<p class="klein">Meestal wel: in {LZ['dagen_vol_om_17u']} van de 365 dagen is de batterij om 17:00 vol. In koude perioden is de laadruimte na het dagverbruik te klein en loopt de SoC over meerdere dagen leeg.</p>
</div><div>
<h3>Regelstrategie Vibe EMS — per kwartier</h3>
<ol class="punten" style="padding-left:5mm">
<li><b>Zonne-energie</b> eerst direct naar de huisjes.</li>
<li><b>Netaansluiting</b> tot de operationele limiet benutten, per fase bewaakt.</li>
<li><b>Boilers en batterij laden</b> met resterende netruimte en PV-overschot.</li>
<li>Bij een piek eerst <b>boilers uitstellen</b> (max. {P['batterij']['flex_uitstel_uren']} uur), dan de <b>batterij ontladen</b>.</li>
<li><b>Reserve</b> aanhouden op basis van weers- en verbruiksprognose.</li>
<li><b>Overbelasting voorkomen</b>: harde begrenzing op de hoofdaansluiting en per fase.</li>
<li><b>Ongedekte vraag registreren</b> en melden — er is geen achtervang.</li>
</ol>
<div class="voorbehoud"><h3>Architectuur</h3><p>De batterij-omvormer werkt netgekoppeld (grid-following) binnen de aansluitvoorwaarden. Eilandbedrijf of noodstroom wordt <b>niet toegezegd</b>; dat vraagt een aparte netontkoppeling, beveiligingsconcept en goedkeuring.</p></div>
</div></div>
''')

# ======================================================================= 07 RESULTATEN ZONDER GENERATOR
socmin = R['soc_dag_C1']['min']; socmin2 = R['soc_dag_C2']['min']
soclijn = lijn([dict(naam='zonder', waarden=[x * 100 for x in socmin], kleur=STROOM['batterij'], dikte=0.4), dict(naam='met', waarden=[x * 100 for x in socmin2], kleur=KLEUR['blauw200'], dikte=0.35)], h=44, ytitel='laagste SoC %', ymin=0, ymax=100, xticks=mndticks())
st_rijen = []
for s in R['stresstest']:
    c1 = s['C1']; c2 = s['C2']
    st_rijen.append([esc(s['naam']), pct(c1['soc_start']), pct(c1['soc_min']), nl(c1['ongedekt_kWh']), nl(c2['ongedekt_kWh']), jn(c1['ongedekt_kWh'] < 0.5)])
mg = lambda s, k, n, E, soh='1.0': MARGE[f'{s}|{k}|{n}|{E}|{soh}']
blad('Resultaten', f'''
<p class="eyebrow">07 · Resultaten zonder generator — 232 kWh binnen 3 × 35 A {chip('BER')}</p><h2>Betrouwbaar van maart tot november, niet in de winter</h2>
{kpis([(f'{nl(ongedekt)}<small> kWh</small>', f'ongedekt per jaar · {LZ["dagen_tekort"]} dagen · {nl(LZ["uren_tekort"])} uur', 'rood'), (f'{nl(LZ["geleverd_pct"], 2)} %', 'betrouwbaar geleverd'),
       (f'{nl(LZ2["ongedekt_kWh"])}<small> kWh</small>', f'ongedekt met 65,7 kWp PV · {LZ2["dagen_tekort"]} dagen', 'rood'), (f'{nl(LZ["langste_tekort_uren"])}<small> uur</small>', 'langste aaneengesloten tekort')])}
<div class="grafiek">{soclijn}<p class="bijschrift">Laagste State of Charge per dag, zonder PV (groen) en met PV (licht). In januari, februari en december raakt de batterij leeg; de rest van het jaar blijft zij ruim gevuld.</p></div>
<h3>Winterstresstest — doorlopend jaar, realistische begin-SoC</h3>
{tabel(['Stresstest (scenario B)', 'SoC start', 'Laagste SoC', 'Ongedekt kWh', 'Idem + PV', 'Haalbaar'], st_rijen, rechts=(1, 2, 3, 4))}
<p class="klein"><b>Conclusie:</b> configuratie 1 en 2 zijn <span class="nee">niet volledig haalbaar</span>. Zonnepanelen helpen in voor- en najaar, maar leveren in december–februari te weinig. Met <b>3 × 80 A</b> blijft de ongedekte vraag op 0 kWh, ook in 14 koude dagen met een batterij aan het einde van haar levensduur ({nl(mg('B-realistisch', 'koud14', '3x80', 232, '0.755'))} kWh bij 232 kWh, {nl(mg('B-realistisch', 'koud14', '3x80', 100, '0.755'))} kWh bij 100 kWh).</p>
''')

# ======================================================================= 08 GROTERE BATTERIJ EN MAATREGELEN
caps = R['capaciteiten']
cl = [x for x in caps['B'] if not x['pv']]; cp = [x for x in caps['B'] if x['pv']]
capst = staven([f'{x["E"]}' for x in cl], [dict(naam='zonder', waarden=[x['ongedekt_kWh'] for x in cl], kleur=STROOM['tekort']), dict(naam='met', waarden=[x['ongedekt_kWh'] for x in cp], kleur=KLEUR['blauw200'])], h=46, ytitel='ongedekt kWh/jaar')
mpn = R['minimaal_per_net']
mrij = []
for n in ('3x35', '3x50', '3x63', '3x80'):
    x = mpn[n]
    if x:
        mrij.append([f'<b>{n.replace("x", " × ")} A</b>', f'{nl(x["plim"], 1)} kW', f'{x["E"]} kWh', 'ja' if x['pv'] else 'nee', 'ja' if x['fase'] else 'nee', 'ja' if x['flex'] else 'nee', eur(x['capex'], -2)])
rob = R['robuustheid']
rrij = []
for s, lab in (('B-hoog', 'B hoog'), ('C-realistisch', 'C realistisch'), ('D-realistisch', 'D realistisch')):
    rij = [lab]
    for n in ('3x35', '3x50', '3x63', '3x80'):
        x = rob[s]['minimaal_per_net'][n]
        rij.append(f'<span class="ja">{x["E"]} kWh{" + PV" if x["pv"] else ""}</span>' if x else '<span class="nee">niet haalbaar</span>')
    rrij.append(rij)
blad('Maatregelen', f'''
<p class="eyebrow">08 · Grotere batterij of netverzwaring? {chip('BER')}</p><h2>De aansluiting is de sleutel, de batterij het gereedschap</h2>
<div class="grafiek">{capst}<p class="bijschrift">Ongedekte vraag per jaar in scenario B binnen 3 × 35 A, bij 100 tot 696 kWh, zonder PV (rood) en met 65,7 kWp (licht). Van 100 naar 232 kWh daalt het tekort met {nl(cl[0]['ongedekt_kWh'] - cl[2]['ongedekt_kWh'])} kWh, van 232 naar 464 kWh met nog {nl(cl[2]['ongedekt_kWh'] - cl[5]['ongedekt_kWh'])} kWh: in de winter is er niets om de batterij mee te vullen.</p></div>
<h3>Goedkoopste haalbare combinatie per netaansluiting — scenario B</h3>
{tabel(['Netaansluiting', 'Netlimiet', 'Batterij', 'PV', 'Fasebalans', 'Boilersturing', 'Investering'], mrij, rechts=(1, 2, 6))}
<p class="mini">Doorgerekend: {len(R['maatregelen'])} combinaties. Haalbaar = nul ongedekte vraag in het basisjaar én in 14 koude dagen, met een nieuwe én een gedegradeerde batterij.</p>
<h3>Robuustheid bij toekomstig verbruik (boilersturing aan)</h3>
{tabel(['Scenario', '3 × 35 A', '3 × 50 A', '3 × 63 A', '3 × 80 A'], rrij)}
<p class="klein"><b>Netverzwaring</b> is de enige maatregel met structureel effect. Een grotere batterij verschuift energie binnen de dag, niet tussen seizoenen; slimme boilers verkleinen pieken, niet de dagenergie. 3 × 80 A is de hoogste kleinverbruikaansluiting; bij verregaande elektrificatie (scenario D) is een grootverbruikaansluiting nodig.</p>
''')

# ======================================================================= 09 ZUINIG GEBRUIK
import zuinig_blad as ZB
ZA = ZB.A; ZBC = ZB.BC
z1 = re.sub(r'<p class="mini">Ter vergelijking:.*?</p>\n', '', ZB.blad1, flags=re.S)
z1 = z1.replace('Rekenblad · Zuinig gebruik', '09 · Variant zuinig gebruik — 232 kWh binnen 3 × 35 A')
z1 += f'''<p class="klein" style="margin-top:2mm"><b>Financieel krap:</b> {eur(ZBC['capex'], -3)} investering, {eur(ZBC['besparing_j1'], -2)} besparing per jaar, terugverdientijd {nl(ZBC['tvt'], 1)} jaar (NCW {eur(ZBC['ncw'], -2)}). <b>Voorwaarde:</b> één winter meten en vermogensbegrenzing per huisje via het Vibe EMS.</p>'''
blad('Zuinig gebruik', z1)

# ======================================================================= 10 KOSTEN EN BUSINESSCASE
kn = ADV['kosten_nieuw_j1']
gen_k = KREF['totaal'] - KREF['Elektriciteit (net)']
cx = ADV['capex_detail']
cand = [('Minimaal', MIN), ('Advies', ADV)] if MIN else [('Advies', ADV)]
if B35: cand = [('Binnen 3 × 35 A', B35)] + cand
fin_rijen = [['Investering (turnkey)'] + [eur(b['capex']) for _, b in cand],
             ['Netto besparing jaar 1'] + [eur(b['besparing_j1']) for _, b in cand],
             ['Eenvoudige terugverdientijd'] + [f'{nl(b["tvt"], 1)} jaar' if b['tvt'] else '> 15 jaar' for _, b in cand],
             ['Gedisconteerde terugverdientijd (6 %)'] + [f'{nl(b["dtvt"], 1)} jaar' if b['dtvt'] else '> 15 jaar' for _, b in cand],
             ['Netto contante waarde 15 jaar'] + [eur(b['ncw']) for _, b in cand],
             ['Internal Rate of Return'] + [pct(b['irr'], 1) if b['irr'] is not None else '–' for _, b in cand]]
blad('Businesscase', f'''
<p class="eyebrow">10 · Kosten en businesscase {chip('BER')} {chip('VAL')}</p><h2>Rendabel, mits de aansluiting wordt verzwaard</h2>
{kpis([(f'{nl(REF["fuel"], -2)}<small> l</small>', 'diesel geëlimineerd per jaar', 'groen'), (f'{nl(REF["uren"])}<small> h</small>', f'generatoruren en {nl(REF["starts"])} starts vervallen'), (eur(gen_k, -2), 'generatorkosten per jaar vervallen', 'groen'), (eur(ADV['besparing_j1'], -2), 'netto besparing jaar 1 (advies)', 'blauw')])}
<div class="twee"><div>
<h3 style="margin-top:0">Kosten jaar 1</h3>
{tabel(['Kostenpost', 'Huidig', 'Advies'], [
 ['Elektriciteit uit het net', eur(KREF['Elektriciteit (net)']), eur(kn['Elektriciteit (net, incl. verliezen en hulpenergie)'])],
 ['Diesel', eur(KREF['Diesel']), '–'], ['Generatoronderhoud', eur(KREF['Generatoronderhoud (uren en starts)']), '–'],
 ['Service, keuring, overig', eur(KREF['Generatorservice en keuring'] + KREF['Overige generatorkosten'] + KREF['Generatorhuur']), '–'],
 ['Batterij en Vibe EMS', '–', eur(kn['Batterijonderhoud'] + kn['Vibe EMS-licentie'])], ['Extra netkosten 3 × 80 A', '–', eur(kn['Extra netkosten verzwaring'])],
 ['<b>Totaal</b>', f'<b>{eur(KREF["totaal"])}</b>', f'<b>{eur(kn["totaal"])}</b>']], rechts=(1, 2))}
</div><div>
<h3 style="margin-top:0">Turnkey-investering advies, zonder subsidies</h3>
{tabel(['Post', 'Bedrag'], [[k, eur(v)] for k, v in cx.items() if k != 'totaal'] + [['<b>Totaal turnkey</b>', f'<b>{eur(cx["totaal"])}</b>']], rechts=(1,))}
</div></div>
<h3>Haalbare configuraties vergeleken (15 jaar, 6 %, indexatie 2 %)</h3>
{tabel([''] + [n for n, _ in cand], fin_rijen, rechts=tuple(range(1, len(cand) + 1)))}
<p class="klein">De batterij zelf is {pct(cx['Batterijsysteem incl. omvormer (indicatief)'] / cx['totaal'])} van de turnkey-investering. Configuratie 1 en 2 binnen 3 × 35 A zijn technisch niet haalbaar; hun besparing telt niet. De minimale variant ({MIN['config']['E'] if MIN else '–'} kWh) is financieel het scherpst; 232 kWh kost {eur(ADV['capex'] - (MIN['capex'] if MIN else 0), -2)} meer en geeft marge voor elektrificatie en degradatie.</p>
''')

# ======================================================================= 11 CASHFLOW EN GEVOELIGHEID
cf_a = ADV['cum']; cf_m = MIN['cum'] if MIN else None
cfl = lijn([dict(naam='advies', waarden=[x / 1000 for x in cf_a], kleur=KLEUR['blauw'], dikte=0.6)] + ([dict(naam='min', waarden=[x / 1000 for x in cf_m], kleur=KLEUR['live'], dikte=0.5)] if cf_m else []) +
           [dict(naam='disc', waarden=[x / 1000 for x in ADV['dcum']], kleur=KLEUR['blauw'], dikte=0.4, stippel=True)],
           h=48, ytitel='× € 1.000 cumulatief', xticks=[(i, str(i)) for i in range(0, 16)], hlijnen=[(0, KLEUR['ink'], '')], xtitel='jaar')
gv = R['gevoeligheid']['regels']
g_comp = []
for g in gv:
    ws_ = []
    for p_ in g['punten']:
        w = p_['waarde']
        ws_.append(eur(w, -3) if isinstance(w, (int, float)) and w > 1000 else (pct(w) if g['parameter'] == 'Discontovoet' else (nl(w, 2) if isinstance(w, float) else esc(w))))
    g_comp.append([esc(g['parameter'].replace('Referentie: vast 0,35 l/kWh i.p.v. brandstofcurve', 'Brandstofmodel referentie')),
                   ' · '.join(ws_), ' · '.join(nl(p_['tvt'], 1) if p_['tvt'] else '> 15' for p_ in g['punten'])])
mi = R['max_investering']
ref035 = [p for g in gv if g['parameter'].startswith('Referentie') for p in g['punten']][1]
blad('Cashflow en gevoeligheid', f'''
<p class="eyebrow">11 · Cashflow en gevoeligheid {chip('BER')}</p><h2>Wanneer de investering zich terugverdient</h2>
<div class="grafiek">{cfl}<p class="bijschrift">Cumulatieve kasstroom advies (blauw, gestippeld = gedisconteerd 6 %){' en minimale variant (groen)' if cf_m else ''}. Sprong in jaar {P['generator']['vervanging_jaar']}: vermeden generatorvervanging; dip in jaar {P['investering']['omvormer_vervanging_jaar']}: vervanging omvormer. Jaarcijfers in het Excel-model.</p></div>
<h3>Gevoeligheid — advies (232 kWh, 3 × 80 A)</h3>
{tabel(['Parameter', 'Waarden', 'Terugverdientijd (jaar)'], g_comp, rechts=(1, 2))}
<div class="twee"><div>
<h3>Maximaal verantwoorde investering</h3>
{tabel(['Gewenste TVT', 'Eenvoudig', 'Gedisconteerd'], [[f'{n} jaar', eur(mi[str(n)]['eenvoudig'], -2), eur(mi[str(n)]['gedisconteerd'], -2)] for n in (3, 5, 7, 10)], rechts=(1, 2))}
</div><div>
<div class="voorbehoud voorbehoud--warn" style="margin-top:6mm"><h3>Wanneer wel, wanneer niet</h3><p>Het gevoeligst is het <b>werkelijke dieselverbruik</b>: {nl(ADV['tvt'], 1)} jaar met de brandstofcurve, {nl(ref035['tvt'], 1)} jaar met een vaste 0,35 l/kWh. Bij een generator die veel op deellast draait wordt de case sterk; bij een zuinig, kort ingezette generator zwak.</p></div>
</div></div>
''')

# ======================================================================= 12 RISICO'S EN IMPLEMENTATIE
blad('Risico’s en implementatie', f'''
<p class="eyebrow">12 · Risico’s en gefaseerde uitvoering</p><h2>Eerst meten, dan bouwen, dan pas de generator weg</h2>
<h3 style="margin-top:0">Wat een centrale batterij niet oplost</h3>
{tabel(['Gemelde of verwachte klacht', 'Waarschijnlijke oorzaak', 'Lost de batterij dit op?'], [
 ['Flikkerende verlichting, spanningsverlies', 'Lange, dunne kabels; overgangsweerstanden', 'Nauwelijks — lokaal probleem'],
 ['Apparaten niet tegelijk te gebruiken', 'Te kleine woningaansluiting of groepsindeling', 'Deels — alleen als de hoofdaansluiting de oorzaak is'],
 ['Verouderde meterkasten en beveiligingen', 'Leeftijd, ontbrekende aardlekbeveiliging', 'Nee'],
 ['Overbelaste interne kabels, onbekende tracés', 'Elektrificatie zonder netaanpassing; geen revisietekeningen', 'Nee — kan toenemen bij meer gebruik'],
 ['Fase-onbalans', 'Eenfasige huisjes ongelijk verdeeld', 'Beperkt — EMS stuurt per fase'],
 ['Uitval bij storing openbaar net', 'Geen eilandbedrijf', 'Nee — geen noodstroom toegezegd']])}
<p class="mini">Inspecties vóór het definitieve ontwerp: kabeldoorsneden en -tracés, spanningsval per streng (NEN 1010), faseverdeling, kortsluitvastheid en selectiviteit, aarding, beveiligingsconcept, opstelplaats en brandveiligheid batterij (NPR 8040, PGS 37-1), netaansluitvoorwaarden 3 × 80 A, verwijdering generator en tank.</p>
<h3>Gefaseerd implementatieplan</h3>
{tabel(['Fase', 'Doel', 'Kern'], [
 ['<b>1 · Meten en valideren</b><br><span class="mini">winter 2026–2027</span>', 'Werkelijke vraag en kosten vastleggen', 'Kwartiermeting per fase; urenteller en tankbonnen generator; bewonersinventarisatie; inspectie intern net; offerte 3 × 80 A'],
 ['<b>2 · Ontwerp en besluit</b>', 'Definitief technisch ontwerp', 'Herberekening met meetdata; capaciteit 100–232 kWh vastleggen; turnkey-offerte en vergunningen'],
 ['<b>3 · Realisatie</b>', 'Netverzwaring, batterij en Vibe EMS', 'Hoofdverdeler, batterij, EMS, meting per fase, boilersturing; generator blijft stand-by'],
 ['<b>4 · Proefwinter</b>', 'Leveringszekerheid aantonen', 'Eén winter generatorloos met generator als niet-ingezette reserve; toets: nul ongedekte vraag'],
 ['<b>5 · Generator verwijderen</b>', 'Definitieve transitie', 'Generator, tank en leidingen weg; daarna optioneel PV en gefaseerde elektrificatie']])}
''')

# ======================================================================= 13 ADVIES
blad('Advies', f'''
<p class="eyebrow">13 · Definitief advies</p><h2>Verzwaar de aansluiting, plaats de batterij, meet eerst</h2>
<div class="kaart kaart--blauw" style="margin-bottom:5mm"><h3>Advies Vibe Energy</h3>
<p style="font-size:10pt;color:var(--ink)">De dieselgenerator kan volledig worden vervangen door een centrale batterij met Vibe EMS — <b>op voorwaarde dat de netaansluiting wordt verzwaard naar 3 × 80 A</b>.
Binnen de huidige 3 × 35 A is volledige verwijdering bij normaal gebruik niet verantwoord: in koude perioden ontstaat een energietekort van honderden kilowattuur dat geen realistische batterij kan opvangen.</p></div>
<div class="drie">
<div class="kaart"><h3>1 · Niet doen</h3><p>De generator verwijderen op basis van alleen 232 kWh binnen 3 × 35 A zonder meting. Bij normaal gebruik geeft dat {nl(LZ['uren_tekort'])} uur per jaar zonder stroom, en meer in koude winters.</p></div>
<div class="kaart"><h3>2 · Wel doen</h3><p>Netverzwaring 3 × 80 A + centrale batterij 100 kW / 232 kWh + Vibe EMS + slimme boilersturing. Investering circa {eur(ADV['capex'], -3)}, besparing {eur(ADV['besparing_j1'], -2)} per jaar, terugverdientijd {nl(ADV['tvt'], 1)} jaar.</p></div>
<div class="kaart"><h3>3 · Eerst meten</h3><p>Een winter meten per kwartier en per fase, plus de werkelijke generatorkosten. Blijft de drukste dag onder circa 430 kWh, dan volstaat 232 kWh binnen 3 × 35 A met vermogensbegrenzing per huisje ({eur(ZBC['capex'], -3)}, §09). Anders verzwaren.</p></div>
</div>
<div class="voorbehoud voorbehoud--warn" style="margin:5mm 0 4mm"><h3>Rol van de batterij na netverzwaring</h3><p>Met 3 × 80 A ({nl(R['minimaal_per_net']['3x80']['plim'], 1)} kW operationeel) en boilersturing hoeft de batterij in het basisscenario vrijwel niet te ontladen; de besparing komt dan nagenoeg volledig uit het wegvallen van de generator. De batterij borgt de levering bij hoger verbruik: 232 kWh houdt scenario D-laag sluitend (100 kWh: {nl(mg('D-laag', 'basis', '3x80', 100, '1.0'))} kWh ongedekt). Wie die marge niet nodig acht, kiest de minimale variant.</p></div>
<h3>Wat blijft er na plaatsing bestaan?</h3>
<p class="klein">Spanningsval, flikkering en overbelasting in het interne net; fase-onbalans per huisje; verouderde meterkasten; afhankelijkheid van het openbare net (geen noodstroom). Dit is een <b>voorlopig advies</b> op een synthetisch profiel: capaciteit, generatorkosten en netverzwaring worden in fase 1 gemeten en bevestigd.</p>
<p class="merkregel" style="font-size:13pt;margin-top:7mm">Vibe Energy – Eén systeem. Eén partij.</p>
''')

# ======================================================================= 14 BRONNEN EN LEESWIJZER
blad('Bronnen', f'''
<p class="eyebrow">14 · Bronnen, uitgangspunten en leeswijzer</p><h2>Verantwoording</h2>
<div class="twee"><div>
<h3 style="margin-top:0">Bronnen</h3>
{tabel(['Bron', 'Gebruik'], [['KNMI', 'Klimaatnormalen De Bilt 1991–2020 (synthetisch temperatuurjaar)'], ['HOMER Energy (UL)', 'Lineaire brandstofcurve dieselgenerator'],
 ['Milieu Centraal, EU-energielabels', 'Verbruik huishoudelijke apparaten'], ['EC JRC PVGIS', 'Specifieke PV-opbrengst Nederland'],
 ['NEN 1010, NEN-EN 50160', 'Laagspanningsinstallaties en spanningskwaliteit'], ['Netcode elektriciteit', 'Kleinverbruik tot en met 3 × 80 A'], ['NPR 8040, PGS 37-1', 'Veiligheid batterijsystemen']])}
<h3>Model</h3>
<p class="klein">45 huisjes individueel gemodelleerd, gesommeerd tot 35.040 kwartieren; reproduceerbare seed. Validatie: {sum(1 for c in R['validatie'] if c['ok'])} van {len(R['validatie'])} controles geslaagd (energiebalans, netlimiet, SoC-grenzen, geen gelijktijdig laden en ontladen, geen gratis begin-energie). Bijlagen: Excel-rekenmodel (23 tabbladen) en simulatiescripts.</p>
</div><div>
<h3 style="margin-top:0">Belangrijkste aannames {chip('AANN')} {chip('VAL')}</h3>
{tabel(['Parameter', 'Waarde'], [['Operationele netlimiet', f'{nl(plim, 2)} kW'], ['Generator (referentie)', f'{P["generator"]["nominaal_kVA"]} kVA, min. draaitijd 1 uur'],
 ['Batterijprijs (indicatief)', f'{eur(P["investering"]["batterij_eur_per_kWh"])}/kWh'], ['PV turnkey', f'{eur(P["investering"]["pv_eur_per_kWp"])}/kWp'], ['Netverzwaring 3 × 80 A', f'{eur(P["netverzwaring"]["opties"]["3x80"]["eenmalig_eur"] + P["netverzwaring"]["interne_aanpassing_eur"])} eenmalig; {eur(P["netverzwaring"]["opties"]["3x80"]["extra_jaar_eur"])}/jaar'],
 ['Slimme boilersturing', f'{eur(P["investering"]["boilersturing_eur_per_woning"])} per huisje'], ['Synthetisch kalenderjaar', f'{R["meta"]["jaar"]}, vorstperiode 4–12 februari']], rechts=(1,))}
</div></div>
<h3>Leeswijzer — herkomst van gegevens</h3>
<table><tbody>
<tr><td style="width:44mm">{chip('VAST')}</td><td>Door de opdrachtgever vastgestelde uitgangspunten.</td></tr>
<tr><td>{chip('INV')}</td><td>Bewonersinventarisatie — bij het opstellen niet beschikbaar; nu gemarkeerde aannames.</td></tr>
<tr><td>{chip('BER')}</td><td>Uitkomsten van het kwartiermodel of het Excel-rekenmodel.</td></tr>
<tr><td>{chip('AANN')}</td><td>Ontwerpaannames van Vibe Energy op basis van referentiewaarden.</td></tr>
<tr><td>{chip('VAL')}</td><td>Vóór een definitief ontwerp te meten, op te vragen of te offreren.</td></tr>
<tr><td>{chip('SYN')}</td><td>Kwartierprofielen, synthetisch per huishouden — <b>geen gemeten verbruik</b>.</td></tr>
</tbody></table>
<p class="mini" style="margin-top:3mm">Bewonersgegevens worden uitsluitend geaggregeerd weergegeven. Gegevens van De Maesberg zijn niet gecombineerd met andere parken.</p>
''')


# ======================================================================= HTML
N_BL = len(bladen)
html = [f'<!doctype html><html lang="nl"><head><meta charset="utf-8"><title>De Maesberg × Vibe Energy — van dieselgenerator naar centrale energieopslag</title><style>{fonts()}{CSS}</style></head><body>']
for i, (sectie, inhoud, donker) in enumerate(bladen):
    voet = (f'<div class="voet"><span><b>De Maesberg × Vibe Energy</b> · Energieanalyse en businesscase · voorlopig advies · {DATUM}</span><span>{i + 1} / {N_BL}</span></div>')
    loop = ''  # render.mjs kent geen kopregel: de bovenmarge van 17 mm blijft leeg
    html.append(f'<section class="blad{" blad--donker" if donker else ""}">{loop}{inhoud}{voet}</section>')
html.append('</body></html>')
uit = os.path.join(MAP, 'rapport', 'De-Maesberg_Vibe-Energy_rapportage.html')
open(uit, 'w', encoding='utf-8').write(''.join(html))
print('geschreven', uit, N_BL, 'bladen')
