/**
 * Cria cópias dos ícones com nomes curtos (aliases) para o site funcionar
 * Corre: node add_short_name_icons.js
 */

const fs = require('fs');
const path = require('path');

const ICONS_DIR = path.join(__dirname, 'icons', 'clubs');

// Mapeamento: nome curto -> ficheiro existente (nome completo)
const shortNameMap = {
  // Portugal
  'Braga': 'Sporting Clube de Braga.png',
  'Benfica': 'Benfica.png',
  'Porto': 'Porto.png',
  'Sporting': 'Sporting Clube de Portugal.png',
  'Vitoria SC': 'Vitoria SC.png',
  'Vitoria Guimaraes': 'Vitoria Guimaraes.png',
  'Casa Pia': 'Casa Pia.png',
  'Casa Pia AC': 'Casa Pia AC.png',
  'Estoril': 'GD Estoril Praia.png',
  'Estoril Praia': 'GD Estoril Praia.png',
  'Famalicao': 'Famalicao.png',
  'Farense': 'Farense.png',
  'Moreirense': 'Moreirense FC.png',
  'Gil Vicente': 'Gil Vicente.png',
  'Rio Ave': 'Rio Ave FC.png',
  'Santa Clara': 'Santa Clara.png',
  'Tondela': 'Tondela.png',
  'Boavista': 'Boavista.png',
  'Arouca': 'Arouca.png',
  'Alverca': 'Alverca.png',
  'Nacional': 'CD Nacional.png',
  'Estrela': 'CF Estrela da Amadora.png',
  'Estrela da Amadora': 'CF Estrela da Amadora.png',
  'Chaves': '', // não temos
  'Vizela': '', // não temos
  'Portimonense': '', // não temos
  'Pacos Ferreira': '', // não temos
  'AVS': 'AVS.png',
  'CS Maritimo': 'CS Maritimo.png',
  'Maritimo': 'CS Maritimo.png',

  // Inglaterra
  'Man City': 'Manchester City.png',
  'Man United': 'Manchester United.png',
  'Spurs': 'Tottenham Hotspur.png',
  'Wolves': 'Wolverhampton Wanderers.png',
  'Brighton': 'Brighton & Hove Albion FC.png',
  'Newcastle': 'Newcastle United.png',
  'Nottm Forest': 'Nottingham Forest.png',
  'West Ham': 'West Ham United.png',
  'Sheffield Utd': 'Sheffield United.png',
  'Luton': 'Luton Town.png',
  'Leicester': 'Leicester City.png',
  'Ipswich': 'Ipswich Town.png',
  'Southampton': 'Southampton.png',
  'Palace': 'Crystal Palace.png',
  'Villa': 'Aston Villa.png',
  'Bournemouth': 'Bournemouth.png',
  'Brentford': 'Brentford.png',
  'Fulham': 'Fulham.png',
  'Everton': 'Everton.png',
  'Chelsea': 'Chelsea.png',
  'Arsenal': 'Arsenal.png',
  'Liverpool': 'Liverpool.png',
  'Tottenham': 'Tottenham Hotspur.png',
  'Man City': 'Manchester City.png',
  'Man Utd': 'Manchester United.png',

  // Espanha
  'Real Madrid': 'Real Madrid.png',
  'Barcelona': 'Barcelona.png',
  'Atletico': 'Atletico Madrid.png',
  'Atletico Madrid': 'Atletico Madrid.png',
  'Athletic': 'Athletic Club.png',
  'Athletic Bilbao': 'Athletic Club.png',
  'Betis': 'Real Betis Balompie.png',
  'Sevilla': 'Sevilla.png',
  'Villarreal': 'Villarreal.png',
  'Sociedad': 'Real Sociedad de Futbol.png',
  'Valencia': 'Valencia.png',
  'Getafe': 'Getafe.png',
  'Celta': 'Celta Vigo.png',
  'Rayo': 'Rayo Vallecano de Madrid.png',
  'Mallorca': 'Mallorca.png',
  'Alaves': 'Deportivo Alaves.png',
  'Osasuna': 'CA Osasuna.png',
  'Girona': 'Girona.png',
  'Las Palmas': 'UD Las Palmas.png',
  'Leganes': 'Leganes.png',
  'Espanyol': 'Espanyol.png',
  'Cadiz': '', // não temos
  'Almeria': '', // não temos
  'Granada': '', // não temos
  'Elche': 'Elche CF.png',
  'Levante': 'Levante.png',
  'Oviedo': 'Oviedo.png',
  'Racing': 'Real Racing Club de Santander.png',
  'Racing Santander': 'Real Racing Club de Santander.png',
  'Burgos': '', // não temos
  'Eibar': '', // não temos
  'Huesca': '', // não temos
  'Mirandes': '', // não temos
  'Zaragoza': '', // não temos

  // Itália
  'Inter': 'Inter Milan.png',
  'Inter Milan': 'Inter Milan.png',
  'Milan': 'AC Milan.png',
  'Juventus': 'Juventus.png',
  'Napoli': 'Napoli.png',
  'Roma': 'AS Roma.png',
  'Lazio': 'Lazio.png',
  'Atalanta': 'Atalanta BC.png',
  'Fiorentina': 'Fiorentina.png',
  'Torino': 'Torino.png',
  'Bologna': 'Bologna.png',
  'Udinese': 'Udinese.png',
  'Sassuolo': 'Sassuolo.png',
  'Empoli': 'Empoli.png',
  'Monza': 'Monza.png',
  'Cagliari': 'Cagliari.png',
  'Genoa': 'Genoa.png',
  'Lecce': 'Lecce.png',
  'Parma': 'Parma.png',
  'Verona': '', // não temos
  'Cremonese': 'Cremonese.png',
  'Sampdoria': '', // não temos
  'Salernitana': '', // não temos
  'Spezia': '', // não temos
  'Venezia': 'Venezia.png',

  // Alemanha
  'Bayern': 'Bayern Munich.png',
  'Bayern Munich': 'Bayern Munich.png',
  'Dortmund': 'Borussia Dortmund.png',
  'Borussia Dortmund': 'Borussia Dortmund.png',
  'RB Leipzig': 'RB Leipzig.png',
  'Leverkusen': 'Bayer Leverkusen.png',
  'Bayer Leverkusen': 'Bayer Leverkusen.png',
  'Frankfurt': 'Eintracht Frankfurt.png',
  'Eintracht Frankfurt': 'Eintracht Frankfurt.png',
  'Freiburg': 'SC Freiburg.png',
  'Wolfsburg': 'Wolfsburg.png',
  'Gladbach': 'Borussia Monchengladbach.png',
  'Monchengladbach': 'Borussia Monchengladbach.png',
  'Stuttgart': 'VfB Stuttgart.png',
  'Hoffenheim': 'TSG Hoffenheim.png',
  'Union Berlin': 'Union Berlin.png',
  'Mainz': 'FSV Mainz 05.png',
  'Augsburg': 'Augsburg.png',
  'Bochum': 'Bochum.png',
  'Koln': 'FC Koln.png',
  'Darmstadt': '', // não temos
  'Heidenheim': 'Heidenheim.png',
  'St Pauli': 'St. Pauli.png',
  'Elversberg': 'Elversberg.png',
  'Paderborn': 'SC Paderborn.png',

  // França
  'PSG': 'Paris Saint Germain.png',
  'Paris': 'Paris Saint Germain.png',
  'Marseille': 'Marseille.png',
  'Monaco': 'AS Monaco.png',
  'Lyon': 'Lyon.png',
  'Lille': 'Lille.png',
  'Rennes': 'Rennes.png',
  'Nice': 'Nice.png',
  'Lens': 'RC Lens.png',
  'Reims': 'Reims.png',
  'Strasbourg': 'RC Strasbourg Alsace.png',
  'Brest': 'Brest.png',
  'Nantes': 'Nantes.png',
  'Toulouse': 'Toulouse.png',
  'Montpellier': 'Montpellier.png',
  'Auxerre': 'Auxerre.png',
  'Angers': 'Angers.png',
  'Le Havre': 'Le Havre.png',
  'Metz': '', // não temos
  'Clermont': '', // não temos
  'Lorient': 'Lorient.png',
  'Troyes': 'Troyes.png',

  // Holanda
  'Ajax': 'Ajax.png',
  'PSV': 'PSV Eindhoven.png',
  'Feyenoord': 'Feyenoord.png',
  'AZ': 'AZ Alkmaar.png',
  'Twente': 'FC Twente.png',
  'Utrecht': 'FC Utrecht.png',
  'Vitesse': '', // não temos
  'Sparta': 'Sparta Rotterdam.png',
  'Heerenveen': 'Heerenveen.png',
  'Groningen': 'Groningen.png',
  'Zwolle': 'Zwolle.png',
  'Fortuna': 'Fortuna Sittard.png',
  'Heracles': 'Heracles.png',
  'NEC': 'NEC Nijmegen.png',
  'Go Ahead': 'Go Ahead Eagles.png',
  'Almere': 'Almere City.png',
  'Volendam': 'Volendam.png',
  'Excelsior': 'Excelsior.png',
  'Cambuur': 'SC Cambuur.png',
  'Waalwijk': 'Waalwijk.png',

  // Brasil
  'Flamengo': 'CR Flamengo.png',
  'Palmeiras': 'SE Palmeiras.png',
  'Corinthians': 'Corinthians.png',
  'Sao Paulo': 'Sao Paulo FC.png',
  'Santos': 'Santos FC.png',
  'Gremio': 'Gremio FBPA.png',
  'Internacional': 'SC Internacional.png',
  'Atletico Mineiro': 'Atletico Mineiro.png',
  'Fluminense': 'Fluminense FC.png',
  'Botafogo': 'Botafogo FR.png',
  'Bahia': 'EC Bahia.png',
  'Cruzeiro': 'Cruzeiro.png',
  'Vasco': 'CR Vasco da Gama.png',
  'Bragantino': 'RB Bragantino.png',
  'Athletico': 'Athletico Paranaense.png',
  'Ceara': '', // não temos
  'Fortaleza': '', // não temos
  'Goias': '', // não temos
  'America MG': '', // não temos
  'Avai': '', // não temos
  'Juventude': '', // não temos
  'Coritiba': 'Coritiba.png',
  'Chapecoense': 'Chapecoense AF.png',
  'Sport': '', // não temos
  'Vitoria': 'EC Vitoria.png',
  'Mirassol': 'Mirassol FC.png',

  // Outros
  'Shakhtar': 'Shakhtar Donetsk.png',
  'Dynamo Kiev': '', // não temos
  'Celtic': '', // não temos
  'Rangers': '', // não temos
  'Ajax': 'Ajax.png',
  'Benfica': 'Benfica.png',
  'Porto': 'Porto.png',
  'Sporting': 'Sporting Clube de Portugal.png',
  'Braga': 'Sporting Clube de Braga.png',
};

let created = 0;
let skipped = 0;
let missing = 0;

Object.entries(shortNameMap).forEach(([shortName, sourceFile]) => {
  if (!sourceFile) {
    missing++;
    return;
  }

  const sourcePath = path.join(ICONS_DIR, sourceFile);
  const targetPath = path.join(ICONS_DIR, `${shortName}.png`);

  if (!fs.existsSync(sourcePath)) {
    console.log(`⚠️  Fonte não existe: ${sourceFile} para ${shortName}`);
    missing++;
    return;
  }

  if (fs.existsSync(targetPath)) {
    skipped++;
    return;
  }

  try {
    fs.copyFileSync(sourcePath, targetPath);
    console.log(`✅ ${shortName}.png ← ${sourceFile}`);
    created++;
  } catch (e) {
    console.log(`❌ ${shortName}: ${e.message}`);
    missing++;
  }
});

console.log(`\n📊 Resumo: ${created} criados, ${skipped} já existiam, ${missing} em falta/falha`);