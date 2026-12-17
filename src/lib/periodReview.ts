import { periodDates, shiftDate, type AppData } from './model';

export function periodReview(data: AppData, days: number, end: string) {
  const currentDates = periodDates(days, end);
  const previousDates = periodDates(days, shiftDate(end, -days));
  const journal = new Map(data.checkIns.map(item => [item.date, item]));
  function measure(label: string, unit: string, get: (date: string) => number | null | undefined) {
    function sample(dates: string[]) {
      const values = dates.map(get).filter((value): value is number => value != null);
      return { count: values.length, mean: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null };
    }
    const current = sample(currentDates), previous = sample(previousDates);
    const minimum = Math.ceil(days / 2);
    const change = current.count >= minimum && previous.count >= minimum && current.mean !== null && previous.mean !== null
      ? current.mean - previous.mean : null;
    return { label, unit, current, previous, change };
  }
  return {
    currentDates, previousDates,
    sleepGoalDays: currentDates.filter(d => {
      const sleep = journal.get(d)?.sleep;
      return sleep != null && sleep >= data.profile.sleepGoal;
    }).length,
    measures: [
      measure('Bước chân', 'bước', d => data.movement?.[d]?.steps?.value),
      measure('Quãng đường đi bộ + chạy', 'km', d => data.movement?.[d]?.distanceKm?.value),
      measure('Thời lượng bài tập đi bộ', 'phút', d => data.movement?.[d]?.walkingMinutes?.value),
      measure('Giấc ngủ', 'giờ', d => journal.get(d)?.sleep),
      measure('Vận động tự ghi', 'phút', d => journal.get(d)?.exercise),
    ],
  };
}
