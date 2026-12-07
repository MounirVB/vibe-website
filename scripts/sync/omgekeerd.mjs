/* ============================================================================
   SYNC-01 — DE OMGEKEERDE VRAAG, GEMETEN
   ----------------------------------------------------------------------------
   "Welke modules, kansen en pagina's vallen om als bron X wegvalt?"

   Deze vraag is niet met een graaf te beantwoorden. Een graaf weet dat de
   dakmodule PVGIS AANRAAKT; hij weet niet dat de dakmodule zonder PVGIS GEREED
   blijft en alleen haar opbrengststap verliest. Het verschil tussen "valt om"
   en "verliest inhoud" is precies waar directie om vraagt, en dat is alleen te
   meten door de bron werkelijk weg te halen en de engine te laten draaien.

   DAAROM ABLATIE. Per bron één volledige rapportage met de bron, één zonder,
   en dan het verschil. Zonder één verzoek naar buiten: de externe bronnen
   lopen door het surrogaat in `proefaanvraag.mjs`, de bestandsbronnen door een
   leeg register in het geheugen. Er wordt geen bestand aangeraakt.

   TWEE MANIEREN WAAROP EEN BRON KAN WEGVALLEN, EN ZIJ GEVEN VERSCHILLENDE
   UITKOMSTEN. Dat onderscheid staat hier omdat het in de praktijk het verschil
   is tussen een storing van een uur en een onherstelbaar gat:

     LIVE_STORING   het endpoint antwoordt niet (HTTP 503). De gecommitte
                    kopieën onder data/ staan er nog.
     DATASET_WEG    de gecommitte kopie is onbruikbaar. Het endpoint doet het
                    misschien nog, maar niemand haalt er vandaag iets op.

   Voor de Locatieserver lopen die twee ver uiteen: een storing degradeert de
   rapportage, maar het verlies van `data/geo/gemeenten.json` maakt elke
   rapportage ONVOLDOENDE_DATA.

   WAT HIER NIET MEETBAAR IS, EN WAAROM — PER BRON EN NIET ÉÉN KEER.
   De eerste versie van dit bestand zette onder alle zeventien niet-meetbare
   bronnen dezelfde tekst: "de modules die hem gebruiken roepen hun eigen loader
   aan (zie laadPrijzen() en laadVerplichtingen())". Voor twee bronnen was dat
   waar (`rvo_subsidies` via `laadPrijzen()`, `wetten_overheid` via
   `laadVerplichtingen()`); voor de andere vijftien was het verzonnen — `kvk`,
   `ndw`, `tennet` en twaalf andere worden door die loaders niet aangeraakt en
   volgens de graaf door niemand gelezen, en `capaciteitskaart` en
   `cbs_gebiedsindelingen` vallen om een heel andere reden buiten de meting.
   Eén reden die op vijftien bronnen iets zegt wat daar niet gebeurt, is geen
   reden maar een vulling.

   Daarom staan er nu ZES gemeten gronden, elk met een eigen sleutel in
   `NIET_MEETBAAR_GROND`, en ieder afgeleid uit de graaf of uit de basismeting:

     GEEN_KOPIE_IN_DEZE_MODUS    externe bron zonder gecommitte kopie; in
                                 DATASET_WEG valt er niets weg te halen
     NIET_LIVE_IN_DEZE_MODUS     bestandsbron die niet live wordt aangeroepen
     ADAPTER_LEVERT_NIETS        er IS een adapter, maar zijn feit staat in de
                                 basismeting al niet op GEMETEN. `capaciteitskaart()`
                                 doet geen verzoek en geeft GEWEIGERD op
                                 licentiegrond — er valt niets te laten uitvallen
     BOVENSTROOMSE_AFGELEIDE     de bron is een ingrediënt van een gecommitte
                                 afgeleide; die afgeleide staat er al, dus het
                                 verlies raakt de VOLGENDE verversing
     EIGEN_LOADER_BUITEN_REGISTER  de module leest het bestand zelf, en dat
                                 bestand staat niet in `lokaleBronnen()`; er is
                                 geen injectiepunt in het geheugen
     NIEMAND_LEEST_HEM           geen adapter, geen dataset, geen module (G2)

   EN WAT ER DAN NIET GEMETEN IS, STAAT ER OOK NIET. Een rij met methode
   NIET_MEETBAAR heeft niets gedraaid en krijgt daarom `onbekende_verzoeken:
   null` en `netwerk_gemeten: false` — niet een lege lijst. Een lege lijst zou
   lezen als "nul verzoeken gemeten", en dat is precies de overdrijving die
   deze laag moet voorkomen. Het totaal staat in `samenvatting.netwerk`.

   DE TWEE NADEN NAAR DE GEDEELDE LAAG, PRECIES ZOALS ZIJ GEMETEN ZIJN.
   Hieronder staat wat er nodig is om `rvo_subsidies` en `wetten_overheid` wél
   ableerbaar te maken. Dit is werk in `scripts/rapport/**` en dus NIET van deze
   laag; het staat hier zodat de vraag niet nog een keer verkeerd wordt gesteld.

     SUBSIDIES   `financieel.mjs:126 export function laadPrijzen(pad = PRIJSPAD)`
                 draagt het injectiepunt al. `module-subsidies.mjs:160` roept
                 `laadPrijzen()` zonder argument aan. De naad is dus: een pad
                 (of register) uit de context meegeven.
     WETGEVING   `module-wetgeving.mjs:117` roept `beoordeelVerplichtingen(feiten,
                 ctx)` met TWEE argumenten aan; `laadVerplichtingen` wordt daar
                 nergens aangeroepen. Het injectiepunt is de DERDE parameter:
                 `wetgeving.mjs:585 beoordeelVerplichtingen(feiten, ctx = {},
                 opties = {})` met `:586 opties.register || laadVerplichtingen(
                 opties.pad)`. De naad is dus: dat derde argument meegeven — een
                 eerdere beschrijving die vroeg om `laadVerplichtingen(...)` in
                 de module te gebruiken, was onuitvoerbaar.

   Beide signaturen worden vastgehouden door de toetsen in
   `test/omgekeerd.test.mjs` onder "de twee naden naar de gedeelde laag".
   ========================================================================== */
