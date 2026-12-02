import { useState, useMemo, useEffect } from 'react';
import { Chess } from 'chess.js';
import './ChessBoard.css';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

const PIECE_SYMBOLS = {
  K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙',
  k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟'
};

function parseFEN(fen) {
  const board = Array(8).fill(null).map(() => Array(8).fill(null));
  const rows = fen.split(' ')[0].split('/');

  rows.forEach((row, rowIndex) => {
    let colIndex = 0;
    for (const char of row) {
      if (isNaN(char)) {
        board[rowIndex][colIndex] = char;
        colIndex++;
      } else {
        colIndex += parseInt(char, 10);
      }
    }
  });

  return board;
}

function getSquareNotation(row, col) {
  return FILES[col] + RANKS[row];
}

function parseSquare(square) {
  const col = FILES.indexOf(square[0]);
  const row = RANKS.indexOf(square[1]);
  return { row, col };
}

function isOwnPiece(piece, playerColor) {
  if (!piece) return false;
  const isWhite = piece === piece.toUpperCase();
  return (playerColor === 'white' && isWhite) || (playerColor === 'black' && !isWhite);
}

/**
 * Compute possible premove target squares for a piece while waiting for opponent.
 * Final legality is strictly verified by chess.js when it becomes the player's turn.
 */
function getPremoveTargets(fen, board, fromSquare, playerColor) {
  const { row, col } = parseSquare(fromSquare);
  if (row < 0 || col < 0) return new Set();

  const piece = board[row][col];
  if (!piece || !isOwnPiece(piece, playerColor)) return new Set();

  const targets = new Set();
  const type = piece.toLowerCase();
  const inBounds = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;

  const addIfNotOwn = (r, c) => {
    if (!inBounds(r, c)) return false;
    const targetPiece = board[r][c];
    if (isOwnPiece(targetPiece, playerColor)) return false;
    targets.add(getSquareNotation(r, c));
    return !targetPiece; // true if empty (ray can continue)
  };

  if (type === 'p') {
    const dir = playerColor === 'white' ? -1 : 1;
    const startRow = playerColor === 'white' ? 6 : 1;

    // Forward 1 & 2 squares
    if (inBounds(row + dir, col) && !board[row + dir][col]) {
      targets.add(getSquareNotation(row + dir, col));
      if (row === startRow && inBounds(row + dir * 2, col) && !board[row + dir * 2][col]) {
        targets.add(getSquareNotation(row + dir * 2, col));
      }
    }

    // Diagonal captures (allow empty too, in case opponent moves onto the diagonal)
    for (const dc of [-1, 1]) {
      const nr = row + dir;
      const nc = col + dc;
      if (inBounds(nr, nc) && !isOwnPiece(board[nr][nc], playerColor)) {
        targets.add(getSquareNotation(nr, nc));
      }
    }
    return targets;
  }

  if (type === 'n') {
    const jumps = [
      [-2, -1], [-2, 1], [-1, -2], [-1, 2],
      [1, -2], [1, 2], [2, -1], [2, 1]
    ];
    for (const [dr, dc] of jumps) {
      addIfNotOwn(row + dr, col + dc);
    }
    return targets;
  }

  if (type === 'k') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr !== 0 || dc !== 0) {
          addIfNotOwn(row + dr, col + dc);
        }
      }
    }
    // Allow castling premoves if castling rights remain in FEN
    const castling = fen.split(' ')[2] || '';
    const homeRow = playerColor === 'white' ? 7 : 0;
    if (row === homeRow && col === 4) {
      const kRight = playerColor === 'white' ? 'K' : 'k';
      const qRight = playerColor === 'white' ? 'Q' : 'q';
      if (castling.includes(kRight) && !board[homeRow][5] && !board[homeRow][6]) {
        targets.add(getSquareNotation(homeRow, 6));
      }
      if (castling.includes(qRight) && !board[homeRow][3] && !board[homeRow][2] && !board[homeRow][1]) {
        targets.add(getSquareNotation(homeRow, 2));
      }
    }
    return targets;
  }

  const dirs = [];
  if (type === 'b' || type === 'q') {
    dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
  }
  if (type === 'r' || type === 'q') {
    dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
  }

  for (const [dr, dc] of dirs) {
    let r = row + dr;
    let c = col + dc;
    while (inBounds(r, c)) {
      const keepGoing = addIfNotOwn(r, c);
      if (!keepGoing) break;
      r += dr;
      c += dc;
    }
  }

  return targets;
}

