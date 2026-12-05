#!/usr/bin/env node
/* ============================================================================
   RELEASEBRANCH — de negen controles van §58, op de boom zoals hij nu is
   ----------------------------------------------------------------------------
     node scripts/release/releasebranch.mjs [--json]

   §58 van de opdracht: "Bereid een schone, reproduceerbare lokale
   releasebranch voor." Met negen controles, letterlijk opgesomd: geen secrets,
   geen vertrouwelijke dossiers, geen ongeautoriseerde brongegevens, geen
   interne prijsconfiguratie, geen testklanten, geen testmailadressen, geen
   lokale machinepaden, geen ongewenste debugfunctionaliteit, geen onbedoelde
   openbare beheerroutes. En: "Behoud de bestaande ontwikkelbranch. Push niets."

   DIT SCRIPT MAAKT GEEN BRANCH AAN, EN DAT IS EEN KEUZE.

   Een branch aanmaken is een git-handeling, en in deze repository werken
   meerdere sessies in tientallen werkbomen. Een script dat op eigen initiatief
   `git checkout -b` draait, verplaatst HEAD onder een andere sessie vandaan.
   Dit script CONTROLEERT dus wat er op een releasebranch zou komen te staan.
   Zonder goedkeuring gebeurt er niets onomkeerbaars — §5.

   EN HET DRUKT GEEN TAKCOMMANDO MEER AF — §17 van de Final Activation Order.
   Tot 5 december 2026 stond er onderaan een `git switch -c release/… <HEAD>`
   met een `git push origin HEAD` eronder. Dat was een TWEEDE releasebron naast
   de schone wortelcommit, en de onveilige van de twee: een tak vanaf HEAD
   draagt 23def60 en 1a48485 als voorouder. §17 vraagt één gecontroleerde
   releasebron, en dat is `scripts/release/schonebranch.mjs`, vastgesteld en
   gekeurd door `scripts/activeer.mjs`.

   WAT DE SCOPE IS. De negen controles draaien op de PUBLIEKE SET: de bestanden
   die `railpack.json` werkelijk uitlevert. Dat is niet hetzelfde als "alles in
   de repository": `data/**`, `beheer/**`, `uitvoer/**`, `api`, `docs`,
   `intelligence` en `scripts` worden door de exclude-lijst niet uitgeleverd.
   Een controle die daar geen onderscheid in maakt, meldt honderden bevindingen
   over bestanden die nooit bij een bezoeker aankomen — en dan leest niemand de
   lijst meer. De bestanden die NIET publiek zijn, worden apart gecontroleerd op
   de dingen die ook intern niet in een release horen: secrets en machinepaden.
   ========================================================================== */
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';

import { audit as secretaudit } from './secretaudit.mjs';
import { meet as classificatie } from './classificatie.mjs';
import { zonderCommentaar } from '../qa/statisch.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const ALS_JSON = argv.includes('--json');
const uit = (s = '') => { if (!ALS_JSON) console.log(s); };

/* Dit bestand noemt zelf de patronen die het zoekt. Een controle die haar
   eigen bron meeneemt, vindt altijd zichzelf — in dit project al drie keer
   voorgekomen. Daarom staat dit bestand, en elk toetsbestand, buiten de
   corpora. */
const EIGEN = 'scripts/release/releasebranch.mjs';
const isToets = (p) => /(?:^|\/)test(?:\/|$)/.test(p) || /\.test\.mjs$/.test(p);

function git(...args) {
  const r = spawnSync('git', args, { cwd: WORTEL, encoding: 'utf8' });
  return { ok: r.status === 0, uit: (r.stdout || '').trim(), fout: (r.stderr || '').trim() };
}

/* ----------------------------------------------------------------------------
   DE PUBLIEKE SET, uit railpack.json
   ----------------------------------------------------------------------------
   Dezelfde bron die de hostingconfiguratie gebruikt, en niet een eigen lijst.
   Twee lijsten die hetzelfde bedoelen, lopen uiteen.
-------------------------------------------------------------------------- */
function publiekeSet() {
  const pad = join(WORTEL, 'railpack.json');
  if (!existsSync(pad)) return { ok: false, waarom: 'railpack.json ontbreekt' };
  const cfg = JSON.parse(readFileSync(pad, 'utf8'));
  const exclude = cfg.exclude || cfg.steps?.build?.exclude || [];
  const gevolgd = git('ls-files').uit.split('\n').filter(Boolean);

  const uitgesloten = (p) => exclude.some((e) => {
    const basis = String(e).replace(/\/\*\*$/, '').replace(/\/$/, '');
    return p === basis || p.startsWith(`${basis}/`);
  });

  return {
    ok: true,
    exclude,
    publiek: gevolgd.filter((p) => !uitgesloten(p)),
    intern: gevolgd.filter(uitgesloten),
    gevolgd: gevolgd.length,
  };
}

function lees(p) {
  try {
    const vol = join(WORTEL, p);
    if (!statSync(vol).isFile()) return null;
    return readFileSync(vol, 'utf8');
  } catch { return null; }
}

