import { useSimulation } from './hooks/useSimulation';
import { engine } from './engine/SimulationEngine';
import { Settings, Wind, Zap, Sun, CloudRainWind, Bell, ChevronDown, Activity, TrendingUp, BatteryCharging, AlertTriangle, Info } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, ResponsiveContainer, Tooltip as RechartsTooltip } from 'recharts';

const getUTCDatetime = () => {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const day = String(now.getUTCDate()).padStart(2, '0');
  const hours = String(now.getUTCHours()).padStart(2, '0');
  const minutes = String(now.getUTCMinutes()).padStart(2, '0');
  const seconds = String(now.getUTCSeconds()).padStart(2, '0');
  return {
    date: `${day}-${month}-${year}`,
    time: `${hours}:${minutes}:${seconds}`,
    zone: 'UTC'
  };
};

const getTurbineStatus = (t: any) => {
  if (t.stress === 100 || t.maintenanceMode || t.manualOff || t.health === 'Offline') {
    return 'Offline';
  }
  if (t.stress >= 75 && t.stress <= 99) {
    return 'Critical';
  }
  if (t.stress >= 45 && t.stress <= 74) {
    return 'Warning';
  }
  return 'Optimal';
};

const getStatusColor = (status: string) => {
  switch (status) {
    case 'Optimal': return '#00ff88';
    case 'Warning': return '#ffcc00';
    case 'Critical': return '#ff4444';
    case 'Offline': return '#666688';
    default: return '#00ff88';
  }
};

const BladePitchGauge = ({ value }: { value: number }) => {
  const minAngle = -150;
  const maxAngle = 60;
  const angle = minAngle + (value / 90) * (maxAngle - minAngle);
  const angleRad = (angle * Math.PI) / 180;

  const needleX = 40 + Math.cos(angleRad) * 24;
  const needleY = 40 + Math.sin(angleRad) * 24;

  return (
    <svg width="80" height="80" viewBox="0 0 80 80">
      <circle cx="40" cy="40" r="32" fill="none" stroke="#1E293B" strokeWidth="2" />
      {[...Array(12)].map((_, i) => {
        const tickAngle = -150 + i * 20;
        const tickRad = (tickAngle * Math.PI) / 180;
        const x1 = 40 + Math.cos(tickRad) * 26;
        const y1 = 40 + Math.sin(tickRad) * 26;
        const x2 = 40 + Math.cos(tickRad) * 32;
        const y2 = 40 + Math.sin(tickRad) * 32;
        return (
          <line
            key={i}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={tickAngle <= angle ? '#00E5FF' : '#2e3b4e'}
            strokeWidth="2"
          />
        );
      })}
      <line x1="40" y1="40" x2={needleX} y2={needleY} stroke="#00E5FF" strokeWidth="3" strokeLinecap="round" />
      <circle cx="40" cy="40" r="5" fill="#00E5FF" />
    </svg>
  );
};

const CircularProgress = ({ value }: { value: number }) => {
  const radius = 54;
  const stroke = 8;
  const normalizedRadius = radius - stroke * 2;
  const circumference = normalizedRadius * 2 * Math.PI;
  const strokeDashoffset = circumference - (value / 100) * circumference;

  return (
    <svg height={radius * 2} width={radius * 2}>
      <circle
        stroke="#1E293B"
        fill="transparent"
        strokeWidth={stroke}
        r={normalizedRadius}
        cx={radius}
        cy={radius}
      />
      <circle
        stroke="#10B981"
        fill="transparent"
        strokeWidth={stroke}
        strokeDasharray={circumference + ' ' + circumference}
        style={{ strokeDashoffset }}
        strokeLinecap="round"
        r={normalizedRadius}
        cx={radius}
        cy={radius}
        transform={`rotate(-90 ${radius} ${radius})`}
      />
      <text
        x="50%"
        y="52%"
        dy=".3em"
        textAnchor="middle"
        fill="#ffffff"
        fontSize="20px"
        fontWeight="bold"
        fontFamily="monospace"
      >
        {Math.round(value)}%
      </text>
    </svg>
  );
};

const SparkBars = () => (
  <svg width="70" height="42" viewBox="0 0 70 42">
    <rect x="0" y="28" width="6" height="14" fill="#00E5FF" opacity="0.3" rx="1" />
    <rect x="10" y="20" width="6" height="22" fill="#00E5FF" opacity="0.5" rx="1" />
    <rect x="20" y="10" width="6" height="32" fill="#00E5FF" opacity="0.7" rx="1" />
    <rect x="30" y="24" width="6" height="18" fill="#00E5FF" opacity="0.6" rx="1" />
    <rect x="40" y="6" width="6" height="36" fill="#00E5FF" opacity="0.9" rx="1" />
    <rect x="50" y="14" width="6" height="28" fill="#00E5FF" rx="1" />
    <rect x="60" y="2" width="6" height="40" fill="#00E5FF" rx="1" />
  </svg>
);

