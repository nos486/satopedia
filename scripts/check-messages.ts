import { assertMessagesComplete } from "../src/i18n/check-messages.ts";

try {
  assertMessagesComplete();
  console.log("All translation keys are present in every language.");
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
