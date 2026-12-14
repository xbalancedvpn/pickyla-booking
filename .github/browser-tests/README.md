# Pickyla live browser smoke checks
The production Pages workflow runs this read-only smoke check after each deployment and on manual workflow dispatch.
- Desktop Chromium (Chrome engine), Android Pixel 7 Chromium emulation, iPhone 13 WebKit emulation (macOS runner).
- Verifies current four promo cards and exact public rates, labels, icons, Trio placement, and the three-player / three-session booking form without submitting any reservation or payment.
- Reopens the page in the same context to exercise the HTTP cache and service worker; records whether the worker actually controls the page.
- Publishes screenshots and JSON diagnostics as GitHub Actions artifacts, retained for 7 days. A browser failure marks the workflow failed even if Pages deployment succeeded.
- Browser emulation is not physical-device Safari and does not reproduce an existing customer's historical cache state.
- If promo prices, active packages or the booking form intentionally change, update the expected fixtures in pickyla-smoke.mjs.
- No tokens, admin accounts or customer information needed.
