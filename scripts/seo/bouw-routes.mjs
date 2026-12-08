/* ============================================================================
   VIBE ENERGY — ROUTEREGISTER EN PUBLICATIETOESTANDSMACHINE
   ----------------------------------------------------------------------------
   Genereert het VOLLEDIGE kandidaat-routeregister en zet per route de staat:

     PENDING  geen bestand, geen sitemapregel, geen canonical, geen interne link
     INDEX    alle verplichte poorten gehaald; publiek, in de sitemap, gelinkt
     NOINDEX  bewust publiek met een reden (de bestaande doorverwijsstubs, 404)

   Een route gaat NOOIT automatisch naar INDEX omdat er genoeg routes zijn of
   omdat een drempelgetal is gehaald. Elke INDEX-route heeft een reden en elke
   PENDING-route heeft er ook een.

   HET GEREEDHEIDSMODEL
   Niet elk lokaal feit maakt een pagina lokaal uniek. De weging drukt uit
   hoe ONDERSCHEIDEND een feit is:

     eigen project in deze gemeente                 4   uniek voor 11 gemeenten
     eigen zakelijk project dat deze familie draagt 4   uniek per familie
     bedrijventerreinen met naam en oppervlak       1   verschilt echt per gemeente
     aantal vestigingen (CBS)                       1   verschilt echt per gemeente
     netbeheerder                                   0   ~130 gemeenten delen er één

   De netbeheerder weegt dus NUL. Hij mag wel op de pagina staan als context,
   maar hij maakt een pagina niet uniek — precies het verschil dat de opdracht
   eist tussen echte lokale waarde en cosmetische tekstvariatie.

   Draaien: node scripts/seo/bouw-routes.mjs
   ============================================================================ */
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { routeGemeente, routeGemeenteFamilie, routeProvincie, routeProvincieFamilie, REGIO_WORTEL, botsendeSlugs } from './lib/paden.mjs';

const hier = dirname(fileURLToPath(import.meta.url));
const wortel = resolve(hier, '..', '..');

const lees = (...p) => JSON.parse(readFileSync(resolve(wortel, ...p), 'utf8'));

const provincies = lees('data', 'geo', 'provincies.json').provincies;
const gemeenten = lees('data', 'geo', 'gemeenten.json').gemeenten;
const opl = lees('data', 'seo', 'oplossingen.json');
const doel = lees('data', 'seo', 'nationaal-doel.json');
const vestigingen = lees('data', 'bewijs', 'vestigingen.json').per_gemeente;
const terreinen = lees('data', 'bewijs', 'bedrijventerreinen.json').per_gemeente;
const netbeheer = lees('data', 'bewijs', 'netbeheerders.json').per_gemeente;
const projecten = lees('data', 'bewijs', 'projecten-geo.json').per_gemeente;

/* Het redactionele besluit. Hierin staat welke routes die het bewijs WEL
   halen, toch bewust worden vastgehouden. Zonder dit bestand promoveert er
   niets automatisch. */
const besluitPad = resolve(wortel, 'data', 'seo', 'publicatiebesluit.json');
const besluit = existsSync(besluitPad) ? JSON.parse(readFileSync(besluitPad, 'utf8')) : { vrijgegeven: {}, vastgehouden: {} };

/* Welke families komen in het regionale register? Alle twaalf kandidaten,
   ook die permanent PENDING blijven — de opdracht vraagt om de volledige
   routegeneratiecapaciteit, niet om een ingekorte lijst. */
const families = opl.families.filter((f) => !f.samengevoegd_in);
const familiesAlle = opl.families;

/* ------------------------------------------------------------ slugbotsing */
const botsing = botsendeSlugs(gemeenten, familiesAlle);
if (botsing.length) {
  console.error('FATAAL — een familieslug is gelijk aan een gemeenteslug; /regios/<prov>/<x> zou dubbelzinnig zijn:');
  console.error(JSON.stringify(botsing, null, 2));
  process.exit(1);
}

/* ------------------------------------------------------- inhoudsbestanden */
function inhoudsbestanden() {
  const basis = resolve(wortel, 'data', 'inhoud');
  const uit = new Map();
  if (!existsSync(basis)) return uit;
  const loop = (map, prefix) => {
    for (const naam of readdirSync(map, { withFileTypes: true })) {
      const p = join(map, naam.name);
      if (naam.isDirectory()) loop(p, prefix);
      else if (naam.name.endsWith('.json')) {
        try {
          const j = JSON.parse(readFileSync(p, 'utf8'));
          if (j.route !== undefined) uit.set(String(j.route).replace(/^\/+/, ''), { pad: p, inhoud: j });
        } catch (e) {
          console.error(`inhoudsbestand onleesbaar: ${p} — ${e.message}`);
          process.exitCode = 1;
        }
      }
    }
  };
  loop(basis, '');
  return uit;
}
const inhoud = inhoudsbestanden();

/* ------------------------------------------------------------ bewijsscore */
function bewijsVanGemeente(g) {
  const code = g.gemeentecode;
  const items = [];
  const v = vestigingen[code];
  if (typeof v === 'number') items.push({ soort: 'vestigingen', gewicht: 1, waarde: v, scope: 'GEMEENTELIJK' });
  const t = terreinen[code] || [];
  if (t.length) items.push({ soort: 'bedrijventerreinen', gewicht: 1, waarde: t.length, scope: 'BEDRIJVENTERREIN' });
  const nb = netbeheer[code];
  if (nb) items.push({ soort: 'netbeheerder', gewicht: 0, waarde: nb.netbeheerder, scope: 'NETBEHEERDERGEBIED', zekerheid: nb.zekerheid });
  const p = projecten[code] || [];
  if (p.length) items.push({ soort: 'eigen_project', gewicht: 4, waarde: p.length, scope: 'PROJECTLOCATIE' });
  const score = items.reduce((a, b) => a + b.gewicht, 0);
  const hoogOnderscheidend = items.some((i) => i.gewicht >= 4);
  return { items, score, hoogOnderscheidend, projecten: p, terreinen: t.length, vestigingen: v ?? null, netbeheerder: nb || null };
}

