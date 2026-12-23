import {appUsage, rank, scopeInfo} from '../extension/apps.js';
import {cpuSpeed} from '../extension/metrics.js';

let checks = 0;
function eq(actual, expected) {
    if (actual !== expected)
        throw new Error('Expected ' + expected + ', got ' + actual);
    checks++;
}

eq(scopeInfo('app-gnome-org.example.Editor-234.scope').id, 'org.example.Editor');
eq(scopeInfo('app-org.example.App-123.scope').pid, 123);
eq(scopeInfo('app-gnome-sample\\x2dapp-123.scope').id, 'sample-app');
eq(scopeInfo('snap.brave.brave-862b5cc0-63e7-459e-858f-1ed8756e6924.scope').id, 'brave_brave');
eq(scopeInfo('org.gnome.Shell@ubuntu.service'), null);
eq(scopeInfo('dbus.service'), null);
eq(cpuSpeed('cpu MHz : 1000.00\ncpu MHz : 3000.00\n'), '2.00 GHz avg');
eq(cpuSpeed('missing'), '');

function group(unit, ram, ticks, leader = true) {
    const info = scopeInfo(unit);
    return {unit, ...info, ram, ticks, target: leader ? {pid: info.pid} : null};
}
const groups = Array.from({length: 7}, (_, i) => group('app-editor' + i + '-10' + i + '.scope', i + 1, 500));
groups.push(group('app-gnome-fancy-333.scope', 20, 200, false),
    group('app-browser-333.scope', 10, 300),
    group('app-editor0-321.scope', 18, 140, false),
    group('app-orphan-444.scope', 500, 400, false));
const first = rank(groups, null, 100, 4);
eq(first.ram.length, 5);
eq(first.cpu.length, 0);
eq(first.ram[0].id, 'fancy');
eq(first.ram[0].ram, 30);
eq(first.ram[0].targets.length, 1);
eq(first.ram[1].id, 'editor0');
eq(first.ram[1].ram, 19);

groups[2].ticks += 200;
groups[4].ticks += 100;
groups[6].ticks = 0;
const second = rank(groups, first, 200, 4);
eq(second.cpu.length, 5);
eq(second.cpu[0].id, 'editor2');
eq(second.cpu[0].cpu, 0.5);
eq(second.cpu[1].cpu, 0.25);
eq(second.cpu[2].cpu, 0);
eq(appUsage(second.cpu[0], 'cpu'), '50.0%');
eq(appUsage({cpu: 0.00001}, 'cpu'), '<0.1%');
print(checks + ' app checks passed');
