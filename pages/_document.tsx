import { Html, Head, Main, NextScript } from 'next/document';

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        {/* Favicon. Page titles, descriptions and share cards are set per page
            (components/seo/SeoHead.tsx) with site-wide defaults in _app.tsx:
            tags written here could not be replaced by a page and would be
            sent twice. */}
        <link rel="icon" href="/camel-ranch-booking-square.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/camel-ranch-booking-square.svg" />
      </Head>
      <body>
        {/* Runs before React hydrates — prevents flash of wrong theme */}
        <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem('theme');document.documentElement.setAttribute('data-theme',t||'dark');}catch(e){}` }} />
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