import { verzamelFeiten, stelSamen, lokaleBronnen } from '../rapport/engine.mjs';
import { toetsLicenties } from '../rapport/licentiepoort.mjs';
import { kansenmatrix } from '../rapport/kansen/matrix.mjs';
import { VASTGOEDTYPEN } from '../rapport/contracten.mjs';
import { BRONREGISTER, bronsleutels, GEVOLG } from '../rapport/integratiebeheer.mjs';
import { MODULESTATUS } from '../rapport/contracten.mjs';
import { bouwGraaf, datasetBronnen, lokaalpad } from './graaf.mjs';
import {
  proefAanvraag, metProefnetwerk, lokaleBronnenZonder, EXTERNE_PROEFBRONNEN,
} from './proefaanvraag.mjs';
import { WORTEL } from './codelezer.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const ABLATIEMODUS = {
  LIVE_STORING: 'LIVE_STORING',
  DATASET_WEG: 'DATASET_WEG',
};

/** De gronden waarop een bron niet te ableren is. Zie de kop van dit bestand. */
export const NIET_MEETBAAR_GROND = {
  GEEN_KOPIE_IN_DEZE_MODUS: 'GEEN_KOPIE_IN_DEZE_MODUS',
  NIET_LIVE_IN_DEZE_MODUS: 'NIET_LIVE_IN_DEZE_MODUS',
  ADAPTER_LEVERT_NIETS: 'ADAPTER_LEVERT_NIETS',
  BOVENSTROOMSE_AFGELEIDE: 'BOVENSTROOMSE_AFGELEIDE',
  EIGEN_LOADER_BUITEN_REGISTER: 'EIGEN_LOADER_BUITEN_REGISTER',
  NIEMAND_LEEST_HEM: 'NIEMAND_LEEST_HEM',
};

/* De graaf één keer per proces. `meetBron()` wordt in een lus over alle bronnen
   aangeroepen, en de graaf leest de hele codebasis; hem per bron herbouwen zou
   de meting vertienvoudigen zonder één getal te veranderen. */
let graafCache = null;
function graaf() {
  if (!graafCache) graafCache = bouwGraaf();
  return graafCache;
}

/* ============================================ welke bron hangt aan welk bestand */

/**
 * bron → de sleutels van `lokaleBronnen()` die hem leveren.
 *
 * Niets met de hand: `lokaalpad()` leest de padtabel uit `lokaleBronnen()` in
 * de engine, en `datasetBronnen()` zegt welke bron bij dat pad hoort. Komt er
 * morgen een bestand bij, dan staat het hier zonder dat iemand dit bestand
 * aanraakt.
 */
export function bestandsleutelsPerBron() {
  const ds = datasetBronnen();
  const uit = new Map();
  for (const sleutel of Object.keys(lokaleBronnen())) {
    if (sleutel === '_hashes') continue;
    const pad = lokaalpad(sleutel);
    if (!pad) continue;
    const d = ds.get(pad);
    if (!d) continue;
    /* ALLEEN de bron die dit bestand IS, niet zijn bovenstroomse ingrediënten.
       `data/bewijs/netbeheerders.json` is een afgeleide waarin CBS
       Gebiedsindelingen is verwerkt, maar als die dienst morgen verdwijnt,
       blijft de afgeleide staan — zij is al afgeleid. Het bovenstroomse
       verlies raakt de VOLGENDE verversing en niet de rapportage van vandaag.
       Wie dat door elkaar haalt, meet dat een CBS-storing het hele rapport
       laat omvallen, en dat is onwaar. */
    for (const bron of (d.sleutels || []).filter(Boolean)) {
      if (!uit.has(bron)) uit.set(bron, []);
      if (!uit.get(bron).includes(sleutel)) uit.get(bron).push(sleutel);
    }
  }
  return uit;
}

/* ============================================ waarom een bron niet te meten is */

/**
 * De ECHTE grond waarop deze bron in deze modus niet te ableren is.
 *
 * Alles wat hier staat, komt uit een meting: `bouwGraaf()` zegt wat de code
 * leest, `basismeting.feitstatus` zegt wat de adapter vandaag werkelijk
 * oplevert, en `lokaalpad()` zegt of een bestand via `lokaleBronnen()` in het
 * geheugen weg te halen is. Er is met opzet GEEN sluitstuk dat "zie
 * laadPrijzen()" zegt voor een bron die laadPrijzen nooit raakt.
 */
