/**
 * Gera a lista completa de nomes de ficheiros esperados para os ícones.
 * Corre com: node gerar_lista_icones.js
 * Cria um ficheiro lista_icones.txt com todos os nomes.
 */

const fs = require('fs');
const path = require('path');

const EQUIPAS_CSV = path.join(__dirname, 'historico', 'equipas.csv');
const PREVISOES_CSV = path.join(__dirname, 'historico', 'previsoes.csv');
const SUGESTOES_CSV = path.join(__dirname, 'historico', 'sugestoes.csv');
const OUTRAS_LIGAS_CSV = path.join(__dirname, 'historico', 'outras_ligas.csv');
const SIMULACAO_CSV = path.join(__dirname, 'historico', 'simulacao.csv');

function iconFileName(teamName) {
  return teamName.trim()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[/\\:*?"<>|]/g, "")
    .replace(/\s+/g, " ") + ".png";
}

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

function main() {
  const teams = new Map(); // name -> {name, league}

  const addTeam = (name, league) => {
    if (!name) return;
    const key = name.trim();
    if (!teams.has(key)) teams.set(key, { name: key, league: league || '' });
  };

  // equipas.csv (lista mestra com liga)
  const equipas = readCsvSync(EQUIPAS_CSV);
  equipas.forEach(r => addTeam(r.equipa, r.liga));

  // previsoes.csv
  const prev = readCsvSync(PREVISOES_CSV);
  prev.forEach(r => { addTeam(r.casa); addTeam(r.fora); });

  // sugestoes.csv
  const sug = readCsvSync(SUGESTOES_CSV);
  sug.forEach(r => { addTeam(r.casa); addTeam(r.fora); });

  // outras_ligas.csv
  const out = readCsvSync(OUTRAS_LIGAS_CSV);
  out.forEach(r => { addTeam(r.casa); addTeam(r.fora); });

  // simulacao.csv
  const sim = readCsvSync(SIMULACAO_CSV);
  sim.forEach(r => addTeam(r.equipa));

  // Ordena por liga e depois por nome
  const sorted = Array.from(teams.values()).sort((a, b) => {
    const la = (a.league || '').localeCompare(b.league || '', 'pt');
    if (la !== 0) return la;
    return a.name.localeCompare(b.name, 'pt');
  });

  // Gera lista
  let output = '# Lista de ícones esperados em icons/clubs/\n';
  output += '# Total: ' + sorted.length + ' equipas\n';
  output += '# Gerado em: ' + new Date().toISOString() + '\n\n';

  let currentLeague = '';
  sorted.forEach(({name, league}) => {
    if (league !== currentLeague) {
      currentLeague = league;
      if (currentLeague) output += '\n# ==== ' + currentLeague + ' ====\n';
    }
    const fileName = iconFileName(name);
    output += fileName + '  # ' + name + '\n';
  });

  const outFile = path.join(__dirname, 'lista_icones.txt');
  fs.writeFileSync(outFile, output, 'utf-8');

  console.log('✅ Lista gerada em:', outFile);
  console.log('📋 Total de equipas:', sorted.length);
  console.log('\nPodes usar esta lista para:');
  console.log('  1. Verificar que PNGs tens de criar');
  console.log('  2. Renomear ficheiros existentes');
  console.log('  3. Dar a um designer para saber exactamente que nomes usar');
}

main();