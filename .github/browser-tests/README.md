# Pickyla live browser smoke checks
Run automatically after a successful Pages deployment, when the test configuration changes, or manually from Actions > Pickyla Live Browser Tests > Run workflow.
- Desktop Chromium and Android Pixel 7 Chromium on Ubuntu 24.04.
- iPhone 13 WebKit emulation on macOS 15 and Ubuntu 24.04 (fallback while a macOS runner is unavailable).
- Read-only checks for four promo cards, exact public rates, Trio placement, three-player / three-session form, and same-session reload.
- Screenshots and JSON diagnostics retained for 7 days. No real reservations, payment submissions or admin credentials.
- Test results are independent of the Pages deployment status. A test failure does not roll back production.
- Browser emulation is not physical-device Safari and does not reproduce a customer's historical cache state.
- Update expected fixtures in pickyla-smoke.mjs if promo pricing or active packages intentionally change.
