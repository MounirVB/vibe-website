/* ============================================================================
   RAPPORTOPSLAG — het enige bestand dat weet waar een rapportage staat
   ----------------------------------------------------------------------------
   Eén laag tussen de API en de schijf. Dat lijkt overbodig in een lokale
   opstelling, maar het is precies wat later de overstap naar objectopslag
   mogelijk maakt zonder dat de routes veranderen (§49).

   DRIE DINGEN DIE HIER MET OPZET ZO ZIJN:

   1. Het rapport-id is 128 bits uit `randomBytes` en NOOIT de dataversie.
      Een dataversie is een hash van de INHOUD: twee aanvragen voor hetzelfde
      pand leveren dezelfde dataversie, en dan zou de een het rapport van de
      ander kunnen opvragen.

   2. Het pad op schijf is afgeleid van het id, maar de PDF is nooit via een
      voorspelbaar pad te benaderen: de route eist een handtekening (zie
      `uitgifte.js`). Het pad is een implementatiedetail, geen toegangssleutel.

   3. Elke rapportage draagt een `vervalt`-tijdstip. Dat is geen opruimgemak
      maar het begin van het bewaarbeleid: een rapportage bevat het adres van
      een pand, en bij een woonadres is dat een persoonsgegeven.
   ========================================================================== */
import { randomBytes } from 'node:crypto';
import {
  mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, readdirSync, statSync,
} from 'node:fs';
import { join, dirname } from 'node:path';
import { grensUitOmgeving } from './omgeving.js';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));

/* ============================================================================
   WAAR DE RAPPORTAGES STAAN
   ----------------------------------------------------------------------------
   Hier stond een regel die beweerde dat deze map buiten de repository lag en
   daarom niet in git kon komen. Dat was ONWAAR — de letterlijke tekst staat
   bewust niet meer in dit bestand, zodat een toets die op die bewering zoekt
   niet op een citaat valt. `join(HIER, '..', '..')` is vanuit `api/rapport/`
   precies de repowortel, dus de standaard was `<repo>/.rapporten` — en een
   onafhankelijke privacyreview mat op 3 december 2026 dat
   `git check-ignore .rapporten` met exitcode 1 antwoordde: niet genegeerd.

   WAT DAT BETEKENT. Een server die zonder `RAPPORT_OPSLAG` draait, schrijft
   daar PDF's, HTML en JSON weg met het adres van een pand erin. Bij een
   woonadres is dat een persoonsgegeven. Eén `git add -A` zet het dan in de
   geschiedenis, en daar geldt geen bewaartermijn: een verwijderde map is in
   git nog steeds te lezen. Dat is in commit 23def60 al één keer gebeurd, via
   een ander pad — 243 bestanden, waaronder 48 reisrapporten en een
   beheersleutel.

   HET PAD BLIJFT STAAN, de belofte wordt waargemaakt met `.gitignore`. Het
   verplaatsen van de standaard zou elke lokale draai en elk harnas raken dat
   `<repo>/.rapporten` aanneemt, en dat is een zwaardere ingreep dan de
   bevinding vraagt. Wat moest kloppen, is dat het niet in git kan belanden.

   DRIE LAGEN, en de derde is de enige die iets meet:
     1 · `RAPPORT_OPSLAG` zetten — wat elk harnas doet
     2 · `.gitignore` draagt `.rapporten/`
     3 · `scripts/test/opslagpad.test.mjs` toetst laag 2 met `git check-ignore`

   Laag 2 zonder laag 3 is een belofte in een bestand dat niemand naleest; dat
   is precies hoe de onware regel hier twee rondes heeft overleefd.
   ========================================================================== */
export const WORTEL = process.env.RAPPORT_OPSLAG
  || join(HIER, '..', '..', '.rapporten');

/* Hoe lang een rapportage opvraagbaar blijft. Zeven dagen, net als de link.

   `Number(process.env.X || standaard)` stond hier en vangt alleen een lege of
   ontbrekende waarde. Gemeten: `RAPPORT_BEWAARTERMIJN_MS=abc` gaf `NaN`, en
   een `NaN` in `new Date(nu + NaN)` gooit een RangeError — elke POST gaf 500.
   Zie de toelichting in `omgeving.js`. Het plafond is een jaar: een
   bewaartermijn die er effectief niet is, maakt het bewaarbeleid leeg. */
export const BEWAARTERMIJN_MS = grensUitOmgeving(
  'RAPPORT_BEWAARTERMIJN_MS', 7 * 24 * 3600 * 1000, { max: 365 * 24 * 3600 * 1000 },
);

