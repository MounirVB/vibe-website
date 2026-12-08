/* ============================================================================
   GEBIEDSPROFIELEN · DE REGISTERS ACHTER DE §16-KENMERKEN
   ----------------------------------------------------------------------------
   `kenmerken.mjs` is zuiver: hij rekent op invoer en leest niets. Dit bestand
   is de laag die de invoer OPHAALT, en het is de enige van de twee die de
   schijf raakt.

   VIJF REGISTERS, EN ALLE VIJF STAAN AL IN DEZE REPOSITORY OF IN DE
   GENEGEERDE WERKMAP. Dat is de hele reden dat §16-velden 7, 9, 10, 11, 13 en
   14 vandaag te vullen zijn terwijl vier TELLINGEN dat niet zijn: er gaat geen
   enkel verzoek naar buiten.

     data/bewijs/netbeheerders.json        → veld 9
     data/bewijs/bedrijfstakken.json       → veld 7
     data/initiatieven/initiatieven.json   → velden 13 en 14
     .sync/capaciteit/voorraad.json        → velden 10 en 11

   GEMETEN OP 4 DECEMBER 2026 in deze werkboom:
     netbeheerders.json     342 gemeenten, waarvan 311 EENDUIDIG, 21 OVERWEGEND
                            en 10 VERDEELD
     bedrijfstakken.json    342 gemeenten, 21 SBI-secties
     initiatieven.json      10 bekendmakingen over 6 gemeenten
     voorraad.json          AFWEZIG — `existsSync()` gaf false. De velden 10 en
                            11 vervallen daarom met die reden, en dat is geen
                            uitspraak dat er geen congestie is.

   WAAROM DE CAPACITEITSKANT ASYNCHROON IS EN DE REST NIET. De drie
   gecommitte registers zijn een `JSON.parse` van een bestand. De
   capaciteitsvoorraad gaat door `gebiedsstatusVoorGemeente()`, en die is
   `async` — niet omdat zij het netwerk raakt (zij leest de voorraad), maar
   omdat haar terugvalpad `laadBestanden()` dat wel kan. Wij geven de
   bestanden daarom ALTIJD mee uit de voorraad; is er geen voorraad, dan wordt
   er niet gevraagd. Zonder die regel zou een profielafleiding stilletjes
   47 MB kunnen gaan halen.
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { gebiedsstatusVoorGemeente } from '../capaciteit/index.mjs';
import { bestandenUitVoorraad, leesVoorraad } from '../capaciteit/voorraad.mjs';
import { uitbreidingenVoorGebied, dekkingsvoorbehoud } from '../capaciteit/netuitbreidingen.mjs';
import { netbeheerdersleutel } from '../capaciteit/koppeling.mjs';
import { initiatievenVoor, OPLOSSINGEN_PER_SOORT } from '../initiatieven.mjs';
import { kenmerkenVoorGemeente } from './kenmerken.mjs';
import { metKenmerken } from './profiel.mjs';
import { lees as leesProfiel, STANDAARDMAP } from './opslag.mjs';

const WORTEL = resolve(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..'));

export const REGISTERPADEN = Object.freeze({
  netbeheerders: join(WORTEL, 'data', 'bewijs', 'netbeheerders.json'),
  bedrijfstakken: join(WORTEL, 'data', 'bewijs', 'bedrijfstakken.json'),
});

/**
 * Eén register van schijf, of `null` met de reden.
 *
 * GEEN WORP. Een ontbrekend register is in deze laag een UITKOMST: het
 * kenmerk vervalt dan met "dit register is niet meegegeven", en dat is iets
 * anders dan een gebied zonder gegeven. Een worp zou de hele profielafleiding
 * laten stranden op één ontbrekend bestand.
 */
function leesRegister(pad) {
  if (!existsSync(pad)) return { register: null, waarom: `${pad} bestaat niet` };
  try {
    return { register: JSON.parse(readFileSync(pad, 'utf8')), waarom: null };
  } catch (e) {
    return { register: null, waarom: `${pad} is niet te lezen: ${e.message}` };
  }
}

/* Per proces één keer van schijf. Twee registers samen zijn 1,87 MB (gemeten
   4 december 2026: 148.368 + 1.725.038 B); die per gemeente opnieuw parsen zou
   342 keer hetzelfde werk zijn. */
let _geheugen = null;

/** Alleen voor toetsen: het registergeheugen leegmaken. */
export function _vergeetRegisters() {
  _geheugen = null;
}

/** De twee gecommitte registers, één keer gelezen. */
export function laadRegisters({ vers = false } = {}) {
  if (!vers && _geheugen) return _geheugen;
  const nb = leesRegister(REGISTERPADEN.netbeheerders);
  const bt = leesRegister(REGISTERPADEN.bedrijfstakken);
  _geheugen = {
    netbeheerders: nb.register,
    bedrijfstakken: bt.register,
    niet_gelezen: [
      nb.register ? null : { register: 'netbeheerders', waarom: nb.waarom },
      bt.register ? null : { register: 'bedrijfstakken', waarom: bt.waarom },
    ].filter(Boolean),
  };
  return _geheugen;
}