/* WELKE BESTANDEN ALS TEKST WORDEN DOORZOCHT.
                                                                     ·
   `csv`, `jsonl` EN `env`-achtige vormen STAAN ER OOK IN, en dat is een
   correctie die een mutatieproef heeft afgedwongen: de eerste versie sloeg
   `.csv` over, en een geplant machinepad in `data/voorbeeld/` kwam daardoor
   ongezien door controle 7. Een CSV in een register is net zo goed tekst die
   wordt uitgeleverd als een JSON.
                                                                     ·
   Een vorm die hier NIET in staat, wordt niet doorzocht — en dat is dus een
   stille uitzondering. Vandaar de lijst op één plek, met deze toelichting. */
const TEKSTVORM = /\.(?:html|htm|js|mjs|cjs|css|json|jsonl|md|txt|csv|tsv|xml|svg|yml|yaml|conf|ini)$/i;

/* ========================================================================== */
const CONTROLES = [];
/* ELKE CONTROLE DRAAGT DE PARAGRAAF DIE ZIJ DIENT, en dat is geen etiket.
   §58 somt NEGEN voorwaarden op en die negen moeten er alle negen zijn; sinds
   er ook een controle voor §45 bij staat, is "het zijn er negen" geen geldige
   meting meer. `releasepoorten.test.mjs` telt daarom per paragraaf. Zonder dit
   veld zou een §58-controle kunnen worden vervangen door een controle over een
   ander onderwerp zonder dat het totaal verandert. */
const controle = (nr, naam, fn, paragraaf = 58, voorwaarde = true) => CONTROLES.push({
  nr, naam, fn, paragraaf, voorwaarde,
});

/* Het aantal gewijzigde of ongevolgde bestanden. Als FUNCTIE, want de
   controles worden gedefinieerd vóór de uitvoering begint en een constante
   zou hier nog leeg zijn. */
const vuilAantal = () => git('status', '--porcelain').uit.split('\n').filter(Boolean).length;

/* ------------------------------------------------------------------------ 1 */
controle(1, 'geen secrets', () => {
  /* HERGEBRUIKT DE BESTAANDE AUDIT en herhaalt haar niet. `secretaudit.mjs`
     draait vijf vragen (werkboom, historie, blootstelling, artefacten,
     detectie) en draagt een detectieproef die bewijst dat zij werkelijk
     meet. Een tweede secretscanner hier zou de eerste stil laten verouderen. */
  /* DE INHOUDSSCAN OVER DE HISTORIE WORDT HIER NIET GEDRAAID, en dat staat
     er met opzet bij in plaats van stil te blijven. Zij kost over deze
     historie 89 seconden (gemeten) en deze poort wordt per mutatieproef
     opnieuw gestart. Wat zij meet, meet `node scripts/release/secretaudit.mjs`
     wél, als eigen stap in de opleverronde. Deze controle leest de PAD-kant
     van de historie en de volledige werkboomscan; de inhoudskant van de
     historie staat in `aandacht` als een eigen uitspraak. */
  const a = secretaudit({ metHistorieInhoud: false });
  /* ========================================================================
     DE WERKBOOM WORDT HIER ECHT GESCAND, EN DAT WAS NIET ZO.
     ------------------------------------------------------------------------
     Deze controle las `a.werkboom?.treffers`. Die sleutel BESTAAT NIET:
     `audit()` geeft `historie`, `templates`, `artefacten`, `detectie`,
     `werkboom_schoon`, `commit` en `tak` terug — en `werkboom_schoon` is een
     `git status`-vraag, geen inhoudsscan. `inWerkboom` was dus ALTIJD 0 en
     `bevindingen` altijd leeg; de controle hing enkel nog aan de
     detectieproef.

     Gevonden door een onafhankelijke review op 3 december 2026, die een echt
     AWS-sleutel-ID in twee GEVOLGDE, PUBLIEKE bestanden plantte
     (`kennis/batterijveiligheid.html` en `vibe/chrome.js`). Uitkomst: deze
     controle `GOED`, alle negen op PASS, exit 0.

     `secretaudit.mjs` kijkt met opzet naar de HISTORIE en naar artefacten;
     de brede scan over de gevolgde werkboom is
     `intelligence/ops/geheimenscan.mjs`. Die werd hier alleen niet
     aangeroepen. Dat gebeurt nu wel, als los proces, omdat dat script bij het
     importeren meteen draait en zelf afsluit.

     GEEN DERDE SCANNER. Een eigen patroontabel hier zou de twee bestaande
     stil laten verouderen, en een poort die zijn eigen tabel vindt is in dit
     project zeven keer gezet.
     ====================================================================== */
  const scan = spawnSync(process.execPath, [join(WORTEL, 'intelligence', 'ops', 'geheimenscan.mjs')], {
    encoding: 'utf8', cwd: WORTEL,
  });
  const scanRegels = (scan.stdout || '').split('\n');
  const scanUitslag = scanRegels.find((r) => r.includes('UITSLAG')) || '(geen uitslagregel)';
  /* Een scan die niet heeft kunnen DRAAIEN is geen schone scan. Zonder deze
     tak zou een crash of een ontbrekend script als "nul treffers" lezen —
     precies de stille PASS die hierboven is gerepareerd. */
  const scanGedraaid = scan.status === 0 || scan.status === 1;
  const inWerkboom = scan.status === 1
    ? scanRegels.filter((r) => /^  \S.*:\d+ /.test(r)).length || 1
    : 0;
  const inHistorie = (a.historie?.treffers || []).length;
  const detectie = a.detectie?.ok === true;
  return {
    ok: scanGedraaid && inWerkboom === 0 && detectie,
    bevindingen: [
      ...(scanGedraaid ? [] : [`de werkboomscan kon niet draaien: ${scan.error?.message || `exitcode ${scan.status}`}`]),
      ...(inWerkboom === 0 ? [] : scanRegels.filter((r) => /^  \S.*:\d+ /.test(r)).map((r) => r.trim())),
    ],
    toelichting: `werkboom ${scanGedraaid ? `${inWerkboom} treffer(s) — ${scanUitslag.trim()}` : 'NIET GESCAND'}, `
      + `historie ${inHistorie} treffer(s), `
      + `detectieproef ${detectie ? 'GOED' : 'FOUT'}`,
    /* DE HISTORIE IS EEN APARTE UITSPRAAK, en zij blokkeert deze controle NIET.
       Het sleutelbestand uit commit 23def60 staat in de lokale historie en op
       geen enkele remote tak. Dat is een REDEN OM NIET TE PUSHEN, geen reden
       om de werkboom af te keuren — en het staat als blokkerende voorwaarde in
       docs/RELEASE-VOORWAARDEN.md. Historie herschrijven is een onomkeerbare
       handeling en vraagt een expliciete opdracht (§5). */
    aandacht: [
      inHistorie > 0
        ? `${inHistorie} treffer(s) in de LOKALE historie; zie docs/RELEASE-VOORWAARDEN.md — dit blokkeert een PUSH, niet deze branch`
        : null,
      /* EN DE INHOUDSKANT IS HIER NIET GEMETEN. Dat is een andere uitspraak
         dan "geen treffers", en zonder deze regel leest zij als die laatste. */
      'de INHOUDSSCAN over de historie (§43) is hier NIET GEDRAAID — zij kost 89 s; '
        + 'draai `node scripts/release/secretaudit.mjs` voor die uitspraak',
    ].filter(Boolean).join(' | ') || null,
  };
});

