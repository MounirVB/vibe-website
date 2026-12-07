/* ============================================================================
   GEBIEDSPROFIELEN · DUBBELTELLING — DE MAKKELIJKSTE FOUT HIER
   ----------------------------------------------------------------------------
   AREA-25 zegt het met zoveel woorden: voorkom dubbeltelling van gebouwen,
   dakvlakken en verblijfsobjecten. Deze laag is daarvoor, en zij doet drie
   dingen die los van elkaar fout kunnen gaan:

     1. ÉÉN OBJECT, ÉÉN KEER. Een pand dat in twee tegels staat, een
        BuildingPart dat als gebouw meetelt, een verblijfsobject dat bij twee
        panden hoort.
     2. ÉÉN SOORT PER SOM. Panden en verblijfsobjecten zijn niet optelbaar, en
        een dakvlak is geen pand.
     3. ÉÉN GEBIED, ÉÉN KEER. Een som over een lijst gebieden mag alleen
        wanneer die gebieden elkaar niet bevatten en niet overlappen.

   ────────────────────── WAT HIER IS GEMETEN, 30 NOVEMBER 2026 ──────────────

   A · DE BUILDINGPART IS GEEN GEBOUW.
       De 3DBAG-API gaf voor één pand twee CityObjects:
           NL.IMBAG.Pand.0202100000204562      type Building
           NL.IMBAG.Pand.0202100000204562-0    type BuildingPart
       En de paginering rekent in CityObjects: `limit=2` gaf ÉÉN pand terug en
       de next-link stond op `offset=3`. Wie CityObjects telt, telt dit pand
       twee keer; wie de pagina's op `limit` vertrouwt, mist panden. In de
       bulktegels is het hetzelfde: tegel 8-760-72 draagt 882 CityObjects en
       441 Buildings, tegel 8-760-64 draagt 294 en 147.

   B · PANDEN EN VERBLIJFSOBJECTEN LOPEN NIET GELIJK OP.
       Proefvierkant 500 × 500 m in Arnhem: 869 panden en 836
       verblijfsobjecten. Er zijn dus panden ZONDER verblijfsobject. En
       `bag:verblijfsobject` met woonplaats 'Arnhem' geeft 93.812
       verblijfsobjecten tegen 93.276 panden in de gemeente Arnhem — twee
       getallen die op elkaar lijken en over een andere objectsoort in een
       ander gebied gaan.

   C · ÉÉN PAND HEEFT MEER DAKVLAKKEN.
       Het gemeten pand draagt `b3_n_vlakken: 2`. Een telling van dakvlakken
       is dus nooit een telling van panden, en een dakoppervlak per dakvlak mag
       niet door het aantal panden worden gedeeld.

   D · EEN NETGEBIED IS GEEN GEBIED.
       `data/bewijs/netbeheerders.json` kent 342 gemeenten: 311 EENDUIDIG,
       21 OVERWEGEND en 10 VERDEELD. Gemeente 1696 staat op 53,5 % Liander en
       46,5 % Stedin. Een "netgebied Liander" is dus een verzameling
       gemeenten waarvan 31 niet heel bij één netbeheerder horen. Wie ze
       voluit meetelt, telt die panden bij twee netbeheerders.

   DEZE LAAG LEEST GEEN GEOMETRIE. De gebiedsvergelijking leent
   `controleerOverlap()` en `relatie()` uit `../gebieden/entiteiten.mjs`, en
   die zeggen zelf dat zij naar codes en ouders kijken en niet naar vlakken.
   ONBEKEND is daar een eigen antwoord, en hier wordt het NIET als 'geen
   overlap' gelezen — dat is precies de dubbeltelling die deze laag moet
   tegenhouden.
   ========================================================================== */
import { controleerOverlap, RELATIE, relatie } from '../gebieden/entiteiten.mjs';
import { OBJECTSOORT, NOEMERWOORD } from './bronmeting.mjs';

