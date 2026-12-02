<!--
	The dashboard for members: they can open Bambuddy, the club's print farm, and nothing else
	in the admin yet. Editors and owners get the full dashboard instead.

	<MemberDashboard name={data.account.name} bambuddy={data.bambuddy} />
-->
<script lang="ts">
	import PrinterIcon from '@lucide/svelte/icons/printer';
	import AdminButton from './AdminButton.svelte';
	import PageHeader from './PageHeader.svelte';
	import Panel from './Panel.svelte';

	type Props = {
		name: string | null;
		/** Whether the print farm's address is usable (BAMBUDDY_URL is unset or an https:// link). */
		bambuddy: boolean;
	};

	let { name, bambuddy }: Props = $props();

	const firstName = $derived(name?.trim().split(/\s+/)[0] ?? '');
</script>

<PageHeader
	breadcrumb={[{ label: 'Club' }]}
	title={firstName ? `Hi, ${firstName}` : 'Dashboard'}
	description="You are signed in as an EIC member."
/>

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
				{bambuddy
					? 'Upload files, queue prints and watch the printers.'
					: 'The print farm’s address on this site is not a valid https:// link. Ask whoever runs the site on Vercel to fix BAMBUDDY_URL.'}
			</p>
		</div>
		{#if bambuddy}
			<AdminButton href="/admin/bambuddy" data-sveltekit-reload>Open Bambuddy</AdminButton>
		{/if}
	</div>
</Panel>
