const fs = require('fs');
const path = require('path');

function norm(s) {
  return s.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[\/\\:*?"<>|]/g, "").replace(/[._-]/g, " ")
    .replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g, " ")
    .replace(/\s+/g, " ").trim();
}

const files = fs.readdirSync('icons/clubs').filter(f => /\.(png|jpg|jpeg|webp|svg)$/i.test(f));
const csv = fs.readFileSync('historico/equipas.csv', 'utf8').split('\n').slice(1);
const teams = new Set();
for (const line of csv) {
  const parts = line.split(',');
  if (parts[1]) teams.add(parts[1].trim());
}

const teamNorms = new Set([...teams].map(n => normalizeForMatch(n)));
const fileNorms = new Map();
for (const f of fs.readdirSync('icons/clubs')) {
  if (/\.(png|jpg|jpeg|webp|svg)$/i.test(f)) {
    const base = f.replace(/\.(png|jpg|jpeg|webp|svg)$/i, '');
    const norm = normalizeForMatch(base);
    fileNorms.set(normalizeForMatch(base), f);
  }
}

function normalizeForMatch(name) {
  return name.trim()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[\/\\:*?"<>|]/g, "")
    .replace(/[._-]/g, " ")
    .replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g, " ")
    .replace(/\s+/g, " ").trim();
}

console.log('Teams:', teams.size);
console.log('Files:', fileNorms.size);

const missing = [...teams].filter(t => !fileNorms.has(normalizeForMatch(t)));
console.log('Missing teams:', missing.slice(0, 30));

const extra = [...fileNorms.keys()].filter(f => !new Set([...teams].map(normalizeForMatch)).has(f));
console.log('Extra files:', extra.slice(0, 30));