# Social OAuth setup

Homyz supports Google, Facebook, and Apple through NextAuth. The login and registration pages always show all three options. A provider can only start after its server-only credentials are configured; otherwise the form gives the user a clear phone/email fallback.

## Required environment variables

Set the values in the deployment secret store (or `.env.local` for local development), never in a `NEXT_PUBLIC_` variable:

| Provider | Required values | Callback URL |
| --- | --- | --- |
| Google | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | `<APP_URL>/api/auth/callback/google` |
| Facebook | `FACEBOOK_CLIENT_ID`, `FACEBOOK_CLIENT_SECRET` | `<APP_URL>/api/auth/callback/facebook` |
| Apple | `APPLE_CLIENT_ID`, `APPLE_CLIENT_SECRET` | `<APP_URL>/api/auth/callback/apple` |

For local development with the checked-in example origin, each callback is `http://localhost:3000/api/auth/callback/<provider>`. Production must use the HTTPS production origin in both `APP_URL` and `NEXTAUTH_URL`, and that exact HTTPS callback must be registered at the provider. Do not use a raw IP address for a production Apple callback.

`NEXTAUTH_SECRET` must be a stable high-entropy deployment secret. Generate it with `openssl rand -base64 32` and rotate it only with a planned session invalidation.

## Provider-console configuration

- Google: create an OAuth **Web application** client, add the exact authorised redirect URI, and configure the consent screen for the production domain.
- Facebook: create a Facebook Login web app, add the exact **Valid OAuth Redirect URI**, and request the `email` permission. Homyz still supports a Facebook identity that does not return an email by requiring the user to verify an email while finishing signup.
- Apple: configure the Service ID as `APPLE_CLIENT_ID`, register the HTTPS return URL and domain, and generate `APPLE_CLIENT_SECRET` as the Apple ES256 client-secret JWT. Its `iss` is the Apple Team ID, `sub` is the Service ID, and its key ID identifies the Apple signing key. Rotate this JWT before its Apple expiry (at most six months). Configure Apple Private Email Relay for the sender domain used by Homyz email; do not disable relay addresses.

## Account safety and completion

The first successful social callback does not create a new Homyz user automatically. Homyz creates the user only after the signed finish-signup flow validates required profile fields and accepts the terms. This prevents orphan records from cancelled onboarding.

- A previously linked provider identity signs into its existing Homyz user directly.
- An existing manual account is auto-linked only when both the provider email and the Homyz email are verified.
- Otherwise the user must prove ownership with their Homyz password or an email OTP before linking. This protects manual accounts from email-claim takeover.
- The database unique constraints on `User.email` and `(Account.provider, Account.providerAccountId)` prevent duplicate users and provider identities.
- Apple relay addresses are treated as normal verified provider emails. Facebook accounts with no email are routed to profile completion, where a verified Homyz email is required.

Callback URLs are validated as local paths before redirecting. New, linked, incomplete, guest, host, and admin users retain their existing authorization and routing rules.

## Verification before release

Use non-production test accounts and test each provider separately for: new registration, existing login, cancelled consent, denied permissions, duplicate-email linking, refresh/session persistence, logout, protected-page access, and mobile layout. Do not create test users in production.
