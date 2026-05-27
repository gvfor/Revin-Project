import { useState, useEffect } from 'react';
import { engine } from '../engine/SimulationEngine';
import type { GridState } from '../engine/SimulationEngine';

export function useSimulation() {
  const [state, setState] = useState<GridState>(engine.getState());

  useEffect(() => {
    engine.start();
    const unsubscribe = engine.subscribe((newState) => {
      // In a real high-frequency app, we might throttle or use ref if it's too fast.
      // 500ms is usually fine for standard React state updates if the tree isn't too huge.
      setState(newState);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  return state;
}
