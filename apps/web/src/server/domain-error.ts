import { type DomainError, ERROR_CODES } from "@twiggy/core";

// Pages and route handlers share the commerce instance but Next bundles their classes separately.
export function isDomainError(error: unknown): error is DomainError {
  return (
    error instanceof Error &&
    error.name === "DomainError" &&
    "code" in error &&
    ERROR_CODES.some((code) => code === error.code)
  );
}
