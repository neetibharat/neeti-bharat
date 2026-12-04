import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { BrandMark } from '@/components/base/brand-mark/brand-mark';
import { AuthHeading } from './auth-heading';
import { BrandPanel } from './brand-panel';

export interface AuthCardProps {
  /** Left out when the form writes its own heading, because the words depend on what the form is showing. */
  title?: string;
  description?: string;
  children: ReactNode;
}

/** The page every signed-out screen sits on: the brand beside a card with a heading and the form. */
export async function AuthCard({ title, description, children }: AuthCardProps) {
  const tMeta = await getTranslations('meta');
  return (
    <main className="grid min-h-screen bg-page lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <BrandPanel />
      <section className="flex items-center justify-center px-6 py-12 sm:px-12">
        <div className="page-stagger w-full max-w-md rounded-card border border-line/70 bg-surface p-8 shadow-card sm:p-10">
          <div>
            <div className="mb-8 flex items-center gap-2.5 lg:hidden">
              <BrandMark size="md" />
              <span className="text-subtitle font-semibold">{tMeta('title')}</span>
            </div>
            {title && description && <AuthHeading title={title} description={description} />}
          </div>
          {children}
        </div>
      </section>
    </main>
  );
}
