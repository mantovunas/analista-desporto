const fs = require('fs');
const path = require('path');

const manualMap = {
  // Premier League
  'west ham united': 'west ham',
  'leicester city': 'leicester',
  'wolverhampton wanderers': 'wolves',
  'brighton & hove albion': 'brighton & hove albion',
  'manchester city': 'manchester city',
  'manchester united': 'manchester united',
  'newcastle united': 'newcastle united',
  'nottingham forest': 'nottingham forest',
  'sheffield united': 'sheffield united',
  'west bromwich albion': 'west bromwich albion',
  'wolverhampton wanderers': 'wolves',

  // La Liga
  'atletico madrid': 'atletico madrid',
  'athletic bilbao': 'athletic',
  'rcd espanyol de barcelona': 'espanyol barcelona',
  'villarreal cf': 'villarreal',
  'real sociedad de futbol': 'real sociedad futbol',
  'rc celta de vigo': 'celta vigo',
  'rc deportivo la coruna': 'deportivo la coruna',
  'rc strasbourg alsace': 'strasbourg alsace',
  'rc lens': 'racing lens',
  'stade brestois 29': 'stade brestois 29',
  'stade rennais fc 1901': 'stade rennais 1901',

  // Serie A
  'acf fiorentina': 'acf fiorentina',
  'bologna fc 1909': 'bologna 1909',
  'cagliari calcio': 'cagliari calcio',
  'como 1907': 'como 1907',
  'fc internazionale milano': 'internazionale milano',
  'frosinone calcio': 'frosinone calcio',
  'genoa cfc': 'genoa cfc',
  'parma calcio 1913': 'parma calcio 1913',
  'ss lazio': 'ss lazio',
  'ssc napoli': 'ssc napoli',
  'us lecce': 'us lecce',
  'us sassuolo calcio': 'us sassuolo calcio',
  'udinese calcio': 'udinese calcio',
  'venezia fc': 'venezia fc',
  'verona': 'verona',
  'ac milan': 'milan',
  'acf fiorentina': 'acf fiorentina',
  'as roma': 'as roma',
  'atalanta bc': 'atalanta bc',
  'bologna fc 1909': 'bologna 1909',
  'cagliari calcio': 'cagliari calcio',
  'como 1907': 'como 1907',
  'cremonese': 'cremonese',
  'empoli': 'empoli',
  'fc internazionale milano': 'internazionale milano',
  'frosinone calcio': 'frosinone calcio',
  'genoa cfc': 'genoa cfc',
  'parma calcio 1913': 'parma calcio 1913',
  'ss lazio': 'ss lazio',
  'ssc napoli': 'ssc napoli',
  'torino fc': 'torino',
  'us lecce': 'us lecce',
  'us sassuolo calcio': 'us sassuolo calcio',
  'udinese calcio': 'udinese calcio',
  'venezia fc': 'venezia fc',
  'verona': 'verona',

  // Bundesliga
  'bayern munchen': 'bayern munich',
  'bayern de munique': 'bayern munich',
  'borussia monchengladbach': 'borussia monchengladbach',
  'eintracht frankfurt': 'eintracht frankfurt',
  'fc augsburg': 'augsburg',
  'fc bayern münchen': 'bayern munich',
  'fc schalke 04': 'schalke 04',
  'hamburger sv': 'hamburger',
  'heidenheim': 'heidenheim',
  'holstein kiel': 'holstein kiel',
  'rb leipzig': 'leipzig',
  'sc freiburg': 'freiburg',
  'sc paderborn 07': 'paderborn 07',
  'sv 07 elversberg': '07 elversberg',
  'sv werder bremen': 'werder bremen',
  'st pauli': 'st pauli',
  'tsg 1899 hoffenheim': '1899 hoffenheim',
  'vfb stuttgart': 'stuttgart',
  'vfl wolfsburg': 'wolfsburg',
  'vfb stuttgart 1893': 'stuttgart',

  // Ligue 1
  'as monaco': 'as monaco',
  'as monaco fc': 'as monaco',
  'as monaco': 'as monaco',
  'as-saint-etienne': 'saint etienne',
  'as-saint-etienne': 'saint etienne',
  'aj auxerre': 'aj auxerre',
  'angers sco': 'angers sco',
  'es troyes ac': 'es troyes',
  'fc lorient': 'lorient',
  'le havre ac': 'le havre',
  'le mans fc': 'le mans',
  'lille osc': 'lille osc',
  'ogc nice': 'ogc nice',
  'olympique lyonnais': 'olympique lyonnais',
  'olympique de marseille': 'olympique marseille',
  'paris fc': 'paris',
  'paris saint-germain fc': 'paris saint germain',
  'rc strasbourg alsace': 'strasbourg alsace',
  'racing club de lens': 'racing lens',
  'reims': 'reims',
  'st etienne': 'st etienne',
  'stade brestois 29': 'stade brestois 29',
  'stade rennais fc 1901': 'stade rennais 1901',
  'toulouse fc': 'toulouse',

  // Eredivisie
  'ado den haag': 'ado den haag',
  'fc groningen': 'groningen',
  'fc utrecht': 'utrecht',
  'fc volendam logo': 'volendam',
  'feyenoord rotterdam': 'feyenoord rotterdam',
  'fortuna sittard': 'fortuna sittard',
  'go ahead eagles': 'go ahead eagles',
  'heracles': 'heracles',
  'nac breda': 'nac breda',
  'nec nijmegen': 'nec nijmegen',
  'pec zwolle': 'pec zwolle',
  'psv eindhoven escudo': 'psv eindhoven',
  'sc heerenveen': 'heerenveen',
  'sc telstar': 'telstar',
  'sparta rotterdam': 'sparta rotterdam',
  'twente': 'twente',
  'waalwijk logo': 'waalwijk',
  'wapen sc cambuur': 'cambuur',
  'zwolle': 'zwolle',

  // Premier League specific
  'afc bournemouth': 'bournemouth',
  'arsenal fc': 'arsenal',
  'aston villa fc': 'aston villa',
  'brentford fc': 'brentford',
  'brighton & hove albion fc': 'brighton & hove albion',
  'burnley': 'burnley',
  'chelsea fc': 'chelsea',
  'coventry city fc': 'coventry city',
  'crystal palace fc': 'crystal palace',
  'everton fc': 'everton',
  'fulham fc': 'fulham',
  'hull city afc': 'hull city',
  'ipswich town fc': 'ipswich town',
  'leeds united fc': 'leeds united',
  'leicester': 'leicester',
  'liverpool fc': 'liverpool',
  'manchester city fc': 'manchester city',
  'manchester united fc': 'manchester united',
  'newcastle united fc': 'newcastle united',
  'nottingham forest fc': 'nottingham forest',
  'southampton': 'southampton',
  'sunderland afc': 'sunderland',
  'tottenham hotspur fc': 'tottenham hotspur',
  'west ham': 'west ham',
  'wolves': 'wolves',
  'man city': 'manchester city',
  'man united': 'manchester united',
  'man utd': 'manchester united',
  'nottm forest': 'nottingham forest',
  'wolves': 'wolves',
  'brighton hove albion': 'brighton & hove albion',
  'brighton and hove albion': 'brighton & hove albion',
  'espanol': 'espanyol',
  'ath bilbao': 'athletic',
  'athletic bilbao': 'athletic',
  'ath madrid': 'atletico madrid',
  'sp lisbon': 'sporting',
  'sporting lisbon': 'sporting',
  'sporting portugal': 'sporting',
  'sp braga': 'braga',
  'sporting braga': 'braga',
  'guimaraes': 'vitoria',
  'vitoria guimaraes': 'vitoria',
  'bayern munich': 'bayern munich',
  'bayern munchen': 'bayern munich',
  'ein frankfurt': 'eintracht frankfurt',
  'mgladbach': 'borussia monchengladbach',
  'paris sg': 'paris saint germain',
  'paris saint-germain': 'paris saint germain',
  'st etienne': 'saint etienne',
  'rennes': 'stade rennais 1901',
  'inter': 'inter',
  'internazionale milano': 'inter',

  // Brasileirão
  'botafogo fr': 'botafogo fr',
  'cr flamengo': 'cr flamengo',
  'cr vasco da gama': 'cr vasco da gama',
  'chapecoense af': 'chapecoense af',
  'clube do remo': 'clube do remo',
  'coritiba fbc': 'coritiba fbc',
  'cruzeiro ec': 'cruzeiro ec',
  'ec bahia': 'ec bahia',
  'ec vitoria': 'ec vitoria',
  'fluminense fc': 'fluminense',
  'gremio fbpa': 'gremio fbpa',
  'mirassol fc': 'mirassol',
  'rb bragantino': 'bragantino',
  'sc corinthians paulista': 'corinthians paulista',
  'sc internacional': 'internacional',
  'se palmeiras': 'se palmeiras',
  'santos fc': 'santos',
  'sao paulo fc': 'sao paulo',
};

