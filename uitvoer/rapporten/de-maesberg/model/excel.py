"""
Bouwt het Excel-rekenmodel De Maesberg uit resultaten.json + kwartierprofiel.csv.

    python3 -I uitvoer/rapporten/de-maesberg/model/excel.py

Wat automatisch herberekent in Excel (formules):
  - netcapaciteit (spanning, stroom, cos φ, fasebenutting, marge)
  - de volledige kwartiersimulatie van configuratie 1 (tabblad 'Batterijsim 232 kWh'):
    netlimiet, batterijcapaciteit, -vermogen, DoD, rendement, hulpenergie, begin-SoC
  - energiebalans per dag, alle kosten, investering, cashflow, NCW, IRR, terugverdientijd
Wat een nieuwe Python-simulatie vereist:
  - het kwartierprofiel zelf (bewoning, apparaten, scenario's, temperatuur)
  - PV-varianten, capaciteitsvergelijking, stresstesten, maatregelenmatrix, referentie-generator
"""
import csv
import json
import os

from openpyxl import Workbook
from openpyxl.chart import BarChart, LineChart, Reference
from openpyxl.formatting.rule import CellIsRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

HIER = os.path.dirname(os.path.abspath(__file__))
MAP = os.path.dirname(HIER)
RES = os.path.join(MAP, 'resultaten')
R = json.load(open(os.path.join(RES, 'resultaten.json'), encoding='utf-8'))
P = R['parameters']

INK = '0B1C30'; BLAUW = '0052FF'; HAIR = 'E2E8F0'
HERKOMST = {
    'VAST': ('Vastgesteld uitgangspunt', 'DFE3FF'),
    'INV': ('Bewonersinventarisatie (ontbreekt nog)', 'D1FAE5'),
    'BER': ('Berekend resultaat', 'F1F5F9'),
    'AANN': ('Ontwerpaanname Vibe Energy', 'FEF3C7'),
    'VAL': ('Nog te valideren', 'FDE2E2'),
}
F_KOP = Font(name='Arial', bold=True, color='FFFFFF', size=10)
F_TITEL = Font(name='Arial', bold=True, color=INK, size=16)
F_SUB = Font(name='Arial', color='434656', size=9, italic=True)
F_NORM = Font(name='Arial', size=10, color=INK)
F_VET = Font(name='Arial', size=10, color=INK, bold=True)
F_INVOER = Font(name='Arial', size=10, color=BLAUW, bold=True)
FILL_KOP = PatternFill('solid', fgColor=INK)
FILL = {k: PatternFill('solid', fgColor=v[1]) for k, v in HERKOMST.items()}
RAND = Border(bottom=Side(style='thin', color=HAIR))
EUR = '€ #,##0;[Red]-€ #,##0'; KWH = '#,##0'; DEC1 = '#,##0.0'; DEC2 = '#,##0.00'; PCT = '0.0%'

wb = Workbook()
wb.remove(wb.active)
NAMEN = {}


def blad(naam, titel, sub=None):
    ws = wb.create_sheet(naam)
    ws.sheet_view.showGridLines = False
    ws['A1'] = titel; ws['A1'].font = F_TITEL
    ws['A2'] = sub or 'Vibe Energy — De Maesberg · van dieselgenerator naar centrale energieopslag'
    ws['A2'].font = F_SUB
    ws.column_dimensions['A'].width = 46
    for c in 'BCDEFGHIJKLMN':
        ws.column_dimensions[c].width = 16
    return ws


def kop(ws, rij, koppen, kol=1):
    for i, k in enumerate(koppen):
        c = ws.cell(rij, kol + i, k)
        c.font = F_KOP; c.fill = FILL_KOP
        c.alignment = Alignment(wrap_text=True, vertical='center')
    ws.row_dimensions[rij].height = 30


def zet(ws, rij, kol, waarde, fmt=None, herk=None, font=None):
    c = ws.cell(rij, kol, waarde)
    c.font = font or F_NORM
    if fmt: c.number_format = fmt
    if herk: c.fill = FILL[herk]
    c.border = RAND
    return c


def naam(n, ws, cel):
    """Gedefinieerde naam voor een invoercel (leesbare formules)."""
    from openpyxl.workbook.defined_name import DefinedName
    ref = f"'{ws.title}'!${cel[0]}${cel[1:]}" if cel[1].isdigit() else f"'{ws.title}'!{cel}"
    col = ''.join(ch for ch in cel if ch.isalpha()); row = ''.join(ch for ch in cel if ch.isdigit())
    ref = f"'{ws.title}'!${col}${row}"
    wb.defined_names[n] = DefinedName(n, attr_text=ref)
    NAMEN[n] = ref


def legenda(ws, rij):
    zet(ws, rij, 1, 'Legenda herkomst', font=F_VET)
    for i, (k, (t, _)) in enumerate(HERKOMST.items()):
        zet(ws, rij + 1 + i, 1, t, herk=k)
    zet(ws, rij + 6, 1, 'Blauwe vette waarde = aanpasbare invoer', font=F_INVOER)
    return rij + 8

# =========================================================== 2 Uitgangspunten
ws_u = blad('Uitgangspunten', 'Uitgangspunten en aanpasbare parameters')
r = legenda(ws_u, 4)
kop(ws_u, r, ['Parameter', 'Waarde', 'Eenheid', 'Herkomst', 'Toelichting']); r += 1
ws_u.column_dimensions['E'].width = 70
INVOER = [
    ('Netaansluiting', None),
    ('net_I', 'Aansluitstroom per fase', P['net']['stroom_A'], 'A', 'VAST', '3 × 35 A'),
    ('net_U', 'Netspanning (fase-fase)', P['net']['spanning_V'], 'V', 'VAST', ''),
    ('net_cos', 'Arbeidsfactor cos φ', P['net']['cos_phi'], '-', 'AANN', 'Gemengde huishoudelijke last'),
    ('net_fase', 'Fasebenutting (onbalans)', P['net']['fase_benutting'], '-', 'AANN', 'De zwaarst belaste fase begrenst; 0,90 = 10 % onbalansmarge'),
    ('net_marge', 'Veiligheidsmarge hoofdzekering', P['net']['veiligheidsmarge'], '-', 'AANN', 'Continue belasting onder nominaal'),
    ('Batterij (configuratie 1)', None),
    ('bat_E', 'Batterijcapaciteit', P['batterij']['capaciteit_kWh'], 'kWh', 'VAST', ''),
    ('bat_P', 'Batterijvermogen', P['batterij']['vermogen_kW'], 'kW', 'VAST', ''),
    ('bat_dod', 'Maximale ontladingsdiepte', P['batterij']['dod'], '-', 'VAST', 'Bruikbaar SoC-venster 5–95 %'),
    ('bat_rte', 'Round-trip efficiency', P['batterij']['rte'], '-', 'VAST', 'Laad- en ontlaadrendement elk √RTE'),
    ('bat_aux', 'Hulpenergie (koeling, besturing)', P['batterij']['hulpenergie_kW'], 'kW', 'AANN', 'Continu, uit net of batterij'),
    ('bat_soh', 'Capaciteitsverlies per jaar', P['batterij']['soh_jaarlijks_verlies'], '-/jaar', 'AANN', 'LFP; SoH jaar 15 ≈ 75,5 %'),
    ('bat_start', 'Begin-SoC kwartiersimulatie', round(float(next(csv.DictReader(open(os.path.join(RES, 'dispatch_basis.csv'), encoding='utf-8')))['C1_soc']), 4), '-', 'BER', 'Python: warme start (eind-SoC van een voorgaand jaar)'),
    ('Generator (alleen referentie, configuratie 0)', None),
    ('gen_kva', 'Generatorvermogen', P['generator']['nominaal_kVA'], 'kVA', 'VAL', 'Type en vermogen onbekend — opvragen'),
    ('gen_F0', 'Brandstofcurve F0 (nullast)', P['generator']['brandstof_F0_l_per_h_per_kWnom'], 'l/h per kW nom.', 'AANN', 'HOMER-standaardcurve; vervangen door fabrikantdata'),
    ('gen_F1', 'Brandstofcurve F1 (helling)', P['generator']['brandstof_F1_l_per_kWh'], 'l/kWh', 'AANN', ''),
    ('gen_oh_u', 'Onderhoud per draaiuur', P['generator']['onderhoud_eur_per_uur'], '€/h', 'VAL', ''),
    ('gen_oh_s', 'Onderhoud per start', P['generator']['onderhoud_eur_per_start'], '€/start', 'VAL', ''),
    ('gen_service', 'Service en keuring per jaar', P['generator']['service_eur_jaar'], '€/jaar', 'VAL', ''),
    ('gen_huur', 'Huur per jaar', P['generator']['huur_eur_jaar'], '€/jaar', 'VAL', 'Invullen als de generator wordt gehuurd'),
    ('gen_overig', 'Overige generatorkosten per jaar', P['generator']['overig_eur_jaar'], '€/jaar', 'VAL', 'Transport brandstof, tankkeuring, verzekering'),
    ('gen_vervang', 'Vervanging generator (vermeden)', P['generator']['vervanging_eur'], '€', 'VAL', ''),
    ('gen_vervang_j', 'Jaar van vervanging', P['generator']['vervanging_jaar'], 'jaar', 'VAL', ''),
    ('Prijzen en financieel', None),
    ('p_e', 'Elektriciteitsprijs', P['prijzen']['elektriciteit_eur_kWh'], '€/kWh', 'VAST', ''),
    ('p_d', 'Dieselprijs', P['prijzen']['diesel_eur_l'], '€/l', 'VAST', ''),
    ('p_fit', 'Terugleververgoeding', P['pv']['terugleververgoeding_eur_kWh'], '€/kWh', 'AANN', 'Na einde salderingsregeling'),
    ('idx_e', 'Indexatie energieprijzen', P['prijzen']['indexatie_energie'], '-/jaar', 'AANN', ''),
    ('idx_o', 'Indexatie onderhoud', P['prijzen']['indexatie_opex'], '-/jaar', 'AANN', ''),
    ('disc', 'Discontovoet', P['prijzen']['discontovoet'], '-', 'VAST', ''),
    ('Investering', None),
    ('i_bat', 'Batterijsysteem per kWh (indicatief)', P['investering']['batterij_eur_per_kWh'], '€/kWh', 'VAL', 'Incl. omvormer, excl. installatie'),
    ('i_ems', 'Vibe EMS', P['investering']['ems_eur'], '€', 'VAL', ''),
    ('i_inst', 'Installatie, schakeltechniek, beveiliging', P['investering']['installatie_schakeltechniek_beveiliging_eur'], '€', 'VAL', ''),
    ('i_kabel', 'Bekabeling en civiel', P['investering']['bekabeling_civiel_eur'], '€', 'VAL', ''),
    ('i_eng', 'Engineering', P['investering']['engineering_eur'], '€', 'VAL', ''),
    ('i_ibs', 'Inbedrijfstelling', P['investering']['inbedrijfstelling_eur'], '€', 'VAL', ''),
    ('i_pv', 'Zonnepanelen per kWp', P['investering']['pv_eur_per_kWp'], '€/kWp', 'VAL', ''),
    ('i_boiler', 'Slimme boilersturing per woning', P['investering']['boilersturing_eur_per_woning'], '€', 'VAL', ''),
    ('i_net50', 'Netverzwaring 3 × 50 A eenmalig', P['netverzwaring']['opties']['3x50']['eenmalig_eur'], '€', 'VAL', 'Opvragen bij netbeheerder'),
    ('i_net80', 'Netverzwaring 3 × 80 A eenmalig', P['netverzwaring']['opties']['3x80']['eenmalig_eur'], '€', 'VAL', 'Opvragen bij netbeheerder'),
    ('i_intern', 'Aanpassing hoofdverdeler na verzwaring', P['netverzwaring']['interne_aanpassing_eur'], '€', 'VAL', ''),
    ('o_bat', 'Batterijonderhoud (% van batterijprijs)', P['investering']['batterij_onderhoud_pct_capex'], '-/jaar', 'AANN', ''),
    ('o_ems', 'EMS-licentie', P['investering']['ems_licentie_eur_jaar'], '€/jaar', 'VAL', ''),
    ('o_inv', 'Vervanging omvormer (per 100 kW)', P['investering']['omvormer_vervanging_eur'], '€', 'AANN', ''),
    ('o_inv_j', 'Jaar vervanging omvormer', P['investering']['omvormer_vervanging_jaar'], 'jaar', 'AANN', ''),
    ('o_net50', 'Extra netkosten 3 × 50 A per jaar', P['netverzwaring']['opties']['3x50']['extra_jaar_eur'], '€/jaar', 'VAL', ''),
    ('o_net80', 'Extra netkosten 3 × 80 A per jaar', P['netverzwaring']['opties']['3x80']['extra_jaar_eur'], '€/jaar', 'VAL', ''),
    ('Bewoning (te vervangen door inventarisatie)', None),
    ('w_n', 'Aantal huisjes', P['project']['huisjes'], 'stuks', 'VAST', ''),
    ('w_perm', 'Aandeel permanente bewoning', P['bewoning']['aandeel_permanent'], '-', 'INV', 'AANNAME tot inventarisatie is verwerkt'),
    ('w_pp', 'Personen per permanente woning', P['bewoning']['personen_permanent'], 'pers.', 'INV', 'AANNAME'),
    ('w_pi', 'Personen per incidentele woning', P['bewoning']['personen_incidenteel'], 'pers.', 'INV', 'AANNAME'),
    ('w_bez', 'Bezettingsgraad incidentele woningen', 0.34, '-', 'AANN', 'Gemiddeld over het jaar (simulatie)'),
]
for item in INVOER:
    if item[1] is None:
        zet(ws_u, r, 1, item[0], font=Font(name='Arial', bold=True, color=BLAUW, size=11)); r += 1; continue
    key, lab, val, eenh, herk, toel = item
    zet(ws_u, r, 1, lab, herk=herk)
    c = zet(ws_u, r, 2, val, herk=herk, font=F_INVOER)
    if isinstance(val, float) and val < 1.5 and eenh in ('-', '-/jaar'):
        c.number_format = '0.0%' if eenh != '-' or key not in ('net_cos',) else '0.00'
    elif isinstance(val, (int, float)) and val >= 1000:
        c.number_format = '#,##0'
    zet(ws_u, r, 3, eenh); zet(ws_u, r, 4, HERKOMST[herk][0], herk=herk); zet(ws_u, r, 5, toel)
    naam(key, ws_u, f'B{r}')
    r += 1
