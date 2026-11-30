const fs = require('fs');
const path = require('path');

const BACKUP_DIR = path.join(__dirname, 'icons', 'clubs_backup_1796036942495');
const ICONS_DIR = path.join(__dirname, 'icons', 'clubs');

function norm(s) {
  return s.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[\/\\:*?"<>|]/g, "").replace(/[._-]/g, " ")
    .replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g, " ")
    .replace(/\s+/g, " ").trim();
}

function readCsv(p) {
  if (!fs.existsSync(p)) return [];
  const c = fs.readFileSync(p, 'utf8');
  const L = c.trim().split('\n');
  if (L.length < 2) return [];
  const H = L[0].split(',');
  return L.slice(1).map(l => {
    const v = l.split(',');
    const o = {};
    H.forEach((h,i) => o[H[i]] = (v[i]||'').trim());
    return o;
  });
}

function main() {
  const teams = new Map();
  const add = (n, l) => { if(!n) return; const k = norm(n); if(!teams.has(k)) teams.set(k, {o:n.trim(), l:l||''}); };

  const csvs = [
    {p: path.join(__dirname, 'historico', 'equipas.csv'), f: ['equipa'], lg: 'liga'},
    {p: path.join(__dirname, 'historico', 'previsoes.csv'), f: ['casa','fora']},
    {p: path.join(__dirname, 'historico', 'sugestoes.csv'), f: ['casa','fora']},
    {p: path.join(__dirname, 'historico', 'outras_ligas.csv'), f: ['casa','fora']},
    {p: path.join(__dirname, 'historico', 'simulacao.csv'), f: ['equipa']}
  ];

  for(const c of csvs) {
    const d = readCsv(c.p);
    for(const r of d) for(const f of c.f) if(r[f]) add(r[f], c.lg ? r[c.lg] : '');
  }

  console.log('Equipas:', teams.size);

  // Backup map
  const backupMap = new Map();
  for(const f of fs.readdirSync(path.join(__dirname, 'icons', 'clubs_backup_1796036942495'))) {
    if(!/\.(png|jpg|jpeg|webp|svg)$/i.test(f)) continue;
    const k = f.replace(/\.(png|jpg|jpeg|webp|svg)$/i, '');
    const n = norm(k);
    if(!backupMap.has(n)) backupMap.set(n, f);
  }

  console.log('Ficheiros backup:', backupMap.size);

  // Limpa destino
  if(fs.existsSync(path.join(__dirname, 'icons', 'clubs'))) {
    for(const f of fs.readdirSync(path.join(__dirname, 'icons', 'clubs'))) fs.unlinkSync(path.join(__dirname, 'icons', 'clubs', f));
  } else {
    fs.mkdirSync(path.join(__dirname, 'icons', 'clubs'), {recursive:true});
  }

  let ok=0, miss=0;
  for(const [k, v] of teams) {
    const fn = norm(v.o) + ".png";
    let found = backupMap.get(norm(v.o));
    if(!found) {
      for(const [k2, v2] of backupMap) {
        if(k2.includes(norm(v.o)) || norm(v.o).includes(k2)) { found=v2; break; }
      }
    }
    if(found) {
      fs.copyFileSync(
        path.join(__dirname, 'icons', 'clubs_backup_1796036942495', found),
        path.join(__dirname, 'icons', 'clubs', norm(v.o)+".png")
      );
      console.log('✅', v.o);
    } else {
      console.log('❌', v.o, 'FALTA');
    }
  }
  console.log('Fim');
}
main();