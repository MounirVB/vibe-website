/* ============================================================================
   CAP-01 — DE ACCEPTATIEPOORT OP HET LETTERLIJKE CRITERIUM
   ----------------------------------------------------------------------------
   `docs/strategisch-dossier/requirements.mjs` zet bij CAP-01 één
   acceptatiecriterium, en het bestaat uit twee verboden:

     A  geen individuele aansluitcapaciteit uit gebiedscongestie
     B  regionale en landelijke netvlakken nooit samengevoegd

   WAT ER AL WAS, EN WAAROM DAT GEEN ACCEPTATIE WAS. Verbod A stond als
   STRUCTUUR in `model.mjs` (`VERBODEN_VELDEN`, `toetsGeenAansluituitspraak`)
   en werd afgedwongen op ÉÉN van de twee ingangen van deze laag:
   `gebiedsstatusVoorPostcode()`. Verbod B stond als regel in de koppen en werd
   per onderdeel getoetst op handgemaakte invoer. Wat niemand mat, is wat het
   criterium werkelijk vraagt: dat de twee verboden gelden voor ELKE uitgang
   waarmee deze laag een afnemer bereikt.

   DAT WERD GEMETEN, EN ÉÉN UITGANG VIEL OM — zie de kop bij
   `dragendeNetvlakken()` in index.mjs. `machineleesbareStand()` greep de
   gebiedsnaam en de meetdatum POSITIONEEL (`netvlakken[0]`) en schreef zo op
   6441CV het knelpunt van TenneT toe aan het gebied en de meetdatum van de
   regionale netbeheerder, die daar juist geen beperking meldt. Drie
   rapportmodules drukken die zin af en de portefeuilletelling telt panden
   onder die naam. Deze poort is de meting die dat vindt en vastlegt.

   ─────────────────── DRIE DINGEN DIE DEZE POORT NIET DOET ───────────────────
   1. ZIJ LEEST HAAR EIGEN BESCHRIJVING NIET. Er wordt geen enkele bron als
      tekst ingelezen en geen kop afgezocht; elke uitslag komt uit een AANROEP
      van de productieroute en een eigenschap van wat die teruggeeft.
   2. ZIJ PINT GEEN AANTAL EN GEEN VINDPLAATS. De uitgangen worden opgesomd
      door ze te bouwen, niet door een getal te vergelijken; een negende
      uitgang hoort hier bij te komen zonder dat er iets omvalt.
   3. ZIJ HERBOUWT DE IMPLEMENTATIE NIET. B1 gebruikt alleen
      `KLEURNAAM_BEPERKEND` — een tabel die de bron publiceert — en B2 is een
      permutatieproef: dezelfde cellen in omgekeerde volgorde moeten dezelfde
      stand geven. Geen van beide weet hoe `machineleesbareStand()` werkt, en
      beide waren rood vóór de reparatie.

   ────────────────────────── DRIETALLIG, MET OPZET ───────────────────────────
   Elke uitslag is `true`, `false` of `null`, waar `null` NIET GEMETEN
   betekent — een uitgang die op deze invoer niet tot stand komt, is geen
   geslaagde uitgang. `oordeel` is alleen `true` wanneer geen enkele uitslag
   `false` of `null` is.

   Draaien:
     node scripts/rapport/capaciteit/acceptatie.mjs [--json]

   De poort draait in elke werkboom: is er geen echte capaciteitsvoorraad
   (`.sync/` staat in .gitignore), dan valt zij terug op de GEMARKEERDE
   acceptatievoorraad uit `acceptatievoorraad.mjs` en zegt in `bron` welke van
   de twee zij heeft gebruikt.
   ========================================================================== */
import { fileURLToPath } from 'node:url';

import { STATUS } from '../bronnen.mjs';
import {
  gebiedsstatusVoorPostcode, gebiedsstatusVoorGemeente,
  machineleesbareStand, congestiespreiding, rapportblok,
  KLEURNAAM_BEPERKEND,
} from './index.mjs';
import { NIVEAU, toetsGeenAansluituitspraak } from './model.mjs';
import { bestandenUitVoorraad } from './voorraad.mjs';
import { acceptatievoorraad } from './acceptatievoorraad.mjs';

