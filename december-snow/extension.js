import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Shell from 'gi://Shell';
import St from 'gi://St';
import Cairo from 'cairo';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as QuickSettings from 'resource:///org/gnome/shell/ui/quickSettings.js';
import {Weather, SnowField, matchesBlockedApp} from './model.js';
import {CONFIG_KEYS, CUSTOM_INDEX, CUSTOM_KEYS, FESTIVE_KEYS, presetIndex,
    activePresetIndex, initializeCustom, readCustomConfig, saveCustomConfig, applyPreset,
    readWeatherConfig, sameConfig, migrateV4, MODE_KEY, MODES, readMode,
    presetsFor, modeName, storageKey, RAIN_MAX_HEIGHT} from './config.js';
import {FestiveScene} from './festive.js';

// Sprites are normal non-reactive Shell actors with cached CSS images.
class FestiveOverlay {
    constructor(root, field, options) {
        this.root = root;
        this.field = field;
        this.scene = new FestiveScene(field.width, field.height);
        this.heightAt = x => field.heightAt(x);
        this.snowman = null;
        this.sleigh = null;
        this.gifts = new Map();
        this.configure(options);
    }

    _sprite(style, width, height) {
        const actor = new St.Widget({
            style_class: 'december-snow-' + style,
            reactive: false,
        });
        actor.set_size(width, height);
        this.root.add_child(actor);
        return actor;
    }

    configure(options) {
        this.scene.configure(options.snowman, options.santa);
        this.updateGround();
        this._renderFlight();
    }

    updateGround() {
        this.scene.updateGround(this.heightAt);
        const state = this.scene.snowman;
        if (!state) {
            this.snowman?.destroy();
            this.snowman = null;
            return;
        }
        this.snowman ??= this._sprite('snowman', this.scene.snowmanWidth, this.scene.snowmanHeight);
        this.snowman.set_translation(state.x, state.y, 0);
    }

    _renderFlight() {
        const f = this.scene.flight;
        if (f) {
            this.sleigh ??= this._sprite(f.direction > 0 ? 'sleigh-right' : 'sleigh-left',
                this.scene.sleighWidth, this.scene.sleighHeight);
            this.sleigh.set_translation(f.x, f.y, 0);
        } else if (this.sleigh) {
            this.sleigh.destroy();
            this.sleigh = null;
        }
        for (const [gift, actor] of this.gifts) {
            if (!this.scene.gifts.includes(gift)) {
                actor.destroy();
                this.gifts.delete(gift);
            }
        }
        for (const gift of this.scene.gifts) {
            let actor = this.gifts.get(gift);
            if (!actor) {
                actor = this._sprite('gift-' + gift.color, gift.size, gift.size);
                this.gifts.set(gift, actor);
            }
            actor.set_translation(gift.x, gift.y, 0);
            if (actor.opacity !== gift.opacity)
                actor.opacity = gift.opacity;
        }
    }

    advance(dt, wind, groundChanged) {
        if (groundChanged && this.scene.snowmanEnabled)
            this.updateGround();
        if (!this.scene.santaEnabled)
            return;
        this.scene.advance(dt, this.heightAt, wind);
        // No actor updates during the idle 5–10 minute waiting period.
        if (this.scene.flight || this.sleigh || this.scene.gifts.length || this.gifts.size)
            this._renderFlight();
    }

    pause() {
        this.scene.pause();
        this._renderFlight();
    }

    destroy() {
        // The parent root owns all sprite actors and destroys them in one go.
        this.gifts.clear();
        this.snowman = this.sleigh = null;
        this.scene = this.field = this.root = this.heightAt = null;
    }
}

