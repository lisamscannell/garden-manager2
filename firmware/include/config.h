#pragma once
// Settings that are safe to commit. WiFi and the hub key live in secrets.h.

// This hub's ID. It never changes when the hub is renamed in the app, and each
// board needs its own. The Node simulator uses hub-1, so the dev board is hub-2.
#define HUB_ID "hub-2"
#define FIRMWARE_VERSION "0.1.0"

// 1 = made-up readings (no sensors needed), 0 = the real mux and I2C sensors.
#define SIMULATE 1
#define NUM_CHANNELS 16

// How often a full reading is taken and uploaded. 15 minutes in real use;
// shorten it while testing so you don't wait a quarter hour for each one.
#define READ_INTERVAL_S (15 * 60)
// Between readings the hub checks in this often, so it hears about live mode
// (started from the app's Calibrate or Live Probe page) within a minute.
#define CHECKIN_INTERVAL_S 60
// How often a live-mode sample is sent.
#define LIVE_INTERVAL_MS 2000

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

// Michigan time, so simulated daylight lines up with the real day.
// Timestamps sent to the server are always UTC Unix seconds.
#define TIMEZONE "EST5EDT,M3.2.0,M11.1.0"
#define NTP_SERVER "pool.ntp.org"
