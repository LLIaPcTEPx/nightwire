export interface ItemKind {
  id: string;
  emoji: string;
  name: string;
  group?: string;
}

/** Desk clutter. Items sharing a `group` look alike and are used as tricky decoys. */
export const ITEM_KINDS: ItemKind[] = [
  { id: "key", emoji: "🔑", name: "Ключ", group: "keys" },
  { id: "old-key", emoji: "🗝️", name: "Старинный ключ", group: "keys" },
  { id: "lock", emoji: "🔐", name: "Замок с ключом", group: "keys" },
  { id: "padlock", emoji: "🔒", name: "Замок", group: "keys" },
  { id: "floppy", emoji: "💾", name: "Дискета", group: "discs" },
  { id: "cd", emoji: "💿", name: "Компакт-диск", group: "discs" },
  { id: "dvd", emoji: "📀", name: "DVD-диск", group: "discs" },
  { id: "pen", emoji: "🖊️", name: "Ручка", group: "write" },
  { id: "pencil", emoji: "✏️", name: "Карандаш", group: "write" },
  { id: "pushpin", emoji: "📌", name: "Канцелярская кнопка", group: "write" },
  { id: "paperclip", emoji: "📎", name: "Скрепка", group: "write" },
  { id: "phone", emoji: "📱", name: "Смартфон", group: "devices" },
  { id: "pager", emoji: "📟", name: "Пейджер", group: "devices" },
  { id: "calculator", emoji: "🧮", name: "Счёты", group: "devices" },
  { id: "mouse", emoji: "🖱️", name: "Мышь", group: "pc" },
  { id: "keyboard", emoji: "⌨️", name: "Клавиатура", group: "pc" },
  { id: "joystick", emoji: "🕹️", name: "Джойстик", group: "pc" },
  { id: "battery", emoji: "🔋", name: "Батарейка", group: "power" },
  { id: "plug", emoji: "🔌", name: "Штекер", group: "power" },
  { id: "bulb", emoji: "💡", name: "Лампочка", group: "power" },
  { id: "flashlight", emoji: "🔦", name: "Фонарик", group: "power" },
  { id: "wrench", emoji: "🔧", name: "Гаечный ключ", group: "tools" },
  { id: "bolt", emoji: "🔩", name: "Болт", group: "tools" },
  { id: "gear", emoji: "⚙️", name: "Шестерёнка", group: "tools" },
  { id: "hammer", emoji: "🔨", name: "Молоток", group: "tools" },
  { id: "magnet", emoji: "🧲", name: "Магнит", group: "tools" },
  { id: "headphones", emoji: "🎧", name: "Наушники" },
  { id: "camera", emoji: "📷", name: "Фотоаппарат" },
  { id: "card", emoji: "💳", name: "Банковская карта", group: "money" },
  { id: "coin", emoji: "🪙", name: "Монета", group: "money" },
  { id: "gem", emoji: "💎", name: "Кристалл", group: "money" },
  { id: "stopwatch", emoji: "⏱️", name: "Секундомер" },
  { id: "puzzle", emoji: "🧩", name: "Пазл" },
  { id: "dice", emoji: "🎲", name: "Игральный кубик" },
  { id: "coffee", emoji: "☕", name: "Кружка кофе" },
  { id: "cookie", emoji: "🍪", name: "Печенье" },
  { id: "box", emoji: "📦", name: "Коробка" },
  { id: "receipt", emoji: "🧾", name: "Чек" },
  { id: "antenna", emoji: "📡", name: "Антенна" },
  { id: "microscope", emoji: "🔬", name: "Микроскоп" },
  { id: "scissors", emoji: "✂️", name: "Ножницы" },
  { id: "satellite", emoji: "🛰️", name: "Спутник" },
];

export interface DeskItem {
  uid: number;
  kind: ItemKind;
  /** Position of the item centre in table pixels. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  spin: number;
  size: number;
  z: number;
}

function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

/**
 * Builds a fresh, random desk: exactly one target item, a few look-alikes from
 * the same group and lots of random clutter. The target is placed low in the
 * stack so it is usually partly buried.
 */
export function generateDesk(width: number, height: number, difficulty: number): { target: ItemKind; items: DeskItem[] } {
  const target = pick(ITEM_KINDS);
  const others = ITEM_KINDS.filter((kind) => kind.id !== target.id);
  const lookalikes = others.filter((kind) => target.group && kind.group === target.group);
  const total = Math.min(38, 20 + difficulty * 3 + Math.floor(Math.random() * 5));
  const kinds: ItemKind[] = [];

  for (let index = 0; index < Math.min(lookalikes.length * 2, 5); index += 1) kinds.push(pick(lookalikes));
  while (kinds.length < total - 1) kinds.push(pick(others));

  // Shuffle the decoys, then bury the target in the lower third of the stack.
  for (let index = kinds.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [kinds[index], kinds[swap]] = [kinds[swap], kinds[index]];
  }
  const buryAt = Math.floor(Math.random() * Math.max(1, Math.floor(kinds.length / 3)));
  kinds.splice(buryAt, 0, target);

  const margin = 56;
  const centerX = width / 2;
  const centerY = height / 2;
  const items = kinds.map((kind, index) => {
    // Clump items toward the middle so they overlap like a messy pile.
    const spreadX = (Math.random() + Math.random() - 1) * (width / 2 - margin);
    const spreadY = (Math.random() + Math.random() - 1) * (height / 2 - margin);
    return {
      uid: index + 1,
      kind,
      x: Math.max(margin, Math.min(width - margin, centerX + spreadX)),
      y: Math.max(margin, Math.min(height - margin, centerY + spreadY)),
      vx: 0,
      vy: 0,
      rotation: Math.random() * 360,
      spin: 0,
      size: 72 + Math.random() * 24,
      z: index + 1,
    };
  });

  return { target, items };
}
