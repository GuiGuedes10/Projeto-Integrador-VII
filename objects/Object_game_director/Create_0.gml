//global.ia_director = "Q_TABLE";
global.ia_director = "FSM";
//global.ia_director = "UTILITY";
if (instance_exists(Object_test_runner)) global.ia_director = Object_test_runner.director;

if (global.ia_director == "Q_TABLE") {
    if (!variable_global_exists("ai_q_table")) global.ai_q_table = {};
    if (!variable_global_exists("director_model_id")) global.director_model_id = Script_model_identity("director-q");
} else if (global.ia_director == "FSM") {
    global.director_model_id = DIRECTOR_FSM_IMPLEMENTATION_VERSION;
} else if (global.ia_director == "UTILITY") {
    global.director_model_id = DIRECTOR_UTILITY_IMPLEMENTATION_VERSION;
}

ia = global.ia_director;

q_table = variable_global_exists("ai_q_table") ? global.ai_q_table : {};
global.last_state = "";
global.last_action = 0;

if (instance_exists(Object_player)) {
    last_player_hp = Object_player.life;
} else {
    last_player_hp = 500; 
}

alpha = 0.1;
gamma = 0.9;
epsilon = 0.2; 
global.max_enemies = 10; 

global.frames_survived = 0;
global.director_telemetry = {
    model_type: ia,
    model_id: global.director_model_id,
    implementation_version: (ia == "Q_TABLE") ? DIRECTOR_Q_IMPLEMENTATION_VERSION
        : ((ia == "FSM") ? DIRECTOR_FSM_IMPLEMENTATION_VERSION : DIRECTOR_UTILITY_IMPLEMENTATION_VERSION),
    epsilon_start: (ia == "Q_TABLE") ? epsilon : "NA",
    epsilon_final: (ia == "Q_TABLE") ? epsilon : "NA",
    alpha: (ia == "Q_TABLE") ? alpha : "NA",
    gamma: (ia == "Q_TABLE") ? gamma : "NA",
    decisions: 0,
    total_reward: 0,
    reward_samples: 0,
    mean_reward: 0,
    state_visits: {},
    action_counts: {},
    state_action_counts: {},
    reward_by_state_action: {}
};
if (ia == "FSM") {
    // Estado inicial da maquina a cada partida; contagens vao para a telemetria.
    Script_fsm_reset();
    global.director_telemetry.fsm_state_counts = {};
    global.director_telemetry.fsm_transitions = {};
}

alarm[0] = 60 * 3;
