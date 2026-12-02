import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { gameAPI } from '../../services/api';
import socketService from '../../services/socketService';
import { Button } from '../ui/button';
import { LogOut, Home, Info, Menu, X, Crown, Trophy, Bell, ArrowRight, Bot, User } from 'lucide-react';
import ConfirmModal from './ConfirmModal';

const Navbar = () => {
  const { user, logout, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [activeGames, setActiveGames] = useState([]);
  const [bellOpen, setBellOpen] = useState(false);
  const bellContainerRef = useRef(null);

  const requestLogout = () => {
    setMobileMenuOpen(false);
    setBellOpen(false);
    setShowLogoutConfirm(true);
  };

  const confirmLogout = () => {
    setShowLogoutConfirm(false);
    logout();
    navigate('/login');
  };

  const closeMobileMenu = () => setMobileMenuOpen(false);
  const isActive = (path) => location.pathname === path;
  const isAdminRoute = location.pathname.startsWith('/admin');

  const fetchActiveGames = useCallback(async () => {
    if (!isAuthenticated || isAdminRoute) {
      setActiveGames([]);
      return;
    }
    try {
      const res = await gameAPI.getActiveGames();
      setActiveGames(res.data?.games || []);
    } catch {
      // Ignore transient network errors in header polling
    }
  }, [isAuthenticated, isAdminRoute]);

  // Refresh active games on auth change & route navigation
  useEffect(() => {
    fetchActiveGames();
  }, [fetchActiveGames, location.pathname]);

  // Keep Bell synced with Socket.IO events (new challenge, game end/abandon/draw) & tab focus
  useEffect(() => {
    if (!isAuthenticated || isAdminRoute) return;

    const token = localStorage.getItem('token');
    if (token && !socketService.isConnected()) {
      socketService.connect(token);
    }

    const socket = socketService.getSocket();
    const handleRefreshEvent = () => {
      fetchActiveGames();
    };

    if (socket) {
      socket.on('game:new-challenge', handleRefreshEvent);
      socket.on('active-games:changed', handleRefreshEvent);
      socket.on('game:timeout', handleRefreshEvent);
      socket.on('game:player-resigned', handleRefreshEvent);
      socket.on('game:force-ended', handleRefreshEvent);
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchActiveGames();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      if (socket) {
        socket.off('game:new-challenge', handleRefreshEvent);
        socket.off('active-games:changed', handleRefreshEvent);
        socket.off('game:timeout', handleRefreshEvent);
        socket.off('game:player-resigned', handleRefreshEvent);
        socket.off('game:force-ended', handleRefreshEvent);
      }
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isAuthenticated, isAdminRoute, fetchActiveGames]);

  // Close Bell dropdown on outside click or Escape
  useEffect(() => {
    if (!bellOpen) return;
    const handleClickOutside = (e) => {
      if (bellContainerRef.current && !bellContainerRef.current.contains(e.target)) {
        setBellOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setBellOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [bellOpen]);

  const unreadCount = activeGames.length;

  const describeActiveGame = (game) => {
    const whiteId = game.players?.white?._id || game.players?.white;
    const iAmWhite = whiteId?.toString() === user?.id;
    const opponentName = iAmWhite
      ? (game.players?.black?.username || (game.isBot ? 'Stockfish' : 'Opponent'))
      : (game.players?.white?.username || (game.isBot ? 'Stockfish' : 'Opponent'));
    const myTurn = (iAmWhite && game.currentTurn === 'white') || (!iAmWhite && game.currentTurn === 'black');
    return { opponentName, myTurn };
  };

  const navLinks = [
    ...(isAuthenticated && !isAdminRoute
      ? [{ to: '/', label: 'Home', icon: Home }]
      : []),
    { to: '/about', label: 'About', icon: Info },
  ];

  const renderBellPopover = () => (
    <div className="absolute right-0 mt-2 w-80 rounded-xl border border-[hsl(var(--color-border))] bg-[hsl(var(--color-card))] shadow-2xl z-50 overflow-hidden">
      <div className="px-4 py-3 border-b border-[hsl(var(--color-border))] flex items-center justify-between">
        <span className="text-sm font-semibold">Game Notifications</span>
        {unreadCount > 0 && (
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 font-semibold">
            {unreadCount} Active
          </span>
        )}
      </div>

      <div className="p-3">
        {unreadCount === 0 ? (
          <p className="text-xs text-[hsl(var(--color-muted-foreground))] text-center py-4">
            No active games or missed invites right now.
          </p>
        ) : (
          <div className="space-y-2">
            {activeGames.map((game) => {
              const { opponentName, myTurn } = describeActiveGame(game);
              return (
                <button
                  key={game._id}
                  type="button"
                  onClick={() => {
                    setBellOpen(false);
                    setMobileMenuOpen(false);
                    navigate(`/game/${game._id}`);
                  }}
                  className="w-full text-left p-3 rounded-lg border border-[hsl(var(--color-border))] bg-[hsl(var(--color-muted)/0.35)] hover:border-[hsl(var(--color-primary)/0.6)] hover:bg-[hsl(var(--color-muted)/0.6)] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-sm font-semibold truncate">
                      {game.isBot ? (
                        <Bot className="h-3.5 w-3.5 text-[hsl(var(--color-primary))] shrink-0" />
                      ) : (
                        <User className="h-3.5 w-3.5 text-[hsl(var(--color-primary))] shrink-0" />
                      )}
                      <span className="truncate">vs {opponentName}</span>
                    </div>
                    <div className="text-xs text-[hsl(var(--color-muted-foreground))] mt-0.5">
                      {myTurn ? '🟢 Your turn' : '⏳ Opponent\'s turn'} • {game.moves?.length || 0} moves
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[hsl(var(--color-primary))] shrink-0" />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <nav className="sticky top-0 z-50 border-b border-[hsl(var(--color-border)/0.8)] bg-[hsl(var(--color-background)/0.82)] backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          {/* ========== LEFT: BRAND + PRIMARY NAV ========== */}
          <div className="flex items-center gap-6">
            <Link
              to="/"
              onClick={closeMobileMenu}
              className="flex items-center gap-2.5 group shrink-0"
            >
              <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400/25 via-amber-500/15 to-transparent border border-amber-400/40 shadow-[0_0_16px_rgba(245,158,11,0.18)] transition-transform duration-200 group-hover:scale-105">
                <Crown className="h-5 w-5 text-[hsl(var(--color-primary))]" />
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-xl font-bold tracking-tight text-[hsl(var(--color-foreground))] group-hover:text-[hsl(var(--color-primary))] transition-colors">
                  ChessMaster
                </span>
              </div>
            </Link>

            <div className="hidden md:block h-5 w-px bg-[hsl(var(--color-border)/0.8)]" />

            {/* Desktop Nav Pill Rail */}
            <div className="hidden md:flex items-center gap-1 rounded-xl bg-[hsl(var(--color-muted)/0.35)] p-1 border border-[hsl(var(--color-border)/0.5)]">
              {navLinks.map((item) => {
                const active = isActive(item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-all duration-150 ${
                      active
                        ? 'bg-[hsl(var(--color-card))] text-[hsl(var(--color-primary))] shadow-sm border border-[hsl(var(--color-primary)/0.3)]'
                        : 'text-[hsl(var(--color-muted-foreground))] hover:text-[hsl(var(--color-foreground))] hover:bg-[hsl(var(--color-muted)/0.5)] border border-transparent'
                    }`}
                  >
                    <item.icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* ========== RIGHT: NOTIFICATION BELL + USER / AUTH ACTIONS ========== */}
          <div className="flex items-center gap-2.5 shrink-0">
            {isAuthenticated && !isAdminRoute && (
              <div className="relative" ref={bellContainerRef}>
                <button
                  type="button"
                  onClick={() => {
                    setBellOpen((prev) => !prev);
                    fetchActiveGames();
                  }}
                  className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[hsl(var(--color-border))] bg-[hsl(var(--color-card)/0.9)] hover:border-[hsl(var(--color-primary)/0.6)] hover:bg-[hsl(var(--color-muted)/0.6)] transition-colors cursor-pointer"
                  aria-label="Game notifications"
                  title={unreadCount > 0 ? `${unreadCount} active game` : 'No active games'}
                >
                  <Bell className={`h-4 w-4 ${unreadCount > 0 ? 'text-[hsl(var(--color-primary))]' : 'text-[hsl(var(--color-muted-foreground))]'}`} />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white shadow ring-2 ring-[hsl(var(--color-background))]">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {bellOpen && renderBellPopover()}
              </div>
            )}

            {!isAdminRoute && (
              <div className="hidden md:flex items-center gap-3">
                {isAuthenticated ? (
                  <>
                    <div className="flex items-center gap-2.5 rounded-xl px-3 py-1.5 bg-[hsl(var(--color-card)/0.9)] border border-[hsl(var(--color-border))]">
                      <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[hsl(var(--color-primary)/0.18)] text-xs font-bold uppercase text-[hsl(var(--color-primary))]">
                        {user?.username?.charAt(0) || 'P'}
                      </div>
                      <span className="text-sm font-semibold text-[hsl(var(--color-foreground))]">
                        {user?.username}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-[hsl(var(--color-primary)/0.12)] px-2 py-0.5 text-xs font-semibold text-[hsl(var(--color-primary))] border border-[hsl(var(--color-primary)/0.25)]">
                        <Trophy className="h-3 w-3" />
                        {user?.rating ?? '--'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={requestLogout}
                      className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-red-400 bg-red-500/10 border border-red-500/25 hover:bg-red-500/20 hover:text-red-300 transition-colors cursor-pointer"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>Logout</span>
                    </button>
                  </>
                ) : (
                  <div className="flex items-center gap-2">
                    <Link
                      to="/login"
                      className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                        isActive('/login')
                          ? 'text-[hsl(var(--color-primary))] bg-[hsl(var(--color-primary)/0.12)]'
                          : 'text-[hsl(var(--color-muted-foreground))] hover:text-[hsl(var(--color-foreground))] hover:bg-[hsl(var(--color-muted)/0.5)]'
                      }`}
                    >
                      Login
                    </Link>
                    <Link to="/register">
                      <Button size="sm" className="rounded-xl px-4 font-semibold">
                        Register
                      </Button>
                    </Link>
                  </div>
                )}
              </div>
            )}

            {/* ========== MOBILE MENU BUTTON ========== */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 rounded-lg border border-[hsl(var(--color-border))] bg-[hsl(var(--color-muted)/0.4)] hover:bg-[hsl(var(--color-muted))] transition-colors"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* ========== MOBILE MENU DROPDOWN ========== */}
        {mobileMenuOpen && (
          <div
            className="md:hidden py-4 space-y-2 border-t border-[hsl(var(--color-border))]"
            style={{ animation: 'slideDown 200ms ease-out' }}
          >
            {isAuthenticated && !isAdminRoute && (
              <div className="flex items-center justify-between px-3.5 py-3 rounded-xl bg-[hsl(var(--color-card))] border border-[hsl(var(--color-border))] mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[hsl(var(--color-primary)/0.18)] text-sm font-bold uppercase text-[hsl(var(--color-primary))]">
                    {user?.username?.charAt(0) || 'P'}
                  </div>
                  <span className="font-semibold text-base">{user?.username}</span>
                </div>
                <span className="inline-flex items-center gap-1 rounded-md bg-[hsl(var(--color-primary)/0.12)] px-2.5 py-1 text-xs font-semibold text-[hsl(var(--color-primary))] border border-[hsl(var(--color-primary)/0.25)]">
                  <Trophy className="h-3.5 w-3.5" />
                  {user?.rating ?? '--'} ELO
                </span>
              </div>
            )}

            {navLinks.map((item) => {
              const active = isActive(item.to);
              return (
                <Link key={item.to} to={item.to} onClick={closeMobileMenu}>
                  <div
                    className={`w-full flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      active
                        ? 'bg-[hsl(var(--color-primary)/0.14)] text-[hsl(var(--color-primary))]'
                        : 'hover:bg-[hsl(var(--color-muted)/0.6)] text-[hsl(var(--color-foreground))]'
                    }`}
                  >
                    <item.icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </div>
                </Link>
              );
            })}

            {isAuthenticated && !isAdminRoute && (
              <button
                type="button"
                onClick={requestLogout}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium text-red-400 bg-red-500/10 border border-red-500/25 hover:bg-red-500/20 mt-2"
              >
                <LogOut className="h-4 w-4" />
                <span>Logout</span>
              </button>
            )}

            {!isAuthenticated && !isAdminRoute && (
              <div className="grid grid-cols-2 gap-2 pt-2">
                <Link to="/login" onClick={closeMobileMenu}>
                  <Button variant="outline" className="w-full rounded-xl">
                    Login
                  </Button>
                </Link>
                <Link to="/register" onClick={closeMobileMenu}>
                  <Button className="w-full rounded-xl">
                    Register
                  </Button>
                </Link>
              </div>
            )}
          </div>
        )}
      </div>

      <ConfirmModal
        open={showLogoutConfirm}
        title="Log out?"
        description={`Are you sure you want to log out${user?.username ? `, ${user.username}` : ''}?`}
        confirmText="Logout"
        cancelText="Stay"
        confirmVariant="destructive"
        icon={<LogOut className="h-5 w-5" />}
        onConfirm={confirmLogout}
        onCancel={() => setShowLogoutConfirm(false)}
      />
    </nav>
  );
};

export default Navbar;
