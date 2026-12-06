function Script_get_game_state(){
	var _current_hp = Object_player.life;
	var _hp_percent = _current_hp / Object_player.max_life;
	var _state_hp = (_hp_percent > 0.7) ? "HIGH" : ((_hp_percent > 0.3) ? "MED" : "LOW");

	var _enemy_count = instance_number(Object_enemy);
	var _state_enemies = (_enemy_count >= global.max_enemies) ? "FULL" : ((_enemy_count > 15) ? "HIGH" : ((_enemy_count > 5) ? "MED" : "LOW"));

	var _player_type = "MELEE"; 
	if (Object_player.object_index != Object_player_meele) {
	    _player_type = "RANGED"; 
	}

	return "WPN_" + _player_type + "_HP_" + _state_hp + "_ENEMIES_" + _state_enemies;
}

// Medidas continuas usadas pela FSM e pela UTILITY (o estado em texto acima continua servindo a Q-table).
function Script_director_metrics() {
	var _player = instance_find(Object_player, 0);
	var _hp = (_player == noone) ? 1 : clamp(_player.life / max(1, _player.max_life), 0, 1);
	var _enemies = 0;
	with (Object_enemy) {
		if (life > 0) _enemies++;
	}
	var _fill = clamp(_enemies / max(1, global.max_enemies), 0, 1);
	return {hp: _hp, enemies: _enemies, fill: _fill};
}
