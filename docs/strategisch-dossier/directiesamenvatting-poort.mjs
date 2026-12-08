#!/usr/bin/env node
/* ============================================================================
   DE DIRECTIESAMENVATTINGSPOORT — ELK AANTAL IN HET DOSSIER TEGEN ZIJN BRON
   ----------------------------------------------------------------------------
     node docs/strategisch-dossier/directiesamenvatting-poort.mjs [--json] [--volledig]

   §12 van de Final Activation Order vraagt twee dingen die als MELDING al vaak
   zijn opgeschreven en als METING nog niet bestonden:

     1. "Gebruik één centrale bron voor de voortgangsrapportage."
     2. "Gebruik geen vastgepinde aantallen die bij iedere nieuwe release
         handmatig aangepast moeten worden. De rapportage moet de actuele
         gevalideerde gegevens lezen."

   En §12 noemt de acht posten waarop de vier documenten — requirementsmatrix,
   directiesamenvatting, actielijst en actuele metingen — met elkaar in strijd
   bleken: requirementsaantallen, statuswaarden, testaantallen, reviewstatus,
   geografische dekking, commerciële acceptatie, releasevoorwaarden en externe
   afhankelijkheden.

   WAAROM DEZE POORT BESTAAT, in de woorden van het eindrapport zelf: *"Deze
   tabel wordt door geen enkele poort tegen requirements.mjs gelegd; dat is de
   reden dat zij stil kon verouderen."* De statustabel van §5 droeg 36 lokaal
   operationeel, 22 gedeeltelijk en 1 extern geblokkeerd over 63 requirements
   terwijl de matrix 53 / 6 / 0 over 63 mat; dezelfde veroudering stond in
   scopedekking.md. De reparatie van 5 december heeft die tabel bijgewerkt en
   de reden dat zij kon verouderen NIET weggenomen. Deze poort neemt die reden
   weg.

   ───────────────────────── DE EIGENSCHAP DIE WORDT GEMETEN ──────────────────
   Niet "staat er het goede getal" maar: **elk aantal in een dossierdocument
   komt uit een leesbare bron, of staat er als gedateerde momentopname.**

   Daarom drie uitslagen per claim, en niet twee:

     UIT_DE_BRON              het getal is gelijk aan wat de bron NU meet
     GEDATEERDE_MOMENTOPNAME  het getal wijkt af en de tekst zegt uitdrukkelijk
                              dat het een voorbije stand is, met een datum erbij
     VEROUDERD                het getal wijkt af en de tekst draagt het als de
                              huidige stand — dit is de enige uitslag die de
                              poort rood maakt

   EN EEN BRONVERMELDING IS GEEN MOMENTOPNAME. Dat onderscheid doet hier al het
   werk. "Gemeten met `node requirements.mjs --json` op 5 december 2026" noemt
   een datum en een bron, maar bewéért dat dit de stand is; zo'n claim moet dus
   nog kloppen. "Deze tabel was tot 5 december verouderd" en "de drie getallen
   hierboven zijn een momentopname en zijn achterhaald" zeggen iets anders: het
   getal hoorde bij een voorbij moment. Alleen die tweede soort mag afwijken.
   Zou een datum alleen genoeg zijn, dan kon deze poort nooit rood worden en
   meet zij niets — precies de valkuil die deze repository veertien keer heeft
   gemeten.

   ───────────────────────── WAT ZIJ NIET PINT ────────────────────────────────
   GEEN AANTAL EN GEEN VINDPLAATS. Er staat in dit bestand geen enkel verwacht
   getal en geen enkele bestandsnaam met regelnummer. De bron wordt bij elke
   run opnieuw gelezen; de documenten worden bij elke run opnieuw gevonden. Een
   nieuw document in deze map wordt automatisch meegenomen, en een document dat
   verdwijnt haalt geen toets om.

   ───────────────────────── WAT BUITEN DE METING VALT, EN WAAROM ─────────────
   DE OPDRACHTDOCUMENTEN (`NN-opdracht-*.md`). Hun getallen zijn de woorden van
   de opdrachtgever en geen meting van deze repository. Ze bijwerken zou de
   opdracht herschrijven. De klasse komt uit de NAAM en niet uit een lijst, dus
   een vijfde opdracht valt er vanzelf ook buiten.

   CODEBLOKKEN. Wat tussen ``` staat is een afdruk van wat een commando ZEI.
   Een afdruk bijwerken maakt er een verzinsel van. Zulke treffers worden
   geteld en gemeld als AFDRUK, en maken de poort niet rood.

   DE CLUSTERTELLING VAN externe-blokkades.md. Dat document telt CLUSTERS in
   een eigen A/B/C-indeling; het register telt GATEN in de vijf eindstanden van
   §11. Die twee eenheden tegen elkaar leggen is hoe een verkeerd getal wordt
   geboren, dus de claimvorm voor externe afhankelijkheden eist het woord
   `gaten` of `regels` en laat een clustertelling met opzet onaangeroerd.
   ========================================================================== */
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..');
export const DOSSIERMAP = HIER;

/* ============================================================================
   HET DOSSIER INLEZEN
   ========================================================================== */

/** Draagt de naam van dit bestand dat het een OPDRACHT is en geen rapportage? */
export function isOpdracht(bestandsnaam) {
  return /^\d{2}-opdracht-/.test(basename(bestandsnaam));
}

export function dossierdocumenten(map = DOSSIERMAP) {
  return readdirSync(map, { withFileTypes: true })
    .filter((d) => d.isFile() && d.name.endsWith('.md'))
    .map((d) => d.name)
    .sort();
}

/* ============================================================================
   EEN MARKDOWNDOCUMENT IN BLOKKEN
   ----------------------------------------------------------------------------
   Een blok is een reeks aaneengesloten niet-lege regels. Dat is grof en het is
   genoeg: een momentopnamemarkering staat in de praktijk in dezelfde alinea of
   in het citaatblok ernaast, en een fijnere ontleding zou een
   markdown-ontleder worden — een tweede component voor iets wat met regels is
   te doen.
   ========================================================================== */
