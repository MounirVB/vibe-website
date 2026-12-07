/* ============================================================================
   GEBIEDSPROFIELEN · HET PROFIEL ZELF
   ----------------------------------------------------------------------------
   AREA-22. Een vooraf berekend gebiedsprofiel. GEEN cache van losse
   API-antwoorden: een cache bewaart wat een bron zei, een profiel bewaart een
   AFGEROND GETAL MET ZIJN NOEMER. Het verschil merk je pas bij de tweede
   lezer: een cache moet opnieuw worden uitgelegd, een profiel niet.

   DEZE MODULE IS SYNCHROON EN RAAKT GEEN NETWERK. Dat is dezelfde keuze die
   `module-gebied.mjs` maakt en om dezelfde reden: de engine roept modules
   synchroon aan, en een profiel moet toetsbaar zijn zonder bron. Alle metingen
   komen als gewone invoer binnen; wie ze ophaalt, is `bouw.mjs`.

   ──────────────────────── WAT EEN PROFIEL MOET KUNNEN ──────────────────────
   §22 vraagt één profiel dat direct bruikbaar is voor drie dingen. Dat zijn
   geen drie profielen maar drie PROJECTIES, en zij verschillen op precies één
   punt: wat er mag.

     voorRapportage()  alles wat `klantrapport: true` is in RECHTEN. De
                       uitkomst is de WAARDE-vorm van `bag-aggregatie.mjs`,
                       zodat het bestaande blad 'Dit gebied in cijfers' hem
                       rendert zonder één regel nieuwe opmaak.
     voorSeo()         alleen velden die `publiek: true` zijn. Een openbare
                       pagina is geen klantdocument; de EP-Online-positie en de
                       capaciteitskaart laten zien dat dat verschil echt is.
     voorAuthority()   hetzelfde als SEO, plus de creditregels en plus de LIJST
                       VAN WAT NIET IS GEMETEN. Een Authority-product dat zijn
                       gaten niet noemt, is een brochure.

   ───────────────────────────── DE LENINGEN ─────────────────────────────────
   `sleutelVoor()` en `RECHTEN`  uit licentiepoort.mjs en bronnen.mjs. De
                                 rechten worden hier NIET opnieuw opgeschreven;
                                 een bronnaam die L1 niet kan plaatsen, is in
                                 een profiel een BEVINDING en geen stilte.
   `inhoudshash()`               uit actualisatie.mjs. Daardoor kan de
                                 invalidatielaag zien dat een profiel niet is
                                 gewijzigd, en dat is precies de short-circuit
                                 waar die module op is gebouwd.
   `METHODE`                     uit bag-aggregatie.mjs, zodat een profiel
                                 dezelfde telmethodes benoemt als het blad.
   ========================================================================== */
import { STATUS, HERKOMST, RECHTEN } from '../bronnen.mjs';
import { sleutelVoor } from '../licentiepoort.mjs';
import { inhoudshash } from '../actualisatie.mjs';
import { METHODE } from '../adapters/bag-aggregatie.mjs';
import { OBJECTSOORT, NOEMERWOORD, ROUTES, MOMENT, mag as magRoute } from './bronmeting.mjs';
import { maakVeld, vervallen, gevuld, vervallenVelden, VELDEN, M2_PER_KWP } from './velden.mjs';
import { KENMERKEN, gevuldeKenmerken, vervallenKenmerken } from './kenmerken.mjs';
import { beoordeelVerdeling, mogenSamen } from './ontdubbeling.mjs';
import {
  zonladder, sportTheoretisch, sportGeometrisch, sportTeOnderzoeken,
  sportGeinstalleerd, sportFinancieel, LEESBAARHEID,
} from './zonpotentieel.mjs';

/* DE VORM VAN HET BEWAARDE PROFIEL. Verhoog dit getal zodra het profiel een
   VELD krijgt of verliest; `bewaar()` herschrijft dan ook de bestanden waarvan
   de gegevens niet veranderden, zodat er nooit twee vormen naast elkaar op
   schijf liggen.
     1  de eerste vorm
     2  `credits` erbij — de letterlijk voorgeschreven bronvermeldingen, zodat
        het bestand op zichzelf voldoet aan poort L3 */
export const PROFIELVERSIE = 2;

const isGetal = (n) => typeof n === 'number' && Number.isFinite(n);
const vandaag = () => new Date().toISOString().slice(0, 10);

/**
 * Het endpoint van een route, maar alleen wanneer het een echte URL is.
 *
 * Vijf van de vijftien routes in `ROUTES` hebben als endpoint een LOKAAL PAD
 * ('data/bewijs/netbeheerders.json', '.sync/capaciteit/voorraad.json') en één
 * de tekst 'onbekend'. Een lezer buiten deze machine kan daar niets mee, en
 * een bronregel die naar een bestandspad linkt, is erger dan een bronregel
 * zonder link.
 */
export function endpointAlsUrl(route) {
  const e = ROUTES[route]?.endpoint;
  return typeof e === 'string' && /^https?:\/\//.test(e) ? e : null;
}

/* ----------------------------------------------------------- DE RECHTEN */
/**
 * De licentiepositie van een bronnaam, via de tabel die L1 al gebruikt.
 *
 * EEN ONBEKENDE BRONNAAM IS EEN BEVINDING. Zou deze functie bij twijfel
 * `publiek: false` teruggeven, dan zou een veld stil uit de SEO-projectie
 * verdwijnen en zou niemand zien dat de naam niet te plaatsen is — tot L1 het
 * hele document weigert.
 */
export function rechtenVoor(bronnaam) {
  const sleutel = sleutelVoor(bronnaam);
  if (!sleutel) {
    return {
      ok: false,
      sleutel: null,
      waarom:
        `licentiepoort.mjs kan de bronnaam '${bronnaam}' niet plaatsen (BRONSLEUTEL kent er geen ` +
        'patroon voor). Zolang dat zo is, weigert L1 elk document waarin dit veld staat.',
    };
  }
  if (sleutel.startsWith('_')) {
    /* `_eigen` en `_gebruiker` staan met opzet niet in RECHTEN: daar rust geen
       recht van een derde op. L1 slaat die sleutels over en dat doen wij ook. */
    return { ok: true, sleutel, intern: true, klantrapport: true, publiek: true, eigen: true };
  }
  const r = RECHTEN[sleutel];
  if (!r) {
    return {
      ok: false, sleutel,
      waarom: `BRONSLEUTEL wijst '${bronnaam}' naar '${sleutel}', maar dat staat niet in RECHTEN`,
    };
  }
  return { ok: true, sleutel, ...r };
}