/** Het criterium, letterlijk uit de matrix, in zijn twee helften. */
export const CRITERIUM = Object.freeze({
  A: 'geen individuele aansluitcapaciteit uit gebiedscongestie',
  B: 'regionale en landelijke netvlakken nooit samengevoegd',
});

/** De invarianten, met de helft waar elk bij hoort. */
export const INVARIANTEN = Object.freeze({
  A1: Object.freeze({
    helft: 'A',
    wat: 'geen enkele uitgang draagt een sleutel die als uitspraak over een individuele aansluiting leest',
  }),
  A2: Object.freeze({
    helft: 'A',
    wat: 'elke waarde met een eenheid draagt een GEBIEDSniveau; AANSLUITING bestaat niet als niveau',
  }),
  B1: Object.freeze({
    helft: 'B',
    wat: 'een genoemd gebied hoort bij een netvlak dat de uitkomst werkelijk draagt',
  }),
  B2: Object.freeze({
    helft: 'B',
    wat: 'de uitkomst verandert niet wanneer de netvlakken in omgekeerde volgorde staan',
  }),
  B3: Object.freeze({
    helft: 'B',
    wat: 'de twee netvlakken blijven in elke uitgang afzonderlijk opvraagbaar',
  }),
});

/* ------------------------------------------------------------------ helpers */

/** Elke waarde met een `eenheid`, waar zij ook ligt. */
function waardenMetEenheid(obj, pad = '', uit = []) {
  if (obj === null || typeof obj !== 'object') return uit;
  if (Array.isArray(obj)) {
    obj.forEach((v, i) => waardenMetEenheid(v, `${pad}[${i}]`, uit));
    return uit;
  }
  if (typeof obj.eenheid === 'string' && obj.eenheid) uit.push({ pad, waarde: obj });
  for (const [k, v] of Object.entries(obj)) waardenMetEenheid(v, pad ? `${pad}.${k}` : k, uit);
  return uit;
}

/** De netvlakcellen van een postcoderesultaat, per richting. */
function cellenPerRichting(waarde) {
  const uit = {};
  for (const [richting, blok] of Object.entries(waarde?.per_richting || {})) {
    uit[richting] = (blok?.netvlakken || []).filter((c) => c && c.netvlak);
  }
  return uit;
}

/** Hetzelfde resultaat met de netvlakken van elke richting omgedraaid. */
function metOmgekeerdeNetvlakken(omhulsel) {
  const w = omhulsel?.waarde;
  if (!w?.per_richting) return omhulsel;
  const per_richting = {};
  for (const [richting, blok] of Object.entries(w.per_richting)) {
    per_richting[richting] = { ...blok, netvlakken: [...(blok?.netvlakken || [])].reverse() };
  }
  return { ...omhulsel, waarde: { ...w, per_richting } };
}

/* ------------------------------------------------------- de vijf invarianten */

/** A1 — geen verboden sleutel, op elk niveau, ook diep in een lijst. */
export function meetA1(uitgang) {
  const t = toetsGeenAansluituitspraak(uitgang);
  return {
    uitslag: t.ok,
    bevinding: t.ok ? null : t.bevindingen.map((b) => `${b.pad}: ${b.waarom}`).join('; '),
  };
}

/**
 * A2 — elke waarde met een eenheid staat op een gebiedsniveau.
 *
 * `null` wanneer deze uitgang geen enkele waarde met een eenheid draagt: dan is
 * er niets gemeten, en dat is geen geslaagde meting.
 */
export function meetA2(uitgang) {
  const w = waardenMetEenheid(uitgang);
  if (!w.length) return { uitslag: null, bevinding: 'deze uitgang draagt geen waarde met een eenheid' };
  const fout = w.filter((x) => !Object.values(NIVEAU).includes(x.waarde.niveau));
  return {
    uitslag: fout.length === 0,
    bevinding: fout.length
      ? fout.map((x) => `${x.pad} draagt niveau ${JSON.stringify(x.waarde.niveau)}`).join('; ')
      : null,
  };
}

/**
 * B1 — het genoemde gebied hoort bij een netvlak dat de uitkomst draagt.
 *
 * DE ENIGE TABEL DIE HIER WORDT GEBRUIKT IS `KLEURNAAM_BEPERKEND`, en die
 * publiceert de bron. Zodra een richting op `beperkt === true` staat, moet een
 * genoemd gebied bij een netvlak horen dat in minstens één richting een
 * BEPERKENDE kleur draagt — anders schrijft de uitkomst het knelpunt van het
 * ene netvlak toe aan het gebied van het andere.
 *
 * @param {object|null} stand  de uitkomst van `machineleesbareStand()`
 * @param {object} cellen      de netvlakcellen per richting uit de route
 */
