#pragma once
#include <Arduino.h>
#include <HTTPClient.h>

// Firmware updates over WiFi (ESP-026). The chip has two program slots: an
// update goes into the spare one, and the old version stays in the other. A new
// version starts on trial. If it restarts for any reason (a crash, the time
// limit, a power cut) before otaConfirm, the chip's bootloader starts the old
// version again.

// Call first at startup. On a trial it starts the OTA_CONFIRM_S time limit;
// otherwise it checks whether an update was just given up on.
void otaBegin();

// Garden Manager answered: keep this version.
void otaConfirm();

// The MD5 of the last build that was given up on ("" = none). It is saved on
// the chip and never installed again.
const String &otaFailedMd5();

// Downloads the build that http is set up for into the spare slot and checks
// it. True = it starts at the next restart; false = nothing has changed.
bool otaInstall(HTTPClient &http, const String &md5, size_t size);
