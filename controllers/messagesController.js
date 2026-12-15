const service = require('../services/messagesService');

function statusFromError(e) {
    if (e && e.status) return e.status;
    return 500;
}

/**
 * Même traitement pour toutes les fonctions
 * on passe : la base, l'id de l'utilisateur connecté et la requête,
 * on renvoie son résultat en JSON, ou { error } */
function handler(fn, successStatus = 200) {
    return async (req, res) => {
        try {
            const result = await fn(req.app.locals.db, req.user.id, req);
            res.status(successStatus).json(result);
        } catch (e) {
            res.status(statusFromError(e)).json({ error: e.message });
        }
    };
}

// :withUserId = l'interlocuteur
module.exports = {
    listConversations: handler((db, myId) => service.listConversations(db, myId)),
    listMessages: handler((db, myId, req) => service.listMessages(db, myId, Number(req.params.withUserId))),
    sendMessage: handler((db, myId, req) => service.sendMessage(db, myId, Number(req.params.withUserId), req.body?.content), 201),
    markAsRead: handler((db, myId, req) => service.markAsRead(db, myId, Number(req.params.withUserId))),
};