const router     = require('express').Router();
const { protect } = require('../middlewares/auth');
const {
  register,
  login,
  getMe,
  changePassword,
} = require('../controller/authController');

router.post('/register',       register);
router.post('/login',          login);
router.get('/me',              protect, getMe);
router.put('/change-password', protect, changePassword);

module.exports = router;