import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Le Passage',
  description: 'La rue de Libre : on se croise et on se parle avant de se voir.',
  alternates: { canonical: '/passage' },
};

export default function PassageLayout({ children }: { children: React.ReactNode }) {
  return children;
}
