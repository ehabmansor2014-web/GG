# Marketplace Demo (Game Accounts) — Backend + Frontend

This is an educational demo: a simple marketplace for game accounts with a frontend (static) and a Node.js backend (Express + lowdb JSON file storage).

Important: This is for learning only. Selling accounts may violate game/platform Terms of Service. No payments are processed here.

 Quick start (Windows PowerShell):
 
 1. Install dependencies
 
 ```powershell
 cd "c:\Users\gorgm\OneDrive\Desktop\html cours"
 npm install
 ```
 
 2. Run server (dev)
 
 ```powershell
 npm run dev
 ```
 
 3. Open the site
 
 Open `http://localhost:3000` in your browser.
 
Admin panel
- Open the admin panel at: `http://localhost:3000/admin.html`
- Log in with the admin account to manage users, adjust balances, promote/demote admins, and remove listings.

What is included
- `index.html`, `styles.css`, `app.js`: frontend demo (calls the API when integrated).
- `server.js`: Express server with API endpoints (auth, listings, checkout, admin) using `lowdb` (stores data in `data.json`).
- `package.json`: dependencies and scripts.

Auth & balances
- Register: `POST /api/auth/register` { username, password } -> returns token
- Login: `POST /api/auth/login` { username, password } -> returns token + user
- Balance: `POST /api/users/balance` { amount } (requires Authorization: Bearer <token>)

API notes
- Listings: `GET /api/listings`, `POST /api/listings` (auth), `DELETE /api/listings/:id` (owner or admin)
- Checkout: `POST /api/checkout` { listingIds: [1,2] } (auth) - deducts user's balance (mock)
- Admin: `GET /api/admin/users` and `GET /api/admin/listings` (admin only)

Security & production notes
- This demo uses `lowdb` (JSON file) for ease of local testing. For production replace it with a real DB (Postgres/MySQL).
- JWT secret is `process.env.JWT_SECRET` — change it for any real deployment and use secure cookie/session strategies.
- Use input validation, rate-limiting, HTTPS, and hardened authentication for production.

Next steps you can ask me to implement
- Integrate frontend to call the API (login flow, show balance, create listings, checkout).
- Add admin panel UI (protected) to manage users/listings.
- Swap SQLite for PostgreSQL/MySQL and add migrations.
