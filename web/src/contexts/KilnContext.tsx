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

export interface TempHistoryPoint {
  time: number;
  actual: number;
  housing: number;
}

interface StoredHistory {
  firstTs: number;
  points: TempHistoryPoint[];
}

const HISTORY_KEY = "esp32kiln-temp-history";

function loadHistory(): StoredHistory {
  try {
    const raw = sessionStorage.getItem(HISTORY_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return { firstTs: 0, points: [] };
}

function saveHistory(h: StoredHistory) {
  try {
    sessionStorage.setItem(HISTORY_KEY, JSON.stringify(h));
  } catch { /* ignore if quota exceeded */ }
}

function clearHistory() {
  sessionStorage.removeItem(HISTORY_KEY);
}

interface KilnContextType {
  state: KilnState;
  sendCommand: (action: string) => void;
  lastAck: AckMessage | null;
  tempHistory: TempHistoryPoint[];
}

const KilnContext = createContext<KilnContextType | null>(null);

export function KilnProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<KilnState>(DEFAULT_STATE);
  const [lastAck, setLastAck] = useState<AckMessage | null>(null);
  const [tempHistory, setTempHistory] = useState<TempHistoryPoint[]>(() => loadHistory().points);
  const wsRef = useRef<KilnWebSocket | null>(null);
  const firstTsRef = useRef<number>(loadHistory().firstTs);

  useEffect(() => {
    const token = localStorage.getItem("esp32kiln-token");
    if (!token) return;

    const ws = new KilnWebSocket(token);
    wsRef.current = ws;

    const unsub1 = ws.onState((newState) => {
      setState(newState);

      const isActive = newState.status === 2 || newState.status === 3 ||
                       newState.status === 6 || newState.status === 7;
      if (isActive && newState.kiln_temp > 0) {
        // Use program start time as origin so actual data aligns with the profile curve
        if (firstTsRef.current === 0 && newState.prog_start) {
          const parsed = Date.parse(newState.prog_start.replace(" ", "T"));
          if (!isNaN(parsed)) firstTsRef.current = parsed;
        }
        if (firstTsRef.current === 0) firstTsRef.current = Date.now();

        const elapsedMin = (Date.now() - firstTsRef.current) / 60000;
        const point: TempHistoryPoint = {
          time: Math.round(elapsedMin * 10) / 10,
          actual: newState.kiln_temp,
          housing: newState.case_temp,
        };

        setTempHistory((prev) => {
          const next = [...prev, point];
          saveHistory({ firstTs: firstTsRef.current, points: next });
          return next;
        });
      } else if (!isActive && firstTsRef.current !== 0) {
        firstTsRef.current = 0;
        clearHistory();
      }
    });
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
    if (action === "start") {
      setTempHistory([]);
      firstTsRef.current = 0;
      clearHistory();
    }
    wsRef.current?.sendCommand(action);
  }, []);

  return (
    <KilnContext.Provider value={{ state, sendCommand, lastAck, tempHistory }}>
      {children}
    </KilnContext.Provider>
  );
}

export function useKiln(): KilnContextType {
  const ctx = useContext(KilnContext);
  if (!ctx) throw new Error("useKiln must be used within KilnProvider");
  return ctx;
}
