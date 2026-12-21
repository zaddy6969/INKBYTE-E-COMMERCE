import { Breadcrumbs } from '@/lib/seo';
import type { Metadata } from 'next';
import { ArrowUpRight, ScanLine } from 'lucide-react';
import { rows, url } from './code.json';
import styles from './review.module.css';

export const metadata: Metadata = {
  title: 'Leave a Google review | Inkbyte',
  description: 'Share your experience with Inkbyte on Google.',
  alternates: { canonical: '/review' },
};

// Vector modules with a four-module white margin stay sharp at any print size.
const path = rows
  .flatMap((row, y) =>
    Array.from(
      row.matchAll(/1+/g),
      (m) => `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}Z`,
    ),
  )
  .join('');

export default function Review() {
  return (
    <main className={styles.page}>
      <Breadcrumbs trail={[['Leave a review', '/review']]} />
      <article className={styles.poster}>
        <a
          className={styles.logo}
          href="https://inkbyte.co/"
          aria-label="Inkbyte home"
        >
          <img
            src="/assets/inkbyte-logo.png"
            width="760"
            height="205"
            alt="Inkbyte"
          />
        </a>
        <h1 aria-label="Leave a review on Google">
          Leave a review
          <br />
          on{' '}
          <span aria-label="Google">
            <span aria-hidden="true" className={styles.google}>
              <b>G</b>
              <b>o</b>
              <b>o</b>
              <b>g</b>
              <b>l</b>
              <b>e</b>
            </span>
          </span>
        </h1>
        <a
          href={url}
          aria-label="Open the Google review form for Inkbyte"
          className={styles.code}
        >
          <svg
            viewBox={`0 0 ${rows.length} ${rows.length}`}
            shapeRendering="crispEdges"
            aria-hidden="true"
          >
            <path fill="#0a2034" d={path} />
          </svg>
        </a>
        <p className={styles.scan}>
          <ScanLine /> Scan with your phone camera
        </p>
        <a href={url} className={styles.action}>
          Write a review <ArrowUpRight />
        </a>
        <footer>
          Thank you for sharing your experience.
          <a href="https://inkbyte.co/">inkbyte.co</a>
        </footer>
      </article>
    </main>
  );
}
