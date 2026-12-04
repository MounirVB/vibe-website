/* ============================================================================
   AUTHORITY-PRODUCT 1 — MONITOR ALTERNATIEVE TRANSPORTMOGELIJKHEDEN
   ----------------------------------------------------------------------------
   §26 van de opdracht: "Een bulletin met drie offline fixtures is geen
   volwaardige Authority Engine." Gemeten op 3 december 2026 gaf
   `npm run authority:bulletin` precies dat: POORT GROEN, ITEMS = 3, alle drie
   uit `test/fixtures/besluittekst-*.html`. Dit product is het eerste van drie
   dat op een ECHT register staat in plaats van op fixtures.

   WAT HET REGISTER DRAAGT, gemeten op 3 december 2026 in
   `data/netbeheerders/transportvormen.json` (versie 1.0.0, actualiteitsdatum
   2026-11-30):

     39 transportvormen, elk met bron-URL, ophaaldatum, HTTP-status en bytes
      7 netbeheerders (liander, enexis, stedin, westland_infra, coteq, rendo,
        tennet), elk met ten minste één gemeten informatiebron
     11 families (blokstroom 7, csc 7, redispatch 6, reststroom 5, cbc 4,
        congestiemanagement 3, gto 3, ato 1, opslag 1, zonbalans 1,
        maatschappelijk_prioriteren 1)
      4 landelijke posten
     statussen: VOORWAARDELIJK 25, AANGEKONDIGD 4, ONBEKEND 3,
        NIET_BESCHIKBAAR 3, BESCHIKBAAR 2, PILOT 2

   WAAROM DIT PRODUCT EN NIET DE NETCONGESTIEMONITOR. De lijst in §26 noemt
   zeven mogelijke producten. De eerste twee rusten op de Capaciteitskaart, en
   `mag(GEBRUIKSVORM.SEO_PAGINA)` geeft daar GEWEIGERD — zie
   netcongestiemonitor.mjs voor de technische voorbereiding die daarvan over
   blijft. Dit register is het enige dat de ALTERNATIEVEN voor transport dekt,
   en het is per (vorm × netbeheerder) gemeten in plaats van per vorm. Dat is
   de eenheid waarin een ondernemer de vraag stelt.

   ───────────────────────── DE LENINGEN, EN GEEN TWEEDE WAARHEID ────────────
   Alles wat dit product over beschikbaarheid zegt, komt uit
   `scripts/rapport/netbeheerder-intelligence.mjs`: `laadRegister()`,
   `toetsRegister()`, `tellingPerStatus()`, `geldtHier()`, `verouderdWaarom()`,
   `transportvormenVoorGemeente()` en `LANDELIJK_VOORBEHOUD`. Er wordt hier
   GEEN eigen statusregel, GEEN eigen gebiedsregel en GEEN eigen
   verouderingsdrempel geschreven. Een monitor die zijn eigen oordeel naast dat
   van de rapportage zet, levert twee antwoorden op dezelfde vraag.

   WAT DIT PRODUCT ZELF TOEVOEGT, en dat is één ding: de TELLING over alle
   gemeenten. Voor elke vorm wordt `transportvormenVoorGemeente()` op alle 342
   gemeenten uit `data/geo/gemeenten.json` gedraaid en geteld in hoeveel
   gemeenten die vorm aantoonbaar geldt, mogelijk is of uitgesloten. Die
   telling draagt `herkomst: AFGELEID` — zij is onze afleiding op de gemeten
   gebiedsregels en geen uitspraak van een netbeheerder.
   ========================================================================== */
import { witteLijst } from '../../witte-lijst.mjs';
import { HERKOMST } from '../../rapport/bronnen.mjs';
import {
  laadRegister, laadGemeenten, toetsRegister, tellingPerStatus,
  transportvormenVoorGemeente, verouderdWaarom, netbeheerderUitRegister,
  VORMSTATUS, GEOSOORT, GELDIGHEID, LANDELIJK_VOORBEHOUD, MAX_OPHAALDAGEN, MAX_BRONDAGEN,
} from '../../rapport/netbeheerder-intelligence.mjs';
import { cijfer, ontbreekt } from './getal.mjs';
import { poortVoor } from './licentiepoort.mjs';

