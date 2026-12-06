function Script_player_ai_learn(_observation, _terminal) {
    // Bloqueio tambem cobre a atualizacao terminal antes do salvamento.
    if (!global.player_ai_training) {
        global.ai_accumulated_reward = 0;
        return;
    }
    if (is_array(global.ai_last_inputs) && global.ai_player_last_action >= 0) {
        Script_player_ai_learning_init();
        // A recompensa bruta (centenas) e reduzida para manter os valores Q perto de [-10, 10].
        var _transition = {
            inputs: global.ai_last_inputs,
            action: global.ai_player_last_action,
            reward: global.ai_accumulated_reward * PLAYER_AI_REWARD_SCALE,
            next_inputs: _terminal ? noone : _observation.inputs,
            next_actions: _terminal ? [] : _observation.actions,
            terminal: _terminal
        };
        Script_player_ai_replay_push(_transition);

        // A transicao mais recente sempre treina; o lote sorteado da memoria evita reforcar so a ultima jogada.
        Script_player_ai_train_transition(_transition);
        var _size = array_length(global.ai_replay);
        if (_size >= PLAYER_AI_REPLAY_MIN) {
            for (var i = 1; i < PLAYER_AI_REPLAY_BATCH; i++) {
                Script_player_ai_train_transition(global.ai_replay[irandom(_size - 1)]);
            }
        }

        global.ai_target_sync_timer--;
        if (global.ai_target_sync_timer <= 0) {
            global.ai_target_brain = Script_player_ai_copy_brain(global.ai_brain);
            global.ai_target_sync_timer = PLAYER_AI_TARGET_SYNC_INTERVAL;
        }
    }
    global.ai_accumulated_reward = 0;
}

// Cria memoria e rede alvo quando faltam (primeira execucao, carregamento ou modelo novo).
function Script_player_ai_learning_init() {
    if (!variable_global_exists("ai_replay")) global.ai_replay = [];
    if (!variable_global_exists("ai_replay_next")) global.ai_replay_next = 0;
    if (!variable_global_exists("ai_target_brain") || !is_struct(global.ai_target_brain)) {
        global.ai_target_brain = Script_player_ai_copy_brain(global.ai_brain);
    }
    if (!variable_global_exists("ai_target_sync_timer")) global.ai_target_sync_timer = PLAYER_AI_TARGET_SYNC_INTERVAL;
}

// Descarta experiencias e rede alvo de um cerebro anterior.
function Script_player_ai_learning_clear() {
    global.ai_replay = [];
    global.ai_replay_next = 0;
    global.ai_target_brain = Script_player_ai_copy_brain(global.ai_brain);
    global.ai_target_sync_timer = PLAYER_AI_TARGET_SYNC_INTERVAL;
}

// Memoria circular: ao encher, a experiencia mais antiga e substituida.
function Script_player_ai_replay_push(_transition) {
    if (array_length(global.ai_replay) < PLAYER_AI_REPLAY_CAPACITY) {
        array_push(global.ai_replay, _transition);
    } else {
        global.ai_replay[global.ai_replay_next] = _transition;
    }
    global.ai_replay_next = (global.ai_replay_next + 1) % PLAYER_AI_REPLAY_CAPACITY;
}

function Script_player_ai_train_transition(_transition) {
    var _max_next_q = 0;
    if (!_transition.terminal && array_length(_transition.next_actions) > 0) {
        // A rede alvo (copia congelada) evita perseguir um alvo que muda a cada atualizacao.
        var _next_q = global.ai_target_brain.forward(_transition.next_inputs);
        var _actions = _transition.next_actions;
        _max_next_q = _next_q[_actions[0]];
        for (var i = 1; i < array_length(_actions); i++) {
            _max_next_q = max(_max_next_q, _next_q[_actions[i]]);
        }
    }
    var _target_q = global.ai_brain.forward(_transition.inputs);
    var _current_q = _target_q[_transition.action];
    var _td_target = _transition.reward + PLAYER_AI_GAMMA * _max_next_q;
    // Erro TD limitado evita que uma unica transicao grande desestabilize os pesos.
    var _td_error = clamp(_td_target - _current_q, -PLAYER_AI_TD_ERROR_CLIP, PLAYER_AI_TD_ERROR_CLIP);
    _target_q[_transition.action] = _current_q + _td_error;
    global.ai_brain.train(_transition.inputs, _target_q, PLAYER_AI_LEARNING_RATE);
}

