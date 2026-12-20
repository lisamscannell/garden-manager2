// The real sensors: soil probes through the CD74HC4067 mux, a VEML7700 (light)
// and an SHT31-D (temperature and humidity) on the I2C bus the OLED started.
#include "config.h"
#if !SIMULATE

#include <Arduino.h>
#include <Wire.h>
#include <math.h>
#include "sensors.h"

// Mux: S0-S3 pick the channel (a 4-digit binary number), SIG carries its voltage
static const int MUX_SELECT[4] = {25, 26, 27, 14};
static const int MUX_SIG = 34;

// A probe holds its channel steady at 1000-2800 mV. A channel with nothing on
// it picks up mains hum around 0 V, or a fading copy of the channel before it.
static const int PROBE_MIN_MV = 500;
static const int PROBE_MAX_MV = 3100;  // the top of the ADC's range: miswired or faulty
static const float PROBE_MAX_NOISE_MV = 40;

static const uint8_t VEML = 0x10, SHT = 0x44;

void sensorsBegin() {
  for (int pin : MUX_SELECT) pinMode(pin, OUTPUT);
}

int readMoisture(int ch) {
  if (ch < 0 || ch >= NUM_CHANNELS) return -1;
  for (int i = 0; i < 4; i++) digitalWrite(MUX_SELECT[i], ch >> i & 1);
  delay(5);  // let the voltage settle after switching

  // Average over one 60 Hz mains cycle, so hum cancels out of the mean and
  // shows up in the noise
  double sum = 0, squares = 0;
  int n = 0;
  for (uint32_t start = micros(); micros() - start < 16667; n++) {
    double mv = analogReadMilliVolts(MUX_SIG);
    sum += mv;
    squares += mv * mv;
  }
  double mean = sum / n;
  double noise = sqrt(max(0.0, squares / n - mean * mean));
#ifdef PROBE_DEBUG
  Serial.printf("PROBE C%d %.0f mV noise %.1f n %d\n", ch, mean, noise, n);
#endif
  if (mean < PROBE_MIN_MV || mean > PROBE_MAX_MV || noise > PROBE_MAX_NOISE_MV) return -1;
  return lround(mean);
}

// One light measurement at 100 ms. Returns the raw count, or -1 on failure.
static int lightCount(uint16_t gain) {
  for (uint16_t off : {1, 0}) {  // the gain may only change while it's off
    uint16_t config = gain | off;
    Wire.beginTransmission(VEML);
    Wire.write(0x00);
    Wire.write(config & 0xFF);
    Wire.write(config >> 8);
    if (Wire.endTransmission() != 0) return -1;
  }
  delay(220);  // 2.5 ms to wake, then up to two measurement periods
  Wire.beginTransmission(VEML);
  Wire.write(0x04);
  if (Wire.endTransmission(false) != 0 || Wire.requestFrom(VEML, (uint8_t)2) != 2) return -1;
  int low = Wire.read();
  return low | Wire.read() << 8;
}

float readLight() {
  // Gain 1/8 reaches full sun; a dim room is measured again at gain 2.
  // Lux per count is from Vishay's application note 84323.
  int count = lightCount(2 << 11);
  if (count < 0) return -1;
  if (count < 100) {
    count = lightCount(1 << 11);
    return count < 0 ? -1 : count * 0.0336f;
  }
  double lux = count * 0.5376;
  // Vishay's correction: the sensor reads low in bright light
  if (lux > 1000) lux = (((6.0135e-13 * lux - 9.3924e-9) * lux + 8.1488e-5) * lux + 1.0023) * lux;
  return min(lux, 140000.0);  // the most it's rated for
}

// The SHT31's checksum (CRC-8, polynomial 0x31) over a 2-byte value
static bool checksumOk(const uint8_t *d) {
  uint8_t crc = 0xFF;
  for (int i = 0; i < 2; i++) {
    crc ^= d[i];
    for (int bit = 0; bit < 8; bit++) crc = crc & 0x80 ? crc << 1 ^ 0x31 : crc << 1;
  }
  return crc == d[2];
}

bool readTempRH(float &tempC, float &rh) {
  Wire.beginTransmission(SHT);
  Wire.write(0x24);  // one high-accuracy measurement, at most 15.5 ms
  Wire.write(0x00);
  if (Wire.endTransmission() != 0) return false;
  delay(20);
  if (Wire.requestFrom(SHT, (uint8_t)6) != 6) return false;
  uint8_t d[6];
  for (uint8_t &b : d) b = Wire.read();
  if (!checksumOk(d) || !checksumOk(d + 3)) return false;
  tempC = -45 + 175 * (d[0] << 8 | d[1]) / 65535.0f;
  rh = 100 * (d[3] << 8 | d[4]) / 65535.0f;
  return true;
}

#endif
