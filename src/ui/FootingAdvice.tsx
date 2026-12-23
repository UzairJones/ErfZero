// Footings when a building grows: a one-click upgrade for a second storey, and a clear stop from the
// third, where an engineer has to design the foundations. Shown under the levels and on check H-02.
import { useCommittedProject, useStore } from '../state/store';
import { MAX_STRIP_STOREYS, footingText, footingUpgrade } from '../compliance/footings';
import { plannedStoreys } from '../model/areas';

const walls = (n: number) => (n === 1 ? '1 load-bearing wall' : `${n} load-bearing walls`);

/** Changes every undersized footing to the smallest foundation type that is big enough, as one undo step. */
export function FootingUpgradeButton({ storeys }: { storeys?: number }) {
  const project = useCommittedProject();
  const update = useStore((s) => s.update);
  const toast = useStore((s) => s.toast);
  const up = footingUpgrade(project, storeys);
  if (!up?.to) return null;
  const { to, wallIds } = up;
  const run = () => {
    update((d) => {
      for (const id of wallIds) {
        const w = d.elements[id];
        if (w?.type === 'wall') w.foundationId = to.id;
      }
    });
    toast(`${walls(wallIds.length)} now on ${footingText(to.size)} footings`, 'success');
  };
  return (
    <button className="btn small" data-testid="footing-upgrade" title={`Use "${to.name}" under ${walls(wallIds.length)}`} onClick={run}>
      Upgrade footings to {footingText(to.size)}
    </button>
  );
}

/** Advice under the levels table, from the moment a second level is added. */
export function FootingAdvice() {
  const project = useCommittedProject();
  const storeys = plannedStoreys(project);
  if (storeys > MAX_STRIP_STOREYS) {
    return (
      <div className="callout warn footing-advice" data-testid="footing-advice">
        <p><b>An engineer must design the foundations.</b> Strip footing sizes only cover one and two storeys, and this building has {storeys}. Costs use the footings as drawn until you enter the engineer's sizes.</p>
      </div>
    );
  }
  const up = storeys === MAX_STRIP_STOREYS ? footingUpgrade(project, storeys) : null;
  if (!up) return null;
  return (
    <div className="callout warn footing-advice" data-testid="footing-advice">
      <p><b>The footings are sized for one storey.</b> {walls(up.wallIds.length)} on the ground floor need{up.wallIds.length === 1 ? 's' : ''} at least {footingText(up.need)} footings under a second storey. Have an engineer confirm the size for your soil.</p>
      {up.to
        ? <FootingUpgradeButton storeys={storeys} />
        : <p>No foundation type in this project is that big. Add one on the Assemblies tab, then choose it for these walls.</p>}
    </div>
  );
}