/** De vorm van een BAG-pandsleutel in de 3DBAG: NL.IMBAG.Pand.<16 cijfers>. */
const IMBAG_PAND = /^NL\.IMBAG\.Pand\.(\d{16})$/;
/** Dezelfde sleutel met een deel-achtervoegsel: …-0, …-1. */
const IMBAG_DEEL = /^NL\.IMBAG\.Pand\.(\d{16})-(\d+)$/;

/**
 * Van een 3DBAG-CityObject-sleutel naar de BAG-pandidentificatie.
 *
 * @returns {{ok:true, identificatie:string, is_deel:boolean}|{ok:false, waarom:string}}
 */
export function pandSleutel(ruw) {
  const s = String(ruw ?? '').trim();
  if (!s) return { ok: false, waarom: 'een lege sleutel is geen pandidentificatie' };
  const heel = s.match(IMBAG_PAND);
  if (heel) return { ok: true, identificatie: heel[1], is_deel: false };
  const deel = s.match(IMBAG_DEEL);
  if (deel) return { ok: true, identificatie: deel[1], is_deel: true };
  if (/^\d{16}$/.test(s)) return { ok: true, identificatie: s, is_deel: false };
  return {
    ok: false,
    waarom:
      `'${s}' is geen pandidentificatie. Gemeten vormen: 'NL.IMBAG.Pand.0202100000204562' en ` +
      "diezelfde sleutel met '-0' erachter voor een BuildingPart, plus de kale zestien cijfers " +
      'uit de BAG-WFS.',
  };
}

/**
 * Telt panden uit een verzameling 3DBAG-CityObjects.
 *
 * ALLEEN `type: 'Building'` TELT. De BuildingParts worden geteld maar niet
 * opgeteld, zodat een lezer ziet hoeveel er zijn overgeslagen — stil
 * overslaan zou dezelfde uitkomst geven als een leeg antwoord.
 */
export function telPandenUitCityObjects(cityObjects) {
  const panden = new Set();
  const delen = new Set();
  let onbruikbaar = 0;
  for (const [sleutel, obj] of Object.entries(cityObjects || {})) {
    const s = pandSleutel(sleutel);
    if (!s.ok) { onbruikbaar += 1; continue; }
    const soort = obj?.type || null;
    if (soort === 'Building') panden.add(s.identificatie);
    else if (soort === 'BuildingPart') delen.add(sleutel);
    else onbruikbaar += 1;
  }
  return {
    panden: panden.size,
    identificaties: panden,
    delen: delen.size,
    onbruikbaar,
    methode:
      "alleen CityObjects met type 'Building' zijn geteld; BuildingParts dragen dezelfde " +
      'pandidentificatie met een achtervoegsel en zijn apart gehouden',
  };
}

/**
 * Voegt objecten uit meer bronnen samen en telt wat dubbel stond.
 *
 * Dit is de tegelontdubbeling. Tegels zijn een quadtree en niet op een
 * gemeentegrens gesneden; of een pand op een tegelrand in twee tegels staat,
 * is in deze ronde NIET gemeten. Daarom wordt er altijd op identificatie
 * ontdubbeld en wordt het aantal dubbelen GERAPPORTEERD in plaats van
 * weggewerkt: nul dubbelen is een meetuitkomst, geen aanname.
 */
export function voegObjectenSamen(groepen) {
  const gezien = new Map();
  const dubbel = [];
  let aangeboden = 0;
  for (const groep of groepen || []) {
    const herkomst = groep?.herkomst || 'onbekend';
    for (const id of groep?.identificaties || []) {
      aangeboden += 1;
      if (gezien.has(id)) {
        dubbel.push({ identificatie: id, eerst: gezien.get(id), opnieuw: herkomst });
        continue;
      }
      gezien.set(id, herkomst);
    }
  }
  return {
    aangeboden,
    uniek: gezien.size,
    dubbel: dubbel.length,
    voorbeelden: dubbel.slice(0, 5),
    methode: 'ontdubbeld op de BAG-pandidentificatie; elke tweede treffer is geteld en niet opgeteld',
  };
}

