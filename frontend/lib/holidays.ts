/**
 * TRIVIK TECHNOLOGIES - ATTENDFLOW AI
 * Official Karnataka State Government Holidays & Sunday Weekly Off Engine
 * 
 * Compliant with Government of Karnataka, Department of Personnel & Administrative Reforms (DPAR)
 * General Holidays Notifications under Section 25 of the Negotiable Instruments Act.
 */

export interface KarnatakaHoliday {
  date: string; // ISO format "YYYY-MM-DD"
  name: string; // Official Holiday Name
  kannadaName?: string;
  dayOfWeek: string;
  isNationalHoliday?: boolean;
  year: number;
}

export interface HolidayDetails {
  isHoliday: boolean;
  name: string;
  type: "GOVERNMENT_HOLIDAY" | "SUNDAY_OFF" | "WORKING_DAY";
  badgeLabel: string;
  description: string;
  isSunday: boolean;
}

/**
 * Authoritative Karnataka Government General Public Holidays 2026
 */
export const KARNATAKA_GOVT_HOLIDAYS_2026: KarnatakaHoliday[] = [
  { date: "2026-01-15", name: "Makara Sankranti / Uttarayana Punyakala", dayOfWeek: "Thursday", year: 2026 },
  { date: "2026-01-26", name: "Republic Day", isNationalHoliday: true, dayOfWeek: "Monday", year: 2026 },
  { date: "2026-02-15", name: "Maha Shivaratri", dayOfWeek: "Sunday", year: 2026 },
  { date: "2026-03-19", name: "Ugadi Festival", dayOfWeek: "Thursday", year: 2026 },
  { date: "2026-03-20", name: "Khutub-E-Ramzan (Eid-ul-Fitr)", dayOfWeek: "Friday", year: 2026 },
  { date: "2026-03-31", name: "Mahaveera Jayanthi", dayOfWeek: "Tuesday", year: 2026 },
  { date: "2026-04-03", name: "Good Friday", dayOfWeek: "Friday", year: 2026 },
  { date: "2026-04-14", name: "Dr. B.R. Ambedkar Jayanthi / Souramana Ugadi", isNationalHoliday: true, dayOfWeek: "Tuesday", year: 2026 },
  { date: "2026-04-20", name: "Basava Jayanthi / Akshaya Tritiya", dayOfWeek: "Monday", year: 2026 },
  { date: "2026-05-01", name: "May Day (Labour Day) / Buddha Poornima", isNationalHoliday: true, dayOfWeek: "Friday", year: 2026 },
  { date: "2026-05-28", name: "Bakrid (Eid-al-Adha)", dayOfWeek: "Thursday", year: 2026 },
  { date: "2026-06-26", name: "Last Day of Muharram", dayOfWeek: "Friday", year: 2026 },
  { date: "2026-08-15", name: "Independence Day", isNationalHoliday: true, dayOfWeek: "Saturday", year: 2026 },
  { date: "2026-08-26", name: "Eid-Milad", dayOfWeek: "Wednesday", year: 2026 },
  { date: "2026-09-14", name: "Varasiddhi Vinayaka Vrata (Ganesh Chaturthi)", dayOfWeek: "Monday", year: 2026 },
  { date: "2026-10-02", name: "Mahatma Gandhi Jayanthi", isNationalHoliday: true, dayOfWeek: "Friday", year: 2026 },
  { date: "2026-10-18", name: "Tula Sankramana", dayOfWeek: "Sunday", year: 2026 },
  { date: "2026-10-20", name: "Mahanavami / Ayudha Puja", dayOfWeek: "Tuesday", year: 2026 },
  { date: "2026-10-21", name: "Vijayadashami", dayOfWeek: "Wednesday", year: 2026 },
  { date: "2026-11-01", name: "Kannada Rajyotsava", dayOfWeek: "Sunday", year: 2026 },
  { date: "2026-11-08", name: "Naraka Chaturdashi", dayOfWeek: "Sunday", year: 2026 },
  { date: "2026-11-10", name: "Balipadyami / Deepavali", dayOfWeek: "Tuesday", year: 2026 },
  { date: "2026-11-27", name: "Kanakadasa Jayanthi", dayOfWeek: "Friday", year: 2026 },
  { date: "2026-12-25", name: "Christmas", dayOfWeek: "Friday", year: 2026 },
];

