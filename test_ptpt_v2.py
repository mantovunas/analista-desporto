import re

def is_pt_pt(text: str) -> bool:
    if not text or len(text.strip()) < 50:
        return False
    text_lower = text.lower()

    # TERMOS EXCLUSIVOS de outras línguas (NUNCA usados em PT-PT genuíno)
    # Apenas termos que NUNCA aparecem em PT-PT genuíno

    # PT-BR exclusivos (não usados em PT-PT)
    pt_br_exclusive = [
        'gol', 'gols',      # PT-PT usa 'golo', 'golos'
        'time', 'times',    # PT-PT usa 'equipa', 'equipas'
        'temporada',       # PT-PT usa 'época'
        'rodada',          # PT-PT usa 'jornada'
        'elenco',          # PT-PT usa 'plantel'
        'técnico',         # PT-PT usa 'treinador'
        'atacante',        # PT-PT usa 'avançado'
        'meia',            # PT-PT usa 'médio'
        'zagueiro',        # PT-PT usa 'defesa'
        'goleiro',         # PT-PT usa 'guarda-redes'
        'arquibancada',    # PT-PT usa 'bancada'
        'ingresso',        # PT-PT usa 'bilhete'
        'tabela',          # PT-PT usa 'classificação'
        'rebaixamento',    # PT-PT usa 'descida de divisão'
        'rebaixado',       # PT-PT usa 'despromovido'
        'brasileirão',     # específico do Brasil
        'cartola', 'mitar', # gírias brasileiras
        'escalado', 'escalados',  # PT-PT usa 'convocado', 'convocados'
    ]

    # Inglês exclusivo (termos que não existem em PT-PT)
    english_exclusive = [
        'goal', 'goals', 'match', 'team', 'squad', 'coach',
        'striker', 'midfielder', 'defender', 'goalkeeper',
        'relegation', 'promotion', 'cup', 'league',
        'transfer', 'signing', 'loan', 'injury', 'suspended',
        'called up', 'debut', 'assist', 'yellow card', 'red card',
        'penalty', 'corner', 'throw-in', 'referee', 'var',
        'own goal', 'hat-trick', 'hattrick', 'brace', 'treble',
        'top scorer', 'shots', 'shot', 'saves', 'thrashing',
        'comeback', 'draw', 'win', 'loss', 'standings', 'points',
        'the', 'and', 'or', 'but', 'if', 'then', 'else', 'when',
        'while', 'because', 'since', 'for', 'to', 'from', 'with',
        'without', 'in', 'on', 'at', 'by', 'about', 'as', 'is',
        'are', 'was', 'were', 'be', 'been', 'being', 'have',
        'has', 'had', 'do', 'does', 'did', 'will', 'would',
        'could', 'should', 'may', 'might', 'must', 'can', 'cannot',
        'this', 'that', 'these', 'those', 'a', 'an', 'the', 'my',
        'your', 'his', 'her', 'its', 'our', 'their', 'me', 'you',
        'him', 'her', 'us', 'them', 'i', 'we', 'he', 'she', 'it',
        'they', 'am', 'not', 'no', 'yes', 'maybe', 'please',
        'thank', 'thanks', 'welcome', 'sorry', 'excuse',
    ]

    # Espanhol exclusivo
    spanish_exclusive = [
        'partido', 'equipo', 'temporada', 'plantilla', 'entrenador',
        'delantero', 'centrocampista', 'portero', 'grada', 'entrada',
        'tabla', 'descenso', 'traspaso', 'fichaje', 'préstamo',
        'libre', 'renovación', 'lesión', 'lesionado', 'suspendido',
        'convocado', 'asistencia', 'tarjeta amarilla', 'tarjeta roja',
        'penalti', 'córner', 'saque de banda', 'árbitro', 'var',
        'doblete', 'triplete', 'póker', 'goleada', 'remontada',
        'victoria', 'derrota', 'clasificación', 'puntos',
        'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas',
        'porque', 'desde', 'para', 'con', 'sin', 'sobre', 'como',
        'es', 'son', 'era', 'eran', 'ser', 'sido', 'siendo',
        'tener', 'tiene', 'tenía', 'hacer', 'hace', 'hizo',
        'hará', 'iría', 'podría', 'debería', 'puede', 'pueden',
        'debe', 'deben', 'sí', 'también', 'muy', 'más', 'menos',
        'todo', 'todos', 'toda', 'todas', 'mucho', 'muchos',
        'nuevo', 'nuevos', 'nueva', 'nuevas', 'viejo', 'viejos',
        'bueno', 'buenos', 'buena', 'buenas', 'malo', 'malos',
        'grande', 'grandes', 'pequeño', 'pequeños', 'hoy', 'ayer',
        'mañana', 'siempre', 'nunca', 'también', 'ni', 'pero',
        'entonces', 'luego', 'después', 'antes', 'durante',
        'para qué', 'para que', 'qué', 'quién', 'quienes', 'cuál',
        'cuáles', 'cuánto', 'cuánta', 'cuántos', 'cuántas',
        'dónde', 'cómo', 'cuándo',
    ]

    # Francês exclusivo
    french_exclusive = [
        'but', 'buts', 'match', 'équipe', 'saison', 'journée',
        'effectif', 'entraîneur', 'attaquant', 'milieu', 'défenseur',
        'gardien', 'tribune', 'billet', 'classement', 'relégation',
        'relégué', 'montée', 'coupe', 'ligue', 'championnat',
        'transfert', 'recrue', 'prêt', 'blessure', 'blessé',
        'suspendu', 'convocato', 'début', 'passe décisive',
        'carton jaune', 'carton rouge', 'pénalty', 'corners',
        'coup franc', 'hors-jeu', 'faute', 'carte', 'cartes',
        'arbitre', 'but contre son camp', 'coup du chapeau',
        'doublé', 'triplé', 'meilleur buteur', 'goleada',
        'remontada', 'match nul', 'victoire', 'défaite',
        'classement', 'points', 'l\'', 'd\'', 'c\'', 'n\'',
        's\'', 'qu\'', 'l\'équipe', 'l\'entraîneur',
    ]

    # Italiano exclusivo
    italian_exclusive = [
        'partita', 'squadra', 'stagione', 'giornata', 'rosa',
        'allenatore', 'attaccante', 'centrocampista', 'difensore',
        'portiere', 'tribuna', 'biglietto', 'classifica',
        'retrocessione', 'retrocesso', 'promozione', 'coppa',
        'lega', 'campionato', 'trasferimento', 'acquisto',
        'prestito', 'libero', 'fine contratto', 'rinnovo',
        'infortunio', 'infortunato', 'squalificato', 'convocato',
        'esordio', 'assist', 'cartellino giallo', 'cartellino rosso',
        'rigore', 'calcio d\'angolo', 'fuorigioco', 'fallo',
        'cartellino', 'arbitro', 'autogol', 'tripletta',
        'doppietta', 'poker', 'capocannoniere', 'goleada',
        'rimonta', 'pareggio', 'vittoria', 'sconfitta',
        'classifica', 'punti',
    ]

    # Alemão exclusivo
    german_exclusive = [
        'tor', 'tore', 'spiel', 'mannschaft', 'saison', 'spieltag',
        'kader', 'trainer', 'stürmer', 'mittelfeldspieler',
        'verteidiger', 'torwart', 'tribüne', 'karte', 'tabelle',
        'abstieg', 'abgestiegen', 'aufstieg', 'pokal', 'liga',
        'meisterschaft', 'transfer', 'transfers', 'verpflichtung',
        'verpflichtungen', 'leihe', 'leihen', 'frei', 'vertragsende',
        'verlängerung', 'verlängert', 'verletzung', 'verletzt',
        'gesperrt', 'sperre', 'berufen', 'debüt', 'vorlage',
        'gelbe karte', 'rote karte', 'elfmeter', 'ecke', 'freistoß',
        'abstoß', 'abseits', 'foul', 'karte', 'karten',
        'schiedsrichter', 'eigentor', 'hattrick', 'doppelpack',
        'dreierpack', 'viererpack', 'torschützenkönig', 'kanone',
        'klatsche', 'remis', 'sieg', 'siege', 'niederlage',
        'tabelle', 'punkte',
    ]

    all_forbidden = pt_br_exclusive + english_exclusive + spanish_exclusive + french_exclusive + italian_exclusive + german_exclusive

    text_lower = ' '.join(text.split())
    for term in all_forbidden:
        pattern = r'\b' + re.escape(term) + r'\b'
        if re.search(pattern, text_lower, re.IGNORECASE):
            print(f"FORBIDDEN MATCH: '{term}' found in text")
            return False

    # Termos OBRIGATÓRIOS PT-PT (pelo menos alguns devem estar presentes)
    pt_pt_required = [
        'golo', 'golos', 'equipa', 'plantel', 'treinador', 'avançado',
        'médio', 'defesa', 'guarda-redes', 'bancada', 'bilhete',
        'classificação', 'descida de divisão', 'subida de divisão',
        'taça', 'campeonato', 'época', 'jornada', 'árbitro',
        'penálti', 'canto', 'fora de jogo', 'falta', 'cartão',
        'autogolo', 'hat-trick', 'doblete', 'melhor marcador',
        'goleada', 'remontada', 'empate', 'vitória', 'derrota',
        'classificação', 'pontos', 'época', 'plantel', 'treinador',
        'avançado', 'médio', 'defesa', 'guarda-redes', 'bancada',
        'bilhete', 'classificação', 'taça', 'campeonato',
    ]

    min_terms = 3 if len(text) > 200 else 1
    pt_pt_count = 0
    for term in pt_pt_required:
        pattern = r'\b' + re.escape(term) + r'\b'
        if re.search(pattern, text_lower):
            pt_pt_count += 1
            print(f"PT-PT MATCH: '{term}' found")

    print(f"PT-PT count: {pt_pt_count}, min required: {3 if len(text) > 200 else 1}")

    if pt_pt_count < (3 if len(text) > 200 else 1):
        return False

    return True

