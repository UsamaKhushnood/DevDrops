<?php

namespace App\Helpers;

use DateTimeImmutable;
use DateTimeInterface;
use InvalidArgumentException;

/**
 * Business-day arithmetic for Laravel (or any plain PHP project).
 *
 * Answers the questions every delivery / deadline feature needs:
 * "Is this a working day?", "What date is 3 business days from Friday?",
 * "How many business days are between these two dates?" — with a
 * configurable weekend (Sat/Sun by default, Fri/Sat if you need it)
 * and a holiday list.
 *
 * All dates are normalised to midnight. Methods accept a 'Y-m-d'
 * string or any DateTimeInterface and return DateTimeImmutable.
 */
class BusinessDays
{
    /** @var array<string, true> Holiday dates as 'Y-m-d' => true. */
    private static array $holidays = [];

    /** @var int[] Weekend days as ISO-8601 numbers (1 = Mon ... 7 = Sun). */
    private static array $weekend = [6, 7];

    /**
     * Replace the holiday list. Dates may be 'Y-m-d' strings or
     * DateTimeInterface instances. Duplicates are ignored.
     *
     * @param array<int, string|DateTimeInterface> $dates
     */
    public static function setHolidays(array $dates): void
    {
        self::$holidays = [];
        foreach ($dates as $date) {
            self::addHoliday($date);
        }
    }

    public static function addHoliday(string|DateTimeInterface $date): void
    {
        self::$holidays[self::parse($date)->format('Y-m-d')] = true;
    }

    public static function clearHolidays(): void
    {
        self::$holidays = [];
    }

    /** @return string[] Holiday dates ('Y-m-d'), sorted ascending. */
    public static function holidays(): array
    {
        $dates = array_keys(self::$holidays);
        sort($dates);

        return $dates;
    }

    /**
     * Set which ISO-8601 days count as the weekend (1 = Mon ... 7 = Sun).
     * Default is [6, 7] (Sat/Sun); use [5, 6] for a Fri/Sat weekend.
     * An empty array means every day is a business day (unless a holiday).
     * All seven days is rejected — no business day would ever exist.
     *
     * @param int[] $isoDays
     */
    public static function setWeekend(array $isoDays): void
    {
        $days = [];
        foreach ($isoDays as $day) {
            if (!is_int($day) || $day < 1 || $day > 7) {
                throw new InvalidArgumentException(
                    'Weekend days must be ISO-8601 integers between 1 (Mon) and 7 (Sun).'
                );
            }
            $days[$day] = true;
        }

        if (count($days) === 7) {
            throw new InvalidArgumentException(
                'The weekend cannot cover all seven days — no business day would exist.'
            );
        }

        self::$weekend = array_keys($days);
    }

    /** @return int[] Weekend days as ISO-8601 numbers. */
    public static function weekend(): array
    {
        return self::$weekend;
    }

    /** Restore defaults: no holidays, Sat/Sun weekend. Handy in tests. */
    public static function reset(): void
    {
        self::$holidays = [];
        self::$weekend = [6, 7];
    }

    public static function isWeekend(string|DateTimeInterface $date): bool
    {
        return in_array((int) self::parse($date)->format('N'), self::$weekend, true);
    }

    public static function isHoliday(string|DateTimeInterface $date): bool
    {
        return isset(self::$holidays[self::parse($date)->format('Y-m-d')]);
    }

    public static function isBusinessDay(string|DateTimeInterface $date): bool
    {
        $day = self::parse($date);

        return !in_array((int) $day->format('N'), self::$weekend, true)
            && !isset(self::$holidays[$day->format('Y-m-d')]);
    }

    /**
     * The next business day strictly after $date, or $date itself when
     * $includeSelf is true and it already is a business day.
     */
    public static function nextBusinessDay(
        string|DateTimeInterface $date,
        bool $includeSelf = false
    ): DateTimeImmutable {
        $day = self::parse($date);
        if ($includeSelf && self::isBusinessDay($day)) {
            return $day;
        }

        do {
            $day = $day->modify('+1 day');
        } while (!self::isBusinessDay($day));

        return $day;
    }

