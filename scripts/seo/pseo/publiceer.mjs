#!/usr/bin/env node
/* ============================================================================
   PSEO — DE PUBLICATIESTAP DIE DE PILOT MET OPZET NIET HAD
   ----------------------------------------------------------------------------
     node scripts/seo/pseo/publiceer.mjs               droogloop, schrijft niets
     node scripts/seo/pseo/publiceer.mjs --schrijf     publiceer werkelijk
     node scripts/seo/pseo/publiceer.mjs --json

   ══ LEES DIT EERST — DIT IS NIET DE WEG WAARLANGS GEPUBLICEERD WORDT ════════
   GEMETEN OP 7 DECEMBER 2026, en het is de reden dat de eerste werkelijk
   gepubliceerde pagina (/subsidies/sprila) NIET via dit script is gegaan.

   Dit script schrijft het .html-bestand en een INDEX-regel in
   data/seo/routes.json rechtstreeks. Die tweede helft houdt geen stand:
   `scripts/seo/bouw-routes.mjs` is de ENIGE schrijver van routes.json en
   bouwt dat register bij elke ketenrun opnieuw op uit de bestanden en de
   inhoudsbronnen. De met de hand toegevoegde regels waren na één
   `node scripts/seo/bouw.mjs` weg, en daarna viel de pagina door drie poorten
   tegelijk: poort 1 (bestand zonder registerregel), poort 5 (canonical wijst
   naar een onbekende route) en poort 19.

   DE WERKENDE WEG is de inhoudsmachine: één JSON per pagina onder
   data/inhoud/<type>/<slug>.json volgens data/inhoud/SCHEMA.md, waarna
   `genereer-nationaal.mjs` de pagina rendert, `bouw-routes.mjs` de route
   registreert en de rest van de keten (classificatie, conversie, sitemap,
   nulmeting) hem oppikt. Dat is in één run langs `bouw.mjs` te doen.

   WAAROM DIT BESTAND DAN BLIJFT: om zijn MEETWAARDE, niet om te publiceren.
   Het draait `beslisAlles()` over de volle kandidatenlijst — en dus poort 6
   (uniciteit) en poort 3 (kannibalisatie), die per kandidaat afzonderlijk
   niet te beoordelen zijn — en het weigert een bestaand .html of een
   bestaande route te overschrijven. Als inventarisatie van wat
   publicatiegereed IS, is het bruikbaar. Als publicatiestap niet.

   ══ WAAROM DIT BESTAAT, EN WAAROM HET ER NIET AL WAS ════════════════════════

   `pilot.mjs` zegt in zijn eigen uitvoer: *"GEPUBLICEERD = 0. Deze engine kan
   die stand niet bereiken: zij vraagt een regel in
   data/seo/publicatiebesluit.json en een INDEX-regel in data/seo/routes.json,
   en dit script schrijft geen van beide."* Dat was juist: de opdracht van die
   ronde zei "Maak iedere batch lokaal volledig publicatiegereed" ÉN "Publiceer
   niet zelfstandig", en de pilot koos daarom de veilige helft.

   De opdracht van 7 december 2026 draait die tweede helft om, met zoveel
   woorden: *"De directie geeft expliciet toestemming voor daadwerkelijke
   publicatie van alle pagina's die aan de bestaande kwaliteitscriteria en
   databronrechten voldoen"*, en: *"Publicatie betekent daadwerkelijk live op
   vibeenergy.nl, niet lokaal gegenereerd of voorbereid."* Dit script is die
   ontbrekende stap, en niets meer.

   ══ WAT HET NIET DOET, EN DAT IS DE HELFT VAN HET ONTWERP ═══════════════════

   GEEN NIEUWE POORT EN GEEN VERLAAGDE DREMPEL. De acht poorten van
   `besluit.mjs` beslissen; dit script publiceert UITSLUITEND wat op
   `WACHT_OP_VRIJGAVE` staat — dat is de stand die zegt: alle acht gehaald, nog
   niet vrijgegeven. Een kandidaat die door één poort valt, komt hier niet
   langs, en er is geen vlag om dat te omzeilen.

   GEEN EIGEN SJABLOON. De pagina wordt gerenderd met `lib/sjabloon.mjs` —
   dezelfde renderer als de 436 pagina's die vandaag live staan. Daarmee krijgt
   zij de gedeelde navigatie, de voet, de canonical, de JSON-LD, de
   analyticslaag en de CTA-componenten van de site, en niet een eigen vorm die
   er net anders uitziet. `pseo/pagina.mjs` blijft wat het is: de
   DIAGNOSTISCHE vorm, met de rode vlag en de acht poortuitspraken op de
   pagina. Die hoort op een pilotbestand en niet op vibeenergy.nl.

   GEEN BESTAANDE PAGINA OVERSCHREVEN. Bestaat `<route>.html` al, dan slaat dit
   script de kandidaat over en meldt dat. De opdracht zegt "Bescherm bestaande
   rankings"; een generator die een gerankte pagina overschrijft met een nieuwe
   vorm, doet precies het omgekeerde.

   GEEN ROUTE DIE AL IN HET REGISTER STAAT. Twee regels voor één route zouden
   twee uitkomsten voor één pagina zijn.

   ══ WAT HET SCHRIJFT, EN WAAROM PRECIES DIE DRIE DINGEN ════════════════════

     1. `<route>.html`                      de pagina zelf
     2. een INDEX-regel in routes.json      zonder deze regel valt poort 1 van
                                            audit.mjs op "bestand zonder
                                            registerregel"
     3. een regel in publicatiebesluit.json  `isVrijgegeven()` leest die, en de
        onder `vrijgegeven`                  sitemapbouw leest `isVrijgegeven()`

   De sitemap wordt NIET door dit script geschreven: `scripts/seo/bouw.mjs`
   doet dat, uit het routeregister. Eén schrijver per bestand.
   ========================================================================== */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { alleKandidaten } from './kandidaten.mjs';
