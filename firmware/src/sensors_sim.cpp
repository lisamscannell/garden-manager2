// Simulated sensors: the same model as scripts/simulate-hub.js, so the real
// board can be tested end to end before the probes and sensors arrive.
// Each probe dries at its own rate and gets "watered" back to 90-95% when it
// falls below its threshold. Moisture is reported as raw millivolts through a
// per-probe dry/wet pair, so the server's calibration math does real work.
#include "config.h"
#if SIMULATE

#include <Arduino.h>
#include <math.h>
#include <time.h>
#include "sensors.h"

static const int SIM_PROBES = 8;  // channels 8-15 have no probe, like an unused mux input

struct Probe {
  int dryMv, wetMv;
  float k;          // drying constant per day (bigger = thirstier)
  float threshold;  // waters when moisture falls below this %
  float pct;
  time_t lastTs;
};
static Probe probes[SIM_PROBES];

static float rnd(float lo, float hi) { return lo + (hi - lo) * (esp_random() / 4294967295.0f); }

static float localHour() {
  time_t now = time(nullptr);
  struct tm t;
  localtime_r(&now, &t);
  return t.tm_hour + t.tm_min / 60.0f;
}

void sensorsBegin() {
  for (Probe &p : probes) {
    p.dryMv = 2600 + (int)rnd(-150, 150);
    p.wetMv = 1200 + (int)rnd(-150, 150);
    p.k = rnd(0.08, 0.35);
    p.threshold = rnd(25, 40);
    p.pct = rnd(40, 90);
    p.lastTs = 0;
  }
}

int readMoisture(int ch) {
  if (ch < 0 || ch >= SIM_PROBES) return -1;
  if (esp_random() % 100 == 0) return -1;  // ~1% of reads fail, like a loose wire
  Probe &p = probes[ch];
  time_t now = time(nullptr);
  if (p.lastTs) {
    // Exponential drying toward ~3% (a pot never reads perfectly bone dry)
    p.pct = 3 + (p.pct - 3) * expf(-p.k * (now - p.lastTs) / 86400.0f);
  }
  p.lastTs = now;
  float h = localHour();
  if (p.pct < p.threshold && h >= 8 && h <= 21) p.pct = rnd(90, 95);
  return (int)(p.wetMv + (p.dryMv - p.wetMv) * (1 - p.pct / 100) + rnd(-15, 15));
}

float readLight() {
  // Winter daylight ~7:30-17:00, peaking early afternoon, with passing clouds
  float h = localHour();
  if (h <= 7.5f || h >= 17) return rnd(0, 3);
  float cloud = rnd(0, 1) < 0.1f ? rnd(0.3, 0.7) : 1;
  return 900 * sinf(PI * (h - 7.5f) / 9.5f) * cloud;
}

bool readTempRH(float &tempC, float &rh) {
  float daily = cosf(2 * PI * (localHour() - 15) / 24);  // +1 at 3 pm, -1 at 3 am
  tempC = 21 + 2 * daily + rnd(-0.3, 0.3);
  rh = 42.5f - 7.5f * daily + rnd(-1, 1);  // humidity moves opposite to temperature
  return true;
}

#endif
