const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const AdminConfig = require('../models/AdminConfig');
const User = require('../models/User');
const Game = require('../models/Game');
const Message = require('../models/Message');
const socketHandler = require('../socket/socketHandler');

const DEFAULT_ADMIN_PIN = '2005';
const PIN_REGEX = /^[A-Za-z0-9]{4}$/;

async function ensureAdminConfig() {
  let config = await AdminConfig.findOne({ key: 'admin' });
  if (!config) {
    const salt = await bcrypt.genSalt(10);
    const pinHash = await bcrypt.hash(DEFAULT_ADMIN_PIN, salt);
    config = await AdminConfig.create({
      key: 'admin',
      pinHash
    });
  }
  return config;
}

// @desc    Verify admin PIN and return short-lived admin JWT
// @route   POST /api/admin/verify-pin
// @access  Public (PIN-protected)
exports.verifyPin = async (req, res) => {
  try {
    const { pin } = req.body;
    const trimmedPin = typeof pin === 'string' ? pin.trim() : '';
    if (!PIN_REGEX.test(trimmedPin)) {
      return res.status(400).json({
        success: false,
        message: 'PIN must be exactly 4 alphanumeric characters (A-Z, 0-9)'
      });
    }

    const config = await ensureAdminConfig();
    const isMatch = await bcrypt.compare(trimmedPin, config.pinHash);

    if (!isMatch) {
      const remaining = req.recordFailedPinAttempt?.();
      return res.status(401).json({
        success: false,
        message: typeof remaining === 'number'
          ? `Invalid PIN (${remaining} attempt${remaining === 1 ? '' : 's'} left)`
          : 'Invalid PIN'
      });
    }

    req.clearPinAttempts?.();

    const adminToken = jwt.sign(
      { role: 'admin' },
      process.env.JWT_SECRET,
      { expiresIn: '4h' }
    );

    res.status(200).json({
      success: true,
      adminToken
    });
  } catch (error) {
    console.error('Admin verifyPin error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Server error'
    });
  }
};

// @desc    Change admin PIN
// @route   POST /api/admin/change-pin
// @access  Admin
exports.changePin = async (req, res) => {
  try {
    const { currentPin, newPin } = req.body;

    if (!currentPin || !newPin) {
      return res.status(400).json({
        success: false,
        message: 'Current PIN and new PIN are required'
      });
    }

    const trimmedCurrentPin = String(currentPin).trim();
    const trimmedNewPin = String(newPin).trim();
    if (!PIN_REGEX.test(trimmedCurrentPin) || !PIN_REGEX.test(trimmedNewPin)) {
      return res.status(400).json({
        success: false,
        message: 'PIN must be exactly 4 alphanumeric characters (A-Z, 0-9)'
      });
    }

    const config = await ensureAdminConfig();
    const isMatch = await bcrypt.compare(trimmedCurrentPin, config.pinHash);

    if (!isMatch) {
      const remaining = req.recordFailedPinAttempt?.();
      return res.status(401).json({
        success: false,
        message: typeof remaining === 'number'
          ? `Current PIN is incorrect (${remaining} attempt${remaining === 1 ? '' : 's'} left)`
          : 'Current PIN is incorrect'
      });
    }

    req.clearPinAttempts?.();

    const salt = await bcrypt.genSalt(10);
    config.pinHash = await bcrypt.hash(trimmedNewPin, salt);
    config.updatedAt = new Date();
    await config.save();

    res.status(200).json({
      success: true,
      message: 'Admin PIN updated successfully'
    });
  } catch (error) {
    console.error('Admin changePin error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to update PIN'
    });
  }
};

