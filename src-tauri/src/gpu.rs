use std::process::Command;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[derive(serde::Serialize)]
pub struct SystemStats {
    pub cpu: String,
    pub gpu: String,
    pub ram: String,
}

pub fn read_system_stats() -> SystemStats {
    #[cfg(target_os = "windows")]
    {
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let script = r#"
$cpu = [math]::Round((Get-Counter '\Processor(_Total)\% Processor Time' -ErrorAction SilentlyContinue).CounterSamples[0].CookedValue, 0)
$gpuSamples = (Get-Counter '\GPU Engine(*engtype_3D)\Utilization Percentage' -ErrorAction SilentlyContinue).CounterSamples
$gpu = if ($gpuSamples) { [math]::Round([math]::Min(100, ($gpuSamples | Measure-Object -Property CookedValue -Sum).Sum), 0) } else { $null }
$os = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue
$ram = if ($os -and $os.TotalVisibleMemorySize -gt 0) {
  [math]::Round((($os.TotalVisibleMemorySize - $os.FreePhysicalMemory) / $os.TotalVisibleMemorySize) * 100, 0)
} else { $null }
"$cpu|$gpu|$ram"
"#;
        if let Ok(out) = Command::new("powershell")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", script])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            let raw = String::from_utf8_lossy(&output.stdout).trim().to_string();
            let mut parts = raw.split('|');
            let c = parts.next().unwrap_or("").trim();
            let g = parts.next().unwrap_or("").trim();
            let r = parts.next().unwrap_or("").trim();
            return SystemStats {
                cpu: if c.is_empty() { "—".into() } else { format!("{}%", c) },
                gpu: if g.is_empty() { "—".into() } else { format!("{}%", g) },
                ram: if r.is_empty() { "—".into() } else { format!("{}%", r) },
            };
        }
    }

    SystemStats {
        cpu: "—".into(),
        gpu: "—".into(),
        ram: "—".into(),
    }
}
