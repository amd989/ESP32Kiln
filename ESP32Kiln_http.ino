/*
** HTTP functions - REST API, WebSocket, and Session Auth
**
*/
#include <soc/efuse_reg.h>
#include <Esp.h>
#include <ESPAsyncWebServer.h>
#include <U8g2lib.h>
#include <Update.h>

// Flag to use from web update to reboot the ESP
bool shouldReboot = false;

// Create AsyncWebServer and WebSocket
AsyncWebServer server(80);
AsyncWebSocket ws("/ws");

/*
** Session Token Authentication
*/

void init_sessions() {
  for (int i = 0; i < MAX_SESSIONS; i++) {
    sessions[i].active = false;
    sessions[i].token[0] = '\0';
    sessions[i].last_active = 0;
  }
}

void generate_token(char *buf) {
  const char hex[] = "0123456789abcdef";
  for (int i = 0; i < TOKEN_LENGTH; i++) {
    buf[i] = hex[esp_random() % 16];
  }
  buf[TOKEN_LENGTH] = '\0';
}

// Create a new session, returns token pointer or NULL if full
const char* create_session() {
  unsigned long now_ms = millis();
  // Expire old sessions first
  for (int i = 0; i < MAX_SESSIONS; i++) {
    if (sessions[i].active && (now_ms - sessions[i].last_active > SESSION_TIMEOUT_MS)) {
      sessions[i].active = false;
    }
  }
  // Find free slot
  for (int i = 0; i < MAX_SESSIONS; i++) {
    if (!sessions[i].active) {
      generate_token(sessions[i].token);
      sessions[i].last_active = now_ms;
      sessions[i].active = true;
      DBG dbgLog(LOG_INFO, "[HTTP] Created session %d\n", i);
      return sessions[i].token;
    }
  }
  return NULL;
}

// Validate token, returns true if valid (and refreshes last_active)
bool validate_token(const char *token) {
  if (!token || strlen(token) != TOKEN_LENGTH) return false;
  unsigned long now_ms = millis();
  for (int i = 0; i < MAX_SESSIONS; i++) {
    if (sessions[i].active && strcmp(sessions[i].token, token) == 0) {
      if (now_ms - sessions[i].last_active > SESSION_TIMEOUT_MS) {
        sessions[i].active = false;
        return false;
      }
      sessions[i].last_active = now_ms;
      return true;
    }
  }
  return false;
}

// Extract Bearer token from request, validate it
bool api_auth(AsyncWebServerRequest *request) {
  if (request->hasHeader("Authorization")) {
    String auth = request->header("Authorization");
    if (auth.startsWith("Bearer ")) {
      String token = auth.substring(7);
      if (validate_token(token.c_str())) return true;
    }
  }
  request->send(401, "application/json", "{\"error\":\"Unauthorized\"}");
  return false;
}

// Send JSON response helper
void send_json(AsyncWebServerRequest *request, int code, const String& json) {
  request->send(code, "application/json", json);
}

// Escape a string for safe JSON embedding
String json_escape(const String& src) {
  String out;
  out.reserve(src.length());
  for (unsigned int i = 0; i < src.length(); i++) {
    char c = src[i];
    if (c == '"') out += "\\\"";
    else if (c == '\\') out += "\\\\";
    else if (c == '\n') out += "\\n";
    else if (c == '\r') continue;
    else if (c == '\t') out += "\\t";
    else out += c;
  }
  return out;
}

/*
** REST API Handlers
*/

// POST /api/login
// Body handler collects data into _tempObject; request handler processes it
void handle_login_body(AsyncWebServerRequest *request, uint8_t *data, size_t len, size_t index, size_t total) {
  if (index == 0) {
    char *buf = (char*)malloc(total + 1);
    if (buf) { buf[0] = '\0'; request->_tempObject = buf; }
  }
  char *buf = (char*)request->_tempObject;
  if (buf) { memcpy(buf + index, data, len); buf[index + len] = '\0'; }
}

