#!/usr/bin/env node
/* ============================================================================
   §18 BESTAANDE INFRASTRUCTUUR — READ-ONLY INVENTARISATIE MET ZES STANDEN
   ----------------------------------------------------------------------------
     node scripts/release/infrastructuur.mjs            de inventarisatie
     node scripts/release/infrastructuur.mjs --json     machineleesbaar
     node scripts/release/infrastructuur.mjs --meet     de momentopname VERVERSEN
     node scripts/release/infrastructuur.mjs --google   de Google-toegang meten

   §18 letterlijk: *"Gebruik beschikbare rechtmatige toegang voor read-only
   controles van de bestaande Vibe-infrastructuur."* Daarna negen controles, zes
   onderscheiden standen, en twee harde grenzen: *"Toon geen secrets in logs of
   rapportages"* en *"Geen wijzigingen aan productie tijdens deze
   inventarisatie."*

   ──────────────────────── WAT HIER WERKELIJK IS GEMETEN ─────────────────────
   Dit is geen plan en geen aanname. Op 5 december 2026 bleek de aangenomen
   stand van deze repository op twee punten ONJUIST, en beide staan in
   `docs/strategisch-dossier/gedeeltelijk.mjs` als grond onder PROD-06:

     1. "er is GEEN servicedefinitie die de scheduler als eigen proces
        uitrolt — welke host en met welk interval is een uitrolbesluit."
        GEMETEN ONJUIST. Het Railway-project draagt een CRON-dienst
        `vibe-intel-planner` met schema `0 * * * *`, stand Completed, en een
        volgende run binnen het uur. Host en interval zijn geen open besluit
        maar een draaiende instelling.

     2. "geen servicedefinitie en geen schaalbesluit" voor de workers.
        GEMETEN ONJUIST op de eerste helft: `vibe-intel-worker` draait als
        eigen dienst met `npm run worker` en numReplicas 1.

   HET DERDE PUNT IS ERGER EN STOND IN GEEN ENKELE GROND. De dienst die de
   publieke API draait — `vibe-website-api`, Online op een eigen domein —
   draait de commit van `main`, en die commit draagt onder `api/` precies VIER
   bestanden: package.json, package-lock.json, server.js en test/api.test.mjs.
   De hele acquisitiemotor (`api/rapport/**`, `api/adapters/**`) zit er niet in.
   Gemeten gevolg: `GET /health` geeft `{"ok":true}` en
   `GET /api/public/site/kwalificatie` geeft HTTP 404. De aanvraagroute bestaat
   in productie NIET. Dat is de eerste commerciële prioriteit van §25 en het
   staat nergens anders in dit dossier.

   ──────────────────────────── DRIETALLIG, NOOIT TWEE ────────────────────────
   Elke bevinding draagt één van de ZES standen die UIT §18 worden gelezen, of
   `null`. `null` betekent NIET GEMETEN en is géén synoniem van "werkt niet":
   het verschil tussen 'Configuratie ontbreekt' en 'Bevoegdheid ontbreekt'
   bepaalt of iemand iets moet invullen of iets moet toestaan, en "ik kon het
   niet lezen" is geen van beide.

   ──────────────────────── GEEN SECRET, OOK NIET PER ONGELUK ─────────────────
   De momentopname bevat van elke omgevingsvariabele alleen de NAAM. De
   verversstand (`--meet`) leest `railway variables --json` en gooit de waarden
   weg vóórdat er iets wordt weggeschreven; er is geen pad waarlangs een waarde
   in het bestand of op stdout komt. `--google` leest een dienstaccountsleutel
   uit de omgeving en drukt daarvan alleen af: of hij bestaat, of hij als JSON
   leesbaar is, het GCP-project, het domein van het dienstaccount en de
   HTTP-codes van de twee read-only aanroepen.

   ──────────────────────────── EN HET WIJZIGT NIETS ──────────────────────────
   Alle gebruikte Railway-commando's zijn leescommando's (`status`, `variables`,
   `volume list`, `postgres pitr status`, `domain list`). `railway domain`
   ZONDER subcommando maakt een domein aan en wordt hier daarom nergens
   aangeroepen. De HTTP-proeven zijn GET-verzoeken op routes die niets
   aanmaken; de aanvraagroute wordt met GET geraakt juist omdat die methode
   daar niet bestaat.
   ========================================================================== */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';

import { OPDRACHTEN, lijstUitParagraaf } from './lib/opdrachtlijsten.mjs';

const DIT_BESTAND = fileURLToPath(import.meta.url);
export const WORTEL = resolve(dirname(DIT_BESTAND), '..', '..');
export const MOMENTOPNAME = join(WORTEL, 'data', 'infrastructuur', 'railway-productie.json');

/* ----------------------------------------------------------------------------
   DE ZES STANDEN EN DE NEGEN CONTROLES — UIT §18 EN NIET HIER OPGESCHREVEN
-------------------------------------------------------------------------- */
/** De sleutel van een stand: de tekst uit §18, machineleesbaar gemaakt. */
export function standSleutel(tekst) {
  return String(tekst).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');
}

export function standenUitOpdracht(pad = OPDRACHTEN.FA) {
  const l = lijstUitParagraaf(pad, 18, { aanloop: /onderscheid/ });
  if (!l.ok) return { ok: false, waarom: l.waarom, standen: [] };
  return {
    ok: true,
    waarom: null,
    standen: l.namen.map((tekst) => ({ sleutel: standSleutel(tekst), tekst })),
  };
}