ws_u.freeze_panes = 'A13'

# =========================================================== 10 Netcapaciteit
ws_n = blad('Netcapaciteit', 'Technische analyse netaansluiting 3 × 35 A')
rows = [
    ('Schijnbaar vermogen S = √3 · U · I', '=SQRT(3)*net_U*net_I/1000', 'kVA', 'p_S'),
    ('Theoretisch actief vermogen (cos φ = 1)', '=p_S', 'kW', 'p_theor'),
    ('Operationele netlimiet = S · cos φ · fasebenutting · marge', '=p_S*net_cos*net_fase*net_marge', 'kW', 'plim'),
    ('Vermogen per fase (35 A · 230 V · cos φ)', '=net_U/SQRT(3)*net_I/1000*net_cos', 'kW', 'p_fase'),
    ('Maximale netenergie per dag (theoretisch)', '=p_theor*24', 'kWh/dag', 'e_dag_theor'),
    ('Realistische netenergie per dag', '=plim*24', 'kWh/dag', 'e_dag_oper'),
    ('Hulpenergie batterij per dag', '=bat_aux*24', 'kWh/dag', 'e_aux_dag'),
    ('Netto beschikbaar voor de woningen per dag', '=e_dag_oper-e_aux_dag', 'kWh/dag', 'e_dag_netto'),
    ('Maximale netenergie per jaar (theoretisch)', '=p_theor*8760', 'kWh/jaar', None),
    ('Realistische netenergie per jaar', '=plim*8760', 'kWh/jaar', None),
]
kop(ws_n, 4, ['Grootheid', 'Waarde', 'Eenheid'])
for i, (lab, f, e, n) in enumerate(rows):
    zet(ws_n, 5 + i, 1, lab, herk='BER'); zet(ws_n, 5 + i, 2, f, DEC1, 'BER', F_VET); zet(ws_n, 5 + i, 3, e)
    if n: naam(n, ws_n, f'B{5 + i}')
st = R['scenarios']
r = 17
zet(ws_n, r, 1, 'Belasting t.o.v. netlimiet per scenario (synthetisch profiel)', font=F_VET); r += 1
kop(ws_n, r, ['Scenario', 'Jaarverbruik kWh', 'Piek kW', 'Gem. kW', 'Kwartieren > netlimiet', 'Energie > limiet kWh',
              'Max. overschrijding kW', 'Max. dagverbruik kWh', 'Dagen > netenergie', 'Langste overschrijding h',
              'Fase-onbalans P95', 'Kwartieren fase > 35 A bij totaal onder limiet']); r += 1
for k, s in st.items():
    vals = [k, s['jaar_kWh'], s['piek_kW'], s['gem_kW'], s['kwartieren_boven_oper'], s['energie_boven_oper_kWh'],
            s['max_overschrijding_kW'], s['max_dag_kWh'], s['dagen_boven_netenergie'], s['max_duur_u'], s['fase_onbalans_p95'],
            s['kwartieren_fase_over_bij_totaal_onder']]
    for j, v in enumerate(vals):
        zet(ws_n, r, j + 1, v, KWH if j in (1, 4, 5, 7, 8, 11) else DEC2 if j == 10 else DEC1, 'BER')
    r += 1
zet(ws_n, r + 1, 1, 'Formulecontrole basisscenario uit tabblad Kwartierprofiel', font=F_VET)
zet(ws_n, r + 2, 1, 'Kwartieren boven operationele netlimiet (B-realistisch)')
zet(ws_n, r + 2, 2, "=COUNTIF(Kwartierprofiel!D6:D35045,\">\"&plim)", KWH, 'BER', F_VET)
zet(ws_n, r + 3, 1, 'Energie boven netlimiet (vermogenstekort) kWh')
zet(ws_n, r + 3, 2, "=SUMPRODUCT((Kwartierprofiel!D6:D35045>plim)*(Kwartierprofiel!D6:D35045-plim))*0.25", KWH, 'BER', F_VET)
ws_n.column_dimensions['A'].width = 58

# =========================================================== 9 Kwartierprofiel
ws_k = blad('Kwartierprofiel', 'Kwartierprofiel — SYNTHETISCH, geen meetdata',
            '35.040 kwartieren, 45 woningen individueel gemodelleerd, reproduceerbare seed. Basisscenario = kolom D (B-realistisch).')
with open(os.path.join(RES, 'kwartierprofiel.csv'), encoding='utf-8') as f:
    rd = csv.reader(f)
    hdr = next(rd)
    kop(ws_k, 5, hdr)
    for i, row in enumerate(rd):
        ws_k.append([row[0]] + [float(x) for x in row[1:]])
assert ws_k.max_row == 35045, ws_k.max_row
ws_k.freeze_panes = 'B6'
ws_k.column_dimensions['A'].width = 18

# =========================================================== 12 Batterijsimulatie (live formules)
ws_b = blad('Batterijsim 232 kWh', 'Configuratie 1 — kwartiersimulatie zonder generator (live Excel-formules)',
            'Wijzig netlimiet, capaciteit, vermogen, DoD, rendement, hulpenergie of begin-SoC op Uitgangspunten: alle 35.040 kwartieren rekenen opnieuw.')
hdrs = ['Tijdstip', 'Vraag kW', 'Vraag + hulpenergie kW', 'Netlimiet kW', 'Directe netlevering kW', 'Beschikbaar laadvermogen kW',
        'Laden kW', 'Ontladen kW', 'Energie in batterij kWh', 'SoC', 'Batterijverlies kWh', 'Resterende laadruimte kWh', 'Ongedekt kW']
# samenvatting bovenaan
sam = [
    ('Bruikbaar minimum (kWh)', '=bat_E*(1-bat_dod)/2', 'Emin'),
    ('Bruikbaar maximum (kWh)', '=bat_E-Emin', 'Emax'),
    ('Laad-/ontlaadrendement', '=SQRT(bat_rte)', 'eta'),
    ('Ongedekte vraag (kWh/jaar)', '=SUM(M12:M35051)*0.25', 'x_uns'),
    ('Kwartieren met tekort', '=COUNTIF(M12:M35051,">0.000001")', 'x_unsq'),
    ('Laagste SoC', '=MIN(J12:J35051)', 'x_minsoc'),
    ('Hoogste ontlaadvermogen (kW)', '=MAX(H12:H35051)', 'x_maxdis'),
    ('Netafname (kWh/jaar)', '=SUM(E12:E35051)*0.25+SUM(G12:G35051)*0.25', 'x_imp'),
    ('Batterijverliezen (kWh/jaar)', '=SUM(K12:K35051)', 'x_verl'),
    ('Betrouwbaar geleverd', '=1-x_uns/(SUM(B12:B35051)*0.25)', 'x_pct'),
]
for i, (lab, f, n) in enumerate(sam):
    rr = 3 + (i % 5); cc = 1 if i < 5 else 4
    zet(ws_b, rr, cc, lab, font=F_VET); zet(ws_b, rr, cc + 1, f, PCT if n in ('x_minsoc', 'x_pct') else DEC2 if n == 'eta' else KWH, 'BER', F_VET)
    naam(n, ws_b, f'{get_column_letter(cc + 1)}{rr}')
