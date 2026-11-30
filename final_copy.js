const fs = require('fs');
const path = require('path');

function norm(s) {
  return s.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[\/\\:*?"<>|]/g, "").replace(/[._-]/g, " ")
    .replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g, " ")
    .replace(/\s+/g, " ").trim();
}

function main() {
  const ICONS_DIR = path.join(__dirname, 'icons', 'clubs');
  const BACKUP_DIR = path.join(__dirname, 'icons', 'clubs_backup_1796036942495');

  // Files that exist in backup with different names - copy them
  const backupCopies = [
    { key: 'villarreal', backupFile: 'villarreal.png' },
    { key: 'willem ii tilburg', backupFile: 'willem ii.png' },
    { key: 'verona', backupFile: 'verona.png' },
    { key: 'st etienne': 'st etienne.png' },
    { key: 'ec bahia': 'ec bahia.png' },
    { key: 'empoli': 'empoli (2021).png' },
    { key: 'us sassuolo calcio': 'sassuolo.png' },
    { key: 'internazionale milano': 'internazionale milano.png' },
    { key: 'verona': 'verona.png' },
    { key: 'st etienne': 'st etienne.png' },
    { key: 'ec bahia': 'ec bahia.png' },
  ];

  console.log('Checking backup files...');
  const backupFiles = fs.readdirSync(path.join(__dirname, 'icons', 'clubs_backup_1796036942495'))
    .filter(f => /\.(png|jpg|jpeg|webp|svg)$/i.test(f));

  console.log('Available in backup:');
  backupFiles.forEach(f => console.log('  -', f));

  console.log('\n--- Need to add manually (not in backup) ---');
  const missingFromBackup = [
    'villarreal',
    'willem ii tilburg',
    'verona',
    'st etienne',
    'ec bahia',
    'empoli',
    'us sassuolo calcio',
    'internazionale milano',
    'verona',
    'st etienne',
    'ec bahia',
  ];
  console.log(missingFromBackup.join('\n'));

  // Check what we already have
  const existingFiles = fs.readdirSync(path.join(__dirname, 'icons', 'clubs'))
    .filter(f => /\.(png|jpg|jpeg|webp|svg)$/i.test(f))
    .map(f => f.replace(/\.(png|jpg|jpeg|webp|svg)$/i, '').toLowerCase());

  const missingFromFolder = [
    'villarreal',
    'willem ii tilburg',
    'verona',
    'st etienne',
    'ec bahia',
    'empoli',
    'us sassuolo calcio',
    'internazionale milano',
  ].filter(m => !existingFiles.includes(m.trim().toLowerCase().replace(/[._-]/g, ' ').replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g, ' ').replace(/\s+/g, ' ').trim()));

  console.log('\nStill missing from icons/clubs/:');
  console.log(missingFromBackup.join('\n'));
}

const fs = require('fs');
const path = require('path');
main();