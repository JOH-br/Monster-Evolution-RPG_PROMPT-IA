import type { ElementId } from './elements';
import type { LineageId } from './lineages';
import type { EarStyle, HornStyle, MonsterLook, SpeciesDef } from './species';

import { L, ativarTextos } from '../i18n';
/**
 * Evolved forms. Stage 2 (level 5) has three paths per lineage:
 *  - A: the lineage's natural path;
 *  - B: elemental, when the lineage's main element burns strong;
 *  - S: sombrio, for a monster that was neglected or fainted a lot.
 * Stage 3 (level 9): Nobre (well cared for) or Bravio (hard life).
 */
export type FormKind = 'A' | 'B' | 'S' | 'nobre' | 'bravio';

export type EvolvedId =
  | 'garrafuria'
  | 'fornalhudo'
  | 'carvoril'
  | 'brasaduque'
  | 'vulcarrao'
  | 'velaluz'
  | 'clarivel'
  | 'eclipsito'
  | 'solenarca'
  | 'fulgurante'
  | 'cascomar'
  | 'marejante'
  | 'lodacal'
  | 'talassor'
  | 'ressacao'
  | 'esgueirim'
  | 'breumorfo'
  | 'vazioso'
  | 'noctarca'
  | 'pesadelao'
  | 'galopluma'
  | 'ciclonete'
  | 'tormentil'
  | 'zefirarca'
  | 'furacudo'
  | 'rochaco'
  | 'sismorfo'
  | 'ruinito'
  | 'montarca'
  | 'desmoronte';

export interface EvolvedDef extends Omit<SpeciesDef, 'id' | 'stage'> {
  id: EvolvedId;
  stage: 2 | 3;
  form: FormKind;
}

const look = (
  body: number,
  belly: number,
  accent: number,
  core: number,
  horns: HornStyle,
  ears: EarStyle,
  earScale: number,
  tailScale: number,
  bodyScale: [number, number, number],
): MonsterLook => ({ body, belly, accent, core, horns, ears, earScale, tailScale, bodyScale });

const f = (id: EvolvedId, name: string, lineage: LineageId, form: FormKind, element: ElementId, description: string, lk: MonsterLook): EvolvedDef => ({
  id,
  name,
  lineage,
  stage: form === 'nobre' || form === 'bravio' ? 3 : 2,
  form,
  element,
  description,
  look: lk,
});