export const SLEUTEL = 'transportvormen';
export const TITEL = 'Monitor alternatieve transportmogelijkheden';

/** Wat een lezer bij een status moet begrijpen. Komt uit `_statusbetekenis`. */
export const STATUSLABEL = witteLijst({
  BESCHIKBAAR: 'Vandaag te gebruiken',
  VOORWAARDELIJK: 'Aan te vragen, met een harde voorwaarde',
  PILOT: 'Alleen met eerste gebruikers',
  AANGEKONDIGD: 'Aangekondigd, nog niet te contracteren',
  NIET_BESCHIKBAAR: 'Kan hier niet',
  BEEINDIGD: 'Gestopt voor nieuwe deelnemers',
  ONBEKEND: 'Niet gemeten',
});

/* De volgorde waarin vormen op een pagina staan. Wat vandaag kan, staat
   bovenaan; wat niet is gemeten, onderaan. Een monitor die op naam sorteert,
   zet een beëindigde regeling boven een beschikbare. */
const STATUSVOLGORDE = [
  VORMSTATUS.BESCHIKBAAR, VORMSTATUS.VOORWAARDELIJK, VORMSTATUS.PILOT,
  VORMSTATUS.AANGEKONDIGD, VORMSTATUS.NIET_BESCHIKBAAR, VORMSTATUS.BEEINDIGD,
  VORMSTATUS.ONBEKEND,
];

/** De bronnen van dit product, voor de licentiepoort. */
export const BRONNEN = Object.freeze([
  Object.freeze({
    sleutel: 'transportvormenregister',
    waarvoor: 'de transportvormen, hun statussen en de letterlijke voorwaarden van de netbeheerders',
  }),
  Object.freeze({
    sleutel: 'netbeheerder_register',
    waarvoor: 'welke netbeheerder bij een gemeente hoort, voor de telling over alle gemeenten',
  }),
  Object.freeze({
    sleutel: 'cbs_gebiedsindelingen',
    waarvoor: 'de gemeentelijst en de provincie per gemeente, voor de gebiedstoets',
  }),
]);

function vandaag() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Telt per vorm in hoeveel gemeenten hij aantoonbaar geldt.
 *
 * ÉÉN RONDE OVER DE GEMEENTEN, niet één per vorm. `transportvormenVoorGemeente()`
 * geeft voor één gemeente alle vormen in drie emmers terug; 342 aanroepen
 * dekken dus alle 39 vormen. De omgekeerde volgorde zou 39 × 342 aanroepen
 * zijn met dezelfde uitkomst.
 *
 * DRIE DINGEN DIE DEZE TELLING NIET IS, en ze staan in de uitkomst:
 *   · gemeenten met zekerheid VERDEELD leveren geen netbeheerder op en tellen
 *     dus bij GEEN ENKELE vorm mee. Dat is geen nul maar een onbepaalbaarheid;
 *   · een gemeente met zekerheid OVERWEGEND telt mee bij de netbeheerder met
 *     het grootste aandeel, terwijl een rand van die gemeente elders valt;
 *   · AANTOONBAAR zegt dat de vorm in dit GEBIED geldt, niet dat een
 *     afzonderlijke aansluiting hem krijgt.
 */
