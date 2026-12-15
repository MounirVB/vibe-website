"""
Ontwerpsysteem voor de rapportage — afgeleid van de rapportgenerator
(`scripts/rapport/render.mjs` en `scripts/rapport/design/grafiek.mjs`):
Space Grotesk (statische printinstanties), Vibe-blauw #0052ff, inkt #0b1c30,
A4-bladen met eigen padding en voet, grafieken als inline SVG in millimeters.
"""
import base64
import os

WORTEL = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))

KLEUR = dict(blauw='#0052ff', blauw700='#003ec7', blauw200='#b7c4ff', blauw050='#dfe3ff', ink='#0b1c30', ink900='#070b12',
             slate='#434656', slate400='#737688', hairline='#e2e8f0', canvas='#f8f9ff', canvasLow='#eff4ff', live='#10b981',
             warn='#f59e0b', rood='#d92d20', paper='#ffffff')
# Vaste betekenis per energiestroom — overal in het rapport gelijk
STROOM = dict(net=KLEUR['blauw'], batterij=KLEUR['live'], generator=KLEUR['warn'], tekort=KLEUR['rood'],
              pv=KLEUR['blauw200'], vraag=KLEUR['ink'], limiet=KLEUR['slate400'])
HERKOMST = {'VAST': ('Vastgesteld', '#dfe3ff', '#003ec7'), 'INV': ('Bewonersinventarisatie', '#d1fae5', '#047857'),
            'BER': ('Berekend', '#eef1f6', '#434656'), 'AANN': ('Ontwerpaanname', '#fef3c7', '#92400e'),
            'VAL': ('Nog te valideren', '#fde2e2', '#b42318'), 'SYN': ('Synthetisch profiel', '#fdf6e8', '#92400e')}


def esc(s):
    return (str(s if s is not None else '').replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
            .replace('"', '&quot;'))


def nl(x, d=0):
    if x is None:
        return '–'
    if d < 0:
        x = round(x, d); d = 0
    s = f'{x:,.{d}f}'
    return s.replace(',', '§').replace('.', ',').replace('§', '.')


def eur(x, d=0):
    if x is None:
        return '–'
    return ('−' if x < 0 else '') + '€ ' + nl(abs(x), d)


def pct(x, d=0):
    return nl(x * 100, d) + ' %'


def fonts():
    uit = []
    for g, f in ((400, 'space-grotesk-latin-400.woff2'), (700, 'space-grotesk-latin-700.woff2')):
        b = base64.b64encode(open(os.path.join(WORTEL, 'scripts/rapport/fonts', f), 'rb').read()).decode()
        uit.append(f"@font-face{{font-family:'Space Grotesk';font-weight:{g};src:url(data:font/woff2;base64,{b}) format('woff2');}}")
    for g, f in ((400, 'space-grotesk-latin-ext-400.woff2'), (700, 'space-grotesk-latin-ext-700.woff2')):
        b = base64.b64encode(open(os.path.join(WORTEL, 'scripts/rapport/fonts', f), 'rb').read()).decode()
        uit.append(f"@font-face{{font-family:'Space Grotesk';font-weight:{g};src:url(data:font/woff2;base64,{b}) format('woff2');"
                   "unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1E00-1E9F,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F;}")
    return '\n'.join(uit)


def logo(kleur='#0b1c30', hoogte_mm=6):
    svg = open(os.path.join(WORTEL, 'assets/vibe-energy-logo-dark.svg'), encoding='utf-8').read()
    svg = svg.replace('fill="#171A1B"', f'fill="{kleur}"')
    svg = svg.replace('width="1440.08" height="176.88"', f'height="{hoogte_mm}mm" width="{hoogte_mm * 1440.08 / 176.88:.1f}mm"')
    return svg


