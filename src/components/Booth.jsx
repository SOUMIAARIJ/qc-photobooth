import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Camera,
  Paintbrush,
  Trash2,
  Globe,
  LogOut,
  SlidersHorizontal,
  Zap,
  ScanLine,
  Radio,
  Contrast,
  Cpu,
  Loader2,
  Image as ImageIcon,
  PenTool,
  Move,
  Users,
  Volume2,
  VolumeX,
  AlertTriangle,
  RefreshCw,
  Hand,
  ThumbsUp,
  X,
} from "lucide-react";
import { useCamera } from "../hooks/useCamera.js";
import {
  loadMediaPipeHands,
  createHandsInstance,
  HAND_CONNECTIONS,
} from "../lib/mediapipe.js";
import { classifyGesture, Gesture, distance2d } from "../lib/gestures.js";
import { FILTERS, drawFilteredVideo, drawStrokes } from "../lib/filters.js";
import { boothSound } from "../lib/sound.js";
import ResultModal from "./ResultModal.jsx";

const W = 1280;
const H = 720;
const FILTER_ICONS = [ImageIcon, Zap, ScanLine, PenTool, Radio, Contrast];
const GESTURE_ICONS = { thumbsUp: ThumbsUp, vSign: SlidersHorizontal, draw: PenTool, move: Move, openHand: Hand };
const DRAW_COLORS = ["#00ffff", "#c084fc", "#f472b6", "#fde047", "#4ade80"];

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function loadDailyCount() {
  try {
    const raw = JSON.parse(localStorage.getItem("qc_booth_daily") || "{}");
    return raw.date === todayKey() ? Number(raw.count) || 0 : 0;
  } catch {
    return 0;
  }
}

function bumpDailyCount() {
  const next = loadDailyCount() + 1;
  try {
    localStorage.setItem("qc_booth_daily", JSON.stringify({ date: todayKey(), count: next }));
  } catch {
    // ignore
  }
  return next;
}

function getVirtualButtons() {
  return [
    { id: "CAMERA", x: 72, y: Math.round(H * 0.32), r: 46, label: "CAM", icon: "cam" },
    { id: "DRAWING", x: 72, y: Math.round(H * 0.32) + 126, r: 46, label: "ART", icon: "pen" },
  ];
}

