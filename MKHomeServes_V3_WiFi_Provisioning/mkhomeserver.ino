/*
  MKHomeServes V3.0 - Wi-Fi provisioning + cloud connectivity foundation
  Target: ESP8266 Arduino core (NodeMCU/Wemos-style boards; adapt pins for ESP-01)
  Libraries:
    - ESP8266 board package
    - ArduinoJson 6.x
  Built-in: ESP8266WiFi, ESP8266WebServer, LittleFS, ESP8266HTTPClient

  IMPORTANT:
  - This sketch implements Wi-Fi onboarding and cloud transport only.
  - It deliberately does not drive mains relays or an AC fan regulator.
  - Integrate your verified relay/RF/fan-control layer at applyCloudCommand().
  - Cloud TLS is disabled until a trusted CA is configured in secrets.h.
*/

#include <Arduino.h>
#include <ESP8266WiFi.h>
#include <ESP8266WebServer.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClientSecureBearSSL.h>
#include <LittleFS.h>
#include <ArduinoJson.h>
#include <ESP8266mDNS.h>
#include <time.h>
#include <string.h>
#include "secrets.h"

#ifndef DEVICE_ID
#define DEVICE_ID "DEVICE-4CEAC721"
#endif

#ifndef CLOUD_BASE_URL
#define CLOUD_BASE_URL "https://iot.mkdesigning.in"
#endif

#ifndef CLOUD_API_KEY
#define CLOUD_API_KEY "454fc2d490f42a9a91db24a6ec0ec103abd2dfee3cd9df52"
#endif

#ifndef TLS_INSECURE_DEVELOPMENT
#define TLS_INSECURE_DEVELOPMENT 0
#endif

static const char *CONFIG_FILE = "/wifi.json";
static const char *AP_PREFIX = "MKHomeServes-";
static const char *AP_PASSWORD_PREFIX = "MKSetup-";
static const unsigned long CLOUD_POLL_MS = 5000;
static const unsigned long WIFI_RETRY_MS = 15000;

ESP8266WebServer server(80);

struct WifiConfig {
  String ssid;
  String password;
};

WifiConfig wifiConfig;
String setupSsid;
String setupPassword;
bool portalRunning = false;
bool cloudConfigured = false;
bool relayPowerState = false;
unsigned long lastCloudPoll = 0;
unsigned long lastWifiAttempt = 0;
unsigned long lastTimeSyncAttempt = 0;

String chipSuffix() {
  String id = String(ESP.getChipId(), HEX);
  id.toUpperCase();
  while (id.length() < 6) id = "0" + id;
  return id.substring(id.length() - 6);
}

String htmlEscape(const String &s) {
  String out;
  out.reserve(s.length() + 8);
  for (size_t i = 0; i < s.length(); i++) {
    char c = s[i];
    if (c == '&') out += F("&amp;");
    else if (c == '<') out += F("&lt;");
    else if (c == '>') out += F("&gt;");
    else if (c == '"') out += F("&quot;");
    else if (c == '\'') out += F("&#39;");
    else out += c;
  }
  return out;
}

bool loadWifiConfig() {
  if (!LittleFS.exists(CONFIG_FILE)) return false;
  File f = LittleFS.open(CONFIG_FILE, "r");
  if (!f) return false;

  StaticJsonDocument<512> doc;
  DeserializationError err = deserializeJson(doc, f);
  f.close();
  if (err) return false;

  wifiConfig.ssid = doc["ssid"] | "";
  wifiConfig.password = doc["password"] | "";
  return wifiConfig.ssid.length() > 0;
}

bool saveWifiConfig(const String &ssid, const String &password) {
  StaticJsonDocument<512> doc;
  doc["ssid"] = ssid;
  doc["password"] = password;

  File f = LittleFS.open(CONFIG_FILE, "w");
  if (!f) return false;
  bool ok = serializeJson(doc, f) > 0;
  f.close();
  if (ok) {
    wifiConfig.ssid = ssid;
    wifiConfig.password = password;
  }
  return ok;
}

void clearWifiConfig() {
  if (LittleFS.exists(CONFIG_FILE)) LittleFS.remove(CONFIG_FILE);
  wifiConfig.ssid = "";
  wifiConfig.password = "";
}

