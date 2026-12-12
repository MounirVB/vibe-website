/* ============================================================
   OPS — het publicatiecontract als poort
   ------------------------------------------------------------
     node intelligence/ops/publicatiecontract.mjs

   Deze poort leest ALLEEN bestanden. Hij heeft geen database nodig en
   doet geen netwerkverzoek, want hij toetst precies dat wat er in de
   repository komt te staan — en dat is wat een reviewer van een
   publicatie-PR moet kunnen vertrouwen zonder de hele keten te
   draaien.

   WAT HIJ TEGENHOUDT, EN WAAROM JUIST DAT
   De gevaarlijke publicatie-PR is niet een lelijke pagina; die ziet
   een reviewer. De gevaarlijke PR is er een die er NORMAAL uitziet en
   een regel sloopt die niemand per commit nakijkt:

     · een nieuwsartikel op INDEX zonder verantwoorde goedkeuring
     · een artikel dat zijn eigen commerciële intentie claimt in
       plaats van die te lenen
     · een tweede route met dezelfde slug
     · een regionale PENDING-route die stil op INDEX is gezet
     · een sitemap die niet meer met het routeregister klopt
     · een met de hand bijgewerkte sitemap of HTML
     · een PR die een deel van de LIVE site onzichtbaar maakt

   De laatste drie zijn de reden dat deze poort bestaat náást
   audit.mjs: audit.mjs toetst de GEGENEREERDE uitkomst, en deze poort
   toetst of de uitkomst nog uit het register volgt — en of het register
   niet stilletjes kleiner is geworden dan de stand waar de PR op
   begon.
   ============================================================ */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = resolve(HIER, "..", "..");

const lees = (...p) => JSON.parse(readFileSync(resolve(WORTEL, ...p), "utf8"));

let geslaagd = 0;
const bevindingen = [];
const overgeslagen = [];
function toets(naam, ok, meting = "") {
  if (ok) {
    geslaagd += 1;
    console.log(`  PASS  ${naam}${meting ? ` — ${meting}` : ""}`);
  } else {
    bevindingen.push(`${naam}${meting ? ` — ${meting}` : ""}`);
    console.log(`  FAIL  ${naam}${meting ? ` — ${meting}` : ""}`);
  }
}

/* EEN DERDE UITKOMST, OMDAT TWEE ER EEN TE WEINIG ZIJN.

   Stap 7 heeft een basisreferentie nodig die er niet altijd is: een
   shallow clone, een losse checkout of een vijandige kopie zonder `.git`
   leveren hem niet. Die stap als PASS afdoen zou de enige poort die een
   massaverwijdering kan zien stil groen maken — precies de fout die deze
   poort elders tegenhoudt. Een niet-gemeten stap heet daarom
   OVERGESLAGEN, krijgt zijn eigen regel met de reden, en staat ook in het
   EINDOORDEEL, zodat niemand een halve meting voor een hele aanziet. */
function overslaan(naam, reden) {
  overgeslagen.push(`${naam} — ${reden}`);
  console.log(`  OVERGESLAGEN  ${naam} — ${reden}`);
}

console.log("");
console.log("PUBLICATIECONTRACT");
console.log("");

/* ---------------- het routeregister ---------------- */
const registerPad = resolve(WORTEL, "data", "seo", "routes.json");
if (!existsSync(registerPad)) {
  console.error("  FATAAL  data/seo/routes.json ontbreekt; draai eerst scripts/seo/bouw-routes.mjs");
  process.exit(1);
}
const register = lees("data", "seo", "routes.json");
const routes = register.routes ?? [];
const index = routes.filter((r) => r.staat === "INDEX");
const nieuwsRoutes = routes.filter((r) => r.subsoort === "nieuws");
const hub = routes.find((r) => r.route === "nieuws");

/* ---------------- de nieuwsbestanden, één keer gelezen ----------------

   Stap 1 en stap 2 stelden allebei een vraag over dezelfde bestanden en
   lazen er maar één van. Stap 1 keek alleen in het REGISTER (is deze
   INDEX-route als GOEDGEKEURD geboekt?) en stap 2 alleen in het BESTAND
   (draagt dit goedgekeurde bestand een goedkeurder?). Samen dekten ze de
   regel, maar alleen zolang register en bestand hetzelfde zeggen — en
   data/seo/routes.json is gegenereerd, dus een PR kan hem met de hand
   anders maken dan het bestand waaruit hij hoort te volgen. Een nieuwsroute
   die in het register op INDEX en GOEDGEKEURD staat terwijl het bestand
   CONCEPT is, kwam door beide stappen heen.

   De bestanden worden daarom hier één keer gelezen en vanaf nu door beide
   stappen gebruikt. De twee toetsen blijven gescheiden en in dezelfde orde,
   zodat de CI-uitvoer leesbaar blijft. */
const nieuwsBestandenMap = resolve(WORTEL, "data", "inhoud", "nieuws");
const nieuwsBestandnamen = existsSync(nieuwsBestandenMap)
  ? readdirSync(nieuwsBestandenMap)
      .filter((b) => b.endsWith(".json"))
      .sort()
  : [];
/** route -> { bestand, inhoud } voor elk leesbaar bestand in data/inhoud/nieuws/. */
const nieuwsPerRoute = new Map();
const nieuwsBestanden = [];
for (const b of nieuwsBestandnamen) {
  const j = JSON.parse(readFileSync(join(nieuwsBestandenMap, b), "utf8"));
  nieuwsBestanden.push({ bestand: b, inhoud: j });
  const route = String(j.route ?? "").replace(/^\/+/, "");
  if (!nieuwsPerRoute.has(route)) nieuwsPerRoute.set(route, { bestand: b, inhoud: j });
}