export default function Booth({
  t,
  lang,
  initialCamera = true,
  onToggleLang,
  onExit,
}) {
  const [useCam, setUseCam] = useState(initialCamera);
  const { videoRef, status: camStatus, errorKey: camError, retry: retryCam } = useCamera(useCam);

  const photoCanvasRef = useRef(null);
  const hudCanvasRef = useRef(null);
  const logoImgRef = useRef(null);

  const [mode, setMode] = useState("CAMERA");
  const [filterIdx, setFilterIdx] = useState(0);
  const [strokeColor, setStrokeColor] = useState(DRAW_COLORS[0]);
  const [touchTool, setTouchTool] = useState("DRAW");
  const [showSkeleton, setShowSkeleton] = useState(true);
  const [countdown, setCountdown] = useState(null);
  const [flash, setFlash] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [dailyCount, setDailyCount] = useState(loadDailyCount);
  const [gestureLabel, setGestureLabel] = useState("NONE");
  const [handPresent, setHandPresent] = useState(false);
  const [mpStatus, setMpStatus] = useState("idle");
  const [stats, setStats] = useState({ fps: 0, latency: 0 });
  const [muted, setMuted] = useState(boothSound.muted);
  const [strokeCount, setStrokeCount] = useState(0);

  // Mutable refs read inside rAF / MediaPipe callbacks — zero stale closures.
  const modeRef = useRef(mode);
  const filterIdxRef = useRef(filterIdx);
  const colorRef = useRef(strokeColor);
  const showSkeletonRef = useRef(showSkeleton);
  const strokesRef = useRef([]);
  const activeStrokeRef = useRef(null);
  const graceFramesRef = useRef(0);
  const dragIdRef = useRef(null);
  const lastPointRef = useRef(null);
  const smoothedRef = useRef(null);
  const pointerCursorRef = useRef(null);
  const particlesRef = useRef([]);
  const gestureStreakRef = useRef({ candidate: "NONE", count: 0 });
  const stableGestureRef = useRef("NONE");
  const actionLatchedRef = useRef(false);
  const swipeBufferRef = useRef([]);
  const lastActionTimeRef = useRef(0);
  const hoverButtonRef = useRef({ id: null, since: 0 });
  const countdownTimerRef = useRef(null);
  const countdownActiveRef = useRef(false);
  const photoOpenRef = useRef(false);
  const inferenceMsRef = useRef(0);
  const inFlightRef = useRef(false);
  const inputSourceRef = useRef(null); // 'hand' | 'pointer' | null

  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { filterIdxRef.current = filterIdx; }, [filterIdx]);
  useEffect(() => { colorRef.current = strokeColor; }, [strokeColor]);
  useEffect(() => { showSkeletonRef.current = showSkeleton; }, [showSkeleton]);
  useEffect(() => { photoOpenRef.current = Boolean(photo); }, [photo]);

  useEffect(() => {
    const img = new Image();
    img.src = "/club-logo.webp";
    logoImgRef.current = img;
  }, []);

  const cancelCountdown = useCallback(() => {
    countdownActiveRef.current = false;
    if (countdownTimerRef.current) {
      window.clearTimeout(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdown(null);
  }, []);

  const commitActiveStroke = useCallback(() => {
    const active = activeStrokeRef.current;
    activeStrokeRef.current = null;
    graceFramesRef.current = 0;
    if (active && active.points.length >= 2) {
      strokesRef.current = [
        ...strokesRef.current,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          points: active.points,
          color: active.color,
          offset: { x: 0, y: 0 },
        },
      ];
      setStrokeCount(strokesRef.current.length);
    }
  }, []);

  const clearCanvas = useCallback(() => {
    activeStrokeRef.current = null;
    dragIdRef.current = null;
    strokesRef.current = [];
    setStrokeCount(0);
    boothSound.playBeep();
  }, []);

  const cycleFilter = useCallback((dir = 1) => {
    setFilterIdx((i) => (i + dir + FILTERS.length) % FILTERS.length);
    boothSound.playSwipe();
  }, []);

  const resetHandState = useCallback(() => {
    commitActiveStroke();
    dragIdRef.current = null;
    lastPointRef.current = null;
    smoothedRef.current = null;
    swipeBufferRef.current = [];
    gestureStreakRef.current = { candidate: "NONE", count: 0 };
    stableGestureRef.current = "NONE";
    actionLatchedRef.current = false;
    hoverButtonRef.current = { id: null, since: 0 };
    setHandPresent(false);
    setGestureLabel("NONE");
  }, [commitActiveStroke]);

  /** Clean offscreen capture — NO hand skeleton, NO HUD, NO virtual buttons burned in. */
  const captureNow = useCallback(() => {
    const photoCanvas = photoCanvasRef.current;
    if (!photoCanvas) return;
    commitActiveStroke();

    const out = document.createElement("canvas");
    const FOOTER = 104;
    out.width = W;
    out.height = H + FOOTER;
    const ctx = out.getContext("2d");
    if (!ctx) return;

    const video = videoRef.current;
    if (useCam && video && video.readyState >= 2) {
      drawFilteredVideo(ctx, video, W, H, FILTERS[filterIdxRef.current].id, { live: false });
    } else {
      // Touch-mode backdrop
      // unslop-anything-ignore slop-gradient — exported photo backdrop in camera-less touch mode, not UI chrome
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, "#09090b");
      grad.addColorStop(1, "#2e1065");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "rgba(168,85,247,0.18)";
      for (let x = 0; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    }

    drawStrokes(ctx, strokesRef.current);

    // Branded footer
    ctx.fillStyle = "#2e1065";
    ctx.fillRect(0, H, W, FOOTER);
    const logo = logoImgRef.current;
    if (logo?.complete && logo.naturalWidth > 0) {
      const lw = Math.round(56 * (logo.naturalWidth / logo.naturalHeight));
      ctx.drawImage(logo, 36, H + 24, lw, 56);
      ctx.drawImage(logo, W - 36 - lw, H + 24, lw, 56);
    }
    ctx.fillStyle = "#ffffff";
    ctx.font = 'bold 30px "Space Grotesk", "Cairo", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Media and Communication Club — Innovating through logic", W / 2, H + 44);
    ctx.fillStyle = "#d8b4fe";
    ctx.font = '600 17px "Inter", sans-serif';
    ctx.fillText(
      `Science Day Exhibition • University Center El Bayadh • ${new Date().toLocaleDateString("en-GB")}`,
      W / 2,
      H + 80,
    );

    const dataUrl = out.toDataURL("image/jpeg", 0.92);
    setPhoto(dataUrl);
    setDailyCount(bumpDailyCount());
    setFlash(true);
    boothSound.playCapture();
    window.setTimeout(() => setFlash(false), 160);
  }, [commitActiveStroke, useCam, videoRef]);

  const startCountdown = useCallback(() => {
    if (countdownActiveRef.current || photoOpenRef.current) return;
    if (useCam && camStatus !== "ready") return;
    boothSound.init();
    countdownActiveRef.current = true;
    setCountdown(3);
    boothSound.playBeep();

    const step = (n) => {
      if (!countdownActiveRef.current) return;
      if (n <= 0) {
        countdownActiveRef.current = false;
        countdownTimerRef.current = null;
        setCountdown(null);
        captureNow();
        return;
      }
      setCountdown(n);
      boothSound.playBeep();
      countdownTimerRef.current = window.setTimeout(() => step(n - 1), 900);
    };
    countdownTimerRef.current = window.setTimeout(() => step(2), 900);
  }, [useCam, camStatus, captureNow]);

  const handleExit = useCallback(() => {
    cancelCountdown();
    setPhoto(null);
    onExit();
  }, [cancelCountdown, onExit]);

  useEffect(() => cancelCountdown, [cancelCountdown]);

  /** Processes MediaPipe hand landmarks -> gestures, drawing, dragging, swipes. */
  const handleHands = useCallback(
    (landmarksList) => {
      const now = performance.now();
      if (!landmarksList || landmarksList.length === 0) {
        if (inputSourceRef.current === "pointer") return; // never interrupt mouse/touch drawing
        if (handPresent || activeStrokeRef.current || dragIdRef.current || stableGestureRef.current !== "NONE") {
          resetHandState();
        }
        inputSourceRef.current = null;
        return;
      }

      if (inputSourceRef.current === "pointer") return;
      inputSourceRef.current = "hand";
      setHandPresent(true);
      const lm = landmarksList[0];
      const rawGesture = classifyGesture(lm);

      // Debounce: require 2 consecutive frames of the same gesture
      const streak = gestureStreakRef.current;
      if (streak.candidate === rawGesture) streak.count += 1;
      else {
        streak.candidate = rawGesture;
        streak.count = 1;
      }
      const stable = streak.count >= 2 ? rawGesture : stableGestureRef.current;
      stableGestureRef.current = stable;
      setGestureLabel(stable);

      // Re-arm discrete actions when hand returns to neutral / pointing
      if (stable === Gesture.NONE || stable === Gesture.INDEX_UP) {
        actionLatchedRef.current = false;
      }

      // Index tip in mirrored canvas space (matches mirrored preview 1:1)
      const tipX = (1 - lm[8].x) * W;
      const tipY = lm[8].y * H;
      if (!smoothedRef.current) smoothedRef.current = { x: tipX, y: tipY };
      const alpha = 0.35;
      smoothedRef.current.x += alpha * (tipX - smoothedRef.current.x);
      smoothedRef.current.y += alpha * (tipY - smoothedRef.current.y);
      const cursor = { ...smoothedRef.current };

      // Cursor sparkle particles
      if (Math.random() > 0.45) {
        particlesRef.current.push({ x: cursor.x, y: cursor.y, life: 1, color: "#00ffff" });
        if (particlesRef.current.length > 70) particlesRef.current.shift();
      }

      // Virtual mode buttons: dwell 650ms inside button circle
      const hitBtn = getVirtualButtons().find((b) => distance2d(cursor, b) < b.r);
      if (hitBtn) {
        const hover = hoverButtonRef.current;
        if (hover.id !== hitBtn.id) hoverButtonRef.current = { id: hitBtn.id, since: now };
        else if (now - hover.since > 650 && modeRef.current !== hitBtn.id) {
          setMode(hitBtn.id);
          commitActiveStroke();
          boothSound.playSuccess();
          hoverButtonRef.current = { id: null, since: now };
        }
      } else {
        hoverButtonRef.current = { id: null, since: 0 };
      }

      // Swipe detection (normalized unmirrored x velocity)
      swipeBufferRef.current.push({ x: lm[9].x, time: now });
      if (swipeBufferRef.current.length > 10) swipeBufferRef.current.shift();
      if (swipeBufferRef.current.length === 10 && stable === Gesture.OPEN_HAND) {
        const first = swipeBufferRef.current[0];
        const last = swipeBufferRef.current[9];
        const dx = last.x - first.x;
        if (
          last.time - first.time < 320 &&
          Math.abs(dx) > 0.2 &&
          now - lastActionTimeRef.current > 900
        ) {
          cycleFilter(dx > 0 ? 1 : -1);
          lastActionTimeRef.current = now;
          swipeBufferRef.current = [];
        }
      }

      // Discrete mode actions (debounced + latched until neutral)
      if (!actionLatchedRef.current && now - lastActionTimeRef.current > 700) {
        if (modeRef.current === "CAMERA") {
          if (stable === Gesture.V_SIGN) {
            cycleFilter(1);
            actionLatchedRef.current = true;
            lastActionTimeRef.current = now;
          } else if (stable === Gesture.THUMBS_UP) {
            startCountdown();
            actionLatchedRef.current = true;
            lastActionTimeRef.current = now;
          }
        } else if (modeRef.current === "DRAWING" && stable === Gesture.OPEN_HAND) {
          clearCanvas();
          actionLatchedRef.current = true;
          lastActionTimeRef.current = now;
        }
      }

      // Drawing / moving shapes
      if (modeRef.current === "DRAWING" && !hitBtn) {
        if (stable === Gesture.INDEX_UP) {
          dragIdRef.current = null;
          graceFramesRef.current = 4;
          const prev = lastPointRef.current;
          const stepDist = prev ? distance2d(cursor, prev) : 0;
          const thickness = Math.max(3, Math.min(16, 18 - stepDist * 0.35));
          if (!activeStrokeRef.current) {
            activeStrokeRef.current = {
              color: colorRef.current,
              points: [{ x: cursor.x, y: cursor.y, thickness }],
            };
          } else if (!prev || stepDist > 2) {
            activeStrokeRef.current.points.push({ x: cursor.x, y: cursor.y, thickness });
          }
        } else {
          if (activeStrokeRef.current) {
            if (graceFramesRef.current > 0) graceFramesRef.current -= 1;
            else commitActiveStroke();
          }

          const grabbing = stable === Gesture.PINCH || stable === Gesture.FIST;
          if (grabbing) {
            if (dragIdRef.current === null) {
              let bestDist = 110;
              let bestId = null;
              for (const s of strokesRef.current) {
                for (let i = 0; i < s.points.length; i += 2) {
                  const p = s.points[i];
                  const d = Math.hypot(cursor.x - (p.x + s.offset.x), cursor.y - (p.y + s.offset.y));
                  if (d < bestDist) {
                    bestDist = d;
                    bestId = s.id;
                  }
                }
              }
              dragIdRef.current = bestId;
            } else if (lastPointRef.current) {
              const dx = cursor.x - lastPointRef.current.x;
              const dy = cursor.y - lastPointRef.current.y;
              const targetId = dragIdRef.current;
              strokesRef.current = strokesRef.current.map((s) =>
                s.id === targetId
                  ? { ...s, offset: { x: s.offset.x + dx, y: s.offset.y + dy } }
                  : s,
              );
            }
          } else {
            dragIdRef.current = null;
          }
        }
      } else if (activeStrokeRef.current) {
        commitActiveStroke();
      }

      lastPointRef.current = cursor;
      return landmarksList;
    },
    [clearCanvas, commitActiveStroke, cycleFilter, handPresent, resetHandState, startCountdown],
  );

  const latestLandmarksRef = useRef(null);
  const handleHandsRef = useRef(handleHands);
  useEffect(() => { handleHandsRef.current = handleHands; }, [handleHands]);

  // Lazy MediaPipe initialization ONLY when camera stream is ready
  useEffect(() => {
    if (!useCam || camStatus !== "ready") {
      setMpStatus("idle");
      return;
    }
    let cancelled = false;
    let hands = null;
    let sendTimer = 0;
    const sendCanvas = document.createElement("canvas");
    sendCanvas.width = 640;
    sendCanvas.height = 360;
    const sendCtx = sendCanvas.getContext("2d", { willReadFrequently: false });
    setMpStatus("loading");

    loadMediaPipeHands()
      .then((HandsCtor) => {
        if (cancelled) return;
        hands = createHandsInstance(HandsCtor);
        hands.onResults((results) => {
          if (cancelled) return;
          inFlightRef.current = false;
          if (inferenceMsRef.current > 0) {
            inferenceMsRef.current = performance.now() - inferenceMsRef.current;
          }
          const lms = results.multiHandLandmarks || [];
          latestLandmarksRef.current = lms.length > 0 ? lms : null;
          try {
            handleHandsRef.current(lms);
          } catch {
            // never let a single bad frame kill tracking
          }
        });
        setMpStatus("ready");

        const pump = async () => {
          if (cancelled || !hands) return;
          const video = videoRef.current;
          if (video && video.readyState >= 2 && !inFlightRef.current && sendCtx) {
            sendCtx.drawImage(video, 0, 0, sendCanvas.width, sendCanvas.height);
            inFlightRef.current = true;
            inferenceMsRef.current = performance.now();
            try {
              await hands.send({ image: sendCanvas });
            } catch {
              inFlightRef.current = false;
            }
          }
          if (!cancelled) sendTimer = window.setTimeout(pump, 16);
        };
        pump();
      })
      .catch(() => {
        if (!cancelled) setMpStatus("error");
      });

    return () => {
      cancelled = true;
      window.clearTimeout(sendTimer);
      inFlightRef.current = false;
      if (hands) {
        try {
          const res = hands.close();
          res?.catch?.(() => {});
        } catch {
          // already closed
        }
      }
      latestLandmarksRef.current = null;
    };
  }, [useCam, camStatus, videoRef]);

  // Render loop: photo layer (clean) + transparent HUD layer. Real FPS measured once/sec.
  useEffect(() => {
    let rafId = 0;
    let frames = 0;
    let lastStatTime = performance.now();

    const render = () => {
      rafId = requestAnimationFrame(render);
      const pCanvas = photoCanvasRef.current;
      const hCanvas = hudCanvasRef.current;
      if (!pCanvas || !hCanvas) return;
      const pCtx = pCanvas.getContext("2d");
      const hCtx = hCanvas.getContext("2d");
      if (!pCtx || !hCtx) return;

      const now = performance.now();
      frames += 1;
      if (now - lastStatTime >= 1000) {
        setStats({
          fps: Math.round((frames * 1000) / (now - lastStatTime)),
          latency: Math.max(0, Math.round(inferenceMsRef.current)),
        });
        frames = 0;
        lastStatTime = now;
      }

      // 1. Clean photo layer (what you see is what gets saved, minus HUD)
      const video = videoRef.current;
      if (useCam && video && video.readyState >= 2) {
        drawFilteredVideo(pCtx, video, W, H, FILTERS[filterIdxRef.current].id, { live: true });
      } else {
        // unslop-anything-ignore slop-gradient — live preview backdrop in camera-less touch mode
        const grad = pCtx.createLinearGradient(0, 0, W, H);
        grad.addColorStop(0, "#09090b");
        grad.addColorStop(1, "#2e1065");
        pCtx.fillStyle = grad;
        pCtx.fillRect(0, 0, W, H);
        pCtx.strokeStyle = "rgba(168,85,247,0.15)";
        pCtx.lineWidth = 1;
        pCtx.beginPath();
        for (let x = 0; x < W; x += 40) { pCtx.moveTo(x, 0); pCtx.lineTo(x, H); }
        for (let y = 0; y < H; y += 40) { pCtx.moveTo(0, y); pCtx.lineTo(W, y); }
        pCtx.stroke();
      }
      drawStrokes(pCtx, strokesRef.current);

      // 2. HUD overlay layer (never exported)
      hCtx.clearRect(0, 0, W, H);

      // Virtual mode buttons
      const buttons = getVirtualButtons();
      const cursor = smoothedRef.current || pointerCursorRef.current;
      const hover = hoverButtonRef.current;
      for (const b of buttons) {
        const active = modeRef.current === b.id;
        const hovered = cursor && distance2d(cursor, b) < b.r;
        hCtx.save();
        hCtx.beginPath();
        hCtx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        hCtx.fillStyle = hovered ? "rgba(0,255,255,0.28)" : active ? "rgba(147,51,234,0.45)" : "rgba(0,0,0,0.38)";
        hCtx.strokeStyle = hovered ? "#00ffff" : active ? "#c084fc" : "rgba(255,255,255,0.25)";
        hCtx.lineWidth = active ? 3 : 2;
        hCtx.fill();
        hCtx.stroke();

        if (hovered && hover.id === b.id && !active) {
          const prog = Math.min(1, (now - hover.since) / 650);
          hCtx.beginPath();
          hCtx.arc(b.x, b.y, b.r + 6, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
          hCtx.strokeStyle = "#00ffff";
          hCtx.lineWidth = 4;
          hCtx.stroke();
        }

        // Vector glyphs (no emoji fonts on canvas HUD)
        hCtx.save();
        hCtx.translate(b.x, b.y - 10);
        hCtx.strokeStyle = "#fff";
        hCtx.fillStyle = "#fff";
        hCtx.lineWidth = 2.2;
        if (b.icon === "cam") {
          hCtx.strokeRect(-12, -7, 24, 16);
          hCtx.beginPath(); hCtx.moveTo(-5, -7); hCtx.lineTo(-3, -11); hCtx.lineTo(3, -11); hCtx.lineTo(5, -7); hCtx.stroke();
          hCtx.beginPath(); hCtx.arc(0, 1, 4.5, 0, Math.PI * 2); hCtx.stroke();
        } else {
          hCtx.beginPath(); hCtx.moveTo(-9, 9); hCtx.lineTo(8, -8); hCtx.stroke();
          hCtx.beginPath(); hCtx.moveTo(-10, 10); hCtx.lineTo(-5, 8); hCtx.lineTo(-8, 5); hCtx.closePath(); hCtx.fill();
          hCtx.beginPath(); hCtx.arc(9, -9, 3, 0, Math.PI * 2); hCtx.fill();
        }
        hCtx.restore();
        hCtx.fillStyle = "#fff";
        hCtx.font = 'bold 12px "Space Grotesk", sans-serif';
        hCtx.fillText(b.label, b.x, b.y + 20);
        hCtx.restore();
      }

      // Active in-progress air stroke
      if (activeStrokeRef.current) {
        drawStrokes(hCtx, [
          { ...activeStrokeRef.current, offset: { x: 0, y: 0 }, id: "active" },
        ]);
      }

      const lmsList = latestLandmarksRef.current;
      if (lmsList && lmsList.length > 0) {
        // Two-hand energy beam
        if (lmsList.length === 2) {
          const a = lmsList[0][8];
          const b = lmsList[1][8];
          const ax = (1 - a.x) * W, ay = a.y * H;
          const bx = (1 - b.x) * W, by = b.y * H;
          hCtx.save();
          hCtx.beginPath();
          hCtx.moveTo(ax, ay);
          hCtx.lineTo(bx, by);
          hCtx.shadowBlur = 18;
          // unslop-anything-ignore glow-shadow — neon ink glow on the air-drawing canvas
          hCtx.shadowColor = "#00ffff";
          hCtx.strokeStyle = "rgba(0,255,255,0.55)";
          hCtx.lineWidth = 10;
          hCtx.stroke();
          hCtx.strokeStyle = "#ffffff";
          hCtx.lineWidth = 3;
          hCtx.stroke();
          hCtx.restore();
        }

        if (showSkeletonRef.current) {
          for (const lm of lmsList) {
            hCtx.save();
            hCtx.strokeStyle = "rgba(0,255,255,0.35)";
            hCtx.lineWidth = 2;
            for (const [i, j] of HAND_CONNECTIONS) {
              hCtx.beginPath();
              hCtx.moveTo((1 - lm[i].x) * W, lm[i].y * H);
              hCtx.lineTo((1 - lm[j].x) * W, lm[j].y * H);
              hCtx.stroke();
            }
            for (let i = 0; i < lm.length; i++) {
              hCtx.beginPath();
              hCtx.arc((1 - lm[i].x) * W, lm[i].y * H, i === 8 ? 5 : 3, 0, Math.PI * 2);
              hCtx.fillStyle = i === 8 ? "#00ffff" : "rgba(0,255,255,0.6)";
              hCtx.fill();
            }
            hCtx.restore();
          }
        }
      }

      // Cursor particles
      particlesRef.current = particlesRef.current.filter((p) => p.life > 0.05);
      for (const p of particlesRef.current) {
        hCtx.save();
        hCtx.globalAlpha = p.life;
        hCtx.beginPath();
        hCtx.arc(p.x, p.y, p.life * 5, 0, Math.PI * 2);
        hCtx.fillStyle = p.color;
        hCtx.fill();
        hCtx.restore();
        p.life -= 0.05;
      }

      // Cursor ring
      if (cursor) {
        const grabbing = dragIdRef.current !== null;
        hCtx.save();
        hCtx.beginPath();
        hCtx.arc(cursor.x, cursor.y, 11, 0, Math.PI * 2);
        hCtx.fillStyle = grabbing ? "#ffffff" : "rgba(0,255,255,0.85)";
        hCtx.shadowBlur = 15;
        // unslop-anything-ignore glow-shadow — neon ink glow on the air-drawing canvas
      // unslop-anything-ignore glow-shadow — neon ink glow on the air-drawing canvas
      hCtx.shadowColor = "#00ffff";
        hCtx.fill();
        hCtx.beginPath();
        hCtx.arc(cursor.x, cursor.y, 19, 0, Math.PI * 2);
        hCtx.strokeStyle = "rgba(0,255,255,0.45)";
        hCtx.lineWidth = 2;
        hCtx.stroke();
        hCtx.restore();
      }
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [useCam, videoRef]);

  // Mouse / touch parity on the HUD canvas
  const toCanvasPoint = (e) => {
    const canvas = hudCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  };

  const handlePointerDown = (e) => {
    const pt = toCanvasPoint(e);
    if (!pt) return;
    boothSound.init();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    inputSourceRef.current = "pointer";
    pointerCursorRef.current = pt;

    const btn = getVirtualButtons().find((b) => distance2d(pt, b) < b.r);
    if (btn) {
      commitActiveStroke();
      setMode(btn.id);
      boothSound.playSuccess();
      return;
    }
    if (modeRef.current !== "DRAWING") return;

    if (touchTool === "MOVE") {
      let bestDist = 90;
      let bestId = null;
      for (const s of strokesRef.current) {
        for (let i = 0; i < s.points.length; i += 2) {
          const p = s.points[i];
          const d = Math.hypot(pt.x - (p.x + s.offset.x), pt.y - (p.y + s.offset.y));
          if (d < bestDist) { bestDist = d; bestId = s.id; }
        }
      }
      dragIdRef.current = bestId;
      lastPointRef.current = pt;
    } else {
      activeStrokeRef.current = {
        color: colorRef.current,
        points: [{ x: pt.x, y: pt.y, thickness: 9 }],
      };
      graceFramesRef.current = 0;
    }
  };

  const handlePointerMove = (e) => {
    const pt = toCanvasPoint(e);
    if (!pt) return;
    pointerCursorRef.current = pt;
    if (e.buttons === 0 && e.pointerType === "mouse" && !activeStrokeRef.current && dragIdRef.current === null) {
      return;
    }
    if (activeStrokeRef.current) {
      const pts = activeStrokeRef.current.points;
      const last = pts[pts.length - 1];
      if (Math.hypot(pt.x - last.x, pt.y - last.y) > 2) {
        pts.push({ x: pt.x, y: pt.y, thickness: 9 });
      }
    } else if (dragIdRef.current && lastPointRef.current) {
      const dx = pt.x - lastPointRef.current.x;
      const dy = pt.y - lastPointRef.current.y;
      const targetId = dragIdRef.current;
      strokesRef.current = strokesRef.current.map((s) =>
        s.id === targetId ? { ...s, offset: { x: s.offset.x + dx, y: s.offset.y + dy } } : s,
      );
      lastPointRef.current = pt;
    }
  };

  const handlePointerUp = () => {
    if (activeStrokeRef.current && activeStrokeRef.current.points.length === 1) {
      const p = activeStrokeRef.current.points[0];
      activeStrokeRef.current.points.push({ ...p, x: p.x + 0.5, y: p.y + 0.5 }); // dot tap
    }
    commitActiveStroke();
    dragIdRef.current = null;
    lastPointRef.current = null;
    if (inputSourceRef.current === "pointer") inputSourceRef.current = null;
  };

  const errorMessage = camError ? t.errors[camError] || t.errors.generic : null;

  return (
    <div className="min-h-screen min-h-[100dvh] bg-zinc-950 flex flex-col lg:flex-row text-zinc-50">
      {/* Hidden camera video element */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="hidden"
        aria-hidden="true"
      />

      {/* Control sidebar */}
      <aside className="w-full lg:w-80 shrink-0 p-4 sm:p-6 border-b lg:border-b-0 lg:border-e border-white/10 flex flex-col gap-5 bg-zinc-900 lg:max-h-[100dvh] lg:overflow-y-auto custom-scrollbar z-20">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img src="/club-logo.webp" alt="" className="h-9 w-auto rounded-md shrink-0" />
            <div>
              <h2 className="font-display font-bold text-lg text-white">{t.clubName}</h2>
              <p className="text-xs text-zinc-400">{t.clubSub}</p>
            </div>
          </div>
          {/* unslop-anything-ignore icon-tile */}
          <button
            type="button"
            onClick={() => setMuted(boothSound.toggleMute())}
            aria-label={muted ? "Unmute" : "Mute"}
            className="w-10 h-10 inline-flex items-center justify-center rounded-full text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-zinc-400">{t.mode}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => { commitActiveStroke(); setMode("CAMERA"); boothSound.playBeep(); }}
              aria-pressed={mode === "CAMERA"}
              className={`flex-1 py-2.5 rounded-xl flex items-center justify-center gap-2 text-sm font-bold transition-colors ${
                mode === "CAMERA" ? "bg-Media&communication-purple text-white" : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
              }`}
            >
              <Camera size={16} /> {t.cameraMode}
            </button>
            <button
              type="button"
              onClick={() => { commitActiveStroke(); setMode("DRAWING"); boothSound.playBeep(); }}
              aria-pressed={mode === "DRAWING"}
              className={`flex-1 py-2.5 rounded-xl flex items-center justify-center gap-2 text-sm font-bold transition-colors ${
                mode === "DRAWING" ? "bg-Media&communication-purple text-white" : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
              }`}
            >
              <Paintbrush size={16} /> {t.drawingMode}
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-zinc-400">{t.filter}</p>
          <div className="grid grid-cols-3 gap-2">
            {FILTERS.map((f, idx) => {
              const Icon = FILTER_ICONS[idx] ?? SlidersHorizontal;
              const active = filterIdx === idx;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => { setFilterIdx(idx); boothSound.playBeep(); }}
                  aria-pressed={active}
                  className={`h-10 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border transition-colors ${
                    active
                      ? "bg-Media&communication-purple border-Media&communication-purple text-white ring-2 ring-purple-300/60"
                      : "border-white/10 bg-white/5 text-zinc-200 hover:bg-white/10"
                  }`}
                >
                  <Icon size={14} className="shrink-0" />
                  <span className="truncate">{f.name[lang]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {mode === "DRAWING" && (
          <div className="space-y-3 p-3 rounded-2xl bg-white/5 border border-white/10">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-300">
                {lang === "ar" ? "لون الفرشاة" : "Brush Color"}
              </span>
              <div className="flex gap-1.5">
                {DRAW_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setStrokeColor(c)}
                    aria-label={`Color ${c}`}
                    aria-pressed={strokeColor === c}
                    style={{ backgroundColor: c }}
                    className={`w-6 h-6 rounded-full border-2 transition-transform ${
                      strokeColor === c ? "border-white ring-2 ring-white/30" : "border-transparent"
                    }`}
                  />
                ))}
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTouchTool("DRAW")}
                aria-pressed={touchTool === "DRAW"}
                className={`flex-1 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${
                  touchTool === "DRAW" ? "bg-Media&communication-purple text-white" : "bg-zinc-800 text-zinc-300"
                }`}
              >
                <PenTool size={14} /> {t.draw}
              </button>
              <button
                type="button"
                onClick={() => setTouchTool("MOVE")}
                aria-pressed={touchTool === "MOVE"}
                className={`flex-1 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${
                  touchTool === "MOVE" ? "bg-Media&communication-purple text-white" : "bg-zinc-800 text-zinc-300"
                }`}
              >
                <Move size={14} /> {t.move}
              </button>
            </div>
          </div>
        )}

        <div className="hidden lg:block space-y-2.5">
          <p className="text-xs font-semibold text-zinc-400">{t.instruction}</p>
          {t.gestures[mode].map((g) => {
            const GestureIcon = GESTURE_ICONS[g.icon] ?? Hand;
            return (
            <div key={g.label} className="flex items-center gap-3 py-2.5 border-b border-white/10 last:border-b-0">
              <GestureIcon className="w-5 h-5 text-purple-300 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-white">{g.label}</p>
                <p className="text-xs text-zinc-400">{g.desc}</p>
              </div>
            </div>
            );
          })}
        </div>

        <div className="mt-auto space-y-3 pt-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-zinc-400 flex items-center gap-2">
              <Users size={14} /> {t.users}
            </span>
            <span className="font-mono font-bold text-purple-400">{dailyCount}</span>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onToggleLang} className="btn-outline flex-1 text-xs py-2.5 whitespace-nowrap px-3">
              <Globe size={14} /> {t.lang}
            </button>
            <button type="button" onClick={handleExit} className="btn-outline flex-1 text-xs py-2.5 whitespace-nowrap px-3">
              <LogOut size={14} /> {t.exit}
            </button>
          </div>
        </div>
      </aside>

      {/* Main stage */}
      <main className="flex-1 relative bg-black flex flex-col items-center justify-center p-3 sm:p-5 gap-3 min-h-[60vh]">
        {(camError || mpStatus === "error") && (
          <div role="alert" className="w-full max-w-4xl flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
            <div className="flex items-center gap-2">
              <AlertTriangle size={18} className="text-amber-400 shrink-0" />
              <span>{camError ? errorMessage : t.errors.mediapipe}</span>
            </div>
            <div className="flex gap-2">
              {camError && (
                <button type="button" onClick={retryCam} className="btn-outline py-1.5 px-3 text-xs">
                  <RefreshCw size={14} /> {t.retry}
                </button>
              )}
              {useCam && (
                <button
                  type="button"
                  onClick={() => setUseCam(false)}
                  className="btn-primary py-1.5 px-3 text-xs"
                >
                  {t.startWithoutCam}
                </button>
              )}
            </div>
          </div>
        )}

        <div className="relative w-full max-w-5xl aspect-video rounded-3xl overflow-hidden shadow-2xl border-2 border-white/10 bg-zinc-950 select-none touch-none">
          <canvas
            ref={photoCanvasRef}
            width={W}
            height={H}
            className="absolute inset-0 w-full h-full"
          />
          <canvas
            ref={hudCanvasRef}
            width={W}
            height={H}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") pointerCursorRef.current = null;
              handlePointerUp();
            }}
            className="absolute inset-0 w-full h-full touch-none"
          />

          {useCam && camStatus === "loading" && (
            <div className="absolute inset-0 z-40 bg-zinc-950/90 flex flex-col items-center justify-center gap-3 text-zinc-300">
              <Loader2 className="w-8 h-8 text-purple-300 animate-spin" aria-hidden="true" />
              <p className="text-sm font-semibold">{lang === "ar" ? "جارٍ تشغيل الكاميرا…" : "Starting camera…"}</p>
            </div>
          )}

          {flash && <div className="absolute inset-0 bg-white z-[60] pointer-events-none" />}

          {/* HUD corners & real telemetry (DOM overlay — never exported) */}
          <div dir="ltr" className="absolute inset-0 pointer-events-none flex flex-col justify-between p-4 sm:p-5">
            <div className="flex justify-between items-start gap-2">
              <div className="rounded-lg bg-black/80 px-3 py-1.5 space-y-0.5" dir="ltr">
                <div className="flex items-center gap-1.5 text-purple-200">
                  <Cpu size={12} aria-hidden="true" />
                  <span className="text-[11px] font-mono">{useCam ? "Hand tracking" : "Touch canvas"}</span>
                </div>
                <div className="text-[11px] font-mono text-zinc-300 tabular-nums">
                  {useCam && mpStatus === "ready"
                    ? `INFER: ${stats.latency}ms | FPS: ${stats.fps}`
                    : `RENDER FPS: ${stats.fps}`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSkeleton((s) => !s)}
                aria-pressed={showSkeleton}
                className={`pointer-events-auto rounded-xl px-3 py-2 text-xs font-semibold flex items-center gap-1.5 backdrop-blur-md border transition-colors ${
                  showSkeleton ? "bg-purple-600/50 border-purple-400/40 text-white" : "bg-black/40 border-white/10 text-zinc-300"
                }`}
              >
                <Hand size={14} /> {t.showSkeleton}
              </button>
            </div>

            <div className="flex justify-between items-end gap-2">
              <div className="glass-panel px-3.5 py-2 flex items-center gap-2 text-xs">
                {/* unslop-anything-ignore status-dot — live hand-detection state, always paired with text */}
                <span
                  aria-hidden="true"
                  className={`w-2.5 h-2.5 ${handPresent ? "bg-emerald-400 rounded-sm" : "bg-zinc-500 rounded-full"}`}
                />
                <span className="font-semibold">
                  {!useCam || camStatus === "error"
                    ? t.touchFallback
                    : handPresent
                      ? `${t.handDetected} • ${gestureLabel}`
                      : t.noHand}
                </span>
              </div>
              <div className="text-xs font-mono text-white/70" dir="ltr">
                Media and Communication Club
              </div>
            </div>
          </div>

          <AnimatePresence>
            {countdown !== null && (
              <motion.div
                key={countdown}
                initial={{ scale: 1.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.5, opacity: 0 }}
                className="absolute inset-0 flex flex-col items-center justify-center bg-black/35 backdrop-blur-[2px] z-50 pointer-events-none"
              >
                <span className="text-8xl sm:text-9xl font-display font-bold text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.8)]">
                  {countdown}
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Stage action bar (accessible for mouse, touch & keyboard) */}
        <div className="w-full max-w-5xl flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-zinc-400 hidden sm:block">
            {(!useCam || mode === "DRAWING") && t.tapToDraw}
            {strokeCount > 0 && ` (${strokeCount})`}
          </p>
          <div className="flex items-center gap-3 ms-auto">
            {countdown !== null ? (
              <button type="button" onClick={cancelCountdown} className="btn-outline px-5 py-3">
                <X size={18} /> {t.cancelCountdown}
              </button>
            ) : (
              <button
                type="button"
                onClick={startCountdown}
                disabled={useCam && camStatus !== "ready"}
                className="btn-primary rounded-full w-14 h-14 sm:w-16 sm:h-16 p-0"
                aria-label={t.shutter}
                title={t.shutter}
              >
                <Camera size={26} />
              </button>
            )}
            <button
              type="button"
              onClick={clearCanvas}
              className="btn-outline rounded-full w-12 h-12 sm:w-14 sm:h-14 p-0"
              aria-label={t.clear}
              title={t.clear}
            >
              <Trash2 size={22} />
            </button>
          </div>
        </div>
      </main>

      <AnimatePresence>
        {photo && (
          <ResultModal
            photo={photo}
            filterId={FILTERS[filterIdx].id}
            t={t}
            onClose={() => setPhoto(null)}
          />
        )}
      </AnimatePresence>

      {/* Print-only clean layout */}
      {photo && (
        <figure id="print-photo" className="hidden">
          <img src={photo} alt="Media and Communication Science Day" />
          <figcaption>Media and Communication Club — Science Day Exhibition • El Bayadh</figcaption>
        </figure>
      )}
    </div>
  );
}
