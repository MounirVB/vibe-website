/* ============================================================================
   RAPPORTAGE — DATAVISUALISATIE ALS INLINE SVG
   ----------------------------------------------------------------------------
   Zeven vormen, elk een functie die een SVG-string teruggeeft. Geen bibliotheek,
   geen canvas, geen script op de pagina: het rapport wordt door Chrome naar
   PDF gedrukt en alles wat JavaScript nodig heeft, staat in dat PDF niet.

   DRIE PRINTBESLISSINGEN, uit de maten die het rapport al heeft:

   1. DE GEBRUIKERSEENHEID IS DE MILLIMETER. Elke grafiek krijgt
      `width="…mm" height="…mm"` met een viewBox in exact dezelfde getallen, dus
      één gebruikerseenheid is één millimeter. Daardoor is een staafdikte van
      4,2 mm op papier ook 4,2 mm, en is een fontmaat in mm terug te rekenen
      naar punten. Een viewBox in px zou dat verband breken zodra de
      bladbreedte verandert.

   2. GEEN FONTMAAT IN `pt` IN HET DOCUMENT. Een `font-size="7pt"` in een SVG
      met viewBox wordt door de browser via de absolute puntmaat omgerekend en
      NIET door de viewBox geschaald; met een mm-eenheid loopt dat uiteen.
      Daarom staat elke maat hier in mm, berekend uit punten via `ptMm()`, met
      een harde ondergrens van 7 pt — zie MIN_PT.

   3. DE STANDAARDBREEDTE IS 178 mm. `render.mjs` zet het blad op `width:210mm`
      met `padding:17mm 16mm 22mm`; 210 − 2 × 16 = 178 mm binnenbreedte. En de
      maximale hoogte is 230 mm, omdat `render.mjs` een bladbudget van 245 mm
      aanhoudt (296 − 17 − 22 − 12) en de modulekop daar nog van af gaat. Een
      SVG is één ondeelbaar blok: hij kan niet over twee bladen breken zoals
      tekst dat doet.

   WAT NULL BETEKENT, EN WAT EEN FOUT IS. Twee soorten mislukking, bewust
   verschillend behandeld:

     DATA      leeg, alles nul, een negatieve hoeveelheid, NaN, Infinity, geen
               label, te veel segmenten  ->  de functie geeft `null` terug.
               De module laat de grafiek dan weg en zet er een eerlijke lege
               staat met de REDEN neer. Die reden is op te vragen met
               `keurReeks`, `keurKpis`, `keurFasen` of `keurMatrix` — dezelfde
               keuring die de grafiekfunctie zelf gebruikt, dus de lege staat
               kan niet iets anders zeggen dan waarop geweigerd is.

     AANROEP   `breedteMm` is geen getal, er blijft na de labelkolom geen
               staaf over, de grafiek wordt hoger dan een blad  ->  de functie
               GOOIT. Dat is een programmeer- of opmaakfout en die mag geen
               stille lege pagina worden: een gegeven dat uit het rapport
               verdwijnt zonder dat iemand het ziet, is de slechtste uitkomst.

   GEEN MINIMALE ZICHTBARE STAAF. Bij een reeks 0 / 1 / 1000 op een kader van
   120 mm is de kleine staaf 0,12 mm — dunner dan de haarlijn van 0,25 mm.
   De verleiding is om zulke staven op te rekken naar een zichtbaar minimum,
   maar dan liegt de grafiek over de verhouding. De lengte blijft exact; het
   getal naast de staaf draagt de kleine waarde.

   GETALLEN STAAN IN HET NEDERLANDS (komma als decimaalteken, punt als
   duizendtal) — maar ALLEEN in tekst. Coördinaten, lengtes en fontmaten gaan
   via `u()` met een punt als decimaalteken, want dat eist SVG zelf.
   ========================================================================== */

/* De tokens uit vibe/tokens.css, als letterlijke waarde. Een SVG-attribuut
   leest geen `var(--ve-blue-600)` wanneer het document als `file://` wordt
   gedrukt en de SVG via `stroke=`/`fill=` kleurt; CSS-variabelen werken daar
   alleen in een style-attribuut. Daarom hier de hex, met de tokennaam erbij. */
export const KLEUR = {
  blauw: '#0052ff',       // --ve-blue-600  — het accent
  blauw700: '#003ec7',    // --ve-blue-700  — nadrukgetal, zoals .reken .nadruk .get
  blauw200: '#b7c4ff',    // --ve-blue-200
  ink: '#0b1c30',         // --ve-ink-700   — lopende inkt
  slate: '#434656',       // --ve-slate-600 — lopende tekst
  slate400: '#737688',    // --ve-slate-400 — bijschrift
  hairline: '#e2e8f0',    // --ve-hairline
  canvasLow: '#eff4ff',   // --ve-canvas-low
  paper: '#ffffff',       // --ve-paper
  warn: '#f59e0b',        // --ve-warn
  live: '#10b981',        // --ve-live
};

/* De reeksvolgorde. Zes kleuren en niet meer: dit zijn de tinten die op papier
   nog van elkaar te onderscheiden zijn. --ve-blue-500 (#004ced) staat er met
   opzet niet in — naast #0052ff is dat in druk dezelfde kleur. */
export const REEKSKLEUREN = [
  KLEUR.blauw, KLEUR.ink, KLEUR.live, KLEUR.warn, KLEUR.slate400, KLEUR.blauw200,
];

/** Boven zes segmenten houdt de kleurenreeks op; zie REEKSKLEUREN. */
export const MAX_SEGMENTEN = 6;

/** Vier kerncijfers passen op 178 mm; bij vijf is een kolom 35 mm en past het grote getal niet. */
export const MAX_KPI = 4;

export const STANDAARD_BREEDTE_MM = 178;  // bladbreedte minus de bladpadding, zie de kop
export const MAX_HOOGTE_MM = 230;         // bladbudget minus de modulekop, zie de kop

const PT = 25.4 / 72;   // één punt in millimeter, exact
export const MIN_PT = 7;

/* Een tekenbreedte van 0,58 em is een AANNAME voor een grotesk, geen meting.
   Zij wordt alleen gebruikt om kolommen te reserveren en tekst af te breken,
   dus een kleine afwijking kost witruimte en geen overlopende tekst. Daarom
   aan de ruime kant. */
const TEKENBREEDTE_EM = 0.58;

/* ------------------------------------------------------------------ gereedschap */

/**
 * Escape van alles wat van buiten komt. Dit staat ook in render.mjs, en dat is
 * dubbel — maar render.mjs exporteert het niet en dit bestand mag er niet in
 * wijzigen. Eén label met een `<` of een `&` zou de hele SVG breken, dus de
 * kopie is de goedkoopste oplossing.
 */
export function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** Een maat in het document: drie decimalen, altijd met een punt. */
function u(n) {
  const x = Math.round(Number(n) * 1000) / 1000;
  return String(x === 0 ? 0 : x);
}

/**
 * Punten naar millimeter, naar BOVEN afgerond op drie decimalen. Naar boven,
 * omdat de serialisatie op 0,001 mm afrondt en 7 pt dan als 6,998 pt in het
 * document zou staan — precies onder de grens die dit bestand belooft.
 */
export function ptMm(punten) {
  const p = Number(punten);
  if (!Number.isFinite(p) || p < MIN_PT) {
    throw new Error(`grafiek: een fontmaat van ${String(punten)} pt is onder de printondergrens van ${MIN_PT} pt en in druk onleesbaar`);
  }
  return Math.ceil(p * PT * 1000) / 1000;
}

/** Een maat die van de aanroeper komt. Geen getal is een aanroepfout, geen datastaat. */
function maatOf(v, naam) {
  const x = Number(v);
  if (!Number.isFinite(x) || x <= 0) {
    throw new Error(`grafiek: ${naam} moet een positief eindig getal in millimeter zijn, niet '${String(v)}'`);
  }
  return x;
}