/* ------------------------------------------------------------------------ 2 */
controle(2, 'geen vertrouwelijke dossiers in de publieke set', (set) => {
  /* Wat vertrouwelijk is, is in dit project benoembaar: het strategisch
     dossier, de releasevoorwaarden, de reviewuitvoer en de opleveringspakketten.
     Niet omdat de inhoud geheim is, maar omdat het INTERNE stukken zijn die
     een bezoeker van de site niet hoort op te vragen. */
  const VERDACHT = [
    /^docs\//, /^uitvoer\//, /strategisch-dossier/, /RELEASE-VOORWAARDEN/,
    /^intelligence\//, /\.zip$/, /^reviews?\//,
  ];
  const gevonden = set.publiek.filter((p) => VERDACHT.some((r) => r.test(p)));
  return {
    ok: gevonden.length === 0,
    bevindingen: gevonden,
    toelichting: `${set.publiek.length} publieke bestanden doorzocht op ${VERDACHT.length} patronen`,
  };
});

/* ------------------------------------------------------------------------ 3 */
controle(3, 'geen ongeautoriseerde brongegevens in de publieke set', (set) => {
  /* DE CAPACITEITSKAART IS HET SCHERPSTE GEVAL. Haar rechten geven
     COMMERCIELE_HERPUBLICATIE en SEO_PAGINA GEWEIGERD. Een
     capaciteitskaartgegeven in een publiek bestand is dus niet "iets om naar te
     kijken" maar een licentieovertreding. Hetzelfde geldt voor de
     IBIS-kenmerken en de netbeheerderregisters die geen publiek recht dragen. */
  /* ======================================================================
     EEN GEGEVEN, NIET EEN WOORD — en dit was mijn eigen eerste fout.
     ----------------------------------------------------------------------
     De eerste versie zocht op `/capaciteitskaart/i` en vond 378 publieke
     bestanden. Allemaal onterecht: dat zijn kennispagina's en regiopagina's
     die het WOORD Capaciteitskaart gebruiken — "de netbeheerders publiceren
     een capaciteitskaart" — en dat is geen herpublicatie van een gegeven
     eruit. Een poort die op een woord matcht in plaats van op een vorm, is in
     dit project nu vier keer gezet; dit is de vierde.

     WAT WEL EEN BEVINDING IS: een GEBIEDSSTAND uit de Capaciteitskaart die
     aan een plek is gekoppeld. De vorm daarvan is gemeten en staat in
     `machineleesbareStand()`: twee richtingen (AFNAME, TERUGLEVERING) × twee
     netvlakken (MIDDENSPANNING_RNB, HOOGSPANNING_TENNET). Een publiek bestand
     dat die veldnamen draagt, draagt een gegeven en niet een woord.

     EN EEN POSTCODE MET EEN STAND ERNAAST, want dat is dezelfde uitspraak in
     een andere vorm: een viercijferige postcode met twee letters, binnen
     tachtig tekens van BEPERKT of VOL.
     ==================================================================== */
  const VERDACHT = [
    {
      patroon: /\bMIDDENSPANNING_RNB\b|\bHOOGSPANNING_TENNET\b/,
      waarom: 'een netvlak uit de Capaciteitskaart; die weigert COMMERCIELE_HERPUBLICATIE en SEO_PAGINA',
    },
    {
      patroon: /\b[1-9][0-9]{3}\s?[A-Z]{2}\b[\s\S]{0,80}?\b(?:BEPERKT|VOL|GEEN_RUIMTE)\b/,
      waarom: 'een postcode met een capaciteitsstand ernaast — dat is een gebiedsstand, geen woord',
    },
    {
      patroon: /\bibis[-_]kenmerken\.json\b/i,
      waarom: 'het IBIS-kenmerkenbestand hoort niet in de publieke set',
    },
  ];
  const bevindingen = [];
  let doorzocht = 0;
  for (const p of set.publiek) {
    if (!TEKSTVORM.test(p) || p === EIGEN || isToets(p)) continue;
    const t = lees(p);
    if (t === null) continue;
    doorzocht += 1;
    const code = /\.(?:js|mjs|cjs)$/.test(p) ? zonderCommentaar(t) : t;
    for (const v of VERDACHT) {
      if (v.patroon.test(code)) bevindingen.push(`${p}: ${v.waarom}`);
    }
  }
  return {
    ok: bevindingen.length === 0,
    bevindingen,
    toelichting: `${doorzocht} publieke tekstbestanden doorzocht op ${VERDACHT.length} GEGEVENSvormen `
      + '(niet op het woord "capaciteitskaart" — dat gaf 378 valse meldingen)',
  };
});