export function tellingPerGemeente({ register, gemeenten, nu = null } = {}) {
  const reg = register || laadRegister();
  const lijst = gemeenten || laadGemeenten();
  const peil = nu || vandaag();

  const per = new Map();
  for (const v of reg.transportvormen || []) {
    per.set(v.sleutel, { lokaal: 0, mogelijk: 0, uitgesloten: 0, landelijk: 0 });
  }

  let zonderNetbeheerder = 0;
  for (const g of lijst) {
    const uit = transportvormenVoorGemeente(g.gemeentecode, { register: reg, gemeenten: lijst, nu: peil });
    if (!uit.afleiding?.sleutel) zonderNetbeheerder += 1;
    for (const emmer of ['lokaal', 'mogelijk', 'uitgesloten', 'landelijk']) {
      for (const v of uit[emmer] || []) {
        const p = per.get(v.sleutel);
        if (p) p[emmer] += 1;
      }
    }
  }

  return {
    gemeenten_geteld: lijst.length,
    gemeenten_zonder_netbeheerder: zonderNetbeheerder,
    per: Object.fromEntries(per),
    waarom_zonder_netbeheerder:
      `Voor ${zonderNetbeheerder} van de ${lijst.length} gemeenten wijst het bewijsregister geen `
      + 'netbeheerder aan die als DE netbeheerder genoemd mag worden (zekerheid VERDEELD). Die '
      + 'gemeenten tellen bij geen enkele vorm mee. Dat is een onbepaalbaarheid en geen nul.',
  };
}

