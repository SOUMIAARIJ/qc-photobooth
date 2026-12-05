import { useEffect, useState } from "react";
import { Download, Loader2, Home } from "lucide-react";
import { fetchSharedPhoto, isCloudSharingConfigured } from "../lib/supabase.js";
import { TRANSLATIONS, getInitialLang } from "../i18n.js";

export default function PhotoSharePage({ photoId, onHome }) {
  const lang = getInitialLang();
  const t = TRANSLATIONS[lang];
  const [state, setState] = useState({ loading: true, photo: null });

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    let active = true;
    fetchSharedPhoto(photoId).then((photo) => {
      if (active) setState({ loading: false, photo });
    });
    return () => {
      active = false;
    };
  }, [photoId, lang]);

  return (
    <div className="min-h-screen min-h-[100dvh] bg-gradient-to-br from-zinc-950 via-Media&communication-dark to-zinc-950 flex items-center justify-center p-5">
      <div className="max-w-lg w-full bg-zinc-900 border border-white/10 rounded-3xl p-6 text-center space-y-5 shadow-2xl">
        <img src="/club-logo.webp" alt="Media and Communication Club" className="h-12 w-auto mx-auto rounded-lg" />
        <h1 className="font-display text-2xl font-bold text-white">{t.photoTitle}</h1>

        {state.loading ? (
          <div className="py-16 flex justify-center text-purple-300">
            <Loader2 className="w-8 h-8 animate-spin" />
          </div>
        ) : state.photo ? (
          <>
            <img
              src={state.photo.imageUrl}
              alt="Science Day memory"
              className="w-full rounded-2xl border border-white/10"
            />
            <div className="grid gap-2.5">
              <a
                href={state.photo.imageUrl}
                download="media-and-communication-photo.jpg"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary w-full"
              >
                <Download size={18} /> {t.download}
              </a>
              <button type="button" onClick={onHome} className="btn-outline w-full">
                <Home size={16} /> {t.backHome}
              </button>
            </div>
          </>
        ) : (
          <div className="py-8 space-y-5">
            <p className="text-zinc-300">{t.photoNotFound}</p>
            <button type="button" onClick={onHome} className="btn-primary w-full">
              <Home size={16} /> {t.backHome}
            </button>
          </div>
        )}
        {!isCloudSharingConfigured && (
          <p className="text-xs text-zinc-400">Cloud sharing is not configured on this deployment.</p>
        )}
      </div>
    </div>
  );
}
