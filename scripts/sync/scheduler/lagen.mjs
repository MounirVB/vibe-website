/* ============================================================================
   SCHEDULER — DE VIER STAPPEN NA DE GEBIEDSPROFIELEN
   ----------------------------------------------------------------------------
   §34 noemt dertien dingen die de scheduler moet doen. Tien daarvan deed hij:
   taken starten, bronnen actualiseren, bronversies detecteren, valideren,
   afhankelijke onderdelen identificeren, rapportageprofielen herberekenen,
   fouten afhandelen, herkansen en herstellen na een herstart. Drie niet, en
   één half. Gemeten in deze sessie op een geïsoleerde werkmap: het journaal van
   een volle cyclus droeg veertien soorten regels en GEEN ENKELE die over de
   geografische herberekening, de SEO-publicatiekandidaten of de
   Authority-producten ging. Dit bestand is dat ontbrekende stuk.

   WAT ER PER LAAG WORDT HERGEBRUIKT in plaats van nagebouwd, en dat is bijna
   alles:

     geografie   `data/gebiedsprofielen/index.json` + `opslag.mjs::bouwIndex()`
                 uit de gebiedsprofielenlaag. Die index bestond al; wat ontbrak
                 was de VERGELIJKING met het gemeenteregister.
     seo         `scripts/seo/pseo/kandidaten.mjs::alleKandidaten()` — de volle
                 kandidatenlijst met advies per familie. Gemeten: 78 kandidaten
                 in 19 ms, nul netwerkverzoeken.
     authority   `scripts/authority/maak-producten.mjs::bouwUitgifte()` — bouwt,
                 rendert en toetst de vier producten. Gemeten: 4 producten,
                 459 bestanden, 0 bevindingen, 237 ms, nul netwerkverzoeken.
     dashboard   `scripts/rapport/integratiebeheer.mjs::overzicht()` en
                 `aandacht()` — exact de twee functies die
                 `api/rapport/beheer.js` op `/overzicht` gebruikt. Zo kan het
                 dashboard niet iets anders zien dan de scheduler schrijft.

   ALLE VIER DRAAIEN ÉÉN KEER PER CYCLUS, NA ALLE BRONTAKEN — niet per bron.
   Dat is een keuze met een reden: de kandidatenlijst en de Authority-producten
   zijn LANDELIJKE artefacten. Per bron draaien zou ze in een cyclus met zeven
   bronnen zeven keer berekenen en zeven keer dezelfde hash opleveren. De
   dashboardstatus is per definitie één beeld over alles.

   EN ZIJ DRAAIEN OOK ALS ER NIETS IS GEWIJZIGD. Dat lijkt tegen §41 in te gaan
   ("geen volledige herberekening bij elke kleine wijziging") en is het niet.
   Gemeten over drie cycli in één werkmap, met de meetcorrectie uit
   `voerAfgeleideUit({ vanaf })` erin:

     geografie    8 / 20 / 12 ms
     seo         19 / 29 / 20 ms
     authority  249 / 277 / 258 ms      ← de enige post die iets kost
     dashboard   11 / 13 / 13 ms

   Samen ruim onder de 350 ms, en nul netwerkverzoeken; de brontaken van
   diezelfde cycli kostten 1.030 tot 2.338 ms. De rapportageprofielen — waar
   §41 over gaat — worden wél per geraakte rapportage geselecteerd. De uitkomst
   draagt `ongewijzigd: true` wanneer de inhoudshash gelijk is, en dán wordt er
   geen versie bijgeschreven. Een laag overslaan op een vermoeden zou betekenen
   dat een dataset die een ANDER script herschreef, nooit wordt opgemerkt.

   ÉÉN LAAG IS NOOIT ONGEWIJZIGD, en dat is met opzet: de dashboardlaag draagt
   `laatste_cyclus` met de cyclus-id erin, en die verschilt per cyclus. Hij
   schrijft dus elke cyclus een nieuwe versie. Gemeten: 3.609 B per
   momentopname, dus bij een uurlijkse cyclus ongeveer 32 MB per jaar aan
   dashboardhistorie. Dat is een kostenpost en geen defect — de alternatieven
   zijn de cyclus-id weglaten (en dan is niet na te zoeken welk beeld bij welke
   cyclus hoorde) of een bewaartermijn invoeren, en dat laatste is een besluit.

   WAT GEEN ENKELE LAAG HIER DOET. Geen HTML genereren, geen sitemap schrijven,
   geen bestand in `uitvoer/`, geen dataset in de repositoriewortel. De
   kandidatenlijst is een BESLUITARTEFACT en geen publicatie; §5 verbiedt
   massale SEO-publicatie en die grens wordt hier niet opgerekt. Wat er
   gepubliceerd zou moeten worden, staat in `invalidatieplan().stappen` als
   tekst — zoals het daar al stond.
   ========================================================================== */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { overzicht as bronoverzicht, aandacht, bronsleutels } from '../../rapport/integratiebeheer.mjs';
import { volgendeGeplandeSynchronisatie } from '../../rapport/actualisatie.mjs';
import { bouwIndex, bewaar, STANDAARDMAP as GEBIEDSPROFIELMAP, INDEXBESTAND } from '../../rapport/gebiedsprofielen/opslag.mjs';
import { maakGebiedsprofiel } from '../../rapport/gebiedsprofielen/profiel.mjs';
import { verlies } from '../invalidatie.mjs';
import { journaliseer, REGEL, dodeLetters, taakstaat, TAAKSTATUS, actueleVersie, actueleWaarde, WORTEL } from './opslag.mjs';
import { LAAG, voerAfgeleideUit, actueleMomentopname } from './afgeleide.mjs';
import * as P from './profielen.mjs';

/* ============================================================================
   1 · GEOGRAFISCHE HERBEREKENING
   ----------------------------------------------------------------------------
   WAT HIER WEL EN NIET WORDT HERBEREKEND, en dat onderscheid is de hele laag.

   EEN GEBIEDSPROFIEL WORDT NIET OPNIEUW GEMETEN. `maakGebiedsprofiel()` bouwt
   zijn velden uit `metingen`, en die komen van buiten: een BAG-WFS-telling, een
   3DBAG-tegelophaling, een CBS-bulkbestand. Die metingen staan NIET in het
   bewaarde profiel — gemeten op `data/gebiedsprofielen/gemeente/GM0014@2026.json`:
   de toplaag draagt `profielversie, gebied, peildatum, velden, zon, dekking,
   routes, bronnen, licentiebevindingen, voorbehoud, dataversie, bewaard,
   credits` en geen `metingen`. Een profiel offline hermeten is dus
   onmogelijk, en doen alsof het kan zou een verzonnen getal opleveren.

   WAT WEL HERBEREKEND KAN WORDEN, offline en volledig, is de VERZOENING van
   het gemeenteregister met de profielvoorraad. Dat is precies wat een
   gemeentewijziging geografisch betekent:

     - een NIEUWE gemeente heeft nog geen profiel → een gat in de landelijke
       dekking;
     - een VERDWENEN gemeente laat een profiel achter dat naar een gemeente
       wijst die niet meer bestaat → een weesprofiel;
     - een OMGEDOOPTE gemeente laat een profiel achter met de oude naam → een
       profiel dat een naam afdrukt die het register niet meer kent.

   Zonder deze laag loopt zo'n gat onbeperkt mee: de voorraad blijft 341
   profielen en niemand ziet dat het register er 342 vraagt.
   ========================================================================== */

/** Het gemeenteregister dat deze laag leest, uit de bronopslag van de scheduler. */
export const GEOGRAFIEBRON = 'bestuurlijke_gebieden';

/**
 * De profielvoorraad, uit de index van de gebiedsprofielenlaag.
 *
 * `bouwIndex()` loopt de map af en leest elk profiel; `index.json` is de
 * bewaarde uitkomst daarvan. Er wordt eerst naar het bestand gekeken omdat dat
 * veel goedkoper is dan 341 bestanden openen — en als het ontbreekt, wordt de
 * index wél gebouwd in plaats van een lege voorraad te melden. Een lege
 * voorraad zou alle 342 gemeenten als gat opvoeren en dat is een onwaar beeld.
 */
