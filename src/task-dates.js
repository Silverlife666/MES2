const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const validTaskDate = (value) =>
  typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  iso(new Date(`${value}T12:00:00`)) === value;

export function taskTiming(task, today) {
  if (task.completed) return null;
  if (!validTaskDate(task.date)) return 'undated';
  if (task.date < today) return 'overdue';
  if (task.date === today) return 'today';
  return null;
}

export function needsTaskReview(task, today) {
  const timing = taskTiming(task, today);
  return timing === 'overdue' || timing === 'undated';
}
