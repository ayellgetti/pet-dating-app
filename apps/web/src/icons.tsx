import type { ReactNode } from 'react';

/** One line-icon family, drawn on a 24 by 24 grid. Always decorative: the words beside them carry the meaning. */
const icon = (shapes: ReactNode) =>
  function Icon({ className = 'h-6 w-6' }: { className?: string }) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
        focusable="false"
      >
        {shapes}
      </svg>
    );
  };

export const Compass = icon(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="m15.5 8.5-2 5-5 2 2-5z" />
  </>,
);
export const Chat = icon(<path d="M4 5h16v11H9l-5 4z" />);
export const Paw = icon(
  <>
    <path d="M12 12.5c-2.8 0-5 2.6-5 4.6 0 1.4 1.1 2.1 2.4 2.1 1 0 1.6-.5 2.6-.5s1.6.5 2.6.5c1.3 0 2.4-.7 2.4-2.1 0-2-2.2-4.6-5-4.6z" />
    <circle cx="5.5" cy="11" r="1.7" />
    <circle cx="9" cy="6.5" r="1.7" />
    <circle cx="15" cy="6.5" r="1.7" />
    <circle cx="18.5" cy="11" r="1.7" />
  </>,
);
export const Person = icon(
  <>
    <circle cx="12" cy="8" r="4" />
    <path d="M4.5 20c1-4 4-6 7.5-6s6.5 2 7.5 6" />
  </>,
);
export const Shield = icon(<path d="M12 3l8 3v6c0 4.5-3.2 7.7-8 9-4.8-1.3-8-4.5-8-9V6z" />);
export const Bell = icon(
  <>
    <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" />
    <path d="M10 21h4" />
  </>,
);
export const Heart = icon(<path d="M12 20S3.5 15 3.5 9.2A4.7 4.7 0 0 1 12 6.4a4.7 4.7 0 0 1 8.5 2.8C20.5 15 12 20 12 20z" />);
export const Cross = icon(<path d="M6 6l12 12M18 6 6 18" />);
export const Bookmark = icon(<path d="M6 4h12v17l-6-4-6 4z" />);
export const Back = icon(<path d="M15 5l-7 7 7 7" />);
export const Send = icon(<path d="M4 12 20 4l-5 16-3-7z" />);
export const Dots = icon(<path d="M12 5h.01M12 12h.01M12 19h.01" />);
export const Filter = icon(<path d="M4 7h16M7 12h10M10 17h4" />);
export const Search = icon(
  <>
    <circle cx="11" cy="11" r="6" />
    <path d="m16 16 4 4" />
  </>,
);
export const Camera = icon(
  <>
    <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
    <circle cx="12" cy="13" r="3.5" />
  </>,
);
export const Calendar = icon(
  <>
    <rect x="4" y="5" width="16" height="16" rx="2" />
    <path d="M8 3v4M16 3v4M4 10h16" />
  </>,
);
