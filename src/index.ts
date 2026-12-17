import {
  Client,
  GatewayIntentBits,
  Interaction,
  ActivityType
} from 'discord.js';
import { env } from './config/env';
import { commandCollection } from './commands';
import { handleInteraction } from './interactions/router';
import { checkDatabaseConnection } from './database/connection';
import { SchedulerManager } from './schedulers/schedulerManager';

// 1. 전역 예외 처리 (봇 프로세스 크래시 방지)
process.on('unhandledRejection', (reason, promise) =>
{
  console.error('[Global Guard] 처리되지 않은 Promise 거부:', promise, '이유:', reason);
});

process.on('uncaughtException', (error) =>
{
  console.error('[Global Guard] 포착되지 않은 예외 발생:', error);
});

// 2. 디스코드 클라이언트 초기화
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMembers
  ]
});

// 3. 봇 준비 완료 (Ready) 이벤트
client.once('ready', async (c) =>
{
  console.log(`[Discord] 봇이 성공적으로 로그인되었습니다: ${c.user.tag}`);

  // DB 연결 테스트
  const dbStatus = await checkDatabaseConnection();
  if (dbStatus)
  {
    console.log('[Database] MariaDB 연결 풀이 정상적으로 준비되었습니다.');
  }
  else
  {
    console.warn('[Database] MariaDB 연결에 실패했습니다. DB 환경변수 및 컨테이너 상태를 확인하세요.');
  }

  // 스케줄러 구동
  SchedulerManager.init(c);

  // 봇 상태 메시지 설정
  c.user.setPresence({
    activities: [
      {
        name: '메이플 챌린저스 길드 관리',
        type: ActivityType.Custom
      }
    ],
    status: 'online'
  });
});

// 4. 인터랙션 처리 이벤트
client.on('interactionCreate', async (interaction: Interaction) =>
{
  if (interaction.isChatInputCommand())
  {
    const command = commandCollection.get(interaction.commandName);
    if (!command)
    {
      console.warn(`[Command] 등록되지 않은 커맨드 호출: ${interaction.commandName}`);
      return;
    }

    try
    {
      await command.execute(interaction);
    }
    catch (error)
    {
      console.error(`[Command] 커맨드 실행 중 에러 (${interaction.commandName}):`, error);

      const errorMessage = '커맨드를 실행하는 중 예기치 않은 오류가 발생했습니다.';
      if (interaction.deferred || interaction.replied)
      {
        await interaction.followUp({ content: errorMessage, ephemeral: true }).catch(() =>
        {});
      }
      else
      {
        await interaction.reply({ content: errorMessage, ephemeral: true }).catch(() =>
        {});
      }
    }
    return;
  }

  // 버튼, 셀렉트 메뉴, 모달 등 기타 인터랙션 처리
  try
  {
    await handleInteraction(interaction);
  }
  catch (error)
  {
    console.error('[Interaction] 인터랙션 처리 중 오류:', error);
  }
});

// 5. 봇 기동
async function bootstrap(): Promise<void>
{
  if (!env.discord.token)
  {
    console.warn('[Bootstrap] 경고: DISCORD_BOT_TOKEN이 설정되지 않았습니다. .env 파일을 작성하고 토큰을 입력하세요.');
    return;
  }

  try
  {
    console.log('[Bootstrap] 디스코드 게이트웨이에 연결 중...');
    await client.login(env.discord.token);
  }
  catch (error)
  {
    console.error('[Bootstrap] 디스코드 로그인 실패:', error);
  }
}

bootstrap();
