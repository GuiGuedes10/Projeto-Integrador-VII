var _center_x = (bbox_left + bbox_right) / 2;
var _center_y = (bbox_top + bbox_bottom) / 2;
var _radius = glow_radius * max(abs(image_xscale), abs(image_yscale));
var _alpha = clamp(glow_alpha * image_alpha, 0, 1);
if (_radius > 0 && _alpha > 0) {
    draw_primitive_begin(pr_trianglefan);
    draw_vertex_color(_center_x, _center_y, glow_color, _alpha);
    for (var i = 0; i <= 24; i++) {
        var _angle = i * 15;
        draw_vertex_color(_center_x + lengthdir_x(_radius, _angle),
            _center_y + lengthdir_y(_radius, _angle), glow_color, 0);
    }
    draw_primitive_end();
}
draw_self();
