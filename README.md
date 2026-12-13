# Olayinka Oluwadara · The Builder

The Builder is a personal brand platform, publishing site, and private mentorship community. The web interface uses the Next.js App Router, React, Tailwind CSS 4, and Ant Design. The application runs on Node.js 24+ with SQLite for persistent data.

## Run locally

```sh
npm ci
cp .env.example .env
npm run dev
```

Open [the public site](http://127.0.0.1:3000/). The server applies pending SQL migrations on startup and creates its data directory on first use.

To run the production build locally, run `npm run build` and then `npm start`.

To create the first super administrator, set `ADMIN_EMAIL` and a unique `ADMIN_PASSWORD` of at least 12 characters in `.env` before startup. Sign in with that account and open [Administration](http://127.0.0.1:3000/admin). Once the account exists, clear the bootstrap password from the environment. Assign additional administrator and staff roles in **User management**.

## Web architecture

The Node entry point dispatches the existing platform routes, then hands page responses to Next.js for React rendering. This keeps form submissions, HTTP status codes, session cookies, file streaming, and range responses on their original routes. The App Router provides the document, metadata, navigation, and footer. Existing content templates are rendered as React elements with Ant Design for shared buttons and text inputs. Native controls handle file selection, dates, and other browser-specific inputs. Tailwind CSS handles shared layout utilities alongside the existing editorial styles.

The custom entry point is `src/next-server.mjs`. To run the full platform, deploy with `npm run build` and `npm start` on a Node host attached to a persistent volume. The standard Next.js standalone output mode does not package custom servers. See the [Next.js custom server guide](https://nextjs.org/docs/app/guides/custom-server) and [Ant Design App Router guide](https://ant.design/docs/react/use-with-next/).

### Vercel

Use Vercel’s **Next.js** framework preset and the default build command. Set `SITE_URL` to the canonical public origin if you use a custom domain. Otherwise, the app uses Vercel’s production URL.

The standard Vercel deployment renders the branded homepage and public navigation, editorial pages, listings, and event calendar. It uses the repository’s built-in content and a read-only catalogue initialized from the schema. Membership, contact submissions, newsletter subscriptions, and administration need the persistent platform. The hosted edition shows an availability message for those features and rejects direct submissions.

Vercel Functions provide temporary scratch space for filesystem writes. The platform’s SQLite file and media need a persistent host, or the application needs a separately configured hosted database and storage integration. See [Vercel’s function filesystem documentation](https://vercel.com/docs/functions/runtimes#file-system-support).

## Editorial and operational workflows

- **Website content** manages the hero, philosophy, about, Circle, and areas of work. To replace a default portrait, upload an image with **Publish this image as a public cover** checked. Paste its `/covers/…` URL into the Hero or About image field. A transparent PNG or WebP works best for the Hero.
- **Journal, Resources, and Media** support draft preview, scheduled publication, a category, multiple tags, summaries, original source links, cover images and image descriptions, search, and item-level SEO. Body text supports paragraphs, headings, quotes, and lists. YouTube, Instagram, and TikTok URLs can render official embeds when their source permits it. An external source link remains available.
- **Uploads** keeps files private by default. To publish or protect a resource, attach its file ID to an entry and choose public, registered-user, member, or administrator access. The server checks publication and access on every file request, including byte ranges. Public covers are intentionally public. The supported formats are PDF, DOC, DOCX, MP3, WAV, MP4, JPEG, PNG, and WebP, with a 32 MiB limit and extension/signature checks.
- **The Circle** supports open, application and approval, invitation-only, and application with staff-recorded payment. Tune the model in **Platform settings**. Members get teachings, the library, sessions, events, announcements, profiles, and discussions. Moderators can hide posts, close threads, and restrict participation. Staff can suspend access, set expiration, and update payment status.
- **Events** supports guests, verified users, and private members according to event access. Set capacity, deadline, waitlist, approval, and an optional registration question. Confirmed online event attendees receive the access link. Manage registration status, CSV exports, announcements, and cancellation in the event module. Editors enter times in WAT and the application stores UTC.
- **Communications** includes consent-based newsletter signup and unsubscribe, subscriber segments, campaign drafts, contact enquiries, and a separate transactional outbox. Configure optional administrative notifications and the privacy notice in **Platform settings**.
- **Administration** shows live counts for the signed-in staff role. The audit log tracks sensitive changes, publishing operations, and event CSV exports. Aggregate analytics record page, article, resource, subscription, membership, and registration activity without recording visitor identities.

## Runtime configuration

| Variable | Purpose |
| --- | --- |
| `HOST`, `PORT` | Listening interface and port. Defaults to `127.0.0.1:3000`. |
| `SITE_URL` | Canonical site origin for metadata, the sitemap, and emailed links. Set it to the public HTTPS origin when deploying. |
| `DATA_DIR` | Persistent directory for the SQLite database and filesystem assets. Defaults to `./data`. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Optional first-super-administrator bootstrap. |
| `MAIL_FROM`, `RESEND_API_KEY` | Optional sender and API credential for the mail worker. |
| `S3_BUCKET`, `AWS_REGION`, `S3_ENDPOINT` | Optional private S3-compatible storage for new files. The endpoint is optional for AWS. The AWS SDK credential chain supplies credentials. |
| `NODE_ENV` | Use `production` behind TLS to require an HTTPS site origin and enable Secure cookies and HSTS. |

### Storage and database

Migrations are ordered, transactional, and tracked in SQLite. They create the relational schema, add public cover assets, add storage and membership/consent history, and normalize editorial categories. Event seat assignment and promotion use write transactions, including the capacity check. Back up the SQLite database with SQLite’s online backup facilities, or take a consistent snapshot while the app and mail worker are stopped. Include `data/files` when using local storage.

S3 storage is optional. Use a private bucket and grant the service access to its object prefixes. The server reads the bucket on behalf of authorized visitors. Previously uploaded filesystem files still use the filesystem after S3 is enabled. Keep one app instance with a persistent volume for this SQLite deployment. Scale-out would require a shared database and distributed rate limiting.

### Email delivery

The default local setup queues messages in SQLite. To deliver email, configure a verified sender and a Resend API key, then run the worker separately.

```sh
npm run mail -- --watch
```

Run a single worker against the same `DATA_DIR`. It also queues reminders for confirmed events starting within 24 hours. For a one-off queue pass use `npm run mail`. Provider errors stay queued for retry. No test sends mail through a live provider.

Provider references include the [Resend send-email API](https://resend.com/docs/api-reference/emails/send-email) and [Amazon S3 object and range delivery](https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetObject.html).

## Verification and launch dependencies

Run `npm test` to exercise public routes and metadata, schema and migration replay, publishing and previews, signup and verification, password reset, role restrictions, membership modes, file authorization and range delivery, concurrent event registrations, waitlist promotion, reminders, CSV, consent, campaign delivery, and provider retry. Run `npm run test:next` after building to verify both the persistent Node runtime and the standard Next.js runtime used for the public Vercel deployment. Tests use temporary local listeners and databases. The S3 adapter is exercised against a local mock when the optional AWS client is installed.

The repository includes the supplied logo, retouched portraits, and architectural artwork. Approved biography, essays, resources, media appearances, and real event information are required for the public launch. A production HTTPS host, persistent data volume, domain, and mail provider credentials need configuration. Payment status is recorded by staff. Automatic checkout and payment webhooks are outside the current implementation. Live email delivery and a real S3 bucket have not been exercised. The community includes discussion and moderation workflows. Trending feeds and reporting beyond the CMS metrics and CSV exports are outside the initial release.

## Image assets

The supplied logo is in `public/assets/olayinka-logo-original.png`. The header and footer use its cropped raster derivative. The favicon uses a crop of its interlocking symbol.

The built-in image generation tool produced the following architectural assets. The text below records the generation prompts.

- `public/assets/hero.jpg` — Use case: photorealistic-natural. Asset: very wide landscape cinematic website hero for an architectural editorial brand. Original editorial architecture photograph, no people whatsoever. A straight-on monumental concrete portal / series of overlapping rectilinear stone gateways, slightly low camera, long perspective to a luminous warm cream rectangular opening on the right half (about 72% across). Two intersecting tawny bronze-toned stone walls and a dark polished floor, central space on the right reserved for real future portrait, precise shadow lines, tactile sandblasted concrete, rich near-black on the left 40% with readable negative space and minimal detail. Sculptural severe modernist architecture, restrained bronze, charcoal and amber, photographic contrast, striking golden light on the large right surfaces. Text: none. No fonts, people, silhouettes, furnishings, watermarks, graphic overlays, CGI aesthetics. Very wide 3:2 landscape composition designed for a full bleed 2.2:1 CSS crop.
- `public/assets/stair.jpg` — Photorealistic editorial architecture photograph for a premium journal website about leadership and systems. Detail of cast concrete modernist stairway viewed from below in a stark brutalist space, angled architectural geometry, side-lit by a single warm skylight, iron oxide and black-brown tones with dusty warm highlights, no people, no text, no props. Architectural Digest editorial photography, tactile material, high contrast but natural. Landscape 4:3. Composition weighted to the right, with stair diagonals descending left.

### Retouched portraits

The built-in image generation tool retouched the supplied photographs. The site uses WebP copies, including a smaller transparent hero image for mobile. The retouch prompts follow.

- `public/assets/portrait-hero.webp` — Identity-preserving photo retouch and alpha cutout for a website hero. Edit this exact high-resolution portrait. Preserve Olayinka's facial anatomy, expression, eye shape, skin tone, haircut, goatee, posture, suit, shirt, pin and likeness from the source. Remove the complete gray studio background to genuine transparent alpha. Preserve clean natural fine hair and clothing edges without light outline. Gently lower shiny flash hotspots on the face, lift flatter jacket shadows just a little, keep real skin texture and dark skin tone, and neutralize blue tint in the white shirt. Modest warm editorial grade suitable for a charcoal and bronze environment. Remove excess headroom and frame from top of hair to lower torso, keeping the full face. Existing source pose and garment only. No new backdrop, outline, drawn glow, typography, props or reconstruction.
- `public/assets/portrait-editorial.webp` — Identity-preserving premium editorial retouch of this exact seated portrait, for a personal brand About feature. Preserve the person's original face, skin tone, slight expression, build, pose, hands, suit, shirt, lapel pin and watch as in the source. Seamlessly clean studio rig and edges and replace bare gray paper backdrop with a clean warm dark espresso studio backdrop, very subtle tonal falloff. Carefully balance highlights and lift midtones on face, keep pores, clothing detail and authentic skin tone. Premium soft studio light, chestnut and charcoal without an orange cast. Frame as a vertical three-quarter portrait, with all of the head and hands visible and modest headroom. No text or new objects.
- `public/assets/portrait-seated.webp` — Retouch this exact full-length photograph as a refined editorial portrait, preserving the person's recognizable face, dark skin tone, pose, proportions, brown blazer, hands, black shoes, watch, and wooden stool. Clean overhead studio equipment, backdrop edges, floor marks, and tape. Use a seamless neutral warm taupe studio floor and background with restrained directional light and realistic contact shadows. Correct white balance and soften excessive shine while preserving skin texture. Keep the entire head, shoes, and stool in frame with modest breathing room, vertical archival-portrait composition. No decorative items, text, or alteration to the subject.
- `public/assets/portrait-heritage.webp` — Identity-preserving portrait retouch on the attached original. The exact face and smile, skin tone, hands, cap, every clothing stripe and embroidery, beads, cane, watch, chair, shoes and wooden foot block are essential. Preserve the subject and pose. Clean the studio backdrop edge, seams, stains and visual clutter, continue a warm parchment-tone studio cyclorama to the image edges, with subtle depth and believable floor contact shadows. Balance skin highlights, improve natural light and cloth color with a restrained premium editorial grade. Keep the cap, cane tip, both shoes and foot block in frame. Use the original vertical full-length framing. No text or additional people or props.

## Birthday launch and Personal Audit

The launch homepage uses the client’s blueprint copy, with links to the January Personal Audit, the story, the work, coaching, and speaking enquiries. The birthday strip changes to the birthday note from 13–19 December 2026 in Lagos time. The note remains in Stories afterward. Set `BIRTHDAY_STORY_APPROVED=1` only when the client clears the featured chapter for publication.

- On Vercel, use `AUDIT_FORM_URL` for the approved hosted form. Configure the provider to record separate programme and mentorship permissions as applicable, deduplicate by email and cohort, keep responses private, and show a receipt only after saving. The site links directly to this form. The provider owns its on-screen receipt and email.
- On the persistent Node deployment, leave `AUDIT_FORM_URL` blank and configure `AUDIT_NOTICE_VERSION`, `AUDIT_REPLY_TO`, `MAIL_FROM` and `RESEND_API_KEY`. Run the existing email worker with `npm run mail -- --watch`. Saved January requests, withdrawals, and CSV export are in **Administration → Personal Audit interest**. Remove test records according to the approved retention process.
- Both modes require `AUDIT_PRIVACY_NOTICE`, `AUDIT_TERMS`, and an explicit `AUDIT_REGISTRATION_OPEN=1` before the site offers registration. Set the notices to final client-approved text. `AUDIT_MENTORSHIP_OPT_IN=1` adds a separate, unchecked consent to the native form. The native receipt confirms interest only.
- The speaking section uses the existing enquiry system on the persistent deployment. Circle invitation links continue to use `/invite?token=…`.

Before public announcement, test the live HTTPS URL from WhatsApp on mobile data. Confirm the preview, a unique saved record, and a receipt email received at a test address. Check invalid addresses, retries, the monitored reply address, and withdrawal handling. Configure `SITE_URL` to the canonical public origin.
