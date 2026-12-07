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