void handle_login(AsyncWebServerRequest *request) {
  char *body = (char*)request->_tempObject;
  if (!body) {
    send_json(request, 400, "{\"error\":\"Missing body\"}");
    return;
  }

  String sbody = String(body);
  free(body);
  request->_tempObject = NULL;

  // Minimal JSON parse for user/pass
  String user = "", pass = "";
  int idx;

  idx = sbody.indexOf("\"user\"");
  if (idx >= 0) {
    idx = sbody.indexOf(":", idx);
    int q1 = sbody.indexOf("\"", idx + 1);
    int q2 = sbody.indexOf("\"", q1 + 1);
    if (q1 >= 0 && q2 > q1) user = sbody.substring(q1 + 1, q2);
  }

  idx = sbody.indexOf("\"pass\"");
  if (idx >= 0) {
    idx = sbody.indexOf(":", idx);
    int q1 = sbody.indexOf("\"", idx + 1);
    int q2 = sbody.indexOf("\"", q1 + 1);
    if (q1 >= 0 && q2 > q1) pass = sbody.substring(q1 + 1, q2);
  }

  if (user.equals(String(Prefs[PRF_AUTH_USER].value.str)) &&
      pass.equals(String(Prefs[PRF_AUTH_PASS].value.str))) {
    const char *token = create_session();
    if (token) {
      send_json(request, 200, String("{\"token\":\"") + token + "\"}");
    } else {
      send_json(request, 503, "{\"error\":\"Too many sessions\"}");
    }
  } else {
    send_json(request, 401, "{\"error\":\"Invalid credentials\"}");
  }
}

// GET /api/preferences
void api_get_preferences(AsyncWebServerRequest *request) {
  if (!api_auth(request)) return;

  String json = "{";
  for (uint16_t a = 1; a < PRF_end; a++) {
    if (a > 1) json += ",";
    json += "\"" + String(PrefsName[a]) + "\":";
    if (Prefs[a].type == STRING) {
      json += "\"" + String(Prefs[a].value.str ? Prefs[a].value.str : "") + "\"";
    } else if (Prefs[a].type == UINT8) {
      json += String(Prefs[a].value.uint8);
    } else if (Prefs[a].type == UINT16) {
      json += String(Prefs[a].value.uint16);
    } else if (Prefs[a].type == INT16) {
      json += String(Prefs[a].value.int16);
    } else if (Prefs[a].type == INT32) {
      json += String(Prefs[a].value.int32);
    } else if (Prefs[a].type == VFLOAT) {
      json += String(Prefs[a].value.vfloat, 4);
    } else {
      json += "null";
    }
  }
  json += "}";
  send_json(request, 200, json);
}

// POST /api/preferences
void api_post_preferences_body(AsyncWebServerRequest *request, uint8_t *data, size_t len, size_t index, size_t total) {
  String body;
  for (size_t i = 0; i < len; i++) body += (char)data[i];
  // Store body for processing in the request handler
  request->_tempObject = strdup(body.c_str());
}

void api_post_preferences(AsyncWebServerRequest *request) {
  if (!api_auth(request)) return;

  char *body = (char*)request->_tempObject;
  if (!body) {
    send_json(request, 400, "{\"ok\":false,\"errors\":[\"No body\"]}");
    return;
  }

  String sbody = String(body);
  free(body);
  request->_tempObject = NULL;

  bool save = sbody.indexOf("\"save\":true") >= 0;
  String errors = "";

  // Parse each key-value pair from the JSON body
  for (uint16_t a = 1; a < PRF_end; a++) {
    if (Prefs[a].type == NONE) continue;  // skip uninitialized prefs
    String key = String("\"") + PrefsName[a] + "\"";
    int ki = sbody.indexOf(key);
    if (ki < 0) continue;

    int ci = sbody.indexOf(":", ki + key.length());
    if (ci < 0) continue;

    String val;
    // Check if value is a string (starts with quote)
    int nextNonSpace = ci + 1;
    while (nextNonSpace < (int)sbody.length() && sbody[nextNonSpace] == ' ') nextNonSpace++;

    if (sbody[nextNonSpace] == '"') {
      int q2 = sbody.indexOf("\"", nextNonSpace + 1);
      val = sbody.substring(nextNonSpace + 1, q2);
    } else {
      // Number value - find end (comma, brace, or end)
      int end = nextNonSpace;
      while (end < (int)sbody.length() && sbody[end] != ',' && sbody[end] != '}') end++;
      val = sbody.substring(nextNonSpace, end);
      val.trim();
    }

    if (!Change_prefs_value(String(PrefsName[a]), val)) {
      if (errors.length() > 0) errors += ",";
      errors += "\"" + String(PrefsName[a]) + "\"";
    }
  }

  Prefs_updated_hook();
  if (save) Save_prefs();

  if (errors.length() > 0) {
    send_json(request, 200, "{\"ok\":false,\"errors\":[" + errors + "]}");
  } else {
    send_json(request, 200, "{\"ok\":true}");
  }
}

