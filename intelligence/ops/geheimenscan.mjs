/* ============================================================
   OPS — geheimenscan over de gevolgde bestanden
   ------------------------------------------------------------
     node intelligence/ops/geheimenscan.mjs

   DEZE REPOSITORY IS PUBLIEK. Gemeten op 10 oktober 2026:
   `gh repo view` geeft visibility PUBLIC. Een gecommit geheim is dus
   onmiddellijk openbaar, en de enige echte herstelactie is het
   geheim rouleren — uit de historie halen helpt niet, want het is al
   gekloond en geïndexeerd.

   Daarom staat deze scan in de poort en niet in een checklist.

   WAT HIJ SCANT
   Alleen bestanden die git VOLGT. Een geheim in een genegeerd bestand
   (.env) is geen probleem; dat is juist de bedoeling van .gitignore.
   De scan draait dus op `git ls-files` en niet op de werkboom.

   WAAROM DE PATRONEN ZO SMAL ZIJN
   Een brede regex op "key" of "secret" levert in een codebase met
   woorden als `sessieGeheim`, `INTEL_SESSIE_GEHEIM` en `geheim:` alleen
   maar ruis, en een scan die altijd rood staat wordt genegeerd. De
   patronen hieronder matchen daarom op de VORM van echte credentials:
   het prefix dat een provider zelf uitgeeft, of een toewijzing met een
   waarde die eruitziet als een sleutel in plaats van een verwijzing.
   ============================================================ */

import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";

const DIT_BESTAND = fileURLToPath(import.meta.url);
const HIER = dirname(DIT_BESTAND);
const WORTEL = resolve(HIER, "..", "..");

/* Bestanden die per definitie voorbeelden bevatten. Een placeholder in
   een voorbeeldbestand is geen geheim. */
const UITGEZONDERD = [
  /(^|\/)\.env\.voorbeeld$/,
  /(^|\/)package-lock\.json$/,
  /(^|\/)ops\/geheimenscan\.mjs$/, // dit bestand zelf bevat de patronen
];

/* Binaire en grote bestanden overslaan: een .woff2 of .mp4 levert
   alleen valse treffers op. */
const BINAIR = /\.(woff2?|ttf|eot|png|jpe?g|gif|svg|ico|mp4|webm|webp|pdf|zip|gz|dump)$/i;
const MAX_BYTES = 2 * 1024 * 1024;

