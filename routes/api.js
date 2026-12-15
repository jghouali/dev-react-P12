const express = require('express');
const router = express.Router();

const dbReady = require('../middlewares/dbReady');
const { requireRole, requireAdmin, requireSelfOrAdmin, requireAuth, requirePropertyOwner } = require('../middlewares/auth');
const properties = require('../controllers/propertiesController');
const users = require('../controllers/usersController');
const ratings = require('../controllers/ratingsController');
const favorites = require('../controllers/favoritesController');
const messages = require('../controllers/messagesController');
const uploads = require('../controllers/uploadsController');

// Ensure DB is ready for all API routes
router.use(dbReady);

// Properties
router.get('/properties', properties.list);
router.get('/properties/:id', properties.getById);
router.post('/properties', requireRole(['owner', 'admin']), properties.create);
router.patch('/properties/:id', requirePropertyOwner, properties.update);
router.delete('/properties/:id', requirePropertyOwner, properties.remove);

// Users
router.get('/users', requireAdmin, users.list);
router.get('/users/:id', requireSelfOrAdmin(), users.getById);
router.post('/users', requireAdmin, users.create);
router.patch('/users/:id', requireSelfOrAdmin('id'), users.update);

// Ratings for properties
router.get('/properties/:id/ratings', ratings.listForProperty);
router.post('/properties/:id/ratings', ratings.add);

// Favorites
router.post('/properties/:id/favorite', requireAuth, favorites.addForProperty);
router.delete('/properties/:id/favorite', requireAuth, favorites.removeForProperty);
router.get('/users/:id/favorites', requireSelfOrAdmin('id'), favorites.listForUser);

// Messages
// :userId = l'interlocuteur
router.get('/conversations', requireAuth, messages.listConversations);
router.get('/conversations/:withUserId/messages', requireAuth, messages.listMessages);
router.post('/conversations/:withUserId/messages', requireAuth, messages.sendMessage);
router.post('/conversations/:withUserId/read', requireAuth, messages.markAsRead);

// Uploads
router.post('/uploads/image', requireRole(['owner', 'admin']), uploads.uploadImage);

// Delete one or multiple uploaded images by filename or URL
router.delete('/uploads/images', requireRole(['owner', 'admin']), uploads.deleteImages);

module.exports = router;
