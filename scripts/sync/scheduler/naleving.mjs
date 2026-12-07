/* ============================================================================
   §10 (A8) — DE NALEVINGSSTAND PER BRON: HOEFT DEZE BRON TE SYNCHRONISEREN?
   ----------------------------------------------------------------------------
   WAAROM DEZE LAAG BESTAAT, EN WAAROM ZIJ NIET `aansluiting()` VERVANGT.

   `aansluiting()` ernaast beantwoordt een ANDERE vraag: heeft deze bron een
   schedulertaak, en zo niet, wat is de eerste grond die hem tegenhoudt. Dat is
   een stand, geen oordeel. Zolang de eis "ALLE 25 bronnen aangesloten" was, was
   dat genoeg: elke bron zonder taak was een gat en de grond vertelde alleen
   waarom het gat er zat.

   §10 VAN DE OPDRACHT VAN 5 DECEMBER 2026 VERANDERT DIE EIS, en daarmee de
   vraag. Letterlijk, in drie regels:

     · "Alle operationele databronnen MET EEN DAADWERKELIJKE AFNEMER moeten
        automatisch kunnen worden geactualiseerd."
     · "Ongebruikte bronnen hoeven niet actief te synchroniseren."
     · "Bronnen zonder toegang blijven volledig voorbereid en gedeactiveerd."

   Daarmee is "geen taak" niet langer hetzelfde als "een gat". Een bron zonder
   afnemer is een GELDIGE EINDSTAND, en een bron zonder toegang ook — mits hij
   werkelijk voorbereid is. Wat een gat blijft, is een bron MET een afnemer en
   MET toegang en ZONDER route. Deze laag beoordeelt dat, per bron.

   DRIETALLIG, EN DAT IS GEEN VOORZICHTIGHEID MAAR DE HELE WAARDE.
   `naleeft` is `true`, `false` of `null`, waar `null` betekent: NIET GEMETEN.
   De verleiding is om elke bron in een geldige eindstand te duwen, want dan
   staat de poort op groen. Precies daar zat het defect dat deze laag heeft
   gevonden: `aansluiting()` gaf `cbs_gebiedsindelingen` de stand
   GEEN_BULKROUTE met als grond zijn eigen tekst "hoe hij wordt opgehaald is in
   deze repository niet gemeten". Zolang GEEN_BULKROUTE alleen "geen taak, en
   hier is waarom" betekende, was dat eerlijk. Zodra §10 PER_AANVRAAG tot
   geldige eindstand maakt, zou diezelfde rij als NALEEFT lezen — een bron die
   niet gemeten is, geboekt als in orde. Daarom splitst deze laag die stand: een
   GEMETEN adapter is PER_AANVRAAG, en geen adapter is geen eindstand.

   DE AFNEMERVRAAG STAAT VÓÓR DE SLEUTELVRAAG, en die volgorde is een besluit
   met gevolgen buiten deze laag. `aansluiting()` vraagt eerst naar het geheim,
   want daar is de vraag "wat houdt hem tegen" en een ontbrekende sleutel houdt
   hem tegen. §10 vraagt iets anders: MOET hij synchroniseren. Vier bronnen
   (ep_online, gsc, kvk, dso_ozon) staan op GEEN_SLEUTEL en dragen volgens de
   graaf nul modules, nul adapters en nul datasets. Met de sleutelvraag vooraan
   lezen zij als vier openstaande externe toegangen — vier regels op de
   directie-actielijst. Met de afnemervraag vooraan is de bindende grond dat
   niemand ze leest, en dan vraagt §19 ("vraag uitsluitend om concrete toegang
   die aantoonbaar noodzakelijk is") dat zij daar NIET staan. De sleutel
   verdwijnt niet uit het dossier: hij komt terug als `voorwaarde_bij_afnemer`,
   de voorwaarde die geldt zodra er wél een afnemer wordt gebouwd.

   WAT "VOLLEDIG VOORBEREID" MOET BETEKENEN OM MEETBAAR TE ZIJN.
   §10 staat een gedeactiveerde bron toe op voorwaarde dat hij "volledig
   voorbereid" is. Dat is zonder definitie een administratieve afsluiting, en §1
   verbiedt die. Hier is het een eigenschap van het bronregister: de bron moet de
   VOORWAARDE dragen die ontbreekt (een geheimnaam of een vaste reden) én wat
   activering oplevert (`bij_activering`). Draagt hij die niet, dan is hij niet
   voorbereid maar vergeten, en dan is `naleeft` false.

   GEEN AANTAL EN GEEN NAMENLIJST IN DEZE CODE. Er staat hieronder geen 25, geen
   8 en geen bronsleutel. Elke grond wordt afgeleid uit het bronregister, de
   graaf en het taakregister, zodat zij meebeweegt: komt er een afnemer bij, dan
   verschuift de bron zonder dat hier iets wordt bijgewerkt. De bronnamen in
   deze kop staan er als VINDPLAATS VAN DE METING, niet als invoer.
   ========================================================================== */
