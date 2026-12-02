<script lang="ts">
	import { untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { page } from '$app/state';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import Trash2Icon from '@lucide/svelte/icons/trash-2';
	import UsersIcon from '@lucide/svelte/icons/users';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import { PERMISSION_LABELS } from '#lib/permissions.ts';
	import AdminButton from '#lib/components/admin/AdminButton.svelte';
	import ConfirmDelete from '#lib/components/admin/ConfirmDelete.svelte';
	import EmptyState from '#lib/components/admin/EmptyState.svelte';
	import PageHeader from '#lib/components/admin/PageHeader.svelte';
	import Panel from '#lib/components/admin/Panel.svelte';
	import StatusBadge from '#lib/components/admin/StatusBadge.svelte';
	import { formatDateTime, isoString, timeAgo } from '#lib/components/admin/sections/time.ts';
	import type { PageProps } from './$types';

	const { data }: PageProps = $props();

	let now = $state(untrack(() => data.now));
	$effect(() => {
		now = new Date();
	});

	const DOCS = 'https://github.com/EIC-Robocup/eic_website/blob/main/docs';
	const loginUrl = $derived(`${page.url.origin}/admin/login`);

	async function copyLoginUrl() {
		try {
			await navigator.clipboard.writeText(loginUrl);
			toast.success('Sign in link copied.');
		} catch {
			toast.error(`Could not copy. The link is ${loginUrl}`);
		}
	}

	const nameOf = (e: { name: string | null; email: string }) => e.name?.trim() || e.email;
	/** An email split after the @ and before each dot, so it wraps there on phones. */
	const emailParts = (email: string) => email.split(/(?<=@)|(?=\.)/);
	const hasLegacy = $derived(data.accounts.some((a) => a.from === 'legacy'));
	const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
	/** The strongest role is listed first; it gets the green badge. */
	const topRoleId = $derived(data.roles[0]?.id);
</script>

{#snippet wrappable(text: string)}
	{#each emailParts(text) as part, i (i)}{#if i}<wbr />{/if}{part}{/each}
{/snippet}

<PageHeader
	breadcrumb={[{ label: 'Library' }, { label: 'Settings' }]}
	title="Settings"
	description="Who can sign in, and whether the site's services are working."
/>

<div class="flex flex-wrap items-start gap-6">
	<div class="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
		<Panel
			title="Who can sign in"
			padding="none"
			stacked
			description={hasLegacy
				? 'Editors marked “Not on People” were invited before accounts moved to the People page. Add their email to their entry there to move them.'
				: 'Everyone with a role. Change someone’s role on the People page.'}
		>
			{#if data.accounts.length}
				<Table.Root class="table-fixed">
					<Table.Header>
						<Table.Row class="border-0 border-t border-line hover:bg-transparent">
							<Table.Head class="text-label h-9 px-4 text-[11px] font-medium text-ink-muted sm:px-[18px]">Name</Table.Head>
							<Table.Head class="text-label h-9 w-[96px] px-2 text-[11px] font-medium text-ink-muted sm:w-[112px]">Role</Table.Head>
							<Table.Head class="text-label hidden h-9 w-[130px] px-2 text-[11px] font-medium text-ink-muted sm:table-cell">
								Last sign in
							</Table.Head>
							<Table.Head class="h-9 w-[72px] px-1 sm:w-[84px] sm:pr-[18px]"><span class="sr-only">Actions</span></Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#each data.accounts as account (account.key)}
							{@const isYou = account.email === data.me.email}
							<Table.Row class="border-0 border-t border-line hover:bg-surface-300/40">
								<Table.Cell class="max-w-0 px-4 py-3 whitespace-normal sm:px-[18px]">
									<div class="flex min-w-0 flex-col gap-0.5">
										<span class="flex flex-wrap items-center gap-x-2 gap-y-1">
											<span class="min-w-0 text-sm font-medium text-ink [overflow-wrap:anywhere] sm:truncate">{@render wrappable(nameOf(account))}</span>
											{#if isYou}<StatusBadge label="You" tone="neutral" class="h-5 px-2" />{/if}
											{#if account.alwaysOwner}
												<StatusBadge label="ADMIN_EMAILS" tone="neutral" class="h-5 px-2 font-mono text-[11px]" />
											{/if}
											{#if account.from !== 'people'}
												<StatusBadge label="Not on People" tone="neutral" class="h-5 px-2" />
											{/if}
										</span>
										{#if account.name?.trim()}
											<span class="text-xs leading-[18px] text-ink-muted [overflow-wrap:anywhere] sm:truncate">{@render wrappable(account.email)}</span>
										{/if}
										<span class="text-xs leading-[18px] text-ink-muted sm:hidden">
											{account.lastSignInAt
												? `Signed in ${timeAgo(account.lastSignInAt, now, { lower: true })}`
												: account.from === 'config'
													? 'Sign ins not recorded'
													: 'Not signed in yet'}
										</span>
									</div>
								</Table.Cell>
								<Table.Cell class="px-2 py-3">
									<StatusBadge label={account.roleName} tone={account.roleId === topRoleId ? 'success' : 'neutral'} />
								</Table.Cell>
								<Table.Cell class="hidden px-2 py-3 text-sm text-ink-muted sm:table-cell">
									{#if account.lastSignInAt}
										<time datetime={isoString(account.lastSignInAt)} title={formatDateTime(account.lastSignInAt)}>
											{timeAgo(account.lastSignInAt, now)}
										</time>
									{:else if account.from === 'config'}
										<!-- ADMIN_EMAILS only: no row to record sign ins on. -->
										Not recorded
									{:else}
										Not yet
									{/if}
								</Table.Cell>
								<Table.Cell class="px-1 py-3 text-right sm:px-2 sm:pr-[18px]">
									{#if account.from === 'people' && account.id}
										<AdminButton variant="ghost" href="/admin/people?person={account.id}" aria-label="Edit {nameOf(account)} on the People page">
											Edit
										</AdminButton>
									{:else if account.from === 'legacy' && account.id && account.manageable}
										<ConfirmDelete
											action="?/remove"
											id={account.id}
											title="Remove {nameOf(account)}?"
											description={account.alwaysOwner
												? 'They come off the old editors list. Their email is also in ADMIN_EMAILS, so they can still sign in with every permission: remove it from the environment variables as well.'
												: 'They lose access to the admin panel straight away. To give it back, add their email to their entry on the People page.'}
											confirmLabel="Remove editor"
											success="Editor removed."
										>
											{#snippet trigger(props)}
												<AdminButton {...props} variant="ghost" size="icon" aria-label="Remove {nameOf(account)}">
													<Trash2Icon aria-hidden="true" />
												</AdminButton>
											{/snippet}
										</ConfirmDelete>
									{/if}
								</Table.Cell>
							</Table.Row>
						{/each}
					</Table.Body>
				</Table.Root>
			{:else}
				<div class="border-t border-line p-4 sm:p-[18px]">
					<EmptyState
						compact
						icon={UsersIcon}
						title={data.status.database ? 'Nobody can sign in yet' : 'Accounts could not be loaded'}
						description={data.status.database
							? 'Add an email in ADMIN_EMAILS to make the first owner, or give someone a role on the People page.'
							: 'The database did not answer. See Site status.'}
					/>
				</div>
			{/if}
		</Panel>

		<Panel title="Roles" padding="none" stacked description="What each role can do. To give someone a role, open them on the People page.">
			{#if data.roles.length}
				<ul class="m-0 flex list-none flex-col p-0">
					{#each data.roles as role (role.id)}
						<li class="flex flex-col gap-2 border-t border-line px-4 py-3.5 sm:px-[18px]">
							<div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
								<span class="text-sm font-semibold text-ink">{role.name}</span>
								<a href="/admin/people?role={encodeURIComponent(role.id)}" class="text-[13px] text-ink-muted underline underline-offset-2 hover:text-ink">
									{plural(role.people, 'person', 'people')} on the People page
								</a>
							</div>
							{#if role.description}<p class="m-0 text-[13px] leading-5 text-ink-muted">{role.description}</p>{/if}
							<ul class="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="{role.name} permissions">
								{#if role.allPermissions}
									<li><StatusBadge label="Every permission" tone="success" class="h-6 px-2" /></li>
								{:else}
									{#each role.permissions as permission (permission)}
										<li><StatusBadge label={PERMISSION_LABELS[permission]} tone="neutral" class="h-6 px-2" /></li>
									{:else}
										<li class="text-[13px] text-ink-muted">No permissions</li>
									{/each}
								{/if}
							</ul>
						</li>
					{/each}
				</ul>
			{:else}
				<div class="border-t border-line p-4 text-[13px] text-ink-muted sm:p-[18px]">No roles yet. Run the database migrations.</div>
			{/if}
		</Panel>
	</div>

	<aside class="flex min-w-0 flex-[1_1_300px] flex-col gap-6" aria-label="Help and status">
		<Panel title="How sign in works" size="sm" padding="sm">
			<div class="flex flex-col gap-2.5 text-[13px] leading-5 text-ink-muted">
				<p class="m-0">There are no passwords. Anyone with a role on the People page opens the sign in page and either:</p>
				<ul class="m-0 flex list-disc flex-col gap-1 pl-5">
					<li>continue with <span class="text-ink">GitHub</span> or <span class="text-ink">Google</span>, using an account with the same email, or</li>
					<li>ask for a <span class="text-ink">sign in link</span> by email (the email also has a 6 digit code).</li>
				</ul>
				<p class="m-0">
					Their email links them to their People entry, and their role decides what they see. Anyone else is turned away,
					and setting someone to No access ends their access at once.
				</p>
			</div>
			<div class="flex min-w-0 items-center gap-2 rounded-sm border border-line bg-surface-100 py-1 pr-1 pl-3">
				<span class="min-w-0 flex-1 truncate font-mono text-xs text-ink">{loginUrl}</span>
				<AdminButton variant="ghost" size="sm" onclick={copyLoginUrl} aria-label="Copy the sign in link">
					<CopyIcon aria-hidden="true" />Copy
				</AdminButton>
			</div>
		</Panel>

		<Panel title="Site status" size="sm" padding="sm">
			<ul class="m-0 flex list-none flex-col p-0">
				<li class="flex items-start justify-between gap-3 py-2.5">
					<span class="flex min-w-0 flex-col gap-0.5">
						<span class="text-sm font-medium text-ink">Database</span>
						<span class="text-xs leading-[18px] text-ink-muted">
							{data.status.database ? 'Pages and content load from Postgres.' : 'Check DATABASE_URL.'}
						</span>
					</span>
					<StatusBadge
						dot
						label={data.status.database ? 'Working' : 'Unreachable'}
						tone={data.status.database ? 'success' : 'brand'}
					/>
				</li>
				<li class="flex items-start justify-between gap-3 border-t border-line py-2.5">
					<span class="flex min-w-0 flex-col gap-0.5">
						<span class="text-sm font-medium text-ink">Sign in</span>
						<span class="text-xs leading-[18px] text-ink-muted">
							{#if data.status.auth}
								Supabase Auth is set up.
							{:else}
								Add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.
							{/if}
							{#if data.status.devSignIn}
								Local dev: DEV_AUTH_EMAIL signs you in as {data.status.devSignIn}.
							{/if}
						</span>
					</span>
					<StatusBadge
						dot
						label={data.status.auth ? 'Set up' : 'Not set up'}
						tone={data.status.auth ? 'success' : 'neutral'}
					/>
				</li>
				<li class="flex items-start justify-between gap-3 border-t border-line py-2.5">
					<span class="flex min-w-0 flex-col gap-0.5">
						<span class="text-sm font-medium text-ink">Uploads</span>
						<span class="text-xs leading-[18px] text-ink-muted">
							{#if !data.storageCheck}
								Add SUPABASE_URL and SUPABASE_SECRET_KEY.
							{:else}
								{#await data.storageCheck}
									Checking Supabase Storage.
								{:then check}
									{check.message}
								{/await}
							{/if}
						</span>
					</span>
					{#if !data.storageCheck}
						<StatusBadge dot label="Not set up" tone="neutral" />
					{:else}
						{#await data.storageCheck}
							<Spinner class="mt-1 size-4 text-ink-muted" aria-label="Checking uploads" />
						{:then check}
							<StatusBadge dot label={check.ok ? 'Working' : 'Problem'} tone={check.ok ? 'success' : 'brand'} />
						{/await}
					{/if}
				</li>
			</ul>
			<div class="flex flex-col gap-2 border-t border-line pt-3.5">
				<p class="m-0 text-xs leading-[18px] text-ink-muted">Setting something up? The guides walk through it.</p>
				<div class="flex flex-wrap gap-2">
					<AdminButton variant="outline" size="sm" href="{DOCS}/setup-supabase.md" external>Supabase guide</AdminButton>
					<AdminButton variant="outline" size="sm" href="{DOCS}/setup-vercel.md" external>Vercel guide</AdminButton>
				</div>
			</div>
		</Panel>
	</aside>
</div>
