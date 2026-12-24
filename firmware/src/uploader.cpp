// Getting readings to the server: WiFi, NTP time, a RAM buffer that holds
// readings while the server or WiFi is down, and the HTTP posts themselves.
// The body format is documented in docs/esplants/PLAN.md (POST /api/telemetry).
#include <Arduino.h>
#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <WiFiManager.h>
#include <ArduinoJson.h>
#include <math.h>
#include "certs.h"
#include "display.h"
#include "ota.h"
#include "secrets.h"
#include "uploader.h"

static uint32_t lastContactTs = 0;  // when the server last answered
static uint32_t lastGotThroughMs = 0;  // millis() when anything last worked (or WiFi was joined)

// Watchdog for "on WiFi but nothing gets through": on the dev board's weak
// signal the hub sometimes stayed joined, answered pings, yet none of its own
// requests arrived, for a minute or more. Dropping and rejoining WiFi is the
// usual cure. Does nothing until afterMs has passed with nothing working.
void rejoinIfStuck(uint32_t afterMs) {
  if (millis() - lastGotThroughMs < afterMs) return;
  Serial.println("Nothing has got through for a while; rejoining WiFi");
  uint32_t started = millis();
  WiFi.disconnect();  // keeps the saved network
  for (int i = 0; i < 20 && WiFi.status() == WL_CONNECTED; i++) delay(100);
  WiFi.begin();  // join the saved network again
  for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) delay(500);
  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("WiFi rejoined in %u ms, IP %s, signal %d dBm\n", (unsigned)(millis() - started),
                  WiFi.localIP().toString().c_str(), WiFi.RSSI());
  } else {
    Serial.println("WiFi not back yet; it keeps trying by itself");
  }
  lastGotThroughMs = millis();  // give it the full wait again before the next try
}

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
  // On weak WiFi a single join attempt sometimes fails; one miss shouldn't
  // put the hub into setup for 5 minutes
  wm.setConnectRetries(3);
  wm.setConfigPortalTimeout(SETUP_TIMEOUT_S);
  wm.setAPCallback([](WiFiManager *) {
    Serial.println("Setup network open: on a phone, join WiFi \"" SETUP_AP_NAME "\"");
    Serial.println("A setup page should pop up; if not, browse to http://192.168.4.1");
    displayMessage("WiFi setup", "On your phone, join", SETUP_AP_NAME, "then open 192.168.4.1");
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
  // No WiFi power saving: the hub runs on a charger, and the radio napping
  // between beacons added ~200 ms per packet, enough on weak WiFi for
  // uploads to time out.
  WiFi.setSleep(false);
  Serial.printf("WiFi \"%s\" connected, IP %s, signal %d dBm\n", WiFi.SSID().c_str(),
                WiFi.localIP().toString().c_str(), WiFi.RSSI());
  lastGotThroughMs = millis();

  displayMessage("ESPlants", "Getting the time...");
  configTzTime(TIMEZONE, NTP_SERVER);
  Serial.println("Waiting for NTP time");
  // Internet time sometimes doesn't answer (a lost lookup or reply on weak
  // WiFi). The hub needs Garden Manager anyway, and every reply carries the
  // server's clock, so after 10 s it checks in every 10 s and sets the time
  // from whichever answers first. post() does the setting.
  uint32_t started = millis(), asked = 0;
  while (time(nullptr) < 1700000000) {  // anything before Nov 2023 means "not set yet"
    delay(500);
    if (millis() - started > 10000 && millis() - asked > 10000) {
      asked = millis();
      Serial.println("No internet time yet; asking Garden Manager");
      checkIn();
    }
    rejoinIfStuck(REJOIN_AT_START_S * 1000UL);
  }
  lastGotThroughMs = millis();  // internet time or Garden Manager answered
  Serial.println("Time set");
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

// The preferred address, then the optional backup (see secrets.example.h)
#ifndef SERVER_URL_BACKUP
#define SERVER_URL_BACKUP ""
#endif
static const char *const SERVERS[] = {SERVER_URL, SERVER_URL_BACKUP};
static int server = 0;  // the one in use

// HTTPS when the address is https:// (production), checked against the
// Let's Encrypt roots; plain HTTP for the dev server on the LAN. The hub key
// travels in a header, so it must never go to the internet unencrypted.
static WiFiClientSecure secureClient;
static WiFiClient plainClient;
// Kept between posts so live samples share one connection: opening a secure one
// takes seconds on weak WiFi. After a longer quiet spell it's opened afresh,
// because the server or router may have dropped the old one without a word.
static HTTPClient http;
static uint32_t lastPostMs = 0;
#define KEEP_CONNECTION_MS 10000

// The update offered in the last reply (ESP-026); version is empty if none
static struct {
  String version, md5;
  size_t size;
} offer;

// Posts one body to one address. Returns liveUntil from the reply, or -1 on any failure.
static long postTo(const char *url, const String &body) {
  if (WiFi.status() != WL_CONNECTED) return -1;
  const bool secure = strncmp(url, "https://", 8) == 0;
  if (secure) secureClient.setCACert(LETS_ENCRYPT_ROOTS);
  if (millis() - lastPostMs > KEEP_CONNECTION_MS) {
    secureClient.stop();
    plainClient.stop();
  }
  http.setTimeout(15000);
  http.begin(secure ? (WiFiClient &)secureClient : plainClient, String(url) + "/api/telemetry");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Hub-Key", HUB_KEY);
  int code = http.POST(body);
  // Any HTTP reply, even an error, proves the network works (for the watchdog)
  if (code > 0) lastGotThroughMs = millis();
  String reply = code > 0 ? http.getString() : http.errorToString(code);
  http.end();  // leaves the connection open if the server allows it
  lastPostMs = millis();
  if (code != 200) {
    Serial.printf("Upload to %s failed (%d): %s\n", url, code, reply.c_str());
    return -1;
  }
  lastGotThroughMs = millis();
  otaConfirm();  // this firmware can reach Garden Manager, so it's a keeper
  // Reply: { ok, now, inserted, skipped, liveUntil, name, plants: [{ name, pct, status, days }],
  //          update: { version, md5, size } }
  JsonDocument doc;
  if (deserializeJson(doc, reply)) return 0;
  if (time(nullptr) < 1700000000 && doc["now"].is<uint32_t>()) {
    timeval tv = {(time_t)doc["now"].as<uint32_t>(), 0};
    settimeofday(&tv, nullptr);
    Serial.println("Clock set from Garden Manager");
  }
  lastContactTs = time(nullptr);
  offer.version = doc["update"]["version"] | "";
  offer.md5 = doc["update"]["md5"] | "";
  offer.size = doc["update"]["size"] | 0;
  if (doc["plants"].is<JsonArray>()) {
    ScreenPlant list[NUM_CHANNELS];
    int n = 0;
    for (JsonObject p : doc["plants"].as<JsonArray>()) {
      if (n == NUM_CHANNELS) break;
      strlcpy(list[n].name, p["name"] | "", sizeof list[n].name);
      list[n].pct = p["pct"].isNull() ? -1 : constrain(p["pct"].as<int>(), 0, 100);
      String status = p["status"] | "";
      list[n].status = status == "Needs water"  ? STATUS_NEEDS_WATER
                       : status == "Water soon" ? STATUS_WATER_SOON
                       : status == "OK"         ? STATUS_OK
                                                : STATUS_NO_DATA;
      n++;
    }
    displaySetPlants(doc["name"] | HUB_ID, list, n);
  }
  return doc["liveUntil"] | 0L;
}

// Posts to the address in use and, if that fails, to the other one, which is
// then used until the next reading (uploadBuffered goes back to the first).
static long post(const String &body) {
  long liveUntil = postTo(SERVERS[server], body);
  if (liveUntil >= 0 || !*SERVERS[1]) return liveUntil;
  server = 1 - server;
  return postTo(SERVERS[server], body);
}

void installOfferedUpdate() {
  static uint32_t failedMs = 0;  // when a download last failed, 0 = it hasn't
  if (!offer.version.length() || offer.md5 == otaFailedMd5()) return;
  if (failedMs && millis() - failedMs < OTA_RETRY_S * 1000UL) return;
  Serial.printf("Update %s offered, %u bytes\n", offer.version.c_str(), (unsigned)offer.size);
  displayMessage("Updating", ("to version " + offer.version).c_str(), "Takes a few minutes.", "Don't unplug me!");

  // Same server and certificate check as the readings
  const char *url = SERVERS[server];
  const bool secure = strncmp(url, "https://", 8) == 0;
  if (secure) secureClient.setCACert(LETS_ENCRYPT_ROOTS);
  http.useHTTP10(true);  // HTTP 1.0 can't send a file in "chunks", which otaInstall doesn't unpack
  http.setTimeout(15000);
  http.begin(secure ? (WiFiClient &)secureClient : plainClient, String(url) + "/api/firmware/" HUB_ID);
  http.addHeader("X-Hub-Key", HUB_KEY);
  bool installed = otaInstall(http, offer.md5, offer.size);
  http.end();
  http.useHTTP10(false);
  secureClient.stop();  // a half-read download must not be reused for the next post
  plainClient.stop();
  if (installed) {
    Serial.println("Update installed; restarting into it");
    ESP.restart();
  }
  failedMs = millis() | 1;       // | 1: never 0
  lastGotThroughMs = millis();  // the download took a while; no need to rejoin WiFi for that
  displayMessageEnd();
}

uint32_t lastContact() { return lastContactTs; }

static String header() {
  String s = "{\"hubId\":\"" HUB_ID "\",\"firmware\":\"" FIRMWARE_VERSION "\",";
  // Tells the Hubs page that an update didn't work and this is the old version
  if (otaFailedMd5().length()) s += "\"failedUpdate\":\"" + otaFailedMd5() + "\",";
  return s;
}

long uploadBuffered() {
  if (bufCount == 0) return checkIn();
  server = 0;  // every 15 minutes, see if the preferred address works (again)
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
