'use client';

import { ConfigProvider } from 'antd';

const theme = {
  token: {
    colorPrimary: '#6d4d28',
    colorText: '#24252a',
    colorBorder: '#8a878e',
    colorBgContainer: '#fdfcfb',
    borderRadius: 0,
    controlHeight: 43,
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
  },
  components: {
    Button: { defaultShadow: 'none', primaryShadow: 'none' }
  }
};

export default function Providers({ children, nonce }) {
  return <ConfigProvider csp={{ nonce }} theme={theme}>{children}</ConfigProvider>;
}