String setupPage() {
  String page = F(
    "<!doctype html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'>"
    "<title>MKHomeServes Wi-Fi Setup</title><style>"
    "body{font-family:Arial;background:#08111f;color:#eef;padding:20px;max-width:520px;margin:auto}"
    ".card{background:#122238;padding:22px;border-radius:16px}"
    "input,button{box-sizing:border-box;width:100%;padding:13px;margin:8px 0;border-radius:8px}"
    "input{border:1px solid #456;background:#091729;color:white}button{background:#00c9aa;border:0;font-weight:bold}"
    "small{color:#b8c7d9}</style></head><body><div class='card'>"
    "<h2>MK DESIGNING</h2><h3>MKHomeServes V3.0</h3><p>Connect this controller to your home Wi-Fi.</p>"
    "<form method='POST' action='/save'>"
    "<label>Wi-Fi network (SSID)</label><input name='ssid' maxlength='32' required autocomplete='off'>"
    "<label>Wi-Fi password</label><input name='password' type='password' maxlength='63' autocomplete='new-password'>"
    "<button type='submit'>Save and connect</button></form>"
    "<p><small>Credentials are sent only over this local setup access point. Keep the setup hotspot password private.</small></p>"
    "<p><a style='color:#62d9ff' href='/scan'>Scan available networks</a></p>"
    "</div></body></html>"
  );
  return page;
}

void startSetupPortal() {
  if (portalRunning) return;

  setupSsid = AP_PREFIX + chipSuffix();
  setupPassword = AP_PASSWORD_PREFIX + chipSuffix();

  WiFi.mode(WIFI_AP_STA);
  WiFi.softAP(setupSsid.c_str(), setupPassword.c_str());
  portalRunning = true;

  Serial.println();
  Serial.println(F("=== MKHomeServes Wi-Fi provisioning ==="));
  Serial.print(F("Setup SSID: ")); Serial.println(setupSsid);
  Serial.print(F("Setup password: ")); Serial.println(setupPassword);
  Serial.print(F("Open: http://")); Serial.println(WiFi.softAPIP());
}

void stopSetupPortal() {
  if (!portalRunning) return;
  WiFi.softAPdisconnect(true);
  portalRunning = false;
  if (WiFi.status() == WL_CONNECTED) WiFi.mode(WIFI_STA);
}

void handleRoot() {
  server.send(200, "text/html; charset=utf-8", setupPage());
}

void handleScan() {
  int n = WiFi.scanNetworks();
  String html = F("<!doctype html><html><meta name='viewport' content='width=device-width,initial-scale=1'>"
                  "<body style='font-family:Arial;background:#08111f;color:white;padding:20px'><h3>Wi-Fi networks</h3><ul>");
  for (int i = 0; i < n; i++) {
    html += "<li>" + htmlEscape(WiFi.SSID(i)) + " (" + String(WiFi.RSSI(i)) + " dBm)</li>";
  }
  html += F("</ul><a style='color:cyan' href='/'>Back to setup</a></body></html>");
  server.send(200, "text/html; charset=utf-8", html);
  WiFi.scanDelete();
}

void handleSave() {
  String ssid = server.arg("ssid");
  String password = server.arg("password");
  ssid.trim();

  if (ssid.length() == 0 || ssid.length() > 32 || password.length() > 63) {
    server.send(400, "text/plain", "Invalid SSID or password length.");
    return;
  }

  if (!saveWifiConfig(ssid, password)) {
    server.send(500, "text/plain", "Could not save Wi-Fi settings to flash.");
    return;
  }

  server.send(200, "text/html",
    "<html><body style='font-family:Arial;background:#08111f;color:white;padding:25px'>"
    "<h2>Settings saved</h2><p>MKHomeServes is restarting its Wi-Fi connection. "
    "Wait 30 seconds, then check the MK Designing dashboard.</p></body></html>");

  delay(800);
  stopSetupPortal();
  WiFi.disconnect();
  WiFi.mode(WIFI_STA);
  WiFi.begin(wifiConfig.ssid.c_str(), wifiConfig.password.c_str());
  lastWifiAttempt = millis();
}

