export interface PasscodeIcon {
  id: string;
  emoji: string;
  label: string;
}

export const PASSCODE_ICONS: PasscodeIcon[] = [
  { id: 'burger', emoji: '🍔', label: 'バーガー' },
  { id: 'fries', emoji: '🍟', label: 'ポテト' },
  { id: 'cheese', emoji: '🧀', label: 'チーズ' },
  { id: 'tomato', emoji: '🍅', label: 'トマト' },
  { id: 'lettuce', emoji: '🥬', label: 'レタス' },
  { id: 'chicken', emoji: '🍗', label: 'チキン' },
  { id: 'lemon', emoji: '🍋', label: 'レモン' },
  { id: 'cola', emoji: '🥤', label: 'コーラ' },
  { id: 'orange', emoji: '🍊', label: 'オレンジ' },
  { id: 'shake', emoji: '🍦', label: 'シェイク' },
  { id: 'onion', emoji: '🧅', label: 'オニオン' },
  { id: 'pie', emoji: '🥧', label: 'パイ' },
];

export const PEER_ID_PREFIX = 'mamena-burger-v1-';

export function buildPeerIdFromPasscode(codes: string[]): string {
  return `${PEER_ID_PREFIX}${codes.join('-')}`;
}

export function generateRandomPasscode(): string[] {
  const result: string[] = [];
  for (let i = 0; i < 3; i++) {
    const pick = PASSCODE_ICONS[Math.floor(Math.random() * PASSCODE_ICONS.length)];
    result.push(pick.id);
  }
  return result;
}

export function formatPasscodeEmojis(codes: string[]): string {
  return codes
    .map((id) => PASSCODE_ICONS.find((p) => p.id === id)?.emoji ?? '❓')
    .join(' ');
}
