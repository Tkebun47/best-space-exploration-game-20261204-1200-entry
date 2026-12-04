// The game's rules and state, with no drawing and no browser in it: the survey
// ship, the eight sites, drifting asteroid fields, fuel caches, solar flares, the
// scan that logs a discovery, fuel and hull, and the win/lose conditions. step()
// advances one fixed step and returns what happened as bit flags, so the caller can
// react (and play sounds) without the world knowing about screens or sound.

import {
  ASTEROID, CACHE_SPOTS, FLARE, FUEL_CACHE, ROCK_FIELDS,
  SCAN_RANGE, SCAN_SECONDS, REFUEL_SECONDS, SHIP, SITES, SITES_TOTAL,
} from './config.js';
import { createShip } from './ship.js';

export const EVENT_SCAN_TICK = 1;
export const EVENT_DISCOVERY = 2;
export const EVENT_DAMAGE = 4;
export const EVENT_REFUEL = 8;
export const EVENT_CACHE = 16;
export const EVENT_FLARE_WARN = 32;
export const EVENT_FLARE_START = 64;
export const EVENT_FLARE_END = 128;
export const EVENT_WIN = 256;
export const EVENT_STRANDED = 512;
export const EVENT_DESTROYED = 1024;

const HOME = SITES[0];

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random) {
  const shipApi = createShip();
  const ship = shipApi.ship;

  // Sites are copied so a reset restores their unscanned state.
  const sites = SITES.map((site) => ({ ...site, scanned: false }));
  const home = sites[0];

  const rocks = [];
  for (const field of ROCK_FIELDS) {
    for (let index = 0; index < field.rocks; index += 1) {
      const angle = random() * Math.PI * 2;
      const radius = random() * field.radius;
      rocks.push({
        x: field.x + Math.cos(angle) * radius,
        y: field.y + Math.sin(angle) * radius,
        vx: (random() - 0.5) * 14,
        vy: (random() - 0.5) * 14,
        radius: 8 + random() * 9,
        rotation: random() * Math.PI * 2,
        spin: (random() - 0.5) * 0.7,
        points: 7 + Math.floor(random() * 3),
        seed: random() * 10,
      });
    }
  }

  const caches = CACHE_SPOTS.map((spot) => ({ x: spot.x, y: spot.y, taken: false }));
  const stars = [];
  for (let index = 0; index < 170; index += 1) {
    stars.push({
      x: random() * 1280, y: random() * 720,
      radius: 0.5 + random() * 1.4, twinkle: random() * Math.PI * 2, bright: 0.4 + random() * 0.6,
    });
  }

  const state = {
    ship, sites, rocks, caches, stars,
    fuel: SHIP.fuel, hull: SHIP.hull, minerals: 0,
    discoveries: 0, elapsed: 0,
    log: [], toasts: [],
    scan: null, // { site, progress } while a scan runs
    refuelling: 0, // seconds of docking left, 0 when not docked
    flare: 'calm', // calm | warning | active
    flareTimer: FLARE.firstAtSeconds,
    flareClock: 0,
    flaresSurvived: 0,
    outcome: null, // 'survey-complete' | 'stranded' | 'destroyed'
    lastEventSite: null,
    nearestSite: null,
  };

  function reset() {
    shipApi.reset(home.x + 70, home.y + 40);
    for (const site of sites) site.scanned = false;
    for (const cache of caches) cache.taken = false;
    state.fuel = SHIP.fuel;
    state.hull = SHIP.hull;
    state.minerals = 0;
    state.discoveries = 0;
    state.elapsed = 0;
    state.log = [];
    state.toasts = [];
    state.scan = null;
    state.refuelling = 0;
    state.flare = 'calm';
    state.flareTimer = FLARE.firstAtSeconds;
    state.flareClock = 0;
    state.flaresSurvived = 0;
    state.outcome = null;
    state.lastEventSite = null;
    state.nearestSite = null;
  }

  function addLog(text) {
    state.log.unshift({ text, at: state.elapsed });
    if (state.log.length > 9) state.log.length = 9;
  }

  function addToast(text, color) {
    state.toasts.unshift({ text, color: color ?? '#eef1ff', life: 3.2 });
    if (state.toasts.length > 3) state.toasts.length = 3;
  }

  function nearestUnscannedSite() {
    let best = null;
    let bestDistance = Infinity;
    for (const site of sites) {
      if (site.scanned || site.id === 'haven') continue;
      const d = distance(ship.x, ship.y, site.x, site.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = site;
      }
    }
    return best === null ? null : { site: best, distance: bestDistance };
  }

  function siteInScanRange(site) {
    return distance(ship.x, ship.y, site.x, site.y) <= site.radius + SCAN_RANGE;
  }

  function sheltered() {
    for (const site of sites) {
      if (distance(ship.x, ship.y, site.x, site.y) <= site.radius * FLARE.shelterRadiusFactor) return site;
    }
    return null;
  }

  function startScan(site) {
    if (state.scan || site.scanned) return false;
    if (site.id === 'haven') return false;
    if (!siteInScanRange(site)) return false;
    if (state.fuel < SHIP.scanFuelCost) return false;
    state.scan = { site, progress: 0 };
    return true;
  }

  function cancelScan() {
    state.scan = null;
  }

  function completeScan() {
    const site = state.scan.site;
    state.scan = null;
    site.scanned = true;
    state.discoveries += 1;
    state.minerals += site.yield;
    state.fuel = Math.max(0, state.fuel - SHIP.scanFuelCost);
    state.lastEventSite = site;
    addLog(`${site.name} — ${site.blurb}`);
    addToast(`DISCOVERY ${state.discoveries}/${SITES_TOTAL}: ${site.name}  +${site.yield} minerals`, '#7ef0c1');
    return EVENT_DISCOVERY;
  }

  /**
   * One fixed step. `controls` is the pilot's intent for the ship (see ship.js);
   * `wantScan` asks to start a scan of the nearest site in range; `wantRefuel`
   * asks to dock at Haven. With `attract` set (the title screen's backdrop) the
   * ship drifts on its own and nothing is scanned, spent or lost.
   */
  function step(dt, controls, wantScan, wantRefuel, attract) {
    let events = 0;
    state.elapsed += dt;

    for (const toast of state.toasts) toast.life -= dt;
    state.toasts = state.toasts.filter((toast) => toast.life > 0);

    // Rocks drift and wrap inside the field.
    for (const rock of rocks) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.rotation += rock.spin * dt;
      if (rock.x < 16) rock.x = 1264;
      if (rock.x > 1264) rock.x = 16;
      if (rock.y < 16) rock.y = 704;
      if (rock.y > 704) rock.y = 16;
    }

    if (attract) {
      // The title screen's ship: slow orbit around Haven, no fuel, no danger.
      const angle = state.elapsed * 0.12;
      ship.x = home.x + Math.cos(angle) * 150;
      ship.y = home.y + Math.sin(angle) * 90;
      ship.angle = angle + Math.PI / 2;
      ship.vx = 0;
      ship.vy = 0;
      state.nearestSite = nearestUnscannedSite();
      return 0;
    }

    // --- Solar flare schedule: warning, then the flare itself. ---
    if (state.flare === 'calm') {
      state.flareTimer -= dt;
      if (state.flareTimer <= 0) {
        state.flare = 'warning';
        state.flareClock = FLARE.warningSeconds;
        events |= EVENT_FLARE_WARN;
        addToast('SOLAR FLARE INCOMING — shelter near a planet!', '#ff9a3d');
      }
    } else if (state.flare === 'warning') {
      state.flareClock -= dt;
      if (state.flareClock <= 0) {
        state.flare = 'active';
        state.flareClock = FLARE.durationSeconds;
        events |= EVENT_FLARE_START;
      }
    } else {
      state.flareClock -= dt;
      if (state.flareClock <= 0) {
        state.flare = 'calm';
        state.flareTimer = FLARE.intervalSeconds;
        state.flaresSurvived += 1;
        events |= EVENT_FLARE_END;
      }
    }

    // No fuel, no thrust: the ship can still turn, but the engine is dead.
    const pilot = state.fuel <= 0
      ? { navTarget: null, thrust: false, brake: controls.brake, left: controls.left, right: controls.right }
      : controls;
    // While a scan runs, the survey thrusters hold station: brake hard so the
    // ship does not drift out of scan range mid-scan.
    const effective = state.scan !== null
      ? { navTarget: null, thrust: false, brake: true, left: false, right: false }
      : pilot;
    const thrusting = shipApi.step(dt, effective);
    if (thrusting) {
      const drain = SHIP.thrustFuelPerSecond * (state.flare === 'active' ? 2 : 1) * dt;
      state.fuel = Math.max(0, state.fuel - drain);
    }

    // --- Fuel caches: fly through one to collect it. ---
    for (const cache of caches) {
      if (cache.taken) continue;
      if (distance(ship.x, ship.y, cache.x, cache.y) <= FUEL_CACHE.radius + SHIP.radius) {
        cache.taken = true;
        state.fuel = Math.min(SHIP.fuel, state.fuel + FUEL_CACHE.fuel);
        events |= EVENT_CACHE;
        addToast(`FUEL CACHE collected  +${FUEL_CACHE.fuel} fuel`, '#39d5ff');
      }
    }

    // --- Asteroid impacts: damage, bounce and a short invulnerability. ---
    if (ship.invulnerable === 0) {
      for (const rock of rocks) {
        if (distance(ship.x, ship.y, rock.x, rock.y) <= rock.radius + SHIP.radius) {
          state.hull = Math.max(0, state.hull - ASTEROID.hitDamage);
          const away = Math.atan2(ship.y - rock.y, ship.x - rock.x);
          ship.vx += Math.cos(away) * ASTEROID.bounce;
          ship.vy += Math.sin(away) * ASTEROID.bounce;
          ship.invulnerable = ASTEROID.invulnerableSeconds;
          events |= EVENT_DAMAGE;
          addToast(`ASTEROID IMPACT  -${ASTEROID.hitDamage} hull`, '#ff5d5d');
          cancelScan();
          break;
        }
      }
    }

    // --- Flare damage while unsheltered in open space. ---
    if (state.flare === 'active' && !sheltered()) {
      state.hull = Math.max(0, state.hull - FLARE.hullDamagePerSecond * dt);
    }

    // --- Scanning: start, advance, finish. ---
    if (state.scan) {
      const site = state.scan.site;
      if (!siteInScanRange(site)) {
        cancelScan();
        addToast('SCAN LOST — out of range', '#ff5d5d');
      } else {
        state.scan.progress += dt / SCAN_SECONDS;
        if (Math.floor(state.scan.progress * 8) !== Math.floor((state.scan.progress - dt / SCAN_SECONDS) * 8)) {
          events |= EVENT_SCAN_TICK;
        }
        if (state.scan.progress >= 1) events |= completeScan();
      }
    } else if (wantScan) {
      let target = null;
      let targetDistance = Infinity;
      for (const site of sites) {
        if (site.scanned || site.id === 'haven') continue;
        if (!siteInScanRange(site)) continue;
        const d = distance(ship.x, ship.y, site.x, site.y);
        if (d < targetDistance) {
          targetDistance = d;
          target = site;
        }
      }
      if (target) startScan(target);
    }

    // --- Refuelling at Haven: hold E near the station to dock and refuel. ---
    const nearHome = distance(ship.x, ship.y, home.x, home.y) <= home.radius + SCAN_RANGE;
    if (wantRefuel && nearHome && state.fuel < SHIP.fuel && !state.scan) {
      state.refuelling += dt;
      if (state.refuelling >= REFUEL_SECONDS) {
        state.fuel = SHIP.fuel;
        state.hull = Math.min(SHIP.hull, state.hull + 25);
        state.refuelling = 0;
        events |= EVENT_REFUEL;
        addToast('DOCKED at Haven — refuelled, hull patched +25', '#39d5ff');
        addLog('Haven Station — tanks refilled, hull patched, survey resumed.');
      }
    } else {
      state.refuelling = 0;
    }

    state.nearestSite = nearestUnscannedSite();

    // --- Endings. ---
    if (state.discoveries >= SITES_TOTAL && state.outcome === null) {
      // All eight survey sites logged: the survey is complete.
      state.outcome = 'survey-complete';
      events |= EVENT_WIN;
    } else if (state.hull <= 0 && state.outcome === null) {
      state.outcome = 'destroyed';
      events |= EVENT_DESTROYED;
    } else if (state.fuel <= 0 && !thrusting && state.outcome === null) {
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed < 4 && !nearHome) {
        state.outcome = 'stranded';
        events |= EVENT_STRANDED;
      }
    }
    return events;
  }

  reset();
  return { state, reset, step, startScan, cancelScan, siteInScanRange, sheltered };
}
