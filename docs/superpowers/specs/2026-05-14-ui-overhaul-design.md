# ESP32Kiln UI Overhaul - Design Spec

**Date:** 2026-05-14
**Status:** Draft

## Summary

Replace the current plain HTML + jQuery web UI with a modern React SPA (kiln-guardian) served from SPIFFS. Add WebSocket support for real-time telemetry and a JSON REST API for CRUD operations. Replace HTTP Basic Auth with session token authentication via a login page.

## Decision Log

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Communication | WebSocket + REST (Approach C) | WebSocket for real-time data, REST for CRUD/uploads -- best of both |
| Charting library | Recharts (drop Chart.js) | Native React components, tree-shakeable, sufficient for kiln data rates |
| Authentication | Session tokens + login page | Better UX than browser basic auth dialogs |
| Repo structure | Move kiln-guardian into `web/` subfolder | UI tightly coupled to firmware API; single repo keeps them in sync |
| Bundle optimization | Gzipped assets on SPIFFS | ~150-200 KB on disk, leaves 1.3MB+ for logs/programs/config |

## Architecture

```
[Browser SPA]
    |
    +-- WebSocket (/ws) ------> [ESP32 AsyncWebSocket]
    |   - Server pushes state every ~2 seconds
    |   - Client sends program commands (start/pause/resume/stop/abort)
    |   - Auth via token query param: /ws?token=xxx
    |
    +-- REST API (/api/*) ----> [ESP32 AsyncWebServer]
    |   - JSON request/response for all CRUD operations
    |   - Auth via Authorization: Bearer <token> header
    |   - Multipart upload for programs and firmware
    |
    +-- Static Files ---------> [SPIFFS /www/]
        - Gzipped JS/CSS/HTML served with Content-Encoding: gzip
        - Catch-all route returns index.html for SPA routing
```

## WebSocket Protocol

### Server -> Client (pushed every ~2 seconds)

```json
{
  "type": "state",
  "kiln_temp": 850.5,
  "set_temp": 900,
  "int_temp": 28.3,
  "case_temp": 45.2,
  "heat_pct": 72.5,
  "temp_incr": 2.3,
  "step": 3,
  "step_total": 5,
  "step_label": "Running",
  "status": 2,
  "status_name": "Running",
  "program_name": "bisque_fire.txt",
  "curr_time": "2026-05-14 10:30:00",
  "prog_start": "2026-05-14 08:00:00",
  "prog_end": "2026-05-14 14:30:00"
}
```

### Client -> Server (commands)

```json
{"type": "command", "action": "start"}
{"type": "command", "action": "pause"}
{"type": "command", "action": "resume"}
{"type": "command", "action": "stop"}
{"type": "command", "action": "abort"}
```

### Server -> Client (acknowledgment)

```json
{"type": "ack", "action": "start", "ok": true}
{"type": "ack", "action": "start", "ok": false, "error": "No program loaded"}
```

## REST API

### Authentication

1. `POST /api/login` with `{"user": "...", "pass": "..."}`
2. Server validates against `Prefs[PRF_AUTH_USER]` / `Prefs[PRF_AUTH_PASS]`
3. Server generates random 32-char hex token, stores in memory (max 5 active sessions)
4. Returns `{"token": "a1b2c3..."}`
5. REST requests include `Authorization: Bearer <token>` header
6. WebSocket connects with `/ws?token=a1b2c3...`
7. Tokens expire after 24 hours of inactivity

### Endpoints

| Method | Path | Body/Params | Returns |
|--------|------|-------------|---------|
| POST | `/api/login` | `{user, pass}` | `{token}` |
| GET | `/api/preferences` | -- | All prefs as JSON object |
| POST | `/api/preferences` | `{key: value, ..., save: bool}` | `{ok, errors[]}` |
| GET | `/api/programs` | -- | `[{name, size, description}]` |
| POST | `/api/programs/upload` | multipart file | `{ok}` or `{error}` |
| POST | `/api/programs/:name/load` | -- | `{ok}` |
| DELETE | `/api/programs/:name` | -- | `{ok}` |
| GET | `/api/programs/:name` | -- | raw file content |
| GET | `/api/logs` | -- | `[{name, size, description}]` |
| GET | `/api/logs/:name` | -- | raw CSV content |
| GET | `/api/debug` | -- | `{chip, flash, heap, psram, spiffs, version}` |
| POST | `/api/flash` | multipart .bin | reboot on success |
| GET | `/api/chart-data` | -- | `{points[], log_file, program_name}` |

The `save` field in preferences POST: `true` persists to SPIFFS (`/etc/pidkiln.conf`), `false` applies to current session only.

## SPIFFS Layout

### New structure

```
/www/index.html                  (~1 KB)
/www/assets/app-[hash].js.gz     (~80-100 KB)
/www/assets/vendor-[hash].js.gz  (~60-80 KB)
/www/assets/style-[hash].css.gz  (~10 KB)
/etc/pidkiln.conf                (~4 KB)
/programs/*.txt                  (user files)
/logs/*.csv                      (runtime logs)
```

**Estimated web assets: ~150-200 KB gzipped on disk.**

### Removed files

These are no longer needed and should be deleted from `data/`:

