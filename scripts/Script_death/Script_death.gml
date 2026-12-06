function Script_death(){
    if (death_processed) return;
    death_processed = true;
    if (global.bot_mode != "DESLIGADO" && instance_exists(Object_player_ai)) {
        with (Object_player_ai) Script_player_ai_update(true);
    }

    if (!variable_global_exists("match_counter")) {
        global.match_counter = 1;
    }
    
    var _match_id = global.match_counter;
    
    var _character = (object_index == Object_player_meele) ? "MELEE" : "RANGED";
    // So partidas de treinamento alimentam a exploracao adaptativa.
    if (global.bot_mode != "DESLIGADO" && global.player_ai_training) {
        Script_player_ai_adapt_record_match(_character == "RANGED", Object_game.survival_time);
    }
    Script_player_ai_adapt_init();
    var _filename = Script_telemetry_filename(_match_id, _character, global.ia_director);

    var _match_stats = {
        telemetry_file: _filename,
        match_id: _match_id,
        ai_director: global.ia_director,                  
        frames_survived: Object_game.survival_time,      
        player_type: instance_exists(Object_player) ? (Object_player.object_index == Object_player_meele ? "MELEE" : "RANGED") : "DESCONHECIDO",
        timestamp: current_time,      
        bot_mode: global.bot_mode,
        player_ai_mode: global.player_ai_training ? "TREINAMENTO" : "AVALIACAO",
        player_ai_mode_at_start: ai_mode_at_start,
        player_ai_mode_changed: ai_mode_changed,
        player_ai_effective_epsilon: global.player_ai_training ? global.ai_epsilon : 0,
        damage_dealt: total_damage_dealt,
        damage_taken: total_damage_taken,
        kills: total_kills,
        xp_collected: total_xp_collected,
        healing_received: total_healing_received,
        potions_collected: total_potions_collected,
        levels_gained: total_levels_gained,
        perks_collected: variable_global_exists("perks_collected") ? global.perks_collected : [],
        reward_profile: {
            name: "survival_priority_edge_v4",
            reward_scale: PLAYER_AI_REWARD_SCALE,
            td_error_clip: PLAYER_AI_TD_ERROR_CLIP,
            learning_rate: PLAYER_AI_LEARNING_RATE,
            per_second_alive: PLAYER_AI_SURVIVAL_REWARD_PER_SECOND,
            near_edge_penalty_per_second: PLAYER_AI_EDGE_PENALTY_PER_SECOND,
            edge_penalty_start_proximity: PLAYER_AI_EDGE_PENALTY_START,
            per_damage_dealt: PLAYER_AI_DAMAGE_REWARD,
            per_kill: PLAYER_AI_KILL_REWARD,
            per_damage_taken: -PLAYER_AI_DAMAGE_TAKEN_PENALTY,
            death: -300,
            gamma: PLAYER_AI_GAMMA
        },
        resource_rewards: {per_healed_hp: PLAYER_AI_HEAL_REWARD, per_level: PLAYER_AI_LEVEL_REWARD, per_xp_pickup: PLAYER_AI_XP_PICKUP_REWARD},
        player_model_id: global.player_model_id,
        player_implementation_version: PLAYER_AI_IMPLEMENTATION_VERSION,
        player_agent_variant: "shared_character_resources",
        player_character_encoding: {melee: 0, ranged: 1},
        player_exploration: {
            initial_epsilon: PLAYER_AI_EPSILON_START,
            minimum_epsilon: PLAYER_AI_EPSILON_MIN,
            decay_per_combat_decision: PLAYER_AI_EPSILON_DECAY,
            decay_counter: "per_character",
            decision_interval_frames: PLAYER_AI_DECISION_INTERVAL,
            training_decisions: global.ai_training_decisions,
            melee_training_decisions: global.ai_melee_training_decisions,
            ranged_training_decisions: global.ai_ranged_training_decisions,
            adaptive: {
                window_matches: PLAYER_AI_ADAPT_WINDOW,
                drop_ratio: PLAYER_AI_ADAPT_DROP_RATIO,
                boost_epsilon: PLAYER_AI_ADAPT_BOOST,
                boost_decay_per_decision: PLAYER_AI_ADAPT_BOOST_DECAY,
                cooldown_matches: PLAYER_AI_ADAPT_COOLDOWN,
                best_average_decay_per_match: PLAYER_AI_ADAPT_BEST_DECAY,
                melee: global.ai_adapt_melee,
                ranged: global.ai_adapt_ranged
            }
        },
        game_rules: {player_invincibility_frames: invincible_frames_max, enemy_spawn_rules: ENEMY_SPAWN_RULES_VERSION,
            enemy_scaling: {seconds_per_level: ENEMY_SCALING_SECONDS, hp_per_level: ENEMY_SCALING_HP, damage_per_level: ENEMY_SCALING_DAMAGE}},
        player_learning: {
            replay_capacity: PLAYER_AI_REPLAY_CAPACITY,
            replay_batch: PLAYER_AI_REPLAY_BATCH,
            replay_min_size: PLAYER_AI_REPLAY_MIN,
            replay_size: variable_global_exists("ai_replay") ? array_length(global.ai_replay) : 0,
            target_sync_interval: PLAYER_AI_TARGET_SYNC_INTERVAL
        },
        player_perception: {
            radius: PLAYER_AI_PERCEPTION_RADIUS,
            enemy_count_limit: PLAYER_AI_ENEMY_COUNT_LIMIT,
            input_order: ["nearest_enemy_distance", "health_ratio", "nearest_enemy_direction_x", "nearest_enemy_direction_y", "dash_ready", "nearby_enemy_count", "enemy_up_proximity", "enemy_down_proximity", "enemy_left_proximity", "enemy_right_proximity", "is_ranged", "potion_proximity", "potion_dx", "potion_dy", "xp_proximity", "xp_dx", "xp_dy", "left_edge_proximity", "right_edge_proximity", "top_edge_proximity", "bottom_edge_proximity"],
            sector_order: ["up", "down", "left", "right"],
            resource_input_order: ["potion_proximity", "potion_dx", "potion_dy", "xp_proximity", "xp_dx", "xp_dy"],
            boundary_input_order: ["left_edge_proximity", "right_edge_proximity", "top_edge_proximity", "bottom_edge_proximity"],
            boundary_encoding: "1 at edge; fades to 0 at half room width or height",
            proximity_encoding: "1 - distance / radius; empty = 0",
            direction_encoding: "cos/sin of nearest enemy direction (GameMaker y down); no enemy = 0, 0"
        },
        director_model_type: global.ia_director,
        director_model_id: global.director_model_id,
        director_implementation_version: (global.ia_director == "Q_TABLE") ? DIRECTOR_Q_IMPLEMENTATION_VERSION
            : ((global.ia_director == "FSM") ? DIRECTOR_FSM_IMPLEMENTATION_VERSION : DIRECTOR_UTILITY_IMPLEMENTATION_VERSION),
        director_learning: variable_global_exists("director_telemetry") ? global.director_telemetry : noone,
        director_actions: ["NO_SPAWN", "FAST_SWARM", "TANK_FRONT", "FAST_HIGH_DAMAGE_MIXED", "BALANCED_FRONT", "MAX_ENEMY_SWARM"],
        player_brain: noone, 
        q_table: noone       
    };

    if (global.ia_director == "Q_TABLE" && variable_global_exists("ai_q_table")) {
        _match_stats.q_table = global.ai_q_table;
    }

    if (variable_global_exists("ai_brain") && is_struct(global.ai_brain)) {
        _match_stats.player_brain = {
            model_id: global.player_model_id,
            model_version: PLAYER_AI_MODEL_VERSION,
            action_version: PLAYER_AI_ACTION_VERSION,
            perception_radius: PLAYER_AI_PERCEPTION_RADIUS,
            enemy_count_limit: PLAYER_AI_ENEMY_COUNT_LIMIT,
            input_size: global.ai_brain.input_size,
            hidden_size: global.ai_brain.hidden_size,
            output_size: global.ai_brain.output_size,
            weights_ih: global.ai_brain.weights_ih,
            weights_ho: global.ai_brain.weights_ho,
            bias_h: global.ai_brain.bias_h,
            bias_o: global.ai_brain.bias_o,
            training_decisions: global.ai_training_decisions,
            melee_training_decisions: global.ai_melee_training_decisions,
            ranged_training_decisions: global.ai_ranged_training_decisions,
            ai_epsilon: global.ai_epsilon,
            adaptive_exploration: {melee: global.ai_adapt_melee, ranged: global.ai_adapt_ranged}
        };
    }

    var _json_string = json_stringify(_match_stats);
    
    var _file = file_text_open_write(_filename);
    if (_file < 0) {
        show_debug_message("Falha ao salvar telemetria: " + _filename);
    } else {
        file_text_write_string(_file, _json_string);
        file_text_close(_file);
    }

    global.match_counter++;

    if (instance_exists(Object_player) && Object_player.life <= 0 && global.bot_mode != "DESLIGADO") {
        room_restart();
    } else {
        instance_create_layer(0, 0, "Instances", Object_death_menu);
    }
}
