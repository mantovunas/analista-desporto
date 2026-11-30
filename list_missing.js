const fs = require('fs');
const path = require('path');

function norm(s) {
  return s.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[\/\\:*?"<>|]/g, "").replace(/[._-]/g, " ")
    .replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g, " ")
    .replace(/\s+/g, " ").trim();
}

function main() {
  const teams = new Set();
  const csv = fs.readFileSync('historico/equipas.csv', 'utf8').split('\n').slice(1);
  for (const line of csv) {
    const parts = line.split(',');
    if (parts[1]) teams.add(parts[1].trim());
  }

  const fileNorms = new Set();
  for (const f of fs.readdirSync('icons/clubs')) {
    if (/\.(png|jpg|jpeg|webp|svg)$/i.test(f)) {
      const base = f.replace(/\.(png|jpg|jpeg|webp|svg)$/i, '');
      fileNorms.add(norm(base));
    }
  }

  const teamsList = [...teams];
  const missing = [];
  for (const t of teamsList) {
    const normTeam = norm(t);
    if (!fileNorms.has(norm(t))) {
      missing.push(t);
    }
  }

  console.log('Total teams:', teams.size);
  console.log('Files in icons/clubs:', fs.readdirSync('icons/clubs').filter(f => /\.(png|jpg|jpeg|webp|svg)$/i.test(f)).length);
  console.log('Missing logos:', missing.length);
  console.log('\nMissing logos:');
  missing.forEach(t => console.log('  - ' + t));
}

main();