export function meetB1(stand, cellen) {
  if (!stand || stand.vorm !== 'PER_RICHTING') {
    return { uitslag: null, bevinding: 'geen stand per richting om te attribueren' };
  }
  const knelt = stand.beperkt_afname === true || stand.beperkt_teruglevering === true;
  if (!knelt) {
    return {
      uitslag: null,
      bevinding: 'geen richting staat op beperkt; er is geen knelpunt om toe te schrijven',
    };
  }
  if (!stand.gebied) {
    /* Geen naam noemen is een geldige uitkomst — zij schrijft niets toe. Dan
       hoort er wel een reden te staan, anders leest de leegte als "onbekend". */
    return {
      uitslag: Boolean(stand.gebied_waarom),
      bevinding: stand.gebied_waarom
        ? null
        : 'de stand noemt geen gebied en zegt niet waarom; dan leest de leegte als een meetgat',
    };
  }
  const beperkendeNamen = new Set();
  for (const lijst of Object.values(cellen)) {
    for (const c of lijst) {
      if (KLEURNAAM_BEPERKEND.has(c.status?.kleur) && c.gebied_naam) beperkendeNamen.add(c.gebied_naam);
    }
  }
  const ok = beperkendeNamen.has(stand.gebied);
  return {
    uitslag: ok,
    bevinding: ok ? null
      : `de stand noemt gebied '${stand.gebied}' bij een beperking, en dat gebied hoort bij geen `
        + `netvlak met een beperkende kleur (die zijn: ${[...beperkendeNamen].join(' / ') || 'geen'})`,
  };
}

/** B2 — de permutatieproef: omgekeerde celvolgorde, dezelfde stand. */
export function meetB2(omhulsel) {
  const a = machineleesbareStand(omhulsel);
  const b = machineleesbareStand(metOmgekeerdeNetvlakken(omhulsel));
  if (!a || a.vorm !== 'PER_RICHTING') {
    return { uitslag: null, bevinding: 'geen stand per richting om te permuteren' };
  }
  const afwijkend = [];
  for (const sleutel of ['beperkt_afname', 'beperkt_teruglevering', 'gebied', 'vernieuwd_op']) {
    if (a[sleutel] !== b[sleutel]) afwijkend.push(`${sleutel}: ${JSON.stringify(a[sleutel])} → ${JSON.stringify(b[sleutel])}`);
  }
  for (const richting of ['afname', 'teruglevering']) {
    const va = JSON.stringify(Object.entries(a[richting] || {}).sort());
    const vb = JSON.stringify(Object.entries(b[richting] || {}).sort());
    if (va !== vb) afwijkend.push(`${richting}: ${va} → ${vb}`);
  }
  return {
    uitslag: afwijkend.length === 0,
    bevinding: afwijkend.length
      ? `de uitkomst hangt van de VOLGORDE van de netvlakken af — ${afwijkend.join('; ')}`
      : null,
  };
}

/**
 * B3 — de twee netvlakken blijven afzonderlijk opvraagbaar.
 *
 * Gemeten tegen de cellen die de route werkelijk teruggaf: elk netvlak dat
 * daarin voorkomt, hoort in de uitgang terug te vinden te zijn. Er wordt geen
 * AANTAL gepind: een derde netvlak in de bron hoort hier door te komen.
 */
export function meetB3(stand, cellen) {
  if (!stand || stand.vorm !== 'PER_RICHTING') {
    return { uitslag: null, bevinding: 'geen stand per richting om te splitsen' };
  }
  const mist = [];
  for (const [richting, lijst] of Object.entries(cellen)) {
    const sleutel = richting === 'AFNAME' ? 'afname' : 'teruglevering';
    const inStand = new Set(Object.keys(stand[sleutel] || {}));
    for (const c of lijst) {
      if (!inStand.has(c.netvlak)) mist.push(`${richting}/${c.netvlak}`);
    }
  }
  const netvlakken = new Set(Object.values(cellen).flatMap((l) => l.map((c) => c.netvlak)));
  if (netvlakken.size < 2) {
    return {
      uitslag: null,
      bevinding: `deze route gaf ${netvlakken.size} netvlak(ken); met minder dan twee valt `
        + 'samenvoeging niet te meten',
    };
  }
  return {
    uitslag: mist.length === 0,
    bevinding: mist.length ? `deze netvlakken zijn in de uitgang niet terug te vinden: ${mist.join(', ')}` : null,
  };
}

