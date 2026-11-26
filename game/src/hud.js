// Ridge Runner — the HUD: a 2D canvas painted over the 3D view. Compass
// strip, speed and altitude tapes, an artificial horizon, throttle and fuel
// bars, score and rings, a reticle and an arrow to the next ring. The
// instruments glow (shadowBlur) so they read as lit, not drawn.
import { FUEL, RING_COUNT } from './config.js';
import { clamp, lerp } from './random.js';

const COMPASS_POINTS = [
  [0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'],
  [180, 'S'], [225, 'SW'], [270, 'W'], [315, 'NW'],
];

export function createHud(canvas) {
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let deviceRatio = 1;

  function resize() {
    deviceRatio = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * deviceRatio);
    canvas.height = Math.round(height * deviceRatio);
    ctx.setTransform(deviceRatio, 0, 0, deviceRatio, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function panel(x, y, w, h, alpha) {
    ctx.fillStyle = `rgba(8, 18, 28, ${alpha})`;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 220, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function glowText(text, x, y, font, colour) {
    ctx.font = font;
    ctx.fillStyle = colour;
    ctx.shadowColor = colour;
    ctx.shadowBlur = 12;
    ctx.fillText(text, x, y);
    ctx.shadowBlur = 0;
  }

  function compass(headingDeg) {
    const w = 460;
    const x0 = (width - w) / 2;
    const y = 14;
    panel(x0, y, w, 44, 0.55);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y, w, 44);
    ctx.clip();
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Ticks every 10 degrees, labels every 45.
    for (let d = -60; d <= 420; d += 10) {
      const deg = ((d % 360) + 360) % 360;
      let offset = d - headingDeg;
      while (offset > 180) offset -= 360;
      while (offset < -180) offset += 360;
      const x = x0 + w / 2 + offset * 2.1;
      if (x < x0 - 20 || x > x0 + w + 20) continue;
      const major = deg % 45 === 0;
      ctx.strokeStyle = major ? '#aee6ff' : 'rgba(174, 230, 255, 0.45)';
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x, y + (major ? 8 : 16));
      ctx.lineTo(x, y + 30);
      ctx.stroke();
      const point = COMPASS_POINTS.find(([p]) => p === deg);
      if (point) {
        ctx.fillStyle = '#eaf7ff';
        ctx.fillText(point[1], x, y + 38);
      } else if (deg % 30 === 0) {
        ctx.fillStyle = 'rgba(234, 247, 255, 0.75)';
        ctx.fillText(String(deg).padStart(3, '0'), x, y + 38);
      }
    }
    ctx.restore();
    // Centre caret and the digital heading.
    ctx.fillStyle = '#ffb020';
    ctx.beginPath();
    ctx.moveTo(x0 + w / 2, y + 2);
    ctx.lineTo(x0 + w / 2 - 7, y + 12);
    ctx.lineTo(x0 + w / 2 + 7, y + 12);
    ctx.closePath();
    ctx.fill();
    glowText(`${Math.round(headingDeg)}°`, x0 + w / 2, y + 56, '700 15px system-ui, sans-serif', '#ffb020');
  }

  /** A vertical tape: the value scrolls, the current value sits in a box. */
  function tape(x, y, h, value, step, unit, format) {
    const w = 74;
    panel(x, y, w, h, 0.55);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const mid = y + h / 2;
    const perPixel = step / 26;
    for (let v = Math.floor((value - (h / 2) * perPixel) / step) * step; v < value + (h / 2) * perPixel + step; v += step) {
      const yy = mid - (v - value) / perPixel;
      const major = v % (step * 5) === 0;
      ctx.strokeStyle = major ? '#aee6ff' : 'rgba(174, 230, 255, 0.4)';
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x + w - (major ? 18 : 10), yy);
      ctx.lineTo(x + w, yy);
      ctx.stroke();
      if (major) {
        ctx.fillStyle = '#eaf7ff';
        ctx.fillText(format(v), x + 6, yy);
      }
    }
    ctx.restore();
    panel(x - 4, mid - 15, w + 8, 30, 0.85);
    glowText(format(value), x + 8, mid + 1, '700 16px system-ui, sans-serif', '#ffffff');
    ctx.fillStyle = '#8fb8cc';
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(unit, x + w / 2, y + h - 12);
  }

  function attitude(pitch, bank, size) {
    const cx = 92;
    const cy = height - 92;
    const r = size / 2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-bank);
    // Nose up moves the horizon line down on the dial, showing more sky.
    const pitchPx = clamp(-pitch, -0.6, 0.6) * r * 1.6;
    // Sky above the horizon line, ground below it.
    ctx.fillStyle = '#2f7fc4';
    ctx.fillRect(-r, -r - pitchPx, r * 2, r + pitchPx);
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(-r, -pitchPx, r * 2, r + pitchPx);
    ctx.strokeStyle = '#eaf7ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r, -pitchPx);
    ctx.lineTo(r, -pitchPx);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(234, 247, 255, 0.6)';
    ctx.lineWidth = 1;
    for (const p of [-0.3, -0.15, 0.15, 0.3]) {
      const yy = -pitchPx - p * r * 1.6;
      ctx.beginPath();
      ctx.moveTo(-18, yy);
      ctx.lineTo(18, yy);
      ctx.stroke();
    }
    ctx.restore();
    // Fixed wings and the bezel.
    ctx.strokeStyle = '#ffb020';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - r + 8, cy);
    ctx.lineTo(cx - 14, cy);
    ctx.moveTo(cx + 14, cy);
    ctx.lineTo(cx + r - 8, cy);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120, 220, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#eaf7ff';
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ATTITUDE', cx, cy + r + 14);
  }

  function bars(throttle, fuel, mode) {
    const x = width - 196;
    const y = height - 108;
    panel(x, y, 176, 88, 0.55);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillStyle = '#8fb8cc';
    ctx.fillText('THR', x + 10, y + 20);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x + 52, y + 12, 112, 14);
    ctx.fillStyle = '#37c8ff';
    ctx.fillRect(x + 52, y + 12, 112 * clamp(throttle, 0, 1), 14);
    ctx.fillStyle = '#8fb8cc';
    ctx.fillText('FUEL', x + 10, y + 48);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x + 52, y + 40, 112, 14);
    const low = mode === 'ring' && fuel < 25;
    ctx.fillStyle = low ? (Math.floor(performance.now() / 300) % 2 === 0 ? '#ff453a' : '#ffb020') : '#37e08a';
    ctx.fillRect(x + 52, y + 40, 112 * clamp(fuel / 100, 0, 1), 14);
    ctx.fillStyle = '#eaf7ff';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(`${Math.round(fuel)}%`, x + 52, y + 70);
  }

  function topLeft(score, ringsPassed, time, best) {
    panel(14, 14, 218, 84, 0.55);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    glowText(`SCORE ${score}`, 28, 34, '700 20px system-ui, sans-serif', '#ffffff');
    ctx.fillStyle = '#aee6ff';
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillText(`RINGS  ${ringsPassed}/${RING_COUNT}`, 28, 60);
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60).toString().padStart(2, '0');
    ctx.fillText(`TIME  ${minutes}:${seconds}`, 28, 82);
    if (best > 0) {
      ctx.fillStyle = '#8fb8cc';
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.fillText(`BEST ${best}`, 150, 60);
    }
  }

  function reticleAndArrow(nextRingPos, camera, flightState) {
    // Centre reticle.
    ctx.strokeStyle = 'rgba(234, 247, 255, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(width / 2 - 22, height / 2);
    ctx.lineTo(width / 2 - 8, height / 2);
    ctx.moveTo(width / 2 + 8, height / 2);
    ctx.lineTo(width / 2 + 22, height / 2);
    ctx.moveTo(width / 2, height / 2 - 22);
    ctx.lineTo(width / 2, height / 2 - 8);
    ctx.moveTo(width / 2, height / 2 + 8);
    ctx.lineTo(width / 2, height / 2 + 22);
    ctx.stroke();
    if (!nextRingPos) return;
    // Project the next ring: an on-screen diamond, or an edge arrow when off-screen.
    const v = nextRingPos.clone().project(camera);
    const behind = v.z > 1;
    let sx = (v.x * 0.5 + 0.5) * width;
    let sy = (-v.y * 0.5 + 0.5) * height;
    const dist = Math.round(flightState.pos.distanceTo(nextRingPos));
    if (behind || sx < 40 || sx > width - 40 || sy < 80 || sy > height - 140) {
      // Off-screen: clamp to the edge and point that way.
      const cx = width / 2;
      const cy = height / 2;
      const angle = behind ? Math.atan2(-(sy - cy), sx - cx) + Math.PI : Math.atan2(sy - cy, sx - cx);
      sx = clamp(cx + Math.cos(angle) * (width / 2 - 110), 60, width - 110);
      sy = clamp(cy + Math.sin(angle) * (height / 2 - 120), 100, height - 170);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(angle);
      ctx.fillStyle = '#37e08a';
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(-10, -11);
      ctx.lineTo(-10, 11);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#37e08a';
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${dist}m`, sx, sy + 26);
      return;
    }
    ctx.strokeStyle = '#37e08a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 16);
    ctx.lineTo(sx + 16, sy);
    ctx.lineTo(sx, sy + 16);
    ctx.lineTo(sx - 16, sy);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#37e08a';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${dist}m`, sx, sy + 30);
  }

  function draw(state, headingDeg, camera, nextRingPos, message) {
    ctx.clearRect(0, 0, width, height);
    compass(headingDeg);
    topLeft(state.score, state.ringsPassed, state.time, state.best ?? 0);
    const speedKnots = Math.round(state.speed * 1.944);
    const altitudeFeet = Math.round((state.pos.y - 42) * 3.281);
    tape(14, height / 2 - 130, 260, speedKnots, 10, 'KTS', (v) => String(Math.round(v)));
    tape(width - 88, height / 2 - 130, 260, altitudeFeet, 100, 'FT', (v) => String(Math.round(v)));
    attitude(state.pitch, state.bank, 120);
    bars(state.throttle, state.fuel, state.mode);
    reticleAndArrow(nextRingPos, camera, state);
    if (message && state.time < state.messageUntil) {
      ctx.textAlign = 'center';
      glowText(message, width / 2, 112, '700 22px system-ui, sans-serif', '#ffe9a8');
    }
    // Throttle and speed hints at low speed.
    if (state.status === 'flying' && state.speed < 18) {
      ctx.textAlign = 'center';
      glowText('THROTTLE UP — Shift', width / 2, height - 130, '700 18px system-ui, sans-serif', '#ffb020');
    }
  }

  return { draw, resize };
}
