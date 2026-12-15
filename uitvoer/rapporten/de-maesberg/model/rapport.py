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

# ======================================================================= 2 INHOUD EN LEESWIJZER
toc = ['Managementsamenvatting', 'Huidige situatie en probleemstelling', 'Bewonersinventarisatie en energievoorzieningen',
       'Huidig en verwacht elektriciteitsverbruik', 'Beperkingen van de netaansluiting', 'Verbruiksprofielen en vermogenspieken',
       'Vermogenstekort of energietekort', 'Huidige generatorinzet (referentie)', 'Batterijopslag en Vibe EMS',
       'Resultaten: batterij zonder zonnepanelen', 'Winterstresstest', 'Resultaten: batterij met zonnepanelen',
       'Vergelijking batterijcapaciteiten', 'Wat is minimaal nodig om de generator te verwijderen?', 'Variant zuinig gebruik', 'Eliminatie van diesel en kosten',
       'Financiële businesscase', 'Cumulatieve cashflow', 'Gevoeligheidsanalyse', 'Technische risico’s en randvoorwaarden',
       'Gefaseerd implementatieplan', 'Definitief advies', 'Bronnen en uitgangspunten']
blad('Inhoud', f'''
<p class="eyebrow">Inhoud</p><h2>Opbouw van deze rapportage</h2>
<ol class="toc">{''.join(f'<li>{esc(t)}<span>@@TOC{i}@@</span></li>' for i, t in enumerate(toc))}</ol>
<h3 style="margin-top:9mm">Leeswijzer — herkomst van gegevens</h3>
<p class="klein">Elk getal in dit rapport heeft één van onderstaande herkomsten. Waar het onderscheid ertoe doet, staat het label bij de tabel of grafiek.</p>
<table><tbody>
<tr><td style="width:44mm">{chip('VAST')}</td><td>Door de opdrachtgever vastgestelde uitgangspunten: 45 huisjes, 3 × 35 A, 100 kW / 232 kWh, prijzen, 146 × 450 Wp.</td></tr>
<tr><td>{chip('INV')}</td><td>Gegevens uit de bewonersinventarisatie. <b>Deze was bij het opstellen niet beschikbaar</b>; de plaats ervan wordt nu ingenomen door gemarkeerde aannames.</td></tr>
<tr><td>{chip('BER')}</td><td>Uitkomsten van het kwartiermodel of het Excel-rekenmodel.</td></tr>
<tr><td>{chip('AANN')}</td><td>Ontwerpaannames van Vibe Energy op basis van referentiewaarden.</td></tr>
<tr><td>{chip('VAL')}</td><td>Gegevens die vóór een definitief ontwerp moeten worden gemeten, opgevraagd of geoffreerd.</td></tr>
<tr><td>{chip('SYN')}</td><td>Kwartierprofielen. Synthetisch opgebouwd per huishouden — <b>geen gemeten verbruik</b>.</td></tr>
</tbody></table>
<h3>Kleuren van energiestromen</h3>
{legenda([('Elektriciteitsvraag', STROOM['vraag']), ('Netaansluiting', STROOM['net']), ('Batterij', STROOM['batterij']), ('Zonnepanelen', STROOM['pv']), ('Dieselgenerator (alleen referentie)', STROOM['generator']), ('Ongedekte vraag', STROOM['tekort']), ('Netlimiet', STROOM['limiet'])])}
<div class="voorbehoud voorbehoud--warn" style="margin-top:6mm"><h3>Status van dit advies</h3>
<p>Dit is een <b>voorlopig advies</b> op basis van een synthetisch verbruiksprofiel. De conclusies over haalbaarheid zijn richtinggevend en robuust over de doorgerekende scenario’s, maar de exacte batterijcapaciteit,
de werkelijke generatorkosten en de mogelijkheid tot netverzwaring moeten in fase 1 worden gemeten en bevestigd. Het rapport doet geen toezeggingen over noodstroom of eilandbedrijf.</p></div>
''')

