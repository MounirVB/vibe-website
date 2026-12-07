/* ============================================================================
   REPORT ENGINE — HTML VOOR DE PDF
   ----------------------------------------------------------------------------
   Vier printbeslissingen, elk uit een gemeten valkuil en niet uit voorkeur:

   1. `@page { margin: 0 }`. Een @page-marge blijft WIT, ook achter een element
      dat eroverheen zou moeten liggen. Dus nul marge, en elke pagina is een
      eigen container met zijn eigen padding. Daardoor kan een kop wél tot de
      rand lopen.

   2. GEEN `position: fixed` voor de voetregel. Fixed herhaalt op élke
      afgedrukte pagina — handig, maar je verliest de controle over waar hij
      staat. De voet zit in de paginacontainer zelf.

   3. GEEN media query onder 1024 px. De printopmaak van A4 is exact 793,7 px
      breed: dat valt tussen de tabletbreedte en de desktopbreedte, dus een
      `max-width: 1023px`-regel zou in de PDF aanslaan en de desktopopmaak
      slopen. De printopmaak heeft daarom eigen, breedte-onafhankelijke regels.

   4. Geen enkele maat exact op 297 mm. De paginahoogte wordt in de PDF in
      stappen van 1,2 pt afgerond; wie precies past, past soms net niet en
      krijgt een lege vervolgpagina.

   Het font staat als base64 in het document. Niet uit netheid: Chrome haalt bij
   een `file://`-document geen relatieve woff2 op zodra het pad buiten de map
   ligt, en dan valt hij stil terug op een systeemfont.
   ========================================================================== */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WORTEL } from './engine.mjs';
import { MODULESTATUS } from './modules.mjs';
import { HERKOMST, RECHTEN } from './bronnen.mjs';
import { gebruikteBronnen, sleutelVoor } from './licentiepoort.mjs';
/* DE WITTE LIJST VAN DE FINANCIËLE UITGANG. Zie `klantregelHtml()`: dit is de
   PRODUCTIEAANROEPER die `maakKlantregel()` niet had. */
import { maakKlantregel } from './financieel/klantregel.mjs';
import { laadPrijzen } from './financieel.mjs';

const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Nieuwe regels in een voorbehoudtekst worden alinea's. */
const alinea = (s) => String(s ?? '').split(/\n{2,}|\n/).filter((x) => x.trim())
  .map((x) => `<p>${esc(x.trim())}</p>`).join('');

/* HET FONT. De site gebruikt Space Grotesk als VARIABEL font (`wght 300..700`).
   Gemeten: zo'n font komt in de PDF als Type 3 terecht — de tekst is dan niet
   doorzoekbaar en niet selecteerbaar, en het bestand wordt twee keer zo groot
   (477 kB tegen 236 kB op hetzelfde rapport).

   Daarom draait de printketen op STATISCHE instanties van exact hetzelfde
   font, gemaakt met `scripts/rapport/maak-printfonts.py` en vastgelegd in
   `scripts/rapport/fonts/`. Zelfde letterbeeld, geen Type 3. Ontbreken ze, dan
   valt de renderer terug op een systeemfont en NIET op het variabele bestand:
   een PDF die er goed uitziet maar niet doorzoekbaar is, is de slechtste
   uitkomst van de drie. */
const PRINTFONTS = [
  { gewicht: 400, pad: 'scripts/rapport/fonts/space-grotesk-latin-400.woff2' },
  { gewicht: 700, pad: 'scripts/rapport/fonts/space-grotesk-latin-700.woff2' },
  { gewicht: 400, pad: 'scripts/rapport/fonts/space-grotesk-latin-ext-400.woff2', ext: true },
  { gewicht: 700, pad: 'scripts/rapport/fonts/space-grotesk-latin-ext-700.woff2', ext: true },
];

/* De tekens buiten latin-1 die een rapport werkelijk gebruikt. Zonder deze
   unicode-range zou Chrome het ext-bestand nooit aanspreken. */
const EXT_RANGE = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1E00-1E9F,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F';

function fontRegels() {
  const uit = [];
  for (const f of PRINTFONTS) {
    try {
      const b64 = readFileSync(join(WORTEL, f.pad)).toString('base64');
      uit.push(
        `@font-face{font-family:'Space Grotesk';font-style:normal;font-weight:${f.gewicht};` +
        `src:url(data:font/woff2;base64,${b64}) format('woff2');` +
        (f.ext ? `unicode-range:${EXT_RANGE};` : '') + '}'
      );
    } catch { /* ontbreekt: dan het systeemfont, zie de toelichting hierboven */ }
  }
  return uit.join('\n');
}

const HERKOMSTLABEL = {
  [HERKOMST.VASTGESTELD_FEIT]: 'vastgesteld feit',
  [HERKOMST.BEREKEND]: 'berekend',
  [HERKOMST.INDICATIEVE_SCHATTING]: 'indicatieve schatting',
  [HERKOMST.AFGELEID]: 'afgeleid',
  [HERKOMST.DOOR_GEBRUIKER_VERSTREKT]: 'door u verstrekt',
};

/* ------------------------------------------------------------------- stijl */
function stijl(fonts) {
  return `
${fonts || ''}

/* VALKUIL 1 — nul marge; elke pagina draagt zijn eigen padding */
@page{size:A4;margin:0}

:root{
  --blauw:#0052ff; --blauw-700:#003ec7; --blauw-050:#dfe3ff;
  --ink:#0b1c30; --ink-900:#070b12; --slate:#434656; --slate-400:#737688;
  --paper:#fff; --canvas:#f8f9ff; --canvas-low:#eff4ff; --canvas-mid:#e5eeff;
  --hairline:#e2e8f0; --live:#10b981; --warn:#f59e0b;
  --r-8:8px; --r-12:12px; --r-16:16px; --r-24:24px;
}

*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0}
body{
  font-family:'Space Grotesk',-apple-system,'Helvetica Neue',Arial,sans-serif;
  color:var(--ink); background:#fff;
  font-size:10.5pt; line-height:1.55; font-weight:400;
  -webkit-font-smoothing:antialiased;
  font-variant-numeric:tabular-nums;
}
/* Het grijs is alleen een hulpmiddel om de bladranden op het SCHERM te zien.
   In de PDF zou het als vulling onder een overlopend blad terechtkomen, en dan
   staat er een grijs vlak op papier. */
@media screen{body{background:#d8dde8}}

/* VALKUIL 4 — hoogte als min-height, niet als height */
.blad{
  position:relative; width:210mm; min-height:296mm;
  padding:17mm 16mm 22mm; margin:0 auto 8mm;
  background:var(--paper); overflow:hidden;
  break-after:page; page-break-after:always;
}
.blad:last-child{break-after:auto;page-break-after:auto;margin-bottom:0}
.blad--donker{background:var(--ink-900);color:#eaf1ff}

/* VALKUIL 2 — de voet staat IN het blad, niet fixed */
.voet{
  position:absolute; left:16mm; right:16mm; bottom:10mm;
  display:flex; justify-content:space-between; gap:8mm;
  padding-top:3mm; border-top:1px solid var(--hairline);
  font-size:7.5pt; color:var(--slate-400); line-height:1.4;
}
.blad--donker .voet{border-top-color:rgba(255,255,255,.14);color:rgba(234,241,255,.6)}

/* ---- titelblad ---- */
.merk{display:flex;align-items:baseline;gap:.5rem;font-weight:700;letter-spacing:-.02em;font-size:13pt}
.merk span{color:var(--blauw)}
.blad--donker .merk span{color:#b7c4ff}
.vlag{
  display:inline-block;margin-top:34mm;padding:.3rem .7rem;border-radius:var(--r-8);
  background:rgba(0,82,255,.16);color:#b7c4ff;font-size:8pt;font-weight:600;
  letter-spacing:.04em;text-transform:uppercase;
}
h1{font-size:30pt;line-height:1.08;letter-spacing:-.03em;font-weight:700;margin:5mm 0 3mm;max-width:150mm}
.onder{font-size:12pt;color:#b7c4ff;font-weight:500;margin:0 0 10mm}
.blad--donker .kenmerk-raster{border-top:1px solid rgba(255,255,255,.14)}
.kenmerk-raster{display:grid;grid-template-columns:1fr 1fr;gap:4mm 8mm;padding-top:5mm;margin-top:6mm}
.kenmerk-raster div{font-size:9pt}
.kenmerk-raster dt{color:rgba(234,241,255,.58);font-size:7.5pt;text-transform:uppercase;letter-spacing:.05em;margin:0 0 .6mm}
.kenmerk-raster dd{margin:0;font-weight:600}

/* ---- koppen ---- */
h2{
  font-size:15pt;line-height:1.2;letter-spacing:-.02em;font-weight:700;
  margin:0 0 4mm;padding-bottom:2.5mm;border-bottom:2px solid var(--blauw);
}
h3{font-size:10.5pt;font-weight:700;letter-spacing:-.01em;margin:6mm 0 2mm}
p{margin:0 0 2.5mm}
.lead{font-size:11pt;color:var(--slate);margin-bottom:5mm}

/* ---- kenmerkenlijst ---- */
.kenmerken{margin:0 0 4mm;padding:0;list-style:none;break-inside:avoid}
.kenmerken li{
  display:grid;grid-template-columns:62mm 1fr;gap:4mm;
  padding:2.2mm 0;border-bottom:1px solid var(--hairline);align-items:baseline;
}
.kenmerken li:last-child{border-bottom:0}
.kenmerken .lab{color:var(--slate);font-size:9.5pt}
.kenmerken .waa{font-weight:600}
.herk{display:block;font-size:7pt;color:var(--slate-400);font-weight:400;margin-top:.4mm}

/* ---- voorbehoud ---- */
.voorbehoud{
  background:var(--canvas-low);border-left:3px solid var(--blauw);
  border-radius:0 var(--r-12) var(--r-12) 0;padding:4mm 5mm;margin:0 0 4mm;
  break-inside:avoid;
}
.voorbehoud h3{margin-top:0}
.voorbehoud p{font-size:9.5pt;color:var(--slate);margin-bottom:2mm}
.voorbehoud p:last-child{margin-bottom:0}
.voorbehoud--weiger{background:#fdf6e8;border-left-color:var(--warn)}
.verwijs{font-size:8.5pt;margin-top:2mm}
.verwijs a{color:var(--blauw-700);text-decoration:none;font-weight:600}

/* ---- rekenstap ---- */
.reken{border:1px solid var(--hairline);border-radius:var(--r-12);overflow:hidden;margin:0 0 4mm;break-inside:avoid}
.reken ol{margin:0;padding:0;list-style:none;counter-reset:s}
.reken li{
  display:grid;grid-template-columns:7mm 1fr 42mm;gap:3mm;align-items:baseline;
  padding:3mm 5mm;border-bottom:1px solid var(--hairline);counter-increment:s;
}
.reken li::before{content:counter(s);color:var(--slate-400);font-size:8pt;font-weight:600}
.reken li:last-child{border-bottom:0}
.reken .wat{font-size:9.5pt}
.reken .br{display:block;font-size:7pt;color:var(--slate-400);margin-top:.4mm}
.reken .get{text-align:right;font-weight:600;font-size:10pt;overflow-wrap:break-word}
.reken li.nadruk{background:var(--canvas-mid)}
.reken li.nadruk .get{color:var(--blauw-700);font-size:12pt}
.voet-blok{font-size:8.5pt;color:var(--slate);margin:0 0 4mm}

/* verplichte bronvermelding bij een CC BY-bron */
.credit{font-size:7.5pt;color:var(--slate-400);margin:0 0 4mm;letter-spacing:.01em}
h2 .vervolg{font-weight:400;font-size:10pt;color:var(--slate-400)}
.credits{margin:0 0 3mm;padding:0;list-style:none;font-size:8.5pt}
.credits li{padding:1.8mm 0;border-bottom:1px solid var(--hairline)}
.credits li:last-child{border-bottom:0}
.credits .vw{display:block;font-size:7.5pt;color:var(--slate-400);margin-top:.4mm}

/* ---- tabel ---- */
/* BINNEN DEZE CSS GEEN ACCENT GRAVE: het hele stijlblad staat in een
   template-literal, dus een accent in een commentaar sluit de string. Dat
   kostte hier een run met 'Unexpected identifier table'.

   overflow-wrap:anywhere ALLEEN op cellen met een lang woord zonder spaties,
   en NIET op elke cel en niet met table-layout:fixed. GEMETEN op blad 8 en 9 van de technische bijlage: elf bron-URL's
   liepen de bladrand uit en werden door overflow:hidden op het blad
   afgeknipt. De hele kolom BRON was onleesbaar en de kolom GEMETEN OP stond
   helemaal buiten het papier — in een bijlage die juist bestaat om te laten
   zien waar elk gegeven vandaan komt.

   Een URL bevat geen spaties, dus is hij voor de regelafbreking één woord van
   zeventig tekens; zonder anywhere breekt de browser hem nergens.

   TWEE BREDERE OPLOSSINGEN ZIJN GEMETEN EN ALLEBEI TERUGGEDRAAID.

   table-layout:fixed maakt alle kolommen even breed; de technische bijlage
   liep daarmee van 17 naar 53 bladen. Een document dat drie keer zo dik wordt
   om elf URL's te laten passen, lost het verkeerde probleem op.

   overflow-wrap:anywhere op ELKE cel is subtieler en daarom gevaarlijker: het
   verandert ook de MINIMUMBREEDTE die de auto-opmaak aan een kolom toekent,
   want de browser mag nu overal breken. Gemeten gevolg: de bronnentabel in de
   verantwoording kreeg een smallere kolom, werd hoger, en blad 10 van de
   gebiedsrapportage Arnhem werd 304,1 mm op een blad van 296 — waarna de
   printer hem in tweeën knipte en er een halfleeg blad met een losse
   creditregel ontstond. De bladvuller had met de gemeten hoogte gerekend en
   die klopte niet meer.

   Daarom staat het op de CEL en wordt de klasse alleen gezet als de inhoud
   een woord zonder spaties van meer dan 28 tekens draagt. Elke andere tabel
   in het document blijft precies zoals hij was. */
table{width:100%;border-collapse:collapse;font-size:9.5pt;margin:0 0 3mm;break-inside:avoid}
td.lang{overflow-wrap:anywhere;font-size:8.5pt}
th{text-align:left;font-size:7.5pt;text-transform:uppercase;letter-spacing:.05em;color:var(--slate-400);font-weight:600;padding:0 3mm 2mm 0;border-bottom:1px solid var(--hairline)}
th:last-child,td:last-child{padding-right:0}
th.getal,td.getal{text-align:right}
td{padding:2.2mm 3mm 2.2mm 0;border-bottom:1px solid var(--hairline)}
tr:last-child td{border-bottom:0}

/* ---- cases ---- */
.cases{display:grid;grid-template-columns:1fr 1fr;gap:4mm;margin:0 0 4mm}
.case{border:1px solid var(--hairline);border-radius:var(--r-12);padding:4mm;break-inside:avoid}
.case h3{margin:0 0 1mm;font-size:10pt}
.case .plaats{font-size:8pt;color:var(--slate-400);margin:0 0 2.5mm}
.case ul{margin:0;padding-left:4mm;font-size:8.5pt;color:var(--slate)}
.case li{margin-bottom:.6mm}

/* ---- stappen ---- */
.stappen{margin:0;padding:0;list-style:none}
.stappen li{
  display:grid;grid-template-columns:24mm 1fr;gap:4mm;
  padding:3.5mm 0;border-bottom:1px solid var(--hairline);break-inside:avoid;
}
.stappen li:last-child{border-bottom:0}
.stappen--kaal li{grid-template-columns:1fr}
.wie{font-size:7.5pt;text-transform:uppercase;letter-spacing:.05em;font-weight:600;color:var(--blauw-700)}
.wie--u{color:var(--slate)}
.stappen .wat{font-weight:600;margin:0 0 1mm;font-size:10pt}
.stappen .waarom{font-size:9pt;color:var(--slate);margin:0}

/* ---- lege staat ---- */
.leeg{
  border:1px dashed var(--slate-400);border-radius:var(--r-12);
  padding:4mm 5mm;margin:0 0 4mm;background:var(--canvas);break-inside:avoid;
}
.leeg h3{margin:0 0 1.5mm;color:var(--slate)}
.leeg p{font-size:9.5pt;color:var(--slate);margin:0}
.leeg .stempel{font-size:7pt;text-transform:uppercase;letter-spacing:.06em;color:var(--slate-400);font-weight:600;margin-bottom:1.5mm}

/* ---- colofon ---- */
.colofon{font-size:8.5pt;color:var(--slate)}
/* ---- grafiek en kerncijfers ---- */
.grafiek{margin:0 0 4mm;break-inside:avoid;page-break-inside:avoid}
.grafiek svg{display:block;width:100%;height:auto}
.kpi{display:flex;flex-wrap:wrap;gap:0;margin:0 0 5mm;border-top:1px solid var(--hairline);border-bottom:1px solid var(--hairline)}
.kpi-vak{flex:1 1 0;min-width:0;padding:3.5mm 4mm 3.5mm 0;border-left:1px solid var(--hairline);padding-left:4mm}
.kpi-vak:first-child{border-left:0;padding-left:0}
.kpi-getal{display:block;font-size:17pt;line-height:1.05;letter-spacing:-.02em;color:var(--ink-900);font-weight:600}
.kpi-label{display:block;margin-top:1.2mm;font-size:8pt;color:var(--slate-600)}
.kpi-herkomst{display:block;margin-top:.6mm;font-size:6.5pt;color:var(--slate-400);line-height:1.3}
.colofon table{font-size:8.5pt}
.colofon td:last-child{padding-right:0}
.colofon th:last-child{text-align:left}
.dv{font-family:ui-monospace,'SF Mono',Menlo,monospace;font-size:8pt;letter-spacing:-.02em}

.synth{
  background:#fdf6e8;border:1px solid var(--warn);border-radius:var(--r-12);
  padding:4mm 5mm;margin:0 0 5mm;font-size:9.5pt;
}
.synth strong{color:#92400e}
`;
}

