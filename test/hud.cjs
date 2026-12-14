const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'] });
  const errs = [];
  let p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  // 1) sector / delta logic through the real tick(), driven by the bot, in test mode
  await p.goto('file://' + path.resolve(__dirname, '../index.html') + '?test');
  await p.evaluate(() => window.G.setTrack('test'));
  const logic = await p.evaluate(() => {
    const G = window.G, race = G.race, car = G.car; G.setCar('c63s'); race.started = true; const ev = []; let lastCls = '', sim = 0, lastLaps = 0, deltaSeen = [];
    const drive = () => { const bi = G.botInput(car); G.inp.steer = bi.steer; G.inp.gas = bi.gas; G.inp.brake = bi.brake; };
    while (sim < 260 && race.laps < 3) { G.tick(1 / 60, drive); sim += 1 / 60;
      const c = race.secCls.join('|'); if (c !== lastCls) { ev.push(sim.toFixed(1) + ':' + c); lastCls = c; }
      if (race.laps !== lastLaps) { lastLaps = race.laps; ev.push('LAP' + race.laps + '=' + race.last.toFixed(2)); }
      if (race.laps >= 1 && Math.round(sim * 60) % 600 === 0) { G.hudFast(); deltaSeen.push(document.getElementById('hDelta').textContent); } }
    G.hudFast(); G.hudSlow();
    return { ev: ev.join(' '), bestSec: race.bestSec.map(v => +v.toFixed(2)), sumBest: +race.bestSec.reduce((a, b) => a + b, 0).toFixed(2), best: +race.best.toFixed(2), deltaSeen,
      hud: ['hCar', 'hLap', 'tBest', 'tLast', 'tCur', 'hGear', 'hSpd', 'hRpm', 'hMode', 'hAux'].map(id => id + '=' + document.getElementById(id).textContent).join(' ; ') };
  });
  console.log(JSON.stringify(logic));
  await p.evaluate(() => { const G = window.G; G.closeMenu(); G.race.paused = true; G.placeCar(G.car, 430, 0); G.car.vx = 55; G.car.gear = 4; G.car.rpm = 6100; G.car.boost = 0.9; G.race.timing = true; G.race.lapT = 12.345; G.race.sec = 0; G.hudFast(); G.hudSlow(); G.render(); });
  await p.screenshot({ path: path.resolve(__dirname, 'h1.png') });
  await p.close();
  // 2) live audio with the pulse-loop V8: idle burble then full throttle
  p = await b.newPage({ viewport: { width: 844, height: 390 } });
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await p.goto('file://' + path.resolve(__dirname, '../index.html'));
  await p.evaluate(() => window.G.setTrack('test'));
  await p.waitForTimeout(400); await p.click('#o-carId-c63s'); await p.keyboard.down('Space'); await p.click('#go'); await p.waitForTimeout(1500);
  const meas = async (label) => p.evaluate(async (label) => {
    const G = window.G; if (!G.au) return { label, noAudio: true };
    const an = G.AC.createAnalyser(); an.fftSize = 32768; G.au.master.connect(an); await new Promise(r => setTimeout(r, 900));
    const td = new Float32Array(an.fftSize); an.getFloatTimeDomainData(td); let pk = 0, sq = 0; for (const x of td) { pk = Math.max(pk, Math.abs(x)); sq += x * x; }
    const win = Math.round(G.AC.sampleRate * 0.006), env = []; for (let i = 0; i + win <= td.length; i += win) { let s2 = 0; for (let j = 0; j < win; j++) s2 += td[i + j] * td[i + j]; env.push(Math.sqrt(s2 / win)); }
    const m = env.reduce((a, c) => a + c, 0) / env.length, sd = Math.sqrt(env.reduce((a, c) => a + (c - m) * (c - m), 0) / env.length);
    return { label, rpm: Math.round(G.car.rpm), kmh: Math.round(G.car.vx * 3.6), peak: +pk.toFixed(3), rms: +Math.sqrt(sq / td.length).toFixed(3), lumpiness: +(sd / m).toFixed(2), finite: isFinite(pk) };
  }, label);
  const idle = await meas('idle'); await p.keyboard.up('Space'); await p.waitForTimeout(2500); const full = await meas('full throttle');
  await p.keyboard.down('Space'); await p.waitForTimeout(700); const over = await meas('overrun (braking)'); await p.keyboard.up('Space');
  console.log(JSON.stringify({ idle, full, over, errs }));
  await b.close();
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
