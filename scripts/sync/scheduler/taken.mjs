/* ============================================================================
   SCHEDULER — HET TAAKREGISTER: WAT ER TE SYNCHRONISEREN VALT
   ----------------------------------------------------------------------------
   Per bron drie dingen, en geen vierde:

     ophalen     hoe de nieuwe waarde wordt verkregen, en hoeveel verzoeken
                 dat naar buiten kost — EXPLICIET, want een scheduler die zelf
                 bronnen bevraagt, hoort elk verzoek te kunnen verantwoorden
     valideren   waaraan de uitkomst moet voldoen vóór hij de actuele versie
                 mag worden
     entiteiten  waar de entiteiten staan, zodat de wijzigingsdetectie kan
                 zeggen WELKE gemeente is verdwenen in plaats van "gewijzigd"

   WAAROM DIT REGISTER KLEIN IS, en dat met opzet. Er staan twee bronnen in.
   `BRONREGISTER` kent vijfentwintig, maar van de meeste is in deze repository
   NIET GEMETEN hoe je ze ophaalt: zeventien worden door geen enkele adapter,
   module of dataset gelezen (gemeten met `scripts/sync/cli.mjs graaf`), en
   enkele mogen wij juridisch niet ophalen — `capaciteitskaart` staat vast op
   UITGESCHAKELD. Een taakregister dat die bronnen toch opvoert, zou een
   scheduler opleveren die elke nacht vijfentwintig taken aanbiedt waarvan
   drieëntwintig niets kunnen doen. Hier staan de twee bronnen waarvan de
   ophaalweg in déze sessie is gemeten.

   DE TWEE SOORTEN OPHALEN, en het verschil doet ertoe voor de tempogrens:

     EXTERN    een verzoek naar een dienst van een derde. Kost tokens uit de
               tokenemmer, heeft een tijdslimiet, kan 503 geven.
     BESTAND   de gecommitte kopie in de repository lezen. Nul verzoeken, geen
               tempogrens nodig. Zinvol omdat zo'n kopie door een ANDER script
               kan zijn herschreven; de scheduler moet dan zien dat de inhoud is
               veranderd en de afhankelijke profielen herberekenen.
   ========================================================================== */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WORTEL } from './opslag.mjs';

export const OPHAALSOORT = {
  EXTERN: 'EXTERN',
  BESTAND: 'BESTAND',
  SYNTHETISCH: 'SYNTHETISCH',
};

/* De identificatie die bij elk extern verzoek meegaat. Dezelfde regel als in
   `scripts/rapport/haal-bestuurlijke-gebieden.mjs`: een anonieme crawler is
   voor de beheerder van een open dienst niet te onderscheiden van een aanval. */
const UA = 'vibe-sync-scheduler/0.1 (bronsynchronisatie; read-only)';

/** De gecommitte kopie van een dataset. Nul netwerkverzoeken. */
export function uitBestand(relpad) {
  return async () => ({
    waarde: JSON.parse(readFileSync(join(WORTEL, relpad), 'utf8')),
    verzoeken: 0,
    soort: OPHAALSOORT.BESTAND,
    herkomst: relpad,
  });
}

/**
 * PDOK Bestuurlijke Gebieden, echt opgehaald.
 *
 * TWEE verzoeken, en beide zijn nodig:
 *   1. `/collections?f=json` — de LICENTIE. Die wordt opgehaald en niet
 *      aangenomen; `haal-bestuurlijke-gebieden.mjs` weigert om dezelfde reden
 *      te draaien als de licentieverwijzing ontbreekt, en die weigering is de
 *      hele reden dat deze bron bestaat naast de Locatieserver.
 *   2. `/collections/gemeentegebied/items?limit=1000` — de gemeenten.
 *
 * `f=json` en `limit=1000` zijn overgenomen uit dat bestaande script en niet
 * zelf bedacht. De tempogrens en de tijdslimiet komen van de scheduler.
 *
 * DIT SCRIPT SCHRIJFT `data/geo/bestuurlijke-gebieden.json` NIET. Die kopie is
 * een gecommit bestand; de scheduler zet zijn uitkomst in zijn eigen
 * versieopslag. Of de gecommitte kopie wordt bijgewerkt, is een besluit van de
 * hoofdsessie — zie de naad in het eindrapport.
 */