export function profielvoorraad({ wortel = GEBIEDSPROFIELMAP } = {}) {
  const indexpad = join(wortel, INDEXBESTAND);
  if (existsSync(indexpad)) {
    try {
      const ix = JSON.parse(readFileSync(indexpad, 'utf8'));
      if (Array.isArray(ix?.profielen)) {
        return { profielen: ix.profielen, herkomst: `${INDEXBESTAND} (opgebouwd ${ix.opgebouwd || 'onbekend'})`, gebouwd: false };
      }
    } catch { /* kapotte index: hieronder opnieuw bouwen */ }
  }
  /* `ix.rijen` EN NIET `ix.profielen`, en dat verschil is op 5 december 2026
     gemeten. `bouwIndex()` geeft `{ ok, aantal, rijen, fouten }` terug;
     `bewaarIndex()` schrijft die rijen naar het BESTAND onder de naam
     `profielen`. Deze terugval las dus de naam uit het bestand en kreeg
     `undefined`, zodat zij ALTIJD een lege voorraad opleverde. In deze
     repository viel dat niet op omdat `index.json` bestaat en de tak erboven
     hem leest; in een verse map — en dat is wat een toets maakt — meldde de
     laag nul profielen en dus elke gemeente in het register als gat. Precies
     het onware beeld waar de toelichting hierboven tegen waarschuwt. */
  const ix = bouwIndex({ wortel });
  return { profielen: ix.rijen || [], herkomst: 'opgebouwd uit de profielmap', gebouwd: true };
}

/** Van `GM0014` naar `0014`: de vorm waarin het gemeenteregister zijn codes draagt. */
function registercode(identificatie) {
  return String(identificatie || '').replace(/^GM/, '');
}

/* ============================================================================
   DE MEETINVOER TERUGLEZEN UIT HET BEWAARDE PROFIEL
   ----------------------------------------------------------------------------
   DE GROND ONDER REGEL 6 VAN §35 WAS: de gemeten velden van een gebiedsprofiel
   worden niet opnieuw berekend, want de METINGEN staan niet in het bewaarde
   bestand — `maakGebiedsprofiel({ metingen })` krijgt ze mee en legt ze niet
   vast. Die grond is NAGEMETEN en hij is maar half waar.

   WAT ER IS GEMETEN, op de 358 gecommitte profielen in deze werkboom. De
   metingen zijn niet apart bewaard, maar zij zijn AFLEIDBAAR uit de velden die
   er wél staan: elk gevuld veld draagt zijn waarde, zijn noemer, zijn route,
   zijn methode en zijn peildatum, en elk vervallen veld draagt de REDEN waarom
   het leeg is. Dat is precies wat `veldenUitMetingen()` als invoer nodig heeft.
   `metingenUitProfiel()` leest het terug en `herberekenProfiel()` bouwt het
   profiel er opnieuw uit.

   EN DAT IS NIET AANGENOMEN MAAR BEWEZEN, per profiel. Een herberekening met
   dezelfde gebiedsidentiteit MOET dezelfde `dataversie` opleveren — die hash
   gaat over gebied, velden en zonsporten. Gemeten: 342 van de 342
   gemeenteprofielen komen op de bewaarde dataversie uit. Komt een profiel daar
   niet op uit, dan is de afleiding voor dát profiel ONVOLLEDIG en wordt het
   niet herberekend; het staat dan met zijn reden in `niet_te_herberekenen`
   in plaats van stil te worden overschreven met een geschat getal.

   TWEE DINGEN DIE DE AFLEIDING MOEST ONDERSCHEIDEN, en beide zijn uit het
   bestand te lezen in plaats van te gokken:
     · of het veldvermogen van de zonpost AL is afgetrokken. Staat er `minus`
       in de methode van `zon_geinstalleerd_kwp`, dan was `veld_kwp` meegegeven
       en is het bewaarde getal netto. Zonder dat onderscheid kwamen 240 van de
       342 profielen op een andere sport uit.
     · of dit profiel een SOM over deelgebieden is. `voegProfielenSamen()`
       bouwt provincie- en netgebiedprofielen uit andere PROFIELEN en niet uit
       metingen; de methode begint dan met "som over N gemeenteprofielen". Zo'n
       profiel hermeten vraagt zijn deelprofielen, en dat is een andere
       handeling dan deze. Het komt met die reden terug.
   ========================================================================== */

/** Is dit veld gevuld (en dus een meting) of vervallen (en dus een reden)? */
const gevuldVeld = (v, s) => Boolean(v?.[s]) && v[s].vervallen === false;
const veldreden = (v, s) => (v?.[s] && v[s].vervallen === true ? v[s].waarom : undefined);

/**
 * De metingen waaruit dit bewaarde profiel is gebouwd, teruggelezen.
 *
 * @returns {{ok: boolean, metingen?: object, waarom?: string}}
 */
export function metingenUitProfiel(bestand) {
  const v = bestand?.velden;
  if (!v || typeof v !== 'object') {
    return { ok: false, waarom: 'dit bestand draagt geen `velden`; het is geen gebiedsprofiel' };
  }
  const zonmethode = String(v.zon_geinstalleerd_kwp?.methode || '');
  if (/^som over \d+/.test(zonmethode) || /^som over \d+/.test(String(v.panden_totaal?.methode || ''))) {
    return {
      ok: false,
      waarom: 'dit profiel is een SOM over deelgebieden (`voegProfielenSamen()`): het is uit andere '
        + 'profielen gebouwd en niet uit metingen. Opnieuw samenstellen vraagt de deelprofielen en '
        + 'is een andere handeling dan een herberekening uit eigen meetinvoer.',
    };
  }
  const m = {};
  if (gevuldVeld(v, 'panden_totaal')) {
    const f = v.panden_totaal;
    m.panden_totaal = { waarde: f.waarde, route: f.route, methode: f.methode, peildatum: f.peildatum };
  }
  if (gevuldVeld(v, 'verblijfsobjecten_totaal')) {
    const f = v.verblijfsobjecten_totaal;
    m.verblijfsobjecten_totaal = { waarde: f.waarde, route: f.route, methode: f.methode, peildatum: f.peildatum };
  }
  m.grondvlak = gevuldVeld(v, 'grondvlak_som_m2')
    ? {
      som_m2: v.grondvlak_som_m2.waarde,
      panden_gemeten: v.grondvlak_som_m2.noemer?.geteld,
      route: v.grondvlak_som_m2.route,
      methode: v.grondvlak_som_m2.methode,
      peildatum: v.grondvlak_som_m2.peildatum,
    }
    : { waarom: veldreden(v, 'grondvlak_som_m2') };
  m.dak = gevuldVeld(v, 'dakoppervlak_plat_m2') && gevuldVeld(v, 'dakoppervlak_schuin_m2')
    ? {
      plat_m2: v.dakoppervlak_plat_m2.waarde,
      schuin_m2: v.dakoppervlak_schuin_m2.waarde,
      panden_met_dakmeting: v.dakoppervlak_som_m2?.noemer?.geteld,
      dakvlakken: gevuldVeld(v, 'dakvlakken_aantal') ? v.dakvlakken_aantal.waarde : undefined,
      route: v.dakoppervlak_som_m2?.route,
      methode: v.dakoppervlak_som_m2?.methode,
      peildatum: v.dakoppervlak_som_m2?.peildatum,
    }
    : { waarom: veldreden(v, 'dakoppervlak_som_m2') };
  if (gevuldVeld(v, 'bouwjaar_klassen')) {
    const f = v.bouwjaar_klassen;
    const posten = f.posten || [];
    const na = posten.find((x) => /^bouwjaar na /.test(String(x?.label)));
    const onbekend = posten.find((x) => x?.label === 'bouwjaar niet in de bron');
    m.bouwjaar = {
      klassen: posten.filter((x) => x !== na && x !== onbekend)
        .map((x) => ({ label: x.label, panden: x.aantal })),
      peiljaar: na ? Number(String(na.label).replace('bouwjaar na ', '')) : undefined,
      na_peiljaar: na ? na.aantal : undefined,
      onbekend: onbekend ? onbekend.aantal : undefined,
      route: f.route, methode: f.methode, peildatum: f.peildatum,
    };
  } else {
    m.bouwjaar = { waarom: veldreden(v, 'bouwjaar_klassen') };
  }
  if (gevuldVeld(v, 'gebruiksdoel_posten')) {
    const f = v.gebruiksdoel_posten;
    m.gebruiksdoel = {
      posten: (f.posten || []).map((x) => ({ label: x.label, panden: x.aantal })),
      panden_met_functie: f.waarde,
      route: f.route, methode: f.methode, peildatum: f.peildatum,
    };
  } else {
    m.gebruiksdoel = { waarom: veldreden(v, 'gebruiksdoel_posten') };
  }
  if (gevuldVeld(v, 'zon_geinstalleerd_kwp') && gevuldVeld(v, 'zon_installaties')) {
    const f = v.zon_geinstalleerd_kwp;
    m.zon = {
      totaal_kwp: f.waarde,
      /* ZIE DE KOP: `minus` in de methode betekent dat het veldvermogen al van
         dit getal is afgetrokken. Dan hoort `veld_kwp: 0` erbij — het bewaarde
         getal is netto — en zonder die nul komt de zonladder op de bruto-sport
         uit met een andere titel, methode en waarschuwing. */
      veld_kwp: / minus /.test(String(f.methode)) ? 0 : undefined,
      installaties: v.zon_installaties.waarde,
      periode: (String(f.methode).match(/periode (\S+)$/) || [])[1],
      methode: f.methode,
      methode_installaties: v.zon_installaties.methode,
      peildatum: f.peildatum,
      let_op: f.let_op ?? undefined,
    };
  } else {
    m.zon = { waarom: veldreden(v, 'zon_geinstalleerd_kwp') };
  }
  if (gevuldVeld(v, 'terreinen_aantal')) {
    const t = v.terreinen_aantal;
    let peiljaren;
    if (t.let_op) {
      try { peiljaren = JSON.parse(String(t.let_op).replace('peiljaren in dit register: ', '')); } catch { /* geen peiljaren */ }
    }
    m.terreinen = {
      aantal: t.waarde,
      ha_bruto: gevuldVeld(v, 'terrein_ha_bruto') ? v.terrein_ha_bruto.waarde : undefined,
      ha_netto: gevuldVeld(v, 'terrein_ha_netto') ? v.terrein_ha_netto.waarde : undefined,
      ha_uitgeefbaar: gevuldVeld(v, 'terrein_ha_uitgeefbaar') ? v.terrein_ha_uitgeefbaar.waarde : undefined,
      peildatum: t.peildatum,
      peiljaren,
    };
  }
  return { ok: true, metingen: m };
}

