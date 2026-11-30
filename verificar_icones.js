/**
 * Script para verificar se os ícones PNG em icons/clubs/ correspondem
 * aos nomes das equipas no historico/equipas.csv e nos CSVs de histórico.
 *
 * Como usar:
 * 1. Coloca os teus PNGs em icons/clubs/
 * 2. Abre este ficheiro no browser (duplo-clique) OU corre com Node:  node verificar_icones.js
 * 3. Mostra lista de equipas em falta, ficheiros órfãos, e estatísticas.
 */

const fs = require('fs');
const path = require('path');
const csv = require('csv-parser'); // npm install csv-parser (opcional, se correres com Node)

const ICONS_DIR = path.join(__dirname, 'icons', 'clubs');
const EQUIPAS_CSV = path.join(__dirname, 'historico', 'equipas.csv');
const PREVISOES_CSV = path.join(__dirname, 'historico', 'previsoes.csv');
const SUGESTOES_CSV = path.join(__dirname, 'historico', 'sugestoes.csv');
const OUTRAS_LIGAS_CSV = path.join(__dirname, 'historico', 'outras_ligas.csv');
const SIMULACAO_CSV = path.join(__dirname, 'historico', 'simulacao.csv');

// Normalização igual à do index.html
function iconFileName(teamName) {
  return teamName.trim()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[/\\:*?"<>|]/g, "")
    .replace(/\s+/g, " ") + ".png";
}

// Lê CSV síncrono (Node)
function readCsvSync(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.trim().split('\n');
  if (lines.length < 2) return [];
  const headers = lines[0].split(',');
  return lines.slice(1).map(line => {
    const values = line.split(',');
    const obj = {};
    headers.forEach((h, i) => obj[h] = values[i] || '');
    return obj;
  });
}

// Coleta todos os nomes de equipas únicos
function collectTeamNames() {
  const teams = new Set();

  // equipas.csv (lista mestra)
  const equipas = readCsvSync(EQUIPAS_CSV);
  equipas.forEach(r => { if (r.equipa) teams.add(r.equipa.trim()); });

  // previsoes.csv
  const prev = readCsvSync(PREVISOES_CSV);
  prev.forEach(r => { if (r.casa) teams.add(r.casa.trim()); if (r.fora) teams.add(r.fora.trim()); });

  // sugestoes.csv
  const sug = readCsvSync(SUGESTOES_CSV);
  sug.forEach(r => { if (r.casa) teams.add(r.casa.trim()); if (r.fora) teams.add(r.fora.trim()); });

  // outras_ligas.csv
  const out = readCsvSync(OUTRAS_LIGAS_CSV);
  out.forEach(r => { if (r.casa) teams.add(r.casa.trim()); if (r.fora) teams.add(r.fora.trim()); });

  // simulacao.csv
  const sim = readCsvSync(SIMULACAO_CSV);
  sim.forEach(r => { if (r.equipa) teams.add(r.equipa.trim()); });

  return [...teams].sort((a, b) => a.localeCompare(b, 'pt'));
}

// Lista ficheiros PNG na pasta
function listIconFiles() {
  if (!fs.existsSync(ICONS_DIR)) return [];
  return fs.readdirSync(ICONS_DIR)
    .filter(f => f.toLowerCase().endsWith('.png'))
    .map(f => f.trim());
}

function main() {
  console.log('═══════════════════════════════════════════════════');
  console.log('  VERIFICAÇÃO DE ÍCONES DOS CLUBES');
  console.log('═══════════════════════════════════════════════════\n');

  const teamNames = collectTeamNames();
  const iconFiles = listIconFiles();
  const iconFilesSet = new Set(iconFiles.map(f => f.toLowerCase()));

  console.log(`📋 Equipas únicas nos CSVs: ${teamNames.length}`);
  console.log(`📁 Ficheiros PNG em icons/clubs/: ${iconFiles.length}\n`);

  // Verifica cada equipa
  const missing = [];
  const found = [];
  const caseMismatch = [];

  teamNames.forEach(team => {
    const expectedFile = iconFileName(team);
    const expectedLower = expectedFile.toLowerCase();

    if (iconFilesSet.has(expectedLower)) {
      // Verifica se o caso (maiúsculas/minúsculas) bate certo
      const actualFile = iconFiles.find(f => f.toLowerCase() === expectedLower);
      if (actualFile !== expectedFile) {
        caseMismatch.push({ team, expected: expectedFile, actual: actualFile });
      }
      found.push({ team, file: expectedFile });
    } else {
      missing.push({ team, expected: expectedFile });
    }
  });

  // Ficheiros órfãos (existem na pasta mas não correspondem a nenhuma equipa)
  const expectedFilesSet = new Set(teamNames.map(t => iconFileName(t).toLowerCase()));
  const orphaned = iconFiles.filter(f => !expectedFilesSet.has(f.toLowerCase()));

  // Resultados
  console.log(`✅ Encontrados: ${found.length}`);
  console.log(`❌ Em falta: ${missing.length}`);
  console.log(`⚠️  Caso diferente (maiúsc/minúsc): ${caseMismatch.length}`);
  console.log(`🗑️  Órfãos (ficheiros extra): ${orphaned.length}\n`);

  if (missing.length > 0) {
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('❌ EQUIPAS SEM ÍCONE (precisas de criar o PNG):');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    missing.forEach(({ team, expected }) => {
      console.log(`  • ${team}`);
      console.log(`    → Nome do ficheiro esperado: ${expected}`);
    });
    console.log('');
  }

  if (caseMismatch.length > 0) {
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('⚠️  CASO DIFERENTE (funciona mas renomeia para consistência):');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    caseMismatch.forEach(({ team, expected, actual }) => {
      console.log(`  • ${team}`);
      console.log(`    Esperado: ${expected}`);
      console.log(`    Actual:   ${actual}`);
    });
    console.log('');
  }

  if (orphaned.length > 0) {
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🗑️  FICHEIROS ÓRFÃOS (podes apagar ou renomear):');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    orphaned.forEach(f => console.log(`  • ${f}`));
    console.log('');
  }

  // Resumo por liga (se equipas.csv tiver liga)
  const equipas = readCsvSync(EQUIPAS_CSV);
  if (equipas.length && equipas[0].liga) {
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📊 RESUMO POR LIGA:');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    const byLeague = {};
    equipas.forEach(r => {
      if (!r.liga || !r.equipa) return;
      const liga = r.liga.trim();
      const team = r.equipa.trim();
      const hasIcon = found.some(f => f.team === team);
      byLeague[liga] = byLeague[liga] || { total: 0, ok: 0 };
      byLeague[liga].total++;
      if (hasIcon) byLeague[liga].ok++;
    });
    Object.entries(byLeague).sort(([a],[b]) => a.localeCompare(b)).forEach(([liga, stats]) => {
      const pct = stats.total ? Math.round(stats.ok / stats.total * 100) : 0;
      console.log(`  ${liga}: ${stats.ok}/${stats.total} (${pct}%)`);
    });
  }

  console.log('\n═══════════════════════════════════════════════════');
  console.log('  FIM DA VERIFICAÇÃO');
  console.log('═══════════════════════════════════════════════════');
}

main();