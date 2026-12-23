// Pure, allocation-light simulation. No Shell, graphics or timer dependencies.
import {DEFAULT_CONFIG, normalizeConfig, RAIN_MAX_HEIGHT} from './config.js';
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const TAU = 2 * Math.PI;
const STEP = 14;

export class Weather {
    constructor(random = Math.random) {
        this.random = random;
        this.wind = 0;
        this.density = 0.55;
        this.targetWind = this._wind();
        this.targetDensity = this._density();
        this.windRemaining = this._interval();
        this.densityRemaining = this._interval();
    }

    _interval() {
        // Independent, strictly greater than 5 and less than 20 seconds.
        return 5.01 + this.random() * 14.98;
    }

    _wind() {
        const value = 2 * this.random() - 1;
        // Calm/light breezes are more common than stronger winds.
        return Math.sign(value) * value * value * 38;
    }

    _density() {
        // The user-specified limits define the lightest/heaviest snowfall.
        return this.random();
    }

    advance(dt) {
        this.windRemaining -= dt;
        this.densityRemaining -= dt;
        if (this.windRemaining <= 0) {
            this.targetWind = this._wind();
            this.windRemaining += this._interval();
        }
        if (this.densityRemaining <= 0) {
            this.targetDensity = this._density();
            this.densityRemaining += this._interval();
        }
        const blend = 1 - Math.exp(-dt / 2.2);
        this.wind += (this.targetWind - this.wind) * blend;
        this.density += (this.targetDensity - this.density) * blend;
    }
}

export function particleBudget(width, height, density = DEFAULT_CONFIG['density-max']) {
    // Limit monitor scaling to the approximate v1 4K/1080p ratio.
    // 4K is never four times as busy as a 1080p display.
    const factor = clamp(Math.pow(width * height / 2073600, 0.58), 0.20, 1.42);
    return Math.max(1, Math.round(density * factor));
}

export class SnowField {
    constructor(width, height, maxHeight, config = undefined, random = Math.random, mode = 'snow') {
        this.rain = mode === 'rain';
        this.mode = this.rain ? 'rain' : 'snow';
        if (this.rain)
            maxHeight = Math.min(maxHeight, RAIN_MAX_HEIGHT);
        this.width = width;
        this.height = height;
        this.maxHeight = maxHeight;
        this.random = random;
        this.elapsed = 0;
        this.groundClock = 0;
        this.groundChanged = false;
        this.profile = new Float64Array(Math.max(2, Math.ceil(width / STEP) + 1));
        this.caps = new Float64Array(this.profile.length);
        this.meltRates = new Float64Array(this.profile.length);
        const p = random() * TAU, q = random() * TAU;
        for (let i = 0; i < this.profile.length; i++) {
            // Different drift heights along screen edge.
            this.caps[i] = maxHeight * clamp(
                0.69 + 0.20 * Math.sin(i / 6 + p) + 0.11 * Math.sin(i / 2.3 + q),
                0.30, 1);
            this.meltRates[i] = this.rain ? 0.032 + random() * 0.020 : 0.012 + random() * 0.017;
        }
        this.flakes = [];
        this.configure(config);
    }

    _newFlake() {
        const random = this.random;
        const depth = random();
        const flake = {
            x: 0, y: 0, size: 0, speed: 0,
            depth,
            speedJitter: random(),
            // Keep the original accumulation mass independently of the visible size,
            // so larger, more readable flakes do not create an oversized snow bank.
            mass: depth < 0.48 ? 1 : depth < 0.87 ? 2 : 3,
            drift: 0.55 + depth * 0.45,
            opacity: 0.62 + depth * 0.28 + random() * 0.06,
            phase: random() * TAU,
            frequency: 0.8 + random() * 1.8,
            sway: 3 + random() * 9,
            alpha: 0,
        };
        if (this.rain) {
            flake.opacity *= 0.82;
            flake.angle = 0;
        }
        this._respawn(flake, true);
        return flake;
    }

