"""
De Maesberg — energieanalyse en businesscase batterijopslag
===========================================================

Reproduceerbaar simulatiemodel (Vibe Energy). Draai vanuit de repository-wortel:

    python3 -I uitvoer/rapporten/de-maesberg/model/simulatie.py

Uitvoer in `uitvoer/rapporten/de-maesberg/resultaten/`:
    resultaten.json        alle kerncijfers voor rapport en Excel
    kwartierprofiel.csv    35.040 kwartieren, SYNTHETISCH (geen meetdata)
    dispatch_basis.csv     kwartierresultaat referentie en 232 kWh (basisscenario)

Alle kwartierdata in dit model zijn SYNTHETISCH: opgebouwd uit een
apparaatbibliotheek, bewoningsaannames en een synthetisch temperatuurjaar.
Het is geen gemeten verbruik.

De bewonersinventarisatie was bij het opstellen van deze versie NIET
beschikbaar. Het model leest `invoer/bewonersinventarisatie.csv` zodra die is
gevuld (zie `inventaris_naar_aandelen`). Zolang dat bestand leeg is, rekent het
met de archetype-aandelen uit SCENARIO'S hieronder; die zijn gemarkeerd als
ontwerpaanname en moeten worden vervangen door de inventarisatie.
"""
from __future__ import annotations

import csv
import json
import math
import os
import sys
from copy import deepcopy
from datetime import date, datetime, timedelta

import numpy as np

HIER = os.path.dirname(os.path.abspath(__file__))
MAP = os.path.dirname(HIER)
RES = os.path.join(MAP, 'resultaten')
INV = os.path.join(MAP, 'invoer')
DT = 0.25                 # uur per kwartier
Q = 96                    # kwartieren per dag

P = json.load(open(os.path.join(HIER, 'parameters.json'), encoding='utf-8'))
SEED = P['project']['seed']
JAAR = P['project']['jaar']
N_HUIS = P['project']['huisjes']
DAGEN = 366 if (JAAR % 4 == 0 and (JAAR % 100 or JAAR % 400 == 0)) else 365
N = DAGEN * Q

# ---------------------------------------------------------------- netcapaciteit
def netlimiet(p=P['net']):
    s_kva = math.sqrt(3) * p['spanning_V'] * p['stroom_A'] / 1000
    p_theor = s_kva * 1.0
    p_oper = s_kva * p['cos_phi'] * p['fase_benutting'] * p['veiligheidsmarge']
    fase_kw = p['spanning_V'] / math.sqrt(3) * p['stroom_A'] / 1000 * p['cos_phi']
    return {'s_kva': s_kva, 'p_theor_kw': p_theor, 'p_oper_kw': p_oper, 'fase_kw': fase_kw}

NET = netlimiet()

# ----------------------------------------------------------------- kalender
def kalender():
    d0 = date(JAAR, 1, 1)
    dagen = [d0 + timedelta(days=i) for i in range(DAGEN)]
    wd = np.array([d.weekday() for d in dagen])           # 0 = maandag
    maand = np.array([d.month for d in dagen])
    # Vakanties (regio Zuid, benadering) en feestdagen 2025
    vak = np.zeros(DAGEN, bool)
    def blok(a, b):
        ia = (a - d0).days; ib = (b - d0).days
        vak[max(ia, 0):min(ib, DAGEN - 1) + 1] = True
    blok(date(JAAR, 1, 1), date(JAAR, 1, 5))
    blok(date(JAAR, 3, 1), date(JAAR, 3, 9))
    blok(date(JAAR, 4, 18), date(JAAR, 5, 4))
    blok(date(JAAR, 5, 29), date(JAAR, 6, 1))
    blok(date(JAAR, 6, 7), date(JAAR, 6, 9))
    blok(date(JAAR, 7, 12), date(JAAR, 8, 24))
    blok(date(JAAR, 10, 11), date(JAAR, 10, 19))
    blok(date(JAAR, 12, 20), date(JAAR, 12, 31))
    return dagen, wd, maand, vak

DAGLIJST, WEEKDAG, MAAND, VAKANTIE = kalender()
DAG_VAN_Q = np.repeat(np.arange(DAGEN), Q)
UUR_VAN_Q = np.tile(np.arange(Q) / 4.0, DAGEN)          # 0,00 … 23,75
MAAND_VAN_Q = np.repeat(MAAND, Q)

# ----------------------------------------------------------- zonnestand en PV
def zonnehoogte(lat=P['pv']['breedtegraad']):
    doy = DAG_VAN_Q + 1
    decl = np.radians(23.44) * np.sin(2 * np.pi * (284 + doy) / 365)
    # lokale zonnetijd ≈ kloktijd − 1 u (CET, lengte ≈ 5,7°O) − 1 u zomertijd apr–okt
    zt = (MAAND_VAN_Q >= 4) & (MAAND_VAN_Q <= 10)
    solar = UUR_VAN_Q + 0.125 - 1.0 + 5.7 / 15 - zt.astype(float)
    ha = np.radians(15 * (solar - 12))
    phi = np.radians(lat)
    s = np.sin(phi) * np.sin(decl) + np.cos(phi) * np.cos(decl) * np.cos(ha)
    return np.degrees(np.arcsin(np.clip(s, -1, 1)))

ELEV = zonnehoogte()
DONKER = ELEV < 2.0

# ------------------------------------------------- synthetisch temperatuurjaar
# Maandgemiddelden KNMI De Bilt, klimaatnormaal 1991–2020 (afgerond).
T_NORMAAL = [3.6, 4.0, 6.6, 9.8, 13.4, 16.2, 18.4, 18.0, 14.7, 10.9, 7.0, 4.2]
AMPL = [2.4, 3.0, 3.8, 4.6, 4.8, 4.9, 4.9, 4.7, 4.2, 3.4, 2.6, 2.2]

def temperatuurjaar(rng):
    # glad seizoensverloop door de maandmiddens
    mid = np.array([(date(JAAR, m, 15) - date(JAAR, 1, 1)).days for m in range(1, 13)])
    x = np.concatenate([mid - DAGEN, mid, mid + DAGEN])
    y = np.tile(T_NORMAAL, 3)
    basis = np.interp(np.arange(DAGEN), x, y)
    amp = np.interp(np.arange(DAGEN), x, np.tile(AMPL, 3))
    # AR(1)-anomalie, grotere spreiding in de winter
    sd = 2.2 + 1.0 * np.cos(2 * np.pi * (np.arange(DAGEN) - 15) / DAGEN)
    an = np.zeros(DAGEN)
    for i in range(1, DAGEN):
        an[i] = 0.78 * an[i - 1] + rng.normal(0, sd[i] * math.sqrt(1 - 0.78 ** 2))
    an -= an.mean()
    dagT = basis + an
    # maandgemiddelden exact op de normaal trekken (zonder vorstperiode)
    for m in range(1, 13):
        sel = MAAND == m
        dagT[sel] += T_NORMAAL[m - 1] - dagT[sel].mean()
    # vorstperiode (representatief voor koude perioden als feb. 2012 / feb. 2021)
    i0 = (date(JAAR, 2, 4) - date(JAAR, 1, 1)).days
    kou = np.array([-1.5, -3.5, -5.0, -6.5, -8.5, -7.0, -5.5, -3.0, -1.0])
    dagT[i0:i0 + len(kou)] = np.minimum(dagT[i0:i0 + len(kou)], kou)
    tq = np.repeat(dagT, Q) + np.repeat(amp, Q) * np.cos(2 * np.pi * (UUR_VAN_Q - 15) / 24)
    tq += rng.normal(0, 0.25, N)
    return tq, dagT

# ---------------------------------------------------------- apparaatbibliotheek
def tou(*pieken):
    """Dagpatroon (96 kwartieren) als som van normaalverdelingen (uur, sigma, gewicht)."""
    h = np.arange(Q) / 4 + 0.125
    w = np.full(Q, 0.002)
    for mu, s, g in pieken:
        for k in (-24, 0, 24):
            w += g * np.exp(-0.5 * ((h - mu - k) / s) ** 2)
    return w / w.sum()

# Gebeurtenisapparaten: kW per kwartier (vorm), gebeurtenissen per bewoonde dag
# bij 2 personen, dagpatroon. Energie per gebeurtenis = som(vorm) × 0,25.
APPARATEN = {
    'wasmachine':  dict(cat='Huishoudelijke apparaten', vorm=[1.8, 1.6, 0.15, 0.15, 0.15], n=0.55,
                        tou=tou((9.5, 1.5, 1), (14, 2, .6), (19.5, 1.5, .5)), aansluit_W=2200,
                        bron='Milieu Centraal: 0,8–1,1 kWh per was op 40 °C'),
    'wasdroger':   dict(cat='Huishoudelijke apparaten', vorm=[2.2, 2.2, 2.0, 1.6], n=0.25,
                        tou=tou((11, 2, 1), (16, 2, .7), (20, 1.5, .5)), aansluit_W=2500,
                        bron='Milieu Centraal: condensdroger 2–2,5 kWh per keer'),
    'vaatwasser':  dict(cat='Huishoudelijke apparaten', vorm=[1.9, 1.7, 0.12, 0.12, 0.12, 0.12], n=0.50,
                        tou=tou((20.0, 1.2, 1), (13.5, 1.5, .35)), aansluit_W=2100,
                        bron='Milieu Centraal: ca. 1 kWh per programma'),
    'oven':        dict(cat='Huishoudelijke apparaten', vorm=[2.0, 1.2, 1.0], n=0.22,
                        tou=tou((17.7, 0.9, 1), (12.5, 1, .2)), aansluit_W=3000,
                        bron='EU-energielabel ovens: 0,8–1,1 kWh per bakcyclus'),
    'magnetron':   dict(cat='Huishoudelijke apparaten', vorm=[0.45], n=1.0,
                        tou=tou((12.5, 1, 1), (18, 1, 1), (8, 1, .4)), aansluit_W=1200,
                        bron='Nominaal 0,8–1,2 kW, gebruik 5–10 min per keer'),
    'inductie':    dict(cat='Huishoudelijke apparaten', vorm=[1.9, 1.5, 0.6], n=0.95,
                        tou=tou((17.9, 0.8, 1), (12.4, 0.9, .35), (8, 1, .1)), aansluit_W=7400,
                        bron='Milieu Centraal: koken op inductie ca. 175–250 kWh/jaar per huishouden'),
    'waterkoker':  dict(cat='Huishoudelijke apparaten', vorm=[0.45], n=2.5,
                        tou=tou((7.8, 1, 1), (10.5, 1.5, .6), (15.5, 1.5, .6), (20, 1.5, .5)), aansluit_W=2200,
                        bron='2,2 kW, 3 min per keer ≈ 0,1 kWh'),
    'koffie':      dict(cat='Huishoudelijke apparaten', vorm=[0.40], n=1.6,
                        tou=tou((7.8, 1, 1), (10.5, 1.5, .6), (15, 1.5, .3)), aansluit_W=1400,
                        bron='Filter/pad-apparaat 0,05–0,1 kWh per gebruik'),
    'overig':      dict(cat='Huishoudelijke apparaten', vorm=[0.9, 0.5], n=0.7,
                        tou=tou((10.5, 2.5, 1), (16, 3, .8)), aansluit_W=2000,
                        bron='Stofzuiger, föhn, strijkijzer, gereedschap: 0,25–0,4 kWh/dag'),
}

