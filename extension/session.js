// Optional one-session AppIndicator while GNOME Shell awaits its next login.
import AppIndicator from 'gi://AyatanaAppIndicator3?version=0.1';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=3.0';

import {disks, panelText, percent, queryDisk, sample} from './metrics.js';
import {setPanelIcon} from './session-icon.js';
import {displayOptions, localSettings, readings, watchPanel} from './settings.js';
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

const settings = localSettings();
const visibility = new Gtk.MenuItem({label: 'Show on taskbar'});
const choices = new Gtk.Menu();
visibility.set_submenu(choices);
menu.append(visibility);
for (const [key, label] of readings) {
    const toggle = new Gtk.CheckMenuItem({label});
    settings.bind('show-' + key, toggle, 'active', Gio.SettingsBindFlags.DEFAULT);
    choices.append(toggle);
}
item('Taskbar Settings…', () => {
    const script = Gio.File.new_for_uri(import.meta.url).get_parent().get_child('session-prefs.js');
    Gio.Subprocess.new(['/usr/bin/gjs', '-m', script.get_path()], Gio.SubprocessFlags.NONE);
});
menu.append(new Gtk.SeparatorMenuItem());
item('Storage Sense');
const drives = new Map();
for (const [path, name] of disks()) {
    const entry = item(name);
    drives.set(path, usage => { entry.label = describe(name, usage); });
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
menu.show_all();
indicator.set_menu(menu);

function describe(title, usage, fallback = 'Unavailable') {
    return title + '    ' + (usage ? usage.detail + '    ' + percent(usage.fraction) : fallback);
}

let stats;
let pending;

// Merge rapid checkbox changes into one icon update for the tray host.
function updatePanel() {
    if (pending)
        GLib.Source.remove(pending);
    pending = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 180, () => {
        pending = null;
        renderPanel();
        return GLib.SOURCE_REMOVE;
    });
}

function renderPanel() {
    const text = panelText(stats, displayOptions(settings));
    setPanelIcon(indicator, text, settings.get_int('text-size'));
}

function refresh() {
    const initial = !stats;
    stats = sample(stats);
    if (initial)
        renderPanel();
    else
        updatePanel();
    ram.label = describe('RAM', stats.ram);
    cpu.label = ['CPU', stats.frequency, percent(stats.load)].filter(Boolean).join('    ');
    swap.label = describe('Swap', stats.swap, stats.swapOff ? 'Off' : 'Unavailable');
    network.label = 'Network    ' + stats.traffic;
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
