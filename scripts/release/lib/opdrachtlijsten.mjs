/* ============================================================================
   DE OPSOMMINGEN UIT EEN OPDRACHTPARAGRAAF — ÉÉN LEZER
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAAT. Drie nieuwe poorten in dit pakket moeten elk een lijst
   uit de opdracht halen: §9 de elf diensten, §18 de negen controles én de ZES
   onderscheiden standen, §19 de zeven stappen, §23 de zeventien posten. Elk
   van die lijsten in de poort zelf opschrijven is precies de fout die deze
   repository acht keer heeft gemaakt: een vastgepind aantal dat de reparatie
   tegenhoudt die het moest bewaken (448, 397, 423, 4.701, `length === 6` op een
   register dat naar 9 ging).

   `scripts/release/deploymentplan.mjs` had al zo'n lezer, maar alleen voor de
   EERSTE opsomming van één paragraaf. §18 heeft er twee en zij betekenen iets
   verschillends — de negen controles en de zes standen — dus een lezer die
   "de eerste opsomming" teruggeeft, zou daar het verkeerde antwoord geven
   zonder dat op te vallen. Daarom leest deze module de opsommingen GEGROEPEERD
   op hun aanloopregel, en weigert hij te kiezen wanneer er meer dan één groep
   is en de aanroeper niet zegt welke.

   DEPLOYMENTPLAN GEBRUIKT DEZE LEZER NU OOK. Twee lezers naast elkaar worden
   onvermijdelijk de zwakste van de twee; dat staat in dit pakket drie keer in
   de code als gemeten les.

   NOOIT RADEN. Elke functie geeft `{ok, waarom, ...}` terug. `ok: false` met
   een reden is een andere uitkomst dan een lege lijst: de eerste zegt NIET
   GEMETEN, de tweede zegt GEMETEN EN LEEG.
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIT_BESTAND = fileURLToPath(import.meta.url);
export const WORTEL = resolve(dirname(DIT_BESTAND), '..', '..', '..');
const DOSSIER = join(WORTEL, 'docs', 'strategisch-dossier');

/** De vier opdrachten, bij naam. Een nieuwe ronde voegt hier één regel toe. */
export const OPDRACHTEN = Object.freeze({
  FC: join(DOSSIER, '01-opdracht-final-completion.md'),
  MC: join(DOSSIER, '02-opdracht-mandatory-completion.md'),
  FUNC: join(DOSSIER, '03-opdracht-functional-completion.md'),
  FA: join(DOSSIER, '04-opdracht-final-activation.md'),
});

/**
 * De regels van één paragraaf, zonder de kop en zonder de volgende paragraaf.
 *
 * @param {string} pad     het opdrachtbestand
 * @param {number|string} nummer het paragraafnummer
 */
export function paragraafRegels(pad, nummer) {
  if (!existsSync(pad)) return { ok: false, waarom: `de opdracht staat niet op ${pad}`, regels: [] };
  const regels = readFileSync(pad, 'utf8').split('\n');
  const start = regels.findIndex((r) => new RegExp(`^##\\s*${nummer}\\.`).test(r));
  if (start === -1) return { ok: false, waarom: `paragraaf ${nummer} staat niet in ${pad}`, regels: [] };
  const rest = regels.slice(start + 1);
  /* EEN KOP VAN ELK NIVEAU SLUIT DE PARAGRAAF. De vierde opdracht gebruikt
     `# DEEL C` tussen de paragrafen; een scanner die alleen op `## ` let, leest
     dan door de deelkop heen de volgende paragraaf in. */
  const einde = rest.findIndex((r) => /^#{1,6}\s/.test(r));
  return { ok: true, waarom: null, regels: einde === -1 ? rest : rest.slice(0, einde) };
}

/** Of een regel een opsommingsregel is: `- tekst` of `1. tekst`. */
function isOpsomming(regel) {
  const t = regel.trim();
  return /^(-\s+\S|\d+\.\s+\S)/.test(t);
}

function kaalItem(regel) {
  return regel.trim().replace(/^(-\s+|\d+\.\s+)/, '').replace(/\.\s*$/, '').trim();
}

/**
 * Alle opsommingen van een paragraaf, gegroepeerd op hun aanloopregel.
 *
 * De aanloop is de laatste niet-lege regel vóór de groep — in de opdracht is
 * dat de regel die zegt WAT er wordt opgesomd ("Controleer:", "Minimaal:",
 * "Maak onderscheid tussen:"). Die regel is de enige manier om twee
 * opsommingen in één paragraaf te onderscheiden.
 */
export function opsommingenUitParagraaf(pad, nummer) {
  const p = paragraafRegels(pad, nummer);
  if (!p.ok) return { ok: false, waarom: p.waarom, groepen: [] };

  let aanloop = null;
  const groepen = [];
  for (const regel of p.regels) {
    if (isOpsomming(regel)) {
      const laatste = groepen[groepen.length - 1];
      if (!laatste || laatste.aanloop !== aanloop) groepen.push({ aanloop, items: [] });
      groepen[groepen.length - 1].items.push(kaalItem(regel));
      continue;
    }
    if (regel.trim()) aanloop = regel.trim();
  }
  return { ok: true, waarom: null, groepen };
}

/**
 * Één lijst uit een paragraaf.
 *
 * @param {string} pad
 * @param {number|string} nummer
 * @param {{aanloop?: RegExp|string}} [opties]
 *   `aanloop` selecteert de groep. ZONDER aanloop wordt er alleen een lijst
 *   teruggegeven wanneer de paragraaf er precies één heeft; bij meer weigert
 *   deze functie, want "de eerste" is een gok en geen meting.
 */
export function lijstUitParagraaf(pad, nummer, { aanloop = null } = {}) {
  const o = opsommingenUitParagraaf(pad, nummer);
  if (!o.ok) return { ok: false, waarom: o.waarom, namen: [] };
  if (!o.groepen.length) {
    return { ok: false, waarom: `paragraaf ${nummer} draagt geen opsomming`, namen: [] };
  }
  if (aanloop === null) {
    if (o.groepen.length > 1) {
      return {
        ok: false,
        waarom: `paragraaf ${nummer} draagt ${o.groepen.length} opsommingen; zeg welke met `
          + `{aanloop}. Aanlopen: ${o.groepen.map((g) => JSON.stringify(g.aanloop)).join(', ')}`,
        namen: [],
      };
    }
    return { ok: true, waarom: null, namen: o.groepen[0].items, aanloop: o.groepen[0].aanloop };
  }
  const toets = aanloop instanceof RegExp ? (t) => aanloop.test(t || '') : (t) => (t || '').includes(aanloop);
  const treffers = o.groepen.filter((g) => toets(g.aanloop));
  if (!treffers.length) {
    return {
      ok: false,
      waarom: `geen opsomming in paragraaf ${nummer} met die aanloop. Aanwezig: `
        + o.groepen.map((g) => JSON.stringify(g.aanloop)).join(', '),
      namen: [],
    };
  }
  if (treffers.length > 1) {
    return {
      ok: false,
      waarom: `${treffers.length} opsommingen in paragraaf ${nummer} passen op die aanloop; `
        + 'maak de aanloop scherper',
      namen: [],
    };
  }
  return { ok: true, waarom: null, namen: treffers[0].items, aanloop: treffers[0].aanloop };
}
