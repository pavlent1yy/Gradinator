export function readScheduleSelection(search: string) {
  const params = new URLSearchParams(search);
  const group = params.get('group')?.trim();
  const date = params.get('date');
  const validDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date)
    && !Number.isNaN(Date.parse(`${date}T00:00:00Z`))
    && new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
  return {
    group: group && group.length <= 30 ? group : null,
    date: validDate ? date : null,
  };
}

export function scheduleLink(origin: string, pathname: string, params: Record<string, string>) {
  const url = new URL(pathname, origin);
  url.search = new URLSearchParams(params).toString();
  return url.toString();
}
