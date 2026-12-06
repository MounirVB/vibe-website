/* ============================================================================
   SCHEDULER — DE AFGELEIDE LAGEN: ÉÉN ATOMAIRE BEWARING VOOR ALLE VIER
   ----------------------------------------------------------------------------
   §34 noemt na de gebiedsprofielen nog vier stappen die de cyclus moest leren:
   de geografische herberekening, de SEO-publicatiekandidaten, de
   Authority-producten en de dashboardstatussen. Alle vier leveren hetzelfde
   soort uitkomst op — een momentopname die bij een bronversie hoort — en alle
   vier hebben dezelfde eis uit §37: een mislukte berekening mag geen
   onvolledige momentopname als actuele versie activeren.

   DAAROM STAAT DIE BEWARING HIER ÉÉN KEER en niet vier keer. Het is dezelfde
   drietrap als `opslag.mjs::stageerVersie()` → `bevestigVersie()`, met
   dezelfde reden en dezelfde `schrijfAtomisch()`:

     1. STAGEREN   naar `afgeleiden/<laag>/stage/<taak>.json`. Niemand leest dat
        pad. Valt het proces hier om, dan is er een weesbestand en verder niets.
     2. BEVESTIGEN de gestageerde bytes worden OPNIEUW van schijf gelezen,
        geparseerd en gehasht. Wijkt de hash af, dan gaat het bestand naar
        `onderbroken/` en wordt `actueel.json` NIET aangeraakt.
     3. AANWIJZEN  nu pas wordt `actueel.json` vervangen, via tmp + fsync +
        rename.

   WAAROM NIET `stageerVersie()` HERGEBRUIKEN. Die functie hangt onder
   `bronnen/<bron>/` en draagt daar de bronidentiteit: zijn versiebestanden
   heten naar de `inhoudshash()` van een BRONVERSIE, en `herstel()` wandelt
   precies die boom af om een aanwijzing naar een verdwenen bronversie te laten
   terugvallen. Een afgeleide laag is geen bron: zij hangt aan een bronversie en
   heeft geen eigen plek in het taakregister, de integratiestaat of de
   backoffladder. Ze onder `bronnen/` schuiven zou `bronnenInOpslag()` vier
   bronnen laten melden die niet bestaan. De DRIETRAP is hier wel dezelfde, en
   dat is wat de invariant draagt.

   WAT GEEN ENKELE LAAG HIER DOET: een gecommit bestand schrijven. Geen HTML,
   geen dataset in de repositoriewortel, geen bestand in `uitvoer/`. Dezelfde
   grens die `invalidatie.mjs` in zijn kop stelt en die `scheduler.mjs` in zijn
   kop herhaalt, en zij is hier niet opgerekt — een momentopname in de werkmap
   is een meting, geen publicatie.
   ========================================================================== */
import {
  mkdirSync, existsSync, readFileSync, readdirSync, renameSync, rmSync,
  openSync, writeSync, fsyncSync, closeSync, statSync,
} from 'node:fs';
import { join } from 'node:path';
import { inhoudshash } from '../../rapport/actualisatie.mjs';
import { schrijfAtomisch, journaliseer, REGEL } from './opslag.mjs';

/**
 * De afgeleide lagen die §34 na de gebiedsprofielen noemt, plus de opvolgronde.
 *
 * DE OPVOLGRONDE IS ER OP 5 DECEMBER 2026 BIJ GEKOMEN — G-d9b84a50. Zij hoort
 * in deze lijst en niet in `taakregister()`: zij haalt niets op, zij leest de
 * dossiers die er al zijn. Zie de kop van `opvolgronde.mjs` voor waarom een
 * brontaak hier de verkeerde vorm zou zijn.
 */
export const LAAG = {
  GEOGRAFIE: 'geografie',
  SEO_KANDIDATEN: 'seo-kandidaten',
  AUTHORITY_PRODUCTEN: 'authority-producten',
  DASHBOARD: 'dashboard',
  OPVOLGING: 'opvolging',
};

const VEILIG = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,80}$/;
function veilig(deel, wat) {
  if (typeof deel !== 'string' || !VEILIG.test(deel) || deel.includes('..')) {
    throw new Error(`'${deel}' is geen geldige ${wat}: alleen letters, cijfers, punt, liggend streepje en koppelteken`);
  }
  return deel;
}

function laagmap(o, laag) {
  if (!Object.values(LAAG).includes(laag)) {
    throw new Error(`'${laag}' is geen afgeleide laag; bekend zijn ${Object.values(LAAG).join(', ')}`);
  }
  return join(o.werkmap, 'afgeleiden', veilig(laag, 'laagnaam'));
}

