// 麗寶賽道：幾何檢查、兩台車的自動駕駛圈速與大直線尾速、穩定性、截圖
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
  const errs = []; p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await p.goto('file://' + path.resolve(__dirname, '../index.html') + '?test');
  const r = await p.evaluate(() => {
    const G = window.G, T = G.T, dt = 1 / 240, out = {};
    let minR = 1e9, maxSlope = 0, yMax = 0; for (let i = 0; i < T.N; i++) { minR = Math.min(minR, 1 / Math.max(Math.abs(T.kap[i]), 1e-9)); maxSlope = Math.max(maxSlope, Math.abs(T.slope[i])); yMax = Math.max(yMax, T.py[i]); }
    let minGap = 1e9; for (let i = 0; i < T.N; i += 2) for (let j = i + 2; j < T.N; j += 2) { let ds = Math.abs(T.cum[j] - T.cum[i]); ds = Math.min(ds, T.L - ds); if (ds < 70) continue; minGap = Math.min(minGap, Math.hypot(T.px[i] - T.px[j], T.pz[i] - T.pz[j])); }
    // count corners: runs where |curvature| > 1/120, separated by straighter track or a change of direction
    let corners = 0, inC = 0; for (let i = 0; i < T.N; i++) { const k = T.kap[i], c = Math.abs(k) > 1 / 120 ? Math.sign(k) : 0; if (c && c !== inC) corners++; inC = c; }
    out.track = { name: T.name, length: +T.L.toFixed(1), samples: T.N, minRadius: +minR.toFixed(1), minGap: +minGap.toFixed(1), elevRange: +yMax.toFixed(1), maxSlopePct: +(maxSlope * 100).toFixed(1), cornersDetected: corners, tris: Math.round(G.tris), glOK: G.glOK };
    for (const id of ['is300h', 'c63s']) {
      G.setCar(id); const car = G.car, race = G.race; car.mode = car.P.ecvt ? 'D' : 'A6'; race.started = true;
      let sim = 0, maxLat = 0, hits = 0, rec = 0, vStraightEnd = 0, top = 0; const laps = []; let lapT = 0, timing = false, half = false;
      while (sim < 700 && laps.length < 2) {
        if (car.stuck > 2) { G.recover(car); rec++; }
        const bi = G.botInput(car), ps = car.s; G.step(car, dt, { steer: bi.steer, gas: bi.gas, brake: bi.brake }, true); sim += dt; if (timing) lapT += dt;
        if (car.s > T.L * 0.45 && car.s < T.L * 0.55) half = true;
        if (ps > T.L * 0.8 && car.s < T.L * 0.2 && car.vx > 0) { if (timing && half) laps.push(+lapT.toFixed(2)); timing = true; lapT = 0; half = false; }
        if (timing && laps.length >= 1) { maxLat = Math.max(maxLat, Math.abs(car.lat)); if (car.hit) hits++; top = Math.max(top, car.vx * 3.6); if (car.s < 440) vStraightEnd = Math.max(vStraightEnd, car.vx * 3.6); }
      }
      const real = T.real[id];
      out[id] = { laps, real, flyingLapVsRealPct: laps[1] ? +((laps[1] / real - 1) * 100).toFixed(1) : null, mainStraightTopKmh: +vStraightEnd.toFixed(1), maxLat: +maxLat.toFixed(2), wallHits: hits, recovered: rec, simSeconds: Math.round(sim) };
    }
    // random-input stability on this track
    let seed = 4242; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296; const fz = { nan: false, maxLat: 0, resets: 0 };
    for (const id of ['is300h', 'c63s']) for (const assist of [true, false]) { G.setCar(id); const car = G.car; car.mode = 'A6'; let inp = { steer: 0, gas: 1, brake: 0 };
      for (let k = 0; k < 240 * 240; k++) { if (k % 300 === 0) inp = { steer: (rnd() * 2 - 1) * (rnd() < 0.5 ? 0.25 : 1), gas: rnd() < 0.8 ? 1 : 0, brake: rnd() < 0.15 ? 1 : 0 }; if (car.stuck > 2) { G.recover(car); fz.resets++; }
        G.step(car, dt, inp, assist); if (!isFinite(car.x + car.z + car.vx + car.vy + car.r + car.y)) { fz.nan = true; break; } fz.maxLat = Math.max(fz.maxLat, Math.abs(car.lat)); } }
    fz.maxLat = +fz.maxLat.toFixed(2); out.fuzz = fz;
    return out;
  });
  console.log(JSON.stringify(r, null, 1));
  await p.evaluate(() => { const G = window.G; G.setCar('is300h'); G.closeMenu(); G.race.paused = true; });
  const shot = async (name, s, lat, h, pitch) => { await p.evaluate(([s, lat, h, pitch]) => { const G = window.G; G.placeCar(G.car, s, lat); G.DBG.h = h || 0; G.DBG.pitch = pitch || 0; G.car.vx = 35; G.car.rpm = 4000; G.hudFast(); G.hudSlow(); G.render(); }, [s, lat, h, pitch]); await p.screenshot({ path: path.resolve(__dirname, name + '.png') }); };
  await shot('L1_grid', r.track.length - 30, 0);
  await shot('L2_t1', 330, 0);
  await shot('L3_mid', 1500, 0);
  await shot('L4_high', 2300, 0, 60, -0.75);
  console.log('ERRORS', JSON.stringify(errs));
  await b.close();
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
