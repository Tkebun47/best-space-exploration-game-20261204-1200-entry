// The interface: the HUD bar (fuel, minerals, hull, discoveries, time), the
// discovery log panel, toast messages, the next-objective line, the flare banner,
// and the title / paused / end panels. Drawing only — it never touches the rules.

import { FIELD, FONT, PALETTE, SITES_TOTAL } from './config.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const HUD = { height: 64 };
const LOG = { x: 984, y: 76, width: 280, height: 560 };
const PANEL = { width: 640, line: 30 };

const fonts = new Map();
let context = null;

function text(value, x, y, size, color, align, baseline = 'alphabetic') {
  if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
  context.font = fonts.get(size);
  context.fillStyle = color;
  context.textAlign = align;
  context.textBaseline = baseline;
  context.fillText(value, x, y);
}

function plainText(value, x, y, size, color, align, baseline = 'alphabetic') {
  if (!fonts.has('p' + size)) fonts.set('p' + size, `${size}px ${FONT}`);
  context.font = fonts.get('p' + size);
  context.fillStyle = color;
  context.textAlign = align;
  context.textBaseline = baseline;
  context.fillText(value, x, y);
}

function panel(x, y, width, height) {
  context.fillStyle = PALETTE.panel;
  context.fillRect(x, y, width, height);
  context.strokeStyle = PALETTE.panelEdge;
  context.lineWidth = 1.5;
  context.strokeRect(x + 0.75, y + 0.75, width - 1.5, height - 1.5);
}

function bar(x, y, width, height, fraction, color, background) {
  context.fillStyle = background;
  context.fillRect(x, y, width, height);
  context.fillStyle = color;
  context.fillRect(x, y, width * Math.max(0, Math.min(1, fraction)), height);
  context.strokeStyle = 'rgba(238, 241, 255, 0.25)';
  context.lineWidth = 1;
  context.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
}

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

