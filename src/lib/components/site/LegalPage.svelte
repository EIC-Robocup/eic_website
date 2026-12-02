<!--
	A plain long-form page for the privacy policy and the terms: mono label, title, the date it
	last changed, then the text. Headings, paragraphs, lists and links inside get the site's type.

	<LegalPage title="Privacy policy" updated="2 December 2026">...</LegalPage>
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import SectionLabel from './SectionLabel.svelte';

	type Props = { title: string; updated: string; children: Snippet };
	let { title, updated, children }: Props = $props();
</script>

<article class="site-container py-16 md:py-24" aria-labelledby="legal-title">
	<div class="mx-auto flex max-w-[720px] flex-col gap-10">
		<header class="flex flex-col gap-4">
			<SectionLabel label="Legal" />
			<h1 id="legal-title" class="m-0 font-display text-[40px] leading-[44px] font-semibold tracking-[-0.02em] text-ink md:text-[52px] md:leading-[56px]">
				{title}
			</h1>
			<p class="text-spec m-0 text-ink-muted">Last updated {updated}</p>
		</header>
		<div
			class="flex flex-col gap-4 text-[17px] leading-[28px] text-ink-muted [&_a]:text-ink [&_a]:underline [&_a]:underline-offset-2 [&_a:hover]:text-brand-text [&_h2]:m-0 [&_h2]:mt-6 [&_h2]:font-display [&_h2]:text-2xl [&_h2]:leading-8 [&_h2]:font-semibold [&_h2]:tracking-[-0.01em] [&_h2]:text-ink [&_li]:pl-1 [&_p]:m-0 [&_strong]:font-medium [&_strong]:text-ink [&_ul]:m-0 [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-2 [&_ul]:pl-6"
		>
			{@render children()}
		</div>
	</div>
</article>
