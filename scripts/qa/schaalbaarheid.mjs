#!/usr/bin/env node
/* ============================================================================
   SCHAALBAARHEID — de twaalf onderdelen van §65, met de acht grootheden
   ----------------------------------------------------------------------------
     node scripts/qa/schaalbaarheid.mjs [--poort <nr>] [--json] [--licht]

   ZONDER `--poort` VRAAGT ZIJ HET BESTURINGSSYSTEEM EEN VRIJE POORT. Dat is
   geen gemak: er draaien ongeveer vijfenvijftig werkbomen van deze repository
   op deze machine, en een vaste poort betekent dat twee proeven elkaars server
   meten. `--poort` blijft een VERZOEK en geen bevel — zie `kiesPoort()`.

   §65 noemt TWAALF onderdelen die onder gecontroleerde lokale belasting moeten
   worden getest, en ACHT grootheden die per onderdeel moeten worden gemeten:
   gemiddelde verwerkingstijd, P50, P90, P95, foutpercentage, geheugengebruik,
   opslaggebruik en herstelgedrag. En één harde grens: *"Voer geen
   ongeautoriseerde belastingstests uit op externe bronnen."*

   DIE GRENS BEPAALT DE HELE OPZET. De rapportageketen praat met PDOK, de 3DBAG
   en PVGIS, en die hebben snelheidsgrenzen die wij niet kennen. Veertig
   rapportages in een minuut hier zijn dus veertig keer vijf verzoeken naar
   drie overheidsdiensten. Daarom:

     · de aantallen zijn KLEIN en instelbaar; `--licht` halveert ze nog eens;
     · onderdelen die NIET naar buiten gaan (adresoplossing uit de cache,
       portefeuilleverwerking, de wachtrij, de Authority-producten) worden
       zwaarder belast dan onderdelen die dat wel doen;
     · per onderdeel staat in de uitvoer hoeveel verzoeken naar buiten zijn
       gegaan, zodat de lezer weet wat deze proef bij derden heeft gekost.

   WAT DEZE PROEF NIET MEET, en dat staat ook in de uitvoer: productie. Een
   doorzet op één machine met een lokale opslag zegt niets over een uitrol met
   meerdere processen, een echte netwerklatentie en de snelheidsgrenzen van de
   bronnen.

   DE PROEF MEET HAAR EIGEN SERVER, EN DAT MOEST WORDEN AFGEDWONGEN. Gemeten op
   5 december 2026 met een vreemde server op de gevraagde poort: onze eigen
   ontwikkelserver kreeg EADDRINUSE en stierf, `wachtTotLuistert()` vroeg `/`,
   kreeg 200 van die VREEMDE server en de proef liep door — exitcode 0, een
   dossier op schijf met `GEMETEN 4/12`, p50/p90/p95 over tien geografische
   queries die een ander proces had geantwoord, en nergens een woord dat de
   gemeten server niet de onze was. Zie `kiesPoort()` en `wachtTotLuistert()`.

   HET GEHEUGEN WORDT TWEEMAAL GEMETEN, en het eerste getal is met opzet een
   ONDERGRENS. `ps -o rss= -p <pid>` op de PID die dit script zelf heeft
   gestart, geeft het eigen serverproces; de PDF-stap start daar een browser
   ONDER, en die kinderen zitten in dat getal niet. De tweede grootheid telt de
   hele procesboom onder diezelfde PID. Nooit op patroon: er draaien tientallen
   werkbomen van deze repository op deze machine.
   ========================================================================== */
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import {
  mkdtempSync, mkdirSync, readdirSync, statSync, existsSync, readFileSync, writeFileSync,
} from 'node:fs';
import { join, dirname, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

/* DE PROFIELLAAG WORDT GELEZEN EN NIET AANGEROEPEN. Onderdeel 2 moet kunnen
   zeggen WELKE weg de gebiedsrapportage heeft gelopen; dat is dezelfde
   voorwaarde die `scripts/rapport/engine.mjs` hanteert. Deze drie lezers zijn
   synchroon en raken geen netwerk. */
import { lees as leesGebiedsprofiel } from '../rapport/gebiedsprofielen/opslag.mjs';
import { voorRapportage as profielVoorRapportage } from '../rapport/gebiedsprofielen/profiel.mjs';
import { maakGebied } from '../rapport/gebieden/entiteiten.mjs';
import { STATUS as BRONSTATUS } from '../rapport/bronnen.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const vlag = (n, d) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };
const ALS_JSON = argv.includes('--json');
const LICHT = argv.includes('--licht');
const GEDULD_MS = Number(vlag('geduld', 300000));

const uit = (s = '') => { if (!ALS_JSON) console.log(s); };
const nf = (n, d = 0) => (n === null || n === undefined || Number.isNaN(n)
  ? '—'
  : new Intl.NumberFormat('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n));
const wacht = (ms) => new Promise((k) => { setTimeout(k, ms); });
const schaal = (n) => Math.max(1, LICHT ? Math.ceil(n / 2) : n);

/* ----------------------------------------------------------------------------
   DE ACHT GROOTHEDEN
   ----------------------------------------------------------------------------
   P95 STAAT ER EXPLICIET BIJ, en dat is geen detail: de bestaande
   `belastingproef.mjs` rapporteert p50, p90 en p99. §65 vraagt P95, en het
   verschil tussen p90 en p99 is bij kleine aantallen groot — bij tien metingen
   IS p99 de hoogste waarde. Daarom staat het aantal metingen altijd bij het
   kwantiel: een p95 over tien metingen is de negende waarde en niet een
   percentiel.

   DE GRENS VAN TWINTIG WAS DE VERKEERDE VRAAG, en zij viel precies weg waar
   zij nodig was. Hier hing het voorbehoud aan `n < 20`, terwijl onderdeel 4 op
   exact twintig draait: bij n=20 gaf `q(0,95)` de NEGENTIENDE van twintig
   waarden en verdween de waarschuwing. Gemeten op de functie zelf, met de
   bron onveranderd uitgevoerd:

     n=19  p95 = de 19e van 19  · voorbehoud aanwezig
     n=20  p95 = de 19e van 20  · voorbehoud WEG
     n=21  p95 = de 20e van 21  · voorbehoud WEG

   DE WERKELIJKE VRAAG IS NIET HOEVEEL METINGEN ER ZIJN maar WAT `q()`
   teruggeeft, en dat is bij elk eindig aantal een POSITIE in de gesorteerde
   reeks. Daarom draagt elk kwantiel nu zijn eigen positie — 'de 19e van 20' —
   en staat het voorbehoud er altijd bij, met `n` erin. Zo kan 'p95' niet meer
   zonder `n` en zonder positie in een dossier staan.
-------------------------------------------------------------------------- */
function grootheden(waarden, { fouten = 0, geweigerd = 0, totaal = null } = {}) {
  const n = waarden.length;
  const alle = totaal ?? (n + fouten + geweigerd);
  /* ──────────── EEN GEMOTIVEERDE WEIGERING IS GEEN FOUT ────────────────────
     GEMETEN OP 5 DECEMBER 2026. Onderdeel 2 meldde `foutpercentage 33,3 %`
     terwijl geen enkele keten had gefaald: Land van Cuijk heeft geen
     gebiedsprofiel, de keten liep de telweg en gaf ONVOLDOENDE_DATA — een
     eindstand die `AFGEROND` hieronder zelf als afgerond erkent en die de
     aanvrager met een REDEN te zien krijgt ("Wij kunnen hier geen rapportage
     van maken"). Dat is de keten die werkt, niet de keten die stuk is.

     Dit is dezelfde vorm die onderdeel 3 al had opgelost: daar wordt een 413
     van het plafond APART geteld met de toelichting "GEEN FOUT VAN DE KETEN".
     Onderdeel 1, 2 en 10 telden hun weigeringen nog wél als fout, en dan staat
     er een foutpercentage in het dossier dat over iets anders gaat.

     DRIE UITKOMSTEN DUS, en zij zijn niet samen te voegen:
       geslaagd   GEREED — er ligt een rapportage
       geweigerd  ONVOLDOENDE_DATA — de keten zegt met een reden dat het niet kan
       fouten     MISLUKT of TIJD_OP — de keten kwam er niet uit
     `foutpercentage` gaat over de derde groep; `weigeringspercentage` over de
     tweede. Beide staan in de uitvoer, dus er wordt niets weggepoetst — het
     wordt alleen niet meer onder één noemer gelegd.
  ------------------------------------------------------------------------- */
  const pct = (x) => (alle ? Number(((x / alle) * 100).toFixed(1)) : null);
  if (!n) {
    return {
      n: 0, totaal: alle, gemiddelde: null, p50: null, p90: null, p95: null,
      laagste: null, hoogste: null, kwantielposities: null,
      fouten,
      geweigerd,
      foutpercentage: pct(fouten),
      weigeringspercentage: pct(geweigerd),
      waarschuwing: `geen enkele geslaagde meting van de ${alle} pogingen `
        + `(${fouten} fout, ${geweigerd} gemotiveerd geweigerd); er is dus geen gemiddelde, `
        + 'geen p50, geen p90 en geen p95 over deze eenheid',
    };
  }
  const s = [...waarden].sort((a, b) => a - b);
  /* DE INDEX IS DE GROOTHEID. `q()` geeft een waarde, `plek()` geeft de
     HOEVEELSTE van `n` die waarde is — één formule, twee uitkomsten, zodat de
     positie niet naast de waarde kan gaan afwijken. */
  const index = (p) => Math.min(n - 1, Math.ceil(n * p) - 1);
  const q = (p) => s[index(p)];
  const plek = (p) => `de ${index(p) + 1}e van ${n}`;
  return {
    n,
    totaal: alle,
    gemiddelde: Math.round(s.reduce((a, b) => a + b, 0) / n),
    p50: q(0.5),
    p90: q(0.9),
    p95: q(0.95),
    laagste: s[0],
    hoogste: s[s.length - 1],
    /* WAT ELK KWANTIEL WERKELIJK IS. Zonder dit leest 'p95 = 4.200 ms' als een
       statistische uitspraak terwijl het de negentiende van twintig waarden is. */
    kwantielposities: { p50: plek(0.5), p90: plek(0.9), p95: plek(0.95) },
    fouten,
    geweigerd,
    foutpercentage: pct(fouten) ?? 0,
    weigeringspercentage: pct(geweigerd) ?? 0,
    /* HET VOORBEHOUD HANGT AAN DE VORM EN NIET AAN EEN AANTAL. Een kwantiel uit
       `q()` is bij elk eindig aantal een POSITIE in de reeks; bij twintig
       metingen is dat niet minder waar dan bij tien. */
    waarschuwing: `${n} metingen — p90 en p95 zijn hier een POSITIE in de reeks, geen percentiel `
      + `(p95 is ${plek(0.95)})`,
  };
}

/* ----------------------------------------------------------------------------
   GEHEUGEN EN OPSLAG — TWEE GROOTHEDEN, EN DE EERSTE IS EEN ONDERGRENS
   ----------------------------------------------------------------------------
   `rssKb()` vraagt het RSS van ÉÉN proces: de PID die dit script zelf heeft
   gestart. Dat getal is nuttig en het is GEEN piek van de proef. De PDF-stap
   (`api/rapport/index.js` → `scripts/rapport/pdf.mjs`) start een eigen browser
   als KINDPROCES van die server, en die kinderen zitten in dat getal niet.

   GEMETEN OP DEZE OPSTELLING, 3 december 2026, zes bemonsteringen per 400 ms
   over één proef, met negen andere sessies op de machine:

     het serverproces alleen     964 MB
     de hele procesboom        1.754 MB
     buiten de meting            789 MB in elf browserprocessen — 45 %

   Dat eerste getal stond in de uitvoer afgedrukt als "PIEK ... MB tijdens de
   proef". Een ondergrens die zich een piek noemt, is erger dan geen getal: hij
   leest als een plafond.

   DAAROM TWEE GROOTHEDEN MET ELK EEN EIGEN NAAM:

     ONDERGRENS  het RSS van het serverproces alleen (`rssKb`)
     PIEK        de som over de procesboom ONDER die PID (`boomOnder`)

   De boom komt uit één `ps`-lijst met pid, ouder-pid en rss, waarna er van de
   eigen PID naar beneden wordt gewandeld. Nooit een zoekopdracht op een
   procesnaam: er draaien tientallen werkbomen van deze repository op deze
   machine, en een naam treft ze allemaal.

   OOK DE BOOMWAARDE IS BEMONSTERD EN NIET CONTINU. Zij is de hoogste van `n`
   momentopnamen; een piek tussen twee momentopnamen is niet gezien. Het aantal
   bemonsteringen staat daarom bij beide getallen, en de bemonstering gebruikt
   `spawn` en niet `spawnSync` — een synchrone `ps` elke halve seconde zou de
   gebeurtenislus van deze proef blokkeren en dus de tijdmetingen vervuilen.

   DE BEMONSTERING KOST ZELF IETS: één `ps` per `--bemonstering` milliseconden,
   standaard 500. Dat is de afweging die hier is gemaakt — een browser leeft per
   PDF maar enkele seconden, dus een ruimere tussentijd mist precies de piek
   waar dit om gaat. Wie de proef op een drukke machine draait, kan de
   tussentijd verruimen; het gekozen getal staat in het dossier.
-------------------------------------------------------------------------- */
function rssKb(pid) {
  if (!pid) return null;
  /* ALLEEN DEZE PID — de PID van het kindproces dat dit script zelf heeft
     gestart. Nooit een zoekopdracht op een procesnaam. */
  const r = spawnSync('ps', ['-o', 'rss=', '-p', String(pid)], { encoding: 'utf8' });
  const n = Number((r.stdout || '').trim().split('\n').pop());
  return Number.isFinite(n) && n > 0 ? n : null;
}

/* ----------------------------------------------------------------------------
   DE SYNCHRONE MOMENTOPNAME — VOOR EEN ONDERDEEL DAT DE LUS BLOKKEERT
   ----------------------------------------------------------------------------
   GEMETEN OP 5 DECEMBER 2026, over een volle ronde: ZEVEN van de twaalf
   onderdelen kregen `geheugen_boom_piek_mb: null` met
   `geheugen_boom_bemonsteringen: 0`. Twee daarvan — 7 (scheduler) en 12
   (Authority-producten) — draaien seconden lang en starten zware
   kindprocessen; onderdeel 7 kostte 1.812 ms per cyclus maal drie, onderdeel
   12 bijna 800 ms per bouw maal twee.

   DE OORZAAK IS DE BEMONSTERAAR ZELF. `bemonsterGeheugen()` is een
   async-lus; die draait alleen als de gebeurtenislus vrij is. Onderdeel 7 en
   12 gebruiken `spawnSync`, en dat zet de lus volledig stil. De bemonsteraar
   komt dus niet één keer aan de beurt, en `null` las in het dossier als "hier
   is geen geheugen" in plaats van "hier is niet gemeten".

   DE OPLOSSING IS NIET MEER BEMONSTEREN. Een synchrone `ps` elke halve
   seconde zou de tijdmetingen vervuilen — dat staat in de kop bij `rssKb` en
   het klopt nog. Er komt daarom één SYNCHRONE momentopname van de hele
   procesboom op de ONDERDEELGRENS, en die draagt een eigen naam:

     geheugen_boom_piek_mb         bemonsterd TIJDENS het onderdeel (of null)
     geheugen_boom_grens_mb        één momentopname NA het onderdeel
     geheugen_boom_grootheid       welke van de twee er is, en waarom

   Twee getallen met elk een eigen naam, net als `ONDERGRENS` en `PIEK` bij het
   herstelgedrag. Een momentopname op de grens is geen piek en mag zich niet
   zo noemen: het zware moment van een onderdeel kan ervóór liggen.
-------------------------------------------------------------------------- */
function psLijstSynchroon() {
  const r = spawnSync('ps', ['-eo', 'pid=,ppid=,rss=,ucomm='], { encoding: 'utf8' });
  return r.stdout || null;
}

/** De procestabel, asynchroon opgehaald. `null` als `ps` niet antwoordde. */
function psLijst() {
  return new Promise((klaar) => {
    let tekst = '';
    /* `ucomm` en niet `comm`: `comm` geeft het VOLLEDIGE pad van het
       uitvoerbare bestand, en dat kan een thuismap bevatten. Zo'n pad hoort
       niet in een dossier dat in de repository belandt. */
    const p = spawn('ps', ['-eo', 'pid=,ppid=,rss=,ucomm='], { stdio: ['ignore', 'pipe', 'ignore'] });
    p.stdout.on('data', (d) => { tekst += d; });
    p.on('error', () => klaar(null));
    p.on('close', () => klaar(tekst));
  });
}

/** pid → { ppid, rssKb, naam }, uit de uitvoer van `psLijst()`. */
function ontleedPs(tekst) {
  const tabel = new Map();
  for (const regel of String(tekst || '').split('\n')) {
    const m = /^\s*(\d+)\s+(\d+)\s+(\d+)\s*(.*?)\s*$/.exec(regel);
    if (!m) continue;
    const kb = Number(m[3]);
    tabel.set(Number(m[1]), {
      ppid: Number(m[2]),
      rssKb: Number.isFinite(kb) ? kb : 0,
      /* Alleen de korte naam, nooit een pad. */
      naam: m[4] ? basename(m[4]) : 'onbekend',
    });
  }
  return tabel;
}

/**
 * De procesboom onder één PID, de wortel zelf meegerekend.
 *
 * Een lege lijst betekent dat die PID niet in de tabel staat — dat is een
 * dood of nooit gestart proces, en dat is iets anders dan nul kilobyte.
 */
function boomOnder(wortelPid, tabel) {
  if (!tabel || !wortelPid || !tabel.has(wortelPid)) return [];
  const kinderen = new Map();
  for (const [pid, p] of tabel) {
    if (!kinderen.has(p.ppid)) kinderen.set(p.ppid, []);
    kinderen.get(p.ppid).push(pid);
  }
  const uitkomst = [];
  const gezien = new Set();
  const stapel = [wortelPid];
  while (stapel.length) {
    const pid = stapel.pop();
    if (gezien.has(pid)) continue;
    gezien.add(pid);
    const p = tabel.get(pid);
    if (!p) continue;
    uitkomst.push({ pid, ppid: p.ppid, rss_kb: p.rssKb, naam: p.naam });
    for (const k of kinderen.get(pid) || []) stapel.push(k);
  }
  return uitkomst;
}

/* De bemonstering van beide grootheden over DEZELFDE momentopnamen. `venster`
   is de bemonstering binnen één onderdeel; `null` betekent dat er op dit moment
   geen onderdeel loopt. */
const BEMONSTERING_MS = Math.max(100, Number(vlag('bemonstering', 500)) || 500);
const geheugen = {
  n: 0, piekEigenKb: 0, piekBoomKb: 0, zwaarsteBoom: [], zonderAntwoord: 0,
  /* De hoogste SYNCHRONE momentopname op een onderdeelgrens. Aparte sleutel,
     want hij komt uit een andere bron dan `piekBoomKb` en mag die niet stil
     optillen. Zie de kop bij `psLijstSynchroon()`. */
  piekBoomGrensKb: 0,
};
let venster = null;
let bemonsteren = false;
const nieuwVenster = () => ({ n: 0, piekEigenKb: 0, piekBoomKb: 0 });

async function bemonsterGeheugen(pid) {
  while (bemonsteren) {
    const tabel = ontleedPs(await psLijst());
    const boom = boomOnder(pid, tabel);
    if (boom.length) {
      const eigen = tabel.get(pid).rssKb;
      const boomKb = boom.reduce((a, p) => a + p.rss_kb, 0);
      geheugen.n += 1;
      geheugen.piekEigenKb = Math.max(geheugen.piekEigenKb, eigen);
      if (boomKb > geheugen.piekBoomKb) {
        geheugen.piekBoomKb = boomKb;
        geheugen.zwaarsteBoom = [...boom].sort((a, b) => b.rss_kb - a.rss_kb).slice(0, 15);
      }
      if (venster) {
        venster.n += 1;
        venster.piekEigenKb = Math.max(venster.piekEigenKb, eigen);
        venster.piekBoomKb = Math.max(venster.piekBoomKb, boomKb);
      }
    } else {
      geheugen.zonderAntwoord += 1;
    }
    await wacht(BEMONSTERING_MS);
  }
}

function mapBytes(wortel) {
  let bytes = 0;
  let bestanden = 0;
  if (!existsSync(wortel)) return { bytes, bestanden };
  const loop = (m) => {
    for (const naam of readdirSync(m)) {
      const vol = join(m, naam);
      const st = statSync(vol);
      if (st.isDirectory()) loop(vol);
      else { bytes += st.size; bestanden += 1; }
    }
  };
  loop(wortel);
  return { bytes, bestanden };
}

/* ----------------------------------------------------------------------------
   DE POORT — EEN VERZOEK, GEEN BEVEL
   ----------------------------------------------------------------------------
   HIER STOND `Number(vlag('poort', 4250))` EN DAARMEE WAS DE POORT EEN AANNAME.
   Op deze machine draaien ongeveer vijfenvijftig werkbomen van deze
   repository, en `scripts/qa/test/schaalbaarheid.test.mjs` vroeg altijd
   dezelfde 4299. Twee proeven naast elkaar vragen dan dezelfde poort, en wat
   er dan gebeurt is GEMETEN op 5 december 2026 met een vreemde server op die
   poort:

     onze eigen ontwikkelserver          EADDRINUSE, proces weg
     `wachtTotLuistert()` vroeg `/`      200 — van de VREEMDE server
     de proef                            liep door, exitcode 0
     het dossier                         `GEMETEN 4/12`, basis 127.0.0.1:<bezet>
     onderdeel 4                         n=10 met p50/p90/p95 van een ander proces
     onderdeel 3, 5, 6 en 8              `geen beheersleutel` — want die schreef
                                         de vreemde server in ZIJN opslagmap
     geheugen bij de start               null — onze PID bestond niet meer

   DIE VIER ONDERDELEN ZIJN PRECIES DE VIER die de meting van 5 december als
   `GEEN METING — geen beheersleutel` meldde. Dat is toen aan een race tussen
   luisteren en het schrijven van de sleutel toegeschreven (zie B12 lager in
   dit bestand), en de wachtlus die daaruit volgde blijft nuttig — maar een
   bezette poort geeft hetzelfde beeld en wordt door geen enkele wachtlus
   opgelost.

   TWEE DINGEN ZIJN DAAROM VERANDERD. Hier: de poort wordt bij het
   besturingssysteem OPGEHAALD in plaats van aangenomen, en `--poort` is een
   verzoek dat wordt ingewilligd als de poort vrij is. Bij
   `wachtTotLuistert()`: de opstelling geldt pas als ONZE EIGEN server meldt dat
   hij op die poort luistert.
-------------------------------------------------------------------------- */

/**
 * Bindt 127.0.0.1:`poort` kort en zegt of dat lukte. `0` vraagt het
 * besturingssysteem er een vrije.
 *
 * DE ENIGE BETROUWBARE PROEF IS BINDEN. Een vraag aan `/` op die poort meet of
 * er IEMAND luistert en niet of wij er terecht kunnen; een vreemde server die
 * `connection refused` geeft op `/` kan de poort nog steeds bezet houden.
 */
function bindProef(poort) {
  return new Promise((klaar) => {
    const s = createServer();
    s.on('error', (e) => klaar({ vrij: false, poort: null, code: e.code || 'ONBEKEND' }));
    s.listen(poort, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => klaar({ vrij: true, poort: p, code: null }));
    });
  });
}

/**
 * De poort waarop deze proef haar eigen server zet, met de reden erbij.
 *
 * DRIE UITKOMSTEN, en zij staan alle drie in het dossier:
 *   VERZOEK             `--poort` is gegeven en die poort was vrij
 *   BESTURINGSSYSTEEM   geen `--poort`, of de gevraagde was bezet
 *   GEEN                het besturingssysteem gaf er geen — dan is er niets
 *                       te meten en dat moet opvallen
 */
async function kiesPoort(gevraagd) {
  const g = Number.isFinite(gevraagd) && gevraagd > 0 ? Math.floor(gevraagd) : null;
  if (g !== null) {
    const p = await bindProef(g);
    if (p.vrij) {
      return {
        poort: g, gevraagd: g, gekozen_door: 'VERZOEK',
        waarom: `de gevraagde poort ${g} was vrij`,
      };
    }
    const vervanger = await bindProef(0);
    if (!vervanger.vrij) {
      return {
        poort: null, gevraagd: g, gekozen_door: 'GEEN',
        waarom: `poort ${g} is bezet (${p.code}) en het besturingssysteem gaf geen vervanger `
          + `(${vervanger.code}); er is geen poort om op te meten`,
      };
    }
    return {
      poort: vervanger.poort, gevraagd: g, gekozen_door: 'BESTURINGSSYSTEEM',
      waarom: `poort ${g} is bezet (${p.code}) — op deze machine draaien tientallen werkbomen van `
        + `deze repository; het besturingssysteem gaf ${vervanger.poort} in plaats daarvan`,
    };
  }
  const vrij = await bindProef(0);
  if (!vrij.vrij) {
    return {
      poort: null, gevraagd: null, gekozen_door: 'GEEN',
      waarom: `het besturingssysteem gaf geen vrije poort (${vrij.code}); er is geen poort om op te meten`,
    };
  }
  return {
    poort: vrij.poort, gevraagd: null, gekozen_door: 'BESTURINGSSYSTEEM',
    waarom: `geen --poort gevraagd; het besturingssysteem gaf ${vrij.poort}`,
  };
}

const POORTKEUZE = await kiesPoort(argv.includes('--poort') ? Number(vlag('poort', null)) : null);
if (POORTKEUZE.poort === null) {
  console.error(`de proef kan niet starten: ${POORTKEUZE.waarom}`);
  process.exit(1);
}
const POORT = POORTKEUZE.poort;
const BASIS = `http://127.0.0.1:${POORT}`;

/* ----------------------------------------------------------------------------
   DE OPSTELLING
-------------------------------------------------------------------------- */
const OPSLAG = mkdtempSync(join(tmpdir(), 'vibe-schaal-'));
mkdirSync(OPSLAG, { recursive: true });
const ENV = {
  ...process.env,
  RAPPORT_OPSLAG: OPSLAG,
  MAIL_MODUS: 'test',
  CRM_MODUS: 'test',
  /* De tempogrenzen gaan omhoog, want anders meet deze proef de BEGRENZER in
     plaats van de keten. Dat de begrenzer werkt, is elders getoetst. */
  RAPPORT_MAX_PER_IP: '500',
  RAPPORT_MAX_PER_EMAIL: '500',
};

const server = spawn('node', ['scripts/dev-server.mjs', '--poort', String(POORT)], {
  cwd: WORTEL, env: ENV, stdio: ['ignore', 'pipe', 'pipe'],
});
/* STDOUT EN STDERR APART, en dat is hier een voorwaarde en geen opmaak. De
   LUISTERMELDING van onze eigen server komt op stdout; een EADDRINUSE van Node
   komt op stderr en draagt diezelfde `127.0.0.1:<poort>` in zijn tekst. Eén
   gezamenlijke buffer zou de foutmelding laten doorgaan voor de
   luistermelding. */
let serverStdout = '';
let serverStderr = '';
let serverGestopt = null;
server.stdout.on('data', (d) => { serverStdout += d; });
server.stderr.on('data', (d) => { serverStderr += d; });
server.on('exit', (code, signaal) => { serverGestopt = { code, signaal }; });
const serverUit = () => serverStdout + serverStderr;
const opruimen = () => { try { server.kill('SIGTERM'); } catch { /* al weg */ } };
process.on('SIGINT', () => { opruimen(); process.exit(130); });

/**
 * De stand van ONZE EIGEN opstelling, als functie en niet als waarde.
 *
 * `wachtTotLuistert()` wacht, en in die tijd verandert deze stand: het
 * serverproces kan sterven en de luistermelding kan nog komen. Een waarde die
 * één keer wordt doorgegeven, bevriest precies wat er moet worden afgewacht.
 */
function eigenOpstelling() {
  return {
    gestopt: serverGestopt,
    /* ALLEEN ONZE EIGEN STDOUT. `scripts/dev-server.mjs` drukt de WERKELIJK
       gebonden poort af (`server.address().port`), dus deze regel is het bewijs
       dat ONZE server die poort heeft — geen vraag aan het netwerk, die
       iedereen kan beantwoorden. */
    meldtOnzePoort: new RegExp(`127\\.0\\.0\\.1:${POORT}\\b`).test(serverStdout),
  };
}

/**
 * Wacht tot ONZE EIGEN server luistert.
 *
 * ================= DIT IS DE BEVINDING, EN ZIJ IS GEMETEN =================
 * Hier stond één vraag: `fetch(BASIS + '/')`, en elke 200 was goed. Met een
 * vreemde server op de gevraagde poort — twee werkbomen die dezelfde proef
 * draaien is genoeg — stierf onze eigen server op EADDRINUSE, antwoordde de
 * vreemde met 200, en liep de hele proef door op diens keten. Exitcode 0, een
 * dossier met `GEMETEN 4/12` en tien kwantielen van een ander proces.
 *
 * EEN ANTWOORD OP EEN POORT IS GEEN IDENTITEIT. Er zijn nu DRIE voorwaarden,
 * en de eerste twee gaan over ons eigen kindproces:
 *   1. ons serverproces leeft nog — is het weg, dan stopt de proef METEEN met
 *      de uitvoer van dat proces als reden, in plaats van een vreemde te meten;
 *   2. ons serverproces heeft op zijn EIGEN stdout gemeld dat het op deze poort
 *      luistert;
 *   3. en dan pas: er komt een antwoord op `/`.
 *
 * DE UITKOMST IS EEN OORDEEL MET EEN REDEN en niet `true`/`false`: een
 * opstelling die niet komt, hoort te zeggen WELKE van de drie voorwaarden het
 * was. `false` dwong de aanroeper de laatste 600 tekens serveruitvoer af te
 * drukken en de lezer te laten raden.
 * ======================================================================== */
async function wachtTotLuistert(ms = 30000) {
  const eind = Date.now() + ms;
  let laatste = 'onze eigen server heeft nog niet gemeld dat hij luistert';
  while (Date.now() < eind) {
    const stand = eigenOpstelling();
    if (stand.gestopt) {
      return {
        ok: false,
        waarom: `ONS EIGEN SERVERPROCES IS GESTOPT (exitcode ${stand.gestopt.code}, signaal `
          + `${stand.gestopt.signaal}) voordat het meldde dat het op ${POORT} luisterde. Wie op `
          + 'die poort wél antwoordt, is een ander proces en wordt niet gemeten',
      };
    }
    if (!stand.meldtOnzePoort) {
      laatste = `onze eigen server heeft niet gemeld dat hij op 127.0.0.1:${POORT} luistert`;
    } else {
      try {
        const a = await fetch(`${BASIS}/`, { signal: AbortSignal.timeout(2000) });
        if (a.status) {
          return {
            ok: true,
            waarom: `onze eigen server meldt 127.0.0.1:${POORT} op zijn eigen stdout en antwoordt `
              + `met HTTP ${a.status}`,
          };
        }
        laatste = 'een antwoord zonder status';
      } catch (e) { laatste = e.message; }
    }
    await wacht(200);
  }
  return { ok: false, waarom: `binnen ${ms} ms geen eigen opstelling: ${laatste}` };
}

async function haal(pad, opties = {}) {
  const begin = Date.now();
  try {
    const a = await fetch(`${BASIS}${pad}`, { signal: AbortSignal.timeout(60000), ...opties });
    const tekst = await a.text();
    let json = null;
    try { json = JSON.parse(tekst); } catch { /* geen json */ }
    return { ok: true, status: a.status, json, ms: Date.now() - begin, bytes: Buffer.byteLength(tekst) };
  } catch (e) {
    return { ok: false, status: 0, json: null, ms: Date.now() - begin, waarom: e.message };
  }
}

/* Een reeks taken met een gelijktijdigheidsgrens. */
async function parallel(aantal, gelijktijdig, taak) {
  const uitkomsten = [];
  let volgende = 0;
  const werker = async () => {
    while (volgende < aantal) {
      const i = volgende; volgende += 1;
      uitkomsten.push(await taak(i));
    }
  };
  await Promise.all(Array.from({ length: Math.min(gelijktijdig, aantal) }, werker));
  return uitkomsten;
}

const AFGEROND = new Set(['GEREED', 'ONVOLDOENDE_DATA', 'MISLUKT']);

/* ----------------------------------------------------------------------------
   DE DRIE EINDSTANDEN VAN EEN RAPPORTAGEPOGING
   ----------------------------------------------------------------------------
   `api/rapport/opslag.js` kent vier statussen, en drie daarvan zijn een EINDE:
   GEREED, ONVOLDOENDE_DATA en MISLUKT. Alleen de derde is een mislukking.
   ONVOLDOENDE_DATA draagt een `waarom` en wordt aan de aanvrager getoond; dat
   is de keten die zijn grens kent.

   `TIJD_OP` is van deze proef en niet van de keten: het geduld liep af voordat
   er een eindstand was. Dat telt als fout, want wij weten dan niet wat er is
   gebeurd — en NIET_GEMETEN is hier geen optie, de poging is wel gedaan.
-------------------------------------------------------------------------- */
export const UITKOMST = Object.freeze({
  GESLAAGD: 'GESLAAGD',
  GEMOTIVEERD_GEWEIGERD: 'GEMOTIVEERD_GEWEIGERD',
  FOUT: 'FOUT',
});

/** Welke van de drie is deze status? */
function uitkomstVan(status) {
  if (status === 'GEREED') return UITKOMST.GESLAAGD;
  if (status === 'ONVOLDOENDE_DATA') return UITKOMST.GEMOTIVEERD_GEWEIGERD;
  return UITKOMST.FOUT;
}

/**
 * Splitst een reeks pogingen in de drie standen.
 *
 * STAAT APART ZODAT ZIJ TE TOETSEN IS. Deze verdeling stond drie keer als
 * `r.length - goed.length` in een onderdeel, en dat is precies de plek waar een
 * weigering stil een fout werd.
 */
function verdeel(pogingen) {
  const geslaagd = pogingen.filter((x) => x.uitkomst === UITKOMST.GESLAAGD);
  const geweigerd = pogingen.filter((x) => x.uitkomst === UITKOMST.GEMOTIVEERD_GEWEIGERD);
  const fout = pogingen.filter((x) => x.uitkomst === UITKOMST.FOUT);
  return { geslaagd, geweigerd, fout, totaal: pogingen.length };
}

/**
 * Hoe vaak elke HTTP-status voorkwam, als `{ '200': 7, '429': 3 }`.
 *
 * ================== EEN FOUT ZONDER CODE IS GEEN METING ==================
 * GEMETEN OP 5 DECEMBER 2026, in een volle ronde van deze proef: onderdeel 4
 * meldde `n=0 totaal=10 fouten=10 foutpercentage 100` met als enige toelichting
 * `uitkomsten {}` — de verdeling werd uitsluitend over de GESLAAGDE antwoorden
 * gemaakt, dus zij was leeg precies wanneer zij nodig was. Dezelfde tien
 * verzoeken los op een verse server gaven tien keer 200 in 145–510 ms.
 *
 * Een foutpercentage van honderd zonder statuscode laat de lezer kiezen tussen
 * een stukke keten, een begrenzer die aansloeg en een bron die niet antwoordde
 * — en die drie vragen een ander besluit. `0` is hier een eigen code: dan is er
 * geen antwoord geweest.
 * ======================================================================== */
function statusverdeling(pogingen) {
  const uitk = {};
  for (const p of pogingen) {
    const k = String(p.status ?? 0);
    uitk[k] = (uitk[k] || 0) + 1;
  }
  return uitk;
}

let beheersleutel = null;

async function eenRapportage(velden, merk) {
  const begin = Date.now();
  const a = await haal('/api/public/site/rapport', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'Idempotency-Key': merk },
    body: JSON.stringify({
      ...velden,
      naam: 'Schaalbaarheidsproef',
      email: `${merk}@voorbeeld.invalid`,
      organisatie: 'Vibe (proef)',
    }),
  });
  if (!a.json?.rapport_id) {
    /* GEEN RAPPORT-ID IS EEN FOUT EN GEEN WEIGERING. Een 503 van de wachtrij
       hoort hier ook onder: de aanvrager krijgt geen rapportage en ook geen
       reden waarom zijn pand er geen kan krijgen. */
    return {
      ok: false,
      uitkomst: UITKOMST.FOUT,
      status: `HTTP_${a.status}`,
      waarom: `HTTP ${a.status}: ${a.json?.fout || ''}`,
      ms: Date.now() - begin,
    };
  }
  const id = a.json.rapport_id;
  const eind = Date.now() + GEDULD_MS;
  let laatste = null;
  while (Date.now() < eind) {
    laatste = await haal(`/api/public/site/rapport/${id}`);
    if (AFGEROND.has(laatste.json?.status)) break;
    await wacht(400);
  }
  const status = laatste?.json?.status || 'TIJD_OP';
  return {
    /* `ok` blijft staan en betekent nog steeds GEREED. Wie deze waarde leest,
       krijgt niet stil een andere betekenis; wie de drieslag wil, leest
       `uitkomst`. */
    ok: status === 'GEREED',
    uitkomst: uitkomstVan(status),
    status,
    /* DE REDEN VAN EEN WEIGERING HOORT MEE. Zonder dit veld staat er in het
       dossier 'geweigerd 1' zonder dat iemand kan nagaan waarom, en dan is de
       scheiding tussen weigering en fout niet na te rekenen. */
    waarom: laatste?.json?.waarom || null,
    id,
    ms: Date.now() - begin,
  };
}