CSS = """
@page{size:A4;margin:0}
:root{--blauw:#0052ff;--blauw-700:#003ec7;--blauw-200:#b7c4ff;--blauw-050:#dfe3ff;--ink:#0b1c30;--ink-900:#070b12;
--slate:#434656;--slate-400:#737688;--paper:#fff;--canvas:#f8f9ff;--canvas-low:#eff4ff;--canvas-mid:#e5eeff;
--hairline:#e2e8f0;--live:#10b981;--warn:#f59e0b;--rood:#d92d20;
--r-8:8px;--r-12:12px;--r-16:16px;--r-24:24px}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0}
body{font-family:'Space Grotesk',-apple-system,'Helvetica Neue',Arial,sans-serif;color:var(--ink);background:#fff;
font-size:10.5pt;line-height:1.55;-webkit-font-smoothing:antialiased;font-variant-numeric:tabular-nums}
@media screen{body{background:#d8dde8}}
.blad{position:relative;width:210mm;min-height:296mm;height:296mm;padding:17mm 16mm 22mm;margin:0 auto 8mm;background:#fff;overflow:hidden;
break-after:page;page-break-after:always}
.blad:last-child{break-after:auto;page-break-after:auto;margin-bottom:0}
.blad--donker{background:var(--ink-900);color:#eaf1ff}
.voet{position:absolute;left:16mm;right:16mm;bottom:10mm;display:flex;justify-content:space-between;gap:8mm;padding-top:3mm;
border-top:1px solid var(--hairline);font-size:7.5pt;color:var(--slate-400);line-height:1.4}
.voet b{color:var(--ink);font-weight:700}
.blad--donker .voet{border-top-color:rgba(255,255,255,.14);color:rgba(234,241,255,.6)}
.blad--donker .voet b{color:#fff}
.eyebrow{font-size:7.5pt;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--blauw);margin:0 0 1.5mm}
h1{font-size:30pt;line-height:1.08;letter-spacing:-.03em;font-weight:700;margin:5mm 0 3mm;max-width:150mm}
h2{font-size:15pt;line-height:1.2;letter-spacing:-.02em;font-weight:700;margin:0 0 4mm;padding-bottom:2.5mm;border-bottom:2px solid var(--blauw)}
h3{font-size:10.5pt;font-weight:700;letter-spacing:-.01em;margin:6mm 0 2mm}
p{margin:0 0 2.5mm}
.lead{font-size:11pt;color:var(--slate);margin:0 0 5mm}
.klein{font-size:8pt;color:var(--slate)}
.mini{font-size:7pt;color:var(--slate-400)}
strong{font-weight:700}
.kpi{display:flex;margin:0 0 5mm;border-top:1px solid var(--hairline);border-bottom:1px solid var(--hairline)}
.kpi-vak{flex:1 1 0;min-width:0;padding:3.2mm 3mm 3.2mm 4mm;border-left:1px solid var(--hairline)}
.kpi-vak:first-child{border-left:0;padding-left:0}
.kpi-getal{display:block;font-size:19pt;line-height:1.05;letter-spacing:-.025em;font-weight:700;color:var(--ink-900)}
.kpi-getal small{font-size:9pt;font-weight:400;color:var(--slate);letter-spacing:0}
.kpi-label{display:block;margin-top:1.2mm;font-size:7.8pt;color:var(--slate);line-height:1.35}
.kpi--rood .kpi-getal{color:var(--rood)} .kpi--groen .kpi-getal{color:#047857} .kpi--blauw .kpi-getal{color:var(--blauw-700)}
table{width:100%;border-collapse:collapse;font-size:8.4pt;margin:0 0 3mm;break-inside:avoid}
th{text-align:left;font-size:6.9pt;text-transform:uppercase;letter-spacing:.05em;color:var(--slate-400);font-weight:700;padding:0 2.5mm 1.6mm 0;border-bottom:1px solid var(--ink);vertical-align:bottom}
td{padding:1.55mm 2.5mm 1.55mm 0;border-bottom:1px solid var(--hairline);vertical-align:top}
th:last-child,td:last-child{padding-right:0}
.r{text-align:right} th.r{text-align:right}
tr.nadruk td{background:var(--canvas-low);font-weight:700}
tr.totaal td{border-top:1px solid var(--ink);font-weight:700}
.ja{color:#047857;font-weight:700} .nee{color:var(--rood);font-weight:700}
.voorbehoud{background:var(--canvas-low);border-left:3px solid var(--blauw);border-radius:0 12px 12px 0;padding:3.5mm 4.5mm;margin:0 0 4mm;break-inside:avoid}
.voorbehoud p{font-size:8.8pt;color:var(--slate);margin-bottom:1.6mm} .voorbehoud p:last-child{margin-bottom:0}
.voorbehoud h3{margin:0 0 1.5mm}
.voorbehoud--warn{background:#fdf6e8;border-left-color:var(--warn)}
.voorbehoud--rood{background:#fef3f2;border-left-color:var(--rood)}
.voorbehoud--groen{background:#ecfdf5;border-left-color:var(--live)}
.leeg{border:1px dashed var(--slate-400);border-radius:12px;padding:4mm 5mm;margin:0 0 4mm;background:var(--canvas)}
.leeg .stempel{font-size:7pt;text-transform:uppercase;letter-spacing:.06em;color:var(--slate-400);font-weight:700;margin-bottom:1.5mm}
.leeg p{font-size:8.8pt;color:var(--slate);margin:0 0 1.5mm}
.chip{display:inline-block;font-size:6.6pt;font-weight:700;letter-spacing:.04em;text-transform:uppercase;border-radius:6px;padding:.5mm 1.8mm;margin:0 1mm 0 0;vertical-align:1px}
.grafiek{margin:0 0 3.5mm;break-inside:avoid}
.grafiek svg{display:block;width:100%;height:auto}
.bijschrift{font-size:7.4pt;color:var(--slate-400);margin:1.2mm 0 0;line-height:1.4}
.twee{display:grid;grid-template-columns:1fr 1fr;gap:7mm}
.twee-1-2{display:grid;grid-template-columns:1fr 1.6fr;gap:7mm}
.drie{display:grid;grid-template-columns:1fr 1fr 1fr;gap:5mm}
.vraag{display:grid;grid-template-columns:7mm 1fr 34mm;gap:2.5mm;padding:2mm 0;border-bottom:1px solid var(--hairline);align-items:baseline}
.vraag .nr{font-size:7.5pt;color:var(--slate-400);font-weight:700}
.vraag .v{font-size:8.6pt;color:var(--slate)}
.vraag .v b{color:var(--ink);font-weight:700}
.vraag .v b.q{display:block;font-size:9pt;margin-bottom:.4mm}
.vraag .a{font-size:9.6pt;font-weight:700;text-align:right;line-height:1.25}
.reken{border:1px solid var(--hairline);border-radius:var(--r-12);overflow:hidden;margin:0 0 4mm;break-inside:avoid}
.reken li{display:grid;grid-template-columns:7mm 1fr 42mm;gap:3mm;align-items:baseline;padding:3mm 5mm;border-bottom:1px solid var(--hairline);counter-increment:s}
.reken ol{margin:0;padding:0;list-style:none;counter-reset:s}
.reken li::before{content:counter(s);color:var(--slate-400);font-size:8pt;font-weight:600}
.reken li:last-child{border-bottom:0}
.reken .w{font-size:9.5pt} .reken .w span{display:block;font-size:7pt;color:var(--slate-400);margin-top:.4mm}
.reken .g{text-align:right;font-weight:600;font-size:10pt;overflow-wrap:break-word}
.reken .w span.chip{display:inline-block;margin:.6mm 0 0}
.reken--smal li{grid-template-columns:6mm 1fr 25mm;padding:2.4mm 4mm}
.reken li.nadruk{background:var(--canvas-mid)} .reken li.nadruk .g{color:var(--blauw-700);font-size:12pt}
.stappen{margin:0;padding:0;list-style:none}
.stappen li{display:grid;grid-template-columns:26mm 1fr;gap:4mm;padding:3mm 0;border-bottom:1px solid var(--hairline);break-inside:avoid}
.stappen li:last-child{border-bottom:0}
.fase{font-size:7.2pt;text-transform:uppercase;letter-spacing:.06em;font-weight:700;color:var(--blauw-700)}
.stappen .wat{font-weight:700;margin:0 0 1mm;font-size:9.6pt}
.stappen ul{margin:0;padding-left:4mm;font-size:8.4pt;color:var(--slate)} .stappen li li{display:list-item;border:0;padding:0;margin:0 0 .5mm}
ul.punten{margin:0 0 3mm;padding-left:4.5mm;font-size:8.8pt;color:var(--slate)} ul.punten li{margin:0 0 1mm}
ul.punten b{color:var(--ink)}
.kaart{border:1px solid var(--hairline);border-radius:12px;padding:3.5mm 4mm;break-inside:avoid}
.kaart h3{margin:0 0 1.2mm;font-size:9.6pt}
.kaart p{font-size:8.3pt;color:var(--slate);margin:0 0 1mm}
.kaart--blauw{border-color:var(--blauw);background:var(--canvas-low)}
.merkregel{font-weight:700;color:var(--blauw);letter-spacing:-.01em}
.vlag{display:inline-block;padding:1.2mm 3mm;border-radius:8px;background:rgba(0,82,255,.22);color:#b7c4ff;font-size:7.5pt;font-weight:700;letter-spacing:.06em;text-transform:uppercase}
.kenmerk-raster{display:grid;grid-template-columns:1fr 1fr;gap:4mm 10mm;padding-top:5mm;margin-top:6mm;border-top:1px solid rgba(255,255,255,.14)}
.kenmerk-raster dt{color:rgba(234,241,255,.55);font-size:7pt;text-transform:uppercase;letter-spacing:.06em;margin:0 0 .6mm}
.kenmerk-raster dd{margin:0;font-weight:700;font-size:9.5pt}
.toc{columns:2;column-gap:10mm;font-size:8.6pt;margin:0;padding:0;list-style:none}
.toc li{display:flex;justify-content:space-between;padding:1.3mm 0;border-bottom:1px solid var(--hairline);break-inside:avoid}
.toc span{color:var(--slate-400)}
.legenda{display:flex;flex-wrap:wrap;gap:1.5mm 4mm;font-size:7.2pt;color:var(--slate);margin:0 0 3mm}
.legenda i{display:inline-block;width:3mm;height:3mm;border-radius:1mm;margin-right:1.2mm;vertical-align:-.4mm}
"""


