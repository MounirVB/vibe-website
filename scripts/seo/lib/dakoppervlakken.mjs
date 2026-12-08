/* ============================================================================
   VIJF OPPERVLAKKEN, EN ZIJ ZIJN NIET HETZELFDE — §4
   ----------------------------------------------------------------------------
   §4 van docs/strategisch-dossier/20-opdracht-blokkades-oplossen.md vraagt
   onderscheid tussen vijf grootheden, en noemt ze bij naam:

     · BAG-pandoppervlakte
     · Horizontale dakprojectie
     · Werkelijke dakoppervlakte
     · Indicatief bruikbaar PV-oppervlak
     · Indicatief opwekpotentieel

   Die vijf stonden in drie bestanden met namen die hun verschil niet dragen.
   `dakvlak_m2_plat` in panden.json is de BAG-voetafdruk met de AANNAME van een
   plat dak erbij; `opp_grond_m2` in dakvlakken.json is de horizontale
   projectie van de 3DBAG; `dak_totaal_m2` is plat plus schuin en dus het
   WERKELIJKE dakvlak. Drie getallen die alle drie "dakoppervlak" heten en in
   die volgorde groter worden.

   DIT BESTAND REKENT NIETS NIEUWS UIT. Het leest de drie gemeten lagen en
   geeft per terrein de vijf grootheden terug MET hun hardheid, hun bron en de
   DEKKING die erbij hoort. Wat het toevoegt is dat een aanroeper niet meer kan
   kiezen welk getal hij "het dakoppervlak" noemt.

   ══ DE DRIE HARDHEDEN, EN WAAROM ZIJ MEEREIZEN ══════════════════════════════

     VASTGESTELD    de waarde komt rechtstreeks uit een bron, met peiljaar of
                    ophaaldatum. Geen factor, geen omrekening.
     INDICATIEF     er zit een aanname in de weg van bron naar getal. Het getal
                    mag worden gebruikt, maar niet zonder de aanname te noemen.
     ONTBREEKT      er is voor dit terrein geen meting. Dat is een UITKOMST en
                    geen nul: een terrein zonder 3DBAG-dekking heeft geen
                    dakvlak van 0 m², het heeft een ONBEKEND dakvlak.

   Dat laatste onderscheid is de hele reden dat dit bestand bestaat. §4 zegt
   het zelf: *"Extrapoleer ontbrekende gegevens niet stilzwijgend."* Een som
   over 3.641 terreinen waarvan 2.800 geen meting hebben, is geen landelijke
   som — en zonder deze laag is dat verschil in de getallen niet te zien.

   ══ DE DEKKING IS GEEN BIJLAGE MAAR EEN FACTOR ══════════════════════════════

   De 3DBAG bevat alleen panden met een geslaagde 3D-reconstructie. Gemeten op
   8 december 2026, 3DBAG-uniek tegen `bag:pand` van PDOK op exact dezelfde
   bbox: 99 % op het ene vierkant, 39 % op Bedrijvenpark A37, en 8 % in het
   noordwestkwadrant daarvan. Opdelen haalt er niets bij — de panden zijn er in
   de bron niet.

   Elke rij draagt daarom `dekking`: het aandeel van de BAG-panden dat de
   3DBAG op dat terrein werkelijk kent. Een werkelijke dakoppervlakte bij een
   dekking van 0,39 is geen dakoppervlakte van dat terrein maar van 39 % ervan,
   en wie hem optelt zonder dat te zeggen, publiceert een onderschatting.

   ══ DE VIJFDE IS DE ENIGE DIE OP EEN AANNAME RUST ═══════════════════════════

   Het indicatieve opwekpotentieel komt uit `M2_PER_KWP = 5` in
   scripts/rapport/module-gebied.mjs, en die constante noemt zichzelf daar met
   zoveel woorden "een AANNAME over de maat van een module, geen meting".

   TOT 8 DECEMBER 2026 STOND ER DAAROM GEEN kWp OP TERREINNIVEAU, en de grond
   daarvoor staat in scripts/seo/lib/terreinen.mjs: een paginagetal dat een
   aanname verbergt is precies wat §10 van de elfde opdracht verbiedt. §4 van
   de dertiende opdracht vraagt het getal nu WEL — als *indicatief* — en dat is
   iets anders dan de oude grond omdraaien: de omrekening mag, zolang zij als
   INDICATIEF is gemerkt en de aanname meereist. Beide staan in de rij.
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '..', '..', '..');

/** De drie hardheden; zie de kop. */
export const HARDHEID = Object.freeze({
  VASTGESTELD: 'VASTGESTELD',
  INDICATIEF: 'INDICATIEF',
  ONTBREEKT: 'ONTBREEKT',
});

