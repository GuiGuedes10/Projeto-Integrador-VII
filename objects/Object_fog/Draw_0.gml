var _camera = view_camera[0];
var _margin = 340;
var _left = camera_get_view_x(_camera) - _margin;
var _top = camera_get_view_y(_camera) - _margin;
var _span_x = camera_get_view_width(_camera) + _margin * 2;
var _span_y = camera_get_view_height(_camera) + _margin * 2;

for (var i = 0; i < fog_count; i++) {
    var _x = frac(i * 0.618034) * _span_x + fog_time * (10 + (i % 5) * 4) - _left;
    var _y = frac(i * 0.754878) * _span_y + sin(fog_time * 0.2 + i) * 20 - _top;
    _x = _left + _x - floor(_x / _span_x) * _span_x;
    _y = _top + _y - floor(_y / _span_y) * _span_y;

    var _border = min(_x, _y, room_width - _x, room_height - _y);
    var _edge = clamp(1 - _border / 350, 0, 1);
    var _alpha = lerp(fog_alpha_arena, fog_alpha_edge, _edge) * (0.8 + 0.2 * sin(fog_time * 0.5 + i * 2));
    draw_sprite_ext(global.fog_sprite, 0, _x, _y, 1.7 + (i % 4) * 0.25, 1 + (i % 3) * 0.25, 0, fog_color, _alpha);
}
