import cron from 'node-cron';
import { Client } from 'discord.js';
import { noticeService } from '../services/notice/noticeService';
import { sundayMapleService } from '../services/notice/sundayMapleService';
import { guildService } from '../services/guildService';

export class SchedulerManager
{
  public static init(client: Client): void
  {
    console.log('[Scheduler] 정기 스케줄러를 초기화합니다. (Timezone: Asia/Seoul)');

    // 1. 봇 구동 시점 초기화 작업
    // 1-1. 메이플 공식 공지사항 확인 (1회)
    noticeService.checkAndBroadcastNewNotices(client).catch((err) =>
    {
      console.error('[Scheduler] 봇 초기 구동 시 공지사항 확인 실패:', err);
    });

    // 1-2. 대한민국 공휴일 DB 적재 확인 및 썬데이 메이플 확인 (1회)
    sundayMapleService
      .ensureHolidaysLoaded()
      .then(() =>
      {
        return sundayMapleService.checkAndBroadcastSundayMaple(client);
      })
      .catch((err) =>
      {
        console.error('[Scheduler] 봇 초기 구동 시 썬데이 메이플 확인 실패:', err);
      });

    // 1-3. 30일 초과 만료 데이터 정리 확인 (1회)
    guildService.purgeExpiredNexonData().catch((err) =>
    {
      console.error('[Scheduler] 봇 초기 구동 시 만료 데이터 정리 실패:', err);
    });

    // 2. 5분 주기: 메이플 공식 공지사항 폴링 및 디스코드 채널 알림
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

    // 3. 썬데이 메이플 스마트 폴링 스케줄러 (화~토)
    // 3-1. 오전 10시대 집중 폴링 (10:00 ~ 10:55, 5분 주기)
    cron.schedule(
      '*/5 10 * * 2-6',
      async () =>
      {
        console.log('[Scheduler] [화~토 10시 집중] 썬데이 메이플 공지 확인 실행');
        await sundayMapleService.checkAndBroadcastSundayMaple(client);
      },
      {
        timezone: 'Asia/Seoul'
      }
    );

    // 3-2. 오전 11시 ~ 오후 11시 완화 폴링 (11:00 ~ 23:00, 1시간 정각 주기)
    cron.schedule(
      '0 11-23 * * 2-6',
      async () =>
      {
        console.log('[Scheduler] [화~토 11~23시 완화] 썬데이 메이플 공지 확인 실행');
        await sundayMapleService.checkAndBroadcastSundayMaple(client);
      },
      {
        timezone: 'Asia/Seoul'
      }
    );

    // 3-3. 매년 1월 1일 00:00 KST: 새해 대한민국 공휴일 자동 수신 (연 1회 Hudy API 호출)
    cron.schedule(
      '0 0 1 1 *',
      async () =>
      {
        const nextYear = new Date().getFullYear();
        console.log(`[Scheduler] [새해 1월 1일] ${nextYear}년 대한민국 공휴일 자동 동기화 실행`);
        await sundayMapleService.ensureHolidaysLoaded(nextYear);
      },
      {
        timezone: 'Asia/Seoul'
      }
    );

    // 4. 매 시간 정시(00분 KST): 등록된 길드들의 인원 변동(가입/탈퇴/닉변) 점검 및 디스코드 알림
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

    // 5. 매주 일요일 21:00 KST: 수로/플래그 마감 리마인더 (샘플)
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

    // 6. 매주 월요일 00:05 KST: 주간 정산 및 길드원 전체 정기 재동기화 (넥슨 30일 갱신 의무 준수)
    cron.schedule(
      '5 0 * * 1',
      async () =>
      {
        console.log('[Scheduler] [월요일 00:05 KST] 주간 정산 및 길드원 전체 정기 재동기화 스케줄 실행');
        await guildService.resyncAllTrackedGuildMembers();
      },
      {
        timezone: 'Asia/Seoul'
      }
    );

    // 7. 매일 04:00 KST: 넥슨 API 30일 보존 정책 준수 만료 데이터 정리 (Purge Cron)
    cron.schedule(
      '0 4 * * *',
      async () =>
      {
        console.log('[Scheduler] [매일 04:00 KST] 30일 초과 만료 데이터 정리 스케줄 실행');
        await guildService.purgeExpiredNexonData();
      },
      {
        timezone: 'Asia/Seoul'
      }
    );
  }
}