def chip(k):
    t, bg, fg = HERKOMST[k]
    return f'<span class="chip" style="background:{bg};color:{fg}">{esc(t)}</span>'


def kpis(items):
    h = []
    for it in items:
        getal, label = it[0], it[1]
        cls = f' kpi--{it[2]}' if len(it) > 2 and it[2] else ''
        h.append(f'<div class="kpi-vak{cls}"><span class="kpi-getal">{getal}</span><span class="kpi-label">{label}</span></div>')
    return f'<div class="kpi">{"".join(h)}</div>'


def tabel(koppen, rijen, rechts=(), klassen=None):
    th = ''.join(f'<th class="r">{esc(k)}</th>' if i in rechts else f'<th>{esc(k)}</th>' for i, k in enumerate(koppen))
    tr = []
    for j, r in enumerate(rijen):
        cls = f' class="{klassen[j]}"' if klassen and klassen[j] else ''
        tr.append(f'<tr{cls}>' + ''.join(f'<td class="r">{c}</td>' if i in rechts else f'<td>{c}</td>' for i, c in enumerate(r)) + '</tr>')
    return f'<table><thead><tr>{th}</tr></thead><tbody>{"".join(tr)}</tbody></table>'


def legenda(items):
    return '<div class="legenda">' + ''.join(f'<span><i style="background:{k}"></i>{esc(t)}</span>' for t, k in items) + '</div>'