/* ------------------------------------------------------------------------ 4 */
controle(4, 'geen interne prijsconfiguratie in de publieke set', (set) => {
  /* DE LEKPOORT KENT DE INTERNE POSTEN BIJ NAAM, en die namen worden hier uit
     het register gelezen in plaats van overgeschreven. Een lijst van interne
     postnamen in dit bestand zou bij de eerste nieuwe post achterlopen. */
  const regpad = join(WORTEL, 'data', 'prijzen');
  let internePosten = [];
  if (existsSync(regpad)) {
    for (const naam of readdirSync(regpad)) {
      if (!naam.endsWith('.json')) continue;
      try {
        const reg = JSON.parse(readFileSync(join(regpad, naam), 'utf8'));
        internePosten.push(
          ...(reg.posten || []).filter((x) => x.zichtbaarheid === 'INTERN').map((x) => x.sleutel),
        );
      } catch { /* geen register */ }
    }
  }
  internePosten = [...new Set(internePosten)];

  const bevindingen = [];
  for (const p of set.publiek) {
    if (!TEKSTVORM.test(p) || p === EIGEN || isToets(p)) continue;
    const t = lees(p);
    if (t === null) continue;
    for (const sleutel of internePosten) {
      if (t.includes(sleutel)) bevindingen.push(`${p}: interne prijspost '${sleutel}'`);
    }
  }
  return {
    ok: bevindingen.length === 0,
    bevindingen,
    toelichting: internePosten.length
      ? `${internePosten.length} interne prijsposten uit het register gezocht`
      : 'het prijsregister draagt geen interne posten — er is niets om te zoeken',
  };
});

/* ------------------------------------------------------------------------ 5 */
controle(5, 'geen testklanten', (set) => {
  /* Een testklant is niet "een naam die ik verdacht vind" maar een naam die
     dit project zelf in fixtures gebruikt. Zij horen in toetsen en niet in
     publieke bestanden of in een register. */
  const VERDACHT = [
    /\bToetsklant\b/i, /\bTestklant\b/i, /\bProefklant\b/i,
    /\bJan\s+Jansen\b/, /\bJohn\s+Doe\b/i, /\bfoo\s*bar\b/i,
  ];
  const bevindingen = [];
  for (const p of [...set.publiek, ...set.intern.filter((x) => x.startsWith('data/'))]) {
    if (!TEKSTVORM.test(p) || p === EIGEN || isToets(p)) continue;
    const t = lees(p);
    if (t === null) continue;
    for (const r of VERDACHT) if (r.test(t)) bevindingen.push(`${p}: ${r}`);
  }
  return {
    ok: bevindingen.length === 0,
    bevindingen,
    toelichting: 'de publieke set plus de registers in data/, buiten de toetsen',
  };
});

/* ------------------------------------------------------------------------ 6 */
controle(6, 'geen testmailadressen buiten de toetsen', (set) => {
  /* RFC 2606 reserveert `.test`, `.invalid`, `.example` en `.localhost`. Zulke
     adressen HOREN in toetsen en fixtures — dat is precies waarvoor zij
     bestaan — en horen NIET in een publiek bestand of in een register, want
     daar lezen ze als een echt adres van Vibe Energy. */
  const PATROON = /[\w.+-]+@[\w.-]+\.(?:test|invalid|example|localhost)\b/gi;
  const bevindingen = [];
  for (const p of [...set.publiek, ...set.intern.filter((x) => x.startsWith('data/'))]) {
    if (!TEKSTVORM.test(p) || p === EIGEN || isToets(p)) continue;
    const t = lees(p);
    if (t === null) continue;
    const treffers = [...new Set((t.match(PATROON) || []))];
    if (treffers.length) bevindingen.push(`${p}: ${treffers.slice(0, 3).join(', ')}`);
  }
  return {
    ok: bevindingen.length === 0,
    bevindingen,
    toelichting: 'gereserveerde topniveaudomeinen uit RFC 2606, buiten de toetsen',
  };
});

