# Backend release checks

Use Node 22 and run npm ci --ignore-scripts, npm test and npm audit --omit=dev in functions. Tests stub identity and upstream calls. They do not prove deployed identity, model availability or retention.

Keep the guest release offline. The previous Gemini 2.0 Flash Lite model retired on 1 June 2026 according to [Google Cloud](https://docs.cloud.google.com/gemini/platform/models/model-versions). Leave VOICE_VERTEX_MODEL unset until regional availability in europe-west1, consent, retention, accuracy, filtering, cost limits and fallback have been tested in staging. With no model configured the three Vertex routes return 503 with empty results before requesting credentials. Independently verify caption provider availability and terms with synthetic fixtures before enabling that route. Never put service secrets in the client.

Before deployment inventory the live project, generation, region, codebase, IAM and backups. Compare every existing export including legacy functions outside this tree. Use an isolated staging project with synthetic data. Verify both client generations, deletion, signed-out denial, revocation and rollback. Keep the scheduled log cleanup separate until its scope and backup restore have been proven. The local fixtures do not exercise any database mutation.

Use an explicit project and a single reviewed function selector per change. Keep existing first generation handlers on v1. Do not deploy all functions, enable billing, delete missing exports or overwrite the separate legacy password handler. Confirm IAM, logs, revision and client behavior after each scoped change.