/* ================================================= DE VELDEN VAN EEN PROFIEL */
function veldenUitMetingen(m, { peildatum }) {
  const velden = {};
  const noemerPanden = isGetal(m?.panden_totaal?.waarde) ? m.panden_totaal.waarde : null;

  /* ---- 1 · de noemer zelf ---- */
  if (isGetal(noemerPanden)) {
    velden.panden_totaal = maakVeld('panden_totaal', {
      waarde: noemerPanden,
      /* HET TOTAAL IS ZIJN EIGEN NOEMER. Dat is geen truc: de dekkingsregel
         eist een noemer, en voor de telling waartegen al het andere wordt
         afgezet is dat de telling zelf. Zo valt ook dit getal om zodra de
         regel het weigert — bijvoorbeeld bij nul panden. */
      noemer: { geteld: noemerPanden, van: noemerPanden, soort: OBJECTSOORT.PAND },
      route: m.panden_totaal.route,
      methode: m.panden_totaal.methode,
      herkomst: HERKOMST.VASTGESTELD_FEIT,
      peildatum: m.panden_totaal.peildatum || peildatum,
    });
  } else {
    velden.panden_totaal = vervallen(
      'er is geen pandtelling voor dit gebied. Zonder die telling heeft geen enkel ander getal in ' +
      'dit profiel een noemer, en vervalt het hele profiel mee.'
    );
  }

  if (isGetal(m?.verblijfsobjecten_totaal?.waarde)) {
    const n = m.verblijfsobjecten_totaal.waarde;
    velden.verblijfsobjecten_totaal = maakVeld('verblijfsobjecten_totaal', {
      waarde: n,
      noemer: { geteld: n, van: n, soort: OBJECTSOORT.VERBLIJFSOBJECT },
      route: m.verblijfsobjecten_totaal.route,
      methode: m.verblijfsobjecten_totaal.methode,
      herkomst: HERKOMST.VASTGESTELD_FEIT,
      peildatum: m.verblijfsobjecten_totaal.peildatum || peildatum,
      let_op:
        'een verblijfsobject is geen pand. Gemeten in het proefvierkant van 500 × 500 m in Arnhem: ' +
        '869 panden en 836 verblijfsobjecten, dus er zijn panden zonder verblijfsobject.',
    });
  }

  /* ---- 2 · het grondvlak ---- */
  const g = m?.grondvlak;
  if (isGetal(g?.som_m2) && g.som_m2 > 0) {
    velden.grondvlak_som_m2 = maakVeld('grondvlak_som_m2', {
      waarde: Math.round(g.som_m2),
      noemer: { geteld: g.panden_gemeten, van: noemerPanden, soort: OBJECTSOORT.PAND },
      route: g.route,
      methode: g.methode || 'som van de pandcontouren in RD-meters, gaten afgetrokken',
      peildatum: g.peildatum || peildatum,
      let_op:
        'het grondvlak is meetkundig de ONDERGRENS van het dakvlak: een schuin dak is groter dan ' +
        'zijn projectie. Gemeten op één pand uit de 3DBAG: grondvlak 46,7 m², schuin dakvlak ' +
        '55,87 m².',
    });
  } else {
    velden.grondvlak_som_m2 = vervallen(
      g?.waarom
      || 'er is geen som van de pandcontouren voor dit gebied. Die vraagt de panden zelf, en dat is ' +
         'een route die met het aantal panden meeschaalt.'
    );
  }

  /* ---- 3 · het dakoppervlak, het gat dat deze ronde moest dichten ---- */
  const d = m?.dak;
  if (isGetal(d?.plat_m2) && isGetal(d?.schuin_m2)) {
    const som = Math.round(d.plat_m2 + d.schuin_m2);
    const noemer = { geteld: d.panden_met_dakmeting, van: noemerPanden, soort: OBJECTSOORT.PAND };
    velden.dakoppervlak_som_m2 = maakVeld('dakoppervlak_som_m2', {
      waarde: som, noemer, route: d.route,
      methode: d.methode || 'som van b3_opp_dak_plat en b3_opp_dak_schuin per pand uit de 3DBAG',
      peildatum: d.peildatum || peildatum,
      let_op: 'dit is het hele dakvlak, inclusief noordzijden, dakranden en obstakels',
    });
    velden.dakoppervlak_plat_m2 = maakVeld('dakoppervlak_plat_m2', {
      waarde: Math.round(d.plat_m2), noemer, route: d.route,
      methode: 'som van b3_opp_dak_plat per pand uit de 3DBAG',
      peildatum: d.peildatum || peildatum,
    });
    velden.dakoppervlak_schuin_m2 = maakVeld('dakoppervlak_schuin_m2', {
      waarde: Math.round(d.schuin_m2), noemer, route: d.route,
      methode: 'som van b3_opp_dak_schuin per pand uit de 3DBAG',
      peildatum: d.peildatum || peildatum,
    });
    if (isGetal(d.dakvlakken)) {
      velden.dakvlakken_aantal = maakVeld('dakvlakken_aantal', {
        waarde: d.dakvlakken,
        noemer: { geteld: d.dakvlakken, van: d.dakvlakken, soort: OBJECTSOORT.DAKVLAK },
        route: d.route,
        methode: 'som van b3_n_vlakken per pand uit de 3DBAG',
        peildatum: d.peildatum || peildatum,
        let_op:
          'een dakvlak is geen pand. Het eerste gemeten pand draagt b3_n_vlakken 2, dus een ' +
          'dakvlaktelling mag niet door het aantal panden worden gedeeld.',
      });
    }
  } else {
    const waarom = d?.waarom
      || 'de BAG draagt geen dakoppervlak. Het staat in de 3DBAG, en die levert het per pand: via ' +
         'de API bbox-only en 4.905 B per pand (gemeten), via de bulktegels ongeveer 1.061 B per ' +
         'pand gezipt (gemeten op twee tegels). Voor dit gebied is die route niet gedraaid.';
    velden.dakoppervlak_som_m2 = vervallen(waarom);
    velden.dakoppervlak_plat_m2 = vervallen(waarom);
    velden.dakoppervlak_schuin_m2 = vervallen(waarom);
  }

  /* ---- 4 · de bouwjaarverdeling ---- */
  const b = m?.bouwjaar;
  const klassen = Array.isArray(b?.klassen) ? b.klassen.filter((k) => k && isGetal(k.panden)) : [];
  if (klassen.length && isGetal(noemerPanden)) {
    const posten = [
      ...klassen.map((k) => ({ label: k.label, aantal: k.panden })),
      ...(isGetal(b.na_peiljaar) ? [{ label: `bouwjaar na ${b.peiljaar ?? 'het peiljaar'}`, aantal: b.na_peiljaar }] : []),
      ...(isGetal(b.onbekend) ? [{ label: 'bouwjaar niet in de bron', aantal: b.onbekend }] : []),
    ];
    const oordeel = beoordeelVerdeling(posten, noemerPanden, { mag_overlappen: false });
    if (!oordeel.ok) {
      velden.bouwjaar_klassen = vervallen(`de bouwjaarverdeling is niet bruikbaar: ${oordeel.waarom}`);
    } else {
      const gedateerd = klassen.reduce((s, k) => s + k.panden, 0) + (isGetal(b.na_peiljaar) ? b.na_peiljaar : 0);
      velden.bouwjaar_klassen = maakVeld('bouwjaar_klassen', {
        waarde: gedateerd,
        noemer: { geteld: gedateerd, van: noemerPanden, soort: OBJECTSOORT.PAND },
        route: b.route,
        methode: b.methode || 'telling per bouwjaarklasse',
        peildatum: b.peildatum || peildatum,
      });
      if (velden.bouwjaar_klassen.vervallen === false) {
        velden.bouwjaar_klassen = Object.freeze({
          ...velden.bouwjaar_klassen,
          posten: Object.freeze(posten.map((p) => Object.freeze({ ...p }))),
          sluit: oordeel.soort === 'SLUIT',
        });
      }
    }
  } else {
    velden.bouwjaar_klassen = vervallen(
      b?.waarom || 'er is geen bouwjaarverdeling voor dit gebied'
    );
  }

  /* ---- 5 · de gebruiksfunctie, de verdeling die MAG overlappen ---- */
  const u = m?.gebruiksdoel;
  const uPosten = Array.isArray(u?.posten) ? u.posten.filter((p) => p && p.label && isGetal(p.panden)) : [];
  if (uPosten.length && isGetal(noemerPanden)) {
    const posten = uPosten.map((p) => ({ label: p.label, aantal: p.panden }));
    const oordeel = beoordeelVerdeling(posten, noemerPanden, { mag_overlappen: true });
    if (!oordeel.ok) {
      velden.gebruiksdoel_posten = vervallen(`de gebruiksfunctieverdeling is niet bruikbaar: ${oordeel.waarom}`);
    } else {
      const som = posten.reduce((s, p) => s + p.aantal, 0);
      /* DE WAARDE IS HIER HET AANTAL PANDEN DAT EEN FUNCTIE DRAAGT en niet de
         som van de posten: die som kan hoger zijn dan het aantal panden, en de
         dekkingsregel weigert een deel dat groter is dan het geheel — terecht.
         Dat de posten samen hoger uitkomen, staat als `let_op` bij het veld. */
      const metFunctie = isGetal(u.panden_met_functie) ? u.panden_met_functie : Math.min(som, noemerPanden);
      velden.gebruiksdoel_posten = maakVeld('gebruiksdoel_posten', {
        waarde: metFunctie,
        noemer: { geteld: metFunctie, van: noemerPanden, soort: OBJECTSOORT.PAND },
        route: u.route,
        methode: u.methode || 'telling per gebruiksfunctie uit de opgehaalde panden',
        peildatum: u.peildatum || peildatum,
        let_op:
          oordeel.soort === 'OVERLAPT'
            ? `${oordeel.let_op} Gemeten op het proefvierkant in Arnhem: 437 van 869 panden dragen ` +
              "'woonfunctie', 397 dragen een LEGE tekst en de rest draagt twee tot vier functies in " +
              'één veld.'
            : null,
      });
      if (velden.gebruiksdoel_posten.vervallen === false) {
        velden.gebruiksdoel_posten = Object.freeze({
          ...velden.gebruiksdoel_posten,
          posten: Object.freeze(posten.map((p) => Object.freeze({ ...p }))),
          som_posten: som,
          sluit: oordeel.soort === 'SLUIT',
        });
      }
    }
  } else {
    velden.gebruiksdoel_posten = vervallen(
      u?.waarom
      || 'de gebruiksfunctie is voor dit gebied niet geteld. Het veld `gebruiksdoel` bestaat in ' +
         '`bag:pand`, maar op de telroute worden de panden niet opgehaald.'
    );
  }

  /* ---- 6 · het zonvermogen dat er al staat ---- */
  const z = m?.zon;
  if (isGetal(z?.totaal_kwp) && isGetal(z?.installaties)) {
    /* `veld_al_afgetrokken` IS EEN DERDE STAND EN GEEN GEMAK.
                                                                     ·
       Deze tak kende twee gevallen: mét `veld_kwp` (dan wordt het veldvermogen
       hier afgetrokken) en zonder (dan zit het er nog in, en dat staat als
       let_op bij het veld). Een SOM over gemeenteprofielen is een derde geval:
       daar is het veldvermogen AL per gemeente afgetrokken, en het afgetrokken
       bedrag is in de som niet meer te noemen. Zonder deze stand zou een
       samengesteld profiel moeten kiezen tussen twee onwaarheden —
       `veld_kwp: 0` (er stond wél vermogen op velden) of geen veld_kwp (dan
       belooft het let_op dat het er nog in zit terwijl het eruit is). */
    const alAfgetrokken = z.veld_al_afgetrokken === true;
    const opDak = alAfgetrokken
      ? z.totaal_kwp
      : (isGetal(z.veld_kwp) ? z.totaal_kwp - z.veld_kwp : null);
    velden.zon_geinstalleerd_kwp = maakVeld('zon_geinstalleerd_kwp', {
      waarde: Math.round(opDak === null ? z.totaal_kwp : opDak),
      noemer: { geteld: z.installaties, van: z.installaties, soort: OBJECTSOORT.INSTALLATIE },
      route: 'cbs_zonnestroom',
      methode: z.methode
        || (opDak === null
          ? `post E007161 van CBS 85005NED${z.periode ? `, periode ${z.periode}` : ''}`
          : `post E007161 minus A050178 (groot op veld) van CBS 85005NED${z.periode ? `, periode ${z.periode}` : ''}`),
      herkomst: HERKOMST.VASTGESTELD_FEIT,
      peildatum: z.peildatum || peildatum,
      /* DE AANROEPER MAG DIT VOORBEHOUD OVERSCHRIJVEN, en dat is nodig voor
         een SOM: daar is het veldvermogen in sommige delen afgetrokken en in
         andere niet, en alleen de aanroeper weet in hoeveel. Zonder deze
         opening zou een samengesteld profiel moeten kiezen tussen "het zit er
         nog in" en "het is eruit", en beide zijn dan onwaar. */
      let_op: z.let_op
        || (opDak === null
          ? 'LET OP: hier zit vermogen op VELDEN in. Gemeten voor Arnhem 2025: 12.898 van de ' +
            '122.408 kWp stond op een veld en niet op een dak.'
          : (alAfgetrokken
            ? 'het vermogen op VELDEN is per deelgebied al afgetrokken; dit is het vermogen op ' +
              'daken. Het afgetrokken bedrag is in deze som niet meer per deelgebied te noemen.'
            : null)),
    });
    velden.zon_installaties = maakVeld('zon_installaties', {
      waarde: z.installaties,
      noemer: { geteld: z.installaties, van: z.installaties, soort: OBJECTSOORT.INSTALLATIE },
      route: 'cbs_zonnestroom',
      methode: z.methode_installaties
        || `post E007161 van CBS 85005NED${z.periode ? `, periode ${z.periode}` : ''}`,
      herkomst: HERKOMST.VASTGESTELD_FEIT,
      peildatum: z.peildatum || peildatum,
    });
  } else {
    const waarom = z?.waarom
      || 'CBS 85005NED kent voor dit gebied geen regio. De tabel heeft gemeten 452 regio\'s: land, ' +
         'landsdelen, provincies, 361 gemeentecodes en energie-/toeristengebieden — en geen wijk, ' +
         'buurt, woonplaats, postcodegebied of bedrijventerrein.';
    velden.zon_geinstalleerd_kwp = vervallen(waarom);
    velden.zon_installaties = vervallen(waarom);
  }

  /* ---- 7 · bedrijventerreinen, met de terreinen als noemer ---- */
  const t = m?.terreinen;
  if (isGetal(t?.aantal) && t.aantal > 0) {
    const noemer = { geteld: t.aantal, van: t.aantal, soort: OBJECTSOORT.TERREIN };
    velden.terreinen_aantal = maakVeld('terreinen_aantal', {
      waarde: t.aantal, noemer, route: 'ibis_register',
      methode: 'telling in data/bewijs/bedrijventerreinen.json, scope BEDRIJVENTERREIN',
      herkomst: HERKOMST.VASTGESTELD_FEIT,
      peildatum: t.peildatum || peildatum,
      let_op: t.peiljaren ? `peiljaren in dit register: ${JSON.stringify(t.peiljaren)}` : null,
    });
    for (const [sleutel, waarde] of [
      ['terrein_ha_bruto', t.ha_bruto], ['terrein_ha_netto', t.ha_netto], ['terrein_ha_uitgeefbaar', t.ha_uitgeefbaar],
    ]) {
      velden[sleutel] = isGetal(waarde)
        ? maakVeld(sleutel, {
          waarde: Math.round(waarde * 10) / 10, noemer, route: 'ibis_register',
          methode: `som van ${sleutel.replace('terrein_', '')} over de terreinen in dit gebied`,
          herkomst: HERKOMST.VASTGESTELD_FEIT, peildatum: t.peildatum || peildatum,
        })
        : vervallen(`${VELDEN[sleutel].titel}: niet in het register voor dit gebied`);
    }
  }

  return velden;
}

