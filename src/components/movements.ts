import type { StepBack } from './motion/stepBack'

/** This app's numbers for the shared movements (components/motion). A part without one of these stays as it was. */

/** The screen behind a panel: every Sheet that isn't over a live map. */
export const STEP_BACK: StepBack = { scale: 0.92, radius: 16, inMs: 260, outMs: 200, enter: 'slide', dim: 0.6 }
/** Over a live map: it only gets dark. */
export const DIM_ONLY: StepBack = { ...STEP_BACK, scale: 1 }

/** A button's loader; its words come back beside it on a slow network. */
export const LOADER = { wordsBackAfter: 2500, tickMs: 300 }

export const MARKER_MS = 300
export const ROLL_MS = 260
export const HOLD = { ms: 1000, slop: 16 }
export const SWIPE = { maxDeg: 6, fullSpeed: 1.2, far: 40 }
