/* ============================================================================
   CAPACITEIT — DE GEOGRAFISCHE KOPPELING OP DE BESTAANDE GEBIEDENLAAG
   ----------------------------------------------------------------------------
   Van een adres, een postcode, een gemeente of een punt naar de gebieden van
   de capaciteitskaart — en nooit naar ÉÉN gebied wanneer er meer van toepassing
   zijn.

   ───────────────── WAT HERGEBRUIKT WORDT EN WAT NIET, EN WAAROM ────────────
   HERGEBRUIKT:
     · `naarKaleGemeentecode()` uit gebieden/stelsels.mjs voor de gemeentecode.
       De export levert hem als '1735,0' — een kommagetal — en die functie
       weigert een wijk- of buurtcode in plaats van er vier cijfers uit te
       snijden. Dat is precies de stille fout die hier dreigt.
     · `ZEKERHEID` en `WIJZE` uit gebieden/resolutie.mjs als woordenschat voor
       "meer dan één gebied past". Een tweede woordenlijst voor hetzelfde
       begrip zou twee plekken opleveren waar MEERDUIDIG iets anders betekent.
     · `controleerOverlap()` uit gebieden/entiteiten.mjs voor de GEMEENTEN
       waarover een postcodeverzameling zich uitstrekt.
     · `bboxUitGeometrie()` en `rdBboxOordeel()` uit adapters/bag-aggregatie.mjs
       voor de goedkope voortoets en de RD-controle van `puntInVlak()`.
     · `sleutelVoorLabel()` uit netbeheerder-intelligence.mjs om een RNB-naam
       uit de export aan het bestaande netbeheerderregister te hangen.

   NIET HERGEBRUIKT, met de reden:
     · `maakGebied()` en `relatie()`. Die werken op `SOORTEN` — land, provincie,
       gemeente, wijk, buurt, bedrijventerrein — en een VOEDINGSGEBIED is geen
       van die zes. `maakGebied()` weigert hem terecht: hij draagt geen
       statcode, geen jaargang en geen genest codestelsel. Een voedingsgebied
       dwars door die functie heen duwen zou een vals gebied opleveren met een
       sleutel die nergens op aansluit. Daarom een eigen, kleine
       gebiedsidentiteit in dit bestand, met dezelfde woordenschat.

   ──────────────────────────── VIER GEMETEN VALLEN ──────────────────────────
   1 · GEMEENTECODE ALS KOMMAGETAL. `congestie_pc6.csv` draagt '1735,0'. En
       2.211 van 462.935 rijen dragen er GEEN; die zijn daarmee niet via een
       gemeente te vinden, en dat is ONBEKEND en geen lege gemeente.

       DE AFBAKENING ERBIJ, want zonder haar leest 2.211 verkeerd. Gemeten op
       de verse export van 2026-11-30 (`csv.DictReader` met `newline=''`,
       462.935 datarijen, 10 kolommen, geen afwijkende rij):

           zonder gemeentecode, totaal        2.211
             waarvan MET een postcode         2.175  ← via postcode wél te vinden
             waarvan ZONDER postcode             36  ← val 2 hieronder

       "2.211 rijen hebben wel een postcode maar geen gemeentecode" is dus
       FOUT; dat zijn 2.175. 2.211 is het aantal rijen zonder gemeentecode,
       ongeacht de postcode. Voor deze laag is 2.211 het juiste getal — de
       gemeenteroute faalt op alle 2.211 — maar wie er een uitspraak over
       postcodes van maakt, moet 2.175 noemen.

   2 · 36 RIJEN ZONDER POSTCODE. Gemeten: 36 rijen in `congestie_pc6.csv`
       hebben een lege `postcode`, lege gemeentecode, lege gemeentenaam, geen
       `tennet_id` en kleurcode -1 voor beide richtingen. Wie op postcode
       indexeert zonder te controleren, krijgt één sleutel `''` met 36 gebieden
       erin — en die sleutel matcht op elk leeg postcodeveld.

   3 · WITRUIMTE IN EEN GEBIEDSNAAM. Gemeten op 2026-11-30 in
       `tennetcongestie.csv`: één cel draagt 'Groningen Oost ' met een spatie
       erachter, bij 'Station Stadskanaal 110 kV' in de kolom
       `congestiegebied_opwek`, terwijl de kolom `congestiegebied_afname` van
       diezelfde rij 'Groningen Oost' zonder spatie draagt. Een koppeling
       zonder trimmen splitst één congestiegebied in twee, verliest de
       projecten van de helft, en ziet bovendien een richtingsverschil dat er
       niet is — zie de aantekening bij `congestiegebied` hieronder.

   4 · HET LABEL 'Westland'. De export schrijft 'Westland'; beide eigen
       registers schrijven 'Westland Infra'. `sleutelVoorLabel('Westland')`
       geeft daarom null, gemeten in deze sessie — en dan zouden 3.351
       postcodes hun netbeheerder verliezen. `netbeheerdersleutel()` hieronder
       overbrugt dat in DEZE laag; data/netbeheerders/transportvormen.json is
       een gedeeld bestand en wordt niet aangepast.

   ─────────────────────── WAT DIT KANAAL NIET KAN LEVEREN ───────────────────
   GEOMETRIE. De brondata-export draagt GEEN polygonen: `congestie_pc6.csv`
   koppelt postcode-6 aan een gebiedsnaam, en verder niets. Een
   point-in-polygon OP EEN CONGESTIEGEBIED is op dit kanaal dus niet mogelijk.
   Wat er wél is, staat hieronder en is eerlijk benoemd:
     · een punt → gemeente, via de bestaande gebiedenlaag (CBS-geometrie in RD)
       en `puntInVlak()`;
     · een gemeente → alle voedings- en congestiegebieden die haar postcodes
       raken, als LIJST en met ZEKERHEID.MEERDUIDIG zodra het er meer dan één
       is;
     · een postcode → precies één voedingsgebied en één TenneT-station, want zo
       levert de bron het aan. Dat is de nauwkeurigste route die bestaat.
   ========================================================================== */
