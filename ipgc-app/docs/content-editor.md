# Delegated content editor (increment 1)

Route: /admin/content. Existing /admin and /admin/workshops are unchanged.
This increment edits homepage introduction and About, Photography and Welfare title/introduction fields only. Navigation, brand assets, workshop publishing, magazine, gallery, registration, scoring and judging remain unchanged. Workshop engine continues using its existing authorised APIs. No delegated workshop permission is implied.

## Test environment and release
- Use a separate disposable Supabase database with the ipgc schema and Auth, not the shared production Pujo Quest project. Apply db/content-editor.sql there first, after reviewing the migration. No production SQL or account provisioning has been executed.
- Create existing Auth users individually, then insert their UUIDs into ipgc.content_editors with role owner or editor. Do not add editors to ipgc.admin_users or its allowlist. Remove access immediately by setting enabled=false. Owner privileges here do not replace the existing administrator role.
- Configure SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, IPGC_CONTENT_ALLOWED_EMAILS (comma-separated approved emails), IPGC_CMS_ENABLED=true and, for an isolated Vercel preview only, IPGC_CMS_ISOLATED_TEST=true. Never set the isolated-test flag against the production database. Use the existing server-side OPENAI_API_KEY and optional IPGC_AI_MODEL for AI drafting. Never expose a service key. Manual editing works without AI.
- The default deployment is disabled. No credentials or user IDs are committed. The public pages keep existing copy when no override is available. Build with the feature flag set for dynamic content reads.
- Editor logs in by email OTP, selects page and field, requests replacement text, reviews and explicitly confirms. Writes use only scoped RPCs; the database validates membership, field, length and optimistic version. Owner history includes actor UUID and can restore an earlier value or original text; rollback creates a new version.
- Browser UI confirmation is not an extra security permission; an authorised editor can also publish directly via the scoped database RPC. No arbitrary SQL, source code or HTML is accepted. Content is escaped by React.
- Test: from ipgc-app install existing dependencies with the project's package manager, then install @electric-sql/pglite@0.3.14 locally (without saving) and run node --test tests/content-db.test.mjs. Run npm run typecheck and npm run build. Test uses an isolated embedded Postgres, with mock Supabase roles and auth.uid.
- Before activation: real Supabase OTP, role isolation against *all existing* IPGC RPCs, RLS/advisor results, production-like AI requests, actual preview rendering and rollback, stale drafts and revoked access. Production migration and release require owner approval.

## Personal ChatGPT Plus integration
The website assistant is independent of ChatGPT Plus and uses the existing separately billed OpenAI API. Direct ChatGPT actions require a supported authenticated tool integration (e.g. an MCP endpoint with per-client OAuth). This increment does not expose an MCP endpoint or issue tokens to ChatGPT. Personal plugin creation alone does not establish cross-account installation: the available direct share operation is scoped to an active workspace. A real second personal Plus account must verify installation/authentication before it is offered to the client. Do not share owner credentials or an unauthenticated publishing endpoint.

Future increments: delegated workshop publishing using the existing workshop engine's permissions and audit, media/magazine/other page fields, and authenticated ChatGPT integration. No new judging engine or database project is implied for production.
