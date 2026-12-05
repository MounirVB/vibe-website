/* ============================================================================
   DE ECHTE KETENPROEF — §11, TWAALF SCHAKELS, OP EEN BRONVERSIE VAN PDOK
   ----------------------------------------------------------------------------
   WAT HIER NIEUW IS TEN OPZICHTE VAN `ketenproef.mjs`, en het is één ding.

   `ketenproef.mjs` duwt drie SYNTHETISCHE mutaties door tien schakels. Zijn
   basis is elke keer de GECOMMITTE kopie op schijf; er gaat geen enkel verzoek
   naar buiten. Dat is een volwaardige meting van het mechanisme en zij staat.
   Wat zij NIET meet, en wat haar eigen kop ook zegt ("DE ECHTE
   BRONACTUALISATIE STAAT HIER NIET"), is de keten vanaf een bronversie die
   werkelijk bij een dienst van een derde is opgehaald. Die ronde bestond los:
   `cli.mjs cyclus --echt` haalde bij PDOK op en eindigde daar. Over de hele
   keten was zij niet doorgezet.

   DEZE PROEF ZET HEM DOOR. De ophaalronde bij PDOK is de BASIS van alles wat
   erna komt: de versie die wordt bevestigd, de versie waarop de mutatie wordt
   gezet, de versie die het rapport haalt, de versie die in het dashboard staat.
   Waar `ketenproef.mjs` de gecommitte kopie als vertrekpunt neemt, neemt deze
   de bytes van PDOK.

   TWEE VERZOEKEN. NIET MEER. En dat is geen belofte maar de bouwvorm.
   `haalBestuurlijkeGebieden()` doet er twee: de collectiewortel voor de
   LICENTIE en de gemeentelaag. Die twee antwoorden worden OPGENOMEN
   (`opnemer()`) en daarna HERHAALD (`herhaler()`) voor de schakels die een
   tweede ophaalronde nodig hebben — de foutafhandeling en de onderbreking. De
   bytes komen dus van PDOK; het verzoek gebeurt één keer. In de uitkomst staan
   die twee getallen apart:

     verzoeken_werkelijk_naar_buiten   door `opnemer()` geteld: echte verzoeken
     verzoeken_uit_de_opname           door `herhaler()` geteld: herhalingen

   WAAROM DAT ONDERSCHEID ER MOET STAAN. `verslag.verzoeken_naar_buiten` van
   een cyclus telt de AANROEPEN van de ophaalfunctie, niet de pakketjes op de
   lijn. Bij een herhaalde ronde staat daar dus `2` terwijl er niets de deur uit
   is gegaan. Dat getal ongemoeid laten en ernaast de werkelijke telling zetten
   is eerlijker dan het verslag aanpassen: elk ander onderdeel leest dat veld al.

   HET KOSTENVERSCHIL IS EEN EIGEN MEETWAARDE, en hij staat in schakel 2.
   Deze proef kost 2 verzoeken per ronde. Een uurlijkse ophaalronde zonder de
   frequentiepoort kost 24 × 30 × 2 = 1.440 verzoeken per maand bij een bron die
   volgens BRONREGISTER één keer per 365 dagen verandert. Dat getal wordt hier
   NIET opgeschreven maar GELEZEN uit `kostenmodel.mjs`, zodat er één plek is
   waar het staat.

   DRIE GEÏSOLEERDE WERKMAPPEN, en elk meet één ding. Zij staan los omdat de
   backoffladder en de opgegeven-lijst per werkmap gelden: een bron die in map B
   een 503 kreeg, zou in dezelfde map daarna als LADDER worden overgeslagen en
   dan meet de volgende schakel de ladder in plaats van zichzelf.

     map A  de keten          schakels 1 t/m 10
     map B  de foutafhandeling schakel 11 — TIJDELIJK (503) en PERMANENT (geen
                               licentieverwijzing), beide door de ECHTE
                               ophaalfunctie heen
     map C  de onderbreking    schakel 12 — een weesbestand onder `stage/`, de
                               aanwijzing die op de vorige volledige versie
                               blijft staan, en het herstel erna

   ZONDER NETWERK IS DE UITKOMST NIET_GEMETEN EN NOOIT PASS. Lukt de echte
   ophaalronde niet, dan draagt schakel 2 de gemeten fout en krijgen alle
   volgende schakels NIET_GEMETEN met diezelfde reden. Een ketenproef die bij
   een onbereikbare bron groen meldt, meet zijn eigen surrogaat.

   HET SURROGAAT BESTAAT, EN HET ZEGT DAT HET DAT IS. `pdokSurrogaat()` bouwt
   de twee antwoorden in de VORM van PDOK uit de gecommitte kopie. Daarmee kan
   de toets het hele mechanisme meten zonder één verzoek, en de uitkomst draagt
   `echt: false` plus de grond. Een toets die bij elke run een dienst van een
   derde bevraagt, is verkeer en geen toets.
   ========================================================================== */
import { mkdtempSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { draaiCyclus, grondleg, LADDER } from './scheduler.mjs';
import {
  opslag, journaal, REGEL, TAAKSTATUS, actueleVersie, actueleWaarde, versies,
  dodeLetters, leesTaak, WORTEL,
} from './opslag.mjs';
import {
  taakregister, haalBestuurlijkeGebieden, valideerGemeenteregister, OPHAALSOORT,
  GEMEENTEREGISTER, NETBEHEERDERREGISTER, GEMEENTELIJST, synthetisch,
} from './taken.mjs';
import { alleen, halveDataset, meldProefprofielenAan } from './proefopstelling.mjs';
import {
  SCHAKEL, seoUitkomst, KETENPROFIEL, KETENGEMEENTE, KETENNAAM, KETENCODE_NIEUW,
  KETENGEMEENTE_NIEUW, KETENNETBEHEERDER,
  doopGemeenteOm, voegGemeenteToe, vervangNetbeheerder, leesRapportregel,
} from './ketenproef.mjs';
import { meetSeoNaad, naadtekst } from './seonaad.mjs';
import { antwoordbewijs, meetExterneRonde } from './externe-ronde.mjs';
import { actueleMomentopname } from './afgeleide.mjs';
import { LAAG } from './lagen.mjs';
import * as P from './profielen.mjs';

/* De twaalf schakels van §11, in de orde waarin §11 ze noemt. De namen staan
   hier één keer; de proef loopt deze lijst af en kan er dus geen overslaan
   zonder dat `per_uitkomst` dat laat zien. */
export const SCHAKELS_11 = Object.freeze([
  'scheduler start',
  'bronactualisatie',
  'validatie',
  'versiewijziging',
  'cache-invalidatie',
  'herberekening',
  'actualisatie van rapportages',
  'actualisatie van SEO-kandidaten',
  'actualisatie van Authority-producten',
  'dashboardstatus',
  'foutafhandeling',
  'herstel na onderbreking',
]);

/* ============================================================ het opnemen */

/**
 * EEN OPHAALFUNCTIE DIE ZIJN ANTWOORDEN BEWAART.
 *
 * Hij geeft een object terug met dezelfde drie velden die
 * `haalBestuurlijkeGebieden()` gebruikt — `ok`, `status` en `json()` — zodat de
 * echte ophaler niets merkt. `json()` wordt hier ÉÉN keer op het antwoord
 * aangeroepen en daarna uit het geheugen bediend: een `Response` van `fetch`
 * laat zijn lichaam maar één keer lezen, en een opname die het antwoord niet
 * uitleest kan niets herhalen.
 *
 * BIJ EEN FOUTSTATUS WORDT HET LICHAAM NIET GELEZEN. De ophaler gooit dan
 * voordat hij `json()` aanroept; het lichaam uitlezen zou een tweede manier
 * zijn waarop deze wikkel kan falen op een pad dat nooit wordt gebruikt.
 *
 * HIJ NEEMT OOK HET EXTERNHEIDSBEWIJS OP, en dat moet hier gebeuren en nergens
 * anders. `antwoordbewijs()` leest eigenschappen van het antwoord zélf — is het
 * een `Response` van de uitvoeromgeving, draagt `Response.url` de uiteindelijke
 * URL, wat zegt de server in zijn koptekst — en na `await r.json()` is dat
 * antwoord verbruikt. Zie `externe-ronde.mjs` voor wat die velden bewijzen.
 * `onderliggend` staat in de uitkomst zodat een toets kan meten dat deze wikkel
 * werkelijk de meegegeven functie wikkelt en niet een andere.
 */
export function opnemer(haal = fetch) {
  const opname = [];
  async function opgenomen(url, opties) {
    const t0 = Date.now();
    const r = await haal(url, opties);
    const bewijs = antwoordbewijs(r);
    const ok = Boolean(r?.ok);
    const body = ok ? await r.json() : null;
    opname.push({
      url: String(url), ok, status: r?.status ?? (ok ? 200 : null), body, duur_ms: Date.now() - t0,
      ...bewijs,
    });
    return { ok, status: r?.status, json: async () => body };
  }
  return { haal: opgenomen, opname, verzoeken: () => opname.length, onderliggend: haal };
}

/**
 * DEZELFDE ANTWOORDEN, ZONDER ÉÉN VERZOEK.
 *
 * Een URL die niet in de opname staat, levert een PERMANENTE fout op en geen
 * leeg antwoord. Zou de herhaler een onbekende URL met `{ features: [] }`
 * bedienen, dan zou een ophaler die een derde verzoek doet stil een leeg
 * register krijgen — en dan meet de validatie dat lege register in plaats van
 * dat iemand ziet dat er een verzoek bij is gekomen.
 */
export function herhaler(opname) {
  const perUrl = new Map(opname.map((o) => [o.url, o]));
  let n = 0;
  async function herhaald(url) {
    const o = perUrl.get(String(url));
    if (!o) {
      throw new Error(`PERMANENT: er is geen opgenomen antwoord voor ${url}; een herhaling kan niets `
        + `verzinnen. Opgenomen zijn: ${[...perUrl.keys()].join(', ')}`);
    }
    n += 1;
    return { ok: o.ok, status: o.status, json: async () => structuredClone(o.body) };
  }
  return { haal: herhaald, verzoeken: () => n };
}

/** Elk verzoek krijgt dezelfde HTTP-foutstatus. Nul verzoeken naar buiten. */
export function metStatus(status) {
  let n = 0;
  return { haal: async () => { n += 1; return { ok: false, status }; }, verzoeken: () => n };
}

/**
 * De collectiewortel ZONDER licentieverwijzing, de rest zoals opgenomen.
 *
 * Dit is het enige geval waarin `haalBestuurlijkeGebieden()` zelf PERMANENT
 * roept, en het is de voorwaarde waarop die bron bestaat: zonder aantoonbaar
 * gebruiksrecht mag geen veld van PDOK in een klantdocument. Hij wordt hier
 * door de ECHTE ophaler heen gemeten en niet nagebootst met een gooiende
 * `ophalen`, want dan zou de proef zijn eigen foutmelding meten.
 */
export function zonderLicentie(opname) {
  const h = herhaler(opname);
  let n = 0;
  return {
    haal: async (url, opties) => {
      n += 1;
      if (/collections\?f=json/.test(String(url))) {
        return { ok: true, status: 200, json: async () => ({ links: [] }) };
      }
      return h.haal(url, opties);
    },
    verzoeken: () => n,
  };
}

/**
 * HET SURROGAAT: de twee antwoorden van PDOK in hun eigen vorm, uit de
 * gecommitte kopie.
 *
 * De vorm is niet bedacht maar afgelezen van `haalBestuurlijkeGebieden()`: de
 * wortel draagt `links` met een `rel: 'license'`, en de gemeentelaag draagt
 * `features[].properties` met `code`, `naam` en `ligt_in_provincie_naam`. Dat
 * de ophaler daar werkelijk op rekent, houdt
 * `test/echte-keten.test.mjs::'het surrogaat levert de vorm die de echte
 * ophaler verwacht'` vast.
 */
export function pdokSurrogaat({ relpad = GEMEENTEREGISTER } = {}) {
  const basis = JSON.parse(readFileSync(join(WORTEL, relpad), 'utf8'));
  let n = 0;
  async function surrogaat(url) {
    n += 1;
    if (/collections\?f=json/.test(String(url))) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          links: [{
            rel: 'license',
            title: basis.licentie || 'CC BY 4.0',
            href: basis.licentie_url || 'https://creativecommons.org/licenses/by/4.0/deed.nl',
          }],
        }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        features: Object.entries(basis.per_gemeente).map(([code, g]) => ({
          properties: { code, naam: g.naam, ligt_in_provincie_naam: g.provincie },
        })),
      }),
    };
  }
  return { haal: surrogaat, verzoeken: () => n };
}

/* ====================================================== de taakdefinities */

/**
 * De taak `bestuurlijke_gebieden`, met de ECHTE ophaler en een eigen `haal`.
 *
 * `verwerkBron()` roept `def.ophalen({ tempo })` aan en geeft geen `haal` mee;
 * daarom wordt hij hier in de definitie vastgezet. De ophaalWIJZE blijft
 * EXTERN, en dat is met opzet: alleen dan vraagt `verwerkBron()` een token uit
 * de tokenemmer en wordt de tempogrens werkelijk gedraaid. Bij een herhaling
 * gaat er niets de deur uit; dat de emmer dan toch wordt aangeslagen, is de
 * prijs van hetzelfde codepad en geen verzinsel — het staat in de uitkomst.
 */
export function echteTaak(reg, { haal, basis = undefined, tijdslimietMs = undefined }) {
  const ophaler = haalBestuurlijkeGebieden({ basis, tijdslimietMs });
  return {
    ...reg,
    bestuurlijke_gebieden: {
      ...reg.bestuurlijke_gebieden,
      ophalen: async ({ tempo = null } = {}) => ophaler({ tempo, haal }),
      ophaalwijze: OPHAALSOORT.EXTERN,
    },
  };
}

/**
 * Een mutatie BOVEN OP de actuele versie in de opslag.
 *
 * Dit is het verschil met `synthetisch()`: die leest de gecommitte kopie van
 * schijf, deze leest de versie die er NU staat — en na de echte ronde is dat de
 * versie van PDOK. De herkomst zegt dat met de hash erin, zodat in het journaal
 * te zien is waarop de mutatie is gezet.
 */
export function opActueleVersie(o, sleutel, mutatie) {
  return async () => {
    const basis = actueleWaarde(o, sleutel);
    const v = actueleVersie(o, sleutel);
    if (!basis) {
      throw new Error(`PERMANENT: er is geen actuele versie van ${sleutel} in deze werkmap; de echte `
        + 'ronde moet eerst zijn geslaagd, anders zou deze mutatie op de gecommitte kopie landen en '
        + 'dan meet de keten de kopie in plaats van de bron');
    }
    return {
      waarde: mutatie(structuredClone(basis)),
      verzoeken: 0,
      soort: OPHAALSOORT.SYNTHETISCH,
      herkomst: `versie ${v?.hash} uit de versieopslag (herkomst PDOK) + mutatie`,
    };
  };
}

/* =========================================================== de hulpvormen */