/* Welke families een gemeente zakelijk kan dragen. */
function zakelijkeFamilies(code) {
  const p = projecten[code] || [];
  return [...new Set(p.flatMap((x) => x.families_zakelijk || []))];
}

const projectenPerProvincie = new Map();
for (const g of gemeenten) {
  const p = projecten[g.gemeentecode] || [];
  if (!p.length) continue;
  if (!projectenPerProvincie.has(g.provinciecode)) projectenPerProvincie.set(g.provinciecode, { gemeenten: [], projecten: [], familiesZakelijk: new Set() });
  const b = projectenPerProvincie.get(g.provinciecode);
  b.gemeenten.push(g.gemeentecode);
  b.projecten.push(...p.map((x) => x.slug));
  for (const f of zakelijkeFamilies(g.gemeentecode)) b.familiesZakelijk.add(f);
}

/* --------------------------------------------------------------- register */
const routes = [];
function zet(r) {
  routes.push(r);
}

/* ---- nationaal: bestaand ---- */
for (const b of doel.bestaand) {
  zet({
    route: b.route,
    soort: 'nationaal',
    subsoort: b.type,
    staat: 'INDEX',
    reden: 'Bestaande, geïndexeerde pagina. Blijft bestaan; URL niet gewijzigd.',
    bezit: b.bezit,
    bestaand: true,
  });
}

/* ---- nationaal: de projectpagina's ----
   Niet met de hand in nationaal-doel.json gezet maar afgeleid uit
   scripts/projecten.json, de bron waaruit scripts/maak-projecten.mjs ze ook
   genereert. Zo kan het register niet uit de pas lopen met de projectset. */
const projectData = JSON.parse(readFileSync(resolve(wortel, 'scripts', 'projecten.json'), 'utf8'));
for (const p of projectData.projecten) {
  zet({
    route: p.slug,
    soort: 'nationaal',
    subsoort: 'project',
    staat: 'INDEX',
    reden: 'Bestaande projectpagina, gegenereerd uit scripts/projecten.json door scripts/maak-projecten.mjs. URL niet gewijzigd.',
    bezit: `${p.titel} — ${p.plaats}`,
    bestaand: true,
  });
}

/* ---- nationaal: nieuw ---- */
for (const n of doel.nieuw) {
  const heeftInhoud = inhoud.has(n.route);
  zet({
    route: n.route,
    soort: 'nationaal',
    subsoort: n.type,
    staat: heeftInhoud ? 'INDEX' : 'PENDING',
    reden: heeftInhoud
      ? 'Inhoudsbestand aanwezig; de inhoudspoorten worden door scripts/seo/audit.mjs afgedwongen.'
      : 'Nog geen inhoudsbestand onder data/inhoud/. Architectonisch bestaat de route; publicatie wacht op redactie.',
    bezit: n.bezit,
    prioriteit: n.prioriteit,
    bestaand: false,
  });
}

/* ---- nationaal: subsidiepagina's, alleen als er een inhoudsbestand is ---- */
for (const [route, { inhoud: j }] of inhoud) {
  if (!route.startsWith('subsidies/')) continue;
  const geldig = Array.isArray(j.claims) && j.claims.length > 0 && j.claims.every((c) => c.bron_url && c.bron_datum);
  zet({
    route,
    soort: 'nationaal',
    subsoort: 'subsidie',
    staat: geldig ? 'INDEX' : 'PENDING',
    reden: geldig
      ? 'Regeling geverifieerd: elke claim draagt een bron-URL en een brondatum.'
      : 'Een subsidiepagina zonder bron-URL en brondatum per claim wordt niet gepubliceerd.',
    bezit: j.bezit || j.h1 || route,
    bestaand: false,
  });
}

/* ---- regionaal: wortel ---- */
const provinciesMetProject = provincies.filter((p) => projectenPerProvincie.has(p.provinciecode));
zet({
  route: REGIO_WORTEL,
  soort: 'regio',
  subsoort: 'wortel',
  staat: provinciesMetProject.length ? 'INDEX' : 'PENDING',
  reden: provinciesMetProject.length
    ? `Overzicht van ${provinciesMetProject.length} provincies met gerealiseerd werk. Geen lege hub.`
    : 'Geen enkele provincie heeft gepubliceerd bewijs; een lege hub wordt niet gepubliceerd.',
});

/* ---- regionaal: provinciehubs ----

   RELEASE 3.1 — EEN TWEEDE GROND OM EEN PROVINCIEHUB TE PUBLICEREN.

   Tot nu was de enige grond: een gerealiseerd project in die provincie. Dat
   gaf 4 van de 12 hubs. De reden was goed ("een hub zonder eigen bewijs is
   alleen een lijst gemeentenamen") maar hij dekt niet het geval dat Release
   3.1 maakt.

   DE DWINGENDE REDEN IS STRUCTUREEL, NIET REDACTIONEEL. Elke gemeentepagina
   draagt de kruimel Regio's > <Provincie> > <Gemeente>. Linkt die middelste
   kruimel naar een PENDING-route, dan is dat een interne link naar een
   pagina die niet bestaat, en poort 7 faalt — terecht. Gemeenten publiceren
   in een provincie waarvan de hub PENDING is, is dus geen keuze: het kan niet.

   De tweede grond is daarom: de provincie heeft minstens één gepubliceerde
   gemeentepagina. Dan is de hub geen lege verzamelpagina maar de ouder van
   bestaande kinderen, en hij draagt bovendien zijn eigen geaggregeerde
   bewijs (vestigingen, bedrijventerreinen, netbeheerderverdeling,
   bedrijfstakprofiel) over de hele provincie.

   Wat hij NIET mag doen is gerealiseerd werk suggereren. Een provincie
   zonder project krijgt daarom een andere pagina-opzet; zie bouwProvincie in
   genereer.mjs. */
