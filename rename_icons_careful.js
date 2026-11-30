// Script para renomear ícones com cuidado - não apaga ficheiros
const fs = require('fs');
const path = require('path');

const ICONS_DIR = path.join(__dirname, 'icons', 'clubs');

function normalizeFileName(name) {
  return name.trim()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[/\\:*?"<>|]/g, "")
    .replace(/[._-]/g, " ")
    .replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function main() {
  const files = fs.readdirSync(ICONS_DIR)
    .filter(f => /\.(png|jpg|jpeg|webp|svg)$/i.test(f));

  // Primeiro, cria um mapa de nome normalizado -> lista de ficheiros originais
  const normMap = new Map();
  for (const file of fs.readdirSync(ICONS_DIR)) {
    if (!/\.(png|jpg|jpeg|webp|svg)$/i.test(file)) continue;
    const base = path.basename(file, path.extname(file));
    const norm = normalizeFileName(path.basename(file, path.extname(file)));
    if (!normMap.has(norm)) normMap.set(norm, []);
    normMap.get(norm).push(file);
  }

  // Para cada nome normalizado, decide qual ficheiro manter
  const keepFiles = new Set();
  const renameMap = new Map(); // oldName -> newName

  for (const [norm, files] of normMap) {
    if (files.length === 1) {
      // Só um ficheiro, mantém
      keepFiles.add(files[0]);
      const ext = path.extname(files[0]).toLowerCase();
      const newName = norm + path.extname(files[0]).toLowerCase();
      if (files[0] !== norm + path.extname(files[0])) {
        // Precisa renomear
        console.log(`📝 ${files[0]} -> ${norm}${path.extname(files[0]).toLowerCase()}`);
      }
    } else {
      // Múltiplos ficheiros para o mesmo nome normalizado
      // Prioriza: 1) sem sufixos como _logo, _crest, etc. 2) menor nome 3) png
      const scored = files.map(f => {
        const base = path.basename(f, path.extname(f));
        let score = 0;
        // Penaliza sufixos comuns
        if (/_logo|_crest|_escudo|_badge|_icon|_png|_jpg|_jpeg|_webp|_svg|_rgb|_original|_new|_football|_club|_fc|_sad$/i.test(base)) score += 10;
        if (/_\d+$/i.test(base)) score += 5; // sufixos numéricos
        if (/\d+px/i.test(base)) score += 20; // 150px- etc
        // Prefere png
        if (path.extname(f).toLowerCase() === '.png') score -= 5;
        // Prefere nomes mais curtos
        score += base.length * 0.1;
        return { file: f, score };
      });
      scored.sort((a, b) => a.score - b.score);
      const keep = scored[0].file;
      keepFiles.add(keep);
      console.log(`📦 ${files.join(', ')} -> mantém ${keep}`);
    }
  }

  // Agora renomeia os ficheiros que precisam
  let renamed = 0;
  for (const file of fs.readdirSync(ICONS_DIR)) {
    if (!/\.(png|jpg|jpeg|webp|svg)$/i.test(file)) continue;
    const base = path.basename(file, path.extname(file));
    const norm = normalizeFileName(base);
    const ext = path.extname(file).toLowerCase();
    const newName = norm + ext;

    if (file === norm + ext) {
      // Já tem o nome correcto
      continue;
    }

    const oldPath = path.join(ICONS_DIR, file);
    const newPath = path.join(ICONS_DIR, newName);

    if (fs.existsSync(newPath)) {
      // O destino já existe - apaga o ficheiro antigo (é duplicado)
      fs.unlinkSync(path.join(ICONS_DIR, file));
      console.log(`🗑️  Removido duplicado: ${file} (já existe ${newName})`);
    } else {
      fs.renameSync(path.join(ICONS_DIR, file), newPath);
      console.log(`✅ ${file} -> ${newName}`);
    }
  }

  console.log('\n✅ Renomeação completa!');
}

main();