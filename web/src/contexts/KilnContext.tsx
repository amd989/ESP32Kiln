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