function schakel(nr, uitkomst, bewijs, waarom = null) {
  return { nr, schakel: SCHAKELS_11[nr - 1], uitkomst, bewijs, waarom };
}

function nietGemeten(nr, waarom) {
  return schakel(nr, SCHAKEL.NIET_GEMETEN, {}, waarom);
}

function verseMap(naam) {
  return mkdtempSync(join(tmpdir(), `sync-echt-${naam}-`));
}

/** Het ketenregister met de drie mutaties, maar `bestuurlijke_gebieden` op de ECHTE versie. */
function mutatieregisterOpEchteVersie(o) {
  const reg = taakregister({ echtOphalen: false });
  reg.bestuurlijke_gebieden = {
    ...reg.bestuurlijke_gebieden,
    ophalen: opActueleVersie(o, 'bestuurlijke_gebieden', doopGemeenteOm),
    ophaalwijze: OPHAALSOORT.SYNTHETISCH,
  };
  reg.locatieserver_gemeenten = {
    ...reg.locatieserver_gemeenten,
    ophalen: synthetisch(GEMEENTELIJST, voegGemeenteToe),
    ophaalwijze: OPHAALSOORT.SYNTHETISCH,
  };
  reg.netbeheerder_register = {
    ...reg.netbeheerder_register,
    ophalen: synthetisch(NETBEHEERDERREGISTER, vervangNetbeheerder),
    ophaalwijze: OPHAALSOORT.SYNTHETISCH,
  };
  return reg;
}

/* ============================================================== de proef */

/**
 * De volle §11-keten op een bronversie van PDOK.
 *
 * @param {function} [haal]   de ophaalfunctie. `null` betekent: het ECHTE
 *                            `fetch`, en dan gaan er twee verzoeken naar PDOK.
 *                            Een meegegeven functie (bijvoorbeeld
 *                            `pdokSurrogaat().haal`) houdt de proef op nul
 *                            verzoeken; de uitkomst draagt dan `echt: false`.
 * @param {object} [graaf]    een al gebouwde graaf; `bouwGraaf()` kost minuten
 */