/* ======================================================= SOMMEN PER SOORT */
/**
 * Mogen deze twee tellingen bij elkaar?
 *
 * Nee, tenzij ze dezelfde objectsoort dragen. Deze functie bestaat om de
 * uitkomst van die vraag op één plek te hebben: in de profielbouw, in de
 * samenvoeging van gebieden en in de zonladder wordt zij alle drie keer
 * gesteld, en drie eigen if-regels zouden drie keer anders eindigen.
 */
export function optelbaar(a, b) {
  if (!a || !b) return { ok: false, waarom: 'een ontbrekende telling is niet optelbaar' };
  if (a.soort !== b.soort) {
    return {
      ok: false,
      waarom:
        `${NOEMERWOORD[a.soort] || a.soort} en ${NOEMERWOORD[b.soort] || b.soort} zijn niet bij ` +
        'elkaar op te tellen. Gemeten: 869 panden en 836 verblijfsobjecten in hetzelfde vierkant ' +
        'van 500 × 500 m, dus de twee lopen niet gelijk op en de som zou niets betekenen.',
    };
  }
  return { ok: true, soort: a.soort };
}

/* ================================================== GEBIEDEN SAMENVOEGEN */
/**
 * Mag er over deze lijst gebieden worden opgeteld?
 *
 * Drie weigeringsgronden, en de derde is nieuw voor deze laag:
 *
 *   1. `controleerOverlap()` uit de gebiedenlaag vindt een gebied dat in een
 *      ander gebied uit dezelfde lijst ligt, of dezelfde entiteit twee keer;
 *   2. diezelfde functie kan een paar niet beoordelen (ONBEKEND). Dat is hier
 *      een weigering en geen 'geen overlap';
 *   3. een lid is NIET HEEL van deze verzameling — het netgebiedgeval. De
 *      aanroeper geeft dat mee met `aandeel`; alles onder 100 % betekent dat
 *      het gebied ook ergens anders in thuishoort.
 *
 * @param {object[]} gebieden   entiteiten uit ../gebieden/entiteiten.mjs
 * @param {object} [opties]
 * @param {function} [opties.aandeelVan]  (gebied) → 0..100, standaard 100
 */
export function mogenSamen(gebieden, { aandeelVan = null } = {}) {
  const lijst = (gebieden || []).filter(Boolean);
  if (lijst.length === 0) {
    return { ok: false, waarom: 'een lege lijst gebieden levert geen som op' };
  }
  const overlap = controleerOverlap(lijst);
  const gedeeld = [];
  if (aandeelVan) {
    for (const g of lijst) {
      const ruw = aandeelVan(g);
      /* `Number(null)` is 0 en 0 is eindig. Zonder deze eerste toets wordt een
         ONBEKEND aandeel dus stil een aandeel van nul procent, en dan staat er
         in de reden '0 %' waar 'onbekend' hoort te staan. Een toets vond dit. */
      const a = ruw === null || ruw === undefined || ruw === '' ? NaN : Number(ruw);
      if (!Number.isFinite(a)) {
        gedeeld.push({ sleutel: g.sleutel, aandeel: null, waarom: 'het aandeel is niet vast te stellen' });
        continue;
      }
      if (a < 100) gedeeld.push({ sleutel: g.sleutel, aandeel: a });
    }
  }
  const ok = overlap.ok && gedeeld.length === 0;
  return {
    ok,
    overlap,
    gedeeld,
    waarom: ok
      ? null
      : [
        overlap.ok ? null : overlap.waarom,
        gedeeld.length
          ? `${gedeeld.length} gebied(en) horen niet heel bij deze verzameling ` +
            `(${gedeeld.map((x) => `${x.sleutel}: ${x.aandeel === null ? 'onbekend' : `${x.aandeel} %`}`).join('; ')}). ` +
            'Een gebied dat voor de helft bij een ander netgebied hoort, telt in beide sommen mee ' +
            'zodra je het voluit meeneemt'
          : null,
      ].filter(Boolean).join('; en '),
    voorbehoud: overlap.voorbehoud,
  };
}

