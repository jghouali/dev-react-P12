const MAX_LENGTH = 2000;
const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

function httpError(status, message) {
    const err = new Error(message);
    err.status = status;
    return err;
}

/** Retourne le withUser s'il existe, et qu'il a une propriété, ou si on a déjà discuté avec */
async function getWithUser(db, myId, withUserId) {
    if (!Number.isInteger(withUserId) || withUserId <= 0) throw httpError(404, 'User not found');
    if (withUserId === myId) throw httpError(400, 'cannot message yourself');

    const withUser = await db.getAsync('SELECT id, firstname, lastname, picture FROM users WHERE id = ?', [withUserId]);
    if (!withUser) throw httpError(404, 'User not found');

    const { allowed } = await db.getAsync(`
    SELECT EXISTS (SELECT TRUE FROM properties WHERE host_id = :with)
    OR EXISTS (SELECT TRUE FROM messages WHERE (sender_id = :me AND recipient_id = :with) OR (sender_id = :with AND recipient_id = :me))
    AS allowed
  `, { ':me': myId, ':with': withUserId });
    if (!allowed) throw httpError(404, 'User not found');

    return withUser;
}

function toMessage(row, myId) {
    return {
        id: row.id,
        sender_id: row.sender_id,
        recipient_id: row.recipient_id,
        content: row.content,
        created_at: row.created_at,
        read_at: row.read_at,
        is_mine: row.sender_id === myId,
    };
}

/**
 * Conversations de l'utilisateur : un élément par interlocuteur, le plus récent en premier */
async function listConversations(db, myId) {
    const rows = await db.allAsync(`
    SELECT
        CASE m.sender_id WHEN :me THEN m.recipient_id ELSE m.sender_id END AS with_user,
        u.firstname, u.lastname, u.picture,
        m.content, m.sender_id, m.created_at,
        MAX(m.id) AS last_message_id,
        SUM(m.recipient_id = :me AND m.read_at IS NULL) AS unread_count,
        COUNT(*) AS total_count
    FROM messages m, users u
    WHERE
        with_user = u.id
        AND (m.sender_id = :me OR m.recipient_id = :me)
    GROUP BY with_user
    ORDER BY last_message_id DESC
  `, { ':me': myId });

    return rows.map(row => ({
        with_user: { id: row.with_user, firstname: row.firstname, lastname: row.lastname, picture: row.picture },
        last_message: { content: row.content, created_at: row.created_at, is_mine: row.sender_id === myId },
        unread_count: row.unread_count,
    }));
}

/** Messages échangés avec un utilisateur (du plus ancien au plus récent). Liste vide si aucun échange. */
async function listMessages(db, myId, withUserId) {
    const withUser = await getWithUser(db, myId, withUserId);
    const rows = await db.allAsync(`
    SELECT * FROM messages
    WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)
    ORDER BY created_at ASC, id ASC
  `, [myId, withUserId, withUserId, myId]);
    return { with_user: withUser, messages: rows.map(row => toMessage(row, myId)) };
}

/** Envoie un message ; le premier message "crée" la conversation. */
async function sendMessage(db, myId, withUserId, content) {
    const text = typeof content === 'string' ? content.trim() : '';
    if (!text) throw httpError(400, 'content is required');
    if (text.length > MAX_LENGTH) throw httpError(400, `content must be at most ${MAX_LENGTH} characters`);

    await getWithUser(db, myId, withUserId);

    const r = await db.runAsync(
        'INSERT INTO messages(sender_id, recipient_id, content) VALUES (?,?,?)',
        [myId, withUserId, text]
    );
    const row = await db.getAsync('SELECT * FROM messages WHERE id = ?', [r.lastID]);
    return toMessage(row, myId);
}

/** Marque comme lus les messages reçus de cet utilisateur. */
async function markAsRead(db, myId, withUserId) {
    const r = await db.runAsync(
        `UPDATE messages SET read_at = ${NOW} WHERE sender_id = ? AND recipient_id = ? AND read_at IS NULL`,
        [withUserId, myId]
    );
    return { ok: true, updated: r.changes };
}

module.exports = { listConversations, listMessages, sendMessage, markAsRead };