# ------------------------------------------------------------------ grafieken
PT = 25.4 / 72
FS = 7.2 * PT          # 7,2 pt in mm
FS_S = 7.0 * PT


def _as(lo, hi, n=5):
    import math
    if hi <= lo:
        hi = lo + 1
    ruw = (hi - lo) / n
    mag = 10 ** math.floor(math.log10(ruw))
    for f in (1, 2, 2.5, 5, 10):
        if f * mag >= ruw:
            stap = f * mag
            break
    start = math.floor(lo / stap) * stap
    eind = math.ceil(hi / stap) * stap
    t = []
    x = start
    while x <= eind + 1e-9:
        t.append(round(x, 10)); x += stap
    return t


def lijn(series, *, b=178, h=62, xlabels=None, xticks=None, ytitel='', ymin=None, ymax=None, vlakken=(), hlijnen=(),
         gestapeld=None, rechts=None, ylabelfmt=None, xtitel=''):
    """series: lijst dict(naam, waarden, kleur, dikte, stippel). gestapeld: lijst dict(naam, waarden, kleur) als vlakken.
    rechts: dict(waarden, kleur, naam, min, max, fmt) secundaire as."""
    ml, mr, mt, mb = 13, (11 if rechts else 3), 3, 7.5
    w = b - ml - mr; hh = h - mt - mb
    alle = [v for s in series for v in s['waarden'] if v is not None]
    if gestapeld:
        import numpy as np
        acc = np.zeros(len(gestapeld[0]['waarden']))
        for s in gestapeld:
            acc = acc + np.array(s['waarden']); alle += list(acc)
    alle += [y for y, *_ in hlijnen]
    lo = min(alle + [0]) if ymin is None else ymin
    hi = max(alle) if ymax is None else ymax
    ticks = _as(lo, hi)
    lo, hi = ticks[0], ticks[-1]
    n = max(len(s['waarden']) for s in (series or gestapeld))
    X = lambda i: ml + w * i / (n - 1)
    Y = lambda v: mt + hh * (1 - (v - lo) / (hi - lo))
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{b}mm" height="{h}mm" viewBox="0 0 {b} {h}" font-family="Space Grotesk, Arial" >']
    for (a, z, kleur) in vlakken:
        o.append(f'<rect x="{X(a):.2f}" y="{mt}" width="{X(z) - X(a):.2f}" height="{hh}" fill="{kleur}" opacity="0.35"/>')
    for t in ticks:
        o.append(f'<line x1="{ml}" x2="{ml + w}" y1="{Y(t):.2f}" y2="{Y(t):.2f}" stroke="#e2e8f0" stroke-width="0.2"/>')
        lab = ylabelfmt(t) if ylabelfmt else nl(t, 0 if abs(hi - lo) >= 5 else 1)
        o.append(f'<text x="{ml - 1.5}" y="{Y(t) + 0.9:.2f}" font-size="{FS_S:.3f}" text-anchor="end" fill="#737688">{lab}</text>')
    if gestapeld:
        import numpy as np
        acc = np.zeros(n)
        for s in gestapeld:
            nieuw = acc + np.array(s['waarden'])
            pts = ' '.join(f'{X(i):.2f},{Y(v):.2f}' for i, v in enumerate(nieuw))
            terug = ' '.join(f'{X(i):.2f},{Y(v):.2f}' for i, v in reversed(list(enumerate(acc))))
            o.append(f'<polygon points="{pts} {terug}" fill="{s["kleur"]}" opacity="{s.get("dekking", 0.85)}"/>')
            acc = nieuw
    for y, kleur, lab in hlijnen:
        o.append(f'<line x1="{ml}" x2="{ml + w}" y1="{Y(y):.2f}" y2="{Y(y):.2f}" stroke="{kleur}" stroke-width="0.35" stroke-dasharray="1.6 1"/>')
        if lab:
            o.append(f'<text x="{ml + w - 0.5}" y="{Y(y) - 1:.2f}" font-size="{FS_S:.3f}" text-anchor="end" fill="{kleur}" font-weight="700">{esc(lab)}</text>')
    for s in series:
        pts = ' '.join(f'{X(i):.2f},{Y(v):.2f}' for i, v in enumerate(s['waarden']) if v is not None)
        da = ' stroke-dasharray="1.4 0.9"' if s.get('stippel') else ''
        o.append(f'<polyline points="{pts}" fill="none" stroke="{s["kleur"]}" stroke-width="{s.get("dikte", 0.45)}" stroke-linejoin="round"{da}/>')
    if rechts:
        rlo, rhi = rechts.get('min', 0), rechts.get('max', 1)
        RY = lambda v: mt + hh * (1 - (v - rlo) / (rhi - rlo))
        pts = ' '.join(f'{X(i):.2f},{RY(v):.2f}' for i, v in enumerate(rechts['waarden']))
        o.append(f'<polyline points="{pts}" fill="none" stroke="{rechts["kleur"]}" stroke-width="0.5" stroke-dasharray="{rechts.get("da", "none")}"/>')
        for k in range(5):
            v = rlo + (rhi - rlo) * k / 4
            o.append(f'<text x="{ml + w + 1.5}" y="{RY(v) + 0.9:.2f}" font-size="{FS_S:.3f}" fill="{rechts["kleur"]}">{rechts["fmt"](v)}</text>')
    o.append(f'<line x1="{ml}" x2="{ml + w}" y1="{mt + hh}" y2="{mt + hh}" stroke="#0b1c30" stroke-width="0.25"/>')
    if xticks:
        for i, lab in xticks:
            o.append(f'<line x1="{X(i):.2f}" x2="{X(i):.2f}" y1="{mt + hh}" y2="{mt + hh + 1}" stroke="#0b1c30" stroke-width="0.2"/>')
            o.append(f'<text x="{X(i):.2f}" y="{mt + hh + 4}" font-size="{FS_S:.3f}" text-anchor="middle" fill="#737688">{esc(lab)}</text>')
    if ytitel:
        o.append(f'<text x="1" y="{mt - 0.2 + 1.8}" font-size="{FS_S:.3f}" fill="#434656" transform="rotate(-90 1.8 {mt + hh / 2})" text-anchor="middle" x2="0">'
                 f'</text>')
        o.append(f'<text transform="translate(2.4 {mt + hh / 2}) rotate(-90)" font-size="{FS_S:.3f}" text-anchor="middle" fill="#434656">{esc(ytitel)}</text>')
    if xtitel:
        o.append(f'<text x="{ml + w / 2}" y="{h - 0.5}" font-size="{FS_S:.3f}" text-anchor="middle" fill="#434656">{esc(xtitel)}</text>')
    o.append('</svg>')
    return ''.join(o)


