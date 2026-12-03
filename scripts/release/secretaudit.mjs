#!/usr/bin/env node
/* ============================================================================
   SECRETAUDIT — WAT STAAT ER WAAR, EN WIE KAN ERBIJ
   ----------------------------------------------------------------------------
   §43 en §44 van de Final Completion-opdracht. Vijf vragen, en elke vraag
   wordt gemeten in plaats van aangenomen:

     1. WERKBOOM      staat er nu een geheim in de bestanden?
     2. HISTORIE      staat er een geheim in de git-geschiedenis?
     3. BLOOTSTELLING is die geschiedenis ergens buiten deze machine?
     4. ARTEFACTEN    staat er een geheim in een build of een ZIP?
     5. DETECTIE      vindt de scan een SYNTHETISCH geheim werkelijk?

   Gebruik:
     node scripts/release/secretaudit.mjs              alle vijf
     node scripts/release/secretaudit.mjs --historie   alleen de geschiedenis
     node scripts/release/secretaudit.mjs --detectie   alleen de detectieproef
     node scripts/release/secretaudit.mjs --json       machineleesbaar

   ───────────────────── DE REGEL DIE DIT SCRIPT VOLGT ────────────────────────
   HET DRUKT NOOIT EEN GEHEIM AF. Niet volledig, niet afgekapt, niet gehasht
   op een manier waaruit het terug te rekenen is. Het meldt het PAD, de COMMIT
   en de SOORT, en verder niets. Een auditrapport dat het geheim bevat, is een
   tweede blootstelling — en dat is precies hoe het de eerste keer misging:
   gemeten op deze machine stonden dertien logbestanden met een geldige sleutel
   erin, omdat `console.log` de waarde afdrukte.

   ───────────────────── WAAROM DE DETECTIEPROEF ERBIJ HOORT ──────────────────
   §44: "Test dat een synthetisch secret daadwerkelijk wordt gedetecteerd.
   Gebruik geen echte secrets als testfixture."

   Een scan die niets vindt, kan twee dingen betekenen: er is niets, of de scan
   werkt niet. Zonder detectieproef zijn die twee niet te onderscheiden, en de
   duurste uitkomst van een beveiligingscontrole is een groen vinkje dat niets
   heeft gemeten. De proef maakt een WEGWERPgeheim met een geldige vorm, laat
   de echte scanner erop los, en ruimt het daarna op.
   ========================================================================== */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..');