export function haalBestuurlijkeGebieden({ basis = 'https://api.pdok.nl/kadaster/bestuurlijkegebieden/ogc/v1', tijdslimietMs = 20000 } = {}) {
  return async ({ tempo = null, haal = fetch } = {}) => {
    let verzoeken = 0;
    const json = async (url) => {
      if (tempo) await tempo.neem();
      verzoeken += 1;
      const r = await haal(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(tijdslimietMs) });
      if (!r.ok) throw new Error(`${url} gaf HTTP ${r.status}`);
      return r.json();
    };

    const wortel = await json(`${basis}/collections?f=json`);
    const licentie = (wortel.links || []).find((l) => l.rel === 'license');
    if (!licentie) {
      /* GEEN LICENTIE IS EEN PERMANENTE FOUT en geen tijdelijke. Opnieuw
         proberen met oplopende wachttijd verandert hier niets; dit vraagt een
         mens. De scheduler leest die soort uit de foutmelding. */
      throw new Error('PERMANENT: geen licentieverwijzing op de collectiewortel — deze bron mag dan niet in een klantdocument');
    }

    const fc = await json(`${basis}/collections/gemeentegebied/items?limit=1000&f=json`);
    const kenmerken = (fc.features || []).map((f) => f.properties).filter((p) => p?.code);

    const per_gemeente = {};
    const provincies = new Set();
    for (const p of kenmerken) {
      const code = String(p.code).replace(/\D/g, '').padStart(4, '0');
      per_gemeente[code] = { naam: p.naam, provincie: p.ligt_in_provincie_naam };
      provincies.add(p.ligt_in_provincie_naam);
    }

    return {
      /* DEZELFDE VORM als de gecommitte kopie, met ÉÉN GEMETEN VERSCHIL dat
         hier wordt benoemd in plaats van weggepoetst: de velden
         `_toelichting` en `waarschuwing` ontbreken. Die staan in de gecommitte
         kopie en schrijven daar dat zij door
         `scripts/rapport/haal-bestuurlijke-gebieden.mjs` is gegenereerd. Dat
         zou hier een onjuiste bewering zijn — dit is een andere ophaler. Gevolg,
         en dat is in deze sessie gemeten: de eerste vergelijking van een echte
         ophaalronde tegen de grondlegging geeft INHOUDELIJK met NUL
         entiteitswijzigingen en `envelop: _toelichting, waarschuwing`. De
         entiteiten zijn identiek; het verschil zit volledig in die twee
         tekstvelden. `detectie.mjs` meldt dat apart, zodat niemand het als een
         gemeentewijziging leest. */
      waarde: {
        bron: 'PDOK Bestuurlijke Gebieden (Kadaster), laag gemeentegebied',
        bron_url: `${basis}/collections/gemeentegebied/items`,
        licentie: licentie.title || 'CC BY 4.0',
        licentie_url: licentie.href,
        credit: 'Bestuurlijke Gebieden, Kadaster — CC BY 4.0',
        ophaaldatum: new Date().toISOString().slice(0, 10),
        aantal_gemeenten: Object.keys(per_gemeente).length,
        aantal_provincies: provincies.size,
        per_gemeente,
      },
      verzoeken,
      soort: OPHAALSOORT.EXTERN,
      herkomst: basis,
    };
  };
}

/**
 * Een SYNTHETISCHE bronversie: de gecommitte kopie met een beschreven mutatie.
 *
 * Dit is de enige manier om de volle cyclus GECONTROLEERD te meten. Wachten tot
 * PDOK een gemeente herindeelt, is geen toets. De mutatie staat in de aanroep
 * en de uitkomst zegt hardop dat hij synthetisch is, zodat niemand een
 * gemeten getal verwart met een verzonnen getal.
 */
