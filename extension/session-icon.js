// Ubuntu AppIndicators renders plain text at the system font size. Its wide
// icon support lets this one-session indicator respect the user's text size.
import Cairo from 'cairo';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';

const desktop = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
const directory = GLib.build_filenamev([GLib.get_user_runtime_dir(), 'ubuntu-lifesavers']);
let frame = 0;
let previous;

function drawMonitor(path) {
    const image = new Cairo.ImageSurface(Cairo.Format.ARGB32, 26, 16);
    const cr = new Cairo.Context(image);
    cr.setSourceRGB(1, 1, 1);
    cr.setLineWidth(2);
    for (const [x, y] of [[7, 9], [11, 3], [15, 7], [19, 5]]) {
        cr.moveTo(x, 14);
        cr.lineTo(x, y);
    }
    cr.stroke();
    image.writeToPNG(path);
}

function draw(text, scale, path) {
    const font = Pango.FontDescription.from_string(desktop.get_string('font-name'));
    const px = font.get_size() / Pango.SCALE * 96 / 72 *
        desktop.get_double('text-scaling-factor') * 0.94 * scale / 100;
    font.set_weight(Pango.Weight.MEDIUM);
    font.set_absolute_size(Math.round(px) * Pango.SCALE);
    const layout = PangoCairo.create_layout(new Cairo.Context(
        new Cairo.ImageSurface(Cairo.Format.ARGB32, 1, 1)));
    layout.set_font_description(font);
    layout.set_text(text, -1);
    const [width, height] = layout.get_pixel_size();
    const image = new Cairo.ImageSurface(Cairo.Format.ARGB32,
        Math.max(width + 4, 2 * height), height + 2);
    const cr = new Cairo.Context(image);
    cr.moveTo(2, 1);
    PangoCairo.layout_path(cr, layout);
    cr.setSourceRGBA(0, 0, 0, 0.55);
    cr.setLineWidth(1.4);
    cr.strokePreserve();
    cr.setSourceRGB(1, 1, 1);
    cr.fill();
    image.writeToPNG(path);
}

export function setPanelIcon(indicator, text, scale) {
    const icon = 'utilities-system-monitor-symbolic';
    if (previous?.text === text && previous.scale === scale)
        return;
    try {
        GLib.mkdir_with_parents(directory, 0o700);
        // Alternate two runtime files so the shell receives a new icon name.
        frame = 1 - frame;
        const path = directory + (text ? '/panel-' + frame + '.png' : '/monitor.png');
        if (text)
            draw(text, scale, path);
        else
            drawMonitor(path);
        indicator.set_label('', '');
        indicator.set_icon_full(path, text || 'Ubuntu Lifesavers');
        previous = {text, scale};
    } catch (error) {
        previous = null;
        console.warn(error.message);
        indicator.set_icon_full(icon, 'Ubuntu Lifesavers');
        indicator.set_label(text, text);
    }
}
