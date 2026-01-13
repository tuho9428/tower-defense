import React, { useState, useEffect, useRef } from "react";
import "./App.css";

// --- GAME CONSTANTS ---
const TILE_SIZE = 40;
const GRID_W = 20;
const GRID_H = 15;

// Simple map path
const PATH_COORDINATES = [
  { x: 0, y: 2 },
  { x: 4, y: 2 },
  { x: 4, y: 8 },
  { x: 10, y: 8 },
  { x: 10, y: 4 },
  { x: 16, y: 4 },
  { x: 16, y: 10 },
  { x: 8, y: 10 },
  { x: 8, y: 13 },
  { x: 19, y: 13 },
];

const TOWER_TYPES = {
  ARCHER: {
    name: "Archer",
    type: "ARCHER",
    cost: 50,
    range: 3.5,
    damage: 10,
    speed: 40,
    color: "#4CAF50",
    projectileSpeed: 8,
    symbol: "🏹",
  },
  CANNON: {
    name: "Cannon",
    type: "CANNON",
    cost: 120,
    range: 2.5,
    damage: 30,
    speed: 120,
    color: "#212121",
    projectileSpeed: 5,
    symbol: "💣",
  },
  MAGIC: {
    name: "Mage",
    type: "MAGIC",
    cost: 200,
    range: 5.0,
    damage: 50,
    speed: 60,
    color: "#673AB7",
    projectileSpeed: 10,
    symbol: "✨",
  },
};

const ENEMY_TYPES = {
  BASIC: {
    name: "Goblin",
    hp: 40,
    speed: 0.05,
    reward: 10,
    color: "#FF5722",
    radius: 10,
  },
  FAST: {
    name: "Wolf",
    hp: 20,
    speed: 0.1,
    reward: 15,
    color: "#FFC107",
    radius: 8,
  },
  TANK: {
    name: "Ogre",
    hp: 120,
    speed: 0.02,
    reward: 30,
    color: "#795548",
    radius: 14,
  },
};

const WAVES = [
  { count: 5, interval: 150, type: "BASIC" },
  { count: 8, interval: 100, type: "BASIC" },
  { count: 5, interval: 100, type: "FAST" },
  { count: 3, interval: 200, type: "TANK" },
  { count: 10, interval: 50, type: "FAST" },
];

// --- HELPER FUNCTIONS ---
const getDistance = (tX, tY, eX, eY) => {
  return Math.sqrt(Math.pow(tX - eX, 2) + Math.pow(tY - eY, 2));
};

const isPath = (x, y) => {
  for (let i = 0; i < PATH_COORDINATES.length - 1; i++) {
    let p1 = PATH_COORDINATES[i];
    let p2 = PATH_COORDINATES[i + 1];
    if (p1.y === p2.y && y === p1.y) {
      if (Math.min(p1.x, p2.x) <= x && x <= Math.max(p1.x, p2.x)) return true;
    }
    if (p1.x === p2.x && x === p1.x) {
      if (Math.min(p1.y, p2.y) <= y && y <= Math.max(p1.y, p2.y)) return true;
    }
  }
  return false;
};

