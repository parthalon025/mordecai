// The On this computer build (docs/specs/local-route.md, section 9): the LOCKED vite.config.ts with base /mordecai/,
// the data SDK's data and telemetry modules aliased to the shim in src/lib/local-route/, and output in local/dist.
// The CMR build never reads this file.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, mergeConfig, type UserConfig, type ConfigEnv } from "vite";
import base from "./vite.config";

const HERE = path.dirname(fileURLToPath(import.meta.url));
process.env.VITE_BASE = "/mordecai/";

export default defineConfig(async (env: ConfigEnv) => {
  const inherited: UserConfig = await (typeof base === "function" ? base(env) : base);
  return mergeConfig(inherited, {
    resolve: {
      alias: [
        { find: /^@microsoft\/(managed|cmr)-apps\/data$/, replacement: path.join(HERE, "src/lib/local-route/data-client.ts") },
        { find: /^@microsoft\/(managed|cmr)-apps\/telemetry$/, replacement: path.join(HERE, "src/lib/local-route/telemetry.ts") },
      ],
    },
    build: { outDir: path.join(HERE, "local/dist"), emptyOutDir: true },
  });
});
