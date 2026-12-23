# Ubuntu Lifesavers

A GNOME Shell 50 extension for Ubuntu. Click the **RAM %** indicator on the right of the panel to see system resources and manage Storage Sense. With Dash to Panel, it follows the panel to the taskbar.

## What the menu shows

- RAM and swap usage in GiB, CPU load, and download and upload speeds. Readings refresh every two seconds.
- Space available and percentage used on the root filesystem and any separate `/home` and `/data` mounts present when the extension starts. Usage bars turn amber at 90%.
- Shortcuts to Resources or System Monitor, Disk Usage Analyzer when installed, and Trash.

RAM usage is total memory minus Linux's estimate of available memory. CPU load uses changes between samples. Network speeds sum non-loopback interfaces, so VPNs and virtual interfaces can count traffic twice. Disk percentages exclude reserved space and round to the nearest whole percent.

## Storage Sense

The two switches control GNOME's automatic removal of old Trash contents and temporary files. The menu shows GNOME's current retention period. Change the period in **Settings → Privacy & Security → File History & Trash**.

Installation preserves your current cleanup settings. Enabling a switch allows GNOME to permanently delete eligible files, including ones already older than the selected age. The settings stay in effect if you remove the extension. Turn them off first if you want automatic cleanup to stop. **Review Trash** opens the folder for inspection.

## Install

Run as your desktop user on GNOME Shell 50 with GJS and GioUnix available.

```sh
git clone https://github.com/rameshkrishnan-s/ubuntu-lifesavers.git
cd ubuntu-lifesavers
./install.sh
```

The installer copies the extension into your user profile and enables it for the next sign-in. On Ubuntu with AppIndicators active, GTK 3, AyatanaAppIndicator3 and systemd available, a temporary indicator provides the menu immediately. It stops at logout. The native extension takes over at the next sign-in and adds usage bars. No background service is installed permanently.

Run `./install.sh` again after updating the checkout and sign out and back in to load new code.

## Check or remove

Run the measurement tests on Linux with `gjs -m tests/metrics.js`. After signing in again, check the extension with `gnome-extensions info lifesavers@rameshkrishnan-s.github.io`.

To remove the extension after it has loaded, run

```sh
gnome-extensions uninstall lifesavers@rameshkrishnan-s.github.io
```

To stop just the temporary indicator before the first logout, run `systemctl --user stop ubuntu-lifesavers-session.service`.