// GET /api/programs
void api_get_programs(AsyncWebServerRequest *request) {
  if (!api_auth(request)) return;

  if (Load_programs_dir()) {
    send_json(request, 500, "{\"error\":\"Cannot read programs directory\"}");
    return;
  }

  String json = "[";
  for (uint16_t a = 0; a < Programs_DIR_size; a++) {
    if (a > 0) json += ",";
    String fpath = String(PRG_Directory) + "/" + String(Programs_DIR[a].filename);
    String desc = "";
    File f = SPIFFS.open(fpath.c_str(), "r");
    if (f) { desc = f.readStringUntil('\n'); f.close(); }

    desc.trim();
    json += "{\"name\":\"" + json_escape(String(Programs_DIR[a].filename)) + "\"";
    json += ",\"size\":" + String(Programs_DIR[a].filesize);
    json += ",\"description\":\"" + json_escape(desc) + "\"}";
  }
  json += "]";
  send_json(request, 200, json);
}

// POST /api/programs/:name/load
void api_load_program(AsyncWebServerRequest *request) {
  if (!api_auth(request)) return;

  String url = request->url();
  // Extract program name from /api/programs/<name>/load
  int start = strlen("/api/programs/");
  int end = url.indexOf("/load", start);
  if (end < 0) {
    send_json(request, 400, "{\"error\":\"Bad request\"}");
    return;
  }
  String name = url.substring(start, end);

  char prname[MAX_FILENAME];
  strncpy(prname, name.c_str(), MAX_FILENAME - 1);
  prname[MAX_FILENAME - 1] = '\0';

  if (!Load_program(prname)) {
    Load_program_to_run();
    send_json(request, 200, "{\"ok\":true}");
  } else {
    send_json(request, 400, "{\"ok\":false,\"error\":\"Failed to load program\"}");
  }
}

// DELETE /api/programs/:name
void api_delete_program(AsyncWebServerRequest *request) {
  if (!api_auth(request)) return;

  String url = request->url();
  String name = url.substring(strlen("/api/programs/"));

  char path[MAX_FILENAME];
  snprintf(path, sizeof(path), "%s/%s", PRG_Directory, name.c_str());

  if (SPIFFS.exists(path)) {
    SPIFFS.remove(path);
    send_json(request, 200, "{\"ok\":true}");
  } else {
    send_json(request, 404, "{\"error\":\"Program not found\"}");
  }
}

// GET /api/programs/:name (raw file)
void api_get_program_file(AsyncWebServerRequest *request) {
  if (!api_auth(request)) return;

  String url = request->url();
  String name = url.substring(strlen("/api/programs/"));

  // Don't serve load/upload paths as files
  if (name.indexOf("/") >= 0) {
    request->send(404);
    return;
  }

  char path[MAX_FILENAME];
  snprintf(path, sizeof(path), "%s/%s", PRG_Directory, name.c_str());

  if (SPIFFS.exists(path)) {
    request->send(SPIFFS, path, "text/plain");
  } else {
    send_json(request, 404, "{\"error\":\"Not found\"}");
  }
}

