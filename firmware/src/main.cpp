// ESPlants hub: reads every soil probe plus light, temperature and humidity
// every READ_INTERVAL_S and uploads them to Garden Manager. Between readings it
// checks in once a minute; if someone opens a Calibrate or Live Probe page, the
// server answers with liveUntil and the hub streams probe readings every 2 s.
#include <Arduino.h>
#include <math.h>
#include "config.h"
#include "display.h"
#include "ota.h"
#include "sensors.h"
#include "uploader.h"

static time_t nextRead = 0;     // take the first reading right away
static time_t nextCheckin = 0;
static long liveUntil = 0;
static uint32_t lastLiveMs = 0;

static void readProbes(int16_t *mv) {
  for (int ch = 0; ch < NUM_CHANNELS; ch++) mv[ch] = readMoisture(ch);
}

static Reading takeReading(time_t now) {
  Reading r;
  r.ts = now;
  r.lux = readLight();
  if (r.lux < 0) r.lux = NAN;
  if (!readTempRH(r.tempC, r.rh)) r.tempC = r.rh = NAN;
  readProbes(r.mv);
  return r;
}

// A failed upload (-1) leaves live mode as it was; the next check-in retries.
static void noteLive(long reply) {
  if (reply < 0) return;
  if (reply > time(nullptr) && liveUntil <= time(nullptr)) Serial.println("Live mode on");
  if (reply <= time(nullptr) && liveUntil > time(nullptr)) Serial.println("Live mode off");
  liveUntil = reply;
}

void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.printf("\nESPlants hub %s, firmware %s%s\n", HUB_ID, FIRMWARE_VERSION, SIMULATE ? " (SIMULATED sensors)" : "");
  otaBegin();  // before anything that could get stuck
  displayBegin();
  displayMessage("ESPlants", "Connecting to WiFi...");
  sensorsBegin();
  uploaderBegin();
  // Plant pages from here on. Usually the first upload fills them in, unless
  // a check-in while waiting for the time already did.
  if (!lastContact()) displaySetPlants(HUB_ID, nullptr, 0);
}

void loop() {
  time_t now = time(nullptr);
  displayLoop(lastContact());
  rejoinIfStuck(REJOIN_RUNNING_S * 1000UL);

  if (now >= nextRead) {
    Reading r = takeReading(now);
    bufferReading(r);
    Serial.printf("Reading: lux %.1f, %.1f C, %.0f%% RH", r.lux, r.tempC, r.rh);
    for (int ch = 0; ch < NUM_CHANNELS; ch++) {
      if (r.mv[ch] >= 0) Serial.printf(", C%d %d mV", ch, r.mv[ch]);
    }
    Serial.println();
    noteLive(uploadBuffered());
    // Line readings up on the clock (:00, :15, :30, :45), like the simulator
    nextRead = (now / READ_INTERVAL_S + 1) * READ_INTERVAL_S;
    nextCheckin = now + CHECKIN_INTERVAL_S;
  } else if (liveUntil > now) {
    if (millis() - lastLiveMs >= LIVE_INTERVAL_MS) {
      lastLiveMs = millis();
      int16_t mv[NUM_CHANNELS];
      readProbes(mv);
      noteLive(postLive(mv));
    }
  } else if (now >= nextCheckin) {
    // Readings left over from a failed upload are retried here, once a minute
    noteLive(bufferedCount() ? uploadBuffered() : checkIn());
    nextCheckin = now + CHECKIN_INTERVAL_S;
    // Not during live mode, and not while readings are still in RAM: the
    // restart would lose them
    if (liveUntil <= now && !bufferedCount()) installOfferedUpdate();
  }

  delay(50);
}
