/* ============================================================
   DE KRIMPGRENDEL TEGEN DE BRANCH DIE LIVE STAAT
   ------------------------------------------------------------
   WAAROM DEZE SUITE ER IS, en zij komt uit een bijna-fout en niet uit een
   wens. Op 8 december 2026 stond `intelligence/ops/publicatiecontract.mjs`
   met één krimpgrendel, en die vergeleek met de BASIS VAN DE WIJZIGING —
   `origin/main` of de merge-base van de pull request. Als rem op de krimp
   binnen één PR is dat juist. Maar de stap heet "geen gepubliceerde URL
   verdwijnt", en main was de uitgerolde branch niet: alle vijf Railway-
   diensten dragen een repotrigger op `release/productie-20261207`. De stap
   meldde die dag "basis 431 INDEX (origin/main)" terwijl www.vibeenergy.nl
   856 INDEX-routes serveerde. 425 live URL's die de grendel niet kende.

   DE TWEEDE STAP MEET DAT WEL, en deze suite bewijst dat hij OOK ROOD KAN
   WORDEN. Dat laatste is het punt: een grendel die alleen in de groene
   richting is nagekeken, is niet nagekeken. Vier gevallen:

     1 een route die live op INDEX staat en in de nieuwe stand ontbreekt
       → FAIL, met die route bij naam
     2 diezelfde route MET een reden in publicatiebesluit.json `ingetrokken`
       → PASS, want een verantwoorde intrekking is geen defect
     3 geen register (`data/seo/productiebranch.json` ontbreekt)
       → OVERGESLAGEN met de reden, en NOOIT stil PASS
     4 een register waarvan de meting over zijn houdbaarheid is
       → OVERGESLAGEN, want een verouderde branchnaam zou een branch
         beschermen die niemand meer serveert

   DE OVERIGE STAPPEN VAN DE POORT MOETEN IN DEZE BOOM GROEN ZIJN, anders
   gaat een rood eindoordeel niet over de krimp. Daarom draagt de boom een
   register met alleen nationale kennisroutes (stap 4 gaat over REGIONALE
   routes), een sitemap die uit datzelfde register is afgeleid, een leeg
   nieuwsregister en de navigatielink die stap 6 eist.
   ============================================================ */
import { strict as assert } from "node:assert";
import { execFile, execFileSync } from "node:child_process";
import { after, describe, test } from "node:test";
import { cp, mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const uitvoeren = promisify(execFile);
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

/** De ref in de wegwerprepo die de rol van de productiebranch speelt. */
const LIVE_TAK = "release-proef";

const LIVE_ROUTES = ["kennis/alfa", "kennis/beta", "kennis/gamma"];

const bomen: string[] = [];
after(async () => {
  for (const boom of bomen) await rm(boom, { recursive: true, force: true });
});

type Uitkomst = { readonly code: number; readonly uit: string };

async function draai(boom: string, env: NodeJS.ProcessEnv = {}): Promise<Uitkomst> {
  try {
    const r = await uitvoeren(process.execPath, [join(boom, "intelligence", "ops", "publicatiecontract.mjs")], {
      cwd: boom,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, ...env },
    });
    return { code: 0, uit: `${r.stdout}${r.stderr}` };
  } catch (e) {
    const f = e as { code?: number; stdout?: string; stderr?: string };
    return { code: f.code ?? 1, uit: `${f.stdout ?? ""}${f.stderr ?? ""}` };
  }
}

