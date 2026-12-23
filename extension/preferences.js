import Adw from 'gi://Adw?version=1';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';
import Pango from 'gi://Pango';

import {panelText} from './metrics.js';
import {displayOptions, readings} from './settings.js';

const example = {
    ram: {fraction: 0.48}, load: 0.12, swap: {fraction: 0.06},
    rates: [1.5 * 1024 ** 2, 86 * 1024],
};

export function fillWindow(window, settings, temporary = false) {
    window.set_default_size(560, 790);
    window.search_enabled = false;
    const page = new Adw.PreferencesPage({title: 'Taskbar'});
    window.add(page);

    const preview = new Adw.PreferencesGroup({title: 'Taskbar preview'});
    page.add(preview);
    const reset = new Gtk.Button({label: 'Reset', tooltip_text: 'Restore taskbar defaults'});
    reset.add_css_class('flat');
    reset.connect('clicked', () => {
        for (const key of settings.settings_schema.list_keys())
            settings.reset(key);
    });
    preview.header_suffix = reset;
    const strip = new Gtk.Box({
        halign: Gtk.Align.CENTER, spacing: 6,
        margin_top: 14, margin_bottom: 14, margin_start: 8, margin_end: 8,
    });
    const card = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL});
    card.add_css_class('card');
    card.append(strip);
    preview.add(card);
    strip.append(new Gtk.Image({icon_name: 'utilities-system-monitor-symbolic'}));
    const label = new Gtk.Label({wrap: true, justify: Gtk.Justification.CENTER});
    strip.append(label);
    const updatePreview = () => {
        const attrs = new Pango.AttrList();
        attrs.insert(Pango.attr_scale_new(settings.get_int('text-size') / 100));
        label.attributes = attrs;
        label.label = panelText(example, displayOptions(settings));
        label.visible = !!label.label;
    };
    const handler = settings.connect('changed', updatePreview);
    window.connect('close-request', () => {
        settings.disconnect(handler);
        return false;
    });
    updatePreview();

    function toggle(group, key, title, subtitle = '') {
        const row = new Adw.SwitchRow({title, subtitle});
        group.add(row);
        settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
    }

    function number(group, key, title, min, max, step, subtitle = '') {
        const row = Adw.SpinRow.new_with_range(min, max, step);
        row.title = title;
        row.subtitle = subtitle;
        group.add(row);
        settings.bind(key, row, 'value', Gio.SettingsBindFlags.DEFAULT);
    }

    const appearance = new Adw.PreferencesGroup({title: 'Appearance and updates'});
    page.add(appearance);
    number(appearance, 'text-size', 'Text size (%)', 75, 130, 5,
        temporary ? 'The preview changes now. The taskbar font changes at your next sign-in.'
            : '100% matches the system panel font.');
    toggle(appearance, 'compact', 'Compact spacing', 'Keep the readings closer together.');
    number(appearance, 'refresh-seconds', 'Refresh interval (seconds)', 1, 10, 1);

    const visible = new Adw.PreferencesGroup({
        title: 'Show on the taskbar',
        description: 'Hidden readings stay in the menu. Turn everything off to show just the icon.',
    });
    page.add(visible);
    for (const [key, title] of readings)
        toggle(visible, 'show-' + key, title);
}