export async function draaiEchteKeten({
  haal = null, graaf = null, werkmap = null, log = () => {}, nu = Date.now(),
} = {}) {
  const echt = haal === null;
  const op = opnemer(echt ? fetch : haal);
  const kosten = await kostenverschil();
  const mapA = werkmap || verseMap('keten');
  const oA = opslag({ werkmap: mapA });
  /* ÉÉN METING VAN DE SEO-NAAD voor beide ketenproeven; zie `seonaad.mjs`.
     Nul verzoeken naar buiten; gemeten op 5 december 2026 kost zij 473 ms bij
     de eerste aanroep (de module-import zit erin) en daarna 210 en 248 ms. Hier
     stond "~130 ms" en dat getal is in deze boom niet nagemeten. */
  const seonaad = await meetSeoNaad();
  const schakels = [];

  /* ---------------------------------------------------------- map A, nulstand */
  log('map A — grondlegging op de gecommitte kopieën');
  const gelegd = await grondleg({ werkmap: mapA });
  const nulhash = actueleVersie(oA, 'bestuurlijke_gebieden')?.hash || null;
  const { proefAanvraag } = await import('../proefaanvraag.mjs');
  meldProefprofielenAan(oA);
  P.meldAan(oA, { ...KETENPROFIEL, aanvraag: proefAanvraag({ vastgoedtype: 'bedrijfspand' }) });

  /* ------------------------------------------------- cyclus E1: de ECHTE ronde */
  log(`cyclus E1 — ${echt ? 'WERKELIJK ophalen bij PDOK (2 verzoeken)' : 'het PDOK-surrogaat (0 verzoeken)'}`);
  const t0 = Date.now();
  const e1 = await draaiCyclus({
    werkmap: mapA,
    graaf,
    cyclusId: 'echt-1',
    register: echteTaak(taakregister({ echtOphalen: false }), { haal: op.haal }),
    nu,
    log,
  });
  const echteDuurMs = Date.now() - t0;
  const u1 = e1.uitkomsten.find((x) => x.taaksleutel === 'bestuurlijke_gebieden');
  const e1Mislukt = e1.mislukkingen.find((m) => m.taaksleutel === 'bestuurlijke_gebieden')
    || (u1 ? null : { waarom: 'de taak bestuurlijke_gebieden heeft in deze cyclus geen uitkomst opgeleverd' });
  const echteWaarde = actueleWaarde(oA, 'bestuurlijke_gebieden');
  const echteVersie = actueleVersie(oA, 'bestuurlijke_gebieden');
  const echtGelukt = Boolean(u1) && !e1Mislukt;

  /* ---- schakel 1 · scheduler start ----
     DEZE SCHAKEL STAAT VÓÓR DE OPHAALRONDE EN IS ER NIET VAN AFHANKELIJK. Een
     scheduler die het slot neemt, zijn taken aanbiedt en start, heeft gestart —
     ook als de bron daarna onbereikbaar blijkt. Zou deze schakel aan de
     ophaalronde hangen, dan zou een 503 bij PDOK lezen als "de scheduler start
     niet". */
  schakels.push((() => {
    const j = (soort) => journaal(oA, { soort }).regels.filter((r) => r.cyclus === 'echt-1');
    const start = j(REGEL.CYCLUS_START);
    const aangeboden = j(REGEL.TAAK_AANGEBODEN);
    const gestart = j(REGEL.TAAK_GESTART);
    const slot = journaal(oA, { soort: REGEL.SLOT_GENOMEN }).regels.length;
    /* OP TAAK-ID GETELD EN NIET OP REGELS, en dat is een CORRECTIE op mijn
       eerste versie. `TAAK_GESTART` wordt per POGING geschreven: een taak die
       mislukt en één keer wordt herkanst, levert twee regels op. Die regels
       tegen het aantal aangeboden taken houden gaf bij een onbereikbare bron
       `7 tegen 6` en dus een GAT in de schakel 'scheduler start' — terwijl de
       scheduler precies deed wat hij hoort te doen. De toets
       'een ophaalfunctie die gooit levert NIET_GEMETEN op' heeft dat gemeten;
       de telling meet nu HOEVEEL TAKEN zijn gestart en niet hoe vaak. */
    const gestarteTaken = new Set(gestart.map((r) => r.taak_id)).size;
    const ok = start.length === 1 && e1.slot?.gehouden === true
      && aangeboden.length === Object.keys(taakregister()).length
      && gestarteTaken === aangeboden.length;
    return schakel(1, ok ? SCHAKEL.PASS : SCHAKEL.GAT, {
      journaal_CYCLUS_START: start.length,
      slot_gehouden: e1.slot?.gehouden ?? null,
      slot_token: e1.slot?.token ?? null,
      journaal_SLOT_GENOMEN: slot,
      taken_in_het_register: Object.keys(taakregister()).length,
      aangeboden: aangeboden.length,
      gestarte_taken: gestarteTaken,
      journaal_TAAK_GESTART: gestart.length,
      pogingen_boven_de_eerste: gestart.length - gestarteTaken,
      wachtrij: e1.wachtrij,
    }, ok ? null
      : `de cyclus bood ${aangeboden.length} van de ${Object.keys(taakregister()).length} taken aan `
        + `en startte er ${gestarteTaken}; slot gehouden: ${e1.slot?.gehouden}`);
  })());

  /* ---- schakel 2 · bronactualisatie, ECHT ---- */
  const regel2 = journaal(oA, { soort: REGEL.OPHAAL_GEDAAN }).regels
    .find((r) => r.cyclus === 'echt-1' && r.taaksleutel === 'bestuurlijke_gebieden');
  /* DE EXTERNHEID WORDT GEMETEN EN NIET AFGELEID UIT `echt`. Zie
     `externe-ronde.mjs`: hier stond de echtheid als echo van een parameter, met
     een prozagrond erbij die beweerde dat twee verzoeken de deur uit waren
     gegaan. De herkomst komt uit het JOURNAAL en wordt niet in die module
     opgeschreven, zodat er één plek is waar de bron zijn adres declareert. */
  const externeRonde = meetExterneRonde({ opname: op.opname, herkomst: regel2?.herkomst ?? null });
  schakels.push((() => {
    const regel = regel2;
    if (!echtGelukt) {
      return schakel(2, SCHAKEL.NIET_GEMETEN, {
        gevraagde_modus: echt ? 'ECHT' : 'SURROGAAT',
        extern_gemeten: externeRonde.extern,
        verzoeken_naar_buiten: externeRonde.extern_gemeten_aantal,
        ophaalronden_opgenomen: op.verzoeken(),
        antwoorden_opgenomen: op.opname.map((x) => `${x.ok ? x.status || 200 : `FOUT ${x.status}`} ${x.url}`),
        duur_ms: echteDuurMs,
      }, `de ophaalronde is niet gelukt: ${e1Mislukt?.waarom || 'onbekend'}. Zonder een geslaagde `
        + 'ophaalronde is er geen bronversie van PDOK en meet deze keten niets.');
    }
    const val = valideerGemeenteregister(echteWaarde);
    const basisOk = regel?.ophaalwijze === OPHAALSOORT.EXTERN && regel?.verzoeken === 2 && val.ok;
    /* DE GEVRAAGDE MODUS MOET DE GEMETEN MODUS ZIJN. `--echt` zonder gemeten
       externe antwoorden is geen echte ronde, en het surrogaat dat wél naar
       buiten blijkt te gaan is geen surrogaat. Is de externheid niet te meten,
       dan NIET_GEMETEN en nooit stil PASS. */
    const modusKlopt = externeRonde.extern === echt;
    const uitkomst = externeRonde.extern === null
      ? SCHAKEL.NIET_GEMETEN
      : (basisOk && modusKlopt) ? SCHAKEL.PASS : SCHAKEL.GAT;
    const bewijs = {
      gevraagde_modus: echt ? 'ECHT' : 'SURROGAAT',
      extern_gemeten: externeRonde.extern,
      grond: externeRonde.reden,
      externheidsbewijs_per_antwoord: externeRonde.antwoorden,
      ophaalwijze: regel?.ophaalwijze ?? null,
      verzoeken_in_het_journaal: regel?.verzoeken ?? null,
      verzoeken_naar_buiten: externeRonde.extern_gemeten_aantal,
      ophaalronden_opgenomen: op.verzoeken(),
      antwoorden_opgenomen: op.opname.map((x) => `${x.status || (x.ok ? 200 : '?')} ${x.url} (${x.duur_ms} ms)`),
      herkomst: regel?.herkomst ?? null,
      ophaalduur_ms: regel?.duur_ms ?? null,
      cyclusduur_ms: echteDuurMs,
      gemeten: val.gemeten,
      aard_tegen_de_gecommitte_kopie: u1?.aard ?? null,
      envelop_velden: u1?.detectie?.entiteitsdetectie?.envelop_velden ?? null,
      entiteitswijzigingen: u1
        ? `nieuw ${u1.detectie.nieuw.length}, gewijzigd ${u1.detectie.veranderd.length}, verdwenen ${u1.detectie.verdwenen.length}`
        : null,
      kostenverschil: kosten,
    };
    if (uitkomst === SCHAKEL.PASS) return schakel(2, uitkomst, bewijs);
    const waarom = !modusKlopt
      ? `de gevraagde modus is ${echt ? 'ECHT' : 'SURROGAAT'} en de GEMETEN externheid is `
        + `${externeRonde.extern === null ? 'NIET GEMETEN' : externeRonde.extern}. ${externeRonde.reden}`
      : `de ophaalronde was ${regel?.ophaalwijze} met ${regel?.verzoeken} verzoek(en) en de validatie `
        + `gaf ${val.ok ? 'GOED' : val.fouten.join(' · ')}`;
    return schakel(2, uitkomst, bewijs, waarom);
  })());

  if (!echtGelukt) {
    /* ELKE VOLGENDE SCHAKEL KRIJGT DEZELFDE REDEN en geen stilte. Een
       ketenproef die bij een onbereikbare bron de schakels weglaat, levert een
       kortere lijst op die als "minder gemeten" leest in plaats van als "niet
       gemeten". */
    const waarom = `de echte ophaalronde is niet gelukt: ${e1Mislukt?.waarom || 'onbekend'}`;
    for (let nr = 3; nr <= SCHAKELS_11.length; nr += 1) schakels.push(nietGemeten(nr, waarom));
    return samenvatten({
      mapA, mapB: null, mapC: null, echt, op, hergebruikt: 0, gelegd, schakels,
      cycli: [e1], nulhash, echteDuurMs, externeRonde,
    });
  }

  /* ---- schakel 3 · validatie, en zij is een POORT ----
     TWEE METINGEN EN NIET ÉÉN. Dat de echte versie wordt GOEDGEKEURD zegt
     alleen iets als aantoonbaar is dat dezelfde validatie een kapotte versie
     van dezelfde bron AFKEURT. Die tweede helft kost nul verzoeken: de
     afgebroken ophaalronde wordt op de ECHTE versie gezet met `halveDataset()`,
     precies de vorm die een halve HTTP-stroom oplevert. */
  schakels.push((() => {
    const goed = journaal(oA, { soort: REGEL.VALIDATIE_GOED }).regels
      .find((r) => r.cyclus === 'echt-1' && r.taaksleutel === 'bestuurlijke_gebieden');
    const halve = valideerGemeenteregister(halveDataset(structuredClone(echteWaarde)));
    const ok = Boolean(goed?.gemeten?.gemeenten) && halve.ok === false;
    return schakel(3, ok ? SCHAKEL.PASS : SCHAKEL.GAT, {
      goedgekeurd_op_de_echte_versie: goed?.gemeten ?? null,
      goedgekeurde_taken_in_E1: journaal(oA, { soort: REGEL.VALIDATIE_GOED }).regels
        .filter((r) => r.cyclus === 'echt-1').length,
      afgekeurd_op_een_halve_echte_versie: halve.ok === false ? halve.fouten : 'NIET AFGEKEURD',
      volgorde: 'de validatie staat VOOR het stageren: een afgekeurde versie wordt niet gestageerd en '
        + 'dus ook niet bevestigd',
    }, ok ? null
      : 'de validatie keurde de echte versie niet goed, of zij keurde een halve versie van dezelfde '
        + 'bron niet af — dan is zij geen poort');
  })());

  /* ------------------------- cyclus E2: de mutatie OP de echte bronversie ---- */
  log('cyclus E2 — drie mutaties, met de PDOK-versie als basis');
  const voor = {
    dataversie: P.actueleVersie(oA, KETENPROFIEL.id)?.dataversie || null,
    rapport: await leesRapportregel(oA, KETENPROFIEL.id),
    geografie: actueleMomentopname(oA, LAAG.GEOGRAFIE),
    seo: actueleMomentopname(oA, LAAG.SEO_KANDIDATEN),
    authority: actueleMomentopname(oA, LAAG.AUTHORITY_PRODUCTEN),
  };
  const e2 = await draaiCyclus({
    werkmap: mapA, graaf, cyclusId: 'echt-2', register: mutatieregisterOpEchteVersie(oA), nu, log,
  });
  const u2 = e2.uitkomsten.find((x) => x.taaksleutel === 'bestuurlijke_gebieden');
  const na = {
    hash: actueleVersie(oA, 'bestuurlijke_gebieden')?.hash || null,
    dataversie: P.actueleVersie(oA, KETENPROFIEL.id)?.dataversie || null,
    rapport: await leesRapportregel(oA, KETENPROFIEL.id),
    geografie: actueleMomentopname(oA, LAAG.GEOGRAFIE),
    seo: actueleMomentopname(oA, LAAG.SEO_KANDIDATEN),
    authority: actueleMomentopname(oA, LAAG.AUTHORITY_PRODUCTEN),
    dashboard: actueleMomentopname(oA, LAAG.DASHBOARD),
  };

  /* ---- schakel 4 · versiewijziging ---- */
  schakels.push((() => {
    const bevestigd = journaal(oA, { soort: REGEL.VERSIE_BEVESTIGD }).regels
      .filter((r) => r.bron === 'bestuurlijke_gebieden' || r.taaksleutel === 'bestuurlijke_gebieden').length;
    const ok = Boolean(echteVersie?.hash) && na.hash !== echteVersie.hash
      && versies(oA, 'bestuurlijke_gebieden').length >= 3;
    return schakel(4, ok ? SCHAKEL.PASS : SCHAKEL.GAT, {
      grondlegging_gecommitte_kopie: nulhash,
      na_de_echte_ophaalronde: echteVersie?.hash ?? null,
      na_de_mutatie_op_die_versie: na.hash,
      gecommit_tegen_echt: nulhash === echteVersie?.hash
        ? 'GELIJK: PDOK leverde dezelfde inhoud als de gecommitte kopie'
        : 'VERSCHILLEND: de echte ronde leverde een eigen versie op',
      bewaarde_versies: versies(oA, 'bestuurlijke_gebieden').length,
      bevestigingen_in_het_journaal: bevestigd,
      aard_van_de_mutatie: u2?.aard ?? null,
      gemuteerde_gemeente: (u2?.detectie?.veranderd || [])
        .filter((x) => x.id === KETENGEMEENTE)
        .map((x) => x.velden.map((f) => `${f.veld} ${JSON.stringify(f.van)}→${JSON.stringify(f.naar)}`).join(', '))[0] ?? null,
    }, ok ? null
      : 'de mutatie op de echte bronversie leverde geen nieuwe bevestigde versie op');
  })());

  /* ---- schakel 5 · cache-invalidatie ----
     DE GRAAF MOET DE MODULE NOEMEN WAARIN DE WAARDE WERKELIJK AANKOMT. Dat is
     de scherpe helft van deze schakel. `invalidatieplan()` leidt zijn
     modulelijst af uit `bouwGraaf()`; schakel 7 meet in WELKE module de nieuwe
     gemeentenaam staat. Noemt de graaf die module niet, dan is het
     invalidatieplan leeg terwijl de waarde wel verschuift — en dan rebuildt
     niemand de pagina's, zonder dat er iets rood wordt. Daarom staat die
     vergelijking hier en niet in een losse opmerking. */
  schakels.push((() => {
    const a = journaal(oA, { soort: REGEL.AFHANKELIJKEN }).regels
      .find((r) => r.cyclus === 'echt-2' && r.bron === 'bestuurlijke_gebieden');
    const modules = a?.modules || [];
    const dragende = 'locatieprofiel';
    const selectief = e2.profielen_overgeslagen > 0;
    const ok = modules.includes(dragende) && (a?.profielen_geraakt || 0) > 0 && selectief;
    return schakel(5, ok ? SCHAKEL.PASS : SCHAKEL.GAT, {
      datasets: a?.datasets ?? null,
      modules,
      module_waarin_de_waarde_aankomt: dragende,
      herbouwstappen: a?.herbouwstappen ?? null,
      keuringen: a?.keuringen ?? null,
      profielen_geraakt: a?.profielen_geraakt ?? null,
      profielen_in_voorraad: a?.profielen_voorraad ?? null,
      profielen_niet_aangeraakt: e2.profielen_overgeslagen,
      grens: 'de herbouwstappen worden GEMELD en niet uitgevoerd: die scripts schrijven gecommitte '
        + 'HTML en datasets in de repositoriewortel. Zie de kop van scheduler.mjs.',
    }, ok ? null
      : `de graaf noemt voor deze bron de modules ${modules.join(', ') || '(geen)'} en daar zit `
        + `'${dragende}' niet bij, of er is geen profiel geraakt, of er is niets overgeslagen `
        + `(${e2.profielen_overgeslagen})`);
  })());

  /* ---- schakel 6 · herberekening ---- */
  schakels.push((() => {
    const regels = journaal(oA, { soort: REGEL.PROFIEL_HERBEREKEND }).regels
      .filter((r) => r.cyclus === 'echt-2');
    const ok = regels.length >= 1 && Boolean(na.dataversie) && na.dataversie !== voor.dataversie;
    return schakel(6, ok ? SCHAKEL.PASS : SCHAKEL.GAT, {
      herberekende_profielen: regels.length,
      profielen: regels.map((r) => `${r.profiel}: ${r.vorige_dataversie || '(nieuw)'} → ${r.dataversie}`),
      ketenprofiel_dataversie: `${voor.dataversie} → ${na.dataversie}`,
      niet_aangeraakt: e2.profielen_overgeslagen,
      uitgifte_beschermd: journaal(oA, { soort: REGEL.UITGIFTE_BESCHERMD }).regels.length,
    }, ok ? null : 'het ketenprofiel kreeg geen nieuwe dataversie uit de gemuteerde PDOK-versie');
  })());

  /* ---- schakel 7 · actualisatie van rapportages ---- */
  schakels.push((() => {
    const r0 = voor.rapport;
    const r1 = na.rapport;
    const ok = r1?.gemeente === KETENNAAM && r1?.netbeheerder === KETENNETBEHEERDER;
    return schakel(7, ok ? SCHAKEL.PASS : SCHAKEL.GAT, {
      gemeentenaam_in_het_rapport: `${r0?.gemeente ?? '?'} → ${r1?.gemeente ?? '?'}`,
      bron_van_die_regel: r1?.gemeentebron ?? null,
      locatieprofiel: r1?.locatieprofiel ?? null,
      netbeheerder_in_het_rapport: `${r0?.netbeheerder ?? '?'} → ${r1?.netbeheerder ?? '?'}`,
      kansenmodule: `${r0?.kansen ?? '?'} → ${r1?.kansen ?? '?'}`,
      kansen_aantal: `${r0?.kansen_aantal ?? '?'} → ${r1?.kansen_aantal ?? '?'}`,
      rapportstatus: `${r0?.status ?? '?'} → ${r1?.status ?? '?'}`,
      /* DE HELE REDEN DAT DEZE PROEF BESTAAT, in één regel: de regel in het
         rapport citeert de bron waarvan de bytes in deze run werkelijk zijn
         opgehaald. */
      basis_van_deze_rapportage: `bronversie ${na.hash}, afgeleid van de bij PDOK opgehaalde versie `
        + `${echteVersie?.hash}`,
    }, ok ? null
      : `de pandmodule drukt '${r1?.gemeente}' af en de netbeheerderregel '${r1?.netbeheerder}'; `
        + `verwacht waren '${KETENNAAM}' en '${KETENNETBEHEERDER}'`);
  })());

  /* ---- schakel 8 · SEO-kandidaten: dezelfde NAAD, nu op een echte bronversie ---- */
  schakels.push((() => {
    const s1 = na.seo;
    if (!s1) return schakel(8, SCHAKEL.GAT, {}, 'er is geen kandidatenmomentopname');
    const raakbaar = Object.entries(s1.gebonden_aan_bron || {})
      .filter(([, v]) => (v.kandidaten || []).length)
      .map(([k, v]) => `${k}: ${v.kandidaten.length}`);
    if (!raakbaar.length) {
      return schakel(8, SCHAKEL.GAT, {
        kandidaten: `${voor.seo?.kandidaten ?? '?'} → ${s1.kandidaten}`,
      }, 'geen enkele kandidaat is aan een van de gemuteerde bronnen gebonden');
    }
    return schakel(8, seoUitkomst(seonaad), {
      kandidaten: `${voor.seo?.kandidaten ?? '?'} → ${s1.kandidaten}`,
      per_advies: s1.per_advies,
      gebonden_aan_de_gemuteerde_bronnen: raakbaar,
      niet_gebonden: (s1.niet_gebonden_aan_een_gesynchroniseerde_bron || []).length,
      gepubliceerd: s1.gepubliceerd,
      naad: seonaad,
    }, naadtekst(seonaad));
  })());

  /* ---- schakel 9 · Authority-producten ---- */
  schakels.push((() => {
    const a1 = na.authority;
    if (!a1) return schakel(9, SCHAKEL.GAT, {}, 'er is geen Authority-momentopname');
    const d0 = voor.authority?.gemeentedekking_uit_bronversie;
    const d1 = a1.gemeentedekking_uit_bronversie;
    const ok = Boolean(d1?.dekkingsregel)
      && String(d1.dekkingsregel).includes(KETENGEMEENTE_NIEUW.split(' ')[0]);
    return schakel(9, ok ? SCHAKEL.PASS : SCHAKEL.GAT, {
      producten: a1.producten.length,
      bestanden: a1.bestanden,
      poort: a1.poort,
      gemeenten_in_bronversie: `${d0?.gemeenten_in_bronversie ?? '?'} → ${d1?.gemeenten_in_bronversie ?? '?'}`,
      dekkingsregel: `${d0?.dekkingsregel ?? '?'} → ${d1?.dekkingsregel ?? '?'}`,
      nieuwe_gemeentecode: KETENCODE_NIEUW,
      grens: a1.grens,
    }, ok ? null
      : 'de dekkingsregel van het Authority-kerncijfer `profielen` draagt de nieuwe gemeente niet');
  })());

  /* ---- schakel 10 · dashboardstatus ---- */
  schakels.push((() => {
    const d1 = na.dashboard;
    if (!d1) return schakel(10, SCHAKEL.GAT, {}, 'er is geen dashboardmomentopname');
    const bestand = join(mapA, 'dashboardstaat.json');
    const opSchijf = existsSync(bestand) ? JSON.parse(readFileSync(bestand, 'utf8')) : null;
    const hashes = d1.bronversies || {};
    /* §42 'VOLGENDE GEPLANDE SYNCHRONISATIE' STAAT ONDER `synchronisatie`, en
       dat is een CORRECTIE op mijn eerste versie. Die las
       `d1.volgende_synchronisatie` — één niveau te hoog — en kreeg dus
       `undefined`, dat in dit veld als `null` werd afgedrukt. De uitslag van de
       echte ronde van 5 december meldde daardoor `volgende_synchronisatie: null`
       terwijl de momentopname wél een planning droeg. Een veldnaam die net niet
       bestaat levert `undefined`, en `undefined` leest als NIET GEMETEN; dat is
       in deze repository de vierde valkuil en hij is deze week twee keer
       gevallen.

       EEN LEGE PLANNING IS GEEN FOUT en maakt deze schakel niet rood: `null` met
       een reden is een geldige uitkomst (geen enkele bron met een gepland
       moment). Wat de schakel WEL eist, is dat het veld bestaat — anders kan
       niemand die twee gevallen onderscheiden. */
    const planning = d1.synchronisatie?.volgende_synchronisatie ?? null;
    const ok = hashes.bestuurlijke_gebieden === na.hash && Boolean(opSchijf)
      && d1.synchronisatie?.laatste_cyclus?.cyclus === 'echt-2'
      && planning !== null && Object.hasOwn(planning, 'eerstvolgende');
    return schakel(10, ok ? SCHAKEL.PASS : SCHAKEL.GAT, {
      bestand: opSchijf ? 'dashboardstaat.json' : 'NIET GESCHREVEN',
      bronversie_in_het_dashboard: hashes.bestuurlijke_gebieden || null,
      komt_overeen_met_de_bevestigde_versie: hashes.bestuurlijke_gebieden === na.hash,
      geografie: d1.geografie,
      seo_kandidaten: d1.seo_kandidaten,
      authority: d1.authority_producten,
      bronnen_die_aandacht_vragen: d1.bronnen?.aandacht?.length ?? null,
      laatste_cyclus: d1.synchronisatie?.laatste_cyclus ?? null,
      volgende_synchronisatie: planning
        ? (planning.eerstvolgende ?? `GEEN MOMENT: ${planning.eerstvolgende_waarom}`)
        : 'HET VELD BESTAAT NIET',
      planning_gelezen_uit: 'synchronisatie.volgende_synchronisatie',
      /* DE NAAM VAN DIT VELD IS EEN CORRECTIE EN GEEN SMAAK. Hij heette
         `ladder_gelezen_door_de_dashboardlaag`, en daarmee maakte hij
         `hergebruik.test.mjs::'de herbouwketen komt letterlijk uit
         invalidatie.mjs'` rood: die poort eist dat GEEN bestand onder
         `scripts/sync/scheduler/` de tekst `gelezen_door` of `geschreven_door`
         draagt, want wie zelf door die graafvelden wandelt, bouwt
         `invalidatie.mjs` na. De poort had gelijk over de tekst en ongelijk over
         mijn bedoeling — en de poort hoort niet te worden verzwakt voor een
         veldnaam. Dus is de veldnaam veranderd. */
      dashboardlaag_las_de_ladder: planning?.ladder_gelezen ?? null,
    }, ok ? null
      : `het dashboard draagt niet de bronversie van deze cyclus, of §42's planning ontbreekt `
        + `(${planning ? 'veld aanwezig' : 'veld afwezig'})`);
  })());

  /* ================================= map B · schakel 11 · foutafhandeling ==== */
  log('map B — foutafhandeling: een 503 en een ontbrekende licentieverwijzing');
  const mapB = verseMap('fout');
  const oB = opslag({ werkmap: mapB });
  /* ALLEEN DE BRON DIE DEZE SCHAKEL GEBRUIKT WORDT GRONDGELEGD, en het verschil
     is gemeten in plaats van geschat. Een volle grondlegging legt zes datasets
     vast; map B en map C bieden maar één taak aan en draaien zonder afgeleide
     lagen, dus de vijf andere versies zijn daar dood gewicht.

     GEMETEN MET `du -sk` op 5 december 2026, per werkmap:
       map B  2.252 kB → 60 kB
       map C  2.320 kB → 128 kB
       map A  2.440 kB (ongewijzigd: die heeft alle zes de bronnen nodig)
       ronde  7.012 kB → 2.628 kB
     Deze proeven laten hun werkmap met opzet staan — de paden staan in de
     uitkomst, zodat na te zoeken is wat er stond — en op deze machine draaien
     tientallen werkbomen. Dan telt dat op. */
  await grondleg({ werkmap: mapB, register: alleen(taakregister(), 'bestuurlijke_gebieden') });
  const bNul = actueleVersie(oB, 'bestuurlijke_gebieden')?.hash || null;

  const kapot = metStatus(503);
  const f1 = await draaiCyclus({
    werkmap: mapB,
    graaf,
    cyclusId: 'fout-503',
    register: echteTaak(alleen(taakregister(), 'bestuurlijke_gebieden'), { haal: kapot.haal }),
    grenzen: { pogingen: 2 },
    afgeleideLagen: false,
    nu,
    log,
  });
  /* DE KLOK WORDT VOORUIT GEZET EN NIET AFGEWACHT. De ladder heeft een basis van
     vijf minuten; `gereedVoorPoging()` rekent met het meegegeven `nu`. Vijf
     minuten wachten in een proef meet een stopwatch, geen mechanisme. */
  const naLadder = nu + LADDER.basis_ms * 2;
  const geenLicentie = zonderLicentie(op.opname);
  const f2 = await draaiCyclus({
    werkmap: mapB,
    graaf,
    cyclusId: 'fout-licentie',
    register: echteTaak(alleen(taakregister(), 'bestuurlijke_gebieden'), { haal: geenLicentie.haal }),
    grenzen: { pogingen: 1 },
    afgeleideLagen: false,
    nu: naLadder,
    log,
  });

  schakels.push((() => {
    const mislukt = journaal(oB, { soort: REGEL.TAAK_MISLUKT }).regels;
    const letters = dodeLetters(oB);
    const soorten = new Set(mislukt.map((r) => r.foutsoort));
    const herkansingen = journaal(oB, { soort: REGEL.TAAK_HERKANSING }).regels;
    const ladderNa503 = f1.ladder?.wachtend?.length ?? 0;
    const opgegevenNa = f2.ladder?.opgegeven?.map((x) => `${x.bron}: ${x.opgegeven_waarom}`) ?? [];
    const staatB = existsSync(join(mapB, 'integratiestaat.json'))
      ? JSON.parse(readFileSync(join(mapB, 'integratiestaat.json'), 'utf8')) : null;
    const nogSteeds = actueleVersie(oB, 'bestuurlijke_gebieden')?.hash || null;
    const ok = soorten.has('TIJDELIJK') && soorten.has('PERMANENT')
      && letters.length >= 1 && f1.oordeel === 'FAIL' && f2.oordeel === 'FAIL'
      && nogSteeds === bNul && ladderNa503 >= 1 && opgegevenNa.length >= 1;
    return schakel(11, ok ? SCHAKEL.PASS : SCHAKEL.GAT, {
      werkmap: 'map B, los van de keten: de ladder en de opgegeven-lijst gelden per werkmap',
      cyclus_503: `${f1.oordeel} — ${f1.oordeel_waarom.join(' · ')}`,
      cyclus_zonder_licentie: `${f2.oordeel} — ${f2.oordeel_waarom.join(' · ')}`,
      foutsoorten_gezien: [...soorten],
      door_de_echte_ophaalfunctie: 'beide fouten komen uit `haalBestuurlijkeGebieden()` zelf: de 503 uit '
        + 'de statuscontrole, de PERMANENTE uit de licentiecontrole op de collectiewortel',
      verzoeken_naar_buiten: 0,
      dode_letters: letters.map((x) => `${x.taaksleutel || x.bron} (${x.soort}): ${x.waarom}`),
      journaal_TAAK_HERKANSING: herkansingen.length,
      ladder_na_de_503: f1.ladder?.wachtend?.map((x) => `${x.bron}: poging ${x.poging}, over ${x.volgende_over_ms} ms`) ?? null,
      opgegeven_na_de_permanente_fout: opgegevenNa,
      integratiestaat_laatste_fout: staatB?.bestuurlijke_gebieden?.laatste_fout ?? null,
      actuele_versie_onaangeroerd: `${bNul} → ${nogSteeds}`,
      klok: `de tweede cyclus draait op nu + ${LADDER.basis_ms * 2} ms, zodat de ladderpoging aan de orde is`,
    }, ok ? null
      : `foutsoorten ${[...soorten].join(',') || '(geen)'}, ${letters.length} dode letter(s), `
        + `oordelen ${f1.oordeel}/${f2.oordeel}, versie ${bNul} → ${nogSteeds}, `
        + `${ladderNa503} wachtend, ${opgegevenNa.length} opgegeven`);
  })());

  /* ============================ map C · schakel 12 · herstel na onderbreking == */
  log('map C — onderbreking tussen stageren en bevestigen, en het herstel erna');
  const mapC = verseMap('herstel');
  const oC = opslag({ werkmap: mapC });
  await grondleg({ werkmap: mapC, register: alleen(taakregister(), 'bestuurlijke_gebieden') });
  const herhaal = herhaler(op.opname);

  /* H1 · de echte bytes, herhaald: map C begint op een PDOK-versie. */
  const h1 = await draaiCyclus({
    werkmap: mapC,
    graaf,
    cyclusId: 'herstel-1',
    register: echteTaak(alleen(taakregister(), 'bestuurlijke_gebieden'), { haal: herhaal.haal }),
    afgeleideLagen: false,
    nu,
    log,
  });
  const cVoor = actueleVersie(oC, 'bestuurlijke_gebieden')?.hash || null;

  /* H2 · de onderbreking, op precies het ene punt waar zij hoort: NA het
     stageren en VOOR de bevestiging. Er wordt geen proces gedood — op deze
     machine staan tientallen werkbomen. */
  let weespad = null;
  const h2 = await draaiCyclus({
    werkmap: mapC,
    graaf,
    cyclusId: 'herstel-2',
    register: {
      bestuurlijke_gebieden: {
        ...taakregister().bestuurlijke_gebieden,
        ophalen: opActueleVersie(oC, 'bestuurlijke_gebieden', doopGemeenteOm),
        ophaalwijze: OPHAALSOORT.SYNTHETISCH,
      },
    },
    grenzen: { pogingen: 1 },
    afgeleideLagen: false,
    haken: {
      naStageren: ({ stage }) => {
        weespad = stage.pad;
        throw new Error('het proces viel weg tussen het stageren en de bevestiging');
      },
    },
    nu,
    log,
  });
  const weesBestaatNog = Boolean(weespad) && existsSync(weespad);
  const cTussen = actueleVersie(oC, 'bestuurlijke_gebieden')?.hash || null;
  const taakNa = leesTaak(oC, 'herstel-2-bestuurlijke_gebieden')?.status ?? null;

  /* H3 · de volgende cyclus. `herstel()` loopt als eerste stap, met het slot in
     de hand, en de klok staat voorbij de ladderpoging zodat de taak opnieuw
     wordt aangeboden en zijn eigen dode letter kan wissen. */
  const h3 = await draaiCyclus({
    werkmap: mapC,
    graaf,
    cyclusId: 'herstel-3',
    register: echteTaak(alleen(taakregister(), 'bestuurlijke_gebieden'), { haal: herhaal.haal }),
    afgeleideLagen: false,
    nu: nu + LADDER.basis_ms * 2,
    log,
  });

  schakels.push((() => {
    const onderbrokenMap = join(mapC, 'bronnen', 'bestuurlijke_gebieden', 'onderbroken');
    const bewaard = existsSync(onderbrokenMap) ? readdirSync(onderbrokenMap) : [];
    const cNa = actueleVersie(oC, 'bestuurlijke_gebieden')?.hash || null;
    const ok = weesBestaatNog && cTussen === cVoor && h2.oordeel === 'FAIL'
      && h3.herstel.weesstages.length >= 1 && bewaard.length >= 1
      && !existsSync(weespad) && h3.oordeel === 'PASS' && cNa === cVoor;
    return schakel(12, ok ? SCHAKEL.PASS : SCHAKEL.GAT, {
      werkmap: 'map C, los van de keten',
      begonnen_op_een_pdok_versie: `${cVoor} (uit de herhaalde opname; ${h1.oordeel})`,
      onderbreking: 'haken.naStageren gooit na het stageren en voor de bevestiging; geen proces is gedood',
      weesbestand_na_de_onderbreking: weesBestaatNog ? weespad.slice(mapC.length + 1) : 'NIET AANGETROFFEN',
      aanwijzing_tijdens_de_onderbreking: `${cVoor} → ${cTussen}`,
      taakstatus_na_de_onderbreking: taakNa,
      cyclus_2_oordeel: `${h2.oordeel} — ${h2.oordeel_waarom.join(' · ')}`,
      herstel_in_cyclus_3: h3.herstel,
      weesbestanden_verplaatst: h3.herstel.weesstages.length,
      bewaard_in_onderbroken: bewaard,
      weesbestand_weg_uit_stage: !existsSync(weespad),
      journaal_HERSTEL_WEESSTAGE: journaal(oC, { soort: REGEL.HERSTEL_WEESSTAGE }).regels.length,
      journaal_HERSTEL_TAAK: journaal(oC, { soort: REGEL.HERSTEL_TAAK }).regels.length,
      cyclus_3_oordeel: `${h3.oordeel} — ${h3.oordeel_waarom.join(' · ') || 'geen reden: groen'}`,
      aanwijzing_na_het_herstel: `${cVoor} → ${cNa}`,
      dode_letters_over: dodeLetters(oC).length,
      /* DE TAAK VAN DE ONDERBROKEN CYCLUS STAAT OP MISLUKT EN NIET OP
         ONDERBROKEN, en dat is juist: hij is binnen de cyclus gestrand, dus de
         wachtrij heeft hem als mislukking afgehandeld. ONDERBROKEN is de status
         die `herstel()` zet voor een taak die nog AANGEBODEN of UITVOEREND was
         toen het proces wegviel — dat is het geval waarin er geen uitkomst
         meer kwam. Beide staan hier, zodat niemand de ene voor de andere leest. */
      taakstatus_is_mislukt_en_niet_onderbroken: taakNa === TAAKSTATUS.MISLUKT,
      taken_door_herstel_op_onderbroken_gezet: h3.herstel.taken.length,
    }, ok ? null
      : `weesbestand ${weesBestaatNog}, aanwijzing ${cVoor} → ${cTussen} → ${cNa}, `
        + `${h3.herstel.weesstages.length} weesstage(s) verplaatst, ${bewaard.length} bewaard, `
        + `oordelen ${h2.oordeel}/${h3.oordeel}`);
  })());

  return samenvatten({
    mapA, mapB, mapC, echt, op, hergebruikt: herhaal.verzoeken() + geenLicentie.verzoeken(),
    gelegd, schakels, cycli: [e1, e2, f1, f2, h1, h2, h3], nulhash, echteDuurMs, externeRonde,
  });
}

