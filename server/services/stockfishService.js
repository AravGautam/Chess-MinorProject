const { spawn } = require('child_process');
const { Chess } = require('chess.js');
const stockfish = require('stockfish');

const ENGINE_TIMEOUT_MS = 10000;

/**
 * Parse a UCI move string (e.g. "e2e4", "e7e8q") into a chess.js move object.
 */
function parseUciMove(uci) {
  if (!uci || uci === '(none)' || uci.length < 4) return null;
  const move = {
    from: uci.slice(0, 2),
    to: uci.slice(2, 4)
  };
  if (uci.length > 4) {
    move.promotion = uci[4];
  }
  return move;
}

/**
 * Pick search parameters from botDifficulty (1-20) and playerRating.
 */
function getSearchParams(difficulty = 10, playerRating = 1200) {
  const level = Math.max(1, Math.min(20, Number(difficulty) || 10));

  // Full strength
  if (level >= 20) {
    return {
      limitStrength: false,
      skillLevel: 20,
      elo: 3190,
      movetimeMs: 900,
      depth: 16
    };
  }

  // Calibrated ELO mode (Stockfish UCI_Elo supports 1320 - 3190)
  if (level >= 7) {
    const targetElo = Math.max(
      1320,
      Math.min(2850, Math.round(700 + level * 100 + (playerRating - 1200) * 0.1))
    );
    return {
      limitStrength: true,
      skillLevel: 20,
      elo: targetElo,
      movetimeMs: 550,
      depth: 12
    };
  }

  // Beginner / club mode (below Stockfish's 1320 UCI_Elo floor)
  // Scales gently from difficulty 1 (300 ELO beginner) up to 6 (~1100 ELO)
  return {
    limitStrength: false,
    skillLevel: level === 1 ? 0 : Math.min(6, level),
    elo: null,
    movetimeMs: level <= 2 ? 200 : 300,
    depth: level === 1 ? 4 : Math.min(7, 4 + Math.floor(level / 2))
  };
}

class StockfishService {
  constructor() {
    this.engine = null;
    this.ready = false;
    this.startingPromise = null;
    this.stdoutBuffer = '';
    this.lineHandlers = new Set();
    this.queue = Promise.resolve();
  }