import { AANSLUITING, aansluiting, taakregister } from './taken.mjs';

/* ============================================================================
   DE ZEVEN EINDSTANDEN VAN §10
   ----------------------------------------------------------------------------
   Vijf ervan zijn geldige eindstanden, één is een gat en één is geen oordeel.
   ========================================================================== */
export const NALEVING = {
  /* Er is een taak: de bron KAN automatisch worden geactualiseerd. Dat is wat
     §10 van een bron met een afnemer vraagt, en het is de enige stand die dat
     rechtstreeks aantoont. */
  AUTOMATISCH: 'AUTOMATISCH',
  /* De afnemers bereiken deze bron uitsluitend via datasets die de taak van een
     ANDERE bron ververst. De actualisatie is dan geregeld, alleen niet onder
     deze sleutel. Gemeten op de via_datasets van de graaf en op het
     taakregister, niet aangenomen. */
  VIA_AFGELEIDE: 'VIA_AFGELEIDE',
  /* Een GEMETEN adapter haalt deze bron per aanvraag op en er is geen register
     om te verversen. §10 staat bronafhankelijke intervallen toe en zegt dat
     niet iedere bron dagelijks hoeft te worden opgehaald; per aanvraag is het
     kortste interval dat er is. */
  PER_AANVRAAG: 'PER_AANVRAAG',
  /* Niemand leest deze bron: geen module, geen adapter, geen dataset. §10:
     "Ongebruikte bronnen hoeven niet actief te synchroniseren." */
  NIET_SYNCHRONISEREND: 'NIET_SYNCHRONISEREND',
  /* Geen toegang die er WEL kan komen — een ontbrekend geheim of een betaalde
     drempel. §10: "Bronnen zonder toegang blijven volledig voorbereid en
     gedeactiveerd." Geldig MITS het dossier compleet is; zie
     `dossierVolledig()`. */
  VOORBEREID_GEDEACTIVEERD: 'VOORBEREID_GEDEACTIVEERD',
  /* Geen toegang die er OOIT kan komen: het bronregister zet hem vast op
     UITGESCHAKELD op een rechtengrond.

     WAAROM DIT EEN EIGEN STAND IS EN GEEN VARIANT VAN DE VORIGE. De eerste
     versie van deze laag boekte `tennet` als VOORBEREID_GEDEACTIVEERD en zette
     hem op NALEEFT NIET, omdat het bronregister voor hem geen
     `bij_activering` draagt. Dat was een VALSE BEVINDING, en zij is gevonden
     door de uitslag na te lezen in plaats van hem te geloven: datzelfde
     register zegt bij deze bron "hier is geen sleutel, geen brief en geen
     toestemmingsroute. Hij blijft dicht." Een activeringsopbrengst eisen van
     een bron die niet te activeren is, is een eis die per definitie niet te
     halen valt — en dan meet de poort zijn eigen aanname en niet de bron.
     Voor deze stand is "volledig voorbereid" dus de GROND, want er is geen
     handeling om voor te bereiden. */
  UITGESCHAKELD_RECHTEN: 'UITGESCHAKELD_RECHTEN',
  /* Een afnemer, iets te verversen, toegang — en geen taak. Dit is het enige
     gat dat §10 overlaat, en het hoort nul te zijn. */
  AAN_TE_SLUITEN: 'AAN_TE_SLUITEN',
  /* Geen oordeel. Niet "in orde" en niet "een gat": niet gemeten. */
  NIET_GEMETEN: 'NIET_GEMETEN',
};