const getSystemStatusInfo = (state: any) => {
  const turbines = state.turbines;
  const isGlobalMaintenance = state.globalMaintenanceMode;
  const allMaintenance = turbines.length > 0 && turbines.every((t: any) => t.maintenanceMode);
  
  if (isGlobalMaintenance || allMaintenance) {
    return {
      text: 'Maintenance',
      class: 'status-Warning'
    };
  }

  const allOffline = turbines.length > 0 && turbines.every((t: any) => t.maintenanceMode || t.stress === 100 || t.health === 'Offline');
  if (allOffline) {
    return {
      text: 'Offline',
      class: 'status-Offline'
    };
  }

  const anyCritical = turbines.some((t: any) => t.stress >= 75 && t.stress <= 99 && !t.maintenanceMode);
  if (anyCritical) {
    return {
      text: 'Critical',
      class: 'status-Critical'
    };
  }

  const anyMaintenance = turbines.some((t: any) => t.maintenanceMode);
  const anyWarning = turbines.some((t: any) => t.stress >= 45 && t.stress <= 74 && !t.maintenanceMode);
  const anyOffline = turbines.some((t: any) => (t.stress === 100 || t.health === 'Offline') && !t.maintenanceMode);
  
  if (anyMaintenance) {
    return {
      text: 'Maintenance',
      class: 'status-Warning'
    };
  }

  if (anyWarning || anyOffline) {
    return {
      text: 'Degraded',
      class: 'status-Warning'
    };
  }

  return {
    text: 'Operational',
    class: 'status-Optimal'
  };
};

const getStabilityClass = (stability: number) => {
  if (stability === 0) return 'status-Offline';
  if (stability < 70) return 'status-Critical';
  if (stability < 95) return 'status-Warning';
  return 'status-Optimal';
};

