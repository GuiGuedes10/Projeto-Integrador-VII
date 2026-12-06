// Fica branco enquanto estiver invencivel apos um acerto.
if (invincible_timer > 0 && life > 0) {
    gpu_set_fog(true, c_white, 0, 0);
    draw_self();
    gpu_set_fog(false, c_white, 0, 0);
} else {
    draw_self();
}
if (dash_cooldown <= 0 || life <= 0) exit;

var _progress = clamp(1 - dash_cooldown / max(1, dash_cooldown_duration), 0, 1);
var _center_x = (bbox_left + bbox_right) / 2;
var _left = _center_x - dash_bar_width / 2;
var _top = bbox_bottom + dash_bar_offset;
var _old_color = draw_get_color();
var _old_alpha = draw_get_alpha();
draw_set_color(c_white);
draw_set_alpha(1);
draw_rectangle(_left, _top, _left + dash_bar_width, _top + dash_bar_height, true);
if (_progress > 0) {
    draw_rectangle(_left, _top, _left + dash_bar_width * _progress, _top + dash_bar_height, false);
}
draw_set_color(_old_color);
draw_set_alpha(_old_alpha);
