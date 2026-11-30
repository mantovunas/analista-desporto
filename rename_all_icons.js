// Script para renomear todos os ícones para corresponder à nova normalização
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

  let renamed = 0;
  let skipped = 0;
  let errors = 0;

  for (const file of files) {
    const ext = path.extname(file);
    const base = path.basename(file, ext);
    const normalized = normalizeFileName(base);
    const newName = normalized + ext.toLowerCase();

    if (file === newName) {
      skipped++;
      continue;
    }

    const oldPath = path.join(ICONS_DIR, file);
    const newPath = path.join(ICONS_DIR, normalized + ext.toLowerCase());

    // Se o destino já existe, apaga o antigo (duplicado)
    if (fs.existsSync(newPath)) {
      try {
        fs.unlinkSync(oldPath);
        console.log(`🗑️  Removido duplicado: ${file} (já existe ${normalized}${ext})`);
        renamed++;
      } catch (e) {
        console.log(`❌ Erro a remover ${file}: ${e.message}`);
        errors++;
      }
      continue;
    }

    try {
      fs.renameSync(oldPath, newPath);
      console.log(`✅ ${file} -> ${normalized}${ext.toLowerCase()}`);
      renamed++;
    } catch (e) {
      console.log(`❌ ${file}: ${e.message}`);
      errors++;
    }
  }

  console.log(`\n📊 Resumo: ${renamed} renomeados, ${skipped} já ok, ${errors} erros`);
}

main();