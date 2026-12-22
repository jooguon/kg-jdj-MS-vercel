#!/usr/bin/env node
// Prints one Secret Manager secret of project kg-jdj-deploy to stdout, for piping into an env var.
// Never run it bare in a terminal you share; use it as: OPENAI_API_KEY="$(node read-secret.mjs OPENAI_API_KEY)"
// Needs GOOGLE_APPLICATION_CREDENTIALS (the service-account key in secret-key/).
import { applicationDefault } from "firebase-admin/app";

const name = process.argv[2];
if (!name) { console.error("usage: read-secret.mjs <SECRET_NAME>"); process.exit(2); }
const { access_token } = await applicationDefault().getAccessToken();
const res = await fetch(`https://secretmanager.googleapis.com/v1/projects/kg-jdj-deploy/secrets/${name}/versions/latest:access`, { headers: { authorization: `Bearer ${access_token}` } });
if (!res.ok) { console.error(`Secret Manager answered ${res.status}: ${(await res.text()).slice(0, 200)}`); process.exit(1); }
process.stdout.write(Buffer.from((await res.json()).payload.data, "base64").toString("utf8").trim());