function wrapText(value, maxWidth, size) {
  if (!fonts.has('p' + size)) fonts.set('p' + size, `${size}px ${FONT}`);
  context.font = fonts.get('p' + size);
  const words = value.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line === '' ? word : `${line} ${word}`;
    if (context.measureText(test).width > maxWidth && line !== '') {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

export function createHud(canvas) {
  context = canvas.getContext('2d');

  function drawHudBar(state, muted) {
    panel(12, 8, FIELD.width - 24, HUD.height - 8);
    text('STARFALL EXPEDITION', 28, 30, 19, PALETTE.accent, 'left');
    plainText('Survey of the Shattered Belt', 28, 52, 12, PALETTE.muted, 'left');

    // FUEL bar.
    text('FUEL', 300, 28, 13, PALETTE.muted, 'left');
    bar(300, 34, 150, 14, state.fuel / 100, state.fuel <= 25 ? PALETTE.fuelLow : PALETTE.fuel, '#101828');
    text(`${Math.ceil(state.fuel)}`, 456, 30, 16, state.fuel <= 25 ? PALETTE.fuelLow : PALETTE.text, 'left');

    // MINERALS.
    text('MINERALS', 500, 28, 13, PALETTE.muted, 'left');
    text(`${state.minerals}`, 500, 52, 19, PALETTE.mineral, 'left');

    // HULL bar.
    text('HULL', 640, 28, 13, PALETTE.muted, 'left');
    bar(640, 34, 130, 14, state.hull / 100, state.hull <= 30 ? PALETTE.hullLow : PALETTE.hull, '#101828');
    text(`${Math.ceil(state.hull)}%`, 776, 30, 16, state.hull <= 30 ? PALETTE.hullLow : PALETTE.text, 'left');

    // Discoveries + mission clock.
    text(`DISCOVERIES  ${state.discoveries}/${SITES_TOTAL}`, 850, 30, 16, PALETTE.logNew, 'left');
    text(`TIME ${formatTime(state.elapsed)}`, 850, 52, 14, PALETTE.muted, 'left');
    text(muted ? 'MUTED (M)' : 'M — MUTE', 1252, 30, 12, PALETTE.dim, 'right');
    text('P — PAUSE', 1252, 52, 12, PALETTE.dim, 'right');
  }

  function drawLogPanel(state) {
    panel(LOG.x, LOG.y, LOG.width, LOG.height);
    text('DISCOVERY LOG', LOG.x + 16, LOG.y + 26, 16, PALETTE.accent, 'left');
    text(`${state.discoveries} of ${SITES_TOTAL} sites surveyed`, LOG.x + 16, LOG.y + 46, 12, PALETTE.muted, 'left');
    context.strokeStyle = PALETTE.panelEdge;
    context.beginPath();
    context.moveTo(LOG.x + 16, LOG.y + 56);
    context.lineTo(LOG.x + LOG.width - 16, LOG.y + 56);
    context.stroke();

    if (state.log.length === 0) {
      plainText('No discoveries yet.', LOG.x + 16, LOG.y + 84, 13, PALETTE.dim, 'left');
      plainText('Fly to a planet and press E', LOG.x + 16, LOG.y + 104, 13, PALETTE.dim, 'left');
      plainText('to scan it.', LOG.x + 16, LOG.y + 122, 13, PALETTE.dim, 'left');
    }
    let y = LOG.y + 80;
    for (let index = 0; index < state.log.length; index += 1) {
      const entry = state.log[index];
      const lines = wrapText(entry.text, LOG.width - 32, 13);
      const first = entry.text.split(' — ')[0];
      text(index === 0 ? `> ${first}` : first, LOG.x + 16, y, 13, index === 0 ? PALETTE.logNew : PALETTE.text, 'left');
      y += 18;
      const rest = entry.text.slice(first.length + 3);
      for (const line of wrapText(rest, LOG.width - 32, 13)) {
        plainText(line, LOG.x + 16, y, 13, PALETTE.muted, 'left');
        y += 17;
      }
      y += 8;
      if (y > LOG.y + LOG.height - 20) break;
    }
  }

  function drawObjective(state) {
    const hint = state.nearestSite
      ? `NEXT: ${state.nearestSite.site.name} — ${Math.round(state.nearestSite.distance)} km away`
      : 'All sites surveyed — return to Haven';
    const width = context.measureText(hint).width + 32;
    context.fillStyle = 'rgba(8, 12, 26, 0.8)';
    context.fillRect(12, FIELD.height - 40, width, 28);
    text('> ' + hint, 28, FIELD.height - 21, 14, PALETTE.text, 'left');
  }

  function drawToasts(state) {
    let y = 84;
    for (const toast of state.toasts) {
      const alpha = Math.min(1, toast.life);
      context.globalAlpha = alpha;
      const width = context.measureText(toast.text).width + 28;
      context.fillStyle = 'rgba(8, 12, 26, 0.88)';
      context.fillRect((FIELD.width - width) / 2, y, width, 28);
      text(toast.text, FIELD.width / 2, y + 19, 14, toast.color, 'center');
      context.globalAlpha = 1;
      y += 34;
    }
  }

  function drawFlareBanner(state) {
    if (state.flare === 'warning') {
      const blink = Math.floor(state.elapsed * 4) % 2 === 0;
      text(
        '! SOLAR FLARE INCOMING - SHELTER NEAR A PLANET !',
        FIELD.width / 2, 100, 18,
        blink ? PALETTE.flare : PALETTE.text, 'center',
      );
    } else if (state.flare === 'active') {
      text('SOLAR FLARE - UNSHELTERED HULL TAKING DAMAGE', FIELD.width / 2, 100, 18, PALETTE.flare, 'center');
    }
  }

  function drawRefuelHint(state) {
    if (state.refuelling > 0) {
      const label = `REFUELLING… ${Math.round((state.refuelling / 2) * 100)}%`;
      const width = 260;
      context.fillStyle = 'rgba(8, 12, 26, 0.88)';
      context.fillRect((FIELD.width - width) / 2, FIELD.height - 84, width, 30);
      bar((FIELD.width - width) / 2 + 12, FIELD.height - 74, width - 24, 10, state.refuelling / 2, PALETTE.fuel, '#101828');
      text(label, FIELD.width / 2, FIELD.height - 88, 13, PALETTE.fuel, 'center');
    }
  }

  function drawControlsHint() {
    plainText(
      'WASD / arrows — fly   •   click — set nav target   •   E — scan / dock & refuel   •   P — pause   •   R — restart',
      FIELD.width / 2, FIELD.height - 8, 12, PALETTE.dim, 'center',
    );
  }

  function drawCenterPanel(title, lines, prompt, accent) {
    const height = 120 + lines.length * PANEL.line + 64;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(4, 6, 14, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(x, y, PANEL.width, height);
    text(title, FIELD.width / 2, y + 62, 44, accent ?? PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      plainText(lines[index], FIELD.width / 2, y + 108 + index * PANEL.line, 17, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 34, 18, PALETTE.accent, 'center');
  }

  function drawTitle(state, bestSeconds) {
    drawCenterPanel('STARFALL EXPEDITION', [
      'Survey the Shattered Belt: scan all 8 sites, mind your fuel,',
      'dodge the asteroids — and shelter when the sun flares.',
      bestSeconds === null ? 'No completed survey yet.' : `Best survey: ${formatTime(bestSeconds)}`,
    ], 'Press Space or click to launch', PALETTE.accent);
  }

  function drawPaused() {
    drawCenterPanel('PAUSED', ['The Belt will wait for you.'], 'Press P to resume', PALETTE.text);
  }

  function drawOver(state, bestSeconds, isWin) {
    const title = isWin ? 'SURVEY COMPLETE' : state.outcome === 'stranded' ? 'STRANDED' : 'SHIP DESTROYED';
    const lines = isWin
      ? [
          `All ${SITES_TOTAL} sites surveyed in ${formatTime(state.elapsed)}.`,
          `Minerals recovered: ${state.minerals}  •  Fuel left: ${Math.ceil(state.fuel)}  •  Hull: ${Math.ceil(state.hull)}%`,
          `Solar flares weathered: ${state.flaresSurvived}`,
          bestSeconds === null ? '' : `Best survey: ${formatTime(bestSeconds)}`,
        ]
      : state.outcome === 'stranded'
        ? [
            'Out of fuel, adrift in the dark.',
            `Discoveries logged: ${state.discoveries}/${SITES_TOTAL}  •  Minerals: ${state.minerals}`,
            'Dock at Haven next time before the tank runs dry.',
          ]
        : [
            'The hull gave out among the rocks.',
            `Discoveries logged: ${state.discoveries}/${SITES_TOTAL}  •  Minerals: ${state.minerals}`,
            'The Belt keeps its secrets — for now.',
          ];
    drawCenterPanel(title, lines, 'Press Space or click to fly again', isWin ? PALETTE.logNew : PALETTE.danger);
  }

  /** Paint the interface over the world for the screen the game is on. */
  function draw(state, screen, bestSeconds, muted) {
    if (screen === SCREEN_TITLE) {
      drawTitle(state, bestSeconds);
      return;
    }
    drawHudBar(state, muted);
    drawLogPanel(state);
    drawObjective(state);
    drawToasts(state);
    drawFlareBanner(state);
    drawRefuelHint(state);
    if (screen === SCREEN_PLAY) drawControlsHint();
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) {
      drawOver(state, bestSeconds, state.outcome === 'survey-complete');
    }
  }

  return { draw, formatTime };
}