/* ------------------------------------------------------------------------ 7 */
controle(7, 'geen lokale machinepaden', (set) => {
  /* DIT IS DE CONTROLE DIE HET VAAKST IETS VINDT, en zij is ook de
     onaangenaamste: een absoluut pad met een gebruikersnaam erin lekt wie de
     code heeft geschreven en waar. Het patroon staat NIET met de echte
     gebruikersnaam in dit bestand — die wordt uit de omgeving gelezen, zodat
     dit bestand zelf geen machinepad draagt. */
  const thuis = homedir();
  const gebruiker = thuis.split('/').filter(Boolean).pop() || null;
  const PATRONEN = [
    { patroon: /\/Users\/[A-Za-z0-9._-]+\//, waarom: 'een absoluut macOS-gebruikerspad' },
    { patroon: /\/home\/[A-Za-z0-9._-]+\//, waarom: 'een absoluut Linux-gebruikerspad' },
    { patroon: /[A-Z]:\\Users\\/, waarom: 'een absoluut Windows-gebruikerspad' },
    { patroon: /\/private\/tmp\/claude-\d+\//, waarom: 'een pad uit de scratchpad van deze sessie' },
    ...(gebruiker ? [{ patroon: new RegExp(`\\b${gebruiker}\\b/projects/`), waarom: 'de projectmap van deze machine' }] : []),
  ];
  const bevindingen = [];
  /* DE HELE GEVOLGDE BOOM, niet alleen de publieke set. Een machinepad in een
     script is geen lek naar een bezoeker, maar het maakt de release
     onreproduceerbaar op een andere machine — en dat is wat §58 met "schoon en
     reproduceerbaar" bedoelt. */
  for (const p of [...set.publiek, ...set.intern]) {
    if (!TEKSTVORM.test(p) || p === EIGEN || isToets(p)) continue;
    const t = lees(p);
    if (t === null) continue;
    const code = /\.(?:js|mjs|cjs)$/.test(p) ? zonderCommentaar(t) : t;
    for (const x of PATRONEN) {
      if (x.patroon.test(code)) { bevindingen.push(`${p}: ${x.waarom}`); break; }
    }
  }
  return {
    ok: bevindingen.length === 0,
    bevindingen,
    toelichting: `${PATRONEN.length} padpatronen over de hele gevolgde boom, buiten de toetsen`,
  };
});

/* ------------------------------------------------------------------------ 8 */
controle(8, 'geen ongewenste debugfunctionaliteit', (set) => {
  /* WAT HIER WEL EN NIET ONDER VALT. `console.log` in een script is geen
     debugfunctionaliteit maar de uitvoer van dat script. Wat er niet in hoort:
     een debugger die stopt, een route of vlag die extra informatie prijsgeeft,
     en een `.only` in een toetsopdracht — dat laatste maakt een suite stil
     groen omdat zij één toets draait. */
  const PATRONEN = [
    { patroon: /\bdebugger\s*;/, waarom: 'een debugger-statement' },
    { patroon: /\b(?:describe|test|it)\.only\s*\(/, waarom: 'een .only in een toets; die maakt de suite stil groen' },
    { patroon: /\bprocess\.env\.DEBUG\b/, waarom: 'een DEBUG-schakelaar' },
    { patroon: /\/api\/(?:debug|__debug)\b/, waarom: 'een debugroute' },
  ];
  const bevindingen = [];
  for (const p of [...set.publiek, ...set.intern]) {
    if (!/\.(?:js|mjs|cjs|html)$/.test(p) || p === EIGEN) continue;
    const t = lees(p);
    if (t === null) continue;
    const code = /\.(?:js|mjs|cjs)$/.test(p) ? zonderCommentaar(t) : t;
    for (const x of PATRONEN) {
      /* `.only` wordt WEL in toetsbestanden gezocht — daar hoort hij juist
         niet te staan. De andere patronen niet, want een toets die een
         debugroute NABOOTST is geen debugroute. */
      if (isToets(p) && !/only/.test(String(x.patroon))) continue;
      if (x.patroon.test(code)) { bevindingen.push(`${p}: ${x.waarom}`); break; }
    }
  }
  return { ok: bevindingen.length === 0, bevindingen, toelichting: `${PATRONEN.length} patronen over alle code` };
});

/* ------------------------------------------------------------------------ 9 */
controle(9, 'geen onbedoeld openbare beheerroutes', (set) => {
  const bevindingen = [];

  /* 9a · GEEN INTERN PAD IN DE PUBLIEKE SET. `beheer/` hoort door
     `railpack.json` te worden uitgesloten; staat het er wel in, dan is het
     beheerscherm met een URL op te vragen. */
  const beheerPubliek = set.publiek.filter((p) => p.startsWith('beheer/') || p.startsWith('api/'));
  for (const p of beheerPubliek) bevindingen.push(`${p} zit in de PUBLIEKE set`);

  /* 9b · ELKE INTERNE ROUTER HANGT ACHTER DE GRENDEL. Dit is de controle die
     het echte gat zou vinden: `app.use(pad, router)` neemt de middleware van
     een ANDERE router op datzelfde pad NIET over. Twee routers onder
     `/api/intern/beheer` waarvan er één zijn grendel binnenin heeft, levert
     een pad op dat beveiligd lijkt en open staat.

     Gemeten vorm: elke `app.use("/api/intern…", …)` moet óf een router
     meegeven die zelf de grendel gebruikt, óf `sleutelgrendel()` expliciet in
     de aanroep dragen. */
  for (const p of ['api/server.js', 'scripts/dev-server.mjs']) {
    const t = lees(p);
    if (t === null) { bevindingen.push(`${p} bestaat niet; de routecontrole kon niet draaien`); continue; }
    const code = zonderCommentaar(t);
    const regels = [...code.matchAll(/app\.(?:use|get|post|put|delete)\(\s*['"`](\/api\/intern[^'"`]*)['"`]([^;]*)/g)];
    if (!regels.length) bevindingen.push(`${p}: geen enkele /api/intern-route gevonden; is de controle nog geldig?`);
    for (const m of regels) {
      const rest = m[2];
      const heeftGrendel = /sleutelgrendel\s*\(/.test(rest)
        || /maakBeheerRoutes\s*\(/.test(rest)
        || /RAPPORT_BEHEER_SLEUTEL/.test(rest);
      if (!heeftGrendel) {
        bevindingen.push(`${p}: '${m[1]}' hangt niet aantoonbaar achter een sleutelgrendel`);
      }
    }
  }
  return {
    ok: bevindingen.length === 0,
    bevindingen,
    toelichting: `${beheerPubliek.length} beheerpad(en) publiek; de /api/intern-routes van twee servers nagelopen`,
  };
});

/* ----------------------------------------------------------------------- 10 */
controle(10, 'elk gevolgd bestand heeft precies één classificatie', () => {
  /* ==========================================================================
     DIT IS EEN ANDERE NOEMER DAN DE NEGEN HIERBOVEN, en dat is de hele reden
     dat deze controle bestaat.

     Controle 2 t/m 9 draaien op `set.publiek`: de bestanden die `railpack.json`
     werkelijk UITLEVERT. Dat is de juiste noemer voor de vraag "wat komt er
     bij een bezoeker aan". Het is de VERKEERDE noemer voor §45, die vraagt
     "welke onderdelen zijn geschikt voor de publieke website-REPOSITORY" —
     want `docs/**` valt in `set.intern` en wordt daardoor door geen van de
     negen ooit beoordeeld, terwijl de repository zelf publiek is.

     De classificatie leest daarom `git ls-files` als noemer en de negen
     categorieën uit §45 van de opdracht. Zij scant geen geheimen: dat doen
     `geheimenscan.mjs` en `secretaudit.mjs`, en een derde tabel hier zou de
     zwakste van de drie worden.
     ====================================================================== */
  const r = classificatie();
  const bevindingen = [
    ...(r.categorieen.ok ? [] : [`de categorieën zijn NIET GEMETEN: ${r.categorieen.waarom}`]),
    ...r.ongeclassificeerd.slice(0, 20).map((p) => `zonder §45-categorie: ${p}`),
    ...r.categorieen_zonder_regel.map((n) => `§45 noemt '${n}' en de toewijzing kent die categorie niet`),
    ...r.regels_met_vreemde_categorie.map((n) => `de toewijzing kent '${n}' en §45 noemt die niet`),
    ...r.dode_regels.map((d) => `regel zonder dekking en zonder vangnet: ${d}`),
    ...r.vangnet_geraakt.map((d) => `een pad dat er nooit hoort te staan, staat er: ${d}`),
  ];
  return {
    ok: r.ok,
    bevindingen,
    toelichting: `${r.gevolgd} gevolgde bestanden over ${r.categorieen.namen.length} §45-categorieën; `
      + `${r.niet_geschikt_en_gevolgd.length} niet geschikt voor een publieke repository`,
    /* DE PUSHKANT IS EEN EIGEN UITSPRAAK EN BLOKKEERT DEZE CONTROLE NIET.
       §45 zegt "Push geen vertrouwelijke gegevens"; dat is een regel over een
       HANDELING die dit script niet uitvoert. Wat het wél kan, is het getal
       noemen. Is er geen origin/main, dan staat daar NIET GEMETEN. */
    aandacht: r.origin_main_gemeten
      ? `${r.niet_geschikt_en_gevolgd.length} bestand(en) horen niet in een publieke repository, `
        + `waarvan ${r.niet_geschikt_en_gepusht.length} AL op origin/main staan — `
        + `de overige ${r.niet_geschikt_en_gevolgd.length - r.niet_geschikt_en_gepusht.length} zijn nog niet gepusht. `
        + 'Draai `node scripts/release/classificatie.mjs` voor de volledige lijst'
      : 'de pushkant van §45 is NIET GEMETEN: er is geen origin/main in deze werkboom',
  };
}, 45, false);

/* ----------------------------------------------------------------------- 11 */
/**
 * Het REPRODUCEERBAARHEIDSMANIFEST van de voorbereide releasebranch.
 *
 * `git ls-files -s` geeft per gevolgd bestand de BLOB-SHA zoals git die
 * kent — dus de inhoud, niet de tijd en niet de rechten. Een hash over die
 * gesorteerde lijst is de identiteit van wat er op de branch zou komen te
 * staan, en die is door iedereen met dezelfde commit na te rekenen.
 */
export function reproduceerbaarheid({ wortel = WORTEL } = {}) {
  const sha = git('rev-parse', 'HEAD').uit;
  const ruw = git('ls-files', '-s');
  if (!ruw.ok) return { ok: false, waarom: `git ls-files -s faalde: ${ruw.fout}` };
  const regels = ruw.uit.split('\n').filter(Boolean).map((r) => {
    /* `<rechten> <blob> <stage>\t<pad>` */
    const m = r.match(/^\d+\s+([0-9a-f]+)\s+\d+\t(.+)$/);
    return m ? { blob: m[1], pad: m[2] } : null;
  }).filter(Boolean);
  if (regels.length !== ruw.uit.split('\n').filter(Boolean).length) {
    return { ok: false, waarom: 'niet elke regel van git ls-files -s is te lezen' };
  }
  const gesorteerd = [...regels].sort((a, b) => a.pad.localeCompare(b.pad));
  const h = createHash('sha256');
  for (const r of gesorteerd) h.update(`${r.blob} ${r.pad}\n`);
  return {
    ok: true,
    sha,
    bestanden: gesorteerd.length,
    boomhash: h.digest('hex'),
    wortel,
  };
}

controle(11, 'de voorbereiding is reproduceerbaar', () => {
  /* ==========================================================================
     §58 VRAAGT EEN SCHONE, REPRODUCEERBARE LOKALE RELEASEBRANCH. Dit script
     maakt die branch met opzet niet — er werken meerdere sessies in deze
     repository en `git switch -c` verplaatst HEAD onder een andere sessie
     vandaan — en `releasepoorten.test.mjs` eist zelfs dat het geen enkele
     git-SCHRIJFactie bevat. Daarmee bleef "reproduceerbaar" een woord zonder
     meting: het script drukte een commando af en verder niets.

     WAT REPRODUCEERBAARHEID HIER BETEKENT, zonder één git-schrijfactie: de
     INHOUD die op die branch zou komen te staan, is eenduidig vast te leggen
     en door iedereen na te rekenen. Dat is precies wat een manifest doet —
     dezelfde oplossing die §79 voor de ZIP gebruikt, waar de identiteit van
     het pakket de commit-SHA plus een hash per bestand is.

     TWEE KEER METEN MOET HETZELFDE GEVEN. Een manifest dat per run verandert,
     legt niets vast; daarom wordt hij hier twee keer berekend en vergeleken.

     EEN VUILE WERKBOOM BLOKKEERT DEZE CONTROLE NIET, en dat is een keuze met
     een reden. De branch zou uit de COMMIT komen (`git switch -c <naam>
     <sha>`), niet uit de werkboom; ongecommitteerd werk komt er dus niet in.
     Maar §58 zegt SCHOON, dus het aantal gewijzigde bestanden staat in
     `aandacht` — met de mededeling dat wat daar staat niet meegaat.
     ====================================================================== */
  const a = reproduceerbaarheid();
  if (!a.ok) return { ok: false, bevindingen: [a.waarom], toelichting: 'het manifest is niet te maken' };
  const b = reproduceerbaarheid();
  const bevindingen = [];
  if (a.boomhash !== b.boomhash) {
    bevindingen.push('twee metingen van hetzelfde manifest geven een andere hash; dan legt hij niets vast');
  }
  if (!/^[0-9a-f]{40}$/.test(a.sha)) {
    bevindingen.push(`HEAD levert geen volledige SHA op: '${a.sha}'`);
  }
  if (a.bestanden < 100) {
    bevindingen.push(`het manifest draagt ${a.bestanden} bestanden; een manifest over een lege set legt niets vast`);
  }
  return {
    ok: bevindingen.length === 0,
    bevindingen,
    toelichting: `manifest over ${a.bestanden} gevolgde bestanden, boomhash ${a.boomhash.slice(0, 16)}… `
      + `op commit ${a.sha.slice(0, 12)} — twee metingen gelijk`,
    aandacht: vuilAantal() > 0
      ? `${vuilAantal()} gewijzigd(e) of ongevolgd(e) bestand(en) in de werkboom. §58 zegt SCHOON; `
        + 'de branch zou uit de COMMIT komen, dus dat werk gaat er NIET in mee — maar het is ook '
        + 'niet gereproduceerd'
      : null,
    manifest: { sha: a.sha, bestanden: a.bestanden, boomhash: a.boomhash },
  };
}, 58, false);

/* ========================================================================== */
uit('='.repeat(92));
uit('RELEASEBRANCH — de negen controles van §58, plus de §45-classificatie');
uit('='.repeat(92));
uit('');

const set = publiekeSet();
if (!set.ok) {
  uit(`FOUT  de publieke set kon niet worden bepaald: ${set.waarom}`);
  process.exit(1);
}

const tak = git('rev-parse', '--abbrev-ref', 'HEAD').uit;
const sha = git('rev-parse', '--short', 'HEAD').uit;
const vuil = git('status', '--porcelain').uit.split('\n').filter(Boolean);

uit(`tak            ${tak}`);
uit(`HEAD           ${sha}`);
uit(`gevolgd        ${set.gevolgd} bestanden — ${set.publiek.length} publiek, ${set.intern.length} intern`);
uit(`werkboom       ${vuil.length} gewijzigd(e) of ongevolgd(e) bestand(en)`);
uit('');

const uitkomsten = [];
for (const c of CONTROLES) {
  let r;
  try { r = c.fn(set); } catch (e) { r = { ok: false, bevindingen: [e.message], toelichting: 'de controle viel om' }; }
  uitkomsten.push({
    nr: c.nr, naam: c.naam, paragraaf: c.paragraaf, voorwaarde: c.voorwaarde, ...r,
  });
  uit(`${r.ok ? 'GOED' : 'FOUT'}  ${String(c.nr).padStart(2)} · §${c.paragraaf} · ${c.naam}`);
  uit(`         ${r.toelichting}`);
  if (r.aandacht) uit(`         LET OP: ${r.aandacht}`);
  for (const b of (r.bevindingen || []).slice(0, 12)) uit(`         ✖ ${b}`);
  if ((r.bevindingen || []).length > 12) uit(`         … en ${r.bevindingen.length - 12} meer`);
}

const goed = uitkomsten.filter((r) => r.ok).length;
uit('');
uit('='.repeat(92));
uit(`CONTROLES GOED ${goed}/${CONTROLES.length}`);
uit('');
uit('WAT DIT SCRIPT NIET HEEFT GEDAAN, met opzet:');
uit('  · er is GEEN branch aangemaakt, geen commit gemaakt en niets gepusht;');
uit('  · de bestaande ontwikkelbranch is niet aangeraakt (§58);');
uit('  · de git-historie is niet herschreven.');
uit('');
if (goed === CONTROLES.length) {
  /* ==========================================================================
     ER STAAT HIER GEEN `git switch -c` MEER, EN DAT IS §17.
     --------------------------------------------------------------------------
     Hier stond:  git switch -c release/vibe-acquisition-<datum> <HEAD-sha>
     met daaronder een uitgecommentarieerde `git push origin HEAD`.

     Die instructie sprak docs/RELEASE-VOORWAARDEN.md tegen, en dat document
     zegt zelf waarom, met zoveel woorden: *"Een `git switch -c` vanaf HEAD zou
     die twee commits WEL meenemen — zij zijn voorouders."* Dat zijn 23def60
     (V7, een beheersleutel) en 1a48485 (V12, 26 pandadressen). Deze negen
     controles meten de BOOM; zij zeggen niets over de HISTORIE die een tak
     vanaf HEAD meeneemt, en toch drukte deze poort het commando af dat die
     historie tot releasebron maakte.

     §17 vraagt één gecontroleerde releasebron. Die staat in
     `scripts/release/schonebranch.mjs` — een wortelcommit zonder ouder — en
     `scripts/activeer.mjs` stelt hem vast, keurt hem, en meet of alle
     definitieve wijzigingen erin zitten.
     ======================================================================== */
  uit('DE RELEASEBRON IS NIET DEZE TAK, en dat is met opzet.');
  uit('');
  uit('  Deze negen controles meten de BOOM van de huidige commit. Zij zeggen NIETS');
  uit('  over de HISTORIE: een tak vanaf HEAD neemt 23def60 (V7, een beheersleutel) en');
  uit('  1a48485 (V12, 26 pandadressen) mee, want dat zijn voorouders.');
  uit('');
  uit('  DE ENE GECONTROLEERDE RELEASEBRON (§17) is de wortelcommit zonder ouder:');
  uit('      node scripts/release/schonebranch.mjs        bouwen en keuren');
  uit('      node scripts/activeer.mjs                    vaststellen, keuren, drift meten');
  uit('');
  uit(`  De boom van ${sha} gaat daar in als INHOUD; de commit die eruit komt heeft`);
  uit('  geen ouder en draagt dus geen enkele voorouder van deze tak.');
  uit('');
  uit('  LET OP: docs/RELEASE-VOORWAARDEN.md draagt blokkerende voorwaarden voor een');
  uit('  PUSH die buiten deze negen controles vallen. Lees die eerst.');
} else {
  uit('Er is nog geen branch voor te bereiden: los eerst de bevindingen hierboven op.');
}
uit(`EINDOORDEEL RELEASEBRANCH = ${goed === CONTROLES.length ? 'PASS' : 'FAIL'}`);
uit('='.repeat(92));

if (ALS_JSON) {
  console.log(JSON.stringify({
    tak, sha, vuil: vuil.length, publiek: set.publiek.length, intern: set.intern.length,
    controles: uitkomsten, goed, totaal: CONTROLES.length,
    oordeel: goed === CONTROLES.length ? 'PASS' : 'FAIL',
  }, null, 2));
}

process.exit(goed === CONTROLES.length ? 0 : 1);
