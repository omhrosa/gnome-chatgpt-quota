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

const clampInt = (n, lo, hi, fallback) =>
    Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : fallback;

export function normalizeConfig(raw = {}) {
    const next = {};
    for (const {minKey, maxKey, lower, upper} of RANGE_GROUPS) {
        const a = clampInt(raw[minKey], lower, upper, DEFAULT_CONFIG[minKey]);
        const b = clampInt(raw[maxKey], lower, upper, DEFAULT_CONFIG[maxKey]);
        next[minKey] = Math.min(a, b);
        next[maxKey] = Math.max(a, b);
    }
    next[WIND_KEY] = clampInt(raw[WIND_KEY], 0, WIND_LIMIT, DEFAULT_CONFIG[WIND_KEY]);
    return next;
}

export function readSnowConfig(settings) {
    return normalizeConfig(Object.fromEntries(CONFIG_KEYS.map(key => [key, settings.get_int(key)])));
}

export function sameConfig(a, b) {
    return CONFIG_KEYS.every(key => a?.[key] === b?.[key]);
}

export function presetIndex(config) {
    const index = PRESETS.findIndex(preset => sameConfig(preset.values, config));
    return index === -1 ? PRESETS.length : index;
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
