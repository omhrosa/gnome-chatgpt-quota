// Shared by the Shell simulation and the separate GTK preferences process.
// No GNOME imports here: easy to validate without a running compositor.
export const RANGE_GROUPS = Object.freeze([
    Object.freeze({title: 'Snowflake size', subtitle: 'Logical pixels', minKey: 'size-min', maxKey: 'size-max', lower: 1, upper: 12, step: 1}),
    Object.freeze({title: 'Snow density', subtitle: 'Flakes per 1080p display', minKey: 'density-min', maxKey: 'density-max', lower: 10, upper: 400, step: 5}),
    Object.freeze({title: 'Falling speed', subtitle: 'Logical pixels per second', minKey: 'speed-min', maxKey: 'speed-max', lower: 5, upper: 120, step: 5}),
]);
export const WIND_KEY = 'wind-max';
export const WIND_LIMIT = 100;
export const CONFIG_KEYS = Object.freeze([...RANGE_GROUPS.flatMap(g => [g.minKey, g.maxKey]), WIND_KEY]);

export const PRESETS = Object.freeze([
    Object.freeze({name: 'Light Snow', values: Object.freeze({
        'size-min': 2, 'size-max': 4, 'density-min': 45, 'density-max': 100,
        'speed-min': 15, 'speed-max': 45, 'wind-max': 20,
    })}),
    Object.freeze({name: 'Natural Snow', values: Object.freeze({
        'size-min': 2, 'size-max': 6, 'density-min': 80, 'density-max': 180,
        'speed-min': 20, 'speed-max': 65, 'wind-max': 38,
    })}),
    Object.freeze({name: 'Heavy Snow', values: Object.freeze({
        'size-min': 3, 'size-max': 8, 'density-min': 150, 'density-max': 300,
        'speed-min': 30, 'speed-max': 90, 'wind-max': 65,
    })}),
]);
export const DEFAULT_CONFIG = PRESETS[1].values;

// Rain uses the same logical configuration shape and a separate storage namespace.
export const RAIN_RANGE_GROUPS = Object.freeze([
    Object.freeze({...RANGE_GROUPS[0], title: 'Raindrop length', lower: 3, upper: 24}),
    Object.freeze({...RANGE_GROUPS[1], title: 'Rain density', subtitle: 'Drops per 1080p display'}),
    Object.freeze({...RANGE_GROUPS[2], lower: 100, upper: 800, step: 10}),
]);
export const RAIN_WIND_LIMIT = 120;
export const RAIN_PRESETS = Object.freeze([
    Object.freeze({name: 'Light Rain', values: Object.freeze({
        'size-min': 5, 'size-max': 10, 'density-min': 45, 'density-max': 100,
        'speed-min': 180, 'speed-max': 350, 'wind-max': 40,
    })}),
    Object.freeze({name: 'Natural Rain', values: Object.freeze({
        'size-min': 7, 'size-max': 14, 'density-min': 80, 'density-max': 180,
        'speed-min': 250, 'speed-max': 450, 'wind-max': 80,
    })}),
    Object.freeze({name: 'Heavy Rain', values: Object.freeze({
        'size-min': 10, 'size-max': 18, 'density-min': 150, 'density-max': 300,
        'speed-min': 350, 'speed-max': 600, 'wind-max': 120,
    })}),
]);
export const MODE_KEY = 'weather-mode';
export const MODES = Object.freeze(['snow', 'rain']);
export const RAIN_MAX_HEIGHT = 5;
export const presetsFor = mode => mode === 'rain' ? RAIN_PRESETS : PRESETS;
export const rangesFor = mode => mode === 'rain' ? RAIN_RANGE_GROUPS : RANGE_GROUPS;
export const windLimitFor = mode => mode === 'rain' ? RAIN_WIND_LIMIT : WIND_LIMIT;
export const modeName = mode => mode === 'rain' ? 'Rain' : 'Snow';
export const readMode = settings => settings.get_string(MODE_KEY) === 'rain' ? 'rain' : 'snow';
export const storageKey = (key, mode) => mode === 'rain' ? 'rain-' + key : key;

const clampInt = (n, lo, hi, fallback) =>
    Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : fallback;

export function normalizeConfig(raw = {}, mode = 'snow') {
    const defaults = presetsFor(mode)[1].values;
    const next = {};
    for (const {minKey, maxKey, lower, upper} of rangesFor(mode)) {
        const a = clampInt(raw[minKey], lower, upper, defaults[minKey]);
        const b = clampInt(raw[maxKey], lower, upper, defaults[maxKey]);
        next[minKey] = Math.min(a, b);
        next[maxKey] = Math.max(a, b);
    }
    next[WIND_KEY] = clampInt(raw[WIND_KEY], 0, windLimitFor(mode), defaults[WIND_KEY]);
    return next;
}

