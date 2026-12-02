# MyFund

An installable pocket-money ledger for teens, with optional read-only family sharing. [Open MyFund](https://myfundapp.vercel.app).

## Run
Serve the static app with `python3 -m http.server 8000 --directory public`. Open localhost:8000. The demo uses sample data held in memory. No build or dependencies are required.

## Self-host
Create a Supabase project with email/password authentication. Apply db/schema.sql to a fresh database. Set the Auth Site URL and allowed redirects to the deployment origin. Set the project URL and browser publishable key in public/config.js and update the connect-src origin in vercel.json. The hosted app allows immediate signup without verifying email ownership. To match it, disable Confirm email in Supabase Auth. If you enable confirmations on your own deployment, configure a production SMTP sender. Deploy public/ on an HTTPS host. Never place privileged database keys in the frontend.

Amounts use integer USD cents. Entries are append-only and store signed allocations in a single atomic record. Correct a mistake with a reversing entry. Goals reflect their associated account balance. Single-use family codes expire after 24 hours. Either side can disconnect. Supabase enforces access independently of the interface. The service worker caches only public app files. Online access is required for live ledgers.

## License
MIT.
