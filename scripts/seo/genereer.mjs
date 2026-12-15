/* ============================================================================
   VIBE ENERGY — GENERATOR
   ----------------------------------------------------------------------------
   Schrijft HTML voor elke INDEX-route die niet al bestond. PENDING-routes
   krijgen GEEN bestand, geen sitemapregel, geen canonical en geen interne
   link — dat is het hele punt van de toestandsmachine.

   Draaien: node scripts/seo/genereer.mjs
   Daarna:  node scripts/seo/sitemap.mjs && node scripts/seo/audit.mjs
   ============================================================================ */
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { HOST, href, url, bestand, routeGemeente, routeGemeenteFamilie, routeProvincie, routeProvincieFamilie, REGIO_WORTEL } from './lib/paden.mjs';
import { conversieVoor, PROPOSITIES } from './lib/conversiepropositie.mjs';
import { omschrijvingGemeente, omschrijvingProvincie } from './lib/zoekfragment.mjs';
import { pagina, opening, directAntwoord, tekstsectie, kaarten, specs, faqSectie, verwant, conversie, esc, bronregel, ic, zetNavToets, mediaBlok, canvasband, beeldband, methodologie, noot, adresblok } from './lib/sjabloon.mjs';
import { beeldTag, beeldVoor, beeldenVoor } from './lib/beeld.mjs';
/* ============================================================================
   SEO-03 — DE GENERATOR LEEST DE GEBIEDSPROFIELEN
   ----------------------------------------------------------------------------
   GEMETEN OP 5 DECEMBER 2026 met `zonderCommentaar()` en `zonderTekenreeksen()`
   over de CODE van dit bestand: 'gebiedsprofielen' kwam er niet in voor, en
   ook niet in bouw-routes.mjs, lib/regio-inhoud.mjs of genereer-nationaal.mjs.
   De 342 vooraf berekende profielen hadden dus geen enkele afnemer in de
   generator; de lokale gegevens per pagina kwamen uit de bewijsregisters.

   Deze import is die aansluiting. De PROJECTIE wordt niet hier gemaakt — zie
   de kop van lib/gebiedsprofiel.mjs voor de twee poorten die `voorSeo()` in de
   profielenlaag al draagt en die een eigen projectie hier zou missen.
   ========================================================================== */
import {
  profielVoor, profielProse, profielLead, bouwjaarRijen, bouwjaarNoot,
  samenstellingRegel,
} from './lib/gebiedsprofiel.mjs';

/* ------------------------------------------------------------- regiohero
   Elke regiopagina had een tekstopening zonder beeld. Een gemeente MET een
   eigen project krijgt de foto van dat project; alle andere krijgen het
   onderwerpsbeeld voor regio.

   Een projectfoto uit een ANDERE gemeente is hier uitdrukkelijk verboden. Van
   de 337 gemeentepagina's hebben er elf een eigen project; de overige 326
   zeggen in hun eigen tekst dat Vibe daar nog niets heeft opgeleverd — "niet
   om werk te suggereren dat er niet is". Een foto van elders zou precies dat
   doen, en docs/vibe-claims-register-v2.md verbiedt die suggestie.

   Een slug zonder bestand valt terug op het onderwerpsbeeld in plaats van de
   bouw te breken: het projectregister en de assetmap kunnen uiteenlopen, en
   349 pagina's mogen daar niet op stuklopen. */
/* Een beeldbreuk halverwege de pagina.

   De regiopagina's hadden EEN visuele gebeurtenis, het openingsbeeld, en
   daarna acht tekstsecties achter elkaar. Gemeten op regios/gelderland/arnhem:
   9 secties, 8 DOCUMENT, langste tekstreeks 8.

   De breuk draagt BEWUST geen kop en geen zin. Een regiopagina heeft geen
   regel die hier thuishoort, en een zin die voor deze plek wordt verzonnen is
   een claim zonder bron. Het onderschrift is de alt-tekst van het beeld zelf:
   die beschrijft wat er te zien is en beweert verder niets. */
/* Het beeld voor de beeldband halverwege een regiopagina. Slot 1 van de set;
   het openingsbeeld is slot 0 en de beeldbreuk slot 2, dus alle drie tonen een
   ander onderwerp. */
function bandBeeld(route) {
  const b = beeldenVoor(route, 'regio', 3);
  const t = b[1] || b[0];
  try {
    return beeldTag({
      basis: t.basis,
      alt: t.alt,
      sizes: '(min-width:1100px) 440px, (min-width:900px) 40vw, 100vw',
    });
  } catch (e) {
    return null;
  }
}

function beeldbreuk(route, type) {
  const b = beeldenVoor(route, type);
  const t = b[2] || b[1] || b[0];
  return canvasband({
    img: beeldTag({ basis: t.basis, alt: t.alt, sizes: '(min-width:1200px) 1216px, 100vw' }),
    voet: t.alt,
  });
}

/* Zet de beeldbreuk midden in de pagina in plaats van onderaan. Een pagina
   waarvan het enige beeld op 90% van de hoogte staat, leest als tekst met een
   plaatje eronder. */
function ritme(delen, breuk) {
  const d = delen.filter(Boolean);
  if (!breuk || d.length < 4) return d.join('\n\n');
  const i = Math.floor(d.length / 2);
  return [...d.slice(0, i), breuk, ...d.slice(i)].join('\n\n');
}

function regioHero(eigenProjecten, route) {
  const p = (eigenProjecten || [])[0];
  if (p && p.slug) {
    const basis = 'assets/projects/' + String(p.slug).replace(/^project-/, '');
    try {
      return mediaBlok({
        verhouding: '21x9',
        diepte: 'diep',
        img: beeldTag({
          basis,
          alt: `${p.titel || p.naam || 'Project van Vibe Energy'}${p.plaats ? ' in ' + p.plaats : ''}`,
          sizes: '(min-width:1200px) 1216px, 100vw',
          lazy: false,
          fetchpriority: 'high',
        }),
        stijl: 'margin-top:var(--ve-s-2xl)',
      });
    } catch (e) {
      /* geen bestand voor deze slug — dan het onderwerpsbeeld, niet een gok */
    }
  }
  /* De route MOET mee. Stond hier eerst beeldVoor('', 'regio'), en dan valt
     de rotatie in beeld.mjs altijd op dezelfde hash van de lege string:
     gemeten kregen 348 pagina's hetzelfde assets/netcongestie-hero. Precies
     het sjabloongevoel dat deze ronde moest wegnemen. */
  const t = beeldenVoor(route || '', 'regio')[0];
  return mediaBlok({
    verhouding: '21x9',
    diepte: 'diep',
    img: beeldTag({ basis: t.basis, alt: t.alt, sizes: '(min-width:1200px) 1216px, 100vw', lazy: false, fetchpriority: 'high' }),
    stijl: 'margin-top:var(--ve-s-2xl)',
  });
}
import { artikel, dienst, faq as faqLd, gebied } from './lib/schema.mjs';
import { Linkmotor, naamVan } from './lib/links.mjs';
import { Vingerafdrukken, PLAATSHOUDER as VINGER_PLAATSHOUDER } from './lib/vingerafdruk.mjs';
import { vastgehoudenRoutes } from './lib/herstelwachtrij.mjs';
import {
  netbeheerderAlinea,
  terreinenAlinea,
  vestigingenAlinea,
  congestieAlinea,
  congestieKort,
  bedrijfstakProfielBlok,
  profielAdvies,
  stuurTakken,
  TAK_NAAR_SECTOR,
  LQ_STERK,
  puntNa,
  projectenBlok,
  FAMILIE_BELOFTE,
  getal,
  naamMetVarianten,
  naamvariantRegel,
} from './lib/regio-inhoud.mjs';
/* DE KOP VAN EEN GEMEENTEPAGINA KOMT UIT EEN GEMETEN LOKAAL FEIT (G-482f7456).
   Zie lib/gemeentekop.mjs voor de drie feiten en de vormen die erop rusten. */
import { feitenVanGemeente, kopVoorGemeente } from './lib/gemeentekop.mjs';

const hier = dirname(fileURLToPath(import.meta.url));
const wortel = resolve(hier, '..', '..');
const lees = (...p) => JSON.parse(readFileSync(resolve(wortel, ...p), 'utf8'));

const reg = lees('data', 'seo', 'routes.json');
const provincies = lees('data', 'geo', 'provincies.json').provincies;
const gemeenten = lees('data', 'geo', 'gemeenten.json').gemeenten;
const opl = lees('data', 'seo', 'oplossingen.json');
const vestBron = lees('data', 'bewijs', 'vestigingen.json');
const terrBron = lees('data', 'bewijs', 'bedrijventerreinen.json');
const nbBron = lees('data', 'bewijs', 'netbeheerders.json');
const projBron = lees('data', 'bewijs', 'projecten-geo.json');
const takBron = lees('data', 'bewijs', 'bedrijfstakken.json');

const register = new Map(reg.routes.map((r) => [r.route, r]));
const { alleTerreinen: alleTerreinenSeo } = await import('./lib/terreinen.mjs');
const { naamNet: terreinNaamNet } = await import('./genereer-terreinen.mjs');

const motor = new Linkmotor(register);

/* De voorwaardelijke navigatie-items (nu: /nieuws) mogen alleen in de
   <noscript>-navigatie staan als hun route echt op INDEX staat. Dit MOET vóór
   de eerste pagina gezet worden, anders draagt de eerst gegenereerde pagina
   een andere navigatie dan de rest. */
zetNavToets((route) => motor.isIndex(route));

const provOp = new Map(provincies.map((p) => [p.provinciecode, p]));
const gemOp = new Map(gemeenten.map((g) => [g.gemeentecode, g]));
const famOp = new Map(opl.families.map((f) => [f.slug, f]));

/* Bronverwijzingen, één keer gedefinieerd zodat elke pagina dezelfde bron en
   datum noemt. */
/* DE JAARGANG VAN DE GEBIEDSPROFIELEN, en zij komt uit de INDEX en niet uit de
   klok. De bestanden heten `GM0202@2026.json`; wie hier `getFullYear()` zet,
   leest op 1 januari 2027 geen enkel profiel meer en de secties verdwijnen dan
   stil van 342 pagina's. De index zegt welke jaargang er werkelijk ligt. */
const PROFIELJAAR = (() => {
  try {
    const idx = lees('data', 'gebiedsprofielen', 'index.json');
    const jaren = [...new Set((idx.profielen || [])
      .filter((r) => r.soort === 'gemeente' && r.jaargang)
      .map((r) => Number(r.jaargang)))].sort((a, b) => b - a);
    return jaren[0] || null;
  } catch {
    /* Geen index is geen jaargang. `profielVoor()` geeft dan `ok: false` met
       de reden en de secties vervallen — met een reden, niet stil. */
    return null;
  }
})();

const BRON = {
  vestigingen: { naam: `CBS, tabel ${'81575NED'} — vestigingen van bedrijven per gemeente`, url: 'https://opendata.cbs.nl/statline/#/CBS/nl/dataset/81575NED/table', datum: vestBron.bron_datum },
  /* De URL komt UIT HET REGISTER dat de licentie vastlegt, niet uit een
     letterlijke waarde hier. Tot 4 december 2026 stond zij hier hardgecodeerd
     terwijl `data/bewijs/bedrijventerreinen.json` de licentie in proza noemde;
     de §16-poort kon de aangehaalde bron toen niet aan een licentie koppelen.
     Eén plek voor het kenmerk betekent dat die twee niet meer uiteen kunnen lopen. */
  terreinen: { naam: 'IBIS Bedrijventerreinen (Interprovinciaal Overleg, CC0)', url: terrBron.licentie_registratie_url, datum: terrBron.bron_datum },
  netbeheer: { naam: 'Netbeheergebieden elektriciteit, Stichting Mijnaansluiting.nl', url: 'https://data.overheid.nl/dataset/81000-netbeheergebieden-elektriciteit--gas--media--riolering--warmte-en-water', datum: nbBron.bron_datum },
  geo: { naam: 'CBS gemeente-indeling 2026 / PDOK Bestuurlijke Grenzen', url: 'https://www.pdok.nl/', datum: '2026-10-10' },
  bedrijfstakken: {
    naam: `CBS, tabel ${'81575NED'} — vestigingen van bedrijven per bedrijfstak en gemeente`,
    url: 'https://opendata.cbs.nl/statline/#/CBS/nl/dataset/81575NED/table',
    datum: takBron.bron_datum,
  },
};