export function controlesUitOpdracht(pad = OPDRACHTEN.FA) {
  const l = lijstUitParagraaf(pad, 18, { aanloop: /^Controleer:$/ });
  if (!l.ok) return { ok: false, waarom: l.waarom, controles: [] };
  return { ok: true, waarom: null, controles: l.namen };
}

/* ============================================================================
   DE MOMENTOPNAME VERVERSEN — ALLEEN LEESCOMMANDO'S
   ========================================================================== */
function railway(args) {
  try {
    return { ok: true, uit: execFileSync('railway', args, { encoding: 'utf8', timeout: 90_000 }) };
  } catch (e) {
    return { ok: false, waarom: String(e.message || e).slice(0, 300), uit: '' };
  }
}

/** Alleen de NAMEN van de variabelen van een dienst. De waarden worden hier
 *  weggegooid en komen nergens in een uitvoer of een bestand terecht. */
export function variabelenamen(dienst) {
  const r = railway(['variables', '--service', dienst, '--json']);
  if (!r.ok) return { gemeten: false, waarom: r.waarom, namen: [] };
  try {
    const o = JSON.parse(r.uit);
    return { gemeten: true, waarom: null, namen: Object.keys(o).sort() };
  } catch (e) {
    return { gemeten: false, waarom: `de uitvoer van railway variables is geen JSON: ${e.message}`, namen: [] };
  }
}

async function http(url, { methode = 'GET' } = {}) {
  try {
    const a = await fetch(url, { method: methode, redirect: 'manual', signal: AbortSignal.timeout(25_000) });
    return { gemeten: true, status: a.status, type: a.headers.get('content-type') ?? null };
  } catch (e) {
    return { gemeten: false, status: null, waarom: String(e.message || e).slice(0, 200) };
  }
}

/**
 * De volledige momentopname opnieuw meten.
 *
 * ELKE STAP KAN AFZONDERLIJK MISLUKKEN en zet dan `gemeten: false` met een
 * reden. Een mislukte stap mag de andere acht niet meesleuren: dat zou een
 * ontbrekende CLI laten lezen als een ontbrekende infrastructuur.
 */
export async function meetLive({ proeven = [] } = {}) {
  const opname = {
    gemeten_op: new Date().toISOString().slice(0, 10),
    gemeten_met: 'scripts/release/infrastructuur.mjs --meet',
    toelichting: 'Uitsluitend leescommando\'s. Van omgevingsvariabelen staan ALLEEN namen in dit bestand.',
    railway: { gemeten: false, waarom: null },
    diensten: [],
    volumes: { gemeten: false, waarom: null, regels: [] },
    backup: { gemeten: false, waarom: null, pitr: null, archiefbucket: null, ha: null },
    http: [],
  };

  const wie = railway(['whoami']);
  opname.railway.ingelogd = wie.ok;
  if (!wie.ok) {
    opname.railway.waarom = `railway whoami gaf geen uitslag: ${wie.waarom}`;
    return opname;
  }

  const st = railway(['status', '--json']);
  if (!st.ok) {
    opname.railway.waarom = `railway status gaf geen uitslag: ${st.waarom}`;
  } else {
    try {
      const o = JSON.parse(st.uit);
      opname.railway.gemeten = true;
      opname.railway.project = o.name ?? null;
      opname.railway.project_id = o.id ?? null;
      opname.railway.omgevingen = (o.environments?.edges ?? []).map((e) => e.node?.name).filter(Boolean);
      const si = o.environments?.edges?.[0]?.node?.serviceInstances?.edges ?? [];
      for (const e of si) {
        const n = e.node;
        const d = n.latestDeployment ?? {};
        opname.diensten.push({
          naam: n.serviceName,
          bron: n.source?.image ? { soort: 'image', waarde: n.source.image } : { soort: 'repo', waarde: n.source?.repo ?? null },
          startcommando: n.startCommand ?? null,
          replicas: n.numReplicas ?? null,
          cron: n.cronSchedule ?? null,
          volgende_cronrun: n.nextCronRunAt ?? null,
          dienstdomeinen: (n.domains?.serviceDomains ?? []).map((x) => ({ domein: x.domain, poort: x.targetPort ?? null })),
          eigen_domeinen: (n.domains?.customDomains ?? []).map((x) => ({ domein: x.domain, poort: x.targetPort ?? null })),
          laatste_uitrol: { stand: d.status ?? null, op: d.createdAt ?? null, commit: d.meta?.commitHash ?? null, tak: d.meta?.branch ?? null },
          actieve_uitrollen: (n.activeDeployments ?? []).length,
          tracing: n.tracingEnabled ?? null,
          auto_instrumentatie: n.autoInstrumentationEnabled ?? null,
          variabelen: variabelenamen(n.serviceName),
        });
      }
    } catch (e) {
      opname.railway.waarom = `de uitvoer van railway status is geen JSON: ${e.message}`;
    }
  }

  const vol = railway(['volume', 'list']);
  if (vol.ok) {
    opname.volumes.gemeten = true;
    opname.volumes.regels = vol.uit.split('\n').map((r) => r.trim())
      .filter((r) => /^(Volume|Attached to|Mount path|Storage used|Status):/.test(r));
  } else opname.volumes.waarom = vol.waarom;

  const db = opname.diensten.find((d) => d.bron?.soort === 'image' && /postgres/i.test(String(d.bron.waarde)));
  if (db) {
    const p = railway(['postgres', 'pitr', 'status', '--service', db.naam]);
    if (p.ok) {
      opname.backup.gemeten = true;
      opname.backup.dienst = db.naam;
      const lees = (label) => {
        const r = p.uit.split('\n').find((x) => x.trim().startsWith(label));
        return r ? r.split(':').slice(1).join(':').trim() : null;
      };
      opname.backup.pitr = lees('PITR');
      opname.backup.archiefbucket = lees('Archive bucket');
      opname.backup.ha = lees('HA cluster');
    } else opname.backup.waarom = p.waarom;
  } else {
    opname.backup.waarom = 'geen dienst met een postgres-image gevonden in de momentopname';
  }

  for (const pr of proeven) {
    const r = await http(pr.url, { methode: pr.methode });
    opname.http.push({ ...pr, ...r });
  }
  return opname;
}

