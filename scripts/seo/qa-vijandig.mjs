/* ============================================================================
   VIBE ENERGY — VIJANDIGE QA: BREEKT DE POORT ALS JE HEM BREEKT?
   ----------------------------------------------------------------------------
   Zestien groene poorten zeggen niets zolang niemand heeft geprobeerd ze rood
   te krijgen. Een poort die nooit faalt is niet bewezen streng; hij is
   onbewezen. Dit script injecteert per scenario één echt defect in een KOPIE
   van de werkboom, draait de keten daar, en eist dat de juiste poort FAALT.

   Een scenario dat GROEN blijft is hier een FOUT. Dat is de hele logica van
   dit bestand en het is omgekeerd aan alle andere poorten in deze repo.

   De kopie staat in een tijdelijke map; de echte werkboom wordt niet
   aangeraakt. Elk scenario krijgt een verse kopie, want een defect mag niet
   naar het volgende scenario lekken.

   Draaien: node scripts/seo/qa-vijandig.mjs [--houd]
            --houd laat de tijdelijke mappen staan om in te kijken.
   ============================================================================ */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, cpSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const hier = dirname(fileURLToPath(import.meta.url));
const wortel = resolve(hier, '..', '..');
const HOUD = process.argv.includes('--houd');

/* Wat een scenario nodig heeft om de keten te draaien. De zware media blijven
   achter: geen enkele poort leest een mp4 of een webp uit. */
const NODIG = ['data', 'scripts', 'docs', 'vibe', 'img', 'assets', 'api', 'intelligence'];

