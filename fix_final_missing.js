const fs = require('fs');
const path = require('path');

function norm(s) {
  return s.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[\/\\:*?"<>|]/g, "").replace(/[._-]/g, " ")
    .replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g, " ")
    .replace(/\s+/g, " ").trim();
}

function main() {
  // 1. Renomeia ficheiros existentes com nomes errados
  for (const [wrong, correct] of Object.entries({
    'west ham united': 'west ham',
    'wolves': 'wolves',
    'cambuur': 'cambuur leeuwarden',
    'excelsior': 'sbv excelsior',
    'feyenoord': 'feyenoord rotterdam',
    'nec nijmegen': 'nijmegen',
    'st pauli': 'st pauli',
  })) {
    const wrongFile = path.join(__dirname, 'icons', 'clubs', wrong + '.png');
    const correctFile = path.join(__dirname, 'icons', 'clubs', correct + '.png');
    if (fs.existsSync(wrongFile) && !fs.existsSync(correctFile)) {
      fs.renameSync(wrongFile, correctFile);
      console.log('🔄 Renamed:', wrong, '->', correct);
    }
  }

  // 2. Copia do backup os que faltam
  for (const [key, backupFile] of Object.entries({
    'villarreal': 'villarreal.png',
    'feyenoord rotterdam': 'feyenoord.png',
    'sbv excelsior': 'excelsior.png',
    'cambuur leeuwarden': 'cambuur.png',
    'willem ii tilburg': 'willem ii.png',
    'empoli': 'empoli.png',
    'internazionale milano': 'internazionale milano.png',
    'us sassuolo calcio': 'sassuolo.png',
    'verona': 'verona.png',
    'st etienne': 'st etienne.png',
    'ec bahia': 'ec bahia.png',
    'west ham': 'west ham.png',
    'wolves': 'wolves.png',
  })) {
    const src = path.join(__dirname, 'icons', 'clubs_backup_1796036942495', backupFile);
    const dest = path.join(__dirname, 'icons', 'clubs', key + '.png');
    if (fs.existsSync(path.join(__dirname, 'icons', 'clubs_backup_1796036942495', backupFile)) && !fs.existsSync(path.join(__dirname, 'icons', 'clubs', key + '.png'))) {
      fs.copyFileSync(src, path.join(__dirname, 'icons', 'clubs', key + '.png'));
      console.log('✅ Copied:', key, '<-', backupFile);
    } else if (!fs.existsSync(path.join(__dirname, 'icons', 'clubs_backup_1796036942495', backupFile))) {
      console.log('❌ Not in backup:', key, '(', backupFile, ')');
    }
  }

  console.log('Fim');
}

function norm(s) {
  return s.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[\/\\:*?"<>|]/g, "").replace(/[._-]/g, " ")
    .replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g, " ")
    .replace(/\s+/g, " ").trim();
}

main();