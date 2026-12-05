const HANDS_VERSION = "0.4.1675469240";
const BASE_PATH = "/mediapipe/hands";
const TIMEOUT_MS = 15000;

export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

let loaderPromise = null;

/**
 * Lazily loads the self-hosted MediaPipe Hands UMD runtime only when a camera session starts.
 * No CDN dependency, no render-blocking <script> tags on initial page load.
 */
export function loadMediaPipeHands() {
  if (typeof window !== "undefined" && window.Hands) {
    return Promise.resolve(window.Hands);
  }
  if (loaderPromise) return loaderPromise;

  loaderPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-mp-hands="${HANDS_VERSION}"]`);
    if (existing) existing.remove();

    const script = document.createElement("script");
    script.src = `${BASE_PATH}/hands.js`;
    script.async = true;
    script.dataset.mpHands = HANDS_VERSION;

    const timer = window.setTimeout(() => {
      script.remove();
      loaderPromise = null;
      reject(new Error("MediaPipe Hands load timed out"));
    }, TIMEOUT_MS);

    script.onload = () => {
      window.clearTimeout(timer);
      if (window.Hands) resolve(window.Hands);
      else {
        loaderPromise = null;
        reject(new Error("MediaPipe Hands global missing"));
      }
    };
    script.onerror = () => {
      window.clearTimeout(timer);
      script.remove();
      loaderPromise = null;
      reject(new Error("Failed to load MediaPipe Hands runtime"));
    };

    document.head.appendChild(script);
  });

  return loaderPromise;
}

export function createHandsInstance(HandsCtor, options = {}) {
  const hands = new HandsCtor({
    locateFile: (file) => `${BASE_PATH}/${file}`,
  });
  hands.setOptions({
    maxNumHands: 2,
    modelComplexity: 0,
    selfieMode: false,
    minDetectionConfidence: 0.65,
    minTrackingConfidence: 0.6,
    ...options,
  });
  return hands;
}