export const FORMS: Record<EvolvedId, EvolvedDef> = {
  // Fera: fogo/terra, força/defesa
  garrafuria: f(
    'garrafuria',
    L('criaturas.forms.garrafuria.name'),
    'fera',
    'A',
    'terra',
    L('criaturas.forms.garrafuria.description'),
    look(0xb0582f, 0xf5d0a0, 0xf2ead8, 0xff8a3d, 'chifres', 'orelha', 1, 1.3, [1.15, 0.95, 1.15]),
  ),
  fornalhudo: f(
    'fornalhudo',
    L('criaturas.forms.fornalhudo.name'),
    'fera',
    'B',
    'fogo',
    L('criaturas.forms.fornalhudo.description'),
    look(0xe0502a, 0xffd27a, 0x4a1d12, 0xffd23a, 'chifres', 'orelha', 1.1, 1.4, [1.12, 1, 1.1]),
  ),
  carvoril: f(
    'carvoril',
    L('criaturas.forms.carvoril.name'),
    'fera',
    'S',
    'sombra',
    L('criaturas.forms.carvoril.description'),
    look(0x3a2e2a, 0x7d6458, 0xd94a2b, 0xff5a2a, 'chifres', 'orelha', 0.9, 1.4, [1.1, 0.95, 1.15]),
  ),
  brasaduque: f(
    'brasaduque',
    L('criaturas.forms.brasaduque.name'),
    'fera',
    'nobre',
    'fogo',
    L('criaturas.forms.brasaduque.description'),
    look(0xd9562c, 0xffe2b0, 0xffd76a, 0xfff0a0, 'coroa', 'orelha', 1.1, 1.5, [1.15, 1.05, 1.15]),
  ),
  vulcarrao: f(
    'vulcarrao',
    L('criaturas.forms.vulcarrao.name'),
    'fera',
    'bravio',
    'terra',
    L('criaturas.forms.vulcarrao.description'),
    look(0x6b3a26, 0xc98a5a, 0x2a1a14, 0xff6a1a, 'galhada', 'orelha', 0.9, 1.6, [1.25, 1, 1.2]),
  ),

  // Aurora: luz/fogo, mente/velocidade
  velaluz: f(
    'velaluz',
    L('criaturas.forms.velaluz.name'),
    'aurora',
    'A',
    'fogo',
    L('criaturas.forms.velaluz.description'),
    look(0xf7d9a0, 0xffffff, 0xff9f5a, 0xffe08a, 'antenas', 'asa', 1.1, 1, [0.95, 1.08, 0.95]),
  ),
  clarivel: f(
    'clarivel',
    L('criaturas.forms.clarivel.name'),
    'aurora',
    'B',
    'luz',
    L('criaturas.forms.clarivel.description'),
    look(0xfff1b8, 0xffffff, 0xffc94d, 0xffffe0, 'antenas', 'orelha', 1.2, 1, [1, 1.1, 1]),
  ),
  eclipsito: f(
    'eclipsito',
    L('criaturas.forms.eclipsito.name'),
    'aurora',
    'S',
    'sombra',
    L('criaturas.forms.eclipsito.description'),
    look(0x6b5a7a, 0xb8a8c8, 0xffc94d, 0x9a7cff, 'antenas', 'orelha', 1.1, 1, [0.95, 1.05, 0.95]),
  ),
  solenarca: f(
    'solenarca',
    L('criaturas.forms.solenarca.name'),
    'aurora',
    'nobre',
    'luz',
    L('criaturas.forms.solenarca.description'),
    look(0xffe9a8, 0xffffff, 0xffb830, 0xffffff, 'coroa', 'asa', 1.3, 1.1, [1.05, 1.15, 1.05]),
  ),
  fulgurante: f(
    'fulgurante',
    L('criaturas.forms.fulgurante.name'),
    'aurora',
    'bravio',
    'fogo',
    L('criaturas.forms.fulgurante.description'),
    look(0xff9a5a, 0xffe6c8, 0xfff07a, 0xffd23a, 'galhada', 'asa', 1.2, 1.2, [1, 1.1, 1.05]),
  ),

  // Maré: água/luz, defesa/mente
  cascomar: f(
    'cascomar',
    L('criaturas.forms.cascomar.name'),
    'mare',
    'A',
    'luz',
    L('criaturas.forms.cascomar.description'),
    look(0x4f9fc9, 0xd8f1ff, 0x2a5f80, 0x9ff3ff, 'crista', 'barbatana', 1.2, 1.1, [1.2, 0.95, 1.2]),
  ),
  marejante: f(
    'marejante',
    L('criaturas.forms.marejante.name'),
    'mare',
    'B',
    'agua',
    L('criaturas.forms.marejante.description'),
    look(0x3f8fe0, 0xc8ecff, 0x1f5a9f, 0x7ff0ff, 'crista', 'barbatana', 1.4, 1.4, [1.12, 1, 1.12]),
  ),
  lodacal: f(
    'lodacal',
    L('criaturas.forms.lodacal.name'),
    'mare',
    'S',
    'sombra',
    L('criaturas.forms.lodacal.description'),
    look(0x4a5a4a, 0x8a9a7a, 0x2a3a2a, 0x8aff9a, 'nenhum', 'barbatana', 1.2, 1.3, [1.18, 0.9, 1.18]),
  ),
  talassor: f(
    'talassor',
    L('criaturas.forms.talassor.name'),
    'mare',
    'nobre',
    'agua',
    L('criaturas.forms.talassor.description'),
    look(0x3a9ad9, 0xe0f6ff, 0xff8a9a, 0xbfffff, 'coroa', 'barbatana', 1.5, 1.4, [1.2, 1.05, 1.2]),
  ),
  ressacao: f(
    'ressacao',
    L('criaturas.forms.ressacao.name'),
    'mare',
    'bravio',
    'luz',
    L('criaturas.forms.ressacao.description'),
    look(0x2f6fa8, 0xe8f8ff, 0xf0f8ff, 0x7ff0ff, 'galhada', 'barbatana', 1.3, 1.5, [1.25, 1, 1.2]),
  ),

  // Umbra: sombra/água, velocidade/mente
  esgueirim: f(
    'esgueirim',
    L('criaturas.forms.esgueirim.name'),
    'umbra',
    'A',
    'agua',
    L('criaturas.forms.esgueirim.description'),
    look(0x3d3a5a, 0x7a76a0, 0x16142a, 0x7c9cff, 'chifres', 'orelha', 1.3, 1.5, [0.92, 1.08, 1]),
  ),
  breumorfo: f(
    'breumorfo',
    L('criaturas.forms.breumorfo.name'),
    'umbra',
    'B',
    'sombra',
    L('criaturas.forms.breumorfo.description'),
    look(0x221c38, 0x4a4270, 0x0e0b1a, 0xc07cff, 'chifres', 'asa', 1.3, 1.5, [0.98, 1.1, 1]),
  ),
  vazioso: f(
    'vazioso',
    L('criaturas.forms.vazioso.name'),
    'umbra',
    'S',
    'sombra',
    L('criaturas.forms.vazioso.description'),
    look(0x1a1a22, 0x3a3a48, 0x5a5a6a, 0xff4a6a, 'nenhum', 'orelha', 1.5, 1.6, [0.95, 1.1, 0.95]),
  ),
  noctarca: f(
    'noctarca',
    L('criaturas.forms.noctarca.name'),
    'umbra',
    'nobre',
    'sombra',
    L('criaturas.forms.noctarca.description'),
    look(0x2a2448, 0x6a62a0, 0xd8d0ff, 0xb090ff, 'coroa', 'asa', 1.4, 1.6, [1, 1.15, 1.05]),
  ),
  pesadelao: f(
    'pesadelao',
    L('criaturas.forms.pesadelao.name'),
    'umbra',
    'bravio',
    'agua',
    L('criaturas.forms.pesadelao.description'),
    look(0x1e2438, 0x4a5a80, 0x8a2a4a, 0x5ab0ff, 'galhada', 'orelha', 1.5, 1.7, [1.05, 1.15, 1.1]),
  ),

  // Ventania: vento/luz, velocidade/força
  galopluma: f(
    'galopluma',
    L('criaturas.forms.galopluma.name'),
    'ventania',
    'A',
    'luz',
    L('criaturas.forms.galopluma.description'),
    look(0xd8ecd0, 0xffffff, 0x5f9f6a, 0xf0ffd0, 'crista', 'asa', 1.3, 1.1, [0.98, 1.05, 1]),
  ),
  ciclonete: f(
    'ciclonete',
    L('criaturas.forms.ciclonete.name'),
    'ventania',
    'B',
    'vento',
    L('criaturas.forms.ciclonete.description'),
    look(0xe0f4ff, 0xffffff, 0x5fb4e8, 0xbff0ff, 'crista', 'asa', 1.5, 1.2, [0.95, 1.05, 0.98]),
  ),
  tormentil: f(
    'tormentil',
    L('criaturas.forms.tormentil.name'),
    'ventania',
    'S',
    'sombra',
    L('criaturas.forms.tormentil.description'),
    look(0x6a7080, 0xa8b0c0, 0x3a3f4a, 0xd0e0ff, 'antenas', 'asa', 1.3, 1.1, [1.05, 1, 1.05]),
  ),
  zefirarca: f(
    'zefirarca',
    L('criaturas.forms.zefirarca.name'),
    'ventania',
    'nobre',
    'vento',
    L('criaturas.forms.zefirarca.description'),
    look(0xf0fbff, 0xffffff, 0x8fd0ff, 0xffffff, 'coroa', 'asa', 1.7, 1.2, [1, 1.1, 1]),
  ),
  furacudo: f(
    'furacudo',
    L('criaturas.forms.furacudo.name'),
    'ventania',
    'bravio',
    'luz',
    L('criaturas.forms.furacudo.description'),
    look(0x8fc0a0, 0xe8fff0, 0x2f6f4a, 0xe0ffd0, 'galhada', 'asa', 1.6, 1.3, [1.1, 1.05, 1.1]),
  ),

  // Rochedo: terra/vento, defesa/força
  rochaco: f(
    'rochaco',
    L('criaturas.forms.rochaco.name'),
    'rochedo',
    'A',
    'vento',
    L('criaturas.forms.rochaco.description'),
    look(0x8a847a, 0xc8c2b6, 0x5a5248, 0xffc46b, 'chifres', 'orelha', 0.8, 0.8, [1.25, 0.95, 1.2]),
  ),
  sismorfo: f(
    'sismorfo',
    L('criaturas.forms.sismorfo.name'),
    'rochedo',
    'B',
    'terra',
    L('criaturas.forms.sismorfo.description'),
    look(0xa0784a, 0xd8c09a, 0x5a3e22, 0xffa63d, 'chifres', 'orelha', 0.8, 0.9, [1.28, 0.95, 1.22]),
  ),
  ruinito: f(
    'ruinito',
    L('criaturas.forms.ruinito.name'),
    'rochedo',
    'S',
    'sombra',
    L('criaturas.forms.ruinito.description'),
    look(0x4f5248, 0x8a8c80, 0x2a2c26, 0x9aff6a, 'nenhum', 'orelha', 0.8, 0.9, [1.25, 0.9, 1.2]),
  ),
  montarca: f(
    'montarca',
    L('criaturas.forms.montarca.name'),
    'rochedo',
    'nobre',
    'terra',
    L('criaturas.forms.montarca.description'),
    look(0x9a9488, 0xe0dacc, 0x7fd0e8, 0xbff0ff, 'coroa', 'orelha', 0.9, 0.9, [1.3, 1.05, 1.25]),
  ),
  desmoronte: f(
    'desmoronte',
    L('criaturas.forms.desmoronte.name'),
    'rochedo',
    'bravio',
    'vento',
    L('criaturas.forms.desmoronte.description'),
    look(0x6a5a48, 0xb0a08a, 0x3a3026, 0xff8a3d, 'galhada', 'orelha', 0.8, 1, [1.35, 1, 1.3]),
  ),
};

export const FORM_IDS = Object.keys(FORMS) as EvolvedId[];

export const formOf = (lineage: LineageId, form: FormKind): EvolvedDef =>
  FORM_IDS.map((id) => FORMS[id]).find((d) => d.lineage === lineage && d.form === form) as EvolvedDef;

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(FORMS, FORM_IDS);
