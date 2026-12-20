<?php

use App\Helpers\Totp;

if (!function_exists('totp_secret')) {
    function totp_secret(int $bytes = 20): string
    {
        return Totp::generateSecret($bytes);
    }
}

if (!function_exists('totp_code')) {
    function totp_code(string $secret, ?int $timestamp = null): string
    {
        return Totp::code($secret, $timestamp);
    }
}

if (!function_exists('totp_verify')) {
    function totp_verify(string $secret, string $code, int $window = 1): bool
    {
        return Totp::verify($secret, $code, $window);
    }
}

if (!function_exists('totp_uri')) {
    function totp_uri(string $secret, string $account, string $issuer): string
    {
        return Totp::otpauthUri($secret, $account, $issuer);
    }
}
