#!/bin/sh
set -eu
cd "$(dirname "$0")"
uuid=lifesavers@rameshkrishnan-s.github.io
dest=${XDG_DATA_HOME:-"$HOME/.local/share"}/gnome-shell/extensions/$uuid
case "$(gnome-shell --version)" in
    "GNOME Shell 50"*) ;;
    *) echo 'This release supports GNOME Shell 50.' >&2; exit 1 ;;
esac
glib-compile-schemas --strict --dry-run extension/schemas
install -d "$dest/schemas"
install -m 644 extension/schemas/*.gschema.xml "$dest/schemas/"
glib-compile-schemas --strict "$dest/schemas"
install -m 644 extension/*.js extension/metadata.json extension/stylesheet.css "$dest/"
# Retire only the two app-ranking helpers shipped with previous releases.
rm -f -- "$dest/apps.js" "$dest/close.py"
echo "Installed $dest"

# Shell only discovers new local extensions at startup. Preserve the rest
# of the user's enabled and disabled lists while registering this UUID.
gjs -c '
    const {Gio} = imports.gi;
    const settings = new Gio.Settings({schema_id: "org.gnome.shell"});
    const uuid = ARGV[0];
    const enabled = settings.get_strv("enabled-extensions");
    const disabled = settings.get_strv("disabled-extensions");
    if (disabled.includes(uuid))
        settings.set_strv("disabled-extensions", disabled.filter(id => id !== uuid));
    if (!enabled.includes(uuid))
        settings.set_strv("enabled-extensions", [...enabled, uuid]);
    Gio.Settings.sync();
    if (!settings.get_strv("enabled-extensions").includes(uuid) ||
        settings.get_strv("disabled-extensions").includes(uuid))
        throw new Error("Could not register extension");
' "$uuid"

if gnome-extensions list --active | grep -Fxq "$uuid"; then
    echo 'Extension active. Sign out and back in to load any code updates.'
elif gnome-extensions list --active | grep -Fxq 'ubuntu-appindicators@ubuntu.com' &&
     gjs -c 'imports.gi.versions.Gtk = "3.0"; void imports.gi.AyatanaAppIndicator3;' 2>/dev/null &&
     command -v systemd-run >/dev/null; then
    unit=ubuntu-lifesavers-session.service
    if systemctl --user is-active --quiet "$unit"; then
        systemctl --user restart "$unit"
    else
        systemd-run --user --collect --unit="$unit" --property=PartOf=graphical-session.target \
            --description="Ubuntu Lifesavers until logout" /usr/bin/gjs -m "$dest/session.js"
    fi
    echo 'Running a temporary panel indicator. The native extension loads at next login.'
else
    echo 'Sign out and back in to load the extension.'
fi