import { naarKaleGemeentecode } from '../gebieden/stelsels.mjs';
import { controleerOverlap } from '../gebieden/entiteiten.mjs';
import { ZEKERHEID, WIJZE } from '../gebieden/resolutie.mjs';
import { bboxUitGeometrie, rdBboxOordeel } from '../adapters/bag-aggregatie.mjs';
import { sleutelVoorLabel } from '../netbeheerder-intelligence.mjs';
import { NIVEAU, RICHTING, NETVLAK, kleurstatus, WAARDESOORT } from './model.mjs';
import { VERNIEUWD_OP } from './bron.mjs';

export { ZEKERHEID, WIJZE };

/* De brug van een RNB-naam in de export naar de sleutel in het bestaande
   netbeheerderregister. Alleen de afwijkingen staan hier; de rest gaat via
   `sleutelVoorLabel()`, zodat deze tabel niet stil een tweede register wordt. */
export const RNB_ALIAS = Object.freeze({
  westland: 'westland_infra',
  /* TENNET STAAT WÉL IN transportvormen.json (sleutel 'tennet', soort
     'landelijk') maar MET OPZET ZONDER `register_label`: het bewijsregister
     bevat uitsluitend regionale netbeheerders en `toetsRegister()` keurt een
     TenneT-label daar zelfs af (bevinding N1). `sleutelVoorLabel('TenneT')`
     geeft daarom null — gemeten in deze sessie. Zonder deze regel verliest de
     hele TenneT-laag haar vernieuwingsdatum en haar dekkingsvoorbehoud. */
  tennet: 'tennet',
});

/**
 * De sleutel in het netbeheerderregister bij een RNB-naam uit de export.
 * @returns {string|null} null betekent: niet te koppelen, en dat is geen nul.
 */
export function netbeheerdersleutel(label) {
  const l = String(label ?? '').trim();
  if (!l) return null;
  const direct = sleutelVoorLabel(l);
  if (direct) return direct;
  return RNB_ALIAS[l.toLowerCase()] || null;
}

/** Postcode-6 in de vorm die de export gebruikt: zes tekens, hoofdletters. */
export function normaliseerPostcode(ruw) {
  const t = String(ruw ?? '').toUpperCase().replace(/\s+/g, '');
  return /^[1-9][0-9]{3}[A-Z]{2}$/.test(t) ? t : null;
}

/** De gemeentecode uit een cel als '1735,0'. Geeft null bij alles wat dat niet is. */
export function gemeentecodeUitCel(ruw) {
  const t = String(ruw ?? '').trim();
  if (!t) return null;
  /* Eerst de komma-decimaal eraf, en ALLEEN als er niets anders achter staat
     dan nullen. '1735,5' is geen gemeentecode en mag niet stil 1735 worden. */
  const m = t.match(/^(\d{1,4})(?:,0*)?$/);
  if (!m) return null;
  /* PADSTART VOOR DE HERGEBRUIKTE FUNCTIE. `naarKaleGemeentecode('153')`
     WEIGERT, en terecht: drie cijfers passen ook op een IBIS-RIN en die laag
     raadt niet. De export schrijft '153,0' voor Enschede, en de gemeentecode
     is '0153'. Het aanvullen tot vier tekens gebeurt hier, vóór de
     hergebruikte functie, zodat haar weigering blijft werken voor alles wat
     echt geen gemeentecode is.
     LET OP HET VELD: die functie geeft `gemeentecode` terug en geen `code`. */
  const h = naarKaleGemeentecode(m[1].padStart(4, '0'));
  return h.ok ? h.gemeentecode : null;
}

/** Een naam van een gebied, zonder de witruimte die de bron er soms bij zet. */
export function gebiedsnaam(ruw) {
  const t = String(ruw ?? '').trim().replace(/\s{2,}/g, ' ');
  return t || null;
}

/* ====================================================== DE GEBIEDSIDENTITEIT
   Klein met opzet: een identificatie, een naam, een soort en de beheerder. Er
   zit GEEN geometrie in, want die levert dit kanaal niet, en er zit geen
   jaargang in, want de bron publiceert er geen. */

/** De soorten gebied die de capaciteitskaart zelf onderscheidt. */
export const CAPGEBIEDSOORT = Object.freeze({
  VOEDINGSGEBIED: 'VOEDINGSGEBIED',
  TENNET_STATION: 'TENNET_STATION',
  TENNET_CONGESTIEGEBIED: 'TENNET_CONGESTIEGEBIED',
});

export function capGebied({ soort, identificatie, naam = null, beheerder = null, netvlak = null }) {
  if (!CAPGEBIEDSOORT[soort]) {
    return { ok: false, waarom: `'${soort}' is geen gebiedssoort van de capaciteitskaart` };
  }
  const id = gebiedsnaam(identificatie);
  if (!id) {
    return { ok: false, waarom: `een ${soort} zonder identificatie is geen gebied maar een label` };
  }
  const sleutel = netbeheerdersleutel(beheerder);
  return {
    ok: true,
    gebied: Object.freeze({
      soort,
      identificatie: id,
      naam: gebiedsnaam(naam) || id,
      netvlak: netvlak
        || (soort === CAPGEBIEDSOORT.VOEDINGSGEBIED
          ? NETVLAK.MIDDENSPANNING_RNB
          : NETVLAK.HOOGSPANNING_TENNET),
      beheerder: gebiedsnaam(beheerder),
      beheerder_sleutel: sleutel,
      beheerder_niet_te_koppelen: Boolean(beheerder) && !sleutel,
      sleutel: `${soort}:${id}`,
      niveau: soort === CAPGEBIEDSOORT.VOEDINGSGEBIED ? NIVEAU.VOEDINGSGEBIED : NIVEAU.CONGESTIEGEBIED,
      vernieuwd_op: sleutel ? (VERNIEUWD_OP[sleutel] ?? null) : null,
    }),
  };
}

/* =============================================== POSTCODE → GEBIEDEN (exact)
   De nauwkeurigste route. De bron koppelt elke postcode-6 aan precies één
   voedingsgebied en één TenneT-station, dus hier is niets te kiezen. */

/**
 * Bouwt een index op postcode uit de rijen van `congestie_pc6.csv`.
 *
 * @param {object[]} rijen
 * @returns {{index: Map<string, object>, zonder_postcode: number,
 *            zonder_gemeentecode: number, dubbel: string[]}}
 */
