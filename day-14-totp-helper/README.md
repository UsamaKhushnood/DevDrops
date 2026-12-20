# TOTP Helper

A small, dependency-free PHP helper for two-factor authentication codes —
the same 6-digit codes Google Authenticator, Authy and 1Password show
(TOTP, RFC 6238). Drop it into a Laravel app, or any plain PHP project,
and add 2FA without pulling in a package.

## What it does

- **Generate** a random per-user secret (Base32, 160 bits by default)
- **Build** the `otpauth://` URI your QR code encodes, so users can scan
  it into their authenticator app
- **Verify** a typed code with a constant-time comparison, accepting the
  previous and next 30-second window so a slightly-off phone clock does
  not lock anyone out (window is configurable, `0` = strict)
- **Tolerates real input** — spaces/dashes in typed codes, lowercase or
  hand-typed secrets, `=` padding
- SHA-1 (default, what every authenticator app supports), SHA-256 and
  SHA-512; 6–10 digits; configurable period
- Global helpers: `totp_secret()`, `totp_code()`, `totp_verify()`,
  `totp_uri()`

Verified against the official RFC 6238 Appendix B test vectors and the
RFC 4648 Base32 vectors — see `test_totp.php`.

## Install (Laravel)

Copy `Totp.php` and `helpers.php` to `app/Helpers/`, then autoload the
global helpers in `composer.json`:

```json
"autoload": {
    "files": ["app/Helpers/helpers.php"],
    "psr-4": { "App\\": "app/" }
}
```

Then run `composer dump-autoload`. No packages, no service provider.

Plain PHP works too — just `require` both files (see `example.php`).

## Usage

```php
use App\Helpers\Totp;

// 1. User enables 2FA: generate a secret, store it ENCRYPTED.
$secret = Totp::generateSecret();
$user->two_factor_secret = Crypt::encryptString($secret);

// 2. Show this as a QR code for the user to scan once.
$uri = Totp::otpauthUri($secret, $user->email, config('app.name'));

// 3. At login, check the code they typed.
$secret = Crypt::decryptString($user->two_factor_secret);
if (Totp::verify($secret, $request->input('code'))) {
    // code is good
}
```

Other calls:

```php
Totp::code($secret);                 // the code valid right now, e.g. "287082"
Totp::secondsRemaining();            // seconds until it rolls over
Totp::verify($secret, $code, 0);     // strict: current window only
totp_verify($secret, $code);         // same thing, global helper
```

## Security notes

- Store secrets encrypted, never in plain text, and never show a secret
  again after setup.
- Rate-limit code attempts at login (Laravel's `throttle` middleware) —
  a 6-digit code needs that protection.
- Offer recovery codes alongside 2FA so a lost phone is not a lost
  account. (Generating those is your app's job; this helper only does
  the time-based codes.)

## Run the tests

```bash
php test_totp.php   # RFC 6238 + RFC 4648 vectors, window and input checks
php example.php     # end-to-end demo
```

Requires PHP 8.0+. No dependencies.