const gemeentenVrijgegevenPerProvincie = new Map();
for (const g of gemeenten) {
  const r = routeGemeente(g.provincie_slug, g.slug);
  if (!besluit.vrijgegeven?.[r]) continue;
  gemeentenVrijgegevenPerProvincie.set(
    g.provinciecode,
    (gemeentenVrijgegevenPerProvincie.get(g.provinciecode) || 0) + 1
  );
}

for (const p of provincies) {
  const b = projectenPerProvincie.get(p.provinciecode);
  const vrijgegevenGem = gemeentenVrijgegevenPerProvincie.get(p.provinciecode) || 0;
  let staat = 'PENDING';
  let reden;
  if (b) {
    staat = 'INDEX';
    reden = `${b.projecten.length} gerealiseerd project(en) in ${b.gemeenten.length} gemeente(n) in deze provincie. De hub draagt eigen bewijs en is geen lege verzamelpagina.`;
  } else if (vrijgegevenGem) {
    staat = 'INDEX';
    reden =
      `Geen gerealiseerd project in deze provincie, maar ${vrijgegevenGem} vrijgegeven gemeentepagina('s) hangen ` +
      `eronder. De hub is hun ouder in de kruimelpaden; zonder hem zou elke gemeentepagina een interne link naar ` +
      `een niet-bestaande pagina dragen. De hub draagt daarnaast zijn eigen geaggregeerde bewijs over de provincie.`;
  } else {
    reden =
      'Geen gerealiseerd project en geen vrijgegeven gemeentepagina in deze provincie. Een provinciehub zonder ' +
      'eigen bewijs en zonder kinderen zou alleen een lijst gemeentenamen zijn.';
  }
  zet({
    route: routeProvincie(p.slug),
    soort: 'regio',
    subsoort: 'provincie',
    provinciecode: p.provinciecode,
    staat,
    reden,
    bewijs: b
      ? { projecten: b.projecten.length, gemeenten: b.gemeenten.length }
      : vrijgegevenGem
        ? { projecten: 0, vrijgegeven_gemeenten: vrijgegevenGem }
        : null,
  });
}

/* ---- regionaal: provincie x familie ----
   Het redactionele besluit in oplossingen.json.familieroutes_publiceren gaat
   vóór het bewijs. Staat dat op NEE, dan blijft de route PENDING met die
   reden — ook als het bewijs toereikend is. Dat is geen omweg maar precies de
   bedoeling van de toestandsmachine: bewijs is een noodzakelijke voorwaarde,
   geen voldoende voorwaarde. */
const FAMILIEROUTES = opl.familieroutes_publiceren || { besluit: 'JA', reden: '' };
const familieroutesAan = FAMILIEROUTES.besluit === 'JA';

for (const p of provincies) {
  const b = projectenPerProvincie.get(p.provinciecode);
  for (const f of familiesAlle) {
    const route = routeProvincieFamilie(p.slug, f.slug);
    const niveauOk = (f.regionale_niveaus || []).includes('provincie');
    const draagt = b ? b.familiesZakelijk.has(f.slug) : false;
    const bewijsOk = niveauOk && !f.samengevoegd_in && !!b && draagt;
    let staat = 'PENDING';
    let reden;
    if (f.samengevoegd_in) reden = `Familie samengevoegd in '${f.samengevoegd_in}'. Deze route krijgt nooit een eigen pagina; zie data/seo/oplossingen.json, sleutel consolidaties.`;
    else if (!niveauOk) reden = `Familie niet provinciaal zinvol: ${f.reden}`;
    else if (!b) reden = 'Geen gerealiseerd project in deze provincie.';
    else if (!draagt) reden = `Geen zakelijk project in deze provincie dat de familie '${f.slug}' aantoont. Een pagina zou lokaal bewijs suggereren dat er niet is.`;
    else if (!familieroutesAan) reden = `Bewijs toereikend, publicatie vastgehouden. ${FAMILIEROUTES.reden}`;
    else { staat = 'INDEX'; reden = `Aangetoond door minstens één zakelijk project in deze provincie dat ${f.naam.toLowerCase()} draagt.`; }
    zet({ route, soort: 'regio', subsoort: 'provincie-familie', provinciecode: p.provinciecode, familie: f.slug, staat, reden, bewijs_toereikend: bewijsOk });
  }
}

/* ---- regionaal: gemeentehubs ---- */
let bewijsVolledigMaarVastgehouden = 0;
for (const g of gemeenten) {
  const route = routeGemeente(g.provincie_slug, g.slug);
  const bw = bewijsVanGemeente(g);
  const vrij = besluit.vrijgegeven?.[route] || null;
  let staat = 'PENDING';
  let reden;
  if (bw.hoogOnderscheidend) {
    staat = 'INDEX';
    reden = `${bw.projecten.length} gerealiseerd project(en) in deze gemeente, plus ${bw.terreinen} bedrijventerrein(en) en een CBS-vestigingscijfer. Bewijsscore ${bw.score}.`;
  } else if (vrij) {
    staat = 'INDEX';
    reden = `Redactioneel vrijgegeven: ${vrij}`;
  } else if (bw.score >= 2) {
    bewijsVolledigMaarVastgehouden += 1;
    reden = `Bewijs voldoende (score ${bw.score}: ${bw.terreinen} bedrijventerrein(en) + CBS-vestigingscijfer) maar geen gerealiseerd project in deze gemeente. ${
      besluit.vastgehouden?.reden || 'Vastgehouden in afwachting van redactionele vrijgave.'
    }`;
  } else {
    reden = `Onvoldoende onderscheidend lokaal bewijs (score ${bw.score}). ${bw.terreinen === 0 ? 'Geen bedrijventerrein in deze gemeente, dus geen aantoonbare zakelijke energiemarkt.' : ''}`.trim();
  }
  zet({
    route,
    soort: 'regio',
    subsoort: 'gemeente',
    gemeentecode: g.gemeentecode,
    provinciecode: g.provinciecode,
    staat,
    reden,
    bewijsscore: bw.score,
    bewijs: {
      vestigingen: bw.vestigingen,
      bedrijventerreinen: bw.terreinen,
      netbeheerder: bw.netbeheerder ? bw.netbeheerder.netbeheerder : null,
      netbeheerder_zekerheid: bw.netbeheerder ? bw.netbeheerder.zekerheid : null,
      eigen_projecten: bw.projecten.length,
    },
  });

  /* ---- regionaal: gemeente x familie ---- */
  const zak = zakelijkeFamilies(g.gemeentecode);
  for (const f of familiesAlle) {
    const r2 = routeGemeenteFamilie(g.provincie_slug, g.slug, f.slug);
    const niveauOk = (f.regionale_niveaus || []).includes('gemeente');
    let s2 = 'PENDING';
    let reden2;
    const bewijsOk2 = niveauOk && !f.samengevoegd_in && zak.includes(f.slug);
    if (f.samengevoegd_in) reden2 = `Familie samengevoegd in '${f.samengevoegd_in}'; krijgt nooit een eigen route.`;
    else if (!niveauOk) reden2 = `Familie niet gemeentelijk zinvol: ${f.reden}`;
    else if (!zak.includes(f.slug)) reden2 = `Geen zakelijk project in deze gemeente dat '${f.slug}' aantoont.`;
    else if (!familieroutesAan) reden2 = `Bewijs toereikend, publicatie vastgehouden. ${FAMILIEROUTES.reden}`;
    else { s2 = 'INDEX'; reden2 = `Aangetoond door een zakelijk project in deze gemeente dat ${f.naam.toLowerCase()} draagt.`; }
    zet({ route: r2, soort: 'regio', subsoort: 'gemeente-familie', gemeentecode: g.gemeentecode, provinciecode: g.provinciecode, familie: f.slug, staat: s2, reden: reden2, bewijs_toereikend: bewijsOk2 });
  }
}

