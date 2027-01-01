// End-to-end smoke test against a built app (npm run build && npx vite preview --port 4173).
// Build for this test without sign-in: VITE_SUPABASE_URL= VITE_SUPABASE_PUBLISHABLE_KEY= npm run build (.env.production would turn sign-in on).
// Usage: BASE_URL=http://localhost:4173 SHOTS=test-results node tests/e2e/smoke.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const B = process.env.BASE_URL || 'http://localhost:4173';
const SHOTS = process.env.SHOTS || 'test-results';
fs.mkdirSync(SHOTS, { recursive: true });
const log = (...a) => console.log(...a);
let failures = 0;
const check = (name, ok, extra = '') => {
  log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
  if (!ok) failures++;
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: Number(process.env.DSF || 1), hasTouch: true });
  const page = await ctx.newPage();
  // First visit shows the install offer once; check it, then continue.
  await page.goto(B + '/');
  await page.waitForSelector('.sheet:has-text("Put it on your phone?")', { timeout: 5000 });
  check('install offer on first visit', true);
  await page.click('.sheet button:has-text("Show me how")');
  await page.waitForSelector('text=Which phone do you have?');
  await page.click('.phone-choice button:has-text("iPhone")');
  for (let k = 0; k < 4; k++) {
    await page.waitForTimeout(450);
    await page.screenshot({ path: `${SHOTS}/install-ios-${k + 1}.png` });
    await page.click('.flow-bar button');
  }
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${SHOTS}/install-ios-5.png` });
  await page.click('.flow-bar button:has-text("Done")');
  await page.goto(B + '/install');
  await page.waitForSelector('text=Which phone do you have?');
  await page.screenshot({ path: `${SHOTS}/install-choose.png` });
  await page.click('.phone-choice button:has-text("Other phones")');
  for (let k = 0; k < 3; k++) {
    await page.waitForTimeout(450);
    await page.screenshot({ path: `${SHOTS}/install-android-${k + 1}.png` });
    await page.click('.flow-bar button');
  }
  await page.goto(B + '/');
  await page.waitForTimeout(1500);
  check('install offer only once', (await page.locator('.sheet').count()) === 0);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const shot = (n, full = false) => page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: full });
  const readout = () => page.locator('.rating-readout').innerText();
  const step = () => page.locator('.flow-q').innerText();

  await page.evaluate(() => sessionStorage.clear());
  await page.goto(B + '/');
  await page.waitForTimeout(450);
  check('splash visible', await page.locator('.splash').isVisible());
  await shot('01-splash');
  await page.waitForSelector('h1:has-text("Top Ranking")', { timeout: 5000 });
  check('empty state', await page.locator('text=Add your first title').isVisible());
  await shot('02-home-empty');

  // --- short path: Add → type → title → rating → Save
  await page.click('text=Add your first title');
  await page.waitForSelector('.flow-q');
  check('add starts with type', (await step()) === 'What did you watch?');
  await shot('03-add-type');
  await page.click('.type-card:has-text("K-Drama")');
  await page.waitForSelector('#title-input');
  await page.waitForTimeout(500);
  check('type tap moves to title', (await step()) === "What's the title?");
  await page.fill('#title-input', 'Des');
  await page.waitForTimeout(100);
  check('autocomplete shows results', (await page.locator('.ac-pick').count()) > 0, await page.locator('.ac-count').innerText().catch(() => ''));
  await shot('04-add-title');
  await page.locator('.ac-pick', { hasText: 'Descendants of the Sun' }).first().click();
  await page.waitForSelector('[data-testid=rating-slider]');
  await page.waitForTimeout(500);
  check('pick moves to rating', (await step()) === 'How many kimchis?');
  check('starts Not rated', (await readout()).includes('Not rated'));
  const slider = page.getByTestId('rating-slider');
  const box = await slider.boundingBox();
  await page.mouse.click(box.x + box.width * 0.745, box.y + box.height / 2);
  check('tap ~74.5% = 7.5', (await readout()).replace(/\s/g, '') === '7.5/10', await slider.getAttribute('aria-valuetext'));
  await page.mouse.click(box.x + 2, box.y + box.height / 2);
  check('tap left edge = 0', (await readout()).replace(/\s/g, '') === '0.0/10', await readout());
  await page.mouse.click(box.x + box.width - 2, box.y + box.height / 2);
  check('tap right edge = 10', (await readout()).replace(/\s/g, '') === '10/10');
  await slider.focus();
  await page.keyboard.press('ArrowLeft');
  check('ArrowLeft = 9.9', (await readout()).replace(/\s/g, '') === '9.9/10');
  await page.keyboard.press('Home');
  check('Home key = 0', (await readout()).replace(/\s/g, '') === '0.0/10');
  for (let i = 0; i < 9; i++) await page.keyboard.press('PageUp');
  await page.click('button:has-text("+ 0.1")');
  check('9 + 0.1 = 9.1', (await readout()).replace(/\s/g, '') === '9.1/10', await readout());
  await page.click('button:has-text("− 0.1")');
  check('9.1 - 0.1 = 9', (await readout()).replace(/\s/g, '') === '9.0/10', await readout());
  await shot('05-add-rating');
  // browser back goes to the previous screen, not out of the flow
  await page.goBack();
  await page.waitForTimeout(500);
  check('phone Back = previous step', (await step()) === "What's the title?");
  await page.goForward();
  await page.waitForTimeout(500);
  check('forward keeps draft', (await readout()).replace(/\s/g, '') === '9.0/10');
  check('no Clear rating button when adding', (await page.locator('button:has-text("Clear rating")').count()) === 0);
  await page.click('.flow-bar button:has-text("Next")');
  await page.waitForTimeout(500);
  check('rating Next goes to details', (await step()) === 'What genre is it?');
  await page.locator('.btn-save-now').dblclick();
  await page.waitForSelector('h1:has-text("Top Ranking")');
  await page.waitForTimeout(400);
  check('saved one row (double tap safe)', (await page.locator('.rank-row').count()) === 1);
  check('toast', (await page.locator('.toast').first().innerText().catch(() => '')).includes('Saved'));
  await page.goBack();
  await page.waitForTimeout(300);
  check('Back after save does not reopen the form', (await page.locator('.flow').count()) === 0, page.url());
  await page.goto(B + '/');
  await page.waitForSelector('h1:has-text("Top Ranking")');

  // --- long path with optional details
  await page.click('a:has-text("Add")');
  await page.click('.type-card:has-text("K-Drama")');
  await page.waitForSelector('#title-input');
  await page.fill('#title-input', 'Dali and Cocky');
  await page.waitForTimeout(100);
  await page.locator('.ac-pick', { hasText: 'Dali and Cocky Prince' }).first().click();
  await page.waitForSelector('[data-testid=rating-slider]');
  await page.getByTestId('rating-slider').focus();
  for (let i = 0; i < 8; i++) await page.keyboard.press('PageUp');
  for (let i = 0; i < 5; i++) await page.click('button:has-text("+ 0.1")');
  await page.click('.flow-bar button:has-text("Next")');
  await page.waitForTimeout(500);
  check('genre step', (await step()) === 'What genre is it?');
  await shot('06-add-genre');
  await page.click('button:has-text("Next")');
  await page.waitForTimeout(500);
  check('mood step', (await step()) === 'How did it feel?');
  await page.locator('.chip:has-text("Feel-good")').click();
  await page.click('button:has-text("Next")');
  await page.waitForTimeout(500);
  check('watched step', (await step()) === 'Where did you watch it?');
  await page.locator('.chip:has-text("Rakuten Viki")').click();
  await page.locator('.chip:has-text("Netflix")').click();
  await shot('06b-add-watched');
  await page.click('button:has-text("Next")');
  await page.waitForTimeout(500);
  check('review step', (await step()) === 'Write a review');
  check('no private checkbox', (await page.locator('input[type=checkbox]').count()) === 0);
  await page.fill('#review', 'Loved it');
  await shot('07-add-review');
  await page.click('.btn-save');
  await page.waitForSelector('h1:has-text("Top Ranking")');

  // --- titles only from the list; Korean title finds the same show
  await page.click('a:has-text("Add")');
  await page.click('.type-card:has-text("K-Movie")');
  await page.waitForSelector('#title-input');
  await page.fill('#title-input', 'Zzz Not A Real Title');
  await page.waitForTimeout(150);
  check('no manual add', (await page.locator('.ac-manual').count()) === 0);
  check('Next disabled until picked', await page.locator('.flow-bar button:has-text("Next")').isDisabled());
  await page.fill('#title-input', '기생충');
  await page.waitForTimeout(150);
  await page.locator('.ac-pick', { hasText: 'Parasite' }).first().click();
  await page.waitForTimeout(500);
  check('Korean title picks Parasite', (await step()) !== "What's the title?");
  if ((await step()) === "What's the title?") await page.click('.flow-bar button:has-text("Next")');
  await page.waitForTimeout(300);
  await page.click('.flow-bar button:has-text("Next")');
  await page.waitForTimeout(500);
  await page.click('.btn-save-now');
  await page.waitForSelector('h1:has-text("Top Ranking")');
  await page.click('.type-tabs button:has-text("All")');
  await page.waitForTimeout(300);
  const rows = await page.locator('.rank-row').evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
  log('ranking rows:\n ' + rows.join('\n '));
  check('3 rows ranked, unrated last', rows.length === 3 && rows[2].startsWith('—'));
  await shot('07-home-ranked');

  // --- detail and edit (summary screen)
  await page.locator('.row-link').first().click();
  await page.waitForSelector('.summary-list');
  check('row tap opens edit', await page.locator('.summary-list').isVisible());
  await shot('09-edit-summary');
  await page.click('.summary-row:has-text("My Kimchi Rating")');
  await page.waitForSelector('[data-testid=rating-slider]');
  await page.click('button:has-text("− 0.1")');
  await page.click('button:has-text("Done")');
  await page.waitForSelector('.summary-list');
  await page.click('.btn-save');
  await page.waitForSelector('h1:has-text("Top Ranking")');
  check('score after edit', (await page.locator('.rank-row').first().innerText()).includes('8.9'), await page.locator('.rank-row').first().innerText());
  await page.locator('.row-link').first().click();
  await page.click('a:has-text("See full details")');
  await page.waitForSelector('text=My entry');
  check('kimchi gauge on detail', (await page.locator('.kimchi-gauge .kimchi').count()) === 10);
  await shot('08-detail', true);
  await page.click('.backbar button[aria-label="Back"]');
  await page.waitForSelector('h1:has-text("Top Ranking")');

  // --- search my rankings: quick results across all types, tap opens edit
  await page.fill('#rank-search', 'parasi');
  await page.waitForTimeout(200);
  check('quick search finds a K-Movie entry', (await page.locator('.quick-row').count()) === 1);
  await shot('09b-search');
  await page.click('.quick-row');
  await page.waitForSelector('.summary-list');
  check('quick result opens edit', page.url().endsWith('/edit'));
  await page.goBack();
  await page.waitForSelector('h1:has-text("Top Ranking")');
  await page.fill('#rank-search', '');
  // --- filters keep the real rank
  await page.click('.filter-row button:has-text("Kimchi")');
  await page.waitForTimeout(500);
  {
    const bx = await page.locator('[data-testid="kimchi-range"]').boundingBox();
    const cx = (n) => bx.x + (bx.width * (n - 0.5)) / 10;
    await page.mouse.move(cx(8), bx.y + bx.height / 2);
    await page.mouse.down();
    await page.mouse.move(cx(10), bx.y + bx.height / 2, { steps: 4 });
    await page.mouse.up();
  }
  await page.waitForTimeout(900);
  await shot('10-filter-sheet');
  await page.click('.filter-drop-done');
  const filtered = await page.locator('.rank-row').evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
  check('min rating filter', filtered.length === 2, filtered.join(' | '));

  // --- duplicate prevention
  await page.goto(B + '/add');
  await page.click('.type-card:has-text("K-Drama")');
  await page.waitForSelector('#title-input');
  await page.fill('#title-input', '태양의 후예');
  await page.waitForTimeout(150);
  check('Korean title finds the same show (already in diary)', (await page.locator('.ac-existing').count()) > 0);
  await page.fill('#title-input', 'Des');
  await page.waitForTimeout(100);
  check('already-in-diary shown', (await page.locator('.ac-existing').count()) > 0);
  await page.locator('.ac-pick', { hasText: 'Descendants of the Sun' }).first().click();
  await page.waitForTimeout(400);
  check('duplicate notice, stays on title', (await page.locator('.notice', { hasText: 'already in your diary' }).count()) === 1 && (await step()) === "What's the title?");

  // --- a reload in the middle of adding (app update, phone closing the app) keeps the draft
  await page.goto(B + '/');
  await page.waitForTimeout(400);
  await page.click('a:has-text("Add")');
  await page.click('.type-card:has-text("K-Movie")');
  await page.waitForSelector('#title-input');
  await page.fill('#title-input', '부산행');
  await page.waitForTimeout(150);
  await page.locator('.ac-pick', { hasText: 'Train to Busan' }).first().click();
  await page.waitForTimeout(500);
  const before = await step();
  await page.reload();
  await page.waitForTimeout(1200);
  check('draft survives reload', (await step()) === before && (await page.content()).includes('Train to Busan'), `${before} -> ${await step()}`);
  await page.click('.flow-top button[aria-label^="Close"]').catch(() => page.click('.flow-top button'));
  await page.waitForTimeout(300);
  if (await page.locator('.sheet-foot button:has-text("Leave")').count()) await page.click('.sheet-foot button:has-text("Leave")');
  await page.waitForTimeout(500);
  await page.goto(B + '/add');
  await page.waitForTimeout(600);
  check('draft cleared after leaving', (await step()) === 'What did you watch?', await step());

  for (const p of ['/privacy', '/terms', '/about', '/settings', '/auth/callback', '/r/abcdefgh1234']) {
    await page.goto(B + p);
    await page.waitForTimeout(400);
    log(p, '->', await page.locator('h1, h2').first().textContent());
  }
  await page.goto(B + '/settings');
  await page.waitForTimeout(400);
  await shot('11-settings', true);
  // --- Settings: delete all my titles
  await page.click('.danger-zone button:has-text("My data")');
  check('reset sheet shows count', (await page.locator('.sheet h2').innerText()).startsWith('Delete all 3'), await page.locator('.sheet h2').innerText());
  await page.click('.sheet-foot button.btn-danger');
  await page.waitForTimeout(500);
  await page.goto(B + '/');
  await page.waitForSelector('h1:has-text("Top Ranking")');
  check('diary empty after reset', await page.locator('text=Add your first title').isVisible());
  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  log(failures ? `${failures} check(s) failed` : 'all checks passed');
  process.exit(failures ? 1 : 0);
})().catch((e) => {
  console.error('E2E ERROR', e);
  process.exit(1);
});
