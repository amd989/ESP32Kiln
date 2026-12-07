/**
 * Dev-only mock of the ESP32Kiln firmware API, for working on the UI without a kiln.
 *
 * Enabled by KILN_MOCK=1 (see vite.config.ts). Only runs under `vite` dev server,
 * never in `vite build`, so none of this reaches data/www.
 *
 * Mirrors ESP32Kiln_http.ino: same routes, JSON shapes, status codes and
 * WebSocket messages. Any username/password logs in. State lives in memory;
 * programs are seeded from ../data/programs but never written back to disk.
 *
 * The firing simulation runs in real time because the dashboard aligns live
 * temperatures to the profile using wall-clock minutes. Use the bundled
 * "mock_quick.txt" program (~8 min) to watch a full cycle.
 */
import fs from "node:fs";
import path from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin, Connect } from "vite";
import { WebSocketServer, WebSocket } from "ws";

// Program_run_state values and names from ESP32Kiln.h
const PR = { NONE: 0, READY: 1, RUNNING: 2, PAUSED: 3, ABORTED: 4, ENDED: 5 } as const;
const PR_NAMES = ["unknown", "Ready", "Running", "Paused", "Aborted", "Ended", "Waiting", "Calibrating"];

const ROOM_TEMP = 22;
const TICK_MS = 1000;
const WS_PUSH_MS = 2000; // WS_PUSH_INTERVAL_MS in firmware
const MAX_PROG_FILE_SIZE = 10240;
const MOCK_TOKEN = "mock-session-token";

interface Step {
  temp: number;
  togo: number; // minutes
  dwell: number; // minutes
}

interface MockFile {
  content: string;
}

// Firmware defaults from Setup_prefs() in ESP32Kiln_prefs.ino
const DEFAULT_PREFS: Record<string, string | number> = {
  WiFi_SSID: "",
  WiFi_Password: "",
  WiFi_Mode: 1,
  WiFi_Retry_cnt: 6,
  WiFi_AP_Name: "pidkiln",
  WiFi_AP_Username: "admin",
  WiFi_AP_Pass: "",
  Auth_Username: "admin",
  Auth_Password: "hotashell",
  NTP_Server1: "pool.ntp.org",
  NTP_Server2: "",
  NTP_Server3: "",
  GMT_Offset_sec: 0,
  Daylight_Offset_sec: 0,
  Initial_Date: "2021-11-18",
  Initial_Time: "00:00:00",
  PID_Algorithm: 5,
  PID_Window: 5000,
  PID_Kp: 10.0,
  PID_Ki: 0.2,
  PID_Kd: 0.1,
  PID_POE: 0,
  PID_Temp_Threshold: -1,
  PID_MeasureInterval: 500,
  LOG_Window: 30,
  LOG_Files_Limit: 40,
  MIN_Temperature: 10,
  MAX_Temperature: 1350,
  MAX_Housing_Temperature: 130,
  Thermal_Runaway: 130,
  Alarm_Timeout: 0,
  MAX31855_Error_Grace_Count: 0,
  DBG_Serial: 1,
  DBG_Syslog: 0,
  DBG_Syslog_Srv: "",
  DBG_Syslog_Port: 0,
};

const QUICK_PROGRAM = `# Mock quick test (about 8 minutes)
# Dev-only program from the mock kiln: short ramp, dwell, cool step
100:3:2
60:3:0
`;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