/* ============================================================ HET PROFIEL */
/**
 * Bouwt een gebiedsprofiel uit metingen die al zijn gedaan.
 *
 * @param {object} opties
 * @param {object} opties.gebied     entiteit uit ../gebieden/entiteiten.mjs
 * @param {object} opties.metingen   de ruwe metingen, zie `veldenUitMetingen`
 * @param {string} [opties.peildatum]
 * @param {object} [opties.zon]      extra sporten voor de zonladder
 */
export function maakGebiedsprofiel({ gebied, metingen = {}, peildatum = null, zon = {} } = {}) {
  if (!gebied || !gebied.soort || !gebied.identificatie) {
    return {
      ok: false,
      waarom:
        'een profiel hangt aan een gebiedsentiteit met een stabiele identificatie. Geef de uitkomst ' +
        'van maakGebied() of uitCbsKenmerken() uit ../gebieden/entiteiten.mjs mee, geen naam.',
    };
  }
  const peil = peildatum || vandaag();
  const velden = veldenUitMetingen(metingen, { peildatum: peil });

  /* ---- de zonladder, uit dezelfde metingen ---- */
  const noemerPanden = velden.panden_totaal?.vervallen === false ? velden.panden_totaal.waarde : null;
  const d = metingen?.dak;
  const ladder = zonladder({
    theoretisch: isGetal(d?.plat_m2) && isGetal(d?.schuin_m2)
      ? sportTheoretisch({
        plat_m2: d.plat_m2, schuin_m2: d.schuin_m2,
        panden_met_dakmeting: d.panden_met_dakmeting, panden_totaal: noemerPanden,
        route: d.route || 'drie_d_bag_tegels',
      })
      : undefined,
    geometrisch: zon.geometrisch || sportGeometrisch(zon.geometrisch_invoer || {}),
    te_onderzoeken: zon.te_onderzoeken || sportTeOnderzoeken(
      isGetal(zon.drempel_m2) && isGetal(zon.panden_boven_drempel)
        ? { panden: zon.panden_boven_drempel, panden_met_dakmeting: d?.panden_met_dakmeting, drempel_m2: zon.drempel_m2, route: d?.route || 'drie_d_bag_tegels' }
        : {}
    ),
    geinstalleerd: sportGeinstalleerd({
      totaal_kwp: metingen?.zon?.totaal_kwp ?? null,
      veld_kwp: metingen?.zon?.veld_kwp ?? null,
      installaties: metingen?.zon?.installaties ?? null,
      periode: metingen?.zon?.periode ?? null,
    }),
    financieel: zon.financieel || sportFinancieel(zon.financieel_invoer || {}),
  });

  /* ---- de licentiepositie per gevuld veld ---- */
  const bevindingen = [];
  const bronnen = new Set();
  /* DE VERPLICHTE CREDITREGELS REIZEN MET HET BESTAND MEE.
                                                                     ·
     GEMETEN WAAROM. Het profiel droeg alleen BRONNAMEN — 'PDOK BAG WFS
     (bag:pand)', 'CBS (tabel 85005NED)' — en niet de letterlijk voorgeschreven
     creditregels 'Basisregistratie Adressen en Gebouwen (BAG), Kadaster' en
     'CBS, CC BY 4.0'. Een bronnaam is geen bronvermelding.
                                                                     ·
     DE PROJECTIES HADDEN HEM AL: `voorSeo()` en `voorAuthority()` hangen de
     creditregel uit RECHTEN aan elk toegestaan veld. Het BEWAARDE BESTAND had
     hem niet, en dat is het bestand dat los van elke projectie wordt gelezen —
     door de rapportketen, door een meetharnas, en als bijlage in het
     opleverpakket. Een gegeven dat van zijn bronvermelding te scheiden is,
     raakt haar vroeg of laat kwijt.
                                                                     ·
     WAT DIT NIET IS. Geen publicatiebesluit en geen vervanging van de
     licentiepoort. Gemeten staat `data/**` in de excludelijst van
     `railpack.json`, dus deze bestanden worden niet geserveerd; of een gegeven
     ergens MAG, beslist de poort op grond van RECHTEN en niet dit veld. Beide
     bronnen hier staan op `publiek: true`. */
  const credits = new Set();
  for (const [sleutel, v] of gevuld(velden)) {
    const r = rechtenVoor(v.bron);
    bronnen.add(v.bron);
    if (r.ok && r.credit) credits.add(r.credit);
    if (!r.ok) {
      bevindingen.push({ veld: sleutel, bron: v.bron, waarom: r.waarom });
      continue;
    }
    if (!r.klantrapport) {
      bevindingen.push({
        veld: sleutel, bron: v.bron,
        waarom: `RECHTEN.${r.sleutel} staat op klantrapport: false — dit veld mag niet in een klantdocument`,
      });
    }
  }

  const gevuldeVelden = gevuld(velden);
  const vervallenLijst = vervallenVelden(velden);

  const profiel = {
    profielversie: PROFIELVERSIE,
    gebied: {
      soort: gebied.soort,
      identificatie: gebied.identificatie,
      identificatie_jaargang: gebied.identificatie_jaargang || null,
      naam: gebied.naam,
      jaargang: gebied.jaargang ?? null,
      sleutel: gebied.sleutel,
      ouder: gebied.ouder ? { soort: gebied.ouder.soort, identificatie: gebied.ouder.identificatie, naam: gebied.ouder.naam } : null,
    },
    peildatum: peil,
    velden,
    zon: ladder,
    dekking: {
      velden_gevuld: gevuldeVelden.length,
      velden_vervallen: vervallenLijst.length,
      vervallen: vervallenLijst,
      /* DE NOEMER VAN HET PROFIEL ZELF. Zonder pandtelling is er geen profiel,
         en dan staat dat hier als één regel in plaats van veertien keer als
         losse reden bij elk veld. */
      noemer_panden: noemerPanden,
      zonder_noemer: noemerPanden === null,
    },
    routes: [...new Set(gevuldeVelden.map(([, v]) => v.route))],
    bronnen: [...bronnen],
    credits: [...credits],
    licentiebevindingen: bevindingen,
    voorbehoud:
      'Elk getal in dit profiel is in dít gebied geteld en draagt erbij over hoeveel objecten het ' +
      'gaat. Waar wij niet konden tellen, staat de reden — geen kencijfer uit een ander gebied en ' +
      'geen steekproef die naar dit gebied is opgerekt. Een gebiedstelling is nooit een uitspraak ' +
      'over een afzonderlijk pand.',
  };
  profiel.dataversie = inhoudshash({ gebied: profiel.gebied, velden, zon: ladder.sporten });
  return { ok: true, profiel };
}

