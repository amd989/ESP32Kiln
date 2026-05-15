# ESP32Kiln UI Overhaul Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the plain HTML web UI with a modern React SPA, add WebSocket for real-time data, JSON REST API for CRUD, and session token authentication.

**Architecture:** kiln-guardian (React/TypeScript/Tailwind SPA) moves into `web/` subfolder. Firmware gets a rewritten `ESP32Kiln_http.ino` with WebSocket + REST API. Gzipped build assets deploy to `data/www/` for SPIFFS upload.

**Tech Stack:** React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, Recharts, ESPAsyncWebServer (AsyncWebSocket), Arduino/ESP32

**Spec:** `docs/superpowers/specs/2026-05-14-ui-overhaul-design.md`

---

## File Structure

### New files (frontend -- under `web/`)

| File | Responsibility |
|------|---------------|
| `web/src/lib/api.ts` | Fetch wrapper with Bearer token auth, base URL detection |
| `web/src/lib/websocket.ts` | WebSocket connection manager, auto-reconnect, state parsing |
| `web/src/contexts/AuthContext.tsx` | Login state, token storage (localStorage), logout |
| `web/src/contexts/KilnContext.tsx` | WebSocket state provider, exposes live kiln data |
| `web/src/pages/Login.tsx` | Login form page |
| `web/src/components/ProtectedRoute.tsx` | Redirects to `/login` if no auth token |

### Modified files (frontend -- under `web/`)

| File | Changes |
|------|---------|
| `web/vite.config.ts` | Output to `../data/www`, gzip plugin, code-splitting |
| `web/package.json` | Remove chart.js/react-chartjs-2/lovable-tagger, add vite-plugin-compression |
| `web/src/App.tsx` | Add AuthContext, KilnContext providers, ProtectedRoute wrapper, Login route |
| `web/src/pages/Index.tsx` | Replace Chart.js with Recharts, consume KilnContext for live data, WebSocket commands |
| `web/src/pages/Profiles.tsx` | Replace mock data with REST API calls |
| `web/src/pages/Logs.tsx` | Replace mock data with REST API calls |
| `web/src/pages/Preferences.tsx` | Replace mock form with REST API GET/POST, match firmware pref keys |
| `web/src/pages/Debug.tsx` | Replace mock data with REST API call |
| `web/src/pages/Flash.tsx` | Wire form to REST API with auth |
| `web/src/pages/About.tsx` | Fetch version from `/api/debug` |
| `web/src/components/Navbar.tsx` | Add logout button |

### Modified files (firmware)

| File | Changes |
|------|---------|
| `ESP32Kiln_http.ino` | Full rewrite: WebSocket handler, REST API, session auth, SPA static serving |
| `ESP32Kiln.h` | Add session token struct/array, WebSocket globals, remove JS CDN defines and template_str |

### Deleted files (from `data/`)

All old HTML/JS/CSS/template files (see spec for full list). Replaced by `data/www/` build output.

---

## Phase 1: Frontend Foundation

### Task 1: Move kiln-guardian into web/ subfolder

**Files:**
- Create: `web/` (entire kiln-guardian source tree)
- Modify: `web/.gitignore`