  async start() {
    if (this.ready && this.engine && !this.engine.killed) {
      return;
    }
    if (this.startingPromise) {
      return this.startingPromise;
    }

    this.startingPromise = new Promise((resolve, reject) => {
      try {
        const enginePath = stockfish.findEngine('lite-single');
        const child = spawn(process.execPath, [enginePath], {
          stdio: ['pipe', 'pipe', 'pipe']
        });

        this.engine = child;
        this.stdoutBuffer = '';

        const initTimeout = setTimeout(() => {
          cleanupInit();
          this.stop();
          reject(new Error('Stockfish startup timeout'));
        }, ENGINE_TIMEOUT_MS);

        const onInitLine = (line) => {
          if (line === 'uciok') {
            this.sendCommand('setoption name Hash value 16');
            this.sendCommand('isready');
          } else if (line === 'readyok') {
            this.ready = true;
            cleanupInit();
            resolve();
          }
        };

        const cleanupInit = () => {
          clearTimeout(initTimeout);
          this.lineHandlers.delete(onInitLine);
          this.startingPromise = null;
        };

        this.lineHandlers.add(onInitLine);

        child.stdout.on('data', (chunk) => {
          this.stdoutBuffer += chunk.toString();
          const lines = this.stdoutBuffer.split(/\r?\n/);
          this.stdoutBuffer = lines.pop() || '';

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line) continue;
            for (const handler of Array.from(this.lineHandlers)) {
              handler(line);
            }
          }
        });

        child.stderr.on('data', (data) => {
          console.error('Stockfish stderr:', data.toString());
        });

        child.on('error', (err) => {
          console.error('Stockfish process error:', err);
          cleanupInit();
          this.resetState();
          reject(err);
        });

        child.on('close', (code) => {
          if (code !== 0 && code !== null) {
            console.warn(`Stockfish process exited unexpectedly with code ${code}`);
          }
          cleanupInit();
          this.resetState();
        });

        this.sendCommand('uci');
      } catch (error) {
        this.startingPromise = null;
        this.resetState();
        reject(error);
      }
    });

    return this.startingPromise;
  }

  resetState() {
    this.engine = null;
    this.ready = false;
    this.stdoutBuffer = '';
    this.lineHandlers.clear();
  }

  sendCommand(command) {
    if (this.engine && !this.engine.killed && this.engine.stdin.writable) {
      this.engine.stdin.write(command + '\n');
    }
  }

  /**
   * Queue a search so concurrent games never interleave UCI state.
   */
  getBestMove(fen, options = {}) {
    const task = this.queue.then(() => this._runSearch(fen, options));
    // Keep the queue alive even if a single search rejects
    this.queue = task.catch(() => {});
    return task;
  }

  async _runSearch(fen, { difficulty = 10, playerRating = 1200, isNewGame = false } = {}) {
    await this.start();

    const params = getSearchParams(difficulty, playerRating);

    return new Promise((resolve, reject) => {
      if (!this.engine || this.engine.killed) {
        return reject(new Error('Stockfish engine is not running'));
      }

      let settled = false;
      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        this.lineHandlers.delete(onLine);
        this.sendCommand('stop');
        reject(new Error('Stockfish search timeout'));
      }, ENGINE_TIMEOUT_MS);

      const onLine = (line) => {
        if (!line.startsWith('bestmove ')) return;
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        this.lineHandlers.delete(onLine);

        const match = line.match(/^bestmove\s+(\S+)/);
        const uci = match ? match[1] : null;
        resolve(parseUciMove(uci));
      };

      this.lineHandlers.add(onLine);

      if (isNewGame) {
        this.sendCommand('ucinewgame');
      }

      if (params.limitStrength) {
        this.sendCommand('setoption name UCI_LimitStrength value true');
        this.sendCommand(`setoption name UCI_Elo value ${params.elo}`);
        this.sendCommand('setoption name Skill Level value 20');
      } else {
        this.sendCommand('setoption name UCI_LimitStrength value false');
        this.sendCommand(`setoption name Skill Level value ${params.skillLevel}`);
      }

      this.sendCommand(`position fen ${fen}`);
      this.sendCommand(`go depth ${params.depth} movetime ${params.movetimeMs}`);
    });
  }

  /**
   * Queue a position analysis (full strength) returning best move, score, and PV.
   */
  analyzePosition(fen, { depth = 14, movetimeMs = 800 } = {}) {
    const task = this.queue.then(() => this._runAnalysis(fen, { depth, movetimeMs }));
    this.queue = task.catch(() => {});
    return task;
  }

  async _runAnalysis(fen, { depth = 14, movetimeMs = 800 } = {}) {
    await this.start();

    const chess = new Chess(fen);
    if (chess.isGameOver()) {
      return {
        bestMove: null,
        evalText: chess.isCheckmate() ? (chess.turn() === 'w' ? '-M0' : '+M0') : '0.00',
        cp: 0,
        mate: chess.isCheckmate() ? 0 : null,
        depth: 0,
        pvSan: [],
        turn: chess.turn()
      };
    }

    return new Promise((resolve, reject) => {
      if (!this.engine || this.engine.killed) {
        return reject(new Error('Stockfish engine is not running'));
      }

      let settled = false;
      let latestInfo = { depth: 0, cp: null, mate: null, pv: [] };

      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        this.lineHandlers.delete(onLine);
        this.sendCommand('stop');
        reject(new Error('Stockfish analysis timeout'));
      }, ENGINE_TIMEOUT_MS);

      const onLine = (line) => {
        if (line.startsWith('info ') && line.includes(' pv ')) {
          const depthMatch = line.match(/\bdepth\s+(\d+)/);
          const cpMatch = line.match(/\bscore\s+cp\s+(-?\d+)/);
          const mateMatch = line.match(/\bscore\s+mate\s+(-?\d+)/);
          const pvMatch = line.match(/\bpv\s+(.+)$/);

          if (cpMatch || mateMatch) {
            latestInfo = {
              depth: depthMatch ? parseInt(depthMatch[1], 10) : latestInfo.depth,
              cp: cpMatch ? parseInt(cpMatch[1], 10) : null,
              mate: mateMatch ? parseInt(mateMatch[1], 10) : null,
              pv: pvMatch ? pvMatch[1].trim().split(/\s+/).slice(0, 6) : []
            };
          }
          return;
        }

        if (!line.startsWith('bestmove ')) return;
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        this.lineHandlers.delete(onLine);

        const match = line.match(/^bestmove\s+(\S+)/);
        const uci = match ? match[1] : null;
        const parsedMove = parseUciMove(uci);

        let bestMove = null;
        if (parsedMove) {
          try {
            const bestCheck = new Chess(fen);
            const res = bestCheck.move(parsedMove);
            if (res) {
              bestMove = { ...parsedMove, san: res.san };
            }
          } catch (_) {
            bestMove = parsedMove;
          }
        }

        const pvSan = [];
        try {
          const pvChess = new Chess(fen);
          for (const pvUci of latestInfo.pv) {
            const m = parseUciMove(pvUci);
            if (!m) break;
            const played = pvChess.move(m);
            if (!played) break;
            pvSan.push(played.san);
          }
        } catch (_) {
          // Ignore partial PV conversion failures
        }

        const sign = chess.turn() === 'w' ? 1 : -1;
        const cpWhite = latestInfo.cp !== null ? latestInfo.cp * sign : null;
        const mateWhite = latestInfo.mate !== null ? latestInfo.mate * sign : null;

        let evalText = '0.00';
        if (mateWhite !== null) {
          evalText = mateWhite > 0 ? `+M${mateWhite}` : `-M${Math.abs(mateWhite)}`;
        } else if (cpWhite !== null) {
          const pawns = (cpWhite / 100).toFixed(2);
          evalText = cpWhite > 0 ? `+${pawns}` : `${pawns}`;
        }

        resolve({
          bestMove,
          evalText,
          cp: cpWhite,
          mate: mateWhite,
          depth: latestInfo.depth,
          pvSan,
          turn: chess.turn()
        });
      };

      this.lineHandlers.add(onLine);
      this.sendCommand('setoption name UCI_LimitStrength value false');
      this.sendCommand('setoption name Skill Level value 20');
      this.sendCommand(`position fen ${fen}`);
      this.sendCommand(`go depth ${depth} movetime ${movetimeMs}`);
    });
  }

  stop() {
    if (this.engine && !this.engine.killed) {
      try {
        this.sendCommand('quit');
        this.engine.kill();
      } catch (_) {
        // Ignore cleanup errors on shutdown
      }
    }
    this.resetState();
  }
}

const stockfishInstance = new StockfishService();

/**
 * Get the best move for a FEN using Stockfish 19, with a safe legal-move fallback.
 */
async function getBestBotMove(fen, options = {}) {
  try {
    const move = await stockfishInstance.getBestMove(fen, options);
    if (move) {
      return move;
    }
  } catch (error) {
    console.error('Stockfish move failed, using legal fallback:', error.message);
  }

  // Emergency fallback so a bot game never deadlocks if engine fails
  const chess = new Chess(fen);
  const legalMoves = chess.moves({ verbose: true });
  if (legalMoves.length === 0) return null;

  const fallback = legalMoves[Math.floor(Math.random() * legalMoves.length)];
  return {
    from: fallback.from,
    to: fallback.to,
    promotion: fallback.promotion || 'q'
  };
}

function stopStockfish() {
  stockfishInstance.stop();
}

async function analyzePosition(fen, options = {}) {
  return stockfishInstance.analyzePosition(fen, options);
}

module.exports = {
  getBestBotMove,
  analyzePosition,
  stopStockfish
};
