import { PageHeader } from "@/components/PageHeader";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollText } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

const Logs = () => {
  const { data: logs = [], isLoading } = useQuery({
    queryKey: ["logs"],
    queryFn: api.getLogs,
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Data Logs" breadcrumbs={[{ label: "Logs" }]} />

      <div className="rounded-lg border border-border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="font-heading text-xs">Logfile</TableHead>
              <TableHead className="font-heading text-xs">Size</TableHead>
              <TableHead className="font-heading text-xs">Description</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground">Loading...</TableCell></TableRow>
            ) : logs.map((l) => (
              <TableRow key={l.name}>
                <TableCell>
                  <a href={`/api/logs/${encodeURIComponent(l.name)}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 hover:underline">
                    <ScrollText className="h-4 w-4 text-primary" />
                    <span className="font-mono text-sm">{l.name}</span>
                  </a>
                </TableCell>
                <TableCell className="font-mono text-sm text-muted-foreground">{l.size}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{l.description}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
};

export default Logs;
