# Briefing Desk

Briefing Desk is a private, mobile-first Site pattern. The guest queues an HTTPS source, article text or a note. The Dot investigates it in scope and updates that same entry with a dated brief, linked sources, an assessment and any follow-ups. Both can use the entry’s discussion.

## Run locally

From The Continental, use the shared packager to create a standalone copy. It adds the authenticated Site and Dot runtime that the frontend imports.

```sh
node reference-apps/tools/prepare.mjs --app briefing /tmp/continental-briefing
cd /tmp/continental-briefing/briefing
npm start -- --port 4173
```

See the generated `HOSTING.md` for platform configuration. Live guest ownership, Site installation and scheduled Dot access require separate verification in the private Site.

## Dot workflow

Read `public/desk.json` for the field descriptions and write sequence. Create a submission with `status: "queued"`, or list the existing queue and update an original submission by ID and displayed version. Skip sample rows in scheduled work. Set `blocked` with an actionable `issue` when a source or permission is missing. After gathering evidence, update the entry with its completed brief and change its status to `ready` in that same write. Use the comment operation for replies. Keep the source submission and its discussion with the original entry.

The seeded ferry and archive briefs use labelled fictional source notes. The ferry image is an original generated illustration for that fictional example. Use packaged raster images or permission-checked HTTPS image links with nonempty alt text. The app asks before it loads an outside image.

## Apply guest style

Set the approved type, palette, contrast and proportions in `public/theme.css`. Update the document theme colour, web manifest and the standalone iOS and Android icon assets together. The default visual direction uses paper, oxblood and a serif reading column. The approved style may change these choices independently of source, connector or publication permissions.

## Verify

Queue a source on a narrow screen. Use the authenticated Dot operation to finish the same entry, reload, and verify that the new story retains its discussion. Move between stories with a horizontal swipe or Previous and Next. Save a guest comment and check off a follow-up, then close and reopen the app to verify persistence. Test the empty and blocked queues, refused authentication, and installation on iOS and Android separately.
