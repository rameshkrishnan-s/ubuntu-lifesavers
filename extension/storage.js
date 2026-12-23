import Gio from 'gi://Gio';
import GioUnix from 'gi://GioUnix';

export const cleanup = new Map([
    ['remove-old-trash-files', 'Auto-delete old Trash'],
    ['remove-old-temp-files', 'Auto-delete temporary files'],
]);

export function retention(settings) {
    const days = settings.get_uint('old-files-age');
    if (!days)
        return 'Cleanup applies immediately';
    return 'Delete files older than ' + days + (days === 1 ? ' day' : ' days');
}

export function actions() {
    const items = new Map();
    const monitor = GioUnix.DesktopAppInfo.new('net.nokyan.Resources.desktop') ??
        GioUnix.DesktopAppInfo.new('gnome-system-monitor.desktop') ??
        GioUnix.DesktopAppInfo.new('org.gnome.SystemMonitor.desktop');
    if (monitor)
        items.set('Open ' + monitor.get_name(), () => monitor.launch([], null));
    const analyzer = GioUnix.DesktopAppInfo.new('org.gnome.baobab.desktop');
    if (analyzer)
        items.set('Analyze disk usage', () => analyzer.launch([], null));
    items.set('Review Trash', () => Gio.AppInfo.launch_default_for_uri('trash:///', null));
    return items;
}
