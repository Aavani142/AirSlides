/**
 * Hand-drawn pieces. Lines are drawn a little off, some twice, as a pen
 * sketch would be, and the #ink filter roughens every edge it is applied to.
 */

/** Put once in the page: filters that make lines look drawn with a pen. */
export function InkFilters() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false">
      <defs>
        <filter id="ink" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="1" seed="3" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="3.5" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <filter id="ink-soft" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="1" seed="8" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="2" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
    </svg>
  );
}

/** A presenter's corner: a projector screen on its stand, a plant, and a hand waving the slide on. */
export function PresentingSketch(props) {
  return (
    <svg viewBox="0 0 300 176" className="sketch" aria-hidden="true" focusable="false" {...props}>
      <g fill="none" stroke="#000" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" filter="url(#ink)">
        {/* Screen roll and frame, the top drawn twice. */}
        <path d="M34 26 L160 24 M35 30 L159 28.5 M33 23.5 L33.5 32 M160.5 22.5 L160 30.5" />
        <path d="M41 30 L40 101 M153 29 L154.5 100 M39 100.5 L155 99 M41 103 L152 101.5" />
        {/* Chart on the screen, going up. */}
        <path d="M52 44 L51.5 91 L145 90" />
        <path d="M53 86 L68 74 L83 79 L101 59 L118 65 L140 42" />
        <path d="M134 42.5 L140.5 41.5 L139 48" />
        <path d="M60 89 L60 84 M76 89 L76 82 M92 89.5 L92 80 M108 89 L108 76" strokeWidth="0.9" />
        {/* The stand. */}
        <path d="M97 101 L96 150 M98 102 L97.5 128" />
        <path d="M96.5 128 L71 158 M96.5 128 L123 158 M96.5 129 L97 160" />
        {/* A plant in a pot. */}
        <path d="M10 134 L31 133.5 L27.5 159 L14 159.5 Z M11 138 L30 137.5" />
        <path d="M21 134 C19 118 24 108 21 94" />
        <path d="M21.5 121 c-10 -3 -15 -11 -13 -16 c7 0 12 7 13 16" />
        <path d="M21.5 113 c8 -7 15 -9 17 -6 c-2 6 -9 8 -17 6" />
        <path d="M21 101 c-6 -8 -6 -15 -2 -17 c4 4 4 11 2 17" />
        <path d="M14 124 l-3 2 M29 116 l3 -1" strokeWidth="0.9" />
        {/* The hand, open, mid-wave. */}
        <path
          d="M224 136 C222 124 216 110 214 100 C210 94 202 86 198 79 C196 74 201 72 205 75 C210 80 215 86 220 89
             L219 51 C219 45 227 44 228 50 L230 82
             L232 42 C232.5 36 241 36 241.5 42 L241 81
             L244 48 C245 42 253 43 253 49 L251 86
             L256 64 C257 59 265 60 264.5 66 L259 100
             C258 112 254 124 252 136"
        />
        <path d="M223 138 C232 140 244 140 253 137.5" />
        <path d="M222 100 c6 3 14 4 22 2 M225 109 c5 2 11 2 15 0" strokeWidth="0.8" />
        {/* Motion lines beside it. */}
        <path d="M272 52 q8 14 0 30 M281 44 q12 22 0 46" />
        <path d="M188 60 q-6 10 0 20" strokeWidth="0.9" />
        {/* The floor, and a few scratches on it. */}
        <path d="M4 160 C60 158 118 162 170 159 S256 157 296 160" />
        <path d="M58 165 l12 -1.5 M128 166 l15 -1 M206 165 l9 1 M244 166 l14 -1.5" strokeWidth="0.8" />
      </g>
    </svg>
  );
}

/**
 * A frame drawn by hand around its parent: four slightly bowed lines that
 * overshoot at the corners, then traced again a little off. It stretches to
 * any size; the line keeps its width.
 */
export function SketchFrame({ className = "" }) {
  return (
    <svg className={`sketch-frame ${className}`} viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path
        d="M1 6 C300 3 700 10 997 5 M995 2 C992 200 998 420 994 598 M997 595 C700 598 300 591 2 596 M5 599 C2 400 8 200 4 3"
        strokeWidth="1.4"
      />
      <path
        d="M7 10 C350 8 650 13 991 9 M990 6 C993 220 990 380 992 592 M988 591 C650 594 350 588 9 592 M9 594 C11 380 7 220 10 8"
        strokeWidth="0.9"
        opacity="0.5"
      />
    </svg>
  );
}

/** One pen line across its parent, for rules. */
export function SketchRule() {
  return (
    <svg className="sketch-rule" viewBox="0 0 300 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path d="M1 4.5 C60 3 140 5.5 210 3.6 S280 4.8 299 3.2" strokeWidth="1.3" />
    </svg>
  );
}