/* De wijzigingsdatum komt uit de INHOUD, niet uit de klok. Zie de uitleg in
   lib/vingerafdruk.mjs: elke pagina wordt gerenderd met een plaatshouder op
   de datumplek, die uitvoer wordt gehasht, en alleen een pagina met een
   veranderde hash krijgt de bouwdatum.

   WELKE DATUM EEN GEWIJZIGDE PAGINA KRIJGT — HIER ZAT EEN GAT.

   Dit was `process.env.ROUTES_DATUM || reg._gegenereerd`, en `_gegenereerd`
   schuift per ontwerp alleen op als de ROUTESET verandert (bouw-routes.mjs:606:
   een hash over elke route met haar staat). Dat is juist voor het register,
   maar het is de verkeerde klok voor een INHOUDSwijziging: de routeset en de
   inhoud veranderen onafhankelijk van elkaar.

   Gemeten in SEO 3.2, en precies de reden dat dit nu anders is: de
   inhoudscorrecties van deze release wijzigden de vingerafdruk van 346
   routes, terwijl de routeset identiek bleef (430 INDEX / 17 NOINDEX /
   4.254 PENDING). Alle 346 kregen daardoor `gewijzigd = 2026-10-12`, de
   datum van de vorige release, en de sitemap bleef byte-identiek. De
   bronvermelding op 326 gemeentepagina's was gerepareerd en de sitemap zei
   tegen Google dat er niets was veranderd. Een lastmod die een echte
   wijziging verzwijgt is net zo onwaar als een lastmod die een wijziging
   verzint — alleen de verkeerde kant op, en daarom lastiger te zien.

   De klok is hier veilig en bij `_gegenereerd` was hij dat niet, om één
   reden: het grootboek is de poortwachter. Alleen een route met een
   VERANDERDE hash komt bij deze datum. Is de inhoud gelijk, dan houdt
   verwerk() de opgeslagen datum en raakt de klok de uitvoer niet. Een
   ketenrun zonder inhoudswijziging is dus nog steeds byte-identiek, ook
   achttien maanden later — dat is wat de klokpoort in poort.yml toetst.

   INHOUD_DATUM bestaat zodat die poort een datum kan pinnen zonder de
   routeset aan te raken; ROUTES_DATUM blijft werken voor wie beide in één
   keer wil zetten. */
const vingers = new Vingerafdrukken(
  resolve(wortel, 'data', 'seo', 'vingerafdrukken.json'),
  process.env.INHOUD_DATUM || process.env.ROUTES_DATUM || new Date().toISOString().slice(0, 10)
);

const geschreven = [];

/* ══ DE HERSTELWACHTRIJ — EEN LIVE URL HOUDT HAAR GOEDGEKEURDE BYTES ════════
   Staat een route in data/seo/herstelwachtrij.json, dan schrijft de generator
   de GOEDGEKEURDE html uit die wachtrij in plaats van de kandidaat. De URL
   blijft dus live met de versie die poort 11 wél haalde; de kandidaat wacht op
   brongegevens die hem onderscheidend maken.

   DRIE DINGEN GEBEUREN HIER MET OPZET NIET, elk met een gemeten reden.

   1 `vingers.verwerk()` WORDT NIET AANGEROEPEN. Die functie legt hash én datum
     vast (vingerafdruk.mjs:103-129). Zou de kandidaat er doorheen gaan, dan
     kreeg de route de hash van de kandidaat en de bouwdatum, terwijl er oude
     bytes op schijf komen — en dan meldt sitemap.mjs:74-76 "gewijzigd" over
     tekst die niet is veranderd. Omdat `schrijf()` in vingerafdruk.mjs:178
     samenvoegt in plaats van overschrijft, blijft de oude rij staan zodra wij
     hem met rust laten.
   2 DE ROUTE BLIJFT IN HET MANIFEST. `geschreven` voedt data/seo/gegenereerd.json
     (regel 1748-1761); valt de route daaruit, dan ziet herstel-bestaand.mjs
     haar als handgeschreven en raakt de opruimlus haar nooit meer.
   3 DE STAAT WORDT NIET AANGERAAKT. De route blijft INDEX. Zou zij naar PENDING
     gaan, dan wist de opruimlus hieronder haar live bestand en blokkeert
     publicatiecontract.mjs ("geen route die LIVE op INDEX staat verdwijnt").

   De bytes komen uit het wachtrijbestand en niet van schijf, want qa-lastmod
   bouwt een proefrepo ZONDER de gegenereerde mappen; daar bestaat het
   goedgekeurde bestand niet. `data/` wordt wél gekopieerd, dus de wachtrij
   reist mee en de uitkomst blijft een pure functie van gecommitte invoer. */
/* ══ PASS 1 NEGEERT DE WACHTRIJ, PASS 2 PAST HAAR TOE ══════════════════════
   EN DAT IS EEN GEMETEN FOUT UIT DE EERSTE VERSIE. Zonder dit onderscheid is
   het besluit CIRCULAIR: pass 1 schreef dan al de vastgehouden versies, de
   wachtrijstap mat die boom, zag nul overtredende paren, concludeerde dat de
   kandidaten genezen waren, leegde de wachtrij — en pass 2 schreef de
   kandidaten terug. Gemeten uitkomst: `EINDOORDEEL POORT = FAIL`, en vier
   bestanden gewijzigd op een gecommitte boom.

   "Nul overtredende paren" betekent namelijk "deze boom is groen", niet "de
   kandidaat is nu aanvaardbaar". Om te beoordelen of een vastgehouden
   kandidaat ONDERSCHEIDEND genoeg is geworden, moet de wachtrijstap de
   KANDIDAAT meten — en die staat er alleen als pass 1 de wachtrij negeert.

   Zo werkt het herstel uit §3 ook echt: de kandidaat wordt elke ronde opnieuw
   gebouwd en gemeten, en zodra hij de drempel haalt verdwijnt de route uit de
   wachtrij en publiceert zijn nieuwe versie. */
const NEGEER_WACHTRIJ = process.argv.includes('--negeer-wachtrij');
const vastgehouden = NEGEER_WACHTRIJ ? new Map() : vastgehoudenRoutes();
if (NEGEER_WACHTRIJ) {
  console.log('  herstelwachtrij: GENEGEERD (pass 1 — de kandidaten moeten meetbaar zijn)');
} else if (vastgehouden.size) {
  console.log(`  herstelwachtrij: ${vastgehouden.size} route(s) houden hun goedgekeurde versie`);
}

function schrijf(route, html) {
  const pad = resolve(wortel, bestand(route));
  mkdirSync(dirname(pad), { recursive: true });
  const vast = vastgehouden.get(route);
  if (vast !== undefined) {
    writeFileSync(pad, vast);
    geschreven.push(bestand(route));
    return;
  }
  writeFileSync(pad, vingers.verwerk(route, html));
  geschreven.push(bestand(route));
}

/* ------------------------------------------------- opruimen van oude output
   Een route die van INDEX naar PENDING gaat moet zijn bestand kwijtraken,
   anders blijft er een pagina staan die nergens meer bij hoort. Het manifest
   van de vorige run is daarvoor de administratie. */
const manifestPad = resolve(wortel, 'data', 'seo', 'gegenereerd.json');
if (existsSync(manifestPad)) {
  const vorige = JSON.parse(readFileSync(manifestPad, 'utf8'));
  const nuIndex = new Set(reg.routes.filter((r) => r.staat === 'INDEX' && !r.bestaand).map((r) => bestand(r.route)));
  for (const f of vorige.bestanden || []) {
    if (nuIndex.has(f)) continue;
    const p = resolve(wortel, f);
    if (existsSync(p)) {
      rmSync(p);
      console.log(`opgeruimd (niet langer INDEX): ${f}`);
    }
  }
}

/* ============================================================ hulpstukken */

function bewijsVanGemeente(code) {
  const profiel = takBron.per_gemeente[code] || null;
  return {
    vestigingen: vestBron.per_gemeente[code] ?? null,
    terreinen: terrBron.per_gemeente[code] || [],
    netbeheerder: nbBron.per_gemeente[code] || null,
    projecten: projBron.per_gemeente[code] || [],
    /* De periode reist mee in het profiel, zodat de bronregel op de pagina
       het peiljaar kan noemen zonder dat regio-inhoud.mjs het bronbestand
       hoeft te kennen. _min_lq reist om dezelfde reden mee: de pagina legt
       uit waarom een locatiequotient ontbreekt, en die grens (50 vestigingen)
       staat in het bewijsbestand en niet in de inhoudsmodule. */
    bedrijfstakken: profiel
      ? { ...profiel, _periode: takBron.periode, _min_lq: takBron.min_vestigingen_voor_lq }
      : null,
  };
}

/* ============================================================================
   DE METHODOLOGIE VAN ÉÉN REGIOPAGINA
   ----------------------------------------------------------------------------
   FC §25 vraagt "Transparante methodologie". Gemeten op 4 december 2026 stond
   die in deze laag nergens als zodanig: nul pagina's met een blok dat zegt
   hoe een getal tot stand komt. De rekenregels stonden wel in de prosa, maar
   alleen waar ze toevallig nodig waren — "geteld naar het aantal gemeenten
   waarvan het grootste deel onder hen valt" op 12 pagina's en "per gemeente
   bepaald en per gemeente afgerond" op 8.

   De onderbouwde VERGELIJKING bestond al wel, en dat is hier van belang omdat
   het de verleiding wegneemt om haar nog een keer te bouwen:
   `bedrijfstakProfielBlok()` zet het locatiequotient tegen heel Nederland en
   staat op 349 van de 350 regiopagina's. Dit blok legt uit HOE dat quotient
   wordt berekend en wat het niet zegt; het vervangt die vergelijking niet.

   ELKE RIJ DRAAGT DE EIGEN WAARDEN VAN DE PAGINA. Een blok met voor elke
   gemeente dezelfde tekst zou de overlap tussen 337 zusterpagina's verhogen,
   en poort 11 viel eerder op precies dat patroon om — 45 van de 92.665 paren
   op een jaccard van 0,63 tegen een drempel van 0,60. De gemeentecode, de
   aantallen, de zekerheid van de netbeheerder en de peiljaren verschillen per
   pagina en dragen die overlap dus niet.
   ========================================================================== */
/**
 * De aanroeper geeft de GROOTHEDEN mee en niet een bewijsobject: op de
 * provinciepagina zijn de aantallen opgeteld over de gemeenten en bestaat er
 * geen `bewijsVanGemeente()`-record voor. Een lijst nabouwen alleen om er
 * `.length` van te kunnen lezen, zou een vorm zijn die niets betekent.
 */
function methodologieRijen(gebiedsnaam, bw, { code = null, aantalGemeenten = null } = {}) {
  const rijen = [];

  if (bw.vestigingen !== null && bw.vestigingen !== undefined) {
    rijen.push({
      wat: 'Het aantal vestigingen van bedrijven',
      hoe:
        `Overgenomen uit CBS-tabel 81575NED${code ? ` voor gebiedscode ${esc(code)}` : ''}`
        + `${aantalGemeenten ? `, opgeteld over de ${getal(aantalGemeenten)} gemeenten van dit gebied` : ''}. `
        + 'Wij tellen niets bij en schatten niets in; staat een vestiging niet in het register, dan staat zij hier niet.',
      nietGezegd:
        'hoe groot die bedrijven zijn, hoeveel stroom zij afnemen, of hoeveel van hen een '
        + 'grootverbruikaansluiting hebben. Een vestiging is een inschrijving en geen pand.',
    });
  }

  if (bw.terreinenAantal) {
    rijen.push({
      wat: 'Het aantal bedrijventerreinen',
      hoe:
        `Geteld als het aantal terreinen uit het IBIS-register waarvan de ligging binnen `
        + `${esc(gebiedsnaam)} valt — per terrein, niet per hectare en niet per bedrijf.`,
      nietGezegd:
        'of er op die terreinen nog transportcapaciteit vrij is, en niets over de bezettingsgraad.',
    });
  }

  if (bw.bedrijfstakken) {
    const min = bw.bedrijfstakken._min_lq;
    rijen.push({
      wat: 'De vergelijking met het landelijke beeld',
      hoe:
        `Per bedrijfstak het aandeel van de vestigingen in ${esc(gebiedsnaam)}, gedeeld door hetzelfde `
        + 'aandeel voor heel Nederland. Dat quotient heet een locatiequotient. Boven '
        + `${String(LQ_STERK).replace('.', ',')} noemt deze pagina een bedrijfstak relatief sterk `
        + `vertegenwoordigd. Een bedrijfstak met minder dan ${getal(min)} vestigingen krijgt geen quotient: `
        + 'bij zulke kleine aantallen beweegt het cijfer te hard op een enkele inschrijving.',
      nietGezegd:
        'iets over de omvang, de omzet of het energieverbruik van die bedrijven. Een bedrijfstak die '
        + 'hier relatief sterk is, kan in absolute aantallen klein zijn.',
    });
  }

  if (bw.netbeheerder) {
    const nb = bw.netbeheerder;
    const zeker = {
      EENDUIDIG: 'Het hele gebied valt onder één netbeheergebied.',
      OVERWEGEND:
        `Het grootste deel van de oppervlakte valt onder één netbeheerder (ongeveer `
        + `${nb.aandeel_grootste}%); een rand valt onder een andere.`,
    }[nb.zekerheid] || 'Dit gebied valt onder meer dan één netbeheergebied.';
    rijen.push({
      wat: 'De netbeheerder',
      hoe:
        'Bepaald door de gebiedsgrens over de netbeheergebieden voor elektriciteit te leggen en te kijken '
        + `welk deel van de oppervlakte onder welke netbeheerder valt. ${zeker}`,
      nietGezegd:
        'wie de netbeheerder op uw eigen adres is. Die hangt van het adres af en niet van de gemeente; '
        + 'controleer dat voordat u een aanvraag doet.',
    });
  }

  rijen.push({
    wat: 'Opgeleverd werk',
    hoe:
      bw.projectenAantal
        ? `De ${getal(bw.projectenAantal)} ${bw.projectenAantal === 1 ? 'installatie' : 'installaties'} die `
          + `Vibe Energy in ${esc(gebiedsnaam)} heeft opgeleverd en die met een eigen projectpagina zijn `
          + 'vastgelegd. Alleen opgeleverd werk telt mee: een opdracht in uitvoering staat hier niet.'
        : `Hier staat geen opgeleverd werk, en deze pagina zegt dat ook. Wij noemen ${esc(gebiedsnaam)} daarom `
          + 'niet als dienstgebied in de machineleesbare gegevens van deze pagina.',
    nietGezegd:
      bw.projectenAantal
        ? 'dat elke andere oplossing hier ook is aangetoond. Per oplossing staat apart welke installatie '
          + 'dat doet.'
        : null,
  });

  return rijen;
}

