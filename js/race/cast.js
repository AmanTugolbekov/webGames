// Гонщики и предметы: общие для телефона и большого экрана.
export const RACERS = [
  { id: "ded", name: "Дед Мороз", color: "#E3203C" },
  { id: "sneg", name: "Снегурочка", color: "#4FB4FF" },
  { id: "snow", name: "Снеговик", color: "#21B08B" },
  { id: "bars", name: "Снежный барс", color: "#8C6BE8" },
  { id: "fox", name: "Лиса", color: "#FF8A1F" },
  { id: "batyr", name: "Батыр", color: "#2443D6" },
  { id: "deer", name: "Олень", color: "#A8623A" },
  { id: "mandarin", name: "Мандарин", color: "#FFC21A" },
];
export const ITEMS = {
  snow: ["Снежок", "#BFE6FF", '<circle cx="12" cy="13" r="8" fill="#fff"/><path d="M6 15a7 7 0 0 0 11 3" fill="none" stroke="#9CCDF2" stroke-width="2" stroke-linecap="round"/><path d="M2 4h5M1 8h4M8 2h3" stroke="#fff" stroke-width="2" stroke-linecap="round"/>'],
  turbo: ["Турбо", "#FF9F45", '<path d="M13 1 4 14h6l-2 9 11-14h-7z" fill="#fff"/>'],
  ice: ["Лёд", "#6FD3F2", '<path d="M3 17l3-6 6-2 6 3 3 5-4 4H7z" fill="#fff"/><path d="M8 13l3 3 5-3" fill="none" stroke="#8CCBE8" stroke-width="2" stroke-linejoin="round"/>'],
  shield: ["Щит", "#5BD39B", '<path d="M12 2l8 3v7c0 5-4 8-8 10-4-2-8-5-8-10V5z" fill="#fff"/><path d="M8 12l3 3 5-6" fill="none" stroke="#21A06B" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"/>'],
  pop: ["Хлопушка", "#FF6FA0", '<path d="M3 21l5-13 8 8z" fill="#fff"/><path d="M13 7c0-3 3-2 3-5M17 11c3 0 2-3 5-3M15 9l4-4" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/><circle cx="21" cy="14" r="1.500" fill="#fff"/><circle cx="10" cy="3" r="1.500" fill="#fff"/>'],
  storm: ["Метель", "#7C8CF8", '<path d="M10.800 1h2.400v22h-2.400zM1.900 7.500l1.200-2 19 11-1.200 2zM20.900 5.500l1.200 2-19 11-1.200-2z" fill="#fff"/>'],
};
export const icon = (id) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ITEMS[id][2]}</svg>`;
// Где на картинке гонщика находится лицо (доли ширины и высоты): туда на телефоне ложится фото.
export const FACE_SPOT = { x: 0.5, y: 0.404, w: 0.235, h: 0.235 };
