# Private support worker

Run node build.mjs and node test.mjs here with Node 24. GitHub Actions tests this source on every push. The public Pages deployment only serves frontend/index.html. Private deployment is a separate release, using authenticated hosting and D1 binding DB. Keep runtime configuration, personal data and site identifiers outside this repository.

The hosted worker receives a platform-verified user ID and scopes every database operation to it. Do not expose this code behind an untrusted identity header. Apply drizzle/0001_tasks.sql once. The Worker entry point is dist/server/index.js. This service runs independently of the local FastAPI desk.

A small English multinomial Naive Bayes classifier trains on 40 fictional messages. The suggested text is a category template. Sensitive keyword matches require a manual draft. Ambiguous messages get a clarification template. Test cases are smoke checks, not a measured production accuracy rate. No mailbox access, automatic sending or external AI requests. Only paste anonymized inquiries. Records persist in the managed database. The queue displays up to 100 records with pending decisions first. No automatic retention cutoff or verified backup yet.