export function waaromNietMeetbaar(bron, modus, { extern, bestandsleutels, basismeting = null } = {}) {
  const g = graaf();
  const info = g.bronnen.get(bron);
  const ds = datasetBronnen();

  if (extern) {
    return {
      grond: NIET_MEETBAAR_GROND.GEEN_KOPIE_IN_DEZE_MODUS,
      waarom: `deze bron heeft geen gecommitte kopie in lokaleBronnen(); in de modus ${modus} valt `
        + 'er niets weg te halen. In LIVE_STORING is hij wél gemeten.',
    };
  }
  if (bestandsleutels.length) {
    return {
      grond: NIET_MEETBAAR_GROND.NIET_LIVE_IN_DEZE_MODUS,
      waarom: `deze bron wordt niet live aangeroepen in de pandketen; in de modus ${modus} valt er `
        + 'niets weg te halen. In DATASET_WEG is hij wél gemeten.',
    };
  }

  /* ---- 1 · er IS een adapter ---- */
  if (info.adapters.length) {
    const namen = info.adapters.map((a) => `${a.functie}()`).join(', ');
    const statussen = info.feiten.map((f) => `${f}=${basismeting?.feitstatus?.[f] ?? 'NIET_IN_PROFIEL'}`);
    const geleverd = info.feiten.filter((f) => basismeting?.feitstatus?.[f] === 'GEMETEN');
    if (!geleverd.length) {
      return {
        grond: NIET_MEETBAAR_GROND.ADAPTER_LEVERT_NIETS,
        waarom: `adapter ${namen} levert in de basismeting al niets: ${statussen.join(', ')}. `
          + 'Er valt dus niets te laten uitvallen — een ablatie zou per definitie dezelfde '
          + 'rapportage geven als de basis, en dat is geen meting van een gevolg. '
          /* "de weigeringstekst van de adapter" stond hier, en dat was voor
             één bron waar en voor de rest een aanname. Een adapter die niets
             levert, WEIGERT niet per se: hij kan ook ONBEKEND geven omdat het
             proefadres fictief is. Gemeten: `capaciteitskaart` geeft
             congestie=ONBEKEND voor postcode 1234AB, en dat is geen weigering
             maar een adres dat niet bestaat. De tekst noemt daarom nu de LEGE
             STAAT met de reden van de adapter, en vult de grond niet in. */
          + `De modules die het feit lezen (${info.modules.map((m) => m.module).join(', ') || 'geen'}) `
          + 'tonen vandaag al de lege staat van dit feit, met de reden die de adapter zelf meegeeft.',
      };
    }
    return {
      grond: NIET_MEETBAAR_GROND.ADAPTER_LEVERT_NIETS,
      waarom: `adapter ${namen} levert in de basismeting wél (${statussen.join(', ')}), maar het `
        + 'proefnetwerk in proefaanvraag.mjs kent zijn endpoint niet; alleen '
        + `${EXTERNE_PROEFBRONNEN.join(', ')} zijn na te bootsen. Een storing meten zou hier echt `
        + 'netwerkverkeer vragen, en dat doet deze meting niet.',
    };
  }

  /* ---- 2 · eigen bestand, maar buiten lokaleBronnen() ---- */
  if (info.datasets.length) {
    const lezers = info.modules.filter((m) => m.via_datasets.length);
    return {
      grond: NIET_MEETBAAR_GROND.EIGEN_LOADER_BUITEN_REGISTER,
      waarom: `deze bron levert ${info.datasets.join(', ')}, en geen van die bestanden staat in `
        + 'lokaleBronnen() in de engine — verzamelFeiten() leest ze niet. '
        + (lezers.length
          ? `Module ${lezers.map((m) => `${m.module} (${m.via_datasets.join(', ')})`).join(', ')} `
            + 'leest het bestand zelf in — niet uit het feitenobject, maar met een eigen loader '
            + '(gemeten met moduleDatasets() in graaf.mjs). Daardoor is er in het geheugen geen '
            + 'injectiepunt waar deze meting de bron kan weghalen.'
          : 'Geen enkele module leest ze vandaag; er is dus ook geen injectiepunt nodig.')
        + ' Weghalen vraagt een bestand op schijf aan te raken, en dat doet deze meting niet.',
    };
  }

  /* ---- 3 · ingrediënt van een gecommitte afgeleide ---- */
  const afgeleiden = [...ds.values()].filter((d) => (d.bovenstrooms || []).includes(bron)).map((d) => d.dataset);
  if (afgeleiden.length) {
    return {
      grond: NIET_MEETBAAR_GROND.BOVENSTROOMSE_AFGELEIDE,
      waarom: `deze bron is BOVENSTROOMS van ${afgeleiden.join(', ')}: die afgeleide staat gecommit `
        + 'op schijf en is al afgeleid. Een uitval raakt de VOLGENDE verversing en niet de '
        + 'rapportage van vandaag — daarom wordt zij hier met opzet niet geableerd (zie de '
        + 'toelichting bij bestandsleutelsPerBron()).',
    };
  }

  /* ---- 4 · niemand leest hem ---- */
  const delen = ['bouwGraaf() meet dat geen adapter, geen dataset en geen module deze bron leest '
    + '(bevinding G2); er is niets om weg te halen en een ablatie zou per definitie GEEN verschil geven'];
  if (info.register_modules.length) {
    delen.push(`LET OP: de handlijst in integratiebeheer.mjs hangt hem wél aan module `
      + `${info.register_modules.join(', ')}. Die lijn loopt buiten het feitenobject om en is `
      + 'statisch niet te zien; "er valt niets weg te halen" geldt voor DEZE meting en niet voor '
      + 'het rapport');
  }
  if (info.ambigu_toegerekend.length) {
    delen.push(`LET OP: de bronnaam in ${info.ambigu_toegerekend.join(', ')} past óók op deze bron, `
      + 'maar sleutelVoor() rekent dat bestand aan een andere sleutel toe (bevinding G4)');
  }
  return { grond: NIET_MEETBAAR_GROND.NIEMAND_LEEST_HEM, waarom: `${delen.join('. ')}.` };
}

/* ===================================================================== meten */

