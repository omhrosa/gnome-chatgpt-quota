import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';
import {CONFIG_KEYS, CUSTOM_KEYS, FESTIVE_KEYS, CUSTOM_INDEX, RANGE_GROUPS, WIND_KEY,
    WIND_LIMIT, PRESETS, readSnowConfig, activePresetIndex, editRange, initializeCustom,
    migrateV4, applyPreset, rememberEditedConfig} from './config.js';

function spinButton(min, max, step = 1) {
    const spin = Gtk.SpinButton.new_with_range(min, max, step);
    spin.set_numeric(true);
    spin.set_valign(Gtk.Align.CENTER);
    return spin;
}

function suffixBox() {
    return new Gtk.Box({
        orientation: Gtk.Orientation.HORIZONTAL,
        spacing: 6,
        valign: Gtk.Align.CENTER,
    });
}

function labelFor(text, widget) {
    const label = new Gtk.Label({label: text, valign: Gtk.Align.CENTER});
    label.set_mnemonic_widget(widget);
    return label;
}

export default class DecemberSnowPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        // Preferences run separately from the compositor; no GTK activity
        // or UI objects exist while the preferences window is closed.
        const settings = this.getSettings();
        window._settings = settings;
        migrateV4(settings);
        initializeCustom(settings);
        settings.delay();
        window.set_default_size(730, 620);

        const page = new Adw.PreferencesPage({
            title: 'Snowfall',
            icon_name: 'weather-snow-symbolic',
        });
        window.add(page);

        const snowfall = new Adw.PreferencesGroup({title: 'Snowfall'});
        page.add(snowfall);

        const preset = new Adw.ComboRow({
            title: 'Preset',
            model: Gtk.StringList.new([...PRESETS.map(p => p.name), 'Custom Snow']),
        });
        snowfall.add(preset);

        const rangeControls = [];
        for (const group of RANGE_GROUPS) {
            const row = new Adw.ActionRow({
                title: group.title,
                subtitle: group.subtitle,
            });
            const min = spinButton(group.lower, group.upper, group.step);
            const max = spinButton(group.lower, group.upper, group.step);
            const box = suffixBox();
            box.append(labelFor('Min', min));
            box.append(min);
            box.append(labelFor('Max', max));
            box.append(max);
            row.add_suffix(box);
            snowfall.add(row);
            rangeControls.push({group, min, max});
        }

        const wind = spinButton(0, WIND_LIMIT, 1);
        const windRow = new Adw.ActionRow({
            title: 'Wind strength',
            subtitle: 'Maximum speed (px/s); direction varies naturally. 0 = calm',
        });
        windRow.add_suffix(wind);
        windRow.activatable_widget = wind;
        snowfall.add(windRow);

        const resetRow = new Adw.ActionRow({
            title: 'Restore defaults',
            subtitle: 'Natural Snow',
        });
        const reset = new Gtk.Button({
            label: 'Reset',
            valign: Gtk.Align.CENTER,
        });
        resetRow.add_suffix(reset);
        resetRow.activatable_widget = reset;
        snowfall.add(resetRow);

        const festive = new Adw.PreferencesGroup({title: 'Festive effects'});
        page.add(festive);
        const snowman = new Adw.SwitchRow({
            title: 'Snowman',
            subtitle: 'Appears when the snow is more than 10 px deep',
        });
        const santa = new Adw.SwitchRow({
            title: 'Santa and Gifts',
            subtitle: 'Occasional sleigh flights every 5–10 minutes',
        });
        festive.add(snowman);
        festive.add(santa);

        let refreshing = false;
        let settingsSignal = 0;
        function refresh() {
            if (refreshing)
                return;
            refreshing = true;
            try {
                const config = readSnowConfig(settings);
                preset.set_selected(activePresetIndex(settings, config));
                for (const {group, min, max} of rangeControls) {
                    min.set_value(config[group.minKey]);
                    max.set_value(config[group.maxKey]);
                }
                wind.set_value(config[WIND_KEY]);
                snowman.set_active(settings.get_boolean('show-snowman'));
                santa.set_active(settings.get_boolean('show-santa'));
            } finally {
                refreshing = false;
            }
        }

        // Updating a preset or a range pair is a single GSettings transaction.
        function commit(write) {
            if (refreshing)
                return;
            refreshing = true;
            try {
                write();
                settings.apply();
            } catch (error) {
                settings.revert();
                throw error;
            } finally {
                refreshing = false;
                refresh();
            }
        }

        function setConfig(values) {
            for (const [key, value] of Object.entries(values)) {
                if (!settings.set_int(key, value))
                    throw new Error('Cannot write ' + key);
            }
            rememberEditedConfig(settings);
        }

        preset.connect('notify::selected', () => {
            const index = preset.get_selected();
            if (index >= 0 && index <= CUSTOM_INDEX)
                commit(() => applyPreset(settings, index));
        });

        for (const {group, min, max} of rangeControls) {
            min.connect('value-changed', () => commit(() =>
                setConfig(editRange(readSnowConfig(settings), group, group.minKey, min.get_value_as_int()))));
            max.connect('value-changed', () => commit(() =>
                setConfig(editRange(readSnowConfig(settings), group, group.maxKey, max.get_value_as_int()))));
        }
        wind.connect('value-changed', () => commit(() => setConfig({[WIND_KEY]: wind.get_value_as_int()})));
        snowman.connect('notify::active', () => commit(() =>
            settings.set_boolean('show-snowman', snowman.get_active())));
        santa.connect('notify::active', () => commit(() =>
            settings.set_boolean('show-santa', santa.get_active())));

        reset.connect('clicked', () => commit(() => {
            applyPreset(settings, 1);
        }));

        settingsSignal = settings.connect('changed', (_settings, key) => {
            if ([...CONFIG_KEYS, ...CUSTOM_KEYS, ...FESTIVE_KEYS].includes(key))
                refresh();
        });
        window.connect('close-request', () => {
            if (settingsSignal) {
                settings.disconnect(settingsSignal);
                settingsSignal = 0;
            }
            return false;
        });
        refresh();
    }
}
