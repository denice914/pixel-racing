const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'] });
  const errs = [];
  let p = await b.newPage({ viewport: { width: 844, height: 390 } });
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await p.goto('file://' + path.resolve(__dirname, '../index.html') + '?test');
  await p.evaluate(() => window.G.setTrack('test'));
  const r = await p.evaluate(() => {
    const G = window.G, T = G.T, dt = 1 / 240, out = {}, P = G.CARS.c63s;
    for (const assist of [true, false]) {
      const c = G.newCar(P); c.free = true; c.mode = 'A6'; let t = 0, t100 = null, t200 = null; const sh = []; let lg = 1;
      while (t < 70) { G.step(c, dt, { steer: 0, gas: 1, brake: 0 }, assist); t += dt; if (c.gear !== lg) { sh.push(Math.round(c.vx * 3.6) + '→' + c.gear); lg = c.gear; }
        if (t100 === null && c.vx >= 100 / 3.6) t100 = +t.toFixed(2); if (t200 === null && c.vx >= 200 / 3.6) t200 = +t.toFixed(2); }
      out['accel_' + (assist ? 'assist' : 'raw')] = { t0_100: t100, t0_200: t200, top: +(c.vx * 3.6).toFixed(1), shifts: sh.join(' ') };
    }
    let c = G.newCar(P); c.free = true; c.mode = 'A6'; c.vx = 100 / 3.6; c.gear = 3; let t = 0, dist = 0;
    while (c.vx > 0.01 && t < 10) { const v0 = c.vx; G.step(c, dt, { steer: 0, gas: 0, brake: 1 }, true); dist += (v0 + c.vx) / 2 * dt; t += dt; }
    out.brake100 = +dist.toFixed(1);
    c = G.newCar(P); c.free = true; c.mode = 'A6'; c.vx = 20; c.gear = 2; let ay = 0, n = 0;
    for (let k = 0; k < 240 * 12; k++) { G.step(c, dt, { steer: Math.min(1, k / 240), gas: c.vx < 20 ? 0.3 : 0, brake: 0 }, true); if (k > 240 * 8) { ay += c.ayf; n++; } }
    out.skidG = +(ay / n / 9.81).toFixed(2);
    // bot laps
    G.setCar('c63s'); const car = G.car, race = G.race; car.mode = 'A6'; race.laps = 0; race.timing = false;
    let maxLat = 0, hits = 0, top = 0, sim = 0, rec = 0; const laps = [];
    while (sim < 300 && laps.length < 2) {
      if (car.stuck > 2) { G.recover(car); rec++; }
      const bi = G.botInput(car), ps = car.s; G.step(car, dt, { steer: bi.steer, gas: bi.gas, brake: bi.brake }, true); sim += dt;
      if (race.timing) race.lapT += dt; if (car.s > T.L * 0.45 && car.s < T.L * 0.55) race.half = true;
      if (ps > T.L * 0.8 && car.s < T.L * 0.2 && car.vx > 0) { if (race.timing && race.half) laps.push(+race.lapT.toFixed(2)); race.timing = true; race.lapT = 0; race.half = false; }
      maxLat = Math.max(maxLat, Math.abs(car.lat)); if (car.hit) { hits++; if (hits < 4) (out.hitAt = out.hitAt || []).push([Math.round(car.s), Math.round(car.vx * 3.6), +sim.toFixed(1)]); } top = Math.max(top, car.vx * 3.6);
      if (Math.abs(car.lat) > 7 && !out.offAt) out.offAt = [Math.round(car.s), Math.round(car.vx * 3.6), +sim.toFixed(1), car.gear];
    }
    out.bot = { laps, maxLat: +maxLat.toFixed(2), wallHits: hits, top: +top.toFixed(0), recovered: rec };
    // fuzz
    let seed = 777; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    const fz = { nan: false, maxLat: 0, maxV: 0, spinsWithAssist: 0, maxR: 0 };
    for (const assist of [true, false]) for (const mode of ['A6', 'M6']) {
      G.gridStart(); car.mode = mode; let inp = { steer: 0, gas: 1, brake: 0, shift: 0 };
      for (let k = 0; k < 240 * 200; k++) {
        if (k % 300 === 0) inp = { steer: (rnd() * 2 - 1) * (rnd() < 0.5 ? 0.25 : 1), gas: rnd() < 0.8 ? 1 : 0, brake: rnd() < 0.15 ? 1 : 0, shift: 0 };
        if (k % 120 === 0) inp.shift = rnd() < 0.5 ? 1 : (rnd() < 0.5 ? -1 : 0);
        if (car.stuck > 2) G.recover(car);
        G.step(car, dt, inp, assist);
        if (!isFinite(car.x + car.z + car.vx + car.vy + car.r + car.rpm)) { fz.nan = true; break; }
        fz.maxLat = Math.max(fz.maxLat, Math.abs(car.lat)); fz.maxV = Math.max(fz.maxV, car.vx * 3.6);
      }
    }
    const c2 = G.newCar(P); c2.free = true; c2.mode = 'A6'; c2.vx = 50; let inp = { steer: 0, gas: 1, brake: 0 }, spun = false;
    for (let k = 0; k < 240 * 300; k++) {
      if (k % 240 === 0) { inp = { steer: rnd() * 2 - 1, gas: rnd() < 0.7 ? 1 : 0, brake: rnd() < 0.3 ? 1 : 0 }; if (c2.vx < 15) { c2.vx = 30 + rnd() * 30; c2.vy = 0; c2.r = 0; spun = false; } }
      G.step(c2, dt, inp, true); if (!isFinite(c2.vx + c2.vy + c2.r)) { fz.nan = true; break; }
      fz.maxR = Math.max(fz.maxR, Math.abs(c2.r)); if (!spun && Math.abs(c2.vy) > Math.abs(c2.vx) && c2.vx > 5) { spun = true; fz.spinsWithAssist++; }
    }
    for (const k in fz) if (typeof fz[k] === 'number') fz[k] = +fz[k].toFixed(2);
    out.fuzz = fz;
    return out;
  });
  console.log(JSON.stringify(r));
  await p.close();
  p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await p.goto('file://' + path.resolve(__dirname, '../index.html'));
  await p.evaluate(() => window.G.setTrack('test'));
  await p.waitForTimeout(400); await p.click('#o-carId-c63s'); await p.screenshot({ path: path.resolve(__dirname, 'c63_menu.png') });
  await p.click('#go'); await p.waitForTimeout(3500);
  const live = await p.evaluate(async () => {
    const G = window.G; const o = { kmh: Math.round(G.car.vx * 3.6), gear: G.car.gear, rpm: Math.round(G.car.rpm), car: G.car.P.name, mode: G.car.mode };
    if (G.au) { const an = G.AC.createAnalyser(); an.fftSize = 8192; G.au.master.connect(an); await new Promise(r => setTimeout(r, 500));
      const td = new Float32Array(an.fftSize); an.getFloatTimeDomainData(td); let pk = 0; for (const x of td) pk = Math.max(pk, Math.abs(x)); o.peakAmp = +pk.toFixed(3); o.audio = G.AC.state; }
    return o;
  });
  await p.screenshot({ path: path.resolve(__dirname, 'c63_drive.png') });
  console.log(JSON.stringify({ live, errs }));
  await b.close();
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
