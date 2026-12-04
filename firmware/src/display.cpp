// The hub's 128x64 OLED. Layout of a plant page:
//
//   Landing    1/2        now ▂▄▆█    status line: room, page, last upload, WiFi
//   ──────────────────────────────
//   ▓Pothos▓▓▓   [███·······]  31%    needs water: name shown inverted
//    ZZ Plant    [█████·····]  48%
//    Calathea    [████████··]  81%
//    Monstera    [··········]   --    no reading or not calibrated yet
//
// It runs on the Adafruit SSD1306 library; with MIRROR_SCREEN every new frame
// is also printed to serial so it can be checked without a display attached.
#include <Adafruit_SSD1306.h>
#include <WiFi.h>
#include <Wire.h>
#include <time.h>
#include "config.h"
#include "display.h"

static Adafruit_SSD1306 oled(128, 64, &Wire, -1);
static bool present = false;  // is a display actually connected?

static ScreenPlant plants[NUM_CHANNELS];
static int plantCount = 0;
static char hubName[17] = HUB_ID;
static bool showingMessage = true;  // startup/setup message instead of plant pages

static bool screenOn = true;
static uint32_t onSinceMs = 0, pageSinceMs = 0, drawnMs = 0;
static int page = 0;
static bool buttonUp = true;
static uint32_t buttonChangedMs = 0;

static const int ROWS = 4;

static void power(bool on) {
  screenOn = on;
  if (present) oled.ssd1306_command(on ? SSD1306_DISPLAYON : SSD1306_DISPLAYOFF);
#if MIRROR_SCREEN
  if (!on) Serial.println("FRAME off");
#endif
}

// Sends the frame to the display (and to serial when mirroring, if it changed)
static void show() {
  if (present) oled.display();
#if MIRROR_SCREEN
  static uint32_t lastHash = 0;
  const uint8_t *buf = oled.getBuffer();
  uint32_t hash = 2166136261u;  // FNV-1a, to skip printing unchanged frames
  for (int i = 0; i < 1024; i++) hash = (hash ^ buf[i]) * 16777619u;
  if (hash == lastHash) return;
  lastHash = hash;
  static const char hex[] = "0123456789abcdef";
  char line[2048 + 1];
  for (int i = 0; i < 1024; i++) {
    line[2 * i] = hex[buf[i] >> 4];
    line[2 * i + 1] = hex[buf[i] & 15];
  }
  line[2048] = 0;
  Serial.print("FRAME ");
  Serial.println(line);
#endif
}

void displayBegin() {
  pinMode(SETUP_BUTTON_PIN, INPUT_PULLUP);
  Wire.begin();
  Wire.beginTransmission(OLED_ADDRESS);
  present = Wire.endTransmission() == 0;
  Serial.println(present ? "OLED found" : "No OLED found; the screen is only mirrored to serial");
  if (!oled.begin(SSD1306_SWITCHCAPVCC, OLED_ADDRESS, true, false)) Serial.println("OLED: out of memory");
  oled.cp437(true);
  oled.setTextWrap(false);
  onSinceMs = pageSinceMs = millis();
}

void displayMessage(const char *title, const char *line1, const char *line2, const char *line3) {
  showingMessage = true;
  if (!screenOn) power(true);
  oled.clearDisplay();
  oled.setTextColor(SSD1306_WHITE);
  oled.setTextSize(2);
  oled.setCursor(0, 0);
  oled.print(title);
  oled.setTextSize(1);
  const char *lines[] = {line1, line2, line3};
  for (int i = 0; i < 3; i++) {
    oled.setCursor(0, 26 + i * 12);
    oled.print(lines[i]);
  }
  show();
}

void displaySetPlants(const char *name, const ScreenPlant *list, int count) {
  strlcpy(hubName, name, sizeof hubName);
  plantCount = min(count, NUM_CHANNELS);
  for (int i = 0; i < plantCount; i++) plants[i] = list[i];
  if (showingMessage) {
    // First time: the plant pages take over from the startup message
    showingMessage = false;
    onSinceMs = pageSinceMs = millis();
  }
  drawnMs = 0;  // redraw now
}

// Right-aligned text ending at x
static void printRight(int x, int y, const char *text) {
  oled.setCursor(x - 6 * strlen(text), y);
  oled.print(text);
}

