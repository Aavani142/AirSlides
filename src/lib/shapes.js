/**
 * Turns a rough stroke drawn in the air into what was meant: a straight line,
 * a circle or ellipse, a box, or (failing those) the same line, smoothed.
 * Underlining, circling and boxing are most of what presenters draw, and
 * nobody can draw them neatly with a hand in the air.
 *
 * Points are slide coordinates (0..1 of width and height). `aspect` is the
 * slide's width / height, so shapes are judged as they look, not as stored.
 *
 * @returns {{ shape: "line" | "ellipse" | "box" | "free", points, sharp }}
 *          `sharp`: draw straight segments (corners), not curves
 */
export function tidyStroke(points, aspect = 16 / 9) {
  if (points.length < 3) return { shape: "free", points, sharp: false };
  const p = points.map(({ x, y }) => ({ x: x * aspect, y }));
  const back = (q) => q.map(({ x, y }) => ({ x: x / aspect, y }));

  const first = p[0];
  const last = p.at(-1);
  const pathLength = p.slice(1).reduce((sum, q, i) => sum + Math.hypot(q.x - p[i].x, q.y - p[i].y), 0);
  const xs = p.map((q) => q.x);
  const ys = p.map((q) => q.y);
  const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  const w = box.x1 - box.x0;
  const h = box.y1 - box.y0;
  const size = Math.max(w, h);

  if (pathLength < 0.02) return { shape: "free", points, sharp: false }; // a dot

  // Straight line: every point close to the line between the ends.
  const chord = Math.hypot(last.x - first.x, last.y - first.y);
  if (chord > 0.04 && pathLength < chord * 1.25) {
    const worst = Math.max(...p.map((q) => distanceToLine(q, first, last)));
    if (worst < Math.max(0.012, chord * 0.08)) {
      return { shape: "line", points: back(straighten(first, last)), sharp: true };
    }
  }

  // Closed shapes: the end comes back near the start, and it goes round.
  const gap = Math.hypot(last.x - first.x, last.y - first.y);
  const closed = gap < size * 0.35 && pathLength > size * 2.2 && Math.min(w, h) > 0.03;
  if (closed) {
    // A box has points near its corners; an ellipse stays well away from them.
    const corners = [
      { x: box.x0, y: box.y0 },
      { x: box.x1, y: box.y0 },
      { x: box.x1, y: box.y1 },
      { x: box.x0, y: box.y1 },
    ];
    const cornerMiss =
      corners.reduce((sum, c) => sum + Math.min(...p.map((q) => Math.hypot(q.x - c.x, q.y - c.y))), 0) /
      4 /
      Math.min(w, h);
    if (cornerMiss < 0.13) {
      const { x0, x1, y0, y1 } = box;
      return {
        shape: "box",
        points: back([
          { x: x0, y: y0 },
          { x: x1, y: y0 },
          { x: x1, y: y1 },
          { x: x0, y: y1 },
          { x: x0, y: y0 },
        ]),
        sharp: true,
      };
    }
    const cx = (box.x0 + box.x1) / 2;
    const cy = (box.y0 + box.y1) / 2;
    let rx = w / 2;
    let ry = h / 2;
    const miss =
      p.reduce((sum, q) => sum + Math.abs(Math.hypot((q.x - cx) / rx, (q.y - cy) / ry) - 1), 0) / p.length;
    if (miss < 0.22) {
      // Nearly round: make it a true circle.
      if (Math.max(rx, ry) / Math.min(rx, ry) < 1.25) rx = ry = (rx + ry) / 2;
      const ring = Array.from({ length: 65 }, (_, i) => {
        const a = (i / 64) * Math.PI * 2;
        return { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) };
      });
      return { shape: "ellipse", points: back(ring), sharp: false };
    }
  }

  return { shape: "free", points: back(smooth(p)), sharp: false };
}

function distanceToLine(q, a, b) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  return Math.abs((b.x - a.x) * (a.y - q.y) - (a.x - q.x) * (b.y - a.y)) / len;
}

/** Lines within 7 degrees of level or upright are made exactly so: underlines. */
function straighten(a, b) {
  const angle = Math.abs(Math.atan2(b.y - a.y, b.x - a.x) * (180 / Math.PI));
  if (angle < 7 || angle > 173) {
    const y = (a.y + b.y) / 2;
    return [{ x: a.x, y }, { x: b.x, y }];
  }
  if (Math.abs(angle - 90) < 7) {
    const x = (a.x + b.x) / 2;
    return [{ x, y: a.y }, { x, y: b.y }];
  }
  return [a, b];
}

/** Moving average over 5 points, ends kept: takes the shake out of free drawing. */
function smooth(p) {
  return p.map((q, i) => {
    if (i === 0 || i === p.length - 1) return q;
    const near = p.slice(Math.max(0, i - 2), i + 3);
    return {
      x: near.reduce((sum, n) => sum + n.x, 0) / near.length,
      y: near.reduce((sum, n) => sum + n.y, 0) / near.length,
    };
  });
}