/* ============================================================================
   DE VRIJGAVE KOMT UIT TWEE BESTANDEN, EN DAT IS EEN VEILIGHEIDSKEUZE
   ----------------------------------------------------------------------------
   Tot 11 december 2026 stond elke vrijgave in data/seo/publicatiebesluit.json
   en moest een mens die regel schrijven. Gemeten gevolg op PR #100: de poort
   faalde met "50 zonder verantwoording" en er was een handmatige stap nodig om
   goedgekeurde pagina's live te krijgen. De definitieve directiebesluiten van
   9 december 2026 verbieden juist die structurele handeling.

   HET BESTAND MACHINESCHRIJFBAAR MAKEN WAS DE VERKEERDE OPLOSSING.
   publicatiebesluit.json draagt ook `vastgehouden`, `ingetrokken` en met de
   hand geschreven redenen; op TOEGESTAAN_GEGENEREERD zetten geeft de keten
   daar allemaal schrijfrecht, en dat is een echte veiligheidseigenschap
   inleveren voor een ander probleem. Daarom twee bestanden:

     publicatiebesluit.json   mensenwerk. Draagt `_autovrijgave` met `aan` en
                              `versie`: ÉÉN menselijk besluit met een versie.
     vrijgave-keten.json      machineschrijfbaar, door
                              scripts/seo/vrijgeven-terreinen.mjs
                              --synchroniseer.

   DE KETENREGELS TELLEN ALLEEN ALS HET BELEID DAT TOESTAAT. Staat
   `_autovrijgave.aan` niet op true, dan worden zij genegeerd en valt elke route
   die alleen daar staat terug op "zonder verantwoording". Zo blijft het een
   menselijk besluit of de keten mag publiceren, zonder dat een mens per pagina
   iets doet.

   Dit is dezelfde vorm die toets 1 hierboven al handhaaft voor nieuws: "een
   mens met naam, OF het beleid met zijn versie".
   ========================================================================== */
function leesVrijgave({ wortel = WORTEL } = {}) {
  const besluitPad = resolve(wortel, "data", "seo", "publicatiebesluit.json");
  const besluit = existsSync(besluitPad) ? JSON.parse(readFileSync(besluitPad, "utf8")) : {};
  const ketenPad = resolve(wortel, "data", "seo", "vrijgave-keten.json");
  const keten = existsSync(ketenPad) ? JSON.parse(readFileSync(ketenPad, "utf8")) : null;

  const beleid = besluit._autovrijgave || null;
  const aan = beleid?.aan === true && String(beleid?.versie || "").trim() !== "";
  const ketenVrij = aan ? (keten?.vrijgegeven ?? {}) : {};
  const ketenIngetrokken = aan ? (keten?.ingetrokken ?? {}) : {};

  let ketenWaarom = null;
  if (keten && !aan) {
    ketenWaarom = "vrijgave-keten.json bestaat maar `_autovrijgave` staat niet aan in "
      + "publicatiebesluit.json, dus die regels tellen niet";
  }

  return {
    besluit,
    /* De mensenregels gaan VOOROP: zou een route in beide staan, dan is de
       menselijke verantwoording de geldende. */
    vrijgegeven: { ...ketenVrij, ...(besluit.vrijgegeven ?? {}) },
    ingetrokken: { ...ketenIngetrokken, ...(besluit.ingetrokken ?? {}) },
    mensAantal: Object.keys(besluit.vrijgegeven ?? {}).length,
    ketenAantal: Object.keys(ketenVrij).length,
    ketenAan: aan,
    ketenWaarom,
  };
}

const ISO_DATUM = /^\d{4}-\d{2}-\d{2}$/;

/* De twee risicoklassen die een beleidsgoedkeuring mag dragen. 'hoog' staat
   er niet bij en dat is de hele regel; de klassen komen uit de check op
   intel.inhoud_versies.risico_klasse ('laag', 'midden', 'hoog'). */
const RISICO_ZONDER_MENS = new Set(["laag", "midden"]);

/* ============================================================
   DE GOEDKEURINGSCATEGORIE
   ------------------------------------------------------------
   Geeft de reden terug waarom de goedkeuring in dit bestand NIET
   verantwoord is; null betekent verantwoord.

   WAAROM DIT NIET MEER 'EEN NIET-LEGE NAAM' IS.
   Deze poort toetste `goedgekeurd_door`, en dat was juist zolang er één
   goedkeuringsvorm bestond. Er zijn er nu twee, en de tweede kan geen
   naam dragen:

     A een MENS     goedkeuring_soort 'mens' (of afwezig, voor de
                    bestanden van vóór deze regel) MET een niet-lege
                    `goedgekeurd_door`
     B het BELEID   goedkeuring_soort 'beleid' MET een niet-lege
                    `goedkeurend_beleid` (de beleidsversie), ZONDER naam,
                    en met een `risico_klasse` die niet 'hoog' is

   Bij B is het lege naamveld het ANTWOORD en niet een gebrek:
   intelligence/db/migraties/0052 legt uit dat een nepgebruiker die
   'systeem' heet elke latere lezing van "was hier een mens bij"
   onbetrouwbaar maakt — voor álle rijen, ook de echte. De oude toets zou
   B dus weigeren op precies de eigenschap die hem eerlijk maakt.

   WAT NIET WIJKT. Een leeg of ontbrekend goedkeuringsveld blijft een
   FOUT en geen waarschuwing; een onbekende `goedkeuring_soort` ook; en
   beleid plus hoog risico is een harde fout. Dat laatste staat in de
   database op twee niveaus dicht (publicatiebeleid_hoog_risico_nooit_-
   automatisch en inhoud_versies_beleid_nooit_hoog_risico), maar een
   JSON-bestand in deze repository kan met de hand zijn geschreven en
   komt dus nooit langs die constraints — daarom staat de regel hier ook.

   DEZELFDE REGEL STAAT EEN TWEEDE KEER IN scripts/seo/bouw-routes.mjs
   (weigerNieuws), EN DAT IS OPZET. Dit is de poort náást de generator:
   zou hij de functie van de generator importeren, dan kon hij per
   definitie geen fout in die functie meer zien en zag een reviewer één
   oordeel voor twee. Wat de twee kopieën in de pas houdt is
   intelligence/test/integratie/publicatiecontract-goedkeuring.test.ts:
   die draait BEIDE scripts echt als kindproces, op dezelfde zeven
   gevallen.
   ============================================================ */
