/* ============================================================================
   VIBE ENERGY — BROWSER-QA VAN DE PLANNER
   ----------------------------------------------------------------------------
   Loopt de planner op /contact in een echte browser door, tegen een NAGEMAAKT
   eindpunt op dezelfde origin. Dit toetst het gedrag van vibe/boeking.js, niet
   het platform: welke momenten er in het scherm komen, wat de browser
   verstuurt, en — het belangrijkste — dat er nooit een knop staat die niets
   doet.

   Zeven gevallen:
     ① een bezoeker kiest een moment en krijgt een Meet-link
     ② de client stuurt precies wat de server verwacht, en niets meer
     ③ een moment dat net bezet raakt leidt tot een nieuwe lijst
     ④ valt de agenda weg, dan staat er een terugval met telefoon en mail
     ⑤ een lege agenda zegt dat hij leeg is
     ⑥ zonder Meet-link van Google wordt er geen link verzonnen
     ⑦ er wordt niets van een externe planner geladen

   Playwright-core komt uit een naburig project; er wordt niets geinstalleerd —
   dezelfde afspraak als in scripts/seo/qa-browser.mjs.

   Draaien:
     PW=/pad/naar/node_modules/playwright-core \
     node scripts/seo/qa-boeking.mjs
   ============================================================================ */
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, extname, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const hier = dirname(fileURLToPath(import.meta.url))
/* De wortel van de site. Als argument mee te geven, anders twee mappen hoger —
   dit script staat in scripts/seo/. */
const WORTEL = process.argv[2] || resolve(hier, '..', '..')

/* ══ GEEN MACHINEGEBONDEN STANDAARDWAARDE ═════════════════════════════════════
   Hier stond een absoluut pad naar een playwright-core in een ANDERE werkboom
   op deze machine, met de gebruikersnaam erin. Dat lekt wie de code schreef en
   het werkt op geen enkele andere machine — §58, controle 7 van
   scripts/release/releasebranch.mjs meldde dit bestand daarom als enige
   bevinding, en controle 6 van scripts/release/schonebranch.mjs ook.

   DE STANDAARDWAARDE WORDT NU AFGELEID UIT `import.meta.url`, dezelfde weg als
   de WORTEL-constante hierboven en die in scripts/release/paragraaf20.mjs: van
   de map van dit bestand omhoog, en bij elke voorouder de vraag of daar een
   `node_modules/playwright-core` staat. Dat vindt de kopie van de eigen boom
   (ook via `api/node_modules`) zonder dat er één naam of thuismap in dit
   bestand komt te staan.

   WORDT ER NIETS GEVONDEN, dan blijft de bare specifier over. Dan doet Node de
   gewone moduleresolutie, en zegt de fout hieronder wat er moet gebeuren —
   dezelfde terugval als in scripts/seo/qa-browser.mjs. `PW` blijft de ingang
   voor wie de kopie van een naburig project wil gebruiken. */
function playwrightUitEigenBoom(start) {
  for (let map = start; ; map = dirname(map)) {
    for (const tak of ['node_modules', join('api', 'node_modules')]) {
      const kandidaat = join(map, tak, 'playwright-core')
      if (existsSync(kandidaat)) return kandidaat
    }
    if (dirname(map) === map) return null
  }
}

const PW = process.env.PW || playwrightUitEigenBoom(hier) || 'playwright-core'
/* playwright-core exporteert geen named ESM-binding vanuit index.js; de
   module-namespace komt op default te staan. Beide vormen afvangen. */
const pw = await import(`${PW}/index.mjs`).catch(() => import(`${PW}/index.js`))
const chromium = pw.chromium || (pw.default && pw.default.chromium)
if (!chromium) throw new Error('playwright-core geeft geen chromium; controleer het pad in PW')

/* Wat het nagemaakte eindpunt doet. Per test omgezet. */
let modus = 'goed'
let postTellingen = 0
let getTellingen = 0

