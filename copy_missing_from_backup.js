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

function main() {
  // Mapeamento: nome normalizado esperado -> ficheiro no backup
  const manualMap = {
    'avs': 'avs.png',
    'boavista': 'boavista.png',
    'farense': 's c farense.png',
    'sporting braga': '150px sporting braga.png',
    'sporting portugal': 'sporting portugal.png',
    'tondela': 'c d tondela.png',
    'vitoria': 'vitoria.png',
    'leicester': 'leicester city.png',
    'barcelona': 'barcelona.png',
    'girona': 'girona.png',
    'las palmas': 'las palmas.png',
    'leganes': 'leganes.png',
    'mallorca': 'mallorca.png',
    'oviedo': 'real oviedo.png',
    'valladolid': 'real valladolid.png',
    'villarreal': 'villarreal.png',
    'coventry': 'coventry city.png',
    'hull': 'hull city.png',
    'ipswich': 'ipswich town.png',
    'leeds': 'leeds united.png',
    'luton': 'luton town.png',
    'oxford': 'oxford.png',
    'plymouth': 'plymouth argyle.png',
    'qpr': 'queens park rangers 2016.png',
    'west ham': 'west ham united.png',
    'wolves': 'wolverhampton wanderers.png',
    'az': 'az alkmaar.png',
    'almere city': 'almere city.png',
    "twente '65": 'twente.png',
    'feyenoord rotterdam': 'feyenoord.png',
    'heracles': 'heracles almelo.png',
    'nac breda': 'nac breda.png',
    'nec': 'nec nijmegen.png',
    'nijmegen': 'nijmegen.png',
    'pec zwolle': 'pec zwolle.png',
    'psv': 'psv eindhoven.png',
    'sbv excelsior': 'excelsior.png',
    'cambuur leeuwarden': 'cambuur.png',
    'telstar 1963': 'telstar.png',
    'volendam': 'volendam.png',
    'waalwijk': 'waalwijk.png',
    'willem ii tilburg': 'willem ii tilburg.png',
    'atalanta bc': 'atalanta bergamasca calcio.png',
    'cremonese': 'cremonese.png',
    'empoli': 'empoli.png',
    'internazionale milano': 'internazionale milano.png',
    'pisa': 'pisa.png',
    'us sassuolo calcio': 'sassuolo.png',
    'verona': 'verona.png',
    '1 koln': 'koln.png',
    'bayer 04 leverkusen': 'bayer leverkusen.png',
    'bochum': 'bochum.png',
    'bayern munchen': 'bayern munchen.png',
    'hamburger': 'hsv hamburg.png',
    'heidenheim': 'heidenheim.png',
    'holstein kiel': 'holstein kiel.png',
    'st pauli': 'st pauli.png',
    'wolfsburg': 'wolfsburg.png',
    'metz': 'metz.png',
    'montpellier': 'montpellierhsc.png',
    'nantes': 'nantes blason rvb.png',
    'reims': 'stade reims.png',
    'st etienne': 'st etienne.png',
    'stade brestois 29': 'stade brestois 29.png',
    'stade rennais 1901': 'stade rennais 1901.png',
    'botafogo fr': 'botafogo.png',
    'cr flamengo': 'flamengo.png',
    'cr vasco da gama': 'vasco da gama.png',
    'chapecoense af': 'chapecoense.png',
    'coritiba fbc': 'coritiba.png',
    'cruzeiro ec': 'cruzeiro.png',
    'ec bahia': 'bahia.png',
    'gremio fbpa': 'gremio.png',
    'corinthians paulista': 'corinthians.png',
    'se palmeiras': 'palmeiras.png',
    'atlético madrid': 'atletico madrid.png',
    'athletic': 'athletic.png',
    'bayern munchen': 'bayern munchen.png',
    'hamburger': 'hsv hamburg.png',
    'heidenheim': 'heidenheim.png',
    'holstein kiel': 'holstein kiel.png',
    'st pauli': 'st pauli.png',
    'wolfsburg': 'wolfsburg.png',
    'metz': 'metz.png',
    'montpellier': 'montpellierhsc.png',
    'nantes': 'nantes blason rvb.png',
    'reims': 'stade reims.png',
    'st etienne': 'st etienne.png',
    'stade brestois 29': 'stade brestois 29.png',
    'stade rennais 1901': 'stade rennais 1901.png',
    'botafogo fr': 'botafogo.png',
    'cr flamengo': 'flamengo.png',
    'cr vasco da gama': 'vasco da gama.png',
    'chapecoense af': 'chapecoense.png',
    'coritiba fbc': 'coritiba.png',
    'cruzeiro ec': 'cruzeiro.png',
    'ec bahia': 'ec bahia.png',
    'gremio fbpa': 'gremio.png',
    'corinthians paulista': 'corinthians.png',
    'se palmeiras': 'palmeiras.png',
  };

  // Lista ficheiros no backup
  const backupFiles = fs.readdirSync(BACKUP_DIR)
    .filter(f => /\.(png|jpg|jpeg|webp|svg)$/i.test(f));

  // Cria mapa: nome normalizado do ficheiro -> ficheiro original
  const backupMap = new Map();
  for (const file of fs.readdirSync(BACKUP_DIR)) {
    if (!/\.(png|jpg|jpeg|webp|svg)$/i.test(file)) continue;
    const base = file.replace(/\.(png|jpg|jpeg|webp|svg)$/i, '');
    const n = base.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[\/\\:*?"<>|]/g,"").replace(/[._-]/g," ").replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g," ").replace(/\s+/g," ").trim();
    if (!backupMap.has(n)) backupMap.set(n, file);
  }

  console.log('Ficheiros no backup:', backupMap.size);

  // Copia ficheiros
  let copied = 0;
  for (const [expectedNorm, backupFile] of Object.entries(manualMap)) {
    const src = path.join(BACKUP_DIR, backupFile);
    const dest = path.join(ICONS_DIR, expectedNorm + ".png");

    if (fs.existsSync(dest)) {
      console.log('⏭️  Já existe:', expectedNorm);
      continue;
    }

    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(ICONS_DIR, expectedNorm + ".png"));
      console.log('✅', expectedNorm, '<-', backupFile);
    } else {
      console.log('❌', expectedNorm, 'FALTA NO BACKUP:', backupFile);
    }
  }
  console.log('Fim');
}

main();