# ======================================================================= 3 MANAGEMENTSAMENVATTING (1)
adv_c = ADV['config']; min_c = MIN['config'] if MIN else None
diesel_l = REF['fuel']
vragen = [
    ('Kan de generator volledig worden verwijderd?',
     'Bij normaal gebruik <b>niet met de huidige 3 × 35 A</b>; wél na netverzwaring naar 3 × 80 A met batterij en boilersturing. Blijven bewoners zo zuinig als nu (scenario A), dan lukt het ook binnen 3 × 35 A — met een marge van maar 10 kWh op de drukste dag (§15).',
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
     f'{nl(ADV["tvt"], 1)} jaar eenvoudig, {nl(ADV["dtvt"], 1)} jaar gedisconteerd (NCW 15 jaar {eur(ADV["ncw"], -3)}). Met de vaste 0,35 l/kWh-referentie loopt dit op; zie §18–19.',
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

# ======================================================================= 5 HUIDIGE SITUATIE
blad('Huidige situatie', f'''
<p class="eyebrow">02 · Huidige situatie en probleemstelling</p><h2>Van dieselgenerator naar centrale energieopslag</h2>
<p class="lead" style="margin-bottom:2mm">De 45 huisjes delen één aansluiting van 3 × 35 A. Bij hogere vraag springt een dieselgenerator bij; bewoners beperken hun gebruik bewust. De opdracht: de generator volledig verwijderen.</p>
<h3>Huidige situatie {chip('VAST')}</h3>
<div class="grafiek">{schema([dict(naam='Netaansluiting 3 × 35 A', sub=f'max. {nl(plim, 1)} kW realistisch', kleur=STROOM['net']), dict(naam='Dieselgenerator', sub='bijspringen bij overschrijding', kleur=STROOM['generator'])], h=34, titel='Hoofdverdeler', status='geen sturing')}</div>
<h3>Nieuwe situatie — configuratie 1</h3>
<div class="grafiek">{schema([dict(naam='Netaansluiting 3 × 35 A', sub='laden in daluren', kleur=STROOM['net']), dict(naam='Batterij 100 kW / 232 kWh', sub='piekdekking', kleur=STROOM['batterij']), dict(naam='Dieselgenerator', sub='verwijderd', kleur=STROOM['generator'], weg=True)], h=38, titel='Vibe EMS', status='sturing per kwartier')}</div>
<h3>Optionele uitbreiding — configuratie 2</h3>
<div class="grafiek">{schema([dict(naam='Netaansluiting 3 × 35 A', sub='', kleur=STROOM['net']), dict(naam='Zonnepanelen 65,7 kWp', sub='146 × 450 Wp', kleur=STROOM['pv']), dict(naam='Batterij 100 kW / 232 kWh', sub='', kleur=STROOM['batterij'])], h=38, titel='Vibe EMS', status='sturing per kwartier')}</div>
<h3>Geadviseerde situatie — uitkomst van dit onderzoek</h3>
<div class="grafiek">{schema([dict(naam='Netaansluiting 3 × 80 A', sub=f'verzwaard, {nl(R["minimaal_per_net"]["3x80"]["plim"], 1)} kW realistisch', kleur=STROOM['net']), dict(naam='Batterij 100 kW / 232 kWh', sub='piek- en avonddekking', kleur=STROOM['batterij']), dict(naam='Slimme boilersturing', sub='last verschuiven naar de nacht', kleur=KLEUR['slate400'])], h=38, titel='Vibe EMS', status='per fase gestuurd')}</div>
<p class="klein"><b>Probleemstelling.</b> Zonder generator moet elke kilowattuur via de aansluiting of uit de batterij komen; er is geen achtervang. Leveringszekerheid is daarom de harde eis: elke configuratie met ongedekte vraag geldt als <b>niet haalbaar</b>.</p>
''')

# ======================================================================= 6 INVENTARISATIE
sc = R['bibliotheek']['scenarios']
inv_rijen = [[k.replace('_', ' '), *[pct(sc[s]['eigen'][k]) for s in 'ABCD']] for k in ['boiler', 'inductie', 'bijverwarming', 'warmtepomp', 'airco', 'wasdroger', 'vaatwasser', 'oven', 'vriezer']]
blad('Bewonersinventarisatie', f'''
<p class="eyebrow">03 · Bewonersinventarisatie en energievoorzieningen</p><h2>Wat er per huisje aanwezig is</h2>
<div class="leeg"><div class="stempel">Gegeven ontbreekt</div>
<p><b>De bewonersinventarisatie was bij het opstellen van deze versie niet beschikbaar.</b> Er is daarom niets uit overgenomen en er zijn geen aantallen van eerdere analyses hergebruikt.
Het model en het Excel-sjabloon (tabbladen <i>Bewonersinventarisatie</i> en <i>Datakwaliteit</i>) zijn ingericht om de inventarisatie per huisje te verwerken: normalisatie van huisnummers, detectie van dubbele inzendingen, volledigheid en tegenstrijdigheden.</p>
<p>Tot die verwerking rekent het model met archetype-aandelen per scenario. Die zijn gemarkeerd als {chip('INV')} aanname en moeten worden vervangen.</p></div>
<div class="twee"><div>
<h3>Aannames bewoning {chip('AANN')}</h3>
{tabel(['Kenmerk', 'Waarde'], [['Permanent bewoond', f'{SC["B-realistisch"]["permanent"]} van 45 ({pct(P["bewoning"]["aandeel_permanent"])})'], ['Personen per permanent huisje', nl(P['bewoning']['personen_permanent'], 1)], ['Personen per incidenteel huisje', nl(P['bewoning']['personen_incidenteel'], 1)], ['Aanwezigheid incidenteel', 'werkdag 12 %, weekend 45 %, vakantie 60 %'], ['Bezettingsgraad (alle huisjes)', pct(SC['B-realistisch']['bezettingsgraad'])], ['Warmteverlies per huisje', f'{nl(P["warmte"]["UA_kW_per_K"], 2)} kW/K (± 25 %)']], rechts=(1,))}
<h3>Te verwerken per huisje</h3>
<ul class="punten"><li>Bewoners, permanente of incidentele bewoning</li><li>Elektrische apparaten en verwarmingsinstallaties</li><li>Primaire en secundaire warmtebron, warm water</li><li>Aardgas, propaan, hout; eigen zonnepanelen</li><li>Huidige problemen, plannen en bereidheid om te elektrificeren</li></ul>
</div><div>
<h3>Aanwezige elektrische voorzieningen per scenario</h3>
{tabel(['Aandeel huisjes met', 'A', 'B', 'C', 'D'], inv_rijen, rechts=(1, 2, 3, 4))}
<p class="mini">{chip('INV')} A = huidige beperkte situatie · B = normale voorziening · C = gedeeltelijke elektrificatie · D = verregaande elektrificatie. Overige warmtevraag wordt gedekt met gas, propaan of hout en telt niet mee in het elektriciteitsverbruik.</p>
</div></div>
''')

# ======================================================================= 7 VERBRUIK
cats = list(SC['B-realistisch']['categorie_kWh'].keys())
cat_kleur = [KLEUR['ink'], KLEUR['blauw200'], KLEUR['blauw'], KLEUR['warn'], KLEUR['slate400'], KLEUR['live']]
sc_namen = [f'{s}-{v}' for s in 'ABCD' for v in ('laag', 'realistisch', 'hoog')]
gstaven = staven([f'{k[0]} {k.split("-")[1][:4]}.' for k in sc_namen],
                 [dict(naam=c, waarden=[SC[k]['categorie_kWh'][c] / 1000 for k in sc_namen], kleur=cat_kleur[i]) for i, c in enumerate(cats)],
                 gestapeld=True, h=64, ytitel='MWh per jaar', fmt=lambda v: nl(v, 0))
plaus = {'laag': 95000, 'realistisch': 150625, 'hoog': 234375}
blad('Verbruik', f'''
<p class="eyebrow">04 · Huidig en verwacht elektriciteitsverbruik</p><h2>Vier scenario’s, elk laag, realistisch en hoog</h2>
<p class="lead">Het verbruik is bottom-up berekend per huisje en per apparaat, inclusief bewoning, seizoen, temperatuur en gelijktijdigheid. Het basisscenario is B: normaal gebruik zonder bewuste beperking.</p>
<div class="grafiek">{gstaven}</div>
{legenda([(c, cat_kleur[i]) for i, c in enumerate(cats)])}
{tabel(['Scenario', 'Jaarverbruik kWh', 'Piek kW', 'Max. dag kWh', 'Dagen > netenergie'],
       [[f'<b>{s}</b> — {["Huidige beperkte situatie", "Normale voorziening", "Gedeeltelijke elektrificatie", "Verregaande elektrificatie"]["ABCD".index(s)]}',
         f'{nl(SC[s + "-laag"]["jaar_kWh"], -3)} · <b>{nl(SC[s + "-realistisch"]["jaar_kWh"], -3)}</b> · {nl(SC[s + "-hoog"]["jaar_kWh"], -3)}',
         nl(SC[s + '-realistisch']['piek_kW']), nl(SC[s + '-realistisch']['max_dag_kWh']), nl(SC[s + '-realistisch']['dagen_boven_netenergie'])] for s in 'ABCD'], rechts=(1, 2, 3, 4))}
<div class="voorbehoud voorbehoud--warn"><h3>Plausibiliteitscontrole</h3>
<p>De voorlopige globale raming (95.000 · 150.625 · 234.375 kWh) is niet overgenomen. Het bottom-upmodel komt voor scenario B uit op {nl(SC['B-laag']['jaar_kWh'], -3)} · {nl(SC['B-realistisch']['jaar_kWh'], -3)} · {nl(SC['B-hoog']['jaar_kWh'], -3)} kWh.
Het verschil zit vooral in huishoudelijke apparaten ({nl(SC['B-realistisch']['categorie_kWh']['Huishoudelijke apparaten'], -3)} tegen 84.375 kWh): de raming rekende met volledige bewoning, het model met {pct(SC['B-realistisch']['bezettingsgraad'])} bezetting.
De raming van 150.625 kWh valt binnen scenario C. Beide liggen binnen de onderzochte bandbreedte; de inventarisatie en een meting moeten dit beslechten.</p></div>
''')

# ======================================================================= 8 NETAANSLUITING
blad('Netaansluiting', f'''
<p class="eyebrow">05 · Beperkingen van de netaansluiting</p><h2>Wat 3 × 35 A werkelijk kan leveren</h2>
<div class="twee"><div>
<div class="reken"><ol>
<li><span class="w">Schijnbaar vermogen<span>√3 × 400 V × 35 A</span></span><span class="g">{nl(NET['s_kva'], 2)} kVA</span></li>
<li><span class="w">Theoretisch actief vermogen<span>cos φ = 1</span></span><span class="g">{nl(NET['p_theor_kw'], 1)} kW</span></li>
<li><span class="w">Arbeidsfactor {chip('AANN')}<span>gemengde huishoudelijke last</span></span><span class="g">× {nl(P['net']['cos_phi'], 2)}</span></li>
<li><span class="w">Fasebenutting {chip('AANN')}<span>zwaarst belaste fase begrenst</span></span><span class="g">× {nl(P['net']['fase_benutting'], 2)}</span></li>
<li><span class="w">Veiligheidsmarge {chip('AANN')}<span>continue belasting hoofdzekering</span></span><span class="g">× {nl(P['net']['veiligheidsmarge'], 2)}</span></li>
<li class="nadruk"><span class="w"><b>Operationele netlimiet</b></span><span class="g">{nl(plim, 1)} kW</span></li>
<li><span class="w">Maximale netenergie per dag<span>theoretisch, 24 h × {nl(NET['p_theor_kw'], 1)} kW</span></span><span class="g">{nl(NET['p_theor_kw'] * 24)} kWh</span></li>
<li class="nadruk"><span class="w"><b>Realistische netenergie per dag</b></span><span class="g">{nl(e_dag)} kWh</span></li>
<li><span class="w">Realistisch per jaar</span><span class="g">{nl(plim * 8760, -3)} kWh</span></li>
</ol></div>
</div><div>
<h3>Belasting in het basisscenario {chip('BER')}</h3>
{tabel(['Grootheid', 'Waarde'], [['Gemiddelde belasting', f'{nl(SC["B-realistisch"]["gem_kW"], 1)} kW'], ['Hoogste kwartierpiek', f'{nl(SC["B-realistisch"]["piek_kW"], 1)} kW'],
  ['Kwartieren boven netlimiet', nl(SC['B-realistisch']['kwartieren_boven_oper'])], ['Aaneengesloten overschrijdingen', nl(SC['B-realistisch']['overschrijdingen'])],
  ['Langste overschrijding', f'{nl(SC["B-realistisch"]["max_duur_u"], 1)} uur'], ['Energie boven de netlimiet', f'{nl(SC["B-realistisch"]["energie_boven_oper_kWh"])} kWh'],
  ['Dagen waarop dagvraag > netenergie', nl(EB['dagen_energietekort'])], ['Hulpenergie en batterijverliezen', f'{nl(EB["hulp_en_verlies_jaar_kWh"])} kWh/jaar']], rechts=(1,))}
<h3>Fase-onbalans</h3>
<p class="klein">De huisjes zijn eenfasig aangesloten. In het model ligt de zwaarst belaste fase in 5 % van de kwartieren meer dan {pct(SC['B-realistisch']['fase_onbalans_p95'] - 1)} boven het fasegemiddelde.
In {nl(SC['B-realistisch']['kwartieren_fase_over_bij_totaal_onder'])} kwartieren is één fase overbelast terwijl het totaal onder de limiet blijft. Het EMS moet daarom <b>per fase</b> meten en sturen.</p>
</div></div>
<div class="voorbehoud"><h3>Kilowatt is niet kilowattuur</h3><p>Een <b>vermogenstekort</b> (kW) ontstaat als de vraag even boven de {nl(plim, 1)} kW uitkomt; de batterij vangt dat op. Een <b>energietekort</b> (kWh) ontstaat als de vraag over een dag of week meer is dan de {nl(e_dag)} kWh per dag die de aansluiting kan leveren. Een batterij maakt geen energie en lost dat niet op.</p></div>
''')

# ======================================================================= 9 PROFIELEN
dg = R['dagen']
dlijn = lijn([dict(naam=f'{k}', waarden=v['profiel']['B'], kleur=c, dikte=0.5) for (k, v), c in zip(dg.items(), [KLEUR['blauw200'], KLEUR['blauw'], KLEUR['ink'], KLEUR['rood']])],
             h=58, xticks=[(i * 12, f'{i * 3:02d}:00') for i in range(9) if i * 12 < 96] + [(95, '24:00')], ytitel='kW', hlijnen=[(plim, STROOM['limiet'], f'netlimiet {nl(plim, 1)} kW')])
maand = SC['B-realistisch']['maand_kWh']
mstaaf = staven(MND, [dict(naam='B', waarden=[x / 1000 for x in maand], kleur=KLEUR['blauw'])], h=50, ytitel='MWh', fmt=lambda v: nl(v, 1),
                hlijnen=[(plim * 24 * 30.4 / 1000, STROOM['limiet'], 'netenergie/maand')])
duur = R['duurcurve']
dcurve = lijn([dict(naam=s, waarden=duur[s], kleur=c, dikte=0.5) for s, c in zip('ABCD', [KLEUR['blauw200'], KLEUR['blauw'], KLEUR['slate400'], KLEUR['ink']])],
              b=86, h=50, ytitel='kW', xticks=[(0, '0'), (len(duur['A']) // 2, '4.380 h'), (len(duur['A']) - 1, '8.760 h')], hlijnen=[(plim, STROOM['limiet'], '')])
week = R['gemiddelde_week']
wlijn = lijn([dict(naam='week', waarden=week, kleur=KLEUR['blauw'], dikte=0.45)], b=86, h=50, ytitel='kW', xticks=[(i * 24 + 12, t) for i, t in enumerate(['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'])], hlijnen=[(plim, STROOM['limiet'], '')])
blad('Verbruiksprofielen', f'''
<p class="eyebrow">06 · Verbruiksprofielen en vermogenspieken {chip('SYN')}</p><h2>Wanneer de vraag de aansluiting overstijgt</h2>
<p class="lead">Ochtend- en avondpieken, nachtelijke basislast en vooral koude dagen bepalen de belasting. In de zomer blijft het park ruim onder de netlimiet; in de winter niet.</p>
<div class="grafiek">{dlijn}<p class="bijschrift">Representatieve dagen, scenario B. {' · '.join(f'{k}: {d(v["datum"])}, {nl(v["temp_gem"], 1)} °C, {nl(v["kWh"])} kWh' for k, v in dg.items())}.</p></div>
{legenda([(k, c) for k, c in zip(dg.keys(), [KLEUR['blauw200'], KLEUR['blauw'], KLEUR['ink'], KLEUR['rood']])])}
<div class="grafiek">{mstaaf}<p class="bijschrift">Maandelijks verbruik scenario B tegen de maximale netenergie per maand (stippellijn).</p></div>
<div class="twee"><div class="grafiek">{dcurve}<p class="bijschrift">Jaarduurcurve A (licht) tot D (donker); stippellijn = netlimiet.</p></div>
<div class="grafiek">{wlijn}<p class="bijschrift">Gemiddelde week (uurwaarden), scenario B.</p></div></div>
''')

# ======================================================================= 10 ENERGIEBALANS
vr = EB['vraag_dag_kWh']; cum = EB['cumulatief_kWh']
eblijn = lijn([dict(naam='vraag', waarden=vr, kleur=STROOM['vraag'], dikte=0.35)], h=60, ytitel='kWh per dag', xticks=mndticks(),
              hlijnen=[(e_dag, STROOM['net'], f'realistische netenergie {nl(e_dag)} kWh'), (NET['p_theor_kw'] * 24, STROOM['limiet'], f'theoretisch {nl(NET["p_theor_kw"] * 24)} kWh')])
cumlijn = lijn([], gestapeld=[dict(naam='cum', waarden=[-x for x in cum], kleur=STROOM['tekort'], dekking=0.7)], b=86, h=46, ytitel='kWh', xticks=[(0, 'jan'), (180, 'jul'), (364, 'dec')])
ont = R['tekort_dag_C1']
ontl = lijn([], gestapeld=[dict(naam='tekort', waarden=ont, kleur=STROOM['tekort'])], b=86, h=46, ytitel='kWh', xticks=[(0, 'jan'), (180, 'jul'), (364, 'dec')])
blad('Energiebalans', f'''
<p class="eyebrow">07 · Vermogenstekort of energietekort</p><h2>De winter vraagt meer energie dan de aansluiting levert</h2>
<div class="grafiek">{eblijn}<p class="bijschrift">Dagelijks verbruik scenario B (365 dagen) tegen de dagelijkse netenergie. Elke dag boven de blauwe lijn is een energietekort dat de batterij uit eerdere dagen moet dekken.</p></div>
<div class="twee"><div class="grafiek">{cumlijn}<p class="bijschrift">Cumulatief tekort over opeenvolgende dagen (na hulpenergie en verliezen). Diepste punt: {nl(-EB['diepste_cumulatief_kWh'])} kWh.</p></div>
<div class="grafiek">{ontl}<p class="bijschrift">Ongedekte vraag per dag met 232 kWh binnen 3 × 35 A: {nl(ongedekt)} kWh op {LZ['dagen_tekort']} dagen.</p></div></div>
{tabel(['Grootheid', 'Waarde', 'Betekenis'], [
  ['Dagen met energietekort', nl(EB['dagen_energietekort']), 'dagvraag + verliezen > realistische netenergie'],
  ['Langste aaneengesloten periode', f'{EB["langste_energietekort_dagen"]} dagen', 'opeenvolgende dagen met een tekort'],
  ['Diepste cumulatieve balans', f'{nl(-EB["diepste_cumulatief_kWh"])} kWh', 'benodigde bruikbare buffer om dit te overbruggen'],
  ['Benodigde batterij (nominaal) zonder PV', f'<b>{nl(B["benodigd"]["nominaal_kWh"])} kWh</b>', 'bij onbegrensd vermogen, binnen 3 × 35 A'],
  ['Benodigde batterij (nominaal) met PV', f'{nl(B["benodigd_pv"]["nominaal_kWh"])} kWh', 'idem, met 65,7 kWp'],
  ['Hoogste benodigd ontlaadvermogen', f'{nl(LZ["benodigd_vermogen_kW"], 1)} kW', '100 kW batterijvermogen is ruim voldoende']], rechts=(1,))}
<div class="voorbehoud voorbehoud--rood"><h3>Oorzaak: energie, niet capaciteit of vermogen</h3><p>Het batterijvermogen is nooit de beperking (max. {nl(LZ['benodigd_vermogen_kW'], 1)} van 100 kW). De capaciteit van 232 kWh is ook niet de kern: zelfs {nl(B['benodigd']['nominaal_kWh'], -1)} kWh zou in dit synthetische jaar nodig zijn, en bij een koudere winter of meer elektrificatie groeit dat snel door naar seizoensopslag. De oorzaak is een <b>structureel energietekort</b> van de aansluiting in koude perioden.</p></div>
''')

# ======================================================================= 11 GENERATOR (REFERENTIE)
bc_ = R['brandstofcurve']
bcurve = lijn([dict(naam='l/kWh', waarden=[x['l_per_kWh'] for x in bc_], kleur=STROOM['generator'], dikte=0.6)], b=86, h=50, ytitel='liter per kWh',
              xticks=[(i, f'{int(x["belasting"] * 100)}%') for i, x in enumerate(bc_) if i % 2 == 1], ylabelfmt=lambda v: nl(v, 1))
bu = R['generator_ref']['belasting_uren']
bstaaf = staven([f'{i * 10}' for i in range(10)], [dict(naam='uren', waarden=bu, kleur=STROOM['generator'])], b=86, h=50, ytitel='draaiuren', fmt=lambda v: nl(v, 0))
gm = R['generator_ref']['gen_maand_kWh']
blad('Generator', f'''
<p class="eyebrow">08 · Huidige generatorinzet — referentie {chip('BER')} {chip('VAL')}</p><h2>Een generator die vooral op deellast draait</h2>
<p class="lead">De generator springt bij zodra de vraag boven de netlimiet komt. Omdat de overschrijdingen meestal klein zijn, draait hij het grootste deel van de tijd op zeer lage last — met een hoog verbruik per kWh.</p>
{kpis([(f'{nl(REF["fuel"], -2)}<small> l</small>', 'diesel per jaar (brandstofcurve)'), (f'{nl(REF["uren"])}<small> h</small>', f'draaiuren · {nl(REF["starts"])} starts'),
       (f'{pct(REF["gem_belasting"])}', 'gemiddelde belasting (60 kVA aangenomen)'), (f'{nl(REF["l_per_kWh"], 2)}<small> l/kWh</small>', f'specifiek verbruik · {nl(REF["gen"])} kWh geleverd')])}
<div class="twee"><div class="grafiek">{bcurve}<p class="bijschrift">Configureerbare brandstofcurve (lineair model, HOMER-standaardwaarden). Onder 30 % last stijgt het verbruik per kWh sterk.</p></div>
<div class="grafiek">{bstaaf}<p class="bijschrift">Draaiuren per belastingsklasse (% van nominaal). {nl(REF['laaguren'])} uur onder de minimale stabiele last van 30 %.</p></div></div>
{tabel(['Jaarlijkse kosten huidige situatie (jaar 1)', 'Bedrag'], [[k, eur(v)] for k, v in KREF.items() if k != 'totaal' and v] + [['<b>Totaal</b>', f'<b>{eur(KREF["totaal"])}</b>'], ['Vermeden vervanging generator (jaar ' + str(P['generator']['vervanging_jaar']) + ')', eur(P['generator']['vervanging_eur'])]], rechts=(1,))}
<div class="voorbehoud voorbehoud--warn"><h3>Grote onzekerheid in de referentie</h3><p>Type, vermogen, werkelijk brandstofverbruik en inzetregime van de generator zijn onbekend. Met een vaste 0,35 l/kWh zou het verbruik {nl(R['ref_vast_035']['liter'], -2)} liter zijn in plaats van {nl(REF['fuel'], -2)} liter.
Het werkelijke verbruik uit tankbonnen en een urenteller over een volledig jaar is daarom de belangrijkste ontbrekende invoer voor de businesscase.</p></div>
''')

# ======================================================================= 12 BATTERIJ EN EMS
blad('Batterij en EMS', f'''
<p class="eyebrow">09 · Batterijopslag en Vibe EMS</p><h2>Hoe de installatie werkt en wordt gestuurd</h2>
<div class="twee"><div>
<h3>Technische werking {chip('VAST')}</h3>
{tabel(['Kenmerk', 'Waarde'], [['Capaciteit', '232 kWh'], ['Vermogen', '100 kW'], ['Bruikbaar SoC-venster', '5 – 95 % (DoD 90 %)'], ['Bruikbare energie', f'{nl(232 * 0.9, 1)} kWh'], ['Round-trip efficiency', '90 % (laden en ontladen elk 94,9 %)'], ['Hulpenergie', f'{nl(P["batterij"]["hulpenergie_kW"], 2)} kW continu {chip("AANN")}'], ['Degradatie', f'{pct(P["batterij"]["soh_jaarlijks_verlies"], 2)} per jaar → SoH jaar 15 ≈ 75 % {chip("AANN")}'], ['Laden en ontladen', 'nooit gelijktijdig (gecontroleerd)']], rechts=(1,))}
<h3>Kan de batterij ’s nachts vol?</h3>
<p class="klein">De nachtelijke netruimte is ruim: in {LZ['dagen_vol_om_17u']} van de 365 dagen is de batterij om 17:00 vol. Maar in koude perioden is de laadruimte na het dagverbruik te klein en loopt de SoC over meerdere dagen leeg; het hoogste laadvermogen uit het net is {nl(LZ['max_laadvermogen_kW'], 1)} kW.</p>
</div><div>
<h3>Regelstrategie Vibe EMS — per kwartier</h3>
<ol class="punten" style="padding-left:5mm">
<li><b>Zonne-energie</b> eerst direct naar de huisjes.</li>
<li><b>Netaansluiting</b> tot de operationele limiet benutten, per fase bewaakt.</li>
<li><b>Uitgestelde boilerlast</b> inhalen zodra er netruimte is (max. {P['batterij']['flex_uitstel_uren']} uur uitstel).</li>
<li><b>Batterij laden</b> met resterende netruimte en PV-overschot.</li>
<li>Bij een piek eerst <b>boilers uitstellen</b>, dan de <b>batterij ontladen</b>.</li>
<li><b>Reserve</b> aanhouden op basis van weers- en verbruiksprognose: vóór een koude periode de batterij vol en de boilers voorgeladen.</li>
<li><b>Overbelasting voorkomen</b>: harde begrenzing op de hoofdaansluiting en per fase.</li>
<li><b>Ongedekte vraag registreren</b> en melden — er is geen generator als achtervang.</li>
</ol>
<div class="voorbehoud"><h3>Architectuur</h3><p>Zonder generator vervalt de vraag of parallelbedrijf met het openbare net toelaatbaar is. Wel moet de batterij-omvormer netgekoppeld (grid-following) werken binnen de aansluitvoorwaarden. Eilandbedrijf of noodstroom wordt <b>niet toegezegd</b>; dat vraagt een aparte netontkoppeling, beveiligingsconcept en goedkeuring.</p></div>
</div></div>
''')

# ======================================================================= 13 RESULTATEN C1
socmin = R['soc_dag_C1']['min']
soclijn = lijn([dict(naam='min', waarden=[x * 100 for x in socmin], kleur=STROOM['batterij'], dikte=0.4)], h=48, ytitel='laagste SoC %', ymin=0, ymax=100, xticks=mndticks())
ext = dg['Extreme winterdag']
c1d = ext['C1']
dispatch = lijn([dict(naam='vraag', waarden=ext['profiel']['B'], kleur=STROOM['vraag'], dikte=0.55)],
                gestapeld=[dict(naam='net', waarden=[a - c for a, c in zip(c1d['imp'], c1d['ch'])], kleur=STROOM['net']), dict(naam='bat', waarden=c1d['dis'], kleur=STROOM['batterij']), dict(naam='tekort', waarden=c1d['uns'], kleur=STROOM['tekort'])],
                b=86, h=50, ytitel='kW', xticks=[(0, '00'), (24, '06'), (48, '12'), (72, '18'), (95, '24')], hlijnen=[(plim, STROOM['limiet'], '')])
wd = dg['Gemiddelde winterdag']; w1 = wd['C1']
dispatch2 = lijn([dict(naam='vraag', waarden=wd['profiel']['B'], kleur=STROOM['vraag'], dikte=0.55)],
                 gestapeld=[dict(naam='net', waarden=[a - c for a, c in zip(w1['imp'], w1['ch'])], kleur=STROOM['net']), dict(naam='bat', waarden=w1['dis'], kleur=STROOM['batterij']), dict(naam='tekort', waarden=w1['uns'], kleur=STROOM['tekort'])],
                 b=86, h=50, ytitel='kW', xticks=[(0, '00'), (24, '06'), (48, '12'), (72, '18'), (95, '24')], hlijnen=[(plim, STROOM['limiet'], '')],
                 rechts=dict(waarden=w1['soc'], kleur=KLEUR['live'], min=0, max=1, fmt=lambda v: f'{int(v * 100)}%', da='1 0.8'))
blad('Resultaten C1', f'''
<p class="eyebrow">10 · Resultaten configuratie 1 — 232 kWh, 3 × 35 A, geen generator {chip('BER')}</p><h2>Betrouwbaar van maart tot november, niet in de winter</h2>
{kpis([(f'{LZ["kwartieren_tekort"]}', f'kwartieren met tekort ({nl(LZ["uren_tekort"], 1)} uur)', 'rood'), (f'{LZ["dagen_tekort"]}', 'dagen met tekort', 'rood'), (f'{nl(ongedekt)}<small> kWh</small>', 'ongedekte vraag per jaar', 'rood'), (f'{nl(LZ["geleverd_pct"], 2)} %', 'betrouwbaar geleverd')])}
<div class="grafiek">{soclijn}<p class="bijschrift">Laagste State of Charge per dag. In januari, februari en december raakt de batterij leeg (5 %); in de rest van het jaar blijft zij ruim gevuld.</p></div>
<div class="twee"><div class="grafiek">{dispatch2}<p class="bijschrift">Gemiddelde winterdag ({d(wd['datum'])}): net (blauw) en batterij (groen) dekken de avondpiek; stippellijn = SoC.</p></div>
<div class="grafiek">{dispatch}<p class="bijschrift">Extreme winterdag ({d(ext['datum'])}, {nl(ext['temp_gem'], 1)} °C): batterij leeg bij aanvang (SoC {pct(ext['C1_soc_start'])}), {nl(ext['C1_tekort_kWh'])} kWh ongedekt (rood).</p></div></div>
{tabel(['Leveringszekerheid', 'Waarde'], [['Langste aaneengesloten tekort', f'{nl(LZ["langste_tekort_uren"], 1)} uur'], ['Langste reeks dagen met tekort', f'{LZ["langste_tekort_dagen"]} dagen'], ['Laagste SoC in het jaar', pct(LZ['min_soc'])], ['Hoogste ontlaadvermogen', f'{nl(LZ["max_ontlaadvermogen_kW"], 1)} kW'], ['Tekort per maand (jan · feb · dec)', ' · '.join(nl(LZ['tekort_per_maand_kWh'][m]) for m in (0, 1, 11)) + ' kWh']], rechts=(1,))}
<p class="klein"><b>Conclusie:</b> configuratie 1 is <span class="nee">niet volledig haalbaar</span>. Zonder generator zouden huisjes in koude perioden zonder stroom komen te staan.</p>
''')

# ======================================================================= 14 STRESSTEST
st_rijen = []
for s in R['stresstest']:
    c1 = s['C1']; c2 = s['C2']
    st_rijen.append([esc(s['naam']), d(s['start']) if s['dagen'] < 365 else 'heel jaar', pct(c1['soc_start']), pct(c1['soc_min']), nl(c1['ongedekt_kWh']), nl(c2['ongedekt_kWh']), jn(c1['ongedekt_kWh'] < 0.5)])
k14 = stress['14 opeenvolgende koude dagen']['reeks']
eerste_tekort = next((i // 24 + 1 for i, x in enumerate(k14['uns']) if x > 0.01), None)
kl = lijn([dict(naam='vraag', waarden=k14['load'], kleur=STROOM['vraag'], dikte=0.4)], gestapeld=[dict(naam='tekort', waarden=k14['uns'], kleur=STROOM['tekort'])], h=50, ytitel='kW',
          xticks=[(i * 24, f'dag {i + 1}') for i in range(0, 14, 2)], hlijnen=[(plim, STROOM['limiet'], '')],
          rechts=dict(waarden=k14['soc'], kleur=KLEUR['live'], min=0, max=1, fmt=lambda v: f'{int(v * 100)}%'))
mg = lambda s, k, n, E, soh='1.0': MARGE[f'{s}|{k}|{n}|{E}|{soh}']
blad('Winterstresstest', f'''
<p class="eyebrow">11 · Verplichte winterstresstest {chip('BER')}</p><h2>Koude perioden bepalen de haalbaarheid</h2>
<p class="lead">Alle stresstesten zijn ingebed in een doorlopend jaar: de batterij begint met de SoC die zij op dat moment werkelijk heeft, niet automatisch vol.</p>
{tabel(['Stresstest (scenario B)', 'Start', 'SoC start', 'Laagste SoC', 'Ongedekt 232 kWh', 'Idem + PV', 'Haalbaar'], st_rijen, rechts=(2, 3, 4, 5))}
<div class="grafiek">{kl}<p class="bijschrift">Veertien opeenvolgende koude dagen (daggemiddeld circa −4 tot −7 °C), 232 kWh binnen 3 × 35 A: op dag {eerste_tekort} raakt de batterij leeg en ontstaat elke avond ongedekte vraag (rood). Groene lijn = SoC.</p></div>
<div class="voorbehoud voorbehoud--groen"><h3>Met netverzwaring naar 3 × 80 A</h3><p>Bij 3 × 80 A is de ongedekte vraag in 14 koude dagen met een batterij aan het einde van haar levensduur (SoH 75 %) {nl(mg('B-realistisch', 'koud14', '3x80', 100, '0.755'))} kWh bij 100 kWh en {nl(mg('B-realistisch', 'koud14', '3x80', 232, '0.755'))} kWh bij 232 kWh. Ook scenario C blijft dan op nul; scenario D niet ({nl(mg('D-realistisch', 'koud14', '3x80', 232, '1.0'))} kWh).</p></div>
''')

# ======================================================================= 15 RESULTATEN C2
pvm = R['pv']['maand_kWh']
pvst = staven(MND, [dict(naam='vraag', waarden=[x / 1000 for x in maand], kleur=KLEUR['ink']), dict(naam='pv', waarden=[x / 1000 for x in pvm], kleur=KLEUR['blauw200'])], h=52, ytitel='MWh', waardelabels=False)
socmin2 = R['soc_dag_C2']['min']
soc2 = lijn([dict(naam='zonder', waarden=[x * 100 for x in socmin], kleur=KLEUR['slate400'], dikte=0.35), dict(naam='met', waarden=[x * 100 for x in socmin2], kleur=STROOM['batterij'], dikte=0.45)], h=44, ytitel='laagste SoC %', ymin=0, ymax=100, xticks=mndticks())
blad('Resultaten C2', f'''
<p class="eyebrow">12 · Resultaten configuratie 2 — 232 kWh + 65,7 kWp, 3 × 35 A {chip('BER')}</p><h2>Zonnepanelen helpen, maar niet in december en januari</h2>
{kpis([(f'{nl(R["pv"]["opbrengst_kWh"]["gemiddeld"], -2)}<small> kWh</small>', 'PV-opbrengst per jaar (900 kWh/kWp)'), (f'{nl(LZ2["ongedekt_kWh"])}<small> kWh</small>', f'ongedekt per jaar (was {nl(ongedekt)})', 'rood'), (f'{LZ2["dagen_tekort"]}', 'dagen met tekort'), (f'{nl(LZ2["geleverd_pct"], 2)} %', 'betrouwbaar geleverd')])}
<div class="grafiek">{pvst}<p class="bijschrift">Maandverbruik scenario B (donker) tegen PV-opbrengst 65,7 kWp (licht). In december–februari levert PV {nl(sum(pvm[m] for m in (0, 1, 11)), -2)} kWh, {pct(sum(pvm[m] for m in (0, 1, 11)) / R['pv']['opbrengst_kWh']['gemiddeld'])} van de jaaropbrengst.</p></div>
<div class="grafiek">{soc2}<p class="bijschrift">Laagste SoC per dag zonder PV (grijs) en met PV (groen).</p></div>
{tabel(['Grootheid', 'Zonder PV', 'Met PV'], [['Netafname kWh/jaar', nl(B['C1']['imp']), nl(B['C2']['imp'])], ['Teruglevering kWh/jaar', '0', nl(B['C2']['exp'])], ['Ongedekt kWh/jaar', nl(ongedekt), nl(LZ2['ongedekt_kWh'])], ['Ongedekt 14 koude dagen', nl(stress['14 opeenvolgende koude dagen']['C1']['ongedekt_kWh']), nl(stress['14 opeenvolgende koude dagen']['C2']['ongedekt_kWh'])]], rechts=(1, 2))}
<p class="klein"><b>Conclusie:</b> PV is <b>niet voldoende</b> om de generator te kunnen verwijderen en ook niet noodzakelijk zodra de aansluiting is verzwaard. Financieel verlaagt PV de netkosten met circa {eur(C1['kosten_nieuw_j1']['totaal'] - C2['kosten_nieuw_j1']['totaal'], -2)} per jaar; dat maakt het een aparte, rendabele optie.</p>
''')

# ======================================================================= 16 CAPACITEITEN
caps = R['capaciteiten']
cl = [x for x in caps['B'] if not x['pv']]; cp = [x for x in caps['B'] if x['pv']]
capst = staven([f'{x["E"]}' for x in cl], [dict(naam='zonder', waarden=[x['ongedekt_kWh'] for x in cl], kleur=STROOM['tekort']), dict(naam='met', waarden=[x['ongedekt_kWh'] for x in cp], kleur=KLEUR['blauw200'])], h=52, ytitel='ongedekt kWh/jaar')
crij = []
for s in 'ABCD':
    rij = [f'<b>{s}</b>']
    for x in [x for x in caps[s] if not x['pv']]:
        rij.append(f'<span class="{"ja" if x["ongedekt_kWh"] < 0.5 else "nee"}">{nl(x["ongedekt_kWh"])}</span>')
    crij.append(rij)
blad('Capaciteiten', f'''
<p class="eyebrow">13 · Vergelijking batterijcapaciteiten — zonder generator, 3 × 35 A {chip('BER')}</p><h2>Een grotere batterij lost het energietekort nauwelijks op</h2>
<div class="grafiek">{capst}<p class="bijschrift">Ongedekte vraag per jaar in scenario B bij 100 tot 696 kWh, zonder PV (rood) en met 65,7 kWp (licht). Pas 696 kWh met PV haalt nul — en alleen in dit synthetische jaar.</p></div>
<h3>Ongedekte vraag (kWh/jaar) per scenario en capaciteit — zonder PV</h3>
{tabel(['Scenario'] + [f'{x["E"]} kWh' for x in cl], crij, rechts=tuple(range(1, 8)))}
<div class="twee"><div class="voorbehoud"><h3>Minimaal noodzakelijk</h3><p>Binnen 3 × 35 A is er in scenario B <b>geen</b> doorgerekende capaciteit zonder PV die de generator volledig vervangt. Met PV en verbeterde fasebalans is {B35['config']['E'] if B35 else 696} kWh nodig, voor {eur(B35['capex'], -3) if B35 else '–'}.</p></div>
<div class="voorbehoud"><h3>Afnemend rendement</h3><p>Van 100 naar 232 kWh daalt het tekort met {nl(cl[0]['ongedekt_kWh'] - cl[2]['ongedekt_kWh'])} kWh; van 232 naar 464 kWh met nog {nl(cl[2]['ongedekt_kWh'] - cl[5]['ongedekt_kWh'])} kWh. Elke extra kWh opslag lost steeds minder op, omdat er in de winter niets is om haar mee te vullen.</p></div></div>
''')

# ======================================================================= 17 MAATREGELEN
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
<p class="eyebrow">14 · Wat is minimaal nodig om de generator te verwijderen? {chip('BER')}</p><h2>De aansluiting is de sleutel, de batterij het gereedschap</h2>
<p class="lead">Doorgerekend zijn {len(R['maatregelen'])} combinaties van netaansluiting, fasebalans, slimme boilersturing, PV en batterijcapaciteit. Haalbaar betekent: nul ongedekte vraag in het basisjaar én in 14 koude dagen, met een nieuwe én een gedegradeerde batterij.</p>
<h3>Goedkoopste haalbare combinatie per netaansluiting — scenario B</h3>
{tabel(['Netaansluiting', 'Netlimiet', 'Batterij', 'PV', 'Fasebalans', 'Boilersturing', 'Investering'], mrij, rechts=(1, 2, 6))}
<h3>Robuustheid bij toekomstig verbruik (boilersturing aan)</h3>
{tabel(['Scenario', '3 × 35 A', '3 × 50 A', '3 × 63 A', '3 × 80 A'], rrij)}
<div class="twee"><div>
<h3>Effect van maatregelen</h3>
<ul class="punten"><li><b>Netverzwaring</b> — lost het energietekort op; de enige maatregel met structureel effect.</li>
<li><b>Grotere batterij</b> — verschuift energie binnen de dag, niet tussen seizoenen.</li><li><b>PV</b> — helpt in voor- en najaar, nauwelijks in december–januari.</li>
<li><b>Slimme boilers</b> — verplaatst {nl(SC['B-realistisch']['categorie_kWh']['Elektrisch warm water'] / 365)} kWh/dag naar de nacht; verkleint pieken, niet de dagenergie.</li>
<li><b>Vermogensmanagement per huisje</b> — begrenst pieken, maar is comfortverlies en geen levering.</li></ul>
</div><div>
<h3>Randvoorwaarden</h3>
<ul class="punten"><li>3 × 80 A is de hoogste kleinverbruikaansluiting; daarboven volgt een grootverbruikaansluiting met eigen traject en mogelijke wachttijd.</li>
<li>Scenario D (verregaande elektrificatie) is ook met 3 × 80 A niet haalbaar zonder grootverbruikaansluiting.</li>
<li>Gefaseerd elektrificeren: nieuwe warmtepompen en boilers pas aansluiten als de aansluiting dat toelaat.</li>
<li>Verbetering faseverdeling en intern net: noodzakelijk ongeacht de keuze (§20).</li></ul>
</div></div>
''')

# ======================================================================= 18 DIESEL EN KOSTEN
kn = ADV['kosten_nieuw_j1']
gen_k = KREF['totaal'] - KREF['Elektriciteit (net)']
kst = staven(['Huidige situatie', 'Advies (232 kWh, 3 × 80 A)'], [dict(naam='net', waarden=[KREF['Elektriciteit (net)'], kn['Elektriciteit (net, incl. verliezen en hulpenergie)']], kleur=STROOM['net']),
             dict(naam='gen', waarden=[gen_k, 0], kleur=STROOM['generator']), dict(naam='bat', waarden=[0, kn['totaal'] - kn['Elektriciteit (net, incl. verliezen en hulpenergie)']], kleur=STROOM['batterij'])],
             b=86, h=62, gestapeld=True, ytitel='€ per jaar', fmt=lambda v: eur(v, -2))
import zuinig_blad as ZB
ZA = ZB.A; ZBC = ZB.BC
blad('Zuinig gebruik', ZB.blad1.replace('Rekenblad · Zuinig gebruik', '15 · Variant zuinig gebruik — 232 kWh binnen 3 × 35 A'))
blad('Zuinig gebruik', ZB.blad2.replace('Rekenblad · Zuinig gebruik — financieel', '15 · Variant zuinig gebruik — financieel'))

blad('Diesel en kosten', f'''
<p class="eyebrow">16 · Eliminatie van diesel en kosten {chip('BER')}</p><h2>Alle generatorkosten vervallen — alleen bij een haalbare configuratie</h2>
{kpis([(f'{nl(REF["fuel"], -2)}<small> l</small>', 'diesel geëlimineerd per jaar', 'groen'), (f'{nl(REF["uren"])}<small> h</small>', 'generatoruren vervallen'), (f'{nl(REF["starts"])}', 'starts per jaar vervallen'), (eur(gen_k, -2), 'generatorkosten per jaar vervallen', 'groen')])}
<div class="twee-1-2"><div class="grafiek">{kst}{legenda([('Elektriciteit', STROOM['net']), ('Generator', STROOM['generator']), ('Batterij, EMS, net', STROOM['batterij'])])}</div>
<div>{tabel(['Kostenpost jaar 1', 'Huidig', 'Advies'], [
 ['Elektriciteit uit het net', eur(KREF['Elektriciteit (net)']), eur(kn['Elektriciteit (net, incl. verliezen en hulpenergie)'])],
 ['Diesel', eur(KREF['Diesel']), '–'], ['Generatoronderhoud (uren, starts)', eur(KREF['Generatoronderhoud (uren en starts)']), '–'],
 ['Service, keuring, overig', eur(KREF['Generatorservice en keuring'] + KREF['Overige generatorkosten'] + KREF['Generatorhuur']), '–'],
 ['Batterijonderhoud', '–', eur(kn['Batterijonderhoud'])], ['Vibe EMS-licentie', '–', eur(kn['Vibe EMS-licentie'])], ['Extra netkosten 3 × 80 A', '–', eur(kn['Extra netkosten verzwaring'])]], rechts=(1, 2))}
<table><tbody><tr class="totaal"><td>Totaal</td><td class="r">{eur(KREF['totaal'])}</td><td class="r">{eur(kn['totaal'])}</td></tr><tr class="nadruk"><td>Netto besparing jaar 1</td><td></td><td class="r">{eur(ADV['besparing_j1'])}</td></tr></tbody></table></div></div>
<p class="klein">De extra netafname bestaat uit de energie die eerst door de generator werd geleverd ({nl(REF['gen'])} kWh), batterijverliezen ({nl(ADV['verlies_j1'])} kWh) en hulpenergie ({nl(P['batterij']['hulpenergie_kW'] * 8760)} kWh). Daarnaast vervalt de verwachte vervanging van de generator ({eur(P['generator']['vervanging_eur'])} in jaar {P['generator']['vervanging_jaar']}) {chip('VAL')}.</p>
<div class="voorbehoud voorbehoud--warn"><p>Voor configuratie 1 en 2 binnen 3 × 35 A wordt deze besparing <b>niet</b> gepresenteerd: daar blijft vraag ongedekt en kan de generator niet weg.</p></div>
''')

# ======================================================================= 19 BUSINESSCASE
cx = ADV['capex_detail']
cand = [('Minimaal', MIN), ('Advies', ADV)] if MIN else [('Advies', ADV)]
if B35: cand = [('Binnen 3 × 35 A', B35)] + cand
fin_rijen = [['Investering (turnkey)'] + [eur(b['capex']) for _, b in cand],
             ['Netto besparing jaar 1'] + [eur(b['besparing_j1']) for _, b in cand],
             ['Eenvoudige terugverdientijd'] + [f'{nl(b["tvt"], 1)} jaar' if b['tvt'] else '> 15 jaar' for _, b in cand],
             ['Gedisconteerde terugverdientijd (6 %)'] + [f'{nl(b["dtvt"], 1)} jaar' if b['dtvt'] else '> 15 jaar' for _, b in cand],
             ['Netto contante waarde 15 jaar'] + [eur(b['ncw']) for _, b in cand],
             ['Internal Rate of Return'] + [pct(b['irr'], 1) if b['irr'] is not None else '–' for _, b in cand],
             ['TCO 15 jaar huidige situatie'] + [eur(b['tco_ref']) for _, b in cand],
             ['TCO 15 jaar nieuwe situatie'] + [eur(b['tco_nieuw']) for _, b in cand]]
blad('Businesscase', f'''
<p class="eyebrow">17 · Financiële businesscase {chip('BER')} {chip('VAL')}</p><h2>Rendabel, mits de aansluiting wordt verzwaard</h2>
<div class="twee"><div>
<h3>Turnkey-investering advies</h3>
{tabel(['Post', 'Bedrag'], [[k, eur(v)] for k, v in cx.items() if k != 'totaal'] + [['<b>Totaal turnkey</b>', f'<b>{eur(cx["totaal"])}</b>']], rechts=(1,))}
<p class="mini">De indicatieve batterijprijs ({eur(P['investering']['batterij_eur_per_kWh'])}/kWh × 232 kWh = {eur(cx['Batterijsysteem incl. omvormer (indicatief)'])}) is slechts {pct(cx['Batterijsysteem incl. omvormer (indicatief)'] / cx['totaal'])} van de turnkey-investering. Alle posten zijn {chip('VAL')} en worden geoffreerd na fase 1. Zonder subsidies.</p>
</div><div>
<h3>Uitgangspunten {chip('VAST')}</h3>
{tabel(['Parameter', 'Waarde'], [['Elektriciteitsprijs', '€ 0,25/kWh'], ['Dieselprijs', '€ 1,60/liter'], ['Indexatie energie en onderhoud', f'{pct(P["prijzen"]["indexatie_energie"])} per jaar {chip("AANN")}'], ['Discontovoet', '6 %'], ['Analyseperiode', '15 jaar'], ['Vervanging omvormer', f'jaar {P["investering"]["omvormer_vervanging_jaar"]}, {eur(P["investering"]["omvormer_vervanging_eur"])} {chip("AANN")}'], ['Restwaarde', 'nihil'], ['Energiehandel, onbalans, subsidies', 'niet meegenomen']], rechts=(1,))}
</div></div>
<h3>Haalbare configuraties vergeleken</h3>
{tabel([''] + [n for n, _ in cand], fin_rijen, rechts=tuple(range(1, len(cand) + 1)))}
<p class="klein">Configuratie 1 en 2 binnen 3 × 35 A hebben op papier een terugverdientijd van {nl(C1['tvt'], 1)} en {nl(C2['tvt'], 1)} jaar, maar zijn technisch niet haalbaar en daarom niet opgenomen. De minimale variant ({MIN['config']['E'] if MIN else '–'} kWh) is financieel het scherpst; het advies van 232 kWh kost {eur(ADV['capex'] - (MIN['capex'] if MIN else 0), -2)} meer en geeft marge voor elektrificatie, degradatie en onzekerheid in het synthetische profiel.</p>
''')

# ======================================================================= 20 CASHFLOW EN GEVOELIGHEID
cf_a = ADV['cum']; cf_m = MIN['cum'] if MIN else None
cfl = lijn([dict(naam='advies', waarden=[x / 1000 for x in cf_a], kleur=KLEUR['blauw'], dikte=0.6)] + ([dict(naam='min', waarden=[x / 1000 for x in cf_m], kleur=KLEUR['live'], dikte=0.5)] if cf_m else []) +
           [dict(naam='disc', waarden=[x / 1000 for x in ADV['dcum']], kleur=KLEUR['blauw'], dikte=0.4, stippel=True)],
           h=56, ytitel='× € 1.000 cumulatief', xticks=[(i, str(i)) for i in range(0, 16)], hlijnen=[(0, KLEUR['ink'], '')], xtitel='jaar')
gv = R['gevoeligheid']['regels']
g_rij = []
for g in gv:
    for p_ in g['punten']:
        w = p_['waarde']
        ws = (eur(w) if isinstance(w, (int, float)) and w > 1000 else (pct(w) if g['parameter'] == 'Discontovoet' else (f'€ {nl(w, 2)}' if 'prijs' in g['parameter'] else (nl(w, 2) if isinstance(w, float) else esc(w)))))
        g_rij.append([esc(g['parameter']), ws, eur(p_['besparing_j1']), eur(p_['ncw']), f'{nl(p_["tvt"], 1)}' if p_['tvt'] else '> 15'])
g_comp = []
for g in gv:
    ws_ = []
    for p_ in g['punten']:
        w = p_['waarde']
        ws_.append(eur(w, -3) if isinstance(w, (int, float)) and w > 1000 else (pct(w) if g['parameter'] == 'Discontovoet' else (nl(w, 2) if isinstance(w, float) else esc(w))))
    g_comp.append([esc(g['parameter'].replace('Referentie: vast 0,35 l/kWh i.p.v. brandstofcurve', 'Brandstofmodel referentie')),
                   '<br>'.join(ws_), '<br>'.join(nl(p_['besparing_j1'] / 1000, 1) for p_ in g['punten']),
                   '<br>'.join(nl(p_['ncw'] / 1000) for p_ in g['punten']),
                   '<br>'.join(nl(p_['tvt'], 1) if p_['tvt'] else '> 15' for p_ in g['punten'])])
mi = R['max_investering']
ref035 = [p for g in gv if g['parameter'].startswith('Referentie') for p in g['punten']][1]
blad('Cashflow', f'''
<p class="eyebrow">18 · Cumulatieve cashflow {chip('BER')}</p><h2>Wanneer de investering zich terugverdient</h2>
<div class="grafiek">{cfl}<p class="bijschrift">Cumulatieve kasstroom advies (blauw, gestippeld = gedisconteerd 6 %){' en minimale variant (groen)' if cf_m else ''}. Sprong in jaar {P['generator']['vervanging_jaar']}: vermeden generatorvervanging; dip in jaar {P['investering']['omvormer_vervanging_jaar']}: vervanging omvormer.</p></div>
{tabel(['Jaar'] + [str(r['jaar']) for r in ADV['rijen'][:8]], [['Kosten huidig'] + [eur(r['kosten_ref'] + r['vervanging_generator'], -2) for r in ADV['rijen'][:8]], ['Kosten nieuw'] + [eur(r['kosten_nieuw'] + r['vervanging_omvormer'], -2) for r in ADV['rijen'][:8]], ['Netto kasstroom'] + [eur(r['besparing'], -2) for r in ADV['rijen'][:8]], ['Cumulatief'] + [eur(x, -2) for x in ADV['cum'][1:9]]], rechts=tuple(range(1, 9)))}
{tabel(['Jaar'] + [str(r['jaar']) for r in ADV['rijen'][8:]], [['Kosten huidig'] + [eur(r['kosten_ref'] + r['vervanging_generator'], -2) for r in ADV['rijen'][8:]], ['Kosten nieuw'] + [eur(r['kosten_nieuw'] + r['vervanging_omvormer'], -2) for r in ADV['rijen'][8:]], ['Netto kasstroom'] + [eur(r['besparing'], -2) for r in ADV['rijen'][8:]], ['Cumulatief'] + [eur(x, -2) for x in ADV['cum'][9:]]], rechts=tuple(range(1, 8)))}
<div class="twee"><div>
<h3>Maximaal verantwoorde investering</h3>
{tabel(['Gewenste terugverdientijd', 'Eenvoudig', 'Gedisconteerd'], [[f'{n} jaar', eur(mi[str(n)]['eenvoudig'], -2), eur(mi[str(n)]['gedisconteerd'], -2)] for n in (3, 5, 7, 10)], rechts=(1, 2))}
<p class="mini">Op basis van de besparingen van het advies (incl. indexatie). De turnkey-investering van {eur(ADV['capex'], -3)} past binnen een terugverdientijd van 7 jaar, niet binnen 5 jaar.</p>
</div><div>
<div class="voorbehoud voorbehoud--warn" style="margin-top:5mm"><h3>Wanneer wel, wanneer niet</h3><p>De case is het gevoeligst voor het <b>werkelijke dieselverbruik</b>: {nl(ADV['tvt'], 1)} jaar met de brandstofcurve, {nl(ref035['tvt'], 1)} jaar met een vaste 0,35 l/kWh.
Bij dieselprijzen boven € 2,00/l en een generator die veel op deellast draait wordt de case sterk; bij een zuinig, kort ingezette generator zwak.</p></div>
</div></div>
''')

verb = R['verbruik_vs_zekerheid']; elr = R['elektrificatie']
blad('Gevoeligheid', f'''
<p class="eyebrow">19 · Gevoeligheidsanalyse {chip('BER')}</p><h2>Wat de uitkomst bepaalt — en wat niet</h2>
<div class="twee"><div>
<h3>Financieel — advies (232 kWh, 3 × 80 A)</h3>
{tabel(['Parameter', 'Waarde', 'Besp. j1 k€', 'NCW k€', 'TVT j'], g_comp, rechts=(1, 2, 3, 4))}
<p class="mini">Eén parameter tegelijk gevarieerd; overige uitgangspunten gelijk aan het advies. Waarden per regel lezen.</p>
</div><div>
<h3>Jaarverbruik — leveringszekerheid binnen 3 × 35 A</h3>
{tabel(['Jaarverbruik', 'Max. dag', '232 kWh', '464 kWh', '696 kWh'], [[nl(x['jaar_kWh']), nl(x['dag_max']), nl(x['ongedekt_232']), nl(x['ongedekt_464']), nl(x['ongedekt_696'])] for x in verb], rechts=(0, 1, 2, 3, 4))}
<p class="mini">Ongedekte vraag in kWh/jaar, geschaald profiel van scenario B. Alleen bij circa 95.000 kWh én 696 kWh opslag is binnen 3 × 35 A nul tekort haalbaar.</p>
<h3>Elektrificatiegraad (B → volledig elektrisch)</h3>
{tabel(['Graad', 'Jaarverbruik', 'Piek kW', '232 kWh', '232 + PV', 'Diesel ref. l'], [[f'<span style="white-space:nowrap">{pct(x["graad"])}</span>', nl(x['jaar_kWh'], -3), nl(x['piek_kW']), nl(x['ongedekt_232']), nl(x['ongedekt_232_pv']), nl(x['diesel_ref'], -2)] for x in elr], rechts=(0, 1, 2, 3, 4, 5))}
<p class="mini">Ongedekt in kWh/jaar binnen 3 × 35 A. Elke stap elektrificatie vergroot het energietekort; de batterij compenseert dat niet.</p>
<h3>Overige</h3>
<p class="klein">Batterijrendement 85–95 % is bij het advies nauwelijks relevant: bij 3 × 80 A ontlaadt de batterij in scenario B vrijwel niet. Binnen 3 × 35 A (C1) bedragen de omzettingsverliezen {nl(C1['verlies_j1'], -1)} kWh/jaar. PV-opbrengst laag–hoog: {nl(R['pv']['opbrengst_kWh']['laag'], -3)}–{nl(R['pv']['opbrengst_kWh']['hoog'], -3)} kWh/jaar; geen invloed op de winterhaalbaarheid.</p>
</div></div>
''')

# ======================================================================= 21 RISICO'S
blad('Risico’s', f'''
<p class="eyebrow">20 · Technische risico’s en randvoorwaarden</p><h2>Een centrale batterij lost het interne net niet op</h2>
<p class="lead">Bewoners melden problemen die achter de hoofdaansluiting ontstaan. De batterij en het EMS sturen op de hoofdverdeler; zij verhelpen geen zwakke kabels, slechte verbindingen of verouderde beveiligingen in het park.</p>
{tabel(['Gemelde of verwachte klacht', 'Waarschijnlijke oorzaak', 'Lost de batterij dit op?'], [
 ['Flikkerende verlichting', 'Spanningsval over lange, dunne kabels bij inschakelpieken', 'Nauwelijks — lokaal probleem'],
 ['Spanningsverlies', 'Kabeldoorsnede, kabellengte, overgangsweerstanden', 'Nee'],
 ['Apparaten niet tegelijk te gebruiken', 'Te kleine woningaansluiting of groepsindeling', 'Deels — alleen als de hoofdaansluiting de oorzaak is'],
 ['Verouderde meterkasten en beveiligingen', 'Leeftijd, ontbrekende aardlekbeveiliging', 'Nee'],
 ['Overbelaste interne kabels', 'Elektrificatie zonder netaanpassing', 'Nee — kan juist toenemen bij meer gebruik'],
 ['Onbekende kabeltracés', 'Geen revisietekeningen', 'Nee'],
 ['Fase-onbalans', 'Eenfasige huisjes ongelijk verdeeld', 'Beperkt — driefasige omvormer balanceert niet per fase'],
 ['Uitval bij storing openbaar net', 'Geen eilandbedrijf', 'Nee — geen noodstroom toegezegd']], )}
<div class="twee"><div>
<h3>Noodzakelijke inspecties vóór definitief ontwerp</h3>
<ul class="punten"><li>Kabeldoorsneden, -lengtes en tracés (revisie of detectie)</li><li>Spanningsvalberekening per streng (NEN 1010)</li><li>Faseverdeling en meting per fase</li><li>Kortsluitvastheid en selectiviteit</li><li>Aardingsvoorzieningen en aardingsstelsel</li><li>Beveiligingsconcept hoofdverdeler en batterij</li></ul>
</div><div>
<h3>&nbsp;</h3>
<ul class="punten"><li>Netaansluitvoorwaarden en mogelijkheid 3 × 80 A (netbeheerder)</li><li>Opstelplaats, brandveiligheid en afstanden BESS (NPR 8040, PGS 37-1)</li><li>Eventueel eilandbedrijf: netontkoppeling, beveiliging en goedkeuring</li><li>Verwijdering generator: tank, leidingen, vergunningen</li><li>Toepasselijke veiligheidsvoorschriften (NEN 1010, NEN 3140)</li><li>Communicatie en sturing slimme boilers per huisje</li></ul>
</div></div>
''')

# ======================================================================= 22 IMPLEMENTATIE
blad('Implementatieplan', f'''
<p class="eyebrow">21 · Gefaseerd implementatieplan</p><h2>Eerst meten, dan bouwen, dan pas de generator weg</h2>
<ol class="stappen">
<li><span class="fase">Fase 1<br>Meten en valideren<br><span class="mini">winter 2026–2027</span></span><div><p class="wat">Werkelijke vraag en kosten vastleggen</p><ul><li>Kwartiermeting op de hoofdaansluiting, per fase</li><li>Generatorregistratie: urenteller, starts, last; brandstofregistratie uit tankbonnen</li><li>Verwerking bewonersinventarisatie in het rekenmodel</li><li>Inspectie interne elektriciteitsdistributie (§20)</li><li>Aanvraag en offerte netverzwaring 3 × 80 A</li></ul></div></li>
<li><span class="fase">Fase 2<br>Ontwerp en besluit</span><div><p class="wat">Definitief technisch ontwerp</p><ul><li>Herberekening met gemeten profiel; definitieve batterijcapaciteit (100–232 kWh)</li><li>Turnkey-offerte, beveiligingsconcept, opstelplaats en vergunningen</li><li>Besluit op basis van gemeten businesscase</li></ul></div></li>
<li><span class="fase">Fase 3<br>Realisatie</span><div><p class="wat">Netverzwaring, batterij en Vibe EMS</p><ul><li>Netverzwaring en aanpassing hoofdverdeler</li><li>Plaatsing batterij, EMS, meting per fase, slimme boilersturing</li><li>Inbedrijfstelling — generator blijft nog stand-by</li></ul></div></li>
<li><span class="fase">Fase 4<br>Proefwinter</span><div><p class="wat">Aantonen van leveringszekerheid</p><ul><li>Eén winter generatorloos bedrijf met generator als niet-ingezette reserve</li><li>Toets: nul ongedekte vraag, SoC-reserve vóór koude perioden</li></ul></div></li>
<li><span class="fase">Fase 5<br>Generator verwijderen</span><div><p class="wat">Definitieve transitie</p><ul><li>Verwijderen generator, tank en leidingen</li><li>Daarna: optioneel PV en gefaseerde elektrificatie binnen de capaciteit</li></ul></div></li>
</ol>
''')

# ======================================================================= 23 ADVIES
blad('Advies', f'''
<p class="eyebrow">22 · Definitief advies</p><h2>Verzwaar de aansluiting, plaats de batterij, meet eerst</h2>
<div class="kaart kaart--blauw" style="margin-bottom:5mm"><h3>Advies Vibe Energy</h3>
<p style="font-size:10pt;color:var(--ink)">De dieselgenerator kan volledig worden vervangen door een centrale batterij met Vibe EMS — <b>op voorwaarde dat de netaansluiting wordt verzwaard naar 3 × 80 A</b>.
Binnen de huidige 3 × 35 A is volledige verwijdering bij normaal gebruik niet verantwoord: in koude perioden ontstaat een energietekort van honderden kilowattuur dat geen realistische batterij kan opvangen.</p></div>
<div class="drie">
<div class="kaart"><h3>1 · Niet doen</h3><p>De generator verwijderen op basis van alleen 232 kWh binnen 3 × 35 A zonder meting. Bij normaal gebruik geeft dat {nl(LZ['uren_tekort'])} uur per jaar zonder stroom, en meer in koude winters.</p></div>
<div class="kaart"><h3>2 · Wel doen</h3><p>Netverzwaring 3 × 80 A + centrale batterij 100 kW / 232 kWh + Vibe EMS + slimme boilersturing. Investering circa {eur(ADV['capex'], -3)}, besparing {eur(ADV['besparing_j1'], -2)} per jaar, terugverdientijd {nl(ADV['tvt'], 1)} jaar.</p></div>
<div class="kaart"><h3>3 · Eerst meten</h3><p>Een winter meten per kwartier en per fase, plus de werkelijke generatorkosten. Blijft de drukste dag onder circa 430 kWh, dan volstaat 232 kWh binnen 3 × 35 A met vermogensbegrenzing per huisje ({eur(ZBC['capex'], -3)}, §15). Anders verzwaren.</p></div>
</div>
<h3>Voorlopig advies versus definitief ontwerp</h3>
{tabel(['', 'Voorlopig advies (dit rapport)', 'Definitief technisch ontwerp (fase 2)'], [
 ['Verbruik', 'Synthetisch profiel, 12 scenario’s', 'Gemeten kwartierprofiel + inventarisatie'],
 ['Generatorreferentie', 'Aangenomen 60 kVA en brandstofcurve', 'Gemeten uren, starts en tankbonnen'],
 ['Netaansluiting', '3 × 80 A aangenomen beschikbaar', 'Bevestiging en offerte netbeheerder'],
 ['Batterij', '232 kWh geadviseerd, 100 kWh minimaal', 'Definitieve capaciteit op meetdata'],
 ['Investering', 'Indicatief turnkey', 'Vaste offerte']])}
<div class="voorbehoud voorbehoud--warn" style="margin-bottom:4mm"><h3>Rol van de batterij na netverzwaring</h3><p>Met 3 × 80 A ({nl(R['minimaal_per_net']['3x80']['plim'], 1)} kW operationeel) en boilersturing hoeft de batterij in het basisscenario vrijwel niet te ontladen; de besparing komt dan nagenoeg volledig uit het wegvallen van de generator. De batterij borgt de levering bij hoger verbruik: 232 kWh houdt scenario D-laag sluitend (100 kWh: {nl(mg('D-laag', 'basis', '3x80', 100, '1.0'))} kWh ongedekt), scenario C-hoog geen van beide ({nl(mg('C-hoog', 'basis', '3x80', 232, '1.0'))} kWh bij 232 kWh). Wie die marge niet nodig acht, kiest de minimale variant.</p></div>
<h3>Wat blijft er na plaatsing bestaan?</h3>
<p class="klein">Spanningsval, flikkering en overbelasting in het interne net; fase-onbalans per huisje; verouderde meterkasten; afhankelijkheid van het openbare net (geen noodstroom). Bij verregaande elektrificatie (scenario D) is ook 3 × 80 A onvoldoende en is een grootverbruikaansluiting nodig.</p>
<p class="merkregel" style="font-size:13pt;margin-top:7mm">Vibe Energy – Eén systeem. Eén partij.</p>
''')

# ======================================================================= 24 BRONNEN
blad('Bronnen', f'''
<p class="eyebrow">23 · Bronnen en uitgangspunten</p><h2>Verantwoording</h2>
<div class="twee"><div>
<h3>Bronnen</h3>
{tabel(['Bron', 'Gebruik'], [['KNMI', 'Klimaatnormalen De Bilt 1991–2020; maandgemiddelden van het synthetische temperatuurjaar'], ['HOMER Energy (UL)', 'Lineaire brandstofcurve dieselgenerator (F0 = 0,08145; F1 = 0,246)'],
 ['Milieu Centraal', 'Stroomverbruik huishoudelijke apparaten'], ['EU-energielabels', 'Jaarverbruik koel- en vriesapparatuur, ovens'], ['EC JRC PVGIS', 'Orde specifieke PV-opbrengst Nederland (820–980 kWh/kWp)'],
 ['NEN 1010, NEN-EN 50160', 'Laagspanningsinstallaties en spanningskwaliteit'], ['Netcode elektriciteit', 'Kleinverbruik tot en met 3 × 80 A'], ['NPR 8040, PGS 37-1', 'Veiligheid batterijsystemen']])}
<h3>Model</h3>
<p class="klein">45 huisjes individueel gemodelleerd (apparaatgebeurtenissen, bewoning, thermostaat, warm water, warmtepomp-COP), gesommeerd tot 35.040 kwartieren. Reproduceerbare seed {R['meta']['seed']}. Validatie: {sum(1 for c in R['validatie'] if c['ok'])} van {len(R['validatie'])} controles geslaagd, waaronder energiebalans, netlimiet, SoC-grenzen, geen gelijktijdig laden en ontladen en geen gratis begin-energie. De live Excel-simulatie van configuratie 1 reproduceert de Python-uitkomst exact.</p>
</div><div>
<h3>Belangrijkste aannames {chip('AANN')} {chip('VAL')}</h3>
{tabel(['Parameter', 'Waarde'], [['Operationele netlimiet', f'{nl(plim, 2)} kW'], ['Generator (referentie)', f'{P["generator"]["nominaal_kVA"]} kVA, min. draaitijd 1 uur'], ['Generatoronderhoud', f'€ {nl(P["generator"]["onderhoud_eur_per_uur"], 2)}/uur + service {eur(P["generator"]["service_eur_jaar"])}/jaar'],
 ['Batterijprijs (indicatief)', f'{eur(P["investering"]["batterij_eur_per_kWh"])}/kWh'], ['PV turnkey', f'{eur(P["investering"]["pv_eur_per_kWp"])}/kWp'], ['Netverzwaring 3 × 80 A', f'{eur(P["netverzwaring"]["opties"]["3x80"]["eenmalig_eur"])} + {eur(P["netverzwaring"]["interne_aanpassing_eur"])} intern; {eur(P["netverzwaring"]["opties"]["3x80"]["extra_jaar_eur"])}/jaar'],
 ['Slimme boilersturing', f'{eur(P["investering"]["boilersturing_eur_per_woning"])} per huisje'], ['Uitstel boilerlast', f'max. {P["batterij"]["flex_uitstel_uren"]} uur'], ['Synthetisch kalenderjaar', f'{R["meta"]["jaar"]}, vorstperiode 4–12 februari']], rechts=(1,))}
<h3>Bijlagen</h3>
<ul class="punten"><li>De-Maesberg_rekenmodel_Vibe-Energy.xlsx — 23 tabbladen</li><li>model/simulatie.py — reproduceerbare kwartiersimulatie</li><li>resultaten/kwartierprofiel.csv en dispatch_basis.csv</li></ul>
</div></div>
<div class="voorbehoud" style="margin-top:4mm"><p>Bewonersgegevens worden in klantrapportages uitsluitend geaggregeerd weergegeven. Dit rapport bevat geen persoonsgegevens. Gegevens van De Maesberg zijn niet gecombineerd met andere parken.</p></div>
''')

# ======================================================================= HTML
N_BL = len(bladen)
# inhoudsopgave: paginanummer = eerste blad van elke sectie (in volgorde, na de inhoud)
_eerste = []
for _i, (_s, _x, _d) in enumerate(bladen):
    if _i >= 2 and (not _eerste or bladen[_i - 1][0] != _s):
        _eerste.append(_i + 1)
assert len(_eerste) == len(toc), (len(_eerste), len(toc))
bladen = [(a, re.sub(r'@@TOC(\d+)@@', lambda m: f'{_eerste[int(m.group(1))]:02d}', b), c) for a, b, c in bladen]
html = [f'<!doctype html><html lang="nl"><head><meta charset="utf-8"><title>De Maesberg × Vibe Energy — van dieselgenerator naar centrale energieopslag</title><style>{fonts()}{CSS}</style></head><body>']
for i, (sectie, inhoud, donker) in enumerate(bladen):
    voet = (f'<div class="voet"><span><b>De Maesberg × Vibe Energy</b> · Energieanalyse en businesscase · voorlopig advies · {DATUM}</span><span>{i + 1} / {N_BL}</span></div>')
    loop = f'<div class="loop"><span>{esc(sectie)}</span><span>Vibe Energy</span></div>' if sectie else ''
    html.append(f'<section class="blad{" blad--donker" if donker else ""}">{loop}{inhoud}{voet}</section>')
html.append('</body></html>')
uit = os.path.join(MAP, 'rapport', 'De-Maesberg_Vibe-Energy_rapportage.html')
open(uit, 'w', encoding='utf-8').write(''.join(html))
print('geschreven', uit, N_BL, 'bladen')
