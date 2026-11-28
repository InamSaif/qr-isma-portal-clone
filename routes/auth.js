const express = require('express');
const router = express.Router();
const { /* register, */ login, getMe, logout } = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const { rateLimitLogin } = require('../middleware/hardening');

// router.post('/register', register);
router.post('/login', rateLimitLogin, login);
router.get('/me', protect, getMe);
router.get('/logout', protect, logout);

module.exports = router;

