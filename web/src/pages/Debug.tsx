import { PageHeader } from "@/components/PageHeader";
import { ReadingItem } from "@/components/ReadingItem";
import { LcdScreenshot } from "@/components/LcdScreenshot";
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

        <LcdScreenshot />
      </div>
    </div>
  );
};

export default Debug;
