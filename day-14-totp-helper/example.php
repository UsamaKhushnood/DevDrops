<?php

require __DIR__ . '/Totp.php';
require __DIR__ . '/helpers.php';

use App\Helpers\Totp;

// 1. When a user enables two-factor auth, generate a secret and store it
//    encrypted on their record (Laravel: Crypt::encryptString($secret)).
$secret = Totp::generateSecret();
echo "Secret (store encrypted): {$secret}" . PHP_EOL;

// 2. Show this URI as a QR code — the user scans it once with Google
//    Authenticator / Authy / 1Password.
echo 'QR code contents: ' . Totp::otpauthUri($secret, 'usama@example.com', 'F12 Studios') . PHP_EOL;

// 3. At login, the code the app is showing right now is:
$code = Totp::code($secret);
echo "Current code: {$code} (rolls over in " . Totp::secondsRemaining() . 's)' . PHP_EOL;

// 4. Verify what the user typed (previous/next 30s window also accepted,
//    so a slightly-off phone clock still works).
var_dump(Totp::verify($secret, $code));        // bool(true)
var_dump(Totp::verify($secret, '000000'));     // bool(false), unless by chance
var_dump(totp_verify($secret, $code));         // global helper, bool(true)
