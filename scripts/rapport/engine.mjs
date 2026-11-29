/* ============================================================================
   REPORT ENGINE — SAMENSTELLING
   ----------------------------------------------------------------------------
   Van een aanvraag naar een rapportobject. Drie stappen, in deze volgorde:

     1. FEITEN VERZAMELEN  — de adapters uit bronnen.mjs. Dit is de enige stap
                             die het netwerk raakt.
     2. MOMENTOPNAME       — de feiten gaan als `feiten.json` naar schijf, met
                             een `dataversie` die de inhoud hasht. Een
                             historisch rapport is daaruit byte-identiek te
                             herbouwen (acceptatiecriterium A1.4), en `--uit`
                             doet dat zonder één netwerkaanroep.
     3. MODULES            — modules.mjs draait over de feiten. Geen enkele
                             module haalt zelf data op; dat houdt stap 3 puur
                             en dus reproduceerbaar.

   ONVOLDOENDE_DATA is een geldige einduitkomst. De minimumset is
   locatieprofiel + netbeheerder; valt een van die twee weg, dan is er geen
   rapport. Beter niets dan een rapport dat niets zegt.
   ========================================================================== */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as B from './bronnen.mjs';
import { MODULES, MODULESTATUS } from './modules.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..');

const hash = (x) => createHash('sha256').update(typeof x === 'string' ? x : JSON.stringify(x)).digest('hex');

export const VASTGOEDTYPEN = {
  gebied: { label: 'Gebiedsrapportage', entiteit: 'gebied' },
  bedrijfspand: { label: 'Bedrijfspand', entiteit: 'pand' },
  kantoorpand: { label: 'Kantoorpand', entiteit: 'pand' },
  appartement: { label: 'Individueel appartement', entiteit: 'verblijfsobject' },
  complex: { label: 'Appartementencomplex', entiteit: 'pand' },
};

/** De lokale bewijsbestanden, één keer gelezen en gehasht voor de dataversie. */
export function lokaleBronnen() {
  const paden = {
    gemeenten: 'data/geo/gemeenten.json',
    geoBron: 'data/geo/bron.json',
    netbeheerders: 'data/bewijs/netbeheerders.json',
    projGeo: 'data/bewijs/projecten-geo.json',
    vestigingen: 'data/bewijs/vestigingen.json',
    bedrijfstakken: 'data/bewijs/bedrijfstakken.json',
    projecten: 'scripts/projecten.json',
  };
  const uit = { _hashes: {} };
  for (const [k, p] of Object.entries(paden)) {
    const ruw = readFileSync(join(WORTEL, p), 'utf8');
    uit[k] = JSON.parse(ruw);
    uit._hashes[p] = hash(ruw).slice(0, 12);
  }
  return uit;
}

function gemeenteUit(bronnen, { gemeentecode, gemeente }) {
  const lijst = bronnen.gemeenten.gemeenten || bronnen.gemeenten;
  if (gemeentecode) {
    return lijst.find((g) => g.gemeentecode === String(gemeentecode).padStart(4, '0')) || null;
  }
  if (!gemeente) return null;
  const n = String(gemeente).toLowerCase().trim();
  return lijst.find((g) => g.naam.toLowerCase() === n)
    || lijst.find((g) => g.slug === n)
    || lijst.find((g) => (g.aliassen || []).some((a) => a.toLowerCase() === n))
    || null;
}

