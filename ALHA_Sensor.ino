/*
 * DS18B20 + Pulse Sensor Stabil Kod
 * =================================
 * DS18B20:
 *   Siyah   -> GND
 *   Kirmizi -> 5V
 *   Sari    -> D2 + 4.7k resistor DATA ile 5V arasi
 *
 * Pulse Sensor:
 *   + / VCC -> 5V
 *   - / GND -> GND
 *   S / SIG -> A0
 *
 * Serial Monitor: 115200 baud
 * Website JSON:
 * {"temp":26.4,"bpm":78,"pulseRaw":540,"amp":80,"finger":1,"status":"OK"}
 */

#include <OneWire.h>
#include <DallasTemperature.h>

#define TEMP_DATA_PIN 2
#define PULSE_PIN A0

OneWire oneWire(TEMP_DATA_PIN);
DallasTemperature sensors(&oneWire);

// Temperature
float sicaklik = -127.0;
unsigned long lastTempTime = 0;

// Pulse
int pulseRaw = 0;
float baseline = 512;
float smoothSignal = 0;

bool fingerPresent = false;
bool beatLocked = false;

unsigned long lastBeatTime = 0;
unsigned long lastOutputTime = 0;
unsigned long lastFingerCheckTime = 0;

int signalMin = 1023;
int signalMax = 0;
int amplitude = 0;

const int MIN_BPM = 50;
const int MAX_BPM = 120;

const unsigned long MIN_BEAT_INTERVAL = 500;
const unsigned long MAX_BEAT_INTERVAL = 1500;

int bpm = 0;

const int BPM_COUNT = 5;
int bpmValues[BPM_COUNT];
int bpmIndex = 0;
int validBeatCount = 0;

void resetBpm() {
  bpm = 0;
  bpmIndex = 0;
  validBeatCount = 0;
  for (int i = 0; i < BPM_COUNT; i++) bpmValues[i] = 0;
  lastBeatTime = 0;
  beatLocked = false;
}

void addBpm(int newBpm) {
  if (newBpm < MIN_BPM || newBpm > MAX_BPM) return;
  if (bpm > 0 && abs(newBpm - bpm) > 25) return;

  bpmValues[bpmIndex] = newBpm;
  bpmIndex = (bpmIndex + 1) % BPM_COUNT;
  if (validBeatCount < BPM_COUNT) validBeatCount++;

  int sum = 0;
  for (int i = 0; i < validBeatCount; i++) sum += bpmValues[i];
  if (validBeatCount >= 3) bpm = sum / validBeatCount;
}

void setup() {
  Serial.begin(115200);  // Browser ile eslestirildi
  sensors.begin();
  Serial.println("Sistem baslatildi.");
  resetBpm();
}

void loop() {
  unsigned long now = millis();

  // Pulse sensor oku
  pulseRaw = analogRead(PULSE_PIN);
  baseline = baseline * 0.98 + pulseRaw * 0.02;
  float signal = pulseRaw - baseline;
  smoothSignal = smoothSignal * 0.85 + signal * 0.15;

  if (pulseRaw < signalMin) signalMin = pulseRaw;
  if (pulseRaw > signalMax) signalMax = pulseRaw;

  if (now - lastFingerCheckTime >= 2000) {
    lastFingerCheckTime = now;
    amplitude = signalMax - signalMin;
    fingerPresent = (amplitude >= 20 && amplitude <= 400);
    if (!fingerPresent) resetBpm();
    signalMin = 1023;
    signalMax = 0;
  }

  // Beat detection
  if (fingerPresent) {
    if (smoothSignal > 18 && !beatLocked) {
      unsigned long interval = now - lastBeatTime;
      if (lastBeatTime > 0 && interval >= MIN_BEAT_INTERVAL && interval <= MAX_BEAT_INTERVAL) {
        addBpm(60000 / interval);
      }
      lastBeatTime = now;
      beatLocked = true;
    }
    if (smoothSignal < 5) beatLocked = false;
    if (lastBeatTime > 0 && now - lastBeatTime > 3000) resetBpm();
  }

  // Temperature oku
  if (now - lastTempTime >= 2000) {
    lastTempTime = now;
    sensors.requestTemperatures();
    float t = sensors.getTempCByIndex(0);
    if (t != -127.0 && t != 85.0) sicaklik = t;
  }

  // JSON output
  if (now - lastOutputTime >= 1000) {
    lastOutputTime = now;

    const char* status;
    if (!fingerPresent)   status = "Finger not detected";
    else if (bpm == 0)    status = "Waiting for stable signal";
    else                  status = "OK";

    Serial.print(F("{\"temp\":"));
    Serial.print(sicaklik, 1);
    Serial.print(F(",\"bpm\":"));
    Serial.print(bpm);
    Serial.print(F(",\"pulseRaw\":"));
    Serial.print(pulseRaw);
    Serial.print(F(",\"amp\":"));
    Serial.print(amplitude);
    Serial.print(F(",\"finger\":"));
    Serial.print(fingerPresent ? 1 : 0);
    Serial.print(F(",\"status\":\""));
    Serial.print(status);
    Serial.println(F("\"}"));
  }

  delay(10);
}
