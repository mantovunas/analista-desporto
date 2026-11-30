// Verifica cores em falta e logos em falta
const fs = require('fs');
const path = require('path');

const EQUIPAS_CSV = path.join(__dirname, 'historico', 'equipas.csv');
const ICONS_DIR = path.join(__dirname, 'icons', 'clubs');
const INDEX_HTML = path.join(__dirname, 'index.html');

// Lê equipas.csv
const csvContent = fs.readFileSync(EQUIPAS_CSV, 'utf-8');
const lines = csvContent.trim().split('\n');
const teams = lines.slice(1).map(line => {
  const [liga, equipa] = line.split(',');
  return { liga: liga.trim(), equipa: equipa.trim() };
});

// Lê TEAMCOL do index.html - lê a linha completa
const htmlContent = fs.readFileSync(INDEX_HTML, 'utf-8');
const htmlLines = htmlContent.split('\n');
const teamColLine = htmlLines.find(l => l.trim().startsWith('const TEAMCOL='));
if (!teamColLine) {
  console.log('TEAMCOL não encontrado');
  process.exit(1);
}

// Extrai o objeto entre { e };
const start = teamColLine.indexOf('{');
const end = teamColLine.lastIndexOf('}');
const teamColStr = teamColLine.substring(start, end + 1);

// Parser manual para evitar problemas com eval
const TEAMCOL = {};
const pairs = teamColStr.matchAll(/"([^"]+)"\s*:\s*"([^"]+)"/g);
for (const match of pairs) {
  TEAMCOL[match[1]] = match[2];
}

console.log(`TEAMCOL carregado: ${Object.keys(TEAMCOL).length} entradas`);

// Normalização igual à do index.html
function normalizeForMatch(name) {
  return name
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[/\\:*?"<>|]/g, "")
    .replace(/[._-]/g, " ")
    .replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb)\b\.?/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Cria mapa normalizado do TEAMCOL
const teamColNorm = {};
for (const [key, color] of Object.entries(TEAMCOL)) {
  teamColNorm[normalizeForMatch(key)] = color;
}

// Verifica cada equipa
const missingColors = [];
const missingLogos = [];
const foundColors = [];
const foundLogos = [];

// Lista ficheiros de logo existentes
const iconFiles = fs.existsSync(ICONS_DIR)
  ? fs.readdirSync(ICONS_DIR).filter(f => /\.(png|jpg|jpeg|webp|svg)$/i.test(f))
  : [];

const iconFilesNorm = new Set();
iconFiles.forEach(f => {
  const base = f.replace(/\.(png|jpg|jpeg|webp|svg)$/i, '');
  iconFilesNorm.add(normalizeForMatch(base));
});

teams.forEach(({ liga, equipa }) => {
  const norm = normalizeForMatch(equipa);
  const hasColor = !!teamColNorm[norm];
  const hasLogo = iconFilesNorm.has(norm);

  if (hasColor) foundColors.push({ equipa, liga, color: teamColNorm[norm] });
  else missingColors.push({ equipa, liga, normalized: norm });

  if (hasLogo) foundLogos.push({ equipa, liga });
  else missingLogos.push({ equipa, liga, normalized: norm });
});

console.log('═══════════════════════════════════════════════════');
console.log('  RELATÓRIO DE CORES E LOGOS');
console.log('═══════════════════════════════════════════════════\n');

console.log(`📋 Total equipas no equipas.csv: ${teams.length}`);
console.log(`🎨 Cores definidas no TEAMCOL: ${Object.keys(TEAMCOL).length}`);
console.log(`🖼️  Logos em icons/clubs/: ${iconFiles.length}\n`);

console.log(`✅ Equipas COM cor: ${foundColors.length}`);
console.log(`❌ Equipas SEM cor: ${missingColors.length}`);
console.log(`✅ Equipas COM logo: ${foundLogos.length}`);
console.log(`❌ Equipas SEM logo: ${missingLogos.length}\n`);

if (missingColors.length > 0) {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('❌ EQUIPAS SEM COR DEFINIDA:');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  missingColors.forEach(({ equipa, liga, normalized }) => {
    console.log(`  • ${equipa} (${liga}) → chave: "${normalized}"`);
  });
  console.log('');
}

if (missingLogos.length > 0) {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('❌ EQUIPAS SEM LOGO (ficheiro PNG em falta):');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  missingLogos.forEach(({ equipa, liga, normalized }) => {
    console.log(`  • ${equipa} (${liga}) → ficheiro esperado: "${normalized}.png"`);
  });
  console.log('');
}

console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('✅ RESUMO FINAL:');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log(`Cores: ${foundColors.length}/${teams.length} OK (${((foundColors.length/teams.length)*100).toFixed(1)}%)`);
console.log(`Logos: ${foundLogos.length}/${teams.length} OK (${((foundLogos.length/teams.length)*100).toFixed(1)}%)`);