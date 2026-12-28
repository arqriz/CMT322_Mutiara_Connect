// Mounted at /api/complaints. Order matters: /mine must come before /:ticket.
const express = require('express');
const ctrl = require('../controllers/complaintController');
const { requireRole } = require('../middleware/requireRole');
const { upload } = require('../middleware/upload');
const validateComplaint = require('../middleware/validateComplaint');

const router = express.Router();
const wrap = function (fn) { return function (req, res, next) { Promise.resolve(fn(req, res, next)).catch(next); }; };

router.post('/', requireRole('user'), upload, validateComplaint, wrap(ctrl.create));
router.get('/mine', requireRole('user'), wrap(ctrl.mine));
router.get('/:ticket', requireRole('user'), wrap(ctrl.detail));
router.get('/:ticket/photo', requireRole('user'), wrap(ctrl.photo));

module.exports = router;
