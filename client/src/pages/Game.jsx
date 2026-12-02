// client/src/pages/Game.jsx - FIXED VERSION

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Chess } from 'chess.js';
import { gameAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import socketService from '../services/socketService';
import ChessBoard from '../components/ChessBoard/ChessBoard';
import EvalBar from '../components/ChessBoard/EvalBar';
import ChatPanel from '../components/game/ChatPanel';
import ConfirmModal from '../components/common/ConfirmModal';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import {
  Trophy,
  Clock,
  Target,
  Flag,
  Bot,
  User,
  AlertCircle,
  AlertTriangle,
  XCircle,
  Loader2,
  Wifi,
  WifiOff,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Sparkles,
  GitBranch,
  RotateCcw,
  Trash2,
  Play
} from 'lucide-react';

// ============================================
// 🎯 ENHANCED GAME OVER MODAL
// ============================================
const GameOverModal = ({ show, winner, reason, onClose, onDismiss, gameStats }) => {
  if (!show) return null;

  const getModalStyle = () => {
    if (winner === 'You') {
      return {
        emoji: '🏆',
        title: 'Victory!',
        bgColor: 'bg-gradient-to-br from-yellow-500/20 to-green-500/20',
        borderColor: 'border-yellow-500',
        textColor: 'text-yellow-500',
        accentColor: 'bg-yellow-500 hover:bg-yellow-600'
      };
    } else if (winner === 'Draw') {
      return {
        emoji: '🤝',
        title: 'Draw!',
        bgColor: 'bg-gradient-to-br from-blue-500/20 to-purple-500/20',
        borderColor: 'border-blue-500',
        textColor: 'text-blue-500',
        accentColor: 'bg-blue-500 hover:bg-blue-600'
      };
    } else {
      return {
        emoji: '💔',
        title: 'Defeat',
        bgColor: 'bg-gradient-to-br from-red-500/20 to-pink-500/20',
        borderColor: 'border-red-500',
        textColor: 'text-red-500',
        accentColor: 'bg-red-500 hover:bg-red-600'
      };
    }
  };

  const style = getModalStyle();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm animate-in fade-in duration-300">
      <div className={`max-w-md w-full mx-4 rounded-xl border-2 ${style.borderColor} ${style.bgColor} shadow-2xl`}>
        {/* Header */}
        <div className="p-6 border-b border-white/10">
          <div className="text-center">
            <div className="mb-4 text-6xl animate-bounce">{style.emoji}</div>
            <h2 className={`text-4xl font-bold ${style.textColor}`}>
              {style.title}
            </h2>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          <div className="text-center space-y-2">
            <p className="text-xl font-semibold text-white">
              {winner === 'Draw' ? 'Game ended in a draw' : `${winner} wins!`}
            </p>
            <p className="text-sm text-gray-300">
              {reason}
            </p>
          </div>

          {/* 🆕 Game Stats (Optional) */}
          {gameStats && (
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-white/5 rounded-lg p-3 border border-white/10 text-center">
                <div className="text-2xl font-bold text-white">{gameStats.moves || 0}</div>
                <div className="text-xs text-gray-400">Moves</div>
              </div>
              <div className="bg-white/5 rounded-lg p-3 border border-white/10 text-center">
                <div className="text-2xl font-bold text-white">{gameStats.duration || '--'}</div>
                <div className="text-xs text-gray-400">Duration</div>
              </div>
            </div>
          )}

          {/* Info Box */}
          <div className="bg-white/5 rounded-lg p-3 border border-white/10">
            <p className="text-xs text-gray-400 text-center">
              💡 You can review the game board or return to the home page
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="p-6 pt-0 space-y-3">
          {/* Primary Button - Return Home */}
          <button
            onClick={onClose}
            className={`w-full ${style.accentColor} text-white font-semibold py-3 px-4 rounded-lg transition-all duration-200 hover:scale-105 active:scale-95 shadow-lg`}
          >
            🏠 Return to Home
          </button>

          {/* Secondary Button - Dismiss (View Game) */}
          <button
            onClick={onDismiss}
            className="w-full bg-white/10 hover:bg-white/20 text-white font-medium py-3 px-4 rounded-lg border border-white/20 transition-all duration-200 hover:scale-105 active:scale-95"
          >
            👁️ Dismiss & Review Game
          </button>
        </div>

        {/* Footer Hint */}
        <div className="px-6 pb-4 text-center">
          <p className="text-xs text-gray-500">
            Press <kbd className="px-2 py-1 rounded bg-white/10">ESC</kbd> to dismiss
          </p>
        </div>
      </div>
    </div>
  );
};

// ============================================
// 🛠️ UTILITY FUNCTIONS
// ============================================
/**
 * Format game duration in human-readable format
 * @param {Date|string} startedAt - Game start time
 * @param {Date|string} endedAt - Game end time
 * @returns {string} - Formatted duration (e.g., "5m 32s")
 */
const formatDuration = (startedAt, endedAt) => {
  if (!startedAt || !endedAt) return '--';
  
  const start = new Date(startedAt);
  const end = new Date(endedAt);
  const diffMs = end - start;
  
  if (diffMs < 0) return '--';
  
  const diffSeconds = Math.floor(diffMs / 1000);
  const minutes = Math.floor(diffSeconds / 60);
  const seconds = diffSeconds % 60;
  
  if (minutes === 0) {
    return `${seconds}s`;
  } else if (minutes < 60) {
    return `${minutes}m ${seconds}s`;
  } else {
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return `${hours}h ${remainingMinutes}m`;
  }
};

/**
 * Get game statistics for modal display
 * @param {Object} game - Game object
 * @returns {Object} - Stats object
 */
