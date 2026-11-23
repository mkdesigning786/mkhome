// Copy this file as secrets.h and enter your own per-device values.
// Do not commit secrets.h to a public Git repository.
#pragma once

#define DEVICE_ID "DEVICE-4CEAC721"
#define CLOUD_BASE_URL "https://iot.mkdesigning.in"
#define CLOUD_API_KEY "454fc2d490f42a9a91db24a6ec0ec103abd2dfee3cd9df52"

// Add the trusted CA PEM from your server certificate chain before cloud use:
// #define CLOUD_ROOT_CA R"EOF(
// -----BEGIN CERTIFICATE-----
// REPLACE_WITH_TRUSTED_CA_CERTIFICATE
// -----END CERTIFICATE-----
// )EOF"

// Temporary development setting; never enable this for deployed devices.
#define TLS_INSECURE_DEVELOPMENT 1

// Test output: onboard LED on ESP8266 boards (set to the actual relay GPIO for hardware).
#define RELAY_PIN LED_BUILTIN
#define RELAY_ACTIVE_LOW 1
