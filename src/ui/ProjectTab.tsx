// Project details (title block), site and zoning, and levels (storeys).
import type { Level, OccupancyClass, Project } from '../model/types';
import { useStore } from '../state/store';
import { Field, LengthInput, NumberInput, Section, Select, TextInput } from './controls';
import { Icon } from './icons';
import { OCCUPANCY } from '../compliance/params';
import { newLevel, uid } from '../model/project';
import { sortedLevels, erfArea, coveragePct, floorAreaRatio, grossFloorArea, buildingHeight } from '../model/areas';
import { fmtArea, fmtLength, fmtNumber } from '../model/units';
import { confirmDialog } from './prompt';
import { FootingAdvice } from './FootingAdvice';

const PROVINCES = ['Eastern Cape', 'Free State', 'Gauteng', 'KwaZulu-Natal', 'Limpopo', 'Mpumalanga', 'North West', 'Northern Cape', 'Western Cape'];
const SACAP = ['Professional Architect (Pr Arch)', 'Professional Senior Architectural Technologist (Pr SArchT)', 'Professional Architectural Technologist (Pr ArchT)', 'Professional Architectural Draughtsperson (Pr ArchDraughtsperson)', 'Candidate'];

export function ProjectTab() {
  const p = useStore((s) => s.project);
  const update = useStore((s) => s.update);
  const setActiveLevel = useStore((s) => s.setActiveLevel);
  const units = p.settings.units;
  const meta = (k: keyof Project['meta']) => (v: string) => update((d) => { (d.meta as Record<string, unknown>)[k] = v; });
  const levels = sortedLevels(p);

  const addLevel = () => {
    const top = levels[levels.length - 1];
    const l = newLevel(`Level ${levels.length}`, top.elevation + top.height, top.height);
    update((d) => { d.levels.push(l); });
    setActiveLevel(l.id);
  };
  const copyWalls = (from: Level, to: Level) => update((d) => {
    for (const e of Object.values(p.elements)) {
      if (e.levelId !== from.id || e.type !== 'wall' || !e.external) continue;
      const id = uid('w');
      d.elements[id] = { ...structuredClone(e), id, levelId: to.id, foundationId: null };
    }
  });
  const removeLevel = async (l: Level) => {
    if (p.levels.length <= 1) return;
    const n = Object.values(p.elements).filter((e) => e.levelId === l.id).length;
    if (n && !(await confirmDialog('Delete level', `Delete "${l.name}" and its ${n} element(s)?`, 'Delete'))) return;
    update((d) => {
      d.levels = d.levels.filter((x) => x.id !== l.id);
      for (const e of Object.values(d.elements)) if (e.levelId === l.id) delete d.elements[e.id];
    });
    setActiveLevel(sortedLevels(p).find((x) => x.id !== l.id)!.id);
  };

  return (
    <div className="page project">
      <div className="page-head"><h1>Project</h1></div>
      <div className="columns">
        <div className="col">
          <Section title="Project and title block">
            <div className="grid2">
              <Field label="Project name" wide><TextInput value={p.meta.name} onChange={meta('name')} /></Field>
              <Field label="Description" wide><TextInput value={p.meta.description} onChange={meta('description')} multiline /></Field>
              <Field label="Building type"><TextInput value={p.meta.buildingType} onChange={meta('buildingType')} placeholder="House, mall, hall, school…" /></Field>
              <Field label="Occupancy class (SANS 10400-A)">
                <Select<OccupancyClass> value={p.meta.occupancyClass} onChange={(v) => update((d) => { d.meta.occupancyClass = v; })}
                  options={(Object.keys(OCCUPANCY) as OccupancyClass[]).map((k) => ({ value: k, label: `${k} · ${OCCUPANCY[k].name}` }))} />
              </Field>
              <Field label="Type of work"><Select value={p.meta.workType} onChange={(v) => update((d) => { d.meta.workType = v; })} options={[{ value: 'new', label: 'New building' }, { value: 'addition', label: 'Addition' }, { value: 'alteration', label: 'Alteration' }]} /></Field>
              <Field label="Drawing number prefix"><TextInput value={p.meta.drawingPrefix} onChange={meta('drawingPrefix')} /></Field>
              <Field label="Revision"><TextInput value={p.meta.revision} onChange={meta('revision')} /></Field>
            </div>
          </Section>
          <Section title="Erf and owner">
            <div className="grid2">
              <Field label="Erf number"><TextInput value={p.meta.erfNumber} onChange={meta('erfNumber')} /></Field>
              <Field label="Township / suburb"><TextInput value={p.meta.township} onChange={meta('township')} /></Field>
              <Field label="Street address" wide><TextInput value={p.meta.streetAddress} onChange={meta('streetAddress')} /></Field>
              <Field label="Municipality"><TextInput value={p.meta.municipality} onChange={meta('municipality')} /></Field>
              <Field label="Province"><Select value={p.meta.province} onChange={meta('province')} options={[{ value: '', label: '—' }, ...PROVINCES.map((x) => ({ value: x, label: x }))]} /></Field>
              <Field label="Title deed number"><TextInput value={p.meta.titleDeed} onChange={meta('titleDeed')} /></Field>
              <Field label="SG diagram number"><TextInput value={p.meta.sgDiagram} onChange={meta('sgDiagram')} /></Field>
              <Field label="Zoning"><TextInput value={p.meta.zoning} onChange={meta('zoning')} placeholder="e.g. Single Residential 1" /></Field>
              <Field label="Owner"><TextInput value={p.meta.ownerName} onChange={meta('ownerName')} /></Field>
            </div>
          </Section>
          <Section title="Designer and engineer">
            <div className="grid2">
              <Field label="Designer name"><TextInput value={p.meta.designerName} onChange={meta('designerName')} /></Field>
              <Field label="Company"><TextInput value={p.meta.designerCompany} onChange={meta('designerCompany')} /></Field>
              <Field label="SACAP category"><Select value={p.meta.sacapCategory} onChange={meta('sacapCategory')} options={[{ value: '', label: '—' }, ...SACAP.map((x) => ({ value: x, label: x }))]} /></Field>
              <Field label="SACAP registration number"><TextInput value={p.meta.sacapRegNo} onChange={meta('sacapRegNo')} /></Field>
              <Field label="Engineer (Pr Eng)" wide><TextInput value={p.meta.engineerName} onChange={meta('engineerName')} placeholder="Name and ECSA registration, if appointed" /></Field>
            </div>
          </Section>
        </div>
        <div className="col">
          <Section title="Site and zoning">
            <div className="kv">
              <span>Erf area</span><b>{p.site.boundary.length >= 3 ? fmtArea(erfArea(p), units) : 'draw the erf boundary (B)'}</b>
              <span>Coverage</span><b>{fmtNumber(coveragePct(p), 1)}%</b>
              <span>Floor area ratio</span><b>{fmtNumber(floorAreaRatio(p), 2)}</b>
              <span>Gross floor area</span><b>{fmtArea(grossFloorArea(p), units, 1)}</b>
              <span>Building height</span><b>{fmtLength(buildingHeight(p), units, { metres: true })}</b>
            </div>
            <p className="muted small">Enter the values from your town-planning (zoning) scheme. They differ by municipality and zone.</p>
            <div className="grid2">
              <Field label="Maximum coverage"><NumberInput value={p.site.zoning.maxCoveragePct} onChange={(v) => update((d) => { d.site.zoning.maxCoveragePct = v; })} min={0} max={100} suffix="%" /></Field>
              <Field label="Maximum floor area ratio"><NumberInput value={p.site.zoning.maxFar} onChange={(v) => update((d) => { d.site.zoning.maxFar = v; })} min={0} step={0.1} /></Field>
              <Field label="Height limit"><LengthInput value={p.site.zoning.maxHeight} onChange={(v) => update((d) => { d.site.zoning.maxHeight = v; })} units={units} min={0} /></Field>
              <Field label="Maximum storeys"><NumberInput value={p.site.zoning.maxStoreys} onChange={(v) => update((d) => { d.site.zoning.maxStoreys = Math.round(v); })} min={0} /></Field>
              <Field label="Street building line"><LengthInput value={p.site.zoning.streetSetback} onChange={(v) => update((d) => { d.site.zoning.streetSetback = v; })} units={units} min={0} /></Field>
              <Field label="Side space"><LengthInput value={p.site.zoning.sideSetback} onChange={(v) => update((d) => { d.site.zoning.sideSetback = v; })} units={units} min={0} /></Field>
              <Field label="Rear space"><LengthInput value={p.site.zoning.rearSetback} onChange={(v) => update((d) => { d.site.zoning.rearSetback = v; })} units={units} min={0} /></Field>
              <Field label="Floor above natural ground"><LengthInput value={p.site.floorAboveGround} onChange={(v) => update((d) => { d.site.floorAboveGround = v; })} units={units} /></Field>
              <Field label="True north (° clockwise from up)"><NumberInput value={p.site.northAngle} onChange={(v) => update((d) => { d.site.northAngle = v; })} min={-360} max={360} suffix="°" /></Field>
              <Field label="SANS 10400-XA climatic zone">
                <Select value={String(p.settings.climaticZone)} onChange={(v) => update((d) => { d.settings.climaticZone = Number(v); })}
                  options={[
                    { value: '1', label: 'Zone 1: cold interior (e.g. Johannesburg, Bloemfontein)' }, { value: '2', label: 'Zone 2: temperate interior (e.g. Pretoria, Polokwane)' },
                    { value: '3', label: 'Zone 3: hot interior (e.g. Mbombela, Makhado)' }, { value: '4', label: 'Zone 4: temperate coastal (e.g. Cape Town, Port Elizabeth)' },
                    { value: '5', label: 'Zone 5: sub-tropical coastal (e.g. Durban, Richards Bay)' }, { value: '6', label: 'Zone 6: arid interior (e.g. Upington, Kimberley)' },
                  ]} />
              </Field>
            </div>
          </Section>
          <Section title="Levels (storeys)" actions={<button className="btn small" onClick={addLevel}><Icon name="plus" size={14} /> Add level</button>}>
            <table className="table compact">
              <thead><tr><th>Name</th><th>FFL</th><th>Floor to floor</th><th /></tr></thead>
              <tbody>
                {[...levels].reverse().map((l, i, arr) => (
                  <tr key={l.id}>
                    <td><TextInput value={l.name} onChange={(v) => update((d) => { const x = d.levels.find((y) => y.id === l.id); if (x) x.name = v; })} label="Level name" /></td>
                    <td><LengthInput value={l.elevation} onChange={(v) => update((d) => { const x = d.levels.find((y) => y.id === l.id); if (x) x.elevation = v; })} units={units} label={`${l.name}: finished floor level`} /></td>
                    <td><LengthInput value={l.height} onChange={(v) => update((d) => { const x = d.levels.find((y) => y.id === l.id); if (x) x.height = v; })} units={units} min={2000} label={`${l.name}: floor to floor height`} /></td>
                    <td className="nowrap">
                      {i < arr.length - 1 && <button className="btn small" title="Copy external walls from the level below" onClick={() => copyWalls(arr[i + 1], l)}>Copy walls from below</button>}
                      <button className="icon-btn danger" disabled={p.levels.length <= 1} onClick={() => removeLevel(l)} title={`Delete level "${l.name}"`}><Icon name="trash" size={14} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <FootingAdvice />
            <p className="muted small">Upper floors get a suspended slab (Slab tool) and a stair. Copy the external walls up to start the next storey.</p>
          </Section>
        </div>
      </div>
    </div>
  );
}