/**
 * Nederlands getal. `null` bij iets wat geen eindig getal is — nooit 'NaN' op
 * papier.
 *
 * `null`, `undefined` en de lege tekst geven óók null en NIET nul. `Number(null)`
 * is 0, en een ontbrekende waarde die als '0' wordt afgedrukt, is precies de
 * fout die bronnen.mjs in zijn eerste regel verbiedt: onbekend is geen nulwaarde.
 */
export function getalNl(n, decimalen = null) {
  /* Alleen een getal of een tekst die een getal is. `Number([])` is ook 0, en
     een lege array hoort niet als '0' in een rapport te eindigen. */
  if (typeof n !== 'number' && typeof n !== 'string') return null;
  if (typeof n === 'string' && !n.trim()) return null;
  const x = Number(n);
  if (!Number.isFinite(x)) return null;
  if (decimalen !== null && decimalen !== undefined) {
    /* Een opgegeven aantal is VAST: in een kolom met getallen onder elkaar moet
       de komma op dezelfde plek staan. */
    return x.toLocaleString('nl-NL', { minimumFractionDigits: decimalen, maximumFractionDigits: decimalen });
  }
  /* Automatisch: een heel getal zonder decimalen, een breuk onder 1 met ten
     hoogste twee (0,04 mag geen '0,0' worden), daartussen één, en boven 10
     geen — op een as leest 1.235 beter dan 1.234,56. Nullen aan het eind
     vallen weg, dus 0,5 blijft 0,5. */
  let max = 0;
  if (!Number.isInteger(x)) max = Math.abs(x) < 1 ? 2 : Math.abs(x) < 10 ? 1 : 0;
  return x.toLocaleString('nl-NL', { minimumFractionDigits: 0, maximumFractionDigits: max });
}

export function tekstBreedteMm(tekst, groottePt) {
  return String(tekst ?? '').length * Number(groottePt) * PT * TEKENBREEDTE_EM;
}

/** Hoeveel tekens er in een kolom passen. Minimaal zes, anders breekt het breken zelf. */
function tekensIn(breedteMm, groottePt) {
  return Math.max(6, Math.floor(Number(breedteMm) / (Number(groottePt) * PT * TEKENBREEDTE_EM)));
}

/**
 * Tekst in regels, want SVG breekt zelf niets af.
 *
 * Een woord dat breder is dan de kolom wordt met een koppelteken gesplitst, en
 * boven `maxRegels` eindigt de laatste regel op een ellips. Afkappen van
 * klanttekst is niet mooi, maar een toelichting die het kader uit loopt, staat
 * in de PDF over de volgende module heen.
 */
export function breekTekst(tekst, breedteMm, groottePt, maxRegels = 8) {
  const perRegel = tekensIn(breedteMm, groottePt);
  const regels = [];
  let huidig = '';
  for (const woord of String(tekst ?? '').trim().split(/\s+/).filter(Boolean)) {
    let w = woord;
    while (w.length > perRegel) {
      if (huidig) { regels.push(huidig); huidig = ''; }
      regels.push(`${w.slice(0, perRegel - 1)}-`);
      w = w.slice(perRegel - 1);
    }
    if (!huidig) huidig = w;
    else if (huidig.length + 1 + w.length <= perRegel) huidig += ` ${w}`;
    else { regels.push(huidig); huidig = w; }
  }
  if (huidig) regels.push(huidig);
  if (regels.length > maxRegels) {
    const laatste = regels[maxRegels - 1];
    return [...regels.slice(0, maxRegels - 1), `${laatste.slice(0, Math.max(1, perRegel - 1)).trimEnd()}…`];
  }
  return regels;
}

/** Eén regel die in een kolom moet passen. */
function kortTekst(s, breedteMm, groottePt) {
  const max = tekensIn(breedteMm, groottePt);
  const t = String(s ?? '');
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
}

/* ---------------------------------------------------------------- keuringen
   Elke keuring geeft dezelfde vorm terug: { ok, waarom, … }. `waarom` is de
   tekst die een module in zijn lege staat kan zetten. Zij staan hier
   geëxporteerd zodat de module de reden kan opvragen zonder de keuring over te
   schrijven; twee keuringen naast elkaar lopen altijd uit de pas. */

/**
 * Een reeks waarden die als lengte wordt getekend.
 * @returns {{ok:boolean, waarom:string|null, items?:object[], max?:number, som?:number}}
 */
export function keurReeks(reeksen, { maxDelen = null } = {}) {
  if (!Array.isArray(reeksen) || reeksen.length === 0) {
    return { ok: false, waarom: 'er zijn geen waarden om te tekenen' };
  }
  if (maxDelen && reeksen.length > maxDelen) {
    return {
      ok: false,
      waarom: `${reeksen.length} segmenten; boven ${maxDelen} zijn ze in druk niet meer te onderscheiden. Groepeer de kleinste eerst.`,
    };
  }
  const items = [];
  for (const r of reeksen) {
    const label = typeof r?.label === 'string' ? r.label.trim() : '';
    if (!label) {
      return { ok: false, waarom: 'een waarde zonder label; een staaf zonder label is geen gegeven' };
    }
    if (r?.waarde === null || r?.waarde === undefined || r?.waarde === '') {
      /* `Number(null)` is 0. Een ontbrekende waarde als nulstaaf tekenen is
         dezelfde fout die bronnen.mjs in zijn eerste regel verbiedt: onbekend
         is geen nulwaarde. */
      return { ok: false, waarom: `'${label}' heeft geen waarde; een ontbrekende waarde is geen nul` };
    }
    const ruw = r.waarde;
    const w = typeof ruw === 'number' || typeof ruw === 'string' ? Number(ruw) : NaN;
    if (!Number.isFinite(w)) {
      /* NaN of Infinity komt uit een rekenfout, niet uit een meting. Een
         grafiek die hem wegstreept, verbergt die fout; dus weigeren. */
      return { ok: false, waarom: `'${label}' heeft geen eindig getal als waarde (${String(r?.waarde)})` };
    }
    if (w < 0) {
      /* Deze vormen tekenen een HOEVEELHEID vanaf nul: m², kWh, kW, euro. Een
         negatieve hoeveelheid kan niet vanaf diezelfde nullijn worden
         getekend, en hem op nul klemmen zou een verkeerd getal bij een klant
         opleveren. Voor een saldo met twee richtingen hoort een andere vorm. */
      return { ok: false, waarom: `'${label}' is negatief (${String(r.waarde)}); deze grafiek tekent hoeveelheden vanaf nul` };
    }
    items.push({
      label, waarde: w,
      kleur: typeof r?.kleur === 'string' ? r.kleur : null,
      toelichting: typeof r?.toelichting === 'string' ? r.toelichting : null,
    });
  }
  const max = Math.max(...items.map((i) => i.waarde));
  const som = items.reduce((n, i) => n + i.waarde, 0);
  if (max === 0) {
    /* Alles nul is een geldige MEETUITKOMST, maar geen grafiek: zes staven van
       nul lengte is een lege pagina met een kader eromheen. De module zegt het
       in woorden. */
    return { ok: false, waarom: 'alle waarden zijn nul; dat is een uitkomst, maar geen grafiek' };
  }
  return { ok: true, waarom: null, items, max, som };
}