/** De context die `stelSamen()` aan de modules geeft, voor een directe kansenmeting. */
function contextVan(feiten) {
  const type = feiten._aanvraag?.vastgoedtype || null;
  const t = type ? VASTGOEDTYPEN[type] : null;
  return {
    vastgoedtype: type,
    entiteit: t ? t.entiteit : null,
    collectief: t ? t.collectief : null,
    rol: feiten._aanvraag?.rol || null,
    intentie: feiten._intentie || null,
    toerekening: feiten.toerekening || null,
  };
}

/* ============================================================================
   HET PROFIEL TELT BEIDE DOCUMENTEN — EEN MEETGAT VAN 5 DECEMBER 2026
   ----------------------------------------------------------------------------
   Deze functie las `m.blokken`, en dat is uitsluitend het KERNrapport. Sinds
   §8 staat de berekeningsverantwoording van de dakmodule in haar
   `bijlage.blokken` — een eigen document dat de klant evengoed krijgt.

   GEMETEN GEVOLG, en het is precies de faalmodus waar deze meting tegen
   beschermt: met PVGIS weg verdween de rekenstap uit de bijlage en NIET uit
   `m.blokken`, dus het profiel vóór en ná de uitval was identiek. De meting
   meldde `gemeten: GEEN` waar het register `DEGRADEERT` vastlegt — zij zag de
   degradatie niet meer en zou dus ook een ECHTE degradatie in een bijlagedeel
   missen.

   DE VRAAG DIE DEZE METING STELT is wat een bron voor de OPLEVERING betekent,
   en de oplevering is kern plus bijlage. Beide tellen dus mee.
   ========================================================================== */
function moduleprofiel(rapport) {
  const uit = new Map();
  for (const m of rapport.modules || []) {
    const alle = [...(m.blokken || []), ...(m.bijlage?.blokken || [])];
    uit.set(m.sleutel, {
      status: m.status,
      blokken: alle.length,
      /* De SOORTEN blokken, want daar zit het verschil tussen GEREED-met-inhoud
         en GEREED-zonder-inhoud. Een `rekenstap` die verdwijnt terwijl de
         status GEREED blijft, is exact wat het register DEGRADEERT noemt. */
      soorten: alle.map((b) => b.soort).sort(),
      bronnen: (m.bronnen || []).length,
    });
  }
  return uit;
}

/** Eén volledige meting: feiten, rapport, kansen, document en licentiepoort. */
async function rapporteer({ uitval = null, bestandsuitval = [] } = {}) {
  const aanvraag = proefAanvraag();
  const { uitkomst, onbekende_verzoeken } = await metProefnetwerk({ uitval }, async () => {
    const bronnen = bestandsuitval.length ? lokaleBronnenZonder(bestandsuitval) : lokaleBronnen();
    const feiten = await verzamelFeiten(aanvraag, bronnen);
    const rapport = stelSamen(feiten, { generatiedatum: '2026-01-01' });
    return { feiten, rapport };
  });
  const { feiten, rapport } = uitkomst;

  const ctx = contextVan(feiten);
  let kansen = [];
  let kansfout = null;
  try {
    kansen = feiten._blokkade ? [] : (kansenmatrix(feiten, ctx).kansen || []);
  } catch (e) {
    kansfout = e.message;
  }

  /* HET DOCUMENT WORDT ECHT GERENDERD, want de licentiepoort toetst het
     document en niet het rapportobject. L3 — de verplichte bronvermelding —
     is alleen op de gerenderde tekst te meten. `font: false` houdt de meting
     klein; de poort kijkt naar tekst, niet naar lettertypen.
     De renderer wordt LAAT en in een `try` geladen. Gemeten reden: deze
     werkboom wordt door meer dan één sessie bewerkt, en `render.mjs` was
     tijdens deze ronde een moment lang syntactisch onvolledig. Een vaste
     import bovenaan maakt dán de hele afhankelijkheidsmeting onuitvoerbaar,
     terwijl alleen de poortmeting eraan hangt. Lukt het laden niet, dan staat
     er NIET GEMETEN met de reden — nooit een stille `ok`. */
  let poort = null;
  let poortWaarom = null;
  try {
    const { renderHtml } = await import('../rapport/render.mjs');
    const html = rapport.status === 'GEREED' ? renderHtml(rapport, { font: false }).html : null;
    poort = toetsLicenties(rapport, html);
  } catch (e) {
    poortWaarom = `de licentiepoort is NIET GEMETEN: ${e.message}`;
    poort = null;
  }

  return {
    status: rapport.status,
    blokkade: feiten._blokkade || null,
    /* `rapport.waarom` is NIET hetzelfde als `feiten._blokkade`. Een blokkade
       komt uit stap 1 (geen gemeente, geen objectlijst); de minimumsetcontrole
       zit in stap 3 en schrijft haar reden in `waarom`. Zonder dit veld is bij
       een wegvallend netbeheerderregister niet te zien WAAROM het rapport
       ONVOLDOENDE_DATA is — gevonden door de eigen toets. */
    waarom: rapport.waarom || null,
    modules: moduleprofiel(rapport),
    feitstatus: Object.fromEntries(
      ['adres', 'verblijfsobject', 'pand', 'dak', 'opbrengst', 'netbeheerder', 'projecten', 'congestie', 'vestigingen', 'bedrijfstakken']
        .map((k) => [k, feiten[k]?.status || 'AFWEZIG'])
    ),
    gemeenteNaamGelicentieerd: Boolean(feiten.gemeenteNaamGelicentieerd),
    kansen: new Map(kansen.map((k) => [k.sleutel, k.klasse])),
    kansfout,
    poort: {
      gemeten: poort !== null,
      waarom_niet: poortWaarom,
      ok: poort === null ? null : Boolean(poort.ok),
      codes: [...new Set((poort?.bevindingen || []).map((b) => b.code))].sort(),
      bevindingen: (poort?.bevindingen || []).map((b) => ({ code: b.code, bron: b.bron, waarom: b.waarom })),
    },
    onbekende_verzoeken,
  };
}