/* ============================================================================
   DE TWAALF ONDERDELEN
   ========================================================================== */
const ONDERDELEN = [];
const onderdeel = (nr, naam, fn, { naarBuiten = 0, toelichting = null } = {}) => {
  ONDERDELEN.push({ nr, naam, fn, naarBuiten, toelichting });
};

/* 1 · GELIJKTIJDIGE RAPPORTAGEAANVRAGEN */
onderdeel(1, 'gelijktijdige rapportageaanvragen', async () => {
  const n = schaal(6);
  const ADRESSEN = [
    { vbo_id: '0202010000838007', straat: 'Utrechtseweg', huisnummer: 310, toevoeging: 'B01', postcode: '6812AR', plaats: 'Arnhem', vastgoedtype: 'kantoorpand', rol: 'eigenaar' },
    { straat: 'Westblaak', huisnummer: 180, plaats: 'Rotterdam', vastgoedtype: 'kantoorpand', rol: 'beheerder' },
    { straat: 'Kerkstraat', huisnummer: 1, plaats: 'Cuijk', vastgoedtype: 'bedrijfspand', rol: 'ondernemer' },
  ];
  const r = await parallel(n, 3, (i) => eenRapportage(
    ADRESSEN[i % ADRESSEN.length],
    `schaal-rap-${Date.now().toString(36)}-${i}`,
  ));
  const v = verdeel(r);
  return {
    ...grootheden(v.geslaagd.map((x) => x.ms), {
      fouten: v.fout.length, geweigerd: v.geweigerd.length, totaal: v.totaal,
    }),
    eenheid: 'ms per rapportage',
    /* De weigeringen met hun reden, machineleesbaar. Zonder dit veld is een
       weigeringspercentage een getal zonder grond. */
    weigeringen: v.geweigerd.map((x) => ({ status: x.status, waarom: x.waarom })),
    extra: `${v.geslaagd.length}/${v.totaal} GEREED, ${v.geweigerd.length} gemotiveerd geweigerd, `
      + `${v.fout.length} fout; drie panden afgewisseld zodat niet de cache wordt gemeten`,
  };
}, { naarBuiten: 5, toelichting: 'elke rapportage doet ongeveer vijf verzoeken naar PDOK, 3DBAG en PVGIS' });

