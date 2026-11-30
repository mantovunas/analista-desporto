const fs = require('fs');
const path = require('path');

const BACKUP_DIR = path.join(__dirname, 'icons', 'clubs_backup_1796036942495');

function norm(s) {
  return s.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[\/\\:*?"<>|]/g, "").replace(/[._-]/g, " ")
    // Remove hashes/IDs (strings alfanuméricas de 6+ chars que parecem hashes)
    .replace(/\b[a-f0-9]{6,}\b/gi, "")
    .replace(/\b\d{6,}\b/g, "")
    // Remove sufixos comuns
    .replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv|logo|crest|escudo|badge|icon|png|jpg|jpeg|webp|svg|rgb|original|new|football|sad)\b\.?/g, " ")
    .replace(/\s+/g, " ").trim();
}

function main() {
  const files = fs.readdirSync(path.join(__dirname, 'icons', 'clubs_backup_1796036942495'))
    .filter(f => /\.(png|jpg|jpeg|webp|svg)$/i.test(f));

  console.log('Ficheiros no backup:', files.length);

  let renamed = 0;
  for (const file of fs.readdirSync(path.join(__dirname, 'icons', 'clubs_backup_1796036942495'))) {
    if (!/\.(png|jpg|jpeg|webp|svg)$/i.test(file)) continue;
    const base = file.replace(/\.(png|jpg|jpeg|webp|svg)$/i, '');
    const ext = path.extname(file);
    const normName = norm(base);
    const newName = normName + path.extname(file).toLowerCase();

    if (file === normName + path.extname(file)) continue;

    const oldPath = path.join(__dirname, 'icons', 'clubs_backup_1796036942495', file);
    const newPath = path.join(__dirname, 'icons', 'clubs_backup_1796036942495', norm(file) + path.extname(file).toLowerCase());

    // Se o destino já existe, apaga o antigo (duplicado)
    if (fs.existsSync(newPath)) {
      fs.unlinkSync(path.join(__dirname, 'icons', 'clubs_backup_1796036942495', file));
      console.log('🗑️  Duplicado:', file);
      continue;
    }

    try {
      fs.renameSync(
        path.join(__dirname, 'icons', 'clubs_backup_1796036942495', file),
        newPath
      );
      console.log('✅', file, '->', path.basename(newPath));
    } catch (e) {
      console.log('❌', file, e.message);
    }
  }
  console.log('Fim renomeação backup');
}
main();