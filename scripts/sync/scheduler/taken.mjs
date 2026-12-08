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

   WAAROM DIT REGISTER NIET VIJFENTWINTIG TAKEN DRAAGT, en dat met opzet.
   `BRONREGISTER` kent vijfentwintig bronnen, maar van de meeste is in deze
   repository NIET GEMETEN hoe je ze ophaalt: veertien worden door geen enkele
   adapter, module of dataset gelezen (gemeten met `scripts/sync/cli.mjs graaf`:
   "ONGEBRUIKT (14)"). Een taakregister dat die bronnen toch opvoert, zou een
   scheduler opleveren die elke nacht vijfentwintig taken aanbiedt waarvan
   veertien niets kunnen doen.

   HIER STOND DAARBIJ EEN ONWARE GROND, EN ZIJ IS OP 5 DECEMBER 2026 WEGGEHAALD
   (G-f8af5d27). De tekst zei dat `capaciteitskaart` "vast op UITGESCHAKELD"
   staat en dat wij die bron juridisch niet mogen ophalen. Nagemeten:
   `vaste_status` komt in `scripts/rapport/integratiebeheer.mjs` precies ÉÉN
   keer voor en die post is TenneT ("Alle rechten zijn voorbehouden"); de post
   capaciteitskaart draagt er geen. `PER_GEBRUIKSVORM` in
   scripts/rapport/capaciteit/bron.mjs zet OPVRAGING en INTERNE_VERWERKING op
   TOEGESTAAN met gemeten grond, en wat ACHTER een besluit staat is uitsluitend
   OPENBAAR hergebruik op een SEO-pagina. Er was dus geen juridische grens die
   een taak tegenhield — er was een ontbrekende koppeling.

   WAT ER WEL IN STAAT: elke bron die zowel een MODULE raakt als een gecommit
   register op schijf heeft, want alleen dan is er iets te synchroniseren én
   iets dat omvalt als het niet gebeurt. PLUS, sinds 5 december, de bronnen met
   een WERKKOPIE of een CONTRACT in plaats van een register — zie "de vier
   bronnen met een klok en zonder bulkroute" onderaan dit bestand.

   DAT CRITERIUM STAAT SINDS 5 DECEMBER 2026 ALS CODE in `aansluiting()`
   onderaan dit bestand, en niet meer als een lijst van vier bronnen met hun
   reden erboven. Die lijst was op 3 december gemeten en al verouderd: drie
   registers die eraan voldeden — het regelingenregister, de prijsstaffels en
   het bedrijventerreinenregister — stonden er niet in. Een reden die wordt
   AFGELEID verschuift mee: komt er een sleutel in de omgeving of een register
   op schijf, dan verandert de stand zonder dat hier iets wordt bijgewerkt. De
   stand is te lezen met `node scripts/sync/scheduler/cli.mjs aansluiting`.

   EEN BRON KAN MEER DAN ÉÉN REGISTER HEBBEN, en daarom is de sleutel van een
   taak niet dezelfde als de sleutel van de bron. Gemeten: `cbs` draagt
   `data/bewijs/vestigingen.json` EN `data/bewijs/bedrijfstakken.json`,
   `projecten_eigen` draagt `scripts/projecten.json` EN
   `data/bewijs/projecten-geo.json`. Eén taak per bron zou dus de helft van die
   registers nooit aanraken. Elke taak draagt daarom `sleutel` (zijn eigen
   identiteit, en de map waarin zijn versies staan) naast `bron` (de sleutel uit
   `BRONREGISTER`, waarmee de integratiestaat en de graaf worden bevraagd).
   Twee taken van dezelfde bron schrijven dus naar dezelfde regel in de
   integratiestaat — dat is juist: het dashboard toont de BRON, niet de taak.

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
import { geschrevenDoorEenScript } from '../graaf.mjs';
import { WORTEL as PROFIELWORTEL } from '../../rapport/gebiedsprofielen/opslag.mjs';
/* DE CAPACITEITSTAAK WORDT HERGEBRUIKT EN NIET NAGEBOUWD — G-f8af5d27.
   `scripts/rapport/capaciteit/voorraad.mjs` draagt haar al, met de ophaalweg,
   de tempogrens en de validatie erin, en zegt in zijn eigen kop: "Eén regel
   daar (`capaciteit: CAPACITEITSTAAK`) sluit de keten". §1 verbiedt een nieuw
   component waar een bestaand kan worden hergebruikt. */
import {
  CAPACITEITSTAAK, voorraadstand, VOORRAADSTAND, ACTUALISATIE_DAGEN as CAPACITEIT_DAGEN,
} from '../../rapport/capaciteit/voorraad.mjs';
import { contractproef, valideerContractproef, ESSENTIEEL as CONTRACTVELDEN } from './bronproef.mjs';