function git(boom: string, ...args: string[]): string {
  return execFileSync("git", ["-C", boom, ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

const register = (routes: string[]) => ({
  routes: routes.map((route) => ({
    route,
    soort: "nationaal",
    subsoort: "kennis",
    staat: "INDEX",
    reden: "Toetsboom.",
    bezit: "toets",
    bestaand: true,
  })),
});

const sitemap = (routes: string[]) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset>\n${routes
    .map((r) => `  <url><loc>https://www.vibeenergy.nl/${r}</loc></url>`)
    .join("\n")}\n</urlset>\n`;

/**
 * Een wegwerprepo met een commit die de LIVE stand draagt, en een werkboom
 * die de NIEUWE stand draagt.
 *
 * De gegenereerde uitvoer staat in de echte repository gecommit, dus de
 * vergelijking is altijd "een commit tegen de werkboom" — precies wat hier
 * wordt nagebouwd. De sitemap wordt uit het nieuwe register afgeleid zodat
 * stap 5 (sitemappariteit) groen is en niet meepraat.
 */
async function maakBoom(opties: {
  readonly nieuw: string[];
  readonly ingetrokken?: Record<string, string>;
  readonly branchregister?: Record<string, unknown> | null;
}): Promise<string> {
  const boom = await realpath(await mkdtemp(join(tmpdir(), "intel-livekrimp-")));
  bomen.push(boom);

  const schrijf = async (relpad: string, waarde: unknown) => {
    const volledig = join(boom, relpad);
    await mkdir(dirname(volledig), { recursive: true });
    await writeFile(volledig, `${JSON.stringify(waarde, null, 2)}\n`, "utf8");
  };

  await mkdir(join(boom, "intelligence", "ops"), { recursive: true });
  await cp(
    join(REPO, "intelligence", "ops", "publicatiecontract.mjs"),
    join(boom, "intelligence", "ops", "publicatiecontract.mjs"),
  );
  await mkdir(join(boom, "vibe"), { recursive: true });
  await writeFile(join(boom, "vibe", "chrome.js"), "/* toetsnavigatie */\n", "utf8");
  await schrijf("data/seo/nationaal-doel.json", { bestaand: [], nieuw: [] });
  await schrijf("data/seo/publicatiebesluit.json", {
    vrijgegeven: {},
    ingetrokken: opties.ingetrokken ?? {},
  });
  await mkdir(join(boom, "data", "inhoud", "nieuws"), { recursive: true });

  /* EERST DE LIVE STAND, EN DIE WORDT GECOMMIT. */
  await schrijf("data/seo/routes.json", register(LIVE_ROUTES));
  await writeFile(join(boom, "sitemap.xml"), sitemap(LIVE_ROUTES), "utf8");
  git(boom, "init", "-q", "-b", LIVE_TAK);
  git(boom, "config", "user.name", "toets");
  git(boom, "config", "user.email", "toets@vibeenergy.nl");
  git(boom, "add", "-A");
  git(boom, "commit", "-q", "-m", "de live stand");

  /* DAARNA DE NIEUWE STAND IN DE WERKBOOM. */
  await schrijf("data/seo/routes.json", register(opties.nieuw));
  await writeFile(join(boom, "sitemap.xml"), sitemap(opties.nieuw), "utf8");
  if (opties.branchregister !== null) {
    await schrijf(
      "data/seo/productiebranch.json",
      opties.branchregister ?? {
        branch: LIVE_TAK,
        gemeten_op: new Date().toISOString().slice(0, 10),
        houdbaar_dagen: 60,
      },
    );
  }
  return boom;
}

/** De regel van één toets uit de poortuitvoer, op naamfragment. */
function regelMet(uit: string, fragment: string): string {
  return uit.split("\n").find((r) => r.includes(fragment)) ?? `GEEN REGEL met '${fragment}'`;
}

const LIVE_STAP = "geen route die LIVE op INDEX staat verdwijnt";

describe("1 — een route die live op INDEX staat en nu ontbreekt, maakt de poort rood", () => {
  test("de stap faalt en noemt de route bij naam", async () => {
    const boom = await maakBoom({ nieuw: ["kennis/alfa", "kennis/beta"] });
    const uit = await draai(boom, { SEO_LIVE_REF: LIVE_TAK });
    const regel = regelMet(uit.uit, LIVE_STAP);
    assert.match(regel, /^ {2}FAIL/, `verwacht FAIL, kreeg: ${regel}`);
    assert.match(regel, /kennis\/gamma/, `de verdwenen route hoort bij naam genoemd: ${regel}`);
    assert.match(regel, /live 3 INDEX/, `de live telling hoort erbij: ${regel}`);
    assert.notEqual(uit.code, 0, "een rode stap hoort een niet-nul exitcode te geven");
  });
});

describe("2 — met een reden in `ingetrokken` is dezelfde krimp verantwoord", () => {
  test("de stap slaagt en noemt dat de intrekking verantwoord is", async () => {
    const boom = await maakBoom({
      nieuw: ["kennis/alfa", "kennis/beta"],
      ingetrokken: { "kennis/gamma": "Samengevoegd met kennis/beta; deze toets meet de verantwoording." },
    });
    const uit = await draai(boom, { SEO_LIVE_REF: LIVE_TAK });
    const regel = regelMet(uit.uit, LIVE_STAP);
    assert.match(regel, /^ {2}PASS/, `verwacht PASS, kreeg: ${regel}`);
    assert.match(regel, /staan met reden in/, `de reden hoort te worden benoemd: ${regel}`);
  });
});

describe("3 — zonder register meet de stap NIETS, en zegt dat", () => {
  test("de stap is OVERGESLAGEN en niet stil groen", async () => {
    const boom = await maakBoom({ nieuw: ["kennis/alfa"], branchregister: null });
    const uit = await draai(boom, {});
    const regel = regelMet(uit.uit, LIVE_STAP);
    assert.match(regel, /^ {2}OVERGESLAGEN/, `verwacht OVERGESLAGEN, kreeg: ${regel}`);
    assert.match(regel, /productiebranch\.json bestaat niet/, regel);
    assert.match(uit.uit, /NIET GETOETST/, "het eindoordeel hoort de niet-gemeten stap te noemen");
  });
});

describe("4 — een verouderde meting beschermt een branch die niemand meer serveert", () => {
  test("de stap is OVERGESLAGEN met de houdbaarheid als reden", async () => {
    const boom = await maakBoom({
      nieuw: ["kennis/alfa"],
      branchregister: { branch: LIVE_TAK, gemeten_op: "2020-01-01", houdbaar_dagen: 60 },
    });
    const uit = await draai(boom, { SEO_LIVE_REF: LIVE_TAK });
    const regel = regelMet(uit.uit, LIVE_STAP);
    assert.match(regel, /^ {2}OVERGESLAGEN/, `verwacht OVERGESLAGEN, kreeg: ${regel}`);
    assert.match(regel, /houdbaarheid is 60 dagen/, regel);
  });
});

describe("5 — zonder krimp is de stap groen, en dat mag geen tautologie zijn", () => {
  test("gelijke stand geeft PASS met verdwenen 0", async () => {
    const boom = await maakBoom({ nieuw: [...LIVE_ROUTES, "kennis/delta"] });
    const uit = await draai(boom, { SEO_LIVE_REF: LIVE_TAK });
    const regel = regelMet(uit.uit, LIVE_STAP);
    assert.match(regel, /^ {2}PASS/, `verwacht PASS, kreeg: ${regel}`);
    assert.match(regel, /verdwenen 0 · bijgekomen 1/, `de bijgekomen route hoort geteld: ${regel}`);
  });
});
