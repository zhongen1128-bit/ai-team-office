
const { chromium } = require('playwright-core');
const fs = require('fs');
(async () => {
  const base = process.argv[2] || 'http://127.0.0.1:8788';
  const out = '/workspace/ai-office/screenshots-review/';
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const results = {};
  for (const [name, vp, mobile] of [['desktop', { width: 1280, height: 800 }, false], ['mobile', { width: 390, height: 844 }, true]]) {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile, userAgent: mobile ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' : undefined });
    const page = await ctx.newPage();
    const errs = [];
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text().slice(0, 200)); });
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('requestfailed', r => errs.push('reqfail: ' + r.url()));
    await page.goto(base + '/', { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForTimeout(4000);
    const btc = await page.textContent('#btcPrice');
    const items = await page.$$eval('.bot-item', els => els.length);
    const chips = await page.$$eval('.chip', els => els.map(e => e.textContent).slice(0, 12));
    await page.screenshot({ path: out + name + '.png' });
    // 演示模式
    await page.click('#btnDemo');
    await page.waitForTimeout(6000);
    const banner = await page.isVisible('#demoBanner');
    await page.screenshot({ path: out + name + '-demo.png' });
    // 夜晚
    await page.click('#btnDayNight'); await page.waitForTimeout(300);
    let lbl = await page.textContent('#btnDayNight');
    if (!lbl.includes('夜晚')) { await page.click('#btnDayNight'); await page.waitForTimeout(300); lbl = await page.textContent('#btnDayNight'); }
    await page.waitForTimeout(1500);
    await page.screenshot({ path: out + name + '-night.png' });
    await page.click('#btnDemo');
    // 聚焦
    if (mobile) await page.click('#btnPanel');
    await page.waitForTimeout(500);
    await page.click('.bot-item >> nth=0');
    await page.waitForTimeout(1800);
    await page.screenshot({ path: out + name + '-focus.png' });
    results[name] = { btc, items, chips, banner, night: lbl, errs };
    await ctx.close();
  }
  await browser.close();
  console.log(JSON.stringify(results, null, 1));
})().catch(e => { console.error(e); process.exit(1); });
