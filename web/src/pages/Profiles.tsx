import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FileText, Download, Trash2, Upload } from "lucide-react";

const mockProfiles = [
  { name: "bisque_fire.txt", size: "1.2 KB", description: "Standard bisque firing to cone 06" },
  { name: "glaze_cone6.txt", size: "1.8 KB", description: "Mid-range glaze firing to cone 6" },
  { name: "glass_slump.txt", size: "0.9 KB", description: "Glass slumping at 680°C" },
  { name: "annealing.txt", size: "0.6 KB", description: "Glass annealing schedule" },
];

const Profiles = () => {
  return (
    <div className="space-y-6">
      <PageHeader title="Temperature Profiles" breadcrumbs={[{ label: "Profiles" }]} />

      <div className="rounded-lg border border-border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="font-heading text-xs">Name</TableHead>
              <TableHead className="font-heading text-xs">Size</TableHead>
              <TableHead className="font-heading text-xs">Description</TableHead>
              <TableHead className="font-heading text-xs text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {mockProfiles.map((p) => (
              <TableRow key={p.name}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary" />
                    <span className="font-mono text-sm">{p.name}</span>
                  </div>
                </TableCell>
                <TableCell className="font-mono text-sm text-muted-foreground">{p.size}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{p.description}</TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="sm" className="text-primary hover:text-primary">
                      <Download className="h-3.5 w-3.5 mr-1" /> Load
                    </Button>
                    <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive">
                      <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="rounded-lg border-2 border-dashed border-warning/40 bg-warning/5 p-6">
        <h2 className="font-heading text-sm font-semibold text-foreground mb-3">
          <Upload className="inline h-4 w-4 mr-2 text-warning" />
          Upload New Program
        </h2>
        <form action="/upload" method="post" encType="multipart/form-data" className="flex flex-col sm:flex-row gap-3">
          <Input type="file" name="file" accept=".txt,.ino" className="flex-1" />
          <Button type="submit" className="font-heading text-sm">Upload</Button>
        </form>
      </div>
    </div>
  );
};

export default Profiles;
