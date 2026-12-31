import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import mysql from 'mysql2/promise';

const required = ['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD', 'CORS_ORIGIN'];
for (const key of required) {
  if (!process.env[key] || process.env[key].includes('CHANGE_ME')) {
    throw new Error(`Configuration obligatoire manquante ou invalide : ${key}`);
  }
}

const app = Fastify({ logger: true, trustProxy: true });
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
  charset: 'utf8mb4'
});

await app.register(cors, {
  origin: process.env.CORS_ORIGIN.split(',').map(value => value.trim()),
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type']
});

await pool.execute(`
  CREATE TABLE IF NOT EXISTS event_drone_user_data (
    user_id VARCHAR(100) NOT NULL,
    event_id VARCHAR(191) NOT NULL,
    favorite TINYINT(1) NOT NULL DEFAULT 0,
    contact VARCHAR(30) NOT NULL DEFAULT 'todo',
    flight VARCHAR(30) NOT NULL DEFAULT 'unknown',
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
      ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (user_id, event_id),
    INDEX idx_event_drone_updated_at (updated_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
`);

app.get('/health', async () => {
  await pool.query('SELECT 1');
  return { ok: true, service: 'event-drone-api' };
});

// Compatibilité avec l'identifiant applicatif actuellement utilisé par la PWA.
// Cette première version est monoposte/mono-utilisateur : voir README avant exposition publique.
app.get('/api/user-data', async () => {
  const [rows] = await pool.execute(
    `SELECT event_id, favorite, contact, flight, updated_at
       FROM event_drone_user_data WHERE user_id = ?`,
    ['event-drone-dronix']
  );
  return rows.map(row => ({
    ...row,
    favorite: Boolean(row.favorite),
    updated_at: row.updated_at instanceof Date ? row.updated_at.toISOString() : row.updated_at
  }));
});

app.post('/api/user-data', async (request, reply) => {
  const body = request.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return reply.code(400).send({ error: 'Corps JSON invalide' });
  }
  const eventId = String(body.event_id || '').trim();
  if (!eventId || eventId.length > 191) {
    return reply.code(400).send({ error: 'event_id obligatoire (191 caractères maximum)' });
  }
  const contact = ['todo', 'contacted', 'done', ''].includes(body.contact) ? (body.contact || 'todo') : 'todo';
  const flight = ['unknown', 'accepted', 'refused', ''].includes(body.flight) ? (body.flight || 'unknown') : 'unknown';
  await pool.execute(
    `INSERT INTO event_drone_user_data
       (user_id, event_id, favorite, contact, flight, updated_at)
     VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP(3))
     ON DUPLICATE KEY UPDATE
       favorite = VALUES(favorite), contact = VALUES(contact),
       flight = VALUES(flight), updated_at = CURRENT_TIMESTAMP(3)`,
    ['event-drone-dronix', eventId, body.favorite ? 1 : 0, contact, flight]
  );
  return reply.code(204).send();
});

app.addHook('onClose', async () => pool.end());
const address = await app.listen({ host: process.env.HOST || '0.0.0.0', port: Number(process.env.PORT || 3000) });
app.log.info(`Event-drone API listening at ${address}`);

const shutdown = async signal => {
  app.log.info(`Received ${signal}, shutting down`);
  await app.close();
  process.exit(0);
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
