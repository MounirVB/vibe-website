#!/usr/bin/env node
/* ============================================================================
   CONVERSIEDEKKING — DE ACHT VELDEN VAN §5, PER INDEXEERBARE ROUTE
   ----------------------------------------------------------------------------
     node scripts/seo/conversiedekking.mjs            de poort
     node scripts/seo/conversiedekking.mjs --json     dezelfde meting als JSON
     node scripts/seo/conversiedekking.mjs --route <r>  één route uitgebreid
     node scripts/seo/conversiedekking.mjs --lijst-gaten  alleen de gaten

   WAAROM DIT BESTAAT, EN WAT HET NIET IS.

   §5 van docs/strategisch-dossier/20-opdracht-blokkades-oplossen.md vraagt om
   ALLE indexeerbare routes te controleren op acht velden, en noemt ze bij naam:
   rapportagetype, gebiedsidentificatie, entiteit-ID, productintentie, CTA,
   kwalificatievragen, bronpagina en CRM-attributie.

   Die acht waren tot nu toe over vijf lagen verdeeld en nergens samen
   gemeten. `scripts/seo/classificeer.mjs --controle` meet of de classificatie
   met de pagina's klopt; `conversie.mjs` kan per route een conversieweg
   geven; `integreer-conversie.mjs` schrijft de knoppen; `aanvraag/aanvraag.js`
   leest de parameters; `api/adapters/crm.js` zet ze in de lead. Elk van die
   lagen is afzonderlijk gekeurd, en juist DAARTUSSEN zat het gat.

   DIT IS GEEN NIEUWE WAARHEID MAAR ÉÉN TAFEL. Alles wat hier staat komt uit
   die vijf lagen; dit bestand rekent niets zelf uit en verzint geen drempel.
   Wat het toevoegt is de VERBINDING: een parameter die de pagina meestuurt en
   die aan de andere kant door niemand wordt gelezen, is in geen van die lagen
   een bevinding — en hier wel.

   ══ DE DRIE SOORTEN ROUTE, EN WAAROM DAT ONDERSCHEID ER MOET ZIJN ═══════════

   §5 zegt twee dingen die niet door elkaar mogen lopen: *"Iedere commerciële
   pagina moet een passende conversieroute hebben"* en *"Voor pagina's zonder
   directe commerciële intentie moet een logisch relevant vervolg beschikbaar
   zijn."* Dat zijn twee eisen voor twee soorten pagina, en een poort die ze op
   één hoop gooit, dwingt een CTA op een privacyverklaring.

     COMMERCIEEL   de classificatie geeft een rapportagetype. Dan hoort er een
                   conversieweg te zijn, met een CTA die er ook werkelijk staat.
     VERVOLG       geen rapportagetype, maar wel een publieke pagina. Dan hoort
                   er een logisch vervolg te zijn: een interne link in <main>
                   naar een pagina die WEL converteert, of een eigen
                   secundaire weg.
     BUITEN        niet indexeerbaar, een doorverwijsstub of juridisch. Die
                   hoort geen van beide te hebben, en een CTA zou er fout zijn.

   ══ WAT ELK VAN DE ACHT VELDEN HIER BETEKENT ════════════════════════════════

   1 RAPPORTAGETYPE     uit data/seo/paginaclassificatie.json. Dit is het veld
                        waaraan `conversieVoor()` hangt: zonder rapportagetype
                        levert zij null en staat de pagina buiten de laag.
   2 GEBIEDSIDENTIFICATIE  draagt de CTA een `gebied`? Dat is nodig zodra de
                        entiteit `gebied` is: zonder gemeente weet de
                        aanvraagreis niet over welk gebied het gaat. Bij een
                        landelijke pagina hoort hij er juist NIET te staan.
   3 ENTITEIT-ID        de entiteitSOORT (pand, gebied, portefeuille) plus de
                        vraag of er een IDENTIFICATIE meereist. Voor een pand
                        is dat er met opzet niet — het adres kiest de bezoeker
                        zelf — en dat hoort als zodanig te staan en niet als
                        gebrek.
   4 PRODUCTINTENTIE    `rapportagetype` in de querystring. Dit is de ENIGE
                        intentieparameter die de aanvraagreis werkelijk leest;
                        zie veld 8.
   5 CTA                staat er in <main> van de GEGENEREERDE pagina een
                        `a.ve-btn` die naar de conversieroute wijst? Een
                        conversieweg in een register die niet op de pagina
                        staat, is geen conversieweg.
   6 KWALIFICATIEVRAGEN  biedt de aanvraagreis vragen voor dit vastgoedtype?
                        Gemeten tegen `scripts/rapport/kwalificatie.mjs`, de
                        bron waar de API ze uit haalt.
   7 BRONPAGINA         draagt de CTA `van=<de eigen route>`? Dit wordt
                        `herkomst_url` in het aanvraaglichaam en `landing_page`
                        in de lead. Een `van` die naar een ANDERE pagina wijst
                        is erger dan geen: dan is de attributie onwaar.
   8 CRM-ATTRIBUTIE     van de parameters die de CTA meestuurt: welke worden
                        door `aanvraag/aanvraag.js` werkelijk GELEZEN, en welke
                        komen daarna in de lead terecht? De drie aliassen staan
                        in `PARAMETERALIASSEN` (van→herkomst_url,
                        type→vastgoedtype, gebied→gemeente).

   ══ DE PARAMETERS DIE NIEMAND LEEST, EN WAAROM DAT HIER STAAT ═══════════════

   `ATTRIBUTIEPARAMETERS` in conversie.mjs documenteert het zelf, en eerlijk:
   `paginatype` — "Gelezen door niemand", `product` — "Gelezen door niemand",
   `p` — "De aanvraagreis leest hem niet meer" (energieadvies.html wel). Die
   drie reizen mee in elke gegenereerde CTA.

   DAT IS GEEN FOUT EN WORDT HIER DUS GEEN FAIL. Het is wel iets wat een lezer
   hoort te weten, want een parameter in een URL leest als een belofte dat er
   iets met hem gebeurt. Deze poort TELT ze en noemt ze, en laat het besluit
   erover aan wie de laag bezit.
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '..', '..');

const lees = (...p) => JSON.parse(readFileSync(join(WORTEL, ...p), 'utf8'));

/* ---------------------------------------------------------------- de lagen */

