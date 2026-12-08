/* ============================================================================
   §12 — DE INHOUDELIJKE KANT VAN DE GEMEENTEPAGINA'S
   ----------------------------------------------------------------------------
   §12 zegt het scherp: "337 technisch geldige pagina's zijn niet automatisch
   337 inhoudelijk sterke SEO-pagina's. Een technische publicatiepoort alleen
   is onvoldoende."

   `scripts/seo/gemeentepoort.mjs` is die technische poort. Gemeten op
   2026-12-05 geeft zij 337 van 337 PUBLICATIEKLAAR met nul fouten op dertien
   aspecten. Deze module meet wat daar NIET in zit.

   WAT HIER NIET STAAT, EN WAAROM DAT EEN ONTWERPREGEL IS.
   Vier van de negen inhoudelijke aspecten van §12 worden al gemeten, en zij
   staan hier niet een tweede keer onder een andere naam:

     bronrechten          gemeentepoort, aspect `licentiepoort`
     actualiteit          gemeentepoort, aspect `actualiteit`
     structured data      gemeentepoort, `structured_data` + `geografisch`
                          + `areaserved`
     semantische uniciteit (ONDERGRENS: twee eigen bewijsalinea's)
                          gemeentepoort, aspect `semantische_uniciteit`

   Een aspect op twee plekken meten levert twee waarheden die uit elkaar gaan
   lopen. Waar §12 om een MAAT vraagt waar gemeentepoort een ONDERGRENS zet —
   semantische uniciteit — staat hier de maat (`sjabloonaandeel`) en niet de
   ondergrens opnieuw.

   DE NEGEN ASPECTEN VAN §12, EN WAAR ZIJ WORDEN GEMETEN. Deze tabel is er
   zodat na te rekenen valt dat er geen aspect tussen de twee poorten door
   valt, en dat er ook geen aspect dubbel wordt beoordeeld:

     1 zelfstandige lokale informatiewaarde  hier · lokale_feiten
     2 unieke gegevens                       hier · onderscheidende_feiten
     3 bronrechten                           gemeentepoort · licentiepoort
     4 actualiteit                           gemeentepoort · actualiteit
     5 commerciële zoekintentie              hier · commerciele_kennisketen
     6 contextspecifieke conversie           hier · conversiecontext
     7 interne links                         gemeentepoort · interne_links
                                             (TELLING) plus hier ·
                                             profielgestuurde_links (KOPPELING)
     8 semantische uniciteit                 gemeentepoort ·
                                             semantische_uniciteit (ONDERGRENS)
                                             plus hier · sjabloonaandeel (MAAT)
     9 correcte structured data              gemeentepoort · structured_data,
                                             geografisch, areaserved

   Bij 7 en 8 staan er twee, en dat is geen dubbeling: §12 noemt bij beide een
   kwaliteit en gemeentepoort zet er een drempel. "Er staat één landelijke
   link" is iets anders dan "de links volgen het profiel van deze gemeente", en
   "twee eigen alinea's" is iets anders dan "hoeveel van de pagina is sjabloon".

   DE ZES ASPECTEN HIER METEN ELK IETS DAT ÉRGENS FOUT KAN GAAN.
   Een aspect zonder faalwijze is geen poort maar een vinkje. Per aspect staat
   bij `ASPECTEN` welke faalwijze hij vangt en wat er gemeten is.

   `null` is geen vierde uitslag maar een vierde WAARDE: NIET GEMETEN. Een
   gemeente zonder bedrijfstakprofiel kan op `profielgestuurde_links` niet
   worden beoordeeld, en dat is iets anders dan een pagina die de verkeerde
   links draagt. Het aantal staat apart in de uitvoer.

   DEZE POORT PUBLICEERT NIETS, en dat is dezelfde eis als bij gemeentepoort.
   Zij verzet geen route, raakt `publicatiebesluit.json` niet aan en schrijft
   geen sitemapregel. De enige schrijfactie in dit bestand is de uitvoer naar
   de terminal of naar het pad achter `--json <pad>`; wie dat pad op een
   bestand in `data/` richt, schrijft een MEETVERSLAG en geen besluit.
   Het besluit staat in `scripts/seo/gemeente-batches.mjs`, en die leest deze
   poort in plaats van hem na te bouwen.

   Draaien:
     node scripts/seo/gemeente-inhoud.mjs [--volledig] [--rangschik]
     node scripts/seo/gemeente-inhoud.mjs --json [pad]
   ============================================================================ */

