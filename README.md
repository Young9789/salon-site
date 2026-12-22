# Posh Salon · Salon Website + Online Booking

An English-language website for a salon in Irvine, California. Built with Cloudflare Pages (static site) + Pages Functions (API) + D1 (database). There is no server to run, and the free plan is enough for a small salon's traffic.

## Features

- **Home page** (`/`): introduction, services & prices, lookbook, client reviews, brands we use, video, hours & location
- **Online booking** (`/booking`): service → date → open time → client details (name, US phone number, email)
  - Based on a single stylist (Michelle Kim): only one booking per time slot (if two arrive at once, only one is saved)
  - Applies service duration, business hours (Mon–Sat 9AM–6PM), closed dates, admin-blocked times, and a minimum 1-hour lead time for same-day bookings
  - Services without a set duration are shown as "call to book" and can't be booked online
  - Dates and times use the salon's time zone (`America/Los_Angeles`, daylight saving applied automatically)
- **Manage booking** (`/manage`): clients look up a booking by phone number or confirmation number and can cancel it themselves up to 24 hours before (`BOOKING.cancelCutoffHours`)
  - 5 wrong attempts within 15 minutes → blocked for 15 minutes. Shown in the admin list as "Cancelled by client (online)" (when the admin cancels, they choose between client request and salon reasons), and the salon is notified if email is set up
- **Email notifications** (Resend): booking confirmation, reschedule and cancellation emails to clients; new-booking alerts to the salon (setup below)
- **Admin page** (`/admin`)
  - Expiring login sessions (12 hours, HttpOnly cookie). The password is never stored in the browser
  - 15-minute lockout after 5 failed logins
  - Booking list & status changes, phone booking entry, rescheduling, blocking specific times
  - Menu & prices: add, edit, hide and delete services (saved to the DB and shown on the site right away)
  - Salon info: contact (phone, email, Instagram, Yelp), hours per weekday, closed dates, intro text, client reviews, admin password
    - Stored in the D1 `settings` table. If a value is missing, the defaults in `functions/_lib/config.js` / `settings.js` are used
    - When hours or closed dates change, existing bookings that fall outside the new hours are listed (the bookings are kept)
    - Once the password is changed, it is stored in the DB as a PBKDF2 hash and used instead of the `ADMIN_PASSWORD` secret. Changing it signs out other devices
  - Website images: replace home/About photos; add, delete and reorder lookbook photos and brand logos
    - Large photos are shrunk in the browser (2000px long edge, 1000px for logos) and compressed to WebP, then previewed → saved
    - Only JPG, PNG and WebP are accepted. The server re-checks file content (magic number), size (5MB) and resolution (6000px)
    - Files go to the R2 bucket `posh-salon-media` (binding `MEDIA`); which spot each one is used in is stored in D1 `site_images`
    - The home and About pages have the updated images inserted into the HTML on the server (`functions/index.js`, `functions/about.js`)
- **Terms of Service** (`/terms`), **Privacy Policy** (`/privacy`), **404 page**

## Changing salon details

- Default name, phone, address, email, social links, hours, temporary closures and stylist: `functions/_lib/config.js` (most of these can also be changed in the admin page → **Salon info**)
  - Leaving `instagram` or `yelp` empty hides that button.
- Services and prices: admin page → **Menu & prices**
- Text: `public/index.html`, images: `public/images/`

## Deploying (first time)

Requires Node.js 18 or later.

```bash
npm install
npx wrangler login                      # log in to Cloudflare in the browser

# 1. Create the booking DB
npx wrangler d1 create posh-salon-bookings --location wnam
#   → paste the printed database_id into database_id in wrangler.toml

# 1-1. Create the image storage (R2) (same name as r2_buckets in wrangler.toml)
npx wrangler r2 bucket create posh-salon-media --location wnam

# 2. Create the tables
npm run db:remote

# 3. Create the Pages project and deploy
npx wrangler pages project create salon-site --production-branch main
npm run deploy

# 4. Set the admin password (deploy once more afterwards)
npx wrangler pages secret put ADMIN_PASSWORD --project-name salon-site
npm run deploy
```

### Email notifications (Resend)

1. Sign up at [resend.com](https://resend.com) → add `poshsalon.beauty` under **Domains** → add the DNS records it shows in your domain settings to verify it
2. Create a key under **API Keys**
3. Add the three secrets and deploy again

```bash
npx wrangler pages secret put RESEND_API_KEY --project-name salon-site   # Resend API key
npx wrangler pages secret put MAIL_FROM      --project-name salon-site   # e.g. Posh Salon <booking@poshsalon.beauty>
npx wrangler pages secret put STORE_EMAIL    --project-name salon-site   # salon email that receives new-booking alerts
npm run deploy
```

Until these are set, emails are simply not sent; bookings still work normally.

When the deploy finishes you get an address like `https://salon-site.pages.dev`. That is the address to show the owner.

### Automatic deploys via GitHub (optional)

After pushing to GitHub, connect the repo in the Cloudflare dashboard → Workers & Pages → project → Settings → Builds, and every push to `main` deploys automatically. Leave the build command empty and set the output directory to `public`. The D1 binding and `ADMIN_PASSWORD` continue to come from `wrangler.toml` and the dashboard settings.

## Running locally

```bash
echo "ADMIN_PASSWORD=test1234" > .dev.vars
npm run db:local
npm run dev        # http://localhost:8788
```

## Ideas for later

- SMS notifications (Twilio etc.; requires US 10DLC registration)
- Custom domain (Cloudflare dashboard → Custom domains)
