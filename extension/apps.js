import Gio from 'gi://Gio';
import GioUnix from 'gi://GioUnix';
import GLib from 'gi://GLib';

import {read, size} from './metrics.js';

const uid = Gio.Credentials.new().get_unix_user();
const root = '/sys/fs/cgroup/user.slice/user-' + uid + '.slice/user@' + uid + '.service/app.slice/';
const names = new Map();

export function scopeInfo(unit) {
    const snap = unit.match(/^snap\.([\w-]+)\.([\w-]+)-[0-9a-f]{8}-[0-9a-f-]{27}\.scope$/);
    if (snap)
        return {id: snap[1] + '_' + snap[2], snap: snap[2]};

    const app = unit.match(/^app-(?:gnome-|flatpak-)?(.+?)(?:-(\d+)\.scope|(?:@[^.]*)?\.service)$/);
    if (!app)
        return null;
    const id = app[1].replace(/\\x([\da-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    return {id, pid: Number(app[2]) || null};
}

function appName(id) {
    if (!names.has(id)) {
        const info = GioUnix.DesktopAppInfo.new(id + '.desktop');
        const fallback = (id.split('.').pop() || id).replace(/[_-]/g, ' ');
        names.set(id, info?.get_name() ?? fallback[0].toUpperCase() + fallback.slice(1));
    }
    return names.get(id);
}

function counter(text, key) {
    return Number(text.match(new RegExp('^' + key + ' (\\d+)', 'm'))?.[1] ?? 0);
}

function startTime(pid) {
    const stat = read('/proc/' + pid + '/stat');
    return stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19];
}

function identity(pid, unit) {
    if (!pid || !read(root + unit + '/cgroup.procs').split('\n').includes(String(pid)))
        return null;
    const start = startTime(pid);
    return start ? {pid, unit, start} : null;
}

export function stillRunning(target) {
    return identity(target.pid, target.unit)?.start === target.start;
}

function readGroups() {
    const groups = [];
    const dir = GLib.Dir.open(root, 0);
    try {
        for (let unit = dir.read_name(); unit; unit = dir.read_name()) {
            const info = scopeInfo(unit);
            if (!info)
                continue;
            const path = root + unit + '/';
            const mem = read(path + 'memory.stat');
            const cpu = read(path + 'cpu.stat');
            if (!mem || !cpu)
                continue;

            // Launchers may move their main process into a second scope.
            // Use the recorded launch PID only while it belongs to this group.
            let pid = info.pid;
            if (!pid) {
                const ids = read(path + 'cgroup.procs').trim().split('\n').map(Number).filter(Boolean);
                // cgroup.procs has no defined ordering. Prefer the oldest
                // matching Snap process. Skip ambiguous service leaders.
                if (info.snap) {
                    let earliest = Infinity;
                    for (const n of ids) {
                        if (read('/proc/' + n + '/comm').trim() !== info.snap)
                            continue;
                        const started = Number(startTime(n));
                        if (started < earliest) {
                            earliest = started;
                            pid = n;
                        }
                    }
                } else if (ids.length === 1) {
                    [pid] = ids;
                }
            }
            groups.push({...info, unit, target: identity(pid, unit),
                ram: counter(mem, 'anon') + counter(mem, 'shmem'),
                ticks: counter(cpu, 'usage_usec')});
        }
    } finally {
        dir.close();
    }
    return groups;
}

export function rank(groups, previous, now, cores) {
    const ticks = new Map();
    const apps = new Map();
    const capacity = previous ? (now - previous.now) * cores : 0;
    const aliases = new Map();
    for (const group of groups) {
        if (group.pid && group.unit.startsWith('app-gnome-'))
            aliases.set(group.pid, group.id);
    }
    for (const group of groups) {
        const id = aliases.get(group.pid) ?? group.id;
        if (!apps.has(id))
            apps.set(id, {id, ram: 0, cpu: 0, targets: []});
        const app = apps.get(id);
        app.ram += group.ram;
        if (group.target)
            app.targets.push(group.target);
        ticks.set(group.unit, group.ticks);
        const old = previous?.ticks?.get(group.unit);
        if (capacity > 0 && old !== undefined)
            app.cpu += Math.max(0, group.ticks - old) / capacity;
    }

    // Omit orphan helper scopes without a known app leader.
    const running = [...apps.values()].filter(app => app.targets.length && app.ram);
    const top = key => [...running].sort((a, b) => b[key] - a[key] || b.ram - a.ram)
        .slice(0, 5);
    return {ticks, now, ram: top('ram'), cpu: capacity > 0 ? top('cpu') : []};
}

export function sampleApps(previous) {
    try {
        const result = rank(readGroups(), previous, GLib.get_monotonic_time(), GLib.get_num_processors());
        for (const app of [...result.ram, ...result.cpu])
            app.name = appName(app.id);
        return result;
    } catch {
        return {ram: [], cpu: [], unavailable: true};
    }
}

export function appUsage(app, key) {
    if (key === 'ram')
        return size(app.ram);
    if (app.cpu > 0 && app.cpu < 0.001)
        return '<0.1%';
    return (100 * app.cpu).toFixed(1) + '%';
}

export const rankings = new Map([['ram', 'Top 5 by RAM'], ['cpu', 'Top 5 by CPU']]);

// A background app or the session indicator may have no Shell window API.
// Pass a snapshot of the selected leaders, never a command line or a rank.
export function requestExit(app, onError) {
    try {
        const script = Gio.File.new_for_uri(import.meta.url).get_parent().get_child('close.py').get_path();
        const child = Gio.Subprocess.new(['/usr/bin/python3', '-I', script,
            JSON.stringify(app.targets)], Gio.SubprocessFlags.NONE);
        child.wait_check_async(null, (source, result) => {
            try {
                source.wait_check_finish(result);
            } catch {
                onError('The app stopped, changed, or could not be closed. Refresh the menu.');
            }
        });
    } catch (e) {
        onError(e.message);
    }
}