const MOMENTEN = {
  ok: true,
  requestId: 'test',
  tijdzone: 'Europe/Amsterdam',
  duurMinuten: 30,
  dagen: [
    { datum: '2026-12-08', momenten: [
      { start: '2026-12-08T08:00:00.000Z', eind: '2026-12-08T08:30:00.000Z' },
      { start: '2026-12-08T08:30:00.000Z', eind: '2026-12-08T09:00:00.000Z' },
    ] },
    { datum: '2026-12-09', momenten: [
      { start: '2026-12-09T13:00:00.000Z', eind: '2026-12-09T13:30:00.000Z' },
    ] },
  ],
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json',
  '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  '.mp4': 'video/mp4', '.ico': 'image/x-icon' }

const server = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1')

  if (u.pathname === '/nep/afspraak') {
    res.setHeader('Content-Type', 'application/json')
    if (req.method === 'GET') {
      getTellingen++
      if (modus === 'traag') await new Promise(k => setTimeout(k, 1500))
      if (modus === 'stuk') { res.statusCode = 500; res.end(JSON.stringify({ ok: false })); return }
      if (modus === 'leeg') { res.end(JSON.stringify({ ...MOMENTEN, dagen: [] })); return }
      /* De agenda is niet uit te lezen. De server biedt dan NIETS aan — hij
         stuurt een lege lijst met `agendaLeesbaar: false` (en `betrouwbaar:
         false` ernaast, voor een site van vóór 3-12-2026). Zie de GET in
         app/api/public/site/afspraak/route.ts in het platform: hij rekent alleen
         met agenda's waarvan de externe stand van nu is, en biedt liever geen
         moment aan dan een moment dat hij niet kan vasthouden. */
      if (modus === 'onleesbaar') {
        res.end(JSON.stringify({ ...MOMENTEN, dagen: [], agendaLeesbaar: false,
          betrouwbaar: false })); return
      }
      /* En de oude vorm: een server die nog WEL momenten stuurt met
         `betrouwbaar: false`. Die mag deze pagina niet als zekerheid tonen. */
      if (modus === 'oude-server-onbetrouwbaar') {
        res.end(JSON.stringify({ ...MOMENTEN, betrouwbaar: false })); return
      }
      res.end(JSON.stringify(MOMENTEN))
      return
    }
    if (req.method === 'POST') {
      postTellingen++
      let body = ''
      for await (const stuk of req) body += stuk
      if (modus === 'bezet' && postTellingen === 1) {
        res.statusCode = 409
        res.end(JSON.stringify({ ok: false, error: 'moment_bezet' }))
        return
      }
      const gestuurd = JSON.parse(body || '{}')
      res.end(JSON.stringify({
        ok: true, requestId: 'test', afspraakId: 'afs-1', leadId: 'lead-1', herhaald: false,
        moment: { start: gestuurd.start, eind: gestuurd.start, tijdzone: 'Europe/Amsterdam',
          datum: '2026-12-08' },
        online: { status: modus === 'zonderlink' ? 'pending' : 'success',
          deelnameUrl: modus === 'zonderlink' ? null : 'https://meet.google.com/abc-defg-hij' },
        mailKlaar: modus !== 'zonderlink',
        bevestiging: modus === 'zonderlink'
          ? 'Wij nemen contact met u op met de Google Meet-link.'
          : 'U ontvangt een bevestiging per e-mail, met de Google Meet-link.',
        _ontvangen: gestuurd,
      }))
      return
    }
  }

  // Blokkeer alles naar buiten (GTM, Clarity): deze test gaat niet over het web.
  const pad = u.pathname === '/' ? '/index.html' : u.pathname
  try {
    const data = await readFile(join(WORTEL, pad))
    res.setHeader('Content-Type', TYPES[extname(pad)] ?? 'application/octet-stream')
    res.end(data)
  } catch {
    res.statusCode = 404
    res.end('niet gevonden')
  }
})

const poort = await new Promise(klaar => {
  server.listen(0, '127.0.0.1', () => klaar(server.address().port))
})
const BASIS = `http://127.0.0.1:${poort}`

let fouten = 0
function check(naam, ok, extra = '') {
  console.log(`${ok ? '  OK  ' : '  FOUT'} ${naam}${extra ? ' — ' + extra : ''}`)
  if (!ok) fouten++
}

const browser = await chromium.launch()

async function nieuwePagina(viewport = { width: 1440, height: 900 }, mobiel = false) {
  const ctx = await browser.newContext({
    locale: 'nl-NL', timezoneId: 'Europe/Amsterdam',
    viewport, isMobile: mobiel, hasTouch: mobiel,
  })
  // Alles naar buiten dicht; de pagina laadt GTM en Clarity.
  await ctx.route('**://**', r => (new URL(r.request().url()).hostname === '127.0.0.1'
    ? r.continue() : r.abort()))
  const page = await ctx.newPage()
  await page.addInitScript(() => {
    window.VIBE_BOEKING = { endpoint: '/nep/afspraak', site: 'vibe' }
  })
  return { ctx, page }
}