import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { gemeenteroutes, zichtbareTekst, bewijsalineas } from './gemeentepoort.mjs';
import { stuurTakken, TAK_NAAR_SECTOR, COMMERCIELE_KENNISROUTES } from './lib/regio-inhoud.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '../..');

const lees = (p) => JSON.parse(readFileSync(resolve(WORTEL, p), 'utf8'));

/* De gradaties zijn cumulatief, en zij gebruiken met opzet ANDERE woorden dan
   de vier van gemeentepoort. Twee poorten met dezelfde gradatienamen en een
   andere betekenis is de snelste weg naar een verslag dat niemand meer kan
   lezen. */
export const GRADATIES = [
  'INHOUDELIJK_DUN',
  'INHOUDELIJK_DRAGEND',
  'COMMERCIEEL_DRAGEND',
  'GEBLOKKEERD',
];

/* ----------------------------------------------------------------- de maten */

/**
 * Hoeveel soorten registerfeiten een pagina minstens moet terugbrengen.
 *
 * Zeven soorten zijn beschikbaar (zie `registerfeiten`). Vier is de grens
 * omdat beneden vier het bewijs terugvalt op één bron plus de netbeheerder, en
 * precies dat is de samenstelling waarop `publicatiebesluit.json` een gemeente
 * VASTHOUDT: "vestigingen en bedrijfstakprofiel komen uit dezelfde CBS-tabel
 * en zijn dus twee doorsnedes van één bron". De grens is dus overgenomen uit
 * het bestaande besluit en niet op de huidige uitkomst gezet.
 */
export const MIN_FEITSOORTEN = 4;

/**
 * Het aandeel van de hoofdtekst dat uit sjabloonalinea's mag bestaan.
 *
 * 0,50 is een principiële grens en geen gefitte: boven de helft is de pagina
 * meer kopie dan eigen tekst. Gemeten op 2026-12-05 over de 337 pagina's ligt
 * het aandeel tussen 20,1% en 27,5% met mediaan 24,5%, dus niemand zit er nu
 * tegenaan. De faalwijze die deze maat vangt staat wél in de repository
 * beschreven: de kop van `genereer.mjs` documenteert een blok van negentig
 * gedeelde woorden dat poort 11 van PASS naar FAIL bracht. Zo'n blok tilt dit
 * aandeel mee, en dan wijst dit aspect de pagina's aan die het hardst raakt in
 * plaats van alleen een paar te melden.
 */
export const MAX_SJABLOONAANDEEL = 0.5;

/** Een alinea is sjabloon als zij op meer dan de helft van de zusters staat. */
export const SJABLOON_ZUSTERAANDEEL = 0.5;

/* De parameters van de conversieknop die zeggen WAT er wordt gevraagd. `van`,
   `gebied` en `intentie` staan er bewust niet bij: die dragen de NAAM van de
   gemeente en veranderen dus per pagina zonder iets over haar profiel te
   zeggen. §12 vraagt contextspecifieke conversie, en een naam is geen
   context. */
export const VRAAGPARAMETERS = ['p', 'type', 'product', 'rapportagetype'];

