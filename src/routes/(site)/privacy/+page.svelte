<script lang="ts">
	import LegalPage from '#lib/components/site/LegalPage.svelte';
	import Seo from '#lib/components/site/Seo.svelte';
	import type { PageProps } from './$types';

	const { data }: PageProps = $props();
	const email = $derived(data.site.footer.data.email || 'chula.intania.eic@gmail.com');
</script>

<Seo title="Privacy policy" description="What personal data EIC Chula collects on eicchula.club and its print farm, and why." />

<LegalPage title="Privacy policy" updated="2 December 2026">
	<p>
		This policy explains what personal data the Engineering Innovator Club, Chulalongkorn University (EIC Chula, “we”)
		collects through eicchula.club and the club’s print farm, why we collect it, and what you can ask us to do with it. We
		handle personal data under Thailand’s Personal Data Protection Act B.E. 2562 (2019).
	</p>

	<h2>Who we are</h2>
	<p>
		EIC Chula is a student club at the Faculty of Engineering, Chulalongkorn University, Bangkok. For anything about
		this policy or your data, email <a href="mailto:{email}">{email}</a>.
	</p>

	<h2>Visiting the site</h2>
	<ul>
		<li>You can read the site without an account. We use no analytics, advertising or tracking cookies.</li>
		<li>
			Our host, Vercel, receives your IP address and browser details to serve each page, and keeps short server logs for
			security and fixing faults.
		</li>
		<li>
			Some blog posts include YouTube or Vimeo videos. They load only when you press play (YouTube from
			youtube-nocookie.com). Once a video loads, YouTube or Vimeo receive your IP address under their own privacy policies.
		</li>
	</ul>

	<h2>The contact form</h2>
	<p>
		When you send a message from the About page, we store your name, email address, topic and message so the club can
		reply. To stop spam we also keep a one way hash of your IP address, never the address itself, and delete it after one
		day. Club editors read messages in the admin panel and delete them when they are no longer needed, or sooner if you ask.
	</p>

	<h2>Signing in</h2>
	<p>
		Club members and editors can sign in with Google, with GitHub, or with a one time link or code sent by email. Sign in
		runs on Supabase, our database and login provider.
	</p>
	<ul>
		<li>
			We receive your email address and, from Google or GitHub, your name and profile picture. We use your email address
			only to check that you are on the club’s list, to link you to your entry on the People page, and to send sign in
			emails. We record when you last signed in.
		</li>
		<li>
			We ask Google and GitHub only for your basic profile and email. We never post to those accounts or read anything
			else from them.
		</li>
		<li>If you sign in with an email address that is not on the club’s list, sign in is refused and the account it made is deleted.</li>
		<li>
			Signing in sets a cookie that keeps you signed in, and a cookie of up to one hour that remembers which page to return
			to. Neither is set unless you start signing in.
		</li>
		<li>
			To stop abuse we count sign in attempts per network and per email address, stored only as one way hashes and deleted
			after one day.
		</li>
	</ul>
	<p>
		EIC Chula’s use of information received from Google APIs adheres to the
		<a href="https://developers.google.com/terms/api-services-user-data-policy" rel="noopener noreferrer">Google API Services User Data Policy</a>,
		including the Limited Use requirements.
	</p>

	<h2>The People page</h2>
	<p>
		The People page shows the names, roles, teams, cohort years, photos and profile links that members give the club.
		Email addresses and sign in details are never shown on the public site. Ask us at any time to change or remove your
		entry.
	</p>

	<h2>The print farm</h2>
	<p>
		Members use the club’s 3D printers through Bambuddy, which the club runs on its own computer. Bambuddy keeps the files
		you upload and a log of print jobs, including which account started each one, so the club can run the printers fairly.
	</p>

	<h2>Who else handles your data</h2>
	<p>
		We don’t sell personal data or use it for advertising. Only these services handle it for us, and they may store or
		process it outside Thailand:
	</p>
	<ul>
		<li><strong>Supabase</strong>: the database, sign in and file storage.</li>
		<li><strong>Vercel</strong>: hosting the site and resizing its images.</li>
		<li><strong>Our email delivery service</strong>: sending sign in emails.</li>
		<li><strong>Google and GitHub</strong>: only when you choose them to sign in.</li>
	</ul>

	<h2>How long we keep it</h2>
	<ul>
		<li>Sign in details: while you have access, and until you ask us to delete them after that.</li>
		<li>Contact messages: until an editor deletes them.</li>
		<li>IP address hashes and sign in counters: one day.</li>
	</ul>

	<h2>Your rights</h2>
	<p>
		You can ask to see the personal data we hold about you, to correct it, to delete it, to get a copy, or to object to how
		we use it. Email <a href="mailto:{email}">{email}</a> and we will reply within 30 days. You can also complain to
		Thailand’s Personal Data Protection Committee.
	</p>

	<h2>Changes to this policy</h2>
	<p>When this policy changes, we update it on this page and change the date at the top.</p>
</LegalPage>
