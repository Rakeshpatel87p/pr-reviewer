import { describe, expect, it } from "vitest";
import { parseUnifiedDiff } from "../src/diff.js";

const DIFF = `diff --git a/src/a.ts b/src/a.ts
index 1111111..2222222 100644
--- a/src/a.ts
+++ b/src/a.ts
@@ -3,0 +4,2 @@ export function a() {
+  if (x) return 1;
+  return 2;
@@ -10 +12 @@ function b() {
-  old();
+  updated();
diff --git a/src/new.ts b/src/new.ts
new file mode 100644
index 0000000..3333333
--- /dev/null
+++ b/src/new.ts
@@ -0,0 +1,2 @@
+export const x = 1;
+export const y = 2;
diff --git a/src/gone.ts b/src/gone.ts
deleted file mode 100644
index 4444444..0000000
--- a/src/gone.ts
+++ /dev/null
@@ -1 +0,0 @@
-export const z = 3;
`;

describe("parseUnifiedDiff", () => {
  it("records the new-file line numbers each hunk adds", () => {
    const [a] = parseUnifiedDiff(DIFF);
    expect(a.path).toBe("src/a.ts");
    expect(a.changedLines).toEqual([4, 5, 12]);
    expect(a.added).toBe(3);
    expect(a.removed).toBe(1);
  });

  it("marks new and deleted files", () => {
    const [, added, deleted] = parseUnifiedDiff(DIFF);
    expect(added).toMatchObject({ path: "src/new.ts", isNew: true });
    expect(added.changedLines).toEqual([1, 2]);
    expect(deleted).toMatchObject({ path: "src/gone.ts", isDeleted: true });
    expect(deleted.changedLines).toEqual([]);
  });
});