/** Kerncijfers: een getal met een eenheid en een label. */
export function keurKpis(kpis, { max = MAX_KPI, labelVerplicht = true } = {}) {
  if (!Array.isArray(kpis) || kpis.length === 0) {
    return { ok: false, waarom: 'er zijn geen kerncijfers' };
  }
  if (kpis.length > max) {
    return { ok: false, waarom: `${kpis.length} kerncijfers; boven ${max} past het grote getal niet meer in zijn kolom` };
  }
  const uit = [];
  for (const k of kpis) {
    const label = typeof k?.label === 'string' ? k.label.trim() : '';
    if (labelVerplicht && !label) {
      return { ok: false, waarom: 'een kerncijfer zonder label; een getal zonder label zegt niets' };
    }
    let tekst = null;
    if (typeof k?.waarde === 'number') {
      if (!Number.isFinite(k.waarde)) {
        return { ok: false, waarom: `kerncijfer '${label || '(zonder label)'}' is geen eindig getal (${String(k.waarde)})` };
      }
      tekst = getalNl(k.waarde, k.decimalen ?? null);
    } else if (typeof k?.waarde === 'string' && k.waarde.trim()) {
      /* Een al opgemaakte waarde mag: '> 2.000', 'niet vastgesteld'. Die komt
         uit een module die zijn eigen voorbehoud kent. */
      tekst = k.waarde.trim();
    } else {
      return { ok: false, waarom: `kerncijfer '${label || '(zonder label)'}' heeft geen waarde` };
    }
    uit.push({
      label, tekst,
      eenheid: typeof k?.eenheid === 'string' ? k.eenheid : '',
      toelichting: typeof k?.toelichting === 'string' ? k.toelichting : null,
    });
  }
  return { ok: true, waarom: null, kpis: uit };
}

/** De drie toestanden die een fase op een tijdlijn kan hebben. */
export const FASESTATUS = {
  gereed: { kleur: KLEUR.live, label: 'afgerond' },
  loopt: { kleur: KLEUR.blauw, label: 'loopt' },
  gepland: { kleur: KLEUR.slate400, label: 'gepland' },
};

export function keurFasen(fasen) {
  if (!Array.isArray(fasen) || fasen.length === 0) {
    return { ok: false, waarom: 'er zijn geen fasen' };
  }
  const uit = [];
  for (const f of fasen) {
    const label = typeof f?.label === 'string' ? f.label.trim() : '';
    if (!label) return { ok: false, waarom: 'een fase zonder label' };
    const status = f?.status === null || f?.status === undefined ? 'gepland' : String(f.status);
    if (!FASESTATUS[status]) {
      /* Een onbekende status stil als 'gepland' tekenen zou een afgeronde fase
         als toekomst laten lezen. Dat is een bewering over de werkelijkheid. */
      return { ok: false, waarom: `fase '${label}' heeft status '${status}'; alleen ${Object.keys(FASESTATUS).join(', ')} bestaan` };
    }
    uit.push({
      label, status,
      periode: typeof f?.periode === 'string' ? f.periode.trim() : '',
      toelichting: typeof f?.toelichting === 'string' ? f.toelichting.trim() : '',
    });
  }
  return { ok: true, waarom: null, fasen: uit };
}

export const NIVEAUS = ['laag', 'midden', 'hoog'];

export function keurMatrix(cellen) {
  if (!Array.isArray(cellen) || cellen.length === 0) {
    return { ok: false, waarom: 'er zijn geen kansen om te plaatsen' };
  }
  const uit = [];
  for (const c of cellen) {
    const label = typeof c?.label === 'string' ? c.label.trim() : '';
    if (!label) return { ok: false, waarom: 'een cel zonder label' };
    const impact = String(c?.impact ?? '').toLowerCase().trim();
    const haalbaarheid = String(c?.haalbaarheid ?? '').toLowerCase().trim();
    for (const [as, v] of [['impact', impact], ['haalbaarheid', haalbaarheid]]) {
      if (!NIVEAUS.includes(v)) {
        /* Een kans in de verkeerde cel is een verkeerd advies: rechtsboven
           betekent 'nu doen'. Dus geen terugval op een middenwaarde. */
        return { ok: false, waarom: `'${label}' heeft ${as} '${v || '(leeg)'}'; alleen ${NIVEAUS.join(', ')} bestaan` };
      }
    }
    uit.push({ label, impact, haalbaarheid });
  }
  return { ok: true, waarom: null, cellen: uit };
}

/* ------------------------------------------------------------------ schaal */

/**
 * De lengte van elke staaf in millimeter.
 *
 * `noemer` is standaard de grootste waarde (een staafgrafiek vult het kader
 * met zijn maximum) en voor een gestapelde staaf de SOM. Hier wordt niets
 * afgerond: de verhouding moet exact blijven en het afronden gebeurt pas bij
 * het serialiseren van de coördinaten.
 */
export function balkLengtes(waarden, lengteMm, noemer = null) {
  const L = maatOf(lengteMm, 'lengteMm');
  const getallen = Array.isArray(waarden) ? waarden : [];
  if (!getallen.length) throw new Error('balkLengtes: er zijn geen waarden');
  /* Strikt op het TYPE, niet op Number(): `Number(null)` en `Number('')` zijn
     0, en een ontbrekende waarde mag hier geen staaf van nul worden. Wie uit
     ruwe data komt, haalt eerst keurReeks() langs. */
  for (const w of getallen) {
    if (typeof w !== 'number' || !Number.isFinite(w) || w < 0) {
      throw new Error(`balkLengtes: '${String(w)}' is geen hoeveelheid; keur de reeks eerst met keurReeks()`);
    }
  }
  const n = noemer === null || noemer === undefined ? Math.max(...getallen) : Number(noemer);
  if (!Number.isFinite(n) || n <= 0) {
    throw new Error(`balkLengtes: de noemer moet positief en eindig zijn, niet '${String(n)}'`);
  }
  return getallen.map((w) => (w / n) * L);
}

/* ----------------------------------------------------------------- tekenen */

function kader(breedteMm, hoogteMm, ariaLabel, inhoud) {
  const w = u(breedteMm);
  const h = u(hoogteMm);
  /* width/height in mm én dezelfde getallen in de viewBox: zo is één
     gebruikerseenheid één millimeter. max-width houdt hem binnen een smallere
     kolom zonder dat de verhouding verandert. */
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"`
    + ` role="img" aria-label="${esc(ariaLabel)}"`
    + ` font-family="'Space Grotesk','Helvetica Neue',Arial,sans-serif"`
    + ` style="display:block;max-width:100%;height:auto">`
    + `<title>${esc(ariaLabel)}</title>${inhoud}</svg>`;
}

function tekst(x, y, s, { punten = 8, kleur = KLEUR.ink, gewicht = 400, anker = 'start', spatie = 0 } = {}) {
  return `<text x="${u(x)}" y="${u(y)}" font-size="${u(ptMm(punten))}" fill="${kleur}"`
    + (gewicht !== 400 ? ` font-weight="${gewicht}"` : '')
    + (anker !== 'start' ? ` text-anchor="${anker}"` : '')
    + (spatie ? ` letter-spacing="${u(spatie)}"` : '')  // in mm, want de eenheid is mm
    + `>${esc(s)}</text>`;
}

/**
 * Een getal met zijn eenheid erachter. De eenheid staat in een tspan en niet
 * in een eigen text-element: dan hoeft de breedte van het getal niet geschat
 * te worden en kan de eenheid er nooit bovenop vallen.
 */
function tekstMetStaart(x, y, hoofd, staart, { punten = 8, staartPunten = 7, kleur = KLEUR.ink, staartKleur = KLEUR.slate, gewicht = 400 } = {}) {
  return `<text x="${u(x)}" y="${u(y)}" font-size="${u(ptMm(punten))}" fill="${kleur}"`
    + (gewicht !== 400 ? ` font-weight="${gewicht}"` : '')
    + `>${esc(hoofd)}`
    + (staart ? `<tspan dx="${u(ptMm(staartPunten) * 0.3)}" font-size="${u(ptMm(staartPunten))}" fill="${staartKleur}" font-weight="400">${esc(staart)}</tspan>` : '')
    + '</text>';
}

