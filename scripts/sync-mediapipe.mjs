// Copies MediaPipe Hands runtime/WASM/model files from node_modules into public/
// so hand tracking loads same-origin (no jsdelivr CDN dependency, works offline on localhost).
import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "node_modules", "@mediapipe", "hands");
const dest = join(root, "public", "mediapipe", "hands");

if (!existsSync(src)) {
  console.warn("[sync-mediapipe] @mediapipe/hands not installed yet, skipping.");
  process.exit(0);
}

mkdirSync(dest, { recursive: true });
let count = 0;
for (const file of readdirSync(src)) {
  if (/\.(js|wasm|data|tflite|binarypb)$/.test(file) && !file.endsWith(".map")) {
    const target = join(dest, file);
    copyFileSync(join(src, file), target);
    chmodSync(target, 0o644);
    count++;
  }
}
console.log(`[sync-mediapipe] Copied ${count} files to public/mediapipe/hands`);