export function synthetisch(relpad, mutatie) {
  return async () => {
    const basis = JSON.parse(readFileSync(join(WORTEL, relpad), 'utf8'));
    const waarde = mutatie(structuredClone(basis));
    return { waarde, verzoeken: 0, soort: OPHAALSOORT.SYNTHETISCH, herkomst: `${relpad} + mutatie` };
  };
}

/* ============================================================== validatie */

/** De uitkomst van een validatie. `fouten` leeg betekent goedgekeurd. */
function uitkomst(fouten, gemeten) {
  return { ok: fouten.length === 0, fouten, gemeten };
}

/**
 * Validatie van het gemeenteregister.
 *
 * De drempels komen uit het bestaande script en uit het register, niet uit een
 * gevoel:
 *   - `< 300 gemeenten` is de weigering die
 *     `haal-bestuurlijke-gebieden.mjs` zelf al doet.
 *   - de licentieverwijzing is de voorwaarde waarop deze bron bestaat
 *     (BRONREGISTER: "het script WEIGERT te draaien als de licentieverwijzing
 *     op de collectiewortel ontbreekt").
 *   - een viercijferige gemeentecode is de vorm waarmee `engine.mjs` de
 *     gemeente opzoekt (`String(gemeentecode).padStart(4, '0')`); een code die
 *     daar niet aan voldoet, levert stil geen gemeente op.
 */
export function valideerGemeenteregister(waarde) {
  const fouten = [];
  const per = waarde?.per_gemeente;
  if (!per || typeof per !== 'object') {
    return uitkomst(['`per_gemeente` ontbreekt of is geen object'], { gemeenten: 0 });
  }
  const codes = Object.keys(per);
  if (codes.length < 300) fouten.push(`slechts ${codes.length} gemeenten; onder 300 is dit geen volledig register`);
  if (!waarde.licentie_url) fouten.push('geen `licentie_url`: zonder aantoonbaar gebruiksrecht mag geen veld van deze bron in een klantdocument');

  const kromCode = codes.filter((c) => !/^\d{4}$/.test(c));
  if (kromCode.length) fouten.push(`${kromCode.length} gemeentecode(s) zijn niet viercijferig (${kromCode.slice(0, 5).join(', ')})`);

  const leeg = codes.filter((c) => !per[c]?.naam || !per[c]?.provincie);
  if (leeg.length) fouten.push(`${leeg.length} gemeente(n) zonder naam of provincie (${leeg.slice(0, 5).join(', ')})`);

  /* Het kopveld tegen de werkelijkheid. Een `aantal_gemeenten` dat niet klopt,
     is het eerste teken van een halve dataset: de lijst is afgebroken en het
     kopveld komt nog uit de volledige ronde. */
  if (waarde.aantal_gemeenten !== undefined && Number(waarde.aantal_gemeenten) !== codes.length) {
    fouten.push(`het kopveld \`aantal_gemeenten\` zegt ${waarde.aantal_gemeenten} en er staan ${codes.length} gemeenten in de lijst`);
  }
  return uitkomst(fouten, {
    gemeenten: codes.length,
    provincies: new Set(codes.map((c) => per[c].provincie)).size,
    licentie: waarde.licentie_url || null,
  });
}

