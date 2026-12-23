import Gio from 'gi://Gio';
import {cpuCounters, cpuSpeed, cpuUsage, disks, diskUsage, memory, network, networkRates, panelText, percent,
    queryDisk, sample, size, speeds} from '../extension/metrics.js';
import {retention} from '../extension/storage.js';

let checks = 0;
function eq(actual, expected) {
    if (actual !== expected)
        throw new Error('Expected ' + expected + ', got ' + actual);
    checks++;
}

const stats = memory('MemTotal: 8192 kB\nMemFree: 20 kB\nMemAvailable: 2048 kB\nSwapTotal: 0 kB\nSwapFree: 0 kB');
eq(stats.ram.fraction, 0.75);
eq(stats.ram.detail, '6.0 MiB / 8.0 MiB');
eq(stats.swap, null);
eq(stats.swapOff, true);
eq(memory('MemTotal: 100 kB').ram, null);
eq(memory('SwapTotal: 100 kB\nSwapFree: 80 kB').swap.fraction, 0.2);
eq(percent(null), '—');
eq(size(1024), '1.0 KiB');
eq(diskUsage(90, 10).fraction, 0.9);
eq(diskUsage(0, 0), null);
eq(cpuSpeed('cpu MHz : 1000.00\ncpu MHz : 3000.00\n'), '2.00 GHz avg');
eq(cpuSpeed('missing'), '');

const start = cpuCounters('cpu 10 0 0 30 0 0 0 0 5 0');
const end = cpuCounters('cpu 30 0 0 40 10 0 0 0 20 0');
eq(cpuUsage(start, end), 0.5);
eq(cpuUsage(start, start), null);

const net = (name, input, output) => name + ': ' + input + ' 0 0 0 0 0 0 0 ' + output + '\n';
const a = network(net('eth0', 20, 60) + net('lo', 1, 1));
const b = network(net('eth0', 2068, 30) + net('lo', 5, 8) + net('new', 800, 80));
const rates = networkRates(a, b, 2);
eq(speeds(rates), '↓ 1.0 KiB/s    ↑ 0 B/s');
eq(speeds(networkRates(a, b, 0)), '—');
const panel = values => panelText(values).replace(/\s+/g, ' ');
eq(panel({...stats, load: 0.05, rates}), 'RAM 75% CPU 5% Swap Off ↓1.0 KiB/s ↑ 0 B/s');
eq(panel({ram: {fraction: 1}, load: 1, swap: {fraction: 0.34}, rates: [12.3 * 1024, 2.5 * 1024 ** 2]}),
    'RAM 100% CPU 100% Swap 34% ↓ 12 KiB/s ↑2.5 MiB/s');
eq(panel({}), 'RAM — CPU — Swap — ↓— ↑—');
eq(panel({load: 0, rates: [0, 0]}), 'RAM — CPU 0% Swap — ↓ 0 B/s ↑ 0 B/s');
eq(retention({get_uint: () => 1}), 'Delete files older than 1 day');
eq(retention({get_uint: () => 30}), 'Delete files older than 30 days');

const live = sample();
eq(live.ram.fraction >= 0 && live.ram.fraction <= 1, true);
for (const path of disks().keys()) {
    const result = await new Promise(resolve => queryDisk(path, new Gio.Cancellable(), resolve));
    eq(result.fraction >= 0 && result.fraction <= 1, true);
    print(path, percent(result.fraction), result.detail);
}
print(checks + ' checks passed');
