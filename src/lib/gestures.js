/**
 * Hand poses from MediaPipe hand landmarks (21 points, x/y in 0..1 of the
 * camera image). Pure functions, so they can be tested without a camera.
 *
 * Landmark numbers: 0 wrist; thumb 1-4; index 5-8; middle 9-12; ring 13-16; pinky 17-20.
 */

const WRIST = 0;
const FINGERS = {
  index: { mcp: 5, pip: 6, tip: 8 },
  middle: { mcp: 9, pip: 10, tip: 12 },
  ring: { mcp: 13, pip: 14, tip: 16 },
  pinky: { mcp: 17, pip: 18, tip: 20 },
};

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Wrist to middle knuckle: the hand's own unit of length, whatever its distance from the camera. */
export const palmSize = (hand) => dist(hand[WRIST], hand[9]);

/** How far apart the thumb and index fingertips are, in palm sizes. */
export const pinchGap = (hand) => dist(hand[4], hand[8]) / palmSize(hand);

/**
 * Which fingers are straight. A finger is straight when its tip is clearly
 * further from the wrist than its middle joint, which works however the hand
 * is turned.
 */
export function fingerStates(hand) {
  const wrist = hand[WRIST];
  const states = {};
  for (const [name, { pip, tip }] of Object.entries(FINGERS)) {
    states[name] = dist(hand[tip], wrist) > dist(hand[pip], wrist) * 1.15;
  }
  // The thumb folds sideways: it is out when its tip is far from the index knuckle.
  states.thumb = dist(hand[4], hand[5]) > palmSize(hand) * 0.42;
  return states;
}

/**
 * The pose of a hand, ignoring pinching (the engine handles that separately).
 * @returns "point" (index up, middle may be up too) | "palm" (all four up) | "fist" | "none"
 */
export function classifyPose(hand) {
  const s = fingerStates(hand);
  const up = ["index", "middle", "ring", "pinky"].filter((f) => s[f]);
  if (up.length === 4) return "palm";
  if (s.index && !s.ring && !s.pinky) return "point";
  if (!s.index && !s.middle) return "fist";
  return "none";
}

/** Middle of the palm: steadier than any fingertip, and there in every pose. */
export function palmCenter(hand) {
  const ids = [0, 5, 9, 13, 17];
  return {
    x: ids.reduce((sum, i) => sum + hand[i].x, 0) / ids.length,
    y: ids.reduce((sum, i) => sum + hand[i].y, 0) / ids.length,
  };
}

/**
 * A swipe through the air, like on a phone: a fast sideways movement of the
 * hand, whatever its shape. Points are mirrored camera coordinates (0..1), so
 * left is the presenter's left.
 *
 * Fast hands blur, and the tracker then loses them for a few frames; the
 * history is kept through those gaps, so a hand last seen on the right and
 * found again on the left still counts as a swipe.
 *
 * push() returns "left" | "right" | null. A swipe back the other way right
 * after one (bringing the hand back) needs to be much longer to count.
 */
export class SwipeDetector {
  constructor({ distance = 0.14, windowMs = 450, speed = 0.75, ratio = 1.4, cooldownMs = 450, backMs = 1100 } = {}) {
    Object.assign(this, { distance, windowMs, speed, ratio, cooldownMs, backMs });
    this.reset();
  }

  push(point, t) {
    this.history = this.history.filter((s) => t - s.t <= this.windowMs);
    if (!point) return null;
    if (t < this.quietUntil) {
      this.history = [];
      return null;
    }
    this.history.push({ x: point.x, y: point.y, t });
    for (const s of this.history) {
      const dx = point.x - s.x;
      const dy = point.y - s.y;
      const dt = (t - s.t) / 1000;
      if (dt <= 0) continue;
      const direction = dx < 0 ? "left" : "right";
      const isBack = this.last && this.last.direction !== direction && t - this.last.t < this.backMs;
      const needed = this.distance * (isBack ? 1.8 : 1);
      if (Math.abs(dx) >= needed && Math.abs(dx) >= this.ratio * Math.abs(dy) && Math.abs(dx) / dt >= this.speed) {
        this.history = [];
        this.quietUntil = t + this.cooldownMs;
        this.last = { direction, t };
        return direction;
      }
    }
    return null;
  }

  reset() {
    this.history = [];
    this.quietUntil = 0;
    this.last = null;
  }
}

/**
 * A pinch: thumb and index tips together, with the index finger reaching out
 * (in a fist the thumb also rests near the index, but the finger is curled in).
 */
export function isPinchShape(hand, gap) {
  const reach = dist(hand[8], hand[WRIST]) > dist(hand[5], hand[WRIST]) * 1.0;
  return reach && pinchGap(hand) < gap;
}

/**
 * Accepts a new pose only after it has been seen for `frames` frames in a row,
 * so one bad frame never changes the tool.
 */
export class PoseFilter {
  constructor(frames = 3) {
    this.frames = frames;
    this.current = "none";
    this.candidate = "none";
    this.count = 0;
  }

  push(pose) {
    if (pose === this.current) {
      this.candidate = pose;
      this.count = 0;
      return this.current;
    }
    this.count = pose === this.candidate ? this.count + 1 : 1;
    this.candidate = pose;
    if (this.count >= this.frames) {
      this.current = pose;
      this.count = 0;
    }
    return this.current;
  }