/**
 * Authoritative Karnataka Government General Public Holidays 2025
 */
export const KARNATAKA_GOVT_HOLIDAYS_2025: KarnatakaHoliday[] = [
  { date: "2025-01-15", name: "Makara Sankranti", dayOfWeek: "Wednesday", year: 2025 },
  { date: "2025-01-26", name: "Republic Day", isNationalHoliday: true, dayOfWeek: "Sunday", year: 2025 },
  { date: "2025-02-26", name: "Maha Shivaratri", dayOfWeek: "Wednesday", year: 2025 },
  { date: "2025-03-31", name: "Eid-ul-Fitr / Ugadi Festival", dayOfWeek: "Monday", year: 2025 },
  { date: "2025-04-10", name: "Mahaveera Jayanthi", dayOfWeek: "Thursday", year: 2025 },
  { date: "2025-04-14", name: "Dr. B.R. Ambedkar Jayanthi", isNationalHoliday: true, dayOfWeek: "Monday", year: 2025 },
  { date: "2025-04-18", name: "Good Friday", dayOfWeek: "Friday", year: 2025 },
  { date: "2025-04-30", name: "Basava Jayanthi", dayOfWeek: "Wednesday", year: 2025 },
  { date: "2025-05-01", name: "May Day (Labour Day)", isNationalHoliday: true, dayOfWeek: "Thursday", year: 2025 },
  { date: "2025-06-07", name: "Bakrid (Eid-al-Adha)", dayOfWeek: "Saturday", year: 2025 },
  { date: "2025-07-06", name: "Last Day of Muharram", dayOfWeek: "Sunday", year: 2025 },
  { date: "2025-08-15", name: "Independence Day", isNationalHoliday: true, dayOfWeek: "Friday", year: 2025 },
  { date: "2025-08-27", name: "Ganesh Chaturthi", dayOfWeek: "Wednesday", year: 2025 },
  { date: "2025-09-05", name: "Eid-Milad", dayOfWeek: "Friday", year: 2025 },
  { date: "2025-10-01", name: "Mahanavami / Ayudha Puja", dayOfWeek: "Wednesday", year: 2025 },
  { date: "2025-10-02", name: "Mahatma Gandhi Jayanthi / Vijayadashami", isNationalHoliday: true, dayOfWeek: "Thursday", year: 2025 },
  { date: "2025-10-20", name: "Naraka Chaturdashi", dayOfWeek: "Monday", year: 2025 },
  { date: "2025-10-22", name: "Balipadyami / Deepavali", dayOfWeek: "Wednesday", year: 2025 },
  { date: "2025-11-01", name: "Kannada Rajyotsava", dayOfWeek: "Saturday", year: 2025 },
  { date: "2025-11-08", name: "Kanakadasa Jayanthi", dayOfWeek: "Saturday", year: 2025 },
  { date: "2025-12-25", name: "Christmas", dayOfWeek: "Thursday", year: 2025 },
];

/**
 * Authoritative Karnataka Government General Public Holidays 2027 (Projected/Key dates)
 */
