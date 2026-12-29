import React from 'react';

/**
 * Com "Site para computador" ligado, o Chrome do celular ignora a largura da tela e mostra tudo minúsculo.
 * O app não consegue desligar isso, mas consegue perceber: a página fica bem mais larga que o aparelho.
 */
const inDesktopMode = () =>
  window.matchMedia('(pointer: coarse)').matches &&
  Math.min(screen.width, screen.height) < 600 &&
  window.innerWidth > Math.max(screen.width, screen.height * 0.6) * 1.3;

const DesktopModeHint: React.FC = () =>
  inDesktopMode() ? (
    <p role="alert" className="px-6 py-5 text-3xl leading-snug text-amber-900 bg-amber-100">
      O Chrome está no modo "Site para computador", que deixa as letras pequenas. Abra este site no Chrome, toque nos
      três pontos e desmarque "Site para computador". Depois feche e abra o app.
    </p>
  ) : null;

export default DesktopModeHint;