export function indexeerOpPostcode(rijen) {
  const index = new Map();
  const dubbel = [];
  let zonderPostcode = 0;
  let zonderGemeentecode = 0;
  for (const r of rijen || []) {
    const pc = normaliseerPostcode(r.postcode);
    if (!pc) {
      /* VAL 2. Deze rijen bestaan — 36 stuks, gemeten — en ze mogen nooit
         onder sleutel '' in de index belanden. */
      zonderPostcode += 1;
      continue;
    }
    if (index.has(pc)) dubbel.push(pc);
    if (!gemeentecodeUitCel(r.Gemeentecode)) zonderGemeentecode += 1;
    index.set(pc, r);
  }
  return { index, zonder_postcode: zonderPostcode, zonder_gemeentecode: zonderGemeentecode, dubbel };
}

/**
 * De gebieden bij één postcode, met de kleurstatus per netvlak per richting.
 *
 * @param {string} postcode
 * @param {object} bron  { pc6index: Map, tennet: Map }  tennet gesleuteld op tennet_id
 */
export function gebiedenVoorPostcode(postcode, { pc6index, tennet = null } = {}) {
  const pc = normaliseerPostcode(postcode);
  if (!pc) {
    return {
      zekerheid: ZEKERHEID.GEWEIGERD,
      wijze: null,
      waarom: `'${postcode}' is geen postcode-6 in de vorm 1234AB; deze bron kent geen andere sleutel`,
      gebieden: [],
    };
  }
  if (!pc6index || typeof pc6index.get !== 'function') {
    return {
      zekerheid: ZEKERHEID.GEWEIGERD, wijze: WIJZE.CODE,
      waarom: 'er is geen postcode-index meegegeven; zonder de export is er niets te koppelen',
      gebieden: [],
    };
  }
  const r = pc6index.get(pc);
  if (!r) {
    return {
      zekerheid: ZEKERHEID.GEEN, wijze: WIJZE.CODE,
      /* GEEN CONGESTIE-UITSPRAAK. Een postcode die niet in de export staat, is
         een postcode waarover de bron niets zegt. Dat is niet "geen
         congestie". De bron noemt zelf een oorzaak: onvolledige synchronisatie
         tussen de postcodetabellen van EDSN en de regionale netbeheerders. */
      waarom:
        `postcode ${pc} staat niet in de brondata van de capaciteitskaart. Dat is geen uitspraak `
        + 'over congestie: de bron noemt zelf onvolledige synchronisatie tussen de postcodetabellen '
        + 'van EDSN en de regionale netbeheerders als oorzaak van ontbrekende gebieden.',
      gebieden: [],
    };
  }

  const vg = capGebied({
    soort: CAPGEBIEDSOORT.VOEDINGSGEBIED,
    identificatie: r.voedingsgebied_id,
    naam: r.voedingsgebied_naam,
    beheerder: r.RNB_postcode,
  });
  const tnRij = tennet && r.tennet_id ? tennet.get(gebiedsnaam(r.tennet_id)) : null;
  const tn = r.tennet_id
    ? capGebied({
      soort: CAPGEBIEDSOORT.TENNET_STATION,
      identificatie: r.tennet_id,
      naam: r.tennet_id,
      beheerder: 'TenneT',
    })
    : { ok: false, waarom: 'deze rij draagt geen tennet_id' };

  const gebieden = [];
  if (vg.ok) {
    gebieden.push({
      gebied: vg.gebied,
      statussen: [
        { richting: RICHTING.AFNAME, status: kleurstatus(r.afname) },
        { richting: RICHTING.TERUGLEVERING, status: kleurstatus(r.opwek) },
      ],
      bron_van_de_kleur: 'congestie_pc6.csv, kolommen afname en opwek — per POSTCODE en niet per gebied',
    });
  }
  if (tn.ok) {
    gebieden.push({
      gebied: tn.gebied,
      statussen: tnRij
        ? [
          { richting: RICHTING.AFNAME, status: kleurstatus(tnRij.afname) },
          { richting: RICHTING.TERUGLEVERING, status: kleurstatus(tnRij.opwek) },
        ]
        : [
          { richting: RICHTING.AFNAME, status: kleurstatus('') },
          { richting: RICHTING.TERUGLEVERING, status: kleurstatus('') },
        ],
      congestiegebied: tnRij
        ? {
          [RICHTING.AFNAME]: gebiedsnaam(tnRij.congestiegebied_afname),
          /* AFNAME EN TERUGLEVERING KUNNEN EEN ANDER CONGESTIEGEBIED HEBBEN.
             GEMETEN OP 2026-11-30 op de verse tennetcongestie.csv (271 rijen,
             271 unieke tennet_id): 23 stations dragen voor afname een ander
             congestiegebied dan voor invoeding — bijvoorbeeld
             'Station Boekelermeer Zuid 150' met Noord-Holland voor afname en
             Noord-Holland Noord voor invoeding. Eén veld voor beide zou op die
             23 stations de verkeerde netuitbreidingen opleveren.
             EN HET VERSCHIL TUSSEN 23 EN 24 IS VAL 3 ZELF. Zonder trimmen
             verschillen 24 rijen; de 24e is 'Station Stadskanaal 110 kV', met
             'Groningen Oost' voor afname en 'Groningen Oost ' — met een spatie
             erachter — voor invoeding. Dat is hetzelfde gebied. Deze laag
             trimt (`gebiedsnaam()`), dus het getal dat bij DIT gedrag hoort is
             23. Een eerdere ronde noteerde hier 24 zonder dat onderscheid. */
          [RICHTING.TERUGLEVERING]: gebiedsnaam(tnRij.congestiegebied_opwek),
        }
        : null,
      bron_van_de_kleur: tnRij
        ? 'tennetcongestie.csv, per TenneT-station'
        : 'ONTBREEKT: dit tennet_id staat niet in tennetcongestie.csv',
    });
  }

  return {
    zekerheid: ZEKERHEID.EENDUIDIG,
    wijze: WIJZE.CODE,
    postcode: pc,
    gemeentecode: gemeentecodeUitCel(r.Gemeentecode),
    gemeentenaam: gebiedsnaam(r.Gemeentenaam),
    provincie: gebiedsnaam(r.provincie),
    gebieden,
    waarom:
      'De bron koppelt deze postcode-6 zelf aan één voedingsgebied en één TenneT-station. Dat is de '
      + 'fijnste koppeling die zij publiceert; er valt hier niets te kiezen.',
    voorbehoud:
      'Een postcode-6 is geen aansluiting. Binnen één postcode kunnen aansluitingen op verschillende '
      + 'middenspanningsroutes liggen, en de bron zegt zelf dat congestie op een lager netvlak maar '
      + 'voor een deel van een voedingsgebied kan gelden.',
  };
}