kop(ws_b, 11, hdrs)
for i in range(35040):
    rr = 12 + i; kr = 6 + i
    prev = f'I{rr - 1}' if i else 'bat_start*bat_E'
    ws_b.append([
        f'=Kwartierprofiel!A{kr}', f'=Kwartierprofiel!D{kr}', f'=B{rr}+bat_aux', '=plim',
        f'=MIN(C{rr},D{rr})', f'=MAX(0,D{rr}-C{rr})',
        f'=MIN(F{rr},bat_P,MAX(0,(Emax-{prev})/(eta*0.25)))',
        f'=MIN(MAX(0,C{rr}-D{rr}),bat_P,MAX(0,({prev}-Emin)*eta/0.25))',
        f'={prev}+G{rr}*eta*0.25-H{rr}/eta*0.25',
        f'=I{rr}/bat_E',
        f'=(G{rr}*(1-eta)+H{rr}*(1/eta-1))*0.25',
        f'=Emax-I{rr}',
        f'=MAX(0,C{rr}-D{rr}-H{rr})',
    ])
ws_b.freeze_panes = 'B12'
ws_b.column_dimensions['A'].width = 18
naam('bat_tbl', ws_b, 'A12')

# =========================================================== 16 Energiebalans per dag
ws_e = blad('Energiebalans', 'Vermogenstekort of energietekort? — energiebalans per dag',
            'Vermogenstekort: vraag tijdelijk > netlimiet (op te lossen met batterij). Energietekort: dagvraag > netenergie (NIET op te lossen met alleen een grotere batterij).')
eb = R['configuraties']['B-realistisch']['energiebalans']
kop(ws_e, 4, ['Dag', 'Dagvraag kWh', 'Realistische netenergie kWh', 'Hulpenergie kWh', 'Batterijverlies kWh (Python)',
              'Saldo kWh', 'Cumulatieve balans kWh', 'Energietekort?', 'Ongedekt (Excel-sim) kWh', 'Ongedekt (Python) kWh',
              'Gem. temperatuur °C'])
from datetime import date, timedelta
for d in range(len(eb['vraag_dag_kWh'])):
    rr = 5 + d
    a = 12 + d * 96; b = a + 95
    ws_e.append([
        (date(R['meta']['jaar'], 1, 1) + timedelta(days=d)).isoformat(),
        f"=SUM(Kwartierprofiel!D{6 + d * 96}:D{101 + d * 96})*0.25",
        '=e_dag_oper', '=e_aux_dag', eb['verlies_dag_kWh'][d],
        f'=C{rr}-B{rr}-D{rr}-E{rr}',
        f'=MIN(0,{"G" + str(rr - 1) if d else "0"}+F{rr})',
        f'=IF(F{rr}<0,"ja","")',
        f"=SUM('Batterijsim 232 kWh'!M{a}:M{b})*0.25",
        R['tekort_dag_C1'][d], R['temperatuur']['dag_gem'][d],
    ])
zet(ws_e, 2, 6, 'Dagen met energietekort', font=F_VET); zet(ws_e, 2, 8, '=COUNTIF(H5:H369,"ja")', KWH, 'BER', F_VET)
zet(ws_e, 3, 6, 'Diepste cumulatieve balans kWh', font=F_VET); zet(ws_e, 3, 8, '=MIN(G5:G369)', KWH, 'BER', F_VET)
ws_e.freeze_panes = 'B5'
ch = LineChart(); ch.title = 'Dagvraag vs. realistische netenergie (B-realistisch)'; ch.height = 8; ch.width = 22
ch.add_data(Reference(ws_e, min_col=2, min_row=4, max_row=369), titles_from_data=True)
ch.add_data(Reference(ws_e, min_col=3, min_row=4, max_row=369), titles_from_data=True)
ws_e.add_chart(ch, 'M4')

# =========================================================== 11 Generatorreferentie
ws_g = blad('Generatorreferentie', 'Configuratie 0 — huidige situatie met dieselgenerator (alleen referentie)')
g = R['ref_basis']
rows = [
    ('Geproduceerde elektriciteit generator', g['gen'], 'kWh/jaar', 'BER', 'g_kwh'),
    ('Dieselverbruik (brandstofcurve)', g['fuel'], 'l/jaar', 'BER', 'g_l'),
    ('Draaiuren', g['uren'], 'h/jaar', 'BER', 'g_u'),
    ('Starts', g['starts'], 'per jaar', 'BER', 'g_s'),
    ('Gemiddelde belasting', g['gem_belasting'], '-', 'BER', None),
    ('Specifiek verbruik', g['l_per_kWh'], 'l/kWh', 'BER', None),
    ('Uren onder minimale stabiele last (30 %)', g['laaguren'], 'h/jaar', 'BER', None),
    ('Netafname in referentie', g['imp'], 'kWh/jaar', 'BER', 'g_imp'),
    ('Ongedekte vraag in referentie', g['uns'], 'kWh/jaar', 'BER', None),
    ('Controle: diesel volgens vaste 0,35 l/kWh', '=g_kwh*0.35', 'l/jaar', 'BER', None),
]
kop(ws_g, 4, ['Grootheid (basisscenario B-realistisch)', 'Waarde', 'Eenheid'])
for i, (lab, v, e, h, n) in enumerate(rows):
    zet(ws_g, 5 + i, 1, lab, herk=h); zet(ws_g, 5 + i, 2, v, PCT if e == '-' else DEC2 if 'l/kWh' in e else KWH, h, F_VET); zet(ws_g, 5 + i, 3, e)
    if n: naam(n, ws_g, f'B{5 + i}')
r = 17
zet(ws_g, r, 1, 'Jaarlijkse kosten huidige situatie (formules)', font=F_VET); r += 1
kop(ws_g, r, ['Kostenpost', 'Jaar 1 (€)']); r += 1
kost = [('Elektriciteit (net)', '=g_imp*p_e'), ('Diesel', '=g_l*p_d'), ('Generatoronderhoud (uren en starts)', '=g_u*gen_oh_u+g_s*gen_oh_s'),
        ('Service en keuring', '=gen_service'), ('Huur', '=gen_huur'), ('Overige generatorkosten', '=gen_overig')]
for lab, f in kost:
    zet(ws_g, r, 1, lab); zet(ws_g, r, 2, f, EUR, 'BER'); r += 1
zet(ws_g, r, 1, 'Totaal huidige situatie', font=F_VET); zet(ws_g, r, 2, f'=SUM(B{r - 6}:B{r - 1})', EUR, 'BER', F_VET)
naam('ref_tot', ws_g, f'B{r}'); naam('ref_gen_tot', ws_g, f'C{r}')
zet(ws_g, r, 3, f'=SUM(B{r - 5}:B{r - 1})', EUR, 'BER', F_VET); zet(ws_g, r, 4, '← waarvan generatorgerelateerd')
r += 2
zet(ws_g, r, 1, 'Brandstofcurve (configureerbaar)', font=F_VET); r += 1
kop(ws_g, r, ['Belasting', 'Vermogen kW', 'Verbruik l/h', 'Specifiek l/kWh']); r += 1
for x in [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0]:
    zet(ws_g, r, 1, x, PCT); zet(ws_g, r, 2, f'=A{r}*gen_kva*0.8', DEC1, 'BER')
    zet(ws_g, r, 3, f'=gen_F0*gen_kva*0.8+gen_F1*B{r}', DEC2, 'BER'); zet(ws_g, r, 4, f'=C{r}/B{r}', DEC2, 'BER'); r += 1
r += 1
zet(ws_g, r, 1, 'Draaiuren per belastingsklasse (h/jaar)', font=F_VET); r += 1
kop(ws_g, r, ['Belastingsklasse', 'Uren']); r += 1
for i, u in enumerate(R['generator_ref']['belasting_uren']):
    zet(ws_g, r, 1, f'{i * 10}–{(i + 1) * 10} %'); zet(ws_g, r, 2, u, DEC1, 'BER'); r += 1

# =========================================================== 3/4 Inventarisatie en datakwaliteit
ws_i = blad('Bewonersinventarisatie', 'Bewonersinventarisatie — invoersjabloon (bronbestand ontbreekt)',
            'De inventarisatie was bij het opstellen van deze versie niet beschikbaar. Vul per inzending één rij; het model gebruikt dan deze gegevens in plaats van de archetype-aannames.')
INVKOP = ['Inzending-ID', 'Huisnummer (zoals opgegeven)', 'Huisnummer (genormaliseerd)', 'Aantal bewoners', 'Permanent / incidenteel',
          'Koelkast', 'Vriezer', 'Wasmachine', 'Wasdroger', 'Vaatwasser', 'Elektrische oven', 'Magnetron', 'Inductie / elektrisch koken',
          'Elektrische boiler (liter)', 'Elektrische kachel', 'Infraroodpanelen', 'Airco / lucht-luchtwarmtepomp', 'Elektrische deken',
          'Primaire warmtebron', 'Secundaire warmtebron', 'Warm water', 'Aardgas', 'Propaan', 'Hout', 'Overige brandstof',
          'Eigen zonnepanelen (Wp)', 'Huidige elektriciteitsproblemen', 'Verwachte veranderingen', 'Bereidheid elektrificatie',
          'Bijzonderheden', 'Dubbel? (formule)', 'Volledigheid (formule)']
kop(ws_i, 5, INVKOP)
for rr in range(6, 56):
    ws_i.cell(rr, 31, f'=IF(C{rr}="","",IF(COUNTIF($C$6:$C$55,C{rr})>1,"DUBBEL",""))')
    ws_i.cell(rr, 32, f'=IF(A{rr}="","",COUNTA(D{rr}:AD{rr})/27)').number_format = PCT
for c in range(1, 33):
    ws_i.column_dimensions[get_column_letter(c)].width = 16
ws_q = blad('Datakwaliteit', 'Datakwaliteit en opschoning')
dq = [('Aantal inzendingen', '=COUNTA(Bewonersinventarisatie!A6:A55)'),
      ('Unieke woningen (genormaliseerd)', '=SUMPRODUCT((Bewonersinventarisatie!C6:C55<>"")/COUNTIF(Bewonersinventarisatie!C6:C55,Bewonersinventarisatie!C6:C55&""))'),
      ('Dubbele inzendingen', '=COUNTIF(Bewonersinventarisatie!AE6:AE55,"DUBBEL")'),
      ('Respons (unieke woningen / 45)', '=B6/w_n'),
      ('Gemiddelde volledigheid', '=IFERROR(AVERAGE(Bewonersinventarisatie!AF6:AF55),0)'),
      ('Permanent bewoond (aantal)', '=COUNTIF(Bewonersinventarisatie!E6:E55,"permanent*")'),
      ('Woningen met elektrische boiler', '=COUNTIF(Bewonersinventarisatie!N6:N55,">0")'),
      ('Woningen met warmtepomp / airco', '=COUNTIF(Bewonersinventarisatie!Q6:Q55,"ja")')]
