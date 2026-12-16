import mysql, { Pool, PoolOptions, RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { env } from '../config/env';

let pool: Pool | null = null;

export function getDatabasePool(): Pool
{
  if (!pool)
  {
    const poolConfig: PoolOptions = {
      host: env.database.host,
      port: env.database.port,
      user: env.database.user,
      password: env.database.password,
      database: env.database.database,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      timezone: '+09:00',
      charset: 'utf8mb4'
    };

    pool = mysql.createPool(poolConfig);
  }

  return pool;
}

export async function checkDatabaseConnection(): Promise<boolean>
{
  try
  {
    const currentPool = getDatabasePool();
    const connection = await currentPool.getConnection();
    await connection.ping();
    connection.release();
    return true;
  }
  catch (error)
  {
    console.error('[Database] 연결 실패:', error);
    return false;
  }
}

export async function executeQuery<T extends RowDataPacket[] | ResultSetHeader>(
  sql: string,
  params?: unknown[]
): Promise<T>
{
  const currentPool = getDatabasePool();
  const [result] = await currentPool.query<T>(sql, params);
  return result;
}
