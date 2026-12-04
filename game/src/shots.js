// The screenshot scenes behind ?shot=start|play|discovery|end. Each one plays the
// real rules forward from a fresh world for a fixed plan, steered by an autopilot
// that uses the ship's own nav-target steering (fly to a site, scan it, refuel at
// Haven when the tank runs low, shelter near a planet when a flare is warned), so
// the frame is what a real game looks like and the same seed always gives the same
// frame. The discovery shot freezes mid-scan with three entries already logged.

import { STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 24;
const STEP_LIMIT_SECONDS = 900;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Where the autopilot wants to go next: the nearest unscanned site, Haven when
 *  the tank is low, or the nearest site of any kind to shelter from a flare. */
function autopilotTarget(state, world) {
  if ((state.flare === 'warning' || state.flare === 'active') && !world.sheltered()) {
    let best = null;
    let bestDistance = Infinity;
    for (const site of state.sites) {
      const d = distance(state.ship.x, state.ship.y, site.x, site.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = site;
      }
    }
    return best;
  }
  if (state.fuel < 40 && state.nearestSite) {
    return state.sites[0]; // Haven Station.
  }
  return state.nearestSite ? state.nearestSite.site : state.sites[0];
}

function autopilotControls(state, world) {
  const target = autopilotTarget(state, world);
  let point = null;
  if (target) {
    if (target.id === 'haven') point = { x: target.x, y: target.y };
    else {
      // Fly to a standoff outside the planet's edge, in scan range.
      const dx = target.x - state.ship.x;
      const dy = target.y - state.ship.y;
      const d = Math.hypot(dx, dy) || 1;
      const standOff = target.radius + 45;
      point = { x: target.x - (dx / d) * standOff, y: target.y - (dy / d) * standOff };
    }
  }
  const nearHome = distance(state.ship.x, state.ship.y, state.sites[0].x, state.sites[0].y)
    <= state.sites[0].radius + 78;
  return {
    controls: { navTarget: point },
    wantScan: true,
    wantRefuel: nearHome && state.fuel < 95,
  };
}

function autopilotStep(world, state) {
  const orders = autopilotControls(state, world);
  return world.step(STEP, orders.controls, orders.wantScan, orders.wantRefuel, false);
}

function playFor(world, seconds, until) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    autopilotStep(world, world.state);
    if (until && until(world.state)) return true;
  }
  return false;
}

/**
 * Set `world` to the named scene (start, play, discovery or end; any other name
 * is start) and return the screen to draw over it and the best survey time.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'discovery' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { navTarget: null }, false, false, true);
    }
    return { screen: SCREEN_TITLE, best: null };
  }
  if (name === 'play') {
    playFor(world, PLAY_SECONDS);
    return { screen: SCREEN_PLAY, best: null };
  }
  if (name === 'discovery') {
    // Scan three sites, then freeze halfway through the fourth scan.
    playFor(world, STEP_LIMIT_SECONDS, (state) => state.discoveries >= 3);
    playFor(world, STEP_LIMIT_SECONDS, (state) => state.scan !== null);
    playFor(world, STEP_LIMIT_SECONDS, (state) => state.scan !== null && state.scan.progress >= 0.5);
    return { screen: SCREEN_PLAY, best: null };
  }
  // end: survey every site (or run out the clock and show the ending reached).
  playFor(world, STEP_LIMIT_SECONDS, (state) => state.outcome !== null);
  return { screen: world.state.outcome === null ? SCREEN_PLAY : SCREEN_OVER, best: null };
}
