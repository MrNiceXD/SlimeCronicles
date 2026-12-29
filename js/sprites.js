/* ============================================================================
 * js/sprites.js
 * Renderizador 2D Pixel-Art procedural (inspirado em Ragnarok Online) para:
 * - Sprite do Cavaleiro (4 direções isométricas, idle/walk/attack/hurt/throw)
 * - Slimes (Tipo: Normal) com squash-and-stretch, brilho gelatinoso e expressões
 * - Tiles isométricos 64×32, bordas de ilha e props (árvores, pedras, flores, placa)
 * ============================================================================ */
(function (global) {
  'use strict';

  const TILE_W = 64;
  const TILE_H = 32;

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return c;
  }

  function px(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  /**
   * Desenha um frame do Cavaleiro em um grid lógico 36×42 pixels.
   * facing: 'se' | 'sw' | 'ne' | 'nw'
   * pose:   'idle' | 'walk' | 'attack' | 'hurt' | 'throw'
   * frame:  0..3
   */
  function renderKnightCanvas(facing, pose, frame, awakened = false) {
    const c = makeCanvas(40, 44);
    const ctx = c.getContext('2d');

    const isBack = facing === 'ne' || facing === 'nw';
    const flipX = facing === 'sw' || facing === 'nw';

    // Paleta metálica e real (dourada extra se Despertar ativo)
    const OUT = '#181d29';
    const STEEL_HI = awakened ? '#fff3c4' : '#f1f5fa';
    const STEEL_MID = awakened ? '#f0c762' : '#bcc9d8';
    const STEEL_SH = awakened ? '#b88226' : '#73859c';
    const STEEL_DK = awakened ? '#6e4911' : '#435166';
    const GOLD_HI = '#ffea99';
    const GOLD_MID = '#d9a43d';
    const GOLD_DK = '#8a6017';
    const CAPE_HI = awakened ? '#ff9d3b' : '#df4b5b';
    const CAPE_MID = awakened ? '#d9581a' : '#ad2c3c';
    const CAPE_DK = awakened ? '#7a2a0b' : '#6c1824';
    const SKIN = '#f6cfa9';
    const SKIN_SH = '#d49d74';
    const LEATHER = '#6b4428';
    const LEATHER_HI = '#96623b';
    const TUNIC = '#2f5c8f';
    const TUNIC_DK = '#1e3c60';
    const BLADE_HI = '#ffffff';
    const BLADE_MID = '#d4e9fa';
    const BLADE_SH = '#7ea8cc';

    // Animações
    const f = frame % 4;
    let bob = 0;
    let legL = 0;
    let legR = 0;
    let capeSway = 0;
    let plumeSway = 0;
    let swordSwing = 0;
    let bodyShiftX = 0;

    if (pose === 'idle') {
      bob = (f === 1 || f === 2) ? 1 : 0;
      capeSway = (f === 1 || f === 2) ? 1 : 0;
      plumeSway = (f >= 2) ? 1 : 0;
    } else if (pose === 'walk') {
      bob = (f === 1 || f === 3) ? -1 : 0;
      legL = (f === 0) ? -2 : (f === 2) ? 2 : 0;
      legR = -legL;
      capeSway = (f === 1) ? 2 : (f === 3) ? 0 : 1;
      plumeSway = (f % 2 === 0) ? 1 : 0;
    } else if (pose === 'attack') {
      bodyShiftX = 3;
      bob = 1;
      legL = -2;
      legR = 2;
      capeSway = 2;
      swordSwing = 1;
    } else if (pose === 'throw') {
      bodyShiftX = 2;
      bob = -1;
      capeSway = 1;
    } else if (pose === 'hurt') {
      bodyShiftX = -3;
      bob = 1;
      capeSway = -1;
    }

    ctx.save();
    if (flipX) {
      ctx.translate(40, 0);
      ctx.scale(-1, 1);
    }

    const ox = 4 + bodyShiftX; // origem X dentro do canvas 40×44
    const oy = 3 + bob;        // origem Y dentro do canvas 40×44

    // Halo dourado se Despertar estiver ativo
    if (awakened) {
      ctx.fillStyle = 'rgba(255, 224, 110, 0.24)';
      ctx.fillRect(ox + 6, oy + 4, 20, 34);
      ctx.fillStyle = 'rgba(255, 238, 160, 0.16)';
      ctx.fillRect(ox + 3, oy + 8, 26, 26);
    }

    // --- 1. CAPA ATRÁS (para vistas frontais) ---
    if (!isBack) {
      px(ctx, ox + 7 - capeSway, oy + 18, 13, 15, OUT);
      px(ctx, ox + 8 - capeSway, oy + 19, 11, 13, CAPE_MID);
      px(ctx, ox + 8 - capeSway, oy + 19, 4, 12, CAPE_DK);
      px(ctx, ox + 12 - capeSway, oy + 19, 6, 3, CAPE_HI);
      // Bainha irregular
      px(ctx, ox + 6 - capeSway, oy + 29, 3, 4, OUT);
      px(ctx, ox + 7 - capeSway, oy + 29, 2, 3, CAPE_DK);
    }

    // --- 2. PERNAS & BOTAS DE AÇO ---
    // Perna esquerda (atrás)
    const lx1 = ox + 10 + Math.round(legL * 0.6);
    const ly1 = oy + 29 + (legL < 0 ? -1 : 0);
    px(ctx, lx1, ly1, 6, 10, OUT);
    px(ctx, lx1 + 1, ly1, 4, 5, TUNIC_DK);
    px(ctx, lx1 + 1, ly1 + 4, 4, 4, STEEL_SH);
    px(ctx, lx1 + 1, ly1 + 5, 2, 3, STEEL_MID);
    px(ctx, lx1 + 1, ly1 + 7, 5, 2, LEATHER);

    // Perna direita (frente)
    const rx1 = ox + 17 + Math.round(legR * 0.6);
    const ry1 = oy + 29 + (legR < 0 ? -1 : 0);
    px(ctx, rx1, ry1, 6, 10, OUT);
    px(ctx, rx1 + 1, ry1, 4, 5, TUNIC);
    px(ctx, rx1 + 1, ry1 + 4, 4, 4, STEEL_MID);
    px(ctx, rx1 + 1, ry1 + 4, 2, 3, STEEL_HI);
    px(ctx, rx1 + 1, ry1 + 7, 5, 2, LEATHER_HI);

    // --- 3. ESPADA (mão direita / flanco) ---
    if (pose === 'attack') {
      // Espada estendida à frente com rastro de corte!
      px(ctx, ox + 21, oy + 19, 13, 5, OUT);
      px(ctx, ox + 22, oy + 20, 11, 3, BLADE_MID);
      px(ctx, ox + 22, oy + 20, 10, 1, BLADE_HI);
      px(ctx, ox + 21, oy + 17, 2, 9, GOLD_MID);
      px(ctx, ox + 21, oy + 17, 1, 2, GOLD_HI);
      // Arco brilhante de corte
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fillRect(ox + 30, oy + 12, 3, 18);
      ctx.fillStyle = 'rgba(170, 225, 255, 0.65)';
      ctx.fillRect(ox + 28, oy + 10, 2, 22);
      ctx.fillRect(ox + 33, oy + 15, 2, 12);
    } else if (pose === 'throw') {
      // Braço erguido arremessando orbe
      px(ctx, ox + 23, oy + 13, 5, 6, OUT);
      px(ctx, ox + 24, oy + 14, 3, 4, STEEL_MID);
      // Espada guardada na lateral
      px(ctx, ox + 7, oy + 12, 4, 15, OUT);
      px(ctx, ox + 8, oy + 13, 2, 13, BLADE_MID);
    } else {
      // Espada inclinada clássica ao lado do cavaleiro
      const swY = pose === 'walk' && (f === 1 || f === 3) ? -1 : 0;
      px(ctx, ox + 24, oy + 8 + swY, 4, 16, OUT);
      px(ctx, ox + 25, oy + 9 + swY, 2, 14, BLADE_MID);
      px(ctx, ox + 25, oy + 9 + swY, 1, 12, BLADE_HI);
      px(ctx, ox + 26, oy + 10 + swY, 1, 12, BLADE_SH);
      // Guarda-mão dourado e punho
      px(ctx, ox + 22, oy + 22 + swY, 8, 3, OUT);
      px(ctx, ox + 23, oy + 23 + swY, 6, 1, GOLD_MID);
      px(ctx, ox + 23, oy + 23 + swY, 2, 1, GOLD_HI);
      px(ctx, ox + 24, oy + 25 + swY, 3, 3, LEATHER);
      px(ctx, ox + 24, oy + 27 + swY, 3, 2, GOLD_DK);
    }

    // --- 4. TORSO / PEITORAL ---
    px(ctx, ox + 9, oy + 17, 15, 14, OUT);
    // Túnica e cintura
    px(ctx, ox + 10, oy + 26, 13, 4, TUNIC);
    px(ctx, ox + 10, oy + 26, 4, 4, TUNIC_DK);
    px(ctx, ox + 10, oy + 24, 13, 2, LEATHER);
    px(ctx, ox + 15, oy + 24, 3, 2, GOLD_MID);
    px(ctx, ox + 16, oy + 24, 1, 1, GOLD_HI);

    // Armadura de placas
    px(ctx, ox + 10, oy + 18, 13, 7, STEEL_MID);
    px(ctx, ox + 10, oy + 18, 4, 7, STEEL_SH);
    px(ctx, ox + 12, oy + 18, 7, 2, STEEL_HI);
    px(ctx, ox + 15, oy + 19, 3, 5, GOLD_MID);
    px(ctx, ox + 16, oy + 19, 1, 4, GOLD_HI);

    // Ombreiras (pauldrons)
    px(ctx, ox + 7, oy + 17, 6, 6, OUT);
    px(ctx, ox + 8, oy + 18, 4, 4, STEEL_MID);
    px(ctx, ox + 8, oy + 18, 3, 2, STEEL_HI);
    px(ctx, ox + 8, oy + 21, 4, 1, GOLD_DK);

    px(ctx, ox + 20, oy + 17, 6, 6, OUT);
    px(ctx, ox + 21, oy + 18, 4, 4, STEEL_MID);
    px(ctx, ox + 21, oy + 18, 3, 2, STEEL_HI);
    px(ctx, ox + 21, oy + 21, 4, 1, GOLD_DK);

    // --- 5. ESCUDO (mão esquerda) ---
    if (!isBack) {
      const shX = ox + 5;
      const shY = oy + 19 + (pose === 'walk' && f === 2 ? -1 : 0);
      px(ctx, shX, shY, 9, 11, OUT);
      px(ctx, shX + 1, shY + 1, 7, 8, TUNIC);
      px(ctx, shX + 1, shY + 1, 7, 1, STEEL_HI);
      px(ctx, shX + 1, shY + 9, 7, 1, STEEL_DK);
      // Borda e cruz dourada
      px(ctx, shX + 1, shY + 2, 1, 6, GOLD_MID);
      px(ctx, shX + 7, shY + 2, 1, 6, GOLD_DK);
      px(ctx, shX + 4, shY + 2, 1, 6, GOLD_HI);
      px(ctx, shX + 2, shY + 4, 5, 1, GOLD_HI);
      px(ctx, shX + 2, shY + 9, 5, 2, OUT);
      px(ctx, shX + 3, shY + 9, 3, 1, GOLD_MID);
    }

    // --- 6. CAPA NA FRENTE (para vistas traseiras ne/nw) ---
    if (isBack) {
      px(ctx, ox + 8 - capeSway, oy + 18, 16, 15, OUT);
      px(ctx, ox + 9 - capeSway, oy + 19, 14, 13, CAPE_MID);
      px(ctx, ox + 9 - capeSway, oy + 19, 5, 12, CAPE_DK);
      px(ctx, ox + 14 - capeSway, oy + 19, 7, 4, CAPE_HI);
      // Emblema dourado na capa
      px(ctx, ox + 15 - capeSway, oy + 23, 2, 5, GOLD_MID);
      px(ctx, ox + 13 - capeSway, oy + 25, 6, 1, GOLD_MID);
    }

    // --- 7. PLUMA DO ELMO (atrás/topo) ---
    px(ctx, ox + 9 - plumeSway, oy + 1, 10, 6, OUT);
    px(ctx, ox + 10 - plumeSway, oy + 2, 8, 4, CAPE_HI);
    px(ctx, ox + 8 - plumeSway, oy + 3, 4, 4, CAPE_MID);
    px(ctx, ox + 11 - plumeSway, oy + 2, 5, 1, '#ff8d99');

    // --- 8. ELMO & ROSTO ---
    px(ctx, ox + 9, oy + 5, 15, 13, OUT);
    px(ctx, ox + 10, oy + 6, 13, 11, STEEL_MID);
    px(ctx, ox + 10, oy + 6, 13, 3, STEEL_HI);
    px(ctx, ox + 10, oy + 6, 3, 10, STEEL_SH);
    // Crista dourada do elmo
    px(ctx, ox + 15, oy + 5, 3, 6, GOLD_MID);
    px(ctx, ox + 16, oy + 5, 1, 4, GOLD_HI);
    // Aba inferior do elmo
    px(ctx, ox + 10, oy + 15, 13, 2, STEEL_DK);

    if (!isBack) {
      // Abertura do visor mostrando rosto determinado
      px(ctx, ox + 12, oy + 10, 9, 5, OUT);
      px(ctx, ox + 13, oy + 11, 8, 4, SKIN);
      px(ctx, ox + 13, oy + 11, 2, 4, SKIN_SH);
      // Olhos expressivos
      px(ctx, ox + 14, oy + 12, 2, 2, '#1a2030');
      px(ctx, ox + 18, oy + 12, 2, 2, '#1a2030');
      px(ctx, ox + 14, oy + 12, 1, 1, '#ffffff');
      px(ctx, ox + 18, oy + 12, 1, 1, '#ffffff');
      // Borda da viseira dourada
      px(ctx, ox + 11, oy + 10, 11, 1, GOLD_MID);
    } else {
      // Parte de trás do elmo com detalhe dourado
      px(ctx, ox + 11, oy + 11, 11, 2, STEEL_SH);
      px(ctx, ox + 12, oy + 13, 9, 1, GOLD_DK);
    }

    // --- 9. FLASH BRANCO QUANDO RECEBE DANO ---
    if (pose === 'hurt') {
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
      ctx.fillRect(0, 0, 40, 44);
      ctx.globalCompositeOperation = 'source-over';
    }

    ctx.restore();
    return c;
  }

  /**
   * Cache de frames do Cavaleiro para performance fluida
   */
  const knightCache = new Map();
  function getKnightSprite(facing, pose, frame, awakened = false) {
    const key = `${facing}_${pose}_${frame % 4}_${awakened ? 1 : 0}`;
    if (!knightCache.has(key)) {
      knightCache.set(key, renderKnightCanvas(facing, pose, frame, awakened));
    }
    return knightCache.get(key);
  }

  /**
   * Desenha um frame do Slime (Tipo: Normal) em canvas 30×28.
   * variant: GameData.SLIME_VARIANTS[id]
   * pose: 'idle' | 'hop' | 'attack' | 'hurt'
   * status: null | 'sleep' | 'burn' | 'paralyze' | ...
   */
  function renderSlimeCanvas(variant, pose, frame, status = null) {
    const c = makeCanvas(32, 30);
    const ctx = c.getContext('2d');
    const p = variant.palette;

    const f = frame % 4;
    let sx = 1.0;
    let sy = 1.0;
    let dy = 0;

    if (pose === 'idle') {
      if (f === 1) { sx = 1.07; sy = 0.93; dy = 1; }
      else if (f === 3) { sx = 0.95; sy = 1.05; dy = -1; }
    } else if (pose === 'hop') {
      if (f === 0) { sx = 1.12; sy = 0.88; dy = 2; }
      else if (f === 1) { sx = 0.90; sy = 1.12; dy = -5; }
      else if (f === 2) { sx = 0.96; sy = 1.04; dy = -3; }
      else { sx = 1.08; sy = 0.92; dy = 1; }
    } else if (pose === 'attack') {
      sx = 1.14; sy = 0.88; dy = -2;
    } else if (pose === 'hurt') {
      sx = 1.18; sy = 0.82; dy = 2;
    }

    ctx.save();
    ctx.translate(16, 26 + dy);
    ctx.scale(sx, sy);

    // Forma gota pixel-art arredondada (estilo Poring/Slime clássico)
    // Contorno
    px(ctx, -4, -20, 8, 2, p.outline);
    px(ctx, -7, -18, 14, 2, p.outline);
    px(ctx, -9, -16, 18, 3, p.outline);
    px(ctx, -11, -13, 22, 9, p.outline);
    px(ctx, -10, -4, 20, 2, p.outline);
    px(ctx, -7, -2, 14, 2, p.outline);

    // Corpo principal
    px(ctx, -3, -19, 6, 2, p.body);
    px(ctx, -6, -17, 12, 2, p.body);
    px(ctx, -8, -15, 16, 3, p.body);
    px(ctx, -10, -12, 20, 8, p.body);
    px(ctx, -9, -4, 18, 2, p.body);
    px(ctx, -6, -2, 12, 1, p.shade);

    // Sombra inferior gelatinosa
    px(ctx, -9, -5, 18, 2, p.shade);
    px(ctx, -10, -7, 4, 3, p.shade);
    px(ctx, 6, -7, 4, 3, p.shade);
    px(ctx, -7, -3, 14, 1, p.shade);

    // Brilho translúcido interno
    px(ctx, -2, -18, 4, 2, p.light);
    px(ctx, -6, -15, 7, 3, p.light);
    px(ctx, -8, -12, 4, 3, p.light);
    // Especular branco nítido
    px(ctx, -5, -14, 3, 2, '#ffffff');
    px(ctx, -6, -11, 2, 2, '#ffffff');

    // Coroa real para Chefe (Rei Slime) ou coroinha sutil para Veterano (todos Tipo Normal)
    if (variant.isBoss) {
      // Coroa grande com joia vermelha e pontas douradas
      px(ctx, -6, -26, 12, 6, '#3d2506');
      px(ctx, -5, -24, 10, 3, '#f6c844');
      px(ctx, -5, -25, 2, 2, '#ffe88a');
      px(ctx, -1, -26, 2, 3, '#fff5b8');
      px(ctx, 3, -25, 2, 2, '#ffe88a');
      px(ctx, -1, -23, 2, 2, '#e03e52'); // rubi central
      px(ctx, -4, -22, 1, 1, '#5ec4ff');
      px(ctx, 3, -22, 1, 1, '#5ec4ff');
    } else if (variant.id === 'veterano') {
      px(ctx, -3, -24, 6, 4, '#5e4312');
      px(ctx, -2, -23, 4, 2, '#f6d268');
      px(ctx, -2, -24, 1, 2, '#fff5b8');
      px(ctx, 1, -24, 1, 2, '#fff5b8');
    } else if (variant.elementIcon === 'fire') {
      // Labareda estilizada no topo do Slime de Fogo
      const fl = (f % 2 === 0) ? 0 : -1;
      px(ctx, -4, -24 + fl, 8, 5, '#591608');
      px(ctx, -3, -23 + fl, 6, 4, '#ff7326');
      px(ctx, -2, -26 + fl, 3, 4, '#ffae33');
      px(ctx, -1, -24 + fl, 2, 3, '#fff08a');
    } else if (variant.elementIcon === 'water') {
      // Crista/gotinha cristalina no topo do Slime de Água
      px(ctx, -2, -25, 4, 5, '#123e6b');
      px(ctx, -1, -24, 2, 4, '#7cd8ff');
      px(ctx, -1, -24, 1, 2, '#ffffff');
      px(ctx, 3, -21, 3, 3, '#8de2ff');
      px(ctx, 4, -20, 1, 1, '#ffffff');
    } else if (variant.elementIcon === 'grass') {
      // Broto com duas folhas no topo do Slime de Grama
      px(ctx, -1, -23, 2, 4, '#24521c');
      px(ctx, -6, -25, 5, 3, '#1e4d18');
      px(ctx, -5, -24, 4, 2, '#7ce055');
      px(ctx, 1, -25, 5, 3, '#1e4d18');
      px(ctx, 1, -24, 4, 2, '#5cc43b');
      px(ctx, -4, -24, 2, 1, '#c8ff99');
    }

    // Bochechas fofas
    px(ctx, -7, -9, 3, 2, p.cheek);
    px(ctx, 4, -9, 3, 2, p.cheek);

    // Olhos / Expressão
    if (pose === 'hurt') {
      // > <
      px(ctx, -5, -11, 2, 1, p.eye);
      px(ctx, -4, -10, 1, 1, p.eye);
      px(ctx, -5, -9, 2, 1, p.eye);
      px(ctx, 3, -11, 2, 1, p.eye);
      px(ctx, 3, -10, 1, 1, p.eye);
      px(ctx, 3, -9, 2, 1, p.eye);
      px(ctx, -1, -7, 2, 2, p.eye);
    } else if (status === 'sleep') {
      // Dormindo (olhos fechados)
      px(ctx, -5, -10, 3, 1, p.eye);
      px(ctx, 2, -10, 3, 1, p.eye);
      px(ctx, -1, -8, 2, 1, p.eye);
    } else {
      // Olhos brilhantes
      px(ctx, -5, -11, 2, 3, p.eye);
      px(ctx, 3, -11, 2, 3, p.eye);
      px(ctx, -5, -11, 1, 1, '#ffffff');
      px(ctx, 3, -11, 1, 1, '#ffffff');
      // Bocinha
      px(ctx, -1, -8, 2, 1, p.eye);
    }

    // Flash branco quando leva golpe
    if (pose === 'hurt') {
      ctx.restore();
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.fillRect(0, 0, 32, 30);
    }

    ctx.restore();
    return c;
  }

  const slimeCache = new Map();
  function getSlimeSprite(variant, pose, frame, status = null) {
    const key = `${variant.id}_${pose}_${frame % 4}_${status || 'none'}`;
    if (!slimeCache.has(key)) {
      slimeCache.set(key, renderSlimeCanvas(variant, pose, frame, status));
    }
    return slimeCache.get(key);
  }

  /**
   * Helpers de desenho de losangos isométricos 64×32
   */
  function drawIsoDiamond(ctx, cx, cy, w, h, fill, stroke = null) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - h / 2);
    ctx.lineTo(cx + w / 2, cy);
    ctx.lineTo(cx, cy + h / 2);
    ctx.lineTo(cx - w / 2, cy);
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  /**
   * Desenha um tile de terreno isométrico 20×20 com laterais de terra nas bordas externas
   */
  function drawTile(ctx, cx, cy, tileType, variant, isLeftEdge, isRightEdge) {
    const hw = TILE_W / 2;
    const hh = TILE_H / 2;

    // Laterais espessas de terra/rocha (efeito ilha flutuante estilo RO/Tactics)
    const wallH = 14;
    if (isLeftEdge) {
      ctx.beginPath();
      ctx.moveTo(cx - hw, cy);
      ctx.lineTo(cx, cy + hh);
      ctx.lineTo(cx, cy + hh + wallH);
      ctx.lineTo(cx - hw, cy + wallH);
      ctx.closePath();
      ctx.fillStyle = '#6c4d35';
      ctx.fill();
      ctx.strokeStyle = '#473020';
      ctx.lineWidth = 1;
      ctx.stroke();
      // Faixa de grama caída
      ctx.beginPath();
      ctx.moveTo(cx - hw, cy);
      ctx.lineTo(cx, cy + hh);
      ctx.lineTo(cx, cy + hh + 4);
      ctx.lineTo(cx - hw, cy + 4);
      ctx.closePath();
      ctx.fillStyle = '#4d823b';
      ctx.fill();
    }
    if (isRightEdge) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + hh);
      ctx.lineTo(cx + hw, cy);
      ctx.lineTo(cx + hw, cy + wallH);
      ctx.lineTo(cx, cy + hh + wallH);
      ctx.closePath();
      ctx.fillStyle = '#533926';
      ctx.fill();
      ctx.strokeStyle = '#382518';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy + hh);
      ctx.lineTo(cx + hw, cy);
      ctx.lineTo(cx + hw, cy + 4);
      ctx.lineTo(cx, cy + hh + 4);
      ctx.closePath();
      ctx.fillStyle = '#3b6a2c';
      ctx.fill();
    }

    if (tileType === 'grass') {
      const shades = ['#6ba84f', '#66a14a', '#72b054', '#609945'];
      drawIsoDiamond(ctx, cx, cy, TILE_W, TILE_H, shades[variant % shades.length], 'rgba(38, 72, 28, 0.25)');
      // Detalhes sutis de grama
      if (variant % 3 === 0) {
        px(ctx, cx - 10, cy - 2, 2, 3, '#52863a');
        px(ctx, cx - 7, cy - 1, 2, 2, '#84c963');
      } else if (variant % 3 === 1) {
        px(ctx, cx + 6, cy + 1, 2, 2, '#8cd16a');
        px(ctx, cx + 10, cy - 2, 2, 3, '#4f8238');
      }
      if (variant === 3) {
        // Florzinha delicada
        px(ctx, cx + 2, cy - 3, 2, 2, '#fff5cc');
        px(ctx, cx + 2, cy - 2, 1, 1, '#f4b942');
      }
    } else if (tileType === 'dirt') {
      const shades = ['#b89b6e', '#af9265', '#c2a67a'];
      drawIsoDiamond(ctx, cx, cy, TILE_W, TILE_H, shades[variant % shades.length], 'rgba(92, 69, 41, 0.28)');
      px(ctx, cx - 6, cy - 2, 3, 2, '#9c7e52');
      px(ctx, cx + 5, cy + 3, 2, 2, '#cfb68b');
    } else if (tileType === 'stone') {
      const shades = ['#b2bcc2', '#a4afb6', '#bcc6cc'];
      drawIsoDiamond(ctx, cx, cy, TILE_W, TILE_H, shades[variant % shades.length], 'rgba(58, 69, 77, 0.45)');
      drawIsoDiamond(ctx, cx, cy, TILE_W - 8, TILE_H - 4, null, 'rgba(255, 255, 255, 0.25)');
    } else if (tileType === 'water') {
      const shades = ['#4e9ad4', '#4690c9', '#56a3de'];
      drawIsoDiamond(ctx, cx, cy, TILE_W, TILE_H, shades[variant % shades.length], 'rgba(30, 74, 114, 0.45)');
      px(ctx, cx - 8, cy - 1, 8, 2, 'rgba(220, 245, 255, 0.5)');
      px(ctx, cx + 2, cy + 4, 6, 1, 'rgba(220, 245, 255, 0.4)');
    }
  }

  /**
   * Props depth-sorted sobre o mapa 20×20
   */
  function drawProp(ctx, cx, cy, propType, timeSec) {
    if (propType === 'tree') {
      // Sombra no chão
      ctx.fillStyle = 'rgba(20, 38, 16, 0.28)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, 22, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tronco
      px(ctx, cx - 6, cy - 22, 12, 24, '#3d2817');
      px(ctx, cx - 4, cy - 22, 8, 23, '#6e4a2b');
      px(ctx, cx - 4, cy - 22, 3, 22, '#875c38');
      px(ctx, cx - 8, cy - 2, 5, 4, '#593a20');
      px(ctx, cx + 3, cy - 2, 5, 4, '#472d18');

      // Copa em camadas suaves (balanço leve)
      const sway = Math.sin(timeSec * 1.4 + cx * 0.05) * 1.2;
      const drawLeaf = (x, y, rx, ry, col) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(x + sway, y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      };
      drawLeaf(cx, cy - 34, 24, 18, '#234a20');
      drawLeaf(cx - 10, cy - 32, 16, 13, '#336b2c');
      drawLeaf(cx + 10, cy - 32, 16, 13, '#2d5e27');
      drawLeaf(cx, cy - 42, 19, 15, '#3e8034');
      drawLeaf(cx - 6, cy - 46, 12, 9, '#57a147');
      drawLeaf(cx + 6, cy - 40, 10, 7, '#4c943e');
      drawLeaf(cx - 8, cy - 48, 6, 4, '#79c261');
    } else if (propType === 'bush') {
      ctx.fillStyle = 'rgba(20, 38, 16, 0.24)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, 16, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#265022';
      ctx.beginPath();
      ctx.ellipse(cx, cy - 6, 15, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3b7a32';
      ctx.beginPath();
      ctx.ellipse(cx - 4, cy - 9, 10, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#53a344';
      ctx.beginPath();
      ctx.ellipse(cx + 4, cy - 8, 8, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Florzinhas brancas e rosadas
      px(ctx, cx - 6, cy - 10, 3, 3, '#fff6cc');
      px(ctx, cx + 4, cy - 7, 3, 3, '#ffd2e1');
      px(ctx, cx + 0, cy - 13, 2, 2, '#ffffff');
    } else if (propType === 'rock') {
      ctx.fillStyle = 'rgba(20, 32, 24, 0.25)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, 15, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      px(ctx, cx - 12, cy - 11, 24, 13, '#3c4248');
      px(ctx, cx - 10, cy - 13, 20, 13, '#6e7780');
      px(ctx, cx - 8, cy - 15, 14, 7, '#8f99a3');
      px(ctx, cx - 6, cy - 14, 7, 3, '#b5bfc9');
      px(ctx, cx + 4, cy - 8, 6, 6, '#505861');
    } else if (propType === 'lantern') {
      ctx.fillStyle = 'rgba(20, 30, 18, 0.24)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, 10, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      px(ctx, cx - 3, cy - 34, 6, 36, '#36281c');
      px(ctx, cx - 2, cy - 33, 4, 34, '#6b4e35');
      px(ctx, cx - 2, cy - 34, 12, 4, '#473423');
      // Halo de luz quente
      const pulse = 0.26 + Math.sin(timeSec * 3.1) * 0.05;
      const g = ctx.createRadialGradient(cx + 8, cy - 26, 2, cx + 8, cy - 26, 28);
      g.addColorStop(0, `rgba(255, 226, 130, ${pulse})`);
      g.addColorStop(1, 'rgba(255, 210, 90, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx + 8, cy - 26, 28, 0, Math.PI * 2);
      ctx.fill();
      px(ctx, cx + 5, cy - 30, 6, 8, '#3b2e22');
      px(ctx, cx + 6, cy - 29, 4, 6, '#ffe175');
      px(ctx, cx + 7, cy - 28, 2, 3, '#ffffff');
    } else if (propType === 'sign') {
      ctx.fillStyle = 'rgba(20, 30, 18, 0.22)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, 10, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      px(ctx, cx - 2, cy - 16, 4, 18, '#422c1a');
      px(ctx, cx - 1, cy - 16, 2, 17, '#755031');
      px(ctx, cx - 10, cy - 24, 20, 11, '#3b2616');
      px(ctx, cx - 9, cy - 23, 18, 9, '#9e6f45');
      px(ctx, cx - 7, cy - 20, 14, 1, '#5e3c20');
      px(ctx, cx - 7, cy - 17, 10, 1, '#5e3c20');
    } else if (propType === 'flowers') {
      const cols = ['#fff6cc', '#ffb7ce', '#bfe3ff', '#ffe28a'];
      px(ctx, cx - 8, cy - 2, 2, 3, '#4c8f37');
      px(ctx, cx - 8, cy - 4, 3, 2, cols[0]);
      px(ctx, cx + 3, cy, 2, 3, '#4c8f37');
      px(ctx, cx + 3, cy - 2, 3, 2, cols[1]);
      px(ctx, cx - 1, cy + 3, 2, 2, '#4c8f37');
      px(ctx, cx - 1, cy + 1, 3, 2, cols[3]);
      px(ctx, cx + 9, cy - 4, 2, 3, '#4c8f37');
      px(ctx, cx + 9, cy - 6, 3, 2, cols[2]);
    }
  }

  /**
   * Desenha um Orbe de Captura pixelado no canvas da batalha
   */
  function drawOrb(ctx, x, y, radius, color, angle = 0, glow = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    if (glow > 0) {
      const g = ctx.createRadialGradient(0, 0, radius * 0.4, 0, 0, radius * 2.2);
      g.addColorStop(0, `rgba(255, 245, 190, ${glow})`);
      g.addColorStop(1, 'rgba(255, 245, 190, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Metade superior colorida
    ctx.beginPath();
    ctx.arc(0, 0, radius, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();

    // Metade inferior pérola
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI);
    ctx.closePath();
    ctx.fillStyle = '#f2f4f8';
    ctx.fill();

    // Faixa central e contorno
    ctx.strokeStyle = '#1b202b';
    ctx.lineWidth = Math.max(2, radius * 0.16);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-radius, 0);
    ctx.lineTo(radius, 0);
    ctx.stroke();

    // Botão central
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Brilho
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.arc(-radius * 0.35, -radius * 0.42, radius * 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /**
   * Desenha uma moeda de ouro animada no mapa 20×20 (loot coletado automaticamente)
   */
  function drawGoldCoin(ctx, x, y, timeSec, scale = 1.0) {
    const spin = Math.abs(Math.cos(timeSec * 8 + x * 0.1));
    const rx = Math.max(2, 6 * scale * spin);
    const ry = 6.5 * scale;
    ctx.save();
    // Brilho dourado suave
    const g = ctx.createRadialGradient(x, y, 1, x, y, 14 * scale);
    g.addColorStop(0, 'rgba(255, 232, 115, 0.55)');
    g.addColorStop(1, 'rgba(255, 210, 60, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, 14 * scale, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#5c3c09';
    ctx.beginPath();
    ctx.ellipse(x, y, rx + 1.2, ry + 1.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5bf33';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    if (rx > 3.2) {
      ctx.fillStyle = '#fff09c';
      ctx.beginPath();
      ctx.ellipse(x - rx * 0.25, y - ry * 0.25, rx * 0.4, ry * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b87d14';
      ctx.fillRect(x - 0.8, y - 2.5, 1.6, 5);
    }
    ctx.restore();
  }

  /**
   * Ícones pixel-art 24×24 para o paper-doll e a grade de inventário
   */
  const itemIconCache = new Map();
  function renderItemIcon(item) {
    const c = makeCanvas(24, 24);
    const ctx = c.getContext('2d');
    const r = item.rarity;
    const metalHi = r === 'rara' ? '#fff0a8' : (r === 'incomum' ? '#d4eeff' : '#e4e8ee');
    const metalMid = r === 'rara' ? '#f0b93c' : (r === 'incomum' ? '#6eb4e8' : '#a6b0bd');
    const metalDk = r === 'rara' ? '#8c5a10' : (r === 'incomum' ? '#2c5b82' : '#586270');
    const OUT = '#181412';

    // Tons especiais por nome temático
    const id = item.id;
    let accent = metalMid;
    if (id.includes('solar') || id.includes('brasa') || id.includes('rubi')) accent = '#f06432';
    else if (id.includes('glacial') || id.includes('neve') || id.includes('safira') || id.includes('marinha')) accent = '#5cc4ff';
    else if (id.includes('verde') || id.includes('esmeralda')) accent = '#5cd46e';
    else if (id.includes('areia')) accent = '#e0b363';
    else if (id.includes('monarca')) accent = '#ffcf48';

    switch (item.slot) {
      case 'sword':
        // Espada diagonal épica
        px(ctx, 16, 3, 4, 4, OUT); px(ctx, 13, 6, 4, 4, OUT); px(ctx, 10, 9, 4, 4, OUT); px(ctx, 7, 12, 4, 4, OUT);
        px(ctx, 16, 4, 3, 3, accent); px(ctx, 13, 7, 3, 3, metalHi); px(ctx, 10, 10, 3, 3, accent); px(ctx, 7, 13, 3, 3, metalHi);
        px(ctx, 4, 11, 9, 3, OUT); px(ctx, 5, 12, 7, 1, '#e8b948');
        px(ctx, 4, 15, 4, 5, OUT); px(ctx, 5, 16, 2, 3, '#6e4522');
        px(ctx, 3, 19, 3, 3, '#c48f2e');
        break;
      case 'shield':
        px(ctx, 5, 3, 14, 12, OUT); px(ctx, 7, 15, 10, 4, OUT); px(ctx, 9, 19, 6, 2, OUT);
        px(ctx, 6, 4, 12, 10, accent); px(ctx, 8, 14, 8, 4, accent); px(ctx, 10, 18, 4, 2, metalDk);
        px(ctx, 6, 4, 12, 2, metalHi);
        px(ctx, 11, 5, 2, 12, '#f7dc84'); px(ctx, 8, 9, 8, 2, '#f7dc84');
        break;
      case 'helmet':
        px(ctx, 6, 4, 12, 4, OUT); px(ctx, 4, 8, 16, 12, OUT);
        px(ctx, 7, 5, 10, 3, metalHi); px(ctx, 5, 9, 14, 9, metalMid);
        px(ctx, 5, 9, 4, 9, metalDk); px(ctx, 11, 5, 2, 6, accent);
        px(ctx, 8, 13, 8, 3, OUT); px(ctx, 9, 14, 6, 1, '#302820');
        break;
      case 'chest':
        px(ctx, 4, 5, 16, 15, OUT); px(ctx, 7, 4, 10, 3, OUT);
        px(ctx, 5, 6, 14, 13, metalMid); px(ctx, 5, 6, 4, 12, metalDk);
        px(ctx, 6, 6, 12, 3, metalHi); px(ctx, 10, 8, 4, 8, accent);
        px(ctx, 8, 16, 8, 2, '#d8a63c');
        break;
      case 'legs':
        px(ctx, 6, 4, 12, 6, OUT); px(ctx, 6, 10, 5, 11, OUT); px(ctx, 13, 10, 5, 11, OUT);
        px(ctx, 7, 5, 10, 5, metalMid); px(ctx, 7, 5, 10, 2, '#c9973b');
        px(ctx, 7, 10, 3, 10, accent); px(ctx, 14, 10, 3, 10, accent);
        px(ctx, 7, 10, 1, 10, metalHi); px(ctx, 14, 10, 1, 10, metalHi);
        break;
      case 'boots':
        px(ctx, 4, 8, 7, 12, OUT); px(ctx, 3, 16, 9, 5, OUT);
        px(ctx, 13, 6, 7, 12, OUT); px(ctx, 13, 14, 9, 5, OUT);
        px(ctx, 5, 9, 5, 10, '#6e4726'); px(ctx, 4, 17, 7, 3, accent);
        px(ctx, 14, 7, 5, 10, '#855832'); px(ctx, 14, 15, 7, 3, accent);
        px(ctx, 5, 9, 5, 2, metalHi); px(ctx, 14, 7, 5, 2, metalHi);
        break;
      case 'gloves':
        px(ctx, 4, 7, 7, 11, OUT); px(ctx, 13, 7, 7, 11, OUT);
        px(ctx, 5, 8, 5, 9, accent); px(ctx, 14, 8, 5, 9, accent);
        px(ctx, 5, 8, 5, 3, metalHi); px(ctx, 14, 8, 5, 3, metalHi);
        px(ctx, 5, 14, 5, 2, metalDk); px(ctx, 14, 14, 5, 2, metalDk);
        break;
      case 'ring':
        px(ctx, 7, 7, 10, 11, OUT); px(ctx, 8, 8, 8, 9, '#d9a43d');
        px(ctx, 10, 10, 4, 5, OUT); ctx.clearRect(10, 10, 4, 5);
        px(ctx, 10, 5, 4, 4, OUT); px(ctx, 11, 6, 2, 2, accent);
        px(ctx, 11, 6, 1, 1, '#ffffff');
        break;
      case 'necklace':
        // Corrente + medalhão
        px(ctx, 6, 5, 2, 6, '#d9b155'); px(ctx, 16, 5, 2, 6, '#d9b155');
        px(ctx, 8, 10, 8, 2, '#d9b155');
        px(ctx, 8, 12, 8, 8, OUT); px(ctx, 9, 13, 6, 6, accent);
        px(ctx, 10, 14, 3, 2, '#fff5b8'); px(ctx, 11, 15, 2, 2, metalHi);
        break;
      default:
        px(ctx, 6, 6, 12, 12, accent);
    }
    return c;
  }

  function getItemIconUrl(item) {
    if (!item) return '';
    if (!itemIconCache.has(item.id)) {
      itemIconCache.set(item.id, renderItemIcon(item).toDataURL());
    }
    return itemIconCache.get(item.id);
  }

  /**
   * Ícone pixel-art de pilha de moedas de ouro para a grade do inventário
   */
  let goldPileUrl = null;
  function getGoldPileUrl() {
    if (goldPileUrl) return goldPileUrl;
    const c = makeCanvas(24, 24);
    const ctx = c.getContext('2d');
    const coins = [[7, 15], [14, 15], [10, 11], [15, 11], [12, 7], [6, 18], [13, 18], [17, 18]];
    for (const [cx, cy] of coins) {
      px(ctx, cx - 3, cy - 2, 6, 4, '#593909');
      px(ctx, cx - 2, cy - 1, 4, 2, '#f5c034');
      px(ctx, cx - 2, cy - 1, 2, 1, '#fff3a8');
    }
    goldPileUrl = c.toDataURL();
    return goldPileUrl;
  }

  global.Sprites = {
    TILE_W,
    TILE_H,
    getKnightSprite,
    getSlimeSprite,
    drawIsoDiamond,
    drawTile,
    drawProp,
    drawOrb,
    drawGoldCoin,
    getItemIconUrl,
    getGoldPileUrl
  };
})(window);
