#pragma once
// Copy this file to secrets.h and fill it in. secrets.h is gitignored so the
// hub key never ends up in the repo. WiFi isn't set here: the hub asks for it
// through its setup network (see SETUP_AP_NAME in config.h).

// Must match HUB_KEY in the server's .env (dev) or PM2 environment (production).
#define HUB_KEY "same-as-server-HUB_KEY"

// Where to send readings, without a trailing slash.
// Dev: this PC's LAN address and the API port (not localhost: to the ESP32,
// localhost is itself). Plain http is only OK on your own network.
// Production: the https:// address Garden Manager is served at. The hub then
// uses HTTPS and only accepts a Let's Encrypt certificate (certs.h).
#define SERVER_URL "http://192.168.0.172:3001"