class SnowLayer {
    constructor(monitor, maxHeight, config, festiveOptions = null, mode = 'snow') {
        const {x, y, width, height} = monitor;
        this.model = new SnowField(width, height, maxHeight, config, Math.random, mode);
        this.rain = mode === 'rain';
        this.root = new Clutter.Actor({
            reactive: false,
            clip_to_allocation: true,
            layout_manager: new Clutter.FixedLayout(),
            visible: false,
        });
        this.root.set_position(x, y);
        this.root.set_size(width, height);
        this.actors = [];
        this.ground = null;
        this.festive = null;

        try {
            this._syncFlakeActors();

            if (maxHeight > 0) {
                const stripHeight = maxHeight + 2;
                this.ground = new St.DrawingArea({reactive: false});
                this.ground.set_position(0, height - stripHeight);
                this.ground.set_size(width, stripHeight);
                this.ground.connect('repaint', area => this._drawGround(area));
                this.root.add_child(this.ground);
            }
            if (!this.rain && festiveOptions)
                this.festive = new FestiveOverlay(this.root, this.model, festiveOptions);
            // No struts or pointer interception (non-reactive actors).
            Main.layoutManager.addChrome(this.root, {
                affectsStruts: false,
                trackFullscreen: false,
            });
        } catch (error) {
            this.destroy();
            throw error;
        }
    }

    _syncFlakeActors() {
        const flakes = this.model.flakes;
        while (this.actors.length > flakes.length)
            this.actors.pop().destroy();
        for (let i = 0; i < flakes.length; i++) {
            let actor = this.actors[i];
            if (!actor) {
                actor = new St.Widget({
                    style_class: this.rain ? 'december-snow-rain' : 'december-snow-flake',
                    reactive: false,
                    visible: false,
                    opacity: 0,
                });
                if (this.rain) {
                    actor.set_pivot_point(0.5, 0.5);
                    actor._rainAngle = 0;
                }
                this.root.add_child(actor);
                this.actors.push(actor);
            }
            const size = flakes[i].size;
            actor.set_size(this.rain ? (size >= 12 ? 2 : 1) : size, size);
        }
    }

    configure(config) {
        this.model.configure(config);
        this._syncFlakeActors();
    }

    _drawGround(area) {
        const cr = area.get_context();
        try {
            const [width, height] = area.get_surface_size();
            cr.setOperator(Cairo.Operator.CLEAR);
            cr.paint();
            cr.setOperator(Cairo.Operator.OVER);
            const profile = this.model.profile;
            const step = width / (profile.length - 1);
            const scale = height / (this.model.maxHeight + 2);

            cr.moveTo(0, height);
            cr.lineTo(0, height - profile[0] * scale);
            let total = profile[0];
            for (let i = 1; i < profile.length; i++) {
                total += profile[i];
                const x = i * step;
                const prevY = height - profile[i - 1] * scale;
                const y = height - profile[i] * scale;
                cr.curveTo(x - step * 0.67, prevY, x - step * 0.33, y, x, y);
            }
            cr.lineTo(width, height);
            cr.closePath();
            if (this.rain) {
                // A shallow, translucent wet edge rather than a snow bank.
                cr.setSourceRGBA(0.52, 0.65, 0.73, 0.56);
            } else {
                // Fresh snow is off-white; deeper accumulation takes a muted,
                // slightly dirty tint. Approximate aging without extra state.
                const t = Math.min(1, total / profile.length / 16);
                cr.setSourceRGBA(0.87 - 0.10 * t, 0.89 - 0.09 * t,
                    0.90 - 0.08 * t, 0.86);
            }
            cr.fill();
        } finally {
            // Required by St.DrawingArea's GJS API to release the context.
            cr.$dispose();
        }
    }

