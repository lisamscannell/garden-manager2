#pragma once
// Settings that are safe to commit. WiFi and the hub key live in secrets.h.

// This hub's ID. It never changes when the hub is renamed in the app, and each
// board needs its own. The Node simulator uses hub-1, so the dev board is hub-2.
#define HUB_ID "hub-2"
// Raise this for every build you publish: a hub only installs a higher one.
#define FIRMWARE_VERSION "0.2.1"

// 1 = made-up readings (no sensors needed), 0 = the real mux and I2C sensors.
#define SIMULATE 0
#define NUM_CHANNELS 16

// How often a full reading is taken and uploaded. 15 minutes in real use;
// shorten it while testing so you don't wait a quarter hour for each one.
#define READ_INTERVAL_S (15 * 60)
// Between readings the hub checks in this often, so it hears about live mode
// (started from the app's Calibrate or Live Probe page) within a minute.
#define CHECKIN_INTERVAL_S 60
// How often a live-mode sample is sent.
#define LIVE_INTERVAL_MS 2000

// On WiFi but nothing getting through for this long: drop and rejoin WiFi.
// Shorter at startup, when the hub is waiting for the time and has nothing
// else to do; while running, check-ins come every minute, so 3 missed.
#define REJOIN_AT_START_S 30
#define REJOIN_RUNNING_S (3 * 60)

// Updates over WiFi (ota.cpp). A new version that hasn't reached Garden Manager
// this long after starting is given up on, and the hub goes back to the old one.
#define OTA_CONFIRM_S (10 * 60)
// After a download that failed, wait this long before trying it again.
#define OTA_RETRY_S (15 * 60)

// Readings kept in RAM while the server can't be reached. 96 = 24 hours at
// 15 minutes. Oldest are dropped first. They are lost if the power goes out.
#define BUFFER_SIZE 96

// WiFi setup: with no saved WiFi (or the saved one can't be reached) the hub
// opens its own open network with this name; joining it from a phone shows a
// page to pick the home WiFi. Holding the wake button while plugging the hub
// in opens it on purpose, e.g. after a new router.
#define SETUP_AP_NAME "ESPlants-" HUB_ID
#define SETUP_BUTTON_PIN 33
// How long the setup network stays up before the hub tries the saved WiFi
// again, so after a power cut it doesn't sit in setup while the router boots.
#define SETUP_TIMEOUT_S 300

// The 0.96" SSD1306 OLED on I2C (SDA 21, SCL 22). It turns off after
// SCREEN_ON_S without a button press, to prevent burn-in. The button
// (SETUP_BUTTON_PIN): a press wakes it on the home page, then switches
// between home and the hub page, or shows the next page of plants; holding it
// for BUTTON_HOLD_MS switches between those info pages and the plants.
#define OLED_ADDRESS 0x3C
#define SCREEN_ON_S 30
#define BUTTON_HOLD_MS 700
// 1 = also print every screen to serial as FRAME <hex>, so it can be seen
// without a display attached (open tools/oled-viewer.html in Chrome to watch it)
#define MIRROR_SCREEN SIMULATE

// Michigan time, so simulated daylight lines up with the real day.
// Timestamps sent to the server are always UTC Unix seconds.
#define TIMEZONE "EST5EDT,M3.2.0,M11.1.0"
#define NTP_SERVER "pool.ntp.org"  // backed up by the server's clock (see uploaderBegin)
