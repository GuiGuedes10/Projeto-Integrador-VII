glow_radius = 16;
glow_alpha = 0.12;
glow_color = make_color_rgb(255, 220, 90);
depth = -999

instance_create_layer(x, y, layer, Object_shadow, {
    target: id
});