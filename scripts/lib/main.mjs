// Whether a script was started by itself, or another file only uses its functions.
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** `if (isMain(import.meta.url))`: compares the real files, so a linked folder or another way of writing the path is fine. */
export function isMain(url) {
  try {
    return realpathSync.native(process.argv[1]) === realpathSync.native(fileURLToPath(url));
  } catch {
    return false; // `node -e` has no file
  }
}