/* Telt de bedrijfstakken van een lijst gemeenten op tot één profiel en
   berekent het locatiequotient tegen hetzelfde landelijke aandeel dat de
   gemeentepagina's gebruiken. Zo is 'twee keer landelijk' op een
   provinciepagina dezelfde maat als op een gemeentepagina. */
function provincieProfiel(lijstGemeenten) {
  const som = new Map();
  let totaalCbs = 0;
  for (const g of lijstGemeenten) {
    const pr = takBron.per_gemeente[g.gemeentecode];
    if (!pr) continue;
    totaalCbs += pr.totaal_cbs || 0;
    for (const t of pr.takken) som.set(t.sbi, (som.get(t.sbi) || 0) + t.vestigingen);
  }
  if (!som.size) return null;
  const totaalSecties = [...som.values()].reduce((a, b) => a + b, 0);
  const takken = [...som.entries()].map(([sbi, vestigingen]) => {
    const s = takBron.secties[sbi];
    const aandeel = vestigingen / totaalSecties;
    const landAandeel = takBron.landelijk_aandeel[sbi];
    const lq = landAandeel ? aandeel / landAandeel : null;
    return {
      sbi,
      letter: s.letter,
      naam: s.naam,
      vestigingen,
      aandeel_pct: Math.round(aandeel * 1000) / 10,
      lq: lq === null ? null : Math.round(lq * 100) / 100,
      /* Op provincieniveau is elk aantal groot genoeg; de drempel bestond
         alleen om CBS-afronding bij kleine gemeenten af te vangen. */
      lq_publiceerbaar: lq !== null && vestigingen >= takBron.min_vestigingen_voor_lq,
    };
  });
  takken.sort((a, b) => b.vestigingen - a.vestigingen);
  return {
    totaal_cbs: totaalCbs,
    totaal_secties: totaalSecties,
    takken,
    _periode: takBron.periode,
    /* Ook op provincieniveau blijft een gat over: negen van de twaalf
       provincies houden 1 tot 2 takken zonder locatiequotient (gemeten,
       meestal delfstoffenwinning met 5 tot 35 vestigingen). De drempel reist
       dus mee, want de pagina moet dat gat kunnen uitleggen. */
    _min_lq: takBron.min_vestigingen_voor_lq,
  };
}

/** Families met een INDEX-pagina voor deze gemeente. */
function familiesVanGemeente(g) {
  return opl.families
    .map((f) => ({ f, route: routeGemeenteFamilie(g.provincie_slug, g.slug, f.slug) }))
    .filter((x) => motor.isIndex(x.route))
    .map((x) => ({ naam: x.f.naam, belofte: FAMILIE_BELOFTE[x.f.slug] || x.f.naam, route: x.route, slug: x.f.slug }));
}

function familiesVanProvincie(p) {
  return opl.families
    .map((f) => ({ f, route: routeProvincieFamilie(p.slug, f.slug) }))
    .filter((x) => motor.isIndex(x.route))
    .map((x) => ({ naam: x.f.naam, belofte: FAMILIE_BELOFTE[x.f.slug] || x.f.naam, route: x.route, slug: x.f.slug }));
}

function gemeentenMetPagina(p) {
  return gemeenten
    .filter((g) => g.provinciecode === p.provinciecode)
    .map((g) => ({ g, route: routeGemeente(g.provincie_slug, g.slug) }))
    .filter((x) => motor.isIndex(x.route));
}

function provinciesMetPagina() {
  return provincies.map((p) => ({ p, route: routeProvincie(p.slug) })).filter((x) => motor.isIndex(x.route));
}

/* ------------------------------------------------------------- claimbasis
   Een uitspraak over GEREALISEERD WERK wordt altijd uit projBron afgeleid,
   nooit uit de paginadekking. gemeentenMetPagina() beantwoordt een andere
   vraag — welke gemeenten een eigen pagina hebben — en die twee zijn door
   elkaar gehaald: /regios claimde 'gerealiseerde projecten in 12 provincies
   en 337 gemeenten' terwijl het 16 projecten in 11 gemeenten in 4 provincies
   zijn, en vier provinciepagina's noemden samen 162 gemeenten waar niets is
   opgeleverd. De paginadekking mag nooit de drager van een projectclaim zijn,
   ook niet wanneer de twee verzamelingen vandaag toevallig samenvallen.
   Poort 17 in audit.mjs toetst dit nu per pagina. */
function gemeentenMetProject(p) {
  return gemeenten
    .filter((g) => g.provinciecode === p.provinciecode)
    .filter((g) => (projBron.per_gemeente[g.gemeentecode] || []).length > 0)
    .map((g) => ({ g, route: routeGemeente(g.provincie_slug, g.slug) }));
}

function projectenVanProvincie(p) {
  return gemeentenMetProject(p).flatMap((x) =>
    (projBron.per_gemeente[x.g.gemeentecode] || []).map((pr) => ({ ...pr, gemeente: x.g.naam }))
  );
}

/* DE TERREINROUTES VAN ÉÉN GEMEENTE, uit dezelfde brug die de terreinpagina's
   zelf bouwt. Hier wordt niets nagerekend: `alleTerreinen()` levert de route en
   de naam, en `verwantBlok()` filtert op INDEX. De lijst wordt ÉÉN keer
   opgebouwd en per gemeente opgezocht; over 337 gemeenten zou een lus per
   gemeente het register 337 keer lezen. */
const terreinenPerGemeente = (() => {
  const uit = new Map();
  try {
    const lijst = alleTerreinenSeo({ gemeenten });
    for (const t of lijst) {
      if (!uit.has(t.gemeente.gemeentecode)) uit.set(t.gemeente.gemeentecode, []);
      uit.get(t.gemeente.gemeentecode).push({ route: t.route, naam: terreinNaamNet(t.naam) });
    }
  } catch (e) {
    console.log(`bedrijventerreinen: geen terreinlijst (${e.message}); de gemeentepagina's krijgen geen terreinlinks`);
  }
  return uit;
})();

function terreinroutesVan(g) {
  return terreinenPerGemeente.get(g.gemeentecode) || [];
}

/* DE ROUTE NAAR DE NETBEHEERDERPAGINA VAN DEZE GEMEENTE, of een lege lijst.
   De slug is de kleine-letterversie van de korte naam uit
   data/bewijs/netbeheerders.json ('Enexis' -> 'enexis'), dezelfde regel die
   pseo/entiteiten.mjs voor de netbeheerderfamilie gebruikt. `verwantBlok()`
   filtert daarna op INDEX, dus een netbeheerder zonder pagina valt weg. */
function netbeheerderRouteVan(g) {
  const nb = (nbBron?.per_gemeente || {})[g.gemeentecode];
  if (!nb || !nb.netbeheerder) return [];
  const slug = String(nb.netbeheerder).toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (!slug) return [];
  return [{ route: `netbeheerders/${slug}`, naam: nb.netbeheerder_naam || nb.netbeheerder }];
}

/** De verwante-blokken, altijd gefilterd op INDEX. */
function verwantBlok(route, groepen) {
  const schoon = groepen
    .map((g) => ({ kop: g.kop, items: motor.filter(g.items) }))
    .filter((g) => g.items.length);
  for (const g of schoon) motor.tel(route, g.items);
  return verwant(schoon);
}

/* ======================================================= /regios (wortel) */
function bouwRegioWortel() {
  const route = REGIO_WORTEL;
  if (!motor.isIndex(route)) return;
  const lijst = provinciesMetPagina();

  const rijen = lijst
    .map(({ p, route: pr }) => {
      /* De opsomming hoort bij de telling ervoor: gemeenten MET een project,
         niet gemeenten met een pagina. Een provincie zonder opgeleverd werk
         krijgt een eigen, ontkennende formulering in plaats van een nul met
         een gemeentelijst erachter. */
      const metProject = gemeentenMetProject(p);
      const projecten = projectenVanProvincie(p).length;
      const paginas = gemeentenMetPagina(p).length;
      return {
        kop: p.naam,
        tekst: projecten
          ? `${getal(projecten)} gerealiseerd${projecten === 1 ? ' project' : 'e projecten'} in ${getal(metProject.length)} gemeente${metProject.length === 1 ? '' : 'n'}: ${metProject
              .map((x) => esc(x.g.naam))
              .join(', ')}.`
          : `Nog geen opgeleverd project. ${getal(paginas)} gemeente${paginas === 1 ? '' : 'n'} met een gebiedspagina over de zakelijke energiecontext.`,
        route: pr,
        label: `Bekijk ${p.naam}`,
      };
    });
  motor.tel(route, lijst.map((x) => ({ route: x.route, naam: x.p.naam })));

  /* Landelijke claimbasis — uitsluitend uit projBron. */
  const provMetProject = lijst.filter((x) => projectenVanProvincie(x.p).length > 0);
  const gemMetProject = lijst.flatMap((x) => gemeentenMetProject(x.p));
  const projTotaal = lijst.reduce((a, x) => a + projectenVanProvincie(x.p).length, 0);

  const inhoud = ritme([
    opening({
      kruimels: [],
      kruimelLabel: "Regio's",
      naLead: regioHero(null, route),
      h1: "Regio's: energieprojecten, netbeheerders en bedrijventerreinen per gemeente",
      lead:
        'Vibe Energy werkt door heel Nederland. Deze regiopagina&rsquo;s beschrijven de zakelijke energiecontext ' +
        'per gebied &mdash; netbeheerder, bedrijvigheid, bedrijventerreinen &mdash; en laten zien w&aacute;&aacute;r ' +
        'er al iets is opgeleverd. Staat er bij uw gemeente geen project, dan betekent dat niet dat we er niet komen: ' +
        'alleen dat we er nog geen werk hebben dat we kunnen laten zien.',
      acties: [
        `<a class="ve-btn ve-btn--primair ve-btn--lg" href="${href('contact')}">Plan een adviesgesprek${ic('pijl')}</a>`,
        `<a class="ve-btn ve-btn--ghost ve-btn--lg" href="${href('projecten')}">Alle projecten</a>`,
      ],
    }),
    directAntwoord({
      vraag: 'In welke regio&rsquo;s is Vibe Energy actief?',
      /* De opsomming hoort DIRECT achter de eenheid die hij opsomt. In de
         eerste reparatie stond er 'in 11 gemeenten, verdeeld over 4
         provincies: <11 gemeentenamen>' — de spiegelvorm van precies de fout
         die werd gerepareerd, en poort 17 zag hem niet omdat zijn patroon de
         eenheid direct na het getal verwacht. Daarom staat de gemeentelijst nu
         meteen achter 'gemeenten' en krijgen de provincies hun eigen zin met
         hun eigen namen. */
      antwoord:
        `Vibe Energy is gevestigd in Arnhem en levert landelijk. Er zijn ` +
        `${getal(projTotaal)} opgeleverd${projTotaal === 1 ? ' project' : 'e projecten'} in ` +
        `${getal(gemMetProject.length)} gemeente${gemMetProject.length === 1 ? '' : 'n'}: ` +
        gemMetProject.map((x) => esc(x.g.naam)).join(', ') +
        `. Dat zijn ${getal(provMetProject.length)} provincie${provMetProject.length === 1 ? '' : 's'}: ` +
        provMetProject.map((x) => esc(x.p.naam)).join(', ') +
        `. Daarnaast staan er gebiedspagina&rsquo;s voor ${getal(lijst.length)} provincie${lijst.length === 1 ? '' : 's'} ` +
        `met de zakelijke energiecontext, ook waar nog geen project is opgeleverd.`,
      voorbehoud:
        'Het aantal opgeleverde projecten en het aantal gebiedspagina&rsquo;s zijn twee verschillende dingen. ' +
        'Een gebiedspagina zegt niets over gerealiseerd werk in dat gebied, en deze lijst is geen uitspraak over ' +
        'waar Vibe Energy wel of niet kan leveren.',
    }),
    kaarten({
      kop: 'Provincies met gerealiseerd werk',
      lead: 'Per provincie: wat er staat, in welke gemeenten, en welke oplossingen daar zijn aangetoond.',
      kaarten: rijen,
      variant: 've-sec--paper ve-sec--line-y',
    }),
    tekstsectie({
      kop: 'Waarom hier geen lijst van 342 gemeenten staat',
      prose:
        '<p>Een regiopagina heeft alleen zin als hij iets zegt wat een landelijke pagina niet zegt. Een pagina met ' +
        'een gemeentenaam en verder dezelfde tekst is geen informatie, maar ruis &mdash; voor de bezoeker en voor de ' +
        'zoekmachine.</p>' +
        '<p>Daarom publiceren we een gemeentepagina pas als er minstens twee onafhankelijke, verifieerbare feiten ' +
        'over die gemeente op staan die ergens anders niet staan. In de praktijk betekent dat: een opgeleverd ' +
        'project in die gemeente, naast de officiële cijfers over bedrijvigheid en bedrijventerreinen.</p>' +
        '<p>De overige gemeenten zitten wel in ons routeregister, met hun bewijs erbij. Zodra daar werk staat dat ' +
        'we mogen laten zien, komt de pagina erbij.</p>',
    }),
    verwantBlok(route, [
      { kop: 'Oplossingen', items: [
        { route: 'netcongestie', naam: naamVan('netcongestie') },
        { route: 'systeem-energieopslag', naam: naamVan('systeem-energieopslag') },
        { route: 'systeem-zonnepanelen', naam: naamVan('systeem-zonnepanelen') },
        { route: 'systeem-laadpalen', naam: naamVan('systeem-laadpalen') },
        { route: 'laadplein', naam: naamVan('laadplein') },
      ] },
      { kop: 'Achtergrond', items: [
        { route: 'kennis', naam: naamVan('kennis') },
        { route: 'toepassingen', naam: naamVan('toepassingen') },
        { route: 'sectoren', naam: naamVan('sectoren') },
        { route: 'subsidies', naam: naamVan('subsidies') },
      ] },
      { kop: 'Vibe Energy', items: [
        { route: 'projecten', naam: naamVan('projecten') },
        { route: 'over-ons', naam: naamVan('over-ons') },
        { route: 'contact', naam: naamVan('contact') },
      ] },
    ]),
    conversie({
      kop: 'Werkt u in een gemeente die er niet bij staat?',
      tekst:
        'Dat is geen bezwaar. Vertel ons waar uw locatie staat en wat er knelt; wij komen kijken of het met de ' +
        'bestaande aansluiting op te lossen is.',
      primair: { route: 'contact', label: 'Plan een adviesgesprek' },
    }),
  ], beeldbreuk(route, 'regio'));

  schrijf(
    route,
    pagina({
      route,
      titel: "Regio's — waar Vibe Energy heeft gebouwd | Vibe Energy",
      beschrijving:
        'Gerealiseerde energie-infrastructuur van Vibe Energy per provincie en gemeente, met de officiële cijfers ' +
        'over bedrijvigheid, bedrijventerreinen en netbeheerder per gebied.',
      ogTitel: "Regio's — waar Vibe Energy heeft gebouwd",
      dataPagina: 'regios',
      sjabloon: 'regio-overzicht',
      kruimels: [],
      kruimelLabel: "Regio's",
      gewijzigd: VINGER_PLAATSHOUDER,
      inhoud,
    })
  );
}

