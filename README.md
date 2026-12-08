# Briefing Desk

Briefing Desk is a private, mobile-first Site pattern. The guest queues an HTTPS source, article text or a note. The Dot investigates it in scope and updates that same entry with a dated brief, linked sources, an assessment and any follow-ups. Both can use the entry’s discussion.

## Commissioned use

Guests and their Dots may use and adapt this reference to build their own private ChatGPT Site. This statement does not grant an additional open-source license.

## Fit the mobile surface

Every themed build must use the chosen surface's original bundled Atelier WebP as the working mobile background. The primary swatch supplies the image by default. Use `--surface` for a surface override. Palette and surface can differ. This example keeps palette 02 and uses the original artwork from surface 03.

```sh
npm run fit -- --base 27 --palette 02 --surface 03
npm start
```

On a phone-width screen with synthetic content, confirm the actual artwork stays visible below the toolbar as you scroll. Scroll through the queue and open a brief. Check that titles, citations and discussion remain readable and that article illustrations keep their normal role in the brief. Keep the reviewed focal crop and readability scrim. Check the fitted palette when the image fails and system colours in forced-colors mode. [Shared fit and hosting instructions](HOSTING.md#use-this-starter-for-an-atelier-fitting)

## Run locally

Clone the independent starter repository at a reviewed revision and use Node.js 22.13 or later. From the clone root:

```sh
npm start -- --port 4173
```

The preview runs on loopback, uses synthetic fixtures, and stores local data in `.data/desk.sqlite`. Open the printed URL, add a sample item, refresh, then restart the server and confirm the item persists. In another terminal, run `npm run build`. The build creates a Worker and D1 migration in `dist/`; it does not deploy or establish authentication. No external packages are required.


For owner-private deployment, review [HOSTING.md](HOSTING.md) in the standalone package and verify authentication, persistence, Dot access and phone installation on the actual service and devices. Public source does not make an owner's Site or data public. Continue development in Codex Cloud by connecting the independent repository and using the same clone-root commands; review changes and deployment permissions before release.

## Dot workflow

Read `public/desk.json` for the field descriptions and write sequence. Create a submission with `status: "queued"`, or list the existing queue and update an original submission by ID and displayed version. Skip sample rows in scheduled work. Set `blocked` with an actionable `issue` when a source or permission is missing. After gathering evidence, update the entry with its completed brief and change its status to `ready` in that same write. Use the comment operation for replies. Keep the source submission and its discussion with the original entry.

Inbox shows unread entries. History shows every entry with its current read status, and Queue shows ongoing investigations. Open an item to read or discuss it. Choose **Mark as read** or **Mark as unread** to save its status. New and older items with no stored read status start unread. The Dot leaves read status absent when creating items and preserves the guest’s choice when updating them.

The seeded ferry and archive briefs use labelled fictional source notes. The ferry image is an original generated illustration for that fictional example. Use packaged raster images or permission-checked HTTPS image links with nonempty alt text. The app asks before it loads an outside image.

## Apply guest style

Set the approved type, palette, contrast and proportions in `public/theme.css`. Update the document theme colour, web manifest and the standalone iOS and Android icon assets together. The default visual direction uses paper, oxblood and a serif reading column. The approved style may change these choices independently of source, connector or publication permissions.

## Verify

Queue a source on a narrow screen. Use the authenticated Dot operation to finish the same entry, reload, and verify that the new story retains its discussion. Move between stories with a horizontal swipe or Previous and Next. Mark an entry as read and confirm it leaves Inbox and remains in History. Mark it as unread from History and confirm it returns to Inbox. Save a guest comment and check off a follow-up, then close and reopen the app to verify persistence. Test the empty and blocked queues, refused authentication, and installation on iOS and Android separately.
