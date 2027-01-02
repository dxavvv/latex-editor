const PATHS = {
  menu: 'M3 6h18M3 12h18M3 18h18', play: 'M7 4l13 8-13 8z', stop: 'M6 6h12v12H6z', files: 'M4 5h6l2 2h8v12H4z', outline: 'M4 6h16M8 12h12M8 18h12M4 12h.01M4 18h.01',
  symbols: 'M6 19h3.5a7 7 0 1 1 5 0H18', plus: 'M12 5v14M5 12h14', upload: 'M12 16V4M7 9l5-5 5 5M4 20h16', download: 'M12 4v12M7 11l5 5 5-5M4 20h16', history: 'M4 12a8 8 0 1 0 2.5-5.8L4 8.5M4 4v4.5h4.5M12 8v4l3 2',
  share: 'M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1-1', search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L20 20', settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4.5v5M8 14.5v5',
  more: 'M5 12h.01M12 12h.01M19 12h.01', locate: 'M5 12h14M13 6l6 6-6 6', close: 'M6 6l12 12M18 6L6 18', folder: 'M4 6h6l2 2h8v11H4z', file: 'M6 3h8l4 4v14H6zM14 3v4h4', image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01', book: 'M5 4h13v16H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h11',
  table: 'M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14', list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01', print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z', math: 'M18 5H7l6 7-6 7h11', link: 'M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1-1', heading: 'M6 5v14M18 5v14M6 12h12',
};
export default function Icon({ name }) {
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>;
}