/* ============================================================================
   REGIONAAL: EEN PAGINA PER BEDRIJVENTERREIN
   ----------------------------------------------------------------------------
   §3 van de negende directieopdracht (docs/strategisch-dossier/
   12-opdracht-strategische-correctie.md). De staat komt NIET uit deze lus maar
   uit `data/seo/terreinselectie.json`, en dat is met reden: dat besluit is
   gemeten op de WERKELIJK gerenderde tekst van elke kandidaat, en die kan deze
   registerbouwer niet zien. `scripts/seo/kies-terreinen.mjs` schrijft het,
   deze lus leest het, en `genereer-terreinen.mjs` rendert de INDEX-routes.

   DEZE LUS VERZINT GEEN STAAT. Ontbreekt het selectiebestand, dan komt er geen
   enkele terreinroute in het register — en dus ook geen pagina. Dat is de
   veilige kant: een route zonder besluit zou een pagina opleveren waarvan
   niemand heeft gemeten of zij van haar buren verschilt.
   ========================================================================== */
const terreinselectiePad = resolve(wortel, 'data', 'seo', 'terreinselectie.json');
let terreinrijen = 0;
let terreinenIndex = 0;
if (existsSync(terreinselectiePad)) {
  const sel = JSON.parse(readFileSync(terreinselectiePad, 'utf8'));
  for (const t of sel.terreinen || []) {
    terreinrijen += 1;
    if (t.staat === 'INDEX') terreinenIndex += 1;
    zet({
      route: t.route,
      soort: 'regio',
      subsoort: 'bedrijventerrein',
      gemeentecode: t.gemeentecode || null,
      rin: t.rin,
      staat: t.staat,
      reden: t.staat === 'INDEX'
        ? `Gekozen in data/seo/terreinselectie.json: ${t.eigen_feiten} onderscheidende `
          + `registervelden, ${t.woorden} woorden, hoogste overlap jaccard ${t.hoogste_jaccard} / `
          + `dekking ${t.hoogste_dekking} tegen de eerder gekozen terreinen (drempel `
          + `${sel.drempel.jaccard} / ${sel.drempel.dekking}).`
        : t.waarom,
    });
  }
  console.log(`bedrijventerreinen: ${terreinenIndex} INDEX van ${terreinrijen} uit de selectie`);
} else {
  console.log('bedrijventerreinen: GEEN selectiebestand, dus geen terreinroutes. '
    + 'Draai eerst: node scripts/seo/kies-terreinen.mjs --schrijf');
}

/* ============================================================================
   DE pSEO-KANDIDATEN — netbeheerders, transportvormen, verplichtingen en de rest
   ----------------------------------------------------------------------------
   §1 van docs/strategisch-dossier/15-opdracht-autonome-run.md. Net als bij de
   bedrijventerreinen komt de staat NIET uit deze lus maar uit een register:
   `data/seo/kandidaatselectie.json`, geschreven door
   `scripts/seo/kies-kandidaten.mjs`. Dat besluit is de uitspraak van alle acht
   poorten van `besluit.mjs`, en die poorten lezen onder meer de bestaande
   paginaclassificatie — iets wat deze registerbouwer niet kan en ook niet
   hoort te doen.

   ONTBREEKT HET SELECTIEBESTAND, DAN KOMT ER GEEN ENKELE ROUTE. Dat is de
   veilige kant: een route zonder poortbesluit zou een pagina opleveren
   waarvan niemand heeft gemeten of zij eigen inhoud draagt, of zij
   kannibaliseert en of haar bronrechten publicatie toestaan.
   ========================================================================== */
