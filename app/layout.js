import './globals.css';

export const metadata = { title: 'Tulip — consultas', robots: { index: false, follow: false } };
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#EFDF00' };

export default function RootLayout({ children }) {
  return (<html lang="es"><body>{children}</body></html>);
}