function versKopie(naam) {
  const map = mkdtempSync(join(tmpdir(), `vibe-vijandig-${naam}-`));
  for (const d of NODIG) {
    const bron = resolve(wortel, d);
    if (existsSync(bron)) cpSync(bron, join(map, d), { recursive: true });
  }
  /* De HTML in de wortel: nodig voor herstel-bestaand, stubdetectie en de
     duplicaat- en linkpoorten. */
  for (const f of execFileSync('git', ['-C', wortel, 'ls-files', '-z'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    .split('\0')
    .filter(Boolean)) {
    if (f.includes('/')) continue;
    if (!/\.(html|txt|xml|json|css|js)$/.test(f)) continue;
    const bron = resolve(wortel, f);
    if (existsSync(bron)) cpSync(bron, join(map, f));
  }
  /* De geneste gegenereerde HTML. */
  for (const d of ['regios', 'kennis', 'sectoren', 'toepassingen']) {
    const bron = resolve(wortel, d);
    if (existsSync(bron)) cpSync(bron, join(map, d), { recursive: true });
  }
  return map;
}

function lees(map, ...p) {
  return JSON.parse(readFileSync(resolve(map, ...p), 'utf8'));
}
function schrijf(map, pad, data) {
  const vol = resolve(map, pad);
  mkdirSync(dirname(vol), { recursive: true });
  writeFileSync(vol, typeof data === 'string' ? data : JSON.stringify(data, null, 2) + '\n');
}

/** Draait een script in de kopie en geeft {code, uit} terug. */
function draai(map, script, env = {}) {
  try {
    const uit = execFileSync('node', [resolve(map, 'scripts', 'seo', script)], {
      cwd: map,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ...env },
      maxBuffer: 64 * 1024 * 1024,
    });
    return { code: 0, uit };
  } catch (e) {
    return { code: e.status ?? 1, uit: (e.stdout || '') + (e.stderr || '') };
  }
}

/** Draait de hele keten offline en geeft de auditbevinding terug. */
function ketenEnAudit(map) {
  draai(map, 'bouw-routes.mjs');
  draai(map, 'genereer.mjs');
  draai(map, 'sitemap.mjs');
  return draai(map, 'audit.mjs');
}

/* ÉÉN TEKEN SCHAKELDE EEN POORT UIT EN DEZE QA MERKTE HET NIET.

   poortFaalt() las alleen de TABELRIJ van audit.mjs, en de aanroeper gooide
   `code` weg. Maar audit.mjs telt zijn eindoordeel als
   `fouten.filter(p => !p.ok && p.verplicht)`: zet je bij één poort de tweede
   parameter van poort() op `false`, dan print de rij nog steeds FAIL terwijl
   het script "EINDOORDEEL POORT = PASS" afdrukt en met exitcode 0 eindigt.
   Deze QA zag die FAIL-rij, riep GOED, en de release liep door met een
   uitgeschakelde poort. Alle zestien poorten zijn verplicht; dat is precies
   het soort gegeven dat per ongeluk verschuift.

   Een vijandig scenario is daarom pas geslaagd als DRIE dingen kloppen:
   de rij van poort n staat op FAIL, het EINDOORDEEL is FAIL, en de exitcode
   is niet nul. Dat is wat CI werkelijk afgaat. */
function poortFaalt(r, n) {
  const uit = typeof r === 'string' ? r : r.uit;
  const code = typeof r === 'string' ? null : r.code;
  const rijFaalt = new RegExp(`^\\s*${n}\\s+\\S.*\\sFAIL\\s`, 'm').test(uit);
  const eindFaalt = /EINDOORDEEL POORT = FAIL/.test(uit);
  const codeFaalt = code === null ? null : code !== 0;
  if (rijFaalt && eindFaalt && codeFaalt !== false) return { ok: true, waarom: `poort ${n} faalt zoals het hoort (rij FAIL, eindoordeel FAIL, exit ${code ?? '?'})` };
  const mist = [];
  if (!rijFaalt) mist.push(`de rij van poort ${n} staat niet op FAIL`);
  if (!eindFaalt) mist.push('het EINDOORDEEL is niet FAIL');
  if (codeFaalt === false) mist.push('de exitcode is 0');
  return {
    ok: false,
    waarom:
      rijFaalt && !eindFaalt
        ? `poort ${n} meldt FAIL in de tabel maar het script eindigt met PASS en exit ${code} — staat 'verplicht' van deze poort nog op true?`
        : `poort ${n} bleef GROEN terwijl het defect erin zat (${mist.join('; ')})`,
  };
}

/* De poortinventaris. Een poort die verdwijnt of niet-verplicht wordt, is een
   verzwakking van de keten en hoort niet stil te gebeuren. Deze lijst is geen
   documentatie maar een TOETS: wijkt audit.mjs ervan af, dan faalt de QA en
   moet iemand deze lijst met opzet bijwerken. */
/* 18 sinds 2026-11-29: poort 17 (samengestelde claims) en poort 18
   (sjabloonuniciteit na normalisatie) zijn toegevoegd omdat de bestaande
   zestien een hele klasse fout niet zagen. Poort 11 en 12 toetsen VORM — is
   het uniek, is er een bron — en geen enkele toetste of een zin iets zegt dat
   waar is. /regios claimde "gerealiseerde projecten in 12 provincies en 337
   gemeenten" bij 16 projecten in 11 gemeenten, en poort 12 meldde PASS over
   431 titels waarvan 339 hetzelfde skelet dragen. */
/* 19 sinds 2026-12-03: poort 19 (commerciële belofte tegen het productregister)
   is toegevoegd voor §22 van de opdracht. De achttien bestaande poorten toetsten
   of een conversieweg BESTAAT (poort 13) en of hij uniek, bereikbaar en
   gedekt is — geen enkele toetste of het PRODUCT dat de knop bij naam belooft
   ook werkelijk bestaat. Gemeten bij invoering: tien knoppen op tien pagina's
   noemden een product dat in geen register stond, en één noemde een
   geregistreerd product op een contextvrije bestemming.

   WAAROM POORT 19 HIER GEEN EIGEN SCENARIO HEEFT, en dat is een meting en geen
   nalatigheid. `ketenEnAudit()` en het `naKeten`-pad draaien bouw-routes,
   genereer en sitemap — en NIET stap 9 van scripts/seo/bouw.mjs, de
   conversie-integratie. Zonder die stap draagt elke nationale pagina de
   terugvalknop uit haar inhoudsbestand, en die wijst naar het historische
   /contact zonder parameters. Poort 19 staat in deze kopieën dus al rood om
   een ANDERE reden dan het scenario zou injecteren, en dan bewijst het
   scenario niets over de labelregel. De drie regels van poort 19 worden
   daarom getoetst in scripts/seo/test/commerciele-intentie.test.mjs, met
   fixtures in plaats van een halve keten. */
/* ══════════════════════════════════════════════════════════════════════════════
   19 → 20 OP 6 DECEMBER 2026, EN DE REDEN HOORT HIER TE STAAN
   ------------------------------------------------------------------------------
   Deze poort stond rood met "verwacht 19 verplichte poorten, gevonden 20" en
   vroeg zelf om de reden: *"Is dit met opzet, werk dan POORTINVENTARIS in dit
   bestand bij en leg de reden vast."* Dat is het.

   DE TWINTIGSTE IS POORT 20, "Actualiteit van tijdgebonden inhoud", en zij kwam
   met een eigen commit die zegt wat zij doet: `fix(seo-poort): poort 20
   waarschuwt dertig dagen vóór hij blokkeert`. Zij is in deze sessie werkelijk
   gedraaid — zij was de poort die de hele SEO-keten tegenhield zolang vier
   gesloten subsidieloketten in de tegenwoordige tijd stonden, en zij staat nu
   op PASS met één waarschuwing over SPRILA, dat over twaalf dagen verloopt.

   EN WAAROM DIT GETAL GEPIND BLIJFT, terwijl een gepind aantal in deze boom
   vijftien keer een reparatie heeft tegengehouden. Hier is het pinnen juist de
   FUNCTIE: deze inventaris is een TWEEDE, onafhankelijke telling naast
   `audit.mjs` zelf, en zij bestaat om te merken dat een poort stil verdwijnt of
   stil niet-verplicht wordt. Zou zij het aantal uit audit.mjs aflezen, dan zou
   zij precies datgene niet meer kunnen zien. Wie haar bijwerkt, hoort dus de
   REDEN erbij te zetten — zoals hier — en niet alleen het getal.
   ════════════════════════════════════════════════════════════════════════════ */
const POORTINVENTARIS = 20;

/** Een willekeurig script in de kopie draaien, met de exitcode erbij. */
function draaiScript(map, pad, env = {}) {
  try {
    const uit = execFileSync('node', [pad], {
      cwd: map,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ...env },
      maxBuffer: 64 * 1024 * 1024,
    });
    return { code: 0, uit };
  } catch (e) {
    return { code: e.status ?? 1, uit: (e.stdout || '') + (e.stderr || '') };
  }
}

/** De eerste <n> doorverwijsstubs uit het register van de KOPIE. */
function stubRoutes(map, n = 1) {
  const reg = lees(map, 'data', 'seo', 'routes.json');
  const r = reg.routes.filter((x) => x.subsoort === 'doorverwijsstub').map((x) => x.route);
  if (r.length < n) throw new Error(`minder dan ${n} doorverwijsstub(s) in deze situatie`);
  return r.slice(0, n);
}

/**
 * De bestemming van een stub verleggen naar <naarRoute>, in canonical ÉN in
 * de meta-refresh ÉN in de JS-vervanging. Alle drie, want een scenario dat
 * er maar één verlegt, zou falen op "refresh wijkt af van canonical" in
 * plaats van op de bestemming zelf — en dan bewijst het de verkeerde poort.
 */