/** De basismeting: alles aanwezig. Elke ablatie wordt hiertegen afgezet. */
export async function basis() {
  return rapporteer({});
}

/* ======================================================= het verschil benoemen */

/**
 * Het gevolg, in de woorden die `integratiebeheer.mjs` al gebruikt.
 *
 * Dezelfde namen met opzet: alleen dan is de GEMETEN uitkomst naast de
 * VASTGELEGDE uitkomst te leggen zonder dat iemand twee vocabulaires moet
 * leren. De zwaarte loopt van boven naar beneden.
 */
export function benoemGevolg({ voor, na }) {
  if (na.status !== 'GEREED' && voor.status === 'GEREED') return GEVOLG.RAPPORT_VALT_OM;
  /* Alleen als de poort in BEIDE metingen werkelijk is gedraaid. Een
     ongemeten poort mag nooit als "groen" of als "rood" meetellen. */
  if (voor.poort.gemeten && na.poort.gemeten && voor.poort.ok && !na.poort.ok) return GEVOLG.POORT_VALT_OM;

  let leeg = false;
  let minder = false;
  for (const [sleutel, v] of voor.modules) {
    const n = na.modules.get(sleutel);
    if (!n) { leeg = true; continue; }
    if (v.status === MODULESTATUS.GEREED && n.status !== MODULESTATUS.GEREED) leeg = true;
    else if (n.blokken < v.blokken || n.soorten.join() !== v.soorten.join()) minder = true;
  }
  if (leeg) return GEVOLG.MODULE_LEEG;
  if (minder) return GEVOLG.DEGRADEERT;

  /* De kansenmatrix kan degraderen zonder dat één module van status verandert:
     het dak weghalen schoof `zon` van CONCREET naar AFHANKELIJK terwijl de
     dakmodule nog GEREED stond. Een kans die van klasse verandert, verandert
     wat er in het document te doen staat, en dat is DEGRADEERT. */
  for (const [kans, klasse] of voor.kansen) {
    if (na.kansen.get(kans) !== klasse) return GEVOLG.DEGRADEERT;
  }
  return GEVOLG.GEEN;
}

function moduleverschillen(voor, na) {
  const uit = [];
  for (const [sleutel, v] of voor.modules) {
    const n = na.modules.get(sleutel);
    if (!n) {
      uit.push({ module: sleutel, voor: v.status, na: 'WEG', wat: 'de module staat niet meer in het rapport' });
      continue;
    }
    if (v.status !== n.status) {
      uit.push({ module: sleutel, voor: v.status, na: n.status, wat: `status ${v.status} → ${n.status}` });
      continue;
    }
    if (v.blokken !== n.blokken || v.soorten.join() !== n.soorten.join()) {
      const weg = v.soorten.filter((s) => !n.soorten.includes(s));
      const bij = n.soorten.filter((s) => !v.soorten.includes(s));
      uit.push({
        module: sleutel, voor: v.status, na: n.status,
        wat: `blijft ${n.status} maar verliest inhoud: ${v.blokken} → ${n.blokken} blokken`
          + (weg.length ? `, weg: ${weg.join(', ')}` : '')
          + (bij.length ? `, erbij: ${bij.join(', ')}` : ''),
      });
    }
  }
  return uit;
}

function kansverschillen(voor, na) {
  const uit = [];
  for (const [kans, klasse] of voor.kansen) {
    const n = na.kansen.get(kans) || 'WEG';
    if (n !== klasse) uit.push({ kans, voor: klasse, na: n });
  }
  for (const [kans, klasse] of na.kansen) {
    if (!voor.kansen.has(kans)) uit.push({ kans, voor: 'AFWEZIG', na: klasse });
  }
  return uit;
}

/* =================================================================== pagina's */

/**
 * De paginakant van de omgekeerde vraag.
 *
 * HIER WORDT NIET GEABLATEERD, en dat is een bewuste grens. De
 * publicatieregel staat in `scripts/seo/bouw-routes.mjs`, en dat is een script
 * zonder exports: het rekent bij het laden en schrijft `data/seo/routes.json`.
 * Zijn regel is daarmee niet aan te roepen zonder het script te draaien, en
 * dat script SCHRIJFT een gecommit bestand.
 *
 * Wat hier wél gebeurt: de bewijsregel wordt NAGEREKEND uit het register dat
 * dat script heeft geschreven, en de uitkomst wordt tegen de opgeslagen
 * `bewijsscore` gelegd. Klopt die niet, dan is deze nareken verouderd en
 * zegt de functie dat — zij geeft dan geen getallen. Een nareken die stil
 * uiteenloopt met het origineel is erger dan geen nareken.
 *
 * De gewichten komen uit `bewijsVanGemeente()`: vestigingen 1,
 * bedrijventerreinen 1, netbeheerder 0, eigen project 4. INDEX vraagt een
 * gewicht van 4 (`hoogOnderscheidend`) of een redactionele vrijgave.
 *
 * `dataset` is het bestand waaruit die sleutel komt, GEMETEN in
 * bouw-routes.mjs:45-48. Dat veld staat er omdat de toerekening van een
 * bewijsbestand aan een bron niet overal gelijk uitvalt: `sleutelVoor()` geeft
 * de EERSTE passende registersleutel, en op de bronnaam van
 * `data/bewijs/bedrijventerreinen.json` ("IBIS … aanbieder RVO") passen er
 * twee — de graaf rekent het bestand daardoor aan `rvo_subsidies` toe en deze
 * tabel aan `ibis`. Zo'n verschil wordt hier niet weggepoetst maar MEEGEGEVEN,
 * per meting, via `bewijstoerekening()`.
 */