export const STATUS = {
  IN_BEHANDELING: 'IN_BEHANDELING',
  GEREED: 'GEREED',
  ONVOLDOENDE_DATA: 'ONVOLDOENDE_DATA',
  MISLUKT: 'MISLUKT',
};

/** 128 bits toeval, url-veilig. Niet de dataversie — zie de kop. */
export function nieuwId() {
  return randomBytes(16).toString('base64url');
}

/* Een id uit een verzoek mag nooit rechtstreeks een pad worden. */
const VEILIG_ID = /^[A-Za-z0-9_-]{16,64}$/;
export function geldigId(id) {
  return typeof id === 'string' && VEILIG_ID.test(id);
}

function mapVoor(id) {
  if (!geldigId(id)) throw new Error('ongeldig rapport-id');
  return join(WORTEL, id);
}

/** Maakt een nieuwe rapportage aan met status IN_BEHANDELING. */
export function maakAan(id, aanvraag, { nu = Date.now() } = {}) {
  const map = mapVoor(id);
  mkdirSync(map, { recursive: true });
  const meta = {
    rapport_id: id,
    status: STATUS.IN_BEHANDELING,
    aangemaakt: new Date(nu).toISOString(),
    vervalt: new Date(nu + BEWAARTERMIJN_MS).toISOString(),
    aanvraag: schoonAanvraag(aanvraag),
    modules: [],
    dataversie: null,
    generatiedatum: null,
  };
  writeFileSync(join(map, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`);
  return meta;
}

/**
 * De aanvraag zoals hij bewaard wordt. Hier wordt de eerste privacygrens
 * getrokken: contactgegevens gaan naar het CRM, niet naar de rapportopslag.
 * Wat hier staat is wat nodig is om het rapport te kunnen herbouwen.
 */
export function schoonAanvraag(a = {}) {
  const toegestaan = [
    'vastgoedtype', 'rol', 'straat', 'huisnummer', 'toevoeging', 'postcode',
    'plaats', 'gemeente', 'vbo_id', 'pand_id', 'synthetisch', 'doelstelling',
    /* De kwalificatie en de herkomst zijn GEEN contactgegevens: het zijn
       uitspraken over het pand en over waar de bezoeker vandaan kwam. Zij
       mogen bewaard blijven, want zonder hen is een herkansing een andere
       rapportage dan het origineel. `herkomst_url` is een pad op de eigen
       site en bevat per definitie geen persoonsgegeven. */
    'kwalificatie', 'intentie', 'herkomst_url', 'campagne',
  ];
  const uit = {};
  for (const k of toegestaan) if (a[k] !== undefined && a[k] !== null && a[k] !== '') uit[k] = a[k];
  return uit;
}

export function lees(id) {
  const pad = join(mapVoor(id), 'meta.json');
  if (!existsSync(pad)) return null;
  try { return JSON.parse(readFileSync(pad, 'utf8')); } catch { return null; }
}

export function werkBij(id, velden) {
  const huidig = lees(id);
  if (!huidig) return null;
  const nieuw = { ...huidig, ...velden, bijgewerkt: new Date().toISOString() };
  writeFileSync(join(mapVoor(id), 'meta.json'), `${JSON.stringify(nieuw, null, 2)}\n`);
  return nieuw;
}

/** Legt de voltooide artefacten vast en zet de status op GEREED. */
export function bewaarResultaat(id, { rapport, html, pdf, momentopname, duurMs = null }) {
  const map = mapVoor(id);
  mkdirSync(map, { recursive: true });
  if (html) writeFileSync(join(map, 'rapport.html'), html);
  if (pdf) writeFileSync(join(map, 'rapport.pdf'), pdf);
  if (momentopname) writeFileSync(join(map, 'momentopname.json'), `${JSON.stringify(momentopname, null, 2)}\n`);
  if (rapport) writeFileSync(join(map, 'rapport.json'), `${JSON.stringify(rapport, null, 2)}\n`);
  return werkBij(id, {
    status: rapport?.status === 'ONVOLDOENDE_DATA' ? STATUS.ONVOLDOENDE_DATA : STATUS.GEREED,
    dataversie: rapport?.dataversie || null,
    generatiedatum: rapport?.generatiedatum || null,
    titel: rapport?.titel || null,
    /* DE REDEN VAN EEN WEIGERING HOORT BEWAARD TE BLIJVEN. Zonder deze regel
       stond er in het beheerscherm een rij ONVOLDOENDE_DATA zonder uitleg, en
       dan moet een beheerder de serveruitvoer in om te zien of het aan het
       adres lag of aan een bron die eruit lag. */
    waarom: rapport?.status === 'ONVOLDOENDE_DATA' ? (rapport.waarom || null) : null,
    modules: (rapport?.modules || []).map((m) => ({ naam: m.naam, sleutel: m.sleutel, status: m.status, waarom: m.waarom })),
    /* ====================================================================
       DE CONGESTIESTAND, TOT TWEE BOOLEANS TERUGGEBRACHT
       --------------------------------------------------------------------
       WAAROM DIT HIER STAAT. Het beheerscherm kan zonder dit veld niets over
       netcongestie zeggen: de regel hierboven houdt per module alleen naam,
       sleutel, status en reden over, en het machineleesbare `congestie`-veld
       van de netbeheerdermodule valt daarmee weg. Het volledige rapport staat
       er wel (`rapport.json`), maar dat voor elke rij openen is geen
       overzicht.

       WAT ER NIET IN GAAT, en dat is de hele reden dat dit veld zo klein is:
       geen kleur, geen MW, geen wachtrij, geen gebiedsnaam. Alleen de VORM en
       de twee booleans per richting. Zodra er een getal of een gebiedsnaam
       aan één rapport_id hangt, wordt een gebiedsstatus een uitspraak over een
       aansluiting — §11 — en dit veld wordt geaggregeerd over tientallen
       rapportages weergegeven.

       §13 BLIJFT GELDEN: afname en teruglevering staan apart. Eén samengevat
       'congestie: ja' zou in het dashboard de twee commercieel verschillende
       gesprekken op één hoop gooien.

       `null` IS NIET GEMETEN en niet 'geen beperking'. */
    congestie: (() => {
      const nb = (rapport?.modules || []).find((m) => m.sleutel === 'netbeheerder');
      const c = nb?.congestie;
      if (!c) return null;
      return {
        vorm: c.vorm || null,
        beperkt_afname: c.beperkt_afname ?? null,
        beperkt_teruglevering: c.beperkt_teruglevering ?? null,
      };
    })(),
    heeftPdf: Boolean(pdf),
    /* TWEE GETALLEN VOOR HET BEHEERSCHERM. Zonder deze twee kan een beheerder
       niet zien of de keten trager wordt of dat documenten uit hun maat
       lopen, en dan merkt hij het pas als een klant belt. */
    pdf_bytes: pdf ? pdf.length : null,
    duur_ms: typeof duurMs === 'number' ? Math.round(duurMs) : null,
  });
}

export function markeerMislukt(id, waarom) {
  return werkBij(id, { status: STATUS.MISLUKT, waarom: String(waarom || 'onbekende fout') });
}

/** De bytes van de PDF, of null. */
export function leesPdf(id) {
  const pad = join(mapVoor(id), 'rapport.pdf');
  if (!existsSync(pad)) return null;
  return readFileSync(pad);
}

export function leesHtml(id) {
  const pad = join(mapVoor(id), 'rapport.html');
  if (!existsSync(pad)) return null;
  return readFileSync(pad, 'utf8');
}

/**
 * Het VOLLEDIGE rapport, zoals `bewaarResultaat()` het heeft weggeschreven.
 *
 * WAAROM DIT BESTAAT, en het is een gemeten gat. `lees()` geeft de meta, en
 * die houdt per module alleen naam, sleutel, status en reden over. Dat is
 * precies genoeg voor het beheerscherm en te weinig voor de niveaulaag: de
 * businesscase van niveau 3 heeft het DAKOPPERVLAK uit de dakmodule nodig, en
 * dat getal staat niet in de meta. Zonder deze lezer kwam `dimensioneerPv()`
 * op een opgeslagen rapportage altijd uit op 'geen bovengrens voor
 * zonnestroom', ook als het dak gewoon was gemeten.
 *
 * NIET VOOR HET BEHEERSCHERM. Deze lezer geeft het hele rapport terug; het
 * beheerscherm hoort met de meta te werken, juist omdat die minder draagt.
 */
export function leesRapport(id) {
  const pad = join(mapVoor(id), 'rapport.json');
  if (!existsSync(pad)) return null;
  try { return JSON.parse(readFileSync(pad, 'utf8')); } catch { return null; }
}

export function isVerlopen(meta, { nu = Date.now() } = {}) {
  if (!meta?.vervalt) return false;
  return new Date(meta.vervalt).getTime() < nu;
}

/**
 * Verwijdert één rapportage. Alleen een eigen map onder de opslagwortel, met
 * een id dat de vorm heeft doorstaan — nooit een pad uit een verzoek.
 */
export function verwijder(id) {
  const map = mapVoor(id);
  if (!existsSync(map)) return false;
  rmSync(map, { recursive: true, force: true });
  return true;
}

/**
 * Ruimt verlopen rapportages op. Dit is het uitvoerende deel van het
 * bewaarbeleid; de termijn zelf is een directiebesluit en staat in één
 * omgevingsvariabele.
 */
export function ruimVerlopenOp({ nu = Date.now() } = {}) {
  if (!existsSync(WORTEL)) return { bekeken: 0, verwijderd: 0 };
  let bekeken = 0;
  let verwijderd = 0;
  for (const naam of readdirSync(WORTEL)) {
    const map = join(WORTEL, naam);
    if (!statSync(map).isDirectory()) continue;
    bekeken += 1;
    const meta = geldigId(naam) ? lees(naam) : null;
    /* Een map zonder leesbare meta is geen rapportage van deze engine. Die
       laten wij staan: iets stilzwijgend verwijderen wat wij niet herkennen,
       is gevaarlijker dan hem laten liggen. */
    if (!meta) continue;
    if (isVerlopen(meta, { nu })) { verwijder(naam); verwijderd += 1; }
  }
  return { bekeken, verwijderd };
}

/** Alles van één aanvrager verwijderen — een verwijderingsverzoek (AVG art. 17). */
export function verwijderVoorSleutel(zoeksleutel) {
  if (!existsSync(WORTEL)) return { verwijderd: 0 };
  let verwijderd = 0;
  for (const naam of readdirSync(WORTEL)) {
    if (!geldigId(naam)) continue;
    const meta = lees(naam);
    if (meta?.sleutel && meta.sleutel === zoeksleutel) { verwijder(naam); verwijderd += 1; }
  }
  return { verwijderd };
}

/** Het publieke statusobject — wat de API aan een aanvrager mag teruggeven. */
/**
 * Alle rapportages, nieuwste eerst — voor het beheerscherm.
 *
 * GEEN CONTACTGEGEVENS. Die staan er ook niet: `schoonAanvraag()` haalt ze er
 * bij het aanmaken al uit, en de postbus zit in de mailadapter. Een
 * beheerscherm dat per ongeluk een e-mailadres toont, is een beheerscherm dat
 * je niet kunt delen; dit scherm kan dat wel, omdat het die gegevens
 * eenvoudigweg niet heeft.
 *
 * Een map met een onleesbare of ontbrekende meta.json wordt OVERGESLAGEN en
 * niet als lege regel opgevoerd: een lijst met gaten erin leest als verlies.
 * Het aantal overgeslagen mappen komt wel mee, zodat het niet stil blijft.
 */
export function lijst({ limiet = 200, nu = Date.now() } = {}) {
  let mappen;
  try {
    mappen = readdirSync(WORTEL, { withFileTypes: true })
      .filter((d) => d.isDirectory() && geldigId(d.name))
      .map((d) => d.name);
  } catch {
    return { rapportages: [], overgeslagen: 0, totaal: 0 };
  }

  const rijen = [];
  let overgeslagen = 0;
  for (const id of mappen) {
    const meta = lees(id);
    if (!meta || !meta.rapport_id) { overgeslagen += 1; continue; }
    rijen.push({
      rapport_id: meta.rapport_id,
      status: meta.status,
      aangemaakt: meta.aangemaakt || null,
      bijgewerkt: meta.bijgewerkt || null,
      vervalt: meta.vervalt || null,
      verlopen: isVerlopen(meta, { nu }),
      titel: meta.titel || null,
      dataversie: meta.dataversie || null,
      vastgoedtype: meta.aanvraag?.vastgoedtype || null,
      rol: meta.aanvraag?.rol || null,
      gemeente: meta.aanvraag?.gemeente || meta.aanvraag?.plaats || null,
      synthetisch: Boolean(meta.aanvraag?.synthetisch),
      waarom: meta.waarom || null,
      poortbevindingen: meta.poortbevindingen || [],
      modules: meta.modules || [],
      heeft_pdf: Boolean(meta.pdf_bytes),
      pdf_bytes: meta.pdf_bytes || null,
      duur_ms: meta.duur_ms ?? null,
      congestie: meta.congestie || null,
    });
  }

  rijen.sort((a, b) => String(b.aangemaakt || '').localeCompare(String(a.aangemaakt || '')));
  return { rapportages: rijen.slice(0, limiet), overgeslagen, totaal: rijen.length };
}

export function publiekeStatus(meta) {
  if (!meta) return null;
  return {
    rapport_id: meta.rapport_id,
    status: meta.status,
    modules: meta.modules || [],
    dataversie: meta.dataversie,
    generatiedatum: meta.generatiedatum,
    titel: meta.titel || null,
    vervalt: meta.vervalt,
    ...(meta.status === STATUS.ONVOLDOENDE_DATA && meta.waarom ? { waarom: meta.waarom } : {}),
    ...(meta.status === STATUS.MISLUKT ? { waarom: 'de rapportage kon niet worden opgemaakt' } : {}),
  };
}
