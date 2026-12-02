# Bambuddy single sign on

Members sign in to Bambuddy (https://bambu-farm.eicchula.club) with their EIC Chula account.
Supabase's OAuth server (in beta) is the identity provider, and this site's
`/admin/oauth/authorize` is its authorization page.

How a sign in goes:

1. Bambuddy sends the browser to Supabase, which sends it on to
   `https://eicchula.club/admin/oauth/authorize?authorization_id=...`.
2. Not signed in to eicchula.club: the page sends them to sign in, then back.
3. Their entry on the People page has a role that includes Bambuddy (Member, Editor and Owner do):
   the page approves without a consent screen and sends them back to Bambuddy. Anyone else
   gets a page that says why. Refusals never go back to Bambuddy, because with Bambuddy's
   Autologin on that would loop.
4. Supabase issues Bambuddy's ID token. Approving is a plain Supabase Auth call that anyone with
   a Supabase session could make without our page, so a Supabase hook
   (`public.custom_access_token_hook`, from the migration `oauth_token_hook`) refuses Bambuddy's
   tokens for anyone the People page doesn't give Bambuddy. Site sign ins are not affected.
5. Bambuddy creates or finds the user and runs its own session from then on.

Bambuddy sign in goes by the People page only. Owners who are only in `ADMIN_EMAILS`, and
editors still on the old editors list, need an entry with their email and a role first.

The flow only works on production: Supabase sends every request to the Site URL. Vercel
previews can't run it.

## Before you start

- **Bambuddy's own login is on** and its first-run setup is done. With authentication off,
  anyone on the internet can use the farm and create the first admin.
- **Bambuddy's data folder (`/app/data`) is on a persistent volume and backed up.** It holds
  `.jwt_secret` and `.mfa_encryption_key`. Do **not** set new `JWT_SECRET_KEY` or
  `MFA_ENCRYPTION_KEY` values: a new MFA key makes every saved 2FA secret unreadable, and a new
  JWT key signs everyone out.
- **Supabase:** Confirm email is on ([setup-supabase.md](setup-supabase.md), 5.6), and Vercel
  has `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` (not only the legacy keys).
- **The `oauth_token_hook` migration has run** on production (it ships with this code). Check in
  Supabase → Database → Functions that `custom_access_token_hook` and `can_use_bambuddy` exist.
- A test member (email and Member role on the People page) and a throwaway email address that
  is on no People entry.
- Pick a quiet hour and keep Supabase → Authentication → Hooks open in a tab.

## 1. Signing keys: move to ES256

ID tokens need an asymmetric key. Supabase → Project Settings → **JWT Keys**:

1. **Migrate JWT secret.** This keeps the current secret and adds a standby key. Check that the
   standby key is **ECC (P-256)**, which signs with ES256.
2. Wait about 5 minutes (Supabase throttles key changes), then **Rotate keys**.

Nobody is signed out: tokens signed with the old secret stay valid until they expire. Don't
revoke the old secret now. From here on the site checks session tokens itself instead of asking
Supabase, so a signed out session's token stays usable until it expires (at most an hour).

## 2. Turn on the OAuth server

Supabase → Authentication → **OAuth Server**:

- Enable it.
- **Authorization Path:** `/admin/oauth/authorize`
- **Dynamic client registration:** off.

The Site URL (Authentication → URL Configuration) stays `https://eicchula.club`.

## 3. Register Bambuddy

Supabase → Authentication → **OAuth Apps** → **Add a new client**:

- **Name:** Bambuddy
- **Redirect URI**, exactly: `https://bambu-farm.eicchula.club/api/v1/auth/oidc/callback`
- **Client type:** Confidential
- **Token endpoint authentication method:** `client_secret_post`. Bambuddy sends its secret in
  the form body, so the default (`client_secret_basic`) fails at sign in.

Copy the client id and the client secret. Supabase shows the secret only once; it goes into
Bambuddy and nowhere else.

Or from a laptop, with the production `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in `.env`:

```bash
node scripts/register-bambuddy-client.ts
```

It prints the client id, the secret, the client type and the auth method. Check they read
`confidential` and `client_secret_post`. If the app was added in the Dashboard with the default
method, run it too: it switches that app to `client_secret_post` and keeps its id and secret.
Supabase → Logs → Auth showing `client is registered for 'client_secret_basic'` on `/oauth/token`
means exactly this.

## 4. Tell the site the client id

Vercel → Settings → Environment Variables: `BAMBUDDY_OAUTH_CLIENT_ID` = the client id
(Production). Redeploy.

Check: signed in as a member, open
`https://eicchula.club/admin/oauth/authorize?authorization_id=test`. It should say "This sign in
request has expired". "Bambuddy sign in is not set up" means the variable or the deploy is
missing.

## 5. Turn on the token hook

Supabase → Authentication → **Hooks** → **Add hook** → **Customize Access Token**:

- Type: Postgres
- Schema `public`, function `custom_access_token_hook`
- Enable it.

The hook runs for every sign in, so sign out of eicchula.club and sign in again straight away.
If that fails, disable the hook (Bambuddy is not using it yet) and check the function exists.

## 6. Bambuddy settings

Signed in to Bambuddy as an admin:

1. **Settings → Network → External URL:** `https://bambu-farm.eicchula.club`. Bambuddy builds its
   redirect URI from it.
2. Create a group **Members** with what members may do (print, queue, upload, view cameras; no
   settings, user management or API keys). The farm manager decides the details.
3. **Settings → Authentication → OIDC Providers → Add Provider:**

   | Field | Value |
   | --- | --- |
   | Display Name | EIC Chula |
   | Issuer URL | `https://<ref>.supabase.co/auth/v1` (your project URL plus `/auth/v1`) |
   | Client ID / Client Secret | from step 3 |
   | Scopes | `openid email profile` |
   | Email Claim | `email` |
   | Require email verified | on |
   | Default Group | Members |
   | Auto-create users | **off for now**, on after the negative test in step 7 |
   | Auto-link existing accounts | off. Members share one local account today, and auto-link would hand it to whoever signs in first with its email. |
   | Group Claim / Group Mapping | empty (Supabase ID tokens have no groups) |
   | Autologin | off for now |
   | Enabled | on |

4. **Session Policy:** custom, 12 hours. Membership is checked again at every Bambuddy sign in.

## 7. Test

1. **Discovery:** `https://<ref>.supabase.co/auth/v1/.well-known/openid-configuration` shows
   `"issuer": "https://<ref>.supabase.co/auth/v1"` and lists `ES256`.
2. **Negative test (do not skip).** A non-member who approves Bambuddy by calling Supabase
   directly must fail at the token exchange. Bambuddy forgets a sign in after 10 minutes, so
   do steps 2 to 4 within that.
   1. Get a session for the throwaway address (publishable key from Supabase → Project Settings →
      API Keys):

      ```bash
      SB=https://<ref>.supabase.co/auth/v1; KEY=sb_publishable_...; MAIL=throwaway@example.com
      curl -s "$SB/otp" -H "apikey: $KEY" -H 'content-type: application/json' \
        -d "{\"email\":\"$MAIL\",\"create_user\":true}"
      # the email has a 6 digit code
      curl -s "$SB/verify" -H "apikey: $KEY" -H 'content-type: application/json' \
        -d "{\"type\":\"email\",\"email\":\"$MAIL\",\"token\":\"123456\"}"
      # copy access_token from the answer
      ```

   2. In a private window, open Bambuddy and choose **EIC Chula**. You land on the eicchula.club
      sign in page. Don't sign in. From the address bar, copy the id after
      `authorization_id%3D`.
   3. Approve with the throwaway session and call Bambuddy's callback. Type only the id: the
      snippet takes the `redirect_url` from Supabase's answer (the first answer when Supabase
      skips consent because this user approved Bambuddy before) and turns its `\u0026` into `&`.

      ```bash
      TOKEN=...; ID=...
      R=$(curl -s "$SB/oauth/authorizations/$ID" -H "apikey: $KEY" -H "Authorization: Bearer $TOKEN")
      case "$R" in *redirect_url*) ;; *) R=$(curl -s -X POST "$SB/oauth/authorizations/$ID/consent" \
        -H "apikey: $KEY" -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
        -d '{"action":"approve"}') ;; esac
      URL=$(printf '%s' "$R" | sed -E 's/.*"redirect_url":"([^"]*)".*/\1/; s/\\u0026/\&/g')
      echo "$URL"
      curl -si "$URL" | grep -i -E '^(HTTP|location)'
      ```

   4. The last line must show `HTTP/2 302` and a `location` ending in
      `?oidc_error=token_exchange_...`. Supabase → Logs → Auth shows the hook's 403 ("Bambuddy is
      for EIC members."). Only that 403 makes it a pass: `invalid authentication method` in the
      log means the token request never reached the hook (step 3's auth method), so fix it and
      repeat the test. If `echo` printed Supabase's error instead of a URL, the id is wrong or
      more than 10 minutes old: start again from step 2. A `401` with `Authentication required`
      comes from Bambuddy before its callback runs: check the URL `echo` printed.

   If it shows `oidc_error=no_linked_account`, or anything else, the hook did not stop the
   token: keep Auto-create users off and find out why before going on. Repeat it with the test
   member's address while their role is removed on the People page: that must fail too. Give
   the role back, and delete the throwaway user (Authentication → Users).
3. Passed: turn **Auto-create users** on.
4. **Member:** in a private window, Bambuddy → **EIC Chula** → sign in as the test member. You
   are back in Bambuddy, and the new user is in Members. A second sign in goes straight through.
5. **No access:** remove the test member's role on the People page, then sign in to Bambuddy
   again: eicchula.club says "Bambuddy is for EIC members", with no loop. Give the role back.
6. Turn **Autologin** on. Bambuddy's login page now goes straight to EIC Chula.
7. Make an owner a Bambuddy admin: they sign in with EIC Chula once, then the local admin moves
   that new user to Administrators. Signed in that way, the owner turns on **Disable local
   username/password login** (Bambuddy only allows it from an account linked to SSO). Keep the
   local admin account for break glass.

## Day to day

- **New member:** add their email and the Member role on the People page. Their first Bambuddy
  sign in creates their account.
- **Offboarding:** remove their role on the People page (new Bambuddy sign ins are refused at
  once), then deactivate their user in Bambuddy, which ends their current session (it would
  otherwise last up to 12 hours). Deactivate rather than delete, so their prints stay credited.
- **Don't delete a member's Supabase user.** Bambuddy links accounts by Supabase user id. If
  someone comes back with a new Supabase user, delete their old Bambuddy user first.
- **Shared computers:** signing out of Bambuddy is not enough while the eicchula.club session
  lasts; Autologin signs the same person straight back in. Sign out in the eicchula.club admin
  too.
- Members sign in to Bambuddy only through EIC Chula; they have no Bambuddy password.

## Break glass

When SSO is broken and you can't get in:

1. Restart Bambuddy with the environment variable `BAMBUDDY_LOCAL_LOGIN=true`.
2. Open `https://bambu-farm.eicchula.club/login?fallback=local` (it skips Autologin) and sign in
   with the local admin.
3. Fix the provider or turn Autologin off. Remove `BAMBUDDY_LOCAL_LOGIN` and restart afterwards.

## Rollback

In this order, so nobody gets in without the checks at any point:

1. Bambuddy: untick **Enabled** on the EIC Chula provider (break glass first if you are locked
   out).
2. Supabase → Authentication → OAuth Server: turn it off.
3. Only then Supabase → Authentication → Hooks: disable the Customize Access Token hook.
4. Optional: remove `BAMBUDDY_OAUTH_CLIENT_ID` on Vercel and redeploy.
