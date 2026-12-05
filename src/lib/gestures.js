export const Gesture = {
  NONE: "NONE",
  OPEN_HAND: "OPEN_HAND", // clear canvas
  V_SIGN: "V_SIGN", // next filter
  THUMBS_UP: "THUMBS_UP", // take photo
  INDEX_UP: "INDEX_UP", // draw
  PINCH: "PINCH", // grab / move shape
  FIST: "FIST", // grab / move shape
};

const dist2d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const dist3d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));

/**
 * Scale-invariant 21-landmark gesture classifier.
 * All thresholds are normalized by palm length (wrist[0] -> middle MCP[9]), so the
 * classification works regardless of how close the hand is to the webcam.
 *
 * FIX vs original:
 *  - Pinch is checked BEFORE curled-finger checks, so a pinch is never swallowed by "fist".
 *  - Thumbs-up no longer requires all 4 fingers curled AND pinch to pass the earlier branch.
 *  - Fingers are evaluated relative to PIP joints along the hand axis (works when tilted).
 */
export function classifyGesture(landmarks) {
  if (!landmarks || landmarks.length < 21) return Gesture.NONE;

  const wrist = landmarks[0];
  const middleMcp = landmarks[9];
  const palmSize = Math.max(0.015, dist3d(wrist, middleMcp));

  // Finger extension: tip must be meaningfully farther from wrist than PIP joint.
  const isExtended = (tipIdx, pipIdx) => {
    const tipDist = dist3d(landmarks[tipIdx], wrist);
    const pipDist = dist3d(landmarks[pipIdx], wrist);
    return tipDist > pipDist * 1.12 && tipDist > palmSize * 1.35;
  };

  const indexExt = isExtended(8, 6);
  const middleExt = isExtended(12, 10);
  const ringExt = isExtended(16, 14);
  const pinkyExt = isExtended(20, 18);

  const thumbTip = landmarks[4];
  const indexTip = landmarks[8];
  const pinchDist = dist3d(thumbTip, indexTip) / palmSize;

  // Thumb extended upward: tip above thumb MCP (2) and clearly farther from wrist than palm
  const thumbExt =
    thumbTip.y < landmarks[2].y &&
    thumbTip.y < wrist.y &&
    dist3d(thumbTip, wrist) / palmSize > 1.35;

  // 1. Open palm: all 4 fingers extended
  if (indexExt && middleExt && ringExt && pinkyExt) {
    return Gesture.OPEN_HAND;
  }

  // 2. Peace / V-sign: index + middle extended, ring + pinky curled
  if (indexExt && middleExt && !ringExt && !pinkyExt) {
    return Gesture.V_SIGN;
  }

  // 3. Index pointing: index extended, middle + ring + pinky curled
  if (indexExt && !middleExt && !ringExt && !pinkyExt) {
    return Gesture.INDEX_UP;
  }

  // 4. All four fingers curled: distinguish thumbs-up, pinch and fist
  if (!indexExt && !middleExt && !ringExt && !pinkyExt) {
    if (thumbExt) return Gesture.THUMBS_UP;
    // In a tight fist the index tip is tucked into the palm base; in a pinch it stays bent outward.
    const indexCurledIntoPalm = dist3d(indexTip, wrist) / palmSize < 0.95;
    if (pinchDist < 0.35 && !indexCurledIntoPalm) return Gesture.PINCH;
    return Gesture.FIST;
  }

  // 5. Mixed / relaxed hand: pinch with thumb+index touching
  if (pinchDist < 0.32 && !middleExt && !ringExt) {
    return Gesture.PINCH;
  }

  return Gesture.NONE;
}

export function distance2d(a, b) {
  return dist2d(a, b);
}