export const PATRONEN = [
  {
    naam: "OpenAI-sleutel",
    // sk- gevolgd door minstens 20 sleuteltekens. Het echte formaat is
    // langer, maar korter afkappen zou een afgeknipte sleutel missen.
    re: /\bsk-[A-Za-z0-9_-]{20,}\b/,
  },
  {
    naam: "GitHub-token",
    re: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/,
  },
  {
    naam: "AWS-sleutel-ID",
    re: /\bAKIA[0-9A-Z]{16}\b/,
  },
  {
    naam: "Google-API-sleutel",
    /* ======================================================================
       GEEN `\b` NA EEN TEKENSET DIE `-` BEVAT — en dit patroon stond hier
       nog in de oude vorm terwijl `scripts/release/secretaudit.mjs` al was
       gerepareerd. Dat is de gevaarlijkste helft van een halve reparatie:
       de scanner die GEEN release blokkeert was in orde, en deze — die in
       de CI-poort staat (`.github/workflows/poort.yml`) — niet.

       Een Google-API-sleutel is `AIza` plus 35 tekens uit [0-9A-Za-z_-].
       `\b` eist een woordgrens NA die 35 tekens. Eindigt de sleutel op een
       STREEPJE, dan staat er een niet-woordteken vóór het einde en is er
       geen grens — en dan mist het patroon een geldige sleutel. Bij een
       afsluitende `_` gaat het wel goed, want `_` is zelf een woordteken;
       dat maakt het defect juist moeilijk te zien.

       Gemeten in deze werkboom met `node -e`, op 'AIza' + 34 tekens + '-':
         de oude vorm `\bAIza[0-9A-Za-z_-]{35}\b`          → false
         deze vorm met negatieve vooruitblik                → true
       en op 'AIza' + 34 tekens + '_' geven beide true.

       WAAROM `{10,}` EN `{36,}` HIERONDER WEL MET `\b` KUNNEN: die kunnen
       terugvallen op één teken minder en dan alsnog een grens vinden.
       `{35}` is EXACT en kan dat niet.
       ==================================================================== */
    re: /\bAIza[0-9A-Za-z_-]{35}(?![0-9A-Za-z_-])/,
  },
  {
    naam: "Slack-token",
    re: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/,
  },
  {
    naam: "Resend-sleutel",
    re: /\bre_[A-Za-z0-9]{16,}\b/,
  },
  {
    naam: "privésleutel in PEM-vorm",
    /* ======================================================================
       DE HEADER ALLEEN IS GEEN SLEUTEL — en dat heeft dit patroon op
       3 december 2026 twee valse meldingen gekost.
       ----------------------------------------------------------------------
       Het patroon was `-----BEGIN … PRIVATE KEY-----` en niets meer. Dat
       matcht op elke plek waar die TEKST voorkomt, en in deze repository zijn
       dat precies de twee plekken waar hij hoort te staan:

         scripts/release/secretaudit.mjs            de patroontabel van de
                                                    detectieproef, met `AAAA`
                                                    als lichaam
         scripts/seo/analytics/test/oauth-contract  een fixture met het woord
                                                    `GEHEIM` als lichaam

       Een poort die haar eigen patroontabel vindt, is in dit project nu zes
       keer gezet. De oplossing is NIET een uitzonderingslijst met die twee
       paden erop: dan verbergt zij op een dag een echte sleutel in precies
       die bestanden.

       DE OPLOSSING IS DE VORM. Een echte PEM-sleutel heeft een LICHAAM: een
       RSA-2048-sleutel is ruim 1.600 base64-tekens, een EC-sleutel ruim 200.
       Honderd is daarmee een ruime ondergrens die geen echte sleutel mist.
       `AAAA` en `GEHEIM` komen er niet door.

       EN EEN SLEUTEL OP ÉÉN REGEL WORDT OOK GEVONDEN. Wie een sleutel in
       broncode zet, doet dat vaak met `\n`-ontsnappingen in plaats van echte
       regeleinden; die vorm telt daarom mee in het lichaam. Dat is de reden
       dat `(?:[A-Za-z0-9+/=]|\\n)` er staat en niet alleen de base64-klasse.

       ----------------------------------------------------------------------
       EN TOEN KON HET PATROON ALSNOG NOOIT AFGAAN. Gevonden door een
       onafhankelijke securityreview op 3 december 2026, met twee oorzaken die
       elkaar versterkten:

       1 · DE SCANLUS TOETST PER REGEL (`p.re.test(regels[i])`). In een echte
           PEM staat de kop op regel 1 en het lichaam erna. Een patroon dat
           kop én lichaam eist, kan dus op geen enkele losse regel matchen.

       2 · HET LICHAAM STOND GEEN ECHT REGELEINDE TOE. De klasse was
           `(?:[A-Za-z0-9+/=]|\\n)` — dat is base64 plus de twee TEKENS
           backslash-n, niet een regeleinde. `openssl` breekt op 64 kolommen,
           dus na 64 tekens botste het patroon op een regeleinde dat er niet
           in mocht.

       Gemeten gevolg: een echte RSA-2048-sleutel van 1.704 bytes in een
       gecommit bestand gaf `UITSLAG PASS`, exit 0 — op de poort die een
       release hoort te blokkeren. En `scripts/release/test/geheimenscan-pem.test.mjs`
       stond 12/12 groen, omdat die de regex over één hele STRING legde in
       plaats van door de scanlus te gaan. De toets mat het patroon; de poort
       gebruikte het anders.

       DE REPARATIE is tweeledig: `[\r\n]` hoort in de lichaamsklasse, en dit
       patroon draagt `meerregelig: true` zodat de scanlus hem op het HELE
       bestand legt. Zie de lus zelf.
       ==================================================================== */
    meerregelig: true,
    re: /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----(?:\\n|[\r\n\s])*(?:[A-Za-z0-9+/=]|\\n|[\r\n]){100,}/,
  },
  {
    naam: "databaseverbinding met wachtwoord",
    // postgres://gebruiker:wachtwoord@host — maar niet de
    // CI-wegwerpverbinding en niet een placeholder.
    re: /\b(postgres(?:ql)?|mysql|mongodb(?:\+srv)?):\/\/[^\s:@/]+:(?!ci-wegwerp|wachtwoord|password|CHANGEME|xxx|\$\{)[^\s:@/]{6,}@/i,
  },
  {
    naam: "toewijzing van een geheim aan een letterlijke waarde",
    // KEY=waarde waar de waarde lang en sleutelachtig is. Een
    // verwijzing (${...}, process.env, secrets.) is juist goed en
    // wordt uitgesloten.
    re: /\b[A-Z0-9_]*(?:API_?KEY|SECRET|TOKEN|PASSWORD|PRIVATE_?KEY)\s*[:=]\s*["']?(?!\$\{|process\.env|secrets\.|\$\(|ci-|test-|voorbeeld|CHANGEME|xxx)[A-Za-z0-9+/_-]{24,}["']?/,
  },
];

function gevolgdeBestanden() {
  const uit = execFileSync("git", ["ls-files", "-z"], {
    cwd: WORTEL,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return uit.split("\0").filter(Boolean);
}

const VRIJGAVE = /geheimenscan:\s*ok\s*[—-]\s*(.+)$/;

/* ============================================================================
   ÉÉN PLEK WAAR DE PATRONEN OP TEKST WORDEN GELEGD
   ----------------------------------------------------------------------------
   DIT IS GEEN OPSCHONING MAAR EEN REPARATIE VAN EEN GEMETEN GAT. De scanlus
   en de toets erop legden de patronen VERSCHILLEND aan: de lus per regel,
   `scripts/release/test/geheimenscan-pem.test.mjs` over één hele string.
   Gevolg: die toets stond 12/12 groen terwijl de poort een echte RSA-sleutel
   van 1.704 bytes doorliet. Een synthetische detectieproef die niet door
   DEZELFDE functie gaat als de poort, kan dat verschil opnieuw verbergen.

   Daarom lopen zowel de scan als `detectieproef()` hieronder via deze
   functie. Zij geeft nooit de treffer terug, alleen het patroon, het
   regelnummer en de eerste 24 tekens van de regel.
========================================================================== */
export function trefferIn(inhoud, { patronen = PATRONEN, bestand = null } = {}) {
  const bevindingen = [];
  const regels = inhoud.split("\n");

  for (let i = 0; i < regels.length; i += 1) {
    /* Een uitzondering per REGEL, met een reden erbij.
       -----------------------------------------------
       Nodig omdat sommige toetsen per definitie iets met
       credentialvorm moeten bevatten: de toetsen op de logafscherming
       voeren een nep-sleutel in om te bewijzen dat die verborgen
       wordt. Dat zijn geen geheimen, maar ze hebben wel de vorm.

       De uitzondering is bewust PER REGEL en niet per bestand. Een
       bestand uitsluiten zou een echt geheim dat er later in belandt
       stil doorlaten; een regel uitsluiten is zichtbaar in de diff en
       vraagt een reden. De patronen zelf blijven ongemoeid: ze
       verbreden zou juist een blinde vlek maken. */
    if (VRIJGAVE.test(`${regels[i]} ${regels[i - 1] ?? ""}`)) continue;

    for (const p of patronen) {
      /* EEN MEERREGELIG PATROON WORDT HIER NIET GETOETST. Zie de lus eronder:
         kop-plus-lichaam kan op geen enkele LOSSE regel matchen, en een poort
         die dat wel probeert, meldt nooit iets. Dat gat heeft een echte
         RSA-sleutel van 1.704 bytes door deze poort gelaten. */
      if (p.meerregelig) continue;
      if (p.re.test(regels[i])) {
        bevindingen.push({
          bestand,
          regel: i + 1,
          patroon: p.naam,
          // NOOIT de treffer zelf loggen: dat zou het geheim in de
          // CI-uitvoer zetten, en die is bij een publieke repository
          // ook publiek.
          fragment: `${regels[i].slice(0, 24).replace(/\s+/g, " ")}…`,
        });
      }
    }
  }

  /* ========================================================================
     DE MEERREGELIGE PATRONEN, OP HET HELE BESTAND
     ------------------------------------------------------------------------
     Een privésleutel in PEM-vorm bestaat uit een kop, een lichaam over vele
     regels, en een staart. Per regel bekeken is daar niets van te vinden: de
     kop alleen is geen sleutel (dat gaf twee valse meldingen) en het lichaam
     alleen is base64 dat overal kan staan. Alleen het GEHEEL is een sleutel,
     en daarom gaat dit patroon over `inhoud` en niet over `regels[i]`.

     DE UITZONDERINGSMARKERING BLIJFT GELDEN, op de regel waar de treffer
     BEGINT of de regel ervoor — dezelfde regel als hierboven, zodat een
     fixture die met reden een sleutelvorm draagt ook hier kan worden
     vrijgegeven. Een uitzondering per bestand komt er niet: die zou een echte
     sleutel die er later in belandt stil doorlaten.
     ====================================================================== */
  for (const p of patronen) {
    if (!p.meerregelig) continue;
    const re = new RegExp(p.re.source, p.re.flags.includes("g") ? p.re.flags : `${p.re.flags}g`);
    let m;
    while ((m = re.exec(inhoud)) !== null) {
      const regelnr = inhoud.slice(0, m.index).split("\n").length;
      const hier = regels[regelnr - 1] ?? "";
      const vorige = regels[regelnr - 2] ?? "";
      if (VRIJGAVE.test(`${hier} ${vorige}`)) continue;
      bevindingen.push({
        bestand,
        regel: regelnr,
        patroon: p.naam,
        /* Ook hier NOOIT de treffer zelf: bij een meerregelige treffer zou dat
           de hele sleutel in de CI-uitvoer zetten. Alleen de kop, afgekapt. */
        fragment: `${hier.slice(0, 24).replace(/\s+/g, " ")}…`,
      });
      if (m[0].length === 0) break;  // een leeg patroon zou hier eeuwig lopen
    }
  }
  return bevindingen;
}

/** De scan over de gevolgde bestanden. */
export function scan({ patronen = PATRONEN } = {}) {
  const bevindingen = [];
  let gescand = 0;
  let overgeslagen = 0;

  for (const relpad of gevolgdeBestanden()) {
    if (UITGEZONDERD.some((re) => re.test(relpad)) || BINAIR.test(relpad)) {
      overgeslagen += 1;
      continue;
    }
    const vol = join(WORTEL, relpad);
    let s;
    try {
      s = statSync(vol);
    } catch {
      continue; // verwijderd maar nog in de index
    }
    if (s.size > MAX_BYTES) {
      overgeslagen += 1;
      continue;
    }

    let inhoud;
    try {
      inhoud = readFileSync(vol, "utf8");
    } catch {
      overgeslagen += 1;
      continue;
    }
    gescand += 1;
    bevindingen.push(...trefferIn(inhoud, { patronen, bestand: relpad }));
  }
  return { bevindingen, gescand, overgeslagen, patronen: patronen.length };
}

/* ============================================================================
   DE SYNTHETISCHE DETECTIEPROEF — §44, voor de scanner die een release BLOKT
   ----------------------------------------------------------------------------
   §44: "Test dat een synthetisch secret daadwerkelijk wordt gedetecteerd.
   Gebruik geen echte secrets als testfixture."

   `scripts/release/secretaudit.mjs` had die proef al, over zijn EIGEN
   patroontabel. Deze scanner is een ANDERE tabel, en hij staat wél in de
   CI-poort (`.github/workflows/poort.yml`) — dus juist hier was het bewijs
   nodig dat de patronen een geldige vorm werkelijk vinden.

   ELKE WAARDE IS WEGWERP EN RANDOM. Er belandt dus geen vaste tekenreeks in
   deze repository die ooit op een echte sleutel gaat lijken. De voorbeelden
   gaan door `trefferIn()`, dezelfde functie die de poort gebruikt — een proef
   die de patronen zelf aanroept, zou het verschil tussen "het patroon werkt"
   en "de poort gebruikt het patroon goed" opnieuw verbergen.

   DE PROEF KAN FALEN, en dat is een eis. Met een gebroken of lege
   patroonlijst hoort zij GEMIST te melden; `scripts/release/test/` eist dat.
========================================================================== */
/* ════════════ DE VULLETTER WAS "x", EN DAT MAAKTE DE PROEF FLAKKY ═══════════
   Deze functie vulde met `.replace(/[^A-Za-z0-9]/g, "x")`: elk `-` en `_` uit
   base64url werd een letter `x`. En `xxx` staat in de UITSLUITLIJST van twee
   patronen hierboven, als placeholder.

   Gevolg, gemeten op 5 december 2026 over 200.000 trekkingen: **1 op 4.651**
   synthetische DSN's begint met `xxx` (ongevoelig voor hoofdletters, want het
   patroon draagt `/i`) en wordt door het eigen patroon uitgesloten. De
   detectieproef meldde dan "1 GEMIST: databaseverbinding met wachtwoord", de
   scan ging op FAIL, en de hele oplevering viel om op een toevallige trekking.

   Zo is het ook werkelijk gebeurd: de opleveringsrun van 5 december gaf FAIL op
   de suite, met die ene toets rood. Zes losse runs erna stonden alle zes op
   PASS. Een zelftoets die eens per paar duizend runs rood wordt, is erger dan
   een die nooit rood wordt: hij ondermijnt het vertrouwen in de keren dat hij
   groen is.

   TWEE DINGEN GEREPAREERD, en de tweede maakt het ONMOGELIJK in plaats van
   zeldzamer:

   1 · HET ALFABET IS EXPLICIET. Geen substitutie meer, dus geen vulletter die
       per ongeluk een placeholder vormt. De modulo-afwijking doet hier niet toe:
       dit is toetsmateriaal en geen sleutel.

   2 · DE SYNTHETISCHE DSN DRAAGT EEN VAST VOORVOEGSEL dat in geen enkele
       uitsluitlijst voorkomt. Met een schoon alfabet zou `xxx` nog steeds
       kunnen vallen — eens per 238.000 — en een proef die eens per 238.000
       runs rood wordt, is nog steeds een proef die rood wordt.

   ───────────── EN DAAR BLEEF ÉÉN VORM BUITEN, OP 5 DECEMBER 2026 ────────────
   Reparatie 2 is toen alleen op de DSN toegepast. `VEILIG_VOORVOEGSEL` droeg
   wél een sleutel `toewijzing`, maar de synthetische tekst van die vorm was
   `INTEL_CRM_TOKEN=${letters(32)}` — zonder voorvoegsel. Het patroon van die
   vorm draagt `xxx` in zijn uitsluitlijst, `x` zit in het alfabet, dus
   1/57³ = 1 op 185.193 per trekking.

   GEMETEN OVER 200.000 TREKKINGEN: 1 misser, precies op die vorm. Bij 2.000
   trekkingen per toetsrun is dat circa 1 op 100 suiterondes rood — en zo is
   hij ook gevonden: één van zes volle suiterondes viel erop om.

   HET VOORVOEGSEL STAAT NU OP BEIDE VORMEN. Maar de echte reparatie zit in de
   TOETS: die controleerde het voorvoegsel alleen op de DSN, bij naam. Een
   controle die één vorm bij naam noemt, mist de volgende vorm die erbij komt.
   Zij loopt nu over ALLE vormen en legt elke synthetische waarde tegen de
   uitsluitlijst van HAAR EIGEN patroon.
   ========================================================================= */
const ALFABET = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const letters = (n) => {
  const ruw = randomBytes(n);
  let uit = "";
  for (let i = 0; i < n; i += 1) uit += ALFABET[ruw[i] % ALFABET.length];
  return uit;
};

/* De voorvoegsels die geen enkele uitsluitlijst kan treffen. Zij staan hier bij
   elkaar zodat iemand die een uitsluiting TOEVOEGT, ziet waar hij moet kijken:
   wordt een van deze ooit een placeholder, dan valt de proef weer stil om. */
const VEILIG_VOORVOEGSEL = Object.freeze({ dsn: "Db7", toewijzing: "Kq4" });

export function synthetischeVoorbeelden() {
  const lichaam = [];
  /* Zes regels van 64 base64-tekens: de vorm die openssl schrijft. Ruim
     boven de ondergrens van 100 tekens die het PEM-patroon eist. */
  for (let i = 0; i < 6; i += 1) lichaam.push(letters(64));
  return [
    { naam: "OpenAI-sleutel", tekst: `sk-${letters(40)}` },
    { naam: "GitHub-token", tekst: `ghp_${letters(36)}` },
    { naam: "AWS-sleutel-ID", tekst: `AKIA${letters(16).toUpperCase().replace(/[^0-9A-Z]/g, "A")}` },
    /* OP EEN STREEPJE EINDIGEND, met opzet. Dat is precies de geldige vorm
       die de oude `\b`-variant van dit patroon miste, en een proef met een
       random laatste teken vond dat defect maar één keer op 64 runs — die
       flakiness is hoe het de eerste keer boven kwam. Nu is het de regel. */
    { naam: "Google-API-sleutel", tekst: `AIza${letters(34)}-` },
    { naam: "Slack-token", tekst: `xoxb-${letters(14)}` },
    { naam: "Resend-sleutel", tekst: `re_${letters(24)}` },
    {
      naam: "privésleutel in PEM-vorm",
      tekst: `-----BEGIN RSA PRIVATE KEY-----\n${lichaam.join("\n")}\n-----END RSA PRIVATE KEY-----`,
    },
    {
      naam: "databaseverbinding met wachtwoord",
      tekst: `postgres://intel_app:${VEILIG_VOORVOEGSEL.dsn}${letters(15)}@db.voorbeeld.invalid:5432/intel`,
    },
    {
      naam: "toewijzing van een geheim aan een letterlijke waarde",
      /* HET VOORVOEGSEL HOORT HIER, en het ontbrak tot 5 december 2026. Het
         patroon van deze vorm sluit `xxx` uit als placeholder; zonder een vast
         begin kan de trekking dat zelf vormen. Lengte blijft 32: 3 + 29. */
      tekst: `INTEL_CRM_TOKEN=${VEILIG_VOORVOEGSEL.toewijzing}${letters(29)}`,
    },
  ];
}

export function detectieproef({ patronen = PATRONEN } = {}) {
  const uitkomsten = [];
  for (const v of synthetischeVoorbeelden()) {
    const bevindingen = trefferIn(v.tekst, { patronen, bestand: "synthetisch" });
    uitkomsten.push({
      soort: v.naam,
      gedetecteerd: bevindingen.some((b) => b.patroon === v.naam),
      /* Een treffer op een ANDER patroon is geen bewijs voor dit patroon.
         Zonder dit onderscheid zou één brede regex de hele tabel dekken. */
      ook_door: bevindingen.map((b) => b.patroon).filter((n) => n !== v.naam),
    });
  }
  /* ELK PATROON UIT DE TABEL MOET EEN VOORBEELD HEBBEN. Anders dekt de proef
     de tabel niet en groeit er een patroon bij dat nooit is geprobeerd. */
  const zonderVoorbeeld = patronen
    .map((p) => p.naam)
    .filter((n) => !uitkomsten.some((u) => u.soort === n));
  const gemist = uitkomsten.filter((u) => !u.gedetecteerd);
  return {
    ok: gemist.length === 0 && zonderVoorbeeld.length === 0,
    uitkomsten,
    gemist,
    zonder_voorbeeld: zonderVoorbeeld,
  };
}

/* ---------------------------------------------------------------------- CLI */
const IS_HOOFDMODULE = Boolean(process.argv[1])
  && resolve(process.argv[1]) === resolve(DIT_BESTAND);

if (IS_HOOFDMODULE) {
  if (process.argv.includes("--detectie")) {
    const d = detectieproef();
    console.log("");
    console.log("GEHEIMENSCAN — DETECTIEPROEF (synthetische waarden, geen echte)");
    console.log("");
    for (const u of d.uitkomsten) {
      console.log(`  ${u.gedetecteerd ? "GEVONDEN " : "GEMIST   "} ${u.soort}`);
    }
    for (const n of d.zonder_voorbeeld) console.log(`  GEEN PROEF ${n}`);
    console.log("");
    console.log(d.ok
      ? `  UITSLAG        PASS — alle ${d.uitkomsten.length} patronen vinden hun synthetische vorm`
      : `  UITSLAG        FAIL — ${d.gemist.length} gemist, ${d.zonder_voorbeeld.length} zonder proef`);
    console.log("");
    process.exit(d.ok ? 0 : 1);
  }

  const r = scan();

  console.log("");
  console.log("GEHEIMENSCAN");
  console.log("");
  console.log(`  gescand        ${r.gescand} gevolgde tekstbestanden`);
  console.log(`  overgeslagen   ${r.overgeslagen} (binair, te groot of uitgezonderd)`);
  console.log(`  patronen       ${r.patronen}`);

  /* DE DETECTIEPROEF DRAAIT MEE, en dat is geen opsmuk. Een scan die niets
     vindt kan twee dingen betekenen: er is niets, of de scan werkt niet.
     Zonder deze regel is dat verschil in de CI-uitvoer niet te zien. */
  const d = detectieproef();
  console.log(`  detectieproef  ${d.ok ? "PASS" : "FAIL"} — ${d.uitkomsten.length} synthetische vormen`
    + `${d.ok ? "" : `, ${d.gemist.length} GEMIST: ${d.gemist.map((g) => g.soort).join(", ")}`}`);
  console.log("");

  if (!d.ok) {
    console.log("  UITSLAG        FAIL — de scan mist een synthetische vorm; zij meet dus niet wat zij beweert");
    console.log("");
    process.exit(1);
  }

  if (r.bevindingen.length === 0) {
    console.log("  UITSLAG        PASS — geen credentialvormen in de gevolgde bestanden");
    console.log("");
    process.exit(0);
  }

  console.log(`  UITSLAG        FAIL — ${r.bevindingen.length} bevinding(en)`);
  console.log("");
  for (const b of r.bevindingen) {
    console.log(`  ${b.bestand}:${b.regel}  ${b.patroon}`);
    console.log(`      begin van de regel: ${b.fragment}`);
  }
  console.log("");
  console.log("  Deze repository is PUBLIEK. Een gecommit geheim is openbaar;");
  console.log("  rouleer het geheim en verwijder het daarna uit de boom.");
  console.log("");
  process.exit(1);
}