void handleStatus() {
  StaticJsonDocument<384> doc;
  doc["device_id"] = DEVICE_ID;
  doc["wifi_connected"] = (WiFi.status() == WL_CONNECTED);
  doc["ssid"] = (WiFi.status() == WL_CONNECTED) ? WiFi.SSID() : "";
  doc["ip"] = (WiFi.status() == WL_CONNECTED) ? WiFi.localIP().toString() : "";
  doc["rssi"] = (WiFi.status() == WL_CONNECTED) ? WiFi.RSSI() : 0;
  doc["setup_portal"] = portalRunning;
  doc["firmware"] = "MKHomeServes-V3.0";
  String body;
  serializeJson(doc, body);
  server.send(200, "application/json", body);
}

void handleEnterSetup() {
  // Local physical-network access only is recommended for this endpoint.
  // Add a per-device admin password/token before exposing it outside the LAN.
  startSetupPortal();
  server.send(200, "application/json",
    "{\"ok\":true,\"message\":\"Setup AP started; connect to the device setup Wi-Fi.\"}");
}

void configureWebServer() {
  server.on("/", HTTP_GET, handleRoot);
  server.on("/scan", HTTP_GET, handleScan);
  server.on("/save", HTTP_POST, handleSave);
  server.on("/api/local-status", HTTP_GET, handleStatus);
  server.on("/api/wifi/setup", HTTP_POST, handleEnterSetup);
  server.onNotFound([]() {
    server.send(404, "text/plain", "Not found");
  });
  server.begin();
}

bool connectSavedWifi() {
  if (wifiConfig.ssid.length() == 0) return false;
  WiFi.mode(portalRunning ? WIFI_AP_STA : WIFI_STA);
  WiFi.begin(wifiConfig.ssid.c_str(), wifiConfig.password.c_str());

  Serial.print(F("Connecting to saved Wi-Fi"));
  unsigned long started = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - started < 15000) {
    delay(250);
    Serial.print('.');
    yield();
  }
  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.print(F("Wi-Fi connected. IP: "));
    Serial.println(WiFi.localIP());
    MDNS.begin("mkhomeserves");
    return true;
  }
  Serial.println(F("Wi-Fi connection failed."));
  return false;
}

bool ensureClockIsSet() {
  const time_t minimumValidTime = 1700000000;
  if (time(nullptr) >= minimumValidTime) return true;

  if (lastTimeSyncAttempt == 0 || millis() - lastTimeSyncAttempt >= 60000) {
    lastTimeSyncAttempt = millis();
    configTime(0, 0, "pool.ntp.org", "time.nist.gov");
  }

  unsigned long started = millis();
  while (millis() - started < 3000) {
    if (time(nullptr) >= minimumValidTime) return true;
    delay(100);
    yield();
  }
  return false;
}

bool cloudTlsConfigured() {
#if defined(CLOUD_ROOT_CA) || TLS_INSECURE_DEVELOPMENT
  return true;
#else
  return false;
#endif
}

bool configureCloudTls(BearSSL::WiFiClientSecure &client) {
#if defined(CLOUD_ROOT_CA)
  if (!ensureClockIsSet()) {
    Serial.println(F("Cloud TLS waiting for valid network time."));
    return false;
  }
  static BearSSL::X509List rootCa(CLOUD_ROOT_CA);
  client.setTrustAnchors(&rootCa);
  return true;
#elif TLS_INSECURE_DEVELOPMENT
  client.setInsecure();
  return true;
#else
  (void)client;
  Serial.println(F("Cloud TLS unavailable: define CLOUD_ROOT_CA in secrets.h."));
  return false;
#endif
}

bool reportCommandResult(const char *commandId, const char *status, const char *message) {
  if (WiFi.status() != WL_CONNECTED) return false;

  BearSSL::WiFiClientSecure client;
  if (!configureCloudTls(client)) return false;

  HTTPClient http;
  String url = String(CLOUD_BASE_URL) + "/api/v1/devices/respond.php";
  if (!http.begin(client, url)) return false;
  http.addHeader("Content-Type", "application/json");
  http.setTimeout(5000);

  StaticJsonDocument<384> payload;
  payload["device_public_id"] = DEVICE_ID;
  payload["device_key"] = CLOUD_API_KEY;
  payload["command_public_id"] = commandId;
  payload["status"] = status;
  payload["message"] = message;
  String body;
  serializeJson(payload, body);

  int code = http.POST(body);
  http.end();
  Serial.printf("Command response HTTP status: %d\n", code);
  return code >= 200 && code < 300;
}

