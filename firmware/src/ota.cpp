// Firmware updates over WiFi. ota.h explains how a new version is tried out.
#include "ota.h"
#include <Preferences.h>
#include <Update.h>
#include <esp_ota_ops.h>
#include <esp_timer.h>
#include "config.h"

// Without this the Arduino core confirms a new version by itself before setup()
// runs, and the bootloader would never go back.
extern "C" bool verifyRollbackLater() { return true; }

static Preferences saved;  // on the chip, survives restarts: "trying" and "failed" (MD5s)
static bool onTrial = false;
static String failedMd5;

void otaBegin() {
  saved.begin("ota");
  esp_ota_img_states_t state;
  onTrial = esp_ota_get_state_partition(esp_ota_get_running_partition(), &state) == ESP_OK &&
            state == ESP_OTA_IMG_PENDING_VERIFY;
  if (onTrial) {
    Serial.println("New version on trial until Garden Manager answers");
    // A timer, not a check in loop(): it still fires if the new version hangs
    esp_timer_create_args_t args = {};
    args.callback = [](void *) {
      if (onTrial) esp_restart();  // the bootloader then starts the old version
    };
    args.name = "ota-trial";
    esp_timer_handle_t timer;
    ESP_ERROR_CHECK(esp_timer_create(&args, &timer));
    ESP_ERROR_CHECK(esp_timer_start_once(timer, OTA_CONFIRM_S * 1000000ULL));
    return;
  }
  // An update was installed but it's not on trial: this is the old version again
  String trying = saved.getString("trying", "");
  if (trying.length()) {
    Serial.println("The update didn't work; back on the old version");
    saved.putString("failed", trying);
    saved.remove("trying");
  }
  failedMd5 = saved.getString("failed", "");
}

void otaConfirm() {
  if (!onTrial) return;
  saved.remove("trying");
  saved.remove("failed");  // an older build that didn't work no longer matters
  if (esp_ota_mark_app_valid_cancel_rollback() != ESP_OK) return;  // tried again at the next answer
  onTrial = false;
  Serial.println("New version works; keeping it");
}

const String &otaFailedMd5() { return failedMd5; }

bool otaInstall(HTTPClient &http, const String &md5, size_t size) {
  int code = http.GET();
  // getSize is -1 if the server didn't say; the check at the end still covers that
  if (code != 200 || (http.getSize() >= 0 && http.getSize() != (int)size)) {
    Serial.printf("Update refused: reply %d, %d bytes\n", code, http.getSize());
    return false;
  }
  if (!Update.begin(size) || !Update.setMD5(md5.c_str())) {
    Serial.printf("Update refused: %s\n", Update.errorString());
    Update.abort();
    return false;
  }
  WiFiClient &in = http.getStream();
  static uint8_t buf[1024];
  uint32_t started = millis(), lastDataMs = started;
  while (Update.remaining()) {
    int n = in.available() ? in.read(buf, min(sizeof buf, Update.remaining())) : 0;
    if (n > 0) {
      if (Update.write(buf, n) != (size_t)n) break;
      lastDataMs = millis();
    } else if (millis() - lastDataMs > 20000 || (!in.connected() && !in.available())) {
      break;  // stalled or cut off
    } else {
      delay(5);
    }
  }
  Serial.printf("Downloaded %u of %u bytes in %u s\n", (unsigned)Update.progress(), (unsigned)size,
                (unsigned)((millis() - started) / 1000));
  // end() refuses an incomplete file or a wrong MD5, and the chip checks the
  // program's own checksum before it agrees to start it
  if (!Update.end()) {
    Serial.printf("Update refused: %s\n", Update.errorString());
    return false;
  }
  saved.putString("trying", md5);
  return true;
}