kop(ws_q, 4, ['Controle', 'Uitkomst'])
for i, (l, f) in enumerate(dq):
    zet(ws_q, 5 + i, 1, l); zet(ws_q, 5 + i, 2, f, PCT if '/' in l or 'volledig' in l else KWH, 'BER', F_VET)
r = 15
zet(ws_q, r, 1, 'Opschoonregels (toe te passen bij verwerking)', font=F_VET)
for i, t in enumerate(['Huisnummers normaliseren: spaties, letters (12a/12-A), voorloopnullen, "nr."',
                       'Dubbele inzendingen: meest recente en meest volledige inzending behouden; verschillen documenteren',
                       'Tegenstrijdige antwoorden (bv. "geen boiler" én "elektrisch warm water"): markeren en navragen',
                       'Bestaande installaties en toekomstplannen in aparte kolommen houden',
                       'Extrapolatie naar 45: per bewoningstype (permanent/incidenteel) opschalen, niet alleen gemiddeld',
                       'Representativiteit: respons < 60 % of scheve verdeling → bandbreedte vergroten',
                       'Anonimisering: rapport toont alleen geaggregeerde aantallen, geen huisnummers of namen']):
    zet(ws_q, r + 1 + i, 1, t)
ws_q.column_dimensions['A'].width = 95

# =========================================================== 5 Apparaatbibliotheek / 6 Verbruik per woning / 7 Extrapolatie
ws_a = blad('Apparaatbibliotheek', 'Apparaatbibliotheek — referentiewaarden')
kop(ws_a, 4, ['Apparaat', 'Categorie', 'Aansluitvermogen W', 'kWh per gebruik / gem. kW', 'Gebruik per bewoonde dag (2 pers.)',
              'Piek kwartiergemiddeld kW', 'kWh/jaar bij 365 bewoonde dagen', 'Bron / onderbouwing'])
ws_a.column_dimensions['H'].width = 60
r = 5
bib = R['bibliotheek']
for k, a in bib['gebeurtenis'].items():
    vals = [k, a['cat'], a['aansluit_W'], a['kWh_per_keer'], a['keer_per_dag_2p'], a['piek_kwartier_kW'], f'=D{r}*E{r}*365', a['bron']]
    for j, v in enumerate(vals):
        zet(ws_a, r, j + 1, v, DEC2 if j in (3, 4, 5) else KWH if j in (2, 6) else None, 'AANN' if j in (2, 3, 4, 5) else None)
    r += 1
for k, a in bib['continu'].items():
    vals = [k, a['cat'], a['aansluit_W'], a['gem_kW'], 'continu', a['gem_kW'], f'=D{r}*8760', a['bron']]
    for j, v in enumerate(vals):
        zet(ws_a, r, j + 1, v, DEC2 if j in (3, 5) else KWH if j in (2, 6) else None, 'AANN' if j in (2, 3) else None)
    r += 1
extra = [('elektrische boiler', 'Elektrisch warm water', 2000, 'warmwater 1,9 kWh_th p.p./dag + 0,9 kWh stilstandsverlies', 'naar vraag', 2.0, '=(1.9*1.8+0.9)*365', 'NEN 7120-orde; ISSO warmtapwater'),
         ('elektrische kachel / IR', 'Elektrische verwarming', 2000, 'aandeel van warmtevraag (scenario)', 'temperatuurgestuurd', 2.0, '', 'Warmteverlies UA ≈ 0,13 kW/K per huisje (aanname)'),
         ('lucht-luchtwarmtepomp', 'Elektrische verwarming', 1500, 'COP 1,8–4,5 afhankelijk van buitentemperatuur', 'temperatuurgestuurd', 1.5, '', 'Fabrikantbladen split-units; COP-lijn aanname'),
         ('airco (koelen)', 'Koeling (airco)', 1000, 'EER 3', 'bij T > 23 °C', 1.0, '', ''),
         ('elektrische deken', 'Elektrische verwarming', 60, '0,06 kW, 1,5 h per nacht bij T < 8 °C', '', 0.06, '', ''),
         ('verlichting', 'Verlichting en elektronica', 300, '0,22–0,54 kWh/dag naar daglicht', 'avond/ochtend', 0.3, '', 'Milieu Centraal: LED-verlichting'),
         ('tv en elektronica', 'Verlichting en elektronica', 200, '0,75 kWh/dag', 'avondpatroon', 0.25, '', ''),
         ('terreinverlichting', 'Algemene voorzieningen', 770, '22 × 35 W zonsondergang–zonsopgang', '', 0.77, '=0.77*4400', 'AANN — inventariseren'),
         ('pompen en riolering', 'Algemene voorzieningen', 1500, '10 × 0,225 kWh per dag', '', 0.9, '=0.225*10*365', 'AANN — inventariseren'),
         ('gemeenschappelijke voorzieningen', 'Algemene voorzieningen', 1000, '0,45 kW basislast', '', 0.6, '=0.45*8760', 'AANN — inventariseren')]
for row in extra:
    for j, v in enumerate(row):
        zet(ws_a, r, j + 1, v, KWH if j == 6 else None, 'AANN' if j in (2, 3) else None)
    r += 1

ws_w = blad('Verbruik per woning', 'Verbruik per woning en per categorie (simulatie, 45 woningen)')
kop(ws_w, 4, ['Apparaat / post', 'A-realistisch kWh', 'B-realistisch kWh', 'C-realistisch kWh', 'D-realistisch kWh',
              'B per woning kWh', 'Aandeel B'])
apps = list(st['B-realistisch']['per_apparaat_kWh'].keys())
for i, k in enumerate(apps):
    rr = 5 + i
    zet(ws_w, rr, 1, k)
    for j, s in enumerate('ABCD'):
        zet(ws_w, rr, 2 + j, st[f'{s}-realistisch']['per_apparaat_kWh'].get(k, 0), KWH, 'BER')
    zet(ws_w, rr, 6, f'=C{rr}/w_n', KWH, 'BER'); zet(ws_w, rr, 7, f'=C{rr}/C{5 + len(apps)}', PCT, 'BER')
rr = 5 + len(apps)
zet(ws_w, rr, 1, 'Totaal', font=F_VET)
for j in range(4):
    cl = get_column_letter(2 + j); zet(ws_w, rr, 2 + j, f'=SUM({cl}5:{cl}{rr - 1})', KWH, 'BER', F_VET)
zet(ws_w, rr, 6, f'=C{rr}/w_n', KWH, 'BER', F_VET)

ws_x = blad('Extrapolatie 45 woningen', 'Extrapolatie naar 45 woningen en plausibiliteitscontrole')
kop(ws_x, 4, ['Categorie', 'Voorlopige raming laag', 'Voorlopige raming realistisch', 'Voorlopige raming hoog',
              'Model B-laag', 'Model B-realistisch', 'Model B-hoog', 'Verschil realistisch'])
plaus = [('Huishoudelijke apparaten', 61875, 84375, 106875), ('Verlichting en elektronica', 11250, 16875, 22500),
         ('Elektrisch warm water', 5625, 11250, 22500), ('Elektrische verwarming', 11250, 28125, 67500),
         ('Algemene voorzieningen', 5000, 10000, 15000)]
for i, (c, l, m, h) in enumerate(plaus):
    rr = 5 + i
    zet(ws_x, rr, 1, c); zet(ws_x, rr, 2, l, KWH, 'AANN'); zet(ws_x, rr, 3, m, KWH, 'AANN'); zet(ws_x, rr, 4, h, KWH, 'AANN')
    for j, v in enumerate(('laag', 'realistisch', 'hoog')):
        cat = st[f'B-{v}']['categorie_kWh']
        val = cat.get(c, 0) + (cat.get('Koeling (airco)', 0) if c == 'Elektrische verwarming' else 0)
        zet(ws_x, rr, 5 + j, val, KWH, 'BER')
    zet(ws_x, rr, 8, f'=F{rr}-C{rr}', KWH, 'BER')
rr = 10
zet(ws_x, rr, 1, 'Totaal', font=F_VET)
for j in range(2, 9):
    cl = get_column_letter(j); zet(ws_x, rr, j, f'=SUM({cl}5:{cl}9)', KWH, 'BER', F_VET)
zet(ws_x, 12, 1, 'Opschaling per woningtype (aannames tot inventarisatie)', font=F_VET)
kop(ws_x, 13, ['Grootheid', 'Waarde'])
for i, (l, f, fm) in enumerate([('Permanent bewoonde woningen', '=ROUND(w_n*w_perm,0)', KWH),
                                ('Incidenteel bewoonde woningen', '=w_n-B14', KWH),
                                ('Gemiddeld verbruik per woning B-realistisch (kWh)', "='Verbruik per woning'!F" + str(5 + len(apps)), KWH),
                                ('Bandbreedte jaarverbruik B (laag–hoog, kWh)', f"=TEXT(E10,\"#.##0\")&\" – \"&TEXT(G10,\"#.##0\")", None)]):
    zet(ws_x, 14 + i, 1, l); zet(ws_x, 14 + i, 2, f, fm, 'BER')

# =========================================================== 8 Verbruiksscenario's
ws_s = blad("Verbruiksscenario's", "Verbruiksscenario's A–D, elk laag / realistisch / hoog")
kop(ws_s, 4, ['Scenario', 'Omschrijving', 'Jaarverbruik kWh', 'Piek kW', 'Max. dag kWh', 'Gem. dag kWh', 'Permanent bewoond',
              'Huish. apparaten', 'Verlichting/elektr.', 'Warm water', 'Verwarming', 'Koeling', 'Algemeen'])
OMS = {'A': 'Huidige beperkte situatie', 'B': 'Normale elektriciteitsvoorziening', 'C': 'Gedeeltelijke elektrificatie', 'D': 'Verregaande elektrificatie'}
for i, (k, s) in enumerate(st.items()):
    rr = 5 + i
    cat = s['categorie_kWh']
    vals = [k, OMS[k[0]], s['jaar_kWh'], s['piek_kW'], s['max_dag_kWh'], s['gem_dag_kWh'], s['permanent']] + list(cat.values())
    for j, v in enumerate(vals):
        zet(ws_s, rr, j + 1, v, DEC1 if j == 3 else KWH if j >= 2 else None, 'BER' if j >= 2 else None)
ws_s.column_dimensions['B'].width = 34
r = 19
zet(ws_s, r, 1, 'Archetype-aandelen per scenario (ontwerpaanname tot inventarisatie)', font=F_VET); r += 1
sc = bib['scenarios']
keys = list(sc['B']['eigen'].keys())
kop(ws_s, r, ['Eigendom (aandeel woningen)'] + list('ABCD')); r += 1
for k in keys:
    zet(ws_s, r, 1, k)
    for j, s in enumerate('ABCD'):
        zet(ws_s, r, 2 + j, sc[s]['eigen'][k], PCT, 'INV')
    r += 1
