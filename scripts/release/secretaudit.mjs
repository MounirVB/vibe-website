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
import { OORDEEL, oordeelBij } from './historieregister.mjs';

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
  /* EEN KOP ALLEEN IS GEEN SLEUTEL, en dat is hier geen stijlkeuze maar een
     vereiste geworden toen de HISTORIESCAN op inhoud ging meten.

     Het patroon was `-----BEGIN [A-Z ]*PRIVATE KEY-----` en niets meer. Dat
     matcht op elke plek waar die TEKST staat — dus ook op de patroontabel
     hieronder, op de toetsen ernaast en op elk reviewdocument dat de
     bevinding beschrijft. Zolang de scan alleen PADEN las, viel dat niet op;
     een inhoudsscan over de volledige historie zou met de oude vorm bij elke
     run een reeks meldingen geven op materiaal dat het geheim BESCHRIJFT in
     plaats van draagt. Een poort die haar eigen patroontabel vindt, is in dit
     project negen keer gezet.

     DE VORM LOST HET OP, net zoals in `intelligence/ops/geheimenscan.mjs`:
     een echte PEM-sleutel heeft een LICHAAM. Een RSA-2048-sleutel is ruim
     1.600 base64-tekens, een EC-sleutel ruim 200; honderd is een ruime
     ondergrens die geen echte sleutel mist. `AAAA` en het woord GEHEIM komen
     er niet door. `\\n`-ontsnappingen tellen mee in het lichaam, want zo
     belandt een sleutel in broncode. */
  {
    naam: 'private key',
    patroon: /-----BEGIN [A-Z ]*PRIVATE KEY-----(?:\\n|[\r\n\s])*(?:[A-Za-z0-9+/=]|\\n|[\r\n]){100,}/,
  },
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
  /* DE PLACEHOLDERUITSLUITING KOMT UIT `intelligence/ops/geheimenscan.mjs`,
     en dat is de reparatie van valkuil 5: van twee implementaties van
     dezelfde regel wordt de tweede de zwakste, want zij erft geen
     verbetering. De sibling sloot `ci-wegwerp`, `wachtwoord`, `password`,
     `CHANGEME`, `xxx` en `${…}` al uit; dit patroon niet.

     Gemeten in deze werkboom toen de historiescan op INHOUD ging meten: van
     de zeven verbindings-URL-kandidaten in de historie viel er met deze
     uitsluiting vijf weg — de CI-wegwerpverbinding van `poort.yml`, de
     placeholder in `restoretest.ts` en drie toetsfixtures. Alle vijf zijn
     materiaal dat met opzet een credentialvorm draagt.

     HET SCHEMA BLIJFT RUIM. De sibling beperkt zich tot postgres, mysql en
     mongodb; hier blijft `[a-z+]{2,16}` staan. Het schema beperken zou het
     patroon SMALLER maken, en dat is niet wat hier wordt overgenomen. */
  {
    naam: 'verbindings-URL met wachtwoord',
    patroon: /\b[a-z+]{2,16}:\/\/[^\s:@/]+:(?!ci-wegwerp|wachtwoord|password|CHANGEME|xxx|\$\{)[^\s:@/]{6,}@/,
  },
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
   TEMPLATE kost niets — daar hoort de waarde immers leeg te zijn.

   GEËXPORTEERD OMDAT `herkeuring.mjs` dezelfde vraag op een RELEASEBOOM stelt.
   Een tweede lijst naast deze loopt uiteen zodra er een sleutelnaam bijkomt,
   en dan laat de ene poort door wat de andere afkeurt. */
export const GEHEIMSLEUTEL = /(sleutel|secret|token|key|password|wachtwoord|credential)/i;

/* De bestandsnamen die een geheim MOGEN bevatten omdat zij het geheim
   beschrijven in plaats van dragen. Elk met zijn reden. */
const UITGEZONDERD = [
  { patroon: /scripts\/release\/secretaudit\.mjs$/, reden: 'dit script; het draagt de patronen zelf' },
  { patroon: /scripts\/release\/test\//, reden: 'de toetsen van dit script, met synthetische waarden' },
  { patroon: /intelligence\/ops\/geheimenscan\.mjs$/, reden: 'de brede scanner; draagt ook patronen' },
  /* DE DERDE PATROONTABEL. Deze twee stonden er al en deze hoort er in
     dezelfde categorie bij: `scripts/pakket.mjs` scant de inhoud vóór het
     inpakken en draagt daarvoor zijn eigen lijst. Zonder deze regel vindt de
     inhoudsscan over de historie die lijst — valkuil 1, nu negen keer gezet
     in dit project. Het is GEEN padallowlist voor gemak: het is de volledige
     verzameling van bestanden die de patronen zelf dragen. */
  { patroon: /scripts\/pakket\.mjs$/, reden: 'de inpakscan; draagt de derde patroontabel' },
  { patroon: /docs\/strategisch-dossier\//, reden: 'het dossier beschrijft de bevinding, zonder de waarde' },
  /* DE REVIEWVERSLAGEN. Zij dragen de waarden die de reviewer ZELF heeft
     geplant om te bewijzen dat een poort kan afgaan — nagemeten in deze
     werkboom: de AWS-vorm in `22-release-engineering.md` staat op vier
     plekken in een uitgevoerd faalscenario, met het woord PLANT in de waarde.
     Een verslag dat zijn eigen proefwaarde citeert, is geen blootstelling. */
  { patroon: /uitvoer\/reviews-ronde\d+\//, reden: 'een reviewverslag citeert zijn eigen geplante proefwaarde' },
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

/* ============================================================================
   2b · DE HISTORIE OP INHOUD — §43, en dit was het grootste gat van de vijf
   ----------------------------------------------------------------------------
   `historiePaden()` hierboven meet op PADEN. Dat vindt een `.env` of een
   `beheersleutel.txt` die ooit is gecommit, maar NIET de vorm die
   `intelligence/ops/geheimenscan.mjs` in de werkboom juist zoekt: een sleutel
   die in een gewoon bronbestand is geplakt. §43 vraagt "secret scanning van
   de volledige relevante Git-historie", en een padcontrole is dat niet.

   WAAROM DIT IN TWEE SLAGEN GAAT, en niet in één.

   SLAG 1 IS GIT ZELF. `git log --all -S<regex> --pickaxe-regex --name-only`
   doorzoekt de INHOUD van elke blob in de hele historie, in C, en geeft
   uitsluitend commit en pad terug. De waarde komt dus niet in dit proces.
   Maar `--pickaxe-regex` is POSIX ERE — nagemeten in deze werkboom: `(?:` en
   een negatieve vooruitblik geven `fatal: invalid regex`, en `--perl-regexp`
   wordt door de pickaxe niet gehonoreerd. De voorfilters hieronder zijn
   daarom met opzet RUIMER dan de echte patronen: een voorfilter die te veel
   meldt is te repareren, een die te weinig meldt is een blinde vlek.

   SLAG 2 LEEST ALLEEN DE KANDIDATEN. Per (commit, pad) uit slag 1 wordt die
   ene blob gelezen en met het ECHTE patroon beoordeeld. Dat haalt de waarde
   wel in het geheugen — onvermijdelijk om een voorfiltertreffer te kunnen
   weerleggen — maar zij komt nooit in de uitvoer: gemeld worden het pad, de
   commit en de SOORT, en verder niets.

   DE DUUR IS GEMETEN EN NIET VERZONNEN: slag 1 kostte in deze werkboom 89
   seconden over de volledige historie, met 119 kandidaatregels.
========================================================================== */

/**
 * Het POSIX-ERE-voorfilter per inhoudspatroon, op naam.
 *
 * ELK VOORFILTER MOET EEN SUPERSET ZIJN van het echte patroon. `\b` en de
 * vooruitblikken staan er niet in — die maken het patroon SMALLER — en `(?:`
 * is in ERE geen groep maar een fout.
 */
export const ERE_VOORFILTER = Object.freeze({
  'private key': '-----BEGIN [A-Z ]*PRIVATE KEY-----',
  'AWS access key id': 'AKIA[0-9A-Z]{16}',
  'GitHub token': 'gh[pousr]_[A-Za-z0-9]{36}',
  'Slack token': 'xox[abprs]-[0-9A-Za-z-]{10}',
  'Google API key': 'AIza[0-9A-Za-z_-]{35}',
  'Resend API key': 're_[0-9A-Za-z]{20}',
  'verbindings-URL met wachtwoord': '[a-z+]{2,16}://[^[:space:]:@/]+:[^[:space:]:@/]{6}',
});

/** Ziet de blob eruit als binair materiaal? Dan is een tekstpatroon zinloos. */
const lijktBinair = (buf) => buf.includes(0);

/* DE VRIJGAVEMARKERING VAN DEZE REPOSITORY, letterlijk dezelfde vorm als in
   `intelligence/ops/geheimenscan.mjs`. Een toets die bewijst dat een sleutel
   wordt afgeschermd, moet een sleutelVORM kunnen dragen; die regel wordt
   vrijgegeven met een REDEN erbij, en die reden gaat mee in het rapport.

   PER REGEL EN NIET PER BESTAND, om dezelfde reden als in de sibling: een
   bestand vrijgeven zou een echt geheim dat er later in belandt stil
   doorlaten, een regel vrijgeven is zichtbaar in de diff. */
const VRIJGAVE = /geheimenscan:\s*ok\s*[—-]\s*(.+)$/;

/**
 * Waar in deze tekst treft dit patroon, en is die regel vrijgegeven?
 *
 * Geeft per treffer het REGELNUMMER en de vrijgavereden terug — nooit de
 * waarde en nooit een fragment: bij een inhoudstreffer is elk fragment een
 * deel van het geheim.
 */
export function trefferRegels(tekst, patroon) {
  const regels = tekst.split('\n');
  const uit = [];
  const herbruik = new RegExp(patroon.source, patroon.flags.includes('g') ? patroon.flags : `${patroon.flags}g`);
  let m;
  while ((m = herbruik.exec(tekst)) !== null) {
    const nr = tekst.slice(0, m.index).split('\n').length;
    const hier = regels[nr - 1] ?? '';
    const vorige = regels[nr - 2] ?? '';
    const vrij = VRIJGAVE.exec(`${hier} ${vorige}`);
    uit.push({ regel: nr, vrijgegeven: vrij ? vrij[1].trim() : null });
    if (m[0].length === 0) break;
  }
  return uit;
}

export function historieInhoud({
  wortel = WORTEL, patronen = PATRONEN, maxBlobBytes = 4 * 1024 * 1024,
} = {}) {
  const inhoudspatronen = patronen.filter((p) => !p.opPad);
  const zonderFilter = inhoudspatronen.filter((p) => !ERE_VOORFILTER[p.naam]).map((p) => p.naam);
  if (zonderFilter.length) {
    return {
      ok: false,
      waarom: `geen ERE-voorfilter voor: ${zonderFilter.join(', ')} — zonder voorfilter zou dit `
        + 'patroon stil buiten de historiescan vallen',
      treffers: [], kandidaten: 0, gelezen: 0, overgeslagen: 0,
    };
  }
  if (!inhoudspatronen.length) {
    return { ok: false, waarom: 'er is geen enkel inhoudspatroon', treffers: [], kandidaten: 0, gelezen: 0, overgeslagen: 0 };
  }

  const ere = inhoudspatronen.map((p) => `(${ERE_VOORFILTER[p.naam]})`).join('|');
  let ruw;
  try {
    ruw = execFileSync('git', [
      'log', '--all', '--pickaxe-regex', `-S${ere}`, '--name-only', '--pretty=format:%H',
    ], { cwd: wortel, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  } catch (e) {
    return {
      ok: false,
      waarom: `git kon de historie niet op inhoud doorzoeken: ${String(e.message).split('\n')[0]}`,
      treffers: [], kandidaten: 0, gelezen: 0, overgeslagen: 0,
    };
  }

  const kandidaten = [];
  let commit = null;
  for (const regel of ruw.split('\n')) {
    const r = regel.trim();
    if (!r) continue;
    if (/^[0-9a-f]{40}$/.test(r)) { commit = r; continue; }
    if (commit) kandidaten.push({ commit, pad: r });
  }

  const treffers = [];
  let gelezen = 0;
  let overgeslagen = 0;
  const gezien = new Set();
  for (const k of kandidaten) {
    const sleutel = `${k.commit}:${k.pad}`;
    if (gezien.has(sleutel)) continue;
    gezien.add(sleutel);
    let blob;
    try {
      blob = execFileSync('git', ['cat-file', 'blob', sleutel], {
        cwd: wortel, maxBuffer: maxBlobBytes + 1024, encoding: 'buffer',
      });
    } catch {
      /* De blob bestaat in die commit niet meer (een verwijdering telt in de
         pickaxe ook als verandering van het aantal treffers). Dat is geen
         meetfout en ook geen bevinding. */
      overgeslagen += 1;
      continue;
    }
    if (blob.length > maxBlobBytes || lijktBinair(blob)) { overgeslagen += 1; continue; }
    gelezen += 1;
    const tekst = blob.toString('utf8');
    for (const p of inhoudspatronen) {
      const plekken = trefferRegels(tekst, p.patroon);
      if (!plekken.length) continue;
      /* EEN TREFFER WAARVAN ELKE PLEK IS VRIJGEGEVEN, is vrijgegeven. Staat
         er ook maar één plek ZONDER markering, dan blijft de treffer open —
         anders zou één vrijgegeven regel een onbedoelde tweede verbergen. */
      const open = plekken.filter((x) => !x.vrijgegeven);
      treffers.push({
        pad: k.pad,
        commit: k.commit,
        soort: p.naam,
        plekken: plekken.length,
        open_plekken: open.length,
        regels: open.map((x) => x.regel),
        vrijgegeven: open.length === 0 ? plekken.map((x) => x.vrijgegeven).join('; ') : null,
        /* NOOIT de waarde, en ook geen fragment: bij een inhoudstreffer is
           elk fragment een deel van het geheim. */
        uitgezonderd: uitgezonderd(k.pad)?.reden || null,
      });
    }
  }
  return { ok: true, kandidaten: kandidaten.length, gelezen, overgeslagen, treffers, voorfilter: ere };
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

/* ============================================================================
   4b · DE INHOUD VAN EEN ARTEFACT — §43, en dit was de tweede blinde vlek
   ----------------------------------------------------------------------------
   `artefacten()` hierboven somde alleen PAD en BYTES op. §43 vraagt "secret
   scanning van buildartefacten" en "van ZIP-opleveringen", en een regel met
   een bestandsgrootte is dat niet.

   DE INHOUD WERD WEL GESCAND VÓÓR HET INPAKKEN (`scripts/pakket.mjs`), en
   precies daarom is dit gat makkelijk te missen. Maar een ZIP die AL BESTAAT
   — een oplevering van vorige week, gemaakt met een oudere patroonlijst of
   met een inmiddels gerepareerde bug — is nooit opengemaakt. En een artefact
   dat al is verstuurd, is juist het exemplaar waarvan je wil weten wat erin
   zit.

   ÉÉN BESTAND TEGELIJK, STREAMEND. Een oplevering is tientallen megabytes;
   die in het geheugen uitpakken is onnodig. `unzip -p` (of `bsdtar -xOf`)
   geeft één ingang op stdout. Is geen van beide aanwezig, dan staat er NIET
   GEMETEN met de reden — nooit "geen bevindingen".

   DE WAARDE KOMT NOOIT IN DE UITVOER. Gemeld worden het artefact, de INGANG
   en de SOORT.
========================================================================== */

/** Het uitpakgereedschap, of null met de reden. */
export function vindUitpakker(omgeving = process.env) {
  const paden = String(omgeving.PATH || '').split(':').filter(Boolean);
  for (const [bin, lijst, lees] of [
    ['unzip', ['-Z1'], ['-p']],
    ['bsdtar', ['-tf'], ['-xOf']],
    ['tar', ['-tf'], ['-xOf']],
  ]) {
    for (const map of [...paden, '/usr/bin', '/bin', '/usr/local/bin', '/opt/homebrew/bin']) {
      if (existsSync(join(map, bin))) return { bin: join(map, bin), naam: bin, lijst, lees };
    }
  }
  return null;
}

/* Wat in een oplevering per definitie geen tekst is. Een PDF of een PNG
   levert alleen valse treffers; de scan slaat ze over en ZEGT dat. */
const BINAIRE_INGANG = /\.(woff2?|ttf|eot|png|jpe?g|gif|ico|mp4|webm|webp|pdf|zip|gz|tgz|dump|wasm)$/i;

/** De buildmappen die deze repository als artefact oplevert. */
export const ARTEFACTMAPPEN = Object.freeze([
  'uitvoer/eindoplevering',
  'uitvoer/oplevering-ronde3',
  'uitvoer/publiek-artefact',
]);

function beoordeelTekst(tekst, patronen) {
  const soorten = [];
  for (const p of patronen) {
    if (p.opPad) continue;
    if (p.patroon.test(tekst)) soorten.push(p.naam);
  }
  return soorten;
}

function beoordeelPad(pad, patronen) {
  const soorten = [];
  for (const p of patronen) {
    if (!p.opPad) continue;
    if (p.patroon.test(pad)) soorten.push(p.naam);
  }
  return soorten;
}

/** Scant één ZIP op inhoud. */
export function zipInhoud(zip, { patronen = PATRONEN, uitpakker = vindUitpakker(), maxBytes = 4 * 1024 * 1024 } = {}) {
  if (!uitpakker) {
    return { pad: zip, soort: 'zip', niet_gemeten: 'geen unzip, bsdtar of tar gevonden', treffers: [], gelezen: 0, overgeslagen: 0 };
  }
  let lijst;
  try {
    lijst = execFileSync(uitpakker.bin, [...uitpakker.lijst, zip], {
      encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
    });
  } catch (e) {
    return {
      pad: zip, soort: 'zip', niet_gemeten: `de inhoudsopgave is niet te lezen: ${String(e.message).split('\n')[0]}`,
      treffers: [], gelezen: 0, overgeslagen: 0,
    };
  }
  const ingangen = lijst.split('\n').map((s) => s.trim()).filter(Boolean).filter((s) => !s.endsWith('/'));
  const treffers = [];
  let gelezen = 0;
  let overgeslagen = 0;
  for (const ingang of ingangen) {
    for (const soort of beoordeelPad(ingang, patronen)) {
      treffers.push({ ingang, soort, waar: 'pad' });
    }
    if (BINAIRE_INGANG.test(ingang)) { overgeslagen += 1; continue; }
    let buf;
    try {
      buf = execFileSync(uitpakker.bin, [...uitpakker.lees, zip, ingang], {
        encoding: 'buffer', maxBuffer: maxBytes + 1024,
      });
    } catch { overgeslagen += 1; continue; }
    if (buf.length > maxBytes || lijktBinair(buf)) { overgeslagen += 1; continue; }
    gelezen += 1;
    for (const soort of beoordeelTekst(buf.toString('utf8'), patronen)) {
      treffers.push({ ingang, soort, waar: 'inhoud' });
    }
  }
  return {
    pad: zip, soort: 'zip', niet_gemeten: null, ingangen: ingangen.length,
    gelezen, overgeslagen, treffers,
  };
}

/** Scant één buildmap op inhoud. */
export function mapInhoud(map, { patronen = PATRONEN, maxBytes = 4 * 1024 * 1024 } = {}) {
  const treffers = [];
  let gelezen = 0;
  let overgeslagen = 0;
  const loop = (m, basis) => {
    for (const naam of readdirSync(m).sort()) {
      const vol = join(m, naam);
      const rel = basis ? `${basis}/${naam}` : naam;
      let st;
      try { st = statSync(vol); } catch { continue; }
      if (st.isDirectory()) { loop(vol, rel); continue; }
      if (!st.isFile()) continue;
      for (const soort of beoordeelPad(rel, patronen)) treffers.push({ ingang: rel, soort, waar: 'pad' });
      if (BINAIRE_INGANG.test(rel) || st.size > maxBytes) { overgeslagen += 1; continue; }
      let buf;
      try { buf = readFileSync(vol); } catch { overgeslagen += 1; continue; }
      if (lijktBinair(buf)) { overgeslagen += 1; continue; }
      gelezen += 1;
      for (const soort of beoordeelTekst(buf.toString('utf8'), patronen)) {
        treffers.push({ ingang: rel, soort, waar: 'inhoud' });
      }
    }
  };
  loop(map, '');
  return { pad: map, soort: 'map', niet_gemeten: null, gelezen, overgeslagen, treffers };
}

/**
 * Elk artefact dat er NU staat, op inhoud.
 *
 * GEEN ARTEFACT IS OOK EEN UITKOMST, en een andere dan "geen bevindingen":
 * er is dan niets gescand. Het verschil staat in `aanwezig`.
 */
export function artefactInhoud({ wortel = WORTEL, patronen = PATRONEN, uitpakker = vindUitpakker() } = {}) {
  const uitkomsten = [];
  for (const z of artefacten()) {
    uitkomsten.push(zipInhoud(z.pad, { patronen, uitpakker }));
  }
  for (const rel of ARTEFACTMAPPEN) {
    const vol = join(wortel, rel);
    if (!existsSync(vol)) continue;
    uitkomsten.push(mapInhoud(vol, { patronen }));
  }
  const treffers = uitkomsten.flatMap((u) => u.treffers.map((t) => ({ artefact: u.pad, ...t })));
  const nietGemeten = uitkomsten.filter((u) => u.niet_gemeten);
  return {
    aanwezig: uitkomsten.length,
    uitkomsten,
    treffers,
    niet_gemeten: nietGemeten.map((u) => ({ pad: u.pad, waarom: u.niet_gemeten })),
    uitpakker: uitpakker?.naam || null,
  };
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
      /* EEN PEM MET EEN ECHT LICHAAM, want het patroon eist er nu een. Zes
         regels van 64 tekens is de vorm die `openssl` schrijft. De waarde is
         random en dus wegwerp; `AAAA` als lichaam stond hier eerst en is
         precies de vorm die een patroontabel, een toets of een reviewtekst
         draagt — geen sleutel. */
      {
        naam: 'private key',
        tekst: `-----BEGIN RSA PRIVATE KEY-----\n${
          Array.from({ length: 6 }, () => randomBytes(64).toString('base64').slice(0, 64)).join('\n')
        }\n-----END RSA PRIVATE KEY-----`,
      },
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
export function audit({ metHistorieInhoud = true } = {}) {
  const h = historiePaden();
  const treffers = (h.treffers || []).map((t) => ({
    ...t,
    blootstelling: blootstelling(t.commit),
    nu: huidigeStaat(t.pad),
    uitgezonderd: uitgezonderd(t.pad)?.reden || null,
  }));

  /* DE INHOUDSSCAN OVER DE HISTORIE DUURT MINUTEN, en daarom is zij af te
     zetten. Afzetten levert dan ook NIET GEMETEN op met die reden erin, en
     niet "geen bevindingen" — dat verschil is de hele reden dat dit veld
     `waarom` draagt. */
  const hi = metHistorieInhoud
    ? historieInhoud()
    : { ok: false, waarom: 'overgeslagen met --snel; de inhoudsscan over de historie is NIET GEDRAAID', treffers: [], kandidaten: 0, gelezen: 0, overgeslagen: 0 };
  const inhoudstreffers = (hi.treffers || []).map((t) => ({
    ...t,
    blootstelling: blootstelling(t.commit),
  }));

  return {
    historie: { ok: h.ok, waarom: h.waarom || null, treffers },
    historie_inhoud: { ...hi, treffers: inhoudstreffers },
    templates: templatesMetWaarde(),
    artefacten: artefacten(),
    artefact_inhoud: artefactInhoud(),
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

  const a = audit({ metHistorieInhoud: !argv.includes('--snel') });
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

  console.log('3 · GEHEIMEN IN DE HISTORIE, OP INHOUD (git pickaxe + bevestiging per blob)');
  const hi = a.historie_inhoud;
  if (!hi.ok) {
    console.log(`  NIET GEMETEN: ${hi.waarom}`);
  } else {
    console.log(`  kandidaten uit de pickaxe   ${hi.kandidaten}`);
    console.log(`  blobs werkelijk gelezen     ${hi.gelezen}`);
    console.log(`  overgeslagen (binair/groot) ${hi.overgeslagen}`);
    const echt = hi.treffers.filter((t) => !t.uitgezonderd && !t.vrijgegeven);
    if (!hi.treffers.length) {
      console.log('  geen treffer — geen enkele kandidaat hield stand tegen het echte patroon');
    } else {
      for (const t of hi.treffers) {
        const etiket = t.uitgezonderd ? 'UITGEZONDERD' : (t.vrijgegeven ? 'VRIJGEGEVEN ' : 'TREFFER     ');
        console.log(`  ${etiket} ${t.soort}`);
        console.log(`    pad            ${t.pad}`);
        console.log(`    in commit      ${t.commit.slice(0, 12)}`);
        if (t.uitgezonderd) console.log(`    reden          ${t.uitgezonderd}`);
        else if (t.vrijgegeven) console.log(`    vrijgegeven    ${t.vrijgegeven}`);
        else {
          console.log(`    regels         ${t.regels.join(', ')} (${t.open_plekken} van ${t.plekken} zonder vrijgave)`);
          const b = t.blootstelling;
          console.log(`    op remote tak  ${b.op_remote_tak.length ? `JA (${b.op_remote_tak.length} takken)` : 'NEE — alleen lokaal'}`);
          console.log(`    in origin/main ${b.is_voorouder_van_origin_main ? 'JA' : 'nee'}`);
        }
      }
      console.log(`  ${echt.length} OPEN treffer(s): niet uitgezonderd en niet vrijgegeven`);
    }
  }
  console.log('');

  console.log('4 · OPLEVERARTEFACTEN — PAD, BYTES EN INHOUD');
  if (!a.artefacten.length) console.log('  geen Vibe-ZIP op het bureaublad');
  for (const z of a.artefacten) console.log(`  ${(z.bytes / 1024 / 1024).toFixed(2)} MB  ${z.pad}`);
  const ai = a.artefact_inhoud;
  if (!ai.aanwezig) {
    console.log('  er staat GEEN artefact; er is dus niets gescand — dit is geen schone uitslag');
  } else {
    console.log(`  gescande artefacten         ${ai.aanwezig} (uitpakker: ${ai.uitpakker || 'geen'})`);
    for (const u of ai.uitkomsten) {
      console.log(`  ${u.soort === 'zip' ? 'ZIP' : 'MAP'}  ${u.pad}`);
      if (u.niet_gemeten) { console.log(`       NIET GEMETEN: ${u.niet_gemeten}`); continue; }
      console.log(`       gelezen ${u.gelezen}, overgeslagen ${u.overgeslagen}, treffers ${u.treffers.length}`);
      for (const t of u.treffers) console.log(`       TREFFER  ${t.soort} op ${t.waar} — ${t.ingang}`);
    }
  }
  console.log('');

  console.log('5 · DETECTIEPROEF');
  for (const u of a.detectie.uitkomsten) console.log(`  ${u.gedetecteerd ? 'GEVONDEN ' : 'GEMIST   '} ${u.soort}`);
  console.log('');

  const blootgesteld = a.historie.treffers.filter(
    (t) => t.blootstelling.op_remote_tak.length > 0 || t.blootstelling.is_voorouder_van_origin_main,
  );
  /* DE INHOUDSTREFFERS DIE NIET ZIJN UITGEZONDERD. Een sleutel die in de
     historie ín een bronbestand geplakt stond, is zwaarder dan een
     geheimBESTAND: dat laatste staat meestal in .gitignore en is nooit
     gecommit, dit is wél gecommit. */
  const inhoudEcht = (a.historie_inhoud.treffers || []).filter((t) => !t.uitgezonderd && !t.vrijgegeven);
  const artefactEcht = a.artefact_inhoud.treffers;

  /* ==========================================================================
     HET MENSELIJKE OORDEEL, UIT HET REGISTER EN NIET UIT EEN AANNAME
     --------------------------------------------------------------------------
     Hier eindigde deze audit met: "ELK VAN HEN VRAAGT EEN OORDEEL, en de audit
     kan dat niet geven". Dat was waar en het bleef waar, want er was geen plek
     waar dat oordeel kon landen. De bestaande vrijgavemarkering staat IN de
     regel, en een regel in de HISTORIE is onveranderlijk — dus kon een
     historietreffer nooit worden afgehandeld, hoe vaak hij ook werd bekeken.

     `scripts/release/historieregister.mjs` is die plek: per combinatie van
     commit, pad en soort één oordeel, met de grond en met hoe het is gemeten.
     Vier uitslagen, en alleen `ECHT_OPEN` maakt rotatie een
     productievoorwaarde. Een treffer ZONDER oordeel blijft open — het register
     kan dus wel vrijpleiten maar niet stilzwijgend overslaan.
  ======================================================================== */
  const metOordeel = inhoudEcht.map((t) => ({ treffer: t, oordeel: oordeelBij(t) }));
  const onbeoordeeld = metOordeel.filter((x) => x.oordeel === OORDEEL.NIET_BEOORDEELD);
  const echtOpen = metOordeel.filter((x) => x.oordeel === OORDEEL.ECHT_OPEN);

  console.log('='.repeat(92));
  if (!a.detectie.ok) {
    console.log(`EINDOORDEEL = FAIL — de scan mist ${a.detectie.gemist.length} synthetisch geheim(en); zij meet dus niet wat zij beweert`);
    process.exit(1);
  }
  if (artefactEcht.length) {
    console.log(`EINDOORDEEL = BLOOTGESTELD — ${artefactEcht.length} treffer(s) IN een opleverartefact`);
    console.log('Een artefact is al verstuurd of klaar om te versturen; rotatie is een ONMIDDELLIJKE voorwaarde.');
    process.exit(1);
  }
  if (echtOpen.length) {
    /* EEN WAARDE DIE ECHT IS GEWEEST EN NOOIT IS GEROTEERD. Dit is de enige
       uitslag van het register die iets afdwingt, en §43 zegt wat: *"Wanneer
       een bestaande productiesleutel aantoonbaar is blootgesteld, markeer
       intrekking als onmiddellijke productievoorwaarde."* */
    console.log(`EINDOORDEEL = BLOOTGESTELD — ${echtOpen.length} ECHTE credentialwaarde(n) in de historie,`);
    console.log('beoordeeld als ECHT_OPEN in scripts/release/historieregister.mjs.');
    console.log('Rotatie van de betrokken sleutel is een ONMIDDELLIJKE productievoorwaarde;');
    console.log('uit de historie halen helpt niet, want die historie is gekloond.');
    for (const x of echtOpen) console.log(`  ${x.treffer.commit.slice(0, 12)}:${x.treffer.pad} — ${x.treffer.soort}`);
    process.exit(1);
  }
  if (onbeoordeeld.length) {
    const remote = onbeoordeeld.filter(
      (x) => x.treffer.blootstelling.op_remote_tak.length > 0
        || x.treffer.blootstelling.is_voorouder_van_origin_main,
    );
    /* DIT IS MET OPZET GEEN "BLOOTGESTELD". Een credentialVORM in de historie
       van een gevolgd bestand is een bevinding die een MENSELIJK oordeel
       vraagt: een toetsfixture die bewijst dat een sleutel wordt afgeschermd,
       draagt die vorm met opzet. Een poort die daar "rouleer onmiddellijk"
       van maakt, roept wolf — en dat is in dit project de duurste faalmodus.

       WAT ER IS VERANDERD: het oordeel heeft nu een plek, en deze tak is
       daarmee de uitslag "er is nog niet naar gekeken" en niet meer "hier kan
       niemand iets mee". De vorige tekst eindigde met een aanwijzing naar een
       vrijgavemarkering IN de regel; die bestaat voor een historische blob
       niet, en dat is precies waarom deze treffers rondes lang open stonden. */
    console.log(`EINDOORDEEL = ONBEOORDEELDE INHOUDSTREFFER — ${onbeoordeeld.length} credentialvorm(en) staan ÍN een`);
    console.log(`gevolgd bestand in de historie${remote.length ? `, waarvan ${remote.length} op een remote tak` : ', alle alleen lokaal'},`);
    console.log('en voor geen van hen staat er een oordeel in scripts/release/historieregister.mjs.');
    console.log('');
    for (const x of onbeoordeeld) console.log(`  ${x.treffer.commit.slice(0, 12)}:${x.treffer.pad} — ${x.treffer.soort}`);
    console.log('');
    console.log('WAT ER MOET GEBEUREN: lees de blob, stel vast of de waarde ooit ECHT is geweest,');
    console.log('en leg dat vast met een grond en met hoe het is gemeten:');
    console.log('  · SYNTHETISCH     een fixture die bewijst dat een sleutel wordt afgeschermd;');
    console.log('  · ECHT_GEROTEERD  echt geweest, inmiddels ingetrokken — met datum;');
    console.log('  · ECHT_OPEN       echt en nog geldig: rotatie is dan een productievoorwaarde.');
    console.log('Draai daarna `node scripts/release/historieoordeel.mjs`.');
    process.exit(1);
  }
  if (inhoudEcht.length) {
    /* ELKE TREFFER BEOORDEELD, EN GEEN VAN HEN ECHT_OPEN. De vormen staan nog
       in de historie — dat verandert niet en hoeft niet te veranderen — maar
       er is niets te roteren. De grond per treffer staat in het register. */
    console.log(`EINDOORDEEL = BEOORDEELD — ${inhoudEcht.length} credentialvorm(en) in de historie, alle`);
    console.log('beoordeeld in scripts/release/historieregister.mjs en geen enkele ECHT_OPEN.');
    for (const x of metOordeel) {
      console.log(`  ${x.oordeel.padEnd(16)} ${x.treffer.commit.slice(0, 12)}:${x.treffer.pad}`);
    }
    console.log('Geen rotatie nodig uit hoofde van deze treffers. De padcontrole van sectie 1');
    console.log('staat hieronder en is een andere vraag.');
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
  } else if (!a.historie_inhoud.ok) {
    console.log('EINDOORDEEL = ONVOLLEDIG — de padcontrole is schoon, maar de INHOUDSSCAN over de');
    console.log(`historie is niet gedraaid: ${a.historie_inhoud.waarom}`);
    process.exit(2);
  } else {
    console.log('EINDOORDEEL = SCHOON');
  }
}
