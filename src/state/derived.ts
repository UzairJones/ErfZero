// Cached calculations per project snapshot (projects are immutable, so a WeakMap is a safe cache).
import type { Project } from '../model/types';
import { computeBoq, computeTakeoff, type Boq, type Takeoff } from '../materials/boq';
import { runCompliance, type ComplianceReport } from '../compliance/rules';

interface Cache {
  takeoff?: Takeoff;
  boq?: Boq;
  compliance?: ComplianceReport;
}

const cache = new WeakMap<Project, Cache>();

function entry(p: Project): Cache {
  let c = cache.get(p);
  if (!c) {
    c = {};
    cache.set(p, c);
  }
  return c;
}

export function getTakeoff(p: Project): Takeoff {
  const c = entry(p);
  return (c.takeoff ??= computeTakeoff(p));
}

export function getBoq(p: Project): Boq {
  const c = entry(p);
  return (c.boq ??= computeBoq(p, getTakeoff(p)));
}

export function getCompliance(p: Project): ComplianceReport {
  const c = entry(p);
  return (c.compliance ??= runCompliance(p));
}