for k, l in (('frac_bij', 'Aandeel warmtevraag via bijverwarming (bezitters)'), ('frac_wp', 'Aandeel warmtevraag via warmtepomp (bezitters)')):
    zet(ws_s, r, 1, l)
    for j, s in enumerate('ABCD'):
        zet(ws_s, r, 2 + j, sc[s][k], PCT, 'AANN')
    r += 1
ch = BarChart(); ch.title = 'Jaarverbruik per scenario (kWh)'; ch.height = 8; ch.width = 18
ch.add_data(Reference(ws_s, min_col=3, min_row=4, max_row=16), titles_from_data=True)
ch.set_categories(Reference(ws_s, min_col=1, min_row=5, max_row=16))
ws_s.add_chart(ch, 'H19')

# =========================================================== 13 Batterij en PV
ws_p = blad('Batterij en PV', 'Configuratie 1 en 2 — leveringszekerheid zonder generator, per scenario')
kop(ws_p, 4, ['Scenario', 'Configuratie', 'Ongedekt kWh', 'Kwartieren tekort', 'Uren tekort', 'Dagen tekort', 'Langste tekort h',
              'Langste tekort (dagen)', 'Laagste SoC', 'Max. ontlaadvermogen kW', 'Benodigd vermogen kW', 'Betrouwbaar geleverd',
              'Netafname kWh', 'Terugleverig kWh', 'Haalbaar zonder generator?'])
r = 5
for k, c in R['configuraties'].items():
    for cfg in ('C1', 'C2'):
        if f'{cfg}_lz' not in c: continue
        lz = c[f'{cfg}_lz']; Rr = c[cfg]
        vals = [k, '232 kWh' if cfg == 'C1' else '232 kWh + 65,7 kWp', lz['ongedekt_kWh'], lz['kwartieren_tekort'], lz['uren_tekort'],
                lz['dagen_tekort'], lz['langste_tekort_uren'], lz['langste_tekort_dagen'], lz['min_soc'], lz['max_ontlaadvermogen_kW'],
                lz['benodigd_vermogen_kW'], lz['geleverd_pct'] / 100, Rr['imp'], Rr.get('exp', 0), 'JA' if lz['ongedekt_kWh'] < 0.5 else 'NEE']
        for j, v in enumerate(vals):
            zet(ws_p, r, j + 1, v, PCT if j in (8, 11) else DEC1 if j in (6, 9, 10) else KWH if j >= 2 and j < 14 else None, 'BER' if j >= 2 else None)
        r += 1
ws_p.conditional_formatting.add(f'O5:O{r}', CellIsRule(operator='equal', formula=['"NEE"'], fill=PatternFill('solid', fgColor='FDE2E2')))
ws_p.conditional_formatting.add(f'O5:O{r}', CellIsRule(operator='equal', formula=['"JA"'], fill=PatternFill('solid', fgColor='D1FAE5')))
r += 1
zet(ws_p, r, 1, 'PV-productie (65,7 kWp) per maand, kWh — synthetisch, specifieke opbrengst 900 kWh/kWp', font=F_VET); r += 1
for m, v in enumerate(R['pv']['maand_kWh']):
    zet(ws_p, r, 1 + m, v, KWH, 'AANN')
r += 2
zet(ws_p, r, 1, 'Benodigde bruikbare opslag voor nul tekort (onbegrensd vermogen)', font=F_VET); r += 1
kop(ws_p, r, ['Scenario', 'Zonder PV: nominaal kWh', 'Met PV: nominaal kWh']); r += 1
for k, c in R['configuraties'].items():
    if 'benodigd' in c:
        zet(ws_p, r, 1, k); zet(ws_p, r, 2, c['benodigd']['nominaal_kWh'], KWH, 'BER'); zet(ws_p, r, 3, c['benodigd_pv']['nominaal_kWh'], KWH, 'BER'); r += 1
ws_p.column_dimensions['B'].width = 22

# =========================================================== 14 Capaciteitsvergelijking
ws_c = blad('Vergelijking capaciteiten', 'Configuratie 3 — batterijcapaciteiten 100–696 kWh, zonder generator')
kop(ws_c, 4, ['Scenario', 'Capaciteit kWh', 'Vermogen kW', 'PV', 'Ongedekt kWh', 'Kwartieren tekort', 'Dagen tekort',
              'Betrouwbaar geleverd', 'Langste tekort h', 'Equiv. volle cycli', 'Investering (formule) €', 'Haalbaar?'])
r = 5
for s, rij in R['capaciteiten'].items():
    for x in rij:
        vals = [f'{s}-realistisch', x['E'], x['Pb'], 'ja' if x['pv'] else 'nee', x['ongedekt_kWh'], x['kwartieren'], x['dagen'],
                x['geleverd_pct'] / 100, x['langste_u'], x['efc']]
        for j, v in enumerate(vals):
            zet(ws_c, r, j + 1, v, PCT if j == 7 else DEC1 if j in (8, 9) else KWH if j >= 1 and j != 3 else None, 'BER' if j >= 4 else None)
        zet(ws_c, r, 11, f'=B{r}*i_bat+i_ems+i_inst+6000*MAX(0,(C{r}-100)/100)+i_kabel+i_eng+i_ibs+IF(D{r}="ja",i_pv*65.7,0)', EUR, 'BER')
        zet(ws_c, r, 12, f'=IF(E{r}<0.5,"JA","NEE")', None, 'BER')
        r += 1
ws_c.conditional_formatting.add(f'L5:L{r}', CellIsRule(operator='equal', formula=['"NEE"'], fill=PatternFill('solid', fgColor='FDE2E2')))
ws_c.conditional_formatting.add(f'L5:L{r}', CellIsRule(operator='equal', formula=['"JA"'], fill=PatternFill('solid', fgColor='D1FAE5')))

# =========================================================== 15 Winterstresstest
ws_t = blad('Winterstresstest', 'Verplichte winterstresstest — doorlopend jaar, realistische begin-SoC')
kop(ws_t, 4, ['Stresstest', 'Startdatum', 'Dagen', 'Vraag in periode kWh', 'Netlevering kWh', 'Ongedekt 232 kWh',
              'SoC bij start', 'Laagste SoC', 'Piek kW', 'Ongedekt 232 kWh + PV', 'Ongedekt heel jaar (232 kWh)', 'Haalbaar?'])
for i, x in enumerate(R['stresstest']):
    rr = 5 + i; c1 = x['C1']; c2 = x['C2']
    vals = [x['naam'], x['start'], x['dagen'], c1['vraag_kWh'], c1['net_kWh'], c1['ongedekt_kWh'], c1['soc_start'], c1['soc_min'],
            c1['piek_kW'], c2['ongedekt_kWh'], c1['jaar_ongedekt_kWh']]
    for j, v in enumerate(vals):
        zet(ws_t, rr, j + 1, v, PCT if j in (6, 7) else DEC1 if j == 8 else KWH if j >= 2 else None, 'BER' if j >= 3 else None)
    zet(ws_t, rr, 12, f'=IF(F{rr}<0.5,"JA","NEE")', None, 'BER')
ws_t.conditional_formatting.add('L5:L30', CellIsRule(operator='equal', formula=['"NEE"'], fill=PatternFill('solid', fgColor='FDE2E2')))
ws_t.conditional_formatting.add('L5:L30', CellIsRule(operator='equal', formula=['"JA"'], fill=PatternFill('solid', fgColor='D1FAE5')))
ws_t.column_dimensions['A'].width = 60

# =========================================================== Maatregelen
ws_m = blad('Maatregelen', 'Maatregelen — welke combinatie maakt volledige generatorverwijdering mogelijk?',
            'Toets: nul ongedekte vraag in basisjaar én in 14 opeenvolgende koude dagen, bij nieuwe én gedegradeerde batterij (SoH jaar 15).')
kop(ws_m, 4, ['Netaansluiting', 'Netlimiet kW', 'Fasebalans verbeterd', 'Slimme boilersturing', 'PV 65,7 kWp', 'Batterij kWh',
              'Vermogen kW', 'Ongedekt basisjaar', 'Ongedekt basisjaar SoH 15', 'Ongedekt 14 koude dagen', 'Ongedekt 14 koude dagen SoH 15',
              'Investering €', 'Haalbaar?'])
for i, x in enumerate(sorted(R['maatregelen'], key=lambda c: (not c['haalbaar'], c['capex']))):
    rr = 5 + i
    o = x['ongedekt']
    vals = [x['net'].replace('x', ' × ') + ' A', x['plim'], 'ja' if x['fase'] else 'nee', 'ja' if x['flex'] else 'nee', 'ja' if x['pv'] else 'nee',
            x['E'], x['Pb'], o.get('Basisjaar SoH 1.00', ''), o.get('Basisjaar SoH 0.76', ''), o.get('14 koude dagen SoH 1.00', ''),
            o.get('14 koude dagen SoH 0.76', ''), x['capex'], 'JA' if x['haalbaar'] else 'NEE']
    for j, v in enumerate(vals):
        zet(ws_m, rr, j + 1, v, EUR if j == 11 else DEC1 if j == 1 else KWH if j >= 5 and j < 11 else None, 'BER' if j >= 7 else None)
n_m = 5 + len(R['maatregelen'])
ws_m.conditional_formatting.add(f'M5:M{n_m}', CellIsRule(operator='equal', formula=['"NEE"'], fill=PatternFill('solid', fgColor='FDE2E2')))
ws_m.conditional_formatting.add(f'M5:M{n_m}', CellIsRule(operator='equal', formula=['"JA"'], fill=PatternFill('solid', fgColor='D1FAE5')))
ws_m.column_dimensions['A'].width = 16
ws_m.auto_filter.ref = f'A4:M{n_m}'
r = n_m + 2
zet(ws_m, r, 1, 'Robuustheid bij toekomstig verbruik (boilersturing aan)', font=F_VET); r += 1
kop(ws_m, r, ['Scenario', 'Netaansluiting', 'Batterij kWh', 'PV', 'Ongedekt kWh', 'Ongedekt SoH 15', 'Investering €', 'Haalbaar?']); r += 1
for s, d in R['robuustheid'].items():
    for x in d['rij']:
        vals = [s, x['net'].replace('x', ' × ') + ' A', x['E'], 'ja' if x['pv'] else 'nee', x['ongedekt'], x['ongedekt_soh15'], x['capex'], 'JA' if x['haalbaar'] else 'NEE']
        for j, v in enumerate(vals):
            zet(ws_m, r, j + 1, v, EUR if j == 6 else KWH if j in (2, 4, 5) else None, 'BER' if j >= 4 else None)
        r += 1

