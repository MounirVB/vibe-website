/* ============================================================================
   REPORT ENGINE — PDF
   ----------------------------------------------------------------------------
   Chrome headless met `--print-to-pdf`, en geen enkele externe afhankelijkheid:
   er komt geen puppeteer en geen playwright bij. De keten moet in de CI kunnen
   draaien zonder dat er 300 MB browser wordt gedownload.

   `--print-to-pdf` volgt het `@page`-formaat uit het document, en dat is
   precies waarom de renderer `@page{size:A4;margin:0}` zet. Het resultaat
   wordt NAGEMETEN: `meetPdf()` leest de MediaBox en de fonttypes uit het
   bestand. Een PDF die Letter blijkt, of waarvan de letters als Type 3 zijn
   ingebed, is een FOUT en geen detail — Type 3 betekent dat de tekst niet
   doorzoekbaar en niet selecteerbaar is.
   ========================================================================== */
import { execFile, execFileSync } from 'node:child_process';
import { readFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { promisify } from 'node:util';
import { dirname, join, delimiter } from 'node:path';
import { tmpdir } from 'node:os';

const uitvoer = promisify(execFile);

const KANDIDATEN = [
  process.env.CHROME_PAD,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

/* ══ EEN VAST PAD IS IN EEN CONTAINER NIET GENOEG, EN DAT IS GEMETEN ════════
   8 december 2026, op de echte productiedienst. `vindBrowser()` gaf daar null,
   en het gevolg reikte tot de bezoeker: de rapportage kwam GEREED ZONDER PDF,
   `/r/<id>` levert alleen een PDF, dus er was geen ondertekende link in de
   pagina en geen knop in de e-mail. "Uw rapportage is klaar" zonder enige
   manier om haar te openen.

   EN DE EERSTE REPARATIE MAAKTE HET ERGER, wat hier hoort te staan.
   `NIXPACKS_APT_PKGS=chromium` zette wél `/usr/bin/chromium-browser` neer, dus
   `vindBrowser()` vond een pad — maar de rapportage MISLUKTE daarna met:

     Command '/usr/bin/chromium-browser' requires the chromium snap to be
     installed. Please install it with: snap install chromium

   Het apt-pakket van Ubuntu is een SNAP-OMLEIDING en geen browser, en snap
   draait niet in een container. Een bestaand pad is dus geen bewijs dat er een
   browser IS; dat was de stille aanname onder `existsSync`.

   WAT ER NU BIJ KOMT, en waarom in deze volgorde:
     1 de vaste paden hierboven — onveranderd, want op macOS en op een gewone
       Linux-installatie zijn die het snelst en het meest voorspelbaar;
     2 DE NAMEN OP $PATH. In een nixpacks- of nixcontainer staat de browser in
       /nix/store met een onvoorspelbare hash en is hij alleen via PATH te
       vinden. Zonder deze stap is `NIXPACKS_PKGS=chromium` onbruikbaar.

   DE SNAP-OMLEIDING WORDT HERKEND EN OVERGESLAGEN. Een kandidaat telt alleen
   als hij `--version` beantwoordt; de snapshim geeft daar een niet-nul
   exitcode op. Zo kan een pad dat bestaat maar niet werkt deze functie niet
   meer om de tuin leiden — en dat is precies het verschil tussen de eerste
   reparatie en deze.

   DE UITKOMST WORDT ÉÉN KEER BEPAALD en daarna onthouden: deze functie wordt
   per rapportage aangeroepen en een `--version` per keer is zonde. */
const NAMEN_OP_PATH = ['google-chrome-stable', 'google-chrome', 'chromium', 'chromium-browser'];

/** Werkt deze kandidaat echt? Een snapshim bestaat wél en start niet. */
function startbaar(pad) {
  try {
    execFileSync(pad, ['--version'], { stdio: 'ignore', timeout: 15000 });
    return true;
  } catch {
    return false;
  }
}

function zoekOpPath(naam) {
  const mappen = String(process.env.PATH || '').split(delimiter).filter(Boolean);
  for (const map of mappen) {
    const kandidaat = join(map, naam);
    if (existsSync(kandidaat)) return kandidaat;
  }
  return null;
}

let browserKas;
export function vindBrowser() {
  if (browserKas !== undefined) return browserKas;
  const alle = [...KANDIDATEN, ...NAMEN_OP_PATH.map(zoekOpPath).filter(Boolean)];
  browserKas = alle.find((p) => existsSync(p) && startbaar(p)) || null;
  return browserKas;
}

/* A4 in PostScript-punten. 210 mm = 595,276 pt, 297 mm = 841,890 pt.
   De paginahoogte wordt in stappen van circa 1,2 pt afgerond, dus de controle
   krijgt die marge mee en niet meer. */
export const A4_PT = { breedte: 595.28, hoogte: 841.89, marge: 1.5 };

/**
 * Leest de harde feiten uit een PDF: paginaformaat en de fonttypes.
 * Geen bibliotheek — de MediaBox en de Subtype-sleutels staan als platte tekst
 * in de objectstroom en dat is voor deze controle genoeg.
 */
export function meetPdf(pad) {
  const ruw = readFileSync(pad, 'latin1');
  const boxen = [...ruw.matchAll(/\/MediaBox\s*\[\s*([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s*\]/g)]
    .map((m) => ({ breedte: Number(m[3]) - Number(m[1]), hoogte: Number(m[4]) - Number(m[2]) }));
  const paginas = (ruw.match(/\/Type\s*\/Page[^s]/g) || []).length;
  const fontTypes = [...new Set((ruw.match(/\/Subtype\s*\/(Type0|Type1|Type3|TrueType|CIDFontType0|CIDFontType2)/g) || [])
    .map((s) => s.replace(/.*\//, '')))];
  const versie = (ruw.match(/^%PDF-([\d.]+)/) || [])[1] || null;
  return {
    versie, paginas: paginas || boxen.length, mediabox: boxen[0] || null,
    alleBoxenGelijk: boxen.every((b) => Math.abs(b.breedte - (boxen[0]?.breedte ?? 0)) < 0.5
      && Math.abs(b.hoogte - (boxen[0]?.hoogte ?? 0)) < 2),
    fontTypes,
    heeftType3: fontTypes.includes('Type3'),
    bytes: Buffer.byteLength(ruw, 'latin1'),
  };
}

/**
 * Is dit een A4 zonder Type 3, met het verwachte aantal pagina's?
 * Geeft een lijst bevindingen terug; leeg betekent goed.
 *
 * `verwachteBladen` is wat de renderer heeft opgemaakt. Telt de PDF er meer,
 * dan is een blad overgelopen: de extra pagina draagt geen voetregel en de
 * bladnummering in de voet van de andere pagina's klopt dan niet meer. Dat is
 * precies het soort fout dat niemand opmerkt tot het document bij een klant ligt.
 */
export function keurPdf(meting, verwachteBladen = null) {
  const b = [];
  if (verwachteBladen !== null && meting.paginas !== verwachteBladen) {
    b.push(`de opmaak telt ${verwachteBladen} bladen, de PDF ${meting.paginas} pagina's. ` +
      (meting.paginas > verwachteBladen
        ? 'Er is een blad overgelopen; die pagina heeft geen voetregel en de bladnummering klopt niet meer.'
        : 'Er is een blad verdwenen.'));
  }
  if (!meting.mediabox) b.push('geen MediaBox gevonden; dit is geen leesbare PDF');
  else {
    const { breedte, hoogte } = meting.mediabox;
    if (Math.abs(breedte - A4_PT.breedte) > A4_PT.marge) {
      b.push(`paginabreedte ${breedte.toFixed(2)} pt wijkt af van A4 (${A4_PT.breedte} pt). ` +
        'Chrome valt terug op Letter (612 pt) wanneer het @page-formaat niet aankomt.');
    }
    if (Math.abs(hoogte - A4_PT.hoogte) > A4_PT.marge) {
      b.push(`paginahoogte ${hoogte.toFixed(2)} pt wijkt af van A4 (${A4_PT.hoogte} pt)`);
    }
  }
  if (!meting.alleBoxenGelijk) b.push('niet alle pagina\'s hebben hetzelfde formaat');
  if (meting.heeftType3) {
    b.push('er zit een Type 3-font in de PDF. Dan is de tekst niet doorzoekbaar en niet ' +
      'selecteerbaar; een variabel webfont is de gebruikelijke oorzaak.');
  }
  if (!meting.fontTypes.length) b.push('er is geen ingebed font gevonden');
  return b;
}

/** HTML naar PDF. Geeft de meting terug, zodat de aanroeper hem kan keuren. */
export async function naarPdf(htmlPad, pdfPad, { browser = vindBrowser(), tijdslimiet = 60000, verwachteBladen = null } = {}) {
  if (!browser) {
    throw new Error('geen Chrome, Chromium of Edge gevonden. Zet CHROME_PAD naar het uitvoerbare bestand.');
  }
  mkdirSync(dirname(pdfPad), { recursive: true });
  /* GEMETEN FOUT: hier stond `${process.env.TMPDIR || '/tmp'}vibe-...` zonder
     scheider. Op macOS werkte dat bij toeval omdat TMPDIR op een schuine
     streep eindigt; met `TMPDIR=/var/tmp` wordt het `/var/tmpvibe-...`, en
     zonder TMPDIR — zoals in een Linux-CI — `/tmpvibe-...` in de wortel van
     het bestandssysteem. `mkdtemp` doet dit goed en geeft bovendien een unieke
     map, zodat twee gelijktijdige aanroepen elkaar niet in de weg zitten. */
  const profiel = mkdtempSync(join(tmpdir(), 'vibe-rapport-chrome-'));
  await uitvoer(browser, [
    '--headless',
    '--disable-gpu',
    '--no-sandbox',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    /* Geen netwerk. Een rapport mag niets ophalen tijdens het afdrukken: wat
       er niet in het document staat, hoort er niet in te komen. */
    '--disable-background-networking',
    '--disable-component-update',
    `--user-data-dir=${profiel}`,
    '--no-pdf-header-footer',
    '--generate-pdf-document-outline',
    `--print-to-pdf=${pdfPad}`,
    `file://${htmlPad}`,
  ], { timeout: tijdslimiet, maxBuffer: 1024 * 1024 * 16 });

  /* Het eigen profiel opruimen. Dit gebeurde niet, dus er bleef er één staan
     per aanroep. Alleen dit pad, dat deze functie zelf heeft aangemaakt. */
  try { rmSync(profiel, { recursive: true, force: true }); } catch { /* laat staan */ }

  const meting = meetPdf(pdfPad);
  return { meting, bevindingen: keurPdf(meting, verwachteBladen), browser };
}