function verlegStub(map, route, naarRoute) {
  const p = resolve(map, `${route}.html`);
  if (!existsSync(p)) throw new Error(`stubbestand ontbreekt: ${route}.html`);
  const naarHref = naarRoute === '' ? '/' : `/${naarRoute}`;
  const naarUrl = naarRoute === '' ? 'https://www.vibeenergy.nl/' : `https://www.vibeenergy.nl/${naarRoute}`;
  const uit = readFileSync(p, 'utf8')
    .replace(/(<link rel="canonical" href=")[^"]*(")/i, `$1${naarUrl}$2`)
    .replace(/(http-equiv="refresh"[^>]*content="0; url=)[^"]*(")/i, `$1${naarHref}$2`)
    .replace(/(location\.replace\(')[^']*('\))/i, `$1${naarHref}$2`);
  writeFileSync(p, uit);
}

/* GEEN HARDGECODEERDE GEMEENTEPADEN IN DE SCENARIO'S.

   Eerst stond hier letterlijk 'regios/fryslan/leeuwarden'. Dat werkt zolang
   de hele inventaris live staat, maar bij een GEFASEERDE uitrol is Fryslân er
   nog niet en viel het scenario om met ENOENT — niet omdat de poort faalde,
   maar omdat de harnas naar een bestand greep dat er niet was. Een vijandige
   test die zichzelf breekt bewijst niets.

   Deze twee helpers kiezen hun slachtoffer uit het register van de KOPIE, dus
   altijd een route die in díe situatie echt bestaat. */
function gepubliceerdeGemeenten(map, n = 1) {
  const reg = lees(map, 'data', 'seo', 'routes.json');
  const r = reg.routes.filter((x) => x.subsoort === 'gemeente' && x.staat === 'INDEX').map((x) => x.route);
  if (r.length < n) throw new Error(`minder dan ${n} gepubliceerde gemeenten in deze situatie`);
  return r.slice(0, n);
}
function eenPendingGemeente(map) {
  const reg = lees(map, 'data', 'seo', 'routes.json');
  const r = reg.routes.find((x) => x.subsoort === 'gemeente' && x.staat === 'PENDING');
  if (!r) throw new Error('geen enkele gemeente op PENDING; scenario niet uitvoerbaar');
  return r.route;
}

/* ========================================================== de scenario's */
const SCENARIOS = [
  {
    naam: 'PENDING-route krijgt stiekem een bestand',
    waarom:
      'De hele toestandsmachine hangt hieraan: PENDING betekent GEEN bestand. Een los bestand in de webroot is ' +
      'een indexeerbare pagina die in geen enkel register staat.',
    poort: 1,
    breek(map) {
      const pending = eenPendingGemeente(map);
      schrijf(map, `${pending}.html`, '<!doctype html><html lang="nl"><body><main><h1>Spook</h1></main></body></html>');
    },
  },
  {
    naam: 'gemeente vrijgegeven zonder bedrijventerrein',
    waarom:
      'Dit is precies de drempel die Release 3.1 niet mag verlagen: twee onafhankelijke bronnen. Een vrijgave ' +
      'zonder IBIS-terrein heeft er maar één.',
    poort: 3,
    breek(map) {
      const b = lees(map, 'data', 'seo', 'publicatiebesluit.json');
      /* Rozendaal heeft geen bedrijventerrein en hoort niet vrijgegeven te zijn. */
      b.vrijgegeven['regios/gelderland/rozendaal'] = 'vijandige test: vrijgave zonder bewijs';
      schrijf(map, 'data/seo/publicatiebesluit.json', b);
    },
  },
  {
    naam: 'bewijs staat in het register maar niet op de pagina',
    waarom:
      'Een registerregel die bewijs claimt terwijl de pagina het niet toont, is het gat waar dit hele systeem ' +
      'voor is gebouwd. Poort 3 zoekt het terrein en het vestigingsaantal letterlijk in de HTML.',
    poort: 3,
    naKeten: true,
    breek(map) {
      /* Sloop de bewijsalinea uit een gegenereerde pagina, NA de keten: haal
         de naam van het grootste bedrijventerrein weg. */
      const [route] = gepubliceerdeGemeenten(map, 1);
      const reg = lees(map, 'data', 'seo', 'routes.json');
      const code = reg.routes.find((r) => r.route === route).gemeentecode;
      const terr = lees(map, 'data', 'bewijs', 'bedrijventerreinen.json').per_gemeente[code] || [];
      const naam = terr.find((t) => t.naam && (t.ha_netto ?? t.ha_bruto)).naam;
      const p = resolve(map, `${route}.html`);
      const s = readFileSync(p, 'utf8');
      writeFileSync(p, s.split(naam).join('Weggepoetst'));
    },
  },
  {
    naam: 'twee pagina\'s met dezelfde canonical',
    waarom: 'Een dubbele canonical laat twee URL\'s om dezelfde plek vechten en maakt de keuze voor de zoekmachine.',
    poort: 5,
    naKeten: true,
    breek(map) {
      const [a, b] = gepubliceerdeGemeenten(map, 2);
      const p = resolve(map, `${b}.html`);
      const s = readFileSync(p, 'utf8');
      writeFileSync(p, s.split(b).join(a));
    },
  },
  {
    naam: 'interne link naar een PENDING-route',
    waarom: 'Een link naar een niet-bestaande pagina is een 404 voor de bezoeker en verspild crawlbudget.',
    poort: 7,
    naKeten: true,
    breek(map) {
      const [route] = gepubliceerdeGemeenten(map, 1);
      const pending = eenPendingGemeente(map);
      const p = resolve(map, `${route}.html`);
      const s = readFileSync(p, 'utf8');
      writeFileSync(p, s.replace('</main>', `<p><a href="/${pending}">dode link</a></p></main>`));
    },
  },
  {
    naam: 'verboden claim uit het claimregister op een nieuwe pagina',
    waarom:
      'docs/vibe-claims-register-v2.md is bindend. Een verwijderde claim die via de inhoudsdata terugkruipt moet ' +
      'blokkeren, niet adviseren.',
    poort: 10,
    naKeten: true,
    breek(map) {
      const [route] = gepubliceerdeGemeenten(map, 1);
      const p = resolve(map, `${route}.html`);
      const s = readFileSync(p, 'utf8');
      writeFileSync(p, s.replace('</main>', '<p>Wij realiseerden 47 projecten met 98% uptime.</p></main>'));
    },
  },
  {
    naam: 'twee gemeentepagina\'s met bijna dezelfde inhoud',
    waarom:
      'De duplicaatpoort is de reden dat 327 gemeenten een release lang zijn vastgehouden. Hij moet een echte ' +
      'kloon zien, anders beschermt hij niets.',
    poort: 11,
    naKeten: true,
    breek(map) {
      const [a, b] = gepubliceerdeGemeenten(map, 2);
      const bron = readFileSync(resolve(map, `${a}.html`), 'utf8');
      const doel = resolve(map, `${b}.html`);
      const s = readFileSync(doel, 'utf8');
      /* Neem de hoofdtekst van Assen over, houd de kop van Meppel: dat is
         precies het patroon 'zelfde sjabloon, andere plaatsnaam'. */
      const main = (bron.match(/<main\b[^>]*>[\s\S]*<\/main>/i) || [])[0];
      writeFileSync(doel, s.replace(/<main\b[^>]*>[\s\S]*<\/main>/i, main));
    },
  },
  {
    naam: 'twee pagina\'s met dezelfde titel en H1',
    waarom: 'Kannibalisatie tussen eigen pagina\'s. Gemeten gevonden bij provincie en gemeente Groningen.',
    poort: 12,
    naKeten: true,
    breek(map) {
      const [a, b] = gepubliceerdeGemeenten(map, 2);
      const bron = readFileSync(resolve(map, `${a}.html`), 'utf8');
      const titelA = (bron.match(/<title>([^<]*)<\/title>/) || [])[1];
      const h1A = (bron.match(/<h1[^>]*>([^<]*)<\/h1>/) || [])[1];
      const p = resolve(map, `${b}.html`);
      const s = readFileSync(p, 'utf8');
      writeFileSync(
        p,
        s
          .replace(/<title>[^<]*<\/title>/, `<title>${titelA}</title>`)
          .replace(/<h1([^>]*)>[^<]*<\/h1>/, `<h1$1>${h1A}</h1>`)
      );
    },
  },
  {
    naam: 'kwaadaardige inhoud in een externe bron',
    waarom:
      'De terreinnamen komen uit een extern WFS-endpoint en belanden op honderden publieke pagina\'s. Een naam ' +
      'met HTML erin mag geen markup worden. Dit scenario toetst de ONTSNAPPING, niet een poort.',
    poort: null,
    eigenToets: true,
    breek(map) {
      /* Kies een gemeente die ECHT op INDEX staat. Een willekeurige sleutel
         uit het bewijsbestand kan een gemeente zijn die (nog) niet is
         vrijgegeven — bij een gefaseerde uitrol is dat zelfs waarschijnlijk,
         en dan genereert de keten geen pagina en toetst dit scenario niets.
         Gemeten: onder fase 1 viel het scenario daardoor om op "de pagina is
         niet gegenereerd". */
      const t = lees(map, 'data', 'bewijs', 'bedrijventerreinen.json');
      const reg = lees(map, 'data', 'seo', 'routes.json');
      const kandidaat = reg.routes.find(
        (r) => r.subsoort === 'gemeente' && r.staat === 'INDEX' && (t.per_gemeente[r.gemeentecode] || []).length
      );
      if (!kandidaat) throw new Error('geen gemeente op INDEX met een bedrijventerrein; scenario niet uitvoerbaar');
      const code = kandidaat.gemeentecode;
      t.per_gemeente[code][0].naam = '<script>alert(1)</script><img src=x onerror=alert(2)>';
      schrijf(map, 'data/bewijs/bedrijventerreinen.json', t);
      return { code };
    },
    toets(map, ctx) {
      const geo = lees(map, 'data', 'geo', 'gemeenten.json');
      const g = geo.gemeenten.find((x) => x.gemeentecode === ctx.code);
      const p = resolve(map, `regios/${g.provincie_slug}/${g.slug}.html`);
      if (!existsSync(p)) return { ok: false, waarom: 'de pagina is niet gegenereerd, dus niets getoetst' };
      const s = readFileSync(p, 'utf8');
      const rauwScript = /<script>alert\(1\)<\/script>/.test(s);
      const rauwImg = /<img src=x onerror=/.test(s);
      const ontsnapt = /&lt;script&gt;alert\(1\)&lt;\/script&gt;/.test(s);
      if (rauwScript || rauwImg) return { ok: false, waarom: 'de injectie staat ONGEESCAPED in de HTML' };
      if (!ontsnapt) return { ok: false, waarom: 'de naam staat er niet en is ook niet geescaped teruggevonden' };
      return { ok: true, waarom: 'de injectie staat geescaped op de pagina, niet als markup' };
    },
  },
  {
    naam: 'intern bestand sluipt de publieke set in',
    waarom:
      'De allowlist is het contract. Een nieuwe interne map die iemand morgen toevoegt moet de poort rood maken, ' +
      'niet stil gepubliceerd worden.',
    poort: null,
    eigenToets: true,
    breek(map) {
      schrijf(map, 'geheimen.env.txt', 'API_SLEUTEL=mag-niet-publiek\n');
      schrijf(map, 'data/intern-nieuw.json', '{"intern":true}\n');
    },
    toets(map) {
      /* publiek-artefact.mjs leest `git ls-files`: dat IS zijn definitie van
         "wat er in de repo zit". De kopie krijgt daarom een eigen git-repo,
         zodat de ECHTE poort draait en niet een nagebouwde variant. */
      for (const args of [['init', '-q'], ['add', '-A']]) {
        execFileSync('git', ['-C', map, ...args], { stdio: 'ignore' });
      }
      /* De poort exit met code 1 als hij rood is, en dat is hier juist de
         GEWENSTE uitkomst. execFileSync gooit dan; de uitvoer zit in e.stdout. */
      let r;
      try {
        r = execFileSync('node', [resolve(map, 'scripts', 'publiek-artefact.mjs')], {
          cwd: map,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
          maxBuffer: 64 * 1024 * 1024,
        }).toString();
      } catch (e) {
        r = String(e.stdout || '') + String(e.stderr || '');
      }
      /* De poort meldt zelf of de excludelijst het nieuwe interne bestand
         dekt. Hij MOET hier rood zijn: railpack.json weet van geen van beide. */
      const rood = /EINDOORDEEL PUBLIEK ARTEFACT = FAIL/.test(r);
      const geheimPubliek = /geheimen\.env\.txt/.test(r) && /publieke set/.test(r);
      if (!rood) return { ok: false, waarom: 'de allowlistpoort bleef GROEN met een onbekend intern bestand erbij' };
      return {
        ok: true,
        waarom: `de allowlistpoort valt om${geheimPubliek ? ' en noemt het bestand bij naam' : ''}`,
      };
    },
  },

  /* ============================================================ SEO 3.2
     Vijf scenario's voor defecten die tot deze release ONGEDEKT waren. Elk
     is eerst op de oude code gemeten en bleef daar GROEN; dat is de reden
     dat ze bestaan. ============================================================ */

  {
    naam: 'de halve site wordt gedepubliceerd',
    waarom:
      'Gemeten op edc10d2: `vrijgeven-r31.mjs --fase 1` (aanbevolen in bouw.mjs:52) plus een normale ketenrun bracht ' +
      '430 INDEX-routes naar 116 en verwijderde 314 HTML-bestanden, waarna audit.mjs, publicatiecontract.mjs, ' +
      'qa-vijandig en — na de commit — ook publiek-artefact ALLE exit 0 gaven. Krimp is onzichtbaar voor elke poort ' +
      'die alleen de huidige stand toetst.',
    eigenToets: true,
    breek(map) {
      /* De basis-INDEX-set als BESTAND, want een verse kopie heeft geen
         `.git` (NODIG kopieert hem niet) en git geeft daar exit 128. Dat is
         precies waarom de grendel een bestandsval-terug heeft. */
      const reg = lees(map, 'data', 'seo', 'routes.json');
      const basis = reg.routes.filter((r) => r.staat === 'INDEX').map((r) => r.route);
      schrijf(map, 'basis-index.json', basis);
      /* Depubliceer net zoals het echte ongeluk dat doet: via het
         publicatiebesluit, en dan intern consistent doorwerken. */
      const slachtoffers = gepubliceerdeGemeenten(map, 12);
      const besluit = lees(map, 'data', 'seo', 'publicatiebesluit.json');
      for (const r of slachtoffers) delete besluit.vrijgegeven[r];
      schrijf(map, 'data/seo/publicatiebesluit.json', besluit);
      return { basis: basis.length, weg: slachtoffers.length };
    },
    toets(map, ctx) {
      const reg = lees(map, 'data', 'seo', 'routes.json');
      const nu = reg.routes.filter((r) => r.staat === 'INDEX').length;
      if (nu >= ctx.basis) return { ok: false, waarom: `de keten depubliceerde niets (basis ${ctx.basis}, nu ${nu}) — scenario heeft niets getoetst` };
      const r = draaiScript(map, resolve(map, 'intelligence', 'ops', 'publicatiecontract.mjs'), {
        SEO_BASIS_INDEX: resolve(map, 'basis-index.json'),
      });
      if (r.code === 0) return { ok: false, waarom: `${ctx.basis - nu} gepubliceerde routes verdwenen en het publicatiecontract gaf exit 0` };
      if (!/verdwenen/.test(r.uit)) return { ok: false, waarom: 'de poort faalde, maar niet op de depublicatiegrendel' };
      return { ok: true, waarom: `de depublicatiegrendel valt om bij ${ctx.basis - nu} verdwenen route(s), exit ${r.code}` };
    },
  },

  {
    naam: 'project uit een andere gemeente als lokaal bewijs',
    waarom:
      'Poort 15 beoordeelde tot deze release 0 van de 16 projectlinks: de sectieregex ankerde door de /i-vlag op het ' +
      'proza "opgeleverd in" in plaats van op de kop. Een project in de verkeerde gemeente was dus ongedekt, terwijl ' +
      'dat juist de bewering is die een regiopagina geloofwaardig maakt.',
    poort: 15,
    naKeten: true,
    breek(map) {
      const reg = lees(map, 'data', 'seo', 'routes.json');
      const projGeo = lees(map, 'data', 'bewijs', 'projecten-geo.json').per_gemeente;
      /* Een gemeentepagina MET een bewijssectie, en een project dat ergens
         anders ligt. Beide uit het register van de kopie, dus ook onder een
         gefaseerde uitrol kiest dit scenario iets dat echt bestaat. */
      const alleSlugs = new Set(Object.values(projGeo).flat().map((p) => p.slug));
      const doel = reg.routes.find((r) => {
        if (r.subsoort !== 'gemeente' || r.staat !== 'INDEX') return false;
        const p = resolve(map, `${r.route}.html`);
        return existsSync(p) && /id="bewijs"/.test(readFileSync(p, 'utf8'));
      });
      if (!doel) throw new Error('geen gepubliceerde gemeentepagina met een bewijssectie');
      const eigen = new Set((projGeo[doel.gemeentecode] || []).map((p) => p.slug));
      const vreemd = [...alleSlugs].find((s) => !eigen.has(s));
      if (!vreemd) throw new Error('geen project dat buiten deze gemeente ligt');
      const p = resolve(map, `${doel.route}.html`);
      const s = readFileSync(p, 'utf8');
      /* In de bewijssectie injecteren, niet er buiten: buiten de sectie is
         een projectlink legitiem (de verwant-blokken linken ook). */
      const uit = s.replace(/(<section[^>]*\bid="bewijs"[^>]*>)/i, `$1<p><a href="/${vreemd}">vals bewijs</a></p>`);
      if (uit === s) throw new Error('de bewijssectie is niet gevonden om in te injecteren');
      writeFileSync(p, uit);
    },
  },

  {
    naam: 'doorverwijsstub verwijst naar een andere stub',
    waarom:
      'Een keten van twee hops die eindigt op een noindex-pagina. De bestaande canonical-toets keurt dit goed, want ' +
      'de bestemming BESTAAT en is geen PENDING — alleen de STAAT van de bestemming was ongetoetst.',
    poort: 5,
    naKeten: true,
    breek(map) {
      const [a, b] = stubRoutes(map, 2);
      verlegStub(map, a, b);
    },
  },

  {
    naam: 'doorverwijsstub verwijst naar de homepage',
    waarom:
      'De wortelroute is een geldige INDEX-route, dus elke bestaande toets vindt dit goed. Het is precies het patroon ' +
      'dat verboden is: een gepensioneerde URL naar de homepage sturen in plaats van naar de inhoudelijke opvolger.',
    poort: 5,
    naKeten: true,
    breek(map) {
      const [a] = stubRoutes(map, 1);
      verlegStub(map, a, '');
    },
  },

  /* ---- Release 3.3: het nieuwskanaal krijgt eindelijk vijandig bewijs ----
     Poort 16 was tot nu toe de enige poort zonder scenario hier. Dat was te
     verdedigen zolang het kanaal PENDING stond en er niets live kon: er viel
     niets stuk te maken. Nu /nieuws echt op INDEX staat, bewaken twee regels
     iets dat een bezoeker merkt, en allebei zijn ze stil te breken. */
  {
    naam: 'lege nieuwshub op INDEX zonder vrijgave in het publicatiebesluit',
    waarom:
      'De lege hub mag alleen op INDEX staan omdat een mens hem in publicatiebesluit.json heeft vrijgegeven. ' +
      'Valt die sleutel weg — door een merge, een terugdraaiing of een schoonmaakactie — dan staat er een ' +
      'gepubliceerde pagina zonder enige grond, en dat is precies wat het register hoort te verbieden.',
    poort: 16,
    naKeten: true,
    breek(map) {
      /* NA de keten: het register zegt INDEX en nieuws.html bestaat. Alleen de
         handtekening verdwijnt. Zo meet dit scenario de VRIJGAVE en niet per
         ongeluk "INDEX zonder bestand", wat een andere regel is. */
      const b = lees(map, 'data', 'seo', 'publicatiebesluit.json');
      delete b.vrijgegeven.nieuws;
      schrijf(map, 'data/seo/publicatiebesluit.json', b);
    },
  },

  {
    naam: 'de zichtbare /nieuws-link verdwijnt uit chrome.js',
    waarom:
      'De noscript-navigatie regelt zichzelf uit het register, maar de ZICHTBARE navigatie staat in vibe/chrome.js ' +
      'en kan dat register niet lezen. Verdwijnt die link, dan is het kanaal nog wel crawlbaar maar voor een ' +
      'bezoeker onvindbaar — een defect dat geen enkele linkcontrole opmerkt, want er is geen dode link.',
    poort: 16,
    naKeten: true,
    breek(map) {
      const p = resolve(map, 'vibe', 'chrome.js');
      const s = readFileSync(p, 'utf8');
      const uit = s
        .replace(/^\s*\['nieuws',\s*'Nieuws'\],\n/m, '')
        .replace(/^\s*'<li><a href="\/nieuws">Nieuws<\/a><\/li>' \+\n/m, '');
      if (uit === s) throw new Error('de /nieuws-links in vibe/chrome.js zijn niet gevonden; is het bestand herschreven?');
      writeFileSync(p, uit);
    },
  },

  {
    naam: 'een poort wordt op niet-verplicht gezet',
    waarom:
      'audit.mjs telt zijn eindoordeel als `!p.ok && p.verplicht`. Eén teken — `true` naar `false` bij poort() — laat ' +
      'de FAIL-rij staan maar maakt het EINDOORDEEL PASS en de exitcode 0. Deze QA las alleen de tabelrij en riep ' +
      'GOED. Zolang dat kon, bewees geen enkele andere poortwijziging iets.',
    eigenToets: true,
    breek(map) {
      /* GEEN BESTAANDE POORT UITZETTEN. Dat was de eerste opzet en die
         bewees niets: het defect dat poort 1 hoort te vangen (een bestand op
         een PENDING-route) wordt óók door andere poorten gevangen, dus bleef
         het eindoordeel FAIL en was er geen tegenspraak te zien. Gemeten:
         "rij FAIL, eindoordeel FAIL, exit 1" terwijl poort 1 wél uitstond.

         Daarom een poort die ALLEEN dit scenario toevoegt en die met opzet
         rood is, met `verplicht` op false. Dan is er precies één rode rij en
         is de tegenspraak — rij FAIL, eindoordeel PASS, exit 0 — zuiver te
         meten, zonder afhankelijkheid van welke andere poort meevuurt.

         Het nummer is 99 en niet 17. Dat was eerst 17, en dat botste zodra
         poort 17 een ECHTE poort werd: twee rijen die met hetzelfde getal
         beginnen, en een regex die niet meer weet welke hij bedoelt. 99 ligt
         buiten het bereik van de echte poorten en kan dus niet botsen. */
      const p = resolve(map, 'scripts', 'seo', 'audit.mjs');
      const s = readFileSync(p, 'utf8');
      const anker = "/* ============================================================== rapport */";
      if (!s.includes(anker)) throw new Error('het rapportanker in audit.mjs is niet gevonden; is het herschreven?');
      const proef = `poort('99 proefpoort — met opzet rood en niet-verplicht', false, () => ({\n  ok: false,\n  meting: 'opzettelijk rood',\n  details: ['deze poort hoort de keten te blokkeren maar staat op niet-verplicht'],\n}));\n\n`;
      writeFileSync(p, s.replace(anker, proef + anker));
    },
    toets(map) {
      const a = ketenEnAudit(map);
      const rijFaalt = /^\s*99\s+\S.*\sFAIL\s/m.test(a.uit);
      if (!rijFaalt) return { ok: false, waarom: 'de proefpoort staat niet als FAIL in de tabel; het scenario heeft niets opgezet' };
      if (a.code !== 0) return { ok: false, waarom: `audit.mjs gaf exit ${a.code} — een niet-verplichte poort blokkeert dus al; dit scenario is achterhaald` };
      const r = poortFaalt(a, 99);
      if (r.ok) return { ok: false, waarom: `de QA keurde een poort goed die FAIL meldt terwijl het script exit 0 geeft: ${r.waarom}` };
      if (!/verplicht/.test(r.waarom)) return { ok: false, waarom: `de QA faalde, maar noemt de oorzaak niet: ${r.waarom}` };
      return { ok: true, waarom: 'de QA ziet dat de rij FAIL meldt terwijl het eindoordeel PASS is en de exitcode 0' };
    },
  },

  {
    naam: 'de provinciezin claimt meer gemeenten dan er projecten zijn',
    waarom:
      'Gemeten op 2026-11-29 in productie: /regios beweerde "gerealiseerde projecten in 12 provincies en 337 ' +
      'gemeenten" terwijl het 16 projecten in 11 gemeenten in 4 provincies zijn, en Noord-Brabant zei "1 project ' +
      'opgeleverd, in 56 gemeenten" met 56 gemeentenamen erachter. Twee juiste getallen, een onjuiste bewering. ' +
      'Geen van de zestien poorten zag het: 11 niet want de zinnen verschillen onderling, 12 niet want titels zijn ' +
      'uniek, de bronpoort niet want de bron was correct vermeld. Poort 17 bestaat voor deze klasse.',
    poort: 17,
    naKeten: true,
    breek(map) {
      /* De telling blijft 1 project; de drager wordt de paginadekking. De
         opsomming krijgt exact zoveel namen als de drager zegt, zodat
         invariant (a) WEL klopt en alleen invariant (b) vuurt. Anders bewijst
         het scenario niet welke van de twee controles werkt. */
      const doel = resolve(map, 'regios', 'overijssel.html');
      if (!existsSync(doel)) throw new Error('regios/overijssel.html is niet gegenereerd; scenario niet uitvoerbaar');
      const was = readFileSync(doel, 'utf8');
      const namen = [
        'Almelo', 'Borne', 'Dalfsen', 'Deventer', 'Dinkelland', 'Enschede', 'Haaksbergen', 'Hardenberg',
        'Hellendoorn', 'Hengelo', 'Hof van Twente', 'Kampen', 'Losser', 'Oldenzaal', 'Olst-Wijhe', 'Ommen',
        'Raalte', 'Rijssen-Holten', 'Staphorst', 'Steenwijkerland', 'Tubbergen', 'Twenterand', 'Wierden',
        'Zwartewaterland', 'Zwolle',
      ];
      const wordt = was.replace(
        /in 1 gemeente: Hengelo\./,
        'in ' + namen.length + ' gemeenten: ' + namen.join(', ') + '.'
      );
      if (wordt === was) throw new Error('de projectzin van Overijssel is niet gevonden; is de formulering gewijzigd?');
      writeFileSync(doel, wordt);
    },
  },

  {
    naam: 'een opsomming heeft minder leden dan de telling zegt',
    waarom:
      'De eerste invariant van poort 17: een zin die "in 5 gemeenten" zegt en er drie noemt is onjuist, ook als ' +
      'beide getallen los verdedigbaar zijn. Dit is de variant die ontstaat bij een afgekapte lijst — een slice() ' +
      'in een sjabloon die de telling niet meeneemt.',
    poort: 17,
    naKeten: true,
    breek(map) {
      const doel = resolve(map, 'regios', 'gelderland.html');
      if (!existsSync(doel)) throw new Error('regios/gelderland.html is niet gegenereerd; scenario niet uitvoerbaar');
      const was = readFileSync(doel, 'utf8');
      const wordt = was.replace(
        /in 5 gemeenten: Arnhem, Duiven, Nijmegen, Renkum, Rheden\./,
        'in 5 gemeenten: Arnhem, Duiven, Nijmegen.'
      );
      if (wordt === was) throw new Error('de projectzin van Gelderland is niet gevonden; is de formulering gewijzigd?');
      writeFileSync(doel, wordt);
    },
  },

  {
    naam: 'nog een pagina krijgt hetzelfde titelskelet',
    waarom:
      'Poort 12 toetst string-identiteit, dus een sjabloon met een plaatsnaamslot haalt hem altijd. Gemeten: na ' +
      'normalisatie van de plaatsnaam delen 339 van de 431 pagina\'s een titelskelet. Poort 18 houdt dat getal als ' +
      'ratel vast. Dit scenario duwt er een bij en eist dat de ratel klikt.',
    poort: 18,
    naKeten: true,
    breek(map) {
      /* Twee eisen aan het doelwit, en ze botsen bijna:
         - het SKELET moet gelijk worden aan de dominante groep, anders klikt
           de ratel niet;
         - de STRING moet uniek blijven, anders vuurt poort 12 (string-
           identiteit) en bewijst dit scenario niets over poort 18.

         Daarom een pagina van een ANDER soort dan gemeente/provincie — die
         dragen het dominante skelet al, en dan verandert de mutatie niets
         (gemeten: 'de <title> is niet gevonden' omdat was === wordt) — met de
         naam van een gemeente die NIET is gepubliceerd. Die naam staat dus in
         geen enkele andere titel. */
      const reg = lees(map, 'data', 'seo', 'routes.json');
      const doelwit = reg.routes.find(
        (r) => r.staat === 'INDEX' && ['kennis', 'toepassing', 'sector'].includes(r.subsoort)
      );
      if (!doelwit) throw new Error('geen kennis-, toepassing- of sectorpagina op INDEX; scenario niet uitvoerbaar');

      const geo = lees(map, 'data', 'geo', 'gemeenten.json');
      const gepubliceerd = new Set(
        reg.routes.filter((r) => r.subsoort === 'gemeente' && r.staat === 'INDEX').map((r) => r.gemeentecode)
      );
      const ongebruikt = geo.gemeenten.find((g) => !gepubliceerd.has(g.gemeentecode));
      if (!ongebruikt) throw new Error('alle gemeenten zijn gepubliceerd; geen ongebruikte plaatsnaam beschikbaar');

      const doel = resolve(map, doelwit.route + '.html');
      if (!existsSync(doel)) throw new Error(doelwit.route + '.html is niet gegenereerd; scenario niet uitvoerbaar');
      const was = readFileSync(doel, 'utf8');
      const wordt = was.replace(
        /<title>[^<]*<\/title>/,
        '<title>Zakelijke energie in ' + ongebruikt.naam + ' | Vibe Energy</title>'
      );
      if (wordt === was) throw new Error('de <title> van ' + doelwit.route + ' is niet gevonden of al identiek');
      writeFileSync(doel, wordt);
    }
  },

  {
    naam: 'de opsomming staat achter de verkeerde eenheid',
    waarom:
      'De acceptatiereview vond dit: na de eerste claimreparatie stond op /regios "in 11 gemeenten, verdeeld over ' +
      '4 provincies: <11 gemeentenamen>". De telling klopte en de lijst had 11 leden, dus invariant (a) van poort 17 ' +
      'zag niets — maar de lijst hoorde bij "gemeenten" en niet bij "provincies", en een lezer kan dat niet zien. ' +
      'Het patroon van poort 17 eiste de eenheid direct voor de dubbele punt en miste de vorm volledig: het vond 4 ' +
      'claims op 431 pagina\'s. Dit scenario eist dat het er nu 10 vindt en deze afkeurt.',
    poort: 17,
    naKeten: true,
    breek(map) {
      const doel = resolve(map, 'regios.html');
      if (!existsSync(doel)) throw new Error('regios.html is niet gegenereerd; scenario niet uitvoerbaar');
      const was = readFileSync(doel, 'utf8');
      /* Zet de ontsnapte vorm terug: schuif de provincietelling tussen de
         gemeentetelling en de opsomming. */
      const wordt = was.replace(
        /in 11 gemeenten: (Hengelo[^.]*?)\. Dat zijn 4 provincies: [^.]*?\./,
        'in 11 gemeenten, verdeeld over 4 provincies: $1.'
      );
      if (wordt === was) throw new Error('de claimzin van /regios is niet gevonden; is de formulering gewijzigd?');
      writeFileSync(doel, wordt);
    },
  },
];

/* De poortinventaris van audit.mjs toetsen vóór de scenario's draaien: een
   verdwenen of niet-verplichte poort is een verzwakking van de keten en
   hoort niet stil te gebeuren. */
{
  const s = readFileSync(resolve(wortel, 'scripts', 'seo', 'audit.mjs'), 'utf8');
  /* `(?:[^'\\]|\\.)+` en niet `[^']+`: drie poortnamen dragen een ontsnapte
     apostrof ("Weespagina\'s"), en daar stopte een naïeve klasse. Gemeten:
     die regex vond 13 van de 16 poorten en deze toets riep vals alarm. */
  const decl = [...s.matchAll(/^poort\('((?:[^'\\]|\\.)+)',\s*(true|false),/gm)].map((m) => ({ naam: m[1], verplicht: m[2] === 'true' }));
  const nietVerplicht = decl.filter((d) => !d.verplicht);
  if (decl.length !== POORTINVENTARIS || nietVerplicht.length) {
    console.log('VIJANDIGE QA = FAIL  (poortinventaris)');
    console.log(`  verwacht ${POORTINVENTARIS} verplichte poorten, gevonden ${decl.length} waarvan ${nietVerplicht.length} niet-verplicht`);
    for (const d of nietVerplicht) console.log(`  · niet verplicht: ${d.naam}`);
    console.log('  Is dit met opzet, werk dan POORTINVENTARIS in dit bestand bij en leg de reden vast.');
    process.exit(1);
  }
  console.log(`poortinventaris: ${decl.length} poorten, alle verplicht`);
}

/* ================================================================ draaien */
console.log('VIJANDIGE QA — elk scenario MOET de poort rood krijgen');
console.log('='.repeat(92));

const uitslagen = [];
for (const sc of SCENARIOS) {
  const map = versKopie(sc.naam.replace(/[^a-z0-9]+/gi, '-').slice(0, 24));
  let uitslag;
  try {
    if (sc.naKeten) {
      /* Eerst een schone keten, dan het defect, dan alleen de audit: zo
         overschrijft de generator het defect niet meteen. */
      draai(map, 'bouw-routes.mjs');
      draai(map, 'genereer.mjs');
      draai(map, 'sitemap.mjs');
      sc.breek(map);
      const a = draai(map, 'audit.mjs');
      uitslag = poortFaalt(a, sc.poort);
    } else if (sc.eigenToets) {
      const ctx = sc.breek(map) || {};
      ketenEnAudit(map);
      uitslag = sc.toets(map, ctx);
    } else {
      sc.breek(map);
      const a = ketenEnAudit(map);
      uitslag = poortFaalt(a, sc.poort);
    }
  } catch (e) {
    uitslag = { ok: false, waarom: `scenario wierp een uitzondering: ${e.message}` };
  }
  uitslagen.push({ ...sc, ...uitslag });
  console.log(`  ${uitslag.ok ? 'GOED' : 'FOUT'}  ${sc.naam}`);
  console.log(`        ${uitslag.waarom}`);
  if (!HOUD) rmSync(map, { recursive: true, force: true });
  else console.log(`        kopie: ${map}`);
}

const fout = uitslagen.filter((u) => !u.ok);
console.log('='.repeat(92));
console.log(`VIJANDIGE QA = ${fout.length ? 'FAIL' : 'PASS'}  (${uitslagen.length - fout.length}/${uitslagen.length} scenario's vingen hun defect)`);
if (fout.length) {
  console.log('\nDeze poorten bleven groen terwijl er een echt defect in zat:');
  for (const f of fout) {
    console.log(`  · ${f.naam}`);
    console.log(`      uitkomst : ${String(f.waarom).split('\n')[0]}`);
    console.log(`      waarom dit telt: ${f.waarom === undefined ? '' : f.waarom === null ? '' : ''}${f.poort ? `poort ${f.poort} · ` : ''}${sluitAf(f)}`);
  }
  process.exit(1);
}

function sluitAf(f) {
  const sc = SCENARIOS.find((s) => s.naam === f.naam);
  return sc ? sc.waarom : '';
}
