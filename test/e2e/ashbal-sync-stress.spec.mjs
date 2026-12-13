import { test } from "./fixtures/app.mjs";
import { syncFixture, syncJourney } from "./fixtures/sync-journey.mjs";

const { roster, options } = syncFixture(30);
test.use({ fixtureOptions: options });

test("the Ashbal roster and attendance recover a full backlog and round-trip a new profile", async ({ app }) => {
  test.slow();
  await syncJourney(app, roster);
});
