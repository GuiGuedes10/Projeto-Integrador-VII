#macro PLAYER_AI_INPUT_SIZE 21
#macro PLAYER_AI_HEAL_REWARD 0.5
#macro PLAYER_AI_LEVEL_REWARD 20
#macro PLAYER_AI_EPSILON_START 0.5
#macro PLAYER_AI_EPSILON_MIN 0.10
#macro PLAYER_AI_EPSILON_DECAY 0.00005
#macro PLAYER_AI_DECISION_INTERVAL 12
#macro PLAYER_AI_PERCEPTION_RADIUS 300
#macro PLAYER_AI_ENEMY_COUNT_LIMIT 10
#macro PLAYER_AI_HIDDEN_SIZE 16
#macro PLAYER_AI_MODEL_VERSION 8
// Valor baixo: sobreviver ja e recompensado por evitar a penalidade de morte.
#macro PLAYER_AI_SURVIVAL_REWARD_PER_SECOND 5
#macro PLAYER_AI_EDGE_PENALTY_PER_SECOND 1
#macro PLAYER_AI_EDGE_PENALTY_START 0.75
#macro PLAYER_AI_DAMAGE_REWARD 0.02
#macro PLAYER_AI_KILL_REWARD 5
// Cada kill solta 2-9 orbes, que sao atraidos sozinhos a 150 px: recompensa baixa evita
// que mergulhar no grupo atras de XP compense o dano recebido.
#macro PLAYER_AI_XP_PICKUP_REWARD 1
// Por ponto de vida perdido; com o spawn v2 um acerto tira 10-60, ou seja, -10 a -60.
#macro PLAYER_AI_DAMAGE_TAKEN_PENALTY 1.0
// Horizonte de ~20 decisoes (~4 s), compativel com a velocidade com que se morre.
#macro PLAYER_AI_GAMMA 0.95
#macro PLAYER_AI_ACTION_VERSION 2
// Escala aplicada so no alvo TD; a telemetria continua registrando recompensas brutas.
#macro PLAYER_AI_REWARD_SCALE 0.01
#macro PLAYER_AI_TD_ERROR_CLIP 5
#macro PLAYER_AI_LEARNING_RATE 0.005
// Memoria curta (poucas partidas) para continuar acompanhando as mudancas do diretor.
#macro PLAYER_AI_REPLAY_CAPACITY 3000
#macro PLAYER_AI_REPLAY_BATCH 16
#macro PLAYER_AI_REPLAY_MIN 200
#macro PLAYER_AI_TARGET_SYNC_INTERVAL 500
// Exploracao adaptativa: volta a explorar quando a sobrevivencia recente cai.
#macro PLAYER_AI_ADAPT_WINDOW 20
#macro PLAYER_AI_ADAPT_DROP_RATIO 0.7
#macro PLAYER_AI_ADAPT_BOOST 0.3
#macro PLAYER_AI_ADAPT_BOOST_DECAY 0.0001
#macro PLAYER_AI_ADAPT_COOLDOWN 20
#macro PLAYER_AI_ADAPT_BEST_DECAY 0.99

enum player_ai_action {
    approach,
    retreat,
    idle,
    dash_away,
    dash_toward,
    retreat_attack,
    idle_attack,
    approach_attack,
    seek_potion,
    seek_xp,
    count
}

// Reinicia apenas a transicao da partida; preserva pesos e exploracao aprendidos.
function Script_player_ai_reset() {
    global.ai_timer = 0;
    global.ai_current_action = player_ai_action.idle;
    global.ai_last_inputs = noone;
    global.ai_player_last_action = -1;
    global.ai_accumulated_reward = 0;

    episode_player = instance_find(Object_player, 0);
    episode_finished = false;
    last_damage_dealt = 0;
    last_damage_taken = 0;
    last_kills = 0;
    last_xp_pickups = 0;
    last_healing_received = 0;
    last_levels_gained = 0;
    if (episode_player != noone) {
        last_damage_dealt = episode_player.total_damage_dealt;
        last_damage_taken = episode_player.total_damage_taken;
        last_kills = episode_player.total_kills;
        last_xp_pickups = episode_player.total_xp_pickups;
        last_healing_received = episode_player.total_healing_received;
        last_levels_gained = episode_player.total_levels_gained;
    }

    input_left = false;
    input_right = false;
    input_top = false;
    input_down = false;
    input_mb_left = false;
    input_shift = false;
    input_confirm = false;
    player_walk = false;
    input_aim_direction = 0;
    input_dash_direction = 0;
}
