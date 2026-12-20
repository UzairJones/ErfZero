<!-- order: 19 -->
# Units and currencies

## Units

ErfZero uses the **metric system** by default, as South African plans do. Switch with the **m / ft** buttons at the top right, or in **Settings › Units**.

| | Metric | Imperial |
| --- | --- | --- |
| Lengths | millimetres (`3 200 mm`), long runs in metres | feet and inches (`10' 6"`) |
| Areas | m² | ft² |
| Volumes | m³ | yd³ |
| Typed input | `3200`, `3.2m`, `320cm` | `10'6"`, `10ft 6in`, `10` (feet) |

Everything is stored in millimetres, so switching back and forth never changes the design. Material purchase units stay as the supplier sells them (a 50 kg bag is still a bag). Prices per m, m² and m³ are converted for display when imperial units are on.

## Currencies

Every material, bulk price and extra keeps the **currency it was priced in**. The **display currency** (top right, or **Settings › Currency**) is what totals are shown in. ZAR is the standard, and every ISO 4217 currency is available, with names.

Conversion always goes through the rand: each currency has a rate in *rand per 1 unit* (for example USD 17.60). A material priced in USD and shown in EUR is converted USD → ZAR → EUR.

### Exchange rates

- The defaults are indicative. Replace them before you rely on a foreign-currency estimate.
- Enter rates by hand in **Settings › Currency and exchange rates**, or press **Update from ECB (online)**. This downloads the European Central Bank's daily euro reference rates (about 30 currencies, including ZAR) and converts them to rand. It is the only time ErfZero uses the internet.
- If a material's currency has no rate, the bill of quantities warns you and leaves that line out of the total until you add the rate.

### Using ErfZero outside South Africa

1. Choose your currency as the display currency.
2. Set the **VAT rate** (or 0) on the costing tab.
3. Replace the library prices with local ones. You can enter them in your own currency.
4. Review the **plan check parameters**: they are South African rules (SANS 10400), so for other countries treat the results as general guidance or adjust the values.