/* ================================================== /regios/<provincie> */
function bouwProvincie(p) {
  const route = routeProvincie(p.slug);
  if (!motor.isIndex(route)) return;

  const gem = gemeentenMetPagina(p);
  const alleGem = gemeenten.filter((g) => g.provinciecode === p.provinciecode);
  const fams = familiesVanProvincie(p);
  /* projectLijst komt uit de projectbron, niet uit de paginadekking — zie de
     toelichting bij gemeentenMetProject(). projectGemeenten is de opsomming
     die bij de projecttelling hoort. */
  const projectLijst = projectenVanProvincie(p);
  const projectGemeenten = gemeentenMetProject(p).map((x) => x.g.naam);
  /* Release 3.1: een provinciehub kan nu ook bestaan zonder eigen project
     (zie de toelichting bij de provinciehubs in bouw-routes.mjs). Dan mag de
     pagina geen gerealiseerd werk suggereren. */
  const heeftWerk = projectLijst.length > 0;

  /* Netbeheerders die in deze provincie voorkomen — dat is een echt
     provinciaal feit, afgeleid uit de gemeentetoewijzing. */
  const nbTel = new Map();
  for (const g of alleGem) {
    const nb = nbBron.per_gemeente[g.gemeentecode];
    if (!nb) continue;
    nbTel.set(nb.netbeheerder, (nbTel.get(nb.netbeheerder) || 0) + 1);
  }
  const nbLijst = [...nbTel.entries()].sort((a, b) => b[1] - a[1]);

  const terreinTotaal = alleGem.reduce((a, g) => a + (terrBron.per_gemeente[g.gemeentecode] || []).length, 0);
  const vestTotaal = alleGem.reduce((a, g) => a + (vestBron.per_gemeente[g.gemeentecode] || 0), 0);

  /* Het bedrijfstakprofiel van de provincie: opgeteld uit de gemeenten en
     daarna tegen het landelijke aandeel gezet. Dat is een echt provinciaal
     feit en geen herhaling van een gemeentepagina, want de samenstelling van
     een provincie is iets anders dan die van elk van haar gemeenten. */
  const provProfiel = provincieProfiel(alleGem);

  /* SEO-03: het SAMENGESTELDE gebiedsprofiel van deze provincie. Het bestaat
     sinds `--samenstellen`; stond het er niet, dan is `ok: false` met de reden
     en vervalt de sectie. De bouwjaarverdeling zit er NIET in — een verdeling
     wordt niet opgeteld, want zodra één gemeente een restpost mist, schuift
     het verschil stil in de som (zie voegProfielenSamen in profiel.mjs). */
  const gebiedsprofiel = profielVoor({
    soort: 'provincie', identificatie: p.provinciecode, jaargang: PROFIELJAAR,
  });

  /* DE DODE ALIASREGEL, NU AANGESLOTEN.
     Deze variabele bestond al sinds de funderingscommit en werd nergens
     gebruikt: `naam` werd berekend en daarna weggegooid, waardoor 'Friesland'
     nooit op /regios/fryslan belandde terwijl geo-overschrijvingen.json dat
     wel beweert. Nu voedt hij de titel, en naamvariantRegel() de tekst. */
  const naamMetAlias = naamMetVarianten(p.naam, p.aliassen);
  const naamRegel = naamvariantRegel(p.naam, p.naam_officieel, p.aliassen);

  const gemLijst = alleGem
    .map((g) => {
      const r = routeGemeente(g.provincie_slug, g.slug);
      return motor.isIndex(r)
        ? `          <li><a href="${href(r)}">${esc(g.naam)}</a></li>`
        : `          <li><span>${esc(g.naam)}</span></li>`;
    })
    .join('\n');

  const inhoud = ritme([
    opening({
      kruimels: [{ naam: "Regio's", route: REGIO_WORTEL }],
      kruimelLabel: p.naam,
      adres: adresblok({ route, label: `Ontdek de energiemogelijkheden van uw locatie in ${p.naam}.` }),
      h1: `Batterijopslag, zonnepanelen en laadpalen voor bedrijven in ${esc(p.naam)}`,
      lead: heeftWerk
        ? `Wat Vibe Energy in ${esc(p.naam)} heeft gebouwd, bij welke netbeheerders u hier terechtkomt, en hoe groot ` +
          `de zakelijke energiemarkt in deze provincie is &mdash; met de bron bij elk cijfer.`
        : `${getal(alleGem.length)} gemeenten, ${getal(vestTotaal)} vestigingen en ${getal(terreinTotaal)} ` +
          `bedrijventerreinen. Bij welke netbeheerders u hier terechtkomt en waar de zakelijke energievraag in ` +
          `${esc(p.naam)} zit &mdash; met de bron bij elk cijfer.`,
      acties: [
        `<a class="ve-btn ve-btn--primair ve-btn--lg" href="${href(PROPOSITIES.gebied.bestemming)}?van=${encodeURIComponent(route)}&amp;p=${PROPOSITIES.gebied.propositie}#aanvraag">${PROPOSITIES.gebied.label}${ic('pijl')}</a>`,
        heeftWerk
          ? `<a class="ve-btn ve-btn--ghost ve-btn--lg" href="#bewijs">Bekijk het gerealiseerde werk</a>`
          : `<a class="ve-btn ve-btn--ghost ve-btn--lg" href="#gemeenten">Kies uw gemeente</a>`,
      ],
      /* De naamvariantregel staat vóór de bronregel: hij hoort bij de naam in
         de H1 erboven, niet bij de cijfers in de lead. Zonder variant en
         zonder bronregel blijft naLead null en is de uitvoer byte-identiek
         aan die van vóór deze wijziging. */
      naLead: [naamRegel, heeftWerk ? '' : bronregel([BRON.vestigingen, BRON.terreinen]), regioHero(null, route)]
        .filter(Boolean)
        .join('\n      ') || null,
    }),
    heeftWerk
      ? directAntwoord({
          vraag: `Wat heeft Vibe Energy in ${esc(p.naam)} gerealiseerd?`,
          antwoord:
            `In ${esc(p.naam)} heeft Vibe Energy ${getal(projectLijst.length)} ${projectLijst.length === 1 ? 'project' : 'projecten'} opgeleverd, ` +
            `in ${getal(projectGemeenten.length)} gemeente${projectGemeenten.length === 1 ? '' : 'n'}: ${projectGemeenten.map(esc).join(', ')}. ` +
            `De provincie telt ${getal(gem.length)} gemeente${gem.length === 1 ? '' : 'n'} met een eigen gebiedspagina. ` +
            (nbLijst.length === 1
              ? `De netbeheerder voor elektriciteit in deze provincie is ${esc(nbLijst[0][0])}.`
              : `De provincie wordt bediend door ${nbLijst.length} netbeheerders: ${nbLijst.map(([n, c]) => `${esc(n)} (${c} ${c === 1 ? 'gemeente' : 'gemeenten'})`).join(', ')}.`),
          voorbehoud:
            'Het aantal opgeleverde projecten en het aantal gebiedspagina’s zijn twee verschillende dingen. ' +
            'De netbeheerderverdeling is bepaald per gemeente en per gemeente afgerond; een gemeente kan door meer dan ' +
            'één netbeheerder worden bediend.',
          bronnen: [BRON.netbeheer, BRON.geo],
        })
      : directAntwoord({
          vraag: `Bij welke netbeheerder hoort een bedrijf in ${esc(p.naam)}?`,
          antwoord:
            (nbLijst.length === 1
              ? `In ${esc(p.naam)} is dat ${esc(nbLijst[0][0])} voor de hele provincie. `
              : `Dat verschilt per gemeente. ${esc(p.naam)} wordt bediend door ${nbLijst.length} netbeheerders: ` +
                `${nbLijst.map(([n, c]) => `${esc(n)} (${c} ${c === 1 ? 'gemeente' : 'gemeenten'})`).join(', ')}. `) +
            `De provincie telt ${getal(alleGem.length)} gemeenten met samen ${getal(vestTotaal)} ingeschreven ` +
            `vestigingen en ${getal(terreinTotaal)} bedrijventerreinen.`,
          voorbehoud:
            'De netbeheerderverdeling is per gemeente bepaald en per gemeente afgerond; een gemeente kan door meer ' +
            'dan één netbeheerder worden bediend. Controleer uw eigen adres voordat u een aanvraag doet.',
          bronnen: [BRON.netbeheer, BRON.vestigingen, BRON.terreinen],
        }),
    heeftWerk
      ? tekstsectie({
          id: 'bewijs',
          kop: `Gerealiseerd in ${esc(p.naam)}`,
          prose: projectenBlok(p.naam, projectLijst),
          variant: 've-sec--paper ve-sec--line-y',
        })
      : '',
    provProfiel
      ? tekstsectie({
          id: 'profiel',
          kop: `Welke bedrijvigheid zit er in ${esc(p.naam)}?`,
          lead: 'Opgeteld uit de gemeenten en afgezet tegen het landelijke beeld.',
          prose: bedrijfstakProfielBlok(p.naam, provProfiel, BRON.bedrijfstakken),
          variant: 've-sec--sunken ve-sec--line-y',
        })
      : '',
    /* SEO-03 · DE PANDVOORRAAD UIT HET PROVINCIEPROFIEL.
       Dit is een SAMENGESTELD profiel: een som over de gemeenteprofielen van
       deze provincie, gebouwd door
       scripts/rapport/gebiedsprofielen/samenstelling.mjs. Loopt die som niet
       over alle gemeenten die de provincie raken, dan zegt
       `samenstellingRegel()` dat erbij — dan zijn de getallen een ondergrens.
       Gemeten voor de twaalf provincies: 342 van de 342 gemeenten zitten erin,
       dus die regel is er vandaag leeg. */
    gebiedsprofiel.ok
      ? tekstsectie({
          id: 'pandvoorraad',
          kop: `Wat staat er in ${esc(p.naam)}?`,
          lead: profielLead(gebiedsprofiel),
          prose: profielProse(p.naam, gebiedsprofiel) + samenstellingRegel(gebiedsprofiel),
          variant: 've-sec--paper ve-sec--line-y',
        })
      : '',
    /* Zelfde ingreep als op de gemeentepagina's: de langste tekstsectie van de
       provinciepagina krijgt een beeld ernaast in plaats van een lege
       rechterhelft. Dezelfde kop, dezelfde alinea's, dezelfde bronregels. */
    beeldband({
      kop: `De zakelijke energiecontext van ${esc(p.naam)}`,
      img: bandBeeld(route),
      kant: 'links',
      tekst:
        `<p>${esc(p.naam)} telt ${getal(alleGem.length)} gemeenten, samen ongeveer ${getal(vestTotaal)} ingeschreven ` +
        `vestigingen van bedrijven en ${getal(terreinTotaal)} bedrijventerreinen in het IBIS-register.</p>` +
        bronregel([BRON.vestigingen, BRON.terreinen]) +
        (nbLijst.length
          ? `<p>De netbeheerders in deze provincie, geteld naar het aantal gemeenten waarvan het grootste deel ` +
            `onder hen valt: ${nbLijst.map(([n, c]) => `<strong>${esc(n)}</strong> (${c})`).join(', ')}.</p>` +
            bronregel([BRON.netbeheer])
          : '') +
        congestieAlinea(p.naam),
    }),
    /* Dezelfde methodologie als op de gemeentepagina's, met de optelling over
       de gemeenten erbij: dat is de bewerking die alleen op dit niveau
       gebeurt, en zij hoort benoemd te worden. */
    methodologie({
      kop: `Hoe de cijfers over ${esc(p.naam)} tot stand komen`,
      lead: 'Per grootheid: uit welk register, met welke bewerking, en wat het getal niet zegt.',
      stappen: methodologieRijen(
        p.naam,
        {
          vestigingen: vestTotaal,
          terreinenAantal: terreinTotaal,
          bedrijfstakken: provProfiel,
          /* De netbeheerderrij van een provincie is een ANDERE bewerking — een
             telling over gemeenten — en staat daarom hieronder apart. */
          netbeheerder: null,
          projectenAantal: projectLijst.length,
        },
        { code: p.provinciecode, aantalGemeenten: alleGem.length }
      ).concat(
        nbLijst.length
          ? [{
            wat: 'De netbeheerders in deze provincie',
            hoe:
              'Per gemeente is bepaald welke netbeheerder het grootste deel van de oppervlakte beheert, '
              + 'en daarna is geteld hoeveel gemeenten er per netbeheerder zijn. De telling gaat dus over '
              + 'GEMEENTEN en niet over oppervlakte, aansluitingen of bedrijven.',
            nietGezegd:
              'wie uw netbeheerder is. Een gemeente kan door meer dan één netbeheerder worden bediend, en '
              + 'binnen een gemeente hangt het van het adres af.',
          }]
          : []
      ),
      bronnen: [
        BRON.vestigingen,
        BRON.terreinen,
        BRON.bedrijfstakken,
        nbLijst.length ? BRON.netbeheer : null,
        BRON.geo,
      ].filter(Boolean),
      slot:
        'Elk getal hierboven is een momentopname op de peildatum die in de bronregel staat. Een getal '
        + 'zonder peildatum staat niet op deze pagina.',
    }),
    fams.length
      ? kaarten({
          kop: `Oplossingen met gerealiseerd werk in ${esc(p.naam)}`,
          lead: 'Alleen de oplossingen waarvan hier een opgeleverd zakelijk project bestaat.',
          kaarten: fams.map((f) => ({ kop: f.naam, tekst: f.belofte, route: f.route, label: `${f.naam} in ${p.naam}` })),
          variant: 've-sec--sunken ve-sec--line-y',
        })
      : '',
    `  <section class="ve-sec ve-sec--lg" id="gemeenten">
    <div class="ve-wrap">
      <div class="ve-head">
        <h2 class="ve-h2">Gemeenten in ${esc(p.naam)}</h2>
        <p class="ve-lead">De gemeenten met een eigen pagina zijn aanklikbaar. De overige staan hier omdat ze bij
        deze provincie horen, niet omdat er een pagina voor is &mdash; die komt er pas als er genoeg
        onderscheidend bewijs over die gemeente is.</p>
      </div>
      <ul class="ve-regios">
${gemLijst}
      </ul>
      ${bronregel([BRON.geo])}
    </div>
  </section>`,
    verwantBlok(route, [
      { kop: 'Gemeenten met een eigen pagina', items: gem.map((x) => ({ route: x.route, naam: x.g.naam })) },
      { kop: `Oplossingen in ${p.naam}`, items: fams.map((f) => ({ route: f.route, naam: f.naam })) },
      { kop: 'Landelijk', items: [
        { route: 'netcongestie', naam: naamVan('netcongestie') },
        { route: 'systeem-energieopslag', naam: naamVan('systeem-energieopslag') },
        { route: 'kennis', naam: naamVan('kennis') },
        { route: REGIO_WORTEL, naam: naamVan(REGIO_WORTEL) },
      ] },
    ]),
    conversie(
      conversieVoor('gebied', {
        kop: `Een locatie in ${esc(p.naam)} die niet verder kan?`,
        route,
        secundair: { route: 'projecten', label: 'Bekijk alle projecten' },
      })
    ),
  ], beeldbreuk(route, 'regio'));

  const paginaUrl = url(route);
  schrijf(
    route,
    pagina({
      route,
      titel: `Zakelijke energie in ${naamMetAlias} | Vibe Energy`,
      beschrijving: omschrijvingProvincie({
        naam: p.naam, heeftWerk, gemeenten: alleGem.length, terreinen: terreinTotaal, getal,
      }),
      ogTitel: `Zakelijke energie-infrastructuur in ${p.naam}`,
      dataPagina: 'regios',
      sjabloon: 'provincie',
      kruimels: [{ naam: "Regio's", route: REGIO_WORTEL }],
      kruimelLabel: p.naam,
      gewijzigd: VINGER_PLAATSHOUDER,
      extraKnopen: [
        gebied(paginaUrl, { naam: p.naam, soort: 'provincie', code: p.provinciecode, ouderNaam: 'Nederland' }),
        dienst(paginaUrl, {
          naam: 'Energie-infrastructuur achter de meter',
          beschrijving: `Ontwerp, realisatie en beheer van batterijopslag, zonne-energie en laadinfrastructuur voor bedrijven in ${p.naam}.`,
          /* Alleen bij BEWEZEN werk; zie de toelichting in bouwGemeente. */
          gebied: heeftWerk ? { '@type': 'AdministrativeArea', name: p.naam } : null,
        }),
      ],
      inhoud,
    })
  );
}