    /**
     * The previous business day strictly before $date, or $date itself
     * when $includeSelf is true and it already is a business day.
     */
    public static function previousBusinessDay(
        string|DateTimeInterface $date,
        bool $includeSelf = false
    ): DateTimeImmutable {
        $day = self::parse($date);
        if ($includeSelf && self::isBusinessDay($day)) {
            return $day;
        }

        do {
            $day = $day->modify('-1 day');
        } while (!self::isBusinessDay($day));

        return $day;
    }

    /**
     * Move $days business days from $date (negative moves backwards).
     * The start date itself is never counted, so adding 1 to a Friday
     * lands on Monday. Adding 0 returns $date unchanged, even if it
     * falls on a weekend or holiday.
     */
    public static function addBusinessDays(
        string|DateTimeInterface $date,
        int $days
    ): DateTimeImmutable {
        $day = self::parse($date);
        $step = $days >= 0 ? '+1 day' : '-1 day';
        $remaining = abs($days);

        while ($remaining > 0) {
            $day = $day->modify($step);
            if (self::isBusinessDay($day)) {
                $remaining--;
            }
        }

        return $day;
    }

    public static function subtractBusinessDays(
        string|DateTimeInterface $date,
        int $days
    ): DateTimeImmutable {
        return self::addBusinessDays($date, -$days);
    }

    /**
     * Business days from $start to $end.
     *
     * By default the start date is not counted and the end date is, so
     * the result matches addBusinessDays(): Monday to Friday is 4.
     * Pass $inclusive = true to count both endpoints (Monday to Friday
     * is then 5). When $end is before $start the result is negative.
     */
    public static function businessDaysBetween(
        string|DateTimeInterface $start,
        string|DateTimeInterface $end,
        bool $inclusive = false
    ): int {
        $from = self::parse($start);
        $to = self::parse($end);

        if ($to < $from) {
            return -self::businessDaysBetween($to, $from, $inclusive);
        }

        $count = 0;
        $day = $from;
        while ($day < $to) {
            $day = $day->modify('+1 day');
            if (self::isBusinessDay($day)) {
                $count++;
            }
        }

        if ($inclusive && self::isBusinessDay($from)) {
            $count++;
        }

        return $count;
    }

    /**
     * Every business day from $start to $end, both endpoints included,
     * as 'Y-m-d' strings. Returns [] when $end is before $start.
     *
     * @return string[]
     */
    public static function listBusinessDays(
        string|DateTimeInterface $start,
        string|DateTimeInterface $end
    ): array {
        $day = self::parse($start);
        $to = self::parse($end);
        $dates = [];

        while ($day <= $to) {
            if (self::isBusinessDay($day)) {
                $dates[] = $day->format('Y-m-d');
            }
            $day = $day->modify('+1 day');
        }

        return $dates;
    }

    /**
     * Normalise a 'Y-m-d' string or DateTimeInterface to a
     * DateTimeImmutable at midnight (keeping its timezone).
     */
    private static function parse(string|DateTimeInterface $date): DateTimeImmutable
    {
        if ($date instanceof DateTimeInterface) {
            return DateTimeImmutable::createFromInterface($date)->setTime(0, 0);
        }

        $parsed = DateTimeImmutable::createFromFormat('!Y-m-d', trim($date));
        $errors = DateTimeImmutable::getLastErrors();

        if ($parsed === false
            || ($errors !== false && ($errors['warning_count'] > 0 || $errors['error_count'] > 0))
        ) {
            throw new InvalidArgumentException(
                "Invalid date '{$date}'. Expected a 'Y-m-d' string or a DateTimeInterface."
            );
        }

        return $parsed;
    }
}
