/** Tamanho de tudo na tela (textos, botões e espaços), escolhido em cada aparelho. */
const KEY = 'tamanhoTela';
export const SIZES = [85, 90, 95, 100, 105, 110, 115, 120];

export function getSize(): number {
  const saved = Number(localStorage.getItem(KEY));
  return SIZES.includes(saved) ? saved : 100;
}

export function applySize(size = getSize()) {
  // Em porcentagem, continua respeitando o tamanho de fonte configurado no celular.
  document.documentElement.style.fontSize = size === 100 ? '' : `${size}%`;
}

export function saveSize(size: number) {
  localStorage.setItem(KEY, String(size));
  applySize(size);
}
