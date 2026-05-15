import { PageHeader } from "@/components/PageHeader";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollText } from "lucide-react";

const mockLogs = [
  { name: "20240115_143210.log", size: "4.5 KB", program: "bisque_fire.txt" },
  { name: "20240112_091500.log", size: "3.8 KB", program: "glaze_cone6.txt" },
  { name: "20240110_160045.log", size: "2.1 KB", program: "glass_slump.txt" },
];

const Logs = () => {
  return (
    <div className="space-y-6">
      <PageHeader title="Data Logs" breadcrumbs={[{ label: "Logs" }]} />

      <div className="rounded-lg border border-border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="font-heading text-xs">Logfile</TableHead>
              <TableHead className="font-heading text-xs">Size</TableHead>
              <TableHead className="font-heading text-xs">Program Name</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {mockLogs.map((l) => (
              <TableRow key={l.name}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <ScrollText className="h-4 w-4 text-primary" />
                    <span className="font-mono text-sm">{l.name}</span>
                  </div>
                </TableCell>
                <TableCell className="font-mono text-sm text-muted-foreground">{l.size}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{l.program}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
};

export default Logs;
