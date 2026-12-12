This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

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

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Icebreaker game (`/meet`) and Lucky Draw (`/admin`)

Students meet 7 students from other classes (`GOAL` in `lib/game.ts`). Each meeting is one QR scan (in-app camera, or the phone's own camera app) and counts for both; then both wait 2 minutes. Everyone who meets 7 is in the Lucky Draw: `/admin` (secret code) spins 4 prizes among them.

`/admin` runs the evening: **Students see now** switches every phone between the agenda (`/`), the game (`/meet`) and the vote (`/vote`) within ~10 s, no reload needed (letters stay open except during the game; meetings only count while the game is on). **Show QR** puts the site's QR on the big screen: it always opens what's on now.

Before the first deploy, once:

```bash
npx wrangler d1 execute pinebaatars-production --remote --file db/0002_icebreaker.sql
npx wrangler d1 execute pinebaatars-production --remote --file db/0003_stage.sql
openssl rand -base64 32 | npx wrangler secret put GAME_SECRET
npx wrangler secret put ADMIN_CODE
```

Try it locally without Pinecone Auth: put `GAME_SECRET` and `ADMIN_CODE` in `.dev.vars`, run `db/*.sql` with `--local`, `npm run dev`, then open `/meet?as=dev-1` (one tab per student) and `/admin`. After a test run of the draw, use **Clear winners** on `/admin`.
