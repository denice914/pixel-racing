const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
  const errs = []; p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await p.goto('file://' + path.resolve(__dirname, '../index.html'));
  await p.evaluate(() => window.G.setTrack('test'));
  await p.waitForTimeout(2500);
  const demo = await p.evaluate(() => ({ s: +G.car.s.toFixed(1), v: +(G.car.vx * 3.6).toFixed(0), paused: G.race.paused, started: G.race.started }));
  await p.click('#go');
  await p.waitForTimeout(3000);                       // auto throttle: should accelerate from the grid
  const a = await p.evaluate(() => ({ v: +(G.car.vx * 3.6).toFixed(0), s: +G.car.s.toFixed(0), menuHidden: document.getElementById('menu').hidden }));
  await p.mouse.move(844 * 0.8, 390 * 0.75); await p.mouse.down(); await p.waitForTimeout(1200);
  const br = await p.evaluate(() => ({ v: +(G.car.vx * 3.6).toFixed(0), brakeOn: document.getElementById('zB').classList.contains('on') }));
  await p.mouse.up();
  await p.mouse.move(844 * 0.1, 390 * 0.75); await p.mouse.down(); await p.waitForTimeout(900);
  const st = await p.evaluate(() => ({ steer: +G.inp.steer.toFixed(2), r: +G.car.r.toFixed(2), leftOn: document.getElementById('zL').classList.contains('on') }));
  await p.mouse.up();
  await p.click('#bReset'); await p.click('#bMenu');
  const diag = await p.evaluate(() => document.getElementById('diag').textContent.split('\n').slice(0, 5).join(' | '));
  await p.click('#o-ctrl-wheel'); await p.click('#go');
  await p.mouse.move(200, 300); await p.mouse.down(); await p.mouse.move(260, 300, { steps: 4 }); await p.waitForTimeout(500);
  const wh = await p.evaluate(() => ({ steer: +G.inp.steer.toFixed(2), knob: document.getElementById('knob').style.left }));
  await p.mouse.up();
  await p.screenshot({ path: path.resolve(__dirname, 'live.png') });
  console.log(JSON.stringify({ demo, a, br, st, wh, diag, errs }, null, 1));
  await b.close();
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
