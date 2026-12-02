<script lang="ts">
	import PrinterIcon from '@lucide/svelte/icons/printer';
	import EmptyState from '#lib/components/admin/EmptyState.svelte';
	import PageHeader from '#lib/components/admin/PageHeader.svelte';
	import type { PageProps } from './$types';

	const { data }: PageProps = $props();
</script>

<!-- The sidebar group: Club for members, Tools for editors and owners. -->
<PageHeader breadcrumb={[{ label: data.account.access === 'member' ? 'Club' : 'Tools' }, { label: 'Bambuddy' }]} title="Bambuddy" />

<!-- Only shown when BAMBUDDY_URL is set to something that is not an https:// link; otherwise the load redirects. -->
<EmptyState
	icon={PrinterIcon}
	title="Bambuddy is not connected"
	description="The print farm’s address on this site is not a valid https:// link. Ask whoever runs the site on Vercel to fix BAMBUDDY_URL."
/>
