# Money Helper

A small, dependency-free PHP helper for formatting, parsing and converting money amounts in a Laravel app — or any plain PHP project. Built for apps that charge in more than one currency (for example, PKR 10,000 at home and $30 abroad).

## What it does

- **Format** amounts per currency: `Rs 10,000`, `$30.00`, `CA$ 40.00`
- **Compact format** for big numbers: `Rs 1.50M`, `$25.00K`
- **Parse** formatted strings back to numbers: `"Rs 10,000"` → `10000.0`
- **Convert** between currencies with a configurable rate table
- **Minor units** for payment gateways: rupees ↔ paisa, dollars ↔ cents
- **Round** to each currency's normal decimals (PKR rounds to whole rupees)

Currencies included: PKR, USD, GBP, EUR, CAD, AED, INR. Add your own with `Money::addCurrency()`.

## Install (Laravel)

Copy `Money.php` to `app/Helpers/` and `helpers.php` to `app/Helpers/`, then autoload the global helpers in `composer.json`:

```json
"autoload": {
    "files": ["app/Helpers/helpers.php"],
    "psr-4": { "App\\": "app/" }
}
```

Then run `composer dump-autoload`. No packages, no config files, no service provider.

## Usage

```php
use App\Helpers\Money;

Money::format(10000, 'PKR');              // Rs 10,000
Money::format(30, 'USD');                 // $ 30.00
Money::formatCompact(1500000, 'PKR');     // Rs 1.50M

Money::parse('Rs 10,000');                // 10000.0
Money::parse('(Rs 500)');                 // -500.0

Money::convert(30, 'USD', 'PKR');         // 8340.0 (default rate)
Money::setRates(['PKR' => 280.0]);        // use live rates instead
Money::convert(30, 'USD', 'PKR');         // 8400.0

Money::toMinor(30.50, 'USD');             // 3050 (cents, for Stripe/2Checkout)
Money::fromMinor(3050, 'USD');            // 30.5
Money::round(10000.6, 'PKR');             // 10001.0

// Global helpers (after autoloading helpers.php)
money(10000, 'PKR');                      // Rs 10,000
money_parse('Rs 10,000');                 // 10000.0
money_convert(30, 'USD', 'PKR');          // 8340.0
```

## Example

```bash
php example.php
```

Prints one course price in PKR, USD, CAD, AED and GBP.

## Tests

No framework or PHPUnit needed — plain PHP assertions:

```bash
php test_money.php
```

39 checks covering formatting, compact format, parsing (including negative and round-trip cases), conversion, minor units, rounding, the global helpers, and custom rates/currencies.

## Notes

- The default exchange rates are rough, fixed values for demos — call `Money::setRates()` with live rates in production (e.g. from your payment provider or an exchange-rate API).
- `Money::format()` puts a space after the symbol (`Rs 10,000`, `$ 30.00`) — consistent and easy to read in invoices and Blade templates.
- `parse()` returns `null` when the string contains no number, so `Money::parse($input) ?? 0` is a safe pattern for form input.