/** Het item van één transportvorm. */
function itemVan(vorm, { register, telling, nu }) {
  const redenen = verouderdWaarom(vorm, { nu });
  const nbSleutels = Array.isArray(vorm.netbeheerders) ? vorm.netbeheerders : [];
  const nbNamen = nbSleutels
    .map((s) => netbeheerderUitRegister(s, register))
    .filter(Boolean)
    .map((n) => n.naam);
  const t = telling.per[vorm.sleutel] || null;
  const geo = vorm.geografische_beschikbaarheid || { soort: GEOSOORT.ONBEKEND };

  /* De gemeentetelling is een AFGELEIDE en zegt dat met zoveel woorden. Bij een
     landelijke vorm is de telling zinloos als beschikbaarheid: zij staat er
     dan met het landelijke voorbehoud erbij. */
  const gemeentecijfer = t
    ? cijfer({
      sleutel: 'gemeenten_aantoonbaar',
      titel: 'Gemeenten waar deze vorm aantoonbaar geldt',
      waarde: vorm.landelijk === true ? t.landelijk : t.lokaal,
      eenheid: 'gemeenten',
      bron: 'Eigen beoordeling van Vibe Energy op het transportvormenregister en het netbeheerderregister',
      gemeten: nu,
      herkomst: HERKOMST.AFGELEID,
      dekking: `over ${telling.gemeenten_geteld} gemeenten getoetst`,
      let_op: vorm.landelijk === true
        ? LANDELIJK_VOORBEHOUD
        : 'Aantoonbaar gaat over het GEBIED. Of een afzonderlijke aansluiting deze vorm krijgt, '
          + 'beslist de netbeheerder op de aanvraag.',
    })
    : ontbreekt({
      sleutel: 'gemeenten_aantoonbaar',
      titel: 'Gemeenten waar deze vorm aantoonbaar geldt',
      waarom: 'deze vorm staat niet in de gemeentetelling; dat kan alleen wanneer het register '
        + 'tussen twee aanroepen is gewijzigd.',
    });

  return {
    sleutel: vorm.sleutel,
    titel: vorm.naam,
    familie: vorm.familie,
    soort: vorm.soort,
    status: vorm.status,
    status_label: STATUSLABEL[vorm.status] || vorm.status,
    status_reden: vorm.status_reden,
    landelijk: vorm.landelijk === true,
    landelijk_voorbehoud: vorm.landelijk === true ? LANDELIJK_VOORBEHOUD : null,
    netbeheerders: nbSleutels,
    netbeheerder_namen: nbNamen,
    aanvraagbaar: vorm.aanvraagbaar,
    doelgroep: vorm.doelgroep,
    geo: {
      soort: geo.soort,
      toelichting: geo.toelichting || null,
      provincies: geo.provincies || [],
      gemeenten: geo.gemeenten || [],
    },
    voorwaarden: vorm.voorwaarden || [],
    benodigde_gegevens: vorm.benodigde_gegevens || [],
    geldig_tot: vorm.geldig_tot || null,
    geldig_tot_reden: vorm.geldig_tot_reden || null,
    let_op: vorm.let_op || [],
    niet_gemeten_voor: vorm.niet_gemeten_voor || [],
    verouderd: redenen.length > 0,
    verouderd_redenen: redenen,
    bron: {
      url: vorm.bron?.url || null,
      opgehaald: vorm.bron?.opgehaald || null,
      http_status: vorm.bron?.http_status ?? null,
      bytes: vorm.bron?.bytes ?? null,
      datum_bron: vorm.bron?.datum_bron || null,
    },
    aanvullende_bronnen: [
      ...(vorm.aanvullende_bron ? [vorm.aanvullende_bron] : []),
      ...(vorm.aanvullende_bronnen || []),
    ],
    cijfers: [gemeentecijfer],
    telling: t,
    /* WAT ER BIJ DEZE VORM NIET VASTSTAAT. Per pagina, en niet alleen in de
       bijlage van het product: wie één vorm leest, moet daar zien wat er voor
       DEZE vorm niet is gemeten. */
    gaten: [
      ...(geo.soort === GEOSOORT.PER_STATION
        ? [{
          wat: 'Of deze vorm op een afzonderlijk adres kan',
          waarom:
            'de netbeheerder beslist dit per transformatorstation. Welk station bij een adres hoort, '
            + 'staat niet in dit register en is niet uit een gemeentecode af te leiden.',
        }]
        : []),
      ...(geo.soort === GEOSOORT.ALLEEN_CONGESTIEGEBIED
        ? [{
          wat: 'Welke gebieden congestiegebied zijn',
          waarom:
            'deze vorm geldt alleen binnen een congestiegebied. Welke gebieden dat zijn, staat in de '
            + 'Capaciteitskaart, en die is voor een openbaar artefact geweigerd; zie de '
            + 'netcongestiemonitor.',
        }]
        : []),
      ...(vorm.niet_gemeten_voor || []).map((s) => ({
        wat: `Niet gemeten voor ${netbeheerderUitRegister(s, register)?.naam || s}`,
        waarom:
          'deze vorm is voor die netbeheerder in deze ronde niet onderzocht. Afwezigheid is geen '
          + 'uitspraak dat die netbeheerder de vorm niet heeft.',
      })),
      ...(redenen.length
        ? [{
          wat: 'De meting is verouderd',
          waarom: redenen.map((r) => `${r.code} — ${r.waarom}`).join('; '),
        }]
        : []),
      ...(vorm.aanvraagbaar === 'ONBEKEND'
        ? [{
          wat: 'Of deze vorm aan te vragen is',
          waarom: 'het register draagt hier ONBEKEND: op de gemeten pagina is geen aanvraag- of '
            + 'interesseroute gevonden, en dat is niet hetzelfde als dat zij niet bestaat.',
        }]
        : []),
    ],
    /* DE INTERNE LINK NAAR PRODUCT 2. De gemeentetelling hierboven komt uit
       dezelfde gemeentelijst als dat product; de lezer die wil weten wat er in
       zo'n gemeente staat, hoort daar één klik vandaan te zijn. */
    links: [{
      pad: '../gemeentelijke-energieprofielen/index.html',
      titel: 'Gemeentelijke energieprofielen',
      waarom: 'de gemeenten waarover de telling hierboven gaat, met hun panden, bouwjaren en zonvermogen',
    }],
  };
}

/**
 * Het hele product.
 *
 * @param {{peildatum?: string, register?: object, gemeenten?: object[]}} [opties]
 */
