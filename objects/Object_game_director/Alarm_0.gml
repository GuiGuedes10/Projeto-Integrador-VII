if (global.game_paused || !instance_exists(Object_player)) {
    alarm[0] = 1;
    exit;
}

if (Object_player.life > 0) {
    global.frames_survived++;
}

if (!variable_global_exists("spawner_timer_30s")) {
    global.spawner_timer_30s = 0;
}

global.spawner_timer_30s += 3; 

if (global.spawner_timer_30s >= 30) {
    global.spawner_timer_30s = 0; 
    global.max_enemies += 10; 
}

var _current_state = Script_get_game_state();
var _action_chosen;
var _action_names = ["NO_SPAWN", "FAST_SWARM", "TANK_FRONT", "FAST_HIGH_DAMAGE_MIXED", "BALANCED_FRONT", "MAX_ENEMY_SWARM"];

// A mesma recompensa permite comparar Q_TABLE, FSM e UTILITY.
if (global.last_state != "") {
    var _reward = Script_update_q_table(
        global.last_state,
        _current_state,
        global.last_action,
        last_player_hp,
        Object_player.life,
        ia == "Q_TABLE"
    );
    global.director_telemetry.total_reward += _reward;
    global.director_telemetry.reward_samples++;
    global.director_telemetry.mean_reward = global.director_telemetry.total_reward / global.director_telemetry.reward_samples;

    var _previous_action_name = _action_names[global.last_action];
    if (!variable_struct_exists(global.director_telemetry.reward_by_state_action, global.last_state)) {
        variable_struct_set(global.director_telemetry.reward_by_state_action, global.last_state, {});
    }
    var _state_rewards = variable_struct_get(global.director_telemetry.reward_by_state_action, global.last_state);
    var _old_reward_sum = variable_struct_exists(_state_rewards, _previous_action_name)
        ? variable_struct_get(_state_rewards, _previous_action_name) : 0;
    variable_struct_set(_state_rewards, _previous_action_name, _old_reward_sum + _reward);
}

if(ia == "Q_TABLE"){
    _action_chosen = Script_choose_action_q_table(_current_state);
}

if(ia == "FSM"){
    _action_chosen = Script_choose_action_fsm(_current_state);
}

if(ia == "UTILITY"){
    _action_chosen = Script_choose_action_utility(_current_state);
}

Script_execute_spawning(_action_chosen);

global.director_telemetry.decisions++;
if (ia == "Q_TABLE") global.director_telemetry.epsilon_final = epsilon;
var _state_key = _current_state;
var _action_key = _action_names[_action_chosen];
var _state_visits = global.director_telemetry.state_visits;
variable_struct_set(_state_visits, _state_key,
    (variable_struct_exists(_state_visits, _state_key) ? variable_struct_get(_state_visits, _state_key) : 0) + 1);
var _action_counts = global.director_telemetry.action_counts;
variable_struct_set(_action_counts, _action_key,
    (variable_struct_exists(_action_counts, _action_key) ? variable_struct_get(_action_counts, _action_key) : 0) + 1);
var _state_action_counts = global.director_telemetry.state_action_counts;
if (!variable_struct_exists(_state_action_counts, _state_key)) variable_struct_set(_state_action_counts, _state_key, {});
var _counts_for_state = variable_struct_get(_state_action_counts, _state_key);
variable_struct_set(_counts_for_state, _action_key,
    (variable_struct_exists(_counts_for_state, _action_key) ? variable_struct_get(_counts_for_state, _action_key) : 0) + 1);

global.last_state = _current_state;
global.last_action = _action_chosen;
last_player_hp = Object_player.life;

alarm[0] = 60 * 3;
