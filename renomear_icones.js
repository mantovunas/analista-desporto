/**
 * Renomeia todos os ficheiros em icons/clubs/ para o padrão esperado pelo site.
 * Padrão: "Nome Exacto da Equipa.png" (igual ao historico/equipas.csv)
 *
 * Como usar:
 * 1. Faz backup da pasta icons/clubs/ (por segurança)
 * 2. Corre: node renomear_icones.js
 * 3. Verifica o relatório — se tudo ok, apaga a pasta de backup
 */

const fs = require('fs');
const path = require('path');

const ICONS_DIR = path.join(__dirname, 'icons', 'clubs');
const BACKUP_DIR = path.join(__dirname, 'icons', 'clubs_backup_' + Date.now());
const EQUIPAS_CSV = path.join(__dirname, 'historico', 'equipas.csv');
const PREVISOES_CSV = path.join(__dirname, 'historico', 'previsoes.csv');
const SUGESTOES_CSV = path.join(__dirname, 'historico', 'sugestoes.csv');
const OUTRAS_LIGAS_CSV = path.join(__dirname, 'historico', 'outras_ligas.csv');
const SIMULACAO_CSV = path.join(__dirname, 'historico', 'simulacao.csv');

// Normalização para comparar nomes (igual ao index.html)
function normalizeForMatch(name) {
  return name
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[/\\:*?"<>|]/g, "")
    .replace(/[._-]/g, " ")
    .replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fc|fk|sk|bk|if|ff|gf|id|ik|bk|tb|tv|vs|sv|tsg|vfb|vfl|rb|sv)\b\.?/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Normalização para nome de ficheiro final
function iconFileName(teamName) {
  return teamName.trim()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[/\\:*?"<>|]/g, "")
    .replace(/\s+/g, " ") + ".png";
}

// Lê CSV
function readCsvSync(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.trim().split('\n');
  if (lines.length < 2) return [];
  const headers = lines[0].split(',');
  return lines.slice(1).map(line => {
    const values = line.split(',');
    const obj = {};
    headers.forEach((h, i) => obj[h] = (values[i] || '').trim());
    return obj;
  });
}

// Coleta todos os nomes de equipas esperados
function collectExpectedTeams() {
  const teams = new Map(); // normalized -> {original, league}

  const add = (name, league) => {
    if (!name) return;
    const key = normalizeForMatch(name);
    if (!teams.has(key)) teams.set(key, { original: name.trim(), league: league || '' });
  };

  // equipas.csv (lista mestra)
  readCsvSync(EQUIPAS_CSV).forEach(r => add(r.equipa, r.liga));
  // previsoes.csv
  readCsvSync(PREVISOES_CSV).forEach(r => { add(r.casa); add(r.fora); });
  // sugestoes.csv
  readCsvSync(SUGESTOES_CSV).forEach(r => { add(r.casa); add(r.fora); });
  // outras_ligas.csv
  readCsvSync(OUTRAS_LIGAS_CSV).forEach(r => { add(r.casa); add(r.fora); });
  // simulacao.csv
  readCsvSync(SIMULACAO_CSV).forEach(r => add(r.equipa));

  return teams;
}

// Similaridade simples (Jaccard de palavras)
function similarity(a, b) {
  const wa = new Set(a.split(' ').filter(w => w.length > 1));
  const wb = new Set(b.split(' ').filter(w => w.length > 1));
  if (wa.size === 0 && wb.size === 0) return 1;
  if (wa.size === 0 || wb.size === 0) return 0;
  let inter = 0;
  wa.forEach(w => { if (wb.has(w)) inter++; });
  const union = wa.size + wb.size - inter;
  return inter / union;
}

// Mapeamentos manuais: chave = nome do ficheiro original (sem extensão, lowercase, só alfanumérico e _-)
// O script normaliza a chave do ficheiro para comparar
const MANUAL_MAP_RAW = {
  // Inglês
  'afcbournemouth': 'Bournemouth',
  'chelsea_logo': 'Chelsea',
  'logo_arsenal': 'Arsenal',
  'logo_arouca': 'Arouca',
  'logo_moreirense': 'Moreirense FC',
  'logo_boavista_fc': 'Boavista',
  'logo_como_1907_2019': 'Como',
  'logo_nac_breda': 'NAC Breda',
  'logo_of_ac_monza': 'Monza',
  'logo_parma_calcio': 'Parma',
  'liverpool_logo': 'Liverpool',
  'fulham-fc-1-logo-png-transparent': 'Fulham',
  'everton_fc_logo_2014': 'Everton',
  'leicester_city_crest': 'Leicester City',
  'luton_town_fc': 'Luton Town',
  'middlesbrough_logo': 'Middlesbrough',
  'oxford_logo': 'Oxford',
  'plymouth_argyle_fc': 'Plymouth Argyle',
  'portsmouth_fc': 'Portsmouth',
  'preston_north_end_fc': 'Preston North End',
  'stoke_city_fc': 'Stoke City',
  'sunderland_afc': 'Sunderland',
  'swansea_city_afc_logo': 'Swansea City',
  'watford_fc_logo': 'Watford',
  'west_bromwich_albion': 'West Bromwich Albion',
  'west_ham_united_fc_logo': 'West Ham United',
  'wolverhampton_wanderers': 'Wolverhampton Wanderers',
  'wrexham_fc_logo': 'Wrexham AFC',
  'bolton_wanderers_fc_new_logo': 'Bolton Wanderers',
  'blackburn-rovers-logo': 'Blackburn Rovers',
  'birmingham_city_fc': 'Birmingham City',
  'brentford_fc': 'Brentford',
  'bristol-city': 'Bristol City',
  'burnley_f.c._logo': 'Burnley',
  'coventry_city_fc': 'Coventry City',
  'crystal_palace_fc_logo': 'Crystal Palace',
  'derby_county_fc': 'Derby County',
  'hull_city_afc_new_logo': 'Hull City',
  'ipswich_town_fc': 'Ipswich Town',
  'leeds_united_logo': 'Leeds United',
  'lincoln_city_fc': 'Lincoln City',
  'millwall_football_club_logo': 'Millwall',
  'norwich_city_fc': 'Norwich City',
  'nottingham_forest': 'Nottingham Forest',
  'queens_park_rangers_crest_2016': 'Queens Park Rangers',
  'sheffield_united_fc': 'Sheffield United',
  // Espanhol
  'athletic-club': 'Athletic Club',
  'atletico_madrid_logo': 'Atlético Madrid',
  'barcelona': 'Barcelona',
  'ca_osasuna': 'CA Osasuna',
  'celta_de_vigo': 'Celta Vigo',
  'deportivo_alaves_logo': 'Deportivo Alavés',
  'deportivo_de_la_coruña': 'Deportivo La Coruña',
  'elche': 'Elche CF',
  'girona_fc': 'Girona',
  'getafe_logo': 'Getafe',
  'levante': 'Levante',
  'rcd_espanyol_logo': 'Espanyol',
  'rcd_mallorca': 'Mallorca',
  'rayo_vallecano_de_madrid': 'Rayo Vallecano de Madrid',
  'real_betis_balompié': 'Real Betis Balompié',
  'real_madrid': 'Real Madrid',
  'real_oviedo': 'Real Oviedo',
  'real_sociedad_de_futbol': 'Real Sociedad de Fútbol',
  'real_valladolid_cf': 'Real Valladolid',
  'sevilla_cf': 'Sevilla',
  'valencia_cf_logo_original': 'Valencia',
  'villareal': 'Villarreal',
  'racing_santander': 'Real Racing Club de Santander',
  // Italiano
  'ac_milan': 'AC Milan',
  'as_roma_logo': 'AS Roma',
  'atalanta_bergamasca_calcio_logo': 'Atalanta BC',
  'bologna': 'Bologna',
  'cagliari_calcio_logo_2015': 'Cagliari',
  'cremonese': 'Cremonese',
  'empoli_fc_logo_2021': 'Empoli',
  'fiorentina': 'Fiorentina',
  'genoa': 'Genoa',
  'inter_milao_logo': 'Inter Milan',
  'juventus_fc_2017_logo': 'Juventus',
  'koln': '1. FC Köln',
  'lazio': 'Lazio',
  'lecce': 'Lecce',
  'monza': 'Monza',
  'napoli': 'Napoli',
  'sassuolo': 'Sassuolo',
  'torino': 'Torino',
  'udinese': 'Udinese',
  'venezia': 'Venezia',
  // Alemão
  'bayern-munchen': 'Bayern Munich',
  'bayer-leverkusen': 'Bayer Leverkusen',
  'borussia-dortmund': 'Borussia Dortmund',
  'borussia-monchengladbach': 'Borussia Mönchengladbach',
  'eintracht_frankfurt': 'Eintracht Frankfurt',
  'freiburg': 'SC Freiburg',
  'hoffenheim': 'TSG Hoffenheim',
  'paderborn': 'SC Paderborn',
  'rb-leipzig': 'RB Leipzig',
  'st-pauli': 'St. Pauli',
  'sv-elversberg': 'Elversberg',
  'union-berlin': 'Union Berlin',
  'vfb-stuttgart': 'VfB Stuttgart',
  'vfl-bochum': 'Bochum',
  'werder-bremen': 'Werder Bremen',
  'wolfsburg': 'Wolfsburg',
  // Francês
  'angers': 'Angers',
  'auxerre': 'Auxerre',
  'brest': 'Brest',
  'le_mans': 'Le Mans',
  'le_havre': 'Le Havre',
  'lens': 'RC Lens',
  'lille': 'Lille',
  'lorient': 'Lorient',
  'lyon': 'Lyon',
  'marseille': 'Marseille',
  'metz': 'Metz',
  'monaco': 'AS Monaco',
  'montpellier': 'Montpellier',
  'nantes': 'Nantes',
  'nice': 'Nice',
  'paris-fc': 'Paris FC',
  'paris-saint-germain': 'Paris Saint Germain',
  'reims': 'Reims',
  'rennes': 'Rennes',
  'st-etienne': 'Saint Etienne',
  'strasbourg': 'Strasbourg',
  'toulouse': 'Toulouse',
  'troyes': 'Troyes',
  // Holandês
  'ajax-logo': 'Ajax',
  'ado_den_haag': 'ADO Den Haag',
  'almere_city_fc_logo': 'Almere City',
  'fc_groningen': 'Groningen',
  'fc_utrecht': 'FC Utrecht',
  'fc_volendam_logo': 'Volendam',
  'feyenoord': 'Feyenoord',
  'fortuna_sittard_logo': 'Fortuna Sittard',
  'go_ahead_eagles': 'Go Ahead Eagles',
  'heracles-almelo': 'Heracles',
  'holstein-kiel': 'Holstein Kiel',
  'nec-nijmegen': 'NEC Nijmegen',
  'pec-zwolle': 'Zwolle',
  'psv_eindhoven_escudo': 'PSV Eindhoven',
  'sc_heerenveen': 'Heerenveen',
  'sc_telstar': 'SC Telstar',
  'sparta_rotterdam': 'Sparta Rotterdam',
  'twente': 'FC Twente',
  'waalwijk_logo': 'Waalwijk',
  'wapen_sc_cambuur': 'SC Cambuur',
  // Português
  'avs_futebol_sad_logo': 'AVS',
  'casa-pia-ac-2017-logo': 'Casa Pia',
  'c_d_tonela': 'Tondela',
  'escudo_famaliao': 'Famalicão',
  'estrela-da-amadora': 'CF Estrela da Amadora',
  'f_c_alverca_logo': 'Alverca',
  'f_c_porto_logo': 'Porto',
  'gil_vicente': 'Gil Vicente',
  'logo_estoril-praia': 'GD Estoril Praia',
  'logo_rio_ave': 'Rio Ave FC',
  'logo_santa_clara': 'Santa Clara',
  'logo_cs_maritimo': 'CS Marítimo',
  'moreirense': 'Moreirense FC',
  'rio_ave': 'Rio Ave FC',
  'sporting_clube_de_portugal': 'Sporting Clube de Portugal',
  'sporting_clube_braga': 'Sporting Clube de Braga',
  'vitoria': 'Vitória SC',
  'vitoriaguimaraes': 'Vitória SC',
  'benfica-logo': 'Benfica',
  // Brasileiro
  'athletico-paranaense': 'Athletico Paranaense',
  'atletico_mineiro': 'Atlético Mineiro',
  'bahia': 'EC Bahia',
  'botafogo': 'Botafogo FR',
  'chapecoense': 'Chapecoense AF',
  'clube-do-remo': 'Clube do Remo',
  'corinthians': 'Corinthians',
  'coritiba': 'Coritiba',
  'cruzeiro': 'Cruzeiro',
  'flamengo': 'CR Flamengo',
  'fluminense': 'Fluminense FC',
  'gremio': 'Grêmio FBPA',
  'internacional': 'SC Internacional',
  'mirassol': 'Mirassol FC',
  'palmeiras': 'SE Palmeiras',
  'rb-bragantino': 'RB Bragantino',
  'santos': 'Santos FC',
  'sao-paulo': 'São Paulo FC',
  'vasco-da-gama': 'CR Vasco da Gama',
  'vitoria': 'EC Vitória',
  // Outros mapeamentos genéricos
  'as-monaco': 'AS Monaco',
  'as-saint-etienne': 'Saint Etienne',
  'cardiff_city_fc_2015_logo': 'Cardiff City',
  'fc_nantes_blason_rvb': 'Nantes',
  'fc_schalke_04_logo': 'FC Schalke 04',
  'fc_southampton': 'Southampton',
  'stade-de-reims': 'Reims',
  'sv_elversberg': 'Elversberg',
  'ussassuo_logo2014': 'Sassuolo',
  'vfl_bochum': 'Bochum',
  'wolfsburg': 'Wolfsburg',
};

// Normaliza chave do ficheiro para lookup no MANUAL_MAP_RAW
function normalizeFileKey(name) {
  return name
    .toLowerCase()
    .replace(/\.(png|jpg|jpeg|webp|svg)$/i, '')
    .replace(/[^a-z0-9_\-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

// Normalização mais agressiva para ficheiros com hashes
function normalizeFileForMatch(name) {
  let n = name
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    // Remove hashes tipo .f3b3d2b9
    .replace(/\.[a-f0-9]{6,}\./g, ".")
    .replace(/\.[a-f0-9]{6,}$/g, "")
    // Remove prefixos tipo 150px-
    .replace(/^\d+px-/g, "")
    // Remove sufixos tipo _logo, _crest, _escudo, -logo, -logo_, _2015, _2017, _2019, _2021
    .replace(/[_\-](logo|crest|escudo|badge|icon|png|jpg|jpeg|webp|rgb|original|new|football|club|fc|sad)(\d*)$/g, "")
    .replace(/[_\-](logo|crest|escudo|badge|icon|png|jpg|jpeg|webp|rgb|original|new|football|club|fc|sad)([_\-])/g, " ")
    // Remove extensão
    .replace(/\.(png|jpg|jpeg|webp|svg)$/g, "")
    .replace(/[._-]/g, " ")
    .replace(/\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and|fk|sk|bk|if|ff|gf|id|ik|tb|tv|vs|sv|tsg|vfb|vfl|rb)\b\.?/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Verifica mapeamento manual ANTES da normalização final
  const rawKey = normalizeFileKey(name);
  if (MANUAL_MAP_RAW[rawKey]) return normalizeForMatch(MANUAL_MAP_RAW[rawKey]);
  return n;
}

function main() {
  console.log('═══════════════════════════════════════════════════');
  console.log('  RENAME DE ÍCONES - icons/clubs/');
  console.log('═══════════════════════════════════════════════════\n');

  // 1. Lista ficheiros existentes
  const files = fs.readdirSync(ICONS_DIR)
    .filter(f => /\.(png|jpg|jpeg|webp|svg)$/i.test(f))
    .map(f => f.trim());

  console.log(`📁 Ficheiros encontrados: ${files.length}\n`);

  // 2. Coleta nomes esperados
  const expectedTeams = collectExpectedTeams();
  console.log(`📋 Equipas esperadas (únicas): ${expectedTeams.size}\n`);

  // 3. Cria backup
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  files.forEach(f => {
    fs.copyFileSync(path.join(ICONS_DIR, f), path.join(BACKUP_DIR, f));
  });
  console.log(`💾 Backup criado em: ${BACKUP_DIR}\n`);

  // 4. Match cada ficheiro a uma equipa esperada
  const matches = [];
  const usedExpected = new Set();
  const unmatchedFiles = [];

  files.forEach(file => {
    const ext = path.extname(file).toLowerCase();
    const baseName = path.basename(file, ext);
    const normalizedFile = normalizeFileForMatch(baseName);
    const normalizedFileSimple = normalizeForMatch(baseName);

    // Procura melhor match
    let bestMatch = null;
    let bestScore = 0;

    expectedTeams.forEach((team, normKey) => {
      // Match exato na normalização simples
      if (normKey === normalizedFileSimple) {
        bestMatch = team;
        bestScore = 1;
        return;
      }
      // Match exato na normalização agressiva (para ficheiros com hashes)
      if (normKey === normalizedFile) {
        bestMatch = team;
        bestScore = 1;
        return;
      }
      // Similaridade nas duas normalizações
      const score1 = similarity(normKey, normalizedFile);
      const score2 = similarity(normKey, normalizedFileSimple);
      const score = Math.max(score1, score2);
      if (score > bestScore && score >= 0.55) {
        bestScore = score;
        bestMatch = team;
      }
    });

    if (bestMatch && !usedExpected.has(bestMatch.original)) {
      matches.push({
        oldFile: file,
        oldPath: path.join(ICONS_DIR, file),
        newName: iconFileName(bestMatch.original),
        newPath: path.join(ICONS_DIR, iconFileName(bestMatch.original)),
        team: bestMatch.original,
        league: bestMatch.league,
        score: bestScore,
        ext: ext
      });
      usedExpected.add(bestMatch.original);
    } else {
      unmatchedFiles.push(file);
    }
  });

  // 5. Mostra plano de renomeação
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📝 PLANO DE RENAME (confere antes de confirmar):');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  matches.forEach(m => {
    const same = m.oldFile === m.newName ? ' (já OK)' : '';
    const scoreStr = m.score < 1 ? ` [score: ${(m.score*100).toFixed(0)}%]` : '';
    console.log(`  ${m.oldFile}${scoreStr}`);
    if (!same) console.log(`    → ${m.newName}  # ${m.team} (${m.league})${same}`);
  });

  if (unmatchedFiles.length > 0) {
    console.log('\n⚠️  FICHEIROS SEM MATCH (não renomeados):');
    unmatchedFiles.forEach(f => console.log(`  • ${f}`));
  }

  // Equipas esperadas sem ficheiro
  const missingTeams = [];
  expectedTeams.forEach((team, key) => {
    if (!usedExpected.has(team.original)) missingTeams.push(team);
  });
  if (missingTeams.length > 0) {
    console.log('\n❌ EQUIPAS SEM FICHEIRO (precisas de adicionar):');
    missingTeams.forEach(t => console.log(`  • ${t.original} (${t.league}) → ${iconFileName(t.original)}`));
  }

  // 6. Pergunta confirmação
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  const readline = require('readline').createInterface({ input: process.stdin, output: process.stdout });
  readline.question('\n⚡ Confirma renomeação? (s/N): ', answer => {
    readline.close();
    if (answer.toLowerCase() !== 's' && answer.toLowerCase() !== 'sim') {
      console.log('\n❌ Cancelado. Backup mantido em:', BACKUP_DIR);
      return;
    }

    // 7. Executa renomeação
    let renamed = 0, errors = 0;
    matches.forEach(m => {
      if (m.oldFile === m.newName) return; // já OK
      try {
        // Se o destino já existe (conflito), apaga o antigo primeiro
        if (fs.existsSync(m.newPath)) {
          fs.unlinkSync(m.newPath);
        }
        fs.renameSync(m.oldPath, m.newPath);
        renamed++;
        console.log(`  ✅ ${m.oldFile} → ${m.newName}`);
      } catch (e) {
        errors++;
        console.log(`  ❌ ${m.oldFile}: ${e.message}`);
      }
    });

    console.log(`\n🎉 Concluído: ${renamed} renomeados, ${errors} erros.`);
    console.log(`💾 Backup em: ${BACKUP_DIR}`);
    if (errors === 0) {
      console.log('   (Podes apagar a pasta de backup se tudo estiver bem)');
    }
  });
}

main();