const BEWIJSGEWICHT = {
  vestigingen: { gewicht: 1, bron: 'cbs', dataset: 'data/bewijs/vestigingen.json' },
  bedrijventerreinen: { gewicht: 1, bron: 'ibis', dataset: 'data/bewijs/bedrijventerreinen.json' },
  netbeheerder: { gewicht: 0, bron: 'netbeheerder_register', dataset: 'data/bewijs/netbeheerders.json' },
  eigen_projecten: { gewicht: 4, bron: 'projecten_eigen', dataset: 'data/bewijs/projecten-geo.json' },
};

/**
 * De toerekening van elke bewijssleutel, naast die van de graaf.
 *
 * `eens: false` is geen fout van een van de twee — het is de dubbelzinnigheid
 * die bevinding G4 meldt, hier zichtbaar gemaakt op de plek waar de getallen
 * vandaan komen. Wie `omgekeerd ibis` leest en daar 338 pagina's ziet, moet in
 * dezelfde uitvoer kunnen zien dat de graaf dat bestand aan een ándere sleutel
 * hangt.
 */
export function bewijstoerekening() {
  const ds = datasetBronnen();
  return Object.entries(BEWIJSGEWICHT).map(([bewijssleutel, g]) => {
    const d = ds.get(g.dataset) || null;
    const inDeGraaf = d?.sleutels || [];
    const ookPassend = [...new Set((d?.bronnen || []).flatMap((b) => b.alle_passend || []))];
    const eens = inDeGraaf.includes(g.bron);
    return {
      bewijssleutel,
      dataset: g.dataset,
      gewicht: g.gewicht,
      hier: g.bron,
      in_de_graaf: inDeGraaf,
      ook_passend: ookPassend,
      eens,
      waarom: eens
        ? null
        : `deze meting rekent ${g.dataset} aan '${g.bron}' toe; sleutelVoor() rekent hem aan `
          + `${inDeGraaf.join(', ') || 'geen enkele sleutel'} toe omdat dat patroon in `
          + 'licentiepoort.mjs eerder staat. Beide namen passen op de bronnaam in het bestand '
          + `(${ookPassend.join(', ') || '-'}). Zie bevinding G4; zolang die dubbelzinnigheid `
          + 'bestaat, kan dit paginabewijs aan beide bronnen worden toegeschreven.',
    };
  });
}

export function paginagevolg(bron, { routeregister } = {}) {
  const reg = routeregister || JSON.parse(
    readFileSync(join(WORTEL, 'data', 'seo', 'routes.json'), 'utf8')
  );
  const gemeenteroutes = (reg.routes || []).filter((r) => r.subsoort === 'gemeente');
  if (!gemeenteroutes.length) {
    return { bron, meetbaar: false, waarom: 'het routeregister bevat geen gemeenteroutes' };
  }

  /* ---- eerst de nareken tegen het register zelf ---- */
  const scoreVan = (bewijs, overslaan = null) => {
    let score = 0;
    for (const [sleutel, g] of Object.entries(BEWIJSGEWICHT)) {
      if (overslaan && g.bron === overslaan) continue;
      const w = bewijs?.[sleutel];
      const aanwezig = sleutel === 'vestigingen' ? typeof w === 'number'
        : sleutel === 'netbeheerder' ? Boolean(w)
          : Number(w) > 0;
      if (aanwezig) score += g.gewicht;
    }
    return score;
  };
  const afwijkend = gemeenteroutes.filter((r) => scoreVan(r.bewijs) !== r.bewijsscore);
  if (afwijkend.length) {
    return {
      bron, meetbaar: false,
      waarom: `de nagerekende bewijsscore wijkt af van de opgeslagen score op ${afwijkend.length} van `
        + `${gemeenteroutes.length} gemeenteroutes (eerste: ${afwijkend[0].route}). De regel in `
        + 'scripts/seo/bouw-routes.mjs is gewijzigd; deze nareken is verouderd en geeft daarom geen getallen.',
    };
  }

  const betrokken = Object.entries(BEWIJSGEWICHT).filter(([, g]) => g.bron === bron);
  /* De toerekening van deze tabel naast die van de graaf; `eens: false` is de
     dubbelzinnigheid van G4 en hoort bij elk getal dat hieronder volgt. */
  const toerekening = bewijstoerekening();
  const eigen = toerekening.filter((t) => t.hier === bron);
  const betwist = toerekening.filter((t) => t.hier !== bron && !t.eens
    && (t.in_de_graaf.includes(bron) || t.ook_passend.includes(bron)));

  if (!betrokken.length) {
    return {
      bron, meetbaar: true, draagt_bewijs: false,
      routes_met_bewijs: 0, routes_die_index_verliezen: 0, voorbeelden: [],
      toerekening: eigen,
      /* Een bron die het bewijsbestand volgens sleutelVoor() juist WEL levert,
         mag hier niet met een kale nul weglopen. Dat was de stille tegenspraak:
         `omgekeerd rvo_subsidies` zei "geen enkele regiopagina rust erop",
         terwijl de graaf bedrijventerreinen.json aan rvo_subsidies toerekent. */
      betwiste_toerekening: betwist,
      waarom: 'deze bron draagt geen bewijssleutel in het routeregister; geen enkele regiopagina rust erop'
        + (betwist.length
          ? `. LET OP: ${betwist.map((t) => `${t.dataset} wordt door sleutelVoor() aan deze bron `
            + `toegerekend en door deze meting aan '${t.hier}'`).join('; ')}. Zolang die `
            + 'dubbelzinnigheid bestaat (bevinding G4), kan het paginabewijs van die sleutel ook op '
            + 'deze bron rusten — zie `omgekeerd ' + betwist[0].hier + '` voor dat aantal'
          : ''),
    };
  }

  const metBewijs = [];
  const verliezen = [];
  for (const r of gemeenteroutes) {
    const draagt = betrokken.some(([sleutel]) => {
      const w = r.bewijs?.[sleutel];
      return sleutel === 'vestigingen' ? typeof w === 'number' : Number(w) > 0 || Boolean(w);
    });
    if (!draagt) continue;
    metBewijs.push(r.route);
    if (r.staat !== 'INDEX') continue;
    /* Verliest deze route haar INDEX-staat? Alleen wanneer zij er op EIGEN
       bewijs staat. Een redactioneel vrijgegeven route blijft staan; dat
       besluit is van een mens en niet van een dataset. */
    const nieuw = scoreVan(r.bewijs, bron);
    const redactioneel = /redactioneel vrijgegeven/i.test(r.reden || '');
    if (!redactioneel && nieuw < 4) verliezen.push({ route: r.route, score_voor: r.bewijsscore, score_na: nieuw });
  }

  return {
    bron,
    meetbaar: true,
    draagt_bewijs: true,
    bewijssleutels: betrokken.map(([s]) => s),
    routes_met_bewijs: metBewijs.length,
    routes_die_index_verliezen: verliezen.length,
    voorbeelden: verliezen.slice(0, 5),
    toerekening: eigen,
    betwiste_toerekening: eigen.filter((t) => !t.eens),
    waarom: (verliezen.length
      ? `${verliezen.length} gemeentepagina('s) staan op INDEX door bewijs uit deze bron en zakken `
        + 'zonder haar onder de drempel (gewicht 4 is nodig voor INDEX)'
      : `${metBewijs.length} gemeentepagina('s) dragen bewijs uit deze bron, maar geen enkele verliest `
        + 'haar INDEX-staat: dat bewijs weegt niet zwaar genoeg om de staat te dragen')
      + (eigen.some((t) => !t.eens)
        ? `. LET OP: ${eigen.filter((t) => !t.eens).map((t) => t.waarom).join(' ')}`
        : ''),
  };
}