/* ========================================== GEMEENTE → GEBIEDEN (meerduidig)
   Hier is WEL iets te kiezen, en daarom wordt er niet gekozen. */

/**
 * Alle capaciteitsgebieden die de postcodes van één gemeente raken.
 *
 * @param {string|number} gemeentecode
 * @param {object[]} pc6rijen  de rijen uit congestie_pc6.csv
 */
export function gebiedenVoorGemeente(gemeentecode, pc6rijen) {
  const h = naarKaleGemeentecode(gemeentecode);
  if (!h.ok) {
    return { zekerheid: ZEKERHEID.GEWEIGERD, waarom: h.waarom, gebieden: [] };
  }
  const code = h.gemeentecode;
  const hier = (pc6rijen || []).filter((r) => gemeentecodeUitCel(r.Gemeentecode) === code);
  if (!hier.length) {
    return {
      zekerheid: ZEKERHEID.GEEN, gemeentecode: code, gebieden: [],
      waarom:
        `geen enkele postcode in de brondata draagt gemeentecode ${code}. Gemeten op 2026-11-30: `
        + '2.211 van de 462.935 rijen dragen helemaal geen gemeentecode — 2.175 daarvan hebben wel '
        + 'een postcode en 36 ook die niet — dus een lege uitkomst kan ook daaraan liggen. Het is '
        + 'geen uitspraak over congestie.',
    };
  }

  /* Per voedingsgebied: hoeveel postcodes, en welke kleuren komen erin voor.
     MEER DAN ÉÉN KLEUR BINNEN ÉÉN GEBIED IS NORMAAL en de bron legt uit
     waarom: "Binnen een voedingsgebied kunnen zich meerdere congestiegebieden,
     zoals middenspanningsroutes bevinden. Dit kan verklaren waarom er binnen
     een enkel gebied meerdere kleuren getoond worden." */
  const perVg = new Map();
  const perTn = new Map();
  for (const r of hier) {
    const vgId = gebiedsnaam(r.voedingsgebied_id);
    if (vgId) {
      if (!perVg.has(vgId)) {
        perVg.set(vgId, {
          identificatie: vgId, naam: gebiedsnaam(r.voedingsgebied_naam), beheerder: gebiedsnaam(r.RNB_postcode),
          postcodes: 0, kleuren_afname: new Set(), kleuren_teruglevering: new Set(),
        });
      }
      const v = perVg.get(vgId);
      v.postcodes += 1;
      v.kleuren_afname.add(String(r.afname));
      v.kleuren_teruglevering.add(String(r.opwek));
    }
    const tnId = gebiedsnaam(r.tennet_id);
    if (tnId) {
      if (!perTn.has(tnId)) perTn.set(tnId, { identificatie: tnId, postcodes: 0 });
      perTn.get(tnId).postcodes += 1;
    }
  }

  const voedingsgebieden = [...perVg.values()].map((v) => ({
    ...capGebied({
      soort: CAPGEBIEDSOORT.VOEDINGSGEBIED, identificatie: v.identificatie,
      naam: v.naam, beheerder: v.beheerder,
    }).gebied,
    postcodes_in_gemeente: v.postcodes,
    kleurcodes_afname: [...v.kleuren_afname].sort(),
    kleurcodes_teruglevering: [...v.kleuren_teruglevering].sort(),
    meer_dan_een_kleur:
      v.kleuren_afname.size > 1 || v.kleuren_teruglevering.size > 1,
  })).sort((a, b) => b.postcodes_in_gemeente - a.postcodes_in_gemeente);

  const tennetstations = [...perTn.values()].map((t) => ({
    ...capGebied({
      soort: CAPGEBIEDSOORT.TENNET_STATION, identificatie: t.identificatie,
      naam: t.identificatie, beheerder: 'TenneT',
    }).gebied,
    postcodes_in_gemeente: t.postcodes,
  })).sort((a, b) => b.postcodes_in_gemeente - a.postcodes_in_gemeente);

  const alle = [...voedingsgebieden, ...tennetstations];
  const meer = voedingsgebieden.length > 1 || tennetstations.length > 1;

  return {
    zekerheid: meer ? ZEKERHEID.MEERDUIDIG : ZEKERHEID.EENDUIDIG,
    bevestiging_nodig: meer,
    gemeentecode: code,
    postcodes_gevonden: hier.length,
    voedingsgebieden,
    tennetstations,
    gebieden: alle,
    /* DE KEUZE WORDT NIET GEMAAKT. Dit is de regel uit §10 en zij staat hier
       als gedrag: bij meer dan één gebied komt er geen `gebied`-veld uit deze
       functie, alleen lijsten. Een aanroeper die blind `.gebied` leest, krijgt
       undefined en rendert niets — in plaats van het grootste gebied. */
    gebied: meer ? null : (alle[0] || null),
    waarom: meer
      ? `deze gemeente wordt door ${voedingsgebieden.length} voedingsgebied(en) en `
        + `${tennetstations.length} TenneT-station(s) bediend. Er wordt er geen één gekozen: de `
        + 'congestiestatus kan per gebied verschillen en een gemeente is geen capaciteitsgebied.'
      : 'deze gemeente valt in precies één voedingsgebied en één TenneT-station',
    voorbehoud:
      'De koppeling loopt via de postcodes die de bron aan een gebied hangt, niet via een grens. '
      + 'Een gebied dat de gemeente net raakt, telt hier even zwaar als een gebied dat haar vult; '
      + 'kijk naar `postcodes_in_gemeente`.',
  };
}

/* ======================================================= GRENSGEVALLEN (§10)
   Een postcode op een grens is in deze bron geen bijzonder geval — de bron
   kiest er zelf één gebied bij. HET GRENSGEVAL ZIT ÉÉN LAAG HOGER: een
   voedingsgebied dat over meer dan één gemeente loopt, en een gemeente die
   door meer dan één netbeheerder wordt bediend. Beide zijn gemeten. */

