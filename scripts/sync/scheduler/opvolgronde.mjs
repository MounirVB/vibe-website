/* ============================================================================
   DE OPVOLGRONDE — DE AANJAGER DIE ONTBRAK (G-d9b84a50)
   ----------------------------------------------------------------------------
   HET GAT, GEMETEN EN NIET AANGENOMEN. `werkAf()` en `maakOpvolgwachtrij()` in
   api/rapport/opvolging.js hadden buiten `api/test/opvolging.test.mjs` NUL
   aanroepers. Elke opvolgactie vroeg dus een POST met een menselijke naam
   erachter. Het gevolg stond in de tabel zelf: `HERINNERING_GEGEVENS` draagt
   een wachttijd van vijf dagen, en een actie met een wachttijd kan alleen
   afgaan als iemand ná die wachttijd nog eens komt kijken. Niemand kwam. Het
   scope-onderdeel heet "Automatische commerciële opvolging"; wat er stond was
   een handmatig aan te zetten opvolglaag.

   WAT HIER IS AANGESLOTEN IN PLAATS VAN NAGEBOUWD — §1 verbiedt een nieuw
   component waar een bestaand kan worden hergebruikt, en dat is hier bijna
   alles:

     api/rapport/opvolging.js       `plan()` (wat staat open, wat wacht, wat is
                                    geblokkeerd), `werkAf()` (plannen en
                                    uitvoeren in tabelvolgorde),
                                    `maakGeisoleerdeOmgeving()` (de drie
                                    grendels van §21), `EINDSTANDEN`
     api/rapport/opslag.js          `lijst()`, `lees()`, `werkBij()` — het
                                    dossier woont IN de meta van de rapportage
                                    en heeft geen tweede opslag
     api/rapport/intern-niveaus.js  `rapportUit()` en `kwalificatieUit()`: de
                                    projectie die de HTTP-laag ook gebruikt
     scheduler/afgeleide.mjs        `voerAfgeleideUit()`: stageren, bevestigen,
                                    journaliseren, hashen — dezelfde weg als de
                                    vier bestaande afgeleide lagen

   WAAROM DIT EEN AFGELEIDE LAAG IS EN GEEN BRONTAAK. `taakregister()` in
   taken.mjs draagt BRONNEN: iets wordt opgehaald, gevalideerd, als versie
   gestageerd en met de vorige versie vergeleken. Een opvolgronde haalt niets
   op; zij leest de dossiers die er al zijn en zet standen door. Haar in dat
   register hangen zou `vergelijk()`, `stageerVersie()` en de
   wijzigingsdetectie op een niet-dataset zetten. De afgeleide lagen zijn
   precies de categorie "wat er ná de brontaken één keer per cyclus moet
   gebeuren", en daar hoort zij.

   ───────────────────────── TWEE GRENDELS, BEIDE DICHT ──────────────────────
   1 · NIETS UITVOEREN TENZIJ DE AANROEPER DAT ZEGT. `uitvoeren` staat op
       `false`. Dan PLANT deze ronde alleen: zij telt wat open staat, wat wacht
       en wat geblokkeerd is, en raakt geen enkel dossier aan. Dat is dezelfde
       opzet als `geografieSchrijven` en `herbouwUitvoeren` in de scheduler —
       de productie-ingang zet hem aan, de standaard niet. Reden: elke toets en
       elk meetharnas onder scripts/ draait cycli in een wegwerpwerkmap juist om
       geen bijwerking op de boom te hebben, en de rapportopslag staat BUITEN
       die werkmap (`RAPPORT_OPSLAG`).

   2 · GEEN ECHTE KLANTCOMMUNICATIE. Geeft de aanroeper geen adapters mee, dan
       bouwt deze module `maakGeisoleerdeOmgeving()`: adapters in testmodus, een
       verzendweg die GOOIT, en één onbereikbare bestemming onder een
       gereserveerd domein. Die functie weigert bovendien te bouwen als
       MAIL_MODUS of CRM_MODUS op `live` staat. `naar_buiten` staat in de
       uitkomst, en hoort nul te zijn.

   ───────────────── WAT DEZE RONDE NIET KAN, EN DAT IS GEMETEN ───────────────
   DE RAPPORTOPSLAG DRAAGT GEEN CONTACTGEGEVEN. `schoonAanvraag()` in
   api/rapport/opslag.js houdt met opzet alleen pand- en gebiedsvelden over:
   "contactgegevens gaan naar het CRM, niet naar de rapportopslag". Een ronde
   die op die opslag staat, heeft dus `contact: null`, en dan geeft
   `geenOntvanger()` bezwaar tegen elke poot die mailt. In de geïsoleerde
   omgeving overrulet `bestemming` dat (dan gaat elk bericht naar het
   onbereikbare testadres); in productie moet het adres uit het CRM komen.

   Dat is de ENIGE externe afhankelijkheid van deze laag, en zij wordt hier
   GEÏSOLEERD en niet verzwegen: `zonder_ontvanger` telt per ronde hoeveel
   dossiers daarop vastliepen, en `ontvangerBron` is de haak waarmee een
   aanroeper met CRM-toegang het adres aanlevert zonder dat deze module het CRM
   hoeft te kennen. Zie §33: isoleer de afhankelijkheid, bereid de activering
   volledig voor, werk verder aan al het andere.
   ========================================================================== */