/* ============================================================================
   DE VORMMIGRATIE — EEN BESTAND BIJWERKEN ZONDER TE HERMETEN
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAAT, GEMETEN. Toen `credits` erbij kwam, werden alle 185
   bewaarde profielen verouderd op reden VORM, en `--verouderd --vernieuwen`
   begon ze opnieuw te BOUWEN: Groningen deed er 115.976 ms over en strandde
   daarna op een mislukte bouwjaartelling. Dat is de verkeerde handeling. De
   gegevens waren niet veranderd — alleen de vorm — en dus hoeft er geen enkel
   verzoek naar een bron.

   DE REGEL: een migratie mag ALLEEN afleiden wat al in het bestand staat. Kan
   een nieuw veld niet uit het bestand worden afgeleid, dan weigert zij en is
   een echte herbouw nodig. Een migratie die iets verzint, maakt van een
   gemeten bestand een geschat bestand zonder dat iemand dat ziet.

   WAT ER PER STAP BIJKWAM:
     1 → 2   `credits`, afgeleid uit `bronnen` via RECHTEN. Pure functie, geen
             netwerk, geen aanname.
   ========================================================================== */

/** Kan dit bewaarde profiel naar de huidige vorm, zonder te hermeten? */
export function migreerVorm(bestand) {
  if (!bestand || typeof bestand !== 'object') {
    return { ok: false, waarom: 'geen profiel meegegeven' };
  }
  const van = Number(bestand.profielversie);
  if (!Number.isFinite(van)) {
    return { ok: false, waarom: 'het bestand draagt geen leesbare profielversie' };
  }
  if (van === PROFIELVERSIE) return { ok: true, ongewijzigd: true, profiel: bestand };
  if (van > PROFIELVERSIE) {
    return {
      ok: false,
      waarom: `het bestand is vorm ${van} en deze code kent vorm ${PROFIELVERSIE}; `
        + 'een nieuwere vorm terugdraaien zou velden weggooien',
    };
  }

  let p = bestand;
  const stappen = [];

  if (Number(p.profielversie) === 1) {
    /* 1 → 2: de creditregels, afgeleid uit de bronnen die er al staan. */
    if (!Array.isArray(p.bronnen)) {
      return { ok: false, waarom: 'vorm 1 → 2 heeft het veld `bronnen` nodig en dat ontbreekt' };
    }
    const credits = new Set();
    for (const bron of p.bronnen) {
      const r = rechtenVoor(bron);
      if (r.ok && r.credit) credits.add(r.credit);
    }
    p = { ...p, profielversie: 2, credits: [...credits] };
    stappen.push(`1 → 2: ${credits.size} creditregel(s) afgeleid uit ${p.bronnen.length} bron(nen)`);
  }

  if (Number(p.profielversie) !== PROFIELVERSIE) {
    return {
      ok: false,
      waarom: `na de bekende stappen is het bestand vorm ${p.profielversie} en niet ${PROFIELVERSIE}; `
        + 'er is een migratiestap die nog niet bestaat',
    };
  }
  return { ok: true, ongewijzigd: false, profiel: p, van, naar: PROFIELVERSIE, stappen };
}

