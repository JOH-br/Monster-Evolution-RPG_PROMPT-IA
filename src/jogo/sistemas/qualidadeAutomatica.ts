import { AutoQuality, QUALITY_LABEL } from '../../core/quality';
import type { Game } from '../../game';
import type { SistemaDoJogo } from '../sistema';

import { t } from '../../i18n';
/**
 * Qualidade automática (fase 15), no formato de sistema (fase 35): se o FPS cai por um tempo,
 * baixa um nível de qualidade e avisa. Serve de exemplo curto de sistema com estado próprio.
 */
export function qualidadeAutomatica(): SistemaDoJogo<Game> {
  const auto = new AutoQuality();
  return {
    id: 'qualidade-automatica',
    update(jogo, dt) {
      if (!jogo.settings.graphics.autoQuality || jogo.mode !== 'playing') return;
      const lower = auto.update(dt, jogo.fps.value, jogo.settings.graphics.quality);
      if (!lower) return;
      jogo.applySettings({ ...jogo.settings, graphics: { ...jogo.settings.graphics, quality: lower } });
      jogo.toast(t('jogo.qualidadeAutomatica.qualidadeAutomatica.jogo_estava_lento_qualidade', { valor: QUALITY_LABEL[lower] }), 'info');
    },
    aoMudarConfiguracoes(jogo) {
      if (!jogo.settings.graphics.autoQuality) auto.reset();
    },
  };
}