export function readSnowConfig(settings) {
    return readWeatherConfig(settings, 'snow');
}

export function readWeatherConfig(settings, mode = readMode(settings)) {
    return normalizeConfig(Object.fromEntries(CONFIG_KEYS.map(key => [key, settings.get_int(storageKey(key, mode))])), mode);
}

export function sameConfig(a, b) {
    return CONFIG_KEYS.every(key => a?.[key] === b?.[key]);
}

export function presetIndex(config, mode = 'snow') {
    const index = presetsFor(mode).findIndex(preset => sameConfig(preset.values, config));
    return index === -1 ? CUSTOM_INDEX : index;
}

export function editRange(config, group, key, newValue) {
    const value = clampInt(newValue, group.lower, group.upper, config[key]);
    if (key === group.minKey)
        return {[group.minKey]: value, [group.maxKey]: Math.max(value, config[group.maxKey])};
    return {[group.minKey]: Math.min(value, config[group.minKey]), [group.maxKey]: value};
}

// Once per upgrade: preserve Custom values, but migrate exact v1-v3 presets
// to their new, slightly smaller sizes. Future user changes are not touched.
export function migrateV4(settings) {
    if (settings.get_int('preset-revision') >= 4)
        return;
    const current = readSnowConfig(settings);
    for (const {values} of PRESETS) {
        const previous = {...values,
            'size-min': values['size-min'] + 1,
            'size-max': values['size-max'] + 1};
        if (sameConfig(current, previous)) {
            settings.set_int('size-min', values['size-min']);
            settings.set_int('size-max', values['size-max']);
            break;
        }
    }
    settings.set_int('fps', 20);
    settings.set_int('preset-revision', 4);
}

// The saved custom slot is independent of the currently applied preset.
export const CUSTOM_INDEX = PRESETS.length;
export const CUSTOM_KEYS = Object.freeze(['custom-config', 'custom-active']);
export const FESTIVE_KEYS = Object.freeze(['show-snowman', 'show-santa']);

export function readCustomConfig(settings, mode = readMode(settings)) {
    try {
        const raw = JSON.parse(settings.get_string(storageKey('custom-config', mode)));
        if (raw && CONFIG_KEYS.every(key => Number.isInteger(raw[key])))
            return normalizeConfig(raw, mode);
    } catch (_) {
        // Empty or malformed snapshot: use the default until initialized.
    }
    return null;
}

export function putConfig(settings, config, mode = readMode(settings)) {
    for (const key of CONFIG_KEYS) {
        if (!settings.set_int(storageKey(key, mode), config[key]))
            throw new Error('Cannot write ' + storageKey(key, mode));
    }
}

export function saveCustomConfig(settings, config, mode = readMode(settings)) {
    const next = normalizeConfig(config, mode);
    if (!sameConfig(readCustomConfig(settings, mode), next) &&
        !settings.set_string(storageKey('custom-config', mode), JSON.stringify(next)))
        throw new Error('Cannot save Custom ' + modeName(mode));
}

export function activePresetIndex(settings, config = null, mode = readMode(settings)) {
    config ??= readWeatherConfig(settings, mode);
    if (settings.get_boolean(storageKey('custom-active', mode)) &&
        sameConfig(config, readCustomConfig(settings, mode)))
        return CUSTOM_INDEX;
    return presetIndex(config, mode);
}

// Called before enabling signals in both Shell and Preferences. Also retains
// direct CLI modifications to a non-factory configuration made while disabled.
export function initializeCustom(settings, mode = readMode(settings)) {
    const current = readWeatherConfig(settings, mode);
    if (!readCustomConfig(settings, mode) || presetIndex(current, mode) === CUSTOM_INDEX)
        saveCustomConfig(settings, current, mode);
}

export function applyPreset(settings, index, mode = readMode(settings)) {
    const custom = index === CUSTOM_INDEX;
    const values = custom ? (readCustomConfig(settings, mode) ?? readWeatherConfig(settings, mode))
        : presetsFor(mode)[index]?.values;
    if (!values)
        throw new Error('Invalid weather preset');
    putConfig(settings, values, mode);
    if (custom)
        saveCustomConfig(settings, values, mode);
    if (!settings.set_boolean(storageKey('custom-active', mode), custom))
        throw new Error('Cannot select weather preset');
}

// Call within a delayed settings transaction after any manual edit.
export function rememberEditedConfig(settings, mode = readMode(settings)) {
    saveCustomConfig(settings, readWeatherConfig(settings, mode), mode);
    if (!settings.set_boolean(storageKey('custom-active', mode), true))
        throw new Error('Cannot select Custom ' + modeName(mode));
}