/**
 * Over hoeveel gemeenten, provincies en netbeheerders loopt dit gebied?
 *
 * @param {string} voedingsgebiedId
 * @param {object[]} pc6rijen
 */
export function spreidingVanGebied(voedingsgebiedId, pc6rijen) {
  const id = gebiedsnaam(voedingsgebiedId);
  if (!id) return { ok: false, waarom: 'geen voedingsgebied-id meegegeven' };
  const hier = (pc6rijen || []).filter((r) => gebiedsnaam(r.voedingsgebied_id) === id);
  if (!hier.length) {
    return { ok: false, waarom: `geen postcode in de brondata draagt voedingsgebied '${id}'` };
  }
  const gemeenten = new Map();
  const provincies = new Set();
  const beheerders = new Set();
  const stations = new Set();
  let zonderGemeente = 0;
  for (const r of hier) {
    const gc = gemeentecodeUitCel(r.Gemeentecode);
    if (gc) gemeenten.set(gc, gebiedsnaam(r.Gemeentenaam)); else zonderGemeente += 1;
    if (r.provincie) provincies.add(gebiedsnaam(r.provincie));
    if (r.RNB_postcode) beheerders.add(gebiedsnaam(r.RNB_postcode));
    if (r.tennet_id) stations.add(gebiedsnaam(r.tennet_id));
  }

  /* HERGEBRUIK: de overlaptoets van de gebiedenlaag, op de GEMEENTEN. Zij
     beantwoordt de vraag of je over deze lijst mag sommeren, en dat is precies
     de vraag die een rapport stelt wanneer het "zoveel panden in dit
     congestiegebied" wil zeggen. */
  const gemeenteEntiteiten = [...gemeenten.keys()].map((gc) => ({
    soort: 'gemeente', identificatie: `GM${gc}`, naam: gemeenten.get(gc), ouder: null,
  }));
  const overlap = controleerOverlap(gemeenteEntiteiten);

  return {
    ok: true,
    voedingsgebied: id,
    postcodes: hier.length,
    gemeenten: [...gemeenten.entries()].map(([code, naam]) => ({ gemeentecode: code, naam })),
    provincies: [...provincies],
    netbeheerders: [...beheerders],
    netbeheerdersleutels: [...beheerders].map(netbeheerdersleutel),
    tennetstations: [...stations],
    postcodes_zonder_gemeente: zonderGemeente,
    grensgeval: gemeenten.size > 1 || provincies.size > 1 || beheerders.size > 1 || stations.size > 1,
    optelbaar_over_gemeenten: overlap.ok,
    optelbaar_waarom: overlap.waarom,
    waarom:
      `dit voedingsgebied raakt ${gemeenten.size} gemeente(n), ${provincies.size} provincie(s), `
      + `${beheerders.size} netbeheerder(s) en ${stations.size} TenneT-station(s). Een gebied dat `
      + 'over een gemeentegrens loopt, is geen fout in de data en geen reden om één gemeente te kiezen.',
  };
}

/* ============================================== PUNT → GEMEENTE (point-in-polygon)
   De enige geometrische route die op dit kanaal mogelijk is, en zij gaat niet
   over een congestiegebied maar over een GEMEENTE. De capaciteitsgebieden
   komen daarna uit `gebiedenVoorGemeente()`, en die geeft MEERDUIDIG terug
   zodra er meer dan één van toepassing is.

   WAAROM DIT HIER STAAT EN NIET IN gebieden/: `resolveerGebied({punt})` lost
   een punt al op bij CBS Gebiedsindelingen, met een bbox-query. Dat is een
   NETWERKROUTE en de dienst beslist. Deze functie is het lokale sluitstuk: zij
   beantwoordt of een punt werkelijk BINNEN de teruggegeven polygoon ligt, en
   die vraag stelt de bbox-route niet — een bbox van 1 m rond een punt raakt
   een polygoon ook als het punt er net buiten ligt. */

/**
 * Ligt een punt in een GeoJSON Polygon of MultiPolygon?
 *
 * Even-odd raycast op de X-as. Gaten worden meegeteld: een punt in een gat
 * ligt buiten het vlak.
 *
 * @param {number[]} punt [x, y] in hetzelfde stelsel als de geometrie
 * @param {object} geo GeoJSON Polygon of MultiPolygon
 * @param {object} [opties]
 * @param {boolean} [opties.rd] controleer dat de geometrie in RD staat
 * @returns {{ok: boolean, binnen: boolean|null, op_de_rand: boolean, waarom: string|null}}
 */
export function puntInVlak(punt, geo, { rd = true } = {}) {
  if (!Array.isArray(punt) || punt.length !== 2 || !punt.every((n) => Number.isFinite(Number(n)))) {
    return { ok: false, binnen: null, op_de_rand: false, waarom: 'een punt is [x, y] met twee getallen' };
  }
  if (!geo || (geo.type !== 'Polygon' && geo.type !== 'MultiPolygon')) {
    return { ok: false, binnen: null, op_de_rand: false, waarom: 'de geometrie is geen Polygon of MultiPolygon' };
  }
  const bbox = bboxUitGeometrie(geo);
  if (!bbox) {
    return { ok: false, binnen: null, op_de_rand: false, waarom: 'de geometrie draagt geen coördinaten' };
  }
  if (rd) {
    /* HERGEBRUIK van de RD-controle uit bag-aggregatie.mjs. Zonder deze toets
       is een polygoon in graden niet van een polygoon in meters te
       onderscheiden, en dan ligt ELK RD-punt buiten ELKE grens — met een
       antwoord dat eruitziet als een meting. */
    const o = rdBboxOordeel(bbox);
    if (!o.ok) {
      return { ok: false, binnen: null, op_de_rand: false, waarom: `de geometrie staat niet in RD: ${o.waarom}` };
    }
  }
  const [x, y] = punt.map(Number);
  const [minx, miny, maxx, maxy] = bbox;
  if (x < minx || x > maxx || y < miny || y > maxy) {
    /* De goedkope voortoets. Buiten de omhullende rechthoek is buiten het
       vlak, en dat is zeker. */
    return { ok: true, binnen: false, op_de_rand: false, waarom: 'het punt ligt buiten de omhullende rechthoek' };
  }

  const vlakken = geo.type === 'Polygon' ? [geo.coordinates] : geo.coordinates;
  let binnen = false;
  let opDeRand = false;
  for (const ringen of vlakken) {
    let inDitVlak = false;
    for (let ri = 0; ri < ringen.length; ri += 1) {
      const ring = ringen[ri];
      const r = inRing([x, y], ring);
      if (r.op_de_rand) opDeRand = true;
      if (ri === 0) {
        if (r.binnen) inDitVlak = true;
      } else if (r.binnen) {
        /* Een gat. Binnen het gat is buiten het vlak. */
        inDitVlak = false;
        break;
      }
    }
    if (inDitVlak) { binnen = true; break; }
  }

  return {
    ok: true,
    binnen: opDeRand ? true : binnen,
    op_de_rand: opDeRand,
    waarom: opDeRand
      /* EEN PUNT OP DE RAND IS EEN GRENSGEVAL EN GEEN UITKOMST. Het wordt als
         'binnen' geteld omdat dat de mildere van de twee is, maar de vlag gaat
         mee zodat een module het kan melden in plaats van kiezen. */
      ? 'het punt ligt op de rand van dit gebied; de uitkomst is daarmee niet eenduidig en de '
        + 'aanroeper hoort beide gebieden te noemen'
      : null,
  };
}