/* --------------------------------------------------------------- blokken */
function regelsHtml(regels) {
  return `<ul class="kenmerken">${regels.map((r) => `<li><span class="lab">${esc(r.label)}</span><span class="waa">${esc(r.waarde)}${
    r.herkomst && r.herkomst !== HERKOMST.VASTGESTELD_FEIT
      ? `<span class="herk">${esc(HERKOMSTLABEL[r.herkomst] || r.herkomst)}${r.bron ? ` · ${esc(r.bron)}` : ''}</span>`
      : r.bron ? `<span class="herk">${esc(r.bron)}</span>` : ''
  }</span></li>`).join('')}</ul>`;
}

/* De voetnoot onder een lijstblok. In het MEETDOCUMENT krijgt zij een eigen
   sleutel, want zij staat straks maar onder ÉÉN deel.

   Zonder die aparte meting reserveerde de bladvuller haar hoogte op elk deel.
   Bij de tabel met de twaalf oplossingen is die voetnoot vijf regels: op elk
   van de vier bladen bleef daardoor ruimte voor een rij onbenut, en de lezer
   kreeg vier bladen met een kwart wit eronder. */
function voetHtml(b, meetsleutel = null) {
  if (!b.voet) return '';
  return `<p class="voet-blok"${meetsleutel ? ` data-sectie="${esc(meetsleutel)}@voet"` : ''}>${esc(b.voet)}</p>`;
}

/* Welke kolommen RECHTS uitgelijnd worden.
   Hier stond `td:last-child{text-align:right}`: de laatste kolom altijd
   rechts. Dat was geschreven voor een kenmerkentabel waarvan de rechterkolom
   een getal met een eenheid draagt — 657,6 m² leest zo prettiger, want de
   komma's staan onder elkaar. Zodra een tabel in de rechterkolom PROZA draagt,
   zoals de beoordeling van de twaalf oplossingen, levert diezelfde regel vier
   alinea's met een rafelrand aan de linkerkant op. Dat leest als een fout,
   en in een document dat zorgvuldigheid moet uitstralen is dat duur.

   Een kolom is een getalkolom wanneer ELKE gevulde cel erin met een cijfer
   begint en kort is. Eén cel met een zin maakt de hele kolom tekst — anders
   schuift een tabel van uitlijning zodra er één uitzondering in staat. */
const GETALCEL = /^[−–-]?\d[\d.,\s]*(%|‰|[a-zA-Z²³/€·]{1,12})?$/;

export function getalkolommen(blok) {
  const rijen = blok.rijen || [];
  const n = (blok.kolommen || []).length || (rijen[0] || []).length;
  const uit = [];
  for (let i = 0; i < n; i += 1) {
    const cellen = rijen.map((r) => String(r?.[i] ?? '').trim()).filter(Boolean);
    uit.push(cellen.length > 0 && cellen.every((c) => c.length <= 24 && GETALCEL.test(c)));
  }
  return uit;
}

/* `meetsleutel` is alleen gezet in het MEETDOCUMENT. Dan krijgt elke tabelrij
   een eigen `data-sectie`, zodat de browser niet alleen de hoogte van de hele
   tabel meet maar ook die van elke rij. De bladvuller heeft dat nodig om een
   te lange tabel op een rijgrens te splitsen; deed hij dat op de SCHATTING,
   dan splitste hij met een andere maat dan waarmee hij pakt, en dan loopt het
   laatste blad alsnog over. In het echte document staat het attribuut niet. */
/* Hoe lang een aaneengesloten woord mag zijn voordat een cel 'lang' heet.
   GEMETEN: de langste bron-URL in de bijlage is 71 tekens, de langste gewone
   celwaarde zonder spaties is 'capaciteitsbeperkingscontract' met 29. De
   grens ligt daar net boven, zodat een gewoon Nederlands samenstelsel niet
   ineens overal mag breken. */
const LANG_WOORD = 32;

function isLangWoord(c) {
  return String(c || '').split(/\s+/).some((w) => w.length > LANG_WOORD);
}

/* ============================================================================
   HET BLOK MET EEN BEDRAG — EN DE WITTE LIJST ERVOOR
   ----------------------------------------------------------------------------
   DIT IS DE AANROEPER DIE `maakKlantregel()` NIET HAD. De lekpoort van
   `financieel/lekpoort.mjs` is een ZWARTE lijst: zij weigert wat verboden is en
   mist dus wat niemand heeft bedacht. `financieel/klantregel.mjs` legde de
   sluitende helft ernaast — een WITTE lijst die alleen doorlaat wat op de lijst
   staat — en die helft had geen productieaanroeper. Gemeten voor deze ronde:
   `maakKlantregel` kwam buiten zijn eigen map en zijn eigen toetsen nergens
   voor; de enige verwijzingen waren twee commentaarregels in cli.mjs.

   DE JUISTE PLEK IS HIER EN NIET IN DE ROUTE, en dat staat in de koptekst van
   `klantregel.mjs` zelf: "een WITTE lijst voor wat de klant ZIET". Wat de klant
   ziet, is wat deze functie afdrukt. Een poort op de route bewaakt het
   ANTWOORD; een poort hier bewaakt het DOCUMENT, en dat is het ding dat de deur
   uit gaat.

   WAT ER GEBEURT BIJ EEN TREFFER: `maakKlantregel()` GOOIT. Dat is met opzet
   niet afgevangen. Een renderer die een onbekend veld stil weglaat, drukt een
   bedrag af waarvan niemand weet welke velden er nog bij zaten; een renderer
   die gooit, levert geen document. Een gebroken schrijfactie is herstelbaar,
   een uitgeleverd lek niet.

   DE PRIJSVERSIE KOMT MEE IN DE TEKST en niet alleen in het object. Dat is
   naad 4 uit `financieel/index.mjs` en regel F5 van de lekpoort: "een bedrag in
   het document draagt de prijsversie waarmee het is berekend". Een prijsversie
   die alleen in het JSON staat, staat niet in het document.
   ========================================================================== */
function klantregelHtml(b, haalRegister, meetsleutel = null) {
  /* DE WITTE LIJST, VÓÓR DE EERSTE TEKEN HTML. Gooit bij een veld dat er niet
     op staat, bij een status die geen bedrag mag laten, bij een bedrag zonder
     prijsversie en bij een goedkeuring zonder naam. */
  const regel = maakKlantregel(b.regel || {}, {
    register: haalRegister ? haalRegister() : null,
    testcontext: b.testcontext === true,
  });

  const kop = b.kop ? `<h3>${esc(b.kop)}</h3>` : '';

  if (!regel.toonbaar) {
    /* EEN WEIGERING IS EEN UITKOMST EN GEEN LEGE PLEK. Zij draagt haar reden en
       haar prijsversie — zonder die versie is niet te zien welke lijst niet
       toereikend was. */
    return `${kop}<div class="voorbehoud voorbehoud--weiger"><p>${esc(regel.waarom)}</p>`
      + `<p class="verwijs">Prijsversie ${esc(regel.prijsversie)}${
        regel.status ? ` · status ${esc(regel.status)}` : ''}</p>`
      + (Array.isArray(regel.nodig) && regel.nodig.length
        ? `<p class="verwijs">Hiervoor is nodig: ${esc(regel.nodig.join('; '))}</p>` : '')
      + '</div>';
  }

  const bedrag = regel.bedrag != null
    ? `${esc(regel.bedrag)}${regel.eenheid ? ` ${esc(regel.eenheid)}` : ''}`
    : `${esc(regel.onder)} – ${esc(regel.boven)}${regel.eenheid ? ` ${esc(regel.eenheid)}` : ''}`;

  /* De stappen in dezelfde opmaak als een gewone rekenstap: één component, geen
     tweede opmaak voor hetzelfde soort inhoud. */
  const stappen = (regel.stappen || []).map((s, j) => `<li class="${s.nadruk ? 'nadruk' : ''}"${
    meetsleutel ? ` data-sectie="${esc(meetsleutel)}@${j}"` : ''
  }><span class="wat">${esc(s.wat)}${s.bron ? `<span class="br">${esc(s.bron)}</span>` : ''}</span>`
    + `<span class="get">${esc(s.getal ?? s.waarde)}</span></li>`).join('');

  /* HET BEDRAG PER ONDERWERP, als eigen regels vóór de uitkomst. Een
     investering van bijna een miljoen zonder uitsplitsing is een getal waarop
     niemand kan antwoorden; met de drie onderwerpen eronder is zij een gesprek.
     De som van deze regels IS de uitkomst — er zit geen opslag tussen. */
  const perOnderwerp = Object.entries(regel.per_onderwerp || {})
    .map(([wat, waarde], j) => `<li${
      meetsleutel ? ` data-sectie="${esc(meetsleutel)}@o${j}"` : ''
    }><span class="wat">${esc(wat)}</span><span class="get">${
      typeof waarde === 'number' && Number.isFinite(waarde)
        ? esc(`€ ${Math.round(waarde).toLocaleString('nl-NL')}`)
        : esc(waarde)
    }</span></li>`).join('');

  const g = regel.goedkeuring || {};
  return `${kop}<div class="reken"><ol>${stappen}${perOnderwerp}`
    + `<li class="nadruk"><span class="wat">Uitkomst${
      regel.herkomst ? `<span class="br">${esc(HERKOMSTLABEL[regel.herkomst] || regel.herkomst)}</span>` : ''
    }</span><span class="get">${bedrag}</span></li></ol></div>`
    + `<p class="voet-blok"${meetsleutel ? ` data-sectie="${esc(meetsleutel)}@voet"` : ''}>`
    + `Berekend met prijsversie ${esc(regel.prijsversie)}, vastgesteld op ${esc(g.vastgesteld_op)} `
    + `door ${esc(g.goedgekeurd_door)}${g.geldig_tot ? `, geldig tot ${esc(g.geldig_tot)}` : ''}. `
    + `${regel.grondslag ? `${esc(regel.grondslag)} ` : ''}`
    + `${regel.voorbehoud ? `${esc(regel.voorbehoud)}` : ''}</p>`;
}