/* 2 · GROTE GEMEENTEN
   ----------------------------------------------------------------------------
   DIT ONDERDEEL MEET DE PROFIELCACHE EN NIET DE TELWEG, en dat stond er niet.

   Hier stond de belofte "DRIE GEMEENTEN VAN VERSCHILLENDE OMVANG, zodat de
   uitkomst iets zegt over de SCHAAL". Dat kon niet waar zijn.
   `scripts/rapport/engine.mjs` kort de gebiedsaggregatie af zodra er een
   voorberekend gebiedsprofiel ligt dat een GEMETEN feit levert; pas zonder zo'n
   profiel loopt `vulGebiedsaggregatie()`, de weg die werkelijk telt.

   GEMETEN OP DE NAAD ZELF, 3 december 2026, zeven metingen per gemeente,
   synchroon en zonder netwerk:

     Amsterdam  GM0363  199.236 panden in het profiel  mediaan 0,1 ms
     Arnhem     GM0202   93.277 panden in het profiel  mediaan 0,1 ms
     Land van Cuijk GM1982 74.855 panden in het profiel mediaan 0,1 ms

   Het verschil tussen 199.236 en 74.855 panden zit dus NIET in de tijd die dit
   onderdeel meet. Wat het wél meet, is de grensstap plus de modules, de render
   en de PDF — en die zijn omvangonafhankelijk.

   WAT DE ONGECACHETE WEG KOST, IS HIER NIET GEMETEN, en dat is een keuze met
   een reden: volgens de repo-eigen meting in `engine.mjs` kost die telling voor
   Arnhem acht verzoeken en 89,2 seconden. Die voor drie gemeenten lopen is
   precies de belasting op een externe bron die §65 verbiedt. Dat getal van
   89,2 s is daarom een getal van de repository en geen meting van deze proef.
-------------------------------------------------------------------------- */

