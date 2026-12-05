// Restores public/club-logo.webp byte-for-byte from src/lib/clubLogoData.js when missing.
// Lets text-only deployment pipelines (e.g. Vercel file-upload API) build without binary uploads.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CLUB_LOGO_BASE64 } from "../src/lib/clubLogoData.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const destDir = join(root, "public");
const dest = join(destDir, "club-logo.webp");
if (!existsSync(dest)) {
  mkdirSync(destDir, { recursive: true });
  writeFileSync(dest, Buffer.from(CLUB_LOGO_BASE64, "base64"));
  console.log("[ensure-logo] Restored public/club-logo.webp");
}