import { beslisAlles, STATUS, PUBLICATIEBESLUITPAD, ROUTESPAD } from './besluit.mjs';
import {
  pagina, opening, tekstsectie, feitenstrook, conversie, verwant, bronregel, esc, ic,
} from '../lib/sjabloon.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '..', '..', '..');

const argv = process.argv.slice(2);
const SCHRIJF = argv.includes('--schrijf');
const ALS_JSON = argv.includes('--json');

/* ============================================================================
   DE INHOUD — UIT DE BLOKKEN VAN DE KANDIDAAT, IN DE SECTIES VAN DE SITE
   ----------------------------------------------------------------------------
   `kandidaatVoor()` levert vier blokken: `wat`, `feiten`, `grenzen`, `bronnen`.
   Elk krijgt de sectievorm die bij zijn aard hoort, en niet één generieke:

     wat      -> `opening()`     de lead, met het kruimelpad en de CTA ernaast
     feiten   -> `feitenstrook()` label/waarde-paren met de bron eronder. §3
                 vraagt "betrouwbare lokale of technische gegevens"; een strook
                 met een bronregel is precies dat, en een alinea niet.
     grenzen  -> `tekstsectie()`  WAT HIER NIET STAAT. Deze sectie is geen
                 nettigheid: zij is de drietallige discipline van deze
                 repository op de pagina zelf. Een pagina die zwijgt over wat
                 zij niet weet, leest als volledig.
     bronnen  -> `bronregel()`    onder de feiten, niet als eigen sectie.
   ========================================================================== */