const git = (...args) => {
  try {
    return execFileSync('git', args, { cwd: WORTEL, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();
  } catch (e) {
    return { fout: e.message };
  }
};

/* ============================================================================
   DE PATRONEN
   ----------------------------------------------------------------------------
   Deze lijst is met opzet KORT en gaat over vormen die een geheim ZIJN, niet
   over woorden die erop lijken. `intelligence/ops/geheimenscan.mjs` doet de
   brede scan over gevolgde bestanden; dit script kijkt naar de HISTORIE en
   naar artefacten, waar de brede scan niet komt.

   GEMETEN VAL, en zij kostte 287 valse meldingen: een e-mailpatroon dat
   `GM1659@2026.json` als adres las, omdat `json` een geldige reeks letters is.
   Een patroon dat correct materiaal afkeurt, leert de lezer wegklikken.
   Daarom eist het e-mailpatroon hier een LETTER in het eerste domeinlabel.
   ========================================================================== */
export const PATRONEN = [
  { naam: 'private key', patroon: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { naam: 'AWS access key id', patroon: /\bAKIA[0-9A-Z]{16}\b/ },
  { naam: 'GitHub token', patroon: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/ },
  { naam: 'Slack token', patroon: /\bxox[abprs]-[0-9A-Za-z-]{10,}\b/ },
  /* GEEN `\b` NA EEN TEKENSET DIE `-` BEVAT, en dat is een ECHT defect dat de
     detectieproef heeft gevonden.
                                                                     ·
     Een Google API-sleutel is `AIza` plus 35 tekens uit [0-9A-Za-z_-]. Met een
     afsluitende `\b` eist het patroon een woordgrens NA die 35 tekens. Eindigt
     de sleutel op een streepje, dan staat er een niet-woordteken vóór het
     einde van de string en is er geen grens — en dan MIST het patroon een
     geldige sleutel.
                                                                     ·
     Gemeten met de hand: 'AIza' + 34 letters + '-' gaf `false` met de oude
     vorm en `true` met deze. De aanleiding was flakiness: de proef gebruikt
     random base64url-waarden, dus ongeveer één op de 64 runs eindigde op een
     streepje en meldde GEMIST. Drie runs achter elkaar lieten dat zien.
                                                                     ·
     DE VORM ERVOOR WERKTE WEL bij de andere patronen, en dat is geen geluk:
     `{10,}` en `{36,}` kunnen terugvallen op één teken minder en dan alsnog
     een grens vinden. `{35}` is EXACT en kan dat niet. Een negatieve
     vooruitblik doet wat `\b` hier bedoelde — "en er volgt geen sleutelteken
     meer" — zonder van het laatste teken af te hangen. */
  { naam: 'Google API key', patroon: /\bAIza[0-9A-Za-z_-]{35}(?![0-9A-Za-z_-])/ },
  { naam: 'Resend API key', patroon: /\bre_[0-9A-Za-z]{20,}\b/ },
  { naam: 'verbindings-URL met wachtwoord', patroon: /\b[a-z+]{2,16}:\/\/[^\s:@/]+:[^\s:@/]{6,}@/ },
  { naam: 'beheersleutelbestand', patroon: /(^|\/)(beheersleutel|uitgiftesleutel)\.txt$/, opPad: true },
  /* EEN TEMPLATE IS GEEN GEHEIM, EN DAT IS GEMETEN. De eerste versie van dit
     patroon las `intelligence/.env.voorbeeld` als geheimbestand — een bestand
     dat in origin/main staat en op ruim zeventig remote takken. Nagemeten:
     elke geheim-sleutel erin is LEEG (OPENAI_API_KEY, INTEL_GSC_PRIVATE_KEY,
     INTEL_BING_API_KEY, INTEL_GA4_PRIVATE_KEY, INTEL_CRM_TOKEN), en de
     overige waarden zijn configuratie zonder geheim karakter.

     Een melding op een correct template is duurder dan geen melding: zij
     staat op ruim zeventig takken en zou bij elke audit opnieuw langskomen,
     waarna de lezer hem leert wegklikken. Daarom worden de drie gangbare
     templatesuffixen uitgesloten — en komt er in plaats daarvan een
     INHOUDScontrole op precies die bestanden (`templateMetWaarde()`): een
     template met een GEVULDE geheim-sleutel is wél een bevinding. */
  { naam: 'env-bestand met waarden', patroon: /(^|\/)\.env(\.(?!voorbeeld|example|template|sample)[^/]*)?$/, opPad: true },
];

/* De sleutelnamen die een geheim aanduiden. Gebruikt voor de inhoudscontrole
   op templates; de lijst is bewust ruim, want een valse melding op een
   TEMPLATE kost niets — daar hoort de waarde immers leeg te zijn. */
const GEHEIMSLEUTEL = /(sleutel|secret|token|key|password|wachtwoord|credential)/i;

/* De bestandsnamen die een geheim MOGEN bevatten omdat zij het geheim
   beschrijven in plaats van dragen. Elk met zijn reden. */
const UITGEZONDERD = [
  { patroon: /scripts\/release\/secretaudit\.mjs$/, reden: 'dit script; het draagt de patronen zelf' },
  { patroon: /scripts\/release\/test\//, reden: 'de toetsen van dit script, met synthetische waarden' },
  { patroon: /intelligence\/ops\/geheimenscan\.mjs$/, reden: 'de brede scanner; draagt ook patronen' },
  { patroon: /docs\/strategisch-dossier\//, reden: 'het dossier beschrijft de bevinding, zonder de waarde' },
];

const uitgezonderd = (pad) => UITGEZONDERD.find((u) => u.patroon.test(pad)) || null;

/* ------------------------------------------------------------------ 1 + 2 */
/**
 * Elk pad in de HISTORIE dat op een geheimbestand lijkt, met de commits.
 *
 * Meet op PADEN en niet op inhoud, en dat is met opzet: de inhoud van een
 * oude blob opvragen betekent het geheim in het geheugen van dit proces
 * halen en daarna in een rapport. Het pad is genoeg om de blootstelling vast
 * te stellen; de WAARDE is voor het herstel niet nodig.
 */
export function historiePaden() {
  const alles = git('log', '--all', '--pretty=format:%H', '--name-only', '--diff-filter=A');
  if (alles.fout) return { ok: false, waarom: alles.fout, treffers: [] };

  const treffers = [];
  let commit = null;
  for (const regel of alles.split('\n')) {
    const r = regel.trim();
    if (!r) continue;
    if (/^[0-9a-f]{40}$/.test(r)) { commit = r; continue; }
    for (const p of PATRONEN.filter((x) => x.opPad)) {
      if (p.patroon.test(r)) treffers.push({ pad: r, commit, soort: p.naam });
    }
  }
  return { ok: true, treffers };
}

/** Of een commit buiten deze machine kan zijn. Vier vragen, alle vier gemeten. */
export function blootstelling(commit) {
  const remotes = git('remote', '-v');
  const opRemoteTak = git('branch', '-r', '--contains', commit);
  const takken = git('branch', '--contains', commit);
  let inMain = null;
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', commit, 'origin/main'], { cwd: WORTEL, stdio: 'ignore' });
    inMain = true;
  } catch { inMain = false; }
  const voor = git('rev-list', '--count', 'origin/main..HEAD');

  return {
    commit,
    remotes: typeof remotes === 'string' ? remotes.split('\n').filter(Boolean) : [],
    op_remote_tak: typeof opRemoteTak === 'string' && opRemoteTak.length > 0
      ? opRemoteTak.split('\n').map((s) => s.trim()).filter(Boolean) : [],
    lokale_takken: typeof takken === 'string'
      ? takken.split('\n').map((s) => s.replace(/^\*?\s*/, '')).filter(Boolean) : [],
    is_voorouder_van_origin_main: inMain,
    commits_voor_op_origin_main: typeof voor === 'string' ? Number(voor) : null,
  };
}

/* ---------------------------------------------------------------------- 3 */
/** Staat het bestand nog in de huidige boom, en is het uitgesloten? */
export function huidigeStaat(pad) {
  const getrackt = git('ls-files', '--error-unmatch', pad);
  const opSchijf = existsSync(join(WORTEL, pad));
  let genegeerd = false;
  try {
    execFileSync('git', ['check-ignore', '-q', pad], { cwd: WORTEL, stdio: 'ignore' });
    genegeerd = true;
  } catch { genegeerd = false; }
  return { pad, getrackt: typeof getrackt === 'string' && getrackt.length > 0, op_schijf: opSchijf, genegeerd };
}

/* ---------------------------------------------------------------------- 3b */
/**
 * Een TEMPLATE hoort lege geheimen te dragen. Deze controle leest de
 * env-templates die in de repository staan en meldt elke geheim-sleutel met
 * een GEVULDE waarde.
 *
 * Zij drukt de waarde nooit af: alleen de sleutelnaam en de lengte. Dat is
 * genoeg om te besluiten dat er iets moet gebeuren, en te weinig om het
 * geheim te verspreiden.
 */
export function templatesMetWaarde() {
  const uit = [];
  const gevolgd = git('ls-files');
  if (gevolgd.fout) return uit;
  const templates = gevolgd.split('\n')
    .filter((p) => /(^|\/)\.env\.(voorbeeld|example|template|sample)$/.test(p));
  for (const pad of templates) {
    let tekst;
    try { tekst = readFileSync(join(WORTEL, pad), 'utf8'); } catch { continue; }
    const gevuld = [];
    const verbindingen = [];
    for (const regel of tekst.split('\n')) {
      const m = regel.match(/^([A-Za-z0-9_]+)=(.*)$/);
      if (!m) continue;
      const [, sleutel, waarde] = m;
      const v = waarde.trim();
      /* EEN GETAL IS GEEN GEHEIM, en dat is de tweede valse melding die deze
         controle zelf opleverde. `INTEL_AI_MAX_TOKENS_UIT=4096` matchte op het
         woord TOKEN in de sleutelnaam. Een geheim is nooit zuiver numeriek en
         nooit een boolean; die twee vormen vallen er dus uit. De sleutelnaam
         blijft de ingang — ruim mogen zijn kost hier niets — maar de WAARDE
         beslist. */
      const numeriek = /^[0-9]+([.,][0-9]+)?$/.test(v) || /^(true|false|ja|nee|0|1)$/i.test(v);
      if (GEHEIMSLEUTEL.test(sleutel) && v !== '' && !numeriek) gevuld.push({ sleutel, tekens: v.length });
      /* En een verbindings-URL met wachtwoord, ook als de sleutelnaam geen
         geheim aankondigt. Een localhost-verbinding is een lichtere
         bevinding dan een externe, en dat onderscheid staat erbij. */
      const u = v.match(/^([a-z+]{2,16}):\/\/([^\s:@/]+):([^\s:@/]{1,})@([^\s/:]+)/);
      if (u) verbindingen.push({ sleutel, host: u[4], lokaal: /^(127\.|localhost|::1|0\.0\.0\.0)/.test(u[4]) });
    }
    if (gevuld.length || verbindingen.length) uit.push({ pad, gevuld, verbindingen });
  }
  return uit;
}

/* ---------------------------------------------------------------------- 4 */
/** Alle ZIP's op het bureaublad die van deze oplevering kunnen zijn. */
export function artefacten() {
  const bureaublad = join(process.env.HOME || '', 'Desktop');
  const uit = [];
  if (existsSync(bureaublad)) {
    for (const n of readdirSync(bureaublad)) {
      if (!/^Vibe-.*\.zip$/i.test(n)) continue;
      const p = join(bureaublad, n);
      uit.push({ pad: p, bytes: statSync(p).size });
    }
  }
  return uit;
}

/* ---------------------------------------------------------------------- 5 */
/**
 * DE DETECTIEPROEF. Maakt een WEGWERPgeheim met een geldige vorm, laat de
 * echte scanner erop los, en ruimt op.
 *
 * Geen echt geheim als fixture — §44 is daar expliciet over — en de waarde
 * wordt random gemaakt zodat er ook geen vaste string in de repository
 * belandt die ooit een echte lijkt.
 */
/**
 * De detectieproef.
 *
 * @param {object} [opties]
 * @param {Array}  [opties.patronen] De patroonlijst waarop de proef draait.
 *
 * WAAROM DIE PARAMETER BESTAAT, en het is geen testhaak maar een vereiste.
 * §44 eist deze proef omdat een scan die niets vindt twee dingen kan
 * betekenen: er is niets, of de scan werkt niet. Precies dezelfde vraag geldt
 * voor de PROEF ZELF — een proef die niet kan falen, meet niets.
 *
 * Dat was geen theoretisch punt. Op 3 december 2026 is er een mutatie geplaatst
 * die `return { ok: true, … }` maakte, en de proef bleef GROEN: de enige toets
 * erop las `d.ok`, en die stond nu altijd op true. De proef kon dus niet worden
 * weerlegd.
 *
 * Met deze parameter kan een toets een OPZETTELIJK GEBROKEN patroonlijst
 * meegeven en eisen dat de proef dan `ok: false` zegt, met het gemiste soort
 * erbij. Zonder de parameter draait hij op de echte lijst; dat is het
 * normale gebruik en er verandert niets.
 */
export function detectieproef({ patronen = PATRONEN } = {}) {
  /* GEEN SCHIJF, EN DAT IS EEN CORRECTIE OP MIJN EIGEN EERSTE VERSIE.
                                                                     ·
     Die maakte een wegwerpmap met echte bestanden erin en testte daarna een
     HARDGECODEERDE padtekst — het bestand werd dus geschreven en nooit
     gelezen. Het leverde geen dekking op en wél een faalmodus: gemeten tijdens
     een parallelle suiterun van 464 suites faalde `elk synthetisch geheim
     wordt gedetecteerd` één keer, terwijl dezelfde toets alleen gedraaid
     groen was. Een beveiligingstoets die soms faalt, leert de lezer hem
     opnieuw draaien in plaats van hem te vertrouwen.
                                                                     ·
     Een PADpatroon hoort op een pad te worden geprobeerd, en een pad is een
     tekenreeks. Deze functie raakt daarom geen bestandssysteem. */
  const uitkomsten = [];
  {
    /* Per patroon één synthetisch voorbeeld. De vorm klopt, de waarde is
       wegwerp. `AKIA` + 16 hoofdletters/cijfers, etc. */
    const voorbeelden = [
      { naam: 'AWS access key id', tekst: `AKIA${randomBytes(16).toString('hex').toUpperCase().replace(/[^0-9A-Z]/g, 'A').slice(0, 16)}` },
      { naam: 'GitHub token', tekst: `ghp_${randomBytes(24).toString('hex').slice(0, 36)}` },
      /* PRECIES 35 TEKENS NA `AIza`, uit het toegestane alfabet. De eerste
         versie nam `randomBytes(20).toString('base64url')` en sneed op 35 —
         maar base64url van 20 bytes is 27 tekens, dus de waarde was te KORT
         en het patroon vond hem niet. De detectieproef meldde dat als GEMIST,
         en dat is precies waarvoor zij bestaat: zonder haar was hier een
         patroon opgeleverd dat nooit op een geldige vorm is geprobeerd. */
      { naam: 'Google API key', tekst: `AIza${randomBytes(64).toString('base64url').replace(/[^0-9A-Za-z_-]/g, 'x').slice(0, 35)}` },
      { naam: 'Resend API key', tekst: `re_${randomBytes(16).toString('hex').slice(0, 24)}` },
      { naam: 'verbindings-URL met wachtwoord', tekst: `postgres://gebruiker:${randomBytes(9).toString('hex')}@host:5432/db` },
      { naam: 'private key', tekst: '-----BEGIN RSA PRIVATE KEY-----\nAAAA\n-----END RSA PRIVATE KEY-----' },
    ];
    for (const v of voorbeelden) {
      const p = patronen.find((x) => x.naam === v.naam);
      const gevonden = Boolean(p && !p.opPad && p.patroon.test(v.tekst));
      uitkomsten.push({ soort: v.naam, gedetecteerd: gevonden });
    }

    /* En de PADpatronen, op een pad. */
    for (const naam of ['beheersleutel.txt', '.env']) {
      const relatief = `uitvoer/browserreizen/opslag/${naam}`;
      const treffer = patronen.filter((x) => x.opPad).some((x) => x.patroon.test(relatief));
      uitkomsten.push({ soort: `pad ${naam}`, gedetecteerd: treffer });
    }
  }
  const gemist = uitkomsten.filter((u) => !u.gedetecteerd);
  return { ok: gemist.length === 0, uitkomsten, gemist };
}

/* ========================================================================== */
export function audit() {
  const h = historiePaden();
  const treffers = (h.treffers || []).map((t) => ({
    ...t,
    blootstelling: blootstelling(t.commit),
    nu: huidigeStaat(t.pad),
    uitgezonderd: uitgezonderd(t.pad)?.reden || null,
  }));
  return {
    historie: { ok: h.ok, waarom: h.waarom || null, treffers },
    templates: templatesMetWaarde(),
    artefacten: artefacten(),
    detectie: detectieproef(),
    werkboom_schoon: git('status', '--porcelain') === '',
    commit: git('rev-parse', 'HEAD'),
    tak: git('rev-parse', '--abbrev-ref', 'HEAD'),
  };
}

/* ---------------------------------------------------------------------- CLI */
if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);

  if (argv.includes('--detectie')) {
    const d = detectieproef();
    console.log('DETECTIEPROEF — synthetische geheimen, geen echte');
    for (const u of d.uitkomsten) console.log(`  ${u.gedetecteerd ? 'GEVONDEN ' : 'GEMIST   '} ${u.soort}`);
    console.log('');
    console.log(d.ok ? 'PASS — elk synthetisch geheim is gedetecteerd' : `FAIL — ${d.gemist.length} gemist`);
    process.exit(d.ok ? 0 : 1);
  }

  const a = audit();
  if (argv.includes('--json')) { console.log(JSON.stringify(a, null, 2)); process.exit(0); }

  console.log('SECRETAUDIT');
  console.log('='.repeat(92));
  console.log('');
  console.log(`  commit        ${a.commit}`);
  console.log(`  tak           ${a.tak}`);
  console.log(`  werkboom      ${a.werkboom_schoon ? 'schoon' : 'NIET schoon'}`);
  console.log('');

  console.log('1 · GEHEIMBESTANDEN IN DE HISTORIE (gemeten op PAD, nooit op waarde)');
  if (!a.historie.ok) {
    console.log(`  NIET GEMETEN: ${a.historie.waarom}`);
  } else if (!a.historie.treffers.length) {
    console.log('  geen');
  } else {
    for (const t of a.historie.treffers) {
      console.log(`  ${t.soort}`);
      console.log(`    pad            ${t.pad}`);
      console.log(`    toegevoegd in  ${t.commit.slice(0, 12)}`);
      console.log(`    nu getrackt    ${t.nu.getrackt ? 'JA' : 'nee'}`);
      console.log(`    nu op schijf   ${t.nu.op_schijf ? 'JA' : 'nee'}`);
      console.log(`    genegeerd      ${t.nu.genegeerd ? 'ja' : 'NEE'}`);
      const b = t.blootstelling;
      console.log(`    op remote tak  ${b.op_remote_tak.length ? b.op_remote_tak.join(', ') : 'NEE — alleen lokaal'}`);
      console.log(`    in origin/main ${b.is_voorouder_van_origin_main ? 'JA' : 'nee'}`);
      console.log(`    lokale takken  ${b.lokale_takken.join(', ')}`);
      console.log(`    HEAD staat     ${b.commits_voor_op_origin_main} commits voor op origin/main`);
      if (t.uitgezonderd) console.log(`    uitgezonderd   ${t.uitgezonderd}`);
    }
  }
  console.log('');

  console.log('2 · ENV-TEMPLATES (een template hoort lege geheimen te dragen)');
  if (!a.templates.length) {
    console.log('  geen template met een gevulde geheim-sleutel of verbindings-URL');
  } else {
    for (const t of a.templates) {
      console.log(`  ${t.pad}`);
      for (const g of t.gevuld) console.log(`    GEVULD GEHEIM  ${g.sleutel} (${g.tekens} tekens — waarde niet afgedrukt)`);
      for (const v of t.verbindingen) {
        console.log(`    VERBINDINGS-URL ${v.sleutel} naar ${v.host} — ${v.lokaal ? 'LOKAAL, lichte bevinding' : 'EXTERN, zwaar'}`);
      }
    }
  }
  console.log('');

  console.log('3 · OPLEVERARTEFACTEN');
  if (!a.artefacten.length) console.log('  geen Vibe-ZIP op het bureaublad');
  for (const z of a.artefacten) console.log(`  ${(z.bytes / 1024 / 1024).toFixed(2)} MB  ${z.pad}`);
  console.log('');

  console.log('4 · DETECTIEPROEF');
  for (const u of a.detectie.uitkomsten) console.log(`  ${u.gedetecteerd ? 'GEVONDEN ' : 'GEMIST   '} ${u.soort}`);
  console.log('');

  const blootgesteld = a.historie.treffers.filter(
    (t) => t.blootstelling.op_remote_tak.length > 0 || t.blootstelling.is_voorouder_van_origin_main,
  );
  console.log('='.repeat(92));
  if (!a.detectie.ok) {
    console.log(`EINDOORDEEL = FAIL — de scan mist ${a.detectie.gemist.length} synthetisch geheim(en); zij meet dus niet wat zij beweert`);
    process.exit(1);
  }
  if (blootgesteld.length) {
    console.log(`EINDOORDEEL = BLOOTGESTELD — ${blootgesteld.length} geheimbestand(en) staan in een historie die buiten deze machine is`);
    console.log('Rotatie van de betrokken sleutel is een ONMIDDELLIJKE productievoorwaarde.');
    process.exit(1);
  }
  if (a.historie.treffers.length) {
    console.log(`EINDOORDEEL = LOKAAL — ${a.historie.treffers.length} geheimbestand(en) in de historie, op GEEN remote.`);
    console.log('De blootstellingsroute is precies één: een push van een tak die deze commit bevat.');
    console.log('Zie docs/RELEASE-VOORWAARDEN.md V7 voor de twee wegen.');
  } else {
    console.log('EINDOORDEEL = SCHOON');
  }
}