    advance(dt, weather) {
        this.model.advance(dt, weather);
        for (let i = 0; i < this.actors.length; i++) {
            const actor = this.actors[i];
            const flake = this.model.flakes[i];
            const opacity = Math.round(255 * flake.opacity * flake.alpha);
            if (opacity === 0) {
                if (actor.visible)
                    actor.hide();
                continue;
            }
            if (!actor.visible)
                actor.show();
            if (actor.opacity !== opacity)
                actor.opacity = opacity;
            if (this.rain && actor._rainAngle !== flake.angle) {
                actor.rotation_angle_z = flake.angle;
                actor._rainAngle = flake.angle;
            }
            actor.set_translation(flake.x, flake.y, 0);
        }
        this.festive?.advance(dt, weather.wind * this.model.windScale, this.model.groundChanged);
        if (this.ground && this.model.groundChanged) {
            this.model.groundChanged = false;
            this.ground.queue_repaint();
        }
    }

    destroy() {
        if (!this.root)
            return;
        // Destroying the parent destroys all child actors and repaint handlers.
        // LayoutManager also untracks chrome when its actor is destroyed.
        this.festive?.destroy();
        this.festive = null;
        this.root.destroy();
        this.root = null;
        this.ground = null;
        this.actors = [];
        this.model = null;
    }
}

export default class WeatherEffects extends Extension {
    enable() {
        this._signals = [];
        this._layers = [];
        this._timer = 0;
        this._weather = null;
        this._overviewActive = Main.overview.visible;
        this._failed = false;
        this._settings = null;
        this._toggle = null;
        this._indicator = null;

        try {
            this._settings = this.getSettings();
            migrateV4(this._settings);
            for (const mode of MODES)
                initializeCustom(this._settings, mode);
            this._mode = readMode(this._settings);
            this._readSettings();
            this._indicator = new QuickSettings.SystemIndicator();
            // Cache both small symbolic icons; replace only when mode changes.
            this._icons = {
                snow: new Gio.FileIcon({file: this.dir.get_child('snowflake-symbolic.svg')}),
                rain: new Gio.FileIcon({file: this.dir.get_child('rain-symbolic.svg')}),
            };
            this._iconMode = this._mode;
            this._toggle = new QuickSettings.QuickToggle({
                title: 'Weather Off',
                subtitle: 'Disabled',
                gicon: this._icons[this._mode],
                toggleMode: false,
            });
            this._updateToggle();
            this._connect(this._toggle, 'clicked', () => this._cyclePreset());
            this._indicator.quickSettingsItems.push(this._toggle);
            Main.panel.statusArea.quickSettings.addExternalIndicator(this._indicator);

            this._connect(this._settings, 'changed::enabled', () => {
                this._failed = false;
                this._updateToggle();
                this._sync();
            });
            this._connect(this._settings, 'changed::blocked-apps', () => {
                this._readSettings();
                this._sync();
            });
            this._connect(this._settings, 'changed::' + MODE_KEY, () => this._switchWeather());
            // Active preset edits keep the ground; inactive edits only save
            // that mode's custom snapshot and never touch the animation.
            for (const mode of MODES) {
                for (const key of CONFIG_KEYS)
                    this._connect(this._settings, 'changed::' + storageKey(key, mode),
                        () => this._refreshConfig(mode));
                for (const key of CUSTOM_KEYS)
                    this._connect(this._settings, 'changed::' + storageKey(key, mode), () => {
                        if (mode === this._mode)
                            this._updateToggle();
                    });
            }
            for (const key of FESTIVE_KEYS)
                this._connect(this._settings, `changed::${key}`, () => {
                    this._readFestiveSettings();
                    for (const layer of this._layers)
                        layer.festive?.configure(this._festiveOptions);
                });
            this._connect(this._settings, 'changed::fps', () => {
                this._readSettings();
                this._stop(false);
                this._sync();
            });
            this._connect(this._settings, 'changed::snow-height', () => {
                if (this._mode === 'rain')
                    return;
                this._readSettings();
                this._stop(true);
                this._sync();
            });

            this._connect(global.display, 'in-fullscreen-changed', () => this._sync());
            this._connect(global.display, 'notify::focus-window', () => this._sync());
            this._connect(Main.layoutManager, 'monitors-changed', () => {
                this._stop(true);
                this._sync();
            });
            this._connect(Main.sessionMode, 'updated', () => this._sync());
            this._connect(Main.overview, 'showing', () => {
                this._overviewActive = true;
                this._sync();
            });
            this._connect(Main.overview, 'hidden', () => {
                this._overviewActive = false;
                this._sync();
            });

            this._sync();
        } catch (error) {
            this.disable();
            throw error;
        }
    }

