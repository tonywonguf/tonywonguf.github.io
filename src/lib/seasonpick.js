// The temporary season switcher (site.json "seasonSwitcher": true). It cycles auto, spring,
// summer, autumn and winter. "auto" follows the date. No imports: boot.js loads this early.

export const CHOICES = ["auto", "spring", "summer", "autumn", "winter"];

/** The choice after c in the cycle (an unknown value counts as "auto"). */
export function nextChoice(c) {
  const i = CHOICES.indexOf(c);
  return CHOICES[(Math.max(0, i) + 1) % CHOICES.length];
}

/** A stored value as a choice: a season name, else "auto". */
export function readChoice(stored) {
  return CHOICES.includes(stored) && stored !== "auto" ? stored : "auto";
}

/** The season for a choice and a date (meteorological, Northern Hemisphere, as seasonFor). */
export function seasonOf(choice, date) {
  if (choice !== "auto" && CHOICES.includes(choice)) return choice;
  const m = date.getMonth();
  return m === 11 || m < 2 ? "winter" : m < 5 ? "spring" : m < 8 ? "summer" : "autumn";
}

/** The accessible name of the button for a choice. */
export function pickLabel(choice) {
  const now = choice === "auto" ? "auto (follows the date)" : choice;
  return `Season: ${now}. Switch to ${nextChoice(choice)}`;
}