/* ========================================= /regios/<provincie>/<familie> */
function bouwProvincieFamilie(p, f) {
  const route = routeProvincieFamilie(p.slug, f.slug);
  if (!motor.isIndex(route)) return;

  const gem = gemeenten.filter((g) => g.provinciecode === p.provinciecode);
  const dragend = gem
    .flatMap((g) => (projBron.per_gemeente[g.gemeentecode] || []).map((pr) => ({ ...pr, gemeente: g.naam, gemeentecode: g.gemeentecode })))
    .filter((pr) => (pr.families_zakelijk || []).includes(f.slug));

  const gemeenteRoutes = gem
    .map((g) => ({ g, route: routeGemeenteFamilie(g.provincie_slug, g.slug, f.slug) }))
    .filter((x) => motor.isIndex(x.route));

  const eigenaar = f.nationale_eigenaar;
  const terreinTotaal = gem.reduce((a, g) => a + (terrBron.per_gemeente[g.gemeentecode] || []).length, 0);

  const inhoud = ritme([
    opening({
      kruimels: [
        { naam: "Regio's", route: REGIO_WORTEL },
        { naam: p.naam, route: routeProvincie(p.slug) },
      ],
      kruimelLabel: f.naam,
      naLead: regioHero(null, route),
      h1: `${esc(f.naam)} in ${esc(p.naam)}`,
      lead: FAMILIE_BELOFTE[f.slug] || f.naam,
      acties: [
        `<a class="ve-btn ve-btn--primair ve-btn--lg" href="${href('contact')}">Vraag een analyse aan${ic('pijl')}</a>`,
        motor.isIndex(eigenaar) ? `<a class="ve-btn ve-btn--ghost ve-btn--lg" href="${href(eigenaar)}">Hoe het werkt</a>` : '',
      ].filter(Boolean),
    }),
    directAntwoord({
      vraag: `Heeft Vibe Energy ${esc(f.naam.toLowerCase())} in ${esc(p.naam)} gerealiseerd?`,
      antwoord:
        `Ja. In ${esc(p.naam)} ${dragend.length === 1 ? 'is' : 'zijn'} ${getal(dragend.length)} zakelijk ` +
        `${dragend.length === 1 ? 'project' : 'projecten'} opgeleverd waarin ${esc(f.naam.toLowerCase())} deel van de ` +
        `installatie is: ${dragend.map((d) => `${esc(d.titel)} (${esc(d.gemeente)})`).join(', ')}. ` +
        `De technische gegevens staan op de projectpagina's zelf.`,
    }),
    tekstsectie({
      kop: `Gerealiseerd in ${esc(p.naam)}`,
      prose: projectenBlok(p.naam, dragend),
      variant: 've-sec--paper ve-sec--line-y',
    }),
    tekstsectie({
      kop: `Waarom dit in ${esc(p.naam)} speelt`,
      prose:
        `<p>${esc(p.naam)} telt ${getal(terreinTotaal)} bedrijventerreinen in het IBIS-register. Dat zijn de locaties ` +
        `waar de zakelijke energievraag zich concentreert, en waar een beperkte aansluiting het eerst in de weg zit.</p>` +
        bronregel([BRON.terreinen]) +
        congestieAlinea(p.naam),
    }),
    gemeenteRoutes.length
      ? kaarten({
          kop: `${esc(f.naam)} per gemeente`,
          lead: 'Gemeenten in deze provincie waar dit is aangetoond met een opgeleverd project.',
          kaarten: gemeenteRoutes.map((x) => ({
            kop: x.g.naam,
            tekst: `Opgeleverd werk in ${esc(x.g.naam)} waarin ${esc(f.naam.toLowerCase())} deel van de installatie is.`,
            route: x.route,
            label: `${f.naam} in ${x.g.naam}`,
          })),
          variant: 've-sec--sunken ve-sec--line-y',
        })
      : '',
    verwantBlok(route, [
      { kop: 'Hoe het werkt', items: [
        { route: eigenaar, naam: naamVan(eigenaar, f.naam) },
        ...(f.kennis || []).map((k) => ({ route: `kennis/${k}`, naam: k.replace(/-/g, ' ') })),
      ] },
      { kop: 'Voor welke sectoren', items: (f.sectoren || []).map((s) => ({ route: s, naam: naamVan(s, s) })) },
      { kop: 'In deze regio', items: [
        { route: routeProvincie(p.slug), naam: p.naam },
        ...gemeenteRoutes.map((x) => ({ route: x.route, naam: `${f.naam} in ${x.g.naam}` })),
        { route: REGIO_WORTEL, naam: naamVan(REGIO_WORTEL) },
      ] },
    ]),
    conversie({
      kop: `${esc(f.naam)} voor uw locatie in ${esc(p.naam)}`,
      tekst:
        'Wij beginnen met meten: het kwartiersprofiel, de aansluitwaarde en wat er feitelijk over is. Daarna ' +
        'weet u of dit bij u iets oplost.',
      primair: { route: 'contact', label: 'Vraag een analyse aan' },
    }),
  ], beeldbreuk(route, 'regio'));

  const paginaUrl = url(route);
  schrijf(
    route,
    pagina({
      route,
      titel: `${f.naam} in ${p.naam} | Vibe Energy`,
      beschrijving:
        `${f.naam} voor bedrijven in ${p.naam}, met gerealiseerde projecten in deze provincie en de officiële ` +
        `cijfers over bedrijventerreinen en netbeheer.`,
      ogTitel: `${f.naam} in ${p.naam}`,
      dataPagina: 'regios',
      sjabloon: 'provincie',
      kruimels: [
        { naam: "Regio's", route: REGIO_WORTEL },
        { naam: p.naam, route: routeProvincie(p.slug) },
      ],
      kruimelLabel: f.naam,
      gewijzigd: VINGER_PLAATSHOUDER,
      extraKnopen: [
        gebied(paginaUrl, { naam: p.naam, soort: 'provincie', code: p.provinciecode, ouderNaam: 'Nederland' }),
        dienst(paginaUrl, {
          naam: f.naam_lang || f.naam,
          beschrijving: FAMILIE_BELOFTE[f.slug] || f.naam,
          /* STRIKTER dan `heeftWerk`: deze Service is de FAMILIE, dus de
             provincie mag alleen als areaServed staan wanneer er werk is dat
             DEZE familie draagt. Anders belooft de knoop een dienst in een
             gebied waar Vibe die dienst niet aantoonbaar heeft geleverd. */
          gebied: dragend.length > 0 ? { '@type': 'AdministrativeArea', name: p.naam } : null,
        }),
      ],
      inhoud,
    })
  );
}

