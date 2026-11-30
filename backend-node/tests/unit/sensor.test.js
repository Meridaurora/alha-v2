const { BpmStabilizer, TemperatureStabilizer, median } = require('../../src/services/sensor');

describe('median', () => {
  test('odd and even lengths', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
});

describe('BpmStabilizer', () => {
  let bpm;
  beforeEach(() => { bpm = new BpmStabilizer(); });

  test('waits until 4 valid readings, then returns the median', () => {
    expect(bpm.process(70).status).toBe('Waiting for stable signal');
    bpm.process(72);
    bpm.process(74);
    const r = bpm.process(76);
    expect(r.status).toBe('Stable reading');
    expect(r.bpm).toBe(73);
  });

  test('0 means no finger and clears the buffer', () => {
    [70, 72, 74, 76].forEach((v) => bpm.process(v));
    const r = bpm.process(0);
    expect(r).toEqual({ bpm: null, status: 'Finger not detected', raw: 0 });
    expect(bpm.window).toHaveLength(0);
  });

  test('rejects impossible spikes and keeps the last stable value', () => {
    [70, 72, 74, 76].forEach((v) => bpm.process(v));
    expect(bpm.process(250)).toMatchObject({ bpm: 73, status: 'Unstable signal' });
  });

  test('rejects sudden jumps larger than 35 bpm from the median', () => {
    [70, 72, 74].forEach((v) => bpm.process(v));
    expect(bpm.process(120).status).toBe('Unstable signal');
    expect(bpm.window).toEqual([70, 72, 74]);
  });

  test('non-numeric input is reported, not crashed on', () => {
    expect(bpm.process('abc').status).toBe('No valid sensor data');
  });

  test('window never grows beyond 8 readings', () => {
    for (let i = 0; i < 20; i += 1) bpm.process(70 + (i % 3));
    expect(bpm.window).toHaveLength(8);
  });

  test('reset clears all state', () => {
    [70, 72, 74, 76].forEach((v) => bpm.process(v));
    bpm.reset();
    expect(bpm.status()).toEqual({ bpm: null, status: 'No valid sensor data' });
  });
});

describe('TemperatureStabilizer', () => {
  let temp;
  beforeEach(() => { temp = new TemperatureStabilizer(); });

  test('becomes stable after 3 readings and converts to °F', () => {
    temp.process(36.5);
    temp.process(36.7);
    const r = temp.process(36.6);
    expect(r).toMatchObject({ temp_c: 36.6, temp_f: 97.9, status: 'Stable reading' });
  });

  test('DS18B20 wire error (-127) is reported as a sensor error', () => {
    expect(temp.process(-127).status).toBe('Sensor error');
  });

  test('rejects jumps larger than 3 °C', () => {
    [36.5, 36.6, 36.7].forEach((v) => temp.process(v));
    expect(temp.process(41).status).toBe('Unstable signal');
  });
});