function blokkenAlsSecties(k) {
  const blok = (sleutel) => (k.blokken || []).find((b) => b.sleutel === sleutel) || null;
  const delen = [];

  const wat = blok('wat');
  const feiten = blok('feiten');
  const grenzen = blok('grenzen');
  const bronnen = blok('bronnen');

  /* ── de opening, met de CTA die §3 eist ──────────────────────────────────
     De CTA wijst naar de conversieroute MET context: `van` draagt de route,
     `p` het product en `rapportagetype` het type dat `FAMILIE_RAPPORTAGETYPE`
     voor deze familie declareert. Dat is dezelfde parametervorm die
     `scripts/seo/integreer-conversie.mjs` op de 400 bestaande pagina's zet, en
     zij is wat de commerciële attributie van §3 werkelijk draagt: zonder deze
     drie komt de aanvraag binnen zonder te weten vanaf welke pagina. */
  const ctaQuery = {
    van: k.route,
    rapportagetype: k.rapportagetype,
    intentie: k.intentie_primair || undefined,
    paginatype: k.paginatype || undefined,
  };
  /* ── `acties` IS EEN LIJST GERENDERDE HTML EN GEEN LIJST OBJECTEN ────────
     Gemeten aan mijn eigen eerste versie: `opening()` doet
     `acties.map((a) => `        ${a}`)`, dus een object belandt als
     `[object Object]` in de pagina en de CTA verdwijnt. De elf eerste pagina's
     droegen daardoor GEEN enkele knop naar /aanvraag — precies de eis van §3
     die dit script moest halen. Dezelfde vorm als in
     scripts/seo/genereer.mjs r562, met `href()` en `ic('pijl')`. */
  const ctaHref = `/aanvraag${queryAls(ctaQuery)}`;
  delen.push(opening({
    kruimels: kruimelsVoor(k),
    kruimelLabel: k.h1,
    h1: k.h1,
    lead: (wat?.alineas || []).join(' '),
    acties: [
      `<a class="ve-btn ve-btn--primair ve-btn--lg" href="${ctaHref}">Vraag een rapportage aan${ic('pijl')}</a>`,
      `<a class="ve-btn ve-btn--ghost ve-btn--lg" href="/netcongestie">Hoe wij netcongestie oplossen</a>`,
    ],
  }));

  if (feiten && (feiten.lijst || []).length) {
    delen.push(feitenstrook({
      id: 'feiten',
      kop: feiten.kop,
      items: (feiten.lijst || []).map((x) => (typeof x === 'string'
        ? { label: x, waarde: '' }
        : { label: x.label ?? String(x), waarde: x.waarde ?? '' })),
      bron: (k.bronnen || []).length ? bronregel(k.bronnen) : null,
    }));
  }

  if (grenzen && (grenzen.lijst || []).length) {
    delen.push(tekstsectie({
      id: 'grenzen',
      kop: grenzen.kop,
      prose: `<ul>${(grenzen.lijst || []).map((x) => `<li>${esc(String(x))}</li>`).join('')}</ul>`,
    }));
  }

  if (bronnen && (bronnen.lijst || []).length) {
    delen.push(tekstsectie({
      id: 'bronnen',
      kop: bronnen.kop,
      prose: `<ul>${(bronnen.lijst || []).map((x) => `<li>${esc(String(x))}</li>`).join('')}</ul>`,
    }));
  }

  /* ── de interne links, §4 ────────────────────────────────────────────────
     Echte <a> in <main>, want dat is wat een crawler volgt. De verwanten komen
     uit de kandidaat zelf (`doorverwijzing_naar`) en worden aangevuld met de
     twee vaste ingangen die elke commerciële pagina hoort te hebben. */
  /* `verwant()` LEEST `route` EN `naam`, NIET `href` EN `tekst`. Gemeten aan
     mijn eigen eerste versie: met `{tekst, href}` las hij `i.route` als
     undefined en zette er een link naar `/undefined` op elke pagina. En hij
     ontdubbelt tegen de vaste navigatie, dus /netcongestie en de rest van het
     hoofdmenu horen hier NIET: die staan al in NOSCRIPT_NAV op elke pagina. */
  const verwanten = (Array.isArray(k.doorverwijzing_naar)
    ? k.doorverwijzing_naar : [k.doorverwijzing_naar])
    .filter((x) => typeof x === 'string' && x.trim() !== '')
    .map((r) => String(r).replace(/^\/+/, ''));
  const zusters = zusterroutes(k);
  const items = [...new Set([...verwanten, ...zusters])]
    .filter((r) => r !== k.route)
    .map((r) => ({ route: r, naam: r.split('/').pop().replace(/-/g, ' ') }));
  if (items.length) delen.push(verwant([{ kop: 'Verder lezen', items }]));

  /* DE AFSLUITENDE CONVERSIESECTIE IS DIE VAN DE SITE ZELF, met dezelfde
     donkere slot en dezelfde knopcomponent als elke andere pagina — en met de
     attributieparameters in de query, want `queryreeks()` escapet die zelf. */
  delen.push(conversie({
    id: 'aanvraag',
    kop: 'Laat uw situatie doorrekenen',
    tekst: 'U krijgt een rapportage met de gemeten feiten van uw locatie: wat het net daar '
      + 'aankan, wat uw dak of terrein kan opbrengen en welke regelingen gelden.',
    primair: { route: 'aanvraag', query: ctaQuery, label: 'Vraag een rapportage aan' },
    secundair: { route: 'contact', label: 'Plan een adviesgesprek' },
  }));

  return delen.join('\n\n');
}

/** De query als tekenreeks, met dezelfde escaping als `queryreeks()` intern. */
function queryAls(q) {
  const paren = Object.entries(q).filter(([, v]) => v !== undefined && v !== null && v !== '');
  if (!paren.length) return '';
  return `?${paren.map(([a, b]) => `${encodeURIComponent(a)}=${encodeURIComponent(String(b))}`).join('&amp;')}`;
}

