/* ============================================================================
 * js/app.js
 * Loop principal do cenário isométrico 20×20 (estilo Ragnarok Online),
 * movimentação do Cavaleiro (clique BFS + WASD/Setas), IA dos Slimes (Normal),
 * partículas climáticas e painéis interativos do Compêndio.
 * ============================================================================ */
(function (global) {
  'use strict';

  const D = global.GameData;
  const F = global.Formulas;
  const S = global.Sprites;
  const WM = global.WorldMap;
  const SND = global.Sound;

  const MAX_SLIMES = 12;
  const WEATHER_ORDER = ['clear', 'sun', 'rain', 'snow', 'sandstorm'];

  class GameApp {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.ctx = this.canvas.getContext('2d');
      this.ctx.imageSmoothingEnabled = false;

      this.worldMap = WM.createWorldMap();
      this.weather = 'clear';
      this.legacyCrit2x = false;

      // Câmera
      this.zoom = 1.02;
      this.camX = 0;
      this.camY = -10;
      this.hoverTile = null;
      this.hoverSlime = null;

      // Combate automático (estilo Pokémon Scarlet/Violet — Let's Go!)
      this.autoMode = true;
      this.manualWalking = false;
      this.returningToHeal = false;
      this.attackCooldown = 0;
      this.knightAttackTimer = 0;
      this.knightHurtTimer = 0;
      this.bossRespawnTimer = 0;
      this.worldFloats = [];     // { x, y, text, color, life, maxLife, big }
      this.worldParticles = [];  // { x, y, vx, vy, color, life, maxLife, size }
      this.slashArcs = [];       // { x, y, angle, life, maxLife }
      this.worldCoins = [];      // { x, y, z, vz, amount, age, phase }

      // Jogador: Cavaleiro
      const startNature = D.NATURES.find((n) => n.id === 'adamant') || F.generateRandomNature();
      const startIvs = F.generateRandomIVs();
      const startEvs = F.createEmptyEVs();
      const startLevel = 5;
      const startGroup = D.KNIGHT_BASE.growthGroup;
      const startExp = F.calculateTotalExpForLevel(startGroup, startLevel);
      const startEquipped = { ...D.STARTER_EQUIP };
      const startInventory = [...D.STARTER_INVENTORY];
      const baseCalcStats = F.calculateStats(D.KNIGHT_BASE.baseStats, startIvs, startEvs, startLevel, startNature);
      const startStats = F.applyEquipBonuses(baseCalcStats, F.sumEquipBonuses(startEquipped));

      this.statusTab = 'equip';        // 'equip' (padrão, primeira aba!) | 'stats'
      this.selectedEquipSlot = 'sword';
      this.hoveredInvItem = null;

      this.player = {
        tx: 10, ty: 10,       // posição lógica no grid 20×20
        rx: 10, ry: 10,       // posição interpolada suave
        facing: 'se',
        moving: false,
        path: [],
        targetSlimeId: null,
        moveSpeed: 4.8,
        level: startLevel,
        exp: startExp,
        gold: 0,
        growthGroup: startGroup,
        nature: startNature,
        ivs: startIvs,
        evs: startEvs,
        equipped: startEquipped,
        inventory: startInventory,
        stats: startStats,
        hp: startStats.hp,
        equippedMoves: [...D.DEFAULT_KNIGHT_MOVES],
        luckyEgg: false,
        battleStatus: null
      };

      // Slimes ativos no mapa (TODOS Tipo: Normal)
      this.slimes = [];
      this.nextSlimeId = 1;
      this.capturedSlimes = [];
      this.registeredVariants = new Set();

      // Partículas climáticas do mapa
      this.particles = [];
      for (let i = 0; i < 65; i++) {
        this.particles.push({
          x: Math.random(),
          y: Math.random(),
          speed: 0.4 + Math.random() * 0.7,
          phase: Math.random() * Math.PI * 2
        });
      }

      // Teclas pressionadas
      this.keys = new Set();
      this.lastTime = 0;
      this.timeSec = 0;
      this.toastTimer = null;

      // Inicializa batalha
      this.battle = new global.BattleEngine(this);

      // Spawna Slimes iniciais + 1 Chefe (Rei Slime)
      this.ensureSlimePopulation();
      this.spawnBoss();
      this.drawPortrait();
      this.bindEvents();
      this.handleResize();
      this.updateTopHud();

      this.addLog('Modo Auto ATIVO! Cavaleiro caça Slimes Normais sozinho. Clique no 👑 Chefe para batalha por turnos!', 'log-info');
      requestAnimationFrame((t) => this.loop(t));
    }

    // ==========================
    // Projeção Isométrica
    // ==========================
    getScale() {
      return this.zoom * (this.dpr || 1);
    }

    gridToWorld(gx, gy) {
      return {
        x: (gx - gy) * (S.TILE_W / 2),
        y: (gx + gy) * (S.TILE_H / 2)
      };
    }

    screenToGrid(sx, sy) {
      const sc = this.getScale();
      const wx = (sx - this.canvas.width / 2) / sc + this.camX;
      const wy = (sy - this.canvas.height / 2) / sc + this.camY;
      const hw = S.TILE_W / 2;
      const hh = S.TILE_H / 2;
      const gx = (wx / hw + wy / hh) / 2;
      const gy = (wy / hh - wx / hw) / 2;
      return { gx: Math.round(gx), gy: Math.round(gy) };
    }

    worldToScreen(wx, wy) {
      const sc = this.getScale();
      return {
        x: (wx - this.camX) * sc + this.canvas.width / 2,
        y: (wy - this.camY) * sc + this.canvas.height / 2
      };
    }

    // ==========================
    // Spawning de Slimes (NORMAL, ÁGUA, FOGO, GRAMA)
    // ==========================
    pickSlimeVariant() {
      const r = Math.random();
      if (r < 0.22) return D.SLIME_VARIANTS.comum;
      if (r < 0.34) return D.SLIME_VARIANTS.veloz;
      if (r < 0.44) return D.SLIME_VARIANTS.robusto;
      if (r < 0.50) return D.SLIME_VARIANTS.veterano;
      if (r < 0.67) return D.SLIME_VARIANTS.agua;
      if (r < 0.84) return D.SLIME_VARIANTS.fogo;
      return D.SLIME_VARIANTS.grama;
    }

    spawnSlime() {
      const occupied = new Set(this.slimes.map((s) => `${s.tx},${s.ty}`));
      occupied.add(`${this.player.tx},${this.player.ty}`);

      for (let attempt = 0; attempt < 80; attempt++) {
        const tx = 1 + Math.floor(Math.random() * (WM.MAP_SIZE - 2));
        const ty = 1 + Math.floor(Math.random() * (WM.MAP_SIZE - 2));
        if (!this.worldMap.isWalkable(tx, ty)) continue;
        if (occupied.has(`${tx},${ty}`)) continue;
        // Evita spawnar exatamente colado no jogador
        if (Math.abs(tx - this.player.tx) + Math.abs(ty - this.player.ty) < 3) continue;

        const variant = this.pickSlimeVariant();
        const levelBase = Math.max(1, this.player.level - 2);
        const levelSpan = variant.id === 'veterano' ? 3 : 3;
        const level = Math.min(100, levelBase + Math.floor(Math.random() * levelSpan) + (variant.id === 'veterano' ? 1 : 0));
        const ivs = F.generateRandomIVs();
        const evs = F.createEmptyEVs();
        const nature = F.generateRandomNature();
        const stats = F.calculateStats(variant.baseStats, ivs, evs, level, nature);

        this.slimes.push({
          id: this.nextSlimeId++,
          variant,
          level,
          ivs,
          evs,
          nature,
          stats,
          hp: stats.hp,
          tx, ty,
          rx: tx, ry: ty,
          hopTimer: 1.5 + Math.random() * 2.5,
          hopping: false,
          hopPhase: Math.random() * 10,
          hurtTimer: 0,
          attackCooldown: 0.6
        });
        return;
      }
    }

    spawnBoss() {
      if (this.slimes.some((s) => s.variant.isBoss)) return;
      const occupied = new Set(this.slimes.map((s) => `${s.tx},${s.ty}`));
      occupied.add(`${this.player.tx},${this.player.ty}`);
      const variant = D.BOSS_SLIME;

      for (let attempt = 0; attempt < 120; attempt++) {
        const tx = 2 + Math.floor(Math.random() * (WM.MAP_SIZE - 4));
        const ty = 2 + Math.floor(Math.random() * (WM.MAP_SIZE - 4));
        if (!this.worldMap.isWalkable(tx, ty)) continue;
        if (occupied.has(`${tx},${ty}`)) continue;
        if (Math.abs(tx - this.player.tx) + Math.abs(ty - this.player.ty) < 5) continue;

        const level = Math.min(100, Math.max(4, this.player.level + 2));
        const ivs = F.generateRandomIVs();
        const evs = F.createEmptyEVs();
        const nature = F.generateRandomNature();
        const stats = F.calculateStats(variant.baseStats, ivs, evs, level, nature);

        this.slimes.push({
          id: this.nextSlimeId++,
          variant,
          level,
          ivs,
          evs,
          nature,
          stats,
          hp: stats.hp,
          tx, ty,
          rx: tx, ry: ty,
          hopTimer: 2.8 + Math.random() * 2.5,
          hopping: false,
          hopPhase: 0,
          hurtTimer: 0,
          attackCooldown: 0
        });
        this.addLog(`👑 Chefe ${variant.name} Nv.${level} (Normal) apareceu no prado!`, 'log-warn');
        this.updateTopHud();
        return;
      }
    }

    getActiveBoss() {
      return this.slimes.find((s) => s.variant.isBoss) || null;
    }

    ensureSlimePopulation() {
      const normals = this.slimes.filter((s) => !s.variant.isBoss).length;
      for (let i = normals; i < MAX_SLIMES; i++) {
        this.spawnSlime();
      }
    }

    registerCapture(slime, orbName) {
      this.registeredVariants.add(slime.variant.id);
      this.capturedSlimes.unshift({
        id: slime.id,
        variant: slime.variant,
        level: slime.level,
        nature: slime.nature,
        ivs: { ...slime.ivs },
        stats: { ...slime.stats },
        orbName
      });
      this.updateTopHud();
    }

    onBattleEnd(slime, removed) {
      if (removed && slime) {
        this.slimes = this.slimes.filter((s) => s.id !== slime.id);
        if (slime.variant.isBoss) {
          this.bossRespawnTimer = 14;
          this.addLog('Novo Chefe surgirá em ~14s...', 'log-info');
        }
        setTimeout(() => this.ensureSlimePopulation(), 1200);
      }
      this.player.targetSlimeId = null;
      this.updateTopHud();
    }

    // ==========================
    // Controles e Eventos
    // ==========================
    bindEvents() {
      window.addEventListener('resize', () => this.handleResize());

      this.canvas.addEventListener('mousemove', (ev) => {
        if (this.isAnyOverlayOpen()) return;
        const rect = this.canvas.getBoundingClientRect();
        const sx = (ev.clientX - rect.left) * (this.canvas.width / rect.width);
        const sy = (ev.clientY - rect.top) * (this.canvas.height / rect.height);
        this.updateHover(sx, sy);
      });

      this.canvas.addEventListener('mouseleave', () => {
        this.hoverTile = null;
        this.hoverSlime = null;
      });

      this.canvas.addEventListener('click', (ev) => {
        if (this.isAnyOverlayOpen()) return;
        SND.ensureContext();
        const rect = this.canvas.getBoundingClientRect();
        const sx = (ev.clientX - rect.left) * (this.canvas.width / rect.width);
        const sy = (ev.clientY - rect.top) * (this.canvas.height / rect.height);
        this.updateHover(sx, sy);

        if (this.hoverSlime) {
          this.returningToHeal = false;
          this.manualWalking = false;
          this.engageOrWalkToSlime(this.hoverSlime);
        } else if (this.hoverTile && this.worldMap.isWalkable(this.hoverTile.gx, this.hoverTile.gy)) {
          const blocked = new Set(this.slimes.map((s) => `${s.tx},${s.ty}`));
          const path = WM.findPath(this.worldMap, this.player.tx, this.player.ty, this.hoverTile.gx, this.hoverTile.gy, blocked);
          if (path.length > 0) {
            this.player.path = path;
            this.player.targetSlimeId = null;
            this.returningToHeal = false;
            this.manualWalking = true;
            SND.click();
          }
        }
      });

      this.canvas.addEventListener('wheel', (ev) => {
        if (this.isAnyOverlayOpen()) return;
        ev.preventDefault();
        const delta = ev.deltaY < 0 ? 0.1 : -0.1;
        this.zoom = F.clamp(Number((this.zoom + delta).toFixed(2)), 0.72, 2.0);
      }, { passive: false });

      window.addEventListener('keydown', (ev) => {
        const k = ev.key.toLowerCase();
        if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
          if (!this.isAnyOverlayOpen()) ev.preventDefault();
        }
        if (k === 'escape') {
          this.closeAllModals();
          return;
        }
        if (this.isAnyOverlayOpen()) return;

        this.keys.add(k);
        if (k === 'e' || k === ' ' || k === 'enter') {
          const boss = this.getActiveBoss();
          if (boss && Math.hypot(boss.rx - this.player.rx, boss.ry - this.player.ry) <= 2.8) {
            this.battle.start(boss);
          } else {
            const nearest = this.findNearestSlime(3.0, true);
            if (nearest) {
              this.engageOrWalkToSlime(nearest);
            } else {
              this.showToast('Nenhum Slime por perto. Clique no 👑 Chefe para batalha por turnos!');
            }
          }
        }
      });

      window.addEventListener('keyup', (ev) => {
        this.keys.delete(ev.key.toLowerCase());
      });

      // Botão Auto-Combate (estilo Pokémon Scarlet/Violet Let's Go!)
      document.getElementById('btn-auto').addEventListener('click', () => {
        SND.click();
        this.autoMode = !this.autoMode;
        if (!this.autoMode) {
          this.returningToHeal = false;
          this.player.path = [];
          this.player.targetSlimeId = null;
        }
        this.updateTopHud();
        this.showToast(this.autoMode ? '⚔ Auto-combate ATIVADO!' : 'Auto-combate pausado.');
      });

      // Botão ir até o Chefe (inicia batalha por turnos ao chegar)
      document.getElementById('btn-boss').addEventListener('click', () => {
        if (this.isAnyOverlayOpen()) return;
        const boss = this.getActiveBoss();
        if (!boss) {
          this.showToast(`Próximo Chefe surgirá em ${Math.ceil(this.bossRespawnTimer)}s.`);
          return;
        }
        this.returningToHeal = false;
        this.manualWalking = false;
        this.engageOrWalkToSlime(boss);
        this.showToast(`👑 Indo enfrentar ${boss.variant.name} (batalha por turnos)!`);
      });

      // Botões do HUD superior
      document.getElementById('btn-weather').addEventListener('click', () => {
        SND.click();
        const idx = WEATHER_ORDER.indexOf(this.weather);
        this.weather = WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
        const w = D.WEATHERS[this.weather];
        document.getElementById('weather-icon').textContent = w.icon;
        document.getElementById('weather-label').textContent = w.name;
        this.showToast(`${w.icon} Clima: ${w.name} — ${w.desc}`);
        this.addLog(`Clima alterado para ${w.name}. ${w.desc}`, 'log-info');
      });

      document.getElementById('btn-heal').addEventListener('click', () => {
        SND.heal();
        this.player.hp = this.player.stats.hp;
        this.player.battleStatus = null;
        this.updateTopHud();
        this.showToast('💚 HP do Cavaleiro totalmente restaurado!');
        this.addLog('Cavaleiro descansou e recuperou todo o HP.', 'log-good');
      });

      document.getElementById('btn-mute').addEventListener('click', (ev) => {
        const muted = SND.toggleMute();
        ev.currentTarget.textContent = muted ? '🔇' : '🔊';
      });

      document.getElementById('btn-stats').addEventListener('click', () => {
        SND.click();
        this.statusTab = 'equip'; // Sempre abre primeiro na aba Equipamentos / Inventário!
        this.openStatsModal();
      });
      document.getElementById('btn-bestiary').addEventListener('click', () => { SND.click(); this.openBestiaryModal(); });
      document.getElementById('btn-types').addEventListener('click', () => { SND.click(); this.openTypesModal(); });
      document.getElementById('btn-compendium').addEventListener('click', () => { SND.click(); this.openCompendiumModal(); });

      // Botões fechar modal
      document.querySelectorAll('.btn-close').forEach((btn) => {
        btn.addEventListener('click', () => {
          SND.click();
          document.getElementById(btn.dataset.close).classList.add('hidden');
        });
      });
    }

    handleResize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.ctx.imageSmoothingEnabled = false;
      this.dpr = dpr;
      // Ajusta zoom confortável em telas menores
      if (w < 860 && this.zoom > 1.0) this.zoom = 0.92;
    }

    isAnyOverlayOpen() {
      if (this.battle.active) return true;
      return Array.from(document.querySelectorAll('.overlay')).some((el) => !el.classList.contains('hidden'));
    }

    closeAllModals() {
      ['modal-stats', 'modal-bestiary', 'modal-types', 'modal-compendium'].forEach((id) => {
        document.getElementById(id).classList.add('hidden');
      });
    }

    updateHover(sx, sy) {
      // Testa primeiro se o cursor está sobre algum Slime (mais intuitivo clicar nele)
      let hit = null;
      let bestDist = Infinity;
      const sc = this.getScale();
      for (const s of this.slimes) {
        const w = this.gridToWorld(s.rx, s.ry);
        const p = this.worldToScreen(w.x, w.y - 16);
        const dx = sx - p.x;
        const dy = sy - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 28 * sc && dist < bestDist) {
          bestDist = dist;
          hit = s;
        }
      }
      this.hoverSlime = hit;

      const { gx, gy } = this.screenToGrid(sx, sy);
      this.hoverTile = this.worldMap.isInside(gx, gy) ? { gx, gy } : null;
    }

    findNearestSlime(maxDist = 2.0, includeBoss = false) {
      let best = null;
      let minD = maxDist;
      for (const s of this.slimes) {
        if (!includeBoss && s.variant.isBoss) continue;
        const d = Math.hypot(s.rx - this.player.rx, s.ry - this.player.ry);
        if (d <= minD) {
          minD = d;
          best = s;
        }
      }
      return best;
    }

    engageOrWalkToSlime(slime) {
      const dist = Math.abs(slime.tx - this.player.tx) + Math.abs(slime.ty - this.player.ty);
      if (dist <= 1) {
        this.faceTowards(slime.tx, slime.ty);
        if (slime.variant.isBoss) {
          this.battle.start(slime);
        } else {
          this.player.targetSlimeId = slime.id;
          this.player.path = [];
        }
        return;
      }
      // Caminha até um tile adjacente ao Slime
      const adj = [
        [slime.tx + 1, slime.ty], [slime.tx - 1, slime.ty],
        [slime.tx, slime.ty + 1], [slime.tx, slime.ty - 1]
      ].filter(([x, y]) => this.worldMap.isWalkable(x, y));

      if (adj.length === 0) return;
      adj.sort((a, b) =>
        (Math.abs(a[0] - this.player.tx) + Math.abs(a[1] - this.player.ty)) -
        (Math.abs(b[0] - this.player.tx) + Math.abs(b[1] - this.player.ty))
      );

      const blocked = new Set(this.slimes.map((s) => `${s.tx},${s.ty}`));
      const path = WM.findPath(this.worldMap, this.player.tx, this.player.ty, adj[0][0], adj[0][1], blocked);
      if (path.length > 0) {
        this.player.path = path;
        this.player.targetSlimeId = slime.id;
        SND.click();
      }
    }

    // ==============================================
    // IA de Combate Automático (estilo Let's Go!)
    // ==============================================
    pickBestMoveForSlime(slime) {
      const p = this.player;
      let bestMove = D.MOVES[p.equippedMoves[0]] || D.MOVES.corte_espada;
      let bestScore = -1;
      for (const id of p.equippedMoves) {
        const m = D.MOVES[id];
        if (!m) continue;
        const eff = F.getTypeEffectiveness(m.type, slime.variant.types);
        const stab = D.KNIGHT_BASE.types.includes(m.type) ? 1.5 : 1.0;
        let weatherMod = 1.0;
        if (this.weather === 'sun') {
          if (m.type === 'Fogo') weatherMod = 1.5;
          else if (m.type === 'Água') weatherMod = 0.5;
        } else if (this.weather === 'rain') {
          if (m.type === 'Água') weatherMod = 1.5;
          else if (m.type === 'Fogo') weatherMod = 0.5;
        } else if (this.weather === 'snow') {
          if (m.type === 'Gelo') weatherMod = 1.5;
        } else if (this.weather === 'sandstorm') {
          if (m.type === 'Terra' || m.type === 'Pedra') weatherMod = 1.5;
        }
        const score = m.power * eff * stab * weatherMod;
        if (score > bestScore) {
          bestScore = score;
          bestMove = m;
        }
      }
      return bestMove;
    }

    spawnWorldFloat(gx, gy, text, color = '#ffffff', big = false) {
      const pos = this.gridToWorld(gx, gy);
      this.worldFloats.push({
        x: pos.x + (Math.random() - 0.5) * 14,
        y: pos.y - 34,
        text,
        color,
        big,
        life: 1.05,
        maxLife: 1.05
      });
    }

    spawnLootCoin(gx, gy, amount) {
      const pos = this.gridToWorld(gx, gy);
      this.worldCoins.push({
        x: pos.x + (Math.random() - 0.5) * 14,
        y: pos.y - 6,
        z: 10,
        vz: 115,
        amount,
        age: 0,
        phase: Math.random() * Math.PI * 2
      });
    }

    spawnSlimeBurst(gx, gy, palette) {
      const pos = this.gridToWorld(gx, gy);
      const colors = [palette.body, palette.light, palette.cheek, '#ffffff'];
      for (let i = 0; i < 14; i++) {
        const ang = (Math.PI * 2 * i) / 14 + (Math.random() - 0.5) * 0.4;
        const spd = 24 + Math.random() * 44;
        this.worldParticles.push({
          x: pos.x,
          y: pos.y - 12,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 24,
          color: colors[i % colors.length],
          size: 3 + Math.random() * 3,
          life: 0.45 + Math.random() * 0.3,
          maxLife: 0.75
        });
      }
    }

    performAutoAttack(slime) {
      const p = this.player;
      const move = this.pickBestMoveForSlime(slime);
      this.faceTowards(slime.tx, slime.ty);
      this.knightAttackTimer = 0.28;
      this.attackCooldown = 0.85;

      const kPos = this.gridToWorld(p.rx, p.ry);
      const sPos = this.gridToWorld(slime.rx, slime.ry);
      this.slashArcs.push({
        x: (kPos.x + sPos.x) / 2,
        y: (kPos.y + sPos.y) / 2 - 14,
        angle: Math.atan2(sPos.y - kPos.y, sPos.x - kPos.x),
        life: 0.22,
        maxLife: 0.22
      });

      const res = F.calculateDamage({
        level: p.level,
        move,
        attackerStats: p.stats,
        defenderStats: slime.stats,
        attackerTypes: D.KNIGHT_BASE.types,
        defenderTypes: slime.variant.types,
        weather: this.weather,
        attackerStatus: p.battleStatus,
        style: 'normal',
        legacyCrit2x: this.legacyCrit2x
      });

      SND.slash();
      SND.hit(res.isCrit, res.effectiveness);

      const strip = document.getElementById('auto-formula-strip');
      if (strip) {
        strip.textContent = `Auto [${move.name} → ${slime.variant.name}]: ${res.breakdown}`;
      }

      if (res.damage > 0) {
        slime.hp = Math.max(0, slime.hp - res.damage);
        slime.hurtTimer = 0.25;
        slime.hopTimer = Math.max(slime.hopTimer, 1.4); // pausa pulinho durante luta
      }

      const col = res.effectiveness === 0 ? '#cdd3dc' : (res.isCrit ? '#ffe159' : (res.effectiveness >= 2 ? '#ff9947' : '#ffffff'));
      this.spawnWorldFloat(
        slime.rx, slime.ry,
        res.effectiveness === 0 ? 'IMUNE!' : `-${res.damage}${res.isCrit ? '!' : ''}`,
        col,
        res.isCrit || res.effectiveness >= 2
      );

      // Derrotou Slime Normal no auto-combate!
      if (slime.hp <= 0) {
        this.spawnSlimeBurst(slime.rx, slime.ry, slime.variant.palette);
        const expRes = F.calculateExpGain({
          baseExp: slime.variant.baseExp,
          enemyLevel: slime.level,
          playerLevel: p.level,
          participants: 1,
          luckyEgg: p.luckyEgg
        });
        p.exp += expRes.exp;
        const evGained = F.applyEvGain(p.evs, slime.variant.evYield);
        const evText = Object.entries(evGained).map(([k, v]) => `+${v} ${D.STAT_LABELS[k]}`).join(', ');

        this.spawnWorldFloat(p.rx, p.ry, `+${expRes.exp} EXP`, '#67c8ff', false);
        this.addLog(`Auto: derrotou ${slime.variant.name} Nv.${slime.level} (+${expRes.exp} EXP${evText ? ` · ${evText}` : ''}).`, 'log-good');

        // Rola a tabela de loot do Slime (moeda de ouro coletada automaticamente + chance de item raro)
        const loot = F.rollLoot(slime.variant);
        if (loot.gold > 0) {
          this.spawnLootCoin(slime.rx, slime.ry, loot.gold);
        }
        for (const itemId of loot.items) {
          if (!p.inventory.includes(itemId) && D.EQUIPMENT_ITEMS[itemId]) {
            p.inventory.push(itemId);
            const itemName = D.EQUIPMENT_ITEMS[itemId].name;
            this.showToast(`💎 Drop: ${itemName}!`);
            this.addLog(`Loot raro de ${slime.variant.name}: ${itemName}!`, 'log-warn');
          }
        }

        const newLvl = F.getLevelFromExp(p.growthGroup, p.exp);
        if (newLvl > p.level) {
          p.level = newLvl;
          this.battle.recalcPlayerStats(false);
          p.hp = Math.min(p.stats.hp, p.hp + Math.ceil(p.stats.hp * 0.25));
          SND.levelUp();
          this.spawnWorldFloat(p.rx, p.ry, `NÍVEL ${p.level}!`, '#ffe36e', true);
          this.showToast(`⭐ Nível ${p.level} alcançado!`);
        }

        this.slimes = this.slimes.filter((s) => s.id !== slime.id);
        this.player.targetSlimeId = null;
        setTimeout(() => this.ensureSlimePopulation(), 2400);
        this.updateTopHud();
      } else {
        // Contra-ataque suave do Slime
        slime.attackCooldown = 0.55;
      }
    }

    performSlimeCounterAttack(slime) {
      const p = this.player;
      const move = D.MOVES[slime.variant.moves[Math.floor(Math.random() * slime.variant.moves.length)]];
      const res = F.calculateDamage({
        level: slime.level,
        move,
        attackerStats: slime.stats,
        defenderStats: p.stats,
        attackerTypes: slime.variant.types,
        defenderTypes: D.KNIGHT_BASE.types,
        weather: this.weather,
        attackerStatus: null,
        style: 'normal',
        legacyCrit2x: this.legacyCrit2x
      });
      p.hp = Math.max(1, p.hp - res.damage); // no auto-combate nunca morre de surpresa
      this.knightHurtTimer = 0.22;
      this.spawnWorldFloat(p.rx, p.ry, `-${res.damage}`, '#ff8a8a', false);
      this.updateTopHud();
    }

    updateAutoAI(dt) {
      if (this.attackCooldown > 0) this.attackCooldown -= dt;
      if (this.knightAttackTimer > 0) this.knightAttackTimer -= dt;
      if (this.knightHurtTimer > 0) this.knightHurtTimer -= dt;

      if (this.bossRespawnTimer > 0 && !this.getActiveBoss()) {
        this.bossRespawnTimer -= dt;
        if (this.bossRespawnTimer <= 0) {
          this.spawnBoss();
        }
      }

      const p = this.player;

      // Checa se está voltando à praça central para recuperar HP
      if (this.returningToHeal) {
        if (p.path.length === 0) {
          if (p.tx === 10 && p.ty === 10) {
            p.hp = p.stats.hp;
            this.returningToHeal = false;
            SND.heal();
            this.spawnWorldFloat(p.rx, p.ry, 'HP CHEIO!', '#6bf09a', true);
            this.addLog('Cavaleiro recuperou HP na praça central e retomou a caça!', 'log-good');
            this.updateTopHud();
          } else {
            const blocked = new Set(this.slimes.map((s) => `${s.tx},${s.ty}`));
            const back = WM.findPath(this.worldMap, p.tx, p.ty, 10, 10, blocked);
            if (back.length > 0) p.path = back;
            else this.returningToHeal = false;
          }
        }
        return;
      }

      // Se HP baixo no modo Auto, volta para descansar na praça central!
      if (this.autoMode && p.hp <= Math.ceil(p.stats.hp * 0.28) && p.path.length === 0) {
        const target = this.slimes.find((s) => s.id === p.targetSlimeId);
        if (!target || !target.variant.isBoss) {
          this.returningToHeal = true;
          p.targetSlimeId = null;
          const blocked = new Set(this.slimes.map((s) => `${s.tx},${s.ty}`));
          const back = WM.findPath(this.worldMap, p.tx, p.ty, 10, 10, blocked);
          if (back.length > 0) {
            p.path = back;
            this.addLog('HP baixo! Cavaleiro está recuando à praça para recuperar.', 'log-warn');
            return;
          }
        }
      }

      // Se tem um Slime alvo selecionado (clique manual ou escolhido pela IA)
      if (p.targetSlimeId) {
        const target = this.slimes.find((s) => s.id === p.targetSlimeId);
        if (!target) {
          p.targetSlimeId = null;
        } else {
          const dist = Math.abs(target.tx - p.tx) + Math.abs(target.ty - p.ty);
          if (dist <= 1) {
            p.path = [];
            if (target.variant.isBoss) {
              this.faceTowards(target.tx, target.ty);
              this.battle.start(target);
              return;
            }
            if (this.attackCooldown <= 0 && !p.moving) {
              this.performAutoAttack(target);
            }
            return;
          } else if (p.path.length === 0) {
            // Slime andou: recalcula rota até ele
            this.engageOrWalkToSlime(target);
            return;
          }
        }
      }

      // Busca automática do próximo Slime NORMAL (ignora o Chefe!)
      if (this.autoMode && !this.manualWalking && p.path.length === 0 && !p.targetSlimeId && !p.moving) {
        const nearest = this.findNearestSlime(40, false);
        if (nearest) {
          this.engageOrWalkToSlime(nearest);
        }
      }
    }

    updateWorldEffects(dt) {
      for (const f of this.worldFloats) {
        f.life -= dt;
        f.y -= 28 * dt;
      }
      this.worldFloats = this.worldFloats.filter((f) => f.life > 0);

      for (const pt of this.worldParticles) {
        pt.life -= dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 120 * dt;
      }
      this.worldParticles = this.worldParticles.filter((pt) => pt.life > 0);

      for (const a of this.slashArcs) {
        a.life -= dt;
      }
      this.slashArcs = this.slashArcs.filter((a) => a.life > 0);

      // Moedas de ouro: quicam no chão e voam automaticamente até o Cavaleiro!
      const kPos = this.gridToWorld(this.player.rx, this.player.ry);
      const targetX = kPos.x;
      const targetY = kPos.y - 18;
      for (const c of this.worldCoins) {
        c.age += dt;
        // Física de pulinho inicial
        if (c.age < 0.42) {
          c.z += c.vz * dt;
          c.vz -= 420 * dt;
          if (c.z < 0) {
            c.z = 0;
            c.vz = Math.abs(c.vz) * 0.45;
          }
        } else {
          // Atração magnética automática para o Cavaleiro
          const dx = targetX - c.x;
          const dy = targetY - (c.y - c.z);
          const dist = Math.hypot(dx, dy);
          const pull = 360 * dt + (c.age - 0.42) * 140 * dt;
          if (dist <= pull + 8) {
            c.collected = true;
            this.player.gold += c.amount;
            SND.coin();
            this.spawnWorldFloat(this.player.rx, this.player.ry, `+${c.amount} Ouro`, '#ffe272', false);
            this.addLog(`Coletou ${c.amount} moeda(s) de ouro (Total: ${this.player.gold}).`, 'log-warn');
            this.updateTopHud();
          } else {
            c.x += (dx / dist) * pull;
            c.y += (dy / dist) * pull;
            c.z *= 0.85;
          }
        }
      }
      this.worldCoins = this.worldCoins.filter((c) => !c.collected);
    }

    faceTowards(gx, gy) {
      const dx = gx - this.player.tx;
      const dy = gy - this.player.ty;
      if (dx > 0) this.player.facing = 'se';
      else if (dx < 0) this.player.facing = 'nw';
      else if (dy > 0) this.player.facing = 'sw';
      else if (dy < 0) this.player.facing = 'ne';
    }

    // ==========================
    // Atualização & Loop
    // ==========================
    loop(ts) {
      if (!this.lastTime) this.lastTime = ts;
      const dt = Math.min(0.05, (ts - this.lastTime) / 1000);
      this.lastTime = ts;
      this.timeSec += dt;

      if (!this.battle.active) {
        this.updateAutoAI(dt);
        this.updatePlayer(dt);
        this.updateSlimes(dt);
        this.updateWorldEffects(dt);
      }
      this.updateCamera(dt);
      this.render();

      requestAnimationFrame((t) => this.loop(t));
    }

    updatePlayer(dt) {
      const p = this.player;

      // Controle por teclado WASD / Setas quando não está no meio de um passo
      if (!p.moving && p.path.length === 0 && !this.isAnyOverlayOpen()) {
        let dx = 0, dy = 0;
        if (this.keys.has('w') || this.keys.has('arrowup')) { dx = -1; dy = -1; }
        else if (this.keys.has('s') || this.keys.has('arrowdown')) { dx = 1; dy = 1; }
        else if (this.keys.has('a') || this.keys.has('arrowleft')) { dx = -1; dy = 1; }
        else if (this.keys.has('d') || this.keys.has('arrowright')) { dx = 1; dy = -1; }

        if (dx !== 0 || dy !== 0) {
          // Tenta diagonal isométrica natural ou eixo livre
          const candidates = dx === dy
            ? [[dx, 0], [0, dy]]
            : [[0, dy], [dx, 0]];
          for (const [cx, cy] of candidates) {
            const nx = p.tx + cx;
            const ny = p.ty + cy;
            const slimeHit = this.slimes.find((s) => s.tx === nx && s.ty === ny);
            if (slimeHit) {
              this.faceTowards(nx, ny);
              if (slimeHit.variant.isBoss) {
                this.battle.start(slimeHit);
                this.keys.clear();
              } else {
                p.targetSlimeId = slimeHit.id;
                this.manualWalking = false;
              }
              return;
            }
            if (this.worldMap.isWalkable(nx, ny)) {
              p.path.push({ x: nx, y: ny });
              p.targetSlimeId = null;
              this.returningToHeal = false;
              this.manualWalking = false;
              break;
            }
          }
        }
      }

      // Movimento suave tile a tile
      if (p.path.length > 0) {
        const next = p.path[0];
        this.faceTowards(next.x, next.y);
        p.moving = true;

        const dx = next.x - p.rx;
        const dy = next.y - p.ry;
        const dist = Math.hypot(dx, dy);
        const step = p.moveSpeed * dt;

        if (dist <= step) {
          p.rx = next.x;
          p.ry = next.y;
          p.tx = next.x;
          p.ty = next.y;
          p.path.shift();
          SND.step();
          document.getElementById('hud-gold').textContent = p.gold.toLocaleString('pt-BR');
      document.getElementById('hud-coords').textContent = `${p.tx}, ${p.ty}`;

          // Verifica se chegou perto do Slime alvo
          if (p.path.length === 0) {
            p.moving = false;
            if (this.manualWalking) this.manualWalking = false;
            if (p.targetSlimeId) {
              const target = this.slimes.find((s) => s.id === p.targetSlimeId);
              if (target && Math.abs(target.tx - p.tx) + Math.abs(target.ty - p.ty) <= 2) {
                this.faceTowards(target.tx, target.ty);
                if (target.variant.isBoss) {
                  p.targetSlimeId = null;
                  this.battle.start(target);
                }
              }
            }
          }
        } else {
          p.rx += (dx / dist) * step;
          p.ry += (dy / dist) * step;
        }
      } else {
        p.moving = false;
      }
    }

    updateSlimes(dt) {
      for (const s of this.slimes) {
        if (s.hurtTimer > 0) s.hurtTimer -= dt;
        if (s.attackCooldown > 0) {
          s.attackCooldown -= dt;
          if (s.attackCooldown <= 0 && !s.variant.isBoss && s.hp > 0) {
            const dist = Math.abs(s.tx - this.player.tx) + Math.abs(s.ty - this.player.ty);
            if (dist <= 1) {
              this.performSlimeCounterAttack(s);
            }
          }
        }
        // Não anda se estiver engajado no combate automático com o Cavaleiro
        const engaged = this.player.targetSlimeId === s.id && Math.abs(s.tx - this.player.tx) + Math.abs(s.ty - this.player.ty) <= 1;

        // Interpola para tile alvo se estiver pulando
        const dx = s.tx - s.rx;
        const dy = s.ty - s.ry;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.01) {
          s.hopping = true;
          const speed = 2.6 * dt;
          if (dist <= speed) {
            s.rx = s.tx;
            s.ry = s.ty;
            s.hopping = false;
          } else {
            s.rx += (dx / dist) * speed;
            s.ry += (dy / dist) * speed;
          }
        } else {
          s.hopping = false;
          if (!engaged) {
            s.hopTimer -= dt;
            if (s.hopTimer <= 0) {
              s.hopTimer = 2.2 + Math.random() * 3.4;
              const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
              const [ox, oy] = dirs[Math.floor(Math.random() * dirs.length)];
              const nx = s.tx + ox;
              const ny = s.ty + oy;
              const blocked = (nx === this.player.tx && ny === this.player.ty) ||
                this.slimes.some((other) => other.id !== s.id && other.tx === nx && other.ty === ny);
              if (this.worldMap.isWalkable(nx, ny) && !blocked) {
                s.tx = nx;
                s.ty = ny;
              }
            }
          }
        }
      }
    }

    updateCamera(dt) {
      const target = this.gridToWorld(this.player.rx, this.player.ry);
      const lerp = 1 - Math.exp(-7 * dt);
      this.camX += (target.x - this.camX) * lerp;
      this.camY += ((target.y - 12) - this.camY) * lerp;
    }

    // ==========================
    // Renderização Isométrica 20×20
    // ==========================
    render() {
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;

      // Fundo atmosférico conforme clima
      const bg = ctx.createRadialGradient(w / 2, h * 0.38, 80, w / 2, h / 2, Math.max(w, h) * 0.72);
      if (this.weather === 'sun') {
        bg.addColorStop(0, '#3a6c6b');
        bg.addColorStop(1, '#182b33');
      } else if (this.weather === 'rain') {
        bg.addColorStop(0, '#1e2f3d');
        bg.addColorStop(1, '#0d151d');
      } else if (this.weather === 'snow') {
        bg.addColorStop(0, '#3d586e');
        bg.addColorStop(1, '#1c2b38');
      } else if (this.weather === 'sandstorm') {
        bg.addColorStop(0, '#6e5232');
        bg.addColorStop(1, '#2b2013');
      } else {
        bg.addColorStop(0, '#294d52');
        bg.addColorStop(1, '#111d22');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      const sc = this.getScale();
      ctx.translate(w / 2, h / 2);
      ctx.scale(sc, sc);
      ctx.translate(-this.camX, -this.camY);

      // 1. Tiles 20×20 (ordem painter: x + y)
      const size = this.worldMap.size;
      for (let sum = 0; sum <= (size - 1) * 2; sum++) {
        for (let x = 0; x < size; x++) {
          const y = sum - x;
          if (y < 0 || y >= size) continue;
          const tile = this.worldMap.tiles[y][x];
          const pos = this.gridToWorld(x, y);
          S.drawTile(ctx, pos.x, pos.y, tile.type, tile.variant, y === size - 1, x === size - 1);
        }
      }

      // 2. Highlight do tile sob o cursor (estilo Ragnarok Online)
      if (this.hoverTile && !this.isAnyOverlayOpen()) {
        const { gx, gy } = this.hoverTile;
        const pos = this.gridToWorld(gx, gy);
        const ok = this.worldMap.isWalkable(gx, gy);
        S.drawIsoDiamond(
          ctx, pos.x, pos.y, S.TILE_W - 2, S.TILE_H - 2,
          this.hoverSlime ? 'rgba(255, 190, 90, 0.30)' : (ok ? 'rgba(130, 245, 195, 0.28)' : 'rgba(245, 100, 100, 0.25)'),
          this.hoverSlime ? '#ffd973' : (ok ? '#8affcb' : '#ff8a8a')
        );
      }

      // 3. Linha de destino da rota BFS
      if (this.player.path.length > 0) {
        const dest = this.player.path[this.player.path.length - 1];
        const pos = this.gridToWorld(dest.x, dest.y);
        const pulse = 0.55 + Math.sin(this.timeSec * 8) * 0.25;
        S.drawIsoDiamond(ctx, pos.x, pos.y, S.TILE_W - 14, S.TILE_H - 7, null, `rgba(255, 232, 130, ${pulse})`);
      }

      // 4. Flores caminháveis no chão
      for (const prop of this.worldMap.props) {
        if (!prop.blocks) {
          const pos = this.gridToWorld(prop.x, prop.y);
          S.drawProp(ctx, pos.x, pos.y, prop.type, this.timeSec);
        }
      }

      // 5. Renderables depth-sorted (props bloqueantes + slimes + cavaleiro)
      const entities = [];
      for (const prop of this.worldMap.props) {
        if (prop.blocks) {
          entities.push({
            depth: prop.x + prop.y,
            draw: () => {
              const pos = this.gridToWorld(prop.x, prop.y);
              S.drawProp(ctx, pos.x, pos.y, prop.type, this.timeSec);
            }
          });
        }
      }

      // Slimes
      for (const s of this.slimes) {
        entities.push({
          depth: s.rx + s.ry,
          draw: () => this.drawWorldSlime(ctx, s)
        });
      }

      // Cavaleiro
      entities.push({
        depth: this.player.rx + this.player.ry,
        draw: () => this.drawWorldKnight(ctx)
      });

      entities.sort((a, b) => a.depth - b.depth);
      for (const e of entities) e.draw();

      // 5.5 Efeitos do auto-combate (arcos de espada, partículas e números flutuantes)
      this.drawWorldEffects(ctx);

      ctx.restore();

      // 6. Efeitos de clima na tela
      this.renderWeatherOverlay(ctx, w, h);
    }

    drawWorldEffects(ctx) {
      // Arcos de corte
      for (const a of this.slashArcs) {
        const t = a.life / a.maxLife;
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(a.angle);
        ctx.strokeStyle = `rgba(255, 252, 215, ${t})`;
        ctx.lineWidth = 4.5 * t;
        ctx.beginPath();
        ctx.arc(0, 0, 22, -Math.PI * 0.6, Math.PI * 0.6);
        ctx.stroke();
        ctx.restore();
      }

      // Partículas de slime derrotado
      for (const pt of this.worldParticles) {
        const alpha = Math.max(0, pt.life / pt.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      }
      ctx.globalAlpha = 1;

      // Moedas de ouro dropadas (coletadas automaticamente)
      for (const c of this.worldCoins) {
        S.drawGoldCoin(ctx, c.x, c.y - c.z, this.timeSec + c.phase, 1.0);
      }

      // Números flutuantes (dano, crítico, EXP, nível)
      for (const f of this.worldFloats) {
        const alpha = Math.max(0, Math.min(1, (f.life / f.maxLife) * 1.4));
        ctx.globalAlpha = alpha;
        ctx.font = f.big ? '900 13px "Segoe UI", sans-serif' : 'bold 11px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#000000';
        ctx.fillText(f.text, f.x + 1, f.y + 1);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
      }
      ctx.textAlign = 'start';
      ctx.globalAlpha = 1;
    }

    drawWorldKnight(ctx) {
      const p = this.player;
      const pos = this.gridToWorld(p.rx, p.ry);
      // Sombra oval suave
      ctx.fillStyle = 'rgba(15, 28, 14, 0.36)';
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y + 3, 14, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      let pose = 'idle';
      let frame = Math.floor(this.timeSec * 2.5) % 4;
      if (this.knightAttackTimer > 0) {
        pose = 'attack';
        frame = 0;
      } else if (this.knightHurtTimer > 0) {
        pose = 'hurt';
        frame = 0;
      } else if (p.moving) {
        pose = 'walk';
        frame = Math.floor(this.timeSec * 9) % 4;
      }

      const sprite = S.getKnightSprite(p.facing, pose, frame, false);
      const scale = 1.45;
      const sw = sprite.width * scale;
      const sh = sprite.height * scale;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sprite, pos.x - sw / 2, pos.y + 6 - sh, sw, sh);
    }

    drawWorldSlime(ctx, s) {
      const pos = this.gridToWorld(s.rx, s.ry);
      const isBoss = !!s.variant.isBoss;
      const isHovered = this.hoverSlime && this.hoverSlime.id === s.id;

      // Aura pulsante sob o Chefe
      if (isBoss) {
        const pulse = 0.55 + Math.sin(this.timeSec * 4.5) * 0.25;
        S.drawIsoDiamond(ctx, pos.x, pos.y, 66 + Math.sin(this.timeSec * 3) * 4, 33 + Math.sin(this.timeSec * 3) * 2, `rgba(255, 200, 70, ${pulse * 0.22})`, `rgba(255, 215, 85, ${pulse})`);
      }

      // Sombra
      ctx.fillStyle = 'rgba(15, 28, 14, 0.34)';
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y + 3, 12 * s.variant.scale, 6 * s.variant.scale, 0, 0, Math.PI * 2);
      ctx.fill();

      if (isHovered) {
        S.drawIsoDiamond(ctx, pos.x, pos.y, isBoss ? 68 : 44, isBoss ? 34 : 22, 'rgba(255, 220, 120, 0.25)', '#ffe07d');
      }

      const frame = Math.floor(this.timeSec * 4 + s.hopPhase) % 4;
      const pose = s.hurtTimer > 0 ? 'hurt' : (s.hopping ? 'hop' : 'idle');
      const sprite = S.getSlimeSprite(s.variant, pose, frame);
      const scale = 1.28 * s.variant.scale;
      const sw = sprite.width * scale;
      const sh = sprite.height * scale;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sprite, pos.x - sw / 2, pos.y + 5 - sh, sw, sh);

      // Etiqueta compacta (mostra Nível, Tipo elementar real e tag CHEFE)
      const typeTag = D.TYPE_SHORT[s.variant.types[0]] || 'NOR';
      const label = isBoss
        ? `👑 CHEFE · Nv.${s.level} ${s.variant.name} [${typeTag}]`
        : `Nv.${s.level} ${s.variant.name} [${typeTag}]`;
      ctx.font = isBoss ? 'bold 10px "Segoe UI", sans-serif' : 'bold 9.5px "Segoe UI", sans-serif';
      const tw = ctx.measureText(label).width;
      const bx = pos.x - tw / 2 - 5;
      const by = pos.y - sh - (s.hp < s.stats.hp ? 18 : 12);
      ctx.fillStyle = isBoss ? 'rgba(66, 22, 18, 0.92)' : (isHovered ? 'rgba(42, 32, 16, 0.92)' : 'rgba(16, 22, 28, 0.72)');
      ctx.fillRect(bx, by, tw + 10, 13);
      ctx.strokeStyle = isBoss ? '#ffcf56' : (isHovered ? '#ffd770' : 'rgba(200, 195, 180, 0.35)');
      ctx.lineWidth = isBoss ? 1.2 : 0.8;
      ctx.strokeRect(bx, by, tw + 10, 13);
      ctx.fillStyle = isBoss ? '#ffe79e' : (isHovered ? '#ffe89e' : '#f4efe6');
      ctx.textAlign = 'center';
      ctx.fillText(label, pos.x, by + 9.5);
      ctx.textAlign = 'start';

      // Mini barra de HP no mundo quando o Slime sofre dano em auto-combate
      if (s.hp < s.stats.hp) {
        const bw = isBoss ? 52 : 36;
        const pct = Math.max(0, s.hp / Math.max(1, s.stats.hp));
        const hbx = pos.x - bw / 2;
        const hby = by + 14;
        ctx.fillStyle = 'rgba(10, 14, 18, 0.85)';
        ctx.fillRect(hbx - 1, hby - 1, bw + 2, 6);
        ctx.fillStyle = pct > 0.5 ? '#52dc7f' : (pct > 0.25 ? '#f2c348' : '#ee5e5e');
        ctx.fillRect(hbx, hby, bw * pct, 4);
      }
    }

    renderWeatherOverlay(ctx, w, h) {
      if (this.weather === 'rain') {
        ctx.strokeStyle = 'rgba(180, 220, 255, 0.38)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (const pt of this.particles) {
          const x = ((pt.x * w) - this.timeSec * 120 * pt.speed) % w;
          const y = ((pt.y * h) + this.timeSec * 520 * pt.speed) % h;
          const rx = x < 0 ? x + w : x;
          ctx.moveTo(rx, y);
          ctx.lineTo(rx - 6, y + 18);
        }
        ctx.stroke();
      } else if (this.weather === 'sun') {
        ctx.fillStyle = 'rgba(255, 225, 115, 0.08)';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(255, 245, 190, 0.55)';
        for (let i = 0; i < 20; i++) {
          const pt = this.particles[i];
          const x = (pt.x * w + Math.sin(this.timeSec * 0.7 + pt.phase) * 28) % w;
          const y = (pt.y * h + Math.cos(this.timeSec * 0.5 + pt.phase) * 18) % h;
          ctx.beginPath();
          ctx.arc(x, y, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (this.weather === 'snow') {
        ctx.fillStyle = 'rgba(215, 236, 255, 0.08)';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(245, 251, 255, 0.8)';
        for (const pt of this.particles) {
          const x = ((pt.x * w) + Math.sin(this.timeSec * 1.1 + pt.phase) * 32 + this.timeSec * 16 * pt.speed) % w;
          const y = ((pt.y * h) + this.timeSec * 52 * pt.speed) % h;
          ctx.beginPath();
          ctx.arc(x < 0 ? x + w : x, y, 2 + (pt.speed > 0.75 ? 1.5 : 0), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (this.weather === 'sandstorm') {
        ctx.fillStyle = 'rgba(218, 174, 96, 0.16)';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(238, 200, 128, 0.42)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (const pt of this.particles) {
          const x = ((pt.x * w) + this.timeSec * 360 * pt.speed) % w;
          const y = ((pt.y * h) + this.timeSec * 38 * pt.speed + Math.sin(this.timeSec * 3 + pt.phase) * 10) % h;
          ctx.moveTo(x, y);
          ctx.lineTo(x - 20, y + 4);
        }
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(240, 255, 235, 0.28)';
        for (let i = 0; i < 14; i++) {
          const pt = this.particles[i];
          const x = (pt.x * w + Math.sin(this.timeSec * 0.4 + pt.phase) * 35) % w;
          const y = (pt.y * h + this.timeSec * 8 * pt.speed) % h;
          ctx.beginPath();
          ctx.arc(x, y, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // ==========================
    // HUD & Modais
    // ==========================
    drawPortrait() {
      const pc = document.getElementById('knight-portrait');
      const pctx = pc.getContext('2d');
      pctx.imageSmoothingEnabled = false;
      pctx.clearRect(0, 0, pc.width, pc.height);
      const sp = S.getKnightSprite('se', 'idle', 0, false);
      // Foca na parte superior/peitoral da sprite
      pctx.drawImage(sp, 6, 1, 28, 28, 2, 2, 40, 40);
    }

    updateTopHud() {
      const p = this.player;
      document.getElementById('hud-lvl').textContent = `Nv. ${p.level}`;
      document.getElementById('hud-nature').textContent = p.nature.name;
      const hpPct = Math.max(0, Math.min(100, (p.hp / Math.max(1, p.stats.hp)) * 100));
      const hpBar = document.getElementById('hud-hp-bar');
      hpBar.style.width = `${hpPct}%`;
      if (hpPct > 50) hpBar.style.background = 'linear-gradient(90deg, #32b862, #62e388)';
      else if (hpPct > 25) hpBar.style.background = 'linear-gradient(90deg, #d8a228, #f4cf58)';
      else hpBar.style.background = 'linear-gradient(90deg, #c93b3b, #f06e6e)';
      document.getElementById('hud-hp-text').textContent = `${Math.round(p.hp)}/${p.stats.hp}`;

      const curLvlExp = F.calculateTotalExpForLevel(p.growthGroup, p.level);
      const nextLvlExp = p.level >= 100 ? curLvlExp : F.calculateTotalExpForLevel(p.growthGroup, p.level + 1);
      const expInLvl = Math.max(0, p.exp - curLvlExp);
      const expSpan = Math.max(1, nextLvlExp - curLvlExp);
      document.getElementById('hud-exp-bar').style.width = `${p.level >= 100 ? 100 : (expInLvl / expSpan) * 100}%`;
      document.getElementById('hud-exp-text').textContent = p.level >= 100 ? 'MÁX' : `${expInLvl}/${expSpan}`;
      document.getElementById('hud-gold').textContent = p.gold.toLocaleString('pt-BR');
      document.getElementById('hud-coords').textContent = `${p.tx}, ${p.ty}`;
      document.getElementById('hud-captured').textContent = `${this.capturedSlimes.length} capt. · ${this.registeredVariants.size}/8 var.`;

      const autoBtn = document.getElementById('btn-auto');
      if (autoBtn) {
        autoBtn.classList.toggle('active', this.autoMode);
        document.getElementById('auto-label').textContent = this.autoMode ? 'Auto: ON' : 'Auto: OFF';
      }
      const bossBtn = document.getElementById('btn-boss');
      const boss = this.getActiveBoss();
      if (bossBtn) {
        bossBtn.disabled = !boss;
        document.getElementById('boss-label').textContent = boss ? `Chefe Nv.${boss.level}` : 'Chefe em breve';
      }
    }

    addLog(text, cls = '') {
      const list = document.getElementById('hud-log-list');
      const div = document.createElement('div');
      div.className = `log-item ${cls}`;
      div.textContent = text;
      list.appendChild(div);
      while (list.children.length > 25) list.removeChild(list.firstChild);
      list.scrollTop = list.scrollHeight;
    }

    showToast(msg) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.classList.remove('hidden');
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
    }

    // Modal: Status, IVs, EVs, Natureza, Golpes e Aba de Equipamentos (9 slots)
    openStatsModal() {
      const p = this.player;
      const body = document.getElementById('stats-body');
      const eqBonus = F.sumEquipBonuses(p.equipped);
      const baseCalc = F.calculateStats(D.KNIGHT_BASE.baseStats, p.ivs, p.evs, p.level, p.nature);

      const tabsHtml = `
        <div class="modal-tabs">
          <button class="modal-tab-btn ${this.statusTab === 'equip' ? 'active' : ''}" data-stab="equip">Equipamentos &amp; Inventário</button>
          <button class="modal-tab-btn ${this.statusTab === 'stats' ? 'active' : ''}" data-stab="stats">Atributos &amp; Golpes</button>
        </div>
      `;

      let contentHtml = '';

      if (this.statusTab === 'stats') {
        const totalEvs = F.getTotalEVs(p.evs);
        const groupObj = D.GROWTH_GROUPS[p.growthGroup];
        const lv100Exp = F.calculateTotalExpForLevel(p.growthGroup, 100);

        let rows = '';
        for (const k of D.STAT_KEYS) {
          const mod = F.getNatureModifier(p.nature, k);
          const modTxt = mod > 1 ? '<span style="color:#7be29c">×1,1</span>' : (mod < 1 ? '<span style="color:#f28b8b">×0,9</span>' : '×1,0');
          const bEq = eqBonus[k] || 0;
          rows += `
            <tr>
              <td>${D.STAT_LABELS[k]}</td>
              <td>${D.KNIGHT_BASE.baseStats[k]}</td>
              <td>${p.ivs[k]}</td>
              <td>${p.evs[k]} / 252</td>
              <td>${modTxt}</td>
              <td>${baseCalc[k]}</td>
              <td style="color:${bEq > 0 ? '#7be29c' : '#8b95a3'}">${bEq > 0 ? `+${bEq}` : '0'}</td>
              <td><strong>${p.stats[k]}</strong></td>
            </tr>
          `;
        }

        const natureOptions = D.NATURES.map((n) => {
          const eff = n.up ? ` (+${D.STAT_LABELS[n.up]} / -${D.STAT_LABELS[n.down]})` : ' (Neutra)';
          return `<option value="${n.id}" ${n.id === p.nature.id ? 'selected' : ''}>${n.name}${eff}</option>`;
        }).join('');

        const groupOptions = Object.values(D.GROWTH_GROUPS).map((g) =>
          `<option value="${g.id}" ${g.id === p.growthGroup ? 'selected' : ''}>${g.name} (${g.totalLv100.toLocaleString('pt-BR')} no Nv.100)</option>`
        ).join('');

        const slimeOnlyMoves = ['investida', 'gosma_normal', 'ataque_rapido', 'impacto_pesado', 'onda_choque', 'bolha_agua', 'chama_slime', 'chicote_folha'];
        const moveCards = Object.values(D.MOVES)
          .filter((m) => !slimeOnlyMoves.includes(m.id))
          .map((m) => {
            const eq = p.equippedMoves.includes(m.id);
            return `
              <div class="move-opt ${eq ? 'equipped' : ''}" data-move-id="${m.id}">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:4px">
                  <strong>${m.name}</strong>
                  <span class="badge badge-type type-${m.type}">${m.type}</span>
                </div>
                <span style="color:#b8c2ce">${m.category === 'physical' ? 'Físico' : 'Especial'} · Pod ${m.power}${m.multiTarget ? ' · Área ×0,75' : ''}</span>
                <span style="color:#9ea9b6;font-size:10px">${m.desc}</span>
              </div>
            `;
          }).join('');

        contentHtml = `
          <div class="section-box">
            <h3>Atributos Oficiais (Fórmulas Gen III+) + Equipamentos — EVs: ${totalEvs}/510</h3>
            <table class="data-table">
              <thead>
                <tr><th>Atributo</th><th>Base</th><th>IV</th><th>EV</th><th>Nat.</th><th>Fórmula</th><th>Equip.</th><th>Total (Nv.${p.level})</th></tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
            <div class="controls-inline">
              <label>Natureza:
                <select id="sel-nature">${natureOptions}</select>
              </label>
              <label>Grupo de Crescimento:
                <select id="sel-growth">${groupOptions}</select>
              </label>
              <label><input type="checkbox" id="chk-lucky" ${p.luckyEgg ? 'checked' : ''}/> Ovo da Sorte (EXP ×1,5)</label>
              <label><input type="checkbox" id="chk-crit2x" ${this.legacyCrit2x ? 'checked' : ''}/> Crítico Gen II–V (×2,0)</label>
            </div>
            <p style="font-size:11px;color:#b8b0a0;margin-top:6px">
              EXP atual: <strong>${p.exp.toLocaleString('pt-BR')}</strong> · Grupo <strong>${groupObj.name}</strong> (Total Nv.100: ${lv100Exp.toLocaleString('pt-BR')}).
            </p>
          </div>

          <div class="section-box">
            <h3>Golpes do Cavaleiro (${p.equippedMoves.length}/4 equipados — clique para alternar)</h3>
            <p style="font-size:11px;color:#b8b0a0">Dica: equipe <strong>Lâmina Glacial (Gelo)</strong> para <strong>Neve ×1,5</strong>, <strong>Tremor de Rocha (Terra)</strong> ou <strong>Impacto de Pedra</strong> para <strong>Temp. Areia ×1,5</strong>, ou <strong>Corte de Folha (Grama)</strong> contra Slimes de Água!</p>
            <div class="move-select-grid">${moveCards}</div>
          </div>
        `;
      } else {
        // Aba de Equipamentos estilo clássico (pergaminho + paper-doll anatômico + grade 10×4 abaixo)
        const formatStats = (st) => Object.entries(st).map(([k, v]) => `+${v} ${D.STAT_LABELS[k]}`).join(' · ');

        const pdSlotsMeta = [
          { id: 'helmet', cls: 'pos-helmet', size: '' },
          { id: 'necklace', cls: 'pos-necklace', size: 'small' },
          { id: 'chest', cls: 'pos-chest', size: 'wide' },
          { id: 'gloves', cls: 'pos-gloves', size: '' },
          { id: 'ring', cls: 'pos-ring', size: 'small' },
          { id: 'sword', cls: 'pos-sword', size: 'tall' },
          { id: 'shield', cls: 'pos-shield', size: 'tall' },
          { id: 'legs', cls: 'pos-legs', size: '' },
          { id: 'boots', cls: 'pos-boots', size: '' }
        ];

        const pdSlotsHtml = pdSlotsMeta.map((meta) => {
          const slotObj = D.EQUIP_SLOTS.find((s) => s.id === meta.id);
          const curId = p.equipped[meta.id];
          const curItem = curId ? D.EQUIPMENT_ITEMS[curId] : null;
          const selCls = this.selectedEquipSlot === meta.id ? 'selected' : '';
          const rCls = curItem ? `rarity-border-${curItem.rarity}` : '';
          const iconHtml = curItem
            ? `<img src="${S.getItemIconUrl(curItem)}" alt="${curItem.name}"/>`
            : `<span style="opacity:0.45;font-size:18px">${slotObj.icon}</span>`;
          const title = curItem
            ? `${slotObj.name}: ${curItem.name} (${formatStats(curItem.stats)})`
            : `${slotObj.name} (vazio)`;
          return `
            <div class="pd-slot ${meta.cls} ${meta.size} ${selCls} ${rCls}" data-slot="${meta.id}" data-item-id="${curItem ? curItem.id : ''}" title="${title}">
              ${iconHtml}
              <span class="pd-slot-label">${slotObj.name}</span>
            </div>
          `;
        }).join('');

        const bonusPills = D.STAT_KEYS
          .filter((k) => eqBonus[k] > 0)
          .map((k) => `<span class="p-bonus">${D.STAT_LABELS[k]} +${eqBonus[k]}</span>`)
          .join('') || '<span class="p-bonus" style="color:#d6cbb8">Sem bônus</span>';

        // Grade escura 10×4 (40 células): itens da mochila + pilha de ouro no canto inferior direito
        const TOTAL_CELLS = 40;
        const ownedItems = p.inventory.map((id) => D.EQUIPMENT_ITEMS[id]).filter(Boolean);
        let gridCells = '';
        for (let i = 0; i < TOTAL_CELLS; i++) {
          if (i === TOTAL_CELLS - 1) {
            // Célula da pilha de moedas de ouro (como na imagem de referência)
            gridCells += `
              <div class="inv-cell" data-gold-cell="1" title="Ouro acumulado: ${p.gold.toLocaleString('pt-BR')} moedas">
                <img src="${S.getGoldPileUrl()}" alt="Ouro"/>
                <span class="inv-cell-qty">${p.gold}</span>
              </div>
            `;
          } else if (i < ownedItems.length) {
            const item = ownedItems[i];
            const isEq = p.equipped[item.slot] === item.id;
            const isMatch = item.slot === this.selectedEquipSlot;
            gridCells += `
              <div class="inv-cell ${isEq ? 'is-equipped' : ''} ${isMatch ? 'is-match' : ''} rarity-border-${item.rarity}"
                   data-inv-id="${item.id}" data-inv-slot="${item.slot}"
                   title="${item.name} — ${formatStats(item.stats)}">
                <img src="${S.getItemIconUrl(item)}" alt="${item.name}"/>
                ${isEq ? '<span class="inv-cell-dot"></span>' : ''}
              </div>
            `;
          } else {
            gridCells += `<div class="inv-cell"></div>`;
          }
        }

        const focusItem = this.hoveredInvItem
          ? D.EQUIPMENT_ITEMS[this.hoveredInvItem]
          : (p.equipped[this.selectedEquipSlot] ? D.EQUIPMENT_ITEMS[p.equipped[this.selectedEquipSlot]] : null);
        const focusSlotObj = D.EQUIP_SLOTS.find((s) => s.id === this.selectedEquipSlot);
        const detailHtml = focusItem
          ? `
            <div>
              <strong class="rarity-${focusItem.rarity}">${focusItem.name}</strong>
              <span class="badge badge-neutral" style="margin-left:6px">${D.EQUIP_SLOTS.find((s) => s.id === focusItem.slot).name} · ${focusItem.rarity}</span>
              <div style="font-family:var(--mono);font-size:11px;color:#8bf0b8;margin-top:2px">${formatStats(focusItem.stats)}</div>
              <div style="font-size:10.5px;color:#c2b59d">${focusItem.desc}</div>
            </div>
            <button id="btn-unequip-slot" class="btn-mini" ${!p.equipped[this.selectedEquipSlot] ? 'disabled' : ''}>Remover ${focusSlotObj ? focusSlotObj.name : ''}</button>
          `
          : `
            <div><strong style="color:#d6c096">${focusSlotObj ? focusSlotObj.name : 'Slot'} vazio</strong> — clique em um item compatível na grade abaixo para equipar.</div>
            <span style="color:#a89a82;font-size:10.5px">Clique em um item para equipar</span>
          `;

        contentHtml = `
          <div class="inv-frame">
            <div class="inv-crest">
              <span class="inv-crest-badge">💰</span>
              <span>Inventário &amp; Equipamentos</span>
            </div>
            <div class="parchment-stage">
              <div class="parchment-left">
                <div class="inv-portrait-box">
                  <canvas id="inv-knight-canvas" width="120" height="128"></canvas>
                </div>
                <div class="inv-hero-meta">
                  <strong>Cavaleiro · Nv. ${p.level}</strong>
                  <span>${p.nature.name} · HP ${Math.round(p.hp)}/${p.stats.hp}</span>
                </div>
                <div class="inv-gold-plate" title="Ouro coletado dos Slimes derrotados">
                  <span>🪙</span>
                  <span>${p.gold.toLocaleString('pt-BR')}</span>
                </div>
                <div class="parchment-bonuses">${bonusPills}</div>
              </div>
              <div class="paper-doll-wrap">
                <!-- Silhueta anatômica sépia de fundo -->
                <svg class="paper-doll-svg" viewBox="0 0 360 300" xmlns="http://www.w3.org/2000/svg" fill="#4f361e">
                  <circle cx="180" cy="48" r="24"/>
                  <rect x="166" y="70" width="28" height="18" rx="6"/>
                  <path d="M128 92 Q180 80 232 92 L222 178 L138 178 Z"/>
                  <path d="M128 94 L94 128 L76 196 L94 202 L114 144 L132 128 Z"/>
                  <path d="M232 94 L266 128 L284 196 L266 202 L246 144 L228 128 Z"/>
                  <path d="M140 178 L175 178 L170 278 L142 278 Z"/>
                  <path d="M185 178 L220 178 L218 278 L190 278 Z"/>
                  <ellipse cx="152" cy="282" rx="18" ry="8"/>
                  <ellipse cx="208" cy="282" rx="18" ry="8"/>
                </svg>
                ${pdSlotsHtml}
              </div>
            </div>
            <div class="inv-grid-wrap">
              <div class="inv-grid-head">
                <span>Mochila (${ownedItems.length}/${TOTAL_CELLS - 1} itens) — clique para equipar</span>
                <span>Slot selecionado: <strong style="color:#ffe27a">${focusSlotObj ? focusSlotObj.name : ''}</strong></span>
              </div>
              <div class="inv-grid">${gridCells}</div>
              <div class="inv-detail-bar" id="inv-detail-bar">${detailHtml}</div>
            </div>
          </div>
        `;
      }

      body.innerHTML = tabsHtml + contentHtml;

      // Eventos das abas
      body.querySelectorAll('.modal-tab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          SND.click();
          this.statusTab = btn.dataset.stab;
          this.openStatsModal();
        });
      });

      if (this.statusTab === 'stats') {
        body.querySelector('#sel-nature').addEventListener('change', (ev) => {
          p.nature = D.NATURES.find((n) => n.id === ev.target.value);
          this.battle.recalcPlayerStats(false);
          this.updateTopHud();
          this.openStatsModal();
        });

        body.querySelector('#sel-growth').addEventListener('change', (ev) => {
          p.growthGroup = ev.target.value;
          p.exp = F.calculateTotalExpForLevel(p.growthGroup, p.level);
          this.updateTopHud();
          this.openStatsModal();
        });

        body.querySelector('#chk-lucky').addEventListener('change', (ev) => {
          p.luckyEgg = ev.target.checked;
          this.showToast(p.luckyEgg ? 'Ovo da Sorte ativado (EXP ×1,5)!' : 'Ovo da Sorte removido.');
        });

        body.querySelector('#chk-crit2x').addEventListener('change', (ev) => {
          this.legacyCrit2x = ev.target.checked;
          this.showToast(this.legacyCrit2x ? 'Crítico clássico (Gen II–V): ×2,0' : 'Crítico moderno (Gen VI+): ×1,5');
        });

        body.querySelectorAll('.move-opt').forEach((card) => {
          card.addEventListener('click', () => {
            const id = card.dataset.moveId;
            const idx = p.equippedMoves.indexOf(id);
            if (idx >= 0) {
              if (p.equippedMoves.length <= 1) {
                this.showToast('Mantenha pelo menos 1 golpe equipado.');
                return;
              }
              p.equippedMoves.splice(idx, 1);
            } else {
              if (p.equippedMoves.length >= 4) p.equippedMoves.shift();
              p.equippedMoves.push(id);
            }
            SND.click();
            this.openStatsModal();
          });
        });
      } else {
        // Desenha o sprite ampliado do Cavaleiro no retrato do pergaminho
        const ic = body.querySelector('#inv-knight-canvas');
        if (ic) {
          const ictx = ic.getContext('2d');
          ictx.imageSmoothingEnabled = false;
          const sp = S.getKnightSprite('se', 'idle', 0, false);
          ictx.drawImage(sp, 0, 0, sp.width, sp.height, 4, 2, 112, 124);
        }

        const updateDetailBar = (itemId) => {
          const bar = body.querySelector('#inv-detail-bar');
          if (!bar) return;
          const it = itemId ? D.EQUIPMENT_ITEMS[itemId] : null;
          if (!it) return;
          const stTxt = Object.entries(it.stats).map(([k, v]) => `+${v} ${D.STAT_LABELS[k]}`).join(' · ');
          const slObj = D.EQUIP_SLOTS.find((s) => s.id === it.slot);
          bar.innerHTML = `
            <div>
              <strong class="rarity-${it.rarity}">${it.name}</strong>
              <span class="badge badge-neutral" style="margin-left:6px">${slObj.name} · ${it.rarity}</span>
              <div style="font-family:var(--mono);font-size:11px;color:#8bf0b8;margin-top:2px">${stTxt}</div>
              <div style="font-size:10.5px;color:#c2b59d">${it.desc}</div>
            </div>
            <button id="btn-unequip-slot" class="btn-mini" ${!p.equipped[this.selectedEquipSlot] ? 'disabled' : ''}>Remover ${D.EQUIP_SLOTS.find((s) => s.id === this.selectedEquipSlot).name}</button>
          `;
          const unBtn = bar.querySelector('#btn-unequip-slot');
          if (unBtn) {
            unBtn.addEventListener('click', () => {
              p.equipped[this.selectedEquipSlot] = null;
              this.battle.recalcPlayerStats(false);
              this.updateTopHud();
              SND.click();
              this.openStatsModal();
            });
          }
        };

        body.querySelectorAll('.pd-slot').forEach((row) => {
          row.addEventListener('mouseenter', () => {
            if (row.dataset.itemId) updateDetailBar(row.dataset.itemId);
          });
          row.addEventListener('click', () => {
            SND.click();
            this.selectedEquipSlot = row.dataset.slot;
            this.hoveredInvItem = row.dataset.itemId || null;
            this.openStatsModal();
          });
        });

        body.querySelectorAll('.inv-cell[data-inv-id]').forEach((cell) => {
          cell.addEventListener('mouseenter', () => updateDetailBar(cell.dataset.invId));
          cell.addEventListener('click', () => {
            const slot = cell.dataset.invSlot;
            const eqId = cell.dataset.invId;
            p.equipped[slot] = eqId;
            this.selectedEquipSlot = slot;
            this.hoveredInvItem = eqId;
            this.battle.recalcPlayerStats(false);
            this.updateTopHud();
            SND.click();
            this.showToast(`Equipado: ${D.EQUIPMENT_ITEMS[eqId].name}`);
            this.openStatsModal();
          });
        });

        const unBtn = body.querySelector('#btn-unequip-slot');
        if (unBtn) {
          unBtn.addEventListener('click', () => {
            p.equipped[this.selectedEquipSlot] = null;
            this.hoveredInvItem = null;
            this.battle.recalcPlayerStats(false);
            this.updateTopHud();
            SND.click();
            this.showToast('Item removido do slot.');
            this.openStatsModal();
          });
        }
      }

      document.getElementById('modal-stats').classList.remove('hidden');
    }

    // Modal: Slimes Capturados & Bestiário
    openBestiaryModal() {
      const body = document.getElementById('bestiary-body');
      const allVariants = [...Object.values(D.SLIME_VARIANTS), D.BOSS_SLIME];
      const variantOverview = allVariants.map((v) => {
        const reg = this.registeredVariants.has(v.id);
        const vt = v.types[0];
        return `
          <div class="slime-card" style="opacity:${reg ? 1 : 0.65};${v.isBoss ? 'border-color:#d8a23e;' : ''}">
            <div class="slime-card-head">
              <canvas width="48" height="44" data-variant="${v.id}"></canvas>
              <div>
                <strong>${v.isBoss ? '👑 ' : ''}${v.name}</strong>
                <div><span class="badge badge-type type-${vt}">${vt.toUpperCase()}</span> ${v.isBoss ? '<span class="badge badge-boss">CHEFE</span> ' : ''}<span class="badge ${reg ? 'badge-gold' : 'badge-neutral'}">${reg ? 'Registrado' : 'Não capturado'}</span></div>
              </div>
            </div>
            <div style="font-size:11px;color:#b8b0a0">${v.desc}</div>
            <div style="font-family:var(--mono);font-size:10.5px;color:#e5d29c">
              Taxa: ${v.catchRate} · Base EXP: ${v.baseExp} · EV: ${Object.entries(v.evYield).map(([k, amt]) => `+${amt} ${D.STAT_LABELS[k]}`).join(', ')}
            </div>
            <div style="font-family:var(--mono);font-size:10px;color:#ffe27a">
              Loot: ${(v.lootTable || []).map((lt) => lt.type === 'gold'
                ? `Ouro ${lt.min}–${lt.max} (${Math.round(lt.chance * 100)}%)`
                : `${D.EQUIPMENT_ITEMS[lt.id]?.name || lt.id} (${Math.round(lt.chance * 100)}%)`
              ).join(' · ')}
            </div>
          </div>
        `;
      }).join('');

      const capturedList = this.capturedSlimes.length === 0
        ? '<p style="color:#a9b2bd">Nenhum Slime capturado ainda. Durante a batalha, abra a aba <strong>Orbes (Capturar)</strong>!</p>'
        : `
          <table class="data-table">
            <thead>
              <tr><th>Slime (Tipo: Normal)</th><th>Nível</th><th>Natureza</th><th>Orbe</th><th>IVs (HP/Atk/Def/SpA/SpD/Spe)</th><th>HP Máx</th></tr>
            </thead>
            <tbody>
              ${this.capturedSlimes.map((c) => `
                <tr>
                  <td>${c.variant.name}</td>
                  <td>${c.level}</td>
                  <td>${c.nature.name}</td>
                  <td>${c.orbName}</td>
                  <td style="font-family:var(--mono)">${D.STAT_KEYS.map((k) => c.ivs[k]).join('/')}</td>
                  <td>${c.stats.hp}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        `;

      body.innerHTML = `
        <div class="section-box">
          <h3>Variantes de Slime (Normal, Água, Fogo &amp; Grama) — ${this.registeredVariants.size}/8 registradas</h3>
          <p style="font-size:11px;color:#b8b0a0;margin-bottom:8px">Quanto mais variantes registradas, maior a chance de <strong>Captura Crítica</strong> (1 balanço em vez de 4).</p>
          <div class="slime-card-grid">${variantOverview}</div>
        </div>
        <div class="section-box">
          <h3>Histórico de Capturas (${this.capturedSlimes.length})</h3>
          ${capturedList}
        </div>
      `;

      // Desenha mini sprites nos cards
      body.querySelectorAll('canvas[data-variant]').forEach((cv) => {
        const vid = cv.dataset.variant;
        const v = vid === D.BOSS_SLIME.id ? D.BOSS_SLIME : D.SLIME_VARIANTS[vid];
        const ctx = cv.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        const sp = S.getSlimeSprite(v, 'idle', 0);
        ctx.drawImage(sp, 0, 0, sp.width, sp.height, 4, 2, 40, 38);
      });

      document.getElementById('modal-bestiary').classList.remove('hidden');
    }

    // Modal: Tabela Completa dos 18 Tipos
    openTypesModal() {
      const body = document.getElementById('types-body');
      const header = `<tr><th class="row-hdr">Atk \\ Def</th>${D.TYPES.map((t) => `<th title="${t}">${D.TYPE_SHORT[t]}</th>`).join('')}</tr>`;
      const rows = D.TYPES.map((atk) => {
        const cells = D.TYPES.map((def) => {
          const mult = F.getSingleTypeEffectiveness(atk, def);
          const cls = mult === 2 ? 'cell-2' : mult === 0.5 ? 'cell-05' : mult === 0 ? 'cell-0' : 'cell-1';
          const txt = mult === 2 ? '×2' : mult === 0.5 ? '½' : mult === 0 ? '0' : '·';
          return `<td class="${cls}" title="${atk} → ${def}: ×${mult}">${txt}</td>`;
        }).join('');
        return `<tr><th class="row-hdr badge-type type-${atk}">${atk}</th>${cells}</tr>`;
      }).join('');

      body.innerHTML = `
        <p style="font-size:12px;color:#d6d0c4">
          Matriz exata da Seção 2 do Compêndio. Para alvos de dois tipos, os multiplicadores são multiplicados (ex.: <strong>×4</strong> ou <strong>×0,25</strong>).
          Atualmente o cenário conta com Slimes dos tipos <strong>NORMAL</strong> (fracos a <strong>Lutador ×2</strong> e imunes a <strong>Fantasma ×0</strong>), <strong>ÁGUA</strong>, <strong>FOGO</strong> e <strong>GRAMA</strong>.
        </p>
        <div class="type-matrix-wrap">
          <table class="type-matrix"><thead>${header}</thead><tbody>${rows}</tbody></table>
        </div>
      `;
      document.getElementById('modal-types').classList.remove('hidden');
    }

    // Modal: Compêndio / Fórmulas Oficiais Implementadas
    openCompendiumModal(lastFormulaText = '') {
      const body = document.getElementById('compendium-body');
      const mechRows = D.GEN_MECHANICS.map((m) => `
        <tr><td>${m.name}</td><td>${m.gen}</td><td style="text-align:left">${m.effect}</td></tr>
      `).join('');

      const lastBox = lastFormulaText
        ? `<div class="section-box"><h3>Último Cálculo da Batalha</h3><pre class="formula-code" style="white-space:pre-wrap">${lastFormulaText}</pre></div>`
        : '';

      body.innerHTML = `
        ${lastBox}
        <div class="section-box">
          <h3>Seção 3 — Fórmulas de Atributos (Gen III+)</h3>
          <code class="formula-code">HP = ⌊((2 × Base + IV + ⌊EV / 4⌋) × Nível) / 100⌋ + Nível + 10</code>
          <code class="formula-code">Outro = ⌊(⌊((2 × Base + IV + ⌊EV / 4⌋) × Nível) / 100⌋ + 5) × Natureza⌋</code>
          <p>IVs de <strong>0 a 31</strong>, EVs até <strong>252</strong> por atributo (total <strong>510</strong>), <strong>25 Naturezas</strong> (5 neutras, 20 com +10% / −10%).</p>
        </div>
        <div class="section-box">
          <h3>Seção 4 — Fórmula de Dano (Gen V–IX)</h3>
          <code class="formula-code">Dano = ( ( (⌊2 × Nível / 5⌋ + 2) × Poder × (A / D) ) / 50 + 2 ) × Modificador</code>
          <p>Modificadores ativos: <strong>STAB</strong> (×1,5), <strong>Tipo</strong> (×0 / ×0,25 / ×0,5 / ×1 / ×2 / ×4), <strong>Crítico</strong> (×1,5 ou ×2,0 clássico), <strong>Aleatório</strong> (0,85–1,00 em 16 passos), <strong>Clima</strong> (Sol: Fogo ×1,5 / Água ×0,5 · Chuva: Água ×1,5 / Fogo ×0,5 · <strong>Neve: Gelo ×1,5</strong> · <strong>Temp. Areia: Terra/Pedra ×1,5</strong>), <strong>Queimadura</strong> (×0,5 físico) e <strong>Alvos</strong> (×0,75).</p>
        </div>
        <div class="section-box">
          <h3>Seção 5 — Experiência (Gen VII–IX) &amp; Curvas de Nível</h3>
          <code class="formula-code">EXP = ⌊(b × Lo / 5) × (1 / s) × ((2Lo + 10) / (Lo + Lj + 10))^2,5 + 1⌋ × t × e × v × p</code>
          <p>Os 6 grupos de crescimento (Errático 600k, Rápido 800k, Médio Rápido 1M, Médio Lento 1.059.860, Lento 1,25M, Flutuante 1,64M) podem ser alternados no menu <strong>Status</strong>.</p>
        </div>
        <div class="section-box">
          <h3>Seção 6 — Captura Modificada</h3>
          <code class="formula-code">a = ⌊((3 × HPmax − 2 × HPatual) × Taxaespécie × Bônusorbe) / (3 × HPmax)⌋ × Bônusstatus</code>
          <p>Status: Dormindo/Congelado = <strong>×2,5</strong>; Paralisado/Envenenado/Queimado = <strong>×1,5</strong>; Sem status = <strong>×1,0</strong>. Orbes: Comum ×1,0, Grande ×1,5, Ultra ×2,0, Mestre 100%.</p>
        </div>
        <div class="section-box">
          <h3>Seção 7 — Mecânicas Exclusivas por Geração (adaptadas)</h3>
          <table class="data-table">
            <thead><tr><th>Mecânica</th><th>Geração</th><th>Como funciona no jogo</th></tr></thead>
            <tbody>${mechRows}</tbody>
          </table>
        </div>
      `;
      document.getElementById('modal-compendium').classList.remove('hidden');
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.Game = new GameApp();
  });
})(window);
