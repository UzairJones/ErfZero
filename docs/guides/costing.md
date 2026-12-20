<!-- order: 18 -->
# Quantities and cost

**Quantities & cost** shows the bill of quantities (BOQ) for the whole project. It updates as you draw.

![Bill of quantities](../images/boq.png)

## How the estimate is built

1. **Take-off.** Each element's assembly gives net quantities: no waste, no rounding. Doors, windows and fixtures add their catalogue items. Pipes add their length.
2. **Purchase.** For each material:
   - net quantities are combined;
   - each material's waste allowance is added;
   - the result is rounded up to whole purchase units and increments.
   - Timber, lintels, gutters and pipes are instead *cut from stock lengths*: long runs are spliced, offcuts are reused, then extra pieces are added for waste.
3. **Pricing.** The cheapest mix of single and bulk prices is chosen (see [Materials](materials.md)). Prices are converted to the display currency. If they were entered including VAT, VAT is removed so it can be shown once at the end.
4. **Totals.**
   - Materials (excl. VAT) + **extras** = subtotal
   - \+ **contingency** (10 % by default)
   - \+ **VAT** (15 % by default)
   - = **total estimate**
   - **Per m²** = total ÷ gross floor area.

## The table

| Column | Meaning |
| --- | --- |
| Net qty | What the design needs, before waste |
| Buy | What to order, for example `2 × Pallet (40 bags) + 17 bag` or `12 × 4.80 m, 6 × 6.00 m` |
| Unit price | Excluding VAT, in the display currency |
| Amount | Cost of what you buy (excluding VAT) |

Click a row to see which elements use the material, and click an element to jump to it in the plan. Use the **cost by element group** bars (foundations, floors, walls, openings, roof, ceilings, structure, plumbing, electrical, other) to filter the table.

The **Properties** panel shows the same breakdown for the selected element, including its share of the purchase cost.

## Extras: labour and fees

Add lines under **Extras**:

- **Labour (% of materials)**: for example 60 % for a labour-only contractor.
- **Fixed cost**: plan approval fees, engineer's fees, NHBRC enrolment, connection fees.
- **Rate per m²**: for example a building contractor's rate per m² of floor area.

## VAT, contingency and currency

- **Material prices include VAT**: on by default, because South African retail prices are quoted including VAT. Turn it off if your library holds VAT-exclusive trade prices.
- **VAT rate**: 15 % (South Africa). Change it for other countries.
- **Contingency**: 10 % by default. Use 10–15 % at concept stage and 5 % once you have quotes.
- **Display currency**: any ISO currency. See [Units and currencies](units-currency.md).

## Export

**Export CSV (Excel)** writes the BOQ with categories, net and purchase quantities, unit prices, amounts, supplier and SKU, plus the totals and the group subtotals. The file is UTF-8 with a byte-order mark, so Excel shows `m²` and `R` correctly.

## Accuracy

The quantities follow standard South African measurement practice (see [Calculation methods](../reference/calculations.md)). They are as good as the drawing and the library:

- Draw every wall, opening and slab.
- Check each assembly against your specification.
- Replace the indicative prices with quotes.

The estimate covers materials and the extras you enter. It does not include professional fees, municipal fees or site works unless you add them.
