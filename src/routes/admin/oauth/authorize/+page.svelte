<!--
	Bambuddy single sign on, when it can't go ahead: why, and what to do. The load redirects in
	every other case (to sign in, or back to Bambuddy).
-->
<script lang="ts">
	import AdminButton from '#lib/components/admin/AdminButton.svelte';
	import AuthCard from '#lib/components/admin/AuthCard.svelte';
	import type { PageProps } from './$types';

	const { data }: PageProps = $props();

	const who = $derived(data.email ?? 'This account');

	const text = $derived.by((): { title: string; description: string } => {
		switch (data.notice) {
			case 'refused':
				return data.hasAccount
					? {
							title: 'Bambuddy is for EIC members',
							description: 'Your role on eicchula.club doesn’t include Bambuddy. Ask an editor to give you the Member role on the People page.'
						}
					: {
							title: 'Bambuddy is for EIC members',
							description: `${who} has no access to EIC Chula. Ask an editor to add the email you sign in with to your entry on the People page.`
						};
			case 'no-entry':
				return {
					title: 'Add yourself to the People page',
					description: `Bambuddy sign in goes by the People page, and ${who} isn’t on it with a role that includes Bambuddy. Add this email and your role to your entry, then open Bambuddy again.`
				};
			case 'not-set-up':
				return {
					title: 'Bambuddy sign in is not set up',
					description: 'This site can’t sign you in to Bambuddy yet. Ask whoever runs the site to finish the Bambuddy single sign on setup.'
				};
			case 'expired':
				return { title: 'This sign in request has expired', description: 'Open Bambuddy again.' };
			case 'wrong-client':
				return {
					title: 'This sign in is not for Bambuddy',
					description: 'EIC Chula sign in here only works for Bambuddy. If you came from Bambuddy, ask whoever runs the site to check its Bambuddy settings.'
				};
			case 'loop':
				return {
					title: 'Bambuddy keeps asking you to sign in',
					description: 'You were sent here many times in a row, so we stopped. Wait two minutes, then open Bambuddy again. If it happens again, tell whoever runs Bambuddy.'
				};
			case 'dev-session':
				return {
					title: 'No Supabase session',
					description: 'DEV_AUTH_EMAIL signs you in without Supabase, but approving a Bambuddy sign in needs a real Supabase session. Unset DEV_AUTH_EMAIL and sign in to try it.'
				};
			default:
				return { title: 'Something went wrong', description: 'We could not check your access just now. Try again in a minute.' };
		}
	});

	/** Starting over from Bambuddy fixes these. */
	const offerBambuddy = $derived(['expired', 'loop', 'unavailable'].includes(data.notice) && data.bambuddyUrl);
	/** Signing in with another account fixes these. */
	const offerSignOut = $derived(data.notice === 'refused' || data.notice === 'no-entry');
</script>

<svelte:head>
	<title>Bambuddy sign in · EIC Admin</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<AuthCard title={text.title} description={text.description}>
	<div class="flex flex-wrap gap-2.5">
		{#if offerBambuddy && data.bambuddyUrl}
			<AdminButton href={data.bambuddyUrl}>Open Bambuddy</AdminButton>
		{/if}
		{#if data.hasAccount}
			<AdminButton variant="outline" href="/admin">Back to the dashboard</AdminButton>
		{/if}
		{#if offerSignOut}
			<form method="POST" action="/admin/logout">
				<AdminButton type="submit" variant="outline">Sign out</AdminButton>
			</form>
		{/if}
	</div>

	{#snippet footer()}
		{#if data.email}Signed in as {data.email}.{:else}Bambuddy sign in with EIC Chula.{/if}
	{/snippet}
</AuthCard>
