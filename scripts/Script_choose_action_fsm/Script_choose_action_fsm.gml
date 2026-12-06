// Diretor FSM: maquina de estados com memoria entre decisoes (a cada 3 s).
//
//   BUILD_UP --(sala cheia ou 4 decisoes)--> PEAK --(2 decisoes)--> RELAX
//      ^                                                             |
//      +----------(poucos inimigos e >= 2 decisoes, ou sala vazia)---+
//
//   Qualquer estado --(vida < 30%)--> RECOVERY --(vida >= 50%)--> BUILD_UP
//
// Acoes: 0 NO_SPAWN, 1 FAST_SWARM, 2 TANK_FRONT, 3 FAST_HIGH_DAMAGE_MIXED, 4 BALANCED_FRONT, 5 MAX_ENEMY_SWARM
#macro FSM_LOW_HP 0.3
#macro FSM_RECOVERED_HP 0.5
#macro FSM_PEAK_FILL 0.8
#macro FSM_RELAX_EXIT_FILL 0.3
#macro FSM_BUILD_UP_DECISIONS 4
#macro FSM_PEAK_DECISIONS 2
#macro FSM_RELAX_MIN_DECISIONS 2

function Script_choose_action_fsm(_current_state) {
	if (!variable_instance_exists(id, "fsm_state")) Script_fsm_reset();
	var _m = Script_director_metrics();

	// 1. Transicoes: dependem do estado atual, do tempo nele e da situacao do jogo.
	var _next = fsm_state;
	if (fsm_state != "RECOVERY" && _m.hp < FSM_LOW_HP) {
		_next = "RECOVERY";
	} else {
		switch (fsm_state) {
			case "BUILD_UP":
				if (_m.fill >= FSM_PEAK_FILL || fsm_state_time >= FSM_BUILD_UP_DECISIONS) _next = "PEAK";
				break;
			case "PEAK":
				if (fsm_state_time >= FSM_PEAK_DECISIONS) _next = "RELAX";
				break;
			case "RELAX":
				// Sala vazia sempre encerra o alivio: evita partidas sem inimigos para sempre.
				if (_m.enemies == 0 || (fsm_state_time >= FSM_RELAX_MIN_DECISIONS && _m.fill < FSM_RELAX_EXIT_FILL)) _next = "BUILD_UP";
				break;
			case "RECOVERY":
				if (_m.hp >= FSM_RECOVERED_HP) _next = "BUILD_UP";
				break;
		}
	}
	if (_next != fsm_state) {
		Script_fsm_record_transition(fsm_state, _next);
		fsm_state = _next;
		fsm_state_time = 0;
	}

	// 2. Acao do estado.
	var _action = 0;
	switch (fsm_state) {
		case "BUILD_UP":
			// Pressao crescente: tanques lentos -> equilibrado -> enxame rapido -> alto dano.
			var _ramp = [2, 4, 1, 3];
			_action = _ramp[min(fsm_state_time, array_length(_ramp) - 1)];
			break;
		case "PEAK":
			_action = choose(5, 3);
			break;
		case "RELAX":
			_action = 0;
			break;
		case "RECOVERY":
			// Com vida baixa so alivia; se a sala esvaziar, uma onda leve evita o travamento.
			_action = (_m.enemies == 0) ? 4 : 0;
			break;
	}

	Script_fsm_record_state(fsm_state);
	fsm_state_time++;
	return _action;
}

function Script_fsm_reset() {
	fsm_state = "BUILD_UP";
	fsm_state_time = 0;
}

function Script_fsm_record_state(_state) {
	if (!variable_global_exists("director_telemetry") || !struct_exists(global.director_telemetry, "fsm_state_counts")) return;
	var _counts = global.director_telemetry.fsm_state_counts;
	variable_struct_set(_counts, _state, (struct_exists(_counts, _state) ? variable_struct_get(_counts, _state) : 0) + 1);
}

function Script_fsm_record_transition(_from, _to) {
	if (!variable_global_exists("director_telemetry") || !struct_exists(global.director_telemetry, "fsm_transitions")) return;
	var _key = _from + "->" + _to;
	var _counts = global.director_telemetry.fsm_transitions;
	variable_struct_set(_counts, _key, (struct_exists(_counts, _key) ? variable_struct_get(_counts, _key) : 0) + 1);
}
