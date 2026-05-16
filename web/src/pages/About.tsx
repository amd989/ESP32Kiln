import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Flame, ExternalLink } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

const About = () => {
  const { data: debug } = useQuery({
    queryKey: ["debug"],
    queryFn: api.getDebug,
  });

  const version = String(debug?.version ?? "...");

  return (
    <div className="space-y-6">
      <PageHeader title="About" breadcrumbs={[{ label: "About" }]} />

      <div className="flex justify-center">
        <Card className="max-w-2xl w-full">
          <CardContent className="p-8 space-y-6">
            <div className="text-center space-y-4">
              <div className="flex justify-center">
                <div className="h-16 w-16 rounded-2xl bg-primary/15 flex items-center justify-center">
                  <Flame className="h-8 w-8 text-primary" />
                </div>
              </div>
              <div>
                <h2 className="font-heading text-xl font-bold text-foreground">ESP32Kiln Controller</h2>
                <Badge variant="secondary" className="mt-2 font-mono">{version}</Badge>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                ESP32Kiln is an ESP32 board based kiln controller designed for precision temperature control in high-temperature applications.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h3 className="font-heading text-sm font-semibold text-foreground mb-2">Applications</h3>
                <ul className="text-sm text-muted-foreground space-y-1 list-disc list-inside">
                  <li>Ceramic firing</li>
                  <li>Glass fusing and melting</li>
                  <li>Metal melting (soft metals)</li>
                  <li>Temperature range: up to 1350°C</li>
                </ul>
              </div>
              <div>
                <h3 className="font-heading text-sm font-semibold text-foreground mb-2">Features</h3>
                <ul className="text-sm text-muted-foreground space-y-1 list-disc list-inside">
                  <li>PID temperature control</li>
                  <li>Web interface & LCD display</li>
                  <li>Program scheduling</li>
                  <li>Data logging & monitoring</li>
                </ul>
              </div>
            </div>

            <hr className="border-border" />

            <div className="space-y-2 text-sm">
              <p><span className="font-semibold text-foreground">Author:</span>{" "}
                <span className="text-muted-foreground">Adrian Siemieniak, modded by Alejandro Mora</span>
              </p>
              <p><span className="font-semibold text-foreground">Webpage:</span>{" "}
                <a href="https://alejandro.md" target="_blank" rel="noopener noreferrer"
                  className="text-primary hover:underline inline-flex items-center gap-1">
                  https://alejandro.md <ExternalLink className="h-3 w-3" />
                </a>
              </p>
              <p><span className="font-semibold text-foreground">Source code:</span>{" "}
                <a href="https://github.com/amd989/ESP32Kiln" target="_blank" rel="noopener noreferrer"
                  className="text-primary hover:underline inline-flex items-center gap-1">
                  https://github.com/amd989/ESP32Kiln <ExternalLink className="h-3 w-3" />
                </a>
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default About;
