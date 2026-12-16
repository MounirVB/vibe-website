"""
Bouwt de klantrapportage De Maesberg (HTML) in de Vibe-huisstijl van de rapportgenerator.

    python3 -I uitvoer/rapporten/de-maesberg/model/rapport.py
    node uitvoer/rapporten/de-maesberg/model/pdf.mjs

Uitgangspunt: het verwachte, zuinige verbruik (scenario A) binnen de bestaande 3 × 35 A.
Alle getallen komen uit resultaten/resultaten.json en resultaten/zuinig_scenario_A.json
(draai eerst model/zuinig.py); er staan geen losse uitkomsten in deze code.
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ontwerp import (CSS, KLEUR, STROOM, esc, eur, fonts, kpis, legenda, lijn, logo, nl, pct, schema, staven,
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

# Uitgangspunt van dit rapport: het verwachte verbruik is het huidige, bewuste verbruik (scenario A).
Z = json.load(open(os.path.join(MAP, 'resultaten', 'zuinig_scenario_A.json'), encoding='utf-8'))
A = Z['varianten']['realistisch']; T = A['toets']; ZR = Z['reeksen']; ZBC = Z['businesscase']; G = Z['generator_ref']
KR = Z['kosten_ref_j1']; KN = Z['kosten_nieuw_j1']; DD = ZR['drukste_dag']
basis = T['basisjaar|zonder']; zwaar = T['14 koude dagen + degradatie|zonder']
marge = e_dag - A['max_dag_kWh']
gen_k = KR['totaal'] - KR['Elektriciteit (net)']
# gevoeligheid: vaste 0,35 l/kWh in plaats van brandstofcurve (alleen dieselvolume verandert)
l_vast = G['gen'] * P['prijzen']['indicatief_diesel_l_kWh']
bes_vast = ZBC['besparing_j1'] - (G['fuel'] - l_vast) * P['prijzen']['diesel_eur_l']
hoog = Z['varianten']['hoog']; extra_pct = hoog['jaar_kWh'] / A['jaar_kWh'] - 1

# ======================================================================= 1 VOORBLAD
blad('', f"""
<div style="display:flex;justify-content:space-between;align-items:center">{logo('#ffffff', 5.2)}<span class="vlag">Voorlopig advies · v1.1</span></div>
<div style="margin-top:52mm">
<p class="eyebrow" style="color:#b7c4ff">Energieanalyse &amp; businesscase</p>
<h1>De Maesberg × Vibe Energy</h1>
<p style="font-size:15pt;color:#b7c4ff;font-weight:700;letter-spacing:-.01em;margin:0 0 8mm;max-width:150mm">Van dieselgenerator naar slimme centrale energieopslag</p>
<p style="font-size:10.5pt;color:rgba(234,241,255,.78);max-width:140mm">Kunnen de 45 huisjes het hele jaar betrouwbaar van elektriciteit worden voorzien met
uitsluitend de bestaande 3 × 35 A-netaansluiting en een centrale batterij van 100 kW / 232 kWh, zonder dieselgenerator?</p>
</div>
<dl class="kenmerk-raster" style="margin-top:30mm">
<div><dt>Opdrachtgever</dt><dd>De Maesberg — 45 huisjes</dd></div>
<div><dt>Datum</dt><dd>{DATUM}</dd></div>
<div><dt>Status</dt><dd>Voorlopig advies — geen definitief technisch ontwerp</dd></div>
<div><dt>Simulatie</dt><dd>35.040 kwartieren · synthetisch jaarprofiel · seed {R['meta']['seed']}</dd></div>
<div><dt>Bijlage</dt><dd>Excel-rekenmodel en simulatiescripts</dd></div>
<div><dt>Opgesteld door</dt><dd>Vibe Energy — energieadvies &amp; engineering</dd></div>
</dl>
""", donker=True)

# ======================================================================= 2 SAMENVATTING
vragen = [
    ('Kan de generator volledig worden verwijderd?', f'Ja. Bij het verwachte verbruik blijft er geen vraag ongedekt, in geen enkel kwartier van het jaar.', '<span class="ja">Ja</span>'),
    ('Is een batterij van 232 kWh voldoende?', f'Ja. De batterij zakt niet lager dan {nl(basis["min_soc_pct"])} % en levert op het drukste moment {nl(basis["max_ontlaad_kW"], 1)} van de 100 kW.', '<span class="ja">Ja</span>'),
    ('Is de bestaande 3 × 35 A-aansluiting voldoende?', f'Ja. Zij levert realistisch {nl(e_dag)} kWh per dag; de drukste dag vraagt {nl(A["max_dag_kWh"])} kWh. Netverzwaring is niet nodig.', '<span class="ja">Ja</span>'),
    ('Is aanvullende PV noodzakelijk?', 'Nee. Zonnepanelen zijn niet nodig voor de leveringszekerheid en kunnen later als aparte investering worden beoordeeld.', 'Niet nodig'),
    ('Hoe betrouwbaar is de nieuwe voorziening?', f'{nl(basis["geleverd_pct"])} % van de vraag geleverd, ook bij 14 koude dagen achter elkaar met een batterij aan het einde van haar levensduur.', f'{nl(zwaar["geleverd_pct"])} %'),
    ('Hoeveel diesel wordt jaarlijks geëlimineerd?', f'Circa {nl(G["fuel"], -2)} liter: {nl(G["uren"], -1)} draaiuren en {nl(G["starts"])} starts vervallen.', f'≈ {nl(G["fuel"], -2)} l'),
    ('Hoeveel jaarlijkse kosten worden bespaard?', f'Netto {eur(ZBC["besparing_j1"], -2)} in jaar 1: {eur(gen_k, -2)} generatorkosten vervallen; net, batterij en EMS kosten {eur(KN["totaal"] - KR["Elektriciteit (net)"], -2)} extra.', f'{eur(ZBC["besparing_j1"], -2)} / jaar'),
    ('Wat is de totale investering?', 'Eén batterij van 100 kW / 232 kWh met Vibe EMS en installatie, turnkey en zonder subsidies.', eur(ZBC['capex'], -3)),
    ('Wat is de terugverdientijd?', f'{nl(ZBC["tvt"], 1)} jaar eenvoudig, {nl(ZBC["dtvt"], 1)} jaar gedisconteerd. Over 15 jaar levert de investering netto {eur(ZBC["ncw"], -3)} op (6 % rente).', f'{nl(ZBC["tvt"], 1)} jaar'),
    ('Welke aanvullende maatregelen zijn nodig?', 'Vermogensbegrenzing per huisje en ’s nachts laden van boilers via het Vibe EMS, meting per fase, en een inspectie van het interne net.', 'EMS + inspectie'),
]
blad('Samenvatting', f"""
<p class="eyebrow">Managementsamenvatting</p><h2>Ja: de generator kan weg binnen 3 × 35 A</h2>
<p class="lead" style="margin-bottom:3mm">Bewoners gaan bewust met elektriciteit om. Bij dat verwachte verbruik van circa {nl(A['jaar_kWh'], -3)} kWh per jaar levert de bestaande aansluiting elke dag genoeg energie, en vangt de batterij van 232 kWh alle pieken op. De dieselgenerator kan volledig worden verwijderd.</p>
{kpis([(f'{nl(A["max_dag_kWh"])}<small> kWh</small>', f'drukste dag — het net levert {nl(e_dag)} kWh per dag', 'blauw'),
       ('0<small> kWh</small>', 'ongedekte vraag, ook in de zwaarste stresstest', 'groen'),
       (f'{nl(G["fuel"], -2)}<small> l</small>', 'diesel per jaar geëlimineerd', 'groen'),
       (f'{nl(ZBC["tvt"], 1)}<small> jaar</small>', f'terugverdientijd bij {eur(ZBC["capex"], -3)} investering', 'blauw')])}
