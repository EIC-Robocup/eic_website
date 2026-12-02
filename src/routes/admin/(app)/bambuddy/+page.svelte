<script lang="ts">
	import PrinterIcon from '@lucide/svelte/icons/printer';
	import EmptyState from '#lib/components/admin/EmptyState.svelte';
	import PageHeader from '#lib/components/admin/PageHeader.svelte';
</script>

<PageHeader breadcrumb={[{ label: 'Tools' }, { label: 'Bambuddy' }]} title="Bambuddy" />

<!-- Only shown when BAMBUDDY_URL is not an https:// address; otherwise the load redirects. -->
<EmptyState
	icon={PrinterIcon}
	title="Bambuddy is not connected"
	description="The print farm's address is not set up on this site. Ask an owner to set BAMBUDDY_URL to an https:// address."
/>