export const OPHAALSOORT = {
  EXTERN: 'EXTERN',
  BESTAND: 'BESTAND',
  SYNTHETISCH: 'SYNTHETISCH',
  /* EEN VIERDE SOORT, en hij is er op 5 december 2026 bij gekomen met de
     capaciteitstaak (G-f8af5d27). WERKKOPIE is een lezing van een bestand in de
     GENEGEERDE werkmap — nul verzoeken, net als BESTAND, maar géén gecommit
     register in de repository. Dat onderscheid moet bestaan: een toets eist van
     elke BESTAND-taak dat haar `dataset` bestaat en door haar eigen validatie
     wordt goedgekeurd, en een werkkopie die nog nooit is opgehaald bestaat met
     recht niet. Alleen `EXTERN` heeft GEDRAG achter zich (de tempogrens in
     `verwerkBron()`); de andere drie zijn etiketten in het journaal en in de
     acceptatietelling, dus voegt deze waarde niets toe aan een bestaande
     beslissing. */
  WERKKOPIE: 'WERKKOPIE',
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

/**
 * Validatie van de gemeentelijst van de Locatieserver.
 *
 * ANDERE VORM DAN HET BESTUURLIJKE REGISTER, en daarom een eigen validatie: dit
 * bestand draagt een ARRAY onder `gemeenten` met `gemeentecode`, `slug` en
 * `provincie` per rij, en een kopveld `aantal`. De `slug` is de drempel die
 * hier bijkomt: `scripts/seo/pseo/entiteiten.mjs::gemeentelijst()` sorteert en
 * routeert op die sleutel, en een rij zonder slug levert daar stil geen route
 * op in plaats van een fout.
 */
export function valideerGemeentelijst(waarde) {
  const fouten = [];
  const lijst = waarde?.gemeenten;
  if (!Array.isArray(lijst)) {
    return uitkomst(['`gemeenten` ontbreekt of is geen array'], { gemeenten: 0 });
  }
  if (lijst.length < 300) fouten.push(`slechts ${lijst.length} gemeenten; onder 300 is dit geen volledig register`);

  const kromCode = lijst.filter((g) => !/^\d{4}$/.test(String(g?.gemeentecode ?? '')));
  if (kromCode.length) fouten.push(`${kromCode.length} rij(en) zonder viercijferige gemeentecode`);

  const zonderSlug = lijst.filter((g) => !g?.slug);
  if (zonderSlug.length) {
    fouten.push(`${zonderSlug.length} gemeente(n) zonder \`slug\`; die leveren in de paginalaag stil geen route op`);
  }
  const zonderProvincie = lijst.filter((g) => !g?.provincie);
  if (zonderProvincie.length) fouten.push(`${zonderProvincie.length} gemeente(n) zonder provincie`);

  const dubbel = lijst.length - new Set(lijst.map((g) => String(g?.gemeentecode))).size;
  if (dubbel) fouten.push(`${dubbel} dubbele gemeentecode(s); een dubbele sleutel maakt de wijzigingsdetectie blind`);

  if (waarde.aantal !== undefined && Number(waarde.aantal) !== lijst.length) {
    fouten.push(`het kopveld \`aantal\` zegt ${waarde.aantal} en er staan ${lijst.length} rijen in de lijst`);
  }
  return uitkomst(fouten, {
    gemeenten: lijst.length,
    provincies: new Set(lijst.map((g) => g?.provincie).filter(Boolean)).size,
    met_slug: lijst.length - zonderSlug.length,
  });
}

/**
 * Validatie van het vestigingenregister (CBS).
 *
 * De waarden zijn PLATTE GETALLEN per gemeentecode — gemeten: `"1507": 5560`.
 * Er is dus geen veld om op te controleren behalve het getal zelf, en de enige
 * zinnige drempels zijn: een licentie, een volledig register, en geen enkele
 * niet-numerieke of negatieve waarde. Een vestigingstelling van min één is geen
 * ontbrekende waarde maar een kapotte ophaalronde.
 */
export function valideerVestigingen(waarde) {
  const fouten = [];
  const per = waarde?.per_gemeente;
  if (!per || typeof per !== 'object') {
    return uitkomst(['`per_gemeente` ontbreekt of is geen object'], { gemeenten: 0 });
  }
  const codes = Object.keys(per);
  if (codes.length < 300) fouten.push(`slechts ${codes.length} gemeenten in het vestigingenregister`);
  if (!waarde.licentie) fouten.push('geen `licentie`: zonder aantoonbaar gebruiksrecht mag geen cijfer van deze bron in een klantdocument');

  const krom = codes.filter((c) => !Number.isFinite(Number(per[c])) || Number(per[c]) < 0);
  if (krom.length) fouten.push(`${krom.length} gemeente(n) met een niet-numerieke of negatieve vestigingstelling (${krom.slice(0, 5).join(', ')})`);

  if (waarde.gemeenten_met_waarde !== undefined && Number(waarde.gemeenten_met_waarde) !== codes.length) {
    fouten.push(`het kopveld \`gemeenten_met_waarde\` zegt ${waarde.gemeenten_met_waarde} en er staan ${codes.length} gemeenten in de lijst`);
  }
  return uitkomst(fouten, {
    gemeenten: codes.length,
    vestigingen_totaal: codes.reduce((n, c) => n + (Number(per[c]) || 0), 0),
    licentie: waarde.licentie || null,
  });
}

/**
 * Validatie van het bedrijfstakkenregister (CBS).
 *
 * DE SECTIELIJST KOMT UIT HET BESTAND ZELF (`secties`) en niet uit een lijst
 * hier — dezelfde regel als bij de zekerheidsklassen van het
 * netbeheerderregister. Zou het CBS een sectie toevoegen, dan is dat een
 * wijziging van de bron en geen fout van de validatie.
 *
 * `secties` IS GESLEUTELD OP SBI-CODE EN NIET OP LETTER, en dat is in deze
 * sessie gemeten nadat de eerste versie van deze validatie 342 van de 342
 * gemeenten afkeurde. De sleutels zijn `301000, 305700, …` en de LETTER staat
 * binnen de waarde (`{"301000": {"letter":"A","naam":"landbouw, …"}}`), terwijl
 * een tak `{"sbi":"403300","letter":"M", …}` draagt. Wie de letters tegen de
 * SLEUTELS houdt, keurt elke gemeente af; wie ze tegen de letters IN de waarden
 * houdt, meet wat er staat. Beide kanten worden nu gecontroleerd — de letter én
 * de SBI-code — want een tak met een onbekende SBI valt anders stil buiten de
 * sectietoewijzing.
 *
 * `afronding_verschil` wordt NIET als fout gelezen. Gemeten op de gecommitte
 * kopie: gemeente 1507 draagt `totaal_cbs: 5560`, `totaal_secties: 5555` en
 * `afronding_verschil: -5`. Dat verschil is de afronding van het CBS zelf en
 * staat in het bestand benoemd; het als fout tellen zou elke ophaalronde
 * afkeuren.
 */
export function valideerBedrijfstakken(waarde) {
  const fouten = [];
  const per = waarde?.per_gemeente;
  if (!per || typeof per !== 'object') {
    return uitkomst(['`per_gemeente` ontbreekt of is geen object'], { gemeenten: 0 });
  }
  const codes = Object.keys(per);
  if (codes.length < 300) fouten.push(`slechts ${codes.length} gemeenten in het bedrijfstakkenregister`);
  if (!waarde.licentie) fouten.push('geen `licentie`: zonder aantoonbaar gebruiksrecht mag geen cijfer van deze bron in een klantdocument');

  const secties = waarde.secties && typeof waarde.secties === 'object' ? waarde.secties : {};
  const sbis = new Set(Object.keys(secties));
  const letters = new Set(Object.values(secties).map((s) => s?.letter).filter(Boolean));
  if (!sbis.size) fouten.push('`secties` is leeg; dan heeft geen enkele tak een sectie om naar te verwijzen');

  const zonderTakken = codes.filter((c) => !Array.isArray(per[c]?.takken) || !per[c].takken.length);
  if (zonderTakken.length) fouten.push(`${zonderTakken.length} gemeente(n) zonder bedrijfstakken (${zonderTakken.slice(0, 5).join(', ')})`);

  const kromLetter = letters.size
    ? codes.filter((c) => (per[c]?.takken || []).some((t) => t?.letter && !letters.has(t.letter)))
    : [];
  if (kromLetter.length) {
    fouten.push(`${kromLetter.length} gemeente(n) met een sectieletter die het bestand zelf niet kent `
      + `(${kromLetter.slice(0, 5).join(', ')})`);
  }
  const kromSbi = sbis.size
    ? codes.filter((c) => (per[c]?.takken || []).some((t) => t?.sbi && !sbis.has(String(t.sbi))))
    : [];
  if (kromSbi.length) {
    fouten.push(`${kromSbi.length} gemeente(n) met een SBI-code die niet in \`secties\` staat `
      + `(${kromSbi.slice(0, 5).join(', ')})`);
  }

  if (waarde.gemeenten_met_profiel !== undefined && Number(waarde.gemeenten_met_profiel) !== codes.length) {
    fouten.push(`het kopveld \`gemeenten_met_profiel\` zegt ${waarde.gemeenten_met_profiel} en er staan ${codes.length} gemeenten in de lijst`);
  }
  return uitkomst(fouten, {
    gemeenten: codes.length, secties: sbis.size, sectieletters: letters.size, licentie: waarde.licentie || null,
  });
}

/**
 * Validatie van het eigen projectenregister.
 *
 * DIT IS DE ENIGE BRON IN DIT REGISTER DIE WIJ ZELF SCHRIJVEN, en daarom is de
 * drempel anders: er is geen licentie nodig en geen minimumaantal van 300. Wat
 * er wél moet kloppen is de SLUG, want `scripts/maak-projecten.mjs` maakt daar
 * de projectpagina's op — twee projecten met dezelfde slug leveren één pagina
 * op en één stil verdwenen project.
 */
export function valideerProjecten(waarde) {
  const fouten = [];
  const lijst = waarde?.projecten;
  if (!Array.isArray(lijst)) {
    return uitkomst(['`projecten` ontbreekt of is geen array'], { projecten: 0 });
  }
  if (!lijst.length) fouten.push('het projectenregister is leeg; dan heeft de praktijkcase-module geen enkel project');

  const zonderSlug = lijst.filter((p) => !p?.slug);
  if (zonderSlug.length) fouten.push(`${zonderSlug.length} project(en) zonder \`slug\`; die krijgen geen pagina`);
  const zonderTitel = lijst.filter((p) => !p?.titel);
  if (zonderTitel.length) fouten.push(`${zonderTitel.length} project(en) zonder titel`);

  const dubbel = lijst.length - new Set(lijst.map((p) => p?.slug)).size;
  if (dubbel) fouten.push(`${dubbel} dubbele slug(s); dan verdwijnt een project stil achter een ander`);

  return uitkomst(fouten, {
    projecten: lijst.length,
    met_plaats: lijst.filter((p) => p?.plaats).length,
    sectoren: new Set(lijst.map((p) => p?.sector).filter(Boolean)).size,
  });
}

/* ============================================================================
   DRIE REGISTERS DIE ER TOT 5 DECEMBER 2026 BUITEN VIELEN
   ----------------------------------------------------------------------------
   §35 vraagt ALLE operationele databronnen op het centrale synchronisatiemodel.
   De stand was 5 van de 25 bronnen met een taak. Dit zijn de drie registers die
   aan het criterium uit de kop van dit bestand voldoen — een MODULE die eraan
   hangt én een gecommit register op schijf — en er niet in stonden. Alle drie
   via `uitBestand()`: nul verzoeken naar buiten.

   HET GEBRUIKSRECHT IS EERST GELEZEN, niet aangenomen. `RECHTEN` in
   scripts/rapport/bronnen.mjs draagt voor `koop_sru` CC0 1.0 en voor
   `rvo_subsidies` "geen licentieverklaring gemeten; overgenomen zijn de
   BEDRAGEN uit een gepubliceerde regeling". Beide staan op `intern: true` en
   `klantrapport: true`, en een BESTAND-taak doet geen opvraging bij de bron —
   hij leest de kopie die hier al ligt en kijkt of zij is veranderd. Daar is dus
   geen enkel recht voor nodig dat wij niet hebben.
   ========================================================================== */

/* ========================================================= het register */

export const GEMEENTEREGISTER = 'data/geo/bestuurlijke-gebieden.json';
export const NETBEHEERDERREGISTER = 'data/bewijs/netbeheerders.json';
export const GEMEENTELIJST = 'data/geo/gemeenten.json';
export const VESTIGINGENREGISTER = 'data/bewijs/vestigingen.json';
export const BEDRIJFSTAKKENREGISTER = 'data/bewijs/bedrijfstakken.json';
export const PROJECTENREGISTER = 'scripts/projecten.json';
export const REGELINGENREGISTER = 'data/subsidies/regelingen.json';
export const PRIJSSTAFFELS = 'data/prijzen/prijsstaffels.json';
export const TERREINENREGISTER = 'data/bewijs/bedrijventerreinen.json';
/* HET IBIS-KENMERKENREGISTER IS EEN TWEEDE EN ANDER BESTAND dan het register
   hierboven, en dat verschil is gemeten en niet aangenomen. `bedrijventerreinen
   .json` draagt `features_in_bron` en wordt door taak `ibis_terreinen` onder
   bron `rvo_subsidies` verefst; dit bestand draagt daarnaast `kanaal`,
   `identificatie_per_terrein`, `geometrie` en `attributen_in_de_bron` — 37
   attributen over 3.646 terreinen — en hangt in de graaf aan bron `ibis`.
   Het wordt gelezen door `laadTerreinregister()` in
   scripts/rapport/bedrijventerreinen/index.mjs, via de constante `KENMERKENPAD`
   uit bron.mjs. Dát is de reden dat deze taak bestaat: die loader draagt een
   terugval (`waarom_terugval`) voor het geval het bestand er niet is, dus er
   valt werkelijk iets om wanneer dit register verouderd. */
export const IBISKENMERKEN = 'data/bedrijventerreinen/ibis-kenmerken.json';

/* DE TWEE LAGEN DIE OP 8 DECEMBER 2026 ZIJN BIJGEKOMEN, en zij hebben elk een
   eigen actualisatieritme — precies wat §8 van
   docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md vraagt met
   "Gebruik passende actualisatiefrequenties per bron":

     terreingrenzen   IBIS, dezelfde bron en hetzelfde ritme als de kenmerken:
                      één peiljaar per jaar. De grens van een terrein verandend
                      alleen bij een nieuwe planvaststelling.
     panden           de BAG, en die wijzigt DAGELIJKS. Maar de ophaalronde doet
                      één bevraging per terrein (3.641 stuks, gemeten 1.228 s),
                      dus is dagelijks verversen onverdedigbaar duur voor een
                      laag die per terrein een aantal panden en een dakvlak
                      draagt. Maandelijks is de afweging, en het getal staat in
                      het bronregister en niet hier. */
export const TERREINGRENZEN = 'data/bedrijventerreinen/terreingrenzen.json';
export const TERREINPANDEN = 'data/bedrijventerreinen/panden.json';

/**
 * Validatie van het regelingenregister (KOOP/RVO).
 *
 * DE DREMPEL ZIT OP DE SLEUTEL EN OP DE BRON, en niet op een aantal. Het aantal
 * regelingen hoort te mogen groeien en krimpen zonder dat een
 * synchronisatieronde rood wordt; wat er WEL moet kloppen is dat elke regeling
 * een stabiele sleutel heeft — de subsidiemodule zoekt erop — en dat er een
 * bronverwijzing bij staat, want een bedrag zonder vindplaats mag niet in een
 * klantdocument.
 */
export function valideerRegelingen(waarde) {
  const fouten = [];
  const lijst = waarde?.regelingen;
  if (!Array.isArray(lijst)) {
    return uitkomst(['`regelingen` ontbreekt of is geen array'], { regelingen: 0 });
  }
  if (!lijst.length) fouten.push('het regelingenregister is leeg; dan heeft de subsidiemodule geen enkele regeling');
  const zonderSleutel = lijst.filter((r) => !r?.sleutel);
  if (zonderSleutel.length) fouten.push(`${zonderSleutel.length} regeling(en) zonder \`sleutel\``);
  const dubbel = lijst.length - new Set(lijst.map((r) => r?.sleutel)).size;
  if (dubbel) fouten.push(`${dubbel} dubbele sleutel(s); dan verdwijnt een regeling stil achter een andere`);
  const zonderBron = lijst.filter((r) => !r?.bron?.url && !(r?.aanvullende_bronnen || []).length);
  if (zonderBron.length) {
    fouten.push(`${zonderBron.length} regeling(en) zonder bronverwijzing; een bedrag zonder vindplaats `
      + 'hoort niet in een klantdocument');
  }
  return uitkomst(fouten, {
    regelingen: lijst.length,
    met_bedragen: lijst.filter((r) => (r?.bedragen || []).length).length,
    bestuurslagen: new Set(lijst.map((r) => r?.bestuurslaag).filter(Boolean)).size,
  });
}

/**
 * Validatie van de prijsstaffels.
 *
 * `status: ONTBREEKT` IS GEEN FOUT. Gemeten op de gecommitte kopie: posten
 * staan met opzet op ONTBREEKT tot er een goedgekeurde waarde is, en het
 * prijsregister benoemt dat zelf. Een validatie die daarop afkeurt, maakt elke
 * synchronisatieronde rood voor iets dat een besluit is en geen defect. Wat er
 * WEL moet kloppen: een post hangt aan een groep die het bestand kent, en een
 * post met een waarde draagt een eenheid.
 */
export function valideerPrijsstaffels(waarde) {
  const fouten = [];
  const posten = waarde?.posten;
  if (!Array.isArray(posten)) {
    return uitkomst(['`posten` ontbreekt of is geen array'], { posten: 0 });
  }
  const groepen = new Set(Object.keys(waarde?.groepen && typeof waarde.groepen === 'object' ? waarde.groepen : {}));
  if (!groepen.size) fouten.push('`groepen` is leeg; dan hangt geen enkele post aan een groep');
  const zonderSleutel = posten.filter((p) => !p?.sleutel);
  if (zonderSleutel.length) fouten.push(`${zonderSleutel.length} post(en) zonder \`sleutel\``);
  const kromGroep = groepen.size ? posten.filter((p) => p?.groep && !groepen.has(p.groep)) : [];
  if (kromGroep.length) {
    fouten.push(`${kromGroep.length} post(en) met een groep die het bestand zelf niet kent `
      + `(${kromGroep.slice(0, 5).map((p) => p.sleutel).join(', ')})`);
  }
  const zonderEenheid = posten.filter((p) => p?.waarde !== null && p?.waarde !== undefined && !p?.eenheid);
  if (zonderEenheid.length) {
    fouten.push(`${zonderEenheid.length} post(en) met een waarde zonder eenheid; een getal zonder `
      + 'eenheid is in een investeringsoverzicht niet te lezen');
  }
  return uitkomst(fouten, {
    posten: posten.length,
    groepen: groepen.size,
    met_waarde: posten.filter((p) => p?.waarde !== null && p?.waarde !== undefined).length,
  });
}

/**
 * Validatie van de terreingrenzenlaag.
 *
 * DRIE EISEN DIE ELK EEN EIGEN FOUT AFVANGEN. Zonder `crs` is geen enkele maat
 * te plaatsen — meters of graden maakt het verschil tussen 11 hectare en
 * onzin. Zonder `licentie` mag geen cijfer uit deze laag in een klantdocument.
 * En een compactheid boven 1,0 is meetkundig onmogelijk (de isoperimetrische
 * ongelijkheid); die kwam op 8 december 2026 werkelijk voor, door afronden
 * vóór afleiden, en hoort hier te stranden in plaats van op een pagina.
 */
export function valideerTerreingrenzen(waarde) {
  const fouten = [];
  const per = waarde?.per_gemeente;
  if (!per || typeof per !== 'object') {
    return uitkomst(['`per_gemeente` ontbreekt of is geen object'], { gemeenten: 0 });
  }
  const codes = Object.keys(per);
  if (!codes.length) fouten.push('geen enkele gemeente met een terreingrens');
  if (!waarde.licentie) fouten.push('geen `licentie`: zonder aantoonbaar gebruiksrecht mag geen cijfer van deze bron in een klantdocument');
  if (!waarde.crs) fouten.push('geen `crs`: zonder stelsel is een oppervlakte in meters niet van een oppervlakte in graden te onderscheiden');
  const rijen = codes.flatMap((c) => (Array.isArray(per[c]) ? per[c] : []));
  const zonderJaar = rijen.filter((r) => !r.jaar).length;
  if (zonderJaar) fouten.push(`${zonderJaar} terrein(en) zonder peiljaar; de voorwaarde bij deze bron is dat het peiljaar bij elk getal staat`);
  const boven1 = rijen.filter((r) => r.compactheid !== null && r.compactheid > 1);
  if (boven1.length) {
    fouten.push(`${boven1.length} terrein(en) met een compactheid boven 1,0 (${boven1.slice(0, 3).map((r) => r.rin).join(', ')}); `
      + 'dat is meetkundig onmogelijk en wijst op afronden vóór afleiden');
  }
  const zonderOpp = rijen.filter((r) => !(r.oppervlakte_m2 > 0)).length;
  if (zonderOpp) fouten.push(`${zonderOpp} terrein(en) zonder positieve oppervlakte`);
  return uitkomst(fouten, {
    gemeenten: codes.length,
    terreinen: rijen.length,
    crs: waarde.crs || null,
    licentie: waarde.licentie ? String(waarde.licentie).slice(0, 60) : null,
  });
}

/**
 * Validatie van de pandenlaag per bedrijventerrein.
 *
 * HET DAKVLAK IS HET GRONDVLAK, en die gelijkheid is de kern van wat deze laag
 * belooft: zij rekent een PLAT dak. Lopen de twee velden uiteen, dan is er
 * ergens doorgerekend en belooft het getal meer dan het is. En een terrein met
 * nul panden mag geen bouwjaar dragen; dat zou een meting zijn over panden die
 * er niet zijn.
 */
export function valideerTerreinpanden(waarde) {
  const fouten = [];
  const per = waarde?.per_gemeente;
  if (!per || typeof per !== 'object') {
    return uitkomst(['`per_gemeente` ontbreekt of is geen object'], { gemeenten: 0 });
  }
  const codes = Object.keys(per);
  if (!codes.length) fouten.push('geen enkele gemeente met een pandentelling');
  if (!waarde.licentie) fouten.push('geen `licentie`: zonder aantoonbaar gebruiksrecht mag geen cijfer van deze bron in een klantdocument');
  if (!waarde.toewijzing) fouten.push('geen `toewijzing`: zonder de regel waarop een pand bij een terrein hoort, is een dubbeltelling niet uit te sluiten');
  const rijen = codes.flatMap((c) => (Array.isArray(per[c]) ? per[c] : []));
  const scheef = rijen.filter((r) => r.dakvlak_m2_plat !== r.grondvlak_m2);
  if (scheef.length) {
    fouten.push(`${scheef.length} terrein(en) waar dakvlak en grondvlak uiteenlopen `
      + `(${scheef.slice(0, 3).map((r) => r.rin).join(', ')}); deze laag rekent een plat dak, dus horen zij gelijk te zijn`);
  }
  const leegMetJaar = rijen.filter((r) => r.panden === 0 && r.bouwjaar_oudste !== null);
  if (leegMetJaar.length) fouten.push(`${leegMetJaar.length} terrein(en) zonder panden maar met een bouwjaar`);
  const somPanden = rijen.reduce((n, r) => n + (r.panden || 0), 0);
  if (waarde.panden_totaal !== undefined && Number(waarde.panden_totaal) !== somPanden) {
    fouten.push(`het kopveld \`panden_totaal\` zegt ${waarde.panden_totaal} en de rijen tellen ${somPanden}`);
  }
  return uitkomst(fouten, {
    gemeenten: codes.length,
    terreinen: rijen.length,
    panden: somPanden,
    dakvlak_ha: Math.round(rijen.reduce((n, r) => n + (r.dakvlak_m2_plat || 0), 0) / 10000),
  });
}

/**
 * Validatie van het bedrijventerreinenregister (IBIS via de WarmteAtlas-WFS).
 *
 * DE SLEUTEL IS DE GEMEENTECODE EN DE WAARDE EEN LIJST TERREINEN. Het bestand
 * zegt dat zelf in `stabiele_sleutel`. Zonder licentie geen klantdocument, en
 * zonder peiljaar geen getal: het register mengt peiljaren en de voorwaarde bij
 * deze bron is dat het peiljaar bij elk getal staat.
 */
export function valideerTerreinen(waarde) {
  const fouten = [];
  const per = waarde?.per_gemeente;
  if (!per || typeof per !== 'object') {
    return uitkomst(['`per_gemeente` ontbreekt of is geen object'], { gemeenten: 0 });
  }
  const codes = Object.keys(per);
  if (!codes.length) fouten.push('geen enkele gemeente met een bedrijventerrein');
  if (!waarde.licentie) fouten.push('geen `licentie`: zonder aantoonbaar gebruiksrecht mag geen cijfer van deze bron in een klantdocument');
  if (!waarde.peiljaren || !Object.keys(waarde.peiljaren).length) {
    fouten.push('geen `peiljaren`: deze bron mengt peiljaren en de voorwaarde erbij is dat het peiljaar bij elk getal staat');
  }
  const leeg = codes.filter((c) => !Array.isArray(per[c]) || !per[c].length);
  if (leeg.length) fouten.push(`${leeg.length} gemeente(n) met een lege terreinenlijst (${leeg.slice(0, 5).join(', ')})`);
  if (waarde.gemeenten_met_terrein !== undefined && Number(waarde.gemeenten_met_terrein) !== codes.length) {
    fouten.push(`het kopveld \`gemeenten_met_terrein\` zegt ${waarde.gemeenten_met_terrein} en er staan ${codes.length} gemeenten in de lijst`);
  }
  return uitkomst(fouten, {
    gemeenten: codes.length,
    terreinen: codes.reduce((n, c) => n + (Array.isArray(per[c]) ? per[c].length : 0), 0),
    peiljaren: Object.keys(waarde.peiljaren || {}).length,
    licentie: waarde.licentie ? String(waarde.licentie).slice(0, 60) : null,
  });
}

/**
 * Het taakregister. `ophalen` is een FUNCTIE die een opvraagfunctie teruggeeft,
 * zodat de scheduler hem met zijn eigen tempogrens en tijdslimiet kan sluiten.
 *
 * De sleutel van elke ingang is de TAAKSLEUTEL; `bron` is de sleutel uit
 * `BRONREGISTER`. Zie de kop: twee taken kunnen dezelfde bron hebben.
 *
 * `werkmap` GAAT MEE OMDAT ÉÉN TAAK EEN WERKKOPIE SCHRIJFT en niet een versie
 * in de versieopslag van de scheduler. Dertien van de veertien taken geven
 * hun uitkomst aan `verwerkBron()`, die hem onder `o.werkmap` stageert; de
 * capaciteitstaak schrijft zelf naar `voorraadpad(werkmap)`. Zonder deze
 * parameter was dat argument altijd `null` — gemeten: `taakregister.length`
 * was 0 en `capaciteitstaak({ echtOphalen })` kreeg geen werkmap — en dan
 * schreef een cyclus die met `--werkmap` in een wegwerpmap draait zijn
 * werkkopie alsnog in de echte. `null` blijft `null`: dan kiest
 * `voorraadpad()` zelf, en die leest `SYNC_WERKMAP`.
 */
export function taakregister({ echtOphalen = false, werkmap = null } = {}) {
  return {
    bestuurlijke_gebieden: {
      sleutel: 'bestuurlijke_gebieden',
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
      sleutel: 'netbeheerder_register',
      bron: 'netbeheerder_register',
      dataset: NETBEHEERDERREGISTER,
      entiteiten: { pad: 'per_gemeente' },
      tempo: { per_minuut: 60, capaciteit: 5 },
      ophalen: uitBestand(NETBEHEERDERREGISTER),
      ophaalwijze: OPHAALSOORT.BESTAND,
      valideren: valideerNetbeheerderregister,
    },
    /* DRIE TAKEN DIE EEN ARRAY OF EEN PLAT GETAL PER SLEUTEL DRAGEN. De
       entiteitsdetectie kan beide — `detectie.mjs::entiteitenUit()` neemt een
       object waarvan de sleutels de id's zijn, of een array mét `sleutelveld`.
       Zonder `sleutelveld` gooit hij, en dat is juist: een array zonder
       sleutel kan nooit een verdwenen entiteit melden. */
    locatieserver_gemeenten: {
      sleutel: 'locatieserver_gemeenten',
      bron: 'pdok_locatieserver',
      dataset: GEMEENTELIJST,
      entiteiten: { pad: 'gemeenten', sleutelveld: 'gemeentecode' },
      tempo: { per_minuut: 30, capaciteit: 3 },
      ophalen: uitBestand(GEMEENTELIJST),
      ophaalwijze: OPHAALSOORT.BESTAND,
      valideren: valideerGemeentelijst,
    },
    cbs_vestigingen: {
      sleutel: 'cbs_vestigingen',
      bron: 'cbs',
      dataset: VESTIGINGENREGISTER,
      entiteiten: { pad: 'per_gemeente' },
      tempo: { per_minuut: 30, capaciteit: 3 },
      ophalen: uitBestand(VESTIGINGENREGISTER),
      ophaalwijze: OPHAALSOORT.BESTAND,
      valideren: valideerVestigingen,
    },
    cbs_bedrijfstakken: {
      sleutel: 'cbs_bedrijfstakken',
      bron: 'cbs',
      dataset: BEDRIJFSTAKKENREGISTER,
      entiteiten: { pad: 'per_gemeente' },
      tempo: { per_minuut: 30, capaciteit: 3 },
      ophalen: uitBestand(BEDRIJFSTAKKENREGISTER),
      ophaalwijze: OPHAALSOORT.BESTAND,
      valideren: valideerBedrijfstakken,
    },
    projecten_eigen: {
      sleutel: 'projecten_eigen',
      bron: 'projecten_eigen',
      dataset: PROJECTENREGISTER,
      entiteiten: { pad: 'projecten', sleutelveld: 'slug' },
      tempo: { per_minuut: 60, capaciteit: 5 },
      ophalen: uitBestand(PROJECTENREGISTER),
      ophaalwijze: OPHAALSOORT.BESTAND,
      valideren: valideerProjecten,
    },
    /* DE DRIE NIEUWE, zie de kop hierboven. Het regelingenregister staat onder
       `koop_sru` en niet onder `rvo_subsidies`, en dat is uit het bestand
       gelezen: `_bron_lokaal` noemt "KOOP SRU (officiële publicaties)" als de
       route waarlangs deze kopie wordt ververst, `_bron` noemt RVO als de
       inhoudelijke herkomst. Twee taken op één dataset zouden dezelfde
       wijziging twee keer detecteren en elke geraakte rapportage twee keer
       herberekenen. */
    koop_sru_regelingen: {
      sleutel: 'koop_sru_regelingen',
      bron: 'koop_sru',
      dataset: REGELINGENREGISTER,
      entiteiten: { pad: 'regelingen', sleutelveld: 'sleutel' },
      tempo: { per_minuut: 30, capaciteit: 3 },
      ophalen: uitBestand(REGELINGENREGISTER),
      ophaalwijze: OPHAALSOORT.BESTAND,
      valideren: valideerRegelingen,
    },
    rvo_prijsstaffels: {
      sleutel: 'rvo_prijsstaffels',
      bron: 'rvo_subsidies',
      dataset: PRIJSSTAFFELS,
      entiteiten: { pad: 'posten', sleutelveld: 'sleutel' },
      tempo: { per_minuut: 30, capaciteit: 3 },
      ophalen: uitBestand(PRIJSSTAFFELS),
      ophaalwijze: OPHAALSOORT.BESTAND,
      valideren: valideerPrijsstaffels,
    },
    /* DE TERREINGRENZEN EN DE PANDEN, SINDS 8 DECEMBER 2026. §8 van de elfde
       opdracht vraagt actualisatiefrequenties per bron, en deze twee lagen
       hangen aan twee verschillende bronnen met twee verschillende ritmes:
       IBIS ververst per peiljaar, de BAG dagelijks.

       DE TAKEN HALEN NIET ZELF OP (`OPHAALSOORT.BESTAND`), net als de andere
       registertaken: de planner leest het bestand dat `haal-terreingrenzen.mjs`
       en `haal-panden.mjs` schrijven en meet of het nog klopt. Zonder deze twee
       taken stond bron `pdok_bag_wfs` op AAN_TE_SLUITEN — gemeten door
       scripts/sync/scheduler/test/naleving.test.mjs: "deze bron raakt 5
       module(s) en heeft 1 gecommit register(s) en toch geen taak. Dat is een
       gat." */
    terreingrenzen: {
      sleutel: 'terreingrenzen',
      bron: 'ibis',
      dataset: TERREINGRENZEN,
      entiteiten: { pad: 'per_gemeente' },
      tempo: { per_minuut: 30, capaciteit: 3 },
      ophalen: uitBestand(TERREINGRENZEN),
      ophaalwijze: OPHAALSOORT.BESTAND,
      valideren: valideerTerreingrenzen,
    },
    terreinpanden: {
      sleutel: 'terreinpanden',
      bron: 'pdok_bag_wfs',
      dataset: TERREINPANDEN,
      entiteiten: { pad: 'per_gemeente' },
      tempo: { per_minuut: 30, capaciteit: 3 },
      ophalen: uitBestand(TERREINPANDEN),
      ophaalwijze: OPHAALSOORT.BESTAND,
      valideren: valideerTerreinpanden,
    },
    ibis_terreinen: {
      sleutel: 'ibis_terreinen',
      bron: 'rvo_subsidies',
      dataset: TERREINENREGISTER,
      entiteiten: { pad: 'per_gemeente' },
      tempo: { per_minuut: 30, capaciteit: 3 },
      ophalen: uitBestand(TERREINENREGISTER),
      ophaalwijze: OPHAALSOORT.BESTAND,
      valideren: valideerTerreinen,
    },
    /* HET IBIS-KENMERKENREGISTER, EN WAAROM HET ER OP 5 DECEMBER 2026 BIJ IS
       GEKOMEN. `aansluiting()` zette bron `ibis` op GEEN_AFNEMER met de grond
       "1 register, maar geen module die ze leest". Die grond is nagemeten en
       ONJUIST: de afnemervraag stond op de RAPPORTAGEMODULES van de graaf, en
       `laadTerreinregister()` is geen rapportagemodule maar een gewone loader.
       Hij leest dit bestand wel — `readFileSync` op `KENMERKENPAD` — en draagt
       een terugval voor het geval het er niet staat. Onder §10 ("alle
       operationele databronnen MET EEN DAADWERKELIJKE AFNEMER") is dit dus geen
       ongebruikte bron maar een aan te sluiten bron, en dit is zijn taak.
       GEEN NIEUWE VALIDATIE: `valideerTerreinen` keurt dit bestand zonder
       aanpassing goed — gemeten 338 gemeenten, 3.646 terreinen, 2 peiljaren,
       CC-0 — want beide registers dragen `per_gemeente`, `peiljaren`,
       `licentie` en `gemeenten_met_terrein`. §1 verbiedt een nieuwe component
       waar een bestaande volstaat. */
    ibis_kenmerken: {
      sleutel: 'ibis_kenmerken',
      bron: 'ibis',
      dataset: IBISKENMERKEN,
      entiteiten: { pad: 'per_gemeente' },
      tempo: { per_minuut: 30, capaciteit: 3 },
      ophalen: uitBestand(IBISKENMERKEN),
      ophaalwijze: OPHAALSOORT.BESTAND,
      valideren: valideerTerreinen,
    },
    /* ======================================================================
       DE VIER BRONNEN MET EEN KLOK EN ZONDER BULKROUTE — G-f8af5d27
       ----------------------------------------------------------------------
       Zie `capaciteitstaak()` en `contracttaak()` onderaan dit bestand voor
       wat er per taak wordt opgehaald en waarom dat bij deze vier iets anders
       is dan bij de tien hierboven.
       ================================================================== */
    capaciteit_voorraad: capaciteitstaak({ echtOphalen, werkmap }),
    ...Object.fromEntries(Object.keys(CONTRACTVELDEN)
      .map((bron) => [`contract_${bron}`, contracttaak(bron, { echtOphalen })])),
  };
}

/* ============================================================================
   DE CAPACITEITSTAAK — EEN WERKKOPIE IN PLAATS VAN EEN REGISTER
   ----------------------------------------------------------------------------
   DE TAAK ZELF KOMT UIT `scripts/rapport/capaciteit/voorraad.mjs` en wordt
   hier niet nagebouwd; wat deze functie doet is haar in de VORM zetten die
   `verwerkBron()` leest. Dat is nodig en het is geen smaakkwestie — gemeten op
   de twee aanroepen in scheduler.mjs:

     · `def.ophalen({ tempo })` wordt AANGEROEPEN; `CAPACITEITSTAAK.ophalen` is
       een fabriek die `{ werkmap }` neemt en een ophaalfunctie TERUGGEEFT.
     · `def.valideren(op.waarde)` krijgt de WAARDE; `CAPACITEITSTAAK.valideren`
       verwacht het hele ophaalobject (`uit.waarde`) en geeft `{ok, waarom}`
       terug waar `verwacht wordt {ok, fouten, gemeten}` — `val.fouten.join()`
       zou op `undefined` stuklopen en de hele cyclus laten gooien.

   Die twee naden worden hier gesloten en NIET in voorraad.mjs: dat bestand
   hoort bij een andere werkstroom en §5 verbiedt het weghalen van bestaand
   gedrag. De validatieregels zelf worden hergebruikt.

   DE DROGE MODUS HAALT NIETS OP, EN DAT IS DE KERN VAN DEZE TAAK. Eén echte
   verversing kost zeven verzoeken en haalt een bestand van 47 MB; dat mag niet
   gebeuren omdat iemand een droge cyclus start of `grondleg` draait. Zonder
   `echtOphalen` rapporteert deze taak daarom de VOORRAADSTAND — VERS,
   VEROUDERD of ONTBREEKT, met de ouderdom erbij. Dat is drietallig en geen
   verzinsel: een ontbrekende werkkopie is iets anders dan een verouderde.

   EEN ONTBREKENDE OF VEROUDERDE VOORRAAD IS GEEN VALIDATIEFOUT. Dat is een
   FEIT over de gegevens en geen defect in de code; afkeuren zou elke droge
   cyclus in deze repository rood maken voor iets wat met één opdracht wordt
   verholpen. De stand reist mee in de versie, dus meldt de wijzigingsdetectie
   van de scheduler het moment waarop zij van VERS naar VEROUDERD gaat, en
   draagt het dashboard de reden. WAT WEL WORDT AFGEKEURD is een voorraad die
   zich vers noemt en leeg is — dezelfde grond die `CAPACITEITSTAAK.valideren`
   al had: een verse meetdatum boven oude of lege gegevens is de gevaarlijkste
   uitkomst van deze hele laag.
   ========================================================================== */
export function capaciteitstaak({ echtOphalen = false, werkmap = null } = {}) {
  return {
    sleutel: CAPACITEITSTAAK.sleutel,
    bron: CAPACITEITSTAAK.bron,
    /* GEEN `dataset` EN GEEN `entiteiten`. Er is geen gecommit bestand dat
       deze taak bijwerkt — de voorraad staat in een genegeerde werkmap — en
       `entiteitenUit()` zou op een envelop zonder entiteiten gooien. */
    tempo: CAPACITEITSTAAK.tempo,
    actualisatie_dagen: CAPACITEIT_DAGEN,
    ophaalwijze: echtOphalen ? OPHAALSOORT.EXTERN : OPHAALSOORT.WERKKOPIE,
    ophalen: echtOphalen
      ? CAPACITEITSTAAK.ophalen({ werkmap })
      : async () => {
        const stand = voorraadstand({ werkmap });
        return {
          waarde: {
            _wat: 'De STAND van de capaciteitsvoorraad. Er is niets opgehaald.',
            soort: 'STAND',
            stand: stand.stand,
            ouderdom_dagen: stand.ouderdom_dagen,
            max_dagen: stand.max_dagen,
            gemeten_op: stand.gemeten_op || null,
            bronversie: stand.bronversie || null,
            waarom: stand.waarom
              || `de werkkopie is ${stand.ouderdom_dagen} dag(en) oud en daarmee binnen zijn `
                + `houdbaarheid van ${stand.max_dagen} dag`,
            opdracht: stand.opdracht || null,
          },
          verzoeken: 0,
          soort: OPHAALSOORT.WERKKOPIE,
          herkomst: 'scripts/rapport/capaciteit/voorraad.mjs (werkkopie, geen opvraging)',
        };
      },
    valideren: (waarde) => {
      /* DE DROGE STAND. Drie standen, en geen ervan is een fout. */
      if (waarde?.soort === 'STAND') {
        const fouten = [];
        if (!Object.values(VOORRAADSTAND).includes(waarde.stand)) {
          fouten.push(`'${waarde.stand}' is geen bekende voorraadstand; bekend zijn `
            + `${Object.values(VOORRAADSTAND).join(', ')}`);
        }
        /* EEN VOORRAAD DIE ZICH VERS NOEMT EN GEEN BRONVERSIE DRAAGT. Zonder
           bronversie is een bewaarde kopie niet met een verse te vergelijken en
           kan de invalidatielaag niet zien dat er iets is veranderd. */
        if (waarde.stand === VOORRAADSTAND.VERS && !waarde.bronversie) {
          fouten.push('de voorraad heet VERS en draagt geen bronversie; dan is zij niet met een '
            + 'verse kopie te vergelijken');
        }
        return uitkomst(fouten, {
          stand: waarde.stand,
          ouderdom_dagen: waarde.ouderdom_dagen,
          max_dagen: waarde.max_dagen,
          bronversie: waarde.bronversie || null,
        });
      }
      /* DE ECHTE VERVERSING. De regels komen uit `CAPACITEITSTAAK.valideren`
         en worden hier alleen in de vorm van dit register gezet: die functie
         leest `uit.waarde`, deze krijgt de waarde zelf. */
      const u = CAPACITEITSTAAK.valideren({ waarde });
      return uitkomst(u.ok ? [] : [u.waarom], {
        pad: waarde?.pad ?? null,
        bronversie: waarde?.bronversie ?? null,
        gemeten_op: waarde?.gemeten_op ?? null,
        bytes: waarde?.bytes ?? null,
      });
    },
  };
}

/* ============================================================================
   DE CONTRACTTAAK — EEN CONTRACT IN PLAATS VAN EEN REGISTER
   ----------------------------------------------------------------------------
   `pdok_bag_wfs`, `drie_d_bag` en `pvgis` worden PER AANVRAAG bevraagd en
   hebben geen bestand om te verversen. Wat er bij hen WEL verandert, is het
   contract: welke velden zij teruggeven en of die nog gevuld zijn. Zie de kop
   van `bronproef.mjs` voor de drie gemeten vallen waarom dat ertoe doet — elk
   van de drie gaf of geeft een antwoord met HTTP 200 en een lege module
   erachter.

   DE DROGE MODUS KOST NUL VERZOEKEN en meet de EIGEN adapterketen tegen het
   netwerksurrogaat; de echte modus kost één of twee verzoeken per dertig dagen
   op het eigen vestigingsadres. Welke van de twee het was, staat in de versie
   (`soort: ECHT | SYNTHETISCH`) met de reden erbij, zodat een groene droge
   ronde nooit als bronmeting kan worden gelezen.

   DE FREQUENTIE KOMT UIT HET BRONREGISTER en staat hier niet: `nogActueel()`
   in scheduler.mjs leest `.actualisatie.dagen` van de BRON, en dat is bij deze
   drie 30 dagen met grond BELEID.
   ========================================================================== */
export function contracttaak(bron, { echtOphalen = false, object = null } = {}) {
  return {
    sleutel: `contract_${bron}`,
    bron,
    /* Geen `dataset` en geen `entiteiten`: zie de capaciteitstaak hierboven. */
    tempo: { per_minuut: 6, capaciteit: 2 },
    ophaalwijze: echtOphalen ? OPHAALSOORT.EXTERN : OPHAALSOORT.SYNTHETISCH,
    ophalen: async () => contractproef(bron, { echt: echtOphalen, object }),
    valideren: valideerContractproef,
  };
}

/* ============================================================================
   DE AANSLUITSTAND PER BRON — §35's EERSTE EIS, MET EEN REDEN PER BRON
   ----------------------------------------------------------------------------
   §35 vraagt ALLE operationele databronnen op het centrale synchronisatiemodel.
   Dat getal stond in de acceptatie als "5 van de 25" met een namenlijst erbij,
   en een namenlijst is geen reden. Deze functie LEIDT de stand per bron af uit
   het register, de graaf en de omgeving, zodat zij meebeweegt in plaats van te
   verouderen: komt er een sleutel in de omgeving, dan verschuift die bron van
   GEEN_SLEUTEL naar AAN_TE_SLUITEN zonder dat hier iets wordt bijgewerkt.

   DE ZES GRONDEN, en elke bron krijgt de EERSTE die op hem past:
     AANGESLOTEN       er is een taak, en welke staat erbij
     UITGESCHAKELD     het register zet hem vast op UITGESCHAKELD; een geslaagde
                       synchronisatie wordt dan door `meldGeslaagd()` geweigerd
     GEEN_SLEUTEL      de bron vraagt een geheim dat niet in de omgeving staat
     BETAALD           de bron kost geld; §5 sluit betaalde aankopen uit
     GEEN_BULKROUTE    er is wél een adapter maar geen register: zo'n bron wordt
                       PER AANVRAAG bevraagd. Periodiek synchroniseren zou een
                       ronde verzoeken kosten voor een bestand dat niet bestaat
     GEEN_AFNEMER      geen module en geen adapter leest deze bron in deze
                       repository; er valt niets om als hij niet wordt ververst
     AAN_TE_SLUITEN    een module ÉN een gecommit register ÉN geen taak. Dat is
                       een echt gat en geen reden; het hoort nul te zijn en de
                       poort ernaast eist dat ook. Deze stand bestaat zodat een
                       register dat er later bijkomt niet stil buiten de
                       synchronisatie valt

   DE VOLGORDE IS GEMETEN EN NIET WILLEKEURIG. De adaptervraag staat vóór de
   registervraag, want `bouwGraaf()` hangt aan `pdok_bag_wfs` 358 datasets: dat
   zijn de gebiedsprofielen die hem NOEMEN, en geen register van de bron zelf.
   Stond de registervraag eerst, dan las die bron als "module zonder register"
   met een reden die niet klopt. Hoeveel van die datasets werkelijk door een
   script worden geschreven, staat daarom in de reden zelf.
   ========================================================================== */

export const AANSLUITING = {
  AANGESLOTEN: 'AANGESLOTEN',
  UITGESCHAKELD: 'UITGESCHAKELD',
  GEEN_SLEUTEL: 'GEEN_SLEUTEL',
  BETAALD: 'BETAALD',
  GEEN_BULKROUTE: 'GEEN_BULKROUTE',
  GEEN_AFNEMER: 'GEEN_AFNEMER',
  AAN_TE_SLUITEN: 'AAN_TE_SLUITEN',
};

/** Draagt dit kostenveld een bedrag boven nul? */
function kostGeld(kosten) {
  const t = String(kosten ?? '');
  if (/^\s*€\s*0\b/.test(t)) return false;
  return /€\s*([1-9]|0[.,]\d*[1-9])/.test(t);
}

/**
 * Per bron: is hij aangesloten, en zo niet, waarom niet?
 *
 * @param {object} opties.register   BRONREGISTER (injecteerbaar voor een toets)
 * @param {object} opties.graaf      `bouwGraaf()`, voor modules en datasets
 * @param {object} opties.omgeving   `process.env`, voor de geheimen
 */
export function aansluiting({ register, graaf = null, taken = null, omgeving = process.env } = {}) {
  const reg = taken || taakregister();
  const perBron = new Map();
  for (const [sleutel, def] of Object.entries(reg)) {
    if (!perBron.has(def.bron)) perBron.set(def.bron, []);
    perBron.get(def.bron).push(sleutel);
  }
  const rijen = [];
  for (const [sleutel, b] of Object.entries(register)) {
    const info = graaf?.bronnen?.get(sleutel) || null;
    const modules = (info?.modules || []).map((m) => m.module);
    const datasets = info?.datasets || [];
    const adapters = (info?.adapters || []).map((a) => a.functie);
    /* EEN REGISTER VAN DE BRON TEGENOVER ONZE EIGEN AFGELEIDE. `bouwGraaf()`
       hangt elke dataset aan elke bron die erin wordt GENOEMD, en een
       gebiedsprofiel noemt PDOK BAG WFS, 3DBAG en het CBS. Daardoor draagt
       `pdok_bag_wfs` 358 datasets die alle 358 ONZE eigen profielen zijn — geen
       register van die bron, maar afnemers ervan. De grens komt uit de
       profielenlaag zelf (`WORTEL` van gebiedsprofielen/opslag.mjs) en niet uit
       een pad dat hier is opgeschreven, zodat zij meeverhuist als die laag
       verhuist. Zonder dit onderscheid stond `netbeheerder_register` zonder
       taak op GEEN_BULKROUTE terwijl hij een echt register heeft — gemeten in
       de negatieve proef van test/aansluiting.test.mjs. */
    const eigenAfgeleiden = datasets.filter((p) => p.startsWith(`${PROFIELWORTEL}/`));
    const registers = datasets.filter((p) => !p.startsWith(`${PROFIELWORTEL}/`));
    /* Hoeveel van die datasets worden werkelijk door een script GESCHREVEN? De
       lezing zelf staat in `graaf.mjs`, want dit bestand mag niet zelf door de
       graaf lopen — zie `geschrevenDoorEenScript()` voor waarom. */
    const geschreven = geschrevenDoorEenScript(datasets, graaf).length;
    const taaksleutels = perBron.get(sleutel) || [];
    let stand;
    let waarom;
    if (taaksleutels.length) {
      stand = AANSLUITING.AANGESLOTEN;
      waarom = `taak ${taaksleutels.join(', ')}`;
    } else if (b.vaste_status === 'UITGESCHAKELD') {
      stand = AANSLUITING.UITGESCHAKELD;
      waarom = `het register zet deze bron vast op UITGESCHAKELD: ${b.vaste_reden || 'geen reden in het register'}`;
    } else if (b.secretnaam && !omgeving[b.secretnaam]) {
      stand = AANSLUITING.GEEN_SLEUTEL;
      waarom = `deze bron leest \`${b.secretnaam}\` uit de omgeving en die staat er niet; een taak zou `
        + 'elke ronde op een ontbrekende sleutel mislukken';
    } else if (kostGeld(b.kosten)) {
      stand = AANSLUITING.BETAALD;
      waarom = `deze bron kost geld (${String(b.kosten).slice(0, 60)}); §5 sluit een betaalde aankoop uit`;
    } else if (modules.length && registers.length) {
      stand = AANSLUITING.AAN_TE_SLUITEN;
      waarom = `deze bron raakt ${modules.length} module(s) en heeft ${registers.length} gecommit `
        + `register(s) (${registers.slice(0, 3).join(', ')}), en toch geen taak. Dat is een gat: er is `
        + 'iets te synchroniseren én iets dat omvalt als het niet gebeurt';
    } else if (adapters.length || b.adapter) {
      stand = AANSLUITING.GEEN_BULKROUTE;
      waarom = `deze bron wordt PER AANVRAAG bevraagd (${(adapters.length ? adapters : [b.adapter]).join(', ')}); `
        + `van de ${datasets.length} dataset(s) die de graaf aan deze bron hangt is er 0 een register `
        + `van de bron zelf — ${eigenAfgeleiden.length} zijn onze eigen gebiedsprofielen die hem NOEMEN `
        + `en ${geschreven} wordt door een script geschreven. Er is daarmee geen bestand om periodiek `
        + 'te verversen, en per aanvraag ophalen doet de adapter al';
    } else if (!modules.length && !datasets.length) {
      stand = AANSLUITING.GEEN_AFNEMER;
      waarom = 'geen module, geen adapter en geen gecommit register lezen deze bron in deze '
        + 'repository; er valt niets om als hij niet wordt ververst';
    } else if (!modules.length) {
      stand = AANSLUITING.GEEN_AFNEMER;
      waarom = `deze bron heeft ${datasets.length} register(s) maar geen module die ze leest; `
        + 'synchroniseren levert geen onderdeel op dat omvalt';
    } else {
      stand = AANSLUITING.GEEN_BULKROUTE;
      waarom = `deze bron raakt ${modules.length} module(s) maar heeft geen register van zichzelf `
        + `(${datasets.length} dataset(s) in de graaf, waarvan ${eigenAfgeleiden.length} onze eigen `
        + 'gebiedsprofielen) en geen adapter; hoe hij wordt opgehaald is in deze repository niet gemeten';
    }
    /* `registers` EN `eigen_afgeleiden` STAAN IN DE RIJ en niet alleen in de
       grondtekst, want `naleving.mjs` heeft precies dit onderscheid nodig.
       `datasets` alleen is daar onbruikbaar: `pdok_bag_wfs` draagt er 358 en
       alle 358 zijn ONZE gebiedsprofielen die hem noemen, geen register van de
       bron. Een naleving die op `datasets` test, zet die bron op NIET GEMETEN
       terwijl zijn vier adapters gemeten zijn — dat is hier gebeurd voordat
       deze twee velden bestonden. */
    rijen.push({
      bron: sleutel, naam: b.naam, stand, waarom, taaksleutels,
      modules: modules.length, datasets: datasets.length,
      registers: registers.length, eigen_afgeleiden: eigenAfgeleiden.length,
      adapters: adapters.length,
    });
  }
  const perStand = {};
  for (const r of rijen) perStand[r.stand] = (perStand[r.stand] || 0) + 1;
  return {
    bronnen: rijen.length,
    aangesloten: rijen.filter((r) => r.stand === AANSLUITING.AANGESLOTEN).length,
    taken: Object.keys(reg).length,
    per_stand: perStand,
    /* GEEN ENKELE BRON ZONDER GROND. Dit getal hoort nul te zijn; staat er iets
       anders, dan draagt deze functie een geval dat zij niet kent. */
    zonder_grond: rijen.filter((r) => !r.stand || !r.waarom).length,
    rijen: rijen.sort((a, b2) => a.bron.localeCompare(b2.bron)),
  };
}

/**
 * De taaksleutel van een ingang, met een eerlijke terugval.
 *
 * `def.sleutel || def.bron` en niet alleen `def.sleutel`: een register dat in
 * een toets met de hand wordt gebouwd — en dat doen de bestaande toetsen —
 * draagt geen `sleutel`, en dan is de bronsleutel de juiste identiteit. Zonder
 * deze terugval zou elke bestaande toets een `undefined` als padnaam krijgen.
 */
export function taaksleutelVan(def) {
  return def?.sleutel || def?.bron;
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
