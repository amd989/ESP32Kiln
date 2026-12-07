import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FileText, Download, Trash2, Upload } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useRef } from "react";
import { toast } from "sonner";

const Profiles = () => {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const { data: programs = [], isLoading } = useQuery({
    queryKey: ["programs"],
    queryFn: api.getPrograms,
  });

  const loadMutation = useMutation({
    mutationFn: api.loadProgram,
    onSuccess: () => toast.success("Program loaded"),
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: api.deleteProgram,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      toast.success("Program deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const uploadMutation = useMutation({
    mutationFn: api.uploadProgram,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      toast.success("Program uploaded");
      if (fileRef.current) fileRef.current.value = "";
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const handleUpload = (e: React.FormEvent) => {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (file) uploadMutation.mutate(file);
  };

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
            {isLoading ? (
              <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">Loading...</TableCell></TableRow>
            ) : programs.length === 0 ? (
              <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-8">No programs found. Upload a program file below.</TableCell></TableRow>
            ) : programs.map((p) => (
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
                    <Button variant="ghost" size="sm" className="text-primary hover:text-primary" onClick={() => loadMutation.mutate(p.name)}>
                      <Download className="h-3.5 w-3.5 mr-1" /> Load
                    </Button>
                    <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => deleteMutation.mutate(p.name)}>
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
        <form onSubmit={handleUpload} className="flex flex-col sm:flex-row gap-3">
          <Input type="file" ref={fileRef} name="file" accept=".txt,.ino" className="flex-1" />
          <Button type="submit" className="font-heading text-sm" disabled={uploadMutation.isPending}>
            {uploadMutation.isPending ? "Uploading..." : "Upload"}
          </Button>
        </form>
      </div>
    </div>
  );
};

export default Profiles;
