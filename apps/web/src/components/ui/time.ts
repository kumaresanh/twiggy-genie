export function secondsLeft(expires: string, now: number) {
  return Math.max(0, Math.ceil((Date.parse(expires) - now) / 1000));
}

export function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
