import { test } from "./fixtures/project-p1-desktop";
import { quickConfirmJourney } from "./fixtures/triage-quick-confirm";

// Include fixture startup in the timeout; the callback runs only after launch.
test.setTimeout(180_000);

for (const locale of ["en","zh-Hans"] as const) {
  test(`native quick confirmation keeps keyboard selection and both decisions at 680px (${locale})`,async ({native},info)=>{
    await quickConfirmJourney(native.page,native,info,locale);
  });
}