export const KARNATAKA_GOVT_HOLIDAYS_2027: KarnatakaHoliday[] = [
  { date: "2027-01-15", name: "Makara Sankranti", dayOfWeek: "Friday", year: 2027 },
  { date: "2027-01-26", name: "Republic Day", isNationalHoliday: true, dayOfWeek: "Tuesday", year: 2027 },
  { date: "2027-03-09", name: "Maha Shivaratri", dayOfWeek: "Tuesday", year: 2027 },
  { date: "2027-04-07", name: "Ugadi Festival", dayOfWeek: "Wednesday", year: 2027 },
  { date: "2027-04-14", name: "Dr. B.R. Ambedkar Jayanthi", isNationalHoliday: true, dayOfWeek: "Wednesday", year: 2027 },
  { date: "2027-05-01", name: "May Day", isNationalHoliday: true, dayOfWeek: "Saturday", year: 2027 },
  { date: "2027-08-15", name: "Independence Day", isNationalHoliday: true, dayOfWeek: "Sunday", year: 2027 },
  { date: "2027-10-02", name: "Mahatma Gandhi Jayanthi", isNationalHoliday: true, dayOfWeek: "Saturday", year: 2027 },
  { date: "2027-11-01", name: "Kannada Rajyotsava", dayOfWeek: "Monday", year: 2027 },
  { date: "2027-12-25", name: "Christmas", dayOfWeek: "Saturday", year: 2027 },
];

const ALL_HOLIDAYS = [
  ...KARNATAKA_GOVT_HOLIDAYS_2025,
  ...KARNATAKA_GOVT_HOLIDAYS_2026,
  ...KARNATAKA_GOVT_HOLIDAYS_2027,
];

/**
 * Normalizes input date to "YYYY-MM-DD"
 */
