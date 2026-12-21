/**
 * Strokes in slide coordinates (0..1), so drawings keep their place when the
 * window is resized. One list of strokes per slide.
 */

/** Draw all strokes onto a canvas sized to the slide. */
export function drawStrokes(ctx, strokes, width, height) {
  ctx.clearRect(0, 0, width, height);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const stroke of strokes) {
    const [first, ...rest] = stroke.points;
    if (!first) continue;
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.width * width;
    ctx.beginPath();
    ctx.moveTo(first.x * width, first.y * height);
    if (!rest.length) ctx.lineTo(first.x * width + 0.1, first.y * height);
    // Curves through the midpoints give smooth lines from few points.
    if (stroke.sharp) {
      for (const p of rest) ctx.lineTo(p.x * width, p.y * height);
      ctx.stroke();
      continue;
    }
    for (let i = 0; i < rest.length; i++) {
      const p = rest[i];
      const next = rest[i + 1];
      if (next) {
        ctx.quadraticCurveTo(p.x * width, p.y * height, ((p.x + next.x) / 2) * width, ((p.y + next.y) / 2) * height);
      } else {
        ctx.lineTo(p.x * width, p.y * height);
      }
    }
    ctx.stroke();
  }
}

/** Add a point to a stroke unless it is too close to the last one. */
export function extend(stroke, point, minStep = 0.003) {
  const last = stroke.points.at(-1);
  if (last && Math.hypot(point.x - last.x, point.y - last.y) < minStep) return stroke;
  return { ...stroke, points: [...stroke.points, point] };
}