/**
 * Stap 1 — de momentopname naar een pad dat NIEMAND leest.
 *
 * De hash komt van `inhoudshash()` uit `actualisatie.mjs`, en dus met dezelfde
 * vluchtige velden eruit als bij een bronversie. Een eigen hashfunctie hier zou
 * betekenen dat een afgeleide laag elke cyclus "gewijzigd" heet omdat er een
 * tijdstempel in staat — en dan is het getal `ongewijzigd` niets meer waard.
 */
export function stageerAfgeleide(o, laag, taakId, momentopname) {
  veilig(taakId, 'taak-id');
  const map = join(laagmap(o, laag), 'stage');
  mkdirSync(map, { recursive: true });
  const pad = join(map, `${taakId}.json`);
  const hash = inhoudshash(momentopname);
  const tekst = `${JSON.stringify({ hash, gestageerd: new Date().toISOString(), momentopname }, null, 2)}\n`;
  const fd = openSync(pad, 'w');
  try {
    writeSync(fd, tekst);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  return { pad, hash, bytes: Buffer.byteLength(tekst) };
}

/** Een gestageerde momentopname verwerpen. Hij gaat naar `onderbroken/`, nooit weg. */
export function verwerpAfgeleide(o, laag, taakId, waarom) {
  const stagepad = join(laagmap(o, laag), 'stage', `${veilig(taakId, 'taak-id')}.json`);
  if (!existsSync(stagepad)) return null;
  const doelmap = join(laagmap(o, laag), 'onderbroken');
  mkdirSync(doelmap, { recursive: true });
  const doel = join(doelmap, `${taakId}-${Date.now()}.json`);
  renameSync(stagepad, doel);
  journaliseer(o, REGEL.AFGELEIDE_VERWORPEN, {
    laag, taak_id: taakId, waarom: String(waarom), bewaard_als: doel.slice(o.werkmap.length + 1),
  });
  return doel;
}

/**
 * Stap 2 en 3 — HERLEZEN, hash vergelijken, hernoemen, en dan pas aanwijzen.
 *
 * Het herlezen is de enige stap die een half weggeschreven momentopname kan
 * tegenhouden. Een bevestiging die de bytes niet terugleest, bevestigt een
 * aanname — en dan is de hele drietrap versiering.
 */
export function bevestigAfgeleide(o, laag, taakId, verwachteHash, { bronhashes = {} } = {}) {
  const stagepad = join(laagmap(o, laag), 'stage', `${veilig(taakId, 'taak-id')}.json`);
  if (!existsSync(stagepad)) {
    return { ok: false, waarom: `er staat geen gestageerde momentopname op ${stagepad}` };
  }
  let inhoud;
  try {
    inhoud = JSON.parse(readFileSync(stagepad, 'utf8'));
  } catch (e) {
    verwerpAfgeleide(o, laag, taakId, `de gestageerde bytes zijn geen geldige JSON (${e.message})`);
    return { ok: false, waarom: 'de gestageerde bytes zijn geen geldige JSON; dit wordt niet de actuele momentopname' };
  }
  const herberekend = inhoudshash(inhoud?.momentopname);
  if (!inhoud?.hash || herberekend !== inhoud.hash || (verwachteHash && verwachteHash !== herberekend)) {
    verwerpAfgeleide(o, laag, taakId,
      `de hash van de gestageerde bytes (${herberekend}) wijkt af van de verwachte (${verwachteHash || inhoud?.hash})`);
    return { ok: false, waarom: 'de hash van de gestageerde bytes klopt niet met de verwachte hash' };
  }

  const versiemap = join(laagmap(o, laag), 'versies');
  mkdirSync(versiemap, { recursive: true });
  const versiepad = join(versiemap, `${herberekend}.json`);
  /* Bestaat deze versie al, dan heeft deze cyclus dezelfde uitkomst berekend.
     De bestaande versie BLIJFT staan: de eerste bevestiging is de historische
     waarheid, net als bij een bronversie. */
  if (existsSync(versiepad)) rmSync(stagepad, { force: true });
  else renameSync(stagepad, versiepad);

  const vorige = actueleAfgeleide(o, laag);
  const aanwijzing = {
    laag,
    hash: herberekend,
    vorige_hash: vorige?.hash || null,
    /* ONGEWIJZIGD IS EEN UITKOMST EN GEEN FOUT. Dit is het getal waarmee een
       beheerder kan zien dat de scheduler niet elke nacht de hele voorraad
       herbouwt: dezelfde hash betekent dat deze laag niets te doen had. */
    ongewijzigd: Boolean(vorige?.hash) && vorige.hash === herberekend,
    versiepad: versiepad.slice(o.werkmap.length + 1),
    bevestigd: new Date().toISOString(),
    taak_id: taakId,
    /* WAARAAN HANGT DEZE MOMENTOPNAME. Zonder deze velden is een afgeleide
       versie niet terug te voeren op de bronversies waaruit zij komt, en dan is
       de keten van §36 niet na te meten maar te geloven. */
    bronhashes,
  };
  schrijfAtomisch(join(laagmap(o, laag), 'actueel.json'), `${JSON.stringify(aanwijzing, null, 2)}\n`);
  return { ok: true, ...aanwijzing };
}

/** De aanwijzing naar de actuele momentopname van deze laag, of null. */
export function actueleAfgeleide(o, laag) {
  const pad = join(laagmap(o, laag), 'actueel.json');
  if (!existsSync(pad)) return null;
  try { return JSON.parse(readFileSync(pad, 'utf8')); } catch { return null; }
}

/** De inhoud van de actuele momentopname, of null. */
export function actueleMomentopname(o, laag) {
  const a = actueleAfgeleide(o, laag);
  if (!a?.hash) return null;
  return leesAfgeleide(o, laag, a.hash);
}

export function leesAfgeleide(o, laag, hash) {
  const pad = join(laagmap(o, laag), 'versies', `${veilig(hash, 'versiehash')}.json`);
  if (!existsSync(pad)) return null;
  try { return JSON.parse(readFileSync(pad, 'utf8')).momentopname; } catch { return null; }
}

/** Alle bewaarde momentopnamen van deze laag, oudste eerst. Hier wordt nooit gewist. */
export function afgeleideVersies(o, laag) {
  const map = join(laagmap(o, laag), 'versies');
  if (!existsSync(map)) return [];
  return readdirSync(map)
    .filter((n) => n.endsWith('.json'))
    .map((n) => {
      const pad = join(map, n);
      const s = statSync(pad);
      return { hash: n.replace(/\.json$/, ''), bytes: s.size, mtime: s.mtimeMs };
    })
    .sort((a, b) => a.mtime - b.mtime);
}

/**
 * De volle gang voor ÉÉN afgeleide laag: berekenen, stageren, bevestigen.
 *
 * `bereken()` mag gooien. Dan is er GEEN bevestiging en blijft `actueel.json`
 * naar de vorige, volledige momentopname wijzen — dat is de harde eis van §37,
 * en hij staat hier en niet in vier aanroepers. De fout komt terug in de
 * uitkomst en wordt niet ingeslikt: de aanroeper beslist of hij de cyclus
 * daarmee laat mislukken.
 */
export function voerAfgeleideUit(o, laag, taakId, bereken, { bronhashes = {}, haak = null, vanaf = null } = {}) {
  /* `vanaf` IS GEEN GEMAK MAAR EEN MEETCORRECTIE. Twee van de vier lagen
     rekenen ASYNCHROON en dus buiten deze functie; `bereken()` geeft bij die
     twee een al berekende momentopname terug. Zonder `vanaf` meet `duur_ms`
     dan alleen het stageren en bevestigen. Gemeten gevolg: de Authority-laag
     meldde 13 ms terwijl `bouwUitgifte()` in dezelfde sessie 237 ms kostte —
     een getal dat klopte met wat het mat en loog over wat het leek te meten.
     De aanroeper die buiten deze functie rekent, geeft daarom zijn eigen
     starttijd mee. */
  const t0 = vanaf || Date.now();
  let momentopname;
  try {
    momentopname = bereken();
  } catch (e) {
    journaliseer(o, REGEL.AFGELEIDE_MISLUKT, { laag, taak_id: taakId, waarom: String(e.message || e) });
    return {
      laag, ok: false, waarom: String(e.message || e), duur_ms: Date.now() - t0,
      hash: null, ongewijzigd: null, momentopname: null,
    };
  }
  const stage = stageerAfgeleide(o, laag, taakId, momentopname);
  /* HET ONDERBREKINGSPUNT, op dezelfde plek als in `verwerkBron()`: ná het
     stageren en vóór de bevestiging. Alleen hier kan een toets een proces laten
     wegvallen zonder iets te hoeven doden. */
  if (haak) haak({ laag, taakId, stage, momentopname });
  const bev = bevestigAfgeleide(o, laag, taakId, stage.hash, { bronhashes });
  if (!bev.ok) {
    journaliseer(o, REGEL.AFGELEIDE_MISLUKT, { laag, taak_id: taakId, waarom: bev.waarom });
    return {
      laag, ok: false, waarom: bev.waarom, duur_ms: Date.now() - t0,
      hash: stage.hash, ongewijzigd: null, momentopname: null,
    };
  }
  journaliseer(o, REGEL.AFGELEIDE_BIJGEWERKT, {
    laag, taak_id: taakId, hash: bev.hash, vorige_hash: bev.vorige_hash,
    ongewijzigd: bev.ongewijzigd, duur_ms: Date.now() - t0, bytes: stage.bytes,
  });
  return {
    laag,
    ok: true,
    hash: bev.hash,
    vorige_hash: bev.vorige_hash,
    ongewijzigd: bev.ongewijzigd,
    bytes: stage.bytes,
    duur_ms: Date.now() - t0,
    momentopname,
  };
}