/**
 * Of een gemeente haar gebiedsaggregatie uit een voorberekend profiel krijgt.
 *
 * DEZELFDE VOORWAARDE ALS DE ENGINE, en dat is de hele bedoeling: `engine.mjs`
 * neemt het profielfeit alleen over als `voorRapportage()` status GEMETEN
 * geeft. "Er ligt een profiel" is niet genoeg — 261 van de 342 gebouwde
 * profielen droegen geen pandtelling, en die vallen terug op de telweg.
 *
 * Alle hulpmiddelen komen als parameter binnen, zodat deze functie zonder
 * opstelling te toetsen is en niet stil met een andere voorwaarde gaat werken
 * dan de engine.
 */
function profielstand(gemeente, hulp = {}) {
  const {
    profielen = [], maakGebied: maak, leesProfiel: lees, voorRapportage: naarFeit, gemetenStatus,
  } = hulp;
  if (!maak || !lees || !naarFeit || !gemetenStatus) {
    return {
      gemeente, vastgesteld: false, profiel_aanwezig: null, levert_gemeten_feit: null,
      weg: 'NIET_VASTGESTELD', waarom: 'de profiellaag is niet beschikbaar in deze proef',
    };
  }
  const gezocht = String(gemeente || '').trim().toLowerCase();
  const ingang = profielen.find((p) => p && p.soort === 'gemeente'
    && String(p.naam || '').trim().toLowerCase() === gezocht);
  if (!ingang) {
    return {
      gemeente, vastgesteld: true, profiel_aanwezig: false, levert_gemeten_feit: false,
      weg: 'TELWEG', statcode: null, noemer_panden: null,
      waarom: 'er ligt geen gebiedsprofiel voor deze gemeente; de engine loopt de telweg',
    };
  }
  const ent = maak({
    soort: 'gemeente',
    identificatie: ingang.identificatie,
    naam: ingang.naam,
    jaargang: ingang.jaargang,
  });
  const uit = ent.ok ? lees(ent.gebied) : { ok: false, waarom: ent.waarom };
  const feit = uit.ok ? naarFeit(uit.profiel) : null;
  const gemetenFeit = Boolean(feit && feit.status === gemetenStatus);
  return {
    gemeente,
    vastgesteld: true,
    profiel_aanwezig: Boolean(uit.ok),
    levert_gemeten_feit: gemetenFeit,
    weg: gemetenFeit ? 'PROFIELCACHE' : 'TELWEG',
    statcode: ingang.identificatie || null,
    noemer_panden: ingang.noemer_panden ?? null,
    waarom: gemetenFeit
      ? 'het profiel levert een GEMETEN feit; de engine slaat de telling over'
      : `het profiel levert geen GEMETEN feit (${feit?.waarom || uit.waarom || 'onbekende reden'}); de engine loopt de telweg`,
  };
}

/** De profielindex, één keer gelezen. Een ontbrekende index is geen fout. */
function profielindex() {
  try {
    const ruw = readFileSync(join(WORTEL, 'data', 'gebiedsprofielen', 'index.json'), 'utf8');
    const j = JSON.parse(ruw);
    return { profielen: Array.isArray(j.profielen) ? j.profielen : [], opgebouwd: j.opgebouwd || null };
  } catch (e) {
    return { profielen: [], opgebouwd: null, waarom: e.message };
  }
}

onderdeel(2, 'grote gemeenten (gebiedsrapportage)', async () => {
  /* ──────────── 'LAND VAN CUIJK' EN NIET 'CUIJK' ───────────────────────────
     GEMETEN OP 5 DECEMBER 2026. Hier stond `'Cuijk'`, en die gemeente bestaat
     niet: de gemeentelijke herindeling van 2022 maakte er Land van Cuijk van.
     `data/gebiedsprofielen/index.json` draagt `GM1982 Land van Cuijk` met
     74.855 panden — de toelichting hierboven noemt die naam zelf al — maar de
     aanvraag vroeg om 'Cuijk'.

     WAT DAT MAT: de keten weigerde met `ONVOLDOENDE_DATA` en de reden "de
     gemeente uit de aanvraag staat niet in het gemeenteregister". De derde van
     de drie gemeenten mat dus een TYPEFOUT en geen gebiedsrapportage, en het
     onderdeel meldde dat als 33,3 % fout. Twee defecten op één regel, en het
     tweede verborg het eerste: zolang de weigering als fout werd geteld, las
     dit als "een van de drie faalt soms" in plaats van "een van de drie
     bestaat niet".

     GEVOLG VOOR DE MEETWAARDE, en dat hoort erbij: alle drie de gemeenten
     hebben nu een profiel, dus alle drie lopen de PROFIELCACHE. `gemeten_weg`
     hieronder zegt dat (`3 van 3 uit de PROFIELCACHE, dus dit is geen
     schaalmeting`). Dat is eerlijker dan een telweg die alleen werd gelopen
     doordat er een verkeerde naam in stond. */
  const gemeenten = ['Amsterdam', 'Arnhem', 'Land van Cuijk'];
  const index = profielindex();
  const hulp = {
    profielen: index.profielen,
    maakGebied,
    leesProfiel: leesGebiedsprofiel,
    voorRapportage: profielVoorRapportage,
    gemetenStatus: BRONSTATUS.GEMETEN,
  };
  const standen = gemeenten.map((g) => profielstand(g, hulp));
  const r = [];
  for (const [i, g] of gemeenten.entries()) {
    r.push({
      gemeente: g,
      ...(await eenRapportage(
        { gemeente: g, vastgoedtype: 'gebied', rol: 'gemeente' },
        `schaal-geb-${Date.now().toString(36)}-${i}`,
      )),
    });
  }
  const v = verdeel(r);
  const uitCache = standen.filter((s) => s.weg === 'PROFIELCACHE').length;
  const viaTelweg = standen.filter((s) => s.weg === 'TELWEG').length;
  return {
    ...grootheden(v.geslaagd.map((x) => x.ms), {
      fouten: v.fout.length, geweigerd: v.geweigerd.length, totaal: v.totaal,
    }),
    eenheid: 'ms per gebiedsrapportage',
    /* ──────── DE WEIGERINGEN MET HUN GEMEENTE EN HUN REDEN ─────────────────
       GEMETEN OP 5 DECEMBER 2026: Land van Cuijk heeft geen gebiedsprofiel, de
       engine liep de telweg en gaf ONVOLDOENDE_DATA. Dit onderdeel meldde dat
       als `foutpercentage 33,3 %` terwijl er nul ketens hadden gefaald. Het
       staat nu apart, met de gemeente erbij, want een weigering bij één van
       drie gemeenten is een uitspraak over de DEKKING van de profiellaag en
       niet over de schaalbaarheid van de keten. */
    weigeringen: v.geweigerd.map((x) => ({ gemeente: x.gemeente, status: x.status, waarom: x.waarom })),
    /* WAT ER IS GEMETEN, machineleesbaar en per gemeente. Zonder dit veld staat
       er in het dossier een tijd naast de naam van een grote gemeente, en leest
       die tijd als een uitspraak over omvang. */
    gemeten_weg: {
      uit_de_profielcache: uitCache,
      via_de_telweg: viaTelweg,
      per_gemeente: standen,
      profielindex_opgebouwd: index.opgebouwd,
      toelichting:
        `${uitCache} van de ${standen.length} gemeenten krijgt haar gebiedsaggregatie uit een `
        + 'VOORBEREKEND PROFIEL. Voor die gemeenten meet dit onderdeel de PROFIELCACHE plus de '
        + 'grensstap, de modules, de render en de PDF — en niet de telling. De tijd zegt daarom '
        + 'niets over de OMVANG van de gemeente: het aantal panden staat per gemeente in dit '
        + 'veld en zit niet in de gemeten tijd.',
      ongecachete_telweg: 'NIET GEMETEN — die telling kost volgens de repo-eigen meting in '
        + 'scripts/rapport/engine.mjs acht verzoeken en 89,2 s voor één gemeente, en §65 verbiedt '
        + 'een ongeautoriseerde belasting van een externe bron. Dat getal is van de repository en '
        + 'niet van deze proef.',
    },
    extra: `${standen.map((s) => {
      const t = r.find((x) => x.gemeente === s.gemeente);
      return `${s.gemeente} (${s.statcode || 'geen profiel'}, ${s.weg}`
        + `${s.noemer_panden === null ? '' : `, ${nf(s.noemer_panden)} panden in het profiel`}): `
        + `${t?.status || '?'} in ${nf(t?.ms)} ms`;
    }).join(' · ')} — ${uitCache} van ${standen.length} uit de PROFIELCACHE, dus dit is geen schaalmeting`,
  };
}, { naarBuiten: 3, toelichting: 'per gemeente enkele verzoeken; de gebiedsroute doet er minder dan de pandroute' });