/* ============================================================================
   DE GOOGLE-TOEGANG — §19 STAP 1 OP DE BESTAANDE SLEUTEL
   ----------------------------------------------------------------------------
   Draaien met de bestaande configuratie, zonder die sleutel ooit af te drukken:

     railway run --service vibe-intel-worker -- \
       node scripts/release/infrastructuur.mjs --google

   WAAROM DIT HIER STAAT EN NIET IN EEN DOCUMENT. `intelligence/src/analytics/
   gsc.ts` draagt in zijn kop een meting van 1 november 2026 die zegt: de
   sleutel werkt, maar `GET /webmasters/v3/sites` geeft HTTP 403 omdat de
   Search Console API in het GCP-project UIT staat. Op 5 december 2026 is dat
   HERMETEN en de uitslag is VERANDERD — zie de momentopname. Een meting in een
   codecommentaar verjaart zonder dat iets omvalt; een meetstand niet.
   ========================================================================== */
function base64url(b) { return Buffer.from(b).toString('base64url'); }

async function googleToken(sleutel, scope) {
  const nu = Math.floor(Date.now() / 1000);
  const kop = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const lijf = base64url(JSON.stringify({
    iss: sleutel.client_email, scope, aud: 'https://oauth2.googleapis.com/token', iat: nu, exp: nu + 3600,
  }));
  const sig = crypto.createSign('RSA-SHA256').update(`${kop}.${lijf}`)
    .sign(sleutel.private_key).toString('base64url');
  const a = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${kop}.${lijf}.${sig}`,
    }),
    signal: AbortSignal.timeout(25_000),
  });
  const j = await a.json().catch(() => ({}));
  return { status: a.status, token: j.access_token ?? null, fout: j.error ?? null };
}

/**
 * De bestaande Google-toegang meten. DRUKT GEEN SLEUTELWAARDE AF.
 *
 * @param {{omgeving?: Record<string,string|undefined>}} [opties]
 */
export async function meetGoogleToegang({ omgeving = process.env } = {}) {
  const ruw = String(omgeving.INTEL_GCS_SLEUTEL ?? '').trim();
  const uit = {
    gemeten_op: new Date().toISOString().slice(0, 10),
    sleutel_aanwezig: ruw.length > 0,
    site_url_aanwezig: String(omgeving.INTEL_GSC_SITE_URL ?? '').trim().length > 0,
    json_leesbaar: null,
    gcp_project: null,
    dienstaccount_domein: null,
    gsc: { token_status: null, sites_status: null, properties: [], reden: null },
    ga4: { token_status: null, accountsummaries_status: null, aantal_accounts: null, reden: null },
  };
  if (!uit.sleutel_aanwezig) return uit;

  let sleutel;
  try { sleutel = JSON.parse(ruw); uit.json_leesbaar = true; } catch (e) {
    uit.json_leesbaar = false; uit.gsc.reden = `INTEL_GCS_SLEUTEL is geen geldige JSON: ${e.message}`;
    return uit;
  }
  uit.gcp_project = sleutel.project_id ?? null;
  uit.dienstaccount_domein = String(sleutel.client_email ?? '').split('@')[1] ?? null;

  const t1 = await googleToken(sleutel, 'https://www.googleapis.com/auth/webmasters.readonly');
  uit.gsc.token_status = t1.status;
  if (t1.token) {
    const r = await fetch('https://www.googleapis.com/webmasters/v3/sites', {
      headers: { authorization: `Bearer ${t1.token}` }, signal: AbortSignal.timeout(25_000),
    });
    uit.gsc.sites_status = r.status;
    const body = await r.json().catch(() => ({}));
    if (r.ok) uit.gsc.properties = (body.siteEntry ?? []).map((s) => ({ property: s.siteUrl, machtiging: s.permissionLevel }));
    else uit.gsc.reden = String(body?.error?.message ?? '').slice(0, 300);
  } else uit.gsc.reden = `geen token: ${t1.fout ?? t1.status}`;

  const t2 = await googleToken(sleutel, 'https://www.googleapis.com/auth/analytics.readonly');
  uit.ga4.token_status = t2.status;
  if (t2.token) {
    const r = await fetch('https://analyticsadmin.googleapis.com/v1beta/accountSummaries', {
      headers: { authorization: `Bearer ${t2.token}` }, signal: AbortSignal.timeout(25_000),
    });
    uit.ga4.accountsummaries_status = r.status;
    const body = await r.json().catch(() => ({}));
    if (r.ok) uit.ga4.aantal_accounts = (body.accountSummaries ?? []).length;
    else uit.ga4.reden = String(body?.error?.message ?? '').slice(0, 300);
  } else uit.ga4.reden = `geen token: ${t2.fout ?? t2.status}`;
  return uit;
}

/* ============================================================================
   DE INVENTARISATIE — DE NEGEN CONTROLES OP DE MOMENTOPNAME
   ========================================================================== */
export function leesMomentopname(pad = MOMENTOPNAME) {
  if (!existsSync(pad)) return { ok: false, waarom: `er is geen momentopname op ${pad}`, opname: null };
  try {
    return { ok: true, waarom: null, opname: JSON.parse(readFileSync(pad, 'utf8')) };
  } catch (e) {
    return { ok: false, waarom: `de momentopname is onleesbaar: ${e.message}`, opname: null };
  }
}

/** Een bevinding. `stand: null` betekent NIET GEMETEN, met een reden erbij. */
function bevinding(onderwerp, stand, wat, { bewijs = null, waarom_niet_gemeten = null } = {}) {
  return { onderwerp, stand, wat, bewijs, waarom_niet_gemeten };
}

/* ----------------------------------------------------------------------------
   DE STAND VAN EEN HTTP-PROEF — TEGEN DE VERWACHTING, NIET TEGEN 200
   ----------------------------------------------------------------------------
   DRIE UITKOMSTEN EN NIET TWEE:
     · niet bereikt           → null, NIET GEMETEN met de netwerkreden
     · geen verwachting       → null, want zonder belofte meet een code niets
     · gemeten tegen de lijst → operationeel, of configuratie ontbreekt
-------------------------------------------------------------------------- */
function standVanProef(p, S) {
  if (p.gemeten === false) return null;
  const verwacht = p.verwacht ?? [];
  if (!verwacht.length) return null;
  return verwacht.includes(p.status) ? S.INTEGRATIE_OPERATIONEEL : S.CONFIGURATIE_ONTBREEKT;
}

function redenVanProef(p) {
  if (p.gemeten === false) return p.waarom ?? 'het verzoek is niet uitgevoerd';
  if (!(p.verwacht ?? []).length) {
    return 'deze proef legt geen verwachte statuscode vast; een code zonder belofte meet niets';
  }
  return null;
}

/* Welke §18-controle welke bevindingen krijgt. De aanloop van de controle komt
   uit de opdracht; de bevindingen komen uit de momentopname. */
function bevindingenPerControle(controle, o, standen) {
  const S = Object.fromEntries(standen.map((s) => [s.sleutel, s.sleutel]));
  const diensten = o.diensten ?? [];
  const uit = [];

  if (/Railway-services/i.test(controle)) {
    if (!o.railway?.gemeten) {
      return [bevinding('Railway-project', null, 'de projectstand is niet gelezen',
        { waarom_niet_gemeten: o.railway?.waarom ?? 'onbekend' })];
    }
    for (const d of diensten) {
      const draait = d.actieve_uitrollen > 0 && d.laatste_uitrol?.stand === 'SUCCESS';
      uit.push(bevinding(d.naam, draait ? S.INTEGRATIE_OPERATIONEEL : S.CONFIGURATIE_BESCHIKBAAR,
        `${d.bron?.soort === 'image' ? `image ${d.bron.waarde}` : `repo ${d.bron?.waarde}`}`
        + `${d.startcommando ? `, start \`${d.startcommando}\`` : ''}`
        + `${d.cron ? `, CRON ${d.cron}` : ''}`
        + `${d.replicas === null ? '' : `, ${d.replicas} replica(s)`}`,
        { bewijs: 'railway status --json' }));
    }
    return uit;
  }

  if (/API-services operationeel/i.test(controle)) {
    for (const p of o.http ?? []) {
      if (/^CRM/i.test(p.waarvoor ?? '')) continue; // die hoort bij de CRM-controle
      uit.push(bevinding(p.waarvoor ?? p.url, standVanProef(p, S),
        p.gemeten === false ? 'niet bereikt'
          : `HTTP ${p.status} (verwacht ${(p.verwacht ?? []).join(' of ') || 'niets vastgelegd'}) — ${p.betekenis ?? ''}`,
        { bewijs: `${p.methode ?? 'GET'} ${p.url}`, waarom_niet_gemeten: redenVanProef(p) }));
    }
    return uit.length ? uit : [bevinding('API-proeven', null, 'er staan geen HTTP-proeven in de momentopname',
      { waarom_niet_gemeten: 'momentopname zonder http-blok' })];
  }

  if (/database beschikbaar/i.test(controle)) {
    const db = diensten.find((d) => d.bron?.soort === 'image' && /postgres/i.test(String(d.bron.waarde)));
    if (!db) {
      return [bevinding('database', null, 'geen dienst met een postgres-image in de momentopname',
        { waarom_niet_gemeten: 'niet aangetroffen' })];
    }
    uit.push(bevinding(db.naam, db.actieve_uitrollen > 0 ? S.INTEGRATIE_OPERATIONEEL : S.CONFIGURATIE_BESCHIKBAAR,
      `${db.bron.waarde}; ${(o.volumes?.regels ?? []).join(' · ') || 'geen volumeregels gelezen'}`,
      { bewijs: 'railway status --json en railway volume list' }));
    const metDbUrl = diensten.filter((d) => (d.variabelen?.namen ?? []).some((n) => /_DB_URL$|^DATABASE_URL$/.test(n)));
    for (const d of metDbUrl) {
      uit.push(bevinding(`${d.naam} → database`, S.CONFIGURATIE_BESCHIKBAAR,
        'draagt een databaseverwijzing in de omgeving (alleen de naam is gelezen)',
        { bewijs: 'railway variables --service <dienst> --json, namen' }));
    }
    return uit;
  }

  if (/CRM-integraties/i.test(controle)) {
    const probe = (o.http ?? []).find((p) => /^CRM/i.test(p.waarvoor ?? ''));
    if (probe) {
      const stand = standVanProef(probe, S);
      uit.push(bevinding(probe.waarvoor,
        stand === S.INTEGRATIE_OPERATIONEEL ? S.TOEGANG_BESCHIKBAAR : stand,
        probe.gemeten === false ? 'niet bereikt'
          : `HTTP ${probe.status} (verwacht ${(probe.verwacht ?? []).join(' of ')}) — ${probe.betekenis ?? ''}`,
        { bewijs: `${probe.methode ?? 'GET'} ${probe.url}`, waarom_niet_gemeten: redenVanProef(probe) }));
    }
    const api = diensten.find((d) => (d.variabelen?.namen ?? []).some((n) => /^LEAD_/.test(n)));
    uit.push(api
      ? bevinding(api.naam, S.CONFIGURATIE_BESCHIKBAAR, 'draagt LEAD_*-variabelen', { bewijs: 'railway variables, namen' })
      : bevinding('CRM-configuratie in de diensten', S.CONFIGURATIE_ONTBREEKT,
        'geen enkele dienst draagt een LEAD_*-variabele; de adapter valt dan terug op zijn ingebouwde eindpunt',
        { bewijs: 'railway variables --service <dienst> --json, namen' }));
    return uit;
  }

  if (/e-mailprovider/i.test(controle)) {
    const met = diensten.filter((d) => (d.variabelen?.namen ?? []).some((n) => /^RESEND_API_KEY$/.test(n)));
    if (met.length) {
      uit.push(bevinding('Resend', S.CONFIGURATIE_BESCHIKBAAR,
        `RESEND_API_KEY staat gezet op ${met.length} dienst(en): ${met.map((d) => d.naam).join(', ')} `
        + '(alleen de naam is gelezen, nooit de waarde)', { bewijs: 'railway variables, namen' }));
    } else {
      uit.push(bevinding('e-mailprovider', S.CONFIGURATIE_ONTBREEKT, 'geen dienst draagt RESEND_API_KEY',
        { bewijs: 'railway variables, namen' }));
    }
    const modus = diensten.filter((d) => (d.variabelen?.namen ?? []).includes('MAIL_MODUS'));
    uit.push(modus.length
      ? bevinding('MAIL_MODUS', S.CONFIGURATIE_BESCHIKBAAR, `gezet op ${modus.map((d) => d.naam).join(', ')}`)
      : bevinding('MAIL_MODUS', S.CONFIGURATIE_ONTBREEKT,
        'op geen enkele dienst gezet — de mailadapter valt daardoor stil terug op TESTMODUS',
        { bewijs: 'api/adapters/mail.js leest MAIL_MODUS en kiest test wanneer de waarde niet live is' }));
    return uit;
  }

  if (/domeinen en routes/i.test(controle)) {
    for (const d of diensten) {
      const alle = [...(d.eigen_domeinen ?? []), ...(d.dienstdomeinen ?? [])];
      if (!alle.length) continue;
      uit.push(bevinding(d.naam, S.INTEGRATIE_OPERATIONEEL,
        alle.map((x) => `${x.domein}${x.poort ? `:${x.poort}` : ''}`).join(', '),
        { bewijs: `railway domain list --service ${d.naam}` }));
    }
    return uit.length ? uit : [bevinding('domeinen', null, 'geen domeinen in de momentopname',
      { waarom_niet_gemeten: 'leeg' })];
  }

  if (/omgevingsvariabelen/i.test(controle)) {
    for (const d of diensten) {
      const v = d.variabelen ?? {};
      if (v.gemeten === false) {
        uit.push(bevinding(d.naam, null, 'de variabelenamen zijn niet gelezen',
          { waarom_niet_gemeten: v.waarom ?? 'onbekend' }));
        continue;
      }
      const eigen = (v.namen ?? []).filter((n) => !/^RAILWAY_/.test(n));
      uit.push(bevinding(d.naam, S.CONFIGURATIE_BESCHIKBAAR,
        `${(v.namen ?? []).length} variabelen, waarvan ${eigen.length} niet door het platform gezet: ${eigen.join(', ') || '(geen)'}`,
        { bewijs: `railway variables --service ${d.naam} --json (alleen namen)` }));
    }
    return uit;
  }

  if (/deploymentprocedures/i.test(controle)) {
    const uitRepo = diensten.filter((d) => d.bron?.soort === 'repo' && d.bron.waarde);
    const takken = [...new Set(uitRepo.map((d) => d.laatste_uitrol?.tak).filter(Boolean))];
    const commits = [...new Set(uitRepo.map((d) => d.laatste_uitrol?.commit).filter(Boolean))];
    uit.push(bevinding('uitrol vanuit de repository', uitRepo.length ? S.INTEGRATIE_OPERATIONEEL : null,
      `${uitRepo.length} dienst(en) uit ${[...new Set(uitRepo.map((d) => d.bron.waarde))].join(', ')}; `
      + `tak(ken) ${takken.join(', ') || 'onbekend'}; commit(s) ${commits.map((c) => c.slice(0, 8)).join(', ') || 'onbekend'}`,
      { bewijs: 'railway status --json, latestDeployment.meta', waarom_niet_gemeten: uitRepo.length ? null : 'geen dienst uit een repo' }));
    uit.push(bevinding('bouwconfiguratie in de repository', S.CONFIGURATIE_BESCHIKBAAR,
      'railpack.json (statische site) en intelligence/railpack.json; geen Procfile, geen Dockerfile, geen railway.json',
      { bewijs: 'node scripts/release/deploymentplan.mjs' }));
    return uit;
  }

  if (/monitoring en back-ups/i.test(controle)) {
    const tracing = diensten.filter((d) => d.tracing === true);
    uit.push(bevinding('Railway-tracing', tracing.length ? S.INTEGRATIE_OPERATIONEEL : S.CONFIGURATIE_ONTBREEKT,
      tracing.length ? `aan op ${tracing.map((d) => d.naam).join(', ')}`
        : `uit op alle ${diensten.length} diensten (tracingEnabled en autoInstrumentationEnabled false)`,
      { bewijs: 'railway status --json, tracingEnabled' }));
    if (o.backup?.gemeten) {
      const aan = /on|enabled|aan/i.test(String(o.backup.pitr));
      uit.push(bevinding(`${o.backup.dienst} · point-in-time recovery`,
        aan ? S.INTEGRATIE_OPERATIONEEL : S.BEVOEGDHEID_ONTBREEKT,
        `PITR ${o.backup.pitr}, archiefbucket ${o.backup.archiefbucket}, HA ${o.backup.ha}. `
        + 'Aanzetten vraagt een archiefbucket en dus een betaalde opslagbestemming; §6 van de vierde '
        + 'opdracht sluit het aanmaken van nieuwe betaalde accounts of abonnementen uit.',
        { bewijs: `railway postgres pitr status --service ${o.backup.dienst}` }));
    } else {
      uit.push(bevinding('point-in-time recovery', null, 'de back-upstand is niet gelezen',
        { waarom_niet_gemeten: o.backup?.waarom ?? 'onbekend' }));
    }
    uit.push(bevinding('back-up en herstel in de repository', S.INTEGRATIE_GETEST,
      'de herstelproef zet per onderdeel een back-up werkelijk terug, met een beschadiging ertussen',
      { bewijs: 'node scripts/release/herstelproef.mjs' }));
    return uit;
  }

  return [bevinding(controle, null, 'deze §18-controle heeft geen bevindingsregel in dit register',
    { waarom_niet_gemeten: 'niet ingericht' })];
}

/**
 * De inventarisatie.
 *
 * DE POORT GAAT NIET OVER "ALLES GROEN". §18 vraagt een read-only
 * inventarisatie met zes onderscheiden standen; zij vraagt niet dat de
 * infrastructuur compleet is. Wat zij WEL eist en wat hier wordt afgedwongen:
 *
 *   · elke controle uit §18 heeft minstens één bevinding;
 *   · elke bevinding draagt een stand die UIT §18 komt, of `null`;
 *   · `null` draagt een reden — "werkt niet" is geen stand;
 *   · er staat geen variabelewaarde in de uitvoer, alleen namen.
 */
export function inventariseer({ pad = MOMENTOPNAME, opdracht = OPDRACHTEN.FA } = {}) {
  const s = standenUitOpdracht(opdracht);
  const c = controlesUitOpdracht(opdracht);
  if (!s.ok) return { ok: false, waarom: s.waarom, controles: [] };
  if (!c.ok) return { ok: false, waarom: c.waarom, controles: [] };
  const m = leesMomentopname(pad);
  if (!m.ok) return { ok: false, waarom: m.waarom, controles: [], standen: s.standen };

  const geldig = new Set(s.standen.map((x) => x.sleutel));
  const controles = c.controles.map((naam) => ({
    naam,
    bevindingen: bevindingenPerControle(naam, m.opname, s.standen),
  }));

  const alle = controles.flatMap((x) => x.bevindingen.map((b) => ({ ...b, controle: x.naam })));
  const zonderBevinding = controles.filter((x) => !x.bevindingen.length).map((x) => x.naam);
  const vreemdeStand = alle.filter((b) => b.stand !== null && !geldig.has(b.stand))
    .map((b) => `${b.controle} / ${b.onderwerp}: ${b.stand}`);
  const nietGemetenZonderReden = alle.filter((b) => b.stand === null && !b.waarom_niet_gemeten)
    .map((b) => `${b.controle} / ${b.onderwerp}`);

  const perStand = Object.create(null);
  for (const x of s.standen) perStand[x.sleutel] = 0;
  perStand.NIET_GEMETEN = 0;
  for (const b of alle) perStand[b.stand === null ? 'NIET_GEMETEN' : b.stand] += 1;

  return {
    ok: zonderBevinding.length === 0 && vreemdeStand.length === 0 && nietGemetenZonderReden.length === 0,
    gemeten_op: m.opname.gemeten_op ?? null,
    project: m.opname.railway?.project ?? null,
    standen: s.standen,
    controles,
    bevindingen: alle.length,
    per_stand: perStand,
    controle_zonder_bevinding: zonderBevinding,
    stand_buiten_paragraaf_18: vreemdeStand,
    niet_gemeten_zonder_reden: nietGemetenZonderReden,
  };
}

/* ---------------------------------------------------------------------- CLI */
const IS_HOOFDMODULE = Boolean(process.argv[1]) && resolve(process.argv[1]) === resolve(DIT_BESTAND);

/* ----------------------------------------------------------------------------
   DE READ-ONLY HTTP-PROEVEN — ELK MET EEN VERWACHTING, NIET MET EEN AANNAME
   ----------------------------------------------------------------------------
   GEEN POST: er wordt niets aangemaakt. De aanvraagroute wordt met GET geraakt
   juist omdát die methode daar niet bestaat; een POST zou een lead in productie
   zetten en dat verbiedt §18.

   ELKE PROEF DRAAGT `verwacht`, EN DAT IS DE REPARATIE VAN EEN VALSE BEVINDING
   DIE DEZE POORT ZELF HEEFT GEMAAKT. De eerste opzet raakte
   `vibe-intel-api…/health` en kreeg HTTP 404; de classificatie noemde dat
   "configuratie ontbreekt". Nagemeten is dat onjuist: die dienst draait het
   intelligence-dashboard (`npm run dashboard`) en dat is een Express-app achter
   een sessie-inlog zonder /health-route. HTTP 404 op een pad dat nooit is
   belooft, meet niets. De proef raakt nu `/` en verwacht 302 — een
   doorverwijzing naar de inlog is het bewijs dat de dienst antwoordt.
-------------------------------------------------------------------------- */
export const PROEVEN = Object.freeze([
  {
    waarvoor: 'publieke API · gezondheid',
    url: 'https://vibe-website-api-production.up.railway.app/health',
    methode: 'GET', verwacht: [200],
    betekenis: 'de dienst antwoordt',
  },
  {
    waarvoor: 'publieke API · aanvraagroute (kwalificatie)',
    url: 'https://vibe-website-api-production.up.railway.app/api/public/site/kwalificatie',
    methode: 'GET', verwacht: [200],
    betekenis: 'de aanvraagroute van de acquisitiemotor is uitgerold',
  },
  {
    waarvoor: 'publieke API · interne toestandsroute',
    url: 'https://vibe-website-api-production.up.railway.app/api/intern/rapportage/toestand',
    methode: 'GET', verwacht: [401, 403, 503],
    betekenis: 'de interne route bestaat en weigert zonder sleutel; 404 betekent dat zij niet is uitgerold',
  },
  {
    waarvoor: 'website', url: 'https://www.vibeenergy.nl/', methode: 'GET', verwacht: [200],
    betekenis: 'de statische site staat op het eigen domein',
  },
  {
    waarvoor: 'intelligence-API · inlogdoorverwijzing',
    url: 'https://vibe-intel-api-production.up.railway.app/', methode: 'GET', verwacht: [302, 200],
    betekenis: 'het beveiligde dashboard antwoordt en stuurt door naar de inlog',
  },
  {
    waarvoor: 'CRM · leadroute van het dashboard',
    url: 'https://dashboard.vibeenergy.nl/api/public/site/lead', methode: 'GET', verwacht: [405],
    betekenis: 'de leadroute bestaat en neemt alleen POST aan — 404 zou betekenen dat zij er niet is',
  },
]);

if (IS_HOOFDMODULE) {
  if (process.argv.includes('--google')) {
    const g = await meetGoogleToegang();
    console.log(JSON.stringify(g, null, 2));
    /* `--schrijf` legt de uitslag IN de momentopname, zodat §19 haar kan lezen
       zonder de sleutel nog een keer te gebruiken. Er gaat geen sleutelwaarde
       mee: `meetGoogleToegang()` geeft alleen standen en HTTP-codes terug. */
    if (process.argv.includes('--schrijf')) {
      const m = leesMomentopname();
      if (!m.ok) { console.error(`NIET GESCHREVEN: ${m.waarom}`); process.exit(1); }
      /* ══════ EEN NIET-METING MAG EEN METING NOOIT OVERSCHRIJVEN ═══════════
         GEMETEN OP 7 DECEMBER 2026, en ik deed het zelf. Zonder de GCP-sleutel
         in DEZE shell geeft `meetGoogleToegang()` `sleutel_aanwezig: false` met
         overal null — dat is NIET GEMETEN en geen uitslag. Weggeschreven over
         de meting van 5 december (sleutel aanwezig, token 200, accountSummaries
         403) sloeg dat een sonde om: G-d573064f zoekt `accountsummaries_status:
         403` en vond die niet meer, waarop het register die externe blokkade
         als TEGENSTRIJDIG meldde. Een gat dat extern geblokkeerd is, leek
         opgelost doordat ik de blokkade niet kon meten.

         Dit is dezelfde fout als het platform beoordelen aan de omgeving van
         deze shell, en zij is deze week al twee keer eerder langsgekomen. De
         regel is drietallig en hoort hier afgedwongen: alleen een WERKELIJKE
         meting mag een werkelijke meting vervangen. */
      const bestaand = m.opname.google_toegang;
      if (g.sleutel_aanwezig !== true && bestaand && bestaand.sleutel_aanwezig === true) {
        console.error('NIET GESCHREVEN: deze meting draagt geen sleutel en is dus NIET GEMETEN, '
          + `terwijl de momentopname een echte meting van ${bestaand.gemeten_op} draagt. Een `
          + 'niet-meting overschrijft een meting niet. Draai dit met de sleutel in de omgeving.');
        process.exit(1);
      }
      m.opname.google_toegang = g;
      writeFileSync(MOMENTOPNAME, `${JSON.stringify(m.opname, null, 2)}\n`);
      console.error(`google_toegang bijgewerkt in ${MOMENTOPNAME}`);
    }
    process.exit(0);
  }
  if (process.argv.includes('--meet')) {
    const o = await meetLive({ proeven: PROEVEN });
    /* ══════════ EEN VERSE METING MAG EEN ANDERE NIET WEGGOOIEN ══════════════
       GEMETEN OP 7 DECEMBER 2026, en het kostte vijf rode toetsen. `--meet`
       schreef een VOLLEDIG NIEUWE momentopname, en `google_toegang` hoort daar
       niet bij: die sectie komt uit `--google --schrijf`, een aparte meting met
       een eigen sleutel. Eén verversing van de Railway-stand liet die sectie
       dus stil verdwijnen, en `scripts/sync/test/kanalen.test.mjs` meldde
       terecht "de momentopname draagt geen google_toegang.gsc" — een kanaal met
       configuratie dat op NIET_GEMETEN belandde.

       DE SECTIE REIST NU MEE, met haar EIGEN `gemeten_op` erin, zodat zichtbaar
       blijft dat zij van een ander moment is dan de rest van deze opname. Dat
       is iets anders dan haar opnieuw meten: wie haar wil verversen, draait
       `--google --schrijf`. Overschrijven doet die laatste nog steeds, want
       daar is hij voor. */
    const vorig = leesMomentopname();
    if (vorig.ok && vorig.opname?.google_toegang && !o.google_toegang) {
      o.google_toegang = vorig.opname.google_toegang;
    }
    writeFileSync(MOMENTOPNAME, `${JSON.stringify(o, null, 2)}\n`);
    console.log(`momentopname geschreven: ${MOMENTOPNAME}`);
    console.log(`  diensten ${o.diensten.length} · http-proeven ${o.http.length} · railway gelezen ${o.railway.gemeten}`);
    process.exit(0);
  }

  const r = inventariseer();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(r, null, 2));
    process.exit(r.ok ? 0 : 1);
  }
  console.log('');
  console.log('§18 BESTAANDE INFRASTRUCTUUR — read-only, zes standen uit de opdracht');
  console.log('='.repeat(96));
  if (!r.ok && r.waarom) { console.log(`\n  NIET GEMETEN: ${r.waarom}\n`); process.exit(1); }
  console.log(`  project ${r.project ?? '(onbekend)'} · momentopname ${r.gemeten_op ?? '(zonder datum)'}`);
  console.log('');
  for (const x of r.controles) {
    console.log(`  ${x.naam}`);
    for (const b of x.bevindingen) {
      const stand = b.stand === null ? 'NIET GEMETEN' : b.stand;
      console.log(`      ${stand.padEnd(26)} ${b.onderwerp}`);
      console.log(`      ${' '.repeat(26)} ${b.wat}`);
      if (b.stand === null) console.log(`      ${' '.repeat(26)} reden: ${b.waarom_niet_gemeten}`);
      if (b.bewijs) console.log(`      ${' '.repeat(26)} bewijs: ${b.bewijs}`);
    }
    console.log('');
  }
  console.log('  PER STAND');
  for (const [k, v] of Object.entries(r.per_stand)) {
    if (v) console.log(`      ${String(v).padStart(3)}  ${k}`);
  }
  console.log('');
  for (const [kop, lijst] of [
    ['CONTROLE ZONDER BEVINDING', r.controle_zonder_bevinding],
    ['STAND DIE NIET IN §18 STAAT', r.stand_buiten_paragraaf_18],
    ['NIET GEMETEN ZONDER REDEN', r.niet_gemeten_zonder_reden],
  ]) if (lijst.length) console.log(`  ${kop}: ${lijst.join(' | ')}`);
  console.log('='.repeat(96));
  console.log(r.ok
    ? `UITSLAG = INVENTARISATIE VOLLEDIG — ${r.controles.length} controles uit §18, ${r.bevindingen} bevindingen, `
      + 'elke stand uit §18 of NIET GEMETEN met reden'
    : 'UITSLAG = INVENTARISATIE ONVOLLEDIG — zie hierboven');
  console.log('');
  console.log('ER IS NIETS GEWIJZIGD. Alleen leescommando\'s en GET-verzoeken; van de');
  console.log('omgevingsvariabelen is uitsluitend de NAAM gelezen.');
  console.log('');
  process.exit(r.ok ? 0 : 1);
}
