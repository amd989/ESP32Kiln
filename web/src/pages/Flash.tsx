import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlertTriangle, Upload } from "lucide-react";

const Flash = () => {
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
        <form action="/flash" method="post" encType="multipart/form-data" className="space-y-4">
          <Input type="file" name="firmware" accept=".bin" />
          <Button type="submit" variant="destructive" className="font-heading text-sm">
            <Upload className="mr-2 h-4 w-4" /> Flash Firmware
          </Button>
        </form>
      </div>
    </div>
  );
};

export default Flash;
