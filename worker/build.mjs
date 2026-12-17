// Servisi dist/index.js olarak paketler. Mesaj metni panelle aynı koddan (../lib/whatsapp) gelir;
// onun bağımlılıkları (date-fns) worker/node_modules'tan pakete girer, ötekiler dışarıda kalır.
import { fileURLToPath } from "node:url";

import { build } from "esbuild";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

await build({
  entryPoints: [here("src/index.ts")],
  outfile: here("dist/index.js"),
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  alias: { "@": here("..") },
  nodePaths: [here("node_modules")],
  external: ["@supabase/supabase-js", "baileys", "pino", "qrcode"],
  logLevel: "info",
});
