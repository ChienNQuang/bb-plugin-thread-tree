import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Use the same components, state priority and palettes as the sibling Thread Tree sources.
const root = process.argv[2] ?? "..";
mkdirSync("sidebar", { recursive: true });
for (const name of ["ThreadGlyph.tsx", "motion.ts", "tree.ts", "statusGlyph.ts", "statusLook.ts",
  "threadIdentity.ts", "treeColor.ts", "statusFilters.ts", "sharedBranch.ts", "subagents.ts"]) {
  copyFileSync(join(root, "src", name), join("sidebar", name));
}
copyFileSync(join(root, "LICENSE"), "sidebar/LICENSE");

// BB 0.52 dropped the legacy goal indicator from PluginSidebarThreadIndicator.
const glyphs = "sidebar/statusGlyph.ts";
writeFileSync(glyphs, readFileSync(glyphs, "utf8").replace('"draft", "goal", "none"', '"draft", "none"'));
