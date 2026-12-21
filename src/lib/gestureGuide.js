/**
 * The gestures, as shown to people. Order: the ones used most first.
 * `does` is the short label under the icon; `action` the full sentence.
 */
export const GESTURE_GUIDE = [
  { pose: "swipe", icon: "swipe", name: "Swipe", does: "next, back", action: "Wave left for the next slide, right to go back" },
  { pose: "point", icon: "point", name: "Point", does: "laser", action: "One finger up shows a laser dot" },
  { pose: "pinch", icon: "pinch", name: "Pinch", does: "draw", action: "Pinch and move to draw. Shapes come out clean" },
  { pose: "palm", icon: "palm", name: "Palm", does: "hold to clear", action: "Hold an open hand still to clear the drawings" },
  { pose: "fist", icon: "fist", name: "Fist", does: "rest", action: "A fist does nothing: rest your hand" },
];

/** Pen inks: the colours of real pens and pencils, so they sit well on paper and on slides. */
export const PEN_COLORS = [
  { name: "Black ink", value: "#111111" },
  { name: "Red pencil", value: "#C4402B" },
  { name: "Blue ink", value: "#2B4DA8" },
  { name: "Green ink", value: "#2F7550" },
  { name: "Ochre", value: "#C98A12" },
];
