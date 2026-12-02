<script lang="ts">
	import PrinterIcon from '@lucide/svelte/icons/printer';
	import EmptyState from '#lib/components/admin/EmptyState.svelte';
	import PageHeader from '#lib/components/admin/PageHeader.svelte';
</script>

<PageHeader breadcrumb={[{ label: 'Tools' }, { label: 'Bambuddy' }]} title="Bambuddy" />

<!-- Only shown when BAMBUDDY_URL is set to something that is not an https:// link; otherwise the load redirects. -->
<EmptyState
	icon={PrinterIcon}
	title="Bambuddy is not connected"
	description="The print farm’s address on this site is not a valid https:// link. Ask whoever runs the site on Vercel to fix BAMBUDDY_URL."
/>