function lijn(x1, y1, x2, y2, kleur = KLEUR.hairline, dikte = 0.25) {
  return `<line x1="${u(x1)}" y1="${u(y1)}" x2="${u(x2)}" y2="${u(y2)}" stroke="${kleur}" stroke-width="${u(dikte)}"/>`;
}

function vlak(x, y, b, h, { vul = KLEUR.paper, rand = null, radius = 0, dikte = 0.25 } = {}) {
  return `<rect x="${u(x)}" y="${u(y)}" width="${u(b)}" height="${u(h)}"`
    + (radius ? ` rx="${u(radius)}"` : '')
    + ` fill="${vul}"`
    + (rand ? ` stroke="${rand}" stroke-width="${u(dikte)}"` : '')
    + '/>';
}

/** De tekstbasislijn die een regel verticaal in een band van hoogte h centreert. */
function midBasis(y, h, punten) {
  return y + h / 2 + ptMm(punten) * 0.36;
}

function kleurVan(item, i) {
  return item.kleur || REEKSKLEUREN[i % REEKSKLEUREN.length];
}

/** Een grafiek die niet op een blad past, moet de MODULE splitsen — zie de kop. */
function toetsHoogte(hoogte, naam, hint) {
  if (hoogte > MAX_HOOGTE_MM) {
    throw new Error(`${naam}: deze grafiek wordt ${u(hoogte)} mm hoog en past niet op een blad (maximaal ${MAX_HOOGTE_MM} mm; ${hint}). Splits hem in de module — stil weglaten zou het gegeven uit het rapport laten verdwijnen.`);
  }
  return hoogte;
}

/** De hoogte die een grafiek zelf noemt, voor de bladverdeling van render.mjs. */
export function hoogteUitSvg(svg) {
  const m = /^<svg[^>]*\sheight="([0-9.]+)mm"/.exec(String(svg ?? ''));
  return m ? Number(m[1]) : null;
}

/* ============================================================== 1 · STAVEN */

/**
 * Liggende staven: één rij per waarde, label links, getal rechts.
 *
 * Liggend en niet staand, omdat een staande staaf zijn label kantelt of
 * afkapt. In een rapport dat één keer gelezen wordt, is een gekantelde as
 * duurder dan een centimeter papier.
 *
 * `hoogteMm` is een MINIMUM: de rijen rekken op tot die hoogte. Is de inhoud
 * hoger, dan groeit de grafiek — een afgekapte grafiek is erger dan een lange.
 */
export function staafGrafiek({
  titel = null, reeksen = [], eenheid = '',
  breedteMm = STANDAARD_BREEDTE_MM, hoogteMm = null, decimalen = null,
} = {}) {
  const W = maatOf(breedteMm, 'breedteMm');
  const k = keurReeks(reeksen);
  if (!k.ok) return null;

  const TITEL_PT = 9, LABEL_PT = 8, WAARDE_PT = 8;
  const BALK = 4.2;
  const RIJ_MIN = BALK + 2.9;
  const top = titel ? ptMm(TITEL_PT) * 2 : 1;
  const onder = 1.2;

  const waardeTekst = k.items.map((i) => {
    const g = getalNl(i.waarde, decimalen);
    return eenheid ? `${g} ${eenheid}` : g;
  });

  const labelKolom = Math.min(0.36 * W, 58);
  const waardeKolom = Math.min(0.30 * W, Math.max(...waardeTekst.map((t) => tekstBreedteMm(t, WAARDE_PT))) + 1.5);
  const balkRuimte = W - labelKolom - waardeKolom - 3;
  if (balkRuimte < 10) {
    throw new Error(`staafGrafiek: op ${u(W)} mm blijft na de labelkolom (${u(labelKolom)} mm) en de getalkolom (${u(waardeKolom)} mm) maar ${u(balkRuimte)} mm staaf over`);
  }

  const n = k.items.length;
  const rij = hoogteMm
    ? Math.max(RIJ_MIN, (maatOf(hoogteMm, 'hoogteMm') - top - onder) / n)
    : RIJ_MIN;
  const H = toetsHoogte(top + rij * n + onder, 'staafGrafiek', `${n} staven`);

  const x0 = labelKolom;
  const lengtes = balkLengtes(k.items.map((i) => i.waarde), balkRuimte);

  const stukken = [];
  if (titel) stukken.push(tekst(0, ptMm(TITEL_PT) * 1.05, titel, { punten: TITEL_PT, gewicht: 700 }));
  /* De nullijn. Zonder hem hangen de staven los en is niet te zien dat ze
     allemaal vanaf hetzelfde punt beginnen. */
  stukken.push(lijn(x0, top, x0, top + rij * n - (rij - BALK) / 2));

  k.items.forEach((it, i) => {
    const y = top + i * rij + (rij - BALK) / 2;
    stukken.push(tekst(x0 - 1.8, midBasis(y, BALK, LABEL_PT), kortTekst(it.label, labelKolom - 2.2, LABEL_PT),
      { punten: LABEL_PT, kleur: KLEUR.slate, anker: 'end' }));
    if (lengtes[i] > 0) {
      stukken.push(vlak(x0, y, lengtes[i], BALK, { vul: kleurVan(it, i), radius: 0.6 }));
    }
    stukken.push(tekst(W, midBasis(y, BALK, WAARDE_PT), waardeTekst[i],
      { punten: WAARDE_PT, gewicht: 600, anker: 'end' }));
  });

  const aria = `${titel || 'Staafgrafiek'} — ${k.items.map((it, i) => `${it.label}: ${waardeTekst[i]}`).join('; ')}`;
  return kader(W, H, aria, stukken.join(''));
}

/* ========================================================= 2 · GESTAPELDE STAAF */

/**
 * Eén staaf, verdeeld over zijn samenstelling, met een legenda eronder.
 * Voor een verdeling waarvan het TOTAAL de betekenis draagt: een dak van
 * 1.200 m² dat uiteenvalt in bruikbaar, obstakels en schaduw.
 *
 * De segmentbreedtes worden uit de exacte cumulatieve positie afgeleid en dan
 * pas afgerond, zodat de rechterrand van segment n gelijk is aan de
 * linkerrand van segment n+1. Elk segment los afronden geeft haarlijnnaden
 * van 0,001 mm die in de PDF als witte streepjes zichtbaar worden.
 */
