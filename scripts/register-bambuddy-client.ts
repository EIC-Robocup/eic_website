/**
 * Register Bambuddy as an OAuth app of the Supabase project, for single sign on
 * (docs/setup-bambuddy-sso.md). Run it once, after turning on the OAuth server:
 *
 *   node scripts/register-bambuddy-client.ts                         for https://bambu-farm.eicchula.club
 *   node scripts/register-bambuddy-client.ts https://farm.example.org for another Bambuddy address
 *
 * Reads SUPABASE_URL and SUPABASE_SECRET_KEY from .env or the environment. Prints the client
 * id (BAMBUDDY_OAUTH_CLIENT_ID on Vercel) and the client secret, which Supabase shows only
 * this once: paste it into Bambuddy and nowhere else. When an app with this redirect URI
 * exists already, it prints that app's id and changes nothing.
 *
 * The app is confidential with client_secret_post, because Bambuddy sends its secret in the
 * form body (Supabase's default for confidential apps, client_secret_basic, would fail).
 */
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';

const CALLBACK_PATH = '/api/v1/auth/oidc/callback';

const root = resolve(import.meta.dirname, '..');
if (existsSync(join(root, '.env'))) process.loadEnvFile(join(root, '.env'));

const supabaseUrl = process.env.SUPABASE_URL?.trim();
const secretKey = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)?.trim();
if (!supabaseUrl || !secretKey) {
	console.error('Set SUPABASE_URL and SUPABASE_SECRET_KEY (in .env or the environment) to the production project.');
	process.exit(1);
}

let farm: URL;
try {
	farm = new URL(process.argv[2] ?? 'https://bambu-farm.eicchula.club');
} catch {
	console.error(`Not a URL: ${process.argv[2]}`);
	process.exit(1);
}
if (farm.protocol !== 'https:' || farm.pathname !== '/' || farm.search || farm.username) {
	console.error('Give Bambuddy’s address as https://host only, with no path: Bambuddy runs at the root of its host.');
	process.exit(1);
}
const redirectUri = `${farm.origin}${CALLBACK_PATH}`;

const supabase = createClient(supabaseUrl, secretKey, {
	auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
});

const { data: list, error: listError } = await supabase.auth.admin.oauth.listClients({ perPage: 1000 });
if (listError) {
	console.error(`Could not list the OAuth apps: ${listError.message}`);
	console.error('Is the OAuth server on (Authentication > OAuth Server in the Supabase Dashboard)?');
	process.exit(1);
}
const existing = list.clients.find((client) => client.redirect_uris.includes(redirectUri));
if (existing) {
	console.log(`An OAuth app for ${redirectUri} exists already: ${existing.client_name}.`);
	console.log(`Client id: ${existing.client_id}`);
	console.log(`Token endpoint auth method: ${existing.token_endpoint_auth_method} (Bambuddy needs client_secret_post)`);
	console.log('Nothing changed. Lost the secret? Regenerate it in Authentication > OAuth Apps.');
	process.exit(0);
}

const { data: created, error } = await supabase.auth.admin.oauth.createClient({
	client_name: 'Bambuddy',
	redirect_uris: [redirectUri],
	token_endpoint_auth_method: 'client_secret_post'
});
if (error || !created) {
	console.error(`Could not register Bambuddy: ${error?.message ?? 'no answer'}`);
	process.exit(1);
}

console.log(`Registered ${created.client_name} (${created.client_type}, ${created.token_endpoint_auth_method}).`);
console.log(`Redirect URI:  ${redirectUri}`);
console.log(`Client id:     ${created.client_id}`);
console.log(`Client secret: ${created.client_secret ?? '(none returned: regenerate it in Authentication > OAuth Apps)'}`);
console.log('');
console.log('Client id: Vercel BAMBUDDY_OAUTH_CLIENT_ID and Bambuddy. Client secret: Bambuddy only.');
console.log('Supabase shows the secret only once.');