/* ================================================================= de meting */

/**
 * De omgekeerde vraag voor één bron, in één modus.
 *
 * `methode` zegt HOE er gemeten is, en dat hoort bij het antwoord:
 *   KETEN          het surrogaat zette het endpoint op HTTP 503; de hele
 *                  keten verzamelFeiten → stelSamen → render → poort is
 *                  gedraaid.
 *   BESTAND        het lokale register is in het geheugen leeggemaakt.
 *   NIET_MEETBAAR  de bron is niet weg te halen zonder een bestand op schijf
 *                  aan te raken. Met de reden erbij.
 */
export async function meetBron(bron, modus = ABLATIEMODUS.LIVE_STORING, basismeting = null) {
  if (!BRONREGISTER[bron]) {
    throw new Error(`'${bron}' staat niet in BRONREGISTER; een onbekende bron is niet te meten`);
  }
  const voor = basismeting || await basis();
  const bestandsleutels = bestandsleutelsPerBron().get(bron) || [];
  const extern = EXTERNE_PROEFBRONNEN.includes(bron);

  let na = null;
  let methode = 'NIET_MEETBAAR';
  let waarom = null;
  let grond = null;

  if (modus === ABLATIEMODUS.LIVE_STORING && extern) {
    methode = 'KETEN';
    na = await rapporteer({ uitval: bron });
  } else if (modus === ABLATIEMODUS.DATASET_WEG && bestandsleutels.length) {
    methode = 'BESTAND';
    na = await rapporteer({ bestandsuitval: bestandsleutels });
  } else {
    ({ grond, waarom } = waaromNietMeetbaar(bron, modus, {
      extern: extern && modus === ABLATIEMODUS.DATASET_WEG,
      bestandsleutels,
      basismeting: voor,
    }));
  }

  const pagina = paginagevolg(bron);

  if (!na) {
    return {
      bron, naam: BRONREGISTER[bron].naam, modus, methode: 'NIET_MEETBAAR', grond, waarom,
      gemeten_gevolg: null,
      register_gevolg: BRONREGISTER[bron].gevolg,
      modules: [], kansen: [], poort: null, paginas: pagina,
      /* NIET `[]`. Er is in deze rij niets gedraaid, dus er is ook geen
         netwerkmeting. Een lege lijst zou lezen als "nul verzoeken gemeten" en
         zo een bewering dragen die deze rij niet kan onderbouwen. */
      netwerk_gemeten: false,
      onbekende_verzoeken: null,
    };
  }

  return {
    bron,
    naam: BRONREGISTER[bron].naam,
    modus,
    methode,
    rapport_voor: voor.status,
    rapport_na: na.status,
    blokkade: na.blokkade,
    waarom: na.waarom,
    feitstatus: na.feitstatus,
    gemeten_gevolg: benoemGevolg({ voor, na }),
    register_gevolg: BRONREGISTER[bron].gevolg,
    modules: moduleverschillen(voor, na),
    kansen: kansverschillen(voor, na),
    poort: {
      gemeten: voor.poort.gemeten && na.poort.gemeten,
      waarom_niet: na.poort.waarom_niet || voor.poort.waarom_niet,
      ok_voor: voor.poort.ok, ok_na: na.poort.ok,
      nieuwe_codes: na.poort.codes.filter((c) => !voor.poort.codes.includes(c)),
      nieuwe_bevindingen: na.poort.bevindingen.filter(
        (b) => !voor.poort.bevindingen.some((v) => v.code === b.code && v.bron === b.bron)
      ),
    },
    paginas: pagina,
    netwerk_gemeten: true,
    onbekende_verzoeken: na.onbekende_verzoeken,
  };
}

