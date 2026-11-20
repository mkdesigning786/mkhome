/*
  MK Home Service - 4-channel relay controller (NodeMCU ESP8266 + JQC-3FC relay board)

  WIRING (from your photo)
    Relay IN1 -> D1 (GPIO5)      Relay IN3 -> D5 (GPIO14)
    Relay IN2 -> D2 (GPIO4)      Relay IN4 -> D6 (GPIO12)
    Relay GND -> NodeMCU GND
    Relay VCC -> NodeMCU VIN (5V from USB). Keep the JD-VCC jumper in place.
    Optional status LED + resistor (the one on your breadboard): D4 (GPIO2, built-in LED pin) or any free pin.
    Mains wiring goes ONLY through the relay screw terminals (COM + NO). Switch the power OFF
    and ask a qualified electrician if you are not experienced with mains voltage.

  The relay board is ACTIVE-LOW: pin LOW = relay ON. Change RELAY_ACTIVE_LOW if yours is not.

  HOW IT TALKS TO THE SERVER
    Every POLL_MS it asks the server for pending commands for each channel and reports the result.
    !! The two device-facing endpoints below are ASSUMED, because your zip only contains the
    !! user-facing API. Edit POLL_PATH / REPORT_PATH and the JSON fields to match your PHP files.

  Libraries (Arduino IDE -> Library Manager): ArduinoJson (v7).  Board: "NodeMCU 1.0 (ESP-12E)".
*/

#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClientSecure.h>
#include <ArduinoJson.h>

// ---------- CONFIG ----------
const char* WIFI_SSID = "YOUR_WIFI_NAME";
const char* WIFI_PASS = "YOUR_WIFI_PASSWORD";

const char* SERVER_HOST  = "https://iot.mkdesigning.in";
const char* POLL_PATH    = "/api/v1/device/poll.php";      // ASSUMED: GET  ?device_key=...
const char* REPORT_PATH  = "/api/v1/device/response.php";  // ASSUMED: POST {device_key, command_public_id, success, message, power_state}

// One key per relay channel: create 4 devices in the dashboard and use "Generate key" for each.
const int   CHANNELS = 4;
const uint8_t RELAY_PINS[CHANNELS] = { D1, D2, D5, D6 };
const char* DEVICE_KEYS[CHANNELS]  = { "KEY_FOR_RELAY_1", "KEY_FOR_RELAY_2", "KEY_FOR_RELAY_3", "KEY_FOR_RELAY_4" };

const bool RELAY_ACTIVE_LOW = true;
const uint8_t STATUS_LED = D4;             // built-in LED is also active-low
const unsigned long POLL_MS = 2000;        // matches the dashboard's fast refresh
// -----------------------------

bool relayOn[CHANNELS] = { false, false, false, false };
unsigned long lastPoll = 0;

void writeRelay(int ch, bool on) {
  relayOn[ch] = on;
  digitalWrite(RELAY_PINS[ch], (on ^ RELAY_ACTIVE_LOW) ? HIGH : LOW);
}

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("WiFi connecting");
  unsigned long t = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t < 20000) {
    delay(300);
    Serial.print('.');
  }
  Serial.println(WiFi.status() == WL_CONNECTED ? "\nWiFi OK: " + WiFi.localIP().toString() : "\nWiFi failed, will retry");
}

// Report the result of a command back to the server.
void report(int ch, const char* commandId, bool success, const char* message) {
  WiFiClientSecure client;
  client.setInsecure();  // TODO: pin the server certificate/fingerprint for production
  HTTPClient http;
  String url = String(SERVER_HOST) + REPORT_PATH;
  if (!http.begin(client, url)) return;
  http.addHeader("Content-Type", "application/json");

  JsonDocument doc;
  doc["device_key"] = DEVICE_KEYS[ch];
  doc["command_public_id"] = commandId;
  doc["success"] = success;
  doc["message"] = message;
  doc["power_state"] = relayOn[ch] ? "on" : "off";
  String body;
  serializeJson(doc, body);
  int code = http.POST(body);
  Serial.printf("report ch%d -> HTTP %d\n", ch + 1, code);
  http.end();
}

// Ask the server for pending commands for one channel and execute them.
void pollChannel(int ch) {
  WiFiClientSecure client;
  client.setInsecure();  // TODO: pin the server certificate/fingerprint for production
  HTTPClient http;
  http.setTimeout(6000);
  String url = String(SERVER_HOST) + POLL_PATH + "?device_key=" + DEVICE_KEYS[ch] +
               "&power_state=" + (relayOn[ch] ? "on" : "off");  // also acts as the online heartbeat
  if (!http.begin(client, url)) return;

  int code = http.GET();
  if (code == 200) {
    JsonDocument doc;
    if (!deserializeJson(doc, http.getString())) {
      // Expected: { "commands": [ { "public_id": "CMD-xxxx", "command": "on" | "off" } ] }
      for (JsonObject c : doc["commands"].as<JsonArray>()) {
        const char* id  = c["public_id"] | "";
        const char* cmd = c["command"] | "";
        if (strcmp(cmd, "on") == 0)       { writeRelay(ch, true);  report(ch, id, true, "Relay switched on"); }
        else if (strcmp(cmd, "off") == 0) { writeRelay(ch, false); report(ch, id, true, "Relay switched off"); }
        else                              { report(ch, id, false, "Unknown command"); }
      }
    }
  } else {
    Serial.printf("poll ch%d -> HTTP %d\n", ch + 1, code);
  }
  http.end();
}

void setup() {
  Serial.begin(115200);
  for (int i = 0; i < CHANNELS; i++) {
    pinMode(RELAY_PINS[i], OUTPUT);
    writeRelay(i, false);  // always start with everything OFF
  }
  pinMode(STATUS_LED, OUTPUT);
  digitalWrite(STATUS_LED, HIGH);
  connectWiFi();
}

void loop() {
  connectWiFi();
  if (WiFi.status() == WL_CONNECTED && millis() - lastPoll >= POLL_MS) {
    lastPoll = millis();
    for (int i = 0; i < CHANNELS; i++) pollChannel(i);
    digitalWrite(STATUS_LED, !digitalRead(STATUS_LED));  // blink = alive
  }
  delay(10);
}
