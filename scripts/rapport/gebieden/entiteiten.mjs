/* ============================================================================
   GEBIEDEN · HET ENTITEITSMODEL — ÉÉN VORM VOOR ELF SOORTEN
   (de tien van FC §14, plus `land` om de ouderketen te kunnen sluiten)
   ----------------------------------------------------------------------------
   AREA-04. Een gebied is in deze laag geen naam en geen string, maar een
   entiteit met een STABIELE IDENTIFICATIE, een jaargang, een geldigheid en een
   bovenliggend gebied. Een naam is een label dat verandert en botst; een
   identificatie is wat je over jaargangen heen kunt vergelijken.

   ────────────────────── GEMETEN OP 30 NOVEMBER 2026 ────────────────────────
   · De kenmerken die CBS Gebiedsindelingen per feature draagt zijn EXACT:
     einddatum, id, jaarcode, jrstatcode, rubriek, startdatum, statcode,
     statnaam. Gemeten in gemeente (2024, 2025, 2026) en provincie (2025,
     2026). Er is GEEN verwijzing naar het bovenliggende gebied en GEEN
     verwijzing naar een opvolger. Wat deze laag aan ouders levert, is dus
     afgeleid uit de code of uit een eigen register — nooit uit de bron.

   · `startdatum` en `einddatum` zijn de grenzen van DE JAARGANG, niet van het
     gebied. Gemeten op GM0202 Arnhem, drie jaargangen op één dag:
         jaarcode 2024 → 2024-01-01 .. 2024-12-31
         jaarcode 2025 → 2025-01-01 .. 2025-12-31
         jaarcode 2026 → 2026-01-01 .. 2026-12-31
     Arnhem bestaat in alle drie. Een verstreken einddatum betekent dus NIET
     dat het gebied is opgeheven — zie `historie.mjs`, waar dat onderscheid
     wordt gemaakt. Daarom draagt een entiteit hier alleen `geldigheid.van` en
     `geldigheid.tot` en géén eigen oordeel.

   · De nestketen is gemeten op één punt in Arnhem (RD 190400, 442400),
     jaargang 2025: buurt BU02021682 ⊂ wijk WK020216 ⊂ gemeente GM0202, alle
     drie bevestigd met een eigen aanroep op hetzelfde punt. De codes dragen
     die nesting (BU0202·16·82 → WK0202·16 → GM0202).

   · Gemeente → provincie is NIET uit de code af te leiden: GM0202 draagt geen
     PV-deel. Die stap komt uit data/geo/gemeenten.json (`provinciecode`
     'PV25') en is daar gemeten als dezelfde code die CBS gebruikt: PV25 =
     Gelderland in beide registers.
   ========================================================================== */
import { HERKOMST } from '../bronnen.mjs';
import {
  SOORTEN, STELSELS, herkenCode, gemeenteUitStatcode, wijkUitStatcode, naarStatcode,
  JAARGANG_ONDERGRENS, JAARGANG_BOVENGRENS, LANDEN,
} from './stelsels.mjs';

function weiger(waarom, extra = {}) {
  return { ok: false, waarom, ...extra };
}

/* De stelsels waarin CBS Gebiedsindelingen werkelijk een jaargang publiceert.
   Gemeten: `jrstatcode` komt alleen uit die dienst, en die kent gemeente,
   provincie, wijk en buurt. Voor een BAG-woonplaats, een postcode, een
   netgebied, een capaciteitskaartgebied en een BAG-object bestaat geen
   jaargangsleutel, en een verzonnen sleutel is erger dan geen sleutel. */
const STELSELS_MET_JAARGANG = new Set([STELSELS.CBS_STATCODE, STELSELS.CBS_JRSTATCODE]);

