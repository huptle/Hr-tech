// NUI-1: copy the new UI (UI/) into public/hrms-app/ so the Next.js app serves it
// at /hrms-app/ on the same address as the API (one sign-in, no cross-site calls).
// Runs automatically before `npm run dev` and `npm run build`. UI/ stays the source.
import { cpSync, existsSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "UI");
const dest = join(root, "public", "hrms-app");

if (!existsSync(src)) {
  console.log("[copy-ui] UI/ not found, skipping");
  process.exit(0);
}
rmSync(dest, { recursive: true, force: true });
cpSync(src, dest, { recursive: true });
console.log("[copy-ui] UI/ copied to public/hrms-app/");