# Tests
pt_pt_text = '''O avançado português marcou dois golos na vitória da equipa por 3-1. O treinador elogiou a atitude do plantel na conferência de imprensa após o jogo. A equipa subiu na classificação e está agora a 3 pontos do líder. O próximo jogo é contra o Benfica na jornada 15.'''
pt_br_text = '''O atacante marcou dois gols na vitória do time por 3-1. O técnico elogiou a atitude do elenco na entrevista coletiva após o jogo. O time subiu na tabela e está agora a 3 pontos do líder. O próximo jogo é contra o Flamengo na rodada 15.'''
english_text = '''The striker scored two goals in the team's 3-1 victory. The coach praised the squad's attitude in the press conference after the match. The team moved up the table and is now 3 points behind the leader. The next match is against Liverpool in round 15.'''
spanish_text = '''El delantero marcó dos goles en la victoria del equipo por 3-1. El entrenador elogió la actitud de la plantilla en la rueda de prensa tras el partido. El equipo subió en la clasificación y ahora está a 3 puntos del líder. El próximo partido es contra el Real Madrid en la jornada 15.'''
french_text = """L'attaquant a marqué deux buts dans la victoire de l'équipe 3-1. L'entraîneur a loué l'attitude de l'effectif en conférence de presse après le match. L'équipe est montée au classement et est maintenant à 3 points du leader. Le prochain match est contre le PSG à la 15e journée."""
short_pt = 'O golo foi marcado na primeira jornada.'

print('=== PT-PT text ===')
print('Result:', is_pt_pt(pt_pt_text))
print('=== PT-BR text ===')
print('Result:', is_pt_pt(pt_br_text))
print('=== English text ===')
print('Result:', is_pt_pt(english_text))
print('=== Spanish text ===')
print('Result:', is_pt_pt(spanish_text))
print('=== French text ===')
print('Result:', is_pt_pt(french_text))
print('=== Short PT-PT ===')
print('Result:', is_pt_pt(short_pt))