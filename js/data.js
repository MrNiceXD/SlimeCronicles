/* ============================================================================
 * js/data.js
 * Dados compilados diretamente do Compêndio (18 Tipos, 25 Naturezas,
 * 6 Grupos de Crescimento, Espécies, Golpes, Orbes e Mecânicas de Geração).
 * ============================================================================ */
(function (global) {
  'use strict';

  const TYPES = [
    'Normal', 'Fogo', 'Água', 'Elétrico', 'Grama', 'Gelo',
    'Lutador', 'Veneno', 'Terra', 'Voador', 'Psíquico', 'Inseto',
    'Pedra', 'Fantasma', 'Dragão', 'Noturno', 'Aço', 'Fada'
  ];

  // Abreviações curtas para a tabela 18x18
  const TYPE_SHORT = {
    Normal: 'NOR', Fogo: 'FOG', 'Água': 'ÁGU', 'Elétrico': 'ELÉ',
    Grama: 'GRA', Gelo: 'GEL', Lutador: 'LUT', Veneno: 'VEN',
    Terra: 'TER', Voador: 'VOA', 'Psíquico': 'PSÍ', Inseto: 'INS',
    Pedra: 'PED', Fantasma: 'FAN', 'Dragão': 'DRA', Noturno: 'NOT',
    'Aço': 'AÇO', Fada: 'FAD'
  };

  // Matriz exata extraída das páginas 2 e 3 do PDF
  const TYPE_CHART = {
    Normal: {
      super: [],
      notVery: ['Pedra', 'Aço'],
      immune: ['Fantasma']
    },
    Fogo: {
      super: ['Grama', 'Gelo', 'Inseto', 'Aço'],
      notVery: ['Fogo', 'Água', 'Pedra', 'Dragão'],
      immune: []
    },
    'Água': {
      super: ['Fogo', 'Terra', 'Pedra'],
      notVery: ['Água', 'Grama', 'Dragão'],
      immune: []
    },
    'Elétrico': {
      super: ['Água', 'Voador'],
      notVery: ['Elétrico', 'Grama', 'Dragão'],
      immune: ['Terra']
    },
    Grama: {
      super: ['Água', 'Terra', 'Pedra'],
      notVery: ['Fogo', 'Grama', 'Veneno', 'Voador', 'Inseto', 'Dragão', 'Aço'],
      immune: []
    },
    Gelo: {
      super: ['Grama', 'Terra', 'Voador', 'Dragão'],
      notVery: ['Fogo', 'Água', 'Gelo', 'Aço'],
      immune: []
    },
    Lutador: {
      super: ['Normal', 'Gelo', 'Pedra', 'Noturno', 'Aço'],
      notVery: ['Veneno', 'Voador', 'Psíquico', 'Inseto', 'Fada'],
      immune: ['Fantasma']
    },
    Veneno: {
      super: ['Grama', 'Fada'],
      notVery: ['Veneno', 'Terra', 'Pedra', 'Fantasma'],
      immune: ['Aço']
    },
    Terra: {
      super: ['Fogo', 'Elétrico', 'Veneno', 'Pedra', 'Aço'],
      notVery: ['Grama', 'Inseto'],
      immune: ['Voador']
    },
    Voador: {
      super: ['Grama', 'Lutador', 'Inseto'],
      notVery: ['Elétrico', 'Pedra', 'Aço'],
      immune: []
    },
    'Psíquico': {
      super: ['Lutador', 'Veneno'],
      notVery: ['Psíquico', 'Aço'],
      immune: ['Noturno']
    },
    Inseto: {
      super: ['Grama', 'Psíquico', 'Noturno'],
      notVery: ['Fogo', 'Lutador', 'Veneno', 'Voador', 'Fantasma', 'Aço', 'Fada'],
      immune: []
    },
    Pedra: {
      super: ['Fogo', 'Gelo', 'Voador', 'Inseto'],
      notVery: ['Lutador', 'Terra', 'Aço'],
      immune: []
    },
    Fantasma: {
      super: ['Psíquico', 'Fantasma'],
      notVery: ['Noturno'],
      immune: ['Normal']
    },
    'Dragão': {
      super: ['Dragão'],
      notVery: ['Aço'],
      immune: ['Fada']
    },
    Noturno: {
      super: ['Psíquico', 'Fantasma'],
      notVery: ['Lutador', 'Noturno', 'Fada'],
      immune: []
    },
    'Aço': {
      super: ['Gelo', 'Pedra', 'Fada'],
      notVery: ['Fogo', 'Água', 'Elétrico', 'Aço'],
      immune: []
    },
    Fada: {
      super: ['Lutador', 'Dragão', 'Noturno'],
      notVery: ['Fogo', 'Veneno', 'Aço'],
      immune: []
    }
  };

  const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  const STAT_LABELS = {
    hp: 'HP',
    atk: 'Ataque',
    def: 'Defesa',
    spa: 'Atq. Esp.',
    spd: 'Def. Esp.',
    spe: 'Velocidade'
  };

  // 25 Naturezas oficiais (5 neutras + 20 com +10% / -10%)
  const NATURES = [
    // Neutras
    { id: 'hardy', name: 'Resistente', up: null, down: null },
    { id: 'docile', name: 'Dócil', up: null, down: null },
    { id: 'serious', name: 'Séria', up: null, down: null },
    { id: 'bashful', name: 'Tímida', up: null, down: null },
    { id: 'quirky', name: 'Peculiar', up: null, down: null },
    // +Atk
    { id: 'lonely', name: 'Solitária', up: 'atk', down: 'def' },
    { id: 'brave', name: 'Brava', up: 'atk', down: 'spe' },
    { id: 'adamant', name: 'Firme', up: 'atk', down: 'spa' },
    { id: 'naughty', name: 'Travessa', up: 'atk', down: 'spd' },
    // +Def
    { id: 'bold', name: 'Ousada', up: 'def', down: 'atk' },
    { id: 'relaxed', name: 'Tranquila', up: 'def', down: 'spe' },
    { id: 'impish', name: 'Astuta', up: 'def', down: 'spa' },
    { id: 'lax', name: 'Relaxada', up: 'def', down: 'spd' },
    // +SpA
    { id: 'modest', name: 'Modesta', up: 'spa', down: 'atk' },
    { id: 'mild', name: 'Branda', up: 'spa', down: 'def' },
    { id: 'quiet', name: 'Quieta', up: 'spa', down: 'spe' },
    { id: 'rash', name: 'Imprudente', up: 'spa', down: 'spd' },
    // +SpD
    { id: 'calm', name: 'Calma', up: 'spd', down: 'atk' },
    { id: 'gentle', name: 'Gentil', up: 'spd', down: 'def' },
    { id: 'sassy', name: 'Atrevida', up: 'spd', down: 'spe' },
    { id: 'careful', name: 'Cuidadosa', up: 'spd', down: 'spa' },
    // +Spe
    { id: 'timid', name: 'Medrosa', up: 'spe', down: 'atk' },
    { id: 'hasty', name: 'Apressada', up: 'spe', down: 'def' },
    { id: 'jolly', name: 'Alegre', up: 'spe', down: 'spa' },
    { id: 'naive', name: 'Ingênua', up: 'spe', down: 'spd' }
  ];

  // 6 Grupos de Crescimento (página 4 do PDF)
  const GROWTH_GROUPS = {
    erratic: { id: 'erratic', name: 'Errático', totalLv100: 600000 },
    fast: { id: 'fast', name: 'Rápido', totalLv100: 800000 },
    mediumFast: { id: 'mediumFast', name: 'Médio Rápido', totalLv100: 1000000 },
    mediumSlow: { id: 'mediumSlow', name: 'Médio Lento', totalLv100: 1059860 },
    slow: { id: 'slow', name: 'Lento', totalLv100: 1250000 },
    fluctuating: { id: 'fluctuating', name: 'Flutuante', totalLv100: 1640000 }
  };

  // Climas (afetam Fogo/Água/Gelo/Terra/Pedra em ×1.5 / ×0.5)
  const WEATHERS = {
    clear: { id: 'clear', name: 'Limpo', icon: '⛅', desc: 'Sem bônus de clima (×1,0).' },
    sun: { id: 'sun', name: 'Sol Forte', icon: '☀️', desc: 'Fogo ×1,5 · Água ×0,5.' },
    rain: { id: 'rain', name: 'Chuva', icon: '🌧️', desc: 'Água ×1,5 · Fogo ×0,5.' },
    snow: { id: 'snow', name: 'Neve', icon: '❄️', desc: 'Gelo ×1,5.' },
    sandstorm: { id: 'sandstorm', name: 'Temp. Areia', icon: '🌪️', desc: 'Terra ×1,5 · Pedra ×1,5.' }
  };

  // Condições de Status (Queimadura afeta dano físico ×0.5; todas afetam captura)
  const STATUS_INFO = {
    burn: { id: 'burn', name: 'Queimado', short: 'QUE', captureBonus: 1.5, css: 'status-burn' },
    paralyze: { id: 'paralyze', name: 'Paralisado', short: 'PAR', captureBonus: 1.5, css: 'status-paralyze' },
    poison: { id: 'poison', name: 'Envenenado', short: 'ENV', captureBonus: 1.5, css: 'status-poison' },
    sleep: { id: 'sleep', name: 'Dormindo', short: 'SON', captureBonus: 2.5, css: 'status-sleep' },
    freeze: { id: 'freeze', name: 'Congelado', short: 'CON', captureBonus: 2.5, css: 'status-freeze' }
  };

  // Cavaleiro (Jogador)
  const KNIGHT_BASE = {
    name: 'Cavaleiro',
    types: ['Normal'],
    baseStats: { hp: 58, atk: 68, def: 62, spa: 48, spd: 54, spe: 58 },
    growthGroup: 'mediumSlow'
  };

  // Variantes de Slime — TODAS estritamente do tipo NORMAL
  const SLIME_VARIANTS = {
    comum: {
      id: 'comum',
      name: 'Slime Comum',
      types: ['Normal'],
      baseStats: { hp: 46, atk: 40, def: 38, spa: 34, spd: 36, spe: 38 },
      baseExp: 54,
      catchRate: 190,
      evYield: { hp: 1 },
      growthGroup: 'mediumFast',
      palette: {
        body: '#f28fa8',
        light: '#ffd0dc',
        shade: '#b95370',
        outline: '#562134',
        cheek: '#ff6f91',
        eye: '#26141e'
      },
      moves: ['investida', 'gosma_normal'],
      scale: 1.0,
      lootTable: [
        { type: 'gold', min: 1, max: 4, chance: 0.70 },
        { type: 'item', id: 'anel_cobre', chance: 0.04 }
      ],
      desc: 'Gelatina rosada clássica do prado. Tipo estritamente Normal.'
    },
    veloz: {
      id: 'veloz',
      name: 'Slime Veloz',
      types: ['Normal'],
      baseStats: { hp: 40, atk: 44, def: 34, spa: 36, spd: 36, spe: 58 },
      baseExp: 64,
      catchRate: 165,
      evYield: { spe: 1 },
      growthGroup: 'fast',
      palette: {
        body: '#7dc4f0',
        light: '#cdeeff',
        shade: '#4684b5',
        outline: '#1d3c57',
        cheek: '#ffa2b8',
        eye: '#142333'
      },
      moves: ['investida', 'ataque_rapido'],
      scale: 0.92,
      lootTable: [
        { type: 'gold', min: 2, max: 6, chance: 0.75 },
        { type: 'item', id: 'botas_vento', chance: 0.05 }
      ],
      desc: 'Mais ágil e saltitante que o comum. Ainda tipo Normal.'
    },
    robusto: {
      id: 'robusto',
      name: 'Slime Robusto',
      types: ['Normal'],
      baseStats: { hp: 62, atk: 48, def: 52, spa: 30, spd: 46, spe: 26 },
      baseExp: 74,
      catchRate: 135,
      evYield: { def: 1, hp: 1 },
      growthGroup: 'mediumSlow',
      palette: {
        body: '#e6d2a2',
        light: '#fff5d8',
        shade: '#ad9462',
        outline: '#4f3f21',
        cheek: '#eba48a',
        eye: '#2b2112'
      },
      moves: ['investida', 'impacto_pesado'],
      scale: 1.12,
      lootTable: [
        { type: 'gold', min: 3, max: 8, chance: 0.80 },
        { type: 'item', id: 'perneira_areia', chance: 0.05 }
      ],
      desc: 'Denso e resistente, concede EVs de HP e Defesa. Tipo Normal.'
    },
    veterano: {
      id: 'veterano',
      name: 'Slime Veterano',
      types: ['Normal'],
      baseStats: { hp: 64, atk: 56, def: 48, spa: 46, spd: 46, spe: 48 },
      baseExp: 92,
      catchRate: 100,
      evYield: { atk: 2 },
      growthGroup: 'slow',
      palette: {
        body: '#b7a6e8',
        light: '#e6deff',
        shade: '#7866b0',
        outline: '#332757',
        cheek: '#f09bc6',
        eye: '#1d1633'
      },
      moves: ['impacto_pesado', 'ataque_rapido', 'onda_choque'],
      scale: 1.16,
      lootTable: [
        { type: 'gold', min: 5, max: 12, chance: 0.90 },
        { type: 'item', id: 'anel_rubi', chance: 0.08 }
      ],
      desc: 'Slime raro e brilhante do prado. Tipo Normal, ótimo ganho de EXP.'
    },
    // --- Slimes Elementais (Água, Fogo e Grama) ---
    agua: {
      id: 'agua',
      name: 'Slime Aqua',
      types: ['Água'],
      elementIcon: 'water',
      baseStats: { hp: 52, atk: 38, def: 44, spa: 54, spd: 48, spe: 44 },
      baseExp: 70,
      catchRate: 160,
      evYield: { spa: 1 },
      growthGroup: 'mediumFast',
      palette: {
        body: '#3ea0e6',
        light: '#b8e8ff',
        shade: '#1e63a3',
        outline: '#102e4d',
        cheek: '#85d6ff',
        eye: '#0b1e33'
      },
      moves: ['bolha_agua', 'investida'],
      scale: 1.04,
      lootTable: [
        { type: 'gold', min: 2, max: 7, chance: 0.78 },
        { type: 'item', id: 'egide_marinha', chance: 0.05 }
      ],
      desc: 'Slime elemental de Água. Fica mais forte na Chuva (×1,5) e fraco a Grama/Elétrico.'
    },
    fogo: {
      id: 'fogo',
      name: 'Slime Brasa',
      types: ['Fogo'],
      elementIcon: 'fire',
      baseStats: { hp: 46, atk: 50, def: 36, spa: 58, spd: 40, spe: 54 },
      baseExp: 76,
      catchRate: 150,
      evYield: { spa: 1, spe: 1 },
      growthGroup: 'mediumSlow',
      palette: {
        body: '#e8682e',
        light: '#ffd080',
        shade: '#a83416',
        outline: '#4a1408',
        cheek: '#ff9d47',
        eye: '#2b0d06'
      },
      moves: ['chama_slime', 'investida'],
      scale: 1.04,
      lootTable: [
        { type: 'gold', min: 3, max: 8, chance: 0.80 },
        { type: 'item', id: 'manoplas_brasa', chance: 0.05 }
      ],
      desc: 'Slime elemental de Fogo. Fica mais forte no Sol Forte (×1,5) e fraco a Água/Terra/Pedra.'
    },
    grama: {
      id: 'grama',
      name: 'Slime Broto',
      types: ['Grama'],
      elementIcon: 'grass',
      baseStats: { hp: 56, atk: 44, def: 48, spa: 48, spd: 50, spe: 38 },
      baseExp: 72,
      catchRate: 160,
      evYield: { def: 1, spd: 1 },
      growthGroup: 'mediumSlow',
      palette: {
        body: '#5ab84c',
        light: '#c7f5a6',
        shade: '#307529',
        outline: '#163813',
        cheek: '#ffd699',
        eye: '#12260f'
      },
      moves: ['chicote_folha', 'investida'],
      scale: 1.06,
      lootTable: [
        { type: 'gold', min: 2, max: 7, chance: 0.78 },
        { type: 'item', id: 'couraca_verde', chance: 0.05 }
      ],
      desc: 'Slime elemental de Grama. Fraco a Fogo, Gelo, Veneno, Voador e Inseto.'
    }
  };

  // Chefe (Monstro tipo CHEFE) — também estritamente tipo NORMAL; abre a batalha por turnos
  const BOSS_SLIME = {
    id: 'rei_slime',
    name: 'Rei Slime',
    isBoss: true,
    types: ['Normal'],
    baseStats: { hp: 96, atk: 66, def: 62, spa: 52, spd: 56, spe: 48 },
    baseExp: 185,
    catchRate: 45,
    evYield: { hp: 2, atk: 1 },
    growthGroup: 'slow',
    palette: {
      body: '#e8b64c',
      light: '#fff1b5',
      shade: '#a8751f',
      outline: '#4d3209',
      cheek: '#ff8d7a',
      eye: '#261805'
    },
    moves: ['impacto_pesado', 'ataque_rapido', 'onda_choque'],
    scale: 1.48,
    lootTable: [
      { type: 'gold', min: 25, max: 50, chance: 1.0 },
      { type: 'item', id: 'colar_monarca', chance: 1.0 }
    ],
    desc: 'Monarca dourado dos Slimes (Tipo Normal). Exige batalha completa por turnos!'
  };

  // Banco de golpes (4 equipados por padrão + extras para testar todos os tipos)
  const MOVES = {
    // --- Golpes do Cavaleiro (padrão) ---
    corte_espada: {
      id: 'corte_espada',
      name: 'Corte de Espada',
      type: 'Normal',
      category: 'physical',
      power: 45,
      accuracy: 100,
      desc: 'Ataque físico clássico. Ganha STAB ×1,5 do Cavaleiro.'
    },
    punho_marcial: {
      id: 'punho_marcial',
      name: 'Punho Marcial',
      type: 'Lutador',
      category: 'physical',
      power: 40,
      accuracy: 100,
      desc: 'Super Efetivo (×2) contra Slimes do tipo Normal!'
    },
    brasa_lamina: {
      id: 'brasa_lamina',
      name: 'Brasa da Lâmina',
      type: 'Fogo',
      category: 'special',
      power: 45,
      accuracy: 100,
      statusEffect: { id: 'burn', chance: 0.35 },
      desc: 'Especial. Sol ×1,5 / Chuva ×0,5. 35% chance de Queimadura.'
    },
    jato_arcano: {
      id: 'jato_arcano',
      name: 'Jato Arcano',
      type: 'Água',
      category: 'special',
      power: 45,
      accuracy: 100,
      desc: 'Especial. Chuva ×1,5 / Sol ×0,5.'
    },
    // --- Golpes extras equipáveis (para testar imunidade, resistência e outros tipos) ---
    lamina_espectral: {
      id: 'lamina_espectral',
      name: 'Lâmina Espectral',
      type: 'Fantasma',
      category: 'special',
      power: 55,
      accuracy: 100,
      desc: 'Tipo Fantasma: Normal é IMUNE (×0)!'
    },
    giro_circular: {
      id: 'giro_circular',
      name: 'Corte Circular',
      type: 'Normal',
      category: 'physical',
      power: 60,
      accuracy: 100,
      multiTarget: true,
      desc: 'Golpe em área: aplica modificador de Alvos ×0,75.'
    },
    faísca_runica: {
      id: 'faísca_runica',
      name: 'Faísca Rúnica',
      type: 'Elétrico',
      category: 'special',
      power: 45,
      accuracy: 100,
      statusEffect: { id: 'paralyze', chance: 0.4 },
      desc: 'Especial Elétrico. 40% chance de Paralisia (captura ×1,5).'
    },
    impacto_pedra: {
      id: 'impacto_pedra',
      name: 'Impacto de Pedra',
      type: 'Pedra',
      category: 'physical',
      power: 50,
      accuracy: 95,
      desc: 'Físico de Pedra (neutro ×1 vs Normal).'
    },
    lanca_aco: {
      id: 'lanca_aco',
      name: 'Lança de Aço',
      type: 'Aço',
      category: 'physical',
      power: 50,
      accuracy: 100,
      desc: 'Físico de Aço (neutro ×1 vs Normal).'
    },
    lamina_glacial: {
      id: 'lamina_glacial',
      name: 'Lâmina Glacial',
      type: 'Gelo',
      category: 'special',
      power: 45,
      accuracy: 100,
      statusEffect: { id: 'freeze', chance: 0.15 },
      desc: 'Especial de Gelo. Bônus ×1,5 na Neve! Super efetivo contra Grama.'
    },
    tremor_rocha: {
      id: 'tremor_rocha',
      name: 'Tremor de Rocha',
      type: 'Terra',
      category: 'physical',
      power: 50,
      accuracy: 100,
      desc: 'Físico de Terra. Bônus ×1,5 na Temp. de Areia! Super efetivo contra Fogo.'
    },
    folha_navalha: {
      id: 'folha_navalha',
      name: 'Corte de Folha',
      type: 'Grama',
      category: 'physical',
      power: 45,
      accuracy: 100,
      desc: 'Físico de Grama. Super efetivo contra Água!'
    },
    // --- Golpes dos Slimes ---
    bolha_agua: {
      id: 'bolha_agua',
      name: 'Bolha d\'Água',
      type: 'Água',
      category: 'special',
      power: 34,
      accuracy: 100,
      desc: 'Golpe especial de Água. Chuva ×1,5 / Sol ×0,5.'
    },
    chama_slime: {
      id: 'chama_slime',
      name: 'Brasa Gelatinosa',
      type: 'Fogo',
      category: 'special',
      power: 36,
      accuracy: 100,
      statusEffect: { id: 'burn', chance: 0.2 },
      desc: 'Golpe especial de Fogo. Sol ×1,5 / Chuva ×0,5.'
    },
    chicote_folha: {
      id: 'chicote_folha',
      name: 'Chicote de Folha',
      type: 'Grama',
      category: 'physical',
      power: 34,
      accuracy: 100,
      desc: 'Golpe físico de Grama.'
    },
    investida: {
      id: 'investida',
      name: 'Investida',
      type: 'Normal',
      category: 'physical',
      power: 32,
      accuracy: 95,
      desc: 'Investida básica do Slime.'
    },
    gosma_normal: {
      id: 'gosma_normal',
      name: 'Salto Gelatinoso',
      type: 'Normal',
      category: 'special',
      power: 28,
      accuracy: 100,
      desc: 'Ataque especial suave do Slime.'
    },
    ataque_rapido: {
      id: 'ataque_rapido',
      name: 'Bote Rápido',
      type: 'Normal',
      category: 'physical',
      power: 30,
      accuracy: 100,
      priority: 1,
      desc: 'Ataca primeiro na rodada.'
    },
    impacto_pesado: {
      id: 'impacto_pesado',
      name: 'Esmagada',
      type: 'Normal',
      category: 'physical',
      power: 44,
      accuracy: 90,
      desc: 'Salto pesado que causa mais dano.'
    },
    onda_choque: {
      id: 'onda_choque',
      name: 'Brisa Vibrante',
      type: 'Normal',
      category: 'special',
      power: 40,
      accuracy: 100,
      statusEffect: { id: 'burn', chance: 0.15 },
      desc: 'Onda energética (15% chance de Queimadura para testar ×0,5).'
    }
  };

  const DEFAULT_KNIGHT_MOVES = ['corte_espada', 'punho_marcial', 'brasa_lamina', 'jato_arcano'];

  // Orbes de Captura (equivalentes matemáticos da Seção 6 do PDF)
  const CAPTURE_ORBS = [
    { id: 'orb_common', name: 'Orbe Comum', bonus: 1.0, guaranteed: false, color: '#e85d5d', desc: 'Taxa ×1,0' },
    { id: 'orb_great', name: 'Orbe Grande', bonus: 1.5, guaranteed: false, color: '#4c94e6', desc: 'Taxa ×1,5' },
    { id: 'orb_ultra', name: 'Orbe Ultra', bonus: 2.0, guaranteed: false, color: '#e6b83f', desc: 'Taxa ×2,0' },
    { id: 'orb_master', name: 'Orbe Mestre', bonus: 255, guaranteed: true, color: '#a867e6', desc: '100% garantida' }
  ];

  // Itens de batalha (para testar status Dormir ×2.5, cura e Ovo da Sorte)
  const BATTLE_ITEMS = [
    { id: 'potion', name: 'Poção de Cura', desc: 'Recupera 35 HP do Cavaleiro.', effect: 'heal', amount: 35 },
    { id: 'sleep_powder', name: 'Pó Sonífero', desc: 'Deixa o Slime Dormindo (captura ×2,5).', effect: 'status', status: 'sleep' },
    { id: 'para_flask', name: 'Frasco Estático', desc: 'Paralisa o Slime (captura ×1,5).', effect: 'status', status: 'paralyze' },
    { id: 'burn_oil', name: 'Óleo de Brasa', desc: 'Queima o alvo (físico ×0,5 · captura ×1,5).', effect: 'status', status: 'burn' }
  ];

  // Mecânicas exclusivas por geração (Seção 7 do PDF)
  const GEN_MECHANICS = [
    { name: 'Mega Evolução', gen: 'Gen VI', effect: '+100 aos Base Stats temporariamente (botão "Despertar").' },
    { name: 'Z-Moves', gen: 'Gen VII', effect: 'Golpe supremo 1× por batalha (estilo Forte amplificado).' },
    { name: 'Dynamax / Gigantamax', gen: 'Gen VIII', effect: 'Dobra o HP máximo por 3 turnos (botão "Bastião").' },
    { name: 'Estilos Ágil / Forte', gen: 'Gen VIII (Arceus)', effect: 'Prioriza velocidade (poder ×0,8) ou poder bruto (×1,25) no seletor de batalha.' },
    { name: 'Teracristalização', gen: 'Gen IX', effect: 'Muda tipo defensivo e pode elevar STAB coincidente para ×2,0.' }
  ];

  // Slots de equipamento do Cavaleiro (9 slots)
  const EQUIP_SLOTS = [
    { id: 'sword', name: 'Espada', icon: '🗡️', group: 'Armas' },
    { id: 'shield', name: 'Escudo', icon: '🛡️', group: 'Armas' },
    { id: 'helmet', name: 'Elmo', icon: '⛑️', group: 'Armaduras' },
    { id: 'chest', name: 'Peitoral', icon: '🦺', group: 'Armaduras' },
    { id: 'legs', name: 'Perneiras', icon: '👖', group: 'Armaduras' },
    { id: 'boots', name: 'Botas', icon: '🥾', group: 'Armaduras' },
    { id: 'gloves', name: 'Luvas', icon: '🧤', group: 'Armaduras' },
    { id: 'ring', name: 'Anel', icon: '💍', group: 'Acessórios' },
    { id: 'necklace', name: 'Colar', icon: '📿', group: 'Acessórios' }
  ];

  // Banco de equipamentos (todos com bônus claros em atributos)
  const EQUIPMENT_ITEMS = {
    // Espadas
    espada_ferro: { id: 'espada_ferro', slot: 'sword', name: 'Espada de Ferro', rarity: 'comum', stats: { atk: 3 }, desc: 'Lâmina inicial equilibrada.' },
    espada_aco: { id: 'espada_aco', slot: 'sword', name: 'Espada de Aço Real', rarity: 'incomum', stats: { atk: 6, spe: 1 }, desc: 'Forjada na cidadela, leve e afiada.' },
    lamina_solar: { id: 'lamina_solar', slot: 'sword', name: 'Lâmina Solar', rarity: 'rara', stats: { atk: 8, spa: 5 }, desc: 'Irradia calor: ótimo dano físico e especial.' },
    gladio_glacial: { id: 'gladio_glacial', slot: 'sword', name: 'Gládio Glacial', rarity: 'rara', stats: { atk: 6, spa: 7, spe: 2 }, desc: 'Lâmina gélida que amplia ataques especiais.' },

    // Escudos
    escudo_madeira: { id: 'escudo_madeira', slot: 'shield', name: 'Escudo de Carvalho', rarity: 'comum', stats: { def: 3 }, desc: 'Proteção rústica contra investidas.' },
    escudo_torre: { id: 'escudo_torre', slot: 'shield', name: 'Escudo de Torre', rarity: 'incomum', stats: { def: 6, hp: 5 }, desc: 'Aumenta defesa física e vigor.' },
    egide_marinha: { id: 'egide_marinha', slot: 'shield', name: 'Égide Marinha', rarity: 'rara', stats: { def: 6, spd: 6, hp: 6 }, desc: 'Resiste bem a golpes elementais.' },

    // Elmos
    elmo_couro: { id: 'elmo_couro', slot: 'helmet', name: 'Capuz de Couro', rarity: 'comum', stats: { def: 2, spd: 1 }, desc: 'Leve e confortável.' },
    elmo_aco: { id: 'elmo_aco', slot: 'helmet', name: 'Elmo de Placas', rarity: 'incomum', stats: { def: 4, hp: 4 }, desc: 'Proteção clássica de cavaleiro.' },
    coroa_neve: { id: 'coroa_neve', slot: 'helmet', name: 'Elmo da Nevasca', rarity: 'rara', stats: { def: 4, spa: 4, spd: 5 }, desc: 'Canaliza frio e resistência mágica.' },

    // Peitorais
    peitoral_cota: { id: 'peitoral_cota', slot: 'chest', name: 'Cota de Malha', rarity: 'comum', stats: { def: 4, hp: 4 }, desc: 'Malha confiável do guarda.' },
    peitoral_aco: { id: 'peitoral_aco', slot: 'chest', name: 'Peitoral de Aço', rarity: 'incomum', stats: { def: 7, hp: 8 }, desc: 'Armadura pesada de alta proteção.' },
    couraca_verde: { id: 'couraca_verde', slot: 'chest', name: 'Couraça Silvestre', rarity: 'rara', stats: { def: 6, spd: 6, hp: 10 }, desc: 'Abençoada pela vitalidade do prado.' },

    // Perneiras
    perneira_pano: { id: 'perneira_pano', slot: 'legs', name: 'Calças Reforçadas', rarity: 'comum', stats: { def: 2, spe: 1 }, desc: 'Permite boa mobilidade.' },
    perneira_ferro: { id: 'perneira_ferro', slot: 'legs', name: 'Grevas de Ferro', rarity: 'incomum', stats: { def: 5, hp: 4 }, desc: 'Protege coxas e joelhos.' },
    perneira_areia: { id: 'perneira_areia', slot: 'legs', name: 'Perneiras da Duna', rarity: 'rara', stats: { def: 5, spd: 4, spe: 3 }, desc: 'Estabilidade firme contra tempestades.' },

    // Botas
    botas_viagem: { id: 'botas_viagem', slot: 'boots', name: 'Botas de Viagem', rarity: 'comum', stats: { spe: 3 }, desc: 'Passos ágeis pelo campo.' },
    botas_aco: { id: 'botas_aco', slot: 'boots', name: 'Botas de Aço', rarity: 'incomum', stats: { def: 3, spe: 2 }, desc: 'Equilíbrio entre peso e defesa.' },
    botas_vento: { id: 'botas_vento', slot: 'boots', name: 'Botas do Vendaval', rarity: 'rara', stats: { spe: 7, atk: 2 }, desc: 'Garante iniciativa em quase todo turno.' },

    // Luvas
    luvas_couro: { id: 'luvas_couro', slot: 'gloves', name: 'Luvas de Couro', rarity: 'comum', stats: { atk: 2 }, desc: 'Firmeza extra ao empunhar a espada.' },
    manoplas_ferro: { id: 'manoplas_ferro', slot: 'gloves', name: 'Manoplas de Ferro', rarity: 'incomum', stats: { atk: 4, def: 2 }, desc: 'Golpes pesados e punhos protegidos.' },
    manoplas_brasa: { id: 'manoplas_brasa', slot: 'gloves', name: 'Manoplas de Brasa', rarity: 'rara', stats: { atk: 6, spa: 4 }, desc: 'Aquece cada ataque físico ou mágico.' },

    // Anéis
    anel_cobre: { id: 'anel_cobre', slot: 'ring', name: 'Anel de Cobre', rarity: 'comum', stats: { atk: 2, hp: 3 }, desc: 'Amuleto simples de aventureiro.' },
    anel_rubi: { id: 'anel_rubi', slot: 'ring', name: 'Anel de Rubi', rarity: 'incomum', stats: { atk: 4, spa: 4 }, desc: 'Amplifica poder ofensivo.' },
    anel_safira: { id: 'anel_safira', slot: 'ring', name: 'Anel de Safira', rarity: 'rara', stats: { spa: 6, spd: 5 }, desc: 'Foco arcano e defesa especial.' },

    // Colares
    colar_osso: { id: 'colar_osso', slot: 'necklace', name: 'Colar de Talismã', rarity: 'comum', stats: { spd: 2, hp: 4 }, desc: 'Traz sorte e proteção.' },
    colar_esmeralda: { id: 'colar_esmeralda', slot: 'necklace', name: 'Colar de Esmeralda', rarity: 'incomum', stats: { hp: 8, spd: 4 }, desc: 'Renova o fôlego em combate.' },
    colar_monarca: { id: 'colar_monarca', slot: 'necklace', name: 'Colar do Monarca', rarity: 'rara', stats: { hp: 10, atk: 4, def: 4, spa: 4, spd: 4, spe: 3 }, desc: 'Relíquia real do Rei Slime.' }
  };

  // Equipamento inicial e mochila inicial (jogador pode testar os 9 slots imediatamente!)
  const STARTER_EQUIP = {
    sword: 'espada_ferro',
    shield: 'escudo_madeira',
    helmet: 'elmo_couro',
    chest: 'peitoral_cota',
    legs: 'perneira_pano',
    boots: 'botas_viagem',
    gloves: 'luvas_couro',
    ring: 'anel_cobre',
    necklace: 'colar_osso'
  };

  const STARTER_INVENTORY = [
    'espada_ferro', 'espada_aco', 'lamina_solar', 'gladio_glacial',
    'escudo_madeira', 'escudo_torre', 'egide_marinha',
    'elmo_couro', 'elmo_aco', 'coroa_neve',
    'peitoral_cota', 'peitoral_aco', 'couraca_verde',
    'perneira_pano', 'perneira_ferro', 'perneira_areia',
    'botas_viagem', 'botas_aco', 'botas_vento',
    'luvas_couro', 'manoplas_ferro', 'manoplas_brasa',
    'anel_cobre', 'anel_rubi', 'anel_safira',
    'colar_osso', 'colar_esmeralda'
  ];

  global.GameData = {
    TYPES,
    TYPE_SHORT,
    TYPE_CHART,
    STAT_KEYS,
    STAT_LABELS,
    NATURES,
    GROWTH_GROUPS,
    WEATHERS,
    STATUS_INFO,
    KNIGHT_BASE,
    SLIME_VARIANTS,
    BOSS_SLIME,
    MOVES,
    DEFAULT_KNIGHT_MOVES,
    CAPTURE_ORBS,
    BATTLE_ITEMS,
    GEN_MECHANICS,
    EQUIP_SLOTS,
    EQUIPMENT_ITEMS,
    STARTER_EQUIP,
    STARTER_INVENTORY
  };
})(window);
