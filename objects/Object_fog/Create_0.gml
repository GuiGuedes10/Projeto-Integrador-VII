fog_time = 0;
fog_count = 40;
fog_color = make_color_rgb(150, 150, 215);
fog_alpha_arena = 0.14;
fog_alpha_edge = 0.36;

if (!variable_global_exists("fog_sprite")) {
    var _size = 256;
    var _half = _size / 2;
    var _rings = 12;
    var _sides = 32;
    var _surface = surface_create(_size, _size);
    surface_set_target(_surface);
    draw_clear_alpha(c_white, 0);
    gpu_set_blendenable(false);
    for (var r = 0; r < _rings; r++) {
        var _t1 = r / _rings;
        var _t2 = (r + 1) / _rings;
        var _a1 = sqr(1 - _t1) * (1 + 2 * _t1);
        var _a2 = sqr(1 - _t2) * (1 + 2 * _t2);
        draw_primitive_begin(pr_trianglestrip);
        for (var i = 0; i <= _sides; i++) {
            var _angle = 360 * i / _sides;
            draw_vertex_color(_half + lengthdir_x(_half * _t1, _angle), _half + lengthdir_y(_half * _t1, _angle), c_white, _a1);
            draw_vertex_color(_half + lengthdir_x(_half * _t2, _angle), _half + lengthdir_y(_half * _t2, _angle), c_white, _a2);
        }
        draw_primitive_end();
    }
    gpu_set_blendenable(true);
    surface_reset_target();
    global.fog_sprite = sprite_create_from_surface(_surface, 0, 0, _size, _size, false, false, _half, _half);
    surface_free(_surface);
}
