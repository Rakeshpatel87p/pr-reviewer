import type { ChangedFile } from "./types.js";

const HUNK = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/;

/**
 * Parse `git diff --unified=0 --no-color --no-renames base...head` output.
 * Returns one entry per file with the new-file line numbers it touched.
 */
export function parseUnifiedDiff(diff: string): ChangedFile[] {
  const files: ChangedFile[] = [];
  let current: ChangedFile | null = null;
  let newLine = 0;

  for (const line of diff.split("\n")) {
    if (line.startsWith("diff --git ")) {
      const match = / b\/(.+)$/.exec(line);
      current = {
        path: match ? match[1] : line,
        changedLines: [],
        added: 0,
        removed: 0,
        isNew: false,
        isDeleted: false,
      };
      files.push(current);
      continue;
    }
    if (!current) continue;

    if (line.startsWith("new file mode")) {
      current.isNew = true;
    } else if (line.startsWith("deleted file mode")) {
      current.isDeleted = true;
    } else if (line.startsWith("+++ ")) {
      // "+++ b/path" is more reliable than the header for odd file names
      if (line.startsWith("+++ b/")) current.path = line.slice(6);
    } else if (line.startsWith("--- ")) {
      // old-file header, nothing to record
    } else if (line.startsWith("@@")) {
      const hunk = HUNK.exec(line);
      if (hunk) newLine = Number(hunk[1]);
    } else if (line.startsWith("+")) {
      current.changedLines.push(newLine);
      current.added += 1;
      newLine += 1;
    } else if (line.startsWith("-")) {
      current.removed += 1;
    } else if (line.startsWith(" ")) {
      newLine += 1;
    }
  }
  return files;
}
