/*
  MK Home Service - 4-channel relay controller
  NodeMCU ESP8266 (ESP-12E) + JQC-3FC active-LOW relay module

  Libraries: ArduinoJson v7 (Library Manager). Board: "NodeMCU 1.0 (ESP-12E Module)".
  Needs secrets.h in the same folder (Wi-Fi, device keys, trusted CA).
  Sketch folder name must match the .ino name (mk_relay_firmware).
*/

#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClientSecure.h>
#include <time.h>
#include <ArduinoJson.h>
#include "secrets.h"

// ======================= EDIT HERE =======================
// ---- Device key mapping: one row per relay channel. Add a row to add a channel. ----
struct Channel {
  const char* name;
  uint8_t pin;
  const char* devicePublicId;
  const char* deviceKey;
  bool on;  // current (real) relay state
};

Channel channels[] = {
  // name     pin  device public ID       device key (from secrets.h)
  { "Led1",   D1,  "DEVICE-4CEAC721",     KEY_CH1, false },
  { "Relay2", D2,  "DEVICE-REPLACE_2",    KEY_CH2, false },
  { "Relay3", D5,  "DEVICE-REPLACE_3",    KEY_CH3, false },
  { "Relay4", D6,  "DEVICE-REPLACE_4",    KEY_CH4, false },
};

// ---- Server API (ASSUMED paths: change to match your PHP files) ----
const char* API_BASE    = "https://iot.mkdesigning.in/api/v1";
const char* POLL_PATH   = "/device/poll.php";      // GET  ?device_public_id=..&power_state=on|off   header X-Device-Key
const char* REPORT_PATH = "/device/response.php";  // POST {device_public_id, command_public_id, success, message, power_state}
const char* KEY_HEADER  = "X-Device-Key";

const bool RELAY_ACTIVE_LOW = true;       // JQC-3FC board: LOW = relay ON
const uint8_t STATUS_LED = D4;            // built-in LED, active-LOW
const unsigned long POLL_FAST_MS = 2000;  // while commands were just handled
const unsigned long POLL_IDLE_MS = 5000;
const unsigned long BACKOFF_MAX_MS = 30000;
const uint16_t HTTP_TIMEOUT_MS = 6000;
// =========================================================

const size_t NUM_CH = sizeof(channels) / sizeof(channels[0]);

BearSSL::X509List trustAnchors;
bool caReady = false;
bool timeReady = false;
unsigned long nextPoll = 0;
unsigned long ledOffAt = 0;
uint8_t failCount = 0;
bool fastPoll = false;

// ---------- helpers ----------
bool isConfigured(const Channel& c) {
  return strncmp(c.deviceKey, "REPLACE", 7) != 0 && strncmp(c.devicePublicId, "DEVICE-REPLACE", 14) != 0;
}

void setRelay(Channel& c, bool on) {
  c.on = on;
  digitalWrite(c.pin, (on != RELAY_ACTIVE_LOW) ? HIGH : LOW);
}

void blinkOnce() {
  digitalWrite(STATUS_LED, LOW);
  ledOffAt = millis() + 80;
}

void ensureWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  static unsigned long lastTry = 0;
  if (lastTry != 0 && millis() - lastTry < 10000) return;  // non-blocking retry every 10 s
  lastTry = millis();
  Serial.println(F("WiFi: connecting..."));
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
}

void ensureTime() {
  if (timeReady) return;
  if (time(nullptr) > 1700000000) {  // TLS certificate checks need a real clock
    timeReady = true;
    Serial.println(F("Time synced"));
  }
}

// Builds a verified TLS client. Returns false if it cannot be trusted yet.
bool prepareClient(BearSSL::WiFiClientSecure& client) {
  if (!caReady || !timeReady) return false;
  client.setTrustAnchors(&trustAnchors);
  client.setBufferSizes(1024, 512);
  return true;
}

// ---------- server calls ----------
void report(Channel& c, const char* commandId, bool success, const char* message) {
  BearSSL::WiFiClientSecure client;
  if (!prepareClient(client)) return;
  HTTPClient http;
  http.setTimeout(HTTP_TIMEOUT_MS);
  if (!http.begin(client, String(API_BASE) + REPORT_PATH)) return;
  http.addHeader("Content-Type", "application/json");
  http.addHeader(KEY_HEADER, c.deviceKey);

  JsonDocument doc;
  doc["device_public_id"] = c.devicePublicId;
  doc["command_public_id"] = commandId;
  doc["success"] = success;
  doc["message"] = message;
  doc["power_state"] = c.on ? "on" : "off";
  String body;
  serializeJson(doc, body);

  int code = http.POST(body);
  Serial.printf("[%s] report -> HTTP %d\n", c.name, code);
  http.end();
}

