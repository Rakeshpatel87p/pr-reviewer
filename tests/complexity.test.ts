import { describe, expect, it } from "vitest";
import { analyzeFunctions, isSourceFile } from "../src/complexity.js";

describe("analyzeFunctions", () => {
  it("gives a straight-line function complexity 1", () => {
    const [fn] = analyzeFunctions("a.ts", "function f() { return 1; }");
    expect(fn).toMatchObject({ name: "f", complexity: 1, startLine: 1 });
  });

  it("counts branches, loops, catch, cases and short-circuits", () => {
    const src = `function g(a, b) {
  if (a && b) {}            // +2
  const c = a ? 1 : 2;      // +1
  for (const x of b) {}     // +1
  while (a) {}              // +1
  try {} catch {}           // +1
  switch (a) { case 1: break; case 2: break; default: } // +2
  return a ?? b;            // +1
}`;
    const [fn] = analyzeFunctions("a.js", src);
    expect(fn.complexity).toBe(10);
    expect(fn.endLine).toBe(9);
  });

  it("scores nested functions on their own, not in their parent", () => {
    const src = `const outer = () => {
  const inner = (x: number) => (x > 0 ? 1 : 0);
  return inner;
};`;
    const fns = analyzeFunctions("a.ts", src);
    expect(fns.map((f) => [f.name, f.complexity])).toEqual([
      ["outer", 1],
      ["inner", 2],
    ]);
  });

  it("names class methods with their class", () => {
    const src = `class Store {
  constructor() {}
  save(x: number) { if (x) {} }
  handler = () => {};
}`;
    expect(analyzeFunctions("s.ts", src).map((f) => f.name)).toEqual([
      "Store.constructor",
      "Store.save",
      "Store.handler",
    ]);
  });

  it("parses JSX", () => {
    const src = `export function Button({ on }) {
  return on ? <b>yes</b> : <i>no</i>;
}`;
    const [fn] = analyzeFunctions("b.tsx", src);
    expect(fn).toMatchObject({ name: "Button", complexity: 2 });
  });
});

describe("isSourceFile", () => {
  it("accepts JS/TS sources and rejects declarations and other files", () => {
    expect(isSourceFile("src/a.ts")).toBe(true);
    expect(isSourceFile("app/(site)/page.tsx")).toBe(true);
    expect(isSourceFile("src/a.d.ts")).toBe(false);
    expect(isSourceFile("README.md")).toBe(false);
  });
});