/** Validatie van het netbeheerderregister. */
export function valideerNetbeheerderregister(waarde) {
  const fouten = [];
  const per = waarde?.per_gemeente;
  if (!per || typeof per !== 'object') {
    return uitkomst(['`per_gemeente` ontbreekt of is geen object'], { gemeenten: 0 });
  }
  const codes = Object.keys(per);
  if (codes.length < 300) fouten.push(`slechts ${codes.length} gemeenten in het netbeheerderregister`);
  if (!Array.isArray(waarde.netbeheerders) || !waarde.netbeheerders.length) {
    fouten.push('`netbeheerders` is leeg; dan heeft geen enkele gemeente een netbeheerder om naar te verwijzen');
  }
  /* DE ZEKERHEIDSKLASSEN KOMEN UIT HET BESTAND ZELF (`_zekerheid_klassen`) en
     niet uit een lijst hier. Zou het bestand een klasse toevoegen, dan is dat
     een wijziging van de bron en geen fout van de validatie. */
  const klassen = new Set(Object.keys(waarde._zekerheid_klassen || {}));
  const krom = klassen.size
    ? codes.filter((c) => per[c]?.zekerheid && !klassen.has(per[c].zekerheid))
    : [];
  if (krom.length) fouten.push(`${krom.length} gemeente(n) met een zekerheidsklasse die het bestand zelf niet kent`);
  const zonder = codes.filter((c) => !per[c]?.netbeheerder);
  if (zonder.length) fouten.push(`${zonder.length} gemeente(n) zonder netbeheerder`);
  return uitkomst(fouten, { gemeenten: codes.length, netbeheerders: (waarde.netbeheerders || []).length });
}

/* ========================================================= het register */

export const GEMEENTEREGISTER = 'data/geo/bestuurlijke-gebieden.json';
export const NETBEHEERDERREGISTER = 'data/bewijs/netbeheerders.json';

/**
 * Het taakregister. `ophalen` is een FUNCTIE die een opvraagfunctie teruggeeft,
 * zodat de scheduler hem met zijn eigen tempogrens en tijdslimiet kan sluiten.
 */
export function taakregister({ echtOphalen = false } = {}) {
  return {
    bestuurlijke_gebieden: {
      bron: 'bestuurlijke_gebieden',
      dataset: GEMEENTEREGISTER,
      entiteiten: { pad: 'per_gemeente' },
      /* Zes verzoeken per minuut met een uitbarsting van twee. Deze bron kost
         twee verzoeken per synchronisatie en wordt volgens het register één keer
         per 365 dagen ververst; de grens is dus ruim en bestaat om een fout in
         een lus af te vangen, niet om een planning te halen. */
      tempo: { per_minuut: 6, capaciteit: 2 },
      ophalen: echtOphalen ? haalBestuurlijkeGebieden() : uitBestand(GEMEENTEREGISTER),
      ophaalwijze: echtOphalen ? OPHAALSOORT.EXTERN : OPHAALSOORT.BESTAND,
      valideren: valideerGemeenteregister,
    },
    netbeheerder_register: {
      bron: 'netbeheerder_register',
      dataset: NETBEHEERDERREGISTER,
      entiteiten: { pad: 'per_gemeente' },
      tempo: { per_minuut: 60, capaciteit: 5 },
      ophalen: uitBestand(NETBEHEERDERREGISTER),
      ophaalwijze: OPHAALSOORT.BESTAND,
      valideren: valideerNetbeheerderregister,
    },
  };
}

/**
 * Welke foutsoort hoort bij deze fout?
 *
 * `actualisatie.mjs` doet hier al iets mee (`FOUTSOORT.PERMANENT` gaat direct
 * naar de opgegeven-lijst) en `api/rapport/integratiestaat.js` leidt de soort al
 * af uit de TEKST van de fout. Dezelfde regel, op één plek gelezen: 401, 403,
 * 404 en 410 herstellen zich niet vanzelf, en een expliciet `PERMANENT:` in de
 * melding is een uitspraak van de ophaalfunctie zelf.
 */
export function foutsoortVan(fout) {
  const tekst = String(fout?.message || fout || '');
  if (/^PERMANENT:/.test(tekst)) return 'PERMANENT';
  if (/\b(401|403|404|410)\b|geen toegang|ongeldige sleutel|licentie/i.test(tekst)) return 'PERMANENT';
  return 'TIJDELIJK';
}