function onverantwoordeGoedkeuring(j) {
  const soort = String(j.goedkeuring_soort ?? "mens").trim().toLowerCase() || "mens";
  const naam = String(j.goedgekeurd_door ?? "").trim();

  if (soort !== "mens" && soort !== "beleid") {
    return `goedkeuring_soort '${soort}' is geen van 'mens' of 'beleid'`;
  }
  if (!ISO_DATUM.test(String(j.goedgekeurd_op ?? ""))) {
    return "GOEDGEKEURD zonder geldige goedgekeurd_op";
  }

  if (soort === "mens") {
    if (!naam) return "GOEDGEKEURD door een mens zonder goedgekeurd_door";
    return null;
  }

  /* Vanaf hier: goedkeuring_soort 'beleid'. */
  if (!String(j.goedkeurend_beleid ?? "").trim()) {
    return "GOEDGEKEURD door beleid zonder goedkeurend_beleid";
  }
  /* De database eist dat `goedgekeurd_door` bij 'beleid' NULL is
     (inhoud_versies_goedkeuring_herkomst). Een bestand dat beide draagt
     claimt twee herkomsten en één ervan is onwaar. */
  if (naam) return `GOEDGEKEURD door beleid maar met '${naam}' in goedgekeurd_door`;
  const risico = String(j.risico_klasse ?? "").trim().toLowerCase();
  if (risico === "hoog") return "GOEDGEKEURD door beleid met risico_klasse 'hoog'";
  if (!RISICO_ZONDER_MENS.has(risico)) {
    return `GOEDGEKEURD door beleid met risico_klasse '${risico || "ontbreekt"}'`;
  }
  return null;
}

/* ---------------- 1. goedkeuring ---------------- */
{
  const zonderGoedkeuring = [];
  for (const r of nieuwsRoutes.filter((x) => x.staat === "INDEX")) {
    if (r.redactionele_staat !== "GOEDGEKEURD") {
      zonderGoedkeuring.push(`${r.route}=${r.redactionele_staat ?? "onbekend"}`);
      continue;
    }
    /* En nu het bestand waaruit die boeking hoort te volgen. */
    const b = nieuwsPerRoute.get(String(r.route).replace(/^\/+/, ""));
    if (b === undefined) {
      zonderGoedkeuring.push(`${r.route}: geen inhoudsbestand in data/inhoud/nieuws/`);
      continue;
    }
    if (String(b.inhoud.redactionele_staat ?? "") !== "GOEDGEKEURD") {
      zonderGoedkeuring.push(
        `${r.route}: register zegt GOEDGEKEURD, ${b.bestand} zegt ${b.inhoud.redactionele_staat ?? "niets"}`,
      );
      continue;
    }
    const reden = onverantwoordeGoedkeuring(b.inhoud);
    if (reden !== null) zonderGoedkeuring.push(`${r.route}: ${reden}`);
  }
  toets(
    "geen nieuwsartikel op INDEX zonder verantwoorde goedkeuring (een mens met naam, of het beleid met zijn versie)",
    zonderGoedkeuring.length === 0,
    zonderGoedkeuring.length
      ? zonderGoedkeuring.slice(0, 3).join(" | ")
      : `${nieuwsRoutes.length} nieuwsroute(s), ${nieuwsRoutes.filter((r) => r.staat === "INDEX").length} op INDEX`,
  );
}

