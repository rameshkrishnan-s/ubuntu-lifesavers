import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

export const readings = new Map([
    ['ram', 'Memory (RAM)'],
    ['cpu', 'CPU usage'],
    ['swap', 'Swap usage'],
    ['download', 'Download speed ↓'],
    ['upload', 'Upload speed ↑'],
]);

// The standalone indicator and settings window run outside GNOME Shell.
export function localSettings() {
    const dir = Gio.File.new_for_uri(import.meta.url).get_parent().get_child('schemas');
    const source = Gio.SettingsSchemaSource.new_from_directory(dir.get_path(),
        Gio.SettingsSchemaSource.get_default(), false);
    const schema = source.lookup('org.gnome.shell.extensions.ubuntu-lifesavers', false);
    return new Gio.Settings({settings_schema: schema});
}

export function displayOptions(settings) {
    const options = {compact: settings.get_boolean('compact')};
    for (const key of readings.keys())
        options[key] = settings.get_boolean('show-' + key);
    return options;
}

// Appearance changes redraw the last sample without resetting CPU/network deltas.
export function watchPanel(settings, refresh, redraw) {
    let timer;
    function schedule() {
        if (timer)
            GLib.Source.remove(timer);
        timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT,
            settings.get_int('refresh-seconds'), () => {
                refresh();
                return GLib.SOURCE_CONTINUE;
            });
    }
    refresh();
    schedule();
    const handler = settings.connect('changed', (_, key) => {
        if (key === 'refresh-seconds')
            schedule();
        else
            redraw();
    });
    return () => {
        settings.disconnect(handler);
        GLib.Source.remove(timer);
    };
}