# =========================================================== Zuinig gebruik (scenario A)
Z = json.load(open(os.path.join(RES, 'zuinig_scenario_A.json'), encoding='utf-8'))
ZA = Z['varianten']['realistisch']
ws_z = blad('Zuinig gebruik', 'Variant zuinig gebruik — 232 kWh binnen 3 × 35 A, zonder generator (scenario A)',
            'Lukt het zonder generator als iedereen zuinig blijft? Rekenstappen herberekenen met de netparameters; profiel en stresstest uit model/zuinig.py.')
kop(ws_z, 4, ['Rekenstap', 'Waarde', 'Eenheid', 'Toelichting'])
ws_z.column_dimensions['D'].width = 60
stappen = [
    ('1. Netvermogen realistisch', '=plim', DEC1, 'kW', 'BER', 'Tabblad Netcapaciteit'),
    ('2. Netenergie per dag', '=e_dag_oper', KWH, 'kWh/dag', 'BER', 'stap 1 × 24 uur'),
    ('3. Drukste dag bij zuinig gebruik', ZA['max_dag_kWh'], KWH, 'kWh', 'BER', 'Synthetisch profiel scenario A-realistisch — nieuwe Python-run bij wijziging'),
    ('4. Energie over op de drukste dag', '=B6-B7', KWH, 'kWh', 'BER', 'Positief = geen energietekort'),
    ('5. Pieken boven de netlimiet per jaar', ZA['energie_boven_limiet_kWh'], KWH, 'kWh/jaar', 'BER', 'Vermogenstekort; door de batterij op te vangen'),
    ('6. Hoogste piekvraag', ZA['piek_kW'], DEC1, 'kW', 'BER', ''),
    ('7. Benodigd batterijvermogen', '=MAX(0,B10-B5)', DEC1, 'kW', 'BER', 'piek − netlimiet'),
    ('8. Beschikbaar batterijvermogen', '=bat_P', DEC1, 'kW', 'VAST', ''),
    ('Energietekort op de drukste dag?', '=IF(B8>=0,"nee","JA")', None, '', 'BER', ''),
    ('Vermogen batterij voldoende?', '=IF(B12>=B11,"ja","NEE")', None, '', 'BER', ''),
]
for i, (lab, f, fmt, e, h, t) in enumerate(stappen):
    rr = 5 + i
    zet(ws_z, rr, 1, lab, herk=h); zet(ws_z, rr, 2, f, fmt, h, F_VET); zet(ws_z, rr, 3, e); zet(ws_z, rr, 4, t)
r = 17
zet(ws_z, r, 1, 'Stresstest — ongedekte vraag in kWh/jaar (232 kWh / 100 kW, 3 × 35 A, geen PV, geen generator)', font=F_VET); r += 1
koppen_t = ['Basis', '14 koude dagen', 'Degradatie jaar 15', '14 koud + degradatie', '14 koud + degr. + boilersturing']
sleutels = ['basisjaar|zonder', '14 koude dagen|zonder', 'degradatie jaar 15|zonder', '14 koude dagen + degradatie|zonder', '14 koude dagen + degradatie|boilersturing']
kop(ws_z, r, ['Variant scenario A', 'Jaarverbruik kWh', 'Max. dag kWh'] + koppen_t + ['Laagste SoC zwaarste geval']); r += 1
for v, x in Z['varianten'].items():
    vals = [f'A-{v}', x['jaar_kWh'], x['max_dag_kWh']] + [x['toets'][k]['ongedekt_kWh'] for k in sleutels] + [x['toets'][sleutels[3]]['min_soc_pct'] / 100]
    for j, val in enumerate(vals):
        zet(ws_z, r, j + 1, val, PCT if j == 8 else KWH if j else None, 'BER')
    r += 1
r += 1
zet(ws_z, r, 1, 'Kosten jaar 1 (A-realistisch)', font=F_VET); r += 1
kop(ws_z, r, ['Kostenpost', 'Met generator', 'Batterij 232 kWh']); r += 1
KR = Z['kosten_ref_j1']; KN = Z['kosten_nieuw_j1']; r0 = r
for lab, a, b in [('Elektriciteit uit het net', KR['Elektriciteit (net)'], KN['Elektriciteit (net, incl. verliezen en hulpenergie)']),
                  ('Diesel', KR['Diesel'], 0), ('Generatoronderhoud (uren en starts)', KR['Generatoronderhoud (uren en starts)'], 0),
                  ('Generatorservice, huur en overig', KR['Generatorservice en keuring'] + KR['Generatorhuur'] + KR['Overige generatorkosten'], 0),
                  ('Batterijonderhoud', 0, KN['Batterijonderhoud']), ('Vibe EMS-licentie', 0, KN['Vibe EMS-licentie'])]:
    zet(ws_z, r, 1, lab); zet(ws_z, r, 2, a, EUR, 'BER'); zet(ws_z, r, 3, b, EUR, 'BER'); r += 1
zet(ws_z, r, 1, 'Totaal', font=F_VET); zet(ws_z, r, 2, f'=SUM(B{r0}:B{r - 1})', EUR, 'BER', F_VET); zet(ws_z, r, 3, f'=SUM(C{r0}:C{r - 1})', EUR, 'BER', F_VET); r += 1
zet(ws_z, r, 1, 'Netto besparing jaar 1', font=F_VET); zet(ws_z, r, 2, f'=B{r - 1}-C{r - 1}', EUR, 'BER', F_VET); r += 2
G = Z['generator_ref']; BCz = Z['businesscase']
kop(ws_z, r, ['Businesscase 15 jaar (Python, incl. indexatie en vermeden generatorvervanging)', 'Waarde']); r += 1
for lab, v, fmt in [('Dieselverbruik referentie (liter/jaar)', G['fuel'], KWH), ('Draaiuren generator referentie', G['uren'], KWH),
                    ('Investering turnkey (indicatief)', BCz['capex'], EUR), ('Terugverdientijd (jaar)', BCz['tvt'], DEC1),
                    ('Netto contante waarde', BCz['ncw'], EUR), ('IRR', BCz['irr'], PCT)]:
    zet(ws_z, r, 1, lab); zet(ws_z, r, 2, v, fmt, 'BER'); r += 1
r += 1
zet(ws_z, r, 1, 'Conclusie: technisch haalbaar bij zuinig gebruik, met een marge van circa 10 kWh op de drukste dag; financieel ongeveer kostenneutraal. '
                'Voorwaarde: één winter meten, vermogensbegrenzing per huisje en boilersturing via het Vibe EMS.', font=F_VET)

# =========================================================== 17 Financiële businesscase
ws_f = blad('Businesscase', 'Financiële businesscase — volledige vervanging van de generator',
            'De generatorbesparing telt alleen als de configuratie technisch haalbaar is (nul ongedekte vraag). Kies de configuratie in B5.')
bc = R['businesscase']
cands = list(bc.keys())
zet(ws_f, 4, 1, 'Te beoordelen configuratie', font=F_VET)
zet(ws_f, 5, 1, 'Keuze (nummer 1–%d)' % len(cands), font=F_VET); zet(ws_f, 5, 2, cands.index('Advies') + 1 if 'Advies' in cands else 1, None, 'AANN', F_INVOER)
naam('keuze', ws_f, 'B5')
dv = DataValidation(type='whole', operator='between', formula1='1', formula2=str(len(cands))); ws_f.add_data_validation(dv); dv.add('B5')
kop(ws_f, 7, ['Fysieke resultaten per kandidaat (Python-simulatie)'] + cands)
fysrijen = [('Batterij kWh', lambda b: b['config']['E']), ('Batterijvermogen kW', lambda b: b['config']['Pb']),
            ('PV kWp', lambda b: 65.7 if b['config'].get('pvx') else 0), ('Slimme boilersturing (1 = ja)', lambda b: 1 if b['config'].get('flex') else 0),
            ('Fasebalans verbeterd (1 = ja)', lambda b: 1 if b['config'].get('fase') else 0),
            ('Netaansluiting (A per fase)', lambda b: int(b['config'].get('net', '3x35')[2:])),
            ('Netafname jaar 1 kWh', lambda b: b['imp_j1']), ('Teruglevering jaar 1 kWh', lambda b: b['exp_j1']),
            ('Ongedekte vraag jaar 1 kWh', lambda b: b['ongedekt_j1']), ('Technisch haalbaar (1 = ja)', lambda b: 1 if b['haalbaar'] else 0)]
for i, (lab, f) in enumerate(fysrijen):
    rr = 8 + i
    zet(ws_f, rr, 1, lab)
    for j, k in enumerate(cands):
        zet(ws_f, rr, 2 + j, f(bc[k]), KWH, 'BER')
    zet(ws_f, rr, 2 + len(cands), f'=INDEX(B{rr}:{get_column_letter(1 + len(cands))}{rr},keuze)', KWH, 'BER', F_VET)
kop(ws_f, 7, ['Fysieke resultaten per kandidaat (Python-simulatie)'] + cands + ['GEKOZEN'])
for i, n in enumerate(['k_E', 'k_P', 'k_pv', 'k_flex', 'k_fase', 'k_net', 'k_imp', 'k_exp', 'k_uns', 'k_ok']):
    naam(n, ws_f, f'{get_column_letter(2 + len(cands))}{8 + i}')
r = 20
zet(ws_f, r, 1, 'Investering gekozen configuratie (turnkey)', font=F_VET); r += 1
kop(ws_f, r, ['Post', '€']); r += 1
inv = [('Batterijsysteem incl. omvormer (indicatief batterijprijs)', '=k_E*i_bat'), ('Vibe EMS', '=IF(k_E>0,i_ems,0)'),
       ('Installatie, schakeltechniek en beveiliging', '=IF(k_E>0,i_inst+6000*MAX(0,(k_P-100)/100),0)'),
       ('Bekabeling en civiel', '=IF(k_E>0,i_kabel,0)'), ('Engineering', '=IF(k_E>0,i_eng,0)'), ('Inbedrijfstelling', '=IF(k_E>0,i_ibs,0)'),
       ('Zonnepanelen', '=k_pv*i_pv'), ('Slimme boilersturing', '=k_flex*i_boiler*w_n'),
       ('Herverdeling fasen', f"=k_fase*{P['netverzwaring']['fasebalans_kosten_eur']}"),
       ('Netverzwaring (netbeheerder)', f"=IF(k_net=50,i_net50,IF(k_net=63,{P['netverzwaring']['opties']['3x63']['eenmalig_eur']},IF(k_net=80,i_net80,0)))"),
       ('Aanpassing hoofdverdeler', '=IF(k_net>35,i_intern,0)')]
r0 = r
for lab, f in inv:
    zet(ws_f, r, 1, lab); zet(ws_f, r, 2, f, EUR, 'BER'); r += 1
