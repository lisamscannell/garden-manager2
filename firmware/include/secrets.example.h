#pragma once
// Copy this file to secrets.h and fill it in. secrets.h is gitignored so the
// WiFi password and hub key never end up in the repo.

#define WIFI_SSID "your-wifi-name"
#define WIFI_PASSWORD "your-wifi-password"

// Must match HUB_KEY in the server's .env (dev) or PM2 environment (production).
#define HUB_KEY "same-as-server-HUB_KEY"

// Where to send readings. In dev that's this PC's LAN address and the API port
// (not localhost: to the ESP32, localhost is itself).
#define SERVER_URL "http://192.168.0.172:3001"