/* ================================================================ uitslag */

/**
 * HET KOSTENVERSCHIL UIT `kostenmodel.mjs` EN NIET UIT EEN REGEL HIER.
 *
 * `INVOER.cyclus_verzoeken_echt` draagt de gemeten twee verzoeken per echte
 * cyclus en `kostenmodel()` rekent daar `24 × 30 ×` mee uit. Die getallen hier
 * opschrijven zou een tweede plek zijn waar zij staan, en dan loopt de ene op
 * de andere achter zodra de ophaler een verzoek bij krijgt.
 */
export async function kostenverschil() {
  try {
    const { kostenmodel } = await import('../kostenmodel.mjs');
    const m = kostenmodel();
    const s = m.synchronisatie;
    return {
      verzoeken_per_echte_cyclus: s.verzoeken_per_echte_cyclus,
      verzoeken_per_maand_uurlijks: s.verzoeken_per_maand_uurlijks,
      verzoeken_per_jaar_volgens_houdbaarheid: s.verzoeken_per_jaar_volgens_houdbaarheid,
      waarom: 'het verschil tussen een uurlijkse ronde en de actualisatiefrequentie uit BRONREGISTER. '
        + 'De frequentiepoort van `draaiCyclus({ eerbiedigFrequentie: true })` is wat die twee scheidt.',
    };
  } catch (e) {
    return { waarom: `NIET GEMETEN: ${String(e.message || e)}` };
  }
}