export default function App() {
  const [gameState, setGameState] = useState({
    coins: 150,
    lives: 10,
    wave: 0,
    isPlaying: false,
    isGameOver: false,
    gameWon: false,
  });

  const [towers, setTowers] = useState([]);
  const [enemies, setEnemies] = useState([]);
  const [projectiles, setProjectiles] = useState([]);
  const [selectedTile, setSelectedTile] = useState(null);

  const stateRef = useRef({
    enemies: [],
    projectiles: [],
    towers: [],
    waveInfo: { active: false, enemiesSpawned: 0, tick: 0 },
    frames: 0,
  });

  // Sync towers to ref
  useEffect(() => {
    stateRef.current.towers = towers;
  }, [towers]);

  // Sync enemies and projectiles for rendering
  useEffect(() => {
    stateRef.current.enemies = enemies;
    stateRef.current.projectiles = projectiles;
  }, [enemies, projectiles]);

  // --- GAME LOOP ---
  useEffect(() => {
    let animationFrameId;

    const gameLoop = () => {
      if (!gameState.isPlaying || gameState.isGameOver || gameState.gameWon)
        return;

      const state = stateRef.current;
      state.frames++;

      // 1. WAVE SPAWNING
      if (state.waveInfo.active) {
        state.waveInfo.tick++;
        const waveData = WAVES[gameState.wave - 1];
        if (state.waveInfo.enemiesSpawned < waveData.count) {
          if (state.waveInfo.tick >= waveData.interval) {
            const type = ENEMY_TYPES[waveData.type];
            const newEnemy = {
              id: Math.random(),
              ...type,
              x: PATH_COORDINATES[0].x,
              y: PATH_COORDINATES[0].y,
              pathIndex: 0,
              maxHp: type.hp,
              hp: type.hp,
            };
            state.enemies.push(newEnemy);
            state.waveInfo.enemiesSpawned++;
            state.waveInfo.tick = 0;
            setEnemies([...state.enemies]); // Trigger re-render
          }
        } else if (state.enemies.length === 0) {
          state.waveInfo.active = false;
          setGameState((prev) => ({ ...prev, isPlaying: false }));
          if (gameState.wave === WAVES.length) {
            setGameState((prev) => ({
              ...prev,
              gameWon: true,
              isPlaying: false,
            }));
          }
        }
      }

      // 2. ENEMY MOVEMENT
      const enemiesToRemove = [];
      state.enemies.forEach((enemy) => {
        const nextPoint = PATH_COORDINATES[enemy.pathIndex + 1];
        if (!nextPoint) {
          enemiesToRemove.push(enemy.id);
          setGameState((prev) => {
            const newLives = prev.lives - 1;
            return { ...prev, lives: newLives, isGameOver: newLives <= 0 };
          });
          return;
        }

        const dx = nextPoint.x - enemy.x;
        const dy = nextPoint.y - enemy.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < enemy.speed) {
          enemy.x = nextPoint.x;
          enemy.y = nextPoint.y;
          enemy.pathIndex++;
        } else {
          enemy.x += (dx / dist) * enemy.speed;
          enemy.y += (dy / dist) * enemy.speed;
        }
      });

      // 3. TOWER FIRING
      state.towers.forEach((tower) => {
        tower.cooldown = (tower.cooldown || 0) - 1;
        if (tower.cooldown <= 0) {
          let target = null;
          for (const enemy of state.enemies) {
            const dist = getDistance(tower.x, tower.y, enemy.x, enemy.y);
            if (dist <= tower.range) {
              target = enemy;
              break; // First enemy in range
            }
          }
          if (target) {
            state.projectiles.push({
              id: Math.random(),
              x: tower.x,
              y: tower.y,
              targetId: target.id,
              damage: tower.damage,
              speed: tower.projectileSpeed,
              color: tower.color,
            });
            tower.cooldown = tower.speed;
          }
        }
      });

      // 4. PROJECTILE MOVEMENT & HITS
      const projsToRemove = [];
      state.projectiles.forEach((proj) => {
        const target = state.enemies.find((e) => e.id === proj.targetId);
        if (!target) {
          projsToRemove.push(proj.id);
          return;
        }

        const dx = target.x - proj.x;
        const dy = target.y - proj.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const moveDist = proj.speed / TILE_SIZE;

        if (dist <= moveDist) {
          target.hp -= proj.damage;
          projsToRemove.push(proj.id);

          if (target.hp <= 0) {
            enemiesToRemove.push(target.id);
            setGameState((prev) => ({
              ...prev,
              coins: prev.coins + target.reward,
            }));
          }
        } else {
          proj.x += (dx / dist) * moveDist;
          proj.y += (dy / dist) * moveDist;
        }
      });

      // Cleanup
      state.enemies = state.enemies.filter(
        (e) => !enemiesToRemove.includes(e.id)
      );
      state.projectiles = state.projectiles.filter(
        (p) => !projsToRemove.includes(p.id)
      );

      // Trigger React re-render
      setEnemies([...state.enemies]);
      setProjectiles([...state.projectiles]);

      animationFrameId = requestAnimationFrame(gameLoop);
    };

    if (gameState.isPlaying) {
      animationFrameId = requestAnimationFrame(gameLoop);
    }

    return () => cancelAnimationFrame(animationFrameId);
  }, [
    gameState.isPlaying,
    gameState.isGameOver,
    gameState.gameWon,
    gameState.wave,
  ]);

  // --- INTERACTIONS ---
  const handleTileClick = (x, y) => {
    if (isPath(x, y)) return;

    // Use a precise find to ensure we get the tower at this exact grid spot
    const tower = towers.find(
      (t) => Math.floor(t.x) === x && Math.floor(t.y) === y
    );

    if (tower) {
      setSelectedTile({ x, y, type: "occupied", towerId: tower.id });
    } else {
      setSelectedTile({ x, y, type: "empty" });
    }
  };

  const buyTower = (typeKey) => {
    const type = TOWER_TYPES[typeKey];
    if (gameState.coins < type.cost) return;

    const newTower = {
      id: Date.now() + Math.random(), // Better ID
      x: selectedTile.x,
      y: selectedTile.y,
      ...type,
      level: 1,
      cooldown: 0,
    };

    setTowers((prev) => [...prev, newTower]);
    setGameState((prev) => ({ ...prev, coins: prev.coins - type.cost }));
    setSelectedTile(null);
  };

  const upgradeTower = () => {
    if (!selectedTile || selectedTile.type !== "occupied") return;
    const tower = towers.find((t) => t.id === selectedTile.towerId);
    if (!tower) return;

    const upgradeCost = Math.floor(tower.cost * 0.8 * tower.level); // Scale with level
    if (gameState.coins < upgradeCost) return;

    setGameState((prev) => ({ ...prev, coins: prev.coins - upgradeCost }));

    setTowers((prev) =>
      prev.map((t) =>
        t.id === tower.id
          ? {
              ...t,
              level: t.level + 1,
              damage: Math.floor(t.damage * 1.5),
              range: t.range + 0.5,
              speed: Math.max(20, t.speed * 0.9),
            }
          : t
      )
    );
  };

  const sellTower = () => {
    if (!selectedTile || selectedTile.type !== "occupied") return;
    const tower = towers.find((t) => t.id === selectedTile.towerId);
    if (!tower) return;

    const refund = Math.floor(tower.cost * 0.6 + (tower.level - 1) * 30);
    setGameState((prev) => ({ ...prev, coins: prev.coins + refund }));
    setTowers((prev) => prev.filter((t) => t.id !== tower.id));
    setSelectedTile(null);
  };

  const nextWave = () => {
    if (gameState.wave >= WAVES.length) return;
    setGameState((prev) => ({
      ...prev,
      wave: prev.wave + 1,
      isPlaying: true,
    }));
    stateRef.current.waveInfo = { active: true, enemiesSpawned: 0, tick: 0 };
  };

  const restartGame = () => {
    setGameState({
      coins: 150,
      lives: 10,
      wave: 0,
      isPlaying: false,
      isGameOver: false,
      gameWon: false,
    });
    setTowers([]);
    setEnemies([]);
    setProjectiles([]);
    setSelectedTile(null);
    stateRef.current = {
      enemies: [],
      projectiles: [],
      towers: [],
      waveInfo: { active: false, enemiesSpawned: 0, tick: 0 },
      frames: 0,
    };
  };

  const selectedTower =
    selectedTile?.type === "occupied"
      ? towers.find((t) => t.id === selectedTile.towerId)
      : null;

  const upgradeCost = selectedTower
    ? Math.floor(selectedTower.cost * 0.8 * selectedTower.level)
    : 0;

  return (
    <div className="game-container">
      <header className="game-header">
        <h1>React Kingdom Defense</h1>
        <div className="stats-bar">
          <span>❤️ {gameState.lives}</span>
          <span>💰 {gameState.coins}</span>
          <span>
            🌊 Wave: {gameState.wave} / {WAVES.length}
          </span>
        </div>
      </header>

      <div className="game-area">
        <div
          className="grid-board"
          style={{ width: GRID_W * TILE_SIZE, height: GRID_H * TILE_SIZE }}
        >
          {/* Grid Tiles */}
          {Array.from({ length: GRID_H }).map((_, y) => (
            <div key={y} className="row">
              {Array.from({ length: GRID_W }).map((_, x) => {
                const isPathTile = isPath(x, y);
                return (
                  <div
                    key={`${x}-${y}`}
                    className={`tile ${isPathTile ? "path" : "grass"} ${
                      selectedTile?.x === x && selectedTile?.y === y
                        ? "selected"
                        : ""
                    }`}
                    onClick={() => handleTileClick(x, y)}
                  >
                    {x === 0 && y === 2 && <span className="marker">S</span>}
                    {x === 19 && y === 13 && <span className="marker">E</span>}
                  </div>
                );
              })}
            </div>
          ))}

          {/* RENDER TOWERS */}
          {towers.map((tower) => (
            <div
              key={tower.id}
              className="entity tower"
              onClick={() => handleTileClick(tower.x, tower.y)} // Add click directly to tower too
              style={{
                left: tower.x * TILE_SIZE,
                top: tower.y * TILE_SIZE,
                width: TILE_SIZE,
                height: TILE_SIZE,
                cursor: "pointer",
                zIndex: 20,
              }}
            >
              {/* Use a span with pointer-events none so the click hits the div */}
              <span style={{ pointerEvents: "none" }}>{tower.symbol}</span>
              <div
                style={{
                  position: "absolute",
                  bottom: 4,
                  right: 4,
                  fontSize: "12px",
                  color: "gold",
                }}
              >
                {"⭐".repeat(tower.level)}
              </div>
              {selectedTile?.towerId === tower.id && (
                <div
                  className="range-indicator"
                  style={{
                    width: tower.range * TILE_SIZE * 2,
                    height: tower.range * TILE_SIZE * 2,
                    left: TILE_SIZE / 2 - tower.range * TILE_SIZE,
                    top: TILE_SIZE / 2 - tower.range * TILE_SIZE,
                  }}
                />
              )}
            </div>
          ))}

          {/* Enemies */}
          {enemies.map((enemy) => (
            <div
              key={enemy.id}
              className="entity enemy"
              style={{
                left: enemy.x * TILE_SIZE,
                top: enemy.y * TILE_SIZE,
                backgroundColor: enemy.color,
                width: enemy.radius * 2,
                height: enemy.radius * 2,
                transform: `translate(${
                  (TILE_SIZE - enemy.radius * 2) / 2
                }px, ${(TILE_SIZE - enemy.radius * 2) / 2}px)`,
                borderRadius: "50%",
              }}
            >
              <div
                className="hp-bar"
                style={{ width: `${(enemy.hp / enemy.maxHp) * 100}%` }}
              ></div>
            </div>
          ))}

          {/* Projectiles */}
          {projectiles.map((proj) => (
            <div
              key={proj.id}
              className="entity projectile"
              style={{
                left: proj.x * TILE_SIZE + TILE_SIZE / 2 - 6,
                top: proj.y * TILE_SIZE + TILE_SIZE / 2 - 6,
                backgroundColor: proj.color,
                width: 12,
                height: 12,
                borderRadius: "50%",
              }}
            />
          ))}

          {/* Overlays */}
          {gameState.isGameOver && (
            <div className="overlay lose">
              <h2>GAME OVER</h2>
              <button onClick={restartGame}>Try Again</button>
            </div>
          )}
          {gameState.gameWon && (
            <div className="overlay win">
              <h2>VICTORY!</h2>
              <button onClick={restartGame}>Play Again</button>
            </div>
          )}
        </div>

        {/* Sidebar */}
        <div className="sidebar">
          {/* Sidebar - Next Wave Button */}
          {!gameState.isGameOver &&
            !gameState.gameWon &&
            !gameState.isPlaying && (
              <button
                className="start-btn"
                onClick={nextWave}
                style={{
                  backgroundColor: "#4CAF50",
                  color: "white",
                  padding: "15px",
                  fontSize: "1.2rem",
                  cursor: "pointer",
                  width: "100%",
                  border: "none",
                  borderRadius: "5px",
                  marginBottom: "20px",
                }}
              >
                {gameState.wave === 0
                  ? "START GAME"
                  : `START WAVE ${gameState.wave + 1}`}
              </button>
            )}

          {selectedTile?.type === "empty" && (
            <div className="build-menu">
              <h3>Build Tower</h3>
              {Object.keys(TOWER_TYPES).map((key) => {
                const t = TOWER_TYPES[key];
                return (
                  <button
                    key={key}
                    onClick={() => buyTower(key)}
                    disabled={gameState.coins < t.cost}
                    className="build-btn"
                  >
                    <span className="icon">{t.symbol}</span>
                    {t.name} — 💰 {t.cost}
                  </button>
                );
              })}
            </div>
          )}

          {selectedTower && (
            <div className="build-menu">
              <h3>
                {selectedTower.name} (Level {selectedTower.level})
              </h3>
              <div className="stats">
                <p>Damage: {selectedTower.damage}</p>
                <p>Range: {selectedTower.range.toFixed(1)}</p>
              </div>
              <button
                onClick={upgradeTower}
                disabled={gameState.coins < upgradeCost}
                className="upgrade-btn"
              >
                Upgrade — 💰 {upgradeCost}
              </button>
              <button onClick={sellTower} className="sell-btn">
                Sell — 💰{" "}
                {Math.floor(
                  selectedTower.cost * 0.6 + (selectedTower.level - 1) * 30
                )}
              </button>
              <button
                onClick={() => setSelectedTile(null)}
                style={{ marginTop: "10px" }}
              >
                Close
              </button>
            </div>
          )}

          <div className="instructions">
            <p>Click grass → build</p>
            <p>Click tower → upgrade/sell</p>
            <p>Stop enemies from reaching E!</p>
          </div>
        </div>
      </div>
    </div>
  );
}
