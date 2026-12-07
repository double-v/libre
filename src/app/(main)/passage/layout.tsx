import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Le Passage',
  description: 'La rue de Libre : on s’y croise et on s’y parle, avant d’aller plus loin.',
  alternates: { canonical: '/passage' },
};

export default function PassageLayout({ children }: { children: React.ReactNode }) {
  return children;
}