  reset() {
    this.current = this.candidate = "none";
    this.count = 0;
  }
}

/**
 * Counts how long a pose has been held, for gestures that act on a hold.
 * push() returns progress from 0 to 1, and 1 exactly once per hold; the pose
 * must end before it can fire again.
 */
export class HoldDetector {
  constructor(holdMs) {
    this.holdMs = holdMs;
    this.since = null;
    this.fired = false;
  }

  push(active, t) {
    if (!active) {
      this.since = null;
      this.fired = false;
      return 0;
    }
    this.since ??= t;
    if (this.fired) return 0;
    const progress = Math.min(1, (t - this.since) / this.holdMs);
    if (progress === 1) this.fired = true;
    return progress;
  }

  reset() {
    this.since = null;
    this.fired = false;
  }
}

/**
 * One Euro filter (Casiez et al., CHI 2012): smooths hard when the hand is
 * still, so the pen does not shake, and hardly at all when it moves fast, so
 * the pen does not lag behind.
 */
export class OneEuroFilter {
  constructor({ minCutoff = 1.5, beta = 8, dCutoff = 1 } = {}) {
    Object.assign(this, { minCutoff, beta, dCutoff });
    this.reset();
  }

  static alpha(cutoff, dt) {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }

  /** @param t time in milliseconds */
  push(value, t) {
    if (this.last === null) {
      this.last = { value, t, slope: 0 };
      return value;
    }
    const dt = Math.max(1e-3, (t - this.last.t) / 1000);
    const slope = (value - this.last.value) / dt;
    const a = OneEuroFilter.alpha(this.dCutoff, dt);
    const smoothSlope = this.last.slope + a * (slope - this.last.slope);
    const cutoff = this.minCutoff + this.beta * Math.abs(smoothSlope);
    const smoothed = this.last.value + OneEuroFilter.alpha(cutoff, dt) * (value - this.last.value);
    this.last = { value: smoothed, t, slope: smoothSlope };
    return smoothed;
  }

  reset() {
    this.last = null;
  }
}

/**
 * Map a mirrored point in the camera image to the screen (0..1). The middle
 * part of the camera image covers the whole screen, so the edges can be
 * reached without the hand leaving the frame. `reach` is how much of the
 * camera image is used: smaller means smaller hand movements.
 */
export function toScreen({ x, y }, reach = 0.7) {
  const margin = (1 - reach) / 2;
  const clamp = (v) => Math.min(1, Math.max(0, v));
  return { x: clamp((x - margin) / reach), y: clamp((y - margin) / reach) };
}

/**
 * Tells talking from controlling. People talk with both hands; they control
 * slides with one. So when two hands are seen and both are moving, the
 * presenter is talking and no gesture counts, for a moment after too. A hand
 * that stays still (holding a mic, a clicker or notes) does not count as
 * talking, and the other hand controls as usual.
 *
 * Hands are followed from frame to frame by position, not by MediaPipe's
 * left/right label, which can flip.
 *
 * push(hands, t), hands being lists of 21 landmarks, returns
 *   { hand: the hand to control with, or null, talking: boolean }
 */
export class HandPicker {
  constructor({ windowMs = 400, moving = 0.05, quietMs = 700, match = 0.25 } = {}) {
    Object.assign(this, { windowMs, moving, quietMs, match });
    this.reset();
  }

  push(hands, t) {
    // Follow each hand: match it to the nearest track seen last.
    const free = [...this.tracks];
    const seen = hands.map((landmarks) => {
      const at = palmCenter(landmarks);
      let best = null;
      for (const track of free) {
        const last = track.history.at(-1);
        const d = Math.hypot(at.x - last.x, at.y - last.y);
        if (d <= this.match && (!best || d < best.d)) best = { track, d };
      }
      const track = best?.track ?? { id: this.nextId++, history: [] };
      if (best) free.splice(free.indexOf(best.track), 1);
      track.history = track.history.filter((s) => t - s.t <= this.windowMs);
      track.history.push({ ...at, t });
      track.landmarks = landmarks;
      return track;
    });
    this.tracks = seen;

    const movement = (track) => {
      const xs = track.history.map((s) => s.x);
      const ys = track.history.map((s) => s.y);
      return Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    };

    if (seen.length >= 2 && seen.every((track) => movement(track) >= this.moving)) {
      this.quietUntil = t + this.quietMs;
    }

    // The hand to control with: keep the same one, unless only the other moves.
    let chosen = seen.find((track) => track.id === this.chosen) ?? seen[0] ?? null;
    if (seen.length >= 2) {
      const mover = seen.reduce((a, b) => (movement(b) > movement(a) ? b : a));
      if (movement(chosen) < this.moving && movement(mover) >= this.moving) chosen = mover;
    }
    this.chosen = chosen?.id ?? null;
    return { hand: chosen?.landmarks ?? null, talking: t < this.quietUntil };
  }

  reset() {
    this.tracks = [];
    this.nextId = 0;
    this.chosen = null;
    this.quietUntil = 0;
  }
}