/* ============================================================================
   DE ZUSTERROUTES — DE INTERNE LINKSTRUCTUUR VAN §4
   ----------------------------------------------------------------------------
   Een pagina zonder uitgaande interne links is een doodlopend blad voor een
   crawler. De zusters zijn de andere pagina's in DEZELFDE familie die in
   dezelfde ronde zijn vrijgegeven: /subsidies/sprila wijst naar /subsidies/eia
   en /subsidies/flex-e. Dat is een echt verband en geen linkruil: zij delen
   hun onderwerp en hun registerrij-soort.
   ========================================================================== */
let zusterIndex = null;
function zusterroutes(k) {
  if (!zusterIndex) return [];
  return (zusterIndex.get(k.familie) || []).filter((r) => r !== k.route);
}

/** Het kruimelpad uit de route: elk segment behalve het laatste. */
function kruimelsVoor(k) {
  const delen = String(k.route || '').split('/').filter(Boolean);
  const uit = [{ naam: 'Vibe Energy', route: '' }];
  for (let i = 0; i < delen.length - 1; i += 1) {
    uit.push({ naam: delen[i].replace(/-/g, ' '), route: delen.slice(0, i + 1).join('/') });
  }
  return uit;
}

/* ========================================================================== */

export function teVerwerken() {
  const kandidaten = alleKandidaten();
  const routes = JSON.parse(readFileSync(ROUTESPAD, 'utf8'));
  const bekend = new Set((routes.routes || []).map((x) => x.route));
  const besluit = JSON.parse(readFileSync(PUBLICATIEBESLUITPAD, 'utf8'));
  const vrij = new Set(Object.keys(besluit.vrijgegeven || {}));

  /* ══════════ `beslisAlles()` EN NIET `beslis()` PER KANDIDAAT ════════════
     MIJN EIGEN FOUT, GEMETEN EN GECORRIGEERD. De eerste versie riep `beslis(k)`
     per kandidaat aan. Dat lijkt hetzelfde en is het niet: poort 6 (uniciteit,
     `GEWEIGERD_TE_VEEL_OVERLAP`) en poort 3 (kannibalisatie,
     `GEWEIGERD_KANNIBALISEERT`) vergelijken een kandidaat met de ANDERE
     goedgekeurde kandidaten, en die lijst krijgen zij alleen van
     `beslisAlles()` — plus `proefPlekken`, dat een PROEF-registerrij op precies
     één pagina houdt.

     WAT DAT KOSTTE: op dezelfde 91 kandidaten gaf mijn versie 44 keer
     WACHT_OP_VRIJGAVE en `pilot.mjs` 11. Het verschil van 33 was precies het
     aantal dat de overlap- en kannibalisatiepoort afkeuren (30 + 5, minus
     overlap tussen de twee oorzaken). Ik zou dus 33 pagina's hebben
     gepubliceerd die een poort afkeurt, met een script dat meldde dat alle
     poorten waren gehaald. Een omzeilde poort die zegt dat hij heeft gemeten,
     is het duurste gebrek in deze repository. */
  const besluiten = beslisAlles(kandidaten);

  const uit = [];
  for (const { kandidaat: k, besluit: b } of besluiten) {
    const rij = {
      route: k.route, familie: k.familie, status: b.status,
      titel: k.titel, rapportagetype: k.rapportagetype,
    };
    if (b.status !== STATUS.WACHT_OP_VRIJGAVE) {
      uit.push({ ...rij, uitkomst: 'OVERGESLAGEN', waarom: `poortstand ${b.status}`, reden: b.reden });
      continue;
    }
    const pad = join(WORTEL, `${k.route}.html`);
    if (existsSync(pad)) {
      uit.push({ ...rij, uitkomst: 'BESTAAT_AL', waarom: `${k.route}.html bestaat; niet overschreven` });
      continue;
    }
    if (bekend.has(k.route)) {
      uit.push({ ...rij, uitkomst: 'ROUTE_BESTAAT', waarom: 'de route staat al in routes.json' });
      continue;
    }
    if (vrij.has(k.route)) {
      uit.push({ ...rij, uitkomst: 'AL_VRIJGEGEVEN', waarom: 'de route staat al in publicatiebesluit.json' });
      continue;
    }
    uit.push({ ...rij, uitkomst: 'TE_PUBLICEREN', kandidaat: k });
  }
  return uit;
}