- [ ] **Step 1: Copy kiln-guardian source into web/**

```bash
cp -r /x/src/kiln-guardian /x/src/ESP32Kiln/web
```

- [ ] **Step 2: Remove node_modules and build artifacts from the copy**

```bash
rm -rf /x/src/ESP32Kiln/web/node_modules /x/src/ESP32Kiln/web/dist /x/src/ESP32Kiln/web/bun.lockb /x/src/ESP32Kiln/web/bun.lock
```

- [ ] **Step 3: Create web/.gitignore**

```gitignore
node_modules/
dist/
```

- [ ] **Step 4: Install dependencies and verify build**

```bash
cd /x/src/ESP32Kiln/web && npm install && npx vite build
```

Expected: Build succeeds, `dist/` folder created.

- [ ] **Step 5: Commit**

```bash
cd /x/src/ESP32Kiln
git add web/
git commit -m "feat: add kiln-guardian web UI source to web/ subfolder"
```

---

### Task 2: Clean up dependencies and configure Vite for SPIFFS deployment

**Files:**
- Modify: `web/package.json`
- Modify: `web/vite.config.ts`

- [ ] **Step 1: Remove unused dependencies**

```bash
cd /x/src/ESP32Kiln/web
npm uninstall chart.js react-chartjs-2 lovable-tagger
```

- [ ] **Step 2: Add gzip compression plugin**

```bash
cd /x/src/ESP32Kiln/web
npm install -D vite-plugin-compression2
```

- [ ] **Step 3: Update vite.config.ts**

Replace the full contents of `web/vite.config.ts` with:

```typescript
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { compression } from "vite-plugin-compression2";

export default defineConfig({
  server: {
    host: "::",
    port: 8080,
    proxy: {
      "/api": "http://192.168.1.42",
      "/ws": { target: "ws://192.168.1.42", ws: true },
    },
  },
  plugins: [
    react(),
    compression({
      algorithm: "gzip",
      include: /\.(js|css|html|svg)$/,
      deleteOriginalAssets: true,
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: [
      "react",
      "react-dom",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
      "@tanstack/react-query",
      "@tanstack/query-core",
    ],
  },
  build: {
    outDir: "../data/www",
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ["react", "react-dom", "react-router-dom"],
          query: ["@tanstack/react-query"],
          charts: ["recharts"],
        },
      },
    },
  },
});
```

- [ ] **Step 4: Build and verify output goes to data/www/**

```bash
cd /x/src/ESP32Kiln/web && npx vite build
ls -la /x/src/ESP32Kiln/data/www/
```

Expected: `data/www/index.html`, `data/www/assets/*.js.gz`, `data/www/assets/*.css.gz`

- [ ] **Step 5: Check total size of gzipped output**

```bash
du -sb /x/src/ESP32Kiln/data/www/
```

Expected: Under 250 KB total.

- [ ] **Step 6: Commit**

```bash
cd /x/src/ESP32Kiln
git add web/package.json web/package-lock.json web/vite.config.ts data/www/
git commit -m "feat: configure Vite for SPIFFS deployment with gzip compression"
```

---

## Phase 2: Frontend Auth & Data Layer

### Task 3: Create API service layer

**Files:**
- Create: `web/src/lib/api.ts`

- [ ] **Step 1: Create web/src/lib/api.ts**

```typescript
const BASE_URL = "";

function getToken(): string | null {
  return localStorage.getItem("esp32kiln-token");
}

export function setToken(token: string): void {
  localStorage.setItem("esp32kiln-token", token);
}

export function clearToken(): void {
  localStorage.removeItem("esp32kiln-token");
}

export function isAuthenticated(): boolean {
  return getToken() !== null;
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  if (
    options.body &&
    typeof options.body === "string" &&
    !headers["Content-Type"]
  ) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });

  if (res.status === 401) {
    clearToken();
    window.location.href = "/login";
    throw new Error("Unauthorized");
  }

  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
  }

  const contentType = res.headers.get("Content-Type") || "";
  if (contentType.includes("application/json")) {
    return res.json();
  }
  return res.text() as unknown as T;
}

export const api = {
  login: (user: string, pass: string) =>
    apiFetch<{ token: string }>("/api/login", {
      method: "POST",
      body: JSON.stringify({ user, pass }),
    }),

  getPreferences: () => apiFetch<Record<string, unknown>>("/api/preferences"),

  savePreferences: (prefs: Record<string, unknown>, save: boolean) =>
    apiFetch<{ ok: boolean; errors?: string[] }>("/api/preferences", {
      method: "POST",
      body: JSON.stringify({ ...prefs, save }),
    }),

  getPrograms: () =>
    apiFetch<{ name: string; size: number; description: string }[]>(
      "/api/programs"
    ),

  loadProgram: (name: string) =>
    apiFetch<{ ok: boolean }>(`/api/programs/${encodeURIComponent(name)}/load`, {
      method: "POST",
    }),

  deleteProgram: (name: string) =>
    apiFetch<{ ok: boolean }>(`/api/programs/${encodeURIComponent(name)}`, {
      method: "DELETE",
    }),

  getProgramFile: (name: string) =>
    apiFetch<string>(`/api/programs/${encodeURIComponent(name)}`),

  uploadProgram: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return apiFetch<{ ok: boolean }>("/api/programs/upload", {
      method: "POST",
      body: form,
    });
  },

  getLogs: () =>
    apiFetch<{ name: string; size: number; description: string }[]>(
      "/api/logs"
    ),

  getLogFile: (name: string) =>
    apiFetch<string>(`/api/logs/${encodeURIComponent(name)}`),

  getDebug: () => apiFetch<Record<string, unknown>>("/api/debug"),

  getChartData: () =>
    apiFetch<{ points: unknown[]; log_file: string; program_name: string }>(
      "/api/chart-data"
    ),

  flashFirmware: (file: File) => {
    const form = new FormData();
    form.append("firmware", file);
    return apiFetch<string>("/api/flash", {
      method: "POST",
      body: form,
    });
  },
};
```

- [ ] **Step 2: Commit**

```bash
cd /x/src/ESP32Kiln
git add web/src/lib/api.ts
git commit -m "feat: add API service layer with token auth"
```

---

### Task 4: Create WebSocket manager

**Files:**
- Create: `web/src/lib/websocket.ts`

- [ ] **Step 1: Create web/src/lib/websocket.ts**

```typescript
export interface KilnState {
  type: "state";
  kiln_temp: number;
  set_temp: number;
  int_temp: number;
  case_temp: number;
  heat_pct: number;
  temp_incr: number;
  step: number;
  step_total: number;
  step_label: string;
  status: number;
  status_name: string;
  program_name: string;
  curr_time: string;
  prog_start: string;
  prog_end: string;
}

export interface AckMessage {
  type: "ack";
  action: string;
  ok: boolean;
  error?: string;
}

type WsMessage = KilnState | AckMessage;
type StateCallback = (state: KilnState) => void;
type AckCallback = (ack: AckMessage) => void;

export class KilnWebSocket {
  private ws: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private stateListeners: Set<StateCallback> = new Set();
  private ackListeners: Set<AckCallback> = new Set();
  private token: string;

  constructor(token: string) {
    this.token = token;
  }

  connect(): void {
    if (this.ws?.readyState === WebSocket.OPEN) return;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${protocol}//${window.location.host}/ws?token=${this.token}`;
    this.ws = new WebSocket(url);

    this.ws.onmessage = (event) => {
      try {
        const msg: WsMessage = JSON.parse(event.data);
        if (msg.type === "state") {
          this.stateListeners.forEach((cb) => cb(msg));
        } else if (msg.type === "ack") {
          this.ackListeners.forEach((cb) => cb(msg));
        }
      } catch {
        // ignore malformed messages
      }
    };

    this.ws.onclose = () => {
      this.scheduleReconnect();
    };

    this.ws.onerror = () => {
      this.ws?.close();
    };
  }

  disconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }

  sendCommand(action: string): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "command", action }));
    }
  }

  onState(cb: StateCallback): () => void {
    this.stateListeners.add(cb);
    return () => this.stateListeners.delete(cb);
  }

  onAck(cb: AckCallback): () => void {
    this.ackListeners.add(cb);
    return () => this.ackListeners.delete(cb);
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, 3000);
  }
}
```

- [ ] **Step 2: Commit**

```bash
cd /x/src/ESP32Kiln
git add web/src/lib/websocket.ts
git commit -m "feat: add WebSocket manager with auto-reconnect"
```

---

### Task 5: Create AuthContext and Login page

**Files:**
- Create: `web/src/contexts/AuthContext.tsx`
- Create: `web/src/pages/Login.tsx`
- Create: `web/src/components/ProtectedRoute.tsx`

- [ ] **Step 1: Create web/src/contexts/AuthContext.tsx**

```typescript
import { createContext, useContext, useState, useCallback, type ReactNode } from "react";
import { api, setToken, clearToken, isAuthenticated } from "@/lib/api";

interface AuthContextType {
  authenticated: boolean;
  login: (user: string, pass: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authenticated, setAuthenticated] = useState(isAuthenticated);

  const login = useCallback(async (user: string, pass: string) => {
    const { token } = await api.login(user, pass);
    setToken(token);
    setAuthenticated(true);
  }, []);

  const logout = useCallback(() => {
    clearToken();
    setAuthenticated(false);
  }, []);

  return (
    <AuthContext.Provider value={{ authenticated, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
```

- [ ] **Step 2: Create web/src/components/ProtectedRoute.tsx**

```typescript
import { Navigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { authenticated } = useAuth();
  if (!authenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
}
```

- [ ] **Step 3: Create web/src/pages/Login.tsx**

```typescript
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Flame } from "lucide-react";

const Login = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(user, pass);
      navigate("/", { replace: true });
    } catch {
      setError("Invalid credentials");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="max-w-sm w-full">
        <CardContent className="p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="flex justify-center">
              <div className="h-12 w-12 rounded-xl bg-primary/15 flex items-center justify-center">
                <Flame className="h-6 w-6 text-primary" />
              </div>
            </div>
            <h1 className="font-heading text-xl font-bold">ESP32Kiln</h1>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="user">Username</Label>
              <Input
                id="user"
                value={user}
                onChange={(e) => setUser(e.target.value)}
                autoComplete="username"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pass">Password</Label>
              <Input
                id="pass"
                type="password"
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
            {error && (
              <p className="text-sm text-destructive">{error}</p>
            )}
            <Button type="submit" className="w-full font-heading" disabled={loading}>
              {loading ? "Signing in..." : "Sign In"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default Login;
```

- [ ] **Step 4: Commit**

```bash
cd /x/src/ESP32Kiln
git add web/src/contexts/AuthContext.tsx web/src/components/ProtectedRoute.tsx web/src/pages/Login.tsx
git commit -m "feat: add AuthContext, ProtectedRoute, and Login page"
```

---

### Task 6: Create KilnContext (WebSocket state provider)

**Files:**
- Create: `web/src/contexts/KilnContext.tsx`

- [ ] **Step 1: Create web/src/contexts/KilnContext.tsx**

```typescript
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import { KilnWebSocket, type KilnState, type AckMessage } from "@/lib/websocket";

const DEFAULT_STATE: KilnState = {
  type: "state",
  kiln_temp: 0,
  set_temp: 0,
  int_temp: 0,
  case_temp: 0,
  heat_pct: 0,
  temp_incr: 0,
  step: 0,
  step_total: 0,
  step_label: "unknown",
  status: 0,
  status_name: "unknown",
  program_name: "",
  curr_time: "",
  prog_start: "",
  prog_end: "",
};

interface KilnContextType {
  state: KilnState;
  sendCommand: (action: string) => void;
  lastAck: AckMessage | null;
}

const KilnContext = createContext<KilnContextType | null>(null);

export function KilnProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<KilnState>(DEFAULT_STATE);
  const [lastAck, setLastAck] = useState<AckMessage | null>(null);
  const wsRef = useRef<KilnWebSocket | null>(null);

  useEffect(() => {
    const token = localStorage.getItem("esp32kiln-token");
    if (!token) return;

    const ws = new KilnWebSocket(token);
    wsRef.current = ws;

    const unsub1 = ws.onState(setState);
    const unsub2 = ws.onAck(setLastAck);
    ws.connect();

    return () => {
      unsub1();
      unsub2();
      ws.disconnect();
      wsRef.current = null;
    };
  }, []);

  const sendCommand = useCallback((action: string) => {
    wsRef.current?.sendCommand(action);
  }, []);

  return (
    <KilnContext.Provider value={{ state, sendCommand, lastAck }}>
      {children}
    </KilnContext.Provider>
  );
}

export function useKiln(): KilnContextType {
  const ctx = useContext(KilnContext);
  if (!ctx) throw new Error("useKiln must be used within KilnProvider");
  return ctx;
}
```

- [ ] **Step 2: Commit**

```bash
cd /x/src/ESP32Kiln
git add web/src/contexts/KilnContext.tsx
git commit -m "feat: add KilnContext WebSocket state provider"
```

---

### Task 7: Wire App.tsx with auth, routing, and providers

**Files:**
- Modify: `web/src/App.tsx`
- Modify: `web/src/components/Navbar.tsx`

- [ ] **Step 1: Rewrite web/src/App.tsx**

Replace the full contents with:

```typescript
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import { KilnProvider } from "@/contexts/KilnContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { DashboardLayout } from "@/components/DashboardLayout";
import Login from "./pages/Login";
import Index from "./pages/Index";
import Profiles from "./pages/Profiles";
import Logs from "./pages/Logs";
import Preferences from "./pages/Preferences";
import About from "./pages/About";
import Debug from "./pages/Debug";
import Flash from "./pages/Flash";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route
              path="*"
              element={
                <ProtectedRoute>
                  <KilnProvider>
                    <DashboardLayout>
                      <Routes>
                        <Route path="/" element={<Index />} />
                        <Route path="/profiles" element={<Profiles />} />
                        <Route path="/logs" element={<Logs />} />
                        <Route path="/preferences" element={<Preferences />} />
                        <Route path="/about" element={<About />} />
                        <Route path="/debug" element={<Debug />} />
                        <Route path="/flash" element={<Flash />} />
                        <Route path="*" element={<NotFound />} />
                      </Routes>
                    </DashboardLayout>
                  </KilnProvider>
                </ProtectedRoute>
              }
            />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
```

- [ ] **Step 2: Add logout button to Navbar**

In `web/src/components/Navbar.tsx`, add the logout import and button. Add to the imports:

```typescript
import { useAuth } from "@/contexts/AuthContext";
import { LogOut } from "lucide-react";
```

Inside the `Navbar` component, after `const [theme, setTheme] = ...`:

```typescript
const { logout } = useAuth();
```

Add a logout button before the closing `</header>` tag, next to the theme dropdown:

```tsx
<div className="flex items-center gap-1">
  {/* existing DropdownMenu for theme */}
  <Button variant="ghost" size="icon" onClick={logout} className="text-muted-foreground hover:text-foreground">
    <LogOut className="h-4 w-4" />
  </Button>
