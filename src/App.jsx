import { useCallback, useEffect, useState } from "react";
import { AnimatePresence } from "framer-motion";
import Landing from "./components/Landing.jsx";
import Booth from "./components/Booth.jsx";
import PhotoSharePage from "./components/PhotoSharePage.jsx";
import { TRANSLATIONS, getInitialLang } from "./i18n.js";
import { boothSound } from "./lib/sound.js";

function readRoute() {
  const match = window.location.pathname.match(/^\/photo\/([0-9a-f-]{36})$/i);
  if (match) return { screen: "share", photoId: match[1] };
  return { screen: "landing" };
}

export default function App() {
  const [lang, setLang] = useState(getInitialLang);
  const [route, setRoute] = useState(readRoute);
  const [boothSession, setBoothSession] = useState(null); // { key, useCam }

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    try {
      localStorage.setItem("qc_booth_lang", lang);
    } catch {
      // ignore
    }
  }, [lang]);

  useEffect(() => {
    const onPop = () => {
      setRoute(readRoute());
      setBoothSession(null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const toggleLang = useCallback(() => {
    setLang((l) => (l === "ar" ? "en" : "ar"));
  }, []);

  const enterBooth = useCallback((useCam) => {
    boothSound.init();
    setBoothSession({ key: Date.now(), useCam });
  }, []);

  const goHome = useCallback(() => {
    window.history.pushState({}, "", "/");
    setRoute({ screen: "landing" });
    setBoothSession(null);
  }, []);

  const t = TRANSLATIONS[lang];

  if (route.screen === "share") {
    return <PhotoSharePage photoId={route.photoId} onHome={goHome} />;
  }

  return (
    <AnimatePresence mode="wait">
      {boothSession ? (
        <Booth
          key={`booth-${boothSession.key}`}
          t={t}
          lang={lang}
          initialCamera={boothSession.useCam}
          onToggleLang={toggleLang}
          onExit={() => setBoothSession(null)}
        />
      ) : (
        <Landing
          key="landing"
          t={t}
          onToggleLang={toggleLang}
          onEnterCamera={() => enterBooth(true)}
          onEnterTouch={() => enterBooth(false)}
        />
      )}
    </AnimatePresence>
  );
}