function Script_player_ai_copy_brain(_brain) {
    var _copy = new NeuralNetwork(_brain.input_size, _brain.hidden_size, _brain.output_size);
    for (var i = 0; i < _brain.hidden_size; i++) {
        _copy.bias_h[i] = _brain.bias_h[i];
        for (var j = 0; j < _brain.input_size; j++) _copy.weights_ih[i][j] = _brain.weights_ih[i][j];
    }
    for (var i = 0; i < _brain.output_size; i++) {
        _copy.bias_o[i] = _brain.bias_o[i];
        for (var j = 0; j < _brain.hidden_size; j++) _copy.weights_ho[i][j] = _brain.weights_ho[i][j];
    }
    return _copy;
}

// Estado da exploracao adaptativa, separado por personagem.
function Script_player_ai_adapt_new() {
    return {recent_survival: [], recent_average: 0, best_average: 0, boost: 0, cooldown: 0, boosts: 0};
}

function Script_player_ai_adapt_init() {
    if (!variable_global_exists("ai_adapt_melee") || !is_struct(global.ai_adapt_melee)) global.ai_adapt_melee = Script_player_ai_adapt_new();
    if (!variable_global_exists("ai_adapt_ranged") || !is_struct(global.ai_adapt_ranged)) global.ai_adapt_ranged = Script_player_ai_adapt_new();
}

function Script_player_ai_adapt_state(_is_ranged) {
    Script_player_ai_adapt_init();
    return _is_ranged ? global.ai_adapt_ranged : global.ai_adapt_melee;
}

// Chamado ao fim de cada partida de treinamento. Se a media recente cair muito abaixo
// da melhor media recente, a estrategia parou de funcionar: o bot volta a experimentar.
function Script_player_ai_adapt_record_match(_is_ranged, _survival_seconds) {
    var _state = Script_player_ai_adapt_state(_is_ranged);
    array_push(_state.recent_survival, _survival_seconds);
    if (array_length(_state.recent_survival) > PLAYER_AI_ADAPT_WINDOW) array_delete(_state.recent_survival, 0, 1);
    if (_state.cooldown > 0) _state.cooldown--;
    if (array_length(_state.recent_survival) < PLAYER_AI_ADAPT_WINDOW) return;

    var _sum = 0;
    for (var i = 0; i < array_length(_state.recent_survival); i++) _sum += _state.recent_survival[i];
    _state.recent_average = _sum / array_length(_state.recent_survival);
    // A melhor media envelhece aos poucos para que um recorde antigo nao vire referencia eterna.
    _state.best_average = max(_state.best_average * PLAYER_AI_ADAPT_BEST_DECAY, _state.recent_average);

    if (_state.cooldown <= 0 && _state.recent_average < _state.best_average * PLAYER_AI_ADAPT_DROP_RATIO) {
        _state.boost = max(_state.boost, PLAYER_AI_ADAPT_BOOST);
        _state.cooldown = PLAYER_AI_ADAPT_COOLDOWN;
        _state.boosts++;
    }
}

// Epsilon efetivo: o maior entre o decaimento normal e o reforco adaptativo.
function Script_player_ai_adapt_epsilon(_is_ranged, _character_decisions) {
    var _state = Script_player_ai_adapt_state(_is_ranged);
    var _base = max(PLAYER_AI_EPSILON_MIN, PLAYER_AI_EPSILON_START - PLAYER_AI_EPSILON_DECAY * _character_decisions);
    return max(_base, _state.boost);
}
