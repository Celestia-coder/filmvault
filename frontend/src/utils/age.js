// utils/age.js
// Date-of-birth rules shared by the sign-up pages.

export const MIN_AGE = 18;
export const OLDEST_YEAR = 1900;

const pad = (n) => String(n).padStart(2, "0");

// Today as "YYYY-MM-DD" in the user's own time zone (for the <input max>).
export function todayISO(now = new Date()) {
	return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// Strict "YYYY-MM-DD" with a 4-digit year and a real calendar date, else null.
export function parseDob(value) {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ""));
	if (!match) return null;
	const [year, month, day] = match.slice(1).map(Number);
	const date = new Date(year, month - 1, day);
	const real =
		date.getFullYear() === year &&
		date.getMonth() === month - 1 &&
		date.getDate() === day;
	return real ? { year, month, day } : null;
}

// Whole years completed on `now`.
export function ageFromDob(dob, now = new Date()) {
	let age = now.getFullYear() - dob.year;
	const hadBirthday =
		now.getMonth() + 1 > dob.month ||
		(now.getMonth() + 1 === dob.month && now.getDate() >= dob.day);
	if (!hadBirthday) age -= 1;
	return age;
}

// "" when fine, otherwise the message to show under the field.
export function validateDob(value, now = new Date()) {
	if (!value) return "Date of birth is required.";
	const dob = parseDob(value);
	if (!dob || dob.year < OLDEST_YEAR)
		return "Enter a valid date of birth (4-digit year).";
	const age = ageFromDob(dob, now);
	if (age < 0) return "Date of birth can't be in the future.";
	if (age < MIN_AGE)
		return `You must be at least ${MIN_AGE} years old to create an account.`;
	return "";
}
