#pragma once
#include <stdint.h>

// The sensor layer. The rest of the firmware only calls these, so switching
// from simulated to real sensors (SIMULATE in config.h) changes nothing else.

void sensorsBegin();

// Soil probe millivolts on mux channel ch (0-15). Higher = drier.
// Returns -1 when the channel has no probe or the read failed.
int readMoisture(int ch);

// Light in lux. Returns -1 on failure.
float readLight();

// Air temperature (C) and relative humidity (%). Returns false on failure.
bool readTempRH(float &tempC, float &rh);
