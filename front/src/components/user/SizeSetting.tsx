import React, { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { getSize, saveSize, SIZES } from '../../utils/textSize';

const button =
  'p-3 rounded-xl border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 disabled:opacity-40';

const SizeSetting: React.FC = () => {
  const [size, setSize] = useState(getSize);
  const index = SIZES.indexOf(size);
  const change = (step: number) => {
    const next = SIZES[index + step];
    saveSize(next);
    setSize(next);
  };

  return (
    <section className="flex items-center justify-between gap-4 bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-4">
      <div>
        <h2 className="font-semibold text-gray-900 dark:text-white">Tamanho da tela</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">Letras e botões, só neste aparelho</p>
      </div>
      <div className="flex items-center gap-2">
        <button onClick={() => change(-1)} disabled={index === 0} aria-label="Diminuir" className={button}>
          <Minus className="h-4 w-4" />
        </button>
        <span role="status" className="w-12 text-center font-semibold text-gray-900 dark:text-white">{size}%</span>
        <button onClick={() => change(1)} disabled={index === SIZES.length - 1} aria-label="Aumentar" className={button}>
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
};

export default SizeSetting;