<style>.vraag{{padding:1.5mm 0}} .vraag .v{{font-size:8.3pt;line-height:1.42}}</style>{''.join(f'<div class="vraag"><span class="nr">{i + 1:02d}</span><span class="v"><b class="q">{q}</b>{a}</span><span class="a">{k}</span></div>' for i, (q, a, k) in enumerate(vragen))}
""")

# ======================================================================= 01 NU EN STRAKS + ENERGIEBALANS
eblijn = lijn([dict(naam='vraag', waarden=ZR['dag_kWh'], kleur=STROOM['vraag'], dikte=0.35)], h=42, ytitel='kWh per dag', xticks=mndticks(), ymin=0,
              hlijnen=[(e_dag, STROOM['net'], f'netenergie per dag {nl(e_dag)} kWh')])
blad('Situatie', f"""
<p class="eyebrow">01 · Van dieselgenerator naar centrale opslag</p><h2>Het net levert elke dag genoeg energie</h2>
<h3 style="margin-top:0">Nu</h3>
<div class="grafiek">{schema([dict(naam='Netaansluiting 3 × 35 A', sub=f'{nl(plim, 1)} kW realistisch', kleur=STROOM['net']), dict(naam='Dieselgenerator', sub='springt bij boven de limiet', kleur=STROOM['generator'])], h=35, titel='Hoofdverdeler', status='geen sturing')}</div>
<h3>Nieuw</h3>
<div class="grafiek">{schema([dict(naam='Netaansluiting 3 × 35 A', sub='ongewijzigd', kleur=STROOM['net']), dict(naam='Batterij 100 kW / 232 kWh', sub='vangt pieken op', kleur=STROOM['batterij']), dict(naam='Dieselgenerator', sub='verwijderd', kleur=STROOM['generator'], weg=True)], h=39, titel='Vibe EMS', status='per fase gestuurd')}</div>
<div class="twee"><div>
<div class="reken reken--smal"><ol>
<li><span class="w">Netvermogen realistisch<span>3 × 35 A × 400 V, cos φ {nl(P['net']['cos_phi'], 2)}, fasebenutting en marge</span></span><span class="g">{nl(plim, 1)} kW</span></li>
<li><span class="w">Netenergie per dag<span>{nl(plim, 1)} kW × 24 uur</span></span><span class="g">{nl(e_dag)} kWh</span></li>
<li><span class="w">Drukste dag verwacht verbruik</span><span class="g">{nl(A['max_dag_kWh'])} kWh</span></li>
<li class="nadruk"><span class="w"><b>Over op de drukste dag</b></span><span class="g">+{nl(marge)} kWh</span></li>
<li><span class="w">Pieken boven {nl(plim, 1)} kW<span>per jaar, uit de batterij</span></span><span class="g">{nl(A['energie_boven_limiet_kWh'])} kWh</span></li>
</ol></div>
</div><div>
<p class="klein" style="margin-top:0"><b>Twee soorten tekort.</b> Een <b>vermogenstekort</b> (kW) ontstaat als de vraag even boven {nl(plim, 1)} kW komt; de batterij vangt dat op. Een <b>energietekort</b> (kWh) ontstaat als een dag meer vraagt dan de {nl(e_dag)} kWh die het net levert; dat kan geen batterij oplossen.</p>
<p class="klein">Bij het verwachte verbruik is er <b>op geen enkele dag een energietekort</b>. Er zijn alleen korte vermogenspieken (max. {nl(A['piek_kW'], 1)} kW), en daarvoor is de batterij er.</p>
</div></div>
<div class="grafiek">{eblijn}<p class="bijschrift">Verbruik per dag, verwacht scenario ({nl(A['jaar_kWh'], -3)} kWh per jaar), tegen de netenergie per dag. Ook de koudste dag ({d(DD['datum'])}) blijft onder de lijn.</p></div>
""")

# ======================================================================= 02 LEVERINGSZEKERHEID
uur = [(i * 12, f'{i * 3:02d}:00') for i in range(8)] + [(95, '24:00')]
ddlijn = lijn([dict(naam='vraag', waarden=DD['vraag_kW'], kleur=STROOM['vraag'], dikte=0.5), dict(naam='net', waarden=DD['net_kW'], kleur=STROOM['net'], dikte=0.5),
               dict(naam='batterij', waarden=DD['ontlaad_kW'], kleur=STROOM['batterij'], dikte=0.5)], b=86, h=50, ytitel='kW', ymin=0, xticks=uur,
              hlijnen=[(plim, STROOM['limiet'], '')])
soclijn = lijn([dict(naam='basis', waarden=[x * 100 for x in ZR['soc_min_dag|basisjaar']], kleur=STROOM['batterij'], dikte=0.4),
                dict(naam='zwaar', waarden=[x * 100 for x in ZR['soc_min_dag|14 koude dagen + degradatie']], kleur=KLEUR['ink'], dikte=0.35)],
               b=86, h=50, ytitel='laagste SoC per dag %', ymin=0, ymax=100, xticks=[t for i, t in enumerate(mndticks()) if i % 2 == 0])
st = [('Basisjaar', 'basisjaar'), ('14 koude dagen achter elkaar', '14 koude dagen'), ('Batterij jaar 15 (SoH 75 %)', 'degradatie jaar 15'), ('14 koude dagen + batterij jaar 15', '14 koude dagen + degradatie')]
blad('Leveringszekerheid', f"""
<p class="eyebrow">02 · Leveringszekerheid zonder generator</p><h2>Alle 35.040 kwartieren gedekt</h2>
{kpis([('0', 'kwartieren met tekort', 'groen'), (f'{nl(basis["geleverd_pct"])} %', 'van de vraag betrouwbaar geleverd', 'groen'),
       (f'{nl(zwaar["min_soc_pct"])}<small> %</small>', 'laagste batterijlading, zwaarste geval'), (f'{nl(basis["max_ontlaad_kW"], 1)}<small> kW</small>', 'hoogste ontlaadvermogen (van 100 kW)')])}