def staven(categorieen, reeksen, *, b=178, h=60, ytitel='', gestapeld=False, waardelabels=True, fmt=None, hlijnen=(), ymax=None):
    """Verticale (gegroepeerde of gestapelde) staven. reeksen: lijst dict(naam, waarden, kleur)."""
    fmt = fmt or (lambda v: nl(v, 0))
    ml, mr, mt, mb = 13, 2, 4, 8
    w = b - ml - mr; hh = h - mt - mb
    if gestapeld:
        tot = [sum(r['waarden'][i] for r in reeksen) for i in range(len(categorieen))]
        hi = max(tot)
    else:
        hi = max(max(r['waarden']) for r in reeksen)
    hi = max([hi] + [y for y, *_ in hlijnen]) if ymax is None else ymax
    ticks = _as(0, hi * 1.08)
    hi = ticks[-1]
    Y = lambda v: mt + hh * (1 - v / hi)
    n = len(categorieen); gw = w / n
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{b}mm" height="{h}mm" viewBox="0 0 {b} {h}" font-family="Space Grotesk, Arial">']
    for t in ticks:
        o.append(f'<line x1="{ml}" x2="{ml + w}" y1="{Y(t):.2f}" y2="{Y(t):.2f}" stroke="#e2e8f0" stroke-width="0.2"/>')
        o.append(f'<text x="{ml - 1.5}" y="{Y(t) + 0.9:.2f}" font-size="{FS_S:.3f}" text-anchor="end" fill="#737688">{nl(t, 0)}</text>')
    for i, c in enumerate(categorieen):
        x0 = ml + gw * i
        if gestapeld:
            bw = gw * 0.56; acc = 0
            for r in reeksen:
                v = r['waarden'][i]
                o.append(f'<rect x="{x0 + (gw - bw) / 2:.2f}" y="{Y(acc + v):.2f}" width="{bw:.2f}" height="{Y(acc) - Y(acc + v):.2f}" fill="{r["kleur"]}"/>')
                acc += v
            if waardelabels:
                o.append(f'<text x="{x0 + gw / 2:.2f}" y="{Y(acc) - 1:.2f}" font-size="{FS_S:.3f}" text-anchor="middle" fill="#0b1c30" font-weight="700">{fmt(acc)}</text>')
        else:
            k = len(reeksen); bw = gw * 0.72 / k
            for j, r in enumerate(reeksen):
                v = r['waarden'][i]
                x = x0 + gw * 0.14 + j * bw
                o.append(f'<rect x="{x:.2f}" y="{Y(v):.2f}" width="{bw * 0.9:.2f}" height="{Y(0) - Y(v):.2f}" fill="{r["kleur"]}"/>')
                if waardelabels and k <= 2:
                    o.append(f'<text x="{x + bw * 0.45:.2f}" y="{Y(v) - 0.9:.2f}" font-size="{FS_S:.3f}" text-anchor="middle" fill="#0b1c30">{fmt(v)}</text>')
        o.append(f'<text x="{x0 + gw / 2:.2f}" y="{mt + hh + 4}" font-size="{FS_S:.3f}" text-anchor="middle" fill="#434656">{esc(c)}</text>')
    for y, kleur, lab in hlijnen:
        o.append(f'<line x1="{ml}" x2="{ml + w}" y1="{Y(y):.2f}" y2="{Y(y):.2f}" stroke="{kleur}" stroke-width="0.35" stroke-dasharray="1.6 1"/>')
        o.append(f'<text x="{ml + w - 0.5}" y="{Y(y) - 1:.2f}" font-size="{FS_S:.3f}" text-anchor="end" fill="{kleur}" font-weight="700">{esc(lab)}</text>')
    o.append(f'<line x1="{ml}" x2="{ml + w}" y1="{Y(0)}" y2="{Y(0)}" stroke="#0b1c30" stroke-width="0.25"/>')
    if ytitel:
        o.append(f'<text transform="translate(2.4 {mt + hh / 2}) rotate(-90)" font-size="{FS_S:.3f}" text-anchor="middle" fill="#434656">{esc(ytitel)}</text>')
    o.append('</svg>')
    return ''.join(o)