function inRing([x, y], ring) {
  if (!Array.isArray(ring) || ring.length < 3) return { binnen: false, op_de_rand: false };
  let binnen = false;
  const EPS = 1e-9;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    /* Ligt het punt op dit segment? Kruisproduct nul en binnen de omhullende
       van het segment. */
    const kruis = (xj - xi) * (y - yi) - (yj - yi) * (x - xi);
    if (Math.abs(kruis) < EPS
      && x >= Math.min(xi, xj) - EPS && x <= Math.max(xi, xj) + EPS
      && y >= Math.min(yi, yj) - EPS && y <= Math.max(yi, yj) + EPS) {
      return { binnen: true, op_de_rand: true };
    }
    if ((yi > y) !== (yj > y)) {
      const snij = xi + ((y - yi) / (yj - yi)) * (xj - xi);
      if (x < snij) binnen = !binnen;
    }
  }
  return { binnen, op_de_rand: false };
}

/**
 * Welke gebieden uit een lijst overlappen elkaar op postcodeniveau?
 *
 * Dit is de intersectietoets die §10 vraagt, en zij is EXACT in plaats van
 * geometrisch: twee gebieden overlappen wanneer zij een postcode delen. Op
 * `congestie_pc6.csv` kan dat voor een voedingsgebied en een TenneT-station
 * gebeuren, want die liggen op verschillende netvlakken boven dezelfde
 * postcodes — en dat is geen botsing maar juist de normale toestand.
 */
export function overlappendeGebieden(pc6rijen) {
  /* EEN VERZAMELING PER POSTCODE EN GEEN LIJST PER RIJ. Zo wordt ook de
     gevaarlijke variant gezien: TWEE RIJEN die dezelfde postcode aan een
     ANDER voedingsgebied hangen. Een `set()` per rij zou de eerste rij
     overschrijven en die botsing nooit melden — een poort die niet kan
     afgaan. Gemeten op de volledige export: nul dubbele postcodes, dus deze
     toets staat er voor de dag waarop dat verandert. */
  const perPostcode = new Map();
  for (const r of pc6rijen || []) {
    const pc = normaliseerPostcode(r.postcode);
    if (!pc) continue;
    if (!perPostcode.has(pc)) perPostcode.set(pc, new Set());
    const s = perPostcode.get(pc);
    if (r.voedingsgebied_id) s.add(`VOEDINGSGEBIED:${gebiedsnaam(r.voedingsgebied_id)}`);
    if (r.tennet_id) s.add(`TENNET_STATION:${gebiedsnaam(r.tennet_id)}`);
  }
  const paren = new Map();
  for (const set of perPostcode.values()) {
    const sleutels = [...set];
    for (let i = 0; i < sleutels.length; i += 1) {
      for (let j = i + 1; j < sleutels.length; j += 1) {
        const k = [sleutels[i], sleutels[j]].sort().join(' ∩ ');
        paren.set(k, (paren.get(k) || 0) + 1);
      }
    }
  }
  const zelfdeNetvlak = [...paren.keys()].filter((k) => {
    const [a, b] = k.split(' ∩ ');
    return a.split(':')[0] === b.split(':')[0];
  });
  return {
    postcodes: perPostcode.size,
    paren: [...paren.entries()].map(([paar, postcodes]) => ({ paar, postcodes })),
    /* OVERLAP TUSSEN TWEE GEBIEDEN VAN HETZELFDE NETVLAK IS WEL EEN BOTSING.
       Dan zegt de bron twee dingen over dezelfde postcode op hetzelfde
       netvlak, en dan mag er niets worden samengevat. */
    botsingen_zelfde_netvlak: zelfdeNetvlak,
    ok: zelfdeNetvlak.length === 0,
    waarom: zelfdeNetvlak.length
      ? `${zelfdeNetvlak.length} paar/paren gebieden van hetzelfde netvlak delen een postcode; `
        + 'daarover valt niets samen te vatten'
      : 'overlap tussen een voedingsgebied en een TenneT-station is normaal: zij liggen op '
        + 'verschillende netvlakken boven dezelfde postcodes, en daarom blijven hun statussen apart.',
  };
}