/* ---------------------------------------------------------- stap 1: feiten */
export async function verzamelFeiten(aanvraag, bronnen = lokaleBronnen()) {
  const type = VASTGOEDTYPEN[aanvraag.vastgoedtype] ? aanvraag.vastgoedtype : 'bedrijfspand';
  const feiten = { _aanvraag: { ...aanvraag, vastgoedtype: type } };

  /* 1a · adres, tenzij het een gebiedsrapportage is */
  if (type !== 'gebied') {
    feiten.adres = await B.adres(aanvraag);
  }

  /* 1b · gemeente. Uit de adrestreffer als die er is, anders uit de aanvraag. */
  const code = feiten.adres?.status === B.STATUS.GEMETEN
    ? feiten.adres.waarde.gemeentecode
    : null;
  const gem = gemeenteUit(bronnen, { gemeentecode: code || aanvraag.gemeentecode, gemeente: aanvraag.gemeente });
  feiten.gemeente = gem;
  feiten.geoBron = bronnen.geoBron;

  if (!gem) {
    feiten._blokkade = code || aanvraag.gemeente || aanvraag.gemeentecode
      ? 'de gemeente uit de aanvraag staat niet in het gemeenteregister'
      : 'er is geen gemeente vastgesteld en geen gemeente opgegeven';
    return feiten;
  }

  /* 1c · verblijfsobject, pand en dak. De keten is adres → VBO → pand → dak:
     de Locatieserver kent de pand-identificatie niet, `bag:verblijfsobject`
     wel, en die geeft bovendien de oppervlakte en het gebruiksdoel. */
  if (type !== 'gebied') {
    feiten.verblijfsobject = await B.verblijfsobject(
      feiten.adres?.waarde?.vbo_id || aanvraag.vbo_id || null
    );
    const pandId = feiten.verblijfsobject?.waarde?.pand_id || aanvraag.pand_id || null;
    feiten.pand = await B.pand(pandId);
    feiten.dak = await B.dak(pandId);
    const coord = feiten.adres?.waarde?.coordinaat
      || (gem.centroide ? `POINT(${gem.centroide.lon} ${gem.centroide.lat})` : null);
    /* Bij een appartement in een complex vragen wij de opbrengst niet eens op:
       de module weigert hem toch, en een niet-gedane aanroep kan niet lekken.
       Dezelfde regel als in `dakEnOpbrengst()`: bij een onbekend aantal
       verblijfsobjecten weigeren wij voor een appartement óók. */
    const vboInPand = feiten.pand?.waarde?.aantal_verblijfsobjecten ?? null;
    const weigert = type === 'appartement' && (vboInPand === null || vboInPand > 1);
    feiten.opbrengst = weigert
      ? { status: B.STATUS.GEWEIGERD, waarde: null, waarom: 'niet opgevraagd: het dak is niet aan dit verblijfsobject toe te schrijven' }
      : await B.opbrengst({ coordinaat: coord, ...(aanvraag.pv || {}) });
  }

  /* 1d · lokale bronnen */
  feiten.netbeheerder = B.netbeheerder(gem.gemeentecode, bronnen.netbeheerders);
  feiten.projecten = B.projecten(
    gem.gemeentecode, gem.provincie, bronnen.projGeo.per_gemeente,
    bronnen.projecten.projecten || bronnen.projecten,
    bronnen.gemeenten.gemeenten || bronnen.gemeenten
  );
  feiten.congestie = B.capaciteitskaart();

  const v = bronnen.vestigingen.per_gemeente?.[gem.gemeentecode];
  feiten.vestigingen = typeof v === 'number'
    ? { status: B.STATUS.GEMETEN, waarde: { vestigingen: v }, bron: bronnen.vestigingen.bron, bron_url: bronnen.vestigingen.bron_url, opgehaald: bronnen.vestigingen.bron_datum, herkomst: B.HERKOMST.VASTGESTELD_FEIT }
    : { status: B.STATUS.ONBEKEND, waarde: null, waarom: 'geen CBS-waarde voor deze gemeente', bron: bronnen.vestigingen.bron };
  const bt = bronnen.bedrijfstakken.per_gemeente?.[gem.gemeentecode];
  feiten.bedrijfstakken = bt
    ? { status: B.STATUS.GEMETEN, waarde: { ...bt, periode: bronnen.bedrijfstakken.periode }, bron: bronnen.bedrijfstakken.bron, bron_url: bronnen.bedrijfstakken.bron_url, opgehaald: bronnen.bedrijfstakken.bron_datum, herkomst: B.HERKOMST.VASTGESTELD_FEIT }
    : { status: B.STATUS.ONBEKEND, waarde: null, waarom: 'geen CBS-waarde voor deze gemeente' };

  /* 1e · bronnen die wij NIET gebruiken, met de reden. Dit is geen restpost:
     het colofon toont ze, zodat een lezer ziet wat ontbreekt en waarom. */
  feiten._geweigerd = [
    { bron: 'IBIS Bedrijventerreinen', reden: B.RECHTEN.ibis.licentie, veld: 'gebiedskenmerk bedrijventerrein' },
    { bron: 'Capaciteitskaart Netbeheer Nederland', reden: B.RECHTEN.capaciteitskaart.licentie, veld: 'congestiestatus' },
    { bron: 'EP-Online', reden: 'geen API-sleutel aangevraagd; publieke weergave per adres onbevestigd', veld: 'energielabel' },
  ];
  feiten._bronhashes = bronnen._hashes;
  return feiten;
}

/* ------------------------------------------------- stap 2: dataversie + opslag */
export function dataversie(feiten) {
  /* De hash mag NIET over het hele feitenobject: `opgehaald` verandert elke
     dag en dan is geen twee rapporten ooit dezelfde versie. De versie dekt de
     inhoud van de bronnen, niet het moment van ophalen. */
  const kern = {
    lokaal: feiten._bronhashes,
    aanvraag: { ...feiten._aanvraag },
    extern: ['adres', 'pand', 'dak', 'opbrengst'].map((k) => {
      const f = feiten[k];
      return f ? { k, status: f.status, waarde: f.waarde } : { k, status: 'AFWEZIG' };
    }),
  };
  return `dv1-${hash(kern).slice(0, 16)}`;
}

