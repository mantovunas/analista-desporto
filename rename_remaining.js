/**
 * Renomeia os ficheiros restantes manualmente.
 * Corre na pasta icons/clubs/
 */

const fs = require('fs');
const path = require('path');

const ICONS_DIR = path.join(__dirname, 'icons', 'clubs');

// Mapeamento: ficheiro atual -> novo nome
const renames = {
  // Com hashes/IDs
  'as-saint-etienne.7db0202f.png': 'Saint Etienne.png',
  'athletico-paranaense.3c940eca.png': 'Athletico Paranaense.png',
  'AVS_Futebol_SAD_logo.png': 'AVS.png',
  'bahia.e1395749.png': 'EC Bahia.png',
  'botafogo.c4e2a3c5.png': 'Botafogo FR.png',
  'chapecoense.f3a627ab.png': 'Chapecoense AF.png',
  'clube-atletico-mineiro-de-belo-horizonte-mg-logo.png': 'Atletico Mineiro.png',
  'corinthians.cb37c755.png': 'Corinthians.png',
  'coritiba.c4a44bb1.png': 'Coritiba.png',
  'cremonese.d1134526.png': 'Cremonese.png',
  'cruzeiro.d6af93b5.png': 'Cruzeiro.png',
  'Empoli_FC_logo_(2021).png': 'Empoli.png',
  'Escudo_Famalicão.png': 'Famalicao.png',
  'Excelsior-Rotterdam-rgb.png': 'Excelsior.png',
  'fc-heidenheim.7e4154f6.png': 'Heidenheim.png',
  'fc-metz.32e4cd92.png': 'Metz.png',
  'FC-Nantes-blason-rvb.png': 'Nantes.png',
  'FC_Twente.png': 'FC Twente.png',
  'FC_Volendam_logo.png': 'Volendam.png',
  'flamengo.776b574d.png': 'CR Flamengo.png',
  'Girona_FC.png': 'Girona.png',
  'gremio.615cef98.png': 'Gremio FBPA.png',
  'heracles-almelo.de050ffb.png': 'Heracles.png',
  'holstein-kiel.08dcf4a5.png': 'Holstein Kiel.png',
  'hsv-hamburg-logo-.png': 'Hamburger SV.png',
  'Inter Milão Logo.png': 'Inter Milan.png',
  'Leicester_City_crest.png': 'Leicester City.png',
  'Logo_Boavista_FC.png': 'Boavista.png',
  'Logo_NAC_Breda.png': 'NAC Breda.png',
  'Luton_Town_FC.png': 'Luton Town.png',
  'MontpellierHSC_logo.png': 'Montpellier.png',
  'Oxford logo.png': 'Oxford.png',
  'palmeiras.2e8b6843.png': 'SE Palmeiras.png',
  'pec-zwolle.c01fb7b9.png': 'Zwolle.png',
  'pisa.04d5b7d0.png': 'Pisa.png',
  'Plymouth_Argyle_FC.png': 'Plymouth Argyle.png',
  'RCD_Mallorca.png': 'Mallorca.png',
  'Real_Oviedo.png': 'Oviedo.png',
  'Real_Valladolid_CF.png': 'Valladolid.png',
  'S.C._Farense.png': 'Farense.png',
  'st-pauli.60a426c3.png': 'St. Pauli.png',
  'stade-de-reims.5276b3bc.png': 'Reims.png',
  'UD_Las_Palmas.png': 'Las Palmas.png',
  'vfl-bochum.e06527fb.png': 'Bochum.png',
  'VitoriaGuimaraes.png': 'Vitoria SC.png',
  'Waalwijk logo.png': 'Waalwijk.png',
  'wolfsburg.b0537927.png': 'Wolfsburg.png',
  // Ficheiros que precisam de ajuste de nome
  'Almere_City_FC_logo.png': 'Almere City.png',
  'C.D._Tondela.png': 'Tondela.png',
  'CD_Leganés.png': 'Leganes.png',
  'Alverca.png': 'Alverca.png', // já OK
  'Benfica.png': 'Benfica.png', // já OK
  'FC Bayern Munchen.png': 'Bayern Munich.png',
  '1. FC Koln.png': 'FC Koln.png',
  'Vitoria SC.png': 'Vitoria SC.png', // já OK (duplicado com VitoriaGuimaraes)
};

let renamed = 0;
let errors = 0;
let skipped = 0;

Object.entries(renames).forEach(([oldName, newName]) => {
  const oldPath = path.join(ICONS_DIR, oldName);
  const newPath = path.join(ICONS_DIR, newName);

  if (!fs.existsSync(oldPath)) {
    console.log(`⏭️  Não existe: ${oldName}`);
    skipped++;
    return;
  }

  if (fs.existsSync(newPath)) {
    // Se o destino já existe e é o mesmo ficheiro, apaga o antigo
    try {
      fs.unlinkSync(oldPath);
      console.log(`🗑️  Removido duplicado: ${oldName} (já existe ${newName})`);
      renamed++;
    } catch (e) {
      console.log(`❌ Erro a remover ${oldName}: ${e.message}`);
      errors++;
    }
    return;
  }

  try {
    fs.renameSync(oldPath, newPath);
    console.log(`✅ ${oldName} → ${newName}`);
    renamed++;
  } catch (e) {
    console.log(`❌ ${oldName}: ${e.message}`);
    errors++;
  }
});

console.log(`\n📊 Resumo: ${renamed} renomeados, ${errors} erros, ${skipped} ignorados`);

// Lista final
const finalFiles = fs.readdirSync(ICONS_DIR)
  .filter(f => /\.(png|jpg|jpeg|webp|svg)$/i.test(f))
  .sort();
console.log(`\n📁 Total de ficheiros finais: ${finalFiles.length}`);