const ChessBoard = ({
  position,
  onMove,
  playerColor,
  isMyTurn,
  canPremove = false,
  lastMove = null,
  suggestedMove = null,
  reviewMode = false
}) => {
  const [selectedSquare, setSelectedSquare] = useState(null);
  const [premove, setPremove] = useState(null);

  const board = useMemo(() => parseFEN(position), [position]);
  const boardTurnColor = position.split(' ')[1] === 'w' ? 'white' : 'black';
  const selectableColor = reviewMode ? boardTurnColor : playerColor;
  const effectiveIsMyTurn = reviewMode ? true : isMyTurn;

  // Clear selection/premove if game is no longer active or selected piece was captured
  useEffect(() => {
    if (reviewMode) {
      setPremove(null);
      if (selectedSquare) {
        const { row, col } = parseSquare(selectedSquare);
        if (row < 0 || col < 0 || !isOwnPiece(board[row][col], selectableColor)) {
          setSelectedSquare(null);
        }
      }
      return;
    }

    if (!canPremove && !isMyTurn) {
      setSelectedSquare(null);
      setPremove(null);
      return;
    }
    if (selectedSquare) {
      const { row, col } = parseSquare(selectedSquare);
      if (row < 0 || col < 0 || !isOwnPiece(board[row][col], playerColor)) {
        setSelectedSquare(null);
      }
    }
  }, [reviewMode, canPremove, isMyTurn, selectedSquare, board, playerColor, selectableColor]);

  // Auto-execute queued premove as soon as it becomes the player's turn
  useEffect(() => {
    if (reviewMode || !isMyTurn || !canPremove || !premove) return;

    const queued = premove;
    setPremove(null);
    setSelectedSquare(null);

    try {
      const testChess = new Chess(position);
      const legalMove = testChess.move({
        from: queued.from,
        to: queued.to,
        promotion: 'q'
      });

      if (legalMove) {
        onMove(queued.from, queued.to);
      }
    } catch {
      // Premove became illegal after opponent's move; discard silently
    }
  }, [reviewMode, isMyTurn, canPremove, position, premove, onMove]);

  // Calculate predicted/possible target squares for the selected piece
  const possibleMoves = useMemo(() => {
    if (!selectedSquare) return new Set();

    if (effectiveIsMyTurn) {
      try {
        const chess = new Chess(position);
        const moves = chess.moves({ square: selectedSquare, verbose: true });
        return new Set(moves.map((m) => m.to));
      } catch {
        return new Set();
      }
    }

    if (canPremove) {
      return getPremoveTargets(position, board, selectedSquare, playerColor);
    }

    return new Set();
  }, [selectedSquare, position, board, effectiveIsMyTurn, canPremove, playerColor]);

  const handleSquareClick = (row, col) => {
    if (!effectiveIsMyTurn && !canPremove) {
      return;
    }

    const square = getSquareNotation(row, col);
    const piece = board[row][col];
    const clickedOwnPiece = isOwnPiece(piece, selectableColor);

    // Clicking with no piece selected
    if (!selectedSquare) {
      // Clicking queued premove cancels it when not selecting another piece
      if (!effectiveIsMyTurn && premove && (square === premove.from || square === premove.to) && !clickedOwnPiece) {
        setPremove(null);
        return;
      }

      if (clickedOwnPiece) {
        if (!effectiveIsMyTurn && premove && square === premove.from) {
          setPremove(null);
          return;
        }
        setSelectedSquare(square);
      }
      return;
    }

    // Clicking same square deselects
    if (selectedSquare === square) {
      setSelectedSquare(null);
      return;
    }

    // Clicking another own piece switches selection
    if (clickedOwnPiece) {
      setSelectedSquare(square);
      return;
    }

    if (effectiveIsMyTurn) {
      if (possibleMoves.has(square)) {
        onMove(selectedSquare, square);
      }
      setSelectedSquare(null);
      return;
    }

    // Premove mode (!effectiveIsMyTurn && canPremove)
    if (possibleMoves.has(square)) {
      setPremove({ from: selectedSquare, to: square });
    }
    setSelectedSquare(null);
  };

  const handleContextMenu = (e) => {
    e.preventDefault();
    setSelectedSquare(null);
    if (premove) {
      setPremove(null);
    }
  };

  const isLightSquare = (row, col) => (row + col) % 2 === 0;

  // Flip board if playing as black
  const displayBoard = playerColor === 'black'
    ? [...board].reverse().map((row) => [...row].reverse())
    : board;

  return (
    <div className="chess-board-container flex-col gap-3" onContextMenu={handleContextMenu}>
      <div className="chess-board">
        {displayBoard.map((row, rowIndex) => (
          <div key={rowIndex} className="board-row">
            {row.map((piece, colIndex) => {
              const actualRow = playerColor === 'black' ? 7 - rowIndex : rowIndex;
              const actualCol = playerColor === 'black' ? 7 - colIndex : colIndex;
              const square = getSquareNotation(actualRow, actualCol);
              const light = isLightSquare(actualRow, actualCol);
              const selected = square === selectedSquare;
              const isTarget = possibleMoves.has(square);
              const isPremoveSquare = premove && (square === premove.from || square === premove.to);
              const isLastMoveFrom = lastMove?.from === square;
              const isLastMoveTo = lastMove?.to === square;
              const isSuggestedFrom = suggestedMove?.from === square;
              const isSuggestedTo = suggestedMove?.to === square;
              const isDisabled = !effectiveIsMyTurn && !canPremove;

              return (
                <div
                  key={colIndex}
                  className={`square ${light ? 'light' : 'dark'} ${
                    isLastMoveFrom ? 'last-move-from' : ''
                  } ${isLastMoveTo ? 'last-move-to' : ''} ${
                    isSuggestedFrom ? 'suggested-from' : ''
                  } ${isSuggestedTo ? 'suggested-to' : ''} ${
                    selected ? 'selected' : ''
                  } ${isPremoveSquare ? 'premove-square' : ''} ${
                    isDisabled ? 'disabled' : canPremove && !effectiveIsMyTurn ? 'can-premove' : ''
                  }`}
                  onClick={() => handleSquareClick(actualRow, actualCol)}
                >
                  {piece && (
                    <span className={`piece ${piece === piece.toUpperCase() ? 'white-piece' : 'black-piece'}`}>
                      {PIECE_SYMBOLS[piece]}
                    </span>
                  )}

                  {isTarget && !piece && (
                    <span className={`move-dot ${!effectiveIsMyTurn ? 'premove-dot' : ''}`} />
                  )}

                  {isTarget && piece && (
                    <span className={`capture-ring ${!effectiveIsMyTurn ? 'premove-ring' : ''}`} />
                  )}

                  {/* Coordinates */}
                  {colIndex === 0 && (
                    <span className="rank-label">
                      {8 - actualRow}
                    </span>
                  )}
                  {rowIndex === 7 && (
                    <span className="file-label">
                      {String.fromCharCode(97 + actualCol)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {premove && (
        <div className="flex items-center gap-2 text-xs px-3 py-1.5 rounded-full bg-indigo-500/15 border border-indigo-500/40 text-indigo-300">
          <span>
            Premove queued: <strong>{premove.from} → {premove.to}</strong>
          </span>
          <button
            type="button"
            onClick={() => setPremove(null)}
            className="underline hover:text-white transition-colors"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
};

export default ChessBoard;