/* 3 · GROTE PORTEFEUILLES
   ----------------------------------------------------------------------------
   DE LIJST GAAT ALS `text/csv` EN NIET ALS JSON, en dat is geen smaak.

   Gemeten op deze opstelling: via de JSON-weg kwam de grootste AANGENOMEN lijst
   uit op 7.951 bytes CSV en de eerste GEWEIGERDE op 8.162 bytes, terwijl de
   droogloop van de route 2.097.152 bytes adverteerde — een factor 256 die
   onbereikbaar was. De 413 kwam niet van de route maar van de JSON-ontleder van
   de server, die vóór de router staat. Van de drie maten [50, 500, 2000] haalde
   alleen 50 een 200, en dit onderdeel rapporteerde dat als 66,7 % FOUT: een
   foutpercentage over verzoeken die de route nooit heeft gezien.

   De route neemt haar lijst nu aan op haar eigen inhoudssoort met haar eigen
   plafond (zie `api/rapport/intern-niveaus.js`). Een weigering door een
   ontleder wordt hier apart geteld en NIET als fout van de keten, met de
   gemeten bytegrens erbij.
-------------------------------------------------------------------------- */
onderdeel(3, 'grote portefeuilles', async () => {
  if (!beheersleutel) return { n: 0, waarschuwing: GEEN_SLEUTEL };
  const kop = { 'content-type': 'text/csv', 'x-beheer-sleutel': beheersleutel };
  const maten = [50, 500, 2000].map(schaal);
  const metingen = [];
  let fouten = 0;
  let geweigerd = 0;

  /* WAT DE ROUTE ZEGT AAN TE NEMEN, vóór er iets wordt aangeboden. Zo staat het
     geadverteerde plafond naast de gemeten uitkomst in hetzelfde onderdeel. */
  const droog = await haal('/api/intern/beheer/portefeuille', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-beheer-sleutel': beheersleutel },
    body: JSON.stringify({ droog: true }),
  });

  for (const m of maten) {
    const rijen = ['straat,huisnummer,postcode,plaats,type'];
    for (let i = 0; i < m; i += 1) {
      /* Afwisselende adressen, en elke tiende een DUBBELE — zo meet de proef
         ook het ontdubbelen en niet alleen het ontleden. */
      const k = i % 10 === 0 ? i - 1 : i;
      rijen.push(`Teststraat ${k % 500},${(k % 180) + 1},${3000 + (k % 999)}AB,Rotterdam,kantoor`);
    }
    const csv = rijen.join('\n');
    const bytes = Buffer.byteLength(csv, 'utf8');
    const a = await haal('/api/intern/beheer/portefeuille', { method: 'POST', headers: kop, body: csv });
    if (a.status === 200) {
      metingen.push({ rijen: m, bytes, ms: a.ms, panden: a.json?.portefeuille?.panden?.length ?? null });
    } else if (a.status === 413) {
      /* GEEN FOUT VAN DE KETEN. De lijst is groter dan het plafond; dat is een
         grens die werkt en geen mislukking. Hij wordt apart geteld, met de
         bytes erbij, zodat het plafond uit de meting zelf te lezen is. */
      geweigerd += 1;
      metingen.push({ rijen: m, bytes, status: 413, geweigerdDoorPlafond: true, waarom: a.json?.waarom || null });
    } else {
      fouten += 1;
      metingen.push({ rijen: m, bytes, status: a.status, fout: true, waarom: a.json?.waarom || null });
    }
  }
  const goed = metingen.filter((x) => !x.fout && !x.geweigerdDoorPlafond);
  const grootsteAangenomen = goed.length ? Math.max(...goed.map((x) => x.bytes)) : null;
  return {
    ...grootheden(goed.map((x) => x.ms), { fouten, totaal: metingen.length }),
    eenheid: 'ms per lijst',
    /* HET GEADVERTEERDE PLAFOND NAAST HET GEMETEN PLAFOND. Loopt dat uiteen,
       dan is dat uit het dossier te lezen zonder de route te openen. */
    plafond: {
      inhoudssoort: 'text/csv',
      geadverteerd_max_bytes: droog.json?.max_bytes ?? null,
      grootste_aangenomen_bytes: grootsteAangenomen,
      geweigerd_door_het_plafond: geweigerd,
      fouten_van_de_keten: fouten,
      wegen: droog.json?.wegen ?? null,
    },
    extra: metingen.map((x) => {
      if (x.geweigerdDoorPlafond) return `${nf(x.rijen)} rijen (${nf(x.bytes)} B): GEWEIGERD DOOR HET PLAFOND`;
      if (x.fout) return `${nf(x.rijen)} rijen (${nf(x.bytes)} B): HTTP ${x.status}`;
      return `${nf(x.rijen)} rijen (${nf(x.bytes)} B): ${nf(x.ms)} ms`;
    }).join(' · ')
      + ` — geadverteerd plafond ${nf(droog.json?.max_bytes ?? null)} B op text/csv`,
  };
}, { naarBuiten: 0, toelichting: 'de portefeuilleroute doet geen enkel extern verzoek' });

/* 4 · GEOGRAFISCHE QUERIES */
onderdeel(4, 'geografische queries (adresoplossing)', async () => {
  const n = schaal(20);
  const ADRESSEN = [
    { straat: 'Utrechtseweg', huisnummer: 310, plaats: 'Arnhem' },
    { straat: 'Westblaak', huisnummer: 180, plaats: 'Rotterdam' },
    { straat: 'Kerkstraat', huisnummer: 1, plaats: 'Cuijk' },
    { straat: 'Damrak', huisnummer: 1, plaats: 'Amsterdam' },
  ];
  const r = await parallel(n, 4, async (i) => haal('/api/public/site/adres', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(ADRESSEN[i % ADRESSEN.length]),
  }));
  const goed = r.filter((x) => x.status === 200);
  const uitkomsten = {};
  for (const x of goed) { const u = x.json?.uitkomst || '?'; uitkomsten[u] = (uitkomsten[u] || 0) + 1; }
  /* DE STATUSSEN VAN ALLE TIEN EN NIET ALLEEN VAN DE GESLAAGDE. Zonder deze
     regel stond er bij tien mislukkingen `uitkomsten {}` en was de oorzaak
     onvindbaar; zie `statusverdeling()`. */
  const statussen = statusverdeling(r);
  return {
    ...grootheden(goed.map((x) => x.ms), { fouten: r.length - goed.length, totaal: r.length }),
    eenheid: 'ms per adresvraag',
    statusverdeling: statussen,
    extra: `uitkomsten ${JSON.stringify(uitkomsten)}; HTTP ${JSON.stringify(statussen)}; `
      + 'vier adressen afgewisseld',
  };
}, { naarBuiten: 1, toelichting: 'één verzoek per adresvraag naar de PDOK-locatieserver, tenzij uit de cache' });

/* 5 · CAPACITY INTELLIGENCE */
onderdeel(5, 'Capacity Intelligence', async () => {
  if (!beheersleutel) return { n: 0, waarschuwing: GEEN_SLEUTEL };
  /* De congestietelling over ALLE rapportages van deze proef. Dat is de
     zwaarste capaciteitsvraag die het platform kent: zij leest elke meta en
     telt per richting en per netvlak. */
  const kop = { 'x-beheer-sleutel': beheersleutel };
  const n = schaal(10);
  const r = await parallel(n, 3, () => haal('/api/intern/beheer/overzicht', { headers: kop }));
  const goed = r.filter((x) => x.status === 200);
  const c = goed[0]?.json?.congestie || null;
  return {
    ...grootheden(goed.map((x) => x.ms), { fouten: r.length - goed.length, totaal: r.length }),
    eenheid: 'ms per congestietelling',
    extra: c
      ? `over ${c.over} rapportages: afname beperkt ${c.afname.beperkt}, teruglevering beperkt ${c.teruglevering.beperkt}, `
        + `meerduidig ${c.meerduidig}, zonder stand ${c.zonder_stand} — de twee richtingen blijven apart (§13)`
      : 'geen congestiestand in het overzicht',
  };
}, { naarBuiten: 0, toelichting: 'de telling leest de opslag en doet geen extern verzoek' });

/* 6 · PDF-GENERATIE */
onderdeel(6, 'PDF-generatie', async () => {
  if (!beheersleutel) return { n: 0, waarschuwing: GEEN_SLEUTEL };
  const kop = { 'x-beheer-sleutel': beheersleutel };
  const lijst = await haal('/api/intern/beheer/overzicht', { headers: kop });
  const rijen = lijst.json?.rapportages?.rapportages || [];
  const metPdf = [];
  for (const r of rijen.slice(0, schaal(10))) {
    const m = await haal(`/api/intern/beheer/rapportage/${r.rapport_id}`, { headers: kop });
    const meta = m.json?.rapportage;
    if (meta?.heeftPdf && meta.pdf_bytes) metPdf.push({ bytes: meta.pdf_bytes, ms: meta.duur_ms });
  }
  if (!metPdf.length) return { n: 0, waarschuwing: 'geen rapportage met een PDF gevonden' };
  const bytes = metPdf.map((x) => x.bytes);
  return {
    ...grootheden(metPdf.map((x) => x.ms), { totaal: metPdf.length }),
    eenheid: 'ms per volledige rapportage (inclusief PDF)',
    extra: `${metPdf.length} PDF's, ${nf(Math.min(...bytes))} tot ${nf(Math.max(...bytes))} bytes, `
      + `gemiddeld ${nf(Math.round(bytes.reduce((a, b) => a + b, 0) / bytes.length))} bytes`,
  };
}, { naarBuiten: 0, toelichting: 'de PDF\'s zijn al gemaakt in onderdeel 1; dit leest hun maten uit de opslag' });

