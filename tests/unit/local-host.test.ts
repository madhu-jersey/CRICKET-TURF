import { describe, expect, it } from "vitest";
import { isLocalHost } from "@/lib/local-host";

describe("demo login hint: is this the local machine?", () => {
  it.each(["localhost", "localhost:3000", "LOCALHOST:3100", "127.0.0.1:3000", "[::1]:3000"])("%s is local", (h) => expect(isLocalHost(h)).toBe(true));
  it.each(["demo.example.com", "localhost.example.com", "example.com:3000", "127.0.0.1.example.com", "", null, undefined])("%s is not local", (h) => expect(isLocalHost(h)).toBe(false));
});
