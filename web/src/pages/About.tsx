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
        <Card className="max-w-lg w-full">
          <CardContent className="p-8 text-center space-y-5">
            <div className="flex justify-center">
              <div className="h-16 w-16 rounded-2xl bg-primary/15 flex items-center justify-center">
                <Flame className="h-8 w-8 text-primary" />
              </div>
            </div>
            <div>
              <h2 className="font-heading text-xl font-bold text-foreground">ESP32Kiln</h2>
              <Badge variant="secondary" className="mt-2 font-mono">{version}</Badge>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Open-source PID kiln controller for ceramics, glass fusing, enameling, and heat treatment.
              Built on ESP32 with web-based monitoring and control.
            </p>
            <div className="space-y-2 text-sm">
              <a href="https://github.com/nicodemus64/ESP32Kiln" target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-primary hover:underline">
                GitHub Repository <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default About;