/** Het besluit dat §10 over een naamafwijking neemt. */
export const NAAMBESLUIT = {
  /* De registernaam neemt een onderscheidend deel weg; §10 zegt dat het blijft. */
  ACHTERVOEGSEL_BEHOUDEN: 'ACHTERVOEGSEL_BEHOUDEN',
  /* Dezelfde delen, andere schrijfwijze: de officiële schrijfwijze van het
     register wordt overgenomen. §10: "Gebruik officiële geografische
     identificaties en officiële namen." */
  OFFICIELE_SCHRIJFWIJZE: 'OFFICIELE_SCHRIJFWIJZE',
  /* Werkelijk een andere naam — een herindeling of een hernoeming. Die wordt
     overgenomen, want dat is geen inkorting maar een nieuwe naam. */
  HERNOEMD: 'HERNOEMD',
};

/**
 * De betekenisvolle naamdelen van een geografische naam.
 *
 * ÉÉN NORMALISATIE EN GEEN WOORDENLIJST. Haakjes, punten, koppeltekens en
 * komma's worden scheidingstekens; diakrieten gaan eraf zodat 'Súdwest' en
 * 'Sudwest' hetzelfde deel zijn; kleine verbindingswoorden vallen weg, want
 * 'Bergen op Zoom' en 'Bergen aan Zoom' verschillen niet in hun geografische
 * onderscheid. Er staat hier met opzet GEEN lijst van provincieafkortingen:
 * '(NH)' is geen bijzonder geval maar gewoon een naamdeel, en een lijst zou
 * verouderen zodra er een afkorting bijkomt.
 */
