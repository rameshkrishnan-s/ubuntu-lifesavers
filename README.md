# Ubuntu Lifesavers

A GNOME Shell 50 extension for Ubuntu. The taskbar shows RAM, CPU and swap percentages alongside download (↓) and upload (↑) speeds. By default, readings refresh every two seconds, even when the menu is closed. Click the indicator to see detailed readings, app rankings and Storage Sense.

## Customize the taskbar

Click **Taskbar Settings…** in the menu or open **Extension Manager → Installed → Ubuntu Lifesavers → ⚙**. Changes save automatically. The preview uses example readings.

- Adjust the text from 75% to 130% of the panel font. The default is 90% with compact spacing.
- Show or hide each reading independently. Turn them all off for an icon-only button. The full menu stays available.
- Choose a refresh interval from 1 to 10 seconds for resource readings and app rankings.
- **Reset** restores the extension defaults and leaves Storage Sense choices alone.

On first install the temporary indicator uses Ubuntu’s standard font. Its spacing, visible readings and refresh interval change immediately. Your selected font size and the Extension Manager gear become available when GNOME loads the extension at the next sign-in.

![Ubuntu Lifesavers taskbar preferences](docs/preferences.png)

## What the menu shows

- RAM and swap usage in GiB, CPU load and average clock speed when available, and download and upload speeds.
- **Top 5 by RAM** and **Top 5 by CPU** with a **Close…** action on each row.
- Space available and percentage used on the root filesystem and any separate `/home` and `/data` mounts present when the extension starts. Usage bars turn amber at 90%.
- Shortcuts to Resources or System Monitor, Disk Usage Analyzer when installed, and Trash.

RAM usage is total memory minus Linux's estimate of available memory. CPU load uses changes between samples. Network speeds sum non-loopback interfaces, so VPNs and virtual interfaces can count traffic twice. Disk percentages exclude reserved space and round to the nearest whole percent.

## App rankings and closing apps

Expand either ranking and select an app to see a confirmation with its name. **Cancel** is the default. Save changes before choosing **Close app**. This can close multiple windows or interrupt work running in the background.

The native extension asks GNOME to quit an app with matching windows. For background apps and the temporary indicator, a Python 3 helper checks the user, process start time and application group, then sends SIGTERM through a Linux process descriptor. Apps can ignore the request. There is no automatic force quit.

Rankings use the current user's systemd application groups under `app.slice` on cgroup v2. Helpers in the same group count toward the app. Apps without an identifiable main process or a supported group may be absent. Per-app RAM includes anonymous memory and shared memory charged to the group. CPU percentages measure each group's share of total CPU capacity across all logical processors. System totals include other processes and can differ from the sum of the five entries.

## Storage Sense

The two switches control GNOME's automatic removal of old Trash contents and temporary files. The menu shows GNOME's current retention period. Change the period in **Settings → Privacy & Security → File History & Trash**.

Installation preserves your current cleanup settings. Enabling a switch allows GNOME to permanently delete eligible files, including ones already older than the selected age. The settings stay in effect if you remove the extension. Turn them off first if you want automatic cleanup to stop. **Review Trash** opens the folder for inspection.

## Install

Run as your desktop user on GNOME Shell 50 with GJS, GioUnix and Ubuntu's system Python 3 available.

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
gjs -m tests/apps.js
gjs -m tests/settings.js
```

After signing in again, check the extension with `gnome-extensions info lifesavers@rameshkrishnan-s.github.io`.

To remove the extension after it has loaded, run

```sh
gnome-extensions uninstall lifesavers@rameshkrishnan-s.github.io
```

To stop just the temporary indicator before the first logout, run `systemctl --user stop ubuntu-lifesavers-session.service`.