// Manage program upload (reuses validation logic from original)
void api_handle_upload(AsyncWebServerRequest *request, String filename, size_t index, uint8_t *data, size_t len, bool final) {
  static File newFile;
  static boolean abort_upload = false;
  String tmp = String(PRG_Directory);
  tmp.concat("/");
  tmp.concat(filename.c_str());

  if (abort_upload) {
    abort_upload = false;
    if (newFile) delete_file(newFile);
    request->client()->abort();
    return;
  }

  if (len + index > MAX_Prog_File_Size) {
    send_json(request, 406, "{\"error\":\"File too large\"}");
    abort_upload = true;
    return;
  }

  if (!index) {
    if (request->hasHeader("Content-Length")) {
      const AsyncWebHeader* h = request->getHeader("Content-Length");
      if (h->value().toInt() > MAX_Prog_File_Size) {
        send_json(request, 406, "{\"error\":\"File too large\"}");
        abort_upload = true;
        return;
      }
    }
    if (tmp.length() > MAX_FILENAME) {
      send_json(request, 406, "{\"error\":\"Filename too long\"}");
      abort_upload = true;
      return;
    }
    char tmp_filename[MAX_PROGNAME];
    strcpy(tmp_filename, filename.c_str());
    if (!valid_filename(tmp_filename) || filename.compareTo("index.html") == 0) {
      send_json(request, 406, "{\"error\":\"Invalid filename\"}");
      abort_upload = true;
      return;
    }
    if (newFile) newFile.close();
    newFile = SPIFFS.open(tmp.c_str(), "w");
  }

  for (size_t i = 0; i < len; i++) {
    if (!check_valid_chars(data[i])) {
      send_json(request, 400, "{\"error\":\"Invalid characters in file\"}");
      delete_file(newFile);
      abort_upload = true;
      return;
    } else {
      newFile.write(data[i]);
    }
  }

  if (final) {
    newFile.flush();
    newFile.close();
    char fname[MAX_PROGNAME];
    strcpy(fname, filename.c_str());
    uint8_t err = Load_program(fname);
    if (err) {
      delete_file(newFile = SPIFFS.open(tmp.c_str(), "r"));
      send_json(request, 400, "{\"error\":\"Invalid program structure\"}");
    } else {
      send_json(request, 200, "{\"ok\":true}");
    }
  }
}

// GET /api/logs
void api_get_logs(AsyncWebServerRequest *request) {
  if (!api_auth(request)) return;

  if (Load_LOGS_Dir()) {
    send_json(request, 500, "{\"error\":\"Cannot read logs directory\"}");
    return;
  }

  String json = "[";
  for (uint16_t a = 0; a < Logs_DIR_size; a++) {
    if (a > 0) json += ",";
    String fpath = String(LOG_Directory) + "/" + String(Logs_DIR[a].filename);
    String desc = "";
    if (fpath.endsWith(".log")) {
      File f = SPIFFS.open(fpath.c_str(), "r");
      if (f) { desc = f.readStringUntil('\n'); f.close(); }
    }
    desc.trim();
    json += "{\"name\":\"" + json_escape(String(Logs_DIR[a].filename)) + "\"";
    json += ",\"size\":" + String(Logs_DIR[a].filesize);
    json += ",\"description\":\"" + json_escape(desc) + "\"}";
  }
  json += "]";
  send_json(request, 200, json);
}

// GET /api/logs/:name
void api_get_log_file(AsyncWebServerRequest *request) {
  if (!api_auth(request)) return;

  String url = request->url();
  String name = url.substring(strlen("/api/logs/"));
  char path[MAX_FILENAME];
  snprintf(path, sizeof(path), "%s/%s", LOG_Directory, name.c_str());

  if (SPIFFS.exists(path)) {
    request->send(SPIFFS, path, "text/plain");
  } else {
    send_json(request, 404, "{\"error\":\"Not found\"}");
  }
}

