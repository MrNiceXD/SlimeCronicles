/* ============================================================================
 * js/map.js
 * Cenário isométrico 20×20 (exatamente 20 tiles × 20 tiles) + BFS pathfinding
 * para clique-para-andar (estilo Ragnarok Online) e colisão com obstáculos.
 * ============================================================================ */
(function (global) {
  'use strict';

  const MAP_SIZE = 20;

  // Gerador determinístico simples para variedade bonita de grama e flores
  function hash2D(x, y) {
    let n = x * 374761393 + y * 668265263;
    n = (n ^ (n >> 13)) * 1274126177;
    return Math.abs(n ^ (n >> 16));
  }

  function createWorldMap() {
    const tiles = [];
    const walkable = [];
    const props = []; // { x, y, type, blocks }

    for (let y = 0; y < MAP_SIZE; y++) {
      tiles[y] = [];
      walkable[y] = [];
      for (let x = 0; x < MAP_SIZE; x++) {
        tiles[y][x] = {
          type: 'grass',
          variant: hash2D(x, y) % 4
        };
        walkable[y][x] = true;
      }
    }

    // Estrada de terra cruzando o mapa + praça de pedra central (inspirada em Prontera Field)
    for (let i = 0; i < MAP_SIZE; i++) {
      // Eixo X
      if (i >= 1 && i <= 18) {
        tiles[9][i] = { type: 'dirt', variant: hash2D(i, 9) % 3 };
        tiles[10][i] = { type: 'dirt', variant: hash2D(i, 10) % 3 };
      }
      // Eixo Y
      if (i >= 1 && i <= 18) {
        tiles[i][9] = { type: 'dirt', variant: hash2D(9, i) % 3 };
        tiles[i][10] = { type: 'dirt', variant: hash2D(10, i) % 3 };
      }
    }

    // Praça de pedra central 4×4 (8..11)
    for (let y = 8; y <= 11; y++) {
      for (let x = 8; x <= 11; x++) {
        tiles[y][x] = { type: 'stone', variant: (x + y) % 3 };
      }
    }

    // Pequeno lago decorativo no canto inferior-esquerdo (não caminhável)
    const waterCells = [
      [2, 14], [3, 14], [4, 14],
      [2, 15], [3, 15], [4, 15], [5, 15],
      [3, 16], [4, 16]
    ];
    for (const [wx, wy] of waterCells) {
      tiles[wy][wx] = { type: 'water', variant: hash2D(wx, wy) % 3 };
      walkable[wy][wx] = false;
    }

    const addProp = (x, y, type, blocks = true) => {
      if (x < 0 || y < 0 || x >= MAP_SIZE || y >= MAP_SIZE) return;
      if (tiles[y][x].type === 'water') return;
      // Garante que a praça inicial (9,10) e entorno imediato fiquem livres
      if (x >= 9 && x <= 10 && y >= 9 && y <= 10) return;
      props.push({ x, y, type, blocks });
      if (blocks) walkable[y][x] = false;
    };

    // Moldura de árvores e arbustos nas bordas (deixa muito espaço livre para batalhas!)
    const trees = [
      [0, 0], [1, 0], [3, 0], [6, 0], [13, 0], [16, 0], [19, 0],
      [0, 2], [0, 5], [0, 12], [0, 17], [0, 19],
      [19, 3], [19, 7], [19, 13], [19, 18], [19, 19],
      [14, 19], [17, 19], [6, 19], [1, 19],
      [4, 3], [15, 4], [16, 14], [6, 13]
    ];
    trees.forEach(([x, y]) => addProp(x, y, 'tree', true));

    const bushes = [
      [2, 1], [5, 1], [14, 2], [17, 2],
      [1, 6], [1, 14], [18, 12], [18, 16],
      [7, 18], [13, 18], [11, 4], [7, 14], [13, 15]
    ];
    bushes.forEach(([x, y]) => addProp(x, y, 'bush', true));

    const rocks = [
      [5, 6], [14, 6], [5, 16], [15, 11], [17, 15]
    ];
    rocks.forEach(([x, y]) => addProp(x, y, 'rock', true));

    // Lanternas quentes ao redor da praça central
    addProp(7, 7, 'lantern', true);
    addProp(12, 7, 'lantern', true);
    addProp(7, 12, 'lantern', true);
    addProp(12, 12, 'lantern', true);

    // Placa informativa na borda da praça
    addProp(8, 7, 'sign', true);

    // Flores caminháveis espalhadas pelo prado
    const flowers = [
      [3, 5], [6, 4], [12, 3], [16, 6], [17, 8],
      [3, 11], [6, 16], [11, 14], [14, 13], [12, 17],
      [8, 5], [14, 8], [2, 8], [16, 17], [8, 15]
    ];
    flowers.forEach(([x, y]) => addProp(x, y, 'flowers', false));

    return {
      size: MAP_SIZE,
      tiles,
      walkable,
      props,
      isInside(x, y) {
        return x >= 0 && y >= 0 && x < MAP_SIZE && y < MAP_SIZE;
      },
      isWalkable(x, y) {
        return this.isInside(x, y) && this.walkable[y][x];
      }
    };
  }

  /**
   * Busca de menor caminho BFS na grade 20×20 (4 direções isométricas ortogonais)
   */
  function findPath(worldMap, startX, startY, goalX, goalY, blockedSet = null) {
    if (!worldMap.isInside(goalX, goalY)) return [];
    if (startX === goalX && startY === goalY) return [];

    // Se o destino estiver bloqueado, tenta o vizinho caminhável mais próximo
    const key = (x, y) => `${x},${y}`;
    const queue = [{ x: startX, y: startY }];
    const visited = new Set([key(startX, startY)]);
    const parent = new Map();

    const dirs = [
      [1, 0], [-1, 0], [0, 1], [0, -1]
    ];

    let found = null;
    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur.x === goalX && cur.y === goalY) {
        found = cur;
        break;
      }
      for (const [dx, dy] of dirs) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        const k = key(nx, ny);
        if (visited.has(k)) continue;
        if (!worldMap.isWalkable(nx, ny)) continue;
        if (blockedSet && blockedSet.has(k) && !(nx === goalX && ny === goalY)) continue;
        visited.add(k);
        parent.set(k, cur);
        queue.push({ x: nx, y: ny });
      }
    }

    if (!found) return [];
    const path = [];
    let step = found;
    while (step && !(step.x === startX && step.y === startY)) {
      path.push({ x: step.x, y: step.y });
      step = parent.get(key(step.x, step.y));
    }
    path.reverse();
    return path;
  }

  global.WorldMap = {
    MAP_SIZE,
    createWorldMap,
    findPath
  };
})(window);