bool applyCloudCommand(const char *command) {
#ifdef RELAY_PIN
  pinMode(RELAY_PIN, OUTPUT);
  const bool relayOn = strcmp(command, "on") == 0;
  relayPowerState = relayOn;
#if RELAY_ACTIVE_LOW
  digitalWrite(RELAY_PIN, relayOn ? LOW : HIGH);
#else
  digitalWrite(RELAY_PIN, relayOn ? HIGH : LOW);
#endif
  Serial.printf("Relay command applied: %s\n", command);
  return true;
#else
  Serial.printf("Command received but no relay output configured: %s\n", command);
  return false;
#endif
}

void pollCloudCommands() {
  if (WiFi.status() != WL_CONNECTED) return;

  BearSSL::WiFiClientSecure client;
  if (!configureCloudTls(client)) return;

  HTTPClient http;
  String url = String(CLOUD_BASE_URL) + "/api/v1/devices/poll.php";
  if (!http.begin(client, url)) return;
  http.addHeader("Content-Type", "application/json");
  http.setTimeout(5000);

  StaticJsonDocument<256> payload;
  payload["device_public_id"] = DEVICE_ID;
  payload["device_key"] = CLOUD_API_KEY;
  payload["power_state"] = relayPowerState ? "on" : "off";
  String body;
  serializeJson(payload, body);

  int code = http.POST(body);
  String response = http.getString();
  http.end();

  if (code != HTTP_CODE_OK) {
    Serial.printf("Cloud poll HTTP status: %d\n", code);
    return;
  }

  StaticJsonDocument<512> doc;
  DeserializationError err = deserializeJson(doc, response);
  if (err) {
    Serial.println(F("Cloud JSON parse error."));
    return;
  }

  JsonObjectConst command = doc["command"].as<JsonObjectConst>();
  if (command.isNull()) return;

  const char *commandId = command["public_id"] | "";
  const char *commandValue = command["command"] | "";
  if (commandId[0] == '\0') {
    Serial.println(F("Cloud command is missing its public ID."));
    return;
  }

  bool supportedCommand = strcmp(commandValue, "on") == 0 || strcmp(commandValue, "off") == 0;
  bool applied = supportedCommand && applyCloudCommand(commandValue);
  const char *result = applied ? "success" : "failed";
  const char *message = applied
      ? "Command applied"
      : (supportedCommand ? "Output driver is not configured" : "Unsupported command");

  if (!reportCommandResult(commandId, result, message)) {
    Serial.println(F("Could not report command result."));
  }
}

void setup() {
  Serial.begin(115200);
  delay(100);
  Serial.println();
  Serial.println(F("MKHomeServes V3.0 booting..."));

  if (!LittleFS.begin()) {
    Serial.println(F("LittleFS mount failed. Formatting filesystem."));
    LittleFS.format();
    if (!LittleFS.begin()) {
      Serial.println(F("LittleFS unavailable; Wi-Fi credentials cannot be stored."));
    }
  }

#ifdef RELAY_PIN
  relayPowerState = false;
  pinMode(RELAY_PIN, OUTPUT);
#if RELAY_ACTIVE_LOW
  digitalWrite(RELAY_PIN, HIGH);
#else
  digitalWrite(RELAY_PIN, LOW);
#endif
#endif

  cloudConfigured = String(DEVICE_ID) != "" &&
                    String(CLOUD_API_KEY).length() > 8 &&
                    String(CLOUD_API_KEY) != "" &&
                    cloudTlsConfigured();
  if (!cloudConfigured) {
    Serial.println(F("Cloud polling disabled: configure device ID, device key, and trusted TLS CA."));
  }

  bool haveCredentials = loadWifiConfig();
  if (haveCredentials) {
    if (!connectSavedWifi()) startSetupPortal();
  } else {
    startSetupPortal();
  }

  configureWebServer();
}

void loop() {
  server.handleClient();
  MDNS.update();

  if (WiFi.status() != WL_CONNECTED &&
      wifiConfig.ssid.length() > 0 &&
      millis() - lastWifiAttempt > WIFI_RETRY_MS) {
    lastWifiAttempt = millis();
    WiFi.disconnect();
    WiFi.begin(wifiConfig.ssid.c_str(), wifiConfig.password.c_str());
  }

  if (WiFi.status() == WL_CONNECTED &&
      cloudConfigured &&
      millis() - lastCloudPoll >= CLOUD_POLL_MS) {
    lastCloudPoll = millis();
    pollCloudCommands();
  }

  delay(2);
}
