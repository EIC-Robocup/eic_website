<!--
	The dashboard for roles that can't edit the site (members): Bambuddy, the club's print farm,
	when their role has bambuddy.use. Roles with content permissions get the full dashboard.

	<MemberDashboard name={data.account.name} role={data.account.role.name} bambuddy={data.bambuddy} />
-->
<script lang="ts">
	import PrinterIcon from '@lucide/svelte/icons/printer';
	import AdminButton from './AdminButton.svelte';
	import PageHeader from './PageHeader.svelte';
	import Panel from './Panel.svelte';

	type Props = {
		name: string | null;
		role: string;
		/**
		 * allowed: the role has bambuddy.use. ready: the farm's address is usable (BAMBUDDY_URL is
		 * unset or an https:// link).
		 */
		bambuddy: { allowed: boolean; ready: boolean };
	};

	let { name, role, bambuddy }: Props = $props();

	const firstName = $derived(name?.trim().split(/\s+/)[0] ?? '');
</script>

<PageHeader
	breadcrumb={[{ label: 'Site' }]}
	title={firstName ? `Hi, ${firstName}` : 'Dashboard'}
	description="You are signed in with the {role} role."
/>

{#if !bambuddy.allowed}
	<p class="m-0 max-w-[640px] text-sm leading-[22px] text-ink-muted">Your role has no tools in the admin yet.</p>
{:else}
<Panel title="Print farm" padding="sm" class="max-w-[640px]">
	<div class="flex flex-wrap items-center gap-4">
		<span
			class="flex size-11 shrink-0 items-center justify-center rounded-sm border border-line bg-surface-100 text-ink-muted"
			aria-hidden="true"
		>
			<PrinterIcon class="size-5" />
		</span>
		<div class="flex min-w-0 flex-[1_1_240px] flex-col gap-0.5">
			<h3 class="m-0 text-sm leading-5 font-semibold text-ink">Bambuddy</h3>
			<p class="m-0 text-[13px] leading-5 text-ink-muted">
				{bambuddy.ready
					? 'Upload files, queue prints and watch the printers.'
					: 'The print farm’s address on this site is not a valid https:// link. Ask whoever runs the site on Vercel to fix BAMBUDDY_URL.'}
			</p>
		</div>
		{#if bambuddy.ready}
			<AdminButton href="/admin/bambuddy" data-sveltekit-reload>Open Bambuddy</AdminButton>
		{/if}
	</div>
</Panel>
{/if}
