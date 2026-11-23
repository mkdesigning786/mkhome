# MKHomeServes V3.0 - Wi-Fi Provisioning Foundation

## Included
- First-boot setup access point: `MKHomeServes-XXXXXX`
- Setup password: `MKSetup-XXXXXX` (same six-character chip suffix)
- Local setup page: `http://192.168.4.1`
- Wi-Fi scan page: `/scan`
- Local status JSON: `/api/local-status`
- Start setup AP while running: `POST /api/wifi/setup`
- Wi-Fi credentials persisted in LittleFS
- Cloud status polling over HTTPS
- Device event POST example

## Arduino IDE requirements
1. Install the ESP8266 board package.
2. Install ArduinoJson 6.x.
3. Open `mkhomeserver.ino`.
4. Create a tab named `secrets.h` by copying `secrets.h.example`.
5. Set `DEVICE_ID` to the device's `DEVICE-...` public ID and `CLOUD_API_KEY` to its generated device key.
6. Add the trusted server CA PEM as `CLOUD_ROOT_CA` in `secrets.h` for verified TLS.
7. Select the exact ESP8266 board and flash size for your module.

The missing `secrets.h` compile error is resolved by creating this file beside the `.ino` file.

## Provisioning steps
1. Power the controller.
2. On first boot (or if saved Wi-Fi fails), it starts a setup AP.
3. Connect the phone to `MKHomeServes-XXXXXX`.
4. The AP password is `MKSetup-XXXXXX`. The same suffix is printed to Serial at 115200 baud.
5. Browse to `http://192.168.4.1`.
6. Enter the router SSID/password and save.
7. After reconnecting, read the device IP from Serial or your router's DHCP list.

The setup AP password is derived from the chip ID for this prototype. For production, print a random per-device setup password on the product label and force the installer to change it.

## Cloud API contract

The sketch uses the device endpoints implemented by this project:

### POST `/api/v1/devices/poll.php`

```json
{
  "device_public_id": "DEVICE-XXXX",
  "device_key": "<generated device key>"
}
```

The response contains `command: null` or a command with `public_id` and `command` (`on` or `off`). Polling updates the device online heartbeat.

### POST `/api/v1/devices/respond.php`

After handling a command, the sketch reports `device_public_id`, `device_key`, `command_public_id`, `status` and `message`. This Wi-Fi foundation does not include an output driver, so it reports commands as failed until verified hardware control is integrated in `applyCloudCommand()`.

## Dashboard-side Wi-Fi change workflow
A secure dashboard should:
1. Authenticate the signed-in user.
2. Check that the user owns/has permission for the selected device.
3. Create a short-lived, one-time provisioning request for that device.
4. Ask the user to press the room controller's setup button (recommended) or otherwise confirm local access.
5. The device enters AP provisioning mode; the user joins its setup AP and enters new Wi-Fi credentials.
6. The device reports `wifi_connected`, SSID (optional; consider privacy), IP, and provisioning result to the cloud.
7. Expire the request and revoke the temporary setup session.

This starter sketch provides the local provisioning page and a local endpoint to start the AP. The cloud-side authenticated provisioning-request endpoint and dashboard UI must be added to your existing PHP/backend application; do not expose `/api/wifi/setup` to the public internet.

## Security notes - important
- ESP8266 LittleFS does not encrypt files by default. This starter stores Wi-Fi credentials in the device filesystem, not encrypted. Physical flash extraction can expose them.
- The setup AP uses WPA2, but its prototype password is derived from the chip ID. Replace this with a random, per-device password before production.
- TLS verification is required by default. Configure `CLOUD_ROOT_CA` with the trusted server CA in `secrets.h`; cloud polling stays disabled without it. `TLS_INSECURE_DEVELOPMENT` is an explicit temporary test-only opt-in and must never be enabled on deployed devices.
- Use unique device API keys, rotate/revoke them server-side, and never reuse Wi-Fi passwords as API keys.
- Do not expose local provisioning endpoints to the public internet.
- Add rate limits, CSRF/session protection on dashboard endpoints, and audit logs.
- A phone's browser cannot normally join a Wi-Fi AP and submit the form without the user first joining that AP in system Wi-Fi settings.

## Hardware and manufacturing items still required
- Confirm exact ESP8266 module: ESP-01/ESP-01S or NodeMCU/Wemos.
- Confirm flash size and available GPIOs.
- Confirm a physical setup-button GPIO and boot-strap-safe wiring. ESP-01 does not expose the same pins as NodeMCU.
- Confirm your existing RF receiver/transmitter and fan regulator interface before merging output control.
- Use a certified isolated AC-DC supply, proper creepage/clearance, fusing, enclosure and qualified mains review. Do not prototype mains switching on a breadboard.