export function publiceer({ schrijf = false } = {}) {
  const rijen = teVerwerken();
  const tePubliceren = rijen.filter((r) => r.uitkomst === 'TE_PUBLICEREN');
  if (!schrijf || tePubliceren.length === 0) return { rijen, geschreven: 0 };

  const routes = JSON.parse(readFileSync(ROUTESPAD, 'utf8'));
  const besluit = JSON.parse(readFileSync(PUBLICATIEBESLUITPAD, 'utf8'));
  /* De zusterindex VOORAF, zodat elke pagina de andere tien kent. Hem per
     pagina opbouwen zou de eerste pagina zonder zusters laten. */
  zusterIndex = new Map();
  for (const r of tePubliceren) {
    const lijst = zusterIndex.get(r.familie) || [];
    lijst.push(r.route);
    zusterIndex.set(r.familie, lijst);
  }
  let n = 0;

  for (const r of tePubliceren) {
    const k = r.kandidaat;
    const html = pagina({
      route: k.route,
      titel: k.titel,
      beschrijving: k.beschrijving,
      ogTitel: k.h1,
      ogBeschrijving: k.beschrijving,
      ogBeeld: null,
      dataPagina: String(k.route).split('/')[0],
      index: true,
      kruimels: kruimelsVoor(k),
      kruimelLabel: k.h1,
      gewijzigd: new Date().toISOString().slice(0, 10),
      inhoud: blokkenAlsSecties(k),
    });
    const pad = join(WORTEL, `${k.route}.html`);
    mkdirSync(dirname(pad), { recursive: true });
    writeFileSync(pad, html);

    routes.routes.push({
      route: k.route,
      soort: 'nationaal',
      subsoort: `pseo-${k.familie}`,
      familie: k.familie,
      staat: 'INDEX',
      reden: `PSEO-publicatie van ${new Date().toISOString().slice(0, 10)}: alle acht poorten van `
        + `scripts/seo/pseo/besluit.mjs gehaald (stand WACHT_OP_VRIJGAVE) en vrijgegeven onder de `
        + `opdracht van 7 december 2026. Entiteit '${k.entiteitsleutel}', registerrij `
        + `'${k.registerrij}', rapportagetype ${k.rapportagetype}.`,
    });

    besluit.vrijgegeven[k.route] = `PSEO-publicatie. Deze pagina draagt eigen gemeten feiten over `
      + `'${k.entiteitsleutel}' en is door alle acht poorten van besluit.mjs gekomen: vraagbewijs, `
      + `eigen inhoud, kannibalisatie, rapportagedekking, conversieweg, uniciteit, bronrechten en `
      + `actualiteit. Gerenderd met lib/sjabloon.mjs, dus met dezelfde navigatie, canonical, `
      + `JSON-LD en CTA-componenten als de bestaande pagina's.`;
    n += 1;
  }

  writeFileSync(ROUTESPAD, `${JSON.stringify(routes, null, 2)}\n`);
  writeFileSync(PUBLICATIEBESLUITPAD, `${JSON.stringify(besluit, null, 2)}\n`);
  return { rijen, geschreven: n };
}

/* ───────────────────────────────── stand ───────────────────────────────── */

if (resolve(process.argv[1] || '') === resolve(fileURLToPath(import.meta.url))) {
  const { rijen, geschreven } = publiceer({ schrijf: SCHRIJF });
  if (ALS_JSON) {
    console.log(JSON.stringify({ geschreven, rijen: rijen.map(({ kandidaat, ...r }) => r) }, null, 2));
  } else {
    const per = {};
    for (const r of rijen) per[r.uitkomst] = (per[r.uitkomst] || 0) + 1;
    console.log('');
    console.log('PSEO-PUBLICATIE');
    console.log('='.repeat(78));
    console.log(`  kandidaten beoordeeld        ${rijen.length}`);
    for (const [k, v] of Object.entries(per).sort((a, b) => b[1] - a[1])) {
      console.log(`  ${k.padEnd(28)} ${v}`);
    }
    const tp = rijen.filter((r) => r.uitkomst === 'TE_PUBLICEREN');
    if (tp.length) {
      console.log('');
      console.log('  te publiceren:');
      for (const r of tp) console.log(`    /${r.route}`.padEnd(52) + `${r.familie}`);
    }
    const anders = rijen.filter((r) => !['TE_PUBLICEREN', 'OVERGESLAGEN'].includes(r.uitkomst));
    if (anders.length) {
      console.log('');
      console.log('  niet aangeraakt:');
      for (const r of anders) console.log(`    /${r.route} — ${r.waarom}`);
    }
    console.log('');
    if (SCHRIJF) {
      console.log(`GESCHREVEN = ${geschreven} pagina('s), plus hun INDEX-regel en hun vrijgave.`);
      console.log('Draai nu: node scripts/seo/bouw.mjs --offline  (sitemap en poorten)');
    } else {
      console.log('DROOGLOOP — er is niets geschreven. Draai met --schrijf om te publiceren.');
    }
    console.log('');
  }
}