/** Een naam zonder achtervoegsel tussen haakjes: 'Bergen (NH.)' → 'Bergen'. */
export function kernnaam(naam) {
  return String(naam || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
}

/** Namen vergelijken zonder over een accent, punt of koppelteken te vallen. */
export function plat(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/**
 * Bouwt een gebiedsentiteit, of weigert met de reden.
 *
 * Verplicht zijn soort, identificatie en naam. Een gebied zonder identificatie
 * is geen entiteit maar een label; een gebied zonder naam is niet in een
 * rapport te zetten. De adapter weigert diezelfde twee al, en hier staat het
 * nog een keer omdat deze laag ook uit eigen registers wordt gevuld.
 */
export function maakGebied({
  soort, identificatie, naam, jaargang = null, geldig_van = null, geldig_tot = null,
  ouder = null, bron = null, bron_url = null, herkomst = HERKOMST.VASTGESTELD_FEIT,
  mag = null, zekerheid = null, rubriek = null, extra = null,
} = {}) {
  if (!SOORTEN[soort]) {
    return weiger(`'${soort}' is geen bekende gebiedssoort; bekend zijn: ${Object.keys(SOORTEN).join(', ')}`);
  }
  if (identificatie === null || identificatie === undefined || String(identificatie).trim() === '') {
    return weiger(`een ${soort} zonder identificatie is geen entiteit; een naam alleen is niet stabiel`);
  }
  const h = herkenCode(identificatie, { soort });
  if (!h.ok) return weiger(`de identificatie is niet bruikbaar: ${h.waarom}`);
  if (!naam || !String(naam).trim()) {
    return weiger(`${h.code} draagt geen naam; zonder naam is dit gebied niet in een document te zetten`);
  }
  /* De bron noemt de soort zelf ook (`rubriek`). Als die twee het oneens zijn,
     is er iets anders aan de hand dan een typefout en wordt er niet gekozen. */
  if (rubriek && plat(rubriek) !== plat(SOORTEN[soort].label)) {
    return weiger(
      `de bron noemt dit een '${rubriek}' en de aanroeper een '${soort}'; bij onenigheid over de ` +
      'soort wordt er niet gegokt'
    );
  }
  let jg = null;
  if (jaargang !== null && jaargang !== undefined) {
    jg = Number(jaargang);
    if (!Number.isInteger(jg) || jg < JAARGANG_ONDERGRENS || jg > JAARGANG_BOVENGRENS) {
      return weiger(`'${jaargang}' is geen jaargang die deze bron kan dragen (${JAARGANG_ONDERGRENS}–${JAARGANG_BOVENGRENS})`);
    }
  }
  if (h.jaargang && jg && h.jaargang !== jg) {
    return weiger(`de identificatie '${identificatie}' draagt jaargang ${h.jaargang} en de aanroeper geeft ${jg}`);
  }
  const ouderRef = ouder === null ? null : normaliseerOuder(ouder, soort);
  if (ouderRef && !ouderRef.ok) return weiger(`de bovenliggende entiteit is niet bruikbaar: ${ouderRef.waarom}`);

  const jaargangDefinitief = jg ?? h.jaargang ?? null;
  const gebied = {
    soort,
    stelsel: h.stelsel === STELSELS.CBS_JRSTATCODE ? STELSELS.CBS_STATCODE : h.stelsel,
    identificatie: h.code,
    /* EEN JRSTATCODE BESTAAT ALLEEN IN HET CBS-STELSEL, en dat is niet een
       nettigheid: `2026ENX` of `20260202100000207664` zou een sleutel zijn die
       bij geen enkele bron bestaat. Daarom wordt hij alleen gevormd voor de
       stelsels waarin het CBS werkelijk jaargangen publiceert. Vóór §14's tien
       soorten stond hier een uitsluitingslijst (IBIS_RIN en land); met zes
       stelsels erbij is een TOELATINGSlijst de enige vorm die niet stil
       verkeerd gaat zodra er een stelsel bijkomt. */
    identificatie_jaargang: jaargangDefinitief && STELSELS_MET_JAARGANG.has(h.stelsel)
      ? `${jaargangDefinitief}${h.code}`
      : null,
    naam: String(naam).trim(),
    naam_kern: kernnaam(naam),
    jaargang: jaargangDefinitief,
    geldigheid: { van: geldig_van || null, tot: geldig_tot || null },
    ouder: ouderRef ? ouderRef.ouder : null,
    sleutel: `${soort}:${h.code}`,
    sleutel_jaargang: jaargangDefinitief ? `${soort}:${h.code}@${jaargangDefinitief}` : null,
    niveau: SOORTEN[soort].niveau,
    bron, bron_url, herkomst, mag, zekerheid,
    extra: extra || null,
  };
  return { ok: true, gebied: Object.freeze(gebied) };
}

function normaliseerOuder(ouder, soortVanKind) {
  const verwacht = SOORTEN[soortVanKind].ouder_soort;
  if (!verwacht) return weiger(`een ${soortVanKind} heeft geen bovenliggend gebied`);
  const soort = ouder.soort || verwacht;
  if (soort !== verwacht) {
    return weiger(`boven een ${soortVanKind} hoort een ${verwacht} en niet een ${soort}`);
  }
  const h = herkenCode(ouder.identificatie, { soort });
  if (!h.ok) return weiger(h.waarom);
  return {
    ok: true,
    ouder: Object.freeze({
      soort, identificatie: h.code, naam: ouder.naam ? String(ouder.naam).trim() : null,
      sleutel: `${soort}:${h.code}`,
      herkomst: ouder.herkomst || HERKOMST.AFGELEID,
    }),
  };
}

/* Nederland. Er is in deze repo GEEN bron gemeten die het land als gebied
   levert: CBS Gebiedsindelingen biedt 63 collecties en geen daarvan is een
   landlaag (gemeten 30 november 2026). Deze entiteit is daarom vastgelegd in
   code, met `herkomst: AFGELEID` en zonder geometrie — want een grens die wij
   niet hebben gemeten, hoort hier niet te staan. */
export const LAND_NL = Object.freeze(
  maakGebied({
    soort: 'land', identificatie: 'NL', naam: LANDEN.NL,
    herkomst: HERKOMST.AFGELEID,
    bron: 'vastgelegd in scripts/rapport/gebieden/entiteiten.mjs',
    extra: {
      waarom_geen_bron:
        'CBS Gebiedsindelingen draagt geen landcollectie (gemeten: 63 collecties, hoogste indeling ' +
        'landsdeel/NUTS1). Deze entiteit bestaat om de ouderketen te kunnen sluiten en draagt geen ' +
        'geometrie.',
    },
  }).gebied
);

/**
 * Een entiteit uit de kenmerken van CBS Gebiedsindelingen.
 *
 * De soort komt uit de STATCODE en niet uit `rubriek`: de code is gemeten op
 * vier soorten, `rubriek` alleen op gemeente en provincie. Wanneer `rubriek`
 * er is, moet hij kloppen — anders weigert `maakGebied()`.
 */
export function uitCbsKenmerken(kenmerken, { bron = null, bron_url = null, mag = null } = {}) {
  const p = kenmerken || {};
  const code = p.statcode || null;
  if (!code) return weiger('het feature draagt geen statcode; zonder identificatie is dit geen gebied');
  const h = herkenCode(code, { soort: null });
  if (!h.ok) return weiger(`de statcode uit de bron is onbruikbaar: ${h.waarom}`);
  return maakGebied({
    soort: h.soort,
    identificatie: h.code,
    naam: p.statnaam,
    jaargang: p.jaarcode ?? null,
    geldig_van: p.startdatum || null,
    geldig_tot: p.einddatum || null,
    rubriek: p.rubriek || null,
    bron: bron || 'CBS Gebiedsindelingen (PDOK OGC API Features)',
    bron_url,
    mag,
    herkomst: HERKOMST.VASTGESTELD_FEIT,
    extra: p.jrstatcode ? { jrstatcode_bron: p.jrstatcode } : null,
  });
}

/**
 * Een gemeente-entiteit uit het eigen register.
 *
 * Twee registers kunnen dit vullen en zij zijn niet gelijkwaardig:
 *
 *   data/geo/gemeenten.json            komt van de PDOK Locatieserver, die
 *                                      GEEN licentieverklaring draagt. Zijn
 *                                      NAAM mag dus niet in een klantrapport
 *                                      (RECHTEN.pdok_locatieserver).
 *   data/geo/bestuurlijke-gebieden.json komt van Kadaster Bestuurlijke
 *                                      Gebieden, CC BY 4.0 — gemeten op de
 *                                      collectiewortel. Die naam mag wel.
 *
 * Daarom `weergave_toegestaan`: de identiteit mag uit de resolver komen, de
 * weergegeven naam niet. Dat is dezelfde regel die `bronnen.mjs` voor adressen
 * toepast, hier alleen voor gebieden.
 */
export function uitRegisterGemeente(rij, {
  jaargang = null, bron = null, weergave_toegestaan = false, mag = null,
} = {}) {
  const r = rij || {};
  const code = r.gemeentecode || r.code || null;
  if (!code) return weiger('de registerrij draagt geen gemeentecode');
  const s = naarStatcode(code, { soort: 'gemeente' });
  if (!s.ok) return s;
  const uit = maakGebied({
    soort: 'gemeente',
    identificatie: s.statcode,
    naam: r.naam_officieel || r.naam,
    jaargang,
    ouder: r.provinciecode ? { soort: 'provincie', identificatie: r.provinciecode, naam: r.provincie || null } : null,
    bron: bron || 'eigen register',
    mag,
    herkomst: HERKOMST.VASTGESTELD_FEIT,
    extra: {
      weergave_toegestaan,
      aliassen: Array.isArray(r.aliassen) ? r.aliassen : [],
      slug: r.slug || null,
      ...(weergave_toegestaan ? {} : {
        waarom_geen_weergave:
          'de naam uit dit register komt van de PDOK Locatieserver, die geen licentieverklaring ' +
          'draagt; gebruik hem als sleutel en neem de weergegeven naam uit Bestuurlijke Gebieden',
      }),
    },
  });
  return uit;
}

/** Een bedrijventerrein uit het IBIS-register, met de gemeente als ouder. */
export function uitIbisTerrein(terrein, { gemeentecode, bron = null, mag = null } = {}) {
  const t = terrein || {};
  if (!t.rin) return weiger('een IBIS-terrein zonder RIN heeft geen stabiele identificatie');
  const g = naarStatcode(gemeentecode, { soort: 'gemeente' });
  if (!g.ok) return weiger(`de gemeente van dit terrein is niet bruikbaar: ${g.waarom}`);
  return maakGebied({
    soort: 'bedrijventerrein',
    identificatie: String(t.rin),
    naam: t.naam,
    /* Het peiljaar is GEEN jaargang van een gebiedsindeling: de IBIS-laag
       mengt 2022 en 2024 (gemeten: 311 terreinen uit 2022, 3.335 uit 2024).
       Hij gaat daarom in `extra` en niet in `jaargang`, want anders zou een
       terrein uit 2022 zich voordoen als een gebiedsindeling van 2022. */
    jaargang: null,
    ouder: { soort: 'gemeente', identificatie: g.statcode, herkomst: HERKOMST.VASTGESTELD_FEIT },
    bron: bron || 'IBIS Bedrijventerreinen (Interprovinciaal Overleg)',
    mag,
    herkomst: HERKOMST.VASTGESTELD_FEIT,
    extra: { peiljaar: t.jaar ?? null, ha_bruto: t.ha_bruto ?? null, ha_netto: t.ha_netto ?? null, type: t.type ?? null },
  });
}

/**
 * Het bovenliggende gebied, uit de code of uit een injecteerbaar register.
 *
 * `provincieVan` is een functie (gemeentecode → {identificatie, naam}) en komt
 * van de aanroeper. Zonder die functie stopt de keten bij de gemeente MET DE
 * REDEN erbij, en wordt er geen provincie geraden.
 */
export function ouderVan(gebied, { provincieVan = null } = {}) {
  if (!gebied || !SOORTEN[gebied.soort]) return weiger('dit is geen gebiedsentiteit');
  if (gebied.ouder) return { ok: true, ouder: gebied.ouder, wijze: 'meegegeven' };

  const soort = gebied.soort;
  if (soort === 'land') return weiger('boven een land ligt in deze laag niets');
  if (soort === 'provincie') {
    return { ok: true, wijze: 'vastgelegd', ouder: { soort: 'land', identificatie: 'NL', naam: LANDEN.NL, sleutel: 'land:NL', herkomst: HERKOMST.AFGELEID } };
  }
  if (soort === 'buurt') {
    const w = wijkUitStatcode(gebied.identificatie);
    if (!w.ok) return w;
    return { ok: true, wijze: 'uit de code', ouder: { soort: 'wijk', identificatie: w.statcode, naam: null, sleutel: `wijk:${w.statcode}`, herkomst: HERKOMST.AFGELEID } };
  }
  if (soort === 'wijk') {
    const g = gemeenteUitStatcode(gebied.identificatie);
    if (!g.ok) return g;
    return { ok: true, wijze: 'uit de code', ouder: { soort: 'gemeente', identificatie: g.statcode, naam: null, sleutel: `gemeente:${g.statcode}`, herkomst: HERKOMST.AFGELEID } };
  }
  if (soort === 'bedrijventerrein') {
    return weiger(
      'een IBIS-RIN draagt geen gemeentecode; de gemeente staat in de sleutel van ' +
      'data/bewijs/bedrijventerreinen.json en moet bij het bouwen worden meegegeven'
    );
  }
  /* ---- de vier soorten van §14 waarvan de ouder NIET in de code zit ------
     Elk met een EIGEN gemeten reden, want zij vragen vier verschillende
     vervolgstappen en niet één. Een gezamenlijke "niet af te leiden" zou die
     vier verschillen wegpoetsen. */
  if (soort === 'woonplaats') {
    return weiger(
      'een BAG-woonplaatscode draagt geen gemeentecode. Gemeten op de PDOK Locatieserver: '
      + "woonplaats Arnhem is '1296' en ligt in gemeente '0202'; alle 2.503 woonplaatsen dragen "
      + 'daar een eigen `gemeentecode`, dus geef die mee bij het bouwen'
    );
  }
  if (soort === 'postcodegebied') {
    return weiger(
      'een postcode draagt geen gemeentecode, en deze repo heeft NIET gemeten of een PC4-gebied '
      + 'ooit een gemeentegrens oversteekt. De PDOK Locatieserver levert per PC6 een '
      + '`gemeentecode` en de rijen van de Capaciteitskaart doen dat ook (kolom `Gemeentecode`); '
      + 'geef die mee in plaats van hem uit de code te lezen'
    );
  }
  if (soort === 'vastgoedobject') {
    return weiger(
      'DE EERSTE VIER CIJFERS VAN EEN BAG-IDENTIFICATIE ZIJN NIET DE GEMEENTE. Gemeten op vijf '
      + "panden binnen de gemeentegrens van Land van Cuijk (GM1982): alle vijf beginnen met '0756', "
      + 'de code van de in 2022 opgeheven gemeente Boxmeer. Wie hier een gemeente afleidt, noemt bij '
      + 'elke samengevoegde gemeente de verkeerde; vraag de ligging op bij de BAG of geef de '
      + 'gemeente mee'
    );
  }
  if (soort === 'netgebied' || soort === 'congestiegebied') {
    /* Deze twee hebben `ouder_soort: 'land'` en komen dus nooit hier: de
       vastgelegde landstap hieronder zou hen ook kunnen bedienen. Maar zij
       staan hier expliciet, zodat het ANTWOORD niet van de volgorde van deze
       functie afhangt wanneer iemand `ouder_soort` ooit verschuift. */
    return {
      ok: true, wijze: 'vastgelegd',
      ouder: { soort: 'land', identificatie: 'NL', naam: LANDEN.NL, sleutel: 'land:NL', herkomst: HERKOMST.AFGELEID },
    };
  }
  /* gemeente → provincie: niet uit de code. GM0202 draagt geen PV-deel. */
  if (!provincieVan) {
    return weiger(
      'de provincie van een gemeente staat NIET in de gemeentecode en ook niet in de kenmerken van ' +
      'CBS Gebiedsindelingen (gemeten: statcode, statnaam, jaarcode, jrstatcode, rubriek, ' +
      'startdatum, einddatum, id). Geef `provincieVan` mee, bijvoorbeeld uit ' +
      'data/geo/gemeenten.json'
    );
  }
  const kaal = gebied.identificatie.replace(/^GM/, '');
  const pv = provincieVan(kaal) || provincieVan(gebied.identificatie);
  if (!pv || !pv.identificatie) {
    return weiger(`het meegegeven register kent geen provincie voor gemeente ${gebied.identificatie}`);
  }
  const h = herkenCode(pv.identificatie, { soort: 'provincie' });
  if (!h.ok) return weiger(`de provinciecode uit het register is onbruikbaar: ${h.waarom}`);
  return {
    ok: true, wijze: 'uit het eigen register',
    ouder: { soort: 'provincie', identificatie: h.code, naam: pv.naam || null, sleutel: `provincie:${h.code}`, herkomst: HERKOMST.VASTGESTELD_FEIT },
  };
}

/**
 * De hele keten naar boven: buurt → wijk → gemeente → provincie → land.
 *
 * Elke schakel draagt hoe hij is gevonden. Een schakel die niet te maken is,
 * breekt de keten niet af maar staat erin als ONBEKEND met de reden — stilte
 * is in deze repo geen antwoord.
 */
export function ouderketen(gebied, { provincieVan = null, naamVan = null } = {}) {
  if (!gebied || !SOORTEN[gebied.soort]) return weiger('dit is geen gebiedsentiteit');
  const keten = [];
  let huidig = { soort: gebied.soort, identificatie: gebied.identificatie, naam: gebied.naam, ouder: gebied.ouder };
  const gezien = new Set([`${huidig.soort}:${huidig.identificatie}`]);

  for (let i = 0; i < 8; i += 1) {
    if (huidig.soort === 'land') break;
    const stap = ouderVan(huidig, { provincieVan });
    if (!stap.ok) {
      keten.push({ soort: SOORTEN[huidig.soort].ouder_soort, identificatie: null, naam: null, wijze: null, onbekend: true, waarom: stap.waarom });
      break;
    }
    const o = { ...stap.ouder };
    if (!o.naam && naamVan) o.naam = naamVan(o.soort, o.identificatie) || null;
    const sleutel = `${o.soort}:${o.identificatie}`;
    if (gezien.has(sleutel)) {
      keten.push({ ...o, wijze: stap.wijze, onbekend: true, waarom: 'de keten verwijst naar zichzelf en is daarom afgebroken' });
      break;
    }
    gezien.add(sleutel);
    keten.push({ ...o, wijze: stap.wijze, onbekend: false });
    huidig = { soort: o.soort, identificatie: o.identificatie, naam: o.naam, ouder: null };
  }
  return { ok: true, keten, volledig: keten.length > 0 && keten.every((k) => !k.onbekend) && keten.at(-1).soort === 'land' };
}

/** De drie antwoorden die deze laag over twee gebieden kan geven. */
export const RELATIE = { LIGT_IN: 'LIGT_IN', ZELFDE: 'ZELFDE', GEEN: 'GEEN', ONBEKEND: 'ONBEKEND' };

/**
 * Hoe liggen `klein` en `groot` ten opzichte van elkaar?
 *
 * DRIE ANTWOORDEN EN GEEN TWEE. `ONBEKEND` bestaat omdat deze laag GEEN
 * geometrie leest: een bedrijventerrein dat over een wijkgrens loopt, of een
 * gemeente waarvan de provincie niet is meegegeven, is niet te beoordelen. Wie
 * dat als 'GEEN overlap' leest, telt vervolgens dubbel — en dat is precies de
 * fout die de acceptatie van AREA-04 verbiedt. Daarom een eigen waarde.
 */
export function relatie(klein, groot) {
  if (!klein || !groot || !SOORTEN[klein.soort] || !SOORTEN[groot.soort]) return RELATIE.ONBEKEND;
  if (klein.soort === groot.soort) {
    return klein.identificatie === groot.identificatie ? RELATIE.ZELFDE : RELATIE.GEEN;
  }
  if (groot.soort === 'land') return RELATIE.LIGT_IN;
  if (klein.soort === 'land') return RELATIE.GEEN;

  /* ==========================================================================
     EEN SOORT BUITEN DE NESTKETEN HANGT ALLEEN AAN ZIJN MEEGEGEVEN OUDER
     --------------------------------------------------------------------------
     Dit was de bedrijventerreinregel, en zij geldt woord voor woord ook voor
     de vier soorten die §14 erbij zet. Zij staat nu ÉÉN keer, en dat is geen
     opruimwerk: vier kopieën van deze regel zijn vier plekken waar `ONBEKEND`
     per ongeluk `GEEN` wordt, en dat is de fout die hier juist verboden is.

     DE GEMETEN GROND PER SOORT, en hij is overal anders:
       bedrijventerrein  IBIS draagt geen wijkcode (gemeten velden: rin, naam,
                         jaar, ha_bruto, ha_netto, ha_uitgeefbaar, type);
       woonplaats        de Locatieserver draagt per woonplaats een
                         gemeentecode en géén wijk- of buurtcode;
       postcodegebied    idem, en of een PC4 een gemeentegrens oversteekt is
                         NIET gemeten;
       vastgoedobject    de BAG-identificatie draagt een OPGEHEVEN gemeentecode
                         (bewezen op Land van Cuijk), dus zelfs de gemeente is
                         er niet uit te lezen;
       netgebied /       hun ouder is het land, dus tegenover elk ander gebied
       congestiegebied   dan het land is er zonder geometrie niets te zeggen.

     Tegenover een wijk, een buurt of elkaar is het antwoord dus ONBEKEND en
     nooit GEEN. Wie ONBEKEND als 'geen overlap' leest, telt vervolgens dubbel.
     ========================================================================== */
  const buitenNest = (g) => Boolean(SOORTEN[g.soort]) && !SOORTEN[g.soort].nest && g.soort !== 'land';
  if (buitenNest(klein) || buitenNest(groot)) {
    /* Twee soorten buiten de nestketen zijn zonder geometrie niet te
       vergelijken, ook niet wanneer één van de twee een ouder draagt: een
       bedrijventerrein en een woonplaats in dezelfde gemeente overlappen
       misschien wel en misschien niet. */
    if (buitenNest(klein) && buitenNest(groot)) return RELATIE.ONBEKEND;
    const t = buitenNest(klein) ? klein : groot;
    const ander = t === klein ? groot : klein;
    const ouderSoort = SOORTEN[t.soort].ouder_soort;
    if (ander.soort !== ouderSoort) return RELATIE.ONBEKEND;
    if (!t.ouder) return RELATIE.ONBEKEND;
    if (t.ouder.identificatie !== ander.identificatie) return RELATIE.GEEN;
    return t === klein ? RELATIE.LIGT_IN : RELATIE.GEEN;
  }

  if (SOORTEN[klein.soort].niveau < SOORTEN[groot.soort].niveau) return RELATIE.GEEN;

  if (groot.soort === 'provincie') {
    /* Een provinciecode staat NIET in een gemeentecode (gemeten: GM0202 draagt
       geen PV-deel). Zonder meegegeven ouder is dit onbekend, niet 'geen'. */
    let h = klein;
    let stappen = 0;
    while (h && h.soort !== 'provincie' && stappen < 8) { h = h.ouder || null; stappen += 1; }
    if (!h || h.soort !== 'provincie') return RELATIE.ONBEKEND;
    return h.identificatie === groot.identificatie ? RELATIE.LIGT_IN : RELATIE.GEEN;
  }

  const cijfersK = String(klein.identificatie).replace(/^(GM|PV|WK|BU)/, '');
  const cijfersG = String(groot.identificatie).replace(/^(GM|PV|WK|BU)/, '');
  if (SOORTEN[klein.soort].nest && SOORTEN[groot.soort].nest) {
    return cijfersK.startsWith(cijfersG) ? RELATIE.LIGT_IN : RELATIE.GEEN;
  }
  return RELATIE.ONBEKEND;
}

/**
 * Ligt `klein` in `groot`? Alleen wat de codes en de ouders zeggen.
 *
 * WAT DIT NIET DOET: geometrie. Twee buurten die elkaar overlappen, twee
 * RES-regio's over één gemeente, een bedrijventerrein dat over een
 * gemeentegrens loopt — dat is hier niet te zien en wordt dus ook niet
 * beweerd. `false` betekent hier dus "niet aangetoond" en niet "bewezen van
 * niet"; wie het onderscheid nodig heeft, gebruikt `relatie()`.
 */
export function ligtIn(klein, groot) {
  return relatie(klein, groot) === RELATIE.LIGT_IN;
}

/**
 * Mogen deze gebieden bij elkaar worden opgeteld?
 *
 * De acceptatie van AREA-04 in de backlog luidt: "overlappende gebieden tellen
 * niet dubbel". Dat is hier geen afronding maar een WEIGERING: zodra één
 * gebied in een ander in de lijst ligt, is elke som over die lijst dubbel
 * geteld, en dan is een getal erger dan geen getal.
 */
export function controleerOverlap(lijst) {
  const gebieden = (lijst || []).filter((g) => g && SOORTEN[g.soort]);
  const botsingen = [];
  const dubbel = [];
  const gezien = new Map();
  for (const g of gebieden) {
    const s = `${g.soort}:${g.identificatie}`;
    if (gezien.has(s)) dubbel.push(s); else gezien.set(s, g);
  }
  const onzeker = [];
  for (let i = 0; i < gebieden.length; i += 1) {
    for (let j = i + 1; j < gebieden.length; j += 1) {
      const a = gebieden[i];
      const b = gebieden[j];
      const sa = `${a.soort}:${a.identificatie}`;
      const sb = `${b.soort}:${b.identificatie}`;
      if (sa === sb) continue;
      const ab = relatie(a, b);
      const ba = relatie(b, a);
      if (ab === RELATIE.LIGT_IN) botsingen.push({ binnen: sa, bevat: sb });
      else if (ba === RELATIE.LIGT_IN) botsingen.push({ binnen: sb, bevat: sa });
      else if (ab === RELATIE.ONBEKEND || ba === RELATIE.ONBEKEND) onzeker.push({ paar: [sa, sb] });
    }
  }
  const soorten = [...new Set(gebieden.map((g) => g.soort))];
  const ok = botsingen.length === 0 && dubbel.length === 0 && onzeker.length === 0;
  return {
    ok,
    botsingen,
    onzeker,
    dubbel: [...new Set(dubbel)],
    soorten,
    waarom: ok
      ? null
      : [
        dubbel.length ? `dezelfde entiteit staat meer dan één keer in de lijst (${[...new Set(dubbel)].join(', ')})` : null,
        botsingen.length ? `${botsingen.length} gebied(en) liggen in een ander gebied uit dezelfde lijst (${botsingen.map((b) => `${b.binnen} in ${b.bevat}`).join('; ')})` : null,
        onzeker.length ? `${onzeker.length} paar/paren zijn zonder geometrie niet te beoordelen (${onzeker.map((o) => o.paar.join(' ↔ ')).join('; ')}); onbekend is hier geen 'geen overlap'` : null,
      ].filter(Boolean).join('; en '),
    voorbehoud:
      'Deze toets kijkt naar codes en meegegeven ouders, niet naar geometrie. Twee gebieden van ' +
      'dezelfde soort die elkaar fysiek overlappen, zijn hiermee niet te zien.',
  };
}

/** Dedupliceert op de stabiele sleutel; de eerste treffer blijft staan. */
export function ontdubbel(lijst) {
  const uit = [];
  const gezien = new Set();
  for (const g of lijst || []) {
    if (!g || !SOORTEN[g.soort]) continue;
    const s = `${g.soort}:${g.identificatie}`;
    if (gezien.has(s)) continue;
    gezien.add(s);
    uit.push(g);
  }
  return uit;
}

/**
 * Bouwt `provincieVan` uit data/geo/gemeenten.json zoals die er werkelijk
 * uitziet. Gemeten velden per rij: gemeentecode, naam, naam_officieel, slug,
 * aliassen, provinciecode, provincie, provincie_slug, centroide.
 */
export function provincieUitRegister(gemeentenJson) {
  const lijst = gemeentenJson?.gemeenten || gemeentenJson || [];
  const op = new Map();
  for (const g of lijst) {
    if (!g?.gemeentecode || !g?.provinciecode) continue;
    op.set(String(g.gemeentecode), { identificatie: String(g.provinciecode), naam: g.provincie || null });
    op.set(`GM${g.gemeentecode}`, { identificatie: String(g.provinciecode), naam: g.provincie || null });
  }
  return (code) => op.get(String(code)) || null;
}
