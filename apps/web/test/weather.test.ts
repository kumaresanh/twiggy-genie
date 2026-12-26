import { afterEach, expect, test, vi } from "vitest";
import { weatherIn } from "../src/server/weather.ts";

const answer = (body: unknown) => vi.fn(async () => Response.json(body));
afterEach(() => vi.unstubAllGlobals());

test("the forecast gets a city centre and nothing about the user", async () => {
  const fetch = answer({ current: { temperature_2m: 24.5, precipitation: 0.3 } });
  vi.stubGlobal("fetch", fetch);
  expect(await weatherIn("Mumbai")).toEqual({ temperature: 24.5, isRaining: true });
  expect(fetch).toHaveBeenCalledWith(
    expect.stringMatching(
      /^https:\/\/api\.open-meteo\.com\/v1\/forecast\?latitude=[\d.]+&longitude=[\d.]+&current=[\w,]+$/,
    ),
    expect.anything(),
  );
});

test("an idea does not need the forecast", async () => {
  vi.stubGlobal("fetch", answer({ error: true }));
  expect(await weatherIn("Delhi")).toBeNull();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Promise.reject(new Error("offline"))),
  );
  expect(await weatherIn("Delhi")).toBeNull();
});
