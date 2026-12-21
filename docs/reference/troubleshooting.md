<!-- order: 34 -->
# Troubleshooting

## The 3D view is blank or says "3D view unavailable"

1. Update the graphics driver, from Intel (Driver & Support Assistant), AMD, NVIDIA or your laptop maker. Very old drivers are the most common cause.
2. Set **Settings › Performance › 3D quality** to **Battery saver**, then switch to 2D and back to 3D.
3. Run **Help › System check**. If *Graphics* reads *WebGL 2 not available*, the GPU or driver is blocked for hardware acceleration. The 2D editor, costing, checks and exports still work fully.
4. On laptops with two GPUs, choose *High performance* for ErfZero under **Windows Settings › System › Display › Graphics**.

## The 3D view is slow

- Use **Balanced** or **Battery saver** quality.
- Show **Active level only**, or hide the roof.
- Close other GPU-heavy programs (video calls, games, browsers with many tabs).
- Check that the laptop is plugged in or on the *Best performance* power mode. Windows battery saver throttles the GPU.

## ErfZero closed unexpectedly

Your work is autosaved every 2 minutes (change this in **Settings › Autosave**). The next time you start ErfZero it offers **Recover unsaved work**. Choose **Recover**, then save the project. The recovery copy is `%APPDATA%\ErfZero\autosave.erf`.

## "Could not open the file"

- The file must be an ErfZero project (`.erf`, or `.erfz` from earlier versions: JSON with `"format": "erfzero"`).
- A file saved by a newer ErfZero version can't be opened by an older one. Update ErfZero.
- Files from cloud folders (OneDrive, Google Drive) must be fully downloaded first.

## A room can't be created by clicking

*Auto* room detection needs a **closed ring of walls** around the click:

- Make sure wall ends meet. Use object snap, which shows a square marker on wall ends.
- If you want to leave a gap, close the ring with a wall and put an *Opening* (door type) in it.
- Or switch the Room tool to **Draw** and click the corners.

The same applies to *Floor slab › From building outline* and *Roof › Fit to building*.

## The costing shows "No exchange rate"

A material, bulk price or extra uses a currency with no rate. Add the rate in **Settings › Currency and exchange rates**, or press **Update from ECB**.

## A plan check doesn't apply to my project

Use **Not applicable…** on the check and give the reason; it is recorded in the report. To change the number a check uses (for example your municipality's ceiling height), use **Plan checks › Edit parameters**.

## Windows SmartScreen blocks the installer

The installer is not code-signed. Choose **More info › Run anyway** if the file comes from a trusted source, or use the portable version.

## Reset everything

Close ErfZero and delete the folder `%APPDATA%\ErfZero`. This resets preferences, recent files, the saved default library and the recovery copy. Your project files are not affected.
