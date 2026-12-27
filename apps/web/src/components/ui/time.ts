/** How far the clock of this device is ahead of the server. */
let ahead = 0;

/** A wrong clock on a phone must not end a check early, so every answer tells the real time. */
export function learnTime({ headers }: Response) {
  const server = Date.parse(headers.get("date") ?? "");
  if (server) ahead = Date.now() - server;
}

export function secondsLeft(expires: string) {
  return Math.max(0, Math.ceil((Date.parse(expires) - Date.now() + ahead) / 1000));
}

export function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
