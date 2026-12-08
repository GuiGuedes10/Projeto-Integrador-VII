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
        (_enemies == 0) ? 0 : power(max(_fill, 1 - _hp), 2),
        _hp * _free * 0.75,
        _free * 0.55 * (1 - abs(_hp - 0.55)),
        _hp * _hp * _fill * _free * 4 * 0.8,
        0.35,
        power(_hp, 3) * power(_free, 3)
    ];
}