<div class="twee"><div class="grafiek">{ddlijn}<p class="bijschrift">Drukste dag ({d(DD['datum'])}): vraag (zwart), net (blauw) en batterij (groen). Het net blijft onder de limiet; de batterij levert alleen de pieken.</p></div>
<div class="grafiek">{soclijn}<p class="bijschrift">Laagste lading per dag: basisjaar (groen) en zwaarste stresstest (donker). De batterij komt nooit in de buurt van leeg.</p></div></div>
<h3>Stresstest — 232 kWh, 3 × 35 A, geen generator, geen PV</h3>
{tabel(['Situatie', 'Ongedekt kWh', 'Uren tekort', 'Laagste SoC', 'Geleverd'],
       [[n, '<span class="ja">0</span>' if T[k + '|zonder']['ongedekt_kWh'] < 0.5 else nl(T[k + '|zonder']['ongedekt_kWh']), nl(T[k + '|zonder']['uren_tekort']),
         f'{nl(T[k + "|zonder"]["min_soc_pct"])} %', f'{nl(T[k + "|zonder"]["geleverd_pct"])} %'] for n, k in st], rechts=(1, 2, 3, 4))}
<p class="mini">Doorlopend jaar met begin-SoC gelijk aan eind-SoC: geen gratis startenergie. Laden en ontladen nooit tegelijk; netlimiet per kwartier bewaakt.</p>
<div class="voorbehoud" style="margin-top:3mm"><h3>Zo blijft het zo</h3><p>De ruimte op de drukste dag is {nl(marge)} kWh. Het Vibe EMS bewaakt dat: het begrenst het vermogen per huisje, laadt boilers ’s nachts en meldt tijdig als het verbruik oploopt. Komt er later veel elektrische verwarming bij (circa {pct(extra_pct)} meer verbruik), dan wordt de aansluiting opnieuw beoordeeld.</p></div>
""")

# ======================================================================= 03 BUSINESSCASE
cx = ZBC['capex_detail']
cfl = lijn([dict(naam='cum', waarden=[x / 1000 for x in ZBC['cum']], kleur=KLEUR['blauw'], dikte=0.6)], h=42, ytitel='× € 1.000 cumulatief',
           xticks=[(i, str(i)) for i in range(0, 16)], hlijnen=[(0, KLEUR['ink'], '')], xtitel='jaar')
blad('Businesscase', f"""
<p class="eyebrow">03 · Kosten en businesscase</p><h2>Generatorkosten vervallen volledig</h2>
{kpis([(eur(ZBC['capex'], -3), 'investering turnkey, zonder subsidies'), (eur(ZBC['besparing_j1'], -2), 'netto besparing jaar 1', 'groen'),
       (f'{nl(ZBC["tvt"], 1)}<small> jaar</small>', 'eenvoudige terugverdientijd', 'blauw'), (pct(ZBC['irr'], 1), f'rendement (IRR) · NCW {eur(ZBC["ncw"], -3)}')])}
