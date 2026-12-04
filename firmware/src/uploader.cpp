// Getting readings to the server: WiFi, NTP time, a RAM buffer that holds
// readings while the server or WiFi is down, and the HTTP posts themselves.
// The body format is documented in docs/esplants/PLAN.md (POST /api/telemetry).
#include <Arduino.h>
#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiManager.h>
#include <math.h>
#include "secrets.h"
#include "uploader.h"

// Ring buffer: when it is full the oldest reading is overwritten, so a long
// outage loses the start of the gap rather than the most recent readings.
static Reading buffer[BUFFER_SIZE];
static int bufStart = 0, bufCount = 0;

void bufferReading(const Reading &r) {
  buffer[(bufStart + bufCount) % BUFFER_SIZE] = r;
  if (bufCount < BUFFER_SIZE) bufCount++;
  else bufStart = (bufStart + 1) % BUFFER_SIZE;
}

int bufferedCount() { return bufCount; }

// Joins the saved WiFi, or opens the setup network so someone can pick one
// from their phone. The password is saved on the chip (not in the code), so
// it survives reflashing and power cuts.
static void connectWiFi() {
  WiFiManager wm;
  wm.setTitle("ESPlants hub setup");
  std::vector<const char *> menu = {"wifi"};  // just the WiFi page, none of the extras
  wm.setMenu(menu);
  wm.setConnectTimeout(30);
  wm.setConfigPortalTimeout(SETUP_TIMEOUT_S);
  wm.setAPCallback([](WiFiManager *) {
    Serial.println("Setup network open: on a phone, join WiFi \"" SETUP_AP_NAME "\"");
    Serial.println("A setup page should pop up; if not, browse to http://192.168.4.1");
  });

  pinMode(SETUP_BUTTON_PIN, INPUT_PULLUP);
  bool forced = digitalRead(SETUP_BUTTON_PIN) == LOW;  // button held at power-up
  Serial.println(forced ? "Button held: opening WiFi setup" : "Connecting to the saved WiFi...");
  bool ok = forced ? wm.startConfigPortal(SETUP_AP_NAME) : wm.autoConnect(SETUP_AP_NAME);
  if (!ok) {
    // Nobody finished setup in time: restart and try the saved WiFi again
    Serial.println("WiFi setup timed out, restarting");
    ESP.restart();
  }
}

void uploaderBegin() {
  connectWiFi();
  WiFi.setAutoReconnect(true);  // the core reconnects by itself after a dropout
  Serial.printf("WiFi \"%s\" connected, IP %s, signal %d dBm\n", WiFi.SSID().c_str(),
                WiFi.localIP().toString().c_str(), WiFi.RSSI());

  configTzTime(TIMEZONE, NTP_SERVER);
  Serial.print("Waiting for NTP time");
  uint32_t started = millis();
  bool fallback = false;
  while (time(nullptr) < 1700000000) {  // anything before Nov 2023 means "not set yet"
    delay(500);
    Serial.print('.');
    if (!fallback && millis() - started > 20000) {
      // Diagnose, then try time servers by IP address in case looking up
      // pool.ntp.org (DNS) is what's failing.
      IPAddress ip;
      bool dnsOk = WiFi.hostByName(NTP_SERVER, ip);
      Serial.printf("\nNo time after 20 s. gateway %s, DNS %s, %s -> %s\n", WiFi.gatewayIP().toString().c_str(),
                    WiFi.dnsIP(0).toString().c_str(), NTP_SERVER, dnsOk ? ip.toString().c_str() : "lookup failed");
      Serial.print("Trying time servers by IP");
      static String gateway = WiFi.gatewayIP().toString();  // static: SNTP keeps the pointer
      configTzTime(TIMEZONE, "216.239.35.0", "162.159.200.1", gateway.c_str());
      fallback = true;
    }
  }
  Serial.println(" ok");
}