/**
 * De omgekeerde vraag voor elke bron die te meten is, in elke modus die op hem
 * van toepassing is.
 */
export async function omgekeerdAlles({ bronnen = null } = {}) {
  const voor = await basis();
  const bestand = bestandsleutelsPerBron();
  const lijst = bronnen || bronsleutels();
  const uit = [];
  for (const bron of lijst) {
    const modi = [];
    if (EXTERNE_PROEFBRONNEN.includes(bron)) modi.push(ABLATIEMODUS.LIVE_STORING);
    if ((bestand.get(bron) || []).length) modi.push(ABLATIEMODUS.DATASET_WEG);
    if (!modi.length) modi.push(ABLATIEMODUS.LIVE_STORING);   // levert NIET_MEETBAAR met reden
    for (const modus of modi) uit.push(await meetBron(bron, modus, voor));
  }
  return { basis: voor, metingen: uit, samenvatting: samenvattingVan(uit, voor) };
}

/**
 * De telling die bij de metingen hoort, zodat niemand haar hoeft te schatten.
 *
 * TWEE GETALLEN DIE NIET HETZELFDE ZIJN. `metingen` is het aantal RIJEN;
 * `bronnen_gemeten` is het aantal verschillende bronnen daarin.
 * `pdok_locatieserver` is in twee modi gemeten, dus die twee lopen uiteen —
 * "alle negen ableerbare bronnen" is onjuist, het zijn negen metingen over acht
 * bronnen. Dat verschil staat hier als veld en niet als voetnoot.
 *
 * En het netwerk: alleen de rijen die werkelijk hebben gedraaid dragen een
 * netwerkmeting. `onbekende_verzoeken_totaal` telt over die rijen plus de
 * basismeting; `metingen_zonder_netwerkmeting` zegt hoeveel rijen er dus NIET
 * in meegeteld zijn.
 */
export function samenvattingVan(metingen, basismeting = null) {
  const gedraaid = metingen.filter((m) => m.netwerk_gemeten);
  const nietGedraaid = metingen.filter((m) => !m.netwerk_gemeten);
  const perBron = new Map();
  for (const m of gedraaid) perBron.set(m.bron, (perBron.get(m.bron) || 0) + 1);
  const onbekend = [
    ...(basismeting?.onbekende_verzoeken || []),
    ...gedraaid.flatMap((m) => m.onbekende_verzoeken || []),
  ];
  const gronden = {};
  for (const m of nietGedraaid) gronden[m.grond] = (gronden[m.grond] || 0) + 1;
  return {
    metingen: metingen.length,
    metingen_gedraaid: gedraaid.length,
    bronnen_gemeten: perBron.size,
    bronnen_in_twee_modi: [...perBron.entries()].filter(([, n]) => n > 1).map(([b]) => b),
    niet_meetbaar: nietGedraaid.length,
    niet_meetbaar_per_grond: gronden,
    netwerk: {
      /* De basismeting draait één keer en wordt hier meegeteld; zonder haar zou
         het totaal de keten die ÉLKE ablatie als vergelijking gebruikt niet
         dekken. */
      rijen_met_netwerkmeting: gedraaid.length + (basismeting ? 1 : 0),
      rijen_zonder_netwerkmeting: nietGedraaid.length,
      onbekende_verzoeken_totaal: onbekend.length,
      onbekende_verzoeken: onbekend,
      waarom: `${gedraaid.length + (basismeting ? 1 : 0)} rijen hebben de keten werkelijk gedraaid en `
        + `samen ${onbekend.length} verzoek(en) buiten het proefnetwerk gedaan; de overige `
        + `${nietGedraaid.length} rijen hebben niets gedraaid en dragen daarom geen netwerkmeting `
        + '(onbekende_verzoeken: null).',
    },
  };
}

/**
 * De vergelijking die het nut draagt: wat MEET ik, en wat STAAT er vastgelegd?
 *
 * Een verschil is hier geen fout van een van de twee. De ablatie meet één
 * aanvraag — een bedrijfspand met een volledig gevulde keten — en het register
 * beschrijft het zwaarste geval over alle aanvraagsoorten. `cbs` is daarvan het
 * duidelijkste voorbeeld: in een pandrapportage verandert er niets, in een
 * gebiedsrapportage verdwijnt het halve locatieprofiel. Dat staat er dan ook
 * zo bij, in plaats van dat één van beide "fout" wordt genoemd.
 */
export function vergelijkMetRegister(metingen) {
  return metingen
    .filter((m) => m.gemeten_gevolg)
    .map((m) => ({
      bron: m.bron,
      modus: m.modus,
      gemeten: m.gemeten_gevolg,
      vastgelegd: m.register_gevolg,
      gelijk: m.gemeten_gevolg === m.register_gevolg,
      toelichting: m.gemeten_gevolg === m.register_gevolg
        ? null
        : `gemeten op één pandrapportage (${m.modus}); het register beschrijft het zwaarste geval `
          + 'over alle aanvraagsoorten. Een verschil kan dus ook betekenen dat de proefaanvraag deze '
          + 'bron niet raakt.',
    }));
}