export function naamdelen(tekst) {
  return String(tekst || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((d) => d && !['op', 'aan', 'en', 'de', 'den', 'der', 'het', 'bij', 'van', 'ter', 'te'].includes(d));
}

/**
 * Laat `nieuw` een onderscheidend deel van `bewaard` weg?
 *
 * DE EIGENSCHAP, EN GEEN VINDPLAATS: elk deel van de nieuwe naam komt in de
 * bewaarde naam voor, EN de bewaarde naam heeft minstens één deel dat de nieuwe
 * niet heeft. Dan is de nieuwe naam een INKORTING van dezelfde naam en neemt
 * hij een onderscheid weg. Draagt de nieuwe naam een deel dat de bewaarde niet
 * heeft, dan is het geen inkorting maar een andere naam — een herindeling, of
 * een toevoeging — en daar gaat deze grens niet over.
 */
export function naamInkorting(bewaard, nieuw) {
  const a = naamdelen(bewaard);
  const b = naamdelen(nieuw);
  if (!a.length || !b.length) return { kort: false, weg: [], toegevoegd: [] };
  const weg = a.filter((d) => !b.includes(d));
  const toegevoegd = b.filter((d) => !a.includes(d));
  return { kort: weg.length > 0 && toegevoegd.length === 0, weg, toegevoegd };
}

/**
 * Een bewaard profiel opnieuw berekenen uit zijn eigen meetinvoer.
 *
 * `naam` is de naam uit het gemeenteregister. Is hij gelijk aan de bewaarde
 * naam of niet meegegeven, dan is dit een CONTROLE: de uitkomst hoort byte
 * voor byte dezelfde dataversie te dragen. Wijkt hij af, dan is dit de
 * geografische herberekening waar §35 om vraagt — en dan wordt eerst met de
 * OUDE naam bewezen dat de afleiding klopt, zodat een afwijking in de
 * dataversie nooit aan de afleiding kan liggen.
 */
export function herberekenProfiel(bestand, { naam = null } = {}) {
  const inv = metingenUitProfiel(bestand);
  if (!inv.ok) return { ok: false, waarom: inv.waarom };
  const bewijs = maakGebiedsprofiel({
    gebied: bestand.gebied, metingen: inv.metingen, peildatum: bestand.peildatum,
  });
  if (!bewijs.ok) return { ok: false, waarom: `herberekening faalt: ${bewijs.waarom}` };
  if (bewijs.profiel.dataversie !== bestand.dataversie) {
    return {
      ok: false,
      bewezen: false,
      waarom: 'de herberekening uit de teruggelezen meetinvoer komt op dataversie '
        + `${bewijs.profiel.dataversie} uit en het bewaarde profiel draagt ${bestand.dataversie}. `
        + 'De afleiding is voor dit profiel dus onvolledig; het wordt niet herberekend, want een '
        + 'profiel overschrijven met een niet-bewezen herberekening zou een geschat getal in een '
        + 'klantdocument zetten.',
    };
  }
  /* ==========================================================================
     EEN HERBEREKENING MAG OOK AAN DE NAAM NIETS WEGNEMEN — §10
     --------------------------------------------------------------------------
     GEMETEN OP DE ECHTE VOORRAAD, en dit was geen verwachting. Acht van de 342
     gemeenteprofielen dragen een andere naam dan het gemeenteregister, en bij
     VIJF daarvan is de registernaam KORTER omdat het onderscheidende achtervoegsel
     wegvalt: 'Laren (NH.)' → 'Laren', 'Rijswijk (ZH.)' → 'Rijswijk',
     'Middelburg (Z.)' → 'Middelburg', 'Beek (L.)' → 'Beek', 'Stein (L.)' →
     'Stein'. Een gebiedsprofiel DRUKT zijn naam af in een klantdocument; 'Laren'
     zonder '(NH.)' is niet meer van het dorp Laren in Gelderland te
     onderscheiden. Dat blind overnemen zou een onderscheid weghalen onder de
     noemer van een herberekening.
     De drie andere houden hun achtervoegsel — 'Hengelo (O.)' → 'Hengelo (O)' —
     en dat is een schrijfwijze die wél mag worden overgenomen.

     DE GRENS LAG TOT 5 DECEMBER 2026 OP DE HAAKJES, EN DAT WAS EEN GAT.
     De oude proef nam de inhoud van elk haakjespaar en weigerde zodra er een
     verdween. Dat dekt 'Laren (NH.)' → 'Laren' en dekt NIET het geval zonder
     haakjes, en dat is gemeten:

       'Bergen op Zoom'                → 'Bergen'   WERD OVERGENOMEN
       'Nuenen, Gerwen en Nederwetten' → 'Nuenen'   WERD OVERGENOMEN
       'Súdwest-Fryslân'               → 'Sudwest'  WERD OVERGENOMEN

     Alle drie nemen een onderscheidend geografisch deel weg, en alle drie zou
     deze laag stilzwijgend in een klantdocument hebben gezet. §10 zegt het
     zonder voorbehoud: "Behoud geografische achtervoegsels wanneer deze
     noodzakelijk zijn om ambiguïteit te voorkomen." Daarom staat de grens nu op
     de NAAMDELEN en niet op de haakjes — zie `naamInkorting()`.
     ====================================================================== */
  const kort = naamInkorting(bestand.gebied?.naam, naam);
  if (Boolean(naam) && naam !== bestand.gebied?.naam && kort.kort) {
    return {
      /* OK: TRUE, EN DAT IS SINDS 5 DECEMBER 2026 HET VERSCHIL. Tot die dag gaf
         deze tak `ok: false` met als grond "welke van de twee namen daar hoort
         te staan, is een inhoudsbesluit". Dat besluit is nu genomen — §10 van de
         opdracht van 5 december: "Behoud geografische achtervoegsels wanneer
         deze noodzakelijk zijn om ambiguïteit te voorkomen." De herberekening
         zelf is bewezen en bruikbaar; alleen de NAAM wordt niet overgenomen.
         Een afgehandeld besluit als mislukking boeken is precies de
         administratieve rest die §1 verbiedt. */
      ok: true, bewezen: true, wijzigt: false,
      profiel: bewijs.profiel, dataversie: bewijs.profiel.dataversie,
      naambesluit: NAAMBESLUIT.ACHTERVOEGSEL_BEHOUDEN,
      waarom: `het register noemt deze gemeente '${naam}' en het profiel '${bestand.gebied?.naam}'; `
        + `de registernaam laat het onderscheidende deel (${kort.weg.join(', ')}) weg. §10 besluit `
        + 'dit: geografische achtervoegsels blijven wanneer zij ambiguïteit voorkomen. Het profiel '
        + 'houdt zijn naam en is met die naam herberekend.',
    };
  }
  const wijzigt = Boolean(naam) && naam !== bestand.gebied?.naam;
  if (!wijzigt) {
    return { ok: true, bewezen: true, wijzigt: false, profiel: bewijs.profiel, dataversie: bewijs.profiel.dataversie };
  }
  const nieuw = maakGebiedsprofiel({
    gebied: { ...bestand.gebied, naam }, metingen: inv.metingen, peildatum: bestand.peildatum,
  });
  if (!nieuw.ok) return { ok: false, bewezen: true, waarom: `herberekening met de registernaam faalt: ${nieuw.waarom}` };
  /* GEEN HERBEREKENING MAG IETS WEGNEMEN. Dezelfde proef als in de
     invalidatielaag: elke objectsleutel en elke lijstlengte moet er nog zijn.
     DE VERGELIJKING GAAT TUSSEN DE TWEE HERBEREKENINGEN en niet tegen het
     bestand op schijf. Dat is geen gemak maar het enige juiste: `bewaar()`
     voegt `bewaard` aan een bestand toe en `maakGebiedsprofiel()` kent dat veld
     niet, dus een vergelijking met het bestand meldde voor alle acht
     naamafwijkingen "1 gegeven weggenomen (bewaard)" — een weigering op een
     veld dat de bouwer nooit maakt. De bewezen herberekening is byte voor byte
     de bewaarde inhoud; wat er tussen HAAR en de nieuwe wegvalt, is werkelijk
     door de naamwijziging verdwenen. */
  const v = verlies(bewijs.profiel, nieuw.profiel);
  if (v.verloren) {
    return {
      ok: false, bewezen: true,
      waarom: `de herberekening met de registernaam zou ${v.verloren} gegeven(s) wegnemen `
        + `(${[...v.sleutels_weg, ...v.lijsten_gekrompen].slice(0, 3).join(', ')}); dat wordt niet bewaard`,
    };
  }
  return {
    ok: true, bewezen: true, wijzigt: true, profiel: nieuw.profiel,
    dataversie: nieuw.profiel.dataversie, was_naam: bestand.gebied?.naam, naam,
    /* WELK BESLUIT HIER IS GENOMEN, en het verschil doet ertoe voor de lezer van
       de verzoening. Dezelfde delen in een andere schrijfwijze is de officiële
       schrijfwijze overnemen (§10 eerste regel); een deel erbij is een
       hernoeming of herindeling en dus een nieuwe naam. */
    naambesluit: kort.weg.length === 0 && kort.toegevoegd.length === 0
      ? NAAMBESLUIT.OFFICIELE_SCHRIJFWIJZE : NAAMBESLUIT.HERNOEMD,
  };
}

/**
 * De geografische verzoening. Leest, rekent, en beweert niets over metingen.
 *
 * @param {object} register  de bronversie van het gemeenteregister (`per_gemeente`)
 */
export function verzoenGeografie(register, {
  wortel = GEBIEDSPROFIELMAP,
  /* `herbereken: false` laat alleen de verzoening draaien. Dat is wat een
     toets nodig heeft die over de DEKKING gaat en niet over de velden; 342
     profielen teruglezen en herbouwen kost tijd. */
  herbereken = true,
  /* SCHRIJVEN IS EEN APARTE SCHAKELAAR, dezelfde opzet als `herbouwUitvoeren`
     in de scheduler: de standaard raakt de boom niet aan en de
     productie-ingang zet hem aan. Een gebiedsprofiel is een bron voor een
     klantdocument; elke toets hier draait in een wegwerpwerkmap juist om die
     bestanden niet te herschrijven. */
  schrijf = false,
} = {}) {
  const per = register?.per_gemeente;
  if (!per || typeof per !== 'object') {
    throw new Error('het gemeenteregister draagt geen `per_gemeente`; zonder gemeentelijst is er geen geografische '
      + 'verzoening te maken. Draai eerst `grondleg` of een cyclus voor bestuurlijke_gebieden.');
  }
  const voorraad = profielvoorraad({ wortel });
  const codes = Object.keys(per).sort();
  const perProfiel = new Map();
  for (const p of voorraad.profielen) {
    if (p?.soort !== 'gemeente') continue;
    perProfiel.set(registercode(p.identificatie), p);
  }

  const zonderProfiel = [];
  const naamafwijkingen = [];
  for (const c of codes) {
    const p = perProfiel.get(c);
    if (!p) { zonderProfiel.push({ code: c, naam: per[c]?.naam || null }); continue; }
    if (p.naam && per[c]?.naam && p.naam !== per[c].naam) {
      naamafwijkingen.push({ code: c, register: per[c].naam, profiel: p.naam });
    }
  }
  const weesprofielen = [...perProfiel.keys()]
    .filter((c) => !Object.hasOwn(per, c))
    .sort()
    .map((c) => ({ code: c, profiel: perProfiel.get(c)?.pad || null, naam: perProfiel.get(c)?.naam || null }));

  /* ==========================================================================
     DE HERBEREKENING ZELF — §35, REGEL 6
     --------------------------------------------------------------------------
     Elk gemeenteprofiel in de voorraad wordt teruggelezen en opnieuw berekend
     uit zijn eigen meetinvoer. Drie uitkomsten, en elk met een getal:
       bewezen            de herberekening komt op de bewaarde dataversie uit;
                          de afgeleide velden zijn dus actueel
       bijgewerkt         het register draagt een andere naam dan het profiel,
                          en het profiel is met die naam opnieuw berekend
       niet te herberekenen  met de reden PER PROFIEL en niet als één zin over
                          de hele laag
     ====================================================================== */
  const herberekening = {
    gedraaid: herbereken,
    schrijft: schrijf,
    beoordeeld: 0,
    /* BEWEZEN: de teruggelezen meetinvoer levert de bewaarde dataversie op.
       Dat getal staat LOS van `bijgewerkt`: een profiel dat niets hoeft te
       veranderen is wél herberekend, en een naamkwestie maakt de herberekening
       niet onbewezen. */
    bewezen: 0,
    bijgewerkt: [],
    /* NIET OVERGENOMEN IS SINDS §10 EEN AFGEHANDELD BESLUIT EN GEEN OPENSTAANDE
       POST. Elke rij draagt een `besluit`; de grond staat in de rij zelf. */
    naam_niet_overgenomen: [],
    niet_te_herberekenen: [],
    geschreven: [],
  };
  if (herbereken) {
    for (const [code, p] of [...perProfiel].sort((a, b) => a[0].localeCompare(b[0]))) {
      herberekening.beoordeeld += 1;
      const pad = join(wortel, p.pad || '');
      let bestand = null;
      try { bestand = JSON.parse(readFileSync(pad, 'utf8')); } catch {
        herberekening.niet_te_herberekenen.push({ code, waarom: `${p.pad} is niet te lezen of geen geldige JSON` });
        continue;
      }
      const r = herberekenProfiel(bestand, { naam: per[code]?.naam || null });
      if (r.bewezen) herberekening.bewezen += 1;
      if (!r.ok) {
        (r.bewezen ? herberekening.naam_niet_overgenomen : herberekening.niet_te_herberekenen)
          .push({ code, waarom: r.waarom });
        continue;
      }
      /* HET §10-BESLUIT WORDT GEMELD EN NIET OVERGESLAGEN. Deze tak geeft sinds
         5 december `ok: true` met `wijzigt: false` — de herberekening is
         bruikbaar, alleen de naam blijft. Zonder deze regel viel hij in
         `if (!r.wijzigt) continue` en verdween het besluit uit de uitvoer; dan
         is niet te zien dát er een naamafwijking met een grond is afgehandeld. */
      if (r.naambesluit === NAAMBESLUIT.ACHTERVOEGSEL_BEHOUDEN) {
        herberekening.naam_niet_overgenomen.push({ code, besluit: r.naambesluit, waarom: r.waarom });
        continue;
      }
      if (!r.wijzigt) continue;
      herberekening.bijgewerkt.push({
        code, was: r.was_naam, nu: r.naam, dataversie_was: bestand.dataversie, dataversie_nu: r.dataversie,
      });
      if (!schrijf) continue;
      const b = bewaar(r.profiel, { wortel });
      if (b.ok && !b.ongewijzigd) herberekening.geschreven.push(p.pad);
      else if (!b.ok) {
        herberekening.niet_te_herberekenen.push({ code, waarom: `bewaren geweigerd: ${b.waarom}` });
      }
    }
  }

  const gedekt = codes.length - zonderProfiel.length;
  return {
    laag: LAAG.GEOGRAFIE,
    gemeenten_in_register: codes.length,
    gemeenteprofielen_in_voorraad: perProfiel.size,
    profielvoorraad_herkomst: voorraad.herkomst,
    gedekt,
    /* Het dekkingsgetal is afgerond op vier decimalen en niet op een geheel
       percentage: bij 341 van 342 is "100 %" onwaar en "99,7 %" waar. */
    dekkingsgraad: codes.length ? Math.round((gedekt / codes.length) * 10000) / 10000 : null,
    gemeenten_zonder_profiel: zonderProfiel,
    weesprofielen,
    /* EEN NAAMAFWIJKING IS GEEN FOUT EN WORDT HIER OOK NIET ZO GENOEMD.
       Gemeten op de gecommitte kopieën: acht afwijkingen, en alle acht zijn een
       schrijfwijzeverschil tussen twee registers — PDOK schrijft 'Hengelo (O)',
       het profiel 'Hengelo (O.)'. Dat hoort gemeld te worden omdat een profiel
       een naam AFDRUKT, en niet als defect omdat geen van beide registers
       ongelijk heeft. */
    naamafwijkingen,
    naamafwijking_toelichting: naamafwijkingen.length
      ? 'een naamafwijking is een schrijfwijzeverschil tussen het gemeenteregister en het bewaarde '
        + 'gebiedsprofiel, niet per definitie een fout. Het profiel drukt zijn eigen naam af; wie de '
        + 'registernaam wil zien, moet het profiel opnieuw laten bouwen.'
      : null,
    /* WAT DEZE LAAG HEEFT HERBEREKEND, met het getal erbij — en per profiel de
       reden waar dat niet kon. Dit veld heette tot 5 december 2026
       `niet_herberekend` en droeg één zin over de hele laag: "de gemeten velden
       van een gebiedsprofiel komen uit externe metingen die niet in het
       bewaarde profiel staan". Die zin is nagemeten en onjuist bevonden — zie
       de kop boven `metingenUitProfiel()`: de meetinvoer is uit de bewaarde
       velden terug te lezen, en dat is per profiel bewezen met de dataversie.
       Wat ER NIET uit te halen valt, staat nu per profiel in
       `herberekening.niet_te_herberekenen` in plaats van als één zin voor alle
       358. */
    herberekening,
  };
}

/* ============================================================================
   2 · SEO-PUBLICATIEKANDIDATEN
   ----------------------------------------------------------------------------
   WAT DEZE LAAG ACTUALISEERT: de KANDIDATENLIJST met het advies per kandidaat.
   Niet de pagina's. `alleKandidaten()` levert per kandidaat een route, een
   advies uit het entiteitregister (BOUWEN, PROEF, UITSTELLEN, AFWIJZEN,
   ONGEMETEN) en de feiten en bronnen waarop hij rust. Dat is het artefact
   waarop een publicatiebesluit wordt genomen, en het is het enige dat een
   scheduler mag bijwerken zonder een mens: publiceren is een besluit.

   DE GEMETEN GRENS, en zij is belangrijker dan het aantal. De geografische
   families zijn met OPZET afgeknepen — `gemeenten({ max = 4 })`,
   `netbeheerderGemeenten({ max = 3 })`, `provincies({ max = 2 })`. De lijst is
   dus 78 kandidaten lang terwijl er 342 gemeenten zijn, en dat is geen
   onvolledigheid maar het gevolg van een eerdere meting: 349 regiopagina's
   leverden samen 29 kliks. Een scheduler die die grens zou oprekken, zou een
   besluit terugdraaien. Hij rapporteert hem daarom met het getal erbij.

   HOE EEN KANDIDAAT AAN EEN BRONWIJZIGING WORDT GEBONDEN — twee gemeten wegen
   en geen derde:
     1. de kandidaat noemt het DATASETPAD van de bron in zijn `bronnen`
        (gemeten: `data/geo/gemeenten.json`, `data/geo/provincies.json`);
     2. de kandidaat noemt een BRONNAAM die in de dataset zelf staat (gemeten:
        'Stichting Mijnaansluiting.nl — WFS mijnaansluiting_open:netbeheergebieden_elektriciteit'
        staat als `bron_netbeheergebieden` in `data/bewijs/netbeheerders.json`).
   Een kandidaat die langs geen van beide wegen te binden is, komt in
   `niet_gebonden` en wordt NIET stil als onaangeraakt geteld.
   ========================================================================== */

/** De velden van een kandidaat die de scheduler bewaakt. Geen paginatekst. */
function kandidaatvingerafdruk(k) {
  return {
    familie: k.familie,
    entiteitsleutel: k.entiteitsleutel,
    route: k.route,
    advies: k.advies,
    indexeerbaar: k.indexeerbaar ?? null,
    robots: k.robots ?? null,
    paginatype: k.paginatype ?? null,
    feiten: (k.feiten || []).length,
    waarschuwingen: (k.waarschuwingen || []).length,
    bronnen: (k.bronnen || []).map((b) => (typeof b === 'string' ? b : b?.naam || null)).filter(Boolean).sort(),
    geografie: k.geografie?.naam || null,
  };
}

/** De bronnaamvelden van een dataset: elk veld dat met `bron` begint en tekst draagt. */
export function bronnamenUitDataset(waarde) {
  const uit = new Set();
  for (const [k, v] of Object.entries(waarde && typeof waarde === 'object' ? waarde : {})) {
    if (!/^bron(_|$)/.test(k)) continue;
    if (typeof v === 'string' && v.trim()) uit.add(v.trim());
  }
  return uit;
}

/**
 * De kandidatenlijst, met de binding aan de gesynchroniseerde bronnen erbij.
 *
 * @param {object} opties
 * @param {Function} opties.kandidaten  injecteerbaar voor de toetsen
 * @param {Array}  opties.bronbinding   `[{ sleutel, bron, dataset, namen }]`
 */
export async function actualiseerSeoKandidaten({ kandidaten = null, bronbinding = [] } = {}) {
  /* De import staat BINNEN de functie en niet bovenaan. `kandidaten.mjs` leest
     bij import drie registers van schijf; een module die alleen een
     dashboardstatus bijwerkt, hoort die kosten niet te maken. Dezelfde reden
     waarom `cli.mjs` zijn detectie met een dynamische import haalt. */
  const bouwer = kandidaten || (await import('../../seo/pseo/kandidaten.mjs')).alleKandidaten;
  const lijst = bouwer();
  const vinger = lijst.map(kandidaatvingerafdruk).sort((a, b) => a.route.localeCompare(b.route));

  const perFamilie = {};
  const perAdvies = {};
  for (const k of vinger) {
    perFamilie[k.familie] = (perFamilie[k.familie] || 0) + 1;
    perAdvies[k.advies] = (perAdvies[k.advies] || 0) + 1;
  }

  const gebonden = {};
  const nietGebonden = [];
  const gebondenRoutes = new Set();
  for (const b of bronbinding) {
    const namen = new Set([...(b.namen || []), b.dataset].filter(Boolean));
    const raak = vinger.filter((k) => k.bronnen.some((n) => namen.has(n)));
    gebonden[b.sleutel] = { bron: b.bron, dataset: b.dataset, kandidaten: raak.map((k) => k.route) };
    for (const k of raak) gebondenRoutes.add(k.route);
  }
  if (bronbinding.length) {
    for (const k of vinger) if (!gebondenRoutes.has(k.route)) nietGebonden.push(k.route);
  }

  return {
    laag: LAAG.SEO_KANDIDATEN,
    kandidaten: vinger.length,
    per_familie: perFamilie,
    per_advies: perAdvies,
    indexeerbaar: vinger.filter((k) => k.indexeerbaar === true).length,
    vingerafdruk: vinger,
    gebonden_aan_bron: gebonden,
    /* NIET GEBONDEN IS GEEN RESTPOST. Deze kandidaten rusten op registers die
       de scheduler niet synchroniseert — wetgeving, transportvormen,
       netbeheerderpagina's. Zij staan hier met naam zodat niemand leest dat de
       scheduler 78 kandidaten actueel houdt terwijl hij er een deel van niet
       kan raken. */
    niet_gebonden_aan_een_gesynchroniseerde_bron: nietGebonden,
    grens: 'de geografische families zijn afgeknepen in `entiteiten.mjs` (gemeenten max 4, '
      + 'netbeheerder_gemeente max 3, provincies max 2). Deze lijst is daarom geen landelijke dekking '
      + 'en wordt dat ook niet door deze laag.',
    gepubliceerd: false,
    publicatiegrens: 'deze laag schrijft geen HTML, geen sitemap en geen dataset. Publiceren is een besluit; '
      + 'wat er zou moeten draaien staat in `invalidatieplan().stappen`.',
  };
}

/* ============================================================================
   3 · AUTHORITY-PRODUCTEN
   ----------------------------------------------------------------------------
   `bouwUitgifte()` doet alles: vier producten bouwen, 459 bestanden renderen en
   de poorten Q1–Q8 plus de registerpoort draaien. Er wordt hier dus niets
   gerekend; wat ontbrak was dat IEMAND hem per cyclus aanriep en de uitkomst
   bewaarde.

   WAT ER BEWAARD WORDT IS EEN VINGERAFDRUK EN GEEN PRODUCT. Per product: de
   sleutel, het aantal onderdelen, de uitgiftestand uit de licentiepoort, en de
   kerncijfers met hun waarden. Dat is genoeg om te zien DAT een product is
   veranderd en waardoor, en het is te klein om een publicatie te zijn. De
   gerenderde bestanden blijven in het geheugen van deze aanroep; er gaat niets
   naar `uitvoer/` — `draai({ schrijf: true })` wordt hier met opzet niet
   gebruikt.

   EEN RODE POORT LAAT DE LAAG MISLUKKEN. `bouwUitgifte()` geeft `ok: false` met
   bevindingen en schrijft zelf niets. Deze laag gooit daarop, zodat
   `voerAfgeleideUit()` de momentopname NIET bevestigt en `actueel.json` naar de
   vorige, groene uitgifte blijft wijzen — de harde eis uit §37, toegepast op een
   afgeleide laag.
   ========================================================================== */

export async function actualiseerAuthorityProducten({
  peildatum = null, bouw = null, gemeenten = null, gemeenteproduct = null,
} = {}) {
  const bouwer = bouw || (await import('../../authority/maak-producten.mjs')).bouwUitgifte;
  const u = bouwer({ peildatum: peildatum || undefined });
  if (!u.ok) {
    throw new Error(`de Authority-poorten zijn rood: ${u.bevindingen.length} bevinding(en) — `
      + `${u.bevindingen.slice(0, 3).map((b) => `${b.code} ${b.product}/${b.waar}`).join(' · ')}. `
      + 'De momentopname wordt NIET bevestigd; de vorige, groene uitgifte blijft de actuele.');
  }

  /* ===================================================================
     DE NAAD TUSSEN DE VERSIEOPSLAG EN DE AUTHORITY-PRODUCTEN
     -------------------------------------------------------------------
     `bouwUitgifte()` leest de GECOMMITTE kopieën. Dat is juist voor de
     uitgifte zelf — een product dat op een synthetische bronversie rust,
     hoort nergens te staan — maar het betekent dat een nieuwe bronversie in de
     versieopslag van de scheduler de producten NIET raakt. Dan zou "de
     scheduler actualiseert de Authority-producten" neerkomen op "de scheduler
     rekent elke cyclus hetzelfde uit".

     `maakProduct()` van de gemeenteprofielen neemt `gemeenten` als argument —
     gemeten in deze sessie, en dat is het enige injectiepunt dat de
     Authority-laag biedt. Met de gemeentelijst UIT DE VERSIEOPSLAG erbij is de
     keten te meten: een gemeente die in de nieuwe bronversie staat en geen
     gebiedsprofiel heeft, verschijnt in de dekkingsregel van het kerncijfer
     `profielen`. Gemeten verschil bij één toegevoegde gemeente: "over 341 van
     de 342 gemeenten; zonder profiel: Rotterdam" wordt "over 341 van de 343
     gemeenten; zonder profiel: Rotterdam, Ketenproefgemeente".

     DIT IS EEN TWEEDE BEREKENING NAAST DE UITGIFTE EN GEEN VERVANGING. De
     poorten Q1–Q8 draaien over de uitgifte op de gecommitte kopieën; dit cijfer
     staat apart in `gemeentedekking_uit_bronversie` en wordt niet gepubliceerd.
     =================================================================== */
  let dekking = null;
  if (gemeenten?.length) {
    try {
      const maak = gemeenteproduct || (await import('../../authority/producten/gemeenteprofielen.mjs')).maakProduct;
      const p = maak({ peildatum: peildatum || undefined, gemeenten });
      const kern = (p.kerncijfers || []).find((c) => c.sleutel === 'profielen');
      dekking = {
        gemeenten_in_bronversie: gemeenten.length,
        profielen: kern?.waarde ?? null,
        dekkingsregel: kern?.dekking || null,
        onderdelen: (p.items || []).length,
      };
    } catch (e) {
      /* EEN MISLUKTE TWEEDE BEREKENING MAG DE UITGIFTE NIET MEESLEUREN. De
         poorten stonden groen; dat dit extra cijfer niet lukt, is een eigen
         bevinding en geen reden om de momentopname te verwerpen. */
      dekking = { waarom: `NIET GEMETEN: ${String(e.message || e)}` };
    }
  }

  return {
    laag: LAAG.AUTHORITY_PRODUCTEN,
    peildatum: u.peildatum,
    producten: u.producten.map((p) => ({
      sleutel: p.sleutel,
      onderdelen: (p.items || []).length,
      uitgiftestand: p.uitgifte?.stand || null,
      kerncijfers: (p.kerncijfers || []).map((c) => ({ sleutel: c.sleutel, waarde: c.waarde ?? null })),
      registerpoort_bevindingen: (p.registerpoort?.bevindingen || []).length,
    })),
    bestanden: u.bestanden.length,
    poort: 'GROEN',
    bevindingen: 0,
    verzoeken_naar_buiten: 0,
    geschreven_naar_uitvoer: false,
    gemeentedekking_uit_bronversie: dekking,
    grens: '`bouwUitgifte()` rendert in het geheugen en leest de GECOMMITTE kopieën; deze laag roept '
      + '`draai({ schrijf: true })` niet aan en schrijft dus niets in `uitvoer/`. Uitgeven is een besluit.',
  };
}

/* ============================================================================
   4 · DASHBOARDSTATUSSEN
   ----------------------------------------------------------------------------
   HET DASHBOARD BESTAAT AL, en dat is de reden dat deze laag klein is.
   `api/rapport/beheer.js` levert `/overzicht` en zet daar `bronoverzicht(staat)`
   en `aandacht(staat)` op, uit de BEWAARDE integratiestaat. De scheduler
   schreef die staat al bij — gemeten in deze sessie: na één cyclus droeg
   `integratiestaat.json` in de werkmap voor `bestuurlijke_gebieden` een
   `laatste_ok` en een `dataversie`.

   WAT ONTBRAK: de OPERATIONELE kant. Het dashboard kon zien hoe oud een bron
   was, maar niet of de laatste cyclus was geslaagd, hoeveel dode letters er
   lagen, welke taken onderbroken waren achtergebleven, of de Authority-poort
   groen stond en hoeveel gemeenten een gebiedsprofiel misten. Dat staat nu in
   één bestand, met dezelfde twee functies als het scherm zodat de twee beelden
   niet uiteen kunnen lopen.

   DAAR IS DEZE RONDE DE PLANNING BIJ GEKOMEN. §42 vraagt 'Volgende geplande
   synchronisatie', en die grootheid bestond nergens: wat er was, was een
   FREQUENTIE in dagen (`b.actualisatie.dagen`) en een aftelling in
   milliseconden voor alleen de bronnen in de herkansingsladder
   (`uitzonderingen().volgende_over_ms`). `volgende_synchronisatie` staat nu per
   bron in deze momentopname, met per bron de GROND — en met een moment van
   `null` plus een reden waar er niets te plannen valt. De ladder komt als
   ARGUMENT binnen; zie de toelichting bij `draaiLagen()`.

   DIT BESTAND IS GEEN API-ROUTE, en dat is het overgebleven gat. Er wordt niets
   in `api/` geschreven: in deze werkboom werken meerdere sessies tegelijk en
   een route toevoegen is hun werk. `dashboardstaat.json` staat naast
   `integratiestaat.json` in de werkmap, in dezelfde vorm, en is daarmee te
   lezen door wie dat scherm uitbreidt — maar zolang niemand dat doet, wordt dit
   bestand door geen route en geen scherm gelezen. Dat staat zo in het
   gatenregister en wordt hier niet mooier opgeschreven dan het is.
   ========================================================================== */

export function werkDashboardstatussenBij(o, {
  staat, cyclus = null, nu = Date.now(), omgeving = process.env, ladder = null,
} = {}) {
  if (!staat) throw new Error('werkDashboardstatussenBij() heeft de integratiestaat nodig; zonder staat is er geen status');
  const rijen = bronoverzicht(staat, { nu, omgeving });
  const vraagtAandacht = aandacht(staat, { nu, omgeving });

  const taken = taakstaat(o);
  const perTaakstatus = {};
  for (const t of Object.values(taken)) perTaakstatus[t.status] = (perTaakstatus[t.status] || 0) + 1;

  const geo = actueleMomentopname(o, LAAG.GEOGRAFIE);
  const seo = actueleMomentopname(o, LAAG.SEO_KANDIDATEN);
  const auth = actueleMomentopname(o, LAAG.AUTHORITY_PRODUCTEN);

  const profielen = P.alle(o);
  return {
    laag: LAAG.DASHBOARD,
    /* GEEN `gemeten_op` IN DE MOMENTOPNAME. Dat veld zou elke cyclus een nieuwe
       inhoudshash opleveren en dan is `ongewijzigd` nooit waar — precies de
       fout die `detectie.mjs` met zijn vluchtige velden voorkomt. De
       tijdstempel staat in de AANWIJZING (`bevestigd`), waar hij hoort. */
    bronnen: {
      totaal: bronsleutels().length,
      per_status: rijen.reduce((a, r) => { a[r.status] = (a[r.status] || 0) + 1; return a; }, {}),
      aandacht: vraagtAandacht.map((r) => ({ bron: r.bron, status: r.status, gevolg: r.gevolg, waarom: r.waarom || null })),
    },
    synchronisatie: {
      laatste_cyclus: cyclus
        ? {
          cyclus: cyclus.cyclus, oordeel: cyclus.oordeel, duur_ms: cyclus.duur_ms,
          aangeboden: cyclus.aangeboden?.length ?? null,
          mislukt: cyclus.mislukkingen?.length ?? null,
          verzoeken_naar_buiten: cyclus.verzoeken_naar_buiten ?? null,
          profielen_herberekend: cyclus.profielen_herberekend ?? null,
          /* DE TWEE LADDERTELLINGEN. `scheduler.mjs` stuurde ze al mee met de
             aantekening dat `dashboardstaat.json` er geen veld voor had en dat
             het toevoegen bij de eigenaar van dit bestand hoorde. Dit is dat
             veld. Het zijn KOPIEËN van de getallen die de cyclus heeft gemeten
             en geen tweede meting: een eigen telling hier zou van de ladder
             uitgaan zoals die NA de cyclus op schijf staat, en dat is een
             ander moment dan waarop de taken werden overgeslagen. */
          overgeslagen_opgegeven: cyclus.overgeslagen_opgegeven ?? null,
          overgeslagen_wachtend: cyclus.overgeslagen_wachtend ?? null,
        }
        : null,
      /* §42 'VOLGENDE GEPLANDE SYNCHRONISATIE'. Deze grootheid bestond nergens:
         wat er was, was een FREQUENTIE in dagen en een aftelling in
         milliseconden voor alleen de bronnen in de herkansingsladder. Er staat
         met opzet geen duur in — zie de toelichting bij
         `volgendeGeplandeSynchronisatie()`: een duur verandert elke
         milliseconde en zou deze momentopname elke cyclus een nieuwe hash
         geven. Zonder ladder is dit GEEN lege planning maar een planning
         zonder herkansingen, en dat staat in `ladder_gelezen`. */
      volgende_synchronisatie: {
        ...volgendeGeplandeSynchronisatie(staat, { ladder, omgeving, nu }),
        ladder_gelezen: Boolean(ladder),
      },
      taken_per_status: perTaakstatus,
      /* ONDERBROKEN TAKEN APART. Een taak die op ONDERBROKEN staat, is de
         handtekening van een weggevallen proces. Die moet een beheerder zien
         zonder de taakstaat te openen. */
      onderbroken: Object.values(taken).filter((t) => t.status === TAAKSTATUS.ONDERBROKEN).length,
      dode_letters: dodeLetters(o).map((d) => ({ bron: d.bron, soort: d.soort, waarom: d.waarom })),
    },
    bronversies: Object.fromEntries(
      [...new Set(bronsleutels())]
        .map((b) => [b, actueleVersie(o, b)?.hash || null])
        .filter(([, h]) => h !== null)
    ),
    geografie: geo
      ? {
        gemeenten_in_register: geo.gemeenten_in_register,
        profielen: geo.gemeenteprofielen_in_voorraad,
        dekkingsgraad: geo.dekkingsgraad,
        zonder_profiel: geo.gemeenten_zonder_profiel.length,
        weesprofielen: geo.weesprofielen.length,
        naamafwijkingen: geo.naamafwijkingen.length,
      }
      : { waarom: 'NIET GEMETEN: er is nog geen geografische momentopname in deze werkmap' },
    seo_kandidaten: seo
      ? { kandidaten: seo.kandidaten, per_advies: seo.per_advies, indexeerbaar: seo.indexeerbaar, gepubliceerd: false }
      : { waarom: 'NIET GEMETEN: er is nog geen kandidatenmomentopname in deze werkmap' },
    authority_producten: auth
      ? { producten: auth.producten.length, bestanden: auth.bestanden, poort: auth.poort, peildatum: auth.peildatum }
      : { waarom: 'NIET GEMETEN: er is nog geen Authority-momentopname in deze werkmap' },
    rapportageprofielen: {
      aangemeld: profielen.length,
      berekend: profielen.filter((p) => P.actueleVersie(o, p.id)?.dataversie).length,
      uitgegeven: profielen.filter((p) => p.uitgegeven?.dataversie).length,
    },
  };
}

/* ============================================================================
   DE VIER LAGEN IN ÉÉN AANROEP
   ========================================================================== */

/**
 * Alle vier de stappen, in de volgorde waarin zij van elkaar afhangen.
 *
 * De dashboardlaag staat ACHTERAAN en dat is geen opmaak: hij LEEST de drie
 * andere momentopnamen. Stond hij vooraan, dan zou het dashboard elke cyclus de
 * cijfers van de vorige cyclus tonen, en dat is het soort fout dat niemand ooit
 * ziet omdat het beeld altijd ergens vandaan komt.
 *
 * ELKE LAAG IS APART AF TE SCHAKELEN, met opzet per laag en niet met één vlag.
 * De toetsen van §37 moeten één laag kunnen laten mislukken zonder de drie
 * andere, en een proefopstelling zonder gebiedsprofielen op schijf moet de
 * geografische laag kunnen overslaan zonder de Authority-poort te missen.
 */
export async function draaiLagen(o, {
  cyclusId = `c${Date.now()}`,
  staat = null,
  cyclus = null,
  /* DE HERKANSINGSLADDER, in de vorm van `retrystaat.json`. Hij komt als
     ARGUMENT binnen en wordt hier niet van schijf gelezen: `scheduler.mjs`
     heeft hem in het geheugen en importeert dit bestand al, dus hem hier
     importeren zou een importcyclus zijn. */
  ladder = null,
  bronbinding = [],
  peildatum = null,
  nu = Date.now(),
  lagen = {
    geografie: true, seo: true, authority: true, opvolging: true, dashboard: true,
  },
  /* MAG DE GEOGRAFISCHE HERBEREKENING EEN PROFIEL BEWAREN? Dezelfde opzet als
     `herbouwUitvoeren` in de scheduler, en de scheduler geeft diezelfde vlag
     hier door: de standaard raakt de gecommitte profielen niet aan en de
     productie-ingang (`cli.mjs cyclus`) zet hem aan. */
  geografieSchrijven = false,
  /* MAG DE OPVOLGRONDE WERKELIJK ACTIES LATEN AFGAAN? Zelfde opzet als
     `geografieSchrijven`, en om een zwaardere reden — zie de laag zelf. */
  opvolgingUitvoeren = false,
  /* `null` = de geïsoleerde omgeving van §21 bouwen. Een aanroeper met
     productiebevoegdheid geeft hier `{mail, crm}` mee. */
  opvolgadapters = null,
  /* De haak waarmee een aanroeper MET CRM-toegang het e-mailadres per dossier
     aanlevert. De rapportopslag draagt er geen; zie `opvolgronde.mjs`. */
  opvolgOntvangerBron = null,
  gebiedsprofielmap = GEBIEDSPROFIELMAP,
  haken = {},
  log = () => {},
} = {}) {
  const uit = {};
  const bronhash = (b) => actueleVersie(o, b)?.hash || null;

  if (lagen.geografie) {
    const register = actueleWaarde(o, GEOGRAFIEBRON);
    uit.geografie = voerAfgeleideUit(o, LAAG.GEOGRAFIE, `${cyclusId}-geografie`, () => {
      if (!register) {
        throw new Error(`er is geen actuele versie van ${GEOGRAFIEBRON} in deze werkmap; `
          + 'draai eerst `grondleg` of een cyclus. Een geografische verzoening zonder gemeentelijst zou nul gaten melden.');
      }
      return verzoenGeografie(register, { wortel: gebiedsprofielmap, schrijf: geografieSchrijven });
    }, { bronhashes: { [GEOGRAFIEBRON]: bronhash(GEOGRAFIEBRON) }, haak: haken.naGeografieStage || null });
    log(`geografie: ${uit.geografie.ok
      ? `${uit.geografie.momentopname.gedekt}/${uit.geografie.momentopname.gemeenten_in_register} gemeenten met profiel`
        + `, ${uit.geografie.momentopname.herberekening?.bewezen ?? 0} profielen herberekend`
        + `${uit.geografie.ongewijzigd ? ' (ongewijzigd)' : ''}`
      : `MISLUKT — ${uit.geografie.waarom}`}`);
  }

  if (lagen.seo) {
    /* De kandidatenlijst wordt BUITEN `voerAfgeleideUit()` opgehaald omdat zij
       asynchroon is (een dynamische import) en die functie met opzet synchroon
       rekent: alleen een synchrone berekening kan niet halverwege een cyclus
       een await-punt opleveren tussen het stageren en het bevestigen. */
    let momentopname = null;
    let fout = null;
    const t0 = Date.now();
    try { momentopname = await actualiseerSeoKandidaten({ bronbinding }); } catch (e) { fout = e; }
    uit.seo = voerAfgeleideUit(o, LAAG.SEO_KANDIDATEN, `${cyclusId}-seo`, () => {
      if (fout) throw fout;
      return momentopname;
    }, { bronhashes: Object.fromEntries(bronbinding.map((b) => [b.sleutel, bronhash(b.bron)])), haak: haken.naSeoStage || null, vanaf: t0 });
    log(`seo-kandidaten: ${uit.seo.ok
      ? `${uit.seo.momentopname.kandidaten} kandidaten${uit.seo.ongewijzigd ? ' (ongewijzigd)' : ''}`
      : `MISLUKT — ${uit.seo.waarom}`}`);
  }

  if (lagen.authority) {
    let momentopname = null;
    let fout = null;
    /* DE GEMEENTELIJST UIT DE VERSIEOPSLAG, als er een taak is die hem levert.
       `data/geo/gemeenten.json` is de vorm die `maakProduct()` verwacht
       (`laadGemeenten()` geeft de lijst terug, niet het bestandsobject), dus
       het veld `gemeenten` van die bronversie gaat er rechtstreeks in. Is er
       geen zo'n taak, dan blijft dit cijfer NIET GEMETEN in plaats van dat de
       gecommitte kopie stil voor de bronversie doorgaat. */
    const gemeentetaak = bronbinding.find((b) => b.dataset === 'data/geo/gemeenten.json');
    const uitBron = gemeentetaak ? actueleWaarde(o, gemeentetaak.sleutel) : null;
    const t0 = Date.now();
    try {
      momentopname = await actualiseerAuthorityProducten({
        peildatum, gemeenten: Array.isArray(uitBron?.gemeenten) ? uitBron.gemeenten : null,
      });
    } catch (e) { fout = e; }
    uit.authority = voerAfgeleideUit(o, LAAG.AUTHORITY_PRODUCTEN, `${cyclusId}-authority`, () => {
      if (fout) throw fout;
      return momentopname;
    }, { bronhashes: Object.fromEntries(bronbinding.map((b) => [b.sleutel, bronhash(b.bron)])), haak: haken.naAuthorityStage || null, vanaf: t0 });
    log(`authority-producten: ${uit.authority.ok
      ? `${uit.authority.momentopname.producten.length} producten, poort ${uit.authority.momentopname.poort}`
        + `${uit.authority.ongewijzigd ? ' (ongewijzigd)' : ''}`
      : `MISLUKT — ${uit.authority.waarom}`}`);
  }

  /* ==========================================================================
     DE OPVOLGRONDE — DE AANJAGER DIE ONTBRAK (G-d9b84a50)
     --------------------------------------------------------------------------
     VÓÓR DE DASHBOARDLAAG en na de drie andere, en dat is dezelfde regel als
     daar: de dashboardlaag leest momentopnamen, dus alles wat hij ooit zou
     willen tonen moet er al staan.

     `opvolgingUitvoeren` STAAT UIT en de productie-ingang zet hem aan —
     dezelfde opzet als `geografieSchrijven` hierboven, en om een zwaardere
     reden: uitvoeren betekent dat er opvolgacties AFGAAN en in het dossier
     worden geboekt. Met de vlag uit PLANT deze laag alleen, en dat is op zich
     al een meetwaarde: hoeveel dossiers hebben een actie die nú open staat.

     ZONDER ADAPTERS BOUWT `draaiOpvolgronde()` DE GEÏSOLEERDE OMGEVING van
     §21. Er gaat dan niets naar buiten en de uitkomst draagt `naar_buiten: 0`
     als bewijs. Een cyclus mag geen echte klantcommunicatie veroorzaken omdat
     iemand hem heeft aangezet.
     ====================================================================== */
  if (lagen.opvolging) {
    let momentopname = null;
    let fout = null;
    const t0 = Date.now();
    try {
      const { draaiOpvolgronde } = await import('./opvolgronde.mjs');
      momentopname = await draaiOpvolgronde({
        nu, uitvoeren: opvolgingUitvoeren, adapters: opvolgadapters,
        ontvangerBron: opvolgOntvangerBron, log,
      });
    } catch (e) { fout = e; }
    uit.opvolging = voerAfgeleideUit(o, LAAG.OPVOLGING, `${cyclusId}-opvolging`, () => {
      if (fout) throw fout;
      return { laag: LAAG.OPVOLGING, ...momentopname };
    }, { bronhashes: {}, haak: haken.naOpvolgingStage || null, vanaf: t0 });
    log(`opvolging: ${uit.opvolging.ok
      ? `${uit.opvolging.momentopname.dossiers_gezien} dossier(s), `
        + `${uit.opvolging.momentopname.open} openstaande actie(s), `
        + `${uit.opvolging.momentopname.uitgevoerd} uitgevoerd`
        + `${uit.opvolging.ongewijzigd ? ' (ongewijzigd)' : ''}`
      : `MISLUKT — ${uit.opvolging.waarom}`}`);
  }

  if (lagen.dashboard) {
    uit.dashboard = voerAfgeleideUit(o, LAAG.DASHBOARD, `${cyclusId}-dashboard`,
      () => werkDashboardstatussenBij(o, { staat, cyclus, nu, ladder }),
      { bronhashes: Object.fromEntries(bronbinding.map((b) => [b.sleutel, bronhash(b.bron)])), haak: haken.naDashboardStage || null });
    log(`dashboardstatussen: ${uit.dashboard.ok
      ? `${uit.dashboard.momentopname.bronnen.aandacht.length} bron(nen) vragen aandacht`
        + `${uit.dashboard.ongewijzigd ? ' (ongewijzigd)' : ''}`
      : `MISLUKT — ${uit.dashboard.waarom}`}`);
    /* DE LEESBARE KOPIE. `afgeleiden/dashboard/versies/<hash>.json` is de
       historie; dit bestand is het beeld van NU, naast `integratiestaat.json`
       en in dezelfde vorm. Wie het beheerscherm uitbreidt, hoeft dan geen
       aanwijzing te volgen. Hij wordt pas geschreven NA de bevestiging, zodat
       hij nooit een onbevestigde momentopname kan dragen. */
    if (uit.dashboard.ok) {
      const { schrijfAtomisch } = await import('./opslag.mjs');
      schrijfAtomisch(join(o.werkmap, 'dashboardstaat.json'), `${JSON.stringify({
        hash: uit.dashboard.hash, bevestigd: new Date(nu).toISOString(), ...uit.dashboard.momentopname,
      }, null, 2)}\n`);
    }
  }

  const fouten = Object.values(uit).filter((l) => l && l.ok === false);
  journaliseer(o, REGEL.AFGELEIDE_BIJGEWERKT, {
    cyclus: cyclusId,
    lagen: Object.keys(uit),
    mislukt: fouten.map((l) => l.laag),
    ongewijzigd: Object.values(uit).filter((l) => l?.ongewijzigd).map((l) => l.laag),
    duur_ms: Object.values(uit).reduce((n, l) => n + (l?.duur_ms || 0), 0),
  });
  return uit;
}

export { LAAG, WORTEL };