/**
 * Ligt dit gebied in dat gebied, en is dat GEMETEN of alleen niet weerlegd?
 *
 * `relatie()` uit de gebiedenlaag geeft vier antwoorden en deze functie geeft
 * ze onveranderd door. Zij bestaat alleen om de ONBEKEND-val te benoemen op de
 * plek waar een profiel hem tegenkomt: een wijkprofiel dat in een
 * gemeenteprofiel wordt opgenomen terwijl de relatie onbekend is, telt
 * misschien panden dubbel en misschien niet, en dat is geen basis voor een som.
 */
export function ligtInMetReden(klein, groot) {
  const r = relatie(klein, groot);
  if (r === RELATIE.LIGT_IN) return { ok: true, relatie: r };
  if (r === RELATIE.ZELFDE) {
    return { ok: false, relatie: r, waarom: 'dit is hetzelfde gebied; optellen zou het dubbel tellen' };
  }
  if (r === RELATIE.ONBEKEND) {
    return {
      ok: false,
      relatie: r,
      waarom:
        'de gebiedenlaag kan deze twee zonder geometrie niet vergelijken. Onbekend is hier geen ' +
        "'geen overlap': wie het zo leest, telt mogelijk dubbel.",
    };
  }
  return { ok: false, relatie: r, waarom: 'deze twee gebieden liggen niet in elkaar' };
}

/**
 * Is een verdeling sluitend tegen haar noemer?
 *
 * Twee uitkomsten die niet door elkaar mogen lopen:
 *
 *   SLUIT        de posten plus de restpost komen uit op de noemer. Dan mogen
 *                de rijen als delen van één geheel worden gelezen.
 *   OVERLAPT     de posten tellen op tot MEER dan de noemer. Bij gebruiksdoel
 *                is dat echt en niet fout — gemeten: één pand kan twee tot
 *                vier gebruiksdoelen in één veld dragen. De uitkomst mag dan
 *                bestaan, maar de rijen mogen niet worden opgeteld.
 *   MIST         de posten tellen op tot MINDER en er is geen restpost. Dan
 *                ontbreken er objecten en is de verdeling geen verdeling.
 */
export function beoordeelVerdeling(posten, noemer, { mag_overlappen = false } = {}) {
  const geldig = (posten || []).filter((p) => p && Number.isFinite(p.aantal));
  if (!geldig.length) return { ok: false, soort: 'LEEG', waarom: 'er zijn geen posten met een aantal' };
  if (!Number.isFinite(noemer) || noemer <= 0) {
    return { ok: false, soort: 'GEEN_NOEMER', waarom: 'zonder noemer is een verdeling geen verdeling' };
  }
  const som = geldig.reduce((s, p) => s + p.aantal, 0);
  if (som === noemer) return { ok: true, soort: 'SLUIT', som, noemer };
  if (som > noemer) {
    if (mag_overlappen) {
      return {
        ok: true, soort: 'OVERLAPT', som, noemer,
        let_op:
          `de posten tellen op tot ${som} bij een noemer van ${noemer}. Dat kan bij dit veld: één ` +
          'object kan in meer dan één post vallen. Lees de rijen dus los van elkaar en tel ze niet op.',
      };
    }
    return {
      ok: false, soort: 'DUBBEL', som, noemer,
      waarom:
        `de posten tellen op tot ${som} terwijl er ${noemer} objecten zijn. Bij dit veld mag een ` +
        'object maar in één post vallen, dus hier is dubbel geteld.',
    };
  }
  return {
    ok: false, soort: 'MIST', som, noemer,
    waarom:
      `de posten tellen op tot ${som} van ${noemer} objecten en er is geen restpost die het ` +
      'verschil draagt. Een verdeling die niet sluit, hoort niet in een profiel.',
  };
}

export { OBJECTSOORT };
