// Getting readings to the server: WiFi, NTP time, a RAM buffer that holds
// readings while the server or WiFi is down, and the HTTP posts themselves.
// The body format is documented in docs/esplants/PLAN.md (POST /api/telemetry).
#include <Arduino.h>
#include <HTTPClient.h>
#include <WiFi.h>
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

void uploaderBegin() {
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);  // the core reconnects by itself after a dropout
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.printf("Connecting to WiFi \"%s\"", WIFI_SSID);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print('.');
  }
  Serial.printf("\nWiFi connected, IP %s, signal %d dBm\n", WiFi.localIP().toString().c_str(), WiFi.RSSI());

  configTzTime(TIMEZONE, NTP_SERVER);
  Serial.print("Waiting for NTP time");
  while (time(nullptr) < 1700000000) {  // anything before Nov 2023 means "not set yet"
    delay(500);
    Serial.print('.');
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