/** Welke standen zijn een geldige eindstand onder §10? */
const GELDIG = new Set([
  NALEVING.AUTOMATISCH,
  NALEVING.VIA_AFGELEIDE,
  NALEVING.PER_AANVRAAG,
  NALEVING.NIET_SYNCHRONISEREND,
  NALEVING.VOORBEREID_GEDEACTIVEERD,
  NALEVING.UITGESCHAKELD_RECHTEN,
]);

/**
 * Draagt deze bron het dossier dat §10 van een gedeactiveerde bron vraagt?
 *
 * TWEE EIGENSCHAPPEN, en beide staan in het bronregister:
 *   voorwaarde   wat er precies ontbreekt — een geheimnaam, een vaste reden of
 *                een prijs. Zonder dit is er geen activeringshandeling te
 *                benoemen en is "voorbereid" een bewering.
 *   opbrengst    wat activering oplevert (`bij_activering`). Zonder dit is niet
 *                te beoordelen of activeren de moeite waard is, en dan is de
 *                bron niet voorbereid maar geparkeerd.
 */
export function dossierVolledig(b) {
  /* EEN PRIJS VAN NUL IS GEEN VOORWAARDE, en dat is hier gemeten en niet
     bedacht. De eerste versie nam `kosten` ongezien over als voorwaarde, en toen
     meldde `cli.mjs naleving` bij zes bronnen "voorwaarde zodra er een afnemer
     is: € 0". Dat leest als een drempel waar er geen is. Een bedrag boven nul
     is een voorwaarde, "onbekend" is er ook een — want dan is er een besluit
     nodig — en "€ 0" en "niet van toepassing" zijn er geen. */
  const kosten = String(b?.kosten ?? '').trim();
  const gratis = !kosten || /^(€\s*0\b|niet van toepassing)/i.test(kosten);
  const voorwaarde = b?.secretnaam || b?.vaste_reden || (gratis ? null : kosten) || null;
  const opbrengst = b?.bij_activering ? String(b.bij_activering).trim() : '';
  return {
    volledig: Boolean(voorwaarde) && opbrengst.length > 0,
    voorwaarde: voorwaarde ? String(voorwaarde) : null,
    opbrengst: opbrengst || null,
    ontbreekt: [
      voorwaarde ? null : 'geen voorwaarde in het bronregister (geen secretnaam, geen vaste_reden en geen kosten)',
      opbrengst ? null : 'geen `bij_activering`: niet vastgelegd wat activering oplevert',
    ].filter(Boolean),
  };
}

/**
 * Is deze bron bereikbaar via een dataset die de taak van een ANDERE bron
 * ververst?
 *
 * DIT IS DE ENIGE PLEK WAAR EEN BRON ZONDER EIGEN ROUTE TOCH NALEEFT, en de
 * voorwaarde is streng: ELKE dataset waarlangs een module deze bron bereikt
 * moet door een taak worden ververst. Eén dataset zonder taak en dit geldt
 * niet, want dan verouderd precies dat deel stil.
 *
 * GEMETEN GEVAL. `cbs_gebiedsindelingen` wordt door de graaf aan de modules
 * `infrastructuur` en `samenvatting` gehangen, en beide bereiken hem via
 * `data/bewijs/netbeheerders.json` — het register van `netbeheerder_register`,
 * dat een eigen taak heeft. Die bron is dus geen losse eindstand: zijn gegeven
 * komt mee met een register dat elke ronde wordt ververst.
 *
 * @param {string[]} viaDatasets  de datasets waarlangs de modules hem bereiken
 * @param {Set<string>} ververst  alle datasets die een taak ververst
 */
