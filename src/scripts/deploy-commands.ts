import { REST, Routes } from 'discord.js';
import { commands } from '../commands';
import { env } from '../config/env';

async function deploy(): Promise<void>
{
  if (!env.discord.token || !env.discord.clientId)
  {
    console.error('[Deploy] DISCORD_BOT_TOKEN 또는 DISCORD_CLIENT_ID가 설정되지 않았습니다.');
    process.exit(1);
  }

  const rest = new REST({ version: '10' }).setToken(env.discord.token);
  const commandData = commands.map((cmd) => cmd.data.toJSON());

  try
  {
    console.log(`[Deploy] 총 ${commandData.length}개의 슬래시 커맨드를 배포합니다...`);

    if (env.discord.guildId)
    {
      console.log(`[Deploy] 대상 길드(Guild ID: ${env.discord.guildId})에 커맨드를 배포합니다.`);
      await rest.put(
        Routes.applicationGuildCommands(env.discord.clientId, env.discord.guildId),
        { body: commandData }
      );
    }
    else
    {
      console.log('[Deploy] 글로벌(Global) 커맨드로 배포합니다. (전체 서버 반영까지 최대 1시간 소요)');
      await rest.put(
        Routes.applicationCommands(env.discord.clientId),
        { body: commandData }
      );
    }

    console.log('[Deploy] 모든 슬래시 커맨드가 성공적으로 배포되었습니다.');
  }
  catch (error)
  {
    console.error('[Deploy] 커맨드 배포 중 에러가 발생했습니다:', error);
    process.exit(1);
  }
}

deploy();
