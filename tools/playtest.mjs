// Local play-test + screenshot tool for STARFALL EXPEDITION.
// Serves game/ with serve.ts on :8080, drives it in headless Chromium via
// playwright-core, plays a full survey for real (real mouse clicks to set nav
// targets, real E key to scan, real P/R keys), then takes the four deterministic
// screenshots from shots.json.
//
// Usage: node tools/playtest.mjs [--shots-only]
// playwright-core lives in ~/workspace/makefun/shot-tool/node_modules.
import { createRequire } from 'node:module';
const require = createRequire('/home/hatch/workspace/makefun/shot-tool/package.json');
const { chromium } = require('playwright-core');
import { readFileSync, statSync } from 'node:fs';
import { spawn } from 'node:child_process';

const ROOT = new URL('..', import.meta.url).pathname;
const shots = JSON.parse(readFileSync(`${ROOT}/shots.json`, 'utf8'));
const shotsOnly = process.argv.includes('--shots-only');
const exe = process.env.CHROME_PATH
  ?? '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';

const failures = [];
function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures.push(name);
}

const server = spawn('node', ['serve.ts', '--port', '8080'], { cwd: ROOT, stdio: 'pipe' });
await new Promise((resolve) => setTimeout(resolve, 1200));

const browser = await chromium.launch({
  executablePath: exe,
  args: ['--no-sandbox', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'],
});
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push('console: ' + msg.text()); });
  page.on('pageerror', (err) => errors.push('pageerror: ' + err.message));

  // A click on the title / end screen restarts the game, so a nav click must
  // never land after the game has ended: re-check the screen right before it.
  async function clickAt(x, y) {
    const screen = await page.evaluate(() => window.__starfall.screen);
    if (screen === 'over') return false;
    await page.mouse.click(x, y);
    return true;
  }

  if (!shotsOnly) {
    await page.goto('http://localhost:8080/', { waitUntil: 'load' });
    await page.waitForTimeout(900);
    let state = await page.evaluate(() => ({
      screen: window.__starfall.screen,
      sites: window.__starfall.state.sites.length,
      fuel: window.__starfall.state.fuel,
    }));
    check('title screen shows', state.screen === 'title' && state.sites === 9, JSON.stringify(state));

    // Start the survey: Space.
    await page.keyboard.press('Space');
    await page.waitForTimeout(600);
    state = await page.evaluate(() => ({ screen: window.__starfall.screen }));
    check('Space starts survey', state.screen === 'play', JSON.stringify(state));

    // P pauses and resumes.
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(300);
    state = await page.evaluate(() => ({ screen: window.__starfall.screen }));
    check('P pauses', state.screen === 'paused', JSON.stringify(state));
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(300);
    state = await page.evaluate(() => ({ screen: window.__starfall.screen }));
    check('P resumes', state.screen === 'play', JSON.stringify(state));

    // Autopilot: click the nearest unscanned site (real mouse), hold E to scan
    // when in range, detour to Haven to refuel when the tank runs low, and
    // shelter near a planet while a flare burns. Real clicks, real keys.
    const deadline = Date.now() + 420000;
    let lastDiscoveries = 0;
    let sawFuelDrop = false;
    let sawMinerals = false;
    let scanning = false;
    let eHeld = false;
    let finished = false;
    let clickedTarget = null;
    while (Date.now() < deadline) {
      const s = await page.evaluate(() => {
        const g = window.__starfall;
        const st = g.state;
        const ship = st.ship;
        const nearest = st.nearestSite ? st.nearestSite.site : null;
        const home = st.sites[0];
        const homeDist = Math.hypot(ship.x - home.x, ship.y - home.y);
        let sheltered = false;
        for (const site of st.sites) {
          if (Math.hypot(ship.x - site.x, ship.y - site.y) <= site.radius * 2.6) sheltered = true;
        }
        return {
          screen: g.screen, outcome: st.outcome, discoveries: st.discoveries,
          minerals: st.minerals, fuel: st.fuel, hull: st.hull,
          flare: st.flare, scanning: st.scan !== null, sheltered,
          shipX: ship.x, shipY: ship.y,
          nearest: nearest ? { x: nearest.x, y: nearest.y, radius: nearest.radius, name: nearest.name } : null,
          nearestDist: nearest ? Math.hypot(ship.x - nearest.x, ship.y - nearest.y) : null,
          home: { x: home.x, y: home.y, radius: home.radius }, homeDist,
          refuelling: st.refuelling,
        };
      });
      if (s.screen === 'over') { finished = true; break; }
      if (s.fuel < 99) sawFuelDrop = true;
      if (s.minerals > 0) sawMinerals = true;
      if (s.discoveries > lastDiscoveries) {
        console.log(`  discovery ${s.discoveries}/8: ${s.minerals} minerals, fuel ${s.fuel.toFixed(0)}, hull ${s.hull.toFixed(0)}`);
        lastDiscoveries = s.discoveries;
      }

      // Release E when nothing is scanning / refuelling any more.
      if (eHeld && !s.scanning && s.refuelling === 0) {
        await page.keyboard.up('KeyE');
        eHeld = false;
      }

      if (s.scanning) {
        scanning = true;
        await page.waitForTimeout(200);
        continue;
      }

      // Flare: shelter at the nearest site of any kind until it passes.
      if ((s.flare === 'warning' || s.flare === 'active') && !s.sheltered) {
        const target = await page.evaluate(() => {
          const st = window.__starfall.state;
          const ship = st.ship;
          let best = null;
          let bestD = Infinity;
          for (const site of st.sites) {
            const d = Math.hypot(ship.x - site.x, ship.y - site.y);
            if (d < bestD) { bestD = d; best = site; }
          }
          return { x: best.x, y: best.y, name: best.name };
        });
        if (!clickedTarget || clickedTarget.name !== target.name) {
          if (!(await clickAt(target.x, target.y))) break;
          clickedTarget = target;
        }
        await page.waitForTimeout(250);
        continue;
      }

      // Low fuel: fly home and hold E to refuel.
      if (s.fuel < 45 && s.homeDist > s.home.radius + 70) {
        if (!clickedTarget || clickedTarget.name !== 'HAVEN') {
          if (!(await clickAt(s.home.x, s.home.y))) break;
          clickedTarget = { name: 'HAVEN' };
        }
        await page.waitForTimeout(250);
        continue;
      }
      if (s.fuel < 95 && s.homeDist <= s.home.radius + 70) {
        if (!eHeld) { await page.keyboard.down('KeyE'); eHeld = true; }
        await page.waitForTimeout(300);
        continue;
      }

      // Fly to the nearest unscanned site; scan when in range.
      if (s.nearest && s.nearestDist <= s.nearest.radius + 78) {
        if (!eHeld) { await page.keyboard.down('KeyE'); eHeld = true; }
        await page.waitForTimeout(200);
        continue;
      }
      if (s.nearest && (!clickedTarget || clickedTarget.name !== s.nearest.name)) {
        if (!(await clickAt(s.nearest.x, s.nearest.y))) break;
        clickedTarget = { name: s.nearest.name };
      }
      await page.waitForTimeout(200);
    }
    if (eHeld) await page.keyboard.up('KeyE');
    state = await page.evaluate(() => {
      const g = window.__starfall;
      return {
        screen: g.screen, outcome: g.state.outcome, discoveries: g.state.discoveries,
        minerals: g.state.minerals, fuel: g.state.fuel, hull: g.state.hull,
        elapsed: g.state.elapsed, log: g.state.log.length,
      };
    });
    console.log('  end of autopilot:', JSON.stringify(state));
    check('survey completes with all 8 discoveries', finished && state.outcome === 'survey-complete' && state.discoveries === 8, JSON.stringify(state));
    check('minerals earned', sawMinerals && state.minerals > 100, `minerals=${state.minerals}`);
    check('fuel drained during flight', sawFuelDrop, 'fuel never dropped');
    check('discovery log has entries', state.log >= 8, `log=${state.log}`);
    check('scan ran during play', scanning, 'no scan observed');

    // R restarts instantly from the end screen.
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(400);
    state = await page.evaluate(() => ({ screen: window.__starfall.screen, discoveries: window.__starfall.state.discoveries }));
    check('R restarts from end screen', state.screen === 'play' && state.discoveries === 0, JSON.stringify(state));

    // Stranded ending: empty tank, adrift far from home, no thrust.
    await page.evaluate(() => {
      const st = window.__starfall.state;
      st.fuel = 0;
      st.ship.x = 600;
      st.ship.y = 300;
      st.ship.vx = 0;
      st.ship.vy = 0;
    });
    await page.waitForTimeout(800);
    state = await page.evaluate(() => ({ screen: window.__starfall.screen, outcome: window.__starfall.state.outcome }));
    check('empty tank adrift ends stranded', state.screen === 'over' && state.outcome === 'stranded', JSON.stringify(state));

    // M toggles mute without breaking the game.
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(300);
    await page.keyboard.press('KeyM');
    await page.waitForTimeout(200);
    state = await page.evaluate(() => ({ screen: window.__starfall.screen }));
    check('M mutes, game still runs', state.screen === 'play', JSON.stringify(state));
  }

  // --- Deterministic screenshots from shots.json. ---
  for (const shot of shots) {
    await page.goto(`http://localhost:8080/${shot.query}`, { waitUntil: 'load' });
    try {
      await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 30000 });
    } catch {
      console.log(`  shot ${shot.name}: __shotReady never fired`);
    }
    await page.waitForTimeout(400);
    const shotState = await page.evaluate(() => ({
      screen: window.__starfall.screen, outcome: window.__starfall.state.outcome,
      discoveries: window.__starfall.state.discoveries, log: window.__starfall.state.log.length,
      scanning: window.__starfall.state.scan !== null,
    }));
    console.log(`  shot ${shot.name} state:`, JSON.stringify(shotState));
    const path = `${ROOT}/screenshots/${shot.name}`;
    await page.screenshot({ path, type: 'jpeg', quality: 82 });
    const bytes = statSync(path).size;
    console.log(`  shot ${shot.name}: ${bytes} bytes`);
    check(`screenshot ${shot.name} under 256 KiB`, bytes <= 262144, `${bytes} bytes`);
  }
  check('zero console/page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  server.kill();
}

if (failures.length > 0) {
  console.log(`\n${failures.length} FAILURES: ${failures.join(', ')}`);
  process.exit(1);
}
console.log('\nAll play-test checks passed.');