export const ASPECTEN = [
  {
    sleutel: 'lokale_feiten',
    laag: 'lokaal',
    blokkeert: true,
    wat: `minstens ${MIN_FEITSOORTEN} soorten registerfeiten van DEZE gemeente staan ook echt op de pagina`,
    vangt:
      'een pagina die een feit uit het bewijsregister niet rendert — het bewijs staat dan in '
      + 'routes.json en de vrijgavereden noemt het, maar de lezer ziet het niet',
  },
  {
    sleutel: 'onderscheidende_feiten',
    laag: 'lokaal',
    blokkeert: true,
    wat: 'minstens één gerenderd feit heeft een waarde die geen enkele andere gemeentepagina draagt',
    vangt:
      'het wegvallen van de terreinnamen. Gemeten: 335 van de 336 grootste-terreinnamen zijn '
      + 'uniek, en op 13 pagina\'s is die naam het ENIGE exclusieve feit. Verdwijnt hij, dan '
      + 'draagt die pagina alleen nog waarden die andere gemeenten ook hebben.',
  },
  {
    sleutel: 'sjabloonaandeel',
    laag: 'lokaal',
    blokkeert: false,
    wat: `ten hoogste ${Math.round(MAX_SJABLOONAANDEEL * 100)}% van de hoofdtekst staat op meer dan de helft van de zusterpagina's`,
    vangt:
      'een gedeeld blok dat aan alle 337 pagina\'s wordt toegevoegd. Blokkeert niet: dit is een '
      + 'MAAT en geen defect, en poort 11 van audit.mjs is de plek die er hard op staat.',
  },
  {
    sleutel: 'profielgestuurde_links',
    laag: 'lokaal',
    blokkeert: true,
    wat: 'de sector- en toepassingslinks volgen het bedrijfstakprofiel van DEZE gemeente',
    vangt:
      'het losraken van de keten profiel -> sector -> toepassing. gemeentepoort meet of er '
      + 'ÉÉN landelijke link staat; dat is een telling. Dit meet de KOPPELING: zonder het '
      + 'profiel van deze gemeente horen er andere links te staan.',
  },
  {
    sleutel: 'commerciele_kennisketen',
    laag: 'commercieel',
    blokkeert: true,
    wat: 'de vaktaal die de pagina zelf gebruikt, is verbonden met de kennispagina die haar bezit',
    vangt:
      'een pagina die "gecontracteerd vermogen" en "aansluitwaarde" in haar eigen tekst '
      + 'gebruikt en naar geen van beide kennispagina\'s verwijst. Gemeten op 82560059: '
      + '326 van 337 pagina\'s gebruikten die termen, 0 van 337 linkten ernaar.',
  },
  {
    sleutel: 'conversiecontext',
    laag: 'commercieel',
    blokkeert: false,
    wat: 'de conversieknop draagt minstens één vraagparameter die niet op alle gemeentepagina\'s gelijk is',
    vangt:
      'een conversieroute die het profiel van de gemeente niet meeneemt. Gemeten op '
      + '2026-12-05: p=gebiedsadvies, type=gebied, product=zon en '
      + 'rapportagetype=gebiedsrapportage staan op 337 van 337 pagina\'s gelijk, terwijl de '
      + 'pagina zelf per gemeente een andere bedrijfstak en een andere toepassing adviseert. '
      + 'Blokkeert NIET: de waarden komen uit classificeer.mjs en conversie.mjs, en dat is '
      + 'een toestand van de conversielaag en geen defect van deze pagina.',
  },
];

/* ------------------------------------------------------------ registerfeiten */

const nf = new Intl.NumberFormat('nl-NL');
const getal = (n) => nf.format(n);
const komma = (n, d = 2) => nf.format(Number(Number(n).toFixed(d)));

/**
 * De feiten die een gemeentepagina uit de bewijsregisters hoort te dragen, per
 * soort, met de waarde en de vorm waarin zij op de pagina staat.
 *
 * DE ZOEKVORM IS DE PUBLICATIEREGEL EN NIET DE RUWE WAARDE, en dat is waar de
 * eerste versie van deze poort fout zat. Zij zocht `netbeheerder_naam` op elke
 * pagina en gaf 7 pagina's rood. Dat bleek geen defect: `regio-inhoud.mjs`
 * MAG op een VERDEELD-gemeente geen enkele netbeheerder als DE netbeheerder
 * noemen, en noemt daar de korte labels met hun aandeel. Gemeten: alle 7 zijn
 * VERDEELD (Hoogeveen, Wijdemeren, Almelo, Oldenzaal en drie andere). De
 * poort toetst nu de regel en niet een naam.
 */
export function registerfeiten(record, registers) {
  const c = record.gemeentecode;
  const terreinen = registers.terreinen[c] || [];
  const profiel = registers.bedrijfstakken[c] || null;
  const nb = registers.netbeheerders[c] || null;
  const projecten = registers.projecten[c] || [];
  const sterk = profiel
    ? profiel.takken.filter((t) => t.lq_publiceerbaar).sort((a, b) => b.lq - a.lq)[0] || null
    : null;
  const nettoHa = terreinen.length
    ? Math.round(terreinen.reduce((a, t) => a + (t.ha_netto ?? 0), 0))
    : null;
  const grootste = (terreinen.find((t) => t.naam) || {}).naam ?? null;

  const uit = [];
  const zet = (soort, waarde, zoek) => {
    if (waarde === null || waarde === undefined) return;
    uit.push({ soort, waarde: String(waarde), zoek });
  };

  zet('vestigingen', registers.vestigingen[c] ?? null,
    typeof registers.vestigingen[c] === 'number' ? [`${getal(registers.vestigingen[c])} vestigingen`] : null);
  zet('terreinen_aantal', terreinen.length || null,
    terreinen.length ? [`${getal(terreinen.length)} bedrijventerrein`] : null);
  zet('netto_ha', nettoHa, nettoHa === null ? null : [`${getal(nettoHa)} hectare netto`]);
  zet('grootste_terrein', grootste, grootste ? [grootste] : null);
  /* De netbeheerder: bij EENDUIDIG en OVERWEGEND de volledige naam, bij
     VERDEELD de labels uit de verdeling. Dat is letterlijk de regel uit de
     kop van regio-inhoud.mjs. */
  if (nb) {
    const zoek = nb.zekerheid === 'VERDEELD'
      ? nb.verdeling.map((x) => x.label)
      : [nb.netbeheerder_naam];
    zet('netbeheerder', nb.zekerheid === 'VERDEELD' ? nb.verdeling.map((x) => x.label).join(' + ') : nb.netbeheerder_naam, zoek);
  }
  if (sterk) {
    zet('sterkste_tak', sterk.naam, [sterk.naam]);
    zet('sterkste_lq', komma(sterk.lq), [komma(sterk.lq)]);
  }
  if (projecten.length) {
    zet('eigen_project', projecten.map((p) => p.slug).join(' + '), projecten.map((p) => p.titel).filter(Boolean));
  }
  return uit;
}