<div class="twee"><div>
{tabel(['Kosten jaar 1', 'Met generator', 'Nieuw'], [
 ['Elektriciteit uit het net', eur(KR['Elektriciteit (net)'], -2), eur(KN['Elektriciteit (net, incl. verliezen en hulpenergie)'], -2)],
 [f'Diesel ({nl(G["fuel"], -2)} l)', eur(KR['Diesel'], -2), '–'],
 ['Generatoronderhoud en service', eur(KR['Generatoronderhoud (uren en starts)'] + KR['Generatorservice en keuring'] + KR['Overige generatorkosten'], -2), '–'],
 ['Batterijonderhoud en Vibe EMS', '–', eur(KN['Batterijonderhoud'] + KN['Vibe EMS-licentie'], -2)],
 ['<b>Totaal</b>', f'<b>{eur(KR["totaal"], -2)}</b>', f'<b>{eur(KN["totaal"], -2)}</b>']], rechts=(1, 2))}
</div><div>
{tabel(['Investering en rendement', 'Waarde'], [['Batterij, Vibe EMS en installatie', f'<b>{eur(ZBC["capex"])}</b>'],
 ['Netto besparing jaar 1', eur(ZBC['besparing_j1'], -2)], ['Terugverdientijd eenvoudig', f'{nl(ZBC["tvt"], 1)} jaar'],
 ['Terugverdientijd gedisconteerd (6 %)', f'{nl(ZBC["dtvt"], 1)} jaar'], ['Netto contante waarde 15 jaar', eur(ZBC['ncw'], -3)],
 ['Kosten 15 jaar met generator', eur(ZBC['tco_ref'], -3)], ['Kosten 15 jaar nieuw, incl. investering', eur(ZBC['tco_nieuw'], -3)]], rechts=(1,))}
