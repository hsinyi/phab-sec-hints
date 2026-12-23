# Phabricator Security Hints

Firefox extension that adds security info from Bugzilla to Mozilla Phabricator pages.

- **Revision pages** (`/D123`): adds a badge next to the title (`sec-critical`, `sec-high`,
  `sec-moderate`, `sec-low`, `sec-other`…, `security-restricted`, `private bug`,
  `secure-revision`) and a banner under the header.
- **Revision lists** (dashboard, `/differential/` queries, any `phui-oi` list): adds a badge
  in front of each revision whose title contains `Bug NNNNNN`.

Signals, from strongest to weakest:
1. `sec-*` keywords on the bug (needs an API key for bugs that are still hidden).
2. The bug is in a security group, such as `core-security`.
3. Bugzilla answers 401 "not authorized" → shown as `private bug`.
4. The revision has the `secure-revision` project tag.

## Install

Temporary: `about:debugging#/runtime/this-firefox` → *Load Temporary Add-on…* → pick `manifest.json`.

Permanent: zip the folder, sign it as an unlisted add-on on addons.mozilla.org
(or `web-ext sign`), then install the `.xpi`.

## Options

Open the add-on's preferences and paste a Bugzilla API key
(https://bugzilla.mozilla.org/userprefs.cgi?tab=apikey). The key is stored in
`browser.storage.local` and sent only to bugzilla.mozilla.org. Lookups are cached for 15 minutes.
