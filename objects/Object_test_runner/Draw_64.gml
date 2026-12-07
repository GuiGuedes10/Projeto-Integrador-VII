if (finished) exit;
var _match = global.match_counter;
var _phase = global.player_ai_training
    ? "Treino " + string(_match) + "/" + string(training_matches)
    : "Validacao " + string(_match - training_matches) + "/" + string(validation_matches);
draw_set_color(c_yellow);
draw_set_alpha(1);
draw_set_halign(fa_left);
draw_set_valign(fa_top);
draw_text(20, display_get_gui_height() - 28, "TESTE " + string(config_index + 1) + "/" + string(array_length(configs))
    + " | " + character + " x " + director + " | " + _phase);
draw_set_color(c_white);