- `index.html`, `preferences.html`, `about.html`, `debug_board.html`, `flash_firmware.html`, `delete.html`
- `prog_beg.txt`, `prog_end.txt`, `logs_beg.txt`, `logs_end.txt`
- `PIDKiln_vars.json`
- `js/jquery-3.5.1.min.js`, `js/Chart.2.9.3.bundle.min.js`, `js/chartjs-datasource.min.js`
- `js/json.js`, `js/chart.js`, `js/nav.js`, `js/programs.js`
- `css/esp32kiln-theme.css`, `css/main.css`, `css/nav.css`

## Firmware Changes

### ESP32Kiln_http.ino -- Full Rewrite

**Removed:**
- `Preferences_parser()` -- replaced by `GET /api/preferences`
- `Debug_ESP32()` -- replaced by `GET /api/debug`
- `Chart_parser()` -- replaced by `GET /api/chart-data`
- `About_parser()` -- version folded into `/api/debug`
- `handleVars()` -- replaced by WebSocket state push
- `Generate_INDEX()` / `Generate_LOGS_INDEX()` -- SPA fetches via API
- `GET_Handle_Delete()` / `POST_Handle_Delete()` -- replaced by `DELETE /api/programs/:name`
- `handleIndexPost()` -- replaced by WebSocket commands
- `_webAuth()` basic auth -- replaced by token auth

**Added:**
- `AsyncWebSocket ws("/ws")` instance with event handler
- `ws_push_state()` -- builds JSON state, broadcasts to connected clients (~2s interval)
- `handle_ws_message()` -- parses incoming JSON commands, calls `START_Program()`, `PAUSE_Program()`, etc.
- Token auth: struct array (max 5), generate/validate/expire functions
- `api_auth_check()` -- middleware extracting and validating Bearer token
- JSON REST handlers for all `/api/*` endpoints
- SPA catch-all: non-API/non-WS requests that don't match a static file return `/www/index.html`

**No new library dependencies.** ESPAsyncWebServer includes `AsyncWebSocket`. JSON responses built with `sprintf` (same pattern as existing `PIDKiln_vars.json` template).

### ESP32Kiln.h -- Minor Changes

**Removed:**
- `JS_JQUERY`, `JS_CHART`, `JS_CHART_DS` defines
- `template_str` global
- `PRF_HTTP_JS_LOCAL` preference becomes unused (no more CDN vs local JS toggle) -- remove from prefs enum and config parsing

**Added:**
- Session token struct and array
- WebSocket-related globals

### All Other .ino Files -- Unchanged

The REST API and WebSocket handler read/write the same globals (`kiln_temp`, `set_temp`, `Program_run_state`, `Prefs[]`, etc.) that the old template renderers did. No changes needed to PID logic, LCD, input, networking, preferences, logging, or auto-tune modules.

## Frontend Changes

### Repo Structure

Move kiln-guardian source into `ESP32Kiln/web/`:

```
web/
  src/
    lib/
      api.ts          (new -- fetch wrapper with token auth)
      websocket.ts    (new -- WS connection manager, auto-reconnect)
    contexts/
      AuthContext.tsx  (new -- login state, token in localStorage)
      KilnContext.tsx  (new -- WebSocket state provider)
    pages/
      Login.tsx        (new)
      Index.tsx         (updated -- subscribe to WS state)
      Profiles.tsx      (updated -- real API calls)
      Logs.tsx          (updated -- real API calls)
      Preferences.tsx   (updated -- real API calls)
      Debug.tsx         (updated -- real API calls)
      Flash.tsx         (updated -- real API calls)
      About.tsx         (updated -- version from /api/debug)
    components/
      ProtectedRoute.tsx (new -- redirects to /login if no token)
      ...existing shadcn components...
  vite.config.ts        (updated -- output to data/www, gzip, code-split)
  package.json          (updated -- remove chart.js, lovable-tagger)
```

### Build Configuration (vite.config.ts)

- `build.outDir`: `../data/www`
- `build.rollupOptions.output.manualChunks`: split vendor (react, recharts, radix)
- Add `vite-plugin-compression` for `.gz` output
- Lazy-load Recharts on dashboard page only

### Removed Dependencies

- `chart.js`
- `react-chartjs-2`
- `lovable-tagger`

### Page Integration

| Page | Data Source |
|------|------------|
| Login (new) | `POST /api/login` |
| Dashboard | WebSocket `state` messages + `GET /api/chart-data` for profile |
| Profiles | `GET /api/programs`, `POST /api/programs/upload`, `DELETE /api/programs/:name`, `POST /api/programs/:name/load` |
| Logs | `GET /api/logs`, `GET /api/logs/:name` |
| Preferences | `GET /api/preferences`, `POST /api/preferences` |
| Debug | `GET /api/debug` |
| Flash | `POST /api/flash` |
| About | Version from `GET /api/debug` |

### State Management

- **WebSocket state** -> `KilnContext` (React context) -> consumed by Dashboard and any component showing live data
- **REST data** -> React Query hooks with appropriate cache/stale times
- **Auth** -> `AuthContext` with token in localStorage, cleared on logout or 401 response

## Testing

- Frontend: existing Vitest setup, add tests for API service layer and WebSocket manager
- Firmware: manual testing via browser + serial monitor (same as current workflow)
- Integration: load SPA on ESP32, verify all pages work against real hardware