/* ====================================== /regios/<provincie>/<gemeente> */
function bouwGemeente(g) {
  const route = routeGemeente(g.provincie_slug, g.slug);
  if (!motor.isIndex(route)) return;

  const p = provOp.get(g.provinciecode);
  const bw = bewijsVanGemeente(g.gemeentecode);
  const fams = familiesVanGemeente(g);
  const buren = gemeentenMetPagina(p).filter((x) => x.g.gemeentecode !== g.gemeentecode);
  /* SEO-03: het vooraf berekende gebiedsprofiel van déze gemeente. De jaargang
     is die van de profielmap (`GM0202@2026.json`); staat er geen profiel voor
     dit jaar, dan is `ok: false` met de reden en vervalt de sectie. */
  const gebiedsprofiel = profielVoor({
    soort: 'gemeente', identificatie: `GM${g.gemeentecode}`, jaargang: PROFIELJAAR,
  });

  const segmenten = [...new Set(bw.projecten.map((x) => x.segment))];
  const sectoren = [...new Set(bw.projecten.map((x) => x.sector).filter(Boolean))];

  /* RELEASE 3.1 — twee framings, want de pagina mag niet beloven wat er niet is.
     Een gemeente met opgeleverd werk opent met dat werk. Een gemeente zonder
     opent met het bedrijvigheidsprofiel en zegt expliciet dat er nog niets
     staat. De oude tekst zei in dat geval '0 projecten opgeleverd' onder een
     kop die naar opgeleverd werk vroeg; dat is voor 327 van de 342 gemeenten
     de verkeerde pagina. */
  const heeftWerk = bw.projecten.length > 0;
  const takken = stuurTakken(bw.bedrijfstakken);
  const leidend = takken[0] || null;

  /* OVERCLAIM-CORRECTIE, gevonden door de eigen uitvoer te lezen.

     De lead zei "een bedrijvigheid die leunt op horeca" voor Aa en Hunze.
     Horeca is daar de sterkst OVERGEREPRESENTEERDE tak die wij bedienen
     (locatiequotient 1,27) maar met 150 van 3.430 vestigingen is het 4,4%
     van de gemeente. 'Leunt op' is dan onwaar.

     Twee maten die niet door elkaar mogen lopen:
     · het grootste segment  = meeste vestigingen
     · relatief sterk        = meer dan landelijk (locatiequotient)
     De lead mag alleen 'relatief veel' zeggen als het locatiequotient boven
     de sterkgrens ligt. Anders is het profiel gemengd, en dat is ook een
     uitspraak. */
  const leidendIsSterk = !!leidend && leidend.lq >= LQ_STERK;

  /* Zeven Nederlandse gemeenten dragen de naam van hun provincie. Gemeten op
     431 INDEX-routes faalde poort 12 daarop: 'Energie-infrastructuur voor
     bedrijven in Groningen' stond zowel op de provincie- als op de
     gemeentepagina, en hetzelfde voor Utrecht. Dat is echte kannibalisatie:
     twee van onze eigen pagina's concurreren op dezelfde titel.

     De oplossing is ook voor een bezoeker beter. Wie 'Groningen' zoekt kan
     de stad of de provincie bedoelen; 'de gemeente Groningen' zegt welke van
     de twee deze pagina is. De toevoeging staat er alleen bij een echte
     botsing, zodat de overige 335 gemeentepagina's hun korte titel houden. */
  const botstMetProvincie = g.naam === p.naam;
  const gemeenteInTekst = botstMetProvincie ? `de gemeente ${g.naam}` : g.naam;
  /* De titel draagt de naamvarianten uit het geo-register: 'Den Bosch',
     "'s-Gravenhage", 'Hengelo (Overijssel)'. Geen van de drie gemeenten met
     een variant botst met haar provincienaam, dus de twee regels bijten
     elkaar niet. De overige 334 gemeentetitels blijven letterlijk gelijk. */
  const naamMetAlias = naamMetVarianten(g.naam, g.aliassen);
  const gemeenteInTitel = botstMetProvincie ? `gemeente ${naamMetAlias}` : naamMetAlias;

  /* ==========================================================================
     DE EIGEN KOP VAN DEZE GEMEENTE — §23, G-482f7456
     --------------------------------------------------------------------------
     Tot deze ronde droegen 339 van de 436 INDEX-pagina's één titelskelet en
     343 één H1-skelet: 'Zakelijke energie in «plaats» | Vibe Energy' en
     'Energie-infrastructuur voor bedrijven in «plaats»'. Dat is precies de vorm
     die §23 verbiedt — een generieke tekst met een plaatsnaamslot — en de
     afwijking stond in data/seo/sjabloonuniciteit.json ERKEND en niet opgelost.

     De kop rust nu op drie GEMETEN feiten van déze gemeente: de bedrijfstak met
     het hoogste locatiequotient, het netgebied bij zekerheid EENDUIDIG, en het
     bedrijventerrein met het grootste netto oppervlak. De keuze zelf staat als
     register in lib/gemeentekop.mjs, met bij elke vorm het feit waarop zij
     rust.

     GEMETEN NA DEZE WIJZIGING, met dezelfde skeletnormalisatie die poort 18
     gebruikt: 25 titelskeletten met een grootste groep van 54, en 339
     H1-skeletten met een grootste groep van 2.

     DE NAAM IN DE TITEL BLIJFT `gemeenteInTitel`, met zijn aliassen en zijn
     provinciebotsingsregel. Die twee regels zijn met rode poorten geleerd en
     deze laag vervangt ze niet; zij kiest alleen de VORM eromheen. */
  const kopfeiten = feitenVanGemeente({
    naam: gemeenteInTitel,
    leidendeTak: leidend,
    leidendeTakIsSterk: leidendIsSterk,
    netbeheerder: bw.netbeheerder,
    terreinen: bw.terreinen,
    heeftWerk,
  });
  const kop = kopVoorGemeente(kopfeiten);
  /* De H1 draagt de naam zoals de TEKST hem noemt — met 'de gemeente' ervoor
     bij een provinciebotsing — en niet de titelvariant met de aliassen. */
  const kopH1 = kopVoorGemeente({ ...kopfeiten, naam: gemeenteInTekst });
  const naamRegel = naamvariantRegel(g.naam, g.naam_officieel, g.aliassen);

  /* De sectorpagina's die bij het profiel van déze gemeente horen. Dit maakt
     de keten sector -> regio die de opdracht vraagt, en hij verschilt per
     gemeente omdat het profiel verschilt. */
  const profielSectoren = takken
    .slice(0, 2)
    .flatMap((t) => TAK_NAAR_SECTOR[t.sbi].sectoren)
    .filter((r, i, a) => a.indexOf(r) === i);
  const profielToepassingen = takken
    .slice(0, 2)
    .map((t) => TAK_NAAR_SECTOR[t.sbi].toepassing)
    .filter(Boolean)
    .filter((r, i, a) => a.indexOf(r) === i);

  const inhoud = ritme([
    opening({
      kruimels: [
        { naam: "Regio's", route: REGIO_WORTEL },
        { naam: p.naam, route: routeProvincie(p.slug) },
      ],
      kruimelLabel: g.naam,
      adres: adresblok({ route, label: `Wat kan er op uw bedrijfslocatie in ${g.naam}? Analyseer uw adres.` }),
      h1: esc(kopH1.h1),
      lead: heeftWerk
        ? `Wat Vibe Energy in ${esc(g.naam)} heeft opgeleverd, wie hier de netbeheerder is en hoe de zakelijke ` +
          `energiemarkt in deze gemeente eruitziet &mdash; met de bron bij elk cijfer.`
        : `${getal(bw.vestigingen ?? 0)} vestigingen, ${getal(bw.terreinen.length)} bedrijventerrein` +
          `${bw.terreinen.length === 1 ? '' : 'en'}` +
          (leidendIsSterk
            ? ` en relatief veel ${esc(leidend.naam)}`
            : ' en een gemengd bedrijvenprofiel') +
          `. Wat dat betekent voor een aansluiting die knelt &mdash; met de bron bij elk cijfer.`,
      acties: [
        `<a class="ve-btn ve-btn--primair ve-btn--lg" href="${href(PROPOSITIES.gebied.bestemming)}?van=${encodeURIComponent(route)}&amp;p=${PROPOSITIES.gebied.propositie}#aanvraag">${PROPOSITIES.gebied.label}${ic('pijl')}</a>`,
        heeftWerk
          ? `<a class="ve-btn ve-btn--ghost ve-btn--lg" href="#bewijs">Bekijk het werk hier</a>`
          : `<a class="ve-btn ve-btn--ghost ve-btn--lg" href="#profiel">Bekijk de cijfers</a>`,
      ],
      /* De lead noemt cijfers, dus hoort er een bronregel onder — poort 10
         eist dat per SECTIE en de hero is een sectie. Dat die cijfers een
         alinea lager mét bron terugkomen is geen excuus: wie alleen de hero
         leest, moet daar al kunnen zien waar ze vandaan komen. */
      naLead: [naamRegel, heeftWerk ? '' : bronregel([BRON.vestigingen, BRON.terreinen]), regioHero(bw.projecten, route)]
        .filter(Boolean)
        .join('\n      ') || null,
    }),
    heeftWerk
      ? directAntwoord({
          vraag: `Wat heeft Vibe Energy in ${esc(g.naam)} gedaan?`,
          antwoord:
            `Vibe Energy heeft in de gemeente ${esc(g.naam)} ${getal(bw.projecten.length)} ` +
            `${bw.projecten.length === 1 ? 'project' : 'projecten'} opgeleverd` +
            (sectoren.length ? ` in de sector${sectoren.length === 1 ? '' : 'en'} ${sectoren.map((s) => esc(s.toLowerCase())).join(', ')}` : '') +
            `. ` +
            (bw.netbeheerder?.zekerheid === 'EENDUIDIG'
              ? `De netbeheerder voor elektriciteit is hier ${esc(bw.netbeheerder.netbeheerder_naam)}${puntNa(bw.netbeheerder.netbeheerder_naam)} `
              : '') +
            (typeof bw.vestigingen === 'number'
              ? `De gemeente telt ${getal(bw.vestigingen)} ingeschreven vestigingen van bedrijven en ${getal(bw.terreinen.length)} bedrijventerreinen.`
              : ''),
          voorbehoud:
            segmenten.length === 1 && segmenten[0] === 'residentieel'
              ? 'Het werk in deze gemeente betreft wooncomplexen en woningportefeuilles. Dat bewijst dat Vibe Energy hier ' +
                'heeft gebouwd, maar het is geen referentie voor een zakelijke installatie.'
              : null,
          /* Dezelfde regel als in de tak zonder werk hieronder: een bron hoort
             bij een getal dat in DIT blok staat. Het vestigings- en
             terreinaantal staan in één voorwaardelijke zin, dus hangen hun
             twee bronnen aan dezelfde voorwaarde. De netbeheerder wordt hier
             alleen bij zekerheid EENDUIDIG genoemd, dus staat zijn bron er ook
             alleen dan.
             Gemeten: alle 11 gemeenten met werk zijn EENDUIDIG en hebben een
             vestigingscijfer, dus deze strengere voorwaarden laten hun uitvoer
             byte-identiek. Ze houden het defect tegen zodra er werk in een
             OVERWEGEND- of VERDEELD-gemeente landt. */
          bronnen: [
            typeof bw.vestigingen === 'number' ? BRON.vestigingen : null,
            typeof bw.vestigingen === 'number' ? BRON.terreinen : null,
            bw.netbeheerder?.zekerheid === 'EENDUIDIG' ? BRON.netbeheer : null,
          ].filter(Boolean),
        })
      : directAntwoord({
          vraag: `Kan een bedrijf in ${esc(g.naam)} uitbreiden zonder een zwaardere aansluiting?`,
          antwoord:
            `Meestal wel. De aansluiting die er ligt is gedimensioneerd op een piek van een paar minuten per dag; ` +
            `met opslag en sturing komt daar ruimte onder vandaan zonder dat het gecontracteerde vermogen omhoog moet. ` +
            `De gemeente telt ${getal(bw.vestigingen ?? 0)} ingeschreven vestigingen en ` +
            `${getal(bw.terreinen.length)} bedrijventerrein${bw.terreinen.length === 1 ? '' : 'en'}. ` +
            (bw.netbeheerder?.zekerheid === 'EENDUIDIG'
              ? `De netbeheerder is hier ${esc(bw.netbeheerder.netbeheerder_naam)}${puntNa(bw.netbeheerder.netbeheerder_naam)}`
              : ''),
          voorbehoud:
            'Wat er op uw adres mogelijk is, hangt af van uw aansluitwaarde en uw kwartiersprofiel. Deze pagina geeft ' +
            'het gemeentelijke beeld, geen uitspraak over uw pand.',
          /* DE BRONNEN VAN DIT BLOK ZIJN DE BRONNEN VAN DE GETALLEN DIE ERIN
             STAAN — niet meer en niet minder.

             Dit is het blok dat een antwoordmachine letterlijk overneemt; zie
             de toelichting bij directAntwoord() in lib/sjabloon.mjs, die juist
             daarom een EIGEN bronregel eist en niet op de bron verderop in de
             pagina mag leunen.

             Gemeten op de uitvoer van edc10d2: 326 van de 337
             gemeentepagina's noemden hier een IBIS-bedrijventerreinaantal
             terwijl de bronregel eronder alleen CBS en de netbeheerder noemde.
             Het IBIS-terrein is volgens de releasenotitie juist het
             bewijspunt waarop zo'n gemeente is vrijgegeven, en het reisde dus
             zonder zijn herkomst de wereld in. De hero hierboven deed het voor
             dezelfde twee getallen al goed; dit blok volgt nu diezelfde lijst.

             CBS 81575NED staat hier als VESTIGINGENbron en niet als
             bedrijfstakbron: het getal in dit blok is het vestigingstotaal uit
             data/bewijs/vestigingen.json, en geen bedrijfstakcijfer.

             De netbeheerder gaat alleen mee als zijn naam ook echt in de
             alinea staat, dus bij zekerheid EENDUIDIG. Gemeten: 30 pagina's
             (20 OVERWEGEND, 10 VERDEELD) droegen die bron onder een blok dat
             geen enkele netbeheerder noemt. */
          bronnen: [
            BRON.vestigingen,
            BRON.terreinen,
            bw.netbeheerder?.zekerheid === 'EENDUIDIG' ? BRON.netbeheer : null,
          ].filter(Boolean),
        }),
    heeftWerk
      ? tekstsectie({
          id: 'bewijs',
          kop: `Opgeleverd in ${esc(g.naam)}`,
          prose: projectenBlok(g.naam, bw.projecten),
          variant: 've-sec--paper ve-sec--line-y',
        })
      /* ZONDER EIGEN PROJECT GEEN BEWIJSSECTIE — besluit directie, 14 december
         2026. Hier stond "Werk van Vibe Energy in <gemeente>", een sectie die
         op ruim 300 pagina's vooral uitlegde dat er GEEN project was. Op die
         plek staat nu de probleemkiezer (scripts/seo/plaats-kiezer.mjs); een
         gemeente met opgeleverd werk houdt "Opgeleverd in …" hierboven. */
      : '',
    /* De bedrijfstakken: het blok dat deze pagina onderscheidt van haar
       zusterpagina's. Het staat vóór de algemene context, want het is het
       meest specifieke feit dat we over deze gemeente hebben. */
    tekstsectie({
      id: 'profiel',
      kop: `Welke bedrijvigheid zit er in ${esc(g.naam)}?`,
      lead: 'Uit de officiële bedrijfstakcijfers, afgezet tegen het landelijke beeld.',
      prose: bedrijfstakProfielBlok(g.naam, bw.bedrijfstakken, BRON.bedrijfstakken),
      variant: 've-sec--sunken ve-sec--line-y',
    }),
    takken.length
      ? tekstsectie({
          kop: `Waar knelt het hier het eerst?`,
          prose: profielAdvies(g.naam, bw.bedrijfstakken, BRON.bedrijfstakken, href, (r) => naamVan(r)),
        })
      : '',
    /* Deze sectie was de langste lap tekst van de pagina: vestigingen,
       bedrijventerreinen en netbeheerder achter elkaar, over de halve breedte,
       met de andere helft leeg. Hij staat nu als beeldband — dezelfde kop,
       dezelfde alinea's, dezelfde bronnen, met een foto ernaast. */
    beeldband({
      kop: `De zakelijke energiecontext van ${esc(g.naam)}`,
      img: bandBeeld(route),
      kant: 'rechts',
      tekst:
        vestigingenAlinea(g.naam, bw.vestigingen, BRON.vestigingen) +
        terreinenAlinea(g.naam, bw.terreinen, BRON.terreinen) +
        netbeheerderAlinea(g.naam, bw.netbeheerder, BRON.netbeheer),
    }),
    /* ======================================================================
       SEO-03 · DE PANDVOORRAAD UIT HET GEBIEDSPROFIEL
       ----------------------------------------------------------------------
       Dit zijn de UNIEKE LOKALE GEGEVENS die §23 vraagt, en zij komen uit de
       geografische database van §14 en §16 en niet uit een sjabloon met een
       ingevulde plaatsnaam: een pandtelling, een bouwjaarverdeling over zes
       klassen en het opgestelde zonvermogen, elk met zijn eigen bron en
       peildatum.

       GEEN PROFIEL IS GEEN LEGE SECTIE. `profielVoor()` geeft `ok: false` met
       de reden, en dan vervallen beide blokken hieronder. Een sectie met
       nullen zou beweren dat er in dit gebied geen panden staan. */
    gebiedsprofiel.ok
      ? tekstsectie({
          id: 'pandvoorraad',
          kop: `Wat staat er in ${esc(g.naam)}?`,
          lead: profielLead(gebiedsprofiel),
          prose: profielProse(g.naam, gebiedsprofiel) + samenstellingRegel(gebiedsprofiel),
          variant: 've-sec--paper ve-sec--line-y',
        })
      : '',
    bouwjaarRijen(gebiedsprofiel).length
      ? specs({
          kop: `De panden in ${esc(g.naam)} per bouwjaarklasse`,
          rijen: bouwjaarRijen(gebiedsprofiel),
          noot: bouwjaarNoot(gebiedsprofiel),
        })
      : '',
    tekstsectie({
      kop: `Is er transportcapaciteit in ${esc(g.naam)}?`,
      prose: congestieKort(g.naam, href),
      variant: 've-sec--paper ve-sec--line-y',
    }),
    /* DE METHODOLOGIE VAN §25 STAAT HIER ALS ÉÉN WIJZER EN NIET ALS BLOK, EN
       DAT IS EEN GEMETEN KEUZE EN GEEN BEZUINIGING.

       Het volledige methodologieblok — vijf grootheden, met per grootheid de
       bewerking en wat het getal NIET zegt — stond eerst ook hier. Gemeten
       met een volledige ketenrun op 4 december 2026: poort 11 ging van PASS
       (hoogste jaccard 0,5588, marge +0,0412) naar FAIL (hoogste 0,6306, 40
       parenmeldingen boven de drempel van 0,60). Negentig woorden die op 337
       zusterpagina's gelijk zijn, tillen juist de paren omhoog die al het
       dichtst bij elkaar lagen: de Waddeneilanden onderling en een reeks
       plattelandsgemeenten in Gelderland en Fryslân.

       De drempel verlagen is geen optie — dat is een acceptatiecriterium
       wijzigen om eigen werk te laten slagen. Per gemeente een andere
       formulering verzinnen is erger: dan zou de methode 337 keer anders
       klinken terwijl zij één keer hetzelfde is, en dat is precies het
       doorway-patroon dat deze repository elders juist vermijdt.

       De methode is dus ÉÉN TEKST op de provinciepagina, waar de optelling
       over de gemeenten ook werkelijk gebeurt, en hier staat de wijzer. Dat
       is voor een lezer ook beter: één canonieke uitleg in plaats van 349
       kopieën die uit elkaar kunnen lopen. */
    noot({
      id: 'methodologie',
      kop: 'Hoe deze cijfers tot stand komen',
      prose:
        `<p>De registers, de bewerkingen per grootheid en wat elk getal niet zegt, staan bij elkaar op `
        + `<a class="ve-link" href="${href(routeProvincie(p.slug))}#methodologie">de methodologie van `
        + `${esc(p.naam)}</a>. De peildatum per bron staat in de bronregel onder het getal zelf.</p>`,
    }),
    fams.length
      ? kaarten({
          kop: `Aangetoond in ${esc(g.naam)}`,
          lead: 'Alleen de oplossingen waarvan hier een opgeleverd zakelijk project bestaat.',
          kaarten: fams.map((f) => ({ kop: f.naam, tekst: f.belofte, route: f.route, label: `${f.naam} in ${g.naam}` })),
        })
      : '',
    verwantBlok(route, [
      /* DE BEDRIJVENTERREINEN VAN DEZE GEMEENTE, MET NAAM EN LINK.
         §2 van docs/strategisch-dossier/12-opdracht-strategische-correctie.md
         vraagt de gemeentepagina's te verrijken met onder meer
         "Bedrijventerreinen". Zij noemden de zes grootste al in de lopende
         tekst; wat ontbrak was de LINK naar de pagina per terrein.

         Dit lost tegelijk een gemeten gebrek op. Poort 8 (weespagina's) vond
         114 terreinpagina's zonder inkomende statische link: een terreinpagina
         linkt naar haar zes grootste buren, dus het zevende en volgende
         terrein van een gemeente werd door niemand aangehaald. De
         gemeentepagina is de natuurlijke ouder en haalt ze nu alle aan.
         `verwantBlok()` filtert zelf op INDEX, dus een terrein dat de selectie
         niet heeft gehaald komt er niet in. */
      { kop: `Bedrijventerreinen in ${g.naam}`, items: terreinroutesVan(g) },
      /* DE NETBEHEERDER VAN DEZE GEMEENTE, ALS DIE EEN PAGINA HEEFT.
         §4 van docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md:
         "Verbind gemeenten, woonplaatsen, bedrijventerreinen, netbeheerders en
         relevante oplossingen met elkaar." De eerste vier woorden van die
         opsomming stonden er al; de netbeheerder ontbrak.

         GEMETEN GEBREK, en het is klein maar eenzijdig: de gemeentepagina
         NOEMT haar netbeheerder in de bewijsregels (`bw.netbeheerder`), maar
         linkte niet naar de pagina van die netbeheerder. De
         netbeheerderpagina's linken wél naar hun gemeenten. Een verband dat
         één kant op loopt, is voor een lezer een doodlopend eind en voor een
         crawler een pagina zonder inkomende link vanuit het gebied.

         `verwantBlok()` filtert zelf op INDEX, dus een netbeheerder zonder
         pagina levert een lege groep en die valt weg. Vandaag heeft één van de
         zeven netbeheerders een pagina; de overige zes vallen om op P2 of P6
         en komen er automatisch bij zodra zij die poorten halen. */
      { kop: `De netbeheerder van ${g.naam}`, items: netbeheerderRouteVan(g) },
      { kop: `Oplossingen in ${g.naam}`, items: fams.map((f) => ({ route: f.route, naam: f.naam })) },
      /* Profielgestuurd: de sectoren en toepassingen die bij de bedrijvigheid
         van DEZE gemeente horen. Dit is de keten sector -> toepassing -> regio
         uit de opdracht, en de inhoud verschilt per gemeente omdat het
         bedrijfstakprofiel verschilt. */
      { kop: `Past bij de bedrijvigheid in ${g.naam}`, items: [
        ...profielSectoren.map((r) => ({ route: r, naam: naamVan(r) })),
        ...profielToepassingen.map((r) => ({ route: r, naam: naamVan(r) })),
      ] },
      { kop: 'Landelijke oplossingen', items: [
        { route: 'netcongestie', naam: naamVan('netcongestie') },
        { route: 'systeem-energieopslag', naam: naamVan('systeem-energieopslag') },
        { route: 'systeem-zonnepanelen', naam: naamVan('systeem-zonnepanelen') },
        { route: 'systeem-laadpalen', naam: naamVan('systeem-laadpalen') },
        { route: 'vibe-control', naam: naamVan('vibe-control') },
      ] },
      { kop: 'In de buurt', items: [
        { route: routeProvincie(p.slug), naam: p.naam },
        ...buren.map((x) => ({ route: x.route, naam: x.g.naam })),
        { route: REGIO_WORTEL, naam: naamVan(REGIO_WORTEL) },
      ] },
      { kop: 'Achtergrond', items: [
        { route: 'kennis', naam: naamVan('kennis') },
        { route: 'toepassingen', naam: naamVan('toepassingen') },
        { route: 'subsidies', naam: naamVan('subsidies') },
        { route: 'projecten', naam: naamVan('projecten') },
      ] },
    ]),
    conversie(
      conversieVoor('pand', {
        kop: `Een pand in ${esc(g.naam)} dat niet verder kan?`,
        route,
        secundair: { route: 'projecten', label: 'Bekijk alle projecten' },
      })
    ),
  ], beeldbreuk(route, 'regio'));

  const paginaUrl = url(route);
  schrijf(
    route,
    pagina({
      route,
      /* TITEL EN BESCHRIJVING BINNEN DE WEERGAVEGRENZEN.

         Gemeten over de 337 gemeentepagina's met het oude sjabloon:
         110 titels boven 60 tekens (mediaan 59, langste 79) en 142
         beschrijvingen boven 160 (mediaan 159, langste 204). Google kapt
         daar af, en dan bepaalt Google wat er in het zoekresultaat staat in
         plaats van wij.

         'Zakelijke energie-infrastructuur in ' kostte alleen al 36 tekens
         voordat de gemeentenaam begon. Korter sjabloon, zelfde zoekwoorden:
         'zakelijke energie' plus de plaatsnaam is waar deze pagina op moet
         vinden, 'infrastructuur' voegde lengte toe en geen intentie.

         DIE GRENS GELDT NOG, en zij is de reden dat het MERKachtervoegsel in
         `kopVoorGemeente()` voorwaardelijk is: een onderscheidend feit kost
         tekens, en dan wijkt de merknaam en niet het feit. Gemeten na deze
         wijziging: 1 van de 342 titels komt boven 60 tekens, en dat is
         'Nuenen, Gerwen en Nederwetten'. */
      titel: kop.titel,
      /* De beschrijving draagt de eigen cijfers van de gemeente, zodat 337
         pagina's niet dezelfde snippet aan Google aanbieden. */
      /* Geschreven voor de zoeker; de registercijfers staan op de pagina
         zelf. Waarom en hoe: scripts/seo/lib/zoekfragment.mjs. */
      beschrijving: omschrijvingGemeente({
        naam: g.naam, heeftWerk, netbeheerder: kopfeiten.netbeheerder_kort,
      }),
      ogTitel: `Zakelijke energie-infrastructuur in ${gemeenteInTitel}`,
      dataPagina: 'regios',
      sjabloon: 'gemeente',
      kruimels: [
        { naam: "Regio's", route: REGIO_WORTEL },
        { naam: p.naam, route: routeProvincie(p.slug) },
      ],
      kruimelLabel: g.naam,
      gewijzigd: VINGER_PLAATSHOUDER,
      extraKnopen: [
        gebied(paginaUrl, {
          naam: g.naam,
          soort: 'gemeente',
          code: g.gemeentecode,
          ouderNaam: p.naam,
          centroide: g.centroide,
        }),
        dienst(paginaUrl, {
          naam: 'Energie-infrastructuur achter de meter',
          beschrijving: `Batterijopslag, zonne-energie en laadinfrastructuur voor bedrijven in ${g.naam}.`,
          /* ==================================================================
             `areaServed` ALLEEN BIJ BEWEZEN WERK — en dat stond al als regel.
             ------------------------------------------------------------------
             De kop van `scripts/seo/lib/schema.mjs` verbiedt dit letterlijk:
             *"geen areaServed met 342 gemeenten — Vibe bedient niet aantoonbaar
             elke gemeente. areaServed staat op Nederland, en alleen een
             regionale pagina met bewezen lokaal werk noemt het gebied."*

             Deze regel gaf `gebied` ONVOORWAARDELIJK mee. Gemeten door de
             onafhankelijke GEO-review op 3 december 2026: 11 van de 342
             gemeenten heeft een opgeleverd project, en **326 van de 337**
             gemeentepagina's droegen `Service.areaServed = die gemeente` —
             terwijl de zichtbare tekst op diezelfde pagina zegt: *"In
             Stadskanaal heeft Vibe Energy nog geen project opgeleverd."*

             Dat is het ergste soort gestructureerde data: zij spreekt de
             pagina tegen. Een generatief zoeksysteem dat de JSON-LD leest,
             antwoordt "Vibe levert in Stadskanaal" op een pagina die dat
             ontkent — 326 keer hetzelfde patroon, en dat is precies waar een
             doorway-sanctie op staat.

             `dienst()` valt zonder `gebied` terug op `Country: Nederland`, en
             dat is waar is: Vibe werkt in Nederland. Zonder bewezen lokaal
             werk is dat de enige uitspraak die deze pagina mag doen.

             LET OP BIJ HET LEZEN VAN DE GECOMMITTE HTML. Deze reparatie zit in
             de GENERATOR. De 326 reeds gegenereerde pagina's dragen de oude
             bewering tot er een generatieronde over heen is gegaan; dat is een
             aparte, controleerbare stap en geen bijvangst van deze wijziging.
             ================================================================ */
          gebied: heeftWerk ? { '@type': 'AdministrativeArea', name: g.naam } : null,
        }),
      ],
      inhoud,
    })
  );
}

