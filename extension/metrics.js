import Gio from 'gi://Gio';
import GioUnix from 'gi://GioUnix';
import GLib from 'gi://GLib';

const decoder = new TextDecoder();
export function read(path) {
    try {
        return decoder.decode(GLib.file_get_contents(path)[1]);
    } catch {
        return '';
    }
}

export function percent(fraction) {
    return Number.isFinite(fraction) ? Math.round(100 * fraction) + '%' : '—';
}

function ratio(n, total) {
    return Math.min(1, Math.max(0, n / total));
}

export function size(bytes) {
    const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB'];
    let i = 0;
    while (bytes >= 1024 && i < units.length - 1) {
        bytes /= 1024;
        i++;
    }
    return bytes.toFixed(i && bytes < 100 ? 1 : 0) + ' ' + units[i];
}

export function memory(text) {
    const fields = {};
    for (const [, key, value] of text.matchAll(/^(\w+):\s+(\d+) kB/gm))
        fields[key] = Number(value) * 1024;
    function usage(total, free) {
        if (!total || !Number.isFinite(free))
            return null;
        const used = Math.max(0, total - free);
        return {fraction: ratio(used, total), detail: size(used) + ' / ' + size(total)};
    }
    return {
        ram: usage(fields.MemTotal, fields.MemAvailable),
        swap: usage(fields.SwapTotal, fields.SwapFree),
        swapOff: fields.SwapTotal === 0,
    };
}

export function cpuCounters(text) {
    // Guest time is already included in the user and nice counters.
    const ticks = text.split('\n', 1)[0].trim().split(/\s+/).slice(1, 9).map(Number);
    return {
        total: ticks.reduce((sum, n) => sum + n, 0),
        idle: ticks[3] + ticks[4],
    };
}

export function cpuUsage(before, after) {
    const elapsed = after.total - before.total;
    if (elapsed <= 0 || !Number.isFinite(after.idle + before.idle))
        return null;
    return ratio(elapsed - (after.idle - before.idle), elapsed);
}

export function network(text) {
    const interfaces = new Map();
    for (const line of text.split('\n')) {
        const [name, data] = line.trim().split(':');
        if (!data || name === 'lo')
            continue;
        const columns = data.trim().split(/\s+/).map(Number);
        if (Number.isFinite(columns[0] + columns[8]))
            interfaces.set(name, [columns[0], columns[8]]);
    }
    return interfaces;
}

export function speeds(before, after, seconds) {
    if (seconds <= 0)
        return '—';
    const rates = [0, 0];
    for (const [name, counters] of after) {
        const old = before.get(name);
        if (old) {
            for (let i = 0; i < 2; i++)
                rates[i] += Math.max(0, counters[i] - old[i]) / seconds;
        }
    }
    return '↓ ' + size(rates[0]) + '/s    ↑ ' + size(rates[1]) + '/s';
}

export function cpuSpeed(text) {
    const speeds = Array.from(text.matchAll(/^cpu MHz\s*:\s*([\d.]+)/gm), m => Number(m[1]));
    if (!speeds.length)
        return '';
    const mean = speeds.reduce((a, b) => a + b, 0) / speeds.length;
    return (mean / 1000).toFixed(2) + ' GHz avg';
}

export function sample(previous) {
    const now = GLib.get_monotonic_time();
    const cpu = cpuCounters(read('/proc/stat'));
    const net = network(read('/proc/net/dev'));
    return {
        now, cpu, net,
        frequency: cpuSpeed(read('/proc/cpuinfo')),
        ...memory(read('/proc/meminfo')),
        load: previous ? cpuUsage(previous.cpu, cpu) : null,
        traffic: previous ? speeds(previous.net, net, (now - previous.now) / 1e6) : '—',
    };
}

export function disks() {
    const paths = new Map([['/', 'System'], ['/home', 'Home'], ['/data', 'Data']]);
    for (const path of ['/home', '/data']) {
        if (!GioUnix.mount_entry_at(path)[0])
            paths.delete(path);
    }
    return paths;
}

export function diskUsage(used, free) {
    // Like df, exclude blocks reserved for the system from user capacity.
    if (used + free <= 0)
        return null;
    return {fraction: ratio(used, used + free), detail: size(free) + ' free'};
}

export function queryDisk(path, cancellable, update) {
    const file = Gio.File.new_for_path(path);
    file.query_filesystem_info_async('filesystem::used,filesystem::free',
        GLib.PRIORITY_DEFAULT, cancellable, (source, result) => {
            let usage = null;
            try {
                const info = source.query_filesystem_info_finish(result);
                if (info.has_attribute('filesystem::used') && info.has_attribute('filesystem::free'))
                    usage = diskUsage(info.get_attribute_uint64('filesystem::used'),
                        info.get_attribute_uint64('filesystem::free'));
            } catch {
                // A volume may have been unmounted or the menu closed.
            }
            if (!cancellable.is_cancelled())
                update(usage);
        });
}