/* ============================================================================
   DE §16-KENMERKEN OP EEN GELEZEN PROFIEL
   ----------------------------------------------------------------------------
   §16 vraagt veertien gegevensgroepen. Negen zijn een TELLING en staan in
   `velden`; vijf zijn dat niet — netbeheerder, netcongestie, netuitbreidingen,
   bedrijfssectoren en lokale initiatieven — en twee die §16 noemt zijn vandaag
   niet te vullen. Die acht komen uit `kenmerken.mjs`.

   ZIJ WORDEN BIJ HET LEZEN AANGEHANGEN EN NIET IN HET BESTAND BEWAARD. De
   gemeten reden staat in de kop van kenmerken.mjs: alle vijf de bronnen zijn
   lokaal (nul verzoeken), hun klokken lopen van één dag tot twee keer per jaar
   uiteen, en een bewaard kenmerk zou `PROFIELVERSIE` verhogen en daarmee alle
   342 bestanden op reden VORM verouderen zonder dat er één gegeven bij komt.

   WAT DAT KOST, eerlijk: wie een profielbestand LOS leest, ziet de kenmerken
   niet. `scope16.mjs` meet daarom op de afleiding en zegt dat erbij.
   ========================================================================== */
/**
 * Hangt de §16-kenmerken aan een profiel, met hun bronnen en creditregels.
 *
 * DE BRONNEN EN CREDITS MOETEN MEE, en dat is geen nettigheid: `render.mjs`
 * vult de tabel "Gebruikte bronnen" uit de bronnenlijst, en poort L3 toetst of
 * elke verplichte creditregel in het document staat. Een kenmerk waarvan de
 * bron niet in `bronnen` belandt, is een gerenderde waarde zonder bron — en
 * dat is precies wat L4 tegenhoudt.
 *
 * EEN ONPLAATSBARE BRONNAAM IS OOK HIER EEN BEVINDING en geen stilte, net als
 * bij de velden hierboven.
 */
export function metKenmerken(profiel, kenmerken) {
  if (!profiel || typeof profiel !== 'object') {
    return { ok: false, waarom: 'geen profiel meegegeven' };
  }
  if (!kenmerken || typeof kenmerken !== 'object') {
    return { ok: false, waarom: 'geen kenmerken meegegeven' };
  }
  const onbekend = Object.keys(kenmerken).filter((k) => !KENMERKEN[k]);
  if (onbekend.length) {
    return {
      ok: false,
      waarom: `deze sleutels staan niet in het kenmerkenboek: ${onbekend.join(', ')}`,
    };
  }

  const bronnen = new Set(profiel.bronnen || []);
  const credits = new Set(profiel.credits || []);
  const bevindingen = [...(profiel.licentiebevindingen || [])];
  for (const [sleutel, k] of gevuldeKenmerken(kenmerken)) {
    bronnen.add(k.bron);
    const r = rechtenVoor(k.bron);
    if (r.ok && r.credit) credits.add(r.credit);
    if (!r.ok) {
      bevindingen.push({ veld: sleutel, bron: k.bron, waarom: r.waarom });
      continue;
    }
    if (!r.klantrapport) {
      bevindingen.push({
        veld: sleutel, bron: k.bron,
        waarom: `RECHTEN.${r.sleutel} staat op klantrapport: false — dit kenmerk mag niet in een klantdocument`,
      });
    }
  }

  const gevuldeLijst = gevuldeKenmerken(kenmerken);
  const vervallenLijst = vervallenKenmerken(kenmerken);
  return {
    ok: true,
    profiel: {
      ...profiel,
      kenmerken,
      bronnen: [...bronnen],
      credits: [...credits],
      licentiebevindingen: bevindingen,
      kenmerkdekking: {
        gevuld: gevuldeLijst.length,
        vervallen: vervallenLijst.length,
        vervallen_lijst: vervallenLijst,
        /* DE §16-VELDNUMMERS DIE WERKELIJK IETS DRAGEN. Dit getal is wat
           `scope16.mjs` telt; het staat hier zodat een lezer van één profiel
           hetzelfde ziet als de poort over alle 342. */
        velden16_gevuld: gevuldeLijst.map(([, k]) => k.veld16).sort((a, b) => a - b),
      },
    },
  };
}

/* ====================================================== DE DRIE PROJECTIES */
/**
 * De WAARDE-vorm van `bag-aggregatie.mjs`, zodat het bestaande gebiedsblad dit
 * profiel rendert zonder nieuwe opmaak.
 *
 * ÉÉN DING KAN HET BLAD VANDAAG NIET, en dat staat hieronder bij de naad:
 * `oppervlakBlok()` in module-gebied.mjs zet het dakoppervlak ONVOORWAARDELIJK
 * op een streep. Een profiel met een gemeten dakoppervlak wordt daar dus nog
 * niet getoond. Die regel staat in een gedeeld bestand en is door deze
 * werkstroom niet gewijzigd.
 */
