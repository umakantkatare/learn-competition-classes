# LCC Institute

LCC (Learn Competition Classes) Institute is a competitive examination preparation platform based in Bhind, Madhya Pradesh.

## Development

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## SEO configuration

The canonical production origin and shared metadata helpers are defined in `src/lib/seo.ts`. Update that origin and the absolute links in `public/llms.txt` if the official website changes. Next.js generates `/robots.txt`, `/sitemap.xml`, `/manifest.webmanifest`, and the default Open Graph image from the corresponding files in `src/app`.

The sitemap contains public static pages, published batches, and active exam categories that have published batches. Authentication and protected route groups use `noindex`; robots rules are not used as access control. Public batch metadata and course structured data are generated from published database records.

`public/llms.txt` documents verified public pages and organization contact details. Keep its URLs and facts aligned with the visible site content.

## Live class passcode encryption

Set `ZOOM_PASSCODE_ENCRYPTION_KEY` in `.env.local` to the existing 32-byte encryption key encoded as exactly 64 hexadecimal characters. Keep the same key used for previously encrypted Zoom passcodes; replacing it without migrating stored passcodes will make them unreadable.

## Bunny Stream embed authorization

Set `BUNNY_STREAM_LIBRARY_ID` and `BUNNY_STREAM_TOKEN_KEY` on the server. `BUNNY_STREAM_TOKEN_KEY` is the Stream embed token-authentication key; it is not the Bunny API key. Keep both it and `BUNNY_STREAM_API_KEY` server-side. The app issues short-lived embed tokens only after checking the student's enrollment and the lesson's published Bunny recording.

Configure allowed embed domains in the Bunny Stream library settings. Keep production restrictions limited to production hostnames. For local development, use a separate development library and token-authentication key, and allowlist `localhost` or `127.0.0.1` there if Bunny accepts the hostname. If those local hostnames are not accepted, use an HTTPS development tunnel and allowlist its exact hostname. Do not disable domain restrictions or use production credentials as a localhost workaround.

## Student lecture playback progress

Student progress is stored per student, batch, and lecture in `lecture_progress`. The learning page resumes incomplete Bunny videos from their last saved position; updates are saved periodically and on pause or completion. Apply `drizzle/0002_lecture_progress.sql` to the database before deploying this feature.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