zet(ws_f, r, 1, 'Totale investering', font=F_VET); zet(ws_f, r, 2, f'=SUM(B{r0}:B{r - 1})', EUR, 'BER', F_VET); naam('capex_tot', ws_f, f'B{r}')
zet(ws_f, r + 1, 1, 'waarvan indicatieve batterijprijs'); zet(ws_f, r + 1, 2, f'=B{r0}', EUR, 'BER')
r += 3
zet(ws_f, r, 1, 'Jaarlijkse kosten jaar 1', font=F_VET); r += 1
kop(ws_f, r, ['Post', 'Huidige situatie €', 'Nieuwe situatie €']); r += 1
jk = [('Elektriciteit uit net', '=g_imp*p_e', '=k_imp*p_e'), ('Teruglevering', '0', '=-k_exp*p_fit'),
      ('Diesel', '=g_l*p_d', '0'), ('Generatoronderhoud', '=g_u*gen_oh_u+g_s*gen_oh_s', '0'), ('Generatorservice', '=gen_service', '0'),
      ('Generatorhuur', '=gen_huur', '0'), ('Overige generatorkosten', '=gen_overig', '0'),
      ('Batterijonderhoud', '0', '=o_bat*i_bat*k_E'), ('EMS-licentie', '0', '=IF(k_E>0,o_ems,0)'),
      ('Onderhoud PV', '0', f"=k_pv*{P['investering']['pv_onderhoud_eur_kWp_jaar']}"),
      ('Extra netkosten', '0', f"=IF(k_net=50,o_net50,IF(k_net=63,{P['netverzwaring']['opties']['3x63']['extra_jaar_eur']},IF(k_net=80,o_net80,0)))")]
r0 = r
for lab, a, b in jk:
    zet(ws_f, r, 1, lab); zet(ws_f, r, 2, '=' + a if not a.startswith('=') else a, EUR, 'BER'); zet(ws_f, r, 3, '=' + b if not b.startswith('=') else b, EUR, 'BER'); r += 1
zet(ws_f, r, 1, 'Totaal', font=F_VET); zet(ws_f, r, 2, f'=SUM(B{r0}:B{r - 1})', EUR, 'BER', F_VET); zet(ws_f, r, 3, f'=SUM(C{r0}:C{r - 1})', EUR, 'BER', F_VET)
naam('kost_ref', ws_f, f'B{r}'); naam('kost_nw', ws_f, f'C{r}')
r += 1
zet(ws_f, r, 1, 'Netto besparing jaar 1', font=F_VET); zet(ws_f, r, 2, '=kost_ref-kost_nw', EUR, 'BER', F_VET); naam('bes_j1', ws_f, f'B{r}')
r += 1
zet(ws_f, r, 1, 'Besparing telt mee? (alleen bij technische haalbaarheid)', font=F_VET)
zet(ws_f, r, 2, '=IF(k_ok=1,"JA — configuratie haalbaar","NEE — ongedekte vraag; generator niet verwijderbaar")', None, 'BER', F_VET)
r += 2
zet(ws_f, r, 1, 'Kerncijfers (uit Cashflow 15 jaar)', font=F_VET); r += 1
for lab, f, fm in [('Eenvoudige terugverdientijd (jaar)', "='Cashflow 15 jaar'!C24", DEC1), ('Gedisconteerde terugverdientijd (jaar)', "='Cashflow 15 jaar'!C25", DEC1),
                   ('Netto contante waarde (€)', "='Cashflow 15 jaar'!C22", EUR), ('IRR', "='Cashflow 15 jaar'!C23", PCT),
                   ('TCO 15 jaar huidige situatie (€)', "='Cashflow 15 jaar'!C26", EUR), ('TCO 15 jaar nieuwe situatie (€)', "='Cashflow 15 jaar'!C27", EUR)]:
    zet(ws_f, r, 1, lab); zet(ws_f, r, 2, f, fm, 'BER', F_VET); r += 1
ws_f.column_dimensions['A'].width = 58

# =========================================================== 18 Cashflow 15 jaar
ws_cf = blad('Cashflow 15 jaar', 'Cashflow over 15 jaar (gekozen configuratie)')
kop(ws_cf, 4, ['Jaar', 'Indexatie energie', 'Indexatie onderhoud', 'SoH batterij', 'Kosten huidige situatie', 'Vervanging generator (vermeden)',
               'Kosten nieuwe situatie', 'Vervanging omvormer', 'Netto kasstroom', 'Gedisconteerd', 'Cumulatief', 'Cumulatief gedisconteerd'])
zet(ws_cf, 5, 1, 0); zet(ws_cf, 5, 9, '=-capex_tot', EUR, 'BER'); zet(ws_cf, 5, 10, '=I5', EUR, 'BER'); zet(ws_cf, 5, 11, '=I5', EUR, 'BER'); zet(ws_cf, 5, 12, '=J5', EUR, 'BER')
for j in range(1, 16):
    rr = 5 + j
    gen_part = '(g_l*p_d)*B{r}+(g_u*gen_oh_u+g_s*gen_oh_s+gen_service+gen_huur+gen_overig)*C{r}'.format(r=rr)
    cells = [j, f'=(1+idx_e)^(A{rr}-1)', f'=(1+idx_o)^(A{rr}-1)', f'=1-bat_soh*(A{rr}-1)',
             f'=g_imp*p_e*B{rr}+{gen_part}',
             f'=IF(A{rr}=gen_vervang_j,gen_vervang*C{rr},0)',
             f'=(k_imp*p_e-k_exp*p_fit)*B{rr}+(kost_nw-(k_imp*p_e-k_exp*p_fit))*C{rr}',
             f'=IF(A{rr}=o_inv_j,o_inv*k_P/100*C{rr},0)',
             f'=E{rr}+F{rr}-G{rr}-H{rr}', f'=I{rr}/(1+disc)^A{rr}', f'=K{rr - 1}+I{rr}', f'=L{rr - 1}+J{rr}']
    for c, v in enumerate(cells):
        zet(ws_cf, rr, c + 1, v, None if c == 0 else DEC2 if c in (1, 2) else PCT if c == 3 else EUR, 'BER' if c else None)
for lab, f, fm, rr in [('Netto contante waarde', '=SUM(J5:J20)', EUR, 22), ('IRR', '=IFERROR(IRR(I5:I20),"n.v.t.")', PCT, 23),
                       ('Eenvoudige terugverdientijd', '=IFERROR(MATCH(TRUE,INDEX(K6:K20>=0,0),0)-1+(-INDEX(K5:K19,MATCH(TRUE,INDEX(K6:K20>=0,0),0)))/INDEX(I6:I20,MATCH(TRUE,INDEX(K6:K20>=0,0),0)),"> 15 jaar")', DEC1, 24),
                       ('Gedisconteerde terugverdientijd', '=IFERROR(MATCH(TRUE,INDEX(L6:L20>=0,0),0)-1+(-INDEX(L5:L19,MATCH(TRUE,INDEX(L6:L20>=0,0),0)))/INDEX(J6:J20,MATCH(TRUE,INDEX(L6:L20>=0,0),0)),"> 15 jaar")', DEC1, 25),
                       ('TCO 15 jaar huidige situatie', '=SUM(E6:F20)', EUR, 26), ('TCO 15 jaar nieuwe situatie', '=capex_tot+SUM(G6:H20)', EUR, 27)]:
    zet(ws_cf, rr, 1, lab, font=F_VET); zet(ws_cf, rr, 3, f, fm, 'BER', F_VET)
zet(ws_cf, 29, 1, 'Opmerking: netafname van de nieuwe situatie is in jaar 1 gefixeerd; de lichte toename door degradatie (Python: jaar 8 en 15) is < 0,5 % en hier verwaarloosd.', font=F_SUB)
ch = LineChart(); ch.title = 'Cumulatieve kasstroom (€)'; ch.height = 8; ch.width = 20
ch.add_data(Reference(ws_cf, min_col=11, min_row=4, max_row=20), titles_from_data=True)
ch.add_data(Reference(ws_cf, min_col=12, min_row=4, max_row=20), titles_from_data=True)
ch.set_categories(Reference(ws_cf, min_col=1, min_row=5, max_row=20))
ws_cf.add_chart(ch, 'B31')

# =========================================================== 19 Gevoeligheid
ws_v = blad('Gevoeligheidsanalyse', 'Gevoeligheidsanalyse')
gv = R['gevoeligheid']
zet(ws_v, 3, 1, f"Gevoeligheden op configuratie: {gv['sleutel']}", font=F_VET)
kop(ws_v, 4, ['Parameter', 'Waarde', 'Eenheid', 'Netto besparing jaar 1 €', 'NCW 15 jaar €', 'Terugverdientijd jaar'])
r = 5
for g_ in gv['regels']:
    for pnt in g_['punten']:
        vals = [g_['parameter'], pnt['waarde'], g_['eenheid'], pnt['besparing_j1'], pnt['ncw'], pnt['tvt'] if pnt['tvt'] is not None else '> 15']
        for j, v in enumerate(vals):
            zet(ws_v, r, j + 1, v, EUR if j in (3, 4) else DEC1 if j == 5 else None, 'BER' if j >= 3 else None)
        r += 1
r += 1
zet(ws_v, r, 1, 'Jaarverbruik en elektrificatie vs. leveringszekerheid (generatorloos, 3 × 35 A)', font=F_VET); r += 1
kop(ws_v, r, ['Jaarverbruik kWh (geschaald B-profiel)', 'Max. dag kWh', 'Ongedekt 232 kWh', 'Ongedekt 464 kWh', 'Ongedekt 696 kWh',
              'Benodigde opslag kWh (nominaal)', 'Diesel referentie l']); r += 1
for x in R['verbruik_vs_zekerheid']:
    for j, v in enumerate([x['jaar_kWh'], x['dag_max'], x['ongedekt_232'], x['ongedekt_464'], x['ongedekt_696'], x['benodigd'], x['diesel_ref']]):
        zet(ws_v, r, j + 1, v, KWH, 'BER')
    r += 1
r += 1
kop(ws_v, r, ['Elektrificatiegraad', 'Jaarverbruik kWh', 'Piek kW', 'Max. dag kWh', 'Ongedekt 232 kWh', 'Ongedekt 232 kWh + PV',
              'Ongedekt 464 kWh', 'Benodigde opslag kWh', 'Diesel referentie l']); r += 1
for x in R['elektrificatie']:
    for j, v in enumerate([x['graad'], x['jaar_kWh'], x['piek_kW'], x['max_dag_kWh'], x['ongedekt_232'], x['ongedekt_232_pv'], x['ongedekt_464'], x['benodigd_kWh'], x['diesel_ref']]):
        zet(ws_v, r, j + 1, v, PCT if j == 0 else KWH, 'BER')
    r += 1
r += 1
zet(ws_v, r, 1, 'Maximaal verantwoorde investering bij gewenste terugverdientijd (formule, op besparing jaar 1 met indexatie)', font=F_VET); r += 1
kop(ws_v, r, ['Terugverdientijd jaar', 'Eenvoudig €', 'Gedisconteerd €']); r += 1
for n in (3, 5, 7, 10):
    zet(ws_v, r, 1, n)
    zet(ws_v, r, 2, f"=SUM('Cashflow 15 jaar'!I6:I{5 + n})", EUR, 'BER')
    zet(ws_v, r, 3, f"=SUM('Cashflow 15 jaar'!J6:J{5 + n})", EUR, 'BER'); r += 1
