const P: Record<string, string> = {
  home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  compass: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z',
  heart: 'M12 20s-7-4.6-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.4-7 10-7 10z',
  bell: 'M6 9a6 6 0 1 1 12 0c0 6 2 7 2 7H4s2-1 2-7zM10 20a2 2 0 0 0 4 0',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5',
  play: 'M7 4.5v15l13-7.5z', pause: 'M7 4h4v16H7zM13 4h4v16h-4z',
  share: 'M12 3v12M7 8l5-5 5 5M5 14v6h14v-6', shareNodes: 'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 10.5l6.8-4M8.6 13.5l6.8 4', gamepad: 'M6.5 18h11a4 4 0 0 0 3.8-5.2l-1.7-5.7A4 4 0 0 0 15.8 4H8.2a4 4 0 0 0-3.8 3.1l-1.7 5.7A4 4 0 0 0 6.5 18zM8 10v4M6 12h4M16.5 11h.01M19 13h.01', bookmark: 'M6 3h12v18l-6-4-6 4z', check: 'M5 12l5 5 9-10', x: 'M6 6l12 12M18 6L6 18',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20a7 7 0 0 1 14 0M17 4a3.5 3.5 0 0 1 0 7M18 20a7 7 0 0 0-3-5.7',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
  chevron: 'M9 6l6 6-6 6', menu: 'M4 6h16M4 12h16M4 18h16', copy: 'M9 9h11v11H9zM5 15V4h11',
  send: 'M3 11l18-8-8 18-2-8z', flag: 'M5 21V4M5 4h12l-2 4 2 4H5', block: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', plus: 'M12 5v14M5 12h14', settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-2-4-2 1-2-1-1-2h-4l-1 2-2 1-2-1-2 4 2 1v2l-2 1 2 4 2-1 2 1 1 2h4l1-2 2-1 2 1 2-4-2-1z',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5v.5', warn: 'M12 3l10 18H2zM12 10v5M12 18v.5',
  car: 'M4 14l2-6h12l2 6v4h-3v-2H7v2H4zM7 14h.01M17 14h.01', arrow: 'M12 5v14M6 11l6-6 6 6', logout: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z', wand: 'M4 20L16 8M14 4l1 2 2 1-2 1-1 2-1-2-2-1 2-1zM19 12l.7 1.3L21 14l-1.3.7L19 16l-.7-1.3L17 14l1.3-.7z',
  sun: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4-1.4M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0z',
  moon: 'M20.8 13A8.5 8.5 0 0 1 11 3.2 8.8 8.8 0 1 0 20.8 13z',
  trophy: 'M7 4h10v4a5 5 0 0 1-10 0V4zM7 6H4v2a5 5 0 0 0 5 5M17 6h3v2a5 5 0 0 1-5 5M12 13v5M8 21h8M9 18h6',
  sparkles: 'M12 3l1.2 4.8L18 9l-4.8 1.2L12 15l-1.2-4.8L6 9l4.8-1.2zM19 15l.7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7z', camera: 'M4 8h3l1.5-2h7L17 8h3v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
};
export function Icon({ name, size = 22, label }: { name: string; size?: number; label?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false">
      <path d={P[name] ?? P.info} />
    </svg>
  );
}