export function maakProduct(opties = {}) {
  const register = opties.register || laadRegister();
  const gemeenten = opties.gemeenten || laadGemeenten();
  const nu = opties.peildatum || vandaag();

  /* DE REGISTERPOORT DRAAIT EERST EN BLOKKEERT. Zou een product op een register
     met een onbekende status of een vorm zonder bron-URL worden gebouwd, dan
     staat die fout in het product en niet in de poort. */
  const registerpoort = toetsRegister({ register });

  const poort = poortVoor({ sleutel: SLEUTEL, bronnen: BRONNEN });
  const telling = tellingPerGemeente({ register, gemeenten, nu });

  const vormen = [...(register.transportvormen || [])].sort((a, b) => {
    const d = STATUSVOLGORDE.indexOf(a.status) - STATUSVOLGORDE.indexOf(b.status);
    if (d !== 0) return d;
    return String(a.familie).localeCompare(String(b.familie))
      || String(a.naam).localeCompare(String(b.naam));
  });

  const items = vormen.map((v) => itemVan(v, { register, telling, nu }));
  const perStatus = tellingPerStatus(register);
  const families = [...new Set(vormen.map((v) => v.familie))].sort();
  const nbs = register.netbeheerders || [];

  const verouderd = items.filter((i) => i.verouderd);

  const bronmeting = {
    register_versie: register.versie,
    opgesteld: register.opgesteld,
    actualiteitsdatum: register.actualiteitsdatum,
    paginas: nbs.flatMap((n) => (n.informatiebronnen || []).map((b) => ({
      netbeheerder: n.naam, wat: b.wat, url: b.url, opgehaald: b.opgehaald,
      http_status: b.http_status, bytes: b.bytes,
    }))),
  };

  const kerncijfers = [
    cijfer({
      sleutel: 'vormen_totaal',
      titel: 'Transportvormen in het register',
      waarde: vormen.length,
      eenheid: 'vormen',
      bron: `Transportvormenregister ${register.versie}`,
      gemeten: register.actualiteitsdatum,
      dekking: `eenheid is (vorm × netbeheerder); ${nbs.length} netbeheerders, ${families.length} families`,
    }),
    cijfer({
      sleutel: 'netbeheerders',
      titel: 'Netbeheerders waarvan pagina\'s zijn gemeten',
      waarde: nbs.length,
      eenheid: 'netbeheerders',
      bron: `Transportvormenregister ${register.versie}`,
      gemeten: register.actualiteitsdatum,
      dekking: `${bronmeting.paginas.length} gemeten pagina's, elk met HTTP-status en bytegrootte`,
    }),
    cijfer({
      sleutel: 'aanvraagbaar',
      titel: 'Vormen met een aanvraag- of interesseroute op de gemeten pagina',
      waarde: vormen.filter((v) => v.aanvraagbaar === true).length,
      eenheid: 'vormen',
      bron: `Transportvormenregister ${register.versie}`,
      gemeten: register.actualiteitsdatum,
      let_op: 'Aanvraagbaar betekent dat er een route bestaat, niet dat de aanvraag wordt toegekend.',
    }),
    cijfer({
      sleutel: 'landelijk',
      titel: 'Landelijke regelingen en kaders',
      waarde: vormen.filter((v) => v.landelijk === true).length,
      eenheid: 'posten',
      bron: `Transportvormenregister ${register.versie}`,
      gemeten: register.actualiteitsdatum,
      let_op: LANDELIJK_VOORBEHOUD,
    }),
    cijfer({
      sleutel: 'gemeenten_getoetst',
      titel: 'Gemeenten waarover de gebiedstoets is gedraaid',
      waarde: telling.gemeenten_geteld,
      eenheid: 'gemeenten',
      bron: 'CBS Gebiedsindelingen (data/geo/gemeenten.json) en het netbeheerderregister',
      gemeten: nu,
      herkomst: HERKOMST.AFGELEID,
      dekking: `${telling.gemeenten_zonder_netbeheerder} daarvan leveren geen aanwijsbare netbeheerder op`,
      let_op: telling.waarom_zonder_netbeheerder,
    }),
    verouderd.length
      ? cijfer({
        sleutel: 'verouderd',
        titel: 'Vormen waarvan de meting of de brondatum te oud is',
        waarde: verouderd.length,
        eenheid: 'vormen',
        bron: 'Eigen beoordeling van Vibe Energy op de ophaaldata in het register',
        gemeten: nu,
        herkomst: HERKOMST.AFGELEID,
        dekking: `grenzen: ${MAX_OPHAALDAGEN} dagen sinds de laatste ophaling, ${MAX_BRONDAGEN} dagen voor de datum op de bron zelf`,
      })
      : cijfer({
        sleutel: 'verouderd',
        titel: 'Vormen waarvan de meting of de brondatum te oud is',
        waarde: 0,
        eenheid: 'vormen',
        bron: 'Eigen beoordeling van Vibe Energy op de ophaaldata in het register',
        gemeten: nu,
        herkomst: HERKOMST.AFGELEID,
        dekking: `getoetst over alle ${vormen.length} vormen met de grenzen ${MAX_OPHAALDAGEN} en ${MAX_BRONDAGEN} dagen`,
        let_op: 'Nul verouderde vormen is hier een meting en geen aanname: elke vorm draagt een '
          + 'ophaaldatum, dus er is niets ongetoetst gebleven.',
      }),
  ];

  const grafieken = [
    {
      sleutel: 'per_status',
      titel: 'Vormen per status',
      eenheid: 'vormen',
      bron: `Transportvormenregister ${register.versie}`,
      gemeten: register.actualiteitsdatum,
      posten: STATUSVOLGORDE
        .filter((s) => perStatus[s])
        .map((s) => ({ label: `${s} — ${STATUSLABEL[s]}`, waarde: perStatus[s] })),
      waarom_leeg: null,
    },
    {
      sleutel: 'per_familie',
      titel: 'Vormen per familie',
      eenheid: 'vormen',
      bron: `Transportvormenregister ${register.versie}`,
      gemeten: register.actualiteitsdatum,
      posten: families
        .map((f) => ({ label: f, waarde: vormen.filter((v) => v.familie === f).length }))
        .sort((a, b) => b.waarde - a.waarde),
      waarom_leeg: null,
    },
    {
      sleutel: 'per_netbeheerder',
      titel: 'Vormen per netbeheerder',
      eenheid: 'vormen',
      bron: `Transportvormenregister ${register.versie}`,
      gemeten: register.actualiteitsdatum,
      posten: nbs
        .map((n) => ({
          label: n.naam,
          waarde: vormen.filter((v) => Array.isArray(v.netbeheerders) && v.netbeheerders.includes(n.sleutel)).length,
        }))
        .sort((a, b) => b.waarde - a.waarde),
      waarom_leeg: null,
      let_op: 'De vier landelijke posten staan hier bij geen enkele netbeheerder; zij gelden voor alle.',
    },
  ];

  /* DE FILTERS ZIJN PAGINA'S EN GEEN SCRIPT. Zie render.mjs voor de reden. */
  const filters = [
    {
      naam: 'status',
      titel: 'Op status',
      posten: STATUSVOLGORDE
        .filter((s) => perStatus[s])
        .map((s) => ({
          waarde: s,
          label: `${s} — ${STATUSLABEL[s]}`,
          aantal: perStatus[s],
          sleutels: items.filter((i) => i.status === s).map((i) => i.sleutel),
        })),
    },
    {
      naam: 'familie',
      titel: 'Op familie',
      posten: families.map((f) => ({
        waarde: f,
        label: f,
        aantal: items.filter((i) => i.familie === f).length,
        sleutels: items.filter((i) => i.familie === f).map((i) => i.sleutel),
      })),
    },
    {
      naam: 'netbeheerder',
      titel: 'Op netbeheerder',
      posten: nbs.map((n) => ({
        waarde: n.sleutel,
        label: n.naam,
        aantal: items.filter((i) => i.netbeheerders.includes(n.sleutel)).length,
        sleutels: items.filter((i) => i.netbeheerders.includes(n.sleutel)).map((i) => i.sleutel),
      })),
    },
  ];

  /* DE VERGELIJKING. Familie × netbeheerder, met de statussen in de cel. Een
     lege cel betekent NIET GEMETEN en dat staat in de legenda — het register
     zegt dat zelf in `_veldbetekenis.niet_gemeten_voor`. */
  const vergelijking = {
    titel: 'Welke familie bij welke netbeheerder',
    kolommen: nbs.map((n) => ({ sleutel: n.sleutel, label: n.naam })),
    rijen: families.map((f) => ({
      label: f,
      cellen: nbs.map((n) => {
        const inCel = items.filter((i) => i.familie === f && i.netbeheerders.includes(n.sleutel));
        if (!inCel.length) {
          const nietGemeten = items.some((i) => i.familie === f && i.niet_gemeten_voor.includes(n.sleutel));
          return {
            tekst: 'niet gemeten',
            titel: nietGemeten
              ? `Het register noemt ${n.naam} uitdrukkelijk in niet_gemeten_voor voor deze familie.`
              : `Deze familie is voor ${n.naam} in deze ronde niet onderzocht. Afwezigheid is geen `
                + 'uitspraak dat deze netbeheerder de vorm niet heeft.',
            leeg: true,
          };
        }
        const statussen = [...new Set(inCel.map((i) => i.status))];
        return {
          tekst: statussen.map((s) => `${s} (${inCel.filter((i) => i.status === s).length})`).join(', '),
          titel: inCel.map((i) => i.titel).join(' · '),
          leeg: false,
        };
      }),
    })),
    lege_cel_betekent:
      'Een cel met "niet gemeten" betekent dat deze familie voor deze netbeheerder in de ronde van '
      + `${register.actualiteitsdatum} niet is onderzocht. Het register zegt dat zelf: afwezigheid in `
      + '`netbeheerders` betekent niet dat die netbeheerder de vorm niet heeft. Er staat daarom geen '
      + 'streepje en geen nul.',
    landelijk_niet_in_de_tabel:
      `De ${vormen.filter((v) => v.landelijk === true).length} landelijke posten staan niet in deze `
      + 'tabel: zij horen bij geen enkele netbeheerder en zouden als kolomvulling lezen als lokale '
      + 'beschikbaarheid.',
  };

  const gaten = [
    ...(register._niet_vastgesteld || []).map((t) => ({ wat: 'Niet vastgesteld', waarom: t })),
    ...(register._gemeten_maar_niet_beoordeeld?.paginas || []).map((p) => ({
      wat: `Gemeten maar niet beoordeeld: ${p.wat} (${p.netbeheerder})`,
      waarom: `HTTP ${p.http_status}, ${p.bytes} bytes, opgehaald ${p.opgehaald}. De inhoud is niet `
        + `beoordeeld, dus er staat geen transportvorm voor in het register. ${p.url}`,
    })),
    {
      wat: 'Gemeenten zonder aanwijsbare netbeheerder',
      waarom: telling.waarom_zonder_netbeheerder,
    },
  ];

  return {
    sleutel: SLEUTEL,
    titel: TITEL,
    ondertitel:
      'Wat een onderneming kan aanvragen wanneer er geen gewone transportcapaciteit is — per vorm, '
      + 'per netbeheerder, met de voorwaarde die de netbeheerder zelf publiceert.',
    peildatum: nu,
    uitgifte: poort,
    registerpoort,
    actualiteit: {
      bron_actualiteitsdatum: register.actualiteitsdatum,
      register_versie: register.versie,
      opgesteld: register.opgesteld,
      verouderde_vormen: verouderd.map((v) => ({ sleutel: v.sleutel, redenen: v.verouderd_redenen })),
      grenzen: { max_ophaaldagen: MAX_OPHAALDAGEN, max_brondagen: MAX_BRONDAGEN },
      waarom:
        `Elke vorm draagt de datum waarop zijn pagina is opgehaald. Op ${nu} zijn `
        + `${verouderd.length} van de ${vormen.length} vormen verouderd volgens de grenzen van `
        + `${MAX_OPHAALDAGEN} dagen (ophaling) en ${MAX_BRONDAGEN} dagen (datum op de bron zelf). `
        + 'Die twee grenzen zijn een keuze van Vibe Energy: netbeheerders publiceren geen '
        + 'actualiteitsbelofte.',
    },
    kerncijfers,
    grafieken,
    filters,
    vergelijking,
    items,
    gaten,
    methodologie: [
      'De eenheid van dit register is (vorm × netbeheerder) en niet (vorm). Blokstroom bij Liander '
      + 'is niet hetzelfde product als Blokstroom bij Enexis: de gebieden, de tijdsblokken, de '
      + 'looptijd en de vraag of vast vermogen inwisselbaar is, verschillen aantoonbaar.',
      'Elke voorwaarde in dit product is een letterlijk citaat van de gemeten pagina. Er staat geen '
      + 'samengevatte voorwaarde in, want een samenvatting leest als een uitspraak van de '
      + 'netbeheerder.',
      'De statussen komen uit `_statusbetekenis` in het register. ONBEKEND is geen NIET_BESCHIKBAAR: '
      + 'het eerste zegt dat wij het niet weten, het tweede dat de netbeheerder het uitsluit.',
      'De gemeentetelling per vorm is een afgeleide van Vibe Energy. Zij draait '
      + '`transportvormenVoorGemeente()` over alle gemeenten en telt in welke emmer de vorm valt. '
      + 'AANTOONBAAR gaat over het gebied en nooit over een afzonderlijke aansluiting.',
      'Er staat geen tarief in dit product, op één uitzondering: waar een netbeheerder zelf een '
      + 'tariefregel publiceert, staat die regel in de voorwaarden met de bron erbij. '
      + 'Rekenvoorbeelden op netbeheerderpagina\'s zijn geen gepubliceerd tarief en staan er niet in.',
      'Welke gebieden congestiegebied zijn, staat hier NIET. Dat gegeven zit in de Capaciteitskaart '
      + 'en die is voor een openbaar artefact geweigerd; zie de netcongestiemonitor.',
    ],
    bronmeting,
    voorbehoud: [
      'Dit is geen aanvraag en geen toezegging. Wat hier staat, is wat een netbeheerder op zijn '
      + 'eigen pagina publiceert, met de datum waarop wij die pagina hebben gelezen.',
      LANDELIJK_VOORBEHOUD,
      'Een status in dit product gaat over het aanbod van de netbeheerder. Of een vorm op een '
      + 'afzonderlijke aansluiting kan, beslist de netbeheerder op de aanvraag — vaak per '
      + 'transformatorstation, en die koppeling staat niet in dit register.',
    ],
    cta: {
      kop: 'Wat Vibe Energy hiermee doet',
      tekst:
        'Vibe Energy zoekt per locatie uit welke van deze vormen aantoonbaar van toepassing is, '
        + 'welke gegevens de netbeheerder daarvoor vraagt en wat er technisch nodig is om eraan te '
        + 'kunnen meedoen.',
      /* DE HANDELING. Dit register gaat over de vormen die naast een gewone
         aansluiting bestaan; netcongestie.html is de pagina die dat
         onderwerp op de website draagt. */
      handelingen: [
        {
          pad: '/netcongestie.html',
          label: 'Netcongestie en de vormen die er naast bestaan',
          waarom: 'de pagina op de website over congestie en de routes eromheen',
          conversie: false,
        },
        {
          pad: '/aanvraag/index.html',
          label: 'Laten uitzoeken welke vorm hier van toepassing is',
          waarom: 'de aanvraagreis van Vibe Energy; geen capaciteit en geen vergoeding wordt beloofd',
          conversie: true,
        },
      ],
      waarmaakbaar_omdat:
        'Die belofte rust op dit register: per vorm staat er wat de netbeheerder eist en welke '
        + 'gegevens een klant moet aanleveren. Er wordt geen capaciteit en geen vergoeding beloofd.',
    },
    seo: {
      titel: `${TITEL} — ${vormen.length} vormen bij ${nbs.length} netbeheerders`,
      omschrijving:
        `Per transportvorm en per netbeheerder: status, voorwaarde, benodigde gegevens en de datum `
        + `waarop de pagina van de netbeheerder is gelezen. ${vormen.length} vormen, gemeten op `
        + `${register.actualiteitsdatum}.`,
      robots: 'noindex, nofollow, noarchive',
      taal: 'nl',
    },
  };
}

export { GELDIGHEID };
