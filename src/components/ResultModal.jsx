import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import { Download, Share2, Printer, RotateCcw, ExternalLink, Loader2 } from "lucide-react";
import { isCloudSharingConfigured, uploadBoothPhoto } from "../lib/supabase.js";

export default function ResultModal({ photo, filterId, t, onClose }) {
  const [shareUrl, setShareUrl] = useState(null);
  const [uploadState, setUploadState] = useState(
    isCloudSharingConfigured ? "uploading" : "offline",
  );
  const [canNativeShare, setCanNativeShare] = useState(false);
  const blobRef = useRef(null);
  const dialogRef = useRef(null);

  useEffect(() => {
    let active = true;
    fetch(photo)
      .then((r) => r.blob())
      .then((blob) => {
        if (!active) return;
        blobRef.current = blob;
        if (typeof navigator !== "undefined" && navigator.canShare) {
          const file = new File([blob], "media-and-communication-photo.jpg", { type: "image/jpeg" });
          setCanNativeShare(Boolean(navigator.share && navigator.canShare({ files: [file] })));
        }
      })
      .catch(() => {});

    if (isCloudSharingConfigured) {
      uploadBoothPhoto(photo, filterId)
        .then((url) => {
          if (!active) return;
          setShareUrl(url);
          setUploadState("ready");
        })
        .catch(() => {
          if (active) setUploadState("error");
        });
    }
    return () => {
      active = false;
    };
  }, [photo, filterId]);

  // Escape to close + basic focus management
  useEffect(() => {
    const prevActive = document.activeElement;
    dialogRef.current?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      prevActive?.focus?.();
    };
  }, [onClose]);

  const handleShare = async () => {
    if (!blobRef.current || !navigator.share) return;
    const file = new File([blobRef.current], "media-and-communication-photo.jpg", { type: "image/jpeg" });
    try {
      await navigator.share({
        title: "Media and Communication Club — Science Day",
        text: "My Science Day photo at Media and Communication Club!",
        files: [file],
      });
    } catch {
      // user cancelled share sheet
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-black/90 backdrop-blur-xl overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="result-title"
        initial={{ scale: 0.92, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        className="max-w-4xl w-full my-auto bg-zinc-900 rounded-3xl overflow-hidden shadow-2xl border border-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-400"
      >
        <div className="flex flex-col md:flex-row">
          <div className="flex-1 p-3 flex items-center bg-black/40">
            <img
              src={photo}
              alt="Your captured Science Day photo"
              className="w-full h-auto max-h-[55vh] md:max-h-[70vh] object-contain rounded-2xl"
            />
          </div>

          <div className="w-full md:w-80 p-6 sm:p-7 flex flex-col items-center justify-center gap-5 text-center">
            <img src="/club-logo.webp" alt="Media and Communication Club" className="h-11 w-auto rounded-lg" />
            <div className="space-y-1.5">
              <h3 id="result-title" className="text-2xl font-display font-bold text-white">
                {t.greatShot}
              </h3>
              <p className="text-sm text-zinc-400">
                {isCloudSharingConfigured ? t.scanDesc : t.offlineShare}
              </p>
            </div>

            {isCloudSharingConfigured && (
              <div className="min-h-[176px] flex items-center justify-center">
                {uploadState === "ready" && shareUrl ? (
                  <div className="space-y-2 flex flex-col items-center">
                    <div className="p-3 bg-white rounded-2xl">
                      <QRCodeSVG value={shareUrl} size={148} level="M" />
                    </div>
                    <a
                      href={shareUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-purple-300 inline-flex items-center gap-1 hover:underline"
                    >
                      {t.openOriginal} <ExternalLink size={12} />
                    </a>
                  </div>
                ) : uploadState === "uploading" ? (
                  <div className="flex items-center gap-2 text-sm text-zinc-400">
                    <Loader2 className="w-4 h-4 animate-spin" /> {t.uploading}
                  </div>
                ) : (
                  <p className="text-xs text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
                    {t.uploadFailed}
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-col w-full gap-2.5 pt-1">
              <a href={photo} download="media-and-communication-photo.jpg" className="btn-primary w-full">
                <Download size={18} /> {t.download}
              </a>
              <div className="grid grid-cols-2 gap-2.5">
                {canNativeShare && (
                  <button type="button" onClick={handleShare} className="btn-outline w-full">
                    <Share2 size={16} /> {t.share}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className={`btn-outline w-full ${canNativeShare ? "" : "col-span-2"}`}
                >
                  <Printer size={16} /> {t.print}
                </button>
              </div>
              <button type="button" onClick={onClose} className="btn-outline w-full mt-1">
                <RotateCcw size={16} /> {t.another}
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
