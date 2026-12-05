import { motion } from "framer-motion";
import {
  Hand,
  SlidersHorizontal,
  ThumbsUp,
  Paintbrush,
  Globe,
  Camera,
  MousePointer2,
} from "lucide-react";

export default function Landing({ t, onToggleLang, onEnterCamera, onEnterTouch }) {
  const cards = [
    { icon: Hand, label: t.openHand, desc: t.clear },
    { icon: SlidersHorizontal, label: t.vSign, desc: t.filter },
    { icon: ThumbsUp, label: t.thumbsUp, desc: t.capture },
    { icon: Paintbrush, label: t.indexUp, desc: t.draw },
  ];

  return (
    <div className="min-h-screen min-h-[100dvh] relative flex flex-col items-center justify-center p-6 bg-gradient-to-br from-zinc-950 via-tMedia&communication-dark to-zinc-950 overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-30 [background-image:radial-gradient(rgba(255,255,255,0.14)_1px,transparent_1px)] [background-size:32px_32px]"
      />
      <button
        type="button"
        onClick={onToggleLang}
        className="btn-outline absolute top-5 right-5 z-20 text-sm"
      >
        <Globe size={16} /> {t.lang}
      </button>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative z-10 max-w-2xl w-full text-center space-y-7"
      >
        <div className="flex justify-center">
          <img
            src="/club-logo.webp"
            alt="Media and Communication Club logo"
            className="w-52 sm:w-60 h-auto rounded-2xl"
          />
        </div>

        <div className="space-y-4">
          {/* FIX: text-white/foreground is now light on :root — no more black-on-dark title */}
          <h1 className="font-display text-4xl sm:text-6xl font-bold tracking-tight text-white leading-tight">
            نادي الإعلام والاتصال
<br />
<span className="text-purple-300">يرحب بكم</span>
          </h1>
          <p className="text-zinc-300 text-base sm:text-lg max-w-lg mx-auto leading-relaxed">
            {t.desc}
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          {cards.map(({ icon: Icon, label, desc }) => (
            <div
              key={label}
              className="p-4 rounded-2xl bg-white/5 border border-white/10 flex flex-col items-center gap-2 hover:border-Media&communication-purple/50 transition-colors"
            >
              <Icon className="w-6 h-6 text-purple-400" aria-hidden="true" />
              <div className="font-bold text-sm text-white">{label}</div>
              <div className="text-xs text-zinc-400">{desc}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onEnterCamera}
            className="btn-primary w-full sm:w-auto min-w-[240px] h-14 text-lg"
          >
            <Camera size={20} /> {t.start}
          </button>
          <button
            type="button"
            onClick={onEnterTouch}
            className="btn-outline w-full sm:w-auto h-14 text-sm"
          >
            <MousePointer2 size={18} /> {t.startWithoutCam}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
