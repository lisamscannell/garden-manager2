#pragma once
#include <stdint.h>

// The hub's small screen: its plants with moisture bars, thirstiest first,
// four to a page, under a status line (room name, page, WiFi, last upload);
// and two unnumbered info pages: home (light, humidity, temperature), where it
// starts, and the hub (ID, firmware, uptime, IP, WiFi). Holding the button
// switches between the info pages and the plants.

enum PlantStatus : uint8_t { STATUS_NEEDS_WATER, STATUS_WATER_SOON, STATUS_OK, STATUS_NO_DATA };

struct ScreenPlant {
  char name[17];
  int8_t pct;  // -1 = no reading / not calibrated
  PlantStatus status;
};

void displayBegin();

// A full-screen message while the hub starts up or waits in WiFi setup.
// Stays on until the plant pages take over, or displayMessageEnd.
void displayMessage(const char *title, const char *line1, const char *line2 = "", const char *line3 = "");
void displayMessageEnd();

// From the server's reply: the room name and the hub's plants.
void displaySetPlants(const char *hubName, const ScreenPlant *plants, int count);

// Call every loop: reads the button, turns pages and switches the screen off.
// lastContact is when the server last answered (0 = never).
void displayLoop(uint32_t lastContact);
