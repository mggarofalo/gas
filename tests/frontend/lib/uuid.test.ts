import { describe, it, expect, vi, afterEach } from "vitest";
import { randomUuid } from "@/lib/uuid";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("randomUuid", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses crypto.randomUUID when the context provides it", () => {
    const id = "3f2b8c1e-9a4d-4e6f-8b1a-2c3d4e5f6a7b";
    vi.stubGlobal("crypto", { randomUUID: () => id });

    expect(randomUuid()).toBe(id);
  });

  it("builds a version 4 UUID from getRandomValues over plain HTTP, where randomUUID is missing", () => {
    const getRandomValues = (bytes: Uint8Array) => bytes.fill(0xff);
    vi.stubGlobal("crypto", { getRandomValues });

    expect(randomUuid()).toBe("ffffffff-ffff-4fff-bfff-ffffffffffff");
  });

  it("gives a different, well-formed id each time without randomUUID", () => {
    const real = globalThis.crypto;
    vi.stubGlobal("crypto", { getRandomValues: real.getRandomValues.bind(real) });

    const a = randomUuid();
    const b = randomUuid();

    expect(a).toMatch(UUID_V4);
    expect(b).toMatch(UUID_V4);
    expect(a).not.toBe(b);
  });
});