// GET /api/debug
void api_get_debug(AsyncWebServerRequest *request) {
  if (!api_auth(request)) return;

  uint64_t chipid = ESP.getEfuseMac();
  char chip_id[14];
  sprintf(chip_id, "%04X%08X", (uint16_t)(chipid >> 32), (uint32_t)chipid);

  float flash_size = (float)ESP.getFlashChipSize() / 1024.0 / 1024.0;
  float flash_freq = (float)ESP.getFlashChipSpeed() / 1000.0 / 1000.0;
  float sketch_size = (float)ESP.getSketchSize() / 1024;
  float sketch_free = (float)ESP.getFreeSketchSpace() / 1024;
  float heap_total = (float)ESP.getHeapSize() / 1024;
  float heap_free = (float)ESP.getFreeHeap() / 1024;
  float heap_min_free = (float)ESP.getMinFreeHeap() / 1024;
  float psram_total = (float)ESP.getPsramSize() / 1024;
  float psram_free = (float)ESP.getFreePsram() / 1024;
  float spiffs_total = (float)SPIFFS.totalBytes() / 1024.0;
  float spiffs_used = (float)SPIFFS.usedBytes() / 1024.0;

  String json = "{";
  json += "\"version\":\"" + String(PVer) + " " + String(PDate) + "\"";
  json += ",\"chip_id\":\"" + String(chip_id) + "\"";
  json += ",\"chip_model\":\"" + String(ESP.getChipModel()) + "\"";
  json += ",\"chip_rev\":" + String(ESP.getChipRevision());
  json += ",\"chip_cores\":" + String(ESP.getChipCores());
  json += ",\"cpu_freq\":" + String(ESP.getCpuFreqMHz());
  json += ",\"sdk_version\":\"" + String(ESP.getSdkVersion()) + "\"";
  json += ",\"mac_address\":\"" + WiFi.macAddress() + "\"";
  json += ",\"flash_size\":" + String(flash_size, 2);
  json += ",\"flash_freq\":" + String(flash_freq, 2);
  json += ",\"flash_mode\":\"" + String(ESP.getFlashChipMode()) + "\"";
  json += ",\"sketch_size\":" + String(sketch_size, 1);
  json += ",\"sketch_free\":" + String(sketch_free, 1);
  json += ",\"heap_total\":" + String(heap_total, 1);
  json += ",\"heap_free\":" + String(heap_free, 1);
  json += ",\"heap_min_free\":" + String(heap_min_free, 1);
  json += ",\"psram_total\":" + String(psram_total, 1);
  json += ",\"psram_free\":" + String(psram_free, 1);
  json += ",\"spiffs_total\":" + String(spiffs_total, 1);
  json += ",\"spiffs_used\":" + String(spiffs_used, 1);
  json += "}";
  send_json(request, 200, json);
}

// GET /api/lcd-screenshot
// Last frame sent to the LCD as an ASCII PBM (P1) image: header, then one line of 0/1 per row
void api_get_lcd_screenshot(AsyncWebServerRequest *request) {
  if (!api_auth(request)) return;

  uint8_t frame[LCD_SNAPSHOT_SIZE];
  uint8_t tw, th;
  bool valid;

  portENTER_CRITICAL(&LCD_snapshot_mux);
  valid = LCD_snapshot_valid;
  tw = LCD_snapshot_tw;
  th = LCD_snapshot_th;
  if (valid) memcpy(frame, LCD_snapshot, sizeof(frame));
  portEXIT_CRITICAL(&LCD_snapshot_mux);

  uint16_t w = (uint16_t)tw * 8, h = (uint16_t)th * 8;
  if (!valid || w == 0 || w > 256) {
    send_json(request, 503, "{\"error\":\"No LCD frame available\"}");
    return;
  }

  AsyncResponseStream *response = request->beginResponseStream("image/x-portable-bitmap", (size_t)(w + 1) * h + 16);
  response->addHeader("Cache-Control", "no-store");
  response->printf("P1\n%u %u\n", w, h);

  char row[257];
  for (uint16_t y = 0; y < h; y++) {
    for (uint16_t x = 0; x < w; x++) {
      row[x] = u8x8_capture_get_pixel_2(x, y, frame, tw) ? '1' : '0';
    }
    row[w] = '\n';
    response->write((const uint8_t*)row, w + 1);
  }
  request->send(response);
}

