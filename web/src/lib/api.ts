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

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "ApiError";
  }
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

  if (res.status === 401 && path !== "/api/login") {
    clearToken();
    window.location.href = "/login";
    throw new ApiError(401, "Unauthorized");
  }

  if (!res.ok) {
    const text = await res.text();
    throw new ApiError(res.status, text || `HTTP ${res.status}`);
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

  getLcdScreenshot: () => apiFetch<string>("/api/lcd-screenshot"),

  getChartData: () =>
    apiFetch<{ profile: unknown[]; log_file: string; program_name: string; start_time: number }>(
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
