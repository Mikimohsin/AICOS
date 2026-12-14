# AICOS • Chairman’s pilot
Open frontend/index.html in a browser with local storage enabled. No setup or credentials. Use fictional data only. Try Sales → add a show → submit a draft → revise → approve → record a manual handoff → Finance → log a receipt.

This standalone design prototype has no authenticated roles, external execution, cloud sync or AI. Browser storage can be edited or lost. Keep one tab open. Never use for real customer or financial records.

Run node tests/logic.cjs for workflow checks. With Python Playwright and Chromium installed run python tests/pilot.py for mobile and desktop checks.

See documentation/AICOS_PROJECT_PLAN.md for the architecture and phased rollout.

## Worker desk
Use the Worker tab to search public background topics through Wikipedia or simulate an incoming client question. Only explicitly recognized FAQs receive automatic local replies. All other questions become draft tasks. This is a rules demo. There is no live mailbox or language model. Do not enter personal information. Research searches leave the device only when submitted.

## Publishing
In Settings → Pages select GitHub Actions. The Build and publish AICOS workflow tests pushes and pull requests, packages only frontend/index.html and deploys successful main builds. Run manually after changing Pages settings. No secrets belong in the website.

## Private worker desk
See [private setup and cost controls](documentation/PRIVATE.md). Run the FastAPI desk separately. The public demo cannot access private tasks or tokens.

## Content studio
Choose Studio → Try sample episode → Create editable pack. Review the original transcript, edit all four sections, submit and approve to download plain text. Local sentence selection can miss context. The controls demonstrate review in a single browser and provide no security boundary. Use fictional examples only.