const kandidaatselectiePad = resolve(wortel, 'data', 'seo', 'kandidaatselectie.json');
let kandidaatrijen = 0;
let kandidatenIndex = 0;
if (existsSync(kandidaatselectiePad)) {
  const sel = JSON.parse(readFileSync(kandidaatselectiePad, 'utf8'));
  for (const k of sel.kandidaten || []) {
    /* Een route die al door een ANDERE familie is geregistreerd, wordt hier
       niet nog eens gezet. Dat gebeurt bij de gemeentefamilie: haar kandidaten
       wijzen naar `regios/<provincie>/<gemeente>`, en die routes staan al in
       het register van de gemeentehubs hierboven. Twee regels voor één route
       zou poort 1 terecht rood maken. */
    if (routes.some((r) => r.route === k.route)) continue;
    kandidaatrijen += 1;
    if (k.staat === 'INDEX') kandidatenIndex += 1;
    zet({
      route: k.route,
      soort: 'nationaal',
      subsoort: `pseo-${k.familie}`,
      staat: k.staat,
      reden: k.staat === 'INDEX'
        ? `Gekozen in data/seo/kandidaatselectie.json: alle acht poorten van besluit.mjs GOED `
          + `(familie ${k.familie}, ${k.feiten} gemeten feiten, ${k.bronnen} bron(nen), `
          + `rapportagetype ${k.rapportagetype || 'geen'}).`
        : k.waarom,
    });
  }
  console.log(`pSEO-kandidaten: ${kandidatenIndex} INDEX van ${kandidaatrijen} uit de selectie`);
} else {
  console.log('pSEO-kandidaten: GEEN selectiebestand, dus geen routes. '
    + 'Draai eerst: node scripts/seo/kies-kandidaten.mjs --schrijf');
}

/* ---- bestaande doorverwijsstubs: NOINDEX met reden ---- */
const stubs = readdirSync(wortel)
  .filter((f) => f.endsWith('.html'))
  .filter((f) => {
    const s = readFileSync(resolve(wortel, f), 'utf8');
    return /http-equiv="refresh"/.test(s);
  })
  .map((f) => f.replace(/\.html$/, ''));
for (const s of stubs) {
  zet({
    route: s,
    soort: 'nationaal',
    subsoort: 'doorverwijsstub',
    staat: 'NOINDEX',
    reden: 'Bestaande URL die is opgegaan in een andere pagina. Blijft bestaan zodat links en zoekresultaten niet doodlopen; noindex met een canonical naar de opvolger.',
    bestaand: true,
  });
}
zet({ route: '404', soort: 'nationaal', subsoort: 'fout', staat: 'NOINDEX', reden: 'Foutpagina. Hoort nooit in de sitemap of in een canonical.', bestaand: true });

/* ---- Release 2: het nieuwskanaal ----
   Release 1 claimde hier alleen het padsegment 'nieuws' en liet de rest
   PENDING. Release 2.1 vult de toestandsmachine in volgens het contract in
   data/seo/nieuws-architectuur.json.

   DE KERN: EEN ARTIKEL PROMOVEERT NOOIT ZICHZELF.
   De redactionele staat staat in het inhoudsbestand en komt daar van een
   mens. Het intelligenceplatform schrijft artikelen weg als CONCEPT of
   TER_REDACTIE; alleen GOEDGEKEURD — mét datum en mét een VERANTWOORDE
   goedkeuring — kan hier naar INDEX. Er is geen drempelgetal, geen teller en
   geen tijdslot dat dat kan overrulen. Zie
   intelligence/src/site/nieuwsregister.ts voor de schrijvende kant.

   WAT 'VERANTWOORD' BETEKENT — EN WAAROM DAT NIET MEER 'EEN NAAM' IS.
   Tot de autonome nieuwsredactie stond hier letterlijk "mét naam", en de enige
   toets was een niet-lege `goedgekeurd_door`. Dat was juist zolang er één
   goedkeuringsvorm bestond. Er zijn er nu twee, en de tweede kan geen naam
   dragen:

     A een MENS     goedkeuring_soort 'mens' (of afwezig, voor de bestanden
                    van vóór deze regel) MET een niet-lege `goedgekeurd_door`
     B het BELEID   goedkeuring_soort 'beleid' MET een niet-lege
                    `goedkeurend_beleid` (de beleidsversie), ZONDER naam, en
                    met een risico_klasse die niet 'hoog' is

   Bij B is het lege naamveld het ANTWOORD en niet een gebrek: migratie 0052
   van het intelligenceplatform legt uit dat een nepgebruiker die 'systeem'
   heet elke latere lezing van "was hier een mens bij" onbetrouwbaar maakt —
   voor álle rijen, ook de echte. De oude toets zou B dus weigeren op precies
   de eigenschap die hem eerlijk maakt.

   WAT HIER NIET WIJKT. Een leeg of ontbrekend goedkeuringsveld blijft een
   weigering; een onbekende `goedkeuring_soort` ook; en beleid plus hoog risico
   is een harde weigering ongeacht wat er verder in het bestand staat. Dat
   laatste staat in de database op twee niveaus dicht, maar een JSON-bestand in
   deze repository kan met de hand zijn geschreven en komt dus nooit langs die
   constraints — daarom staat de regel hier ook.

   INGETROKKEN GEEFT GEEN NOINDEX-PAGINA MAAR GEEN PAGINA.
   De generator maakt alleen bestanden voor INDEX-routes en ruimt met het
   manifest op wat dat niet meer is. Een ingetrokken artikel verdwijnt dus en
   de URL geeft 404. Moet een ingetrokken artikel zijn URL houden, dan hoort
   er een doorverwijsstub te komen zoals de bestaande stubs in de wortel;
   dat is een redactionele handeling, geen automatische. */
const NIEUWS_WORTEL = 'nieuws';

/* De vier brontypen die een nieuwsfeit zelfstandig kunnen dragen. MARKTPARTIJ
   staat er bewust niet bij: een persbericht van een leverancier is een
   belanghebbende, geen vaststelling. Het contract schrijft deze lijst
   letterlijk voor. EIGEN_MEETDATA ook niet — eigen data is geen publiek
   controleerbare bron. */
const DRAGENDE_BRONSOORTEN = new Set(['WETGEVING', 'TOEZICHTHOUDER', 'NETBEHEERDER', 'STATISTIEK']);

const gemeentecodes = new Set(gemeenten.map((g) => g.gemeentecode));
const provinciecodes = new Set(provincies.map((p) => p.provinciecode));

/* Wat tot hier in het register staat, is wat een artikel als eigenaar mag
   aanwijzen. Het nieuwsblok staat daarom bewust ONDERAAN dit bestand. */
const staatVan = new Map(routes.map((r) => [r.route, r.staat]));