/**
 * De capaciteitskant van de kenmerken: de congestiestand en de
 * netuitbreidingen van één gemeente, uit de WERKKOPIE.
 *
 * Geeft `{congestie: null, uitbreidingen: null, waarom}` zodra er geen
 * voorraad is. `kenmerkNetcongestie(null)` maakt daar het juiste vervallen
 * kenmerk van, met de opdracht om de voorraad te vernieuwen.
 */
export async function laadCapaciteitskenmerken(gemeentecode, { werkmap = null } = {}) {
  const bestanden = bestandenUitVoorraad({ werkmap });
  if (!bestanden) {
    return {
      congestie: null,
      uitbreidingen: null,
      uitbreidingsdekking: null,
      waarom:
        'er is geen capaciteitsvoorraad in de werkmap. De rapportage haalt de brondata-export '
        + 'nooit zelf op — dat is de invariant van voorraad.mjs — dus de velden 10 en 11 '
        + 'vervallen met deze reden.',
    };
  }
  const voorraad = leesVoorraad({ werkmap });
  const congestie = await gebiedsstatusVoorGemeente(gemeentecode, { bestanden });

  /* DE UITBREIDINGEN HANGEN AAN DE GEBIEDEN VAN DE CONGESTIESTAND, en niet aan
     de gemeente: `uitbreidingenVoorGebied()` filtert op voedingsgebied-id's en
     TenneT-congestiegebieden. Zonder gemeten stand is er dus ook geen
     uitbreidingenlijst — en dat is juist, want anders zou de lijst over een
     gebied gaan dat wij niet hebben kunnen vaststellen. */
  const w = congestie?.waarde;
  if (!w) {
    return {
      congestie,
      uitbreidingen: null,
      uitbreidingsdekking: null,
      waarom: 'zonder vastgestelde capaciteitsgebieden is er geen projectenlijst te filteren',
      gemeten_op: voorraad?.gemeten_op || null,
    };
  }
  const projectrijen = bestanden.projecten?.waarde?.rijen || [];
  const uitbreidingen = uitbreidingenVoorGebied({
    voedingsgebieden: (w.voedingsgebieden || []).map((v) => v.identificatie),
    congestiegebieden: (w.tennetstations || []).map((t) => t.identificatie),
    projectrijen,
  });
  /* Het dekkingsvoorbehoud hangt aan de NETBEHEERDER van de gebieden en niet
     aan de gemeente. Is er meer dan één beheerder in beeld, dan is er geen
     enkel voorbehoud dat voor alle gebieden geldt, en dan komt er geen uit. */
  const beheerders = [...new Set((w.voedingsgebieden || [])
    .map((v) => netbeheerdersleutel(v.beheerder)).filter(Boolean))];
  return {
    congestie,
    uitbreidingen,
    uitbreidingsdekking: beheerders.length === 1 ? dekkingsvoorbehoud(beheerders[0]) : null,
    waarom: null,
    gemeten_op: voorraad?.gemeten_op || null,
  };
}

/**
 * De acht §16-kenmerken voor één gemeente, uit alle vijf de registers.
 *
 * @param {string} gemeentecode kale code van vier tekens ('0202')
 */
export async function kenmerkenUitRegisters(gemeentecode, { werkmap = null, peildatum = null } = {}) {
  const reg = laadRegisters();
  const cap = await laadCapaciteitskenmerken(gemeentecode, { werkmap });
  const initiatieven = initiatievenVoor({ gemeentecode: String(gemeentecode) });
  return {
    kenmerken: kenmerkenVoorGemeente({
      gemeentecode,
      netbeheerders: reg.netbeheerders,
      bedrijfstakken: reg.bedrijfstakken,
      congestie: cap.congestie,
      uitbreidingen: cap.uitbreidingen,
      uitbreidingsdekking: cap.uitbreidingsdekking,
      initiatieven,
      oplossingen_per_soort: OPLOSSINGEN_PER_SOORT,
      peildatum: peildatum || cap.gemeten_op || null,
    }),
    /* WAT ER NIET IS GELEZEN, met de reden. Zonder deze lijst leest een leeg
       kenmerk als een leeg gebied. */
    niet_gelezen: [
      ...reg.niet_gelezen,
      ...(cap.waarom ? [{ register: 'capaciteitsvoorraad', waarom: cap.waarom }] : []),
    ],
  };
}

