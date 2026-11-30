// Script simples para copiar ícones do backup
const fs = require('fs');
const path = require('path');

const BACKUP_DIR = path.join(__dirname, 'icons', 'clubs_backup_1796036942495');
const ICONS_DIR = path.join(__dirname, 'icons', 'clubs');
const CSV_FILES = [
  path.join(__dirname, 'historico', 'equipas.csv'),
  path.join(__dirname, 'historico', 'previsoes.csv'),
  path.join(__dirname, 'historico', 'sugestoes.csv'),
  path.join(__dirname, 'historico', 'outras_ligas.csv'),
  path.join(__dirname, 'historico', 'simulacao.csv'),
];

function normalize(name) {
  return name.trim()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[\/\\:*?"<>|]/g, "")
    .replace(/[._-]/g, " ")
    .replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function readCsv(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.trim().split('\n');
  if (lines.length < 2) return [];
  const headers = lines[0].split(',');
  return lines.slice(1).map(line => {
    const values = line.split(',');
    const obj = {};
    headers.forEach((h, i) => obj[h] = (values[i] || '').trim());
    return obj;
  });
}

function main() {
  // 1. Coleta todas as equipas únicas
  const teams = new Map();
  const add = (name, liga) => {
    if (!name) return;
    const n = normalize(name);
    if (!teams.has(n)) teams.set(n, { original: name.trim(), liga: liga || '' });
  };

  const csvFiles = [
    { path: path.join(__dirname, 'historico', 'equipas.csv'), fields: ['equipa'], ligaField: 'liga' },
    { path: path.join(__dirname, 'historico', 'previsoes.csv'), fields: ['casa', 'fora'] },
    { path: path.join(__dirname, 'historico', 'sugestoes.csv'), fields: ['casa', 'fora'] },
    { path: path.join(__dirname, 'historico', 'outras_ligas.csv'), fields: ['casa', 'fora'] },
    { path: path.join(__dirname, 'historico', 'simulacao.csv'), fields: ['equipa'] },
  );

  for (const f of csvFiles) {
    const data = readCsv(f.path);
    for (const row of data) {
      for (const field of f.fields) {
        if (row[field]) {
          const liga = f.ligaField ? row[f.ligaField] : '';
          add(row[field], liga);
        }
      }
    }
  }

  console.log('📋 Total equipas únicas:', teams.size);

  // 2. Lista ficheiros no backup
  const backupFiles = fs.readdirSync(path.join(__dirname, 'icons', 'clubs_backup_1796036942495'))
    .filter(f => /\.(png|jpg|jpeg|webp|svg)$/i.test(f));

  // Mapa: nome normalizado do ficheiro -> ficheiro original
  const backupMap = new Map();
  for (const file of fs.readdirSync(path.join(__dirname, 'icons', 'clubs_backup_1796036942495'))) {
    if (!/\.(png|jpg|jpeg|webp|svg)$/i.test(file)) continue;
    const base = file.replace(/\.(png|jpg|jpeg|webp|svg)$/i, '');
    const norm = normalize(base);
    if (!backupMap.has(normalize(base))) backupMap.set(normalize(file.replace(/\.(png|jpg|jpeg|webp|svg)$/i, '')), file);
  }

  console.log('📁 Ficheiros no backup:', backupFiles.length);

  // Limpa pasta destino
  const ICONS_DIR = path.join(__dirname, 'icons', 'clubs');
  if (fs.existsSync(ICONS_DIR)) {
    for (const f of fs.readdirSync(ICONS_DIR)) {
      fs.unlinkSync(path.join(ICONS_DIR, f));
    }
  } else {
    fs.mkdirSync(ICONS_DIR, { recursive: true });
  }

  // Copia ficheiros certos
  let copied = 0, missing = 0;
  for (const [norm, { original, liga }] of teams) {
    const expectedNorm = normalize(original);
    const expectedFile = expectedNorm + ".png";

    let foundFile = null;

    // 1. Match exato pelo nome normalizado da equipa
    if (backupMap.has(normalize(original))) {
      foundFile = backupMap.get(normalize(original));
    }

    // 2. Match parcial
    if (!foundFile) {
      for (const [bn, bf] of backupMap) {
        if (bn.includes(normalize(original)) || normalize(original).includes(bn)) {
          foundFile = bf;
          break;
        }
      }
    }

    if (foundFile) {
      fs.copyFileSync(
        path.join(__dirname, 'icons', 'clubs_backup_1796036942495', foundFile),
        path.join(__dirname, 'icons', 'clubs', normalize(original) + ".png")
      );
      console.log('✅', original, '<-', foundFile);
    } else {
      console.log('❌', original, 'EM FALTA');
    }
  }

  console.log('\n✅ Concluído!');
}

main();