/* ------------------------------------------------------- stap 3: samenstellen */
export function stelSamen(feiten, { uit = [] } = {}) {
  const type = feiten._aanvraag.vastgoedtype;
  const ctx = { vastgoedtype: type, entiteit: VASTGOEDTYPEN[type].entiteit };

  if (feiten._blokkade) {
    return {
      status: 'ONVOLDOENDE_DATA', waarom: feiten._blokkade,
      vastgoedtype: type, modules: [], dataversie: dataversie(feiten),
      generatiedatum: new Date().toISOString().slice(0, 10),
    };
  }

  const modules = [];
  for (const m of MODULES) {
    if (uit.includes(m.sleutel)) {
      modules.push({ naam: m.sleutel, sleutel: m.sleutel, status: MODULESTATUS.GEWEIGERD, blokken: [], bronnen: [], waarom: 'uitgeschakeld in deze aanvraag' });
      continue;
    }
    if ((m.nietBij || []).includes(type)) continue;
    modules.push(m.fn(feiten, ctx));
  }

  /* De minimumset. Een uitgeschakelde of lege minimummodule maakt het rapport
     ONVOLDOENDE_DATA — niet een rapport met een gat erin. */
  const ontbreekt = MODULES
    .filter((m) => m.minimumset)
    .map((m) => modules.find((x) => x.sleutel === m.sleutel))
    .filter((x) => !x || x.status !== MODULESTATUS.GEREED);

  if (ontbreekt.length) {
    return {
      status: 'ONVOLDOENDE_DATA',
      waarom: `de minimumset is niet compleet: ${ontbreekt.map((x) => `${x.sleutel} is ${x.status.toLowerCase()}`).join(' en ')}`,
      vastgoedtype: type, modules, dataversie: dataversie(feiten),
      generatiedatum: new Date().toISOString().slice(0, 10),
    };
  }

  const bronnen = [...new Set(modules.flatMap((m) => m.bronnen))];
  return {
    status: 'GEREED',
    vastgoedtype: type,
    typelabel: VASTGOEDTYPEN[type].label,
    titel: titelVoor(feiten, type),
    ondertitel: ondertitelVoor(feiten, type),
    gemeente: feiten.gemeente,
    adres: feiten.adres?.status === B.STATUS.GEMETEN ? feiten.adres.waarde : null,
    pand_id: feiten.verblijfsobject?.waarde?.pand_id || null,
    matchkwaliteit: feiten.adres?.matchkwaliteit || null,
    modules,
    bronnen,
    geweigerd: feiten._geweigerd || [],
    dataversie: dataversie(feiten),
    generatiedatum: new Date().toISOString().slice(0, 10),
    synthetisch: Boolean(feiten._aanvraag.synthetisch),
  };
}

function titelVoor(feiten, type) {
  if (type === 'gebied') return `Energie-inzicht ${feiten.gemeente.naam}`;
  const a = feiten.adres?.waarde;
  if (!a) return `Energie-inzicht ${feiten.gemeente.naam}`;
  const straat = [a.straat, a.huisnummer].filter((x) => x !== null && x !== undefined).join(' ');
  return straat || a.weergavenaam;
}

function ondertitelVoor(feiten, type) {
  const g = feiten.gemeente;
  const L = VASTGOEDTYPEN[type].label;
  if (type === 'gebied') return `Gebiedsrapportage · gemeente ${g.naam}, provincie ${g.provincie}`;
  const a = feiten.adres?.waarde;
  return `${L} · ${a?.postcode ? `${a.postcode} ` : ''}${a?.woonplaats || g.naam}`;
}

/* --------------------------------------------------------------- de volle gang */
export async function maakRapport(aanvraag, opties = {}) {
  const bronnen = lokaleBronnen();
  const feiten = await verzamelFeiten(aanvraag, bronnen);
  const rapport = stelSamen(feiten, opties);
  return {
    rapport, feiten,
    /* De momentopname wordt pas weggeschreven NADAT de hoogtes gemeten zijn;
       de aanroeper doet dat met `bewaarMomentopname()`. */
    bewaarMomentopname(gemeten) {
      if (!opties.momentopnameMap) return null;
      mkdirSync(opties.momentopnameMap, { recursive: true });
      const pad = join(opties.momentopnameMap, `${rapport.dataversie}.json`);
      writeFileSync(pad, JSON.stringify({ feiten, aanvraag, gemeten: gemeten || null }, null, 2));
      return pad;
    },
  };
}

/**
 * A1.4 — een historisch rapport herbouwen uit zijn momentopname, zonder netwerk.
 *
 * De momentopname draagt ook de door de browser GEMETEN sectiehoogtes. Zonder
 * die zou de herbouw terugvallen op de schatting, en dan hangt het van de
 * toevallige overeenkomst tussen schatting en meting af of het document
 * byte-identiek wordt. Reproduceerbaarheid mag niet van toeval afhangen.
 */
export function uitMomentopname(pad, opties = {}) {
  const { feiten, gemeten } = JSON.parse(readFileSync(pad, 'utf8'));
  return { rapport: stelSamen(feiten, opties), gemeten: gemeten || null };
}

export { existsSync };