/* 7 · SCHEDULER */
onderdeel(7, 'scheduler', async () => {
  const werkmap = mkdtempSync(join(tmpdir(), 'vibe-schaal-sched-'));
  const draai = (args) => {
    const begin = Date.now();
    const r = spawnSync('node', ['scripts/sync/scheduler/cli.mjs', ...args, '--werkmap', werkmap], {
      cwd: WORTEL, env: ENV, encoding: 'utf8', timeout: 300000,
    });
    return { code: r.status, ms: Date.now() - begin, uit: r.stdout || '' };
  };
  const grond = draai(['grondleg']);
  if (grond.code !== 0) return { n: 0, waarschuwing: `grondleg faalde met exit ${grond.code}` };
  const cycli = [];
  for (let i = 0; i < schaal(3); i += 1) cycli.push(draai(['synthetisch']));
  const goed = cycli.filter((c) => c.code === 0);
  const naarBuiten = goed.map((c) => Number(/verzoeken naar buiten:\s*(\d+)/.exec(c.uit)?.[1] ?? -1));
  return {
    ...grootheden(goed.map((c) => c.ms), { fouten: cycli.length - goed.length, totaal: cycli.length }),
    eenheid: 'ms per synthetische cyclus',
    extra: `grondleg ${nf(grond.ms)} ms; verzoeken naar buiten per cyclus: ${naarBuiten.join(', ')}`,
  };
}, { naarBuiten: 0, toelichting: 'een SYNTHETISCHE cyclus gaat niet naar buiten; dat staat in de uitkomst' });

/* 8 · WACHTRIJ */
onderdeel(8, 'wachtrij', async () => {
  if (!beheersleutel) return { n: 0, waarschuwing: GEEN_SLEUTEL };
  const kop = { 'x-beheer-sleutel': beheersleutel };
  /* DE PIEKDIEPTE MOET TIJDENS DE BELASTING WORDEN GEMETEN. De eindstand is
     altijd nul — de rij is dan leeg — en dan leest 'afgewezen: 0' als 'de rij
     beschermt niets', terwijl hij misschien nooit vol raakte. */
  let piekDiepte = 0;
  let piekActief = 0;
  let meten = true;
  const bemonster = (async () => {
    const metingen = [];
    while (meten) {
      const a = await haal('/api/intern/beheer/overzicht', { headers: kop });
      const w = a.json?.wachtrij;
      if (w) {
        piekDiepte = Math.max(piekDiepte, w.diepte || 0);
        piekActief = Math.max(piekActief, w.actief || 0);
        metingen.push(a.ms);
      }
      await wacht(150);
    }
    return metingen;
  })();

  const n = schaal(8);
  const r = await parallel(n, n, (i) => haal('/api/public/site/rapport', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'Idempotency-Key': `schaal-rij-${Date.now().toString(36)}-${i}` },
    body: JSON.stringify({
      vbo_id: '0202010000838007', straat: 'Utrechtseweg', huisnummer: 310, toevoeging: 'B01',
      postcode: '6812AR', plaats: 'Arnhem', vastgoedtype: 'kantoorpand', rol: 'eigenaar',
      naam: 'Rijproef', email: `rij-${i}@voorbeeld.invalid`,
    }),
  }));
  /* NIET STOPPEN BIJ DE LAATSTE POST. Een POST geeft 202 en komt direct terug;
     het WERK begint dan pas. Mijn eerste versie stopte de bemonstering zodra de
     burst was ingediend en mat daardoor piekdiepte 0 bij een rij die wel vol
     liep. Er wordt nu doorbemonsterd tot de rij leeg is of het geduld op is. */
  const totLeeg = Date.now() + Math.min(GEDULD_MS, 180000);
  for (;;) {
    const a = await haal('/api/intern/beheer/overzicht', { headers: kop });
    const w2 = a.json?.wachtrij;
    if (!w2) break;
    if ((w2.diepte || 0) === 0 && (w2.actief || 0) === 0) break;
    if (Date.now() > totLeeg) break;
    await wacht(200);
  }
  meten = false;
  const bemonstering = await bemonster;

  const aangenomen = r.filter((x) => x.status === 202 || x.status === 200);
  const afgewezen = r.filter((x) => x.status === 503);
  const na = await haal('/api/intern/beheer/overzicht', { headers: kop });
  const w = na.json?.wachtrij || {};
  return {
    ...grootheden(bemonstering, { totaal: bemonstering.length }),
    eenheid: 'ms per toestandsvraag tijdens de belasting',
    extra: `${n} aanvragen in één keer: ${aangenomen.length} aangenomen, ${afgewezen.length} afgewezen met 503. `
      + `PIEK tijdens de proef: diepte ${piekDiepte} van ${w.grenzen?.rijlengte ?? '?'}, `
      + `gelijktijdig ${piekActief} van ${w.grenzen?.gelijktijdig ?? '?'}`
      + (piekDiepte < (w.grenzen?.rijlengte ?? Infinity)
        ? ' — de rij raakte NIET vol, dus de afwijzingsgrens is in deze proef niet geraakt'
        : ' — de rij raakte vol en wees af, zoals bedoeld'),
  };
}, { naarBuiten: 5, toelichting: 'elke aangenomen aanvraag doet alsnog de volledige keten' });

/* 9 · DATABASE */
onderdeel(9, 'database', async () => ({
  n: 0,
  nietVanToepassing: true,
  waarschuwing:
    'er IS geen database. Gemeten: de wortel-package.json draagt nul afhankelijkheden en '
    + 'api/package.json alleen express; de persistentie is het bestandssysteem (api/rapport/opslag.js) '
    + 'plus JSON-registers in data/. Een databasebelasting meten die er niet is, zou een getal '
    + 'opleveren over niets.',
}), { naarBuiten: 0 });

/* 10 · CACHE */
onderdeel(10, 'cache (de idempotentiegrendel)', async () => {
  /* DE GRENDEL IS DE CACHE VAN DEZE KETEN, en hij is eerder een val geweest:
     een belastingproef die twee keer hetzelfde merk gebruikt, meet de snelheid
     van de grendel en meldt 109.000 rapportages per minuut. Dat getal was echt
     en zei niets over de keten. Hier wordt hij MET OPZET gemeten, apart. */
  const merk = `schaal-cache-${Date.now().toString(36)}`;
  const velden = {
    vbo_id: '0202010000838007', straat: 'Utrechtseweg', huisnummer: 310, toevoeging: 'B01',
    postcode: '6812AR', plaats: 'Arnhem', vastgoedtype: 'kantoorpand', rol: 'eigenaar',
    naam: 'Cacheproef', email: `${merk}@voorbeeld.invalid`,
  };
  const eerste = await eenRapportage(velden, merk);
  const n = schaal(10);
  const herhalingen = await parallel(n, 4, () => haal('/api/public/site/rapport', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'Idempotency-Key': merk },
    body: JSON.stringify(velden),
  }));
  const goed = herhalingen.filter((x) => x.json?.herhaling === true || x.status === 200);
  return {
    ...grootheden(goed.map((x) => x.ms), { fouten: herhalingen.length - goed.length, totaal: herhalingen.length }),
    eenheid: 'ms per herhaald verzoek',
    extra: `de EERSTE aanvraag kostte ${nf(eerste.ms)} ms (${eerste.status}); de herhalingen `
      + `${goed.filter((x) => x.json?.herhaling).length}/${herhalingen.length} als herhaling erkend. `
      + 'Dit getal is de snelheid van de GRENDEL en niet van de keten.',
  };
}, { naarBuiten: 5, toelichting: 'alleen de eerste aanvraag gaat naar buiten; de herhalingen niet' });

/* 11 · WEBSITEHERBOUW */
onderdeel(11, 'websiteherbouw', async () => ({
  n: 0,
  nietGemeten: true,
  waarschuwing:
    'NIET GEMETEN, met reden. De SEO-bouw (scripts/seo/bouw.mjs en '
    + 'scripts/seo/genereer.mjs) SCHRIJFT gecommitte HTML in de repositorywortel. Die in een '
    + 'belastingproef draaien zou de werkboom veranderen terwijl er meerdere sessies in deze '
    + 'repository werken. Wat er WEL is gemeten, en elders: `scripts/start.mjs --controleer` meet '
    + 'de statische UITLEVERING — GET / op 200 met 38.688 bytes en een proefpagina uit het '
    + 'routeregister op 200. De HERBOUW zelf is dus niet gemeten, de uitlevering wel.',
}), { naarBuiten: 0 });

/* 12 · AUTHORITY-PRODUCTEN */
onderdeel(12, 'Authority-producten', async () => {
  const n = schaal(2);
  const metingen = [];
  for (let i = 0; i < n; i += 1) {
    const begin = Date.now();
    /* ZONDER `--schrijf`: het bouwt en toetst de producten in het geheugen en
       raakt `uitvoer/` niet aan. Dat is precies de belasting die telt — het
       wegschrijven is een schijfbewerking die apart is gemeten. */
    const r = spawnSync('node', ['scripts/authority/maak-producten.mjs'], {
      cwd: WORTEL, env: ENV, encoding: 'utf8', timeout: 300000,
    });
    metingen.push({ code: r.status, ms: Date.now() - begin });
  }
  const goed = metingen.filter((x) => x.code === 0);
  const map = join(WORTEL, 'uitvoer', 'authority', 'producten');
  const opschijf = mapBytes(map);
  return {
    ...grootheden(goed.map((x) => x.ms), { fouten: metingen.length - goed.length, totaal: metingen.length }),
    eenheid: 'ms per volledige productbouw',
    extra: `${nf(opschijf.bestanden)} bestanden en ${nf(opschijf.bytes)} bytes staan er al op schijf; `
      + 'de bouw hierboven draaide ZONDER --schrijf en raakte uitvoer/ niet aan',
  };
}, { naarBuiten: 0, toelichting: 'de productbouw leest registers uit de repository; nul netwerkverzoeken' });

/* ========================================================================== */
uit('='.repeat(104));
uit('SCHAALBAARHEID — de twaalf onderdelen van §65 met de acht grootheden');
uit('='.repeat(104));
uit('');
uit('Gecontroleerde LOKALE belasting. De aantallen zijn klein met opzet: de keten praat met');
uit('PDOK, de 3DBAG en PVGIS, en §65 verbiedt een ongeautoriseerde belastingstest op een');
uit('externe bron. Per onderdeel staat hoeveel verzoeken naar buiten gaan.');
if (LICHT) uit('--licht: alle aantallen gehalveerd.');
uit('');