export function gestapeldeStaaf({
  titel = null, delen = [], eenheid = '', totaalLabel = 'totaal',
  breedteMm = STANDAARD_BREEDTE_MM, decimalen = null,
} = {}) {
  const W = maatOf(breedteMm, 'breedteMm');
  const k = keurReeks(delen, { maxDelen: MAX_SEGMENTEN });
  if (!k.ok) return null;

  const TITEL_PT = 9, TOTAAL_PT = 8, LEG_PT = 7.5;
  const BALK = 8.5;
  const top = titel ? ptMm(TITEL_PT) * 2 : 1;
  const balkTop = top + (totaalLabel ? ptMm(TOTAAL_PT) * 1.7 : 0);

  const kolommen = k.items.length > 3 ? 2 : 1;
  const legRij = ptMm(LEG_PT) * 1.9;
  const legRijen = Math.ceil(k.items.length / kolommen);
  const H = toetsHoogte(balkTop + BALK + 3 + legRijen * legRij + 1, 'gestapeldeStaaf', `${k.items.length} segmenten`);

  /* Exacte grenzen, daarna afronden: zie de toelichting hierboven. */
  const grenzen = [0];
  let acc = 0;
  for (const it of k.items) { acc += it.waarde; grenzen.push((acc / k.som) * W); }

  const stukken = [];
  if (titel) stukken.push(tekst(0, ptMm(TITEL_PT) * 1.05, titel, { punten: TITEL_PT, gewicht: 700 }));
  if (totaalLabel) {
    /* Het totaal staat als ÉÉN rechts uitgelijnde tekst, zonder tspan voor de
       eenheid: een tspan schuift op vanaf het ankerpunt en loopt bij
       `text-anchor="end"` dus buiten het kader. */
    stukken.push(tekst(W, top + ptMm(TOTAAL_PT) * 1.05,
      `${totaalLabel}: ${getalNl(k.som, decimalen)}${eenheid ? ` ${eenheid}` : ''}`,
      { punten: TOTAAL_PT, gewicht: 600, anker: 'end' }));
  }

  k.items.forEach((it, i) => {
    const x = Math.round(grenzen[i] * 1000) / 1000;
    const b = (Math.round(grenzen[i + 1] * 1000) / 1000) - x;
    if (b > 0) stukken.push(vlak(x, balkTop, b, BALK, { vul: kleurVan(it, i) }));
  });

  const legBreedte = W / kolommen;
  k.items.forEach((it, i) => {
    const kol = Math.floor(i / legRijen);
    const rij = i % legRijen;
    const x = kol * legBreedte;
    const y = balkTop + BALK + 3 + rij * legRij;
    const basis = midBasis(y, legRij, LEG_PT);
    const deel = (it.waarde / k.som) * 100;
    stukken.push(vlak(x, y + legRij / 2 - 1.2, 2.4, 2.4, { vul: kleurVan(it, i), radius: 0.4 }));
    stukken.push(tekst(x + 3.4, basis, kortTekst(it.label, legBreedte - 30, LEG_PT), { punten: LEG_PT, kleur: KLEUR.slate }));
    stukken.push(tekst(x + legBreedte - 1.5, basis,
      `${getalNl(it.waarde, decimalen)}${eenheid ? ` ${eenheid}` : ''} · ${getalNl(deel, deel > 0 && deel < 10 ? 1 : 0)}%`,
      { punten: LEG_PT, gewicht: 600, anker: 'end' }));
  });

  const aria = `${titel || 'Verdeling'} — ${k.items.map((it) => `${it.label}: ${getalNl(it.waarde, decimalen)}${eenheid ? ` ${eenheid}` : ''}`).join('; ')}`;
  return kader(W, H, aria, stukken.join(''));
}

/* =============================================================== 3 · DONUT */

/**
 * Een ring met een kerngetal in het midden en een legenda ernaast.
 *
 * De segmenten zijn geen path-bogen maar één cirkel per segment met
 * `stroke-dasharray` en een rotatie naar zijn startpunt. Dat scheelt de
 * boogmathematiek én de twee randgevallen die daar in zitten: een segment van
 * 100% (grote boog die op zijn eigen beginpunt eindigt) en een segment van 0%.
 * De streepuiteinden blijven `butt`, dus een segment van nul tekent niets.
 */
export function donut({
  titel = null, delen = [], kern = null, eenheid = '',
  breedteMm = STANDAARD_BREEDTE_MM, decimalen = null,
} = {}) {
  const W = maatOf(breedteMm, 'breedteMm');
  const k = keurReeks(delen, { maxDelen: MAX_SEGMENTEN });
  if (!k.ok) return null;
  let kernOk = null;
  if (kern) {
    const kk = keurKpis([kern], { max: 1, labelVerplicht: false });
    if (!kk.ok) return null;
    [kernOk] = kk.kpis;
  }

  const TITEL_PT = 9, LEG_PT = 7.5, KERN_LABEL_PT = 7;
  const top = titel ? ptMm(TITEL_PT) * 2 : 1;

  const d = Math.min(46, 0.4 * W);
  const dikte = d * 0.26;
  const r = (d - dikte) / 2;
  const cx = d / 2;
  const cy = top + d / 2;
  const omtrek = 2 * Math.PI * r;
  const gat = d - 2 * dikte;

  const legRij = ptMm(LEG_PT) * 1.9;
  const legX = d + 6;
  const legBreedte = W - legX;
  if (legBreedte < 30) {
    throw new Error(`donut: op ${u(W)} mm blijft naast de ring maar ${u(legBreedte)} mm legenda over`);
  }
  const legHoogte = k.items.length * legRij;
  const H = toetsHoogte(Math.max(top + d, top + legHoogte) + 1.2, 'donut', `${k.items.length} segmenten`);

  const stukken = [];
  if (titel) stukken.push(tekst(0, ptMm(TITEL_PT) * 1.05, titel, { punten: TITEL_PT, gewicht: 700 }));

  /* De onderlegger. Zichtbaar is hij alleen op de naden tussen de segmenten;
     daar valt hij niet als wit gat op. */
  stukken.push(`<circle cx="${u(cx)}" cy="${u(cy)}" r="${u(r)}" fill="none" stroke="${KLEUR.canvasLow}" stroke-width="${u(dikte)}"/>`);

  let fractie = 0;
  k.items.forEach((it, i) => {
    const deel = it.waarde / k.som;
    const lengte = deel * omtrek;
    if (lengte > 0) {
      stukken.push(`<circle cx="${u(cx)}" cy="${u(cy)}" r="${u(r)}" fill="none" stroke="${kleurVan(it, i)}"`
        + ` stroke-width="${u(dikte)}" stroke-dasharray="${u(lengte)} ${u(omtrek - lengte)}"`
        + ` transform="rotate(${u(-90 + fractie * 360)} ${u(cx)} ${u(cy)})"/>`);
    }
    fractie += deel;
  });

  if (kernOk) {
    /* Het kerngetal moet IN het gat passen. Past het bij 7 pt nog niet, dan
       wordt er niets kleiner gemaakt maar geweigerd: een kerngetal dat over de
       ring heen loopt, is onleesbaar en een kleiner font mag niet. */
    const ruimte = gat * 0.92;
    const tekens = Math.max(1, kernOk.tekst.length + (kernOk.eenheid ? kernOk.eenheid.length + 1 : 0));
    const punten = Math.min(14, ruimte / (tekens * TEKENBREEDTE_EM * PT));
    if (punten < MIN_PT) {
      throw new Error(`donut: het kerngetal '${kernOk.tekst}' past bij ${MIN_PT} pt niet in een gat van ${u(gat)} mm; maak de grafiek breder of kort het getal in`);
    }
    const metLabel = kernOk.label ? ptMm(KERN_LABEL_PT) * 0.9 : 0;
    stukken.push(`<text x="${u(cx)}" y="${u(cy + ptMm(punten) * 0.36 - metLabel)}" font-size="${u(ptMm(punten))}"`
      + ` fill="${KLEUR.blauw700}" font-weight="700" text-anchor="middle">${esc(kernOk.tekst)}`
      + (kernOk.eenheid ? `<tspan dx="${u(ptMm(MIN_PT) * 0.3)}" font-size="${u(ptMm(MIN_PT))}" fill="${KLEUR.slate}" font-weight="400">${esc(kernOk.eenheid)}</tspan>` : '')
      + '</text>');
    if (kernOk.label) {
      stukken.push(tekst(cx, cy + ptMm(punten) * 0.36 + ptMm(KERN_LABEL_PT) * 1.25, kortTekst(kernOk.label, gat, KERN_LABEL_PT),
        { punten: KERN_LABEL_PT, kleur: KLEUR.slate400, anker: 'middle' }));
    }
  }

  const legTop = top + Math.max(0, (d - legHoogte) / 2);
  k.items.forEach((it, i) => {
    const y = legTop + i * legRij;
    const basis = midBasis(y, legRij, LEG_PT);
    const deel = (it.waarde / k.som) * 100;
    stukken.push(vlak(legX, y + legRij / 2 - 1.2, 2.4, 2.4, { vul: kleurVan(it, i), radius: 0.4 }));
    stukken.push(tekst(legX + 3.4, basis, kortTekst(it.label, legBreedte - 32, LEG_PT), { punten: LEG_PT, kleur: KLEUR.slate }));
    stukken.push(tekst(W, basis,
      `${getalNl(it.waarde, decimalen)}${eenheid ? ` ${eenheid}` : ''} · ${getalNl(deel, deel > 0 && deel < 10 ? 1 : 0)}%`,
      { punten: LEG_PT, gewicht: 600, anker: 'end' }));
  });

  const aria = `${titel || 'Verdeling'} — ${k.items.map((it) => `${it.label}: ${getalNl((it.waarde / k.som) * 100, 0)}%`).join('; ')}`;
  return kader(W, H, aria, stukken.join(''));
}