import {
  plan, werkAf, maakGeisoleerdeOmgeving, TESTBESTEMMING, EINDSTANDEN,
} from '../../../api/rapport/opvolging.js';
import * as opslag from '../../../api/rapport/opslag.js';
import { rapportUit, kwalificatieUit } from '../../../api/rapport/intern-niveaus.js';

/**
 * Hoe vaak deze ronde minimaal moet draaien om haar eigen tabel te kunnen
 * halen, in dagen.
 *
 * DIT GETAL IS AFGELEID EN NIET GEKOZEN: de kortste wachttijd in `ACTIES` is
 * die van `HERINNERING_GEGEVENS` (vijf dagen). Een ronde die zeldzamer draait
 * dan de kortste wachttijd, laat per definitie acties liggen. Eén dag is de
 * grofste korrel waarop een wachttijd van vijf dagen nog op tijd afgaat zonder
 * er vijf te worden.
 */
export const RONDE_DAGEN = 1;

/**
 * Elk dossier dat op schijf staat, met zijn rapportage ernaast.
 *
 * `limiet: Infinity` EN DAT IS EEN BEWUSTE KEUZE. `lijst()` kapt standaard op
 * 200 af en zegt dat zelf in `telling_gaat_over`. Een opvolgronde die de
 * nieuwste 200 dossiers behandelt, laat de oudste stil liggen — en juist die
 * oudste zijn de dossiers waar een wachttijd van vijf dagen al om is. De prijs
 * staat in de uitkomst (`duur_ms`, `gelezen`), want `lijst()` leest per
 * rapportage een meta.json.
 */
export function openstaandeDossiers({ nu = Date.now() } = {}) {
  const l = opslag.lijst({ limiet: Infinity, nu });
  const rijen = [];
  let zonder_dossier = 0;
  let eindstand = 0;
  let verlopen = 0;
  for (const r of l.rapportages) {
    const meta = opslag.lees(r.rapport_id);
    const dossier = meta?.dossier || null;
    if (!dossier) { zonder_dossier += 1; continue; }
    /* EEN VERLOPEN RAPPORTAGE KRIJGT GEEN OPVOLGING. De artefacten worden door
       `ruimVerlopenOp()` weggegooid; een herinnering sturen naar een dossier
       waarvan het rapport al is opgeruimd, zou een link naar niets zijn. */
    if (r.verlopen) { verlopen += 1; continue; }
    if (EINDSTANDEN.includes(dossier.gesprek)) { eindstand += 1; continue; }
    rijen.push({
      rapport_id: r.rapport_id,
      dossier,
      rapport: rapportUit(meta),
      kwalificatie: kwalificatieUit(meta),
      synthetisch: Boolean(meta?.aanvraag?.synthetisch),
    });
  }
  return {
    dossiers: rijen,
    gelezen: l.gelezen,
    duur_ms: l.duur_ms,
    totaal_rapportages: l.totaal,
    zonder_dossier,
    in_eindstand: eindstand,
    verlopen,
  };
}

/* De sleutels die in de momentopname worden geteld. Zij komen uit `plan()`
   zelf en worden hier niet als lijst herhaald, zodat een nieuwe categorie in
   die functie hier niet stil buiten de telling valt. */
const PLANVAKKEN = ['open', 'wacht', 'geblokkeerd', 'gemist'];

/**
 * ÉÉN OPVOLGRONDE OVER ALLE DOSSIERS.
 *
 * @param {boolean} uitvoeren    `false` plant alleen en raakt geen dossier aan
 * @param {object}  adapters     `{mail, crm}`; zonder dit bouwt deze functie de
 *                               geïsoleerde omgeving van §21
 * @param {string}  bestemming   overrulet het e-mailadres van de aanvrager
 * @param {Function} ontvangerBron  `(rij) => ({naam, email}) | null` — de haak
 *                               voor een aanroeper MET CRM-toegang. Zonder haak
 *                               is er geen contactgegeven; zie de kop.
 * @returns {object} de momentopname, in de vorm die `voerAfgeleideUit()`
 *                   stageert en hasht
 */
