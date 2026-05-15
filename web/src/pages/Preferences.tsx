import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Wifi, Server, Clock, FileText, Sliders, Shield, Activity } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useState, useEffect } from "react";
import { toast } from "sonner";

interface FieldsetProps {
  icon: React.ReactNode;
  legend: string;
  children: React.ReactNode;
}

function Fieldset({ icon, legend, children }: FieldsetProps) {
  return (
    <fieldset className="rounded-lg border border-border bg-card p-5 space-y-4">
      <legend className="font-heading text-sm font-semibold flex items-center gap-2 px-2 text-foreground">
        {icon} {legend}
      </legend>
      {children}
    </fieldset>
  );
}

function FormRow({ label, name, type = "text", value, onChange }: {
  label: string; name: string; type?: string; value: string; onChange: (name: string, value: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
      <Label htmlFor={name} className="text-sm text-muted-foreground">{label}</Label>
      <Input
        id={name}
        name={name}
        type={type}
        value={value}
        onChange={(e) => onChange(name, e.target.value)}
        className="sm:col-span-2 font-mono text-sm"
      />
    </div>
  );
}

const Preferences = () => {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<Record<string, string>>({});

  const { data: prefs } = useQuery({
    queryKey: ["preferences"],
    queryFn: api.getPreferences,
  });

  useEffect(() => {
    if (prefs) {
      const flat: Record<string, string> = {};
      for (const [k, v] of Object.entries(prefs)) {
        flat[k] = String(v ?? "");
      }
      setForm(flat);
    }
  }, [prefs]);

  const onChange = (name: string, value: string) => {
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const saveMutation = useMutation({
    mutationFn: (save: boolean) => api.savePreferences(form, save),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["preferences"] });
      if (res.errors?.length) {
        toast.error(`Errors: ${res.errors.join(", ")}`);
      } else {
        toast.success("Preferences saved");
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const f = (name: string) => form[name] ?? "";

  return (
    <div className="space-y-6">
      <PageHeader title="Preferences" breadcrumbs={[{ label: "Preferences" }]} />

      <div className="space-y-6 max-w-3xl">
        <Fieldset icon={<Wifi className="h-4 w-4 text-primary" />} legend="WiFi">
          <FormRow label="SSID" name="WiFi_SSID" value={f("WiFi_SSID")} onChange={onChange} />
          <FormRow label="Password" name="WiFi_Password" type="password" value={f("WiFi_Password")} onChange={onChange} />
          <FormRow label="Retry Count" name="WiFi_Retry_cnt" type="number" value={f("WiFi_Retry_cnt")} onChange={onChange} />
        </Fieldset>

        <Fieldset icon={<Server className="h-4 w-4 text-primary" />} legend="HTTP Server">
          <FormRow label="Username" name="Auth_Username" value={f("Auth_Username")} onChange={onChange} />
          <FormRow label="Password" name="Auth_Password" type="password" value={f("Auth_Password")} onChange={onChange} />
        </Fieldset>

        <Fieldset icon={<Clock className="h-4 w-4 text-primary" />} legend="Time">
          <FormRow label="NTP Server 1" name="NTP_Server1" value={f("NTP_Server1")} onChange={onChange} />
          <FormRow label="NTP Server 2" name="NTP_Server2" value={f("NTP_Server2")} onChange={onChange} />
          <FormRow label="NTP Server 3" name="NTP_Server3" value={f("NTP_Server3")} onChange={onChange} />
          <FormRow label="GMT Offset (s)" name="GMT_Offset_sec" type="number" value={f("GMT_Offset_sec")} onChange={onChange} />
          <FormRow label="Daylight Offset (s)" name="Daylight_Offset_sec" type="number" value={f("Daylight_Offset_sec")} onChange={onChange} />
        </Fieldset>

        <Fieldset icon={<FileText className="h-4 w-4 text-primary" />} legend="Logging">
          <FormRow label="Log Window" name="LOG_Window" type="number" value={f("LOG_Window")} onChange={onChange} />
          <FormRow label="Log Files Limit" name="LOG_Files_Limit" type="number" value={f("LOG_Files_Limit")} onChange={onChange} />
        </Fieldset>

        <Fieldset icon={<Sliders className="h-4 w-4 text-primary" />} legend="PID">
          <FormRow label="Algorithm" name="PID_Algorithm" type="number" value={f("PID_Algorithm")} onChange={onChange} />
          <FormRow label="Window" name="PID_Window" type="number" value={f("PID_Window")} onChange={onChange} />
          <FormRow label="Measure Interval" name="PID_MeasureInterval" type="number" value={f("PID_MeasureInterval")} onChange={onChange} />
          <FormRow label="Kp" name="PID_Kp" value={f("PID_Kp")} onChange={onChange} />
          <FormRow label="Ki" name="PID_Ki" value={f("PID_Ki")} onChange={onChange} />
          <FormRow label="Kd" name="PID_Kd" value={f("PID_Kd")} onChange={onChange} />
          <FormRow label="Temp Threshold" name="PID_Temp_Threshold" type="number" value={f("PID_Temp_Threshold")} onChange={onChange} />
        </Fieldset>

        <Fieldset icon={<Shield className="h-4 w-4 text-primary" />} legend="Safety">
          <FormRow label="Min Temperature" name="MIN_Temperature" type="number" value={f("MIN_Temperature")} onChange={onChange} />
          <FormRow label="Max Temperature" name="MAX_Temperature" type="number" value={f("MAX_Temperature")} onChange={onChange} />
          <FormRow label="Max Housing Temp" name="MAX_Housing_Temperature" type="number" value={f("MAX_Housing_Temperature")} onChange={onChange} />
          <FormRow label="Alarm Timeout" name="Alarm_Timeout" type="number" value={f("Alarm_Timeout")} onChange={onChange} />
          <FormRow label="Error Grace Count" name="MAX31855_Error_Grace_Count" type="number" value={f("MAX31855_Error_Grace_Count")} onChange={onChange} />
        </Fieldset>

        <Fieldset icon={<Activity className="h-4 w-4 text-primary" />} legend="Monitoring">
          <FormRow label="Serial Debug" name="DBG_Serial" type="number" value={f("DBG_Serial")} onChange={onChange} />
          <FormRow label="Syslog" name="DBG_Syslog" type="number" value={f("DBG_Syslog")} onChange={onChange} />
          <FormRow label="Syslog Server" name="DBG_Syslog_Srv" value={f("DBG_Syslog_Srv")} onChange={onChange} />
          <FormRow label="Syslog Port" name="DBG_Syslog_Port" type="number" value={f("DBG_Syslog_Port")} onChange={onChange} />
        </Fieldset>

        <div className="flex gap-3">
          <Button onClick={() => saveMutation.mutate(false)} variant="secondary" className="font-heading text-sm" disabled={saveMutation.isPending}>
            Apply (Session Only)
          </Button>
          <Button onClick={() => saveMutation.mutate(true)} className="font-heading text-sm" disabled={saveMutation.isPending}>
            Save to Flash
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Preferences;