function blokHtml(b, meetsleutel = null, haalRegister = null) {
  if (b.soort === 'klantregel') return klantregelHtml(b, haalRegister, meetsleutel);
  if (b.soort === 'kenmerken') {
    return `${b.kop ? `<h3>${esc(b.kop)}</h3>` : ''}${regelsHtml(b.regels || [])}`;
  }
  if (b.soort === 'voorbehoud') {
    return `<div class="voorbehoud${/niet opgenomen|niet verwerkt|geen schriftelijke/.test(b.tekst || '') ? ' voorbehoud--weiger' : ''}">` +
      `${b.kop ? `<h3>${esc(b.kop)}</h3>` : ''}${alinea(b.tekst)}` +
      (b.verwijzing ? `<p class="verwijs"><a href="${esc(b.verwijzing.url)}">${esc(b.verwijzing.naam)}</a>${b.verwijzing.toelichting ? ` — ${esc(b.verwijzing.toelichting)}` : ''}</p>` : '') +
      '</div>';
  }
  if (b.soort === 'rekenstap') {
    /* ELKE STAP DRAAGT ZIJN EIGEN MEETSLEUTEL. Zonder die sleutel vindt de
       splitser geen gemeten itemhoogtes en valt hij terug op de ruwe
       schatting `(hoogteVan(blok) - 12) / items.length`. GEMETEN gevolg op
       Westblaak 100: de splitser zette vier van de zes rekenstappen op blad 3
       en liet 97,5 mm onbenut — bijna een derde blad — omdat hij elke stap te
       hoog inschatte. Alle andere lijstblokken dragen deze sleutel al; bij
       rekenstap ontbrak hij, en dat viel niet op zolang het blok toch nooit
       gesplitst werd. */
    return `${b.kop ? `<h3>${esc(b.kop)}</h3>` : ''}<div class="reken"><ol>${
      (b.stappen || []).map((s, j) => `<li class="${s.nadruk ? 'nadruk' : ''}"${
        meetsleutel ? ` data-sectie="${esc(meetsleutel)}@${j}"` : ''
      }><span class="wat">${esc(s.wat)}${s.bron ? `<span class="br">${esc(s.bron)}</span>` : ''}</span><span class="get">${esc(s.getal)}</span></li>`).join('')
    }</ol></div>${voetHtml(b, meetsleutel)}`;
  }
  if (b.soort === 'tabel') {
    const rechts = getalkolommen(b);
    const kl = (i) => (rechts[i] ? ' class="getal"' : '');
    /* Een cel is LANG als zij een woord zonder spaties draagt dat niet in een
       kolom past: een URL, een lange identificatie. Alleen die cel mag overal
       breken — zie de toelichting bij `td.lang` in het stijlblad. */
    const celKl = (c, i) => (rechts[i] ? ' class="getal"' : (isLangWoord(c) ? ' class="lang"' : ''));
    return `${b.kop ? `<h3>${esc(b.kop)}</h3>` : ''}<table><thead><tr>${
      (b.kolommen || []).map((k, i) => `<th${kl(i)}>${esc(k)}</th>`).join('')
    }</tr></thead><tbody>${
      (b.rijen || []).map((r, j) => `<tr${meetsleutel ? ` data-sectie="${esc(meetsleutel)}@${j}"` : ''}>${
        r.map((c, i) => `<td${celKl(c, i)}>${esc(c)}</td>`).join('')}</tr>`).join('')
    }</tbody></table>${voetHtml(b, meetsleutel)}`;
  }
  /* EEN GRAFIEK IS AL EEN SVG. De module heeft hem gemaakt met
     design/grafiek.mjs en kent zijn hoogte in millimeter; hier wordt hij
     alleen ingevoegd. Bewust GEEN escape: dit is opmaak die wij zelf hebben
     opgebouwd uit gecontroleerde waarden, geen tekst van een gebruiker. De
     grafiekmodule escapet zelf elk label dat zij afdrukt. */
  if (b.soort === 'grafiek') {
    if (!b.svg) return '';
    return `${b.kop ? `<h3>${esc(b.kop)}</h3>` : ''}<div class="grafiek">${b.svg}</div>${
      b.voet ? `<p class="voet-blok">${esc(b.voet)}</p>` : ''}`;
  }

  /* KERNCIJFERS. Drie tot zes getallen groot op een rij, elk met een label en
     een herkomstregel eronder. Een getal zonder label zegt niets, en een
     getal zonder herkomst is in dit document niet toegestaan. */
  if (b.soort === 'kpi') {
    const k = (b.kpis || []).filter((x) => x && x.label && x.waarde != null);
    if (!k.length) return '';
    return `${b.kop ? `<h3>${esc(b.kop)}</h3>` : ''}<div class="kpi kpi--${Math.min(k.length, 4)}">${
      k.map((x) => `<div class="kpi-vak"><span class="kpi-getal">${esc(x.waarde)}</span>` +
        `<span class="kpi-label">${esc(x.label)}</span>` +
        (x.herkomst ? `<span class="kpi-herkomst">${esc(x.herkomst)}</span>` : '') +
        '</div>').join('')
    }</div>${b.voet ? `<p class="voet-blok">${esc(b.voet)}</p>` : ''}`;
  }

  if (b.soort === 'cases') {
    return `${b.kop ? `<h3>${esc(b.kop)}</h3>` : ''}${b.toelichting ? `<p class="voet-blok">${esc(b.toelichting)}</p>` : ''}<div class="cases">${
      (b.cases || []).map((c) => `<div class="case"><h3>${esc(c.titel)}</h3><p class="plaats">${
        [c.plaats, c.sector, c.opgeleverd].filter(Boolean).map(esc).join(' · ')
      }</p>${c.assets?.length ? `<ul>${c.assets.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}</div>`).join('')
    }</div>`;
  }
  if (b.soort === 'credits') {
    if (!(b.regels || []).length) return '';
    return `${b.kop ? `<h3>${esc(b.kop)}</h3>` : ''}<ul class="credits">${
      (b.regels || []).map((r, j) => `<li${meetsleutel ? ` data-sectie="${esc(meetsleutel)}@${j}"` : ''}>${esc(r.credit)}${r.voorwaarde ? `<span class="vw">${esc(r.voorwaarde)}</span>` : ''}</li>`).join('')
    }</ul>${voetHtml(b, meetsleutel)}`;
  }
  if (b.soort === 'credit') {
    /* De verplichte bronvermelding van een CC BY-bron. Klein, maar niet
       weglaatbaar: de 3DBAG-voorwaarden eisen hem letterlijk bij elk gebruik. */
    return `<p class="credit">${esc(b.tekst)}</p>`;
  }
  if (b.soort === 'stappen') {
    /* DE WIE-KOLOM VERDWIJNT ALS ZIJ NIETS ONDERSCHEIDT. Bij vervolgstappen
       staat er afwisselend 'u' en 'Vibe Energy' en is die kolom de kern van
       het blad: zij zegt wie aan zet is. In de wachtlijst van de kansenmodule
       is élke regel 'u', en dan stond er acht keer een eenzame kleine letter
       in de linkermarge — gemeten op blad 6 van de gebiedsrapportage Arnhem.
       Een kolom met één waarde is geen kolom. */
    const stappen = b.stappen || [];
    const wieën = new Set(stappen.map((s) => s.wie).filter(Boolean));
    const metWie = wieën.size > 1;
    return `${b.kop ? `<h3>${esc(b.kop)}</h3>` : ''}<ul class="stappen${metWie ? '' : ' stappen--kaal'}">${
      stappen.map((s, j) => `<li${meetsleutel ? ` data-sectie="${esc(meetsleutel)}@${j}"` : ''}>${
        metWie ? `<span class="wie ${s.wie === 'u' ? 'wie--u' : ''}">${esc(s.wie === 'u' ? 'u' : s.wie)}</span>` : ''
      }<div><p class="wat">${esc(s.wat)}</p><p class="waarom">${esc(s.waarom)}</p></div></li>`).join('')
    }</ul>`;
  }
  return '';
}

function moduleKop(m, vervolg = false) {
  return `<h2>${esc(m.naam)}${vervolg ? ' <span class="vervolg">(vervolg)</span>' : ''}</h2>`;
}

function legeStaatHtml(m) {
  if (m.status === MODULESTATUS.LEEG) {
    return `<div class="leeg"><p class="stempel">Geen gegevens — en geen schatting</p><p>${esc(m.waarom)}</p></div>`;
  }
  if (m.status === MODULESTATUS.GEWEIGERD && !(m.blokken || []).length) {
    return `<div class="leeg"><p class="stempel">Niet opgenomen</p><p>${esc(m.waarom || '')}</p></div>`;
  }
  return '';
}

/** Een module of een DEEL van een module, als één sectie op een blad. */
function moduleHtml(m, blokken = null, vervolg = false, haalRegister = null) {
  const b = blokken === null ? (m.blokken || []) : blokken;
  return `<section>${moduleKop(m, vervolg)}${b.map((x) => blokHtml(x, null, haalRegister)).join('')}${
    blokken === null || vervolg === false ? legeStaatHtml(m) : ''
  }</section>`;
}

/* ============================================================================
   HET PRIJSREGISTER WORDT ÉÉN KEER PER DOCUMENT GELEZEN
   ----------------------------------------------------------------------------
   `maakKlantregel()` leest zonder opgaaf zelf het register, en `laadPrijzen()`
   leest én valideert het bestand bij ELKE aanroep — er zit geen cache in. Een
   document met tien bedragen zou dat bestand dus tien keer lezen en tien keer
   valideren.

   DEZE HOUDER LEEST LUI EN HOOGSTENS ÉÉN KEER. Een document zonder bedrag raakt
   het register niet aan, en dat is geen optimalisatie maar een eis: op een
   machine zonder prijsregister gooit `laadPrijzen()`, en een gebiedsrapportage
   zonder één bedrag mag daar niet op stuklopen.
   ========================================================================== */
function maakRegisterhouder(opgegeven = null) {
  let reg = opgegeven;
  let geladen = opgegeven !== null && opgegeven !== undefined;
  return () => {
    if (!geladen) { reg = laadPrijzen(); geladen = true; }
    return reg;
  };
}

/* ---------------------------------------------------------------- bladen
   De module-indeling over de bladen: niet één module per blad (dat geeft halve
   witte pagina's) maar gegroepeerd, met een harde paginabreuk waar een module
   te groot is om te volgen. */
/* ---------------------------------------------------------------- bladen
   De modules worden over de bladen verdeeld naar hun WERKELIJKE lengte, niet
   naar een vaste indeling. Een vaste indeling werkt zolang elk rapport
   evenveel tekst draagt, en dat doet het niet: een gebiedsrapportage mist twee
   modules, een leeg dak is drie regels en een gevuld dak is een halve pagina.
   Een blad dat overloopt, kost een grijze restpagina zonder voet.

   De schattingen hieronder zijn in millimeter en met opzet aan de ruime kant.
   Ze hoeven niet te kloppen tot op de millimeter: de PDF-poort meet achteraf
   of het aantal bladen gelijk is aan het aantal pagina's, en slaat alarm als
   deze schatting ernaast zit. */
const BLADHOOGTE_MM = 296 - 17 - 22;  // paginahoogte minus de padding boven en onder
/* DE SPELING. Een blad is 257 mm hoog; de vuller vult er hoogstens 239 van.
   Die 18 mm zijn geen slordigheid maar het verschil tussen MEETMOMENT en
   RENDERMOMENT, en dat verschil is onvermijdelijk:

   - een tabel die in stukken gaat, krijgt per stuk andere kolombreedtes, en
     dus andere rijhoogtes dan de meting aan de hele tabel gaf;
   - `break-inside: avoid` op een tabel betekent dat de browser hem niet
     breekt: een stuk dat 2 mm te hoog is, schuift in zijn GEHEEL door;
   - twee modulekoppen op één blad tellen samen meer marge dan één.

   Gemeten: met 12 mm speling liep de technische bijlage van vier van de
   veertien voorbeelden één pagina over, telkens op een blad waar een
   modulekop en een tabelkop samenvielen. Met 18 mm niet meer.

   De kosten zijn zichtbaar en aanvaardbaar: ongeveer één blad per twintig.
   Een blad dat overloopt, kost een pagina ZONDER voetregel en een
   bladnummering die niet meer klopt — dat is een zichtbaar defect, en 6 mm
   witruimte is dat niet.

   ==========================================================================
   EN DIE 18 mm IS NU GEMETEN IN PLAATS VAN AANGENOMEN
   --------------------------------------------------------------------------
   De drie oorzaken hierboven staan er nog, en de meting hierboven uit de
   geschiedenis ("met 12 mm liepen er vier over") ook — maar die meting is
   gedaan vóór `kopHoogte()` werd gemeten, vóór `splitsBlok()` de gemeten
   itemhoogtes kreeg en vóór `voegDelenSamen()` ophield de vaste prijs van een
   deel k keer te rekenen. Na die drie is de vraag opnieuw gesteld, en nu met
   een getal erbij.

   DE MEETOPSTELLING, 6 december 2026. Uit elke momentopname is het
   KERNRAPPORT herbouwd met dezelfde browsermeting waarmee de vuller rekende,
   en in Chrome is per `.blad` de WERKELIJK bezette hoogte gemeten: van de
   bovenkant van het eerste kind tot de onderkant van het laatste kind dat
   niet de voetregel is. Dat is een andere maat dan `pdftotext` geeft — die
   stopt bij het laagste WOORD en laat de ondermarge van het laatste blok
   buiten beschouwing — en het is precies de maat waarmee de vuller rekent.

   DE UITKOMST OVER 187 INHOUDSBLADEN, als gepland min werkelijk:

     min 0,0   p05 1,7   mediaan 8,8   p95 15,9   max 22,1 mm
     bladen waar de vuller TE LAAG schatte: 0 van 187

   De schatting is dus geen schatting met twee staarten maar een BOVENGRENS:
   zij ligt op geen enkel blad onder de werkelijke hoogte, en op de helft van
   de bladen ligt zij er bijna negen millimeter boven. Per aantal modulekoppen
   op het blad: 1 kop mediaan 8,0 · 2 koppen 12,3 · 3 koppen 8,9 — de derde
   oorzaak hierboven ("twee modulekoppen tellen samen meer marge") wordt door
   `kopHoogte()` dus al OVERschat en niet onderschat. De eerste oorzaak is
   gedekt door de 5 %-marge in `splitsBlok()`.

   WAARUIT DE RESERVE DAN WEL IS AFGELEID. Er blijft één post op een blad die
   de vuller STRUCTUREEL niet kan zien: `getBoundingClientRect()` geeft de
   hoogte van een blok zonder zijn marges, dus de witruimte TUSSEN twee
   secties op hetzelfde blad zit in geen enkele blokmeting. Die post is apart
   gemeten, als het verschil tussen de span van het blad (eerste kind tot
   laatste kind) en de som van de kindhoogtes:

     0,0 mm minimaal · 4,0 mediaan · 10,0 op p95 · 10,0 maximaal

   DE RESERVE IS DAAROM 10 mm: de gemeten bovengrens van de enige post die de
   schatting niet draagt, en niet een rond getal met een verhaal eromheen. Zij
   is geen 18 meer omdat de drie oorzaken die 18 moesten dekken inmiddels
   gemeten worden in plaats van geschat.

   WAT HAAR BEWIJST, EN NIET WAT HAAR HOOPT. De schermopmaak die hierboven is
   gemeten is niet de printopmaak van Chrome, en dat verschil ziet alleen de
   PDF-bladpoort (`naarPdf(..., { verwachteBladen })`), die het geplande
   bladaantal tegen het werkelijke aantal pagina's legt en een overgelopen blad
   meldt. Over de twintig momentopnamen is de reeks 18 · 12 · 8 · 4 · 2 · 0 mm
   afgedrukt en gekeurd: op elke waarde bleef die poort groen. 10 mm ligt
   binnen dat bewezen bereik en houdt bovendien de gemeten bovengrens van de
   ongemeten post eronder.

   DE REEKS IS NA TE METEN zonder een kopie van dit bestand, via
   `opties.bladBudgetMm` op `bladenVoor()`, `bladplanVoor()` en `renderHtml()`.
   Dat is geen instelling voor productie — geen enkele productieroute geeft hem
   mee — maar de ingang waarmee de reeks opnieuw te lopen is zodra de inhoud of
   de stijl verandert.
   ======================================================================== */
/* DE GEMETEN BOVENGRENS VAN DE POST DIE DE BLOKMETING NIET DRAAGT: de
   witruimte tussen twee secties op hetzelfde blad, 10,0 mm over 187
   inhoudsbladen. Dit getal is de grond onder de reserve en geen keuze. */
const MARGE_TUSSEN_SECTIES_MM = 10;
const RESERVE_MM = MARGE_TUSSEN_SECTIES_MM;
const BUDGET_MM = BLADHOOGTE_MM - RESERVE_MM;

/* GEËXPORTEERD OMDAT DE HAALBAARHEIDSVRAAG HEM NODIG HEEFT. `bandhaalbaarheid()`
   rekent met het TEKSTVLAK van een A4 (258 mm) en dat is juist: zij vraagt wat
   een blad fysiek kan dragen. Maar er is een tweede vraag — haalt DEZE vuller
   die band — en die is met 258 niet te stellen. Zie de toelichting bij
   `vullerBudgetMm` in contracten.mjs. */
export const BLADVULLER_BUDGET_MM = BUDGET_MM;

/* De hoogte van een tabel, uit elkaar getrokken in een VAST deel (kop, koprij,
   voet) en een deel PER RIJ. Dat is niet netter maar noodzakelijk: een tabel
   die hoger is dan een blad moet op een rijgrens gesplitst kunnen worden, en
   dan moet bekend zijn wat één rij kost.

   GEMETEN FOUT. Hier stond 6,4 mm per rij, vast. Dat klopt voor een tabel met
   korte cellen en is ver mis zodra een cel terugloopt: de module met de twaalf
   oplossingen draagt per rij een zin van circa 150 tekens, dus drie regels, en
   werd op 77 mm geschat terwijl zij er 250 nodig had. Het blad liep over en de
   PDF kreeg twee pagina's zonder voetregel. */
const TABEL_REGEL_MM = 4.6;   // regelhoogte binnen een cel
const TABEL_RIJ_MARGE = 3.4;  // celpadding boven en onder plus de scheidingslijn

function tabelRijHoogte(rij) {
  const cellen = Array.isArray(rij) ? rij : [rij];
  /* De langste cel bepaalt de rijhoogte. Hoeveel tekens er op een regel passen
     hangt af van de kolombreedte, en die kennen wij hier niet; 46 tekens is de
     gemeten ondergrens van een smalle kolom in dit raster. Te hoog schatten
     kost een halflege pagina, te laag schatten kost een overlopend blad — en
     van die twee is alleen de eerste te verdragen. */
  const regels = cellen.reduce(
    (n, c) => Math.max(n, Math.ceil(String(c ?? '').length / 46) || 1), 1);
  return regels * TABEL_REGEL_MM + TABEL_RIJ_MARGE;
}

function tabelVast(blok) {
  return (blok.kop ? 8 : 0) + 8
    + Math.ceil(String(blok.voet || '').length / 100) * 4.2 + 4;
}

function hoogteVan(blok) {
  const tekens = (s) => String(s || '').length;
  switch (blok.soort) {
    case 'kenmerken':
      return (blok.kop ? 8 : 0) + (blok.regels || []).length * 6.2 + 4;
    case 'voorbehoud':
      return 14 + Math.ceil(tekens(blok.tekst) / 92) * 4.6 + (blok.verwijzing ? 6 : 0);
    case 'rekenstap':
      return (blok.kop ? 8 : 0) + (blok.stappen || []).length * 10.5
        + Math.ceil(tekens(blok.voet) / 100) * 4.2 + 6;
    case 'tabel':
      return tabelVast(blok) + (blok.rijen || []).reduce((n, r) => n + tabelRijHoogte(r), 0);
    case 'cases':
      return (blok.kop ? 8 : 0) + Math.ceil((blok.cases || []).length / 2) * 32
        + (blok.toelichting ? 8 : 0) + 4;
    case 'stappen':
      return (blok.kop ? 8 : 0) + (blok.stappen || []).reduce(
        (n, s) => n + 10 + Math.ceil(tekens(s.waarom) / 78) * 4.4, 0) + 4;
    case 'grafiek':
      /* De grafiekmodule REKENT haar hoogte uit; schatten hoeft niet. */
      return (blok.kop ? 8 : 0) + (Number(blok.hoogteMm) || 30) + 3
        + Math.ceil(tekens(blok.voet) / 100) * 4.2;
    case 'kpi': {
      const n = (blok.kpis || []).length;
      const rijen = Math.ceil(n / Math.min(n || 1, 4));
      return (blok.kop ? 8 : 0) + rijen * 22 + 4;
    }
    case 'credit':
      return 6;
    case 'credits':
      return (blok.kop ? 8 : 0) + (blok.regels || []).reduce((n, r) => n + 5.5 + (r.voorwaarde ? 4 : 0), 0)
        + Math.ceil(String(blok.voet || '').length / 100) * 4.2 + 4;
    default:
      return 10;
  }
}

/* Welke blokken uit een LIJST bestaan, en hoe die lijst heet. Alleen deze
   kunnen gesplitst worden; een voorbehoud is één alinea en breekt niet. */
const LIJSTBLOKKEN = {
  tabel: 'rijen',
  stappen: 'stappen',
  credits: 'regels',
  kenmerken: 'regels',
  /* `rekenstap` mag sinds deze ronde ook breken. GEMETEN op de rapportage-
     matrix: twaalf van de 23 rapportages hadden een blad 3 met 33 woorden —
     alleen de dakkenmerken — omdat de berekening erna als geheel niet paste
     en in haar geheel doorschoof. Een genummerde rekenreeks is bij uitstek
     splitsbaar: elke stap draagt zijn eigen nummer, en de vervolgkop staat
     er al. */
  rekenstap: 'stappen',
};

/* Hoeveel items er MINIMAAL in het laatste deel moeten overblijven.
   Bij een berekening is dat er twee: de slotregel is de uitkomst, en een
   uitkomst alleen op een blad zonder de stap die ernaartoe leidt, is geen
   berekening meer maar een bewering. Bij een tabel of een lijst speelt dat
   niet — daar is elke regel op zichzelf leesbaar. */
const MINIMUM_STAART = { rekenstap: 2 };

export const splitsbaar = (blok) => {
  const veld = LIJSTBLOKKEN[blok?.soort];
  return Boolean(veld) && (blok[veld] || []).length >= 2;
};

/**
 * Voegt de resterende delen van een gesplitst lijstblok weer samen tot één
 * blok, zodat de vuller het opnieuw kan beoordelen tegen de volle bladhoogte.
 *
 * Zonder dit erfde elk vervolgdeel de maat van het gat waarop het eerste deel
 * werd afgesneden.
 *
 * ============================================================================
 * DE VASTE PRIJS VAN EEN DEEL MAG MAAR ÉÉN KEER IN HET SAMENGEVOEGDE BLOK
 * ----------------------------------------------------------------------------
 * GEMETEN DEFECT, en het was een STIL defect: `hoogte` was de SOM van de
 * deelhoogtes. Elk deel draagt zijn eigen vaste prijs — een modulekop en, bij
 * een tabel, een koprij — en die prijs is terecht zolang de delen op
 * VERSCHILLENDE bladen staan. Hier worden ze juist weer ÉÉN blok, dus betaalt
 * het samengevoegde blok die prijs één keer en niet k keer.
 *
 * DE MEETWAARDE, op de kansentabel van voorbeeld 07 (Vijzelstraat 68): een
 * tabel van 9 rijen die de browser op 201,7 mm meet, met 26,6 mm vast en
 * 18,6 mm voet. Gesplitst op een gat van 60 mm levert zij 8 delen die samen
 * 387,9 mm meten — 186,2 mm die niemand ooit afdrukt. De vuller zette dat
 * samengevoegde restblok als één plaatsing van 390 mm op blad 4 van een
 * document waarvan §30 zegt dat het te lang is; `pdftotext` mat op datzelfde
 * blad 191 mm. Dat blad was dus voor driekwart vrij en bleef dicht, omdat de
 * vuller dacht dat het vol was.
 *
 * `vast` komt daarom uit `splitsBlok()` mee: Σhoogte − (k−1)·vast is precies
 * `vast + Σitems + voet`, en dat is het blok zoals het straks wordt afgedrukt.
 * Is `vast` niet bekend — de splitsing viel terug op de tekenschatting — dan
 * blijft de som staan. Dan is er niets gemeten, en een gemeten correctie op
 * een ongemeten getal is een verzinsel.
 *
 * DE ITEMHOOGTES REIZEN MEE, om dezelfde reden als bij `stukken` hieronder: een
 * samengevoegd restblok kan verderop ALSNOG in een gat moeten breken, en zonder
 * `items` valt die tweede splitsing terug op `(hoogteVan(blok) - 12) / n` —
 * dezelfde ruwe schatting die eerder de rekenreeks van Westblaak 100 op vier
 * stappen afkapte en 97,5 mm liet liggen.
 * ========================================================================== */
function voegDelenSamen(delen, origineel) {
  if (!delen.length) return null;
  if (delen.length === 1) return delen[0];
  const veld = LIJSTBLOKKEN[origineel.soort];
  const items = delen.flatMap((d) => d.blok[veld] || []);
  const som = delen.reduce((n, d) => n + d.hoogte, 0);
  const vast = delen[0]?.vast;
  const hoogte = typeof vast === 'number' && Number.isFinite(vast)
    ? som - (delen.length - 1) * vast
    : som;
  const laatste = delen[delen.length - 1];
  /* DRIETALLIG: `null` is NIET GEMETEN. Ontbreekt bij één deel de gemeten
     itemreeks, dan is de reeks van het geheel niet gemeten — en niet half. */
  const itemHoogtes = delen.every((d) => Array.isArray(d.items))
    ? delen.flatMap((d) => d.items)
    : null;
  return {
    blok: {
      ...origineel,
      kop: delen[0].blok.kop,
      [veld]: items,
      /* De voet hoort bij het LAATSTE deel; die staat daar al. */
      voet: laatste.blok.voet,
    },
    hoogte,
    items: itemHoogtes,
    voetH: laatste.voetH,
    vast,
  };
}

/**
 * Breekt een blok dat hoger is dan één blad op in opeenvolgende blokken.
 *
 * Blokken waren tot hier ONDEELBAAR. Voor een voorbehoud is dat redelijk —
 * dat is één alinea. Voor een lijst niet: de module met de twaalf oplossingen
 * draagt een tabel van twaalf rijen (486 mm gemeten) en een stappenlijst van
 * 264 mm, en allebei zijn ze hoger dan het blad van 245 mm waarop ze moesten
 * passen. Zo'n blok kon nergens heen; het werd neergelegd op een blad dat het
 * niet kon dragen, en de PDF kreeg een pagina zonder voetregel.
 *
 * Elk deel houdt de KOP, met '(vervolg)' erbij, en bij een tabel ook de
 * KOLOMMEN — een vervolgtabel zonder koprij laat de lezer raden wat de tweede
 * kolom betekent. De VOET gaat alleen naar het LAATSTE deel: hij legt het
 * geheel uit en hoort niet onder elk stuk.
 *
 * `gemetenItems` zijn de door de browser gemeten itemhoogtes. Ontbreken die,
 * dan verdeelt de schatting de gemeten blokhoogte naar rato — maar dan splitst
 * de vuller met een ANDERE maat dan waarmee hij pakt, en precies daarop liepen
 * drie van de veertien voorbeeldrapportages één pagina over.
 *
 * ELK DEEL DRAAGT ZIJN EIGEN MAATSTAVEN MEE — `items` (de gemeten itemhoogtes
 * van dít deel, `null` als er niets is gemeten), `voetH` en `vast`. Dat is geen
 * opsmuk: een deel kan verderop ALSNOG moeten breken en wordt dan opnieuw aan
 * deze functie aangeboden. Zonder die drie velden begint zij dan van voren af
 * aan met de ruwe tekenschatting, en `voegDelenSamen()` kan de vaste prijs die
 * zij k keer heeft gerekend niet meer terugdraaien. Zie de toelichting daar.
 */
export function splitsBlok(blok, gemetenH, ruimteMm, gemetenItems = null, gemetenVoet = 0) {
  const veld = LIJSTBLOKKEN[blok.soort];
  /* EEN ONGESPLITST BLOK HOUDT ZIJN MAATSTAVEN. `vast` is hier NIET GEMETEN —
     er is niets gesplitst, dus er is geen vaste prijs vastgesteld. */
  const heel = (vast = null) => [{
    blok, hoogte: gemetenH, items: gemetenItems ?? null, voetH: gemetenVoet, vast,
  }];
  if (!veld) return heel();
  const items = blok[veld] || [];
  if (items.length < 2) return heel();

  /* EEN GESPLITSTE TABEL IS NIET DEZELFDE TABEL.
     De rijhoogtes zijn gemeten aan de VOLLEDIGE tabel. Knip je hem in
     stukken, dan krijgt elk stuk zijn eigen kolombreedtes — een tabel waarin
     de langste cel wegvalt, wordt smaller in die kolom en hoger in een
     andere. De gemeten rijhoogte klopt dan niet meer voor het deel.

     Gemeten gevolg: de bijlage telde 19 bladen en de PDF werd er 20, met een
     pagina waarop alleen een tabelkop stond. Het verschil was telkens klein;
     daarom geen herontwerp maar een marge. Vijf procent is ruim genoeg voor
     de kolomverschuiving die wij hebben gezien, en kost hooguit één rij per
     blad.

     `break-inside: avoid` op de tabel maakt dit noodzakelijk: de browser
     breekt een tabel niet zelf, dus een deel dat niet past, schuift in zijn
     geheel door en laat het blad half leeg achter. */
  const MARGE = blok.soort === 'tabel' ? 0.95 : 1;
  const ruimte = ruimteMm * MARGE;

  /* De voetnoot komt alleen onder het LAATSTE deel. Haar hoogte wordt dus
     niet op elk deel gereserveerd maar één keer, aan het eind. */
  const voet = blok.voet ? (Number(gemetenVoet) || 0) : 0;

  let vast;
  let itemH;
  const isGemeten = Array.isArray(gemetenItems) && gemetenItems.length === items.length
    && gemetenItems.every((h) => typeof h === 'number' && h > 0);
  if (isGemeten) {
    itemH = gemetenItems.slice();
    /* Wat er BOVEN de items staat — kop en koprij — is het verschil tussen de
       gemeten blokhoogte, de som van de items en de voetnoot. */
    vast = Math.max(0, gemetenH - itemH.reduce((n, h) => n + h, 0) - voet);
  } else {
    const geschat = hoogteVan(blok) || 1;
    const factor = gemetenH / geschat;
    const perItem = blok.soort === 'tabel'
      ? items.map((r) => tabelRijHoogte(r))
      : items.map(() => (hoogteVan(blok) - 12) / items.length);
    const somItems = perItem.reduce((n, h) => n + h, 0);
    itemH = perItem.map((h) => h * factor);
    vast = Math.max(0, (geschat - somItems) * factor);
  }

  /* Past er na de vaste delen geen enkel item meer, dan is splitsen zinloos:
     dan is niet het blok te lang maar het blad te klein, en dat is een
     ontwerpfout die een splitser niet moet verbergen. */
  if (vast + (itemH[0] || 0) > ruimte) return heel(vast);

  const delen = [];
  let groep = [];
  /* DE GEMETEN HOOGTES LOPEN MEE MET DE ITEMS, index voor index. Zonder deze
     tweede lijst is van een DEEL niet te zeggen welke gemeten hoogtes erbij
     horen, en dan erft een tweede splitsing van dat deel de ruwe schatting. */
  let groepH = [];
  let hoogte = vast;
  for (let i = 0; i < items.length; i += 1) {
    /* Bij het LAATSTE item moet de voetnoot er ook nog bij. Past dat niet,
       dan breekt de lijst dáár, zodat de voetnoot onder haar eigen deel
       staat in plaats van over de bladrand te hangen. */
    const nodig = itemH[i] + (i === items.length - 1 ? voet : 0);
    if (groep.length && hoogte + nodig > ruimte) {
      delen.push({ items: groep, hoogtes: groepH, hoogte });
      groep = []; groepH = []; hoogte = vast;
    }
    groep.push(items[i]);
    groepH.push(itemH[i]);
    hoogte += nodig;
  }
  if (groep.length) delen.push({ items: groep, hoogtes: groepH, hoogte });

  /* DE STAART MAG NIET TE KORT ZIJN. Bij een berekening zou de uitkomst
     anders alleen op een blad kunnen belanden. Is dat zo, dan schuift er een
     item uit het voorlaatste deel mee naar achteren — en kan het voorlaatste
     deel daardoor leeg raken, dan vervalt het helemaal. */
  const minimum = MINIMUM_STAART[blok.soort] || 0;
  if (minimum > 1 && delen.length > 1) {
    const staart = delen[delen.length - 1];
    const ervoor = delen[delen.length - 2];
    while (staart.items.length < minimum && ervoor.items.length > 1) {
      const verplaatst = ervoor.items.pop();
      staart.items.unshift(verplaatst);
      /* DE HOOGTE VERHUIST MET HET ITEM, uit `hoogtes` en niet via
         `items.indexOf()`. Die opzoeking ging op REFERENTIE en gaf −1 zodra
         een lijst twee identieke items draagt — dan verschoof er een item
         zonder dat er een millimeter meeging. */
      const h = ervoor.hoogtes.pop() || 0;
      staart.hoogtes.unshift(h);
      ervoor.hoogte -= h;
      staart.hoogte += h;
    }
  }

  return delen.map((d, i) => ({
    blok: {
      ...blok,
      kop: blok.kop ? (i === 0 ? blok.kop : `${blok.kop} (vervolg)`) : undefined,
      [veld]: d.items,
      voet: i === delen.length - 1 ? blok.voet : undefined,
    },
    hoogte: d.hoogte,
    /* DRIETALLIG: zonder browsermeting zijn deze hoogtes een SCHATTING, en die
       mag niet als meting terugkomen bij een tweede splitsing. */
    items: isGemeten ? d.hoogtes.slice() : null,
    voetH: gemetenVoet,
    vast,
  }));
}

export function hoogteVanModule(m) {
  const KOP = 12; // de h2 met zijn blauwe onderlijn
  if (m.status === MODULESTATUS.LEEG) {
    return KOP + 14 + Math.ceil(String(m.waarom || '').length / 92) * 4.6;
  }
  return KOP + (m.blokken || []).reduce((n, b) => n + hoogteVan(b), 0);
}

/**
 * Verdeelt de modules over bladen zonder een module te splitsen.
 *
 * `gemeten` is de uitkomst van `meetSectiehoogtes()`: sleutel → hoogte in mm,
 * door de browser gemeten. Die gaat altijd vóór de schatting. De schatting
 * blijft bestaan als terugval voor een omgeving zonder browser, maar is
 * aantoonbaar te optimistisch — vandaar de extra veiligheidsmarge daar.
 *
 * `voorschot` is de ruimte die op het eerste blad al bezet is (de inleiding en
 * eventueel de testmarkering).
 */
export function bladenVoor(modules, voorschot = 0, gemeten = null, opties = {}) {
  const SCHATMARGE = 1.6; // gemeten afwijking van de tekenschatting, zie hierboven
  /* HET BLADBUDGET, VAN BUITEN NA TE METEN. Zie `RESERVE_MM` hierboven: de
     reserve is gekozen op het punt waar de PDF-bladpoort groen blijft, en die
     keuze is alleen te herhalen als de reeks opnieuw gelopen kan worden. Geen
     productieroute geeft deze optie mee, dus het document rekent altijd met
     `BUDGET_MM`. Hetzelfde patroon en dezelfde grond als `gatDrempelMm`. */
  const BUDGET = Number.isFinite(Number(opties.bladBudgetMm))
    && Number(opties.bladBudgetMm) > 0
    ? Number(opties.bladBudgetMm)
    : BUDGET_MM;
  /* ==========================================================================
     DE SNIPPERDREMPEL — EN "DIE DREMPEL IS GEEN KNOP" IS WEERLEGD
     --------------------------------------------------------------------------
     Vanaf welk gat het de moeite waard is een module te breken in plaats van
     een nieuw blad te beginnen. De waarde stond op 70 mm, met als grond
     "ongeveer een kwart blad: genoeg voor een kop met een tabel van vijf regels
     of een voorbehoud".

     WAT HET DOSSIER HIEROVER ZEI, EN WAAROM DAT NIET MEER GELDT. De
     RPT-02-grond schreef: *"EN DIE DREMPEL IS GEEN KNOP: gemeten over de hele
     reeks 70, 60, 55, 50, 45, 40, 35, 30, 20, 10 en 0 mm blijft de set op 205
     of 206 bladen staan."* Die meting is gedaan op de inhoud van VÓÓR de
     §8-ronde. Op de inhoud van NA die ronde is zij opnieuw gedaan, 5 december
     2026, met `bladplanVoor()` over de twintig momentopnamen:

       70 · 65 · 60 · 55 mm    187 bladen   7 van 17 binnen hun band
       50 · 45 mm              186 bladen   8 van 17
       40 · 35 mm              187 bladen   7 van 17
       30 · 20 · 10 · 0 mm     188 bladen   7 van 17

     De drempel IS dus een knop, en haar optimum ligt op 50 tot 45 mm. Hij is op
     50 gezet: de minst ingrijpende van de twee waarden die het optimum halen.

     EN HET LEVERT GEEN SNIPPER OP, wat de oude grond juist vreesde. Precies één
     document verandert van bladaantal — de industriële rapportage
     Westervoortsedijk 73 — en zijn bladindeling wordt DICHTER in plaats van
     losser. Gemeten bezetting per blad van 239 mm:

       drempel 70   223 220 211 185 199 164 180 230 231 190   (10 bladen)
       drempel 50   223 220 211 236 219 193 227 220 213       ( 9 bladen)

     Het dunste blad gaat van 164 naar 193 mm en het meeste wit op één blad van
     75 naar 46 mm. Geen enkel document wordt langer. De drempel staat op de
     RUIMTE NA DE MODULEKOP (zie `ruimteNaKop` hieronder), dus 50 mm is 50 mm
     INHOUD en niet bruto ruimte.

     DE POORT STAAT IN test/bladvuller-drempel.test.mjs: die meet de EIGENSCHAP
     — geen bladindeling met een blad onder de ondergrens, en geen document dat
     langer wordt — en niet het getal 50. Zo houdt een volgende ronde de vrijheid
     om de drempel te verzetten zodra de inhoud weer verandert.

     EN ZIJ IS VAN BUITEN TE METEN, via `opties.gatDrempelMm`. Dat is geen
     instelling voor productie: `bladplanVoor()` en `renderHtml()` geven haar
     niet mee, dus het document rekent altijd met de waarde hierboven. Zij
     bestaat zodat de reeks hierboven NAGEMETEN kan worden zonder een kopie van
     dit bestand te maken — wat de vorige ronde wel moest doen, en dan meet je
     een kopie en niet de vuller.
     ====================================================================== */
  const GAT_DREMPEL_MM = Number.isFinite(Number(opties.gatDrempelMm))
    && Number(opties.gatDrempelMm) >= 0
    ? Number(opties.gatDrempelMm)
    : 50;
  const hoogte = (m) => {
    const g = gemeten?.[m.sleutel];
    return typeof g === 'number' ? g : hoogteVanModule(m) * SCHATMARGE;
  };
  /* De gemeten hoogte van één blok. De kop van de module zit in de
     modulehoogte en niet in een blok, dus die wordt er apart bij geteld. */
  /* DE MODULEKOP, GEMETEN IN PLAATS VAN GESCHAT.
     Hier stond een vaste 12 mm. De werkelijke kop is een h2 met een blauwe
     onderlijn, marge boven en onder, en die is groter — hoeveel groter hangt
     af van de lengte van de modulenaam. Gemeten gevolg: de bladvuller zette
     een modulekop plus een tabelkop onderaan een blad waar de eerste rij
     niet meer bij kon, en de browser duwde de rijen naar de volgende pagina.
     Het blad kreeg geen voetregel.

     De meting levert hem gratis: de hoogte van de hele module min de som van
     haar blokken IS de kop. Zonder meting valt hij terug op 12 mm, en dan is
     de oude situatie hersteld — dat is beter dan een verzonnen getal. */
  const KOPHOOGTE = 12;
  const kopHoogte = (m) => {
    const totaal = gemeten?.[m.sleutel];
    if (typeof totaal !== 'number') return KOPHOOGTE;
    const som = (m.blokken || []).reduce((n, _, i) => {
      const g = gemeten?.[`${m.sleutel}#${i}`];
      return n + (typeof g === 'number' ? g : 0);
    }, 0);
    const kop = totaal - som;
    /* Een negatieve of absurde uitkomst betekent dat de meting niet bij deze
       moduleopbouw hoort; dan is de constante veiliger. */
    return kop > 0 && kop < 60 ? kop : KOPHOOGTE;
  };
  /* `getBoundingClientRect().height` telt de MARGES tussen de blokken niet
     mee. Gemeten op de dakmodule: vijf blokken van samen 287,8 mm tegen een
     modulehoogte van 321,1 mm — ruim 4 mm marge per blok. In plaats van die
     marge te schatten, schalen wij de blokken zó dat ze optellen tot de
     gemeten modulehoogte. Dat gebruikt beide metingen en corrigeert zichzelf
     wanneer de stijl verandert. */
  const schaalVoor = (m) => {
    const totaal = gemeten?.[m.sleutel];
    if (typeof totaal !== 'number') return 1;
    const som = (m.blokken || []).reduce((n, _, i) => {
      const g = gemeten?.[`${m.sleutel}#${i}`];
      return n + (typeof g === 'number' ? g : 0);
    }, 0);
    if (som <= 0) return 1;
    return Math.max(1, (totaal - KOPHOOGTE) / som);
  };
  const blokHoogte = (m, i, schaal = 1) => {
    const g = gemeten?.[`${m.sleutel}#${i}`];
    return typeof g === 'number' ? g * schaal : hoogteVan(m.blokken[i]) * SCHATMARGE;
  };

  /* De gemeten hoogte van elk item van een lijstblok, in volgorde. `null` als
     de meting ze niet draagt — dan valt `splitsBlok` terug op de schatting. */
  const itemHoogtes = (m, i, schaal = 1) => {
    const blok = m.blokken[i];
    const veld = LIJSTBLOKKEN[blok?.soort];
    const n = veld ? (blok[veld] || []).length : 0;
    if (!gemeten || !n) return null;
    const uit = [];
    for (let j = 0; j < n; j += 1) {
      const h = gemeten[`${m.sleutel}#${i}@${j}`];
      if (typeof h !== 'number') return null;
      uit.push(h * schaal);
    }
    return uit;
  };

  const bladen = [];
  let huidig = [];
  let gebruikt = voorschot;
  const nieuwBlad = () => { if (huidig.length) bladen.push(huidig); huidig = []; gebruikt = 0; };

  /* IS DIT BLAD AL BEZET? Dat is niet hetzelfde als "staat er al een module
     op".
                                                                     ·
     GEMETEN DEFECT, en het was een STIL defect. Het eerste blad draagt twee
     dingen die geen module zijn: de synthetische-voorbeeldbanner (26 mm) en de
     leadalinea (24 mm). `voorschot` reserveert die 50 mm correct in
     `gebruikt` — en de regel hieronder gooide hem meteen weg, want zij las
     `!huidig.length` als "het blad is leeg". Dat is het niet: er staat 50 mm
     op.
                                                                     ·
     GEVOLG, gemeten op voorbeeld 05 (Utrechtseweg 310). De samenvatting meet
     223 mm, het budget is 239 en het voorschot 50. Zij werd toch op blad 1
     gezet: 50 + 223 = 273 mm op een blad dat 257 mm hoog is. De browser mat
     het blad op 310,1 mm terwijl alle andere bladen op 296 mm staan, de PDF
     kreeg een pagina ZONDER voetregel, en de bladnummering klopte niet meer.
     De PDF-poort ving het — zes van de veertien voorbeelden — maar pas nadat
     het document al was gemaakt.
                                                                     ·
     WAAROM HET ZO LANG ONZICHTBAAR BLEEF. Zolang de samenvatting onder de
     189 mm bleef (239 − 50), viel de fout niet op: het blad liep dan niet
     over, en de 18 mm speling van BUDGET_MM dekte de rest. De marge was dus
     geen marge maar een toevalligheid. Pas toen er een kerncijfer bij kwam,
     kwam de 273 boven de 257 uit.
                                                                     ·
     `nieuwBlad()` kon dit niet opvangen: met een lege `huidig` duwt hij geen
     blad weg en zet hij `gebruikt` op 0 — waarmee het voorschot een tweede
     keer verdween. */
  const bezet = () => huidig.length > 0 || gebruikt > 0;

  /* ==========================================================================
     EN ER STAAT GEEN VOORUITBLIK IN DEZE LUS — GEMETEN EN NIET BESLOTEN
     --------------------------------------------------------------------------
     RPT-02 noemt als tweede hefboom een begrensde vooruitblik: haal een later,
     kleiner, zelfstandig blok naar voren om een gat te vullen. Die is gebouwd
     en nagemeten op 6 december 2026, met de enige wissel die §8 zonder
     redactionele schade toestaat — één stap, alleen tussen twee buren uit de
     staart die de renderer zelf maakt (contact, adrestoewijzing,
     verantwoording, slotsectie), alleen HEEL in het gat, alleen op een bezet
     blad.

     DE UITKOMST OVER DE TWINTIG MOMENTOPNAMEN: 183 bladen en 12 van de 17
     documenten binnen hun band — met en zonder de vooruitblik precies
     hetzelfde, document voor document. Geen enkel bladaantal en geen enkel
     bandoordeel veranderde.

     WAAROM HIJ NIETS WON, op de gebiedsrapportage Arnhem nagerekend. Hij DEED
     wat hij moest doen: `_grenzen` (79 mm) kwam vóór de splitsing van
     `_bronnen` (329 mm) en vulde het gat van 182 mm dat `_contact` overliet.
     Maar `_bronnen` brak daardoor in DRIE delen in plaats van twee, en elk
     deel betaalt een modulekop plus een koprij: de splitsprijs ging van 37
     naar 71 mm en de winst van 79 mm wit ging er volledig aan op. Het
     document bleef 9 bladen.

     DE REKENSOM DIE HET UITSLUIT, en zij geldt voor de drie documenten die nog
     boven hun band staan. Arnhem: de romp is 1.284 mm en past bij een budget
     van 247 mm niet in 5 bladen (1.235), dus zij vraagt er 6. De staart is 473
     mm en heeft dan 2 bladen à 247 = 494 mm, dus mag de splitsing van
     `_bronnen` hoogstens 21 mm kosten — en één splitsing van die tabel kost
     een modulekop van 13 plus een koprij van 23, samen 36. Acht bladen zijn
     voor dit document bij dit budget dus niet door BETER TE PAKKEN te halen,
     door geen enkele pakking.

     DAAROM STAAT HIJ ER NIET. Een hefboom die over de hele set nul bladen wint
     is risico zonder opbrengst, en dit bestand kiest op gemeten winst — zie de
     snipperdrempel hierboven, die om dezelfde reden WEL is verzet.
     ====================================================================== */
  for (const m of modules) {
    const h = hoogte(m);

    /* Past de module HIER nog helemaal? Dan blijft zij bij elkaar.
       `gebruikt` is nul op een werkelijk leeg blad, dus deze ene test dekt
       beide gevallen — en het voorschot telt nu altijd mee. */
    if (h <= BUDGET && gebruikt + h <= BUDGET) {
      huidig.push({ module: m, blokken: null, hoogteMm: h });
      gebruikt += h;
      continue;
    }

    /* PAST NIET MEER OP DIT BLAD, maar wel op een leeg blad.
       Hier begon de vuller altijd een nieuw blad. Het argument daarvoor is
       goed — een module die over twee bladen hangt leest slechter dan een
       halflege pagina — maar het werd ZONDER UITZONDERING toegepast, en dat
       kostte meer dan het opleverde.

       GEMETEN op de kantoorpandrapportage: elf bladen met 606 mm wit, ruim
       twee lege pagina's. Blad 2 was voor 61 % leeg, blad 4 voor 53 %, blad
       11 voor 58 %. Een lezer die drie keer een halve pagina wit tegenkomt,
       leest niet 'hier is zorgvuldig afgebroken' maar 'hier is iets
       misgegaan'.

       De uitzondering: laat de module alsnog breken wanneer het GAT groot is
       én er werkelijk een blok in past. Een gat van twintig millimeter
       opvullen met een halve kop is geen winst; een gat van honderd
       millimeter openlaten is dat evenmin. */
    const gat = BUDGET - gebruikt;
    const blokkenVanM = m.blokken || [];
    const eersteBlok = blokkenVanM.length ? blokHoogte(m, 0, schaalVoor(m)) : Infinity;
    /* ========================================================================
       DE DREMPEL STOND OP HET GAT EN HOORT OP DE INHOUD DIE ER LANDT
       ------------------------------------------------------------------------
       `gat >= GAT_DREMPEL_MM` meet de ruimte VÓÓR de modulekop. Wat er aan
       INHOUD op dit blad terechtkomt, is het gat min die kop — en de kop is
       gemeten 13 mm. De drempel van 70 mm ("ongeveer een kwart blad, genoeg
       voor een kop met een tabel van vijf regels") is een uitspraak over
       inhoud, niet over bruto ruimte; op een gat van 70 landt met de oude maat
       57 mm inhoud en dat is de snipper die de drempel moest voorkomen.

       `ruimteNaKop` is daarom de ene maat, en hij is dezelfde maat die de lus
       hieronder gebruikt (`BUDGET - gebruikt - deelH`, met `deelH` beginnend
       op de kophoogte). Daarmee kunnen de twee niet meer uiteenlopen.
       ====================================================================== */
    const ruimteNaKop = gat - kopHoogte(m);
    /* ========================================================================
       EEN EERSTE BLOK DAT ZELF KAN BREKEN, HOEFDE NIET HEEL TE PASSEN
       ------------------------------------------------------------------------
       `kopHoogte(m) + eersteBlok <= gat` eist dat het HELE eerste blok in het
       gat past. Een module die opent met een tabel van tien rijen past dus
       nooit in een gat, hoe groot dat gat ook is — terwijl juist een tabel op
       een rijgrens te breken is en `splitsBlok()` dat al kan. Dit is de
       bladvuller die de grond van RPT-02 noemt: "hij schuift een module die
       drie millimeter over het bladbudget gaat in zijn geheel door."

       EN `>= 1` IN PLAATS VAN `>= 2` BLOKKEN. Een module van één splitsbaar
       blok kon helemaal niet in een gat breken: zij viel door naar de tak
       hieronder, die haar ongebroken op een nieuw blad zet. Dat is dezelfde
       fout bij een module die maar één blok heeft. `_grenzen` is zo'n sectie:
       één stappenblok van drie genummerde stappen, gemeten 79 mm.

       `bezet()` EN NIET `huidig.length`: een blad met alleen het voorschot
       erop is ook bezet, en juist daar moet de module kunnen breken. Zonder
       dat valt de eerste module van het eerste blad door naar de tak
       hieronder, die hem ongebroken neerzet — en dan loopt het blad over.

       ------------------------------------------------------------------------
       EN "DIT MAAKT GEEN SNIPPERS" WAS NIET WAAR — GEMETEN EN GEREPAREERD
       ------------------------------------------------------------------------
       Hier stond: *"`ruimteNaKop >= GAT_DREMPEL_MM` staat er nog, dus er landt
       altijd minstens een kwart blad INHOUD op dit blad."* Die gevolgtrekking
       klopt niet. `ruimteNaKop` is de BESCHIKBARE ruimte; wat er LANDT wordt
       begrensd door de itemkorrel van het blok en door de 5 %-marge die
       `splitsBlok()` op een tabel houdt. Een tabel met rijen van 16,7 mm legt
       in een ruimte van 34 mm precies één rij neer, en dan draagt het deel 17
       mm inhoud bij een drempel van 30.

       GEMETEN op de opstelling van test/bladvuller-drempel.test.mjs, drempel
       30 mm: `b` brak in een gat met 17 mm inhoud en `c` met 21 mm, en het
       document bleef even lang — 3 bladen bij elke drempel. De breking leverde
       dus niets op en maakte precies de snipper die de drempel moet weren.

       DE DREMPEL VRAAGT NU WAT ER WERKELIJK LANDT. `splitsBlok()` wordt
       vooraf gevraagd hoe hoog het eerste deel wordt, en dat deel moet de
       drempel halen. Dat is dezelfde functie en dezelfde maat die de lus
       hieronder gebruikt, dus de twee kunnen niet uiteenlopen. Is het eerste
       blok klein genoeg om HEEL in het gat te passen, dan is er niets te
       splitsen en blijft die tak zoals zij was. */
    const eersteDeelHoogte = () => {
      if (!splitsbaar(blokkenVanM[0])) return 0;
      const schaalM = schaalVoor(m);
      const delen = splitsBlok(
        blokkenVanM[0], eersteBlok, ruimteNaKop,
        itemHoogtes(m, 0, schaalM),
        (gemeten?.[`${m.sleutel}#0@voet`] || 0) * schaalM,
      );
      /* Eén deel terug betekent: er paste na de vaste delen geen enkel item.
         Dan is er niets om in dit gat te leggen. */
      return delen.length > 1 ? delen[0].hoogte : 0;
    };
    const loontBreken = bezet()
      && blokkenVanM.length >= 1
      && ruimteNaKop >= GAT_DREMPEL_MM
      && (eersteBlok <= ruimteNaKop || eersteDeelHoogte() >= GAT_DREMPEL_MM);

    /* EEN NIEUW BLAD BEGINNEN MAG ALLEEN ALS DAT WERKELIJK IETS OPLEVERT.
       Staat er een module op dit blad, dan schuift zij naar het volgende en is
       er ruimte. Staat er alleen het VOORSCHOT op, dan verandert een nieuw
       blad niets — het voorschot hoort bij dit blad en gaat niet mee — en dan
       moet de module breken. Doet zij dat niet (één blok, of de kop plus het
       eerste blok past niet in het gat), dan is overlopen onvermijdelijk en
       meldt de PDF-poort het; dat is beter dan het hier stil te laten
       gebeuren. */
    if (h <= BUDGET && !loontBreken && (huidig.length > 0 || gebruikt === 0)) {
      nieuwBlad();
      huidig.push({ module: m, blokken: null, hoogteMm: h });
      gebruikt += h;
      continue;
    }

    /* Vanaf hier wordt de module GESPLITST, op een blokgrens. Tot hier
       mocht dat niet, en dus liep hij over: de dakmodule groeide naar 321 mm
       op een blad van 245 mm, en de PDF kreeg een pagina zonder voetregel
       terwijl de bladnummering één lager bleef staan. De PDF-poort ving dat —
       maar een poort die altijd rood staat, is geen oplossing. */
    const schaal = schaalVoor(m);

    /* Eerst de blokken die zelf niet op een blad passen opbreken. Zonder deze
       stap loopt de lus hieronder dood: hij kan een blad sluiten, maar een
       blok dat ook op een LEEG blad niet past heeft daar niets aan. */
    const ruimte = BUDGET - kopHoogte(m);
    const stukken = [];
    for (let i = 0; i < (m.blokken || []).length; i += 1) {
      const blok = m.blokken[i];
      const bh = blokHoogte(m, i, schaal);
      const voetH = (gemeten?.[`${m.sleutel}#${i}@voet`] || 0) * schaal;
      if (bh <= ruimte || !splitsbaar(blok)) {
        /* DE METING REIST MEE. Een blok dat op een heel blad past, wordt hier
           niet gesplitst — maar verderop kan het alsnog in een GAT moeten
           breken, en die tak riep `splitsBlok` aan zonder gemeten
           itemhoogtes. Hij viel dan terug op de ruwe schatting
           `(hoogteVan(blok) - 12) / items.length`.

           GEMETEN op Westblaak 100: de rekenreeks van zes stappen werd op
           vier stappen afgekapt en er bleef 97,5 mm onbenut op blad 3 —
           bijna een derde blad, op een document waarvan de directie zegt dat
           het te lang is. De meting lag al klaar; zij werd alleen niet
           doorgegeven. */
        stukken.push({ blok, hoogte: bh, items: itemHoogtes(m, i, schaal), voetH });
        continue;
      }
      stukken.push(...splitsBlok(blok, bh, ruimte, itemHoogtes(m, i, schaal), voetH));
    }

    let deel = [];
    let deelH = kopHoogte(m);
    let eerste = true;
    /* Een WERKLIJST en geen vaste lus: een blok dat niet meer past kan
       onderweg alsnog in tweeën gaan, en de rest komt dan terug op de lijst. */
    for (let i = 0; i < stukken.length; i += 1) {
      const bh = stukken[i].hoogte;
      if (gebruikt + deelH + bh > BUDGET) {
        /* HET GAT DAT OVERBLIJFT. Een stappenlijst van 205 mm paste niet meer
           op een blad waar nog 198 mm vrij was, en ging dus in zijn geheel
           naar het volgende blad. Resultaat: een blad met één kader van 35 mm
           erop en de rest wit. Dat is dezelfde fout als bij hele modules, één
           niveau lager, en hij hoort hetzelfde te worden opgelost: is het gat
           groot genoeg en is het blok een lijst, dan breekt het blok hier. */
        const ruimteNu = BUDGET - gebruikt - deelH;
        if (ruimteNu >= GAT_DREMPEL_MM && splitsbaar(stukken[i].blok)) {
          const delen = splitsBlok(
            stukken[i].blok, bh, ruimteNu, stukken[i].items || null, stukken[i].voetH || 0,
          );
          /* Alleen doorgaan als het breken werkelijk iets oplevert; levert
             `splitsBlok` één deel terug, dan paste er geen enkel item in. */
          if (delen.length > 1) {
            /* ALLEEN HET EERSTE DEEL IS VOOR DIT GAT. GEMETEN FOUT: hier
               werden ALLE delen tegen `ruimteNu` berekend en teruggezet. Elk
               volgend deel kreeg daarmee de maat van het kleine gat, ook als
               het op een leeg blad terechtkwam. Gevolg in de rapportage: de
               tabel met landelijke kaders viel uiteen in vier tabellen van
               één rij, elk met een eigen koprij en '(vervolg)', en drie
               bladen die voor tweederde leeg bleven.

               De REST gaat terug als één blok. Hij wordt in een volgende
               ronde opnieuw beoordeeld, dan tegen de volle bladhoogte. */
            const [eerste, ...rest] = delen;
            const restBlok = voegDelenSamen(rest, stukken[i].blok);
            stukken.splice(i, 1, eerste, restBlok);
            i -= 1;
            continue;
          }
        }
        if (deel.length) {
          huidig.push({ module: m, blokken: deel, vervolg: !eerste, hoogteMm: deelH });
          eerste = false;
          deel = [];
        }
        if (huidig.length) nieuwBlad();
        deelH = kopHoogte(m);
      }
      deel.push(stukken[i].blok);
      deelH += bh;
    }
    if (deel.length) {
      if (huidig.length && gebruikt + deelH > BUDGET) nieuwBlad();
      huidig.push({ module: m, blokken: deel, vervolg: !eerste, hoogteMm: deelH });
      gebruikt += deelH;
    }
  }
  if (huidig.length) bladen.push(huidig);
  return bladen;
}

