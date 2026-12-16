import { useEffect, useId, useRef, useState } from 'react';
import type { MediaTrailer } from '../lib/media';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'iframe',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export default function TrailerPreview({ title, trailers }: { title: string; trailers: MediaTrailer[] }) {
  const [active, setActive] = useState<MediaTrailer | null>(null);
  const sectionTitleId = useId();
  const dialogTitleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!active) return;

    closeButtonRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setActive(null);
        return;
      }

      if (event.key !== 'Tab') return;

      const dialog = dialogRef.current;
      if (!dialog) return;

      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter(element =>
        !element.hasAttribute('hidden') &&
        element.getAttribute('aria-hidden') !== 'true' &&
        !element.closest('[hidden]'),
      );

      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const current = document.activeElement;

      if (!dialog.contains(current)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && (current === first || current === dialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus();
      }
    };

    // A cross-origin player iframe does not bubble key events to the parent document.
    // Catch focus leaving the dialog (including Tab from the iframe) and pull it back in.
    const onFocusIn = (event: FocusEvent) => {
      const dialog = dialogRef.current;
      if (dialog && !dialog.contains(event.target as Node | null)) closeButtonRef.current?.focus();
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('focusin', onFocusIn);
      if (triggerRef.current?.isConnected) triggerRef.current.focus();
      triggerRef.current = null;
    };
  }, [Boolean(active)]);

  if (!trailers.length) return null;

  return (
    <section className="nf-detail-pad nf-trailers" aria-labelledby={sectionTitleId}>
      <h2 id={sectionTitleId} className="nf-detail-h2">Trailers and clips</h2>
      <div className="nf-trailer-list">
        {trailers.map(trailer => (
          <button
            type="button"
            className="nf-trailer-card"
            key={trailer.id}
            onClick={event => {
              triggerRef.current = event.currentTarget;
              setActive(trailer);
            }}
          >
            <span className="nf-trailer-play" aria-hidden="true">▶</span>
            <span>
              <b>{trailer.name}</b>
              <small>{trailer.official ? 'Official' : 'YouTube'} · {trailer.type}</small>
            </span>
          </button>
        ))}
      </div>
      {active && (
        <div
          className="nf-trailer-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby={dialogTitleId}
          onPointerDown={event => {
            if (event.target === event.currentTarget) setActive(null);
          }}
        >
          <div className="nf-trailer-dialog" ref={dialogRef} tabIndex={-1}>
            <div className="nf-trailer-dialog-head">
              <b id={dialogTitleId}>{active.name}</b>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => setActive(null)}
                aria-label={'Close ' + title + ' trailer'}
              >
                Close
              </button>
            </div>
            <div className="nf-trailer-video">
              <iframe
                src={'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(active.key) + '?autoplay=1&rel=0'}
                title={title + ' — ' + active.name}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
