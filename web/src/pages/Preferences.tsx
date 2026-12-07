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

function SelectRow({ label, name, value, options, onChange }: {
  label: string; name: string; value: string; options: { value: string; label: string }[]; onChange: (name: string, value: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
      <Label htmlFor={name} className="text-sm text-muted-foreground">{label}</Label>
      <select
        id={name}
        name={name}
        value={value}
        onChange={(e) => onChange(name, e.target.value)}
        className="sm:col-span-2 font-mono text-sm h-9 rounded-md border border-input bg-background px-3"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  );
}

function RadioRow({ label, name, value, options, onChange }: {
  label: string; name: string; value: string; options: { value: string; label: string }[]; onChange: (name: string, value: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
      <Label className="text-sm text-muted-foreground">{label}</Label>
      <div className="sm:col-span-2 flex flex-wrap gap-4">
        {options.map((o) => (
          <label key={o.value} className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={(e) => onChange(name, e.target.value)}
              className="accent-primary"
            />
            {o.label}
          </label>
        ))}
      </div>
    </div>
  );
}

const WIFI_MODES = [
  { value: "0", label: "No WiFi" },
  { value: "1", label: "Connect to AP, fallback to own AP" },
  { value: "2", label: "Connect to AP only" },
  { value: "3", label: "Be Access Point only" },
];

const PID_ALGORITHMS = [
  { value: "0", label: "Ziegler-Nichols PI" },
  { value: "1", label: "Ziegler-Nichols PID" },
  { value: "2", label: "Tyreus-Luyben PI" },
  { value: "3", label: "Tyreus-Luyben PID" },
  { value: "4", label: "Ciancone-Marlin PI" },
  { value: "5", label: "Ciancone-Marlin PID" },
  { value: "6", label: "Amigof PI" },
  { value: "7", label: "Pessen Integral PID" },
  { value: "8", label: "Some Overshoot PID" },
  { value: "9", label: "No Overshoot PID" },
];

const TOGGLE_OPTIONS = [
  { value: "0", label: "Disabled" },
  { value: "1", label: "Enabled" },
];

const POE_OPTIONS = [
  { value: "0", label: "Proportional on Measurement" },
  { value: "1", label: "Proportional on Error" },
];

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
        <Fieldset icon={<Wifi className="h-4 w-4 text-primary" />} legend="WiFi / Network">
          <FormRow label="WiFi SSID" name="WiFi_SSID" value={f("WiFi_SSID")} onChange={onChange} />
          <FormRow label="WiFi Password" name="WiFi_Password" type="password" value={f("WiFi_Password")} onChange={onChange} />
          <RadioRow label="WiFi Mode" name="WiFi_Mode" value={f("WiFi_Mode")} options={WIFI_MODES} onChange={onChange} />
          <FormRow label="WiFi connection retry count (seconds, 0 = infinite)" name="WiFi_Retry_cnt" type="number" value={f("WiFi_Retry_cnt")} onChange={onChange} />
        </Fieldset>

        <Fieldset icon={<Server className="h-4 w-4 text-primary" />} legend="HTTP Authentication">
          <FormRow label="Web Username" name="Auth_Username" value={f("Auth_Username")} onChange={onChange} />
          <FormRow label="Web Password" name="Auth_Password" type="password" value={f("Auth_Password")} onChange={onChange} />
        </Fieldset>

        <Fieldset icon={<Clock className="h-4 w-4 text-primary" />} legend="Time and NTP">
          <FormRow label="NTP Server 1" name="NTP_Server1" value={f("NTP_Server1")} onChange={onChange} />
          <FormRow label="NTP Server 2" name="NTP_Server2" value={f("NTP_Server2")} onChange={onChange} />
          <FormRow label="NTP Server 3" name="NTP_Server3" value={f("NTP_Server3")} onChange={onChange} />
          <FormRow label="GMT Offset (seconds from UTC)" name="GMT_Offset_sec" type="number" value={f("GMT_Offset_sec")} onChange={onChange} />
          <FormRow label="Daylight Saving Offset (seconds)" name="Daylight_Offset_sec" type="number" value={f("Daylight_Offset_sec")} onChange={onChange} />
          <FormRow label="Initial Date if no NTP (YYYY-MM-DD)" name="Initial_Date" value={f("Initial_Date")} onChange={onChange} />
          <FormRow label="Initial Time if no NTP (HH:MM:SS)" name="Initial_Time" value={f("Initial_Time")} onChange={onChange} />
        </Fieldset>

        <Fieldset icon={<Sliders className="h-4 w-4 text-primary" />} legend="PID Configuration">
          <SelectRow label="PID Algorithm" name="PID_Algorithm" value={f("PID_Algorithm")} options={PID_ALGORITHMS} onChange={onChange} />
          <FormRow label="PID Window Size (ms, one PID cycle)" name="PID_Window" type="number" value={f("PID_Window")} onChange={onChange} />
          <FormRow label="Thermocouple Measure Interval (ms)" name="PID_MeasureInterval" type="number" value={f("PID_MeasureInterval")} onChange={onChange} />
          <FormRow label="Kp (Proportional gain)" name="PID_Kp" value={f("PID_Kp")} onChange={onChange} />
          <FormRow label="Ki (Integral gain)" name="PID_Ki" value={f("PID_Ki")} onChange={onChange} />
          <FormRow label="Kd (Derivative gain)" name="PID_Kd" value={f("PID_Kd")} onChange={onChange} />
          <RadioRow label="Proportional Mode" name="PID_POE" value={f("PID_POE")} options={POE_OPTIONS} onChange={onChange} />
          <FormRow label="Temperature Threshold for dwell (-1 = disabled)" name="PID_Temp_Threshold" type="number" value={f("PID_Temp_Threshold")} onChange={onChange} />
        </Fieldset>

        <Fieldset icon={<FileText className="h-4 w-4 text-primary" />} legend="Logging">
          <FormRow label="Log interval during program run (seconds, 0 = disabled)" name="LOG_Window" type="number" value={f("LOG_Window")} onChange={onChange} />
          <FormRow label="Maximum number of log files to keep (0 = unlimited)" name="LOG_Files_Limit" type="number" value={f("LOG_Files_Limit")} onChange={onChange} />
        </Fieldset>

        <Fieldset icon={<Shield className="h-4 w-4 text-primary" />} legend="Safety">
          <FormRow label="Minimum Temperature (below = error, abort)" name="MIN_Temperature" type="number" value={f("MIN_Temperature")} onChange={onChange} />
          <FormRow label="Maximum Temperature (above = error, abort)" name="MAX_Temperature" type="number" value={f("MAX_Temperature")} onChange={onChange} />
          <FormRow label="Maximum Housing Temperature (above = abort)" name="MAX_Housing_Temperature" type="number" value={f("MAX_Housing_Temperature")} onChange={onChange} />
          <FormRow label="Thermal Runaway timeout (minutes, 0 = disabled)" name="Thermal_Runaway" type="number" value={f("Thermal_Runaway")} onChange={onChange} />
          <FormRow label="Alarm duration after abort (seconds, 0 = disabled)" name="Alarm_Timeout" type="number" value={f("Alarm_Timeout")} onChange={onChange} />
          <FormRow label="MAX31855 thermocouple error grace count" name="MAX31855_Error_Grace_Count" type="number" value={f("MAX31855_Error_Grace_Count")} onChange={onChange} />
        </Fieldset>

        <Fieldset icon={<Activity className="h-4 w-4 text-primary" />} legend="Debug and Monitoring">
          <SelectRow label="Serial Debug Output" name="DBG_Serial" value={f("DBG_Serial")} options={TOGGLE_OPTIONS} onChange={onChange} />
          <SelectRow label="Syslog Remote Logging" name="DBG_Syslog" value={f("DBG_Syslog")} options={TOGGLE_OPTIONS} onChange={onChange} />
          <FormRow label="Syslog Server IP" name="DBG_Syslog_Srv" value={f("DBG_Syslog_Srv")} onChange={onChange} />
          <FormRow label="Syslog Server Port" name="DBG_Syslog_Port" type="number" value={f("DBG_Syslog_Port")} onChange={onChange} />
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