static const char *resetReason() {
  switch (esp_reset_reason()) {
    case ESP_RST_POWERON: return "POWERON";
    case ESP_RST_SW: return "SOFTWARE";
    case ESP_RST_PANIC: return "PANIC";
    case ESP_RST_INT_WDT:
    case ESP_RST_TASK_WDT:
    case ESP_RST_WDT: return "WATCHDOG";
    case ESP_RST_BROWNOUT: return "BROWNOUT";
    case ESP_RST_DEEPSLEEP: return "DEEPSLEEP";
    case ESP_RST_EXT: return "EXTERNAL";
    default: return "OTHER";
  }
}

// Appends "moisture":[{"ch":0,"mv":2140},...] skipping channels with no reading.
static void appendMoisture(String &s, const int16_t *mv) {
  s += "\"moisture\":[";
  bool first = true;
  for (int ch = 0; ch < NUM_CHANNELS; ch++) {
    if (mv[ch] < 0) continue;
    if (!first) s += ',';
    first = false;
    s += "{\"ch\":" + String(ch) + ",\"mv\":" + String(mv[ch]) + "}";
  }
  s += ']';
}

static void appendNumber(String &s, const char *key, float v, int decimals) {
  if (isnan(v)) return;  // a failed sensor is simply left out
  s += ",\"" + String(key) + "\":" + String(v, decimals);
}

// Posts one body. Returns liveUntil from the reply, or -1 on any failure.
static long post(const String &body) {
  if (WiFi.status() != WL_CONNECTED) return -1;
  HTTPClient http;
  http.setTimeout(10000);
  http.begin(SERVER_URL "/api/telemetry");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Hub-Key", HUB_KEY);
  int code = http.POST(body);
  String reply = code > 0 ? http.getString() : http.errorToString(code);
  http.end();
  if (code != 200) {
    Serial.printf("Upload failed (%d): %s\n", code, reply.c_str());
    return -1;
  }
  // The reply is tiny ({ok, inserted, skipped, liveUntil}), so a JSON library
  // isn't worth adding just to pull out one number.
  int i = reply.indexOf("\"liveUntil\":");
  return i < 0 ? 0 : reply.substring(i + 12).toInt();
}

static String header() {
  return "{\"hubId\":\"" HUB_ID "\",\"firmware\":\"" FIRMWARE_VERSION "\",";
}

long uploadBuffered() {
  if (bufCount == 0) return checkIn();
  String body = header();
  body.reserve(bufCount * (NUM_CHANNELS * 20 + 70) + 200);
  body += "\"readings\":[";
  for (int i = 0; i < bufCount; i++) {
    const Reading &r = buffer[(bufStart + i) % BUFFER_SIZE];
    if (i) body += ',';
    body += "{\"ts\":" + String(r.ts);
    appendNumber(body, "lux", r.lux, 1);
    appendNumber(body, "tempC", r.tempC, 1);
    appendNumber(body, "rh", r.rh, 1);
    body += ',';
    appendMoisture(body, r.mv);
    body += '}';
  }
  body += "],\"system\":{\"rssi\":" + String(WiFi.RSSI()) +
          ",\"uptimeS\":" + String(millis() / 1000) +
          ",\"freeHeap\":" + String(ESP.getFreeHeap()) +
          ",\"buffered\":" + String(bufCount) +
          ",\"resetReason\":\"" + resetReason() + "\"}}";
  long liveUntil = post(body);
  if (liveUntil >= 0) {
    Serial.printf("Uploaded %d reading(s)\n", bufCount);
    bufCount = 0;
    bufStart = 0;
  }
  return liveUntil;
}

long checkIn() { return post(header() + "\"readings\":[]}"); }

long postLive(const int16_t *mv) {
  String body = header() + "\"live\":true,\"readings\":[{\"ts\":" + String((uint32_t)time(nullptr)) + ",";
  appendMoisture(body, mv);
  body += "}]}";
  return post(body);
}
