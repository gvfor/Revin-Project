export type TurbineStatus = 'Optimal' | 'Warning' | 'Critical' | 'Offline';

export interface TurbineState {
  id: string;
  name: string;
  health: TurbineStatus;
  powerOutput: number; // MW
  rpm: number;
  temperature: number; // Celsius
  windEfficiency: number; // %
  stress: number; // 0-100%
  bladeAngle: number; // 0-90 degrees. 35 is optimal for normal winds. 90 is feathered.
  maintenanceMode: boolean;
}

export interface GridState {
  globalTotalPower: number;
  gridStability: number;
  turbines: TurbineState[];
  history: { time: number; power: number }[];
  globalBladeAngle: number;
  globalMaintenanceMode: boolean;
}

export type Preset = 'Calm Day' | 'Storm Warning' | 'Grid Peak' | 'Manual';

export class SimulationEngine {
  private windSpeed: number = 4.8;
  private globalBladeAngle: number = 35;
  private globalMaintenanceMode: boolean = false;
  private turbines: TurbineState[] = [];
  private history: { time: number; power: number }[] = [];
  private listeners: ((state: GridState) => void)[] = [];
  private intervalId: number | null = null;
  private tickCount: number = 0;

  constructor() {
    this.initTurbines();
  }

  private initTurbines() {
    const names = ['Aegir', 'Boreas', 'Caelus', 'Draugnir', 'Eos', 'Freyr'];
    this.turbines = names.map((name, i) => ({
      id: `T-0${i + 1}`,
      name,
      health: 'Optimal',
      powerOutput: 0,
      rpm: 0,
      temperature: 30,
      windEfficiency: 100,
      stress: 0,
      bladeAngle: 35, // default optimal
      maintenanceMode: false,
    }));
    // Pre-fill history
    for (let i = 0; i < 60; i++) {
      this.history.push({ time: i, power: 0 });
    }
  }

  public setWindSpeed(speed: number) {
    this.windSpeed = speed;
    this.notifyListeners(this.getState());
  }
  
  public getWindSpeed() {
    return this.windSpeed;
  }

  public setGlobalBladeAngle(angle: number) {
    this.globalBladeAngle = angle;
    // Set all active turbines (not in manual maintenance mode, or all of them for global sync)
    this.turbines.forEach((t) => {
      if (!t.maintenanceMode) {
        t.bladeAngle = angle;
      }
    });
    this.notifyListeners(this.getState());
  }

  public getGlobalBladeAngle() {
    return this.globalBladeAngle;
  }

  public setGlobalMaintenanceMode(active: boolean) {
    this.globalMaintenanceMode = active;
    this.turbines.forEach((t) => {
      t.maintenanceMode = active;
      if (active) {
        t.stress = 0;
        t.powerOutput = 0;
        t.rpm = 0;
        t.health = 'Offline';
      } else {
        t.stress = 0; // Reset stress to 0 when manual mode is turned off
        t.health = 'Optimal';
      }
    });
    this.notifyListeners(this.getState());
  }

  public getGlobalMaintenanceMode() {
    return this.globalMaintenanceMode;
  }

  public setTurbineBladeAngle(id: string, angle: number) {
    const t = this.turbines.find((t) => t.id === id);
    if (t) {
      t.bladeAngle = angle;
      this.notifyListeners(this.getState());
    }
  }

  public toggleMaintenanceMode(id: string) {
    const t = this.turbines.find((t) => t.id === id);
    if (t) {
      t.maintenanceMode = !t.maintenanceMode;
      if (t.maintenanceMode) {
        t.stress = 0;
        t.powerOutput = 0;
        t.rpm = 0;
        t.health = 'Offline';
      } else {
        t.stress = 0; // Reset stress to 0 when manual mode is turned off
        t.health = 'Optimal';
      }
      this.notifyListeners(this.getState());
    }
  }

  public applyPreset(preset: Preset) {
    switch (preset) {
      case 'Calm Day':
        this.windSpeed = 4.8;
        this.setGlobalBladeAngle(35);
        break;
      case 'Storm Warning':
        this.windSpeed = 22;
        // Do not auto-feather, let user manage it to see stress mechanics, or maybe feather some?
        // Let's feather half of them to show different states
        this.turbines.forEach((t, i) => {
           if(!t.maintenanceMode) t.bladeAngle = i % 2 === 0 ? 90 : 35; 
        });
        break;
      case 'Grid Peak':
        this.windSpeed = 14;
        this.setGlobalBladeAngle(35);
        break;
    }
    this.notifyListeners(this.getState());
  }

  public start() {
    if (this.intervalId) return;
    if (typeof window !== 'undefined') {
      this.intervalId = window.setInterval(() => this.tick(), 500);
    }
  }

