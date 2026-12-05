// Opens the built demo in a real browser at desktop and phone sizes, runs every sample, tries every
// export and the sign-off flow, checks for console errors and horizontal scrolling, and runs axe for
// WCAG 2.2 AA. Needs Playwright with Chromium installed. Run `npm run build:site` first.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import JSZip from 'jszip';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const siteDir = join(root, 'site', 'build');
const axePath = require.resolve('axe-core/axe.min.js');
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright is not installed. Install it with: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  try {
    const file = join(siteDir, path === '/' || path === '\\' ? 'index.html' : path);
    if (!file.startsWith(siteDir)) throw new Error('outside the site');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

// What Word shows after "Accept all changes": tracked insertions kept, tracked deletions gone.
function acceptedText(doc) {
  const decode = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const paras = [...doc.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)].map((m) => m[1].replace(/<w:del\s[\s\S]*?<\/w:del>/g, ''));
  return paras.map((p) => [...p.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => decode(m[1])).join('')).join('\n');
}

const problems = [];
const browser = await chromium.launch();
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
const step = (page) => page.$eval('section.step:not([hidden])', (s) => s.dataset.step);

for (const [name, viewport] of [['desktop', { width: 1280, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
  for (const colorScheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport, colorScheme, acceptDownloads: true });
    const page = await ctx.newPage();
    const where = `${name} ${colorScheme}`;
    page.on('console', (m) => m.type() === 'error' && problems.push(`${where}: console error ${m.text()}`));
    page.on('pageerror', (e) => problems.push(`${where}: page error ${e.message}`));
    await page.goto(url);
    await page.waitForSelector('.example');
    // The page follows the device: paper on a light device, dark on a dark one, until the visitor picks.
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const expected = colorScheme === 'dark' ? 'rgb(21, 23, 27)' : 'rgb(246, 243, 236)';
    if (bg !== expected) problems.push(`${where}: the page did not follow the device's ${colorScheme} setting (${bg})`);
    if ((await page.isChecked('#theme')) !== (colorScheme === 'dark')) problems.push(`${where}: the dark background box does not match the page`);
    if (colorScheme === 'dark') await page.evaluate(() => (() => { const t = document.getElementById('theme'); if (!t.checked) t.click(); })());
    if (await wide(page)) problems.push(`${where}: step 1 scrolls sideways`);

    // The opening screen on a phone has a way to start and a way to see an example, above the list of rules.
    if (name === 'phone') {
      for (const id of ['#start-paste', '#start-example']) {
        const box = await page.$eval(id, (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, height: r.height }; });
        const chips = await page.$eval('.covers', (el) => el.getBoundingClientRect().top);
        if (box.bottom > viewport.height || box.top > chips || box.height < 44) problems.push(`${where}: ${id} is not a 44px control in the opening screen above the rules (${JSON.stringify(box)})`);
      }
    } else if (await page.isVisible('#start-paste')) problems.push(`${where}: the phone start buttons show on a wide screen`);
    // The example tabs never leave one tab alone on a row.
    const rows = await page.$$eval('.show-tab', (t) => { const m = {}; for (const x of t) { const y = Math.round(x.getBoundingClientRect().top); m[y] = (m[y] || 0) + 1; } return Object.values(m); });
    if (rows.length > 1 && rows.includes(1)) problems.push(`${where}: an example tab sits alone on a row (${rows.join(', ')})`);

    // The rotating showcase: every tab shows marked copy with notes, and pause stops the rotation.
    const tabs = await page.$$('#show-tabs [role=tab]');
    for (let i = 0; i < tabs.length; i++) {
      await page.click(`#show-tab-${i}`);
      const marks = await page.$$eval('#show-doc mark', (m) => m.length);
      const notes = await page.$$eval('#show-notes li', (n) => n.length);
      if (!marks || !notes) problems.push(`${where}: showcase tab ${i + 1} shows no marked problems`);
      if (await wide(page)) problems.push(`${where}: showcase tab ${i + 1} scrolls sideways`);
      // The rules named under the example are the ones lit up in the list of rules it checks.
      const lit = await page.$$eval('#covers-list li.on b', (b) => b.map((x) => x.textContent));
      const line = (await page.textContent('#show-rules')) ?? '';
      if (!lit.length || lit.some((name) => !line.includes(name.split(',')[0]))) problems.push(`${where}: showcase tab ${i + 1} lights up ${lit.join(', ')} but names "${line}"`);
    }
    // "See all rules" opens the full list.
    await page.click('#covers-all');
    if (!(await page.evaluate(() => document.getElementById('all-rules').open))) problems.push(`${where}: See all rules did not open the list`);
    await page.evaluate(() => { document.getElementById('all-rules').open = false; window.scrollTo(0, 0); });
    // The examples never move on their own; the button starts and stops them.
    if ((await page.getAttribute('#show-pause', 'title')) !== 'Play the examples') problems.push(`${where}: the examples started moving on their own`);
    await page.click('#show-pause');
    if ((await page.getAttribute('#show-pause', 'title')) !== 'Pause the examples') problems.push(`${where}: the play button did not start the examples`);
    await page.click('#show-pause');

    // Every example goes straight to its results.
    const ids = await page.$$eval('.example', (b) => b.map((x) => x.dataset.id));
    for (const id of ids) {
      if (await page.isVisible('#stepper li:first-child button')) await page.click('#stepper li:first-child button');
      if (!(await page.isVisible(`.example[data-id="${id}"]`))) await page.click('.more-examples summary');
      await page.click(`.example[data-id="${id}"]`);
      if ((await step(page)) !== '3') problems.push(`${where}: example ${id} did not open the results`);
      if ((await page.locator('.item').count()) === 0) problems.push(`${where}: example ${id} shows nothing to fix`);
      if (await wide(page)) problems.push(`${where}: example ${id} scrolls sideways`);
    }

    // One-click fixes: swapping in the prescribed crypto warning clears it and the checks it satisfies.
    if (await page.isVisible('#stepper li:first-child button')) await page.click('#stepper li:first-child button');
    await page.click('.example[data-id="lena-post"]');
    await page.locator('details.item:has(.item-title:has-text("exactly as written")) > summary').click();
    await page.click('details.item[open] button:has-text("Swap it in for me")');
    if (!/1 of 6 done/.test(await page.textContent('#progress'))) problems.push(`${where}: swapping in the crypto warning did not clear it and count the one it raised (${await page.textContent("#progress")})`);
    if (await page.isHidden('#raised')) problems.push(`${where}: a warning placed too low after a fix was not reported`);

    // The Word file holds exactly what the page shows: the swap is in it, and nothing the writer did not add.
    {
      const [d] = await Promise.all([page.waitForEvent('download'), page.click('#export-docx')]);
      const zip = await JSZip.loadAsync(readFileSync(await d.path()));
      const word = acceptedText(await zip.file('word/document.xml').async('string'));
      const original = await page.inputValue('#editor');
      if (word.split('\n').length !== original.split('\n').length) problems.push(`${where}: the Word file added lines the writer never added`);
      if (!/lose all the money you invest/.test(word)) problems.push(`${where}: the Word file is missing the warning the writer swapped in`);
    }

    // A marked word opens its item in the list.
    await page.click('.doc mark >> nth=0');
    if ((await page.locator('details.item[open]').count()) === 0) problems.push(`${where}: selecting a marked word opened nothing`);

    // Own copy: paste, answer the questions, check.
    if (await page.isVisible('#stepper li:first-child button')) await page.click('#stepper li:first-child button');
    await page.fill('#editor', 'Guaranteed returns of 9% a year with zero risk. Join today.');
    await page.click('#to-2');
    if ((await step(page)) !== '2') problems.push(`${where}: Next did not open the questions`);
    if (await wide(page)) problems.push(`${where}: step 2 scrolls sideways`);
    // This copy gives no clue to its type, so the person has to pick one before the check runs.
    await page.click('#to-3');
    if ((await step(page)) !== '2') problems.push(`${where}: the check ran without a copy type`);
    await page.check(`input[name="type"][value="landing-page"]`);
    await page.click('#to-3');
    if ((await step(page)) !== '3') problems.push(`${where}: Check my copy did not open the results`);
    if (!/to fix/.test(await page.textContent('#s3-h'))) problems.push(`${where}: own copy headline is wrong`);

    // A reload keeps the copy and the step, and the browser's Back and Forward move between steps.
    await page.reload();
    if ((await step(page)) !== '3') problems.push(`${where}: a reload did not come back to the fixes`);
    if (!(await page.inputValue('#editor')).startsWith('Guaranteed returns')) problems.push(`${where}: a reload lost the copy`);
    await page.goBack();
    if ((await step(page)) !== '2') problems.push(`${where}: the browser's Back button did not go back a step`);
    await page.goForward();
    if ((await step(page)) !== '3') problems.push(`${where}: the browser's Forward button did not go forward a step`);

    for (const button of ['#export-docx', '#export-json']) {
      const [d] = await Promise.all([page.waitForEvent('download'), page.click(button)]);
      if (!d.suggestedFilename()) problems.push(`${where}: ${button} gave no file`);
    }

    await page.click('#to-4');
    if (await wide(page)) problems.push(`${where}: step 4 scrolls sideways`);
    for (const [n, r] of [['Test Writer', 'Content lead'], ['Test Checker', 'Compliance'], ['Test Counsel', 'Legal']]) {
      await page.fill('#reviewer', n);
      await page.fill('#role', r);
      await page.fill('#comments', 'Test run: approving with open items to check the record.');
      await page.check('input[name="decision"][value="approve"]');
      await page.click('#signoff button[type=submit]');
      await page.waitForTimeout(100);
    }
    if (!(await page.textContent('#log-status')).includes('nothing has changed')) problems.push(`${where}: approval record not intact`);
    if ((await page.locator('.stages li.cleared').count()) !== 1) problems.push(`${where}: no cleared mark after three approvals`);
    for (const button of ['#export-pdf', '#export-csv']) {
      const [d] = await Promise.all([page.waitForEvent('download'), page.click(button)]);
      if (!d.suggestedFilename()) problems.push(`${where}: ${button} gave no file`);
    }

    // The sign-off file opens on another computer with the copy, the fixes and every decision.
    {
      const [d] = await Promise.all([page.waitForEvent('download'), page.click('#export-handoff')]);
      const other = await browser.newContext({ viewport, colorScheme });
      const p2 = await other.newPage();
      p2.on('pageerror', (e) => problems.push(`${where} sign-off file: page error ${e.message}`));
      await p2.goto(url);
      await p2.setInputFiles('#file', { name: d.suggestedFilename(), mimeType: 'application/json', buffer: readFileSync(await d.path()) });
      await p2.waitForSelector('section[data-step="3"]:not([hidden])');
      if (!(await p2.isVisible('#handoff-note'))) problems.push(`${where}: the opened sign-off file does not say who reviewed it last`);
      if (!(await p2.textContent('#handoff-status')).includes('3 earlier decisions')) problems.push(`${where}: the sign-off file lost its decisions`);
      if (!(await p2.textContent('#log-status')).includes('nothing has changed')) problems.push(`${where}: the opened sign-off record does not check out`);
      if ((await p2.locator('.stages li.cleared').count()) !== 1) problems.push(`${where}: the opened sign-off file is not shown as signed off`);
      await other.close();
    }

    // Larger text must not break the layout.
    await page.click('#comfort');
    for (const n of ['1', '2', '3', '4']) {
      await page.click(`#stepper li:nth-child(${n}) button`);
      if (await wide(page)) problems.push(`${where}: step ${n} scrolls sideways with larger text`);
    }

    // The optional AI second read, with the AI company's reply faked: the request goes only to that
    // company, and what comes back shows up as a card marked AI read.
    if (name === 'desktop' && colorScheme === 'light') {
      const sent = [];
      await page.route('https://api.anthropic.com/**', async (route) => {
        const body = JSON.parse(route.request().postData() ?? '{}');
        sent.push(route.request().url());
        const prompt = body.messages?.[0]?.content ?? '';
        const raised = prompt.split('Already raised by the pattern check:')[1]?.split('The copy, with line numbers:')[0] ?? '';
        const rules = (prompt.split('Rules that apply:')[1] ?? '').split('\n').map((l) => l.match(/^- ([\w-]+\/[\w-]+):/)?.[1]).filter(Boolean);
        const ruleId = rules.find((r) => !raised.includes(r));
        const first = (prompt.split('The copy, with line numbers:\n')[1] ?? '').split('\n')[0].replace(/^1: /, '').split(' ').slice(0, 3).join(' ');
        const text = JSON.stringify({ problems: [{ ruleId, quote: first, why: 'A test reply.' }] });
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ id: 'msg_test', type: 'message', role: 'assistant', model: body.model, content: [{ type: 'text', text }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }),
        });
      });
      await page.click('#stepper li:first-child button');
      await page.click(`.example[data-id="${ids[0]}"]`);
      const before = await page.$$eval('details.item', (d) => d.length);
      await page.click('.ai-read > summary');
      await page.fill('#ai-key', 'sk-ant-test');
      await page.click('#ai-run');
      await page.waitForFunction(() => /found|did not run/.test(document.getElementById('ai-status').textContent ?? ''));
      const status = await page.textContent('#ai-status');
      const after = await page.$$eval('details.item', (d) => d.length);
      if (!/found 1 more thing/.test(status ?? '') || after !== before + 1 || !(await page.isVisible('.ai-tag'))) problems.push(`${where}: the AI second read did not add its card (${status})`);
      if (sent.length !== 1) problems.push(`${where}: the AI second read sent ${sent.length} requests`);
      await page.unroute('https://api.anthropic.com/**');
    }
    await ctx.close();

    {
      const c2 = await browser.newContext({ viewport, colorScheme, acceptDownloads: true });
      const p2 = await c2.newPage();
      p2.on('pageerror', (e) => problems.push(`${where} crowd checks: page error ${e.message}`));
      await p2.goto(url);
      await p2.waitForSelector('.example');
      // A pick in Reading settings overrides the device and survives a reload.
      await p2.click('#reading > summary');
      await p2.click('#theme');
      await p2.reload();
      await p2.waitForSelector('.example');
      const flipped = await p2.evaluate(() => getComputedStyle(document.body).backgroundColor);
      if (flipped === (colorScheme === 'dark' ? 'rgb(21, 23, 27)' : 'rgb(246, 243, 236)')) problems.push(`${where}: the dark background choice did not override the device after a reload`);

      if (colorScheme === 'light') {
        // A broken PDF gets plain words, never the reading library's error.
        await p2.setInputFiles('#file', { name: 'broken.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7 not really a PDF') });
        await p2.waitForFunction(() => !/^Reading/.test(document.getElementById('file-status').textContent ?? ''));
        if ((await p2.textContent('#file-status')) !== "We couldn't read that PDF. Try a Word file or paste the text.") problems.push(`${where}: a broken PDF showed "${await p2.textContent('#file-status')}"`);

        // UK savings copy has no product rules: said on the questions step, and the result is never a pass.
        await p2.fill('#editor', 'Fixed-rate saver: 4.6% AER. Your rate is guaranteed for the full term. Open an account with Brindlemark today.');
        await p2.click('#to-2');
        if (!/Not fully checked/.test((await p2.isVisible('#coverage-warn')) ? (await p2.textContent('#coverage-warn')) ?? '' : '')) problems.push(`${where}: the questions step did not say UK savings will not be fully checked`);
        if (!(await p2.$('input[name="type"]:checked'))) await p2.check('input[name="type"][value="landing-page"]');
        await p2.click('#to-3');
        const head = (await p2.textContent('#s3-h')) ?? '';
        const shown = await p2.$eval('section[data-step="3"]', (sec) => sec.innerText);
        if (!/^Not fully checked.*UK.*savings/.test(head) || /No issues found|Nothing found/.test(shown) || (await p2.locator('.all-clear.partial').count()) !== 1) problems.push(`${where}: UK savings copy looked like a pass ("${head}")`);

        // Copy with dollars and FINRA is not ticked as the UK: the guess comes from the copy and says so.
        await p2.click('#stepper li:first-child button');
        await p2.fill('#editor', 'Trade US stocks from $1 with Tarnwick. Member FINRA and SIPC.');
        await p2.click('#to-2');
        const ticked = await p2.$$eval('input[name="country"]:checked', (i) => i.map((x) => x.value));
        if (ticked.join() !== 'US' || !/Guessed from your copy/.test((await p2.textContent('#country-hint')) ?? '')) problems.push(`${where}: US copy was ticked as ${ticked.join(', ')} without saying it was a guess`);

        // Past 50,000 characters the paste is held back with a friendly message, not checked.
        await p2.click('#stepper li:first-child button');
        const para = 'Guaranteed returns of 9% a year with zero risk. Join Corvane today.\n';
        await p2.fill('#editor', para.repeat(Math.ceil(50001 / para.length)));
        await p2.click('#to-2');
        if (!(await p2.isVisible('section[data-step="1"]')) || !/Split it into pieces/.test((await p2.textContent('#file-status')) ?? '')) problems.push(`${where}: a paste over 50,000 characters was not held back with a message`);
        // A very long paste gets a notice, says it is checking, and repeated problems are one card with a count.
        await p2.fill('#editor', para.repeat(Math.floor(40000 / para.length)));
        if (!(await p2.isVisible('#long-note'))) problems.push(`${where}: a 40,000 character paste showed no notice`);
        await p2.click('#to-2');
        if (!(await p2.$('input[name="type"]:checked'))) await p2.check('input[name="type"][value="landing-page"]');
        await p2.click('#to-3');
        if (!/Checking a long piece/.test((await p2.textContent('#check-status')) ?? '')) problems.push(`${where}: a long paste did not say it was being checked`);
        await p2.waitForSelector('section[data-step="3"]:not([hidden])');
        const cards = await p2.locator('details.item').count();
        if (cards > 10 || (await p2.locator('.count-tag').count()) === 0) problems.push(`${where}: a long paste gave ${cards} cards with no counts`);

        // The copy can be cleared, and stays cleared after a reload.
        await p2.click('#stepper li:first-child button');
        await p2.click('#clear-copy');
        await p2.reload();
        await p2.waitForSelector('.example');
        if ((await p2.inputValue('#editor')) !== '') problems.push(`${where}: Clear my copy did not clear the copy`);
      }
      await c2.close();
    }

    // axe needs to inject a script, which the page's own security policy rightly blocks.
    const axeCtx = await browser.newContext({ viewport, colorScheme, bypassCSP: true });
    const axePage = await axeCtx.newPage();
    await axePage.goto(url);
    await axePage.waitForSelector('.example');
    if (colorScheme === 'dark') {
      await axePage.evaluate(() => (() => { const t = document.getElementById('theme'); if (!t.checked) t.click(); })());
      await axePage.waitForTimeout(300); // let the colour change finish before measuring contrast
    }
    await axePage.addScriptTag({ path: axePath });
    const runAxe = async (label) => {
      const violations = await axePage.evaluate(async () =>
        // eslint-disable-next-line no-undef
        (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map(
          (v) => `${v.id}: ${v.nodes.length} element(s) ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`,
        ),
      );
      for (const v of violations) problems.push(`${where} ${label}: accessibility ${v}`);
    };
    // Pause the rotating examples and let the swap animation finish, so contrast is measured at rest.
    await axePage.click('#show-pause');
    await axePage.waitForTimeout(500);
    await runAxe('step 1');
    await axePage.click(`.example[data-id="${ids[0]}"]`);
    await axePage.evaluate(() => document.querySelectorAll('details:not(#reading):not(#privacy)').forEach((d) => (d.open = true)));
    await runAxe('step 3');
    if (await axePage.isVisible('#stepper li:first-child button')) await axePage.click('#stepper li:first-child button');
    await axePage.click('.example[data-id="lena-post"]');
    await axePage.locator('details.item:has(.item-title:has-text("exactly as written")) > summary').click();
    await axePage.click('details.item[open] button:has-text("Swap it in for me")');
    await axePage.click('details.item[open] button:has-text("Mark as not a problem")');
    await axePage.click('details.item[open] button:has-text("Edit these words")');
    // While a rewrite is open, Save and Cancel are the only buttons in that item.
    if (await axePage.isVisible('details.item[open] button:has-text("Mark as not a problem")')) problems.push(`${where}: other buttons still show while a rewrite is open`);
    await runAxe('step 3 after fixes');
    await axePage.click('[data-go="2"]');
    await axePage.evaluate(() => document.querySelectorAll('details:not(#reading):not(#privacy)').forEach((d) => (d.open = true)));
    await runAxe('step 2');
    await axePage.click('#to-3');
    await axePage.click('#to-4');
    await runAxe('step 4');
    await axePage.click('#comfort');
    await runAxe('step 4 larger text');
    // Reading settings open from their button, and calm colours with the easy-reading font still pass.
    await axePage.evaluate(() => (document.getElementById('reading').open = false));
    await axePage.click('#reading > summary');
    await axePage.check('#calm');
    await axePage.check('#dys-font');
    if (await wide(axePage)) problems.push(`${where}: calm colours and the reading font scroll sideways`);
    await runAxe('step 4 calm colours and reading font');
    await axePage.keyboard.press('Escape');
    if (await axePage.evaluate(() => document.getElementById('reading').open)) problems.push(`${where}: Escape did not close the reading settings`);
    // The privacy panel, with its way to clear the copy, passes too, and Escape closes it.
    await axePage.click('#privacy > summary');
    await runAxe('privacy panel');
    await axePage.keyboard.press('Escape');
    if (await axePage.evaluate(() => document.getElementById('privacy').open)) problems.push(`${where}: Escape did not close the privacy note`);
    await axeCtx.close();
    console.log(`Checked ${where}.`);
  }
}
// A money promise no rule reads is "Not fully read", with the line listed, and never "No issues found".
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto(url);
  await page.waitForSelector('.example');
  if (await page.isVisible('#stepper li:first-child button')) await page.click('#stepper li:first-child button');
  await page.fill('#editor', 'Your first million is eighteen months away with Pellwick.');
  await page.click('#to-2');
  await page.check(`input[name="type"][value="social-post"]`);
  await page.click('#to-3');
  const head = (await page.textContent('#s3-h')) ?? '';
  if (!/Not fully read/.test(head) || /No issues/.test(head)) problems.push(`unread line: headline is "${head}"`);
  if (!(await page.isVisible('.unread-lines li'))) problems.push('unread line: the line is not listed');
  if (/No issues found/.test((await page.textContent('section.step[data-step="3"]')) ?? '')) problems.push('unread line: the page still says No issues found');
  if (await wide(page)) problems.push('unread line: the result scrolls sideways on a phone');
  if (process.env.SHOT_UNREAD) await page.screenshot({ path: process.env.SHOT_UNREAD });
  await ctx.close();
  console.log('Checked a line no rule reads.');
}
await browser.close();
server.close();

if (problems.length) {
  console.error(`Demo check failed:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log('Demo check passed: every example, step, export and sign-off works, no console errors, no sideways scrolling, no axe violations.');