// GET /api/chart-data
void api_get_chart_data(AsyncWebServerRequest *request) {
  if (!api_auth(request)) return;

  String json = "{\"program_name\":\"" + String(Program_run_name ? Program_run_name : "") + "\"";
  json += ",\"log_file\":\"" + String(CSVFile ? CSVFile.path() : "") + "\"";
  json += ",\"start_time\":" + String((long)Program_run_start);

  // Setpoint profile from loaded program
  json += ",\"profile\":[";
  if (Program_run_size > 0) {
    uint16_t start_temp = Program_start_temp ? Program_start_temp : (uint16_t)kiln_temp;
    json += "{\"time\":0,\"setpoint\":" + String(start_temp) + "}";

    uint32_t elapsed = 0;
    for (uint16_t a = 0; a < Program_run_size; a++) {
      elapsed += Program_run[a].togo;
      json += ",{\"time\":" + String(elapsed) + ",\"setpoint\":" + String(Program_run[a].temp) + "}";
      elapsed += Program_run[a].dwell;
      json += ",{\"time\":" + String(elapsed) + ",\"setpoint\":" + String(Program_run[a].temp) + "}";
    }
  }
  json += "]";

  json += "}";
  send_json(request, 200, json);
}

// Firmware update handler
void api_handle_flash(AsyncWebServerRequest *request, const String& filename, size_t index, uint8_t *data, size_t len, bool final) {
  if (!index) {
    DBG dbgLog(LOG_INFO, "[HTTP] Beginning firmware update\n");
    int cmd = (filename.indexOf("spiffs") > -1) ? U_SPIFFS : U_FLASH;
    if (!Update.begin(UPDATE_SIZE_UNKNOWN, cmd)) {
      Update.printError(Serial);
    }
  }

  if (Update.write(data, len) != len) {
    Update.printError(Serial);
  }

  if (final) {
    AsyncWebServerResponse *response = request->beginResponse(200, "application/json", "{\"ok\":true}");
    response->addHeader("Connection", "close");
    request->send(response);
    delay(1000);
    if (!Update.end(true)) {
      Update.printError(Serial);
    } else {
      DBG Serial.println("[HTTP] Update complete");
      DBG Serial.flush();
      Restart_ESP();
    }
  }
}

/*
** WebSocket Handler
*/

void ws_push_state() {
  if (ws.count() == 0) return;

  char str[30];
  struct tm timeinfo, *tmm;
  String curr_time = "", prog_start = "", prog_end = "";

  if (getLocalTime(&timeinfo)) {
    strftime(str, 29, "%F %T", &timeinfo);
    curr_time = String(str);
  }
  if (Program_run_start) {
    tmm = localtime(&Program_run_start);
    strftime(str, 29, "%F %T", tmm);
    prog_start = String(str);
  }
  if (Program_run_end) {
    tmm = localtime(&Program_run_end);
    strftime(str, 29, "%F %T", tmm);
    prog_end = String(str);
  }

  double ht = (pid_out / Prefs[PRF_PID_WINDOW].value.uint16) * 100 * PID_WINDOW_DIVIDER;
  if (ht < 0) ht = 0;

  const char *step_label;
  if (Program_run_state == PR_RUNNING) {
    step_label = (temp_incr == 0) ? "Dwell" : "Running";
  } else {
    step_label = Prog_Run_Names[Program_run_state];
  }

  String json = "{\"type\":\"state\"";
  json += ",\"kiln_temp\":" + String(kiln_temp, 1);
  json += ",\"set_temp\":" + String(set_temp, 1);
  json += ",\"int_temp\":" + String(int_temp, 1);
  json += ",\"case_temp\":" + String(case_temp, 1);
  json += ",\"heat_pct\":" + String(ht, 1);
  json += ",\"temp_incr\":" + String(temp_incr, 1);
  json += ",\"step\":" + String(Program_run_step + 1);
  json += ",\"step_total\":" + String(Program_run_size);
  json += ",\"step_label\":\"" + String(step_label) + "\"";
  json += ",\"status\":" + String(Program_run_state);
  json += ",\"status_name\":\"" + String(Prog_Run_Names[Program_run_state]) + "\"";
  json += ",\"program_name\":\"" + String(Program_run_name ? Program_run_name : "") + "\"";
  json += ",\"curr_time\":\"" + curr_time + "\"";
  json += ",\"prog_start\":\"" + prog_start + "\"";
  json += ",\"prog_end\":\"" + prog_end + "\"";
  json += "}";

  ws.textAll(json);
}