ws_v.column_dimensions['A'].width = 52

# =========================================================== 20 Technische validatie
ws_tv = blad('Technische validatie', 'Technische validatie van model en simulatie')
kop(ws_tv, 4, ['Controle', 'Resultaat', 'Toelichting'])
for i, c in enumerate(R['validatie']):
    zet(ws_tv, 5 + i, 1, c['controle']); zet(ws_tv, 5 + i, 2, 'OK' if c['ok'] else 'FOUT', None, 'BER', F_VET); zet(ws_tv, 5 + i, 3, c['toelichting'])
r = 6 + len(R['validatie'])
zet(ws_tv, r, 1, 'Excel-formulesimulatie versus Python (configuratie 1, B-realistisch)', font=F_VET); r += 1
lz = R['configuraties']['B-realistisch']['C1_lz']
kop(ws_tv, r, ['Grootheid', 'Excel (live)', 'Python', 'Verschil']); r += 1
for lab, ex, py in [('Ongedekte vraag kWh', '=x_uns', lz['ongedekt_kWh']), ('Kwartieren met tekort', '=x_unsq', lz['kwartieren_tekort']),
                    ('Laagste SoC', '=x_minsoc', lz['min_soc']), ('Hoogste ontlaadvermogen kW', '=x_maxdis', lz['max_ontlaadvermogen_kW'])]:
    zet(ws_tv, r, 1, lab); zet(ws_tv, r, 2, ex, DEC2, 'BER'); zet(ws_tv, r, 3, py, DEC2, 'BER'); zet(ws_tv, r, 4, f'=B{r}-C{r}', DEC2, 'BER'); r += 1
zet(ws_tv, r, 1, 'Verschillen ontstaan alleen door de begin-SoC (Excel: invoerwaarde; Python: warme start).', font=F_SUB)
r += 2
zet(ws_tv, r, 1, 'Wat herberekent automatisch en wat vraagt een nieuwe simulatie?', font=F_VET); r += 1
for t in ['AUTOMATISCH (Excel): netcapaciteit, kwartiersimulatie configuratie 1 (tabblad Batterijsim 232 kWh), energiebalans per dag, investering, jaarkosten, cashflow, NCW, IRR, terugverdientijd, maximale investering.',
          'NIEUWE SIMULATIE (python3 -I model/simulatie.py): kwartierprofielen (bewoning, apparaten, temperatuur, scenario\'s), PV, stresstesten, capaciteits- en maatregelenvergelijking, generatorreferentie (draaiuren, starts, brandstof).',
          'Daarna: python3 -I model/excel.py en python3 -I model/rapport.py om Excel en rapport te verversen.']:
    zet(ws_tv, r, 1, t); r += 1
ws_tv.column_dimensions['A'].width = 70; ws_tv.column_dimensions['C'].width = 70

# =========================================================== 21 Bronnen
ws_br = blad('Bronnen', 'Bronnen en referenties')
bronnen = [
    ('KNMI', 'Klimaatnormalen De Bilt 1991–2020 (maandgemiddelde temperatuur); basis voor het synthetische temperatuurjaar.'),
    ('HOMER Energy / UL', 'Generator fuel curve (lineair model F = F0·Pnom + F1·P, standaardwaarden 0,08145 en 0,246 l/kWh).'),
    ('Milieu Centraal', 'Stroomverbruik huishoudelijke apparaten (wassen, drogen, vaatwassen, koken, verlichting).'),
    ('EU-energielabels', 'Verordeningen (EU) 2019/2016 (koelapparatuur) en 65/2014 (ovens) — jaarverbruik referentieapparaten.'),
    ('EC JRC PVGIS', 'Specifieke PV-opbrengst Nederland 820–980 kWh/kWp en maandverdeling (aanname, niet locatiespecifiek berekend).'),
    ('NEN 1010 / NEN-EN 50160', 'Laagspanningsinstallaties en spanningskwaliteit — kader voor spanningsval, beveiliging en selectiviteit.'),
    ('Netcode elektriciteit (ACM)', 'Aansluit- en transportvoorwaarden kleinverbruik (≤ 3 × 80 A).'),
    ('NEN-EN-IEC 62933 / NPR 8040', 'Veiligheid stationaire batterijsystemen (BESS) en opstelling.'),
    ('Vibe Energy', 'Ontwerpaannames batterij (hulpenergie, degradatie), EMS-regelstrategie en indicatieve investeringsposten.'),
    ('Opdrachtgever', 'Vastgestelde uitgangspunten (45 huisjes, 3 × 35 A, 100 kW / 232 kWh, prijzen, 146 × 450 Wp).'),
]
kop(ws_br, 4, ['Bron', 'Gebruik in het model'])
for i, (b_, t) in enumerate(bronnen):
    zet(ws_br, 5 + i, 1, b_, font=F_VET); zet(ws_br, 5 + i, 2, t)
ws_br.column_dimensions['B'].width = 110
zet(ws_br, 17, 1, 'Niet gebruikt: subsidies, energiehandel en onbalansinkomsten (niet aantoonbaar haalbaar).', font=F_SUB)

# =========================================================== 1 Dashboard
ws_d = wb.create_sheet('Dashboard', 0)
ws_d.sheet_view.showGridLines = False
ws_d['A1'] = 'De Maesberg × Vibe Energy'; ws_d['A1'].font = Font(name='Arial', bold=True, size=20, color=INK)
ws_d['A2'] = 'Van dieselgenerator naar slimme centrale energieopslag — rekenmodel'; ws_d['A2'].font = Font(name='Arial', size=11, color=BLAUW, bold=True)
ws_d['A3'] = 'Kwartierdata zijn SYNTHETISCH. Bewonersinventarisatie nog niet verwerkt. Waarden met herkomst "nog te valideren" zijn indicatief.'
ws_d['A3'].font = F_SUB
ws_d.column_dimensions['A'].width = 62; ws_d.column_dimensions['B'].width = 24; ws_d.column_dimensions['C'].width = 60
kop(ws_d, 5, ['Kerncijfer', 'Waarde', 'Bron / tabblad'])
c1 = R['configuraties']['B-realistisch']
dash = [
    ('Jaarverbruik 45 huisjes (B-realistisch)', "=SUM(Kwartierprofiel!D6:D35045)*0.25", KWH, 'Kwartierprofiel'),
    ('Bandbreedte jaarverbruik (A-laag … D-hoog)', f"{st['A-laag']['jaar_kWh']:,.0f} – {st['D-hoog']['jaar_kWh']:,.0f} kWh".replace(',', '.'), None, "Verbruiksscenario's"),
    ('Operationele netlimiet', '=plim', DEC1, 'Netcapaciteit'),
    ('Realistische netenergie per dag', '=e_dag_oper', KWH, 'Netcapaciteit'),
    ('Hoogste dagverbruik (B-realistisch)', "=MAX(Energiebalans!B5:B369)", KWH, 'Energiebalans'),
    ('Dagen met energietekort (dagvraag > netenergie)', "=Energiebalans!H2", KWH, 'Energiebalans'),
    ('Diesel huidige situatie (brandstofcurve)', '=g_l', KWH, 'Generatorreferentie'),
    ('Generator draaiuren huidige situatie', '=g_u', KWH, 'Generatorreferentie'),
    ('Configuratie 1 (232 kWh, 3 × 35 A): ongedekte vraag', '=x_uns', KWH, 'Batterijsim 232 kWh (live)'),
    ('Configuratie 1: kwartieren met tekort', '=x_unsq', KWH, 'Batterijsim 232 kWh (live)'),
    ('Configuratie 1: betrouwbaar geleverd', '=x_pct', '0.00%', 'Batterijsim 232 kWh (live)'),
    ('Configuratie 1 haalbaar zonder generator?', '=IF(x_uns<0.5,"JA","NEE")', None, 'Batterijsim 232 kWh (live)'),
    ('Gekozen configuratie businesscase', f'=INDEX(Businesscase!B7:{get_column_letter(1 + len(cands))}7,keuze)', None, 'Businesscase'),
    ('Totale investering gekozen configuratie', '=capex_tot', EUR, 'Businesscase'),
    ('Netto besparing jaar 1', '=bes_j1', EUR, 'Businesscase'),
    ('Eenvoudige terugverdientijd (jaar)', "='Cashflow 15 jaar'!C24", DEC1, 'Cashflow 15 jaar'),
    ('Netto contante waarde 15 jaar (6 %)', "='Cashflow 15 jaar'!C22", EUR, 'Cashflow 15 jaar'),
    ('Technisch haalbaar?', '=IF(k_ok=1,"JA","NEE")', None, 'Businesscase'),
]
for i, (l, f, fm, b_) in enumerate(dash):
    rr = 6 + i
    zet(ws_d, rr, 1, l); zet(ws_d, rr, 2, f, fm, 'BER', Font(name='Arial', bold=True, size=12, color=INK)); zet(ws_d, rr, 3, b_)
ws_d.conditional_formatting.add('B6:B30', CellIsRule(operator='equal', formula=['"NEE"'], fill=PatternFill('solid', fgColor='FDE2E2')))
ws_d.conditional_formatting.add('B6:B30', CellIsRule(operator='equal', formula=['"JA"'], fill=PatternFill('solid', fgColor='D1FAE5')))
ws_d['A26'] = 'Vibe Energy – Eén systeem. Eén partij.'; ws_d['A26'].font = Font(name='Arial', bold=True, color=BLAUW, size=11)

# volgorde volgens opdracht
volgorde = ['Dashboard', 'Uitgangspunten', 'Bewonersinventarisatie', 'Datakwaliteit', 'Apparaatbibliotheek', 'Verbruik per woning',
            'Extrapolatie 45 woningen', "Verbruiksscenario's", 'Kwartierprofiel', 'Netcapaciteit', 'Generatorreferentie',
            'Batterijsim 232 kWh', 'Batterij en PV', 'Winterstresstest', 'Vergelijking capaciteiten', 'Energiebalans', 'Maatregelen', 'Zuinig gebruik',
            'Businesscase', 'Cashflow 15 jaar', 'Gevoeligheidsanalyse', 'Technische validatie', 'Bronnen']
wb._sheets = [wb[n] for n in volgorde]
for ws in wb.worksheets:
    ws.sheet_properties.tabColor = INK if ws.title in ('Dashboard', 'Businesscase', 'Cashflow 15 jaar') else BLAUW if ws.title in ('Uitgangspunten',) else 'B7C4FF'
wb.calculation.fullCalcOnLoad = True
uit = os.path.join(MAP, 'De-Maesberg_rekenmodel_Vibe-Energy.xlsx')
wb.save(uit)
print('geschreven', uit)