// Four rising bars filled by signal strength; unfilled ones are flat dashes
static void drawWifi(int x) {
  int bars = 0;
  if (WiFi.status() == WL_CONNECTED) {
    int rssi = WiFi.RSSI();
    bars = rssi > -60 ? 4 : rssi > -67 ? 3 : rssi > -75 ? 2 : 1;
  }
  for (int i = 0; i < 4; i++) {
    int h = i < bars ? 3 + 2 * i : 1;
    oled.fillRect(x + i * 3, 9 - h, 2, h, SSD1306_WHITE);
  }
}

// Fits a plant name in 11 characters, ending a longer one with "."
static void fitName(char *out, const char *name) {
  if (strlen(name) <= 11) strcpy(out, name);
  else snprintf(out, 12, "%.10s.", name);
}

static void drawPage(uint32_t lastContact) {
  oled.clearDisplay();
  oled.setTextSize(1);
  oled.setTextColor(SSD1306_WHITE);

  // Status line
  char text[22];
  snprintf(text, sizeof text, "%.9s", hubName);
  oled.setCursor(0, 0);
  oled.print(text);
  int pages = max(1, (plantCount + ROWS - 1) / ROWS);
  if (pages > 1) {
    snprintf(text, sizeof text, "%d/%d", page + 1, pages);
    oled.setCursor(60, 0);
    oled.print(text);
  }
  uint32_t ago = lastContact ? time(nullptr) - lastContact : 0;
  if (!lastContact || WiFi.status() != WL_CONNECTED || ago > 180) strcpy(text, "offline");
  else if (ago < 60) strcpy(text, "now");
  else snprintf(text, sizeof text, "%um", (unsigned)(ago / 60));  // check-ins are every minute, so never hours
  printRight(113, 0, text);
  drawWifi(117);
  oled.drawFastHLine(0, 10, 128, SSD1306_WHITE);

  if (plantCount == 0) {
    const char *lines[3] = {"Waiting for", "Garden Manager...", ""};
    if (lastContact) {
      lines[0] = "No plants yet.";
      lines[1] = "Assign this hub's";
      lines[2] = "probes on Hubs page.";
    }
    for (int i = 0; i < 3; i++) {
      oled.setCursor(0, 18 + i * 12);
      oled.print(lines[i]);
    }
    return;
  }

  for (int r = 0; r < ROWS; r++) {
    int i = page * ROWS + r;
    if (i >= plantCount) break;
    const ScreenPlant &p = plants[i];
    int y = 15 + r * 13;
    fitName(text, p.name);
    if (p.status == STATUS_NEEDS_WATER) {
      oled.fillRect(0, y - 2, 69, 11, SSD1306_WHITE);
      oled.setTextColor(SSD1306_BLACK);
    }
    oled.setCursor(2, y);
    oled.print(text);
    oled.setTextColor(SSD1306_WHITE);
    oled.drawRect(71, y, 31, 7, SSD1306_WHITE);
    if (p.pct >= 0) {
      oled.fillRect(73, y + 2, 27 * p.pct / 100, 3, SSD1306_WHITE);
      snprintf(text, sizeof text, "%d%%", p.pct);
    } else {
      strcpy(text, "--");
    }
    printRight(128, y, text);
  }
}

void displayLoop(uint32_t lastContact) {
  uint32_t ms = millis();
  bool pressed = false;
  bool up = digitalRead(SETUP_BUTTON_PIN) == HIGH;
  if (up != buttonUp && ms - buttonChangedMs > 40) {  // 40 ms debounce
    buttonUp = up;
    buttonChangedMs = ms;
    pressed = !up;
  }
  if (showingMessage) return;

  int pages = max(1, (plantCount + ROWS - 1) / ROWS);
  if (pressed) {
    // First press wakes the screen on page 1; later presses turn the page
    if (screenOn) page = (page + 1) % pages;
    else {
      page = 0;
      power(true);
    }
    onSinceMs = pageSinceMs = ms;
    drawnMs = 0;
  }
  if (!screenOn) return;
  if (ms - onSinceMs > SCREEN_ON_S * 1000UL) {
    power(false);
    return;
  }
  if (ms - pageSinceMs > SCREEN_PAGE_S * 1000UL) {
    page = (page + 1) % pages;
    pageSinceMs = ms;
    drawnMs = 0;
  }
  page %= pages;  // in case plants were removed
  if (!drawnMs || ms - drawnMs >= 1000) {  // once a second, for the "now/3m" age
    drawPage(lastContact);
    show();
    drawnMs = ms ? ms : 1;
  }
}
