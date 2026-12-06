// Diretor UTILITY: cada acao recebe uma utilidade continua (curva) a partir da vida
// do jogador (hp, 0..1) e da ocupacao da sala (fill = inimigos vivos / limite, 0..1).
// Vence a maior utilidade; empates ficam com a acao de menor indice.
//
// Acoes: 0 NO_SPAWN, 1 FAST_SWARM, 2 TANK_FRONT, 3 FAST_HIGH_DAMAGE_MIXED, 4 BALANCED_FRONT, 5 MAX_ENEMY_SWARM
function Script_choose_action_utility(_current_state) {
    var _m = Script_director_metrics();
    var _scores = Script_utility_scores(_m.hp, _m.fill, _m.enemies);

    var _best_action = 0;
    var _best_score = _scores[0];
    for (var i = 1; i < 6; i++) {
        if (_scores[i] > _best_score) {
            _best_score = _scores[i];
            _best_action = i;
        }
    }
    return _best_action;
}

function Script_utility_scores(_hp, _fill, _enemies) {
    var _free = 1 - _fill;
    return [
        // Alivio cresce com sala cheia ou vida baixa; sala vazia zera (evita travar a partida).
        (_enemies == 0) ? 0 : power(max(_fill, 1 - _hp), 2),
        // Enxame de fracos: jogador saudavel e espaco livre.
        _hp * _free * 0.75,
        // Tanques lentos: pressao moderada, melhor com vida intermediaria.
        _free * 0.55 * (1 - abs(_hp - 0.55)),
        // Alto dano: jogador saudavel com a sala pela metade.
        _hp * _hp * _fill * _free * 4 * 0.8,
        // Equilibrado: utilidade base, vence quando nada se destaca.
        0.35,
        // Enxame maximo: so com vida quase cheia e sala quase vazia.
        power(_hp, 3) * power(_free, 3)
    ];
}