/* ============================================================================
   DE PRODUCTIEINGANG — EEN PROFIEL MET ZIJN §16-KENMERKEN IN ÉÉN AANROEP
   ----------------------------------------------------------------------------
   WAAROM DEZE FUNCTIE BESTAAT, en het is geen gemak.

   GEMETEN OP 5 DECEMBER 2026: `lees()` uit opslag.mjs had twee aanroepers
   buiten de toetsen — `scripts/rapport/engine.mjs` (de rapportageketen) en
   `scripts/seo/pseo/entiteiten.mjs` (de SEO-kandidaten) — en BEIDE lazen het
   bestand zoals het op schijf staat: ZONDER §16-kenmerken. Die kenmerken
   worden met opzet niet bewaard (zie de kop van kenmerken.mjs: de klokken
   lopen uiteen en een bewaarde congestiestand is de dag erna oud), maar het
   gevolg was dat ELKE productielezer een profiel zonder netbeheerder, zonder
   sectorverdeling en zonder congestiestand kreeg — terwijl de afleiding
   bestond, getoetst was en nul verzoeken kost.

   EEN GEGEVEN DAT JE PER ONGELUK KUNT OVERSLAAN, WORDT OVERGESLAGEN. Daarom
   staat hier één ingang die beide stappen doet, en draagt haar uitkomst
   `kenmerken_gelezen` plus `niet_gelezen`, zodat een lezer het verschil ziet
   tussen "dit gebied heeft geen congestie" en "er is hier niets gelezen".

   DE NAAD DIE HIERNA NOG OPEN STAAT, met de precieze plek:
   `scripts/rapport/engine.mjs` regel 598-601 doet vandaag

       const uitProfiel = ent.ok ? leesProfiel(ent.gebied) : { ok: false, … };

   en dat moet worden

       const uitProfiel = ent.ok ? await leesVerrijkt(ent.gebied) : { ok: false, … };

   met `leesVerrijkt` uit dit bestand in plaats van `lees` uit opslag.mjs. De
   omliggende functie is al `async` (zij doet `await cbsGebied(...)` een paar
   regels eerder), dus die `await` kost geen herstructurering. Dat bestand is
   GEDEELD en is door deze werkstroom NIET gewijzigd; `voorRapportage()` draagt
   de kenmerken nu wél, dus die ene regel is alles wat de rapportageketen nog
   van deze koppeling vraagt. De toets
   'de rapportageprojectie draagt de congestiestand' meet de koppeling aan deze
   kant, en niet de regel in dat bestand.
   ========================================================================== */
/**
 * Leest een bewaard profiel EN hangt zijn §16-kenmerken eraan.
 *
 * @param {object} gebied   een entiteit uit ../gebieden/entiteiten.mjs
 * @param {object} [opties]
 * @param {string} [opties.wortel]  de profielmap
 * @param {string} [opties.werkmap] de map met de capaciteitsvoorraad
 * @returns {Promise<{ok:true, profiel, kenmerken_gelezen:boolean, niet_gelezen:object[]}
 *                  |{ok:false, waarom:string}>}
 */
export async function leesVerrijkt(gebied, { wortel = STANDAARDMAP, werkmap = null, peildatum = null } = {}) {
  const r = leesProfiel(gebied, { wortel });
  if (!r.ok || !r.profiel) return r;

  /* ALLEEN EEN GEMEENTE HEEFT §16-KENMERKEN, en dat is een meting en geen
     keuze: alle vijf de registers achter die kenmerken zijn op GEMEENTECODE
     gesleuteld (netbeheerders.json 342 sleutels, bedrijfstakken.json 342,
     initiatieven per gemeentecode, de capaciteitsvoorraad via
     `gebiedsstatusVoorGemeente()`). Voor een provincie- of netgebiedprofiel is
     er dus geen afleiding, en dat staat in de uitkomst in plaats van dat de
     kenmerken stil leeg blijven. */
  if (gebied.soort !== 'gemeente') {
    return {
      ...r,
      kenmerken_gelezen: false,
      niet_gelezen: [{
        register: 'alle vijf',
        waarom:
          `de §16-kenmerken zijn op gemeentecode gesleuteld; voor een ${gebied.soort} bestaat die `
          + 'afleiding niet. Dit is geen gebied zonder netbeheerder of zonder congestiestand.',
      }],
    };
  }

  const code = String(r.profiel.gebied?.identificatie || '').replace(/^GM/, '');
  const { kenmerken, niet_gelezen: nietGelezen } = await kenmerkenUitRegisters(code, { werkmap, peildatum });
  const verrijkt = metKenmerken(r.profiel, kenmerken);
  if (!verrijkt.ok) {
    /* EEN MISLUKTE VERRIJKING MAG HET PROFIEL NIET WEGGOOIEN. De tellingen
       staan er nog; alleen de kenmerken ontbreken, en dat staat erbij. */
    return {
      ...r,
      kenmerken_gelezen: false,
      niet_gelezen: [...nietGelezen, { register: 'kenmerken', waarom: verrijkt.waarom }],
    };
  }
  return {
    ok: true,
    pad: r.pad,
    profiel: verrijkt.profiel,
    kenmerken_gelezen: true,
    niet_gelezen: nietGelezen,
  };
}