/* ---------------- 2. de inhoudsbestanden zelf ---------------- */
{
  const fouten = [];
  const slugs = new Map();

  const DRAGEND = new Set(["WETGEVING", "TOEZICHTHOUDER", "NETBEHEERDER", "STATISTIEK"]);

  for (const { bestand: b, inhoud: j } of nieuwsBestanden) {
    const route = String(j.route ?? "");
    const staat = String(j.redactionele_staat ?? "");

    if (slugs.has(route)) fouten.push(`${b}: route '${route}' bestaat ook in ${slugs.get(route)}`);
    slugs.set(route, b);

    if (staat !== "GOEDGEKEURD") continue; // alleen goedgekeurde moeten de rest halen

    const goedkeuring = onverantwoordeGoedkeuring(j);
    if (goedkeuring !== null) fouten.push(`${b}: ${goedkeuring}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(j.gepubliceerd ?? ""))) {
      fouten.push(`${b}: geen geldige publicatiedatum`);
    }
    if (!j.onderwerp_eigenaar || !String(j.onderwerp_eigenaar).trim()) {
      fouten.push(`${b}: geen onderwerp_eigenaar; het artikel zou zijn eigen intentie claimen`);
    }
    const bronnen = Array.isArray(j.bronnen) ? j.bronnen : [];
    if (!bronnen.some((x) => DRAGEND.has(String(x?.soort ?? "").toUpperCase()))) {
      fouten.push(`${b}: geen dragende bron (${[...DRAGEND].join("/")})`);
    }
    for (const c of Array.isArray(j.claims) ? j.claims : []) {
      if (!c?.bron_url || !c?.bron_datum) fouten.push(`${b}: een claim zonder bron_url of bron_datum`);
    }
  }

  toets(
    "elk goedgekeurd nieuwsbestand draagt een verantwoorde goedkeuring, datum, eigenaar en een dragende bron",
    fouten.length === 0,
    fouten.length
      ? fouten.slice(0, 3).join(" | ")
      : `${nieuwsBestanden.length} bestand(en) in data/inhoud/nieuws/`,
  );
}

/* ---------------- 3. slugbotsing over het hele register ---------------- */
{
  const gezien = new Map();
  const dubbel = [];
  for (const r of routes) {
    if (gezien.has(r.route)) dubbel.push(r.route);
    gezien.set(r.route, true);
  }
  toets(
    "geen dubbele route in het register",
    dubbel.length === 0,
    dubbel.length ? dubbel.slice(0, 5).join(", ") : `${routes.length} routes`,
  );
}

/* ---------------- 4. regionale PENDING blijft PENDING ---------------- */
{
  /* De getallen uit de vastgestelde basislijn. Een PR die hier
     verandering in brengt moet dat expliciet verantwoorden; stil
     promoveren van regioroutes is precies wat deze poort moet
     tegenhouden.

     HET VASTE GETAL IS VERVANGEN — EN DAT IS EEN VERSCHERPING.

     De basislijn stond op 4587 en viel om op de promotie van Release 3.1.
     Dat was zijn werk. Maar een VAST getal heeft twee gebreken:

     1. Het bijstellen is het enige wat nodig is om hem te passeren. Wie het
        cijfer bijwerkt zet de draad door en merkt de volgende keer niets.
     2. Het verbiedt een gefaseerde uitrol. Elke fase verandert het aantal,
        dus elke fase zou het getal moeten bijwerken — en dan toetst het
        niets meer.

     De vervanging leunt niet op een getal maar op het BESLUITBESTAND: het
     aantal regionale INDEX-routes moet exact gelijk zijn aan wat er is
     verantwoord. Dat is zelfonderhoudend, het laat elke fase door, en het
     blijft precies die ene fout tegenhouden waarvoor de draad er hing: een
     route die op INDEX komt zonder door publicatiebesluit.json te gaan.

     Het aantal staat nog steeds in de meting, zodat een reviewer in de
     CI-uitvoer ziet hoeveel pagina's een PR publiceert. */
  const regioPending = routes.filter((r) => r.soort === "regio" && r.staat === "PENDING").length;
  const regioIndex = routes.filter((r) => r.soort === "regio" && r.staat === "INDEX").length;

  /* De toets die niet op een getal leunt. */
  const { besluit, vrijgegeven: vrijgegevenAlles, ketenAantal, ketenWaarom } = leesVrijgave();
  const projGeoPad = resolve(WORTEL, "data", "bewijs", "projecten-geo.json");
  const projGeo = existsSync(projGeoPad) ? JSON.parse(readFileSync(projGeoPad, "utf8")).per_gemeente : {};
  const gemeentenPad = resolve(WORTEL, "data", "geo", "gemeenten.json");
  const gemeenten = existsSync(gemeentenPad) ? JSON.parse(readFileSync(gemeentenPad, "utf8")).gemeenten : [];
  const provHeeftWerk = new Set(
    gemeenten.filter((g) => (projGeo[g.gemeentecode] || []).length).map((g) => g.provinciecode),
  );

  const onverantwoord = [];
  for (const r of routes.filter((x) => x.soort === "regio" && x.staat === "INDEX")) {
    if (r.subsoort === "wortel") continue;
    if (r.subsoort === "gemeente") {
      const heeftProject = (projGeo[r.gemeentecode] || []).length > 0;
      if (!heeftProject && !vrijgegevenAlles[r.route]) onverantwoord.push(r.route);
    } else if (r.subsoort === "provincie") {
      /* Een provinciehub mag op eigen werk of als ouder van een
         vrijgegeven gemeente; beide zijn verantwoord. */
      const kinderen = routes.some(
        (x) => x.subsoort === "gemeente" && x.provinciecode === r.provinciecode && x.staat === "INDEX",
      );
      if (!provHeeftWerk.has(r.provinciecode) && !kinderen) onverantwoord.push(r.route);
    } else if (!vrijgegevenAlles[r.route]) {
      onverantwoord.push(r.route);
    }
  }
  const vrijgegevenAantal = Object.keys(vrijgegevenAlles).length;
  toets(
    "geen regionale route op INDEX zonder verantwoording (eigen project of een regel in publicatiebesluit.json)",
    onverantwoord.length === 0,
    onverantwoord.length
      ? `${onverantwoord.length} zonder verantwoording: ${onverantwoord.slice(0, 5).join(", ")}`
      : `${regioIndex} op INDEX · ${regioPending} PENDING · ${vrijgegevenAantal} regel(s) vrijgave`
        + ` (${vrijgegevenAantal - ketenAantal} door een mens, ${ketenAantal} door de keten)`
        + (ketenWaarom ? ` — LET OP: ${ketenWaarom}` : ""),
  );

  /* Andersom óók: een regel in het besluit die niet tot een INDEX-route
     heeft geleid, betekent dat de vrijgave stil is mislukt — bijvoorbeeld
     omdat de route niet meer bestaat na een gemeentelijke herindeling.
     Dan staat er een belofte in het besluit die de site niet nakomt. */
  const register = new Map(routes.map((r) => [r.route, r]));
  const nietGeland = Object.keys(vrijgegevenAlles).filter((r) => register.get(r)?.staat !== "INDEX");
  toets(
    "elke regel in publicatiebesluit.json heeft ook echt een pagina opgeleverd",
    nietGeland.length === 0,
    nietGeland.length
      ? `${nietGeland.length} vrijgegeven zonder INDEX-route: ${nietGeland.slice(0, 5).join(", ")}`
      : `${vrijgegevenAantal} vrijgegeven route(s), allemaal op INDEX`,
  );
}

/* ---------------- 5. sitemappariteit ---------------- */
{
  /* Sinds Release 3.1 is sitemap.xml een sitemapINDEX: de URL's staan in
     deelbestanden en in de index staan alleen verwijzingen. Deze poort las
     alleen de index en zag dus 2 regels tegenover 430 routes — terecht
     rood. Hij loopt de index nu af. */
  const sitemapPad = resolve(WORTEL, "sitemap.xml");
  const xml = existsSync(sitemapPad) ? readFileSync(sitemapPad, "utf8") : "";
  const haalLocs = (s) => [...s.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  let locs = [];
  if (/<sitemapindex\b/.test(xml)) {
    for (const d of haalLocs(xml)) {
      const naam = d.replace(/^https?:\/\/[^/]+\//, "");
      const p = resolve(WORTEL, naam);
      if (!existsSync(p)) continue;
      locs.push(...haalLocs(readFileSync(p, "utf8")));
    }
  } else {
    locs = haalLocs(xml);
  }
  const uitRegister = new Set(
    index.map((r) => (r.route === "" ? "https://www.vibeenergy.nl/" : `https://www.vibeenergy.nl/${r.route}`)),
  );
  const inSitemap = new Set(locs);
  const alleenSitemap = [...inSitemap].filter((u) => !uitRegister.has(u));
  const alleenRegister = [...uitRegister].filter((u) => !inSitemap.has(u));

  toets(
    "de sitemap bevat exact de INDEX-routes uit het register",
    alleenSitemap.length === 0 && alleenRegister.length === 0,
    `${locs.length} sitemapregels tegenover ${index.length} INDEX-routes; ` +
      `alleen in sitemap ${alleenSitemap.length}, alleen in register ${alleenRegister.length}`,
  );

  const apex = locs.filter((u) => u.startsWith("https://vibeenergy.nl"));
  toets(
    "geen enkele sitemapregel staat op de apexhost (die geeft 301)",
    apex.length === 0,
    apex.length ? apex.slice(0, 3).join(", ") : "alle regels op www",
  );
}

/* ---------------- 6. de hub ---------------- */
{
  const artikelenOpIndex = nieuwsRoutes.filter((r) => r.staat === "INDEX").length;
  const hubIndex = hub?.staat === "INDEX";

  /* Release 3.3: de hub mag ook LEEG op INDEX staan, maar dan uitsluitend met
     een expliciete sleutel 'nieuws' in publicatiebesluit.json. De toets blijft
     dus in beide richtingen strikt — hij erkent alleen een tweede, even
     expliciete grond. Zie data/seo/nieuws-architectuur.json,
     _correctie_op_dit_contract_3.

     Let op de haakjes: `hubIndex === artikelenOpIndex > 0` leest door
     operatorprioriteit als `hubIndex === (artikelenOpIndex > 0)`. Dat was al zo
     en is hier expliciet gemaakt, zodat de toevoeging niet stil van betekenis
     verandert. */
  const besluitPad6 = resolve(WORTEL, "data", "seo", "publicatiebesluit.json");
  const besluit6 = existsSync(besluitPad6) ? JSON.parse(readFileSync(besluitPad6, "utf8")) : { vrijgegeven: {} };
  const legeHubVrijgegeven = Boolean(besluit6.vrijgegeven?.nieuws);
  const hubMag = artikelenOpIndex > 0 || legeHubVrijgegeven;
  toets(
    "de nieuwshub staat alleen op INDEX met een gepubliceerd artikel of een vrijgave in publicatiebesluit.json",
    hubIndex === hubMag,
    `hub ${hub?.staat ?? "niet in register"}, ${artikelenOpIndex} artikel(en) op INDEX, lege-hubvrijgave ${legeHubVrijgegeven ? "ja" : "nee"}`,
  );

  /* De zichtbare navigatie zit in vibe/chrome.js en kan het register
     niet lezen. Staat de hub op INDEX zonder die link, dan is het
     kanaal alleen voor crawlers bereikbaar. */
  if (hubIndex) {
    const chrome = resolve(WORTEL, "vibe", "chrome.js");
    const heeftLink = existsSync(chrome) && /\/nieuws/.test(readFileSync(chrome, "utf8"));
    toets(
      "vibe/chrome.js draagt de /nieuws-link nu de hub op INDEX staat",
      heeftLink,
      heeftLink ? "link aanwezig" : "de zichtbare navigatie mist het kanaal",
    );
  }
}

/* ---------------- 7. de depublicatiegrendel ---------------- */
{
  /* EEN GROENE KETEN DIE 314 LIVE PAGINA'S WEGGOOIT.

     Dit is de enige stap die naar de VORIGE stand kijkt in plaats van naar
     de huidige, en hij bestaat omdat alle andere poorten per definitie
     blind zijn voor krimp: ze toetsen of wat er staat klopt, niet of er nog
     staat wat er stond. Gemeten op een wegwerpkopie van edc10d2:

       · basislijn            430 INDEX-routes, 430 sitemapregels,
                              326 sleutels in publicatiebesluit.json
       · `vrijgeven-r31.mjs --fase 1`  → vrijgegeven 326 → 18
         (dat commando staat LETTERLIJK AANBEVOLEN in scripts/seo/bouw.mjs)
       · `bouw.mjs --offline` → exit 0; INDEX 430 → 116, sitemap 430 → 116,
                              314 HTML-bestanden VERWIJDERD
       · audit.mjs            exit 0, alle 16 poorten groen
       · publicatiecontract   exit 0, PASS
       · publiek-artefact     exit 1 — maar alleen tot de commit; na
                              `git add -A && git commit` is ook die groen
       · reproduceerbaarheid  groen: `git status` is leeg na een ketenrun,
                              want de generator maakt exact deze krimp

     Netto stond er NUL rem op het depubliceren van de halve site.

     Dat dit géén bedacht scenario is, staat in scripts/seo/bouw.mjs:49: de
     keten schreef het publicatiebesluit eerst zelf, en `--fase 1` zette toen
     18 gemeenten in het besluit waarna de eerstvolgende ketenrun er weer 326
     in zette. Dat is dezelfde knop, de andere kant op. Hoe vaak de krimpkant
     echt is voorgekomen staat nergens vastgelegd en is dus ONGEMETEN.

     WAAROM DE BASIS NIET `HEAD` IS — GEMETEN, WANT HET VOELT ALS DE
     LOGISCHE KEUZE.

     Vergelijken met `git show HEAD:data/seo/routes.json` is een NO-OP. De
     gegenereerde uitvoer staat gecommit en poort.yml ("De generator moet
     REPRODUCEERBAAR zijn") eist dat `git status` na een volledige ketenrun
     leeg is. HEAD en de werkboom zijn dus altijd byte-identiek: op edc10d2
     geven `git show HEAD:data/seo/routes.json` en het bestand zelf beide
     sha256 91fce18113388e1656be8c6cdf3022d17fd5f4827f679d809fb4cc9aa29dee44.
     Een grendel op HEAD meldt dus eeuwig "verdwenen: 0", ook in exact de
     PR die 314 pagina's weggooit. Gemeten op een simulatie met 14
     gedepubliceerde gemeenten die net als een echte PR gecommit was:
     met de basis op origin/main meldt deze stap FAIL met "verdwenen 14",
     met de basis op HEAD meldt hij PASS met "verdwenen 0".

     De basis is daarom de BASIS VAN DE WIJZIGING: waar deze tak van main
     afsplitste. Volgorde van bronnen:

       1. git, want dat is de enige basis die de PR zelf niet kan kiezen:
          SEO_BASIS_SHA (poort.yml kan daar
          `github.event.pull_request.base.sha` in zetten), anders diezelfde
          sha uit GITHUB_EVENT_PATH, anders origin/$GITHUB_BASE_REF, anders
          origin/main — en daarna `git merge-base` voor de echte afsplitsing,
          zodat een tak die achterloopt niet alles wat main erbij kreeg als
          "verdwenen" ziet.
       2. SEO_BASIS_INDEX, een pad naar een JSON met de basisroutes. Die
          val-terug bestaat voor omgevingen ZONDER git: een vijandig
          scenario kopieert `.git` niet (git geeft daar exit 128) en kan de
          krimp anders niet simuleren. Git gaat voor, zodat deze variabele
          een poort nooit kan verzachten waar git wél werkt.

     Is er geen basis, dan is de uitkomst OVERGESLAGEN met de reden erbij —
     nooit stil PASS.

     GEEN DREMPEL, GEEN MARGE. Niet "meer dan X procent krimp": één
     weggegooide indexeerbare URL zonder verantwoording is al het defect.
     Een percentage is precies het soort knop dat later wordt bijgedraaid om
     een rode poort groen te krijgen.

     DE ONTSNAPPINGSKLEP. Een pagina intrekken moet kunnen. Dat gaat net als
     vrijgeven: een sleutel per route in publicatiebesluit.json, maar in de
     sectie `ingetrokken`, met als waarde de REDEN. Een verdwenen route met
     een niet-lege reden is verantwoord; elke andere maakt deze poort rood.
     De sectie mag ontbreken en wordt dan als leeg gelezen, zodat het
     besluitbestand niet hoeft te veranderen om de grendel te plaatsen.

     Een URL die van naam verandert valt hier ook onder, en dat is juist:
     de oude URL staat geïndexeerd en verdwijnt. De verantwoording is dan
     een regel in `ingetrokken` die naar de brugstub verwijst, zoals de 16
     bestaande NOINDEX-doorverwijsstubs dat doen. */
  const NAAM = "geen gepubliceerde URL verdwijnt zonder een regel in publicatiebesluit.json `ingetrokken`";

  /* Ook `ingetrokken` komt uit beide bestanden; de keten neemt haar eigen
     vrijgaven terug in haar eigen bestand. Zie leesVrijgave(). */
  const { ingetrokken } = leesVrijgave();

  /* maxBuffer MOET omhoog. data/seo/routes.json is 2.356.065 bytes (2,25
     MiB) en de standaard maxBuffer van execFileSync is 1 MiB, dus
     `git show <sha>:data/seo/routes.json` sneuvelt daar met ENOBUFS — niet
     als faalmelding maar als crash, en dan zegt deze stap niets meer. */
  const git = (...args) =>
    execFileSync("git", ["-C", WORTEL, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 64 * 1024 * 1024,
    });

  /* Twee vormen zijn aanleverbaar: een heel routes.json (dan filtert hij
     zelf op INDEX) of een platte lijst routes. De eerste komt uit git, de
     tweede is handig voor een toets die alleen de set wil zetten. */
  function indexUit(ruw) {
    if (Array.isArray(ruw)) {
      if (ruw.every((x) => typeof x === "string")) return new Set(ruw);
      return new Set(ruw.filter((x) => (x?.staat ?? "INDEX") === "INDEX").map((x) => String(x?.route ?? "")));
    }
    if (ruw && Array.isArray(ruw.routes)) {
      return new Set(ruw.routes.filter((r) => r.staat === "INDEX").map((r) => r.route));
    }
    return null;
  }

  function basisIndexSet() {
    const geprobeerd = [];

    let topNiveau = null;
    try {
      topNiveau = git("rev-parse", "--show-toplevel").trim();
    } catch {
      topNiveau = null;
    }
    /* Een kopie die TOEVALLIG in een andere repository ligt mag niet de
       basis van die repository lenen; dan zou de grendel een vreemde stand
       vergelijken en onzin melden. */
    if (topNiveau !== WORTEL) {
      geprobeerd.push(topNiveau ? `git wijst naar ${topNiveau}, niet naar deze boom` : "geen git-repository");
    } else {
      const kandidaten = [];
      if (process.env.SEO_BASIS_SHA) kandidaten.push([process.env.SEO_BASIS_SHA, "SEO_BASIS_SHA"]);
      const evPad = process.env.GITHUB_EVENT_PATH;
      if (evPad && existsSync(evPad)) {
        try {
          const sha = JSON.parse(readFileSync(evPad, "utf8"))?.pull_request?.base?.sha;
          if (sha) kandidaten.push([sha, "pull_request.base.sha"]);
        } catch {
          geprobeerd.push("GITHUB_EVENT_PATH is onleesbaar");
        }
      }
      if (process.env.GITHUB_BASE_REF) {
        kandidaten.push([`origin/${process.env.GITHUB_BASE_REF}`, `origin/${process.env.GITHUB_BASE_REF}`]);
      }
      kandidaten.push(["origin/main", "origin/main"]);

      for (const [ref, label] of kandidaten) {
        let commit;
        try {
          commit = git("rev-parse", "--verify", `${ref}^{commit}`).trim();
        } catch {
          geprobeerd.push(`${label} bestaat niet in deze checkout`);
          continue;
        }
        let punt = commit;
        try {
          punt = git("merge-base", commit, "HEAD").trim() || commit;
        } catch {
          geprobeerd.push(`${label} heeft geen gemeenschappelijke voorouder met HEAD`);
        }
        let set = null;
        try {
          set = indexUit(JSON.parse(git("show", `${punt}:data/seo/routes.json`)));
        } catch {
          geprobeerd.push(`${label} @ ${punt.slice(0, 7)} levert geen leesbare data/seo/routes.json`);
          continue;
        }
        if (!set) {
          geprobeerd.push(`${label} @ ${punt.slice(0, 7)}: routes.json in een onbekende vorm`);
          continue;
        }
        return { set, herkomst: `${label} @ ${punt.slice(0, 7)}` };
      }
    }

    const pad = process.env.SEO_BASIS_INDEX;
    if (pad) {
      if (!existsSync(pad)) return { reden: `SEO_BASIS_INDEX=${pad} bestaat niet; ${geprobeerd.join("; ")}` };
      let set = null;
      try {
        set = indexUit(JSON.parse(readFileSync(pad, "utf8")));
      } catch (e) {
        return { reden: `SEO_BASIS_INDEX=${pad} is geen leesbare JSON (${e.message})` };
      }
      if (!set) {
        return { reden: `SEO_BASIS_INDEX=${pad} heeft een onbekende vorm; verwacht routes.json of een lijst routes` };
      }
      return { set, herkomst: `SEO_BASIS_INDEX ${pad}` };
    }

    return {
      reden:
        `geen basisreferentie beschikbaar (${geprobeerd.join("; ")}); ` +
        "zet SEO_BASIS_SHA of SEO_BASIS_INDEX, of haal origin/main op — de krimp is NIET getoetst",
    };
  }

  const basis = basisIndexSet();
  const nu = new Set(index.map((r) => r.route));

  if (!basis.set) {
    overslaan(NAAM, basis.reden);
  } else {
    /* Een route die van INDEX naar NOINDEX of PENDING gaat is voor Google
       net zo verdwenen als een route die uit het register valt: de URL
       stond geïndexeerd en staat straks niet meer in de sitemap. Daarom
       wordt alleen de INDEX-set vergeleken en niet het bestaan van de
       regel. */
    const verdwenen = [...basis.set].filter((r) => !nu.has(r)).sort();
    const bijgekomen = [...nu].filter((r) => !basis.set.has(r)).sort();
    const onverantwoord = verdwenen.filter((r) => !String(ingetrokken[r] ?? "").trim());
    const toon = (lijst) =>
      lijst.slice(0, 15).join(", ") + (lijst.length > 15 ? ` …(+${lijst.length - 15} meer)` : "");
    const kop =
      `basis ${basis.set.size} INDEX (${basis.herkomst}) · nu ${nu.size} · ` +
      `verdwenen ${verdwenen.length} · bijgekomen ${bijgekomen.length}`;

    toets(
      NAAM,
      onverantwoord.length === 0,
      onverantwoord.length
        ? `${kop}; ${onverantwoord.length} zonder reden in \`ingetrokken\`: ${toon(onverantwoord)}`
        : verdwenen.length
          ? `${kop}; alle ${verdwenen.length} verdwenen route(s) staan met reden in \`ingetrokken\`: ${toon(verdwenen)}`
          : kop,
    );
  }

  /* ══ EN DEZELFDE VRAAG AAN DE BRANCH DIE WERKELIJK LIVE STAAT ═════════════
     WAAROM DE STAP HIERBOVEN NIET GENOEG WAS, en dat is op 8 december 2026
     gemeten en niet bedacht.

     Die stap vergelijkt met de BASIS VAN DE WIJZIGING — de merge-base met
     main — en als grendel op de krimp binnen één pull request is dat juist.
     Maar hij heet "geen gepubliceerde URL verdwijnt", en §10 van de elfde
     opdracht vraagt bescherming van BESTAANDE RANKINGS. Dat gaat over wat er
     live staat, en main is dat niet.

     DE METING. Alle vijf diensten van het Railway-project dragen een
     repotrigger op `release/productie-20261207`; main staat 189 commits
     achter die branch. De stap hierboven meldde die dag "basis 431 INDEX
     (origin/main @ a053431)" terwijl www.vibeenergy.nl 856 INDEX-routes
     serveerde — 425 live URL's die deze grendel niet eens kende. Dat het goed
     ging (nul verdwenen, met de hand tegen de productiebranch nagemeten) was
     geluk.

     DE BRANCHNAAM KOMT UIT EEN REGISTER EN NIET UIT DEZE CODE.
     data/seo/productiebranch.json draagt hem met de datum en de manier van
     meten erbij, want de koppeling branch→dienst staat in de
     Railway-configuratie en niet in deze boom. Drie manieren waarop deze stap
     NIETS beweert in plaats van iets te verzinnen: geen register, een
     verlopen meting, of een ref die hier niet op te halen is — alle drie
     OVERGESLAGEN met de reden erbij, nooit stil PASS. `SEO_LIVE_REF`
     overschrijft de ref voor een omgeving die hem onder een andere naam heeft
     binnengehaald. */
  const NAAM_LIVE = "geen route die LIVE op INDEX staat verdwijnt (de uitgerolde branch, niet main)";
  const branchPad = resolve(WORTEL, "data", "seo", "productiebranch.json");

  if (!existsSync(branchPad)) {
    overslaan(NAAM_LIVE, `${"data/seo/productiebranch.json"} bestaat niet; de uitgerolde branch is hier niet `
      + "bekend en de krimp tegen LIVE is dus NIET getoetst");
  } else {
    let reg = null;
    try {
      reg = JSON.parse(readFileSync(branchPad, "utf8"));
    } catch (e) {
      reg = null;
      overslaan(NAAM_LIVE, `${"data/seo/productiebranch.json"} is geen leesbare JSON (${e.message})`);
    }
    if (reg) {
      const dagen = Number(reg.houdbaar_dagen);
      const gemeten = Date.parse(`${reg.gemeten_op}T00:00:00Z`);
      const oud = Number.isFinite(dagen) && Number.isFinite(gemeten)
        ? (Date.now() - gemeten) / 86400000 > dagen
        : false;
      const ref = process.env.SEO_LIVE_REF
        || (reg.branch ? `origin/${reg.branch}` : null);

      if (!reg.branch) {
        overslaan(NAAM_LIVE, `${"data/seo/productiebranch.json"} draagt geen \`branch\`; NIET getoetst`);
      } else if (oud) {
        overslaan(NAAM_LIVE, `de meting in ${"data/seo/productiebranch.json"} is van ${reg.gemeten_op} en de `
          + `houdbaarheid is ${dagen} dagen; een verouderde branchnaam zou een branch beschermen `
          + "die niemand meer serveert, dus NIET getoetst — meet hem opnieuw");
      } else {
        let ruw = null;
        try {
          ruw = git("show", `${ref}:data/seo/routes.json`);
        } catch (e) {
          ruw = null;
          overslaan(NAAM_LIVE, `\`git show ${ref}:data/seo/routes.json\` lukt hier niet `
            + `(${String(e.message).split("\n")[0]}); haal die ref op met \`git fetch origin `
            + `${reg.branch}\` of zet SEO_LIVE_REF — de krimp tegen LIVE is NIET getoetst`);
        }
        if (ruw) {
          const live = indexUit(JSON.parse(ruw));
          const wegLive = [...live].filter((r) => !nu.has(r)).sort();
          const onverantwoordLive = wegLive.filter((r) => !String(ingetrokken[r] ?? "").trim());
          const toonL = (l) => l.slice(0, 15).join(", ") + (l.length > 15 ? ` …(+${l.length - 15} meer)` : "");
          const kopL = `live ${live.size} INDEX (${ref}) · nu ${nu.size} · `
            + `verdwenen ${wegLive.length} · bijgekomen ${[...nu].filter((r) => !live.has(r)).length}`;
          toets(
            NAAM_LIVE,
            onverantwoordLive.length === 0,
            onverantwoordLive.length
              ? `${kopL}; ${onverantwoordLive.length} zonder reden in \`ingetrokken\`: ${toonL(onverantwoordLive)}`
              : wegLive.length
                ? `${kopL}; alle ${wegLive.length} verdwenen route(s) staan met reden in \`ingetrokken\`: ${toonL(wegLive)}`
                : kopL,
          );
        }
      }
    }
  }
}

/* ---------------- rapport ---------------- */
console.log("");
console.log("-".repeat(72));
console.log(`geslaagd ${geslaagd}   gefaald ${bevindingen.length}   overgeslagen ${overgeslagen.length}`);
if (overgeslagen.length) {
  console.log("");
  for (const o of overgeslagen) console.log(`  OVERGESLAGEN ${o}`);
}
if (bevindingen.length) {
  console.log("");
  for (const b of bevindingen) console.log(`  FAIL ${b}`);
  console.log("");
  console.log("EINDOORDEEL PUBLICATIECONTRACT = FAIL");
  process.exit(1);
}
console.log("");
console.log(
  `EINDOORDEEL PUBLICATIECONTRACT = PASS${
    overgeslagen.length ? ` — ${overgeslagen.length} stap NIET GETOETST (zie OVERGESLAGEN)` : ""
  }`,
);
