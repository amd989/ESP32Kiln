import { Thermometer, Target, Layers, Gauge, Play, Pause, Square, AlertTriangle } from "lucide-react";
import { StatusMetric } from "@/components/StatusMetric";
import { ReadingItem } from "@/components/ReadingItem";
import { Button } from "@/components/ui/button";
import { Line } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, Filler);

const chartData = {
  labels: Array.from({ length: 25 }, (_, i) => `${i * 10}m`),
  datasets: [
    {
      label: "Set Profile",
      data: [20, 50, 120, 200, 320, 450, 550, 650, 750, 800, 850, 900, 950, 1000, 1000, 1000, 950, 850, 700, 550, 400, 280, 180, 100, 40],
      borderColor: "hsl(211, 80%, 55%)",
      backgroundColor: "hsla(211, 80%, 55%, 0.1)",
      tension: 0.3,
      fill: true,
      pointRadius: 0,
    },
    {
      label: "Actual Temp",
      data: [20, 48, 115, 195, 310, 440, 535, 640, 735, 790, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
      borderColor: "hsl(11, 78%, 57%)",
      backgroundColor: "hsla(11, 78%, 57%, 0.1)",
      tension: 0.3,
      fill: false,
      pointRadius: 0,
      borderWidth: 2,
    },
  ],
};

const chartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      position: "top" as const,
      labels: { color: "hsl(0, 0%, 55%)", font: { family: "JetBrains Mono", size: 11 } },
    },
    title: {
      display: true,
      text: "Set program: Bisque Fire vs actual temperature",
      color: "hsl(0, 0%, 75%)",
      font: { family: "JetBrains Mono", size: 13 },
    },
  },
  scales: {
    x: {
      ticks: { color: "hsl(0, 0%, 45%)", font: { family: "JetBrains Mono", size: 10 } },
      grid: { color: "hsl(0, 0%, 20%)" },
    },
    y: {
      ticks: { color: "hsl(0, 0%, 45%)", font: { family: "JetBrains Mono", size: 10 } },
      grid: { color: "hsl(0, 0%, 20%)" },
      title: { display: true, text: "°C", color: "hsl(0, 0%, 55%)" },
    },
  },
};

const Index = () => {
  return (
    <div className="space-y-6">
      {/* Status Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatusMetric icon={Thermometer} label="Kiln Temperature" value="790°C" id="kiln_temp" />
        <StatusMetric icon={Target} label="Target Temperature" value="1000°C" id="set_temp" />
        <StatusMetric icon={Layers} label="Program Status" value="Step 4 of 8" id="step" />
        <StatusMetric icon={Gauge} label="Heat Output" value="72%" id="heat_time" />
      </div>

      {/* Main content */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Chart */}
        <div className="xl:col-span-8 rounded-lg border border-border bg-card p-4">
          <h2 className="font-heading text-sm font-semibold text-foreground mb-4">Temperature Profile</h2>
          <div className="h-[400px] md:h-[500px]" id="ProgramChart">
            <Line data={chartData} options={chartOptions} />
          </div>
        </div>

        {/* Right sidebar */}
        <div className="xl:col-span-4 space-y-6">
          {/* Program Control */}
          <div className="rounded-lg border border-border bg-card p-4">
            <h2 className="font-heading text-sm font-semibold text-foreground mb-4">Program Control</h2>
            <div className="space-y-2">
              <Button name="start" className="w-full bg-success hover:bg-success/90 text-success-foreground font-heading text-sm">
                <Play className="mr-2 h-4 w-4" /> Start
              </Button>
              <Button name="pause" className="w-full bg-warning hover:bg-warning/90 text-warning-foreground font-heading text-sm">
                <Pause className="mr-2 h-4 w-4" /> Pause
              </Button>
              <Button name="stop" variant="default" className="w-full font-heading text-sm">
                <Square className="mr-2 h-4 w-4" /> End Program
              </Button>
              <Button name="abort" variant="destructive" className="w-full font-heading text-sm">
                <AlertTriangle className="mr-2 h-4 w-4" /> Emergency Stop
              </Button>
            </div>
          </div>

          {/* System Readings */}
          <div className="rounded-lg border border-border bg-card p-4">
            <h2 className="font-heading text-sm font-semibold text-foreground mb-4">System Readings</h2>
            <div className="space-y-2">
              <ReadingItem label="Environment" value="24°C" id="env_temp" />
              <ReadingItem label="Housing" value="38°C" id="case_temp" />
              <ReadingItem label="Start Time" value="14:32:10" id="prog_start" />
              <ReadingItem label="ETA" value="18:45:00" id="prog_end" />
              <ReadingItem label="Current Time" value="16:12:44" id="curr_time" />
              <ReadingItem label="Temp Change" value="+3.2°C/min" id="temp_change" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Index;