/* --------------------------------------------------------------- de meting */

/**
 * Meet beide helften over elke uitgang van de laag.
 *
 * @param {object} [opties]
 * @param {object} [opties.bestanden] de brondatabestanden; standaard de echte
 *   voorraad, en anders de gemarkeerde acceptatievoorraad
 * @param {string[]} [opties.postcodes] de postcodes waarop de postcoderoute
 *   wordt gedraaid
 * @param {string[]} [opties.gemeenten] kale gemeentecodes van vier cijfers
 * @param {string} [opties.nu] de peildatum
 * @param {number} [opties.steekproefbudget] hoeveel verschillende
 *   netvlakcombinaties er maximaal worden doorgemeten. DIT IS EEN BUDGET EN
 *   GEEN EIS: op de gemarkeerde fixture zijn er twaalf combinaties, op de
 *   landelijke voorraad (462.935 rijen) kunnen dat duizenden zijn en dan zou
 *   één aanroep per combinatie de poort onbruikbaar langzaam maken. Niets in
 *   deze module of haar toets toetst op dit getal.
 */
export async function meet({
  bestanden = null, postcodes = null, gemeenten = null, nu = '2026-11-30',
  steekproefbudget = 60,
} = {}) {
  let bron = 'MEEGEGEVEN';
  let b = bestanden;
  if (!b) {
    b = bestandenUitVoorraad();
    bron = 'VOORRAAD';
  }
  if (!b) {
    /* DE GEMARKEERDE TERUGVAL. `acceptatievoorraad()` levert de bestanden al in
       de vorm die `bestandenUitVoorraad()` teruggeeft — geparseerde omhulsels,
       niet rijen — dus worden zij hier rechtstreeks overgenomen. Het merk reist
       mee in `bronversie`, zodat deze uitslag nooit voor de landelijke stand
       kan doorgaan. */
    const v = acceptatievoorraad();
    b = { ...v.bestanden, bronversie: v.bronversie, niet_opgehaald: v.niet_opgehaald };
    bron = 'ACCEPTATIEVOORRAAD';
  }

  /* DE POSTCODES KOMEN UIT DE VOORRAAD ZELF en staan niet in een handlijst:
     een vaste lijst loopt uit de pas met de bestanden en pint dan een
     vindplaats. Er wordt ook niet "de eerste twaalf" genomen — dat is een
     getal, en de eerste twaalf rijen van deze export zijn alle twaalf
     symmetrisch, waardoor B1 en B2 niets te vinden hadden.

     GENOMEN WORDT ÉÉN POSTCODE PER ONDERSCHEIDEN COMBINATIE van de
     regionale kleuren en het landelijke station. Dat is de dekking die
     samenvoeging kan betrappen: alleen waar de twee netvlakken VERSCHILLEN,
     maakt het uit welk van de twee de uitkomst draagt. De lijst groeit mee met
     de bron en pint dus geen aantal en geen vindplaats; postcodes zonder
     TenneT-station vallen af, want met één netvlak valt samenvoeging niet te
     meten. */
  const rijen = b.pc6?.status === STATUS.GEMETEN ? b.pc6.waarde.rijen : [];
  const perSignatuur = new Map();
  for (const r of rijen) {
    const pc = String(r.postcode || '').trim();
    const tn = String(r.tennet_id || '').trim();
    if (!pc || !tn) continue;
    const signatuur = `${r.afname}|${r.opwek}|${tn}`;
    if (!perSignatuur.has(signatuur)) perSignatuur.set(signatuur, pc);
  }
  const alleSignaturen = [...perSignatuur.values()];
  const pcs = postcodes || alleSignaturen.slice(0, steekproefbudget);
  /* De gemeenteroute draagt geen richting en geen getal; daar is één gemeente
     per onderscheiden voedingsgebiedtelling genoeg. Zelfde budget. */
  const gcs = gemeenten || [...new Set(rijen
    .map((r) => String(r.Gemeentecode || '').split(',')[0].trim())
    .filter((c) => /^\d+$/.test(c))
    .map((c) => c.padStart(4, '0')))].slice(0, Math.max(1, Math.floor(steekproefbudget / 15)));

  const uitgangen = [];
  const standen = [];

  for (const pc of pcs) {
    const route = await gebiedsstatusVoorPostcode(pc, { bestanden: b, nu });
    if (route.status !== STATUS.GEMETEN) {
      uitgangen.push({
        naam: `gebiedsstatusVoorPostcode(${pc})`,
        A1: { uitslag: null, bevinding: `de route gaf ${route.status}: ${route.waarom || ''}` },
        A2: { uitslag: null, bevinding: 'niets gemeten' },
        B1: { uitslag: null, bevinding: 'niets gemeten' },
        B2: { uitslag: null, bevinding: 'niets gemeten' },
        B3: { uitslag: null, bevinding: 'niets gemeten' },
      });
      continue;
    }
    const cellen = cellenPerRichting(route.waarde);
    const stand = machineleesbareStand(route);
    standen.push({ stand });

    uitgangen.push({
      naam: `gebiedsstatusVoorPostcode(${pc})`,
      A1: meetA1(route), A2: meetA2(route),
      B1: { uitslag: null, bevinding: 'de route zelf schrijft niets toe; dat doet de stand' },
      B2: { uitslag: null, bevinding: 'de permutatieproef hoort bij de stand' },
      B3: { uitslag: null, bevinding: 'de route IS de celmatrix; B3 meet de afgeleide vorm' },
    });
    uitgangen.push({
      naam: `machineleesbareStand(${pc})`,
      A1: meetA1(stand), A2: { uitslag: null, bevinding: 'de stand draagt met opzet geen eenheid — §11' },
      B1: meetB1(stand, cellen), B2: meetB2(route), B3: meetB3(stand, cellen),
    });
    const blok = rapportblok(route);
    uitgangen.push({
      naam: `rapportblok(${pc})`,
      A1: meetA1(blok), A2: { uitslag: null, bevinding: 'een blok draagt opgemaakte tekst, geen waardeobjecten' },
      B1: { uitslag: null, bevinding: 'een blok schrijft niets toe; het drukt de celmatrix af' },
      B2: { uitslag: null, bevinding: 'de permutatieproef hoort bij de stand' },
      B3: blokPerNetvlak(blok, cellen),
    });
  }

  for (const gc of gcs) {
    const route = await gebiedsstatusVoorGemeente(gc, { bestanden: b });
    uitgangen.push({
      naam: `gebiedsstatusVoorGemeente(${gc})`,
      A1: meetA1(route),
      A2: { uitslag: null, bevinding: 'de gemeentevorm draagt met opzet geen getallen — §10' },
      B1: { uitslag: null, bevinding: 'de gemeentevorm kiest geen gebied en schrijft dus niets toe' },
      B2: { uitslag: null, bevinding: 'de gemeentevorm draagt geen richting' },
      B3: { uitslag: null, bevinding: 'de gemeentevorm draagt geen richting' },
    });
  }

  if (standen.length) {
    const spreiding = congestiespreiding(standen);
    uitgangen.push({
      naam: 'congestiespreiding(portefeuille)',
      A1: meetA1(spreiding),
      A2: { uitslag: null, bevinding: 'de spreiding telt panden en draagt geen eenheid — §11' },
      B1: { uitslag: null, bevinding: 'de spreiding telt en schrijft niets toe' },
      B2: { uitslag: null, bevinding: 'de permutatieproef hoort bij de stand' },
      B3: spreidingPerNetvlak(spreiding),
    });
  }

  const alle = uitgangen.flatMap((u) => Object.keys(INVARIANTEN)
    .map((k) => ({ uitgang: u.naam, invariant: k, ...u[k] })));
  const gefaald = alle.filter((x) => x.uitslag === false);
  /* EEN INVARIANT MAG PER UITGANG NIET GEMETEN ZIJN — niet elke uitgang draagt
     elke eigenschap. Wat NIET mag, is dat een invariant NERGENS is gemeten:
     dan staat hij in deze poort zonder iets te bewaken. */
  const nergensGemeten = Object.keys(INVARIANTEN)
    .filter((k) => !alle.some((x) => x.invariant === k && typeof x.uitslag === 'boolean'));

  return {
    bron,
    bronversie: b.bronversie || null,
    criterium: CRITERIUM,
    postcodes: pcs,
    gemeenten: gcs,
    /* Hoeveel netvlakcombinaties de bron draagt, en hoeveel ervan zijn
       doorgemeten. Staat erbij zodat een afgekapte steekproef zichtbaar is in
       plaats van stil. */
    combinaties_in_de_bron: alleSignaturen.length,
    uitgangen,
    gefaald,
    nergens_gemeten: nergensGemeten,
    per_invariant: Object.fromEntries(Object.keys(INVARIANTEN).map((k) => [k, {
      gemeten: alle.filter((x) => x.invariant === k && typeof x.uitslag === 'boolean').length,
      gefaald: alle.filter((x) => x.invariant === k && x.uitslag === false).length,
    }])),
    oordeel: gefaald.length === 0 && nergensGemeten.length === 0,
  };
}