function norm(s) {
  return s.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[\/\\:*?"<>|]/g, "").replace(/[._-]/g, " ")
    .replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g, " ")
    .replace(/\s+/g, " ").trim();
}

function main() {
  const ICONS_DIR = path.join(__dirname, 'icons', 'clubs');
  const files = fs.readdirSync(ICONS_DIR)
    .filter(f => /\.(png|jpg|jpeg|webp|svg)$/i.test(f));

  let renamed = 0;
  for (const file of fs.readdirSync(ICONS_DIR)) {
    if (!/\.(png|jpg|jpeg|webp|svg)$/i.test(file)) continue;
    const base = file.replace(/\.(png|jpg|jpeg|webp|svg)$/i, '');
    const ext = path.extname(file).toLowerCase();
    const normName = base.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[\/\\:*?"<>|]/g,"").replace(/[._-]/g," ").replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g," ").replace(/\s+/g," ").trim();
    const newBase = manualMap[normName] || normName;
    const newName = newBase + path.extname(file).toLowerCase();

    if (file === newBase + path.extname(file)) continue;

    const oldPath = path.join(__dirname, 'icons', 'clubs', file);
    const newPath = path.join(__dirname, 'icons', 'clubs', newBase + ext);

    if (fs.existsSync(newPath)) {
      fs.unlinkSync(path.join(__dirname, 'icons', 'clubs', file));
      console.log('🗑️  Duplicado:', file);
      continue;
    }

    try {
      fs.renameSync(oldPath, newPath);
      console.log('✅', file, '->', newBase + path.extname(file).toLowerCase());
    } catch (e) {
      console.log('❌', file, e.message);
    }
  }
  console.log('Fim');
}

main();