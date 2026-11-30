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
    'west ham': 'west ham united',
    'wolves': 'wolverhampton wanderers',
    'leicester city': 'leicester',
    'fc barcelona': 'barcelona',
    'internazionale milano': 'internazionale milano',
    'us sassuolo calcio': 'sassuolo',
    'verona': 'verona',
    'st etienne': 'st etienne',
    'ec bahia': 'ec bahia',
    'villarreal cf': 'villarreal',
    'feyenoord rotterdam': 'feyenoord',
    'nec nijmegen': 'nijmegen',
    'sbv excelsior': 'excelsior',
    'cambuur leeuwarden': 'cambuur',
    'willem ii tilburg': 'willem ii',
    'empoli': 'empoli',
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
    'villarreal cf': 'villarreal.png',
    'feyenoord rotterdam': 'feyenoord.png',
    'nijmegen': 'nec nijmegen.png',
    'sbv excelsior': 'excelsior.png',
    'cambuur leeuwarden': 'cambuur.png',
    'willem ii tilburg': 'willem ii.png',
    'empoli': 'empoli.png',
    'internazionale milano': 'internazionale milano.png',
    'us sassuolo calcio': 'sassuolo.png',
    'verona': 'verona.png',
    'st etienne': 'st etienne.png',
    'ec bahia': 'ec bahia.png',
  })) {
    const src = path.join(__dirname, 'icons', 'clubs_backup_1796036942495', backupFile);
    const dest = path.join(__dirname, 'icons', 'clubs', norm(key) + '.png');
    if (fs.existsSync(path.join(__dirname, 'icons', 'clubs_backup_1796036942495', backupFile)) && !fs.existsSync(path.join(__dirname, 'icons', 'clubs', norm(key) + '.png'))) {
      fs.copyFileSync(path.join(__dirname, 'icons', 'clubs_backup_1796036942495', backupFile), path.join(__dirname, 'icons', 'clubs', norm(key) + '.png'));
      console.log('✅ Copied from backup:', key, '<-', backupFile);
    }
  }

  console.log('Fim');
}

const fs = require('fs');
const path = require('path');

function norm(s) {
  return s.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[\/\\:*?"<>|]/g, "").replace(/[._-]/g, " ")
    .replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g, " ")
    .replace(/\s+/g, " ").trim();
}

main();