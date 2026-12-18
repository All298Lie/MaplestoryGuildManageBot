import cron from 'node-cron';
import { Client } from 'discord.js';
import { noticeService } from '../services/notice/noticeService';
import { guildService } from '../services/guildService';

export class SchedulerManager
{
  public static init(client: Client): void
  {
    console.log('[Scheduler] 정기 스케줄러를 초기화합니다. (Timezone: Asia/Seoul)');

    // 5분 주기: 메이플 공식 공지사항 폴링 및 디스코드 채널 알림
    cron.schedule(
      '*/5 * * * *',
      async () =>
      {
        console.log('[Scheduler] [5분 주기] 메이플 공식 공지사항 확인 작업 실행');
        await noticeService.checkAndBroadcastNewNotices(client);
      },
      {
        timezone: 'Asia/Seoul'
      }
    );

    // 봇 구동 시점 즉시 1회 확인
    noticeService.checkAndBroadcastNewNotices(client).catch((err) =>
    {
      console.error('[Scheduler] 봇 초기 구동 시 공지사항 확인 실패:', err);
    });

    // 매 시간 정시(00분 KST): 등록된 길드들의 인원 변동(가입/탈퇴/닉변) 점검 및 디스코드 알림
    cron.schedule(
      '0 * * * *',
      async () =>
      {
        console.log('[Scheduler] [매 시간 정시 KST] 길드원 변동 점검 스케줄 실행');
        await guildService.checkAndBroadcastMemberChanges(client);
      },
      {
        timezone: 'Asia/Seoul'
      }
    );

    // 매주 일요일 21:00 KST: 수로/플래그 마감 리마인더 (샘플)
    cron.schedule(
      '0 21 * * 0',
      async () =>
      {
        console.log('[Scheduler] [일요일 21:00 KST] 주간 수로/플래그 마감 리마인더 체크 실행');
      },
      {
        timezone: 'Asia/Seoul'
      }
    );

    // 매주 월요일 00:05 KST: 주간 데이터 리셋 및 정산 (샘플)
    cron.schedule(
      '5 0 * * 1',
      async () =>
      {
        console.log('[Scheduler] [월요일 00:05 KST] 주간 정산 및 초기화 스케줄 실행');
      },
      {
        timezone: 'Asia/Seoul'
      }
    );
  }
}
