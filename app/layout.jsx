import { AntdRegistry } from '@ant-design/nextjs-registry';
import { currentPage } from '../src/page-context.mjs';
import Providers from './providers.jsx';
import './globals.css';

export const dynamic = 'force-dynamic';

export default function RootLayout({ children }) {
  const page = currentPage();
  return (
    <html lang="en">
      <body className={page?.path === '/' ? 'home-page' : undefined}>
        <AntdRegistry>
          <Providers nonce={page?.nonce}>{children}</Providers>
        </AntdRegistry>
      </body>
    </html>
  );
}