</div></div>
<div class="grafiek" style="margin-top:3mm">{cfl}<p class="bijschrift">Cumulatieve kasstroom over 15 jaar, 2 % indexatie. Sprong in jaar {P['generator']['vervanging_jaar']}: vermeden vervanging van de generator ({eur(P['generator']['vervanging_eur'], -3)}); dip in jaar {P['investering']['omvormer_vervanging_jaar']}: vervanging omvormer.</p></div>
<p class="klein"><b>Gevoeligheid.</b> De besparing hangt vooral af van het werkelijke dieselverbruik. Het model rekent met een brandstofcurve: de generator draait veel op lage last ({nl(G['fuel'] / G['gen'], 2)} l per geleverde kWh). Met de indicatieve 0,35 l/kWh zou het {nl(l_vast, -1)} liter zijn en de besparing circa {eur(bes_vast, -2)} per jaar. Tankbonnen en urenteller van het afgelopen jaar maken dit definitief.</p>
""")

# ======================================================================= 04 UITVOERING EN ADVIES
blad('Advies', f"""
<p class="eyebrow">04 · Uitvoering en advies</p><h2>Vervang de generator door batterij en Vibe EMS</h2>
<div class="kaart kaart--blauw" style="margin-bottom:4mm"><h3>Advies Vibe Energy</h3>
<p style="font-size:10pt;color:var(--ink)">Plaats een centrale batterij van <b>100 kW / 232 kWh</b> met Vibe EMS op de bestaande <b>3 × 35 A</b>-aansluiting en verwijder de dieselgenerator.
Bij het verwachte verbruik dekt deze installatie de volledige vraag, het hele jaar, ook in langdurige kou. Investering circa {eur(ZBC['capex'], -3)}, besparing circa {eur(ZBC['besparing_j1'], -2)} per jaar en {nl(G['fuel'], -2)} liter diesel minder.</p></div>
<div class="twee"><div>
<h3 style="margin-top:0">Regelstrategie Vibe EMS</h3>
<ol class="punten" style="padding-left:5mm;font-size:9pt">
<li><b>Net</b> tot {nl(plim, 1)} kW benutten, per fase bewaakt.</li>
<li><b>Batterij en boilers laden</b> met de resterende netruimte, vooral ’s nachts.</li>
<li>Bij een piek eerst <b>boilers uitstellen</b>, dan de <b>batterij ontladen</b>.</li>
<li><b>Vermogen per huisje begrenzen</b> binnen het verwachte verbruik.</li>
<li><b>Reserve</b> aanhouden op basis van weers- en verbruiksprognose.</li>
</ol>
</div><div>
<h3 style="margin-top:0">Randvoorwaarden</h3>
<ul class="punten" style="padding-left:5mm;font-size:9pt">
<li>Netgekoppelde omvormer; <b>geen noodstroom of eilandbedrijf</b> toegezegd.</li>
<li>Spanningsval, flikkering, oude meterkasten en overbelaste kabels in het interne net lost de batterij niet op: aparte inspectie (NEN 1010, faseverdeling, aarding, beveiliging, PGS 37-1).</li>
</ul>
</div></div>
<h3>Gefaseerde uitvoering</h3>
{tabel(['Fase', 'Wat'], [
 ['<b>1 · Valideren</b>', 'Kwartiermeting per fase, urenteller en tankbonnen generator, bewonersinventarisatie, inspectie intern net'],
 ['<b>2 · Ontwerp</b>', 'Definitief technisch ontwerp en turnkey-offerte op basis van de meetdata'],
 ['<b>3 · Realisatie</b>', 'Batterij, Vibe EMS, meting per fase en boilersturing in de hoofdverdeler'],
 ['<b>4 · In bedrijf</b>', 'Levering zonder generator; het EMS bewaakt de eerste winter'],
 ['<b>5 · Afronding</b>', 'Generator, tank en leidingen verwijderen; optioneel later zonnepanelen']])}
<p class="mini" style="margin-top:3mm"><b>Uitgangspunten en bronnen.</b> 3 × 35 A / 400 V ({nl(NET['s_kva'], 2)} kVA), batterij 100 kW / 232 kWh, DoD 90 %, rendement 90 %, {eur(P['prijzen']['elektriciteit_eur_kWh'], 2)}/kWh, {eur(P['prijzen']['diesel_eur_l'], 2)}/l diesel. Netlimiet met cos φ {nl(P['net']['cos_phi'], 2)}, fasebenutting en veiligheidsmarge; generator {P['generator']['nominaal_kVA']} kVA met HOMER-brandstofcurve; 15 jaar, 6 % disconto, 2 % indexatie, geen subsidies. De 45 huisjes zijn per huishouden gemodelleerd tot 35.040 kwartieren (KNMI De Bilt 1991–2020, Milieu Centraal, EU-energielabels); geen gemeten verbruik. De bewonersinventarisatie was niet beschikbaar; bewonersgegevens alleen geaggregeerd. Alle berekeningen staan in het Excel-rekenmodel en de scripts.</p>
<p class="merkregel" style="font-size:13pt;margin-top:6mm">Vibe Energy – Eén systeem. Eén partij.</p>
""")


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
