# Apps page backend (ideas, votes, early sign-ups)

Used by `apps/index.html`. A Google Apps Script web app that stores everything in a Google Sheet that only you can open.
Free, no server, and visitors do not need any login.

## Set it up (about 5 minutes, needs the Google account that should own the data)

1. Open https://script.google.com and click **New project**. Name it `Intelliwise Apps`.
2. Delete the sample code and paste all of `apps-script/Code.gs`. Save.
3. In the function list pick **setup** and click **Run**. Allow the permissions it asks for.
   This creates a Google Sheet called "Intelliwise Apps: ideas, votes, sign-ups" in your Drive (tabs: Ideas, Votes, Signups, Log) and adds the 4 starter ideas (Prompt Gym, RAG Debugger, Agent Stepper, Travel Agent).
   The link to the sheet is in **Execution log**.
4. Click **Deploy → New deployment → Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
5. Copy the **Web app URL** (ends with `/exec`).
6. In `apps/index.html`, set it here, then commit and push:

   ```html
   <script>window.IW_APPS = { endpoint: "https://script.google.com/macros/s/XXXX/exec" };</script>
   ```

7. Open `/apps/` and vote once. The count should go to 1 and a row should appear in the **Votes** tab.

When you change `Code.gs` later: **Deploy → Manage deployments → Edit → New version**. The URL stays the same.

## What it stores

| Tab | What | Who sees it |
| --- | --- | --- |
| Ideas | The starter ideas and ideas visitors suggest. Visitor ideas start as `pending`. Change `status` to `approved` to show one on the page. | Public once approved (title and text only) |
| Votes | Time, idea, random browser id. No email, no IP. | Only you |
| Signups | Time, email, idea, level (`would_use`, `would_use_regularly`, `keep_me_posted`). An older `would_pay` value is accepted and stored as `would_use_regularly`. | Only you |

The page only ever receives vote and sign-up **counts**, never emails.

## Abuse protection

- A hidden honeypot field. If it is filled, the request is ignored.
- Forms sent less than 2 seconds after the page opened are ignored.
- One vote per idea per browser: the page remembers it in `localStorage`, and the server also rejects a second vote from the same browser id.
- One sign-up per email per idea. Sending it again only updates the level.
- Rate limits: 40 writes per minute for the whole site and 30 writes per hour per browser.
- Visitor ideas are held for review. Text is cleaned, and values that start with `=` are stored as text so a sheet cell cannot run as a formula.
- "Remove my email" on the page deletes that email's rows.

Limits to know about: Apps Script cannot see a visitor's IP, so a determined person can clear their storage and vote again. If a count looks odd, check the **Votes** tab.

## Test it on your machine (no Google account needed)

```bash
node backend/dev-server.js                # runs Code.gs against a fake in-memory sheet on :8787
python3 -m http.server 8000               # in the repo root
# open http://localhost:8000/apps/?api=http://localhost:8787/exec
# http://localhost:8787/dump shows what would be in the sheet
```
