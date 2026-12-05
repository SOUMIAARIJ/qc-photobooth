import { useCallback, useEffect, useRef, useState } from "react";

function mapCameraError(err) {
  if (!window.isSecureContext) return "insecure";
  const name = err?.name || "";
  return name || "generic";
}

/**
 * Manages getUserMedia lifecycle directly (no react-webcam wrapper needed).
 * Guarantees: tracks stopped on unmount/retry, clear error states, video ref always live.
 */
export function useCamera(enabled) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [status, setStatus] = useState(enabled ? "loading" : "disabled");
  const [errorKey, setErrorKey] = useState(null);
  const [attempt, setAttempt] = useState(0);

  const stop = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const retry = useCallback(() => {
    setStatus("loading");
    setErrorKey(null);
    setAttempt((a) => a + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!enabled) {
      stop();
      setStatus("disabled");
      setErrorKey(null);
      return;
    }

    setStatus("loading");
    setErrorKey(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("error");
      setErrorKey(window.isSecureContext ? "NotFoundError" : "insecure");
      return;
    }

    navigator.mediaDevices
      .getUserMedia({
        audio: false,
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: "user",
        },
      })
      .then(async (stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          try {
            await video.play();
          } catch {
            // autoplay with muted+playsInline should succeed; ignore if already playing
          }
        }
        if (!cancelled) setStatus("ready");
      })
      .catch((err) => {
        if (cancelled) return;
        setStatus("error");
        setErrorKey(mapCameraError(err));
      });

    return () => {
      cancelled = true;
      stop();
    };
  }, [enabled, attempt, stop]);

  return { videoRef, status, errorKey, retry, stop };
}
