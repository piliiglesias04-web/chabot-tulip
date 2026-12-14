import './globals.css';

export const metadata = { title: 'Tulip — consultas', robots: { index: false, follow: false } };

export default function RootLayout({ children }) {
  return (<html lang="es"><body>{children}</body></html>);
}
