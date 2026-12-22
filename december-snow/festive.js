// Pure flight/ground model. Clock advances only while the existing snow loop runs.
const randomBetween = (random, min, max) => min + random() * (max - min);
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

export class FestiveScene {
    constructor(width, height, random = Math.random) {
        this.width = width;
        this.height = height;
        this.random = random;
        this.sleighWidth = Math.min(210, Math.max(100, Math.round(width * 0.095)), width * 0.3);
        this.sleighHeight = this.sleighWidth * 0.32;
        this.snowmanHeight = Math.min(48, height * 0.10);
        this.snowmanWidth = this.snowmanHeight * 0.76;
        this.snowman = null;
        this.flight = null;
        this.gifts = [];
        this.snowmanEnabled = false;
        this.santaEnabled = false;
        this.remaining = 0;
    }

    _interval() {
        return randomBetween(this.random, 300, 600);
    }

    configure(snowman, santa) {
        if (!snowman)
            this.snowman = null;
        if (santa !== this.santaEnabled) {
            this.flight = null;
            this.gifts.length = 0;
            this.remaining = santa ? this._interval() : 0;
        }
        this.snowmanEnabled = snowman;
        this.santaEnabled = santa;
    }

    updateGround(heightAt) {
        if (!this.snowmanEnabled)
            return;
        // Choose a random eligible position between 5% and 15% from the left.
        // Keep a displayed snowman anchored at its chosen position.
        if (this.snowman) {
            const depth = heightAt(this.snowman.x + this.snowmanWidth / 2);
            if (depth < 7)
                this.snowman = null;
            else
                this.snowman.y = this.height - depth - this.snowmanHeight + 1;
            return;
        }
        for (let attempt = 0; attempt < 5; attempt++) {
            const fraction = randomBetween(this.random, 0.05, 0.15);
            const x = this.width * fraction - this.snowmanWidth / 2;
            if (x < 0 || x + this.snowmanWidth > this.width)
                continue;
            const depth = heightAt(x + this.snowmanWidth / 2);
            if (depth > 10) {
                this.snowman = {x, y: this.height - depth - this.snowmanHeight + 1};
                return;
            }
        }
    }

    _launch() {
        const direction = this.random() < 0.5 ? 1 : -1;
        const duration = randomBetween(this.random, 15, 25);
        const count = 3 + Math.floor(this.random() * 4);
        const drops = [];
        for (let i = 0; i < count; i++)
            drops.push(duration * (0.18 + (i + 0.5) * 0.64 / count +
                randomBetween(this.random, -0.02, 0.02)));
        const altitude = randomBetween(this.random, 0.70, 0.90);
        this.flight = {
            direction, duration, age: 0, drops, dropped: 0, altitude,
            phase: randomBetween(this.random, 0, Math.PI * 2),
            amplitude: Math.min(23, this.height * 0.022),
            x: direction > 0 ? -this.sleighWidth : this.width,
            y: this.height * (1 - altitude) - this.sleighHeight / 2,
        };
        this.remaining = this._interval();
    }

    _drop(flight) {
        const size = randomBetween(this.random, 14, 19);
        const from = flight.direction > 0 ? 0.19 : 0.81;
        const x = clamp(flight.x + from * this.sleighWidth - size / 2, 0, this.width - size);
        this.gifts.push({
            x, y: flight.y + this.sleighHeight * 0.65,
            vx: flight.direction * randomBetween(this.random, 25, 45),
            vy: 12, size, color: Math.floor(this.random() * 3),
            landed: false, age: 0, hold: randomBetween(this.random, 5, 9),
            opacity: 255,
        });
    }

    advance(dt, heightAt, wind = 0) {
        if (!this.santaEnabled)
            return;
        this.remaining -= dt;
        if (!this.flight && this.remaining <= 0)
            this._launch();
        const f = this.flight;
        if (f) {
            f.age += dt;
            const progress = Math.min(1, f.age / f.duration);
            const travel = this.width + this.sleighWidth;
            f.x = f.direction > 0 ? -this.sleighWidth + travel * progress : this.width - travel * progress;
            f.y = this.height * (1 - f.altitude) - this.sleighHeight / 2 +
                Math.sin(progress * Math.PI * 2.4 + f.phase) * f.amplitude;
            while (f.dropped < f.drops.length && f.age >= f.drops[f.dropped]) {
                this._drop(f);
                f.dropped++;
            }
            if (progress === 1)
                this.flight = null;
        }
        // A maximum of six boxes. Land, rest briefly and fade without timers.
        for (let i = this.gifts.length - 1; i >= 0; i--) {
            const gift = this.gifts[i];
            if (!gift.landed) {
                gift.vy += 125 * dt;
                gift.x = clamp(gift.x + (gift.vx + wind * 0.16) * dt, 0, this.width - gift.size);
                gift.y += gift.vy * dt;
            }
            const ground = this.height - heightAt(gift.x + gift.size / 2) - gift.size;
            if (gift.landed || gift.y >= ground) {
                gift.y = ground;
                gift.landed = true;
                gift.age += dt;
                gift.opacity = Math.round(255 * clamp(1 - (gift.age - gift.hold) / 3, 0, 1));
                if (gift.opacity === 0)
                    this.gifts.splice(i, 1);
            }
        }
    }

    pause() {
        // No sudden mid-flight appearance after a movie/game. Preserve the idle
        // countdown, but discard any current sleigh and airborne/settled gifts.
        this.flight = null;
        this.gifts.length = 0;
    }
}
