(function () {
  'use strict';

  const lifetime = 1600;
  const maxTrails = 6;
  const pulseLifetime = 1800;
  const maxPulses = 10;
  const pulseInterval = 900;
  const travelFraction = 0.72;
  const pathwayColors = {
    air: '#d5beff', water: '#76e6ff', livestock: '#ffc97d',
    rodent: '#e4ba8c', insect: '#b6f17e', blood: '#ff8d9d', contact: '#f6e7a5',
  };
  const styles = {
    land: { color: '#ffcf80', dash: [1, 5], lift: 0.06 },
    water: { color: '#76e6ff', dash: [7, 4, 2, 4], lift: 0.10 },
    air: { color: '#d5beff', dash: [], lift: 0.26 },
    bird: { color: '#a0ffc5', dash: [3, 6], lift: 0.26 },
  };

  function pointOnTrail(from, to, lift, t) {
    return [
      from[0] + (to[0] - from[0]) * t,
      from[1] + (to[1] - from[1]) * t - 4 * lift * t * (1 - t),
    ];
  }

  function strokeTrail(ctx, from, to, lift, start, end) {
    const origin = pointOnTrail(from, to, lift, start);
    const destination = pointOnTrail(from, to, lift, end);
    const middle = pointOnTrail(from, to, lift, (start + end) / 2);
    ctx.beginPath();
    ctx.moveTo(origin[0], origin[1]);
    ctx.quadraticCurveTo(
      2 * middle[0] - (origin[0] + destination[0]) / 2,
      2 * middle[1] - (origin[1] + destination[1]) / 2,
      destination[0], destination[1],
    );
    ctx.stroke();
  }

  function drawMarker(ctx, kind, angle, flap) {
    ctx.beginPath();
    if (kind === 'land') {
      ctx.moveTo(-4, 0);
      ctx.lineTo(0, -4);
      ctx.lineTo(4, 0);
      ctx.lineTo(0, 4);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'water') {
      ctx.moveTo(-5, 0);
      ctx.lineTo(5, 0);
      ctx.lineTo(3, 3);
      ctx.lineTo(-3, 3);
      ctx.closePath();
      ctx.fill();
      ctx.moveTo(-6, 5);
      ctx.quadraticCurveTo(-3, 3, 0, 5);
      ctx.quadraticCurveTo(3, 7, 6, 5);
      ctx.stroke();
    } else if (kind === 'air') {
      ctx.rotate(angle);
      ctx.moveTo(-5, -4);
      ctx.lineTo(6, 0);
      ctx.lineTo(-5, 4);
      ctx.lineTo(-2, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.moveTo(-7, -2 - flap);
      ctx.quadraticCurveTo(-3, -4 - flap, 0, 1);
      ctx.quadraticCurveTo(3, -4 - flap, 7, -2 - flap);
      ctx.stroke();
    }
  }

  function drawTrail(ctx, trail, from, to, time, reducedMotion, strength) {
    const style = styles[trail.kind];
    const color = pathwayColors[trail.pathway] || style.color;
    const age = Math.max(0, (time - trail.time) / lifetime);
    const head = reducedMotion ? 1 : Math.min(1, age / travelFraction);
    const lift = Math.min(45, Math.abs(to[0] - from[0]) * style.lift, Math.max(0, Math.min(from[1], to[1]) - 6));
    const alpha = ctx.globalAlpha * strength * (reducedMotion ? 1 : Math.min(1, (1 - age) / 0.24));

    ctx.save();
    ctx.globalAlpha = alpha * 0.35;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash(style.dash);
    strokeTrail(ctx, from, to, lift, 0, 1);

    ctx.globalAlpha = alpha;
    ctx.lineWidth = 2.5;
    strokeTrail(ctx, from, to, lift, Math.max(0, head - 0.28), head);
    ctx.setLineDash([]);

    const point = pointOnTrail(from, to, lift, head);
    if (head === 1) {
      const arrival = reducedMotion ? 0 : (age - travelFraction) / (1 - travelFraction);
      ctx.beginPath();
      ctx.arc(point[0], point[1], 6 + 9 * arrival, 0, 2 * Math.PI);
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    const angle = Math.atan2(to[1] - from[1] - 4 * lift * (1 - 2 * head), to[0] - from[0]);
    ctx.translate(point[0], point[1]);
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    drawMarker(ctx, trail.kind, angle, reducedMotion ? 0 : 2 * Math.sin(age * 18 * Math.PI));
    ctx.restore();
  }

  function circle(ctx, x, y, radius, filled) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    if (filled) ctx.fill(); else ctx.stroke();
  }

  function paw(ctx, x, y) {
    circle(ctx, x, y + 2, 2.3, true);
    circle(ctx, x - 3, y - 1, 1.15, true);
    circle(ctx, x, y - 3, 1.15, true);
    circle(ctx, x + 3, y - 1, 1.15, true);
  }

  function drawPulse(ctx, pulse, point, time, reducedMotion, strength) {
    const age = Math.max(0, Math.min(1, (time - pulse.time) / pulseLifetime));
    const phase = reducedMotion ? 0.5 : age;
    const radius = 8 + phase * 15;
    const fade = reducedMotion ? 0.76 : Math.min(1, (1 - age) * 4);
    ctx.save();
    ctx.translate(point[0], point[1]);
    ctx.globalAlpha *= strength * fade * 0.82;
    ctx.strokeStyle = pathwayColors[pulse.pathway];
    ctx.fillStyle = pathwayColors[pulse.pathway];
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([]);

    if (pulse.pathway === 'air') {
      // Dispersed particles distinguish local airborne activity from a flight.
      for (let i = 0; i < 7; i++) {
        const angle = i * Math.PI * 2 / 7 + 0.35;
        const spread = radius * (i % 2 ? 0.65 : 1);
        circle(ctx, Math.cos(angle) * spread, Math.sin(angle) * spread, 1.6 + i % 2 * 0.4, true);
      }
    } else if (pulse.pathway === 'water') {
      circle(ctx, 0, 0, radius, false);
      circle(ctx, 0, 0, Math.max(3, radius - 7), false);
      ctx.beginPath();
      ctx.moveTo(-5, 0);
      ctx.quadraticCurveTo(-2, -3, 1, 0);
      ctx.quadraticCurveTo(4, 3, 7, 0);
      ctx.stroke();
    } else if (pulse.pathway === 'livestock') {
      paw(ctx, -radius * 0.45, 3);
      paw(ctx, radius * 0.45, -4);
    } else if (pulse.pathway === 'rodent') {
      ctx.setLineDash([1, 4]);
      ctx.beginPath();
      ctx.moveTo(-radius, 5);
      ctx.quadraticCurveTo(-4, -9, radius - 4, -1);
      ctx.stroke();
      ctx.setLineDash([]);
      circle(ctx, radius - 4, -1, 3, true);
      circle(ctx, radius - 6, -4, 1.7, true);
      circle(ctx, radius - 2, -4, 1.7, true);
    } else if (pulse.pathway === 'insect') {
      for (let i = 0; i < 3; i++) {
        const angle = i * Math.PI * 2 / 3 + (reducedMotion ? 0 : phase * 1.8);
        const x = Math.cos(angle) * radius * 0.65;
        const y = Math.sin(angle) * radius * 0.65;
        circle(ctx, x, y, 1.4, true);
        ctx.beginPath();
        ctx.moveTo(x - 4, y - 3);
        ctx.lineTo(x, y);
        ctx.lineTo(x + 4, y - 3);
        ctx.stroke();
      }
    } else if (pulse.pathway === 'blood') {
      const drop = 6 + phase * 2;
      ctx.beginPath();
      ctx.moveTo(0, -drop);
      ctx.quadraticCurveTo(-drop * 1.5, drop * 0.5, 0, drop);
      ctx.quadraticCurveTo(drop * 1.5, drop * 0.5, 0, -drop);
      ctx.stroke();
      circle(ctx, 0, 1, 1.5, true);
    } else if (pulse.pathway === 'contact') {
      ctx.beginPath();
      ctx.moveTo(-radius * 0.6, 4);
      ctx.lineTo(0, -5);
      ctx.lineTo(radius * 0.6, 4);
      ctx.stroke();
      circle(ctx, -radius * 0.6, 4, 2.5, true);
      circle(ctx, 0, -5, 2.5, true);
      circle(ctx, radius * 0.6, 4, 2.5, true);
    }
    ctx.restore();
  }

  window.GameMapEffects = {
    create() {
      let trails = [];
      let pulses = [];
      return {
        add(kind, fromIdx, toIdx, time, pathway) {
          if (!Object.hasOwn(styles, kind) || !Number.isInteger(fromIdx) || !Number.isInteger(toIdx)
              || fromIdx < 0 || toIdx < 0 || fromIdx === toIdx || !Number.isFinite(time)) return false;
          if (trails.length >= maxTrails) trails.shift();
          trails.push({ kind, fromIdx, toIdx, time, pathway });
          return true;
        },
        pulse(pathway, countryIdx, time) {
          if (!Object.hasOwn(pathwayColors, pathway) || !Number.isInteger(countryIdx)
              || countryIdx < 0 || !Number.isFinite(time)) return false;
          const previous = pulses.find(pulse => pulse.pathway === pathway && pulse.countryIdx === countryIdx);
          if (previous) {
            // One animation per country/pathway, refreshed at most once per interval.
            if (time - previous.time < pulseInterval) return false;
            previous.time = time;
            return true;
          }
          if (pulses.length >= maxPulses) pulses.shift();
          pulses.push({ pathway, countryIdx, time });
          return true;
        },
        draw(ctx, projectIndex, time, width, height, reducedMotion, healthRatio = 1) {
          if (!trails.length && !pulses.length) return false;
          trails = trails.filter(trail => time - trail.time < lifetime);
          pulses = pulses.filter(pulse => time - pulse.time < pulseLifetime);
          if (width > 0 && height > 0) {
            const strength = 0.72 + 0.28 * Math.max(0, Math.min(1, healthRatio));
            for (const pulse of pulses) {
              const point = projectIndex(pulse.countryIdx);
              if (point) drawPulse(ctx, pulse, point, time, reducedMotion, strength);
            }
            for (const trail of trails) {
              const from = projectIndex(trail.fromIdx);
              const to = projectIndex(trail.toIdx);
              if (from && to) drawTrail(ctx, trail, from, to, time, reducedMotion, strength);
            }
          }
          return trails.length > 0 || pulses.length > 0;
        },
        clear() {
          trails.length = 0;
          pulses.length = 0;
        },
      };
    },
  };
})();
