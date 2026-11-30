const fs = require('fs');
const path = require('path');

function norm(s) {
  return s.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[\/\\:*?"<>|]/g, "").replace(/[._-]/g, " ")
    .replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g, " ")
    .replace(/\s+/g, " ").trim();
}

const ICONS_DIR = path.join(__dirname, 'icons', 'clubs');
const BACKUP_DIR = path.join(__dirname, 'icons', 'clubs_backup_1796036942495');

// Map of expected normalized name -> source file in backup
const backupMap = {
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
  'west ham': 'west ham.png',  // doesn't exist in backup
  'wolves': 'wolves.png',  // doesn't exist in backup
};

// Files that exist but need renaming
const renameMap = {
  'west ham united': 'west ham',
  'wolves': 'wolves',
  'cambuur': 'cambuur leeuwarden',
  'excelsior': 'sbv excelsior',
  'feyenoord': 'feyenoord rotterdam',
  'nec nijmegen': 'nijmegen',
  'st pauli': 'st pauli',
};

function norm(s) {
  return s.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[\/\\:*?"<>|]/g, "").replace(/[._-]/g, " ")
    .replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g, " ")
    .replace(/\s+/g, " ").trim();
}

function main() {
  const ICONS_DIR = path.join(__dirname, 'icons', 'clubs');
  const BACKUP_DIR = path.join(__dirname, 'icons', 'clubs_backup_1796036942495');

  // 1. Rename existing files to correct normalized names
  const renameMap = {
    'west ham united': 'west ham',
    'wolves': 'wolves',
    'cambuur': 'cambuur leeuwarden',
    'excelsior': 'sbv excelsior',
    'feyenoord': 'feyenoord rotterdam',
    'nec nijmegen': 'nijmegen',
    'st pauli': 'st pauli',
  };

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

  // 2. Copy missing from backup
  const backupMap = {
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
  };

  let copied = 0;
  for (const [key, backupFile] of Object.entries(backupMap)) {
    const dest = path.join(__dirname, 'icons', 'clubs', key + '.png');
    const src = path.join(__dirname, 'icons', 'clubs_backup_1796036942495', backupFile);
    if (fs.existsSync(path.join(__dirname, 'icons', 'clubs_backup_1796036942495', backupFile)) && !fs.existsSync(path.join(__dirname, 'icons', 'clubs', key + '.png'))) {
      fs.copyFileSync(src, path.join(__dirname, 'icons', 'clubs', key + '.png'));
      console.log('✅ Copied:', key, '<-', backupFile);
    } else if (!fs.existsSync(path.join(__dirname, 'icons', 'clubs_backup_1796036942495', backupFile))) {
      console.log('❌ Not in backup:', key, '(', backupFile, ')');
    }
  }

  // Check final state
  const files = fs.readdirSync(path.join(__dirname, 'icons', 'clubs'))
    .filter(f => /\.(png|jpg|jpeg|webp|svg)$/i.test(f))
    .map(f => f.replace(/\.(png|jpg|jpeg|webp|svg)$/i, ''))
    .map(f => f.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[\/\\:*?"<>|]/g,"").replace(/[._-]/g," ").replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g," ").replace(/\s+/g," ").trim());

  const missing = ['west ham','wolves','villarreal','feyenoord rotterdam','sbv excelsior','cambuur leeuwarden','willem ii tilburg','empoli','internazionale milano','us sassuolo calcio','verona','st etienne','ec bahia'];
  console.log('\nFinal check:');
  for (const m of ['west ham','wolves','villarreal','feyenoord rotterdam','sbv excelsior','cambuur leeuwarden','willem ii tilburg','empoli','internazionale milano','us sassuolo calcio','verona','st etienne','ec bahia']) {
    const normKey = m.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[\/\\:*?"<>|]/g,"").replace(/[._-]/g," ").replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g," ").replace(/\s+/g," ").trim();
    console.log(m, '->', normKey, fileSet.has(normKey) ? 'EXISTS' : 'MISSING');
  }
}

const fs = require('fs');
const path = require('path');
main();