    configure(config) {
        this.config = normalizeConfig(config, this.mode);
        const c = this.config;
        this.minCount = particleBudget(this.width, this.height, c['density-min']);
        const maxCount = particleBudget(this.width, this.height, c['density-max']);
        this.windScale = c['wind-max'] / 38;
        // Resize the flake pool only when settings change, not as weather changes.
        if (this.flakes.length > maxCount)
            this.flakes.length = maxCount;
        while (this.flakes.length < maxCount)
            this.flakes.push(this._newFlake());
        for (const f of this.flakes) {
            f.size = Math.round(c['size-min'] + Math.pow(f.depth, 1.3) *
                (c['size-max'] - c['size-min']));
            // Generally, larger flakes fall a little faster.
            f.speed = c['speed-min'] + (0.85 * f.depth + 0.15 * f.speedJitter) *
                (c['speed-max'] - c['speed-min']);
        }
    }

    _respawn(flake, spread = false) {
        flake.x = this.random() * this.width;
        flake.y = spread ? this.random() * this.height : -flake.size - this.random() * 24;
    }

    heightAt(x) {
        const t = clamp(x / this.width * (this.profile.length - 1), 0, this.profile.length - 1);
        const left = Math.floor(t);
        const right = Math.min(left + 1, this.profile.length - 1);
        return this.profile[left] + (this.profile[right] - this.profile[left]) * (t - left);
    }

    _settle(x, size) {
        const center = Math.round(clamp(x / this.width, 0, 1) * (this.profile.length - 1));
        const amount = (0.25 + 0.18 * this.random()) * size * (this.rain ? 0.21 : 1);
        for (let offset = -2; offset <= 2; offset++) {
            const i = center + offset;
            if (i < 0 || i >= this.profile.length)
                continue;
            const weight = offset === 0 ? 1 : Math.abs(offset) === 1 ? 0.63 : 0.25;
            this.profile[i] = Math.min(this.caps[i], this.profile[i] + amount * weight);
        }
    }

    advance(dt, weather) {
        this.elapsed += dt;
        const desired = this.minCount + (this.flakes.length - this.minCount) * clamp(weather.density, 0, 1);
        const fade = Math.min(1, dt * 1.5);
        const wind = weather.wind * this.windScale;
        const rain = this.rain;
        for (let i = 0; i < this.flakes.length; i++) {
            const f = this.flakes[i];
            const target = clamp(desired - i, 0, 1);
            f.alpha += (target - f.alpha) * fade;
            if (f.alpha < 0.005 && target === 0) {
                f.alpha = 0;
                continue;
            }
            if (rain) {
                // Drops follow their velocity, not the snowflake's oscillation.
                const vx = wind * f.drift;
                f.x += vx * dt;
                // Quantize rotation to avoid updating actors for tiny wind changes.
                f.angle = Math.round(-Math.atan2(vx, f.speed) * 90 / Math.PI) * 2;
            } else {
                f.x += (wind * f.drift + f.sway * Math.sin(this.elapsed * f.frequency + f.phase)) * dt;
            }
            f.y += f.speed * dt;
            if (f.x < -f.size)
                f.x = this.width;
            else if (f.x > this.width)
                f.x = -f.size;
            if (f.y + f.size >= this.height - this.heightAt(f.x)) {
                if (f.alpha > 0.2 && this.maxHeight > 0)
                    this._settle(f.x, f.mass * f.alpha);
                this._respawn(f);
            }
        }
        if (this.maxHeight > 0) {
            this.groundClock += dt;
            if (this.groundClock >= 1) {
                const profile = this.profile;
                const last = profile.length - 1;
                let left = profile[0];
                for (let i = 0; i <= last; i++) {
                    const current = profile[i];
                    const right = i < last ? profile[i + 1] : current;
                    const difference = (left + right) * 0.5 - current;
                    // Read original neighbours without allocating a second array.
                    // Peaks lose more than valleys gain, simulating extra melting.
                    const adjustment = difference * (rain ? 0.30 : difference < 0 ? 0.12 : 0.08);
                    const drain = this.meltRates[i] * this.groundClock;
                    profile[i] = clamp(current + adjustment -
                        (rain ? drain * (1 + 0.8 * current) : drain), 0, this.caps[i]);
                    left = current;
                }
                this.groundClock = 0;
                this.groundChanged = true;
            }
        }
    }
}

export function matchesBlockedApp(identifiers, patterns) {
    const ids = identifiers.filter(Boolean).map(id => String(id).toLowerCase());
    return patterns.some(pattern => {
        const p = pattern.trim().toLowerCase();
        return p !== '' && ids.some(id => id.includes(p));
    });
}
