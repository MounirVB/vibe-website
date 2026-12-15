/* ============================================================================
   ONTWERPBASELINE — WAT EEN VISUELE RONDE NIET MAG AANRAKEN
   ----------------------------------------------------------------------------
   Een designronde verandert markup, volgorde en presentatie. Zij mag NIET
   veranderen wat een zoekmachine of een bezoeker aan inhoud krijgt. Dit
   script legt dat vast en vergelijkt het:

     node scripts/seo/ontwerp-baseline.mjs --meet <boom> --uit <bestand.json>
     node scripts/seo/ontwerp-baseline.mjs --vergelijk <basis.json> <kandidaat.json>

   <boom> is een uitgecheckte productieboom (bijvoorbeeld een `git worktree`
   van origin/main). De baseline is reproduceerbaar: dezelfde commit geeft
   hetzelfde bestand.

   PER INDEXEERBARE URL (in een sitemap, robots zonder noindex):
     status (het bestand bestaat), canonical, robots, title, description,
     de headingstructuur (niveau + tekst), elke zichtbare tekstregel van
     <main>, de interne links, de JSON-LD (zonder datumvelden), sitemap +
     lastmod, en de conversie-ingangen (data-conversie, data-kiezer,
     formulieren, links naar /contact en /aanvraag).

   DE VERGELIJKING IS ASYMMETRISCH. Toevoegen mag (een samenvatting, een
   kerncijferblok); verliezen niet. Concreet faalt zij wanneer, per URL:
     - de URL niet meer bestaat of uit de sitemap verdween
     - canonical, robots, title of description anders is
     - een bestaande heading ontbreekt, van niveau wisselt of van volgorde
     - een bestaande tekstregel niet meer in de zichtbare tekst staat
     - een bestaande interne link ontbreekt
     - een JSON-LD-blok anders is (datumvelden buiten beschouwing)
     - een conversie-ingang ontbreekt
   Een verschoven lastmod wordt GETELD en gemeld, niet afgekeurd: de opdracht
   is hem te voorkomen, en het aantal laat zien of dat lukte.
   ============================================================================ */
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';

const UITGESLOTEN = new Set(['.git', '.github', 'api', 'beheer', 'data', 'docs', 'intelligence', 'node_modules', 'scripts', 'uitvoer']);
const HOST = 'https://www.vibeenergy.nl';

const sha = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16);
const ontsnap = (s) => s
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;|&#x27;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
const plat = (s) => ontsnap(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

function* htmlBestanden(dir, wortel = dir) {
  for (const naam of readdirSync(dir)) {
    if (dir === wortel && UITGESLOTEN.has(naam)) continue;
    if (naam.startsWith('.')) continue;
    const pad = join(dir, naam);
    const st = statSync(pad);
    if (st.isDirectory()) yield* htmlBestanden(pad, wortel);
    else if (naam.endsWith('.html')) yield pad;
  }
}

function routeVan(rel) {
  let r = '/' + rel.replace(/\\/g, '/').replace(/\.html$/, '');
  if (r === '/index') r = '/';
  r = r.replace(/\/index$/, '/');
  return r;
}

function sitemaps(boom) {
  const kaart = new Map();
  for (const naam of readdirSync(boom).filter((n) => /^sitemap.*\.xml$/.test(n))) {
    const xml = readFileSync(join(boom, naam), 'utf8');
    for (const m of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
      const loc = (m[1].match(/<loc>([^<]+)<\/loc>/) || [])[1];
      const lastmod = (m[1].match(/<lastmod>([^<]+)<\/lastmod>/) || [])[1] || null;
      if (loc) kaart.set(loc.replace(HOST, '') || '/', { sitemap: naam, lastmod });
    }
  }
  return kaart;
}

const meta = (html, naam) => {
  const re = new RegExp(`<meta[^>]+name=["']${naam}["'][^>]*>`, 'i');
  const tag = (html.match(re) || [])[0];
  return tag ? ontsnap((tag.match(/content=["']([^"']*)["']/i) || [])[1] || '') : null;
};

/* De zichtbare tekst van <main>, als lijst regels. Een regel is de tekst van
   één blokelement; dat maakt de vergelijking ongevoelig voor nieuwe wrappers
   en volgordewissels van secties, en gevoelig voor elk verloren woord. */
const BLOK = /<\/?(p|li|h[1-6]|td|th|dt|dd|summary|figcaption|blockquote|caption|div|section|article|header|footer|nav|ul|ol|dl|table|tr|details|aside|form|label|button|br)\b[^>]*>/gi;
function regels(mainHtml) {
  const schoon = mainHtml
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|svg|noscript|template)\b[\s\S]*?<\/\1>/gi, ' ');
  return schoon.split(BLOK).map(plat).filter((t) => t && t.length > 1)
    .filter((t, i, a) => !/^(p|li|h[1-6]|td|th|dt|dd|summary|figcaption|blockquote|caption|div|section|article|header|footer|nav|ul|ol|dl|table|tr|details|aside|form|label|button|br)$/i.test(t));
}

