/* ============================================================================
   DE OPVOLGRONDE — DE AANJAGER DIE ER NIET WAS (§20 en §21)
   ----------------------------------------------------------------------------
   GEMETEN GAT (G-d9b84a50, nagemeten 5 december 2026): `werkAf()` en
   `maakOpvolgwachtrij()` in api/rapport/opvolging.js komen buiten dat bestand
   alleen voor in api/test/opvolging.test.mjs. NUL productie-aanroepers. Gevolg:
   de negen opvolgacties van §12 gaan ALLEEN af wanneer een beheerder ze met de
   hand aanzet via POST /niveaus/:id/opvolging, per dossier, per actie.

   WAT DAT COMMERCIEEL KOST, en dat is de hele reden dat dit bestand bestaat:

     · Actie 5, HERINNERING_GEGEVENS, heeft een wachttijd van vijf dagen. Niets
       komt vijf dagen later terug om te kijken, dus gaat zij NOOIT af. Elke
       aanvrager die zijn gegevens niet meteen aanlevert, valt stil.
     · Actie 1 legt de leadfasen RAPPORTAGE_GEGENEREERD en RAPPORTAGE_GELEVERD
       vast. Zonder aanjager blijft elke geleverde lead op fase 0 staan en zijn
       de fasen van de acties 2, 6 en 8 onbereikbaar — `volgendeStatussen()`
       staat één fase vooruit toe.
     · Een rapportagemail die op een tempogrens of een storing mislukte, wordt
       door niemand opnieuw aangeboden.

   ───────────────────── WAT DIT BESTAND NIET IS ──────────────────────────────

   GEEN TWEEDE OPVOLGMOTOR. Het plannen, het wegen van de bezwaren, de
   idempotentiegrendel en het grootboek staan in api/rapport/opvolging.js en
   worden hier UITSLUITEND aangeroepen. Dit bestand doet één ding dat daar
   ontbrak: het LOOPT LANGS DE DOSSIERS. Dat is de sweep, niet de motor.

   GEEN TAAK IN HET SCHEDULERREGISTER, en dat is een gemeten keuze. Het register
   in scripts/sync/scheduler/taken.mjs heeft per ingang `bron`, `dataset`,
   `entiteiten`, `ophalen` en `valideren`: het is een register van DATABRONNEN
   met wijzigingsdetectie en versiebeheer. Een opvolgronde haalt geen bron op en
   heeft geen dataset; haar daar inpassen zou een taak opleveren die de helft van
   het contract leeg laat en waarvan de validatie niets kan zeggen. De
   registratie hoort bij het proces dat de rapportageroutes draait — dezelfde
   plek als `ruimVerlopenOp()`, dat ook een interval is en geen databron.

   GEEN EIGEN OPSLAG. De stand staat in het dossier (`dossier.opvolging`), dus is
   een onderbroken ronde uitgesteld en niet verloren: de volgende ronde plant
   precies wat nog open staat. Dat is dezelfde afweging als in de koptekst van
   `maakOpvolgwachtrij()`.

   ───────────────────── DRIE GRENZEN DIE ERTOE DOEN ──────────────────────────

   1. DROOGLOOP IS EEN EIGEN STAND EN GEEN VLAG DIE IETS HALF DOET. §24 vraagt
      onderscheid tussen preflight, dry-run en geautoriseerde uitvoering. In
      droogloop wordt er GEPLAND en niets uitgevoerd, niets bewaard en niets
      herkanst — de uitkomst zegt wat er zou afgaan.

   2. EEN DOSSIER WORDT NIET AANGEMAAKT OM HET AAN TE MAKEN. Een rapportage
      zonder dossier op schijf krijgt er een in het GEHEUGEN, en hij wordt
      alleen weggeschreven wanneer er werkelijk iets is afgegaan. Zonder die
      regel zou één ronde evenveel dossiers op schijf zetten als er rapportages
      zijn, allemaal leeg — en dan draagt elke rapportage een bestand erbij
      zonder dat er iets is gebeurd.

   3. ZONDER ADAPTERS WORDT ER GEWEIGERD EN NIET STIL NUL GEMELD. Een ronde die
      zonder mailadapter langs tweehonderd dossiers loopt, boekt tweehonderd
      mislukkingen en gebruikt even zoveel aanleidingen op. `voerUit()` vangt
      dat zelf af met `geweigerdDoor: 'ontbrekende adapter'`, maar dan is de
      ronde al gelopen; hier wordt ze niet gestart.
   ========================================================================== */
import { plan, werkAf, openstaandeFouten } from './opvolging.js';
import { nieuwDossier } from './niveaus.js';
import * as standaardOpslag from './opslag.js';
import { grensUitOmgeving } from './omgeving.js';

