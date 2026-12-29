/* ============================================================================
 * js/formulas.js
 * Implementação exata das fórmulas apresentadas no Compêndio (PDF páginas 2–5).
 * ============================================================================ */
(function (global) {
  'use strict';

  const D = global.GameData;

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  /**
   * Seção 2: Eficácia elemental (suporta alvo com 1 ou 2 tipos)
   */
  function getSingleTypeEffectiveness(attackType, defendType) {
    const entry = D.TYPE_CHART[attackType];
    if (!entry) return 1;
    if (entry.immune.includes(defendType)) return 0;
    if (entry.super.includes(defendType)) return 2;
    if (entry.notVery.includes(defendType)) return 0.5;
    return 1;
  }

  function getTypeEffectiveness(attackType, targetTypes) {
    const list = Array.isArray(targetTypes) ? targetTypes : [targetTypes];
    let mult = 1;
    for (const defType of list) {
      mult *= getSingleTypeEffectiveness(attackType, defType);
    }
    return mult;
  }

  /**
   * Seção 3: IVs (0–31), Natureza (25 naturezas) e EVs (máx. 252/stat, 510 total)
   */
  function generateRandomIVs() {
    const ivs = {};
    for (const k of D.STAT_KEYS) {
      ivs[k] = Math.floor(Math.random() * 32);
    }
    return ivs;
  }

  function createEmptyEVs() {
    return { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
  }

  function generateRandomNature() {
    return D.NATURES[Math.floor(Math.random() * D.NATURES.length)];
  }

  function getNatureModifier(nature, statKey) {
    if (!nature || statKey === 'hp') return 1.0;
    if (nature.up === statKey) return 1.1;
    if (nature.down === statKey) return 0.9;
    return 1.0;
  }

  /**
   * Fórmulas Oficiais de Atributos (Gerações III em diante) — PDF pág. 3:
   * HP = ⌊((2 × Base + IV + ⌊EV / 4⌋) × Nível) / 100⌋ + Nível + 10
   * Outro = ⌊(⌊((2 × Base + IV + ⌊EV / 4⌋) × Nível) / 100⌋ + 5) × Natureza⌋
   */
  function calculateStats(baseStats, ivs, evs, level, nature, bonusBase = 0) {
    const stats = {};
    // Se Despertar (+100 Base Stats distribuídos proporcionalmente), aplica sobre os atributos
    const extraPerStat = bonusBase > 0 ? Math.floor(bonusBase / 5) : 0;
    for (const k of D.STAT_KEYS) {
      const base = baseStats[k] + (k === 'hp' ? 0 : extraPerStat);
      const iv = ivs[k] || 0;
      const ev = evs[k] || 0;
      const inner = Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100);
      if (k === 'hp') {
        stats.hp = inner + level + 10;
      } else {
        const natMod = getNatureModifier(nature, k);
        stats[k] = Math.floor((inner + 5) * natMod);
      }
    }
    return stats;
  }

  function getTotalEVs(evs) {
    return D.STAT_KEYS.reduce((sum, k) => sum + (evs[k] || 0), 0);
  }

  function applyEvGain(evs, yieldObj) {
    const gained = {};
    let total = getTotalEVs(evs);
    for (const [k, rawAmt] of Object.entries(yieldObj || {})) {
      if (!D.STAT_KEYS.includes(k) || total >= 510) continue;
      const roomStat = 252 - (evs[k] || 0);
      const roomTotal = 510 - total;
      const add = Math.max(0, Math.min(rawAmt, roomStat, roomTotal));
      if (add > 0) {
        evs[k] = (evs[k] || 0) + add;
        total += add;
        gained[k] = add;
      }
    }
    return gained;
  }

  /**
   * Seção 4: Fórmula de Dano em Batalha (Gerações V–IX) — PDF pág. 3–4
   * Dano = ( ( (⌊2 × Nível / 5⌋ + 2) × Poder × (A / D) ) / 50 + 2 ) × Modificador
   */
  function calculateDamage(opts) {
    const {
      level,
      move,
      attackerStats,
      defenderStats,
      attackerTypes,
      defenderTypes,
      weather = 'clear',
      attackerStatus = null,
      style = 'normal',          // 'normal' | 'agile' | 'strong'
      forceCrit = null,          // null = automático (1/16, ou maior em estilo forte)
      forceRandom = null,        // null = discreto 0.85..1.00 em passos de 0.01
      hasAdaptability = false,
      hasGuts = false,
      targetCount = null,        // se move.multiTarget ou >1, aplica ×0.75
      legacyCrit2x = false,      // opção didática: Gen II–V = ×2.0 vs Gen VI+ = ×1.5
      atkStageIgnored = false    // referência conceitual: crítico ignora quedas/aumentos
    } = opts;

    const isPhysical = move.category === 'physical';
    const atkStat = isPhysical ? attackerStats.atk : attackerStats.spa;
    const defStat = isPhysical ? defenderStats.def : defenderStats.spd;

    // Estilo Ágil / Forte (Seção 7)
    let styleMod = 1.0;
    if (style === 'agile') styleMod = 0.8;
    else if (style === 'strong') styleMod = 1.25;

    const effectivePower = Math.max(1, Math.round(move.power * styleMod));

    // STAB
    const stab = attackerTypes.includes(move.type) ? (hasAdaptability ? 2.0 : 1.5) : 1.0;

    // Tipo (18 tipos)
    const effectiveness = getTypeEffectiveness(move.type, defenderTypes);

    // Crítico (6.25% padrão; 12.5% em Estilo Forte)
    const critChance = style === 'strong' ? 0.125 : 0.0625;
    const isCrit = forceCrit !== null ? forceCrit : (Math.random() < critChance);
    const critMod = isCrit ? (legacyCrit2x ? 2.0 : 1.5) : 1.0;

    // Aleatório discreto: 16 valores possíveis de 0.85 a 1.00 (passo 0.01)
    const randIndex = Math.floor(Math.random() * 16);
    const randomFactor = forceRandom !== null ? forceRandom : Number((0.85 + randIndex * 0.01).toFixed(2));

    // Clima:
    // - Sol Forte: Fogo ×1.5, Água ×0.5
    // - Chuva: Água ×1.5, Fogo ×0.5
    // - Neve: Gelo ×1.5
    // - Tempestade de Areia: Terra ×1.5, Pedra ×1.5
    let weatherMod = 1.0;
    if (weather === 'sun') {
      if (move.type === 'Fogo') weatherMod = 1.5;
      else if (move.type === 'Água') weatherMod = 0.5;
    } else if (weather === 'rain') {
      if (move.type === 'Água') weatherMod = 1.5;
      else if (move.type === 'Fogo') weatherMod = 0.5;
    } else if (weather === 'snow') {
      if (move.type === 'Gelo') weatherMod = 1.5;
    } else if (weather === 'sandstorm') {
      if (move.type === 'Terra' || move.type === 'Pedra') weatherMod = 1.5;
    }

    // Queimadura (Burn): ×0.5 em golpe físico (exceto com Guts)
    const burnMod = (attackerStatus === 'burn' && isPhysical && !hasGuts) ? 0.5 : 1.0;

    // Alvos (múltiplos alvos = ×0.75)
    const isMulti = (targetCount && targetCount > 1) || !!move.multiTarget;
    const targetMod = isMulti ? 0.75 : 1.0;

    // Modificador total
    const modifier = stab * effectiveness * critMod * randomFactor * weatherMod * burnMod * targetMod;

    // Cálculo base fiel ao PDF
    const lvlTerm = Math.floor((2 * level) / 5) + 2;
    const baseRaw = ((lvlTerm * effectivePower * (atkStat / Math.max(1, defStat))) / 50) + 2;

    let damage = 0;
    if (effectiveness > 0) {
      damage = Math.max(1, Math.floor(baseRaw * modifier));
    }

    const parts = [
      `STAB ×${stab.toFixed(2).replace(/\.00$/, '.0')}`,
      `Tipo ×${effectiveness}`,
      isCrit ? `Crit ×${critMod}` : 'Crit ×1',
      `Rand ×${randomFactor.toFixed(2)}`
    ];
    if (weatherMod !== 1) parts.push(`Clima ×${weatherMod}`);
    if (burnMod !== 1) parts.push(`Queimadura ×${burnMod}`);
    if (targetMod !== 1) parts.push(`Alvos ×${targetMod}`);

    const breakdown =
      `(((⌊2×${level}/5⌋+2)×${effectivePower}×(${atkStat}/${defStat}))/50+2) = ${baseRaw.toFixed(2)} | ` +
      `${parts.join(' · ')} => ${damage} dano`;

    return {
      damage,
      baseRaw,
      modifier,
      lvlTerm,
      effectivePower,
      atkStat,
      defStat,
      stab,
      effectiveness,
      isCrit,
      critMod,
      randomFactor,
      weatherMod,
      burnMod,
      targetMod,
      styleMod,
      atkStageIgnored,
      breakdown
    };
  }

  /**
   * Seção 5: Curvas de Nível (exatamente os totais da tabela pág. 4 no Nível 100)
   */
  function calculateTotalExpForLevel(groupId, level) {
    const n = clamp(Math.floor(level), 1, 100);
    if (n <= 1) return 0;

    switch (groupId) {
      case 'erratic': {
        if (n < 50) return Math.floor((Math.pow(n, 3) * (100 - n)) / 50);
        if (n < 68) return Math.floor((Math.pow(n, 3) * (150 - n)) / 100);
        if (n < 98) return Math.floor((Math.pow(n, 3) * Math.floor((1911 - 10 * n) / 3)) / 500);
        return Math.floor((Math.pow(n, 3) * (160 - n)) / 100); // Lv100 = 600.000
      }
      case 'fast':
        return Math.floor((4 * Math.pow(n, 3)) / 5); // Lv100 = 800.000
      case 'mediumFast':
        return Math.floor(Math.pow(n, 3)); // Lv100 = 1.000.000
      case 'mediumSlow':
        return Math.max(0, Math.floor((6 / 5) * Math.pow(n, 3) - 15 * Math.pow(n, 2) + 100 * n - 140)); // Lv100 = 1.059.860
      case 'slow':
        return Math.floor((5 * Math.pow(n, 3)) / 4); // Lv100 = 1.250.000
      case 'fluctuating': {
        if (n < 15) return Math.floor(Math.pow(n, 3) * ((Math.floor((n + 1) / 3) + 24) / 50));
        if (n < 36) return Math.floor(Math.pow(n, 3) * ((n + 14) / 50));
        return Math.floor(Math.pow(n, 3) * ((Math.floor(n / 2) + 32) / 50)); // Lv100 = 1.640.000
      }
      default:
        return Math.floor(Math.pow(n, 3));
    }
  }

  function getLevelFromExp(groupId, exp) {
    let level = 1;
    for (let lv = 2; lv <= 100; lv++) {
      if (exp >= calculateTotalExpForLevel(groupId, lv)) {
        level = lv;
      } else {
        break;
      }
    }
    return level;
  }

  /**
   * Fórmula de Ganho de Experiência (Gerações VII–IX) — PDF pág. 4:
   * EXP = ⌊(b × Lo / 5) × (1 / s) × ((2Lo + 10) / (Lo + Lj + 10))^2.5 + 1⌋ × t × e × v × p
   */
  function calculateExpGain(opts) {
    const {
      baseExp,          // b
      enemyLevel,       // Lo
      playerLevel,      // Lj
      participants = 1, // s (1 lutou, 2 Exp. Share)
      isTraded = false, // t (1.5 trocado, 1.7 internacional)
      luckyEgg = false, // e (1.5 se Lucky Egg)
      evoPending = false, // v (1.2 referência opcional)
      extraPower = 1.0  // p
    } = opts;

    const b = baseExp;
    const Lo = enemyLevel;
    const Lj = playerLevel;
    const s = Math.max(1, participants);
    const t = isTraded ? 1.5 : 1.0;
    const e = luckyEgg ? 1.5 : 1.0;
    const v = evoPending ? 1.2 : 1.0;
    const p = extraPower;

    const ratio = (2 * Lo + 10) / (Lo + Lj + 10);
    const scaled = (b * Lo / 5) * (1 / s) * Math.pow(ratio, 2.5) + 1;
    const exp = Math.max(1, Math.floor(Math.floor(scaled) * t * e * v * p));

    const breakdown =
      `⌊(${b}×${Lo}/5)×(1/${s})×((${2 * Lo + 10})/(${Lo + Lj + 10}))^2.5 + 1⌋ × t(${t}) × e(${e}) × v(${v}) × p(${p}) = ${exp} EXP`;

    return {
      exp,
      ratio,
      t,
      e,
      v,
      p,
      breakdown
    };
  }

  /**
   * Seção 6: Mecânicas de Captura — PDF pág. 5
   * a = ⌊((3 × HPmax − 2 × HPatual) × Taxaespécie × Bônusbola) / (3 × HPmax)⌋ × Bônusstatus
   */
  function getStatusCaptureBonus(status) {
    if (!status) return 1.0;
    const info = D.STATUS_INFO[status];
    return info ? info.captureBonus : 1.0;
  }

  function calculateCapturePreview(opts) {
    const {
      hpMax,
      hpCur,
      catchRate,
      orb,
      status = null,
      speciesRegistered = 0
    } = opts;

    const statusBonus = getStatusCaptureBonus(status);

    if (orb.guaranteed) {
      return {
        a: 255,
        statusBonus,
        shakeB: 65536,
        critCaptureChance: 1,
        singleShakeProb: 1,
        approxCaptureProb: 1,
        breakdown: `${orb.name}: Captura 100% garantida (ignora fórmula).`
      };
    }

    const baseA = Math.floor(((3 * hpMax - 2 * hpCur) * catchRate * orb.bonus) / (3 * Math.max(1, hpMax)));
    const a = Math.max(1, Math.floor(baseA * statusBonus));
    const cappedA = Math.min(255, a);

    // Fórmula clássica de verificação de balanço derivada de a (0..255)
    const shakeB = cappedA >= 255 ? 65536 : Math.floor(65536 / Math.pow(255 / cappedA, 0.1875));
    const singleShakeProb = Math.min(1, shakeB / 65536);

    // Captura Crítica: aumenta conforme espécies registradas no Bestiário
    // Mínimo pequeno mesmo com 0 para permitir experimentar, escalando bem com 1..4
    const critMult = [0, 0.35, 0.65, 1.0, 1.3, 1.6, 1.9, 2.2, 2.5][Math.min(8, speciesRegistered)] || 0;
    const critCaptureChance = Math.min(0.45, (cappedA * critMult) / 256 / 2 + (speciesRegistered > 0 ? 0.04 : 0));

    const normalProb = Math.pow(singleShakeProb, 4);
    const critProb = singleShakeProb;
    const approxCaptureProb = cappedA >= 255
      ? 1
      : critCaptureChance * critProb + (1 - critCaptureChance) * normalProb;

    const breakdown =
      `a = ⌊((3×${hpMax}−2×${hpCur})×${catchRate}×${orb.bonus})/(3×${hpMax})⌋×${statusBonus} = ${a}` +
      (a >= 255 ? ' (≥255: garantida!)' : ` · Chance ≈ ${(approxCaptureProb * 100).toFixed(1)}%`);

    return {
      a,
      cappedA,
      statusBonus,
      shakeB,
      critCaptureChance,
      singleShakeProb,
      approxCaptureProb,
      breakdown
    };
  }

  function rollCapture(opts) {
    const preview = calculateCapturePreview(opts);
    if (opts.orb.guaranteed || preview.a >= 255) {
      return {
        ...preview,
        isCriticalCapture: false,
        checks: 1,
        shakes: opts.orb.guaranteed ? 1 : 4,
        captured: true
      };
    }

    const isCriticalCapture = Math.random() < preview.critCaptureChance;
    const totalChecks = isCriticalCapture ? 1 : 4;
    let shakes = 0;
    let captured = true;

    for (let i = 0; i < totalChecks; i++) {
      const roll = Math.floor(Math.random() * 65536);
      if (roll >= preview.shakeB) {
        captured = false;
        break;
      }
      shakes++;
    }

    return {
      ...preview,
      isCriticalCapture,
      checks: totalChecks,
      shakes,
      captured
    };
  }

  /**
   * Soma bônus numéricos vindos de equipamentos (Armas, Armaduras e Acessórios)
   */
  function sumEquipBonuses(equipped) {
    const bonus = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    if (!equipped) return bonus;
    for (const itemId of Object.values(equipped)) {
      if (!itemId) continue;
      const item = D.EQUIPMENT_ITEMS && D.EQUIPMENT_ITEMS[itemId];
      if (!item || !item.stats) continue;
      for (const [k, v] of Object.entries(item.stats)) {
        if (k in bonus) bonus[k] += v;
      }
    }
    return bonus;
  }

  function applyEquipBonuses(stats, equipBonus) {
    const out = {};
    for (const k of D.STAT_KEYS) {
      out[k] = (stats[k] || 0) + (equipBonus && equipBonus[k] ? equipBonus[k] : 0);
    }
    return out;
  }

  /**
   * Sorteia a tabela de loot de um Slime derrotado (moeda de ouro e itens raros)
   */
  function rollLoot(variant) {
    const result = { gold: 0, items: [] };
    const table = (variant && variant.lootTable) || [];
    for (const entry of table) {
      if (Math.random() <= entry.chance) {
        if (entry.type === 'gold') {
          const span = Math.max(0, (entry.max || entry.min) - entry.min);
          result.gold += entry.min + Math.floor(Math.random() * (span + 1));
        } else if (entry.type === 'item' && entry.id) {
          result.items.push(entry.id);
        }
      }
    }
    return result;
  }

  global.Formulas = {
    clamp,
    getSingleTypeEffectiveness,
    getTypeEffectiveness,
    generateRandomIVs,
    createEmptyEVs,
    generateRandomNature,
    getNatureModifier,
    calculateStats,
    sumEquipBonuses,
    applyEquipBonuses,
    rollLoot,
    getTotalEVs,
    applyEvGain,
    calculateDamage,
    calculateTotalExpForLevel,
    getLevelFromExp,
    calculateExpGain,
    getStatusCaptureBonus,
    calculateCapturePreview,
    rollCapture
  };
})(window);