export function viaAfgeleide(viaDatasets, ververst) {
  const paden = [...new Set(viaDatasets || [])];
  if (!paden.length) return { ok: false, dekt: [], mist: [] };
  const mist = paden.filter((p) => !ververst.has(p));
  return { ok: mist.length === 0, dekt: paden.filter((p) => ververst.has(p)), mist };
}

/**
 * Per bron: hoeft hij onder §10 te synchroniseren, en gebeurt dat?
 *
 * @param {object} opties.register  BRONREGISTER (injecteerbaar voor een toets)
 * @param {object} opties.graaf     `bouwGraaf()`
 * @param {object} opties.taken     het taakregister
 * @param {object} opties.omgeving  `process.env`, voor de geheimen
 */
export function naleving({ register, graaf = null, taken = null, omgeving = process.env } = {}) {
  const reg = taken || taakregister();
  const stand = aansluiting({ register, graaf, taken: reg, omgeving });

  /* ALLE DATASETS DIE EEN TAAK VERVERST, uit het taakregister en niet uit een
     lijst hier. Komt er een taak bij, dan groeit deze verzameling mee. */
  const ververst = new Set(Object.values(reg).map((d) => d.dataset).filter(Boolean));

  const rijen = [];
  for (const r of stand.rijen) {
    const b = register[r.bron] || {};
    const info = graaf?.bronnen?.get(r.bron) || null;
    const modules = info?.modules || [];
    const adapters = (info?.adapters || []).map((a) => a.functie);
    const heeftAdapter = adapters.length > 0 || Boolean(b.adapter);
    /* DE AFNEMERVRAAG, EN ZIJ IS BREDER DAN "EEN RAPPORTAGEMODULE". Een bron
       met een gecommit register dat door code wordt aangeraakt heeft een
       afnemer, ook als geen van de veertien rapportagemodules hem bereikt. */
    const heeftAfnemer = modules.length > 0 || heeftAdapter || (info?.datasets || []).length > 0;
    const viaDatasets = modules.flatMap((m) => m.via_datasets || []);
    const dossier = dossierVolledig(b);

    let naleeft;
    let eindstand;
    let grond;

    if (r.stand === AANSLUITING.AANGESLOTEN) {
      eindstand = NALEVING.AUTOMATISCH;
      naleeft = true;
      grond = `er is een schedulertaak (${r.taaksleutels.join(', ')}); deze bron kan automatisch worden `
        + 'geactualiseerd en dat is wat §10 van een bron met een afnemer vraagt';
    } else if (r.stand === AANSLUITING.UITGESCHAKELD) {
      /* EEN VASTE UITGESCHAKELD WEEGT ZWAARDER DAN DE AFNEMERVRAAG, en de
         volgorde is hier anders dan hieronder met opzet. Een juridisch verbod
         geldt ook wanneer er later een afnemer wordt gebouwd; "niemand leest
         hem" zou die grens laten lezen als iets dat met een afnemer verdwijnt. */
      eindstand = NALEVING.UITGESCHAKELD_RECHTEN;
      /* DE GROND IS HIER HET HELE DOSSIER. Er is geen activeringshandeling, dus
         ook geen activeringsopbrengst om te eisen; wat er WEL moet staan is
         waarom hij dicht is, want een bron die zonder grond dicht staat is niet
         gedeactiveerd maar vergeten. */
      naleeft = Boolean(b.vaste_reden && String(b.vaste_reden).trim());
      grond = b.vaste_reden
        ? `het bronregister zet deze bron vast op UITGESCHAKELD op een rechtengrond `
          + `(${String(b.vaste_reden).slice(0, 90)}). §10: een bron zonder toegang blijft gedeactiveerd, `
          + 'en voor deze bron is er geen sleutel, geen brief en geen toestemmingsroute om voor te bereiden'
        : 'deze bron staat vast op UITGESCHAKELD en het bronregister draagt geen `vaste_reden`; '
          + 'een bron die zonder grond dicht staat is niet gedeactiveerd maar vergeten';
    } else if (!heeftAfnemer) {
      /* §10: "Ongebruikte bronnen hoeven niet actief te synchroniseren." DIT
         STAAT VÓÓR DE SLEUTELVRAAG; zie de kop van dit bestand voor waarom dat
         vier regels van de directie-actielijst haalt. */
      eindstand = NALEVING.NIET_SYNCHRONISEREND;
      naleeft = true;
      grond = 'geen module, geen adapter en geen dataset in deze repository lezen deze bron; §10 '
        + 'vraagt actualisatie van bronnen MET een daadwerkelijke afnemer en noemt een ongebruikte '
        + 'bron uitdrukkelijk niet synchronisatieplichtig'
        + (dossier.voorwaarde ? '. Wordt er een afnemer gebouwd, dan geldt eerst: ' + dossier.voorwaarde : '');
    } else if (r.stand === AANSLUITING.GEEN_SLEUTEL || r.stand === AANSLUITING.BETAALD) {
      eindstand = NALEVING.VOORBEREID_GEDEACTIVEERD;
      naleeft = dossier.volledig;
      grond = `deze bron heeft een afnemer maar geen toegang (${dossier.voorwaarde}). §10: voorbereid `
        + 'en gedeactiveerd'
        + (dossier.volledig ? '' : `, en voorbereid is hij niet: ${dossier.ontbreekt.join('; ')}`);
    } else if (heeftAdapter && !r.registers) {
      /* `!r.registers` EN NIET `!r.datasets`. Het verschil is gemeten: de 358
         datasets van `pdok_bag_wfs` zijn alle 358 onze eigen gebiedsprofielen
         die hem NOEMEN; een register van de bron zelf heeft hij niet. Met
         `!r.datasets` viel die bron door naar NIET GEMETEN terwijl zijn vier
         adapters gemeten zijn — zie de twee nieuwe velden in `aansluiting()`. */
      eindstand = NALEVING.PER_AANVRAAG;
      naleeft = true;
      grond = `een gemeten adapter (${(adapters.length ? adapters : [b.adapter]).join(', ')}) haalt deze `
        + `bron per aanvraag op en er is geen register van de bron zelf om te verversen (${r.eigen_afgeleiden} `
        + 'van zijn datasets zijn onze eigen afgeleiden die hem noemen). §10 staat bronafhankelijke '
        + 'intervallen toe; per aanvraag is het kortste interval dat bestaat';
    } else if (r.stand === AANSLUITING.AAN_TE_SLUITEN) {
      eindstand = NALEVING.AAN_TE_SLUITEN;
      naleeft = false;
      grond = r.waarom;
    } else {
      const via = viaAfgeleide(viaDatasets, ververst);
      if (via.ok) {
        eindstand = NALEVING.VIA_AFGELEIDE;
        naleeft = true;
        grond = `deze bron heeft geen register en geen adapter van zichzelf; zijn ${modules.length} afnemer(s) `
          + `bereiken hem via ${via.dekt.join(', ')}, en dat bestand wordt door een taak ververst. De `
          + 'actualisatie is dus geregeld, alleen niet onder deze bronsleutel';
      } else {
        /* GEEN OORDEEL, EN DAT IS HIER HET HELE PUNT. Deze tak is de reden dat
           deze laag bestaat: zonder haar zou een bron waarvan niet gemeten is
           hoe je hem ophaalt, onder §10 als geldige eindstand lezen. */
        eindstand = NALEVING.NIET_GEMETEN;
        naleeft = null;
        grond = `deze bron heeft ${modules.length} afnemer(s) maar geen register van zichzelf, geen `
          + 'adapter, en geen taak die de datasets ververst waarlangs die afnemers hem bereiken'
          + (via.mist.length ? ` (niet ververst: ${via.mist.slice(0, 3).join(', ')})` : ' (de graaf hangt er geen dataset aan)')
          + '. Hoe deze bron zou worden opgehaald is in deze repository NIET GEMETEN; dat is geen '
          + 'geldige eindstand en ook geen aan te sluiten gat';
      }
    }

    rijen.push({
      bron: r.bron,
      naam: r.naam,
      aansluitstand: r.stand,
      eindstand,
      naleeft,
      grond,
      geldige_eindstand: GELDIG.has(eindstand),
      taaksleutels: r.taaksleutels,
      afnemers: modules.length,
      adapters: adapters.length,
      datasets: r.datasets,
      /* DE VOORWAARDE GAAT NIET VERLOREN wanneer de afnemervraag de sleutelvraag
         verslaat. Zij staat hier, zodat een afnemer die er later bijkomt niet
         op een onbekende drempel stuit. */
      voorwaarde_bij_afnemer: eindstand === NALEVING.NIET_SYNCHRONISEREND ? dossier.voorwaarde : null,
      dossier: eindstand === NALEVING.VOORBEREID_GEDEACTIVEERD ? dossier : null,
      /* DE RECHTENGROND STAAT ER LETTERLIJK BIJ, want deze stand is de enige
         die een harde grens draagt en die hoort niet in een samenvatting te
         verdwijnen. */
      rechtengrond: eindstand === NALEVING.UITGESCHAKELD_RECHTEN ? (b.vaste_reden || null) : null,
    });
  }

  const perEindstand = {};
  for (const r of rijen) perEindstand[r.eindstand] = (perEindstand[r.eindstand] || 0) + 1;

  return {
    bronnen: rijen.length,
    taken: Object.keys(reg).length,
    per_eindstand: perEindstand,
    naleeft: rijen.filter((r) => r.naleeft === true).length,
    naleeft_niet: rijen.filter((r) => r.naleeft === false).length,
    niet_gemeten: rijen.filter((r) => r.naleeft === null).length,
    /* DE EIS VAN §10 ALS EIGENSCHAP EN NIET ALS AANTAL. Hij is gehaald wanneer
       geen enkele bron op `false` staat EN geen enkele op `null`. Dat laatste
       hoort erbij: "ik kon het niet lezen" is geen bewijs dat het goed staat. */
    eis_gehaald: rijen.every((r) => r.naleeft === true),
    /* GEEN ENKELE RIJ ZONDER GROND. Staat hier iets anders dan nul, dan draagt
       deze functie een geval dat zij niet kent. */
    zonder_grond: rijen.filter((r) => !r.eindstand || !r.grond).length,
    rijen: rijen.sort((a, b2) => a.bron.localeCompare(b2.bron)),
  };
}

