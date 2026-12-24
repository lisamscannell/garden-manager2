// The hub's 128x64 OLED. Layout of a plant page:
//
//   Landing    1/2        now ▂▄▆█    status line: room, page, last upload, WiFi
//   ──────────────────────────────
//   ▓Pothos▓▓▓   [███·······]  31%    needs water: name shown inverted
//    ZZ Plant    [█████·····]  48%
//    Calathea    [████████··]  81%
//    Monstera    [··········]   --    no reading or not calibrated yet
//
// The screen starts (and wakes) on the home page; a press switches between it
// and the hub page, and holding the button switches to the plants and back.
// Neither has a page number:
//
//   Landing               now ▂▄▆█       Landing               now ▂▄▆█
//   ──────────────────────────────       ──────────────────────────────
//   Light      659  (large type)         Hub                      hub-2
//   Hum        35%                       Firmware                 0.1.0
//   Temp      73°F                       Running for                 3h
//                                        IP               192.168.0.155
//   home: read from the sensors          WiFi                   -74 dBm
//   each time it opens
//
// It runs on the Adafruit SSD1306 library; with MIRROR_SCREEN every new frame
// is also printed to serial so it can be checked without a display attached.
#include <Adafruit_SSD1306.h>
#include <WiFi.h>
#include <Wire.h>
#include <math.h>
#include <time.h>
#include "config.h"
#include "display.h"
#include "sensors.h"

static Adafruit_SSD1306 oled(128, 64, &Wire, -1);
static bool present = false;  // is a display actually connected?

static ScreenPlant plants[NUM_CHANNELS];
static int plantCount = 0;
static char hubName[17] = HUB_ID;
static bool showingMessage = true;  // startup/setup message instead of plant pages

static bool screenOn = true;
static uint32_t onSinceMs = 0, drawnMs = 0;
static int page = 0;        // which page of plants
static bool info = false;     // showing the home or hub page instead of the plants
static bool hubPage = false;  // within those: the hub page instead of home
static bool buttonUp = true, holdHandled = false;
static uint32_t buttonChangedMs = 0;
static float infoLux = NAN, infoTempC = NAN, infoRh = NAN;  // read when the info page opens

static const int ROWS = 4;

static int plantPages() { return max(1, (plantCount + ROWS - 1) / ROWS); }
static void openInfo();
static bool onInfoPage() { return info; }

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
  // Padding line first: after a quiet spell (screen off) the first bytes on
  // the USB serial link sometimes arrive garbled, so let that hit the padding
  Serial.println("\n                                ");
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
  onSinceMs = millis();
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

void displayMessageEnd() {
  showingMessage = false;
  onSinceMs = millis();
  openInfo();
  drawnMs = 0;  // redraw now
}

