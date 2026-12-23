# Ubuntu Lifesavers

A GNOME Shell 50 extension for Ubuntu. The taskbar shows RAM, CPU and swap percentages alongside download (↓) and upload (↑) speeds. By default, readings refresh every two seconds, even when the menu is closed. Click the indicator to see detailed readings and Storage Sense.

## Customize the taskbar

Open **Show on taskbar** to switch RAM, CPU, swap, download and upload on or off. For size and refresh controls, click **Taskbar Settings…** in the menu or open **Extension Manager → Installed → Ubuntu Lifesavers → ⚙**. Changes save automatically. The preview uses example readings.

- Adjust the text from 65% to 130% of the panel font. The default is 80% with compact spacing.
- Show or hide each reading independently. Turn them all off for an icon-only button. The full menu stays available.
- Choose a refresh interval from 1 to 10 seconds for resource readings.
- **Reset** restores the extension defaults and leaves Storage Sense choices alone.

Compact spacing shortens network rates. For example, **↓11K/s** means 11 KiB/s downloaded. Open the menu for full units. During the first session the temporary indicator renders the readings at the selected size using two rotating images in the user runtime directory. The native extension uses panel text after the next sign-in.

![Ubuntu Lifesavers taskbar preferences](docs/preferences.png)

## What the menu shows

- RAM and swap usage in GiB, CPU load and average clock speed when available, and download and upload speeds.
- Free space and percentage used for System and any separately mounted Home or Data drives. Usage bars turn amber at 90%.
- Shortcuts to Resources or System Monitor, Disk Usage Analyzer when installed, and Trash.

RAM usage is total memory minus Linux's estimate of available memory. CPU load uses changes between samples. Network speeds sum non-loopback interfaces, so VPNs and virtual interfaces can count traffic twice. Disk percentages exclude reserved space and round to the nearest whole percent.

## Storage Sense

The two switches control GNOME's automatic removal of old Trash contents and temporary files. The menu shows GNOME's current retention period. Change the period in **Settings → Privacy & Security → File History & Trash**.

Installation preserves your current cleanup settings. Enabling a switch allows GNOME to permanently delete eligible files, including ones already older than the selected age. The settings stay in effect if you remove the extension. Turn them off first if you want automatic cleanup to stop. **Review Trash** opens the folder for inspection.

## Install

Run as your desktop user on GNOME Shell 50 with GJS, GioUnix and glib-compile-schemas available.

```sh
git clone https://github.com/rameshkrishnan-s/ubuntu-lifesavers.git
cd ubuntu-lifesavers
./install.sh
```

The installer copies the extension into your user profile and enables it for the next sign-in. On Ubuntu with AppIndicators active, GTK 3, AyatanaAppIndicator3 and systemd available, a temporary indicator provides the menu immediately. It stops at logout. The native extension takes over at the next sign-in and adds usage bars. No background service is installed permanently.

Run `./install.sh` again after updating the checkout and sign out and back in to load new code.

## Check or remove

Run the tests from the checkout on Linux. The settings test uses in-memory preferences.

```sh
glib-compile-schemas --strict extension/schemas
gjs -m tests/metrics.js
gjs -m tests/settings.js
```

After signing in again, check the extension with `gnome-extensions info lifesavers@rameshkrishnan-s.github.io`.

To remove the extension after it has loaded, run

```sh
gnome-extensions uninstall lifesavers@rameshkrishnan-s.github.io
```

To stop just the temporary indicator before the first logout, run `systemctl --user stop ubuntu-lifesavers-session.service`.