/* ============================================================================
   DE VEERTIEN ONDERDELEN DIE §10 MET NAAM NOEMT
   ----------------------------------------------------------------------------
   §10 somt veertien dingen op die het actualisatiemodel moet ondersteunen. Die
   lijst is niet dezelfde als de dertien regels van FC §35 en ook niet dezelfde
   als de dertien punten van FC §34, en juist daarom hoort zij apart te worden
   beoordeeld: een onderdeel dat in geen van beide acceptaties voorkomt, is niet
   gemeten en zou anders meeliften op het oordeel van zijn buren.

   DEZE FUNCTIE MEET NIET ZELF. Zij legt de veertien namen van §10 naast de
   punten van de twee bestaande acceptaties en leest DAAR de stand. De uitslagen
   worden INGESPOTEN en niet hier opgeschreven, want een poort die zijn eigen
   verwachting afdrukt meet niets. Een onderdeel zonder vindplaats krijgt `null`.
   ========================================================================== */

/**
 * De veertien onderdelen, elk met de acceptatie waar zijn bewijs staat.
 *
 * `bron` is 's34' of 's35' met het puntnummer, of `null` wanneer §10 iets noemt
 * dat in geen van beide acceptaties een punt heeft.
 */
export const VEERTIEN = Object.freeze([
  Object.freeze({ nr: 1, wat: 'Bronactualisatie', bron: 's34', punt: 2 }),
  Object.freeze({ nr: 2, wat: 'Wijzigingsdetectie', bron: 's34', punt: 3 }),
  Object.freeze({ nr: 3, wat: 'Versiebeheer', bron: 's35', punt: 3 }),
  Object.freeze({ nr: 4, wat: 'Validatie', bron: 's34', punt: 4 }),
  Object.freeze({ nr: 5, wat: 'Cache-invalidatie', bron: 's35', punt: 5 }),
  Object.freeze({ nr: 6, wat: 'Herberekening', bron: 's34', punt: 6 }),
  Object.freeze({ nr: 7, wat: 'Afhankelijke rapportages', bron: 's34', punt: 7 }),
  Object.freeze({ nr: 8, wat: 'SEO-publicatiekandidaten', bron: 's34', punt: 8 }),
  Object.freeze({ nr: 9, wat: 'Authority-producten', bron: 's34', punt: 9 }),
  Object.freeze({ nr: 10, wat: 'Dashboardstatus', bron: 's34', punt: 10 }),
  Object.freeze({ nr: 11, wat: 'Foutafhandeling', bron: 's34', punt: 11 }),
  Object.freeze({ nr: 12, wat: 'Retries', bron: 's34', punt: 12 }),
  /* MONITORING IS HET ENIGE ONDERDEEL VAN §10 ZONDER PUNT IN EEN ACCEPTATIE.
     Gemeten op 5 december 2026: §34 heeft dertien punten en geen daarvan gaat
     over monitoring; §35 heeft dertien regels en geen daarvan gaat over
     monitoring. `monitoring.mjs` ernaast is daarvoor gebouwd; staat die laag er
     niet, dan hoort dit onderdeel op NIET GEMETEN te blijven staan en niet mee
     te liften op "foutafhandeling". */
  Object.freeze({ nr: 13, wat: 'Monitoring', bron: 'monitoring', punt: null }),
  Object.freeze({ nr: 14, wat: 'Herstel na onderbreking', bron: 's34', punt: 13 }),
]);