export function voorRapportage(profiel) {
  if (!profiel?.velden) return { status: STATUS.ONBEKEND, waarde: null, waarom: 'geen profiel meegegeven' };
  const v = profiel.velden;
  const panden = v.panden_totaal?.vervallen === false ? v.panden_totaal.waarde : null;
  if (panden === null) {
    return {
      status: STATUS.ONBEKEND, waarde: null,
      waarom: `dit profiel draagt geen pandtelling: ${v.panden_totaal?.waarom || 'onbekend'}`,
      bron: 'PDOK BAG WFS (bag:pand)',
    };
  }
  const uitDeDekking = (veld) => (veld?.vervallen === false ? veld : null);
  const grond = uitDeDekking(v.grondvlak_som_m2);
  const dak = uitDeDekking(v.dakoppervlak_som_m2);
  const bouwjaar = uitDeDekking(v.bouwjaar_klassen);

  return {
    status: STATUS.GEMETEN,
    opgehaald: profiel.peildatum,
    bron: 'PDOK BAG WFS (bag:pand)',
    herkomst: HERKOMST.BEREKEND,
    mag: RECHTEN.pdok_bag_wfs,
    waarde: {
      gebied: {
        soort: profiel.gebied.soort,
        naam: profiel.gebied.naam,
        code: profiel.gebied.identificatie,
        /* Een profiel is op de echte grens gebouwd of het bestaat niet; de
           bbox-route is een rapportagenoodgreep en komt hier niet voor. */
        methode: METHODE.POLYGOON,
        uit_profiel: true,
        dataversie: profiel.dataversie,
      },
      laag: 'bag:pand',
      peildatum: profiel.peildatum,
      peiljaar: profiel.zon ? Number(String(profiel.peildatum).slice(0, 4)) : null,
      panden_totaal: panden,
      bouwjaar: bouwjaar
        ? {
          methode: bouwjaar.route === 'bag_wfs_panden' ? METHODE.UIT_FEATURES : METHODE.HITS_PER_KLASSE,
          klassen_bron: 'eigen indeling van Vibe Energy, zie BOUWJAARKLASSEN',
          klassen: (bouwjaar.posten || [])
            .filter((p) => !/^bouwjaar (na|niet)/.test(p.label))
            .map((p) => ({ sleutel: p.label, label: p.label, van: null, tot: null, panden: p.aantal })),
          na_peiljaar: (bouwjaar.posten || []).find((p) => /^bouwjaar na/.test(p.label))?.aantal ?? 0,
          onbekend: (bouwjaar.posten || []).find((p) => /^bouwjaar niet/.test(p.label))?.aantal ?? 0,
        }
        : { methode: null, klassen: [], na_peiljaar: 0, onbekend: panden },
      grondvlak: grond
        ? {
          som_m2: grond.waarde,
          panden_gemeten: grond.noemer.geteld,
          panden_zonder_geometrie: panden - grond.noemer.geteld,
          volledig: grond.volledig,
          methode: grond.methode,
        }
        : { som_m2: null, panden_gemeten: 0, volledig: false, waarom: v.grondvlak_som_m2?.waarom || 'niet gemeten' },
      dakoppervlak: dak
        ? { som_m2: dak.waarde, panden_gemeten: dak.noemer.geteld, methode: dak.methode, dekking: dak.dekking }
        : { som_m2: null, waarom: v.dakoppervlak_som_m2?.waarom || 'niet gemeten' },
      gebruiksdoel: v.gebruiksdoel_posten?.vervallen === false
        ? {
          methode: METHODE.UIT_FEATURES,
          posten: (v.gebruiksdoel_posten.posten || []).map((p) => ({ label: p.label, panden: p.aantal })),
          onbekend: panden - v.gebruiksdoel_posten.waarde,
        }
        : { posten: [], waarom: v.gebruiksdoel_posten?.waarom || 'niet geteld' },
      zon: profiel.zon,
      /* ======================================================================
         DE §16-KENMERKEN HOREN HIER, EN DAT WAS EEN GAT
         ----------------------------------------------------------------------
         DATA-04 vroeg veertien §16-velden in een commercieel bruikbaar
         gebiedsenergieprofiel, en het bewijsveld noemde als openstaand punt:
         "congestie staat in de profielen nog niet".

         GEMETEN OP 5 DECEMBER 2026 WAS DAT PRECIES HIER WAAR. `metKenmerken()`
         hangt acht §16-kenmerken aan een profiel — netbeheerder,
         bedrijfssectoren, NETCONGESTIE, netuitbreidingen, initiatieven,
         collectieve oplossingen en twee die geen bron hebben. `voorSeo()` en
         `voorAuthority()` lazen die kenmerken. `voorRapportage()` NIET: die
         functie bouwde `waarde` uit `profiel.velden` en raakte
         `profiel.kenmerken` niet aan. Een verrijkt profiel verloor dus al zijn
         §16-kenmerken op weg naar de KLANTRAPPORTAGE — de enige projectie
         waar de congestiestand mag staan (`RECHTEN.capaciteitskaart` heeft
         `klantrapport: true` en `publiek: false`).

         DE TWEE POORTEN VAN `voorSeo()` ZIJN HIER NIET DEZELFDE. Daar is de
         vraag "mag dit openbaar"; hier is zij "mag dit in een klantdocument".
         Dat is `r.klantrapport` en niet `r.publiek`, en het verschil is
         precies deze bron: de capaciteitskaart mag in een klantrapport en
         nooit op een openbare pagina. Een kenmerk dat `klantrapport: false`
         draagt — EP-Online — komt hier dus NIET in, met de weigering erbij.

         ZONDER KENMERKEN IS DIT EEN LEGE LIJST EN GEEN ONTBREKEND VELD. Een
         profiel dat niet is verrijkt, draagt `kenmerken: []` met
         `kenmerken_gelezen: false` — en dat is iets anders dan een gebied
         zonder kenmerken. Drietallig: true / false / nooit stil nul.
         ====================================================================== */
      ...kenmerkenVoorRapportage(profiel),
    },
    voorbehoud: profiel.voorbehoud,
  };
}

/**
 * De §16-kenmerken die in een KLANTRAPPORT mogen, met hun weigeringen.
 *
 * De poort is `RECHTEN.<bron>.klantrapport` en niet `publiek`. Een kenmerk dat
 * de licentiepoort niet kan plaatsen, wordt geweigerd MET die reden — stilte
 * zou het veld laten verdwijnen zonder dat iemand ziet waarom.
 */
function kenmerkenVoorRapportage(profiel) {
  if (!profiel?.kenmerken || typeof profiel.kenmerken !== 'object') {
    return {
      kenmerken: [],
      kenmerken_gelezen: false,
      kenmerken_geweerd: [],
      kenmerken_niet_gemeten: [],
      kenmerken_waarom_leeg:
        'dit profiel is niet verrijkt met de §16-kenmerken. Lees het met `leesVerrijkt()` uit '
        + 'kenmerkregisters.mjs, of hang ze er met `metKenmerken()` aan. Dit is GEEN gebied zonder '
        + 'netbeheerder, zonder sectorverdeling en zonder congestiestand — er is hier niets gelezen.',
    };
  }
  const toegestaan = [];
  const geweerd = [];
  for (const [sleutel, k] of gevuldeKenmerken(profiel.kenmerken)) {
    const r = rechtenVoor(k.bron);
    if (!r.ok) { geweerd.push({ kenmerk: sleutel, bron: k.bron, waarom: r.waarom }); continue; }
    if (!r.klantrapport) {
      geweerd.push({
        kenmerk: sleutel, bron: k.bron,
        waarom: `RECHTEN.${r.sleutel} staat op klantrapport: false`,
      });
      continue;
    }
    toegestaan.push({
      sleutel, titel: k.titel, veld16: k.veld16, waarde: k.waarde,
      bron: k.bron, credit: r.credit || null, peildatum: k.peildatum,
      herkomst: k.herkomst, geldt_voor: k.geldt_voor, geldt_niet_voor: k.geldt_niet_voor,
      let_op: k.let_op || null,
    });
  }
  return {
    kenmerken: toegestaan,
    kenmerken_gelezen: true,
    kenmerken_geweerd: geweerd,
    /* WAT ER NIET IS GEMETEN, MET DE REDEN. Een rapportage die alleen de
       gevulde kenmerken krijgt, kan niet melden dat de congestiestand ontbreekt
       omdat er geen voorraad is — en dan leest een leeg veld als 'geen
       congestie'. Precies wat §17 verbiedt. */
    kenmerken_niet_gemeten: vervallenKenmerken(profiel.kenmerken),
    kenmerken_waarom_leeg: null,
  };
}

/**
 * De SEO-projectie: alleen wat op een openbare pagina mag.
 *
 * Twee poorten en beide moeten open: `publiek: true` in het veldenboek, EN
 * `publiek: true` in RECHTEN voor de bron van dat veld. De tweede is de echte:
 * EP-Online staat op `publiek: false` en de capaciteitskaart op onbevestigd,
 * en zo'n veld hoort nooit op een gegenereerde pagina.
 */
