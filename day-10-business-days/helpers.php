<?php

use App\Helpers\BusinessDays;

if (!function_exists('is_business_day')) {
    function is_business_day(string|DateTimeInterface $date): bool
    {
        return BusinessDays::isBusinessDay($date);
    }
}

if (!function_exists('next_business_day')) {
    function next_business_day(
        string|DateTimeInterface $date,
        bool $includeSelf = false
    ): DateTimeImmutable {
        return BusinessDays::nextBusinessDay($date, $includeSelf);
    }
}

if (!function_exists('add_business_days')) {
    function add_business_days(string|DateTimeInterface $date, int $days): DateTimeImmutable
    {
        return BusinessDays::addBusinessDays($date, $days);
    }
}

if (!function_exists('business_days_between')) {
    function business_days_between(
        string|DateTimeInterface $start,
        string|DateTimeInterface $end,
        bool $inclusive = false
    ): int {
        return BusinessDays::businessDaysBetween($start, $end, $inclusive);
    }
}