try {
  /* ── 1 · de happy path ────────────────────────────────────────────────── */
  console.log('\n① Een bezoeker kiest een moment en krijgt een Meet-link')
  {
    const { ctx, page } = await nieuwePagina()
    await page.goto(`${BASIS}/contact.html`, { waitUntil: 'domcontentloaded' })

    await page.waitForSelector('.bk-dag', { timeout: 10_000 })
    const dagen = await page.locator('.bk-dag').count()
    check('er staan twee dagen in het scherm', dagen === 2, String(dagen))
    check('de eerste dag staat aan',
      (await page.locator('.bk-dag').first().getAttribute('aria-pressed')) === 'true')
    const dagLabel = (await page.locator('.bk-dag').first().innerText()).replace(/\s+/g, ' ')
    check('de dagknop draagt een Nederlands label met het aantal', /di 8 dec.*2 vrij/i.test(dagLabel), dagLabel)

    const sloten = await page.locator('.bk-slot').count()
    check('de eerste dag toont twee tijden', sloten === 2, String(sloten))
    const eersteTijd = await page.locator('.bk-slot').first().innerText()
    check('de tijd staat in de zone van de agenda (09:00 bij 08:00Z)',
      eersteTijd.trim() === '09:00', eersteTijd.trim())

    check('er is nog geen formulier vóór een keuze',
      (await page.locator('#bk-formulier').count()) === 0)

    await page.locator('.bk-slot').first().click()
    await page.waitForSelector('#bk-formulier', { timeout: 5_000 })
    check('na de keuze staat het formulier er', true)
    check('en de focus staat in het naamveld',
      (await page.evaluate(() => document.activeElement?.id)) === 'bk-naam')
    const gekozen = await page.locator('.bk-gekozen').innerText()
    check('het gekozen moment staat voluit in het scherm',
      /dinsdag 8 december.*09:00/i.test(gekozen), gekozen)

    await page.fill('#bk-naam', 'Jan Jansen')
    await page.fill('#bk-email', 'jan@bedrijf.nl')
    await page.fill('#bk-tel', '0612345678')
    await page.fill('#bk-vraag', 'Onze aansluiting zit vol.')
    await page.click('#bk-verstuur')

    await page.waitForSelector('.bk-klaar', { timeout: 10_000 })
    const klaar = await page.locator('.bk-klaar').innerText()
    check('de bevestiging staat er', /staat in de agenda/i.test(klaar), klaar.split('\n')[0])
    check('het moment staat in de bevestiging', /dinsdag 8 december.*09:00/i.test(klaar), klaar)
    const link = page.locator('.bk-klaar a[href^="https://meet.google.com"]')
    check('de Meet-link staat er als knop', (await link.count()) === 1)
    check('en wijst naar de link die de server gaf',
      (await link.getAttribute('href')) === 'https://meet.google.com/abc-defg-hij')
    await ctx.close()
  }

  /* ── 2 · wat de browser verstuurde ───────────────────────────────────── */
  console.log('\n② De client stuurt precies wat de server verwacht')
  {
    const { ctx, page } = await nieuwePagina()
    let verzonden = null
    page.on('request', r => {
      if (r.url().includes('/nep/afspraak') && r.method() === 'POST') {
        try { verzonden = JSON.parse(r.postData() ?? '{}') } catch { /* laat staan */ }
      }
    })
    await page.goto(`${BASIS}/contact.html`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.bk-slot')
    await page.locator('.bk-slot').nth(1).click()
    await page.fill('#bk-naam', 'Jan')
    await page.fill('#bk-email', 'jan@bedrijf.nl')
    await page.click('#bk-verstuur')
    await page.waitForSelector('.bk-klaar', { timeout: 10_000 })

    check('de start is het exacte moment uit de lijst',
      verzonden?.start === '2026-12-08T08:30:00.000Z', String(verzonden?.start))
    check('de honeypot gaat leeg mee',
      verzonden?.metadata?.company === '', JSON.stringify(verzonden?.metadata?.company))
    check('de verstreken tijd gaat mee', typeof verzonden?.metadata?.elapsed_ms === 'number')
    check('het merk gaat mee', verzonden?.site === 'vibe')
    const sleutels = Object.keys(verzonden ?? {}).sort().join(',')
    check('en er gaat geen adviseur, type, duur of eindtijd mee',
      !/resource|afspraaktype|duur|eind|tijdzone/i.test(sleutels), sleutels)
    await ctx.close()
  }

  /* ── 3 · het moment is net bezet ─────────────────────────────────────── */
  console.log('\n③ Een moment dat net bezet raakt is geen doodlopend pad')
  {
    modus = 'bezet'
    postTellingen = 0
    getTellingen = 0
    const { ctx, page } = await nieuwePagina()
    await page.goto(`${BASIS}/contact.html`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.bk-slot')
    const getVoor = getTellingen
    await page.locator('.bk-slot').first().click()
    await page.fill('#bk-naam', 'Jan')
    await page.fill('#bk-email', 'jan@bedrijf.nl')
    await page.click('#bk-verstuur')
    await page.waitForFunction(
      () => (document.getElementById('bk-status')?.textContent ?? '').includes('bezet'),
      null, { timeout: 10_000 })
    const melding = await page.locator('#bk-status').innerText()
    check('het scherm zegt dat het moment bezet is', /net bezet/i.test(melding), melding)
    check('en de lijst is opnieuw opgehaald', getTellingen > getVoor,
      `${getVoor} → ${getTellingen}`)
    check('de tijden staan er weer', (await page.locator('.bk-slot').count()) === 2)
    check('er staat geen bevestiging', (await page.locator('.bk-klaar').count()) === 0)
    await ctx.close()
  }

  /* ── 4 · de agenda valt weg ──────────────────────────────────────────── */
  console.log('\n④ Zonder agenda geen dode knop')
  {
    modus = 'stuk'
    const { ctx, page } = await nieuwePagina()
    await page.goto(`${BASIS}/contact.html`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.bk-terugval', { timeout: 10_000 })
    const tekst = await page.locator('.bk-terugval').innerText()
    check('er staat een terugval met een reden', /niet op te halen/i.test(tekst), tekst.split('\n')[1])
    check('met een telefoonnummer dat werkt',
      (await page.locator('.bk-terugval a[href^="tel:"]').count()) === 1)
    check('en een mailadres', (await page.locator('.bk-terugval a[href^="mailto:"]').count()) === 1)
    check('er staat geen knop die niets doet', (await page.locator('.bk-slot, .bk-dag').count()) === 0)
    check('het vragenformulier op de pagina blijft bestaan',
      (await page.locator('#ct-formulier').count()) === 1)
    await ctx.close()
  }

  /* ── 5 · geen vrije momenten ─────────────────────────────────────────── */
  console.log('\n⑤ Een lege agenda zegt dat hij leeg is')
  {
    modus = 'leeg'
    const { ctx, page } = await nieuwePagina()
    await page.goto(`${BASIS}/contact.html`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.bk-terugval', { timeout: 10_000 })
    check('het scherm zegt dat er geen momenten vrij zijn',
      /geen vrije momenten/i.test(await page.locator('.bk-terugval').innerText()))
    await ctx.close()
  }

  /* ── 6 · de link is er nog niet ──────────────────────────────────────── */
  console.log('\n⑥ Zonder Meet-link wordt er geen link verzonnen')
  {
    modus = 'zonderlink'
    const { ctx, page } = await nieuwePagina()
    await page.goto(`${BASIS}/contact.html`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.bk-slot')
    await page.locator('.bk-slot').first().click()
    await page.fill('#bk-naam', 'Jan')
    await page.fill('#bk-email', 'jan@bedrijf.nl')
    await page.click('#bk-verstuur')
    await page.waitForSelector('.bk-klaar', { timeout: 10_000 })
    const klaar = await page.locator('.bk-klaar').innerText()
    check('het scherm neemt de EERLIJKE slotzin van de server over',
      /Wij nemen contact met u op/i.test(klaar) && !/per e-mail/i.test(klaar), klaar)
    check('en er staat geen verzonnen meet-URL',
      (await page.locator('.bk-klaar a[href*="meet.google.com"]').count()) === 0)
    await ctx.close()
  }

  /* ── 7b · op een telefoon ────────────────────────────────────────────── */
  console.log('\n⑦b Op 390 px schuift er niets, en elke knop is te raken')
  {
    modus = 'goed'
    const { ctx, page } = await nieuwePagina({ width: 390, height: 844 }, true)
    await page.goto(`${BASIS}/contact.html`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.bk-slot', { timeout: 10_000 })

    const schuift = await page.evaluate(() =>
      document.documentElement.scrollWidth > window.innerWidth + 1)
    check('de pagina schuift niet horizontaal', schuift === false,
      await page.evaluate(() => `${document.documentElement.scrollWidth} vs ${window.innerWidth}`))

    /* De dagenrij MAG schuiven — dat is de bewuste keuze op smal — maar binnen
       zijn eigen container en niet in de pagina. */
    const dagenBinnen = await page.evaluate(() => {
      const r = document.querySelector('.bk-dagen')
      return r ? r.getBoundingClientRect().width <= window.innerWidth : false
    })
    check('de dagenrij blijft binnen de viewport', dagenBinnen === true)

    const klein = await page.evaluate(() => {
      const uit = []
      for (const el of document.querySelectorAll('.bk-dag,.bk-slot')) {
        const r = el.getBoundingClientRect()
        if (r.height < 44) uit.push(`${el.className.split(' ')[0]} ${Math.round(r.height)}px`)
      }
      return uit
    })
    check('elke dag- en tijdknop haalt 44 px hoogte', klein.length === 0, klein.slice(0, 3).join(', '))

    const kolommen = await page.evaluate(() => {
      const b = [...document.querySelectorAll('.bk-slot')].slice(0, 3)
        .map(e => Math.round(e.getBoundingClientRect().width))
      return b.join(',')
    })
    check('de tijdknoppen staan in gelijke kolommen', new Set(kolommen.split(',')).size === 1,
      kolommen)

    // En het formulier moet op een telefoon ook te gebruiken zijn.
    await page.locator('.bk-slot').first().click()
    await page.waitForSelector('#bk-formulier')
    const naRij = await page.evaluate(() =>
      document.documentElement.scrollWidth > window.innerWidth + 1)
    check('ook met het formulier open schuift er niets', naRij === false)
    const veldBreed = await page.evaluate(() => {
      const i = document.getElementById('bk-naam')
      return i ? i.getBoundingClientRect().width <= window.innerWidth : false
    })
    check('het naamveld past binnen de viewport', veldBreed === true)
    check('de privacyregel met de link staat onder de knop',
      (await page.locator('.bk-privacy a[href="/privacy"]').count()) === 1)
    await ctx.close()
  }

  /* ── 7 · de oude planner is weg ──────────────────────────────────────── */
  console.log('\n⑦ Geen externe planner meer in de pagina')
  {
    modus = 'goed'
    const { ctx, page } = await nieuwePagina()
    const buitenaf = []
    page.on('request', r => {
      const h = new URL(r.url()).hostname
      if (h !== '127.0.0.1') buitenaf.push(h)
    })
    await page.goto(`${BASIS}/contact.html`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.bk-dag')
    await page.locator('.ct-kanaal a[href="#plan"]').click()
    check('de kanalenkaart wijst naar de planner op dezelfde pagina',
      page.url().endsWith('#plan'), page.url().slice(-12))
    check('er wordt niets van een externe planner geladen',
      !buitenaf.some(h => /calendly|cal\.com|acuity|setmore/i.test(h)),
      [...new Set(buitenaf)].join(', ') || 'niets naar buiten')
    const html = await page.content()
    check('en de opmaak noemt er ook geen', !/calendly/i.test(html))
    await ctx.close()
  }
  /* ── 8 · een agenda die we niet kunnen uitlezen ──────────────────────── */
  console.log('\n⑧ Een agenda die we niet kunnen uitlezen levert geen momenten')
  {
    /* ══ DIT SCENARIO IS 3-12-2026 OMGEKEERD ════════════════════════════════
     *
     * Het meette hiervoor: de momenten blijven staan, en er komt één zin bij
     * die zegt dat wij het nog bevestigen. Dat voorbehoud is weg, en met reden:
     * het stond onder een knop die "vrij" zei terwijl dat niet zeker was. Een
     * bezoeker kiest dan alsnog, en merkt het pas als er niemand komt.
     *
     * De server biedt zulke momenten niet meer aan. Deze pagina krijgt dus een
     * LEGE lijst met `agendaLeesbaar: false`, en hoort dan de terugval te tonen
     * met de eerlijke reden — niet "de agenda is leeg", want dat is hij niet.
     */
    modus = 'onleesbaar'
    const { ctx, page } = await nieuwePagina()
    await page.goto(`${BASIS}/contact.html`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.bk-terugval', { timeout: 10_000 })

    check('er staat geen enkel moment op de pagina',
      (await page.locator('.bk-slot').count()) === 0)
    check('en er staat ook geen voorbehoud meer — dat hoort bij aanbieden',
      (await page.locator('.bk-voorbehoud').count()) === 0)

    const tekst = (await page.locator('.bk-terugval').innerText()).replace(/\s+/g, ' ')
    check('de reden is dat wij de agenda niet kunnen uitlezen',
      /niet uitlezen/i.test(tekst), tekst.slice(0, 120))
    check('en NIET dat de agenda leeg zou zijn', !/geen vrije momenten/i.test(tekst),
      tekst.slice(0, 120))
    check('het is geen waarschuwing met een uitroepteken', !/!/.test(tekst), tekst.slice(0, 120))

    /* De wegen die het wél doen moeten er staan. Zonder dit is "wij bieden niets
       aan" een doodlopende pagina in plaats van een eerlijke. */
    check('telefoon staat er als uitweg',
      (await page.locator('.bk-terugval a[href^="tel:"]').count()) === 1)
    check('en e-mail ook',
      (await page.locator('.bk-terugval a[href^="mailto:"]').count()) === 1)
    await ctx.close()
  }

  /* ── 9 · een server die nog wel momenten stuurt bij een halve agenda ──── */
  console.log('\n⑨ De oude servervorm levert geen valse zekerheid')
  {
    /* Deze pagina en het platform worden apart uitgerold. Draait er even een
       server van vóór 3-12-2026 — die stuurt momenten MÉT `betrouwbaar: false` —
       dan mag deze pagina die momenten niet als zekerheid presenteren. Hij leest
       daarom beide velden, en `betrouwbaar: false` weegt even zwaar als
       `agendaLeesbaar: false`. */
    modus = 'oude-server-onbetrouwbaar'
    const { ctx, page } = await nieuwePagina()
    await page.goto(`${BASIS}/contact.html`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.bk-dag', { timeout: 10_000 })
    check('de momenten staan er — de server stuurt ze nu eenmaal',
      (await page.locator('.bk-slot').count()) >= 1)
    check('maar het scherm belooft geen zekerheid met een voorbehoudzin',
      (await page.locator('.bk-voorbehoud').count()) === 0)
    await ctx.close()
  }

  /* ── 10 · en zonder het veld blijft het scherm zoals het was ──────────── */
  console.log('\n⑩ Zonder het veld blijft het scherm zoals het was')
  {
    modus = 'goed'
    const { ctx, page } = await nieuwePagina()
    await page.goto(`${BASIS}/contact.html`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.bk-dag', { timeout: 10_000 })
    check('geen voorbehoud wanneer de server niets zegt',
      (await page.locator('.bk-voorbehoud').count()) === 0)
    check('en de momenten staan er gewoon',
      (await page.locator('.bk-slot').count()) >= 1)
    await ctx.close()
  }

  /* ══ DE POP-UP — 14 DECEMBER 2026 ═══════════════════════════════════════
     Op elke andere pagina dan /contact opent "Plan een gesprek" dezelfde
     planner in een <dialog>. De gevallen hieronder lopen die pop-up door op
     de homepage, een projectpagina en een regiopagina in een submap (die
     chrome.js met een absoluut pad laadt), en meten de uitwegen. */

  async function klikZonderNavigatie(page, selector, init = {}) {
    return page.evaluate(([sel, init]) => {
      const a = document.querySelector(sel)
      if (!a) return 'geen element'
      const e = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init })
      /* Laat de browser niet echt weggaan: alleen meten of de kliklaag hem
         tegenhield. Een listener die als laatste op window draait. */
      let tegen = null
      window.addEventListener('click', ev => { tegen = ev.defaultPrevented; ev.preventDefault() }, { once: true })
      a.dispatchEvent(e)
      return tegen
    }, [selector, init])
  }

  console.log('\n⑪ De headerknop op de homepage opent de planner in een pop-up')
  {
    modus = 'goed'
    const { ctx, page } = await nieuwePagina()
    let verzonden = null
    page.on('request', r => {
      if (r.url().includes('/nep/afspraak') && r.method() === 'POST') {
        try { verzonden = JSON.parse(r.postData() ?? '{}') } catch { /* laat staan */ }
      }
    })
    await page.goto(`${BASIS}/index.html`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.ve-header a[data-boeking-popup]', { timeout: 10_000 })
    check('de planner is nog niet geladen vóór de klik',
      (await page.evaluate(() => !window.VIBE_PLANNER && !document.querySelector('link[href$="boeking.css"]'))))
    const voor = page.url()
    await page.locator('.ve-header a[data-boeking-popup]').click()
    await page.waitForSelector('dialog.bk-modal[open] .bk-kal__dag--vrij', { timeout: 10_000 })
    check('de pop-up staat open met de dagen', true)
    check('de bezoeker blijft op de pagina', page.url() === voor, page.url())
    check('het is een modale dialoog', await page.evaluate(() =>
      document.querySelector('dialog.bk-modal').matches(':modal')))
    check('de pagina eronder schuift niet mee', await page.evaluate(() =>
      getComputedStyle(document.documentElement).overflow === 'hidden'))

    /* De kalender: een maand, alleen de dagen met tijd zijn aan te klikken. */
    check('er staat een maandkalender', /december 2026/i.test(await page.locator('.bk-kal__maand').innerText()))
    check('alleen de twee vrije dagen zijn aan te klikken',
      (await page.locator('.bk-modal .bk-kal__dag:not([disabled])').count()) === 2)
    check('de andere dagen van de maand staan er wel, uitgeschakeld',
      (await page.locator('.bk-modal .bk-kal__dag[disabled]').count()) === 29)
    check('de eerste vrije dag toont zijn tijden ernaast',
      (await page.locator('.bk-modal .bk-tijden .bk-slot').count()) === 2)
    await page.locator('.bk-modal .bk-kal__dag--vrij', { hasText: /^9$/ }).click()
    check('een klik op een andere dag wisselt de tijden',
      (await page.locator('.bk-modal .bk-tijden .bk-slot').count()) === 1
      && /woensdag 9 december/i.test(await page.locator('.bk-kal__daglabel').innerText()))
    await page.locator('.bk-modal .bk-slot').first().click()
    check('een klik op een tijd toont het formulier in plaats van de kalender',
      (await page.locator('.bk-modal .bk-kal').count()) === 0
      && (await page.locator('.bk-modal #bk-formulier').count()) === 1)
    await page.locator('.bk-terug').click()
    check('met een weg terug naar de kalender', (await page.locator('.bk-modal .bk-kal').count()) === 1)
    await page.locator('.bk-modal .bk-kal__dag--vrij', { hasText: /^8$/ }).click()
    await page.locator('.bk-modal .bk-slot').first().click()
    await page.fill('#bk-naam', 'Jan Jansen')
    await page.fill('#bk-email', 'jan@bedrijf.nl')
    await page.click('#bk-verstuur')
    await page.waitForSelector('.bk-modal .bk-klaar', { timeout: 10_000 })
    check('de boeking wordt in de pop-up bevestigd',
      /staat in de agenda/i.test(await page.locator('.bk-modal .bk-klaar').innerText()))
    check('met de Meet-link', (await page.locator('.bk-modal .bk-klaar a[href^="https://meet.google.com"]').count()) === 1)
    const pu = new URL(verzonden?.paginaUrl ?? 'http://x/')
    check('paginaUrl is de bestemming van de knop, met de herkomst',
      pu.pathname === '/contact' && pu.searchParams.get('utm_content') === 'index', verzonden?.paginaUrl)
    check('de herkomstbag van attributie.js gaat mee', !!verzonden?.attributie,
      JSON.stringify(verzonden?.attributie ?? null).slice(0, 80))
    const sleutels = Object.keys(verzonden ?? {}).sort().join(',')
    check('en de body heeft dezelfde velden als op /contact',
      sleutels === 'attributie,bedrijf,email,landingPage,metadata,naam,paginaUrl,referrer,site,start,telefoon,vraag', sleutels)

    await page.keyboard.press('Escape')
    await page.waitForFunction(() => !document.querySelector('dialog.bk-modal').open)
    check('Escape sluit de pop-up', true)
    check('de focus keert terug naar de knop', await page.evaluate(() =>
      document.activeElement?.matches('.ve-header a[data-boeking-popup]')))
    check('en de pagina schuift weer', await page.waitForFunction(() =>
      getComputedStyle(document.documentElement).overflow !== 'hidden', null, { timeout: 2_000 })
      .then(() => true, () => false))

    await page.locator('.ve-header a[data-boeking-popup]').click()
    await page.waitForSelector('dialog.bk-modal[open] .bk-kal__dag--vrij', { timeout: 10_000 })
    check('opnieuw openen na een boeking geeft een verse lijst',
      (await page.locator('.bk-modal .bk-klaar').count()) === 0)
    await page.locator('.bk-modal__sluit').click()
    check('de sluitknop sluit', await page.evaluate(() => !document.querySelector('dialog.bk-modal').open))
    check('er is maar één dialoog', (await page.locator('dialog.bk-modal').count()) === 1)
    await ctx.close()
  }

  console.log('\n⑫ De afspraakknop in de pagina zelf, en een pagina in een submap')
  {
    for (const pad of ['/project-arnhem-60.html', '/regios/drenthe.html']) {
      const { ctx, page } = await nieuwePagina()
      await page.goto(`${BASIS}${pad}`, { waitUntil: 'domcontentloaded' })
      const sel = (await page.locator('main a[data-boekingsherkomst]').count())
        ? 'main a[data-boekingsherkomst]' : '.ve-header a[data-boeking-popup]'
      await page.waitForSelector(sel, { timeout: 10_000 })
      await page.locator(sel).first().click()
      await page.waitForSelector('dialog.bk-modal[open] .bk-kal__dag--vrij', { timeout: 10_000 })
      check(`${pad}: ${sel.split(' ')[0]}-knop opent de pop-up`, true)
      await ctx.close()
    }
  }

  console.log('\n⑬ Wat GEEN pop-up opent')
  {
    const { ctx, page } = await nieuwePagina()
    await page.goto(`${BASIS}/index.html`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.ve-header a[data-boeking-popup]', { timeout: 10_000 })
    check('Ctrl-klik op de afspraakknop navigeert gewoon (nieuw tabblad)',
      (await klikZonderNavigatie(page, '.ve-header a[data-boeking-popup]', { ctrlKey: true })) === false)
    check('de footerlink "Plan een gesprek" is gewone navigatie',
      (await klikZonderNavigatie(page, 'footer a[href="/contact"]')) === false)
    check('een gewone link zonder attribuut wordt niet afgevangen',
      (await klikZonderNavigatie(page, '.ve-header a[href="/projecten"]')) === false)
    check('en er is geen dialoog geopend', (await page.locator('dialog.bk-modal[open]').count()) === 0)
    await ctx.close()
  }

  console.log('\n⑭ Op /contact opent geen tweede planner')
  {
    const { ctx, page } = await nieuwePagina()
    await page.goto(`${BASIS}/contact.html`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.bk-dag', { timeout: 10_000 })
    await page.locator('.ve-header a[data-boeking-popup]').click()
    await page.waitForTimeout(400)
    check('geen dialoog', (await page.locator('dialog.bk-modal').count()) === 0)
    check('één planner op de pagina', (await page.locator('#bk-status').count()) === 1)
    check('de opmaak komt uit vibe/boeking.css', await page.evaluate(() =>
      getComputedStyle(document.querySelector('.bk-slot')).minHeight === '44px'))
    await ctx.close()
  }

  console.log('\n⑮ Valt de agenda weg in de pop-up, dan wijst de terugval naar het formulier')
  {
    modus = 'stuk'
    const { ctx, page } = await nieuwePagina()
    await page.goto(`${BASIS}/index.html`, { waitUntil: 'domcontentloaded' })
    await page.locator('.ve-header a[data-boeking-popup]').click()
    await page.waitForSelector('dialog.bk-modal[open] .bk-terugval', { timeout: 10_000 })
    const t = await page.locator('.bk-modal .bk-terugval').innerText()
    check('geen "hieronder" — er staat hier geen formulier', !/hieronder/i.test(t), t.replace(/\s+/g, ' ').slice(0, 100))
    check('wel een link naar het vragenformulier',
      (await page.locator('.bk-modal .bk-terugval a[href="/contact#ct-formulier"]').count()) === 1)
    check('en telefoon', (await page.locator('.bk-modal .bk-terugval a[href^="tel:"]').count()) === 1)
    await ctx.close()
    modus = 'goed'
  }

  console.log('\n⑯ Laadt de planner niet, dan navigeert de knop alsnog naar /contact')
  {
    const { ctx, page } = await nieuwePagina()
    await page.route('**/vibe/boeking.js', r => r.abort())
    await page.goto(`${BASIS}/index.html`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.ve-header a[data-boeking-popup]', { timeout: 10_000 })
    await Promise.all([
      page.waitForURL(/\/contact\?/, { timeout: 10_000 }),
      page.locator('.ve-header a[data-boeking-popup]').click(),
    ])
    check('de bezoeker komt op /contact met de herkomst',
      new URL(page.url()).searchParams.get('utm_content') === 'index', page.url())
    await ctx.close()
  }

  console.log('\n⑰ Op een telefoon: via het mobiele menu, volle breedte, niets schuift')
  {
    const { ctx, page } = await nieuwePagina({ width: 390, height: 844 }, true)
    /* De cookiemelding ligt op een telefoon over het menu; een bezoeker die
       al gekozen heeft, ziet hem niet meer. */
    await page.addInitScript(() => localStorage.setItem('vibe_consent_v1',
      JSON.stringify({ v: 1, analytics: false, marketing: false, t: Date.now() })))
    await page.goto(`${BASIS}/index.html`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.ve-menubtn', { timeout: 10_000 })
    const burger = page.locator('.ve-menubtn')
    await burger.click()
    const mob = page.locator('.ve-mobiel a[data-boeking-popup]')
    await mob.waitFor({ state: 'visible', timeout: 5_000 })
    await mob.click()
    await page.waitForSelector('dialog.bk-modal[open] .bk-slot', { timeout: 10_000 })
    const maat = await page.evaluate(() => {
      const r = document.querySelector('dialog.bk-modal').getBoundingClientRect()
      return { b: Math.round(r.width), h: Math.round(r.height), vw: innerWidth, vh: innerHeight }
    })
    check('de pop-up vult het scherm', maat.b === maat.vw && maat.h === maat.vh, JSON.stringify(maat))
    check('het mobiele menu is dicht', await page.waitForFunction(() =>
      document.getElementById('ve-mobiel').hidden, null, { timeout: 2_000 }).then(() => true, () => false))
    const klein = await page.evaluate(() => [...document.querySelectorAll('.bk-modal .bk-kal__dag--vrij,.bk-modal .bk-slot')]
      .filter(e => e.getBoundingClientRect().height < 44).length)
    check('elke dag- en tijdknop haalt 44 px', klein === 0, String(klein))
    await page.locator('.bk-modal .bk-slot').first().click()
    await page.waitForSelector('#bk-formulier')
    const schuift = await page.evaluate(() => {
      const r = document.querySelector('.bk-modal__romp')
      return r.scrollWidth > r.clientWidth + 1
    })
    check('het formulier schuift niet horizontaal', schuift === false)
    await page.locator('#bk-verstuur').scrollIntoViewIfNeeded()
    check('de verstuurknop is bereikbaar', await page.locator('#bk-verstuur').isVisible())
    await page.screenshot({ path: process.env.SCHERM ? `${process.env.SCHERM}/popup-390.png` : '/dev/null' }).catch(() => {})
    await ctx.close()
  }

  console.log('\n⑱ Wijzen is voorladen: de agenda staat klaar vóór de klik')
  {
    modus = 'goed'
    const { ctx, page } = await nieuwePagina()
    await page.goto(`${BASIS}/index.html`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.ve-header a[data-boeking-popup]', { timeout: 10_000 })
    const voor = getTellingen
    await page.locator('.ve-header a[data-boeking-popup]').hover()
    await page.waitForFunction(() => !!window.VIBE_PLANNER, null, { timeout: 5_000 })
    await page.waitForTimeout(300)
    check('aanwijzen laadt de planner en vraagt de agenda op', getTellingen === voor + 1,
      `${voor} → ${getTellingen}`)
    await page.locator('.ve-header a[data-boeking-popup]').click()
    await page.waitForSelector('dialog.bk-modal[open] .bk-kal__dag--vrij', { timeout: 5_000 })
    check('de klik gebruikt die lijst en vraagt niet opnieuw op', getTellingen === voor + 1,
      `${voor} → ${getTellingen}`)
    await ctx.close()
  }

  console.log('\n⑲ Een trage agenda: de pop-up staat er meteen, met een skelet')
  {
    modus = 'traag'
    const { ctx, page } = await nieuwePagina()
    await page.goto(`${BASIS}/index.html`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.ve-header a[data-boeking-popup]', { timeout: 10_000 })
    const t0 = Date.now()
    await page.locator('.ve-header a[data-boeking-popup]').click()
    await page.waitForSelector('dialog.bk-modal[open] .bk-skelet', { timeout: 5_000 })
    const open = Date.now() - t0
    check('de pop-up opent zonder op de agenda te wachten', open < 1200, `${open} ms`)
    await page.waitForSelector('dialog.bk-modal[open] .bk-kal__dag--vrij', { timeout: 10_000 })
    check('en het skelet maakt plaats voor de kalender',
      (await page.locator('.bk-modal .bk-skelet').count()) === 0)
    await ctx.close()
    modus = 'goed'
  }
} finally {
  await browser.close()
  server.close()
}

console.log('\n' + '─'.repeat(60))
console.log(`BOEKING-BROWSER = ${fouten === 0 ? 'OK' : 'MISLUKT'}`)
console.log(`ASSERTION FAILURES = ${fouten}`)
process.exit(fouten === 0 ? 0 : 1)
