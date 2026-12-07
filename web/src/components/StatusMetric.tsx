import { LucideIcon } from "lucide-react";

interface StatusMetricProps {
  icon: LucideIcon;
  label: string;
  value: string;
  id?: string;
}

export function StatusMetric({ icon: Icon, label, value, id }: StatusMetricProps) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-card p-4">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary/15">
        <Icon className="h-5 w-5 text-primary" />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          {label}
        </p>
        <p id={id} className="font-mono text-xl font-bold text-foreground truncate">
          {value}
        </p>
      </div>
    </div>
  );
}