def schema(stromen, *, b=178, h=46, titel='', status=None):
    """Energieschema: bronnen links → knooppunt (EMS/verdeler) → 45 huisjes rechts.
    stromen: lijst dict(naam, sub, kleur, doorgestreept)."""
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{b}mm" height="{h}mm" viewBox="0 0 {b} {h}" font-family="Space Grotesk, Arial">']
    n = len(stromen)
    bh = min(10, (h - 6) / n - 2.5)
    y0 = (h - (n * bh + (n - 1) * 3)) / 2
    kx, kw = 82, 34
    ky, kh = h / 2 - 8, 16
    for i, s in enumerate(stromen):
        y = y0 + i * (bh + 3)
        stroke = s['kleur']
        da = ' stroke-dasharray="1.5 1"' if s.get('weg') else ''
        o.append(f'<rect x="2" y="{y:.2f}" width="52" height="{bh:.2f}" rx="2.2" fill="#fff" stroke="{stroke}" stroke-width="0.5"{da}/>')
        o.append(f'<rect x="2" y="{y:.2f}" width="2.2" height="{bh:.2f}" rx="1" fill="{stroke}"/>')
        o.append(f'<text x="7" y="{y + bh / 2 - 0.4:.2f}" font-size="{7.6 * PT:.3f}" font-weight="700" fill="#0b1c30"{" text-decoration=" + chr(34) + "line-through" + chr(34) if s.get("weg") else ""}>{esc(s["naam"])}</text>')
        o.append(f'<text x="7" y="{y + bh / 2 + 2.6:.2f}" font-size="{FS_S:.3f}" fill="#737688">{esc(s.get("sub", ""))}</text>')
        if not s.get('weg'):
            o.append(f'<path d="M54 {y + bh / 2:.2f} C 68 {y + bh / 2:.2f}, 68 {h / 2:.2f}, {kx} {h / 2:.2f}" fill="none" stroke="{stroke}" stroke-width="0.8"/>')
    o.append(f'<rect x="{kx}" y="{ky}" width="{kw}" height="{kh}" rx="3" fill="#0b1c30"/>')
    o.append(f'<text x="{kx + kw / 2}" y="{ky + 6.6}" font-size="{8 * PT:.3f}" font-weight="700" fill="#fff" text-anchor="middle">{esc(titel or "Hoofdverdeler")}</text>')
    o.append(f'<text x="{kx + kw / 2}" y="{ky + 11}" font-size="{FS_S:.3f}" fill="#b7c4ff" text-anchor="middle">{esc(status or "")}</text>')
    o.append(f'<path d="M{kx + kw} {h / 2} L{kx + kw + 14} {h / 2}" stroke="#0b1c30" stroke-width="0.9" marker-end="url(#p)"/>')
    o.append('<defs><marker id="p" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto"><path d="M0,0 L4,2 L0,4 z" fill="#0b1c30"/></marker></defs>')
    # 45 huisjes als raster
    hx = kx + kw + 18
    for i in range(45):
        c, r = i % 9, i // 9
        x = hx + c * 5.6; y = h / 2 - 13 + r * 5.6
        o.append(f'<path d="M{x:.2f} {y + 1.8:.2f} L{x + 2:.2f} {y:.2f} L{x + 4:.2f} {y + 1.8:.2f} L{x + 4:.2f} {y + 4.2:.2f} L{x:.2f} {y + 4.2:.2f} Z" fill="#eff4ff" stroke="#0052ff" stroke-width="0.25"/>')
    o.append(f'<text x="{hx + 24}" y="{h / 2 + 16.5}" font-size="{FS_S:.3f}" fill="#434656" text-anchor="middle">45 huisjes</text>')
    o.append('</svg>')
    return ''.join(o)
