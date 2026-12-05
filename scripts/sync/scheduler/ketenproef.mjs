/* ============================================================================
   DE KETENPROEF — §36, TIEN SCHAKELS, ELK MET EEN EIGEN GEMETEN GETAL
   ----------------------------------------------------------------------------
   §36 schrijft de keten letterlijk voor:

     bronwijziging → validatie → nieuwe dataversie → geografische herberekening
     → Area/Property Intelligence → Opportunity Intelligence → Report Engine
     → SEO-kandidaten → Authority Engine → Dashboard

   EN HIJ EIST DAT DIE KETEN WORDT BEWEZEN, niet beschreven. Daarom duwt deze
   proef ÉÉN gecontroleerde synthetische wijziging door de hele rij en meet per
   schakel of de verandering is aangekomen. Een schakel die niet bestaat, krijgt
   geen PASS en geen stilte maar de uitkomst GAT, met de naam van de schakel en
   de reden.

   WAAROM DE MUTATIE GEMEENTE 0202 RAAKT en niet de eerste code in het register.
   `proefaanvraag.mjs` zet zijn proefadres in Arnhem, gemeentecode 0202, en de
   rapportagemodule `locatieprofiel` drukt de gemeentenaam uit het
   bestuurlijke register af — gemeten: de regel
   `{ label: 'Gemeente', waarde: 'Arnhem', bron: 'PDOK Bestuurlijke Gebieden…' }`.
   Een mutatie op een willekeurige andere gemeente verandert de bronversie wél
   en het rapport niet, en dan meet de proef de keten tot aan de Report Engine
   en niet verder. Arnhem omdopen is de enige mutatie die door elke schakel
   zichtbaar is.

   DRIE DINGEN WORDEN GEMUTEERD, en elk dekt zijn eigen deel van de keten:
     1. gemeente 0202 wordt omgedoopt in `data/geo/bestuurlijke-gebieden.json`
        → locatieprofiel, samenvatting, en de naam in het rapport
     2. een VERZONNEN gemeente 9999 komt in `data/geo/gemeenten.json`
        → de geografische verzoening (geen profiel) en de dekkingsregel van het
          Authority-kerncijfer `profielen`
     3. de netbeheerder van 0202 wordt vervangen in `data/bewijs/netbeheerders.json`
        → infrastructuur, netbeheerder en KANSEN; dat laatste is de enige weg
          naar Opportunity Intelligence, want het gemeenteregister hangt volgens
          de graaf alleen aan `locatieprofiel` en `samenvatting`.

   NUL VERZOEKEN NAAR BUITEN. Alle drie de mutaties zijn een gecommitte kopie
   met een beschreven verandering erin; de profielen worden berekend achter het
   netwerksurrogaat van `proefaanvraag.mjs`. Dat wordt gemeten en niet
   aangenomen: `verzoeken_naar_buiten` van elke cyclus staat in de uitkomst.

   DE ECHTE BRONACTUALISATIE STAAT HIER NIET. §36 vraagt ook om een toegestane
   echte ophaalronde. Die staat in `echte-keten.mjs`, die de twaalf schakels van
   §11 op een bij PDOK opgehaalde bronversie draait en twee GET-verzoeken kost
   (`cli.mjs echte-keten --echt`); zonder die vlag draait hij op een surrogaat
   met nul verzoeken. Een proef die bij elke run een dienst van een derde
   bevraagt, is geen toets maar verkeer — daarom blijft DEZE proef synthetisch.
   ========================================================================== */
import { mkdtempSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { draaiCyclus, grondleg } from './scheduler.mjs';
import {
  opslag, journaal, REGEL, actueleVersie, actueleWaarde, WORTEL,
} from './opslag.mjs';
import {
  taakregister, synthetisch, OPHAALSOORT,
  GEMEENTEREGISTER, NETBEHEERDERREGISTER, GEMEENTELIJST,
} from './taken.mjs';
import { meldProefprofielenAan } from './proefopstelling.mjs';
import { meetSeoNaad, naadtekst } from './seonaad.mjs';
import { actueleMomentopname } from './afgeleide.mjs';
import { LAAG } from './lagen.mjs';
import * as P from './profielen.mjs';

/** De gemeente waarop de hele keten te zien is. Zie de kop. */
export const KETENGEMEENTE = '0202';
export const KETENNAAM = 'Arnhem (ketenproef)';
export const KETENCODE_NIEUW = '9999';
export const KETENGEMEENTE_NIEUW = 'Ketenproefgemeente (synthetisch)';
export const KETENNETBEHEERDER = 'Ketenproefbeheerder';

/* De uitkomst per schakel. Vier waarden en geen vijfde. */
export const SCHAKEL = {
  PASS: 'PASS',   // de verandering is in deze schakel gemeten
  GAT: 'GAT',     // deze schakel bestaat niet of draagt de verandering niet
  NAAD: 'NAAD',   // de schakel draagt hem WEL, maar via een benoemde omweg
  NIET_GEMETEN: 'NIET_GEMETEN',
};

/* ============================================================================
   DE SEO-NAAD STOND HIER ALS VASTE TEKST. NU WORDT HIJ GEMETEN.
   ----------------------------------------------------------------------------
   Hier stond een constante met de vindplaatsen erin: `laadBewijsregister()` op
   r349, r716 en r874. Twee van die drie nummers waren op 5 december 2026 al
   ONJUIST — gemeten staan ze op 349, 753 en 911. Een naad die zijn eigen
   vindplaats vastpint, veroudert bij de eerste regel die erboven bijkomt, en
   dan wijst de uitslag van de ketenproef naar code die daar niet staat.

   `seonaad.mjs` meet hem nu bij elke run: de aanroepen zonder padargument (op
   de code, met de helpers van `scripts/qa/statisch.mjs`), of de loaders een pad
   aannemen, en of een geïnjecteerd register de kandidatenlijst werkelijk
   bereikt — met een positieve controle, want een meting die zoekt of iets NIET
   voorkomt, slaagt ook als de detector blind is.

   DE UITKOMST VAN SCHAKEL 8 VOLGT DIE METING en staat niet meer vast. Wordt de
   naad gedicht, dan geeft deze schakel PASS zonder dat iemand dit bestand
   bijwerkt; is de doorgifte niet te meten, dan NIET_GEMETEN en nooit stil PASS.
   Zo kan een gedichte naad niet als NAAD blijven heten en een gegroeide naad
   niet als PASS.

   BEIDE KETENPROEVEN GEBRUIKEN DEZELFDE MODULE — deze en de echte uit
   `echte-keten.mjs` — zodat er één plek is waar de naad wordt gemeten.
   ========================================================================== */

/** De uitkomst van schakel 8, afgeleid van de meting. Drietallig. */
export function seoUitkomst(meting) {
  if (meting?.doorgifte_aangekomen === true) return SCHAKEL.PASS;
  if (meting?.doorgifte_aangekomen === false) return SCHAKEL.NAAD;
  return SCHAKEL.NIET_GEMETEN;
}

/* ===================================================== de drie mutaties */

export function doopGemeenteOm(basis) {
  const g = basis.per_gemeente?.[KETENGEMEENTE];
  if (!g) {
    throw new Error(`gemeente ${KETENGEMEENTE} staat niet in ${GEMEENTEREGISTER}; zonder die gemeente meet deze `
      + 'proef de keten niet tot in het rapport, want het proefadres ligt daar');
  }
  basis.per_gemeente[KETENGEMEENTE] = { ...g, naam: KETENNAAM };
  basis._synthetisch = `SYNTHETISCHE BRONVERSIE voor de ketenproef: gemeente ${KETENGEMEENTE} omgedoopt naar `
    + `'${KETENNAAM}'. Geen gemeten gegeven van PDOK.`;
  return basis;
}

export function voegGemeenteToe(basis) {
  const lijst = basis.gemeenten;
  if (!Array.isArray(lijst)) throw new Error(`${GEMEENTELIJST} draagt geen array \`gemeenten\``);
  const voorbeeld = lijst[0];
  lijst.push({
    ...voorbeeld,
    gemeentecode: KETENCODE_NIEUW,
    naam: KETENGEMEENTE_NIEUW,
    naam_officieel: KETENGEMEENTE_NIEUW,
    slug: 'ketenproefgemeente',
    aliassen: [],
  });
  /* HET KOPVELD MEE BIJWERKEN. Anders keurt `valideerGemeentelijst()` deze
     versie af op `aantal`, en dan meet de proef zijn eigen validatie in plaats
     van de keten. Dat die controle werkt, hoort in een eigen toets. */
  basis.aantal = lijst.length;
  basis._synthetisch = `SYNTHETISCHE BRONVERSIE voor de ketenproef: gemeente ${KETENCODE_NIEUW} toegevoegd.`;
  return basis;
}

export function vervangNetbeheerder(basis) {
  const r = basis.per_gemeente?.[KETENGEMEENTE];
  if (!r) throw new Error(`gemeente ${KETENGEMEENTE} staat niet in ${NETBEHEERDERREGISTER}`);
  basis.per_gemeente[KETENGEMEENTE] = { ...r, netbeheerder: KETENNETBEHEERDER };
  /* DE NIEUWE NAAM MOET OOK IN DE NETBEHEERDERSLIJST, anders keurt
     `valideerNetbeheerderregister()` niets af (hij controleert de lijst niet
     per gemeente) maar wijst de module naar een beheerder die het register
     niet kent — en dan meet de proef een halve keten. */
  if (Array.isArray(basis.netbeheerders) && !basis.netbeheerders.includes(KETENNETBEHEERDER)) {
    basis.netbeheerders = [...basis.netbeheerders, KETENNETBEHEERDER];
  }
  basis._synthetisch = `SYNTHETISCHE BRONVERSIE voor de ketenproef: netbeheerder van ${KETENGEMEENTE} vervangen `
    + `door '${KETENNETBEHEERDER}'.`;
  return basis;
}

/** Het ketenregister: drie taken met een mutatie, de rest ongewijzigd. */
export function ketenregister() {
  const reg = taakregister({ echtOphalen: false });
  reg.bestuurlijke_gebieden = {
    ...reg.bestuurlijke_gebieden,
    ophalen: synthetisch(GEMEENTEREGISTER, doopGemeenteOm),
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

/**
 * Het KETENPROFIEL: één rapportage die alle vier de betrokken modules draagt.
 *
 * De vier proefprofielen uit `proefopstelling.mjs` zijn met opzet SMAL — elk
 * meet één versmalling van `geraakteRapportages()`. Voor de ketenproef is
 * precies het omgekeerde nodig: één profiel dat door álle drie de gemuteerde
 * bronnen wordt geraakt, zodat één dataversie het bewijs van vier schakels
 * draagt. `kansen` hangt volgens de graaf aan `netbeheerder_register` en niet
 * aan het gemeenteregister; zonder die module is Opportunity Intelligence niet
 * te meten.
 */
export const KETENPROFIEL = Object.freeze({
  id: 'keten-pand',
  modules: ['locatieprofiel', 'gebouwkenmerken', 'netbeheerder', 'infrastructuur', 'kansen', 'samenvatting'],
  bronnen: ['bestuurlijke_gebieden', 'netbeheerder_register', 'pdok_locatieserver'],
});

/* ================================================= de schakels, één voor één */

function schakel(naam, uitkomst, bewijs, waarom = null) {
  return { schakel: naam, uitkomst, bewijs, waarom };
}

/**
 * De volle ketenproef.
 *
 * @param {string} [werkmap] een GEÏSOLEERDE werkmap; standaard een verse tmpmap
 */
export async function draaiKetenproef({ werkmap = null, graaf = null, log = () => {} } = {}) {
  const map = werkmap || mkdtempSync(join(tmpdir(), 'sync-keten-'));
  const o = opslag({ werkmap: map });

  /* ---- 0 · de nulstand: grondlegging en één cyclus zonder mutatie ---- */
  log('grondlegging op de gecommitte kopieën');
  const gelegd = await grondleg({ werkmap: map });
  const { proefAanvraag } = await import('../proefaanvraag.mjs');
  meldProefprofielenAan(o);
  P.meldAan(o, { ...KETENPROFIEL, aanvraag: proefAanvraag({ vastgoedtype: 'bedrijfspand' }) });

  log('nulcyclus (geen mutatie)');
  const nul = await draaiCyclus({ werkmap: map, graaf, cyclusId: 'keten-nul', log });

  const voor = {
    bronhash: actueleVersie(o, 'bestuurlijke_gebieden')?.hash || null,
    netbeheerderhash: actueleVersie(o, 'netbeheerder_register')?.hash || null,
    gemeentelijsthash: actueleVersie(o, 'locatieserver_gemeenten')?.hash || null,
    dataversie: P.actueleVersie(o, KETENPROFIEL.id)?.dataversie || null,
    geografie: actueleMomentopname(o, LAAG.GEOGRAFIE),
    seo: actueleMomentopname(o, LAAG.SEO_KANDIDATEN),
    authority: actueleMomentopname(o, LAAG.AUTHORITY_PRODUCTEN),
    dashboard: actueleMomentopname(o, LAAG.DASHBOARD),
    rapport: await leesRapportregel(o, KETENPROFIEL.id),
  };

  /* ---- 1 · de gecontroleerde bronwijziging ---- */
  log('ketencyclus met drie synthetische mutaties');
  const na = await draaiCyclus({
    werkmap: map, graaf, cyclusId: 'keten-mutatie', register: ketenregister(), log,
  });

  const naStand = {
    bronhash: actueleVersie(o, 'bestuurlijke_gebieden')?.hash || null,
    netbeheerderhash: actueleVersie(o, 'netbeheerder_register')?.hash || null,
    gemeentelijsthash: actueleVersie(o, 'locatieserver_gemeenten')?.hash || null,
    dataversie: P.actueleVersie(o, KETENPROFIEL.id)?.dataversie || null,
    geografie: actueleMomentopname(o, LAAG.GEOGRAFIE),
    seo: actueleMomentopname(o, LAAG.SEO_KANDIDATEN),
    authority: actueleMomentopname(o, LAAG.AUTHORITY_PRODUCTEN),
    dashboard: actueleMomentopname(o, LAAG.DASHBOARD),
    rapport: await leesRapportregel(o, KETENPROFIEL.id),
  };

  const u = (b) => na.uitkomsten.find((x) => x.taaksleutel === b || x.bron === b);
  const gem = u('bestuurlijke_gebieden');
  const net = u('netbeheerder_register');
  const lijst = u('locatieserver_gemeenten');

  /* DE SEO-NAAD WORDT HIER GEMETEN en niet in de schakel zelf, omdat de meting
     asynchroon is (zij importeert `kandidaten.mjs`) en de schakels synchroon
     worden gebouwd. Nul verzoeken naar buiten; gemeten op 5 december 2026 kost
     zij 473 ms bij de eerste aanroep (de module-import zit erin) en daarna 210
     en 248 ms. Hier stond "~130 ms" en dat getal is niet nagemeten. */
  log('de seo-naad meten');
  const seonaad = await meetSeoNaad();
  const schakels = [];

  /* ---- schakel 1 · bronwijziging ---- */
  schakels.push((() => {
    const veranderd = gem?.detectie?.veranderd || [];
    const raakt = veranderd.find((x) => x.id === KETENGEMEENTE);
    const nieuw = (lijst?.detectie?.nieuw || []).find((x) => x.id === KETENCODE_NIEUW);
    const netRij = (net?.detectie?.veranderd || []).find((x) => x.id === KETENGEMEENTE);
    const alledrie = Boolean(raakt && nieuw && netRij);
    return schakel('bronwijziging', alledrie ? SCHAKEL.PASS : SCHAKEL.GAT, {
      gemeenteregister: raakt
        ? `${KETENGEMEENTE} gewijzigd: ${raakt.velden.map((f) => `${f.veld} ${JSON.stringify(f.van)}→${JSON.stringify(f.naar)}`).join(', ')}`
        : 'NIET GEMETEN',
      gemeentelijst: nieuw ? `${KETENCODE_NIEUW} nieuw (${nieuw.waarde?.naam})` : 'NIET GEMETEN',
      netbeheerderregister: netRij
        ? `${KETENGEMEENTE} gewijzigd: ${netRij.velden.map((f) => f.veld).join(', ')}`
        : 'NIET GEMETEN',
      verzoeken_naar_buiten: na.verzoeken_naar_buiten,
    }, alledrie ? null
      : 'niet alle drie de mutaties zijn als entiteitswijziging gedetecteerd');
  })());

  /* ---- schakel 2 · validatie ---- */
  schakels.push((() => {
    const regels = journaal(o, { soort: REGEL.VALIDATIE_GOED }).regels
      .filter((r) => r.cyclus === 'keten-mutatie');
    const perTaak = Object.fromEntries(regels.map((r) => [r.taaksleutel || r.bron, r.gemeten]));
    /* DE VALIDATIE MOET DE NIEUWE GETALLEN HEBBEN GEZIEN. Een `gemeenten: 342`
       in de gemeentelijst zou betekenen dat de validatie de oude versie
       beoordeelde — en dan zegt een groene validatie niets. */
    const lijstGemeten = perTaak.locatieserver_gemeenten?.gemeenten ?? null;
    const ok = regels.length >= 3 && lijstGemeten === 343;
    return schakel('validatie', ok ? SCHAKEL.PASS : SCHAKEL.GAT, {
      goedgekeurde_taken: regels.length,
      gemeten_per_taak: perTaak,
    }, ok ? null : `de validatie zag ${lijstGemeten} gemeenten in de gemeentelijst in plaats van 343`);
  })());

  /* ---- schakel 3 · nieuwe dataversie ---- */
  schakels.push((() => {
    const bevestigd = journaal(o, { soort: REGEL.VERSIE_BEVESTIGD }).regels.length;
    const alledrie = naStand.bronhash !== voor.bronhash
      && naStand.netbeheerderhash !== voor.netbeheerderhash
      && naStand.gemeentelijsthash !== voor.gemeentelijsthash;
    return schakel('nieuwe dataversie', alledrie ? SCHAKEL.PASS : SCHAKEL.GAT, {
      bestuurlijke_gebieden: `${voor.bronhash} → ${naStand.bronhash}`,
      netbeheerder_register: `${voor.netbeheerderhash} → ${naStand.netbeheerderhash}`,
      locatieserver_gemeenten: `${voor.gemeentelijsthash} → ${naStand.gemeentelijsthash}`,
      bevestigingen_in_journaal: bevestigd,
    }, alledrie ? null : 'niet elke gemuteerde bron kreeg een nieuwe bevestigde versie');
  })());

  /* ---- schakel 4 · geografische herberekening ---- */
  schakels.push((() => {
    const g0 = voor.geografie;
    const g1 = naStand.geografie;
    if (!g1) return schakel('geografische herberekening', SCHAKEL.GAT, {}, 'er is geen geografische momentopname');
    const afw = (g1.naamafwijkingen || []).find((x) => x.code === KETENGEMEENTE);
    const ok = Boolean(afw) && afw.register === KETENNAAM;
    return schakel('geografische herberekening', ok ? SCHAKEL.PASS : SCHAKEL.GAT, {
      gemeenten_in_register: `${g0?.gemeenten_in_register ?? '?'} → ${g1.gemeenten_in_register}`,
      dekkingsgraad: `${g0?.dekkingsgraad ?? '?'} → ${g1.dekkingsgraad}`,
      naamafwijkingen: `${(g0?.naamafwijkingen || []).length} → ${g1.naamafwijkingen.length}`,
      gemeente_0202: afw ? `register '${afw.register}' tegen profiel '${afw.profiel}'` : 'geen afwijking gevonden',
      niet_herberekend: g1.niet_herberekend,
    }, ok ? null
      : `de omgedoopte gemeente ${KETENGEMEENTE} komt niet als naamafwijking terug in de verzoening`);
  })());

  /* ---- schakel 5 · Area / Property Intelligence ---- */
  schakels.push((() => {
    /* AREA en PROPERTY zijn hier twee verschillende metingen, en §36 noemt ze
       met een schuine streep alsof het één schakel is. Zij zijn het niet:
         AREA     de gebiedslaag — `data/gebiedsprofielen` en de verzoening
                  daarvan. Die is hierboven gemeten.
         PROPERTY de pandlaag — de modules `locatieprofiel` en
                  `gebouwkenmerken` van een rapportage over ÉÉN object.
       Property is de scherpste meting van de twee, want daar is de nieuwe
       gemeentenaam LETTERLIJK terug te vinden. */
    const r0 = voor.rapport;
    const r1 = naStand.rapport;
    const ok = r1?.gemeente === KETENNAAM;
    return schakel('Area / Property Intelligence', ok ? SCHAKEL.PASS : SCHAKEL.GAT, {
      area: naStand.geografie
        ? `${naStand.geografie.gedekt} van ${naStand.geografie.gemeenten_in_register} gemeenten met gebiedsprofiel`
        : 'NIET GEMETEN',
      property_gemeentenaam: `${r0?.gemeente ?? '?'} → ${r1?.gemeente ?? '?'}`,
      property_modulestatus: r1?.locatieprofiel ?? null,
      bron_van_de_regel: r1?.gemeentebron ?? null,
    }, ok ? null
      : `de pandmodule drukt '${r1?.gemeente}' af en niet de gemuteerde naam '${KETENNAAM}'; `
        + 'de bronwijziging bereikt de Property-laag dan niet');
  })());

  /* ---- schakel 6 · Opportunity Intelligence ---- */
  schakels.push((() => {
    const r0 = voor.rapport;
    const r1 = naStand.rapport;
    /* DE KANSENMODULE IS DE OPPORTUNITY-LAAG en zij hangt volgens de graaf aan
       `netbeheerder_register` — niet aan het gemeenteregister. De meting is
       daarom tweeledig: de module moet er zijn EN de nieuwe netbeheerder moet
       in het rapport staan. De tweede helft is de scherpe: een module die
       GEREED heet maar nog met de oude beheerder rekent, is het geval dat
       niemand zou zien. */
    const ok = Boolean(r1?.kansen) && r1.netbeheerder === KETENNETBEHEERDER;
    return schakel('Opportunity Intelligence', ok ? SCHAKEL.PASS : SCHAKEL.GAT, {
      kansenmodule: `${r0?.kansen ?? '?'} → ${r1?.kansen ?? '?'}`,
      kansen_aantal: `${r0?.kansen_aantal ?? '?'} → ${r1?.kansen_aantal ?? '?'}`,
      netbeheerder_in_het_rapport: `${r0?.netbeheerder ?? '?'} → ${r1?.netbeheerder ?? '?'}`,
      regel: r1?.netbeheerderlabel ?? null,
      ook_in_de_infrastructuurmodule: r1?.netbeheerder_in_infrastructuur ?? null,
      infrastructuur_aantal: `${r0?.infrastructuur_aantal ?? '?'} → ${r1?.infrastructuur_aantal ?? '?'}`,
    }, ok ? null
      : 'de kansenmodule draagt de nieuwe netbeheerder niet; dan bereikt de bronwijziging de '
        + 'Opportunity-laag niet');
  })());

  /* ---- schakel 7 · Report Engine ---- */
  schakels.push((() => {
    const ok = Boolean(naStand.dataversie) && naStand.dataversie !== voor.dataversie;
    const regels = journaal(o, { soort: REGEL.PROFIEL_HERBEREKEND }).regels
      .filter((r) => r.cyclus === 'keten-mutatie');
    return schakel('Report Engine', ok ? SCHAKEL.PASS : SCHAKEL.GAT, {
      dataversie: `${voor.dataversie} → ${naStand.dataversie}`,
      herberekende_profielen: regels.length,
      bewaarde_versies: P.versies(o, KETENPROFIEL.id).length,
      /* HET GETAL DAT §41 DRAAGT: hoeveel profielen zijn NIET aangeraakt. */
      niet_aangeraakt: na.profielen_overgeslagen,
    }, ok ? null : 'het ketenprofiel kreeg geen nieuwe dataversie');
  })());

  /* ---- schakel 8 · SEO-kandidaten ---- */
  schakels.push((() => {
    const s1 = naStand.seo;
    if (!s1) return schakel('SEO-kandidaten', SCHAKEL.GAT, {}, 'er is geen kandidatenmomentopname');
    const gebonden = s1.gebonden_aan_bron || {};
    const raakbaar = Object.entries(gebonden)
      .filter(([, v]) => (v.kandidaten || []).length)
      .map(([k, v]) => `${k}: ${v.kandidaten.length}`);
    /* DE BINDING IS DE ONDERGRENS. Bindt de laag de kandidaten NIET aan de
       gewijzigde bronnen, dan draagt de schakel niets — ook geen naad — en is
       het een GAT. Boven die grens bepaalt de METING of dit een NAAD is of een
       PASS; zie `seonaad.mjs` en `seoUitkomst()`. */
    if (!raakbaar.length) {
      return schakel('SEO-kandidaten', SCHAKEL.GAT, {
        kandidaten: `${voor.seo?.kandidaten ?? '?'} → ${s1.kandidaten}`,
      }, 'geen enkele kandidaat is aan een van de gemuteerde bronnen gebonden');
    }
    return schakel('SEO-kandidaten', seoUitkomst(seonaad), {
      kandidaten: `${voor.seo?.kandidaten ?? '?'} → ${s1.kandidaten}`,
      per_advies: s1.per_advies,
      gebonden_aan_de_gemuteerde_bronnen: raakbaar,
      niet_gebonden: (s1.niet_gebonden_aan_een_gesynchroniseerde_bron || []).length,
      gepubliceerd: s1.gepubliceerd,
      naad: seonaad,
    }, naadtekst(seonaad));
  })());

  /* ---- schakel 9 · Authority Engine ---- */
  schakels.push((() => {
    const a1 = naStand.authority;
    if (!a1) return schakel('Authority Engine', SCHAKEL.GAT, {}, 'er is geen Authority-momentopname');
    const d0 = voor.authority?.gemeentedekking_uit_bronversie;
    const d1 = a1.gemeentedekking_uit_bronversie;
    const ok = Boolean(d1?.dekkingsregel) && d1.gemeenten_in_bronversie === 343
      && String(d1.dekkingsregel).includes(KETENGEMEENTE_NIEUW.split(' ')[0]);
    return schakel('Authority Engine', ok ? SCHAKEL.PASS : SCHAKEL.GAT, {
      producten: a1.producten.length,
      bestanden: a1.bestanden,
      poort: a1.poort,
      gemeenten_in_bronversie: `${d0?.gemeenten_in_bronversie ?? '?'} → ${d1?.gemeenten_in_bronversie ?? '?'}`,
      dekkingsregel: `${d0?.dekkingsregel ?? '?'} → ${d1?.dekkingsregel ?? '?'}`,
      grens: a1.grens,
    }, ok ? null
      : 'de dekkingsregel van het Authority-kerncijfer `profielen` draagt de nieuwe gemeente niet');
  })());

  /* ---- schakel 10 · Dashboard ---- */
  schakels.push((() => {
    const d1 = naStand.dashboard;
    if (!d1) return schakel('Dashboard', SCHAKEL.GAT, {}, 'er is geen dashboardmomentopname');
    const bestand = join(map, 'dashboardstaat.json');
    const opSchijf = existsSync(bestand) ? JSON.parse(readFileSync(bestand, 'utf8')) : null;
    const hashes = d1.bronversies || {};
    const ok = hashes.bestuurlijke_gebieden === naStand.bronhash
      && d1.geografie?.gemeenten_in_register === naStand.geografie?.gemeenten_in_register
      && Boolean(opSchijf);
    return schakel('Dashboard', ok ? SCHAKEL.PASS : SCHAKEL.GAT, {
      bestand: ok ? bestand.slice(map.length + 1) : 'NIET GESCHREVEN',
      bronversie_in_het_dashboard: hashes.bestuurlijke_gebieden || null,
      geografie: d1.geografie,
      seo_kandidaten: d1.seo_kandidaten,
      authority: d1.authority_producten,
      bronnen_die_aandacht_vragen: d1.bronnen?.aandacht?.length ?? null,
      laatste_cyclus: d1.synchronisatie?.laatste_cyclus || null,
    }, ok ? null : 'het dashboard draagt niet de bronversie van deze cyclus');
  })());

  const perUitkomst = {};
  for (const s of schakels) perUitkomst[s.uitkomst] = (perUitkomst[s.uitkomst] || 0) + 1;

  return {
    werkmap: map,
    grondlegging: gelegd.gelegd.map((g) => ({ bron: g.bron, ok: g.ok, hash: g.hash || null })),
    nulcyclus: { oordeel: nul.oordeel, duur_ms: nul.duur_ms, verzoeken: nul.verzoeken_naar_buiten },
    ketencyclus: { oordeel: na.oordeel, duur_ms: na.duur_ms, verzoeken: na.verzoeken_naar_buiten },
    schakels,
    per_uitkomst: perUitkomst,
    verzoeken_naar_buiten: nul.verzoeken_naar_buiten + na.verzoeken_naar_buiten,
    /* EEN NAAD IS GEEN FAIL. Hij is een benoemde beperking met een pad en een
       reden; een GAT is het ontbreken van de schakel. Alleen een GAT maakt deze
       proef rood, want een naad die in de uitkomst staat, is bewezen en niet
       verzwegen. */
    oordeel: (perUitkomst[SCHAKEL.GAT] || 0) === 0 && (perUitkomst[SCHAKEL.NIET_GEMETEN] || 0) === 0
      ? 'PASS' : 'FAIL',
  };
}

/**
 * De drie regels uit een rapportage die de keten draagt.
 *
 * GEËXPORTEERD OMDAT DE ECHTE KETENPROEF HEM HERGEBRUIKT. `echte-keten.mjs`
 * meet precies dezelfde drie regels — de gemeentenaam, de netbeheerder en de
 * kansenmodule — maar met een bronversie die bij PDOK is OPGEHAALD in plaats
 * van uit de gecommitte kopie. Twee keer dezelfde samenstelling schrijven zou
 * betekenen dat de ene de correctie op het netbeheerderLABEL mist die de andere
 * wel heeft; die val staat hieronder beschreven en is één keer gevallen.
 *
 * `profielen.mjs` bewaart per versie alleen de modulesleutels met hun status —
 * met opzet, want een bewaarde rapportage is een document en geen cache. Voor
 * de keten is de TEKST nodig: de gemeentenaam en de netbeheerder zoals zij in
 * het rapport staan. Daarom wordt het rapport hier opnieuw samengesteld met de
 * ACTUELE bronversies uit de versieopslag erin — dezelfde injectie die
 * `P.herbereken()` doet, achter hetzelfde netwerksurrogaat, en zonder iets te
 * bewaren.
 */
export async function leesRapportregel(o, id) {
  const p = P.lees(o, id);
  if (!p) return null;
  const { metProefnetwerk } = await import('../proefaanvraag.mjs');
  const { verzamelFeiten, stelSamen, lokaleBronnen } = await import('../../rapport/engine.mjs');
  try {
    const { uitkomst } = await metProefnetwerk({}, async () => {
      const bronnen = lokaleBronnen();
      /* De injectie per bronversie die in de opslag staat. `bestuurlijk` is de
         sleutel van `data/geo/bestuurlijke-gebieden.json` en `netbeheerders`
         die van `data/bewijs/netbeheerders.json` — gelezen uit `lokaalpad()`
         via `P.lokaleSleutelVoorDataset()`, niet hier opgeschreven. */
      for (const [taak, dataset] of [
        ['bestuurlijke_gebieden', GEMEENTEREGISTER],
        ['netbeheerder_register', NETBEHEERDERREGISTER],
        ['locatieserver_gemeenten', GEMEENTELIJST],
      ]) {
        const waarde = actueleWaarde(o, taak);
        const sleutel = P.lokaleSleutelVoorDataset(dataset);
        if (waarde && sleutel && Object.hasOwn(bronnen, sleutel)) bronnen[sleutel] = waarde;
      }
      const feiten = await verzamelFeiten(p.aanvraag, bronnen);
      return stelSamen(feiten, { generatiedatum: p.aanvraag?.generatiedatum });
    });
    const mod = (s) => (uitkomst.modules || []).find((m) => m.sleutel === s);
    const loc = mod('locatieprofiel');
    /* HET LABEL WORDT OP VOORVOEGSEL GEZOCHT EN NIET OP GELIJKHEID, en dat is
       gemeten: de netbeheerderregel heet 'Netbeheerder elektriciteit' en niet
       'Netbeheerder'. Met een gelijkheidsvergelijking vond deze proef hem niet
       en meldde zij een GAT in de Opportunity-schakel die er niet was — de
       waarde stond er, de zoekterm was te nauw. */
    const regel = (m, voorvoegsel) => (m?.blokken || [])
      .flatMap((b) => b.regels || [])
      .find((r) => String(r.label || '').toLowerCase().startsWith(voorvoegsel));
    const gemeenteregel = regel(loc, 'gemeente');
    const net = mod('netbeheerder');
    const netregel = regel(net, 'netbeheerder');
    const kansen = mod('kansen');
    const infra = mod('infrastructuur');
    /* EEN KANSENBLOK DRAAGT `rijen` OF `stappen`, niet `regels` — gemeten:
       'Wat hier te onderzoeken valt' is een tabel en '6 oplossingen wachten op
       5 gegevens' is een stappenlijst. Wie hier alleen `regels` telt, krijgt
       nul en leest dat als een lege module. */
    const tel = (m) => (m?.blokken || []).reduce(
      (n, b) => n + (b.rijen?.length || 0) + (b.stappen?.length || 0) + (b.regels?.length || 0), 0
    );
    /* DE NETBEHEERDERNAAM IN DE INFRASTRUCTUURTABEL. Dat is de tweede,
       onafhankelijke plek waar dezelfde bronwaarde terechtkomt; staat hij daar
       ook, dan is de keten niet via één veld bewezen maar via twee modules. */
    const infratekst = JSON.stringify(infra?.blokken || []);
    return {
      status: uitkomst.status,
      dataversie: uitkomst.dataversie,
      gemeente: gemeenteregel?.waarde ?? null,
      gemeentebron: gemeenteregel?.bron ?? null,
      locatieprofiel: loc?.status ?? null,
      netbeheerder: netregel?.waarde ?? null,
      netbeheerderlabel: netregel?.label ?? null,
      netbeheerder_in_infrastructuur: netregel?.waarde
        ? infratekst.includes(String(netregel.waarde)) : null,
      infrastructuur: infra?.status ?? null,
      kansen: kansen?.status ?? null,
      kansen_aantal: tel(kansen),
      infrastructuur_aantal: tel(infra),
    };
  } catch (e) {
    return { waarom: `NIET GEMETEN: ${String(e.message || e)}` };
  }
}

export { WORTEL };
