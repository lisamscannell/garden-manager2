// Bench test for the mux and soil probes, no WiFi. Flash with:
//   pio run -e probe_test -t upload
// The screen lists all 16 channels in mV ("--" = no probe). Dip a dry probe in
// water: "ok" appears once its reading has dropped and stayed down. Plugging a
// probe in starts that channel over. Serial shows every raw reading.
#include <Adafruit_SSD1306.h>
#include <Arduino.h>
#include <Wire.h>
#include "config.h"
#include "sensors.h"

static const int DIP_MV = 800;   // dry to water is about 1700 mV on a good probe
static const int DIP_SCANS = 3;  // in a row, so the fade after unplugging doesn't count

static Adafruit_SSD1306 oled(128, 64, &Wire, -1);
static int last[NUM_CHANNELS], driest[NUM_CHANNELS], lowScans[NUM_CHANNELS];
static bool ok[NUM_CHANNELS];

void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.println("\nESPlants probe test");
  sensorsBegin();
  Wire.begin();
  if (!oled.begin(SSD1306_SWITCHCAPVCC, OLED_ADDRESS, true, false)) Serial.println("OLED: out of memory");
  oled.setTextColor(SSD1306_WHITE);
  oled.setTextWrap(false);
  for (int &mv : last) mv = -1;
}

void loop() {
  oled.clearDisplay();
  Serial.println();
  for (int ch = 0; ch < NUM_CHANNELS; ch++) {
    int mv = readMoisture(ch);  // prints the raw reading (PROBE_DEBUG)
    if (mv >= 0 && last[ch] < 0) {
      driest[ch] = lowScans[ch] = 0;
      ok[ch] = false;
    }
    last[ch] = mv;
    if (mv >= 0) {
      driest[ch] = max(driest[ch], mv);
      lowScans[ch] = mv < driest[ch] - DIP_MV ? lowScans[ch] + 1 : 0;
      if (lowScans[ch] == DIP_SCANS) {
        ok[ch] = true;
        Serial.printf("*** C%d ok: %d mV dry, %d mV wet\n", ch, driest[ch], mv);
      }
    }
    char text[12];
    if (mv < 0) snprintf(text, sizeof text, "%2d   -- %s", ch, ok[ch] ? "ok" : "");
    else snprintf(text, sizeof text, "%2d %4d %s", ch, mv, ok[ch] ? "ok" : "");
    oled.setCursor(ch / 8 * 66, ch % 8 * 8);
    oled.print(text);
  }
  oled.display();
}
