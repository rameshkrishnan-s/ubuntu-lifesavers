import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import {BarLevel} from 'resource:///org/gnome/shell/ui/barLevel.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {disks, panelText, percent, queryDisk, sample} from './metrics.js';
import {displayOptions, readings, watchPanel} from './settings.js';
import {actions, cleanup, retention} from './storage.js';

function section(menu, title) {
    const item = new PopupMenu.PopupBaseMenuItem({reactive: false, can_focus: false});
    const box = new St.BoxLayout({
        orientation: Clutter.Orientation.VERTICAL,
        style_class: 'lifesavers-section', x_expand: true,
    });
    box.add_child(new St.Label({text: title, style_class: 'lifesavers-title'}));
    item.add_child(box);
    menu.addMenuItem(item);
    return box;
}

function row(box, name) {
    const line = new St.BoxLayout({style_class: 'lifesavers-line'});
    const value = new St.Label({text: '—', style_class: 'lifesavers-value'});
    line.add_child(new St.Label({text: name, x_expand: true}));
    line.add_child(value);
    box.add_child(line);
    return value;
}

function meter(box, name) {
    const label = row(box, name);
    const bar = new BarLevel({accessible_name: name, x_expand: true});
    bar.add_style_class_name('lifesavers-meter');
    box.add_child(bar);
    return (usage, fallback = 'Unavailable') => {
        label.text = usage ? [usage.detail, percent(usage.fraction)].filter(Boolean).join('   ') : fallback;
        bar.visible = !!usage;
        bar.value = usage?.fraction ?? 0;
        if (bar.value >= 0.9)
            bar.add_style_class_name('lifesavers-high');
        else
            bar.remove_style_class_name('lifesavers-high');
    };
}

export default class Lifesavers extends Extension {
    enable() {
        this.button = new PanelMenu.Button(0.5, 'Ubuntu Lifesavers');
        const panel = new St.BoxLayout({style_class: 'panel-status-menu-box'});
        this.icon = new St.Icon({
            icon_name: 'utilities-system-monitor-symbolic', style_class: 'system-status-icon',
        });
        panel.add_child(this.icon);
        this.label = new St.Label({style_class: 'lifesavers-value', y_align: Clutter.ActorAlign.CENTER});
        panel.add_child(this.label);
        this.button.add_child(panel);

        const menu = this.button.menu;
        const resources = section(menu, 'System resources');
        this.ram = meter(resources, 'RAM');
        this.cpu = meter(resources, 'CPU');
        this.swap = meter(resources, 'Swap');
        this.network = row(resources, 'Network');
        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this.settings = this.getSettings();
        const visibility = new PopupMenu.PopupSubMenuMenuItem('Show on taskbar');
        menu.addMenuItem(visibility);
        for (const [key, label] of readings) {
            const setting = 'show-' + key;
            const toggle = new PopupMenu.PopupSwitchMenuItem(label, this.settings.get_boolean(setting));
            this.settings.bind(setting, toggle, 'state', Gio.SettingsBindFlags.NO_SENSITIVITY);
            toggle.setSensitive(this.settings.is_writable(setting));
            visibility.menu.addMenuItem(toggle);
        }
        menu.addAction('Taskbar Settings…', () => this.openPreferences(), 'preferences-system-symbolic');
        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        const storage = section(menu, 'Storage Sense');
        this.drives = new Map();
        for (const [path, name] of disks())
            this.drives.set(path, meter(storage, name));

        const settings = new Gio.Settings({schema_id: 'org.gnome.desktop.privacy'});
        const options = new PopupMenu.PopupSubMenuMenuItem('Automatic cleanup');
        menu.addMenuItem(options);
        const age = new PopupMenu.PopupMenuItem('', {reactive: false, can_focus: false});
        options.menu.addMenuItem(age);
        const syncAge = () => { age.label.text = retention(settings); };
        settings.connectObject('changed::old-files-age', syncAge, age);
        syncAge();
        for (const [key, name] of cleanup) {
            const toggle = new PopupMenu.PopupSwitchMenuItem(name, settings.get_boolean(key));
            settings.bind(key, toggle, 'state', Gio.SettingsBindFlags.NO_SENSITIVITY);
            toggle.setSensitive(settings.is_writable(key));
            options.menu.addMenuItem(toggle);
        }
        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        for (const [name, action] of actions()) {
            menu.addAction(name, () => {
                try {
                    action();
                } catch (error) {
                    Main.notifyError(name, error.message);
                }
            });
        }

        Main.panel.addToStatusArea(this.uuid, this.button, 0, 'right');
        menu.connect('open-state-changed', (_, open) => {
            if (open) {
                this.showStats();
                this.updateDisks();
            } else {
                this.request?.cancel();
            }
        });
        this.stopUpdates = watchPanel(this.settings, () => this.tick(), () => this.updatePanel());
    }

    updatePanel() {
        const scale = this.settings.get_int('text-size') / 100;
        const style = 'font-size: ' + scale + 'em;';
        if (this.label.style !== style)
            this.label.style = style;
        const text = panelText(this.stats, displayOptions(this.settings));
        this.label.text = text;
        this.label.visible = !!text;
        this.icon.visible = !text;
        this.button.accessible_name = text ? 'Ubuntu Lifesavers, ' +
            text.replace('↓', 'download ').replace('↑', 'upload ') : 'Ubuntu Lifesavers';
    }

    tick() {
        this.stats = sample(this.stats);
        this.updatePanel();
        if (this.button.menu.isOpen) {
            this.showStats();
            if (this.stats.now - this.diskTime >= 10e6)
                this.updateDisks();
        }
    }

    showStats() {
        const {ram, load, swap, traffic, swapOff} = this.stats;
        this.ram(ram);
        this.cpu(load === null ? null : {fraction: load, detail: this.stats.frequency}, 'Measuring…');
        this.swap(swap, swapOff ? 'Off' : 'Unavailable');
        this.network.text = traffic;
    }

    updateDisks() {
        this.request?.cancel();
        this.request = new Gio.Cancellable();
        this.diskTime = GLib.get_monotonic_time();
        for (const [path, update] of this.drives)
            queryDisk(path, this.request, update);
    }

    disable() {
        this.stopUpdates();
        this.stopUpdates = this.settings = null;
        this.request?.cancel();
        this.button.destroy();
        this.icon = null;
        this.button = this.label = this.stats = this.request = null;
        this.ram = this.cpu = this.swap = this.network = this.drives = null;
    }
}
