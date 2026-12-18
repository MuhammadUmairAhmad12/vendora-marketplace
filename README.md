# VENDORA - Shop Smart. Sell More.
Multi-vendor marketplace (MERN + MongoDB Atlas) for Advanced Database Systems.

## Run locally
1. Put your Atlas string in `server/.env` (MONGO_URI).
2. `npm run seed`  (demo data + 45 historical orders for charts)
3. `npm run dev`   (client http://localhost:5173, API http://localhost:5000)

## Demo logins (after seed)
- Admin: admin@vendora.com / Admin@123
- Seller: seller1@vendora.com (also seller2, seller3) / Password@123
- Customer: customer1@vendora.com (also customer2, customer3) / Password@123

## ADBMS scripts (server folder)
- `npm run validators` : MongoDB collection-level $jsonSchema validation (collMod)
- `npm run explain`    : index vs collection scan comparison with explain("executionStats")

## Deploy (Render, single service)
- Build command: `npm run build`   Start command: `npm start`
- Env vars: NODE_ENV=production, MONGO_URI, JWT_SECRET, CLIENT_URL (your Render URL)
- Atlas > Network Access: allow 0.0.0.0/0 for the hosted server.
- Uploaded images are stored on local disk (ephemeral on Render free). Swap to Cloudinary for permanent storage.
