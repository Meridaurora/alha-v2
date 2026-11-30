/**
 * Arduino signal stabilization (BPM and temperature).
 * Port of the rolling-median pipeline in utils.py:
 *   1. Reject physiologically implausible values.
 *   2. Reject sudden jumps away from the current window median.
 *   3. Keep a rolling window of accepted readings.
 *   4. Publish the median of the window as the stable value.
 *
 * Implemented as classes so each test (or each server) gets its own state.
 */

function median(values) {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

const round1 = (n) => Math.round(n * 10) / 10;

class BpmStabilizer {
  constructor({ min = 30, max = 220, maxJump = 35, windowSize = 8, stableThreshold = 4 } = {}) {
    Object.assign(this, { min, max, maxJump, windowSize, stableThreshold });
    this.reset();
  }

  reset() {
    this.window = [];
    this.lastStable = 0;
  }

  process(raw) {
    const val = Number.parseInt(raw, 10);
    if (Number.isNaN(val)) return this.#response(this.lastStable, 'No valid sensor data', raw);

    // 0 or very low means no finger on the sensor: drop the stale buffer
    if (val < this.min) {
      this.window = [];
      return this.#response(null, 'Finger not detected', raw);
    }
    if (val > this.max) return this.#response(this.lastStable, 'Unstable signal', raw);

    if (this.window.length >= 3 && Math.abs(val - median(this.window)) > this.maxJump) {
      return this.#response(this.lastStable, 'Unstable signal', raw);
    }

    this.window.push(val);
    if (this.window.length > this.windowSize) this.window.shift();

    if (this.window.length >= this.stableThreshold) {
      this.lastStable = Math.trunc(median(this.window));
      return this.#response(this.lastStable, 'Stable reading', raw);
    }
    return this.#response(null, 'Waiting for stable signal', raw);
  }

  status() {
    if (this.window.length >= this.stableThreshold) {
      return { bpm: Math.trunc(median(this.window)), status: 'Stable reading' };
    }
    if (this.window.length > 0) return { bpm: this.lastStable || null, status: 'Waiting for stable signal' };
    return { bpm: this.lastStable || null, status: 'No valid sensor data' };
  }

  #response(bpm, status, raw) {
    return { bpm, status, raw };
  }
}

class TemperatureStabilizer {
  constructor({ min = 10.0, max = 50.0, maxJump = 3.0, windowSize = 6, stableThreshold = 3 } = {}) {
    Object.assign(this, { min, max, maxJump, windowSize, stableThreshold });
    this.reset();
  }

  reset() {
    this.window = [];
    this.lastStable = 0.0;
  }

  process(raw) {
    const val = Number.parseFloat(raw);
    if (Number.isNaN(val)) return this.#response(this.lastStable, 'No valid sensor data', raw);

    // DS18B20 returns -127 on a wire error
    if (val < this.min || val > this.max) {
      const status = val <= -50 ? 'Sensor error' : 'Waiting for stable signal';
      return this.#response(this.lastStable, status, raw);
    }

    if (this.window.length >= 3 && Math.abs(val - median(this.window)) > this.maxJump) {
      return this.#response(this.lastStable, 'Unstable signal', raw);
    }

    this.window.push(val);
    if (this.window.length > this.windowSize) this.window.shift();

    if (this.window.length >= this.stableThreshold) {
      this.lastStable = round1(median(this.window));
      return this.#response(this.lastStable, 'Stable reading', raw);
    }
    return this.#response(null, 'Waiting for stable signal', raw);
  }

  status() {
    if (this.window.length >= this.stableThreshold) {
      const tempC = round1(median(this.window));
      return { temp_c: tempC, temp_f: round1((tempC * 9) / 5 + 32), status: 'Stable reading' };
    }
    const tempC = this.lastStable || null;
    return {
      temp_c: tempC,
      temp_f: tempC ? round1((tempC * 9) / 5 + 32) : null,
      status: tempC ? 'Waiting for stable signal' : 'No valid sensor data',
    };
  }

  #response(tempC, status, raw) {
    const valid = tempC !== null && tempC !== 0;
    return {
      temp_c: valid ? tempC : null,
      temp_f: valid ? round1((tempC * 9) / 5 + 32) : null,
      status,
      raw,
    };
  }
}

module.exports = { BpmStabilizer, TemperatureStabilizer, median };
