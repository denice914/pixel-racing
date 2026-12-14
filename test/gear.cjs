const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'] });
  const errs = [];
  let p = await b.newPage({ viewport: { width: 844, height: 390 } });
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await p.goto('file://' + path.resolve(__dirname, '../index.html') + '?test');
  await p.evaluate(() => window.G.setTrack('test'));
  const sim = await p.evaluate(() => {
    const G = window.G, dt = 1 / 240, out = {};
    for (const mode of ['D', 'A6', 'M6']) {
      const c = G.newCar(); c.free = true; c.mode = mode; let t = 0, t100 = null; const shifts = []; let lastG = 1, maxRpm = 0;
      while (t < 45) {
        const inp = { steer: 0, gas: 1, brake: 0, shift: 0 };
        if (mode === 'M6' && c.rpm > 6100 && c.shiftT <= 0 && c.gear < 6) inp.shift = 1;
        G.step(c, dt, inp, true); t += dt; maxRpm = Math.max(maxRpm, c.rpm);
        if (c.gear !== lastG) { shifts.push((c.vx * 3.6).toFixed(0) + 'km/h→' + c.gear); lastG = c.gear; }
        if (t100 === null && c.vx >= 100 / 3.6) t100 = +t.toFixed(2);
      }
      // lift off and brake to a stop: gears must come back down
      let tb = 0; while (c.vx > 0.05 && tb < 30) { G.step(c, dt, { steer: 0, gas: 0, brake: 0.6, shift: 0 }, true); tb += dt; }
      out[mode] = { t0_100: t100, top: +(c.vx * 3.6).toFixed(0), maxRpm: Math.round(maxRpm), shifts: shifts.join(' '), gearAtStop: c.gear };
    }
    // M6: never shifting up -> must sit on the limiter, not blow past it; downshift refused at high rpm
    const c = G.newCar(); c.free = true; c.mode = 'M6'; let mx = 0; for (let k = 0; k < 240 * 15; k++) { G.step(c, dt, { steer: 0, gas: 1, brake: 0, shift: 0 }, true); mx = Math.max(mx, c.rpm); }
    out.limiter = { v: +(c.vx * 3.6).toFixed(1), maxRpm: Math.round(mx), gear: c.gear };
    c.gear = 3; c.vx = 100 / 3.6; G.step(c, dt, { steer: 0, gas: 1, brake: 0, shift: -1 }, true); const g1 = c.gear;
    c.shiftT = 0; G.step(c, dt, { steer: 0, gas: 1, brake: 0, shift: -1 }, true);
    out.downshiftGuard = { afterFirst: g1, afterSecond: c.gear };
    return out;
  });
  console.log(JSON.stringify(sim, null, 1));
  await p.close();
  // live audio: dominant frequency should sit on the firing order (rpm / 30 Hz)
  p = await b.newPage({ viewport: { width: 844, height: 390 } });
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await p.goto('file://' + path.resolve(__dirname, '../index.html'));
  await p.evaluate(() => window.G.setTrack('test'));
  await p.waitForTimeout(500); await p.click('#o-gear-M6'); await p.click('#go'); await p.waitForTimeout(2500);
  const audio = await p.evaluate(async () => {
    const G = window.G; if (!G.au) return { noAudio: true, state: G.AC && G.AC.state };
    const an = G.AC.createAnalyser(); an.fftSize = 16384; G.au.master.connect(an);
    await new Promise(r => setTimeout(r, 700));
    const f = new Float32Array(an.frequencyBinCount); an.getFloatFrequencyData(f);
    const td = new Float32Array(an.fftSize); an.getFloatTimeDomainData(td);
    let bi = 0; for (let i = 2; i < 2000; i++) if (f[i] > f[bi]) bi = i; let pk = 0; for (const x of td) pk = Math.max(pk, Math.abs(x));
    return { state: G.AC.state, rpm: Math.round(G.car.rpm), expectHz: +(G.car.rpm / 30).toFixed(1), peakHz: +(bi * G.AC.sampleRate / an.fftSize).toFixed(1), peakDb: +f[bi].toFixed(1), peakAmp: +pk.toFixed(3), gear: G.car.gear, kmh: Math.round(G.car.vx * 3.6) };
  });
  await p.mouse.click(844 * 0.94, 390 * 0.36); await p.waitForTimeout(200);
  const g2 = await p.evaluate(() => window.G.car.gear);
  await p.screenshot({ path: path.resolve(__dirname, 'g_m6.png') });
  console.log(JSON.stringify({ audio, gearAfterPaddleTap: g2, errs }));
  await b.close();
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