/* ============================================================= 4 · TIJDLIJN */

/**
 * Een roadmap: fasen op een verticale rail.
 *
 * Verticaal en niet horizontaal. Een horizontale tijdlijn met vijf fasen geeft
 * op 178 mm kolommen van 35 mm; bij 8 pt is dat volgens `tekensIn()` ongeveer
 * twintig tekens per regel, en een fasenaam met een periode en een toelichting
 * wordt dan een smalle koker van zes regels onder elkaar. Verticaal heeft elke
 * fase de volle bladbreedte en breekt er niets.
 */
export function tijdlijn({
  titel = null, fasen = [], breedteMm = STANDAARD_BREEDTE_MM,
} = {}) {
  const W = maatOf(breedteMm, 'breedteMm');
  const k = keurFasen(fasen);
  if (!k.ok) return null;

  const TITEL_PT = 9, LABEL_PT = 8.5, PERIODE_PT = 7.5, TOEL_PT = 7.5;
  const top = titel ? ptMm(TITEL_PT) * 2 : 1;
  const RAIL = 2.2;
  const STIP = 1.5;
  const TEKST_X = RAIL + 4.4;
  const tekstBreedte = W - TEKST_X;
  if (tekstBreedte < 30) throw new Error(`tijdlijn: op ${u(W)} mm blijft maar ${u(tekstBreedte)} mm tekstkolom over`);

  const regelH = ptMm(TOEL_PT) * 1.42;
  const blokken = k.fasen.map((f) => {
    const toel = f.toelichting ? breekTekst(f.toelichting, tekstBreedte, TOEL_PT, 4) : [];
    const hoogte = ptMm(LABEL_PT) * 1.5 + (f.periode ? ptMm(PERIODE_PT) * 1.4 : 0) + toel.length * regelH + 3.2;
    return { ...f, toel, hoogte };
  });
  const H = toetsHoogte(top + blokken.reduce((n, b) => n + b.hoogte, 0) + 0.8, 'tijdlijn', `${blokken.length} fasen`);

  const stukken = [];
  if (titel) stukken.push(tekst(0, ptMm(TITEL_PT) * 1.05, titel, { punten: TITEL_PT, gewicht: 700 }));
  /* De rail loopt van de eerste tot de laatste stip en niet door tot de
     onderrand: een lijn die onder de laatste fase doorloopt, suggereert een
     fase die er niet is. */
  const eersteStip = top + ptMm(LABEL_PT) * 0.95;
  const laatsteStip = top + blokken.slice(0, -1).reduce((n, b) => n + b.hoogte, 0) + ptMm(LABEL_PT) * 0.95;
  if (blokken.length > 1) stukken.push(lijn(RAIL, eersteStip, RAIL, laatsteStip, KLEUR.hairline, 0.5));

  let y = top;
  for (const b of blokken) {
    const basis = y + ptMm(LABEL_PT) * 1.1;
    stukken.push(`<circle cx="${u(RAIL)}" cy="${u(y + ptMm(LABEL_PT) * 0.95)}" r="${u(STIP)}" fill="${FASESTATUS[b.status].kleur}"/>`);
    stukken.push(tekst(TEKST_X, basis, b.label, { punten: LABEL_PT, gewicht: 700 }));
    let ry = basis;
    if (b.periode) {
      ry += ptMm(PERIODE_PT) * 1.4;
      stukken.push(tekst(TEKST_X, ry, `${b.periode} · ${FASESTATUS[b.status].label}`,
        { punten: PERIODE_PT, kleur: b.status === 'gepland' ? KLEUR.slate400 : KLEUR.blauw700, gewicht: 600 }));
    }
    for (const regel of b.toel) {
      ry += regelH;
      stukken.push(tekst(TEKST_X, ry, regel, { punten: TOEL_PT, kleur: KLEUR.slate }));
    }
    y += b.hoogte;
  }

  const aria = `${titel || 'Tijdlijn'} — ${k.fasen.map((f) => `${f.label}${f.periode ? ` (${f.periode})` : ''}`).join('; ')}`;
  return kader(W, H, aria, stukken.join(''));
}

/* ========================================================= 5 · KANSENMATRIX */

/**
 * Impact (verticaal) tegen haalbaarheid (horizontaal), negen cellen.
 *
 * De rijhoogte volgt de inhoud per rij, de kolombreedte is vast. Een vaste
 * celhoogte zou of papier verspillen of labels afkappen, en rechtsboven
 * — hoge impact, hoge haalbaarheid — is de cel waar het advies in staat.
 */
/* ============================================================================
   6 · DE GEBIEDSKAART — DE EERSTE GEOGRAFISCHE VORM IN DIT BESTAND
   ----------------------------------------------------------------------------
   §29 noemt "Geografische visualisaties" als een onderdeel dat verbeterd moet
   worden. Gemeten op 3 december 2026: dit bestand kende zes grafiekvormen en
   geen van de zes was geografisch; `render.mjs` kende tien bloksoorten en geen
   kaart; het woord `polygoon` bestond in scripts/rapport uitsluitend als
   WFS-zoekfilter (adapters/bag-aggregatie.mjs), nooit als beeld. Een gebied
   werd dus met getallen beschreven en nooit getekend.

   DE INVOER IS DE GEOMETRIE ZOALS DE BRON HEM GEEFT, en dat is geen keuze.
   `cbsGebied({metGeometrie:true})` levert GeoJSON `Polygon` of `MultiPolygon`
   met coördinaten in RD — EPSG:28992, meters — want `?crs=…/28992` staat daar
   op standaard. Wie hier graden zou verwachten, tekent een kaart die 180 graden
   breed en 50 graden hoog heet en als een streep uitkomt.

   DRIE DINGEN DIE EEN RD-KAART MOET DOEN, en alle drie zijn een rekenstap en
   geen opmaak:

   1 · DE Y-AS KLAPT OM. In RD groeit y naar het NOORDEN, in SVG naar
       BENEDEN. Zonder die omklap staat Nederland op zijn kop, en dat is het
       soort fout die in een PDF niemand meer terugdraait.
   2 · ÉÉN SCHAAL VOOR BEIDE ASSEN. Een gemeente die 12 km breed en 8 km hoog
       is, moet 12 bij 8 blijven. Twee schalen vullen het kader netjes en
       vervormen de vorm; dan is het geen kaart meer maar een vlek.
   3 · DE RINGEN BLIJVEN RINGEN. Een `MultiPolygon` draagt eilanden én gaten
       (de tweede en volgende ring van een polygoon is een gat). Met
       `fill-rule="evenodd"` in ÉÉN pad blijven de gaten gaten; als los
       opgevulde vlakken zou een gat als eiland worden ingekleurd.

   WAT DEZE KAART NIET IS. Er staat geen ondergrond, geen wegennet en geen
   plaatsnaam onder: die zouden uit een bron komen waarvan in deze repository
   geen gebruiksrecht is gemeten. Wat er staat is de GRENS die de getallen in
   de gebiedsmodule bepaalt — elk getal daar gaat over de panden binnen deze
   lijn — en, optioneel, punten die de aanroeper zelf heeft gemeten.

   NULL BIJ DATA, WERPEN BIJ EEN AANROEPFOUT, net als de vijf vormen hierboven:
   een geometrie die geen vlak is, een lege ring of een punt-vormige omvang
   geeft `null`; een onzinnige `breedteMm` of een kaart die niet op een blad
   past, gooit.
   ========================================================================== */