export function blokken(tekst) {
  const regels = tekst.split('\n');
  const uit = [];
  let huidig = null;
  let inCode = false;
  regels.forEach((regel, i) => {
    const nr = i + 1;
    if (/^\s*```/.test(regel)) {
      inCode = !inCode;
      /* De fencelijn zelf hoort bij het codeblok, zodat een open fence niet
         als gewone alinea doorgaat. */
      if (huidig) huidig.regels.push({ nr, regel, code: true });
      return;
    }
    if (regel.trim() === '' && !inCode) {
      huidig = null;
      return;
    }
    if (!huidig) {
      huidig = { index: uit.length, regels: [], code: inCode, citaat: false };
      uit.push(huidig);
    }
    huidig.regels.push({ nr, regel, code: inCode });
    if (inCode) huidig.code = true;
  });
  for (const b of uit) {
    b.tekst = b.regels.map((r) => r.regel).join('\n');
    b.citaat = b.regels.length > 0 && b.regels.every((r) => /^\s*>/.test(r.regel) || r.regel.trim() === '>');
    b.eerste_regel = b.regels[0]?.nr ?? 0;
  }
  return uit;
}

/* ============================================================================
   DATUM EN MARKERING
   ========================================================================== */
const MAANDEN = 'januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december';
const DATUM = new RegExp(`(\\b\\d{1,2}\\s+(?:${MAANDEN})(?:\\s+\\d{4})?\\b|\\b\\d{4}-\\d{2}-\\d{2}\\b)`, 'i');

/* ============================================================================
   EEN REGELAFBREKING MAG EEN DATUM OF EEN MARKERING NIET VERBERGEN
   ----------------------------------------------------------------------------
   GEMETEN WAAROM DIT ERBIJ MOEST. `05-stand-final-activation.md` draagt
   bovenaan de zin "Elk getal hieronder is in die sessie gemeten" — precies de
   markering die zijn getallen als momentopname aanmerkt. In het bestand staat
   die zin over twee regels, met een `>` ervoor:

       > ... Elk getal hieronder is in die sessie
       > gemeten; wat niet is gemeten staat als NIET GEMETEN.

   Een `includes('in die sessie gemeten')` op de ruwe tekst vindt dat niet, en
   dan meldde deze poort twee verouderingen in een document dat zichzelf
   uitdrukkelijk als momentopname neerzet. Dezelfde val geldt voor een datum die
   over een regelafbreking valt ("5 en 6 december / 2026").

   DEZE FUNCTIE HAALT DUS HET CITAATTEKEN EN DE REGELAFBREKINGEN WEG voordat er
   wordt gezocht. Dat verzwakt niets: het maakt dezelfde tekst leesbaar als wat
   een mens leest.
   ========================================================================== */
export function normaliseer(tekst) {
  return String(tekst)
    .split('\n')
    .map((r) => r.replace(/^\s*>+\s?/, ''))
    .join(' ')
    .replace(/\s+/g, ' ');
}

export function heeftDatum(tekst) {
  return DATUM.test(normaliseer(tekst));
}

/* DE MARKEERWOORDEN, en waarom juist deze. Elk van hen zegt dat het getal bij
   een VOORBIJ moment hoort. Geen van hen zegt alleen waar het getal vandaan
   komt — "gemeten met", "gemeten op" en "bron" staan er met opzet NIET bij,
   want dat zijn bronvermeldingen en die beweren juist dat het nog klopt.

   DEZE LIJST MAG GROEIEN EN NOOIT MET EEN BRONVERMELDING. Komt er een woord
   bij dat alleen een herkomst noemt, dan kan deze poort niet meer rood worden.
   De toets ernaast bewaakt dat met een eigen geval. */
export const MARKEERWOORDEN = Object.freeze([
  'momentopname',
  'achterhaald',
  'verouderd',
  'was tot',
  'van toen',
  'niet opnieuw gemeten',
  'in die sessie gemeten',
  'historische stand',
  'inmiddels',
  'de oude stand',
]);

export function heeftMarkering(tekst) {
  const laag = normaliseer(tekst).toLowerCase();
  return MARKEERWOORDEN.some((w) => laag.includes(w));
}

/**
 * Markeert dit blok ZELF zijn getallen als een voorbije stand?
 *
 * EEN MOMENTOPNAME MOET ZICHZELF MARKEREN, en dat is de derde aanscherping uit
 * de eerste run. Deze functie keek eerst ook naar het citaatblok ERNAAST, en
 * dat liep mis op twee buren die het tegenovergestelde zeggen:
 *
 *   scopedekking.md  "De drie getallen in de regel hierboven zijn een
 *                     momentopname en zijn achterhaald."   → de buur IS voorbij
 *   eindrapport.md   "Deze tabel WAS tot 5 december 2026 verouderd."
 *                                                          → de buur is JUIST bij
 *
 * Beide dragen een datum en een markeerwoord, en zij betekenen het omgekeerde
 * van elkaar. Dat verschil uit proza halen is een taalkundige gok; een blok dat
 * zichzelf markeert is een feit. Het gevolg is dat een document dat een voorbij
 * getal in gewone tekst laat staan, nu rood wordt totdat de markering in
 * HETZELFDE blok staat — en dat is precies de kant waarop een poort hoort te
 * falen.
 */
export function isMomentopname(bs, index) {
  const b = bs[index];
  return Boolean(b && heeftDatum(b.tekst) && heeftMarkering(b.tekst));
}

/**
 * Draagt het DOCUMENT bovenaan een markering die al zijn getallen als voorbije
 * stand aanmerkt? Dat doet `05-stand-final-activation.md` met zoveel woorden:
 * "Elk getal hieronder is in die sessie gemeten."
 *
 * De kop is de eerste citaat- of alineablok vóór de eerste `##`-kop. Verder
 * dan dat wordt niet gekeken, want anders markeert één voetnoot onderaan het
 * hele document.
 */
export function documentIsMomentopname(bs) {
  for (const b of bs) {
    if (/^\s*##\s/m.test(b.tekst)) break;
    if (heeftDatum(b.tekst) && heeftMarkering(b.tekst)) return true;
  }
  return false;
}

/* ============================================================================
   GETALLEN MET EEN DUIZENDPUNT
   ----------------------------------------------------------------------------
   Dit dossier schrijft `3.676` en `7.750`. `Number('3.676')` geeft 3.676 en
   dat is geen tikfout van de lezer maar een stille factor duizend in een
   poort. Daarom één functie, en de toets ernaast heeft er een geval voor.
   ========================================================================== */
export function getal(s) {
  if (typeof s !== 'string') return null;
  const schoon = s.replace(/[^\d]/g, '');
  if (!schoon) return null;
  return Number(schoon);
}

/* ============================================================================
   EEN RODE POORT SLUIT MET EEN FOUTCODE AF — EN DAT IS GEEN ONLEESBARE BRON
   ----------------------------------------------------------------------------
   GEMETEN WAAROM DIT NODIG WAS. `scripts/release/eindcriteria.mjs --json` drukt
   geldige JSON af en sluit af met 1 zolang het eindoordeel GEEN_PASS is — zo
   hoort een poort zich te gedragen. Een `execFileSync` zonder deze opvang gooit
   daarop, en dan meldde de post Releasevoorwaarden "BRON NIET LEESBAAR" terwijl
   de bron juist precies deed wat zij moest doen.

   DAT IS DE DUURSTE SOORT MEETFOUT IN DEZE REPOSITORY: een RODE poort die als
   een ONTBREKENDE meting leest. Het verschil tussen "niet gemeten" en "gemeten
   en rood" is het hele verschil tussen deze twee uitslagen.

   ALLEEN EEN LEGE OF ONPARSEERBARE UITVOER IS NOG EEN ONLEESBARE BRON, en dan
   gooit deze functie door met de oorspronkelijke fout erbij.
   ========================================================================== */
export function leesJsonOokBijFoutcode(script, args = [], { cwd = WORTEL } = {}) {
  let uit = null;
  try {
    uit = execFileSync('node', [script, ...args], { cwd, maxBuffer: 1e9 }).toString();
  } catch (e) {
    uit = e.stdout ? e.stdout.toString() : '';
    if (!uit.trim()) throw e;
  }
  return JSON.parse(uit);
}

/* ============================================================================
   DE ACHT POSTEN VAN §12
   ----------------------------------------------------------------------------
   Per post: waar de bron staat, hoe die wordt gelezen, en welke CLAIMVORMEN in
   een document over die post gaan.

   EEN CLAIMVORM IS EEN PATROON EN GEEN VINDPLAATS. Hij beschrijft hoe een
   bewering over dit getal in deze documenten KLINKT. `uit` haalt uit de
   treffer het getal en de sleutel van de bronwaarde waartegen het moet worden
   gelegd; geeft hij `null`, dan is de treffer geen claim over deze post en
   wordt er niets over gezegd. Dat laatste is de rem op valse bevindingen:
   een gemiste claim kost een meting, een verzonnen claim kost het vertrouwen.

   `duur` zegt of de bron goedkoop is. Een dure bron wordt alleen met
   `--volledig` gelezen en levert anders `null` — NIET GEMETEN, de derde stand.
   ========================================================================== */

/* De statuswoorden van §75, uit requirements.mjs zelf gelezen en niet hier
   herhaald: een tweede lijst loopt uiteen met de eerste. */
async function statusvocabulaire() {
  const m = await import('./requirements.mjs');
  return m.STATUS;
}

/* DE PROZALABELS PER STATUS. Deze afbeelding is onvermijdelijk: §5 van het
   eindrapport schrijft "lokaal operationeel" in gewone taal en de matrix draagt
   `LOKAAL_OPERATIONEEL`. Wat de toets ernaast bewaakt, is dat ELKE status van
   §75 hier precies één label heeft — dus een achtste status kan niet stil
   buiten deze poort vallen. */
/* De prozalabels dragen een komma en kunnen een punt of haakje krijgen; een
   label gaat dus ontsnapt in een patroon. Zonder dit leest "technisch gereed,
   wacht op externe activering" niet als tekst maar als regexonderdelen. */
const ontsnap = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const STATUSLABELS = Object.freeze({
  VOLLEDIG_OPERATIONEEL: 'volledig operationeel',
  LOKAAL_OPERATIONEEL: 'lokaal operationeel',
  MET_TESTADAPTER: 'operationeel met testadapter',
  WACHT_OP_ACTIVERING: 'technisch gereed, wacht op externe activering',
  GEDEELTELIJK: 'gedeeltelijk afgerond',
  EXTERN_GEBLOKKEERD: 'extern geblokkeerd',
  NIET_AFGEROND: 'niet afgerond',
});

/* Woorden die een getal bij `requirements` tot een TOTAALclaim maken. Zonder
   zo'n woord gaat "de 21 requirements" over een deelverzameling uit een
   eerdere ronde, en dan is een afwijking geen fout. GEMETEN: precies die
   formulering staat in commerciele-acceptatie.md en is geen veroudering. */
const TOTAALWOORDEN = [
  'status', 'eindstatus', 'operationeel', 'gedeeltelijk', 'geblokkeerd',
  'afgerond', 'staat op', 'staan op', 'matrix', 'elk met',
];

function heeftTotaalwoord(tekst) {
  const laag = tekst.toLowerCase();
  return TOTAALWOORDEN.some((w) => laag.includes(w));
}

export const POSTEN = Object.freeze([
  {
    sleutel: 'requirementsaantallen',
    post: 'Requirementsaantallen',
    bron: 'node docs/strategisch-dossier/requirements.mjs --json',
    duur: 'goedkoop',
    async meet() {
      const m = await import('./requirements.mjs');
      return { totaal: m.REQUIREMENTS.length };
    },
    claimvormen: [
      {
        naam: 'N requirements, elk ...',
        patroon: /(?<!\d)(\d{1,4})(?!\d)\s+requirements,\s+elk\b/gi,
        uit: (m) => ({ sleutel: 'totaal', waarde: getal(m[1]) }),
      },
      {
        naam: '(van de|over) N requirements, in een statuszin',
        patroon: /(?:van de|over)\s+(?<!\d)(\d{1,4})(?!\d)\s+requirements\b/gi,
        uit: (m, zin) => (heeftTotaalwoord(zin) ? { sleutel: 'totaal', waarde: getal(m[1]) } : null),
      },
    ],
  },
  {
    sleutel: 'statuswaarden',
    post: 'Statuswaarden',
    bron: 'node docs/strategisch-dossier/requirements.mjs --json (per_status)',
    duur: 'goedkoop',
    async meet() {
      const m = await import('./requirements.mjs');
      const STATUS = await statusvocabulaire();
      const uit = {};
      for (const s of Object.values(STATUS)) uit[s] = 0;
      for (const r of m.REQUIREMENTS) uit[r.status] = (uit[r.status] || 0) + 1;
      return uit;
    },
    claimvormen: [
      {
        naam: 'tabelrij met een prozalabel van §75',
        patroon: /^\|\s*([^|]+?)\s*\|\s*\**\s*(?<!\d)(\d{1,4})(?!\d)\s*\**\s*\|/gm,
        uit: (m) => {
          const label = m[1].replace(/\*/g, '').trim().toLowerCase();
          const treffer = Object.entries(STATUSLABELS).find(([, l]) => l === label);
          return treffer ? { sleutel: treffer[0], waarde: getal(m[2]) } : null;
        },
      },
      {
        naam: 'N STATUSWAARDE in proza',
        /* UIT STATUSLABELS EN NIET HERHAALD. Hier stond dezelfde zeven namen
           als letterlijke alternatie, terwijl de toelichting bij
           `statusvocabulaire()` hierboven juist zegt dat zij niet worden
           herhaald — een tweede lijst loopt uiteen met de eerste. De toets
           ernaast bewaakt al dat elke §75-status precies één label in
           STATUSLABELS heeft, dus zijn de sleutels daarvan de enige lijst die
           nodig is. Een achtste status valt er nu niet stil buiten. */
        patroon: new RegExp(`(\\d{1,4})\\s+(${Object.keys(STATUSLABELS).join('|')})\\b`, 'g'),
        uit: (m) => ({ sleutel: m[2], waarde: getal(m[1]) }),
      },
      {
        naam: 'N prozalabel van §75',
        /* ══════════ DE BLINDE HOEK VAN 6 DECEMBER 2026 ══════════════════════
           GEMETEN: scopedekking.md droeg de regel "Op 6 december 2026 mat zij
           72 requirements met 58 lokaal operationeel, 3 met testadapter, 2
           wachtend op activering en 9 gedeeltelijk", en de bron mat op diezelfde
           dag 59, 4, 1 en 8. Vier van de vijf getallen fout, en deze poort zei
           PASS met nul verouderde aantallen — want zij keek alleen naar de
           HOOFDLETTERvorm `LOKAAL_OPERATIONEEL` en niet naar het prozalabel.

           Een getal in gewone taal is net zo'n handmatig bij te werken
           vastgepind aantal als een getal in een enum, en §12 verbiedt het om
           dezelfde reden. De labels komen uit STATUSLABELS, dus is er ook hier
           geen tweede lijst. */
        patroon: new RegExp(
          `(?<!\\d)(\\d{1,4})(?!\\d)\\s+(${Object.values(STATUSLABELS).map(ontsnap).join('|')})\\b`,
          'gi',
        ),
        uit: (m) => {
          const label = m[2].trim().toLowerCase();
          const treffer = Object.entries(STATUSLABELS).find(([, l]) => l === label);
          return treffer ? { sleutel: treffer[0], waarde: getal(m[1]) } : null;
        },
      },
    ],
  },
  {
    sleutel: 'testaantallen',
    post: 'Testaantallen',
    bron: 'node scripts/toets.mjs (toetsen/suites) · node scripts/toets.mjs --lijst (bestanden)',
    duur: 'duur',
    async meet({ volledig }) {
      /* HET AANTAL TOETSBESTANDEN IS GOEDKOOP en wordt altijd gemeten: het
         komt uit dezelfde zoekfunctie die de suite gebruikt. Het aantal
         TOETSEN vraagt de hele suite — gemeten: ruim 220 seconden — en blijft
         zonder --volledig `null`, dus NIET GEMETEN en niet nul. */
      const lijst = execFileSync('node', [join(WORTEL, 'scripts', 'toets.mjs'), '--lijst'],
        { cwd: WORTEL, maxBuffer: 1e8 }).toString();
      const mb = lijst.match(/(\d[\d.]*)\s+toetsbestanden/);
      const uit = {
        toetsbestanden: mb ? getal(mb[1]) : null,
        toetsen: null,
        suites: null,
        geslaagd: null,
        gefaald: null,
      };
      if (!volledig) return uit;
      const suite = execFileSync('node', [join(WORTEL, 'scripts', 'toets.mjs')],
        { cwd: WORTEL, maxBuffer: 1e9 }).toString();
      const pak = (naam) => {
        const t = suite.match(new RegExp(`^.?\\s*ℹ ${naam} (\\d+)$`, 'm'));
        return t ? Number(t[1]) : null;
      };
      uit.toetsen = pak('tests');
      uit.suites = pak('suites');
      uit.geslaagd = pak('pass');
      uit.gefaald = pak('fail');
      return uit;
    },
    claimvormen: [
      {
        naam: 'N toetsen in M suites',
        patroon: /(\d[\d.]*)\s+toetsen in\s+(\d[\d.]*)\s+suites/gi,
        uit: (m) => ({ sleutel: 'toetsen', waarde: getal(m[1]), tweede: { sleutel: 'suites', waarde: getal(m[2]) } }),
      },
      {
        naam: 'N geslaagd, M gefaald',
        patroon: /(\d[\d.]*)\s+geslaagd,\s*(\d[\d.]*)\s+gefaald/gi,
        uit: (m) => ({ sleutel: 'geslaagd', waarde: getal(m[1]), tweede: { sleutel: 'gefaald', waarde: getal(m[2]) } }),
      },
      {
        naam: 'N toetsbestanden van de HELE suite',
        patroon: /(\d[\d.]*)\s+toetsbestanden\b/gi,
        /* DE SUITEWOORDEN ZIJN EEN AANSCHERPING UIT DE EERSTE RUN. Zonder hen
           las deze vorm "24 toetsbestanden dekken 30 bevindingen" en "24
           toetsbestanden opnieuw gedraaid" als het bestandsaantal van de HELE
           suite, en meldde twee verouderingen die er niet waren: die 24 zijn de
           toetsbestanden die bij de reviewbevindingen horen, een deelverzameling
           met een eigen noemer. Een telling over de hele suite noemt de suite. */
        uit: (m, zin) => (/\b(suite|alle|hele|totaal|toets\.mjs)\b/i.test(zin)
          ? { sleutel: 'toetsbestanden', waarde: getal(m[1]) }
          : null),
      },
    ],
  },
  {
    sleutel: 'reviewstatus',
    post: 'Reviewstatus',
    bron: 'scripts/qa/reviewrol.mjs — rol() over GEBIEDEN',
    duur: 'goedkoop',
    async meet() {
      const m = await import(`${join(WORTEL, 'scripts', 'qa', 'reviewrol.mjs')}`);
      const r = m.rol();
      /* DE VORM EERST OPGEVRAAGD en niet aangenomen: `rol()` geeft per gebied
         `ernst` (een telling per ernstklasse) en `geconfirmeerd`, en GEEN
         `bevindingen`-lijst. Een eerdere versie van deze post las
         `g.bevindingen?.length ?? 0` en meldde daardoor nul bevindingen over
         negentien gereviewde gebieden — een nul die als meting leest. */
      const ernstTotaal = (g) => Object.values(g.ernst || {}).reduce((n, v) => n + v, 0);
      return {
        gebieden: m.GEBIEDEN.length,
        met_rapport: r.filter((g) => !m.FAALSTANDEN.has(g.stand)).length,
        bevindingen: r.reduce((n, g) => n + ernstTotaal(g), 0),
        kritiek: r.reduce((n, g) => n + (g.kritiek?.length ?? 0), 0),
      };
    },
    claimvormen: [
      {
        naam: 'review over N gebieden',
        patroon: /(?:review[a-z]*|onafhankelijke)\D{0,40}?(\d{1,3})\s+gebieden\b/gi,
        uit: (m) => ({ sleutel: 'gebieden', waarde: getal(m[1]) }),
      },
      {
        naam: 'N gebieden, in een reviewzin',
        patroon: /(\d{1,3})\s+gebieden\b/gi,
        uit: (m, zin) => (/review/i.test(zin) ? { sleutel: 'gebieden', waarde: getal(m[1]) } : null),
      },
    ],
  },
  {
    sleutel: 'geografische_dekking',
    post: 'Geografische dekking',
    bron: 'data/geo/gemeenten.json en data/geo/provincies.json (aantal)',
    duur: 'goedkoop',
    async meet() {
      const lees = (p) => JSON.parse(readFileSync(join(WORTEL, p), 'utf8'));
      const g = lees('data/geo/gemeenten.json');
      const p = lees('data/geo/provincies.json');
      return {
        /* `aantal` EN de lijstlengte, want een `aantal` dat niet met zijn eigen
           lijst klopt is zelf een vastgepind getal. Loopt het uiteen, dan is de
           bron zelf stuk en zegt deze poort dat met `bron_in_strijd`. */
        gemeenten: Array.isArray(g.gemeenten) ? g.gemeenten.length : null,
        provincies: Array.isArray(g.provincies ?? p.provincies) ? (p.provincies || []).length : null,
        bron_in_strijd: (g.aantal !== (g.gemeenten || []).length) || (p.aantal !== (p.provincies || []).length),
      };
    },
    claimvormen: [
      {
        naam: 'alle N gemeenten / N van de M gemeenten',
        patroon: /(?:alle|van de)\s+(\d{1,4})\s+gemeenten\b/gi,
        uit: (m) => ({ sleutel: 'gemeenten', waarde: getal(m[1]) }),
      },
      {
        naam: 'alle N provincies / N van de M provincies',
        patroon: /(?:alle|van de)\s+(\d{1,3})\s+provincies\b/gi,
        uit: (m) => ({ sleutel: 'provincies', waarde: getal(m[1]) }),
      },
    ],
  },
  {
    sleutel: 'commerciele_acceptatie',
    post: 'Commerciële acceptatie',
    bron: 'node scripts/qa/negen-oplossingen.mjs --json',
    duur: 'goedkoop',
    async meet() {
      const uit = execFileSync('node', [join(WORTEL, 'scripts', 'qa', 'negen-oplossingen.mjs'), '--json'],
        { cwd: WORTEL, maxBuffer: 1e8 }).toString();
      const j = JSON.parse(uit);
      return { oplossingen: j.aantal, volledig: j.volledig, met_defect: j.met_defect };
    },
    claimvormen: [
      {
        naam: 'N oplossingen (volledig/geaccepteerd)',
        patroon: /(\d{1,3})\s+(?:geaccepteerde\s+)?oplossingen\b/gi,
        uit: (m, zin) => (/volledig|geaccepteerd|acceptat|keten/i.test(zin)
          ? { sleutel: 'oplossingen', waarde: getal(m[1]) }
          : null),
      },
      {
        naam: 'N volledig op alle acht vragen',
        patroon: /(\d{1,3})\s+volledig op (?:alle\s+)?acht\b/gi,
        uit: (m) => ({ sleutel: 'volledig', waarde: getal(m[1]) }),
      },
    ],
  },
  {
    sleutel: 'releasevoorwaarden',
    post: 'Releasevoorwaarden',
    bron: 'node scripts/release/eindcriteria.mjs --json',
    duur: 'duur',
    async meet({ volledig }) {
      /* DEZE BRON DRAAIT DE HELE SUITE (criterium 12) en kost daarmee minuten.
         Zonder --volledig blijft hij NIET GEMETEN; een poort die vier minuten
         kost, wordt niet gedraaid en meet daarmee niets. */
      if (!volledig) return { criteria: null, gehaald: null, niet_gehaald: null };
      /* EEN POORT DIE ROOD IS, SLUIT MET EEN FOUTCODE AF — EN DAT IS GEEN
         ONLEESBARE BRON. GEMETEN: `eindcriteria.mjs --json` drukt geldige JSON
         af en sluit af met 1 zolang het eindoordeel GEEN_PASS is. Een
         `execFileSync` zonder deze opvang gooit daarop, en dan meldde deze post
         "BRON NIET LEESBAAR" terwijl de bron juist precies deed wat zij hoort
         te doen. Dat is de duurste soort meetfout in deze repository: een rode
         poort die als een ontbrekende meting leest. De uitvoer wordt daarom uit
         `e.stdout` gehaald, en alleen een LEGE of onparseerbare uitvoer is nog
         een onleesbare bron. */
      const j = leesJsonOokBijFoutcode(join(WORTEL, 'scripts', 'release', 'eindcriteria.mjs'), ['--json']);
      return { criteria: j.criteria, gehaald: j.gehaald, niet_gehaald: j.niet_gehaald };
    },
    claimvormen: [
      {
        naam: 'N van de M eindcriteria',
        patroon: /(\d{1,3})\s+van de\s+(\d{1,3})\s+(?:harde\s+)?(?:eind)?criteria\b/gi,
        uit: (m) => ({ sleutel: 'gehaald', waarde: getal(m[1]), tweede: { sleutel: 'criteria', waarde: getal(m[2]) } }),
      },
      {
        naam: 'N eindcriteria',
        patroon: /(\d{1,3})\s+harde eindcriteria\b/gi,
        uit: (m) => ({ sleutel: 'criteria', waarde: getal(m[1]) }),
      },
    ],
  },
  {
    sleutel: 'externe_afhankelijkheden',
    post: 'Externe afhankelijkheden',
    bron: 'node docs/strategisch-dossier/verantwoording.mjs — verantwoord().per_klasse',
    duur: 'goedkoop',
    async meet() {
      const m = await import('./verantwoording.mjs');
      const u = m.verantwoord();
      return {
        gaten: u.gaten,
        open: u.open,
        EXTERN_GEBLOKKEERD: u.per_klasse.EXTERN_GEBLOKKEERD ?? null,
        AANTOONBAAR_OPGELOST: u.per_klasse.AANTOONBAAR_OPGELOST ?? null,
        DUBBEL: u.per_klasse.DUBBEL ?? null,
        NIET_VAN_TOEPASSING: u.per_klasse.NIET_VAN_TOEPASSING ?? null,
        ZELF_UITVOERBAAR_OPEN: u.per_klasse.ZELF_UITVOERBAAR_OPEN ?? null,
      };
    },
    claimvormen: [
      {
        naam: 'N gaten/regels extern geblokkeerd',
        patroon: /(\d{1,4})\s+(?:gaten|regels)[^.\n]{0,40}?extern[ _]geblokkeerd/gi,
        uit: (m) => ({ sleutel: 'EXTERN_GEBLOKKEERD', waarde: getal(m[1]) }),
      },
      {
        naam: 'N gaten staan OPEN',
        patroon: /(\d{1,4})\s+gaten staan\s+OPEN\b/gi,
        uit: (m) => ({ sleutel: 'open', waarde: getal(m[1]) }),
      },
      {
        naam: 'N van N gaten verantwoord',
        patroon: /(\d{1,4})\s+van\s+(\d{1,4})\s+gaten\b/gi,
        uit: (m) => ({ sleutel: 'gaten', waarde: getal(m[2]) }),
      },
    ],
  },
]);

/* ============================================================================
   DE UITSLAGEN
   ========================================================================== */
export const UITSLAG = Object.freeze({
  UIT_DE_BRON: 'UIT_DE_BRON',
  GEDATEERDE_MOMENTOPNAME: 'GEDATEERDE_MOMENTOPNAME',
  VEROUDERD: 'VEROUDERD',
  NIET_GEMETEN: 'NIET_GEMETEN',
  AFDRUK: 'AFDRUK',
  OPDRACHT: 'OPDRACHT',
});

/** De uitslagen die de poort rood maken. */
export const ROOD = Object.freeze([UITSLAG.VEROUDERD]);

/**
 * Legt één claim tegen de bron.
 *
 * DRIETALLIG IN DE BRON OOK: is de bronwaarde `null`, dan is zij NIET GEMETEN
 * en spreekt deze poort zich niet uit — behalve dat de claim dan een gedateerde
 * momentopname MOET zijn, want anders staat er een getal in het dossier dat
 * nergens vandaan komt.
 */
export function keurClaim({ claim, bronwaarde, momentopname, afdruk }) {
  if (afdruk) return { uitslag: UITSLAG.AFDRUK, grond: 'de treffer staat in een codeblok; dat is de afdruk van wat een commando zei en wordt niet bijgewerkt' };
  if (bronwaarde === null || bronwaarde === undefined) {
    return momentopname
      ? { uitslag: UITSLAG.GEDATEERDE_MOMENTOPNAME, grond: 'de bron is in deze run NIET GEMETEN en de claim staat als gedateerde momentopname' }
      : { uitslag: UITSLAG.NIET_GEMETEN, grond: 'de bron is in deze run NIET GEMETEN; draai met --volledig om deze claim te kunnen keuren' };
  }
  if (claim === bronwaarde) {
    return { uitslag: UITSLAG.UIT_DE_BRON, grond: `de bron meet nu ${bronwaarde}` };
  }
  return momentopname
    ? { uitslag: UITSLAG.GEDATEERDE_MOMENTOPNAME, grond: `de bron meet nu ${bronwaarde}; de tekst draagt dit getal uitdrukkelijk als voorbije stand, met een datum` }
    : {
      uitslag: UITSLAG.VEROUDERD,
      grond: `de bron meet nu ${bronwaarde} en het document draagt ${claim} als de huidige stand`,
    };
}

/** De zin waarin een treffer staat; de context waarop een claimvorm mag wegen. */
export function zinRond(tekst, index) {
  const voor = tekst.lastIndexOf('\n', Math.max(0, index - 1));
  const na = tekst.indexOf('\n', index);
  const regel = tekst.slice(voor + 1, na === -1 ? tekst.length : na);
  return regel;
}

/* ============================================================================
   EEN GETAL TUSSEN BACKTICKS IS EEN AANHALING EN GEEN TELLING
   ----------------------------------------------------------------------------
   GEMETEN WAAROM DIT ERBIJ MOEST, en het is de scherpste van de drie
   aanscherpingen die deze poort in haar eerste run nodig had. Zij meldde
   `1 VOLLEDIG_OPERATIONEEL` als een verouderde statustelling op twee plaatsen.
   Beide keren stond die tekst TUSSEN BACKTICKS, en beide keren was het geen
   telling maar de waarde die een GEPLANTE fout zou hebben gemeld — het bewijs
   bij een toets die een dubbele `status:`-sleutel verbiedt. Dat getal bijwerken
   zou het bewijs vernietigen.

   DIT IS EEN SCHERPERE EN GEEN ZWAKKERE REGEL: zij sluit geen enkele echte
   telling uit, want dit dossier zet zijn standen in gewone tekst en in
   tabellen. Een aanhaling is per definitie wat iets ELDERS zei.
   ========================================================================== */
export function inInlineCode(regel, index) {
  /* Het aantal backticks vóór de treffer op deze regel. Oneven = er staat een
     code-span open. Code-fences zijn al eerder afgevangen (blok.code). */
  let n = 0;
  for (let i = 0; i < index && i < regel.length; i += 1) {
    if (regel[i] === '`') n += 1;
  }
  return n % 2 === 1;
}

/** De positie van de treffer binnen zijn eigen regel. */
export function positieInRegel(tekst, index) {
  const voor = tekst.lastIndexOf('\n', Math.max(0, index - 1));
  return index - (voor + 1);
}

/* ============================================================================
   DE METING
   ========================================================================== */
export async function meet({ volledig = false, map = DOSSIERMAP } = {}) {
  const bronnen = {};
  const bronfouten = [];
  for (const post of POSTEN) {
    try {
      bronnen[post.sleutel] = await post.meet({ volledig });
    } catch (e) {
      bronnen[post.sleutel] = null;
      bronfouten.push({ post: post.sleutel, fout: String(e.message || e) });
    }
  }

  const claims = [];
  for (const naam of dossierdocumenten(map)) {
    const tekst = readFileSync(join(map, naam), 'utf8');
    const bs = blokken(tekst);
    const opdracht = isOpdracht(naam);
    const docMoment = documentIsMomentopname(bs);

    for (const post of POSTEN) {
      const bron = bronnen[post.sleutel];
      for (const vorm of post.claimvormen) {
        for (const b of bs) {
          const patroon = new RegExp(vorm.patroon.source, vorm.patroon.flags);
          let m = patroon.exec(b.tekst);
          while (m) {
            const zin = zinRond(b.tekst, m.index);
            const aangehaald = inInlineCode(zin, positieInRegel(b.tekst, m.index));
            const getrokken = aangehaald ? null : vorm.uit(m, zin);
            if (getrokken) {
              const paren = [getrokken, ...(getrokken.tweede ? [getrokken.tweede] : [])];
              const regelnr = b.eerste_regel + b.tekst.slice(0, m.index).split('\n').length - 1;
              const moment = docMoment || isMomentopname(bs, b.index);
              for (const paar of paren) {
                const bronwaarde = bron ? bron[paar.sleutel] : null;
                const uit = opdracht
                  ? { uitslag: UITSLAG.OPDRACHT, grond: 'dit is een opdrachtdocument; zijn getallen zijn de woorden van de opdrachtgever en geen meting' }
                  : keurClaim({
                    claim: paar.waarde, bronwaarde, momentopname: moment, afdruk: b.code,
                  });
                claims.push({
                  document: naam,
                  regel: regelnr,
                  post: post.sleutel,
                  claimvorm: vorm.naam,
                  sleutel: paar.sleutel,
                  claim: paar.waarde,
                  bron_nu: bronwaarde ?? null,
                  bron: post.bron,
                  fragment: m[0].replace(/\s+/g, ' ').trim().slice(0, 100),
                  momentopname: moment,
                  ...uit,
                });
              }
            }
            if (patroon.lastIndex === m.index) patroon.lastIndex += 1;
            m = patroon.exec(b.tekst);
          }
        }
      }
    }
  }

  const perUitslag = {};
  for (const u of Object.values(UITSLAG)) perUitslag[u] = 0;
  for (const c of claims) perUitslag[c.uitslag] += 1;

  const verouderd = claims.filter((c) => ROOD.includes(c.uitslag));

  /* ======================================================================
     EEN POST ZONDER CLAIM IS GEEN PASS, EN DAT MOET ERBIJ STAAN
     ----------------------------------------------------------------------
     Als geen enkele claimvorm van een post iets vindt, dan is die post in
     deze run NIET GEMETEN — en niet groen. Dat kan twee dingen betekenen en
     ze zijn hier niet te onderscheiden: de documenten zeggen niets over die
     post, of de claimvorm is te scherp. Beide horen de lezer te bereiken.

     DIT MAAKT DE POORT NIET ROOD, en dat is een keuze met een reden: er is
     geen eis dat elk document over elke post een getal draagt. Een poort die
     dat eist, dwingt tot het verzinnen van claims.
     ====================================================================== */
  const metClaim = new Set(claims.map((c) => c.post));
  const postenZonderClaim = POSTEN.filter((p) => !metClaim.has(p.sleutel)).map((p) => p.sleutel);
  const bronInStrijd = Object.entries(bronnen)
    .filter(([, v]) => v && v.bron_in_strijd === true)
    .map(([k]) => k);

  return {
    gemeten_op: new Date().toISOString(),
    volledig,
    documenten: dossierdocumenten(map).length,
    opdrachtdocumenten: dossierdocumenten(map).filter(isOpdracht).length,
    posten: POSTEN.map((p) => ({
      sleutel: p.sleutel, post: p.post, bron: p.bron, duur: p.duur, waarden: bronnen[p.sleutel],
    })),
    bronfouten,
    bron_in_strijd: bronInStrijd,
    claims,
    per_uitslag: perUitslag,
    per_post: Object.fromEntries(POSTEN.map((p) => {
      const eigen = claims.filter((c) => c.post === p.sleutel);
      const tel = {};
      for (const c of eigen) tel[c.uitslag] = (tel[c.uitslag] || 0) + 1;
      return [p.sleutel, { claims: eigen.length, per_uitslag: tel }];
    })),
    posten_zonder_claim: postenZonderClaim,
    verouderd,
    stand: (verouderd.length === 0 && bronfouten.length === 0 && bronInStrijd.length === 0) ? 'PASS' : 'FAIL',
  };
}

/* ============================================================================
   DE AFDRUK
   ========================================================================== */
function druk(u) {
  const lijn = '='.repeat(96);
  console.log(lijn);
  console.log('§12 · DE DIRECTIESAMENVATTINGSPOORT — ELK AANTAL TEGEN ZIJN BRON');
  console.log(lijn);
  console.log(`documenten        ${u.documenten}, waarvan ${u.opdrachtdocumenten} opdrachtdocument(en) buiten de meting`);
  console.log(`modus             ${u.volledig ? 'VOLLEDIG — ook de dure bronnen gelezen' : 'GOEDKOOP — de dure bronnen blijven NIET GEMETEN (--volledig leest ze)'}`);
  console.log('');
  console.log('DE ACHT POSTEN VAN §12, EN WAT HUN BRON NU MEET');
  console.log('-'.repeat(96));
  for (const p of u.posten) {
    const w = p.waarden === null
      ? 'BRON NIET LEESBAAR'
      : Object.entries(p.waarden)
        .filter(([k]) => k !== 'bron_in_strijd')
        .map(([k, v]) => `${k}=${v === null ? 'NIET GEMETEN' : v}`).join(' · ');
    console.log(`  ${p.post.padEnd(26)} ${w}`);
    console.log(`  ${''.padEnd(26)} bron: ${p.bron}`);
  }
  console.log('');
  console.log('DE CLAIMS IN HET DOSSIER, PER UITSLAG');
  console.log('-'.repeat(96));
  for (const [k, v] of Object.entries(u.per_uitslag)) {
    if (v > 0) console.log(`  ${String(v).padStart(4)}  ${k}`);
  }
  console.log('');
  console.log('PER POST — en een post zonder claim is NIET GEMETEN en niet groen');
  console.log('-'.repeat(96));
  for (const p of u.posten) {
    const d = u.per_post[p.sleutel];
    const tel = d.claims === 0
      ? 'GEEN CLAIM GEVONDEN — de documenten zeggen niets over deze post, of de claimvorm is te scherp'
      : Object.entries(d.per_uitslag).map(([k, v]) => `${v}× ${k}`).join(' · ');
    console.log(`  ${p.sleutel.padEnd(26)} ${tel}`);
  }
  if (!u.claims.length) {
    console.log('  GEEN. Dat is geen PASS: het betekent dat geen enkele claimvorm iets vond, en dan');
    console.log('  meet deze poort niets. Controleer de claimvormen tegen de documenten.');
  }

  const moment = u.claims.filter((c) => c.uitslag === UITSLAG.GEDATEERDE_MOMENTOPNAME);
  if (moment.length) {
    console.log('');
    console.log('GEDATEERDE MOMENTOPNAMEN — toegestaan, en hier opgesomd zodat niemand ze voor de stand houdt');
    console.log('-'.repeat(96));
    for (const c of moment.slice(0, 40)) {
      console.log(`  ${c.document}:${c.regel}  ${c.sleutel}: document ${c.claim}, bron nu ${c.bron_nu ?? 'NIET GEMETEN'}  — "${c.fragment}"`);
    }
    if (moment.length > 40) console.log(`  ... en ${moment.length - 40} meer`);
  }

  if (u.bron_in_strijd.length) {
    console.log('');
    console.log('DE BRON SPREEKT ZICHZELF TEGEN — dit is ernstiger dan een verouderd document');
    console.log('-'.repeat(96));
    for (const s of u.bron_in_strijd) console.log(`  ${s}: het vastgelegde aantal klopt niet met de eigen lijst`);
  }

  if (u.bronfouten.length) {
    console.log('');
    console.log('BRONNEN DIE NIET GELEZEN KONDEN WORDEN');
    console.log('-'.repeat(96));
    for (const b of u.bronfouten) console.log(`  ${b.post}: ${b.fout}`);
  }

  console.log('');
  console.log(`DE VEROUDERDE AANTALLEN — ${u.verouderd.length}`);
  console.log('-'.repeat(96));
  if (!u.verouderd.length) {
    console.log('  GEEN. Elk aantal dat een claimvorm vond, komt uit zijn bron of staat er als');
    console.log('  gedateerde momentopname. Deze lijst is geteld en niet aangenomen.');
  }
  for (const c of u.verouderd) {
    console.log(`  ${c.document}:${c.regel}`);
    console.log(`      post      ${c.post} · ${c.sleutel}`);
    console.log(`      fragment  "${c.fragment}"`);
    console.log(`      grond     ${c.grond}`);
    console.log(`      bron      ${c.bron}`);
    console.log('      doen      werk het getal bij uit de bron, OF zet het blok als gedateerde');
    console.log('                momentopname neer: een datum plus een woord dat zegt dat het een');
    console.log(`                voorbije stand is (${MARKEERWOORDEN.slice(0, 3).join(', ')}, ...).`);
  }

  console.log('');
  console.log(`STAND = ${u.stand}`);
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(`DE DIRECTIESAMENVATTINGSPOORT — §12

  node docs/strategisch-dossier/directiesamenvatting-poort.mjs [--json] [--volledig]

  --volledig  leest ook de DURE bronnen (de hele toetssuite en de eindcriteria).
              Zonder deze vlag blijven die NIET GEMETEN en wordt een claim
              erover alleen geteld, niet afgekeurd.
  --json      dezelfde uitkomst machineleesbaar.

  Rood wordt deze poort van één ding: een aantal in een dossierdocument dat
  afwijkt van zijn bron ZONDER dat het als gedateerde momentopname is
  neergezet. Een bronvermelding is geen momentopname.`);
    return;
  }
  const u = await meet({ volledig: argv.includes('--volledig') });
  if (argv.includes('--json')) console.log(JSON.stringify(u, null, 2));
  else druk(u);
  if (u.stand !== 'PASS') process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) await main();
