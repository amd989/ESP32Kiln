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