const ISO_DATUM = /^\d{4}-\d{2}-\d{2}$/;

/* De twee risicoklassen die een beleidsgoedkeuring mag dragen. 'hoog' staat er
   niet bij en dat is de hele regel; de klassen komen uit de check op
   intel.inhoud_versies.risico_klasse ('laag', 'midden', 'hoog'). */
const RISICO_ZONDER_MENS = new Set(['laag', 'midden']);

/**
 * De goedkeuringscategorie van één nieuwsbestand.
 *
 * Geeft de reden terug waarom de goedkeuring NIET verantwoord is; null
 * betekent verantwoord. Zie de toelichting boven het nieuwsblok voor de twee
 * vormen A (mens) en B (beleid) en waarom B geen naam kan dragen.
 *
 * DEZELFDE REGEL STAAT EEN TWEEDE KEER IN
 * intelligence/ops/publicatiecontract.mjs, EN DAT IS OPZET.
 * Die poort is het onafhankelijke tweede oordeel over wat er in de repository
 * komt te staan; zou hij deze functie importeren, dan kon hij per definitie
 * geen fout in deze functie meer zien en zou een reviewer één oordeel voor
 * twee aanzien. Wat de twee kopieën in de pas houdt is
 * intelligence/test/integratie/publicatiecontract-goedkeuring.test.ts: die
 * draait BEIDE scripts echt als kindproces, op dezelfde zeven gevallen.
 */
function onverantwoordeGoedkeuring(j) {
  const soort = String(j.goedkeuring_soort ?? 'mens').trim().toLowerCase() || 'mens';
  const naam = String(j.goedgekeurd_door ?? '').trim();

  if (soort !== 'mens' && soort !== 'beleid') {
    return `\`goedkeuring_soort\` '${soort}' is geen van 'mens' of 'beleid'. Een onbekende categorie is geen goedkeuring.`;
  }
  if (!ISO_DATUM.test(String(j.goedgekeurd_op || ''))) {
    return 'GOEDGEKEURD zonder geldige `goedgekeurd_op` (ISO-datum).';
  }

  if (soort === 'mens') {
    if (!naam) {
      return 'GOEDGEKEURD door een mens zonder `goedgekeurd_door`. Een menselijke goedkeuring zonder naam is geen goedkeuring.';
    }
    return null;
  }

  /* Vanaf hier: goedkeuring_soort 'beleid'. */
  if (!String(j.goedkeurend_beleid ?? '').trim()) {
    return 'GOEDGEKEURD door beleid zonder `goedkeurend_beleid`. Dan zegt het bestand dat er geen mens was en noemt het niet wat er in plaats daarvan stond.';
  }
  /* De database eist dat `goedgekeurd_door` bij 'beleid' NULL is
     (inhoud_versies_goedkeuring_herkomst). Een bestand dat beide draagt
     claimt twee herkomsten en één ervan is onwaar. */
  if (naam) {
    return `GOEDGEKEURD door beleid, maar met '${naam}' in \`goedgekeurd_door\`. Beide herkomsten tegelijk kan niet; de database verbiedt die combinatie ook.`;
  }
  const risico = String(j.risico_klasse ?? '').trim().toLowerCase();
  if (risico === 'hoog') {
    return 'GOEDGEKEURD door beleid met `risico_klasse` \'hoog\'. Hoog risico vereist altijd een mens; de database verbiedt deze combinatie op twee niveaus.';
  }
  if (!RISICO_ZONDER_MENS.has(risico)) {
    return `GOEDGEKEURD door beleid met \`risico_klasse\` '${risico || 'ontbreekt'}'. Zonder gemeten risicoklasse is niet vast te stellen dat dit artikel zonder mens mocht; alleen ${[...RISICO_ZONDER_MENS].join(' of ')} laat beleid door.`;
  }
  return null;
}

/** De zichtbare verantwoording van een goedkeuring, voor het veld `reden`. */
function goedkeuringsregel(j) {
  const soort = String(j.goedkeuring_soort ?? 'mens').trim().toLowerCase() || 'mens';
  if (soort === 'beleid') {
    return `Goedgekeurd door beleid '${j.goedkeurend_beleid}' op ${j.goedgekeurd_op}, risico ${String(j.risico_klasse).toLowerCase()} (geen mens; zie intelligence/db/migraties/0052)`;
  }
  return `Goedgekeurd door ${j.goedgekeurd_door} op ${j.goedgekeurd_op}`;
}

/**
 * Toetst één nieuwsartikel tegen de zes publicatiepoorten uit het contract.
 * Geeft de eerste reden terug waarom het NIET door mag; null betekent door.
 */
