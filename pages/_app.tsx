import type { AppProps } from 'next/app';
import Head from 'next/head';
import '../styles/globals.css';
import { AuthProvider } from '../contexts/AuthContext';
import { ErrorBoundary } from '../components/ErrorBoundary';
import ImpersonationBanner from '../components/ImpersonationBanner';
import MetaPixelTracker from '../components/MetaPixelTracker';
import WebAnalytics from '../components/WebAnalytics';
import DemoWriteNotice from '../components/DemoWriteNotice';
import { DEFAULT_DESCRIPTION, DEFAULT_OG_IMAGE, SITE_NAME } from '../lib/seo/meta';

export default function App({ Component, pageProps }: AppProps) {
  return (
    <ErrorBoundary>
      {/* Site-wide defaults. A page's SeoHead replaces each of these by key,
          so no page ever sends two titles or two descriptions. */}
      <Head>
        <title key="title">{SITE_NAME}</title>
        <meta key="description" name="description" content={DEFAULT_DESCRIPTION} />
        <meta key="og:site_name" property="og:site_name" content={SITE_NAME} />
        <meta key="og:type" property="og:type" content="website" />
        <meta key="og:title" property="og:title" content={SITE_NAME} />
        <meta key="og:description" property="og:description" content={DEFAULT_DESCRIPTION} />
        <meta key="og:image" property="og:image" content={DEFAULT_OG_IMAGE} />
        <meta key="twitter:card" name="twitter:card" content="summary_large_image" />
        <meta key="twitter:title" name="twitter:title" content={SITE_NAME} />
        <meta key="twitter:description" name="twitter:description" content={DEFAULT_DESCRIPTION} />
        <meta key="twitter:image" name="twitter:image" content={DEFAULT_OG_IMAGE} />
      </Head>
      <MetaPixelTracker />
      <WebAnalytics />
      <ImpersonationBanner />
      <AuthProvider>
        <Component {...pageProps} />
      </AuthProvider>
      <DemoWriteNotice />
    </ErrorBoundary>
  );
}
