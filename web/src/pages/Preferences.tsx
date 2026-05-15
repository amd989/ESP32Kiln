import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Wifi, Server, Clock, FileText, Sliders, Shield, Activity } from "lucide-react";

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

function FormRow({ label, name, type = "text", placeholder = "", defaultValue = "" }: {
  label: string; name: string; type?: string; placeholder?: string; defaultValue?: string;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
      <Label htmlFor={name} className="text-sm text-muted-foreground">{label}</Label>
      <Input id={name} name={name} type={type} placeholder={placeholder} defaultValue={defaultValue} className="sm:col-span-2 font-mono text-sm" />
    </div>
  );
}

const Preferences = () => {
  return (
    <div className="space-y-6">
      <PageHeader title="Preferences" breadcrumbs={[{ label: "Preferences" }]} />

      <form method="post" className="space-y-6 max-w-3xl">
        <Fieldset icon={<Wifi className="h-4 w-4 text-primary" />} legend="WiFi">
          <FormRow label="SSID" name="wifi_ssid" placeholder="Network name" />
          <FormRow label="Password" name="wifi_password" type="password" placeholder="••••••••" />
          <FormRow label="Hostname" name="wifi_hostname" defaultValue="esp32kiln" />
        </Fieldset>

        <Fieldset icon={<Server className="h-4 w-4 text-primary" />} legend="HTTP Server">
          <FormRow label="Username" name="http_user" defaultValue="admin" />
          <FormRow label="Password" name="http_password" type="password" />
          <FormRow label="Port" name="http_port" type="number" defaultValue="80" />
        </Fieldset>

        <Fieldset icon={<Clock className="h-4 w-4 text-primary" />} legend="Time">
          <FormRow label="NTP Server" name="ntp_server" defaultValue="pool.ntp.org" />
          <FormRow label="GMT Offset (s)" name="gmt_offset" type="number" defaultValue="0" />
        </Fieldset>

        <Fieldset icon={<FileText className="h-4 w-4 text-primary" />} legend="Program">
          <FormRow label="Default Profile" name="default_profile" />
          <FormRow label="Max Temperature (°C)" name="max_temp" type="number" defaultValue="1300" />
        </Fieldset>

        <Fieldset icon={<Sliders className="h-4 w-4 text-primary" />} legend="PID">
          <FormRow label="Kp" name="pid_kp" type="number" defaultValue="2.0" />
          <FormRow label="Ki" name="pid_ki" type="number" defaultValue="0.5" />
          <FormRow label="Kd" name="pid_kd" type="number" defaultValue="1.0" />
          <FormRow label="Sample Time (ms)" name="pid_sample" type="number" defaultValue="1000" />
        </Fieldset>

        <Fieldset icon={<Shield className="h-4 w-4 text-primary" />} legend="Safety">
          <FormRow label="Max Temp Limit (°C)" name="safety_max_temp" type="number" defaultValue="1350" />
          <FormRow label="Thermocouple Fault Timeout (s)" name="tc_fault_timeout" type="number" defaultValue="10" />
        </Fieldset>

        <Fieldset icon={<Activity className="h-4 w-4 text-primary" />} legend="Monitoring">
          <FormRow label="Logging Interval (s)" name="log_interval" type="number" defaultValue="5" />
          <FormRow label="Chart Update (s)" name="chart_interval" type="number" defaultValue="2" />
        </Fieldset>

        <Button type="submit" className="font-heading text-sm">Save Preferences</Button>
      </form>
    </div>
  );
};

export default Preferences;
