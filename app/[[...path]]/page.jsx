import { notFound } from 'next/navigation';
import { currentPage } from '../../src/page-context.mjs';
import { hostedPage } from '../../src/hosted-public.mjs';
import SiteShell from '../site-shell.jsx';
import PageContent from '../page-content.jsx';

async function resolvePage({ params, searchParams }) {
  return currentPage() || hostedPage((await params).path, await searchParams);
}

export async function generateMetadata(props) {
  const page = await resolvePage(props);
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

export default async function Page(props) {
  const localPage = currentPage();
  const page = localPage || await resolvePage(props);
  if (!page) notFound();
  const content = <SiteShell page={page}><PageContent markup={page.markup} /></SiteShell>;
  return !localPage && page.path === '/' ? <div className="home-page">{content}</div> : content;
}