export async function draaiOpvolgronde({
  nu = Date.now(),
  uitvoeren = false,
  adapters = null,
  bestemming = null,
  ontvangerBron = null,
  omgeving = null,
  bewaar = null,
  log = () => {},
} = {}) {
  const geisoleerd = adapters ? null : maakGeisoleerdeOmgeving({
    ...(bestemming ? { bestemming } : {}),
    ...(omgeving ? { omgeving } : {}),
  });
  const gebruikteAdapters = adapters || geisoleerd.adapters;
  const naarAdres = bestemming || geisoleerd?.bestemming || null;
  const schrijf = bewaar || ((id, dossier) => opslag.werkBij(id, { dossier }));

  const voorraad = openstaandeDossiers({ nu });
  const per_actie = {};
  const vakken = Object.fromEntries(PLANVAKKEN.map((v) => [v, 0]));
  const uitgevoerd = [];
  const geweigerd = [];
  const fouten = [];
  let zonder_ontvanger = 0;
  let met_openstaande_actie = 0;

  for (const rij of voorraad.dossiers) {
    const contact = ontvangerBron ? ontvangerBron(rij) : null;
    /* DRIETALLIG EN NIET TWEE: er IS een ontvanger, er is er GEEN, of er is
       niet naar gevraagd. Alleen het middelste geval is een gebrek. */
    if (ontvangerBron && !contact?.email) zonder_ontvanger += 1;

    const opties = {
      nu, rapport: rij.rapport, kwalificatie: rij.kwalificatie,
      contact, bestemming: naarAdres, adapters: gebruikteAdapters,
    };

    let p;
    try {
      p = plan(rij.dossier, opties);
    } catch (e) {
      fouten.push({ rapport_id: rij.rapport_id, fase: 'plan', waarom: String(e.message || e) });
      continue;
    }
    for (const v of PLANVAKKEN) vakken[v] += (p[v] || []).length;
    for (const r of p.open) per_actie[r.actie] = (per_actie[r.actie] || 0) + 1;
    if (!p.open.length) continue;
    met_openstaande_actie += 1;

    if (!uitvoeren) continue;

    try {
      const u = await werkAf(rij.dossier, opties);
      /* HET DOSSIER WORDT PAS WEGGESCHREVEN ALS ER IETS IS GEBOEKT. `werkAf()`
         geeft het dossier ook terug als er niets is uitgevoerd; dat dan toch
         opschrijven zet een `bijgewerkt`-stempel op een rapportage waar niets
         is gebeurd, en dan is de opslag niet meer van de werkelijkheid te
         onderscheiden. */
      if (u.uitgevoerd.length) schrijf(rij.rapport_id, u.dossier);
      for (const x of u.uitgevoerd) uitgevoerd.push({ rapport_id: rij.rapport_id, ...x });
      for (const x of u.geweigerd) geweigerd.push({ rapport_id: rij.rapport_id, ...x });
    } catch (e) {
      fouten.push({ rapport_id: rij.rapport_id, fase: 'werkAf', waarom: String(e.message || e) });
    }
  }

  const naar_buiten = geisoleerd ? geisoleerd.naarBuiten() : null;
  log(`opvolgronde: ${voorraad.dossiers.length} dossier(s), ${vakken.open} openstaande actie(s), `
    + `${uitgevoerd.length} uitgevoerd, ${geweigerd.length} geweigerd`);

  return {
    _wat: 'Één opvolgronde over alle dossiers in de rapportopslag.',
    gemeten_op: new Date(nu).toISOString(),
    uitvoeren,
    /* WAAR DE ADAPTERS VANDAAN KWAMEN. Zonder dit veld is een ronde met echte
       adapters niet van een geïsoleerde te onderscheiden, en dan zegt
       `naar_buiten: null` niets. */
    omgeving: geisoleerd ? 'GEISOLEERD' : 'MEEGEGEVEN_DOOR_AANROEPER',
    bestemming: naarAdres,
    /* NUL BETEKENT: er is niets aan een weg naar buiten aangeboden. `null`
       betekent dat deze ronde eigen adapters kreeg en het dus niet kon meten. */
    naar_buiten,
    dossiers_gezien: voorraad.dossiers.length,
    met_openstaande_actie,
    ...vakken,
    per_actie,
    uitgevoerd: uitgevoerd.length,
    geweigerd: geweigerd.length,
    regels: { uitgevoerd, geweigerd },
    fouten,
    /* DE ONTBREKENDE SCHAKEL, GETELD. Zie de kop: het e-mailadres staat niet
       in de rapportopslag. `null` = er is geen ontvangerbron meegegeven, dus
       NIET GEMETEN; een getal = zoveel dossiers hadden er geen. */
    zonder_ontvanger: ontvangerBron ? zonder_ontvanger : null,
    voorraad: {
      totaal_rapportages: voorraad.totaal_rapportages,
      zonder_dossier: voorraad.zonder_dossier,
      in_eindstand: voorraad.in_eindstand,
      verlopen: voorraad.verlopen,
      gelezen: voorraad.gelezen,
      duur_ms: voorraad.duur_ms,
    },
  };
}

export { TESTBESTEMMING };
