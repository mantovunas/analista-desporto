import re

def is_pt_pt(text: str) -> bool:
    """
    Validação RIGOROSA de Português de Portugal (PT-PT).
    Retorna True apenas se o texto for claramente PT-PT.
    Rejeita: PT-BR, Inglês, Espanhol, Francês, Italiano, Alemão.
    """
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

    # Inglês exclusivo (termos que NÃO existem em PT-PT)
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
        'classement', 'points',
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

    all_forbidden = ['gol', 'gols', 'time', 'times', 'temporada', 'rodada', 'elenco', 'técnico', 'atacante', 'meia', 'zagueiro', 'goleiro', 'arquibancada', 'ingresso', 'tabela', 'rebaixamento', 'rebaixado', 'brasileirão', 'cartola', 'mitar', 'escalado', 'escalados',
        'goal', 'goals', 'match', 'team', 'squad', 'coach', 'striker', 'midfielder', 'defender', 'goalkeeper', 'relegation', 'promotion', 'cup', 'league', 'transfer', 'signing', 'loan', 'injury', 'suspended', 'called up', 'debut', 'assist', 'yellow card', 'red card', 'penalty', 'corner', 'throw-in', 'referee', 'var', 'own goal', 'hat-trick', 'hattrick', 'brace', 'treble', 'top scorer', 'shots', 'shot', 'saves', 'thrashing', 'comeback', 'draw', 'win', 'loss', 'standings', 'points',
        'partido', 'equipo', 'temporada', 'plantilla', 'entrenador', 'delantero', 'centrocampista', 'portero', 'grada', 'entrada', 'tabla', 'descenso', 'traspaso', 'fichaje', 'préstamo', 'libre', 'renovación', 'lesión', 'lesionado', 'suspendido', 'convocado', 'asistencia', 'tarjeta amarilla', 'tarjeta roja', 'penalti', 'córner', 'saque de banda', 'árbitro', 'var', 'doblete', 'triplete', 'póker', 'goleada', 'remontada', 'victoria', 'derrota', 'clasificación', 'puntos',
        'but', 'buts', 'match', 'équipe', 'saison', 'journée', 'effectif', 'entraîneur', 'attaquant', 'milieu', 'défenseur', 'gardien', 'tribune', 'billet', 'classement', 'relégation', 'relégué', 'montée', 'coupe', 'ligue', 'championnat', 'transfert', 'recrue', 'prêt', 'blessure', 'blessé', 'suspendu', 'convocato', 'début', 'passe décisive', 'carton jaune', 'carton rouge', 'pénalty', 'corners', 'coup franc', 'hors-jeu', 'faute', 'carte', 'cartes', 'arbitre', 'but contre son camp', 'coup du chapeau', 'doublé', 'triplé', 'meilleur buteur', 'goleada', 'remontada', 'match nul', 'victoire', 'défaite', 'classement', 'points',
        'partita', 'squadra', 'stagione', 'giornata', 'rosa', 'allenatore', 'attaccante', 'centrocampista', 'difensore', 'portiere', 'tribuna', 'biglietto', 'classifica', 'retrocessione', 'retrocesso', 'promozione', 'coppa', 'lega', 'campionato', 'trasferimento', 'acquisto', 'prestito', 'libero', 'fine contratto', 'rinnovo', 'infortunio', 'infortunato', 'squalificato', 'convocato', 'esordio', 'assist', 'cartellino giallo', 'cartellino rosso', 'rigore', 'calcio d\'angolo', 'fuorigioco', 'fallo', 'cartellino', 'arbitro', 'autogol', 'tripletta', 'doppietta', 'poker', 'capocannoniere', 'goleada', 'rimonta', 'pareggio', 'vittoria', 'sconfitta', 'classifica', 'punti',
        'tor', 'tore', 'spiel', 'mannschaft', 'saison', 'spieltag', 'kader', 'trainer', 'stürmer', 'mittelfeldspieler', 'verteidiger', 'torwart', 'tribüne', 'karte', 'tabelle', 'abstieg', 'abgestiegen', 'aufstieg', 'pokal', 'liga', 'meisterschaft', 'transfer', 'transfers', 'verpflichtung', 'verpflichtungen', 'leihe', 'leihen', 'frei', 'vertragsende', 'verlängerung', 'verlängert', 'verletzung', 'verletzt', 'gesperrt', 'sperre', 'berufen', 'debüt', 'vorlage', 'gelbe karte', 'rote karte', 'elfmeter', 'ecke', 'freistoß', 'abstoß', 'abseits', 'foul', 'karte', 'karten', 'schiedsrichter', 'eigentor', 'hattrick', 'doppelpack', 'dreierpack', 'viererpack', 'torschützenkönig', 'kanone', 'klatsche', 'remis', 'sieg', 'siege', 'niederlage', 'tabelle', 'punkte']

    text_lower = ' '.join(text.split())
    for term in ['gol', 'gols', 'time', 'times', 'temporada', 'rodada', 'elenco', 'técnico', 'atacante', 'meia', 'zagueiro', 'goleiro', 'arquibancada', 'ingresso', 'tabela', 'rebaixamento', 'rebaixado', 'brasileirão', 'cartola', 'mitar', 'escalado', 'escalados',
        'goal', 'goals', 'match', 'team', 'squad', 'coach', 'striker', 'midfielder', 'defender', 'goalkeeper', 'relegation', 'promotion', 'cup', 'league', 'transfer', 'signing', 'loan', 'injury', 'suspended', 'called up', 'debut', 'assist', 'yellow card', 'red card', 'penalty', 'corner', 'throw-in', 'referee', 'var', 'own goal', 'hat-trick', 'hattrick', 'brace', 'treble', 'top scorer', 'shots', 'shot', 'saves', 'thrashing', 'comeback', 'draw', 'win', 'loss', 'standings', 'points',
        'partido', 'equipo', 'temporada', 'plantilla', 'entrenador', 'delantero', 'centrocampista', 'portero', 'grada', 'entrada', 'tabla', 'descenso', 'traspaso', 'fichaje', 'préstamo', 'libre', 'renovación', 'lesión', 'lesionado', 'suspendido', 'convocado', 'asistencia', 'tarjeta amarilla', 'tarjeta roja', 'penalti', 'córner', 'saque de banda', 'árbitro', 'var', 'doblete', 'triplete', 'póker', 'goleada', 'remontada', 'victoria', 'derrota', 'clasificación', 'puntos',
        'but', 'buts', 'match', 'équipe', 'saison', 'journée', 'effectif', 'entraîneur', 'attaquant', 'milieu', 'défenseur', 'gardien', 'tribune', 'billet', 'classement', 'relégation', 'relégué', 'montée', 'coupe', 'ligue', 'championnat', 'transfert', 'recrue', 'prêt', 'blessure', 'blessé', 'suspendu', 'convocato', 'début', 'passe décisive', 'carton jaune', 'carton rouge', 'pénalty', 'corners', 'coup franc', 'hors-jeu', 'faute', 'carte', 'cartes', 'arbitre', 'but contre son camp', 'coup du chapeau', 'doublé', 'triplé', 'meilleur buteur', 'goleada', 'remontada', 'match nul', 'victoire', 'défaite', 'classement', 'points',
        'partita', 'squadra', 'stagione', 'giornata', 'rosa', 'allenatore', 'attaccante', 'centrocampista', 'difensore', 'portiere', 'tribuna', 'biglietto', 'classifica', 'retrocessione', 'retrocesso', 'promozione', 'coppa', 'lega', 'campionato', 'trasferimento', 'acquisto', 'prestito', 'libero', 'fine contratto', 'rinnovo', 'infortunio', 'infortunato', 'squalificato', 'convocato', 'esordio', 'assist', 'cartellino giallo', 'cartellino rosso', 'rigore', 'calcio d\'angolo', 'fuorigioco', 'fallo', 'cartellino', 'arbitro', 'autogol', 'tripletta', 'doppietta', 'poker', 'capocannoniere', 'goleada', 'rimonta', 'pareggio', 'vittoria', 'sconfitta', 'classifica', 'punti',
        'tor', 'tore', 'spiel', 'mannschaft', 'saison', 'spieltag', 'kader', 'trainer', 'stürmer', 'mittelfeldspieler', 'verteidiger', 'torwart', 'tribüne', 'karte', 'tabelle', 'abstieg', 'abgestiegen', 'aufstieg', 'pokal', 'liga', 'meisterschaft', 'transfer', 'transfers', 'verpflichtung', 'verpflichtungen', 'leihe', 'leihen', 'frei', 'vertragsende', 'verlängerung', 'verlängert', 'verletzung', 'verletzt', 'gesperrt', 'sperre', 'berufen', 'debüt', 'vorlage', 'gelbe karte', 'rote karte', 'elfmeter', 'ecke', 'freistoß', 'abstoß', 'abseits', 'foul', 'karte', 'karten', 'schiedsrichter', 'eigentor', 'hattrick', 'doppelpack', 'dreierpack', 'viererpack', 'torschützenkönig', 'kanone', 'klatsche', 'remis', 'sieg', 'siege', 'niederlage', 'tabelle', 'punkte']:
        pattern = r'\b' + re.escape(term) + r'\b'
        if re.search(pattern, text_lower, re.IGNORECASE):
            return False

    pt_pt_required = ['golo', 'golos', 'equipa', 'plantel', 'treinador', 'avançado', 'médio', 'defesa', 'guarda-redes', 'bancada', 'bilhete', 'classificação', 'descida de divisão', 'subida de divisão', 'taça', 'campeonato', 'época', 'jornada', 'árbitro', 'penálti', 'canto', 'fora de jogo', 'falta', 'cartão', 'autogolo', 'hat-trick', 'doblete', 'melhor marcador', 'goleada', 'remontada', 'empate', 'vitória', 'derrota', 'classificação', 'pontos', 'época', 'plantel', 'treinador', 'avançado', 'médio', 'defesa', 'guarda-redes', 'bancada', 'bilhete', 'classificação', 'taça', 'campeonato']

    min_terms = 3 if len(text) > 200 else 1
    pt_pt_count = 0
    for term in ['golo', 'golos', 'equipa', 'plantel', 'treinador', 'avançado', 'médio', 'defesa', 'guarda-redes', 'bancada', 'bilhete', 'classificação', 'descida de divisão', 'subida de divisão', 'taça', 'campeonato', 'época', 'jornada', 'árbitro', 'penálti', 'canto', 'fora de jogo', 'falta', 'cartão', 'autogolo', 'hat-trick', 'doblete', 'melhor marcador', 'goleada', 'remontada', 'empate', 'vitória', 'derrota', 'classificação', 'pontos', 'época', 'plantel', 'treinador', 'avançado', 'médio', 'defesa', 'guarda-redes', 'bancada', 'bilhete', 'classificação', 'taça', 'campeonato']:
        pattern = r'\b' + re.escape(term) + r'\b'
        if re.search(pattern, text_lower):
            pt_pt_count += 1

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

print('PT-PT text:', is_pt_pt(pt_pt_text))
print('PT-BR text:', is_pt_pt(pt_br_text))
print('English text:', is_pt_pt(english_text))
print('Spanish text:', is_pt_pt(spanish_text))
print('French text:', is_pt_pt(french_text))
print('Short PT-PT:', is_pt_pt(short_pt))