/** B3 op een rapportblok: elke cel uit de route komt als eigen rij terug. */
function blokPerNetvlak(blok, cellen) {
  const tabel = (blok?.blokken || []).find((x) => x.soort === 'tabel');
  if (!tabel) return { uitslag: null, bevinding: 'dit blok draagt geen tabel' };
  const tekst = JSON.stringify(tabel.rijen || []);
  const namen = [...new Set(Object.values(cellen).flatMap((l) => l.map((c) => c.gebied_naam).filter(Boolean)))];
  if (namen.length < 2) {
    return { uitslag: null, bevinding: `${namen.length} gebiedsnaam/namen in de route; met minder dan twee valt samenvoeging niet te meten` };
  }
  const mist = namen.filter((n) => !tekst.includes(n));
  return {
    uitslag: mist.length === 0,
    bevinding: mist.length ? `deze gebieden staan niet in de tabel: ${mist.join(' / ')}` : null,
  };
}

/** B3 op de spreiding: de netvlakken hebben hun eigen bakken. */
function spreidingPerNetvlak(spreiding) {
  const pn = spreiding?.per_netvlak;
  if (!pn) return { uitslag: null, bevinding: 'de spreiding draagt geen per_netvlak' };
  const richtingen = Object.keys(pn);
  if (!richtingen.length) return { uitslag: null, bevinding: 'per_netvlak is leeg' };
  const teWeinig = richtingen.filter((r) => Object.keys(pn[r] || {}).length < 2);
  return {
    uitslag: teWeinig.length === 0,
    bevinding: teWeinig.length
      ? `deze richtingen dragen minder dan twee netvlakbakken: ${teWeinig.join(', ')}`
      : null,
  };
}