/* ============================================================================
   HET TRANSPORTVORMENREGISTER AAN DE GEMETEN GEBIEDSSTAND
   ----------------------------------------------------------------------------
   HET GAT DAT HIER WORDT GEDICHT, gemeten op 4 december 2026.
   `transportvormenVoor()` in netbeheerder-intelligence.mjs selecteert op
   netbeheerdersleutel en op geografische beschikbaarheid. `geldtHier()` daar
   kijkt naar gemeentecode en provincie en NIET naar de gemeten stand per
   netvlak en per richting. Gevolg: een rapportage kan congestiemanagement,
   een capaciteitsbeperkingscontract of een alternatief transportrecht
   aanbieden in een gebied waar de gemeten stand geen enkele beperking laat
   zien — of juist zwijgen waar hij wél knelt.

   WAT DEZE FUNCTIE DAAROM DOET: zij legt de stand náást de vorm en zegt of de
   stand de vorm ONDERSTEUNT. Zij kiest niets, zij verwijdert niets uit de
   lijst en zij verzint geen urgentie.

   ───────── DRIE DINGEN DIE HET REGISTER NIET DRAAGT, EN DUS GEMETEN ────────
   GEEN RICHTING PER VORM. Gemeten over alle 39 vormen in
   data/netbeheerders/transportvormen.json: NUL dragen een veld met `richting`,
   `afname`, `opwek` of `teruglevering`. Een uitspraak als "deze vorm helpt bij
   terugleverkrapte" zou hier dus verzonnen zijn. De gemeten stand reist
   daarom PER RICHTING mee in de uitkomst, en de toeschrijving blijft aan de
   lezer.

   GEEN NETVLAK PER VORM. Idem: het register zegt niet of een vorm op het
   middenspanningsnet van de regionale netbeheerder of op het
   hoogspanningsnet van TenneT werkt. Daarom worden de netvlakken hier NIET
   samengevoegd maar doorgegeven zoals `machineleesbareStand()` ze levert —
   §17 verbiedt die samenvoeging uitdrukkelijk.

   EEN GEMEENTE IS GEEN CAPACITEITSGEBIED. Komt de stand uit
   `gebiedsstatusVoorGemeente()`, dan draagt zij vorm MEERDUIDIG en GEEN
   richting. Dan is de uitkomst NIET_VASTGESTELD met die reden, en niet
   "geen beperking".
   ========================================================================== */

/**
 * Of een transportvorm een gemeten knelpunt NODIG heeft om hier zinnig te zijn.
 *
 * DIT IS ONZE INDELING EN GEEN VELD VAN DE BRON, en daarom staat zij hier met
 * een reden per soort in plaats van als lijstje. De indeling gaat over de
 * SOORT uit het register (`soort`), niet over de familie: de familie zegt
 * welk product het is, de soort zegt wat voor instrument het is.
 *
 * `vraagt_knelpunt: true` betekent: deze vorm bestaat omdat er krapte is.
 * Zonder gemeten krapte is er geen gemeten grond om hem hier aan te bieden —
 * dat hij contractueel bestaat, blijft waar.
 */
export const SOORTGROND = Object.freeze({
  congestiemanagement: {
    vraagt_knelpunt: true,
    waarom: 'congestiemanagement is de wettelijke reactie op een tekort aan transportcapaciteit; '
      + 'zonder gemeten tekort is er niets te managen',
  },
  capaciteitsbeperkend: {
    vraagt_knelpunt: true,
    waarom: 'een capaciteitsbeperkingscontract ruilt capaciteit in voor een beperking, en die ruil '
      + 'heeft alleen zin waar de capaciteit krap is',
  },
  flexdienst: {
    vraagt_knelpunt: true,
    waarom: 'een flexdienst wordt door de netbeheerder ingekocht om een knelpunt te verzachten',
  },
  tijdsgebonden: {
    vraagt_knelpunt: true,
    waarom: 'een tijdsgebonden transportrecht bestaat omdat de capaciteit niet op elk uur '
      + 'beschikbaar is',
  },
  alternatief: {
    vraagt_knelpunt: true,
    waarom: 'een alternatief transportrecht is de route die de netbeheerder aanbiedt WANNEER een '
      + 'regulier recht niet kan worden afgegeven',
  },
  regulier: {
    vraagt_knelpunt: false,
    waarom: 'een reguliere transportovereenkomst is de normale weg en hangt niet aan een knelpunt',
  },
  groepscontract: {
    vraagt_knelpunt: false,
    waarom: 'een groepscontract is een contractvorm tussen meer partijen; hij kan ook zonder '
      + 'knelpunt worden gesloten',
  },
  collectief: {
    vraagt_knelpunt: false,
    waarom: 'een collectieve vorm is een samenwerkingsvorm en geen congestie-instrument',
  },
});

/**
 * De gemeten standen die een knelpunt AANTONEN, per richting.
 *
 * Leunt op `beperkt_afname` en `beperkt_teruglevering` uit
 * `machineleesbareStand()`, en die zijn met opzet drie-waardig:
 * true = ten minste één gemeten netvlak knelt, false = alle netvlakken gemeten
 * en geen knelt, null = niet vastgesteld. Die drie worden hier NIET tot twee
 * gemaakt; dat is precies de fout die GRIJS eerder als ruimte liet lezen.
 */
export const KNELPUNTSTAND = Object.freeze({
  GEMETEN_KNELPUNT: 'GEMETEN_KNELPUNT',
  GEMETEN_RUIMTE: 'GEMETEN_RUIMTE',
  NIET_VASTGESTELD: 'NIET_VASTGESTELD',
});

function knelpuntstandUit(stand) {
  if (!stand || typeof stand !== 'object') {
    return {
      stand: KNELPUNTSTAND.NIET_VASTGESTELD,
      waarom: 'er is geen gemeten gebiedsstand meegegeven; een ontbrekende stand is geen gebied '
        + 'zonder congestie',
      per_richting: null,
    };
  }
  if (stand.vorm === 'MEERDUIDIG') {
    return {
      stand: KNELPUNTSTAND.NIET_VASTGESTELD,
      waarom: `deze stand gaat over ${stand.gebieden ?? 'meer dan één'} capaciteitsgebieden en `
        + 'draagt daarom geen richting. Een gemeente is geen capaciteitsgebied en haar stand mag '
        + 'niet tot één uitspraak worden samengevat.',
      per_richting: null,
    };
  }
  if (stand.vorm !== 'PER_RICHTING') {
    return {
      stand: KNELPUNTSTAND.NIET_VASTGESTELD,
      waarom: `'${stand.vorm}' is geen bekende standvorm uit machineleesbareStand()`,
      per_richting: null,
    };
  }
  const perRichting = {
    [RICHTING.AFNAME]: { beperkt: stand.beperkt_afname ?? null, netvlakken: stand.afname || {} },
    [RICHTING.TERUGLEVERING]: {
      beperkt: stand.beperkt_teruglevering ?? null, netvlakken: stand.teruglevering || {},
    },
  };
  const waarden = Object.values(perRichting).map((r) => r.beperkt);
  /* `true` GAAT VOOR `null`, en `null` GAAT VOOR `false`. Knelt één gemeten
     richting, dan is er een knelpunt. Is er één richting niet vastgesteld en
     knelt de andere niet, dan is "er is ruimte" onhoudbaar. */
  if (waarden.some((b) => b === true)) {
    return {
      stand: KNELPUNTSTAND.GEMETEN_KNELPUNT,
      waarom: 'ten minste één gemeten netvlak knelt in ten minste één richting',
      per_richting: perRichting,
    };
  }
  if (waarden.every((b) => b === false)) {
    return {
      stand: KNELPUNTSTAND.GEMETEN_RUIMTE,
      waarom: 'alle netvlakken zijn in beide richtingen gemeten en geen enkele knelt',
      per_richting: perRichting,
    };
  }
  return {
    stand: KNELPUNTSTAND.NIET_VASTGESTELD,
    waarom: 'ten minste één netvlak draagt geen gemeten kleur. Eén gemeten TRANSPARANT naast een '
      + 'GRIJS is geen ruimte.',
    per_richting: perRichting,
  };
}