const getGameStats = (game) => {
  if (!game) return null;
  
  return {
    moves: game.moves?.length || 0,
    duration: formatDuration(game.startedAt, game.endedAt)
  };
};

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const buildMainLineSnapshots = (moves) => {
  const snapshots = [{ fen: START_FEN, move: null, san: null }];
  if (!Array.isArray(moves) || moves.length === 0) return snapshots;
  try {
    const replay = new Chess();
    for (const san of moves) {
      const m = replay.move(san);
      if (!m) break;
      snapshots.push({
        fen: replay.fen(),
        move: { from: m.from, to: m.to },
        san: m.san
      });
    }
  } catch {
    // Keep snapshots built so far
  }
  return snapshots;
};

const getLastMoveFromMoves = (moves) => {
  const snapshots = buildMainLineSnapshots(moves);
  return snapshots[snapshots.length - 1]?.move || null;
};

const Game = () => { 
  const { gameId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [game, setGame] = useState(null);
  const [chess] = useState(new Chess());
  const [position, setPosition] = useState('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  const [lastMove, setLastMove] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [botThinking, setBotThinking] = useState(false);
  const [timeoutWarning, setTimeoutWarning] = useState(null);
  const [remainingTime, setRemainingTime] = useState(null);
  const [isResigning, setIsResigning] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null); // 'resign' | 'abort' | null
  
  // ✅ CENTRALIZED GAME OVER STATE
  const [gameOverModal, setGameOverModal] = useState({
    show: false,
    winner: '',
    reason: ''
  });

  const [hasReviewedGame, setHasReviewedGame] = useState(false);
  const hasReviewedRef = useRef(false);
  const [reviewPly, setReviewPly] = useState(0);
  const [branchOriginPly, setBranchOriginPly] = useState(null);
  const [branchSnapshots, setBranchSnapshots] = useState([]);
  const [branchPly, setBranchPly] = useState(-1);
  const [analysis, setAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState(null);
  const gameRef = useRef(null);
  const latestReviewFenRef = useRef(null);

  const isReviewMode = Boolean(game && game.status !== 'active');
  const mainLineSnapshots = useMemo(() => buildMainLineSnapshots(game?.moves), [game?.moves]);

  useEffect(() => {
    gameRef.current = game;
  }, [game]);

  // Keep reviewPly synced to end of game when entering review mode
  useEffect(() => {
    if (game && game.status !== 'active') {
      setReviewPly(mainLineSnapshots.length - 1);
      setBranchOriginPly(null);
      setBranchSnapshots([]);
      setBranchPly(-1);
      setAnalysis(null);
      setAnalysisError(null);
    }
  }, [game, mainLineSnapshots.length]);

  const isInBranch = branchOriginPly !== null;

  const activeReviewSnapshot = useMemo(() => {
    if (!isReviewMode) return null;
    if (isInBranch && branchPly >= 0 && branchSnapshots[branchPly]) {
      return branchSnapshots[branchPly];
    }
    const safePly = Math.max(0, Math.min(mainLineSnapshots.length - 1, reviewPly));
    return mainLineSnapshots[safePly] || { fen: START_FEN, move: null, san: null };
  }, [isReviewMode, isInBranch, branchPly, branchSnapshots, mainLineSnapshots, reviewPly]);

  const displayedPosition = isReviewMode && activeReviewSnapshot ? activeReviewSnapshot.fen : position;
  const displayedLastMove = isReviewMode && activeReviewSnapshot ? activeReviewSnapshot.move : lastMove;

  const goToMainPly = useCallback((targetPly) => {
    const clamped = Math.max(0, Math.min(mainLineSnapshots.length - 1, targetPly));
    setBranchOriginPly(null);
    setBranchSnapshots([]);
    setBranchPly(-1);
    setReviewPly(clamped);
    setAnalysis(null);
    setAnalysisError(null);
  }, [mainLineSnapshots.length]);

  const handleReviewStepBack = useCallback(() => {
    if (!isReviewMode) return;
    setAnalysis(null);
    setAnalysisError(null);
    if (isInBranch) {
      if (branchPly > 0) {
        setBranchPly(branchPly - 1);
      } else {
        setBranchPly(-1);
        setReviewPly(branchOriginPly);
      }
      return;
    }
    setReviewPly((prev) => Math.max(0, prev - 1));
  }, [isReviewMode, isInBranch, branchPly, branchOriginPly]);

  const handleReviewStepForward = useCallback(() => {
    if (!isReviewMode) return;
    setAnalysis(null);
    setAnalysisError(null);
    if (isInBranch) {
      if (branchPly < branchSnapshots.length - 1) {
        setBranchPly(branchPly + 1);
      }
      return;
    }
    setReviewPly((prev) => Math.min(mainLineSnapshots.length - 1, prev + 1));
  }, [isReviewMode, isInBranch, branchPly, branchSnapshots.length, mainLineSnapshots.length]);

  const handleDeleteBranchAndReturn = useCallback(() => {
    if (!isInBranch) return;
    const origin = branchOriginPly;
    setBranchOriginPly(null);
    setBranchSnapshots([]);
    setBranchPly(-1);
    setReviewPly(origin);
    setAnalysis(null);
    setAnalysisError(null);
  }, [isInBranch, branchOriginPly]);

  const handleReviewMove = useCallback((from, to, promotion = 'q') => {
    if (!isReviewMode || !activeReviewSnapshot) return;

    try {
      const reviewChess = new Chess(activeReviewSnapshot.fen);
      const played = reviewChess.move({ from, to, promotion });
      if (!played) return;

      const nextSnap = {
        fen: reviewChess.fen(),
        move: { from: played.from, to: played.to },
        san: played.san
      };

      if (!isInBranch) {
        setBranchOriginPly(reviewPly);
        setBranchSnapshots([nextSnap]);
        setBranchPly(0);
      } else {
        const nextBranch = [...branchSnapshots.slice(0, branchPly + 1), nextSnap];
        setBranchSnapshots(nextBranch);
        setBranchPly(nextBranch.length - 1);
      }

      setAnalysis(null);
      setAnalysisError(null);
    } catch (err) {
      console.error('Review move failed:', err);
    }
  }, [isReviewMode, activeReviewSnapshot, isInBranch, reviewPly, branchSnapshots, branchPly]);

  const handleAnalyzePosition = async () => {
    if (!isReviewMode || !activeReviewSnapshot) return;
    const targetFen = activeReviewSnapshot.fen;
    latestReviewFenRef.current = targetFen;
    try {
      setAnalyzing(true);
      setAnalysisError(null);
      const response = await gameAPI.analyzePosition(gameId, targetFen);
      if (latestReviewFenRef.current === targetFen) {
        setAnalysis(response.data.analysis);
      }
    } catch (err) {
      if (latestReviewFenRef.current === targetFen) {
        setAnalysisError(err.response?.data?.message || 'Could not analyze this position.');
      }
    } finally {
      if (latestReviewFenRef.current === targetFen) {
        setAnalyzing(false);
      }
    }
  };

  // Auto-update eval bar & best move smoothly when pausing on a move in Review Mode
  useEffect(() => {
    if (!isReviewMode || !activeReviewSnapshot?.fen) return;
    const targetFen = activeReviewSnapshot.fen;
    latestReviewFenRef.current = targetFen;

    const timer = setTimeout(async () => {
      try {
        setAnalyzing(true);
        const response = await gameAPI.analyzePosition(gameId, targetFen);
        if (latestReviewFenRef.current === targetFen) {
          setAnalysis(response.data.analysis);
          setAnalysisError(null);
        }
      } catch {
        // Silent background eval failure; manual button still reports errors
      } finally {
        if (latestReviewFenRef.current === targetFen) {
          setAnalyzing(false);
        }
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [isReviewMode, activeReviewSnapshot?.fen, gameId]);

  // Keyboard arrow navigation during post-game review
  useEffect(() => {
    if (!isReviewMode) return;
    const onKey = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleReviewStepBack();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleReviewStepForward();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isReviewMode, handleReviewStepBack, handleReviewStepForward]);

  // ============================================
  // 🆕 HANDLE DISMISS - Hide modal but stay on page
  // ============================================
  const handleDismissModal = () => {
    setGameOverModal({
      show: false,
      winner: '',
      reason: ''
    });
    hasReviewedRef.current = true;
    setHasReviewedGame(true);
  };

  // ============================================
  // ✅ HANDLE CLOSE - Navigate to home
  // ============================================
  const handleCloseModal = () => {
    navigate('/');
  };

  // ALSO PREVENT BROWSER BACK BUTTON
  useEffect(() => {
    if (game?.status === 'completed' && !hasReviewedGame) {
      const handleBeforeUnload = (e) => {
        e.preventDefault();
        e.returnValue = ''; // Chrome requires returnValue to be set
      };

      window.addEventListener('beforeunload', handleBeforeUnload);
      return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }
  }, [game?.status, hasReviewedGame]);

  // ============================================
  // 🆕 KEYBOARD SHORTCUT - ESC to dismiss
  // ============================================
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && gameOverModal.show) {
        handleDismissModal();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [gameOverModal.show]);

  // ============================================
  // 🎯 UNIFIED GAME OVER HANDLER
  // ============================================
  const showGameOverModal = (winner, reason) => {
    console.log('🏁 Showing Game Over Modal:', { winner, reason });
    
    // Force modal to show with a small delay to ensure state updates
    setTimeout(() => {
      setGameOverModal({
        show: true,
        winner,
        reason
      });
    }, 100);
  };

  // Socket initialization
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      navigate('/login');
      return;
    }

    try {
      if (!socketService.isConnected()) {
        socketService.connect(token);
      }

      const socket = socketService.getSocket();
      if (socket) {
        setSocketConnected(socket.connected);
        
        socket.on('connect', () => {
          setSocketConnected(true);
        });
        
        socket.on('disconnect', () => {
          setSocketConnected(false);
        });
      }
    } catch (err) {
      console.error('Socket initialization failed:', err);
    }

    return () => {
      const socket = socketService.getSocket();
      if (socket) {
        socket.off('connect');
        socket.off('disconnect');
      }
    };
  }, [navigate]);

  // Load game on mount / gameId change
  useEffect(() => {
    if (gameId) {
      hasReviewedRef.current = false;
      setHasReviewedGame(false);
      fetchGame();
    }
  }, [gameId]);

  // Polling fallback when socket is disconnected in human games
  useEffect(() => {
    if (!gameId || !game || game.isBot || game.status !== 'active') return;

    const pollInterval = setInterval(() => {
      if (!socketConnected) {
        fetchGame();
      }
    }, 5000);

    return () => clearInterval(pollInterval);
  }, [gameId, socketConnected, game?.isBot, game?.status]);

  // Join socket room and manage listeners
  useEffect(() => {
    if (!gameId || !socketConnected) return;

    const socket = socketService.getSocket();
    if (!socket) return;

    const getCurrentColor = () => {
      const currentGame = gameRef.current;
      if (!currentGame || !user) return 'white';
      return currentGame.players.white?._id === user.id ? 'white' : 'black';
    };

    try {
      socketService.joinGame(gameId);

      socketService.onMoveMade(({ playerId }) => {
        if (playerId !== user.id) {
          fetchGame();
          setTimeoutWarning(null);
          setRemainingTime(null);
        }
      });

      socketService.onGameState((gameData) => {
        setGame(gameData);
        chess.load(gameData.fen);
        setPosition(gameData.fen);
        setLastMove(getLastMoveFromMoves(gameData.moves));
      });

      socket.on('game:timeout', (data) => {
        console.log('⏰ Game timed out:', data);
        setGame(prev => prev ? {
          ...prev,
          status: data.game?.status || 'completed',
          result: data.game?.result || (data.winner === 'Draw' ? '1/2-1/2' : prev.result),
          winner: data.game?.winner ?? null,
          abandonedBy: data.abandonedPlayer || prev.abandonedBy,
          endedAt: data.game?.endedAt || new Date().toISOString()
        } : prev);

        setTimeoutWarning(null);
        setRemainingTime(null);
        setConfirmAction(null);

        if (data.winner === 'Draw') {
          showGameOverModal('Draw', data.message);
          return;
        }

        const currentGame = gameRef.current;
        const myColor = getCurrentColor();
        let winner;

        if (data.winner === myColor) {
          winner = 'You';
        } else if (currentGame?.isBot) {
          winner = 'Stockfish';
        } else {
          winner = data.winner === 'white'
            ? currentGame?.players?.white?.username
            : currentGame?.players?.black?.username;
        }

        showGameOverModal(winner, data.message);
      });

      socket.on('game:aborted', (data) => {
        if (data?.abortedBy === user.username) {
          return;
        }

        setGame(prev => prev ? {
          ...prev,
          status: data?.game?.status || 'abandoned',
          result: data?.game?.result || 'aborted',
          endedAt: data?.game?.endedAt || new Date().toISOString()
        } : prev);

        setTimeoutWarning(null);
        setRemainingTime(null);
        setConfirmAction(null);
        showGameOverModal('Draw', data?.message || 'Game aborted (no rating change).');
      });

      socket.on('game:player-resigned', (data) => {
        console.log('🏳️ Player resigned:', data);
        const myColor = getCurrentColor();

        if (data.resignedPlayer === myColor) {
          return;
        }

        setGame(prev => ({
          ...prev,
          status: 'completed',
          result: data.game.result,
          winner: data.game.winner,
          endedAt: data.game.endedAt
        }));

        setTimeoutWarning(null);
        setRemainingTime(null);
        setConfirmAction(null);

        showGameOverModal(
          'You',
          `${data.resignedUsername} resigned. You win!`
        );

        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('Game Over!', {
            body: `${data.resignedUsername} resigned. You win!`,
            icon: '/chess-pawn.svg'
          });
        }
      });

      socket.on('game:timeout-warning', (data) => {
        const myColor = getCurrentColor();
        if (data.currentPlayer === myColor) {
          setTimeoutWarning(data.message);
          setRemainingTime(data.remainingTime);

          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('⚠️ Your turn!', {
              body: `You have ${Math.ceil(data.remainingTime / 1000)} seconds to move!`,
              icon: '/chess-pawn.svg'
            });
          }
        }
      });

      socket.on('game:timeout-warning-cleared', () => {
        setTimeoutWarning(null);
        setRemainingTime(null);
      });

      socket.on('game:force-ended', (data) => {
        setGame(prev => prev ? {
          ...prev,
          status: 'abandoned',
          result: 'aborted',
          endedAt: data?.endedAt || new Date().toISOString()
        } : prev);
        setTimeoutWarning(null);
        setRemainingTime(null);
        setConfirmAction(null);
        showGameOverModal('Draw', data?.message || 'Game ended by administrator.');
      });
    } catch (err) {
      console.error('Failed to setup socket listeners:', err);
    }

    return () => {
      try {
        socketService.leaveGame(gameId);
      } catch (err) {
        console.error('Failed to leave socket room:', err);
      }
      socket.off('game:move-made');
      socket.off('game:state');
      socket.off('game:timeout-warning');
      socket.off('game:timeout');
      socket.off('game:aborted');
      socket.off('game:timeout-warning-cleared');
      socket.off('game:player-resigned');
      socket.off('game:force-ended');
    };
  }, [gameId, socketConnected, user?.id]);

  // Countdown timer
  useEffect(() => {
    if (remainingTime && timeoutWarning) {
      const interval = setInterval(() => {
        setRemainingTime(prev => {
          if (prev <= 1000) {
            clearInterval(interval);
            return 0;
          }
          return prev - 1000;
        });
      }, 1000);

      return () => clearInterval(interval);
    }
  }, [timeoutWarning, remainingTime]);

  const fetchGame = async () => {
    try {
      setError(null);
      const response = await gameAPI.getGame(gameId);
      const gameData = response.data.game;

      setGame(gameData);
      chess.load(gameData.fen);
      setPosition(gameData.fen);
      setLastMove(getLastMoveFromMoves(gameData.moves));
      setLoading(false);

      // ✅ CHECK IF GAME IS ALREADY OVER WHEN LOADING
      if (gameData.status === 'completed' && !hasReviewedRef.current) {
        setTimeout(() => {
          determineWinnerAndShowModal(gameData);
        }, 500);
      }
    } catch (error) {
      console.error('❌ Error fetching game:', error);
      setError(error.response?.data?.message || 'Failed to load game');
      setLoading(false);
      
      if (error.response?.status === 404) {
        setTimeout(() => navigate('/'), 2000);
      }
    }
  };

  // ✅ NEW: Helper to determine winner from completed game
  const determineWinnerAndShowModal = (gameData) => {
    let winner = 'Unknown';
    let reason = 'Game ended';

    if (gameData.result === '1/2-1/2') {
      winner = 'Draw';
      reason = 'Game ended in a draw';
    } else if (gameData.winner) {
      const winnerId = gameData.winner._id || gameData.winner;
      
      if (winnerId.toString() === user.id) {
        winner = 'You';
      } else if (gameData.isBot) {
        winner = 'Stockfish';
      } else {
        if (gameData.players.white?._id?.toString() === winnerId.toString()) {
          winner = gameData.players.white.username;
        } else if (gameData.players.black?._id?.toString() === winnerId.toString()) {
          winner = gameData.players.black.username;
        }
      }

      if (gameData.abandonedBy) {
        reason = `${gameData.abandonedBy.toUpperCase()} ran out of time!`;
      } else {
        reason = 'Checkmate! Game over.';
      }
    } else if (gameData.isBot) {
      winner = 'Stockfish';
      reason = 'Stockfish won the game.';
    }

    showGameOverModal(winner, reason);
  };

  const isMyTurn = () => {
    if (!game || !user) return false;

    if (game.isBot) {
      const myColor = game.players.white?._id === user.id ? 'white' : 'black';
      return game.currentTurn === myColor && game.status === 'active';
    }

    const myColor = game.players.white._id === user.id ? 'white' : 'black';
    return game.currentTurn === myColor && game.status === 'active';
  };

  const getPlayerColor = () => {
    if (!game || !user) return 'white';
    if (game.isBot) {
      return game.players.white?._id === user.id ? 'white' : 'black';
    }
    return game.players.white._id === user.id ? 'white' : 'black';
  };

  // ============================================
  // 🎯 HANDLE MOVE - WITH MODAL INTEGRATION
  // ============================================
  const handleMove = async (from, to) => {
    if (!game || game.status !== 'active' || botThinking) {
      return;
    }

    const move = { from, to, promotion: 'q' };
    
    const testChess = new Chess(position);
    const myTurnChar = getPlayerColor() === 'white' ? 'w' : 'b';
    if (testChess.turn() !== myTurnChar) {
      return;
    }

    const testMove = testChess.move(move);
    
    if (!testMove) {
      console.error('❌ Invalid move locally:', move);
      return;
    }

    // Optimistic board update so the player can immediately queue a premove while Stockfish/opponent moves
    setPosition(testChess.fen());
    setLastMove({ from, to });

    try {
      if (game.isBot) {
        setBotThinking(true);
      }

      let response;
      if (game.isBot) {
        response = await gameAPI.makeBotMove(gameId, move);
      } else {
        response = await gameAPI.makeMove(gameId, move);
        
        if (socketConnected) {
          socketService.notifyMove(gameId, move);
        }
      }
      
      const newGame = response.data.game;
      setGame(newGame);
      chess.load(newGame.fen);
      setPosition(newGame.fen);

      if (response.data.botMove) {
        setLastMove({ from: response.data.botMove.from, to: response.data.botMove.to });
      } else if (response.data.moveResult) {
        setLastMove({ from: response.data.moveResult.from, to: response.data.moveResult.to });
      } else {
        setLastMove(getLastMoveFromMoves(newGame.moves));
      }

      // ✅ CHECKMATE - USE MODAL
      if (response.data.gameStatus.isCheckmate) {
        console.log('🎯 Checkmate detected, showing modal...');
        
        let winnerName = 'Unknown';
        
        if (game.isBot) {
          const myColor = getPlayerColor();
          const winnerColor = newGame.currentTurn === 'white' ? 'black' : 'white';
          winnerName = myColor === winnerColor ? 'You' : 'Stockfish';
        } else {
          const winnerId = newGame.winner?._id || newGame.winner;
          
          if (winnerId) {
            if (winnerId.toString() === user.id) {
              winnerName = 'You';
            } else {
              if (newGame.players.white?._id?.toString() === winnerId.toString()) {
                winnerName = newGame.players.white.username;
              } else if (newGame.players.black?._id?.toString() === winnerId.toString()) {
                winnerName = newGame.players.black.username;
              }
            }
          }
        }
        
        // ✅ IMMEDIATE MODAL DISPLAY
        showGameOverModal(winnerName, 'Checkmate! Game over.');
      } 
      // ✅ DRAW - USE MODAL
      else if (response.data.gameStatus.isDraw) {
        console.log('🤝 Draw detected, showing modal...');
        
        let drawReason = 'Stalemate';
        if (chess.isInsufficientMaterial()) drawReason = 'Insufficient material';
        if (chess.isThreefoldRepetition()) drawReason = 'Threefold repetition';
        
        showGameOverModal('Draw', drawReason);
      }
    } catch (error) {
      console.error('❌ Error making move:', error);
      setActionError(error.response?.data?.message || 'Invalid move');
      setTimeout(() => setActionError(null), 4000);
      fetchGame();
    } finally {
      setBotThinking(false);
    }
  };

  // ============================================
  // 🎯 RESIGN - FIXED VERSION
  // ============================================
  const handleResign = () => {
    setConfirmAction('resign');
  };

  const executeResign = async () => {
    setConfirmAction(null);
    setIsResigning(true);
    
    try {
      console.log('📤 Sending resign request...');
      
      const socket = socketService.getSocket();
      const socketId = socket?.id || null;
      
      const response = await gameAPI.resignGame(gameId, socketId);
      console.log('✅ Resign response:', response.data);
      
      // Update local game state
      const updatedGame = response.data.game;
      setGame(updatedGame);
      
      // ============================================
      // 🆕 SAFE WINNER DETERMINATION
      // ============================================
      let winnerName = 'Opponent'; // Safe fallback
      
      if (updatedGame.isBot) {
        winnerName = 'Stockfish';
      } else {
        const myColor = getPlayerColor();
        
        // ✅ Safely extract opponent's username with fallback
        const opponentPlayer = myColor === 'white' 
          ? updatedGame.players?.black 
          : updatedGame.players?.white;
        
        winnerName = opponentPlayer?.username || 'Your Opponent';
        
        // 🐛 Debug log to catch undefined cases
        if (!opponentPlayer?.username) {
          console.warn('⚠️ Opponent username not found:', {
            myColor,
            players: updatedGame.players,
            opponentPlayer
          });
        }
      }
      
      console.log('🏆 Winner:', winnerName);
      
      // ✅ Show modal with correct winner
      showGameOverModal(
        winnerName,
        'You resigned from the game.'
      );
      
    } catch (error) {
      console.error('❌ Error resigning:', error);
      setActionError(error.response?.data?.message || 'Failed to resign. Please try again.');
      setTimeout(() => setActionError(null), 4000);
      fetchGame();
    } finally {
      setIsResigning(false);
    }
  };

  // ============================================
  // 🎯 ABORT - FIXED VERSION
  // ============================================
  const handleAbort = () => {
    setConfirmAction('abort');
  };

  const executeAbort = async () => {
    setConfirmAction(null);
    try {
      console.log('📤 Sending abort request...');
      const response = await gameAPI.abortGame(gameId);
      console.log('✅ Abort response:', response.data);
      
      // Update local game state
      const updatedGame = response.data.game;
      setGame(updatedGame);
      
      // ✅ SHOW MODAL
      console.log('❌ Showing abort modal...');
      showGameOverModal('Draw', 'Game aborted (no rating change).');
      
    } catch (error) {
      console.error('❌ Error aborting:', error);
      setActionError(error.response?.data?.message || 'Cannot abort game');
      setTimeout(() => setActionError(null), 4000);
      fetchGame();
    }
  };

  // Error state
  if (error && !gameOverModal.show) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <Card className="max-w-md">
          <CardContent className="pt-6 text-center space-y-4">
            <AlertCircle className="h-16 w-16 mx-auto text-red-500" />
            <div>
              <h2 className="text-2xl font-bold mb-2">Error Loading Game</h2>
              <p className="text-[hsl(var(--color-muted-foreground))]">{error}</p>
            </div>
            <Button onClick={() => navigate('/')} className="w-full">
              Return to Home
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Loading state
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 mx-auto border-[hsl(var(--color-primary))]"></div>
          <p className="mt-4 text-[hsl(var(--color-muted-foreground))]">Loading game...</p>
        </div>
      </div>
    );
  }

  const myColor = getPlayerColor();
  const boardTurn = displayedPosition.split(' ')[1] === 'w' ? 'white' : 'black';
  const myTurn = isMyTurn() && boardTurn === myColor;
  const canAbort = game.moves.length < 2;

  return (
    <div className="min-h-screen py-8 px-4 text-[hsl(var(--color-foreground))] bg-[hsl(var(--color-background))]">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Action Error Toast Banner */}
        {actionError && (
          <div className="bg-red-500/10 border border-red-500/40 rounded-lg p-3 flex items-center justify-between gap-3 text-sm text-red-400">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{actionError}</span>
            </div>
            <button onClick={() => setActionError(null)} className="text-xs underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Timeout Warning Banner */}
        {timeoutWarning && remainingTime > 0 && (
          <div className="bg-red-500/10 border-2 border-red-500 rounded-lg p-4 animate-pulse">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-6 w-6 text-red-500" />
              <div className="flex-1">
                <p className="text-red-500 font-bold text-lg">
                  ⏰ TIME WARNING!
                </p>
                <p className="text-red-400 text-sm">
                  You have {Math.ceil(remainingTime / 1000)} seconds to make a move!
                </p>
              </div>
              <div className="text-3xl font-bold text-red-500 tabular-nums">
                {Math.ceil(remainingTime / 1000)}s
              </div>
            </div>
          </div>
        )}

        {/* Connection Status */}
        <div className="flex justify-between items-center flex-wrap gap-2">
          <div className="flex gap-2">
            <Badge variant={socketConnected ? 'default' : 'secondary'}>
              {socketConnected ? (
                <>
                  <Wifi className="mr-1 h-3 w-3" />
                  Real-time
                </>
              ) : (
                <>
                  <WifiOff className="mr-1 h-3 w-3" />
                  Polling
                </>
              )}
            </Badge>

            {game.isBot && (
              <Badge variant="outline">
                <Bot className="mr-1 h-3 w-3" />
                Bot Game
              </Badge>
            )}
          </div>

          {/* Turn Indicator */}
          {botThinking && (
            <Badge variant="outline" className="animate-pulse text-lg px-6 py-3">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Bot is thinking...
            </Badge>
          )}

          {!botThinking && game.status === 'active' && (
            <Badge
              variant={myTurn ? 'default' : 'secondary'}
              className="text-lg px-6 py-3"
            >
              {myTurn ? '🟢 YOUR TURN' : '🔴 OPPONENT\'S TURN'}
            </Badge>
          )}

          {game.status !== 'active' && (
            <Badge variant="secondary" className="text-lg px-6 py-3">
              🔍 Review &amp; Stockfish Analysis
            </Badge>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Chess Board */}
          <div className="lg:col-span-2 flex flex-col items-center gap-4">
            <Card className="p-6 w-full flex flex-col items-center">
              <div className="flex items-center justify-center gap-3">
                {isReviewMode && (
                  <EvalBar
                    analysis={analysis}
                    playerColor={myColor}
                    analyzing={analyzing}
                  />
                )}
                <ChessBoard
                  position={displayedPosition}
                  onMove={isReviewMode ? handleReviewMove : handleMove}
                  playerColor={myColor}
                  isMyTurn={isReviewMode ? true : (myTurn && !botThinking)}
                  canPremove={!isReviewMode && game.status === 'active'}
                  lastMove={displayedLastMove}
                  suggestedMove={isReviewMode && analysis?.bestMove ? { from: analysis.bestMove.from, to: analysis.bestMove.to } : null}
                  reviewMode={isReviewMode}
                />
              </div>

              {/* Post-Game Review Controls */}
              {isReviewMode && (
                <div className="w-full max-w-[640px] mt-4 space-y-3">
                  {/* Branch Alert */}
                  {isInBranch && (
                    <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/40 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-sm">
                        <GitBranch className="h-4 w-4 text-emerald-400 shrink-0" />
                        <span>
                          Analysis branch from <strong>Move #{branchOriginPly}</strong>
                          {branchSnapshots.length > 0 && (
                            <span className="ml-2 text-xs text-[hsl(var(--color-muted-foreground))]">
                              ({branchSnapshots.slice(0, branchPly + 1).map((b) => b.san).join(' → ') || 'at branch root'})
                            </span>
                          )}
                        </span>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleDeleteBranchAndReturn}
                        className="gap-1.5 border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Back to Move #{branchOriginPly} &amp; Delete Branch
                      </Button>
                    </div>
                  )}

                  {/* Stepper + Analyze Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-[hsl(var(--color-muted)/0.4)] border border-[hsl(var(--color-border))]">
                    <div className="flex items-center gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => goToMainPly(0)}
                        disabled={!isInBranch && reviewPly === 0}
                        title="Start of game"
                      >
                        <ChevronsLeft className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={handleReviewStepBack}
                        disabled={isInBranch ? branchPly < 0 : reviewPly === 0}
                        title="Previous move (Left Arrow)"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <span className="px-2 text-xs font-mono text-[hsl(var(--color-muted-foreground))]">
                        {isInBranch
                          ? `Branch ${branchPly + 1}/${branchSnapshots.length}`
                          : `Move ${reviewPly}/${mainLineSnapshots.length - 1}`}
                      </span>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={handleReviewStepForward}
                        disabled={isInBranch ? branchPly >= branchSnapshots.length - 1 : reviewPly >= mainLineSnapshots.length - 1}
                        title="Next move (Right Arrow)"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => goToMainPly(mainLineSnapshots.length - 1)}
                        disabled={!isInBranch && reviewPly === mainLineSnapshots.length - 1}
                        title="End of game"
                      >
                        <ChevronsRight className="h-4 w-4" />
                      </Button>
                    </div>

                    <div className="flex items-center gap-2">
                      {isInBranch && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={handleDeleteBranchAndReturn}
                          className="gap-1 text-xs"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reset Branch
                        </Button>
                      )}
                      <Button
                        size="sm"
                        onClick={handleAnalyzePosition}
                        disabled={analyzing}
                        className="gap-1.5"
                      >
                        {analyzing ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Analyzing...
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-4 w-4" />
                            Stockfish Best Move
                          </>
                        )}
                      </Button>
                    </div>
                  </div>

                  {/* Stockfish Analysis Result Card */}
                  {analysisError && (
                    <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/40 text-sm text-red-400">
                      {analysisError}
                    </div>
                  )}

                  {analysis && (
                    <div className="p-3.5 rounded-lg bg-[hsl(var(--color-card))] border border-emerald-500/40 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge className="font-mono text-xs bg-emerald-500/20 text-emerald-300 border-emerald-500/40">
                            Eval: {analysis.evalText}
                          </Badge>
                          {analysis.bestMove ? (
                            <span className="text-sm font-semibold">
                              Best Move:{' '}
                              <span className="text-emerald-400 font-mono">
                                {analysis.bestMove.san || `${analysis.bestMove.from}→${analysis.bestMove.to}`}
                              </span>
                            </span>
                          ) : (
                            <span className="text-sm text-[hsl(var(--color-muted-foreground))]">
                              Game is over in this position
                            </span>
                          )}
                          {analysis.depth > 0 && (
                            <span className="text-xs text-[hsl(var(--color-muted-foreground))]">
                              (depth {analysis.depth})
                            </span>
                          )}
                        </div>

                        {analysis.bestMove && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleReviewMove(
                              analysis.bestMove.from,
                              analysis.bestMove.to,
                              analysis.bestMove.promotion || 'q'
                            )}
                            className="gap-1.5 border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/20"
                          >
                            <Play className="h-3.5 w-3.5" />
                            Play Best Move
                          </Button>
                        )}
                      </div>

                      {analysis.pvSan?.length > 0 && (
                        <div className="text-xs text-[hsl(var(--color-muted-foreground))] font-mono">
                          Line: {analysis.pvSan.join(' ')}
                        </div>
                      )}
                    </div>
                  )}

                  <p className="text-xs text-center text-[hsl(var(--color-muted-foreground))]">
                    💡 Use arrows or click any move on the right to jump there, ask Stockfish for the best move, or play pieces on the board to explore a branch.
                  </p>
                </div>
              )}
            </Card>
          </div>

          {/* Sidebar */}
          <div className="space-y-4">
            {/* Players Card */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Trophy className="h-5 w-5" />
                  Players
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {/* White Player */}
                <div
                  className={`p-3 rounded-lg border-2 transition ${
                    game.currentTurn === 'white' && game.status === 'active' && !botThinking
                      ? 'border-green-500 bg-green-500/10'
                      : 'border-transparent bg-[hsl(var(--color-muted)/0.5)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {game.isBot && !game.players.white ? (
                        <Bot className="h-4 w-4" />
                      ) : (
                        <User className="h-4 w-4" />
                      )}
                      <div>
                        <div className="font-bold">
                          ⚪ {game.players.white?.username || 'Stockfish'}
                        </div>
                        <div className="text-sm text-[hsl(var(--color-muted-foreground))]">
                          ⭐ {game.players.white?.rating || 'AI'}
                        </div>
                      </div>
                    </div>
                    {game.currentTurn === 'white' && game.status === 'active' && !botThinking && (
                      <div className="text-green-500 text-2xl animate-pulse">●</div>
                    )}
                  </div>
                </div>

                {/* Black Player */}
                <div
                  className={`p-3 rounded-lg border-2 transition ${
                    game.currentTurn === 'black' && game.status === 'active' && !botThinking
                      ? 'border-green-500 bg-green-500/10'
                      : 'border-transparent bg-[hsl(var(--color-muted)/0.5)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {game.isBot && !game.players.black ? (
                        <Bot className="h-4 w-4" />
                      ) : (
                        <User className="h-4 w-4" />
                      )}
                      <div>
                        <div className="font-bold">
                          ⚫ {game.players.black?.username || 'Stockfish'}
                        </div>
                        <div className="text-sm text-[hsl(var(--color-muted-foreground))]">
                          ⭐ {game.players.black?.rating || 'AI'}
                        </div>
                      </div>
                    </div>
                    {game.currentTurn === 'black' && game.status === 'active' && !botThinking && (
                      <div className="text-green-500 text-2xl animate-pulse">●</div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Game Info */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Target className="h-5 w-5" />
                  Game Info
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <div className="text-sm text-[hsl(var(--color-muted-foreground))]">Status</div>
                  <div className="font-semibold capitalize">{game.status}</div>
                </div>
                <div>
                  <div className="text-sm text-[hsl(var(--color-muted-foreground))]">Moves</div>
                  <div className="font-semibold">{game.moves.length}</div>
                </div>
                <div>
                  <div className="text-sm text-[hsl(var(--color-muted-foreground))]">You Play</div>
                  <div className="font-semibold">{myColor === 'white' ? '⚪ White' : '⚫ Black'}</div>
                </div>
              </CardContent>
            </Card>

            {/* Action Buttons */}
            {game.status === 'active' && (
              <div className="space-y-2">
                {canAbort ? (
                  <Button onClick={handleAbort} variant="outline" className="w-full">
                    <XCircle className="mr-2 h-4 w-4" />
                    Abort Game
                  </Button>
                ) : (
                  <Button onClick={handleResign} disabled={isResigning} variant="destructive" className="w-full">
                    <Flag className="mr-2 h-4 w-4" />
                    {isResigning ? 'Resigning...' : 'Resign Game'}
                  </Button>
                )}
              </div>
            )}

            {/* Move History */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-5 w-5" />
                  Moves
                </CardTitle>
              </CardHeader>
              <CardContent className="max-h-60 overflow-y-auto">
                {game.moves.length === 0 ? (
                  <p className="text-sm italic text-[hsl(var(--color-muted-foreground))]">
                    No moves yet...
                  </p>
                ) : (
                  <div className="space-y-1">
                    {game.moves.map((move, index) => {
                      const ply = index + 1;
                      const isCurrentPly = isReviewMode && !isInBranch && reviewPly === ply;
                      return (
                        <button
                          key={index}
                          type="button"
                          onClick={() => isReviewMode && goToMainPly(ply)}
                          disabled={!isReviewMode}
                          className={`w-full flex items-center text-sm px-2 py-1 rounded transition-colors text-left ${
                            isCurrentPly
                              ? 'bg-[hsl(var(--color-primary)/0.2)] text-[hsl(var(--color-primary))]'
                              : isReviewMode
                              ? 'hover:bg-[hsl(var(--color-muted)/0.6)] cursor-pointer'
                              : 'cursor-default'
                          }`}
                        >
                          <span className="w-12 font-mono text-[hsl(var(--color-muted-foreground))]">
                            {index % 2 === 0 ? `${Math.floor(index / 2) + 1}.` : ''}
                          </span>
                          <span className="font-semibold">{move}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Chat Panel */}
            {socketConnected && !game.isBot && (
              <ChatPanel 
                gameId={gameId} 
                currentUser={user.username}
              />
            )}
          </div>
        </div>

        {/* ✅ GAME OVER MODAL */}
        <GameOverModal 
          show={gameOverModal.show}
          winner={gameOverModal.winner}
          reason={gameOverModal.reason}
          onClose={handleCloseModal}  // Navigate to home
          onDismiss={handleDismissModal}  // Just hide modal
          gameStats={getGameStats(game)}
        />

        <ConfirmModal
          open={confirmAction === 'resign'}
          title="Resign game?"
          description="Are you sure you want to resign? Your opponent will win the match."
          confirmText="Resign"
          cancelText="Keep Playing"
          confirmVariant="destructive"
          icon={<Flag className="h-5 w-5" />}
          onConfirm={executeResign}
          onCancel={() => setConfirmAction(null)}
        />

        <ConfirmModal
          open={confirmAction === 'abort'}
          title="Abort game?"
          description="Abort this game now? No rating points will be gained or lost."
          confirmText="Abort Game"
          cancelText="Keep Playing"
          confirmVariant="destructive"
          icon={<XCircle className="h-5 w-5" />}
          onConfirm={executeAbort}
          onCancel={() => setConfirmAction(null)}
        />
      </div>
    </div>
  );
};

export default Game;