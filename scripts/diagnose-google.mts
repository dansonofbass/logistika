import nextEnv from "@next/env";
import {
  diagnoseGoogleBackend,
  GoogleIntegrationError,
} from "../src/lib/integrations/google-apps-script";
nextEnv.loadEnvConfig(process.cwd());
try {
  console.log(JSON.stringify(await diagnoseGoogleBackend()));
} catch (error) {
  // Only allowlisted codes/stages are retained by the integration adapter.
  console.error(
    JSON.stringify({
      ok: false,
      code:
        error instanceof GoogleIntegrationError ? error.code : "UNAVAILABLE",
      ...(error instanceof GoogleIntegrationError
        ? error.diagnostic
        : undefined),
    }),
  );
  process.exitCode = 1;
}
