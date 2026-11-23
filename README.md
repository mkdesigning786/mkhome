# MK Home Service (UI + API in one project)

```
mkhomservice-full/
├── api/v1/                 PHP API (auth, homes, home-details, home-users)
├── app/
│   ├── Config/database.example.php   copy to database.php and add your DB credentials
│   └── Helpers/            auth, cors, response
├── index.php               serves the production dashboard at the domain root
├── ui/                     React + Vite dashboard (source)
│   ├── src/
│   ├── public/.htaccess    SPA fallback for /ui/ deep links
│   └── .env, .env.production
├── ui-dist/                created by the build, this is what you upload
└── package.json            shortcuts: npm run dev / npm run build
```

On the server the layout is:

```
public_html/iot/
├── api/  app/  index.php
└── index.html assets/ .htaccess  (contents of ui-dist/)
```

The dashboard at `https://iot.mkdesigning.in/` and the API at `https://iot.mkdesigning.in/api/v1`
share one domain. Production builds serve the UI at `/`; Vite development remains under `/ui/`.

## Local development (UI)

```bash
npm run install:ui      # same as: cd ui && npm install
npm run dev             # open http://localhost:5173/ui/
```

In development the UI calls the live API (`ui/.env`). `app/Helpers/cors.php` already allows
`http://localhost:5173`. Note the path is `/ui/` because the app is built for that base.

## Production build and deploy

```bash
npm run build           # writes ./ui-dist with root-relative production URLs
```

1. Upload the contents of `ui-dist/` to `public_html/iot/` (including `.htaccess`; merge its SPA rewrite rules with existing host rules if needed).
2. Upload `api/`, `app/` and `index.php` to `public_html/iot/`.
   **Do not overwrite your live `app/Config/database.php`.** This project ships only
   `database.example.php` so credentials are never copied around. For a fresh install,
   copy it to `database.php` and fill in the values.
3. Open `https://iot.mkdesigning.in/`.

## Known server issues to fix

1. `devices` table has no `device_type` column, so `home-details/list.php` returns 500:
   ```sql
   ALTER TABLE devices ADD COLUMN device_type VARCHAR(50) NOT NULL DEFAULT 'other' AFTER name;
   ```
   (If the column exists under another name, rename it instead. Run `DESCRIBE devices;` to check.)
2. `api/v1/home-users/update.php` line 43 allows `home_admin`. Change it to
   `['admin', 'member', 'viewer']`, then add `'admin'` to `EDIT_ROLE_OPTIONS` in
   `ui/src/pages/HomeDetails.jsx`.
3. `api/v1/homes/list.php` should also select `hm.role`, so Edit and Delete show on the Homes list.
4. Room endpoints are still not available on the server.

## Device control and device responses

New user screen: `/homes/HOME-XXXX/control` (buttons: "Control" on each home card and
"Device control" on the Home Details page).

- Cards grouped by room with an on/off switch, online/offline badge, and the device's last response.
- Recent responses list: success, failed, no response (timeout).
- One state request refreshes the whole screen; it polls every 5 seconds, and every 1.5 seconds while a command waits for a device. Polling pauses in background tabs.
- Owner, admin and member can switch devices. Viewers see status only. The PHP API enforces this.

**Setup**
1. Run `database/device_control.sql` in phpMyAdmin (adds device state columns and the `device_commands` table).
2. Upload `api/v1/devices/`, `app/Helpers/devices.php` and the rebuilt `ui-dist/`.
3. In Home Details, Devices tab, click the key icon on a device to generate its secret key (shown once).

**How the hardware talks to the API** (no browser session, authenticated by the device key):

```bash
# 1) Poll every 2-5 seconds. This also counts as the "online" heartbeat.
curl -X POST https://iot.mkdesigning.in/api/v1/devices/poll.php \
  -H "Content-Type: application/json" \
  -d '{"device_public_id":"DEVICE-XXXX","device_key":"YOUR_KEY"}'
# -> {"success":true,"command":{"public_id":"CMD-AB12CD34","command":"on"}}   (or "command":null)

# 2) After switching the relay, report the result.
curl -X POST https://iot.mkdesigning.in/api/v1/devices/respond.php \
  -H "Content-Type: application/json" \
  -d '{"device_public_id":"DEVICE-XXXX","device_key":"YOUR_KEY","command_public_id":"CMD-AB12CD34","status":"success","message":"Relay switched on"}'
```

A command with no response after 30 seconds shows as "No response". A device counts as online if it polled in the last 60 seconds.

## API mapping

| Area | Endpoint |
| --- | --- |
| Auth | `POST auth/login.php`, `POST auth/logout.php`, `GET auth/me.php` |
| Homes | `GET homes/list.php`, `POST homes/create.php`, `update.php`, `delete.php` (`public_id`, owner only) |
| Home Details | `GET home-details/list.php?home_public_id=` (the single screen load) |
| Users | `POST home-users/create.php`, `update.php`, `delete.php` (`public_id` = USER-xxxx) |
| Devices | `POST home-details/create.php`, `update.php`, `delete.php` (`room_public_id`, `device_type`) |
| Device control | `GET devices/state.php?home_public_id=` (devices, last responses, recent commands) |
| Device control | `POST devices/command.php` (`on` / `off`), `POST devices/generate-key.php` (owner/admin) |
| Device hardware | `POST devices/poll.php`, `POST devices/respond.php` (device key auth) |
| Rooms | `POST rooms/create.php`, `update.php`, `delete.php` (not on the server yet) |

Requirements: Node.js 18+ for the UI, PHP 7.2+ and MySQL for the API.