void handle_ws_message(AsyncWebSocketClient *client, uint8_t *data, size_t len) {
  String msg;
  for (size_t i = 0; i < len; i++) msg += (char)data[i];

  // Parse action from {"type":"command","action":"xxx"}
  int ai = msg.indexOf("\"action\"");
  if (ai < 0) return;
  int q1 = msg.indexOf("\"", ai + 9);
  int q2 = msg.indexOf("\"", q1 + 1);
  if (q1 < 0 || q2 <= q1) return;
  String action = msg.substring(q1 + 1, q2);

  bool ok = true;
  String error = "";

  // Don't call program functions directly from AsyncTCP task.
  // Set a flag that the FreeRTOS program loop picks up safely.
  if (action == "start") {
    if (Program_run_state == PR_PAUSED) ws_pending_cmd = WS_CMD_RESUME;
    else if (Program_run_state == PR_READY) ws_pending_cmd = WS_CMD_START;
    else { ok = false; error = "No program ready"; }
  } else if (action == "resume") {
    if (Program_run_state == PR_PAUSED) ws_pending_cmd = WS_CMD_RESUME;
    else { ok = false; error = "Not paused"; }
  } else if (action == "pause") {
    if (Program_run_state == PR_RUNNING) ws_pending_cmd = WS_CMD_PAUSE;
    else { ok = false; error = "Not running"; }
  } else if (action == "stop") {
    if (Program_run_state == PR_RUNNING || Program_run_state == PR_PAUSED) ws_pending_cmd = WS_CMD_STOP;
    else { ok = false; error = "Not running"; }
  } else if (action == "abort") {
    ws_pending_cmd = WS_CMD_ABORT;
  } else {
    ok = false;
    error = "Unknown action";
  }

  String ack = "{\"type\":\"ack\",\"action\":\"" + action + "\",\"ok\":" + (ok ? "true" : "false");
  if (!ok) ack += ",\"error\":\"" + error + "\"";
  ack += "}";
  client->text(ack);
}

void onWsEvent(AsyncWebSocket *server, AsyncWebSocketClient *client, AwsEventType type, void *arg, uint8_t *data, size_t len) {
  if (type == WS_EVT_CONNECT) {
    // WS auth relies on the SPA requiring login before loading.
    // REST API endpoints still validate Bearer tokens independently.
    DBG dbgLog(LOG_INFO, "[WS] Client %u connected\n", client->id());
  } else if (type == WS_EVT_DISCONNECT) {
    DBG dbgLog(LOG_INFO, "[WS] Client %u disconnected\n", client->id());
  } else if (type == WS_EVT_DATA) {
    AwsFrameInfo *info = (AwsFrameInfo*)arg;
    if (info->final && info->index == 0 && info->len == len && info->opcode == WS_TEXT) {
      handle_ws_message(client, data, len);
    }
  }
}

// Periodic WebSocket push - call from main loop or FreeRTOS task
void ws_loop() {
  unsigned long now_ms = millis();
  if (now_ms - ws_last_push >= WS_PUSH_INTERVAL_MS) {
    ws_last_push = now_ms;
    ws_push_state();
    ws.cleanupClients();
  }
}


