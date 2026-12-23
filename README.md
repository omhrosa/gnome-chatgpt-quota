# GNOME ChatGPT Quota

![GNOME desktop with ChatGPT Quota Monitor and Weather Effects](screenshots/gnome-desktop.png)

*Both projects running on GNOME 51.2 — ChatGPT Quota Monitor and Weather Effects v11, featuring dynamic snowfall, snow accumulation, a snowman and Santa's sleigh dropping gifts.*


A small, read-only Argos plugin that displays the remaining ChatGPT / Codex shared usage allowance directly on the right side of the GNOME top panel in the latest local version.

The project was created after the December 2026 introduction of shared usage limits, to make the available capacity visible without repeatedly opening the ChatGPT settings. It is an independent community tool, not an official OpenAI product.

## What it does

- Displays remaining capacity for the 5-hour and weekly windows, as percentages, alongside compact reset countdowns in hours and days (one decimal place).
- Updates every five minutes and supports manual refresh.
- Shows time remaining until each reset, available free resets (when reported), and the last successful update in the dropdown.
- Uses the icon color to indicate the more depleted of the two windows.
- Uses the installed Codex CLI's documented read-only account interface; no model prompt is submitted.

Example (illustrative values, not live data):

```text
2.3h 80  3.2d 75
────────────────────────────
5-hour reset: 2h 15m
Weekly reset: 3d 4h 20m
Free resets available: 1
Last update: 19:25
────────────────────────────
Refresh
```

These numbers are **remaining** percentages, not percentages consumed. The panel omits percent signs to save space.

| Icon color | Remaining allowance |
| --- | ---: |
| White | 50–100% |
| Yellow | 25–49% |
| Orange | 10–24% |
| Red | 0–9% |
| Gray | Data unavailable |

## Requirements

- Linux with GNOME Shell and a compatible version of [Argos](https://github.com/p-e-w/argos) (see the [GNOME Extensions listing](https://extensions.gnome.org/extension/1176/argos/)).
- Python 3 (standard library only).
- Current [Codex CLI](https://github.com/openai/codex), signed into the ChatGPT account whose quota you want to monitor.
- A ChatGPT plan exposing the relevant shared usage windows.

Tested on Manjaro Linux with GNOME 51.2 / Wayland and ChatGPT Plus. Other Shell versions, distributions, and account plans have not been independently tested. If a required usage window is missing, the plugin shows an unavailable state.

## Installation

1. Install and enable Argos using its instructions or your distribution's package manager. Confirm that your installed Argos release supports your GNOME Shell version.
2. Install Codex CLI following [its official instructions](https://github.com/openai/codex#installation). For example, on a system with Node.js and npm:

   ```bash
   npm install -g @openai/codex
   codex login
   ```

   Use **Sign in with ChatGPT**, not API-key-only authentication. Log into the same account/workspace you use in ChatGPT. If already installed and signed in, skip this step.

3. Clone this repository and install the executable plugin:

   ```bash
   git clone https://github.com/omhrosa/gnome-chatgpt-quota.git
   cd gnome-chatgpt-quota
   mkdir -p ~/.config/argos
   install -m 755 chatgpt.l.5m.py ~/.config/argos/
   ```

   Review the source before installation. No root privileges are needed for the plugin. Argos detects executable files in this directory automatically.

Alternatively, download [chatgpt.l.5m.py](./chatgpt.l.5m.py) via GitHub's raw-download button and run the last two commands from the download directory.

The latest local version is named `chatgpt.r.5m.py`; `r` selects the right panel area. The currently published script retains the older filename and does not yet include the new panel countdown display. The filename is meaningful: `l` selects the left panel area and `5m` selects five-minute refreshes. To use a longer interval, rename the installed file (do not leave two active copies):

```bash
mv ~/.config/argos/chatgpt.l.5m.py ~/.config/argos/chatgpt.l.15m.py
```

## How it works

The plugin starts `codex app-server`, initializes its JSON-RPC connection, calls `account/rateLimits/read`, and shuts the process down. It reads the 300- and 10,080-minute usage windows and converts `usedPercent` into remaining capacity. Reset countdowns are calculated locally from the server timestamps.

The script has a 15-second response deadline and cleans up the child process on exit. An unsuccessful refresh shows an unavailable state rather than a misleading 100%.

- [Codex App Server protocol](https://developers.openai.com/codex/app-server/)
- [OpenAI's shared usage limits explanation](https://help.openai.com/en/articles/20001625-understanding-chatgpt-and-codex-shared-usage-limits)

## Privacy and usage

The plugin does not read or export your authentication files, ask you to paste cookies or access tokens, send model prompts, redeem reset credits, buy credits, or log usage history. Codex handles authentication and communicates with OpenAI using its existing session. There is no separate backend, analytics service, or Python package dependency.

The request is a usage-status lookup, not an inference request. It is expected not to consume model allowance; OpenAI does not publish an explicit billing guarantee for polling this endpoint. The script cannot change your limits, predict the cost of a task, or prevent quota consumption.

This is not a workaround for usage limits. The values come from the server and may change or lag as OpenAI updates its product.

## Troubleshooting

If the panel does not appear, make sure Argos is enabled and the file is executable. Run:

```bash
command -v codex
codex --version
codex login status
python3 ~/.config/argos/chatgpt.l.5m.py
```

The last command prints the Argos output (including base64 icon data); this is normal. If installed under a different filename, use that filename. If the CLI is not found in the desktop session, install it in a standard location or make its directory available in the GNOME session's PATH.

If the data is unavailable, check your account, network connection and Codex version. Click Refresh, or compare the returned figures with [ChatGPT usage settings](https://chatgpt.com/settings/usage). The API and available usage windows may change. Do not share full account-response payloads or authentication files in bug reports.

## Uninstallation

```bash
rm ~/.config/argos/chatgpt.l.5m.py
```

Use the actual filename if you changed the refresh interval. This removes only the plugin, leaving Argos and Codex installed.

## Weather Effects v11

An independent GNOME Shell extension with Snow and Rain modes, dynamic wind and intensity, snow accumulation and melting, rainwater accumulation up to 5 px, optional festive snow effects, and native Quick Settings controls. Both modes share a lightweight animation engine.

[Installation and settings](./december-snow/README.md) · [Download Weather Effects v11 ZIP](./december-snow/weather-effects-v11-polished.zip)

The weather effects work locally without network requests or any ChatGPT account. It is not required for the quota monitor.

## Development

Run the offline regression tests with `python3 -m unittest discover -s tests -v`.
The tests use synthetic usage data and a mock Codex app server; no real account or network is required.

## Authors and license

Omiros Ampatzis and ChatGPT (collaborative development).

Apache License 2.0 — see [LICENSE](./LICENSE) and [NOTICE](./NOTICE) for third-party icon attribution and trademark information.

Merry Christmas!