/**
 * Vierkante meter paneelvlak per kWp.
 *
 * DEZELFDE WAARDE ALS IN module-gebied.mjs, EN DAT IS GEEN KOPIE DIE KAN
 * VERLOPEN: `oppervlakkenVoor()` leest de constante dáár wanneer zij
 * beschikbaar is en valt alleen op deze waarde terug wanneer de module niet te
 * importeren is (een toetsboom zonder scripts/rapport, bijvoorbeeld). Die
 * terugval staat in de rij als zodanig.
 */
export const M2_PER_KWP_TERUGVAL = 5;

const PADEN = Object.freeze({
  dakvlakken: ['data', 'bedrijventerreinen', 'dakvlakken.json'],
  panden: ['data', 'bedrijventerreinen', 'panden.json'],
  grenzen: ['data', 'bedrijventerreinen', 'terreingrenzen.json'],
});

function laag(sleutel, wortel) {
  const bestand = join(wortel, ...PADEN[sleutel]);
  if (!existsSync(bestand)) return { ok: false, waarom: `${PADEN[sleutel].join('/')} bestaat niet`, perRin: new Map(), kop: null };
  const j = JSON.parse(readFileSync(bestand, 'utf8'));
  const perRin = new Map();
  for (const lijst of Object.values(j.per_gemeente || {})) {
    for (const rij of lijst) perRin.set(String(rij.rin), rij);
  }
  return { ok: true, waarom: null, perRin, kop: j };
}

/** De kWp-aanname uit de rapportagelaag, of de terugval. */
async function m2PerKwp(wortel) {
  const pad = join(wortel, 'scripts', 'rapport', 'module-gebied.mjs');
  if (!existsSync(pad)) {
    return { waarde: M2_PER_KWP_TERUGVAL, herkomst: 'terugval in dakoppervlakken.mjs; module-gebied.mjs is hier niet te lezen' };
  }
  try {
    const mod = await import(pad);
    if (typeof mod.M2_PER_KWP === 'number') {
      return { waarde: mod.M2_PER_KWP, herkomst: 'M2_PER_KWP uit scripts/rapport/module-gebied.mjs' };
    }
  } catch { /* de terugval hieronder */ }
  return { waarde: M2_PER_KWP_TERUGVAL, herkomst: 'terugval in dakoppervlakken.mjs; module-gebied.mjs draagt geen M2_PER_KWP' };
}

/** Eén grootheid, met alles wat een lezer erover moet weten. */
const grootheid = (waarde, hardheid, bron, waarom = null) => ({
  m2: waarde, hardheid, bron, waarom,
});

/**
 * De vijf oppervlakken voor ALLE terreinen waarvoor er iets te zeggen is.
 *
 * @returns {Promise<{rijen: Map<string, object>, dekking: object, aanname: object, lagen: object}>}
 */
