#pragma once
#include <stdint.h>
#include <time.h>
#include "config.h"

// One full reading: every probe plus the hub's light and air sensors.
struct Reading {
  uint32_t ts;                 // UTC Unix seconds
  float lux, tempC, rh;        // NAN when the sensor failed
  int16_t mv[NUM_CHANNELS];    // -1 = no probe / failed read
};

// Connects to WiFi (opening the setup network if needed) and waits for the clock to be set over NTP (a reading
// without a correct time is useless, so nothing starts before this).
void uploaderBegin();

// Keeps a reading in the RAM buffer until it has been uploaded.
void bufferReading(const Reading &r);
int bufferedCount();

// Each of these posts to /api/telemetry and returns the server's liveUntil
// (Unix seconds; 0 = live mode off), or -1 if the upload failed.
long uploadBuffered();                 // everything buffered; cleared on success
long checkIn();                        // empty upload: "still here"
long postLive(const int16_t *mv);      // one live-mode probe sample, never stored

// Downloads and installs the firmware update the server's last reply offered,
// if any, then restarts into it. Returns if there's none or it didn't work.
void installOfferedUpdate();

// When the server last answered (Unix seconds, 0 = not yet). Each answer
// also updates the screen's plant list.
uint32_t lastContact();

// If the hub is on WiFi but nothing has got through for afterMs, drop and
// rejoin WiFi. Called from the main loop and while waiting for the time.
void rejoinIfStuck(uint32_t afterMs);