  public stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  private tick() {
    this.tickCount++;
    console.log("Tick - Count:", this.tickCount, "WindSpeed:", this.windSpeed, "T-01 stress:", this.turbines[0].stress, "T-02 stress:", this.turbines[1].stress, "T-02 bladeAngle:", this.turbines[1].bladeAngle);
    let totalPower = 0;
    
    this.turbines.forEach((t) => {
      // Early return ONLY for maintenanceMode. Offline from stress must still compute stress recovery.
      if (t.maintenanceMode) {
        t.powerOutput = 0;
        t.rpm = Math.max(0, t.rpm - 1);
        t.temperature = Math.max(20, t.temperature - 0.5);
        return;
      }

      // 1. Calculate Efficiency based on blade angle
      // Optimal is 35. Deviation reduces efficiency.
      const deviation = Math.abs(t.bladeAngle - 35);
      t.windEfficiency = Math.max(0, 100 - (deviation * 1.5)); // Drops off as angle deviates

      // 2. Physics & Output
      // If blade is feathered (angle -> 90), it catches less wind, rpm drops, power drops
      const effectiveWind = this.windSpeed * (t.windEfficiency / 100);
      
      let targetRpm = effectiveWind * 0.8;
      if (t.stress === 100) {
        targetRpm = 0; // Decelerate to 0 when offline due to stress
      }
      // Smoothing RPM changes
      t.rpm += (targetRpm - t.rpm) * 0.2;

      let targetPower = (t.rpm * 0.5) * (t.windEfficiency / 100);
      if (t.stress === 100) {
        targetPower = 0; // Force 0 MW output when offline due to stress
      }
      t.powerOutput = parseFloat(targetPower.toFixed(2));

      // 3. Stress Calculation
      // "Stress increases when wind speed > 15 m/s AND blade angle deviation from optimal (35°) is high."
      const wasOffline = t.stress === 100;
      if (this.windSpeed > 15) {
        if (t.bladeAngle < 60) {
          // It's catching too much wind. Capped at 2% increase per tick.
          const stressIncrease = Math.min(2, (this.windSpeed - 15) * 0.15);
          t.stress = Math.min(100, t.stress + stressIncrease);
          t.temperature = Math.min(120, t.temperature + 1);
        } else {
          // Feathered, stress recovers slowly even in storm (-2%)
          t.stress = Math.max(0, t.stress - 2);
          t.temperature = Math.max(30, t.temperature - 0.5);
        }
      } else {
        // Normal wind, stress recovers (-1%)
        t.stress = Math.max(0, t.stress - 1);
        t.temperature = 30 + (t.powerOutput * 5); // baseline temp
      }

      // Ensure temperature is strictly capped at 120°C
      t.temperature = Math.min(120, t.temperature);

      // If it was offline and stress has successfully recovered below 100, restart fresh
      if (wasOffline && t.stress < 100) {
        t.stress = 0;
        t.health = 'Optimal';
      }

      // 4. Health evaluation
      if (t.stress === 100) {
        t.health = 'Offline'; // Failure
        t.powerOutput = 0;
        t.rpm = 0;
      } else if (t.stress > 80) {
        t.health = 'Critical';
      } else if (t.stress > 40) {
        t.health = 'Warning';
      } else {
        t.health = 'Optimal';
      }

      totalPower += t.powerOutput;
    });

    // Stability: simple mock (random fluctuation based on total output and wind)
    const baseStability = 100 - (Math.random() * 2);
    const gridStability = totalPower > 0 ? baseStability : 0;

    // Update history
    this.history.push({ time: this.tickCount, power: parseFloat(totalPower.toFixed(2)) });
    if (this.history.length > 60) {
      this.history.shift();
    }

    const state: GridState = {
      globalTotalPower: parseFloat(totalPower.toFixed(2)),
      gridStability: parseFloat(gridStability.toFixed(1)),
      turbines: [...this.turbines],
      history: [...this.history],
      globalBladeAngle: this.globalBladeAngle,
      globalMaintenanceMode: this.globalMaintenanceMode,
    };

    this.notifyListeners(state);
  }

  public getState(): GridState {
    const totalPower = this.turbines.reduce((acc, t) => acc + t.powerOutput, 0);
    const allOffline = this.turbines.every(t => t.maintenanceMode || t.health === 'Offline' || t.stress === 100);
    return {
      globalTotalPower: parseFloat(totalPower.toFixed(2)),
      gridStability: allOffline ? 0 : 100,
      turbines: [...this.turbines],
      history: [...this.history],
      globalBladeAngle: this.globalBladeAngle,
      globalMaintenanceMode: this.globalMaintenanceMode,
    };
  }

  public subscribe(listener: (state: GridState) => void) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notifyListeners(state: GridState) {
    this.listeners.forEach((l) => l(state));
  }
}

export const engine = new SimulationEngine();
engine.start();