function weigerNieuws(j) {
  const staat = String(j.redactionele_staat || '').toUpperCase();

  if (staat === 'INGETROKKEN') return 'Redactionele staat is INGETROKKEN.';
  if (staat !== 'GOEDGEKEURD') {
    return `Redactionele staat is ${staat || 'niet gezet'}; alleen GOEDGEKEURD mag naar INDEX.`;
  }
  const ongeldigeGoedkeuring = onverantwoordeGoedkeuring(j);
  if (ongeldigeGoedkeuring !== null) return ongeldigeGoedkeuring;
  if (!ISO_DATUM.test(String(j.gepubliceerd || ''))) {
    return '`gepubliceerd` ontbreekt of is geen ISO-datum; een nieuwsartikel zonder datum veroudert onzichtbaar.';
  }

  const bronnen = Array.isArray(j.bronnen) ? j.bronnen : [];
  if (!bronnen.length) return 'Geen enkele bron in `bronnen`.';
  for (const b of bronnen) {
    if (!b || !b.url || !b.naam) return 'Een bron zonder naam of URL.';
    if (!ISO_DATUM.test(String(b.datum || ''))) return `Bron '${b.naam}' zonder geldige raadpleegdatum.`;
  }
  const dragend = bronnen.filter((b) => DRAGENDE_BRONSOORTEN.has(String(b.soort || '').toUpperCase()));
  if (!dragend.length) {
    return `Geen dragende bron. Minstens één van ${[...DRAGENDE_BRONSOORTEN].join(', ')} is vereist; een marktpartij alleen is niet genoeg.`;
  }

  /* Elk cijfer met bron. Poort 10 van audit.mjs toetst de tekst zelf; hier
     wordt alleen afgedwongen dat het claimregister zelf compleet is. */
  const claims = Array.isArray(j.claims) ? j.claims : [];
  if (claims.some((c) => !c.bron_url || !c.bron_datum)) {
    return 'Een claim zonder `bron_url` of `bron_datum`.';
  }

  const eigenaar = String(j.onderwerp_eigenaar || '').replace(/^\/+/, '');
  if (!eigenaar) {
    return '`onderwerp_eigenaar` ontbreekt. Een nieuwsartikel leent zijn commerciële intentie en moet zeggen van wie.';
  }
  if (staatVan.get(eigenaar) !== 'INDEX') {
    return `Onderwerp-eigenaar '${eigenaar}' staat niet op INDEX (${staatVan.get(eigenaar) ?? 'bestaat niet'}).`;
  }

  for (const code of j.regio_links || []) {
    if (!gemeentecodes.has(code) && !provinciecodes.has(code)) {
      return `regio_link '${code}' is geen bestaande gemeentecode of provinciecode uit data/geo.`;
    }
  }

  for (const r of j.oplossing_links || []) {
    const k = String(r).replace(/^\/+/, '');
    if (staatVan.get(k) !== 'INDEX') return `oplossing_link '${k}' staat niet op INDEX.`;
  }

  return null;
}

const nieuwsRoutes = [...inhoud.keys()].filter((r) => r === `${NIEUWS_WORTEL}` || r.startsWith(`${NIEUWS_WORTEL}/`));
let nieuwsIndex = 0;

for (const route of nieuwsRoutes.sort()) {
  if (route === NIEUWS_WORTEL) continue; /* de hub bouwt de generator zelf */
  const j = inhoud.get(route).inhoud;
  const weigering = weigerNieuws(j);
  if (!weigering) nieuwsIndex += 1;
  zet({
    route,
    soort: 'nationaal',
    subsoort: 'nieuws',
    staat: weigering ? 'PENDING' : 'INDEX',
    reden: weigering
      ? `Niet gepubliceerd: ${weigering}`
      : `${goedkeuringsregel(j)}; ${(j.bronnen || []).length} bron(nen), waarvan minstens één dragend.`,
    bezit: j.onderwerp_eigenaar ? `leent van ${j.onderwerp_eigenaar}` : null,
    redactionele_staat: String(j.redactionele_staat || '').toUpperCase() || null,
    bestaand: false,
  });
}

/* De hub. Tot Release 3.3 gold hier: een overzichtspagina zonder artikelen is
   een lege pagina, dus PENDING tot er iets te overzien valt. Die regel is
   herzien — zie data/seo/nieuws-architectuur.json, _correctie_op_dit_contract_3.

   De hub draagt namelijk niet alleen zijn lijst maar ook de NORM waaronder het
   kanaal werkt, en die is op dag nul al waar. Maar hij promoveert zichzelf
   daarmee niet: bij nul artikelen komt hij ALLEEN op INDEX door een expliciete
   sleutel 'nieuws' in publicatiebesluit.json — dezelfde menselijke handtekening
   die de regiopagina's vrijgaf. Zo blijft het principe uit regel 10-12 intact:
   een route gaat nooit automatisch naar INDEX op een drempelgetal.

   Merk op dat de vrijgave de ARTIKELEN niet raakt. weigerNieuws() hierboven
   blijft onverkort gelden; een vrijgegeven hub met nul artikelen toont een lege
   staat, hij publiceert niets wat de poorten niet heeft gehaald. */
const nieuwsVrijgave = besluit.vrijgegeven?.[NIEUWS_WORTEL];
const nieuwsKandidaten = nieuwsRoutes.filter((r) => r !== NIEUWS_WORTEL).length;
zet({
  route: NIEUWS_WORTEL,
  soort: 'nationaal',
  subsoort: 'nieuws-hub',
  staat: nieuwsIndex > 0 || nieuwsVrijgave ? 'INDEX' : 'PENDING',
  reden:
    nieuwsIndex > 0
      ? `Overzicht van ${nieuwsIndex} gepubliceerd(e) artikel(en).`
      : nieuwsVrijgave
        ? `Lege staat, redactioneel vrijgegeven in publicatiebesluit.json (${nieuwsKandidaten} kandidaten in data/inhoud/nieuws/, nul goedgekeurd). De pagina toont de redactienorm, geen berichten.`
        : `Geen enkel goedgekeurd artikel (${nieuwsKandidaten} kandidaten in data/inhoud/nieuws/) en geen vrijgave in publicatiebesluit.json.`,
  bestaand: false,
});

/* ----------------------------------------------------------- dubbele routes */
const gezien = new Map();
const dubbel = [];
for (const r of routes) {
  if (gezien.has(r.route)) dubbel.push({ route: r.route, soorten: [gezien.get(r.route), r.subsoort] });
  gezien.set(r.route, r.subsoort);
}
if (dubbel.length) {
  console.error('FATAAL — dezelfde route staat twee keer in het register:');
  console.error(JSON.stringify(dubbel.slice(0, 20), null, 2));
  process.exit(1);
}