/*
** Setup Webserver
**
*/
void SETUP_WebServer(void) {
  init_sessions();

  // WebSocket
  ws.onEvent(onWsEvent);
  server.addHandler(&ws);

  // API: Login (no auth required)
  server.on("/api/login", HTTP_POST, handle_login, NULL, handle_login_body);

  // API: Preferences
  server.on("/api/preferences", HTTP_GET, api_get_preferences);
  server.on("/api/preferences", HTTP_POST, [](AsyncWebServerRequest *request) {
    if (!api_auth(request)) return;
    char *body = (char*)request->_tempObject;
    if (!body) {
      send_json(request, 400, "{\"ok\":false,\"errors\":[\"No body\"]}");
      return;
    }
    // Body was stored by body handler, process it
    api_post_preferences(request);
  }, NULL, api_post_preferences_body);

  // API: Programs
  server.on("/api/programs", HTTP_GET, api_get_programs);
  server.on("/api/programs/upload", HTTP_POST, [](AsyncWebServerRequest *request) {
    if (!api_auth(request)) return;
    send_json(request, 200, "{\"ok\":true}");
  }, api_handle_upload);

  // API: Logs
  server.on("/api/logs", HTTP_GET, api_get_logs);

  // API: Debug
  server.on("/api/debug", HTTP_GET, api_get_debug);

  // API: Chart data
  server.on("/api/chart-data", HTTP_GET, api_get_chart_data);

  // API: LCD screenshot
  server.on("/api/lcd-screenshot", HTTP_GET, api_get_lcd_screenshot);

  // API: Flash firmware
  server.on("/api/flash", HTTP_POST,
    [](AsyncWebServerRequest *request) {
      if (!api_auth(request)) return;
    },
    [](AsyncWebServerRequest *request, const String& filename, size_t index, uint8_t *data, size_t len, bool final) {
      api_handle_flash(request, filename, index, data, len, final);
    }
  );

  server.onNotFound([](AsyncWebServerRequest *request) {
    String url = request->url();

    // Route: /api/programs/:name/load
    if (url.startsWith("/api/programs/") && url.endsWith("/load") && request->method() == HTTP_POST) {
      api_load_program(request);
      return;
    }

    // Route: DELETE /api/programs/:name
    if (url.startsWith("/api/programs/") && request->method() == HTTP_DELETE) {
      api_delete_program(request);
      return;
    }

    // Route: GET /api/programs/:name (raw file)
    if (url.startsWith("/api/programs/") && request->method() == HTTP_GET) {
      api_get_program_file(request);
      return;
    }

    // Route: GET /api/logs/:name
    if (url.startsWith("/api/logs/") && request->method() == HTTP_GET) {
      api_get_log_file(request);
      return;
    }

    // API 404
    if (url.startsWith("/api/") || url.startsWith("/ws")) {
      request->send(404, "application/json", "{\"error\":\"Not found\"}");
      return;
    }

    // Static file serving with gzip support
    // Only .gz files exist on SPIFFS (originals deleted at build time)
    String path = url;
    if (path.endsWith("/")) path += "index.html";

    String gz_path = "/www" + path + ".gz";
    DBG dbgLog(LOG_DEBUG, "[HTTP] Static: %s -> %s\n", url.c_str(), gz_path.c_str());
    if (SPIFFS.exists(gz_path)) {
      const char *mime = "application/octet-stream";
      if (path.endsWith(".js")) mime = "application/javascript";
      else if (path.endsWith(".css")) mime = "text/css";
      else if (path.endsWith(".html")) mime = "text/html";
      else if (path.endsWith(".json")) mime = "application/json";
      else if (path.endsWith(".svg")) mime = "image/svg+xml";
      else if (path.endsWith(".png")) mime = "image/png";
      else if (path.endsWith(".ico")) mime = "image/x-icon";

      DBG dbgLog(LOG_DEBUG, "[HTTP] Serving: %s as %s\n", gz_path.c_str(), mime);
      AsyncWebServerResponse *response = request->beginResponse(SPIFFS, gz_path, mime);
      response->addHeader("Content-Encoding", "gzip");
      request->send(response);
      return;
    }

    DBG dbgLog(LOG_DEBUG, "[HTTP] Not found on SPIFFS: %s\n", gz_path.c_str());
    // SPA catch-all: serve index.html.gz for client-side routing
    if (SPIFFS.exists("/www/index.html.gz")) {
      AsyncWebServerResponse *response = request->beginResponse(SPIFFS, "/www/index.html.gz", "text/html");
      response->addHeader("Content-Encoding", "gzip");
      request->send(response);
      return;
    }

    request->send(404, "text/plain", "Not found");
  });

  // Start server
  server.begin();
  DBG dbgLog(LOG_INFO, "[HTTP] Web server started\n");
}


// Stop/disable web server
//
void STOP_WebServer() {
  server.end();
}
