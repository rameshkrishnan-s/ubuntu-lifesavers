import GLib from 'gi://GLib';
import {panelText} from '../extension/metrics.js';
import {displayOptions, localSettings, readings, watchPanel} from '../extension/settings.js';

// Test only an in-memory copy, including when run from the installed desktop.
GLib.setenv('GSETTINGS_BACKEND', 'memory', true);
const settings = localSettings();
const stats = {
    ram: {fraction: 0.53}, load: 0.07, swap: {fraction: 0.01},
    rates: [1.5 * 1024 ** 2, 84 * 1024],
};
const render = () => panelText(stats, displayOptions(settings));
let checks = 0;
function eq(actual, expected) {
    if (actual !== expected)
        throw new Error('Expected ' + expected + ', got ' + actual);
    checks++;
}

const defaults = render();
eq(settings.get_int('text-size'), 80);
eq(settings.get_int('refresh-seconds'), 2);
eq(defaults, 'RAM 53% CPU 7% Swap 1% ↓1.5M/s ↑84K/s');
for (const [key, token] of Object.entries({
    ram: 'RAM', cpu: 'CPU', swap: 'Swap', download: '↓', upload: '↑',
})) {
    settings.set_boolean('show-' + key, false);
    eq(render().includes(token), false);
    eq(render().split(' ').length, 4);
    settings.reset('show-' + key);
    eq(render(), defaults);
}
let refreshes = 0;
let redraws = 0;
const stop = watchPanel(settings, () => refreshes++, () => redraws++);
settings.set_boolean('compact', false);
eq(render(), panelText(stats));
settings.set_boolean('show-upload', false);
eq(render().includes('↑'), false);
eq(render().includes('↓'), true);
settings.set_int('text-size', 115);
settings.set_int('refresh-seconds', 1);
eq(redraws, 3);
eq(refreshes, 1);
eq(localSettings().get_int('text-size'), 115);
for (const key of readings.keys())
    settings.set_boolean('show-' + key, false);
eq(render(), '');
settings.set_boolean('show-cpu', true);
eq(render().trim().replace(/\s+/g, ' '), 'CPU 7%');
stop();
const previous = redraws;
for (const key of settings.settings_schema.list_keys())
    settings.reset(key);
eq(redraws, previous);
eq(render(), defaults);
print(checks + ' settings checks passed');
