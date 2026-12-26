'use client';

import './globals.css';
import PageError from './error';

/** When the root layout itself fails. It replaces that layout, so it brings its own page and styles. */
export default function GlobalError() {
  return (
    <html lang="en">
      <body>
        <title>Something went wrong · Going Once</title>
        <PageError />
      </body>
    </html>
  );
}
