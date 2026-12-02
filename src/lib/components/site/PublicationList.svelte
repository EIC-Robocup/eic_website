<!-- The papers list of the Publications section (Projects and home pages): year, title, authors and venue, PDF link. -->
<script lang="ts">
	import { cn } from '#lib/utils.js';
	import { isExternal } from './format.ts';

	type Paper = {
		id: string;
		year: number;
		title: string;
		venue: string | null;
		authors: string | null;
		url: string | null;
	};

	type Props = { papers: Paper[]; class?: string };
	let { papers, class: className }: Props = $props();
</script>

<ul class={cn('m-0 list-none p-0', className)}>
	{#each papers as paper (paper.id)}
		<li>
			<article
				class="grid grid-cols-[64px_minmax(0,1fr)] items-baseline gap-x-4 gap-y-2 border-t border-line py-[22px] sm:grid-cols-[84px_minmax(0,1fr)_auto] sm:gap-x-6"
			>
				<span class="font-display text-2xl leading-7 font-semibold text-brand-text"
					>{paper.year}</span
				>
				<div class="flex min-w-0 flex-col gap-1">
					<h3 class="m-0 text-base leading-[25px] font-semibold">{paper.title}</h3>
					{#if paper.authors || paper.venue}
						<p class="m-0 text-sm leading-[22px] text-ink-muted">
							{[paper.authors, paper.venue].filter(Boolean).join('. ')}
						</p>
					{/if}
				</div>
				{#if paper.url}
					<a
						href={paper.url}
						target={isExternal(paper.url) ? '_blank' : undefined}
						rel={isExternal(paper.url) ? 'noopener noreferrer' : undefined}
						class="col-start-2 inline-flex min-h-11 items-center self-center justify-self-start font-mono text-[13px] tracking-[0.06em] whitespace-nowrap text-brand-text no-underline transition-colors duration-150 hover:text-ink sm:col-start-auto sm:min-h-0 sm:self-baseline"
						>PDF<span aria-hidden="true"> ↗</span><span class="sr-only"
							>, {paper.title}{isExternal(paper.url) ? ' (opens in a new tab)' : ''}</span
						></a
					>
				{/if}
			</article>
		</li>
	{/each}
</ul>