/**
 * Legt het transportvormenregister naast de gemeten gebiedsstand.
 *
 * @param {object[]} vormen de vormen uit `transportvormenVoor()` of
 *   `transportvormenVoorGemeente()`; elk met `sleutel`, `soort` en `status`
 * @param {object} stand    de uitkomst van `machineleesbareStand()`
 * @returns {{knelpunt: object, vormen: object[], ondersteund: number,
 *            zonder_gemeten_grond: number, onbekende_soorten: string[]}}
 */
export function koppelVormenAanStand(vormen, stand) {
  const knelpunt = knelpuntstandUit(stand);
  const lijst = Array.isArray(vormen) ? vormen : [];
  const onbekendeSoorten = new Set();

  const uit = lijst.map((v) => {
    const grond = SOORTGROND[v?.soort];
    if (!grond) {
      /* EEN ONBEKENDE SOORT VALT NIET STIL DOOR NAAR "ondersteund". Dat is de
         val waar deze repository eerder op is gevallen: een nieuwe waarde die
         aan de goede kant van de streep belandt omdat niemand hem heeft
         ingedeeld. */
      onbekendeSoorten.add(String(v?.soort));
      return {
        sleutel: v?.sleutel ?? null,
        soort: v?.soort ?? null,
        vraagt_knelpunt: null,
        gemeten_grond: false,
        waarom: `'${v?.soort}' staat niet in SOORTGROND, dus of deze vorm een gemeten knelpunt `
          + 'nodig heeft, is niet ingedeeld. Deel hem in voordat hij in een rapportage komt.',
      };
    }
    if (!grond.vraagt_knelpunt) {
      return {
        sleutel: v.sleutel,
        soort: v.soort,
        vraagt_knelpunt: false,
        /* EEN VORM DIE GEEN KNELPUNT NODIG HEEFT, HEEFT OOK GEEN GEMETEN
           GROND NODIG. `gemeten_grond: true` zou hier suggereren dat de stand
           hem ondersteunt, en dat doet de stand niet — hij doet er niets toe. */
        gemeten_grond: true,
        waarom: grond.waarom,
      };
    }
    if (knelpunt.stand === KNELPUNTSTAND.GEMETEN_KNELPUNT) {
      return {
        sleutel: v.sleutel, soort: v.soort, vraagt_knelpunt: true, gemeten_grond: true,
        waarom: `${grond.waarom}, en ${knelpunt.waarom}`,
      };
    }
    return {
      sleutel: v.sleutel, soort: v.soort, vraagt_knelpunt: true, gemeten_grond: false,
      waarom: knelpunt.stand === KNELPUNTSTAND.GEMETEN_RUIMTE
        ? `${grond.waarom}. Hier is echter gemeten dat ${knelpunt.waarom.toLowerCase()}, dus er is `
          + 'geen gemeten grond om deze vorm in dit gebied als urgent aan te bieden. Dat hij '
          + 'contractueel bestaat, blijft waar.'
        : `${grond.waarom}. De stand is hier niet vastgesteld (${knelpunt.waarom}), dus er is geen `
          + 'gemeten grond — en ook geen gemeten weerlegging.',
    };
  });

  return {
    knelpunt,
    vormen: uit,
    ondersteund: uit.filter((x) => x.gemeten_grond === true).length,
    zonder_gemeten_grond: uit.filter((x) => x.gemeten_grond === false).length,
    onbekende_soorten: [...onbekendeSoorten],
    /* HET VOORBEHOUD DAT UIT HET REGISTER ZELF VOLGT, en dat hier niet mag
       worden weggelaten: zonder richting en zonder netvlak per vorm is deze
       koppeling een ONDERSTEUNING en geen toewijzing. */
    voorbehoud:
      'Het transportvormenregister draagt per vorm geen richting en geen netvlak — gemeten over '
      + 'alle 39 vormen: nul. Deze koppeling zegt dus of de gemeten gebiedsstand een vorm '
      + 'ondersteunt, en nooit dat een vorm een specifieke richting of een specifiek netvlak '
      + 'oplost. De gemeten stand staat per richting in `knelpunt.per_richting`.',
  };
}

/** Of een gemeten gebiedsstatus volledig is: beide netvlakken bekend. */
export function volledigheidVanKoppeling(gebieden) {
  const netvlakken = new Set((gebieden || []).map((g) => g.gebied?.netvlak).filter(Boolean));
  const ontbreekt = Object.keys(NETVLAK).filter((n) => !netvlakken.has(n));
  const onbekend = (gebieden || []).flatMap((g) => (g.statussen || [])
    .filter((s) => s.status?.soort !== WAARDESOORT.GEMETEN)
    .map((s) => `${g.gebied?.netvlak}/${s.richting}`));
  return {
    netvlakken: [...netvlakken],
    ontbrekende_netvlakken: ontbreekt,
    onbekende_cellen: onbekend,
    volledig: ontbreekt.length === 0 && onbekend.length === 0,
    waarom: ontbreekt.length
      ? `voor ${ontbreekt.join(' en ')} is op dit adres geen gebied gekoppeld; een ontbrekend `
        + 'netvlak is geen netvlak zonder congestie'
      : (onbekend.length ? `${onbekend.length} cel(len) dragen geen gemeten kleurcode` : null),
  };
}