export function normalizeDateKey(dateInput: string | Date): string {
  if (typeof dateInput === "string") {
    // If it's already "YYYY-MM-DD", return directly
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
      return dateInput.trim();
    }
    const parsed = new Date(dateInput);
    if (!isNaN(parsed.getTime())) {
      const y = parsed.getFullYear();
      const m = String(parsed.getMonth() + 1).padStart(2, "0");
      const d = String(parsed.getDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }
    return dateInput.trim();
  }
  const y = dateInput.getFullYear();
  const m = String(dateInput.getMonth() + 1).padStart(2, "0");
  const d = String(dateInput.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Checks if a given date is a Sunday
 */
export function isSunday(dateInput: string | Date): boolean {
  const key = normalizeDateKey(dateInput);
  const [y, m, d] = key.split("-").map(Number);
  const dateObj = new Date(y, m - 1, d);
  return dateObj.getDay() === 0;
}

/**
 * Retrieves the official Karnataka Government Holiday for a given date (if any)
 */
export function getKarnatakaHoliday(dateInput: string | Date): KarnatakaHoliday | null {
  const key = normalizeDateKey(dateInput);
  const found = ALL_HOLIDAYS.find((h) => h.date === key);
  return found || null;
}

/**
 * Checks whether a given date is either a Sunday or a Karnataka Government Holiday
 */
export function isHolidayOrSunday(dateInput: string | Date): boolean {
  if (isSunday(dateInput)) return true;
  return getKarnatakaHoliday(dateInput) !== null;
}

/**
 * Returns comprehensive holiday and weekly off metadata for a date
 */
export function getHolidayDetails(dateInput: string | Date): HolidayDetails {
  const key = normalizeDateKey(dateInput);
  const sunday = isSunday(key);
  const govtHoliday = getKarnatakaHoliday(key);

  if (govtHoliday && sunday) {
    return {
      isHoliday: true,
      name: `${govtHoliday.name} (Sunday)`,
      type: "GOVERNMENT_HOLIDAY",
      badgeLabel: `🎉 Govt Holiday: ${govtHoliday.name}`,
      description: `Official Karnataka Government Holiday: ${govtHoliday.name} falling on Sunday. Automatic Leave/Holiday marked.`,
      isSunday: true,
    };
  }

  if (govtHoliday) {
    return {
      isHoliday: true,
      name: govtHoliday.name,
      type: "GOVERNMENT_HOLIDAY",
      badgeLabel: `🎉 Govt Holiday: ${govtHoliday.name}`,
      description: `Official Karnataka State Government Public Holiday: ${govtHoliday.name}. Automatic Leave/Holiday marked.`,
      isSunday: false,
    };
  }

  if (sunday) {
    return {
      isHoliday: true,
      name: "Sunday Weekly Off",
      type: "SUNDAY_OFF",
      badgeLabel: "☀️ Sunday Weekly Off",
      description: "Official weekly rest day (Sunday). Automatic Leave/Holiday marked. Attendance not required.",
      isSunday: true,
    };
  }

  return {
    isHoliday: false,
    name: "Regular Working Day",
    type: "WORKING_DAY",
    badgeLabel: "Standard Working Day",
    description: "Scheduled office shift (09:00 AM – 06:00 PM).",
    isSunday: false,
  };
}

/**
 * Returns full list of Karnataka Government holidays for a specific year
 */
export function getKarnatakaHolidaysForYear(year = 2026): KarnatakaHoliday[] {
  return ALL_HOLIDAYS.filter((h) => h.year === year);
}

/**
 * Returns all official Karnataka Government Public Holidays for a specific year and month
 * @param year e.g. 2026
 * @param monthIndex 0-indexed month (0 = January, 11 = December)
 */
export function getKarnatakaHolidaysForMonth(year: number, monthIndex: number): KarnatakaHoliday[] {
  const targetMonthStr = String(monthIndex + 1).padStart(2, "0");
  const prefix = `${year}-${targetMonthStr}`;
  return ALL_HOLIDAYS.filter((h) => h.date.startsWith(prefix)).sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Retrieves upcoming Karnataka holidays starting from a reference date
 */
export function getUpcomingKarnatakaHolidays(fromDateInput?: string | Date, limit = 5): KarnatakaHoliday[] {
  const fromKey = fromDateInput ? normalizeDateKey(fromDateInput) : normalizeDateKey(new Date());
  return ALL_HOLIDAYS
    .filter((h) => h.date >= fromKey)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, limit);
}

/**
 * Calculates net deductible leave days between two dates, automatically excluding
 * all Karnataka Government public holidays and Sundays.
 */
export function calculateLeaveDeductibleDays(
  startDateInput: string | Date,
  endDateInput: string | Date
): {
  totalCalendarDays: number;
  deductibleDays: number;
  holidaysCount: number;
  sundaysCount: number;
  breakdown: Array<{
    date: string;
    displayDate: string;
    isHoliday: boolean;
    isSunday: boolean;
    reason?: string;
  }>;
} {
  const startKey = normalizeDateKey(startDateInput);
  const endKey = normalizeDateKey(endDateInput);

  const [sy, sm, sd] = startKey.split("-").map(Number);
  const [ey, em, ed] = endKey.split("-").map(Number);

  const cur = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);

  let totalCalendarDays = 0;
  let deductibleDays = 0;
  let holidaysCount = 0;
  let sundaysCount = 0;
  const breakdown: Array<{
    date: string;
    displayDate: string;
    isHoliday: boolean;
    isSunday: boolean;
    reason?: string;
  }> = [];

  while (cur <= end) {
    totalCalendarDays++;
    const key = normalizeDateKey(cur);
    const details = getHolidayDetails(key);
    const displayDate = cur.toLocaleDateString("en-US", { month: "short", day: "numeric", weekday: "short" });

    if (details.isHoliday) {
      if (details.type === "GOVERNMENT_HOLIDAY") {
        holidaysCount++;
        breakdown.push({
          date: key,
          displayDate,
          isHoliday: true,
          isSunday: details.isSunday,
          reason: details.name,
        });
      } else if (details.type === "SUNDAY_OFF") {
        sundaysCount++;
        breakdown.push({
          date: key,
          displayDate,
          isHoliday: true,
          isSunday: true,
          reason: "Sunday Weekly Off",
        });
      }
    } else {
      deductibleDays++;
      breakdown.push({
        date: key,
        displayDate,
        isHoliday: false,
        isSunday: false,
      });
    }

    cur.setDate(cur.getDate() + 1);
  }

  return {
    totalCalendarDays,
    deductibleDays,
    holidaysCount,
    sundaysCount,
    breakdown,
  };
}
