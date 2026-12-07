import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlertTriangle, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";

const Flash = () => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [flashing, setFlashing] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) return;

    setFlashing(true);
    try {
      await api.flashFirmware(file);
      toast.success("Firmware uploaded. Device is rebooting...");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Flash failed");
    } finally {
      setFlashing(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Flash Firmware" breadcrumbs={[{ label: "Flash Firmware" }]} />

      <div className="rounded-lg border-2 border-destructive/30 bg-destructive/5 p-6 max-w-xl">
        <div className="flex items-start gap-3 mb-4">
          <AlertTriangle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
          <div>
            <h2 className="font-heading text-sm font-semibold text-foreground">Warning</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Flashing new firmware will restart the controller. Do not flash while a kiln program is running.
              Ensure you have a valid firmware binary (.bin) before proceeding.
            </p>
          </div>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input type="file" ref={fileRef} name="firmware" accept=".bin" />
          <Button type="submit" variant="destructive" className="font-heading text-sm" disabled={flashing}>
            <Upload className="mr-2 h-4 w-4" /> {flashing ? "Flashing..." : "Flash Firmware"}
          </Button>
        </form>
      </div>
    </div>
  );
};

export default Flash;