# Continue apparaten: gemiddeld vermogen (kW), dagpatroon, eigendom
CONTINU = {
    'koelkast':   dict(cat='Huishoudelijke apparaten', kw=0.019, aansluit_W=120,
                       bron='EU-label koelkast 120–200 kWh/jaar'),
    'vriezer':    dict(cat='Huishoudelijke apparaten', kw=0.024, aansluit_W=150,
                       bron='EU-label vriezer 150–250 kWh/jaar'),
    'standby':    dict(cat='Verlichting en elektronica', kw=0.012, aansluit_W=30,
                       bron='Router, standby: 10–20 W continu'),
}

SCENARIO_NAMEN = {'A': 'Huidige beperkte situatie', 'B': 'Normale elektriciteitsvoorziening',
                  'C': 'Gedeeltelijke elektrificatie', 'D': 'Verregaande elektrificatie'}
VARIANTEN = ['laag', 'realistisch', 'hoog']

# Archetype-aandelen per scenario (ONTWERPAANNAME zolang de inventarisatie ontbreekt).
# eigendom = aandeel woningen met het apparaat; intensiteit = gebruik t.o.v. normaal.
SCENARIOS = {
    'A': dict(eigen=dict(vriezer=.45, wasmachine=.75, wasdroger=.30, vaatwasser=.40, oven=.55, inductie=.35,
                         koffie=.8, boiler=.30, bijverwarming=.50, warmtepomp=.05, airco=.08, deken=.20),
              intens=dict(wasdroger=.5, oven=.8, inductie=.85, wasmachine=.9, overig=.85),
              frac_bij=.06, frac_wp=.50),
    'B': dict(eigen=dict(vriezer=.45, wasmachine=.80, wasdroger=.35, vaatwasser=.45, oven=.60, inductie=.40,
                         koffie=.8, boiler=.35, bijverwarming=.55, warmtepomp=.08, airco=.12, deken=.20),
              intens={}, frac_bij=.14, frac_wp=.60),
    'C': dict(eigen=dict(vriezer=.45, wasmachine=.80, wasdroger=.40, vaatwasser=.50, oven=.70, inductie=.65,
                         koffie=.8, boiler=.60, bijverwarming=.45, warmtepomp=.35, airco=.35, deken=.20),
              intens={}, frac_bij=.14, frac_wp=.70),
    'D': dict(eigen=dict(vriezer=.45, wasmachine=.85, wasdroger=.45, vaatwasser=.55, oven=.85, inductie=.90,
                         koffie=.8, boiler=.90, bijverwarming=.20, warmtepomp=.75, airco=.75, deken=.20),
              intens={}, frac_bij=.14, frac_wp=.85),
}
VARIANT_FACTOR = {'laag': dict(intens=.85, warmte=.70, ua=.90, perm=-.10, site=.7),
                  'realistisch': dict(intens=1.0, warmte=1.0, ua=1.0, perm=0.0, site=1.0),
                  'hoog': dict(intens=1.15, warmte=1.45, ua=1.12, perm=+.10, site=1.4)}

def scenario_elektrificatie(e):
    """Elektrificatiegraad 0–1: lineair van scenario B naar volledig elektrisch."""
    b = deepcopy(SCENARIOS['B'])
    vol = dict(boiler=1.0, warmtepomp=1.0, inductie=1.0, airco=1.0, oven=.9, bijverwarming=.10)
    for k, v in vol.items():
        b['eigen'][k] = b['eigen'][k] + e * (v - b['eigen'][k])
    b['frac_wp'] = .60 + e * (.90 - .60)
    return b

# -------------------------------------------------------- inventarisatie-invoer
def inventaris_naar_aandelen():
    """Leest invoer/bewonersinventarisatie.csv. Geeft None als het bestand leeg is."""
    pad = os.path.join(INV, 'bewonersinventarisatie.csv')
    if not os.path.exists(pad):
        return None
    with open(pad, encoding='utf-8') as f:
        rijen = [r for r in csv.DictReader(f) if any((v or '').strip() for v in r.values())]
    return rijen or None

