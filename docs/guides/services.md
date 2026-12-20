<!-- order: 14 -->
# Plumbing, drainage and electrical

Services are drawn with the **Fixture** tool (**E**) and the **Pipe / drain** tool (**P**). They give you:

- symbols on the plans;
- separate *Drainage layout* and *Electrical layout* sheets;
- costed fixtures and pipes;
- the Part P, SANS 10252/10254 and SANS 10142-1 checks.

## Fixtures

Choose the fixture in the tool bar, then click to place it. Use **Ctrl+R**, or *Rotation* in Properties, to turn it. The back of the symbol (the cistern of a WC, for example) faces a rotation of 0°, which is towards the top of the screen.

| Group | Fixtures |
| --- | --- |
| Plumbing | WC, basin, shower, bath, kitchen sink, urinal, water heater (geyser), washing machine, dishwasher, tap |
| Drainage | Gully, rodding eye, inspection eye, vent valve, sewer connection, stopcock |
| Electrical | Light point, light switch, socket outlet, double socket, distribution board (DB), isolator, stove point, data point, smoke detector, extractor fan |
| Fire | Fire extinguisher, fire hose reel |

Useful properties:

- **Water heater:**
  - Heating type: heat pump, solar, solar with electric back-up, gas, or electric resistance only.
  - Drip tray, vacuum breakers and pressure control valve (SANS 10254).
  - SANS 10400-XA needs at least 50 % of hot water from non-resistance heating, so a plain electric geyser fails that check.
- **Distribution board:** *30 mA earth leakage protection* (SANS 10142-1).
- **WC and basin:** *Accessible*. Non-residential buildings need an accessible WC (Part S).
- **Lights and sockets:** *Circuit*, for example `P1` or `L1`. ErfZero warns when a circuit has more than 10 points (adjustable).
- **Catalogue item:** the default item for the fixture type, a specific library item, or *None (not costed)*.

## Pipes and drains

Click the route and double-click (or press **Enter**) to finish. Type lengths as for walls.

| Type | Default | Checked |
| --- | --- | --- |
| Soil drain | Ø110, fall 1:60 | Diameter at least 100 mm; fall not flatter than 1:60 (1:100 for 150 mm and larger) |
| Waste pipe | Ø50, fall 1:40 | Fall present |
| Vent pipe | Ø110 | A vent (or vent valve) is required when there are WCs |
| Stormwater | Ø110, fall 1:100 | Fall present |
| Cold / hot water | Ø22 | – (costed per metre) |

Draw the drains as they will run, normally outside the building to the municipal connection. Then add:

- a **rodding eye** or **inspection eye** within 1 m of every bend (P-06);
- a **gully** for waste water (P-08);
- a **sewer connection** point (P-07);
- a **stopcock** on the incoming water supply (P-09).

ErfZero also warns when a sanitary fixture is more than 3 m from any drain (P-02), which usually means a branch drain is missing.

Pipe runs are costed per metre and cut from 6 m stock lengths.

## Electrical checks

| Check | What ErfZero looks for |
| --- | --- |
| E-01 | A distribution board is shown |
| E-02 | The DB has 30 mA earth leakage protection |
| E-03 | Every room (except patios) has a light point |
| E-04 | Socket outlets are at least 600 mm from baths, showers and basins (confirm zones with the electrician) |
| E-05 | No more than 10 points per circuit |
| E-06 | Geysers and stoves have an isolator within 3 m |
| E-07 | Reminder: the electrician must issue a Certificate of Compliance |

The electrical layout sheet shows only electrical points, with the room names.
