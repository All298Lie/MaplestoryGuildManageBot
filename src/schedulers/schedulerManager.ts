import cron from 'node-cron';

export class SchedulerManager
{
  public static init(): void
  {
    console.log('[Scheduler] 정기 스케줄러를 초기화합니다. (Timezone: Asia/Seoul)');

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