// strftime("%F %T") in local time, which the client parses with Date.parse
function fmtDateTime(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function logBaseName(d: Date): string {
  return `${String(d.getFullYear()).slice(2)}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function parseProgram(content: string): Step[] | null {
  const steps: Step[] = [];
  for (const raw of content.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^(\d+):(\d+):(\d+)$/.exec(line);
    if (!m) return null;
    steps.push({ temp: +m[1], togo: +m[2], dwell: +m[3] });
  }
  return steps.length > 0 && steps.length <= 40 ? steps : null;
}

function firstLine(content: string): string {
  return content.split("\n")[0].trim();
}

class MockKiln {
  prefs = { ...DEFAULT_PREFS };
  programs = new Map<string, MockFile>();
  logs = new Map<string, MockFile>();

  status: number = PR.NONE;
  programName = "";
  steps: Step[] = [];
  startTemp = ROOM_TEMP;
  runStart = 0; // epoch ms
  runEnd = 0; // epoch ms (estimated)
  pausedAt = 0;
  pausedTotal = 0;

  kilnTemp = ROOM_TEMP;
  setTemp = 0;
  tempIncr = 0;
  heatPct = 0;
  stepIdx = 0;
  stepLabel = "unknown";

  csvName = "";
  lastCsvWrite = 0;

  constructor(programsDir: string) {
    if (fs.existsSync(programsDir)) {
      for (const f of fs.readdirSync(programsDir)) {
        if (f.endsWith(".txt")) {
          this.programs.set(f, { content: fs.readFileSync(path.join(programsDir, f), "utf8").replace(/\r\n/g, "\n") });
        }
      }
    }
    this.programs.set("mock_quick.txt", { content: QUICK_PROGRAM });
    this.seedLogs();
  }

  private seedLogs() {
    const start = new Date(Date.now() - 26 * 3600 * 1000);
    const base = logBaseName(start);
    let csv = "Date,Temperature,Housing";
    let t = ROOM_TEMP;
    for (let i = 0; i <= 120; i++) {
      const at = new Date(start.getTime() + i * 30_000);
      t = i < 80 ? ROOM_TEMP + i * 1.6 : t - 0.8;
      csv += `\n${fmtDateTime(at)},${Math.round(t)},${Math.round(ROOM_TEMP + (t - ROOM_TEMP) * 0.05)}`;
    }
    this.logs.set(`${base}.csv`, { content: csv });
    this.logs.set(`${base}.log`, {
      content: [
        "Program name: program1.txt",
        "Program desc: # Short, clear description of the program.",
        `Started at: ${fmtDateTime(start)}`,
        "PID values. Kp:10.00 Ki:0.20 Kd:0.10",
        `Start temperature: ${ROOM_TEMP}.0C`,
        `CSV filename: /logs/${base}.csv`,
        "-=-=-= Starting program =-=-=-=-",
        `Program ended at: ${fmtDateTime(new Date(start.getTime() + 3600_000))}`,
        "End temperature: 87.0C",
        "",
      ].join("\n"),
    });
  }

  load(name: string): boolean {
    if (this.status === PR.RUNNING || this.status === PR.PAUSED) return false;
    const file = this.programs.get(name);
    const steps = file && parseProgram(file.content);
    if (!steps) return false;
    this.programName = name;
    this.steps = steps;
    this.status = PR.READY;
    this.runStart = 0;
    this.runEnd = 0;
    this.stepIdx = 0;
    return true;
  }

  command(action: string): { ok: boolean; error?: string } {
    switch (action) {
      case "start":
        if (this.status === PR.PAUSED) return this.command("resume");
        if (this.status !== PR.READY) return { ok: false, error: "No program ready" };
        this.start();
        return { ok: true };
      case "resume":
        if (this.status !== PR.PAUSED) return { ok: false, error: "Not paused" };
        this.pausedTotal += Date.now() - this.pausedAt;
        this.runEnd += Date.now() - this.pausedAt;
        this.status = PR.RUNNING;
        this.appendLog(`Resumed at: ${fmtDateTime(new Date())}`);
        return { ok: true };
      case "pause":
        if (this.status !== PR.RUNNING) return { ok: false, error: "Not running" };
        this.pausedAt = Date.now();
        this.status = PR.PAUSED;
        this.appendLog(`Paused at: ${fmtDateTime(new Date())}`);
        return { ok: true };
      case "stop":
        if (this.status !== PR.RUNNING && this.status !== PR.PAUSED) return { ok: false, error: "Not running" };
        this.finish(PR.ENDED);
        return { ok: true };
      case "abort":
        this.finish(PR.ABORTED);
        return { ok: true };
      default:
        return { ok: false, error: "Unknown action" };
    }
  }

  private start() {
    const now = new Date();
    this.status = PR.RUNNING;
    this.startTemp = Math.round(this.kilnTemp);
    this.runStart = now.getTime();
    this.pausedTotal = 0;
    this.runEnd = this.runStart + this.steps.reduce((ms, s) => ms + (s.togo + s.dwell) * 60_000, 0);
    const base = logBaseName(now);
    this.csvName = `${base}.csv`;
    this.logs.set(this.csvName, { content: "Date,Temperature,Housing" });
    this.logs.set(`${base}.log`, {
      content: [
        `Program name: ${this.programName}`,
        `Program desc: ${firstLine(this.programs.get(this.programName)?.content ?? "")}`,
        `Started at: ${fmtDateTime(now)}`,
        `Possible end at: ${fmtDateTime(new Date(this.runEnd))}`,
        `PID values. Kp:${Number(this.prefs.PID_Kp).toFixed(2)} Ki:${Number(this.prefs.PID_Ki).toFixed(2)} Kd:${Number(this.prefs.PID_Kd).toFixed(2)}`,
        `Start temperature: ${this.kilnTemp.toFixed(1)}C`,
        `CSV filename: /logs/${this.csvName}`,
        "-=-=-= Starting program =-=-=-=-",
        "",
      ].join("\n"),
    });
    this.lastCsvWrite = 0;
  }

  private finish(state: number) {
    if (this.status === PR.RUNNING || this.status === PR.PAUSED) {
      this.appendLog(`Program ended at: ${fmtDateTime(new Date())}\nEnd temperature: ${this.kilnTemp.toFixed(1)}C`);
    }
    this.status = state;
    this.csvName = "";
  }

  private appendLog(line: string) {
    if (!this.csvName) return;
    const log = this.logs.get(this.csvName.replace(/\.csv$/, ".log"));
    if (log) log.content += `${line}\n`;
  }

  // Elapsed program minutes, excluding paused time
  private elapsedMin(): number {
    const pausedNow = this.status === PR.PAUSED ? Date.now() - this.pausedAt : 0;
    return (Date.now() - this.runStart - this.pausedTotal - pausedNow) / 60_000;
  }

  // Recompute setpoint, step and label from the program clock (no physics)
  updateProgram() {
    if (this.status === PR.RUNNING) {
      const t = this.elapsedMin();
      let acc = 0;
      let prevTemp = this.startTemp;
      let found = false;
      for (let i = 0; i < this.steps.length; i++) {
        const s = this.steps[i];
        if (t < acc + s.togo) {
          const frac = s.togo > 0 ? (t - acc) / s.togo : 1;
          this.setTemp = prevTemp + (s.temp - prevTemp) * frac;
          this.tempIncr = s.togo > 0 ? (s.temp - prevTemp) / s.togo : 0;
          this.stepIdx = i;
          found = true;
          break;
        }
        acc += s.togo;
        if (t < acc + s.dwell) {
          this.setTemp = s.temp;
          this.tempIncr = 0;
          this.stepIdx = i;
          found = true;
          break;
        }
        acc += s.dwell;
        prevTemp = s.temp;
      }
      if (!found) {
        this.finish(PR.ENDED);
      }
      this.stepLabel = this.tempIncr === 0 ? "Dwell" : "Running";
    } else {
      this.stepLabel = PR_NAMES[this.status];
    }
  }

  tick() {
    this.updateProgram();
    const heating = this.status === PR.RUNNING;
    const target = heating ? this.setTemp : ROOM_TEMP;
    const err = target - this.kilnTemp;
    this.heatPct = heating ? Math.max(0, Math.min(100, err * 8 + 20)) : 0;
    // Kiln follows the setpoint when heating, cools slowly otherwise
    const rate = heating ? (err > 0 ? 0.18 : 0.03) : 0.01;
    this.kilnTemp += err * rate + (Math.random() - 0.5) * 0.3;

    if (this.csvName && Date.now() - this.lastCsvWrite >= Number(this.prefs.LOG_Window) * 1000) {
      this.lastCsvWrite = Date.now();
      const csv = this.logs.get(this.csvName);
      if (csv) csv.content += `\n${fmtDateTime(new Date())},${Math.round(this.kilnTemp)},${Math.round(this.caseTemp())}`;
    }
  }

  caseTemp(): number {
    return ROOM_TEMP + (this.kilnTemp - ROOM_TEMP) * 0.05;
  }

  stateMessage() {
    return {
      type: "state",
      kiln_temp: +this.kilnTemp.toFixed(1),
      set_temp: +this.setTemp.toFixed(1),
      int_temp: +(ROOM_TEMP + 6 + (this.kilnTemp - ROOM_TEMP) * 0.02).toFixed(1),
      case_temp: +this.caseTemp().toFixed(1),
      heat_pct: +this.heatPct.toFixed(1),
      temp_incr: +this.tempIncr.toFixed(1),
      step: this.stepIdx + 1,
      step_total: this.steps.length,
      step_label: this.stepLabel,
      status: this.status,
      status_name: PR_NAMES[this.status],
      program_name: this.programName,
      curr_time: fmtDateTime(new Date()),
      prog_start: this.runStart ? fmtDateTime(new Date(this.runStart)) : "",
      prog_end: this.runEnd ? fmtDateTime(new Date(this.runEnd)) : "",
    };
  }

  chartData() {
    const profile: { time: number; setpoint: number }[] = [];
    if (this.steps.length) {
      const start = this.status === PR.READY ? Math.round(this.kilnTemp) : this.startTemp;
      profile.push({ time: 0, setpoint: start });
      let elapsed = 0;
      for (const s of this.steps) {
        elapsed += s.togo;
        profile.push({ time: elapsed, setpoint: s.temp });
        elapsed += s.dwell;
        profile.push({ time: elapsed, setpoint: s.temp });
      }
    }
    return {
      program_name: this.programName,
      log_file: this.csvName ? `/logs/${this.csvName}` : "",
      start_time: Math.floor(this.runStart / 1000),
      profile,
    };
  }
}

// --- Fake 128x64 LCD frame for GET /api/lcd-screenshot ---------------------------

const LCD_W = 128;
const LCD_H = 64;

// 3x5 pixel font: five rows per glyph, bit 4 = left column, bit 1 = right column
const FONT_3X5: Record<string, number[]> = {
  "0": [7, 5, 5, 5, 7], "1": [2, 6, 2, 2, 7], "2": [7, 1, 7, 4, 7], "3": [7, 1, 3, 1, 7],
  "4": [5, 5, 7, 1, 1], "5": [7, 4, 7, 1, 7], "6": [7, 4, 7, 5, 7], "7": [7, 1, 1, 2, 2],
  "8": [7, 5, 7, 5, 7], "9": [7, 5, 7, 1, 7],
  A: [2, 5, 7, 5, 5], B: [6, 5, 6, 5, 6], C: [3, 4, 4, 4, 3], D: [6, 5, 5, 5, 6],
  E: [7, 4, 6, 4, 7], F: [7, 4, 6, 4, 4], G: [3, 4, 5, 5, 3], H: [5, 5, 7, 5, 5],
  I: [7, 2, 2, 2, 7], J: [1, 1, 1, 5, 2], K: [5, 5, 6, 5, 5], L: [4, 4, 4, 4, 7],
  M: [5, 7, 7, 5, 5], N: [6, 5, 5, 5, 5], O: [2, 5, 5, 5, 2], P: [6, 5, 6, 4, 4],
  Q: [2, 5, 5, 6, 3], R: [6, 5, 6, 5, 5], S: [3, 4, 2, 1, 6], T: [7, 2, 2, 2, 2],
  U: [5, 5, 5, 5, 7], V: [5, 5, 5, 5, 2], W: [5, 5, 7, 7, 5], X: [5, 5, 2, 5, 5],
  Y: [5, 5, 2, 2, 2], Z: [7, 1, 2, 4, 7],
  " ": [0, 0, 0, 0, 0], ":": [0, 2, 0, 2, 0], ".": [0, 0, 0, 0, 2], "-": [0, 0, 7, 0, 0],
  "/": [1, 1, 2, 4, 4], "%": [5, 1, 2, 4, 5], _: [0, 0, 0, 0, 7],
};

function lcdText(px: Uint8Array, x: number, y: number, text: string, scale = 1) {
  for (const ch of text.toUpperCase()) {
    const rows = FONT_3X5[ch] ?? FONT_3X5[" "];
    rows.forEach((bits, ry) => {
      for (let rx = 0; rx < 3; rx++) {
        if (!(bits & (4 >> rx))) continue;
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const px_x = x + rx * scale + sx;
            const px_y = y + ry * scale + sy;
            if (px_x < LCD_W && px_y < LCD_H) px[px_y * LCD_W + px_x] = 1;
          }
        }
      }
    });
    x += 4 * scale;
  }
}

function lcdRect(px: Uint8Array, x: number, y: number, w: number, h: number, fill: boolean) {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      if (fill || yy === y || yy === y + h - 1 || xx === x || xx === x + w - 1) px[yy * LCD_W + xx] = 1;
    }
  }
}

// Rough stand-in for the firmware's main view, as an ASCII PBM (P1) like the real endpoint
function renderLcdPbm(s: ReturnType<MockKiln["stateMessage"]>): string {
  const px = new Uint8Array(LCD_W * LCD_H);
  lcdRect(px, 0, 0, LCD_W, LCD_H, false);
  lcdText(px, 3, 3, "ESP32KILN MOCK");
  lcdText(px, 3, 10, s.program_name ? s.program_name.replace(/\.txt$/, "") : "NO PROGRAM");
  lcdText(px, 3, 19, `${Math.round(s.kiln_temp)}C`, 3);
  lcdText(px, 70, 19, "SET");
  lcdText(px, 70, 26, `${Math.round(s.set_temp)}C`, 2);
  lcdText(px, 3, 39, `${s.status_name}  STEP ${s.step}/${s.step_total}`);
  lcdRect(px, 3, 46, 102, 6, false);
  lcdRect(px, 4, 47, Math.round(s.heat_pct), 4, true);
  lcdText(px, 108, 46, `${Math.round(s.heat_pct)}%`);
  lcdText(px, 3, 55, s.curr_time.slice(11) || "--:--:--");

  let out = `P1\n${LCD_W} ${LCD_H}\n`;
  for (let y = 0; y < LCD_H; y++) {
    out += Array.from(px.subarray(y * LCD_W, (y + 1) * LCD_W)).join("") + "\n";
  }
  return out;
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(typeof body === "string" ? body : JSON.stringify(body));
}

function sendText(res: ServerResponse, body: string) {
  res.statusCode = 200;
  res.setHeader("Content-Type", "text/plain");
  res.end(body);
}

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

// Minimal multipart/form-data parser: returns the first file part
function parseMultipartFile(req: IncomingMessage, body: Buffer): { filename: string; data: Buffer } | null {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(req.headers["content-type"] ?? "");
  if (!m) return null;
  const boundary = Buffer.from(`--${m[1] ?? m[2]}`);
  let pos = body.indexOf(boundary);
  while (pos >= 0) {
    const next = body.indexOf(boundary, pos + boundary.length);
    if (next < 0) break;
    const part = body.subarray(pos + boundary.length + 2, next - 2); // skip CRLF after boundary and before next
    const headerEnd = part.indexOf("\r\n\r\n");
    if (headerEnd >= 0) {
      const headers = part.subarray(0, headerEnd).toString("utf8");
      const fn = /filename="([^"]*)"/i.exec(headers);
      if (fn) return { filename: fn[1], data: part.subarray(headerEnd + 4) };
    }
    pos = next;
  }
  return null;
}

export function kilnMock(): Plugin {
  return {
    name: "esp32kiln-mock",
    apply: "serve",
    configureServer(server) {
      const kiln = new MockKiln(path.resolve(server.config.root, "../data/programs"));
      const timer = setInterval(() => kiln.tick(), TICK_MS);

      const wss = new WebSocketServer({ noServer: true });
      const push = setInterval(() => {
        const msg = JSON.stringify(kiln.stateMessage());
        wss.clients.forEach((c) => c.readyState === WebSocket.OPEN && c.send(msg));
      }, WS_PUSH_MS);

      wss.on("connection", (socket) => {
        socket.send(JSON.stringify(kiln.stateMessage()));
        socket.on("message", (raw) => {
          let action = "";
          try {
            action = JSON.parse(raw.toString()).action ?? "";
          } catch {
            return;
          }
          const r = kiln.command(action);
          kiln.updateProgram();
          socket.send(JSON.stringify({ type: "ack", action, ok: r.ok, ...(r.error ? { error: r.error } : {}) }));
          socket.send(JSON.stringify(kiln.stateMessage()));
        });
      });

      // Vite's HMR socket uses the "vite-hmr" subprotocol on its own handler; only claim /ws
      server.httpServer?.on("upgrade", (req, socket, head) => {
        if (!req.url?.startsWith("/ws") || req.headers["sec-websocket-protocol"] === "vite-hmr") return;
        wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
      });

      server.httpServer?.on("close", () => {
        clearInterval(timer);
        clearInterval(push);
        wss.close();
      });

      const authed = (req: IncomingMessage, res: ServerResponse): boolean => {
        if (req.headers.authorization === `Bearer ${MOCK_TOKEN}`) return true;
        sendJson(res, 401, { error: "Unauthorized" });
        return false;
      };

      const handler: Connect.NextHandleFunction = async (req, res, next) => {
        const url = decodeURIComponent((req.url ?? "").split("?")[0]);
        if (!url.startsWith("/api/")) return next();
        const method = req.method ?? "GET";

        try {
          if (url === "/api/login" && method === "POST") {
            const body = JSON.parse((await readBody(req)).toString() || "{}");
            if (!body.user || !body.pass) return sendJson(res, 401, { error: "Invalid credentials" });
            return sendJson(res, 200, { token: MOCK_TOKEN });
          }

          if (!authed(req, res)) return;

          if (url === "/api/preferences" && method === "GET") return sendJson(res, 200, kiln.prefs);
          if (url === "/api/preferences" && method === "POST") {
            const body = JSON.parse((await readBody(req)).toString() || "{}");
            const errors: string[] = [];
            for (const [k, v] of Object.entries(body)) {
              if (k === "save") continue;
              if (!(k in kiln.prefs)) continue;
              const cur = kiln.prefs[k];
              if (typeof cur === "number") {
                const n = Number(v);
                if (Number.isNaN(n)) errors.push(k);
                else kiln.prefs[k] = n;
              } else {
                kiln.prefs[k] = String(v);
              }
            }
            return sendJson(res, 200, errors.length ? { ok: false, errors } : { ok: true });
          }

          if (url === "/api/programs" && method === "GET") {
            const list = [...kiln.programs.entries()]
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([name, f]) => ({ name, size: Buffer.byteLength(f.content), description: firstLine(f.content) }));
            return sendJson(res, 200, list);
          }

          if (url === "/api/programs/upload" && method === "POST") {
            const body = await readBody(req);
            if (body.length > MAX_PROG_FILE_SIZE + 1024) return sendJson(res, 406, { error: "File too large" });
            const file = parseMultipartFile(req, body);
            if (!file || !/^[\w.-]+$/.test(file.filename) || file.filename === "index.html") {
              return sendJson(res, 406, { error: "Invalid filename" });
            }
            const content = file.data.toString("utf8").replace(/\r\n/g, "\n");
            if (!parseProgram(content)) return sendJson(res, 400, { error: "Invalid program structure" });
            kiln.programs.set(file.filename, { content });
            return sendJson(res, 200, { ok: true });
          }

          const loadMatch = /^\/api\/programs\/([^/]+)\/load$/.exec(url);
          if (loadMatch && method === "POST") {
            return kiln.load(loadMatch[1])
              ? sendJson(res, 200, { ok: true })
              : sendJson(res, 400, { ok: false, error: "Failed to load program" });
          }

          const progMatch = /^\/api\/programs\/([^/]+)$/.exec(url);
          if (progMatch && method === "DELETE") {
            return kiln.programs.delete(progMatch[1])
              ? sendJson(res, 200, { ok: true })
              : sendJson(res, 404, { error: "Program not found" });
          }
          if (progMatch && method === "GET") {
            const f = kiln.programs.get(progMatch[1]);
            return f ? sendText(res, f.content) : sendJson(res, 404, { error: "Not found" });
          }

          if (url === "/api/logs" && method === "GET") {
            const list = [...kiln.logs.entries()]
              .sort(([a], [b]) => b.localeCompare(a))
              .map(([name, f]) => ({
                name,
                size: Buffer.byteLength(f.content),
                description: name.endsWith(".log") ? firstLine(f.content) : "",
              }));
            return sendJson(res, 200, list);
          }
          const logMatch = /^\/api\/logs\/([^/]+)$/.exec(url);
          if (logMatch && method === "GET") {
            const f = kiln.logs.get(logMatch[1]);
            return f ? sendText(res, f.content) : sendJson(res, 404, { error: "Not found" });
          }

          if (url === "/api/debug" && method === "GET") {
            return sendJson(res, 200, {
              version: "1.5-mock 2026-12-04",
              chip_id: "A1B2C3D4E5F6",
              chip_model: "ESP32-D0WD-V3 (mock)",
              chip_rev: 3,
              chip_cores: 2,
              cpu_freq: 240,
              sdk_version: "v5.1.4-mock",
              mac_address: "00:00:5E:00:53:01",
              flash_size: 4.0,
              flash_freq: 80.0,
              flash_mode: "2",
              sketch_size: 1217.4,
              sketch_free: 62.6,
              heap_total: 320.0,
              heap_free: +(180 + Math.random() * 10).toFixed(1),
              heap_min_free: 151.3,
              psram_total: 0.0,
              psram_free: 0.0,
              spiffs_total: 1345.5,
              spiffs_used: 286.2,
            });
          }

          if (url === "/api/chart-data" && method === "GET") return sendJson(res, 200, kiln.chartData());

          if (url === "/api/lcd-screenshot" && method === "GET") {
            res.statusCode = 200;
            res.setHeader("Content-Type", "image/x-portable-bitmap");
            res.setHeader("Cache-Control", "no-store");
            return res.end(renderLcdPbm(kiln.stateMessage()));
          }

          if (url === "/api/flash" && method === "POST") {
            await readBody(req);
            return sendJson(res, 200, { ok: true });
          }

          return sendJson(res, 404, { error: "Not found" });
        } catch (e) {
          return sendJson(res, 400, { error: e instanceof Error ? e.message : "Bad request" });
        }
      };

      server.middlewares.use(handler);
    },
  };
}