    _connect(object, name, handler) {
        this._signals.push([object, object.connect(name, handler)]);
    }

    _readSettings() {
        this._fps = this._settings.get_int('fps');
        this._config = readWeatherConfig(this._settings, this._mode);
        this._maxHeight = this._mode === 'rain' ? RAIN_MAX_HEIGHT : this._settings.get_int('snow-height');
        this._blockedApps = this._settings.get_strv('blocked-apps');
        this._readFestiveSettings();
    }

    _readFestiveSettings() {
        this._festiveOptions = {
            snowman: this._settings.get_boolean('show-snowman'),
            santa: this._settings.get_boolean('show-santa'),
        };
    }

    _updateToggle() {
        const enabled = this._settings.get_boolean('enabled');
        const mode = readMode(this._settings);
        const index = activePresetIndex(this._settings, null, mode);
        if (this._iconMode !== mode) {
            this._toggle.gicon = this._icons[mode];
            this._iconMode = mode;
        }
        this._toggle.title = enabled ? (presetsFor(mode)[index]?.name ?? 'Custom ' + modeName(mode)) : 'Weather Off';
        this._toggle.subtitle = enabled ? 'Enabled' : 'Disabled';
        this._toggle.checked = enabled;
    }

    _switchWeather() {
        if (readMode(this._settings) === this._mode)
            return;
        // Never keep both engines or both sets of actors alive. Clear the
        // old surface and festive sprites even if currently fullscreen.
        this._stop(true);
        this._failed = false;
        this._mode = readMode(this._settings);
        this._readSettings();
        this._updateToggle();
        this._sync();
    }

    _cyclePreset() {
        // Use persistent settings, not the button's visual state.
        const enabled = this._settings.get_boolean('enabled');
        const mode = readMode(this._settings);
        const current = activePresetIndex(this._settings, null, mode);
        const next = enabled ? current + 1 : 0;
        if (next > CUSTOM_INDEX) {
            this._settings.set_boolean('enabled', false);
            return;
        }

        // Separate instance: delay() is permanent on that instance.
        // Commit preset fields and enabled together; never restart the animation
        // or reset accumulation during an active-to-active change.
        const transaction = this.getSettings();
        transaction.delay();
        try {
            applyPreset(transaction, next, mode);
            if (!transaction.set_boolean('enabled', true))
                throw new Error('Cannot enable weather effects');
            transaction.apply();
        } catch (error) {
            transaction.revert();
            console.error('[Weather Effects] Could not change preset:', error);
        }
        this._refreshConfig(mode);
        this._updateToggle();
    }

    _refreshConfig(mode = this._mode) {
        const config = readWeatherConfig(this._settings, mode);
        // Retain direct CLI edits as well as manual edits through Preferences.
        // Factory selections never overwrite the custom snapshot.
        if (presetIndex(config, mode) === CUSTOM_INDEX &&
            !sameConfig(config, readCustomConfig(this._settings, mode))) {
            try {
                saveCustomConfig(this._settings, config, mode);
            } catch (error) {
                console.error('[Weather Effects] Could not save custom preset:', error);
            }
        }
        if (mode !== readMode(this._settings))
            return;
        if (mode !== this._mode) {
            this._switchWeather();
            return;
        }
        this._updateToggle();
        if (sameConfig(config, this._config))
            return;
        this._config = config;
        try {
            for (const layer of this._layers)
                layer.configure(config);
            this._sync();
        } catch (error) {
            this._failed = true;
            this._stop(true);
            console.error('[Weather Effects] Could not update weather:', error);
        }
    }

