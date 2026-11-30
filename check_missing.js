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

// Lê TEAMCOL do index.html
const htmlContent = fs.readFileSync(INDEX_HTML, 'utf-8');
const teamColMatch = htmlContent.match(/const TEAMCOL=(\{.*?\});/s);
if (!teamColMatch) {
  console.log('TEAMCOL não encontrado');
  process.exit(1);
}

const teamColStr = teamColMatch[1];
// Adiciona aspas nas chaves que não têm (para eval funcionar)
const teamColStrFixed = teamColStr.replace(/([a-zA-Z0-9_][a-zA-Z0-9_ '&\.]*?):/g, '"$1":');
const TEAMCOL = eval('(' + teamColStrFixed + ')');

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

// Gera código para adicionar ao TEAMCOL (cores padrão por liga)
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('💡 SUGESTÃO DE CORES PARA ADICIONAR AO TEAMCOL:');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

const leagueDefaultColors = {
  'Liga Portugal': '#1a7a3a',
  'Premier League': '#37003c',
  'La Liga': '#ee252a',
  'Championship': '#e6b800',
  'Eredivisie': '#ff6c00',
  'Serie A': '#0098db',
  'Bundesliga': '#d0091b',
  'Ligue 1': '#0033a0',
  'Brasileirão': '#009b3a'
};

const suggestions = {};
missingColors.forEach(({ equipa, liga, normalized }) => {
  const color = leagueDefaultColors[liga] || '#333333';
  if (!suggestions[normalized]) {
    suggestions[normalized] = { equipa, liga, color };
  }
});

console.log('Copia e adiciona ao TEAMCOL no index.html:\n');
Object.entries(suggestions).forEach(([key, { equipa, liga, color }]) => {
  console.log(`  "${key}": "${color}",  // ${equipa} (${liga})`);
});