export async function oppervlakken({ wortel = WORTEL } = {}) {
  const dak = laag('dakvlakken', wortel);
  const pand = laag('panden', wortel);
  const grens = laag('grenzen', wortel);
  const kwp = await m2PerKwp(wortel);

  /* ALLE RIN'S DIE ÉÉN VAN DE DRIE LAGEN KENT, en niet alleen de doorsnede.
     Een terrein dat wel een grens en panden heeft maar nog geen 3DBAG-meting,
     hoort in deze lijst te staan MET een ONTBREEKT op de werkelijke
     dakoppervlakte — zou hij wegvallen, dan zou een aanroeper de som over de
     gemeten terreinen voor de landelijke som houden. */
  const rins = new Set([...dak.perRin.keys(), ...pand.perRin.keys(), ...grens.perRin.keys()]);

  const rijen = new Map();
  for (const rin of rins) {
    const d = dak.perRin.get(rin) || null;
    const p = pand.perRin.get(rin) || null;
    const g = grens.perRin.get(rin) || null;

    /* DE DEKKING: welk aandeel van de BAG-panden kent de 3DBAG hier? */
    const dekking = d && d.bag_panden > 0 && Number.isFinite(d.panden)
      ? Number((d.panden / d.bag_panden).toFixed(4))
      : null;

    const bagOpp = p && Number.isFinite(p.grondvlak_m2)
      ? grootheid(p.grondvlak_m2, HARDHEID.VASTGESTELD,
        'BAG via PDOK (bag:pand), centroïde binnen de terreingrens')
      : grootheid(null, HARDHEID.ONTBREEKT, null, 'geen pandenlaag voor dit terrein');

    const projectie = d && Number.isFinite(d.opp_grond_m2) && d.panden > 0
      ? grootheid(d.opp_grond_m2, HARDHEID.VASTGESTELD,
        '3DBAG b3_opp_grond — het grondvlak van de LoD0-vlakken')
      : grootheid(null, HARDHEID.ONTBREEKT, null,
        d ? 'de 3DBAG kent op dit terrein geen panden' : 'geen 3DBAG-meting voor dit terrein');

    const werkelijk = d && Number.isFinite(d.dak_totaal_m2) && d.panden > 0
      ? grootheid(d.dak_totaal_m2, HARDHEID.VASTGESTELD,
        '3DBAG b3_opp_dak_plat + b3_opp_dak_schuin, uit de AHN-puntenwolk')
      : grootheid(null, HARDHEID.ONTBREEKT, null,
        d ? 'de 3DBAG kent op dit terrein geen panden' : 'geen 3DBAG-meting voor dit terrein');

    /* HET BRUIKBARE PV-OPPERVLAK IS INDICATIEF EN GEEN POTENTIEEL. Het is het
       PLATTE dakdeel van panden zonder glasdak en zonder kas — een
       ONDERGRENS. Oriëntatie van schuine vlakken, dakopbouwen, schaduw en
       draagkracht staan in geen open bron en gaan er dus nog af. */
    const pv = d && Number.isFinite(d.pv_ondergrens_m2) && d.panden > 0
      ? grootheid(d.pv_ondergrens_m2, HARDHEID.INDICATIEF,
        '3DBAG: het platte dakdeel van panden zonder glasdak en zonder kas',
        'een ONDERGRENS: oriëntatie, dakopbouwen, schaduw en draagkracht staan in geen open bron '
        + 'en gaan er nog af')
      : grootheid(null, HARDHEID.ONTBREEKT, null,
        d ? 'de 3DBAG kent op dit terrein geen panden' : 'geen 3DBAG-meting voor dit terrein');

    /* DE VIJFDE, EN DE ENIGE DIE OP EEN AANNAME RUST. */
    const opwek = pv.m2 != null
      ? {
        kwp: Number((pv.m2 / kwp.waarde).toFixed(1)),
        hardheid: HARDHEID.INDICATIEF,
        bron: `${pv.bron}, omgerekend met ${kwp.waarde} m² per kWp`,
        waarom: `de omrekening rust op een AANNAME over de maat van een module (${kwp.herkomst}) `
          + 'en niet op een meting. Het getal erft daarbij de ondergrens van het PV-oppervlak '
          + 'hierboven en de dekking van dit terrein.',
      }
      : {
        kwp: null,
        hardheid: HARDHEID.ONTBREEKT,
        bron: null,
        waarom: 'zonder bruikbaar PV-oppervlak is er niets om te rekenen',
      };

    rijen.set(rin, {
      rin,
      naam: d?.naam ?? p?.naam ?? null,
      gemeentecode: d?.gemeentecode ?? p?.gemeentecode ?? null,
      terrein_m2: g && Number.isFinite(g.oppervlakte_m2)
        ? grootheid(g.oppervlakte_m2, HARDHEID.VASTGESTELD, 'IBIS-terreingrens via de WFS, schoenveterformule over de buitenringen')
        : grootheid(null, HARDHEID.ONTBREEKT, null, 'geen terreingrens voor dit terrein'),
      /* 1 */ bag_pandoppervlakte: bagOpp,
      /* 2 */ horizontale_dakprojectie: projectie,
      /* 3 */ werkelijke_dakoppervlakte: werkelijk,
      /* 4 */ bruikbaar_pv_oppervlak: pv,
      /* 5 */ indicatief_opwekpotentieel: opwek,
      dekking: {
        aandeel: dekking,
        panden_3dbag: d?.panden ?? null,
        panden_bag: d?.bag_panden ?? null,
        waarom: dekking == null
          ? 'niet te bepalen: er is geen 3DBAG-meting of geen BAG-telling voor dit terrein'
          : 'het aandeel van de BAG-panden dat de 3DBAG op dit terrein kent. De 3DBAG bevat '
            + 'alleen panden met een geslaagde 3D-reconstructie.',
      },
    });
  }

  return {
    rijen,
    lagen: {
      dakvlakken: { ok: dak.ok, waarom: dak.waarom, terreinen: dak.perRin.size },
      panden: { ok: pand.ok, waarom: pand.waarom, terreinen: pand.perRin.size },
      grenzen: { ok: grens.ok, waarom: grens.waarom, terreinen: grens.perRin.size },
    },
    aanname: kwp,
  };
}

