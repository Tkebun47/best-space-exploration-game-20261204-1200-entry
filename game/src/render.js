// Drawing only: the world's state in, pixels out. The 1280x720 playfield is scaled
// to fit the window and centred, the margin filled with deep space. Planets are
// painted procedurally — gradients, bands, craters, rings — so every world reads
// as a place in one frame and no image file is needed.

import { FIELD, FONT, FUEL_CACHE, PALETTE } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const LOG_PANEL = { x: 984, y: 76, width: 280, height: 560 };
const MAP_RIGHT_EDGE = 968;

function seededOffset(seed, index, spread) {
  const value = Math.sin(seed * 12.9898 + index * 78.233) * 43758.5453;
  return (value - Math.floor(value) - 0.5) * spread;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  // Nebula backdrop, painted once to an offscreen canvas: three soft radial
  // glows over the deep-space gradient, plus a faint star dusting.
  const backdrop = document.createElement('canvas');
  backdrop.width = FIELD.width;
  backdrop.height = FIELD.height;
  {
    const b = backdrop.getContext('2d');
    const gradient = b.createLinearGradient(0, 0, FIELD.width, FIELD.height);
    gradient.addColorStop(0, PALETTE.space);
    gradient.addColorStop(1, PALETTE.spaceEdge);
    b.fillStyle = gradient;
    b.fillRect(0, 0, FIELD.width, FIELD.height);
    const blobs = [
      { x: 220, y: 150, r: 300, color: PALETTE.nebulaViolet },
      { x: 900, y: 560, r: 340, color: PALETTE.nebulaTeal },
      { x: 700, y: 120, r: 240, color: PALETTE.nebulaEmber },
      { x: 420, y: 640, r: 260, color: PALETTE.nebulaViolet },
    ];
    for (const blob of blobs) {
      const glow = b.createRadialGradient(blob.x, blob.y, 0, blob.x, blob.y, blob.r);
      glow.addColorStop(0, blob.color);
      glow.addColorStop(1, 'rgba(5, 7, 15, 0)');
      b.fillStyle = glow;
      b.fillRect(blob.x - blob.r, blob.y - blob.r, blob.r * 2, blob.r * 2);
    }
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline = 'alphabetic') {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline;
    context.fillText(value, x, y);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  /** Playfield (CSS-pixel) coordinates of a pointer position on the canvas. */
  function toField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * FIELD.width,
      y: ((clientY - rect.top) / rect.height) * FIELD.height,
    };
  }

  function drawStars(state, time) {
    for (const star of state.stars) {
      const twinkle = 0.55 + 0.45 * Math.sin(time * 1.4 + star.twinkle);
      context.globalAlpha = star.bright * twinkle;
      context.fillStyle = PALETTE.star;
      context.beginPath();
      context.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawPlanet(site, time) {
    const { x, y, radius } = site;
    // Atmosphere glow.
    const glow = context.createRadialGradient(x, y, radius * 0.7, x, y, radius * 1.7);
    glow.addColorStop(0, site.glow + '55');
    glow.addColorStop(1, 'rgba(5, 7, 15, 0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(x, y, radius * 1.7, 0, Math.PI * 2);
    context.fill();

    // Body.
    const body = context.createRadialGradient(x - radius * 0.35, y - radius * 0.4, radius * 0.15, x, y, radius);
    body.addColorStop(0, site.color);
    body.addColorStop(0.75, site.color);
    body.addColorStop(1, site.dark);
    context.fillStyle = body;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();

    // Surface detail, by kind.
    context.save();
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.clip();
    if (site.kind === 'gas') {
      for (let band = -3; band <= 3; band += 1) {
        context.fillStyle = band % 2 === 0 ? 'rgba(255, 255, 255, 0.16)' : 'rgba(0, 0, 0, 0.18)';
        context.fillRect(x - radius, y + band * radius * 0.28 - 5, radius * 2, 10);
      }
      context.fillStyle = 'rgba(255, 90, 60, 0.5)';
      context.beginPath();
      context.ellipse(x + radius * 0.25, y + radius * 0.3, radius * 0.32, radius * 0.16, 0, 0, Math.PI * 2);
      context.fill();
    } else if (site.kind === 'ice' || site.kind === 'desert' || site.kind === 'volcanic') {
      for (let index = 0; index < 7; index += 1) {
        const cx = x + seededOffset(3.7, index, radius * 1.2);
        const cy = y + seededOffset(9.1, index, radius * 1.2);
        const cr = radius * (0.08 + ((index * 37) % 10) / 90);
        context.fillStyle = site.kind === 'ice' ? 'rgba(255, 255, 255, 0.35)' : 'rgba(0, 0, 0, 0.22)';
        context.beginPath();
        context.arc(cx, cy, cr, 0, Math.PI * 2);
        context.fill();
      }
      if (site.kind === 'volcanic') {
        context.strokeStyle = 'rgba(255, 180, 80, 0.75)';
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(x - radius * 0.6, y + radius * 0.2);
        context.quadraticCurveTo(x, y - radius * 0.1, x + radius * 0.5, y + radius * 0.45);
        context.stroke();
      }
    } else if (site.kind === 'belt') {
      for (let index = 0; index < 12; index += 1) {
        const angle = (index / 12) * Math.PI * 2 + 0.4;
        const rr = radius * (0.55 + ((index * 53) % 40) / 100);
        context.fillStyle = index % 2 === 0 ? site.glow : site.dark;
        context.beginPath();
        context.arc(x + Math.cos(angle) * rr, y + Math.sin(angle) * rr, 3 + ((index * 29) % 5), 0, Math.PI * 2);
        context.fill();
      }
    } else if (site.kind === 'anomaly') {
      const pulse = 0.5 + 0.5 * Math.sin(time * 2.2);
      context.strokeStyle = `rgba(217, 184, 255, ${0.35 + pulse * 0.4})`;
      context.lineWidth = 2;
      for (let ring = 1; ring <= 3; ring += 1) {
        context.beginPath();
        context.arc(x, y, radius * (0.4 + ring * 0.28) + pulse * 4, 0, Math.PI * 2);
        context.stroke();
      }
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(x, y, 4 + pulse * 2, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();

    // Ring for the ringed world, and the station's docking arms.
    if (site.kind === 'ringed') {
      context.strokeStyle = 'rgba(184, 239, 232, 0.8)';
      context.lineWidth = 5;
      context.beginPath();
      context.ellipse(x, y, radius * 1.7, radius * 0.42, -0.35, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = 'rgba(184, 239, 232, 0.35)';
      context.lineWidth = 10;
      context.beginPath();
      context.ellipse(x, y, radius * 1.95, radius * 0.5, -0.35, 0, Math.PI * 2);
      context.stroke();
    }
    if (site.kind === 'station') {
      context.strokeStyle = site.glow;
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(x - radius - 16, y);
      context.lineTo(x + radius + 16, y);
      context.moveTo(x, y - radius - 12);
      context.lineTo(x, y + radius + 12);
      context.stroke();
      context.fillStyle = '#0b1024';
      context.beginPath();
      context.arc(x, y, radius * 0.45, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = site.glow;
      context.beginPath();
      context.arc(x, y, radius * 0.2, 0, Math.PI * 2);
      context.fill();
    }
    if (site.kind === 'derelict') {
      context.strokeStyle = 'rgba(232, 226, 212, 0.85)';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(x - radius * 0.9, y - radius * 0.4);
      context.lineTo(x + radius * 0.7, y + radius * 0.3);
      context.moveTo(x - radius * 0.4, y + radius * 0.7);
      context.lineTo(x + radius * 0.5, y - radius * 0.6);
      context.stroke();
      context.fillStyle = 'rgba(255, 80, 60, 0.9)';
      context.beginPath();
      context.arc(x + radius * 0.3, y - radius * 0.2, 3, 0, Math.PI * 2);
      context.fill();
    }

    // Name label under the planet, and a check mark once surveyed.
    text(site.name, x, y + radius + 22, 15, site.scanned ? PALETTE.logNew : PALETTE.text, 'center');
    if (site.scanned) {
      context.strokeStyle = PALETTE.logNew;
      context.lineWidth = 3;
      const cx = x + context.measureText(site.name).width / 2 + 12;
      const cy = y + radius + 16;
      context.beginPath();
      context.moveTo(cx - 5, cy);
      context.lineTo(cx - 1, cy + 5);
      context.lineTo(cx + 6, cy - 5);
      context.stroke();
    }
  }

  function drawRock(rock) {
    context.save();
    context.translate(rock.x, rock.y);
    context.rotate(rock.rotation);
    context.fillStyle = '#6f6a80';
    context.strokeStyle = '#3d3a4d';
    context.lineWidth = 1.5;
    context.beginPath();
    for (let index = 0; index < rock.points; index += 1) {
      const angle = (index / rock.points) * Math.PI * 2;
      const wobble = 0.75 + 0.25 * Math.sin(rock.seed + index * 2.3);
      const px = Math.cos(angle) * rock.radius * wobble;
      const py = Math.sin(angle) * rock.radius * wobble;
      if (index === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  }

  function drawShip(state, time) {
    const ship = state.ship;
    // Nav line: a dashed guide from the ship to its target.
    if (ship.navTarget) {
      context.save();
      context.setLineDash([8, 8]);
      context.strokeStyle = 'rgba(126, 240, 193, 0.6)';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(ship.x, ship.y);
      context.lineTo(ship.navTarget.x, ship.navTarget.y);
      context.stroke();
      context.setLineDash([]);
      context.strokeStyle = '#7ef0c1';
      context.beginPath();
      context.arc(ship.navTarget.x, ship.navTarget.y, 10 + Math.sin(time * 4) * 2, 0, Math.PI * 2);
      context.stroke();
      context.restore();
    }

    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle + Math.PI / 2);
    // Engine flame while thrusting.
    if (ship.thrusting) {
      const flicker = 14 + Math.sin(time * 40) * 4;
      const flame = context.createLinearGradient(0, 10, 0, 10 + flicker + 14);
      flame.addColorStop(0, '#ffe08a');
      flame.addColorStop(0.5, '#ff9a3d');
      flame.addColorStop(1, 'rgba(255, 90, 60, 0)');
      context.fillStyle = flame;
      context.beginPath();
      context.moveTo(-6, 10);
      context.lineTo(0, 10 + flicker + 12);
      context.lineTo(6, 10);
      context.closePath();
      context.fill();
    }
    // Hull: a survey vessel — dart nose, swept wings, cockpit dot.
    if (ship.invulnerable === 0 || Math.floor(ship.invulnerable * 12) % 2 === 0) {
      context.fillStyle = PALETTE.ship;
      context.strokeStyle = PALETTE.shipDark;
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(0, -17);
      context.lineTo(11, 10);
      context.lineTo(5, 6);
      context.lineTo(-5, 6);
      context.lineTo(-11, 10);
      context.closePath();
      context.fill();
      context.stroke();
      context.fillStyle = '#39d5ff';
      context.beginPath();
      context.arc(0, -6, 3.4, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();

    // Scan progress ring around the ship while a scan runs.
    if (state.scan) {
      context.strokeStyle = PALETTE.scan;
      context.lineWidth = 4;
      context.beginPath();
      context.arc(ship.x, ship.y, 26, -Math.PI / 2, -Math.PI / 2 + state.scan.progress * Math.PI * 2);
      context.stroke();
      context.strokeStyle = 'rgba(126, 240, 193, 0.3)';
      context.beginPath();
      context.arc(ship.x, ship.y, 26, 0, Math.PI * 2);
      context.stroke();
      text(`SCANNING ${state.scan.site.name}`, ship.x, ship.y - 34, 14, PALETTE.scan, 'center');
    }
  }

  function drawWorld(state, time) {
    context.drawImage(backdrop, 0, 0);
    drawStars(state, time);
    for (const site of state.sites) drawPlanet(site, time);
    for (const rock of state.rocks) drawRock(rock);
    for (const cache of state.caches) {
      if (cache.taken) continue;
      const bob = Math.sin(time * 2 + cache.x) * 3;
      context.fillStyle = '#39d5ff';
      context.beginPath();
      context.arc(cache.x, cache.y + bob, FUEL_CACHE.radius, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#0b1024';
      context.font = 'bold 11px monospace';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText('F', cache.x, cache.y + bob + 0.5);
      context.textBaseline = 'alphabetic';
    }
    drawShip(state, time);

    // Solar flare wash over the whole map while it burns.
    if (state.flare === 'active') {
      context.fillStyle = 'rgba(255, 120, 40, 0.10)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { drawWorld, toField, view, LOG_PANEL, MAP_RIGHT_EDGE };
}
