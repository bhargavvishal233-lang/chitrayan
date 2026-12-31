import { useEffect } from 'react';

interface PageMetaOptions {
  title: string;
  description?: string;
  noIndex?: boolean;
}

export function usePageMeta({ title, description, noIndex = false }: PageMetaOptions): void {
  useEffect(() => {
    document.title = title;

    if (description) {
      let descMeta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
      if (!descMeta) {
        descMeta = document.createElement('meta');
        descMeta.name = 'description';
        document.head.appendChild(descMeta);
      }
      descMeta.content = description;
    }

    let robotsMeta = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (noIndex) {
      if (!robotsMeta) {
        robotsMeta = document.createElement('meta');
        robotsMeta.name = 'robots';
        document.head.appendChild(robotsMeta);
      }
      robotsMeta.content = 'noindex, nofollow';
    } else if (robotsMeta) {
      robotsMeta.remove();
    }
  }, [title, description, noIndex]);
}
