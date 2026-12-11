import { currentPage } from '../../src/page-context.mjs';
import SiteShell from '../site-shell.jsx';
import PageContent from '../page-content.jsx';

export function generateMetadata() {
  const page = currentPage();
  if (!page) return { title: 'The Builder', robots: { index: false, follow: false } };
  const { fullTitle, description, shareImage, canonical, privatePage, article } = page.metadata;
  return {
    title: fullTitle,
    description,
    icons: { icon: '/assets/icon.png' },
    alternates: privatePage ? undefined : { canonical },
    robots: privatePage ? { index: false, follow: false } : undefined,
    openGraph: {
      title: fullTitle,
      description,
      url: canonical,
      images: [shareImage],
      type: article ? 'article' : 'website'
    },
    twitter: { card: 'summary_large_image', title: fullTitle, description, images: [shareImage] }
  };
}

export default function Page() {
  const page = currentPage();
  if (!page) return <main className="site-container py-16"><h1>The Builder</h1></main>;
  return <SiteShell page={page}><PageContent markup={page.markup} /></SiteShell>;
}