// Returns true when the server answered correctly (used for backoff + LED).
bool pollChannel(Channel& c) {
  BearSSL::WiFiClientSecure client;
  if (!prepareClient(client)) return false;
  HTTPClient http;
  http.setTimeout(HTTP_TIMEOUT_MS);
  String url = String(API_BASE) + POLL_PATH + "?device_public_id=" + c.devicePublicId +
               "&power_state=" + (c.on ? "on" : "off");  // doubles as the online heartbeat
  if (!http.begin(client, url)) return false;
  http.addHeader(KEY_HEADER, c.deviceKey);

  int code = http.GET();
  if (code != 200) {
    Serial.printf("[%s] poll -> HTTP %d\n", c.name, code);
    http.end();
    return false;
  }

  JsonDocument doc;
  DeserializationError err = deserializeJson(doc, http.getString());
  http.end();
  if (err) {
    Serial.printf("[%s] bad JSON: %s\n", c.name, err.c_str());
    return false;
  }

  // Expected: { "commands": [ { "public_id": "CMD-1", "command": "on" } ] }
  for (JsonObject cmd : doc["commands"].as<JsonArray>()) {
    const char* id = cmd["public_id"] | "";
    const char* action = cmd["command"] | "";
    fastPoll = true;
    if (strcmp(action, "on") == 0) {
      setRelay(c, true);
      report(c, id, true, "Relay switched on");
    } else if (strcmp(action, "off") == 0) {
      setRelay(c, false);
      report(c, id, true, "Relay switched off");
    } else {
      report(c, id, false, "Unknown command");
    }
    Serial.printf("[%s] command '%s' handled\n", c.name, action);
  }
  return true;
}

// ---------- Arduino ----------
void setup() {
  Serial.begin(115200);
  Serial.println(F("\nMK Home Service relay controller"));

  // Relays OFF before the pin becomes an output, so nothing glitches at boot.
  for (size_t i = 0; i < NUM_CH; i++) {
    digitalWrite(channels[i].pin, RELAY_ACTIVE_LOW ? HIGH : LOW);
    pinMode(channels[i].pin, OUTPUT);
    setRelay(channels[i], false);
  }
  pinMode(STATUS_LED, OUTPUT);
  digitalWrite(STATUS_LED, HIGH);

  if (strstr_P(TRUSTED_CA_PEM, "PASTE_CA_CERTIFICATE_HERE")) {
    Serial.println(F("ERROR: put the server CA certificate in secrets.h. Not connecting."));
  } else {
    trustAnchors.append(TRUSTED_CA_PEM);
    caReady = true;
  }

  configTime(0, 0, "pool.ntp.org", "time.google.com");
  ensureWiFi();
}

void loop() {
  ensureWiFi();
  ensureTime();

  if (ledOffAt && (long)(millis() - ledOffAt) >= 0) {
    digitalWrite(STATUS_LED, HIGH);
    ledOffAt = 0;
  }

  if (WiFi.status() == WL_CONNECTED && caReady && timeReady && (long)(millis() - nextPoll) >= 0) {
    fastPoll = false;
    bool allOk = true, any = false;
    for (size_t i = 0; i < NUM_CH; i++) {
      if (!isConfigured(channels[i])) continue;  // skip channels without a real ID/key
      any = true;
      allOk &= pollChannel(channels[i]);
      yield();
    }
    if (any && allOk) {
      failCount = 0;
      blinkOnce();
      nextPoll = millis() + (fastPoll ? POLL_FAST_MS : POLL_IDLE_MS);
    } else {
      // Exponential backoff: 5s, 10s, 20s, 30s max.
      unsigned long wait = POLL_IDLE_MS << (failCount < 3 ? failCount : 3);
      if (failCount < 8) failCount++;
      nextPoll = millis() + (wait > BACKOFF_MAX_MS ? BACKOFF_MAX_MS : wait);
    }
  }
  delay(10);
}
