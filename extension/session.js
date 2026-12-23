// Optional one-session AppIndicator while GNOME Shell awaits its next login.
import AppIndicator from 'gi://AyatanaAppIndicator3?version=0.1';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=3.0';

import {disks, panelText, percent, queryDisk, sample} from './metrics.js';
import {appUsage, rankings, requestExit, sampleApps} from './apps.js';
import {displayOptions, localSettings, watchPanel} from './settings.js';
import {actions, cleanup, retention} from './storage.js';

Gtk.init(null);
const indicator = AppIndicator.Indicator.new('ubuntu-lifesavers',
    'utilities-system-monitor-symbolic', AppIndicator.IndicatorCategory.HARDWARE);
indicator.set_title('Ubuntu Lifesavers');
const menu = new Gtk.Menu();

function item(label, action) {
    const entry = new Gtk.MenuItem({label, sensitive: !!action});
    if (action)
        entry.connect('activate', action);
    menu.append(entry);
    return entry;
}

item('System resources');
const ram = item('RAM');
const cpu = item('CPU');
const swap = item('Swap');
const network = item('Network');
menu.append(new Gtk.SeparatorMenuItem());

function confirmClose(app) {
    const dialog = new Gtk.MessageDialog({
        text: 'Close ' + app.name + '?',
        secondary_text: 'This asks the app to exit, including background tasks. Unsaved work may be lost.',
        message_type: Gtk.MessageType.WARNING,
        modal: true,
    });
    dialog.add_button('Cancel', Gtk.ResponseType.CANCEL);
    dialog.add_button('Close app', Gtk.ResponseType.ACCEPT);
    dialog.set_default_response(Gtk.ResponseType.CANCEL);
    dialog.connect('response', (_, response) => {
        dialog.destroy();
        if (response === Gtk.ResponseType.ACCEPT)
            requestExit(app, message => {
                const error = new Gtk.MessageDialog({
                    text: message, buttons: Gtk.ButtonsType.CLOSE,
                    message_type: Gtk.MessageType.ERROR,
                });
                error.connect('response', () => error.destroy());
                error.present();
            });
    });
    dialog.present();
}

const lists = new Map();
for (const [key, title] of rankings) {
    const parent = new Gtk.MenuItem({label: title});
    const sub = new Gtk.Menu();
    parent.set_submenu(sub);
    menu.append(parent);
    const entries = Array.from({length: 5}, () => {
        const entry = new Gtk.MenuItem({label: 'Measuring…', sensitive: false});
        entry.connect('activate', () => {
            if (entry.app)
                confirmClose(entry.app);
        });
        sub.append(entry);
        return entry;
    });
    lists.set(key, entries);
}
menu.append(new Gtk.SeparatorMenuItem());
item('Storage Sense');
const drives = new Map();
for (const [path, name] of disks()) {
    const title = name + '  ' + path;
    const entry = item(title);
    drives.set(path, usage => { entry.label = describe(title, usage); });
}

const privacy = new Gio.Settings({schema_id: 'org.gnome.desktop.privacy'});
const age = item(retention(privacy));
privacy.connect('changed::old-files-age', () => { age.label = retention(privacy); });
for (const [key, label] of cleanup) {
    const toggle = new Gtk.CheckMenuItem({label});
    privacy.bind(key, toggle, 'active', Gio.SettingsBindFlags.DEFAULT);
    menu.append(toggle);
}
menu.append(new Gtk.SeparatorMenuItem());
for (const [name, action] of actions())
    item(name, action);
item('Taskbar Settings…', () => {
    const script = Gio.File.new_for_uri(import.meta.url).get_parent().get_child('session-prefs.js');
    Gio.Subprocess.new(['/usr/bin/gjs', '-m', script.get_path()], Gio.SubprocessFlags.NONE);
});
menu.show_all();
indicator.set_menu(menu);

function describe(title, usage, fallback = 'Unavailable') {
    return title + '    ' + (usage ? usage.detail + '    ' + percent(usage.fraction) : fallback);
}

const settings = localSettings();
let stats, apps;

function updatePanel() {
    const text = panelText(stats, displayOptions(settings));
    indicator.set_label(text, text);
}

function refresh() {
    stats = sample(stats);
    updatePanel();
    ram.label = describe('RAM', stats.ram);
    cpu.label = ['CPU', stats.frequency, percent(stats.load)].filter(Boolean).join('    ');
    swap.label = describe('Swap', stats.swap, stats.swapOff ? 'Off' : 'Unavailable');
    network.label = 'Network    ' + stats.traffic;
    apps = sampleApps(apps);
    for (const [key, entries] of lists) {
        const list = apps[key];
        entries.forEach((entry, i) => {
            const app = list[i];
            entry.app = app;
            entry.visible = !!app || (!list.length && i === 0);
            entry.sensitive = !!app;
            const hint = key === 'cpu' && apps.ram.length ? 'Measuring…' : 'No apps available';
            entry.label = app ? [app.name, appUsage(app, key), 'Close…'].join('    ') : hint;
        });
    }
    return GLib.SOURCE_CONTINUE;
}

let request;
function refreshDisks() {
    request?.cancel();
    request = new Gio.Cancellable();
    for (const [path, update] of drives)
        queryDisk(path, request, update);
    return GLib.SOURCE_CONTINUE;
}

watchPanel(settings, refresh, updatePanel);
refreshDisks();
indicator.set_status(AppIndicator.IndicatorStatus.ACTIVE);
GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 10, refreshDisks);
Gtk.main();