export function voorSeo(profiel) {
  if (!profiel?.velden) return { ok: false, waarom: 'geen profiel meegegeven' };
  const toegestaan = [];
  const geweerd = [];
  for (const [sleutel, v] of gevuld(profiel.velden)) {
    const r = rechtenVoor(v.bron);
    if (!v.publiek) { geweerd.push({ veld: sleutel, waarom: 'dit veld is in het veldenboek niet als publiek gemerkt' }); continue; }
    if (!r.ok) { geweerd.push({ veld: sleutel, waarom: r.waarom }); continue; }
    if (!r.publiek) {
      geweerd.push({ veld: sleutel, waarom: `RECHTEN.${r.sleutel} staat op publiek: false` });
      continue;
    }
    toegestaan.push({
      sleutel, titel: v.titel, waarde: v.waarde, eenheid: v.eenheid,
      dekking: v.dekking, bron: v.bron, credit: r.credit || null, peildatum: v.peildatum,
      /* DE METHODE GAAT MEE, EN DAT IS GEEN NETTIGHEID.
                                                                     ·
         GEMETEN GEVOLG VAN HAAR AFWEZIGHEID. `zonAlinea()` in
         scripts/seo/lib/gebiedsprofiel.mjs leest de methode om te bepalen of
         het vermogen op VELDEN uit het getal is afgetrokken: 102 van de 342
         profielen dragen "post E007161 minus A050178" en 240 niet. Zonder dit
         veld was `methode` daar `undefined`, en schreef ELKE pagina de
         240-variant op — ook de 102 waar het veldvermogen wél was
         afgetrokken. Een toets vond dat op de provincie Groningen.
                                                                     ·
         EN §25 VRAAGT HAAR OOK. "Transparante methodologie" op een openbare
         pagina kan niet bestaan zonder de bewerking per getal. De methode
         beschrijft HOE een getal is bepaald en voegt geen gegeven toe; zij
         staat achter dezelfde twee rechtenpoorten als het getal zelf. */
      methode: v.methode,
      /* ====================================================================
         DE BRON-URL KOMT UIT DE GEMETEN ROUTE EN WORDT NIET VERZONNEN
         --------------------------------------------------------------------
         Een profiel draagt een bronNAAM ('PDOK BAG WFS (bag:pand)') en geen
         URL. `RECHTEN` draagt er ook geen voor deze bronnen — gemeten: alleen
         `capaciteitskaart` heeft een `bron_url`. Maar `ROUTES` in
         bronmeting.mjs draagt per route het ENDPOINT dat werkelijk is
         gemeten, en dat is de URL waar het getal vandaan komt.

         GEMETEN GEVOLG VAN HET ONTBREKEN. `besluit.mjs` poort P2_EIGEN_INHOUD
         eist dat ten minste één bron zowel een url als een ophaaldatum
         draagt: "een feit zonder naspeurbare bron is op een Vibe-pagina geen
         feit". Alle twaalf provinciekandidaten vielen daarop om, terwijl de
         URL in de routetabel stond.

         EEN LOKAAL PAD IS GEEN URL. Vijf van de vijftien routes hebben als
         endpoint een bestandspad ('data/bewijs/netbeheerders.json',
         '.sync/capaciteit/voorraad.json') en één 'onbekend'. Die leveren
         `null` en geen link naar een bestand dat buiten deze machine niet
         bestaat. */
      bron_url: endpointAlsUrl(v.route),
      /* ====================================================================
         DE POSTEN VAN EEN VERDELING REIZEN MEE, EN DAT WAS EEN GAT
         --------------------------------------------------------------------
         Deze lus gaf `waarde` door en liet `posten` vallen. Voor een telling
         is dat hetzelfde, maar `bouwjaar_klassen` en `gebruiksdoel_posten`
         ZIJN een verdeling: hun `waarde` is alleen het gedateerde totaal, en
         de zes klassen eronder zijn het gegeven.

         GEMETEN GEVOLG. §23 vraagt "unieke lokale gegevens per pagina", en de
         rijkste unieke gegevens die een gebiedsprofiel draagt, zijn juist die
         klassen: Arnhem heeft 20.152 panden van vóór 1945 en 13.098 van 2015
         of later, en die verhouding is per gemeente anders. Met alleen
         `waarde` kon een openbare pagina er niets anders mee doen dan "93.196
         panden met een bouwjaar" — een getal dat op 342 pagina's dezelfde zin
         oplevert.

         DE RECHTEN ZIJN DEZELFDE. Een post is geen nieuw gegeven maar een
         onderdeel van hetzelfde veld; hij komt uit dezelfde bron, is al door
         dezelfde twee poorten gegaan en draagt dezelfde peildatum.
         `sluit` gaat mee omdat een verdeling die NIET sluit, niet als
         volledige indeling mag worden gepresenteerd.
         ==================================================================== */
      ...(Array.isArray(v.posten)
        ? {
          posten: v.posten.map((p) => ({ label: p.label, aantal: p.aantal })),
          som_posten: v.som_posten ?? null,
          sluit: v.sluit ?? null,
        }
        : {}),
      let_op: v.let_op || null,
    });
  }

  /* DE KENMERKEN LANGS DEZELFDE TWEE POORTEN, en de tweede is de echte.
     `netcongestie` en `netuitbreidingen` staan in het kenmerkenboek al op
     `publiek: false`, maar die vlag is een extra rem — de weigering komt uit
     `RECHTEN.capaciteitskaart.publiek === false`, die op haar beurt rust op
     `PER_GEBRUIKSVORM.SEO_PAGINA === GEWEIGERD`. Dat is de reden dat deze lus
     niet op de vlag alleen vertrouwt: zou iemand de vlag omzetten, dan houdt
     het RECHT het kenmerk nog tegen. */
  const kenmerken = [];
  for (const [sleutel, k] of gevuldeKenmerken(profiel.kenmerken)) {
    const r = rechtenVoor(k.bron);
    if (!k.publiek) {
      geweerd.push({ veld: sleutel, waarom: 'dit kenmerk is in het kenmerkenboek niet als publiek gemerkt' });
      continue;
    }
    if (!r.ok) { geweerd.push({ veld: sleutel, waarom: r.waarom }); continue; }
    if (!r.publiek) {
      geweerd.push({ veld: sleutel, waarom: `RECHTEN.${r.sleutel} staat op publiek: false` });
      continue;
    }
    kenmerken.push({
      sleutel, titel: k.titel, veld16: k.veld16, waarde: k.waarde,
      bron: k.bron, credit: r.credit || null, peildatum: k.peildatum,
      herkomst: k.herkomst, geldt_voor: k.geldt_voor,
    });
  }

  return {
    ok: true,
    gebied: profiel.gebied,
    peildatum: profiel.peildatum,
    dataversie: profiel.dataversie,
    velden: toegestaan,
    kenmerken,
    geweerd,
    credits: [...new Set([
      ...toegestaan.map((x) => x.credit),
      ...kenmerken.map((x) => x.credit),
    ].filter(Boolean))],
  };
}

/**
 * De Authority-projectie: de SEO-velden plus de gaten.
 *
 * Een Authority-product leeft van wat het NIET beweert. Daarom reizen de
 * vervallen velden mee met hun reden, en de ontbrekende sporten van de
 * zonladder ook.
 */
