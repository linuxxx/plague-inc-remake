(function () {
  'use strict';

  const lifetime = 1600;
  const maxTrails = 6;
  const travelFraction = 0.72;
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
    const age = Math.max(0, (time - trail.time) / lifetime);
    const head = reducedMotion ? 1 : Math.min(1, age / travelFraction);
    const lift = Math.min(45, Math.abs(to[0] - from[0]) * style.lift, Math.max(0, Math.min(from[1], to[1]) - 6));
    const alpha = ctx.globalAlpha * strength * (reducedMotion ? 1 : Math.min(1, (1 - age) / 0.24));

    ctx.save();
    ctx.globalAlpha = alpha * 0.35;
    ctx.strokeStyle = style.color;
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
    ctx.fillStyle = style.color;
    ctx.lineWidth = 2;
    drawMarker(ctx, trail.kind, angle, reducedMotion ? 0 : 2 * Math.sin(age * 18 * Math.PI));
    ctx.restore();
  }

  window.GameMapEffects = {
    create() {
      let trails = [];
      return {
        add(kind, fromIdx, toIdx, time) {
          if (!Object.hasOwn(styles, kind) || fromIdx === toIdx || !Number.isFinite(time)) return;
          if (trails.length >= maxTrails) trails.shift();
          trails.push({ kind, fromIdx, toIdx, time });
        },
        draw(ctx, projectIndex, time, width, height, reducedMotion, healthRatio = 1) {
          if (!trails.length) return false;
          trails = trails.filter(trail => time - trail.time < lifetime);
          if (width > 0 && height > 0) {
            const strength = 0.72 + 0.28 * Math.max(0, Math.min(1, healthRatio));
            for (const trail of trails) {
              const from = projectIndex(trail.fromIdx);
              const to = projectIndex(trail.toIdx);
              if (from && to) drawTrail(ctx, trail, from, to, time, reducedMotion, strength);
            }
          }
          return trails.length > 0;
        },
        clear() {
          trails.length = 0;
        },
      };
    },
  };
})();