function jsonld(html) {
  const blokken = [];
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const zonderDatum = JSON.stringify(JSON.parse(m[1]), (k, v) => (/^date(Modified|Published)$|^lastReviewed$/.test(k) ? undefined : v));
      blokken.push(zonderDatum);
    } catch { blokken.push('ONGELDIG:' + sha(m[1])); }
  }
  return blokken.sort();
}

function meet(boom) {
  const kaart = sitemaps(boom);
  const uit = {};
  for (const pad of htmlBestanden(boom)) {
    const rel = relative(boom, pad);
    const route = routeVan(rel);
    const html = readFileSync(pad, 'utf8');
    const robots = meta(html, 'robots');
    const sm = kaart.get(route) || null;
    if (!sm && (!robots || /noindex/i.test(robots))) continue;
    if (robots && /noindex/i.test(robots) && !sm) continue;
    /* De probleemkiezer is sitebrede conversie-UI tussen vaste markers; hij
       mag verhuizen. Hij telt als conversie-ingang (data-kiezer), niet als
       inhoud waarvan de volgorde vastligt. */
    const main = (html.match(/<main\b[\s\S]*<\/main>/i) || [html])[0]
      .replace(/<!-- probleemkiezer:begin -->[\s\S]*?<!-- probleemkiezer:eind -->/, ' ');
    const koppen = [...main.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].map((m) => `h${m[1]} ${plat(m[2])}`);
    const links = [...new Set([...html.matchAll(/<a\b[^>]*href=["']([^"'#]+)[^"']*["']/gi)]
      .map((m) => m[1]).filter((h) => h.startsWith('/') || h.startsWith(HOST) || !/^[a-z]+:/i.test(h))
      .map((h) => h.replace(HOST, '')))].sort();
    const conversie = [
      ...[...html.matchAll(/data-conversie=["']([^"']*)["']/g)].map((m) => 'data-conversie=' + m[1]),
      ...(/data-kiezer/.test(html) ? ['data-kiezer'] : []),
      ...[...html.matchAll(/<form\b[^>]*(?:id|action)=["']([^"']*)["']/g)].map((m) => 'form=' + m[1]),
      ...[...html.matchAll(/href=["'](\/?(?:contact|aanvraag)[^"']*)["']/g)].map((m) => 'cta=' + m[1].split('?')[0]),
    ];
    uit[route] = {
      bestand: rel,
      sitemap: sm?.sitemap || null,
      lastmod: sm?.lastmod || null,
      canonical: ((html.match(/<link[^>]+rel=["']canonical["'][^>]*>/i) || [''])[0].match(/href=["']([^"']*)["']/) || [])[1] || null,
      robots,
      title: plat((html.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || ''),
      description: meta(html, 'description'),
      koppen,
      regels: regels(main),
      links,
      jsonld: jsonld(html),
      conversie: [...new Set(conversie)].sort(),
      bytes: Buffer.byteLength(html),
    };
  }
  return uit;
}

function vergelijk(basis, kand) {
  const fouten = [];
  const tel = { urls: 0, lastmodVerschoven: 0, toegevoegdeRegels: 0, bytesVoor: 0, bytesNa: 0 };
  const fout = (route, soort, detail) => fouten.push({ route, soort, detail });
  for (const [route, b] of Object.entries(basis)) {
    tel.urls += 1;
    const k = kand[route];
    if (!k) { fout(route, 'url-weg', b.bestand); continue; }
    tel.bytesVoor += b.bytes; tel.bytesNa += k.bytes;
    if (b.sitemap && k.sitemap !== b.sitemap) fout(route, 'sitemap', `${b.sitemap} -> ${k.sitemap}`);
    if (b.lastmod !== k.lastmod) tel.lastmodVerschoven += 1;
    for (const veld of ['canonical', 'robots', 'title', 'description']) {
      if (b[veld] !== k[veld]) fout(route, veld, `${b[veld]} -> ${k[veld]}`);
    }
    /* headings: elke oude heading moet er nog zijn, op hetzelfde niveau en in
       dezelfde onderlinge volgorde. Nieuwe koppen ertussen zijn toegestaan. */
    let j = 0;
    for (const kop of b.koppen) {
      while (j < k.koppen.length && k.koppen[j] !== kop) j += 1;
      if (j >= k.koppen.length) { fout(route, 'heading', kop); j = 0; } else j += 1;
    }
    const tekst = ' ' + k.regels.join(' ') + ' ';
    for (const r of b.regels) if (!tekst.includes(r)) fout(route, 'tekst', r.slice(0, 160));
    tel.toegevoegdeRegels += Math.max(0, k.regels.length - b.regels.length);
    const kl = new Set(k.links);
    for (const l of b.links) if (!kl.has(l)) fout(route, 'link', l);
    if (JSON.stringify(b.jsonld) !== JSON.stringify(k.jsonld)) fout(route, 'jsonld', `${b.jsonld.length} -> ${k.jsonld.length} blokken`);
    const kc = new Set(k.conversie);
    for (const c of b.conversie) if (!kc.has(c)) fout(route, 'conversie', c);
  }
  for (const route of Object.keys(kand)) if (!basis[route]) fout(route, 'url-nieuw', kand[route].bestand);
  return { tel, fouten };
}

const args = process.argv.slice(2);
if (args[0] === '--meet') {
  const boom = args[1];
  const uitIdx = args.indexOf('--uit');
  const uit = meet(boom);
  writeFileSync(args[uitIdx + 1], JSON.stringify(uit));
  console.log(`ontwerpbaseline: ${Object.keys(uit).length} indexeerbare URL's gemeten in ${boom}`);
} else if (args[0] === '--vergelijk') {
  const [b, k] = [args[1], args[2]].map((p) => JSON.parse(readFileSync(p, 'utf8')));
  const { tel, fouten } = vergelijk(b, k);
  const perSoort = {};
  for (const f of fouten) perSoort[f.soort] = (perSoort[f.soort] || 0) + 1;
  console.log(JSON.stringify({ ...tel, bytesDelta: `${(((tel.bytesNa - tel.bytesVoor) / tel.bytesVoor) * 100).toFixed(1)}%`, fouten: fouten.length, perSoort }, null, 1));
  const toon = args.includes('--alles') ? fouten : fouten.slice(0, 40);
  for (const f of toon) console.log(`  ${f.soort.padEnd(10)} ${f.route}  ${f.detail}`);
  process.exitCode = fouten.length ? 1 : 0;
} else {
  console.error('gebruik: --meet <boom> --uit <json> | --vergelijk <basis.json> <kandidaat.json> [--alles]');
  process.exitCode = 2;
}

export { meet, vergelijk, regels };
