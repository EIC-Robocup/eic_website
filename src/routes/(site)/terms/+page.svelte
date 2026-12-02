<script lang="ts">
	import LegalPage from '#lib/components/site/LegalPage.svelte';
	import Seo from '#lib/components/site/Seo.svelte';
	import type { PageProps } from './$types';

	const { data }: PageProps = $props();
	const email = $derived(data.site.footer.data.email || 'chula.intania.eic@gmail.com');
</script>

<Seo title="Terms of service" description="The terms for using eicchula.club, the EIC Chula admin panel and the club’s print farm." />

<LegalPage title="Terms of service" updated="2 December 2026">
	<p>
		These terms cover eicchula.club and the services the Engineering Innovator Club, Chulalongkorn University (EIC Chula,
		“we”) runs with it: the admin panel and the club’s print farm. By using them you agree to these terms. Our
		<a href="/privacy">privacy policy</a> explains how we handle personal data.
	</p>

	<h2>Using the site</h2>
	<ul>
		<li>Anyone may read the site. Please don’t try to break into it, overload it, or get around its limits.</li>
		<li>Use the contact form for real messages to the club, not for spam or advertising.</li>
	</ul>

	<h2>Accounts</h2>
	<ul>
		<li>Signing in is for EIC Chula members and editors the club has added. Your access is personal: don’t share it.</li>
		<li>Keep the Google, GitHub or email account you sign in with secure. Tell us at once if you think someone else used it.</li>
		<li>We may change or remove access at any time, for example when you leave the club or break these terms.</li>
		<li>Editors are responsible for what they publish on the site.</li>
	</ul>

	<h2>The print farm</h2>
	<ul>
		<li>The print farm is for club members, for club projects and learning. Follow the club’s rules for the printers.</li>
		<li>
			Only upload files you have the right to print. Don’t print anything illegal or dangerous. You are responsible for the
			files you upload and the jobs you start.
		</li>
		<li>We may cancel jobs, remove files or pause access to keep the printers working and fair for everyone.</li>
	</ul>

	<h2>Content</h2>
	<p>
		The text, photos and logos on this site belong to EIC Chula or to the people who made them. You are welcome to link to
		any page. Ask us before reusing anything else. Code and projects we link to elsewhere follow their own licences.
	</p>

	<h2>Other sites</h2>
	<p>Links to other sites are for your convenience. We don’t control those sites and aren’t responsible for them.</p>

	<h2>No warranty</h2>
	<p>
		The site, the admin panel and the print farm are run by student volunteers and provided as they are. We don’t promise
		they will always be available or free of errors. As far as the law allows, we are not liable for any loss from using
		them.
	</p>

	<h2>Changes and law</h2>
	<p>
		When these terms change, we update them on this page and change the date at the top. These terms are governed by the
		laws of Thailand.
	</p>

	<h2>Contact</h2>
	<p>Questions about these terms: <a href="mailto:{email}">{email}</a>.</p>
</LegalPage>