/* ============================ /regios/<provincie>/<gemeente>/<familie> */
function bouwGemeenteFamilie(g, f) {
  const route = routeGemeenteFamilie(g.provincie_slug, g.slug, f.slug);
  if (!motor.isIndex(route)) return;

  const p = provOp.get(g.provinciecode);
  const bw = bewijsVanGemeente(g.gemeentecode);
  const dragend = bw.projecten.filter((x) => (x.families_zakelijk || []).includes(f.slug));
  const eigenaar = f.nationale_eigenaar;
  const provFamRoute = routeProvincieFamilie(p.slug, f.slug);

  const inhoud = ritme([
    opening({
      kruimels: [
        { naam: "Regio's", route: REGIO_WORTEL },
        { naam: p.naam, route: routeProvincie(p.slug) },
        { naam: g.naam, route: routeGemeente(g.provincie_slug, g.slug) },
      ],
      kruimelLabel: f.naam,
      naLead: regioHero(null, route),
      h1: `${esc(f.naam)} in ${esc(g.naam)}`,
      lead: FAMILIE_BELOFTE[f.slug] || f.naam,
      acties: [
        `<a class="ve-btn ve-btn--primair ve-btn--lg" href="${href('contact')}">Vraag een analyse aan${ic('pijl')}</a>`,
        motor.isIndex(eigenaar) ? `<a class="ve-btn ve-btn--ghost ve-btn--lg" href="${href(eigenaar)}">Hoe het werkt</a>` : '',
      ].filter(Boolean),
    }),
    directAntwoord({
      vraag: `Heeft Vibe Energy ${esc(f.naam.toLowerCase())} in ${esc(g.naam)} gerealiseerd?`,
      antwoord:
        `Ja. In ${esc(g.naam)} ${dragend.length === 1 ? 'is' : 'zijn'} ${getal(dragend.length)} zakelijk ` +
        `${dragend.length === 1 ? 'project' : 'projecten'} opgeleverd waarin ${esc(f.naam.toLowerCase())} deel van de ` +
        `installatie is: ${dragend.map((d) => esc(d.titel)).join(', ')}. De gegevens van die installatie staan op de ` +
        `projectpagina.`,
    }),
    tekstsectie({
      kop: `Het bewijs in ${esc(g.naam)}`,
      prose: projectenBlok(g.naam, dragend),
      variant: 've-sec--paper ve-sec--line-y',
    }),
    tekstsectie({
      kop: `De lokale omstandigheden in ${esc(g.naam)}`,
      prose:
        vestigingenAlinea(g.naam, bw.vestigingen, BRON.vestigingen) +
        terreinenAlinea(g.naam, bw.terreinen, BRON.terreinen) +
        netbeheerderAlinea(g.naam, bw.netbeheerder, BRON.netbeheer),
    }),
    tekstsectie({
      kop: 'Transportcapaciteit op uw eigen adres',
      prose: congestieAlinea(g.naam),
      variant: 've-sec--sunken ve-sec--line-y',
    }),
    verwantBlok(route, [
      { kop: 'Hoe het werkt', items: [
        { route: eigenaar, naam: naamVan(eigenaar, f.naam) },
        ...(f.kennis || []).map((k) => ({ route: `kennis/${k}`, naam: k.replace(/-/g, ' ') })),
      ] },
      { kop: 'Voor welke sectoren', items: (f.sectoren || []).map((s) => ({ route: s, naam: naamVan(s, s) })) },
      { kop: 'In deze regio', items: [
        { route: routeGemeente(g.provincie_slug, g.slug), naam: g.naam },
        { route: provFamRoute, naam: `${f.naam} in ${p.naam}` },
        { route: routeProvincie(p.slug), naam: p.naam },
      ] },
    ]),
    conversie({
      kop: `${esc(f.naam)} voor uw pand in ${esc(g.naam)}`,
      tekst:
        'Stuur de aansluitgegevens en het kwartiersprofiel. Wij rekenen door wat er binnen uw bestaande ' +
        'aansluiting past.',
      primair: { route: 'contact', label: 'Vraag een analyse aan' },
    }),
  ], beeldbreuk(route, 'regio'));

  const paginaUrl = url(route);
  schrijf(
    route,
    pagina({
      route,
      titel: `${f.naam} in ${g.naam} | Vibe Energy`,
      beschrijving:
        `${f.naam} voor bedrijven in ${g.naam}: wat Vibe Energy hier heeft opgeleverd, wie de netbeheerder is en ` +
        `hoe de lokale zakelijke markt eruitziet.`,
      ogTitel: `${f.naam} in ${g.naam}`,
      dataPagina: 'regios',
      sjabloon: 'gemeente',
      kruimels: [
        { naam: "Regio's", route: REGIO_WORTEL },
        { naam: p.naam, route: routeProvincie(p.slug) },
        { naam: g.naam, route: routeGemeente(g.provincie_slug, g.slug) },
      ],
      kruimelLabel: f.naam,
      gewijzigd: VINGER_PLAATSHOUDER,
      extraKnopen: [
        gebied(paginaUrl, { naam: g.naam, soort: 'gemeente', code: g.gemeentecode, ouderNaam: p.naam, centroide: g.centroide }),
        dienst(paginaUrl, {
          naam: f.naam_lang || f.naam,
          beschrijving: FAMILIE_BELOFTE[f.slug] || f.naam,
          /* Zelfde grond als bij bouwProvincieFamilie: de gemeente mag alleen
             als areaServed staan wanneer er werk is dat DEZE familie draagt. */
          gebied: dragend.length > 0 ? { '@type': 'AdministrativeArea', name: g.naam } : null,
        }),
      ],
      inhoud,
    })
  );
}