/**
 * De sleutel waaronder een feitwaarde over alle gemeenten wordt geteld.
 *
 * DIT IS ÉÉN FUNCTIE OMDAT HET TWEE KEER FOUT IS GEGAAN OP DEZELFDE REGEL.
 * De telling en de opzoeking stonden als twee losse template-literals in dit
 * bestand, en in beide was het scheidingsteken tussen soort en waarde een
 * ONZICHTBARE NULBYTE geworden in plaats van een spatie. `file` noemde dit
 * bestand daardoor `data` in plaats van tekst en `grep -n exclusief` gaf nul
 * treffers op een regel die er wél stond.
 *
 * Binnen de module viel dat niet op: telling en opzoeking gebruikten dezelfde
 * kapotte sleutel en waren dus met elkaar in overeenstemming. De poort gaf
 * 337 van 337 GOED. Alleen de TOETS, die de telling zelf opbouwt met een
 * echte spatie, vond nul exclusieve feiten — en dat was het enige signaal.
 *
 * Twee template-literals die hetzelfde moeten zijn, zijn dus één functie
 * waard. Het scheidingsteken is nu `::`, want een soortnaam met een spatie
 * zou bij een spatie als scheidingsteken op een andere soort kunnen vallen.
 */
export function waardesleutel(feit) {
  return `${feit.soort}::${feit.waarde}`;
}

/** Alle registers in één keer, zodat elke pagina ze deelt. */
export function registersLezen() {
  return {
    vestigingen: lees('data/bewijs/vestigingen.json').per_gemeente,
    terreinen: lees('data/bewijs/bedrijventerreinen.json').per_gemeente,
    bedrijfstakken: lees('data/bewijs/bedrijfstakken.json').per_gemeente,
    netbeheerders: lees('data/bewijs/netbeheerders.json').per_gemeente,
    projecten: lees('data/bewijs/projecten-geo.json').per_gemeente,
  };
}

/* ------------------------------------------------------------- de hoofdtekst */

/**
 * De alinea's, opsommingsregels en koppen van de hoofdtekst.
 *
 * Breder dan `bewijsalineas()` uit gemeentepoort: die houdt alleen alinea's
 * MET een cijfer over, want zij meet bewijs. Hier gaat het om het AANDEEL
 * sjabloontekst, en dan hoort een sjabloonalinea zonder cijfer er juist bij —
 * dat zijn precies de alinea's die op elke zuster gelijk staan.
 */
