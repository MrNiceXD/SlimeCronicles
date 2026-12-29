/* ============================================================================
 * js/battle.js
 * Motor de batalha por turnos + arena 2D animada com todas as fórmulas do PDF:
 * Dano (Gen V–IX), Tipos (18), Crítico, Clima, Queimadura, Alvos, EXP (VII–IX),
 * EVs, Captura (com Captura Crítica) e Estilos Ágil/Forte/Despertar/Bastião.
 * ============================================================================ */
(function (global) {
  'use strict';

  const D = global.GameData;
  const F = global.Formulas;
  const S = global.Sprites;
  const SND = global.Sound;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  class BattleEngine {
    constructor(game) {
      this.game = game;
      this.active = false;
      this.busy = false;
      this.turn = 1;
      this.style = 'normal'; // 'normal' | 'agile' | 'strong'
      this.player = null;
      this.enemy = null;
      this.lastFormula = '';
      this.awakenUsed = false;
      this.awakened = false;
      this.bastionUsed = false;
      this.bastionTurns = 0;

      // Estado de animação na arena canvas
      this.anim = {
        knightPose: 'idle',
        knightOffsetX: 0,
        slimePose: 'idle',
        slimeOffsetX: 0,
        slimeVisible: true,
        orb: null, // { active, x, y, color, angle, glow }
        slashEffect: 0,
        rafId: null
      };

      // Cache DOM
      this.overlay = document.getElementById('battle-overlay');
      this.canvas = document.getElementById('battle-canvas');
      this.ctx = this.canvas.getContext('2d');
      this.ctx.imageSmoothingEnabled = false;
      this.logEl = document.getElementById('battle-log');
      this.formulaEl = document.getElementById('battle-formula-preview');
      this.floatLayer = document.getElementById('battle-float-layer');

      this.bindEvents();
    }

    bindEvents() {
      // Tabs de ação
      document.querySelectorAll('.tab-btn[data-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (this.busy) return;
          SND.click();
          const target = btn.dataset.tab;
          document.querySelectorAll('.tab-btn[data-tab]').forEach((b) => b.classList.toggle('active', b === btn));
          document.querySelectorAll('.tab-content').forEach((c) => c.classList.toggle('active', c.id === `tab-${target}`));
          if (target === 'capture') this.renderCaptureTab();
        });
      });

      // Estilos Ágil / Forte (Seção 7)
      document.querySelectorAll('.btn-style').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (this.busy) return;
          SND.click();
          this.style = btn.dataset.style;
          document.querySelectorAll('.btn-style').forEach((b) => b.classList.toggle('active', b === btn));
          this.renderMoves();
          const label = this.style === 'agile'
            ? 'Estilo Ágil: prioridade de velocidade, poder ×0,8.'
            : this.style === 'strong'
              ? 'Estilo Forte: poder ×1,25 e maior chance crítica, age depois.'
              : 'Estilo Padrão: atributos e prioridade normais.';
          this.formulaEl.textContent = label;
        });
      });

      // Despertar (+100 Base Stats)
      document.getElementById('btn-awaken').addEventListener('click', () => {
        if (!this.active || this.busy || this.awakenUsed) return;
        this.awakenUsed = true;
        this.awakened = true;
        SND.levelUp();
        this.recalcPlayerStats(false);
        this.log('⚡ Despertar ativado! +100 nos Base Stats do Cavaleiro nesta batalha!', 'log-warn');
        this.spawnFloat('DESPERTAR! +100 Base', 515, 145, 'float-crit');
        this.updateUI();
      });

      // Bastião (Dynamax: dobra HP máx por 3 turnos)
      document.getElementById('btn-bastion').addEventListener('click', () => {
        if (!this.active || this.busy || this.bastionUsed) return;
        this.bastionUsed = true;
        this.bastionTurns = 3;
        const p = this.game.player;
        const oldMax = p.stats.hp;
        p.stats.hp = oldMax * 2;
        p.hp = Math.min(p.stats.hp, p.hp * 2);
        SND.heal();
        this.log('🛡 Bastião ativado! HP máximo dobrado por 3 turnos!', 'log-info');
        this.spawnFloat('BASTIÃO! HP ×2', 515, 125, 'float-status');
        this.updateUI();
      });

      // Fugir
      document.getElementById('btn-flee').addEventListener('click', () => {
        if (!this.active || this.busy) return;
        SND.click();
        this.log('O Cavaleiro recuou estrategicamente da batalha.', 'log-info');
        this.close(false);
      });

      // Abrir último cálculo detalhado
      document.getElementById('btn-battle-formulas').addEventListener('click', () => {
        SND.click();
        this.game.openCompendiumModal(this.lastFormula);
      });
    }

    recalcPlayerStats(healFull = false) {
      const p = this.game.player;
      const oldMax = p.stats.hp;
      const baseCalculated = F.calculateStats(
        D.KNIGHT_BASE.baseStats,
        p.ivs,
        p.evs,
        p.level,
        p.nature,
        this.awakened ? 100 : 0
      );
      const withEquip = F.applyEquipBonuses(baseCalculated, F.sumEquipBonuses(p.equipped));
      if (this.bastionTurns > 0) {
        withEquip.hp *= 2;
      }
      p.stats = withEquip;
      if (healFull) p.hp = p.stats.hp;
      else if (p.stats.hp > oldMax) p.hp += (p.stats.hp - oldMax);
      p.hp = Math.min(p.hp, p.stats.hp);
    }

    start(slimeEntity) {
      if (this.active) return;
      this.active = true;
      this.busy = false;
      this.turn = 1;
      this.style = 'normal';
      this.awakenUsed = false;
      this.awakened = false;
      this.bastionUsed = false;
      this.bastionTurns = 0;
      this.enemy = slimeEntity;
      this.enemy.battleStatus = null;
      this.enemy.hp = this.enemy.stats.hp;
      this.game.player.battleStatus = null;
      this.recalcPlayerStats(false);

      // Reseta animações
      this.anim.knightPose = 'idle';
      this.anim.knightOffsetX = 0;
      this.anim.slimePose = 'idle';
      this.anim.slimeOffsetX = 0;
      this.anim.slimeVisible = true;
      this.anim.orb = null;
      this.anim.slashEffect = 0;

      // Reseta abas e estilos
      document.querySelectorAll('.btn-style').forEach((b) => b.classList.toggle('active', b.dataset.style === 'normal'));
      document.querySelectorAll('.tab-btn[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === 'moves'));
      document.querySelectorAll('.tab-content').forEach((c) => c.classList.toggle('active', c.id === 'tab-moves'));

      this.logEl.innerHTML = '';
      this.floatLayer.innerHTML = '';
      this.lastFormula = '';
      const isBoss = !!slimeEntity.variant.isBoss;
      document.getElementById('battle-title').textContent = isBoss ? 'Batalha contra Chefe' : 'Batalha de Turnos';
      document.getElementById('battle-boss-badge').classList.toggle('hidden', !isBoss);
      this.formulaEl.textContent = `Pronto! ${isBoss ? '👑 CHEFE ' : ''}${slimeEntity.variant.name} (Tipo: Normal · Taxa: ${slimeEntity.variant.catchRate}) apareceu!`;

      this.log(
        isBoss
          ? `👑 O Chefe ${slimeEntity.variant.name} Nv.${slimeEntity.level} (Normal · ${slimeEntity.nature.name}) entrou em batalha!`
          : `Um ${slimeEntity.variant.name} Nv.${slimeEntity.level} (Normal · ${slimeEntity.nature.name}) surgiu!`,
        'log-warn'
      );
      this.overlay.classList.remove('hidden');
      this.updateUI();
      this.renderMoves();
      this.renderCaptureTab();
      this.renderItemsTab();
      this.startLoop();
    }

    close(enemyDefeatedOrCaptured) {
      this.active = false;
      this.busy = false;
      if (this.anim.rafId) {
        cancelAnimationFrame(this.anim.rafId);
        this.anim.rafId = null;
      }
      // Remove bônus temporários de batalha
      this.awakened = false;
      this.bastionTurns = 0;
      this.recalcPlayerStats(false);

      if (enemyDefeatedOrCaptured && this.enemy) {
        const loot = F.rollLoot(this.enemy.variant);
        const p = this.game.player;
        if (loot.gold > 0) {
          this.game.spawnLootCoin(this.enemy.rx, this.enemy.ry, loot.gold);
          this.game.addLog(`Loot de ${this.enemy.variant.name}: ${loot.gold} moeda(s) de ouro!`, 'log-warn');
        }
        for (const itemId of loot.items) {
          if (!p.inventory.includes(itemId) && D.EQUIPMENT_ITEMS[itemId]) {
            p.inventory.push(itemId);
            const itemName = D.EQUIPMENT_ITEMS[itemId].name;
            this.game.showToast(`💎 Drop Raro: ${itemName}!`);
            this.game.addLog(`${this.enemy.variant.name} deixou cair: ${itemName}!`, 'log-warn');
          }
        }
      }
      this.overlay.classList.add('hidden');
      this.game.onBattleEnd(this.enemy, enemyDefeatedOrCaptured);
      this.enemy = null;
    }

    log(msg, cls = '') {
      const div = document.createElement('div');
      div.className = `log-item ${cls}`;
      div.textContent = msg;
      this.logEl.appendChild(div);
      this.logEl.scrollTop = this.logEl.scrollHeight;
    }

    spawnFloat(text, x, y, extraClass = '') {
      const el = document.createElement('div');
      el.className = `float-num ${extraClass}`;
      el.style.left = `${(x / 840) * 100}%`;
      el.style.top = `${(y / 270) * 100}%`;
      el.textContent = text;
      this.floatLayer.appendChild(el);
      setTimeout(() => el.remove(), 1100);
    }

    updateHpBar(fillEl, textEl, cur, max) {
      const pct = Math.max(0, Math.min(100, (cur / Math.max(1, max)) * 100));
      fillEl.style.width = `${pct}%`;
      if (pct > 50) fillEl.style.background = 'linear-gradient(90deg, #32b862, #62e388)';
      else if (pct > 25) fillEl.style.background = 'linear-gradient(90deg, #d8a228, #f4cf58)';
      else fillEl.style.background = 'linear-gradient(90deg, #c93b3b, #f06e6e)';
      textEl.textContent = `${Math.max(0, Math.round(cur))}/${Math.round(max)}`;
    }

    renderStatusPill(el, statusId) {
      if (!statusId || !D.STATUS_INFO[statusId]) {
        el.classList.add('hidden');
        return;
      }
      const info = D.STATUS_INFO[statusId];
      el.className = `status-pill ${info.css}`;
      el.textContent = info.short;
      el.title = `${info.name} (Bônus Captura ×${info.captureBonus})`;
    }

    updateUI() {
      const p = this.game.player;
      const e = this.enemy;
      if (!e) return;

      const weather = D.WEATHERS[this.game.weather];
      document.getElementById('battle-weather-badge').textContent = `Clima: ${weather.icon} ${weather.name}`;
      document.getElementById('battle-turn-badge').textContent = `Turno ${this.turn}`;

      const mechBadge = document.getElementById('battle-mechanic-status');
      const flags = [];
      if (this.awakened) flags.push('Despertar +100');
      if (this.bastionTurns > 0) flags.push(`Bastião (${this.bastionTurns}t)`);
      if (flags.length > 0) {
        mechBadge.textContent = flags.join(' · ');
        mechBadge.classList.remove('hidden');
      } else {
        mechBadge.classList.add('hidden');
      }

      document.getElementById('btn-awaken').disabled = this.awakenUsed || this.busy;
      document.getElementById('btn-awaken').classList.toggle('active', this.awakened);
      document.getElementById('btn-bastion').disabled = this.bastionUsed || this.busy;
      document.getElementById('btn-bastion').classList.toggle('active', this.bastionTurns > 0);

      // Enemy Card
      document.getElementById('enemy-name').textContent = e.variant.name;
      const enemyTypeEl = document.getElementById('enemy-type');
      const eType = e.variant.types[0];
      enemyTypeEl.className = `badge badge-type type-${eType}`;
      enemyTypeEl.textContent = eType.toUpperCase();
      document.getElementById('enemy-lvl').textContent = `Nv. ${e.level}`;
      document.getElementById('enemy-nature').textContent = `Natureza: ${e.nature.name}`;
      document.getElementById('enemy-meta').textContent = `Taxa: ${e.variant.catchRate} · Vel: ${e.stats.spe} · EXP b:${e.variant.baseExp}`;
      this.updateHpBar(
        document.getElementById('enemy-hp-bar'),
        document.getElementById('enemy-hp-text'),
        e.hp, e.stats.hp
      );
      this.renderStatusPill(document.getElementById('enemy-status'), e.battleStatus);

      // Player Card
      document.getElementById('player-name').textContent = D.KNIGHT_BASE.name;
      document.getElementById('player-lvl').textContent = `Nv. ${p.level}`;
      document.getElementById('player-nature').textContent = `Natureza: ${p.nature.name}`;
      this.updateHpBar(
        document.getElementById('player-hp-bar'),
        document.getElementById('player-hp-text'),
        p.hp, p.stats.hp
      );
      this.renderStatusPill(document.getElementById('player-status'), p.battleStatus);

      const curLvlExp = F.calculateTotalExpForLevel(p.growthGroup, p.level);
      const nextLvlExp = p.level >= 100 ? curLvlExp : F.calculateTotalExpForLevel(p.growthGroup, p.level + 1);
      const expInLvl = Math.max(0, p.exp - curLvlExp);
      const expSpan = Math.max(1, nextLvlExp - curLvlExp);
      document.getElementById('player-exp-bar').style.width = `${p.level >= 100 ? 100 : (expInLvl / expSpan) * 100}%`;
      document.getElementById('player-exp-text').textContent = p.level >= 100 ? 'MÁX' : `${expInLvl}/${expSpan}`;

      this.game.updateTopHud();
    }

    renderMoves() {
      const grid = document.getElementById('move-grid');
      grid.innerHTML = '';
      const p = this.game.player;
      const styleMult = this.style === 'agile' ? 0.8 : (this.style === 'strong' ? 1.25 : 1.0);

      for (const moveId of p.equippedMoves) {
        const move = D.MOVES[moveId];
        if (!move) continue;
        const eff = F.getTypeEffectiveness(move.type, this.enemy ? this.enemy.variant.types : ['Normal']);
        const stab = D.KNIGHT_BASE.types.includes(move.type);
        const effCls = eff >= 2 ? 'eff-2' : eff === 0 ? 'eff-0' : eff < 1 ? 'eff-05' : 'eff-1';
        const effTxt = eff >= 2 ? `Super ×${eff}` : eff === 0 ? 'Imune ×0' : eff < 1 ? `Pouco ×${eff}` : 'Neutro ×1';
        const effPower = Math.max(1, Math.round(move.power * styleMult));

        const btn = document.createElement('button');
        btn.className = 'move-btn';
        btn.disabled = this.busy;
        btn.innerHTML = `
          <div class="move-top">
            <span>${move.name}</span>
            <span class="badge badge-type type-${move.type}">${move.type}</span>
          </div>
          <div class="move-meta">
            <span>${move.category === 'physical' ? 'Fís' : 'Esp'} · Pod ${effPower}${stab ? ' · STAB' : ''}${move.multiTarget ? ' · Área' : ''}</span>
            <span class="eff-tag ${effCls}">${effTxt}</span>
          </div>
        `;
        btn.title = move.desc;
        btn.addEventListener('click', () => this.executePlayerMove(move));
        grid.appendChild(btn);
      }
    }

    renderCaptureTab() {
      const grid = document.getElementById('orb-grid');
      const previewEl = document.getElementById('capture-preview');
      grid.innerHTML = '';
      if (!this.enemy) return;

      const regCount = this.game.registeredVariants.size;
      for (const orb of D.CAPTURE_ORBS) {
        const prev = F.calculateCapturePreview({
          hpMax: this.enemy.stats.hp,
          hpCur: this.enemy.hp,
          catchRate: this.enemy.variant.catchRate,
          orb,
          status: this.enemy.battleStatus,
          speciesRegistered: regCount
        });
        const btn = document.createElement('button');
        btn.className = 'orb-btn';
        btn.disabled = this.busy;
        const pct = (prev.approxCaptureProb * 100).toFixed(0);
        btn.innerHTML = `
          <div class="move-top">
            <span style="color:${orb.color}">● ${orb.name}</span>
            <span class="badge badge-neutral">${orb.guaranteed ? '100%' : `≈${pct}%`}</span>
          </div>
          <div class="move-meta">
            <span>${orb.desc}</span>
            <span>a = ${prev.a}</span>
          </div>
        `;
        btn.addEventListener('mouseenter', () => {
          previewEl.textContent = prev.breakdown + ` · Captura Crítica: ${(prev.critCaptureChance * 100).toFixed(1)}% (${regCount}/8 var.)`;
        });
        btn.addEventListener('click', () => this.executeCapture(orb));
        grid.appendChild(btn);
      }

      const defaultPrev = F.calculateCapturePreview({
        hpMax: this.enemy.stats.hp,
        hpCur: this.enemy.hp,
        catchRate: this.enemy.variant.catchRate,
        orb: D.CAPTURE_ORBS[0],
        status: this.enemy.battleStatus,
        speciesRegistered: regCount
      });
      previewEl.textContent = defaultPrev.breakdown + ` · Captura Crítica: ${(defaultPrev.critCaptureChance * 100).toFixed(1)}% (${regCount}/8 var.)`;
    }

    renderItemsTab() {
      const grid = document.getElementById('item-grid');
      grid.innerHTML = '';
      for (const item of D.BATTLE_ITEMS) {
        const btn = document.createElement('button');
        btn.className = 'orb-btn';
        btn.disabled = this.busy;
        btn.innerHTML = `
          <div class="move-top"><span>${item.name}</span></div>
          <div class="move-meta"><span>${item.desc}</span></div>
        `;
        btn.addEventListener('click', () => this.executeItem(item));
        grid.appendChild(btn);
      }
    }

    async executePlayerMove(move) {
      if (!this.active || this.busy) return;
      this.busy = true;
      this.renderMoves();
      SND.click();

      const p = this.game.player;
      const e = this.enemy;

      // Ordem de ação baseada em Velocidade + Estilo Ágil/Forte + prioridade
      const enemyMove = D.MOVES[e.variant.moves[Math.floor(Math.random() * e.variant.moves.length)]];
      const playerPriority = (move.priority || 0) + (this.style === 'agile' ? 1 : (this.style === 'strong' ? -1 : 0));
      const enemyPriority = enemyMove.priority || 0;

      let playerFirst = true;
      if (playerPriority < enemyPriority) playerFirst = false;
      else if (playerPriority === enemyPriority) {
        const pSpe = p.stats.spe * (p.battleStatus === 'paralyze' ? 0.5 : 1);
        const eSpe = e.stats.spe * (e.battleStatus === 'paralyze' ? 0.5 : 1);
        playerFirst = pSpe >= eSpe;
      }

      if (playerFirst) {
        const ended = await this.performKnightAttack(move);
        if (ended) return;
        await sleep(350);
        const playerLost = await this.performEnemyAttack(enemyMove);
        if (playerLost) return;
      } else {
        this.log(`${e.variant.name} foi mais rápido neste turno!`, 'log-info');
        const playerLost = await this.performEnemyAttack(enemyMove);
        if (playerLost) return;
        await sleep(350);
        const ended = await this.performKnightAttack(move);
        if (ended) return;
      }

      await this.endTurnTicks();
    }

    async performKnightAttack(move) {
      const p = this.game.player;
      const e = this.enemy;

      if (p.battleStatus === 'sleep') {
        this.log('Cavaleiro está dormindo e perdeu a vez!', 'log-info');
        return false;
      }

      this.anim.knightPose = 'attack';
      this.anim.knightOffsetX = -56;
      this.anim.slashEffect = 1.0;
      SND.slash();
      await sleep(170);

      const res = F.calculateDamage({
        level: p.level,
        move,
        attackerStats: p.stats,
        defenderStats: e.stats,
        attackerTypes: D.KNIGHT_BASE.types,
        defenderTypes: e.variant.types,
        weather: this.game.weather,
        attackerStatus: p.battleStatus,
        style: this.style,
        legacyCrit2x: this.game.legacyCrit2x
      });

      this.lastFormula = `[Cavaleiro → ${move.name}]\n${res.breakdown}`;
      this.formulaEl.textContent = res.breakdown;

      SND.hit(res.isCrit, res.effectiveness);
      if (res.damage > 0) {
        this.anim.slimePose = 'hurt';
        this.anim.slimeOffsetX = -14;
        e.hp = Math.max(0, e.hp - res.damage);
      }

      const floatCls = res.effectiveness === 0 ? 'float-miss' : (res.isCrit ? 'float-crit' : (res.effectiveness >= 2 ? 'float-super' : ''));
      this.spawnFloat(res.effectiveness === 0 ? 'IMUNE!' : `-${res.damage}${res.isCrit ? '!' : ''}`, 315, 112, floatCls);

      let msg = `Cavaleiro usou ${move.name}`;
      if (res.effectiveness === 0) msg += ` → ${e.variant.name} é IMUNE (×0)!`;
      else {
        msg += ` → ${res.damage} dano`;
        if (res.effectiveness >= 2) msg += ' (Super Efetivo!)';
        if (res.isCrit) msg += ` (CRÍTICO ×${res.critMod}!)`;
        if (res.weatherMod !== 1) msg += ` (Clima ×${res.weatherMod})`;
        if (res.burnMod !== 1) msg += ' (Queimado ×0,5)';
      }
      this.log(msg, res.effectiveness >= 2 || res.isCrit ? 'log-warn' : '');

      // Aplica efeito secundário (ex.: Brasa da Lâmina -> Queimadura)
      if (res.damage > 0 && move.statusEffect && !e.battleStatus && e.hp > 0) {
        if (Math.random() < move.statusEffect.chance) {
          e.battleStatus = move.statusEffect.id;
          const stName = D.STATUS_INFO[e.battleStatus].name;
          this.log(`${e.variant.name} ficou ${stName}!`, 'log-info');
          this.spawnFloat(stName.toUpperCase(), 315, 86, 'float-status');
        }
      }

      this.updateUI();
      await sleep(260);
      this.anim.knightPose = 'idle';
      this.anim.knightOffsetX = 0;
      this.anim.slimePose = 'idle';
      this.anim.slimeOffsetX = 0;

      if (e.hp <= 0) {
        await this.handleVictory();
        return true;
      }
      return false;
    }

    async performEnemyAttack(move) {
      const p = this.game.player;
      const e = this.enemy;

      if (e.battleStatus === 'sleep') {
        if (Math.random() < 0.25) {
          e.battleStatus = null;
          this.log(`${e.variant.name} acordou!`, 'log-info');
        } else {
          this.log(`${e.variant.name} está dormindo (Zzz)...`, 'log-info');
          this.spawnFloat('Zzz...', 315, 90, 'float-status');
          await sleep(260);
          return false;
        }
      }
      if (e.battleStatus === 'paralyze' && Math.random() < 0.25) {
        this.log(`${e.variant.name} está paralisado e não conseguiu se mover!`, 'log-info');
        this.spawnFloat('PARALISADO!', 315, 90, 'float-status');
        await sleep(260);
        return false;
      }

      this.anim.slimePose = 'attack';
      this.anim.slimeOffsetX = 52;
      SND.slimeHop();
      await sleep(170);

      const res = F.calculateDamage({
        level: e.level,
        move,
        attackerStats: e.stats,
        defenderStats: p.stats,
        attackerTypes: e.variant.types,
        defenderTypes: D.KNIGHT_BASE.types,
        weather: this.game.weather,
        attackerStatus: e.battleStatus,
        style: 'normal',
        legacyCrit2x: this.game.legacyCrit2x
      });

      this.lastFormula = `[${e.variant.name} → ${move.name}]\n${res.breakdown}`;
      this.formulaEl.textContent = res.breakdown;

      SND.hit(res.isCrit, res.effectiveness);
      this.anim.knightPose = 'hurt';
      this.anim.knightOffsetX = 14;
      p.hp = Math.max(0, p.hp - res.damage);

      this.spawnFloat(`-${res.damage}${res.isCrit ? '!' : ''}`, 510, 138, res.isCrit ? 'float-crit' : '');
      let msg = `${e.variant.name} usou ${move.name} → ${res.damage} dano`;
      if (res.isCrit) msg += ` (CRÍTICO!)`;
      if (res.burnMod !== 1) msg += ' (Queimado ×0,5)';
      this.log(msg, 'log-bad');

      if (move.statusEffect && !p.battleStatus && p.hp > 0 && Math.random() < move.statusEffect.chance) {
        p.battleStatus = move.statusEffect.id;
        this.log(`Cavaleiro ficou ${D.STATUS_INFO[p.battleStatus].name}!`, 'log-bad');
      }

      this.updateUI();
      await sleep(260);
      this.anim.slimePose = 'idle';
      this.anim.slimeOffsetX = 0;
      this.anim.knightPose = 'idle';
      this.anim.knightOffsetX = 0;

      if (p.hp <= 0) {
        this.log('O Cavaleiro foi derrotado! Recuperando-se na praça central...', 'log-bad');
        await sleep(800);
        this.bastionTurns = 0;
        this.awakened = false;
        this.recalcPlayerStats(true);
        this.game.player.tx = 10;
        this.game.player.ty = 10;
        this.game.player.rx = 10;
        this.game.player.ry = 10;
        this.game.player.path = [];
        this.game.addLog('Cavaleiro retornou à praça com HP restaurado.', 'log-info');
        this.close(false);
        return true;
      }
      return false;
    }

    async executeCapture(orb) {
      if (!this.active || this.busy) return;
      this.busy = true;
      this.renderMoves();
      this.renderCaptureTab();

      const e = this.enemy;
      const roll = F.rollCapture({
        hpMax: e.stats.hp,
        hpCur: e.hp,
        catchRate: e.variant.catchRate,
        orb,
        status: e.battleStatus,
        speciesRegistered: this.game.registeredVariants.size
      });

      this.lastFormula = `[Captura: ${orb.name}]\n${roll.breakdown}\n` +
        `Balanços: ${roll.checks} (${roll.isCriticalCapture ? 'CAPTURA CRÍTICA!' : 'Normal'}) · Acertos: ${roll.shakes}`;
      this.formulaEl.textContent = roll.breakdown + (roll.isCriticalCapture ? ' [CAPTURA CRÍTICA!]' : '');

      this.log(`Cavaleiro arremessou ${orb.name} (a = ${roll.a})!`, 'log-info');
      this.anim.knightPose = 'throw';
      SND.orbThrow();

      // Animação de voo em arco do orbe (de x=505,y=165 até x=315,y=168)
      this.anim.orb = { active: true, x: 505, y: 165, color: orb.color, angle: 0, glow: 0.4 };
      const steps = 18;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        this.anim.orb.x = 505 + (315 - 505) * t;
        this.anim.orb.y = 165 - Math.sin(t * Math.PI) * 95 + (170 - 165) * t;
        this.anim.orb.angle = t * Math.PI * 3;
        await sleep(22);
      }

      this.anim.knightPose = 'idle';
      this.anim.slimeVisible = false;
      this.anim.orb.y = 172;
      this.anim.orb.angle = 0;

      if (roll.isCriticalCapture) {
        this.spawnFloat('CAPTURA CRÍTICA!', 315, 112, 'float-crit');
        this.log('✨ Captura Crítica! Apenas 1 verificação de balanço!', 'log-warn');
      }

      // Verificações de balanço (1 ou 4)
      const shakesToShow = Math.max(1, roll.captured ? roll.checks : Math.min(roll.checks, roll.shakes + 1));
      for (let s = 1; s <= shakesToShow; s++) {
        await sleep(320);
        SND.orbShake();
        this.anim.orb.angle = -0.35;
        await sleep(90);
        this.anim.orb.angle = 0.35;
        await sleep(90);
        this.anim.orb.angle = 0;
        if (!roll.captured && s === shakesToShow) {
          break;
        }
        this.log(`Balanço ${s}/${roll.checks}...`);
      }

      await sleep(260);
      if (roll.captured) {
        this.anim.orb.glow = 0.9;
        SND.captureSuccess();
        this.spawnFloat('CAPTURADO!', 315, 116, 'float-heal');
        this.log(`🎉 ${e.variant.name} Nv.${e.level} capturado com sucesso!`, 'log-good');
        this.game.registerCapture(e, orb.name);
        await this.awardExpAndEvs(e, true);
        await sleep(750);
        this.close(true);
      } else {
        SND.captureFail();
        this.anim.orb = null;
        this.anim.slimeVisible = true;
        this.spawnFloat('ESCAPOU!', 315, 116, 'float-miss');
        this.log(`Oh não! O ${e.variant.name} escapou após ${roll.shakes}/${roll.checks} balanços!`, 'log-bad');
        await sleep(300);
        const enemyMove = D.MOVES[e.variant.moves[Math.floor(Math.random() * e.variant.moves.length)]];
        const playerLost = await this.performEnemyAttack(enemyMove);
        if (!playerLost) await this.endTurnTicks();
      }
    }

    async executeItem(item) {
      if (!this.active || this.busy) return;
      this.busy = true;
      const p = this.game.player;
      const e = this.enemy;

      if (item.effect === 'heal') {
        SND.heal();
        const before = p.hp;
        p.hp = Math.min(p.stats.hp, p.hp + item.amount);
        p.battleStatus = null;
        const gained = p.hp - before;
        this.spawnFloat(`+${gained} HP`, 515, 138, 'float-heal');
        this.log(`Cavaleiro usou ${item.name} e recuperou ${gained} HP!`, 'log-good');
      } else if (item.effect === 'status') {
        SND.orbThrow();
        e.battleStatus = item.status;
        const info = D.STATUS_INFO[item.status];
        this.spawnFloat(info.name.toUpperCase(), 315, 112, 'float-status');
        this.log(`Cavaleiro usou ${item.name}! ${e.variant.name} agora está ${info.name} (captura ×${info.captureBonus}).`, 'log-info');
      }

      this.updateUI();
      this.renderCaptureTab();
      await sleep(320);

      const enemyMove = D.MOVES[e.variant.moves[Math.floor(Math.random() * e.variant.moves.length)]];
      const playerLost = await this.performEnemyAttack(enemyMove);
      if (!playerLost) await this.endTurnTicks();
    }

    async endTurnTicks() {
      const p = this.game.player;
      const e = this.enemy;

      // Dano residual de queimadura (1/16 do HP máx)
      if (e && e.hp > 0 && e.battleStatus === 'burn') {
        const burnDmg = Math.max(1, Math.floor(e.stats.hp / 16));
        e.hp = Math.max(0, e.hp - burnDmg);
        this.log(`${e.variant.name} sofreu ${burnDmg} de dano pela Queimadura.`, 'log-warn');
        this.spawnFloat(`-${burnDmg} QUE`, 315, 124, 'float-super');
        if (e.hp <= 0) {
          this.updateUI();
          await this.handleVictory();
          return;
        }
      }

      if (this.bastionTurns > 0) {
        this.bastionTurns--;
        if (this.bastionTurns === 0) {
          this.recalcPlayerStats(false);
          this.log('O efeito de Bastião terminou. HP voltou ao normal.', 'log-info');
        }
      }

      this.turn++;
      this.busy = false;
      this.updateUI();
      this.renderMoves();
      this.renderCaptureTab();
      this.renderItemsTab();
    }

    async handleVictory() {
      const e = this.enemy;
      this.anim.slimeVisible = false;
      SND.captureSuccess();
      this.log(`🏆 ${e.variant.name} Nv.${e.level} foi derrotado!`, 'log-good');
      await this.awardExpAndEvs(e, false);
      await sleep(800);
      this.close(true);
    }

    async awardExpAndEvs(e, viaCapture) {
      const p = this.game.player;
      const expRes = F.calculateExpGain({
        baseExp: e.variant.baseExp,
        enemyLevel: e.level,
        playerLevel: p.level,
        participants: 1,
        luckyEgg: p.luckyEgg
      });

      p.exp += expRes.exp;
      const evGained = F.applyEvGain(p.evs, e.variant.evYield);
      const evText = Object.entries(evGained)
        .map(([k, v]) => `+${v} ${D.STAT_LABELS[k]}`)
        .join(', ');

      this.log(`${viaCapture ? '(Captura) ' : ''}+${expRes.exp} EXP${evText ? ` · EVs: ${evText}` : ''}`, 'log-info');
      this.lastFormula += `\n\n[Ganho de EXP]\n${expRes.breakdown}`;
      this.formulaEl.textContent = expRes.breakdown;

      const newLvl = F.getLevelFromExp(p.growthGroup, p.exp);
      if (newLvl > p.level) {
        const diff = newLvl - p.level;
        p.level = newLvl;
        this.recalcPlayerStats(false);
        p.hp = Math.min(p.stats.hp, p.hp + Math.ceil(p.stats.hp * 0.25));
        SND.levelUp();
        this.spawnFloat(`NÍVEL ${p.level}!`, 515, 115, 'float-crit');
        this.log(`⭐ Cavaleiro subiu +${diff} nível! Agora é Nível ${p.level}!`, 'log-warn');
        this.game.showToast(`⭐ Nível ${p.level} alcançado!`);
      }

      this.game.addLog(`${viaCapture ? 'Capturou' : 'Derrotou'} ${e.variant.name} Nv.${e.level} (+${expRes.exp} EXP).`, 'log-good');
      this.updateUI();
    }

    // ==========================
    // Renderização da Arena 2D
    // ==========================
    startLoop() {
      const tick = (ts) => {
        if (!this.active) return;
        this.renderArena(ts / 1000);
        this.anim.rafId = requestAnimationFrame(tick);
      };
      this.anim.rafId = requestAnimationFrame(tick);
    }

    renderArena(timeSec) {
      const ctx = this.ctx;
      const w = 840;
      const h = 270;
      const weather = this.game.weather;

      // Céu degradê conforme clima
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
      if (weather === 'sun') {
        sky.addColorStop(0, '#4d9ee0');
        sky.addColorStop(1, '#f7e5a8');
      } else if (weather === 'rain') {
        sky.addColorStop(0, '#2a3c4f');
        sky.addColorStop(1, '#667f94');
      } else if (weather === 'snow') {
        sky.addColorStop(0, '#5a7ea3');
        sky.addColorStop(1, '#e6f2ff');
      } else if (weather === 'sandstorm') {
        sky.addColorStop(0, '#8c6438');
        sky.addColorStop(1, '#e0b97b');
      } else {
        sky.addColorStop(0, '#5a9fd6');
        sky.addColorStop(1, '#c8e8d8');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Colinas suaves ao fundo
      ctx.fillStyle = weather === 'rain' ? '#2e4e44' : (weather === 'snow' ? '#7d9db8' : (weather === 'sandstorm' ? '#9e7844' : '#4a8548'));
      ctx.beginPath();
      ctx.moveTo(0, 160);
      ctx.quadraticCurveTo(180, 95, 420, 145);
      ctx.quadraticCurveTo(640, 102, 840, 152);
      ctx.lineTo(840, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Prado principal
      const ground = ctx.createLinearGradient(0, 130, 0, h);
      if (weather === 'sun') {
        ground.addColorStop(0, '#72b552');
        ground.addColorStop(1, '#437a30');
      } else if (weather === 'rain') {
        ground.addColorStop(0, '#426e44');
        ground.addColorStop(1, '#26442a');
      } else if (weather === 'snow') {
        ground.addColorStop(0, '#b5cfe0');
        ground.addColorStop(1, '#7e9cb0');
      } else if (weather === 'sandstorm') {
        ground.addColorStop(0, '#c7a164');
        ground.addColorStop(1, '#8c6b39');
      } else {
        ground.addColorStop(0, '#66a84c');
        ground.addColorStop(1, '#3b6e2d');
      }
      ctx.fillStyle = ground;
      ctx.fillRect(0, 136, w, h - 136);

      // Plataformas ovais isométricas para os lutadores
      const drawPlatform = (px, py, rx, ry) => {
        ctx.fillStyle = 'rgba(26, 48, 22, 0.35)';
        ctx.beginPath();
        ctx.ellipse(px, py + 8, rx + 8, ry + 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#92b969';
        ctx.strokeStyle = '#537b36';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      };

      drawPlatform(315, 192, 86, 26);
      drawPlatform(515, 212, 92, 28);

      // Árvores decorativas no fundo
      S.drawProp(ctx, 130, 152, 'tree', timeSec);
      S.drawProp(ctx, 725, 154, 'tree', timeSec);
      S.drawProp(ctx, 415, 146, 'bush', timeSec);

      // Desenha Slime (Tipo Normal)
      if (this.enemy && this.anim.slimeVisible) {
        if (this.enemy.variant.isBoss) {
          const pulse = 0.28 + Math.sin(timeSec * 4) * 0.1;
          ctx.strokeStyle = `rgba(255, 212, 85, ${pulse + 0.35})`;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.ellipse(315, 192, 92 + Math.sin(timeSec * 3) * 4, 30 + Math.sin(timeSec * 3) * 1.5, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        const frame = Math.floor(timeSec * 4) % 4;
        const slimeSprite = S.getSlimeSprite(this.enemy.variant, this.anim.slimePose, frame, this.enemy.battleStatus);
        const sScale = (this.enemy.variant.isBoss ? 3.1 : 3.5) * this.enemy.variant.scale;
        const sw = slimeSprite.width * sScale;
        const sh = slimeSprite.height * sScale;
        const sx = 315 + this.anim.slimeOffsetX - sw / 2;
        const sy = 198 - sh;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(slimeSprite, sx, sy, sw, sh);

        // Ícone flutuante se dormindo/queimado
        if (this.enemy.battleStatus === 'sleep') {
          ctx.fillStyle = '#eef4ff';
          ctx.font = 'bold 18px sans-serif';
          ctx.fillText('Z', 352 + Math.sin(timeSec * 3) * 4, 118 - (timeSec * 12) % 18);
        } else if (this.enemy.battleStatus === 'burn') {
          ctx.font = '20px sans-serif';
          ctx.fillText('🔥', 352, 134 + Math.sin(timeSec * 6) * 4);
        }
      }

      // Desenha Cavaleiro (voltado para o Slime -> 'sw')
      const kFrame = Math.floor(timeSec * 3.5) % 4;
      const kSprite = S.getKnightSprite('sw', this.anim.knightPose, kFrame, this.awakened);
      const kScale = this.bastionTurns > 0 ? 4.2 : 3.35;
      const kw = kSprite.width * kScale;
      const kh = kSprite.height * kScale;
      const kx = 515 + this.anim.knightOffsetX - kw / 2;
      const ky = 222 - kh;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(kSprite, kx, ky, kw, kh);

      // Efeito de corte
      if (this.anim.slashEffect > 0) {
        ctx.save();
        ctx.strokeStyle = `rgba(255, 255, 225, ${this.anim.slashEffect})`;
        ctx.lineWidth = 6 * this.anim.slashEffect;
        ctx.beginPath();
        ctx.arc(315, 148, 48, -Math.PI * 0.65, Math.PI * 0.4);
        ctx.stroke();
        ctx.restore();
        this.anim.slashEffect = Math.max(0, this.anim.slashEffect - 0.09);
      }

      // Orbe de Captura
      if (this.anim.orb && this.anim.orb.active) {
        S.drawOrb(ctx, this.anim.orb.x, this.anim.orb.y, 16, this.anim.orb.color, this.anim.orb.angle, this.anim.orb.glow);
      }

      // Efeitos de clima na arena
      if (weather === 'sun') {
        ctx.fillStyle = 'rgba(255, 232, 130, 0.14)';
        for (let i = 0; i < 4; i++) {
          const rx = ((i * 220 + timeSec * 15) % (w + 140)) - 70;
          ctx.beginPath();
          ctx.moveTo(rx, 0);
          ctx.lineTo(rx + 60, 0);
          ctx.lineTo(rx - 90, h);
          ctx.lineTo(rx - 150, h);
          ctx.closePath();
          ctx.fill();
        }
      } else if (weather === 'rain') {
        ctx.strokeStyle = 'rgba(185, 225, 255, 0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = 0; i < 48; i++) {
          const rx = (i * 53 + timeSec * 240) % w;
          const ry = (i * 37 + timeSec * 480) % h;
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 7, ry + 18);
        }
        ctx.stroke();
      } else if (weather === 'snow') {
        ctx.fillStyle = 'rgba(245, 251, 255, 0.85)';
        for (let i = 0; i < 55; i++) {
          const sx = ((i * 71 + Math.sin(timeSec * 1.4 + i) * 26 + timeSec * 22) % w);
          const sy = (i * 43 + timeSec * 52) % h;
          ctx.beginPath();
          ctx.arc(sx, sy, 2 + (i % 3), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (weather === 'sandstorm') {
        ctx.fillStyle = 'rgba(218, 178, 106, 0.18)';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(235, 198, 128, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < 44; i++) {
          const sx = (i * 61 + timeSec * 380) % w;
          const sy = (i * 29 + timeSec * 40 + Math.sin(timeSec * 3 + i) * 14) % h;
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx - 24, sy + 5);
        }
        ctx.stroke();
      }
    }
  }

  global.BattleEngine = BattleEngine;
})(window);
