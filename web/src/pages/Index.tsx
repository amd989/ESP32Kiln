import { Thermometer, Target, Layers, Gauge, Play, Pause, Square, AlertTriangle } from "lucide-react";
import { StatusMetric } from "@/components/StatusMetric";
import { ReadingItem } from "@/components/ReadingItem";
import { Button } from "@/components/ui/button";
import { useKiln } from "@/contexts/KilnContext";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useCallback, useMemo } from "react";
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

interface ChartPoint {
  time: number;
  setpoint?: number;
  actual?: number;
  housing?: number;
}

function mergeChartData(
  profile: ChartPoint[],
  history: ChartPoint[]
): ChartPoint[] {
  const map = new Map<number, ChartPoint>();

  for (const p of profile) {
    map.set(p.time, { ...map.get(p.time), time: p.time, setpoint: p.setpoint });
  }
  for (const a of history) {
    map.set(a.time, { ...map.get(a.time), time: a.time, actual: a.actual, housing: a.housing });
  }

  return Array.from(map.values()).sort((a, b) => a.time - b.time);
}

const Index = () => {
  const { state, sendCommand, tempHistory } = useKiln();

  const { data: chartData } = useQuery({
    queryKey: ["chart-data"],
    queryFn: api.getChartData,
    refetchInterval: 30000,
  });

  const chartPoints = useMemo(() => {
    const profile = (chartData?.profile as ChartPoint[]) ?? [];
    return mergeChartData(profile, tempHistory);
  }, [chartData, tempHistory]);

  const startEpoch = chartData?.start_time ?? 0;

  const formatXTick = useCallback((elapsedMin: number) => {
    if (!startEpoch) return `${Math.round(elapsedMin)}m`;
    const date = new Date((startEpoch + elapsedMin * 60) * 1000);
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }, [startEpoch]);

  const formatTooltipLabel = useCallback((elapsedMin: number) => {
    if (!startEpoch) return `${Math.round(elapsedMin)} min`;
    const date = new Date((startEpoch + elapsedMin * 60) * 1000);
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + ` (${Math.round(elapsedMin)} min)`;
  }, [startEpoch]);

  const hasData = chartPoints.length > 0;

  const isRunning = state.status === 2 || state.status === 6 || state.status === 7;
  const isPaused = state.status === 3;
  const canStart = state.status === 1 || state.status === 3;
  const canPause = isRunning;
  const canStop = isRunning || isPaused;

  return (
    <div className="flex flex-col gap-4 flex-1 min-h-0">
      {/* Status Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <StatusMetric icon={Thermometer} label="Kiln Temperature" value={`${Math.round(state.kiln_temp)}°C`} />
        <StatusMetric icon={Target} label="Target Temperature" value={`${Math.round(state.set_temp)}°C`} />
        <StatusMetric icon={Layers} label="Program Status" value={`Step ${state.step} of ${state.step_total} - ${state.step_label}`} />
        <StatusMetric icon={Gauge} label="Heat Output" value={`${Math.round(state.heat_pct)}%`} />
      </div>

      {/* Main content */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 flex-1 min-h-0">
        {/* Chart */}
        <div className="xl:col-span-9 rounded-lg border border-border bg-card p-4 flex flex-col min-h-0">
          <h2 className="font-heading text-sm font-semibold text-foreground mb-2">
            Temperature Profile{state.program_name ? `: ${state.program_name}` : ""}
          </h2>
          <div className="flex-1 min-h-[300px]">
            {!hasData ? (
              <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
                No program loaded. Load a program from the Profiles page to see the temperature profile.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartPoints}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(0, 0%, 20%)" />
                  <XAxis dataKey="time" type="number" tickFormatter={formatXTick} tick={{ fill: "hsl(0, 0%, 45%)", fontSize: 10 }} domain={["dataMin", "dataMax"]} />
                  <YAxis tick={{ fill: "hsl(0, 0%, 45%)", fontSize: 10 }} label={{ value: "°C", position: "insideLeft" }} />
                  <Tooltip labelFormatter={formatTooltipLabel} />
                  <Legend />
                  <Line type="linear" dataKey="setpoint" name="Set Profile" stroke="hsl(211, 80%, 55%)" dot={false} strokeWidth={2} connectNulls />
                  <Line type="linear" dataKey="actual" name="Actual Temp" stroke="hsl(11, 78%, 57%)" dot={false} strokeWidth={2} connectNulls />
                  <Line type="linear" dataKey="housing" name="Housing Temp" stroke="hsl(45, 80%, 40%)" dot={false} strokeWidth={1} connectNulls />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Right sidebar */}
        <div className="xl:col-span-3 flex flex-col gap-4 min-h-0">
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
