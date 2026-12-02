import { useState, useEffect, useCallback, useMemo } from 'react';
import { adminAPI } from '../services/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Badge } from '../components/ui/badge';
import ConfirmModal from '../components/common/ConfirmModal';
import {
  Shield,
  Lock,
  Users,
  Gamepad2,
  UserX,
  Trash2,
  RefreshCw,
  KeyRound,
  LogOut,
  Search,
  AlertCircle,
  CheckCircle2,
  Ban,
  ShieldCheck,
  Wifi
} from 'lucide-react';

function formatIdle(seconds) {
  if (!Number.isFinite(seconds) || seconds < 60) return `${seconds || 0}s`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins < 60) return `${mins}m ${secs}s`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m`;
}

const Admin = () => {
  const [adminToken, setAdminToken] = useState(() => sessionStorage.getItem('adminToken') || '');
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [verifying, setVerifying] = useState(false);

  const [overview, setOverview] = useState({ onlineUsers: [], users: [], activeGames: [] });
  const [loadingData, setLoadingData] = useState(false);
  const [actionMsg, setActionMsg] = useState({ type: '', text: '' });
  const [userSearch, setUserSearch] = useState('');

  const [pinForm, setPinForm] = useState({ currentPin: '', newPin: '', confirmPin: '' });
  const [changingPin, setChangingPin] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState(null);

  const lockAdmin = useCallback(() => {
    sessionStorage.removeItem('adminToken');
    setAdminToken('');
    setPinInput('');
    setOverview({ onlineUsers: [], users: [], activeGames: [] });
  }, []);

  const fetchOverview = useCallback(async () => {
    if (!adminToken) return;
    try {
      setLoadingData(true);
      const res = await adminAPI.getOverview();
      setOverview({
        onlineUsers: res.data.onlineUsers || [],
        users: res.data.users || [],
        activeGames: res.data.activeGames || []
      });
    } catch (err) {
      if (err.response?.status === 401 || err.response?.status === 403) {
        lockAdmin();
        setPinError('Admin session expired. Please enter PIN again.');
      } else {
        setActionMsg({ type: 'error', text: err.response?.data?.message || 'Failed to load admin data' });
      }
    } finally {
      setLoadingData(false);
    }
  }, [adminToken, lockAdmin]);

  useEffect(() => {
    if (adminToken) {
      fetchOverview();
    }
  }, [adminToken, fetchOverview]);

  const sanitizePin = (val) => val.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4);

  const handleVerifyPin = async (e) => {
    e.preventDefault();
    setPinError('');
    if (!/^[A-Za-z0-9]{4}$/.test(pinInput)) {
      setPinError('PIN must be 4 alphanumeric characters (A-Z, 0-9)');
      return;
    }

    try {
      setVerifying(true);
      const res = await adminAPI.verifyPin(pinInput);
      sessionStorage.setItem('adminToken', res.data.adminToken);
      setAdminToken(res.data.adminToken);
      setPinInput('');
    } catch (err) {
      setPinError(err.response?.data?.message || 'Invalid PIN');
    } finally {
      setVerifying(false);
    }
  };

  const handleToggleSuspend = (user) => {
    const nextState = !user.isSuspended;
    const actionLabel = nextState ? 'Suspend' : 'Unsuspend';
    setConfirmDialog({
      title: `${actionLabel} user?`,
      description: `Are you sure you want to ${actionLabel.toLowerCase()} ${user.username}?`,
      confirmText: actionLabel,
      variant: nextState ? 'destructive' : 'default',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          const res = await adminAPI.toggleSuspendUser(user._id, nextState);
          setActionMsg({ type: 'success', text: res.data.message });
          await fetchOverview();
        } catch (err) {
          setActionMsg({ type: 'error', text: err.response?.data?.message || 'Action failed' });
        }
      }
    });
  };

  const handleDeleteUser = (user) => {
    setConfirmDialog({
      title: 'Delete user permanently?',
      description: `Delete "${user.username}" and clear any active games they are currently in?`,
      confirmText: 'Delete User',
      variant: 'destructive',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          const res = await adminAPI.deleteUser(user._id);
          setActionMsg({ type: 'success', text: res.data.message });
          await fetchOverview();
        } catch (err) {
          setActionMsg({ type: 'error', text: err.response?.data?.message || 'Failed to delete user' });
        }
      }
    });
  };

  const handleForceEndGame = (game) => {
    const whiteName = game.players?.white?.username || 'Stockfish';
    const blackName = game.players?.black?.username || 'Stockfish';
    setConfirmDialog({
      title: 'Force-end active game?',
      description: `End (${whiteName} vs ${blackName}) immediately so both players can exit and start new games?`,
      confirmText: 'Force End',
      variant: 'destructive',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          const res = await adminAPI.forceEndGame(game._id);
          setActionMsg({ type: 'success', text: res.data.message });
          await fetchOverview();
        } catch (err) {
          setActionMsg({ type: 'error', text: err.response?.data?.message || 'Failed to force-end game' });
        }
      }
    });
  };

  const handleChangePin = async (e) => {
    e.preventDefault();
    setActionMsg({ type: '', text: '' });

    if (!/^[A-Za-z0-9]{4}$/.test(pinForm.currentPin) || !/^[A-Za-z0-9]{4}$/.test(pinForm.newPin)) {
      setActionMsg({ type: 'error', text: 'PIN must be 4 alphanumeric characters (A-Z, 0-9)' });
      return;
    }
    if (pinForm.newPin !== pinForm.confirmPin) {
      setActionMsg({ type: 'error', text: 'New PIN and confirmation do not match' });
      return;
    }

    try {
      setChangingPin(true);
      const res = await adminAPI.changePin(pinForm.currentPin, pinForm.newPin);
      setActionMsg({ type: 'success', text: res.data.message });
      setPinForm({ currentPin: '', newPin: '', confirmPin: '' });
    } catch (err) {
      setActionMsg({ type: 'error', text: err.response?.data?.message || 'Failed to update PIN' });
    } finally {
      setChangingPin(false);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return overview.users;
    return overview.users.filter((u) =>
      u.username.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q)
    );
  }, [overview.users, userSearch]);

  const suspendedCount = useMemo(
    () => overview.users.filter((u) => u.isSuspended).length,
    [overview.users]
  );

  // ============================================
  // PIN GATE SCREEN (NO PUBLIC HINTS)
  // ============================================
  if (!adminToken) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center p-4">
        <Card className="w-full max-w-sm border-[hsl(var(--color-border))]">
          <CardHeader className="text-center space-y-2">
            <div className="mx-auto w-12 h-12 rounded-full bg-[hsl(var(--color-primary)/0.15)] border border-[hsl(var(--color-primary)/0.4)] flex items-center justify-center">
              <Lock className="h-6 w-6 text-[hsl(var(--color-primary))]" />
            </div>
            <CardTitle>Restricted Access</CardTitle>
            <CardDescription>Enter access PIN to continue</CardDescription>
          </CardHeader>
          <CardContent>
            {pinError && (
              <div className="mb-4 p-3 rounded-md bg-red-500/10 border border-red-500/40 text-sm text-red-400 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{pinError}</span>
              </div>
            )}

            <form onSubmit={handleVerifyPin} className="space-y-4">
              <Input
                type="password"
                pattern="[A-Za-z0-9]{4}"
                maxLength={4}
                autoFocus
                placeholder="4-character PIN"
                value={pinInput}
                onChange={(e) => setPinInput(sanitizePin(e.target.value))}
              />
              <Button type="submit" className="w-full" disabled={verifying || pinInput.length !== 4}>
                {verifying ? 'Verifying...' : 'Unlock'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ============================================
  // ADMIN CONSOLE
  // ============================================
  return (
    <div className="min-h-screen py-6 px-4">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-[hsl(var(--color-primary)/0.15)] border border-[hsl(var(--color-primary)/0.3)]">
              <Shield className="h-6 w-6 text-[hsl(var(--color-primary))]" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Admin Console</h1>
              <p className="text-sm text-[hsl(var(--color-muted-foreground))]">
                Monitor live players, unstick active games, and manage accounts
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={fetchOverview} disabled={loadingData} className="gap-1.5">
              <RefreshCw className={`h-4 w-4 ${loadingData ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button variant="destructive" size="sm" onClick={lockAdmin} className="gap-1.5">
              <LogOut className="h-4 w-4" />
              Lock Admin
            </Button>
          </div>
        </div>

        {/* Status Feedback */}
        {actionMsg.text && (
          <div
            className={`p-3 rounded-lg border flex items-center justify-between gap-3 text-sm ${
              actionMsg.type === 'error'
                ? 'bg-red-500/10 border-red-500/40 text-red-400'
                : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
            }`}
          >
            <div className="flex items-center gap-2">
              {actionMsg.type === 'error' ? <AlertCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
              <span>{actionMsg.text}</span>
            </div>
            <button onClick={() => setActionMsg({ type: '', text: '' })} className="underline text-xs">
              Dismiss
            </button>
          </div>
        )}

        {/* Stats Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-5 flex items-center justify-between">
              <div>
                <p className="text-xs text-[hsl(var(--color-muted-foreground))]">Online Players</p>
                <p className="text-2xl font-bold text-emerald-400">{overview.onlineUsers.length}</p>
              </div>
              <Wifi className="h-6 w-6 text-emerald-400/70" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5 flex items-center justify-between">
              <div>
                <p className="text-xs text-[hsl(var(--color-muted-foreground))]">Active Games</p>
                <p className="text-2xl font-bold text-[hsl(var(--color-primary))]">{overview.activeGames.length}</p>
              </div>
              <Gamepad2 className="h-6 w-6 text-[hsl(var(--color-primary)/0.7)]" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5 flex items-center justify-between">
              <div>
                <p className="text-xs text-[hsl(var(--color-muted-foreground))]">Total Accounts</p>
                <p className="text-2xl font-bold">{overview.users.length}</p>
              </div>
              <Users className="h-6 w-6 text-[hsl(var(--color-muted-foreground))]" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5 flex items-center justify-between">
              <div>
                <p className="text-xs text-[hsl(var(--color-muted-foreground))]">Suspended</p>
                <p className="text-2xl font-bold text-red-400">{suspendedCount}</p>
              </div>
              <Ban className="h-6 w-6 text-red-400/70" />
            </CardContent>
          </Card>
        </div>

        {/* Online Players & Stuck/Active Games */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Online / Logged-in Players */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Wifi className="h-5 w-5 text-emerald-400" />
                Logged-in Players ({overview.onlineUsers.length})
              </CardTitle>
              <CardDescription>Live Socket.IO authenticated sessions</CardDescription>
            </CardHeader>
            <CardContent>
              {overview.onlineUsers.length === 0 ? (
                <p className="text-sm text-[hsl(var(--color-muted-foreground))]">No players currently connected.</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {overview.onlineUsers.map((online) => (
                    <div
                      key={online.socketId}
                      className="p-3 rounded-lg border border-[hsl(var(--color-border))] bg-[hsl(var(--color-muted)/0.3)] flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-sm flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
                          {online.username}
                        </div>
                        <div className="text-xs text-[hsl(var(--color-muted-foreground))]">
                          Connected {online.connectedAt ? new Date(online.connectedAt).toLocaleTimeString() : 'recently'}
                        </div>
                      </div>
                      <Badge variant={online.gameId ? 'default' : 'secondary'}>
                        {online.gameId ? 'In Game' : 'Lobby'}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Active / Stuck Games */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Gamepad2 className="h-5 w-5 text-[hsl(var(--color-primary))]" />
                Active / Stuck Games ({overview.activeGames.length})
              </CardTitle>
              <CardDescription>
                Players in an active game cannot start new games until it ends or is force-cleared
              </CardDescription>
            </CardHeader>
            <CardContent>
              {overview.activeGames.length === 0 ? (
                <p className="text-sm text-[hsl(var(--color-muted-foreground))]">No active games right now.</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {overview.activeGames.map((g) => (
                    <div
                      key={g._id}
                      className="p-3 rounded-lg border border-[hsl(var(--color-border))] bg-[hsl(var(--color-muted)/0.3)] flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-sm">
                          ⚪ {g.players?.white?.username || 'Stockfish'} vs ⚫ {g.players?.black?.username || 'Stockfish'}
                        </div>
                        <div className="text-xs text-[hsl(var(--color-muted-foreground))] flex items-center gap-2 mt-0.5">
                          <span>{g.isBot ? 'Bot' : 'Human'}</span>
                          <span>•</span>
                          <span>{g.moves?.length || 0} moves</span>
                          <span>•</span>
                          <span className={g.idleSeconds > 120 ? 'text-orange-400 font-medium' : ''}>
                            Idle {formatIdle(g.idleSeconds)}
                          </span>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => handleForceEndGame(g)}
                        className="gap-1 text-xs"
                      >
                        <UserX className="h-3.5 w-3.5" />
                        Force End
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* All Users Management */}
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Users className="h-5 w-5" />
                  Player Accounts ({filteredUsers.length})
                </CardTitle>
                <CardDescription>Suspend or permanently delete user accounts</CardDescription>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[hsl(var(--color-muted-foreground))]" />
                <Input
                  placeholder="Search username or email..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {filteredUsers.map((u) => (
                <div
                  key={u._id}
                  className="p-3 rounded-lg border border-[hsl(var(--color-border))] bg-[hsl(var(--color-card)/0.7)] flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold">{u.username}</span>
                      {u.isOnline && (
                        <Badge className="text-[10px] bg-emerald-500/20 text-emerald-300 border-emerald-500/40">
                          Online
                        </Badge>
                      )}
                      {u.activeGameId && (
                        <Badge variant="outline" className="text-[10px] border-amber-500/50 text-amber-300">
                          In Game
                        </Badge>
                      )}
                      {u.isSuspended && (
                        <Badge variant="destructive" className="text-[10px]">
                          Suspended
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-[hsl(var(--color-muted-foreground))]">
                      {u.email} • {u.rating} ELO • {u.gamesPlayed} games ({u.wins}W/{u.losses}L/{u.draws}D)
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant={u.isSuspended ? 'outline' : 'secondary'}
                      onClick={() => handleToggleSuspend(u)}
                      className="gap-1 text-xs"
                    >
                      {u.isSuspended ? (
                        <>
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                          Unsuspend
                        </>
                      ) : (
                        <>
                          <Ban className="h-3.5 w-3.5 text-amber-400" />
                          Suspend
                        </>
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => handleDeleteUser(u)}
                      className="gap-1 text-xs"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Change Admin PIN */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <KeyRound className="h-5 w-5 text-[hsl(var(--color-primary))]" />
              Change Admin PIN
            </CardTitle>
            <CardDescription>Update the PIN required to unlock this hidden admin route</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleChangePin} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <div>
                <label className="text-xs font-medium text-[hsl(var(--color-muted-foreground))]">Current PIN</label>
                <Input
                  type="password"
                  pattern="[A-Za-z0-9]{4}"
                  maxLength={4}
                  value={pinForm.currentPin}
                  onChange={(e) => setPinForm({ ...pinForm, currentPin: sanitizePin(e.target.value) })}
                  placeholder="4-char PIN"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[hsl(var(--color-muted-foreground))]">New PIN</label>
                <Input
                  type="password"
                  pattern="[A-Za-z0-9]{4}"
                  maxLength={4}
                  value={pinForm.newPin}
                  onChange={(e) => setPinForm({ ...pinForm, newPin: sanitizePin(e.target.value) })}
                  placeholder="4-char PIN"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[hsl(var(--color-muted-foreground))]">Confirm New PIN</label>
                <Input
                  type="password"
                  pattern="[A-Za-z0-9]{4}"
                  maxLength={4}
                  value={pinForm.confirmPin}
                  onChange={(e) => setPinForm({ ...pinForm, confirmPin: sanitizePin(e.target.value) })}
                  placeholder="4-char PIN"
                  required
                />
              </div>
              <Button type="submit" disabled={changingPin}>
                {changingPin ? 'Saving...' : 'Update PIN'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <ConfirmModal
        open={Boolean(confirmDialog)}
        title={confirmDialog?.title}
        description={confirmDialog?.description}
        confirmText={confirmDialog?.confirmText || 'Confirm'}
        cancelText="Cancel"
        confirmVariant={confirmDialog?.variant || 'destructive'}
        icon={<AlertCircle className="h-5 w-5" />}
        onConfirm={() => confirmDialog?.onConfirm?.()}
        onCancel={() => setConfirmDialog(null)}
      />
    </div>
  );
};

export default Admin;