</div>
```

Wrap the existing theme `<DropdownMenu>` and the new logout button together in the `<div className="flex items-center gap-1">`.

- [ ] **Step 3: Verify the app compiles**

```bash
cd /x/src/ESP32Kiln/web && npx vite build
```

Expected: Build succeeds (pages still have mock data, but auth layer is wired).

- [ ] **Step 4: Commit**

```bash
cd /x/src/ESP32Kiln
git add web/src/App.tsx web/src/components/Navbar.tsx
git commit -m "feat: wire auth, kiln context, and protected routing in App.tsx"
```

---

## Phase 3: Frontend Page Integration

### Task 8: Dashboard page -- replace Chart.js with Recharts and consume live data

**Files:**
- Modify: `web/src/pages/Index.tsx`

- [ ] **Step 1: Rewrite web/src/pages/Index.tsx**

Replace the full contents with:

```typescript
import { Thermometer, Target, Layers, Gauge, Play, Pause, Square, AlertTriangle } from "lucide-react";
import { StatusMetric } from "@/components/StatusMetric";
import { ReadingItem } from "@/components/ReadingItem";
import { Button } from "@/components/ui/button";
import { useKiln } from "@/contexts/KilnContext";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

const Index = () => {
  const { state, sendCommand } = useKiln();

  const { data: chartData } = useQuery({
    queryKey: ["chart-data"],
    queryFn: api.getChartData,
    refetchInterval: 30000,
  });

  const isRunning = state.status === 2 || state.status === 6 || state.status === 7;
  const isPaused = state.status === 3;
  const canStart = state.status === 1 || state.status === 3;
  const canPause = isRunning;
  const canStop = isRunning || isPaused;

  return (
    <div className="space-y-6">
      {/* Status Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatusMetric icon={Thermometer} label="Kiln Temperature" value={`${Math.round(state.kiln_temp)}°C`} />
        <StatusMetric icon={Target} label="Target Temperature" value={`${Math.round(state.set_temp)}°C`} />
        <StatusMetric icon={Layers} label="Program Status" value={`Step ${state.step} of ${state.step_total} - ${state.step_label}`} />
        <StatusMetric icon={Gauge} label="Heat Output" value={`${Math.round(state.heat_pct)}%`} />
      </div>

      {/* Main content */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Chart */}
        <div className="xl:col-span-8 rounded-lg border border-border bg-card p-4">
          <h2 className="font-heading text-sm font-semibold text-foreground mb-4">
            Temperature Profile{state.program_name ? `: ${state.program_name}` : ""}
          </h2>
          <div className="h-[400px] md:h-[500px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData?.points ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(0, 0%, 20%)" />
                <XAxis dataKey="time" tick={{ fill: "hsl(0, 0%, 45%)", fontSize: 10 }} />
                <YAxis tick={{ fill: "hsl(0, 0%, 45%)", fontSize: 10 }} label={{ value: "°C", position: "insideLeft" }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="setpoint" name="Set Profile" stroke="hsl(211, 80%, 55%)" dot={false} strokeWidth={2} />
                <Line type="monotone" dataKey="actual" name="Actual Temp" stroke="hsl(11, 78%, 57%)" dot={false} strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right sidebar */}
        <div className="xl:col-span-4 space-y-6">
          {/* Program Control */}
          <div className="rounded-lg border border-border bg-card p-4">
            <h2 className="font-heading text-sm font-semibold text-foreground mb-4">Program Control</h2>
            <div className="space-y-2">
              <Button
                onClick={() => sendCommand(isPaused ? "resume" : "start")}
                disabled={!canStart}
                className="w-full bg-success hover:bg-success/90 text-success-foreground font-heading text-sm"
              >
                <Play className="mr-2 h-4 w-4" /> {isPaused ? "Resume" : "Start"}
              </Button>
              <Button
                onClick={() => sendCommand("pause")}
                disabled={!canPause}
                className="w-full bg-warning hover:bg-warning/90 text-warning-foreground font-heading text-sm"
              >
                <Pause className="mr-2 h-4 w-4" /> Pause
              </Button>
              <Button
                onClick={() => sendCommand("stop")}
                disabled={!canStop}
                variant="default"
                className="w-full font-heading text-sm"
              >
                <Square className="mr-2 h-4 w-4" /> End Program
              </Button>
              <Button
                onClick={() => sendCommand("abort")}
                variant="destructive"
                className="w-full font-heading text-sm"
              >
                <AlertTriangle className="mr-2 h-4 w-4" /> Emergency Stop
              </Button>
            </div>
          </div>

          {/* System Readings */}
          <div className="rounded-lg border border-border bg-card p-4">
            <h2 className="font-heading text-sm font-semibold text-foreground mb-4">System Readings</h2>
            <div className="space-y-2">
              <ReadingItem label="Environment" value={`${Math.round(state.int_temp)}°C`} />
              <ReadingItem label="Housing" value={`${Math.round(state.case_temp)}°C`} />
              <ReadingItem label="Start Time" value={state.prog_start || "--"} />
              <ReadingItem label="ETA" value={state.prog_end || "--"} />
              <ReadingItem label="Current Time" value={state.curr_time || "--"} />
              <ReadingItem label="Temp Change" value={`${state.temp_incr > 0 ? "+" : ""}${state.temp_incr.toFixed(1)}°C/min`} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Index;
```

- [ ] **Step 2: Verify build**

```bash
cd /x/src/ESP32Kiln/web && npx vite build
```

- [ ] **Step 3: Commit**

```bash
cd /x/src/ESP32Kiln
git add web/src/pages/Index.tsx
git commit -m "feat: dashboard uses Recharts and live WebSocket data"
```

---

### Task 9: Profiles page -- wire to REST API

**Files:**
- Modify: `web/src/pages/Profiles.tsx`

- [ ] **Step 1: Rewrite web/src/pages/Profiles.tsx**

Replace the full contents with:

```typescript
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FileText, Download, Trash2, Upload } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useRef } from "react";
import { toast } from "sonner";