void displaySetPlants(const char *name, const ScreenPlant *list, int count) {
  strlcpy(hubName, name, sizeof hubName);
  plantCount = min(count, NUM_CHANNELS);
  for (int i = 0; i < plantCount; i++) plants[i] = list[i];
  // First time: the info page takes over from the startup message
  if (showingMessage) displayMessageEnd();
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

// Fits a name in `max` characters, ending a longer one with "." (out holds 22)
static void fitName(char *out, const char *name, int max) {
  if ((int)strlen(name) <= max) strlcpy(out, name, 22);
  else snprintf(out, max + 1, "%.*s.", max - 1, name);
}

// One "label .... value" line
static void infoLine(int y, const char *label, const char *value) {
  oled.setCursor(0, y);
  oled.print(label);
  printRight(128, y, value);
}

// One home page line in large type: label on the left, value on the right.
// A large line holds 10 characters, hence the short labels.
static void bigLine(int y, const char *label, const char *value) {
  oled.setTextSize(2);
  oled.setCursor(0, y);
  oled.print(label);
  oled.setCursor(128 - 12 * strlen(value), y);
  oled.print(value);
  oled.setTextSize(1);
}

// Home: the air where the plants are
static void drawHome() {
  char text[12];
  if (isnan(infoLux)) strcpy(text, "--");
  else if (infoLux >= 10000) snprintf(text, sizeof text, "%.0fk", infoLux / 1000);  // sunlight; keep it to 4 characters
  else snprintf(text, sizeof text, "%.0f", infoLux);
  bigLine(14, "Light", text);
  if (isnan(infoRh)) strcpy(text, "--");
  else snprintf(text, sizeof text, "%.0f%%", infoRh);
  bigLine(31, "Hum", text);
  // Garden Manager shows °F (ESP-009); 248 is ° in the display's font
  if (isnan(infoTempC)) strcpy(text, "--");
  else snprintf(text, sizeof text, "%.0f%cF", infoTempC * 9 / 5 + 32, 248);
  bigLine(48, "Temp", text);
}

// The hub page: which hub this is and how it's doing
static void drawHub() {
  char text[22];
  infoLine(14, "Hub", HUB_ID);
  infoLine(24, "Firmware", FIRMWARE_VERSION);
  uint32_t up = millis() / 1000;
  if (up < 3600) snprintf(text, sizeof text, "%um", (unsigned)(up / 60));
  else if (up < 2 * 86400) snprintf(text, sizeof text, "%uh %um", (unsigned)(up / 3600), (unsigned)(up / 60 % 60));
  else snprintf(text, sizeof text, "%ud", (unsigned)(up / 86400));
  infoLine(34, "Running for", text);
  bool online = WiFi.status() == WL_CONNECTED;
  infoLine(44, "IP", online ? WiFi.localIP().toString().c_str() : "--");
  if (online) snprintf(text, sizeof text, "%d dBm", WiFi.RSSI());
  infoLine(54, "WiFi", online ? text : "not connected");
}

static void drawPage(uint32_t lastContact) {
  oled.clearDisplay();
  oled.setTextSize(1);
  oled.setTextColor(SSD1306_WHITE);

  // Status line: room name, page n/m (plant pages only), last upload, WiFi
  char text[22];
  uint32_t ago = lastContact ? time(nullptr) - lastContact : 0;
  if (!lastContact || WiFi.status() != WL_CONNECTED || ago > 180) strcpy(text, "offline");
  else if (ago < 60) strcpy(text, "now");
  else snprintf(text, sizeof text, "%um", (unsigned)(ago / 60));  // check-ins are every minute, so never hours
  int ageX = 113 - 6 * strlen(text);
  printRight(113, 0, text);
  drawWifi(117);
  oled.drawFastHLine(0, 10, 128, SSD1306_WHITE);

  int pages = plantPages();
  bool numbered = pages > 1 && !onInfoPage();
  if (numbered) {
    snprintf(text, sizeof text, "%d/%d", page + 1, pages);
    oled.setCursor(60, 0);
    oled.print(text);
  }
  // The name gets the room up to the page number, or up to the upload age
  fitName(text, hubName, numbered ? 9 : (ageX - 4) / 6);
  oled.setCursor(0, 0);
  oled.print(text);

  if (onInfoPage()) {
    if (hubPage) drawHub();
    else drawHome();
    return;
  }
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
    fitName(text, p.name, 11);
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

// The button as events: a short press (on release) or a hold (as soon as it
// has been down BUTTON_HOLD_MS, so the screen changes without letting go)
enum ButtonEvent { NONE, PRESS, HOLD };
static ButtonEvent readButton(uint32_t ms) {
  bool up = digitalRead(SETUP_BUTTON_PIN) == HIGH;
  if (up != buttonUp && ms - buttonChangedMs > 40) {  // 40 ms debounce
    buttonUp = up;
    buttonChangedMs = ms;
    if (!up) holdHandled = false;
    else if (!holdHandled) return PRESS;
  }
  if (!buttonUp && !holdHandled && ms - buttonChangedMs >= BUTTON_HOLD_MS) {
    holdHandled = true;
    return HOLD;
  }
  return NONE;
}

// Opens the home page, with fresh air readings
static void openInfo() {
  info = true;
  hubPage = false;
  infoLux = readLight();
  if (infoLux < 0) infoLux = NAN;
  if (!readTempRH(infoTempC, infoRh)) infoTempC = infoRh = NAN;
}

void displayLoop(uint32_t lastContact) {
  uint32_t ms = millis();
  ButtonEvent event = readButton(ms);
  if (showingMessage) return;

  if (event != NONE) {
    if (!screenOn) {
      // Waking: a press shows home, a hold the plants from page 1
      power(true);
      page = 0;
      if (event == PRESS) openInfo();
      else info = false;
    } else if (event == HOLD) {
      if (info) info = false;
      else openInfo();
    } else if (info) {
      if (hubPage) openInfo();  // back to home
      else hubPage = true;
    } else {
      page = (page + 1) % plantPages();  // next page of plants, back to 1 after the last
    }
    onSinceMs = ms;
    drawnMs = 0;
  }
  if (!screenOn) return;
  if (ms - onSinceMs > SCREEN_ON_S * 1000UL) {
    power(false);
    return;
  }
  page %= plantPages();  // in case plants were removed
  if (!drawnMs || ms - drawnMs >= 1000) {  // once a second, for the "now/3m" age
    drawPage(lastContact);
    show();
    drawnMs = ms ? ms : 1;
  }
}
