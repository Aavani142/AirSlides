import {
  classifyPose,
  HoldDetector,
  isPinchShape,
  OneEuroFilter,
  palmCenter,
  PoseFilter,
  SwipeDetector,
  toScreen,
} from "./gestures.js";

/**
 * Turns hand landmarks, frame by frame, into presentation actions.
 *
 *   swipe ............ fast wave left: next slide; right: previous (any hand shape)
 *   point (index up) . laser pointer, and aims the pen
 *   pinch ............ draw while pinched
 *   open palm, still . hold to clear the drawings
 *   fist ............. rest
 *
 * People talk with their hands. When both hands are moving, the presenter is
 * talking, not controlling: the caller passes { talking: true } and nothing
 * happens (see HandPicker). Paused, nothing happens either.
 *
 * push() returns a list of events:
 *   { type: "pointer", x, y, mode: "laser" | "pen" | "idle" }  or  { type: "pointer", hidden: true }
 *   { type: "stroke-start", x, y } / { type: "stroke-point", x, y } / { type: "stroke-end" }
 *   { type: "hold", action: "clear", progress, x, y }   (progress 0 ends a hold)
 *   { type: "slide", direction: "next" | "previous" }
 *   { type: "clear" }
 *   { type: "pose", pose }, { type: "hand", seen } and { type: "control", on }   when they change
 */

export const ENGINE_DEFAULTS = {
  /** Share of the camera image mapped to the whole screen. */
  reach: 0.7,
  /** Frames a pose must be seen before it counts. */
  poseFrames: 3,
  /** Pinch closes below this gap and opens above the second (palm sizes). */
  pinchClose: 0.32,
  pinchOpen: 0.5,
  /** Frames a pinch change must be seen before it counts. */
  pinchFrames: 2,
  /**
   * A pinch that opens for less than this and closes again nearby carries on
   * the same line, so a flicker in tracking does not break it in two.
   */
  bridgeMs: 220,
  bridgeDistance: 0.06,
  /** Swipe left goes to the next slide, as on a phone; true swaps that. */
  reverseSwipe: false,
  /** How long to hold an open palm still to clear. */
  clearHoldMs: 1200,
  /**
   * Stroke points are held back by this many frames, and dropped when the
   * pinch opens: the fingers move apart before the pinch is seen to open,
   * which would otherwise leave a hook at the end of every line.
   */
  tailFrames: 2,
  /** Ignore every gesture, for questions and chat. */
  paused: false,
};

/** Pointer smoothing: light for the laser, heavier for the pen, where steadiness beats speed. */
const LASER_SMOOTHING = { minCutoff: 1.5, beta: 8 };
const PEN_SMOOTHING = { minCutoff: 0.6, beta: 3 };

export class GestureEngine {
  constructor(options = {}) {
    this.options = { ...ENGINE_DEFAULTS, ...options };
    this.poses = new PoseFilter(this.options.poseFrames);
    this.clearHold = new HoldDetector(this.options.clearHoldMs);
    this.swipes = new SwipeDetector();
    this.fx = new OneEuroFilter(LASER_SMOOTHING);
    this.fy = new OneEuroFilter(LASER_SMOOTHING);
    this.pinched = false;
    this.pinchCount = 0;
    this.drawing = false;
    this.lifted = null; // { t, point } while a pinch has opened but may close again
    this.pending = [];
    this.holding = false;
    this.palmAnchor = null;
    this.shown = { pose: null, hand: null, control: null };
  }

  setOptions(options) {
    Object.assign(this.options, options);
    this.clearHold.holdMs = this.options.clearHoldMs;
  }

