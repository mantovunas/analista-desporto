// Junta SÓ os ficheiros do site numa pasta "dist" (o Cloudflare publica essa pasta).
// Assim nunca vão ficheiros internos (.git, testes, scripts, documentação) nem ficheiros > 25 MB.
import { cpSync, mkdirSync, rmSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, extname } from "node:path";

const RAIZ = process.cwd(), DEST = join(RAIZ, "dist"), MAX = 24 * 1024 * 1024;
const PASTAS = ["icons", "historico", "jogadores", "fantasy", "site", "dna"];
const EXT_RAIZ = new Set([".html", ".js", ".css", ".json", ".webmanifest", ".png", ".svg", ".ico", ".webp", ".jpg", ".jpeg", ".xml"]);
const NAO_RAIZ = /^(package(-lock)?\.json|wrangler\.jsonc?|bundle(\.min)?\.js|temp_.*|debug_.*|playwright\.config\..*|emblemas_.*\.json)$/;
const PERMITIDOS_TXT = new Set(["robots.txt", "ads.txt"]);
const IGNORAR = /(^|\/)(\.git|node_modules|\.github|__pycache__)(\/|$)|(^|\/)dna\/(src|Cargo\.toml|build_wasm\.sh)|icons\/clubs[^/]*backup[^/]*|\.py$|\.md$/i;

rmSync(DEST, { recursive: true, force: true });
mkdirSync(DEST, { recursive: true });
let n = 0, saltados = [];

const filtro = (src) => {
  const rel = src.slice(RAIZ.length + 1).replace(/\\/g, "/");
  if (IGNORAR.test(rel)) return false;
  const st = statSync(src);
  if (st.isFile()) {
    if (st.size > MAX) { saltados.push(rel + " (" + (st.size / 1048576).toFixed(1) + " MB)"); return false; }
    n++;
  }
  return true;
};

for (const f of readdirSync(RAIZ)) {
  const p = join(RAIZ, f), st = statSync(p);
  if (st.isFile()) {
    if (f === "_headers" || f === "_redirects" || PERMITIDOS_TXT.has(f) || (EXT_RAIZ.has(extname(f).toLowerCase()) && !NAO_RAIZ.test(f))) {
      if (filtro(p)) cpSync(p, join(DEST, f));
    }
  }
}
for (const d of PASTAS) {
  const p = join(RAIZ, d);
  if (existsSync(p)) cpSync(p, join(DEST, d), { recursive: true, filter: filtro });
}
console.log("Site montado em dist/: " + n + " ficheiros");
if (saltados.length) console.log("Saltados por serem grandes demais:\n  " + saltados.join("\n  "));
if (!existsSync(join(DEST, "index.html"))) { console.error("ERRO: falta index.html"); process.exit(1); }
