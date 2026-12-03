# Deploying Palli

The existing Vercel school project is connected to gowthamaidata/School on main. The public alias is https://school-sepia-eight.vercel.app. vercel.json requests the Mumbai function region. The function region alone does not determine database, email, logging or backup residency.

1. Record the current production Git SHA and Vercel deployment ID. Keep a rollback branch.
2. Use a separate development branch and npm ci with the lockfile. Run npm test, npm run typecheck, npm run lint and npm run build. Exercise the demo on desktop and phone viewports.
3. Keep the public project in demo mode. Configure private database mode only in its separate school deployment.
4. Fast-forward the production branch. Confirm Vercel reports READY for that SHA, then check the public alias, sign-in screen and at least one role journey.
5. If a release fails after promotion, redeploy the previous known-good deployment or create a normal revert commit. Application rollback and restoring a database are separate operations. A Git deployment never applies SQL automatically.

Review hosting terms, data location and usage before commercial use. Current vendor estimates and pilot gaps are in [the product review](PRODUCT_REVIEW.md).
