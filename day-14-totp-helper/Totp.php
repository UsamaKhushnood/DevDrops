<?php

namespace App\Helpers;

use InvalidArgumentException;

/**
 * Time-based one-time passwords (TOTP, RFC 6238) for Laravel — or any
 * plain PHP project. This is the same 6-digit code Google Authenticator,
 * Authy and 1Password show, so you can add two-factor authentication
 * without pulling in a package.
 *
 * The flow:
 *   1. $secret = Totp::generateSecret();        // store it (encrypted) per user
 *   2. Show Totp::otpauthUri(...) as a QR code  // user scans it once
 *   3. Totp::verify($secret, $userInput);       // at login
 *
 * Secrets are Base32 strings, exactly as authenticator apps expect.
 * Verification uses a constant-time comparison and accepts the previous
 * and next 30-second window by default, so small clock drift on the
 * user's phone does not lock them out.
 */
class Totp
{
    private const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

    /** Algorithms authenticator apps understand. */
    private const ALGORITHMS = ['sha1', 'sha256', 'sha512'];

    /**
     * Generate a new random secret (Base32). 20 bytes = 160 bits, the
     * size RFC 4226 recommends for SHA-1. Store one per user, encrypted
     * (Laravel: Crypt::encryptString), never in plain text.
     */
    public static function generateSecret(int $bytes = 20): string
    {
        if ($bytes < 10) {
            throw new InvalidArgumentException('Secret must be at least 10 bytes (80 bits).');
        }

        return self::base32Encode(random_bytes($bytes));
    }

    /**
     * The code for a secret at a moment in time (default: now).
     * Returns a zero-padded string, e.g. "012345" — keep it a string,
     * leading zeros are real digits.
     */
    public static function code(
        string $secret,
        ?int $timestamp = null,
        int $digits = 6,
        int $period = 30,
        string $algorithm = 'sha1'
    ): string {
        self::assertValidOptions($digits, $period, $algorithm);
        $counter = intdiv($timestamp ?? time(), $period);

        return self::hotp(self::base32Decode($secret), $counter, $digits, $algorithm);
    }

    /**
     * Check a user-typed code. $window is how many neighbouring periods
     * to accept on each side (1 = previous, current and next code).
     * Spaces and dashes in the input are ignored, so "123 456" works.
     */
    public static function verify(
        string $secret,
        string $code,
        int $window = 1,
        ?int $timestamp = null,
        int $digits = 6,
        int $period = 30,
        string $algorithm = 'sha1'
    ): bool {
        self::assertValidOptions($digits, $period, $algorithm);
        if ($window < 0) {
            throw new InvalidArgumentException('Window must be 0 or more.');
        }

        $code = str_replace([' ', '-'], '', trim($code));
        if (strlen($code) !== $digits || !preg_match('/^\d+$/', $code)) {
            return false;
        }

        $key = self::base32Decode($secret);
        $counter = intdiv($timestamp ?? time(), $period);

        for ($offset = -$window; $offset <= $window; $offset++) {
            $candidate = self::hotp($key, $counter + $offset, $digits, $algorithm);
            if (hash_equals($candidate, $code)) {
                return true;
            }
        }

        return false;
    }

    /**
     * The otpauth:// URI authenticator apps scan from a QR code.
     * $account is what the user sees in the app (usually their email),
     * $issuer is your app name. Render the URI with any QR library.
     */
    public static function otpauthUri(
        string $secret,
        string $account,
        string $issuer,
        int $digits = 6,
        int $period = 30,
        string $algorithm = 'sha1'
    ): string {
        self::assertValidOptions($digits, $period, $algorithm);
        // Validate the secret now so a broken QR is never shown.
        self::base32Decode($secret);

        $label = rawurlencode($issuer) . ':' . rawurlencode($account);
        $query = http_build_query([
            'secret' => strtoupper(str_replace([' ', '-'], '', $secret)),
            'issuer' => $issuer,
            'algorithm' => strtoupper($algorithm),
            'digits' => $digits,
            'period' => $period,
        ], '', '&', PHP_QUERY_RFC3986);

        return "otpauth://totp/{$label}?{$query}";
    }

    /** Seconds left before the current code rolls over (1..$period). */
    public static function secondsRemaining(?int $timestamp = null, int $period = 30): int
    {
        if ($period < 1) {
            throw new InvalidArgumentException('Period must be at least 1 second.');
        }

        return $period - (($timestamp ?? time()) % $period);
    }

    /** RFC 4226 HOTP: HMAC the 8-byte counter, truncate, take digits. */
    private static function hotp(string $key, int $counter, int $digits, string $algorithm): string
    {
        // 64-bit big-endian counter (pack 'J' is machine order, so build it).
        $binaryCounter = pack('N*', ($counter >> 32) & 0xFFFFFFFF, $counter & 0xFFFFFFFF);
        $hash = hash_hmac($algorithm, $binaryCounter, $key, true);

        $offset = ord($hash[strlen($hash) - 1]) & 0x0F;
        $value = ((ord($hash[$offset]) & 0x7F) << 24)
            | (ord($hash[$offset + 1]) << 16)
            | (ord($hash[$offset + 2]) << 8)
            | ord($hash[$offset + 3]);

        return str_pad((string) ($value % (10 ** $digits)), $digits, '0', STR_PAD_LEFT);
    }

    /** RFC 4648 Base32, uppercase, no padding (as authenticator apps use). */
    public static function base32Encode(string $data): string
    {
        $bits = 0;
        $value = 0;
        $out = '';

        foreach (str_split($data) as $char) {
            $value = ($value << 8) | ord($char);
            $bits += 8;
            while ($bits >= 5) {
                $bits -= 5;
                $out .= self::BASE32_ALPHABET[($value >> $bits) & 0x1F];
            }
        }
        if ($bits > 0) {
            $out .= self::BASE32_ALPHABET[($value << (5 - $bits)) & 0x1F];
        }

        return $out;
    }

    /**
     * Decode a Base32 secret. Case, spaces, dashes and trailing '='
     * padding are tolerated, since users sometimes type secrets by hand.
     */
    public static function base32Decode(string $secret): string
    {
        $secret = strtoupper(str_replace([' ', '-', '='], '', trim($secret)));
        if ($secret === '') {
            throw new InvalidArgumentException('Secret must not be empty.');
        }

        $bits = 0;
        $value = 0;
        $out = '';

        foreach (str_split($secret) as $char) {
            $index = strpos(self::BASE32_ALPHABET, $char);
            if ($index === false) {
                throw new InvalidArgumentException("Invalid Base32 character in secret: {$char}");
            }
            $value = ($value << 5) | $index;
            $bits += 5;
            if ($bits >= 8) {
                $bits -= 8;
                $out .= chr(($value >> $bits) & 0xFF);
            }
        }

        return $out;
    }

    private static function assertValidOptions(int $digits, int $period, string $algorithm): void
    {
        if ($digits < 6 || $digits > 10) {
            throw new InvalidArgumentException('Digits must be between 6 and 10.');
        }
        if ($period < 1) {
            throw new InvalidArgumentException('Period must be at least 1 second.');
        }
        if (!in_array(strtolower($algorithm), self::ALGORITHMS, true)) {
            throw new InvalidArgumentException('Algorithm must be sha1, sha256 or sha512.');
        }
    }
}
