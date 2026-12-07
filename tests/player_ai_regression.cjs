// Executa a logica dos arquivos GML com a API do motor simulada.
// Este subconjunto compativel com JavaScript nao substitui a compilacao GameMaker.
// Uso: node tests/player_ai_regression.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const resetSource = read('scripts/Script_player_ai_reset/Script_player_ai_reset.gml');
const actions = Object.fromEntries(resetSource.match(/enum player_ai_action\s*\{([^}]+)\}/)[1]
    .split(',').map(s => s.trim()).filter(Boolean).map((name, i) => [name, i]));
const identitySource = read('scripts/Script_model_identity/Script_model_identity.gml');
const identityConstants = Object.fromEntries([...identitySource.matchAll(/#macro (\w+) "([^"]+)"/g)].map(([, name, value]) => [name, value]));
const spawnMacros = read('scripts/Script_execute_spawning/Script_execute_spawning.gml');
const constants = Object.fromEntries([...(resetSource + spawnMacros).matchAll(/#macro (\w+) (\d+(?:\.\d+)?)/g)]
    .map(([, name, value]) => [name, Number(value)]));

function translate(source) {
    source = source.replace(/#macro[^\n]*/g, '').replace(/enum player_ai_action\s*\{[^}]+\}/, '');
    const marker = 'with (Object_enemy) {';
    const start = source.indexOf(marker);
    if (start >= 0) {
        let end = start + marker.length, depth = 1;
        while (depth && end < source.length) {
            if (source[end] === '{') depth++;
            if (source[end] === '}') depth--;
            end++;
        }
        source = source.slice(0, start) + 'for (const enemy of world.enemies) { with (enemy) {' +
            source.slice(start + marker.length, end) + '}' + source.slice(end);
    }
    // As funcoes de IA ja sao vinculadas ao contexto da instancia simulada.
    return source.replace(/with \(Object_player_ai\) /g, '').replace(/\bexit;/g, 'return;');
}

function load(env, context, source, names) {
    const factory = new Function('env', 'context',
        `with (env) { with (context) { ${translate(source)}; return {${names.join(',')}}; } }`);
    const result = factory(env, context);
    Object.assign(env, result);
    return result;
}

function fixture() {
    const player = {x: 0, y: 0, life: 500, max_life: 500, dash_cooldown: 0,
        dash_started: false, total_damage_dealt: 0, total_damage_taken: 0,
        total_kills: 0, total_healing_received: 0, total_potions_collected: 0, total_levels_gained: 0, total_xp_pickups: 0, total_xp_collected: 0, xp: 0,
        death_processed: false, invincible_frames_max: 15, invincible_timer: 0, object_index: 'melee', ai_mode_at_start: 'TREINAMENTO', ai_mode_changed: false};
    const enemy = {x: 100, y: 0, life: 100};
    enemy.id = enemy;
    const world = {player, enemies: [enemy], potions: [], xp: []};
    const contextKeys = new Set([
        'episode_player', 'episode_finished', 'last_damage_dealt', 'last_damage_taken',
        'last_kills', 'last_xp_pickups', 'last_healing_received', 'last_levels_gained', 'input_left', 'input_right', 'input_top',
        'input_down', 'input_mb_left', 'input_shift', 'input_confirm', 'player_walk',
        'input_aim_direction', 'input_dash_direction'
    ]);
    // Simula variaveis de instancia ausentes, sem inicializa-las no proprio teste.
    const context = new Proxy({}, {
        has: (target, key) => contextKeys.has(key) || Reflect.has(target, key),
        get: (target, key) => {
            if (contextKeys.has(key) && !Object.hasOwn(target, key)) {
                throw new ReferenceError(`Variavel de instancia nao inicializada: ${key}`);
            }
            return Reflect.get(target, key);
        }
    });
    const training = [], saved = [], files = new Map();
    let preferred = actions.approach, randomValue = 0.99, randomIndex = 0;
    function NeuralNetwork(inputs, hidden, outputs) {
        this.input_size = inputs; this.hidden_size = hidden; this.output_size = outputs;
        this.weights_ih = Array.from({length: hidden}, () => Array(inputs).fill(0.1));
        this.weights_ho = Array.from({length: outputs}, () => Array(hidden).fill(0.2));
        this.bias_h = Array(hidden).fill(0); this.bias_o = Array(outputs).fill(0);
        this.forward = () => Array.from({length: outputs}, (_, i) => i === preferred ? 10 : 0);
        this.train = (inputs, target, rate) => {
            training.push({inputs: [...inputs], target: [...target], rate});
            this.bias_o[0] = training.length;
        };
    }
    const global = {game_paused: false, bot_mode: 'LIGADO', ai_epsilon: 0.5,
        ia_director: 'FSM', ai_brain: new NeuralNetwork(constants.PLAYER_AI_INPUT_SIZE, constants.PLAYER_AI_HIDDEN_SIZE, actions.count)};
    // O jogador fica na origem (canto do mapa); a penalidade de borda tem teste proprio.
    const env = {...constants, PLAYER_AI_EDGE_PENALTY_PER_SECOND: 0, ...identityConstants, player_ai_action: actions, world, global, NeuralNetwork, id: context,
        game_get_speed: () => 60, gamespeed_fps: 0, noone: -4, infinity: Infinity, Object_player: 'player', Object_enemy: 'enemy',
        Object_life_potion: 'potion', Object_Xp: 'xp', Object_player_ai: 'ai', Object_player_meele: 'melee', Object_player_ranged: 'ranged', Object_death_menu: 'death_menu',
        Object_game: {survival_time: 10}, Object_input: {input_toggle_bot: false, input_toggle_ai_training: false}, current_time: 123,
        instance_find: type => type === 'player' && world.player ? world.player : -4,
        instance_nearest: (x, y, type) => { const items = type === 'potion' ? world.potions : world.xp; return [...items].sort((a,b) => Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0] ?? -4; },
        instance_exists: value => value === 'player' ? !!world.player :
            value === 'ai' || world.enemies.includes(value),
        array_length: value => value.length, array_push: (a, value) => a.push(value),
        is_array: Array.isArray, is_real: value => typeof value === 'number',
        is_struct: value => value !== null && typeof value === 'object' && !Array.isArray(value),
        struct_exists: (s, key) => Object.hasOwn(s, key),
        variable_global_exists: key => Object.hasOwn(global, key),
        variable_instance_exists: (instance, key) => Object.hasOwn(instance, key),
        floor: Math.floor, abs: Math.abs, min: Math.min, max: Math.max, clamp: (n, lo, hi) => Math.min(hi, Math.max(lo, n)),
        point_distance: (x1, y1, x2, y2) => Math.hypot(x2-x1, y2-y1),
        point_direction: (x1, y1, x2, y2) => (Math.atan2(y1-y2, x2-x1) * 180/Math.PI + 360) % 360,
        lengthdir_x: (r, d) => r * Math.cos(d*Math.PI/180),
        lengthdir_y: (r, d) => -r * Math.sin(d*Math.PI/180),
        random: () => randomValue, irandom: upper => {
            assert(randomIndex <= upper, 'exploracao deve abranger o indice solicitado');
            return randomIndex;
        },
        date_current_datetime: () => 1234, date_datetime_string: () => '2026-11-15 12:00:00',
        get_timer: () => 100000, variable_struct_get: (obj, key) => obj[key], variable_struct_set: (obj, key, value) => { obj[key] = value; },
        array_delete: (a, index, count) => { a.splice(index, count); },
        string_char_at: (s, index) => s.charAt(index-1), string_pos: (part, s) => s.indexOf(part)+1,
        is_string: value => typeof value === 'string', string_length: value => value.length,
        string: String, show_debug_message: () => {}, json_parse: JSON.parse,
        json_stringify: JSON.stringify, file_exists: name => files.has(name),
        file_text_open_read: name => ({text: files.get(name), done: false}),
        file_text_eof: handle => handle.done,
        file_text_read_string: handle => { handle.done = true; return handle.text; },
        file_text_readln: () => {}, file_text_close: () => {},
        file_text_open_write: name => ({name}),
        file_text_write_string: (handle, text) => { files.set(handle.name, text); saved.push(JSON.parse(text)); },
        room_width: 2000, room_height: 2000,
        room_restart: () => {}, instance_create_layer: () => {}, instance_destroy: () => {}
    };
    load(env, {}, identitySource, ['Script_model_identity', 'Script_model_identity_from_save', 'Script_telemetry_filename']);
    const extraExports = {learn: ['Script_player_ai_learning_init', 'Script_player_ai_learning_clear',
        'Script_player_ai_replay_push', 'Script_player_ai_train_transition', 'Script_player_ai_copy_brain',
        'Script_player_ai_adapt_new', 'Script_player_ai_adapt_init', 'Script_player_ai_adapt_state',
        'Script_player_ai_adapt_record_match', 'Script_player_ai_adapt_epsilon']};
    for (const name of ['reset', 'observe', 'learn', 'update']) {
        const fn = `Script_player_ai_${name}`;
        load(env, context, read(`scripts/${fn}/${fn}.gml`), [fn, ...(extraExports[name] ?? [])]);
    }
    load(env, {}, read('scripts/Script_enemy_take_damage/Script_enemy_take_damage.gml'), ['Script_enemy_take_damage']);
    load(env, {}, read('scripts/Script_load_ai_telemetry/Script_load_ai_telemetry.gml'),
        ['Script_load_ai_telemetry', 'Script_player_ai_model_valid', 'Script_player_ai_adapt_from_save']);
    load(env, player, read('scripts/Script_death/Script_death.gml'), ['Script_death']);
    load(env, context, `function tick() {${read('objects/Object_player_ai/Step_1.gml')}}`, ['tick']);
    load(env, context, `function toggle() {${read('objects/Object_player_ai/Step_2.gml')}}`, ['toggle']);
    load(env, context, `function createAI() {${read('objects/Object_player_ai/Create_0.gml')}}`, ['createAI']);
    env.createAI();
    assert.equal(context.episode_player, player, 'Create deve inicializar o episodio real');
    return {env, context, player, enemy, world, global, training, saved, files,
        prefer: action => { preferred = action; },
        explore: index => { randomValue = 0; randomIndex = index; }};
}

let passed = 0;
function test(name, run) { run(); passed++; console.log(`OK ${name}`); }
const S = constants.PLAYER_AI_SURVIVAL_REWARD_PER_SECOND;
const near = (actual, expected) => assert(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

test('Create inicializa estado antes do primeiro Step, inclusive apos recriar a IA', () => {
    const f = fixture();
    assert.equal(f.context.episode_finished, false);
    assert.equal(f.context.last_damage_dealt, 0);
    assert.equal(f.context.input_aim_direction, 0);
    f.env.tick();
    delete f.context.episode_player;
    f.env.tick(); // Protecao adicional para instancias com estado antigo.
    assert.equal(f.context.episode_player, f.player);
    const project = JSON.parse(read('Projeto Integrador VII.yyp').replace(/,(?=\s*[}\]])/g, ''));
    for (const name of ['reset', 'observe', 'learn']) {
        assert(project.resources.some(r => r.id.name === `Script_player_ai_${name}`));
    }
    for (const name of ['total_damage_dealt', 'total_damage_taken', 'total_kills', 'total_xp_pickups']) {
        assert(read('objects/Object_player/Create_0.gml').includes(`${name} = 0;`));
    }
});

test('todas as oito acoes sao exploraveis e executaveis', () => {
    assert.equal(actions.count, 10);
    for (let action = 0; action < actions.seek_potion; action++) {
        const f = fixture(); f.explore(action); f.env.tick();
        assert.equal(f.global.ai_current_action, action);
        assert.equal(f.context.input_mb_left, [5, 6, 7].includes(action));
        assert.equal(f.context.input_shift, [3, 4].includes(action));
        assert.equal(f.context.input_right, [0, 7].includes(action));
        assert.equal(f.context.input_left, [1, 5].includes(action));
    }
});

test('dash usa cooldown do jogador e preserva direcao de fuga', () => {
    const f = fixture(); f.context.dash_cooldown = 99;
    assert.equal(f.env.Script_player_ai_observe(f.player).inputs[4], 1);
    f.prefer(actions.dash_away); f.env.tick();
    near(f.context.input_aim_direction, 0); near(f.context.input_dash_direction, 180);
    f.player.dash_cooldown = 10;
    const observation = f.env.Script_player_ai_observe(f.player);
    assert.equal(observation.inputs[4], 0);
    assert(!observation.actions.includes(actions.dash_away));
    assert(!observation.actions.includes(actions.dash_toward));
    f.global.ai_timer = 0; f.env.tick();
    assert.notEqual(f.global.ai_current_action, actions.dash_away);
});

test('trocar de alvo nao gera recompensa e inimigos mortos sao ignorados', () => {
    const f = fixture(); f.env.tick();
    const other = {x: 50, y: 0, life: 10}; other.id = other;
    f.world.enemies.push(other); f.env.tick();
    near(f.global.ai_accumulated_reward, S/60);
    other.life = 0;
    assert.equal(f.env.Script_player_ai_observe(f.player).enemy, f.enemy);
});

test('dano real, overkill e eliminacao sao contabilizados uma unica vez', () => {
    const f = fixture(); f.env.tick();
    near(f.env.Script_enemy_take_damage(f.enemy, 40), 40);
    near(f.env.Script_enemy_take_damage(f.enemy, 500), 60);
    near(f.env.Script_enemy_take_damage(f.enemy, 500), 0);
    assert.equal(f.player.total_damage_dealt, 100); assert.equal(f.player.total_kills, 1);
    f.world.enemies = []; f.env.tick();
    near(f.global.ai_accumulated_reward, 7 + S/60);
    f.env.tick(); near(f.global.ai_accumulated_reward, 7 + 2*S/60);
});

test('XP e recompensado por coleta, sem repetir nem perder recompensa no level up', () => {
    const f = fixture(); f.env.tick();
    const pickup = {other: f.player, xp_valor: 20};
    load(f.env, pickup, `function collect() {${read('objects/Object_Xp/Collision_Object_player.gml')}}`, ['collect']);
    f.env.collect(); f.player.xp = 0; f.env.tick();
    near(f.global.ai_accumulated_reward, constants.PLAYER_AI_XP_PICKUP_REWARD + S/60);
    f.env.tick(); near(f.global.ai_accumulated_reward, constants.PLAYER_AI_XP_PICKUP_REWARD + 2*S/60);
    assert.equal(f.player.total_xp_collected, 20);
});

test('dano recebido usa contador real e recompensa nao e duplicada', () => {
    const f = fixture(); f.env.tick();
    f.player.total_damage_taken += 50; f.player.life -= 50; f.env.tick();
    near(f.global.ai_accumulated_reward, -50 * constants.PLAYER_AI_DAMAGE_TAKEN_PENALTY + S/60);
});

test('pausa congela treinamento e recompensa e limpa comandos', () => {
    const f = fixture(); f.env.tick();
    const timer = f.global.ai_timer, epsilon = f.global.ai_epsilon;
    f.global.game_paused = true; f.env.tick(); f.env.tick();
    assert.equal(f.global.ai_timer, timer); assert.equal(f.global.ai_epsilon, epsilon);
    assert.equal(f.global.ai_accumulated_reward, 0); assert.equal(f.training.length, 0);
    assert.equal(f.context.player_walk, false); assert.equal(f.context.input_shift, false);
});

test('morte sem inimigos treina uma vez, sem bootstrap, antes de salvar', () => {
    const f = fixture(); f.env.tick(); f.world.enemies = []; f.player.life = 0;
    f.prefer(actions.idle); f.env.Script_death();
    assert.equal(f.training.length, 1);
    // -300 escalado vira -3, dentro do limite do erro TD a partir de Q atual 0.
    near(f.training[0].target[actions.approach], -300 * constants.PLAYER_AI_REWARD_SCALE);
    near(f.training[0].rate, constants.PLAYER_AI_LEARNING_RATE);
    assert.equal(f.saved.length, 1); assert.equal(f.saved[0].player_brain.bias_o[0], 1);
    f.env.Script_death(); f.env.tick();
    assert.equal(f.training.length, 1); assert.equal(f.saved.length, 1);
});

test('alternar modo e reiniciar partida descartam transicao sem apagar pesos', () => {
    const f = fixture(); f.env.tick();
    const brain = f.global.ai_brain, epsilon = f.global.ai_epsilon;
    f.env.Object_input.input_toggle_bot = true; f.env.toggle();
    assert.equal(f.global.bot_mode, 'DESLIGADO');
    f.player.total_damage_dealt += 100; f.env.tick();
    assert.equal(f.training.length, 0); f.env.toggle(); f.env.tick();
    assert.equal(f.training.length, 0); assert.equal(f.global.ai_accumulated_reward, 0);
    f.env.Script_player_ai_reset();
    assert.equal(f.global.ai_brain, brain); assert(f.global.ai_epsilon <= epsilon);
    assert.equal(f.global.ai_player_last_action, -1);
});

test('carregamento aceita modelo salvo e recusa arquitetura, versao ou matrizes invalidas', () => {
    const f = fixture(); f.env.tick(); f.player.life = 0; f.env.Script_death();
    const valid = f.saved[0];
    f.files.set('valid.json', JSON.stringify(valid));
    assert(f.env.Script_load_ai_telemetry('valid.json'));
    assert.equal(f.global.ai_brain.output_size, actions.count);
    for (const modify of [
        m => { m.output_size = 4; }, m => { delete m.model_version; },
        m => { m.action_version = 999; }, m => { m.weights_ih[0].pop(); },
        m => { m.weights_ho[0][0] = 'invalid'; }
    ]) {
        const invalid = structuredClone(valid); modify(invalid.player_brain);
        const brain = f.global.ai_brain;
        f.files.set('bad.json', JSON.stringify(invalid));
        assert.equal(f.env.Script_load_ai_telemetry('bad.json'), false);
        assert.equal(f.global.ai_brain, brain);
    }
    f.files.set('broken.json', '{');
    assert.equal(f.env.Script_load_ai_telemetry('broken.json'), false);
});

test('captura fisica permanece separada e IA nao movimenta o cursor', () => {
    const input = read('objects/Object_input/Step_1.gml');
    assert(!/global\.|NeuralNetwork|Script_player_ai/.test(input));
    assert(input.includes('input_confirm = keyboard_check_pressed'));
    for (const name of ['update', 'observe', 'learn', 'reset']) {
        assert(!read(`scripts/Script_player_ai_${name}/Script_player_ai_${name}.gml`).includes('window_mouse_set'));
    }
});

test('bootstrap ignora dash indisponivel e permite retornos negativos', () => {
    const f = fixture(); f.env.tick();
    f.prefer(actions.dash_away); f.player.dash_cooldown = 10;
    f.player.total_damage_taken = 50; f.global.ai_timer = 0;
    f.env.tick();
    near(f.training[0].target[actions.approach], (-50 * constants.PLAYER_AI_DAMAGE_TAKEN_PENALTY + S/60) * constants.PLAYER_AI_REWARD_SCALE);
});

test('modelo antigo do player nao impede restaurar Q-Table compativel do diretor', () => {
    const f = fixture(), brain = f.global.ai_brain;
    f.files.set('old.json', JSON.stringify({player_brain: {}, q_table: {state: [1, 2, 3]}}));
    assert(f.env.Script_load_ai_telemetry('old.json'));
    assert.equal(f.global.ai_brain, brain);
    assert.deepEqual(f.global.ai_q_table, {state: [1, 2, 3]});
    f.files.set('empty.json', '{}');
    assert.equal(f.env.Script_load_ai_telemetry('empty.json'), false);
});

test('avaliacao congela pesos e epsilon e nao consulta o sorteio de exploracao', () => {
    const f = fixture();
    f.env.Object_input.input_toggle_ai_training = true; f.env.toggle();
    assert.equal(f.global.player_ai_training, false);
    const weights = JSON.stringify(f.global.ai_brain), epsilon = f.global.ai_epsilon;
    f.env.random = () => { throw new Error('Avaliacao nao deve explorar'); };
    f.prefer(actions.idle_attack);
    for (let i = 0; i < 30; i++) f.env.tick();
    assert.equal(f.global.ai_current_action, actions.idle_attack);
    assert.equal(f.global.ai_epsilon, epsilon);
    assert.equal(f.training.length, 0);
    assert.equal(JSON.stringify(f.global.ai_brain), weights);
    f.world.enemies = []; f.player.life = 0; f.env.Script_death();
    assert.equal(f.training.length, 0);
    assert.equal(JSON.stringify(f.global.ai_brain), weights);
    assert.equal(f.saved[0].player_ai_mode, 'AVALIACAO');
    assert.equal(f.saved[0].player_ai_effective_epsilon, 0);
    assert.equal(f.saved[0].player_ai_mode_changed, true);
    assert.equal(f.saved[0].player_brain.ai_epsilon, epsilon);
});

test('retomar treinamento preserva epsilon e descarta transicao da avaliacao', () => {
    const f = fixture(); f.env.tick();
    const epsilon = f.global.ai_epsilon;
    f.env.Object_input.input_toggle_ai_training = true; f.env.toggle();
    f.player.total_damage_dealt += 100; f.env.tick();
    f.env.toggle();
    assert.equal(f.global.player_ai_training, true);
    assert.equal(f.global.ai_epsilon, epsilon);
    assert.equal(f.global.ai_player_last_action, -1);
    f.env.tick(); assert.equal(f.training.length, 0);
    for (let i = 0; i < 12; i++) f.env.tick();
    assert.equal(f.training.length, 1);
    assert(f.global.ai_epsilon < epsilon);
});

test('bloqueio de avaliacao protege inclusive chamadas diretas ao aprendizado', () => {
    const f = fixture(); f.env.tick(); f.global.player_ai_training = false;
    f.env.Script_player_ai_learn(f.env.Script_player_ai_observe(f.player), false);
    f.env.Script_player_ai_learn(f.env.Script_player_ai_observe(f.player), true);
    assert.equal(f.training.length, 0);
    const epsilon = f.global.ai_epsilon;
    f.env.createAI();
    assert.equal(f.global.player_ai_training, false);
    assert.equal(f.global.ai_epsilon, epsilon);
});

test('IDs persistem entre partidas e salvamento/carregamento dos dois agentes', () => {
    const f = fixture();
    const playerId = f.global.player_model_id;
    f.env.createAI(); assert.equal(f.global.player_model_id, playerId);
    f.global.ia_director = 'Q_TABLE'; f.global.ai_q_table = {state: [1, 2]};
    f.global.director_model_id = f.env.Script_model_identity('director-q');
    f.env.tick(); f.player.life = 0; f.env.Script_death();
    const saved = f.saved[0];
    assert.equal(saved.player_model_id, playerId);
    assert.equal(saved.player_brain.model_id, playerId);
    assert.equal(saved.player_implementation_version, identityConstants.PLAYER_AI_IMPLEMENTATION_VERSION);
    f.files.set('ids.json', JSON.stringify(saved));
    f.global.player_model_id = 'other-player'; f.global.director_model_id = 'other-director';
    assert(f.env.Script_load_ai_telemetry('ids.json'));
    assert.equal(f.global.player_model_id, saved.player_model_id);
    assert.equal(f.global.director_model_id, saved.director_model_id);
    delete f.global.ai_brain; f.env.createAI();
    assert.notEqual(f.global.player_model_id, playerId);
});

test('IDs nao usam RNG e arquivos antigos recebem identificacao explicita de origem', () => {
    const f = fixture(); f.env.random = () => { throw new Error('ID nao deve consumir RNG'); };
    assert.notEqual(f.env.Script_model_identity('player'), f.env.Script_model_identity('player'));
    assert.equal(f.env.Script_model_identity_from_save({}, 'player_model_id', 'player', 'old.json'), 'legacy-player-old.json');
    assert.equal(f.env.Script_model_identity_from_save({player_model_id: ''}, 'player_model_id', 'player', 'old.json'), 'legacy-player-old.json');
});

test('erro TD e limitado mesmo quando Q atual esta longe do alvo', () => {
    const f = fixture(); f.env.tick(); f.world.enemies = []; f.player.life = 0;
    f.env.Script_death();
    // Q atual 10 (acao preferida) e alvo -3: o passo fica limitado ao clip.
    near(f.training[0].target[actions.approach], 10 - constants.PLAYER_AI_TD_ERROR_CLIP);
});

test('direcao do inimigo usa cosseno/seno e e continua entre 359 e 1 grau', () => {
    const f = fixture();
    const at = deg => { f.enemy.x = 100 * Math.cos(deg*Math.PI/180); f.enemy.y = -100 * Math.sin(deg*Math.PI/180);
        return f.env.Script_player_ai_observe(f.player).inputs; };
    let inputs = at(0); near(inputs[2], 1); near(inputs[3], 0);
    inputs = at(90); near(inputs[2], 0); near(inputs[3], -1);
    const a = at(359), b = at(1);
    assert(Math.hypot(a[2]-b[2], a[3]-b[3]) < 0.05);
    f.world.enemies = [];
    inputs = f.env.Script_player_ai_observe(f.player).inputs;
    assert.equal(inputs[2], 0); assert.equal(inputs[3], 0);
});

test('percepcao retorna vinte e uma entradas e distingue os quatro setores', () => {
    const f = fixture();
    const enemy = (x, y, life = 100) => { const e = {x, y, life}; e.id = e; return e; };
    const radius = constants.PLAYER_AI_PERCEPTION_RADIUS;
    f.world.enemies = [enemy(0, -radius/4), enemy(0, radius/2), enemy(-radius/5, 0), enemy(radius*0.75, 0), enemy(radius*0.9, 0)];
    const inputs = f.env.Script_player_ai_observe(f.player).inputs;
    assert.equal(inputs.length, constants.PLAYER_AI_INPUT_SIZE);
    near(inputs[5], 5/constants.PLAYER_AI_ENEMY_COUNT_LIMIT);
    [0.75, 0.5, 0.8, 0.25].forEach((value, i) => near(inputs[6+i], value));
    assert(inputs.every(value => value >= -1 && value <= 1));
});

test('percepcao ignora mortos e fora do raio; fronteira conta uma vez e quantidade satura', () => {
    const f = fixture(), radius = constants.PLAYER_AI_PERCEPTION_RADIUS;
    const enemy = (x, y, life = 100) => { const e = {x, y, life}; e.id = e; return e; };
    f.world.enemies = [enemy(0, -1, 0), enemy(radius+1, 0), enemy(radius, 0)];
    let inputs = f.env.Script_player_ai_observe(f.player).inputs;
    near(inputs[5], 1/constants.PLAYER_AI_ENEMY_COUNT_LIMIT);
    assert.deepEqual(inputs.slice(6, 10), [0, 0, 0, 0]);
    f.world.enemies = [enemy(30, -30)];
    inputs = f.env.Script_player_ai_observe(f.player).inputs;
    near(inputs[5], 1/constants.PLAYER_AI_ENEMY_COUNT_LIMIT);
    assert.equal(inputs[6], 0); assert(inputs[9] > 0);
    f.world.enemies = Array.from({length: constants.PLAYER_AI_ENEMY_COUNT_LIMIT+5}, () => enemy(0, 0));
    inputs = f.env.Script_player_ai_observe(f.player).inputs;
    assert.equal(inputs[5], 1); assert.equal(inputs[9], 1);
    f.world.enemies = [];
    assert.deepEqual(f.env.Script_player_ai_observe(f.player).inputs.slice(5, 10), [0, 0, 0, 0, 0]);
});

test('telemetria identifica a versao atual e parametros; carregamento recusa versao e raio antigos', () => {
    const f = fixture(); f.env.tick(); f.player.life = 0; f.env.Script_death();
    const saved = f.saved[0];
    assert.equal(saved.player_implementation_version, identityConstants.PLAYER_AI_IMPLEMENTATION_VERSION);
    assert.equal(saved.player_brain.model_version, constants.PLAYER_AI_MODEL_VERSION);
    assert.equal(saved.player_brain.input_size, constants.PLAYER_AI_INPUT_SIZE);
    assert.equal(saved.player_perception.input_order.length, constants.PLAYER_AI_INPUT_SIZE);
    assert.equal(saved.player_agent_variant, 'shared_character_resources');
    assert.equal(saved.player_perception.radius, constants.PLAYER_AI_PERCEPTION_RADIUS);
    for (const change of [m => {m.model_version = 1; m.input_size = 4;}, m => {m.model_version = 6; m.input_size = 20;}, m => {m.perception_radius++;}]) {
        const old = structuredClone(saved); change(old.player_brain);
        f.files.set('old-schema.json', JSON.stringify(old));
        const brain = f.global.ai_brain;
        assert.equal(f.env.Script_load_ai_telemetry('old-schema.json'), false);
        assert.equal(f.global.ai_brain, brain);
    }
});

test('personagem muda apenas a entrada de classe, compartilha pesos e tem exploracao propria', () => {
    const f = fixture(), brain = f.global.ai_brain;
    const melee = f.env.Script_player_ai_observe(f.player).inputs;
    f.env.tick(); assert.equal(f.global.ai_melee_training_decisions, 1);
    f.player.object_index = 'ranged'; f.global.ai_timer = 0;
    const ranged = f.env.Script_player_ai_observe(f.player).inputs;
    assert.deepEqual(melee.slice(0, 10), ranged.slice(0, 10));
    assert.equal(melee[10], 0); assert.equal(ranged[10], 1);
    f.global.ai_melee_training_decisions = 9000;
    f.env.tick(); assert.equal(f.global.ai_ranged_training_decisions, 1);
    near(f.global.ai_epsilon, constants.PLAYER_AI_EPSILON_START - constants.PLAYER_AI_EPSILON_DECAY);
    assert.equal(f.global.ai_training_decisions, 2); assert.equal(f.global.ai_brain, brain);
});

test('epsilon decai ate o minimo e o progresso e restaurado do JSON', () => {
    const f = fixture();
    for (let i = 0; i < 4500; i++) {f.global.ai_timer = 0; f.env.tick();}
    near(f.global.ai_epsilon, 0.275);
    const epsilon = f.global.ai_epsilon;
    f.world.enemies = []; f.global.ai_timer = 0; f.env.tick();
    near(f.global.ai_epsilon, epsilon); assert.equal(f.global.ai_training_decisions, 4500);
    f.world.enemies = [f.enemy]; f.global.player_ai_training = false;
    f.global.ai_timer = 0; f.env.tick(); near(f.global.ai_epsilon, epsilon);
    assert.equal(f.global.ai_training_decisions, 4500);
    f.global.player_ai_training = true;
    for (let i = 0; i < 4501; i++) {f.global.ai_timer = 0; f.env.tick();}
    near(f.global.ai_epsilon, constants.PLAYER_AI_EPSILON_MIN);
    f.player.life = 0; f.env.Script_death();
    f.files.set('schedule.json', JSON.stringify(f.saved[0]));
    f.global.ai_training_decisions = 0;
    assert(f.env.Script_load_ai_telemetry('schedule.json'));
    assert.equal(f.global.ai_training_decisions, 9001);
    assert.equal(f.global.ai_melee_training_decisions, 9001);
    assert.equal(f.global.ai_ranged_training_decisions, 0);
    near(f.global.ai_epsilon, constants.PLAYER_AI_EPSILON_MIN);
    assert.equal(f.saved[0].player_exploration.decay_per_combat_decision, 0.00005);
});

test('salvamento preserva arquivos quando contador e identificador da sessao repetem', () => {
    const f = fixture(); f.global.ia_director = 'Q_TABLE';
    f.env.tick(); f.player.life = 0; f.env.Script_death();
    const first = f.saved[0], contents = f.files.get(first.telemetry_file);
    assert(first.telemetry_file.includes(identityConstants.PLAYER_AI_IMPLEMENTATION_VERSION + '_MELEE_Q_TABLE'));
    assert(/^[a-zA-Z0-9_-]+\.json$/.test(first.telemetry_file));
    f.player.death_processed = false; f.global.match_counter = 1;
    // Reproduz a mesma data, timer e contador de uma nova execucao.
    f.global.model_identity_counter--;
    f.env.Script_death();
    assert.notEqual(f.saved[1].telemetry_file, first.telemetry_file);
    assert.equal(f.files.get(first.telemetry_file), contents);
    assert.equal(f.files.size, 2);
    assert.equal(f.saved[1].player_model_id, first.player_model_id);
    f.player.death_processed = false; f.player.object_index = 'ranged';
    f.env.Script_death();
    assert(f.saved[2].telemetry_file.includes('RANGED'));
    assert.equal(f.files.size, 3);
});

test('recursos sao percebidos no raio e criam acoes de busca mesmo sem inimigos', () => {
    const f = fixture(); f.world.enemies = [];
    f.world.potions = [{x: -150, y: 0}]; f.world.xp = [{x: 0, y: 75}];
    f.player.life = 400;
    let o = f.env.Script_player_ai_observe(f.player);
    assert.equal(o.inputs.length, constants.PLAYER_AI_INPUT_SIZE);
    near(o.inputs[11], 0.5); near(o.inputs[12], -0.5); near(o.inputs[13], 0);
    near(o.inputs[14], 0.75); near(o.inputs[15], 0); near(o.inputs[16], 0.25);
    assert(o.actions.includes(actions.seek_potion)); assert(o.actions.includes(actions.seek_xp));
    f.prefer(actions.seek_potion); f.env.tick(); assert(f.context.input_left);
    f.prefer(actions.seek_xp); f.global.ai_timer = 0; f.env.tick(); assert(f.context.input_down);
    f.player.life = f.player.max_life;
    assert(!f.env.Script_player_ai_observe(f.player).actions.includes(actions.seek_potion));
    f.world.potions[0].x = 301; f.world.xp[0].y = 301;
    o = f.env.Script_player_ai_observe(f.player);
    assert.deepEqual(o.inputs.slice(11, 17), [0,0,0,0,0,0]);
    assert.deepEqual(o.actions, [actions.idle]);
});

test('pocao limita vida, nao e gasta com vida cheia e recompensa apenas cura real uma vez', () => {
    const f = fixture(); f.env.tick();
    let consumed = 0; f.env.instance_destroy = () => { consumed++; };
    load(f.env, {other: f.player, life_points: 100}, `function collectPotion() {${read('objects/Object_life_potion/Collision_Object_player.gml')}}`, ['collectPotion']);
    f.env.collectPotion(); assert.equal(consumed, 0);
    f.player.life = 480; f.env.collectPotion();
    assert.equal(f.player.life, 500); assert.equal(f.player.total_healing_received, 20);
    assert.equal(f.player.total_potions_collected, 1); assert.equal(consumed, 1);
    f.env.tick(); near(f.global.ai_accumulated_reward, 10 + S/60);
    f.env.tick(); near(f.global.ai_accumulated_reward, 10 + 2*S/60);
    f.global.game_paused = true; f.player.life = 400; f.env.collectPotion();
    assert.equal(consumed, 1);
});

test('bonus de nivel ocorre uma vez e resets nao reaproveitam recompensas anteriores', () => {
    const f = fixture(); f.env.tick(); f.player.total_levels_gained = 1;
    f.env.tick(); near(f.global.ai_accumulated_reward, 20 + S/60);
    f.env.tick(); near(f.global.ai_accumulated_reward, 20 + 2*S/60);
    f.env.Script_player_ai_reset(); f.env.tick(); assert.equal(f.training.length, 0);
    f.env.tick(); near(f.global.ai_accumulated_reward, S/60);
    f.player.life = 0; f.env.Script_death();
    assert.equal(f.saved[0].levels_gained, 1);
    assert.equal(f.saved[0].player_brain.output_size, 10);
});

test('penalidade de borda usa as quatro ultimas entradas', () => {
    const f = fixture(); f.env.PLAYER_AI_EDGE_PENALTY_PER_SECOND = 1; f.env.tick();
    const inputs = f.env.Script_player_ai_observe(f.player).inputs;
    assert.deepEqual(inputs.slice(17), [1, 0, 1, 0]);
    f.env.tick(); near(f.global.ai_accumulated_reward, (S - 1) / 60);
});

test('replay: treina so a transicao nova ate encher o minimo, depois usa lotes; memoria e circular', () => {
    const f = fixture(), C = constants;
    const decide = () => { f.global.ai_timer = 0; f.env.tick(); };
    decide();
    for (let i = 0; i < C.PLAYER_AI_REPLAY_MIN - 1; i++) decide();
    assert.equal(f.global.ai_replay.length, C.PLAYER_AI_REPLAY_MIN - 1);
    assert.equal(f.training.length, C.PLAYER_AI_REPLAY_MIN - 1);
    decide();
    assert.equal(f.training.length, C.PLAYER_AI_REPLAY_MIN - 1 + C.PLAYER_AI_REPLAY_BATCH);
    const t = {inputs: [], action: 0, reward: 0, next_inputs: -4, next_actions: [], terminal: true};
    f.global.ai_replay = []; f.global.ai_replay_next = 0;
    for (let i = 0; i < C.PLAYER_AI_REPLAY_CAPACITY + 5; i++) f.env.Script_player_ai_replay_push({...t, id: i});
    assert.equal(f.global.ai_replay.length, C.PLAYER_AI_REPLAY_CAPACITY);
    assert.equal(f.global.ai_replay[0].id, C.PLAYER_AI_REPLAY_CAPACITY);
    assert.equal(f.global.ai_replay[5].id, 5);
});

test('rede alvo calcula o bootstrap e e sincronizada no intervalo', () => {
    const f = fixture(), C = constants;
    f.env.tick();
    f.env.Script_player_ai_learning_init();
    const frozen = {forward: () => Array(actions.count).fill(2)};
    f.global.ai_target_brain = frozen;
    f.prefer(actions.idle); f.global.ai_timer = 0; f.env.tick();
    // Q atual da acao anterior (approach) e 0 no mock; alvo usa max Q da rede alvo (2).
    near(f.training[0].target[actions.approach], S/60 * C.PLAYER_AI_REWARD_SCALE + C.PLAYER_AI_GAMMA * 2);
    f.global.ai_target_sync_timer = 1; f.global.ai_timer = 0; f.env.tick();
    assert.notEqual(f.global.ai_target_brain, frozen);
    assert.notEqual(f.global.ai_target_brain, f.global.ai_brain);
    assert.deepEqual(f.global.ai_target_brain.weights_ih, f.global.ai_brain.weights_ih);
    assert.equal(f.global.ai_target_sync_timer, C.PLAYER_AI_TARGET_SYNC_INTERVAL);
});

test('exploracao adaptativa reforca epsilon quando a sobrevivencia cai, por personagem', () => {
    const f = fixture(), C = constants;
    for (let i = 0; i < C.PLAYER_AI_ADAPT_WINDOW; i++) f.env.Script_player_ai_adapt_record_match(true, 30);
    const ranged = f.global.ai_adapt_ranged;
    near(ranged.best_average, 30); assert.equal(ranged.boost, 0);
    let i = 0;
    while (ranged.boosts === 0 && i < C.PLAYER_AI_ADAPT_WINDOW) { f.env.Script_player_ai_adapt_record_match(true, 10); i++; }
    assert.equal(ranged.boosts, 1); near(ranged.boost, C.PLAYER_AI_ADAPT_BOOST);
    assert.equal(ranged.cooldown, C.PLAYER_AI_ADAPT_COOLDOWN);
    assert.equal(f.global.ai_adapt_melee.boost, 0);
    near(f.env.Script_player_ai_adapt_epsilon(true, 1e9), C.PLAYER_AI_ADAPT_BOOST);
    near(f.env.Script_player_ai_adapt_epsilon(false, 1e9), C.PLAYER_AI_EPSILON_MIN);
    // Cooldown impede novo reforco imediato.
    for (let k = 0; k < 5; k++) f.env.Script_player_ai_adapt_record_match(true, 1);
    assert.equal(ranged.boosts, 1);
    // O reforco decai a cada decisao de combate do personagem.
    f.player.object_index = 'ranged'; f.global.ai_ranged_training_decisions = 1e6;
    f.global.ai_timer = 0; f.env.tick();
    near(ranged.boost, C.PLAYER_AI_ADAPT_BOOST - C.PLAYER_AI_ADAPT_BOOST_DECAY);
    near(f.global.ai_epsilon, ranged.boost);
});

test('morte registra sobrevivencia so em treinamento e estado adaptativo e salvo e restaurado', () => {
    const f = fixture(); f.env.tick(); f.player.life = 0; f.env.Script_death();
    assert.deepEqual(f.global.ai_adapt_melee.recent_survival, [10]);
    const saved = f.saved[0];
    assert.deepEqual(saved.player_brain.adaptive_exploration.melee.recent_survival, [10]);
    assert.equal(saved.player_learning.replay_capacity, constants.PLAYER_AI_REPLAY_CAPACITY);
    f.global.ai_adapt_melee = f.env.Script_player_ai_adapt_new();
    f.global.ai_replay = [1, 2, 3];
    f.files.set('adapt.json', JSON.stringify(saved));
    assert(f.env.Script_load_ai_telemetry('adapt.json'));
    assert.deepEqual(f.global.ai_adapt_melee.recent_survival, [10]);
    assert.equal(f.global.ai_replay.length, 0);
    assert.notEqual(f.global.ai_target_brain, f.global.ai_brain);
    const e = fixture();
    e.env.Object_input.input_toggle_ai_training = true; e.env.toggle();
    e.env.tick(); e.player.life = 0; e.env.Script_death();
    assert.deepEqual(e.global.ai_adapt_melee.recent_survival, []);
});

test('invencibilidade: um acerto bloqueia dano por 15 frames, inclusive de outros inimigos no mesmo frame', () => {
    const f = fixture();
    Object.assign(f.player, {knockback_x: 0, knockback_y: 0, _impact_force: 8, currently_state: 0});
    f.env.state = {idle: 0, walk: 1, dead: 2}; f.env.Script_screenshake = () => {};
    load(f.env, f.player, `function hit() {${read('objects/Object_player/Collision_Object_enemy.gml')}}`, ['hit']);
    const step = () => { if (f.player.invincible_timer > 0) f.player.invincible_timer--; };
    const a = {x: 10, y: 0, life: 100, strength: 50}, b = {x: -10, y: 0, life: 100, strength: 50};
    f.player.other = a; f.env.hit(); f.player.other = b; f.env.hit();
    assert.equal(f.player.life, 450); assert.equal(f.player.total_damage_taken, 50);
    assert.equal(f.player.invincible_timer, 15);
    let frames = 1;
    while (true) { step(); f.player.other = a; f.env.hit(); if (f.player.life < 450) break; frames++; }
    assert.equal(frames, 15);
    assert.equal(f.player.life, 400);
    const draw = read('objects/Object_player/Draw_0.gml');
    assert(/invincible_timer > 0[\s\S]*gpu_set_fog\(true, c_white/.test(draw));
});

function directorFixture() {
    const f = fixture();
    const fsmSource = read('scripts/Script_choose_action_fsm/Script_choose_action_fsm.gml');
    const fsmConstants = Object.fromEntries([...fsmSource.matchAll(/#macro (\w+) (\d+(?:\.\d+)?)/g)].map(([, n, v]) => [n, Number(v)]));
    Object.assign(f.env, fsmConstants, {power: Math.pow, choose: (...xs) => xs[0]});
    f.global.max_enemies = 10;
    f.global.director_telemetry = {fsm_state_counts: {}, fsm_transitions: {}};
    // O Create do diretor chama Script_fsm_reset; as variaveis ja existem na instancia.
    const director = {fsm_state: 'BUILD_UP', fsm_state_time: 0}; director.id = director;
    load(f.env, director, read('scripts/Script_get_game_state/Script_get_game_state.gml'), ['Script_get_game_state', 'Script_director_metrics']);
    load(f.env, director, fsmSource, ['Script_choose_action_fsm', 'Script_fsm_reset', 'Script_fsm_record_state', 'Script_fsm_record_transition']);
    load(f.env, director, read('scripts/Script_choose_action_utility/Script_choose_action_utility.gml'), ['Script_choose_action_utility', 'Script_utility_scores']);
    const setEnemies = n => { f.world.enemies = Array.from({length: n}, (_, i) => { const e = {x: 1000 + i, y: 0, life: 100}; e.id = e; return e; }); };
    return {...f, director, setEnemies};
}

test('FSM percorre BUILD_UP -> PEAK -> RELAX -> BUILD_UP com memoria entre decisoes', () => {
    const f = directorFixture(), d = f.director;
    const step = () => f.env.Script_choose_action_fsm('');
    f.setEnemies(2);
    // Rampa de pressao: tanque, equilibrado, enxame rapido, alto dano.
    assert.deepEqual([step(), step(), step(), step()], [2, 4, 1, 3]);
    assert.equal(d.fsm_state, 'BUILD_UP');
    assert.equal(step(), 5); assert.equal(d.fsm_state, 'PEAK');
    step(); assert.equal(d.fsm_state, 'PEAK');
    f.setEnemies(8);
    assert.equal(step(), 0); assert.equal(d.fsm_state, 'RELAX');
    step(); step(); assert.equal(d.fsm_state, 'RELAX');
    f.setEnemies(1); step(); assert.equal(d.fsm_state, 'BUILD_UP');
    assert.equal(f.global.director_telemetry.fsm_transitions['BUILD_UP->PEAK'], 1);
    assert.equal(f.global.director_telemetry.fsm_transitions['RELAX->BUILD_UP'], 1);
});

test('FSM: sala cheia antecipa o pico e sala vazia encerra o alivio', () => {
    const f = directorFixture(), d = f.director;
    f.setEnemies(9); f.env.Script_choose_action_fsm(''); assert.equal(d.fsm_state, 'PEAK');
    f.env.Script_choose_action_fsm(''); f.env.Script_choose_action_fsm(''); assert.equal(d.fsm_state, 'RELAX');
    f.setEnemies(0); assert.notEqual(f.env.Script_choose_action_fsm(''), 0); assert.equal(d.fsm_state, 'BUILD_UP');
});

test('FSM: vida baixa entra em RECOVERY sem travar a partida e sai ao se curar', () => {
    const f = directorFixture(), d = f.director;
    f.player.life = 100; f.setEnemies(3);
    assert.equal(f.env.Script_choose_action_fsm(''), 0); assert.equal(d.fsm_state, 'RECOVERY');
    f.setEnemies(0);
    assert.equal(f.env.Script_choose_action_fsm(''), 4, 'sala vazia com vida baixa gera onda leve');
    f.player.life = 300; f.setEnemies(0);
    assert.notEqual(f.env.Script_choose_action_fsm(''), 0); assert.equal(d.fsm_state, 'BUILD_UP');
});

test('UTILITY alcanca as seis acoes, nunca trava com sala vazia e alivia com vida baixa ou sala cheia', () => {
    const f = directorFixture(), seen = new Set();
    for (let h = 0.05; h <= 1.0001; h += 0.05) for (let n = 0; n <= 10; n++) {
        f.player.life = 500 * h; f.setEnemies(n);
        const a = f.env.Script_choose_action_utility('');
        seen.add(a);
        if (n === 0) assert.notEqual(a, 0, `sala vazia (hp ${h.toFixed(2)}) nao pode escolher NO_SPAWN`);
    }
    assert.deepEqual([...seen].sort(), [0, 1, 2, 3, 4, 5]);
    f.player.life = 500; f.setEnemies(10); assert.equal(f.env.Script_choose_action_utility(''), 0);
    f.player.life = 50; f.setEnemies(3); assert.equal(f.env.Script_choose_action_utility(''), 0);
    f.player.life = 500; f.setEnemies(0); assert.equal(f.env.Script_choose_action_utility(''), 5);
});

test('spawn aplica vida, velocidade e dano de cada acao nas variaveis que o inimigo usa', () => {
    const f = directorFixture(), created = [];
    Object.assign(f.env, {
        instance_number: () => 0, view_camera: [0], camera_get_view_x: () => 0, camera_get_view_y: () => 0,
        camera_get_view_width: () => 640, camera_get_view_height: () => 360,
        irandom_range: lo => lo, random_range: lo => lo, random: () => 0, choose: (...xs) => xs[0],
        Object_player: {x: 1000, y: 1000}, room_width: 4000, room_height: 4000,
        instance_create_layer: () => { const e = {life_max: 100, life: 100, previous_life: 100, enemy_speed: 3, strength: 50}; created.push(e); return e; }
    });
    f.global.max_enemies = 100;
    // repeat (n) do GML vira um for equivalente no JavaScript.
    const spawnSource = read('scripts/Script_execute_spawning/Script_execute_spawning.gml')
        .replace(/repeat \((\w+)\) \{/, 'for (let __r = 0; __r < $1; __r++) {');
    load(f.env, {}, spawnSource, ['Script_execute_spawning', 'Script_enemy_scaling']);
    f.env.round = Math.round; f.env.Object_game = {survival_time: 29.9};
    const expected = {1: [50, 2.0, 10], 2: [150, 0.8, 25], 3: [40, 3.0, 60], 4: [80, 1.2, 15], 5: [60, 1.6, 10]};
    for (const [action, [hp, spd, dmg]] of Object.entries(expected)) {
        created.length = 0; f.env.Script_execute_spawning(Number(action));
        assert(created.length > 0);
        for (const e of created) {
            assert.deepEqual([e.life_max, e.life, e.previous_life, e.enemy_speed, e.strength], [hp, hp, hp, spd, dmg], `acao ${action}`);
        }
    }
    // Aos 60 s (nivel 2): vida +40% e dano +30%; a velocidade nao muda.
    f.env.Object_game.survival_time = 60;
    created.length = 0; f.env.Script_execute_spawning(1);
    assert.deepEqual([created[0].life, created[0].life_max, created[0].strength, created[0].enemy_speed], [70, 70, 13, 2]);
    created.length = 0; f.env.Script_execute_spawning(0); assert.equal(created.length, 0);
});

const RUNNER = 'objects/Object_test_runner/';
const runnerMacros = Object.fromEntries([...read(RUNNER + 'Create_0.gml').matchAll(/#macro (\w+) "([^"]+)"/g)].map(([, k, v]) => [k, v]));
const runnerTotal = name => Number(read(RUNNER + 'Create_0.gml').match(new RegExp(`${name} = (\\d+)`))[1]);
// Cada chamada equivale a abrir o jogo: globais novas, mas o mesmo disco.
function runnerFixture(disk, resume) {
    const f = fixture();
    const runner = Object.fromEntries(['training_matches', 'validation_matches', 'initial_seed', 'configs', 'config_index', 'finished',
        'last_match_counter', 'start_config', 'update_phase', 'advance', 'brain_to_save', 'save_progress', 'read_progress',
        'load_progress', 'character', 'director'].map(k => [k, undefined]));
    const state = {f, runner, closed: 0, seeds: [], crashOn: null};
    const crash = step => { if (state.crashOn === step) throw new Error('queda'); };
    Object.assign(f.env, runnerMacros, {undefined, room: 'menu', Room_game: 'game', randomize: () => {},
        random_set_seed: v => state.seeds.push(v), room_goto: r => { f.env.room = r; }, game_end: () => { state.closed++; },
        is_undefined: v => v === undefined, string_byte_length: t => Buffer.byteLength(t), buffer_fixed: 0, buffer_string: 0,
        buffer_create: () => ({text: ''}), buffer_write: (h, t, v) => { h.text = v; }, buffer_read: h => h.text, buffer_delete: () => {},
        buffer_save: (h, n) => {
            if (state.crashOn === 'save') { disk.set(n, h.text.slice(0, 50)); crash('save'); }
            disk.set(n, h.text);
        },
        buffer_load: n => ({text: disk.get(n)}), file_exists: n => disk.has(n),
        file_delete: n => { disk.delete(n); },
        file_rename: (from, to) => { crash('rename'); assert(!disk.has(to)); disk.set(to, disk.get(from)); disk.delete(from); }});
    f.global.test_resume = resume;
    load(f.env, runner, `function runnerCreate() {${read(RUNNER + 'Create_0.gml')}}
        function roomEnd() {${read(RUNNER + 'Other_5.gml')}}
        function runnerStep() {${read(RUNNER + 'Step_0.gml')}}
        function roomStart() {${read(RUNNER + 'Other_4.gml')}}`, ['runnerCreate', 'roomEnd', 'runnerStep', 'roomStart']);
    state.open = () => { f.env.runnerCreate(); return state; };
    state.match = () => { f.global.match_counter++; f.env.roomEnd(); };
    return state;
}

test('bateria de testes: 6 combinacoes de treino + validacao, cada uma do zero, e fecha o jogo', () => {
    const disk = new Map(), train = runnerTotal('training_matches'), validation = runnerTotal('validation_matches');
    const t = runnerFixture(disk, false), {f, runner} = t;
    f.global.match_counter = 57; f.global.player_ai_training = false; f.global.ai_replay = [1];
    f.global.ai_q_table = {antigo: [1]};
    t.open();
    assert.equal(f.env.room, 'game'); assert.equal(f.global.bot_mode, 'LIGADO');
    f.global.spawner_timer_30s = 27; f.env.roomStart(); assert.equal(f.global.spawner_timer_30s, 0);
    f.env.Object_input = {input_toggle_bot: true, input_toggle_ai_training: true}; f.env.runnerStep();
    assert.deepEqual(f.env.Object_input, {input_toggle_bot: false, input_toggle_ai_training: false});
    const runs = [], brains = new Set(), models = new Set();
    let total = 0;
    while (!t.closed && total < 5000) {
        const key = `${f.global.current_character} x ${runner.director}`;
        let run = runs.at(-1);
        if (!run || run.key !== key) {
            runs.push(run = {key, train: 0, validation: 0});
            assert.equal(f.global.match_counter, 1); assert.equal(f.global.ai_replay.length, 0);
            assert.deepEqual(f.global.ai_q_table, {}); assert.equal(f.global.ai_training_decisions, 0);
            assert.equal(f.global.ai_epsilon, constants.PLAYER_AI_EPSILON_START);
            brains.add(f.global.ai_brain); models.add(f.global.player_model_id);
            // Simula o aprendizado da combinacao, que nao pode vazar para a proxima.
            f.global.ai_replay.push(1); f.global.ai_q_table.x = [1]; f.global.ai_training_decisions = 9; f.global.ai_epsilon = 0.1;
        }
        // Nenhum treino pode ocorrer depois da primeira validacao.
        if (f.global.player_ai_training) { assert.equal(run.validation, 0); run.train++; } else run.validation++;
        assert(brains.has(f.global.ai_brain), 'a validacao usa a rede treinada');
        total++; t.match();
    }
    assert.deepEqual(runs, ['Ranged x Q_TABLE', 'Meele x Q_TABLE', 'Ranged x FSM', 'Meele x FSM', 'Ranged x UTILITY', 'Meele x UTILITY']
        .map(key => ({key, train, validation})));
    assert.equal(t.closed, 1); assert.equal(brains.size, 6); assert.equal(models.size, 6); assert.equal(new Set(t.seeds).size, 1);
    f.env.roomEnd(); assert.equal(t.closed, 1);
    assert.equal(disk.size, 0, 'bateria concluida nao deixa progresso para continuar');
});

test('bateria retoma de onde parou, com todo o aprendizado', () => {
    const disk = new Map(), train = runnerTotal('training_matches'), all = train + runnerTotal('validation_matches');
    let t = runnerFixture(disk, false).open(), g = t.f.global;
    for (let i = 0; i < all + 5; i++) t.match();
    assert.equal(t.runner.config_index, 1); assert.equal(g.match_counter, 6);
    g.ai_brain.weights_ih[3][4] = 0.777; g.ai_target_brain.weights_ho[2][1] = 0.555;
    g.ai_replay.push({inputs: [0.5], action: 2, reward: -1, next_inputs: -4, next_actions: [], terminal: true}); g.ai_replay_next = 1;
    g.ai_q_table['s'] = [1, 2]; g.ai_epsilon = 0.33; g.ai_training_decisions = 44; g.ai_melee_training_decisions = 44;
    g.ai_adapt_melee.boost = 0.2; g.ai_target_sync_timer = 123;
    t.match();
    const keys = ['match_counter', 'player_model_id', 'director_model_id', 'ai_replay', 'ai_replay_next', 'ai_q_table', 'ai_epsilon', 'ai_training_decisions',
        'ai_melee_training_decisions', 'ai_ranged_training_decisions', 'ai_adapt_melee', 'ai_adapt_ranged', 'ai_target_sync_timer', 'current_character', 'player_ai_training', 'bot_mode'];
    const expected = JSON.stringify(keys.map(k => g[k]));
    // Fechar no meio da partida seguinte descarta so essa partida.
    g.ai_brain.weights_ih[3][4] = 9; g.ai_epsilon = 9; t.f.env.roomEnd();
    t = runnerFixture(disk, true).open(); g = t.f.global;
    assert.equal(JSON.stringify(keys.map(k => g[k])), expected);
    assert.equal(g.ai_brain.weights_ih[3][4], 0.777); assert.equal(g.ai_target_brain.weights_ho[2][1], 0.555);
    assert.equal(typeof g.ai_brain.forward, 'function'); assert.equal(typeof g.ai_target_brain.forward, 'function');
    assert.equal(t.runner.director, 'Q_TABLE'); assert.equal(t.f.env.room, 'game');
    // Retomar durante a validacao mantem os pesos congelados.
    while (g.match_counter <= train) t.match();
    t = runnerFixture(disk, true).open(); assert.equal(t.f.global.player_ai_training, false);
    let left = 0; while (!t.closed && left < 5000) { t.match(); left++; }
    assert.equal(left, all * 5 - train); assert.equal(t.closed, 1);
});

test('bateria sobrevive a queda durante a gravacao e ignora progresso invalido', () => {
    for (const [step, counter] of [['save', 4], ['rename', 5]]) {
        const disk = new Map(), t = runnerFixture(disk, false).open();
        for (let i = 0; i < 3; i++) t.match();
        t.crashOn = step; assert.throws(t.match, /queda/);
        const r = runnerFixture(disk, true).open(); assert.equal(r.f.global.match_counter, counter, step);
        r.match(); assert.equal(runnerFixture(disk, true).open().f.global.match_counter, counter + 1);
    }
    for (const bad of ['', '{', '{}', '[]', '{"q_table":{},"brain":1}']) {
        const r = runnerFixture(new Map([[runnerMacros.TEST_PROGRESS_FILE, bad]]), true).open();
        assert.equal(r.f.global.match_counter, 1); assert.equal(r.runner.config_index, 0);
    }
    const disk = new Map(), t = runnerFixture(disk, false).open(); t.match();
    assert.equal(runnerFixture(disk, false).open().f.global.match_counter, 1, 'rodar do zero ignora o progresso');
});

console.log(`${passed} testes de regressao passaram.`);