/**
 * De landelijke som — MET de dekking erbij, en nooit zonder.
 *
 * WAAROM DEZE FUNCTIE EEN EIGEN NAAM HEEFT. Een aanroeper die zelf over
 * `rijen` optelt, telt de ONTBREEKT-rijen als nul mee en krijgt een som die er
 * volledig uitziet. Deze functie geeft per grootheid het totaal ÉN over hoeveel
 * terreinen dat totaal gaat, zodat die twee niet te scheiden zijn.
 */
export function landelijk(uit) {
  const velden = [
    'bag_pandoppervlakte', 'horizontale_dakprojectie', 'werkelijke_dakoppervlakte',
    'bruikbaar_pv_oppervlak',
  ];
  const som = {};
  for (const veld of velden) {
    let totaal = 0;
    let gemeten = 0;
    let ontbreekt = 0;
    for (const r of uit.rijen.values()) {
      const g = r[veld];
      if (g.m2 == null) { ontbreekt += 1; continue; }
      totaal += g.m2;
      gemeten += 1;
    }
    som[veld] = {
      m2: Math.round(totaal),
      ha: Number((totaal / 10000).toFixed(1)),
      terreinen_gemeten: gemeten,
      terreinen_zonder_meting: ontbreekt,
      hardheid: veld === 'bruikbaar_pv_oppervlak' ? HARDHEID.INDICATIEF : HARDHEID.VASTGESTELD,
    };
  }

  let kwp = 0;
  let kwpGemeten = 0;
  for (const r of uit.rijen.values()) {
    if (r.indicatief_opwekpotentieel.kwp == null) continue;
    kwp += r.indicatief_opwekpotentieel.kwp;
    kwpGemeten += 1;
  }
  som.indicatief_opwekpotentieel = {
    kwp: Math.round(kwp),
    terreinen_gemeten: kwpGemeten,
    terreinen_zonder_meting: uit.rijen.size - kwpGemeten,
    hardheid: HARDHEID.INDICATIEF,
    aanname: uit.aanname,
  };

  /* DE GEWOGEN DEKKING OVER DE TERREINEN DIE ER ÉÉN HEBBEN. */
  let p3 = 0;
  let pb = 0;
  let metDekking = 0;
  for (const r of uit.rijen.values()) {
    if (r.dekking.aandeel == null) continue;
    p3 += r.dekking.panden_3dbag;
    pb += r.dekking.panden_bag;
    metDekking += 1;
  }

  return {
    terreinen: uit.rijen.size,
    som,
    dekking: {
      gewogen: pb > 0 ? Number((p3 / pb).toFixed(4)) : null,
      terreinen_met_dekking: metDekking,
      panden_3dbag: p3,
      panden_bag: pb,
      waarom: 'de 3DBAG bevat alleen panden met een geslaagde 3D-reconstructie. Een som over de '
        + 'werkelijke dakoppervlakte is daarmee een ONDERSCHATTING van onbekende grootte; dit '
        + 'getal is de enige maat die er iets over zegt.',
    },
  };
}
