// Serves the whole project folder so the spike can load node_modules and data directly.
// Open http://localhost:5174/spikes/gl/
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { startServer } from "../../scripts/serve.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const port = Number(process.env.PORT) || 5174;
await startServer(root, port);
console.log(`Spike at http://localhost:${port}/spikes/gl/`);
