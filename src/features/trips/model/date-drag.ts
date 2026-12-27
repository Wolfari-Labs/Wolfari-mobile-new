import { addDays, dayCount, HOLIDAY_NAMES, holidayBlocks, isWeekend, type Day } from "../../calendar/model.ts";
import { dayTitle } from "./day-plan.ts";

/** Days being chosen: `first` alone until there is a way back. `done`: the next touch starts over. */
export type DayRange = { first: Day | null; last: Day | null; done: boolean };
export const NO_DAYS: DayRange = { first: null, last: null, done: false };

/** A finger comes down on a day: the way back of a trip whose first day was tapped, or a new start. */
export function touchDay(range: DayRange, day: Day): DayRange {
  if (range.first && !range.done && range.first === range.last && day > range.first) return { first: range.first, last: day, done: true };
  return { first: day, last: day, done: false };
}

/** The finger is now on `day`, after coming down on `start`; it may go either way. */
export function dragDays(start: Day, day: Day): DayRange {
  return day < start ? { first: day, last: start, done: false } : { first: start, last: day, done: false };
}

/** The date under a finger, 1 to `length`; 0 outside the month. `lead`: empty cells before the 1st. */
export function dateUnder(x: number, y: number, width: number, row: number, lead: number, length: number) {
  "worklet";
  const column = Math.max(0, Math.min(6, Math.floor((x / width) * 7)));
  const date = Math.max(0, Math.floor(y / row)) * 7 + column - lead + 1;
  return date >= 1 && date <= length ? date : 0;
}

/** "Thứ Tư 10/2" */
function named(day: Day) {
  const [, month, date] = day.split("-").map(Number);
  return `${dayTitle(day).split(",")[0]} ${date}/${month}`;
}

export function rangeWords({ first, last, done }: DayRange) {
  if (!first || !last) return { title: "Đi ngày nào?", detail: "Chạm ngày đi rồi kéo tới ngày về", action: "Chọn ngày đi" };
  if (first === last) {
    return done
      ? { title: "Đi trong ngày", detail: named(first), action: "Chọn ngày này" }
      : { title: "Về ngày nào?", detail: `Đi ${named(first)}`, action: "Đi về trong ngày" };
  }
  const days = dayCount(first, last);
  return { title: `${days} ngày ${days - 1} đêm`, detail: `${named(first)} đến ${named(last)}`, action: `Chọn ${days} ngày này` };
}

/** "10/2 đến 18/2, 9 ngày"; years only when they differ from this one or from each other. */
export function rangeLabel(first: Day, last: Day, today: Day = new Date().toISOString().slice(0, 10)) {
  const years = first.slice(0, 4) !== today.slice(0, 4) || last.slice(0, 4) !== first.slice(0, 4);
  const short = (day: Day, year: boolean) => {
    const [y, month, date] = day.split("-").map(Number);
    return `${date}/${month}${year ? `/${y}` : ""}`;
  };
  if (first === last) return `${short(first, years)}, đi trong ngày`;
  return `${short(first, first.slice(0, 4) !== last.slice(0, 4))} đến ${short(last, years)}, ${dayCount(first, last)} ngày`;
}

export type DayIdea = { label: string; first: Day; last: Day };

/** Ready-made choices: this weekend and the next public holidays, with the days off around them. */
export function dayIdeas(today: Day, count = 3): DayIdea[] {
  let saturday = today;
  while (!isWeekend(saturday) || isWeekend(addDays(saturday, -1))) saturday = addDays(saturday, 1);
  const year = Number(today.slice(0, 4));
  const holidays = [...holidayBlocks(year), ...holidayBlocks(year + 1)]
    .filter((block) => block.from >= today && block.to > block.from)
    .slice(0, count)
    .map((block) => ({ label: HOLIDAY_NAMES[block.ids[0]], first: block.from, last: block.to }));
  return [{ label: "Cuối tuần tới", first: saturday, last: addDays(saturday, 1) }, ...holidays];
}

/** The part of a range that falls in one week, as columns 0 to 6. */
export function weekBand(week: (Day | null)[], { first, last }: DayRange) {
  if (!first || !last || first === last) return undefined;
  const inside = week.map((day) => !!day && day >= first && day <= last);
  const from = inside.indexOf(true);
  if (from < 0) return undefined;
  const to = inside.lastIndexOf(true);
  return { from, to, opens: week[from] === first, closes: week[to] === last };
}
