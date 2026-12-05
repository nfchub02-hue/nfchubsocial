# nfchubb: go-live guide (about 30 minutes)

You need accounts for GitHub, Supabase, and Netlify. (Resend is optional, only for "note to owner" emails.)

1. **Supabase** (database)
   - supabase.com > New project (any name, save the database password).
   - Left menu > SQL Editor > New query > paste everything from `supabase.sql` > Run.
   - Copy the **Project URL** and a backend **secret key** (or the legacy `service_role` key). In Netlify, set the key as `SUPABASE_SERVICE_KEY` for Functions. Do not use the publishable or `anon` key, and never share the backend key.
2. **Google Gemini** (free AI reviews)
   - aistudio.google.com > API keys > Create key. Add it in Netlify as `GEMINI_API_KEY`. If Gemini is busy or over its free limit, the site gives a ready-made review instead.
3. **Resend** (emails, optional)
   - resend.com > API Keys > Create key. For testing, leave MAIL_FROM as `onboarding@resend.dev`.
4. **GitHub**
   - New repository (private). Upload this whole folder (drag and drop in the browser works).
5. **Netlify**
   - Add new site > Import from GitHub > pick the repository > Deploy.
   - Site configuration > Environment variables > add every line from `.env.example` with your real values.
     - ADMIN_PASSWORD = your own admin password (this is how YOU log in).
     - JWT_SECRET = any long random text.
   - Deploys > Trigger deploy > Deploy site.
6. **First test**
   - Open your Netlify site. Log in with ID `ADMIN` and your ADMIN_PASSWORD.
   - Add a retailer (name + password). Give them some cards.
   - Log out. Log in as a shop: ID = a card ID like `NH10001`, password `1234`. Pick a business type and fill details.
   - On your phone open `https://YOURSITE/nfc/?id=nh10001`. For a restaurant, place an order and watch it appear (with a beep) in the shop panel.
7. **Domain**
   - Buy a domain (for example nfchubb.in). Netlify > Domain management > Add a domain, then follow the DNS steps at your registrar.
8. **Program the cards**
   - NFC: in the free "NFC Tools" app, Write > Add a record > URL > `https://YOURDOMAIN/nfc/?id=nh10001` > Write.
   - QR: use the QR button in the admin or retailer panel and print it on the card.

## Fixing a database permission error during login

If an existing Supabase database reports `permission denied for table cards`, run `supabase-permissions.sql` once in the SQL Editor for the project the site already uses. Do not rerun `supabase.sql` on an existing database. The repair gives the backend access without changing existing data or turning off row-level security. Retry login after the SQL succeeds.

## Passwords
- Admin: ADMIN_PASSWORD in Netlify. Change it there any time.
- Retailer: you set it when adding them. "Reset retailer password" sets it back to 1234.
- Shop: starts as 1234. The shop owner changes it in their panel. First thing to tell them.

## Moving to another account later
Keep the code in GitHub. To move, create a new Netlify site from the same repository, run `supabase.sql` in a new Supabase project, and add the environment variables again.

## Known limits (be aware)
- Customer orders and AI reviews are public endpoints. AI reviews use your free Gemini key.
- The admin panel loads up to 10,000 cards at once. For more, ask for pagination.
- Logos are stored as small images inside the database (about 20 KB each).

## Admin login and QR links (final notes)
- Log in with ID `ADMIN` and the password you saved as ADMIN_PASSWORD in Netlify. The password is never inside the code or on the page.
- QR codes use your site's own address automatically. Open the address in a browser first. If it loads, the QR will load. After you change or connect a domain, download the QR again and rewrite the NFC cards with the new address.
- New shop cards start with password 1234, but the shop is forced to choose its own password at first login.
- Do not deploy the single demo index.html. Deploy this whole project, otherwise QR links will say "Page not found".


## Latest changes
- **Login ID for shop owners** = the card ID shown in the admin/retailer list (like `NH10001`). Typing `nh10001`, `NH-10001` or just `10001` all work. Each card row has a **Copy login** button (ID + password + link).
- **Admin only:** add cards with **Give**, remove with **Remove** (newest empty cards of a retailer) or the **Remove** button on a single card. Removed cards are switched off and hidden, no data is deleted. Retailers and shops never see these buttons and the server refuses them.
- **Menu / price list PDF:** in the editor, upload a PDF and its items and prices are read into the list (text PDFs only, not photos or scans). Check the list afterwards. Restaurant pages keep the cart and order button.
- **Shop photo** (top banner) can be uploaded above the logo.