/** Alle ringen van een GeoJSON Polygon of MultiPolygon, als vlakke lijst. */
function ringenVan(geo) {
  if (geo?.type === 'Polygon' && Array.isArray(geo.coordinates)) return geo.coordinates;
  if (geo?.type === 'MultiPolygon' && Array.isArray(geo.coordinates)) {
    return geo.coordinates.flatMap((p) => (Array.isArray(p) ? p : []));
  }
  return null;
}

/**
 * Keurt een geometrie op tekenbaarheid. Dezelfde vorm als `keurReeks()`: de
 * module kan met dezelfde keuring een eerlijke lege staat met de REDEN zetten,
 * zodat die lege staat niets anders kan zeggen dan waarop is geweigerd.
 *
 * @returns {{ok: boolean, waarom?: string, ringen?: number[][][],
 *            omvang?: {minX: number, minY: number, maxX: number, maxY: number}}}
 */
export function keurGeometrie(geo) {
  const ringen = ringenVan(geo);
  if (!ringen) {
    return {
      ok: false,
      waarom: `geometrietype '${geo?.type || 'onbekend'}' is geen vlak; verwacht Polygon of MultiPolygon`,
    };
  }
  const schoon = [];
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const ring of ringen) {
    if (!Array.isArray(ring) || ring.length < 4) continue;
    const punten = [];
    for (const p of ring) {
      const x = Array.isArray(p) ? Number(p[0]) : NaN;
      const y = Array.isArray(p) ? Number(p[1]) : NaN;
      /* `Number.isFinite` EN NIET `!isNaN`: Infinity glipt door elke
         vergelijking en zou de omvang oneindig maken, waarna elke schaal nul
         wordt en de kaart een leeg kader is. */
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      punten.push([x, y]);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    if (punten.length >= 4) schoon.push(punten);
  }
  if (!schoon.length) {
    return { ok: false, waarom: 'geen enkele ring draagt vier bruikbare punten' };
  }
  const breedte = maxX - minX;
  const hoogte = maxY - minY;
  if (!(breedte > 0) || !(hoogte > 0)) {
    return {
      ok: false,
      waarom: `de omvang is ${u(breedte)} bij ${u(hoogte)} eenheden; een lijn of een punt is geen gebied`,
    };
  }
  return { ok: true, ringen: schoon, omvang: { minX, minY, maxX, maxY } };
}

/**
 * De grens van een gebied als SVG, met optioneel gemeten punten erin.
 *
 * @param {object} o
 * @param {string|null} [o.titel]
 * @param {object} o.geometrie   GeoJSON Polygon of MultiPolygon in RD (EPSG:28992)
 * @param {{x: number, y: number, label?: string}[]} [o.punten]  in dezelfde RD-eenheden
 * @param {string|null} [o.voet] één regel onder de kaart, bijvoorbeeld de bron
 * @param {number} [o.breedteMm]
 * @param {number} [o.maxHoogteMm]
 * @returns {string|null}
 */
export function gebiedskaart({
  titel = null, geometrie = null, punten = [], voet = null,
  breedteMm = STANDAARD_BREEDTE_MM, maxHoogteMm = 96,
} = {}) {
  const W = maatOf(breedteMm, 'breedteMm');
  const maxH = maatOf(maxHoogteMm, 'maxHoogteMm');
  const k = keurGeometrie(geometrie);
  if (!k.ok) return null;

  const TITEL_PT = 9; const VOET_PT = 7.5; const PUNT_PT = 7;
  const top = titel ? ptMm(TITEL_PT) * 2 : 1;
  const voetRegels = voet ? breekTekst(voet, W, VOET_PT, 3) : [];
  const voetH = voetRegels.length ? 1.5 + voetRegels.length * ptMm(VOET_PT) * 1.35 : 0;

  const { minX, minY, maxX, maxY } = k.omvang;
  const gW = maxX - minX;
  const gH = maxY - minY;

  /* ÉÉN SCHAAL VOOR BEIDE ASSEN — punt 2 in de kop. De kaart vult de breedte,
     tenzij zij daarmee hoger wordt dan het kaartvlak mag zijn; dan bepaalt de
     hoogte de schaal en blijft er wit naast. Wit naast een kaart is goedkoper
     dan een vervormde kaart. */
  const vlakMax = maxH - top - voetH;
  if (vlakMax < 20) {
    throw new Error(`gebiedskaart: op ${u(maxH)} mm blijft na de titel en de voet maar ${u(vlakMax)} mm kaart over`);
  }
  const schaal = Math.min(W / gW, vlakMax / gH);
  const kaartB = gW * schaal;
  const kaartH = gH * schaal;
  const dx = (W - kaartB) / 2;
  const H = toetsHoogte(top + kaartH + voetH, 'gebiedskaart', `${k.ringen.length} ringen`);

  /* DE Y-AS KLAPT OM — punt 1 in de kop. */
  const px = (x) => dx + (x - minX) * schaal;
  const py = (y) => top + (maxY - y) * schaal;

  /* ÉÉN PAD MET `fill-rule="evenodd"` — punt 3 in de kop, zodat een gat een
     gat blijft. */
  const pad = k.ringen
    .map((ring) => `M${ring.map(([x, y], i) => `${i ? 'L' : ''}${u(px(x))} ${u(py(y))}`).join(' ')}Z`)
    .join('');

  const stukken = [];
  if (titel) stukken.push(tekst(0, ptMm(TITEL_PT) * 1.05, titel, { punten: TITEL_PT, gewicht: 700 }));
  stukken.push(
    `<path d="${pad}" fill="${KLEUR.canvasLow}" fill-rule="evenodd"`
    + ` stroke="${KLEUR.blauw}" stroke-width="0.4" stroke-linejoin="round"/>`,
  );

  /* DE PUNTEN BUITEN DE OMVANG WORDEN NIET GETEKEND en ook niet stil
     binnengeschoven: een stip op de rand van het kader zou lezen als een pand
     aan de gemeentegrens. */
  const binnen = (punten || []).filter((p) => Number.isFinite(p?.x) && Number.isFinite(p?.y)
    && p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY);
  for (const p of binnen) {
    stukken.push(`<circle cx="${u(px(p.x))}" cy="${u(py(p.y))}" r="1" fill="${KLEUR.blauw700}"/>`);
    if (p.label) {
      stukken.push(tekst(px(p.x) + 1.6, py(p.y) + ptMm(PUNT_PT) * 0.36, kortTekst(p.label, 40, PUNT_PT),
        { punten: PUNT_PT, kleur: KLEUR.slate }));
    }
  }

  voetRegels.forEach((regel, i) => {
    stukken.push(tekst(0, top + kaartH + 1.5 + (i + 1) * ptMm(VOET_PT) * 1.35, regel,
      { punten: VOET_PT, kleur: KLEUR.slate400 }));
  });

  const aria = `${titel || 'Gebiedskaart'} — de grens van het gebied, `
    + `${u(gW / 1000)} bij ${u(gH / 1000)} kilometer`
    + (binnen.length ? `, met ${binnen.length} gemeten ${binnen.length === 1 ? 'punt' : 'punten'}` : '');
  return kader(W, H, aria, stukken.join(''));
}

