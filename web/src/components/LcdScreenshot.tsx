import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Download, Radio } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";

const SCALE = 4; // 128x64 LCD -> 512x256, same as the original README screenshots
const LIVE_INTERVAL_MS = 2000;
const PIXEL_ON = "#111111";
const PIXEL_OFF = "#ffffff";

interface Frame {
  width: number;
  height: number;
  bits: Uint8Array; // 1 = pixel on, row-major
}

// Parse an ASCII PBM (P1) image as sent by GET /api/lcd-screenshot
function parsePbm(text: string): Frame {
  const body = text.replace(/#[^\n]*/g, "");
  const header = /^\s*P1\s+(\d+)\s+(\d+)\s/.exec(body);
  if (!header) throw new Error("Not a P1 PBM image");
  const width = Number(header[1]);
  const height = Number(header[2]);
  const digits = body.slice(header[0].length).replace(/[^01]/g, "");
  if (digits.length < width * height) throw new Error("Truncated PBM image");
  const bits = new Uint8Array(width * height);
  for (let i = 0; i < bits.length; i++) bits[i] = digits.charCodeAt(i) === 49 ? 1 : 0;
  return { width, height, bits };
}

function drawFrame(canvas: HTMLCanvasElement, frame: Frame) {
  canvas.width = frame.width * SCALE;
  canvas.height = frame.height * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = PIXEL_OFF;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = PIXEL_ON;
  for (let y = 0; y < frame.height; y++) {
    for (let x = 0; x < frame.width; x++) {
      if (frame.bits[y * frame.width + x]) ctx.fillRect(x * SCALE, y * SCALE, SCALE, SCALE);
    }
  }
}

function timestamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

export function LcdScreenshot() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hasFrame, setHasFrame] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [live, setLive] = useState(false);

  const capture = useCallback(async () => {
    setLoading(true);
    try {
      const text = await api.getLcdScreenshot();
      const frame = parsePbm(text);
      if (canvasRef.current) drawFrame(canvasRef.current, frame);
      setHasFrame(true);
      setError("");
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 503
          ? "The LCD has not drawn a frame yet"
          : err instanceof Error
            ? err.message
            : "Capture failed"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!live) return;
    capture();
    const id = setInterval(capture, LIVE_INTERVAL_MS);
    return () => clearInterval(id);
  }, [live, capture]);

  const download = () => {
    canvasRef.current?.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `esp32kiln-lcd-${timestamp()}.png`;
      a.click();
      URL.revokeObjectURL(url);
    }, "image/png");
  };

  return (
    <div className="rounded-lg border border-border bg-card p-4 md:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h2 className="font-heading text-sm font-semibold text-foreground">LCD Screenshot</h2>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={capture} disabled={loading || live}>
            <Camera className="h-4 w-4 mr-2" />
            Capture
          </Button>
          <Button size="sm" variant={live ? "default" : "outline"} onClick={() => setLive((v) => !v)}>
            <Radio className="h-4 w-4 mr-2" />
            {live ? "Live: on" : "Live: off"}
          </Button>
          <Button size="sm" variant="outline" onClick={download} disabled={!hasFrame}>
            <Download className="h-4 w-4 mr-2" />
            Download PNG
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <canvas
          ref={canvasRef}
          aria-label="LCD screenshot"
          className={hasFrame ? "block max-w-full border border-border" : "hidden"}
          style={{ imageRendering: "pixelated" }}
        />
      </div>
      {!hasFrame && !error && (
        <p className="text-sm text-muted-foreground">
          Capture shows the last frame drawn on the kiln's LCD. Live refreshes it every 2 seconds.
        </p>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
