#macro TEST_PROGRESS_FILE "test_runner_progress.sav"
#macro TEST_PROGRESS_TEMP "test_runner_progress.tmp"

training_matches = 100;
validation_matches = 20;
initial_seed = 2026;

configs = [
    {character: "Ranged", director: "Q_TABLE"},
    {character: "Meele",  director: "Q_TABLE"},
    {character: "Ranged", director: "FSM"},
    {character: "Meele",  director: "FSM"},
    {character: "Ranged", director: "UTILITY"},
    {character: "Meele",  director: "UTILITY"}
];
config_index = 0;
finished = false;
last_match_counter = 1;

start_config = function() {
    character = configs[config_index].character;
    director = configs[config_index].director;
    global.current_character = character;

    random_set_seed(initial_seed);
    global.ai_brain = new NeuralNetwork(PLAYER_AI_INPUT_SIZE, PLAYER_AI_HIDDEN_SIZE, player_ai_action.count);
    randomize();
    global.player_model_id = Script_model_identity("player");
    global.ai_epsilon = PLAYER_AI_EPSILON_START;
    global.ai_training_decisions = 0;
    global.ai_melee_training_decisions = 0;
    global.ai_ranged_training_decisions = 0;
    global.ai_adapt_melee = Script_player_ai_adapt_new();
    global.ai_adapt_ranged = Script_player_ai_adapt_new();
    Script_player_ai_learning_clear();

    global.ai_q_table = {};
    global.director_model_id = Script_model_identity("director-q");

    global.match_counter = 1; 
    last_match_counter = 1;
    global.player_ai_training = true;
    global.bot_mode = "LIGADO";
};

update_phase = function() {
    var _completed = global.match_counter - 1;
    if (_completed >= training_matches + validation_matches) {
        config_index++;
        if (config_index >= array_length(configs)) {
            finished = true;
            if (file_exists(TEST_PROGRESS_FILE)) file_delete(TEST_PROGRESS_FILE);
            if (file_exists(TEST_PROGRESS_TEMP)) file_delete(TEST_PROGRESS_TEMP);
            game_end();
            return;
        }
        start_config();
    } else {
        global.player_ai_training = (_completed < training_matches);
    }
};

advance = function() {
    if (finished || global.match_counter == last_match_counter) return;
    last_match_counter = global.match_counter;
    update_phase();
    if (!finished) save_progress();
};

brain_to_save = function(_brain) {
    return {
        model_version: PLAYER_AI_MODEL_VERSION,
        action_version: PLAYER_AI_ACTION_VERSION,
        perception_radius: PLAYER_AI_PERCEPTION_RADIUS,
        enemy_count_limit: PLAYER_AI_ENEMY_COUNT_LIMIT,
        input_size: _brain.input_size,
        hidden_size: _brain.hidden_size,
        output_size: _brain.output_size,
        weights_ih: _brain.weights_ih,
        weights_ho: _brain.weights_ho,
        bias_h: _brain.bias_h,
        bias_o: _brain.bias_o
    };
};

save_progress = function() {
    var _json = json_stringify({
        config_index: config_index,
        match_counter: global.match_counter,
        player_model_id: global.player_model_id,
        director_model_id: global.director_model_id,
        brain: brain_to_save(global.ai_brain),
        target_brain: brain_to_save(global.ai_target_brain),
        target_sync_timer: global.ai_target_sync_timer,
        replay: global.ai_replay,
        replay_next: global.ai_replay_next,
        epsilon: global.ai_epsilon,
        training_decisions: global.ai_training_decisions,
        melee_training_decisions: global.ai_melee_training_decisions,
        ranged_training_decisions: global.ai_ranged_training_decisions,
        adapt_melee: global.ai_adapt_melee,
        adapt_ranged: global.ai_adapt_ranged,
        q_table: global.ai_q_table
    });
    var _buffer = buffer_create(string_byte_length(_json) + 1, buffer_fixed, 1);
    buffer_write(_buffer, buffer_string, _json);
    buffer_save(_buffer, TEST_PROGRESS_TEMP);
    buffer_delete(_buffer);
    if (file_exists(TEST_PROGRESS_FILE)) file_delete(TEST_PROGRESS_FILE);
    file_rename(TEST_PROGRESS_TEMP, TEST_PROGRESS_FILE);
};

read_progress = function(_filename) {
    if (!file_exists(_filename)) return undefined;
    var _buffer = buffer_load(_filename);
    if (_buffer < 0) return undefined;
    var _data = undefined;
    try {
        _data = json_parse(buffer_read(_buffer, buffer_string));
    } catch (_error) {
        show_debug_message("Progresso de testes invalido: " + _filename);
    }
    buffer_delete(_buffer);
    if (!is_struct(_data) || !struct_exists(_data, "q_table")) return undefined;
    if (!Script_player_ai_model_valid(_data.brain) || !Script_player_ai_model_valid(_data.target_brain)) return undefined;
    if (_data.config_index >= array_length(configs)) return undefined;
    return _data;
};

load_progress = function() {
    var _data = read_progress(TEST_PROGRESS_FILE);
    if (is_undefined(_data)) _data = read_progress(TEST_PROGRESS_TEMP);
    if (is_undefined(_data)) return false;

    config_index = _data.config_index;
    start_config();
    global.match_counter = _data.match_counter;
    last_match_counter = global.match_counter;
    global.player_model_id = _data.player_model_id;
    global.director_model_id = _data.director_model_id;
    global.ai_brain = Script_player_ai_copy_brain(_data.brain);
    global.ai_target_brain = Script_player_ai_copy_brain(_data.target_brain);
    global.ai_target_sync_timer = _data.target_sync_timer;
    global.ai_replay = _data.replay;
    global.ai_replay_next = _data.replay_next;
    global.ai_epsilon = _data.epsilon;
    global.ai_training_decisions = _data.training_decisions;
    global.ai_melee_training_decisions = _data.melee_training_decisions;
    global.ai_ranged_training_decisions = _data.ranged_training_decisions;
    global.ai_adapt_melee = _data.adapt_melee;
    global.ai_adapt_ranged = _data.adapt_ranged;
    global.ai_q_table = _data.q_table;
    update_phase();
    return true;
};

if (!global.test_resume || !load_progress()) start_config();
if (!finished) room_goto(Room_game);