/* ============================================================================
   DE GRENZEN — MET DE BESTAANDE LEZER
   ----------------------------------------------------------------------------
   Zie de koptekst van api/rapport/wachtrij.js: `Number(process.env.X || n)`
   heeft deze repository drie stille grenzen gekost. `grensUitOmgeving()` valt
   bij een onleesbare waarde terug op de standaard, topt een te hoge waarde af
   en zet de grens nooit uit.

   WAAROM EEN GRENS PER RONDE. Een ronde over tweehonderd dossiers levert bij
   een live adapter tot vier netwerkaanroepen per dossier. De grens is er om een
   ronde begrensd te houden in tijd en in uitgaande verzoeken, en niet om werk
   weg te laten: wat niet aan de beurt komt, staat de volgende ronde nog open.
   `resterend` in de uitkomst zegt hoeveel dat is.
   ========================================================================== */
export const RONDEGRENZEN = Object.freeze({
  dossiers: grensUitOmgeving('OPVOLGING_MAX_PER_RONDE', 50, { max: 1000 }),
  /* Hoeveel mailberichten één ronde opnieuw aanbiedt. Apart van het aantal
     dossiers: een ronde kan nul dossiers raken en toch een backlog hebben. */
  herkansingen: grensUitOmgeving('OPVOLGING_MAX_HERKANSINGEN', 25, { max: 500 }),
});

/** De statussen waarop een rapportage opvolging verdient. */
export const OPVOLGBARE_STATUS = Object.freeze(['GEREED']);

/**
 * Eén ronde over de dossiers, plus de mailbacklog.
 *
 * @param {object} o
 * @param {{mail: object, crm: object}} o.adapters  de twee adapters
 * @param {boolean} [o.droogloop]   plannen en niets uitvoeren
 * @param {number}  [o.nu]          de klok, zodat een toets een wachttijd kan meten
 * @param {object}  [o.opslag]      de opslaglaag; injecteerbaar voor een toets
 * @param {number}  [o.limiet]      overschrijft `RONDEGRENZEN.dossiers`
 * @param {object}  [o.basis]       extra opties voor `plan()`/`voerUit()`, zoals
 *                                  `contact` en `bestemming` in een geïsoleerde
 *                                  omgeving
 * @param {string}  [o.door]        wie de ronde aanzette; komt in het grootboek
 */