function App() {
  const state = useSimulation();

  const averageStress = state.turbines.reduce((acc, t) => acc + t.stress, 0) / 6;
  const dt = getUTCDatetime();
  const systemStatus = getSystemStatusInfo(state);
  const stabilityClass = getStabilityClass(state.gridStability);

  return (
    <div className="app-container">
      {/* Top Navbar */}
      <nav className="top-navbar">
        <div className="navbar-logo-section">
          <div className="logo-icon-box">
            <Wind size={20} className="logo-icon" />
          </div>
          <div className="logo-text-box">
            <div className="logo-title">AeroFlow</div>
            <div className="logo-subtitle">GRID COMMAND</div>
          </div>
        </div>
 
        <div className="status-item">
          <div className={`status-indicator ${systemStatus.class}`}></div>
          <span className="status-label">SYSTEM</span>
          <span className="status-value" style={{ width: '130px', display: 'inline-block' }}>{systemStatus.text}</span>
        </div>

        <div className="status-item">
          <div className={`status-indicator ${stabilityClass}`}></div>
          <span className="status-label">GRID STABILITY</span>
          <span className="status-value font-mono" style={{ width: '85px', textAlign: 'right', display: 'inline-block', fontVariantNumeric: 'tabular-nums' }}>{state.gridStability.toFixed(1)}%</span>
        </div>

        <div className="sim-speed">
          <span className="sim-label">SIM</span>
          <span className="sim-value font-mono" style={{ width: '55px', textAlign: 'right', display: 'inline-block', fontVariantNumeric: 'tabular-nums' }}>1.0x</span>
        </div>

        <div className="timestamp font-mono flex items-center justify-center" style={{ width: '300px', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
          <span className="text-white">{dt.date}</span>
          <span className="text-muted mx-3 font-light">|</span>
          <span className="text-primary">{dt.time}</span>
        </div>

        <div className="notification-box">
          <Bell size={30} />
          <span className="notification-badge"></span>
        </div>

        <div className="profile-box">
          <div className="profile-avatar">EM</div>
          <div className="profile-details">
            <span className="profile-name">E. Marlow</span>
            <span className="profile-role">Grid Operator</span>
          </div>
          <ChevronDown size={14} className="profile-chevron" />
        </div>
      </nav>

      <div className="main-content">
        {/* Left Control Panel */}
        <aside className="sidebar-left">
          <div className="panel-section">
            <h2 className="panel-title">Environmental Control</h2>

            <div className="card env-control-card">
              <div className="control-group">
                <div className="flex justify-between items-center mb-2">
                  <span className="control-label">WIND SPEED</span>
                  <span className="control-value text-primary">{engine.getWindSpeed().toFixed(1)} <span className="text-xs text-muted font-normal">m/s</span></span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="30"
                  step="0.1"
                  value={engine.getWindSpeed()}
                  onChange={(e) => engine.setWindSpeed(parseFloat(e.target.value))}
                />
                <div className="flex justify-between text-xs text-muted mt-2 font-mono">
                  <span>0</span>
                  <span>10</span>
                  <span>20</span>
                  <span>30 m/s</span>
                </div>
              </div>

              <div className="control-group mt-4">
                <div className="flex justify-between items-center mb-2">
                  <span className="control-label">BLADE PITCH</span>
                  <span className="control-value text-primary">{state.globalBladeAngle.toFixed(0)}°</span>
                </div>
                <div className="flex items-center gap-4">
                  <BladePitchGauge value={state.globalBladeAngle} />
                  <div className="flex-col w-full">
                    <input
                      type="range"
                      min="0"
                      max="90"
                      value={state.globalBladeAngle}
                      onChange={(e) => engine.setGlobalBladeAngle(parseFloat(e.target.value))}
                      disabled={state.globalMaintenanceMode}
                      style={{ opacity: state.globalMaintenanceMode ? 0.3 : 1 }}
                    />
                    <div className="flex justify-between text-xs text-muted mt-2 font-mono">
                      <span>0°</span>
                      <span>FEATHER 90°</span>
                    </div>
                    <div className="text-xs text-muted mt-2 font-mono">
                      Lift coef • {(1.88 * (1 - state.globalBladeAngle / 90)).toFixed(2)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="maintenance-toggle-container">
                <div className="flex items-center gap-3">
                  <Settings className="text-warning" size={20} />
                  <span className="font-semibold text-sm">Maintenance Mode</span>
                </div>
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    checked={state.globalMaintenanceMode}
                    onChange={(e) => engine.setGlobalMaintenanceMode(e.target.checked)}
                  />
                  <span className="toggle-slider"></span>
                </label>
              </div>
            </div>
          </div>

          <div className="panel-section">
            <h2 className="panel-title">Environmental Presets</h2>
            <div className="card preset-card-container">
              <button className={`preset-btn ${engine.getWindSpeed() === 4.8 ? 'active' : ''}`} onClick={() => engine.applyPreset('Calm Day')}>
                <div className="flex items-center gap-3">
                  <Sun size={20} className="preset-icon" />
                  <div className="flex flex-col items-start">
                    <span className="font-semibold text-sm">Calm Day</span>
                    <span className="text-xs text-muted">4 m/s • clear</span>
                  </div>
                </div>
                {engine.getWindSpeed() === 4.8 && <span className="active-dot"></span>}
              </button>

              <button className={`preset-btn ${engine.getWindSpeed() === 22 ? 'active' : ''}`} onClick={() => engine.applyPreset('Storm Warning')}>
                <div className="flex items-center gap-3">
                  <CloudRainWind size={20} className="preset-icon" />
                  <div className="flex flex-col items-start">
                    <span className="font-semibold text-sm">Storm Warning</span>
                    <span className="text-xs text-muted">22 m/s • gusts</span>
                  </div>
                </div>
                {engine.getWindSpeed() === 22 && <span className="active-dot"></span>}
              </button>

              <button className={`preset-btn ${engine.getWindSpeed() === 14 ? 'active' : ''}`} onClick={() => engine.applyPreset('Grid Peak')}>
                <div className="flex items-center gap-3">
                  <Zap size={20} className="preset-icon" />
                  <div className="flex flex-col items-start">
                    <span className="font-semibold text-sm">Grid Peak</span>
                    <span className="text-xs text-muted">14 m/s • max load</span>
                  </div>
                </div>
                {engine.getWindSpeed() === 14 && <span className="active-dot"></span>}
              </button>
            </div>
          </div>

          <div className="panel-section mt-auto">
            <h2 className="panel-title">Plant Output</h2>
            <div className="card plant-output-card mb-4">
              <div className="flex justify-between items-start">
                <div>
                  <div className="metric-label">TOTAL GENERATION</div>
                  <div className="text-5xl font-mono text-primary font-bold mt-2">
                    {state.globalTotalPower.toFixed(1)}
                  </div>
                  <div className="text-xs text-muted mt-1">Megawatts • current</div>
                </div>
                <div className="spark-bars-container">
                  <SparkBars />
                </div>
              </div>

              <div className="divider-h mt-4 mb-4"></div>

              <div className="flex justify-between text-sm">
                <div>
                  <div className="metric-label">DAILY</div>
                  <div className="font-semibold text-white mt-1">{(487.2 + (state.globalTotalPower * 0.08)).toFixed(1)} <span className="text-xs text-muted">MWh</span></div>
                  <div className="text-xs text-optimal font-semibold mt-1">+12.4%</div>
                </div>
                <div>
                  <div className="metric-label">CAPACITY</div>
                  <div className="font-semibold text-white mt-1">
                    {Math.min(100, Math.round((state.globalTotalPower / 48) * 100))}%
                  </div>
                  <div className="text-xs text-muted mt-1">optimal</div>
                </div>
              </div>
            </div>

            <div className="card plant-output-card mb-4">
              <div className="flex justify-between items-center mb-3">
                <div className="flex items-center gap-2">
                  <Activity size={18} className="text-muted" />
                  <span className="control-label">MECHANICAL STRESS</span>
                </div>
                <span className="font-mono font-bold text-lg" style={{ color: averageStress > 80 ? 'var(--color-critical)' : averageStress > 40 ? 'var(--color-warning)' : 'var(--color-optimal)' }}>
                  {Math.round(averageStress)}%
                </span>
              </div>
              <div className="stress-progress-bar-container">
                <div className="stress-progress-bar" style={{
                  width: `${averageStress}%`,
                  background: `linear-gradient(90deg, #10B981 0%, ${averageStress > 80 ? '#EF4444' : averageStress > 40 ? '#F59E0B' : '#10B981'} 100%)`
                }}></div>
              </div>
              <div className="stress-ticks">
                {[...Array(11)].map((_, i) => (
                  <span key={i} className="stress-tick"></span>
                ))}
              </div>
              <div className="flex justify-between text-xs text-muted mt-2 font-mono">
                <span>Nominal</span>
                <span>Critical</span>
              </div>
            </div>

            <div className="card plant-output-card">
              <div className="control-label mb-3">GRID HEALTH</div>
              <div className="flex items-center gap-6">
                <CircularProgress value={state.gridStability} />
                <div className="grid-health-details w-full">
                  <div className="flex justify-between items-center text-sm font-mono" style={{ paddingTop: '0.45rem', paddingBottom: '0.45rem' }}>
                    <span className="flex items-center gap-2 text-muted">
                      <span className="status-dot status-Optimal" style={{ width: 8, height: 8 }}></span> Frequency
                    </span>
                    <span className="text-white font-semibold">60.02 Hz</span>
                  </div>
                  <div className="flex justify-between items-center text-sm font-mono" style={{ paddingTop: '0.45rem', paddingBottom: '0.45rem' }}>
                    <span className="flex items-center gap-2 text-muted">
                      <span className="status-dot status-Optimal" style={{ width: 8, height: 8 }}></span> Voltage
                    </span>
                    <span className="text-white font-semibold">11.00 kV</span>
                  </div>
                  <div className="flex justify-between items-center text-sm font-mono" style={{ paddingTop: '0.45rem', paddingBottom: '0.45rem' }}>
                    <span className="flex items-center gap-2 text-muted">
                      <span className="status-dot status-Warning" style={{ width: 8, height: 8 }}></span> Phase drift
                    </span>
                    <span className="text-warning font-semibold">0.41°</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* Center Panel (Turbine Grid & Total Energy) */}
        <main className="center-panel">

          <div className="turbine-legend-row">
            <div className="legend-item">
              <span className="legend-dot" style={{ backgroundColor: '#00ff88', boxShadow: '0 0 6px rgba(0, 255, 136, 0.4)' }}></span>
              <span className="legend-text">Optimal</span>
            </div>
            <div className="legend-item">
              <span className="legend-dot" style={{ backgroundColor: '#ffcc00', boxShadow: '0 0 6px rgba(255, 204, 0, 0.4)' }}></span>
              <span className="legend-text">Warning</span>
            </div>
            <div className="legend-item">
              <span className="legend-dot" style={{ backgroundColor: '#ff4444', boxShadow: '0 0 6px rgba(255, 68, 68, 0.4)' }}></span>
              <span className="legend-text">Critical</span>
            </div>
            <div className="legend-item">
              <span className="legend-dot" style={{ backgroundColor: '#666688', boxShadow: '0 0 6px rgba(102, 102, 136, 0.4)' }}></span>
              <span className="legend-text">Offline</span>
            </div>
          </div>

          <div className="turbine-grid">
            {state.turbines.map(t => {
              const status = getTurbineStatus(t);
              const color = getStatusColor(status);
              const isCritical = status === 'Critical';

              return (
                <div key={t.id} className={`card turbine-card ${isCritical ? 'pulsing-critical' : ''}`} style={{
                  borderColor: color,
                  boxShadow: isCritical ? '0 0 15px rgba(255, 68, 68, 0.2)' : 'none'
                }}>
                  {/* 1. TOP - turbine spinning animation */}
                  <div className="turbine-animation-box">
                    <img src="/windturbaine.svg" className="turbine-illust-svg" alt="" />
                  </div>

                  {/* 2. BELOW ANIMATION - turbine title & status */}
                  <div className="turbine-card-header">
                    <div className="flex items-center gap-2">
                      <Wind size={18} style={{ color: status === 'Offline' ? '#666688' : '#ffffff' }} />
                      <span className="font-mono font-semibold">{t.id} - {t.name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono uppercase" style={{ color: color }}>{status}</span>
                      <div className="status-dot" style={{ backgroundColor: color, boxShadow: `0 0 6px ${color}` }}></div>
                    </div>
                  </div>

                  {/* 3. BELOW TITLE - 2x2 data grid */}
                  <div className="turbine-metrics">
                    <div>
                      <div className="metric-label">Power</div>
                      <div className="metric-value text-primary">{t.powerOutput.toFixed(1)} <span className="text-sm text-muted">MW</span></div>
                    </div>
                    <div>
                      <div className="metric-label">RPM</div>
                      <div className="metric-value">{t.rpm.toFixed(0)}</div>
                    </div>
                    <div>
                      <div className="metric-label">Stress</div>
                      <div className="metric-value" style={{ color: color }}>
                        {t.stress.toFixed(0)}%
                      </div>
                    </div>
                    <div>
                      <div className="metric-label">Temp</div>
                      <div className="metric-value">{t.temperature.toFixed(0)} <span className="text-sm text-muted">°C</span></div>
                    </div>
                  </div>

                  {/* 4. & 5. BLADE PITCH slider & MAINTENANCE MODE toggle */}
                  <div className="turbine-controls">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-xs text-muted uppercase">Blade Pitch</span>
                      <span className="text-xs font-mono">{t.bladeAngle.toFixed(0)}°</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="90"
                      value={t.bladeAngle}
                      onChange={(e) => engine.setTurbineBladeAngle(t.id, parseFloat(e.target.value))}
                      disabled={t.maintenanceMode}
                      style={{ opacity: t.maintenanceMode ? 0.3 : 1 }}
                    />

                    <button
                      className="btn w-full justify-center mt-3"
                      style={{
                        borderColor: t.maintenanceMode ? 'var(--color-warning)' : 'var(--border-color)',
                        color: t.maintenanceMode ? 'var(--color-warning)' : 'inherit'
                      }}
                      onClick={() => engine.toggleMaintenanceMode(t.id)}
                    >
                      <Settings size={14} />
                      {t.maintenanceMode ? 'Resume Operations' : 'Maintenance Mode'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="total-energy-bar mt-auto">
            <div>
              <div className="text-sm text-primary uppercase tracking-widest mb-1 flex items-center gap-2">
                <Zap size={16} /> Total Grid Output
              </div>
              <div className="text-muted text-sm font-mono">Real-time aggregate across all nodes</div>
            </div>
            <div className="text-right">
              <div className="text-5xl font-mono text-white" style={{ textShadow: '0 0 20px rgba(0, 229, 255, 0.4)' }}>
                {state.globalTotalPower.toFixed(2)} <span className="text-xl text-muted">MW</span>
              </div>
            </div>
          </div>
        </main>

        {/* Right Sidebar (Telemetry) */}
        <aside className="sidebar-right telemetry-panel">
          {/* 1. POWER OUTPUT CARD */}
          <div className="card telemetry-card">
            <div className="telemetry-header">
              <div className="flex justify-between items-start">
                <div>
                  <h2 className="telemetry-title text-white font-bold text-lg mb-1" style={{ textTransform: 'none', letterSpacing: 'normal' }}>Power Output</h2>
                  <div className="telemetry-subtitle text-xs text-muted font-mono tracking-wider uppercase">LAST 60 SECONDS</div>
                </div>
                <div className="flex gap-2">
                  <span className="telemetry-pill badge-gray font-mono text-xs font-bold px-2 py-1 rounded">MW</span>
                  <span className="telemetry-pill badge-live text-optimal font-mono text-xs font-bold flex items-center gap-2 px-2 py-1 rounded">
                    <span className="live-dot bg-optimal"></span> LIVE
                  </span>
                </div>
              </div>
            </div>

            <div className="telemetry-metrics mt-4 flex justify-between items-end">
              <div className="flex items-baseline gap-2">
                <span className="text-5xl font-mono text-primary font-bold">{state.globalTotalPower.toFixed(2)}</span>
                <span className="text-sm text-muted font-mono">MW · aggregate</span>
              </div>
              <div className="flex items-center gap-1 text-optimal font-mono text-sm font-bold mb-1">
                <TrendingUp size={16} /> +3.8%
              </div>
            </div>

            <div className="telemetry-chart-container mt-6" style={{ height: '140px', margin: '0 -1.75rem -1.75rem -1.75rem' }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={state.history} margin={{ top: 10, right: 0, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorPower" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--color-primary)" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="var(--color-primary)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="time" hide />
                  <YAxis domain={[0, 'auto']} hide />
                  <RechartsTooltip
                    contentStyle={{ backgroundColor: 'var(--bg-panel)', border: '1px solid var(--border-color)' }}
                    labelStyle={{ display: 'none' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="power"
                    stroke="var(--color-primary)"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#colorPower)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
              <div className="chart-x-axis flex justify-between text-xs text-muted font-mono px-4 mt-2 mb-2">
                <span>-60s</span><span>-45s</span><span>-30s</span><span>-15s</span><span>now</span>
              </div>
            </div>
          </div>

          {/* 2. GRID STABILITY CARD */}
          <div className="card telemetry-card">
            <div className="telemetry-header mb-4">
              <h2 className="telemetry-title text-white font-bold text-lg mb-1" style={{ textTransform: 'none', letterSpacing: 'normal' }}>Grid Stability</h2>
              <div className="telemetry-subtitle text-xs text-muted font-mono tracking-wider uppercase">FREQUENCY · PHASE · LOAD</div>
            </div>

            <div className="telemetry-chart-container" style={{ height: '100px', margin: '0 -1.75rem' }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={state.history.map(d => ({ ...d, stability: d.power > 0 ? 60.02 + Math.sin(d.time * 2) * 0.1 + Math.cos(d.time * 3) * 0.05 : 0 }))} margin={{ top: 10, right: 0, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorStability" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--color-optimal)" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="var(--color-optimal)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <YAxis domain={[59, 61]} hide />
                  <Area
                    type="step"
                    dataKey="stability"
                    stroke="var(--color-optimal)"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#colorStability)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="chart-x-axis flex justify-between text-xs text-muted font-mono px-2 mt-2 mb-4">
              <span>-60s</span><span>-45s</span><span>-30s</span><span>-15s</span><span>now</span>
            </div>

            <div className="grid-stability-metrics flex justify-between pt-4 border-t" style={{ borderColor: 'var(--border-color)', margin: '0 -1.75rem', padding: '1.25rem 1.75rem 0 1.75rem' }}>
              <div className="stability-metric text-center flex-1">
                <div className="metric-label text-xs text-muted font-mono mb-2">FREQ</div>
                <div className="metric-value font-mono font-bold text-xl text-white">60.02<span className="text-sm font-normal text-muted ml-1">Hz</span></div>
              </div>
              <div className="stability-metric text-center flex-1 border-l border-r" style={{ borderColor: 'var(--border-color)' }}>
                <div className="metric-label text-xs text-muted font-mono mb-2">THD</div>
                <div className="metric-value font-mono font-bold text-xl text-white">1.8<span className="text-sm font-normal text-muted ml-1">%</span></div>
              </div>
              <div className="stability-metric text-center flex-1">
                <div className="metric-label text-xs text-muted font-mono mb-2">Δ PHASE</div>
                <div className="metric-value font-mono font-bold text-xl text-warning">0.41<span className="text-sm font-normal text-warning ml-1">°</span></div>
              </div>
            </div>
          </div>

          {/* 3. BATTERY STORAGE CARD */}
          <div className="card telemetry-card">
            <div className="flex justify-between items-start mb-6">
              <div>
                <h2 className="telemetry-title text-white font-bold text-lg mb-1" style={{ textTransform: 'none', letterSpacing: 'normal' }}>Battery Storage</h2>
                <div className="telemetry-subtitle text-xs text-muted font-mono tracking-wider uppercase">BANK A · LFP 12 MWH</div>
              </div>
              <span className="telemetry-pill badge-live text-optimal border border-optimal font-mono text-xs font-bold flex items-center gap-2 px-2 py-1 rounded">
                <span className="live-dot bg-optimal"></span> CHARGING
              </span>
            </div>

            <div className="battery-visualization flex items-center gap-4">
              <BatteryCharging size={28} className="text-primary" />
              <div className="battery-bar-container flex-1 flex gap-1 h-8">
                <div className="flex-1 rounded-l" style={{ background: 'linear-gradient(90deg, #10B981, #059669)' }}></div>
                <div className="flex-1" style={{ background: 'linear-gradient(90deg, #059669, #00E5FF)' }}></div>
                <div className="flex-1" style={{ background: 'linear-gradient(90deg, #00E5FF, #00C6FF)' }}></div>
                <div className="flex-1" style={{ background: 'linear-gradient(90deg, #00C6FF, #0096FF)' }}></div>
                <div className="flex-1 flex items-center justify-center font-mono text-xs font-bold text-white bg-opacity-40" style={{ background: 'linear-gradient(90deg, #0096FF, rgba(0, 150, 255, 0.4))' }}>50%</div>
                <div className="flex-1 bg-black bg-opacity-40" style={{ backgroundColor: 'rgba(0,0,0,0.4)' }}></div>
                <div className="flex-1 bg-black bg-opacity-40" style={{ backgroundColor: 'rgba(0,0,0,0.4)' }}></div>
                <div className="flex-1 rounded-r bg-black bg-opacity-40" style={{ backgroundColor: 'rgba(0,0,0,0.4)' }}></div>
              </div>
            </div>

            <div className="flex justify-between items-center mt-4 text-sm font-mono text-muted">
              <span>8.34 MWh stored</span>
              <span className="text-primary font-bold">+1.2 MW</span>
              <span>ETA 02:18</span>
            </div>
          </div>

          {/* 4. STATISTICS GRID */}
          <div className="stats-grid grid grid-cols-2" style={{ gap: '1.25rem' }}>
            <div className="card stat-card flex flex-col justify-between" style={{ padding: '1.5rem' }}>
              <div className="stat-label text-xs text-muted font-mono uppercase flex items-center gap-2 mb-3"><Zap size={14} /> CAPACITY FACTOR</div>
              <div className="stat-value font-mono text-3xl font-bold text-white mb-1">68.4<span className="text-lg text-muted font-normal ml-1">%</span></div>
              <div className="stat-trend text-optimal font-mono text-sm">+2.1</div>
            </div>
            <div className="card stat-card flex flex-col justify-between" style={{ padding: '1.5rem' }}>
              <div className="stat-label text-xs text-muted font-mono uppercase flex items-center gap-2 mb-3"><Zap size={14} /> AVAIL.</div>
              <div className="stat-value font-mono text-3xl font-bold text-white mb-1">98.7<span className="text-lg text-muted font-normal ml-1">%</span></div>
              <div className="stat-trend text-muted font-mono text-sm">nominal</div>
            </div>
            <div className="card stat-card flex flex-col justify-between" style={{ padding: '1.5rem' }}>
              <div className="stat-label text-xs text-muted font-mono uppercase flex items-center gap-2 mb-3"><Zap size={14} /> CO₂ AVOIDED</div>
              <div className="stat-value font-mono text-3xl font-bold text-white mb-1">412<span className="text-lg text-muted font-normal ml-1">t/day</span></div>
              <div className="stat-trend text-optimal font-mono text-sm">+8.4</div>
            </div>
            <div className="card stat-card flex flex-col justify-between" style={{ padding: '1.5rem' }}>
              <div className="stat-label text-xs text-muted font-mono uppercase flex items-center gap-2 mb-3"><Zap size={14} /> REVENUE</div>
              <div className="stat-value font-mono text-3xl font-bold text-white mb-1">$24.8k<span className="text-lg text-muted font-normal ml-1">/hr</span></div>
              <div className="stat-trend text-optimal font-mono text-sm">+3.1</div>
            </div>
          </div>

          {/* 5. SYSTEM ALERTS */}
          <div className="card telemetry-card">
            <div className="telemetry-header mb-4">
              <h2 className="telemetry-title text-white font-bold text-lg mb-1" style={{ textTransform: 'none', letterSpacing: 'normal' }}>System Alerts</h2>
              <div className="telemetry-subtitle text-xs text-muted font-mono tracking-wider uppercase">3 ACTIVE</div>
            </div>
            <div className="alerts-list flex flex-col gap-3">
              <div className="alert-item flex items-start gap-3 p-3 rounded border" style={{ borderColor: 'rgba(239, 68, 68, 0.3)', backgroundColor: 'rgba(239, 68, 68, 0.05)' }}>
                <AlertTriangle size={18} className="text-critical shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="flex justify-between mb-1">
                    <span className="font-bold text-white text-sm font-mono">T-04 · gearbox vibration</span>
                    <span className="text-xs text-muted font-mono">00:14</span>
                  </div>
                  <div className="text-xs text-muted font-mono">2.4 mm/s rms · threshold 2.0</div>
                </div>
              </div>
              <div className="alert-item flex items-start gap-3 p-3 rounded border" style={{ borderColor: 'rgba(245, 158, 11, 0.3)', backgroundColor: 'rgba(245, 158, 11, 0.05)' }}>
                <AlertTriangle size={18} className="text-warning shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="flex justify-between mb-1">
                    <span className="font-bold text-white text-sm font-mono">T-02 · yaw misalignment</span>
                    <span className="text-xs text-muted font-mono">00:42</span>
                  </div>
                  <div className="text-xs text-muted font-mono">6.1° drift from wind vector</div>
                </div>
              </div>
              <div className="alert-item flex items-start gap-3 p-3 rounded border" style={{ borderColor: 'rgba(0, 229, 255, 0.3)', backgroundColor: 'rgba(0, 229, 255, 0.05)' }}>
                <Info size={18} className="text-primary shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="flex justify-between mb-1">
                    <span className="font-bold text-white text-sm font-mono">Curtailment lifted · sector 7</span>
                    <span className="text-xs text-muted font-mono">01:08</span>
                  </div>
                  <div className="text-xs text-muted font-mono">grid demand restored</div>
                </div>
              </div>
            </div>
          </div>

          {/* 6. ACTIVITY LOG */}
          <div className="card telemetry-card flex-1 flex flex-col">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h2 className="telemetry-title text-white font-bold text-lg mb-1" style={{ textTransform: 'none', letterSpacing: 'normal' }}>Activity Log</h2>
                <div className="telemetry-subtitle text-xs text-muted font-mono tracking-wider uppercase">SCADA STREAM</div>
              </div>
              <span className="telemetry-pill badge-live text-optimal border border-optimal font-mono text-xs font-bold flex items-center gap-2 px-2 py-1 rounded">
                <span className="live-dot bg-optimal"></span> TAIL
              </span>
            </div>
            <div className="log-stream font-mono text-xs flex flex-col gap-2 overflow-y-auto" style={{ maxHeight: '180px' }}>
              <div className="log-line flex gap-3">
                <span className="text-primary shrink-0">08:42:11</span>
                <span className="text-optimal font-bold shrink-0">[OK] </span>
                <span className="text-muted">T-05 pitch trim applied +1.2°</span>
              </div>
              <div className="log-line flex gap-3">
                <span className="text-primary shrink-0">08:42:09</span>
                <span className="text-muted font-bold shrink-0">[INF]</span>
                <span className="text-muted">Grid dispatch ACK · 38.4 MW</span>
              </div>
              <div className="log-line flex gap-3">
                <span className="text-primary shrink-0">08:42:04</span>
                <span className="text-warning font-bold shrink-0">[WRN]</span>
                <span className="text-muted">T-02 yaw misalignment 6.1°</span>
              </div>
              <div className="log-line flex gap-3">
                <span className="text-primary shrink-0">08:41:58</span>
                <span className="text-critical font-bold shrink-0">[ERR]</span>
                <span className="text-muted">T-04 gearbox vib 2.4 mm/s</span>
              </div>
              <div className="log-line flex gap-3">
                <span className="text-primary shrink-0">08:41:50</span>
                <span className="text-optimal font-bold shrink-0">[OK] </span>
                <span className="text-muted">Battery bank A charging 1.2 MW</span>
              </div>
              <div className="log-line flex gap-3">
                <span className="text-primary shrink-0">08:41:43</span>
                <span className="text-muted font-bold shrink-0">[INF]</span>
                <span className="text-muted">Telemetry sync 17 ms · 6/6 nod...</span>
              </div>
              <div className="log-line flex gap-3">
                <span className="text-primary shrink-0">08:41:31</span>
                <span className="text-optimal font-bold shrink-0">[OK] </span>
                <span className="text-muted">T-01 reached nominal output</span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default App;
