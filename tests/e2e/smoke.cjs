const { chromium } = require('playwright');
const B = process.env.BASE_URL || 'http://localhost:4173';
const log = (...a) => console.log(...a);
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(B + '/');
  await page.waitForTimeout(200);
  log('splash visible:', await page.locator('.splash').isVisible());
  await page.screenshot({ path: (process.env.SHOTS || 'test-results') + '/01-splash.png' });
  await page.waitForSelector('h1:has-text("Top Ranking")', { timeout: 5000 });
  log('home after splash, no enter button needed');
  log('empty state:', await page.locator('text=Your K-content story starts here.').isVisible());
  await page.screenshot({ path: (process.env.SHOTS || 'test-results') + '/02-home-empty.png', fullPage: true });
  // internal navigation should not show splash again
  await page.click('text=Add your first title');
  await page.waitForSelector('text=Add to my diary');
  await page.goBack();
  await page.waitForTimeout(100);
  log('splash on back nav:', await page.locator('.splash').count());
  await page.click('a:has-text("+ Add")');
  await page.waitForSelector('#title-input');
  const t = page.locator('#title-input');
  const countFor = async (q) => {
    await t.fill(q);
    await page.waitForTimeout(50);
    const opts = await page.locator('.ac-panel [role=group]').first().locator('.ac-pick .t').allTextContents();
    const count = await page.locator('.ac-count').textContent();
    return { count, first: opts.slice(0, 8) };
  };
  log('D:', JSON.stringify(await countFor('D')));
  log('De:', JSON.stringify(await countFor('De')));
  log('Des:', JSON.stringify(await countFor('Des')));
  await page.screenshot({ path: (process.env.SHOTS || 'test-results') + '/03-autocomplete-des.png' });
  await page.locator('.ac-pick', { hasText: 'Descendants of the Sun' }).first().click();
  log('picked:', await page.locator('.picked').textContent());
  // rating: slider tap at ~75% -> 7.5
  const slider = page.getByTestId('rating-slider');
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  await page.mouse.click(box.x + box.width * 0.745, box.y + box.height / 2);
  log('after tap ~74.5%:', await page.locator('.rating-readout').textContent(), await slider.getAttribute('aria-valuetext'));
  await page.mouse.click(box.x + 2, box.y + box.height / 2);
  log('after tap at left edge:', await page.locator('.rating-readout').textContent());
  await page.mouse.click(box.x + box.width - 2, box.y + box.height / 2);
  log('after tap at right edge:', await page.locator('.rating-readout').textContent());
  // drag
  await page.mouse.move(box.x + box.width * 0.1, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2, { steps: 5 });
  await page.mouse.move(box.x + box.width * 0.86, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  log('after drag to 86%:', await page.locator('.rating-readout').textContent());
  await slider.focus();
  await page.keyboard.press('ArrowLeft');
  log('ArrowLeft:', await page.locator('.rating-readout').textContent());
  await page.keyboard.press('End');
  log('End:', await page.locator('.rating-readout').textContent());
  await page.keyboard.press('Home');
  log('Home:', await page.locator('.rating-readout').textContent(), '| fills:', await page.locator('.rating-cell').count());
  await page.click('button:has-text("+ 0.5")');
  log('+0.5:', await page.locator('.rating-readout').textContent());
  await page.click('text=Clear rating');
  log('cleared:', await page.locator('.rating-readout').textContent());
  await page.click('button:has-text("+ 0.5")');
  for (let i = 0; i < 14; i++) await page.click('button:has-text("+ 0.5")');
  log('7.5 via buttons:', await page.locator('.rating-readout').textContent());
  await page.screenshot({ path: (process.env.SHOTS || 'test-results') + '/04-rating-75.png' });
  await page.click('.tag-picker >> nth=0 >> button:has-text("Romance")').catch(() => log('no romance quick chip'));
  await page.locator('fieldset:has(legend:has-text("Mood")) button:has-text("Feel-good")').click();
  await page.locator('fieldset:has(legend:has-text("Where did I watch")) button:has-text("Rakuten Viki")').click();
  await page.fill('#note', 'Private thoughts');
  await page.screenshot({ path: (process.env.SHOTS || 'test-results') + '/05-form-full.png', fullPage: true });
  // double-click Save
  await page.locator('.btn-save').dblclick();
  await page.waitForSelector('h1:has-text("Top Ranking")');
  await page.waitForTimeout(300);
  log('rows after save:', await page.locator('.rank-table [role=row].rank-row').count(), '| toast:', await page.locator('.toast').first().textContent().catch(() => '-'));
  // add a second (manual) and a third unrated
  for (const [title, plus] of [['Zzz Manual Home Video', 15], ['Aaa Unrated Show', 0], ['Dali and Cocky Prince', 20]]) {
    await page.click('a:has-text("+ Add")');
    await page.fill('#title-input', title);
    await page.waitForTimeout(50);
    if (title.startsWith('Dali')) await page.locator('.ac-pick', { hasText: 'Dali and Cocky Prince' }).first().click();
    else await page.click('.ac-manual');
    for (let i = 0; i < plus; i++) await page.click('button:has-text("+ 0.5")');
    await page.click('.btn-save');
    await page.waitForSelector('h1:has-text("Top Ranking")');
  }
  await page.waitForTimeout(300);
  const rows = await page.locator('.rank-row').evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
  log('ranking rows:\n ' + rows.join('\n '));
  await page.screenshot({ path: (process.env.SHOTS || 'test-results') + '/06-home-ranked.png', fullPage: true });
  await page.reload();
  await page.waitForSelector('.rank-row');
  log('rows after reload:', await page.locator('.rank-row').count());
  // filters: min rating 7.5+
  await page.click('button:has-text("Kimchi")');
  await page.click('.sheet button:has-text("7.5+")');
  await page.click('.sheet-foot button');
  const filtered = await page.locator('.rank-row').evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
  log('7.5+ rows (keep original rank):\n ' + filtered.join('\n '));
  await page.screenshot({ path: (process.env.SHOTS || 'test-results') + '/07-filtered.png', fullPage: true });
  // open detail -> edit -> back keeps filter
  await page.locator('.row-link').first().click();
  await page.waitForSelector('text=My entry');
  await page.screenshot({ path: (process.env.SHOTS || 'test-results') + '/08-detail.png', fullPage: true });
  await page.click('text=Edit');
  await page.waitForSelector('text=Edit entry');
  await page.click('button:has-text("− 0.5")');
  await page.click('.btn-save');
  await page.waitForSelector('text=My entry');
  log('detail score after edit:', await page.locator('.big-score').textContent());
  await page.click('text=‹ Back');
  await page.waitForSelector('h1:has-text("Top Ranking")');
  log('filter kept after back:', await page.locator('.active-chips').innerText().catch(() => 'none'));
  // delete + undo
  await page.click('text=Clear all').catch(() => {});
  const before = await page.locator('.rank-row').count();
  await page.locator('.row-link', { hasText: 'Zzz Manual' }).click();
  await page.click('button:has-text("Delete")');
  await page.click('.sheet-foot button:has-text("Delete")');
  await page.waitForSelector('h1:has-text("Top Ranking")');
  log('after delete:', await page.locator('.rank-row').count(), 'of', before);
  await page.click('.toast button:has-text("Undo")');
  await page.waitForTimeout(300);
  log('after undo:', await page.locator('.rank-row').count());
  // duplicate prevention
  await page.click('a:has-text("+ Add")');
  await page.fill('#title-input', 'Des');
  log('already-in-diary shown:', await page.locator('.ac-existing').count());
  await page.locator('.ac-pick', { hasText: 'Descendants of the Sun' }).first().click();
  log('dup notice:', await page.locator('.notice', { hasText: 'already in your diary' }).count(), '| save disabled:', await page.locator('.btn-save').isDisabled());
  // public link without supabase
  await page.goto(B + '/r/abcdefgh1234');
  await page.waitForTimeout(500);
  log('public link (no backend):', await page.locator('h1').textContent());
  for (const p of ['/privacy', '/terms', '/about', '/settings', '/auth/callback']) {
    await page.goto(B + p);
    await page.waitForTimeout(400);
    log(p, '->', await page.locator('h1, h2').first().textContent());
  }
  await page.goto(B + '/about');
  await page.waitForTimeout(800);
  await page.screenshot({ path: (process.env.SHOTS || 'test-results') + '/09-about.png', fullPage: true });
  log('errors:', errors);
  await browser.close();
})().catch((e) => { console.error('E2E ERROR', e); process.exit(1); });
