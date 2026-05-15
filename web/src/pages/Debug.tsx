import { PageHeader } from "@/components/PageHeader";
import { ReadingItem } from "@/components/ReadingItem";

const Debug = () => {
  return (
    <div className="space-y-6">
      <PageHeader title="Debug ESP" breadcrumbs={[{ label: "Debug ESP" }]} />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-lg border border-border bg-card p-4">
          <h2 className="font-heading text-sm font-semibold text-foreground mb-4">System Info</h2>
          <div className="space-y-2">
            <ReadingItem label="Free Heap" value="124,832 bytes" />
            <ReadingItem label="Chip Model" value="ESP32-D0WDQ6" />
            <ReadingItem label="CPU Freq" value="240 MHz" />
            <ReadingItem label="Flash Size" value="4 MB" />
            <ReadingItem label="SPIFFS Used" value="312 / 1024 KB" />
            <ReadingItem label="Uptime" value="2d 14h 32m" />
          </div>
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <h2 className="font-heading text-sm font-semibold text-foreground mb-4">Network</h2>
          <div className="space-y-2">
            <ReadingItem label="WiFi SSID" value="KilnShop_5G" />
            <ReadingItem label="IP Address" value="192.168.1.42" />
            <ReadingItem label="MAC" value="A4:CF:12:8E:3B:01" />
            <ReadingItem label="Signal" value="-54 dBm" />
            <ReadingItem label="DNS" value="192.168.1.1" />
            <ReadingItem label="Gateway" value="192.168.1.1" />
          </div>
        </div>
      </div>
    </div>
  );
};

export default Debug;
