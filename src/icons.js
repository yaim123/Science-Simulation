const icons = {
  zap: '<path d="M13 2 4.5 13H11l-1 9 9.5-12H13l1-8Z"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.2 9a2.8 2.8 0 0 1 5.5.5c0 1.7-2.7 2.1-2.7 3.7m0 3.2h.01"/>',
  maximize: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
  minimize: '<path d="M4 9h5V4m11 5h-5V4M9 20v-5H4m11 5v-5h5"/>',
  line: '<path d="M12 3v18m-4-4 4 4 4-4M8 7l4-4 4 4"/>',
  loop: '<path d="M6 21h3l2-3a7 7 0 1 1 3 0l2 3h3"/>',
  magnet: '<path d="M4 12a8 8 0 0 1 16 0v7h-5v-7a3 3 0 0 0-6 0v7H4v-7Zm0 3h5m6 0h5"/>',
  motor: '<rect x="4" y="7" width="14" height="10" rx="2.5"/><path d="M1.5 12H4m14 0h4.5M8 7V4h6v3m-4 3-1 2h3l-1 2"/>',
  box: '<path d="m12 3 8.5 4.8v8.4L12 21l-8.5-4.8V7.8L12 3Zm0 9 8.5-4.2M12 12 3.5 7.8M12 12v9m0-13.8 4.2 2.4"/>',
  reset: '<path d="M4 11a8 8 0 1 1 1.9 6.1M4 5v6h6"/>',
  mouse: '<rect x="6.5" y="3" width="11" height="18" rx="5.5"/><path d="M12 6.5v3"/>',
  settings: '<path d="M4 6h3m4 0h9M4 12h9m4 0h3M4 18h4m4 0h8"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>',
  power: '<path d="M12 3v8M7 5.5a8 8 0 1 0 10 0"/>',
  reverse: '<path d="M4 7h15m-4-4 4 4-4 4m5 6H5m4-4-4 4 4 4"/>',
  eye: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.4"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
  arrow: '<path d="M3.5 12h16m-5.5-5.5 5.5 5.5-5.5 5.5"/>',
  bulb: '<path d="M9 18h6m-5 3h4M7.5 13.5a6 6 0 1 1 9 0c-1 1-1.5 1.5-1.5 2.5H9c0-1-.5-1.5-1.5-2.5Z"/>',
  book: '<path d="M12 6c-3-2-6-2-9-1v13c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v13"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  play: '<path d="m8 5 12 7-12 7V5Z"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="2.8"/>',
  step: '<path d="m5 5 11 7-11 7V5Zm14 0v14"/>',
  zoom: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5m-9.5-12v5M8 10.5h5"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
};

export function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
}

export function renderIcons(root) {
  for (const slot of root.querySelectorAll('[data-icon]')) slot.innerHTML = icon(slot.dataset.icon);
}