/* ------------------------------------------------------------- wegschrijven */
const tel = (p) => routes.filter(p).length;
const samenvatting = {
  totaal_kandidaten: routes.length,
  index: tel((r) => r.staat === 'INDEX'),
  pending: tel((r) => r.staat === 'PENDING'),
  noindex: tel((r) => r.staat === 'NOINDEX'),
  nationaal: {
    totaal: tel((r) => r.soort === 'nationaal'),
    index: tel((r) => r.soort === 'nationaal' && r.staat === 'INDEX'),
    pending: tel((r) => r.soort === 'nationaal' && r.staat === 'PENDING'),
    noindex: tel((r) => r.soort === 'nationaal' && r.staat === 'NOINDEX'),
    bestaand: tel((r) => r.soort === 'nationaal' && r.bestaand),
    nieuw_index: tel((r) => r.soort === 'nationaal' && !r.bestaand && r.staat === 'INDEX'),
  },
  regio: {
    totaal: tel((r) => r.soort === 'regio'),
    index: tel((r) => r.soort === 'regio' && r.staat === 'INDEX'),
    pending: tel((r) => r.soort === 'regio' && r.staat === 'PENDING'),
    provincie_hubs_index: tel((r) => r.subsoort === 'provincie' && r.staat === 'INDEX'),
    gemeente_hubs_index: tel((r) => r.subsoort === 'gemeente' && r.staat === 'INDEX'),
    provincie_familie_index: tel((r) => r.subsoort === 'provincie-familie' && r.staat === 'INDEX'),
    gemeente_familie_index: tel((r) => r.subsoort === 'gemeente-familie' && r.staat === 'INDEX'),
    gemeente_familie_kandidaten: tel((r) => r.subsoort === 'gemeente-familie'),
    provincie_familie_kandidaten: tel((r) => r.subsoort === 'provincie-familie'),
    gemeente_hubs_bewijs_volledig_vastgehouden: bewijsVolledigMaarVastgehouden,
    familieroutes_besluit: FAMILIEROUTES.besluit,
    gemeente_familie_bewijs_toereikend: tel((r) => r.subsoort === 'gemeente-familie' && r.bewijs_toereikend),
    provincie_familie_bewijs_toereikend: tel((r) => r.subsoort === 'provincie-familie' && r.bewijs_toereikend),
  },
  bewijsdekking: {
    gemeenten_totaal: gemeenten.length,
    met_vestigingscijfer: gemeenten.filter((g) => typeof vestigingen[g.gemeentecode] === 'number').length,
    met_bedrijventerrein: gemeenten.filter((g) => (terreinen[g.gemeentecode] || []).length > 0).length,
    met_netbeheerder: gemeenten.filter((g) => netbeheer[g.gemeentecode]).length,
    met_eigen_project: gemeenten.filter((g) => (projecten[g.gemeentecode] || []).length > 0).length,
    zonder_bedrijventerrein: gemeenten.filter((g) => (terreinen[g.gemeentecode] || []).length === 0).map((g) => `${g.gemeentecode} ${g.naam}`),
  },
};

/* ===================================================== DE DATUM IN HET REGISTER

   WAT HIER FOUT WAS, EN WAAROM HET ERGER WERD BIJ 430 PAGINA'S.

   `_gegenereerd` stond op `new Date()`. genereer.mjs gaf die waarde aan elke
   pagina mee als `gewijzigd`, en die landt in `dateModified` in de JSON-LD en
   in `lastmod` in de sitemap. Wie de keten een dag later draaide zonder iets
   te veranderen, kreeg dus een hele site met een nieuwe wijzigingsdatum.

   Gemeten op 12 oktober 2026 was dat 18 bestanden; na deze release zou het
   430 zijn. De CI-reproduceerbaarheidspoort faalde daardoor op elke dag ná de
   commitdag, en de werkstroom loste dat op door ROUTES_DATUM te PINNEN. Dat
   is een pleister: de poort was groen omdat de klok was vastgezet, niet omdat
   de bouw reproduceerbaar was.

   Nu bepaalt de INHOUD de datum, op twee niveaus:

   · Per pagina doet lib/vingerafdruk.mjs dat. Alleen een pagina met een
     veranderde inhoudshash krijgt een nieuwe datum.
   · Hier, voor het register zelf: `_gegenereerd` schuift alleen op als de
     ROUTESET verandert. `_routeset` is een hash over elke route met haar
     staat. Blijft die gelijk, dan blijft de datum staan.

   Daarmee is het pinnen van ROUTES_DATUM niet meer nodig om de poort groen te
   krijgen. De variabele blijft werken voor wie een datum bewust wil zetten,
   maar de keten reproduceert nu zonder hem. */
const gesorteerd = routes.sort((a, b) => a.route.localeCompare(b.route));
const routesetHash = createHash('sha256')
  .update(gesorteerd.map((r) => `${r.route}\t${r.staat}`).join('\n'))
  .digest('hex')
  .slice(0, 16);

const routesPad = resolve(wortel, 'data', 'seo', 'routes.json');
const vorigeRoutes = existsSync(routesPad) ? JSON.parse(readFileSync(routesPad, 'utf8')) : null;
const routesetGelijk = vorigeRoutes?._routeset === routesetHash && !!vorigeRoutes?._gegenereerd;
const gegenereerdDatum = routesetGelijk
  ? vorigeRoutes._gegenereerd
  : process.env.ROUTES_DATUM || new Date().toISOString().slice(0, 10);

mkdirSync(resolve(wortel, 'data', 'seo'), { recursive: true });
writeFileSync(
  resolve(wortel, 'data', 'seo', 'routes.json'),
  JSON.stringify(
    {
      _toelichting:
        'Gegenereerd door scripts/seo/bouw-routes.mjs. Niet met de hand bijwerken. PENDING betekent: geen bestand, geen sitemapregel, geen canonical, geen interne link.',
      _gegenereerd: gegenereerdDatum,
      _routeset: routesetHash,
      _datum_regel:
        'Release 3.1: _gegenereerd is NIET de wandklok. Hij schuift alleen op als _routeset verandert, en dat is ' +
        'een hash over elke route met zijn staat. Dezelfde routeset geeft dus altijd hetzelfde bestand, ook over ' +
        'maanden heen. Zie de toelichting onderaan bouw-routes.mjs.',
      samenvatting,
      routes: gesorteerd,
    },
    null,
    2
  ) + '\n'
);

console.log(JSON.stringify(samenvatting, null, 2));
console.log(`routeset-hash : ${routesetHash}`);
console.log(`_gegenereerd  : ${gegenereerdDatum}${routesetGelijk ? ' (ongewijzigd behouden)' : ' (routeset is gewijzigd)'}`);