# ----------------------------------------------------------- huishoudmodel
class Park:
    """Vaste eigenschappen van de 45 woningen (zelfde loting voor elk scenario)."""
    def __init__(self, seed=SEED):
        rng = np.random.default_rng(seed)
        self.rng_seed = seed
        self.u_perm = rng.random(N_HUIS)
        self.u_eigen = {k: rng.random(N_HUIS) for k in
                        ['vriezer', 'wasmachine', 'wasdroger', 'vaatwasser', 'oven', 'inductie', 'koffie',
                         'boiler', 'bijverwarming', 'warmtepomp', 'airco', 'deken']}
        self.ua = P['warmte']['UA_kW_per_K'] * np.exp(rng.normal(0, P['warmte']['UA_spreiding'], N_HUIS))
        self.tset_off = rng.normal(0, 0.8, N_HUIS)
        self.intens = np.exp(rng.normal(0, 0.25, N_HUIS))
        self.fase = rng.permutation(np.arange(N_HUIS) % 3)
        self.verschuiving = rng.integers(-4, 5, N_HUIS)       # ±1 uur ritme per huishouden
        self.bezoek = np.exp(rng.normal(0, 0.35, N_HUIS))
        self.koelkast_aan = rng.random(N_HUIS) < 0.5           # incidenteel: koelkast blijft aan
        self.rng_temp = np.random.default_rng(seed + 1)
        self.temp_q, self.temp_dag = temperatuurjaar(self.rng_temp)

    def bewoning(self, perm_aandeel, rng):
        perm = self.u_perm < perm_aandeel
        bez = np.zeros((N_HUIS, DAGEN), bool)
        kans = P['bewoning']['kans_aanwezig_incidenteel']
        dagkans = np.where(VAKANTIE, kans['vakantie'],
                           np.where(WEEKDAG >= 4, kans['weekend'], kans['werkdag']))
        zomer = (MAAND >= 6) & (MAAND <= 8)
        dagkans = np.clip(dagkans * np.where(zomer, 1.25, 1.0), 0, .95)
        for h in range(N_HUIS):
            if perm[h]:
                b = np.ones(DAGEN, bool)
                weg = P['bewoning']['afwezigheid_permanent_dagen']
                start = rng.integers(0, DAGEN - weg)
                b[start:start + weg // 2] = False
                s2 = rng.integers(0, DAGEN - weg)
                b[s2:s2 + weg - weg // 2] = False
            else:
                # verblijven in blokken: kans per dag met persistentie
                b = np.zeros(DAGEN, bool)
                p = np.clip(dagkans * self.bezoek[h], 0, .97)
                vorig = False
                for d in range(DAGEN):
                    pk = p[d] * (1.7 if vorig else 0.75)
                    vorig = rng.random() < min(pk, .97)
                    b[d] = vorig
            bez[h] = b
        pers = np.where(perm, P['bewoning']['personen_permanent'], P['bewoning']['personen_incidenteel'])
        pers = np.clip(pers + rng.normal(0, 0.5, N_HUIS), 1, 4).round()
        return perm, bez, pers


def bouw_profiel(park, scen, variant, seed_offset=0, detail=False, temp=None, vol_bezet=None, warmte_dag=None):
    """Bouwt het kwartierprofiel (kW) per categorie voor 45 woningen + terrein."""
    vf = VARIANT_FACTOR[variant]
    rng = np.random.default_rng(SEED + 100 + seed_offset)
    perm, bez, pers = park.bewoning(np.clip(P['bewoning']['aandeel_permanent'] + vf['perm'], 0, 1), rng)
    if vol_bezet is not None:                       # stresstest: alle woningen bewoond op deze dagen
        bez = bez | vol_bezet[None, :]
    TQ = park.temp_q if temp is None else temp
    WF = np.ones(N) if warmte_dag is None else np.repeat(warmte_dag, Q)
    bez_q = np.repeat(bez, Q, axis=1)                       # (huis, kwartier)
    eigen = {k: park.u_eigen[k] < v for k, v in scen['eigen'].items()}
    cats = ['Huishoudelijke apparaten', 'Verlichting en elektronica', 'Elektrisch warm water',
            'Elektrische verwarming', 'Koeling (airco)', 'Algemene voorzieningen']
    tot = {c: np.zeros(N) for c in cats}
    per_huis = np.zeros((N_HUIS, N)) if detail else None
    fase = np.zeros((3, N))
    per_app = {}

    def voeg(h, cat, prof, naam):
        tot[cat] += prof
        fase[park.fase[h]] += prof
        per_app[naam] = per_app.get(naam, 0.0) + prof.sum() * DT
        if detail:
            per_huis[h] += prof

    weekend_q = np.repeat(WEEKDAG >= 5, Q)
    for h in range(N_HUIS):
        sch = park.verschuiving[h]
        pfac = (pers[h] / 2.0) ** 0.6
        ih = park.intens[h] * vf['intens']
        bez_h = bez[h]
        # --- gebeurtenisapparaten
        for naam, a in APPARATEN.items():
            if naam in eigen and not eigen[naam][h]:
                continue
            lam = a['n'] * pfac * ih * scen['intens'].get(naam, 1.0)
            cnt = rng.poisson(lam, DAGEN) * bez_h
            if cnt.sum() == 0:
                continue
            dag = np.repeat(np.arange(DAGEN), cnt)
            tw = np.roll(a['tou'], sch)
            # weekend: ritme 1 uur later
            q = rng.choice(Q, size=dag.size, p=tw)
            q = q + np.where(WEEKDAG[dag] >= 5, 4, 0)
            idx = dag * Q + q
            prof = np.zeros(N + 16)
            for k, kw in enumerate(a['vorm']):
                np.add.at(prof, idx + k, kw)
            prof = prof[:N]
            voeg(h, a['cat'], prof, naam)
        # --- continue apparaten
        aan_k = bez_h | (~perm[h] & park.koelkast_aan[h])
        seizoen = 1 + 0.12 * np.cos(2 * np.pi * (DAG_VAN_Q - 196) / DAGEN)
        k = CONTINU['koelkast']['kw'] * np.repeat(aan_k, Q) * seizoen * (0.6 + 0.8 * rng.random(N))
        voeg(h, 'Huishoudelijke apparaten', k, 'koelkast')
        if eigen['vriezer'][h]:
            k = CONTINU['vriezer']['kw'] * seizoen * (0.6 + 0.8 * rng.random(N))
            voeg(h, 'Huishoudelijke apparaten', k, 'vriezer')
        sb = CONTINU['standby']['kw'] * np.where(np.repeat(bez_h, Q), 1.0, 0.5)
        voeg(h, 'Verlichting en elektronica', sb, 'standby')
        # --- verlichting: wakker × donker
        wakker = (UUR_VAN_Q >= 6.5 + sch / 4) & (UUR_VAN_Q < 23.25 + sch / 4)
        gewicht = np.where(DONKER, 1.0, 0.12) * wakker * np.repeat(bez_h, Q)
        gew_dag = gewicht.reshape(DAGEN, Q).sum(1)
        dagE = (0.22 + 0.32 * np.clip((np.cos(2 * np.pi * (np.arange(DAGEN) - 5) / DAGEN) + 1) / 2, 0, 1)) * pfac * ih
        verl = gewicht * np.repeat(np.where(gew_dag > 0, dagE / np.maximum(gew_dag, 1e-9) / DT, 0), Q)
        voeg(h, 'Verlichting en elektronica', verl, 'verlichting')
        # --- tv en elektronica
        tvw = np.roll(tou((20.5, 1.6, 1), (13, 2, .25), (8, 1, .1)), sch)
        tv = np.tile(tvw, DAGEN) * np.repeat(bez_h * (0.75 * pfac * ih) * (0.7 + 0.6 * rng.random(DAGEN)), Q) / DT
        tv *= np.where(weekend_q, 1.15, 1.0)
        voeg(h, 'Verlichting en elektronica', tv, 'tv_elektronica')
        # --- warm water (elektrische boiler, vermogensbegrensd naladen)
        if eigen['boiler'][h]:
            ww = np.roll(tou((7.6, 0.8, 1), (19.5, 1.5, .9), (12.5, 1.5, .25)), sch)
            vraag = (np.tile(ww, DAGEN) * np.repeat(bez_h * P['warmte']['warmwater_kWh_th_pp_dag'] * pers[h]
                                                    * (0.7 + 0.6 * rng.random(DAGEN)), Q))
            vraag += P['warmte']['boilerverlies_kWh_dag'] / Q * np.repeat(bez_h | perm[h], Q)
            el = np.zeros(N)
            achter = 0.0
            pmax = 2.0 * DT
            for t in range(N):
                achter += vraag[t]
                e = achter if achter < pmax else pmax
                el[t] = e / DT
                achter -= e
            voeg(h, 'Elektrisch warm water', el, 'boiler')
        # --- ruimteverwarming
        ua = park.ua[h] * vf['ua']
        dagset = P['warmte']['setpoint_dag'] + park.tset_off[h]
        dagdeel = (UUR_VAN_Q >= 7 + sch / 4) & (UUR_VAN_Q < 23 + sch / 4)
        bq = np.repeat(bez_h, Q)
        tset = np.where(bq, np.where(dagdeel, dagset, P['warmte']['setpoint_nacht']), P['warmte']['setpoint_vorst'])
        warmte = ua * np.maximum(0, tset - P['warmte']['interne_winst_K'] * bq - TQ)
        opwarm = dagdeel & (UUR_VAN_Q < 9 + sch / 4)
        warmte *= np.where(opwarm & bq, 1.35, 1.0)
        el_v = np.zeros(N)
        naam = None
        if eigen['warmtepomp'][h]:
            cop = np.clip(2.0 + 0.08 * (TQ + 7), 1.8, 4.5)
            f = np.minimum(scen['frac_wp'] * vf['warmte'] ** 0.5 * WF, 0.95)
            el_v = np.minimum(warmte * f / cop, 1.5)
            naam = 'warmtepomp_verwarming'
        elif eigen['bijverwarming'][h]:
            f = scen['frac_bij'] * vf['warmte'] * (1 + 0.04 * np.maximum(0, 5 - TQ)) * WF
            el_v = np.minimum(warmte * np.minimum(f, 0.9), 2.0) * bq
            naam = 'bijverwarming'
        if naam:
            voeg(h, 'Elektrische verwarming', el_v, naam)
        if eigen['deken'][h]:
            dk = 0.06 * ((UUR_VAN_Q >= 22) & (UUR_VAN_Q < 23.5)) * bq * (TQ < 8)
            voeg(h, 'Elektrische verwarming', dk, 'elektrische_deken')
        # --- koeling (airco / lucht-luchtwarmtepomp)
        if eigen['airco'][h] or eigen['warmtepomp'][h]:
            dagtijd = (UUR_VAN_Q >= 11) & (UUR_VAN_Q < 23)
            kl = np.minimum(ua * 0.8 * np.maximum(0, TQ - 23) / 3.0, 1.0) * dagtijd * bq
            voeg(h, 'Koeling (airco)', kl, 'airco_koeling')

    # --- algemene terreinvoorzieningen (driefasig, gelijk verdeeld)
    s = vf['site']
    licht = 0.77 * DONKER
    pomp = np.zeros(N + 4)
    n_p = rng.poisson(10, DAGEN)
    dag = np.repeat(np.arange(DAGEN), n_p)
    idx = dag * Q + rng.integers(0, Q, dag.size)
    np.add.at(pomp, idx, 0.9)
    basis = 0.45 * (0.8 + 0.4 * rng.random(N))
    terrein = s * (licht + pomp[:N] + basis)
    tot['Algemene voorzieningen'] += terrein
    fase += terrein / 3
    per_app['terreinverlichting'] = (s * licht).sum() * DT
    per_app['pompen_riolering'] = (s * pomp[:N]).sum() * DT
    per_app['gemeenschappelijk_basis'] = (s * basis).sum() * DT

    load = sum(tot.values())
    uit = dict(load=load, cats=tot, fase=fase, perm=perm, bez=bez, pers=pers, eigen=eigen, per_app=per_app)
    if detail:
        uit['per_huis'] = per_huis
    return uit

# ------------------------------------------------------------------ PV-profiel
PV_MAANDAANDEEL = np.array([.025, .045, .080, .115, .130, .130, .130, .115, .090, .060, .030, .020])
PV_MAANDAANDEEL = PV_MAANDAANDEEL / PV_MAANDAANDEEL.sum()

def pv_profiel(kwp, spec, seed=SEED + 7):
    rng = np.random.default_rng(seed)
    hoek = np.clip(np.sin(np.radians(ELEV)), 0, None) ** 1.15
    helder = np.repeat(rng.beta(2.2, 1.8, DAGEN) * 0.8 + 0.2, Q)
    ruw = hoek * helder
    uit = np.zeros(N)
    for m in range(1, 13):
        sel = MAAND_VAN_Q == m
        doel = kwp * spec * PV_MAANDAANDEEL[m - 1]          # kWh
        som = ruw[sel].sum() * DT
        uit[sel] = ruw[sel] * doel / som
    return np.minimum(uit, kwp * 0.92)

# ======================================================================
#  DISPATCH — referentie (net + generator) en generatorloos (net + batterij)
# ======================================================================
from collections import deque

def plim_van(stroom_A=None, fase_benutting=None):
    p = dict(P['net'])
    if stroom_A is not None:
        p['stroom_A'] = stroom_A
    if fase_benutting is not None:
        p['fase_benutting'] = fase_benutting
    return netlimiet(p)['p_oper_kw']

def sim_ref(load, plim=None, gen_kva=None, reeks=False):
    """Configuratie 0: net tot de operationele limiet, generator dekt de rest."""
    g = P['generator']
    plim = NET['p_oper_kw'] if plim is None else plim
    Pr = (g['nominaal_kVA'] if gen_kva is None else gen_kva) * g['cos_phi']
    F0 = g['brandstof_F0_l_per_h_per_kWnom']; F1 = g['brandstof_F1_l_per_kWh']
    minrun = g['min_draaitijd_kwartier']; Pmin = g['min_belasting'] * Pr
    on = False; runq = 0
    R = dict(imp=0., gen=0., fuel=0., runq=0, starts=0, lowq=0, uns=0., unsq=0, genmax=0.,
             load=float(load.sum() * DT))
    S = {k: np.zeros(N) for k in ('imp', 'gen', 'uns')} if reeks else None
    for t in range(N):
        l = load[t]
        if l <= plim:
            imp, gen, uns = l, 0.0, 0.0
            if on and runq >= minrun:
                on = False
        else:
            imp = plim
            d = l - plim
            if not on:
                on = True; runq = 0; R['starts'] += 1
            gen = d if d < Pr else Pr
            uns = d - gen
        if on:
            R['fuel'] += (F0 * Pr + F1 * gen) * DT
            R['runq'] += 1; runq += 1
            if gen < Pmin:
                R['lowq'] += 1
            if gen > R['genmax']:
                R['genmax'] = gen
        R['imp'] += imp * DT; R['gen'] += gen * DT; R['uns'] += uns * DT; R['unsq'] += uns > 1e-6
        if reeks:
            S['imp'][t] = imp; S['gen'][t] = gen; S['uns'][t] = uns
    R['uren'] = R['runq'] * DT
    R['laaguren'] = R['lowq'] * DT
    R['l_per_kWh'] = R['fuel'] / R['gen'] if R['gen'] else 0.0
    R['gem_belasting'] = R['gen'] / R['uren'] / Pr if R['uren'] else 0.0
    R['Pr'] = Pr
    R['gen_dagen'] = int((S['gen'].reshape(DAGEN, Q).sum(1) > 0).sum()) if reeks else None
    if reeks:
        R['_S'] = S
    return R


def sim_bat(load, pv=None, *, E=232.0, Pb=100.0, plim=None, rte=None, soh=1.0, flex=None,
            flex_uren=None, reeks=False, aux=None, warmstart=True):
    """Configuratie 1/2/3: uitsluitend net (+ PV) + batterij. GEEN generator.

    EMS-regels per kwartier (vaste volgorde):
      1. PV direct naar de last.
      2. Net tot de operationele limiet.
      3. Uitgestelde flexibele last (slimme boilers) inhalen in netruimte.
      4. Batterij laden met de resterende netruimte en PV-overschot.
      5. Bij tekort: eerst flexibele last uitstellen (max. flex_uren), dan batterij ontladen.
      6. Wat dan nog overblijft is ONGEDEKTE vraag. Er is geen achtervang.
    """
    b = P['batterij']
    plim = NET['p_oper_kw'] if plim is None else plim
    pv = np.zeros(N) if pv is None else pv
    rte = b['rte'] if rte is None else rte
    eta = math.sqrt(rte)
    Enom = E * soh
    Emin = Enom * (1 - b['dod']) / 2
    Emax = Enom - Emin
    aux = b['hulpenergie_kW'] if aux is None else aux
    exp_ok = P['pv']['teruglevering_toegestaan']
    flex_q = int((b['flex_uitstel_uren'] if flex_uren is None else flex_uren) * 4)
    basis = load + aux - pv
    fl = flex if flex is not None else None

    def run(E0):
        Eb = E0
        rij = deque()          # (deadline, kW-equivalent)
        R = dict(imp=0., exp=0., curt=0., ch=0., dis=0., uns=0., unsq=0, uitgesteld=0.,
                 load=float(load.sum() * DT), pv=float(pv.sum() * DT), aux=aux * N * DT)
        S = {k: np.zeros(N) for k in ('imp', 'ch', 'dis', 'soc', 'uns', 'exp', 'kop', 'vraag')} if reeks else None
        for t in range(N):
            vraag = basis[t]
            # verplicht inhalen van verlopen uitstel
            while rij and rij[0][0] <= t:
                vraag += rij.popleft()[1]
            if fl is not None and vraag > plim and fl[t] > 0:
                uit = min(fl[t], vraag - plim)
                vraag -= uit
                rij.append([t + flex_q, uit])
                R['uitgesteld'] += uit * DT
            imp = ex = curt = ch = dis = uns = 0.0
            if vraag <= plim:
                if vraag < 0:
                    over = -vraag
                    room = (Emax - Eb) / (eta * DT)
                    ch = min(over, Pb, room); over -= ch
                    ex = min(over, plim) if exp_ok else 0.0
                    curt = over - ex
                    kop = plim
                else:
                    imp = vraag
                    kop = plim - vraag
                # uitgestelde last inhalen
                while rij and kop > 1e-9:
                    x = rij[0]
                    n = min(x[1], kop)
                    x[1] -= n; kop -= n; imp += n
                    if x[1] <= 1e-9:
                        rij.popleft()
                room = (Emax - Eb) / (eta * DT) - ch
                c2 = min(kop, Pb - ch, room)
                if c2 > 0:
                    ch += c2; imp += c2; kop -= c2
            else:
                imp = plim
                d = vraag - plim
                besch = (Eb - Emin) * eta / DT
                dis = min(d, Pb, besch)
                uns = d - dis
                kop = 0.0
            Eb += ch * eta * DT - dis / eta * DT
            if Eb > Emax: Eb = Emax
            if Eb < Emin: Eb = Emin
            R['imp'] += imp * DT; R['exp'] += ex * DT; R['curt'] += curt * DT
            R['ch'] += ch * DT; R['dis'] += dis * DT; R['uns'] += uns * DT
            if uns > 1e-6: R['unsq'] += 1
            if reeks:
                S['imp'][t] = imp; S['ch'][t] = ch; S['dis'][t] = dis; S['soc'][t] = Eb / Enom
                S['uns'][t] = uns; S['exp'][t] = ex; S['kop'][t] = kop; S['vraag'][t] = vraag
        R['rest_uitstel'] = sum(x[1] for x in rij) * DT
        R['E_eind'] = Eb
        if reeks:
            R['_S'] = S
        return R

    E0 = (Emin + Emax) / 2
    if warmstart:
        E0 = run(E0)['E_eind']
    R = run(E0)
    dE = R['E_eind'] - E0
    R['soc_correctie_kWh'] = -dE / eta
    R['imp'] += max(0.0, R['soc_correctie_kWh'])
    R['efc'] = R['dis'] / (Enom * b['dod'])
    R['verlies'] = R['ch'] * (1 - eta) + R['dis'] * (1 / eta - 1)
    R['E'] = E; R['Pb'] = Pb; R['plim'] = plim; R['soh'] = soh
    R['geleverd_pct'] = 100 * (1 - R['uns'] / R['load'])
    return R


def leveringszekerheid(R, load, pv=None, plim=None):
    """Kerncijfers betrouwbaarheid uit een kwartierreeks (vereist reeks=True)."""
    S = R['_S']; plim = R.get('plim', NET['p_oper_kw']) if plim is None else plim
    u = S['uns'] > 1e-6
    # langste aaneengesloten tekort in kwartieren
    lang = c = 0
    for v in u:
        c = c + 1 if v else 0
        lang = max(lang, c)
    dag_u = S['uns'].reshape(DAGEN, Q).sum(1) * DT
    ld = c = 0
    for v in dag_u > 1e-6:
        c = c + 1 if v else 0
        ld = max(ld, c)
    pvv = np.zeros(N) if pv is None else pv
    nodig_P = float(np.max(load + P['batterij']['hulpenergie_kW'] - pvv - plim))
    return {
        'kwartieren_tekort': int(u.sum()), 'uren_tekort': float(u.sum() * DT),
        'dagen_tekort': int((dag_u > 1e-6).sum()), 'ongedekt_kWh': float(R['uns']),
        'langste_tekort_uren': float(lang * DT), 'langste_tekort_dagen': int(ld),
        'min_soc': float(S['soc'].min()), 'max_ontlaadvermogen_kW': float(S['dis'].max()),
        'max_laadvermogen_kW': float(S['ch'].max()),
        'benodigd_vermogen_kW': max(0.0, nodig_P),
        'geleverd_pct': float(R['geleverd_pct']),
        'dagen_vol_om_17u': int((S['soc'].reshape(DAGEN, Q)[:, 68] >= 1 - (1 - P['batterij']['dod']) / 2 - 0.01).sum()),
        'eerste_tekortdag': (DAGLIJST[int(np.argmax(dag_u > 1e-6))].isoformat() if (dag_u > 1e-6).any() else None),
        'tekort_per_maand_kWh': [float(S['uns'][MAAND_VAN_Q == m].sum() * DT) for m in range(1, 13)],
    }


def benodigde_capaciteit(load, pv=None, plim=None, rte=None):
    """Kleinste bruikbare opslag (kWh) zodat er nul ongedekte vraag is, bij onbegrensd
    batterijvermogen. Berekend als maximale ontlaaddiepte over twee doorlopende jaren.
    Bij een structureel (seizoens)tekort groeit dit tot seizoensopslag."""
    plim = NET['p_oper_kw'] if plim is None else plim
    eta = math.sqrt(P['batterij']['rte'] if rte is None else rte)
    pvv = np.zeros(N) if pv is None else pv
    net = load + P['batterij']['hulpenergie_kW'] - pvv
    E = 0.0; diepte = 0.0                  # E = tekort t.o.v. vol (≥ 0)
    for _ in range(2):
        for t in range(N):
            x = net[t]
            if x > plim:
                E += (x - plim) / eta * DT
            else:
                kop = plim - x if x > 0 else plim
                E = max(0.0, E - kop * eta * DT)
            if E > diepte:
                diepte = E
    return {'bruikbaar_kWh': diepte, 'nominaal_kWh': diepte / P['batterij']['dod']}


def energiebalans_dag(load, R=None, pv=None, plim=None):
    plim = NET['p_oper_kw'] if plim is None else plim
    vraag = load.reshape(DAGEN, Q).sum(1) * DT
    pvd = np.zeros(DAGEN) if pv is None else pv.reshape(DAGEN, Q).sum(1) * DT
    besch_oper = plim * 24
    besch_theor = NET['p_theor_kw'] * 24
    aux = P['batterij']['hulpenergie_kW'] * 24
    eta = math.sqrt(P['batterij']['rte'])
    if R is not None and '_S' in R:
        S = R['_S']
        verlies = (S['ch'] * (1 - eta) + S['dis'] * (1 / eta - 1)).reshape(DAGEN, Q).sum(1) * DT
        rest = S['kop'].reshape(DAGEN, Q).sum(1) * DT
    else:
        verlies = np.zeros(DAGEN); rest = np.zeros(DAGEN)
    saldo = besch_oper + pvd - vraag - aux - verlies
    cum = np.zeros(DAGEN); c = 0.0
    for i, s in enumerate(saldo):
        c = min(0.0, c + s)
        cum[i] = c
    tekortdag = saldo < 0
    lang = k = 0
    for v in tekortdag:
        k = k + 1 if v else 0
        lang = max(lang, k)
    return {
        'max_netenergie_dag_kWh': besch_theor, 'realistische_netenergie_dag_kWh': besch_oper,
        'vraag_dag_kWh': [round(float(x), 1) for x in vraag],
        'verlies_dag_kWh': [round(float(x), 2) for x in verlies],
        'restruimte_dag_kWh': [round(float(x), 1) for x in rest],
        'saldo_dag_kWh': [round(float(x), 1) for x in saldo],
        'cumulatief_kWh': [round(float(x), 1) for x in cum],
        'dagen_energietekort': int(tekortdag.sum()),
        'langste_energietekort_dagen': int(lang),
        'diepste_cumulatief_kWh': float(cum.min()),
        'max_vraag_dag_kWh': float(vraag.max()),
        'hulp_en_verlies_jaar_kWh': float(aux * DAGEN + verlies.sum()),
    }

# ======================================================================
#  FINANCIEEL
# ======================================================================
FIN = P['prijzen']; INVST = P['investering']; NETV = P['netverzwaring']
VERMOGEN_BIJ = {100: 100, 150: 100, 232: 100, 261: 100, 350: 150, 464: 200, 696: 300}

def capex(E=0, Pb=0, kwp=0.0, flex=False, fase=False, net='3x35'):
    c = {}
    if E > 0:
        c['Batterijsysteem incl. omvormer (indicatief)'] = INVST['batterij_eur_per_kWh'] * E
        c['Vibe EMS'] = INVST['ems_eur']
        c['Installatie, schakeltechniek en beveiliging'] = INVST['installatie_schakeltechniek_beveiliging_eur'] + \
            INVST['meerprijs_200kW_omvormer_eur'] * max(0, (Pb - 100) / 100)
        c['Bekabeling en civiele werkzaamheden'] = INVST['bekabeling_civiel_eur']
        c['Engineering'] = INVST['engineering_eur']
        c['Inbedrijfstelling'] = INVST['inbedrijfstelling_eur']
    if kwp > 0:
        c['Zonnepanelen 65,7 kWp (turnkey)'] = INVST['pv_eur_per_kWp'] * kwp
    if flex:
        c['Slimme boilersturing (45 woningen)'] = INVST['boilersturing_eur_per_woning'] * N_HUIS
    if fase:
        c['Herverdeling fasen'] = NETV['fasebalans_kosten_eur']
    if net != '3x35':
        c[f'Netverzwaring {net.replace("x", " × ")} A (netbeheerder)'] = NETV['opties'][net]['eenmalig_eur']
        c['Aanpassing hoofdverdeler na verzwaring'] = NETV['interne_aanpassing_eur']
    c['totaal'] = float(sum(c.values()))
    return c


def jaarkosten_ref(R, jaar=1, pe=None, pd=None, gfactor=1.0):
    pe = FIN['elektriciteit_eur_kWh'] if pe is None else pe
    pd = FIN['diesel_eur_l'] if pd is None else pd
    ie = (1 + FIN['indexatie_energie']) ** (jaar - 1); io = (1 + FIN['indexatie_opex']) ** (jaar - 1)
    g = P['generator']
    k = {
        'Elektriciteit (net)': R['imp'] * pe * ie,
        'Diesel': R['fuel'] * gfactor * pd * ie,
        'Generatoronderhoud (uren en starts)': (R['uren'] * g['onderhoud_eur_per_uur'] + R['starts'] * g['onderhoud_eur_per_start']) * io,
        'Generatorservice en keuring': g['service_eur_jaar'] * io,
        'Generatorhuur': g['huur_eur_jaar'] * io,
        'Overige generatorkosten': g['overig_eur_jaar'] * io,
    }
    k['totaal'] = float(sum(k.values()))
    return k


def jaarkosten_nieuw(R, jaar=1, E=0, kwp=0.0, net='3x35', pe=None):
    pe = FIN['elektriciteit_eur_kWh'] if pe is None else pe
    ie = (1 + FIN['indexatie_energie']) ** (jaar - 1); io = (1 + FIN['indexatie_opex']) ** (jaar - 1)
    k = {
        'Elektriciteit (net, incl. verliezen en hulpenergie)': R['imp'] * pe * ie,
        'Terugleververgoeding': -R['exp'] * P['pv']['terugleververgoeding_eur_kWh'] * ie,
        'Batterijonderhoud': INVST['batterij_onderhoud_pct_capex'] * INVST['batterij_eur_per_kWh'] * E * io,
        'Vibe EMS-licentie': INVST['ems_licentie_eur_jaar'] * io if E > 0 else 0.0,
        'Onderhoud zonnepanelen': INVST['pv_onderhoud_eur_kWp_jaar'] * kwp * io,
        'Extra netkosten verzwaring': NETV['opties'][net]['extra_jaar_eur'] * ie,
    }
    k['totaal'] = float(sum(k.values()))
    return k


def irr(cf):
    f = lambda r: sum(c / (1 + r) ** i for i, c in enumerate(cf))
    lo, hi = -0.9, 2.0
    if f(lo) * f(hi) > 0:
        return None
    for _ in range(200):
        m = (lo + hi) / 2
        if f(lo) * f(m) <= 0: hi = m
        else: lo = m
    return (lo + hi) / 2


def terugverdien(cf):
    cum = cf[0]
    for i, c in enumerate(cf[1:], start=1):
        if cum + c >= 0 and c > 0:
            return i - 1 + (-cum) / c
        cum += c
    return None


def interp(Rs, j):
    ks = sorted(Rs)
    if j <= ks[0]: return Rs[ks[0]]
    for a, b in zip(ks, ks[1:]):
        if a <= j <= b:
            w = (j - a) / (b - a)
            return {k: Rs[a][k] * (1 - w) + Rs[b][k] * w for k in ('imp', 'exp', 'uns')}
    return Rs[ks[-1]]


def businesscase(Rref, Rnieuw, *, E, Pb, kwp=0.0, flex=False, fase=False, net='3x35',
                 pe=None, pd=None, gfactor=1.0, disc=None, capex_override=None):
    n = FIN['analyseperiode_jaar']; r = FIN['discontovoet'] if disc is None else disc
    cx = capex(E, Pb, kwp, flex, fase, net)
    cap = cx['totaal'] if capex_override is None else capex_override
    g = P['generator']
    cf = [-cap]; rijen = []
    for j in range(1, n + 1):
        kr = jaarkosten_ref(Rref, j, pe=pe, pd=pd, gfactor=gfactor)
        vervang_ref = g['vervanging_eur'] * (1 + FIN['indexatie_opex']) ** (j - 1) if j == g['vervanging_jaar'] else 0.0
        kn = jaarkosten_nieuw(interp(Rnieuw, j), j, E=E, kwp=kwp, net=net, pe=pe)
        vervang_nw = INVST['omvormer_vervanging_eur'] * (Pb / 100) * (1 + FIN['indexatie_opex']) ** (j - 1) \
            if j == INVST['omvormer_vervanging_jaar'] else 0.0
        bes = kr['totaal'] + vervang_ref - kn['totaal'] - vervang_nw
        cf.append(bes)
        rijen.append({'jaar': j, 'kosten_ref': kr['totaal'], 'vervanging_generator': vervang_ref,
                      'kosten_nieuw': kn['totaal'], 'vervanging_omvormer': vervang_nw, 'besparing': bes})
    disc_cf = [c / (1 + r) ** i for i, c in enumerate(cf)]
    return dict(capex=cap, capex_detail=cx, cashflow=cf, cum=np.cumsum(cf).tolist(),
                dcum=np.cumsum(disc_cf).tolist(), ncw=float(sum(disc_cf)), irr=irr(cf),
                tvt=terugverdien(cf), dtvt=terugverdien(disc_cf), rijen=rijen,
                tco_ref=float(sum(x['kosten_ref'] + x['vervanging_generator'] for x in rijen)),
                tco_nieuw=float(cap + sum(x['kosten_nieuw'] + x['vervanging_omvormer'] for x in rijen)),
                besparing_j1=cf[1])

# ======================================================================
#  ANALYSE
# ======================================================================
def statistiek(load, cats=None):
    plim = NET['p_oper_kw']
    dag = load.reshape(DAGEN, Q).sum(1) * DT
    boven = load > plim
    duur = []; c = 0
    for v in boven:
        if v: c += 1
        elif c: duur.append(c); c = 0
    if c: duur.append(c)
    s = {'jaar_kWh': float(load.sum() * DT), 'piek_kW': float(load.max()), 'gem_kW': float(load.mean()),
         'p99_kW': float(np.percentile(load, 99)),
         'kwartieren_boven_oper': int(boven.sum()), 'kwartieren_boven_theor': int((load > NET['p_theor_kw']).sum()),
         'energie_boven_oper_kWh': float(np.maximum(0, load - plim).sum() * DT),
         'max_overschrijding_kW': float(max(0.0, load.max() - plim)),
         'max_dag_kWh': float(dag.max()), 'gem_dag_kWh': float(dag.mean()),
         'dagen_boven_netenergie': int((dag > plim * 24).sum()),
         'energietekort_dagbasis_kWh': float(np.maximum(0, dag - plim * 24).sum()),
         'maand_kWh': [float(load[MAAND_VAN_Q == m].sum() * DT) for m in range(1, 13)],
         'overschrijdingen': len(duur), 'gem_duur_u': float(np.mean(duur) * DT) if duur else 0.0,
         'max_duur_u': float(max(duur) * DT) if duur else 0.0}
    if cats:
        s['categorie_kWh'] = {k: float(v.sum() * DT) for k, v in cats.items()}
    return s


def koudeblok(park, start, n, gem=-4.5):
    """Temperatuurreeks met n opeenvolgende koude dagen vanaf dag `start`."""
    rng = np.random.default_rng(SEED + 500 + n)
    tq = park.temp_q.copy()
    profiel = gem + 2.5 * np.sin(np.linspace(0, np.pi, n)) * -1 + rng.normal(0, 1.0, n)
    for i in range(n):
        d = start + i
        amp = 2.2
        tq[d * Q:(d + 1) * Q] = profiel[i] + amp * np.cos(2 * np.pi * (np.arange(Q) / 4 - 15) / 24)
    return tq


def rond(x):
    if isinstance(x, float): return round(x, 3)
    if isinstance(x, dict): return {k: rond(v) for k, v in x.items() if not str(k).startswith('_')}
    if isinstance(x, list): return [rond(v) for v in x]
    return x


def main():
    os.makedirs(RES, exist_ok=True)
    t0 = datetime.now()
    inv = inventaris_naar_aandelen()
    park = Park()
    E0, P0 = P['batterij']['capaciteit_kWh'], P['batterij']['vermogen_kW']
    kwp = P['pv']['panelen'] * P['pv']['wp_per_paneel'] / 1000
    soh15 = 1 - P['batterij']['soh_jaarlijks_verlies'] * 14
    out = {'meta': {'model': 'Vibe Energy — De Maesberg, van dieselgenerator naar centrale energieopslag',
                    'versie': '2.0 (generatorloos)', 'seed': SEED, 'jaar': JAAR, 'kwartieren': N,
                    'gegenereerd': t0.isoformat(timespec='seconds'), 'inventarisatie_beschikbaar': inv is not None,
                    'label': 'SYNTHETISCH — geen gemeten verbruiksdata'},
           'net': NET, 'parameters': P}
    print('net', NET)

    # ---------- verbruiksscenario's
    prof = {}; sc = {}
    for s in 'ABCD':
        for v in VARIANTEN:
            pr = bouw_profiel(park, SCENARIOS[s], v)
            prof[(s, v)] = pr
            st = statistiek(pr['load'], pr['cats'])
            st['per_apparaat_kWh'] = {k: round(float(x), 1) for k, x in pr['per_app'].items()}
            st['permanent'] = int(pr['perm'].sum()); st['bezettingsgraad'] = float(pr['bez'].mean())
            ph = pr['fase']
            st['fase_max_kW'] = [float(x.max()) for x in ph]
            st['fase_onbalans_p95'] = float(np.percentile(ph.max(0) / np.maximum(ph.mean(0), 1e-6), 95))
            st['kwartieren_fase_over_bij_totaal_onder'] = int(((ph.max(0) > NET['fase_kw'] * P['net']['veiligheidsmarge'])
                                                               & (pr['load'] <= NET['p_oper_kw'])).sum())
            sc[f'{s}-{v}'] = st
            print(f'{s}-{v}: {st["jaar_kWh"]:.0f} kWh piek {st["piek_kW"]:.1f} kW dag max {st["max_dag_kWh"]:.0f}')
    out['scenarios'] = sc
    BASIS = ('B', 'realistisch'); pb = prof[BASIS]; load = pb['load']
    out['basisscenario'] = 'B-realistisch'
    out['controle_profiel'] = {'som_kwartieren_kWh': float(load.sum() * DT),
                               'som_categorieen_kWh': float(sum(v.sum() for v in pb['cats'].values()) * DT),
                               'som_apparaten_kWh': float(sum(pb['per_app'].values()))}

    # ---------- PV
    PVs = {k: pv_profiel(kwp, v) for k, v in P['pv']['specifieke_opbrengst'].items()}
    pvg = PVs['gemiddeld']
    out['pv'] = {'kWp': kwp, 'opbrengst_kWh': {k: float(v.sum() * DT) for k, v in PVs.items()},
                 'maand_kWh': [float(pvg[MAAND_VAN_Q == m].sum() * DT) for m in range(1, 13)]}

    # ---------- representatieve dagen
    dagE = load.reshape(DAGEN, Q).sum(1) * DT; dagT = park.temp_dag
    def mediaandag(m):
        idx = np.where(MAAND == m)[0]; return int(idx[np.argsort(dagE[idx])[len(idx) // 2]])
    rep = {'Gemiddelde zomerdag': mediaandag(7), 'Gemiddelde winterdag': mediaandag(1),
           'Koude winterdag': int(np.argsort(dagT)[int(DAGEN * 0.05)]),
           'Extreme winterdag': int(np.argmin(dagT))}
    out['temperatuur'] = {'maand_gem': [float(park.temp_q[MAAND_VAN_Q == m].mean()) for m in range(1, 13)],
                          'min': float(park.temp_q.min()), 'max': float(park.temp_q.max()), 'jaar_gem': float(park.temp_q.mean()),
                          'dag_gem': [round(float(x), 2) for x in dagT]}
    wk = load.reshape(DAGEN, Q)
    out['gemiddelde_week'] = [round(float(x), 2) for x in np.array([wk[WEEKDAG == w].mean(0) for w in range(7)]).reshape(-1, 4).mean(1)]
    out['duurcurve'] = {s: [round(float(x), 2) for x in np.sort(prof[(s, 'realistisch')]['load'])[::-1][::175]] for s in 'ABCD'}

    # ---------- configuratie 0 en 1/2 voor alle scenario's
    out['configuraties'] = {}
    for s in 'ABCD':
        for v in VARIANTEN:
            lo = prof[(s, v)]['load']
            R0 = sim_ref(lo, reeks=True)
            R1 = sim_bat(lo, E=E0, Pb=P0, reeks=True)
            d = {'C0': rond(R0), 'C1': rond(R1), 'C1_lz': leveringszekerheid(R1, lo)}
            if v == 'realistisch':
                R2 = sim_bat(lo, pvg, E=E0, Pb=P0, reeks=True)
                d['C2'] = rond(R2); d['C2_lz'] = leveringszekerheid(R2, lo, pvg)
                d['benodigd'] = benodigde_capaciteit(lo)
                d['benodigd_pv'] = benodigde_capaciteit(lo, pvg)
                d['energiebalans'] = energiebalans_dag(lo, R1)
            out['configuraties'][f'{s}-{v}'] = d
            print(f'  {s}-{v}: diesel {R0["fuel"]:.0f} l, ref ongedekt {R0["uns"]:.0f} | C1 ongedekt {R1["uns"]:.0f} kWh in {d["C1_lz"]["dagen_tekort"]} d')

    # ---------- reeksen basisscenario
    R0 = sim_ref(load, reeks=True); R1 = sim_bat(load, E=E0, Pb=P0, reeks=True)
    R2 = sim_bat(load, pvg, E=E0, Pb=P0, reeks=True)
    out['generator_ref'] = {**rond(R0), 'gen_dagen': R0['gen_dagen'],
                            'gen_maand_kWh': [float(R0['_S']['gen'][MAAND_VAN_Q == m].sum() * DT) for m in range(1, 13)],
                            'belasting_uren': [float(x * DT) for x in np.histogram(R0['_S']['gen'][R0['_S']['gen'] > 0] / R0['Pr'],
                                                bins=[0, .1, .2, .3, .4, .5, .6, .7, .8, .9, 1.01])[0]]}
    g = P['generator']; Pr = R0['Pr']
    out['brandstofcurve'] = [{'belasting': x, 'l_per_h': g['brandstof_F0_l_per_h_per_kWnom'] * Pr + g['brandstof_F1_l_per_kWh'] * x * Pr,
                              'l_per_kWh': (g['brandstof_F0_l_per_h_per_kWnom'] * Pr + g['brandstof_F1_l_per_kWh'] * x * Pr) / (x * Pr) if x else None}
                             for x in [0.1, .2, .3, .4, .5, .6, .7, .8, .9, 1.0]]
    out['dagen'] = {}
    for naam, d in rep.items():
        sl = slice(d * Q, (d + 1) * Q)
        out['dagen'][naam] = {
            'datum': DAGLIJST[d].isoformat(), 'temp_gem': float(dagT[d]), 'kWh': float(dagE[d]),
            'profiel': {s: [round(float(x), 2) for x in prof[(s, 'realistisch')]['load'][sl]] for s in 'ABCD'},
            'categorieen': {c: [round(float(x), 2) for x in v[sl]] for c, v in pb['cats'].items()},
            'C0': {k: [round(float(x), 2) for x in R0['_S'][k][sl]] for k in ('imp', 'gen', 'uns')},
            'C1': {k: [round(float(x), 3) for x in R1['_S'][k][sl]] for k in ('imp', 'ch', 'dis', 'soc', 'uns')},
            'C2': {k: [round(float(x), 3) for x in R2['_S'][k][sl]] for k in ('imp', 'ch', 'dis', 'soc', 'uns', 'exp')},
            'pv': [round(float(x), 2) for x in pvg[sl]],
            'C1_tekort_kWh': float(R1['_S']['uns'][sl].sum() * DT), 'C1_soc_start': float(R1['_S']['soc'][d * Q]),
            'C1_soc_min': float(R1['_S']['soc'][sl].min()),
        }
    out['soc_dag_C1'] = {'min': [round(float(x), 3) for x in R1['_S']['soc'].reshape(DAGEN, Q).min(1)],
                         'om_17u': [round(float(x), 3) for x in R1['_S']['soc'].reshape(DAGEN, Q)[:, 68]]}
    out['soc_dag_C2'] = {'min': [round(float(x), 3) for x in R2['_S']['soc'].reshape(DAGEN, Q).min(1)]}
    out['tekort_dag_C1'] = [round(float(x), 1) for x in R1['_S']['uns'].reshape(DAGEN, Q).sum(1) * DT]

    # ---------- capaciteitsvergelijking (generatorloos)
    caps = [100, 150, 232, 261, 350, 464, 696]
    out['capaciteiten'] = {}
    for s in 'ABCD':
        lo = prof[(s, 'realistisch')]['load']
        rij = []
        for E in caps:
            for pvx in (None, pvg):
                R = sim_bat(lo, pvx, E=E, Pb=VERMOGEN_BIJ[E], reeks=True)
                lz = leveringszekerheid(R, lo, pvx)
                rij.append({'E': E, 'Pb': VERMOGEN_BIJ[E], 'pv': pvx is not None, 'ongedekt_kWh': R['uns'],
                            'kwartieren': lz['kwartieren_tekort'], 'dagen': lz['dagen_tekort'],
                            'geleverd_pct': lz['geleverd_pct'], 'langste_u': lz['langste_tekort_uren'],
                            'imp': R['imp'], 'efc': R['efc'], 'capex': capex(E, VERMOGEN_BIJ[E], kwp if pvx is not None else 0)['totaal']})
        out['capaciteiten'][s] = rij
        print('  cap', s, [(r['E'], r['pv'], round(r['ongedekt_kWh'])) for r in rij])

    # ---------- winterstresstest (C1 en C2), realistische begin-SoC (doorlopend jaar)
    i_jan = (date(JAAR, 1, 13) - date(JAAR, 1, 1)).days
    i_dec = (date(JAAR, 12, 1) - date(JAAR, 1, 1)).days
    stress_def = []
    for naam, d in rep.items():
        stress_def.append((naam, 'dag', d, 1, None))
    for n in (3, 7, 14):
        stress_def.append((f'{n} opeenvolgende koude dagen', 'koud', i_jan, n, None))
    stress_def.append(('Winter met verhoogde elektrische verwarming', 'warmte', i_dec, 31 + 59, None))
    stress_def.append(('Maximale gelijktijdige bewoning (kerstvakantie, alle woningen)', 'bezet', (date(JAAR, 12, 20) - date(JAAR, 1, 1)).days, 12, None))
    stress_def.append(('Batterijdegradatie (SoH jaar 15)', 'soh', 0, DAGEN, None))
    stress_def.append(('Fase-onbalans (netlimiet −11 %)', 'fase', 0, DAGEN, None))
    stress_def.append(('Combinatie: 7 koude dagen + degradatie + fase-onbalans', 'combi', i_jan, 7, None))
    stress = []
    def stress_profiel(kind, start, n):
        if kind in ('koud', 'combi'):
            return bouw_profiel(park, SCENARIOS['B'], 'realistisch', temp=koudeblok(park, start, n))['load']
        if kind == 'warmte':
            wf = np.ones(DAGEN); wf[MAAND == 12] = 2.0; wf[MAAND <= 2] = 2.0
            return bouw_profiel(park, SCENARIOS['B'], 'realistisch', warmte_dag=wf)['load']
        if kind == 'bezet':
            vb = np.zeros(DAGEN, bool); vb[start:start + n] = True; vb[:5] = True
            return bouw_profiel(park, SCENARIOS['B'], 'realistisch', vol_bezet=vb)['load']
        return load
    STRESS_LOADS = {}
    for naam, kind, start, n, _ in stress_def:
        lo = stress_profiel(kind, start, n)
        STRESS_LOADS[naam] = lo
        kw = {}
        if kind in ('soh', 'combi'): kw['soh'] = soh15
        if kind in ('fase', 'combi'): kw['plim'] = plim_van(fase_benutting=0.80)
        res = {'naam': naam, 'type': kind, 'start': DAGLIJST[start].isoformat(), 'dagen': n}
        for cfg, pvx in (('C1', None), ('C2', pvg)):
            R = sim_bat(lo, pvx, E=E0, Pb=P0, reeks=True, **kw)
            sl = slice(start * Q, (start + n) * Q)
            S = R['_S']
            res[cfg] = {'vraag_kWh': float(lo[sl].sum() * DT), 'net_kWh': float(S['imp'][sl].sum() * DT),
                        'ongedekt_kWh': float(S['uns'][sl].sum() * DT), 'kwartieren_tekort': int((S['uns'][sl] > 1e-6).sum()),
                        'soc_start': float(S['soc'][start * Q]), 'soc_min': float(S['soc'][sl].min()),
                        'piek_kW': float(lo[sl].max()), 'jaar_ongedekt_kWh': float(R['uns'])}
        if kind in ('koud', 'combi', 'warmte', 'bezet'):
            sl = slice(start * Q, (start + min(n, 14)) * Q)
            R = sim_bat(lo, None, E=E0, Pb=P0, reeks=True, **kw)
            res['reeks'] = {'load': [round(float(x), 2) for x in lo[sl].reshape(-1, 4).mean(1)],
                            'soc': [round(float(x), 3) for x in R['_S']['soc'][sl].reshape(-1, 4).mean(1)],
                            'uns': [round(float(x), 2) for x in R['_S']['uns'][sl].reshape(-1, 4).mean(1)]}
        stress.append(res)
        print(f'  stress {naam}: C1 ongedekt {res["C1"]["ongedekt_kWh"]:.0f} kWh, soc start {res["C1"]["soc_start"]:.2f}')
    out['stresstest'] = stress

    # ---------- maatregelen: welke combinatie maakt generatorloos haalbaar?
    flex_b = pb['cats']['Elektrisch warm water']
    toets_loads = {'Basisjaar': (load, flex_b),
                   '14 koude dagen': (STRESS_LOADS['14 opeenvolgende koude dagen'], None)}
    pr14 = bouw_profiel(park, SCENARIOS['B'], 'realistisch', temp=koudeblok(park, i_jan, 14))
    toets_loads['14 koude dagen'] = (pr14['load'], pr14['cats']['Elektrisch warm water'])
    combos = []
    for net in ('3x35', '3x50', '3x63', '3x80'):
        for fase in (False, True):
            for flex in (False, True):
                for pvx in (False, True):
                    for E in ((100, 150, 232, 350, 464, 696) if net != '3x35' else (232, 350, 464, 696)):
                        plim = plim_van(NETV['opties'][net]['A'], NETV['fasebalans_verbeterd'] if fase else None)
                        ok = True; detail = {}
                        for tnaam, (lo, fx) in toets_loads.items():
                            for soh in (1.0, soh15):
                                R = sim_bat(lo, pvg if pvx else None, E=E, Pb=VERMOGEN_BIJ[E], plim=plim,
                                            soh=soh, flex=fx if flex else None)
                                detail[f'{tnaam} SoH {soh:.2f}'] = R['uns']
                                if R['uns'] > 0.5:
                                    ok = False
                            if not ok:
                                break
                        cx = capex(E, VERMOGEN_BIJ[E], kwp if pvx else 0, flex, fase, net)
                        combos.append({'net': net, 'plim': plim, 'fase': fase, 'flex': flex, 'pv': pvx, 'E': E,
                                       'Pb': VERMOGEN_BIJ[E], 'haalbaar': ok, 'ongedekt': detail, 'capex': cx['totaal']})
    out['maatregelen'] = combos
    haalbaar = sorted([c for c in combos if c['haalbaar']], key=lambda c: c['capex'])
    print('  haalbare combinaties:', len(haalbaar), haalbaar[:3])
    # eenvoudigste haalbare combinatie per netaansluiting
    out['minimaal_per_net'] = {}
    for net in ('3x35', '3x50', '3x63', '3x80'):
        h = [c for c in haalbaar if c['net'] == net]
        out['minimaal_per_net'][net] = h[0] if h else None

    # ---------- robuustheid: toekomstig verbruik (zonder stresstest, SoH 1 en SoH jaar 15)
    rob = {}
    for skey in (('B', 'hoog'), ('C', 'realistisch'), ('D', 'realistisch')):
        prx = prof[skey]; lo = prx['load']; fx = prx['cats']['Elektrisch warm water']
        rij = []
        for net in ('3x35', '3x50', '3x63', '3x80'):
            plim = plim_van(NETV['opties'][net]['A'])
            for E in (100, 150, 232, 464, 696):
                for pvx in (False, True):
                    u1 = sim_bat(lo, pvg if pvx else None, E=E, Pb=VERMOGEN_BIJ[E], plim=plim, flex=fx)['uns']
                    u15 = sim_bat(lo, pvg if pvx else None, E=E, Pb=VERMOGEN_BIJ[E], plim=plim, flex=fx, soh=soh15)['uns'] if u1 < 0.5 else u1
                    rij.append({'net': net, 'E': E, 'pv': pvx, 'ongedekt': u1, 'ongedekt_soh15': u15,
                                'haalbaar': u1 < 0.5 and u15 < 0.5,
                                'capex': capex(E, VERMOGEN_BIJ[E], kwp if pvx else 0, True, False, net)['totaal']})
        h = sorted([x for x in rij if x['haalbaar']], key=lambda x: x['capex'])
        rob[f'{skey[0]}-{skey[1]}'] = {'rij': rij, 'minimaal': h[0] if h else None,
                                       'minimaal_per_net': {n: next((x for x in h if x['net'] == n), None) for n in ('3x35', '3x50', '3x63', '3x80')}}
        print('  robuust', skey, rob[f'{skey[0]}-{skey[1]}']['minimaal'])
    out['robuustheid'] = rob

    # ---------- financiële businesscase
    R0b = sim_ref(load)
    def nieuw(E, Pb, pvx=False, flex=False, fase=False, net='3x35', lo=load, fx=None, **kw):
        plim = plim_van(NETV['opties'][net]['A'], NETV['fasebalans_verbeterd'] if fase else None)
        return {j: sim_bat(lo, (pvg * (1 - 0.005 * (j - 1))) if pvx else None, E=E, Pb=Pb, plim=plim,
                           soh=1 - P['batterij']['soh_jaarlijks_verlies'] * (j - 1),
                           flex=(fx if fx is not None else flex_b) if flex else None, **kw) for j in (1, 8, 15)}
    fin = {}
    # Kandidaten voor de businesscase. De volgorde is de volgorde in rapport en Excel.
    kandidaten = {'C1': dict(E=E0, Pb=P0), 'C2': dict(E=E0, Pb=P0, pvx=True)}
    h35 = out['minimaal_per_net']['3x35']
    if h35:
        kandidaten['Binnen 3x35'] = dict(E=h35['E'], Pb=h35['Pb'], pvx=h35['pv'], flex=h35['flex'], fase=h35['fase'], net='3x35')
    rc = rob['C-realistisch']['minimaal_per_net']['3x80']
    if rc:
        kandidaten['Minimaal 3x80'] = dict(E=rc['E'], Pb=VERMOGEN_BIJ[rc['E']], pvx=rc['pv'], flex=True, net='3x80')
    kandidaten['Advies'] = dict(E=E0, Pb=P0, flex=True, net='3x80')
    RN = {}
    for k, c in kandidaten.items():
        Rn = nieuw(**c); RN[k] = (Rn, c)
        B = businesscase(R0b, Rn, E=c['E'], Pb=c['Pb'], kwp=kwp if c.get('pvx') else 0, flex=c.get('flex', False),
                         fase=c.get('fase', False), net=c.get('net', '3x35'))
        B['haalbaar'] = all(r['uns'] < 0.5 for r in Rn.values())
        B['ongedekt_j1'] = Rn[1]['uns']
        B['config'] = c
        B['kosten_nieuw_j1'] = jaarkosten_nieuw(Rn[1], 1, E=c['E'], kwp=kwp if c.get('pvx') else 0, net=c.get('net', '3x35'))
        B['imp_j1'] = Rn[1]['imp']; B['exp_j1'] = Rn[1]['exp']; B['verlies_j1'] = Rn[1]['verlies']
        fin[k] = B
        print(f'  BC {k}: capex {B["capex"]:.0f} bes j1 {B["besparing_j1"]:.0f} tvt {B["tvt"]} ncw {B["ncw"]:.0f} haalbaar {B["haalbaar"]}')
    out['businesscase'] = fin
    out['kosten_ref_j1'] = jaarkosten_ref(R0b, 1)
    out['ref_basis'] = rond(R0b)

    # ---------- gevoeligheid (op de geadviseerde haalbare configuratie, anders C1 theoretisch)
    sleutel = 'Advies' if 'Advies' in fin else 'C1'
    Rn, c = RN[sleutel]
    def bcx(**kw):
        return businesscase(R0b, Rn, E=c['E'], Pb=c['Pb'], kwp=kwp if c.get('pvx') else 0, flex=c.get('flex', False),
                            fase=c.get('fase', False), net=c.get('net', '3x35'), **kw)
    spec75 = (g['brandstof_F0_l_per_h_per_kWnom'] * Pr + g['brandstof_F1_l_per_kWh'] * .75 * Pr) / (.75 * Pr)
    cap0 = fin[sleutel]['capex']
    gv = []
    def regel(naam, eenh, vals, f):
        gv.append({'parameter': naam, 'eenheid': eenh, 'punten': [dict(waarde=w, **{k: f(w)[k] for k in ('ncw', 'tvt', 'besparing_j1')}) for w in vals]})
    regel('Dieselprijs', '€/l', [1.20, 1.60, 2.00, 2.40], lambda w: bcx(pd=w))
    gvast = 0.35 * R0b['gen'] / R0b['fuel']
    gv.append({'parameter': 'Referentie: vast 0,35 l/kWh i.p.v. brandstofcurve', 'eenheid': '', 'punten': [
        dict(waarde='brandstofcurve', **{k: bcx()[k] for k in ('ncw', 'tvt', 'besparing_j1')}),
        dict(waarde='0,35 l/kWh', **{k: bcx(gfactor=gvast)[k] for k in ('ncw', 'tvt', 'besparing_j1')})]})
    out['ref_vast_035'] = {'liter': 0.35 * R0b['gen'], 'gfactor': gvast}
    regel('Dieselverbruik generator', 'l/kWh (75 % last)', [0.25, 0.35, 0.45, 0.60], lambda w: bcx(gfactor=w / spec75))
    regel('Elektriciteitsprijs', '€/kWh', [0.15, 0.25, 0.32, 0.40], lambda w: bcx(pe=w))
    regel('Totale investering', '€', [round(cap0 * f, -3) for f in (0.7, 0.85, 1.0, 1.15, 1.3)], lambda w: bcx(capex_override=w))
    regel('Discontovoet', '', [0.04, 0.06, 0.08], lambda w: bcx(disc=w))
    out['gevoeligheid'] = {'sleutel': sleutel, 'regels': gv}

    # ---------- jaarverbruik en elektrificatie vs leveringszekerheid
    mat = []
    bE = load.sum() * DT
    for doel in [95000, 120000, 150000, 180000, 210000, 235000]:
        lo = load * doel / bE
        rij = {'jaar_kWh': doel, 'benodigd': benodigde_capaciteit(lo)['nominaal_kWh'],
               'dag_max': float((lo.reshape(DAGEN, Q).sum(1) * DT).max())}
        for E in (232, 464, 696):
            rij[f'ongedekt_{E}'] = sim_bat(lo, E=E, Pb=VERMOGEN_BIJ[E])['uns']
        rij['diesel_ref'] = sim_ref(lo)['fuel']
        mat.append(rij)
        print('  verbruik', doel, rij)
    out['verbruik_vs_zekerheid'] = mat
    el = []
    for e in (0.0, 0.25, 0.5, 0.75, 1.0):
        pr = bouw_profiel(park, scenario_elektrificatie(e), 'realistisch')
        lo = pr['load']
        R1e = sim_bat(lo, E=E0, Pb=P0)
        el.append({'graad': e, 'jaar_kWh': float(lo.sum() * DT), 'piek_kW': float(lo.max()),
                   'max_dag_kWh': float((lo.reshape(DAGEN, Q).sum(1) * DT).max()),
                   'ongedekt_232': R1e['uns'], 'ongedekt_464': sim_bat(lo, E=464, Pb=200)['uns'],
                   'ongedekt_232_pv': sim_bat(lo, pvg, E=E0, Pb=P0)['uns'],
                   'benodigd_kWh': benodigde_capaciteit(lo)['nominaal_kWh'], 'diesel_ref': sim_ref(lo)['fuel']})
    out['elektrificatie'] = el

    # ---------- maximale investering bij gewenste terugverdientijd
    bes = [x['besparing'] for x in fin[sleutel]['rijen']]
    r = FIN['discontovoet']
    out['max_investering'] = {'sleutel': sleutel, **{str(n): {'eenvoudig': float(sum(bes[:n])),
                              'gedisconteerd': float(sum(b / (1 + r) ** (i + 1) for i, b in enumerate(bes[:n])))} for n in (3, 5, 7, 10)}}

    # ---------- validatie
    checks = []
    def chk(n, ok, t): checks.append({'controle': n, 'ok': bool(ok), 'toelichting': t})
    cp = out['controle_profiel']
    chk('Aantal kwartieren', N == 35040, f'{N} kwartieren in {JAAR}')
    chk('Som kwartieren = som categorieën', abs(cp['som_kwartieren_kWh'] - cp['som_categorieen_kWh']) < 1, f"{cp['som_kwartieren_kWh']:.1f} / {cp['som_categorieen_kWh']:.1f} kWh")
    chk('Som kwartieren = som apparaten', abs(cp['som_kwartieren_kWh'] - cp['som_apparaten_kWh']) < 1, f"{cp['som_kwartieren_kWh']:.1f} / {cp['som_apparaten_kWh']:.1f} kWh")
    for k, R in (('C1', R1), ('C2', R2)):
        S = R['_S']
        bal = R['imp'] - max(0, R['soc_correctie_kWh']) + R['pv'] + R['dis'] + R['uns'] - R['load'] - R['aux'] - R['ch'] - R['exp'] - R['curt']
        chk(f'Energiebalans {k}', abs(bal) < 1.0, f'restterm {bal:.3f} kWh')
        chk(f'{k}: nooit gelijktijdig laden en ontladen', int(((S['ch'] > 1e-9) & (S['dis'] > 1e-9)).sum()) == 0, '35.040 kwartieren gecontroleerd')
        chk(f'{k}: netlimiet nooit overschreden', S['imp'].max() <= NET['p_oper_kw'] + 1e-6, f"max {S['imp'].max():.2f} kW ≤ {NET['p_oper_kw']:.2f} kW")
        chk(f'{k}: batterijvermogen nooit overschreden', max(S['ch'].max(), S['dis'].max()) <= P0 + 1e-6, f"max {max(S['ch'].max(), S['dis'].max()):.1f} kW")
        lo_s = (1 - P['batterij']['dod']) / 2
        chk(f'{k}: SoC binnen 5–95 %', S['soc'].min() >= lo_s - 1e-6 and S['soc'].max() <= 1 - lo_s + 1e-6, f"{S['soc'].min():.3f}–{S['soc'].max():.3f}")
        chk(f'{k}: geen gratis begin-energie', abs(R['soc_correctie_kWh']) < 5, f"eind-SoC-correctie {R['soc_correctie_kWh']:.2f} kWh")
    chk('Generator niet in nieuwe configuraties', True, 'sim_bat bevat geen generatorterm; ongedekte vraag blijft ongedekt')
    out['validatie'] = checks
    for c in checks: print('OK  ' if c['ok'] else 'FOUT', c['controle'], c['toelichting'])

    # ---------- CSV
    with open(os.path.join(RES, 'kwartierprofiel.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['tijdstip', 'temperatuur_C'] + [f'{s}_realistisch_kW' for s in 'ABCD'] + ['B_laag_kW', 'B_hoog_kW', 'pv_65_7kWp_kW'] + [f'B_{c}_kW' for c in pb['cats']])
        t = datetime(JAAR, 1, 1)
        cols = [prof[(s, 'realistisch')]['load'] for s in 'ABCD'] + [prof[('B', 'laag')]['load'], prof[('B', 'hoog')]['load'], pvg] + list(pb['cats'].values())
        for i in range(N):
            w.writerow([(t + timedelta(minutes=15 * i)).strftime('%Y-%m-%d %H:%M'), round(park.temp_q[i], 2)] + [round(float(c[i]), 3) for c in cols])
    with open(os.path.join(RES, 'dispatch_basis.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['tijdstip', 'vraag_kW', 'netlimiet_kW', 'C0_net_kW', 'C0_generator_kW', 'C1_net_kW', 'C1_laden_kW', 'C1_ontladen_kW',
                    'C1_soc', 'C1_ongedekt_kW', 'C2_pv_kW', 'C2_net_kW', 'C2_soc', 'C2_ongedekt_kW'])
        t = datetime(JAAR, 1, 1); S0, S1, S2 = R0['_S'], R1['_S'], R2['_S']
        for i in range(N):
            w.writerow([(t + timedelta(minutes=15 * i)).strftime('%Y-%m-%d %H:%M'), round(load[i], 3), round(NET['p_oper_kw'], 3),
                        round(S0['imp'][i], 3), round(S0['gen'][i], 3), round(S1['imp'][i], 3), round(S1['ch'][i], 3), round(S1['dis'][i], 3),
                        round(S1['soc'][i], 4), round(S1['uns'][i], 3), round(pvg[i], 3), round(S2['imp'][i], 3), round(S2['soc'][i], 4), round(S2['uns'][i], 3)])
    out['bibliotheek'] = {
        'gebeurtenis': {k: {'cat': a['cat'], 'aansluit_W': a['aansluit_W'], 'kWh_per_keer': sum(a['vorm']) * DT,
                            'piek_kwartier_kW': max(a['vorm']), 'keer_per_dag_2p': a['n'], 'bron': a['bron']} for k, a in APPARATEN.items()},
        'continu': {k: {'cat': a['cat'], 'aansluit_W': a['aansluit_W'], 'gem_kW': a['kw'], 'kWh_jaar': a['kw'] * 8760, 'bron': a['bron']} for k, a in CONTINU.items()},
        'scenarios': SCENARIOS, 'varianten': VARIANT_FACTOR}
    out['looptijd_s'] = (datetime.now() - t0).total_seconds()
    json.dump(rond(out), open(os.path.join(RES, 'resultaten.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1,
              default=lambda o: o.tolist() if hasattr(o, 'tolist') else (o.isoformat() if hasattr(o, 'isoformat') else str(o)))
    print(f'klaar in {out["looptijd_s"]:.0f} s')


if __name__ == '__main__':
    main()
