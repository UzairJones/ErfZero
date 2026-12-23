<!-- order: 20 -->
# Plan checks (SANS 10400)

The **Plan checks** tab checks the drawing against:

- the **National Building Regulations** (SANS 10400, deemed-to-satisfy rules);
- **SANS 10142-1** (electrical installations);
- **SANS 10252-1** (water supply) and **SANS 10254** (water heaters);
- the **zoning parameters** you entered for the site.

Checks run continuously; the count of failing checks is shown on the tab and in the status bar.

![Plan checks](../images/plan-checks.png)

## Reading the results

| Status | Meaning |
| --- | --- |
| **Fail** | The drawing does not meet a rule. Fix it before submission. |
| **Check** | Probably needs attention, or needs a professional's confirmation (for example an engineer's design). |
| **Note** | A reminder that applies to this project (for example the NHBRC enrolment or the electrical CoC). |
| **Pass** | The rule applies and the drawing meets it. |
| **N/A** | The rule does not apply (for example accessibility checks on a dwelling house). |
| **Waived** | You marked it not applicable and gave a reason. |

The cards at the top group the results by approval discipline:

- town planning;
- submission;
- architectural;
- structural;
- plumbing and drainage;
- electrical;
- fire;
- energy.

Click **Show** next to a finding to select the elements concerned in the plan.

When footings are too small for the number of storeys, **Upgrade footings to …** on that check changes them all in one step (Ctrl+Z puts them back). It uses the smallest foundation type in the project that is big enough.

## What is checked

| Area | Checks |
| --- | --- |
| Site & zoning | Erf boundary drawn, building inside the erf, building lines, coverage, floor area ratio, height, storeys |
| Submission (Part A) | Title block details, SACAP registration, need for an engineer (Form 2), drainage layout, rooms named, NHBRC enrolment |
| Dimensions (Part C) | Habitable room area (6 m²) and width (2 m), ceiling heights (2.4 m / 2.1 m), dwelling has a habitable room and a WC room |
| Foundations (Part H) | Load-bearing walls have footings; footing width and thickness for single and double storeys; an engineer's design from three storeys; wall and gable height on strip footings (5 m single storey, 8 m double); site class note |
| Floors (Part J) | Surface bed thickness (75 mm), DPM, floor 150 mm above ground, slab under ground-floor rooms |
| Walls (Part K) | External wall thickness, height-to-thickness, DPC, wide openings, masonry beside openings |
| Roofs (Part L) | Pitch suits the covering, truss spacing, every room roofed, span limit, anchorage note |
| Stairs (Part M) | Riser, going, width, comfort rule |
| Glazing (Part N) | Safety glass in doors and low windows |
| Lighting & ventilation (Part O) | Glazing at least 10 % and openable area at least 5 % of floor area; bathrooms ventilated |
| Drainage & plumbing (Part P) | Drains provided and connected, diameters, falls, vent, rodding eyes at bends, sewer connection, gully, stopcock |
| Water heating | Geyser drip tray, vacuum breakers and pressure valve; at least 50 % non-resistance hot water (XA); pipe insulation note |
| Electrical | DB, 30 mA earth leakage, lights in every room, sockets away from water, points per circuit, isolators, CoC note |
| Fire (Part T / W) | Travel distance to exits, number of exits for the population, extinguishers, smoke detection, fire plan note |
| Accessibility (Part S) | Accessible WC, entrance door width, ramp or level access (non-dwellings) |
| Energy (Part XA) | Fenestration area, roof and ceiling R-value for the climatic zone |

The full list, with references and default values, is in [Plan check rules](../reference/compliance-rules.md).

## Occupancy class

The occupancy class (SANS 10400-A) decides which checks apply. Examples:

- **H4** dwelling house;
- **A1** entertainment and public assembly (halls);
- **A3** places of instruction (schools);
- **F1** large shop (malls);
- **G1** offices.

Set it on the Plan checks or Project tab. For non-dwellings it also sets the population density used for exits and fire checks.

## Parameters

The checks use numbers such as the minimum ceiling height or the roof R-value for zone 4. Defaults come from published summaries of the standards. **Edit parameters** lets you change any of them, for example when:

- your municipality requires a 2 500 mm ceiling height;
- the current edition of a standard changed a value;
- your engineer specified a larger footing.

Changed values are saved with the project and listed in the compliance report.

## Not applicable

If a check does not apply to your project, use **Not applicable…** and give the reason. Examples: a wide opening with an engineer's beam detail, or an existing building that is not part of the work. The rule shows as *Waived*, and the reason is printed in the report.

## Compliance report

**Report (PDF)** produces an A4 report with:

- the project details;
- the summary counts;
- every applicable check with its findings;
- waivers with their reasons;
- any changed parameters.

Attach it to your own records or give it to the people checking the design.

## Limits

These checks help you prepare a submission and catch common omissions early. They work on the model you drew, using simplified methods:

- travel distance is measured in a straight line;
- room lighting uses the windows on the room's walls;
- footing sizes assume stable soil, and only cover one and two storeys.

They do not replace the municipality's building control officer, the competent person appointed on Form 2, or the rational design that engineers must do for buildings outside the deemed-to-satisfy rules. Structural design for halls, malls, schools and multi-storey buildings must come from a registered professional engineer.
