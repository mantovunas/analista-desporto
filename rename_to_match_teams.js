const fs = require('fs');
const path = require('path');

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

function normalizeForMatch(name) {
  return name.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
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
  const add = (n, l) => { if(!n) return; const k = normalizeForMatch(n); if(!teams.has(k)) teams.set(k, {o:n.trim(), l:l||''}); };

  const csvs = [
    {p: 'historico/equipas.csv', f: ['equipa'], lg: 'liga'},
    {p: 'historico/previsoes.csv', f: ['casa','fora']},
    {p: 'historico/sugestoes.csv', f: ['casa','fora']},
    {p: 'historico/outras_ligas.csv', f: ['casa','fora']},
    {p: 'historico/simulacao.csv', f: ['equipa']}
  ];

  const readCsv = (p) => {
    if (!fs.existsSync(p)) return [];
    const c = fs.readFileSync(p, 'utf8');
    const L = c.trim().split('\n');
    if (L.length < 2) return [];
    const H = L[0].split(',');
    return L.slice(1).map(l => { const v = l.split(','); const o = {}; H.forEach((h,i) => o[H[i]] = (v[i]||'').trim()); return o; });
  }

  for(const c of csvs) {
    const d = readCsv(path.join(__dirname, c.p));
    for(const r of d) for(const f of c.f) if(r[f]) add(r[f], c.lg ? r[c.lg] : '');
  }

  console.log('Equipas únicas:', teams.size);

  // 2. Lista ficheiros atuais
  const ICONS_DIR = path.join(__dirname, 'icons', 'clubs');
  const files = fs.readdirSync(path.join(__dirname, 'icons', 'clubs'))
    .filter(f => /\.(png|jpg|jpeg|webp|svg)$/i.test(f));

  // Mapa: nome atual normalizado -> ficheiro
  const fileMap = new Map();
  for (const f of fs.readdirSync(path.join(__dirname, 'icons', 'clubs'))) {
    if (!/\.(png|jpg|jpeg|webp|svg)$/i.test(f)) continue;
    const base = f.replace(/\.(png|jpg|jpeg|webp|svg)$/i, '');
    const norm = normalizeForMatch(base);
    if (!fileMap.has(norm)) fileMap.set(norm, f);
  }

  // Para cada equipa, encontra o ficheiro correspondente e renomeia
  for (const [norm, team] of teams) {
    const original = team.o;
    const liga = team.l;
    const expectedNorm = normalizeForMatch(original);
    const expectedFile = norm(original) + ".png";
    const destPath = path.join(__dirname, 'icons', 'clubs', expectedFile);

    if (fs.existsSync(destPath)) continue;

    let found = null;
    for (const f of fs.readdirSync(path.join(__dirname, 'icons', 'clubs'))) {
      if (!/\.(png|jpg|jpeg|webp|svg)$/i.test(f)) continue;
      const base = f.replace(/\.(png|jpg|jpeg|webp|svg)$/i, '');
      const fnorm = normalizeForMatch(base);
      const targetNorm = normalizeForMatch(original);
      if (fnorm === targetNorm || fnorm.includes(targetNorm) || targetNorm.includes(fnorm)) {
        found = f;
        break;
      }
    }

    if (found) {
      fs.renameSync(
        path.join(__dirname, 'icons', 'clubs', found),
        path.join(__dirname, 'icons', 'clubs', norm(original) + ".png")
      );
      console.log('✅', original, '->', norm(original) + ".png");
    } else {
      console.log('❌', original, 'FALTA');
    }
  }
  console.log('Fim');
}

function normalizeForMatch(name) {
  return name.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[\/\\:*?"<>|]/g, "").replace(/[._-]/g, " ")
    .replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g, " ")
    .replace(/\s+/g, " ").trim();
}

function norm(s) {
  return s.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[\/\\:*?"<>|]/g, "").replace(/[._-]/g, " ")
    .replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g, " ")
    .replace(/\s+/g, " ").trim();
}

main();