const OPSTELLING = await wachtTotLuistert();
if (!OPSTELLING.ok) {
  /* OP STDERR EN NIET VIA `uit()`. Met `--json` zwijgt `uit()`, en dan verliet
     deze proef het toneel met exitcode 1 zonder één woord over waarom. */
  console.error(`de opstelling is niet van ons: ${OPSTELLING.waarom}`);
  console.error(`poortkeuze: ${POORTKEUZE.waarom}`);
  console.error(`uitvoer van ons eigen serverproces:\n${serverUit().slice(-600)}`);
  opruimen();
  process.exit(1);
}
/* ----------------------------------------------------------------------------
   DE BEHEERSLEUTEL — MET EEN WACHT, EN NIET ÉÉN BLIK
   ----------------------------------------------------------------------------
   GEMETEN OP 5 DECEMBER 2026, in één ronde van `schaalbaarheid.test.mjs`:
   vier onderdelen (3, 5, 6 en 8) meldden `GEEN METING — geen beheersleutel`,
   en de toets "wat NIET is gemeten, draagt een reden" werd rood omdat
   "geen beheersleutel" zeventien tekens is en die poort er dertig eist.

   HIER STOND ÉÉN `existsSync`, direct nadat de server antwoordde op `/`.
   `wachtTotLuistert()` meet dat de server LUISTERT; de ontwikkelserver
   schrijft zijn sleutelbestand daar los van. Tussen die twee ligt een race, en
   die valt alleen op een drukke machine op — op deze machine liepen op dat
   moment vijf volledige suites naast elkaar.

   DIE RACE MAAKT GEEN VERKEERDE METING MAAR WEL EEN VERLOREN METING, en zij
   leest als de tweede: vier onderdelen op GEEN METING, met een reden die
   niets over schaalbaarheid zegt. Er wordt daarom kort gewacht, en een
   uitblijvende sleutel draagt nu een reden van betekenis in plaats van twee
   woorden.

   EN DE RACE WAS NIET DE ENIGE OORZAAK VAN DAT BEELD. Een BEZETTE poort geeft
   exact dezelfde vier onderdelen zonder sleutel — de sleutel wordt dan door een
   vreemde server in diens eigen opslagmap geschreven — en geen wachtlus lost
   dat op. Die kant is gemeten en gerepareerd bij `kiesPoort()` hierboven. Deze
   wachtlus blijft staan voor het geval dat zij werkelijk dekt: onze eigen
   server luistert, maar heeft de sleutel nog niet weggeschreven.
-------------------------------------------------------------------------- */
const sleutelbestand = join(OPSLAG, 'beheersleutel.txt');
{
  const tot = Date.now() + 10000;
  while (Date.now() < tot && !existsSync(sleutelbestand)) await wacht(100);
  beheersleutel = existsSync(sleutelbestand)
    ? (readFileSync(sleutelbestand, 'utf8').trim() || null)
    : null;
}
/* De reden die de onderdelen hieronder doorgeven als de sleutel er niet is.
   Eén tekst op één plek, want vier onderdelen gebruiken hem. */
const GEEN_SLEUTEL = 'de ontwikkelserver heeft binnen tien seconden geen beheersleutel in '
  + `${OPSLAG} geschreven; de interne beheerroutes hangen achter die sleutel, dus dit onderdeel `
  + 'is NIET GEMETEN — en dat is iets anders dan een onderdeel dat nul oplevert';

const geheugenVoor = rssKb(server.pid);
const opslagVoor = mapBytes(OPSLAG);
uit(`opstelling     ${BASIS}  (PID ${server.pid})`);
uit(`poort          ${POORTKEUZE.gekozen_door} — ${POORTKEUZE.waarom}`);
uit(`eigen server   ${OPSTELLING.waarom}`);
uit(`opslag         ${OPSLAG}`);
uit(`geheugen voor  ${geheugenVoor === null ? 'niet te meten' : `${nf(Math.round(geheugenVoor / 1024))} MB RSS`}`);
uit('');

/* HET PIEKGEHEUGEN, en niet alleen begin en eind. Gemeten over een hele ronde
   ging het RSS van het serverproces van 1.015 MB naar 652 MB: de afvalophaler
   had tussentijds geruimd. Een eindstand alleen zegt dus niets over wat het
   proces op zijn zwaarste moment nodig had.

   DIT GETAL IS DE ONDERGRENS en niet de piek: het gaat over het serverproces
   alleen. De bemonstering hieronder meet de hele procesboom; zie de kop bij
   `rssKb`. */
let piekEigenSynchroonKb = geheugenVoor || 0;

/* DE BEMONSTERING LOOPT NAAST DE PROEF, van hier tot na het herstelgedrag. */
bemonsteren = true;
const bemonsteraar = bemonsterGeheugen(server.pid);

const uitkomsten = [];
for (const o of ONDERDELEN) {
  const voorKb = rssKb(server.pid);
  const voorOpslag = mapBytes(OPSLAG);
  venster = nieuwVenster();
  let r;
  try { r = await o.fn(); } catch (e) { r = { n: 0, waarschuwing: `de meting viel om: ${e.message}` }; }
  const vensterVanDitOnderdeel = venster;
  venster = null;
  const naKb = rssKb(server.pid);
  if (naKb !== null) piekEigenSynchroonKb = Math.max(piekEigenSynchroonKb, naKb);
  /* ÉÉN SYNCHRONE MOMENTOPNAME VAN DE BOOM, op de grens van dit onderdeel.
     Zij kost één `ps` per onderdeel — twaalf in de hele proef — en vult
     precies het gat dat de bemonsteraar laat vallen bij een onderdeel dat de
     gebeurtenislus blokkeert. `null` betekent dat `ps` niets gaf of dat de PID
     niet in de tabel stond; dat is iets anders dan nul kilobyte. */
  const boomGrens = boomOnder(server.pid, ontleedPs(psLijstSynchroon()));
  const boomGrensKb = boomGrens.length ? boomGrens.reduce((a, p) => a + p.rss_kb, 0) : null;
  if (boomGrensKb !== null && boomGrensKb > geheugen.piekBoomGrensKb) {
    geheugen.piekBoomGrensKb = boomGrensKb;
  }
  const naOpslag = mapBytes(OPSLAG);

  const meting = {
    nr: o.nr, naam: o.naam, ...r,
    geheugen_mb: naKb === null ? null : Number((naKb / 1024).toFixed(1)),
    geheugen_delta_mb: (naKb === null || voorKb === null) ? null : Number(((naKb - voorKb) / 1024).toFixed(1)),
    /* WAT `geheugen_mb` IS. Zonder deze regel staat er een getal in MB bij een
       onderdeel dat een browser start, en leest dat als het geheugen van dat
       onderdeel. Het is het RSS van het serverproces alleen. */
    geheugen_grootheid:
      'RSS van het serverproces ALLEEN, op één moment na dit onderdeel — een ONDERGRENS. '
      + 'De browser van de PDF-stap is een kindproces van die server en zit er niet in.',
    geheugen_boom_piek_mb: vensterVanDitOnderdeel.piekBoomKb
      ? Number((vensterVanDitOnderdeel.piekBoomKb / 1024).toFixed(1)) : null,
    geheugen_boom_bemonsteringen: vensterVanDitOnderdeel.n,
    /* DE MOMENTOPNAME OP DE GRENS, en zij heeft een eigen naam omdat zij een
       andere grootheid is dan de piek hierboven. Zie de kop bij
       `psLijstSynchroon()`: zeven van de twaalf onderdelen kregen nul
       bemonsteringen, en bij onderdeel 7 en 12 komt dat doordat `spawnSync` de
       gebeurtenislus stilzet. */
    geheugen_boom_grens_mb: boomGrensKb === null ? null : Number((boomGrensKb / 1024).toFixed(1)),
    geheugen_boom_grootheid: vensterVanDitOnderdeel.n > 0
      ? `BEMONSTERD tijdens dit onderdeel — de hoogste van ${vensterVanDitOnderdeel.n} `
        + `momentopname(n) van ${BEMONSTERING_MS} ms over de hele procesboom`
      : 'NIET BEMONSTERD — de bemonsteraar is tijdens dit onderdeel niet aan de beurt geweest '
        + '(een synchroon kindproces zet de gebeurtenislus stil). `geheugen_boom_grens_mb` is '
        + 'daarom ÉÉN synchrone momentopname NA het onderdeel, en dat is geen piek: het zware '
        + 'moment kan ervóór liggen.',
    opslag_delta_bytes: naOpslag.bytes - voorOpslag.bytes,
    opslag_delta_bestanden: naOpslag.bestanden - voorOpslag.bestanden,
    verzoeken_naar_buiten_per_eenheid: o.naarBuiten,
    toelichting_naar_buiten: o.toelichting,
  };
  uitkomsten.push(meting);

  uit(`${String(o.nr).padStart(2)} · ${o.naam}`);
  if (r.nietVanToepassing || r.nietGemeten) {
    uit(`     ${r.nietVanToepassing ? 'NIET VAN TOEPASSING' : 'NIET GEMETEN'} — ${r.waarschuwing}`);
    uit('');
    continue;
  }
  if (!r.n) {
    uit(`     GEEN METING — ${r.waarschuwing || 'onbekende reden'}`);
    uit('');
    continue;
  }
  uit(`     ${r.n}/${r.totaal} metingen · gemiddeld ${nf(r.gemiddelde)} · p50 ${nf(r.p50)} · p90 ${nf(r.p90)} · p95 ${nf(r.p95)} · hoogste ${nf(r.hoogste)} ${r.eenheid || 'ms'}`);
  /* DE TWEE PERCENTAGES NAAST ELKAAR, en het tweede alleen als er iets is
     geweigerd. Zo kan 'foutpercentage 0,0 %' niet lezen als 'alles is gelukt'
     terwijl één van de drie ketens met een reden heeft geweigerd. */
  uit(`     foutpercentage ${nf(r.foutpercentage, 1)} %`
    + (r.geweigerd
      ? ` · gemotiveerd geweigerd ${nf(r.weigeringspercentage, 1)} % (${r.geweigerd}) — GEEN fout van de keten`
      : '')
    + `${r.waarschuwing ? ` · ${r.waarschuwing}` : ''}`);
  for (const w of r.weigeringen || []) {
    uit(`       weigering: ${[w.gemeente, w.status].filter(Boolean).join(' ')} — ${w.waarom || 'zonder reden'}`);
  }
  uit(`     geheugen ${meting.geheugen_mb === null ? '—' : `${nf(meting.geheugen_mb, 1)} MB RSS`}`
    + `${meting.geheugen_delta_mb === null ? '' : ` (${meting.geheugen_delta_mb >= 0 ? '+' : ''}${nf(meting.geheugen_delta_mb, 1)} MB)`}`
    + ' van het serverproces ALLEEN — ONDERGRENS'
    + (meting.geheugen_boom_piek_mb !== null
      ? `; procesboom piek ${nf(meting.geheugen_boom_piek_mb, 1)} MB over ${meting.geheugen_boom_bemonsteringen} bemonstering(en)`
      : meting.geheugen_boom_grens_mb !== null
        /* NIET BEMONSTERD, maar wél een getal — en het zegt zelf wat het is.
           Hier stond niets, en dan las een onderdeel als "geen geheugen". */
        ? `; procesboom ${nf(meting.geheugen_boom_grens_mb, 1)} MB als ÉÉN momentopname op de grens `
          + '(niet bemonsterd: dit onderdeel zette de gebeurtenislus stil)'
        : '; procesboom NIET GEMETEN — geen bemonstering en geen momentopname'));
  uit(`     opslag ${meting.opslag_delta_bytes >= 0 ? '+' : ''}${nf(meting.opslag_delta_bytes)} B in `
    + `${meting.opslag_delta_bestanden >= 0 ? '+' : ''}${nf(meting.opslag_delta_bestanden)} bestand(en)`);
  uit(`     naar buiten: ${o.naarBuiten} verzoek(en) per eenheid — ${o.toelichting || 'geen toelichting'}`);
  if (r.extra) uit(`     ${r.extra}`);
  uit('');
}