/**
 * Pas 1 — het vlakke meetdocument. Alle secties onder elkaar op exact de
 * printbreedte, zonder paginabreuken, elk met een `data-sectie` zodat de
 * browser ze kan aanwijzen. De stijl is identiek aan pas 2; alleen de
 * bladcontainer is vervangen door één doorlopende kolom met dezelfde
 * binnenbreedte.
 */
export function meetHtml(rapport, opties = {}) {
  /* DE BIJLAGE MOET APART GEMETEN WORDEN. Haar secties dragen een eigen
     sleutel (`<module>-bijlage`), en die komt in de meting van het
     kernrapport niet voor. Zonder deze parameter viel de bladvuller voor de
     bijlage terug op de schatting; gemeten gevolg: de opmaak telde 5 bladen
     en de PDF werd er 7. */
  const secties = sectiesVoor(rapport, opties);
  /* DEZELFDE REGISTERHOUDER ALS IN DE RENDERPAS. Een klantregel die in de
     meetpas zou wegvallen, wordt in de renderpas niet gemeten en valt dan terug
     op de schatting — en dat is precies het blok waar een getal in staat. */
  const haalRegister = maakRegisterhouder(opties.register ?? null);
  return `<!doctype html><html lang="nl"><head><meta charset="utf-8"><title>meting</title>
<style>${stijl(fontRegels())}
/* de bladcontainer wordt één doorlopende kolom met dezelfde binnenbreedte */
.blad{min-height:0;padding:0 16mm;margin:0;break-after:auto;page-break-after:auto}
/* DE MEETWIKKEL MOET DE MARGES VAN ZIJN BLOK INSLUITEN.
   getBoundingClientRect telt geen marge mee, en een wikkel zonder padding,
   rand of eigen opmaakcontext laat de ondermarge van zijn kind eruit lopen
   (margin collapsing). Gemeten gevolg: de subsidiemodule draagt veertien
   voorbehoudblokken onder elkaar, elk met 4 mm ondermarge. De browser mat ze
   op 13,19 mm, de bladvuller rekende met 13,19 mm, en de pagina werd tientallen
   millimeters hoger dan begroot -- een blad liep over en kreeg geen voetregel.

   display:flow-root maakt van elke wikkel een eigen opmaakcontext. De marge
   blijft binnen en wordt dus meegemeten. Dit staat ALLEEN in het
   meetdocument; aan het echte document verandert niets. */
/* NIET OP EEN li OF EEN tr. 'display:flow-root' maakt van een element een
   blok met een eigen opmaakcontext — precies wat een WIKKEL nodig heeft, en
   precies wat een lijstitem of een tabelrij kapotmaakt.

   GEMETEN: '.reken li' is 'display:grid' met drie kolommen (nummer, tekst,
   getal). Met flow-root erbovenop stapelden die drie onder elkaar en mat de
   browser 15,9 tot 25,7 mm per rekenstap in plaats van ongeveer 8. De
   bladvuller zette daarop vier van de zes stappen op een blad en liet 97,5 mm
   onbenut. Hetzelfde gold voor '.stappen li' (ook een grid) en voor elke
   tabelrij, want een 'tr' met flow-root is geen tabelrij meer.

   Een li en een tr hebben deze regel ook niet nodig: hun marges vallen
   binnen een grid- of tabelcontext en lopen niet weg. */
[data-sectie]:not(li):not(tr){display:flow-root}
</style></head><body><div class="blad">
${secties.map((m) => `<div data-sectie="${esc(m.sleutel)}">${moduleKop(m)}${
    (m.blokken || []).map((b, i) => `<div data-sectie="${esc(m.sleutel)}#${i}">${
      blokHtml(b, `${m.sleutel}#${i}`, haalRegister)}</div>`).join('')
  }${legeStaatHtml(m)}</div>`).join('')}
</div></body></html>`;
}

/* ------------------------------------------------------------------ export */
/* ==========================================================================
   KERNRAPPORT EN TECHNISCHE BIJLAGE
   --------------------------------------------------------------------------
   §28: de rapportages zijn te lang geworden. De oplossing is niet schrappen
   maar SCHEIDEN. Het kernrapport is wat een beslisser leest; de technische
   bijlage is wat een adviseur of een inkoper nodig heeft.

   WAT ER NOOIT NAAR DE BIJLAGE MAG: een bronvermelding, een voorbehoud of
   een beperking. Die horen bij de bewering en niet bij de verantwoording
   achteraf. Een kernrapport dat een getal noemt en de beperking naar een
   apart document verwijst, is precies het soort document waar deze hele
   motor zich van probeert te onderscheiden.

   Een module levert haar bijlagedeel in het veld `bijlage`. Heeft zij dat
   niet, dan heeft zij niets apart te bieden en staat alles in de kern. */

/* ============================================================================
   VIER DOCUMENTSOORTEN, ÉÉN RENDERER — §1 VERBIEDT DE TWEEDE
   ----------------------------------------------------------------------------
   HET GEMETEN GAT (G-1259d19d): er was geen rapportagedocument voor niveau 2 en
   niveau 3. `businesscase()` had één productie-aanroeper — de interne route —
   en die levert JSON. Het woord `businesscase` kwam in dit bestand nul keer
   voor, en in `uitvoer/voorbeelden-ronde3/` stond geen enkel niveau-2- of
   niveau-3-document. §3 noemt niveau 3 letterlijk "de technische en financiële
   businesscase"; zonder document is er niets om aan een klant te geven.

   HET TWEEDE GAT (G-2a00ccd8) IS HETZELFDE GAT, ÉÉN SCHAKEL VERDER: er werd
   geen offertedocument gerenderd. `naarOfferteregels()` levert regels, de
   offerteroute levert JSON, en §26 vraagt offerte-integratie.

   WAAROM DIT GEEN NIEUWE RENDERER IS. §1: *"Geen nieuwe componenten wanneer
   bestaande componenten kunnen worden hergebruikt."* De bladvuller, de
   printstijl, de fonts, de voetregel, de bladkeuring en de PDF-poort staan hier
   al en werken. Wat een niveau-2-, niveau-3- of offertedocument NODIG had, was
   geen tweede renderer maar drie dingen:

     1. EEN EIGEN OMSLAG. De vlag en de ondertitel van het titelblad zeggen wat
        voor document dit is. Dat stond hier als `alsBijlage ? 'Technische
        bijlage' : rapport.typelabel` — een tweedeling die geen plaats had voor
        een derde soort.
     2. EEN BLOKSOORT VOOR EEN BEDRAG. Zie `klantregelHtml()`.
     3. EEN SAMENSTELLER die van een businesscase- of offerte-uitkomst modules
        maakt. Die staat in `niveaudocument.mjs` en niet hier: dit bestand maakt
        HTML van modules en kent geen domein.

   DE SOORT ZIT IN DE OPTIES EN NIET IN HET RAPPORTOBJECT, en dat is geen smaak.
   Hetzelfde rapportobject levert een kernrapport EN een technische bijlage; de
   soort is dus een eigenschap van de RENDERGANG en niet van het rapport.

   `bijlage: true` BLIJFT WERKEN. Elke bestaande aanroeper — cli.mjs, de
   bijlagepas, de meetpas — houdt zijn antwoord: de oude vlag is de korte weg
   naar `soort: BIJLAGE`. Twee aanroepers die hetzelfde document op twee namen
   vragen, zou precies de dubbeling zijn die §1 verbiedt.
   ========================================================================== */
export const DOCUMENTSOORT = Object.freeze({
  RAPPORT: 'RAPPORT',
  BIJLAGE: 'BIJLAGE',
  /* Niveau 2 — de individuele energieanalyse van §3. */
  NIVEAU2: 'NIVEAU2',
  /* Niveau 3 — de technische en financiële businesscase van §3. */
  BUSINESSCASE: 'BUSINESSCASE',
  /* De offerte van §26, met de twee goedkeuringen op het blad. */
  OFFERTE: 'OFFERTE',
});

/**
 * De vlag en de ondertitel per documentsoort.
 *
 * `vlag: null` betekent: neem het typelabel van het rapport. Dat is wat een
 * kernrapport altijd deed en wat het blijft doen.
 */
export const DOCUMENTOMSLAG = Object.freeze({
  [DOCUMENTSOORT.RAPPORT]: Object.freeze({ vlag: null, onder: null }),
  [DOCUMENTSOORT.BIJLAGE]: Object.freeze({
    vlag: 'Technische bijlage',
    onder: 'Technische bijlage bij',
  }),
  [DOCUMENTSOORT.NIVEAU2]: Object.freeze({
    vlag: 'Individuele energieanalyse',
    onder: 'Individuele energieanalyse bij',
  }),
  [DOCUMENTSOORT.BUSINESSCASE]: Object.freeze({
    vlag: 'Technische en financiële businesscase',
    onder: 'Technische en financiële businesscase bij',
  }),
  [DOCUMENTSOORT.OFFERTE]: Object.freeze({
    vlag: 'Offerte',
    onder: 'Offerte bij',
  }),
});

/* ============================================================================
   DE LEADALINEA PER SOORT — EN WAAROM ÉÉN TEKST HIER EEN ONWAARHEID WAS
   ----------------------------------------------------------------------------
   Op het eerste inhoudsblad stond ÉÉN vaste alinea: *"Deze rapportage is
   opgemaakt zonder dat u verbruiksgegevens hoefde aan te leveren."* Dat is waar
   voor niveau 1 en het is de belofte van dat document.

   VOOR NIVEAU 2 EN NIVEAU 3 IS HET HET TEGENOVERGESTELDE VAN WAAR. Die twee
   documenten bestaan juist omdát de aanvrager zijn jaarnota, zijn kwartierdata
   en zijn aansluitgegevens heeft aangeleverd; §3 noemt dat letterlijk hun
   grondslag. Dezelfde alinea daar afdrukken zou in een klantdocument een
   bewering zetten die het document zelf weerlegt — en bij een OFFERTE zou zij
   de twee goedkeuringen die eronder staan tegenspreken.

   HET VOORSCHOT VERANDERT NIET. `voorschotVan()` reserveert 24 mm voor deze
   alinea; de vier teksten hieronder zijn met opzet van dezelfde orde van lengte
   zodat de bladvuller zijn marge houdt.
   ========================================================================== */
const LEAD = Object.freeze({
  [DOCUMENTSOORT.RAPPORT]: 'Deze rapportage is opgemaakt <strong>zonder dat u verbruiksgegevens '
    + 'hoefde aan te leveren</strong>. Alles hieronder komt uit openbare registers, met de bron en '
    + 'de herkomst per gegeven. Waar een gegeven ontbreekt, staat dat er — wij vullen het niet in '
    + 'met een schatting.',
  [DOCUMENTSOORT.BIJLAGE]: 'Deze rapportage is opgemaakt <strong>zonder dat u verbruiksgegevens '
    + 'hoefde aan te leveren</strong>. Alles hieronder komt uit openbare registers, met de bron en '
    + 'de herkomst per gegeven. Waar een gegeven ontbreekt, staat dat er — wij vullen het niet in '
    + 'met een schatting.',
  [DOCUMENTSOORT.NIVEAU2]: 'Deze analyse rust op <strong>de gegevens die u zelf hebt '
    + 'aangeleverd</strong>, naast de openbare registers uit de eerste rapportage. Bij elk gegeven '
    + 'staat of het van u komt of van ons. Wat u niet hebt aangeleverd, staat er als ontbrekend — '
    + 'wij vullen het niet in met een schatting.',
  [DOCUMENTSOORT.BUSINESSCASE]: 'Deze businesscase rust op <strong>de gegevens die u zelf hebt '
    + 'aangeleverd</strong> en op vastgestelde prijzen en rekenparameters. Bij elk bedrag staat de '
    + 'prijsversie waarmee het is berekend en wie die versie heeft vastgesteld. Een bedrag dat niet '
    + 'is vastgesteld, staat er niet — ook niet als nul.',
  [DOCUMENTSOORT.OFFERTE]: 'Deze offerte rust op de businesscase over dit object en op '
    + '<strong>vastgestelde prijzen</strong>. Elke regel draagt haar hoeveelheid, haar prijs per '
    + 'eenheid en de grond waarop die hoeveelheid is bepaald. Wat niet is opgenomen, staat apart '
    + 'vermeld met de reden — zodat niemand het als inbegrepen leest.',
});

/**
 * Welke soort document deze rendergang maakt.
 *
 * Drietallig in de zin dat een ONBEKENDE soort geen stille terugval krijgt: hij
 * gooit. Een document dat onder de verkeerde vlag uitgaat, is een document dat
 * iets anders belooft dan het is, en dat is bij een offerte duurder dan een
 * gebroken rendergang.
 */
export function documentsoortVan(opties = {}) {
  if (opties.soort) {
    if (!DOCUMENTOMSLAG[opties.soort]) {
      throw new TypeError(
        `renderHtml(): '${opties.soort}' is geen documentsoort. Bekend: ${
          Object.keys(DOCUMENTOMSLAG).join(', ')}.`,
      );
    }
    return opties.soort;
  }
  return opties.bijlage === true ? DOCUMENTSOORT.BIJLAGE : DOCUMENTSOORT.RAPPORT;
}

/**
 * De secties van het KERNRAPPORT.
 *
 * Twee filters tegelijk: alleen modules met `kern !== false`, en van die
 * modules alleen hun hoofdblokken — niet hun bijlagedeel.
 */
export function kernSecties(rapport) {
  return rapport.modules
    .filter((m) => m.kern !== false)
    /* EEN LEGE MODULE KRIJGT GEEN BLAD IN DE KERN. Gemeten: de
       initiatievenmodule vond in Arnhem niets en kreeg daarvoor een volle
       pagina met "geen gegevens". Dat is verspilling in een document dat
       juist korter moest. De reden verdwijnt niet — zij staat in de
       verantwoording onder 'wat wij niet hebben kunnen vaststellen' en in de
       technische bijlage. */
    .filter((m) => m.status !== MODULESTATUS.LEEG)
    .map((m) => {
      if (!m.bijlage) return m;
      /* `bijlage` is een EIGEN veld en geen deelverzameling van `blokken`:
         een module die beide vult, heeft al besloten wat waar hoort. */
      const { bijlage, ...kern } = m;
      return kern;
    });
}

/**
 * De secties van de TECHNISCHE BIJLAGE.
 *
 * Twee bronnen: modules die NIET in de kern staan gaan er in hun geheel in,
 * en modules die wél in de kern staan dragen er hun bijlagedeel aan bij.
 */
export function bijlageSecties(rapport) {
  const uit = [];
  for (const m of rapport.modules) {
    if (m.status === MODULESTATUS.GEWEIGERD) continue;
    if (m.kern === false) {
      /* Een module die niet in de kern staat, gaat er HEEL in — inclusief
         haar eigen bijlagedeel, achter haar hoofdblokken. */
      const blokken = [...(m.blokken || []), ...(m.bijlage?.blokken || [])];
      if (!blokken.length && m.status !== MODULESTATUS.LEEG) continue;
      uit.push({ naam: m.naam, sleutel: `${m.sleutel}-bijlage`, status: m.status, blokken, bronnen: m.bronnen || [], waarom: m.waarom });
      continue;
    }
    if (!m.bijlage?.blokken?.length) continue;
    uit.push({
      naam: m.naam, sleutel: `${m.sleutel}-bijlage`,
      status: m.status, blokken: m.bijlage.blokken, bronnen: m.bronnen || [],
    });
  }
  return uit;
}

export const heeftBijlage = (rapport) => bijlageSecties(rapport).length > 0;

/**
 * De secties van één document, in de volgorde waarin de bladvuller ze krijgt.
 *
 * STOND TWEE KEER IN DIT BESTAND, woordelijk gelijk: één keer in `meetHtml()`
 * en één keer in `renderHtml()`. Dat is hier geen netheidskwestie maar een
 * meetgat: de MEETpas en de RENDERpas moeten dezelfde secties in dezelfde
 * volgorde zien, want de meting wordt per sectiesleutel opgeslagen en in de
 * renderpas weer opgezocht. Lopen de twee kopieën uiteen, dan vindt de vuller
 * de sleutel niet en valt hij stil terug op de schatting — zonder dat iets dat
 * meldt.
 *
 * Zij is geëxporteerd omdat de bladplanning buiten de HTML-bouw te meten moet
 * zijn; zie `bladplanVoor()`.
 */
export function sectiesVoor(rapport, opties = {}) {
  /* DE SOORT BESLIST OVER DE SECTIES, NIET ALLEEN OVER DE OMSLAG. Een
     businesscase- of offertedocument draagt zijn eigen modules — die staan al in
     `rapport.modules` omdat `niveaudocument.mjs` ze daar heeft neergezet — en
     volgt daarmee dezelfde kern/bijlage-scheiding als een rapportage. Een
     tweede sectiekeuze ernaast zou betekenen dat de MEETpas en de RENDERpas
     langs verschillende wegen tot hun lijst komen, en dat is precies het
     meetgat dat deze functie moest sluiten. */
  const soort = documentsoortVan(opties);
  return soort === DOCUMENTSOORT.BIJLAGE
    ? [...bijlageSecties(rapport), ...colofonSecties(rapport)]
    /* De KERN krijgt de verkorte verantwoording: alleen de verplichte
       bronvermeldingen. De volledige staat in de bijlage, waar hij al stond —
       zie de toelichting in colofonSecties(). */
    : [...kernSecties(rapport), ...colofonSecties(rapport, { volledig: false })];
}

/**
 * Het voorschot op het eerste inhoudsblad: de testmarkering plus de leadalinea.
 *
 * GELDT OOK VOOR DE BIJLAGE. Beide documenten komen uit dezelfde `renderHtml()`
 * en krijgen daar op `i === 0` dezelfde banner en dezelfde leadalinea. Het
 * voorschot voor de bijlage op nul zetten zou 50 mm ongereserveerd laten op
 * haar eerste blad.
 */
export const voorschotVan = (rapport) => (rapport.synthetisch ? 26 : 0) + 24;

/**
 * De bladplanning van een document, mét de bezetting per blad in millimeter.
 *
 * DIT IS HET INSTRUMENT DAT §30 VRAAGT EN DAT ONTBRAK. `bladenVoor()` levert de
 * indeling en `bezetteHoogte()` in bladkeuring.mjs levert de bezetting van een
 * BESTAANDE PDF — maar tussen die twee zat geen meting die zegt WAAR de vuller
 * zijn wit laat. Zonder die vindplaats is "versnippering" een oordeel zonder
 * adres, en is van een wijziging in de vuller niet te zien of zij werkt.
 *
 * `bezet` is per blad de som van de hoogtes die de vuller zelf heeft gebruikt;
 * `wit` is het verschil met het budget waarmee hij rekent. Beide komen uit
 * dezelfde gemeten tabel als de indeling, dus de drie getallen horen bij
 * elkaar.
 */
export function bladplanVoor(
  rapport, { gemeten = null, bijlage = false, soort = null, bladBudgetMm = null } = {},
) {
  const secties = sectiesVoor(rapport, soort ? { soort } : { bijlage });
  const voorschot = voorschotVan(rapport);
  /* HETZELFDE BUDGET VOOR DE INDELING ALS VOOR DE BOEKHOUDING ERNA. Gaf alleen
     `bladenVoor()` de nagemeten waarde mee, dan rekende `wit` en `verspildMm`
     nog met `BUDGET_MM` en zou een meetreeks twee onverenigbare getallen
     opleveren. `null` is NIET MEEGEGEVEN: dan geldt `BUDGET_MM`. */
  const budget = Number.isFinite(Number(bladBudgetMm)) && Number(bladBudgetMm) > 0
    ? Number(bladBudgetMm) : BUDGET_MM;
  const bladen = bladenVoor(secties, voorschot, gemeten, { bladBudgetMm: budget });

  /* DE HOOGTE KOMT UIT DE VULLER ZELF (`hoogteMm` per plaatsing) en wordt hier
     NIET nagerekend. Nareken op de oorspronkelijke modulelijst gaat mis zodra
     een blok is GESPLITST: een gesplitst deel is een nieuw object, `indexOf()`
     geeft −1 en de opzoeking loopt op `undefined`. Wat de vuller heeft gerekend,
     is ook precies wat zijn bladindeling verklaart. */
  const perBlad = bladen.map((groep, bi) => {
    let bezet = bi === 0 ? voorschot : 0;
    for (const x of groep) bezet += Number(x.hoogteMm) || 0;
    return {
      bezet, wit: Math.max(0, budget - bezet),
      op: groep.map((x) => ({
        sleutel: x.module.sleutel,
        blokken: Array.isArray(x.blokken) ? x.blokken.length : null,
        vervolg: x.vervolg === true,
      })),
    };
  });

  /* ==========================================================================
     DE INHOUD ZOALS ZIJ IS, NAAST DE INHOUD ZOALS ZIJ IS GEPLAATST
     --------------------------------------------------------------------------
     `bezetMm` telt op wat de vuller heeft NEERGELEGD, en dat is meer dan de
     inhoud: elk vervolgdeel van een gesplitste module krijgt zijn eigen
     modulekop, en een gesplitste tabel zijn eigen koprij. `inhoudMm` telt de
     secties ONGESPLITST, en het verschil met `bezetMm` is dus precies de prijs
     van het splitsen.

     WAAROM DIE TWEE NAAST ELKAAR MOETEN STAAN, en het is de meting waarop de
     grond van RPT-02 omsloeg. Zonder `inhoudMm` leest wit als de enige
     verspilling, en dan lijkt een lagere snipperdrempel gratis winst. Gemeten
     over de voorbeeldenset van 19 documenten, met dezelfde momentopnamen:

       snipperdrempel 70 mm   195 inhoudsbladen   6.866 mm wit
       snipperdrempel  0 mm   196 inhoudsbladen   5.375 mm wit

     Het wit zakte met 1.491 mm en het aantal bladen ging met één OMHOOG: wat
     aan wit werd gewonnen, kwam als modulekoppen en koprijen terug. Daarom is
     `verspildMm` — wit PLUS splitsprijs — de maat die over bladen beslist, en
     niet het wit alleen.
     ====================================================================== */
  const hoogteVanSectie = (m) => {
    const g = gemeten?.[m.sleutel];
    return typeof g === 'number' ? g : null;
  };
  const gemetenSecties = secties.map(hoogteVanSectie);
  const alleGemeten = gemetenSecties.every((h) => typeof h === 'number');
  /* DRIETALLIG: `null` is NIET GEMETEN en geen nul. Zonder browsermeting valt
     `bladenVoor()` terug op de tekenschatting met een eigen marge; die som
     opgeven als "de inhoud" zou een schatting als meting laten lezen. */
  const inhoudMm = alleGemeten
    ? voorschot + gemetenSecties.reduce((n, h) => n + h, 0)
    : null;

  const bezetMm = perBlad.reduce((n, b) => n + b.bezet, 0);
  return {
    bladen: bladen.length,
    budgetMm: budget,
    voorschot,
    bezetMm,
    witMm: perBlad.reduce((n, b) => n + b.wit, 0),
    inhoudMm,
    splitsprijsMm: inhoudMm == null ? null : Math.max(0, bezetMm - inhoudMm),
    verspildMm: inhoudMm == null ? null : bladen.length * budget - inhoudMm,
    perBlad,
  };
}

export function renderHtml(rapport, opties = {}) {
  const fonts = opties.font === false ? '' : fontRegels();
  const d = new Date(rapport.generatiedatum + 'T12:00:00Z');
  const datum = d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

  if (rapport.status === 'ONVOLDOENDE_DATA') {
    const onvoldoende = `<!doctype html><html lang="nl"><head><meta charset="utf-8"><title>Onvoldoende gegevens</title><style>${stijl(fonts)}</style></head><body>
<div class="blad"><div class="merk">Vibe <span>Energy</span></div>
<h2 style="margin-top:20mm">Wij kunnen hier geen rapportage van maken</h2>
<p class="lead">${esc(rapport.waarom)}</p>
<p>Een rapportage die niets zegt, is geen rapportage. Wij sturen daarom liever niets dan een document met lege velden. Vult u het adres aan, dan proberen wij het opnieuw.</p>
<div class="voet"><span>Vibe Energy · Arnhem · +31 85 060 0489</span><span class="dv">${esc(rapport.dataversie)}</span></div></div></body></html>`;
    return opties.metTelling ? { html: onvoldoende, bladen: 1 } : onvoldoende;
  }

  /* De verantwoording loopt door dezelfde bladverdeling als de modules. Dat is
     niet alleen netter: toen de verantwoording een eigen vast blad had, liep
     hij over naar een negende pagina zonder voetregel. */
  /* HET KERNRAPPORT laat de bijlageblokken weg; `--bijlage` rendert alleen
     die blokken, met hun eigen voorblad en dezelfde verantwoording. */
  const soort = documentsoortVan(opties);
  const alsBijlage = soort === DOCUMENTSOORT.BIJLAGE;
  /* HET PRIJSREGISTER LUI, EN HOOGSTENS ÉÉN KEER PER DOCUMENT. Zie
     `maakRegisterhouder()`. Een document zonder bedrag raakt het niet aan. */
  const haalRegister = maakRegisterhouder(opties.register ?? null);
  const secties = sectiesVoor(rapport, { soort });
  const voorschot = voorschotVan(rapport); // testmarkering + inleiding
  /* Een rapportage zonder houdbaarheidsdatum wordt over een jaar nog
     voorgehouden als actueel. De registers veranderen; dit document niet. */
  const geldigDagen = 60;
  const tot = new Date(d.getTime() + geldigDagen * 24 * 3600 * 1000);
  const geldigTot = tot.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  /* `bladBudgetMm` REIST MEE, zodat een meetreeks het ECHTE document kan
     afdrukken en niet alleen het plan. Zonder dit is de PDF-bladpoort — het
     enige instrument dat het verschil tussen scherm- en printopmaak ziet —
     niet op een nagemeten reserve toe te passen. Geen productieroute geeft hem
     mee; zie `RESERVE_MM`. */
  const bladen = bladenVoor(secties, voorschot, opties.gemeten || null,
    { bladBudgetMm: opties.bladBudgetMm ?? null });
  const totaalBladen = bladen.length + 1; // de bladen plus het titelblad
  const voet = (n) => `<div class="voet"><span>Vibe Energy · ${esc(rapport.titel)} · ${esc(datum)}</span><span>blad ${n} van ${totaalBladen}</span></div>`;

  const synthBlok = rapport.synthetisch
    ? `<div class="synth"><strong>VIBE-ACQUISITION-E2E-TEST — voorbeeldrapportage.</strong> Dit document is opgemaakt met
       een bestaand, openbaar adres en uitsluitend uit openbare bronnen. De contactgegevens van de aanvrager zijn
       synthetisch. Het is bedoeld voor beoordeling van de rapportagevorm en is geen advies aan een eigenaar.</div>`
    : '';

  /* De bijlage, de businesscase en de offerte dragen dezelfde omslag met een
     ANDERE vlag en ondertitel, en hetzelfde rapportnummer. Dat laatste is
     belangrijk: zo is achteraf vast te stellen dat de documenten bij elkaar
     horen en uit dezelfde momentopname komen. */
  const omslag = DOCUMENTOMSLAG[soort];
  const vlagTekst = omslag.vlag || rapport.typelabel;
  const onderTekst = omslag.onder
    ? `${omslag.onder} ${rapport.titel} · ${rapport.ondertitel}`
    : rapport.ondertitel;

  const html = `<!doctype html><html lang="nl"><head><meta charset="utf-8">
<title>${esc(rapport.titel)} — ${esc(vlagTekst)}</title>
<style>${stijl(fonts)}</style></head><body>

<div class="blad blad--donker">
  <div class="merk">Vibe <span>Energy</span></div>
  <span class="vlag">${esc(vlagTekst)}</span>
  <h1>${esc(rapport.titel)}</h1>
  <p class="onder">${esc(onderTekst)}</p>
  <dl class="kenmerk-raster">
    <div><dt>Opgemaakt</dt><dd>${esc(datum)}</dd></div>
    <div><dt>Geldig tot</dt><dd>${esc(geldigTot)}</dd></div>
    <div><dt>Gemeente</dt><dd>${esc(rapport.gemeente.naam)}</dd></div>
    <div><dt>Netbeheerder</dt><dd>${esc(netbeheerderUit(rapport) || 'zie de netbeheerdermodule')}</dd></div>
    <div><dt>Rapportnummer</dt><dd class="dv">${esc(rapport.dataversie)}</dd></div>
    <div><dt>Opgesteld door</dt><dd>Vibe Energy · +31 85 060 0489</dd></div>
  </dl>
  ${voet(1)}
</div>

${bladen.map((groep, i) => `<div class="blad">
  ${i === 0 ? synthBlok : ''}
  ${i === 0 ? `<p class="lead">${LEAD[soort]}</p>` : ''}
  ${groep.map((x) => moduleHtml(x.module, x.blokken, x.vervolg, haalRegister)).join('')}
  ${voet(i + 2)}
</div>`).join('')}
</body></html>`;

  /* Het verwachte aantal bladen reist mee naar de PDF-poort: die meet of de
     PDF er evenveel heeft. Wijkt het af, dan is een blad overgelopen en staat
     er een pagina zonder voetregel in het document. */
  return opties.metTelling ? { html, bladen: totaalBladen } : html;
}

/**
 * Elke verplichte bronvermelding van elke bron die het rapport werkelijk
 * gebruikt. Gevuld uit RECHTEN, zodat deze lijst en de licentiepoort dezelfde
 * waarheid lezen.
 */
function bronvermeldingen(rapport) {
  const sleutels = new Set();
  for (const s of gebruikteBronnen(rapport)) {
    const k = sleutelVoor(s.bron);
    if (k && !k.startsWith('_')) sleutels.add(k);
  }
  const uit = [];
  for (const k of [...sleutels].sort()) {
    const r = RECHTEN[k];
    const credit = r?.credit_print || r?.credit;
    if (!credit) continue;
    uit.push({ credit, voorwaarde: r.voorwaarde || null });
  }
  return uit;
}

/**
 * De verantwoording, in dezelfde vorm als een module zodat hij meeloopt.
 *
 * `volledig: false` geeft de KERNvariant: alleen de verplichte
 * bronvermeldingen. Zie de toelichting bij de aanroep in `renderHtml()`.
 */
function colofonSecties(rapport, { volledig = true } = {}) {
  const bronRijen = rapport.modules
    .filter((m) => m.bronnen?.length)
    .map((m) => [[...new Set(m.bronnen)].join('; '), m.naam]);

  /* ==========================================================================
     DE LEESVOLGORDE VAN DE STAART — §8 STAAT HEM TOE EN ZIJ IS GEMETEN
     --------------------------------------------------------------------------
     §8: "De leesvolgorde mag zelfstandig worden aangepast." Deze vier secties
     maakt de renderer zelf; zij dragen geen bewering over het onderwerp en
     kunnen dus van plaats zonder dat er iets verschuift in wat het document
     zegt. Dat is niet waar voor de modules — die volgen `MODULEVOLGORDE` in
     contracten.mjs en die is hier niet aangeraakt.

     DE VOLGORDE WAS: verantwoording, grenzen, adrestoewijzing, contact.
     ZIJ IS NU:       contact, adrestoewijzing, verantwoording, grenzen.

     DE REDACTIONELE GROND, en die staat vóór de meting. De vervolgstappen zijn
     de laatste module van het kernrapport; daar vraagt het document iets van de
     lezer. Vandaag volgden daarna drie tot vier bladen verantwoording voordat
     het telefoonnummer kwam. De commerciële afsluiting — "Wat er nu nodig is"
     en direct daarna "hoe u ons bereikt" — staat nu bij elkaar, en de
     verantwoording staat waar verantwoording hoort: achteraan. Het laatste blad
     is "Drie dingen die deze rapportage niet beweert", en dat is voor een
     adviesdocument een sterker slot dan een bronnenlijst.

     EN ZIJ IS GEMETEN, want een redactionele grond alleen zou hier niets
     bewijzen. Over de voorbeeldenset van 5 december 2026, met dezelfde
     browsermeting en uitsluitend de volgorde verschillend:

       inhoud van vóór deze ronde, oude staartorde    207 bladen   1 van 17 binnen
       inhoud van vóór deze ronde, deze staartorde    206 bladen   1 van 17 binnen
       inhoud van ná deze ronde,   oude staartorde    198 bladen   1 van 17 binnen
       inhoud van ná deze ronde,   deze staartorde    190 bladen   7 van 17 binnen

     De twee wijzigingen van deze ronde winnen dus ELK AFZONDERLIJK NUL
     documenten tegen hun band, en samen zes. Dat is geen optelling maar een
     drempel: de verhuizing van de berekeningsverantwoording haalt per document
     120 tot 165 mm weg, en pas met deze staartorde valt die winst op een
     bladgrens in plaats van in het wit van het laatste blad. Zie de
     regressietoets in test/leesorde-staart.test.mjs, die beide helften los
     meet.

     WAAROM HET WERKT, in één regel: `_contact` (51 mm) en de adrestoewijzing
     (circa 50 mm) zijn de twee kleinste secties en kunnen niet breken. Achter
     de bronnentabel landden zij samen op een eigen blad — gemeten 118 mm op een
     blad van 239. Vóór die tabel passen zij in de gaten die de modules
     overlaten, en de bronnentabel splitst daarna over wat er nog is.
     ====================================================================== */
  return [
    ...contactSecties(),
    ...adrestoewijzingSecties(rapport, volledig),
    {
      naam: 'Verantwoording', sleutel: '_bronnen', status: MODULESTATUS.GEREED,
      blokken: [
        /* ==================================================================
           DE OVERZICHTSTABEL STAAT ALLEEN IN DE BIJLAGE — §49
           ------------------------------------------------------------------
           GEMETEN. `colofonSecties()` wordt aan BEIDE documenten toegevoegd,
           dus de hele verantwoording stond twee keer in de oplevering. In het
           kernrapport kostte zij 393 mm op een budget van 239 per blad —
           anderhalf blad bronnenlijst in een document dat volgens §49 vijf
           tot acht bladen mag zijn. Per blok:

             Gebruikte bronnen             169 mm
             Bronvermelding                124 mm
             Wat wij bewust NIET gebruikt   87 mm

           DE BRONVERMELDING BLIJFT IN DE KERN, en dat is geen keuze maar een
           voorwaarde: licentiepoort L3 toetst of de verplichte credit in het
           GERENDERDE document staat. Een kernrapport zonder die credits komt
           die poort niet door, en terecht — de vermeldingen horen bij de
           gegevens en mogen er niet van gescheiden worden.

           De andere twee zijn verantwoording ACHTERAF en geen bewering: een
           overzicht van welke bron welk blad vulde, en een lijst van wat wij
           niet hebben gebruikt. Die horen in de technische bijlage, waar zij
           al stonden. */
        /* DEZE TABEL BLIJFT IN DE KERN, en dat is een correctie op mijn eigen
           eerste poging. Ik had hem naar de bijlage verplaatst om 169 mm te
           winnen — en dat is in strijd met de regel die een paar regels
           hierboven staat: "WAT ER NOOIT NAAR DE BIJLAGE MAG: een
           bronvermelding, een voorbehoud of een beperking."

           Een overzicht van welke bron welk blad vulde IS een bronvermelding.
           De toets 'de weergavenaam van de Locatieserver komt NIET in het
           rapport' vond het meteen: hij eist dat "Bestuurlijke Grenzen
           (geleverd via PDOK Locatieserver)" in het KERNdocument staat, omdat
           de Locatieserver zelf geen licentie draagt en de herkomst anders
           oncontroleerbaar wordt. Die toets had gelijk.

           De compactie van §49 moest dus elders komen, en kwam daar ook: vijf
           andere blokken, geen van hen een bronvermelding. */
        { soort: 'tabel', kop: 'Gebruikte bronnen', kolommen: ['Bron', 'Waarvoor'], rijen: bronRijen },
        /* DE VERPLICHTE BRONVERMELDINGEN, uit RECHTEN en niet met de hand.
           Een lijst die met de hand wordt bijgehouden, loopt achter zodra er
           een bron bij komt; deze wordt gevuld uit dezelfde tabel die de
           licentiepoort toetst, dus de twee kunnen niet uit de pas lopen. */
        {
          soort: 'credits',
          kop: 'Bronvermelding',
          regels: bronvermeldingen(rapport),
          voet: 'Deze vermeldingen zijn een voorwaarde van de betreffende licenties. Zij horen bij ' +
            'de gegevens in dit document en mogen er niet van gescheiden worden.',
        },
        ...(volledig ? [{
          soort: 'tabel', kop: 'Wat wij bewust NIET hebben gebruikt',
          kolommen: ['Bron', 'Welk gegeven', 'Waarom niet'],
          rijen: (rapport.geweigerd || []).map((g) => [g.bron, g.veld, g.reden]),
          voet: 'Een bron die technisch bereikbaar is, mag daarmee nog niet in een commercieel ' +
            'rapport. Waar het gebruiksrecht niet schriftelijk vastligt, laten wij het gegeven weg ' +
            'en verwijzen wij naar de bron zelf.',
        }] : []),
      ],
      bronnen: [],
    },
    {
      naam: 'Drie dingen die deze rapportage niet beweert', sleutel: '_grenzen', status: MODULESTATUS.GEREED,
      blokken: [{
        soort: 'stappen',
        stappen: [
          { wie: '1', wat: 'Een ontbrekend energielabel is geen slecht label', waarom: 'Staat er geen label, dan weten wij het niet. Dat is iets anders dan een lage score.' },
          { wie: '2', wat: 'Netcongestie in een gebied zegt niets over úw aansluiting', waarom: 'Congestie geldt voor een netvlak en een richting. Bestaande aansluitingen houden hun contractvermogen; alleen uw netbeheerder kan uw EAN toetsen.' },
          { wie: '3', wat: 'Een dakoppervlak is geen technische geschiktheid', waarom: 'Constructie, obstakels, schaduw, restlevensduur van de dakbedekking en de aansluiting bepalen dat, en die zijn hier niet onderzocht.' },
        ],
      }],
      bronnen: [],
    },
  ];
}

/**
 * De contactsectie. Staat in een eigen functie omdat `colofonSecties()` haar
 * nu VOORAAN in de staart zet en de volgorde daar leesbaar moet blijven; zie
 * de toelichting bij die volgorde.
 */
function contactSecties() {
  return [{
    naam: 'Contact', sleutel: '_contact', status: MODULESTATUS.GEREED,
    blokken: [{
      soort: 'voorbehoud', kop: null,
      tekst:
        'Heeft u een vraag over deze rapportage, of wilt u de volgende stap zetten? Bel ons, ' +
        'dan kijken wij samen naar uw situatie. Een opname op locatie is kosteloos en ' +
        'vrijblijvend.\n\n' +
        'Vibe Energy · Arnhem\n' +
        'Telefoon +31 85 060 0489\n' +
        'E-mail info@vibeenergy.nl\n' +
        'www.vibeenergy.nl',
    }],
    bronnen: [],
  }];
}

/* ============================================================================
   DE REPRODUCTIEVERANTWOORDING GAAT NAAR DE BIJLAGE, DE ZEKERHEIDSKLASSE
   BLIJFT IN DE KERN — §8
   ----------------------------------------------------------------------------
   HIER STOND ÉÉN BLOK MET TWEE ALINEA'S DIE EEN ANDERE FUNCTIE HEBBEN, en
   daardoor was er geen keuze mogelijk tussen de twee:

     alinea 1  wat het rapportnummer vastlegt en hoe dit document later met
               dezelfde uitkomsten te reproduceren is
               → BEREKENINGSVERANTWOORDING. §8 noemt die bij naam als inhoud
                 die naar de technische bijlage MAG.
     alinea 2  de zekerheidsklasse van de adrestoewijzing, met de uitnodiging
               het te laten weten als het adres niet klopt
               → een BEPERKING bij het onderwerp van het rapport, plus een
                 vervolgstap. Die hoort bij de bewering en blijft dus in de
                 kern — dezelfde regel die boven `kernSecties()` staat.

   HET RAPPORTNUMMER BLIJFT IN DE KERN, en dat is gemeten en niet aangenomen:
   de omslag draagt het in het kenmerkenraster onder 'Rapportnummer'. Wat naar
   de bijlage gaat is de UITLEG van dat nummer, en niet het nummer zelf.

   DE TWEEDE ALINEA VERVALT WANNEER ER GEEN ADRES IS. Gemeten op de
   voorbeeldenset van 5 december 2026: `matchkwaliteit` is null bij elke
   gebieds-, portefeuille- en corporatierapportage en gevuld (A of B) bij elk
   pandtype. Voor een gebiedsrapportage stond hier dus "zekerheidsklasse
   n.v.t." met twee zinnen uitleg over klasse A en B — 65 mm tekst over een
   adres dat dat document niet heeft. Dat is geen informatie die verdwijnt; het
   is tekst die nooit over dit document ging.

   GEMETEN GEVOLG op de voorbeeldenset: in de kern valt deze sectie bij een
   gebiedsrapportage helemaal weg (69 mm) en bij een pandrapportage houdt zij
   de zekerheidsklasse (circa 50 mm). De BIJLAGE draagt beide alinea's en
   verliest dus niets.
   ========================================================================== */
function adrestoewijzingSecties(rapport, volledig) {
  const reproductie = {
    soort: 'voorbehoud', kop: 'Hoe deze rapportage te reproduceren is',
    tekst:
      `Deze rapportage draagt rapportnummer ${rapport.dataversie}. Dat nummer legt vast welke `
      + 'versie van elke bron is gebruikt, zodat wij dit document later met dezelfde uitkomsten '
      + 'kunnen reproduceren — ook wanneer de registers intussen zijn gewijzigd. Noemt u het bij '
      + 'elk contact, dan weten wij precies welk document u voor u heeft.',
  };
  /* DRIETALLIG OP DE KLASSE ZELF en niet op waarheidswaarde: een lege string
     en null zijn beide "geen adrestoewijzing gemeten", en dan is er geen
     klasse om te melden. */
  const klasse = typeof rapport.matchkwaliteit === 'string' && rapport.matchkwaliteit.trim()
    ? rapport.matchkwaliteit.trim() : null;
  const zekerheid = klasse ? {
    soort: 'voorbehoud', kop: 'De zekerheid van de adrestoewijzing',
    tekst:
      `De adrestoewijzing van deze rapportage heeft zekerheidsklasse ${klasse}. Klasse A `
      + 'betekent dat het adres eenduidig in de Basisregistratie is teruggevonden; klasse B dat '
      + 'er op dit huisnummer meer adressen bestaan en wij de meest waarschijnlijke hebben '
      + 'genomen. Klopt het adres op de voorzijde niet, laat het ons dan weten — dan maken wij '
      + 'hem opnieuw.',
  } : null;
  const blokken = volledig
    ? [reproductie, ...(zekerheid ? [zekerheid] : [])]
    : (zekerheid ? [zekerheid] : []);
  if (!blokken.length) return [];
  return [{
    naam: volledig ? 'Reproduceerbaarheid en adrestoewijzing' : 'De adrestoewijzing',
    sleutel: '_reproductie', status: MODULESTATUS.GEREED, blokken, bronnen: [],
  }];
}

function netbeheerderUit(rapport) {
  const m = rapport.modules.find((x) => x.sleutel === 'netbeheerder');
  const regels = m?.blokken?.[0]?.regels || [];
  if (!regels.length) return null;
  /* Bij een verdeelde gemeente staan er meer regels. Dan mag de omslag GEEN
     naam claimen: die zou als vaststelling lezen terwijl het rapport twee
     bladen verderop zegt dat wij er geen kiezen. */
  if (regels.length > 1) return 'zie blad over de netbeheerder';
  return regels[0].waarde;
}

/* Alleen voor de opmaakregressietoetsen; de renderer bouwt zelf hele documenten. */
export { blokHtml as _blokHtmlVoorTests };