export function kansenMatrix({
  titel = null, cellen = [], breedteMm = STANDAARD_BREEDTE_MM, asLabels = {},
} = {}) {
  const W = maatOf(breedteMm, 'breedteMm');
  const k = keurMatrix(cellen);
  if (!k.ok) return null;

  const xAs = typeof asLabels.x === 'string' ? asLabels.x : 'Haalbaarheid';
  const yAs = typeof asLabels.y === 'string' ? asLabels.y : 'Impact';
  const TITEL_PT = 9, AS_PT = 7.5, CEL_PT = 7.5;
  const top = titel ? ptMm(TITEL_PT) * 2 : 1;
  const LINKS = 15.5;   // 4 mm gekantelde astitel + 11,5 mm niveaunamen
  const ONDER = 9.8;    // niveaunamen + astitel onder de matrix
  const kolom = (W - LINKS) / 3;
  if (kolom < 18) throw new Error(`kansenMatrix: op ${u(W)} mm wordt een kolom ${u(kolom)} mm en past er geen label in`);

  const regelH = ptMm(CEL_PT) * 1.38;
  /* Per cel de regels, met een opsommingsteken op de eerste regel van elk
     label zodat twee kansen in dezelfde cel niet aan elkaar vast lezen. */
  const inhoud = new Map();
  for (const c of k.cellen) {
    const sleutel = `${c.impact}|${c.haalbaarheid}`;
    const regels = inhoud.get(sleutel) || [];
    const gebroken = breekTekst(c.label, kolom - 5.4, CEL_PT, 3);
    gebroken.forEach((r, i) => regels.push({ tekst: i === 0 ? `• ${r}` : r, indent: i === 0 ? 0 : 1.9 }));
    inhoud.set(sleutel, regels);
  }

  const rijen = ['hoog', 'midden', 'laag'];  // hoge impact bovenaan
  const rijHoogtes = rijen.map((impact) => {
    const meeste = Math.max(...NIVEAUS.map((h) => (inhoud.get(`${impact}|${h}`) || []).length));
    return Math.max(13, meeste * regelH + 3.6);
  });
  const matrixHoogte = rijHoogtes.reduce((a, b) => a + b, 0);
  const H = toetsHoogte(top + matrixHoogte + ONDER, 'kansenMatrix', `${k.cellen.length} kansen`);

  const stukken = [];
  if (titel) stukken.push(tekst(0, ptMm(TITEL_PT) * 1.05, titel, { punten: TITEL_PT, gewicht: 700 }));

  let y = top;
  rijen.forEach((impact, ri) => {
    const h = rijHoogtes[ri];
    stukken.push(tekst(LINKS - 2, midBasis(y, h, AS_PT), impact,
      { punten: AS_PT, kleur: KLEUR.slate400, anker: 'end' }));
    NIVEAUS.forEach((haalbaarheid, ci) => {
      const x = LINKS + ci * kolom;
      const nu = impact === 'hoog' && haalbaarheid === 'hoog';
      stukken.push(vlak(x + 0.5, y + 0.5, kolom - 1, h - 1, {
        vul: nu ? KLEUR.canvasLow : KLEUR.paper,
        rand: nu ? KLEUR.blauw200 : KLEUR.hairline,
        radius: 1.2,
      }));
      const regels = inhoud.get(`${impact}|${haalbaarheid}`) || [];
      regels.forEach((r, i) => {
        stukken.push(tekst(x + 2.2 + r.indent, y + 3.4 + i * regelH, r.tekst,
          { punten: CEL_PT, kleur: nu ? KLEUR.ink : KLEUR.slate }));
      });
    });
    y += h;
  });

  NIVEAUS.forEach((h, ci) => {
    stukken.push(tekst(LINKS + ci * kolom + kolom / 2, top + matrixHoogte + ptMm(AS_PT) * 1.35, h,
      { punten: AS_PT, kleur: KLEUR.slate400, anker: 'middle' }));
  });
  stukken.push(tekst(LINKS + (W - LINKS) / 2, top + matrixHoogte + ptMm(AS_PT) * 2.9, xAs,
    { punten: AS_PT, kleur: KLEUR.ink, gewicht: 600, anker: 'middle' }));
  /* De gekantelde astitel. rotate() om zijn eigen ankerpunt, zodat de tekst
     langs de linkerrand loopt en niet in de eerste kolom. */
  stukken.push(`<text transform="rotate(-90 ${u(3)} ${u(top + matrixHoogte / 2)})" x="${u(3)}" y="${u(top + matrixHoogte / 2)}"`
    + ` font-size="${u(ptMm(AS_PT))}" fill="${KLEUR.ink}" font-weight="600" text-anchor="middle">${esc(yAs)}</text>`);

  const aria = `${titel || 'Kansenmatrix'} — ${k.cellen.map((c) => `${c.label}: impact ${c.impact}, haalbaarheid ${c.haalbaarheid}`).join('; ')}`;
  return kader(W, H, aria, stukken.join(''));
}

/* ============================================================== 6 · KPI-RIJ */

/**
 * Twee tot vier kerngetallen op een rij, met label en eenheid.
 *
 * Het getal staat in --ve-blue-700 en niet in het accentblauw: render.mjs zet
 * `.reken li.nadruk .get` op dezelfde kleur, en twee tinten blauw voor
 * hetzelfde soort nadruk in één document is er een te veel.
 */
export function kpiRij({ kpis = [], breedteMm = STANDAARD_BREEDTE_MM } = {}) {
  const W = maatOf(breedteMm, 'breedteMm');
  const k = keurKpis(kpis, { max: MAX_KPI });
  if (!k.ok) return null;

  const GETAL_PT = 17, EENHEID_PT = 9, LABEL_PT = 7.5, TOEL_PT = 7;
  const kolom = W / k.kpis.length;
  if (kolom < 28) throw new Error(`kpiRij: op ${u(W)} mm wordt een kolom ${u(kolom)} mm en past een groot getal niet`);

  const top = 1;
  const getalBasis = top + ptMm(GETAL_PT) * 0.92;
  const labelBasis = getalBasis + ptMm(LABEL_PT) * 2;
  const regelH = ptMm(TOEL_PT) * 1.4;
  const toelichtingen = k.kpis.map((x) => (x.toelichting ? breekTekst(x.toelichting, kolom - 4, TOEL_PT, 3) : []));
  const meeste = Math.max(0, ...toelichtingen.map((t) => t.length));
  const H = toetsHoogte(labelBasis + (meeste ? 1 + meeste * regelH : 0) + 1.6, 'kpiRij', `${k.kpis.length} kerncijfers`);

  const stukken = [];
  k.kpis.forEach((kpi, i) => {
    const x = i * kolom + (i === 0 ? 0 : 3);
    if (i > 0) stukken.push(lijn(i * kolom, top, i * kolom, H - 1));
    stukken.push(tekstMetStaart(x, getalBasis, kpi.tekst, kpi.eenheid,
      { punten: GETAL_PT, staartPunten: EENHEID_PT, kleur: KLEUR.blauw700, gewicht: 700 }));
    /* Het label in kapitalen, net als de tabelkop in render.mjs. Via JS en niet
       via text-transform: een CSS-eigenschap die in de printketen uitvalt zou
       hier stil een ander letterbeeld geven. */
    stukken.push(tekst(x, labelBasis, kpi.label.toLocaleUpperCase('nl-NL'),
      { punten: LABEL_PT, kleur: KLEUR.slate400, gewicht: 600, spatie: 0.04 }));
    toelichtingen[i].forEach((regel, ri) => {
      stukken.push(tekst(x, labelBasis + 1 + (ri + 1) * regelH, regel, { punten: TOEL_PT, kleur: KLEUR.slate }));
    });
  });

  const aria = `Kerncijfers — ${k.kpis.map((kpi) => `${kpi.label}: ${kpi.tekst}${kpi.eenheid ? ` ${kpi.eenheid}` : ''}`).join('; ')}`;
  return kader(W, H, aria, stukken.join(''));
}