/* ------------------------------------------------------------------ CLI --- */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = await meet();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(r, null, 2));
  } else {
    console.log(`CAP-01 · acceptatiepoort — bron ${r.bron} (${r.bronversie})`);
    console.log(`  ${r.postcodes.length} van ${r.combinaties_in_de_bron} netvlakcombinaties `
      + `doorgemeten, en ${r.gemeenten.length} gemeenteroute(s)\n`);
    console.log(`  A  ${CRITERIUM.A}`);
    console.log(`  B  ${CRITERIUM.B}\n`);
    for (const u of r.uitgangen) {
      const cellen = Object.keys(INVARIANTEN)
        .map((k) => `${k}=${u[k].uitslag === null ? '·' : (u[k].uitslag ? 'ok' : 'FOUT')}`)
        .join('  ');
      console.log(`  ${u.naam.padEnd(38)} ${cellen}`);
      for (const k of Object.keys(INVARIANTEN)) {
        if (u[k].uitslag === false) console.log(`      ${k}: ${u[k].bevinding}`);
      }
    }
    console.log();
    for (const [k, v] of Object.entries(r.per_invariant)) {
      console.log(`  ${k}  ${INVARIANTEN[k].helft}  gemeten ${String(v.gemeten).padStart(3)}  gefaald ${v.gefaald}  — ${INVARIANTEN[k].wat}`);
    }
    if (r.nergens_gemeten.length) {
      console.log(`\n  NERGENS GEMETEN: ${r.nergens_gemeten.join(', ')} — die invariant bewaakt niets`);
    }
    console.log(`\n  EINDOORDEEL = ${r.oordeel ? 'PASS' : 'FAIL'}`);
  }
  if (!r.oordeel) process.exitCode = 1;
}