    _mustPause() {
        if (this._overviewActive || Main.sessionMode.isLocked || Main.sessionMode.isGreeter)
            return true;
        // Intentionally global: ONE fullscreen output pauses every monitor.
        for (const monitor of Main.layoutManager.monitors) {
            if (global.display.get_monitor_in_fullscreen(monitor.index))
                return true;
        }
        const window = global.display.focus_window;
        if (!window)
            return false;
        if (window.is_fullscreen())
            return true;
        const app = Shell.WindowTracker.get_default().get_window_app(window);
        return matchesBlockedApp([
            app?.get_id(),
            window.get_wm_class(),
            window.get_wm_class_instance(),
        ], this._blockedApps);
    }

    _sync() {
        if (!this._settings)
            return;
        if (!this._settings.get_boolean('enabled') || this._failed) {
            this._stop(true);
            return;
        }
        if (this._mustPause() || Main.layoutManager.monitors.length === 0) {
            this._stop(false);
            return;
        }
        if (this._timer !== 0)
            return;
        this._start();
    }

    _start() {
        try {
            if (this._layers.length === 0) {
                const monitors = Main.layoutManager.monitors;
                const primary = Main.layoutManager.primaryMonitor ?? monitors[0];
                for (const monitor of monitors) {
                    if (monitor.width > 0 && monitor.height > 0) {
                        const options = this._mode === 'snow' && monitor.index === primary.index
                            ? this._festiveOptions : null;
                        this._layers.push(new SnowLayer(monitor, this._maxHeight, this._config, options, this._mode));
                    }
                }
            }
            if (this._layers.length === 0)
                return;
            this._weather ??= new Weather();
            this._fadeIn = 0;
            for (const layer of this._layers) {
                layer.root.opacity = 0;
                layer.root.show();
            }

            this._lastTick = GLib.get_monotonic_time();
            this._timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE, Math.ceil(1000 / this._fps), () => {
                try {
                    const now = GLib.get_monotonic_time();
                    const dt = Math.min(0.1, Math.max(0, (now - this._lastTick) / 1e6));
                    this._lastTick = now;
                    this._weather.advance(dt);
                    this._fadeIn = Math.min(1, this._fadeIn + dt / 0.8);
                    for (const layer of this._layers) {
                        const opacity = Math.round(255 * this._fadeIn);
                        if (layer.root.opacity !== opacity)
                            layer.root.opacity = opacity;
                        layer.advance(dt, this._weather);
                    }
                    return GLib.SOURCE_CONTINUE;
                } catch (error) {
                    // A broken animation must not flood the journal with errors.
                    this._timer = 0;
                    this._failed = true;
                    this._stop(true);
                    console.error('[Weather Effects] Animation stopped:', error);
                    return GLib.SOURCE_REMOVE;
                }
            });
        } catch (error) {
            this._failed = true;
            this._stop(true);
            console.error('[Weather Effects] Could not start:', error);
        }
    }

    _stop(release) {
        if (this._timer) {
            GLib.Source.remove(this._timer);
            this._timer = 0;
        }
        for (const layer of this._layers) {
            if (release)
                layer.destroy();
            else {
                layer.festive?.pause();
                layer.root.hide();
            }
        }
        if (release) {
            this._layers = [];
            this._weather = null;
        }
    }

    disable() {
        for (const [object, id] of this._signals ?? [])
            object.disconnect(id);
        this._signals = [];
        this._stop(true);

        if (this._toggle) {
            this._toggle.destroy();
            this._toggle = null;
        }
        if (this._indicator) {
            this._indicator.quickSettingsItems.length = 0;
            this._indicator.destroy();
            this._indicator = null;
        }
        this._settings = null;
        this._weather = null;
        this._icons = null;
        this._iconMode = null;
    }
}
