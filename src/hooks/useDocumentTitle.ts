import { useEffect } from 'react';

export const DEFAULT_DOCUMENT_TITLE = 'Kairo';

/**
 * Sets the browser tab title to `title` for as long as the calling page is mounted
 * (e.g. the title of the movie or episode currently playing), reverting to the plain
 * "Kairo" default on unmount. Pass `null`/`undefined` while the title isn't known yet
 * (e.g. still loading) to keep showing the default until it is.
 */
export function useDocumentTitle(title: string | null | undefined): void {
  useEffect(() => {
    document.title = title || DEFAULT_DOCUMENT_TITLE;
    return () => {
      document.title = DEFAULT_DOCUMENT_TITLE;
    };
  }, [title]);
}
