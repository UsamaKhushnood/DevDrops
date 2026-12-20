<?php

require __DIR__ . '/Totp.php';
require __DIR__ . '/helpers.php';

use App\Helpers\Totp;

$passed = 0;
$failed = 0;

function check(string $name, $actual, $expected): void
{
    global $passed, $failed;
    if ($actual === $expected) {
        $passed++;
    } else {
        $failed++;
        echo "FAIL: {$name} — expected " . var_export($expected, true)
            . ', got ' . var_export($actual, true) . PHP_EOL;
    }
}

function checkThrows(string $name, callable $fn): void
{
    global $passed, $failed;
    try {
        $fn();
        $failed++;
        echo "FAIL: {$name} — expected an exception, none thrown" . PHP_EOL;
    } catch (InvalidArgumentException) {
        $passed++;
    }
}

// --- RFC 4648 Base32 vectors (padding stripped) ---
check('base32 f', Totp::base32Encode('f'), 'MY');
check('base32 fo', Totp::base32Encode('fo'), 'MZXQ');
check('base32 foo', Totp::base32Encode('foo'), 'MZXW6');
check('base32 foob', Totp::base32Encode('foob'), 'MZXW6YQ');
check('base32 fooba', Totp::base32Encode('fooba'), 'MZXW6YTB');
check('base32 foobar', Totp::base32Encode('foobar'), 'MZXW6YTBOI');
check('base32 decode', Totp::base32Decode('MZXW6YTBOI'), 'foobar');
check('base32 decode lowercase + padding', Totp::base32Decode('mzxw6ytboi======'), 'foobar');
check('base32 decode spaces/dashes', Totp::base32Decode('MZXW6 YTB-OI'), 'foobar');
checkThrows('base32 decode invalid char', fn () => Totp::base32Decode('MZXW6!'));
checkThrows('base32 decode empty', fn () => Totp::base32Decode('  '));

// --- RFC 6238 Appendix B test vectors (8 digits) ---
$sha1Secret = Totp::base32Encode('12345678901234567890');
check('rfc secret base32', $sha1Secret, 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
check('rfc sha1 t=59', Totp::code($sha1Secret, 59, 8), '94287082');
check('rfc sha1 t=1111111109', Totp::code($sha1Secret, 1111111109, 8), '07081804');
check('rfc sha1 t=1111111111', Totp::code($sha1Secret, 1111111111, 8), '14050471');
check('rfc sha1 t=1234567890', Totp::code($sha1Secret, 1234567890, 8), '89005924');
check('rfc sha1 t=2000000000', Totp::code($sha1Secret, 2000000000, 8), '69279037');
check('rfc sha1 t=20000000000', Totp::code($sha1Secret, 20000000000, 8), '65353130');

$sha256Secret = Totp::base32Encode('12345678901234567890123456789012');
check('rfc sha256 t=59', Totp::code($sha256Secret, 59, 8, 30, 'sha256'), '46119246');
check('rfc sha256 t=1234567890', Totp::code($sha256Secret, 1234567890, 8, 30, 'sha256'), '91819424');

$sha512Secret = Totp::base32Encode(
    '1234567890123456789012345678901234567890123456789012345678901234'
);
check('rfc sha512 t=59', Totp::code($sha512Secret, 59, 8, 30, 'sha512'), '90693936');
check('rfc sha512 t=1234567890', Totp::code($sha512Secret, 1234567890, 8, 30, 'sha512'), '93441116');

// --- 6-digit default is the tail of the 8-digit code ---
check('6-digit default', Totp::code($sha1Secret, 59), '287082');
check('code keeps leading zero', Totp::code($sha1Secret, 1111111109), '081804');
check('code length', strlen(Totp::code($sha1Secret, 59)), 6);

// --- verify: window, formatting, rejects ---
$now = 1234567890;
$current = Totp::code($sha1Secret, $now);
check('verify current', Totp::verify($sha1Secret, $current, 1, $now), true);
check('verify with space', Totp::verify($sha1Secret, substr($current, 0, 3) . ' ' . substr($current, 3), 1, $now), true);
check('verify previous window', Totp::verify($sha1Secret, Totp::code($sha1Secret, $now - 30), 1, $now), true);
check('verify next window', Totp::verify($sha1Secret, Totp::code($sha1Secret, $now + 30), 1, $now), true);
check('verify two windows ago rejected', Totp::verify($sha1Secret, Totp::code($sha1Secret, $now - 60), 1, $now), false);
check('verify strict window 0 rejects previous', Totp::verify($sha1Secret, Totp::code($sha1Secret, $now - 30), 0, $now), false);
check('verify wrong code', Totp::verify($sha1Secret, '000000', 1, $now), $current === '000000');
check('verify non-numeric', Totp::verify($sha1Secret, 'abcdef', 1, $now), false);
check('verify too short', Totp::verify($sha1Secret, '12345', 1, $now), false);
check('verify empty', Totp::verify($sha1Secret, '', 1, $now), false);

// --- secret generation ---
$secret = Totp::generateSecret();
check('generated secret length (20 bytes)', strlen($secret), 32);
check('generated secret is base32', (bool) preg_match('/^[A-Z2-7]+$/', $secret), true);
check('generated secrets differ', Totp::generateSecret() !== Totp::generateSecret(), true);
check('generated secret verifies its own code', Totp::verify($secret, Totp::code($secret)), true);
checkThrows('secret too short', fn () => Totp::generateSecret(5));

// --- otpauth URI ---
$uri = Totp::otpauthUri($sha1Secret, 'usama@example.com', 'F12 Studios');
check('uri prefix', str_starts_with($uri, 'otpauth://totp/F12%20Studios:usama%40example.com?'), true);
check('uri has secret', str_contains($uri, 'secret=' . $sha1Secret), true);
check('uri has issuer', str_contains($uri, 'issuer=F12%20Studios'), true);
check('uri has digits/period', str_contains($uri, 'digits=6') && str_contains($uri, 'period=30'), true);
checkThrows('uri rejects bad secret', fn () => Totp::otpauthUri('not!base32', 'a@b.c', 'App'));

// --- seconds remaining ---
check('seconds remaining at boundary', Totp::secondsRemaining(60), 30);
check('seconds remaining mid-period', Totp::secondsRemaining(75), 15);
check('seconds remaining last second', Totp::secondsRemaining(89), 1);

// --- option validation ---
checkThrows('digits too few', fn () => Totp::code($sha1Secret, 59, 5));
checkThrows('period zero', fn () => Totp::code($sha1Secret, 59, 6, 0));
checkThrows('bad algorithm', fn () => Totp::code($sha1Secret, 59, 6, 30, 'md5'));
checkThrows('negative window', fn () => Totp::verify($sha1Secret, '123456', -1, $now));

// --- global helpers ---
check('helper totp_code', totp_code($sha1Secret, 59), '287082');
check('helper totp_verify', totp_verify($sha1Secret, Totp::code($sha1Secret)), true);
check('helper totp_secret length', strlen(totp_secret()), 32);
check('helper totp_uri', str_starts_with(totp_uri($sha1Secret, 'a@b.c', 'App'), 'otpauth://totp/'), true);

echo PHP_EOL . "{$passed} passed, {$failed} failed" . PHP_EOL;
exit($failed === 0 ? 0 : 1);
