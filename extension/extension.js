import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import {BarLevel} from 'resource:///org/gnome/shell/ui/barLevel.js';
import * as Dialog from 'resource:///org/gnome/shell/ui/dialog.js';
import * as ModalDialog from 'resource:///org/gnome/shell/ui/modalDialog.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {disks, panelText, percent, queryDisk, sample} from './metrics.js';
import {appUsage, rankings, requestExit, sampleApps, stillRunning} from './apps.js';
import {displayOptions, watchPanel} from './settings.js';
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

function topMenu(menu, title, confirm) {
    const section = new PopupMenu.PopupSubMenuMenuItem(title);
    menu.addMenuItem(section);
    return Array.from({length: 5}, () => {
        const entry = new PopupMenu.PopupMenuItem('');
        entry.label.x_expand = true;
        const value = new St.Label({style_class: 'lifesavers-value'});
        const close = new St.Label({text: 'Close…', style_class: 'lifesavers-close'});
        entry.add_child(value);
        entry.add_child(close);
        section.menu.addMenuItem(entry);
        entry.connect('activate', () => {
            if (entry.app)
                confirm(entry.app);
        });
        return (app, key, placeholder) => {
            entry.app = app;
            entry.visible = !!app || !!placeholder;
            entry.setSensitive(!!app);
            entry.label.text = app?.name ?? placeholder ?? '';
            value.text = app ? appUsage(app, key) : '';
            close.visible = !!app;
            entry.accessible_name = app ? 'Close ' + app.name + ', ' + value.text : entry.label.text;
        };
    });
}

function closeApp(app) {
    const failed = message => Main.notifyError('Could not close ' + app.name, message);
    if (!app.targets.every(stillRunning)) {
        failed('The selected app has changed. Open the menu again.');
        return;
    }
    const running = Shell.AppSystem.get_default().get_running();
    const windows = running.filter(candidate => candidate.get_windows().some(
        window => app.targets.some(target => target.pid === window.get_pid())));
    if (windows.length) {
        for (const candidate of windows)
            candidate.request_quit();
    } else {
        requestExit(app, failed);
    }
}

export default class Lifesavers extends Extension {
    enable() {
        this.button = new PanelMenu.Button(0.5, 'Ubuntu Lifesavers');
        const panel = new St.BoxLayout({style_class: 'panel-status-menu-box'});
        panel.add_child(new St.Icon({
            icon_name: 'utilities-system-monitor-symbolic', style_class: 'system-status-icon',
        }));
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
        this.lists = new Map();
        for (const [key, title] of rankings)
            this.lists.set(key, topMenu(menu, title, app => this.confirmClose(app)));
        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        const storage = section(menu, 'Storage Sense');
        this.drives = new Map();
        for (const [path, name] of disks())
            this.drives.set(path, meter(storage, name + '  ' + path));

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

        menu.addAction('Taskbar Settings…', () => this.openPreferences(), 'preferences-system-symbolic');
        Main.panel.addToStatusArea(this.uuid, this.button, 0, 'right');
        menu.connect('open-state-changed', (_, open) => {
            if (open) {
                this.showStats();
                this.updateDisks();
            } else {
                this.request?.cancel();
            }
        });
        this.settings = this.getSettings();
        this.stopUpdates = watchPanel(this.settings, () => this.tick(), () => this.updatePanel());
    }

    confirmClose(app) {
        this.button.menu.close();
        const dialog = new ModalDialog.ModalDialog();
        this.dialog = dialog;
        dialog.connect('destroy', () => { this.dialog = null; });
        dialog.contentLayout.add_child(new Dialog.MessageDialogContent({
            title: 'Close ' + app.name + '?',
            description: 'This can close all its windows and background tasks. Save your work first.',
        }));
        dialog.setButtons([
            {label: 'Cancel', default: true, key: Clutter.KEY_Escape, action: () => dialog.close()},
            {label: 'Close app', action: () => {
                dialog.close();
                closeApp(app);
            }},
        ]);
        if (!dialog.open())
            dialog.destroy();
    }

    updatePanel() {
        const scale = this.settings.get_int('text-size') / 100;
        const style = 'font-size: ' + scale + 'em;';
        if (this.label.style !== style)
            this.label.style = style;
        const text = panelText(this.stats, displayOptions(this.settings));
        this.label.text = text;
        this.label.visible = !!text;
        this.button.accessible_name = text ? 'Ubuntu Lifesavers, ' +
            text.replace('↓', 'download ').replace('↑', 'upload ') : 'Ubuntu Lifesavers';
    }

    tick() {
        this.stats = sample(this.stats);
        this.apps = sampleApps(this.apps);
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
        for (const [key, entries] of this.lists) {
            const list = this.apps[key];
            const hint = key === 'cpu' && this.apps.ram.length ? 'Measuring…' : 'No apps available';
            entries.forEach((update, i) => update(list[i], key, !list.length && !i ? hint : null));
        }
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
        this.dialog?.close();
        this.button.destroy();
        this.lists = this.apps = null;
        this.button = this.label = this.stats = this.request = null;
        this.ram = this.cpu = this.swap = this.network = this.drives = null;
    }
}