/* ----------------------------------------------------------------------------
   DE ACHTSTE GROOTHEID — HERSTELGEDRAG
   ----------------------------------------------------------------------------
   §65 noemt het als grootheid en niet als onderdeel, en het is de enige die
   NA de belasting moet worden gemeten: komt de keten terug, of blijft zij
   beschadigd achter?
-------------------------------------------------------------------------- */
uit('-'.repeat(104));
uit('HERSTELGEDRAG — na alle belasting, komt de keten terug?');
uit('-'.repeat(104));
const herstel = {};
{
  const een = await eenRapportage({
    straat: 'Westblaak', huisnummer: 180, plaats: 'Rotterdam', vastgoedtype: 'kantoorpand', rol: 'eigenaar',
  }, `schaal-herstel-${Date.now().toString(36)}`);
  herstel.na_belasting = { status: een.status, ms: een.ms, ok: een.ok };
  uit(`  één nieuwe rapportage na alles: ${een.status} in ${nf(een.ms)} ms`);

  const kop = beheersleutel ? { 'x-beheer-sleutel': beheersleutel } : {};
  const st = await haal('/api/intern/beheer/overzicht', { headers: kop });
  const w = st.json?.wachtrij || {};
  herstel.wachtrij = w;
  uit(`  wachtrij: diepte ${w.diepte ?? '?'} · actief ${w.actief ?? '?'} · herkansingen in de wacht ${w.herkansingen_in_de_wacht ?? '?'}`
    + ` · uitzonderingen ${w.uitzonderingen ?? '?'}`);

  /* DE BEMONSTERING STOPT HIER EN NIET EERDER: de rapportage hierboven is de
     laatste belasting, en die hoort in de piek te zitten. */
  bemonsteren = false;
  await bemonsteraar;

  const geheugenNa = rssKb(server.pid);
  herstel.geheugen_mb = geheugenNa === null ? null : Number((geheugenNa / 1024).toFixed(1));
  herstel.geheugen_groei_mb = (geheugenNa === null || geheugenVoor === null)
    ? null : Number(((geheugenNa - geheugenVoor) / 1024).toFixed(1));

  /* ==========================================================================
     TWEE GETALLEN MET ELK EEN EIGEN NAAM, en de eerste noemt zich een
     ONDERGRENS. Hier stond één veld `geheugen_piek_mb` dat alleen het
     serverproces mat en zich in de uitvoer "PIEK ... MB tijdens de proef"
     noemde. Dat veld is met opzet WEG en niet hernoemd: wie hem nog leest,
     hoort een ontbrekende sleutel te zien en niet stil een ander getal.
     ====================================================================== */
  /* BEIDE GETALLEN KOMEN UIT DEZELFDE BEMONSTERINGEN, en dat is een
     voorwaarde en geen gemak: zou de ene uit de bemonstering komen en de
     andere uit de synchrone meting op de onderdeelgrenzen, dan kon de
     ondergrens HOGER uitkomen dan de piek waar hij in zit, en dan is de
     verhouding tussen de twee getallen geen uitspraak meer. De synchrone
     meting is alleen de TERUGVAL voor het geval `ps` niets gaf. */
  const piekEigenKb = geheugen.n ? geheugen.piekEigenKb : piekEigenSynchroonKb;
  herstel.geheugen_piek_eigen_proces_mb = piekEigenKb ? Number((piekEigenKb / 1024).toFixed(1)) : null;
  herstel.geheugen_piek_eigen_proces_is_ondergrens = true;
  herstel.geheugen_piek_eigen_proces_bron = geheugen.n
    ? 'dezelfde bemonsteringen als de procesboom'
    : 'de synchrone meting op de onderdeelgrenzen — de bemonstering gaf geen enkel antwoord';
  herstel.geheugen_piek_procesboom_mb = geheugen.piekBoomKb
    ? Number((geheugen.piekBoomKb / 1024).toFixed(1)) : null;
  herstel.geheugen_bemonsteringen = geheugen.n;
  /* DE HOOGSTE SYNCHRONE MOMENTOPNAME, als eigen grootheid. Hij hoort NAAST
     de bemonsterde piek en niet erin: de een komt uit een lus die stilvalt
     zodra een onderdeel de gebeurtenislus blokkeert, de ander uit twaalf
     momentopnamen op de onderdeelgrenzen. Twee bronnen in één getal is geen
     uitspraak meer. */
  herstel.geheugen_piek_procesboom_op_grenzen_mb = geheugen.piekBoomGrensKb
    ? Number((geheugen.piekBoomGrensKb / 1024).toFixed(1)) : null;
  herstel.geheugen_onderdelen_zonder_bemonstering = uitkomsten
    .filter((u) => u.geheugen_boom_bemonsteringen === 0)
    .map((u) => ({
      nr: u.nr,
      naam: u.naam,
      /* `null` hier betekent: geen bemonstering EN geen momentopname. Dat is
         NIET GEMETEN, en het staat er als null en niet als nul. */
      grens_mb: u.geheugen_boom_grens_mb ?? null,
    }));
  herstel.geheugen_bemonstering_ms = BEMONSTERING_MS;
  herstel.geheugen_bemonsteringen_zonder_antwoord = geheugen.zonderAntwoord;
  herstel.geheugen_boom_op_het_zwaarste_moment = geheugen.zwaarsteBoom.map((p) => ({
    pid: p.pid, naam: p.naam, mb: Number((p.rss_kb / 1024).toFixed(1)),
  }));
  herstel.geheugen_buiten_het_eigen_proces_mb =
    (herstel.geheugen_piek_procesboom_mb === null || herstel.geheugen_piek_eigen_proces_mb === null)
      ? null
      : Number((herstel.geheugen_piek_procesboom_mb - herstel.geheugen_piek_eigen_proces_mb).toFixed(1));
  herstel.geheugen_toelichting =
    'Twee grootheden over DEZELFDE bemonsteringen. `geheugen_piek_eigen_proces_mb` is het RSS van '
    + 'het serverproces alleen en dus een ONDERGRENS: de browser die de PDF-stap start, is een '
    + 'kindproces en zit er niet in. `geheugen_piek_procesboom_mb` telt de hele procesboom onder '
    + 'die PID. Ook dat getal is bemonsterd en niet continu — het is de hoogste van '
    + `${geheugen.n} momentopnamen van ${BEMONSTERING_MS} ms, dus een piek tussen twee `
    + 'momentopnamen is niet gezien.';
  const opslagNa = mapBytes(OPSLAG);
  herstel.opslag = { bytes: opslagNa.bytes, bestanden: opslagNa.bestanden };
  uit(`  geheugen nu:    ${herstel.geheugen_mb === null ? '—' : `${nf(herstel.geheugen_mb, 1)} MB RSS`}`
    + `${geheugenVoor === null ? '' : `, ${nf(Math.round(geheugenVoor / 1024))} MB bij de start`}`);
  uit(`  ONDERGRENS:     ${herstel.geheugen_piek_eigen_proces_mb === null ? '—' : `${nf(herstel.geheugen_piek_eigen_proces_mb, 1)} MB`}`
    + ` — het hoogste RSS van het serverproces ALLEEN (${geheugen.n} bemonsteringen van ${BEMONSTERING_MS} ms)`);
  uit(`  PIEK:           ${herstel.geheugen_piek_procesboom_mb === null ? 'niet gemeten' : `${nf(herstel.geheugen_piek_procesboom_mb, 1)} MB`}`
    + ` — de hele PROCESBOOM onder die PID, ${geheugen.n} bemonsteringen`
    + `${herstel.geheugen_buiten_het_eigen_proces_mb === null ? ''
      : `; ${nf(herstel.geheugen_buiten_het_eigen_proces_mb, 1)} MB daarvan zat BUITEN het serverproces`}`);
  for (const p of herstel.geheugen_boom_op_het_zwaarste_moment.slice(0, 6)) {
    uit(`                  pid ${p.pid} ${p.naam} — ${nf(p.mb, 1)} MB`);
  }
  uit('  LET OP: het RSS zakte tijdens de proef ook weer, dus de eindstand zegt niets over het');
  uit('  zwaarste moment. En de PIEK is BEMONSTERD en niet continu: hij is de hoogste van de');
  uit('  momentopnamen, dus zelf ook een ondergrens van de werkelijke piek.');
  uit(`  opslag:   ${nf(opslagNa.bytes)} bytes in ${nf(opslagNa.bestanden)} bestanden`
    + ` (was ${nf(opslagVoor.bytes)} in ${nf(opslagVoor.bestanden)})`);
  /* HET AANTAL RAPPORTAGES WORDT GETELD, niet geschat. Mijn eerste versie deelde
     door `bestanden / 4` op de aanname dat elke rapportage vier bestanden
     oplevert; dat is een aanname en een rapportage zonder PDF heeft er drie. */
  const mappen = readdirSync(OPSLAG).filter((naam) => {
    try { return statSync(join(OPSLAG, naam)).isDirectory(); } catch { return false; }
  });
  herstel.rapportages_op_schijf = mappen.length;
  herstel.bytes_per_rapportage = mappen.length ? Math.round(opslagNa.bytes / mappen.length) : null;
  uit(`  ${mappen.length} rapportagemappen op schijf — gemiddeld `
    + `${nf(herstel.bytes_per_rapportage)} bytes per rapportage`);
}
uit('');

const gemeten = uitkomsten.filter((u) => u.n > 0).length;
const nvt = uitkomsten.filter((u) => u.nietVanToepassing).length;
const niet = uitkomsten.filter((u) => u.nietGemeten || (!u.n && !u.nietVanToepassing)).length;

uit('='.repeat(104));
uit(`GEMETEN ${gemeten}/12 · NIET VAN TOEPASSING ${nvt} · NIET GEMETEN ${niet}`);
uit('');
uit('WAT DEZE PROEF NIET MEET, en dat hoort er met evenveel nadruk bij:');
uit('  · PRODUCTIE. Dit is één machine met een lokale opslag, één proces en een');
uit('    gelijktijdigheidsgrens van twee. Een uitrol heeft andere latentie, andere');
uit('    grenzen en meer processen.');
uit('  · DE SNELHEIDSGRENZEN VAN DE BRONNEN. PDOK, 3DBAG en PVGIS hebben er, en wij');
uit('    kennen ze niet. Een doorzet hier zegt niets over veertig echte klanten.');
uit('  · DE BEGRENZERS. De tempogrenzen zijn voor deze proef verhoogd, anders meet zij');
uit('    de begrenzer in plaats van de keten. Dat de begrenzers werken, is elders getoetst.');
uit('  · DE SCHAAL VAN EEN GEMEENTE. Onderdeel 2 meet voor gemeenten met een voorberekend');
uit('    gebiedsprofiel de PROFIELCACHE en niet de telling; wat die telling kost, staat per');
uit('    onderdeel in `gemeten_weg` en is hier NIET gemeten.');
uit('  · DE WERKELIJKE GEHEUGENPIEK. Beide geheugengetallen zijn bemonsterd en niet continu,');
uit('    en het getal over het serverproces alleen is bovendien een ondergrens.');
uit('='.repeat(104));

if (ALS_JSON) {
  const pad = join(WORTEL, 'uitvoer', 'schaalbaarheid', 'schaalbaarheid.json');
  mkdirSync(dirname(pad), { recursive: true });
  const inhoud = {
    basis: BASIS,
    /* WELKE SERVER ER IS GEMETEN, en op wiens gezag. Zonder dit stond er een
       `basis` in het dossier zonder dat iets zei of die server van deze proef
       was; met een bezette poort was hij dat niet. */
    opstelling: {
      poort: POORT,
      poort_gevraagd: POORTKEUZE.gevraagd,
      poort_gekozen_door: POORTKEUZE.gekozen_door,
      poort_waarom: POORTKEUZE.waarom,
      server_pid: server.pid,
      eigen_server_waarom: OPSTELLING.waarom,
      opslag: OPSLAG,
    },
    licht: LICHT,
    geheugen_bij_start_mb: geheugenVoor === null ? null : Number((geheugenVoor / 1024).toFixed(1)),
    geheugen_bij_start_grootheid: 'RSS van het serverproces ALLEEN — een ONDERGRENS',
    onderdelen: uitkomsten,
    herstelgedrag: herstel,
    samenvatting: { gemeten, niet_van_toepassing: nvt, niet_gemeten: niet, totaal: 12 },
  };
  writeFileSync(pad, `${JSON.stringify(inhoud, null, 2)}\n`);
  /* DE POORT GAAT MEE NAAR STDOUT, en dat is geen opsmuk. Het dossier staat op
     een VAST pad; twee proeven in dezelfde werkboom schrijven dus hetzelfde
     bestand. Wie dat bestand leest, kan zo nagaan of het van ZIJN run is — de
     poort is per run uniek omdat het besturingssysteem hem uitdeelt. Zonder dit
     veld leest een toets het dossier van een andere run zonder dat te kunnen
     merken, en dat is dezelfde fout als een vreemde server meten. */
  console.log(JSON.stringify({
    geschreven: pad, poort: POORT, server_pid: server.pid, ...inhoud.samenvatting,
  }, null, 2));
}

opruimen();
/* EXITCODE 0 OOK BIJ EEN ONTBREKENDE METING. Dit script MEET; de poort die
   afkeurt is `scripts/oplevering.mjs`. */
process.exit(0);