export function voorAuthority(profiel) {
  const seo = voorSeo(profiel);
  if (!seo.ok) return seo;
  const ontbrekendeSporten = (profiel.zon?.sporten || [])
    .filter((s) => s.leesbaarheid === LEESBAARHEID.GEEN)
    .map((s) => ({ sport: s.trap, titel: s.titel, waarom: s.waarom }));
  return {
    ...seo,
    /* DE GATEN VAN BEIDE BOEKEN. Een Authority-product dat alleen de vervallen
       TELLINGEN noemt, verzwijgt dat er ook §16-groepen zijn die helemaal geen
       bron hebben — en dat zijn juist de gaten die een lezer moet kennen. */
    niet_gemeten: [
      ...profiel.dekking.vervallen,
      ...vervallenKenmerken(profiel.kenmerken),
    ],
    zon: {
      sporten: profiel.zon?.sporten || [],
      bovengrens_kwp: profiel.zon?.bovengrens_kwp || null,
      benutting: profiel.zon?.benutting || null,
      ontbrekend: ontbrekendeSporten,
      aanname_paneelvlak: `${M2_PER_KWP} m² paneelvlak per kWp (aanname van Vibe Energy)`,
    },
    voorbehoud: profiel.voorbehoud,
  };
}

/* ================================================= PROFIELEN SAMENVOEGEN */
/**
 * Telt profielen bij elkaar op — of weigert, met de reden.
 *
 * Dit is het netgebiedgeval van §24. De weigering komt uit `mogenSamen()` in
 * `ontdubbeling.mjs`, die op haar beurt `controleerOverlap()` uit de
 * gebiedenlaag gebruikt. Er wordt hier dus geen tweede overlaptoets gebouwd.
 *
 * WAT ER NIET WORDT OPGETELD: een verdeling. Twee bouwjaarverdelingen
 * optellen kan alleen wanneer beide dezelfde klassen dragen EN beide sluiten,
 * en zodra één van de twee een restpost mist, schuift het verschil stil in de
 * som. Daarom levert deze functie alleen de TELLINGEN en de SOMMEN, en zegt
 * zij van de verdelingen dat zij niet zijn samengevoegd.
 */
export function voegProfielenSamen(profielen, { gebied, aandeelVan = null, peildatum = null } = {}) {
  const lijst = (profielen || []).filter((p) => p?.velden);
  if (!lijst.length) return { ok: false, waarom: 'er zijn geen profielen om samen te voegen' };
  if (!gebied?.soort) return { ok: false, waarom: 'geef het samengestelde gebied mee' };

  const leden = lijst.map((p) => ({
    soort: p.gebied.soort,
    identificatie: p.gebied.identificatie,
    naam: p.gebied.naam,
    sleutel: p.gebied.sleutel,
    ouder: p.gebied.ouder || null,
  }));
  const oordeel = mogenSamen(leden, { aandeelVan });
  if (!oordeel.ok) {
    return {
      ok: false,
      waarom: `deze gebieden mogen niet worden opgeteld: ${oordeel.waarom}`,
      overlap: oordeel.overlap,
      gedeeld: oordeel.gedeeld,
    };
  }

  const optelbaar = ['panden_totaal', 'verblijfsobjecten_totaal', 'grondvlak_som_m2',
    'dakoppervlak_som_m2', 'dakoppervlak_plat_m2', 'dakoppervlak_schuin_m2',
    'zon_geinstalleerd_kwp', 'zon_installaties', 'terreinen_aantal',
    'terrein_ha_bruto', 'terrein_ha_netto', 'terrein_ha_uitgeefbaar'];

  const metingen = {};
  const nietSamengevoegd = [];
  for (const sleutel of optelbaar) {
    const delen = lijst.map((p) => p.velden[sleutel]).filter((x) => x?.vervallen === false);
    if (delen.length !== lijst.length) {
      nietSamengevoegd.push({
        veld: sleutel,
        waarom:
          `${delen.length} van de ${lijst.length} profielen dragen dit veld. Een som over een deel ` +
          'van de gebieden is geen som over het samengestelde gebied.',
      });
      continue;
    }
    /* ======================================================================
       DE METHODE VAN EEN SOM IS NIET DE METHODE VAN HET EERSTE DEEL
       ----------------------------------------------------------------------
       Hier stond `delen[0].methode`, en dat was een GEMETEN defect en geen
       slordigheid. Gemeten op 5 december 2026 over de 342 gemeenteprofielen:
       `zon_geinstalleerd_kwp` is op TWEE manieren bepaald —

         102x  post E007161 minus A050178 (groot op veld) van CBS 85005NED
         240x  post E007161 van CBS 85005NED

       — en dat verschil is inhoudelijk: in die 240 zit vermogen op VELDEN er
       nog in. Een som die de methode van het eerste deel opschrijft, belooft
       dus voor 240 van de 342 delen iets anders dan er is gebeurd. Welk deel
       als eerste in de lijst staat, bepaalt dan wat er in het profiel komt te
       staan — en dat is de gevaarlijkste vorm van een fout: de uitkomst hangt
       af van de sorteerorde.

       DAAROM DRAGEN DE SOMMEN HUN METHODEN ALLE, met de telling erbij, en
       `methode_eenduidig` zegt of het er één was. Dat laatste is wat een
       aanroeper nodig heeft om te beslissen of hij een voorbehoud moet
       opschrijven; zie `somNaarMetingen()` in samenstelling.mjs.
       ====================================================================== */
    const perMethode = new Map();
    for (const d of delen) perMethode.set(d.methode, (perMethode.get(d.methode) || 0) + 1);
    const methoden = [...perMethode.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([methode, aantal]) => ({ methode, aantal }));
    const kop = `som over ${lijst.length} ${lijst[0].gebied.soort}profielen`;

    const perRoute = new Set(delen.map((d) => d.route));
    metingen[sleutel] = {
      waarde: delen.reduce((s, x) => s + x.waarde, 0),
      geteld: delen.reduce((s, x) => s + x.noemer.geteld, 0),
      van: delen.reduce((s, x) => s + x.noemer.van, 0),
      route: delen[0].route,
      /* EEN SOM OVER TWEE ROUTES IS OOK EEN FEIT DAT MEE MOET. `route` kan er
         maar één zijn (het veldenboek eist een bekende route), dus staat de
         lijst ernaast in plaats van dat de tweede route verdwijnt. */
      routes: [...perRoute],
      route_eenduidig: perRoute.size === 1,
      methode: methoden.length === 1
        ? `${kop}; per gebied: ${methoden[0].methode}`
        : `${kop}; de delen zijn op ${methoden.length} manieren bepaald: `
          + methoden.map((m) => `${m.methode} (${m.aantal}x)`).join('; '),
      methoden,
      methode_eenduidig: methoden.length === 1,
    };
  }
  nietSamengevoegd.push({
    veld: 'bouwjaar_klassen',
    waarom:
      'verdelingen worden niet opgeteld. Dat kan alleen wanneer alle profielen dezelfde klassen ' +
      'dragen én alle verdelingen sluiten; mist er één een restpost, dan schuift het verschil stil ' +
      'in de som.',
  });

  return {
    ok: true,
    gebied,
    peildatum: peildatum || vandaag(),
    leden: leden.map((l) => l.sleutel),
    velden: metingen,
    niet_samengevoegd: nietSamengevoegd,
    voorbehoud_overlap: oordeel.voorbehoud,
  };
}

/* DOORGEEFLUIK EN GEEN TWEEDE WOONPLAATS. Alleen `OBJECTSOORT` wordt in dit
   bestand werkelijk gebruikt; de andere vier staan hier zodat een aanroeper
   het profiel en zijn routetabel uit één module kan halen. `magRoute` is
   daarmee NIET de plek waar de grendel wordt uitgeoefend — dat is `grendel()`
   in bouw.mjs, de enige laag die het netwerk raakt. Wie hier een
   toegangscontrole verwacht, zoekt op de verkeerde plaats. */
export { NOEMERWOORD, ROUTES, MOMENT, magRoute, OBJECTSOORT };