// @desc    Get admin overview: online players, all users, active/stuck games
// @route   GET /api/admin/overview
// @access  Admin
exports.getOverview = async (req, res) => {
  try {
    const [users, activeGames] = await Promise.all([
      User.find({})
        .select('username email rating gamesPlayed wins losses draws isSuspended suspendedAt createdAt')
        .sort({ createdAt: -1 })
        .lean(),
      Game.find({ status: 'active' })
        .populate('players.white players.black', 'username rating isSuspended')
        .sort({ lastMoveTime: 1 })
        .lean()
    ]);

    const onlineList = socketHandler.getActiveUsers();
    const onlineMap = new Map(onlineList.map((u) => [u.userId, u]));

    // Also determine which users are currently in any active DB game
    const inGameMap = new Map();
    for (const game of activeGames) {
      const whiteId = game.players?.white?._id?.toString();
      const blackId = game.players?.black?._id?.toString();
      if (whiteId) inGameMap.set(whiteId, game._id.toString());
      if (blackId) inGameMap.set(blackId, game._id.toString());
    }

    const enrichedUsers = users.map((u) => {
      const idStr = u._id.toString();
      const online = onlineMap.get(idStr);
      return {
        ...u,
        isOnline: Boolean(online),
        connectedAt: online?.connectedAt || null,
        activeGameId: inGameMap.get(idStr) || null
      };
    });

    const now = Date.now();
    const enrichedGames = activeGames.map((g) => ({
      ...g,
      idleSeconds: Math.max(0, Math.floor((now - new Date(g.lastMoveTime || g.startedAt).getTime()) / 1000))
    }));

    res.status(200).json({
      success: true,
      onlineUsers: onlineList,
      users: enrichedUsers,
      activeGames: enrichedGames
    });
  } catch (error) {
    console.error('Admin overview error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to load admin overview'
    });
  }
};

// @desc    Suspend or unsuspend a user
// @route   PATCH /api/admin/users/:id/suspend
// @access  Admin
exports.toggleSuspendUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const shouldSuspend = typeof req.body?.suspend === 'boolean'
      ? req.body.suspend
      : !user.isSuspended;

    user.isSuspended = shouldSuspend;
    user.suspendedAt = shouldSuspend ? new Date() : null;
    await user.save();

    if (shouldSuspend) {
      socketHandler.disconnectUser(user._id.toString());
    }

    res.status(200).json({
      success: true,
      message: shouldSuspend ? `${user.username} has been suspended` : `${user.username} has been unsuspended`,
      user: {
        _id: user._id,
        username: user.username,
        isSuspended: user.isSuspended,
        suspendedAt: user.suspendedAt
      }
    });
  } catch (error) {
    console.error('Admin suspend error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to update user status'
    });
  }
};

// @desc    Delete a user and release any active games they were in
// @route   DELETE /api/admin/users/:id
// @access  Admin
exports.deleteUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const userId = user._id.toString();

    // Close any active games involving this user so opponents aren't stuck
    const activeGames = await Game.find({
      status: 'active',
      $or: [{ 'players.white': user._id }, { 'players.black': user._id }]
    });

    const io = req.app.get('io');
    const endedAt = new Date();

    for (const game of activeGames) {
      game.status = 'abandoned';
      game.result = 'aborted';
      game.endedAt = endedAt;
      await game.save();

      if (io) {
        io.to(game._id.toString()).emit('game:force-ended', {
          gameId: game._id,
          endedAt,
          message: `Game ended because ${user.username}'s account was removed by an administrator.`
        });
        const whiteId = game.players?.white?.toString();
        const blackId = game.players?.black?.toString();
        if (whiteId) io.to(`user:${whiteId}`).emit('active-games:changed');
        if (blackId) io.to(`user:${blackId}`).emit('active-games:changed');
      }
    }

    socketHandler.disconnectUser(userId);
    await Message.deleteMany({ userId: user._id });
    await user.deleteOne();

    res.status(200).json({
      success: true,
      message: `User ${user.username} deleted (${activeGames.length} active game(s) cleared)`
    });
  } catch (error) {
    console.error('Admin deleteUser error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to delete user'
    });
  }
};

// @desc    Force-end a stuck active game so players can exit and play again
// @route   POST /api/admin/games/:id/force-end
// @access  Admin
exports.forceEndGame = async (req, res) => {
  try {
    const game = await Game.findById(req.params.id);
    if (!game) {
      return res.status(404).json({
        success: false,
        message: 'Game not found'
      });
    }

    if (game.status !== 'active') {
      return res.status(400).json({
        success: false,
        message: 'Game is already finished'
      });
    }

    game.status = 'abandoned';
    game.result = 'aborted';
    game.endedAt = new Date();
    await game.save();

    const io = req.app.get('io');
    if (io) {
      io.to(game._id.toString()).emit('game:force-ended', {
        gameId: game._id,
        endedAt: game.endedAt,
        message: 'Game was force-ended by an administrator.'
      });
      const whiteId = game.players?.white?.toString();
      const blackId = game.players?.black?.toString();
      if (whiteId) io.to(`user:${whiteId}`).emit('active-games:changed');
      if (blackId) io.to(`user:${blackId}`).emit('active-games:changed');
    }

    res.status(200).json({
      success: true,
      message: 'Active game cleared successfully',
      game
    });
  } catch (error) {
    console.error('Admin forceEndGame error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to force-end game'
    });
  }
};
