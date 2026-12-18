import dotenv from 'dotenv';

dotenv.config();

export interface EnvConfig
{
  discord: {
    token: string;
    clientId: string;
    guildId: string | undefined;
  };
  nexon: {
    apiKey: string;
  };
  hudy: {
    apiKey: string;
  };
  database: {
    host: string;
    port: number;
    user: string;
    password: string;
    database: string;
  };
  nodeEnv: string;
  timezone: string;
}

export function loadEnv(): EnvConfig
{
  const token = process.env.DISCORD_BOT_TOKEN ?? '';
  const clientId = process.env.DISCORD_CLIENT_ID ?? '';
  const guildId = process.env.DISCORD_GUILD_ID;
  const nexonApiKey = process.env.NEXON_API_KEY ?? '';
  const hudyApiKey = process.env.HUDY_API_KEY ?? '';

  const dbHost = process.env.DB_HOST ?? 'localhost';
  const dbPort = Number.parseInt(process.env.DB_PORT ?? '3306', 10);
  const dbUser = process.env.DB_USER ?? 'maple_user';
  const dbPassword = process.env.DB_PASSWORD ?? 'maplepassword';
  const dbDatabase = process.env.DB_DATABASE ?? 'maple_guild';

  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const timezone = process.env.TZ ?? 'Asia/Seoul';

  return {
    discord: {
      token,
      clientId,
      guildId
    },
    nexon: {
      apiKey: nexonApiKey
    },
    hudy: {
      apiKey: hudyApiKey
    },
    database: {
      host: dbHost,
      port: dbPort,
      user: dbUser,
      password: dbPassword,
      database: dbDatabase
    },
    nodeEnv,
    timezone
  };
}

export const env = loadEnv();
