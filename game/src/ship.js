// The survey ship: position, velocity and heading, with Newtonian drift — thrust
// accelerates, nothing stops the ship except drag, and a nav target lets the ship
// steer itself toward a point (mouse) or a planet. Pure motion, no drawing.

import { SHIP } from './config.js';

function clampSpeed(ship) {
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
}

function angleDifference(target, current) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function createShip() {
  const ship = {
    x: 0, y: 0, vx: 0, vy: 0, angle: -Math.PI / 2,
    thrusting: false, navTarget: null, invulnerable: 0,
  };

  function reset(startX, startY) {
    ship.x = startX;
    ship.y = startY;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = -Math.PI / 2;
    ship.thrusting = false;
    ship.navTarget = null;
    ship.invulnerable = 0;
  }

  /**
   * One step. `controls` carries the pilot's intent: thrust / brake / left /
   * right as booleans, or a nav target the ship steers toward on its own.
   * Returns true while the engine is firing.
   */
  function step(dt, controls) {
    let thrusting = false;
    if (controls.navTarget) {
      const dx = controls.navTarget.x - ship.x;
      const dy = controls.navTarget.y - ship.y;
      const distance = Math.hypot(dx, dy);
      const wanted = Math.atan2(dy, dx);
      const diff = angleDifference(wanted, ship.angle);
      const turn = Math.max(-SHIP.turnRate * dt, Math.min(SHIP.turnRate * dt, diff));
      ship.angle += turn;
      // Fire only while roughly facing the target and still far from it; brake
      // by turning away once close so the ship settles instead of orbiting.
      if (distance > 26 && Math.abs(diff) < 0.7) {
        const speed = Math.hypot(ship.vx, ship.vy);
        const targetSpeed = Math.min(SHIP.maxSpeed, 90 + distance * 0.55);
        if (speed < targetSpeed) thrusting = true;
      }
    } else {
      if (controls.left) ship.angle -= SHIP.turnRate * dt;
      if (controls.right) ship.angle += SHIP.turnRate * dt;
      if (controls.thrust) thrusting = true;
      if (controls.brake) {
        ship.vx *= Math.max(0, 1 - 2.2 * dt);
        ship.vy *= Math.max(0, 1 - 2.2 * dt);
      }
    }
    if (thrusting) {
      ship.vx += Math.cos(ship.angle) * SHIP.thrust * dt;
      ship.vy += Math.sin(ship.angle) * SHIP.thrust * dt;
    }
    const drag = Math.max(0, 1 - SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    clampSpeed(ship);
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    if (ship.invulnerable > 0) ship.invulnerable = Math.max(0, ship.invulnerable - dt);
    ship.thrusting = thrusting;
    return thrusting;
  }

  return { ship, reset, step, angleDifference };
}
