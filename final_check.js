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
    'inter milan': 'internazionale milano',
    'inter': 'inter',
    'ac milan': 'milan',
    'fc barcelona': 'barcelona',
    'real madrid': 'real madrid',
    'atletico madrid': 'atletico madrid',
    'atlético madrid': 'atletico madrid',
    'manchester city': 'manchester city',
    'manchester united': 'manchester united',
    'tottenham hotspur': 'tottenham hotspur',
    'west ham': 'west ham',
    'wolves': 'wolverhampton wanderers',
    'leicester city': 'leicester',
    'newcastle united': 'newcastle united',
    'liverpool': 'liverpool',
    'arsenal': 'arsenal',
    'chelsea': 'chelsea',
    'everton': 'everton',
    'aston villa': 'aston villa',
    'brentford': 'brentford',
    'brighton & hove albion': 'brighton & hove albion',
    'fulham': 'fulham',
    'crystal palace': 'crystal palace',
    'west bromwich albion': 'west bromwich albion',
    'nottingham forest': 'nottingham forest',
    'ipswich town': 'ipswich town',
    'ipswich': 'ipswich',
    'southampton': 'southampton',
    'luton': 'luton',
    'leicester': 'leicester',
    'sheffield united': 'sheffield united',
    'burnley': 'burnley',
    'watford': 'watford',
    'coventry': 'coventry',
    'hull': 'hull',
    'leeds': 'leeds',
    'lincoln city': 'lincoln city',
    'middlesbrough': 'middlesbrough',
    'norwich city': 'norwich city',
    'oxford': 'oxford',
    'plymouth': 'plymouth',
    'portsmouth': 'portsmouth',
    'preston north end': 'preston north end',
    'queens park rangers': 'queens park rangers',
    'stoke city': 'stoke city',
    'sunderland': 'sunderland',
    'swansea city': 'swansea city',
    'watford': 'watford',
    'coventry': 'coventry',
    'hull': 'hull',
    'leeds': 'leeds',
    'lincoln city': 'lincoln city',
    'middlesbrough': 'middlesbrough',
    'norwich city': 'norwich city',
    'oxford': 'oxford',
    'plymouth': 'plymouth',
    'portsmouth': 'portsmouth',
    'preston north end': 'preston north end',
    'queens park rangers': 'queens park rangers',
    'stoke city': 'stoke city',
    'sunderland': 'sunderland',
    'swansea city': 'swansea city',
    'watford': 'watford',
    'coventry': 'coventry',
    'hull': 'hull',
    'leeds': 'leeds',
    'lincoln city': 'lincoln city',
    'middlesbrough': 'middlesbrough',
    'norwich city': 'norwich city',
    'oxford': 'oxford',
    'plymouth': 'plymouth',
    'portsmouth': 'portsmouth',
    'preston north end': 'preston north end',
    'queens park rangers': 'queens park rangers',
    'stoke city': 'stoke city',
    'sunderland': 'sunderland',
    'swansea city': 'swansea city',
    'watford': 'watford',
    'coventry': 'coventry',
    'hull': 'hull',
    'leeds': 'leeds',
    'lincoln city': 'lincoln city',
    'middlesbrough': 'middlesbrough',
    'norwich city': 'norwich city',
    'oxford': 'oxford',
    'plymouth': 'plymouth',
    'portsmouth': 'portsmouth',
    'preston north end': 'preston north end',
    'queens park rangers': 'queens park rangers',
    'stoke city': 'stoke city',
    'sunderland': 'sunderland',
    'swansea city': 'swansea city',
    'watford': 'watford',
    'coventry': 'coventry',
    'hull': 'hull',
    'leeds': 'leeds',
    'lincoln city': 'lincoln city',
    'middlesbrough': 'middlesbrough',
    'norwich city': 'norwich city',
    'oxford': 'oxford',
    'plymouth': 'plymouth',
    'portsmouth': 'portsmouth',
    'preston north end': 'preston north end',
    'queens park rangers': 'queens park rangers',
    'stoke city': 'stoke city',
    'sunderland': 'sunderland',
    'swansea city': 'swansea city',
    'watford': 'watford',
    'coventry': 'coventry',
    'hull': 'hull',
    'leeds': 'leeds',
    'lincoln city': 'lincoln city',
    'middlesbrough': 'middlesbrough',
    'norwich city': 'norwich city',
    'oxford': 'oxford',
    'plymouth': 'plymouth',
    'portsmouth': 'portsmouth',
    'preston north end': 'preston north end',
    'queens park rangers': 'queens park rangers',
    'stoke city': 'stoke city',
    'sunderland': 'sunderland',
    'swansea city': 'swansea city',
    'watford': 'watford',
    'coventry': 'coventry',
    'hull': 'hull',
    'leeds': 'leeds',
    'lincoln city': 'lincoln city',
    'middlesbrough': 'middlesbrough',
    'norwich city': 'norwich city',
    'oxford': 'oxford',
    'plymouth': 'plymouth',
    'portsmouth': 'portsmouth',
    'preston north end': 'preston north end',
    'queens park rangers': 'queens park rangers',
    'stoke city': 'stoke city',
    'sunderland': 'sunderland',
    'swansea city': 'swansea city',
    'watford': 'watford',
    'coventry': 'coventry',
    'hull': 'hull',
    'leeds': 'leeds',
    'lincoln city': 'lincoln city',
    'middlesbrough': 'middlesbrough',
    'norwich city': 'norwich city',
    'oxford': 'oxford',
    'plymouth': 'plymouth',
    'portsmouth': 'portsmouth',
    'preston north end': 'preston north end',
    'queens park rangers': 'queens park rangers',
    'stoke city': 'stoke city',
    'sunderland': 'sunderland',
    'swansea city': 'swansea city',
    'watford': 'watford',
    'coventry': 'coventry',
    'hull': 'hull',
    'leeds': 'leeds',
    'lincoln city': 'lincoln city',
    'middlesbrough': 'middlesbrough',
    'norwich city': 'norwich city',
    'oxford': 'oxford',
    'plymouth': 'plymouth',
    'portsmouth': 'portsmouth',
    'preston north end': 'preston north end',
    'queens park rangers': 'queens park rangers',
    'stoke city': 'stoke city',
    'sunderland': 'sunderland',
    'swansea city': 'swansea city',
    'watford': 'watford',
    'coventry': 'coventry',
    'hull': 'hull',
    'leeds': 'leeds',
    'lincoln city': 'lincoln city',
    'middlesbrough': 'middlesbrough',
    'norwich city': 'norwich city',
    'oxford': 'oxford',
    'plymouth': 'plymouth',
    'portsmouth': 'portsmouth',
    'preston north end': 'preston north end',
    'queens park rangers': 'queens park rangers',
    'stoke city': 'stoke city',
    'sunderland': 'sunderland',
    'swansea city': 'swansea city',
    'watford': 'watford',
  })) {
    const wrongFile = path.join(__dirname, 'icons', 'clubs', wrong + '.png');
    const correctFile = path.join(__dirname, 'icons', 'clubs', correct + '.png');
    if (fs.existsSync(wrongFile) && !fs.existsSync(correctFile)) {
      fs.renameSync(wrongFile, correctFile);
      console.log('🔄 Renamed:', wrong, '->', correct);
    }
  }

  // Check final state
  const files = fs.readdirSync('icons/clubs')
    .filter(f => /\.(png|jpg|jpeg|webp|svg)$/i.test(f))
    .map(f => f.replace(/\.(png|jpg|jpeg|webp|svg)$/i, ''))
    .map(f => f.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[\/\\:*?"<>|]/g,"").replace(/[._-]/g," ").replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g," ").replace(/\s+/g," ").trim());

  const expected = [
    'villarreal', 'willem ii tilburg', 'verona', 'st etienne', 'ec bahia', 'empoli',
    'us sassuolo calcio', 'internazionale milano', 'west ham', 'wolves',
    'leicester', 'barcelona', 'girona', 'las palmas', 'leganes', 'mallorca',
    'oviedo', 'valladolid', 'villarreal cf', 'coventry', 'hull', 'ipswich', 'leeds',
    'luton', 'oxford', 'plymouth', 'qpr', 'west ham united fc', 'wolverhampton wanderers fc',
    'az', 'almere city', 'fc twente \'65', 'feyenoord rotterdam', 'heracles', 'nac breda',
    'nec', 'nijmegen', 'pec zwolle', 'psv', 'sbv excelsior', 'sc cambuur-leeuwarden',
    'telstar 1963', 'volendam', 'waalwijk', 'willem ii tilburg',
    'acf fiorentina', 'bologna fc 1909', 'cagliari calcio', 'como 1907', 'fc internazionale milano',
    'frosinone calcio', 'genoa cfc', 'parma calcio 1913', 'ss lazio', 'ssc napoli',
    'us lecce', 'us sassuolo calcio', 'udinese calcio', 'verona',
    '1 koln', '1 union berlin', '1 fsv mainz 05', 'bayer 04 leverkusen', 'bochum',
    'borussia dortmund', 'borussia monchengladbach', 'eintracht frankfurt',
    'fc augsburg', 'fc bayern münchen', 'fc schalke 04', 'hamburger sv',
    'heidenheim', 'holstein kiel', 'rb leipzig', 'sc freiburg', 'sc padoborn 07',
    'sv 07 elversberg', 'sv werder bremen', 'st pauli', 'tsg 1899 hoffenheim',
    'vfb stuttgart', 'wolfsburg', 'aj auxerre', 'angers sco', 'es troyes ac',
    'fc lorient', 'le havre ac', 'le mans fc', 'lille osc', 'metz', 'montpellier',
    'nantes', 'ogc nice', 'olympique lyonnais', 'olympique de marseille',
    'paris fc', 'paris saint-germain fc', 'rc strasbourg alsace', 'racing club de lens',
    'reims', 'st etienne', 'stade brestois 29', 'stade rennais fc 1901', 'toulouse fc',
    'botafogo fr', 'ca mineiro', 'ca paranaense', 'cr flamengo', 'cr vasco da gama',
    'chapecoense af', 'clube do remo', 'coritiba fbc', 'cruzeiro ec', 'ec bahia',
    'ec vitoria', 'fluminense fc', 'gremio fbpa', 'mirassol fc', 'rb bragantino',
    'sc corinthians paulista', 'se palmeiras', 'santos fc', 'sao paulo fc'
  ]);

  const fileNorms = new Set();
  for (const f of fs.readdirSync('icons/clubs')) {
    if (/\.(png|jpg|jpeg|webp|svg)$/i.test(f)) {
      const base = f.replace(/\.(png|jpg|jpeg|webp|svg)$/i, '');
      const n = f.trim().toLowerCase().replace(/[._-]/g, ' ').replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g, ' ').replace(/\s+/g, ' ').trim();
      fileNorms.add(n);
    }
  }

  console.log('\n=== FINAL CHECK ===');
  let missing = 0;
  for (const exp of expected) {
    const n = exp.trim().toLowerCase().replace(/[._-]/g, ' ').replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g, ' ').replace(/\s+/g, ' ').trim();
    if (fileNorms.has(n)) {
      console.log('✅', exp);
    } else {
      console.log('❌', exp, 'MISSING');
      missing++;
    }
  }
  console.log(`\nTotal: ${expected.length}, Missing: ${missing}, OK: ${expected.length - missing}`);
}

const fs = require('fs');
const path = require('path');
main();