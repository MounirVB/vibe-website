/* ============================================================================
   PLAATS DE PROBLEEMKIEZER OP ELKE PAGINA
   ----------------------------------------------------------------------------
   Eén stap in de keten (scripts/seo/bouw.mjs), na de integratie van de
   conversieknoppen. Werkt op de HTML op schijf, handgeschreven én
   gegenereerd, en is idempotent: het blok staat tussen markers en wordt bij
   elke run eerst weggehaald en dan opnieuw gezet. Een tweede run verandert
   dus niets.

   WAAR (besluit directie, 14 december 2026):

     - gewone pagina's: direct onder de paginakop, dus na de eerste <section>
       in <main>;
     - plekpagina's — /regios, /regios/<provincie>, /regios/<provincie>/<gemeente>
       en /bedrijventerreinen/… : na de TWEEDE sectie, zodat het directe
       antwoord over die plek eerst komt.

   WAAR NIET: /contact (heeft de agenda zelf), /aanvraag, de juridische
   pagina's, 404, en elke pagina zonder <main> of zonder vibe/chrome.js — de
   doorverwijsstubs en de rapportbijlagen vallen daar vanzelf onder.

   De markup komt uit scripts/seo/lib/kiezer.mjs.

   Draaien:  node scripts/seo/plaats-kiezer.mjs            schrijft
             node scripts/seo/plaats-kiezer.mjs --controle  schrijft niets;
                                                            exit 1 als er iets
                                                            zou veranderen
   ============================================================================ */
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { probleemkiezer, KIEZER_MARKER_BEGIN, KIEZER_MARKER_EIND } from './lib/kiezer.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

const NIET_DOORZOEKEN = new Set([
  '.git', '.github', 'node_modules', 'scripts', 'data', 'docs', 'uitvoer', 'intelligence',
  'api', 'beheer', 'assets', 'img', 'vibe', 'aanvraag',
]);

const NIET_PLAATSEN = new Set([
  'contact.html', '404.html', 'privacy.html', 'algemene-voorwaarden.html', 'cookiebeleid.html',
]);

/** Plekpagina's krijgen de kiezer na de tweede sectie. */
export function isPlekpagina(rel) {
  const p = rel.split(sep).join('/');
  return p === 'regios.html' || p.startsWith('regios/') || p.startsWith('bedrijventerreinen/');
}

/** Haalt een eerder geplaatst blok weg, inclusief de regel waarop het stond. */
export function verwijderKiezer(html) {
  const b = html.indexOf(KIEZER_MARKER_BEGIN);
  if (b === -1) return html;
  const e = html.indexOf(KIEZER_MARKER_EIND, b);
  if (e === -1) throw new Error('probleemkiezer: beginmarker zonder eindmarker');
  const regelBegin = html.lastIndexOf('\n', b) + 1;
  let regelEind = e + KIEZER_MARKER_EIND.length;
  if (html[regelEind] === '\n') regelEind += 1;
  return html.slice(0, regelBegin) + html.slice(regelEind);
}

/**
 * Het einde van de n-de sectie op het hoogste niveau binnen <main>, of -1.
 * Telt geneste <section>s mee, zodat een sectie in een sectie niet als
 * afsluiting van de buitenste geldt.
 */
export function eindVanSectie(html, n) {
  const main = html.indexOf('<main');
  if (main === -1) return -1;
  const mainEind = html.indexOf('</main>', main);
  const re = /<section\b|<\/section>/g;
  re.lastIndex = main;
  let diepte = 0;
  let gesloten = 0;
  let m;
  while ((m = re.exec(html))) {
    if (mainEind !== -1 && m.index > mainEind) break;
    if (m[0] === '</section>') {
      diepte -= 1;
      if (diepte === 0) {
        gesloten += 1;
        if (gesloten === n) return m.index + '</section>'.length;
      }
    } else {
      diepte += 1;
    }
  }
  return -1;
}

/** Zet de kiezer op zijn plek; geeft de HTML ongewijzigd terug waar hij niet hoort. */
export function plaatsKiezer(html, rel) {
  const p = rel.split(sep).join('/');
  const schoon = verwijderKiezer(html);
  if (NIET_PLAATSEN.has(p)) return schoon;
  if (!/vibe\/chrome\.js/.test(schoon) || schoon.indexOf('<main') === -1) return schoon;
  const na = eindVanSectie(schoon, isPlekpagina(p) ? 2 : 1);
  if (na === -1) return schoon;
  /* De rest van de regel na </section> (bij sommige generatoren staat daar
     nog tekst) blijft waar hij is; het blok komt op een eigen regel erna. */
  let regelEind = schoon.indexOf('\n', na);
  if (regelEind === -1) regelEind = schoon.length;
  return schoon.slice(0, regelEind) + '\n' + probleemkiezer() + schoon.slice(regelEind);
}

function* paginas(map) {
  for (const naam of readdirSync(map)) {
    const pad = join(map, naam);
    const st = statSync(pad);
    if (st.isDirectory()) {
      if (NIET_DOORZOEKEN.has(naam) || naam.startsWith('.')) continue;
      yield* paginas(pad);
    } else if (naam.endsWith('.html')) {
      yield pad;
    }
  }
}

function hoofd() {
  const controle = process.argv.includes('--controle');
  let geplaatst = 0;
  let gewijzigd = 0;
  let overgeslagen = 0;
  for (const pad of paginas(WORTEL)) {
    const rel = relative(WORTEL, pad);
    const oud = readFileSync(pad, 'utf8');
    const nieuw = plaatsKiezer(oud, rel);
    if (nieuw.includes(KIEZER_MARKER_BEGIN)) geplaatst += 1; else overgeslagen += 1;
    if (nieuw !== oud) {
      gewijzigd += 1;
      if (!controle) writeFileSync(pad, nieuw);
    }
  }
  console.log(`probleemkiezer: op ${geplaatst} pagina's, ${overgeslagen} zonder, ${gewijzigd} ${controle ? 'zouden wijzigen' : 'gewijzigd'}`);
  if (controle && gewijzigd) process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) hoofd();