export function hoofdtekstdelen(html) {
  const romp = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<head[\s\S]*?<\/head>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ');
  const uit = [];
  for (const m of romp.matchAll(/<(p|li|h2|h3)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const t = m[2]
      .replace(/<[^>]+>/g, ' ')
      .replace(/&[a-z]+;|&#\d+;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (t) uit.push(t);
  }
  return uit;
}

/* ------------------------------------------------------- commerciële vaktaal

   De termen komen uit de GSC-meting van 29 november 2026 (92 dagen,
   2026-08-28 t/m 2026-11-27) en niet uit een trefwoordenlijst: het zijn de
   zoekopdrachten waarop de site vertoningen kreeg en nul klikken, omdat er
   geen pagina op stond. Die pagina's bestaan nu wel, en dit aspect meet of de
   gemeentepagina ze ook aanwijst.

   HET MEET IN BEIDE RICHTINGEN, zoals `areaserved` in gemeentepoort. Gebruikt
   de pagina de term, dan hoort de link er te staan. Gebruikt zij hem NIET, dan
   vraagt dit aspect geen link — een link eisen voor een term die de pagina
   nergens gebruikt, zou van een poort een verlanglijst maken. */
export const VAKTERMEN = Object.freeze({
  'kennis/transportvermogen-versus-aansluitwaarde': [
    /gecontracteerd(?:e|en)?\s+(?:transport)?vermogen/i,
    /aansluitwaarde/i,
    /aansluitcapaciteit/i,
  ],
  'kennis/netaansluiting-aanvragen': [
    /aansluiting\s+(?:laten\s+)?verzwaren/i,
    /zwaardere\s+aansluiting/i,
    /aansluiting\s+aanvra/i,
  ],
});

/** De interne routes waarnaar deze pagina linkt. */
export function internLinks(html) {
  return new Set(
    [...html.matchAll(/href="(\/[^"#?]*)/g)].map((m) => m[1].replace(/^\//, '')).filter(Boolean),
  );
}

/**
 * De vraagparameters van de conversieknoppen op deze pagina.
 *
 * HET ANKER MOET ERAF VÓÓR HET PARSEN, en dat is hier gemeten en niet bedacht.
 * De eerste versie gaf `new URLSearchParams()` de hele string na het
 * vraagteken, inclusief `#aanvraag`. De hero-CTA van een gemeentepagina is
 * `/energieadvies?van=…&p=gebiedsadvies#aanvraag`, en de laatste parameter
 * slikt dan het fragment op: `p` werd `gebiedsadvies#aanvraag`.
 *
 * Daarmee vond deze poort TWEE verschillende waarden voor `p` over de 337
 * pagina's en gaf `conversiecontext` 337 van 337 GOED — terwijl die twee
 * waarden dezelfde propositie zijn en het verschil alleen een anker is. Een
 * poort die haar eigen leesfout als variatie rapporteert, keurt precies het
 * gebrek goed dat zij moet vinden.
 */
export function vraagparameters(html) {
  const uit = [];
  for (const m of html.matchAll(/href="\/(?:aanvraag|energieadvies)\?([^"]*)"/g)) {
    const q = new URLSearchParams(m[1].replace(/&amp;/g, '&').split('#')[0]);
    const rij = {};
    for (const k of VRAAGPARAMETERS) rij[k] = q.get(k);
    uit.push(rij);
  }
  return uit;
}

/* -------------------------------------------------------- de zes metingen */

/**
 * Meet één gemeentepagina op de zes inhoudelijke aspecten.
 *
 * `alineaTelling` en `vraagwaarden` worden door `meetAlles` één keer over ALLE
 * pagina's opgebouwd. Dat moet, want zowel het sjabloonaandeel als de
 * onderscheidendheid van een waarde en de constantheid van een vraagparameter
 * zijn per definitie niet binnen één pagina te beantwoorden. Een poort die ze
 * per pagina zou proberen te bepalen, meet iets anders dan zij beweert.
 */
export function meetPagina({
  route, record, html, registers, alineaTelling, zusteraantal, waardeTelling, vraagwaarden,
}) {
  const a = Object.create(null);
  for (const asp of ASPECTEN) a[asp.sleutel] = null;

  const tekst = zichtbareTekst(html);
  const feiten = registerfeiten(record, registers);
  const links = internLinks(html);

  /* 1 · Lokale feiten: staat het register ook echt op de pagina? */
  const gerenderd = feiten.filter((f) => (f.zoek || []).length && f.zoek.every((z) => tekst.includes(z)));
  const ontbrekend = feiten.filter((f) => !gerenderd.includes(f)).map((f) => f.soort);
  a.lokale_feiten = gerenderd.length >= MIN_FEITSOORTEN;

  /* 2 · Onderscheidende feiten: een waarde die geen zuster draagt. */
  const exclusief = gerenderd.filter((f) => (waardeTelling.get(waardesleutel(f)) || 0) === 1);
  a.onderscheidende_feiten = exclusief.length >= 1;

  /* 3 · Sjabloonaandeel over de hoofdtekst. */
  const delen = hoofdtekstdelen(html);
  const woorden = delen.reduce((s, d) => s + d.split(' ').length, 0);
  const sjabloonwoorden = delen
    .filter((d) => (alineaTelling.get(d) || 0) > zusteraantal * SJABLOON_ZUSTERAANDEEL)
    .reduce((s, d) => s + d.split(' ').length, 0);
  const aandeel = woorden ? sjabloonwoorden / woorden : null;
  a.sjabloonaandeel = aandeel === null ? null : aandeel <= MAX_SJABLOONAANDEEL;

  /* 4 · Profielgestuurde links: de keten profiel -> sector -> toepassing.

     De verwachting wordt hier uit HET PROFIEL van deze gemeente berekend met
     dezelfde functie die de generator gebruikt (`stuurTakken`), en niet uit de
     links op de pagina. Anders zou dit aspect zijn eigen invoer controleren. */
  const takken = stuurTakken(registers.bedrijfstakken[record.gemeentecode]);
  if (!takken.length) {
    /* Geen enkele bedrijfstak met een publiceerbaar locatiequotient die een
       sectorpagina heeft: er is dan niets om de links op te sturen. NIET
       GEMETEN, en geen fout. */
    a.profielgestuurde_links = null;
  } else {
    const verwacht = new Set();
    for (const t of takken.slice(0, 2)) {
      for (const s of TAK_NAAR_SECTOR[t.sbi].sectoren) verwacht.add(s);
      if (TAK_NAAR_SECTOR[t.sbi].toepassing) verwacht.add(TAK_NAAR_SECTOR[t.sbi].toepassing);
    }
    a.profielgestuurde_links = [...verwacht].every((r) => links.has(r));
  }

  /* 5 · De commerciële kennisketen, in beide richtingen. */
  const vaktaalgaten = [];
  let vaktaalgemeten = false;
  for (const [kennisroute, patronen] of Object.entries(VAKTERMEN)) {
    const gebruikt = patronen.some((p) => p.test(tekst));
    if (!gebruikt) continue;
    vaktaalgemeten = true;
    if (!links.has(kennisroute)) vaktaalgaten.push(kennisroute);
  }
  a.commerciele_kennisketen = vaktaalgemeten ? vaktaalgaten.length === 0 : null;

  /* 6 · Conversiecontext: draagt een vraagparameter iets dat per gemeente
     verschilt? `vraagwaarden` is per parameter het aantal VERSCHILLENDE
     waarden over alle gemeentepagina's. */
  const prm = vraagparameters(html);
  if (!prm.length) {
    a.conversiecontext = null;
  } else {
    const varieert = VRAAGPARAMETERS.filter(
      (k) => prm.some((r) => r[k] !== null) && (vraagwaarden.get(k)?.size || 0) > 1,
    );
    a.conversiecontext = varieert.length >= 1;
  }

  const fout = ASPECTEN.filter((asp) => asp.blokkeert && a[asp.sleutel] === false).map((asp) => asp.sleutel);
  const ongemeten = ASPECTEN.filter((asp) => a[asp.sleutel] === null).map((asp) => asp.sleutel);
  const lokaalGoed = ASPECTEN.filter((asp) => asp.laag === 'lokaal').every((asp) => a[asp.sleutel] !== false);
  const commercieelGoed = ASPECTEN.filter((asp) => asp.laag === 'commercieel').every((asp) => a[asp.sleutel] === true);

  let gradatie;
  if (fout.length) gradatie = 'GEBLOKKEERD';
  else if (lokaalGoed && commercieelGoed) gradatie = 'COMMERCIEEL_DRAGEND';
  else if (lokaalGoed) gradatie = 'INHOUDELIJK_DRAGEND';
  else gradatie = 'INHOUDELIJK_DUN';

  /* DE ONDERSCHEIDINGSGRAAD IS EEN RANGORDE EN GEEN CIJFER MET EEN EENHEID.
     Hij bestaat om de publicatiebatches te ordenen: welke pagina draagt de
     meeste eigen informatie. De drie termen zijn de drie dingen die een lezer
     op zo'n pagina kan vinden en op geen andere: een exclusieve waarde weegt
     het zwaarst, een gerenderd registerfeit telt mee, en sjabloontekst gaat er
     af. Hij is NIET vergelijkbaar met de score in routes.json; die weegt
     bronnen, deze weegt wat er op de pagina staat. */
  const graad = aandeel === null
    ? null
    : Number((exclusief.length * 2 + gerenderd.length - aandeel * 10).toFixed(3));

  return {
    route,
    naam: record.naam,
    gradatie,
    aspecten: a,
    fout,
    ongemeten,
    onderscheidingsgraad: graad,
    feiten_gerenderd: gerenderd.length,
    feiten_exclusief: exclusief.length,
    feiten_ontbrekend: ontbrekend,
    exclusieve_soorten: exclusief.map((f) => f.soort),
    sjabloonaandeel: aandeel === null ? null : Number(aandeel.toFixed(4)),
    hoofdtekstwoorden: woorden,
    vaktaalgaten,
  };
}

/* -------------------------------------------------------------------- ronde */

export function meetAlles({ alleen = null } = {}) {
  const alle = gemeenteroutes();
  const routes = alle.filter((r) => !alleen || alleen.includes(r.route));
  const registers = registersLezen();

  /* Eerst de drie site-brede tellingen. Zij gaan over ALLE gepubliceerde
     gemeentepagina's en niet over de deelverzameling achter `--alleen`:
     anders zou een alinea unieker lijken zodra je minder pagina's meet, en
     dan verandert de uitslag met het argument in plaats van met de site. */
  const alineaTelling = new Map();
  const waardeTelling = new Map();
  const vraagwaarden = new Map(VRAAGPARAMETERS.map((k) => [k, new Set()]));
  const htmls = new Map();
  const ontbrekendeBestanden = [];

  for (const r of alle) {
    const pad = resolve(WORTEL, r.bestand);
    if (!existsSync(pad)) {
      ontbrekendeBestanden.push(r.route);
      continue;
    }
    const html = readFileSync(pad, 'utf8');
    htmls.set(r.route, html);
    for (const d of hoofdtekstdelen(html)) alineaTelling.set(d, (alineaTelling.get(d) || 0) + 1);
    for (const f of registerfeiten(r, registers)) {
      const k = waardesleutel(f);
      waardeTelling.set(k, (waardeTelling.get(k) || 0) + 1);
    }
    for (const rij of vraagparameters(html)) {
      for (const k of VRAAGPARAMETERS) if (rij[k] !== null) vraagwaarden.get(k).add(rij[k]);
    }
  }
  const zusteraantal = htmls.size;

  const uitslagen = [];
  for (const r of routes) {
    const html = htmls.get(r.route);
    if (html === undefined) {
      uitslagen.push({
        route: r.route, naam: r.naam, gradatie: 'GEBLOKKEERD', aspecten: {},
        fout: ['bestand_ontbreekt'], ongemeten: [], onderscheidingsgraad: null,
        feiten_gerenderd: 0, feiten_exclusief: 0, feiten_ontbrekend: [], exclusieve_soorten: [],
        sjabloonaandeel: null, hoofdtekstwoorden: 0, vaktaalgaten: [],
      });
      continue;
    }
    uitslagen.push(meetPagina({
      route: r.route, record: r, html, registers,
      alineaTelling, zusteraantal, waardeTelling, vraagwaarden,
    }));
  }

  const perGradatie = Object.create(null);
  for (const g of GRADATIES) perGradatie[g] = 0;
  for (const u of uitslagen) perGradatie[u.gradatie] += 1;

  const perAspect = Object.create(null);
  for (const asp of ASPECTEN) perAspect[asp.sleutel] = { goed: 0, fout: 0, niet_gemeten: 0 };
  for (const u of uitslagen) {
    for (const asp of ASPECTEN) {
      const w = u.aspecten[asp.sleutel];
      if (w === true) perAspect[asp.sleutel].goed += 1;
      else if (w === false) perAspect[asp.sleutel].fout += 1;
      else perAspect[asp.sleutel].niet_gemeten += 1;
    }
  }

  const aandelen = uitslagen.map((u) => u.sjabloonaandeel).filter((x) => x !== null).sort((a, b) => a - b);
  const graden = uitslagen.map((u) => u.onderscheidingsgraad).filter((x) => x !== null).sort((a, b) => a - b);

  return {
    aantal: uitslagen.length,
    zusteraantal,
    ontbrekende_bestanden: ontbrekendeBestanden,
    per_gradatie: perGradatie,
    per_aspect: perAspect,
    vraagparameterwaarden: Object.fromEntries(
      VRAAGPARAMETERS.map((k) => [k, [...(vraagwaarden.get(k) || [])]]),
    ),
    sjabloonaandeel: aandelen.length
      ? {
        min: aandelen[0],
        mediaan: aandelen[Math.floor(aandelen.length / 2)],
        max: aandelen[aandelen.length - 1],
        drempel: MAX_SJABLOONAANDEEL,
      }
      : null,
    onderscheidingsgraad: graden.length
      ? { min: graden[0], mediaan: graden[Math.floor(graden.length / 2)], max: graden[graden.length - 1] }
      : null,
    uitslagen,
  };
}

/* --------------------------------------------------------------------- CLI */

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const r = meetAlles();

  if (argv.includes('--json')) {
    const pad = argv[argv.indexOf('--json') + 1];
    const tekst = `${JSON.stringify(r, null, 2)}\n`;
    if (pad && !pad.startsWith('--')) {
      writeFileSync(resolve(WORTEL, pad), tekst);
      console.log(`meetverslag geschreven naar ${pad} — dit is GEEN publicatiebesluit`);
    } else {
      process.stdout.write(tekst);
    }
  } else {
    console.log(`§12 · ${r.aantal} gemeentepagina's inhoudelijk gemeten (${r.zusteraantal} zusters in de tellingen)`);
    console.log();
    console.log('GRADATIE');
    for (const g of GRADATIES) console.log(`  ${String(r.per_gradatie[g]).padStart(4)}  ${g}`);
    console.log();
    console.log('ASPECT                        goed  fout  niet gemeten');
    for (const asp of ASPECTEN) {
      const p = r.per_aspect[asp.sleutel];
      const merk = p.fout > 0 ? (asp.blokkeert ? '  <-- FOUT' : '  <-- onder de maat') : '';
      console.log(`  ${asp.sleutel.padEnd(25)} ${String(p.goed).padStart(5)} ${String(p.fout).padStart(5)} ${String(p.niet_gemeten).padStart(13)}${merk}`);
    }
    if (r.sjabloonaandeel) {
      const s = r.sjabloonaandeel;
      console.log(`\nSJABLOONAANDEEL  min ${(s.min * 100).toFixed(1)}%  mediaan ${(s.mediaan * 100).toFixed(1)}%  max ${(s.max * 100).toFixed(1)}%  (drempel ${s.drempel * 100}%)`);
    }
    console.log('\nVRAAGPARAMETERS VAN DE CONVERSIEKNOP (verschillende waarden over alle gemeentepagina\'s)');
    for (const [k, v] of Object.entries(r.vraagparameterwaarden)) {
      console.log(`  ${k.padEnd(16)} ${String(v.length).padStart(3)}  ${v.slice(0, 5).join(', ') || '(niet aanwezig)'}`);
    }
    if (r.onderscheidingsgraad) {
      const o = r.onderscheidingsgraad;
      console.log(`\nONDERSCHEIDINGSGRAAD  min ${o.min}  mediaan ${o.mediaan}  max ${o.max}`);
    }
    if (argv.includes('--rangschik')) {
      const op = r.uitslagen.filter((u) => u.onderscheidingsgraad !== null)
        .slice().sort((a, b) => a.onderscheidingsgraad - b.onderscheidingsgraad);
      console.log('\nDE TWINTIG DUNSTE PAGINA\'S (laagste onderscheidingsgraad)');
      for (const u of op.slice(0, 20)) {
        console.log(`  ${String(u.onderscheidingsgraad).padStart(7)}  ${u.route.padEnd(42)} exclusief ${u.feiten_exclusief} (${u.exclusieve_soorten.join(', ')})`);
      }
      console.log('\nDE VIJF DIKSTE');
      for (const u of op.slice(-5)) {
        console.log(`  ${String(u.onderscheidingsgraad).padStart(7)}  ${u.route.padEnd(42)} exclusief ${u.feiten_exclusief} (${u.exclusieve_soorten.join(', ')})`);
      }
    }
    const slecht = r.uitslagen.filter((u) => u.gradatie === 'GEBLOKKEERD');
    if (slecht.length) {
      console.log(`\nGEBLOKKEERD (${slecht.length}):`);
      for (const u of (argv.includes('--volledig') ? slecht : slecht.slice(0, 25))) {
        console.log(`  ${u.route.padEnd(44)} ${u.fout.join(', ')}${u.feiten_ontbrekend.length ? ` | niet gerenderd: ${u.feiten_ontbrekend.join(', ')}` : ''}`);
      }
      if (!argv.includes('--volledig') && slecht.length > 25) {
        console.log(`  ... en nog ${slecht.length - 25}; --volledig laat ze alle zien`);
      }
    }
  }

  /* Deze poort blokkeert op een GEBLOKKEERDE pagina en op een ontbrekend
     bestand. Zij blokkeert NIET op een pagina die wel inhoudelijk draagt maar
     commercieel nog niet: dat onderscheid is de hele reden dat er drie
     gradaties naast GEBLOKKEERD staan. */
  if (r.per_gradatie.GEBLOKKEERD > 0 || r.ontbrekende_bestanden.length) process.exitCode = 1;
}