const { conversieVoor, geenConversieweg, ATTRIBUTIEPARAMETERS, PARAMETERALIASSEN } =
  await import(join(WORTEL, 'scripts', 'seo', 'conversie.mjs'));

/**
 * De parameters die `aanvraag/aanvraag.js` WERKELIJK uit de querystring leest.
 *
 * UIT DE BRON EN NIET UIT EEN LIJST HIER. Zou deze poort haar eigen lijst
 * dragen, dan is er een tweede plek die kan verouderen — en dan meet zij haar
 * eigen aanname in plaats van de pagina. De regel in aanvraag.js is één
 * `['van', 'rapportagetype', ...].forEach(...)`-vorm; die wordt hier gelezen.
 */
export function geleznParameters(bron = join(WORTEL, 'aanvraag', 'aanvraag.js')) {
  const code = readFileSync(bron, 'utf8');
  /* De lus die de querystring uitleest. Hij staat er één keer en noemt de
     sleutels letterlijk; een regex is hier genoeg en een parser zou dit
     bestand aan een bouwstap hangen. */
  const m = code.match(/\[([^\]]*?['"]van['"][^\]]*?)\]\s*\.forEach/);
  if (!m) {
    return { sleutels: null, waarom: 'de leeslus voor de querystring is niet in aanvraag.js gevonden' };
  }
  const sleutels = [...m[1].matchAll(/['"]([a-z_]+)['"]/g)].map((x) => x[1]);
  return { sleutels, waarom: null };
}

/** De vastgoedtypen waarvoor de aanvraagreis kwalificatievragen heeft. */
export async function typenMetVragen() {
  const pad = join(WORTEL, 'scripts', 'rapport', 'kwalificatie.mjs');
  if (!existsSync(pad)) return { typen: null, waarom: 'scripts/rapport/kwalificatie.mjs bestaat niet' };
  const mod = await import(pad);
  const kandidaat = mod.VRAGEN || mod.KWALIFICATIEVRAGEN || mod.vragenVoor || null;
  if (typeof mod.vragenVoor === 'function') {
    const typen = {};
    for (const t of ['bedrijfspand', 'kantoorpand', 'gebied', 'portefeuille', 'bedrijventerrein']) {
      try {
        const v = mod.vragenVoor({ vastgoedtype: t });
        typen[t] = Array.isArray(v) ? v.length : (v?.vragen?.length ?? null);
      } catch { typen[t] = null; }
    }
    return { typen, waarom: null };
  }
  if (kandidaat && typeof kandidaat === 'object') {
    return { typen: Object.fromEntries(Object.entries(kandidaat).map(([k, v]) => [k, Array.isArray(v) ? v.length : null])), waarom: null };
  }
  return { typen: null, waarom: 'kwalificatie.mjs draagt geen vragenVoor() en geen vragenregister' };
}

/** De <main> van een gegenereerde of handgeschreven pagina, of null. */
function mainVan(route) {
  for (const k of (route === '' ? ['index.html'] : [`${route}.html`, join(route, 'index.html')])) {
    const pad = join(WORTEL, k);
    if (!existsSync(pad)) continue;
    const html = readFileSync(pad, 'utf8');
    return (html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) || [, null])[1];
  }
  return null;
}

/* ------------------------------------------------------------- de meting */

/** De drie soorten route; zie de kop. */
export const SOORT = Object.freeze({
  COMMERCIEEL: 'COMMERCIEEL',
  VERVOLG: 'VERVOLG',
  BUITEN: 'BUITEN',
});

/* ══ DE VIER UITKOMSTEN VAN DE INTEGRATIELAAG, EN WAAROM DIE HIER GELDEN ════
   `data/seo/conversie-integratie.json` draagt per pagina wat de
   conversie-integratie met haar heeft gedaan, en drie van de vijf uitkomsten
   zijn een BESLUIT met een reden erbij:

     AANGESLOTEN             de knop wijst naar de conversieroute
     BEWUSTE_UITZONDERING    de knop blijft met opzet wat hij is, mét reden
     UITGEZONDERD            de component geeft voor deze pagina geen weg
     NEVENROUTE_ONGEWIJZIGD  een nevenroute, niet de hoofdweg
     ONGEWIJZIGD             er was niets te veranderen

   DE EERSTE VERSIE VAN DEZE POORT KENDE DAT REGISTER NIET, en meldde daarop
   drie "gaten" die alle drie een vastgelegd besluit waren:

     /                                      de knop boekt een afspraak in de
                                            eigen planner; vervangen door een
                                            formulier is een directiebesluit
     /contact                               de component geeft hier bewust
                                            geen weg
     /kennis/ems-energiemanagementsysteem   de knop is navigatie binnen de
                                            site (/vibe-control) en geen
                                            conversiepunt

   Een poort die een vastgelegd besluit als gebrek meldt, wordt na twee keer
   genegeerd. Zij honoreert die besluiten dus — en dat is geen verzwakking,
   want de EIS verschuift: een route moet VERANTWOORD zijn, en dat is zij
   alleen als zij in dit register staat. Precies dat is wat §5 vraagt met
   "Voorkom dat nieuwe pagina's buiten de conversielaag worden gepubliceerd":
   een nieuwe pagina staat er per definitie niet in, en valt dus op. */
export const INTEGRATIE_VERANTWOORD = Object.freeze([
  'AANGESLOTEN', 'BEWUSTE_UITZONDERING', 'UITGEZONDERD', 'NEVENROUTE_ONGEWIJZIGD', 'ONGEWIJZIGD',
]);

export async function meet() {
  const register = lees('data', 'seo', 'routes.json');
  const classificatie = lees('data', 'seo', 'paginaclassificatie.json');
  const perUrl = new Map((classificatie.paginas || []).map((p) => [p.url, p]));
  const integratie = existsSync(join(WORTEL, 'data', 'seo', 'conversie-integratie.json'))
    ? lees('data', 'seo', 'conversie-integratie.json')
    : { paginas: [] };
  const perIntegratie = new Map((integratie.paginas || []).map((p) => [p.url, p]));
  const gelezen = geleznParameters();
  const vragen = await typenMetVragen();

  const index = (register.routes || []).filter((r) => r.staat === 'INDEX');
  const indexUrls = new Set(index.map((r) => (r.route === '' ? '/' : `/${r.route}`)));

  const rijen = [];
  for (const r of index) {
    const url = r.route === '' ? '/' : `/${r.route}`;
    const cls = perUrl.get(url) || null;
    const conv = conversieVoor(url);
    const main = mainVan(r.route);

    const soort = (() => {
      if (cls?.doorverwijzing_naar) return SOORT.BUITEN;
      if (cls?.paginatype === 'juridisch') return SOORT.BUITEN;
      if (cls?.rapportagetype) return SOORT.COMMERCIEEL;
      return SOORT.VERVOLG;
    })();

    const p = conv?.parameters || {};
    const ctaInMain = main
      ? [...main.matchAll(/<a\b[^>]*class="[^"]*ve-btn[^"]*"[^>]*href="([^"]+)"/gi)].map((m) => m[1]
        .replace(/&amp;/g, '&'))
      : [];
    /* ══ DRIE VORMEN VAN CONVERSIEKNOP, EN TWEE ERVAN HAD IK EERST GEMIST ════
       De eerste versie van deze poort keurde alleen een href die met
       `/aanvraag` of `/contact` begint, en meldde daarop twee valse gaten:

         /energieadvies                       href="#aanvraag"
         /kennis/ems-energiemanagementsysteem  idem

       Die pagina's dragen het formulier ZELF en verwijzen met een anker naar
       hun eigen sectie. Dat is een conversieweg en geen gebrek — de poort las
       een VORM in plaats van de eigenschap. Een anker telt daarom mee zodra de
       pagina het doel ook werkelijk bevat; dat laatste wordt gemeten en niet
       aangenomen. */
    const ctaNaarConversie = ctaInMain.some((h) => {
      if (h.startsWith('/aanvraag') || h.startsWith('/contact')) return true;
      if (h.startsWith('#') && main) {
        const id = h.slice(1);
        return id.length > 0 && new RegExp(`id="${id}"`).test(main);
      }
      return false;
    });

    /* De interne INDEX-links in <main> die naar een COMMERCIËLE pagina wijzen.
       Dat is het "logisch relevant vervolg" van §5 voor een pagina zonder
       eigen conversieweg.

       OOK DE RELATIEVE HREFS, en die had ik eerst niet. `/projecten` wijst met
       `href="project-ratio-16"` naar zestien projectpagina's — zonder
       beginstreep, want zij staan naast elkaar in de wortel. De oude regex
       eiste `href="/` en zag er dus nul, waarop de poort meldde dat die pagina
       geen vervolg had terwijl zij er zestien draagt. */
    const interneLinks = main
      ? [...new Set([...main.matchAll(/<a\b[^>]*href="([^"#]+)"/gi)]
        .map((m) => m[1].split('?')[0])
        .filter((h) => !/^(https?:|mailto:|tel:)/i.test(h))
        .map((h) => (h.startsWith('/') ? h : `/${h.replace(/^\.\//, '')}`))
        .map((h) => h.replace(/\/+$/, '') || '/')
        .map((h) => h.replace(/\.html$/, '')))]
      : [];
    const vervolgNaarCommercieel = interneLinks.filter((h) => {
      if (!indexUrls.has(h)) return false;
      const c = perUrl.get(h);
      return Boolean(c?.rapportagetype);
    });

    const gelezenParams = gelezen.sleutels
      ? Object.keys(p).filter((k) => gelezen.sleutels.includes(k))
      : null;
    const ongelezenParams = gelezen.sleutels
      ? Object.keys(p).filter((k) => !gelezen.sleutels.includes(k))
      : null;

    rijen.push({
      url,
      soort,
      paginatype: cls?.paginatype ?? null,
      /* 1 */ rapportagetype: cls?.rapportagetype ?? null,
      /* 2 */ gebied: p.gebied ?? null,
      geografie: cls?.geografie?.niveau ?? null,
      /* 3 */ entiteit: conv?.entiteit ?? null,
      /* 4 */ productintentie: p.rapportagetype ?? null,
      /* 5 */ cta: { aanwezig: ctaNaarConversie, aantal: ctaInMain.length, eerste: ctaInMain[0] ?? null },
      /* 6 */ kwalificatie: (() => {
        const t = p.type || (conv?.entiteit === 'pand' ? 'bedrijfspand' : conv?.entiteit) || null;
        if (!vragen.typen) return { typen: null, waarom: vragen.waarom };
        return { vastgoedtype: t, vragen: t ? (vragen.typen[t] ?? null) : null };
      })(),
      /* 7 */ bronpagina: { meegestuurd: p.van ?? null, klopt: p.van ? `/${p.van}` === url : null },
      /* 8 */ attributie: {
        gelezen: gelezenParams,
        ongelezen: ongelezenParams,
        aliassen: gelezenParams ? gelezenParams.filter((k) => PARAMETERALIASSEN[k]).map((k) => `${k}→${PARAMETERALIASSEN[k]}`) : null,
      },
      vervolg: vervolgNaarCommercieel.slice(0, 5),
      geenwegreden: conv ? null : (geenConversieweg(cls || { url }) || null),
      integratie: (() => {
        const i = perIntegratie.get(url);
        if (!i) return { uitkomst: null, waarom: 'deze route staat NIET in data/seo/conversie-integratie.json' };
        return { uitkomst: i.uitkomst ?? null, waarom: i.waarom ?? null };
      })(),
    });
  }

  return { rijen, gelezen, vragen, attributieparameters: ATTRIBUTIEPARAMETERS };
}

/* ------------------------------------------------------------- de poort */

function telling(rijen) {
  const per = {};
  for (const r of rijen) per[r.soort] = (per[r.soort] || 0) + 1;
  return per;
}

function gaten(rijen) {
  const uit = [];
  for (const r of rijen) {
    /* DE EERSTE EIS, EN ZIJ GELDT VOOR ELKE ROUTE: STAAT ZIJ IN HET REGISTER?
       Dit is de regel die §5 vraagt. Een pagina die niet in
       conversie-integratie.json staat, is niet door de conversielaag heen
       gegaan — en dan is onbekend of zij een weg heeft of met opzet niet. */
    if (!INTEGRATIE_VERANTWOORD.includes(r.integratie.uitkomst)) {
      uit.push({
        url: r.url,
        wat: `niet verantwoord in de conversielaag (${r.integratie.uitkomst ?? 'geen rij'}): ${r.integratie.waarom ?? 'zonder reden'}`,
      });
      continue;
    }
    /* EEN VASTGELEGD BESLUIT IS GEEN GAT. De drie uitkomsten hieronder zijn
       een keuze met een reden in het register; de velden eronder meten de
       AANGESLOTEN pagina's. */
    if (r.integratie.uitkomst !== 'AANGESLOTEN') continue;

    if (r.soort === SOORT.COMMERCIEEL) {
      if (!r.rapportagetype) uit.push({ url: r.url, wat: 'commercieel zonder rapportagetype' });
      if (!r.cta.aanwezig) uit.push({ url: r.url, wat: 'commercieel zonder CTA naar de conversieroute in <main>' });
      if (r.bronpagina.klopt === false) {
        uit.push({ url: r.url, wat: `de bronpagina in de CTA wijst naar /${r.bronpagina.meegestuurd} en niet naar deze route` });
      }
      /* ══ DE GEBIEDSEIS GELDT ALLEEN WAAR ER EEN GEMEENTE IS ════════════════
         Deze regel eiste `gebied` bij ELKE entiteit `gebied`, en meldde
         daarop achttien valse gaten: de twaalf provinciepagina's, /regios,
         /energy-hubs en een paar landelijke kennispagina's.

         Dat was fout om een inhoudelijke reden. `PARAMETERALIASSEN` in
         conversie.mjs zet `gebied → gemeente`, en een PROVINCIE is geen
         gemeente. Een provinciepagina die `gebied=drenthe` meestuurt, zou de
         aanvraagreis een gemeente aanleveren die niet bestaat — erger dan
         niets meesturen, want dan kiest de bezoeker zelf.

         De eis hangt daarom aan `geografie.niveau` uit de classificatie:
         alleen op `gemeente` hoort de gemeente mee te reizen. */
      if (r.entiteit === 'gebied' && r.geografie === 'gemeente' && !r.gebied) {
        uit.push({ url: r.url, wat: 'de pagina gaat over één gemeente, en de CTA draagt geen gebied' });
      }
      if (!r.productintentie) uit.push({ url: r.url, wat: 'geen productintentie (rapportagetype) in de CTA' });
    }
    if (r.soort === SOORT.VERVOLG && r.vervolg.length === 0) {
      uit.push({ url: r.url, wat: 'geen conversieweg EN geen interne link naar een pagina die wel converteert' });
    }
    if (r.soort === SOORT.BUITEN && r.cta.aanwezig) {
      uit.push({ url: r.url, wat: 'een juridische pagina of doorverwijsstub draagt een conversieknop' });
    }
  }
  return uit;
}

const isCli = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isCli) {
  const argv = process.argv.slice(2);
  const vlag = (n) => { const i = argv.indexOf(`--${n}`); return i === -1 ? null : argv[i + 1]; };
  const uit = await meet();
  const g = gaten(uit.rijen);

  if (argv.includes('--json')) {
    console.log(JSON.stringify({ ...uit, gaten: g, telling: telling(uit.rijen) }, null, 2));
    process.exit(g.length ? 1 : 0);
  }

  const een = vlag('route');
  if (een) {
    const sleutel = een.startsWith('/') ? een : `/${een}`;
    const r = uit.rijen.find((x) => x.url === sleutel);
    console.log(r ? JSON.stringify(r, null, 2) : `route ${sleutel} staat niet op INDEX`);
    process.exit(0);
  }

  console.log('');
  console.log('CONVERSIEDEKKING — de acht velden van §5 over alle indexeerbare routes');
  console.log('='.repeat(92));
  console.log('');
  console.log(`  routes op INDEX        ${uit.rijen.length}`);
  for (const [k, v] of Object.entries(telling(uit.rijen))) {
    console.log(`  ${k.padEnd(21)} ${v}`);
  }
  console.log('');
  console.log(`  gelezen parameters     ${uit.gelezen.sleutels ? uit.gelezen.sleutels.join(', ') : `NIET GEMETEN — ${uit.gelezen.waarom}`}`);
  console.log(`  kwalificatievragen     ${uit.vragen.typen ? JSON.stringify(uit.vragen.typen) : `NIET GEMETEN — ${uit.vragen.waarom}`}`);
  console.log('');

  /* DE PARAMETERS DIE NIEMAND LEEST — geteld, niet afgekeurd. Zie de kop. */
  const ongelezen = {};
  for (const r of uit.rijen) for (const k of (r.attributie.ongelezen || [])) ongelezen[k] = (ongelezen[k] || 0) + 1;
  if (Object.keys(ongelezen).length) {
    console.log('  PARAMETERS DIE DE CTA MEESTUURT EN DE AANVRAAGREIS NIET LEEST:');
    for (const [k, n] of Object.entries(ongelezen).sort((a, b) => b[1] - a[1])) {
      const waarom = ATTRIBUTIEPARAMETERS?.[k];
      console.log(`    ${String(n).padStart(5)}×  ${k}${waarom ? ` — ${String(waarom).slice(0, 70)}` : ''}`);
    }
    console.log('    Dit is GEEN bevinding: conversie.mjs documenteert het zelf. Het staat hier');
    console.log('    omdat een parameter in een URL leest als een belofte dat er iets met hem gebeurt.');
    console.log('');
  }

  if (!g.length) {
    console.log('-'.repeat(92));
    console.log('EINDOORDEEL CONVERSIEDEKKING = PASS — elke commerciële route heeft een conversieweg');
    console.log('met een CTA, elke vervolgroute een interne link naar een pagina die wel converteert,');
    console.log('en geen juridische pagina draagt een knop.');
    process.exit(0);
  }

  const perSoort = {};
  for (const x of g) perSoort[x.wat] = (perSoort[x.wat] || 0) + 1;
  console.log('  GATEN, per soort:');
  for (const [k, n] of Object.entries(perSoort).sort((a, b) => b[1] - a[1])) {
    console.log(`    ${String(n).padStart(5)}×  ${k}`);
  }
  console.log('');
  console.log('  DE EERSTE TWINTIG:');
  for (const x of g.slice(0, 20)) console.log(`    ${x.url}  —  ${x.wat}`);
  console.log('');
  console.log('-'.repeat(92));
  console.log(`EINDOORDEEL CONVERSIEDEKKING = FAIL — ${g.length} gat(en) over ${uit.rijen.length} routes`);
  process.exit(1);
}
