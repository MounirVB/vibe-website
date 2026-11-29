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
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));

/** Waar de rapportages staan. Buiten de repository, zodat ze niet in git komen. */
export const WORTEL = process.env.RAPPORT_OPSLAG
  || join(HIER, '..', '..', '.rapporten');

/** Hoe lang een rapportage opvraagbaar blijft. Zeven dagen, net als de link. */
export const BEWAARTERMIJN_MS = Number(process.env.RAPPORT_BEWAARTERMIJN_MS || 7 * 24 * 3600 * 1000);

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
export function bewaarResultaat(id, { rapport, html, pdf, momentopname }) {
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
    modules: (rapport?.modules || []).map((m) => ({ naam: m.naam, sleutel: m.sleutel, status: m.status, waarom: m.waarom })),
    heeftPdf: Boolean(pdf),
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