export async function opvolgronde({
  adapters = null,
  droogloop = false,
  nu = Date.now(),
  opslag = standaardOpslag,
  limiet = null,
  basis = {},
  door = 'de opvolgronde',
} = {}) {
  const begonnen = Date.now();
  const grens = limiet === null ? RONDEGRENZEN.dossiers : Math.max(0, Math.floor(Number(limiet) || 0));

  /* GRENS 3: zonder adapters wordt er niet gelopen. */
  if (!droogloop && (!adapters?.mail || !adapters?.crm)) {
    return {
      ok: false,
      droogloop,
      waarom: 'een opvolgronde zonder mail- EN CRM-adapter boekt per dossier een mislukking en '
        + 'gebruikt de aanleiding op; geef beide adapters mee, of draai met droogloop: true',
      dossiers: { bekeken: 0, geraakt: 0, resterend: null },
      regels: [],
      herkansingen: null,
      adapterstand: adapterModi(adapters),
    };
  }

  const inv = opslag.lijst({ limiet: Number.MAX_SAFE_INTEGER, nu });
  const kandidaten = inv.rapportages.filter((r) => (
    OPVOLGBARE_STATUS.includes(r.status) && r.verlopen !== true
  ));

  const regels = [];
  let geraakt = 0;
  let uitgevoerd = 0;
  let geweigerd = 0;
  for (const rij of kandidaten.slice(0, grens)) {
    const meta = opslag.lees(rij.rapport_id);
    if (!meta) continue;

    /* GRENS 2: in het geheugen, en alleen bewaren als er iets gebeurt. */
    const bestaand = meta.dossier || null;
    const dossier = bestaand || nieuwDossier({ rapport_id: rij.rapport_id, nu });

    const ctx = {
      ...basis,
      /* GEEN META-TERUGVAL VOOR HET RAPPORT, en dat is hier juist in plaats van
         onvolledig: deze ronde raakt alleen GEREDE rapportages, en die hebben
         een `rapport.json`. Een MISLUKT of IN_BEHANDELING rapportage heeft geen
         levering om op te volgen en staat niet in `OPVOLGBARE_STATUS`. */
      rapport: opslag.leesRapport(rij.rapport_id),
      kwalificatie: meta.aanvraag?.kwalificatie ?? null,
      /* `geleverd` IS HET AFLEVERFEIT en niet een vermoeden: api/rapport/index.js
         zet het veld uitsluitend wanneer de mail werkelijk is uitgegaan. Het is
         daarmee de enige grond waarop deze ronde de leadfasen mag vastleggen in
         een productiestand waar geen e-mailadres meer bestaat. */
      geleverd: meta.geleverd || null,
      nu,
      door,
      adapters,
    };

    const p = plan(dossier, ctx);
    const open = p.open.map((r) => r.actie);
    const fouten = openstaandeFouten(dossier);

    if (droogloop) {
      if (open.length) geraakt += 1;
      regels.push({
        rapport_id: rij.rapport_id,
        dossier_op_schijf: Boolean(bestaand),
        zou_afgaan: open,
        wacht: p.wacht.map((r) => ({ actie: r.actie, klaarOp: r.klaarOp })),
        geblokkeerd: p.geblokkeerd.map((r) => ({ actie: r.actie, waarom: r.waarom })),
        openstaande_fouten: fouten.length,
      });
      continue;
    }

    if (open.length === 0) {
      regels.push({
        rapport_id: rij.rapport_id,
        dossier_op_schijf: Boolean(bestaand),
        afgegaan: [],
        geweigerd: [],
        bewaard: false,
        openstaande_fouten: fouten.length,
      });
      continue;
    }

    const u = await werkAf(dossier, ctx);
    geraakt += 1;
    uitgevoerd += u.uitgevoerd.filter((x) => x.ok).length;
    geweigerd += u.uitgevoerd.filter((x) => !x.ok).length + u.geweigerd.length;

    /* BEWAREN ALLEEN WANNEER ER IETS IS GEBOEKT. `werkAf()` geeft het dossier
       altijd terug, ook ongewijzigd; `uitgevoerd` is leeg wanneer elke actie
       vóór de boeking is geweigerd (lekpoort, ontvangerpoort, onbekende lead).
       Dan is er niets om vast te leggen en blijft de schijf ongemoeid. */
    const bewaren = u.uitgevoerd.length > 0;
    if (bewaren) opslag.werkBij(rij.rapport_id, { dossier: u.dossier });

    regels.push({
      rapport_id: rij.rapport_id,
      dossier_op_schijf: Boolean(bestaand),
      afgegaan: u.uitgevoerd.filter((x) => x.ok).map((x) => x.actie),
      geweigerd: [...u.uitgevoerd.filter((x) => !x.ok), ...u.geweigerd]
        .map((x) => ({ actie: x.actie, waarom: x.waarom })),
      bewaard: bewaren,
      openstaande_fouten: openstaandeFouten(u.dossier).length,
    });
  }

  /* ==========================================================================
     DE MAILBACKLOG — ÉÉN AANROEP, EN ZIJ ZIT IN DE ADAPTER
     --------------------------------------------------------------------------
     `herkansAlles()` weet welke berichten mogen: niet binnen de wachttijd,
     nooit een definitieve weigering, nooit een NIET GEMETEN mislukking zonder
     benoemde opdracht. Die beslissing hoort bij het afleverboek en niet hier;
     deze ronde is alleen de klok die hem aanroept.
     ======================================================================== */
  let herkansingen = null;
  if (!droogloop && typeof adapters.mail?.herkansAlles === 'function') {
    herkansingen = await adapters.mail.herkansAlles({ max: RONDEGRENZEN.herkansingen });
  }

  return {
    ok: true,
    droogloop,
    waarom: null,
    dossiers: {
      opvolgbaar: kandidaten.length,
      bekeken: Math.min(kandidaten.length, grens),
      geraakt,
      resterend: Math.max(0, kandidaten.length - grens),
      grens,
    },
    acties: { afgegaan: uitgevoerd, geweigerd },
    regels,
    herkansingen,
    adapterstand: adapterModi(adapters),
    duur_ms: Date.now() - begonnen,
  };
}

/* ============================================================================
   WAT ER WERKELIJK NAAR BUITEN KON — EN DUS OF DEZE RONDE IETS BETEKENDE
   ----------------------------------------------------------------------------
   Een ronde die vijftig acties als afgegaan meldt terwijl beide adapters in
   testmodus staan, heeft niets verstuurd. Dat onderscheid staat in de uitkomst
   en niet in de kop van een logregel; `adapterstand()` in api/rapport/beheer.js
   maakt dezelfde uitspraak voor het dashboard, en `verzendt: null` betekent daar
   en hier hetzelfde: er is geen adapter, dus NIET GEMETEN.
   ========================================================================== */
export function adapterModi(adapters) {
  const stand = (a) => (a ? { modus: a.modus ?? null, verzendt: a.modus === 'live' } : { modus: null, verzendt: null });
  return { mail: stand(adapters?.mail), crm: stand(adapters?.crm) };
}