const Profiles = () => {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const { data: programs = [], isLoading } = useQuery({
    queryKey: ["programs"],
    queryFn: api.getPrograms,
  });

  const loadMutation = useMutation({
    mutationFn: api.loadProgram,
    onSuccess: () => toast.success("Program loaded"),
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: api.deleteProgram,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      toast.success("Program deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const uploadMutation = useMutation({
    mutationFn: api.uploadProgram,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      toast.success("Program uploaded");
      if (fileRef.current) fileRef.current.value = "";
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const handleUpload = (e: React.FormEvent) => {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (file) uploadMutation.mutate(file);
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Temperature Profiles" breadcrumbs={[{ label: "Profiles" }]} />

      <div className="rounded-lg border border-border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="font-heading text-xs">Name</TableHead>
              <TableHead className="font-heading text-xs">Size</TableHead>
              <TableHead className="font-heading text-xs">Description</TableHead>
              <TableHead className="font-heading text-xs text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">Loading...</TableCell></TableRow>
            ) : programs.map((p) => (
              <TableRow key={p.name}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary" />
                    <span className="font-mono text-sm">{p.name}</span>
                  </div>
                </TableCell>
                <TableCell className="font-mono text-sm text-muted-foreground">{p.size}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{p.description}</TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="sm" className="text-primary hover:text-primary" onClick={() => loadMutation.mutate(p.name)}>
                      <Download className="h-3.5 w-3.5 mr-1" /> Load
                    </Button>
                    <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => deleteMutation.mutate(p.name)}>
                      <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="rounded-lg border-2 border-dashed border-warning/40 bg-warning/5 p-6">
        <h2 className="font-heading text-sm font-semibold text-foreground mb-3">
          <Upload className="inline h-4 w-4 mr-2 text-warning" />
          Upload New Program
        </h2>
        <form onSubmit={handleUpload} className="flex flex-col sm:flex-row gap-3">
          <Input type="file" ref={fileRef} name="file" accept=".txt,.ino" className="flex-1" />
          <Button type="submit" className="font-heading text-sm" disabled={uploadMutation.isPending}>
            {uploadMutation.isPending ? "Uploading..." : "Upload"}
          </Button>
        </form>
      </div>
    </div>
  );
};

export default Profiles;
```

- [ ] **Step 2: Commit**

```bash
cd /x/src/ESP32Kiln
git add web/src/pages/Profiles.tsx
git commit -m "feat: profiles page wired to REST API"
```

---

### Task 10: Logs page -- wire to REST API

**Files:**
- Modify: `web/src/pages/Logs.tsx`

- [ ] **Step 1: Rewrite web/src/pages/Logs.tsx**

Replace the full contents with:

```typescript
import { PageHeader } from "@/components/PageHeader";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollText } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

const Logs = () => {
  const { data: logs = [], isLoading } = useQuery({
    queryKey: ["logs"],
    queryFn: api.getLogs,
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Data Logs" breadcrumbs={[{ label: "Logs" }]} />

      <div className="rounded-lg border border-border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="font-heading text-xs">Logfile</TableHead>
              <TableHead className="font-heading text-xs">Size</TableHead>
              <TableHead className="font-heading text-xs">Description</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground">Loading...</TableCell></TableRow>
            ) : logs.map((l) => (
              <TableRow key={l.name}>
                <TableCell>
                  <a href={`/api/logs/${encodeURIComponent(l.name)}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 hover:underline">
                    <ScrollText className="h-4 w-4 text-primary" />
                    <span className="font-mono text-sm">{l.name}</span>
                  </a>
                </TableCell>
                <TableCell className="font-mono text-sm text-muted-foreground">{l.size}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{l.description}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
};

export default Logs;
```

- [ ] **Step 2: Commit**

```bash
cd /x/src/ESP32Kiln
git add web/src/pages/Logs.tsx
git commit -m "feat: logs page wired to REST API"
```

---

### Task 11: Preferences page -- wire to REST API with firmware pref keys

**Files:**
- Modify: `web/src/pages/Preferences.tsx`

- [ ] **Step 1: Rewrite web/src/pages/Preferences.tsx**

Replace the full contents with:

```typescript
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Wifi, Server, Clock, FileText, Sliders, Shield, Activity } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useState, useEffect } from "react";
import { toast } from "sonner";

interface FieldsetProps {
  icon: React.ReactNode;
  legend: string;
  children: React.ReactNode;
}

function Fieldset({ icon, legend, children }: FieldsetProps) {
  return (
    <fieldset className="rounded-lg border border-border bg-card p-5 space-y-4">
      <legend className="font-heading text-sm font-semibold flex items-center gap-2 px-2 text-foreground">
        {icon} {legend}
      </legend>
      {children}
    </fieldset>
  );
}

function FormRow({ label, name, type = "text", value, onChange }: {
  label: string; name: string; type?: string; value: string; onChange: (name: string, value: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
      <Label htmlFor={name} className="text-sm text-muted-foreground">{label}</Label>
      <Input
        id={name}
        name={name}
        type={type}
        value={value}
        onChange={(e) => onChange(name, e.target.value)}
        className="sm:col-span-2 font-mono text-sm"
      />
    </div>
  );
}

const Preferences = () => {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<Record<string, string>>({});

  const { data: prefs } = useQuery({
    queryKey: ["preferences"],
    queryFn: api.getPreferences,
  });

  useEffect(() => {
    if (prefs) {
      const flat: Record<string, string> = {};
      for (const [k, v] of Object.entries(prefs)) {
        flat[k] = String(v ?? "");
      }
      setForm(flat);
    }
  }, [prefs]);

  const onChange = (name: string, value: string) => {
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const saveMutation = useMutation({
    mutationFn: (save: boolean) => api.savePreferences(form, save),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["preferences"] });
      if (res.errors?.length) {
        toast.error(`Errors: ${res.errors.join(", ")}`);
      } else {
        toast.success("Preferences saved");
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const f = (name: string) => form[name] ?? "";

  return (
    <div className="space-y-6">
      <PageHeader title="Preferences" breadcrumbs={[{ label: "Preferences" }]} />

      <div className="space-y-6 max-w-3xl">
        <Fieldset icon={<Wifi className="h-4 w-4 text-primary" />} legend="WiFi">
          <FormRow label="SSID" name="WiFi_SSID" value={f("WiFi_SSID")} onChange={onChange} />
          <FormRow label="Password" name="WiFi_Password" type="password" value={f("WiFi_Password")} onChange={onChange} />
          <FormRow label="Retry Count" name="WiFi_Retry_cnt" type="number" value={f("WiFi_Retry_cnt")} onChange={onChange} />
        </Fieldset>

        <Fieldset icon={<Server className="h-4 w-4 text-primary" />} legend="HTTP Server">
          <FormRow label="Username" name="Auth_Username" value={f("Auth_Username")} onChange={onChange} />
          <FormRow label="Password" name="Auth_Password" type="password" value={f("Auth_Password")} onChange={onChange} />
        </Fieldset>

        <Fieldset icon={<Clock className="h-4 w-4 text-primary" />} legend="Time">
          <FormRow label="NTP Server 1" name="NTP_Server1" value={f("NTP_Server1")} onChange={onChange} />
          <FormRow label="NTP Server 2" name="NTP_Server2" value={f("NTP_Server2")} onChange={onChange} />
          <FormRow label="NTP Server 3" name="NTP_Server3" value={f("NTP_Server3")} onChange={onChange} />
          <FormRow label="GMT Offset (s)" name="GMT_Offset_sec" type="number" value={f("GMT_Offset_sec")} onChange={onChange} />
          <FormRow label="Daylight Offset (s)" name="Daylight_Offset_sec" type="number" value={f("Daylight_Offset_sec")} onChange={onChange} />
        </Fieldset>

        <Fieldset icon={<FileText className="h-4 w-4 text-primary" />} legend="Logging">
          <FormRow label="Log Window" name="LOG_Window" type="number" value={f("LOG_Window")} onChange={onChange} />
          <FormRow label="Log Files Limit" name="LOG_Files_Limit" type="number" value={f("LOG_Files_Limit")} onChange={onChange} />
        </Fieldset>

        <Fieldset icon={<Sliders className="h-4 w-4 text-primary" />} legend="PID">
          <FormRow label="Algorithm" name="PID_Algorithm" type="number" value={f("PID_Algorithm")} onChange={onChange} />
          <FormRow label="Window" name="PID_Window" type="number" value={f("PID_Window")} onChange={onChange} />
          <FormRow label="Measure Interval" name="PID_MeasureInterval" type="number" value={f("PID_MeasureInterval")} onChange={onChange} />
          <FormRow label="Kp" name="PID_Kp" value={f("PID_Kp")} onChange={onChange} />
          <FormRow label="Ki" name="PID_Ki" value={f("PID_Ki")} onChange={onChange} />
          <FormRow label="Kd" name="PID_Kd" value={f("PID_Kd")} onChange={onChange} />
          <FormRow label="Temp Threshold" name="PID_Temp_Threshold" type="number" value={f("PID_Temp_Threshold")} onChange={onChange} />
        </Fieldset>

        <Fieldset icon={<Shield className="h-4 w-4 text-primary" />} legend="Safety">
          <FormRow label="Min Temperature" name="MIN_Temperature" type="number" value={f("MIN_Temperature")} onChange={onChange} />
          <FormRow label="Max Temperature" name="MAX_Temperature" type="number" value={f("MAX_Temperature")} onChange={onChange} />
          <FormRow label="Max Housing Temp" name="MAX_Housing_Temperature" type="number" value={f("MAX_Housing_Temperature")} onChange={onChange} />
          <FormRow label="Alarm Timeout" name="Alarm_Timeout" type="number" value={f("Alarm_Timeout")} onChange={onChange} />
          <FormRow label="Error Grace Count" name="MAX31855_Error_Grace_Count" type="number" value={f("MAX31855_Error_Grace_Count")} onChange={onChange} />
        </Fieldset>

        <Fieldset icon={<Activity className="h-4 w-4 text-primary" />} legend="Monitoring">
          <FormRow label="Serial Debug" name="DBG_Serial" type="number" value={f("DBG_Serial")} onChange={onChange} />
          <FormRow label="Syslog" name="DBG_Syslog" type="number" value={f("DBG_Syslog")} onChange={onChange} />
          <FormRow label="Syslog Server" name="DBG_Syslog_Srv" value={f("DBG_Syslog_Srv")} onChange={onChange} />
          <FormRow label="Syslog Port" name="DBG_Syslog_Port" type="number" value={f("DBG_Syslog_Port")} onChange={onChange} />
        </Fieldset>

        <div className="flex gap-3">
          <Button onClick={() => saveMutation.mutate(false)} variant="secondary" className="font-heading text-sm" disabled={saveMutation.isPending}>
            Apply (Session Only)
          </Button>
          <Button onClick={() => saveMutation.mutate(true)} className="font-heading text-sm" disabled={saveMutation.isPending}>
            Save to Flash
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Preferences;
```

- [ ] **Step 2: Commit**

```bash
cd /x/src/ESP32Kiln
git add web/src/pages/Preferences.tsx
git commit -m "feat: preferences page wired to REST API with firmware pref keys"
```

---

### Task 12: Debug, About, Flash pages -- wire to REST API

**Files:**
- Modify: `web/src/pages/Debug.tsx`
- Modify: `web/src/pages/About.tsx`
- Modify: `web/src/pages/Flash.tsx`

- [ ] **Step 1: Rewrite web/src/pages/Debug.tsx**

Replace the full contents with:

```typescript
import { PageHeader } from "@/components/PageHeader";
import { ReadingItem } from "@/components/ReadingItem";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

const Debug = () => {
  const { data: debug } = useQuery({
    queryKey: ["debug"],
    queryFn: api.getDebug,
    refetchInterval: 5000,
  });

  const d = (key: string) => String(debug?.[key] ?? "--");

  return (
    <div className="space-y-6">
      <PageHeader title="Debug ESP" breadcrumbs={[{ label: "Debug ESP" }]} />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-lg border border-border bg-card p-4">
          <h2 className="font-heading text-sm font-semibold text-foreground mb-4">Chip Info</h2>
          <div className="space-y-2">
            <ReadingItem label="Chip ID" value={d("chip_id")} />
            <ReadingItem label="Chip Model" value={d("chip_model")} />
            <ReadingItem label="Chip Revision" value={d("chip_rev")} />
            <ReadingItem label="CPU Cores" value={d("chip_cores")} />
            <ReadingItem label="CPU Freq" value={`${d("cpu_freq")} MHz`} />
            <ReadingItem label="SDK Version" value={d("sdk_version")} />
            <ReadingItem label="MAC Address" value={d("mac_address")} />
          </div>
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <h2 className="font-heading text-sm font-semibold text-foreground mb-4">Flash</h2>
          <div className="space-y-2">
            <ReadingItem label="Flash Size" value={`${d("flash_size")} MB`} />
            <ReadingItem label="Flash Freq" value={`${d("flash_freq")} MHz`} />
            <ReadingItem label="Flash Mode" value={d("flash_mode")} />
            <ReadingItem label="Sketch Size" value={`${d("sketch_size")} KB`} />
            <ReadingItem label="Sketch Free" value={`${d("sketch_free")} KB`} />
          </div>
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <h2 className="font-heading text-sm font-semibold text-foreground mb-4">Memory</h2>
          <div className="space-y-2">
            <ReadingItem label="Heap Total" value={`${d("heap_total")} KB`} />
            <ReadingItem label="Heap Free" value={`${d("heap_free")} KB`} />
            <ReadingItem label="Heap Min Free" value={`${d("heap_min_free")} KB`} />
            <ReadingItem label="PSRAM Total" value={`${d("psram_total")} KB`} />
            <ReadingItem label="PSRAM Free" value={`${d("psram_free")} KB`} />
          </div>
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <h2 className="font-heading text-sm font-semibold text-foreground mb-4">SPIFFS</h2>
          <div className="space-y-2">
            <ReadingItem label="Total" value={`${d("spiffs_total")} KB`} />
            <ReadingItem label="Used" value={`${d("spiffs_used")} KB`} />
          </div>
        </div>
      </div>
    </div>
  );
};

export default Debug;
```

- [ ] **Step 2: Rewrite web/src/pages/About.tsx**

Replace the full contents with:

```typescript
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Flame, ExternalLink } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

const About = () => {
  const { data: debug } = useQuery({
    queryKey: ["debug"],
    queryFn: api.getDebug,
  });

  const version = String(debug?.version ?? "...");

  return (
    <div className="space-y-6">
      <PageHeader title="About" breadcrumbs={[{ label: "About" }]} />

      <div className="flex justify-center">
        <Card className="max-w-lg w-full">
          <CardContent className="p-8 text-center space-y-5">
            <div className="flex justify-center">
              <div className="h-16 w-16 rounded-2xl bg-primary/15 flex items-center justify-center">
                <Flame className="h-8 w-8 text-primary" />
              </div>
            </div>
            <div>
              <h2 className="font-heading text-xl font-bold text-foreground">ESP32Kiln</h2>
              <Badge variant="secondary" className="mt-2 font-mono">{version}</Badge>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Open-source PID kiln controller for ceramics, glass fusing, enameling, and heat treatment.
              Built on ESP32 with web-based monitoring and control.
            </p>
            <div className="space-y-2 text-sm">
              <a href="https://github.com/nicodemus64/ESP32Kiln" target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-primary hover:underline">
                GitHub Repository <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default About;
```

- [ ] **Step 3: Rewrite web/src/pages/Flash.tsx**

Replace the full contents with:

```typescript
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlertTriangle, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";

const Flash = () => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [flashing, setFlashing] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) return;

    setFlashing(true);
    try {
      await api.flashFirmware(file);
      toast.success("Firmware uploaded. Device is rebooting...");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Flash failed");
    } finally {
      setFlashing(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Flash Firmware" breadcrumbs={[{ label: "Flash Firmware" }]} />

      <div className="rounded-lg border-2 border-destructive/30 bg-destructive/5 p-6 max-w-xl">
        <div className="flex items-start gap-3 mb-4">
          <AlertTriangle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
          <div>
            <h2 className="font-heading text-sm font-semibold text-foreground">Warning</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Flashing new firmware will restart the controller. Do not flash while a kiln program is running.
              Ensure you have a valid firmware binary (.bin) before proceeding.
            </p>
          </div>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input type="file" ref={fileRef} name="firmware" accept=".bin" />
          <Button type="submit" variant="destructive" className="font-heading text-sm" disabled={flashing}>
            <Upload className="mr-2 h-4 w-4" /> {flashing ? "Flashing..." : "Flash Firmware"}
          </Button>
        </form>
      </div>
    </div>
  );
};

export default Flash;
```

- [ ] **Step 4: Verify build**

```bash
cd /x/src/ESP32Kiln/web && npx vite build
```

- [ ] **Step 5: Commit**

```bash
cd /x/src/ESP32Kiln
git add web/src/pages/Debug.tsx web/src/pages/About.tsx web/src/pages/Flash.tsx
git commit -m "feat: debug, about, and flash pages wired to REST API"
```

---

## Phase 4: Firmware Rewrite

### Task 13: Update ESP32Kiln.h -- add session/WebSocket types, remove old defines

**Files:**
- Modify: `ESP32Kiln.h`

- [ ] **Step 1: Remove old JS CDN defines and template_str references**

In `ESP32Kiln.h`, delete these lines (near the bottom, around lines 333-335):

```cpp
#define JS_JQUERY "https://code.jquery.com/jquery-3.5.1.min.js"
#define JS_CHART "https://cdn.jsdelivr.net/npm/chart.js@2.9.3/dist/Chart.bundle.min.js"
#define JS_CHART_DS "https://cdn.jsdelivr.net/npm/chartjs-plugin-datasource"
```

Also remove `PRF_HTTP_JS_LOCAL` from the `PREFERENCES` enum (line ~238) and its corresponding entry `"HTTP_Local_JS"` from the `PrefsName[]` array (line ~279). This preference controlled CDN vs local JS loading, which is no longer relevant.

- [ ] **Step 2: Add session token and WebSocket structures**

Add the following after the `WiFiUDP udpClient;` / `Syslog syslog(...)` lines (around line 331):

```cpp
/*
** Session token authentication
*/
#define MAX_SESSIONS 5
#define TOKEN_LENGTH 32
#define SESSION_TIMEOUT_MS 86400000UL  // 24 hours

struct Session {
  char token[TOKEN_LENGTH + 1];
  unsigned long last_active;
  bool active;
};

Session sessions[MAX_SESSIONS];

/*
** WebSocket push interval
*/
#define WS_PUSH_INTERVAL_MS 2000
unsigned long ws_last_push = 0;
```

- [ ] **Step 3: Commit**

```bash
cd /x/src/ESP32Kiln
git add ESP32Kiln.h
git commit -m "feat: add session token and WebSocket structures to header"
```

---

### Task 14: Rewrite ESP32Kiln_http.ino -- session auth

**Files:**
- Modify: `ESP32Kiln_http.ino`

This is the largest task. We rewrite the entire file. Due to the size, this task covers the auth and utility sections. The next tasks cover the REST API endpoints and WebSocket handler.

- [ ] **Step 1: Replace the top of ESP32Kiln_http.ino with new includes and auth system**

Replace the entire file contents with the code below. The file is long, so it's split across Tasks 14-16. Start with:

```cpp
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
```

- [ ] **Step 2: Commit this partial progress**

```bash
cd /x/src/ESP32Kiln
git add ESP32Kiln_http.ino
git commit -m "feat: rewrite http module - session auth system"
```

---

### Task 15: Rewrite ESP32Kiln_http.ino -- REST API endpoints

**Files:**
- Modify: `ESP32Kiln_http.ino` (append after Task 14 code)

- [ ] **Step 1: Add REST API handler functions**

Append the following after the auth section:

```cpp
/*
** REST API Handlers
*/

// POST /api/login
void api_login(AsyncWebServerRequest *request, uint8_t *data, size_t len, size_t index, size_t total) {
  // Simple JSON parsing for {"user":"...","pass":"..."}
  String body = String((char*)data).substring(0, len);

  // Extract user and pass from JSON (simple parsing, no library needed)
  int ui = body.indexOf("\"user\"");
  int pi = body.indexOf("\"pass\"");
  if (ui < 0 || pi < 0) {
    // will be handled in onRequestBody
    return;
  }
}

void handle_login(AsyncWebServerRequest *request) {
  request->send(400, "application/json", "{\"error\":\"Missing body\"}");
}

void handle_login_body(AsyncWebServerRequest *request, uint8_t *data, size_t len, size_t index, size_t total) {
  String body;
  for (size_t i = 0; i < len; i++) body += (char)data[i];

  // Minimal JSON parse for user/pass
  String user = "", pass = "";
  int idx;

  idx = body.indexOf("\"user\"");
  if (idx >= 0) {
    idx = body.indexOf(":", idx);
    int q1 = body.indexOf("\"", idx + 1);
    int q2 = body.indexOf("\"", q1 + 1);
    if (q1 >= 0 && q2 > q1) user = body.substring(q1 + 1, q2);
  }

  idx = body.indexOf("\"pass\"");
  if (idx >= 0) {
    idx = body.indexOf(":", idx);
    int q1 = body.indexOf("\"", idx + 1);
    int q2 = body.indexOf("\"", q1 + 1);
    if (q1 >= 0 && q2 > q1) pass = body.substring(q1 + 1, q2);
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

    json += "{\"name\":\"" + String(Programs_DIR[a].filename) + "\"";
    json += ",\"size\":" + String(Programs_DIR[a].filesize);
    json += ",\"description\":\"" + desc + "\"}";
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
    json += "{\"name\":\"" + String(Logs_DIR[a].filename) + "\"";
    json += ",\"size\":" + String(Logs_DIR[a].filesize);
    json += ",\"description\":\"" + desc + "\"}";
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

// GET /api/chart-data
void api_get_chart_data(AsyncWebServerRequest *request) {
  if (!api_auth(request)) return;

  String json = "{\"program_name\":\"" + String(Program_run_name ? Program_run_name : "") + "\"";
  json += ",\"log_file\":\"" + String(CSVFile ? CSVFile.path() : "") + "\"";
  json += ",\"points\":[";

  if (Program_run_size > 0) {
    time_t t;
    if (Program_run_start) t = Program_run_start;
    else t = time(NULL);

    // Start point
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

  json += "]}";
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
```

- [ ] **Step 2: Commit**

```bash
cd /x/src/ESP32Kiln
git add ESP32Kiln_http.ino
git commit -m "feat: add REST API endpoint handlers"
```

---

### Task 16: Rewrite ESP32Kiln_http.ino -- WebSocket handler and SETUP_WebServer

**Files:**
- Modify: `ESP32Kiln_http.ino` (append after Task 15 code)

- [ ] **Step 1: Add WebSocket handler and server setup**

Append the following at the end of `ESP32Kiln_http.ino`:

```cpp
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

  if (action == "start") {
    if (Program_run_state == PR_PAUSED) RESUME_Program();
    else if (Program_run_state == PR_READY) START_Program();
    else { ok = false; error = "No program ready"; }
  } else if (action == "resume") {
    if (Program_run_state == PR_PAUSED) RESUME_Program();
    else { ok = false; error = "Not paused"; }
  } else if (action == "pause") {
    if (Program_run_state == PR_RUNNING) PAUSE_Program();
    else { ok = false; error = "Not running"; }
  } else if (action == "stop") {
    if (Program_run_state == PR_RUNNING || Program_run_state == PR_PAUSED) END_Program();
    else { ok = false; error = "Not running"; }
  } else if (action == "abort") {
    ABORT_Program(PR_ERR_USER_ABORT);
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
    // Validate token from query param
    String url = client->url();
    int ti = url.indexOf("token=");
    if (ti < 0 || !validate_token(url.substring(ti + 6).c_str())) {
      client->close(4001, "Unauthorized");
      return;
    }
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

  // API: Flash firmware
  server.on("/api/flash", HTTP_POST,
    [](AsyncWebServerRequest *request) {
      if (!api_auth(request)) return;
    },
    [](AsyncWebServerRequest *request, const String& filename, size_t index, uint8_t *data, size_t len, bool final) {
      api_handle_flash(request, filename, index, data, len, final);
    }
  );

  // Serve static files from /www/ with gzip support
  server.serveStatic("/", SPIFFS, "/www/").setDefaultFile("index.html");

  // Serve program and log raw files via API
  // These use regex-like patterns: /api/programs/* and /api/logs/*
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

    // SPA catch-all: serve index.html for client-side routing
    if (!url.startsWith("/api/") && !url.startsWith("/ws")) {
      request->send(SPIFFS, "/www/index.html", "text/html");
      return;
    }

    request->send(404, "application/json", "{\"error\":\"Not found\"}");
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
```

- [ ] **Step 2: Verify the complete file compiles conceptually (check no missing references)**

Review that:
- All functions referenced in SETUP_WebServer are defined above
- `Load_programs_dir()`, `Load_LOGS_Dir()`, `Load_program()`, `Load_program_to_run()`, `Change_prefs_value()`, `Save_prefs()`, `Prefs_updated_hook()`, `delete_file()`, `valid_filename()`, `check_valid_chars()`, `START_Program()`, `PAUSE_Program()`, `RESUME_Program()`, `END_Program()`, `ABORT_Program()`, `Restart_ESP()` are all defined in other `.ino` files and available globally.

- [ ] **Step 3: Commit**

```bash
cd /x/src/ESP32Kiln
git add ESP32Kiln_http.ino
git commit -m "feat: add WebSocket handler and SETUP_WebServer with SPA routing"
```

---

### Task 17: Add ws_loop() call to main program loop

**Files:**
- Modify: `ESP32Kiln.ino`

- [ ] **Step 1: Find the FreeRTOS task or loop where periodic work happens**

Read `ESP32Kiln.ino` to find where to insert the `ws_loop()` call. It should go in the main FreeRTOS task that runs periodically (likely after the timer semaphore check).

- [ ] **Step 2: Add ws_loop() call**

Add `ws_loop();` inside the main task loop, after the existing periodic work (temperature reads, PID computation). This ensures WebSocket state gets pushed every 2 seconds.

- [ ] **Step 3: Commit**

```bash
cd /x/src/ESP32Kiln
git add ESP32Kiln.ino
git commit -m "feat: call ws_loop() from main task for periodic WebSocket push"
```

---

## Phase 5: Cleanup and Integration

### Task 18: Remove old UI files from data/

**Files:**
- Delete: All old HTML/JS/CSS/template files from `data/`

- [ ] **Step 1: Delete old web UI files**

```bash
cd /x/src/ESP32Kiln
rm -f data/index.html data/preferences.html data/about.html data/debug_board.html
rm -f data/flash_firmware.html data/delete.html
rm -f data/prog_beg.txt data/prog_end.txt data/logs_beg.txt data/logs_end.txt
rm -f data/PIDKiln_vars.json
rm -rf data/js/ data/css/
```

Keep: `data/etc/pidkiln.conf`, `data/programs/`, `data/www/` (build output)

- [ ] **Step 2: Verify data/ only contains expected files**

```bash
find data/ -type f | sort
```

Expected:
```
data/etc/pidkiln.conf
data/programs/...
data/www/index.html
data/www/assets/...
```

- [ ] **Step 3: Commit**

```bash
cd /x/src/ESP32Kiln
git add -A data/
git commit -m "chore: remove old HTML/JS/CSS UI files, replaced by SPA in data/www/"
```

---

### Task 19: Build final bundle and verify sizes

**Files:**
- No new files

- [ ] **Step 1: Clean build**

```bash
cd /x/src/ESP32Kiln/web && rm -rf ../data/www && npx vite build
```

- [ ] **Step 2: Verify output size**

```bash
du -sb /x/src/ESP32Kiln/data/www/
find /x/src/ESP32Kiln/data/www/ -type f -exec du -b {} + | sort -rn
```

Expected: Total under 250 KB.

- [ ] **Step 3: Verify total data/ folder size**

```bash
du -sb /x/src/ESP32Kiln/data/
```

Expected: Under 300 KB (web assets + config + sample programs).

- [ ] **Step 4: Commit final build output**

```bash
cd /x/src/ESP32Kiln
git add data/www/
git commit -m "chore: add production build of web UI to data/www/"
```

---

### Task 20: End-to-end integration test checklist

**Files:**
- No code changes

This is a manual verification task after flashing the firmware and uploading SPIFFS.

- [ ] **Step 1: Flash firmware via Arduino IDE**

Compile and upload `ESP32Kiln.ino`.

- [ ] **Step 2: Upload SPIFFS via ESP32 Sketch Data Upload**

Upload the `data/` folder.

- [ ] **Step 3: Verify login**

Open browser to ESP32 IP. Should redirect to `/login`. Enter credentials from `pidkiln.conf`. Should redirect to dashboard.

- [ ] **Step 4: Verify dashboard**

Check that temperature values update every ~2 seconds. Verify chart loads. Test program control buttons (with a program loaded).

- [ ] **Step 5: Verify programs page**

List should show programs from SPIFFS. Test load, delete, and upload.

- [ ] **Step 6: Verify logs page**

List should show log files. Click to view raw CSV.

- [ ] **Step 7: Verify preferences page**

Values should load from firmware. Test "Apply" and "Save to Flash".

- [ ] **Step 8: Verify debug page**

Should show real chip/memory/SPIFFS info, refreshing every 5s.

- [ ] **Step 9: Verify about page**

Should show version from firmware.

- [ ] **Step 10: Verify flash page**

Upload a test .bin (or skip if no test binary available).

- [ ] **Step 11: Verify logout**

Click logout in navbar. Should return to login page.
