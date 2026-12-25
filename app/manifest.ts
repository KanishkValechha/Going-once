import type { MetadataRoute } from 'next';

/** Lets organizers and scorers add Going Once to their phone's home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Going Once',
    short_name: 'Going Once',
    description: 'Host your whole tournament: the player auction, the matches, the table and one live link.',
    start_url: '/admin',
    display: 'standalone',
    background_color: '#f1f4f9',
    theme_color: '#0f4cd6',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
