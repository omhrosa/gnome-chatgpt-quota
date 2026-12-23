# Weather Effects — v11

![GNOME desktop with ChatGPT Quota Monitor and Weather Effects](../screenshots/gnome-desktop.png)

*Both projects running on GNOME 51.2 — ChatGPT Quota Monitor and Weather Effects v11, featuring dynamic snowfall, snow accumulation, a snowman and Santa's sleigh dropping gifts.*


A small, independently installable GNOME Shell extension that brings animated snow and rain to the desktop throughout the year.

## What it does

- Snow and Rain modes with independently saved custom settings.
- Adjustable particle size or raindrop length, density, falling speed and wind.
- Translucent blue-gray rain with wind-dependent tilt and water accumulation up to 5 px.
- Natural off-white snow and grayish accumulation.
- Festive effects automatically disabled in Rain mode, with snow preferences retained.
- Light, Natural and Heavy presets, plus custom settings.
- Gradual snow accumulation and melting, with gentle smoothing of peaks and valleys.
- A native Quick Settings snowflake or rain button, following the GNOME accent color.
- Multi-monitor support, with density scaled according to display area.
- Automatically pauses on fullscreen content, in the GNOME overview and when a recognized game has focus.
- Non-interactive overlay that does not intercept clicks. No network access or background daemon. The animation loop stops when weather effects are off.

- Optional snowman on the primary display, appearing above 10 px of local accumulation and disappearing below 7 px, at a random position between 5% and 15% of display width.
- Optional Santa sleigh with falling gifts, random flight direction and curved trajectory, every 5–10 minutes, with a randomized base flight height of 70–90% measured from the bottom.

## Requirements

GNOME Shell 51 (Wayland), with the standard GNOME Extensions tools and GTK4/libadwaita preferences support. Visually tested on Manjaro with GNOME 51.2. Other GNOME versions and X11 are not tested or declared compatible.

## Installation

Download [weather-effects-v11-polished.zip](./weather-effects-v11-polished.zip) from GitHub using the raw-download button. Open a terminal in the download folder:

```bash
gnome-extensions install weather-effects-v11-polished.zip
```

Log out and back in to GNOME, then run:

```bash
gnome-extensions enable december-snow@local
gnome-extensions prefs december-snow@local
```

Alternatively enable it in the GNOME Extensions app. No root privileges are needed.

For an upgrade from an earlier version of this same extension, disable it first, install with `--force`, and log out and back in before enabling it. An existing installation uses the same UUID and settings; do not overwrite an unrelated extension with the same UUID.

```bash
gnome-extensions disable december-snow@local
gnome-extensions install --force weather-effects-v11-polished.zip
```

## Settings

| Preset | Size (logical px) | Flakes per 1080p | Fall speed (px/s) | Max wind (px/s) |
| --- | ---: | ---: | ---: | ---: |
| Light Snow | 2–4 | 45–100 | 15–45 | 20 |
| Natural Snow (default) | 2–6 | 80–180 | 20–65 | 38 |
| Heavy Snow | 3–8 | 150–300 | 30–90 | 65 |

Rain presets (length, density, speed, maximum wind):

| Preset | Length (px) | Drops per 1080p | Speed (px/s) | Max wind (px/s) |
| --- | ---: | ---: | ---: | ---: |
| Light Rain | 5–10 | 45–100 | 180–350 | 40 |
| Natural Rain | 7–14 | 80–180 | 250–450 | 80 |
| Heavy Rain | 10–18 | 150–300 | 350–600 | 120 |

Select Snow or Rain in preferences. Both modes use the same animation engine. Switching modes clears previous accumulation.

Open the GNOME Extensions preferences to adjust the values. Reversed minimum and maximum values are corrected automatically. Changes apply live.

Click the Quick Settings button to cycle through Off → Light → Natural → Heavy → Custom → Off. Custom settings are saved independently and restored when selected. Switching between active presets preserves existing snow accumulation; Off clears it. The on/off state persists and there is no calendar restriction.

Wind and density independently change at random 5–20 second intervals with smooth transitions. The default update rate is 20 FPS. The extension supports an adjustable 15–30 FPS ceiling and snow accumulation up to 25 logical pixels via GSettings.

## Advanced settings

```bash
SD="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/december-snow@local/schemas"
SC=org.gnome.shell.extensions.december-snow

gsettings --schemadir "$SD" list-recursively "$SC"
gsettings --schemadir "$SD" set "$SC" fps 20
gsettings --schemadir "$SD" set "$SC" snow-height 15
```

A snow height of zero disables accumulation. Steam app IDs and gamescope are included in the default game detection list. Windowed games that are not recognized can be added via app ID or WM_CLASS substring (case-insensitive). For example, preserving the default entries:

```bash
gsettings --schemadir "$SD" set "$SC" blocked-apps "['steam_app_', 'steam_appid_', 'gamescope', 'my-game']"
```

Use GNOME Looking Glass (Alt+F2, then `lg`, Windows tab) to identify an app ID or WM_CLASS. Fullscreen windows do not require individual entries. Performance depends on your hardware, settings and number of screens.

## Building from source

The ready-to-install ZIP is provided for convenience. To rebuild from this folder, install the `glib-compile-schemas` and `zip` utilities, then run:

```bash
glib-compile-schemas --strict schemas
zip -9 weather-effects-v11-polished.zip metadata.json extension.js config.js model.js prefs.js festive.js \
  stylesheet.css snowflake-symbolic.svg rain-symbolic.svg schemas/*.xml schemas/gschemas.compiled \
  README.md LICENSE NOTICE art/*.svg
```

The license and notice are available in this source directory.

## Troubleshooting and removal

```bash
gnome-extensions info december-snow@local
journalctl --user -b -o cat | grep -iE 'december.snow|december-snow'
```

If weather effects do not start, check whether you have a fullscreen window, are in the overview, or the Quick Settings control is Off. Log out and back in after installing or upgrading.

To remove:

```bash
gnome-extensions disable december-snow@local
gnome-extensions uninstall december-snow@local
```

## Version notes

- v4: smaller preset snowflakes, 20 FPS default and one-time preset migration.
- v5: smoother accumulation and melting.
- v7: native Quick Settings Enabled/Disabled subtitle and transparent symbolic snowflake icon. The v6 snowfall engine is unchanged.

- v8: persistent Custom preset, optional snowman, Santa and gifts.
- v9: randomized snowman position.
- v10: randomized Santa flight height.
- v11: renamed Weather Effects; added Rain mode, independent custom presets, 5 px water accumulation, updated snow colors and symbolic rain icon.

## Authors and license

Omiros Ampatzis and ChatGPT (collaborative development).

Apache License 2.0 — see [LICENSE](./LICENSE).

Merry Christmas!
