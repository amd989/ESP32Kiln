interface ReadingItemProps {
  label: string;
  value: string;
  id?: string;
}

export function ReadingItem({ label, value, id }: ReadingItemProps) {
  return (
    <div className="flex items-center justify-between border-l-2 border-primary/40 bg-muted/30 px-3 py-2 rounded-r-md">
      <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      <span id={id} className="font-mono text-sm font-semibold text-foreground">
        {value}
      </span>
    </div>
  );
}