  /**
   * @param hand 21 landmarks, or null when no hand is seen
   * @param t time in ms
   * @param talking true when the presenter is talking with both hands: no gestures
   */
  push(hand, t, { talking = false } = {}) {
    const events = [];
    const o = this.options;

    const control = !o.paused && !talking;
    if (!hand || !control) {
      // The swipe history is kept while the hand is lost: fast swipes blur it away.
      if (control) this.swipes.push(null, t);
      else this.swipes.reset();
      if (!control || !this.lifted || t - this.lifted.t > o.bridgeMs) this.#endStroke(events);
      this.#endHold(events);
      this.poses.reset();
      this.pinched = false;
      this.pinchCount = 0;
      this.fx.reset();
      this.fy.reset();
      this.clearHold.reset();
      this.palmAnchor = null;
      events.push({ type: "pointer", hidden: true });
      this.#report(events, "none", Boolean(hand), control);
      return events;
    }

    // Pinch, with hysteresis and its own short confirmation.
    const wantPinch = isPinchShape(hand, this.pinched ? o.pinchOpen : o.pinchClose);
    this.pinchCount = wantPinch !== this.pinched ? this.pinchCount + 1 : 0;
    if (this.pinchCount >= o.pinchFrames) {
      this.pinched = wantPinch;
      this.pinchCount = 0;
    }
    const pose = this.pinched ? "pinch" : this.poses.push(classifyPose(hand));

    // Swipes: any hand shape, but never while drawing.
    const palm = palmCenter(hand);
    const swipe =
      pose === "pinch" || this.drawing
        ? this.swipes.push(null, t)
        : this.swipes.push({ x: 1 - palm.x, y: palm.y }, t);
    if (swipe) {
      const next = (swipe === "left") !== o.reverseSwipe;
      events.push({ type: "slide", direction: next ? "next" : "previous" });
      this.clearHold.reset();
      this.palmAnchor = null;
    }

    // Pen at the meeting point of thumb and index; otherwise the index tip.
    const raw =
      pose === "pinch" ? { x: (hand[4].x + hand[8].x) / 2, y: (hand[4].y + hand[8].y) / 2 } : hand[8];
    const smoothing = pose === "pinch" ? PEN_SMOOTHING : LASER_SMOOTHING;
    Object.assign(this.fx, smoothing);
    Object.assign(this.fy, smoothing);
    const screen = toScreen({ x: 1 - raw.x, y: raw.y }, o.reach);
    const point = { x: this.fx.push(screen.x, t), y: this.fy.push(screen.y, t) };

    // Drawing.
    if (pose === "pinch") {
      const resume =
        this.lifted &&
        t - this.lifted.t <= o.bridgeMs &&
        Math.hypot(point.x - this.lifted.point.x, point.y - this.lifted.point.y) <= o.bridgeDistance;
      if (this.lifted && !resume) this.#endStroke(events);
      this.lifted = null;
      if (!this.drawing) {
        this.drawing = true;
        this.pending = [];
        events.push({ type: "stroke-start", ...point });
      } else {
        this.pending.push(point);
        while (this.pending.length > o.tailFrames) {
          events.push({ type: "stroke-point", ...this.pending.shift() });
        }
      }
    } else if (this.drawing) {
      if (!this.lifted) {
        // The pen has lifted, perhaps only for a moment: drop the tail and wait.
        this.lifted = { t, point: this.pending[0] ?? point };
        this.pending = [];
      } else if (t - this.lifted.t > o.bridgeMs) {
        this.#endStroke(events);
      }
    }

    // Clear: an open palm held still. Moving it (or swiping) starts over.
    if (pose === "palm" && !swipe) {
      this.palmAnchor ??= palm;
      if (Math.hypot(palm.x - this.palmAnchor.x, palm.y - this.palmAnchor.y) > 0.06) {
        this.palmAnchor = palm;
        this.clearHold.reset();
      }
    } else {
      this.palmAnchor = null;
    }
    const progress = this.clearHold.push(pose === "palm" && !swipe, t);
    if (progress > 0 && progress < 1) {
      this.holding = true;
      events.push({ type: "hold", action: "clear", progress, ...point });
    } else {
      this.#endHold(events);
    }
    if (progress === 1) events.push({ type: "clear" });

    const mode = { pinch: "pen", point: "laser" }[pose] ?? "idle";
    events.push({ type: "pointer", mode, ...point });
    this.#report(events, pose, true, true);
    return events;
  }

  #endStroke(events) {
    this.lifted = null;
    if (!this.drawing) return;
    this.drawing = false;
    this.pending = []; // the tail: dropped, see tailFrames
    events.push({ type: "stroke-end" });
  }

  #endHold(events) {
    if (!this.holding) return;
    events.push({ type: "hold", action: "clear", progress: 0 });
    this.holding = false;
  }

  #report(events, pose, seen, control) {
    if (pose !== this.shown.pose) events.push({ type: "pose", pose });
    if (seen !== this.shown.hand) events.push({ type: "hand", seen });
    if (control !== this.shown.control) events.push({ type: "control", on: control });
    this.shown = { pose, hand: seen, control };
  }
}
