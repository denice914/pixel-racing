const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true });
  const errs = [];
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await p.goto('file://' + path.resolve(__dirname, '../index.html') + '?test');
  await p.evaluate(() => window.G.setTrack('test'));
  const r = await p.evaluate(() => {
    const G = window.G, T = G.T, out = {};
    let minR = 1e9; for (let i = 0; i < T.N; i++) minR = Math.min(minR, 1 / Math.max(Math.abs(T.kap[i]), 1e-9));
    // closest approach between non-adjacent sections
    let minGap = 1e9;
    for (let i = 0; i < T.N; i += 2) for (let j = i + 2; j < T.N; j += 2) {
      const ds = Math.min(Math.abs(T.cum[j] - T.cum[i]), T.L - Math.abs(T.cum[j] - T.cum[i]));
      if (ds < 90) continue; const d = Math.hypot(T.px[i] - T.px[j], T.pz[i] - T.pz[j]); if (d < minGap) minGap = d;
    }
    out.track = { length: +T.L.toFixed(1), samples: T.N, minRadius: +minR.toFixed(1), minGap: +minGap.toFixed(1), tris: Math.round(G.tris), glOK: G.glOK };
    const dt = 1 / 240;
    // straight-line tests on a free plane
    let c = G.newCar(); c.free = true; let t = 0, t100 = null, dist = 0;
    while (t < 60) { G.step(c, dt, { steer: 0, gas: 1, brake: 0 }, true); t += dt; if (t100 === null && c.vx >= 100 / 3.6) t100 = t; }
    out.accel = { t0_100: +t100.toFixed(2), vAt60s: +(c.vx * 3.6).toFixed(1), soc: +c.soc.toFixed(2) };
    c = G.newCar(); c.free = true; c.vx = 100 / 3.6; t = 0; dist = 0;
    while (c.vx > 0.01 && t < 10) { const v0 = c.vx; G.step(c, dt, { steer: 0, gas: 0, brake: 1 }, true); dist += (v0 + c.vx) / 2 * dt; t += dt; }
    out.brake100 = { dist: +dist.toFixed(1), time: +t.toFixed(2) };
    // steady cornering at 20 m/s, full lock
    for (const assist of [true, false]) {
      c = G.newCar(); c.free = true; c.vx = 20; let ay = 0, n = 0, maxR = 0;
      for (let k = 0; k < 240 * 12; k++) { const g = c.vx < 20 ? 0.6 : 0; G.step(c, dt, { steer: Math.min(1, k / 240), gas: g, brake: 0 }, assist); if (k > 240 * 8) { ay += c.ayf; n++; } maxR = Math.max(maxR, Math.abs(c.r)); }
      out['skid_' + (assist ? 'assist' : 'raw')] = { latG: +(ay / n / 9.81).toFixed(2), v: +c.vx.toFixed(1), vy: +c.vy.toFixed(2), maxYawRate: +maxR.toFixed(2) };
    }
    // bot laps on the track
    const car = G.car, race = G.race; G.gridStart(); race.started = true;
    let maxLat = 0, hits = 0, top = 0, sim = 0; const lapTimes = [];
    let lastLaps = 0;
    while (sim < 400 && race.laps < 2) {
      if (car.stuck > 2) { G.recover(car); out.botRecovered = (out.botRecovered || 0) + 1; }
      const bi = G.botInput(car); G.inp.steer = bi.steer; G.inp.gas = bi.gas; G.inp.brake = bi.brake;
      const ps = car.s; G.step(car, dt, G.inp, true); sim += dt;
      if (race.timing) race.lapT += dt;
      if (car.s > T.L * 0.45 && car.s < T.L * 0.55) race.half = true;
      if (ps > T.L * 0.8 && car.s < T.L * 0.2 && car.vx > 0) { if (race.timing && race.half) { lapTimes.push(+race.lapT.toFixed(2)); race.laps++; } race.timing = true; race.lapT = 0; race.half = false; }
      maxLat = Math.max(maxLat, Math.abs(car.lat)); if (car.hit) hits++; top = Math.max(top, car.vx * 3.6);
      if (!isFinite(car.x + car.vx + car.r)) { out.botNaN = true; break; }
    }
    out.bot = { lapTimes, maxLat: +maxLat.toFixed(2), wallHits: hits, topKmh: +top.toFixed(1), simSeconds: +sim.toFixed(0) };
    // fuzz: random inputs, both assist modes; must stay finite and inside the walls
    let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    const fz = { nan: false, maxLat: 0, maxV: 0, minV: 0, hits: 0 };
    for (const assist of [true, false]) {
      G.gridStart(); let inp = { steer: 0, gas: 1, brake: 0 };
      for (let k = 0; k < 240 * 300; k++) {
        if (k % 360 === 0) inp = { steer: (rnd() * 2 - 1) * (rnd() < 0.5 ? 0.25 : 1), gas: rnd() < 0.8 ? 1 : 0, brake: rnd() < 0.15 ? 1 : 0 };
        if (car.stuck > 2) G.recover(car);
        G.step(car, dt, inp, assist);
        if (!isFinite(car.x + car.z + car.vx + car.vy + car.r + car.psi)) { fz.nan = true; break; }
        fz.maxLat = Math.max(fz.maxLat, Math.abs(car.lat)); fz.maxV = Math.max(fz.maxV, car.vx * 3.6); fz.minV = Math.min(fz.minV, car.vx * 3.6); if (car.hit) fz.hits++;
      }
    }
    for (const k in fz) if (typeof fz[k] === 'number') fz[k] = +fz[k].toFixed(2);
    out.fuzz = fz;
    // high-speed fuzz on a free plane: violent steering and pedals at up to 200 km/h
    const hs = { nan: false, maxVy: 0, maxR: 0, spins: 0 };
    for (const assist of [true, false]) {
      const c2 = G.newCar(); c2.free = true; c2.vx = 50; let inp = { steer: 0, gas: 1, brake: 0 }, spun = false;
      for (let k = 0; k < 240 * 300; k++) {
        if (k % 240 === 0) { inp = { steer: rnd() * 2 - 1, gas: rnd() < 0.7 ? 1 : 0, brake: rnd() < 0.3 ? 1 : 0 }; if (c2.vx < 15) { c2.vx = 30 + rnd() * 25; c2.vy = 0; c2.r = 0; spun = false; } }
        G.step(c2, dt, inp, assist);
        if (!isFinite(c2.x + c2.vx + c2.vy + c2.r)) { hs.nan = true; break; }
        hs.maxVy = Math.max(hs.maxVy, Math.abs(c2.vy)); hs.maxR = Math.max(hs.maxR, Math.abs(c2.r));
        if (assist && !spun && Math.abs(c2.vy) > Math.abs(c2.vx) && c2.vx > 5) { spun = true; hs.spins++; }
      }
    }
    for (const k in hs) if (typeof hs[k] === 'number') hs[k] = +hs[k].toFixed(2);
    out.highSpeedFuzz = hs;
    return out;
  });
  console.log(JSON.stringify(r, null, 1));
  // screenshots
  const shot = async (name, s, lat, setup) => {
    await p.evaluate(([s, lat, setup]) => { const G = window.G; G.placeCar(G.car, s, lat); G.car.vx = 30; G.car.rpm = 4200; if (setup) eval(setup); G.render(); }, [s, lat, setup || '']);
    await p.screenshot({ path: path.resolve(__dirname, name + '.png') });
  };
  await shot('s0_menu', r.track.length - 30, 0);
  await p.evaluate(() => { window.G.closeMenu(); window.G.race.paused = true; });
  await shot('s1_grid', r.track.length - 30, 0);
  await shot('s2_brake', 420, 0);
  await shot('s3_corner', 640, 2, 'G.inp.steer=0.6;G.car.ayf=8');
  await shot('s4_esses', 1050, -1);
  await p.evaluate(() => { const G = window.G; G.S.ctrl = 'wheel'; G.S.auto = false; document.getElementById('o-ctrl-wheel').click(); document.getElementById('o-auto-false').click(); });
  await shot('s5_wheel', 1500, 0, 'G.car.lat=0');
  await p.setViewportSize({ width: 390, height: 844 });
  await p.evaluate(() => window.G.openMenu());
  await shot('s6_portrait_menu', 200, 0);
  await p.evaluate(() => { window.G.closeMenu(); window.G.race.paused = true; });
  await shot('s7_portrait_drive', 300, 0);
  console.log('ERRORS', JSON.stringify(errs));
  await b.close();
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
