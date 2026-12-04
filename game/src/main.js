// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer and
// HUD paint what is there. The game moves between four screens: title, play,
// paused and game over (survey complete, stranded or destroyed).
//
// ?seed=N fixes the starfield and asteroid drift. ?shot=start|play|discovery|end
// (with &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import {
  ACTION_BRAKE, ACTION_CONFIRM, ACTION_LEFT, ACTION_MUTE, ACTION_PAUSE,
  ACTION_RESTART, ACTION_RIGHT, ACTION_SCAN, ACTION_THRUST, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import {
  createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE,
} from './render.js';
import { createHud } from './hud.js';
import { stageShot } from './shots.js';
import {
  EVENT_CACHE, EVENT_DAMAGE, EVENT_DISCOVERY, EVENT_FLARE_END, EVENT_FLARE_START,
  EVENT_FLARE_WARN, EVENT_REFUEL, EVENT_SCAN_TICK,
} from './world.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const hud = createHud(canvas);
const audio = createAudio();
const state = world.state;

function readBest() {
  try {
    const value = Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '');
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

/** The nearest site to a playfield point (for click-to-target on a planet). */
function siteAt(point) {
  let best = null;
  let bestDistance = Infinity;
  for (const site of state.sites) {
    const d = Math.hypot(point.x - site.x, point.y - site.y);
    if (d <= site.radius + 26 && d < bestDistance) {
      bestDistance = d;
      best = site;
    }
  }
  return best;
}

/**
 * The point to fly to for a site: a standoff just outside its edge, on the side
 * the ship approaches from, so the ship stops in scan range, not inside the planet.
 */
function approachPoint(site) {
  const dx = site.x - state.ship.x;
  const dy = site.y - state.ship.y;
  const d = Math.hypot(dx, dy) || 1;
  const standOff = site.radius + 45;
  return { x: site.x - (dx / d) * standOff, y: site.y - (dy / d) * standOff };
}

function runShot(name) {
  const scene = stageShot(name, world);
  // Expose the staged state so a play-test can read which ending the shot reached.
  window.__starfall = { screen: scene.screen, state, ship: state.ship, best: scene.best };
  let painted = 0;
  function paint() {
    renderer.drawWorld(state, 0);
    hud.draw(state, scene.screen, scene.best, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let attractTime = 0;

  // The play-test and the autopilot read the live game through this handle.
  window.__starfall = {
    get screen() { return screen; },
    state,
    ship: state.ship,
    get best() { return best; },
  };

  // Screen readers (and anyone watching the page's text) hear the screen changes and each discovery.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    attractTime = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.confirm();
    announce('Survey started. Scan all 8 sites. Watch your fuel.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.setThrust(0);
    if (state.outcome === 'survey-complete') {
      audio.win();
      if (best === null || state.elapsed < best) {
        best = state.elapsed;
        saveBest(best);
      }
      announce(`Survey complete in ${hud.formatTime(state.elapsed)}. ${state.minerals} minerals recovered.`);
    } else {
      audio.lose();
      announce(state.outcome === 'stranded'
        ? `Stranded — out of fuel after ${state.discoveries} discoveries.`
        : `Ship destroyed after ${state.discoveries} discoveries.`);
    }
  }

  function handleActions() {
    if (input.wasPressed(ACTION_MUTE)) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (input.wasPressed(ACTION_RESTART) && screen !== SCREEN_TITLE) {
      startGame();
      return;
    }
    if (input.wasPressed(ACTION_CONFIRM)) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
      else if (screen === SCREEN_PLAY && input.wasClicked()) {
        // Click in flight: set a nav target, or a planet to fly to and scan.
        const point = renderer.toField(input.pointer.x, input.pointer.y);
        const site = siteAt(point);
        state.ship.navTarget = site ? approachPoint(site) : point;
      }
    }
    if (input.wasPressed(ACTION_PAUSE)) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        audio.setThrust(0);
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Survey resumed.');
      }
    }
  }

  function handleEvents(events) {
    if (events & EVENT_SCAN_TICK) audio.scanTick();
    if (events & EVENT_DISCOVERY) {
      audio.discovery();
      if (state.lastEventSite) announce(`Discovered ${state.lastEventSite.name}. ${state.discoveries} of 8.`);
    }
    if (events & EVENT_DAMAGE) audio.damage();
    if (events & EVENT_REFUEL) audio.refuel();
    if (events & EVENT_CACHE) audio.confirm();
    if (events & EVENT_FLARE_WARN) audio.flareAlarm();
    if (events & EVENT_FLARE_START) audio.flareAlarm();
    if (events & EVENT_FLARE_END) audio.confirm();
  }

  function playStep() {
    // Clicking a planet targets it; clicking empty space sets a free nav point.
    // A fresh click clears the old target; holding the mouse button keeps it.
    const controls = {
      thrust: input.isHeld(ACTION_THRUST),
      brake: input.isHeld(ACTION_BRAKE),
      left: input.isHeld(ACTION_LEFT),
      right: input.isHeld(ACTION_RIGHT),
      navTarget: null,
    };
    if (input.pointer.down && input.pointer.inside) {
      const point = renderer.toField(input.pointer.x, input.pointer.y);
      const site = siteAt(point);
      controls.navTarget = site ? approachPoint(site) : point;
      state.ship.navTarget = controls.navTarget;
    } else if (state.ship.navTarget) {
      controls.navTarget = state.ship.navTarget;
      // Arrived: clear the target once close so the ship settles.
      if (Math.hypot(state.ship.navTarget.x - state.ship.x, state.ship.navTarget.y - state.ship.y) < 24) {
        state.ship.navTarget = null;
        controls.navTarget = null;
      }
    }
    // Keyboard thrust overrides the nav autopilot and takes the ship over.
    if (controls.thrust || controls.left || controls.right) {
      controls.navTarget = null;
      state.ship.navTarget = null;
    }

    const wantScan = input.wasPressed(ACTION_SCAN) || input.isHeld(ACTION_SCAN);
    const wantRefuel = input.isHeld(ACTION_SCAN);
    const events = world.step(STEP, controls, wantScan, wantRefuel, false);
    audio.setThrust(state.ship.thrusting && screen === SCREEN_PLAY ? 1 : 0);
    handleEvents(events);
    if (state.outcome !== null) endGame();
  }

  function titleStep() {
    world.step(STEP, { navTarget: null }, false, false, true);
    attractTime += STEP;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      while (accumulator >= STEP) {
        titleStep();
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        playStep();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      audio.setThrust(0);
    }
    const time = now / 1000;
    renderer.drawWorld(state, time);
    hud.draw(state, screen, best, audio.muted);
    input.endFrame();
  }

  // Leaving the tab pauses a running game rather than letting the ship drift unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.setThrust(0);
      announce('Paused.');
    }
  });

  announce('Starfall Expedition. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