/**
 * De veertien onderdelen van §10 met hun gemeten stand.
 *
 * @param {object[]} opties.s34  de punten van `cli.mjs acceptatie` (§34)
 * @param {object[]} opties.s35  de punten van `scripts/qa/acceptatie-35.mjs`
 * @param {boolean|null} opties.monitoring  de uitslag van de monitoringlaag
 */
export function veertien({ s34 = null, s35 = null, monitoring = null } = {}) {
  const zoek = (lijst, nr) => (lijst || []).find((p) => Number(p.nr ?? p.punt) === nr) || null;
  const rijen = VEERTIEN.map((v) => {
    if (v.bron === 'monitoring') {
      return {
        ...v,
        draait: monitoring === null ? null : Boolean(monitoring),
        waar: monitoring === null
          ? 'geen vindplaats: §34 en §35 hebben hier geen punt en de monitoringlaag is niet meegegeven'
          : 'scripts/sync/scheduler/monitoring.mjs',
      };
    }
    const lijst = v.bron === 's34' ? s34 : s35;
    if (!lijst) return { ...v, draait: null, waar: `${v.bron} punt ${v.punt} — niet meegegeven aan deze meting` };
    const p = zoek(lijst, v.punt);
    if (!p) return { ...v, draait: null, waar: `${v.bron} punt ${v.punt} — niet gevonden in de meegegeven uitslag` };
    /* DE STAND KOMT UIT DE UITSLAG EN NIET UIT EEN VERWACHTING. §34 draagt
       `stand` ('DRAAIT'), §35 draagt `toestand`. Alles wat niet letterlijk
       DRAAIT is, is hier niet true — ook niet "bijna". */
    const s = String(p.stand ?? p.toestand ?? '');
    return { ...v, draait: s === 'DRAAIT' ? true : (s ? false : null), waar: `${v.bron} punt ${v.punt}: ${p.wat || p.titel || ''}`.trim() };
  });
  return {
    onderdelen: rijen.length,
    draait: rijen.filter((r) => r.draait === true).length,
    draait_niet: rijen.filter((r) => r.draait === false).length,
    niet_gemeten: rijen.filter((r) => r.draait === null).length,
    alles_draait: rijen.every((r) => r.draait === true),
    rijen,
  };
}
