import { execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const standaloneDir = path.join(root, ".next", "standalone");
const staticDir = path.join(root, ".next", "static");
const publicDir = path.join(root, "public");
const mcpDir = path.join(root, "mcp");
const outDir = path.join(root, "src-tauri", "resources", "server");

console.log("[tauri] Building Next.js standalone bundle...");
execSync("npm run build", { cwd: root, stdio: "inherit" });

if (!existsSync(path.join(standaloneDir, "server.js"))) {
  throw new Error("Expected .next/standalone/server.js after `npm run build`.");
}

console.log("[tauri] Staging standalone server into src-tauri/resources/server...");
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

cpSync(standaloneDir, outDir, { recursive: true, dereference: true });
// Never ship local developer workspace data or .env files inside the desktop bundle.
rmSync(path.join(outDir, "data"), { recursive: true, force: true });
for (const entry of readdirSync(outDir)) {
  if (entry.startsWith(".env")) {
    rmSync(path.join(outDir, entry), { force: true });
  }
}
if (existsSync(staticDir)) {
  cpSync(staticDir, path.join(outDir, ".next", "static"), { recursive: true });
}
if (existsSync(publicDir)) {
  cpSync(publicDir, path.join(outDir, "public"), { recursive: true });
}
if (existsSync(mcpDir)) {
  cpSync(mcpDir, path.join(outDir, "mcp"), { recursive: true });
}

console.log("[tauri] Server bundle ready.");