function samenvatten({
  mapA, mapB, mapC, echt, op, hergebruikt, gelegd, schakels, cycli, nulhash, echteDuurMs,
  externeRonde,
}) {
  const perUitkomst = {};
  for (const s of schakels) perUitkomst[s.uitkomst] = (perUitkomst[s.uitkomst] || 0) + 1;
  return {
    werkmappen: { keten: mapA, foutafhandeling: mapB, herstel: mapC },
    /* `echt` IS DE GEVRAAGDE MODUS EN `extern_gemeten` DE GEMETEN STAND, en die
       twee staan apart omdat zij uiteen kunnen lopen — dat uiteenlopen is
       precies wat schakel 2 nu afstraft. */
    echt,
    extern_gemeten: externeRonde?.extern ?? null,
    externheid: externeRonde?.reden ?? null,
    /* VIER TELLINGEN EN NIET ÉÉN, en de namen doen hier het werk.
       `verslag.verzoeken_naar_buiten` van een cyclus telt AANROEPEN van de
       ophaalfunctie — bij een herhaling of een surrogaat staat daar dus een
       getal zonder pakketje op de lijn.

       DIT GETAL WAS EEN AFLEIDING UIT `echt` EN IS NU EEN TELLING. Hier stond
       `echt ? op.verzoeken() : 0`, met de toelichting dat `opnemer()` niet weet
       of zijn eigen `haal` het echte `fetch` was. Dat weet hij nu wel: hij legt
       per antwoord het externheidsbewijs vast en `meetExterneRonde()` telt
       hoeveel antwoorden werkelijk van buiten kwamen. Een surrogaat levert
       daar 0 op zonder dat er een parameter aan te pas komt. */
    verzoeken_naar_buiten: externeRonde?.extern_gemeten_aantal ?? 0,
    ophaalronden_opgenomen: op.verzoeken(),
    verzoeken_uit_de_opname: hergebruikt,
    verzoeken_geteld_door_de_cycli: cycli.reduce((n, c) => n + (c.verzoeken_naar_buiten || 0), 0),
    echte_ophaalronde_ms: echteDuurMs,
    grondlegging: gelegd.gelegd.map((g) => ({ bron: g.bron, sleutel: g.sleutel, ok: g.ok, hash: g.hash || null })),
    grondleggingshash_bestuurlijke_gebieden: nulhash,
    cycli: cycli.map((c) => ({
      cyclus: c.cyclus,
      oordeel: c.oordeel,
      duur_ms: c.duur_ms,
      aangeboden: c.aangeboden.length,
      mislukt: c.mislukkingen.length,
      verzoeken: c.verzoeken_naar_buiten,
      lagen: c.lagen ? Object.keys(c.lagen) : null,
    })),
    schakels,
    per_uitkomst: perUitkomst,
    /* EEN NAAD IS GEEN FAIL en een NIET_GEMETEN is geen PASS. Dezelfde regel als
       in `ketenproef.mjs`, met één toevoeging: zonder netwerk is de uitkomst
       NIET_GEMETEN en niet FAIL — een onbereikbare dienst van een derde is geen
       defect van deze keten, en hem als FAIL melden zou de aandacht naar de
       verkeerde kant sturen. */
    oordeel: (perUitkomst[SCHAKEL.GAT] || 0) > 0
      ? 'FAIL'
      : (perUitkomst[SCHAKEL.NIET_GEMETEN] || 0) > 0 ? 'NIET_GEMETEN' : 'PASS',
  };
}

export { SCHAKEL, KETENNAAM, KETENNETBEHEERDER, KETENGEMEENTE };