/* ================================================================ aanroep */
bouwRegioWortel();
for (const p of provincies) {
  bouwProvincie(p);
  for (const f of opl.families) bouwProvincieFamilie(p, f);
}
for (const g of gemeenten) {
  bouwGemeente(g);
  for (const f of opl.families) bouwGemeenteFamilie(g, f);
}

/* Nationale pagina's uit inhoudsbestanden — in een eigen module, omdat de
   vorm daar uit het inhoudsbestand komt en niet uit het bewijs. */
const { bouwNationaal } = await import('./genereer-nationaal.mjs');
const nat = bouwNationaal({ register, motor, schrijf, reg });

/* De bedrijventerreinen — eigen module, zelfde vorm als bouwNationaal. §3 van
   docs/strategisch-dossier/12-opdracht-strategische-correctie.md. Welke
   terreinen een pagina krijgen, staat in data/seo/terreinselectie.json en is
   daar gemeten op de werkelijk gerenderde tekst; deze aanroep rendert alleen
   de routes die in het register op INDEX staan.

   KOMT NA bouwNationaal: een terreinpagina linkt naar /laadplein,
   /systeem-energieopslag en de kennispagina's, en de linkmotor moet die al
   gezien hebben. */
const { bouwTerreinen } = await import('./genereer-terreinen.mjs');
const terr = bouwTerreinen({ motor, schrijf, reg, gemeenten });
if (terr.geschreven.length) {
  console.log(`bedrijventerreinen: ${terr.geschreven.length} pagina('s) geschreven`);
}

/* De pSEO-kandidaten — netbeheerders, transportvormen, verplichtingen en elke
   familie die er later bij komt. Eén renderer voor alle families; zie de kop
   van die module. Komt NA bouwNationaal en NA bouwTerreinen: deze pagina's
   linken naar /netcongestie, /kennis en de oplossingspagina's. */
const { bouwKandidaten } = await import('./genereer-kandidaten.mjs');
const kand = bouwKandidaten({ motor, schrijf, reg });
if (kand.geschreven.length) {
  console.log(`pSEO-kandidaten: ${kand.geschreven.length} pagina('s) geschreven`);
}

/* Het nieuwskanaal. Eigen module omdat een nieuwsartikel zijn navigatie en
   bronnenlijst afleidt uit de contractvelden in plaats van ze uit te typen.
   Komt NA bouwNationaal: de hub en de artikelen linken naar nationale
   pagina's, en de linkmotor moet die al gezien hebben. */
const { bouwNieuws } = await import('./genereer-nieuws.mjs');
const nieuws = bouwNieuws({ register, motor, schrijf });

writeFileSync(
  resolve(wortel, 'data', 'seo', 'gegenereerd.json'),
  JSON.stringify(
    {
      _toelichting:
        'Administratie van de vorige generatorrun. Nodig om een bestand op te ruimen zodra zijn route van INDEX naar PENDING gaat.',
      _gegenereerd: reg._gegenereerd,
      aantal: geschreven.length,
      bestanden: geschreven.sort(),
    },
    null,
    2
  ) + '\n'
);

vingers.schrijf();

/* ------------------------------------------------------------- weespagina's */
const wezen = motor.wezen({ negeer: ['', '404'] });

console.log(`gegenereerd      : ${geschreven.length} bestanden`);
console.log(
  `  wijzigingsdatum: ${vingers.telling.nieuw} nieuw · ${vingers.telling.gewijzigd} gewijzigd · ` +
    `${vingers.telling.ongewijzigd} ongewijzigd (datum behouden)`
);
console.log(`  regionaal      : ${geschreven.filter((f) => f.startsWith('regios/')).length}`);
console.log(`  nationaal nieuw: ${nat.aantal}`);
console.log(
  `  nieuws         : ${nieuws.artikelen} artikel(en) van ${nieuws.kandidaten} kandidaat/kandidaten` +
    `, hub ${nieuws.hub ? 'INDEX' : 'PENDING'}`
);
if (wezen.length) {
  console.log(`WEESPAGINA'S (${wezen.length}) — INDEX zonder inkomende link uit een gegenereerde pagina:`);
  for (const w of wezen) console.log(`  ${w}`);
  console.log('  Let op: links in bestaande, met de hand geschreven pagina\'s worden hier niet meegeteld.');
  console.log('  scripts/seo/audit.mjs meet de echte linkgraaf uit de HTML.');
}
