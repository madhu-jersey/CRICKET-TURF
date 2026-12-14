/**
 * True when a Host header names this computer. The seeded demo logins are only offered there: a hosted
 * demo has them switched off, because their password is in the public README.
 */
export function isLocalHost(host: string | null | undefined): boolean {
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host ?? "");
}
